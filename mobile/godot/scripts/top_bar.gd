extends PanelContainer
## Top bar on the main screens, like the website's lobby masthead: crest,
## player name, currencies and the menu button on a dark navy panel with a
## short gold line. Diamonds and magic dust show only when the server reports
## them.

signal menu_pressed

const HEIGHT := 60
const GOLD_LINE := Color("e7c781")

var name_label: Label
var gold_label: Label
var diamond_box: PanelContainer
var diamond_label: Label
var dust_box: PanelContainer
var dust_label: Label
var style: StyleBoxFlat
var glass := false


func _ready() -> void:
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color("0e1c30")
	sb.border_color = Color(0.345, 0.443, 0.549, 0.45)
	sb.set_border_width_all(1)
	sb.set_corner_radius_all(16)
	sb.shadow_color = Color(0, 0, 0, 0.45)
	sb.shadow_size = 10
	sb.shadow_offset = Vector2(0, 4)
	sb.content_margin_left = 10
	sb.content_margin_right = 6
	sb.content_margin_top = 6
	sb.content_margin_bottom = 6
	sb.anti_aliasing = true
	style = sb
	add_theme_stylebox_override("panel", sb)
	set_glass(glass)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 6)
	add_child(row)

	var crest := TextureRect.new()
	crest.texture = load("res://assets/ui/lobby/lobby-crest.svg")
	crest.custom_minimum_size = Vector2(30, 34)
	crest.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	crest.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	row.add_child(crest)

	var who := VBoxContainer.new()
	who.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	who.alignment = BoxContainer.ALIGNMENT_CENTER
	who.add_theme_constant_override("separation", 0)
	name_label = Art.label("", 16, Color("f7f4e9"), true)
	name_label.clip_text = true
	name_label.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	who.add_child(name_label)
	var brand := Art.label("HERO AUCTION", 9, Art.GOLD_INK, true)
	brand.add_theme_constant_override("line_spacing", 0)
	who.add_child(brand)
	row.add_child(who)

	var gold := _chip("●", Color("e5c27b"))
	gold_label = gold.label
	row.add_child(gold.box)
	var diamond := _chip("◆", Color("a2e6ff"))
	diamond_box = diamond.box
	diamond_label = diamond.label
	row.add_child(diamond_box)
	var dust := _chip("✦", Color("c6a4f0"))
	dust_box = dust.box
	dust_label = dust.label
	row.add_child(dust_box)

	var menu := Button.new()
	menu.flat = true
	menu.custom_minimum_size = Vector2(40, 44)
	menu.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	menu.icon = _menu_icon()
	menu.icon_alignment = HORIZONTAL_ALIGNMENT_CENTER
	menu.focus_mode = Control.FOCUS_NONE
	menu.tooltip_text = "Menü"
	menu.pressed.connect(func(): menu_pressed.emit())
	row.add_child(menu)
	refresh()


func _draw() -> void:
	# The website's short gold line on the top edge of the masthead.
	draw_rect(Rect2(18, 0, 58, 2), GOLD_LINE)


## Shows the latest balances from Session.
func refresh() -> void:
	name_label.text = Session.user_name
	gold_label.text = _number(Session.gold)
	diamond_box.visible = Session.diamonds >= 0
	diamond_label.text = _number(Session.diamonds)
	dust_box.visible = Session.magic_dust >= 0
	dust_label.text = _number(Session.magic_dust)


## 1240 -> "1.240", the way the website writes amounts.
static func _number(value: int) -> String:
	var digits := str(absi(value))
	var out := ""
	while digits.length() > 3:
		out = "." + digits.right(3) + out
		digits = digits.left(digits.length() - 3)
	return ("-" if value < 0 else "") + digits + out


## See-through over the home screen's moving arena: a plain dark tint, no blur.
func set_glass(on: bool) -> void:
	glass = on
	if style == null:
		return
	style.bg_color = Color(0.043, 0.071, 0.125, 0.62) if on else Color("0e1c30")
	style.shadow_size = 0 if on else 10


func _chip(glyph: String, color: Color) -> Dictionary:
	var box := PanelContainer.new()
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color(0.043, 0.078, 0.141, 0.85)
	sb.border_color = Color(0.769, 0.612, 0.306, 0.4)
	sb.set_border_width_all(1)
	sb.set_corner_radius_all(10)
	sb.content_margin_left = 7
	sb.content_margin_right = 7
	sb.content_margin_top = 3
	sb.content_margin_bottom = 3
	box.add_theme_stylebox_override("panel", sb)
	box.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 4)
	box.add_child(row)
	row.add_child(Art.label(glyph, 12, color, true))
	var l := Art.label("", 13, Color("f5eddc"), true)
	row.add_child(l)
	return {"box": box, "label": l}


func _menu_icon() -> Texture2D:
	var img := Image.create_empty(20, 16, false, Image.FORMAT_RGBA8)
	img.fill(Color(0, 0, 0, 0))
	for i in 3:
		img.fill_rect(Rect2i(0, i * 6, 20, 3), Color("c9d6e6"))
	return ImageTexture.create_from_image(img)
