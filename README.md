# Hero Auction

50 özgün kahramanla açık artırma ve beşe beş arena oyunu. İki oyuncu 20 krediyle 10 kart için yarışır, ardından dizilişini seçer. Canlı savaş ve komutan becerileri sunucu tarafından yürütülür. Bilgisayara karşı, özel oda, eşleştirme ve rövanş desteklenir.

## Çalıştırma

Node.js 18 veya üzeri gerekir. `npm install` ve `npm start` komutlarından sonra `http://localhost:3000` açılır. Kalıcı hesap, altın ve komutan verileri için `DATABASE_URL`, Google oturumu için mevcut OAuth yapılandırması kullanılır.

## Yapı

- `server.js`: HTTP/SSE, odalar, hesaplar ve PostgreSQL bağlantısı.
- `battle-engine.js`, `battle-roster.json`: savaş kuralları ve 50 özgün kahraman.
- `public/app.js`: ana oyun arayüzü.
- `public/battle-preview.js`, `public/battle-preview.css`: aktif arena, diziliş ve savaş efektleri.
- `crazygames-build.js`, `public/platform.js`, `crazygames-auth.js`: `/crazygames/` sürümü ve platform hesabı doğrulaması.
- `docs/crazygames-submission.md`: CrazyGames başvuru notları.

## Kontroller

`node --test *.test.js tests/*.test.* test/*.test.js` savaş, hesap, komutan ve platform kontrollerini çalıştırır. `npm run audit:strict` aktif kahraman görsellerini ve güçlerini denetler.

## Kalkan hasarı

Kalkan, mevcut savunma/hasar hesaplamasından sonraki her vuruşun en fazla %70’ini emer: `min(mevcut kalkan, floor(hasar × 7 / 10))`. Kalan hasar candan düşer; can kaybı kalan canla sınırlıdır. Örneğin 50 kalkan + 50 hasar → 35 emilim, 15 can kaybı, 15 kalan kalkan; 20 kalkan + 50 hasar → 20 emilim, 30 can kaybı. Tam sayı emilim aşağı yuvarlanır (1 hasarda 0, 2 hasarda 1, 90 hasarda 63).

Kalkan kazanımı/yenilenmesi ve birikimi değişmez; yeni bir başlangıç veya toplam kalkan tavanı yoktur. Komutan, normal/özel ve alan saldırıları aynı hesabı kullanır. Zırh delme, infaz, can çalma ve dikenlerin mevcut özel kuralları korunur. Tamamlanmış savaşların kayıtlı hasar/kalkan görüntüleri yeniden hesaplanmaz; aynı tohumla yeni simülasyon yeni kuralı uygular.

## Arena hazırlığı

Açık artırmada edinilen beş kahraman, kendi ön/arka saf tercihine (kahramanın kayıtlı saf bonuslarına) göre tahtaya otomatik yerleşir. Oyuncu **Ön saf / Arka saf** düğmeleriyle safı değiştirir. Aynı saftaki iki kahramana art arda dokunmak yerlerini değiştirir; rol kahramanla birlikte taşınır. Başka saftaki bir kahramana dokunmak yeni seçim yapar, saflar arasında takas yapmaz. Saf düğmesi tek başına kahraman sırasını değiştirmez. Mevcut kurallarda iki safın her biri sıfır ile beş kahraman içerebilir.

Yeni savaş tam **2 ön + 3 arka** dizilişle başlıyorsa arka safın ortasındaki kahramanın başlangıç savunması **%15 artırılır** ve en yakın tam sayıya yuvarlanır. Bu bonus savaş boyunca sürer; ölümler ve diriltme bonusu kaldırmaz veya tekrar uygulamaz. Kahraman normal saf öncelikleriyle otomatik hedeflenebilir. Av Emri, komutan ve alan hasarı formülleri değişmez. Ayrıntılar: [merkez savunması](docs/center-protection.md).

Yeni savaşta suikastçıların saf, kredi, komutan ve savaş başı pasiflerinden sonra hesaplanan başlangıç saldırısı **%27 artırılır**, sonuç en yakın tam sayıya yuvarlanır. Yeni savaşta suikastçılar arka saftaki hedefin %15 siper indirimini de yok sayar (`rearStrike`); önceden başlamış savaşlar eski kuralla biter. Kart gücü, savunma, can, hız ve diğer roller değişmez. Mevcut savaş görüntüleri yeniden hesaplanmaz; tur geçişi veya diriltme aynı bonusu tekrar uygulamaz. Hazırlık ekranı aynı motoru kullandığı için bu saldırı artışını gösterir.

Saf tercihleri maç ve oyuncuya özel taslak olarak sunucuda saklanır; yenilemede korunur, rövanşta yeni kadro için yeniden oluşturulur. Henüz sunucuya ulaşmayan değişiklik aynı sekmede maç/kadro anahtarıyla saklanır ve yeniden gönderilir. Web ve CrazyGames tarayıcı kayıtları ayrıdır; hesapta kayıtlı komutan/diziliş verilerine toplu dönüşüm uygulanmaz.

Otomatik yerleşim **Hazırım** sayılmaz. Güncel web arayüzünde saf düzeni ve komutan aynı hazırlık ekranında seçilir; tek **Hazırım** isteği ikisini birlikte onaylar. Komutan seçmeden veya süre dolduğu için otomatik onay verilmez. İki diziliş ve iki komutan onaylanmadan savaş başlamaz. Eski iki aşamalı istemcilerin diziliş ve komutan onayları desteklenmeye devam eder. Sunucu beş farklı kahramanı, değiştirilemeyen gerçek rollerini ve saf değerlerini doğrular. Onaylanmış diziliş ve eski maça ait istekler değişiklik kabul etmez.

## Komutan seçimi ve değişimi

Komutan seçimi girişte zorunlu değildir. Her maçta arena hazırlığında, savaşa geçmeden komutan seçilir. Komutan menüsündeki seçim ve değişimler de ücretsizdir; gelişim seviyeleri korunur. Menüde zaten tercih edilen komutana geçiş reddedilir; maç içi aynı seçim isteğinin tekrar gönderilmesi güvenle mevcut onayı döndürür. Gelişim fiyatları değişmez; aşağıdaki güncel ekonomi bölümüne bak.

Maç seçimi hesap tercihini değiştirmez; ilk profili olmayan hesapta ilk seçim sıfır seviyeli profili oluşturur. Kazanılmış seviyeler seçim anında maça kopyalanır, sonraki menü değişimi veya geliştirme bu savaşı etkilemez. Rövanşta yeni seçim gerekir. Seçim ekranı, aynı savaş hazırlama motoruyla dört komutanın başlangıç saldırı/savunma/can/hızını ve kahraman farklarını hesaplar. Birleşik ekranda komutan katkısı ayrı saldırı, savunma ve can farklarıyla gösterilir; farklı birimler tek savaş gücü puanı gibi toplanmaz. Ayrıntılarda takım ve kahramanların başlangıç değerleri bulunur. Aktif beceriler ve kullanım zamanı bu başlangıç istatistiklerine eklenmez. Sıfır seviyede başlangıç değerlerinin aynı olması normaldir.

İstemci sözleşmesi: `/api/info` içindeki `matchCommanderSelection:1` yeni akışı bildirir; `/api/commander/get` yanıtındaki `changeCost:0` ücretsiz menü değişimini doğrular. `/api/battle-auction-team` her zaman oyuncuya ait `commanderSelection` hazırlık durumunu taşır. Diziliş onayından sonra `/api/battle-auction-commanders` ile karşılaştırma okunur, `/api/battle-auction-commander` ile güncel maç kimliği ve oturumla seçim onaylanır. Yeni native her API isteğinde `X-Hero-Match-Commander-Selection: 1` ve uygulamaya özel User-Agent gönderir; web hazırlık isteklerinde `matchCommanderSelection:1` bildirir. Bir koltuk yeni akışı bildirdikten sonra yeteneği düşürülemez; aynı koltuk rövanşlarında korunur.

Birleşik hazırlık API sözleşmesi (geriye uyumlu):

- `POST /api/battle-auction-commanders`: `{code, token, matchKey, formation:{positions, lanes, roles}}` ile henüz onaylanmamış yerel taslağı karşılaştırır. Taslağı kaydetmez veya onaylamaz; hesap profili oluşturmaz. `baseline`, dört `options`, `selection`, komutan `ready` durumları, `started` ve karşılaştırılan `preparation` döner. `preparation` maç anahtarını ve diziliş onay durumunu da içerir. Diziliş daha önce onaylandıysa gönderilen eski saf tercihi yerine kilitli diziliş karşılaştırılır. GET sürümü eski diziliş-onayı koşulunu korur.
- `POST /api/battle-auction-commander`: mevcut `{code, token, authToken, matchKey, commanderId}` gövdesine isteğe bağlı `formation:{positions, lanes, roles}` eklenir. Eklendiğinde iki onay birlikte uygulanır. Seviyeler yalnız sunucudaki hesaptan okunur; istemci seviyeleri/istatistikleri kullanılmaz. Birleşik onay yanıtı mevcut savaş hazırlık alanlarına ek olarak yetkili `preparation` içerir. `formation` yoksa eski iki aşamalı akış ve yanıt biçimi korunur.
- Aynı maç/diziliş/komutan isteği güvenle tekrarlanabilir. Onaylanmış dizilişi veya komutanı değiştiren istek 409 döner. Geçersiz kadro, rol veya saf 400 döner. Profil okuması başarısız olursa yeni diziliş onayı yapılmaz. Asenkron okumalar maç/oda/koltuk kimliğini yeniden doğrular; iptal ve hareketsizlik işlemleri devam eden hazırlık isteğini bekler. Karşılaştırma gerçek savaş hazırlama motorunu kullanır, rakibin gizli komutanını içermez.

Geçici eski Android uyumluluğu: yalnız tam `okhttp/4.12.0` taşıma izi, Origin/Sec-Fetch ve yetenek bildirimi bulunmayan isteklerde, onaylanmış dizilişten sonra oyuncunun mevcut kayıtlı komutanı ve seviyeleri maça kopyalanır. Bu iz uygulama kimliği veya yetki doğrulaması değildir; mevcut oda/hesap doğrulamaları korunur. Bilinmeyen istemciler ve bozuk/sıfır yetenek bildirimi yeni seçim akışında kalır. Kayıtlı profil yoksa anlaşılır hata döner, varsayılan profil oluşturulmaz. Karma maçta diğer oyuncunun seçimi atlanmaz. Seçim bekleyen eski maça yeniden bağlanma desteklenir; savaş başlamadan yeni istemciye geçilirse yalnız otomatik eski seçim kaldırılır. Başlamış savaş veya açıkça onaylanmış seçim değiştirilmez.

## Güncel gelişim ve elmas hazırlığı (25 Ekim 2026)

Komutan ekranında dört bağımsız gelişim dalı seçilir; sıkıştırılmış bağlantılı
seviye yolu mevcut ve sıradaki seviyeyi gösterir. Dal seçimi harcama yapmaz.
Yalnız seçilen komutanın dalı, ilgili kahraman türlerine seviye başına %0,5
bonus verir (en fazla 40 seviye / %20). Saldırı komutanı savaşçı/suikastçı
saldırısını, büyü komutanı enerji kahramanı saldırısını, savunma komutanı tank
savunmasını mevcut değer üzerinden çarpar: 50 × 1,15 = 57,5. Destek komutanı
saldırıyı veya canı değiştirmeden şifa oranına yüzde puanı ekler: %40 + 15 = %55.
Şifa+kalkan kahramanlarında yalnız şifa oranı değişir, kalkan oranı sabit kalır. Diğer dallar bu maçta bonus vermez;
kayıtlı seviyeleri korunur ve kendi komutanı seçildiğinde yeniden etkinleşir.
Geliştirme satın alma sınırları ana dalda 40, diğer dallarda 20 olarak korunur. Sonraki gerçek sınıf/beceri/dolum
etkileri ve sunucunun ücreti birlikte görünür.

- Altın: hedef seviye `L` için `ceil(200 × 1,2^(L−1))`; ilk fiyatlar 200, 240,
  288, 346. Yuvarlama her adımda ilk tabandan yapılır. Bu kod yayımlandığında
  yeni altın eğrisi uygulanır; bunun ayrı bir etkinleştirme bayrağı yoktur.
- Elmas etkinse 20→21 için ek 10 elmas; sonraki hedeflerde ilk tabandan ×1,2,
  yukarı yuvarlama. Eski seviyelere borç, sıfırlama veya geriye dönük ücret yoktur.
- Elmas → altın: 1 elmas = 500 altın; ayrı, kapalı açılır bölümde miktar ve
  kesin çıktı gösterilip onay istenir. Altın → elmas veya gerçek ödeme yoktur.
- Karşılama istisnası yalnız etkinleştirmeden sonra gerçekten yeni, doğrulanmış
  Google hesabına bir kez 10 elmastır. Misafir, CrazyGames ve eski hesaplar almaz.

| Yerel varsayılan / seçenek | 21+ geliştirme | Karşılama | Elmas → altın |
| --- | --- | --- | --- |
| Tüm bayraklar kapalı (varsayılan) | Yalnız altın | Kapalı | Kapalı |
| `HERO_DIAMONDS_ENABLED=1` | Altın + elmas | Ayrı bayrak gerektirir | Ayrı bayrak gerektirir |
| Üç bayrak da açık | Altın + elmas | Yeni Google üyeye 10 | 1 → 500 |

Diğer iki bayrak `HERO_DIAMOND_SIGNUP_BONUS_ENABLED` ve
`HERO_DIAMOND_EXCHANGE_ENABLED` değerleridir. Satın alma sağlayıcısı/paketleri
henüz yoktur; **hiçbir kombinasyon gerçek elmas satın almayı açmaz**. Bu yüzden
premiumu satış olmadan açmak 21+ gelişimi eldeki/uygun karşılama elmasıyla sınırlar.

Bu çalışma yereldir; yayın, üretim bayrağı veya veri değişikliği yapılmadı.
`migrations/001…003` taslakları uygulanmadı. Atomiklik/yeniden deneme testleri
izole SQL modelleri kullanır, gerçek PostgreSQL kanıtı değildir; bu ortamda
`psql`, `postgres`, `initdb`, `pg_ctl` ve Docker bulunmadı. Yayın/şema/etkinleştirme
öncesi izole gerçek PostgreSQL doğrulaması ayrıca gereklidir.

Ayrıntılar: [gelişim görünümü](docs/commander-profile-refresh.md),
[elmas ve fiyatlar](docs/paid-diamonds-foundation.md),
[dönüşüm](docs/diamond-exchange.md),
[Google karşılama](docs/diamond-signup-bonus.md).

## Mağaza ve tekrarlayan giriş ödülleri — kapalı özellik altyapısı

Ana menüde Ligler sekmesinin yerini tek Mağaza alır; İletişim korunur. Lig
sayfası ve verileri silinmez. Mağaza gerçek sunucu kullanılabilirliğini gösterir; elmas satın alma ve ödüllü
reklam henüz açık değildir. Paket/TL fiyatı veya çalışan ödeme akışı eklenmedi.
Mevcut ayrı bayraklı 1 elmas → 500 altın dönüşümü korunur.

Onaylı seri: 1–6. gün **100, 150, 200, 250, 300, 400 altın**; son değişiklikle
7. gün **5 elmas**. Türkiye saatiyle 00.00'da gün değişir; takip eden gün seri
1'den başlar, bir gün kaçırılırsa sıfırlanır. Yalnız doğrulanmış Google üyeleri
(yeni ve mevcut) uygundur. Ayrı yeni-üye karşılama hediyesi **10 elmas** kalır.
Bu sürümde mağazada **Ödülü al** kullanılır: günlük çıkış/giriş gerekmez;
sadece sayfayı açmak seriyi ilerletmez, başarılı ödül makbuzu ilerletir.

`HERO_LOGIN_REWARDS_ENABLED=1` ve `HERO_DIAMONDS_ENABLED=1` birlikte gerekir;
varsayılan kapalıdır. `migrations/004-login-rewards.sql` **uygulanmadı**.
Bu kodun yayını ödülleri etkinleştirmez. Üretim şeması, ödeme/reklam sağlayıcısı
ve Android paketi bu değişikliğin parçası değildir.
Gerçek PostgreSQL doğrulaması/ayrı etkinleştirme onayı halen gereklidir.
Ayrıntılar: [mağaza ve giriş ödülü tasarımı](docs/store-login-rewards.md).

## Açık artırma kart havuzu

Her maçta aktif havuzdan 10 farklı kahraman rastgele seçilir; efsanevi, nadir veya diğer nadirlikler için sabit adet kotası yoktur. Aynı kahraman aynı açık artırmada tekrar etmez. Son kartların eksik takıma verilmesi, mevcut otomatik ücret/eksi kredi kuralları ve kalan kredi güç bonusu değişmemiştir.

## Bilgisayar maçları — sabit ödüllü yerel hazırlık

Bot da oyuncuyla aynı canlı savaş motorunu, enerji maliyetlerini ve bekleme sürelerini kullanır. Her yeni maç/rövanşta bir önceki komutandan farklı, geçici bir komutan alır. Yeni ücretli maçlarda komutanın seçili dalı kolayda 15, ortada 25, zorda 40 seviyedir; diğer dallar mevcut 20 sınırına tabidir (kolayda tüm dallar 15). Normal beceri/enerji kuralları değişmez. Kahramanları yalnızca normal açık artırmadan edinir. Oyuncunun kayıtlı komutanı ve gelişimi değişmez. Eski, komutan seçilmemiş hesaplarda yalnızca o antrenman için sıfır seviyeli saldırı komutanı kullanılır.

- **Kolay:** düşük teklif bütçesi, basit diziliş ve daha seyrek normal beceriler.
- **Orta:** kredi rezervi ve kart değeri, role uygun ön saf ve düzenli beceri kullanımı.
- **Zor:** takım eksiklerine göre alışveriş, dayanıklı ön saf, duruma göre enerji biriktirme, iyileştirme/kalkan zamanlama ve büyücü hedef seçimi.

Tur enerjisi kolay/orta/zor için 16 / 18 / 20 olur; ek güç veya enerji çarpanı uygulanmaz. Botun geçici komutanı için bir hesap/cüzdan oluşturulmaz. Henüz açılmamış kartlar ve rakibin gizli enerjisi karar girdisi değildir. Zor botun kazanması garanti değildir.

Her yeni bot maçı **50 altın**: kolay galibiyet **100 altın**, orta **125 altın + 2 büyü tozu**, zor **175 altın + 5 büyü tozu**. **Elmas yok.** Ödül yalnız galibiyette otomatik sabit sandık makbuzuyla eklenir; yenilgide ödül/iade yok, beraberlik veya doğrulanmış sunucu hatasında 50 altın iade edilir. Lig puanı değişmez. 60 saniyelik eşleştirme sonunda otomatik ücret alınmaz: bot teklifi ayrıca onaylanır. Eski ücretsiz odalar geriye dönük ücretlendirilmez/ödüllendirilmez.

Migration 009 otomatik çalışmaz. Kalıcı DB yoksa yeni bot girişi kapalıdır; RAM misafir önizlemesi ücretli ekonomi doğrulaması değildir. [Kurtarma, makbuzlar, testler ve yayın engelleri](docs/bot-fixed-economy.md).

## Arkadaşlar ve çevrimiçi durum

Lobideki **Arkadaşlar** sekmesinden kendi `HA-…` oyuncu kimliğini kopyalayabilir, tam kimlik ile arkadaşlık isteği gönderebilirsin. Gerçek rakibi açık artırma, diziliş, arena veya sonuç ekranından da ekleyebilirsin; bilgisayar rakipleri eklenemez. Gelen istek kabul edilmeden çevrimiçi durum paylaşılmaz. İstek reddedilebilir/iptal edilebilir ve arkadaşlık iki taraftan da kaldırılabilir.

- Oyuncu kimlikleri rastgele üretilir; giriş anahtarı, e-posta veya sağlayıcı hesap kimliği değildir. Kimlikler ve arkadaşlıklar mevcut PostgreSQL sosyal kaydında saklanır. Veritabanısız geliştirme modunda sunucu yeniden başlatılınca silinir.
- Mevcut misafir oturumu korunurken arkadaşlık kullanılabilir. Misafir çıkışı veya oturum süresi dolması sonrasında aynı misafir kimliğine geri dönüş garantisi yoktur; kalıcı hesapla giriş önerilir.
- Çevrimiçi durumu ayrı sekme oturumlarıyla doğrulanır, 45 saniye yenilenmezse kapanır; çıkış/sayfa kapanışında bildirim gönderilir. Ağ veya tarayıcı kapanışında durum kısa süre gecikebilir. Tam son görülme zamanı paylaşılmaz, presence verisi kalıcı kayda yazılmaz.
- Eski tek taraflı arkadaş kayıtları isteğe, karşılıklı eski kayıtlar kabul edilmiş arkadaşlığa dönüştürülür. Yeni istekler için hız ve liste sınırları uygulanır.

### Maç davetleri

**Arkadaşlar → Çevrimiçi arkadaş → Davet et** ile seçtiğin arkadaşına özel oda daveti gönderebilirsin. Ücret açıklamasından sonra onay verdiğinde boş özel odan kullanılır; odan yoksa ücretsiz oluşturulur. Aktif maçından otomatik çıkılmaz. **Rakip bul → Davet et** seçeneği de korunur. Davet 30 dakika geçerlidir; gönderen oyuncu yanıtı takip edebilir veya daveti iptal edebilir. Davet edilen oyuncu başka maçtayken de **Onayla / Reddet** yanıtını verebilir. “Onayla” yanıtı 50 altın giriş ücretine açık onaydır; mevcut maçın sunucudaki nihai sonucu kesinleşmeden yeni odaya geçilmez. Açık artırmanın bitmesi tek başına maçın bitmesi sayılmaz.

Gelen maç daveti lobi, komutan, kahramanlar, ligler, açık artırma, diziliş ve arena ekranlarında üstte görünür bir karttır: gönderen adı, **Onayla / Reddet**, ücret açıklaması ve son yanıt zamanı birlikte gösterilir. Kart modal değildir; odak veya kaydırma konumunu otomatik değiştirmez. Kart yarı saydam, sabit bir ekran üstü katmanıdır; sekme içeriğinden ve kaydırma konumundan bağımsız görünür. Yalnız kart içeriği dokunmayı yakalar; sayfanın geri kalanı ve kaydırma açık kalır. Arena ızgarası yeniden boyutlandırılmaz. Kahraman detayı veya başlangıç rehberi gibi yerel modal pencereler açıkken aynı kart modal katmanına taşınır; pencereyi kapatmaz veya odak çalmaz. Kahramanlar/Ligler sayfası yalnız mevcut doğrulanmış oturumu kullanır; kendiliğinden hesap veya oda oluşturmaz. Birden fazla davette tek kart gösterilir; **Diğer davet** ile sıradakine geçilir. Kabul edilen davette **Maç bitince katılacaksın** ve **Vazgeç** görünür. Eski tamamlanmış kayıtlar yeniden girişte bildirim gibi gösterilmez; yeni sonuçlar kapatılabilir. Arkadaşlar listesinin üst bilgileri ve kimlik/ekleme formu varsayılan kapalı **Arkadaş ekle / Oyuncu kimliğim** bölümündedir. Boş gelen/gönderilen arkadaşlık istekleri gösterilmez; gerçek bekleyen istekler sayılı, açılır bir bölümde yönetilir. Çevrimiçi arkadaş satırındaki yalnız aktif gönderim durumu aynı sunucu davet kaydından gelir; tamamlanmış eski davetler arkadaş satırına etiket olarak taşınmaz. Çevrimiçi göstergesi maçta olunduğu anlamına gelmez; çevrimdışı görünen bir gönderenin odasının kapanmış olduğu varsayılmaz.

Kabul edilmiş davet iptal edilebilir. Oda dolmuş/kapanmışsa, davet sona ermişse veya giriş ücreti karşılanamıyorsa otomatik katılım yapılmaz ve hata gösterilir. Davetin açılması veya yanıt beklemesi ücret kesmez. İki oyuncunun normal giriş ücreti ancak gerçek oda katılımında, kalıcı oda/davet kaydıyla birlikte uygulanır. Testler yalnızca yalıtılmış hesaplar ve geliştirme bakiyeleri kullanır.

Sosyal oda koordinasyonu mevcut tek sunucu süreci modeliyle çalışır; çoklu uygulama örneğine ölçekleme için dağıtık oda kilidi ayrıca gerekir. Kalıcılık testleri anlık görüntü geri yükleme ve sahte SQL işlem/hata enjeksiyonu içerir; üretim PostgreSQL üzerinde yeniden başlatma testi yerine geçmez.

## Takım bağları

50 kahraman yedi soya ayrılır (`public/team-bonds.js`). Buz, Kor, Işık ve Gölge 2 kahramanla, güçlü Gök, Doğa ve Çelik 3 kahramanla tam bonus verir (güçlü bağlarda 2 kahraman küçük bonus). Aynı soydan her ek kahraman bağı 5 kahramana kadar güçlendirir; oranlar `TEAM_BONDS.rates` içinde 2/3/4/5 kahraman için yazılıdır. Seride her yıldız kahramanın saldırı, savunma, can ve hızına %20 ekler (en fazla 2 yıldız, +%40, `SERIES_STAR_BONUS`). Bağlar yalnız YENİ savaşın hazırlığında, diğer bütün başlangıç bonuslarından sonra sunucuda bir kez uygulanır; canlı ve tekrar motoru aynı işlevi kullanır. Zor bot ve ileri sefer bölümleri kendi bağını tamamlamaya daha çok teklif verir. Oranlar rastgele takımlı simülasyonla ayarlandı; gerçek oyuncu kazanma oranı değildir.

## Arena sahnesi

Maç arenası `public/arena-stage.js` içindeki tek kameralı tuvalde çizilir; 50 kahramanın özel yetenek sahneleri `public/arena-stage-abilities.js` dosyasındadır. Yeni kahraman eklerken `ABILITY_SPECS` tablosuna bir satır ekle. Hasar, sıra ve sonuç yalnız sunucudan gelir. Kartlar ad, can ve hedef seçimi için sahnenin üstünde kalır. Tuval veya görsel yüklenemezse eski kart arenası kullanılır.

## Arena sesleri

Arenada müzik yoktur. Kısa vuruş sesleri `public/audio/sfx/` altındadır (toplam ~250 KB, bu oyun için üretildi) ve `public/arena-sfx.js` ile çalınır. Arena ses düğmesi ve platformun sessiz ayarı geçerlidir.

## Kahraman beceri dengesi

Kahraman aktifleri/pasifleri nadirlik ve rol bütçeleriyle kayıtlı parametrelerden hesaplanır; istemci kendi beceri gücünü gönderemez. Ayrıntılı 50 kahraman önce/sonra tablosu `docs/ability-balance/roster-changes.md` içindedir. Kael ve Alev Zırhı özel turda hedefin hareketini sıra sonuna taşır; hareket iptal edilmez veya çoğaltılmaz, geciktirilen hareketten sonraki tam tur zincirlemeye karşı korunur. Seraphine ve Sancak Bekçisi aynı düşük-canlı müttefike sınırlı şifa ve kalkan uygular.

Şifacıların tam-can özel vuruşu iki savaş yolunda eşittir. Bitirici hasar non-live tekrarın can göstergesine dahil edilir. Büyücünün güncel normal becerisi iki motorda da ana/alan hasarı verir ve yalnız yaşayan ana hedefin sonraki planlı eylemini atlatır; tarihî zayıflatma kayıtları kendi davranışını korur. Hazırlık ekranındaki yaklaşık güç, bütün savaş istatistiklerinin aynı sayıya dönüştüğü anlamına gelmez; kredi ve komutanın mevcut rol bazlı hesapları değişmez.

`node tools/verify-ability-parity.mjs` tüm kahramanlarla aynı kritik akışında legacy/canlı durumlarını karşılaştırır. `node tools/compare-ability-balance.mjs` sabit başlangıç commitine karşı kontrollü takım matrisi çalıştırır; sonuçlar gerçek oyuncu kitlesi kazanma oranı tahmini değildir. Görsel tarayıcı QA ortam kısıtı nedeniyle tamamlanamadı; işlevsel DOM/API testleri bu sınırdan ayrıdır.


## Komutan dengesi ve zamanlama

- Seviye etkisi: normal becerinin tabanına `yuvarla(seviye × 0,4)`, her 8 seviyede tur enerjisine +1 (temel 15), Son Kale kalkanına seviye başına %1. Oranlar `public/commander-ability-rules.js` içindedir.
- Normal oranlar: saldırı %20, savunma %17, büyü %7, destek %20.
- **Doğru an** (`public/commander-timing.js`): saldırı/destek, %35 canın altında rakip/müttefik varken +%25; savunma/büyü, rakip (büyüde hedef) o tur özel yeteneğe hazırlanıyorsa +%100. Kararı sunucu verir.
- Her komutanın üç normal becerisi vardır; `normalStyle` (0/1/2) yalnız maç seçimiyle taşınır, hesap profiline yazılmaz. Tanımsızsa takım uyumu uygulanmaz (eski kayıtlar).
- Takım uyumu (`COMMANDER_MATCH`): 0,85 + kendi uygun kahraman başına 0,05 + rakipte uygun hedef başına 0,08 (tek rollü kuralda 0,12), en çok 1,30. Başlangıç kadrosu sayılır.
- Zırh Kıran savunmayı savaş boyunca ~%20 düşürür. Dikenli Kalkan, emilen hasarın %60'ını vurana yansıtır ama öldürmez. Mana Hırsızı iki havuzdan ~16 çalar, yarısı ultiye geçer (`commander-energy-steal.js`). Rüzgâr Duası hız +25 ve tek vuruşluk +%20 verir.
- Destek şifasının fazlasının yarısı kalkana dönüşür; yaralı yokken de kullanılabilir.
- Komutan kendi soy bağını 1,25 ile çarpar: saldırı–Kor, savunma–Çelik, büyü–Gök, destek–Işık.
- Tur başında en az iki kahraman gerideki taraf iki enerji havuzuna da +5 alır.
- Ulti kullanılınca komutan sahaya iner (`public/arena-stage-commander.js`, arena sahnesinde kahramanlardan 1,42 kat büyük). Sunucu savaş saatini iki oyuncu için `COMMANDER_ENTRANCE_MS` (2200 ms) dondurur; normal becerinin süresi 1200 ms kalır.
- Canlı anlık görüntüdeki `rivalUltimate` uyumluluk için korunur. Arena rakibin ulti dolumunu göstermez; oyuncunun kendi hazır göstergesi ve hedef seçimi sayacı kalır.

## Komutan nihai becerileri

Her oyuncu savaş başına bir nihai kullanabilir. Normal enerji ve ulti dolumu ayrı havuzlardır; ikisi30 ile başlar, mevcut tur/seviye ve kahraman kaybı kazanımlarını ayrı ayrı alır,100 ile sınırlıdır. Normal beceri yalnız normal enerjiden büyücü için 60, diğer komutanlar için 40 harcar; ulti yalnız kendi dolumundan saldırı75, savunma85, büyü100, destek90 harcar. Normal kullanmak ulti dolumunu azaltmaz; kullanılan ulti göstergesi tekrar dolmaz. İptal/yanlış hedef hak veya enerji tüketmez. Kullanım hakkı sunucu oturumundadır; yeniden bağlanma yenilemez, yeni maç sıfırlar.

- Av Emri: Hedef ölünceye kadar takımın saldırıları oyuncunun seçtiği yaşayan rakibe yönelir. Odakta tur veya saldırı sayısı sınırı yoktur. Ayrıca kullanım anında yaşayan her müttefikin sonraki tek saldırısındaki saldırı değeri %20 artar; alan vuruşları aynı bonusu bir kez kullanır. Bu bonus kalıcı değildir, birikmez ve kahraman ölürse silinir. Sersemleme nedeniyle atlanan saldırı, şifa ve yalnız kalkan eylemleri bonusu tüketmez. Kullanımda düşmüş olan veya sonradan dirilen kahramana yeni bonus verilmez. Ek saldırı vermez; şifa/kalkan eylemlerini saldırıya çevirmez ve alan saldırılarının diğer hedeflerini değiştirmez. Hedef ilk öldüğünde odak kalıcı olarak biter; dirilse de geri gelmez. Hedefin ölmesi, yaşayan müttefiklerin henüz kullanmadığı saldırı bonusunu silmez.
- Son Kale: takım kalkanı ve oyuncunun seçtiği yaşayan bir müttefik için ilk ölümcül darbede 1 canla kurtulma. O turun kalanı ve sonraki 1 tam tur boyunca canı 1’in altına düşmez. Süre kullanırken değil, ölümcül darbede başlar; başka kahramana geçmez.
- Aşırı Yük: seçilen dostun kullanım anındaki saldırısı kadar sabit bonus, üç hareket turu. Katlanmaz; alan hasarı aynı güçlendirilmiş saldırıdan bir kez hesaplanır, şifa/kalkan büyümez. Ölürse kalan süre kendi takımındaki mevcut canı en yüksek yaşayan dosta, yeni dostun kendi saldırı değeriyle aktarılır; süre uzamaz ve aynı tur fazladan güçlendirilmiş hareket verilmez.
- Diriliş: seçilen düşmüş dost %55 azami can ve sıfır kalkanla döner; en erken sonraki tur hareket eder. Bitmiş savaşta kullanılamaz.

Normal beceri maliyetleri, kredi/altın politikası, müzik, kahraman temel güçleri ve%70kalkan emilim kuralı korunur. Kontrollü simülasyonlar gerçek oyuncu kazanma oranı veya tüm koşullarda kusursuz denge iddiası değildir.

### Hedefli beceriler — tek dokunuş

Büyücünün normal becerisi ve tüm hedefli ultiler (Aşırı Yük, Son Kale, Av Emri, Diriliş), uygun kahramana dokunulduğu veya Enter/Boşluk ile seçildiği anda sunucuya gönderilir. Ayrı hedef onayı yoktur. Hedef seçilmeden önce **Vazgeç** kullanılabilir. Gönderim sürerken tekrar dokunma yeni bir komut üretmez. Yanlış taraf, düşmüş/yaşayan uygunsuz hedef, etkin Aşırı Yük ve sunucunun enerji/bekleme/kullanım denetimleri korunur. Enerji ve beceri etkisi yalnız sunucu yanıtından uygulanır.

Kontrol: `node --test tests/commander-magic-cast-controls.test.mjs tests/commander-magic-live-controls.test.mjs tests/commander-magic-target-picker.test.mjs tests/defense-last-stand-presentation.test.mjs`. Yerel sentetik Chromium testi: `node tools/test-commander-targets-browser.mjs` (`HERO_BROWSER_TEST_RUNTIME` ile Playwright modülü, gerekirse `HERO_BROWSER_EXECUTABLE` ile tarayıcı yolu verilebilir).

### Ayrı ulti dolumu — yerel doğrulama (2026-10-25)
Normal/ulti havuzları sunucuya aittir; hedef iptali, geçersiz hedef ve aynı istek tekrarı ek harcama yapmaz. Ortak1,2sn efekt kilidi sürer;5sn bekleme yalnızca iki normal beceri arasındadır. Ulti normal beklemesini başlatmaz, uzatmaz veya sıfırlamaz. Kolay botun önceki ulti kullanmama kuralı korunur; orta/zor botlar normal enerji biriktirerek ultiden tasarruf etmeye çalışmaz.
Kontrollü10/20seviye,48takım karşılaştırması:11520 savaş; aynı normal+ulti karar kuralında ultisiz maç oranı sırasıyla%98,44/%91,84 → %0/%0. Destek yalnız uygun ölü müttefik varsa diriltir. Bu örneklem genel oyuncu kazanma oranı değildir. Görsel tarayıcı kontrolü yapılmadı; DOM/HTTP hedefleme ve iki koltuk işlev testleri çalıştırıldı.

### Ulti hazır vurgusu ve normal bekleme sınırı
Ulti gerçekten kullanılabiliyorsa düğme Hazır etiketi ve2,4sn yumuşak ışık döngüsü gösterir. Hareket azaltma tercihinde sabit belirgin kenarlık kullanılır. Enerji dolu olsa bile uygun hedef yoksa, animasyon kilidi/hedef seçimi sürüyorsa veya ulti kullanıldıysa hazır animasyonu gösterilmez.
Normal0ms → ulti1200ms → sonraki normal5000ms geçerlidir. Ulti0ms → normal1200ms geçerlidir. Normal0ms → ulti4900ms durumunda ortak efekt kilidi nedeniyle normal6100ms olur; ulti normalin5000ms zamanını değiştirmez. Sunucu normalCooldownMs/normalCooldownUntil alanlarını döndürür; eski cooldownMs/cooldownUntil alanları normal-beceri uyumluluk adlarıdır. Tur bazlı eski eğitim yine turda tek komut kullanır; gerçek zamanlı bekleme göstergesi değildir.

### Av Emri hedef seçimi
Oyuncu, ultinin hedefini yaşayan rakiplerden seçer. Hedef seçimi ve iptal enerji/hak harcamaz; hedefe dokunulduğunda sunucu rakip tarafı ve canlılık durumunu yeniden doğrular. Geçersiz veya düşmüş hedef reddedilir. Bot aynı deterministik en düşük can oranı politikasını açık hedef kimliği göndererek sürdürür. Hedef ölünceye kadar sonraki turlarda ve aynı kahramanın tekrar saldırılarında odak sürer; önceki tur süresi ve müttefik başına tek saldırı sınırı kaldırılmıştır. Odak sürerken dirilen müttefik de normal hareket sırası geldiğinde bu hedefe saldırır. Hedef 1 canla ölümcül darbeden kurtulursa odak devam eder; gerçekten ilk öldüğünde normal hedeflemeye dönülür, hedef dirilince odak geri gelmez. Savaş bitimi/yeni maç odağı temizler. 75 ulti dolumu, savaşta bir kullanım ve elle hedef seçimi korunur. Eski süreli durumlar ve eski savaş kayıtları kendi süreli davranışını korur; devam eden bir eski odağa sessizce sınırsız süre verilmez. Büyücü normal becerisi ve Son Kale gücü bu değişiklikte düzenlenmemiştir.

### Av Emri — tek saldırılık takım bonusu
Av Emri onaylandığında yalnız o anda yaşayan kendi kahramanlarına sunucu sahipliğinde birer `commanderHuntNextAttack` yükü eklenir. Normal veya saldırı içeren özel hareket, bütün alan vuruşları tamamlanınca kendi yükünü bir kez tüketir; diğer kahramanların yükleri korunur. Şifa/yalnız kalkan, sersemleyip saldırıyı atlama ve tur sınırı tüketmez. Bonus ana saldırı değerini kalıcı olarak değiştirmez; diriliş, istek tekrarı ve tekrar bağlantı yeni yük oluşturmaz. Her iki oyuncu koltuğu ve botlar aynı yetkili savaş durumunu kullanır. Seçilmiş rakip odağı, 75 ulti dolumu ve savaş başına tek kullanım korunur.

Bonus, hareket anındaki hesaplanmış saldırının %20'sidir: saf, kredi, komutan sınıfı ve pasif etkileri yeniden uygulanmaz. Beceri, kritik, savunma ve mevcut zayıflatma hesabından önce eklenir; Aşırı Yük'ün ayrı sabit bonusunu büyütmez. Son hasarın tam %20 artması yuvarlama, kalkan ve kalan can sınırları nedeniyle garanti değildir. Saldırıdan bağımsız `headshot` formülü değişmez fakat gerçek saldırı olduğu için yükü tüketir. Can çalma artan gerçek hasardan mevcut oranıyla hesaplanır; şifa ve savunmadan hesaplanan kalkan doğrudan güçlenmez. Şifacının tam-canda saldırıya dönen özel hareketi yükü tüketir.

TR/EN açıklamaları ile karttaki **+%20 saldırı** göstergesi bu ayrı yükü anlatır. Göstergenin kalkması canlı sunucu görüntüsü veya kayıtlı `huntAttackConsumed` olayıyla yapılır; istemci hasardan veya geçen turdan yük tahmin etmez. Eski odak kayıtlarına geriye dönük bonus eklenmez. DOM/kayıt testleri yapıldı; görsel tarayıcı QA bu ortamda tamamlanamadı.

### Son Kale ve büyücü normal becerisi
Son Kale için oyuncu yaşayan bir müttefik seçer; bot en düşük can oranını açık hedef kimliğiyle seçer. Koruma ilk ölümcül darbeye kadar tur sınırı olmadan bekler. Ölümcül darbede 1 canla kurtarır; tetiklendiği turun kalanı ve sonraki 1 tam tur canı 1’in altına düşmez (3. turda tetiklenirse 4. tur sonuna kadar, 5. tur başında biter). Şifa normal çalışır; süre iyileştirme, tekrar darbe veya sersemlemeyle yenilenmez. Başka kahramana geçmez. Takım kalkanı, 85 ulti dolumu ve savaşta tek kullanım değişmez. Eski kayıtlar yeni kurala dönüştürülmez. Ayrıntı: `docs/commander-defense-immortality.md`.
Büyücünün normal becerisi yerel kodda uygulanmıştır: 60 normal enerji karşılığında seçilen yaşayan rakibe `yuvarla(yuvarla(seviye × 0,4) + 0,07 × savaş başında hazırlanmış enerji kahramanlarının toplam saldırısı)` ana hasar verir. Her yaşayan komşu ayrı ayrı `yuvarla(ana hasar × 0,25)` alan hasarı alır. Ana vuruş önce uygulanır; alan hedefleri vuruştan önce sabit dizilimden belirlenir. Savaş başlangıcı saldırı toplamı sonraki ölümler veya güçlendirmelerle değişmez.

Komşuluk başlangıçtaki görsel saf merkezlerine göre sabittir: aynı safta hemen önceki/sonraki indeks, karşı safta normalize merkez uzaklığı `≤ 1 / max(saf boyutları)`. Sıfır tabanlı `i,j` indeksleri ve `n,m` saf boyutları için tam sayı koşulu `abs((2*i+1)*m - (2*j+1)*n) ≤ 2*min(n,m)` olur. 2 ön + 3 arka diziliminde arka ortanın alanı iki ön kahramanı ve iki arka komşuyu kapsar; 1 ön + 4 arkada ön hedef yalnız arka ortadaki iki yuvayı vurur. Düşen kahraman yuvaları kapatılmaz, komşuluk yeniden dağıtılmaz.

Yalnız ana hedef vuruştan sonra hayattaysa sonraki planlı eyleminin tamamı, şifa ve kalkan dallarından önce atlanır. Atlanan eylemin turunda kahramanın kendi tetiklediği pasifler de durur. Hazırlanmış başlangıç bonusları, önceki öfke/kalkanlar ve müttefiklerden gelen etkiler silinmez. Yeni savaşlarda her kahraman tamamladığı eylemleri ayrı sayar; her üçüncü eylem özeldir. Sersemleme bu sayacı ilerletmez: bir atlama ilk özel beceriyi 3. turdan 4. tura, altıncı eylem öncesindeki iki atlama ikinci özel beceriyi 6. turdan 8. tura kaydırır. Sayaç ölüm/dirilme boyunca korunur. Sersemletme tur değişiminde bitmez, birikmez; ölüm, dirilme ve savaş sonunda temizlenir. Yeni `stunVersion: 2`, `passiveSilence: true`, `blockedRound` kayıtları eylem ve o turdaki kendi pasiflerini durdurur; sürümsüz `nextAction: true` kayıtları eski yalnız-eylem davranışını korur; tarihî `nextAttack: true` kayıtları yalnız saldırı atlatmaya devam eder. TR/EN açıklamaları, canlı durum ve tekrar gösterimi bu ayrımı korur. Uygulama ve sınama sözleşmesi: [büyücü normal becerisi](docs/commander-normal/mage-design-pending.md). Bu yerel uygulama yayın veya görsel tarayıcı QA tamamlandı anlamına gelmez.

## Zafer sandığı ve büyü tozu — ayrı etkinleştirmeli hazırlık

Onaylanan yeni ekonomi: gerçek oyunculu galibiyetin120altını yerine tek sandık;
%100altın (100/105/110/115/120, eşit), bağımsız%40ihtimalle3–5büyü tozu ve
%10ihtimalle1elmas. Bu rastgele politika yalnız PvP içindir; yeni bot maçları yukarıdaki sabit ödül tablosunu kullanır. Beraberlik kişi başı50altın iadesi.
15→16gelişimi5büyü tozu, sonraki hedefler ilk tabandan×1,2yukarı yuvarlama;
eski seviyelere geriye dönük ücret yok. Üst menü üç gerçek bakiyeyi gösterir;
kapalı/ulaşılamayan bakiye0değil`—`görünür.

Yeni `HERO_MAGIC_DUST_ENABLED` ve `HERO_VICTORY_CHESTS_ENABLED` varsayılan
kapalıdır; ikisi de mevcut `HERO_DIAMONDS_ENABLED` ve doğrulanmış şema
bağımlılıklarına sahiptir. Karşılama, günlük ödül ve dönüşüm ayrı kapalı kalır.
`migrations/005-victory-chests-magic-dust.sql` uygulama başlangıcında çalışmaz.
Detay, kurtarma ve test sınırları: [sandık/büyü tozu](docs/victory-chests-magic-dust.md).
Beş kozmetik arena sahnesi: [arena temaları](docs/arena-themes.md).

### Yönetici ziyaret ölçümleri ve bakiye ekleme — inceleme taslağı

Mevcut altın düzenleme korunarak elmas/büyü tozu ekleme makbuzları ve son 30 günlük, birinci taraf ön-plan oturum ölçümleri ayrı varsayılan-kapalı bayraklarla hazırlanmıştır. 28 Ekim geliştirme dalı yaklaşık ülke/şehir için ayrı varsayılan-kapalı yerel IP sorgusu ekler; ham IP veya kesin konum saklanmaz. [Yeni yönetici raporları, Android uyumluluğu ve yayın ön koşulları](docs/admin-dashboard-20261028.md). Yeni migrationlar otomatik uygulanmaz; geçmiş veri üretilmez. Yayın/etkinleştirme ve gizlilik değerlendirmesi ayrıdır: [kapsam, güvenlik, test ve yayın notları](docs/admin-player-analytics-wallets.md).

## Optional minimal campaign funnel (prepared, disabled by default)

Authenticated-newcomer campaign attribution and first-bot funnel preparation: [scope, configuration, privacy, migration and rollback](docs/campaign-measurement.md). Only explicit allowlisted campaigns; no organic traffic or raw URL/ad identifiers. Campaign and intro claims are client-reported; first Easy bot admission/result come from existing durable server records. New migration012 is not auto-applied or covered by old approved release operators; separate rollout approval and PostgreSQL validation are required.

### Aşırı Yük görünürlüğü ve tam kadro kontrolü (2026-11-10)

Aşırı Yük, normal ve hasar veren özel yeteneklerde sabit saldırı bonusunu beceri/kritik/savunma hesabından önce uygular. Üçüncü turdaki alan vuruşu bu güçlendirilmiş ana ham hasardan bir kez türetilir; kalkan emilimi ve kalan can ekrandaki gerçek can kaybını sınırlayabilir. Şifa veya yalnız kalkan yapan destek özel hareketleri saldırıya dönüşmez.

Kahraman kartında sunucunun başlangıç/bitiş turlarına göre kalıcı Aşırı Yük etiketi, kalan tur ve sabit ek saldırı açıklaması gösterilir. Henüz başlamayan etki kesik kenarlıklıdır. Süre bitimi, ölüm/aktarım ve maç bitimi eski kart durumunu temizler. Yeniden çizim süreyi uzatmaz.

`tests/commander-mage-full-roster.test.mjs` bütün 50 kahramanı, iki koltuğu, eylemden önce/sonra kullanımı ve üçüncü tur özel yollarını kapsar. `tools/test-mage-surge-browser.mjs` gerçek yerel arena sayfasında 1440/390/320 genişlikte TR/EN durum, aktarım, yeniden boyutlandırma ve bitiş kontrolü içindir; sentetik verilerle çalışır, canlı maç değildir.

## Tank kalkanı revizyonu

Tanklar özel eylemlerinde katalog güçlerine göre kendi savunmalarının %18–28'i kadar tek bir kendi kalkanı üretir. Kendileri hariç yaşayan ön saf müttefiklerine verilen oran öncekinin yarısıdır; ayrı +%20 kendi kalkanı kaldırılmıştır. Bu oran biriken toplam kalkanın tavanı değildir. Diğer kahramanlar, tankların taban güçleri/pasifleri, komutan becerileri, kişisel hareket sayacı ve %70 emilim kuralı değişmez. Oranlar ve doğrulama kapsamı: [tank kalkan dengesi](docs/tank-shield-balance.md).
