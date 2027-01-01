extends PanelContainer
## Bottom tab bar on the main screens. The five tabs are the website's main
## menu tiles, and each icon is a round crop of that tile's artwork. Oyna sits
## in the middle, larger and raised. Tabs whose screen is not written yet are
## dimmed with a "Yakında" badge (none at the moment).

signal tab_pressed(id: String)

const TABS := [
	{"id": "heroes", "label": "Kahramanlar", "icon": "res://assets/ui/lobby/lobby-heroes.webp", "open": true},
	{"id": "commander", "label": "Komutan", "icon": "res://assets/commanders/attack.webp", "open": true},
	{"id": "play", "label": "Oyna", "icon": "res://assets/ui/lobby/home-play-arena.webp", "open": true},
	{"id": "store", "label": "Mağaza", "icon": "res://assets/ui/lobby/lobby-store.webp", "open": true},
	{"id": "friends", "label": "Arkadaşlar", "icon": "res://assets/ui/lobby/lobby-friends.webp", "open": true},
]
const HEIGHT := 76
const ICON := 40.0
const MAIN_ICON := 60.0
## How far the Oyna icon rises above the bar.
const MAIN_LIFT := 26.0
const RING_ON := Color("e7c781")
const RING_OFF := Color("3a4a62")

var style: StyleBoxFlat
var labels: Dictionary = {}
var rings: Dictionary = {}
var icons: Dictionary = {}
var active := ""
var bottom_inset := 0
var glass := false
var pulse_time := 0.0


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
	style.bg_color = Color("0c1626")
	style.border_color = Color(0.345, 0.443, 0.549, 0.45)
	style.border_width_top = 1
	style.shadow_color = Color(0, 0, 0, 0.5)
	style.shadow_size = 12
	style.content_margin_left = 4
	style.content_margin_right = 4
	style.content_margin_top = 6
	style.content_margin_bottom = 6
	add_theme_stylebox_override("panel", style)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 0)
	add_child(row)
	for t in TABS:
		row.add_child(_tab(t))
	set_bottom_inset(bottom_inset)
	set_glass(glass)
	if active != "":
		set_active(active)


## Room under the bar for the phone's home indicator.
func set_bottom_inset(px: int) -> void:
	bottom_inset = px
	if style:
		style.content_margin_bottom = 6 + px


## See-through over the home screen's moving arena, with Oyna glowing.
func set_glass(on: bool) -> void:
	glass = on
	if style == null:
		return
	style.bg_color = Color(0.031, 0.055, 0.094, 0.66) if on else Color("0c1626")
	style.shadow_size = 0 if on else 12
	set_process(on)
	if not on and rings.has("play"):
		rings["play"].shadow_size = 6


func _process(delta: float) -> void:
	# The Oyna ring's glow breathes on the home screen.
	pulse_time += delta
	var s := 0.5 + 0.5 * sin(pulse_time * TAU / 2.2)
	var ring: StyleBoxFlat = rings.get("play")
	if ring:
		ring.shadow_size = int(6 + 12 * s)
		ring.shadow_color = Color(0.973, 0.808, 0.467, 0.35 + 0.45 * s)


func set_active(id: String) -> void:
	active = id
	for key in labels:
		var on: bool = key == id
		var main_tab: bool = key == "play"
		var l: Label = labels[key]
		l.add_theme_color_override("font_color", Art.GOLD_INK if on else Color("a9b7c9"))
		var ring: StyleBoxFlat = rings[key]
		ring.border_color = RING_ON if on or main_tab else RING_OFF
		ring.shadow_size = 10 if on else (6 if main_tab else 0)
		var icon: Control = icons[key]
		# Inactive art is dimmed like the website's unselected tiles.
		icon.modulate = Color.WHITE if on or main_tab else Color(0.78, 0.78, 0.82)


func _tab(t: Dictionary) -> Control:
	var id := str(t.id)
	var main_tab := id == "play"
	var size := MAIN_ICON if main_tab else ICON
	var b := Button.new()
	b.flat = true
	b.focus_mode = Control.FOCUS_NONE
	b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b.custom_minimum_size = Vector2(0, HEIGHT - 12)
	b.tooltip_text = str(t.label)
	var v := VBoxContainer.new()
	v.set_anchors_preset(Control.PRESET_FULL_RECT)
	v.alignment = BoxContainer.ALIGNMENT_END
	v.add_theme_constant_override("separation", 3)
	v.mouse_filter = Control.MOUSE_FILTER_IGNORE
	b.add_child(v)

	# A plain Control keeps the icon's room in the row; the raised Oyna icon
	# is placed inside it by hand so it can rise above the bar.
	var holder := Control.new()
	holder.custom_minimum_size = Vector2(ICON, ICON)
	holder.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	holder.mouse_filter = Control.MOUSE_FILTER_IGNORE
	v.add_child(holder)
	var disc := Control.new()
	disc.mouse_filter = Control.MOUSE_FILTER_IGNORE
	disc.size = Vector2(size, size)
	disc.position = Vector2((ICON - size) / 2.0, ICON - size - (MAIN_LIFT - (size - ICON)) if main_tab else 0.0)
	holder.add_child(disc)

	var frame := PanelContainer.new()
	frame.mouse_filter = Control.MOUSE_FILTER_IGNORE
	frame.set_anchors_preset(Control.PRESET_FULL_RECT)
	var fsb := StyleBoxFlat.new()
	fsb.bg_color = Art.SLATE
	fsb.set_corner_radius_all(int(size / 2.0))
	fsb.anti_aliasing = true
	frame.add_theme_stylebox_override("panel", fsb)
	frame.clip_children = CanvasItem.CLIP_CHILDREN_ONLY
	var icon := TextureRect.new()
	icon.texture = load(str(t.icon))
	icon.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	icon.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	icon.mouse_filter = Control.MOUSE_FILTER_IGNORE
	frame.add_child(icon)
	disc.add_child(frame)

	var ring_panel := Panel.new()
	ring_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	ring_panel.set_anchors_preset(Control.PRESET_FULL_RECT)
	var ring := StyleBoxFlat.new()
	ring.draw_center = false
	ring.set_border_width_all(3 if main_tab else 2)
	ring.set_corner_radius_all(int(size / 2.0))
	ring.border_color = RING_OFF
	ring.shadow_color = Color(0.973, 0.808, 0.467, 0.45)
	ring.anti_aliasing = true
	ring_panel.add_theme_stylebox_override("panel", ring)
	disc.add_child(ring_panel)

	var l := Art.label(str(t.label), 10, Color("a9b7c9"), true)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.clip_text = true
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	v.add_child(l)

	if not bool(t.open):
		disc.modulate.a = 0.45
		l.modulate.a = 0.55
		var soon := Art.badge("Yakında", Art.GOLD, Art.ON_GOLD, 9)
		soon.mouse_filter = Control.MOUSE_FILTER_IGNORE
		b.add_child(soon)
		soon.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP)
		soon.position.y = -4

	b.pressed.connect(func(): tab_pressed.emit(id))
	labels[id] = l
	rings[id] = ring
	icons[id] = frame
	return b
