extends VBoxContainer
## Live auction. Layout follows the UI template: both players in a compact
## strip at the top (credits, five slots, bond row, whose turn), the hero on
## offer in the middle with what it means for your bonds, and the bid controls
## docked at the bottom where the thumb is.

const TeamBonds := preload("res://scripts/team_bonds.gd")
const LegendaryOffer := preload("res://scripts/legendary_offer.gd")

var main
var room: Dictionary = {}
var server_offset_ms := 0.0
var sending := false
var leaving := false
var last_card := ""
var last_rarity := ""
var last_art_id := ""
var showcase: LegendaryOffer
var shot_taken := false
var bid_amount := 1

var me_card: Dictionary
var rival_card: Dictionary
var round_label: Label
var timer_label: Label
var left_label: Label
var stack_holder: Control
var card_name: Label
var rarity_holder: HBoxContainer
var role_label: Label
var lane_label: Label
var offer_box: PanelContainer
var offer_title: Label
var offer_text: Label
var offer_counts: Label
var offer_news: Label
var banner: PanelContainer
var banner_label: Label
var banner_tween: Tween
var status_label: Label
var amount_label: Label
var minus_button: Button
var plus_button: Button
var bid_button: Button
var pass_button: Button
var poll_timer: Timer


func setup(main_node, _params: Dictionary) -> void:
	main = main_node
	add_theme_constant_override("separation", 8)
	room = Session.last_room

	# Players
	var players := HBoxContainer.new()
	players.add_theme_constant_override("separation", 8)
	me_card = _player_card(Art.BLUE, "SEN")
	rival_card = _player_card(Art.RED, "RAKİP")
	players.add_child(me_card.root)
	players.add_child(rival_card.root)
	add_child(players)

	# Hero on offer. A plain holder lets the news banner float over the panel.
	var holder := Control.new()
	holder.size_flags_vertical = Control.SIZE_EXPAND_FILL
	var hero := Art.panel()
	hero.set_anchors_preset(Control.PRESET_FULL_RECT)
	hero.minimum_size_changed.connect(func(): holder.custom_minimum_size = hero.get_combined_minimum_size())
	holder.add_child(hero)
	var hv := VBoxContainer.new()
	hv.alignment = BoxContainer.ALIGNMENT_CENTER
	hv.add_theme_constant_override("separation", 5)
	hero.add_child(hv)
	var top := HBoxContainer.new()
	round_label = Art.label("", 13, Art.GOLD_INK, true)
	round_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	top.add_child(round_label)
	timer_label = Art.label("", 14, Art.INK, true)
	# A round pill, as on the website.
	var pill := StyleBoxFlat.new()
	pill.bg_color = Art.PANEL_LIGHT
	pill.border_color = Art.BORDER
	pill.set_border_width_all(1)
	pill.set_corner_radius_all(14)
	pill.content_margin_left = 10
	pill.content_margin_right = 10
	pill.content_margin_top = 3
	pill.content_margin_bottom = 3
	timer_label.add_theme_stylebox_override("normal", pill)
	top.add_child(timer_label)
	hv.add_child(top)
	stack_holder = CenterContainer.new()
	stack_holder.custom_minimum_size = Vector2(0, 206)
	hv.add_child(stack_holder)
	left_label = Art.label("", 12, Art.MUTED, true)
	left_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	hv.add_child(left_label)
	card_name = Art.label("", 28, Art.INK, true)
	card_name.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	hv.add_child(card_name)
	rarity_holder = HBoxContainer.new()
	rarity_holder.alignment = BoxContainer.ALIGNMENT_CENTER
	rarity_holder.add_theme_constant_override("separation", 6)
	hv.add_child(rarity_holder)
	role_label = Art.label("", 14, Art.INK)
	role_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	role_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	hv.add_child(role_label)
	lane_label = Art.label("", 13, Art.MUTED)
	lane_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	hv.add_child(lane_label)
	offer_box = _offer_box()
	hv.add_child(offer_box)
	add_child(holder)

	# Short news line over the hero when someone wins a card.
	banner = Art.soft_box(Art.GOLD_SOFT, Color("d7b97d"))
	banner.mouse_filter = Control.MOUSE_FILTER_IGNORE
	banner_label = Art.label("", 16, Art.GOLD_INK, true)
	banner_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	banner.add_child(banner_label)
	banner.modulate.a = 0.0
	holder.add_child(banner)

	# Bid dock
	var dock := Art.panel()
	var dv := VBoxContainer.new()
	dv.add_theme_constant_override("separation", 8)
	dock.add_child(dv)
	status_label = Art.label("", 15, Art.INK, true)
	status_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	status_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	dv.add_child(status_label)
	var stepper := HBoxContainer.new()
	stepper.add_theme_constant_override("separation", 8)
	minus_button = Art.button("−", false, 26)
	minus_button.custom_minimum_size = Vector2(60, 52)
	minus_button.pressed.connect(func(): _step(-1))
	stepper.add_child(minus_button)
	amount_label = Art.label("1 KREDİ", 26, Art.INK, true)
	amount_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	amount_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	stepper.add_child(amount_label)
	plus_button = Art.button("+", false, 26)
	plus_button.custom_minimum_size = Vector2(60, 52)
	plus_button.pressed.connect(func(): _step(1))
	stepper.add_child(plus_button)
	dv.add_child(stepper)
	var actions := HBoxContainer.new()
	actions.add_theme_constant_override("separation", 8)
	# Teal, like the website's bid button; gold stays for the big game actions.
	bid_button = Art.button("TEKLİF VER  →", "blue", 18)
	bid_button.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	bid_button.pressed.connect(_bid)
	actions.add_child(bid_button)
	pass_button = Art.button("PAS", "danger", 18)
	pass_button.custom_minimum_size = Vector2(96, 54)
	pass_button.pressed.connect(_pass)
	actions.add_child(pass_button)
	dv.add_child(actions)
	add_child(dock)

	poll_timer = Timer.new()
	poll_timer.wait_time = 0.8
	poll_timer.timeout.connect(_poll)
	add_child(poll_timer)
	poll_timer.start()
	_render()
	_poll()


# ------------------------------------------------------------------ build

func _player_card(color: Color, tag: String) -> Dictionary:
	var root := PanelContainer.new()
	root.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var sb := Art.panel_style(Art.PANEL, 16, color.lerp(Art.BORDER, 0.55))
	sb.content_margin_left = 10
	sb.content_margin_right = 10
	sb.content_margin_top = 8
	sb.content_margin_bottom = 8
	root.add_theme_stylebox_override("panel", sb)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 4)
	root.add_child(v)
	var head := HBoxContainer.new()
	var name_label := Art.label("", 15, Art.INK, true)
	name_label.clip_text = true
	name_label.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	name_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	head.add_child(name_label)
	head.add_child(Art.label(tag, 11, color, true))
	v.add_child(head)
	var money := HBoxContainer.new()
	money.add_theme_constant_override("separation", 4)
	var credits := Art.label("20", 26, color, true)
	money.add_child(credits)
	var unit := Art.label("kredi", 12, Art.MUTED)
	unit.size_flags_vertical = Control.SIZE_SHRINK_END
	money.add_child(unit)
	var turn := Art.label("", 11, color, true)
	turn.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	turn.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	turn.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	money.add_child(turn)
	v.add_child(money)
	var team := HBoxContainer.new()
	team.add_theme_constant_override("separation", 3)
	v.add_child(team)
	var bonds := HFlowContainer.new()
	bonds.add_theme_constant_override("h_separation", 4)
	bonds.add_theme_constant_override("v_separation", 4)
	v.add_child(bonds)
	return {"root": root, "style": sb, "color": color, "name": name_label, "credits": credits,
		"turn": turn, "team": team, "bonds": bonds, "shown": null}


func _offer_box() -> PanelContainer:
	var box := PanelContainer.new()
	box.visible = false
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 1)
	box.add_child(v)
	offer_title = Art.label("", 14, Art.INK, true)
	v.add_child(offer_title)
	offer_text = Art.label("", 12, Art.MUTED)
	offer_text.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	v.add_child(offer_text)
	offer_counts = Art.label("", 12, Art.MUTED)
	v.add_child(offer_counts)
	offer_news = Art.label("", 14, Art.GOLD_INK, true)
	v.add_child(offer_news)
	return box


func _bond_chip(id: String, count: int) -> Control:
	var b: Dictionary = TeamBonds.BONDS[id]
	var working := TeamBonds.tier(id, count) > 0
	var color: Color = b.color
	var chip := PanelContainer.new()
	var sb := StyleBoxFlat.new()
	sb.set_corner_radius_all(9)
	sb.bg_color = color.lerp(Color.WHITE, 0.15) if working else color.lerp(Art.PANEL, 0.82)
	sb.border_color = color
	sb.set_border_width_all(1)
	sb.content_margin_left = 7
	sb.content_margin_right = 7
	sb.content_margin_top = 1
	sb.content_margin_bottom = 1
	chip.add_theme_stylebox_override("panel", sb)
	var text := "%s %s" % [b.name, TeamBonds.count_label(id, count)]
	chip.add_child(Art.label(text, 11, Color.WHITE if working else Art.INK, true))
	return chip


# ----------------------------------------------------------------- server

func _process(_delta: float) -> void:
	if room.is_empty():
		return
	var deadline = room.get("deadline")
	if deadline != null and float(deadline) > 0 and str(room.get("phase", "")) == "auction":
		var now := Time.get_unix_time_from_system() * 1000.0 + server_offset_ms
		var left: int = max(0, int(ceil((float(deadline) - now) / 1000.0)))
		timer_label.text = "%d sn" % left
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
	var before := room
	room = next
	var presence: Dictionary = room.get("presence", {})
	if presence.has("serverNow"):
		server_offset_ms = float(presence.serverNow) - Time.get_unix_time_from_system() * 1000.0
	Session.last_room = room
	if int(room.get("topBid", 0)) != int(before.get("topBid", -1)) or int(room.get("round", 0)) != int(before.get("round", -1)):
		bid_amount = int(room.get("topBid", 0)) + 1
	_announce_winner(before, room)
	_render()
	if str(room.get("phase", "")) == "finished" and not leaving:
		leaving = true
		poll_timer.stop()
		_show_final()


## Says who took the last hero, read from whose team grew.
func _announce_winner(before: Dictionary, after: Dictionary) -> void:
	if before.is_empty():
		return
	var me := int(after.get("me", 0))
	var old_players: Array = before.get("players", [])
	var new_players: Array = after.get("players", [])
	for seat in mini(old_players.size(), new_players.size()):
		if not (old_players[seat] is Dictionary and new_players[seat] is Dictionary):
			continue
		var old_team: Array = old_players[seat].get("team", [])
		var new_team: Array = new_players[seat].get("team", [])
		if new_team.size() <= old_team.size():
			continue
		var hero_name := str(new_team.back().get("name", ""))
		var price := ""
		if before.get("topSeat") != null and int(before.get("topSeat")) == seat:
			price = "  ·  %d kredi" % int(before.get("topBid", 0))
		if seat == me:
			_show_banner("Sen aldın: %s%s" % [hero_name, price])
			Input.vibrate_handheld(40)
		else:
			_show_banner("Rakip aldı: %s%s" % [hero_name, price])


func _show_banner(text: String) -> void:
	banner_label.text = text
	banner.reset_size()
	banner.position = Vector2((banner.get_parent().size.x - banner.size.x) / 2.0, 10)
	if banner_tween and banner_tween.is_valid():
		banner_tween.kill()
	banner_tween = create_tween()
	banner_tween.tween_property(banner, "modulate:a", 1.0, 0.15)
	banner_tween.tween_interval(1.6)
	banner_tween.tween_property(banner, "modulate:a", 0.0, 0.35)


# ----------------------------------------------------------------- render

func _render() -> void:
	if room.is_empty():
		return
	var me := int(room.get("me", 0))
	var players: Array = room.get("players", [])
	var mine: Dictionary = players[me] if players.size() > me and players[me] is Dictionary else {}
	var rival: Dictionary = players[1 - me] if players.size() > 1 - me and players[1 - me] is Dictionary else {}
	var phase := str(room.get("phase", ""))
	var turn_seat := int(room.get("turn", -1)) if phase == "auction" else -1
	_render_player(me_card, mine, Session.user_name, turn_seat == me)
	_render_player(rival_card, rival, str(rival.get("name", "Rakip")), turn_seat == 1 - me)
	var round_i := int(room.get("round", 0))
	round_label.text = "KAHRAMAN %d / 10" % (round_i + 1)
	var cards_left := maxi(0, 10 - (round_i + 1))
	left_label.text = "%d kart kaldı" % cards_left if cards_left > 0 else "Son kart"

	var card = room.get("card")
	if card is Dictionary:
		var title := str(card.get("name", ""))
		var rarity := str(card.get("rarity", ""))
		var hero := Art.hero_named(title)
		# The catalogue can finish loading after a resumed room's first snapshot.
		var art_id := str(hero.get("id", ""))
		if title != last_card or rarity != last_rarity or art_id != last_art_id:
			last_card = title
			last_rarity = rarity
			last_art_id = art_id
			_build_stack(title, rarity)
		if showcase:
			round_label.text += "   ·   " + left_label.text
		var active: Dictionary = hero.get("active", {}) if hero.get("active") is Dictionary else {}
		var role := Art.role_name(str(hero.get("displayRole", hero.get("role", ""))))
		role_label.text = role if active.is_empty() else "%s  ·  Beceri: %s" % [role, _pretty(str(active.get("name", "")))]
		var mods: Dictionary = hero.get("laneModifiers", {}) if hero.get("laneModifiers") is Dictionary else {}
		lane_label.text = "" if mods.is_empty() else "Ön saf %+d%%  ·  Arka saf %+d%%" % [int(round(float(mods.get("front", 0)) * 100)), int(round(float(mods.get("back", 0)) * 100))]
		_render_offer(title, mine.get("team", []), rival.get("team", []))

	var top_bid := int(room.get("topBid", 0))
	var top_seat = room.get("topSeat")
	var my_credits := int(mine.get("credits", 0))
	var my_turn := turn_seat == me
	if phase == "waiting":
		status_label.text = "Arkadaşın bekleniyor · Oda kodu: %s" % str(room.get("code", Session.room_code))
	elif phase == "matching":
		status_label.text = "Rakip aranıyor…"
	elif top_seat == null:
		status_label.text = "Sıra sende · henüz teklif yok" if my_turn else "%s düşünüyor…" % str(rival.get("name", "Rakip"))
	else:
		var who := "Sen" if int(top_seat) == me else str(rival.get("name", "Rakip"))
		status_label.text = "En yüksek teklif: %d kredi (%s)" % [top_bid, who]
	var team_full := (mine.get("team", []) as Array).size() >= 5
	bid_amount = clampi(bid_amount, top_bid + 1, max(top_bid + 1, my_credits))
	amount_label.text = "%d KREDİ" % bid_amount
	var can_bid := my_turn and not sending and not team_full and bid_amount <= my_credits
	bid_button.disabled = not can_bid
	if team_full:
		bid_button.text = "TAKIMIN DOLU"
	elif my_turn:
		bid_button.text = "AÇILIŞ TEKLİFİ  →" if top_seat == null else "TEKLİF VER  →"
	else:
		bid_button.text = "RAKİBİN SIRASI"
	minus_button.disabled = not my_turn or bid_amount <= top_bid + 1
	plus_button.disabled = not my_turn or bid_amount >= my_credits
	pass_button.disabled = not my_turn or sending

	if not shot_taken and round_i >= 3 and main.shot_dir != "":
		shot_taken = true
		main.snapshot("03-auction")
	if main.autoplay and my_turn and not sending:
		_autoplay_move(mine, top_bid)


func _render_offer(title: String, own: Array, rival: Array) -> void:
	var id := TeamBonds.bond_of(title)
	offer_box.visible = id != ""
	if id == "":
		return
	var b: Dictionary = TeamBonds.BONDS[id]
	var sb := StyleBoxFlat.new()
	sb.set_corner_radius_all(12)
	sb.bg_color = (b.color as Color).lerp(Art.PANEL, 0.86)
	sb.border_color = b.color
	sb.set_border_width_all(1)
	sb.border_width_left = 4
	sb.content_margin_left = 10
	sb.content_margin_right = 10
	sb.content_margin_top = 6
	sb.content_margin_bottom = 6
	offer_box.add_theme_stylebox_override("panel", sb)
	offer_title.text = "%s bağı" % b.name
	var full := TeamBonds.size_of(id)
	offer_text.text = "%d kahraman: %s" % [full, TeamBonds.effect_text(id, full)]
	offer_counts.text = "Sende %d · Rakipte %d" % [int(TeamBonds.counts(own).get(id, 0)), int(TeamBonds.counts(rival).get(id, 0))]
	var news := TeamBonds.offer_news(title, own, rival)
	offer_news.text = news
	offer_news.visible = news != ""


func _render_player(card: Dictionary, player: Dictionary, title: String, their_turn: bool) -> void:
	card.name.text = title
	card.credits.text = str(int(player.get("credits", 0)))
	card.turn.text = "SIRADA" if their_turn else ""
	var sb: StyleBoxFlat = card.style
	sb.border_color = card.color if their_turn else (card.color as Color).lerp(Art.BORDER, 0.55)
	sb.set_border_width_all(3 if their_turn else 1)
	var team: Array = player.get("team", [])
	var names := team.map(func(c): return str(c.get("name", "")))
	if names == card.shown:
		return
	card.shown = names
	for c in card.team.get_children():
		c.queue_free()
	for i in 5:
		if i < team.size():
			card.team.add_child(Art.portrait(str(team[i].get("name", "")), 34, str(team[i].get("rarity", ""))))
		else:
			var empty := PanelContainer.new()
			empty.custom_minimum_size = Vector2(34, 34)
			var esb := Art.panel_style(Art.SOFT, 8, Art.BORDER)
			esb.shadow_size = 0
			empty.add_theme_stylebox_override("panel", esb)
			card.team.add_child(empty)
	for c in card.bonds.get_children():
		c.queue_free()
	var counts := TeamBonds.counts(team)
	var ids: Array = counts.keys()
	ids.sort_custom(func(a, b): return int(counts[a]) > int(counts[b]))
	for id in ids:
		card.bonds.add_child(_bond_chip(id, int(counts[id])))


func _pretty(s: String) -> String:
	var t := s.replace("-", " ")
	return t.substr(0, 1).to_upper() + t.substr(1)


func _build_stack(title: String, rarity: String) -> void:
	if showcase:
		showcase.hide()
		showcase.queue_free()
		showcase = null
	for c in stack_holder.get_children():
		c.queue_free()
	for c in rarity_holder.get_children():
		c.queue_free()
	var legendary := rarity == "legendary"
	stack_holder.visible = not legendary
	left_label.visible = not legendary
	card_name.visible = not legendary
	rarity_holder.visible = not legendary
	card_name.text = title
	if legendary:
		showcase = LegendaryOffer.new()
		var column := stack_holder.get_parent()
		column.add_child(showcase)
		column.move_child(showcase, stack_holder.get_index())
		showcase.present(title)
		return
	var glow_color := Art.rarity_color(rarity)
	rarity_holder.add_child(Art.badge(Art.RARITY_NAMES.get(rarity, rarity).to_upper(), Art.SLATE, glow_color.lightened(0.35)))
	var holder := Control.new()
	holder.custom_minimum_size = Vector2(190, 200)
	# A soft pool of the card's colour under the deck.
	var pool := CardPool.new()
	pool.color = glow_color
	pool.position = Vector2(-10, 168)
	pool.size = Vector2(210, 34)
	holder.add_child(pool)
	for i in 2:
		var back := Panel.new()
		var sb := Art.panel_style(Color("314154"), 18, Color("73818c"))
		sb.shadow_size = 0
		back.add_theme_stylebox_override("panel", sb)
		back.size = Vector2(150, 176)
		back.position = Vector2(20 + (1 - i) * 8, 4 + (1 - i) * 2)
		back.pivot_offset = Vector2(75, 88)
		back.rotation_degrees = 3.0 + (1 - i) * 3.0
		holder.add_child(back)
	# The glowing card on top: the portrait in a frame of its rarity's colour.
	var halo := Panel.new()
	var hsb := StyleBoxFlat.new()
	hsb.bg_color = Color(0, 0, 0, 0)
	hsb.border_color = glow_color
	hsb.set_border_width_all(3)
	hsb.set_corner_radius_all(18)
	hsb.shadow_color = Color(glow_color, 0.6)
	hsb.shadow_size = 22
	hsb.anti_aliasing = true
	halo.add_theme_stylebox_override("panel", hsb)
	halo.size = Vector2(156, 182)
	halo.position = Vector2(9, 1)
	holder.add_child(halo)
	var pic := PanelContainer.new()
	var psb := StyleBoxFlat.new()
	psb.bg_color = Art.SOFT
	psb.set_corner_radius_all(16)
	psb.anti_aliasing = true
	pic.add_theme_stylebox_override("panel", psb)
	pic.clip_children = CanvasItem.CLIP_CHILDREN_AND_DRAW
	pic.size = Vector2(150, 176)
	pic.position = Vector2(12, 4)
	var face := TextureRect.new()
	face.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	face.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	face.custom_minimum_size = Vector2(150, 176)
	pic.add_child(face)
	holder.add_child(pic)
	_fill_face(face, title)
	stack_holder.add_child(holder)
	holder.pivot_offset = Vector2(95, 100)
	holder.scale = Vector2(0.9, 0.9)
	holder.modulate.a = 0.0
	var tw := create_tween().set_parallel(true)
	tw.tween_property(holder, "scale", Vector2.ONE, 0.25).set_trans(Tween.TRANS_BACK)
	tw.tween_property(holder, "modulate:a", 1.0, 0.15)
	# The card's glow breathes while it waits for bids.
	var breathe := halo.create_tween().set_loops()
	breathe.tween_property(halo, "modulate:a", 0.65, 1.2).set_trans(Tween.TRANS_SINE)
	breathe.tween_property(halo, "modulate:a", 1.0, 1.2).set_trans(Tween.TRANS_SINE)


func _fill_face(face: TextureRect, title: String) -> void:
	var tex: Texture2D = await Art.hero_texture(title)
	if tex and is_instance_valid(face):
		face.texture = tex


## The glowing ellipse under the deck.
class CardPool extends Control:
	var color := Color.WHITE

	func _init() -> void:
		mouse_filter = Control.MOUSE_FILTER_IGNORE

	func _draw() -> void:
		var c := size / 2.0
		for k in 6:
			var t := 1.0 - k / 6.0
			var pts := PackedVector2Array()
			for j in 32:
				var a := j * TAU / 32.0
				pts.append(c + Vector2(cos(a) * c.x * t, sin(a) * c.y * t))
			draw_colored_polygon(pts, Color(color, 0.07))


# ---------------------------------------------------------------- actions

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
