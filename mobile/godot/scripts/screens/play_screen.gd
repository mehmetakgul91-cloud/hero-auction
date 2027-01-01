extends VBoxContainer
## "Oyna" panel like the website: bot match with difficulty, series length and
## reward, online duel (always three battles) and private room with its own
## series length.

const MatchStart := preload("res://scripts/match_start.gd")
const SeriesRules := preload("res://scripts/series_rules.gd")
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
var bot_length := SeriesRules.DEFAULT_LENGTH
var room_length := SeriesRules.DEFAULT_LENGTH
var bot_length_buttons: Dictionary = {}
var room_length_buttons: Dictionary = {}
var all_buttons: Array[Button] = []


func setup(main_node, _params: Dictionary) -> void:
	main = main_node
	add_theme_constant_override("separation", 10)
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
	bot.add_child(_length_row(bot_length_buttons, _select_bot_length))
	reward_label = Art.label("", 14, Art.MUTED)
	reward_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	reward_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	bot.add_child(reward_label)
	var go := Art.button("HEMEN OYNA  →", true, 19)
	go.pressed.connect(func(): _start_bot(selected))
	bot.add_child(go)
	all_buttons.append(go)
	_select_bot_length(bot_length)
	_select("easy")

	# Çevrimiçi düello
	var duel := _mode_card(col, "res://assets/ui/lobby/play-duel.webp", "ÇEVRİMİÇİ", "Çevrimiçi düello")
	duel.add_child(Art.label("Giriş kişi başı 50 altın · %d turluk seri" % SeriesRules.DUEL_LENGTH, 14, Art.MUTED))
	var find := Art.button("RAKİP BUL  →", "blue", 18)
	find.pressed.connect(_find_match)
	duel.add_child(find)
	all_buttons.append(find)

	# Özel oda
	var room := _mode_card(col, "res://assets/ui/lobby/play-room.webp", "ARKADAŞINLA", "Özel oda")
	room.add_child(Art.label("Oda oluştur, kodu arkadaşına ver ya da onun odasına katıl.", 14, Art.MUTED))
	room.add_child(_length_row(room_length_buttons, _select_room_length))
	_select_room_length(room_length)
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


## "1 tur · 3 tur · 5 tur · 7 tur", as the website's series choice.
func _length_row(buttons: Dictionary, on_pick: Callable) -> HBoxContainer:
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 6)
	for n in SeriesRules.LENGTHS:
		var b := Art.button("%d tur" % n, false, 14)
		b.custom_minimum_size = Vector2(0, 42)
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		b.pressed.connect(on_pick.bind(n))
		row.add_child(b)
		buttons[n] = b
		all_buttons.append(b)
	return row


func _mark(buttons: Dictionary, chosen) -> void:
	for key in buttons:
		var b: Button = buttons[key]
		var on: bool = key == chosen
		var sb := Art.panel_style(Color("d9e4df") if on else Art.PANEL_LIGHT, 14, Color("508675") if on else Color("aebbc2"))
		sb.shadow_size = 0
		if on:
			sb.set_border_width_all(2)
		for state in ["normal", "hover", "pressed", "focus"]:
			b.add_theme_stylebox_override(state, sb)


func _select(id: String) -> void:
	selected = id
	_mark(difficulty_buttons, id)
	_show_reward()


func _select_bot_length(n: int) -> void:
	bot_length = n
	_mark(bot_length_buttons, n)
	if reward_label != null:
		_show_reward()


func _select_room_length(n: int) -> void:
	room_length = n
	_mark(room_length_buttons, n)


## The winner's gold for the chosen difficulty and series, as the website
## adds it up: the one-battle reward plus the series bonus.
func _show_reward() -> void:
	var economy: Dictionary = Session.bot_economy.get("difficulties", {})
	var gold := int(economy.get(selected, {}).get("gold", 0))
	if gold <= 0:
		reward_label.text = "Giriş ücretsiz · Lig puanı değişmez"
		return
	if bot_length > 1 and SeriesRules.GOLD_FACTOR.has(selected):
		gold += SeriesRules.bonus_gold(bot_length, selected)
	var dust := int(economy.get(selected, {}).get("magicDust", 0))
	var prize := "%d altın" % gold + (" + %d büyü tozu" % dust if dust > 0 else "")
	var what := "Seri galibiyeti" if bot_length > 1 else "Galibiyet ödülü"
	reward_label.text = "%s: %s%s · Giriş ücretsiz · Lig puanı değişmez" % [what, prize, SeriesRules.chance_text(bot_length)]


func _set_busy(value: bool) -> void:
	busy = value
	for b in all_buttons:
		b.disabled = value


func _start_bot(difficulty: String) -> void:
	await _start(func(): return await MatchStart.bot(difficulty, bot_length))


func _find_match() -> void:
	await _start(func(): return await MatchStart.duel())


func _create_room() -> void:
	await _start(func(): return await MatchStart.create_room(room_length))


func _join_room() -> void:
	var code := code_edit.text.strip_edges()
	if code == "":
		return
	await _start(func(): return await MatchStart.join_room(code))


## Runs one start request with the buttons locked, then opens the match.
func _start(request: Callable) -> void:
	if busy:
		return
	_set_busy(true)
	requesting = true
	var result: Dictionary = await request.call()
	if not is_instance_valid(self):
		return
	requesting = false
	if result.ok:
		main.go(result.screen)
		return
	main.toast(result.error)
	_set_busy(false)
