import React from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Layers,
  LogIn,
  Smartphone,
  Trash2,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { InstallationRecord } from '../types';
import { buildMobileConfigUrl, getAppIconSrc } from './BrowseTab';

interface MyAppsTabProps {
  user: User | null;
  installations: InstallationRecord[];
  isStandalone: boolean;
  onSignIn: () => Promise<void>;
  onDeleteInstallation: (id: string) => Promise<void>;
  onGoToBrowse: () => void;
}

export function MyAppsTab({
  user,
  installations,
  isStandalone,
  onSignIn,
  onDeleteInstallation,
  onGoToBrowse,
}: MyAppsTabProps) {
  return (
    <div className="stack">
      <div className="card row-between">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <img
            className="app-icon-squircle"
            src="/api/icon.png?letter=AP&bg=008084&size=180"
            alt="AltPocket"
            width={50}
            height={50}
            style={{ width: 50, height: 50, borderRadius: 13 }}
          />
          <div>
            <div style={{ fontWeight: 800 }}>AltPocket Mağaza</div>
            <div style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>
              {isStandalone
                ? 'Ana Ekrandan tam ekran uygulama olarak çalışıyor'
                : 'Tarayıcıda açık — PC olmadan Ana Ekrana kurulabilir'}
            </div>
          </div>
        </div>
        {isStandalone ? (
          <span className="pill-tag success">
            <CheckCircle2 size={13} aria-hidden="true" /> Kurulu
          </span>
        ) : (
          <a className="btn btn-primary btn-sm" href="/api/mobileconfig/self">
            <Download size={14} aria-hidden="true" /> Profili İndir
          </a>
        )}
      </div>

      {!user ? (
        <div className="card empty-state">
          <Smartphone size={36} aria-hidden="true" />
          <h3>Uygulamalarını Kaydet ve Senkronize Et</h3>
          <p style={{ maxWidth: '46ch', margin: '0 auto 16px' }}>
            Kurduğun WebClip&apos;leri, özel kısayollarını ve OTA bağlantılarını hesabına kaydedip
            istediğin zaman tek tıkla tekrar yüklemek için Google hesabınla giriş yap.
          </p>
          <button type="button" className="btn btn-primary" onClick={onSignIn}>
            <LogIn size={16} aria-hidden="true" />
            Google ile Giriş Yap
          </button>
        </div>
      ) : installations.length === 0 ? (
        <div className="card empty-state">
          <Layers size={36} aria-hidden="true" />
          <h3>Henüz kayıtlı uygulama yok</h3>
          <p style={{ maxWidth: '44ch', margin: '0 auto 16px' }}>
            Keşfet sekmesinden beğendiğin WebClip uygulamalarını &ldquo;Uygulamalarıma Kaydet&rdquo;
            diyerek buraya ekleyebilirsin.
          </p>
          <button type="button" className="btn btn-primary" onClick={onGoToBrowse}>
            Keşfet&apos;e Git
          </button>
        </div>
      ) : (
        <div className="stack">
          <div className="section-head" style={{ marginTop: 4 }}>
            <h2>Kayıtlı Uygulamaların</h2>
            <span className="pill-tag brand">{installations.length} uygulama</span>
          </div>

          <div className="apps-grid">
            {installations.map((item) => {
              const isOta = item.appType === 'ipa_ota' && item.otaManifestId;
              const otaManifestUrl = isOta
                ? `${window.location.origin}/api/ota/manifest/${item.otaManifestId}.plist`
                : '';
              const installHref = isOta
                ? `itms-services://?action=download-manifest&url=${encodeURIComponent(otaManifestUrl)}`
                : buildMobileConfigUrl({
                    name: item.appName,
                    url: item.targetUrl,
                    accentColor: item.accentColor,
                    iconLetter: item.iconLetter,
                    iconUrl: item.iconUrl,
                    fullScreen: item.fullScreen,
                  });

              return (
                <article key={item.id} className="app-card">
                  <img
                    className="app-icon-squircle"
                    src={getAppIconSrc({
                      iconUrl: item.iconUrl,
                      iconLetter: item.iconLetter,
                      accentColor: item.accentColor,
                    })}
                    alt=""
                    width={54}
                    height={54}
                  />
                  <div className="app-meta">
                    <h3 className="app-name">{item.appName}</h3>
                    <p className="app-sub">
                      {isOta ? item.bundleId || 'OTA IPA' : item.targetUrl}
                    </p>
                    <div className="badge-row">
                      <span className={`pill-tag ${isOta ? 'warn' : 'success'}`}>
                        {isOta ? 'OTA .IPA' : 'Süresiz WebClip'}
                      </span>
                      {item.version && <span className="pill-tag">v{item.version}</span>}
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <a className="btn btn-soft btn-sm" href={installHref}>
                      {isOta ? 'OTA' : 'KUR'}
                    </a>
                    <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                      {!isOta && (
                        <a
                          className="btn btn-secondary btn-sm"
                          style={{ padding: '5px 8px' }}
                          href={item.targetUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`${item.appName} uygulamasını aç`}
                        >
                          <ExternalLink size={13} aria-hidden="true" />
                        </a>
                      )}
                      <button
                        type="button"
                        className="btn btn-danger-soft btn-sm"
                        style={{ padding: '5px 8px' }}
                        aria-label={`${item.appName} kaydını kaldır`}
                        onClick={() => onDeleteInstallation(item.id)}
                      >
                        <Trash2 size={13} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
