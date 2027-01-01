extends Node
## Signed-in player and the current match tokens, kept on the device.

const SAVE_PATH := "user://session.cfg"

var auth_token := ""
var user_name := ""
var provider := ""
var gold := 0
## Diamonds and magic dust, or -1 while the server has not reported them.
var diamonds := -1
var magic_dust := -1
var bot_economy: Dictionary = {}

# Current room (auction and battle share the same room code and seat token).
var room_code := ""
var room_token := ""
var last_room: Dictionary = {}
## How the current match was started, so "Tekrar oyna" can start the same kind.
var last_mode: Dictionary = {}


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
	diamonds = -1
	magic_dust = -1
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
	var token := auth_token
	var res: Dictionary = await Api.post("/api/auth/check", {"authToken": token})
	if token != auth_token:
		# Signed out or into another account while waiting: this answer is stale.
		return signed_in()
	if res.ok:
		var user: Dictionary = res.data.get("user", {})
		user_name = str(user.get("name", user_name))
		gold = int(res.data.get("gold", gold))
		return true
	if res.status == 401:
		sign_out()
	return false


## Refreshes gold, diamonds and magic dust. A currency the server has turned
## off comes back as null and stays hidden (-1).
func load_wallet() -> void:
	if not signed_in():
		return
	var token := auth_token
	var res: Dictionary = await Api.post("/api/wallet", {"authToken": token})
	if token != auth_token:
		return
	if res.status == 401:
		# Same as check(): the server no longer accepts this sign-in.
		sign_out()
		return
	if not res.ok:
		return
	var g = res.data.get("gold")
	gold = int(g) if g != null else gold
	var d = res.data.get("diamonds")
	diamonds = int(d) if d != null else -1
	var m = res.data.get("magicDust")
	magic_dust = int(m) if m != null else -1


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
