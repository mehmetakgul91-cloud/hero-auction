extends VBoxContainer
## Live arena. The server fights the battle in real time; this screen animates
## each event, shows health and lets the player fire commander abilities.

const MatchStart := preload("res://scripts/match_start.gd")
const SeriesRules := preload("res://scripts/series_rules.gd")

const HeroToken := preload("res://scripts/hero_token.gd")

const NORMAL_COSTS := {"attack": 40, "defense": 40, "magic": 60, "support": 40}
const ULTIMATE_COSTS := {"attack": 75, "defense": 85, "magic": 100, "support": 90}
const DAMAGE_TYPES := ["special", "splash", "commander", "basic"]
const STATUS_NAMES := {
	"weaken": "Zayıflatma", "armor-break": "Zırh kırma", "haste": "Hız", "stun-skip": "Sersemledi",
	"shield": "Kalkan", "tank-front-shield": "Kalkan", "heal": "İyileşme", "passive-heal": "İyileşme",
}

var main
var version := 0
var first_snapshot := true
var polling := false
var tokens: Dictionary = {}   # hero id -> HeroToken
var queue: Array = []
var playing := false
var latest: Dictionary = {}
var finished := false
var completing := false
var casting := false
var commander_id := ""
var shot_taken := false

var stage: Panel
var round_label: Label
var time_label: Label
var alive_labels: Array[Label] = []
var my_cmd_label: Label
var rival_cmd_label: Label
var rival_pic: TextureRect
var energy_label: Label
var log_label: Label
var started_at := 0.0
var rival_commander := ""
var hp_labels: Array[Label] = []
var hp_bars: Array[ProgressBar] = []
var banner: Label
var energy_bar: ProgressBar
var ultimate_bar: ProgressBar
var normal_button: Button
var ultimate_button: Button
var commander_pic: TextureRect
var poll_timer: Timer
var background: TextureRect
var result_layer: Control
## True while Tekrar oyna is starting the next match; Back waits for it.
var replaying := false


func setup(main_node, _params: Dictionary) -> void:
	main = main_node
	add_theme_constant_override("separation", 8)

	var top := Art.panel()
	var score := HBoxContainer.new()
	score.add_theme_constant_override("separation", 8)
	top.add_child(score)
	for side in 2:
		var box := VBoxContainer.new()
		box.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		box.add_theme_constant_override("separation", 1)
		var color: Color = Art.BLUE if side == 0 else Art.RED
		var l := Art.label("● MAVİ TAKIM" if side == 0 else "● KIRMIZI TAKIM", 12, color, true)
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		box.add_child(l)
		var alive := Art.label("5 / 5", 22, Art.INK, true)
		alive.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		box.add_child(alive)
		alive_labels.append(alive)
		var hp := Art.label("", 12, Art.MUTED, true)
		hp.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		box.add_child(hp)
		var bar := Art.hp_bar(color)
		bar.custom_minimum_size = Vector2(0, 8)
		box.add_child(bar)
		hp_bars.append(bar)
		hp_labels.append(hp)
		score.add_child(box)
		if side == 0:
			var mid := VBoxContainer.new()
			mid.alignment = BoxContainer.ALIGNMENT_CENTER
			var tb := Art.soft_box(Art.PANEL_LIGHT, Art.BORDER)
			var tv := VBoxContainer.new()
			tv.add_theme_constant_override("separation", 0)
			var tl := Art.label("SÜRE", 10, Art.MUTED, true)
			tl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
			tv.add_child(tl)
			time_label = Art.label("00:00", 18, Art.INK, true)
			time_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
			tv.add_child(time_label)
			tb.add_child(tv)
			mid.add_child(tb)
			round_label = Art.label("TUR 1", 13, Art.INK, true)
			round_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
			mid.add_child(round_label)
			score.add_child(mid)
	add_child(top)

	stage = Panel.new()
	var stage_sb := Art.panel_style(Color("1b2433"), 18, Art.BORDER)
	stage.add_theme_stylebox_override("panel", stage_sb)
	stage.size_flags_vertical = Control.SIZE_EXPAND_FILL
	stage.clip_contents = true
	background = TextureRect.new()
	background.set_anchors_preset(Control.PRESET_FULL_RECT)
	background.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	background.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	background.modulate = Color(0.85, 0.85, 0.88)
	stage.add_child(background)
	var lane_line := ColorRect.new()
	lane_line.color = Color(1, 1, 1, 0.08)
	lane_line.set_anchors_preset(Control.PRESET_HCENTER_WIDE)
	lane_line.custom_minimum_size = Vector2(0, 2)
	stage.add_child(lane_line)
	banner = Art.label("", 30, Color("fbf6ea"), true)
	banner.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	banner.set_anchors_preset(Control.PRESET_CENTER)
	banner.modulate.a = 0
	banner.add_theme_constant_override("outline_size", 8)
	banner.add_theme_color_override("font_outline_color", Color(0, 0, 0, 0.8))
	stage.add_child(banner)
	stage.resized.connect(_layout)
	add_child(stage)

	var cmd := Art.panel()
	var cv := VBoxContainer.new()
	cv.add_theme_constant_override("separation", 6)
	cmd.add_child(cv)
	var vs := PanelContainer.new()
	var vsb := Art.panel_style(Art.SURFACE, 10, Art.BORDER)
	vsb.shadow_size = 0
	vs.add_theme_stylebox_override("panel", vsb)
	var vrow := HBoxContainer.new()
	vrow.add_theme_constant_override("separation", 6)
	commander_pic = TextureRect.new()
	commander_pic.custom_minimum_size = Vector2(28, 28)
	commander_pic.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	commander_pic.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	vrow.add_child(commander_pic)
	my_cmd_label = Art.label("Komutan", 13, Art.INK, true)
	my_cmd_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	vrow.add_child(my_cmd_label)
	vrow.add_child(Art.label("VS", 13, Art.MUTED, true))
	rival_cmd_label = Art.label("Rakip", 13, Art.INK, true)
	rival_cmd_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	rival_cmd_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	vrow.add_child(rival_cmd_label)
	rival_pic = TextureRect.new()
	rival_pic.custom_minimum_size = Vector2(28, 28)
	rival_pic.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	rival_pic.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	vrow.add_child(rival_pic)
	vs.add_child(vrow)
	cv.add_child(vs)
	energy_label = Art.label("Normal: 0 / 100   ·   Nihai: 0 / 100", 13, Art.INK, true)
	cv.add_child(energy_label)
	energy_bar = Art.hp_bar(Color("2f8fd6"))
	energy_bar.custom_minimum_size = Vector2(0, 6)
	cv.add_child(energy_bar)
	ultimate_bar = Art.hp_bar(Color("c66bd9"))
	ultimate_bar.custom_minimum_size = Vector2(0, 6)
	cv.add_child(ultimate_bar)
	var brow := HBoxContainer.new()
	brow.add_theme_constant_override("separation", 8)
	normal_button = Art.button("Normal", false, 16)
	normal_button.custom_minimum_size = Vector2(0, 50)
	normal_button.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	normal_button.disabled = true
	normal_button.pressed.connect(_cast.bind("normal"))
	brow.add_child(normal_button)
	ultimate_button = Art.button("Nihai", false, 16)
	ultimate_button.custom_minimum_size = Vector2(0, 50)
	ultimate_button.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	ultimate_button.disabled = true
	ultimate_button.pressed.connect(_cast.bind("ultimate"))
	brow.add_child(ultimate_button)
	cv.add_child(brow)
	log_label = Art.label("Savaş başlıyor…", 12, Art.MUTED)
	log_label.clip_text = true
	cv.add_child(log_label)
	add_child(cmd)

	poll_timer = Timer.new()
	poll_timer.wait_time = 0.3
	poll_timer.timeout.connect(_poll)
	add_child(poll_timer)
	poll_timer.start()
	_load_background()
	_poll()


func _load_background() -> void:
	var theme_name := str(Session.last_room.get("arenaPresentation", {}).get("theme", "fjord"))
	if not theme_name in ["fjord", "ruins", "savanna"]:
		theme_name = "fjord"
	var tex: Texture2D = await Art.texture("/images/arena-themes/%s-premium.webp" % theme_name)
	if tex and is_instance_valid(background):
		background.texture = tex


func _poll() -> void:
	if finished or polling or casting:
		return
	polling = true
	var res: Dictionary = await Api.get_json("/api/experimental/commander-live", {
		"code": Session.room_code, "token": Session.room_token, "sinceVersion": version})
	if not is_instance_valid(self):
		return
	polling = false
	if finished:
		return
	if not res.ok:
		if res.status == 409:
			return  # arena not ready yet
		main.toast(res.error)
		return
	_apply(res.data)


func _apply(snap: Dictionary) -> void:
	var incoming := int(snap.get("version", version))
	if finished or incoming < version:
		return
	latest = snap
	if commander_id == "" and snap.has("commanderId"):
		commander_id = str(snap.commanderId)
		commander_pic.texture = Art.commander_texture(commander_id)
		my_cmd_label.text = str(Art.commander_info(commander_id).name).split(" ")[0]
	var cmds = snap.get("commanderIds")
	if rival_commander == "" and cmds is Array and cmds.size() == 2:
		rival_commander = str(cmds[1])
		rival_pic.texture = Art.commander_texture(rival_commander)
		rival_cmd_label.text = str(Art.commander_info(rival_commander).name).split(" ")[0]
	if tokens.is_empty():
		_build_tokens(snap.get("teams", []))
	# A cast and a poll can cover the same versions. A single version may
	# contain several impacts, so compare with the previous snapshot only.
	var events: Array = []
	for event in snap.get("events", []):
		if int(event.get("version", incoming)) > version:
			events.append(event)
	version = incoming
	if first_snapshot:
		first_snapshot = false
		if events.size() > 12:
			# Reopened mid-battle: jump straight to the current state.
			events = []
			_sync_from(snap)
			main.snapshot("05-arena")
	queue.append_array(events)
	finished = bool(snap.get("finished", false))
	if finished:
		poll_timer.stop()
		# The server's choice clock is already running. Never spend it replaying
		# a backlog on a slow device. _play_queue syncs authoritative HP at exit.
		if queue.size() > 3:
			queue.clear()
	_update_abilities(snap)
	if not playing:
		_play_queue()


func _build_tokens(teams: Array) -> void:
	for side in teams.size():
		for hero in teams[side]:
			var token: Control = HeroToken.new()
			token.setup(hero, side)
			stage.add_child(token)
			tokens[str(hero.id)] = token
	_layout()
	_update_totals()


func _layout() -> void:
	if tokens.is_empty():
		return
	var w := stage.size.x
	var h := stage.size.y
	var groups := {}
	for id in tokens:
		var t = tokens[id]
		var key := "%d-%s" % [t.side, t.lane]
		if not groups.has(key):
			groups[key] = []
		groups[key].append(t)
	for key in groups:
		var list: Array = groups[key]
		list.sort_custom(func(a, b): return a.position_index < b.position_index)
		var parts: PackedStringArray = key.split("-")
		var side := int(parts[0])
		var front: bool = parts[1] == "front"
		var y_frac: float
		if side == 1:
			y_frac = 0.33 if front else 0.12
		else:
			y_frac = 0.67 if front else 0.88
		var n := list.size()
		for i in n:
			var t = list[i]
			var x := w * (i + 1) / float(n + 1)
			t.home = Vector2(x, h * y_frac) - t.size / 2.0
			t.position = t.home
	banner.size = Vector2(w, 60)
	banner.position = Vector2(0, h / 2.0 - 30)


func _process(_delta: float) -> void:
	if started_at > 0.0 and not finished and time_label:
		var t := int(Time.get_unix_time_from_system() - started_at)
		time_label.text = "%02d:%02d" % [t / 60, t % 60]


func _sync_from(snap: Dictionary) -> void:
	if started_at == 0.0:
		started_at = Time.get_unix_time_from_system()
	for team in snap.get("teams", []):
		for hero in team:
			var t = tokens.get(str(hero.id))
			if t:
				t.set_health(float(hero.get("hp", 0)), float(hero.get("shield", 0)))
	round_label.text = "TUR %d" % int(snap.get("round", 1))
	_update_totals()


func _update_totals() -> void:
	var hp := [0.0, 0.0]
	var max_hp := [0.0, 0.0]
	for id in tokens:
		var t = tokens[id]
		hp[t.side] += t.hp
		max_hp[t.side] += t.max_hp
	for side in 2:
		hp_bars[side].max_value = max(1.0, max_hp[side])
		hp_bars[side].value = hp[side]
		hp_labels[side].text = "%d / %d CAN" % [int(hp[side]), int(max_hp[side])]
	var alive := [0, 0]
	var total := [0, 0]
	for id in tokens:
		var t = tokens[id]
		total[t.side] += 1
		if t.hp > 0:
			alive[t.side] += 1
	for side in 2:
		alive_labels[side].text = "%d / %d" % [alive[side], total[side]]


func _update_abilities(snap: Dictionary) -> void:
	var abilities: Array = snap.get("abilities", [])
	if abilities.is_empty() or not abilities[0] is Dictionary:
		return
	var mine: Dictionary = abilities[0]
	energy_bar.max_value = 100
	energy_bar.value = float(mine.get("energy", 0) if mine.get("energy") != null else 0)
	ultimate_bar.max_value = 100
	ultimate_bar.value = float(mine.get("ultimateEnergy", 0) if mine.get("ultimateEnergy") != null else 0)
	var normal_cost: int = NORMAL_COSTS.get(commander_id, 40)
	var ult_cost: int = ULTIMATE_COSTS.get(commander_id, 85)
	energy_label.text = "Normal: %d / 100   ·   Nihai: %d / 100" % [int(energy_bar.value), int(ultimate_bar.value)]
	normal_button.text = "Normal · %d" % normal_cost
	ultimate_button.text = "Nihai · %d" % ult_cost
	var done := bool(snap.get("finished", false))
	normal_button.disabled = casting or done or not bool(mine.get("canUseNormal", false))
	ultimate_button.disabled = casting or done or not bool(mine.get("canUseUltimate", false))
	if main.autoplay and not normal_button.disabled:
		_cast("normal")


func _cast(ability: String) -> void:
	if casting or finished:
		return
	casting = true
	normal_button.disabled = true
	ultimate_button.disabled = true
	var res: Dictionary = await Api.post("/api/experimental/commander-live", {
		"code": Session.room_code, "token": Session.room_token, "ability": ability,
		"requestId": "app-" + Api.uuid(), "sinceVersion": version})
	if not is_instance_valid(self) or finished:
		return
	casting = false
	if res.ok:
		_show_banner("Komutan becerisi!" if ability == "normal" else "NİHAİ!", Art.GOLD)
		_apply(res.data)
	else:
		main.toast(res.error)


# ---------- Event playback ----------

func _play_queue() -> void:
	playing = true
	while not queue.is_empty():
		var e: Dictionary = queue.pop_front()
		var wait := _play_event(e)
		if wait > 0.0:
			await get_tree().create_timer(wait).timeout
		if not is_instance_valid(self):
			return
	playing = false
	if not latest.is_empty():
		_sync_from(latest)
	if finished:
		_finish()


func _play_event(e: Dictionary) -> float:
	var action := str(e.get("action", ""))
	if action == "round-start":
		round_label.text = "TUR %d" % int(e.get("round", 1))
		_show_banner("TUR %d" % int(e.get("round", 1)), Color("fbf6ea"))
		if int(e.get("round", 1)) == 2 and not shot_taken:
			shot_taken = true
			main.snapshot("05-arena")
		return 0.35
	var fast := queue.size() > 20
	var actor = tokens.get(str(e.get("actor", "")))
	if e.has("impacts"):
		_show_banner("Komutan büyüsü", Art.GOLD if int(e.get("side", 0)) == 0 else Art.RED)
		for impact in e.get("impacts", []):
			_apply_impact(str(impact.get("target", "")), str(impact.get("kind", "")), float(impact.get("value", 0)), e)
		_update_totals()
		return 0.15 if fast else 0.55
	var target = tokens.get(str(e.get("target", "")))
	var value := float(e.get("value", 0))
	var is_damage := e.has("rawDamage") or str(e.get("damageType", "")) in DAMAGE_TYPES
	if actor and target and actor != target and is_damage:
		actor.lunge_toward(target.position, 0.12 if fast else 0.22)
	if action.begins_with("commander"):
		var side := int(e.get("side", 0))
		_show_banner("Komutan saldırısı", Art.BLUE if side == 0 else Art.RED)
	elif bool(e.get("heroSpecial", false)) and is_damage and actor:
		actor.show_skill(_pretty(action))
	if is_damage and target and actor and log_label:
		log_label.text = "%s → %s · %d hasar" % [actor.hero_name, target.hero_name, int(value)]
	if is_damage and target:
		target.take_damage(value, float(e.get("absorbed", 0)), bool(e.get("critical", false)))
	elif action in ["heal", "passive-heal"]:
		var healed = target if target else actor
		if healed:
			healed.heal(value)
	elif action in ["shield", "tank-front-shield"] and target:
		target.add_shield(value)
	elif STATUS_NAMES.has(action) and target:
		target.float_text(STATUS_NAMES[action], Color("c8b6ff"))
	_update_totals()
	if fast:
		return 0.08
	return 0.42 if is_damage else 0.22


func _apply_impact(target_id: String, kind: String, value: float, e: Dictionary) -> void:
	var t = tokens.get(target_id)
	if not t:
		return
	match kind:
		"damage":
			t.take_damage(value, 0.0, false)
		"heal":
			t.heal(value)
		"shield":
			t.add_shield(value)
		"stun":
			t.float_text("Sersemledi", Color("c8b6ff"))
		_:
			t.float_text(_pretty(kind), Color("c8b6ff"))


func _pretty(action: String) -> String:
	var text := action.replace("-", " ")
	return text.substr(0, 1).to_upper() + text.substr(1)


func _show_banner(text: String, color: Color) -> void:
	banner.text = text
	banner.add_theme_color_override("font_color", color)
	var tw := create_tween()
	banner.modulate.a = 0
	banner.scale = Vector2(0.9, 0.9)
	banner.pivot_offset = banner.size / 2.0
	tw.tween_property(banner, "modulate:a", 1.0, 0.12)
	tw.parallel().tween_property(banner, "scale", Vector2.ONE, 0.18).set_trans(Tween.TRANS_BACK)
	tw.tween_interval(0.5)
	tw.tween_property(banner, "modulate:a", 0.0, 0.3)


# ---------- Result ----------

func _finish() -> void:
	if completing:
		return
	completing = true
	normal_button.disabled = true
	ultimate_button.disabled = true
	var winner = latest.get("winner")
	var won: bool = winner != null and int(winner) == 0
	var res: Dictionary = await Api.post("/api/battle-auction-complete", Session.room_body())
	if not is_instance_valid(self):
		return
	var rewards: Dictionary = {}
	var draw: bool = winner == null
	var series: Dictionary = {}
	if res.ok:
		var receipt = res.data.get("botSettlement")
		if receipt is Dictionary:
			rewards = receipt.get("rewards", {})
			won = str(receipt.get("outcome", "")) == "win" or won
		var sm = res.data.get("seriesMatch")
		if sm is Dictionary and SeriesRules.normalize(sm.get("length"), 1) > 1:
			if str(sm.get("phase", "")) != "done":
				# round may already refer to the NEXT battle if the choice expired.
				var completed := int(sm.get("battles", sm.get("round", 1)))
				var next := int(sm.get("round", 1))
				if sm.get("phase") == "battle" and completed > 0 and next > completed:
					main.go("prepare", {"title": "%d. savaş" % next})
				else:
					main.go("series", {"round": completed})
				return
			var seat := int(res.data.get("seat", 0))
			series = await _series_summary(sm, seat)
			if not is_instance_valid(self):
				return
			var series_winner = sm.get("winner")
			draw = series_winner == null
			won = not draw and int(series_winner) == seat
			var prize = res.data.get("seriesReward")
			if prize is Dictionary:
				rewards = prize
	_show_result(won, draw, rewards, series)


## The finished series for the result page: score, length and the team as
## it ended, after replacements and stars.
func _series_summary(sm: Dictionary, seat: int) -> Dictionary:
	var wins: Array = sm.get("wins", [0, 0])
	var out := {"length": SeriesRules.normalize(sm.get("length"), 1),
		"mine": int(wins[seat]) if wins.size() > seat else 0,
		"theirs": int(wins[1 - seat]) if wins.size() > 1 - seat else 0, "team": []}
	var res: Dictionary = await Api.get_json("/api/series-choice", {"code": Session.room_code, "token": Session.room_token})
	if res.ok:
		var teams: Array = res.data.get("teams", [])
		if teams.size() > seat and teams[seat] is Array:
			out.team = teams[seat]
	return out


## Back button: once the result is showing the match is over, so it goes
## straight to Oyna like "Yeni maç". During the battle main.gd asks first.
func handle_back() -> bool:
	if replaying:
		# The new match is being started; leaving now would strand it.
		return true
	if is_instance_valid(result_layer):
		main.go("play")
		return true
	return false


func _show_result(won: bool, draw: bool, rewards: Dictionary, series: Dictionary = {}) -> void:
	# Full-screen result: the outcome, your team, the rewards counting up,
	# and one tap to play the same kind of match again.
	result_layer = Control.new()
	result_layer.set_anchors_preset(Control.PRESET_FULL_RECT)
	var dim := ColorRect.new()
	dim.color = Color(0.055, 0.067, 0.11, 0.92)
	dim.set_anchors_preset(Control.PRESET_FULL_RECT)
	result_layer.add_child(dim)
	var center := CenterContainer.new()
	center.set_anchors_preset(Control.PRESET_FULL_RECT)
	result_layer.add_child(center)
	var v := VBoxContainer.new()
	v.custom_minimum_size = Vector2(420, 0)
	v.add_theme_constant_override("separation", 16)
	center.add_child(v)

	var light := Color("f1e6c8")
	var in_series := not series.is_empty()
	var title_text := "BERABERE" if draw else ("ZAFER!" if won else "YENİLGİ")
	if in_series:
		title_text = "SERİ BERABERE" if draw else ("SERİYİ KAZANDIN" if won else "SERİYİ KAYBETTİN")
	var title_color: Color = Art.GOLD if won else (Color("aab4c3") if draw else Art.RED.lightened(0.15))
	var title := Art.label(title_text, 44 if in_series else 52, title_color, true)
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	v.add_child(title)
	var line_text := "Kimse üstün gelemedi." if draw else ("Takımın arenayı kazandı." if won else "Bu sefer olmadı, bir sonrakinde.")
	if in_series:
		line_text = "%d turluk seri · Sen %d – %d Rakip" % [int(series.length), int(series.mine), int(series.theirs)]
	var line := Art.label(line_text, 17, light)
	line.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	v.add_child(line)

	var team_row := HBoxContainer.new()
	team_row.alignment = BoxContainer.ALIGNMENT_CENTER
	team_row.add_theme_constant_override("separation", 6)
	var room: Dictionary = Session.last_room
	var players: Array = room.get("players", [])
	var me := int(room.get("me", 0))
	var final_team: Array = series.get("team", [])
	if final_team.is_empty() and players.size() > me and players[me] is Dictionary:
		final_team = players[me].get("team", [])
	for hero in final_team:
		team_row.add_child(Art.portrait(str(hero.get("name", "")), 60, str(hero.get("rarity", ""))))
	v.add_child(team_row)

	var gold := int(rewards.get("gold", 0))
	var dust := int(rewards.get("magicDust", 0))
	var diamonds := int(rewards.get("diamonds", 0))
	var reward_box := HBoxContainer.new()
	reward_box.alignment = BoxContainer.ALIGNMENT_CENTER
	reward_box.add_theme_constant_override("separation", 10)
	v.add_child(reward_box)
	if gold == 0 and dust == 0 and diamonds == 0:
		var none := Art.label("Bu maçtan ödül yok.", 18, light)
		none.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		reward_box.add_child(none)
	var counters: Array = []
	if gold > 0:
		counters.append([_reward_chip(reward_box, Art.GOLD_SOFT, Color("d7b97d"), Art.GOLD_INK), gold, "altın"])
	if dust > 0:
		counters.append([_reward_chip(reward_box, Color("261d38"), Color("8e72c0"), Color("c6a4f0")), dust, "büyü tozu"])
	if diamonds > 0:
		counters.append([_reward_chip(reward_box, Color("15304a"), Color("4f8fb8"), Color("a2e6ff")), diamonds, "elmas"])

	var buttons := VBoxContainer.new()
	buttons.add_theme_constant_override("separation", 10)
	v.add_child(buttons)
	var again: Button = null
	if MatchStart.can_repeat(Session.last_mode):
		again = Art.button("Tekrar oyna  →", true, 20)
		buttons.add_child(again)
		var mode := Art.label(MatchStart.mode_label(room), 13, Color("aab4c3"))
		mode.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		buttons.add_child(mode)
	var home := Art.button("Oyna'ya dön", false, 18)
	home.pressed.connect(func(): main.go("play"))
	buttons.add_child(home)
	if again:
		again.pressed.connect(func(): _play_again(again, home))

	get_parent().get_parent().add_child(result_layer)
	tree_exiting.connect(func():
		if is_instance_valid(result_layer):
			result_layer.queue_free())

	# Entrance: title pops in, then the rewards count up.
	title.pivot_offset = Vector2(210, 30)
	title.scale = Vector2(0.7, 0.7)
	result_layer.modulate.a = 0.0
	var tw := create_tween()
	tw.tween_property(result_layer, "modulate:a", 1.0, 0.2)
	tw.tween_property(title, "scale", Vector2.ONE, 0.3).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	for c in counters:
		var label: Label = c[0]
		var amount: int = c[1]
		var unit: String = c[2]
		tw.tween_method(func(x: float): label.text = "+%d %s" % [int(x), unit], 0.0, float(amount), 0.7)
	if won:
		Input.vibrate_handheld(60)
	main.snapshot("06-result")
	print("[result] won=%s draw=%s rewards=%s" % [won, draw, rewards])
	if main.autoplay:
		await get_tree().create_timer(1.0).timeout
		get_tree().quit(0 if true else 1)


func _reward_chip(parent: Control, bg: Color, border: Color, ink: Color) -> Label:
	var box := Art.soft_box(bg, border)
	var l := Art.label("+0", 20, ink, true)
	box.add_child(l)
	parent.add_child(box)
	return l


## Starts the same kind of match again straight from the result.
func _play_again(again: Button, home: Button) -> void:
	replaying = true
	again.disabled = true
	home.disabled = true
	var result: Dictionary = await MatchStart.again(Session.last_mode)
	if not is_instance_valid(self):
		return
	replaying = false
	if result.ok:
		main.go(result.screen, {"fresh": true})
		return
	main.toast(result.error)
	again.disabled = false
	home.disabled = false
