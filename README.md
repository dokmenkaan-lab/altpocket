# AltPocket — PC'siz Hibrit iPhone Web Mağazası & AltStore Kaynak Okuyucu

**Canlı Uygulama (iPhone Safari'de açın):** https://altpocket-201585008255.europe-west3.run.app

**AltPocket**, yanında bilgisayar (PC/Mac) veya Apple imzalama sertifikası olmadan iPhone'a doğrudan Safari üzerinden kurulabilen, AltStore'dan ilham alan hibrit bir mobil web mağazasıdır.

## Özellikler

- **PC'siz & Sertifikasız iPhone Kurulumu (`.mobileconfig` & PWA):**
  - AltPocket'i ve mağazadaki tüm WebClip uygulamalarını tek dokunuşla indirilen Apple Yapılandırma Profili (`.mobileconfig`) veya Safari **Ana Ekrana Ekle** ile iPhone Ana Ekranına tam ekran kurabilirsiniz.
  - Sertifika süresi dolmaz, 7 günde bir yenileme veya bilgisayar bağlantısı gerekmez.
- **Özel WebClip Oluşturucu:** Herhangi bir `https://` web sitesini, emülatörü veya aracı özel renkli PNG simgesiyle tam ekran iPhone kısayoluna dönüştürün.
- **Canlı AltStore Kaynak Okuyucu (`source.json`):** Resmi (`AltStore`, `SideStore Team Picks`, `UTM`) veya kendi eklediğiniz AltStore JSON kaynaklarını canlı okuyun, sürümleri ve ekran görüntülerini inceleyin, `.ipa` dosyalarını indirin.
- **OTA Kurulum & İnceleme Araçları:**
  - **`.IPA` İnceleyici:** `.ipa` paketlerinin `Info.plist` bilgilerini, kod imzası durumunu ve gömülü `embedded.mobileprovision` profilini sunucuda saklamadan anında analiz edin.
  - **Sertifika Doğrulayıcı:** `.p12` + `.mobileprovision` dosyalarının geçerliliğini, süresini ve eşleşmesini yalnızca bellek içinde (RAM) test edin.
  - **Safari OTA (`itms-services://`) Manifest Oluşturucu:** İmzalı `.ipa` bağlantıları için HTTPS `manifest.plist` ve doğrudan iOS kurulum linki üretin.
- **Uygulamalarım & Senkronizasyon:** Google ile giriş yaparak kendi WebClip'lerinizi, favori kaynaklarınızı ve kayıtlı uygulamalarınızı senkronize edin.

## Geliştirme ve Çalıştırma

```bash
bun install
npm run build
npm start
```

Sunucu varsayılan olarak `http://localhost:8080` (veya `PORT` ortam değişkeni) üzerinde çalışır.
