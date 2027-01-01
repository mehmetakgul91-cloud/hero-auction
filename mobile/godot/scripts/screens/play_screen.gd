extends VBoxContainer
## "Oyna" panel like the website: bot match with difficulty and reward, online
## duel and private room. Series longer than one battle come in a later version.

const DIFFICULTIES := [
	{"id": "easy", "name": "Kolay", "level": 15},
	{"id": "medium", "name": "Orta", "level": 25},
	{"id": "hard", "name": "Zor", "level": 40},
]

var main
var selected := "easy"
var difficulty_buttons: Dictionary = {}
var reward_label: Label
var busy := false
var requesting := false
var code_edit: LineEdit
var all_buttons: Array[Button] = []


func setup(main_node, _params: Dictionary) -> void:
	main = main_node
	add_theme_constant_override("separation", 10)
	var head := HBoxContainer.new()
	var back := Art.back_button("← Ana menü")
	back.custom_minimum_size = Vector2(120, 40)
	back.pressed.connect(func(): main.back())
	head.add_child(back)
	var title := Art.label("Oyna", 26, Art.INK, true)
	title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	head.add_child(title)
	var pad := Control.new()
	pad.custom_minimum_size = Vector2(120, 0)
	head.add_child(pad)
	add_child(head)

	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	var col := VBoxContainer.new()
	col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	col.add_theme_constant_override("separation", 10)
	scroll.add_child(col)
	add_child(scroll)

	# Bilgisayar
	var bot := _mode_card(col, "res://assets/ui/lobby/play-practice.webp", "BİLGİSAYAR", "Bilgisayara karşı")
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 6)
	for d in DIFFICULTIES:
		var b := Art.button("%s · Sv. %d" % [d.name, d.level], false, 14)
		b.custom_minimum_size = Vector2(0, 48)
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		b.pressed.connect(_select.bind(d.id))
		row.add_child(b)
		difficulty_buttons[d.id] = b
		all_buttons.append(b)
	bot.add_child(row)
	reward_label = Art.label("", 14, Art.MUTED)
	reward_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	bot.add_child(reward_label)
	var go := Art.button("HEMEN OYNA  →", true, 19)
	go.pressed.connect(func(): _start_bot(selected))
	bot.add_child(go)
	all_buttons.append(go)
	_select("easy")

	# Çevrimiçi düello
	var duel := _mode_card(col, "res://assets/ui/lobby/play-duel.webp", "ÇEVRİMİÇİ", "Çevrimiçi düello")
	duel.add_child(Art.label("Giriş kişi başı 50 altın · tek savaş", 14, Art.MUTED))
	var find := Art.button("RAKİP BUL  →", "blue", 18)
	find.pressed.connect(_find_match)
	duel.add_child(find)
	all_buttons.append(find)

	# Özel oda
	var room := _mode_card(col, "res://assets/ui/lobby/play-room.webp", "ARKADAŞINLA", "Özel oda")
	room.add_child(Art.label("Oda oluştur, kodu arkadaşına ver ya da onun odasına katıl.", 14, Art.MUTED))
	var create := Art.button("ODA OLUŞTUR", false, 17)
	create.pressed.connect(_create_room)
	room.add_child(create)
	all_buttons.append(create)
	var join_row := HBoxContainer.new()
	join_row.add_theme_constant_override("separation", 8)
	code_edit = LineEdit.new()
	code_edit.placeholder_text = "Oda kodu"
	code_edit.max_length = 3
	code_edit.custom_minimum_size = Vector2(0, 50)
	code_edit.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	join_row.add_child(code_edit)
	var join := Art.button("KATIL", false, 17)
	join.custom_minimum_size = Vector2(110, 50)
	join.pressed.connect(_join_room)
	join_row.add_child(join)
	all_buttons.append(join)
	room.add_child(join_row)

	main.snapshot("02b-play")
	if main.autoplay:
		await get_tree().create_timer(0.6).timeout
		_start_bot("easy")


## Called when the kept "Oyna" screen is shown again, e.g. after a match.
## A start that is still waiting for the server keeps the buttons disabled.
func on_shown(_params: Dictionary) -> void:
	if not requesting:
		_set_busy(false)


func _mode_card(parent: Control, art_path: String, kicker: String, title: String) -> VBoxContainer:
	var card := Art.panel()
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 8)
	card.add_child(v)
	var banner := TextureRect.new()
	banner.texture = load(art_path)
	banner.custom_minimum_size = Vector2(0, 110)
	banner.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	banner.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	var clip := PanelContainer.new()
	var sb := StyleBoxFlat.new()
	sb.set_corner_radius_all(12)
	sb.bg_color = Art.SLATE
	clip.add_theme_stylebox_override("panel", sb)
	clip.clip_children = CanvasItem.CLIP_CHILDREN_AND_DRAW
	clip.add_child(banner)
	v.add_child(clip)
	v.add_child(Art.label(kicker, 12, Art.GOLD_INK, true))
	v.add_child(Art.label(title, 22, Art.INK, true))
	parent.add_child(card)
	return v


func _select(id: String) -> void:
	selected = id
	for key in difficulty_buttons:
		var b: Button = difficulty_buttons[key]
		var on: bool = key == id
		var sb := Art.panel_style(Color("d9e4df") if on else Art.PANEL_LIGHT, 14, Color("508675") if on else Color("aebbc2"))
		sb.shadow_size = 0
		if on:
			sb.set_border_width_all(2)
		for state in ["normal", "hover", "pressed", "focus"]:
			b.add_theme_stylebox_override(state, sb)
	var economy: Dictionary = Session.bot_economy.get("difficulties", {})
	var gold := int(economy.get(id, {}).get("gold", 0))
	reward_label.text = "Galibiyet ödülü: %d altın · Giriş ücretsiz · Lig puanı değişmez" % gold if gold > 0 else "Giriş ücretsiz · Lig puanı değişmez"


func _set_busy(value: bool) -> void:
	busy = value
	for b in all_buttons:
		b.disabled = value


func _start_bot(difficulty: String) -> void:
	if busy:
		return
	_set_busy(true)
	requesting = true
	if Session.bot_economy.is_empty():
		await Session.load_info()
	var res: Dictionary = await Api.post("/api/bot", {
		"authToken": Session.auth_token, "requestId": Api.uuid(), "difficulty": difficulty,
		"botTermsVersion": str(Session.bot_economy.get("version", "")), "seriesLength": 1, "name": Session.user_name})
	await _after_entry(res)


func _find_match() -> void:
	if busy:
		return
	_set_busy(true)
	requesting = true
	var res: Dictionary = await Api.post("/api/match", {"authToken": Session.auth_token, "name": Session.user_name, "seriesLength": 1})
	await _after_entry(res)


func _create_room() -> void:
	if busy:
		return
	_set_busy(true)
	requesting = true
	var res: Dictionary = await Api.post("/api/create", {"authToken": Session.auth_token, "name": Session.user_name, "seriesLength": 1})
	await _after_entry(res)


func _join_room() -> void:
	if busy or code_edit.text.strip_edges() == "":
		return
	_set_busy(true)
	requesting = true
	var res: Dictionary = await Api.post("/api/join", {"authToken": Session.auth_token, "name": Session.user_name,
		"code": code_edit.text.strip_edges()})
	await _after_entry(res)


func _after_entry(res: Dictionary) -> void:
	if not is_instance_valid(self):
		return
	if res.ok:
		requesting = false
		_enter(res.data)
		return
	if res.status == 409:
		var cur: Dictionary = await Api.post("/api/room/current", {"authToken": Session.auth_token})
		if cur.ok and cur.data.get("room") is Dictionary:
			requesting = false
			_enter(cur.data)
			return
	requesting = false
	main.toast(res.error)
	_set_busy(false)


func _enter(data: Dictionary) -> void:
	var room: Dictionary = data.get("room", {})
	Session.set_room(str(room.get("code", "")), str(data.get("token", "")), room)
	main.go("prepare" if str(room.get("phase", "")) == "finished" else "auction")
