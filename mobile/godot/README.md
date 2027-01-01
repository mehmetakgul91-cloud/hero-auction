# Hero Auction mobil uygulaması (Godot 4.8)

iPhone ve Android için tek Godot projesi. Web görünümü yok: bütün ekranlar Godot ile çizilir.
Oyun kuralları ve savaş sunucuda çalışır; uygulama aynı `/api/*` uçlarını kullanır.

## İlk sürümde olanlar
- Misafir girişi (cihazda saklanır)
- Bilgisayara karşı maç (kolay, orta, zor)
- Canlı açık artırma (teklif ver / pas)
- Savaş hazırlığı: ön/arka saf ve komutan seçimi
- Canlı arena: olay oynatma, can/kalkan, komutan becerisi ve nihai
- Sonuç ve ödül

## Gezinme
- Ana ekranlar alttaki sekme çubuğunda: Kahramanlar, Komutan, Oyna (ortada), Mağaza, Sosyal. Henüz açılmayan sekmeler soluk ve "Yakında" rozetli. Uygulama Oyna sekmesinde açılır.
- Üst çubukta oyuncu adı, altın, (sunucu açtığında) elmas ve büyü tozu, sağda menü düğmesi: oyun rehberi, destek, çıkış.
- Sekmeler arası geçiş çubuk sırasına göre yana kayar; sekme ekranında yana kaydırmak da bir sonraki açık sekmeye geçer. Sekme ekranları bir kez kurulur ve saklanır.
- Maç ekranlarında (açık artırma, hazırlık, arena) iki çubuk da gizlenir; bu ekranlara adın yazdığı koyu bir perdeyle girilir.
- Geri: Android geri tuşu ve masaüstünde Esc. Önce açık pencereyi ya da kahraman kartını kapatır, sonra Oyna sekmesine döner. Maç sürerken "Bu cihazda odadan ayrılmak istiyor musun?" diye sorar; Oyna sekmesinde uygulamadan çıkmadan önce sorar.

## Maç akışı
- Maç başlarken koyu perdede VS kartı çıkar: sen, rakip (henüz yoksa "Rakip bekleniyor…") ve maçın türü ("Bilgisayar · Kolay", "Çevrimiçi düello", "Özel oda · KOD"). Açık artırma bu sırada yüklenir.
- Aşamalar arasında perde aşamanın adını gösterir: "Takım hazırlığı", "Arena".
- Sonuç tam ekran: zafer, yenilgi ya da beraberlik, takımın, sayarak artan ödüller. "Tekrar oyna" aynı türde maçı (aynı zorlukta bilgisayar ya da yeni bir düello) tek dokunuşla başlatır; özel odada çıkmaz, çünkü arkadaşın yeniden katılması gerekir. "Oyna'ya dön" sekmeye döner.
- Maç başlatma `scripts/match_start.gd` içinde; Oyna ekranı ve "Tekrar oyna" aynı yolu kullanır.

## Açık artırma ekranı
- Üstte iki oyuncu yan yana: kredi, beş kahraman yeri, bağ satırı (örneğin "Buz 1/2", bağ çalışınca renkli ve yüzdeli) ve sırası gelen oyuncunun çerçevesi vurgulu.
- Ortada teklifteki kahraman; altında kahramanın bağı, sende ve rakipte kaç tane olduğu ve alırsan ne olacağı ("Bağını tamamlar!" gibi, web sitesindeki cümlelerle).
- Teklif düğmeleri ekranın altında sabit. Biri kahramanı alınca kısa bir not çıkar; kendin alınca telefon hafifçe titrer.
- Bağ kuralları `scripts/team_bonds.gd` içinde, oyunun `public/team-bonds.js` dosyasından aynen aktarıldı. Savaştaki asıl bonusları sunucu uygular.

## Takım hazırlığı
- Üstte takımda çalışan bağlar bonuslarıyla listelenir ("Kor 2 · Takım saldırısı +%8"). Seçili komutan kendi bağını ×1,25 güçlendirir; o bağ kalın çerçeveyle ve komutanlı değeriyle görünür ("… +%10 (komutanla)").
- Her kahraman kartında bağının adı yazar. Takımda çalışan bir bağı güçlendiren komutanın kartında "+Kor bağı" gibi bir not çıkar.

## Yerelde çalıştırma
```
godot --path mobile/godot -- --server=http://127.0.0.1:8787
```
`--server` verilmezse uygulama https://heroauction.com.tr adresine bağlanır.
Test için `--autoplay --shots=/klasör` tüm akışı kendi oynar ve ekran görüntüsü kaydeder.

## Derleme
`.github/workflows/mobile-app.yml`:
- Android: imzalı hata ayıklama APK'sı (indirilebilir çıktı).
- iOS: Xcode projesi üretilir ve imzasız derlenir. TestFlight için Apple Developer
  hesabı ve imza bilgileri (gizli değişkenler) gerekir.
