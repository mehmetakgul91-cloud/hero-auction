# Combat sound credits

## Weapon takes

These takes are mixed from recordings by **Kenney** (www.kenney.nl), released
under **Creative Commons Zero (CC0 1.0)**:
http://creativecommons.org/publicdomain/zero/1.0/

The licence was checked in the `License.txt` file shipped inside each pack
(26 Dec 2026). Credit is not required; it is given here as thanks.

| Pack | Version | Licence |
| --- | --- | --- |
| Impact Sounds | 1.0 (19-12-2019) | CC0 1.0 |
| RPG Audio | as downloaded 26 Dec 2026 | CC0 1.0 |

Each take below layers two or three of the pack's files, aligned on their first
transient, trimmed, faded out, levelled per attack kind and peak-limited to
about -1.5 dBFS (mono MP3, 80 kbps).

| File | Used for | Source files |
| --- | --- | --- |
| blade-1.mp3 | sword and blade hits | RPG Audio `knifeSlice` + Impact `impactPunch_medium_000` |
| blade-2.mp3 | sword and blade hits | RPG Audio `knifeSlice2` + Impact `impactPunch_medium_001` |
| blade-3.mp3 | sword and blade hits | RPG Audio `chop` + Impact `impactPunch_medium_003`, `impactMetal_light_000` |
| dagger-1.mp3 | dagger stabs | RPG Audio `knifeSlice2`, `cloth4` + Impact `impactSoft_heavy_004` (slowed) |
| dagger-2.mp3 | dagger stabs | RPG Audio `knifeSlice2`, `dropLeather` + Impact `impactSoft_heavy_002` (slowed) |
| dagger-3.mp3 | dagger stabs | RPG Audio `knifeSlice`, `cloth2` + Impact `impactSoft_heavy_003` (slowed) |
| hammer-1.mp3 | heavy blunt hits | Impact `impactSoft_heavy_000`, `impactPunch_heavy_000` (slowed), `impactPlate_heavy_000` + RPG Audio `dropLeather` |
| hammer-2.mp3 | heavy blunt hits | Impact `impactSoft_heavy_002`, `impactPunch_heavy_001` (slowed), `impactPlate_heavy_001` + RPG Audio `dropLeather` |
| hammer-3.mp3 | heavy blunt hits | Impact `impactSoft_heavy_003`, `impactPunch_heavy_002` (slowed), `impactMetal_heavy_001` + RPG Audio `cloth3` |
| arrow-1.mp3 | arrow hits | Impact `impactSoft_heavy_004` (slowed) + RPG Audio `clothBelt`, `cloth4` |
| arrow-2.mp3 | arrow hits | Impact `impactSoft_heavy_001` (slowed) + RPG Audio `clothBelt2` |
| critical-1.mp3 | extra layer on critical and special hits | Impact `impactSoft_heavy_000`, `impactPunch_heavy_003` (slowed), `impactPlate_heavy_000` + RPG Audio `dropLeather`, `knifeSlice2` |
| critical-2.mp3 | extra layer on critical and special hits | Impact `impactSoft_heavy_001`, `impactPunch_heavy_004` (slowed), `impactMetal_heavy_000` + RPG Audio `dropLeather`, `chop` |

Non-sword hits are slowed slightly for weight, gently saturated so phone
speakers can play the thud, and cut around 560 Hz so they do not sound like a
knock on a door. `tools/build-arena-hit-sounds.py` rebuilds every take.

## Spell, heal, shield and cast takes

These are mixed from recordings released under **CC0 1.0**:

| Pack | Author | Where | Licence |
| --- | --- | --- | --- |
| 150 Combat Sound Effects, folder `04_magic_spells` | untamedpixels (compiled from lentikula's *Basic Spell Impacts* and *Healing Spell Impacts*, CoMiGo's *Bleeps and Bloops* and others) | https://opengameart.org/content/150-combat-sound-effects | CC0 1.0 |
| Skill hit | pauliuw | https://opengameart.org/content/skill-hit | CC0 1.0 |
| Impact Sounds | Kenney | www.kenney.nl | CC0 1.0 |

The licence was checked on 26 Dec 2026 in the `LICENSES.txt` file shipped
inside *150 Combat Sound Effects*, which lists every original source with
CC0 1.0 (the `_s06`, `_s07`, `_s08` and `_s01` ending of each file names its
source). *Skill hit* was taken from the zuujis-cc0 mirror of OpenGameArt's CC0
entries (github.com/zuujis-cc0/opengameart-sound-effect-12), which lists it as
CC0 1.0. Credit is not required; it is given here as thanks.

Each impact layer is cut so its first transient lands at the moment of
contact, then levelled per kind, faded out and peak-limited to about
-1.5 dBFS (mono MP3, 64 kbps). The cast takes are the swell that rises
before a recorded impact, played as the spell leaves the caster.

| File | Used for | Source files |
| --- | --- | --- |
| magic-1.mp3 | mage bolts | 150 Combat `Fire Spell Impact 3_s06` + Kenney `impactSoft_heavy_000` (slowed) |
| magic-2.mp3 | mage bolts | 150 Combat `Fire Spell Impact 4_s06` + Kenney `impactSoft_heavy_002` (slowed) |
| magic-3.mp3 | mage bolts | 150 Combat `Fire Spell Impact 5_s06` + Kenney `impactSoft_heavy_003` (slowed) |
| lightning-1.mp3 | lightning | 150 Combat `HeavyZap_s01`, `Lightning Spell Impact 3_s06` + Kenney `impactSoft_heavy_001` (slowed) |
| lightning-2.mp3 | lightning | 150 Combat `ElectroZap_s01`, `Lightning Spell Impact 1_s06` + Kenney `impactSoft_heavy_004` (slowed) |
| light-1.mp3 | support and healer attacks | 150 Combat `Healing Spell Impact 10_s08` + Skill hit `skill_hit` |
| light-2.mp3 | support and healer attacks | 150 Combat `Healing Spell Impact 4_s08` + Skill hit `skill_hit` (slowed) |
| heal-1.mp3 | heals | 150 Combat `Healing Spell Impact 2_s08` |
| heal-2.mp3 | heals | 150 Combat `Healing Spell impact 8_s08` |
| shield-1.mp3 | shields | 150 Combat `Ice Spell Impact 5_s06` + Kenney `impactPlate_medium_000` |
| shield-2.mp3 | shields | 150 Combat `Healing Spell Impact 9_s08` + Kenney `impactPlate_medium_002` |
| cast-1.mp3 | spell leaving the caster | 150 Combat `Fire Spell Impact 1_s06` (swell before the impact) |
| cast-2.mp3 | spell leaving the caster | 150 Combat `Wind Spell Impact 4_s07` (swell before the impact) |
| cast-3.mp3 | spell leaving the caster | 150 Combat `Lightning Spell Impact 2_s06` (swell before the impact) |

`tools/build-arena-spell-sounds.py` rebuilds every spell take.

The remaining files (charge, fall, finale, victory) are the game's own
original sounds.
