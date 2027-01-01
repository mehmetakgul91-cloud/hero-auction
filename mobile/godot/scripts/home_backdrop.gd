extends Control
## The moving arena behind the home screen and its bars. Three views of the
## sky arena take turns: the wide view first, then the blue stand, then the
## angled view. Each one fills the screen sharply (no blur anywhere) and the
## camera pans slowly across it; the next view fades in over it. On the wide
## view the waterfalls run, the crystals glint and the flags catch the light.
## Embers rise over every view.

const VIEWS := [
	"res://assets/ui/backdrops/sky-arena.webp",
	"res://assets/ui/backdrops/sky-arena-blue.webp",
	"res://assets/ui/backdrops/sky-arena-angled.webp",
]
## One full turn of the three views, in seconds.
const LOOP := 45.0
## Share of the loop one view is on screen, fade in and fade out included.
const SHOWN := 0.45
## Share of the loop a fade takes.
const FADE := 0.06
## How much of the picture's hidden width the pan crosses, per view.
const PAN := [0.8, 0.76, 0.76]

## Places on the wide view, as fractions of the picture: waterfalls
## (x, y, w, h), crystals (x, y) and flags (x, y).
const FALLS := [
	Rect2(0.0025, 0.6578, 0.0275, 0.1689),
	Rect2(0.1125, 0.6133, 0.0525, 0.2222),
	Rect2(0.845, 0.5689, 0.04, 0.2311),
	Rect2(0.935, 0.7289, 0.04, 0.08),
]
const CRYSTALS := [
	Vector2(0.27, 0.5316), Vector2(0.7325, 0.5316), Vector2(0.4975, 0.3449),
	Vector2(0.35, 0.6133), Vector2(0.645, 0.6133), Vector2(0.42, 0.7778),
	Vector2(0.58, 0.7778),
]
const FLAGS := [
	Vector2(0.1275, 0.3378), Vector2(0.145, 0.2844), Vector2(0.195, 0.24),
	Vector2(0.25, 0.1822), Vector2(0.325, 0.16), Vector2(0.3975, 0.1404),
	Vector2(0.575, 0.1333), Vector2(0.6475, 0.1644), Vector2(0.73, 0.1822),
	Vector2(0.7875, 0.2178), Vector2(0.84, 0.2844), Vector2(0.86, 0.3556),
]
const EMBER_COUNT := 14

var textures: Array[Texture2D] = []
var time := 0.0
var glow: Texture2D
var ember_glow: Texture2D
var embers: Array[Dictionary] = []
var lights: Control


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	clip_contents = true
	for path in VIEWS:
		textures.append(load(path))
	glow = _radial(Color(0.914, 1.0, 1.0), Color(0.5, 0.94, 1.0, 0.53))
	ember_glow = _radial(Color(1.0, 0.89, 0.63), Color(0.957, 0.663, 0.29, 0.8))
	var rng := RandomNumberGenerator.new()
	rng.seed = 7
	for i in EMBER_COUNT:
		embers.append({
			"x": rng.randf_range(0.04, 0.96),
			"y": rng.randf_range(0.02, 0.16),
			"size": rng.randf_range(3.0, 6.0),
			"period": rng.randf_range(10.0, 15.0),
			"phase": rng.randf(),
		})
	# Light effects add to the picture underneath, like the mockup's
	# "screen" blend, so they brighten without a solid patch.
	lights = Control.new()
	lights.set_anchors_preset(Control.PRESET_FULL_RECT)
	lights.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var mat := CanvasItemMaterial.new()
	mat.blend_mode = CanvasItemMaterial.BLEND_MODE_ADD
	lights.material = mat
	lights.draw.connect(_draw_lights)
	add_child(lights)


func _process(delta: float) -> void:
	time = fmod(time + delta, LOOP * 100.0)
	queue_redraw()
	lights.queue_redraw()


## Where view `i` is in its own turn, 0 to 1. View 0 starts at 0, then each
## next view one third of the loop later.
func _phase(i: int) -> float:
	return fmod(time / LOOP - i / 3.0 + 1.0 + FADE, 1.0)


## How visible view `i` is, 0 to 1.
func _alpha(i: int) -> float:
	var p := _phase(i)
	if p >= SHOWN:
		return 0.0
	if p < FADE:
		return p / FADE
	if p > SHOWN - FADE:
		return (SHOWN - p) / FADE
	return 1.0


## The picture's rectangle on screen: as tall as the screen, as wide as its
## shape needs, and slid across by the pan.
func _view_rect(i: int) -> Rect2:
	var tex := textures[i]
	var h := size.y
	var w := h * tex.get_width() / float(tex.get_height())
	if w < size.x:
		w = size.x
		h = w * tex.get_height() / float(tex.get_width())
	var hidden := w - size.x
	var t := smoothstep(0.0, 1.0, clampf(_phase(i) / SHOWN, 0.0, 1.0))
	var pan: float = PAN[i]
	var x := -hidden * (0.5 - pan / 2.0 + pan * t)
	return Rect2(x, (size.y - h) / 2.0, w, h)


func _draw() -> void:
	draw_rect(Rect2(Vector2.ZERO, size), Color("7fa3d0"))
	# The view that is fading out is drawn first so the one fading in is on top.
	var order := [0, 1, 2]
	order.sort_custom(func(a, b): return _phase(a) > _phase(b))
	for i in order:
		var a := _alpha(i)
		if a <= 0.0:
			continue
		draw_texture_rect(textures[i], _view_rect(i), false, Color(1, 1, 1, a))


func _draw_lights() -> void:
	var a := _alpha(0)
	if a > 0.0:
		var r := _view_rect(0)
		# Waterfalls: light streaks running down.
		for k in FALLS.size():
			var f: Rect2 = FALLS[k]
			var box := Rect2(r.position + f.position * r.size, f.size * r.size)
			var speed := 22.0 + k * 3.0
			var step := 9.0
			var y := fmod(time * speed, step)
			while y < box.size.y:
				var line_h := minf(2.5, box.size.y - y)
				lights.draw_rect(Rect2(box.position.x, box.position.y + y, box.size.x, line_h), Color(1, 1, 1, 0.22 * a))
				y += step
			var foam := 0.4 + 0.5 * (0.5 + 0.5 * sin(time * 2.6 + k * 1.7))
			var fc := Vector2(box.get_center().x, box.end.y)
			lights.draw_texture_rect(glow, Rect2(fc - Vector2(box.size.x * 0.7, 6), Vector2(box.size.x * 1.4, 12)), false, Color(1, 1, 1, 0.5 * foam * a))
		# Crystals on the pillar tops glint in turn.
		for k in CRYSTALS.size():
			var s := 0.5 + 0.5 * sin(time * 1.96 - k * 1.77)
			var c: Vector2 = r.position + CRYSTALS[k] * r.size + Vector2(0, -3.0 * s)
			var d := 8.0 + 10.0 * s
			lights.draw_texture_rect(glow, Rect2(c - Vector2(d, d) / 2.0, Vector2(d, d)), false, Color(1, 1, 1, (0.3 + 0.7 * s) * a))
		# Flags catch the light.
		for k in FLAGS.size():
			var s2 := maxf(0.0, sin(time * 3.9 - k * 0.9))
			var c2: Vector2 = r.position + FLAGS[k] * r.size + Vector2(2.0 * s2 - 1.0, 0)
			lights.draw_texture_rect(glow, Rect2(c2 - Vector2(5, 5), Vector2(10, 10)), false, Color(1, 0.95, 0.85, 0.6 * s2 * a))
	# Embers rise over every view.
	for e in embers:
		var p := fmod(time / float(e.period) + float(e.phase), 1.0)
		var fade := minf(p / 0.12, 1.0) * (1.0 - smoothstep(0.7, 1.0, p))
		var pos := Vector2(float(e.x) * size.x + 18.0 * p, size.y * (1.0 - float(e.y)) - p * size.y * 0.7)
		var d2: float = float(e.size) * 2.2
		lights.draw_texture_rect(ember_glow, Rect2(pos - Vector2(d2, d2) / 2.0, Vector2(d2, d2)), false, Color(1, 1, 1, 0.8 * fade))


func _radial(inner: Color, middle: Color) -> Texture2D:
	var g := Gradient.new()
	g.offsets = PackedFloat32Array([0.0, 0.35, 0.7, 1.0])
	g.colors = PackedColorArray([inner, middle, Color(middle, 0.0), Color(middle, 0.0)])
	var tex := GradientTexture2D.new()
	tex.gradient = g
	tex.fill = GradientTexture2D.FILL_RADIAL
	tex.fill_from = Vector2(0.5, 0.5)
	tex.fill_to = Vector2(1.0, 0.5)
	tex.width = 64
	tex.height = 64
	return tex
