# Hero Auction · combat field recordings

No film clips, soundtrack or music. Edited, time-scaled, layered, equalized
and mixed for the game. The four SwordClash takes are CC BY 4.0; all other inputs are [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
Original authors and sources below. The original recordings are not streamed at runtime.

## Medieval battle field recordings (CC BY 4.0)

- Y: SwordClash01–04 © Yap_Audio_Production ([A Scottish Podcast](https://scottishpodcast.com/)),
  recorded at a medieval battle reenactment. [01](https://freesound.org/people/Yap_Audio_Production/sounds/218996/),
  [02](https://freesound.org/people/Yap_Audio_Production/sounds/219001/),
  [03](https://freesound.org/people/Yap_Audio_Production/sounds/219000/),
  [04](https://freesound.org/people/Yap_Audio_Production/sounds/219003/).
  Used under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
  Trimmed, filtered, retimed and mixed with other recordings. Credits also embedded in the relevant MP3s.

## Other recordings (CC0)

Use the Freesound high quality MP3 preview of each item, saved as its numeric ID plus .mp3:
- V: [DeadVDI — Vikings in battle, practice by Danish reenactors](https://freesound.org/people/DeadVDI/sounds/376646/)
- S: [marchelonia — Sword hitting a shield](https://freesound.org/people/marchelonia/sounds/588277/)
- B: JoeDinesSound — [English longbow shot](https://freesound.org/people/JoeDinesSound/sounds/534940/) and [arrow into wood](https://freesound.org/people/JoeDinesSound/sounds/534956/)
- A: [Ali_6868 — Arrow Impact 4](https://freesound.org/people/Ali_6868/sounds/384911/) and [Introspectral — Burning arrow 04](https://freesound.org/people/Introspectral/sounds/262474/)
- F: [hnhnh — fire whoosh](https://freesound.org/people/hnhnh/sounds/244926/) and [samararaine — bonfire](https://freesound.org/people/samararaine/sounds/186374/)
- T: [cognito perceptu — thunder sharp dry crack 2](https://freesound.org/people/cognito%20perceptu/sounds/721072/) and [JPBILLINGSLEYJR — Loud Thunderclap](https://freesound.org/people/JPBILLINGSLEYJR/sounds/570351/)
- W: [yurkobb — Water drops](https://freesound.org/people/yurkobb/sounds/181890/)
- B2: JoeDinesSound — [bow](https://freesound.org/people/JoeDinesSound/sounds/534941/), [target](https://freesound.org/people/JoeDinesSound/sounds/534945/) and [fabric target](https://freesound.org/people/JoeDinesSound/sounds/534949/)
- K: Ali_6868 — knight with chainmail stepping on gravel, [left](https://freesound.org/people/Ali_6868/sounds/384881/) and [right](https://freesound.org/people/Ali_6868/sounds/384886/)
- D: [Thimblerig — Sword Training 1](https://freesound.org/people/Thimblerig/sounds/501720/) (mix with dirt steps by ABouch and sword effects by Christopherderp)
- L: [GeorgeHopkins — flag.wav](https://freesound.org/people/GeorgeHopkins/sounds/448975/)

Additional CC0 effects from [Open Game SFX Index](https://github.com/Mcamento8/open-game-sfx-index/tree/34bbe8b525b5ceff3804915ea745532af11f6055/audio), with original filenames:
- H: [qubodup / independent.nu — Hits and Punches](https://opengameart.org/content/37-hitspunches), hit01, 02, 05, 08, 12, 14, 17, 21, 27 and 30 (.mp3.flac).
- G: [TinyWorlds — Different Steps](https://opengameart.org/content/different-steps-on-wood-stone-leaves-gravel-and-mud), gravel.ogg and leaves01.ogg.
- R: [artisticdude — RPG Sound Pack](https://opengameart.org/content/rpg-sound-pack), cloth.wav and cloth-heavy.wav.
- M: [Ogrebane — Battle sound effects](https://opengameart.org/content/battle-sound-effects), swish_2.wav.

## Rebuild

Place the above files together in a flat directory. With Python, NumPy, SciPy and FFmpeg:
`python3 tools/build-arena-field-sfx.py SOURCE_DIR public/audio/sfx`.
Earlier build scripts refer to retired versions of the sound pack.

| File | Recording groups |
| --- | --- |
| arrow-1.mp3 | B A G |
| arrow-2.mp3 | A G |
| arrow-3.mp3 | B2 G |
| blade-1.mp3 | V Y H R G |
| blade-2.mp3 | V Y H R G |
| blade-3.mp3 | V Y H R G |
| blade-4.mp3 | V Y H R G |
| bow-1.mp3 | B R |
| bow-2.mp3 | B2 R |
| cast-1.mp3 | W F |
| cast-2.mp3 | W F |
| cast-3.mp3 | W F |
| charge-1.mp3 | R F |
| critical-1.mp3 | V Y T G |
| critical-2.mp3 | V Y T G |
| dagger-1.mp3 | V H G |
| dagger-2.mp3 | V H G |
| dagger-3.mp3 | V H G |
| fall-1.mp3 | K R H G |
| finale-1.mp3 | H V Y T G |
| hammer-1.mp3 | V H T G |
| hammer-2.mp3 | V H T G |
| hammer-3.mp3 | V H T G |
| heal-1.mp3 | W R |
| heal-2.mp3 | W R |
| light-1.mp3 | A W F |
| light-2.mp3 | A W F |
| lightning-1.mp3 | T V |
| lightning-2.mp3 | T V |
| magic-1.mp3 | F T |
| magic-2.mp3 | F T |
| magic-3.mp3 | F T |
| rally-1.mp3 | K D Y V G |
| shield-1.mp3 | V Y S H R |
| shield-2.mp3 | V Y S H R |
| shield-3.mp3 | Y H V K R |
| swing-1.mp3 | K R M G |
| swing-2.mp3 | K R M G |
| victory-1.mp3 | L R F T |
