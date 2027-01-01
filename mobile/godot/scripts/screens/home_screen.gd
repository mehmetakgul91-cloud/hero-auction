extends VBoxContainer
## Lobby: player header, gold and the bot match entry.

const DIFFICULTIES := [
	{"id": "easy", "name": "Kolay"},
	{"id": "medium", "name": "Orta"},
	{"id": "hard", "name": "Zor"},
]

var main
var gold_label: Label
var buttons: Array[Button] = []
var difficulty_buttons: Dictionary = {}
var selected := "easy"
var busy := false


func setup(main_node, _params: Dictionary) -> void:
	main = main_node
	add_theme_constant_override("separation", 14)

	# Header like the website's lobby bar: logo, player, gold.
	var header := Art.panel()
	var hrow := HBoxContainer.new()
	hrow.add_theme_constant_override("separation", 10)
	header.add_child(hrow)
	var logo := TextureRect.new()
	logo.texture = load("res://icon.svg")
	logo.custom_minimum_size = Vector2(44, 44)
	logo.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	logo.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	hrow.add_child(logo)
	var who := VBoxContainer.new()
	who.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	who.add_theme_constant_override("separation", 0)
	who.add_child(Art.label("HERO AUCTION", 13, Art.GOLD_INK, true))
	who.add_child(Art.label(Session.user_name, 22, Art.INK, true))
	hrow.add_child(who)
	var gold := Art.soft_box(Color("f3ead3"), Color("d7b97d"))
	gold.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	gold_label = Art.label("%d altın" % Session.gold, 17, Art.GOLD_INK, true)
	gold.add_child(gold_label)
	hrow.add_child(gold)
	add_child(header)

	var card := Art.panel()
	var box := VBoxContainer.new()
	box.add_theme_constant_override("separation", 12)
	card.add_child(box)
	box.add_child(Art.label("OYUN MODU", 12, Art.GOLD_INK, true))
	box.add_child(Art.label("Bilgisayara karşı", 26, Art.INK, true))
	box.add_child(Art.label("20 krediyle 10 kartlık açık artırmadan 5 kahramanlık takımını kur, komutanını seç ve arenada savaş.", 15, Art.MUTED))
	var economy: Dictionary = Session.bot_economy.get("difficulties", {})
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 8)
	for d in DIFFICULTIES:
		var reward := int(economy.get(d.id, {}).get("gold", 0))
		var b := Art.button("%s\n%d altın" % [d.name, reward] if reward > 0 else d.name, false, 16)
		b.custom_minimum_size = Vector2(0, 70)
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		b.toggle_mode = true
		b.pressed.connect(_select.bind(d.id))
		row.add_child(b)
		difficulty_buttons[d.id] = b
	box.add_child(row)
	var start := Art.button("MAÇA BAŞLA  →", true, 20)
	start.pressed.connect(func(): _start_bot(selected))
	box.add_child(start)
	buttons.append(start)
	var rules := Art.label("Giriş ücretsiz. Galibiyette sabit altın ödülü; lig puanı değişmez.", 13, Art.MUTED)
	rules.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	box.add_child(rules)
	add_child(card)
	_select("easy")

	var guide := Art.panel(Art.SOFT)
	var gbox := VBoxContainer.new()
	gbox.add_theme_constant_override("separation", 6)
	guide.add_child(gbox)
	gbox.add_child(Art.label("NASIL OYNANIR?", 12, Art.GOLD_INK, true))
	for line in ["1. Açık artırmada teklif ver ya da pas geç.", "2. Ön ve arka safını ayarla, komutanını seç.", "3. Arenada enerji dolunca komutan becerisini kullan."]:
		gbox.add_child(Art.label(line, 15, Art.INK))
	add_child(guide)

	var spacer := Control.new()
	spacer.size_flags_vertical = Control.SIZE_EXPAND_FILL
	add_child(spacer)
	var out := Art.button("Çıkış yap", false, 15)
	out.custom_minimum_size = Vector2(0, 44)
	out.pressed.connect(func():
		Session.sign_out()
		main.go("login"))
	add_child(out)

	_refresh()
	main.snapshot("02-home")
	if main.autoplay:
		await get_tree().create_timer(0.8).timeout
		_start_bot("easy")


func _select(id: String) -> void:
	selected = id
	for key in difficulty_buttons:
		var b: Button = difficulty_buttons[key]
		var on: bool = key == id
		b.button_pressed = on
		var sb := Art.panel_style(Color("d9e4df") if on else Art.PANEL_LIGHT, 14, Color("508675") if on else Color("aebbc2"))
		sb.shadow_size = 0
		if on:
			sb.set_border_width_all(2)
		for state in ["normal", "hover", "pressed", "focus"]:
			b.add_theme_stylebox_override(state, sb)


func _refresh() -> void:
	await Session.check()
	if is_instance_valid(gold_label):
		gold_label.text = "%d altın" % Session.gold
	if Session.bot_economy.is_empty():
		await Session.load_info()


func _set_busy(value: bool) -> void:
	busy = value
	for b in buttons:
		b.disabled = value
	for key in difficulty_buttons:
		difficulty_buttons[key].disabled = value


func _start_bot(difficulty: String) -> void:
	if busy:
		return
	_set_busy(true)
	if Session.bot_economy.is_empty():
		await Session.load_info()
	var res: Dictionary = await Api.post("/api/bot", {
		"authToken": Session.auth_token,
		"requestId": Api.uuid(),
		"difficulty": difficulty,
		"botTermsVersion": str(Session.bot_economy.get("version", "")),
		"seriesLength": 1,
		"name": Session.user_name,
	})
	if not is_instance_valid(self):
		return
	if res.ok:
		_enter(res.data)
		return
	if res.status == 409 and await _resume():
		return
	main.toast(res.error)
	_set_busy(false)


## Returns to an unfinished match, for example after the app was closed.
func _resume() -> bool:
	var res: Dictionary = await Api.post("/api/room/current", {"authToken": Session.auth_token})
	if res.ok and res.data.get("room") is Dictionary:
		_enter(res.data)
		return true
	return false


func _enter(data: Dictionary) -> void:
	var room: Dictionary = data.get("room", {})
	Session.set_room(str(room.get("code", "")), str(data.get("token", "")), room)
	if str(room.get("phase", "")) == "finished":
		main.go("prepare")
	else:
		main.go("auction")
