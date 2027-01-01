extends VBoxContainer
## First screen: pick a player name and play as a guest.

var main
var name_edit: LineEdit
var play_button: Button


func setup(main_node, _params: Dictionary) -> void:
	main = main_node
	add_theme_constant_override("separation", 18)
	var spacer := Control.new()
	spacer.custom_minimum_size = Vector2(0, 30)
	add_child(spacer)
	var title := Art.label("HERO AUCTION", 40, Art.GOLD, true)
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	add_child(title)
	var sub := Art.label("Kahramanları açık artırmada kazan, takımını kur, arenada savaş.", 17, Art.MUTED)
	sub.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	add_child(sub)

	var art := HBoxContainer.new()
	art.alignment = BoxContainer.ALIGNMENT_CENTER
	art.add_theme_constant_override("separation", -26)
	art.size_flags_vertical = Control.SIZE_EXPAND_FILL
	for i in Art.COMMANDERS.size():
		var rect := TextureRect.new()
		rect.texture = Art.commander_texture(Art.COMMANDERS[i].id)
		rect.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		rect.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		rect.custom_minimum_size = Vector2(150, 300)
		rect.size_flags_vertical = Control.SIZE_EXPAND_FILL
		art.add_child(rect)
	add_child(art)

	var card := Art.panel()
	var box := VBoxContainer.new()
	box.add_theme_constant_override("separation", 12)
	card.add_child(box)
	box.add_child(Art.label("Oyuncu adın", 17, Art.MUTED))
	name_edit = LineEdit.new()
	name_edit.placeholder_text = "Örn. Kartal"
	name_edit.max_length = 20
	name_edit.custom_minimum_size = Vector2(0, 54)
	name_edit.text = Session.user_name
	box.add_child(name_edit)
	play_button = Art.button("Misafir olarak oyna", true)
	play_button.pressed.connect(_on_play)
	box.add_child(play_button)
	var note := Art.label("Misafir hesabı bu cihazda saklanır.", 14, Art.MUTED)
	note.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	box.add_child(note)
	add_child(card)

	main.snapshot("01-login")
	if main.autoplay:
		name_edit.text = "Deneme"
		await get_tree().create_timer(0.5).timeout
		_on_play()


func _on_play() -> void:
	var player_name := name_edit.text.strip_edges()
	if player_name == "":
		player_name = "Oyuncu"
	play_button.disabled = true
	play_button.text = "Giriş yapılıyor…"
	var res: Dictionary = await Session.login_guest(player_name)
	if not is_instance_valid(self):
		return
	if res.ok:
		main.go("home")
	else:
		main.toast(res.error)
		play_button.disabled = false
		play_button.text = "Misafir olarak oyna"
