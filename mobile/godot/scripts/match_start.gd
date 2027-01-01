extends RefCounted
## Starting a match: bot, online duel, private room or joining one. Used by the
## Oyna screen and by "Tekrar oyna" on the result screen, so both start a game
## the same way. Each call returns {"ok", "screen", "error"}; on success the
## room is stored in Session and "screen" is where the match continues.

const SeriesRules := preload("res://scripts/series_rules.gd")
const DIFFICULTY_NAMES := {"easy": "Kolay", "medium": "Orta", "hard": "Zor"}


static func bot(difficulty: String, length: int = 3) -> Dictionary:
	if Session.bot_economy.is_empty():
		await Session.load_info()
	var res: Dictionary = await Api.post("/api/bot", {
		"authToken": Session.auth_token, "requestId": Api.uuid(), "difficulty": difficulty,
		"botTermsVersion": str(Session.bot_economy.get("version", "")), "seriesLength": SeriesRules.normalize(length), "name": Session.user_name})
	return await _enter(res, {"kind": "bot", "difficulty": difficulty, "length": SeriesRules.normalize(length)})


static func duel() -> Dictionary:
	var res: Dictionary = await Api.post("/api/match", {"authToken": Session.auth_token, "name": Session.user_name, "seriesLength": SeriesRules.DUEL_LENGTH})
	return await _enter(res, {"kind": "duel"})


static func create_room(length: int = 3) -> Dictionary:
	var res: Dictionary = await Api.post("/api/create", {"authToken": Session.auth_token, "name": Session.user_name, "seriesLength": SeriesRules.normalize(length)})
	return await _enter(res, {"kind": "room"})


static func join_room(code: String) -> Dictionary:
	var res: Dictionary = await Api.post("/api/join", {"authToken": Session.auth_token, "name": Session.user_name, "code": code})
	return await _enter(res, {"kind": "room"})


## Starts the same kind of match as `mode` again. Private rooms can't be
## repeated this way, because the friend has to join again.
static func again(mode: Dictionary) -> Dictionary:
	match str(mode.get("kind", "")):
		"bot":
			return await bot(str(mode.get("difficulty", "easy")), SeriesRules.normalize(mode.get("length"), 1))
		"duel":
			return await duel()
	return {"ok": false, "screen": "", "error": "Bu maç tekrar başlatılamıyor."}


static func can_repeat(mode: Dictionary) -> bool:
	return str(mode.get("kind", "")) in ["bot", "duel"]


## The kind of match a room is, in the same form `again` takes.
static func mode_of(room: Dictionary) -> Dictionary:
	match str(room.get("mode", "")):
		"bot":
			return {"kind": "bot", "difficulty": str(room.get("difficulty", "medium")),
				"length": SeriesRules.normalize(room.get("seriesLength"), 1)}
		"friend":
			return {"kind": "room"}
	return {"kind": "duel"}


## One line for the VS screen, e.g. "Bilgisayar · Kolay · 3 tur".
static func mode_label(room: Dictionary) -> String:
	var text := "Çevrimiçi düello"
	match str(room.get("mode", "")):
		"bot":
			var d := str(room.get("difficulty", ""))
			text = "Bilgisayar · %s" % DIFFICULTY_NAMES.get(d, d)
		"friend":
			text = "Özel oda · %s" % str(room.get("code", ""))
	var length := SeriesRules.normalize(room.get("seriesLength"), 1)
	return text + (" · %d tur" % length if length > 1 else "")


static func _enter(res: Dictionary, mode: Dictionary) -> Dictionary:
	var data: Dictionary = res.data if res.ok else {}
	var recovered := false
	if not res.ok and res.status == 409:
		# Already in a room: continue that one instead of starting another.
		var cur: Dictionary = await Api.post("/api/room/current", {"authToken": Session.auth_token})
		if cur.ok and cur.data.get("room") is Dictionary:
			data = cur.data
			recovered = true
	if data.is_empty() or not data.get("room") is Dictionary:
		return {"ok": false, "screen": "", "error": str(res.get("error", ""))}
	var room: Dictionary = data.room
	Session.set_room(str(room.get("code", "")), str(data.get("token", "")), room)
	# A 409 can hand back a different room than the one asked for, so repeat
	# whatever kind of match was actually entered.
	Session.last_mode = mode_of(room) if recovered else mode
	return {"ok": true, "screen": "prepare" if str(room.get("phase", "")) == "finished" else "auction", "error": ""}
