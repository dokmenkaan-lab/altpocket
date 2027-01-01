# AltPocket — PC'siz Hibrit iPhone Web Mağazası, Pairing File & AltStore Merkezi

**Canlı Uygulama (iPhone Safari'de açın):** https://altpocket-201585008255.europe-west3.run.app

**AltPocket**, yanında bilgisayar (PC/Mac) veya ücretli Apple imzalama sertifikası olmadan iPhone'a doğrudan Safari üzerinden kurulabilen; ayrıca hazır **Pairing dosyanızla (`.mobiledevicepairing` / `.plist`)** gerçek `.ipa` uygulamalarını `siboot`, `SideInstaller`, `SideStore` ve `LiveContainer` üzerinden kurmanıza yardımcı olan hibrit bir iOS web mağazasıdır.

## Özellikler

- **LocalDevVPN & Loopback Merkezi (PC'siz Yerel Tünel):**
  - Resmi **`localdevvpn://enable`**, **`localdevvpn://disable`** ve otomatik uygulama geçişli **`localdevvpn://enable?scheme=sidestore|sideinstaller|stikdebug|altstore|ashell-mini`** tek tık kontrolleri.
  - Doğrulanmış **`Tunnel IP`** / **`Device IP`** CIDR ön ayarları (`10.7.1.1/32` & `10.7.0.1/32`, SideStore `/30` düzeltmesi `10.7.1.1/30`, klasik v1.1 `10.7.0.0/24`) ve canlı IP doğrulayıcı.
  - **Clash Mi `Loopback.yaml` (`/api/pairing/loopback.yaml`)** + tek tık `clashmi://install-config` aktarımı (Uçak Modu / Mobil Veri Modu destekli 1:1 alternatif), **WireGuard `Loopback.conf`** (`/api/pairing/loopback.conf`) ve **`/api/localdevvpn/info`** yapılandırma ucu.
  - iOS 16+ **Kestirmeler (Shortcuts)** otomasyon reçetesi (SideStore / SideInstaller / StikDebug açılırken LocalDevVPN'i arka planda otomatik başlatma).
- **Pairing Dosyası Doğrulama & Hazırlama Merkezi (Yalnızca RAM İçi):**
  - `.mobiledevicepairing`, `.plist`, `.xml` veya `.zip` (macOS AppleDouble temizlemeli) pairing dosyalarını sunucuda **hiç saklamadan** yalnızca bellek içinde doğrular.
  - **Lockdown** (`HostCertificate`, `HostPrivateKey`, `DeviceCertificate`, `HostID`, `SystemBUID`) ve **RemotePairing / RPPairing** (`Ed25519` anahtar çifti) kayıtlarını kriptografik olarak kontrol eder ve X.509 sertifika süresini gösterir.
  - Temiz XML plist olarak **`ALTPairingFile.mobiledevicepairing`**, **`pairingFile.plist`** dışa aktarımı ve tek tık **`sideinstaller://pairingFile?data=...`** aktarımı sunar.
  - Resmi WireGuard **`Loopback.conf`**, Clash Mi **`Loopback.yaml`** indirmeleri ve ücretsiz **a-Shell mini + `siboot`** sıfırdan kurulum sihirbazını içerir.
- **PC'siz & Sertifikasız WebClip Mağazası (`.mobileconfig` & PWA):**
  - AltPocket'i ve mağazadaki tüm WebClip uygulamalarını tek dokunuşla indirilen Apple Yapılandırma Profili (`.mobileconfig`) veya Safari **Ana Ekrana Ekle** ile iPhone Ana Ekranına tam ekran kurabilirsiniz.
  - **Özel WebClip Oluşturucu:** Herhangi bir `https://` web sitesini özel renkli PNG simgesiyle tam ekran iPhone kısayoluna dönüştürün.
- **Canlı AltStore Kaynak Okuyucu & Tek Tık `.IPA` Kurulumu:**
  - `AltStore`, `SideStore Resmi`, `SideStore Topluluk Seçkisi`, `SideInstaller`, `LiveContainer + SideStore` ve `UTM` kaynaklarıyla önceden yüklü gelir.
  - Tek tık **`sidestore://source`**, **`altstore://source`**, **`sidestore://install`**, **`sideinstaller://install`**, **`localdevvpn://enable?scheme=sidestore`** bağlantıları ve kopyalanabilir **`siboot install`** komutları sunar.
  - Beğendiğiniz `.ipa` uygulamalarını **`ipa_pairing`** olarak **Uygulamalarım** listesine kaydedebilirsiniz.
- **OTA Kurulum & İnceleme Araçları:**
  - **`.IPA` İnceleyici:** `.ipa` paketlerinin `Info.plist`, imza durumu ve gömülü `embedded.mobileprovision` bilgilerini analiz edin.
  - **Sertifika Doğrulayıcı:** `.p12` + `.mobileprovision` dosyalarının geçerliliğini ve eşleşmesini yalnızca RAM'de test edin.
  - **Safari OTA (`itms-services://`) Manifest Oluşturucu:** İmzalı `.ipa` bağlantıları için HTTPS `manifest.plist` üretin.

## Geliştirme ve Çalıştırma

```bash
bun install
npm run build
npm start
```

Sunucu varsayılan olarak `http://localhost:8080` (veya `PORT` ortam değişkeni) üzerinde çalışır.
