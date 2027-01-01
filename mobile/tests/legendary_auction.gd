## From the repo after importing mobile/godot:
## godot --headless --path mobile/godot --script ../tests/legendary_auction.gd
extends SceneTree

class Offline extends Node:
	var sent: Array = []
	var room: Dictionary

	func post(path: String, body: Dictionary) -> Dictionary:
		if path == "/api/state":
			return {"ok": false, "status": 503}
		sent.append([path, body.get("amount")])
		return {"ok": true, "data": {"room": room}}

	func get_bytes(path: String) -> PackedByteArray:
		return FileAccess.get_file_as_bytes("res://../../public" + path)


var autoplay := false
var shot_dir := ""
var failures := 0


func check(condition: bool, message: String) -> void:
	if not condition:
		failures += 1
		push_error(message)


func _initialize() -> void:
	_run.call_deferred()


func _run() -> void:
	var api = root.get_node("Api")
	api.set_script(Offline)
	var art = root.get_node("Art")
	var roster: Array = JSON.parse_string(FileAccess.get_file_as_string("res://../../battle-roster.json")).characters
	var auction = load("res://scripts/screens/auction_screen.gd").new()
	auction.theme = art.theme
	root.add_child(auction)
	auction.size = Vector2(512, 868)
	auction.setup(self, {})
	var players := [{"credits": 13, "team": roster.slice(1, 5)}, {"credits": 14, "team": roster.slice(6, 10)}]
	api.room = {"phase": "auction", "me": 0, "round": 8, "turn": 0, "topSeat": 1,
		"players": players, "topBid": 2, "card": roster[0]}
	# Reconnecting before /api/heroes resolves must not strand a blank portrait.
	auction._apply(api.room)
	for hero in roster:
		art.heroes_by_name[hero.name] = hero
	var featured := 0
	for hero in roster:
		api.room.card = hero
		auction._apply(api.room)
		for i in 4:
			await process_frame
		var legendary: bool = hero.rarity == "legendary"
		var show = auction.showcase
		check(auction.stack_holder.visible != legendary, "deck visibility: " + hero.name)
		check(auction.bid_button.get_global_rect().end.y <= 868.0, "bid dock clipped: " + hero.name)
		if not legendary:
			check(show == null and auction.rarity_holder.get_child_count() == 1, "ordinary card: " + hero.name)
			continue
		featured += 1
		check(show.PROFILES.has(hero.id), "missing art direction: " + hero.name)
		check(show.title == hero.name and show.face.visible, "missing portrait: " + hero.name)
		check(show.face.texture == await art.hero_texture(hero.name), "stale texture: " + hero.name)
		check(show.face.get_global_rect().end.y < auction.role_label.global_position.y, "portrait overlaps role")
		check(show.mouse_filter == Control.MOUSE_FILTER_IGNORE, "art blocks input")
		var start: float = show.elapsed
		auction._apply(api.room)
		auction.plus_button.pressed.emit()
		await process_frame
		check(show == auction.showcase and show.elapsed > start, "poll or step restarted animation")
		check(auction.bid_amount == 4, "stepper did not increment")
		auction.bid_button.pressed.emit()
		auction.minus_button.pressed.emit()
		auction.pass_button.pressed.emit()
		check(api.sent == [["/api/bid", 4], ["/api/pass", null]], "incorrect bid or pass payload")
		api.sent.clear()
	check(featured > 0, "empty roster")
	api.room.turn = 1
	api.room.round = 9
	api.room.card = roster.filter(func(h): return h.rarity == "legendary").front()
	auction._apply(api.room.duplicate(true))
	check(auction.pass_button.disabled and auction.bid_button.disabled, "out of turn actions enabled")
	check(auction.round_label.text.contains("Son kart"), "legendary last card count")
	api.room.card = roster.filter(func(h): return h.rarity != "legendary").front()
	auction._apply(api.room.duplicate(true))
	check(auction.left_label.visible and auction.left_label.text == "Son kart", "ordinary last card count")
	auction.queue_free()
	await process_frame
	print("Auction: %d legendary / %d total; %d failures" % [featured, roster.size(), failures])
	quit(1 if failures else 0)
