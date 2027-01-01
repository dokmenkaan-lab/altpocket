import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Plane,
  Power,
  PowerOff,
  Shield,
  Smartphone,
  Sparkles,
  Wifi,
  AlertCircle,
} from 'lucide-react';

export type VpnPreference = 'localdevvpn' | 'clashmi' | 'wireguard' | 'direct';

interface LocalDevVpnConfig {
  mode: VpnPreference;
  tunnelIp: string;
  deviceIp: string;
}

const STORAGE_KEY = 'altpocket-localdevvpn-config';

const PRESETS = [
  {
    id: 'v13-default',
    label: 'v1.3+ Varsayılan',
    tunnelIp: '10.7.1.1/32',
    deviceIp: '10.7.0.1/32',
    desc: 'Güncel LocalDevVPN (iOS 17.4–27+) ve SideInstaller için standart CIDR ayarları.',
  },
  {
    id: 'sidestore-compat',
    label: 'SideStore /30 Fix',
    tunnelIp: '10.7.1.1/30',
    deviceIp: '10.7.0.1/32',
    desc: 'LocalDevVPN v1.3 sonrası SideStore yenileme hatası alıyorsan önerilen /30 ayarı.',
  },
  {
    id: 'legacy-v11',
    label: 'Klasik v1.1 (/24)',
    tunnelIp: '10.7.0.0/24',
    deviceIp: '10.7.0.1/32',
    desc: 'Eski LocalDevVPN v1.1 / StosVPN kurulumları için klasik alt ağ maskesi.',
  },
];

function loadSavedConfig(): LocalDevVpnConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalDevVpnConfig>;
      const mode =
        parsed.mode === 'localdevvpn' ||
        parsed.mode === 'clashmi' ||
        parsed.mode === 'wireguard' ||
        parsed.mode === 'direct'
          ? parsed.mode
          : 'localdevvpn';
      return {
        mode,
        tunnelIp: typeof parsed.tunnelIp === 'string' && parsed.tunnelIp ? parsed.tunnelIp : '10.7.1.1/32',
        deviceIp: typeof parsed.deviceIp === 'string' && parsed.deviceIp ? parsed.deviceIp : '10.7.0.1/32',
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    mode: 'localdevvpn',
    tunnelIp: '10.7.1.1/32',
    deviceIp: '10.7.0.1/32',
  };
}

function validateCidrClient(raw: string): { valid: boolean; ip: string; error?: string } {
  const m = raw.trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?:\/(\d{1,2}))?$/);
  if (!m) {
    return { valid: false, ip: '', error: 'Geçerli bir IPv4/CIDR adresi gir (örnek: 10.7.0.1/32).' };
  }
  const octets = m.slice(1, 5).map(Number);
  if (octets.some((n) => n < 0 || n > 255)) {
    return { valid: false, ip: '', error: 'IP oktetleri 0–255 arasında olmalıdır.' };
  }
  const prefix = m[5] !== undefined ? Number(m[5]) : 32;
  if (prefix < 8 || prefix > 32) {
    return { valid: false, ip: '', error: 'CIDR ön eki /8 ile /32 arasında olmalıdır.' };
  }
  return { valid: true, ip: octets.join('.') };
}

interface LocalDevVpnQuickBarProps {
  onOpenFullPanel?: () => void;
  compact?: boolean;
}

export function LocalDevVpnQuickBar({ onOpenFullPanel, compact = false }: LocalDevVpnQuickBarProps) {
  return (
    <div className="localdevvpn-bar" role="region" aria-label="LocalDevVPN Hızlı Kontrol">
      <div className="row-between">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Shield size={17} aria-hidden="true" style={{ color: 'var(--brand)', flexShrink: 0 }} />
          <div>
            <div style={{ fontWeight: 800, fontSize: '0.9rem' }}>LocalDevVPN Tünel Kontrolü</div>
            {!compact && (
              <div style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>
                10.7.0.1 yerel loopback — Uçak Modu / Hücresel Veri &amp; JIT destekli
              </div>
            )}
          </div>
        </div>
        {onOpenFullPanel && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenFullPanel}>
            Ayarlar &amp; IP
          </button>
        )}
      </div>
      <div className="source-actions-row">
        <a className="btn btn-primary btn-sm" href="localdevvpn://enable">
          <Power size={14} aria-hidden="true" />
          Bağlan
        </a>
        <a className="btn btn-soft btn-sm" href="localdevvpn://enable?scheme=sidestore">
          <Smartphone size={14} aria-hidden="true" />
          Bağlan + SideStore
        </a>
        <a className="btn btn-soft btn-sm" href="localdevvpn://enable?scheme=sideinstaller">
          <Smartphone size={14} aria-hidden="true" />
          Bağlan + SideInstaller
        </a>
        <a className="btn btn-secondary btn-sm" href="localdevvpn://enable?scheme=stikdebug">
          <Sparkles size={14} aria-hidden="true" />
          Bağlan + StikDebug
        </a>
        <a className="btn btn-danger-soft btn-sm" href="localdevvpn://disable">
          <PowerOff size={14} aria-hidden="true" />
          Kes
        </a>
      </div>
    </div>
  );
}

interface LocalDevVpnPanelProps {
  onNotify?: (msg: string) => void;
}

export function LocalDevVpnPanel({ onNotify }: LocalDevVpnPanelProps) {
  const [config, setConfig] = useState<LocalDevVpnConfig>(() => loadSavedConfig());
  const [copiedId, setCopiedId] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch {
      // ignore storage errors
    }
  }, [config]);

  const tunnelCheck = useMemo(() => validateCidrClient(config.tunnelIp), [config.tunnelIp]);
  const deviceCheck = useMemo(() => validateCidrClient(config.deviceIp), [config.deviceIp]);
  const sameIpError =
    tunnelCheck.valid && deviceCheck.valid && tunnelCheck.ip === deviceCheck.ip
      ? 'Tunnel IP ve Device IP aynı adres olamaz.'
      : '';

  const loopbackYamlPath = useMemo(() => {
    const dev = deviceCheck.valid ? deviceCheck.ip : '10.7.0.1';
    const tun = tunnelCheck.valid ? tunnelCheck.ip : '10.7.1.1';
    return `/api/pairing/loopback.yaml?deviceIp=${encodeURIComponent(dev)}&tunnelIp=${encodeURIComponent(tun)}`;
  }, [deviceCheck, tunnelCheck]);

  const clashMiDeepLink = useMemo(() => {
    const fullYamlUrl = `${window.location.origin}${loopbackYamlPath}`;
    return `clashmi://install-config?url=${encodeURIComponent(fullYamlUrl)}&name=LocalDevVPN-Loopback&overwrite=false`;
  }, [loopbackYamlPath]);

  const copyValue = async (val: string, key: string, label: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedId(key);
      onNotify?.(`${label} kopyalandı: ${val}`);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === key ? '' : prev));
      }, 2000);
    } catch {
      onNotify?.('Kopyalama desteklenmedi.');
    }
  };

  return (
    <div className="stack">
      {/* 1-Tap LocalDevVPN Controls */}
      <LocalDevVpnQuickBar />

      {/* Quick Launch Target Apps via localdevvpn://enable?scheme=... */}
      <section className="card stack">
        <div>
          <h2 style={{ margin: '0 0 6px', fontSize: '1.06rem' }}>
            Tek Tık LocalDevVPN + Uygulama Geçişi
          </h2>
          <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--muted)' }}>
            <code>localdevvpn://enable?scheme=...</code> bağlantısı LocalDevVPN tünelini başlatıp 1
            saniye içinde seçtiğin uygulamaya otomatik döner. Trafiğin dış sunucuya gitmez, yalnızca
            cihaz içi <code>10.7.0.1</code> loopback köprüsü açılır.
          </p>
        </div>

        <div className="hero-actions">
          <a className="btn btn-primary btn-sm" href="localdevvpn://enable?scheme=sidestore">
            <Power size={14} aria-hidden="true" />
            LocalDevVPN → SideStore
          </a>
          <a className="btn btn-soft btn-sm" href="localdevvpn://enable?scheme=sideinstaller">
            <Power size={14} aria-hidden="true" />
            LocalDevVPN → SideInstaller
          </a>
          <a className="btn btn-soft btn-sm" href="localdevvpn://enable?scheme=stikdebug">
            <Sparkles size={14} aria-hidden="true" />
            LocalDevVPN → StikDebug (JIT)
          </a>
          <a className="btn btn-secondary btn-sm" href="localdevvpn://enable?scheme=ashell-mini">
            <Smartphone size={14} aria-hidden="true" />
            LocalDevVPN → a-Shell mini
          </a>
          <a className="btn btn-secondary btn-sm" href="localdevvpn://enable?scheme=altstore">
            <Smartphone size={14} aria-hidden="true" />
            LocalDevVPN → AltStore
          </a>
          <a className="btn btn-danger-soft btn-sm" href="localdevvpn://disable">
            <PowerOff size={14} aria-hidden="true" />
            Tüneli Kapat
          </a>
        </div>
      </section>

      {/* Tunnel IP & Device IP (CIDR) Configuration & Troubleshooting */}
      <section className="card stack">
        <div>
          <h2 style={{ margin: '0 0 6px', fontSize: '1.06rem' }}>
            LocalDevVPN IP / CIDR Yapılandırması ve Sorun Giderme
          </h2>
          <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--muted)' }}>
            SideStore yenileme hatası veya TCP port poll hatası alıyorsan LocalDevVPN içindeki{' '}
            <strong>Tunnel IP</strong> ve <strong>Device IP</strong> değerlerini aşağıdaki uyumlu
            ön ayarlardan biriyle eşleştir:
          </p>
        </div>

        <div className="segmented" role="group" aria-label="LocalDevVPN CIDR ön ayarları">
          {PRESETS.map((p) => {
            const active = config.tunnelIp === p.tunnelIp && config.deviceIp === p.deviceIp;
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setConfig((prev) => ({
                    ...prev,
                    tunnelIp: p.tunnelIp,
                    deviceIp: p.deviceIp,
                  }));
                  onNotify?.(`${p.label} IP ayarları seçildi.`);
                }}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        <div className="kv-grid">
          <div className="field">
            <label htmlFor="ldv-tunnel-ip">Tunnel IP (TunnelIfaceIP)</label>
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                id="ldv-tunnel-ip"
                type="text"
                value={config.tunnelIp}
                onChange={(e) => setConfig((prev) => ({ ...prev, tunnelIp: e.target.value }))}
                placeholder="10.7.1.1/32"
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                aria-label="Tunnel IP kopyala"
                onClick={() => copyValue(config.tunnelIp, 'tunnel-ip', 'Tunnel IP')}
              >
                {copiedId === 'tunnel-ip' ? <Check size={14} /> : <Copy size={14} />}
              </button>
            </div>
          </div>

          <div className="field">
            <label htmlFor="ldv-device-ip">Device IP (TunnelPeerIP)</label>
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                id="ldv-device-ip"
                type="text"
                value={config.deviceIp}
                onChange={(e) => setConfig((prev) => ({ ...prev, deviceIp: e.target.value }))}
                placeholder="10.7.0.1/32"
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                aria-label="Device IP kopyala"
                onClick={() => copyValue(config.deviceIp, 'device-ip', 'Device IP')}
              >
                {copiedId === 'device-ip' ? <Check size={14} /> : <Copy size={14} />}
              </button>
            </div>
          </div>
        </div>

        {(!tunnelCheck.valid || !deviceCheck.valid || sameIpError) && (
          <div className="notice danger" role="alert">
            <AlertCircle size={17} aria-hidden="true" style={{ flexShrink: 0 }} />
            <span>{sameIpError || tunnelCheck.error || deviceCheck.error}</span>
          </div>
        )}

        <div className="notice info">
          <Plane size={18} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Hücresel Veri / Uçak Modu &amp; JIT Avantajı:</strong> WireGuard Uçak
            Modu&apos;nda kapandığı için yalnızca Wi-Fi&apos;de çalışır. <strong>LocalDevVPN</strong>{' '}
            ve <strong>Clash Mi</strong> ise Uçak Modu&apos;nda açık kalarak SideStore/SideInstaller{' '}
            <em>Hücresel Veri Modu</em> (Mobile Data Mode) ve <em>StikDebug JIT</em> desteğini
            çalıştırır.
          </div>
        </div>
      </section>

      {/* Preferred Loopback Engine & Drop-in Alternatives */}
      <section className="card stack">
        <div>
          <h2 style={{ margin: '0 0 6px', fontSize: '1.06rem' }}>
            LocalDevVPN Kurulu Değilse? (Geri Yükleme &amp; Birebir Alternatifler)
          </h2>
          <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--muted)' }}>
            LocalDevVPN Aralık 2026&apos;da App Store&apos;dan kaldırıldı ancak zaten yüklü olan
            cihazlarda sorunsuz çalışmaya devam eder.
          </p>
        </div>

        <ol className="steps-list">
          <li>
            <strong>Daha önce indirdiysen (En Kolay):</strong> iPhone&apos;da{' '}
            <strong>App Store → Sağ Üst Profil → Uygulamalar (Satın Alınanlar)</strong> listesinde{' '}
            <em>LocalDevVPN</em>&apos;i arayıp buluttan tek tıkla tekrar indirebilirsin.
          </li>
          <li>
            <strong>Hiç indirmediysen — Clash Mi (LocalDevVPN Birebir Alternatifi):</strong> App
            Store&apos;dan ücretsiz <strong>Clash Mi</strong> indirip aşağıdaki tek tık butonla
            LocalDevVPN ile aynı <code>10.7.0.1</code> / <code>10.7.1.1</code> loopback profilini
            ekle (Uçak Modu ve Hücresel Veri desteklidir!).
          </li>
          <li>
            <strong>Wi-Fi için WireGuard Alternatifi:</strong> Ücretsiz <strong>WireGuard</strong>{' '}
            içine resmi <code>Loopback.conf</code> dosyasını ekleyip SideStore (EMProxy) veya{' '}
            <code>siboot</code> ile kullanabilirsin.
          </li>
        </ol>

        <div className="hero-actions">
          <a className="btn btn-primary btn-sm" href={clashMiDeepLink}>
            <Wifi size={15} aria-hidden="true" />
            Clash Mi&apos;ye Tek Tıkla Ekle
          </a>
          <a className="btn btn-soft btn-sm" href={loopbackYamlPath}>
            <Download size={14} aria-hidden="true" />
            Loopback.yaml İndir
          </a>
          <a className="btn btn-secondary btn-sm" href="/api/pairing/loopback.conf">
            <Download size={14} aria-hidden="true" />
            WireGuard Loopback.conf
          </a>
          <a
            className="btn btn-secondary btn-sm"
            href="https://github.com/jkcoxson/LocalDevVPN"
            target="_blank"
            rel="noopener noreferrer"
          >
            <ExternalLink size={14} aria-hidden="true" />
            LocalDevVPN GitHub
          </a>
        </div>
      </section>

      {/* iOS Shortcuts Automation Recipe */}
      <section className="card stack">
        <div>
          <h2 style={{ margin: '0 0 6px', fontSize: '1.06rem' }}>
            iOS Kestirmeler (Shortcuts) ile Otomatik 7 Günlük Yenileme
          </h2>
          <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--muted)' }}>
            LocalDevVPN yerleşik iOS 16+ Kestirme aksiyonuna sahiptir (uygulamayı açmadan arka
            planda bağlanır). Her gün otomatik yenileme için şu 3 adımlı Kestirmeyi oluştur:
          </p>
        </div>
        <ol className="steps-list">
          <li>
            <strong>LocalDevVPN</strong> aksiyonu ekle → <strong>Enable (Etkinleştir)</strong> seç
            (isteğe bağlı: Tunnel IP <code>{config.tunnelIp}</code>, Device IP{' '}
            <code>{config.deviceIp}</code>).
          </li>
          <li>
            <strong>SideStore → Refresh All Apps</strong> (veya <code>a-Shell mini</code> →{' '}
            <code>siboot refresh</code>) aksiyonunu ekle.
          </li>
          <li>
            <strong>LocalDevVPN</strong> aksiyonu ekle → <strong>Disable (Kapat)</strong> seç ve{' '}
            <em>Kestirmeler → Otomasyon → Günün Saati (Her Gün, Anında Çalıştır)</em> olarak bağla.
          </li>
        </ol>
      </section>
    </div>
  );
}
