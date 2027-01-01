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
- Ekranlar arası geçiş animasyonlu: daha derin menü sağdan gelir, geri dönüşte sağa çıkar; maç ekranlarına (açık artırma, hazırlık, arena) adın yazdığı koyu bir perdeyle girilir.
- Ana menü, Oyna ve Kahramanlar ekranları bir kez kurulur ve saklanır; geri dönünce kaydırma yeri ve seçimler aynen kalır.
- Geri: Android geri tuşu, masaüstünde Esc ve iPhone'da sol kenardan kaydırma. Önce açık pencereyi ya da kahraman kartını kapatır, sonra bir adım geri gider. Maç sürerken "Bu cihazda odadan ayrılmak istiyor musun?" diye sorar; ilk ekranda uygulamadan çıkmadan önce sorar.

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
