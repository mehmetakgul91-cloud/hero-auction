extends VBoxContainer
## After the auction: choose front/back rows and a commander, then start the battle.

var main
var seat := 0
var match_key := ""
var team: Array = []
var positions: Array = [0, 1, 2, 3, 4]
var lanes: Array = []
var commander := "attack"
var locked_commander := ""
var previews: Dictionary = {}
var busy := false

var rows_box: VBoxContainer
var commander_row: HBoxContainer
var commander_cards: Dictionary = {}
var stats_label: Label
var start_button: Button


func setup(main_node, _params: Dictionary) -> void:
	main = main_node
	add_theme_constant_override("separation", 12)
	var title := Art.label("TAKIM HAZIRLIĞI", 26, Art.INK, true)
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	add_child(title)
	var hint := Art.label("Kahramana dokunarak ön ya da arka safa al. Öndekiler darbeleri karşılar.", 15, Art.MUTED)
	hint.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	add_child(hint)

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
	start_button = Art.button("Savaşa başla", true, 22)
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
		main.go("home")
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
	for i in team.size():
		var hero: Dictionary = team[i]
		var row := Button.new()
		row.custom_minimum_size = Vector2(0, 84)
		row.flat = true
		var front := str(lanes[i]) == "front"
		var sb := Art.panel_style(Art.RED_SOFT if front else Art.BLUE_SOFT, 16, Color("d2a9b1") if front else Color("9fb7c9"))
		sb.shadow_size = 0
		for s in ["normal", "hover", "pressed", "focus"]:
			row.add_theme_stylebox_override(s, sb)
		var h := HBoxContainer.new()
		h.set_anchors_preset(Control.PRESET_FULL_RECT)
		h.offset_left = 10
		h.offset_right = -12
		h.add_theme_constant_override("separation", 12)
		h.mouse_filter = Control.MOUSE_FILTER_IGNORE
		var pic := Art.portrait(str(hero.get("name", "")), 66, str(Art.hero_named(str(hero.get("name", ""))).get("rarity", "")))
		pic.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		pic.mouse_filter = Control.MOUSE_FILTER_IGNORE
		h.add_child(pic)
		var text := VBoxContainer.new()
		text.alignment = BoxContainer.ALIGNMENT_CENTER
		text.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		text.mouse_filter = Control.MOUSE_FILTER_IGNORE
		var n := Art.label(str(hero.get("name", "")), 19, Art.TEXT, true)
		n.mouse_filter = Control.MOUSE_FILTER_IGNORE
		text.add_child(n)
		var m := Art.label("%s  ·  güç %d" % [Art.role_name(str(hero.get("displayRole", hero.get("role", "")))), int(hero.get("power", 0))], 15, Art.MUTED)
		m.mouse_filter = Control.MOUSE_FILTER_IGNORE
		text.add_child(m)
		h.add_child(text)
		var lane := Art.label("ÖN SAF" if front else "ARKA SAF", 14, Art.RED if front else Art.BLUE, true)
		lane.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		lane.mouse_filter = Control.MOUSE_FILTER_IGNORE
		h.add_child(lane)
		row.add_child(h)
		row.pressed.connect(_toggle_lane.bind(i))
		rows_box.add_child(row)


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
		b.add_child(v)
		b.pressed.connect(_pick_commander.bind(c.id))
		commander_row.add_child(b)
		commander_cards[c.id] = b
	_paint_commanders()


func _paint_commanders() -> void:
	for id in commander_cards:
		var selected: bool = id == commander
		var sb := Art.panel_style(Color("f3ead3") if selected else Art.SURFACE, 14, Art.GOLD_INK if selected else Art.BORDER)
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
	_paint_commanders()


func _load_previews() -> void:
	var res: Dictionary = await Api.post("/api/battle-auction-commanders", {
		"code": Session.room_code, "token": Session.room_token, "matchKey": match_key,
		"formation": _formation(), "matchCommanderSelection": 1})
	if not is_instance_valid(self):
		return
	start_button.disabled = false
	if not res.ok:
		_paint_commanders()
		return
	previews.clear()
	for option in res.data.get("options", []):
		previews[str(option.get("commanderId", ""))] = option
	var carried = res.data.get("seriesCommander")
	if carried is Dictionary:
		locked_commander = str(carried.get("commanderId", ""))
		commander = locked_commander
	_paint_commanders()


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
