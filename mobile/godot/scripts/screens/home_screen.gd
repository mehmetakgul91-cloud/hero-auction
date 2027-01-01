extends VBoxContainer
## Home screen: only the top bar and the tabs, with the moving arena behind
## them (drawn by the page, see HomeBackdrop). The middle stays empty. Oyna in
## the tab bar opens the play panel; a soft hint above the tabs says so.

var main
var hint: Label


func setup(main_node, _params: Dictionary) -> void:
	main = main_node
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	var grow := Control.new()
	grow.size_flags_vertical = Control.SIZE_EXPAND_FILL
	grow.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(grow)
	hint = Art.label("OYNAMAK İÇİN OYNA’YA DOKUN", 13, Art.GOLD_INK, true)
	hint.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	hint.add_theme_constant_override("outline_size", 6)
	hint.add_theme_color_override("font_outline_color", Color(0, 0, 0, 0.7))
	add_child(hint)
	var t := create_tween().set_loops()
	t.tween_property(hint, "modulate:a", 0.5, 1.1).set_trans(Tween.TRANS_SINE)
	t.tween_property(hint, "modulate:a", 1.0, 1.1).set_trans(Tween.TRANS_SINE)
	main.snapshot("02-home")
	if main.autoplay:
		await get_tree().create_timer(0.4).timeout
		main.open_play_sheet()


func on_shown(_params: Dictionary) -> void:
	pass
