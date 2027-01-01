extends VBoxContainer
## After the auction: choose front/back rows and a commander, then start the
## battle. The team's working bonds are listed with their bonus, and the
## commander that strengthens one of them says so.

const TeamBonds := preload("res://scripts/team_bonds.gd")

var main
var seat := 0
var match_key := ""
var team: Array = []
var positions: Array = [0, 1, 2, 3, 4]
var lanes: Array = []
var commander := "attack"
var locked_commander := ""
## False until the server says whether the series already fixed a commander,
## so the bonds don't mark the default commander's lineage before that.
var commander_known := false
var previews: Dictionary = {}
var busy := false

var rows_box: VBoxContainer
var commander_row: HBoxContainer
var commander_cards: Dictionary = {}
var stats_label: Label
var team_count_label: Label
var team_power_label: Label
var bonds_box: HFlowContainer
var start_button: Button


func setup(main_node, _params: Dictionary) -> void:
	main = main_node
	add_theme_constant_override("separation", 12)
	var info := Art.panel()
	var iv := VBoxContainer.new()
	iv.add_theme_constant_override("separation", 6)
	info.add_child(iv)
	iv.add_child(Art.label("TAKIM DİZİLİŞİ", 18, Art.INK, true))
	var counts := HBoxContainer.new()
	var c1 := Art.soft_box(Art.PANEL_LIGHT, Art.BORDER)
	c1.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	team_count_label = Art.label("Takımdaki kahraman  5 / 5", 14, Art.INK, true)
	c1.add_child(team_count_label)
	counts.add_child(c1)
	var c2 := Art.soft_box(Art.PANEL_LIGHT, Art.BORDER)
	c2.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	team_power_label = Art.label("Takım gücü  —", 14, Art.INK, true)
	team_power_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	c2.add_child(team_power_label)
	counts.add_child(c2)
	iv.add_child(counts)
	var hint := Art.label("Kahramanların sevdikleri safa yerleşti. İstersen ÖN / ARKA safı değiştir.", 13, Art.MUTED)
	hint.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	iv.add_child(hint)
	bonds_box = HFlowContainer.new()
	bonds_box.add_theme_constant_override("h_separation", 6)
	bonds_box.add_theme_constant_override("v_separation", 6)
	iv.add_child(bonds_box)
	add_child(info)

	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	rows_box = VBoxContainer.new()
	rows_box.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	rows_box.add_theme_constant_override("separation", 8)
	scroll.add_child(rows_box)
	add_child(scroll)

	add_child(Art.label("Komutan", 18, Art.TEXT, true))
	commander_row = HBoxContainer.new()
	commander_row.add_theme_constant_override("separation", 8)
	add_child(commander_row)
	stats_label = Art.label("", 15, Art.MUTED)
	stats_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	stats_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	add_child(stats_label)
	start_button = Art.button("✓  HAZIR", true, 22)
	start_button.disabled = true
	start_button.pressed.connect(_start)
	add_child(start_button)
	_load()


func _load() -> void:
	var res: Dictionary = await Api.get_json("/api/battle-auction-team", {
		"matchCommanderSelection": 1, "code": Session.room_code, "token": Session.room_token})
	if not is_instance_valid(self):
		return
	if not res.ok:
		main.toast(res.error)
		main.go("play")
		return
	var data: Dictionary = res.data
	seat = int(data.get("seat", 0))
	var prep: Dictionary = data.get("preparation", {})
	match_key = str(prep.get("matchKey", ""))
	var teams: Array = data.get("teams", [])
	var raw_team: Array = teams[seat] if teams.size() > seat else []
	positions = prep.get("positions", [0, 1, 2, 3, 4])
	team = []
	for p in positions:
		team.append(raw_team[int(p)])
	lanes = []
	for hero in team:
		lanes.append(_preferred_lane(hero))
	var selection: Dictionary = data.get("commanderSelection", {})
	var ready: Array = selection.get("ready", [])
	if bool(prep.get("ready", false)) and ready.size() > seat and bool(ready[seat]):
		main.go("arena")
		return
	_build_rows()
	_build_commanders()
	await _load_previews()
	main.snapshot("04-prepare")
	if main.autoplay:
		await get_tree().create_timer(0.6).timeout
		_start()


func _preferred_lane(hero: Dictionary) -> String:
	var mods: Dictionary = hero.get("laneModifiers", {})
	var front := float(mods.get("front", 0))
	var back := float(mods.get("back", 0))
	if front != back:
		return "front" if front > back else "back"
	return "front" if str(hero.get("role", "")) in ["tank", "fighter"] else "back"


func _formation() -> Dictionary:
	var roles := team.map(func(h): return str(h.get("role", "")))
	return {"positions": positions, "lanes": lanes, "roles": roles}


func _build_rows() -> void:
	for c in rows_box.get_children():
		c.queue_free()
	var total := 0
	for hero in team:
		total += int(hero.get("power", 0))
	team_power_label.text = "Takım gücü  %d" % total
	team_count_label.text = "Takımdaki kahraman  %d / 5" % team.size()
	_lane_box("ÖN SAF · DÜŞMANA YAKIN", "front", Color("2a2016"), Color("8a6a3e"))
	_lane_box("ARKA SAF · DÜŞMANDAN UZAK", "back", Color("132a36"), Color("3f7f96"))
	_render_bonds()


## The team's working bonds with their bonus; the commander's own lineage
## shows the stronger value it gives.
func _render_bonds() -> void:
	if bonds_box == null:
		return
	for c in bonds_box.get_children():
		c.queue_free()
	var list := TeamBonds.active(team)
	if list.is_empty():
		bonds_box.add_child(Art.label("Takımda çalışan bağ yok.", 13, Art.MUTED))
		return
	var boosted_id: String = TeamBonds.COMMANDER_BONDS.get(commander, "") if commander_known else ""
	for entry in list:
		var id: String = entry.id
		var n: int = entry.count
		var boosted := id == boosted_id
		var b: Dictionary = TeamBonds.BONDS[id]
		var chip := PanelContainer.new()
		var sb := StyleBoxFlat.new()
		sb.set_corner_radius_all(10)
		sb.bg_color = (b.color as Color).lerp(Art.PANEL, 0.8)
		sb.border_color = b.color
		sb.set_border_width_all(2 if boosted else 1)
		sb.content_margin_left = 8
		sb.content_margin_right = 8
		sb.content_margin_top = 3
		sb.content_margin_bottom = 3
		chip.add_theme_stylebox_override("panel", sb)
		var text := "%s %d · %s" % [b.name, n, TeamBonds.effect_text(id, n, boosted)]
		if boosted:
			text += " (komutanla)"
		var l := Art.label(text, 12, Art.INK, true)
		# HFlowContainer wraps whole chips. A wrapping label advertises a
		# near-zero minimum width and can push the entire formation offscreen.
		l.autowrap_mode = TextServer.AUTOWRAP_OFF
		chip.add_child(l)
		bonds_box.add_child(chip)


func _lane_box(title: String, lane_id: String, bg: Color, edge: Color) -> void:
	var box := PanelContainer.new()
	var sb := Art.panel_style(bg, 14, edge)
	sb.shadow_size = 0
	sb.content_margin_left = 8
	sb.content_margin_right = 8
	sb.content_margin_top = 8
	sb.content_margin_bottom = 10
	box.add_theme_stylebox_override("panel", sb)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 8)
	box.add_child(v)
	var pill := Art.soft_box(Art.PANEL_LIGHT, Art.BORDER)
	pill.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	pill.add_child(Art.label(title, 12, Art.ON_SLATE, true))
	v.add_child(pill)
	var row := HBoxContainer.new()
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	row.add_theme_constant_override("separation", 6)
	var count := 0
	for i in team.size():
		if str(lanes[i]) != lane_id:
			continue
		row.add_child(_hero_tile(i))
		count += 1
	if count == 0:
		var empty := Art.label("Bu safta kahraman yok", 14, Art.MUTED)
		empty.custom_minimum_size = Vector2(0, 60)
		empty.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		row.add_child(empty)
	v.add_child(row)
	rows_box.add_child(box)


func _hero_tile(i: int) -> Control:
	var hero: Dictionary = team[i]
	var name := str(hero.get("name", ""))
	var card := PanelContainer.new()
	var sb := Art.panel_style(Art.SURFACE, 12, Art.BORDER)
	sb.shadow_size = 0
	sb.content_margin_left = 4
	sb.content_margin_right = 4
	sb.content_margin_top = 4
	sb.content_margin_bottom = 4
	card.add_theme_stylebox_override("panel", sb)
	card.custom_minimum_size = Vector2(86, 0)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 3)
	card.add_child(v)
	var role := Art.label(Art.role_name(str(hero.get("displayRole", hero.get("role", "")))).to_upper(), 10, Art.MUTED, true)
	role.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	v.add_child(role)
	var pic := Art.portrait(name, 64, str(Art.hero_named(name).get("rarity", "")))
	pic.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	# Round portraits, as on the website's formation board.
	var round_frame: StyleBoxFlat = pic.get_theme_stylebox("panel")
	round_frame.set_corner_radius_all(32)
	v.add_child(pic)
	var n := Art.label(name, 12, Art.INK, true)
	n.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	n.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	n.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	n.custom_minimum_size.y = n.get_line_height() * 2 + n.get_theme_constant("line_spacing")
	v.add_child(n)
	var bond_id := TeamBonds.bond_of(name)
	if bond_id != "":
		var bl := Art.label(TeamBonds.BONDS[bond_id].name, 10, (TeamBonds.BONDS[bond_id].color as Color).lightened(0.2), true)
		bl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		v.add_child(bl)
	var power := PanelContainer.new()
	var psb := Art.panel_style(Art.SLATE, 8, Art.SLATE)
	psb.shadow_size = 0
	psb.content_margin_top = 2
	psb.content_margin_bottom = 2
	power.add_theme_stylebox_override("panel", psb)
	var pl := Art.label("GÜÇ %d" % int(hero.get("power", 0)), 11, Color("f2d27a"), true)
	pl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	power.add_child(pl)
	v.add_child(power)
	var front := str(lanes[i]) == "front"
	var move := Art.button("↓ Arka safa" if front else "↑ Ön safa", false, 11)
	# Leave room for five tiles, including the scroll bar on short screens.
	for state in ["normal", "hover", "pressed", "disabled", "focus"]:
		var style := move.get_theme_stylebox(state)
		style.content_margin_left = 6
		style.content_margin_right = 6
	move.custom_minimum_size = Vector2(0, 30)
	move.pressed.connect(_toggle_lane.bind(i))
	v.add_child(move)
	return card


func _toggle_lane(i: int) -> void:
	if busy:
		return
	lanes[i] = "back" if str(lanes[i]) == "front" else "front"
	_build_rows()
	_load_previews()


func _build_commanders() -> void:
	for c in Art.COMMANDERS:
		var b := Button.new()
		b.custom_minimum_size = Vector2(0, 118)
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		b.clip_contents = true
		var v := VBoxContainer.new()
		v.set_anchors_preset(Control.PRESET_FULL_RECT)
		v.mouse_filter = Control.MOUSE_FILTER_IGNORE
		var pic := TextureRect.new()
		pic.texture = Art.commander_texture(c.id)
		pic.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		pic.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
		pic.size_flags_vertical = Control.SIZE_EXPAND_FILL
		pic.mouse_filter = Control.MOUSE_FILTER_IGNORE
		v.add_child(pic)
		var short_name: String = c.name.split(" ")[0]
		var l := Art.label(short_name, 14, Art.TEXT, true)
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		l.mouse_filter = Control.MOUSE_FILTER_IGNORE
		v.add_child(l)
		var own_bond: String = TeamBonds.COMMANDER_BONDS.get(c.id, "")
		var working := false
		for entry in TeamBonds.active(team):
			if entry.id == own_bond:
				working = true
		if working:
			var bond_note := Art.label("+%s bağı" % TeamBonds.BONDS[own_bond].name, 10, Art.GOLD_INK, true)
			bond_note.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
			bond_note.mouse_filter = Control.MOUSE_FILTER_IGNORE
			v.add_child(bond_note)
		b.add_child(v)
		b.pressed.connect(_pick_commander.bind(c.id))
		commander_row.add_child(b)
		commander_cards[c.id] = b
	_paint_commanders()


func _paint_commanders() -> void:
	for id in commander_cards:
		var selected: bool = id == commander
		var sb := Art.panel_style(Art.SELECTED_BG if selected else Art.SURFACE, 14, Art.GOLD_INK if selected else Art.BORDER)
		sb.set_border_width_all(3 if selected else 1)
		sb.content_margin_left = 4
		sb.content_margin_right = 4
		sb.content_margin_top = 4
		sb.content_margin_bottom = 4
		var disabled: bool = locked_commander != "" and id != locked_commander
		for s in ["normal", "hover", "pressed", "focus", "disabled"]:
			commander_cards[id].add_theme_stylebox_override(s, sb)
		commander_cards[id].disabled = disabled
		commander_cards[id].modulate = Color(1, 1, 1, 0.35 if disabled else 1.0)
	var info := Art.commander_info(commander)
	var preview: Dictionary = previews.get(commander, {})
	var totals: Dictionary = preview.get("totals", {})
	if totals.is_empty():
		stats_label.text = "%s: %s" % [info.name, info.detail]
	else:
		var delta: Dictionary = preview.get("delta", {})
		stats_label.text = "%s\nSaldırı %d (%+d)  ·  Savunma %d (%+d)  ·  Can %d (%+d)" % [
			info.name, int(totals.get("attack", 0)), int(delta.get("attack", 0)),
			int(totals.get("defense", 0)), int(delta.get("defense", 0)),
			int(totals.get("maxHp", 0)), int(delta.get("maxHp", 0))]


func _pick_commander(id: String) -> void:
	commander = id
	commander_known = true
	_paint_commanders()
	_render_bonds()


func _load_previews() -> void:
	var res: Dictionary = await Api.post("/api/battle-auction-commanders", {
		"code": Session.room_code, "token": Session.room_token, "matchKey": match_key,
		"formation": _formation(), "matchCommanderSelection": 1})
	if not is_instance_valid(self):
		return
	start_button.disabled = false
	commander_known = true
	if not res.ok:
		_paint_commanders()
		_render_bonds()
		return
	previews.clear()
	for option in res.data.get("options", []):
		previews[str(option.get("commanderId", ""))] = option
	var carried = res.data.get("seriesCommander")
	if carried is Dictionary:
		locked_commander = str(carried.get("commanderId", ""))
		commander = locked_commander
	_paint_commanders()
	_render_bonds()


func _start() -> void:
	if busy:
		return
	busy = true
	start_button.disabled = true
	start_button.text = "Arena hazırlanıyor…"
	var res: Dictionary = await Api.post("/api/battle-auction-commander", Session.room_body({
		"matchKey": match_key, "commanderId": commander, "formation": _formation(),
		"matchCommanderSelection": 1}))
	if not is_instance_valid(self):
		return
	if res.ok:
		main.go("arena")
	else:
		main.toast(res.error)
		busy = false
		start_button.disabled = false
		start_button.text = "Savaşa başla"
