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
import { LocalDevVpnQuickBar } from './LocalDevVpnPanel';

interface MyAppsTabProps {
  user: User | null;
  installations: InstallationRecord[];
  isStandalone: boolean;
  onSignIn: () => Promise<void>;
  onDeleteInstallation: (id: string) => Promise<void>;
  onGoToBrowse: () => void;
  onGoToLocalDevVpn?: () => void;
}

export function MyAppsTab({
  user,
  installations,
  isStandalone,
  onSignIn,
  onDeleteInstallation,
  onGoToBrowse,
  onGoToLocalDevVpn,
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

      <LocalDevVpnQuickBar compact onOpenFullPanel={onGoToLocalDevVpn} />

      {!user ? (
        <div className="card empty-state">
          <Smartphone size={36} aria-hidden="true" />
          <h3>Uygulamalarını Kaydet ve Senkronize Et</h3>
          <p style={{ maxWidth: '46ch', margin: '0 auto 16px' }}>
            Kurduğun WebClip&apos;leri, Pairing .IPA uygulamalarını ve OTA bağlantılarını hesabına
            kaydedip istediğin zaman tek tıkla tekrar yüklemek için Google hesabınla giriş yap.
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
            Keşfet sekmesinden WebClip veya Kaynaklar sekmesinden Pairing .IPA uygulamalarını
            &ldquo;Uygulamalarıma Kaydet&rdquo; diyerek buraya ekleyebilirsin.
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
              const isPairing = item.appType === 'ipa_pairing';
              const otaManifestUrl = isOta
                ? `${window.location.origin}/api/ota/manifest/${item.otaManifestId}.plist`
                : '';
              const webclipHref = buildMobileConfigUrl({
                name: item.appName,
                url: item.targetUrl,
                accentColor: item.accentColor,
                iconLetter: item.iconLetter,
                iconUrl: item.iconUrl,
                fullScreen: item.fullScreen,
              });
              const otaHref = `itms-services://?action=download-manifest&url=${encodeURIComponent(otaManifestUrl)}`;

              return (
                <article key={item.id} className="app-card" style={{ alignItems: 'flex-start' }}>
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
                      {isOta || isPairing ? item.bundleId || item.targetUrl : item.targetUrl}
                    </p>
                    <div className="badge-row" style={{ marginBottom: isPairing ? 8 : 0 }}>
                      <span
                        className={`pill-tag ${isOta ? 'warn' : isPairing ? 'brand' : 'success'}`}
                      >
                        {isOta ? 'OTA .IPA' : isPairing ? 'Pairing .IPA' : 'Süresiz WebClip'}
                      </span>
                      {item.version && <span className="pill-tag">v{item.version}</span>}
                    </div>
                    {isPairing && (
                      <div className="source-actions-row">
                        <a
                          className="btn btn-soft btn-sm"
                          style={{ padding: '5px 10px', fontSize: '0.75rem' }}
                          href={`sidestore://install?url=${encodeURIComponent(item.targetUrl)}`}
                        >
                          SideStore
                        </a>
                        <a
                          className="btn btn-secondary btn-sm"
                          style={{ padding: '5px 10px', fontSize: '0.75rem' }}
                          href={`sideinstaller://install?url=${encodeURIComponent(item.targetUrl)}`}
                        >
                          SideInstaller
                        </a>
                        <a
                          className="btn btn-secondary btn-sm"
                          style={{ padding: '5px 8px' }}
                          href={item.targetUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`${item.appName} .ipa indir`}
                        >
                          <Download size={13} aria-hidden="true" />
                        </a>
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
                    )}
                  </div>
                  {!isPairing && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <a className="btn btn-soft btn-sm" href={isOta ? otaHref : webclipHref}>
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
                  )}
                </article>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
