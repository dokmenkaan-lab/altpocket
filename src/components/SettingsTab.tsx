import React, { useEffect, useState } from 'react';
import {
  Download,
  HelpCircle,
  LogIn,
  LogOut,
  Monitor,
  Moon,
  Share,
  Sun,
} from 'lucide-react';
import type { User } from 'firebase/auth';

type ThemeChoice = 'system' | 'light' | 'dark';

interface SettingsTabProps {
  user: User | null;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

function readStoredTheme(): ThemeChoice {
  try {
    const val = localStorage.getItem('color-scheme');
    if (val === 'light' || val === 'dark') return val;
  } catch {
    // ignore storage errors
  }
  return 'system';
}

function applyThemeChoice(choice: ThemeChoice) {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  const content = choice === 'system' ? 'light dark' : choice;
  if (meta) meta.content = content;
  try {
    if (choice === 'system') {
      localStorage.removeItem('color-scheme');
    } else {
      localStorage.setItem('color-scheme', choice);
    }
  } catch {
    // ignore storage errors
  }
}

export function SettingsTab({ user, onSignIn, onSignOut }: SettingsTabProps) {
  const [theme, setTheme] = useState<ThemeChoice>(() => readStoredTheme());
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    window.matchMedia('(prefers-color-scheme: dark)').matches
  );

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onMqChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', onMqChange);

    const onStorage = (e: StorageEvent) => {
      if (e.key === 'color-scheme') {
        const next = readStoredTheme();
        setTheme(next);
        const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
        if (meta) meta.content = next === 'system' ? 'light dark' : next;
      }
    };
    window.addEventListener('storage', onStorage);
    return () => {
      mq.removeEventListener('change', onMqChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const handleSelectTheme = (choice: ThemeChoice) => {
    setTheme(choice);
    applyThemeChoice(choice);
  };

  return (
    <div className="stack">
      {/* Account Card */}
      <section className="card stack">
        <h2 style={{ margin: 0, fontSize: '1.04rem' }}>Hesap</h2>
        {user ? (
          <div className="row-between">
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              {user.photoURL && (
                <img
                  src={user.photoURL}
                  alt=""
                  className="user-avatar"
                  style={{ width: 42, height: 42 }}
                />
              )}
              <div>
                <div style={{ fontWeight: 800 }}>{user.displayName || 'Google Hesabı'}</div>
                <div style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>{user.email}</div>
              </div>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onSignOut}>
              <LogOut size={15} aria-hidden="true" />
              Çıkış Yap
            </button>
          </div>
        ) : (
          <div className="row-between">
            <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--muted)' }}>
              Özel WebClip&apos;lerini, eklediğin AltStore kaynaklarını ve kayıtlı uygulamalarını
              senkronize etmek için giriş yap.
            </p>
            <button type="button" className="btn btn-primary btn-sm" onClick={onSignIn}>
              <LogIn size={15} aria-hidden="true" />
              Google ile Giriş Yap
            </button>
          </div>
        )}
      </section>

      {/* Appearance (3-state system / light / dark) */}
      <section className="card stack">
        <div>
          <h2 style={{ margin: 0, fontSize: '1.04rem' }}>Görünüm</h2>
          <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: 'var(--muted)' }}>
            Sistem tercihi şu an: <strong>{systemDark ? 'Koyu' : 'Açık'}</strong>
          </p>
        </div>
        <div className="segmented" role="group" aria-label="Tema seçimi">
          <button
            type="button"
            aria-pressed={theme === 'system'}
            onClick={() => handleSelectTheme('system')}
          >
            <Monitor size={14} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 5 }} />
            Sistem ({systemDark ? 'Koyu' : 'Açık'})
          </button>
          <button
            type="button"
            aria-pressed={theme === 'light'}
            onClick={() => handleSelectTheme('light')}
          >
            <Sun size={14} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 5 }} />
            Açık
          </button>
          <button
            type="button"
            aria-pressed={theme === 'dark'}
            onClick={() => handleSelectTheme('dark')}
          >
            <Moon size={14} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 5 }} />
            Koyu
          </button>
        </div>
      </section>

      {/* Step-by-step PC-less iPhone installation guide */}
      <section className="card stack">
        <h2 style={{ margin: 0, fontSize: '1.04rem' }}>
          iPhone&apos;a PC Olmadan Kurulum Rehberi
        </h2>

        <div>
          <h3 style={{ margin: '0 0 8px', fontSize: '0.94rem' }}>
            Yöntem 1: iOS Yapılandırma Profili (.mobileconfig) — Önerilen
          </h3>
          <ol className="steps-list">
            <li>
              iPhone&apos;da <strong>Safari</strong> tarayıcısı üzerinden herhangi bir uygulamanın{' '}
              <strong>KUR</strong> butonuna (veya AltPocket profiline) dokun.
            </li>
            <li>
              Açılan uyarıda <strong>İzin Ver (Allow)</strong> seçeneğine bas — iOS{' '}
              <em>&ldquo;Profil İndirildi&rdquo;</em> bildirimi gösterecektir.
            </li>
            <li>
              iPhone&apos;da <strong>Ayarlar → Genel → VPN ve Aygıt Yönetimi</strong> (veya Ayarlar
              en üstte <em>Profil İndirildi</em>) bölümüne gir.
            </li>
            <li>
              Profili seçip sağ üstten <strong>Yükle (Install)</strong> butonuna bas. Uygulama
              simgesi tam ekran modda Ana Ekranına eklenir.
            </li>
          </ol>
          <div style={{ marginTop: 12 }}>
            <a className="btn btn-soft btn-sm" href="/api/mobileconfig/self">
              <Download size={15} aria-hidden="true" />
              AltPocket Profilini Şimdi İndir
            </a>
          </div>
        </div>

        <hr style={{ border: 0, borderTop: '1px solid var(--border)', margin: '4px 0' }} />

        <div>
          <h3 style={{ margin: '0 0 8px', fontSize: '0.94rem' }}>
            Yöntem 2: Safari &ldquo;Ana Ekrana Ekle&rdquo; (PWA)
          </h3>
          <ol className="steps-list">
            <li>
              Safari alt çubuğundaki <Share size={14} aria-hidden="true" style={{ verticalAlign: '-2px' }} />{' '}
              <strong>Paylaş</strong> simgesine dokun.
            </li>
            <li>
              Aşağı kaydırıp <strong>Ana Ekrana Ekle</strong> seçeneğine bas ve <strong>Ekle</strong>{' '}
              de.
            </li>
          </ol>
        </div>

        <hr style={{ border: 0, borderTop: '1px solid var(--border)', margin: '4px 0' }} />

        <div>
          <h3 style={{ margin: '0 0 8px', fontSize: '0.94rem' }}>
            Yöntem 3: Pairing Dosyası + LocalDevVPN (Gerçek .IPA Kurulumu)
          </h3>
          <ol className="steps-list">
            <li>
              <strong>Pairing &amp; IPA → LocalDevVPN</strong> sekmesinden <code>LocalDevVPN</code>{' '}
              tünelini tek tıkla aç (kurulu değilse aynı sekmeden <strong>Clash Mi</strong>{' '}
              <code>Loopback.yaml</code> veya <strong>WireGuard</strong> <code>Loopback.conf</code>{' '}
              kullanabilirsin; Lockdown kaydı olan dosyalar VPN&apos;siz de bağlanabilir).
            </li>
            <li>
              <strong>Pairing Kurulum</strong> sekmesinde <code>.mobiledevicepairing</code> /{' '}
              <code>.plist</code> dosyanı doğrula; sıfırdan kurulum için <strong>a-Shell mini</strong>{' '}
              içinde <code>siboot</code> çalıştırıp <strong>SideStore</strong> veya{' '}
              <strong>LiveContainer + SideStore</strong> kur.
            </li>
            <li>
              Kurulum tamamlanınca <strong>Kaynaklar</strong> sekmesinden tek tıkla <code>.ipa</code>{' '}
              uygulamalarını indirip LocalDevVPN açıkken yenileyebilirsin.
            </li>
          </ol>
        </div>
      </section>

      {/* Honest iOS Sideloading FAQ */}
      <section className="card stack">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <HelpCircle size={18} aria-hidden="true" style={{ color: 'var(--brand)' }} />
          <h2 style={{ margin: 0, fontSize: '1.04rem' }}>
            WebClip, LocalDevVPN &amp; Pairing File Hakkında
          </h2>
        </div>
        <div className="stack" style={{ fontSize: '0.86rem', color: 'var(--muted)' }}>
          <p style={{ margin: 0 }}>
            <strong style={{ color: 'var(--text)' }}>LocalDevVPN ne işe yarar?</strong> Cihaz içi
            yerel loopback tüneli (<code>10.7.0.1</code>) açarak SideStore, SideInstaller, siboot ve
            StikDebug&apos;un bilgisayarsız bağlanmasını sağlar; internet trafiğini dışarı
            yönlendirmez ve Uçak Modu&apos;nda da açık kalarak Hücresel Veri Modu ile JIT&apos;i
            destekler.
          </p>
          <p style={{ margin: 0 }}>
            <strong style={{ color: 'var(--text)' }}>WebClip (.mobileconfig):</strong> Kod imzası
            gerektirmez, 7 günde bir yenileme istemez ve Apple tarafından iptal (revoke) edilmez.
          </p>
          <p style={{ margin: 0 }}>
            <strong style={{ color: 'var(--text)' }}>Kendi Sertifikan (.p12 + OTA):</strong> İleride
            ücretli veya özel imzalama sertifikan olursa <strong>Pairing &amp; IPA → OTA Linki</strong>{' '}
            sekmesinden Safari <code>itms-services://</code> doğrudan kurulum bağlantısı
            üretebilirsin.
          </p>
        </div>
      </section>
    </div>
  );
}
