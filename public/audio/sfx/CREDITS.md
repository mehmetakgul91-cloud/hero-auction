# Combat sound credits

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

All other files in this folder (magic, lightning, light, heal, shield, charge,
fall, finale, victory) are the game's own original sounds.
