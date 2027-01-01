extends Node
## Signed-in player and the current match tokens, kept on the device.

const SAVE_PATH := "user://session.cfg"

var auth_token := ""
var user_name := ""
var provider := ""
var gold := 0
var bot_economy: Dictionary = {}

# Current room (auction and battle share the same room code and seat token).
var room_code := ""
var room_token := ""
var last_room: Dictionary = {}


func _ready() -> void:
	randomize()
	var cfg := ConfigFile.new()
	if cfg.load(SAVE_PATH) == OK:
		auth_token = str(cfg.get_value("auth", "token", ""))
		user_name = str(cfg.get_value("auth", "name", ""))
		provider = str(cfg.get_value("auth", "provider", ""))


func save() -> void:
	var cfg := ConfigFile.new()
	cfg.set_value("auth", "token", auth_token)
	cfg.set_value("auth", "name", user_name)
	cfg.set_value("auth", "provider", provider)
	cfg.save(SAVE_PATH)


func signed_in() -> bool:
	return auth_token != ""


func sign_out() -> void:
	auth_token = ""
	user_name = ""
	provider = ""
	room_code = ""
	room_token = ""
	save()


func login_guest(name: String) -> Dictionary:
	var res: Dictionary = await Api.post("/api/auth/guest", {"name": name})
	if res.ok:
		auth_token = str(res.data.get("authToken", ""))
		var user: Dictionary = res.data.get("user", {})
		user_name = str(user.get("name", name))
		provider = str(user.get("provider", "guest"))
		gold = int(res.data.get("gold", 0))
		save()
	return res


## Confirms the saved login is still valid and refreshes the gold balance.
func check() -> bool:
	if not signed_in():
		return false
	var res: Dictionary = await Api.post("/api/auth/check", {"authToken": auth_token})
	if res.ok:
		var user: Dictionary = res.data.get("user", {})
		user_name = str(user.get("name", user_name))
		gold = int(res.data.get("gold", gold))
		return true
	if res.status == 401:
		sign_out()
	return false


func load_info() -> void:
	var res: Dictionary = await Api.get_json("/api/info")
	if res.ok:
		bot_economy = res.data.get("botEconomy", {})


func set_room(code: String, token: String, room: Dictionary) -> void:
	room_code = code
	room_token = token
	last_room = room


func room_body(extra: Dictionary = {}) -> Dictionary:
	var body := {"authToken": auth_token, "code": room_code, "token": room_token}
	body.merge(extra, true)
	return body
