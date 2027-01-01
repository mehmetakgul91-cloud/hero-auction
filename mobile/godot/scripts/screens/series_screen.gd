extends VBoxContainer
## Between the battles of a series: replace one hero with an offer, or give one
## hero a star. Same rules and words as the website's series choice
## (public/series-choice.js); the server owns the offers, the 30 second timer
## and the result, and picks a star for the strongest hero if time runs out.

const TeamBonds := preload("res://scripts/team_bonds.gd")
const SeriesRules := preload("res://scripts/series_rules.gd")
const POLL_SECONDS := 1.5

var main
var completed_round := 1
var data: Dictionary = {}
var received_at := 0
var mode := ""          # "", "replace" or "strengthen"
var offer_id := ""
var out_id := ""
var hero_id := ""
var busy := false
var finished := false
var last_view := ""
## Test runs (--autoplay) pick once per round; polls must not pick again.
var autoplay_round := -1

var score_label: Label
var length_label: Label
var time_label: Label
var result_label: Label
var title_label: Label
var tabs: HBoxContainer
var replace_tab: Button
var strengthen_tab: Button
var team_box: VBoxContainer
var drawer: VBoxContainer
var bonds_box: HFlowContainer
var confirm_button: Button
var status_label: Label
var poll_timer: Timer


func setup(main_node, params: Dictionary) -> void:
	main = main_node
	completed_round = int(params.get("round", 1))
	add_theme_constant_override("separation", 10)

	# Series score, timer and the battle that just ended.
	var head := Art.panel()
	var hv := VBoxContainer.new()
	hv.add_theme_constant_override("separation", 4)
	head.add_child(hv)
	var top := HBoxContainer.new()
	score_label = Art.label("Sen 0 – 0 Rakip", 24, Art.INK, true)
	score_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	top.add_child(score_label)
	time_label = Art.label("", 24, Art.GOLD_INK, true)
	time_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	top.add_child(time_label)
	hv.add_child(top)
	length_label = Art.label("", 13, Art.MUTED)
	hv.add_child(length_label)
	result_label = Art.label("", 15, Art.INK, true)
	hv.add_child(result_label)
	add_child(head)

	title_label = Art.label("Savaş sonucu işleniyor…", 20, Art.INK, true)
	title_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	add_child(title_label)

	tabs = HBoxContainer.new()
	tabs.add_theme_constant_override("separation", 8)
	replace_tab = _tab("Değiştir", "Yeni bir kahraman al", "replace")
	strengthen_tab = _tab("Güçlendir", "Bir kahramana yıldız ver", "strengthen")
	tabs.visible = false
	add_child(tabs)

	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	var body := VBoxContainer.new()
	body.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	body.add_theme_constant_override("separation", 10)
	scroll.add_child(body)
	add_child(scroll)
	drawer = VBoxContainer.new()
	drawer.add_theme_constant_override("separation", 8)
	body.add_child(drawer)
	team_box = VBoxContainer.new()
	team_box.add_theme_constant_override("separation", 6)
	body.add_child(team_box)
	bonds_box = HFlowContainer.new()
	bonds_box.add_theme_constant_override("h_separation", 6)
	bonds_box.add_theme_constant_override("v_separation", 6)
	body.add_child(bonds_box)
	var rule := Art.label("Süre biterse yıldız alabilecek en güçlü kahramana otomatik yıldız verilir.", 12, Art.MUTED)
	rule.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	body.add_child(rule)

	confirm_button = Art.button("", true, 20)
	confirm_button.visible = false
	confirm_button.pressed.connect(_submit)
	add_child(confirm_button)
	status_label = Art.label("", 14, Art.MUTED)
	status_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	status_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	add_child(status_label)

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


func _tab(text: String, hint: String, id: String) -> Button:
	var b := Button.new()
	b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b.custom_minimum_size = Vector2(0, 64)
	var v := VBoxContainer.new()
	v.set_anchors_preset(Control.PRESET_FULL_RECT)
	v.alignment = BoxContainer.ALIGNMENT_CENTER
	v.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var t := Art.label(text, 18, Art.INK, true)
	t.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	t.mouse_filter = Control.MOUSE_FILTER_IGNORE
	v.add_child(t)
	var h := Art.label(hint, 12, Art.MUTED)
	h.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	h.mouse_filter = Control.MOUSE_FILTER_IGNORE
	v.add_child(h)
	b.add_child(v)
	b.pressed.connect(func(): _pick_mode(id))
	tabs.add_child(b)
	return b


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

	var names: Array = data.get("names", [])
	var wins: Array = s.get("wins", [0, 0])
	var own_name := str(names[seat]) if names.size() > seat else "Sen"
	var rival_name := str(names[1 - seat]) if names.size() > 1 - seat else "Rakip"
	score_label.text = "%s %d – %d %s" % [own_name, int(wins[seat]), int(wins[1 - seat]), rival_name]
	var length := SeriesRules.normalize(s.get("length"), 1)
	length_label.text = "%d turluk seri · %d galibiyet alan kazanır" % [length, int(s.get("needed", SeriesRules.wins_needed(length)))]
	result_label.text = _last_battle_text(s, seat)
	title_label.text = "%d. TURA HAZIRLIK" % (completed_round + 1)

	var choosing := str(s.get("phase", "")) == "choice"
	tabs.visible = choosing
	confirm_button.visible = choosing and chosen == null
	_paint_tab(replace_tab, mode == "replace", chosen != null or busy)
	_paint_tab(strengthen_tab, mode == "strengthen", chosen != null or busy)
	for c in drawer.get_children():
		c.queue_free()
	var offers: Array = s.get("offers", [])
	var offer := _find(offers, offer_id)
	_render_team(team, offer, chosen)
	_render_bonds(team)
	if not choosing:
		title_label.text = "Savaş sonucu işleniyor…"
		return
	if chosen is Dictionary:
		_render_saved(team, chosen, s)
		return
	status_label.text = "" if status_label.text.begins_with("Rakibin") or status_label.text.begins_with("Sonraki") else status_label.text
	match mode:
		"strengthen":
			_render_strengthen(team)
		"replace":
			_render_replace(team, offers, offer)
		_:
			confirm_button.text = "Bir seçim yap"
			confirm_button.disabled = true
			drawer.add_child(_heading("Bu tur ne yapacaksın?"))
			var hint := Art.label("Değiştir ile adaylardan birini takıma al, Güçlendir ile bir kahramana yıldız ver.", 14, Art.MUTED)
			hint.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			drawer.add_child(hint)


func _last_battle_text(s: Dictionary, seat: int) -> String:
	for entry in s.get("history", []):
		if entry is Dictionary and int(entry.get("round", 0)) == completed_round:
			var w = entry.get("winner")
			if w == null:
				return "%d. savaş berabere bitti." % completed_round
			return "%d. savaşı kazandın." % completed_round if int(w) == seat else "%d. savaşı rakibin kazandı." % completed_round
	return ""


func _render_timer() -> void:
	if time_label == null:
		return
	var s: Dictionary = data.get("series", {})
	if s.is_empty() or str(s.get("phase", "")) != "choice" or s.get("chosen") != null or s.get("deadline") == null:
		time_label.text = ""
		return
	var now := float(data.get("serverNow", 0)) + float(Time.get_ticks_msec() - received_at)
	var deadline := float(s.deadline)
	var start := float(s.choiceStartsAt) if s.get("choiceStartsAt") != null else deadline - SeriesRules.CHOICE_MS
	var total := maxf(1.0, deadline - start)
	var seconds := int(ceilf(clampf(deadline - now, 0.0, total) / 1000.0))
	time_label.text = "%d sn" % seconds
	var urgent := seconds > 0 and seconds <= 5
	time_label.add_theme_color_override("font_color", Art.RED if urgent else Art.GOLD_INK)


func _paint_tab(b: Button, on: bool, locked: bool) -> void:
	var sb := Art.panel_style(Art.SELECTED_BG if on else Art.SURFACE, 14, Art.GOLD_INK if on else Art.BORDER)
	sb.set_border_width_all(3 if on else 1)
	sb.shadow_size = 0
	for state in ["normal", "hover", "pressed", "focus", "disabled"]:
		b.add_theme_stylebox_override(state, sb)
	b.disabled = locked


func _render_team(team: Array, offer: Dictionary, chosen) -> void:
	for c in team_box.get_children():
		c.queue_free()
	team_box.add_child(_heading("Takımın"))
	var picking := chosen == null and (mode == "strengthen" or not offer.is_empty())
	for hero in team:
		var id := str(hero.get("id", ""))
		var stars := SeriesRules.clamp_stars(hero.get("stars", 0))
		if chosen is Dictionary and str(chosen.get("type", "")) == "strengthen" and str(chosen.get("heroId", "")) == id:
			stars = mini(stars + 1, SeriesRules.MAX_STARS)
		var full := mode == "strengthen" and stars >= SeriesRules.MAX_STARS
		var selected := picking and (hero_id if mode == "strengthen" else out_id) == id
		var detail := Art.role_name(str(hero.get("role", "")))
		if not offer.is_empty():
			detail = TeamBonds.swap_text(TeamBonds.swap_changes(team, str(offer.get("name", "")), str(hero.get("name", ""))))
		elif full:
			detail += " · En üst"
		var row := _hero_row(hero, stars, detail, selected)
		row.disabled = not picking or busy or full
		if picking and not full:
			row.pressed.connect(_pick_hero.bind(id))
		team_box.add_child(row)


func _render_replace(team: Array, offers: Array, offer: Dictionary) -> void:
	var out := _find(team, out_id)
	confirm_button.text = "Değişimi onayla"
	confirm_button.disabled = busy or offer.is_empty() or out.is_empty()
	if offer.is_empty():
		drawer.add_child(_heading("Takıma kimi alacaksın?"))
		if offers.is_empty():
			drawer.add_child(Art.label("Aday yok. Güçlendir'i seç.", 14, Art.MUTED))
			return
		for hero in offers:
			var row := _hero_row(hero, SeriesRules.clamp_stars(hero.get("stars", 0)),
				"%s · %s" % [Art.role_name(str(hero.get("role", ""))), TeamBonds.offer_text(team, str(hero.get("name", "")))], false)
			row.disabled = busy
			row.pressed.connect(_pick_offer.bind(str(hero.get("id", ""))))
			drawer.add_child(row)
		drawer.add_child(Art.label("Bir aday seç.", 13, Art.MUTED))
		return
	var compare := HBoxContainer.new()
	compare.alignment = BoxContainer.ALIGNMENT_CENTER
	compare.add_theme_constant_override("separation", 12)
	compare.add_child(_mini_card("Giden", out))
	compare.add_child(Art.label("→", 30, Art.GOLD_INK, true))
	compare.add_child(_mini_card("Takıma girecek", offer))
	drawer.add_child(compare)
	var line := "%s çıkar, %s girer." % [out.get("name", ""), offer.get("name", "")] if not out.is_empty() \
		else "%s kimin yerine geçsin? Aşağıdan seç." % offer.get("name", "")
	var l := Art.label(line, 15, Art.INK, true)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	drawer.add_child(l)
	if not out.is_empty():
		var change := Art.label(TeamBonds.swap_text(TeamBonds.swap_changes(team, str(offer.get("name", "")), str(out.get("name", "")))), 13, Art.MUTED)
		change.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		change.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		drawer.add_child(change)
	var back := Art.button("Başkasını seç", false, 15)
	back.disabled = busy
	back.pressed.connect(func():
		offer_id = ""
		out_id = ""
		_render())
	drawer.add_child(back)


func _render_strengthen(team: Array) -> void:
	var hero := _find(team, hero_id)
	confirm_button.text = "Yıldızı ver"
	confirm_button.disabled = busy or hero.is_empty()
	if hero.is_empty():
		drawer.add_child(_heading("Yıldızı kime vereceksin?"))
		drawer.add_child(Art.label("Aşağıdan bir kahraman seç. En fazla %d yıldız." % SeriesRules.MAX_STARS, 14, Art.MUTED))
		return
	var stars := SeriesRules.clamp_stars(hero.get("stars", 0))
	var card := HBoxContainer.new()
	card.add_theme_constant_override("separation", 10)
	card.add_child(Art.portrait(str(hero.get("name", "")), 64, str(hero.get("rarity", ""))))
	var cv := VBoxContainer.new()
	cv.add_child(Art.label(str(hero.get("name", "")), 18, Art.INK, true))
	cv.add_child(Stars.new(stars + 1, SeriesRules.MAX_STARS, 18))
	cv.add_child(Art.label("%s · 1 yıldız: temel değerler +%%%d" % [Art.role_name(str(hero.get("role", ""))), int(roundf(SeriesRules.STAR_BONUS * 100))], 13, Art.MUTED))
	card.add_child(cv)
	drawer.add_child(card)
	var cmp := SeriesRules.star_comparison(hero.get("power"), stars)
	if cmp.is_empty():
		return
	var grid := GridContainer.new()
	grid.columns = 4
	grid.add_theme_constant_override("h_separation", 14)
	for i in 3:
		grid.add_child(Art.label(["Can", "Saldırı", "Savunma"][i], 14, Art.MUTED))
		grid.add_child(Art.label(str(cmp.before[i]), 14, Art.MUTED))
		grid.add_child(Art.label("→", 14, Art.MUTED))
		grid.add_child(Art.label(str(cmp.after[i]), 15, Art.GREEN, true))
	drawer.add_child(grid)


func _render_saved(team: Array, chosen: Dictionary, s: Dictionary) -> void:
	var star := str(chosen.get("type", "")) == "strengthen"
	var hero := _find(team, str(chosen.get("heroId", ""))) if star else _find(s.get("offers", []), str(chosen.get("offerId", "")))
	drawer.add_child(_heading(str(hero.get("name", "Seçimin kaydedildi"))))
	drawer.add_child(Art.label("1 yıldız kazandı" if star else "Takıma katılıyor", 15, Art.GREEN, true))
	status_label.text = "Sonraki savaş hazırlanıyor…" if bool(s.get("opponentChosen", false)) else "Rakibin seçimi bekleniyor…"


func _render_bonds(team: Array) -> void:
	for c in bonds_box.get_children():
		c.queue_free()
	var c := TeamBonds.counts(team)
	if c.is_empty():
		return
	bonds_box.add_child(Art.label("Bağların:", 13, Art.MUTED, true))
	for id in TeamBonds.ORDER:
		var n := int(c.get(id, 0))
		if n == 0:
			continue
		var b: Dictionary = TeamBonds.BONDS[id]
		var working := TeamBonds.tier(id, n) > 0
		var chip := PanelContainer.new()
		var sb := StyleBoxFlat.new()
		sb.set_corner_radius_all(10)
		sb.bg_color = (b.color as Color).lerp(Art.PANEL, 0.8 if working else 0.93)
		sb.border_color = b.color if working else Art.BORDER
		sb.set_border_width_all(1)
		sb.content_margin_left = 8
		sb.content_margin_right = 8
		sb.content_margin_top = 3
		sb.content_margin_bottom = 3
		chip.add_theme_stylebox_override("panel", sb)
		chip.add_child(Art.label("%s %s" % [b.name, TeamBonds.count_label(id, n)], 12, Art.INK, true))
		bonds_box.add_child(chip)


func _heading(text: String) -> Label:
	var l := Art.label(text, 17, Art.INK, true)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	return l


## One hero as a tappable row: portrait, name, stars, rarity, bond and a
## detail line (role, or what a swap would do to the bonds).
func _hero_row(hero: Dictionary, stars: int, detail: String, selected: bool) -> Button:
	var b := Button.new()
	b.custom_minimum_size = Vector2(0, 78)
	var sb := Art.panel_style(Art.SELECTED_BG if selected else Art.SURFACE, 14, Art.GOLD_INK if selected else Art.BORDER)
	sb.set_border_width_all(3 if selected else 1)
	sb.shadow_size = 0
	for state in ["normal", "hover", "pressed", "focus", "disabled"]:
		b.add_theme_stylebox_override(state, sb)
	var h := HBoxContainer.new()
	h.set_anchors_preset(Control.PRESET_FULL_RECT)
	h.offset_left = 8
	h.offset_right = -8
	h.add_theme_constant_override("separation", 10)
	h.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var hero_name := str(hero.get("name", ""))
	var rarity := str(hero.get("rarity", ""))
	var pic := Art.portrait(hero_name, 58, rarity)
	pic.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	pic.mouse_filter = Control.MOUSE_FILTER_IGNORE
	h.add_child(pic)
	var v := VBoxContainer.new()
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	v.alignment = BoxContainer.ALIGNMENT_CENTER
	v.add_theme_constant_override("separation", 2)
	v.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var top := HBoxContainer.new()
	top.add_theme_constant_override("separation", 8)
	top.mouse_filter = Control.MOUSE_FILTER_IGNORE
	top.add_child(Art.label(hero_name, 16, Art.INK, true))
	if stars > 0:
		var st := Stars.new(stars, SeriesRules.MAX_STARS, 14)
		st.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		top.add_child(st)
	v.add_child(top)
	var bond := TeamBonds.bond_of(hero_name)
	var meta := "%s · %s" % [Art.RARITY_NAMES.get(rarity, rarity), TeamBonds.BONDS[bond].name if bond != "" else "Bağı yok"]
	v.add_child(Art.label(meta, 12, Art.MUTED))
	# One line: the full swap effect for the picked hero is shown above the team.
	var d := Art.label(detail, 12, Art.INK)
	d.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	d.custom_minimum_size = Vector2(10, 0)
	v.add_child(d)
	for child in v.get_children() + top.get_children():
		if child is Control:
			child.mouse_filter = Control.MOUSE_FILTER_IGNORE
	h.add_child(v)
	b.add_child(h)
	return b


func _mini_card(caption: String, hero: Dictionary) -> VBoxContainer:
	var v := VBoxContainer.new()
	v.alignment = BoxContainer.ALIGNMENT_CENTER
	v.add_child(Art.label(caption, 12, Art.MUTED, true))
	if hero.is_empty():
		var empty := Art.soft_box(Art.PANEL_LIGHT, Art.BORDER)
		empty.custom_minimum_size = Vector2(72, 72)
		empty.add_child(Art.label("?", 28, Art.MUTED, true))
		v.add_child(empty)
		v.add_child(Art.label("Aşağıdan seç", 13, Art.MUTED))
		return v
	v.add_child(Art.portrait(str(hero.get("name", "")), 72, str(hero.get("rarity", ""))))
	v.add_child(Art.label(str(hero.get("name", "")), 14, Art.INK, true))
	return v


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
