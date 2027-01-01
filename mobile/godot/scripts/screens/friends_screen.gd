extends ScrollContainer
## Arkadaşlar tab, like the website's friends panel (friends.js): your player
## id with a copy button, a box to send a request by a friend's id, then your
## friends (online shown only to accepted friends), requests sent to you and
## requests you sent. Everything goes through /api/friends and
## /api/friend/<add|accept|decline|remove>, as on the website.

const POLL_SECONDS := 15.0

var main
var state: Dictionary = {}
var busy := false

var own_id: LineEdit
var guest_note: Label
var friend_id: LineEdit
var add_button: Button
var message: Label
var lists: VBoxContainer
var presence_id := ""


func setup(main_node, _params: Dictionary) -> void:
	main = main_node
	horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	presence_id = Api.uuid().replace("-", "")
	var col := VBoxContainer.new()
	col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	col.add_theme_constant_override("separation", 12)
	add_child(col)

	var head := HBoxContainer.new()
	var title := Art.label("Arkadaşlar", 26, Color("eef3fc"), true)
	title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	head.add_child(title)
	var refresh := Art.button("YENİLE", false, 13)
	refresh.custom_minimum_size = Vector2(96, 44)
	refresh.pressed.connect(_load)
	head.add_child(refresh)
	col.add_child(head)

	# Your id and the add box.
	var tools := Art.panel()
	var tv := VBoxContainer.new()
	tv.add_theme_constant_override("separation", 8)
	tools.add_child(tv)
	var privacy := Art.label("Çevrimiçi durumunu yalnızca kabul ettiğin arkadaşların görebilir.", 12, Art.MUTED)
	privacy.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	tv.add_child(privacy)
	guest_note = Art.label("Misafir kimliğin bu oturuma bağlıdır. Çıkış yapınca veya oturum süresi dolunca arkadaşlarına erişimini kaybedersin. Kalıcı erişim için bir hesapla giriş yap.", 12, Color("e5c27b"))
	guest_note.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	guest_note.visible = false
	tv.add_child(guest_note)
	tv.add_child(Art.label("Oyuncu kimliğin", 13, Art.INK, true))
	var own_row := HBoxContainer.new()
	own_row.add_theme_constant_override("separation", 8)
	own_id = LineEdit.new()
	own_id.editable = false
	own_id.custom_minimum_size = Vector2(0, 48)
	own_id.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	own_row.add_child(own_id)
	var copy := Art.button("KOPYALA", false, 13)
	copy.custom_minimum_size = Vector2(104, 48)
	copy.pressed.connect(func():
		if own_id.text != "":
			DisplayServer.clipboard_set(own_id.text)
			main.toast("Oyuncu kimliğin kopyalandı."))
	own_row.add_child(copy)
	tv.add_child(own_row)
	tv.add_child(Art.label("Arkadaşının oyuncu kimliği", 13, Art.INK, true))
	var add_row := HBoxContainer.new()
	add_row.add_theme_constant_override("separation", 8)
	friend_id = LineEdit.new()
	friend_id.placeholder_text = "HA-…"
	friend_id.max_length = 32
	friend_id.custom_minimum_size = Vector2(0, 48)
	friend_id.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	friend_id.text_submitted.connect(func(_t): _add())
	add_row.add_child(friend_id)
	add_button = Art.button("İSTEK GÖNDER", true, 13)
	add_button.custom_minimum_size = Vector2(130, 48)
	add_button.pressed.connect(_add)
	add_row.add_child(add_button)
	tv.add_child(add_row)
	col.add_child(tools)

	message = Art.label("", 13, Art.MUTED)
	message.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	message.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	col.add_child(message)
	lists = VBoxContainer.new()
	lists.add_theme_constant_override("separation", 12)
	col.add_child(lists)

	# While this tab is open, refresh now and then and tell the server you are
	# online, so accepted friends see you as the website shows them.
	var timer := Timer.new()
	timer.wait_time = POLL_SECONDS
	timer.timeout.connect(func():
		_presence(true)
		_load())
	add_child(timer)
	timer.start()
	_presence(true)
	await _load()
	main.snapshot("07-friends")


func on_shown(_params: Dictionary) -> void:
	_presence(true)
	_load()


# ---------------------------------------------------------------- server

func _load() -> void:
	if busy:
		return
	var token := Session.auth_token
	var res: Dictionary = await Api.post("/api/friends", {"authToken": token})
	if not is_instance_valid(self) or token != Session.auth_token:
		return
	if not res.ok:
		message.text = "⚠ " + str(res.error)
		return
	state = res.data
	_render()


func _presence(online: bool) -> void:
	if Session.auth_token == "":
		return
	await Api.post("/api/friends/presence", {"authToken": Session.auth_token, "sessionId": presence_id, "online": online})


func _act(action: String, player_id: String, done_text: String) -> void:
	if busy or player_id == "":
		return
	busy = true
	message.text = ""
	var token := Session.auth_token
	var res: Dictionary = await Api.post("/api/friend/" + action, {"authToken": token, "playerId": player_id})
	if not is_instance_valid(self) or token != Session.auth_token:
		return
	busy = false
	message.text = ("✓ " + done_text) if res.ok else ("⚠ " + str(res.error))
	if res.ok and action == "add":
		friend_id.text = ""
	await _load()


func _add() -> void:
	var id := friend_id.text.strip_edges().to_upper()
	if id == "":
		message.text = "Arkadaşının oyuncu kimliğini yaz."
		return
	if id == own_id.text:
		message.text = "Bu senin oyuncu kimliğin."
		return
	_act("add", id, "İstek gönderildi.")


func _remove(player: Dictionary) -> void:
	var ok: bool = await main.confirm("Arkadaşlıktan çıkarılsın mı?", "%s arkadaş listenden çıkar." % str(player.get("name", "Bu oyuncu")), "Çıkar", "Vazgeç")
	if ok:
		_act("remove", str(player.get("playerId", "")), "Arkadaş listenden çıkarıldı.")


# ---------------------------------------------------------------- drawing

func _render() -> void:
	own_id.text = str(state.get("playerId", "")) if state.get("playerId") != null else ""
	guest_note.visible = bool(state.get("guest", false))
	for c in lists.get_children():
		lists.remove_child(c)
		c.queue_free()
	var friends: Array = state.get("friends", []) if state.get("friends") is Array else []
	var incoming: Array = state.get("incoming", []) if state.get("incoming") is Array else []
	var outgoing: Array = state.get("outgoing", []) if state.get("outgoing") is Array else []
	if not incoming.is_empty():
		_section("GELEN İSTEKLER · %d" % incoming.size(), incoming, "incoming")
	var online := 0
	for f in friends:
		if f is Dictionary and bool(f.get("online", false)):
			online += 1
	_section("ARKADAŞLARIN · %d çevrimiçi" % online if not friends.is_empty() else "ARKADAŞLARIN", friends, "friend")
	if not outgoing.is_empty():
		_section("GÖNDERDİĞİN İSTEKLER · %d" % outgoing.size(), outgoing, "outgoing")


func _section(title: String, players: Array, kind: String) -> void:
	var box := Art.panel()
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 8)
	box.add_child(v)
	v.add_child(Art.label(title, 11, Color("8d9fbc"), true))
	if players.is_empty():
		var empty := Art.label("Henüz arkadaşın yok. Oyuncu kimliğini paylaş ya da arkadaşının kimliğiyle istek gönder.", 13, Art.MUTED)
		empty.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		v.add_child(empty)
	for p in players:
		if p is Dictionary:
			v.add_child(_row(p, kind))
	lists.add_child(box)


func _row(p: Dictionary, kind: String) -> Control:
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 10)
	var on := bool(p.get("online", false))
	var dot := Art.label("●", 14, Color("6fce97") if on else Color("4a5a75"), true)
	dot.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	if kind == "friend":
		row.add_child(dot)
	var v := VBoxContainer.new()
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	v.add_theme_constant_override("separation", 0)
	var n := Art.label(str(p.get("name", "Oyuncu")), 15, Art.INK, true)
	n.clip_text = true
	n.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	v.add_child(n)
	var sub := "%s · %s" % [str(p.get("tier", "Bronz")), str(p.get("playerId", ""))]
	if kind == "friend":
		sub += " · " + ("Çevrimiçi" if on else "Çevrimdışı")
	v.add_child(Art.label(sub, 11, Art.MUTED))
	row.add_child(v)
	var id := str(p.get("playerId", ""))
	match kind:
		"incoming":
			var accept := Art.button("KABUL ET", true, 12)
			accept.custom_minimum_size = Vector2(96, 40)
			accept.disabled = busy
			accept.pressed.connect(func(): _act("accept", id, "Artık arkadaşsınız."))
			row.add_child(accept)
			var decline := Art.button("REDDET", "danger", 12)
			decline.custom_minimum_size = Vector2(84, 40)
			decline.disabled = busy
			decline.pressed.connect(func(): _act("decline", id, "İstek reddedildi."))
			row.add_child(decline)
		"outgoing":
			var cancel := Art.button("İPTAL", false, 12)
			cancel.custom_minimum_size = Vector2(80, 40)
			cancel.disabled = busy
			cancel.pressed.connect(func(): _act("remove", id, "İstek geri alındı."))
			row.add_child(cancel)
		_:
			var remove := Art.button("ÇIKAR", false, 12)
			remove.custom_minimum_size = Vector2(80, 40)
			remove.disabled = busy
			remove.pressed.connect(func(): _remove(p))
			row.add_child(remove)
	return row
