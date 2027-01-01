extends Control
## Root of the app: background, safe-area margins and screen switching.

const SCREENS := {
	"login": preload("res://scripts/screens/login_screen.gd"),
	"home": preload("res://scripts/screens/home_screen.gd"),
	"play": preload("res://scripts/screens/play_screen.gd"),
	"heroes": preload("res://scripts/screens/heroes_screen.gd"),
	"auction": preload("res://scripts/screens/auction_screen.gd"),
	"prepare": preload("res://scripts/screens/prepare_screen.gd"),
	"arena": preload("res://scripts/screens/arena_screen.gd"),
}

var content: MarginContainer
var current: Control
var toast_label: Label
var toast_box: PanelContainer
var autoplay := false
var shot_dir := ""


func _ready() -> void:
	theme = Art.theme
	for arg in OS.get_cmdline_user_args():
		if arg == "--autoplay":
			autoplay = true
		elif arg.begins_with("--shots="):
			shot_dir = arg.trim_prefix("--shots=")
	var bg := TextureRect.new()
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	bg.texture = _background_texture()
	bg.stretch_mode = TextureRect.STRETCH_SCALE
	bg.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	add_child(bg)
	content = MarginContainer.new()
	content.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(content)
	toast_box = PanelContainer.new()
	var tsb := Art.panel_style(Color("e9dfc4"), 14, Color("c9b78d"))
	toast_box.add_theme_stylebox_override("panel", tsb)
	toast_label = Art.label("", 17, Art.INK, true)
	toast_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	toast_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	toast_box.add_child(toast_label)
	toast_box.modulate.a = 0
	toast_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(toast_box)
	get_viewport().size_changed.connect(_apply_safe_area)
	_apply_safe_area()
	Session.load_info()
	Art.load_heroes()
	if Session.signed_in() and await Session.check():
		var start := ""
		for a in OS.get_cmdline_user_args():
			if a.begins_with("--start="):
				start = a.substr(8)
		go(start if start != "" and SCREENS.has(start) else "home")
	else:
		go("login")


func go(screen: String, params: Dictionary = {}) -> void:
	if current:
		current.queue_free()
	var node: Control = SCREENS[screen].new()
	node.name = screen
	node.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	node.size_flags_vertical = Control.SIZE_EXPAND_FILL
	content.add_child(node)
	current = node
	node.setup(self, params)
	print("[screen] ", screen)


func toast(text: String) -> void:
	print("[toast] ", text)
	toast_label.text = text
	var w := get_viewport_rect().size.x
	toast_box.custom_minimum_size = Vector2(w - 60, 0)
	toast_box.size = Vector2(w - 60, 0)
	toast_box.position = Vector2(30, get_viewport_rect().size.y - 170)
	var tw := create_tween()
	tw.tween_property(toast_box, "modulate:a", 1.0, 0.15)
	tw.tween_interval(2.6)
	tw.tween_property(toast_box, "modulate:a", 0.0, 0.4)


## Saves a screenshot for automated visual checks (desktop test runs only).
func snapshot(tag: String) -> void:
	if shot_dir == "":
		return
	await RenderingServer.frame_post_draw
	await get_tree().process_frame
	await RenderingServer.frame_post_draw
	var img := get_viewport().get_texture().get_image()
	if img:
		img.save_png(shot_dir.path_join(tag + ".png"))
		print("[shot] ", tag)


func _apply_safe_area() -> void:
	var win := get_viewport_rect().size
	var safe := DisplayServer.get_display_safe_area()
	var screen := DisplayServer.screen_get_size()
	var top := 12.0
	var bottom := 12.0
	if OS.has_feature("mobile") and screen.y > 0:
		var scale := win.y / float(screen.y)
		top = max(top, safe.position.y * scale)
		bottom = max(bottom, (screen.y - safe.end.y) * scale)
	content.add_theme_constant_override("margin_left", 14)
	content.add_theme_constant_override("margin_right", 14)
	content.add_theme_constant_override("margin_top", int(top))
	content.add_theme_constant_override("margin_bottom", int(bottom))


func _background_texture() -> Texture2D:
	var g := Gradient.new()
	g.set_color(0, Color("e3e8e7"))
	g.set_color(1, Color("eeefeb"))
	var tex := GradientTexture2D.new()
	tex.gradient = g
	tex.fill = GradientTexture2D.FILL_RADIAL
	tex.fill_from = Vector2(0.5, 0.0)
	tex.fill_to = Vector2(0.5, 1.2)
	tex.width = 256
	tex.height = 512
	return tex
