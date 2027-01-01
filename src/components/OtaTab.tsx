import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileArchive,
  FileCheck2,
  KeyRound,
  Link2,
  ShieldCheck,
  Smartphone,
  Trash2,
  Wifi,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  CertInspectionResult,
  IpaInspectionResult,
  OtaManifestRecord,
  OtaPrefill,
  PairingInspectionResult,
} from '../types';
import { LocalDevVpnPanel, LocalDevVpnQuickBar } from './LocalDevVpnPanel';

export type OtaSubTab = 'pairing' | 'localdevvpn' | 'manifest' | 'inspect-ipa' | 'inspect-cert';

interface OtaTabProps {
  user: User | null;
  manifests: OtaManifestRecord[];
  prefill: OtaPrefill | null;
  initialSubTab?: OtaSubTab | null;
  onClearInitialSubTab?: () => void;
  onClearPrefill: () => void;
  onCreateManifest: (payload: OtaPrefill) => Promise<{ itmsUrl: string; manifestUrl: string } | null>;
  onDeleteManifest: (id: string) => Promise<void>;
  onGoToBrowse: () => void;
  onGoToSources?: () => void;
  onNotify?: (msg: string) => void;
}

type WizardMode = 'fresh' | 'installed';

const SIBOOT_INSTALL_CMD =
  'curl -fsSL https://raw.githubusercontent.com/FrizzleM/siboot/main/ashell/install.sh | sh';

function formatDate(iso: string): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('tr-TR', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function triggerTextDownload(content: string, filename: string, mime = 'application/octet-stream') {
  const blob = new Blob([content], { type: mime });
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}

export function OtaTab({
  user,
  manifests,
  prefill,
  initialSubTab,
  onClearInitialSubTab,
  onClearPrefill,
  onCreateManifest,
  onDeleteManifest,
  onGoToBrowse,
  onGoToSources,
  onNotify,
}: OtaTabProps) {
  const [subTab, setSubTab] = useState<OtaSubTab>(() => initialSubTab || 'pairing');
  const [wizardMode, setWizardMode] = useState<WizardMode>('fresh');
  const [copiedKey, setCopiedKey] = useState('');

  // Pairing File state
  const [pairingFile, setPairingFile] = useState<File | null>(null);
  const [pairingLoading, setPairingLoading] = useState(false);
  const [pairingError, setPairingError] = useState('');
  const [pairingResult, setPairingResult] = useState<PairingInspectionResult | null>(null);

  // Manifest form state
  const [title, setTitle] = useState('');
  const [bundleId, setBundleId] = useState('');
  const [bundleVersion, setBundleVersion] = useState('1.0');
  const [ipaUrl, setIpaUrl] = useState('');
  const [iconUrl, setIconUrl] = useState('');
  const [creatingManifest, setCreatingManifest] = useState(false);
  const [createdLinks, setCreatedLinks] = useState<{ itmsUrl: string; manifestUrl: string } | null>(null);

  // IPA Inspector state
  const [ipaFile, setIpaFile] = useState<File | null>(null);
  const [ipaLoading, setIpaLoading] = useState(false);
  const [ipaError, setIpaError] = useState('');
  const [ipaResult, setIpaResult] = useState<IpaInspectionResult | null>(null);

  // Cert Inspector state
  const [p12File, setP12File] = useState<File | null>(null);
  const [provFile, setProvFile] = useState<File | null>(null);
  const [p12Password, setP12Password] = useState('');
  const [certLoading, setCertLoading] = useState(false);
  const [certError, setCertError] = useState('');
  const [certResult, setCertResult] = useState<CertInspectionResult | null>(null);

  useEffect(() => {
    if (initialSubTab) {
      setSubTab(initialSubTab);
      onClearInitialSubTab?.();
    }
  }, [initialSubTab, onClearInitialSubTab]);

  useEffect(() => {
    if (prefill) {
      setTitle(prefill.title);
      setBundleId(prefill.bundleId);
      setBundleVersion(prefill.bundleVersion || '1.0');
      setIpaUrl(prefill.ipaUrl);
      setIconUrl(prefill.iconUrl || '');
      setSubTab('manifest');
      onClearPrefill();
    }
  }, [prefill, onClearPrefill]);

  const handleCopy = async (text: string, key: string, successLabel: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onNotify?.(successLabel);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? '' : prev));
      }, 2200);
    } catch {
      onNotify?.('Kopyalama desteklenmedi; metni seçip kopyalayabilirsin.');
    }
  };

  const handleInspectPairing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pairingFile) return;
    setPairingError('');
    setPairingResult(null);
    setPairingLoading(true);
    try {
      const fd = new FormData();
      fd.append('pairing', pairingFile);
      const resp = await fetch('/api/pairing/inspect', { method: 'POST', body: fd });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Pairing dosyası doğrulanamadı.');
      setPairingResult(data as PairingInspectionResult);
      onNotify?.('Pairing dosyası doğrulandı ve dışa aktarmaya hazır.');
    } catch (err) {
      setPairingError(err instanceof Error ? err.message : 'Pairing dosyası analiz hatası.');
    } finally {
      setPairingLoading(false);
    }
  };

  const handleManifestSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!e.currentTarget.reportValidity()) return;
    setCreatingManifest(true);
    try {
      const result = await onCreateManifest({
        title: title.trim(),
        bundleId: bundleId.trim(),
        bundleVersion: bundleVersion.trim() || '1.0',
        ipaUrl: ipaUrl.trim(),
        iconUrl: iconUrl.trim(),
      });
      if (result) {
        setCreatedLinks(result);
      }
    } finally {
      setCreatingManifest(false);
    }
  };

  const handleInspectIpa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ipaFile) return;
    setIpaError('');
    setIpaResult(null);
    setIpaLoading(true);
    try {
      const fd = new FormData();
      fd.append('ipa', ipaFile);
      const resp = await fetch('/api/ipa/inspect', { method: 'POST', body: fd });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'IPA incelenemedi.');
      setIpaResult(data as IpaInspectionResult);
    } catch (err) {
      setIpaError(err instanceof Error ? err.message : 'IPA analiz hatası.');
    } finally {
      setIpaLoading(false);
    }
  };

  const handleInspectCert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!p12File) return;
    setCertError('');
    setCertResult(null);
    setCertLoading(true);
    try {
      const fd = new FormData();
      fd.append('p12', p12File);
      if (provFile) fd.append('provision', provFile);
      fd.append('password', p12Password);
      const resp = await fetch('/api/cert/inspect', { method: 'POST', body: fd });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Sertifika doğrulanamadı.');
      setCertResult(data as CertInspectionResult);
    } catch (err) {
      setCertError(err instanceof Error ? err.message : 'Sertifika analiz hatası.');
    } finally {
      setCertLoading(false);
    }
  };

  const recordTypeLabel = (rt: PairingInspectionResult['recordType']) => {
    if (rt === 'combined') return 'Lockdown + RemotePairing (Çift Kayıt)';
    if (rt === 'lockdown') return 'Lockdown (VPNsiz Doğrudan Bağlantı)';
    return 'RemotePairing (LocalDevVPN / Loopback)';
  };

  return (
    <div className="stack">
      <div className="segmented" role="group" aria-label="Pairing ve IPA Araçları" style={{ overflowX: 'auto' }}>
        <button
          type="button"
          aria-pressed={subTab === 'pairing'}
          onClick={() => setSubTab('pairing')}
        >
          Pairing Kurulum
        </button>
        <button
          type="button"
          aria-pressed={subTab === 'localdevvpn'}
          onClick={() => setSubTab('localdevvpn')}
        >
          LocalDevVPN
        </button>
        <button
          type="button"
          aria-pressed={subTab === 'manifest'}
          onClick={() => setSubTab('manifest')}
        >
          OTA Linki
        </button>
        <button
          type="button"
          aria-pressed={subTab === 'inspect-ipa'}
          onClick={() => setSubTab('inspect-ipa')}
        >
          .IPA İncele
        </button>
        <button
          type="button"
          aria-pressed={subTab === 'inspect-cert'}
          onClick={() => setSubTab('inspect-cert')}
        >
          Sertifika
        </button>
      </div>

      {subTab === 'pairing' && (
        <div className="stack">
          <LocalDevVpnQuickBar compact onOpenFullPanel={() => setSubTab('localdevvpn')} />

          <div className="notice info">
            <ShieldCheck size={19} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong>Gizlilik Garantisi (Yalnızca Bellek İçi):</strong> Seçtiğin{' '}
              <code>.mobiledevicepairing</code> / <code>.plist</code> / <code>.zip</code> dosyası
              yalnızca anlık doğrulama için RAM&apos;de okunur; sunucuya, diske veya veritabanına
              asla kaydedilmez.
            </div>
          </div>

          {/* 1. Pairing File Validator & Normalizer */}
          <section className="card stack">
            <div>
              <h2 style={{ margin: '0 0 6px', fontSize: '1.08rem' }}>
                Pairing Dosyasını Doğrula &amp; Hazırla
              </h2>
              <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--muted)' }}>
                iLoader, idevice_pair, jitterbugpair veya SideStore&apos;dan aldığın pairing dosyasını
                (veya <code>.zip</code> paketini) seç; Lockdown ve Ed25519 RemotePairing anahtarlarını
                doğrulayıp tüm iOS araçlarına hazır hale getirelim.
              </p>
            </div>

            <form className="form-stack" onSubmit={handleInspectPairing}>
              <div className="field">
                <label htmlFor="pairing-file">
                  Pairing Dosyası Seç (.mobiledevicepairing / .plist / .xml / .zip)
                </label>
                <input
                  id="pairing-file"
                  type="file"
                  accept=".mobiledevicepairing,.plist,.xml,.zip,application/octet-stream,application/zip"
                  onChange={(e) => setPairingFile(e.target.files?.[0] || null)}
                  required
                />
              </div>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={!pairingFile || pairingLoading}
              >
                <FileCheck2 size={16} aria-hidden="true" />
                {pairingLoading ? 'Doğrulanıyor...' : 'Pairing Dosyasını Doğrula'}
              </button>
            </form>

            {pairingError && (
              <div className="notice danger" role="alert">
                {pairingError}
              </div>
            )}

            {pairingResult && (
              <div className="stack">
                <div className="badge-row">
                  <span className="pill-tag success">
                    <CheckCircle2 size={12} aria-hidden="true" />
                    {recordTypeLabel(pairingResult.recordType)}
                  </span>
                  {pairingResult.extractedFromZip && (
                    <span className="pill-tag brand">ZIP&apos;ten Çıkarıldı</span>
                  )}
                  <span className="pill-tag">
                    {pairingResult.sourceFormat === 'binary-plist' ? 'Binary Plist' : 'XML Plist'}
                  </span>
                  {pairingResult.ed25519Verified && (
                    <span className="pill-tag success">Ed25519 Doğrulandı</span>
                  )}
                  {pairingResult.hasLockdown && pairingResult.hostCertExpired !== null && (
                    <span
                      className={`pill-tag ${pairingResult.hostCertExpired ? 'danger' : 'success'}`}
                    >
                      {pairingResult.hostCertExpired ? 'X.509 Süresi Dolmuş' : 'X.509 Geçerli'}
                    </span>
                  )}
                </div>

                <div className={`notice ${pairingResult.supportsDirectNoVpn ? 'success' : 'warn'}`}>
                  <Wifi size={18} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
                  <div>
                    {pairingResult.supportsDirectNoVpn ? (
                      <>
                        <strong>Harika — VPN&apos;siz Doğrudan Bağlantı Destekleniyor:</strong> Bu
                        dosyada <code>Lockdown</code> kaydı bulunduğu için <strong>siboot</strong> ve{' '}
                        <strong>SideInstaller</strong>, WireGuard açmadan doğrudan Wi-Fi veya Kişisel
                        Erişim Noktası (Hotspot) üzerinden iPhone&apos;una bağlanabilir.
                      </>
                    ) : (
                      <>
                        <strong>LocalDevVPN / Loopback Gerekli:</strong> Bu dosya yalnızca{' '}
                        <code>RemotePairing</code> kaydı içeriyor. <strong>LocalDevVPN</strong>{' '}
                        tünelini açarak (veya <strong>Clash Mi</strong> için <code>Loopback.yaml</code>{' '}
                        / <strong>WireGuard</strong> için <code>Loopback.conf</code> kullanarak)
                        Wi-Fi ya da Mobil Veri Modu üzerinden bağlanabilirsin.
                      </>
                    )}
                  </div>
                </div>

                <div className="kv-grid">
                  <div className="kv-item">
                    <div className="kv-label">Kayıt Türü</div>
                    <div className="kv-value">{pairingResult.recordType}</div>
                  </div>
                  <div className="kv-item">
                    <div className="kv-label">UDID</div>
                    <div className="kv-value" style={{ fontSize: '0.78rem' }}>
                      {pairingResult.udid || '—'}
                    </div>
                  </div>
                  <div className="kv-item">
                    <div className="kv-label">Host ID / Identifier</div>
                    <div className="kv-value" style={{ fontSize: '0.76rem' }}>
                      {pairingResult.hostId || pairingResult.remoteIdentifier || '—'}
                    </div>
                  </div>
                  <div className="kv-item">
                    <div className="kv-label">Bağlantı Modu</div>
                    <div className="kv-value">
                      {pairingResult.supportsDirectNoVpn
                        ? "Doğrudan (VPN'siz) + LocalDevVPN"
                        : 'LocalDevVPN / Loopback'}
                    </div>
                  </div>
                  {pairingResult.hostCertNotAfter && (
                    <div className="kv-item">
                      <div className="kv-label">Host Sertifika Bitişi</div>
                      <div className="kv-value">{formatDate(pairingResult.hostCertNotAfter)}</div>
                    </div>
                  )}
                  {pairingResult.wifiMac && (
                    <div className="kv-item">
                      <div className="kv-label">Wi-Fi MAC</div>
                      <div className="kv-value">{pairingResult.wifiMac}</div>
                    </div>
                  )}
                </div>

                <div>
                  <h3 style={{ margin: '0 0 8px', fontSize: '0.9rem' }}>Uyumlu Uygulamalar</h3>
                  <div className="compat-grid">
                    {pairingResult.compatibleApps.map((item) => (
                      <div key={item.name} className="compat-item">
                        <div className="compat-item-title">
                          <CheckCircle2
                            size={14}
                            aria-hidden="true"
                            style={{ color: item.supported ? 'var(--success)' : 'var(--muted)' }}
                          />
                          <span>{item.name}</span>
                        </div>
                        <div className="compat-item-note">{item.note}</div>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 style={{ margin: '0 0 8px', fontSize: '0.9rem' }}>Tek Tıkla Aktar &amp; İndir</h3>
                  <div className="hero-actions">
                    <a
                      className="btn btn-primary"
                      href={`sideinstaller://pairingFile?data=${encodeURIComponent(pairingResult.normalizedBase64)}`}
                    >
                      <Smartphone size={16} aria-hidden="true" />
                      SideInstaller&apos;a Tek Tıkla Aktar
                    </a>
                    <button
                      type="button"
                      className="btn btn-soft"
                      onClick={() => {
                        triggerTextDownload(
                          pairingResult.normalizedXmlPlist,
                          'ALTPairingFile.mobiledevicepairing',
                          'application/x-apple-aspen-config'
                        );
                        onNotify?.('ALTPairingFile.mobiledevicepairing indirildi.');
                      }}
                    >
                      <Download size={15} aria-hidden="true" />
                      ALTPairingFile.mobiledevicepairing
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => {
                        triggerTextDownload(
                          pairingResult.normalizedXmlPlist,
                          'pairingFile.plist',
                          'application/xml'
                        );
                        onNotify?.('pairingFile.plist indirildi.');
                      }}
                    >
                      <Download size={15} aria-hidden="true" />
                      pairingFile.plist
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* 2. PC-less Bootstrap Wizard */}
          <section className="card stack">
            <div>
              <h2 style={{ margin: '0 0 6px', fontSize: '1.08rem' }}>
                PC&apos;siz Kurulum Sihirbazı (Ücretsiz Apple ID ile)
              </h2>
              <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--muted)' }}>
                Pairing dosyan hazır olduğuna göre iPhone&apos;unun durumuna uygun yolu seç:
              </p>
            </div>

            <div className="segmented" role="group" aria-label="Kurulum durumu">
              <button
                type="button"
                aria-pressed={wizardMode === 'fresh'}
                onClick={() => setWizardMode('fresh')}
              >
                İlk Kurulum (Sıfırdan)
              </button>
              <button
                type="button"
                aria-pressed={wizardMode === 'installed'}
                onClick={() => setWizardMode('installed')}
              >
                SideStore / SideInstaller Kurulu
              </button>
            </div>

            {wizardMode === 'fresh' ? (
              <ol className="steps-list">
                <li>
                  <strong>Geliştirici Modunu Aç:</strong> iPhone&apos;da{' '}
                  <strong>Ayarlar → Gizlilik ve Güvenlik → Geliştirici Modu</strong> ayarını aç ve
                  cihazı yeniden başlat (listede görünmüyorsa 3. adımdaki siboot açılınca belirir).
                </li>
                <li>
                  <strong>Ücretsiz Araçları ve Yerel Tüneli Hazırla:</strong>{' '}
                  <strong>a-Shell mini</strong>&apos;yi kur. RemotePairing kullanıyorsan{' '}
                  <strong>LocalDevVPN</strong>&apos;i aç veya <strong>Clash Mi</strong> (
                  <code>Loopback.yaml</code>) / <strong>WireGuard</strong> (<code>Loopback.conf</code>)
                  kullan. Lockdown pairing dosyası çoğu durumda VPN olmadan doğrudan bağlanır.
                  <div className="hero-actions" style={{ marginTop: 8 }}>
                    <a className="btn btn-primary btn-sm" href="localdevvpn://enable?scheme=ashell-mini">
                      <ShieldCheck size={14} aria-hidden="true" />
                      LocalDevVPN Aç
                    </a>
                    <a
                      className="btn btn-secondary btn-sm"
                      href="https://apps.apple.com/app/a-shell-mini/id1543537943"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <ExternalLink size={14} aria-hidden="true" />
                      a-Shell mini
                    </a>
                    <a className="btn btn-soft btn-sm" href="/api/pairing/loopback.yaml">
                      <Download size={14} aria-hidden="true" />
                      Loopback.yaml (Clash Mi)
                    </a>
                    <a className="btn btn-soft btn-sm" href="/api/pairing/loopback.conf">
                      <Download size={14} aria-hidden="true" />
                      Loopback.conf (WG)
                    </a>
                  </div>
                </li>
                <li>
                  <strong>a-Shell mini İçinde siboot&apos;u Çalıştır:</strong> Aşağıdaki resmi komutu
                  kopyalayıp <strong>a-Shell mini</strong>&apos;ye yapıştır ve Return&apos;e bas:
                  <div className="code-copy-box" style={{ marginTop: 8 }}>
                    <code>{SIBOOT_INSTALL_CMD}</code>
                    <button
                      type="button"
                      className="btn btn-soft btn-sm"
                      onClick={() =>
                        handleCopy(SIBOOT_INSTALL_CMD, 'siboot-init', 'siboot kurulum komutu kopyalandı.')
                      }
                    >
                      {copiedKey === 'siboot-init' ? (
                        <>
                          <Check size={14} aria-hidden="true" /> Kopyalandı
                        </>
                      ) : (
                        <>
                          <Copy size={14} aria-hidden="true" /> Kopyala
                        </>
                      )}
                    </button>
                  </div>
                </li>
                <li>
                  <strong>Pairing Dosyanı Seç &amp; SideStore&apos;u Kur:</strong> Açılan{' '}
                  <strong>siboot</strong> ekranında <strong>Tools → Pairing → Import</strong> yolunu
                  izleyip doğruladığın pairing dosyasını seç. Ardından ücretsiz Apple ID&apos;nle giriş
                  yapıp <strong>SideStore</strong> veya <strong>LiveContainer + SideStore</strong>{' '}
                  kurulumunu başlat ve ilk kurulumdan sonra{' '}
                  <strong>Ayarlar → Genel → VPN ve Aygıt Yönetimi</strong> menüsünden güven.
                </li>
              </ol>
            ) : (
              <div className="stack">
                <ol className="steps-list">
                  <li>
                    <strong>LocalDevVPN&apos;i Başlat:</strong> Yenileme veya yeni kurulum öncesinde{' '}
                    <strong>LocalDevVPN</strong> tünelini aç (veya Kestirmeler otomasyonunu kur).
                  </li>
                  <li>
                    <strong>SideInstaller</strong> kullanıyorsan yukarıdaki doğrulama sonuçlarından{' '}
                    <strong>&ldquo;SideInstaller&apos;a Tek Tıkla Aktar&rdquo;</strong> butonuyla
                    pairing dosyasını doğrudan uygulamaya gönderebilirsin.
                  </li>
                  <li>
                    <strong>SideStore</strong> veya <strong>StikDebug</strong> kullanıyorsan{' '}
                    <code>ALTPairingFile.mobiledevicepairing</code> olarak indirip uygulamanın pairing
                    seçim ekranından Dosyalar&apos;dan seç.
                  </li>
                  <li>
                    Artık <strong>Kaynaklar</strong> sekmesinden SideStore, AltStore, SideInstaller
                    ve LiveContainer depolarındaki <code>.ipa</code> uygulamalarını tek tıkla
                    telefonuna kurabilirsin!
                  </li>
                </ol>
                <div className="hero-actions">
                  <button
                    type="button"
                    className="btn btn-soft"
                    onClick={() => setSubTab('localdevvpn')}
                  >
                    <ShieldCheck size={15} aria-hidden="true" />
                    LocalDevVPN Ayarlarını Aç
                  </button>
                  {onGoToSources && (
                    <button type="button" className="btn btn-primary" onClick={onGoToSources}>
                      Kaynaklar &amp; Tek Tık .IPA Kurulumuna Git
                    </button>
                  )}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {subTab === 'localdevvpn' && <LocalDevVpnPanel onNotify={onNotify} />}

      {subTab === 'manifest' && (
        <div className="stack">
          <div className="notice warn">
            <AlertTriangle size={19} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong>OTA Linki İmzalı .IPA İçindir:</strong> Ücretsiz Apple ID + pairing dosyası
              kullanıyorsan <strong>Pairing Kurulum</strong> veya <strong>Kaynaklar</strong>{' '}
              sekmesindeki tek tık <code>SideStore</code> / <code>SideInstaller</code> linklerini
              kullan. Kendi sertifikanla imzalı <code>.ipa</code> için aşağıdaki OTA manifesti
              oluşturabilirsin. Sertifikasız hızlı WebClip için{' '}
              <button
                type="button"
                onClick={onGoToBrowse}
                style={{
                  border: 0,
                  background: 'none',
                  padding: 0,
                  color: 'var(--brand)',
                  fontWeight: 800,
                  cursor: 'pointer',
                  textDecoration: 'underline',
                }}
              >
                Keşfet (WebClip)
              </button>{' '}
              sekmesi her zaman hazır.
            </div>
          </div>

          <div className="card">
            <h2 style={{ margin: '0 0 6px', fontSize: '1.05rem' }}>
              Safari OTA (itms-services://) Kurulum Bağlantısı Oluştur
            </h2>
            <p style={{ margin: '0 0 14px', fontSize: '0.84rem', color: 'var(--muted)' }}>
              Cihazın için imzalanmış bir <code>.ipa</code> dosyasının HTTPS adresini gir; sunucu
              Apple OTA <code>manifest.plist</code> dosyasını oluşturup iPhone&apos;da doğrudan
              kurulum penceresi açan bağlantıyı hazırlar.
            </p>

            <form className="form-stack" onSubmit={handleManifestSubmit} noValidate>
              <div className="field">
                <label htmlFor="ota-title">Uygulama Adı</label>
                <input
                  id="ota-title"
                  type="text"
                  required
                  maxLength={80}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Örn: Delta Emulator"
                  data-error="ota-title-err"
                />
                <div id="ota-title-err" className="error-msg">
                  <span role="img" aria-label="Hata">!</span> Uygulama adı gereklidir.
                </div>
              </div>

              <div className="field">
                <label htmlFor="ota-bundle">Bundle Identifier</label>
                <span id="ota-bundle-hint" className="field-hint">
                  Örn: com.ornek.uygulama (.IPA İncele sekmesinden otomatik öğrenebilirsin)
                </span>
                <input
                  id="ota-bundle"
                  type="text"
                  required
                  maxLength={150}
                  pattern="[a-zA-Z0-9._-]+"
                  value={bundleId}
                  onChange={(e) => setBundleId(e.target.value)}
                  placeholder="com.rileytestut.Delta"
                  aria-describedby="ota-bundle-hint"
                  data-error="ota-bundle-err"
                />
                <div id="ota-bundle-err" className="error-msg">
                  <span role="img" aria-label="Hata">!</span> Geçerli bir Bundle ID girin (harf,
                  rakam, nokta, tire).
                </div>
              </div>

              <div className="field">
                <label htmlFor="ota-version">Sürüm</label>
                <input
                  id="ota-version"
                  type="text"
                  required
                  maxLength={40}
                  value={bundleVersion}
                  onChange={(e) => setBundleVersion(e.target.value)}
                  placeholder="1.0"
                />
              </div>

              <div className="field">
                <label htmlFor="ota-url">İmzalı .IPA HTTPS Adresi</label>
                <span id="ota-url-hint" className="field-hint">
                  iOS yalnızca HTTPS üzerinden sunulan imzalı .ipa dosyalarını kurar.
                </span>
                <input
                  id="ota-url"
                  type="url"
                  required
                  pattern="https://.*"
                  maxLength={1000}
                  value={ipaUrl}
                  onChange={(e) => setIpaUrl(e.target.value)}
                  placeholder="https://example.com/signed-app.ipa"
                  aria-describedby="ota-url-hint"
                  data-error="ota-url-err"
                />
                <div id="ota-url-err" className="error-msg">
                  <span role="img" aria-label="Hata">!</span> Geçerli bir https:// .ipa adresi
                  girin.
                </div>
              </div>

              <button type="submit" className="btn btn-primary" disabled={creatingManifest}>
                <Link2 size={16} aria-hidden="true" />
                {creatingManifest ? 'Manifest Hazırlanıyor...' : 'OTA Kurulum Linki Oluştur'}
              </button>
            </form>
          </div>

          {createdLinks && (
            <div className="card stack">
              <div className="notice success">
                <CheckCircle2 size={18} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                  <strong>OTA Manifest Hazır!</strong> iPhone Safari üzerinden aşağıdaki butona
                  dokunduğunda iOS kurulum onayı penceresi açılır (uygulamanın cihazın için geçerli
                  bir sertifikayla imzalı olması gerekir).
                </div>
              </div>
              <div className="hero-actions">
                <a className="btn btn-primary" href={createdLinks.itmsUrl}>
                  <Smartphone size={16} aria-hidden="true" />
                  iPhone&apos;a Doğrudan Kur (Safari)
                </a>
                <a
                  className="btn btn-secondary"
                  href={createdLinks.manifestUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  manifest.plist Görüntüle
                </a>
              </div>
            </div>
          )}

          {user && manifests.length > 0 && (
            <section className="stack">
              <h3 style={{ margin: '6px 0 0', fontSize: '1rem' }}>
                Kayıtlı OTA Manifestlerin ({manifests.length})
              </h3>
              {manifests.map((m) => {
                const manifestUrl = `${window.location.origin}/api/ota/manifest/${m.id}.plist`;
                const itmsUrl = `itms-services://?action=download-manifest&url=${encodeURIComponent(manifestUrl)}`;
                return (
                  <div key={m.id} className="card row-between">
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 800 }}>
                        {m.title} <span className="pill-tag">v{m.bundleVersion}</span>
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
                        {m.bundleId}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <a className="btn btn-soft btn-sm" href={itmsUrl}>
                        OTA KUR
                      </a>
                      <button
                        type="button"
                        className="btn btn-danger-soft btn-sm"
                        aria-label={`${m.title} manifestini sil`}
                        onClick={() => onDeleteManifest(m.id)}
                      >
                        <Trash2 size={14} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </section>
          )}
        </div>
      )}

      {subTab === 'inspect-ipa' && (
        <div className="card stack">
          <div>
            <h2 style={{ margin: '0 0 6px', fontSize: '1.05rem' }}>
              .IPA Paketi İnceleyici (Sertifika Gerektirmez)
            </h2>
            <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--muted)' }}>
              Telefonundaki herhangi bir <code>.ipa</code> dosyasını seçerek <code>Info.plist</code>{' '}
              bilgilerini, imza durumunu ve gömülü <code>embedded.mobileprovision</code> profilini
              anında gör. Dosyalar sunucuda saklanmaz.
            </p>
          </div>

          <form className="form-stack" onSubmit={handleInspectIpa}>
            <div className="field">
              <label htmlFor="ipa-file">.IPA Dosyası Seç (maks. 80 MB)</label>
              <input
                id="ipa-file"
                type="file"
                accept=".ipa,application/octet-stream"
                onChange={(e) => setIpaFile(e.target.files?.[0] || null)}
                required
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={!ipaFile || ipaLoading}>
              <FileArchive size={16} aria-hidden="true" />
              {ipaLoading ? 'İnceleniyor...' : 'IPA Bilgilerini Analiz Et'}
            </button>
          </form>

          {ipaError && (
            <div className="notice danger" role="alert">
              {ipaError}
            </div>
          )}

          {ipaResult && (
            <div className="stack">
              <div className="badge-row">
                <span className={`pill-tag ${ipaResult.hasCodeSignature ? 'success' : 'warn'}`}>
                  {ipaResult.hasCodeSignature ? 'Kod İmzası Mevcut' : 'İmzasız IPA'}
                </span>
                {ipaResult.embeddedProvision && (
                  <span
                    className={`pill-tag ${ipaResult.embeddedProvision.isExpired ? 'danger' : 'brand'}`}
                  >
                    {ipaResult.embeddedProvision.profileType}
                  </span>
                )}
              </div>

              <div className="kv-grid">
                <div className="kv-item">
                  <div className="kv-label">Uygulama</div>
                  <div className="kv-value">{ipaResult.appName}</div>
                </div>
                <div className="kv-item">
                  <div className="kv-label">Bundle ID</div>
                  <div className="kv-value">{ipaResult.bundleId || '—'}</div>
                </div>
                <div className="kv-item">
                  <div className="kv-label">Sürüm</div>
                  <div className="kv-value">
                    {ipaResult.version} {ipaResult.buildVersion ? `(${ipaResult.buildVersion})` : ''}
                  </div>
                </div>
                <div className="kv-item">
                  <div className="kv-label">Minimum iOS</div>
                  <div className="kv-value">{ipaResult.minOsVersion || '—'}</div>
                </div>
              </div>

              {ipaResult.embeddedProvision && (
                <div className="kv-grid">
                  <div className="kv-item">
                    <div className="kv-label">Takım (Team)</div>
                    <div className="kv-value">{ipaResult.embeddedProvision.teamName || '—'}</div>
                  </div>
                  <div className="kv-item">
                    <div className="kv-label">Profil Bitiş</div>
                    <div className="kv-value">
                      {formatDate(ipaResult.embeddedProvision.expirationDate)}
                    </div>
                  </div>
                  <div className="kv-item">
                    <div className="kv-label">Kayıtlı Cihaz</div>
                    <div className="kv-value">
                      {ipaResult.embeddedProvision.provisionsAllDevices
                        ? 'Tüm Cihazlar (Enterprise)'
                        : `${ipaResult.embeddedProvision.provisionedDevicesCount} UDID`}
                    </div>
                  </div>
                </div>
              )}

              <button
                type="button"
                className="btn btn-soft btn-sm"
                onClick={() => {
                  setTitle(ipaResult.appName);
                  setBundleId(ipaResult.bundleId);
                  setBundleVersion(ipaResult.version);
                  setSubTab('manifest');
                }}
              >
                Bu Bilgileri OTA Formuna Aktar
              </button>
            </div>
          )}
        </div>
      )}

      {subTab === 'inspect-cert' && (
        <div className="card stack">
          <div>
            <h2 style={{ margin: '0 0 6px', fontSize: '1.05rem' }}>
              .p12 ve .mobileprovision Sertifika Doğrulayıcı
            </h2>
            <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--muted)' }}>
              İleride bir Apple imzalama sertifikası edindiğinde geçerlilik süresini, özel anahtar
              durumunu ve <code>.p12</code> + <code>.mobileprovision</code> eşleşmesini burada
              güvenle test edebilirsin. Sertifika ve parolan yalnızca RAM&apos;de okunur ve asla
              kaydedilmez.
            </p>
          </div>

          <form className="form-stack" onSubmit={handleInspectCert}>
            <div className="field">
              <label htmlFor="p12-file">.p12 Sertifika Dosyası</label>
              <input
                id="p12-file"
                type="file"
                accept=".p12,.pfx"
                onChange={(e) => setP12File(e.target.files?.[0] || null)}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="p12-pass">.p12 Parolası</label>
              <input
                id="p12-pass"
                type="password"
                value={p12Password}
                onChange={(e) => setP12Password(e.target.value)}
                placeholder="Sertifika parolası (yoksa boş bırak)"
                autoComplete="off"
              />
            </div>

            <div className="field">
              <label htmlFor="prov-file">.mobileprovision Dosyası (İsteğe Bağlı)</label>
              <input
                id="prov-file"
                type="file"
                accept=".mobileprovision"
                onChange={(e) => setProvFile(e.target.files?.[0] || null)}
              />
            </div>

            <button type="submit" className="btn btn-primary" disabled={!p12File || certLoading}>
              <KeyRound size={16} aria-hidden="true" />
              {certLoading ? 'Kontrol Ediliyor...' : 'Sertifikayı Doğrula'}
            </button>
          </form>

          {certError && (
            <div className="notice danger" role="alert">
              {certError}
            </div>
          )}

          {certResult && (
            <div className="stack">
              <div className="badge-row">
                <span className={`pill-tag ${certResult.certificate.isExpired ? 'danger' : 'success'}`}>
                  {certResult.certificate.isExpired ? 'Süresi Dolmuş' : 'Sertifika Geçerli'}
                </span>
                <span className={`pill-tag ${certResult.certificate.hasPrivateKey ? 'success' : 'danger'}`}>
                  {certResult.certificate.hasPrivateKey ? 'Private Key Var' : 'Private Key Eksik'}
                </span>
                {certResult.certMatchesProvision !== null && (
                  <span className={`pill-tag ${certResult.certMatchesProvision ? 'success' : 'danger'}`}>
                    <ShieldCheck size={12} aria-hidden="true" />
                    {certResult.certMatchesProvision
                      ? 'Profille Eşleşiyor'
                      : 'Profille Eşleşmiyor!'}
                  </span>
                )}
              </div>

              <div className="kv-grid">
                <div className="kv-item">
                  <div className="kv-label">Sertifika Sahibi (CN)</div>
                  <div className="kv-value">{certResult.certificate.commonName || '—'}</div>
                </div>
                <div className="kv-item">
                  <div className="kv-label">Team ID</div>
                  <div className="kv-value">{certResult.certificate.teamId || '—'}</div>
                </div>
                <div className="kv-item">
                  <div className="kv-label">Bitiş Tarihi</div>
                  <div className="kv-value">{formatDate(certResult.certificate.notAfter)}</div>
                </div>
                <div className="kv-item">
                  <div className="kv-label">SHA-1 Parmak İzi</div>
                  <div className="kv-value" style={{ fontSize: '0.74rem' }}>
                    {certResult.certificate.sha1Fingerprint}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
