extends VBoxContainer
## Lobby laid out like the website's home: account bar, then the illustrated
## menu tiles (Oyna, Komutan, Kahramanlar, Arkadaşlar, Mağaza, İletişim).

var main
var gold_label: Label


func setup(main_node, _params: Dictionary) -> void:
	main = main_node
	add_theme_constant_override("separation", 10)
	var bar := Art.account_bar("%d altın" % Session.gold)
	gold_label = bar.gold
	add_child(bar.root)

	var play := Art.art_tile(load("res://assets/ui/lobby/home-play-arena.webp"), "Oyna", Color("70ddff"), Color("237c9d"), Color("123249"), 190, "Bilgisayar · Düello · Özel oda")
	play.pressed.connect(func(): main.go("play"))
	add_child(play)

	var grid := GridContainer.new()
	grid.columns = 2
	grid.add_theme_constant_override("h_separation", 8)
	grid.add_theme_constant_override("v_separation", 8)
	var tiles := [
		["Komutan", "res://assets/commanders/attack.webp", Color("d3b27a"), Color("5e4d37"), Color("1c2131"), "commander"],
		["Kahramanlar", "res://assets/ui/lobby/lobby-heroes.webp", Color("ba9dff"), Color("49416d"), Color("191e34"), "heroes"],
		["Arkadaşlar", "res://assets/ui/lobby/lobby-friends.webp", Color("70ddff"), Color("24526c"), Color("101b2e"), "friends"],
		["Mağaza", "res://assets/ui/lobby/lobby-store.webp", Color("f4ce79"), Color("5b4528"), Color("211f2b"), "store"],
	]
	for t in tiles:
		var tile := Art.art_tile(load(t[1]), t[0], t[2], t[3], t[4], 128)
		tile.pressed.connect(_open.bind(t[5]))
		grid.add_child(tile)
	add_child(grid)
	var contact := Art.art_tile(load("res://assets/ui/lobby/lobby-contact.webp"), "İletişim", Color("8be3c9"), Color("2b5755"), Color("12252d"), 96)
	contact.pressed.connect(func(): OS.shell_open("mailto:destek@heroauction.com.tr"))
	add_child(contact)

	var spacer := Control.new()
	spacer.size_flags_vertical = Control.SIZE_EXPAND_FILL
	add_child(spacer)
	var out := Art.button("Çıkış yap", false, 14)
	out.custom_minimum_size = Vector2(0, 40)
	out.pressed.connect(func():
		Session.sign_out()
		main.go("login"))
	add_child(out)

	_refresh()
	main.snapshot("02-home")
	if main.autoplay:
		await get_tree().create_timer(0.6).timeout
		main.go("play")


## Called when the lobby is shown again (it is kept alive between visits).
func on_shown(_params: Dictionary) -> void:
	_refresh()


func _open(where: String) -> void:
	match where:
		"heroes":
			main.go(where)
		_:
			main.toast("Bu bölüm uygulamanın sonraki sürümünde açılacak.")


func _refresh() -> void:
	await Session.check()
	if is_instance_valid(gold_label):
		gold_label.text = "%d altın" % Session.gold
	if Session.bot_economy.is_empty():
		await Session.load_info()
