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
