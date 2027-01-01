extends Control
## One live portrait, only for the hero currently on the auction block.
## No extra downloads: the shader uses the same portrait as the team strip.

const PORTRAIT := preload("res://scripts/legendary_portrait.gdshader")
const GOLD := Color("f0c174")
const IVORY := Color("fff0bd")
const BRONZE := Color("946333")
const DARK := Color("0b1020")
const FLARE := 0
const EDGE := 1
const ARC := 2
const SPIRIT := 3
# Per-art direction: light hue, effect, two spell/weapon anchors, eye pair,
# curvature of the blade and horizontal focal point for landscape originals.
const PROFILES := {
	# Obsidyen Muhafız • hammer and shield
	"original:01": ["ff7829", FLARE, Vector2(.333,.813), Vector2(.847,.657), Vector4(.603,.140,.646,.154), 0., .510],
	# Gölge Suikastçı • void dagger
	"original:05": ["ba42ff", EDGE, Vector2(.323,.585), Vector2(.645,.826), Vector4(.611,.177,.66,.195), .38, .486],
	# Altın Muhafız • sun blade
	"original:06": ["ffb234", EDGE, Vector2(.294,.612), Vector2(.705,.932), Vector4.ZERO, -.07, .526],
	# Morvan • spirit in hand and staff
	"original:09": ["16ffc6", SPIRIT, Vector2(.268,.329), Vector2(.912,.312), Vector4(.586,.181,.618,.196), 0., .589],
	# Drogar • frozen gauntlet
	"original:11": ["51bcff", ARC, Vector2(.233,.546), Vector2(.699,.41), Vector4(.59,.18,.648,.197), 0., .5],
	# Vandra • blood crescent
	"original:12": ["ff143c", EDGE, Vector2(.312,.63), Vector2(.677,.785), Vector4(.497,.188,.592,.196), .55, .5],
	# Kael • thunder fist
	"original:14": ["ff9a21", ARC, Vector2(.177,.47), Vector2(.867,.39), Vector4(.593,.231,.658,.245), 0., .5],
	# Seraphine • dragon and staff
	"original:15": ["65baff", FLARE, Vector2(.289,.11), Vector2(.942,.216), Vector4.ZERO, 0., .5],
	# Ruh Dokuyucu • two spirit orbs
	"original:expansion-11": ["56ffd9", SPIRIT, Vector2(.285,.394), Vector2(.889,.251), Vector4.ZERO, 0., .5],
	# Güneş Mızrağı • lance
	"original:expansion-16": ["ff8521", EDGE, Vector2(.553,.351), Vector2(.985,.291), Vector4.ZERO, -.025, .5],
	# Işık Serafı • sun and halo
	"original:expansion-17": ["ffd052", FLARE, Vector2(.205,.111), Vector2(.949,.232), Vector4.ZERO, 0., .5],
	# Mor Hilal • curved twin blades
	"original:expansion-26": ["aa50ff", EDGE, Vector2(.319,.609), Vector2(.605,.767), Vector4(.53,.152,.586,.167), .66, .5],
	# Kış Kraliçesi • frost and crystal
	"original:expansion-28": ["75ceff", SPIRIT, Vector2(.888,.245), Vector2(.144,.122), Vector4.ZERO, 0., .5],
	# Gök Çekici • lightning
	"original:expansion-29": ["478fff", ARC, Vector2(.196,.125), Vector2(.368,.478), Vector4.ZERO, 0., .5],
	# Yıldız Kraliçesi • star and orrery
	"original:expansion-35": ["ffb35c", FLARE, Vector2(.884,.231), Vector2(.128,.085), Vector4.ZERO, 0., .5],
}
const FALLBACK := ["ffc573", FLARE, Vector2(.22,.66), Vector2(.78,.66), Vector4.ZERO, 0., .5]

var face := TextureRect.new()
var frame := Control.new()
var sparks := Control.new()
var ink := ShaderMaterial.new()
var title := ""
var tone := GOLD
var focus := .5
var elapsed := 0.0
var tempo := 1.0
var snowfall := false


func present(hero_name: String) -> void:
	title = hero_name
	mouse_filter = MOUSE_FILTER_IGNORE
	custom_minimum_size = Vector2(0, 244)
	size_flags_vertical = SIZE_EXPAND_FILL
	var id := str(Art.hero_named(title).get("id", ""))
	var profile: Array = PROFILES.get(id, FALLBACK)
	snowfall = id in ["original:11", "original:expansion-28"]
	tone = Color(profile[0])
	focus = profile[6]
	tempo = [0.85, 1.08, 1.18, 0.96][profile[1]]
	ink.shader = PORTRAIT
	ink.set_shader_parameter("hue", Vector3(tone.r, tone.g, tone.b))
	ink.set_shader_parameter("effect", profile[1])
	ink.set_shader_parameter("source", profile[2])
	ink.set_shader_parameter("target", profile[3])
	ink.set_shader_parameter("eyes", profile[4])
	ink.set_shader_parameter("bend", float(profile[5]))
	face.material = ink
	face.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	face.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR
	face.visible = false
	for layer in [face, sparks, frame]:
		layer.mouse_filter = MOUSE_FILTER_IGNORE
		add_child(layer)
	frame.draw.connect(_engrave)
	sparks.draw.connect(_dust)
	resized.connect(_layout)
	_layout()
	var tex := await Art.hero_texture(title)
	if not is_instance_valid(self) or is_queued_for_deletion() or not tex:
		return
	face.texture = tex
	_layout()
	face.visible = true
	elapsed = 0.0


func _layout() -> void:
	if size.x < 1.0 or size.y < 1.0:
		return
	var wide := face.texture and face.texture.get_width() > face.texture.get_height()
	var aspect := .875 if wide else .713
	var h := minf(size.y - 28.0, size.x * .84 / aspect)
	face.size = Vector2(roundf(h * aspect), roundf(h))
	face.position = ((size - face.size) / 2.0).round()
	for layer in [frame, sparks]:
		layer.position = face.position
		layer.size = face.size
	if face.texture:
		var ratio := face.size.aspect() / face.texture.get_size().aspect()
		var w := minf(1.0, ratio)
		var v := minf(1.0, 1.0 / ratio)
		var x := clampf(focus - .5*w, 0.0, 1.0-w)
		ink.set_shader_parameter("crop", Vector4(x, 0.0, w, v))
		ink.set_shader_parameter("aspect", face.size.aspect())
	frame.queue_redraw()
	queue_redraw()


func _process(delta: float) -> void:
	if not is_visible_in_tree():
		return
	elapsed += delta
	ink.set_shader_parameter("seconds", elapsed * tempo)
	sparks.queue_redraw()


# Static concentric engraved dial and the coloured aura behind the portrait.
func _draw() -> void:
	var c := size * .5
	var w := face.size.x
	if w < 2.0:
		return
	var radius := minf(size.x*.48, minf(size.y*.47, w*.78))
	for i in 14:
		draw_circle(c, radius*(1.0 - i*.033), Color(tone,.045))
	for r in [radius, radius - 5.0, radius - 22.0]:
		draw_arc(c,r,0,TAU,96,Color(GOLD,.31),1.0,true)
	for i in 60:
		var dir := Vector2.RIGHT.rotated(i * TAU/60.0)
		var major := i % 5 == 0
		draw_line(c+dir*(radius-10), c+dir*(radius-(21 if major else 14)), Color(GOLD,.65 if major else .34),1.0,true)
	for side in [-1.0,1.0]:
		var tip := c + Vector2(side*radius,0)
		draw_line(tip, c, Color(GOLD,.5),1.0,true)
		_gem(self,tip,6.0,tone)
	draw_colored_polygon(_outline(face.get_rect().grow(3.0)),DARK)


func _outline(rect: Rect2) -> PackedVector2Array:
	var r := minf(rect.size.y*.045, rect.size.x*.12)
	var x := Vector2(r,0)
	var y := Vector2(0,r)
	var a := rect.position
	var b := Vector2(rect.end.x,rect.position.y)
	var c := rect.end
	var d := Vector2(a.x,c.y)
	return PackedVector2Array([a+x,b-x,b+y,c-y,c-x,d+x,d-y,a+y,a+x])


func _gem(canvas: Control, center: Vector2, r: float, color: Color) -> void:
	var x := Vector2(r*.76,0)
	var y := Vector2(0,r)
	var diamond := PackedVector2Array([center-y,center+x,center+y,center-x,center-y])
	canvas.draw_polygon(diamond.slice(0,4),PackedColorArray([IVORY,color,color.darkened(.58),color]))
	canvas.draw_polyline(diamond, GOLD,1.0,true)


func _engrave() -> void:
	var s := frame.size
	if s.x < 1.0:
		return
	var rect := Rect2(Vector2.ZERO, s)
	frame.draw_polyline(_outline(rect.grow(4)),BRONZE,1.5,true)
	frame.draw_polyline_colors(_outline(rect),PackedColorArray([
		GOLD,IVORY,GOLD,BRONZE,IVORY,GOLD,BRONZE,IVORY,GOLD]),2.5,true)
	frame.draw_polyline(_outline(rect.grow(-5)),Color(IVORY,.52),1.0,true)
	var mid := s.x*.5
	for sign_x in [-1.0,1.0]:
		for sign_y in [-1.0,1.0]:
			var corner := .5*s*(Vector2.ONE+Vector2(sign_x,sign_y))
			var x := Vector2(-sign_x,0)
			var y := Vector2(0,-sign_y)
			var k := s.y*.045
			var wing := PackedVector2Array([corner+x*k*2.6,corner+x*k,corner+y*k,
				corner+y*k*2.6,corner+x*4+y*k,corner+x*k+y*4])
			frame.draw_polygon(wing,PackedColorArray([BRONZE,IVORY,GOLD,BRONZE,BRONZE,GOLD]))
			_gem(frame,corner+(x+y)*k*.55,4.3,tone)
	for side in [-1.0,1.0]:
		var point := Vector2(mid,0)
		var ray := Vector2(side,0)
		frame.draw_colored_polygon(PackedVector2Array([point+ray*5+Vector2.UP*6,point+ray*mid*.62,point+ray*4+Vector2.DOWN*2]),GOLD)
	_gem(frame, Vector2(mid,0),10.0,tone)
	var font := Art.bold_font()
	var fs := clampi(int(s.x*.102),18,35)
	while font.get_string_size(title,HORIZONTAL_ALIGNMENT_LEFT,-1,fs).x > s.x-32 and fs>12:
		fs -= 1
	var base := s.y - clampf(.051*s.y,13.,29.)
	var tag_y := base - fs - 6
	frame.draw_string_outline(font,Vector2(0,base),title,HORIZONTAL_ALIGNMENT_CENTER,s.x,fs,6,DARK)
	frame.draw_string(font,Vector2(0,base),title,HORIZONTAL_ALIGNMENT_CENTER,s.x,fs,Color("fff1cd"))
	var tag_size := clampi(int(s.x*.043),10,14)
	var tag := "E F S A N E V İ"
	var half := font.get_string_size(tag,HORIZONTAL_ALIGNMENT_LEFT,-1,tag_size).x*.5
	frame.draw_string_outline(font,Vector2(0,tag_y),tag,HORIZONTAL_ALIGNMENT_CENTER,s.x,tag_size,4,DARK)
	frame.draw_string(font,Vector2(0,tag_y),tag,HORIZONTAL_ALIGNMENT_CENTER,s.x,tag_size,GOLD)
	for side in [-1.,1.]:
		var dot := Vector2(mid + side*(half+10),tag_y-tag_size*.4)
		frame.draw_line(dot, Vector2(mid+side*mid*.76,dot.y),Color(GOLD,.8),1.,true)
		_gem(frame,dot,3.6,GOLD)


# Tiny deterministic motes, no nodes or textures per particle.
func _dust() -> void:
	var s := sparks.size
	var t := elapsed * tempo
	for i in 24:
		var phase := fposmod(i*.731 + t*(.12 + .026*(i%5)),1.0)
		var side := 1.0 if i%2 else -1.0
		var px := (.46 + .10*sin(i*3.8 + t*1.3)) * side
		var p := Vector2(s.x*(.5+px),s.y*(1.-phase))
		if snowfall:
			p = Vector2(s.x*(.5 + side*(.37+.13*sin(i*2.3 + t*1.9))),s.y*phase)
		var fade := sin(PI*phase)
		var col := Color("d6f6ff") if snowfall else (GOLD if i%3==0 else tone)
		var r := (1.15+float(i%4)*.39)*fade
		sparks.draw_circle(p, r*2.7,Color(col,.14*fade))
		sparks.draw_circle(p, r,Color(col.lightened(.48),.97*fade),true,-1,true)
		if i%4==0:
			sparks.draw_line(p-Vector2(0,r*3),p+Vector2(0,r*3),Color(IVORY,fade),1.,true)
