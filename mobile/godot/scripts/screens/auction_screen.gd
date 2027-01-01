extends VBoxContainer
## Live auction: the server runs the rounds, this screen shows them and sends bids.

var main
var room: Dictionary = {}
var server_offset_ms := 0.0
var sending := false
var leaving := false
var last_card := ""
var shot_taken := false

var timer_label: Label
var round_label: Label
var rival_box: Dictionary
var me_box: Dictionary
var card_portrait_holder: Control
var card_name: Label
var card_meta: Label
var bid_label: Label
var log_label: Label
var bid_buttons: Array[Button] = []
var pass_button: Button
var poll_timer: Timer


func setup(main_node, _params: Dictionary) -> void:
	main = main_node
	add_theme_constant_override("separation", 12)
	room = Session.last_room

	var top := HBoxContainer.new()
	round_label = Art.label("", 17, Art.MUTED, true)
	round_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	top.add_child(round_label)
	timer_label = Art.label("", 22, Art.GOLD, true)
	top.add_child(timer_label)
	add_child(top)

	rival_box = _player_strip(Art.RED)
	add_child(rival_box.root)

	var card := Art.panel(Color("161c36"))
	card.size_flags_vertical = Control.SIZE_EXPAND_FILL
	var cbox := VBoxContainer.new()
	cbox.alignment = BoxContainer.ALIGNMENT_CENTER
	cbox.add_theme_constant_override("separation", 8)
	card.add_child(cbox)
	card_portrait_holder = CenterContainer.new()
	cbox.add_child(card_portrait_holder)
	card_name = Art.label("", 28, Art.TEXT, true)
	card_name.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	cbox.add_child(card_name)
	card_meta = Art.label("", 16, Art.MUTED)
	card_meta.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	card_meta.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	cbox.add_child(card_meta)
	bid_label = Art.label("", 20, Art.GOLD, true)
	bid_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	bid_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	cbox.add_child(bid_label)
	add_child(card)

	me_box = _player_strip(Art.BLUE)
	add_child(me_box.root)

	var controls := HBoxContainer.new()
	controls.add_theme_constant_override("separation", 8)
	for step in [1, 2, 5]:
		var b := Art.button("+%d" % step, step == 1)
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		b.pressed.connect(_bid.bind(step))
		controls.add_child(b)
		bid_buttons.append(b)
	pass_button = Art.button("Pas")
	pass_button.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	pass_button.pressed.connect(_pass)
	controls.add_child(pass_button)
	add_child(controls)

	log_label = Art.label("", 14, Art.MUTED)
	log_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	log_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	log_label.custom_minimum_size = Vector2(0, 40)
	add_child(log_label)

	poll_timer = Timer.new()
	poll_timer.wait_time = 0.8
	poll_timer.timeout.connect(_poll)
	add_child(poll_timer)
	poll_timer.start()
	_render()
	_poll()


func _player_strip(color: Color) -> Dictionary:
	var root := Art.panel()
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 6)
	root.add_child(v)
	var head := HBoxContainer.new()
	var dot := ColorRect.new()
	dot.color = color
	dot.custom_minimum_size = Vector2(6, 22)
	head.add_child(dot)
	var name := Art.label("", 18, Art.TEXT, true)
	name.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	head.add_child(name)
	var credits := Art.label("", 18, Art.GOLD, true)
	head.add_child(credits)
	v.add_child(head)
	var team := HBoxContainer.new()
	team.add_theme_constant_override("separation", 6)
	v.add_child(team)
	return {"root": root, "name": name, "credits": credits, "team": team, "shown": []}


func _process(_delta: float) -> void:
	if room.is_empty():
		return
	var deadline := float(room.get("deadline", 0) if room.get("deadline") != null else 0)
	if deadline > 0 and str(room.get("phase", "")) == "auction":
		var now := Time.get_unix_time_from_system() * 1000.0 + server_offset_ms
		var left: int = max(0, int(ceil((deadline - now) / 1000.0)))
		timer_label.text = "%d sn" % left
		timer_label.add_theme_color_override("font_color", Art.RED if left <= 5 else Art.GOLD)
	else:
		timer_label.text = ""


func _poll() -> void:
	if sending or leaving:
		return
	var res: Dictionary = await Api.post("/api/state", Session.room_body({"foreground": true}))
	if not is_instance_valid(self) or leaving:
		return
	if res.ok:
		_apply(res.data.get("room", {}))
	elif res.status == 401 or res.status == 403 or res.status == 404:
		leaving = true
		main.toast(res.error)
		main.go("home")


func _apply(next: Dictionary) -> void:
	if next.is_empty():
		return
	room = next
	var presence: Dictionary = room.get("presence", {})
	if presence.has("serverNow"):
		server_offset_ms = float(presence.serverNow) - Time.get_unix_time_from_system() * 1000.0
	Session.last_room = room
	_render()
	if str(room.get("phase", "")) == "finished" and not leaving:
		leaving = true
		poll_timer.stop()
		_show_final()


func _render() -> void:
	if room.is_empty():
		return
	var me := int(room.get("me", 0))
	var players: Array = room.get("players", [])
	var mine: Dictionary = players[me] if players.size() > me and players[me] is Dictionary else {}
	var rival: Dictionary = players[1 - me] if players.size() > 1 - me and players[1 - me] is Dictionary else {}
	_render_strip(me_box, mine, "Sen")
	_render_strip(rival_box, rival, str(rival.get("name", "Rakip")))
	round_label.text = "KART %d" % (int(room.get("round", 0)) + 1)

	var card = room.get("card")
	if card is Dictionary:
		var card_title := str(card.get("name", ""))
		if card_title != last_card:
			last_card = card_title
			for c in card_portrait_holder.get_children():
				c.queue_free()
			card_portrait_holder.add_child(Art.portrait(card_title, 210, str(card.get("rarity", ""))))
			var pop := create_tween()
			card_portrait_holder.scale = Vector2(0.9, 0.9)
			card_portrait_holder.pivot_offset = Vector2(105, 105)
			pop.tween_property(card_portrait_holder, "scale", Vector2.ONE, 0.25).set_trans(Tween.TRANS_BACK)
		card_name.text = card_title
		var hero := Art.hero_named(card_title)
		var rarity := str(card.get("rarity", ""))
		card_meta.text = "%s  ·  %s" % [Art.RARITY_NAMES.get(rarity, rarity), Art.role_name(str(hero.get("displayRole", hero.get("role", ""))))]
		card_meta.add_theme_color_override("font_color", Art.rarity_color(rarity))

	var top_bid := int(room.get("topBid", 0))
	var top_seat = room.get("topSeat")
	if top_seat == null:
		bid_label.text = "Henüz teklif yok"
	else:
		bid_label.text = "En yüksek teklif: %d  (%s)" % [top_bid, "sen" if int(top_seat) == me else str(rival.get("name", "rakip"))]

	var my_turn := str(room.get("phase", "")) == "auction" and int(room.get("turn", -1)) == me
	var credits := int(mine.get("credits", 0))
	var team_full := (mine.get("team", []) as Array).size() >= 5
	for i in bid_buttons.size():
		var step: int = [1, 2, 5][i]
		var amount: int = top_bid + step
		bid_buttons[i].text = "%d" % amount
		bid_buttons[i].disabled = not my_turn or sending or team_full or amount > credits
	pass_button.disabled = not my_turn or sending
	if str(room.get("phase", "")) == "auction":
		pass_button.text = "Pas"
	var history: Array = room.get("history", [])
	if history.size() > 0:
		log_label.text = str(history[history.size() - 1])
	if not my_turn and str(room.get("phase", "")) == "auction":
		log_label.text = "%s düşünüyor…" % str(rival.get("name", "Rakip"))

	if not shot_taken and int(room.get("round", 0)) >= 3:
		shot_taken = true
		main.snapshot("03-auction")
	if main.autoplay and my_turn and not sending:
		_autoplay_move(mine, top_bid)


func _render_strip(box: Dictionary, player: Dictionary, title: String) -> void:
	box.name.text = title
	box.credits.text = "%d kredi" % int(player.get("credits", 0))
	var team: Array = player.get("team", [])
	var names := team.map(func(c): return str(c.get("name", "")))
	if names == box.shown:
		return
	box.shown = names
	for c in box.team.get_children():
		c.queue_free()
	for i in 5:
		if i < team.size():
			box.team.add_child(Art.portrait(str(team[i].get("name", "")), 58, str(team[i].get("rarity", ""))))
		else:
			var empty := PanelContainer.new()
			empty.custom_minimum_size = Vector2(58, 58)
			empty.add_theme_stylebox_override("panel", Art.panel_style(Color(1, 1, 1, 0.04), 10))
			box.team.add_child(empty)


func _bid(step: int) -> void:
	await _send("/api/bid", {"amount": int(room.get("topBid", 0)) + step})


func _pass() -> void:
	await _send("/api/pass", {})


func _send(path: String, extra: Dictionary) -> void:
	if sending:
		return
	sending = true
	_render()
	var res: Dictionary = await Api.post(path, Session.room_body(extra))
	if not is_instance_valid(self):
		return
	sending = false
	if res.ok:
		_apply(res.data.get("room", {}))
	else:
		main.toast(res.error)
		_render()


func _autoplay_move(mine: Dictionary, top_bid: int) -> void:
	await get_tree().create_timer(0.35).timeout
	if not is_instance_valid(self) or sending:
		return
	if (mine.get("team", []) as Array).size() < 5 and int(mine.get("credits", 0)) > top_bid and top_bid < 4:
		_bid(1)
	else:
		_pass()


func _show_final() -> void:
	for b in bid_buttons:
		b.disabled = true
	pass_button.disabled = true
	bid_label.text = "Açık artırma bitti!"
	log_label.text = "Takımın hazır. Şimdi dizilişi ve komutanı seç."
	main.snapshot("03-auction-final")
	await get_tree().create_timer(1.6).timeout
	if is_instance_valid(self):
		main.go("prepare")
