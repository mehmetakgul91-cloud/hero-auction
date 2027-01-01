extends PanelContainer
## Top bar on the main screens: player name, currencies and the menu button.
## Diamonds and magic dust show only when the server reports them.

signal menu_pressed

const HEIGHT := 62

var name_label: Label
var gold_label: Label
var diamond_box: PanelContainer
var diamond_label: Label
var dust_box: PanelContainer
var dust_label: Label


func _ready() -> void:
	var sb := Art.panel_style(Art.PANEL, 16)
	sb.content_margin_left = 10
	sb.content_margin_right = 8
	sb.content_margin_top = 6
	sb.content_margin_bottom = 6
	add_theme_stylebox_override("panel", sb)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 6)
	add_child(row)

	var crest := TextureRect.new()
	crest.texture = load("res://assets/ui/lobby/lobby-crest.svg")
	crest.custom_minimum_size = Vector2(32, 32)
	crest.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	crest.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	row.add_child(crest)

	var who := VBoxContainer.new()
	who.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	who.alignment = BoxContainer.ALIGNMENT_CENTER
	who.add_theme_constant_override("separation", 0)
	who.add_child(Art.label("HERO AUCTION", 10, Art.GOLD_INK, true))
	name_label = Art.label("", 16, Art.INK, true)
	name_label.clip_text = true
	name_label.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	who.add_child(name_label)
	row.add_child(who)

	var gold := _chip(Color("f3ead3"), Color("d7b97d"), Art.GOLD_INK)
	gold_label = gold.label
	row.add_child(gold.box)
	var diamond := _chip(Art.BLUE_SOFT, Color("9cb9dc"), Art.BLUE)
	diamond_box = diamond.box
	diamond_label = diamond.label
	row.add_child(diamond_box)
	var dust := _chip(Color("ece4f6"), Color("b9a2dc"), Color("6b4a9e"))
	dust_box = dust.box
	dust_label = dust.label
	row.add_child(dust_box)

	var menu := Art.button("", false, 14)
	menu.custom_minimum_size = Vector2(44, 44)
	menu.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	menu.icon = _menu_icon()
	menu.icon_alignment = HORIZONTAL_ALIGNMENT_CENTER
	menu.focus_mode = Control.FOCUS_NONE
	menu.pressed.connect(func(): menu_pressed.emit())
	row.add_child(menu)
	refresh()


## Shows the latest balances from Session.
func refresh() -> void:
	name_label.text = Session.user_name
	gold_label.text = "%d altın" % Session.gold
	diamond_box.visible = Session.diamonds >= 0
	diamond_label.text = "%d elmas" % Session.diamonds
	dust_box.visible = Session.magic_dust >= 0
	dust_label.text = "%d toz" % Session.magic_dust


func _chip(bg: Color, border: Color, ink: Color) -> Dictionary:
	var box := Art.soft_box(bg, border)
	box.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	var l := Art.label("", 13, ink, true)
	box.add_child(l)
	return {"box": box, "label": l}


func _menu_icon() -> Texture2D:
	var img := Image.create_empty(20, 16, false, Image.FORMAT_RGBA8)
	img.fill(Color(0, 0, 0, 0))
	for i in 3:
		img.fill_rect(Rect2i(0, i * 6, 20, 3), Art.INK)
	return ImageTexture.create_from_image(img)
