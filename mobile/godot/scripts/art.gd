extends Node
## Hero catalogue, downloaded portraits and the app's shared look.

const BG := Color("0e1120")
const PANEL := Color("1a2140")
const PANEL_LIGHT := Color("253061")
const GOLD := Color("f4c65a")
const TEXT := Color("eef1ff")
const MUTED := Color("a9b4d8")
const BLUE := Color("4f8cff")
const RED := Color("ff5d6c")
const GREEN := Color("4fd18b")

const RARITY_COLORS := {
	"legendary": Color("f4a93a"),
	"epic": Color("b36bff"),
	"rare": Color("4f9dff"),
	"advanced": Color("53c98a"),
	"common": Color("9aa4bf"),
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

func panel_style(color: Color = PANEL, radius: int = 18, border: Color = Color(1, 1, 1, 0.06)) -> StyleBoxFlat:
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
	sb.shadow_size = 6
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


func button(text: String, primary: bool = false, size: int = 20) -> Button:
	var b := Button.new()
	b.text = text
	b.custom_minimum_size = Vector2(0, 56)
	b.add_theme_font_size_override("font_size", size)
	b.add_theme_font_override("font", bold_font())
	var base := GOLD if primary else PANEL_LIGHT
	var fg := Color("1b1405") if primary else TEXT
	for state in ["normal", "hover", "pressed", "disabled", "focus"]:
		var sb := panel_style(base, 16, Color(1, 1, 1, 0.12))
		match state:
			"hover":
				sb.bg_color = base.lightened(0.08)
			"pressed":
				sb.bg_color = base.darkened(0.15)
			"disabled":
				sb.bg_color = base.darkened(0.45)
			"focus":
				sb.draw_center = false
				sb.border_color = Color(1, 1, 1, 0.5)
				sb.set_border_width_all(2)
		b.add_theme_stylebox_override(state, sb)
	b.add_theme_color_override("font_color", fg)
	b.add_theme_color_override("font_hover_color", fg)
	b.add_theme_color_override("font_pressed_color", fg)
	b.add_theme_color_override("font_focus_color", fg)
	b.add_theme_color_override("font_disabled_color", fg.darkened(0.35) if primary else MUTED.darkened(0.3))
	return b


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
	var line := panel_style(Color("10152a"), 14, Color(1, 1, 1, 0.18))
	t.set_stylebox("normal", "LineEdit", line)
	t.set_stylebox("focus", "LineEdit", panel_style(Color("10152a"), 14, GOLD))
	t.set_color("font_color", "LineEdit", TEXT)
	t.set_font_size("font_size", "LineEdit", 20)
	return t


func hp_bar(color: Color) -> ProgressBar:
	var bar := ProgressBar.new()
	bar.show_percentage = false
	bar.custom_minimum_size = Vector2(0, 8)
	var bg := StyleBoxFlat.new()
	bg.bg_color = Color(0, 0, 0, 0.55)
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
	sb.bg_color = Color("0a0d18")
	sb.set_corner_radius_all(int(size * 0.16))
	sb.border_color = rarity_color(rarity) if rarity != "" else Color(1, 1, 1, 0.15)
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
