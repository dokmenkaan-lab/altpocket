import React, { useState } from 'react';
import {
  ChevronRight,
  Download,
  ExternalLink,
  Globe,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  AlertCircle,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  AltSourceRecord,
  OtaPrefill,
  ParsedAltStoreApp,
  ParsedAltStoreSource,
} from '../types';
import { Modal } from './Modal';

interface SourcesTabProps {
  sources: AltSourceRecord[];
  user: User | null;
  onAddSource: (payload: {
    name: string;
    url: string;
    description: string;
    tintColor: string;
  }) => Promise<boolean>;
  onDeleteSource: (sourceId: string) => Promise<void>;
  onSendToOta: (prefill: OtaPrefill) => void;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function SourcesTab({
  sources,
  user,
  onAddSource,
  onDeleteSource,
  onSendToOta,
}: SourcesTabProps) {
  const [addOpen, setAddOpen] = useState(false);
  const [sourceUrlInput, setSourceUrlInput] = useState('');
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState('');

  const [activeSourceMeta, setActiveSourceMeta] = useState<AltSourceRecord | null>(null);
  const [loadedSource, setLoadedSource] = useState<ParsedAltStoreSource | null>(null);
  const [loadingSource, setLoadingSource] = useState(false);
  const [sourceError, setSourceError] = useState('');
  const [selectedRepoApp, setSelectedRepoApp] = useState<ParsedAltStoreApp | null>(null);

  const openSource = async (src: AltSourceRecord) => {
    setActiveSourceMeta(src);
    setLoadedSource(null);
    setSourceError('');
    setLoadingSource(true);
    try {
      const resp = await fetch(`/api/sources/fetch?url=${encodeURIComponent(src.url)}`);
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Kaynak okunamadı.');
      }
      setLoadedSource(data as ParsedAltStoreSource);
    } catch (err) {
      setSourceError(err instanceof Error ? err.message : 'Kaynak yüklenemedi.');
    } finally {
      setLoadingSource(false);
    }
  };

  const handleAddSourceSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!e.currentTarget.reportValidity()) return;
    setAddError('');
    setAdding(true);
    try {
      const targetUrl = sourceUrlInput.trim();
      const resp = await fetch(`/api/sources/fetch?url=${encodeURIComponent(targetUrl)}`);
      const parsed = await resp.json();
      if (!resp.ok) {
        throw new Error(parsed.error || 'Bu URL geçerli bir AltStore JSON kaynağı değil.');
      }

      const ok = await onAddSource({
        name: String(parsed.name || 'Özel AltStore Kaynağı').slice(0, 80),
        url: targetUrl,
        description: String(parsed.subtitle || parsed.description || `${parsed.appsCount} uygulama`).slice(0, 300),
        tintColor: parsed.tintColor || '#008084',
      });
      if (ok) {
        setSourceUrlInput('');
        setAddOpen(false);
      }
    } catch (err) {
      setAddError(err instanceof Error ? err.message : 'Kaynak eklenemedi.');
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="stack">
      <div className="notice info">
        <Globe size={18} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          <strong>AltStore Kaynak Okuyucu:</strong> Resmi veya özel AltStore JSON kaynaklarını
          (<code>source.json</code>) doğrudan tarayıcından inceleyebilir, <code>.ipa</code>{' '}
          dosyalarını indirebilir veya sertifikan olduğunda <strong>OTA Kurulum</strong> sekmesine
          aktarabilirsin.
        </div>
      </div>

      <div className="row-between">
        <h2 style={{ margin: 0, fontSize: '1.12rem' }}>Ekli Kaynaklar ({sources.length})</h2>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setAddOpen(true)}>
          <Plus size={16} aria-hidden="true" />
          Kaynak URL Ekle
        </button>
      </div>

      <div className="stack">
        {sources.map((src) => (
          <div key={src.id} className="card source-card">
            <div className="row-between">
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, flex: 1 }}>
                <img
                  className="app-icon-squircle"
                  src={`/api/icon.png?letter=${encodeURIComponent(src.name.slice(0, 2))}&bg=${encodeURIComponent(src.tintColor)}&size=120`}
                  alt=""
                  width={48}
                  height={48}
                  style={{ width: 48, height: 48, borderRadius: 12 }}
                />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 800, fontSize: '0.98rem' }}>{src.name}</div>
                  <div
                    style={{
                      fontSize: '0.78rem',
                      color: 'var(--muted)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {src.url}
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                {user && !src.isCurated && src.ownerId === user.uid && (
                  <button
                    type="button"
                    className="btn btn-danger-soft btn-sm"
                    aria-label={`${src.name} kaynağını sil`}
                    onClick={() => onDeleteSource(src.id)}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-soft btn-sm"
                  onClick={() => openSource(src)}
                >
                  İncele <ChevronRight size={15} aria-hidden="true" />
                </button>
              </div>
            </div>
            {src.description && (
              <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--muted)' }}>
                {src.description}
              </p>
            )}
          </div>
        ))}
      </div>

      {/* Live Parsed Source View */}
      {activeSourceMeta && (
        <section className="stack" aria-label="Seçili Kaynak İçeriği" style={{ marginTop: 8 }}>
          <div className="section-head">
            <h2>{loadedSource?.name || activeSourceMeta.name}</h2>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => openSource(activeSourceMeta)}
              disabled={loadingSource}
            >
              <RefreshCw size={14} aria-hidden="true" />
              Yenile
            </button>
          </div>

          {loadingSource && (
            <div className="card empty-state">Kaynak canlı olarak okunuyor...</div>
          )}

          {sourceError && (
            <div className="notice danger" role="alert">
              <AlertCircle size={18} aria-hidden="true" style={{ flexShrink: 0 }} />
              <span>{sourceError}</span>
            </div>
          )}

          {loadedSource && (
            <>
              <div className="apps-grid">
                {loadedSource.apps.map((app) => (
                  <article key={app.id} className="app-card">
                    <button
                      type="button"
                      className="app-card-main"
                      onClick={() => setSelectedRepoApp(app)}
                    >
                      <img
                        className="app-icon-squircle"
                        src={
                          app.iconURL ||
                          `/api/icon.png?letter=${encodeURIComponent(app.name.slice(0, 2))}&bg=${encodeURIComponent(app.tintColor)}&size=120`
                        }
                        alt={`${app.name} simgesi`}
                        width={54}
                        height={54}
                        loading="lazy"
                      />
                      <div className="app-meta">
                        <h3 className="app-name">{app.name}</h3>
                        <p className="app-sub">
                          {app.subtitle || app.developerName}
                        </p>
                        <div className="badge-row">
                          <span className="pill-tag">v{app.version}</span>
                          {app.size > 0 && (
                            <span className="pill-tag">{formatBytes(app.size)}</span>
                          )}
                          <span className="pill-tag warn">.IPA</span>
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      className="btn btn-soft btn-sm"
                      onClick={() => setSelectedRepoApp(app)}
                    >
                      DETAY
                    </button>
                  </article>
                ))}
              </div>
            </>
          )}
        </section>
      )}

      {/* Repo App Detail Modal */}
      <Modal
        open={Boolean(selectedRepoApp)}
        onClose={() => setSelectedRepoApp(null)}
        title={selectedRepoApp?.name || 'Kaynak Uygulaması'}
      >
        {selectedRepoApp && (
          <div className="stack">
            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              <img
                className="app-icon-squircle"
                src={
                  selectedRepoApp.iconURL ||
                  `/api/icon.png?letter=${encodeURIComponent(selectedRepoApp.name.slice(0, 2))}&bg=${encodeURIComponent(selectedRepoApp.tintColor)}&size=120`
                }
                alt=""
                width={64}
                height={64}
                style={{ width: 64, height: 64 }}
              />
              <div>
                <div style={{ fontWeight: 800, fontSize: '1.08rem' }}>{selectedRepoApp.name}</div>
                <div style={{ color: 'var(--muted)', fontSize: '0.84rem' }}>
                  {selectedRepoApp.developerName} · v{selectedRepoApp.version}
                </div>
                {selectedRepoApp.bundleIdentifier && (
                  <div style={{ fontSize: '0.76rem', color: 'var(--muted)', marginTop: 2 }}>
                    {selectedRepoApp.bundleIdentifier}
                  </div>
                )}
              </div>
            </div>

            {selectedRepoApp.screenshotURLs.length > 0 && (
              <div className="screenshots-strip" aria-label="Ekran görüntüleri">
                {selectedRepoApp.screenshotURLs.map((shot) => (
                  <img key={shot} src={shot} alt={`${selectedRepoApp.name} ekran görüntüsü`} loading="lazy" />
                ))}
              </div>
            )}

            {selectedRepoApp.localizedDescription && (
              <p style={{ margin: 0, fontSize: '0.88rem', whiteSpace: 'pre-line' }}>
                {selectedRepoApp.localizedDescription}
              </p>
            )}

            <div className="notice warn">
              <AlertCircle size={18} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                Bu bir yerel iOS <code>.ipa</code> paketidir. Sertifikan yoksa iPhone&apos;a
                doğrudan Safari&apos;den kurulamaz; dosyasını indirip saklayabilir veya imzalı bir
                <code>.ipa</code> bağlantısıyla OTA sekmesine gönderebilirsin.
              </div>
            </div>

            <div className="hero-actions">
              {selectedRepoApp.downloadURL && (
                <>
                  <a
                    className="btn btn-primary"
                    href={selectedRepoApp.downloadURL}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Download size={16} aria-hidden="true" />
                    .IPA İndir
                  </a>
                  <button
                    type="button"
                    className="btn btn-soft"
                    onClick={() => {
                      onSendToOta({
                        title: selectedRepoApp.name,
                        bundleId: selectedRepoApp.bundleIdentifier,
                        bundleVersion: selectedRepoApp.version,
                        ipaUrl: selectedRepoApp.downloadURL,
                        iconUrl: selectedRepoApp.iconURL,
                      });
                      setSelectedRepoApp(null);
                    }}
                  >
                    <Send size={15} aria-hidden="true" />
                    OTA Kurulumuna Aktar
                  </button>
                </>
              )}
              {loadedSource?.website && (
                <a
                  className="btn btn-secondary"
                  href={loadedSource.website}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <ExternalLink size={15} aria-hidden="true" />
                  Site
                </a>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Add Custom Source Modal */}
      <Modal
        open={addOpen}
        onClose={() => {
          setAddOpen(false);
          setAddError('');
        }}
        title="AltStore Kaynağı Ekle"
      >
        <form className="form-stack" onSubmit={handleAddSourceSubmit} noValidate>
          <div className="field">
            <label htmlFor="src-url">AltStore Kaynak JSON URL&apos;si</label>
            <span id="src-url-hint" className="field-hint">
              Örn: https://apps.altstore.io veya https://.../source.json
            </span>
            <input
              id="src-url"
              type="url"
              required
              pattern="https://.*"
              maxLength={500}
              value={sourceUrlInput}
              onChange={(e) => setSourceUrlInput(e.target.value)}
              placeholder="https://example.com/source.json"
              aria-describedby="src-url-hint"
              data-error="src-url-err"
            />
            <div id="src-url-err" className="error-msg">
              <span role="img" aria-label="Hata">!</span> Geçerli bir https:// kaynak adresi girin.
            </div>
          </div>

          {addError && (
            <div className="notice danger" role="alert">
              <AlertCircle size={17} aria-hidden="true" style={{ flexShrink: 0 }} />
              <span>{addError}</span>
            </div>
          )}

          <div className="hero-actions" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setAddOpen(false)}>
              Vazgeç
            </button>
            <button type="submit" className="btn btn-primary" disabled={adding}>
              {adding ? 'Doğrulanıyor...' : 'Doğrula ve Kaydet'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
