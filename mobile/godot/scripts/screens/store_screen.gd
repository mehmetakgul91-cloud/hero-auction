extends ScrollContainer
## Mağaza tab, like the website's store panel (storefront.js): gold and
## diamond balances, the two offers (buying diamonds and watching an ad for
## gold, both closed until the server opens them) and the 7-day login reward.
## Everything comes from /api/store/status; the only action here is claiming
## today's free login reward, which the server checks and pays.

## The website's reward days, used only until the server sends its own list.
const DEFAULT_REWARDS := [
	{"day": 1, "gold": 100, "diamonds": 0}, {"day": 2, "gold": 150, "diamonds": 0},
	{"day": 3, "gold": 200, "diamonds": 0}, {"day": 4, "gold": 250, "diamonds": 0},
	{"day": 5, "gold": 300, "diamonds": 0}, {"day": 6, "gold": 400, "diamonds": 0},
	{"day": 7, "gold": 0, "diamonds": 5},
]

var main
var status: Dictionary = {}
var busy := false

var gold_label: Label
var diamond_status: Label
var diamond_label: Label
var purchase_note: Label
var purchase_button: Button
var ad_note: Label
var ad_button: Button
var days_row: HBoxContainer
var reward_status: Label
var claim_button: Button
var message: Label


func setup(main_node, _params: Dictionary) -> void:
	main = main_node
	horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	var card := PanelContainer.new()
	card.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color("131f33")
	sb.border_color = Color("3c506e")
	sb.set_border_width_all(1)
	sb.set_corner_radius_all(16)
	sb.shadow_color = Color(0.008, 0.027, 0.063, 0.4)
	sb.shadow_size = 14
	sb.set_content_margin_all(16)
	sb.anti_aliasing = true
	card.add_theme_stylebox_override("panel", sb)
	add_child(card)
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 12)
	card.add_child(col)

	col.add_child(Art.label("HERO AUCTION", 10, Color("8d9fbc"), true))
	col.add_child(Art.label("Mağaza", 26, Color("eef3fc"), true))

	# Balances and the refresh button, between two thin lines.
	col.add_child(_line())
	var wallets := HBoxContainer.new()
	wallets.add_theme_constant_override("separation", 12)
	var gold_box := _wallet("●", Color("e5c27b"), "ALTIN")
	gold_label = gold_box.value
	wallets.add_child(gold_box.root)
	var diamond_box := _wallet("◆", Color("a2e6ff"), "ELMAS · KAPALI")
	diamond_status = diamond_box.caption
	diamond_label = diamond_box.value
	wallets.add_child(diamond_box.root)
	var refresh := Art.button("↻", false, 22)
	refresh.custom_minimum_size = Vector2(48, 48)
	refresh.tooltip_text = "Mağaza bilgilerini yenile"
	refresh.pressed.connect(_load)
	wallets.add_child(refresh)
	col.add_child(wallets)
	col.add_child(_line())

	# The two offers.
	var offers := HBoxContainer.new()
	offers.add_theme_constant_override("separation", 10)
	var buy := _offer("◆", Color("a6e2fb"), "Elmas al", "Satış henüz açık değil.")
	purchase_note = buy.note
	purchase_button = buy.button
	offers.add_child(buy.root)
	var ad := _offer("▷", Color("e2c789"), "Reklam izle · Altın kazan", "Reklam ödülleri henüz açık değil.")
	ad_note = ad.note
	ad_button = ad.button
	offers.add_child(ad.root)
	col.add_child(offers)

	# The 7-day login reward.
	var head := HBoxContainer.new()
	var hv := VBoxContainer.new()
	hv.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	hv.add_theme_constant_override("separation", 2)
	hv.add_child(Art.label("HER HAFTA YENİDEN", 10, Color("8d9fbc"), true))
	hv.add_child(Art.label("7 günlük giriş ödülü", 18, Color("f0e5d0"), true))
	head.add_child(hv)
	var day7 := Art.badge("7. GÜN  ◆ 5", Color("1d3450"), Color("a2e6ff"), 11)
	day7.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	head.add_child(day7)
	col.add_child(head)
	days_row = HBoxContainer.new()
	days_row.add_theme_constant_override("separation", 5)
	col.add_child(days_row)
	reward_status = Art.label("", 13, Color("c9d6e6"))
	reward_status.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	col.add_child(reward_status)
	claim_button = Art.button("HENÜZ AÇIK DEĞİL", true, 16)
	claim_button.custom_minimum_size = Vector2(0, 50)
	claim_button.disabled = true
	claim_button.pressed.connect(_claim)
	col.add_child(claim_button)
	var rules := Art.label("Google üyelerine özel. Seri, ödül aldığın günlerle ilerler; yalnız giriş yapmak yetmez. Günler Türkiye saatiyle 02.00’da yenilenir. Bir gün ödül almazsan 1. güne dönersin; 7. günün ardından yeni seri başlar.", 11, Color("8799b3"))
	rules.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	col.add_child(rules)
	message = Art.label("", 13, Art.MUTED)
	message.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	message.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	col.add_child(message)

	_render_days(DEFAULT_REWARDS, 0, 1, false)
	await _load()
	main.snapshot("06-store")


func on_shown(_params: Dictionary) -> void:
	_load()


func _line() -> ColorRect:
	var l := ColorRect.new()
	l.color = Color("34435d")
	l.custom_minimum_size = Vector2(0, 1)
	return l


func _wallet(glyph: String, color: Color, caption: String) -> Dictionary:
	var root := HBoxContainer.new()
	root.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	root.add_theme_constant_override("separation", 8)
	var g := Art.label(glyph, 24, color, true)
	g.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	root.add_child(g)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 0)
	var cap := Art.label(caption, 9, Color("90a4c1"), true)
	v.add_child(cap)
	var value := Art.label("—", 19, Color("f5eddc"), true)
	v.add_child(value)
	root.add_child(v)
	return {"root": root, "caption": cap, "value": value}


func _offer(glyph: String, color: Color, title: String, note_text: String) -> Dictionary:
	var root := PanelContainer.new()
	root.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color("1c2a40")
	sb.border_color = Color("3b4d68")
	sb.set_border_width_all(1)
	sb.set_corner_radius_all(12)
	sb.set_content_margin_all(12)
	sb.anti_aliasing = true
	root.add_theme_stylebox_override("panel", sb)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 6)
	root.add_child(v)
	var top := HBoxContainer.new()
	top.add_theme_constant_override("separation", 8)
	top.add_child(Art.label(glyph, 26, color, true))
	var t := Art.label(title, 14, Color("e5edfa"), true)
	t.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	t.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	top.add_child(t)
	v.add_child(top)
	var note := Art.label(note_text, 11, Color("9aaecb"))
	note.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	v.add_child(note)
	var button := Art.button("HENÜZ AÇIK DEĞİL", false, 11)
	button.custom_minimum_size = Vector2(0, 40)
	button.disabled = true
	v.add_child(button)
	return {"root": root, "note": note, "button": button}


# ---------------------------------------------------------------- server

func _load() -> void:
	if busy:
		return
	var token := Session.auth_token
	var res: Dictionary = await Api.post("/api/store/status", {"authToken": token})
	if not is_instance_valid(self) or token != Session.auth_token:
		return
	if not res.ok:
		message.text = "⚠ " + str(res.error)
		return
	status = res.data
	message.text = ""
	_render()


func _claim() -> void:
	var rewards: Dictionary = status.get("loginRewards", {}) if status.get("loginRewards") is Dictionary else {}
	if busy or not bool(rewards.get("available", false)) or rewards.get("serverDay") == null:
		return
	busy = true
	claim_button.disabled = true
	claim_button.text = "İŞLENİYOR…"
	var token := Session.auth_token
	var res: Dictionary = await Api.post("/api/login-rewards/claim", {"authToken": token, "rewardDate": str(rewards.serverDay)})
	if not is_instance_valid(self) or token != Session.auth_token:
		return
	busy = false
	if res.ok:
		message.text = "✓ Bugünün ödülü alındı."
		main.refresh_wallet()
	else:
		message.text = "⚠ " + str(res.error)
	await _load()


# ---------------------------------------------------------------- drawing

func _render() -> void:
	var gold = status.get("gold")
	if gold != null:
		Session.gold = int(gold)
	gold_label.text = _fmt(int(gold)) if gold != null else "—"
	var diamonds_on := bool(status.get("diamondsEnabled", false))
	var d = status.get("diamonds")
	diamond_status.text = "ELMAS" if diamonds_on else "ELMAS · KAPALI"
	diamond_label.text = _fmt(int(d)) if diamonds_on and d != null else "—"

	var purchase: Dictionary = status.get("purchase", {}) if status.get("purchase") is Dictionary else {}
	if not bool(purchase.get("available", false)):
		purchase_note.text = "Satış henüz açık değil."
		purchase_button.text = "HENÜZ AÇIK DEĞİL"
		purchase_button.disabled = true
	var ads: Dictionary = status.get("rewardedAds", {}) if status.get("rewardedAds") is Dictionary else {}
	if not bool(ads.get("available", false)):
		ad_note.text = "Reklam ödülleri henüz açık değil."
		ad_button.text = "HENÜZ AÇIK DEĞİL"
		ad_button.disabled = true

	var rewards: Dictionary = status.get("loginRewards", {}) if status.get("loginRewards") is Dictionary else {}
	var list: Array = rewards.get("rewards", DEFAULT_REWARDS) if rewards.get("rewards") is Array else DEFAULT_REWARDS
	var claimed := bool(rewards.get("claimedToday", false))
	_render_days(list, int(rewards.get("completedDay", 0)), int(rewards.get("nextDay", 1)), claimed)
	var reason := str(rewards.get("reason", "disabled")) if rewards.get("reason") != null else ""
	var available := bool(rewards.get("available", false))
	claim_button.disabled = busy or not available
	if available:
		var next := int(rewards.get("nextDay", 1))
		reward_status.text = "Bugün %d. günün ödülü seni bekliyor: %s." % [next, _prize(_reward_of(list, next))]
		claim_button.text = "ÖDÜLÜ AL"
	else:
		claim_button.text = "HENÜZ AÇIK DEĞİL"
		match reason:
			"already_claimed":
				reward_status.text = "Bugünün ödülünü aldın. Yarın %d. gün seni bekliyor." % (int(rewards.get("nextDay", 1)) % 7 + 1)
				claim_button.text = "✓ BUGÜN ALINDI"
			"google_required":
				reward_status.text = "Giriş ödülleri doğrulanmış Google üyelerine özel."
			"storage_unavailable":
				reward_status.text = "Giriş ödülleri şu an kullanılamıyor. Birazdan yenile."
			"clock_regression":
				reward_status.text = "Ödül günü doğrulanamadı. Birazdan yenile."
			_:
				reward_status.text = "Giriş ödülleri henüz açık değil."


func _render_days(list: Array, completed: int, next: int, claimed: bool) -> void:
	for c in days_row.get_children():
		days_row.remove_child(c)
		c.queue_free()
	for r in list:
		if not (r is Dictionary):
			continue
		var day := int(r.get("day", 0))
		var done := day <= completed
		var today := day == (completed if claimed else next)
		var box := PanelContainer.new()
		box.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var sb := StyleBoxFlat.new()
		sb.bg_color = Color("1f3a2c") if done else (Color("2b2415") if today else Color("16233a"))
		sb.border_color = Color("6fce97") if done else (Color("e5c27b") if today else Color("34435d"))
		sb.set_border_width_all(2 if today else 1)
		sb.set_corner_radius_all(9)
		sb.content_margin_top = 6
		sb.content_margin_bottom = 6
		box.add_theme_stylebox_override("panel", sb)
		var v := VBoxContainer.new()
		v.add_theme_constant_override("separation", 1)
		var d := Art.label("%d" % day, 10, Color("90a4c1"), true)
		d.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		v.add_child(d)
		var diamond := int(r.get("diamonds", 0)) > 0
		var g := Art.label("◆" if diamond else "●", 14, Color("a2e6ff") if diamond else Color("e5c27b"), true)
		g.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		v.add_child(g)
		var amount := Art.label(str(int(r.get("diamonds", 0))) if diamond else str(int(r.get("gold", 0))), 10, Color("f5eddc"), true)
		amount.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		v.add_child(amount)
		if done:
			var tick := Art.label("✓", 10, Color("6fce97"), true)
			tick.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
			v.add_child(tick)
		box.add_child(v)
		days_row.add_child(box)


func _reward_of(list: Array, day: int) -> Dictionary:
	for r in list:
		if r is Dictionary and int(r.get("day", 0)) == day:
			return r
	return {}


func _prize(r: Dictionary) -> String:
	var parts := PackedStringArray()
	if int(r.get("gold", 0)) > 0:
		parts.append("%s altın" % _fmt(int(r.gold)))
	if int(r.get("diamonds", 0)) > 0:
		parts.append("%d elmas" % int(r.diamonds))
	return " + ".join(parts) if not parts.is_empty() else "ödül"


static func _fmt(value: int) -> String:
	var digits := str(absi(value))
	var out := ""
	while digits.length() > 3:
		out = "." + digits.right(3) + out
		digits = digits.left(digits.length() - 3)
	return ("-" if value < 0 else "") + digits + out
