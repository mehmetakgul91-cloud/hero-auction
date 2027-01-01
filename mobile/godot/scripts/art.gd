extends Node
## Hero catalogue, downloaded portraits and the app's shared look.

# Colours follow the website's dark lobby panels (lobby-chrome.css, storefront.css,
# kahramanlar.css): navy panels, light text and the site's gold.
const BG := Color("0b1220")
const SURFACE := Color("132036")
const PANEL := Color("152238")
const PANEL_LIGHT := Color("1c2b44")
const SOFT := Color("18263b")
const BORDER := Color("3c506e")
const INK := Color("edf2fa")
const TEXT := Color("edf2fa")
const MUTED := Color("9cb0c8")
const GOLD := Color("d7b97d")
const GOLD_LIGHT := Color("e4cd9e")
const GOLD_INK := Color("ebcc89")
const ON_GOLD := Color("203047")
const SLATE := Color("0b1628")
const ON_SLATE := Color("d7e3f1")
const BLUE := Color("7edfff")
const RED := Color("ff8f8a")
const GREEN := Color("5bd68f")
const BLUE_SOFT := Color("15304a")
const RED_SOFT := Color("3a1a24")
const DANGER_BG := Color("3a1a22")
const DANGER_INK := Color("ffb3ad")
const SELECTED_BG := Color("2a2214")
const GOLD_SOFT := Color("2b2415")
const TEAL := Color("8bd9ed")

const RARITY_COLORS := {
	"legendary": Color("e0ad4a"),
	"epic": Color("c98cff"),
	"rare": Color("b486f0"),
	"advanced": Color("6aaee8"),
	"common": Color("a3adb8"),
}
const RARITY_NAMES := {
	"legendary": "Efsanevi", "epic": "Destansı", "rare": "Nadir", "advanced": "Gelişmiş", "common": "Sıradan",
}
const ROLE_NAMES := {
	"tank": "Tank", "fighter": "Savaşçı", "energy": "Büyücü", "mage": "Büyücü",
	"assassin": "Suikastçı", "support": "Destek",
}
const COMMANDERS := [
	{"id": "attack", "name": "Saldırı Komutanı", "detail": "Savaşçı ve suikastçıları güçlendirir"},
	{"id": "defense", "name": "Savunma Komutanı", "detail": "Tankları güçlendirir"},
	{"id": "magic", "name": "Büyücü Komutanı", "detail": "Büyücüleri güçlendirir"},
	{"id": "support", "name": "Destek Komutanı", "detail": "Destek kahramanlarını güçlendirir"},
]

var heroes_by_id: Dictionary = {}
var heroes_by_name: Dictionary = {}
var _textures: Dictionary = {}
var _pending: Dictionary = {}
var theme: Theme


func _ready() -> void:
	theme = _build_theme()
	DirAccess.make_dir_recursive_absolute("user://art")


func load_heroes() -> void:
	if not heroes_by_id.is_empty():
		return
	var res: Dictionary = await Api.get_json("/api/heroes")
	if not res.ok:
		return
	for hero in res.data.get("heroes", []):
		heroes_by_id[hero.id] = hero
		heroes_by_name[hero.name] = hero
	_prefetch_portraits()


## Downloads every portrait once in the background, a few at a time, so cards
## appear instantly during the auction. Later launches read them from disk.
func _prefetch_portraits() -> void:
	var paths: Array = []
	for id in heroes_by_id:
		var p := str(heroes_by_id[id].get("portrait", ""))
		if p != "" and p != "<null>":
			paths.append(p)
	var lanes := 4
	for lane in lanes:
		_prefetch_lane(paths, lane, lanes)


func _prefetch_lane(paths: Array, start: int, step: int) -> void:
	var i := start
	while i < paths.size():
		await texture(paths[i])
		i += step


func hero_named(hero_name: String) -> Dictionary:
	return heroes_by_name.get(hero_name, {})


func role_name(role: String) -> String:
	return ROLE_NAMES.get(role, role.capitalize())


func commander_info(id: String) -> Dictionary:
	for c in COMMANDERS:
		if c.id == id:
			return c
	return {"id": id, "name": id.capitalize(), "detail": ""}


func commander_texture(id: String) -> Texture2D:
	var path := "res://assets/commanders/%s.webp" % id
	if ResourceLoader.exists(path):
		return load(path)
	return null


## Downloads (once) and caches a server image such as a hero portrait.
func texture(path: String) -> Texture2D:
	if path == "":
		return null
	if _textures.has(path):
		return _textures[path]
	if _pending.has(path):
		await _pending[path].done
		return _textures.get(path)
	var waiter := Waiter.new()
	_pending[path] = waiter
	var cache_file := "user://art/" + path.md5_text() + "." + path.get_extension()
	var bytes := PackedByteArray()
	if FileAccess.file_exists(cache_file):
		bytes = FileAccess.get_file_as_bytes(cache_file)
	if bytes.is_empty():
		bytes = await Api.get_bytes(path)
		if not bytes.is_empty():
			var f := FileAccess.open(cache_file, FileAccess.WRITE)
			if f:
				f.store_buffer(bytes)
	var tex := _texture_from_bytes(bytes, path)
	if tex:
		_textures[path] = tex
	_pending.erase(path)
	waiter.done.emit()
	return tex


func hero_texture(hero_name_or_id: String) -> Texture2D:
	var hero: Dictionary = heroes_by_id.get(hero_name_or_id, heroes_by_name.get(hero_name_or_id, {}))
	var portrait := str(hero.get("portrait", ""))
	if portrait == "" or portrait == "<null>":
		return null
	return await texture(portrait)


## The hero standing still: the first frame of the website's six-frame fight
## sheet (3 by 2), downloaded once like a portrait. Null when there is none.
func hero_sprite(hero_id: String) -> Texture2D:
	if not hero_id.begins_with("original:"):
		return null
	var sheet: Texture2D = await texture("/images/effects/melee/hero-%s-v2.webp" % hero_id.trim_prefix("original:"))
	if sheet == null:
		return null
	var frame := AtlasTexture.new()
	frame.atlas = sheet
	frame.region = Rect2(0, 0, sheet.get_width() / 3.0, sheet.get_height() / 2.0)
	return frame


func _texture_from_bytes(bytes: PackedByteArray, path: String) -> Texture2D:
	if bytes.is_empty():
		return null
	var image := Image.new()
	var err := ERR_FILE_UNRECOGNIZED
	match path.get_extension().to_lower():
		"webp":
			err = image.load_webp_from_buffer(bytes)
		"png":
			err = image.load_png_from_buffer(bytes)
		"jpg", "jpeg":
			err = image.load_jpg_from_buffer(bytes)
		"svg":
			err = image.load_svg_from_buffer(bytes)
	if err != OK:
		return null
	if image.get_width() > 768:
		var scale := 768.0 / image.get_width()
		image.resize(768, int(image.get_height() * scale), Image.INTERPOLATE_LANCZOS)
	image.generate_mipmaps()
	return ImageTexture.create_from_image(image)


class Waiter:
	signal done


# ---------- Shared widgets ----------

func panel_style(color: Color = PANEL, radius: int = 18, border: Color = BORDER) -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = color
	sb.set_corner_radius_all(radius)
	sb.border_color = border
	sb.set_border_width_all(1)
	sb.content_margin_left = 14
	sb.content_margin_right = 14
	sb.content_margin_top = 12
	sb.content_margin_bottom = 12
	sb.shadow_color = Color(0, 0, 0, 0.35)
	sb.shadow_size = 8
	sb.shadow_offset = Vector2(0, 3)
	sb.anti_aliasing = true
	return sb


func panel(color: Color = PANEL) -> PanelContainer:
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", panel_style(color))
	return p


func label(text: String, size: int = 18, color: Color = TEXT, bold: bool = false) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	if bold:
		l.add_theme_font_override("font", bold_font())
	# Only long text wraps; short labels in rows must keep their width.
	if text.length() > 30:
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	return l


## kind: "primary" (gold, like the site), "outline", "danger", "blue" or "slate".
func button(text: String, primary = false, size: int = 19) -> Button:
	var kind: String = primary if primary is String else ("primary" if primary else "outline")
	var b := Button.new()
	b.text = text
	b.custom_minimum_size = Vector2(0, 54)
	b.add_theme_font_size_override("font_size", size)
	b.add_theme_font_override("font", bold_font())
	var look: Array = {
		"primary": [GOLD, Color("b89b61"), ON_GOLD],
		"outline": [PANEL_LIGHT, Color("4a6282"), INK],
		"danger": [DANGER_BG, Color("8a4a52"), DANGER_INK],
		"blue": [BLUE_SOFT, Color("3f7fa8"), INK],
		"slate": [SLATE, Color("2f4763"), ON_SLATE],
	}[kind]
	var base: Color = look[0]
	var fg: Color = look[2]
	for state in ["normal", "hover", "pressed", "disabled", "focus"]:
		var sb: StyleBox
		if kind == "primary" and state in ["normal", "hover", "focus"]:
			sb = _gold_box(state == "hover")
		else:
			var flat := panel_style(base, 14, look[1])
			flat.shadow_size = 0
			if state == "pressed":
				flat.bg_color = base.darkened(0.08)
			elif state == "disabled":
				flat.bg_color = Color("18222f")
				flat.border_color = Color("2c3a4c")
			sb = flat
		b.add_theme_stylebox_override(state, sb)
	for key in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color"]:
		b.add_theme_color_override(key, fg)
	b.add_theme_color_override("font_disabled_color", Color("6b7a8c"))
	return b


func _gold_box(hover: bool) -> StyleBox:
	var wrap := StyleBoxFlat.new()
	# Rounded gold pill in the site's gradient mid tone, with a darker edge.
	wrap.bg_color = GOLD_LIGHT.lerp(GOLD, 0.5) if not hover else Color("d6b77c")
	wrap.set_corner_radius_all(14)
	wrap.border_color = Color("b89b61")
	wrap.set_border_width_all(1)
	wrap.border_width_top = 2
	wrap.shadow_color = Color(0.97, 0.81, 0.47, 0.28)
	wrap.shadow_size = 10
	wrap.shadow_offset = Vector2(0, 3)
	wrap.content_margin_left = 14
	wrap.content_margin_right = 14
	wrap.anti_aliasing = true
	return wrap


func badge(text: String, bg: Color = SLATE, fg: Color = ON_SLATE, size: int = 13) -> PanelContainer:
	var p := PanelContainer.new()
	var sb := StyleBoxFlat.new()
	sb.bg_color = bg
	sb.set_corner_radius_all(8)
	sb.content_margin_left = 10
	sb.content_margin_right = 10
	sb.content_margin_top = 3
	sb.content_margin_bottom = 3
	p.add_theme_stylebox_override("panel", sb)
	var l := label(text, size, fg, true)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	p.add_child(l)
	return p


func soft_box(color: Color, border: Color) -> PanelContainer:
	var p := PanelContainer.new()
	var sb := panel_style(color, 12, border)
	sb.shadow_size = 0
	p.add_theme_stylebox_override("panel", sb)
	return p


var _bold: Font


func bold_font() -> Font:
	if _bold == null:
		var f := SystemFont.new()
		f.font_names = PackedStringArray(["SF Pro Display", "Roboto", "Noto Sans", "sans-serif"])
		f.font_weight = 700
		var base := ThemeDB.fallback_font
		f.fallbacks = [base]
		_bold = f
	return _bold


func _build_theme() -> Theme:
	var t := Theme.new()
	var f := SystemFont.new()
	f.font_names = PackedStringArray(["SF Pro Text", "Roboto", "Noto Sans", "sans-serif"])
	f.fallbacks = [ThemeDB.fallback_font]
	t.default_font = f
	t.default_font_size = 18
	t.set_color("font_color", "Label", TEXT)
	var line := panel_style(Color("0d1829"), 14, Color("3c506e"))
	line.shadow_size = 0
	t.set_stylebox("normal", "LineEdit", line)
	var focus := panel_style(Color("0d1829"), 14, GOLD)
	focus.set_border_width_all(2)
	focus.shadow_size = 0
	t.set_stylebox("focus", "LineEdit", focus)
	t.set_color("font_placeholder_color", "LineEdit", Color("7c8ea6"))
	t.set_color("font_color", "LineEdit", TEXT)
	t.set_font_size("font_size", "LineEdit", 20)
	return t


func hp_bar(color: Color) -> ProgressBar:
	var bar := ProgressBar.new()
	bar.show_percentage = false
	bar.custom_minimum_size = Vector2(0, 8)
	var bg := StyleBoxFlat.new()
	bg.bg_color = Color(0.125, 0.188, 0.278, 0.25)
	bg.set_corner_radius_all(4)
	var fill := StyleBoxFlat.new()
	fill.bg_color = color
	fill.set_corner_radius_all(4)
	bar.add_theme_stylebox_override("background", bg)
	bar.add_theme_stylebox_override("fill", fill)
	return bar


func rarity_color(rarity: String) -> Color:
	return RARITY_COLORS.get(rarity, MUTED)


## A square hero portrait with a rarity frame. The texture arrives later.
func portrait(hero_name: String, size: float, rarity: String = "") -> Control:
	var frame := PanelContainer.new()
	var sb := StyleBoxFlat.new()
	sb.bg_color = SOFT
	sb.set_corner_radius_all(int(size * 0.16))
	sb.border_color = rarity_color(rarity) if rarity != "" else BORDER
	sb.set_border_width_all(2 if size < 90 else 3)
	sb.anti_aliasing = true
	frame.add_theme_stylebox_override("panel", sb)
	frame.custom_minimum_size = Vector2(size, size)
	frame.clip_children = CanvasItem.CLIP_CHILDREN_AND_DRAW
	var rect := TextureRect.new()
	rect.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	rect.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	rect.custom_minimum_size = Vector2(size - 4, size - 4)
	rect.mouse_filter = Control.MOUSE_FILTER_IGNORE
	frame.add_child(rect)
	_fill_portrait(rect, hero_name)
	return frame


func _fill_portrait(rect: TextureRect, hero_name: String) -> void:
	var tex: Texture2D = await hero_texture(hero_name)
	if tex and is_instance_valid(rect):
		rect.texture = tex


## Illustrated menu tile like the website's lobby ("quick-nav-item").
func art_tile(texture: Texture2D, title: String, accent: Color, top: Color, bottom: Color, height: float = 120.0, sub: String = "") -> Button:
	var b := Button.new()
	b.custom_minimum_size = Vector2(0, height)
	b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b.clip_contents = true
	for state in ["normal", "hover", "pressed", "focus"]:
		var sb := StyleBoxFlat.new()
		sb.bg_color = bottom if state != "hover" else bottom.lightened(0.06)
		sb.set_corner_radius_all(14)
		sb.border_color = accent.darkened(0.35) if state == "normal" else accent
		sb.set_border_width_all(1)
		sb.shadow_color = Color(0.01, 0.04, 0.08, 0.35)
		sb.shadow_size = 6
		sb.shadow_offset = Vector2(0, 4)
		sb.anti_aliasing = true
		b.add_theme_stylebox_override(state, sb)
	var glow := TextureRect.new()
	var g := Gradient.new()
	g.set_color(0, top)
	g.set_color(1, bottom)
	var gt := GradientTexture2D.new()
	gt.gradient = g
	gt.fill = GradientTexture2D.FILL_RADIAL
	gt.fill_from = Vector2(0.5, 0.1)
	gt.fill_to = Vector2(0.5, 0.95)
	glow.texture = gt
	glow.set_anchors_preset(Control.PRESET_FULL_RECT)
	glow.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	glow.stretch_mode = TextureRect.STRETCH_SCALE
	glow.mouse_filter = Control.MOUSE_FILTER_IGNORE
	b.add_child(glow)
	if texture:
		var art := TextureRect.new()
		art.texture = texture
		art.set_anchors_preset(Control.PRESET_FULL_RECT)
		art.offset_bottom = -30
		art.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		art.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
		art.mouse_filter = Control.MOUSE_FILTER_IGNORE
		b.add_child(art)
		var fade := TextureRect.new()
		var fg := Gradient.new()
		fg.offsets = PackedFloat32Array([0.0, 0.55, 1.0])
		fg.colors = PackedColorArray([Color(bottom, 0.0), Color(bottom, 0.35), Color(bottom, 1.0)])
		var ft := GradientTexture2D.new()
		ft.gradient = fg
		ft.fill_from = Vector2(0, 0)
		ft.fill_to = Vector2(0, 1)
		fade.texture = ft
		fade.set_anchors_preset(Control.PRESET_FULL_RECT)
		fade.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		fade.stretch_mode = TextureRect.STRETCH_SCALE
		fade.mouse_filter = Control.MOUSE_FILTER_IGNORE
		b.add_child(fade)
	var text := VBoxContainer.new()
	text.set_anchors_preset(Control.PRESET_BOTTOM_WIDE)
	text.offset_top = -44 if sub == "" else -56
	text.offset_bottom = -8
	text.alignment = BoxContainer.ALIGNMENT_END
	text.add_theme_constant_override("separation", 0)
	text.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var l := label(title, 18, Color("e6f1fb"), true)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.add_theme_constant_override("outline_size", 6)
	l.add_theme_color_override("font_outline_color", Color(0, 0, 0, 0.55))
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	text.add_child(l)
	if sub != "":
		var s := label(sub, 12, Color("a9c2d9"))
		s.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		s.mouse_filter = Control.MOUSE_FILTER_IGNORE
		text.add_child(s)
	b.add_child(text)
	var bar := ColorRect.new()
	bar.color = accent
	bar.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	bar.custom_minimum_size = Vector2(0, 2)
	bar.anchor_left = 0.28
	bar.anchor_right = 0.72
	bar.offset_top = -2
	bar.offset_bottom = 0
	bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	b.add_child(bar)
	return b


## Header row like the website's account bar: crest, name, gold wallet.
func account_bar(gold_text: String) -> Dictionary:
	var header := panel()
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 10)
	header.add_child(row)
	var crest := TextureRect.new()
	crest.texture = load("res://assets/ui/lobby/lobby-crest.svg")
	crest.custom_minimum_size = Vector2(40, 40)
	crest.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	crest.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	row.add_child(crest)
	var who := VBoxContainer.new()
	who.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	who.add_theme_constant_override("separation", 0)
	who.add_child(label("HERO AUCTION", 12, GOLD_INK, true))
	who.add_child(label(Session.user_name, 20, INK, true))
	row.add_child(who)
	var wallet := soft_box(GOLD_SOFT, Color("d7b97d"))
	wallet.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	var gold := label(gold_text, 16, GOLD_INK, true)
	wallet.add_child(gold)
	row.add_child(wallet)
	return {"root": header, "gold": gold}


func back_button(text: String = "← ANA MENÜ") -> Button:
	var b := button(text, false, 14)
	b.custom_minimum_size = Vector2(0, 40)
	return b
