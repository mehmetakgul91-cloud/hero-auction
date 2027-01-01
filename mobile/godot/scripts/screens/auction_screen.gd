extends VBoxContainer
## Live auction, laid out like the website: two player cards, the hero card in
## the middle, and the bid panel with credit boxes, a stepper, bid and pass.

var main
var room: Dictionary = {}
var server_offset_ms := 0.0
var sending := false
var leaving := false
var last_card := ""
var shot_taken := false
var bid_amount := 1

var me_card: Dictionary
var rival_card: Dictionary
var round_label: Label
var stack_holder: Control
var card_name: Label
var rarity_holder: HBoxContainer
var lane_label: Label
var role_label: Label
var my_credit_value: Label
var rival_credit_value: Label
var status_label: Label
var timer_label: Label
var amount_label: Label
var minus_button: Button
var plus_button: Button
var bid_button: Button
var pass_button: Button
var poll_timer: Timer


func setup(main_node, _params: Dictionary) -> void:
	main = main_node
	add_theme_constant_override("separation", 10)
	room = Session.last_room

	var players := HBoxContainer.new()
	players.add_theme_constant_override("separation", 10)
	me_card = _player_card(Art.BLUE, true)
	rival_card = _player_card(Art.RED, false)
	players.add_child(me_card.root)
	players.add_child(rival_card.root)
	add_child(players)

	var hero := Art.panel()
	hero.size_flags_vertical = Control.SIZE_EXPAND_FILL
	var hbox := VBoxContainer.new()
	hbox.alignment = BoxContainer.ALIGNMENT_CENTER
	hbox.add_theme_constant_override("separation", 6)
	hero.add_child(hbox)
	round_label = Art.label("", 13, Art.GOLD_INK, true)
	round_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	hbox.add_child(round_label)
	stack_holder = CenterContainer.new()
	stack_holder.custom_minimum_size = Vector2(0, 196)
	hbox.add_child(stack_holder)
	card_name = Art.label("", 30, Art.INK, true)
	card_name.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	hbox.add_child(card_name)
	rarity_holder = HBoxContainer.new()
	rarity_holder.alignment = BoxContainer.ALIGNMENT_CENTER
	rarity_holder.add_theme_constant_override("separation", 6)
	hbox.add_child(rarity_holder)
	lane_label = Art.label("", 13, Art.MUTED)
	lane_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	hbox.add_child(lane_label)
	role_label = Art.label("", 14, Art.INK)
	role_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	role_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	hbox.add_child(role_label)
	add_child(hero)

	var bid := Art.panel()
	var bbox := VBoxContainer.new()
	bbox.add_theme_constant_override("separation", 8)
	bid.add_child(bbox)
	var credits := HBoxContainer.new()
	credits.add_theme_constant_override("separation", 8)
	my_credit_value = _credit_box(credits, "Senin kredin", Art.BLUE_SOFT, Color("9fb7c9"))
	rival_credit_value = _credit_box(credits, "Rakip kredisi", Art.RED_SOFT, Color("d2a9b1"))
	bbox.add_child(credits)
	var status_row := HBoxContainer.new()
	status_label = Art.label("", 15, Art.INK, true)
	status_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	status_row.add_child(status_label)
	timer_label = Art.label("", 15, Art.MUTED, true)
	status_row.add_child(timer_label)
	bbox.add_child(status_row)
	var stepper := HBoxContainer.new()
	stepper.add_theme_constant_override("separation", 8)
	minus_button = Art.button("−", false, 26)
	minus_button.custom_minimum_size = Vector2(60, 56)
	minus_button.pressed.connect(func(): _step(-1))
	stepper.add_child(minus_button)
	amount_label = Art.label("1 KREDİ", 26, Art.INK, true)
	amount_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	amount_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	stepper.add_child(amount_label)
	plus_button = Art.button("+", false, 26)
	plus_button.custom_minimum_size = Vector2(60, 56)
	plus_button.pressed.connect(func(): _step(1))
	stepper.add_child(plus_button)
	bbox.add_child(stepper)
	var actions := HBoxContainer.new()
	actions.add_theme_constant_override("separation", 8)
	bid_button = Art.button("TEKLİF VER  →", "blue", 18)
	bid_button.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	bid_button.pressed.connect(_bid)
	actions.add_child(bid_button)
	pass_button = Art.button("PAS", "danger", 18)
	pass_button.custom_minimum_size = Vector2(96, 54)
	pass_button.pressed.connect(_pass)
	actions.add_child(pass_button)
	bbox.add_child(actions)
	add_child(bid)

	poll_timer = Timer.new()
	poll_timer.wait_time = 0.8
	poll_timer.timeout.connect(_poll)
	add_child(poll_timer)
	poll_timer.start()
	_render()
	_poll()


func _player_card(color: Color, mine: bool) -> Dictionary:
	var root := Art.panel()
	root.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var sb: StyleBoxFlat = root.get_theme_stylebox("panel").duplicate()
	sb.border_color = color.lerp(Art.BORDER, 0.55)
	sb.border_width_left = 4
	root.add_theme_stylebox_override("panel", sb)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 2)
	root.add_child(v)
	var head := HBoxContainer.new()
	var name := Art.label("", 16, Art.INK, true)
	name.clip_text = true
	name.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	head.add_child(name)
	if mine:
		head.add_child(Art.label("SEN", 11, Art.BLUE, true))
	v.add_child(head)
	var credits := Art.label("20", 34, color, true)
	v.add_child(credits)
	v.add_child(Art.label("kredi kaldı", 12, Art.MUTED))
	var team := HBoxContainer.new()
	team.add_theme_constant_override("separation", 3)
	v.add_child(team)
	return {"root": root, "name": name, "credits": credits, "team": team, "shown": null}


func _credit_box(parent: Control, title: String, bg: Color, border: Color) -> Label:
	var box := Art.soft_box(bg, border)
	box.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 0)
	var t := Art.label(title, 12, Art.MUTED)
	t.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	v.add_child(t)
	var value := Art.label("20", 24, Art.INK, true)
	value.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	v.add_child(value)
	box.add_child(v)
	parent.add_child(box)
	return value


func _process(_delta: float) -> void:
	if room.is_empty():
		return
	var deadline = room.get("deadline")
	if deadline != null and float(deadline) > 0 and str(room.get("phase", "")) == "auction":
		var now := Time.get_unix_time_from_system() * 1000.0 + server_offset_ms
		var left: int = max(0, int(ceil((float(deadline) - now) / 1000.0)))
		timer_label.text = "%d saniye" % left
		timer_label.add_theme_color_override("font_color", Art.RED if left <= 5 else Art.MUTED)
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
		main.go("play")


func _apply(next: Dictionary) -> void:
	if next.is_empty():
		return
	var old_top := int(room.get("topBid", -1))
	var old_round := int(room.get("round", -1))
	room = next
	var presence: Dictionary = room.get("presence", {})
	if presence.has("serverNow"):
		server_offset_ms = float(presence.serverNow) - Time.get_unix_time_from_system() * 1000.0
	Session.last_room = room
	if int(room.get("topBid", 0)) != old_top or int(room.get("round", 0)) != old_round:
		bid_amount = int(room.get("topBid", 0)) + 1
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
	_render_player(me_card, mine, Session.user_name)
	_render_player(rival_card, rival, str(rival.get("name", "Rakip")))
	var round_i := int(room.get("round", 0))
	round_label.text = "KAHRAMAN %d / 10" % (round_i + 1)

	var card = room.get("card")
	if card is Dictionary:
		var title := str(card.get("name", ""))
		var rarity := str(card.get("rarity", ""))
		if title != last_card:
			last_card = title
			_build_stack(title, rarity)
		card_name.text = title
		for c in rarity_holder.get_children():
			c.queue_free()
		rarity_holder.add_child(Art.badge(Art.RARITY_NAMES.get(rarity, rarity).to_upper(), Art.SLATE, Art.rarity_color(rarity).lightened(0.35)))
		var hero := Art.hero_named(title)
		var mods: Dictionary = hero.get("laneModifiers", {}) if hero.get("laneModifiers") is Dictionary else {}
		if not mods.is_empty():
			lane_label.text = "Ön saf %+d%%  ·  Arka saf %+d%%" % [int(round(float(mods.get("front", 0)) * 100)), int(round(float(mods.get("back", 0)) * 100))]
		var active: Dictionary = hero.get("active", {}) if hero.get("active") is Dictionary else {}
		var role := Art.role_name(str(hero.get("displayRole", hero.get("role", ""))))
		role_label.text = role if active.is_empty() else "%s  ·  Beceri: %s" % [role, _pretty(str(active.get("name", "")))]

	var top_bid := int(room.get("topBid", 0))
	var top_seat = room.get("topSeat")
	var my_credits := int(mine.get("credits", 0))
	my_credit_value.text = str(my_credits)
	rival_credit_value.text = str(int(rival.get("credits", 0)))
	var phase := str(room.get("phase", ""))
	var my_turn := phase == "auction" and int(room.get("turn", -1)) == me
	if phase == "waiting":
		status_label.text = "Arkadaşın bekleniyor · Oda kodu: %s" % str(room.get("code", Session.room_code))
	elif phase == "matching":
		status_label.text = "Rakip aranıyor…"
	elif top_seat == null:
		status_label.text = "Henüz teklif yok" if my_turn else "%s düşünüyor…" % str(rival.get("name", "Rakip"))
	else:
		var who := "Sen" if int(top_seat) == me else str(rival.get("name", "Rakip"))
		status_label.text = "En yüksek teklif: %d  (%s)" % [top_bid, who]
	var team_full := (mine.get("team", []) as Array).size() >= 5
	bid_amount = clampi(bid_amount, top_bid + 1, max(top_bid + 1, my_credits))
	amount_label.text = "%d KREDİ" % bid_amount
	var can_bid := my_turn and not sending and not team_full and bid_amount <= my_credits
	bid_button.disabled = not can_bid
	bid_button.text = ("AÇILIŞ TEKLİFİ VER  →" if top_seat == null else "TEKLİF VER  →") if my_turn else "RAKİBİN SIRASI"
	minus_button.disabled = not my_turn or bid_amount <= top_bid + 1
	plus_button.disabled = not my_turn or bid_amount >= my_credits
	pass_button.disabled = not my_turn or sending

	if not shot_taken and round_i >= 3 and main.shot_dir != "":
		shot_taken = true
		main.snapshot("03-auction")
	if main.autoplay and my_turn and not sending:
		_autoplay_move(mine, top_bid)


func _pretty(s: String) -> String:
	var t := s.replace("-", " ")
	return t.substr(0, 1).to_upper() + t.substr(1)


func _build_stack(title: String, rarity: String) -> void:
	for c in stack_holder.get_children():
		c.queue_free()
	var holder := Control.new()
	holder.custom_minimum_size = Vector2(200, 192)
	for i in 2:
		var back := Panel.new()
		var sb := Art.panel_style(Art.SOFT, 18, Art.rarity_color(rarity).lerp(Art.BORDER, 0.5))
		sb.shadow_size = 0
		back.add_theme_stylebox_override("panel", sb)
		back.size = Vector2(176, 176)
		back.position = Vector2(12 + (2 - i) * 7, 8 - (2 - i) * 5)
		back.rotation_degrees = (2 - i) * 3.0
		holder.add_child(back)
	var pic := Art.portrait(title, 176, rarity)
	pic.position = Vector2(12, 8)
	holder.add_child(pic)
	stack_holder.add_child(holder)
	holder.pivot_offset = Vector2(100, 96)
	holder.scale = Vector2(0.92, 0.92)
	create_tween().tween_property(holder, "scale", Vector2.ONE, 0.25).set_trans(Tween.TRANS_BACK)


func _render_player(card: Dictionary, player: Dictionary, title: String) -> void:
	card.name.text = title
	card.credits.text = str(int(player.get("credits", 0)))
	var team: Array = player.get("team", [])
	var names := team.map(func(c): return str(c.get("name", "")))
	if names == card.shown:
		return
	card.shown = names
	for c in card.team.get_children():
		c.queue_free()
	for i in 5:
		if i < team.size():
			card.team.add_child(Art.portrait(str(team[i].get("name", "")), 36, str(team[i].get("rarity", ""))))
		else:
			var empty := PanelContainer.new()
			empty.custom_minimum_size = Vector2(36, 36)
			var sb := Art.panel_style(Art.SOFT, 8, Art.BORDER)
			sb.shadow_size = 0
			empty.add_theme_stylebox_override("panel", sb)
			card.team.add_child(empty)


func _step(delta: int) -> void:
	bid_amount += delta
	_render()


func _bid() -> void:
	await _send("/api/bid", {"amount": bid_amount})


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
		bid_amount = top_bid + 1
		_bid()
	else:
		_pass()


func _show_final() -> void:
	bid_button.disabled = true
	pass_button.disabled = true
	minus_button.disabled = true
	plus_button.disabled = true
	status_label.text = "Açık artırma bitti! Takımın hazır."
	main.snapshot("03-auction-final")
	await get_tree().create_timer(1.6).timeout
	if is_instance_valid(self):
		main.go("prepare")
