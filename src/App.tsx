import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Compass,
  Download,
  ExternalLink,
  KeyRound,
  Layers,
  LogIn,
  Rss,
  Settings,
  Share,
} from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  auth,
  db,
  getStandaloneUrl,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
  signOutUser,
} from './firebase';
import type {
  ActiveTab,
  AltSourceRecord,
  InstallationRecord,
  OtaManifestRecord,
  OtaPrefill,
  ParsedAltStoreApp,
  WebAppRecord,
} from './types';
import { BrowseTab } from './components/BrowseTab';
import { SourcesTab } from './components/SourcesTab';
import { OtaTab, type OtaSubTab } from './components/OtaTab';
import { MyAppsTab } from './components/MyAppsTab';
import { SettingsTab } from './components/SettingsTab';
import { Modal } from './components/Modal';
import { initFormValidationAria } from './components/FormValidationHelper';

const NAV_ITEMS: { id: ActiveTab; label: string; icon: React.ComponentType<{ size?: number }> }[] = [
  { id: 'browse', label: 'Keşfet', icon: Compass },
  { id: 'sources', label: 'Kaynaklar', icon: Rss },
  { id: 'ota', label: 'Pairing & IPA', icon: KeyRound },
  { id: 'my-apps', label: 'Uygulamalarım', icon: Layers },
  { id: 'settings', label: 'Ayarlar', icon: Settings },
];

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('browse');
  const [otaInitialSubTab, setOtaInitialSubTab] = useState<OtaSubTab | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [publicApps, setPublicApps] = useState<WebAppRecord[]>([]);
  const [privateApps, setPrivateApps] = useState<WebAppRecord[]>([]);
  const [appsLoading, setAppsLoading] = useState(true);

  const [publicSources, setPublicSources] = useState<AltSourceRecord[]>([]);
  const [privateSources, setPrivateSources] = useState<AltSourceRecord[]>([]);

  const [installations, setInstallations] = useState<InstallationRecord[]>([]);
  const [otaManifests, setOtaManifests] = useState<OtaManifestRecord[]>([]);
  const [otaPrefill, setOtaPrefill] = useState<OtaPrefill | null>(null);

  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const [authPopupNotice, setAuthPopupNotice] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  const isStandalone = useMemo(() => {
    const nav = window.navigator as Navigator & { standalone?: boolean };
    return (
      Boolean(nav.standalone) ||
      window.matchMedia('(display-mode: standalone)').matches
    );
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? '' : prev));
    }, 3400);
  }, []);

  // Init ARIA form validation helper & ensure backend catalog seed has run
  useEffect(() => {
    initFormValidationAria();
    fetch('/api/health').catch(() => {});
  }, []);

  // Subscribe to public catalog (no login wall required)
  useEffect(() => {
    const qApps = query(collection(db, 'webApps'), where('isPublic', '==', true));
    const unsubApps = onSnapshot(
      qApps,
      (snap) => {
        const list: WebAppRecord[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<WebAppRecord, 'id'>),
        }));
        list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        setPublicApps(list);
        setAppsLoading(false);
      },
      (err) => {
        setAppsLoading(false);
        handleFirestoreError(err, OperationType.LIST, 'webApps');
      }
    );

    const qSources = query(collection(db, 'sources'), where('isPublic', '==', true));
    const unsubSources = onSnapshot(
      qSources,
      (snap) => {
        const list: AltSourceRecord[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AltSourceRecord, 'id'>),
        }));
        list.sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
        setPublicSources(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'sources')
    );

    return () => {
      unsubApps();
      unsubSources();
    };
  }, []);

  // Gate all private user collections inside onAuthStateChanged
  useEffect(() => {
    let unsubPrivApps: Unsubscribe | null = null;
    let unsubPrivSources: Unsubscribe | null = null;
    let unsubInstalls: Unsubscribe | null = null;
    let unsubOta: Unsubscribe | null = null;

    const cleanupPrivate = () => {
      unsubPrivApps?.();
      unsubPrivSources?.();
      unsubInstalls?.();
      unsubOta?.();
      unsubPrivApps = null;
      unsubPrivSources = null;
      unsubInstalls = null;
      unsubOta = null;
    };

    const unsubAuth = onAuthStateChanged(auth, (u) => {
      cleanupPrivate();
      setUser(u);
      setAuthReady(true);

      if (!u) {
        setPrivateApps([]);
        setPrivateSources([]);
        setInstallations([]);
        setOtaManifests([]);
        return;
      }

      setAuthPopupNotice('');

      unsubPrivApps = onSnapshot(
        query(collection(db, 'webApps'), where('ownerId', '==', u.uid)),
        (snap) => {
          setPrivateApps(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<WebAppRecord, 'id'>),
            }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'webApps')
      );

      unsubPrivSources = onSnapshot(
        query(collection(db, 'sources'), where('ownerId', '==', u.uid)),
        (snap) => {
          setPrivateSources(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<AltSourceRecord, 'id'>),
            }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'sources')
      );

      unsubInstalls = onSnapshot(
        query(collection(db, 'installations'), where('ownerId', '==', u.uid)),
        (snap) => {
          const list: InstallationRecord[] = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<InstallationRecord, 'id'>),
          }));
          list.sort((a, b) => (b.installedAt || '').localeCompare(a.installedAt || ''));
          setInstallations(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'installations')
      );

      unsubOta = onSnapshot(
        query(collection(db, 'otaManifests'), where('ownerId', '==', u.uid)),
        (snap) => {
          const list: OtaManifestRecord[] = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<OtaManifestRecord, 'id'>),
          }));
          list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
          setOtaManifests(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'otaManifests')
      );
    });

    return () => {
      cleanupPrivate();
      unsubAuth();
    };
  }, []);

  const mergedApps = useMemo(() => {
    const map = new Map<string, WebAppRecord>();
    for (const item of publicApps) map.set(item.id, item);
    for (const item of privateApps) map.set(item.id, item);
    return Array.from(map.values()).sort((a, b) => {
      if (a.isCurated !== b.isCurated) return a.isCurated ? -1 : 1;
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
  }, [publicApps, privateApps]);

  const mergedSources = useMemo(() => {
    const map = new Map<string, AltSourceRecord>();
    for (const s of publicSources) map.set(s.id, s);
    for (const s of privateSources) map.set(s.id, s);
    return Array.from(map.values());
  }, [publicSources, privateSources]);

  const savedUrls = useMemo(
    () => new Set(installations.map((i) => i.targetUrl)),
    [installations]
  );

  const ensureAuthenticatedUser = useCallback(async (): Promise<User | null> => {
    if (auth.currentUser) return auth.currentUser;
    const res = await signInWithGoogle();
    if (res.user) {
      setAuthPopupNotice('');
      return res.user;
    }
    if (res.needsExternalBrowser) {
      setAuthPopupNotice(res.errorMessage || 'Giriş yapmak için tarayıcıda açın.');
    } else if (res.errorMessage) {
      showToast(res.errorMessage);
    }
    return null;
  }, [showToast]);

  const handleSignIn = useCallback(async () => {
    const u = await ensureAuthenticatedUser();
    if (u) showToast(`Hoş geldin, ${u.displayName || u.email}`);
  }, [ensureAuthenticatedUser, showToast]);

  const handleSignOut = useCallback(async () => {
    await signOutUser();
    showToast('Çıkış yapıldı.');
  }, [showToast]);

  const handleSaveToMyApps = useCallback(
    async (appItem: WebAppRecord) => {
      const currentUser = await ensureAuthenticatedUser();
      if (!currentUser) return;
      if (savedUrls.has(appItem.url)) {
        showToast('Bu uygulama zaten Uygulamalarım listende.');
        return;
      }
      try {
        await addDoc(collection(db, 'installations'), {
          ownerId: currentUser.uid,
          appName: appItem.name,
          appType: 'webclip',
          targetUrl: appItem.url,
          bundleId: '',
          version: 'WebClip',
          accentColor: appItem.accentColor,
          iconLetter: appItem.iconLetter,
          iconUrl: appItem.iconUrl || '',
          fullScreen: appItem.fullScreen,
          otaManifestId: '',
          installedAt: new Date().toISOString(),
        });
        showToast(`${appItem.name} Uygulamalarım listene kaydedildi.`);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'installations');
      }
    },
    [ensureAuthenticatedUser, savedUrls, showToast]
  );

  const handleSaveRepoApp = useCallback(
    async (repoApp: ParsedAltStoreApp) => {
      if (!repoApp.downloadURL) {
        showToast('Bu uygulamada indirilebilir .ipa adresi bulunamadı.');
        return;
      }
      const currentUser = await ensureAuthenticatedUser();
      if (!currentUser) return;
      if (savedUrls.has(repoApp.downloadURL)) {
        showToast('Bu uygulama zaten Uygulamalarım listende.');
        return;
      }
      try {
        await addDoc(collection(db, 'installations'), {
          ownerId: currentUser.uid,
          appName: repoApp.name.slice(0, 80),
          appType: 'ipa_pairing',
          targetUrl: repoApp.downloadURL.slice(0, 1000),
          bundleId: (repoApp.bundleIdentifier || '').slice(0, 150),
          version: (repoApp.version || '1.0').slice(0, 40),
          accentColor: /^#[0-9a-fA-F]{6}$/.test(repoApp.tintColor || '')
            ? repoApp.tintColor
            : '#008084',
          iconLetter:
            repoApp.name
              .trim()
              .split(/\s+/)
              .map((w) => w[0])
              .join('')
              .slice(0, 2)
              .toUpperCase() || 'IP',
          iconUrl: (repoApp.iconURL || '').startsWith('https://')
            ? repoApp.iconURL.slice(0, 500)
            : '',
          fullScreen: true,
          otaManifestId: '',
          installedAt: new Date().toISOString(),
        });
        showToast(`${repoApp.name} Uygulamalarım listene kaydedildi.`);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'installations');
      }
    },
    [ensureAuthenticatedUser, savedUrls, showToast]
  );

  const handleCreateWebApp = useCallback(
    async (
      payload: Omit<WebAppRecord, 'id' | 'ownerId' | 'isCurated' | 'createdAt'>
    ): Promise<boolean> => {
      const currentUser = await ensureAuthenticatedUser();
      if (!currentUser) return false;
      try {
        await addDoc(collection(db, 'webApps'), {
          ...payload,
          isCurated: false,
          ownerId: currentUser.uid,
          createdAt: new Date().toISOString(),
        });
        showToast(`${payload.name} oluşturuldu!`);
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'webApps');
      }
    },
    [ensureAuthenticatedUser, showToast]
  );

  const handleDeleteWebApp = useCallback(
    async (appId: string) => {
      try {
        await deleteDoc(doc(db, 'webApps', appId));
        showToast('WebClip silindi.');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `webApps/${appId}`);
      }
    },
    [showToast]
  );

  const handleAddSource = useCallback(
    async (payload: {
      name: string;
      url: string;
      description: string;
      tintColor: string;
    }): Promise<boolean> => {
      const currentUser = await ensureAuthenticatedUser();
      if (!currentUser) return false;
      try {
        await addDoc(collection(db, 'sources'), {
          ...payload,
          isPublic: false,
          isCurated: false,
          ownerId: currentUser.uid,
          createdAt: new Date().toISOString(),
        });
        showToast(`${payload.name} kaynaklarına eklendi.`);
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'sources');
      }
    },
    [ensureAuthenticatedUser, showToast]
  );

  const handleDeleteSource = useCallback(
    async (sourceId: string) => {
      try {
        await deleteDoc(doc(db, 'sources', sourceId));
        showToast('Kaynak kaldırıldı.');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `sources/${sourceId}`);
      }
    },
    [showToast]
  );

  const handleDeleteInstallation = useCallback(
    async (installId: string) => {
      try {
        await deleteDoc(doc(db, 'installations', installId));
        showToast('Uygulama listeden kaldırıldı.');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `installations/${installId}`);
      }
    },
    [showToast]
  );

  const handleCreateOtaManifest = useCallback(
    async (payload: OtaPrefill) => {
      const currentUser = await ensureAuthenticatedUser();
      if (!currentUser) return null;

      const idToken = await currentUser.getIdToken();
      const resp = await fetch('/api/ota/manifest', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await resp.json();
      if (!resp.ok) {
        showToast(data.error || 'OTA manifesti oluşturulamadı.');
        return null;
      }

      // Also save entry in My Apps installations collection
      try {
        await addDoc(collection(db, 'installations'), {
          ownerId: currentUser.uid,
          appName: payload.title,
          appType: 'ipa_ota',
          targetUrl: payload.ipaUrl,
          bundleId: payload.bundleId,
          version: payload.bundleVersion || '1.0',
          accentColor: '#008084',
          iconLetter: payload.title.slice(0, 2).toUpperCase() || 'IP',
          iconUrl: payload.iconUrl || '',
          fullScreen: true,
          otaManifestId: data.id,
          installedAt: new Date().toISOString(),
        });
      } catch {
        // Manifest is already persisted even if bookmarking fails
      }

      showToast('OTA kurulum linki hazırlandı!');
      return { itmsUrl: data.itmsUrl as string, manifestUrl: data.manifestUrl as string };
    },
    [ensureAuthenticatedUser, showToast]
  );

  const handleDeleteOtaManifest = useCallback(
    async (manifestId: string) => {
      if (!auth.currentUser) return;
      const idToken = await auth.currentUser.getIdToken();
      const resp = await fetch(`/api/ota/manifest/${manifestId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (resp.ok) {
        showToast('OTA manifesti silindi.');
      } else {
        showToast('OTA manifesti silinemedi.');
      }
    },
    [showToast]
  );

  const pageMeta: Record<ActiveTab, { title: string; subtitle: string }> = {
    browse: {
      title: 'AltPocket',
      subtitle: "PC'siz iPhone WebClip mağazası",
    },
    sources: {
      title: 'Kaynaklar',
      subtitle: 'AltStore JSON depolarını canlı incele',
    },
    ota: {
      title: 'Pairing & IPA',
      subtitle: 'Pairing dosyası, LocalDevVPN, Loopback ve OTA araçları',
    },
    'my-apps': {
      title: 'Uygulamalarım',
      subtitle: 'Kayıtlı WebClip ve OTA kurulumların',
    },
    settings: {
      title: 'Ayarlar & Rehber',
      subtitle: 'Hesap, görünüm ve iPhone kurulum adımları',
    },
  };

  return (
    <div className="app-shell">
      {/* Desktop Sidebar */}
      <aside className="desktop-sidebar" aria-label="Ana gezinme">
        <div className="brand-lockup">
          <img
            className="brand-icon"
            src="/api/icon.png?letter=AP&bg=008084&size=180"
            alt="AltPocket"
            width={42}
            height={42}
          />
          <div>
            <div style={{ fontWeight: 800, fontSize: '1.08rem' }}>AltPocket</div>
            <div style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>PC&apos;siz Mağaza</div>
          </div>
        </div>

        <nav className="sidebar-nav">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className="sidebar-btn"
                aria-current={activeTab === item.id ? 'page' : undefined}
                onClick={() => setActiveTab(item.id)}
              >
                <Icon size={19} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div style={{ marginTop: 'auto' }}>
          <a className="btn btn-soft" href="/api/mobileconfig/self" style={{ width: '100%' }}>
            <Download size={16} aria-hidden="true" />
            iPhone&apos;a Kur
          </a>
        </div>
      </aside>

      {/* Main Content */}
      <main className="app-main">
        <header className="top-bar">
          <div className="brand-lockup">
            <img
              className="brand-icon"
              src="/api/icon.png?letter=AP&bg=008084&size=180"
              alt=""
              width={40}
              height={40}
            />
            <div>
              <h1 className="page-title">{pageMeta[activeTab].title}</h1>
              <p className="page-subtitle">{pageMeta[activeTab].subtitle}</p>
            </div>
          </div>

          {authReady &&
            (user ? (
              <button
                type="button"
                className="user-pill"
                onClick={() => setActiveTab('settings')}
                aria-label="Hesap ayarları"
              >
                {user.photoURL && <img src={user.photoURL} alt="" className="user-avatar" />}
                <span>{(user.displayName || 'Hesabım').split(' ')[0]}</span>
              </button>
            ) : (
              <button type="button" className="btn btn-soft btn-sm" onClick={handleSignIn}>
                <LogIn size={15} aria-hidden="true" />
                Giriş Yap
              </button>
            ))}
        </header>

        {authPopupNotice && (
          <div className="notice warn" role="alert" style={{ marginBottom: 16 }}>
            <div style={{ flex: 1 }}>
              <div>{authPopupNotice}</div>
              <a
                className="btn btn-primary btn-sm"
                style={{ marginTop: 10 }}
                href={getStandaloneUrl()}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink size={14} aria-hidden="true" />
                Tarayıcıda Aç ve Giriş Yap
              </a>
            </div>
          </div>
        )}

        {activeTab === 'browse' && (
          <BrowseTab
            apps={mergedApps}
            loading={appsLoading}
            user={user}
            isStandalone={isStandalone}
            savedUrls={savedUrls}
            onSaveToMyApps={handleSaveToMyApps}
            onCreateWebApp={handleCreateWebApp}
            onDeleteWebApp={handleDeleteWebApp}
            onOpenInstallGuide={() => setInstallGuideOpen(true)}
            onGoToPairing={() => {
              setOtaInitialSubTab('pairing');
              setActiveTab('ota');
            }}
            onGoToLocalDevVpn={() => {
              setOtaInitialSubTab('localdevvpn');
              setActiveTab('ota');
            }}
            onGoToSources={() => setActiveTab('sources')}
          />
        )}

        {activeTab === 'sources' && (
          <SourcesTab
            sources={mergedSources}
            user={user}
            savedUrls={savedUrls}
            onAddSource={handleAddSource}
            onDeleteSource={handleDeleteSource}
            onSendToOta={(prefill) => {
              setOtaPrefill(prefill);
              setActiveTab('ota');
            }}
            onSaveRepoApp={handleSaveRepoApp}
            onNotify={showToast}
          />
        )}

        {activeTab === 'ota' && (
          <OtaTab
            user={user}
            manifests={otaManifests}
            prefill={otaPrefill}
            initialSubTab={otaInitialSubTab}
            onClearInitialSubTab={() => setOtaInitialSubTab(null)}
            onClearPrefill={() => setOtaPrefill(null)}
            onCreateManifest={handleCreateOtaManifest}
            onDeleteManifest={handleDeleteOtaManifest}
            onGoToBrowse={() => setActiveTab('browse')}
            onGoToSources={() => setActiveTab('sources')}
            onNotify={showToast}
          />
        )}

        {activeTab === 'my-apps' && (
          <MyAppsTab
            user={user}
            installations={installations}
            isStandalone={isStandalone}
            onSignIn={handleSignIn}
            onDeleteInstallation={handleDeleteInstallation}
            onGoToBrowse={() => setActiveTab('browse')}
            onGoToLocalDevVpn={() => {
              setOtaInitialSubTab('localdevvpn');
              setActiveTab('ota');
            }}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsTab user={user} onSignIn={handleSignIn} onSignOut={handleSignOut} />
        )}
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav className="bottom-tabs" aria-label="Alt gezinme">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              className="tab-btn"
              aria-current={activeTab === item.id ? 'page' : undefined}
              onClick={() => setActiveTab(item.id)}
            >
              <Icon size={21} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Quick Safari PWA Install Guide Dialog */}
      <Modal
        open={installGuideOpen}
        onClose={() => setInstallGuideOpen(false)}
        title="Safari'den Ana Ekrana Ekle"
      >
        <div className="stack">
          <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--muted)' }}>
            AltPocket&apos;i bilgisayar olmadan doğrudan iPhone Ana Ekranına eklemek için iki hızlı
            yolun var:
          </p>
          <ol className="steps-list">
            <li>
              <strong>Safari Paylaş Yöntemi (En Hızlı):</strong> Safari alt menüdeki{' '}
              <Share size={14} aria-hidden="true" style={{ verticalAlign: '-2px' }} />{' '}
              <strong>Paylaş</strong> simgesine bas → <strong>Ana Ekrana Ekle</strong> →{' '}
              <strong>Ekle</strong>.
            </li>
            <li>
              <strong>iOS Profili (.mobileconfig):</strong> Aşağıdaki butonla profili indir,
              ardından <strong>Ayarlar → Profil İndirildi → Yükle</strong> adımını onayla.
            </li>
          </ol>
          <div className="hero-actions">
            <a className="btn btn-primary" href="/api/mobileconfig/self">
              <Download size={16} aria-hidden="true" />
              iOS Profili İndir (.mobileconfig)
            </a>
          </div>
        </div>
      </Modal>

      {toastMsg && (
        <div className="toast" role="status" aria-live="polite">
          {toastMsg}
        </div>
      )}
    </div>
  );
}
