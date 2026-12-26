# Hero signatures

Before this change the 50 heroes shared 21 ability patterns, and several heroes had word-for-word identical ability text (for example Demir Düellocu and Kadim Koruyucu, or Mor Hilal and Güneş Mızrağı).

Every hero now keeps its old special and gains one small extra effect, its signature, on the same special action. The card shows it after "İmza:" (English: "Signature:"). No two heroes share both the same special and the same signature, and no two active descriptions are identical (`tests/hero-ability-roster-regression.test.mjs`).

## Mechanics

`public/hero-signature.js` defines 14 signature kinds. Each one reuses an existing battle primitive, so arena, replay, battle log and summaries already show it:

| Kind | Effect | Event |
|---|---|---|
| selfShield / allyShield / frontShield | shield from own defense to self, the lowest-health-ratio ally, or other front-row allies | `shield` |
| selfHeal / allyHeal / teamHeal | heal self (max HP), the most injured ally (own attack) or every injured ally (their max HP) | `heal` |
| targetSunder / frontSunder / weakestSunder | permanent defense loss on the hit target, every front-row enemy, or the lowest-health-ratio enemy | `armor-break` |
| targetWeaken / allWeaken / strongestWeaken | permanent attack loss on the hit target, every enemy, or the highest-attack enemy | `weaken` |
| selfHaste / teamHaste | speed gain for self or every ally (cap 150) | `haste` |

Every signature event carries `signature:<kind>`. It is applied once, right after the hero's own special action, only while the hero is alive and the battle is not over, and never on a stunned (skipped) action. The automatic battle (`battle-engine.js`) and the live arena (`commander-basic-turn-session.js`) call the same function. Target-only kinds are refused for supports, whose heal has no enemy target. Amounts are validated from the trusted roster like every other ability parameter.

## Balance

Old specials and passives are unchanged. Signature amounts were tuned with 200,000 random five-against-five automatic battles at each hero's catalogue power (random heroes, first two in front). Because every hero gains a signature, the comparison is each hero's win rate change against the old roster: every hero stays within 0.65 percentage points (sampling noise is about 0.25). Average battle length moved from 6.97 to 7.07 rounds.

## Per hero

| Kahraman | Bağ | Rol | Eski özel yetenek (aynen kalır) | Yeni imza etkisi | Kazanma oranı farkı (puan) |
|---|---|---|---|---|---|
| Obsidyen Muhafız | Kor | Tank | Kendi savunmasından kendine %27, diğer ön safa +%6 kalkan (tükenene dek) | hedef SAV −%13 | −0.60 |
| Demir Sur | Çelik | Tank | Kendi savunmasından kendine %18, diğer ön safa +%5 kalkan (tükenene dek) | zayıf müttefike SAV × %8 kalkan | +0.21 |
| Kaya Titanı | Kor | Tank | Kendi savunmasından kendine %22, diğer ön safa +%6 kalkan (tükenene dek) | ön saf düşman SAV −%4 | −0.06 |
| Buz Kalesi | Buz | Tank | Kendi savunmasından kendine %24, diğer ön safa +%6 kalkan (tükenene dek) | hedef SAL −%8 | −0.24 |
| Gölge Suikastçı | Gölge | Suikastçı | Bu vuruşta hedefin savunmasını %45 deler | kendine SAV × %15 kalkan | −0.17 |
| Altın Muhafız | Işık | Tank | Kendi savunmasından kendine %27, diğer ön safa +%7 kalkan (tükenene dek) | yaralılara azami can × %2 şifa | +0.38 |
| Alev Zırhı | Kor | Savaşçı | Vuruş hasarı +%10; hedefin sonraki hareketini sona erteler | kendine SAV × %10 kalkan | +0.27 |
| Kadim Koruyucu | Doğa | Savaşçı | Vuruş sonrası hedef savunması −%15, kalıcı | zayıf müttefike SAV × %8 kalkan | +0.15 |
| Morvan | Gölge | Enerji | Diğer her düşmana ana vuruşun ham hasarı × %27 hasar | en yaralı düşman SAV −%12 | −0.33 |
| Brunn | Çelik | Tank | Kendi savunmasından kendine %20, diğer ön safa +%6 kalkan (tükenene dek) | kendine azami can × %4 şifa | +0.10 |
| Drogar | Buz | Tank | Kendi savunmasından kendine %28, diğer ön safa +%6 kalkan (tükenene dek) | tüm düşman SAL −%1,5 | +0.37 |
| Vandra | Gölge | Suikastçı | Bu vuruşta hedefin savunmasını %45 deler | kendine azami can × %8 şifa | −0.32 |
| Eloren | Doğa | Savaşçı | Vuruş sonrası hedef savunması −%15, kalıcı | kendi hızı +6 (tavan 150) | −0.14 |
| Kael | Gök | Savaşçı | Vuruş hasarı +%12; hedefin sonraki hareketini sona erteler | hedef SAV −%11 | −0.35 |
| Seraphine | Buz | Destek | En düşük can oranlı müttefike kendi saldırısı × %52 şifa, savunması × %28 kalkan | tüm düşman SAL −%2 | +0.30 |
| Yıldırım Hükümdarı | Gök | Enerji | Diğer her düşmana ana vuruşun ham hasarı × %27 hasar | kendi hızı +7 (tavan 150) | −0.19 |
| Kum Hançeri | Kor | Suikastçı | Bu vuruşta hedefin savunmasını %35 deler | hedef SAL −%6 | −0.32 |
| Kuzey Baltası | Çelik | Savaşçı | Vuruş sonrası hedef savunması −%15, kalıcı | ön saf düşman SAV −%3 | −0.04 |
| Kızıl Düellocu | Çelik | Savaşçı | Ana vuruşun can hasarı × %18 kendine şifa | kendi hızı +4 (tavan 150) | −0.18 |
| Fener Şifacısı | Kor | Destek | Can oranı en düşük yaralı müttefike kendi saldırısı × %52 şifa | en güçlü düşman SAL −%5 | +0.13 |
| Çan Muhafızı | Işık | Tank | Kendi savunmasından kendine %21, diğer ön safa +%6 kalkan (tükenene dek) | takım hızı +3 (tavan 150) | +0.49 |
| Şafak Azizesi | Işık | Destek | Can oranı en düşük yaralı müttefike kendi saldırısı × %58 şifa | yaralılara azami can × %2 şifa | +0.32 |
| Ay Cadısı | Gök | Enerji | Vuruş sonrası hedef saldırısı −%14, kalıcı | en yaralı düşman SAV −%10 | −0.35 |
| Kara Siper | Çelik | Tank | Kendi savunmasından kendine %21, diğer ön safa +%6 kalkan (tükenene dek) | en güçlü düşman SAL −%6 | +0.45 |
| Ruh Dokuyucu | Gölge | Destek | Can oranı en düşük yaralı müttefike kendi saldırısı × %64 şifa | tüm düşman SAL −%1,5 | +0.60 |
| Kuzgun Hançer | Gölge | Suikastçı | Bu vuruşta hedefin savunmasını %40 deler | en yaralı düşman SAV −%14 | −0.63 |
| Astral Kâhin | Gök | Enerji | Diğer her düşmana ana vuruşun ham hasarı × %27 hasar | en güçlü düşman SAL −%5 | −0.07 |
| Sis Bilgesi | Doğa | Enerji | Vuruş sonrası hedef saldırısı −%12, kalıcı | zayıf müttefike SAV × %8 kalkan | +0.11 |
| Kök Dervişi | Doğa | Destek | Can oranı en düşük yaralı müttefike kendi saldırısı × %58 şifa | ön saf müttefiklere SAV × %6 kalkan | +0.04 |
| Güneş Mızrağı | Kor | Savaşçı | Bu vuruşta hedefin savunmasını %45 deler | hedef SAV −%12 | −0.43 |
| Işık Serafı | Işık | Destek | Can oranı en düşük yaralı müttefike kendi saldırısı × %64 şifa | zayıf müttefike SAV × %7 kalkan | −0.09 |
| Buz Gölgesi | Buz | Suikastçı | Vuruş sonrası hedef saldırısı −%12, kalıcı | kendine SAV × %12 kalkan | −0.25 |
| Gece Orağı | Gölge | Suikastçı | Vuruş sonrası canı %12 altındaki hedefi bitirir | kendine azami can × %8 şifa | −0.20 |
| Zehir Sarmaşığı | Doğa | Suikastçı | Vuruş sonrası hedef saldırısı −%12, kalıcı | en yaralı müttefike SAL × %12 şifa | +0.19 |
| Kristal Şifacı | Buz | Destek | Can oranı en düşük yaralı müttefike kendi saldırısı × %58 şifa | kendine SAV × %12 kalkan | +0.15 |
| Demir Düellocu | Çelik | Savaşçı | Vuruş sonrası hedef savunması −%15, kalıcı | hedef SAL −%6 | +0.23 |
| Fırtına Çağıran | Gök | Enerji | Diğer her düşmana ana vuruşun ham hasarı × %27 hasar | takım hızı +2 (tavan 150) | −0.33 |
| Altın Ozan | Işık | Destek | Can oranı en düşük yaralı müttefike kendi saldırısı × %58 şifa | takım hızı +3 (tavan 150) | +0.24 |
| Kadim Meşe | Doğa | Tank | Kendi savunmasından kendine %23, diğer ön safa +%6 kalkan (tükenene dek) | en yaralı müttefike SAL × %9 şifa | +0.30 |
| Mor Hilal | Gölge | Suikastçı | Bu vuruşta hedefin savunmasını %45 deler | en güçlü düşman SAL −%9 | −0.06 |
| Taş Yumruk | Çelik | Savaşçı | Vuruş sonrası hedef savunması −%12, kalıcı | kendine SAV × %10 kalkan | +0.21 |
| Kış Kraliçesi | Buz | Enerji | Diğer her düşmana ana vuruşun ham hasarı × %30 hasar | tüm düşman SAL −%2 | +0.42 |
| Gök Çekici | Gök | Savaşçı | Vuruş sonrası hedef savunması −%18, kalıcı | tüm düşman SAL −%1,5 | +0.48 |
| Mor Gölge | Gölge | Suikastçı | Ana vuruşun can hasarı × %18 kendine şifa | en güçlü düşman SAL −%8 | −0.24 |
| Sancak Bekçisi | Işık | Destek | En düşük can oranlı müttefike kendi saldırısı × %48 şifa, savunması × %20 kalkan | takım hızı +3 (tavan 150) | +0.12 |
| Kül Bıçağı | Kor | Suikastçı | Hız +8 (tavan 150); sonraki turda etkili | hedef SAL −%5 | −0.29 |
| Kan Büyücüsü | Gölge | Enerji | Ana vuruşun can hasarı × %18 kendine şifa | en yaralı müttefike SAL × %10 şifa | +0.36 |
| Ay Rahibesi | Işık | Destek | Can oranı en düşük yaralı müttefike kendi saldırısı × %58 şifa | ön saf düşman SAV −%4 | −0.33 |
| Yıldız Kraliçesi | Gök | Enerji | Diğer her düşmana ana vuruşun ham hasarı × %30 hasar | ön saf düşman SAV −%6 | −0.22 |
| Kristal Fırtına | Buz | Enerji | Diğer her düşmana ana vuruşun ham hasarı × %27 hasar | kendine SAV × %10 kalkan | −0.17 |
