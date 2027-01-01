extends ScrollContainer
## Komutan tab: the website's development tree. The commander's portrait
## sits in the middle of two rings with four branches around it: Savaş
## Ustalığı at the top, Çelik İrade on the right, Arkane Güç at the bottom and
## Yaşam Enerjisi on the left. Picking a branch (free) shows its level path,
## what the next level changes and the upgrade button with the server's
## price. The saved profile and every purchase stay on the server; the numbers
## here only present them, with the website's formulas.

const BRANCHES := [
	{"id": "attack", "name": "Savaş Ustalığı", "role": "SAVAŞÇI / SUİKASTÇI",
		"accent": Color("f1ae78"), "tint": Color("503021"), "at": Vector2(0.5, 0.13)},
	{"id": "defense", "name": "Çelik İrade", "role": "TANK",
		"accent": Color("8fbce9"), "tint": Color("21384c"), "at": Vector2(0.85, 0.48)},
	{"id": "magic", "name": "Arkane Güç", "role": "ENERJİ",
		"accent": Color("c6a4f0"), "tint": Color("3e2e52"), "at": Vector2(0.5, 0.85)},
	{"id": "support", "name": "Yaşam Enerjisi", "role": "DESTEK",
		"accent": Color("94d5b3"), "tint": Color("294739"), "at": Vector2(0.15, 0.48)},
]
const CAP := 40
## The website's commander numbers (commander-ability-rules.js).
const NORMAL_RATE := {"attack": 0.20, "defense": 0.17, "magic": 0.07, "support": 0.20}
const DEFENSE_ULTIMATE := 0.11
const ROUND_ENERGY := 15
const LEVELS_PER_ENERGY := 8
const TREE_HEIGHT := 340.0

var main
var profile: Dictionary = {}
var progression: Dictionary = {}
var selected := "attack"
var busy := false
var loaded := false
## Kept after an unclear network answer so a retry can never charge twice.
var pending_request: Dictionary = {}

var tree: Control
var core_pic: TextureRect
var core_name: Label
var medal_label: Label
var branch_nodes: Dictionary = {}
var detail: VBoxContainer
var message: Label
var spin := 0.0


func setup(main_node, _params: Dictionary) -> void:
	main = main_node
	horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	var col := VBoxContainer.new()
	col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	col.add_theme_constant_override("separation", 8)
	add_child(col)

	var eye := Art.label("KOMUTA MERKEZİ", 10, Color("a89c83"), true)
	eye.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	col.add_child(eye)
	var title := Art.label("Gelişim ağacı", 30, Color("eee4cc"), true)
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	col.add_child(title)
	var lead := Art.label("Dört bağımsız komutanı 40. seviyeye kadar geliştir. Komutanını maç hazırlığında seç.", 12, Color("8793a7"))
	lead.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	lead.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	col.add_child(lead)

	tree = Control.new()
	tree.custom_minimum_size = Vector2(0, TREE_HEIGHT)
	col.add_child(tree)
	_build_core()
	for b in BRANCHES:
		_build_branch(b)
	# Adding the tree to a visible container can emit resized synchronously.
	# Connect only when Core and every branch exist, then lay out once below.
	tree.draw.connect(_draw_tree)
	tree.resized.connect(_place_tree)

	var cap := HBoxContainer.new()
	cap.alignment = BoxContainer.ALIGNMENT_CENTER
	cap.add_theme_constant_override("separation", 18)
	cap.add_child(Art.label("Her dal · 40 seviye", 10, Color("bba273")))
	cap.add_child(Art.label("Dal seçimi altın harcamaz", 10, Color("778397")))
	col.add_child(cap)

	var card := PanelContainer.new()
	card.name = "Detail"
	col.add_child(card)
	detail = VBoxContainer.new()
	detail.add_theme_constant_override("separation", 8)
	card.add_child(detail)
	message = Art.label("", 13, Art.MUTED)
	message.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	message.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	col.add_child(message)

	_render()
	_place_tree()
	await _load()
	main.snapshot("05-commander")


func on_shown(_params: Dictionary) -> void:
	_load()


func _process(delta: float) -> void:
	# The outer ring turns slowly, like the website's constellation.
	spin = fmod(spin + delta * TAU / 90.0, TAU)
	tree.queue_redraw()


# ---------------------------------------------------------------- server

func _load() -> void:
	if busy:
		return
	var token := Session.auth_token
	var res: Dictionary = await Api.post("/api/commander/get", {"authToken": token, "developmentOnly": true})
	if token != Session.auth_token or not is_instance_valid(self):
		return
	if not res.ok:
		message.text = "⚠ " + str(res.error)
		return
	_take(res.data)
	loaded = true
	message.text = ""
	_render()


func _take(data: Dictionary) -> void:
	var p = data.get("profile")
	profile = p if p is Dictionary else {}
	var prog = data.get("progression")
	progression = prog if prog is Dictionary else {}
	if data.get("gold") != null:
		Session.gold = int(data.gold)
	if data.get("diamonds") != null:
		Session.diamonds = int(data.diamonds)
	if data.get("magicDust") != null:
		Session.magic_dust = int(data.magicDust)
	if is_instance_valid(main.top_bar):
		main.top_bar.refresh()


func _upgrade() -> void:
	var view := _view(selected)
	if busy or not view.can_upgrade:
		return
	var token := Session.auth_token
	var key := "%s:%s:%d" % [token, selected, view.level]
	if str(pending_request.get("key", "")) != key:
		pending_request = {"key": key, "body": {
			"authToken": token, "stat": selected, "developmentOnly": true,
			"expectedCurrentLevel": view.level, "requestId": Api.uuid()}}
	busy = true
	message.text = ""
	_render()
	var res: Dictionary = await Api.post("/api/commander/upgrade", pending_request.body)
	if not is_instance_valid(self) or token != Session.auth_token:
		return
	busy = false
	if res.ok:
		pending_request = {}
		_take(res.data)
		message.text = "✓ Geliştirme kaydedildi."
	else:
		# A clear refusal ends the request; an unclear answer keeps it, so the
		# next press repeats the same request and cannot charge twice.
		if int(res.status) > 0 and int(res.status) < 500:
			pending_request = {}
		message.text = "⚠ " + str(res.error)
		await _load()
	_render()


# ---------------------------------------------------------------- numbers

func _level(id: String) -> int:
	var levels = profile.get("levels", {})
	return int(levels.get(id, 0)) if levels is Dictionary else 0


## What the website shows for one branch, with the server's price when the
## server sent one for this exact level.
func _view(id: String) -> Dictionary:
	var level := mini(_level(id), CAP)
	var maxed := level >= CAP
	var quote: Dictionary = {}
	var branches = progression.get("branches", {})
	if branches is Dictionary and branches.get(id) is Dictionary:
		quote = branches[id]
	var matches := not quote.is_empty() and int(quote.get("currentLevel", -1)) == level
	var gold_cost := 0 if maxed else (int(quote.get("gold", 0)) if matches else _gold_cost(level))
	var can := not maxed and loaded and (bool(quote.get("canUpgrade", false)) if matches else Session.gold >= gold_cost)
	return {
		"level": level, "maxed": maxed, "next": level if maxed else level + 1,
		"gold": gold_cost, "can_upgrade": can,
		"reason": str(quote.get("reason", "")) if matches else ("" if can else "insufficient_gold"),
		"dust": int(quote.get("magicDust", 0)) if matches and bool(quote.get("requiresMagicDust", false)) else 0,
		"diamonds": int(quote.get("diamonds", 0)) if matches and bool(quote.get("requiresDiamonds", false)) else 0,
	}


## 0→1 costs 200, then ×1.2 per level, rounded up once (commander-economy.js).
static func _gold_cost(level: int) -> int:
	return int(ceil(200.0 * pow(1.2, level) - 0.000001))


static func _fmt(value: float) -> String:
	if is_equal_approx(value, roundf(value)):
		var digits := str(int(roundf(value)))
		var out := ""
		while digits.length() > 3:
			out = "." + digits.right(3) + out
			digits = digits.left(digits.length() - 3)
		return digits + out
	var text := ("%.2f" % value).rstrip("0").rstrip(".")
	return text.replace(".", ",")


func _rows(id: String, level: int) -> Array:
	var rows: Array = []
	var bonus := func(l: int) -> String:
		return ("+" + _fmt(l * 0.5)) if id == "support" else ("%" + _fmt(l * 0.5))
	var label: String = {"attack": "Saldırı artışı", "defense": "Savunma artışı",
		"magic": "Saldırı artışı", "support": "Şifa oranı · yüzde puanı"}[id]
	rows.append([label, bonus.call(level), bonus.call(level + 1)])
	var normal := func(l: int) -> String:
		return "%s + %%%s" % [_fmt(roundf(l * 0.4)), _fmt(NORMAL_RATE[id] * 100.0)]
	if id == "magic":
		rows.append(["Sersemletme · sabit etki", "1 eylem atlanır", "1 eylem atlanır"])
	else:
		rows.append(["Normal beceri etkisi", normal.call(level), normal.call(level + 1)])
	var energy := func(l: int) -> String:
		return "+%d" % (ROUND_ENERGY + int(l / LEVELS_PER_ENERGY))
	rows.append(["Her dolum / tur", energy.call(level), energy.call(level + 1)])
	if id == "defense":
		var shield := func(l: int) -> String:
			return "%" + _fmt(snappedf(DEFENSE_ULTIMATE * (1.0 + l * 0.01) * 100.0, 0.01))
		rows.append(["Son Kale · kalkan", shield.call(level), shield.call(level + 1)])
	return rows


# ---------------------------------------------------------------- tree

func _build_core() -> void:
	var core := VBoxContainer.new()
	core.name = "Core"
	core.mouse_filter = Control.MOUSE_FILTER_IGNORE
	core.add_theme_constant_override("separation", 8)
	core.custom_minimum_size = Vector2(130, 0)
	tree.add_child(core)
	var holder := Control.new()
	holder.custom_minimum_size = Vector2(112, 112)
	holder.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	holder.mouse_filter = Control.MOUSE_FILTER_IGNORE
	core.add_child(holder)
	var frame := PanelContainer.new()
	frame.set_anchors_preset(Control.PRESET_FULL_RECT)
	var fsb := StyleBoxFlat.new()
	fsb.bg_color = Color("191f2d")
	fsb.set_corner_radius_all(56)
	fsb.border_color = Color("d4b67c")
	fsb.set_border_width_all(1)
	fsb.shadow_color = Color(0.835, 0.706, 0.357, 0.25)
	fsb.shadow_size = 18
	fsb.anti_aliasing = true
	frame.add_theme_stylebox_override("panel", fsb)
	frame.clip_children = CanvasItem.CLIP_CHILDREN_AND_DRAW
	frame.mouse_filter = Control.MOUSE_FILTER_IGNORE
	holder.add_child(frame)
	core_pic = TextureRect.new()
	core_pic.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	core_pic.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	frame.add_child(core_pic)
	var medal := PanelContainer.new()
	var msb := StyleBoxFlat.new()
	msb.bg_color = Color("d9b978")
	msb.border_color = Color("0b111c")
	msb.set_border_width_all(2)
	msb.set_corner_radius_all(17)
	msb.anti_aliasing = true
	msb.content_margin_left = 4
	msb.content_margin_right = 4
	medal.add_theme_stylebox_override("panel", msb)
	medal.custom_minimum_size = Vector2(34, 34)
	medal.position = Vector2(80, 80)
	medal.mouse_filter = Control.MOUSE_FILTER_IGNORE
	medal_label = Art.label("0", 14, Color("2a2112"), true)
	medal_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	medal_label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	medal.add_child(medal_label)
	holder.add_child(medal)
	core_name = Art.label("", 14, Color("ded8c9"), true)
	core_name.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	core.add_child(core_name)


func _build_branch(b: Dictionary) -> void:
	var id := str(b.id)
	var button := Button.new()
	button.flat = true
	button.focus_mode = Control.FOCUS_NONE
	button.custom_minimum_size = Vector2(104, 100)
	button.pressed.connect(func(): _select(id))
	tree.add_child(button)
	var v := VBoxContainer.new()
	v.set_anchors_preset(Control.PRESET_FULL_RECT)
	v.add_theme_constant_override("separation", 3)
	v.mouse_filter = Control.MOUSE_FILTER_IGNORE
	button.add_child(v)
	var icon_box := PanelContainer.new()
	icon_box.custom_minimum_size = Vector2(56, 56)
	icon_box.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	icon_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	icon_box.pivot_offset = Vector2(28, 28)
	var isb := StyleBoxFlat.new()
	isb.bg_color = Color(b.tint).lerp(Color("151c28"), 0.35)
	isb.border_color = Color(0.557, 0.541, 0.502, 0.33)
	isb.set_border_width_all(1)
	isb.set_corner_radius_all(16)
	isb.shadow_color = Color(0, 0, 0, 0.4)
	isb.shadow_size = 8
	isb.anti_aliasing = true
	icon_box.add_theme_stylebox_override("panel", isb)
	v.add_child(icon_box)
	var glyph := TextureRect.new()
	glyph.texture = load("res://assets/commanders/branch-%s.svg" % id)
	glyph.custom_minimum_size = Vector2(34, 34)
	glyph.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	glyph.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	glyph.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	glyph.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	glyph.mouse_filter = Control.MOUSE_FILTER_IGNORE
	icon_box.add_child(glyph)
	var name_label := Art.label(str(b.name), 12, Color("b9c0ce"), true)
	name_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	v.add_child(name_label)
	var level_label := Art.label("0 / 40", 11, Color("8e9aad"))
	level_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	v.add_child(level_label)
	var marks := Control.new()
	marks.custom_minimum_size = Vector2(0, 8)
	marks.mouse_filter = Control.MOUSE_FILTER_IGNORE
	marks.draw.connect(func(): _draw_marks(marks, id))
	v.add_child(marks)
	branch_nodes[id] = {"button": button, "icon": icon_box, "style": isb, "name": name_label,
		"level": level_label, "marks": marks, "info": b}


func _place_tree() -> void:
	var s := tree.size
	var core: Control = tree.get_node("Core")
	core.size = core.get_combined_minimum_size()
	core.position = Vector2(s.x * 0.5, s.y * 0.48) - Vector2(core.size.x / 2.0, 56.0)
	for id in branch_nodes:
		var n: Dictionary = branch_nodes[id]
		var button: Button = n.button
		button.size = button.custom_minimum_size
		var at: Vector2 = n.info.at
		button.position = Vector2(s.x * at.x, s.y * at.y) - button.size / 2.0
		button.position.x = clampf(button.position.x, 0.0, s.x - button.size.x)
	tree.queue_redraw()


func _draw_tree() -> void:
	var s := tree.size
	var c := Vector2(s.x * 0.5, s.y * 0.48)
	var gold := Color(0.725, 0.647, 0.467)
	tree.draw_arc(c, 110.0, 0.0, TAU, 96, Color(gold, 0.18), 1.0, true)
	# Outer ring drawn as short dashes that turn slowly.
	for k in 48:
		var a := spin + k * TAU / 48.0
		tree.draw_arc(c, 150.0, a, a + TAU / 96.0, 4, Color(gold, 0.14), 1.0, true)
	var diamond := PackedVector2Array([Vector2(0, -3), Vector2(3, 0), Vector2(0, 3), Vector2(-3, 0)])
	for id in branch_nodes:
		var n: Dictionary = branch_nodes[id]
		var at: Vector2 = Vector2(s.x, s.y) * Vector2(n.info.at)
		var on: bool = id == selected
		var col: Color = Color(n.info.accent, 0.8) if on else Color(gold, 0.35)
		var from := c + (at - c).normalized() * 62.0
		var to := at - (at - c).normalized() * 36.0
		tree.draw_line(from, to, col, 2.0 if on else 1.0, true)
		var mid := from.lerp(to, 0.5)
		var pts := PackedVector2Array()
		for p in diamond:
			pts.append(mid + p)
		tree.draw_colored_polygon(pts, col)


func _draw_marks(marks: Control, id: String) -> void:
	var level := _level(id)
	var accent: Color = branch_nodes[id].info.accent
	var w := 4 * 5.0 + 3 * 5.0
	var x0 := (marks.size.x - w) / 2.0 + 2.5
	for k in 4:
		var c := Vector2(x0 + k * 10.0, 4.0)
		var pts := PackedVector2Array([c + Vector2(0, -3), c + Vector2(3, 0), c + Vector2(0, 3), c + Vector2(-3, 0)])
		var earned := level >= CAP * (k + 1) / 4
		marks.draw_colored_polygon(pts, accent if earned else Color("121b28"))
		pts.append(pts[0])
		marks.draw_polyline(pts, accent if earned else Color(0.443, 0.486, 0.561, 0.4), 1.0, true)


func _select(id: String) -> void:
	if selected == id:
		return
	selected = id
	message.text = ""
	_render()


# ---------------------------------------------------------------- render

func _render() -> void:
	var info: Dictionary = {}
	for b in BRANCHES:
		if b.id == selected:
			info = b
	for id in branch_nodes:
		var n: Dictionary = branch_nodes[id]
		var on: bool = id == selected
		var sb: StyleBoxFlat = n.style
		sb.border_color = Color(n.info.accent) if on else Color(0.557, 0.541, 0.502, 0.33)
		sb.set_border_width_all(2 if on else 1)
		sb.shadow_color = Color(n.info.accent, 0.45) if on else Color(0, 0, 0, 0.4)
		sb.shadow_size = 16 if on else 8
		n.icon.scale = Vector2(1.06, 1.06) if on else Vector2.ONE
		n.name.add_theme_color_override("font_color", Color("f0e8d8") if on else Color("b9c0ce"))
		n.level.text = "%d / %d" % [mini(_level(id), CAP), CAP]
		n.marks.queue_redraw()
	core_pic.texture = _portrait(selected)
	core_name.text = str(info.name)
	medal_label.text = str(mini(_level(selected), CAP))
	tree.queue_redraw()
	_render_detail(info)


func _portrait(id: String) -> Texture2D:
	var tex := Art.commander_texture(id)
	if tex == null:
		return null
	# The face is in the top square of the tall portrait.
	var atlas := AtlasTexture.new()
	atlas.atlas = tex
	var w := tex.get_width()
	atlas.region = Rect2(0, 0, w, mini(w, tex.get_height()))
	return atlas


func _render_detail(info: Dictionary) -> void:
	for c in detail.get_children():
		c.queue_free()
	var accent: Color = info.accent
	var tint: Color = info.tint
	var card: PanelContainer = detail.get_parent()
	var csb := StyleBoxFlat.new()
	csb.bg_color = Color("1c222e")
	csb.border_color = Color(0.714, 0.620, 0.404, 0.25)
	csb.border_width_top = 2
	csb.border_width_left = 1
	csb.border_width_right = 1
	csb.border_width_bottom = 1
	csb.set_corner_radius_all(13)
	csb.shadow_color = Color(0, 0, 0, 0.3)
	csb.shadow_size = 12
	csb.content_margin_left = 15
	csb.content_margin_right = 15
	csb.content_margin_top = 14
	csb.content_margin_bottom = 12
	csb.anti_aliasing = true
	card.add_theme_stylebox_override("panel", csb)
	csb.border_color = Color(accent, 0.45)

	var view := _view(selected)
	var head := HBoxContainer.new()
	var names := VBoxContainer.new()
	names.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	names.add_theme_constant_override("separation", 2)
	names.add_child(Art.label(str(info.role), 10, Color("919bab"), true))
	names.add_child(Art.label(str(info.name), 22, Color("eee6d2"), true))
	head.add_child(names)
	var status := "✓ SINIRA ULAŞILDI" if view.maxed else "%d → %d" % [view.level, view.next]
	head.add_child(Art.label(status, 13, accent, true))
	detail.add_child(head)

	var path := Control.new()
	path.custom_minimum_size = Vector2(0, 26)
	path.draw.connect(func(): _draw_path(path, view.level, view.maxed, accent, tint))
	detail.add_child(path)
	var bar := ProgressBar.new()
	bar.show_percentage = false
	bar.custom_minimum_size = Vector2(0, 4)
	bar.max_value = CAP
	bar.value = view.level
	var bg := StyleBoxFlat.new()
	bg.bg_color = Color(1, 1, 1, 0.07)
	bg.set_corner_radius_all(3)
	var fill := StyleBoxFlat.new()
	fill.bg_color = accent
	fill.set_corner_radius_all(3)
	bar.add_theme_stylebox_override("background", bg)
	bar.add_theme_stylebox_override("fill", fill)
	detail.add_child(bar)
	var note := Art.label("Bu komutanı maç hazırlığında seçtiğinde aşağıdaki etkiler geçerli olur.", 12, Color("9aaabd"))
	note.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	detail.add_child(note)

	for row in _rows(selected, view.level):
		var line := HBoxContainer.new()
		line.add_theme_constant_override("separation", 8)
		var what := Art.label(str(row[0]), 12, Color("9ba8b9"))
		what.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		what.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		line.add_child(what)
		line.add_child(Art.label(str(row[1]), 14, Color("b9c4d2")))
		if not view.maxed:
			line.add_child(Art.label("→", 14, accent, true))
			line.add_child(Art.label(str(row[2]), 14, Color("e2e7ef"), true))
		detail.add_child(line)

	var cost := ""
	if not view.maxed:
		cost = "%s ALTIN" % _fmt(view.gold)
		if view.dust > 0:
			cost += " + %s BÜYÜ TOZU" % _fmt(view.dust)
		if view.diamonds > 0:
			cost += " + %s ELMAS" % _fmt(view.diamonds)
	var state := "İŞLENİYOR…" if busy else ("✓ BU DAL TAMAMLANDI" if view.maxed else ("GELİŞTİR" if view.can_upgrade else _blocked(str(view.reason))))
	var up := Art.button("%s    %s" % [state, cost] if cost != "" else state, true, 15)
	up.custom_minimum_size = Vector2(0, 52)
	up.disabled = busy or not view.can_upgrade
	up.pressed.connect(_upgrade)
	detail.add_child(up)
	if not view.maxed and view.reason == "insufficient_gold" and loaded:
		var short := Art.label("%s altın daha gerekiyor." % _fmt(maxi(0, view.gold - Session.gold)), 12, Color("9aaabd"))
		short.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		detail.add_child(short)
	var later := Art.label("Seviyeler sırayla alınır. 15. seviyeden sonra geliştirmeler büyü tozu da ister.", 11, Color("7f8da0"))
	later.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	detail.add_child(later)


func _blocked(reason: String) -> String:
	if not loaded:
		return "YÜKLENİYOR…"
	match reason:
		"insufficient_gold":
			return "ALTIN YETERSİZ"
		"insufficient_diamonds":
			return "ELMAS YETERSİZ"
		"insufficient_magic_dust":
			return "BÜYÜ TOZU YETERSİZ"
		"pricing_unavailable":
			return "FİYAT KULLANILAMIYOR"
	return "GELİŞTİRME KULLANILAMIYOR"


## The website's short level path: 0, the last ten, now, next and 40.
func _draw_path(path: Control, level: int, maxed: bool, accent: Color, tint: Color) -> void:
	var points: Array[int] = [0, int(level / 10) * 10, level]
	if not maxed:
		points.append(level + 1)
	points.append(CAP)
	var unique: Array[int] = []
	for p in points:
		if not unique.has(p):
			unique.append(p)
	unique.sort()
	var width := minf(path.size.x, 280.0)
	var step := width / maxf(1.0, unique.size() - 1.0)
	var y := path.size.y / 2.0
	var r := 11.0
	for k in unique.size():
		var x := r + k * (step - 2.0 * r / maxf(1.0, unique.size() - 1.0))
		if k < unique.size() - 1:
			var nx := r + (k + 1) * (step - 2.0 * r / maxf(1.0, unique.size() - 1.0))
			path.draw_line(Vector2(x + r + 4, y), Vector2(nx - r - 4, y), Color(0.4, 0.44, 0.52, 0.35), 1.0, true)
		var value := unique[k]
		var ring := Color(0.475, 0.51, 0.58, 0.35)
		var text_col := Color("5c6c80")
		var fill := Color(0, 0, 0, 0)
		if value == level:
			ring = accent
			text_col = accent
			fill = tint
		elif value < level:
			ring = Color(0.45, 0.55, 0.47, 0.45)
			text_col = Color("9eb5aa")
			fill = Color(0.48, 0.6, 0.52, 0.12)
		elif value == level + 1 and not maxed:
			ring = Color("c7b27e")
			text_col = Color("eed7a6")
		if fill.a > 0:
			path.draw_circle(Vector2(x, y), r, fill, true, -1.0, true)
		path.draw_arc(Vector2(x, y), r, 0, TAU, 32, ring, 1.0, true)
		var font := path.get_theme_default_font()
		var t := str(value)
		var tw := font.get_string_size(t, HORIZONTAL_ALIGNMENT_LEFT, -1, 10).x
		path.draw_string(font, Vector2(x - tw / 2.0, y + 4), t, HORIZONTAL_ALIGNMENT_LEFT, -1, 10, text_col)
