extends Control
## Root of the app: background, safe-area margins and screen switching.
##
## Navigation rules (see the UI template in the project docs):
## - The main screens are tabs in a bottom bar, with Oyna in the middle and
##   a top bar for the player, currencies and the menu. Switching tabs slides
##   the screens sideways in bar order; a sideways swipe does the same.
## - Tab screens are built once and kept, so their scroll position and
##   selections stay.
## - Match screens (auction, prepare, arena) hide both bars and are entered
##   through a dark curtain that names the next phase. They are never kept.
## - The back button (Android back, Esc on desktop) closes a dialog first,
##   then asks the screen, then returns to Oyna. In a match it asks before
##   leaving the room; on Oyna it asks before closing the app.

const SCREENS := {
	"login": preload("res://scripts/screens/login_screen.gd"),
	"play": preload("res://scripts/screens/home_screen.gd"),
	"heroes": preload("res://scripts/screens/heroes_screen.gd"),
	"commander": preload("res://scripts/screens/commander_screen.gd"),
	"store": preload("res://scripts/screens/store_screen.gd"),
	"friends": preload("res://scripts/screens/friends_screen.gd"),
	"auction": preload("res://scripts/screens/auction_screen.gd"),
	"prepare": preload("res://scripts/screens/prepare_screen.gd"),
	"arena": preload("res://scripts/screens/arena_screen.gd"),
	"series": preload("res://scripts/screens/series_screen.gd"),
}

const TopBar := preload("res://scripts/top_bar.gd")
const BottomBar := preload("res://scripts/tab_bar.gd")
const MatchStart := preload("res://scripts/match_start.gd")
const PlayScreen := preload("res://scripts/screens/play_screen.gd")
const HomeBackdrop := preload("res://scripts/home_backdrop.gd")
## Tabs that have a screen. They are kept alive after you leave them.
const TAB_SCREENS := ["heroes", "commander", "play", "store", "friends"]
## The tab the app opens on and returns to.
const HOME_TAB := "play"
## Match screens and the phase name shown on the curtain.
const MATCH_TITLES := {"auction": "Açık artırma", "prepare": "Takım hazırlığı", "arena": "Arena", "series": "Tur arası"}

## Each screen's backdrop, like the website's themed pages. A dark veil over
## it keeps text readable. Screens not listed draw their own background.
const BACKDROPS := {
	"heroes": "res://assets/ui/backdrops/lobby.webp",
	"auction": "res://assets/ui/backdrops/ruins.webp",
	"prepare": "res://assets/ui/backdrops/prep.webp",
	"series": "res://assets/ui/backdrops/fjord.webp",
}

const SLIDE_TIME := 0.22
const FADE_OUT_TIME := 0.10
const FADE_IN_TIME := 0.14
const CURTAIN_IN := 0.20
const CURTAIN_HOLD := 0.30
const VS_HOLD := 0.9
const CURTAIN_OUT := 0.26
const CURTAIN_COLOR := Color("0e111c")
const SHEET_TIME := 0.26
## Share of the screen height the play panel takes.
const SHEET_SHARE := 0.82

signal dialog_closed(result: bool)

var pages: Control
var current: Control
var current_page: Control
var current_name := ""
var kept: Dictionary = {}
var switching := false
var switch_target := ""
var pending: Array = []

var top_bar: PanelContainer
var tab_bar: PanelContainer
var shell_shown := false
var blocker: Control
var curtain: ColorRect
var curtain_label: Label
var vs_box: VBoxContainer
var show_vs := false
## The curtain's words for the current switch; a screen can pass its own
## ("2. savaş") as params.title.
var curtain_title := ""
var modal_root: Control
var sheet_root: Control
var sheet_dim: ColorRect
var sheet_panel: PanelContainer
var sheet_body: Control
var sheet_open := false
var dialog_open := false
var toast_label: Label
var toast_box: PanelContainer

var safe_margins := {"left": 14, "right": 14, "top": 12, "bottom": 12}
var page_texture: Texture2D
var swipe_start := Vector2(-1, -1)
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

	top_bar = TopBar.new()
	top_bar.set_anchors_preset(Control.PRESET_TOP_WIDE)
	top_bar.menu_pressed.connect(open_menu)
	top_bar.visible = false
	add_child(top_bar)
	tab_bar = BottomBar.new()
	tab_bar.set_anchors_preset(Control.PRESET_BOTTOM_WIDE)
	tab_bar.tab_pressed.connect(_on_tab)
	tab_bar.visible = false
	add_child(tab_bar)

	_build_sheet()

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
	vs_box = VBoxContainer.new()
	vs_box.set_anchors_preset(Control.PRESET_FULL_RECT)
	vs_box.alignment = BoxContainer.ALIGNMENT_CENTER
	vs_box.add_theme_constant_override("separation", 18)
	vs_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	curtain.add_child(vs_box)

	toast_box = PanelContainer.new()
	var tsb := Art.panel_style(Color("1c2b44"), 14, Color("c49c4e"))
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
		go(start if start != "" and SCREENS.has(start) else HOME_TAB)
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


## One step back: dialog, then the screen itself, then Oyna, then leaving.
func back() -> void:
	if dialog_open:
		_close_dialog(false)
		return
	if sheet_open:
		close_play_sheet()
		return
	if switching or current == null:
		return
	if current.has_method("handle_back") and current.handle_back():
		return
	if MATCH_TITLES.has(current_name):
		_confirm_leave_match()
		return
	if current_name in TAB_SCREENS and current_name != HOME_TAB:
		go(HOME_TAB)
		return
	var quit: bool = await confirm("Oyundan çıkılsın mı?", "", "Çık", "Vazgeç")
	if quit:
		get_tree().quit()


func is_match_screen() -> bool:
	return MATCH_TITLES.has(current_name)


func _switch(screen: String, params: Dictionary) -> void:
	var from := current_name
	var kind := _transition_kind(from, screen)
	if sheet_open:
		close_play_sheet(kind == "curtain")
	# Entering a new match shows who plays whom while the auction loads.
	show_vs = screen in ["auction", "prepare"] and (not MATCH_TITLES.has(from) or bool(params.get("fresh", false)))
	curtain_title = str(params.get("title", MATCH_TITLES.get(screen, "")))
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
		page = _make_page(screen in TAB_SCREENS, screen)
		var node: Control = SCREENS[screen].new()
		node.name = screen
		node.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		node.size_flags_vertical = Control.SIZE_EXPAND_FILL
		page.get_node("Margins").add_child(node)
		pages.add_child(page)
		fresh = true
		if screen in TAB_SCREENS:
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
	if screen in TAB_SCREENS:
		tab_bar.set_active(screen)
		# On the home screen the arena runs behind see-through bars.
		top_bar.set_glass(screen == HOME_TAB)
		tab_bar.set_glass(screen == HOME_TAB)
		top_bar.refresh()
		if not (from in TAB_SCREENS):
			refresh_wallet()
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
	if from in TAB_SCREENS and to in TAB_SCREENS:
		return "slide"
	return "fade"


func _animate(kind: String, old_page: Control, page: Control, screen: String) -> void:
	var w := pages.size.x
	var with_shell: bool = screen in TAB_SCREENS
	match kind:
		"appear":
			page.modulate.a = 0.0
			_show_shell(with_shell, FADE_IN_TIME)
			var t_appear := create_tween()
			t_appear.tween_property(page, "modulate:a", 1.0, FADE_IN_TIME)
			await t_appear.finished
		"fade":
			page.modulate.a = 0.0
			var t_fade := create_tween()
			if old_page:
				t_fade.tween_property(old_page, "modulate:a", 0.0, FADE_OUT_TIME)
			t_fade.tween_callback(func(): _show_shell(with_shell, FADE_IN_TIME))
			t_fade.tween_property(page, "modulate:a", 1.0, FADE_IN_TIME)
			await t_fade.finished
		"slide":
			# Tabs slide in bar order: a tab to the right comes in from the right.
			var ids := BottomBar.order()
			var dir := 1.0 if ids.find(screen) > ids.find(current_tab_before(old_page)) else -1.0
			page.position.x = w * dir
			var t_slide := create_tween().set_parallel(true).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
			t_slide.tween_property(page, "position:x", 0.0, SLIDE_TIME)
			if old_page:
				t_slide.tween_property(old_page, "position:x", -w * dir, SLIDE_TIME)
			await t_slide.finished
		"curtain":
			curtain_label.text = "" if show_vs else curtain_title
			curtain_label.modulate.a = 0.0
			vs_box.visible = false
			curtain.modulate.a = 0.0
			curtain.visible = true
			var t_in := create_tween()
			t_in.tween_property(curtain, "modulate:a", 1.0, CURTAIN_IN)
			await t_in.finished
			if old_page:
				old_page.visible = false
			page.visible = true
			_show_shell(with_shell, 0.0)
			if show_vs:
				_build_vs()
				vs_box.visible = true
				vs_box.modulate.a = 0.0
				var t_vs := create_tween()
				t_vs.tween_property(vs_box, "modulate:a", 1.0, 0.15)
				t_vs.tween_interval(VS_HOLD)
				await t_vs.finished
			elif curtain_label.text != "":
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


## The VS card on the curtain: you, the rival and how the match was started.
func _build_vs() -> void:
	for c in vs_box.get_children():
		c.queue_free()
	var room: Dictionary = Session.last_room
	var players: Array = room.get("players", [])
	var me := int(room.get("me", 0))
	var rival = players[1 - me] if players.size() > 1 - me else null
	var light := Color("f1e6c8")
	var soft := Color("aab4c3")
	var mode := Art.label(MatchStart.mode_label(room), 15, soft, true)
	mode.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	vs_box.add_child(mode)
	var row := HBoxContainer.new()
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	row.add_theme_constant_override("separation", 14)
	row.add_child(_vs_side("SEN", Session.user_name, Art.BLUE))
	var vs := Art.label("VS", 44, Art.GOLD, true)
	vs.pivot_offset = Vector2(30, 28)
	row.add_child(vs)
	var rival_name := str(rival.get("name", "Rakip")) if rival is Dictionary else "Rakip bekleniyor…"
	row.add_child(_vs_side("RAKİP", rival_name, Art.RED))
	vs_box.add_child(row)
	var phase := Art.label(MATCH_TITLES.get(current_name, ""), 17, light, true)
	phase.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	vs_box.add_child(phase)
	vs.scale = Vector2(1.4, 1.4)
	create_tween().tween_property(vs, "scale", Vector2.ONE, 0.35).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)


func _vs_side(tag: String, who: String, color: Color) -> Control:
	var box := PanelContainer.new()
	var sb := StyleBoxFlat.new()
	sb.bg_color = color.darkened(0.55)
	sb.border_color = color
	sb.set_border_width_all(2)
	sb.set_corner_radius_all(14)
	sb.content_margin_left = 14
	sb.content_margin_right = 14
	sb.content_margin_top = 12
	sb.content_margin_bottom = 12
	box.add_theme_stylebox_override("panel", sb)
	box.custom_minimum_size = Vector2(170, 0)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 4)
	box.add_child(v)
	var t := Art.label(tag, 12, color.lightened(0.4), true)
	t.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	v.add_child(t)
	var n := Art.label(who, 19, Color("f1e6c8"), true)
	n.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	n.clip_text = true
	n.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	v.add_child(n)
	return box


## The tab a page belongs to, read from the kept pages.
func current_tab_before(old_page: Control) -> String:
	for key in kept:
		if kept[key] == old_page:
			return key
	return HOME_TAB


## Shows or hides the top and bottom bars, fading over `time` seconds.
func _show_shell(wanted: bool, time: float) -> void:
	if wanted == shell_shown:
		return
	shell_shown = wanted
	for bar in [top_bar, tab_bar]:
		if wanted:
			bar.visible = true
			bar.modulate.a = 0.0 if time > 0.0 else 1.0
		if time > 0.0:
			var t := create_tween()
			t.tween_property(bar, "modulate:a", 1.0 if wanted else 0.0, time)
			if not wanted:
				t.tween_callback(func(): bar.visible = false)
		elif not wanted:
			bar.visible = false


func _on_tab(id: String) -> void:
	if not BottomBar.is_open(id):
		toast("Bu bölüm yakında açılacak.")
		return
	if id == HOME_TAB:
		# Oyna opens the play panel over the home screen.
		if current_name != HOME_TAB or switching:
			await go(HOME_TAB)
		if current_name == HOME_TAB:
			open_play_sheet()
		return
	go(id)


## The next open tab to the left (-1) or right (+1) of the current one.
func _neighbour_tab(step: int) -> String:
	var ids := BottomBar.order()
	var i := ids.find(current_name) + step
	while i >= 0 and i < ids.size():
		if BottomBar.is_open(ids[i]) and ids[i] in TAB_SCREENS:
			return ids[i]
		i += step
	return ""


## Refreshes gold, diamonds and magic dust in the top bar.
func refresh_wallet() -> void:
	await Session.check()
	await Session.load_wallet()
	if Session.bot_economy.is_empty():
		await Session.load_info()
	if is_instance_valid(top_bar):
		top_bar.refresh()


func _make_page(with_shell: bool, screen: String) -> Control:
	var page := Control.new()
	page.set_anchors_preset(Control.PRESET_FULL_RECT)
	page.set_meta("shell", with_shell)
	# Each page draws its own background so a sliding page hides the one under it.
	var bg := TextureRect.new()
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	bg.texture = page_texture
	bg.stretch_mode = TextureRect.STRETCH_SCALE
	bg.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	bg.mouse_filter = Control.MOUSE_FILTER_IGNORE
	page.add_child(bg)
	if screen == HOME_TAB:
		var arena := HomeBackdrop.new()
		arena.set_anchors_preset(Control.PRESET_FULL_RECT)
		page.add_child(arena)
	if BACKDROPS.has(screen):
		var art := TextureRect.new()
		art.set_anchors_preset(Control.PRESET_FULL_RECT)
		art.texture = load(BACKDROPS[screen])
		art.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		art.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
		art.mouse_filter = Control.MOUSE_FILTER_IGNORE
		page.add_child(art)
		var veil := TextureRect.new()
		veil.set_anchors_preset(Control.PRESET_FULL_RECT)
		veil.texture = _veil_texture()
		veil.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		veil.stretch_mode = TextureRect.STRETCH_SCALE
		veil.mouse_filter = Control.MOUSE_FILTER_IGNORE
		page.add_child(veil)
	var margins := MarginContainer.new()
	margins.name = "Margins"
	margins.set_anchors_preset(Control.PRESET_FULL_RECT)
	margins.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_set_margins(margins, with_shell)
	page.add_child(margins)
	return page


# ---------------------------------------------------------------- play panel

## The play panel: a sheet that rises from the bottom over the home screen
## with the bot match, online duel and private room, as on the website.
func _build_sheet() -> void:
	sheet_root = Control.new()
	sheet_root.set_anchors_preset(Control.PRESET_FULL_RECT)
	sheet_root.visible = false
	add_child(sheet_root)
	sheet_dim = ColorRect.new()
	sheet_dim.set_anchors_preset(Control.PRESET_FULL_RECT)
	sheet_dim.color = Color(0.02, 0.04, 0.08, 0.55)
	sheet_dim.gui_input.connect(func(e: InputEvent):
		if e is InputEventMouseButton and e.is_pressed():
			close_play_sheet())
	sheet_root.add_child(sheet_dim)
	sheet_panel = PanelContainer.new()
	sheet_panel.set_anchors_preset(Control.PRESET_BOTTOM_WIDE)
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color("0f1a2c")
	sb.border_color = Color("c49c4e")
	sb.border_width_top = 2
	sb.corner_radius_top_left = 22
	sb.corner_radius_top_right = 22
	sb.shadow_color = Color(0, 0, 0, 0.6)
	sb.shadow_size = 18
	sb.content_margin_left = 14
	sb.content_margin_right = 14
	sb.content_margin_top = 8
	sb.content_margin_bottom = 12
	sb.anti_aliasing = true
	sheet_panel.add_theme_stylebox_override("panel", sb)
	sheet_root.add_child(sheet_panel)
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 8)
	sheet_panel.add_child(col)
	var handle := ColorRect.new()
	handle.color = Color("3c506e")
	handle.custom_minimum_size = Vector2(44, 5)
	handle.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	col.add_child(handle)
	var head := HBoxContainer.new()
	var title := Art.label("Oyna", 24, Art.INK, true)
	title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	head.add_child(title)
	var close := Art.button("✕", false, 18)
	close.custom_minimum_size = Vector2(46, 42)
	close.pressed.connect(func(): close_play_sheet())
	head.add_child(close)
	col.add_child(head)
	sheet_panel.set_meta("column", col)


func _sheet_height() -> float:
	return round(get_viewport_rect().size.y * SHEET_SHARE)


func open_play_sheet() -> void:
	if sheet_open or dialog_open:
		return
	sheet_open = true
	# The panel's content is made the first time it opens, after sign-in.
	var fresh := sheet_body == null
	if fresh:
		sheet_body = PlayScreen.new()
		sheet_body.size_flags_vertical = Control.SIZE_EXPAND_FILL
		sheet_panel.get_meta("column").add_child(sheet_body)
		sheet_body.setup(self, {})
	var h := _sheet_height()
	sheet_panel.offset_top = -h
	sheet_panel.offset_bottom = 0
	sheet_panel.position.y = get_viewport_rect().size.y
	sheet_root.visible = true
	sheet_dim.modulate.a = 0.0
	if not fresh:
		sheet_body.on_shown({})
	var t := create_tween().set_parallel(true).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
	t.tween_property(sheet_dim, "modulate:a", 1.0, SHEET_TIME)
	t.tween_property(sheet_panel, "position:y", get_viewport_rect().size.y - h, SHEET_TIME)


func close_play_sheet(instant := false) -> void:
	if not sheet_open:
		return
	sheet_open = false
	if instant:
		sheet_root.visible = false
		return
	var t := create_tween().set_parallel(true).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_IN)
	t.tween_property(sheet_dim, "modulate:a", 0.0, SHEET_TIME * 0.8)
	t.tween_property(sheet_panel, "position:y", get_viewport_rect().size.y, SHEET_TIME * 0.8)
	t.chain().tween_callback(func():
		if not sheet_open:
			sheet_root.visible = false)


func _drop_kept_pages(except: Control) -> void:
	close_play_sheet(true)
	if sheet_body != null:
		sheet_body.queue_free()
		sheet_body = null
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
	go(HOME_TAB)


# -------------------------------------------------------------- back inputs

func _notification(what: int) -> void:
	if what == NOTIFICATION_WM_GO_BACK_REQUEST:
		back()


func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("ui_cancel"):
		get_viewport().set_input_as_handled()
		back()


## A sideways swipe on a tab screen moves to the next open tab.
func _input(event: InputEvent) -> void:
	var touch := event as InputEventScreenTouch
	# Only the first finger counts, so a second finger can't move the start.
	if touch == null or touch.index != 0:
		return
	if touch.pressed:
		swipe_start = touch.position if current_name in TAB_SCREENS and not dialog_open and not sheet_open else Vector2(-1, -1)
		return
	if swipe_start.x < 0 or current_name not in TAB_SCREENS:
		return
	var moved: Vector2 = touch.position - swipe_start
	swipe_start = Vector2(-1, -1)
	if switching or dialog_open or absf(moved.x) < 120.0 or absf(moved.y) > 60.0:
		return
	var target := _neighbour_tab(-1 if moved.x > 0 else 1)
	if target != "":
		go(target)


# ----------------------------------------------------------------- dialogs

## Opens the menu from the top bar as a sheet at the bottom of the screen.
func open_menu() -> void:
	if dialog_open or switching:
		return
	dialog_open = true
	modal_root.visible = true
	var dim := _modal_dim()
	var sheet := PanelContainer.new()
	var sb := Art.panel_style(Art.PANEL, 20)
	sb.content_margin_left = 16
	sb.content_margin_right = 16
	sb.content_margin_top = 16
	sb.content_margin_bottom = 16 + int(safe_margins["bottom"])
	sheet.add_theme_stylebox_override("panel", sb)
	sheet.set_anchors_preset(Control.PRESET_BOTTOM_WIDE)
	sheet.grow_vertical = Control.GROW_DIRECTION_BEGIN
	modal_root.add_child(sheet)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 10)
	sheet.add_child(v)
	var who := Art.label(Session.user_name, 20, Art.INK, true)
	who.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	v.add_child(who)
	var guide := Art.button("Oyun rehberi", false, 17)
	guide.pressed.connect(func():
		_close_dialog(false)
		OS.shell_open(Api.base_url + "/oyun-rehberi.html"))
	v.add_child(guide)
	var support := Art.button("Destek: destek@heroauction.com.tr", false, 16)
	support.pressed.connect(func():
		_close_dialog(false)
		OS.shell_open("mailto:destek@heroauction.com.tr"))
	v.add_child(support)
	var out := Art.button("Çıkış yap", "danger", 17)
	out.pressed.connect(_confirm_sign_out)
	v.add_child(out)
	var close := Art.button("Kapat", false, 16)
	close.pressed.connect(func(): _close_dialog(false))
	v.add_child(close)

	dim.modulate.a = 0.0
	sheet.modulate.a = 0.0
	await get_tree().process_frame
	if not is_instance_valid(sheet):
		return
	var rest_y := sheet.position.y
	sheet.position.y = rest_y + 80.0
	var tw := create_tween().set_parallel(true).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
	tw.tween_property(dim, "modulate:a", 1.0, 0.18)
	tw.tween_property(sheet, "modulate:a", 1.0, 0.18)
	tw.tween_property(sheet, "position:y", rest_y, 0.22)


func _confirm_sign_out() -> void:
	_close_dialog(false)
	# A guest account lives only in this app's saved login, so it cannot be opened again.
	var warning := "Misafir hesabından çıkarsan bu hesaba ve altınına bir daha giremezsin." if Session.provider == "guest" else ""
	var sure: bool = await confirm("Çıkış yapılsın mı?", warning, "Çıkış yap", "Vazgeç")
	if not sure:
		return
	Session.sign_out()
	go("login")


## Dark layer under a dialog or sheet. Tapping it counts as no.
func _modal_dim() -> ColorRect:
	var dim := ColorRect.new()
	dim.color = Color(0, 0, 0, 0.5)
	dim.set_anchors_preset(Control.PRESET_FULL_RECT)
	dim.mouse_filter = Control.MOUSE_FILTER_STOP
	dim.gui_input.connect(func(e: InputEvent):
		var click := e as InputEventMouseButton
		if click and click.pressed:
			_close_dialog(false))
	modal_root.add_child(dim)
	return dim


## Asks a yes/no question in a small window. Tapping outside counts as no.
func confirm(title: String, body: String, ok_text: String, cancel_text: String) -> bool:
	if dialog_open:
		_close_dialog(false)
	dialog_open = true
	modal_root.visible = true
	var dim := _modal_dim()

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
	# Bars sit inside the safe area; the tab bar's panel reaches the bottom edge.
	top_bar.offset_left = 10
	top_bar.offset_right = -10
	top_bar.offset_top = top
	top_bar.offset_bottom = top + TopBar.HEIGHT
	tab_bar.set_bottom_inset(int(bottom))
	if sheet_panel:
		var ssb: StyleBoxFlat = sheet_panel.get_theme_stylebox("panel")
		ssb.content_margin_bottom = 12 + int(bottom)
	tab_bar.offset_top = -(BottomBar.HEIGHT + bottom)
	tab_bar.offset_bottom = 0
	for page in pages.get_children():
		var m := page.get_node_or_null("Margins")
		if m:
			_set_margins(m, bool(page.get_meta("shell", false)))


## Screen margins: the safe area, plus room for the bars on tab screens.
func _set_margins(m: MarginContainer, with_shell: bool) -> void:
	var top := int(safe_margins["top"])
	var bottom := int(safe_margins["bottom"])
	if with_shell:
		top += TopBar.HEIGHT + 8
		bottom += BottomBar.HEIGHT + 8
	m.add_theme_constant_override("margin_left", int(safe_margins["left"]))
	m.add_theme_constant_override("margin_right", int(safe_margins["right"]))
	m.add_theme_constant_override("margin_top", top)
	m.add_theme_constant_override("margin_bottom", bottom)


## Dark top-to-bottom veil over a backdrop, lighter in the middle.
func _veil_texture() -> Texture2D:
	var g := Gradient.new()
	g.offsets = PackedFloat32Array([0.0, 0.45, 1.0])
	var ink := Color(0.043, 0.071, 0.125)
	g.colors = PackedColorArray([Color(ink, 0.72), Color(ink, 0.5), Color(ink, 0.86)])
	var tex := GradientTexture2D.new()
	tex.gradient = g
	tex.fill_from = Vector2(0.5, 0.0)
	tex.fill_to = Vector2(0.5, 1.0)
	tex.width = 4
	tex.height = 256
	return tex


func _background_texture() -> Texture2D:
	var g := Gradient.new()
	g.set_color(0, Color("162844"))
	g.set_color(1, Color("0b1220"))
	var tex := GradientTexture2D.new()
	tex.gradient = g
	tex.fill = GradientTexture2D.FILL_RADIAL
	tex.fill_from = Vector2(0.5, 0.0)
	tex.fill_to = Vector2(0.5, 1.2)
	tex.width = 256
	tex.height = 512
	return tex
