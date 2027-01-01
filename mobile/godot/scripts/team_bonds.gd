extends RefCounted
## Team bonds as labels for the app. The rules are the game's own, copied from
## public/team-bonds.js (main at 0c75746); the server applies the real bonuses
## before every battle, so nothing here changes a fight. Keep both in step.

const MAX_COUNT := 5
## The bond each commander strengthens: its own lineage.
const COMMANDER_BONDS := {"attack": "ember", "defense": "steel", "magic": "sky", "support": "light"}
## How much a commander multiplies its lineage's bond bonus.
const COMMANDER_BOOST := 1.25
const ORDER := ["frost", "ember", "light", "shadow", "sky", "wild", "steel"]

## size: heroes for the full bonus. rates: the bonus with 2, 3, 4 and 5 heroes.
const BONDS := {
	"frost": {"name": "Buz", "color": Color("5cb8e8"), "size": 2, "rates": [0.08, 0.11, 0.14, 0.17], "text": "Rakip saldırısı −%{0}"},
	"ember": {"name": "Kor", "color": Color("e8743a"), "size": 2, "rates": [0.08, 0.11, 0.14, 0.17], "text": "Takım saldırısı +%{0}"},
	"light": {"name": "Işık", "color": Color("d9a72c"), "size": 2, "rates": [0.11, 0.15, 0.19, 0.23], "text": "Takım canı +%{0}"},
	"shadow": {"name": "Gölge", "color": Color("8d62d9"), "size": 2, "rates": [0.06, 0.08, 0.10, 0.12], "text": "Gölge kahramanlarının saldırısı ve hızı +%{0}"},
	"sky": {"name": "Gök", "color": Color("4f7fe0"), "size": 3, "rates": [0.04, 0.16, 0.21, 0.26], "text": "Rakip savunması −%{0}"},
	"wild": {"name": "Doğa", "color": Color("4fa04a"), "size": 3, "rates": [0.03, 0.13, 0.17, 0.21], "text": "Takım, canının %{0} kadarı kalkanla başlar"},
	"steel": {"name": "Çelik", "color": Color("7d8a9c"), "size": 3, "rates": [0.04, 0.16, 0.21, 0.26], "text": "Takım savunması +%{0}"},
}

## Auction snapshots carry hero names, so the lineages are keyed by name.
const MEMBERS := {
	"frost": ["Buz Kalesi", "Drogar", "Seraphine", "Buz Gölgesi", "Kristal Şifacı", "Kış Kraliçesi", "Kristal Fırtına"],
	"ember": ["Obsidyen Muhafız", "Kaya Titanı", "Alev Zırhı", "Kum Hançeri", "Fener Şifacısı", "Güneş Mızrağı", "Kül Bıçağı"],
	"light": ["Altın Muhafız", "Çan Muhafızı", "Şafak Azizesi", "Işık Serafı", "Altın Ozan", "Sancak Bekçisi", "Ay Rahibesi"],
	"shadow": ["Gölge Suikastçı", "Morvan", "Vandra", "Ruh Dokuyucu", "Kuzgun Hançer", "Gece Orağı", "Mor Hilal", "Mor Gölge", "Kan Büyücüsü"],
	"sky": ["Kael", "Yıldırım Hükümdarı", "Ay Cadısı", "Astral Kâhin", "Fırtına Çağıran", "Gök Çekici", "Yıldız Kraliçesi"],
	"wild": ["Kadim Koruyucu", "Eloren", "Sis Bilgesi", "Kök Dervişi", "Zehir Sarmaşığı", "Kadim Meşe"],
	"steel": ["Demir Sur", "Brunn", "Kuzey Baltası", "Kızıl Düellocu", "Kara Siper", "Demir Düellocu", "Taş Yumruk"],
}


## The lineage of a hero by name, or "" when it has none.
static func bond_of(hero_name: String) -> String:
	for id in MEMBERS:
		if hero_name in MEMBERS[id]:
			return id
	return ""


## Heroes per lineage in a team of {"name": ...} entries.
static func counts(team: Array) -> Dictionary:
	var out := {}
	for hero in team:
		if not hero is Dictionary:
			continue
		var id := bond_of(str(hero.get("name", "")))
		if id != "":
			out[id] = int(out.get(id, 0)) + 1
	return out


static func size_of(id: String) -> int:
	return int(BONDS.get(id, {}).get("size", 3))


## 0: no bonus, 1: small bonus (strong bonds with two), 2: full bonus.
static func tier(id: String, count: int) -> int:
	if count >= size_of(id):
		return 2
	return 1 if count >= 2 else 0


static func rate(id: String, count: int) -> float:
	if count < 2 or not BONDS.has(id):
		return 0.0
	var rates: Array = BONDS[id].rates
	return float(rates[mini(count, MAX_COUNT) - 2])


## "%11" for a bonus, as the website writes it. `boosted` adds the
## commander's ×1.25 for its own lineage.
static func percent(id: String, count: int, boosted: bool = false) -> String:
	var value := roundf(rate(id, count) * (COMMANDER_BOOST if boosted else 1.0) * 1000.0) / 10.0
	var text := str(int(value)) if is_equal_approx(value, roundf(value)) else str(value).replace(".", ",")
	return "%" + text


## "1/2" while a bond is not full yet; the bonus once it works in full.
static func count_label(id: String, count: int) -> String:
	return percent(id, count) if count >= size_of(id) else "%d/%d" % [count, size_of(id)]


static func effect_text(id: String, count: int, boosted: bool = false) -> String:
	return str(BONDS[id].text).replace("%{0}", percent(id, count, boosted))


## Bonds that work in this team, most heroes first: [{"id", "count"}].
static func active(team: Array) -> Array:
	var c := counts(team)
	var out: Array = []
	for id in ORDER:
		var n := int(c.get(id, 0))
		if tier(id, n) > 0:
			out.append({"id": id, "count": mini(n, MAX_COUNT)})
	out.sort_custom(func(a, b): return int(a.count) > int(b.count))
	return out


## What winning `card_name` would mean for the bonds, in the website's words.
static func offer_news(card_name: String, own: Array, rival: Array) -> String:
	var id := bond_of(card_name)
	if id == "":
		return ""
	var size := size_of(id)
	var next := int(counts(own).get(id, 0)) + 1
	var theirs := int(counts(rival).get(id, 0))
	if next == size:
		return "Bağını tamamlar!"
	if next > size and next <= MAX_COUNT:
		return "Bağını güçlendirir: %s" % percent(id, next)
	if next == 2 and size == 3:
		return "Bu bağdan 2. kahramanın olur"
	if theirs == size - 1:
		return "Rakibin bağını tamamlar!"
	return ""


## How the bonds move when `offer_name` joins and `out_name` leaves, growing
## bonds first: [{"id", "from", "to", "size", "tier_from", "tier_to"}].
## Same rules as swapBondChanges in public/series-choice.js.
static func swap_changes(team: Array, offer_name: String, out_name: String) -> Array:
	var before := counts(team)
	var after_team: Array = team.filter(func(h): return str(h.get("name", "")) != out_name)
	after_team.append({"name": offer_name})
	var after := counts(after_team)
	var out: Array = []
	for id in ORDER:
		var from := int(before.get(id, 0))
		var to := int(after.get(id, 0))
		if mini(from, MAX_COUNT) == mini(to, MAX_COUNT):
			continue
		out.append({"id": id, "from": from, "to": to, "size": size_of(id),
			"tier_from": tier(id, from), "tier_to": tier(id, to)})
	out.sort_custom(func(a, b): return int(a.to > a.from) > int(b.to > b.from))
	return out


## The website's words for swap_changes, e.g. "Kor 2/2 tamamlanır".
static func swap_text(changes: Array) -> String:
	if changes.is_empty():
		return "Bağlar değişmez"
	var parts: PackedStringArray = []
	for c in changes:
		var id: String = c.id
		var name: String = BONDS[id].name
		var head := "%s %d/%d" % [name, int(c.to), int(c.size)]
		var t_from := int(c.tier_from)
		var t_to := int(c.tier_to)
		var text := head
		if int(c.to) > int(c.from):
			if t_from == 2:
				text = "%s güçlenir: %s" % [name, percent(id, int(c.to))]
			elif t_to == 2:
				text = head + " tamamlanır"
			elif t_to == 1 and t_from == 0:
				text = head + " küçük bonus"
		elif t_to == 2:
			text = "%s zayıflar: %s" % [name, percent(id, int(c.to))]
		elif t_to < t_from:
			text = head + (", bonus gider" if t_to == 0 else ", tam bonus gider")
		parts.append(text)
	return " · ".join(parts)


## What taking `offer_name` would do for the team's bonds, as the website's
## series offer card says it.
static func offer_text(team: Array, offer_name: String) -> String:
	var id := bond_of(offer_name)
	if id == "":
		return "Bağı yok"
	var name: String = BONDS[id].name
	var have := int(counts(team).get(id, 0))
	var size := size_of(id)
	var next := mini(size, have + 1)
	if have >= MAX_COUNT:
		return name + " · bağ en güçlü halinde"
	if have >= size:
		return "%s güçlenir: %s" % [name, percent(id, have + 1)]
	var text := "%s %d/%d" % [name, next, size]
	if tier(id, next) > tier(id, have):
		text += " tamamlar" if next == size else " küçük bonus"
	return text
