extends Node
## JSON client for the Hero Auction server. Every game rule and the battle
## itself run on the server; this node only sends the player's moves.

const PRODUCTION_URL := "https://heroauction.com.tr"

var base_url := PRODUCTION_URL


func _ready() -> void:
	# Local development: `--server=http://127.0.0.1:8787` after `--` on the command line.
	for arg in OS.get_cmdline_user_args():
		if arg.begins_with("--server="):
			base_url = arg.trim_prefix("--server=").trim_suffix("/")
	var env_url := OS.get_environment("HERO_SERVER_URL")
	if env_url != "":
		base_url = env_url.trim_suffix("/")


## Returns {"ok": bool, "status": int, "data": Dictionary, "error": String}.
func post(path: String, body: Dictionary = {}) -> Dictionary:
	return await _send(HTTPClient.METHOD_POST, path, body)


func get_json(path: String, query: Dictionary = {}) -> Dictionary:
	var full := path
	if not query.is_empty():
		var parts: PackedStringArray = []
		for key in query:
			parts.append("%s=%s" % [str(key).uri_encode(), str(query[key]).uri_encode()])
		full += "?" + "&".join(parts)
	return await _send(HTTPClient.METHOD_GET, full, null)


func get_bytes(path: String) -> PackedByteArray:
	var request := HTTPRequest.new()
	request.timeout = 20.0
	add_child(request)
	var url := path if path.begins_with("http") else base_url + path
	var err := request.request(url)
	if err != OK:
		request.queue_free()
		return PackedByteArray()
	var result: Array = await request.request_completed
	request.queue_free()
	if result[0] != HTTPRequest.RESULT_SUCCESS or int(result[1]) != 200:
		return PackedByteArray()
	return result[3]


func _send(method: int, path: String, body) -> Dictionary:
	var request := HTTPRequest.new()
	request.timeout = 15.0
	add_child(request)
	var headers := PackedStringArray(["Accept: application/json"])
	var payload := ""
	if body != null:
		headers.append("Content-Type: application/json")
		payload = JSON.stringify(body)
	var err := request.request(base_url + path, headers, method, payload)
	if err != OK:
		request.queue_free()
		return {"ok": false, "status": 0, "data": {}, "error": "Bağlantı kurulamadı."}
	var result: Array = await request.request_completed
	request.queue_free()
	var status := int(result[1])
	if result[0] != HTTPRequest.RESULT_SUCCESS:
		return {"ok": false, "status": 0, "data": {}, "error": "Sunucuya ulaşılamadı. İnternet bağlantını kontrol et."}
	var text: String = (result[3] as PackedByteArray).get_string_from_utf8()
	var parsed = JSON.parse_string(text) if text != "" else {}
	var data: Dictionary = parsed if parsed is Dictionary else {}
	var ok := status >= 200 and status < 300
	var message := ""
	if not ok:
		message = str(data.get("error", "Sunucu hatası (%d)." % status))
	return {"ok": ok, "status": status, "data": data, "error": message}


## Random UUID v4, used for idempotent bot entries and ability requests.
func uuid() -> String:
	var bytes := PackedByteArray()
	for i in 16:
		bytes.append(randi() % 256)
	bytes[6] = (bytes[6] & 0x0f) | 0x40
	bytes[8] = (bytes[8] & 0x3f) | 0x80
	var hex := bytes.hex_encode()
	return "%s-%s-%s-%s-%s" % [hex.substr(0, 8), hex.substr(8, 4), hex.substr(12, 4), hex.substr(16, 4), hex.substr(20, 12)]
