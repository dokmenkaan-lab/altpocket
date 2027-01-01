import React, { useMemo, useState } from 'react';
import {
  Download,
  ExternalLink,
  Plus,
  Search,
  Smartphone,
  Sparkles,
  BookmarkPlus,
  Check,
  Trash2,
  Share,
  KeyRound,
  Rss,
  Shield,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { WebAppCategory, WebAppRecord } from '../types';
import { Modal } from './Modal';

interface BrowseTabProps {
  apps: WebAppRecord[];
  loading: boolean;
  user: User | null;
  isStandalone: boolean;
  savedUrls: Set<string>;
  onSaveToMyApps: (app: WebAppRecord) => Promise<void>;
  onCreateWebApp: (payload: Omit<WebAppRecord, 'id' | 'ownerId' | 'isCurated' | 'createdAt'>) => Promise<boolean>;
  onDeleteWebApp: (appId: string) => Promise<void>;
  onOpenInstallGuide: () => void;
  onGoToPairing: () => void;
  onGoToLocalDevVpn: () => void;
  onGoToSources: () => void;
}

const CATEGORIES: { id: 'all' | WebAppCategory; label: string }[] = [
  { id: 'all', label: 'Tümü' },
  { id: 'emulator', label: 'Emülatör' },
  { id: 'game', label: 'Oyun' },
  { id: 'tool', label: 'Araçlar' },
  { id: 'design', label: 'Tasarım' },
  { id: 'dev', label: 'Geliştirici' },
  { id: 'productivity', label: 'Üretkenlik' },
  { id: 'custom', label: 'Topluluk / Özel' },
];

const COLOR_SWATCHES = [
  '#008084',
  '#2563eb',
  '#6d28d9',
  '#e11d48',
  '#ea580c',
  '#059669',
  '#334155',
];

export function buildMobileConfigUrl(app: {
  name: string;
  url: string;
  accentColor: string;
  iconLetter: string;
  iconUrl?: string;
  fullScreen: boolean;
}): string {
  const params = new URLSearchParams({
    name: app.name,
    url: app.url,
    color: app.accentColor,
    letter: app.iconLetter,
    fullScreen: String(app.fullScreen),
  });
  if (app.iconUrl) params.set('iconUrl', app.iconUrl);
  return `/api/mobileconfig?${params.toString()}`;
}

export function getAppIconSrc(app: {
  iconUrl?: string;
  iconLetter: string;
  accentColor: string;
}): string {
  if (app.iconUrl && app.iconUrl.startsWith('https://')) {
    return app.iconUrl;
  }
  const params = new URLSearchParams({
    letter: app.iconLetter || 'A',
    bg: app.accentColor || '#008084',
    size: '180',
  });
  return `/api/icon.png?${params.toString()}`;
}

export function BrowseTab({
  apps,
  loading,
  user,
  isStandalone,
  savedUrls,
  onSaveToMyApps,
  onCreateWebApp,
  onDeleteWebApp,
  onOpenInstallGuide,
  onGoToPairing,
  onGoToLocalDevVpn,
  onGoToSources,
}: BrowseTabProps) {
  const [queryText, setQueryText] = useState('');
  const [category, setCategory] = useState<'all' | WebAppCategory>('all');
  const [selectedApp, setSelectedApp] = useState<WebAppRecord | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  // Create WebClip form state
  const [name, setName] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [description, setDescription] = useState('');
  const [url, setUrl] = useState('');
  const [developer, setDeveloper] = useState('');
  const [formCategory, setFormCategory] = useState<WebAppCategory>('custom');
  const [accentColor, setAccentColor] = useState('#008084');
  const [fullScreen, setFullScreen] = useState(true);
  const [isPublic, setIsPublic] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const filteredApps = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return apps.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.developer.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    });
  }, [apps, category, queryText]);

  const handleCreateSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (!form.reportValidity()) return;

    setSubmitting(true);
    try {
      const cleanName = name.trim();
      const letter = cleanName
        .split(/\s+/)
        .map((w) => w[0])
        .join('')
        .slice(0, 2)
        .toUpperCase() || 'AP';

      const ok = await onCreateWebApp({
        name: cleanName,
        subtitle: subtitle.trim() || 'Özel iPhone WebClip kısayolu',
        description:
          description.trim() ||
          `${cleanName} web uygulamasını PC olmadan iPhone Ana Ekranından tam ekran açın.`,
        url: url.trim(),
        developer: (developer.trim() || user?.displayName || 'Kullanıcı').slice(0, 60),
        category: formCategory,
        accentColor,
        iconLetter: letter,
        iconUrl: '',
        fullScreen,
        isPublic,
      });

      if (ok) {
        setName('');
        setSubtitle('');
        setDescription('');
        setUrl('');
        setDeveloper('');
        setFormCategory('custom');
        setAccentColor('#008084');
        setFullScreen(true);
        setIsPublic(false);
        setCreateOpen(false);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="stack">
      {!isStandalone && (
        <section className="hero-install-banner" aria-label="AltPocket Kurulum">
          <div className="hero-install-top">
            <div>
              <span className="hero-badge">
                <Sparkles size={13} aria-hidden="true" />
                PC ve Sertifika Gerektirmez
              </span>
              <h2>AltPocket&apos;i Doğrudan iPhone&apos;una Kur</h2>
              <p>
                Bilgisayar, AltServer veya Apple geliştirici sertifikası olmadan AltPocket&apos;i
                iPhone Ana Ekranına tam ekran uygulama olarak ekleyebilirsin.
              </p>
            </div>
          </div>
          <div className="hero-actions">
            <a className="btn btn-white" href="/api/mobileconfig/self">
              <Download size={16} aria-hidden="true" />
              iOS Profili İndir (.mobileconfig)
            </a>
            <button type="button" className="btn btn-glass" onClick={onOpenInstallGuide}>
              <Share size={16} aria-hidden="true" />
              Safari&apos;den Ana Ekrana Ekle
            </button>
          </div>
        </section>
      )}

      <section className="pairing-callout" aria-label="Pairing Dosyası ve LocalDevVPN">
        <div>
          <h3>Pairing Dosyan &amp; LocalDevVPN Hazır mı? PC&apos;siz Gerçek .IPA Kur</h3>
          <p>
            <code>.mobiledevicepairing</code> / <code>.plist</code> dosyanı doğrula,{' '}
            <strong>LocalDevVPN</strong>&apos;i tek tıkla başlat ve SideStore, SideInstaller veya
            LiveContainer ile gerçek <code>.ipa</code> uygulamalarını kur.
          </p>
        </div>
        <div className="hero-actions">
          <button type="button" className="btn btn-primary btn-sm" onClick={onGoToPairing}>
            <KeyRound size={15} aria-hidden="true" />
            Pairing &amp; IPA
          </button>
          <button type="button" className="btn btn-soft btn-sm" onClick={onGoToLocalDevVpn}>
            <Shield size={15} aria-hidden="true" />
            LocalDevVPN
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onGoToSources}>
            <Rss size={15} aria-hidden="true" />
            Kaynaklar
          </button>
        </div>
      </section>

      <div className="row-between">
        <div className="search-bar" style={{ flex: 1, marginBottom: 0 }}>
          <Search size={18} aria-hidden="true" style={{ color: 'var(--muted)' }} />
          <input
            type="search"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Emülatör, araç veya WebClip ara..."
            aria-label="Uygulama ara"
          />
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setCreateOpen(true)}
        >
          <Plus size={17} aria-hidden="true" />
          Özel WebClip Oluştur
        </button>
      </div>

      <div className="chip-scroller" role="group" aria-label="Kategoriler">
        {CATEGORIES.map((c) => (
          <button
            key={c.id}
            type="button"
            className="chip"
            aria-pressed={category === c.id}
            onClick={() => setCategory(c.id)}
          >
            {c.label}
          </button>
        ))}
      </div>

      <div className="section-head" style={{ marginTop: 0 }}>
        <h2>PC&apos;siz Kurulabilir Uygulamalar</h2>
        <span className="pill-tag brand">{filteredApps.length} uygulama</span>
      </div>

      {loading ? (
        <div className="card empty-state">Uygulama vitrini yükleniyor...</div>
      ) : filteredApps.length === 0 ? (
        <div className="card empty-state">
          <Smartphone size={32} aria-hidden="true" />
          <h3>Sonuç bulunamadı</h3>
          <p>Farklı bir arama kelimesi dene veya kendi özel WebClip uygulamanı oluştur.</p>
        </div>
      ) : (
        <div className="apps-grid">
          {filteredApps.map((app) => {
            const isSaved = savedUrls.has(app.url);
            return (
              <article key={app.id} className="app-card">
                <button
                  type="button"
                  className="app-card-main"
                  onClick={() => setSelectedApp(app)}
                >
                  <img
                    className="app-icon-squircle"
                    src={getAppIconSrc(app)}
                    alt={`${app.name} simgesi`}
                    width={56}
                    height={56}
                    loading="lazy"
                  />
                  <div className="app-meta">
                    <h3 className="app-name">{app.name}</h3>
                    <p className="app-sub">{app.subtitle}</p>
                    <div className="badge-row">
                      <span className="pill-tag brand">PC&apos;siz WebClip</span>
                      {!app.isCurated && (
                        <span className="pill-tag">
                          {app.isPublic ? 'Topluluk' : 'Özel'}
                        </span>
                      )}
                      {isSaved && <span className="pill-tag success">Kayıtlı</span>}
                    </div>
                  </div>
                </button>
                <a
                  className="btn btn-soft btn-sm"
                  href={buildMobileConfigUrl(app)}
                  aria-label={`${app.name} profilini indir`}
                >
                  KUR
                </a>
              </article>
            );
          })}
        </div>
      )}

      {/* App Detail Native Modal */}
      <Modal
        open={Boolean(selectedApp)}
        onClose={() => setSelectedApp(null)}
        title={selectedApp?.name || 'Uygulama Detayı'}
      >
        {selectedApp && (
          <div className="stack">
            <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
              <img
                className="app-icon-squircle"
                src={getAppIconSrc(selectedApp)}
                alt=""
                width={68}
                height={68}
                style={{ width: 68, height: 68, borderRadius: 16 }}
              />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 800, fontSize: '1.1rem' }}>{selectedApp.name}</div>
                <div style={{ color: 'var(--muted)', fontSize: '0.86rem' }}>
                  {selectedApp.developer}
                </div>
                <div className="badge-row" style={{ marginTop: 6 }}>
                  <span className="pill-tag success">Sertifika Süresi Dolmaz</span>
                  <span className="pill-tag">
                    {selectedApp.fullScreen ? 'Tam Ekran' : 'Tarayıcı Modu'}
                  </span>
                </div>
              </div>
            </div>

            <p style={{ margin: 0, fontSize: '0.92rem' }}>{selectedApp.description}</p>

            <div className="notice info">
              <Smartphone size={18} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>iPhone&apos;a 1 Dakikada Kurulum:</strong> &ldquo;iOS Profili Kur&rdquo;
                butonuna bas, ardından <strong>Ayarlar → Profil İndirildi → Yükle</strong> adımıyla
                Ana Ekranına ekle.
              </div>
            </div>

            <div className="hero-actions">
              <a
                className="btn btn-primary"
                href={buildMobileConfigUrl(selectedApp)}
                style={{ flex: 1 }}
              >
                <Download size={16} aria-hidden="true" />
                iOS Profili Kur (.mobileconfig)
              </a>
              <a
                className="btn btn-secondary"
                href={selectedApp.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink size={16} aria-hidden="true" />
                Web&apos;de Aç
              </a>
            </div>

            <div className="row-between">
              <button
                type="button"
                className="btn btn-soft btn-sm"
                onClick={() => onSaveToMyApps(selectedApp)}
              >
                {savedUrls.has(selectedApp.url) ? (
                  <>
                    <Check size={15} aria-hidden="true" /> Uygulamalarımda Kayıtlı
                  </>
                ) : (
                  <>
                    <BookmarkPlus size={15} aria-hidden="true" /> Uygulamalarıma Kaydet
                  </>
                )}
              </button>

              {user && !selectedApp.isCurated && selectedApp.ownerId === user.uid && (
                <button
                  type="button"
                  className="btn btn-danger-soft btn-sm"
                  onClick={async () => {
                    await onDeleteWebApp(selectedApp.id);
                    setSelectedApp(null);
                  }}
                >
                  <Trash2 size={15} aria-hidden="true" /> Sil
                </button>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Create Custom WebClip Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Özel iPhone WebClip Oluştur"
      >
        <form className="form-stack" onSubmit={handleCreateSubmit} noValidate>
          <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--muted)' }}>
            Herhangi bir web sitesini veya web oyununu PC olmadan tam ekran çalışan bir iPhone Ana
            Ekran uygulamasına dönüştür.
          </p>

          <div className="field">
            <label htmlFor="wc-name">Uygulama Adı</label>
            <span id="wc-name-hint" className="field-hint">
              Ana ekranda simgenin altında görünecek isim (maks. 60 karakter).
            </span>
            <input
              id="wc-name"
              type="text"
              required
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Örn: Retro Konsol"
              aria-describedby="wc-name-hint"
              data-error="wc-name-err"
            />
            <div id="wc-name-err" className="error-msg">
              <span role="img" aria-label="Hata">!</span> Lütfen bir uygulama adı girin.
            </div>
          </div>

          <div className="field">
            <label htmlFor="wc-url">Uygulama Adresi (HTTPS)</label>
            <span id="wc-url-hint" className="field-hint">
              Format: https://ornek-site.com
            </span>
            <input
              id="wc-url"
              type="url"
              required
              maxLength={500}
              pattern="https://.*"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com"
              aria-describedby="wc-url-hint"
              data-error="wc-url-err"
            />
            <div id="wc-url-err" className="error-msg">
              <span role="img" aria-label="Hata">!</span> Geçerli bir https:// adresi girin.
            </div>
          </div>

          <div className="field">
            <label htmlFor="wc-sub">Kısa Alt Başlık</label>
            <input
              id="wc-sub"
              type="text"
              maxLength={120}
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Örn: Tarayıcı çubuğu olmadan hızlı erişim"
            />
          </div>

          <div className="field">
            <label htmlFor="wc-desc">Açıklama</label>
            <textarea
              id="wc-desc"
              rows={2}
              maxLength={600}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Uygulamanın ne işe yaradığını kısaca yaz..."
            />
          </div>

          <div className="field">
            <label htmlFor="wc-cat">Kategori</label>
            <select
              id="wc-cat"
              value={formCategory}
              onChange={(e) => setFormCategory(e.target.value as WebAppCategory)}
            >
              {CATEGORIES.filter((c) => c.id !== 'all').map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label>Simge Rengi</label>
            <div className="color-swatches" role="group" aria-label="Simge rengi seç">
              {COLOR_SWATCHES.map((c) => (
                <button
                  key={c}
                  type="button"
                  className="color-swatch"
                  style={{ backgroundColor: c }}
                  aria-label={`Renk ${c}`}
                  aria-pressed={accentColor === c}
                  onClick={() => setAccentColor(c)}
                />
              ))}
            </div>
          </div>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={fullScreen}
              onChange={(e) => setFullScreen(e.target.checked)}
            />
            Tam ekran uygulama modu (Safari adres çubuğunu gizle)
          </label>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={isPublic}
              onChange={(e) => setIsPublic(e.target.checked)}
            />
            Herkese açık mağaza vitrininde paylaş
          </label>

          <div className="hero-actions" style={{ justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setCreateOpen(false)}
            >
              Vazgeç
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Kaydediliyor...' : 'Oluştur ve Kaydet'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
