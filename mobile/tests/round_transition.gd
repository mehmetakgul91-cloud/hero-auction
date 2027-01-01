## Offline Godot regression checks. From the repository root after --import:
## godot --headless --path mobile/godot --script ../tests/round_transition.gd
extends SceneTree

# No HTTP or real player account. The autoload is replaced in this test
# process only, before a screen can start its timers.
class StubApi extends Node:
	var series: Dictionary = {}
	var calls := 0
	var since := -1

	func get_json(path: String, _query: Dictionary = {}) -> Dictionary:
		if path == "/api/battle-auction-team":
			var team := []
			for hero in ["Vandra", "Gölge Suikastçı", "Eloren", "Sis Bilgesi", "Kış Kraliçesi"]:
				team.append({"name": hero, "role": "mage", "power": 80})
			return {"ok": true, "data": {"teams": [team]}}
		return {"ok": false, "status": 409, "error": "not ready"}

	func get_bytes(_path: String) -> PackedByteArray:
		return PackedByteArray()

	func uuid() -> String:
		return "test-cast"

	func post(path: String, body: Dictionary = {}) -> Dictionary:
		if path == "/api/experimental/commander-live":
			since = int(body.get("sinceVersion", -1))
			return {"ok": true, "data": {"version": 2, "events": [{"version": 1}, {"version": 2}]}}
		if path == "/api/battle-auction-complete":
			calls += 1
			return {"ok": true, "data": {"seriesMatch": series}}
		return {"ok": false, "status": 503, "error": "offline"}


var autoplay := false
var visits := []
var failures := 0


func snapshot(_tag: String) -> void:
	pass


func go(screen: String, params: Dictionary = {}) -> void:
	visits.append([screen, params])


func check(condition: bool, message: String) -> void:
	if not condition:
		push_error(message)
		failures += 1


func _initialize() -> void:
	_run.call_deferred()


func _run() -> void:
	var api = root.get_node("Api")
	api.set_script(StubApi)
	var commander = load("res://scripts/screens/commander_screen.gd").new()
	root.add_child(commander)
	commander.size = Vector2(510, 950)
	commander.setup(self, {})
	check(commander.tree.get_node("Core").position.y > 0.0, "Core not laid out at setup")
	await process_frame
	await process_frame
	check(commander.branch_nodes.size() == 4, "missing commander branch")
	for width in [510, 420]:
		commander.tree.size.x = width
		var core: Control = commander.tree.get_node("Core")
		check(absf(core.position.x + core.size.x / 2.0 - width / 2.0) < 1.0, "off-centre Core")
	commander.queue_free()

	# Two long, active bonds on the narrow formation screen.
	var prep = load("res://scripts/screens/prepare_screen.gd").new()
	root.add_child(prep)
	prep.size = Vector2(512, 928)
	prep.setup(self, {})
	for frame in 5:
		await process_frame
	check(prep.bonds_box.get_child_count() == 2, "missing active bonds")
	for chip in prep.bonds_box.get_children():
		check(chip.size.y < 48 and chip.size.x <= prep.bonds_box.size.x, "bond text clipped or vertical")
	check(prep.start_button.get_global_rect().end.y <= 928, "ready button pushed offscreen")
	for lane in ["back", "front"]:
		prep.lanes.fill(lane)
		prep._build_rows()
		for frame in 5:
			await process_frame
		check(prep.rows_box.size.x <= prep.rows_box.get_parent().size.x, "five heroes overflow " + lane)
		var lane_box = prep.rows_box.get_child(0 if lane == "front" else 1)
		check(lane_box.find_children("*", "Button", true, false).size() == 5, "missing heroes")
		var labels = lane_box.find_children("*", "Label", true, false)
		check(labels.any(func(l): return l.text == "Gölge Suikastçı" and l.get_line_count() == 2 \
			and not l.clip_text), "hero name clipped")
	prep.queue_free()

	var arena_script = load("res://scripts/screens/arena_screen.gd")
	for expired in [false, true]:
		visits.clear()
		api.series = {"length": 3, "battles": 1, "round": 2 if expired else 1,
			"phase": "battle" if expired else "choice"}
		var arena = arena_script.new()
		root.add_child(arena)
		arena.setup(self, {})
		arena.playing = true
		arena._apply({"version": 1, "events": [{"version": 1}, {"version": 1}]})
		arena._cast("normal")
		check(api.since == 1, "cast requested the entire battle history")
		arena._apply({"version": 1, "events": [{"version": 1}]})
		check(arena.queue.size() == 3 and arena.latest.version == 2, "overlapping snapshots replayed")
		arena._apply({"version": 3, "events": [{"version": 3}], "finished": true})
		arena._apply({"version": 2, "events": []})
		check(arena.queue.is_empty() and arena.latest.finished, "final state blocked by old events")
		arena._play_queue()
		arena._finish()
		var expected := ["prepare", {"title": "2. savaş"}] if expired else ["series", {"round": 1}]
		check(visits == [expected], "wrong next screen: " + str(visits))
		arena.queue_free()
	check(api.calls == 2, "completion must run exactly once per battle")
	await process_frame
	print("Round transition, formation and commander checks: %d failures" % failures)
	quit(1 if failures else 0)
