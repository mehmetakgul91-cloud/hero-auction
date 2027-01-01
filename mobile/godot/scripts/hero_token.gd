extends Control
## One hero on the arena: portrait, health and shield, hit and heal effects.

const SIZE := 82.0

var hero_id := ""
var side := 0
var lane := "back"
var position_index := 0
var hp := 1.0
var max_hp := 1.0
var shield := 0.0
var home := Vector2.ZERO

var frame: Control
var hp_bar: ProgressBar
var shield_bar: ProgressBar
var name_label: Label
var hero_name := ""
var flash: ColorRect
var dead := false


func setup(hero: Dictionary, team_side: int) -> void:
	hero_id = str(hero.get("id", ""))
	side = team_side
	lane = str(hero.get("lane", "back"))
	position_index = int(hero.get("position", 0))
	max_hp = max(1.0, float(hero.get("maxHp", 1)))
	hp = float(hero.get("hp", max_hp))
	shield = float(hero.get("shield", 0))
	size = Vector2(SIZE, SIZE + 30)
	custom_minimum_size = size
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	pivot_offset = Vector2(SIZE / 2.0, SIZE / 2.0)

	hero_name = str(hero.get("name", ""))
	var rarity := str(Art.hero_named(hero_name).get("rarity", ""))
	# A soft pool of the team's colour under the hero, as in the website's arena.
	var pool := Pool.new()
	pool.color = Art.BLUE if side == 0 else Art.RED
	pool.position = Vector2(-10, SIZE - 10)
	pool.size = Vector2(SIZE + 20, 22)
	add_child(pool)
	frame = Art.portrait(hero_name, SIZE, rarity)
	frame.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(frame)
	var ring := Panel.new()
	var sb := StyleBoxFlat.new()
	sb.draw_center = false
	sb.set_corner_radius_all(int(SIZE * 0.16))
	sb.border_color = Art.BLUE if side == 0 else Art.RED
	sb.set_border_width_all(3)
	ring.add_theme_stylebox_override("panel", sb)
	ring.size = Vector2(SIZE, SIZE)
	ring.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(ring)
	flash = ColorRect.new()
	flash.size = Vector2(SIZE, SIZE)
	flash.color = Color(1, 0.2, 0.2, 0)
	flash.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(flash)

	hp_bar = Art.hp_bar(Art.GREEN)
	hp_bar.position = Vector2(0, SIZE + 4)
	hp_bar.size = Vector2(SIZE, 8)
	add_child(hp_bar)
	shield_bar = Art.hp_bar(Color("8fd3ff"))
	shield_bar.position = Vector2(0, SIZE + 13)
	shield_bar.size = Vector2(SIZE, 4)
	add_child(shield_bar)
	name_label = Art.label(hero_name, 11, Color("fbf6ea"))
	name_label.autowrap_mode = TextServer.AUTOWRAP_OFF
	name_label.clip_text = true
	name_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	name_label.position = Vector2(-10, SIZE + 16)
	name_label.size = Vector2(SIZE + 20, 14)
	name_label.add_theme_constant_override("outline_size", 4)
	name_label.add_theme_color_override("font_outline_color", Color(0, 0, 0, 0.9))
	add_child(name_label)
	_refresh()


func set_health(value: float, shield_value: float) -> void:
	hp = clamp(value, 0.0, max_hp)
	shield = max(0.0, shield_value)
	_refresh()


func _refresh() -> void:
	hp_bar.max_value = max_hp
	hp_bar.value = hp
	var fill: StyleBoxFlat = hp_bar.get_theme_stylebox("fill")
	var ratio := hp / max_hp
	fill.bg_color = Art.GREEN if ratio > 0.5 else (Art.GOLD if ratio > 0.25 else Art.RED)
	shield_bar.max_value = max_hp * 0.5
	shield_bar.value = shield
	shield_bar.visible = shield > 0
	if hp <= 0 and not dead:
		dead = true
		var tw := create_tween()
		tw.tween_property(self, "modulate", Color(0.35, 0.35, 0.4, 0.55), 0.4)
	elif hp > 0 and dead:
		dead = false
		modulate = Color.WHITE


func take_damage(value: float, absorbed: float, critical: bool) -> void:
	var blocked: float = min(shield, absorbed)
	shield = max(0.0, shield - blocked)
	hp = max(0.0, hp - value)
	_refresh()
	flash.color.a = 0.55
	var tw := create_tween()
	tw.tween_property(flash, "color:a", 0.0, 0.3)
	var shake := create_tween()
	for i in 3:
		shake.tween_property(self, "position", home + Vector2(randf_range(-5, 5), randf_range(-3, 3)), 0.03)
	shake.tween_property(self, "position", home, 0.04)
	if value > 0:
		float_text(("%d!" if critical else "-%d") % int(value), Color("ff6b6b") if not critical else Color("ffd166"), 24 if critical else 20)
	if absorbed > 0:
		float_text("%d engellendi" % int(absorbed), Color("8fd3ff"), 13, 18)


func heal(value: float) -> void:
	hp = min(max_hp, hp + value)
	_refresh()
	if value > 0:
		float_text("+%d" % int(value), Art.GREEN, 20)


func add_shield(value: float) -> void:
	shield += value
	_refresh()
	if value > 0:
		float_text("+%d kalkan" % int(value), Color("8fd3ff"), 15)


func show_skill(skill_name: String) -> void:
	float_text(skill_name, Art.GOLD, 15, -30)


func lunge_toward(target: Vector2, duration: float) -> void:
	var dir := (target - home)
	var hit: Vector2 = home + dir.normalized() * min(dir.length() * 0.45, 70.0)
	var tw := create_tween()
	tw.tween_property(self, "position", hit, duration * 0.5).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
	tw.tween_property(self, "position", home, duration * 0.6).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_IN)
	z_index = 2
	tw.finished.connect(func(): z_index = 0)


func float_text(text: String, color: Color, font_size: int = 16, y_offset: float = 0.0) -> void:
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", font_size)
	l.add_theme_font_override("font", Art.bold_font())
	l.add_theme_color_override("font_color", color)
	l.add_theme_constant_override("outline_size", 6)
	l.add_theme_color_override("font_outline_color", Color(0, 0, 0, 0.9))
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.size = Vector2(160, 30)
	l.position = Vector2(SIZE / 2.0 - 80, SIZE * 0.2 + y_offset)
	l.z_index = 5
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(l)
	var tw := l.create_tween()
	tw.tween_property(l, "position:y", l.position.y - 40, 0.8).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
	tw.parallel().tween_property(l, "modulate:a", 0.0, 0.8).set_delay(0.35)
	tw.finished.connect(l.queue_free)


class Pool extends Control:
	var color := Color.WHITE

	func _init() -> void:
		mouse_filter = Control.MOUSE_FILTER_IGNORE

	func _draw() -> void:
		var c := size / 2.0
		for k in 5:
			var t := 1.0 - k / 5.0
			var pts := PackedVector2Array()
			for j in 28:
				var a := j * TAU / 28.0
				pts.append(c + Vector2(cos(a) * c.x * t, sin(a) * c.y * t))
			draw_colored_polygon(pts, Color(color, 0.09))
