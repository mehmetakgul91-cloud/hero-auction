extends ScrollContainer
## Between the battles of a series, drawn like the website's series choice
## (public/series-choice.js and arena-round.css): the series score strip and
## a round timer on top, the "N. TURA HAZIRLIK" title, your five heroes
## standing on gold rings, and a gold-edged drawer with the Değiştir and
## Güçlendir tabs. Replace one hero with an offer, or give one hero a star.
## The server owns the offers, the 30 second timer and the result, and picks a
## star for the strongest hero if time runs out.

const TeamBonds := preload("res://scripts/team_bonds.gd")
const SeriesRules := preload("res://scripts/series_rules.gd")
const POLL_SECONDS := 1.5
const BLUE := Color("7edfff")
const RED := Color("ffa29d")
const GOLD := Color("d8be86")
const GOLD_LIGHT := Color("fff1c8")
const RING := Color("e9c46f")
const OUT_TAG := Color("81cfef")
const IN_TAG := Color("f6c15e")
const STAGE_HEIGHT := 178.0

var main
var completed_round := 1
var data: Dictionary = {}
var received_at := 0
var mode := "replace"   # "replace" or "strengthen"; the website opens on Değiştir
var offer_id := ""
var out_id := ""
var hero_id := ""
var busy := false
var finished := false
var last_view := ""
## Test runs (--autoplay) pick once per round; polls must not pick again.
var autoplay_round := -1

var blue_score: Label
var red_score: Label
var length_label: Label
var timer_face: RoundTimer
var result_label: Label
var title_label: Label
var sub_label: Label
var stage: Control
var bonds_box: HFlowContainer
var drawer: VBoxContainer
var tabs: HBoxContainer
var replace_tab: Button
var strengthen_tab: Button
var body: VBoxContainer
var confirm_button: Button
var status_label: Label
var poll_timer: Timer


func setup(main_node, params: Dictionary) -> void:
	main = main_node
	completed_round = int(params.get("round", 1))
	horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	var col := VBoxContainer.new()
	col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	col.size_flags_vertical = Control.SIZE_EXPAND_FILL
	col.add_theme_constant_override("separation", 8)
	add_child(col)

	# Score strip (blue – red) and the round timer.
	var top := HBoxContainer.new()
	top.add_theme_constant_override("separation", 8)
	col.add_child(top)
	var strip := ScoreStrip.new()
	strip.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	top.add_child(strip)
	var sv := VBoxContainer.new()
	sv.add_theme_constant_override("separation", 0)
	strip.add_child(sv)
	length_label = Art.label("SERİ SKORU", 10, GOLD, true)
	length_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	sv.add_child(length_label)
	var score_row := HBoxContainer.new()
	score_row.alignment = BoxContainer.ALIGNMENT_CENTER
	score_row.add_theme_constant_override("separation", 10)
	sv.add_child(score_row)
	score_row.add_child(_vcenter(Art.label("MAVİ", 11, BLUE, true)))
	blue_score = _glow(Art.label("0", 32, BLUE, true), BLUE)
	score_row.add_child(blue_score)
	score_row.add_child(Art.label("–", 22, GOLD, true))
	red_score = _glow(Art.label("0", 32, RED, true), RED)
	score_row.add_child(red_score)
	score_row.add_child(_vcenter(Art.label("KIRMIZI", 11, RED, true)))
	timer_face = RoundTimer.new()
	top.add_child(timer_face)

	result_label = Art.label("", 13, Color("d9d0bf"))
	result_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	col.add_child(result_label)

	# "◈" between two gold lines, the title and the question.
	var orn := Ornament.new()
	col.add_child(orn)
	title_label = Art.label("Savaş sonucu işleniyor…", 23, GOLD_LIGHT, true)
	title_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	title_label.add_theme_constant_override("outline_size", 6)
	title_label.add_theme_color_override("font_outline_color", Color(0.24, 0.14, 0.03, 0.9))
	col.add_child(title_label)
	sub_label = Art.label("Bu tur ne yapacaksın?", 13, Color("d9d0bf"))
	sub_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	col.add_child(sub_label)

	# Your five heroes on gold rings.
	stage = Control.new()
	stage.custom_minimum_size = Vector2(0, STAGE_HEIGHT)
	stage.resized.connect(_place_stage)
	col.add_child(stage)
	bonds_box = HFlowContainer.new()
	bonds_box.alignment = FlowContainer.ALIGNMENT_CENTER
	bonds_box.add_theme_constant_override("h_separation", 6)
	bonds_box.add_theme_constant_override("v_separation", 6)
	col.add_child(bonds_box)
	var grow := Control.new()
	grow.size_flags_vertical = Control.SIZE_EXPAND_FILL
	col.add_child(grow)

	# The gold-edged drawer.
	var frame := PanelContainer.new()
	var fsb := StyleBoxFlat.new()
	fsb.bg_color = Color("0b1622")
	fsb.border_color = Color("dfb359")
	fsb.border_width_top = 2
	fsb.border_width_left = 1
	fsb.border_width_right = 1
	fsb.corner_radius_top_left = 18
	fsb.corner_radius_top_right = 18
	fsb.corner_radius_bottom_left = 10
	fsb.corner_radius_bottom_right = 10
	fsb.shadow_color = Color(0.945, 0.769, 0.376, 0.25)
	fsb.shadow_size = 14
	fsb.content_margin_left = 12
	fsb.content_margin_right = 12
	fsb.content_margin_top = 14
	fsb.content_margin_bottom = 12
	fsb.anti_aliasing = true
	frame.add_theme_stylebox_override("panel", fsb)
	col.add_child(frame)
	drawer = VBoxContainer.new()
	drawer.add_theme_constant_override("separation", 9)
	frame.add_child(drawer)
	tabs = HBoxContainer.new()
	tabs.add_theme_constant_override("separation", 6)
	replace_tab = _tab("⇄  Değiştir", "replace")
	strengthen_tab = _tab("★  Güçlendir", "strengthen")
	drawer.add_child(tabs)
	body = VBoxContainer.new()
	body.add_theme_constant_override("separation", 8)
	drawer.add_child(body)
	confirm_button = Button.new()
	confirm_button.custom_minimum_size = Vector2(0, 52)
	confirm_button.focus_mode = Control.FOCUS_NONE
	confirm_button.add_theme_font_override("font", Art.bold_font())
	confirm_button.add_theme_font_size_override("font_size", 17)
	for state in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color"]:
		confirm_button.add_theme_color_override(state, Color("2a1a08"))
	confirm_button.add_theme_color_override("font_disabled_color", Color("8e98a6"))
	_style_confirm()
	confirm_button.pressed.connect(_submit)
	drawer.add_child(confirm_button)
	status_label = Art.label("", 13, Color("a9b7c9"))
	status_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	status_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	drawer.add_child(status_label)
	var rule := Art.label("Süre biterse yıldız alabilecek en güçlü kahramana otomatik yıldız verilir.", 11, Color("7f8da0"))
	rule.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	rule.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	drawer.add_child(rule)

	poll_timer = Timer.new()
	poll_timer.wait_time = POLL_SECONDS
	poll_timer.timeout.connect(_poll)
	add_child(poll_timer)
	var tick := Timer.new()
	tick.wait_time = 0.25
	tick.timeout.connect(_render_timer)
	add_child(tick)
	poll_timer.start()
	tick.start()
	_poll()


func _vcenter(c: Control) -> Control:
	c.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	return c


func _glow(l: Label, color: Color) -> Label:
	l.add_theme_constant_override("outline_size", 8)
	l.add_theme_color_override("font_outline_color", Color(color, 0.25))
	return l


func _tab(text: String, id: String) -> Button:
	var b := Button.new()
	b.text = text
	b.focus_mode = Control.FOCUS_NONE
	b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b.custom_minimum_size = Vector2(0, 44)
	b.add_theme_font_override("font", Art.bold_font())
	b.add_theme_font_size_override("font_size", 14)
	b.pressed.connect(func(): _pick_mode(id))
	tabs.add_child(b)
	return b


func _style_confirm() -> void:
	var on := StyleBoxFlat.new()
	on.bg_color = Color("d2a95a")
	on.border_color = Color("fce5ad")
	on.set_border_width_all(1)
	on.set_corner_radius_all(12)
	on.shadow_color = Color(0.945, 0.769, 0.376, 0.4)
	on.shadow_size = 12
	on.anti_aliasing = true
	var off := StyleBoxFlat.new()
	off.bg_color = Color("293340")
	off.border_color = Color(0.424, 0.475, 0.529, 0.35)
	off.set_border_width_all(1)
	off.set_corner_radius_all(12)
	off.anti_aliasing = true
	for state in ["normal", "hover", "pressed", "focus"]:
		confirm_button.add_theme_stylebox_override(state, on)
	confirm_button.add_theme_stylebox_override("disabled", off)


# ---------------------------------------------------------------- server

func _poll() -> void:
	if busy or finished:
		return
	var res: Dictionary = await Api.get_json("/api/series-choice", {"code": Session.room_code, "token": Session.room_token})
	if not is_instance_valid(self) or finished or busy:
		return
	if not res.ok:
		status_label.text = "Seri bilgisi alınamadı: %s" % res.error
		return
	if status_label.text.begins_with("Seri bilgisi"):
		status_label.text = ""
	_settle(res.data)


## Moves on when the server has started the next battle or ended the series;
## otherwise shows the current state.
func _settle(value: Dictionary) -> void:
	if finished:
		return
	var s: Dictionary = value.get("series", {})
	var phase := str(s.get("phase", ""))
	if phase == "done":
		finished = true
		poll_timer.stop()
		main.toast("Seri sona erdi.")
		main.go("play")
		return
	if phase == "battle" and int(s.get("round", 1)) > completed_round:
		finished = true
		poll_timer.stop()
		main.go("prepare", {"title": "%d. savaş" % int(s.get("round", 1))})
		return
	data = value
	received_at = Time.get_ticks_msec()
	_render()
	if main.autoplay and str(s.get("phase", "")) == "choice" and s.get("chosen") == null and not busy \
			and autoplay_round != int(s.get("round", 1)):
		autoplay_round = int(s.get("round", 1))
		_autoplay_pick()


func _submit() -> void:
	if busy or finished or data.is_empty():
		return
	var s: Dictionary = data.series
	if str(s.get("phase", "")) != "choice" or s.get("chosen") != null:
		return
	var choice := {}
	if mode == "strengthen" and hero_id != "":
		choice = {"type": "strengthen", "heroId": hero_id}
	elif mode == "replace" and offer_id != "" and out_id != "":
		choice = {"type": "replace", "offerId": offer_id, "outId": out_id}
	else:
		return
	busy = true
	status_label.text = ""
	_render()
	var res: Dictionary = await Api.post("/api/series-choice", {
		"code": Session.room_code, "token": Session.room_token, "round": int(s.get("round", 1)), "choice": choice})
	if not is_instance_valid(self):
		return
	busy = false
	if res.ok:
		Input.vibrate_handheld(30)
		_settle(res.data)
		return
	status_label.text = "Seçim kaydedilemedi: %s" % res.error
	last_view = ""
	_poll()


# ---------------------------------------------------------------- choices

func _pick_mode(id: String) -> void:
	if busy or data.is_empty() or data.series.get("chosen") != null:
		return
	mode = id
	offer_id = ""
	out_id = ""
	hero_id = ""
	_render()


func _pick_offer(id: String) -> void:
	if busy:
		return
	offer_id = id
	_render()


func _pick_hero(id: String) -> void:
	if busy:
		return
	if mode == "replace":
		out_id = id
	else:
		hero_id = id
	Input.vibrate_handheld(15)
	_render()


## Test runs only: a star for the first hero that can take one, otherwise
## the first offer in place of the first hero.
func _autoplay_pick() -> void:
	mode = "strengthen"
	hero_id = ""
	for hero in _team():
		if SeriesRules.clamp_stars(hero.get("stars", 0)) < SeriesRules.MAX_STARS:
			hero_id = str(hero.get("id", ""))
			break
	var offers: Array = data.series.get("offers", [])
	if hero_id == "" and not offers.is_empty() and not _team().is_empty():
		mode = "replace"
		offer_id = str(offers[0].get("id", ""))
		out_id = str(_team()[0].get("id", ""))
	await get_tree().create_timer(0.6).timeout
	if is_instance_valid(self):
		_submit()


# ---------------------------------------------------------------- drawing

func _seat() -> int:
	return int(data.get("seat", 0))


func _team() -> Array:
	var teams: Array = data.get("teams", [])
	return teams[_seat()] if teams.size() > _seat() and teams[_seat()] is Array else []


func _find(list: Array, id: String) -> Dictionary:
	for item in list:
		if item is Dictionary and str(item.get("id", "")) == id:
			return item
	return {}


func _render() -> void:
	if data.is_empty():
		return
	var s: Dictionary = data.series
	var seat := _seat()
	var team := _team()
	var chosen = s.get("chosen")
	var view := JSON.stringify([s.get("phase"), s.get("round"), s.get("wins"), s.get("offers"), chosen,
		s.get("opponentChosen"), team, mode, offer_id, out_id, hero_id, busy])
	_render_timer()
	# A poll that only moves the clock must not rebuild under the player's finger.
	if view == last_view:
		return
	last_view = view

	var wins: Array = s.get("wins", [0, 0])
	# You are blue, as in the arena.
	blue_score.text = str(int(wins[seat]))
	red_score.text = str(int(wins[1 - seat]))
	var length := SeriesRules.normalize(s.get("length"), 1)
	length_label.text = "SERİ SKORU · %d TUR" % length
	result_label.text = _last_battle_text(s, seat)
	title_label.text = "%s TURA HAZIRLIK" % _ordinal(completed_round + 1)

	var choosing := str(s.get("phase", "")) == "choice"
	var offers: Array = s.get("offers", [])
	var offer := _find(offers, offer_id)
	_render_stage(team, chosen)
	_render_bonds(team)
	for c in body.get_children():
		body.remove_child(c)
		c.queue_free()
	tabs.visible = choosing and chosen == null
	_paint_tab(replace_tab, mode == "replace", busy)
	_paint_tab(strengthen_tab, mode == "strengthen", busy)
	confirm_button.visible = choosing and chosen == null
	if not choosing:
		title_label.text = "Savaş sonucu işleniyor…"
		sub_label.text = ""
		return
	if chosen is Dictionary:
		sub_label.text = "Seçimin kaydedildi"
		_render_saved(team, chosen, s)
		return
	sub_label.text = "Bu tur ne yapacaksın?"
	if status_label.text.begins_with("Rakibin") or status_label.text.begins_with("Sonraki"):
		status_label.text = ""
	if mode == "strengthen":
		_render_strengthen(team)
	else:
		_render_replace(team, offers, offer)


## "İKİNCİ", "ÜÇÜNCÜ"… as the website writes the round; numbers past seven.
func _ordinal(n: int) -> String:
	var words := ["", "BİRİNCİ", "İKİNCİ", "ÜÇÜNCÜ", "DÖRDÜNCÜ", "BEŞİNCİ", "ALTINCI", "YEDİNCİ"]
	return words[n] if n > 0 and n < words.size() else "%d." % n


func _last_battle_text(s: Dictionary, seat: int) -> String:
	for entry in s.get("history", []):
		if entry is Dictionary and int(entry.get("round", 0)) == completed_round:
			var w = entry.get("winner")
			if w == null:
				return "%d. savaş berabere bitti." % completed_round
			return "%d. savaşı kazandın." % completed_round if int(w) == seat else "%d. savaşı rakibin kazandı." % completed_round
	return ""


func _render_timer() -> void:
	if timer_face == null:
		return
	var s: Dictionary = data.get("series", {})
	if s.is_empty() or str(s.get("phase", "")) != "choice" or s.get("chosen") != null or s.get("deadline") == null:
		timer_face.visible = false
		return
	var now := float(data.get("serverNow", 0)) + float(Time.get_ticks_msec() - received_at)
	var deadline := float(s.deadline)
	var start := float(s.choiceStartsAt) if s.get("choiceStartsAt") != null else deadline - SeriesRules.CHOICE_MS
	var total := maxf(1.0, deadline - start)
	var left := clampf(deadline - now, 0.0, total)
	timer_face.visible = true
	timer_face.seconds = int(ceilf(left / 1000.0))
	timer_face.share = left / total
	timer_face.queue_redraw()


func _paint_tab(b: Button, on: bool, locked: bool) -> void:
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color("5a3a1e") if on else Color("132030")
	sb.border_color = Color("ffdf8b") if on else Color("33475e")
	sb.set_border_width_all(1)
	sb.set_corner_radius_all(10)
	sb.shadow_color = Color(1.0, 0.773, 0.408, 0.33) if on else Color(0, 0, 0, 0)
	sb.shadow_size = 12 if on else 0
	sb.anti_aliasing = true
	for state in ["normal", "hover", "pressed", "focus", "disabled"]:
		b.add_theme_stylebox_override(state, sb)
	for state in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color", "font_disabled_color"]:
		b.add_theme_color_override(state, Color("ffe9b5") if on else Color("b9c6d6"))
	b.disabled = locked


# ---------------------------------------------------------------- stage

## Five heroes in a shallow zigzag, each on a gold ring. The one you pick
## steps forward and glows; the others dim while you are picking.
func _render_stage(team: Array, chosen) -> void:
	for c in stage.get_children():
		stage.remove_child(c)
		c.queue_free()
	var picking := chosen == null and (mode == "strengthen" or offer_id != "")
	var picked := hero_id if mode == "strengthen" else out_id
	for i in team.size():
		var hero: Dictionary = team[i]
		var id := str(hero.get("id", ""))
		var stars := SeriesRules.clamp_stars(hero.get("stars", 0))
		if chosen is Dictionary and str(chosen.get("type", "")) == "strengthen" and str(chosen.get("heroId", "")) == id:
			stars = mini(stars + 1, SeriesRules.MAX_STARS)
		var full := mode == "strengthen" and stars >= SeriesRules.MAX_STARS
		var spot := Pedestal.new()
		spot.hero_name = str(hero.get("name", ""))
		spot.stars = stars
		spot.selected = picking and picked == id
		spot.dimmed = picking and picked != "" and picked != id
		spot.tag = "GİDEN" if mode == "replace" and out_id == id and chosen == null else ""
		spot.disabled = not picking or busy or full
		spot.set_meta("index", i)
		if picking and not full:
			spot.pressed.connect(_pick_hero.bind(id))
		stage.add_child(spot)
		_load_sprite(spot, id, spot.hero_name)
	_place_stage()


func _load_sprite(spot: Pedestal, id: String, hero_name: String) -> void:
	var tex: Texture2D = await Art.hero_sprite(id)
	if tex == null:
		tex = await Art.hero_texture(hero_name)
	if is_instance_valid(spot):
		spot.sprite = tex
		spot.queue_redraw()


func _place_stage() -> void:
	var n := stage.get_child_count()
	if n == 0:
		return
	var w := stage.size.x
	var slot := minf(86.0, w / n)
	var x0 := (w - slot * n) / 2.0
	for c in stage.get_children():
		var i: int = c.get_meta("index", 0)
		c.size = Vector2(slot, STAGE_HEIGHT - 24.0)
		c.position = Vector2(x0 + i * slot, 24.0 if i % 2 == 1 else 4.0)


func _render_bonds(team: Array) -> void:
	for c in bonds_box.get_children():
		bonds_box.remove_child(c)
		c.queue_free()
	var c := TeamBonds.counts(team)
	for id in TeamBonds.ORDER:
		var n := int(c.get(id, 0))
		if n == 0:
			continue
		bonds_box.add_child(_bond_chip(id, n))


func _bond_chip(id: String, n: int) -> PanelContainer:
	var b: Dictionary = TeamBonds.BONDS[id]
	var working := TeamBonds.tier(id, n) > 0
	var chip := PanelContainer.new()
	var sb := StyleBoxFlat.new()
	sb.set_corner_radius_all(10)
	sb.bg_color = Color("0b1628")
	sb.border_color = b.color if working else Color("2f4763")
	sb.set_border_width_all(1)
	sb.content_margin_left = 8
	sb.content_margin_right = 8
	sb.content_margin_top = 2
	sb.content_margin_bottom = 2
	chip.add_theme_stylebox_override("panel", sb)
	chip.add_child(Art.label("%s %s" % [b.name, TeamBonds.count_label(id, n)], 11, Color("d7e3f1") if working else Color("93a6bd"), true))
	return chip


# ---------------------------------------------------------------- drawer

func _question(text: String) -> void:
	body.add_child(Art.label(text, 13, Color("e6dcc8"), true))


func _render_replace(team: Array, offers: Array, offer: Dictionary) -> void:
	var out := _find(team, out_id)
	confirm_button.text = "♦   Değişimi onayla   ♦"
	confirm_button.disabled = busy or offer.is_empty() or out.is_empty()
	_question("Takıma kimi alacaksın?")
	if offers.is_empty():
		body.add_child(Art.label("Aday yok. Güçlendir'i seç.", 13, Color("93a6bd")))
		return
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 6)
	for hero in offers:
		row.add_child(_offer_card(hero, team, str(hero.get("id", "")) == offer_id))
	body.add_child(row)
	if offer.is_empty():
		body.add_child(Art.label("Bir aday seç, sonra sahadan çıkacak kahramana dokun.", 12, Color("93a6bd")))
		return
	var swap := HBoxContainer.new()
	swap.add_theme_constant_override("separation", 6)
	swap.add_child(_swap_box("GİDEN", str(out.get("name", "Sahadan seç")), OUT_TAG, Color("cfeefa")))
	swap.add_child(_vcenter(Art.label("→", 16, GOLD, true)))
	swap.add_child(_swap_box("GİRECEK", str(offer.get("name", "")), IN_TAG, Color("ffe9b5")))
	body.add_child(swap)
	if not out.is_empty():
		var change := Art.label(TeamBonds.swap_text(TeamBonds.swap_changes(team, str(offer.get("name", "")), str(out.get("name", "")))), 11, Color("a9b7c9"))
		change.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		body.add_child(change)


func _offer_card(hero: Dictionary, team: Array, on: bool) -> Button:
	var b := Button.new()
	b.focus_mode = Control.FOCUS_NONE
	b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b.custom_minimum_size = Vector2(0, 132)
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color("241d12") if on else Color("0a1625")
	sb.border_color = IN_TAG if on else Color("2a3d54")
	sb.set_border_width_all(2 if on else 1)
	sb.set_corner_radius_all(12)
	sb.shadow_color = Color(IN_TAG, 0.33) if on else Color(0, 0, 0, 0)
	sb.shadow_size = 14 if on else 0
	sb.anti_aliasing = true
	for state in ["normal", "hover", "pressed", "focus", "disabled"]:
		b.add_theme_stylebox_override(state, sb)
	b.disabled = busy
	b.pressed.connect(_pick_offer.bind(str(hero.get("id", ""))))
	var v := VBoxContainer.new()
	v.set_anchors_preset(Control.PRESET_FULL_RECT)
	v.offset_left = 4
	v.offset_right = -4
	v.offset_top = 6
	v.offset_bottom = -6
	v.alignment = BoxContainer.ALIGNMENT_CENTER
	v.add_theme_constant_override("separation", 3)
	v.mouse_filter = Control.MOUSE_FILTER_IGNORE
	b.add_child(v)
	var hero_name := str(hero.get("name", ""))
	var pic := Art.portrait(hero_name, 52, str(hero.get("rarity", "")))
	pic.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	v.add_child(pic)
	var n := Art.label(hero_name, 11, Color("f1f5fb"), true)
	n.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	n.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	v.add_child(n)
	var bond := TeamBonds.bond_of(hero_name)
	if bond != "":
		var chip := _bond_chip(bond, 1)
		chip.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
		(chip.get_child(0) as Label).text = str(TeamBonds.BONDS[bond].name)
		v.add_child(chip)
	var news := TeamBonds.offer_text(team, hero_name)
	var e := Art.label(news, 10, Color("ffd58a") if news.find("güçlenir") >= 0 else Color("93a6bd"))
	e.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	e.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	v.add_child(e)
	for c in v.get_children():
		if c is Control:
			c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return b


func _swap_box(tag: String, hero_name: String, tag_color: Color, text_color: Color) -> PanelContainer:
	var box := PanelContainer.new()
	box.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color(0, 0, 0, 0)
	sb.border_color = tag_color
	sb.set_border_width_all(1)
	sb.set_corner_radius_all(9)
	sb.content_margin_left = 8
	sb.content_margin_right = 8
	sb.content_margin_top = 4
	sb.content_margin_bottom = 4
	box.add_theme_stylebox_override("panel", sb)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 0)
	v.add_child(Art.label(tag, 9, tag_color, true))
	v.add_child(Art.label(hero_name, 12, text_color, true))
	box.add_child(v)
	return box


func _render_strengthen(team: Array) -> void:
	var hero := _find(team, hero_id)
	confirm_button.text = "♦   Yıldızı ver   ♦"
	confirm_button.disabled = busy or hero.is_empty()
	_question("Yıldızı kime vereceksin?")
	if hero.is_empty():
		body.add_child(Art.label("Sahadan bir kahramana dokun. En fazla %d yıldız." % SeriesRules.MAX_STARS, 12, Color("93a6bd")))
		return
	var stars := SeriesRules.clamp_stars(hero.get("stars", 0))
	var card := HBoxContainer.new()
	card.add_theme_constant_override("separation", 10)
	card.add_child(Art.portrait(str(hero.get("name", "")), 56, str(hero.get("rarity", ""))))
	var cv := VBoxContainer.new()
	cv.alignment = BoxContainer.ALIGNMENT_CENTER
	var nr := HBoxContainer.new()
	nr.add_theme_constant_override("separation", 6)
	nr.add_child(Art.label(str(hero.get("name", "")), 15, Color("f1f5fb"), true))
	nr.add_child(_vcenter(Stars.new(stars, SeriesRules.MAX_STARS, 13)))
	nr.add_child(Art.label("→", 13, GOLD, true))
	nr.add_child(_vcenter(Stars.new(stars + 1, SeriesRules.MAX_STARS, 13)))
	cv.add_child(nr)
	cv.add_child(Art.label("1 yıldız · Temel değerler +%%%d" % int(roundf(SeriesRules.STAR_BONUS * 100)), 11, Color("a9b7c9")))
	card.add_child(cv)
	body.add_child(card)
	var cmp := SeriesRules.star_comparison(hero.get("power"), stars)
	if cmp.is_empty():
		return
	var grid := HBoxContainer.new()
	grid.add_theme_constant_override("separation", 6)
	for i in 3:
		var cell := PanelContainer.new()
		cell.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var csb := StyleBoxFlat.new()
		csb.bg_color = Color("0a1625")
		csb.border_color = Color("2a3d54")
		csb.set_border_width_all(1)
		csb.set_corner_radius_all(9)
		csb.content_margin_left = 6
		csb.content_margin_right = 6
		csb.content_margin_top = 4
		csb.content_margin_bottom = 4
		cell.add_theme_stylebox_override("panel", csb)
		var cvv := VBoxContainer.new()
		cvv.add_theme_constant_override("separation", 0)
		cvv.add_child(Art.label(["CAN", "SALDIRI", "SAVUNMA"][i], 9, Color("93a6bd"), true))
		var line := HBoxContainer.new()
		line.add_theme_constant_override("separation", 4)
		line.add_child(Art.label(str(cmp.before[i]), 12, Color("b9c4d2")))
		line.add_child(Art.label("→", 12, GOLD))
		line.add_child(Art.label(str(cmp.after[i]), 13, Color("9fe8b5"), true))
		cvv.add_child(line)
		cell.add_child(cvv)
		grid.add_child(cell)
	body.add_child(grid)


func _render_saved(team: Array, chosen: Dictionary, s: Dictionary) -> void:
	var star := str(chosen.get("type", "")) == "strengthen"
	var hero := _find(team, str(chosen.get("heroId", ""))) if star else _find(s.get("offers", []), str(chosen.get("offerId", "")))
	var l := Art.label(str(hero.get("name", "Seçimin kaydedildi")), 18, Color("f1f5fb"), true)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	body.add_child(l)
	var what := Art.label("1 yıldız kazandı" if star else "Takıma katılıyor", 14, Color("9fe8b5"), true)
	what.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	body.add_child(what)
	status_label.text = "Sonraki savaş hazırlanıyor…" if bool(s.get("opponentChosen", false)) else "Rakibin seçimi bekleniyor…"


# ---------------------------------------------------------------- pieces

## The score strip: blue on the left fading through navy to red on the right,
## with a thin gold frame.
class ScoreStrip extends PanelContainer:
	func _ready() -> void:
		var sb := StyleBoxFlat.new()
		sb.bg_color = Color(0, 0, 0, 0)
		sb.border_color = Color("ad915a")
		sb.set_border_width_all(1)
		sb.set_corner_radius_all(12)
		sb.content_margin_top = 4
		sb.content_margin_bottom = 4
		sb.shadow_color = Color(0, 0, 0, 0.5)
		sb.shadow_size = 10
		sb.anti_aliasing = true
		add_theme_stylebox_override("panel", sb)

	func _draw() -> void:
		var r := Rect2(Vector2(2, 2), size - Vector2(4, 4))
		var steps := 24
		for k in steps:
			var t := k / float(steps - 1)
			var c := Color("133353").lerp(Color("0a1528"), minf(t * 2.0, 1.0)) if t < 0.5 \
				else Color("0a1528").lerp(Color("220f1a"), (t - 0.5) * 2.0)
			draw_rect(Rect2(r.position.x + r.size.x * k / steps, r.position.y, r.size.x / steps + 1.0, r.size.y), c)


## The round timer: seconds in a gold ring that empties; red in the last five.
class RoundTimer extends Control:
	var seconds := 30
	var share := 1.0

	func _init() -> void:
		custom_minimum_size = Vector2(58, 58)

	func _draw() -> void:
		var c := size / 2.0
		var urgent := seconds <= 5
		var ring := Color("ff8f8a") if urgent else Color("f1d493")
		draw_circle(c, 27.0, Color("071828"), true, -1.0, true)
		draw_arc(c, 26.0, 0.0, TAU, 48, Color(ring, 0.25), 2.0, true)
		draw_arc(c, 26.0, -PI / 2.0, -PI / 2.0 + TAU * clampf(share, 0.0, 1.0), 48, ring, 2.5, true)
		var font := get_theme_default_font()
		var t := str(seconds)
		var tw := font.get_string_size(t, HORIZONTAL_ALIGNMENT_LEFT, -1, 22).x
		draw_string(font, Vector2(c.x - tw / 2.0, c.y + 5.0), t, HORIZONTAL_ALIGNMENT_LEFT, -1, 22, Color("fff1c8") if not urgent else Color("ffd6d3"))
		var st := "saniye"
		var sw := font.get_string_size(st, HORIZONTAL_ALIGNMENT_LEFT, -1, 9).x
		draw_string(font, Vector2(c.x - sw / 2.0, c.y + 17.0), st, HORIZONTAL_ALIGNMENT_LEFT, -1, 9, Color("d8be86"))


## "◈" between two fading gold lines.
class Ornament extends Control:
	func _init() -> void:
		custom_minimum_size = Vector2(0, 14)

	func _draw() -> void:
		var c := Vector2(size.x / 2.0, size.y / 2.0)
		var gold := Color("d8be86")
		for side: float in [-1.0, 1.0]:
			for k in 14:
				var a := 1.0 - k / 14.0
				var x0 := c.x + side * (10.0 + k * 5.0)
				draw_line(Vector2(x0, c.y), Vector2(x0 + side * 5.0, c.y), Color(gold, a), 1.0)
		var d := PackedVector2Array([c + Vector2(0, -5), c + Vector2(5, 0), c + Vector2(0, 5), c + Vector2(-5, 0)])
		draw_colored_polygon(d, gold)
		var inner := PackedVector2Array([c + Vector2(0, -2), c + Vector2(2, 0), c + Vector2(0, 2), c + Vector2(-2, 0)])
		draw_colored_polygon(inner, Color("0b1622"))


## One hero standing on a gold ring. Picked: steps forward and glows. Others
## dim while you pick. Stars above the head; "GİDEN" under the outgoing hero.
class Pedestal extends Button:
	var hero_name := ""
	var stars := 0
	var selected := false
	var dimmed := false
	var tag := ""
	var sprite: Texture2D

	func _init() -> void:
		flat = true
		focus_mode = Control.FOCUS_NONE

	func _draw() -> void:
		var base := Vector2(size.x / 2.0, size.y - 14.0)
		var ring := Color("e9c46f")
		var a := 0.45 if dimmed else 1.0
		# The ring: a flat gold ellipse with a soft glow.
		var rx := minf(size.x * 0.46, 38.0)
		_ellipse(base, rx + 6.0, 11.0, Color(0.969, 0.835, 0.541, 0.12 * a))
		_ellipse_line(base, rx, 8.0, Color(ring, a), 2.0)
		if sprite:
			var scale_k := 1.11 if selected else 1.0
			var h := (size.y - 10.0) * scale_k
			var w := h * sprite.get_width() / float(sprite.get_height())
			var rect := Rect2(base.x - w / 2.0, base.y + 6.0 - h, w, h)
			if selected:
				draw_texture_rect(sprite, rect.grow(3.0), false, Color(1.0, 0.77, 0.41, 0.35))
			var tint := Color(0.68, 0.68, 0.72) if dimmed else Color.WHITE
			draw_texture_rect(sprite, rect, false, tint)
		if stars > 0:
			var font := get_theme_default_font()
			var t := "★".repeat(stars)
			var tw := font.get_string_size(t, HORIZONTAL_ALIGNMENT_LEFT, -1, 13).x
			draw_string(font, Vector2(size.x / 2.0 - tw / 2.0, 12.0), t, HORIZONTAL_ALIGNMENT_LEFT, -1, 13, Color("ffd469"))
		if tag != "":
			var font2 := get_theme_default_font()
			var tw2 := font2.get_string_size(tag, HORIZONTAL_ALIGNMENT_LEFT, -1, 9).x
			var box := Rect2(size.x / 2.0 - tw2 / 2.0 - 6.0, size.y - 12.0, tw2 + 12.0, 13.0)
			draw_rect(box, Color("81cfef"))
			draw_string(font2, Vector2(box.position.x + 6.0, box.end.y - 3.0), tag, HORIZONTAL_ALIGNMENT_LEFT, -1, 9, Color("081521"))

	func _ellipse(c: Vector2, rx: float, ry: float, color: Color) -> void:
		var pts := PackedVector2Array()
		for k in 32:
			var t := k * TAU / 32.0
			pts.append(c + Vector2(cos(t) * rx, sin(t) * ry))
		draw_colored_polygon(pts, color)

	func _ellipse_line(c: Vector2, rx: float, ry: float, color: Color, width: float) -> void:
		var pts := PackedVector2Array()
		for k in 33:
			var t := k * TAU / 32.0
			pts.append(c + Vector2(cos(t) * rx, sin(t) * ry))
		draw_polyline(pts, color, width, true)


## Stars drawn as shapes, so they show on phones whose fonts lack ★.
class Stars extends Control:
	var filled := 0
	var total := 2
	var px := 14.0

	func _init(filled_count: int, total_count: int, size_px: float) -> void:
		filled = filled_count
		total = total_count
		px = size_px
		custom_minimum_size = Vector2(px * total + 2.0 * (total - 1), px)
		mouse_filter = Control.MOUSE_FILTER_IGNORE

	func _draw() -> void:
		for i in total:
			var c := Vector2(px / 2.0 + i * (px + 2.0), px / 2.0)
			var points := PackedVector2Array()
			for k in 10:
				var r := px / 2.0 if k % 2 == 0 else px / 4.6
				var a := -PI / 2.0 + k * PI / 5.0
				points.append(c + Vector2(cos(a), sin(a)) * r)
			if i < filled:
				draw_colored_polygon(points, Color("d9a72c"))
			else:
				points.append(points[0])
				draw_polyline(points, Color("b8a985"), 1.2, true)
