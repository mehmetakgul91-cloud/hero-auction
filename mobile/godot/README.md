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
