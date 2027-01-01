extends RefCounted
## Series rules as the app shows them. The numbers are the game's own, copied
## from public/series-rules.js (main at 0c75746); the server owns every offer,
## timer and result, so nothing here decides a match. Keep both in step.

const LENGTHS := [1, 3, 5, 7]
const DEFAULT_LENGTH := 3
## Online duels are always three battles, as on the website, so players on
## both find each other.
const DUEL_LENGTH := 3
const STAR_BONUS := 0.20
const MAX_STARS := 2
const CHOICE_MS := 30000
const BASE_GOLD := {1: 100, 3: 200, 5: 300, 7: 400}
const GOLD_FACTOR := {"easy": 1.0, "medium": 1.25, "hard": 1.75, "online": 1.2}
## Chances per 10,000.
const DUST_CHANCE := {1: 0, 3: 3000, 5: 5000, 7: 7500}
const DIAMOND_CHANCE := {1: 0, 3: 0, 5: 1000, 7: 2000}


static func normalize(value, fallback: int = DEFAULT_LENGTH) -> int:
	var n := int(value) if (value is int or value is float) else -1
	return n if n in LENGTHS else fallback


static func wins_needed(length: int) -> int:
	return int(normalize(length) / 2) + 1


static func clamp_stars(stars) -> int:
	return clampi(int(stars) if (stars is int or stars is float) else 0, 0, MAX_STARS)


static func star_multiplier(stars) -> float:
	return 1.0 + STAR_BONUS * clamp_stars(stars)


## Gold the series winner gets in total.
static func gold(length: int, kind: String) -> int:
	return int(roundf(BASE_GOLD[normalize(length)] * float(GOLD_FACTOR.get(kind, 1.0))))


## Extra gold on top of the one-battle reward.
static func bonus_gold(length: int, kind: String) -> int:
	return gold(length, kind) - gold(1, kind)


## " · şansla büyü tozu" and the like, as the website writes it.
static func chance_text(length: int) -> String:
	if int(DIAMOND_CHANCE.get(length, 0)) > 0:
		return " · şansla büyü tozu ve elmas"
	if int(DUST_CHANCE.get(length, 0)) > 0:
		return " · şansla büyü tozu"
	return ""


## HP, attack and defense before and after one more star, on the same base
## as the website ([2, 1, 1] × power). Empty when no star can be added.
static func star_comparison(power, stars) -> Dictionary:
	var p := float(power) if (power is int or power is float) else 0.0
	var tier := clamp_stars(stars)
	if p <= 0.0 or tier >= MAX_STARS:
		return {}
	var at := func(n: int) -> Array:
		return [2, 1, 1].map(func(f): return int(roundf(p * f * star_multiplier(n))))
	return {"before": at.call(tier), "after": at.call(tier + 1)}
