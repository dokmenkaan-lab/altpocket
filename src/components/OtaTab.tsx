import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileArchive,
  KeyRound,
  Link2,
  ShieldCheck,
  Smartphone,
  Trash2,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  CertInspectionResult,
  IpaInspectionResult,
  OtaManifestRecord,
  OtaPrefill,
} from '../types';

interface OtaTabProps {
  user: User | null;
  manifests: OtaManifestRecord[];
  prefill: OtaPrefill | null;
  onClearPrefill: () => void;
  onCreateManifest: (payload: OtaPrefill) => Promise<{ itmsUrl: string; manifestUrl: string } | null>;
  onDeleteManifest: (id: string) => Promise<void>;
  onGoToBrowse: () => void;
}

type OtaSubTab = 'manifest' | 'inspect-ipa' | 'inspect-cert';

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

export function OtaTab({
  user,
  manifests,
  prefill,
  onClearPrefill,
  onCreateManifest,
  onDeleteManifest,
  onGoToBrowse,
}: OtaTabProps) {
  const [subTab, setSubTab] = useState<OtaSubTab>('manifest');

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

  return (
    <div className="stack">
      <div className="notice warn">
        <AlertTriangle size={19} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          <strong>Şu an sertifikan yoksa bu ekran yine de hazır:</strong> İmzalı bir{' '}
          <code>.ipa</code> bağlantısı veya ileride edineceğin <code>.p12</code> +{' '}
          <code>.mobileprovision</code> sertifikasıyla doğrudan Safari üzerinden (PC&apos;siz){' '}
          <code>itms-services://</code> OTA kurulum bağlantısı oluşturabilir, <code>.ipa</code>{' '}
          ve sertifika dosyalarını hemen şimdi inceleyebilirsin. Sertifikasız hemen kurulum için{' '}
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
          sekmesini kullanabilirsin.
        </div>
      </div>

      <div className="segmented" role="group" aria-label="OTA Araçları">
        <button
          type="button"
          aria-pressed={subTab === 'manifest'}
          onClick={() => setSubTab('manifest')}
        >
          OTA Kurulum Linki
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
          Sertifika Kontrol
        </button>
      </div>

      {subTab === 'manifest' && (
        <div className="stack">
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
