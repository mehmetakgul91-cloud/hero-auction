extends Control
## Root of the app: background, safe-area margins and screen switching.
##
## Navigation rules (see the UI template in the project docs):
## - Menu screens have a depth. Going deeper slides the new screen in from
##   the right, going back slides it out to the right, same depth fades.
## - Menu screens in KEEP_ALIVE are built once and kept when you leave them,
##   so their scroll position and selections stay.
## - Match screens (auction, prepare, arena) are entered through a dark
##   curtain that names the next phase. They are never kept.
## - The back button (Android back, Esc on desktop, a swipe from the left
##   edge) closes a dialog first, then asks the screen, then goes back one
##   step. In a match it asks before leaving the room; on the first screen it
##   asks before closing the app.

const SCREENS := {
	"login": preload("res://scripts/screens/login_screen.gd"),
	"home": preload("res://scripts/screens/home_screen.gd"),
	"play": preload("res://scripts/screens/play_screen.gd"),
	"heroes": preload("res://scripts/screens/heroes_screen.gd"),
	"auction": preload("res://scripts/screens/auction_screen.gd"),
	"prepare": preload("res://scripts/screens/prepare_screen.gd"),
	"arena": preload("res://scripts/screens/arena_screen.gd"),
}

## Depth of each menu screen. A deeper screen is pushed from the right.
const MENU_DEPTH := {"login": 0, "home": 1, "play": 2, "heroes": 2}
## Menu screens that are kept alive after you leave them.
const KEEP_ALIVE := ["home", "play", "heroes"]
## Match screens and the phase name shown on the curtain.
const MATCH_TITLES := {"auction": "Açık artırma", "prepare": "Takım hazırlığı", "arena": "Arena"}

const SLIDE_TIME := 0.22
const FADE_OUT_TIME := 0.10
const FADE_IN_TIME := 0.14
const CURTAIN_IN := 0.20
const CURTAIN_HOLD := 0.30
const CURTAIN_OUT := 0.26
const CURTAIN_COLOR := Color("0e111c")

signal dialog_closed(result: bool)

var pages: Control
var current: Control
var current_page: Control
var current_name := ""
var history: Array[String] = []
var kept: Dictionary = {}
var switching := false
var switch_target := ""
var pending: Array = []

var blocker: Control
var curtain: ColorRect
var curtain_label: Label
var modal_root: Control
var dialog_open := false
var toast_label: Label
var toast_box: PanelContainer

var safe_margins := {"left": 14, "right": 14, "top": 12, "bottom": 12}
var page_texture: Texture2D
var edge_touch_start := Vector2(-1, -1)
var autoplay := false
var shot_dir := ""


func _ready() -> void:
	theme = Art.theme
	get_tree().quit_on_go_back = false
	for arg in OS.get_cmdline_user_args():
		if arg == "--autoplay":
			autoplay = true
		elif arg.begins_with("--shots="):
			shot_dir = arg.trim_prefix("--shots=")
	page_texture = _background_texture()
	var bg := TextureRect.new()
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	bg.texture = page_texture
	bg.stretch_mode = TextureRect.STRETCH_SCALE
	bg.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	add_child(bg)

	pages = Control.new()
	pages.set_anchors_preset(Control.PRESET_FULL_RECT)
	pages.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(pages)

	# Swallows taps while a screen is sliding or fading in.
	blocker = Control.new()
	blocker.set_anchors_preset(Control.PRESET_FULL_RECT)
	blocker.mouse_filter = Control.MOUSE_FILTER_STOP
	blocker.visible = false
	add_child(blocker)

	curtain = ColorRect.new()
	curtain.set_anchors_preset(Control.PRESET_FULL_RECT)
	curtain.color = CURTAIN_COLOR
	curtain.mouse_filter = Control.MOUSE_FILTER_STOP
	curtain.visible = false
	add_child(curtain)
	curtain_label = Art.label("", 34, Color("f1e6c8"), true)
	curtain_label.set_anchors_preset(Control.PRESET_FULL_RECT)
	curtain_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	curtain_label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	curtain_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	curtain.add_child(curtain_label)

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

	modal_root = Control.new()
	modal_root.set_anchors_preset(Control.PRESET_FULL_RECT)
	modal_root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	modal_root.visible = false
	add_child(modal_root)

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


# ---------------------------------------------------------------- navigation

## Opens a screen. Screens call this without awaiting it; a request that
## arrives while another switch runs waits for it (the newest one wins).
func go(screen: String, params: Dictionary = {}) -> void:
	if not SCREENS.has(screen):
		push_error("Unknown screen: " + screen)
		return
	if switching:
		# The newest request wins. Asking again for the screen being opened
		# drops an older queued request.
		pending = [] if screen == switch_target else [screen, params]
		return
	if screen == current_name and kept.has(screen):
		if current.has_method("on_shown"):
			current.on_shown(params)
		return
	switching = true
	switch_target = screen
	await _switch(screen, params)
	switching = false
	switch_target = ""
	if not pending.is_empty():
		var next: Array = pending
		pending = []
		go(next[0], next[1])


## One step back: dialog, then the screen itself, then the back stack.
func back() -> void:
	if dialog_open:
		_close_dialog(false)
		return
	if switching or current == null:
		return
	if current.has_method("handle_back") and current.handle_back():
		return
	if MATCH_TITLES.has(current_name):
		_confirm_leave_match()
		return
	if history.size() > 1:
		go(history[history.size() - 2])
		return
	var quit: bool = await confirm("Oyundan çıkılsın mı?", "", "Çık", "Vazgeç")
	if quit:
		get_tree().quit()


func is_match_screen() -> bool:
	return MATCH_TITLES.has(current_name)


func _switch(screen: String, params: Dictionary) -> void:
	var from := current_name
	var kind := _transition_kind(from, screen)
	_update_history(screen)
	var old_page := current_page
	if old_page:
		# Stops the old screen's timers and polling while it animates out.
		old_page.process_mode = Node.PROCESS_MODE_DISABLED

	var page: Control
	var fresh := false
	if kept.has(screen):
		page = kept[screen]
		page.process_mode = Node.PROCESS_MODE_INHERIT
		pages.move_child(page, -1)
	else:
		page = _make_page()
		var node: Control = SCREENS[screen].new()
		node.name = screen
		node.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		node.size_flags_vertical = Control.SIZE_EXPAND_FILL
		page.get_node("Margins").add_child(node)
		pages.add_child(page)
		fresh = true
		if screen in KEEP_ALIVE:
			kept[screen] = page
	page.visible = kind != "curtain"
	page.position = Vector2.ZERO
	page.modulate = Color.WHITE

	current_page = page
	current = page.get_node("Margins").get_child(0)
	current_name = screen
	if fresh:
		current.setup(self, params)
	elif current.has_method("on_shown"):
		current.on_shown(params)
	print("[screen] ", screen)

	blocker.visible = true
	await _animate(kind, old_page, page, screen)
	blocker.visible = false

	if old_page and is_instance_valid(old_page) and old_page != page:
		if kept.values().has(old_page):
			old_page.visible = false
			old_page.position = Vector2.ZERO
			old_page.modulate = Color.WHITE
		else:
			old_page.queue_free()
	if screen == "login":
		_drop_kept_pages(page)


func _transition_kind(from: String, to: String) -> String:
	if from == "":
		return "appear"
	if MATCH_TITLES.has(to) or MATCH_TITLES.has(from):
		return "curtain"
	var df: int = MENU_DEPTH.get(from, 1)
	var dt: int = MENU_DEPTH.get(to, 1)
	if from == "login" or to == "login" or dt == df:
		return "fade"
	return "push" if dt > df else "pop"


func _update_history(screen: String) -> void:
	if MATCH_TITLES.has(screen):
		return
	if screen == "login":
		history = ["login"]
		return
	var i := history.find(screen)
	if i >= 0:
		history.resize(i + 1)
	elif screen == "home":
		history = ["home"]
	else:
		history.append(screen)


func _animate(kind: String, old_page: Control, page: Control, screen: String) -> void:
	var w := pages.size.x
	match kind:
		"appear":
			page.modulate.a = 0.0
			var t_appear := create_tween()
			t_appear.tween_property(page, "modulate:a", 1.0, FADE_IN_TIME)
			await t_appear.finished
		"fade":
			page.modulate.a = 0.0
			var t_fade := create_tween()
			if old_page:
				t_fade.tween_property(old_page, "modulate:a", 0.0, FADE_OUT_TIME)
			t_fade.tween_property(page, "modulate:a", 1.0, FADE_IN_TIME)
			await t_fade.finished
		"push":
			page.position.x = w
			var t_push := create_tween().set_parallel(true).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
			t_push.tween_property(page, "position:x", 0.0, SLIDE_TIME)
			if old_page:
				t_push.tween_property(old_page, "position:x", -w * 0.3, SLIDE_TIME)
				t_push.tween_property(old_page, "modulate:a", 0.4, SLIDE_TIME)
			await t_push.finished
		"pop":
			# The screen underneath comes back from the left while the old one
			# slides out to the right, on top of it.
			if old_page:
				pages.move_child(old_page, -1)
			page.position.x = -w * 0.3
			page.modulate.a = 0.4
			var t_pop := create_tween().set_parallel(true).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
			t_pop.tween_property(page, "position:x", 0.0, SLIDE_TIME)
			t_pop.tween_property(page, "modulate:a", 1.0, SLIDE_TIME)
			if old_page:
				t_pop.tween_property(old_page, "position:x", w, SLIDE_TIME)
			await t_pop.finished
		"curtain":
			curtain_label.text = MATCH_TITLES.get(screen, "")
			curtain_label.modulate.a = 0.0
			curtain.modulate.a = 0.0
			curtain.visible = true
			var t_in := create_tween()
			t_in.tween_property(curtain, "modulate:a", 1.0, CURTAIN_IN)
			await t_in.finished
			if old_page:
				old_page.visible = false
			page.visible = true
			if curtain_label.text != "":
				var t_label := create_tween()
				t_label.tween_property(curtain_label, "modulate:a", 1.0, 0.12)
				t_label.tween_interval(CURTAIN_HOLD)
				await t_label.finished
			var t_out := create_tween()
			t_out.tween_property(curtain, "modulate:a", 0.0, CURTAIN_OUT)
			await t_out.finished
			curtain.visible = false
	page.position = Vector2.ZERO
	page.modulate = Color.WHITE


func _make_page() -> Control:
	var page := Control.new()
	page.set_anchors_preset(Control.PRESET_FULL_RECT)
	# Each page draws its own background so a sliding page hides the one under it.
	var bg := TextureRect.new()
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	bg.texture = page_texture
	bg.stretch_mode = TextureRect.STRETCH_SCALE
	bg.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	bg.mouse_filter = Control.MOUSE_FILTER_IGNORE
	page.add_child(bg)
	var margins := MarginContainer.new()
	margins.name = "Margins"
	margins.set_anchors_preset(Control.PRESET_FULL_RECT)
	margins.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_set_margins(margins)
	page.add_child(margins)
	return page


func _drop_kept_pages(except: Control) -> void:
	for key in kept.keys():
		var p: Control = kept[key]
		if p != except and is_instance_valid(p):
			p.queue_free()
	kept.clear()


func _confirm_leave_match() -> void:
	var leaving_screen := current_name
	var leave: bool = await confirm("Bu cihazda odadan ayrılmak istiyor musun?", "", "Ayrıl", "Maçta kal")
	if not leave:
		return
	if current_name != leaving_screen:
		return
	var res: Dictionary = await Api.post("/api/room/detach", Session.room_body())
	if not res.ok:
		toast(res.error)
		return
	Session.set_room("", "", {})
	go("home")


# -------------------------------------------------------------- back inputs

func _notification(what: int) -> void:
	if what == NOTIFICATION_WM_GO_BACK_REQUEST:
		back()


func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("ui_cancel"):
		get_viewport().set_input_as_handled()
		back()


## A swipe from the left edge goes back on menu screens, as on iPhone.
func _input(event: InputEvent) -> void:
	var touch := event as InputEventScreenTouch
	if touch == null:
		return
	if touch.pressed:
		edge_touch_start = touch.position if touch.position.x <= 24.0 else Vector2(-1, -1)
		return
	if edge_touch_start.x < 0:
		return
	var moved: Vector2 = touch.position - edge_touch_start
	edge_touch_start = Vector2(-1, -1)
	if moved.x > 90.0 and absf(moved.y) < 70.0 and not is_match_screen() and history.size() > 1 and not dialog_open:
		back()


# ----------------------------------------------------------------- dialogs

## Asks a yes/no question in a small window. Tapping outside counts as no.
func confirm(title: String, body: String, ok_text: String, cancel_text: String) -> bool:
	if dialog_open:
		_close_dialog(false)
	dialog_open = true
	modal_root.visible = true

	var dim := ColorRect.new()
	dim.color = Color(0, 0, 0, 0.5)
	dim.set_anchors_preset(Control.PRESET_FULL_RECT)
	dim.mouse_filter = Control.MOUSE_FILTER_STOP
	dim.gui_input.connect(func(e: InputEvent):
		var click := e as InputEventMouseButton
		if click and click.pressed:
			_close_dialog(false))
	modal_root.add_child(dim)

	var center := CenterContainer.new()
	center.set_anchors_preset(Control.PRESET_FULL_RECT)
	center.mouse_filter = Control.MOUSE_FILTER_IGNORE
	modal_root.add_child(center)
	var card := Art.panel()
	card.custom_minimum_size = Vector2(minf(420.0, get_viewport_rect().size.x - 48.0), 0)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 14)
	card.add_child(v)
	var t := Art.label(title, 21, Art.INK, true)
	t.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	t.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	v.add_child(t)
	if body != "":
		var b := Art.label(body, 16, Art.MUTED)
		b.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		b.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		v.add_child(b)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 10)
	var cancel := Art.button(cancel_text, false, 17)
	cancel.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	cancel.pressed.connect(func(): _close_dialog(false))
	row.add_child(cancel)
	var ok := Art.button(ok_text, true, 17)
	ok.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	ok.pressed.connect(func(): _close_dialog(true))
	row.add_child(ok)
	v.add_child(row)
	center.add_child(card)

	card.resized.connect(func(): card.pivot_offset = card.size / 2.0)
	dim.modulate.a = 0.0
	card.modulate.a = 0.0
	card.scale = Vector2(0.92, 0.92)
	var tw := create_tween().set_parallel(true).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	tw.tween_property(dim, "modulate:a", 1.0, 0.16)
	tw.tween_property(card, "modulate:a", 1.0, 0.16)
	tw.tween_property(card, "scale", Vector2.ONE, 0.16)
	var result: bool = await dialog_closed
	return result


func _close_dialog(result: bool) -> void:
	if not dialog_open:
		return
	dialog_open = false
	# Fade this dialog's own parts, so a dialog opened right after keeps showing.
	var closing: Array[Control] = []
	for c in modal_root.get_children():
		var part := c as Control
		if part and not part.has_meta("closing"):
			part.set_meta("closing", true)
			part.mouse_filter = Control.MOUSE_FILTER_IGNORE
			closing.append(part)
	var tw := create_tween()
	for part in closing:
		tw.parallel().tween_property(part, "modulate:a", 0.0, 0.12)
	tw.tween_callback(func():
		for part in closing:
			if is_instance_valid(part):
				part.queue_free()
		if not dialog_open:
			modal_root.visible = false)
	dialog_closed.emit(result)


# ------------------------------------------------------------------- misc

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
	safe_margins = {"left": 14, "right": 14, "top": int(top), "bottom": int(bottom)}
	if pages == null:
		return
	for page in pages.get_children():
		var m := page.get_node_or_null("Margins")
		if m:
			_set_margins(m)


func _set_margins(m: MarginContainer) -> void:
	m.add_theme_constant_override("margin_left", int(safe_margins["left"]))
	m.add_theme_constant_override("margin_right", int(safe_margins["right"]))
	m.add_theme_constant_override("margin_top", int(safe_margins["top"]))
	m.add_theme_constant_override("margin_bottom", int(safe_margins["bottom"]))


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
