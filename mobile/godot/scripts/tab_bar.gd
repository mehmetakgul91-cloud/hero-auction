extends PanelContainer
## Bottom tab bar on the main screens: five tabs with Oyna in the middle.
## Tabs that are not open yet are dimmed with a "Yakında" badge.

signal tab_pressed(id: String)

const TABS := [
	{"id": "heroes", "label": "Kahramanlar", "icon": "res://assets/ui/lobby/lobby-heroes.webp", "open": true},
	{"id": "commander", "label": "Komutan", "icon": "res://assets/commanders/attack.webp", "open": false},
	{"id": "play", "label": "Oyna", "icon": "res://assets/ui/lobby/home-play-arena.webp", "open": true},
	{"id": "store", "label": "Mağaza", "icon": "res://assets/ui/lobby/lobby-store.webp", "open": false},
	{"id": "social", "label": "Sosyal", "icon": "res://assets/ui/lobby/lobby-friends.webp", "open": false},
]
const HEIGHT := 76

var style: StyleBoxFlat
var labels: Dictionary = {}
var frames: Dictionary = {}
var active := ""
var bottom_inset := 0


static func is_open(id: String) -> bool:
	for t in TABS:
		if t.id == id:
			return bool(t.open)
	return false


## Tab ids in bar order, left to right.
static func order() -> Array[String]:
	var ids: Array[String] = []
	for t in TABS:
		ids.append(str(t.id))
	return ids


func _ready() -> void:
	style = StyleBoxFlat.new()
	style.bg_color = Art.SURFACE
	style.border_color = Art.BORDER
	style.border_width_top = 1
	style.shadow_color = Color(0, 0, 0, 0.08)
	style.shadow_size = 8
	style.content_margin_left = 6
	style.content_margin_right = 6
	style.content_margin_top = 6
	style.content_margin_bottom = 6
	add_theme_stylebox_override("panel", style)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 2)
	add_child(row)
	for t in TABS:
		row.add_child(_tab(t))
	set_bottom_inset(bottom_inset)
	if active != "":
		set_active(active)


## Room under the bar for the phone's home indicator.
func set_bottom_inset(px: int) -> void:
	bottom_inset = px
	if style:
		style.content_margin_bottom = 6 + px


func set_active(id: String) -> void:
	active = id
	for key in labels:
		var on: bool = key == id
		var l: Label = labels[key]
		l.add_theme_color_override("font_color", Art.INK if on else Art.MUTED)
		var f: StyleBoxFlat = frames[key]
		f.border_color = Art.GOLD if on else Art.BORDER
		f.set_border_width_all(2 if on else 1)


func _tab(t: Dictionary) -> Control:
	var id := str(t.id)
	var main_tab := id == "play"
	var b := Button.new()
	b.flat = true
	b.focus_mode = Control.FOCUS_NONE
	b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b.custom_minimum_size = Vector2(0, HEIGHT - 12)
	var v := VBoxContainer.new()
	v.set_anchors_preset(Control.PRESET_FULL_RECT)
	v.alignment = BoxContainer.ALIGNMENT_CENTER
	v.add_theme_constant_override("separation", 3)
	v.mouse_filter = Control.MOUSE_FILTER_IGNORE
	b.add_child(v)

	var frame := PanelContainer.new()
	frame.mouse_filter = Control.MOUSE_FILTER_IGNORE
	frame.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	var fsb := StyleBoxFlat.new()
	fsb.bg_color = Art.SLATE
	fsb.border_color = Art.BORDER
	fsb.set_border_width_all(1)
	fsb.set_corner_radius_all(12)
	frame.add_theme_stylebox_override("panel", fsb)
	frame.clip_children = CanvasItem.CLIP_CHILDREN_AND_DRAW
	var icon := TextureRect.new()
	icon.texture = load(str(t.icon))
	icon.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	icon.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	icon.custom_minimum_size = Vector2(58, 40) if main_tab else Vector2(34, 34)
	icon.mouse_filter = Control.MOUSE_FILTER_IGNORE
	frame.add_child(icon)
	v.add_child(frame)

	var l := Art.label(str(t.label), 11, Art.MUTED, true)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	v.add_child(l)

	if not bool(t.open):
		frame.modulate.a = 0.45
		l.modulate.a = 0.55
		var soon := Art.badge("Yakında", Art.GOLD_LIGHT, Art.GOLD_INK, 9)
		soon.mouse_filter = Control.MOUSE_FILTER_IGNORE
		b.add_child(soon)
		soon.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP)
		soon.position.y = -4

	b.pressed.connect(func(): tab_pressed.emit(id))
	labels[id] = l
	frames[id] = fsb
	return b
