extends VBoxContainer
## Hero list like the website's "Kahramanlar" page: portrait cards by rarity,
## tap one to see its role, lanes and skills.

var main
var grid: GridContainer
var detail: PanelContainer


func setup(main_node, _params: Dictionary) -> void:
	main = main_node
	add_theme_constant_override("separation", 10)
	var head := HBoxContainer.new()
	var back := Art.back_button("← Ana menü")
	back.custom_minimum_size = Vector2(120, 40)
	back.pressed.connect(func(): main.back())
	head.add_child(back)
	var title := Art.label("Kahramanlar", 24, Art.INK, true)
	title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	head.add_child(title)
	var pad := Control.new()
	pad.custom_minimum_size = Vector2(120, 0)
	head.add_child(pad)
	add_child(head)

	detail = Art.panel()
	detail.visible = false
	add_child(detail)

	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	grid = GridContainer.new()
	grid.columns = 4
	grid.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	grid.add_theme_constant_override("h_separation", 8)
	grid.add_theme_constant_override("v_separation", 8)
	scroll.add_child(grid)
	add_child(scroll)
	await Art.load_heroes()
	if not is_instance_valid(self):
		return
	var order := {"legendary": 0, "epic": 1, "rare": 2, "common": 3}
	var list: Array = Art.heroes_by_id.values()
	list.sort_custom(func(a, b): return [order.get(str(a.get("rarity", "")), 9), str(a.get("name", ""))] < [order.get(str(b.get("rarity", "")), 9), str(b.get("name", ""))])
	for h in list:
		var cell := VBoxContainer.new()
		cell.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		cell.add_theme_constant_override("separation", 2)
		var p: Control = Art.portrait(str(h.get("name", "")), 110, str(h.get("rarity", "")))
		cell.add_child(p)
		var n := Art.label(str(h.get("name", "")), 11, Art.INK, true)
		n.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		n.clip_text = true
		cell.add_child(n)
		var btn := Button.new()
		btn.flat = true
		btn.set_anchors_preset(Control.PRESET_FULL_RECT)
		btn.pressed.connect(_show.bind(h))
		p.add_child(btn)
		grid.add_child(cell)
	main.snapshot("02c-heroes")


## Back button: an open hero card closes first.
func handle_back() -> bool:
	if detail.visible:
		detail.visible = false
		return true
	return false


func _show(h: Dictionary) -> void:
	for c in detail.get_children():
		c.queue_free()
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 12)
	row.add_child(Art.portrait(str(h.get("name", "")), 96, str(h.get("rarity", ""))))
	var v := VBoxContainer.new()
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	v.add_child(Art.label(str(h.get("name", "")), 20, Art.INK, true))
	var rarity := str(h.get("rarity", ""))
	v.add_child(Art.label("%s · %s" % [Art.RARITY_NAMES.get(rarity, rarity), Art.role_name(str(h.get("displayRole", h.get("role", ""))))], 14, Art.MUTED))
	var active: Dictionary = h.get("active", {}) if h.get("active") is Dictionary else {}
	if not active.is_empty():
		var a := Art.label("Beceri: %s" % str(active.get("name", "")), 14, Art.INK)
		a.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		v.add_child(a)
	row.add_child(v)
	var close := Art.button("✕", false, 14)
	close.custom_minimum_size = Vector2(40, 40)
	close.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
	close.pressed.connect(func(): detail.visible = false)
	row.add_child(close)
	detail.add_child(row)
	detail.visible = true
