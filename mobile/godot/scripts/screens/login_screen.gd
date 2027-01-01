extends VBoxContainer
## First screen, laid out like the website's landing: hero artwork banner with
## the title, then the dark "OYUNA KATIL" card with the gold guest button.
## It moves: the artwork drifts slowly closer, the title and card come in one
## after another and the gold button's glow breathes.

var main
var name_edit: LineEdit
var play_button: Button


func setup(main_node, _params: Dictionary) -> void:
	main = main_node
	add_theme_constant_override("separation", 0)

	var frame := PanelContainer.new()
	var fsb := StyleBoxFlat.new()
	fsb.bg_color = Color("0f1a2b")
	fsb.set_corner_radius_all(22)
	fsb.border_color = Color("2c3a52")
	fsb.set_border_width_all(1)
	fsb.anti_aliasing = true
	frame.add_theme_stylebox_override("panel", fsb)
	frame.clip_children = CanvasItem.CLIP_CHILDREN_AND_DRAW
	frame.size_flags_vertical = Control.SIZE_EXPAND_FILL
	add_child(frame)

	var stack := Control.new()
	stack.size_flags_vertical = Control.SIZE_EXPAND_FILL
	frame.add_child(stack)
	var art := TextureRect.new()
	art.texture = load("res://assets/ui/landing.jpg")
	art.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	art.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	art.set_anchors_preset(Control.PRESET_TOP_WIDE)
	art.custom_minimum_size = Vector2(0, 470)
	stack.add_child(art)
	# Slow drift toward the heroes and back, from the picture's centre.
	art.resized.connect(func(): art.pivot_offset = art.size / 2.0)
	var drift := art.create_tween().set_loops()
	drift.tween_property(art, "scale", Vector2(1.08, 1.08), 14.0).set_trans(Tween.TRANS_SINE)
	drift.tween_property(art, "scale", Vector2.ONE, 14.0).set_trans(Tween.TRANS_SINE)
	var fade := TextureRect.new()
	fade.texture = _fade_texture()
	fade.set_anchors_preset(Control.PRESET_FULL_RECT)
	fade.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	fade.stretch_mode = TextureRect.STRETCH_SCALE
	stack.add_child(fade)

	var col := VBoxContainer.new()
	col.set_anchors_preset(Control.PRESET_FULL_RECT)
	col.offset_left = 16
	col.offset_right = -16
	col.offset_top = 18
	col.offset_bottom = -16
	col.add_theme_constant_override("separation", 8)
	stack.add_child(col)

	var kicker := Art.label("●  KAHRAMAN AÇIK ARTIRMASI · STRATEJİ ARENASI", 12, Color("f1d39c"), true)
	kicker.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	col.add_child(kicker)
	var spacer := Control.new()
	spacer.custom_minimum_size = Vector2(0, 30)
	col.add_child(spacer)
	var title := Art.label("Hero Auction", 46, Color("fbf6ea"), true)
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	title.add_theme_constant_override("outline_size", 10)
	title.add_theme_color_override("font_outline_color", Color(0, 0, 0, 0.45))
	col.add_child(title)
	for line in ["Kahramanlarını seç.", "Arenada savaş."]:
		var sub := Art.label(line, 26, Color("f1d39c"), true)
		sub.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		sub.add_theme_constant_override("outline_size", 8)
		sub.add_theme_color_override("font_outline_color", Color(0, 0, 0, 0.5))
		col.add_child(sub)
	var grow := Control.new()
	grow.size_flags_vertical = Control.SIZE_EXPAND_FILL
	col.add_child(grow)

	var card := PanelContainer.new()
	var csb := Art.panel_style(Color("162238"), 18, Color("d7b97d"))
	csb.content_margin_left = 18
	csb.content_margin_right = 18
	csb.content_margin_top = 18
	csb.content_margin_bottom = 18
	csb.shadow_color = Color(0, 0, 0, 0.35)
	card.add_theme_stylebox_override("panel", csb)
	var box := VBoxContainer.new()
	box.add_theme_constant_override("separation", 12)
	card.add_child(box)
	var head := Art.label("OYUNA KATIL", 28, Color("fbf6ea"), true)
	head.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	box.add_child(head)
	var lead := Art.label("Bir oyuncu adı belirle ve arenaya katıl.", 15, Color("c9d3e2"))
	lead.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	box.add_child(lead)
	box.add_child(Art.label("OYUNCU ADIN", 13, Color("e9eee9"), true))
	name_edit = LineEdit.new()
	name_edit.placeholder_text = "Oyuncu adını yaz"
	name_edit.max_length = 20
	name_edit.custom_minimum_size = Vector2(0, 54)
	name_edit.text = Session.user_name if Session.user_name != "" else "Oyuncu"
	var esb := Art.panel_style(Color("0f1a2b"), 14, Color("4a5a75"))
	esb.shadow_size = 0
	name_edit.add_theme_stylebox_override("normal", esb)
	var efocus: StyleBoxFlat = esb.duplicate()
	efocus.border_color = Color("d7b97d")
	name_edit.add_theme_stylebox_override("focus", efocus)
	name_edit.add_theme_color_override("font_color", Color("fbf6ea"))
	box.add_child(name_edit)
	play_button = Art.button("MİSAFİR OLARAK OYNA  →", true, 19)
	play_button.pressed.connect(_on_play)
	box.add_child(play_button)
	var note := Art.label("Bilgisayar maçına giriş ücretsiz; galibiyette sabit ödül kazanırsın.", 13, Color("aab6c8"))
	note.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	box.add_child(note)
	col.add_child(card)
	_intro([kicker, title, col.get_child(3), col.get_child(4), card])
	_breathe(play_button)

	main.snapshot("01-login")
	if main.autoplay:
		name_edit.text = "Deneme"
		await get_tree().create_timer(0.5).timeout
		_on_play()


## The title and card fade in one after another; the title settles from a
## little larger.
func _intro(items: Array) -> void:
	var delay := 0.15
	for item in items:
		var c: Control = item
		c.modulate.a = 0.0
		var t := c.create_tween().set_parallel(true)
		t.tween_property(c, "modulate:a", 1.0, 0.5).set_delay(delay)
		if c is Label and c.get_theme_font_size("font_size") >= 40:
			c.resized.connect(func(): c.pivot_offset = c.size / 2.0)
			c.scale = Vector2(1.12, 1.12)
			t.tween_property(c, "scale", Vector2.ONE, 0.7).set_delay(delay).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
		delay += 0.18


## The gold button brightens and dims slowly so the eye finds it.
func _breathe(b: Button) -> void:
	var t := b.create_tween().set_loops()
	t.tween_property(b, "self_modulate", Color(1.18, 1.14, 1.05), 1.1).set_trans(Tween.TRANS_SINE)
	t.tween_property(b, "self_modulate", Color.WHITE, 1.1).set_trans(Tween.TRANS_SINE)


func _fade_texture() -> Texture2D:
	var g := Gradient.new()
	g.offsets = PackedFloat32Array([0.0, 0.3, 0.55, 0.8])
	g.colors = PackedColorArray([Color(0.06, 0.1, 0.17, 0.2), Color(0.06, 0.1, 0.17, 0.1), Color(0.06, 0.1, 0.17, 0.85), Color(0.06, 0.1, 0.17, 1)])
	var tex := GradientTexture2D.new()
	tex.gradient = g
	tex.fill_from = Vector2(0, 0)
	tex.fill_to = Vector2(0, 1)
	tex.width = 4
	tex.height = 256
	return tex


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
		main.go("play")
	else:
		main.toast(res.error)
		play_button.disabled = false
		play_button.text = "MİSAFİR OLARAK OYNA  →"
