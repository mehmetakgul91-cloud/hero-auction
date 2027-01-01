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
var busy := false


func setup(main_node, _params: Dictionary) -> void:
	main = main_node
	add_theme_constant_override("separation", 16)

	var header := HBoxContainer.new()
	var who := VBoxContainer.new()
	who.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	who.add_child(Art.label("Hoş geldin", 15, Art.MUTED))
	who.add_child(Art.label(Session.user_name, 24, Art.TEXT, true))
	header.add_child(who)
	var gold := Art.panel(Art.PANEL_LIGHT)
	gold_label = Art.label("%d altın" % Session.gold, 18, Art.GOLD, true)
	gold.add_child(gold_label)
	header.add_child(gold)
	add_child(header)

	var hero := Art.panel()
	var hbox := VBoxContainer.new()
	hbox.add_theme_constant_override("separation", 10)
	hero.add_child(hbox)
	hbox.add_child(Art.label("Bilgisayara karşı", 26, Art.GOLD, true))
	hbox.add_child(Art.label("20 krediyle 5 kahramanlık takım kur. Açık artırmayı kazan, komutanını seç ve arenada savaş.", 16, Art.MUTED))
	var economy: Dictionary = Session.bot_economy.get("difficulties", {})
	for d in DIFFICULTIES:
		var reward := int(economy.get(d.id, {}).get("gold", 0))
		var text: String = d.name if reward == 0 else "%s  ·  galibiyette %d altın" % [d.name, reward]
		var b := Art.button(text, d.id == "easy")
		b.pressed.connect(_start_bot.bind(d.id))
		hbox.add_child(b)
		buttons.append(b)
	add_child(hero)

	var spacer := Control.new()
	spacer.size_flags_vertical = Control.SIZE_EXPAND_FILL
	add_child(spacer)

	var info := Art.label("Arkadaşla oynama, sefer ve Google girişi sonraki sürümde.", 14, Art.MUTED)
	info.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	add_child(info)
	var out := Art.button("Çıkış yap", false, 16)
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
