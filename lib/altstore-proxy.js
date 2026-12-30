import dns from 'node:dns/promises';
import net from 'node:net';

function isBlockedIpv4(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true; // link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a >= 224) return true; // multicast/reserved
  return false;
}

function isBlockedIpv6(ip) {
  const lower = ip.toLowerCase();
  if (lower === '::' || lower === '::1') return true;
  if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // ULA
  if (lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) return true; // link-local
  if (lower.startsWith('ff')) return true; // multicast
  if (lower.startsWith('::ffff:')) {
    const v4 = lower.slice(7);
    if (net.isIP(v4) === 4) return isBlockedIpv4(v4);
  }
  return false;
}

function isBlockedIp(ip) {
  const kind = net.isIP(ip);
  if (kind === 4) return isBlockedIpv4(ip);
  if (kind === 6) return isBlockedIpv6(ip);
  return true;
}

async function assertSafePublicUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    throw new Error('Geçersiz URL formatı.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Güvenlik nedeniyle yalnızca HTTPS kaynakları desteklenir.');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (!hostname || hostname === 'localhost' || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    throw new Error('Yerel veya dahili adreslere erişim engellendi.');
  }
  if (net.isIP(hostname)) {
    if (isBlockedIp(hostname)) {
      throw new Error('Özel IP adreslerine erişim engellendi.');
    }
    return parsed.toString();
  }

  let records;
  try {
    records = await dns.lookup(hostname, { all: true });
  } catch {
    throw new Error('Alan adı çözümlenemedi.');
  }
  if (!records || records.length === 0) {
    throw new Error('Alan adı çözümlenemedi.');
  }
  for (const rec of records) {
    if (isBlockedIp(rec.address)) {
      throw new Error('Güvenlik nedeniyle özel ağ adresleri engellendi.');
    }
  }
  return parsed.toString();
}

/**
 * Performs an SSRF-safe HTTPS GET request, validating every redirect hop
 * and enforcing strict byte and timeout limits.
 */
export async function safeFetchBuffer(rawUrl, { maxBytes = 5 * 1024 * 1024, timeoutMs = 8000 } = {}) {
  let currentUrl = await assertSafePublicUrl(rawUrl);

  for (let hop = 0; hop < 5; hop++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response;
    try {
      response = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'AltPocket/1.0 (AltStore Source Reader)',
          Accept: 'application/json, image/png, */*;q=0.8',
        },
      });
    } finally {
      clearTimeout(timer);
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) {
        throw new Error('Yönlendirme adresi eksik.');
      }
      const nextUrl = new URL(location, currentUrl).toString();
      currentUrl = await assertSafePublicUrl(nextUrl);
      continue;
    }

    if (!response.ok) {
      throw new Error(`Kaynak sunucusu HTTP ${response.status} döndürdü.`);
    }

    const contentLength = Number(response.headers.get('content-length') || 0);
    if (contentLength > maxBytes) {
      throw new Error('Kaynak dosyası izin verilen boyut sınırını aşıyor.');
    }

    const chunks = [];
    let total = 0;
    const reader = response.body?.getReader();
    if (!reader) {
      return Buffer.alloc(0);
    }
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        reader.cancel().catch(() => {});
        throw new Error('Kaynak dosyası izin verilen boyut sınırını aşıyor.');
      }
      chunks.push(Buffer.from(value));
    }
    return Buffer.concat(chunks);
  }

  throw new Error('Çok fazla yönlendirme (redirect) algılandı.');
}

function normalizeColor(val, fallback = '#008084') {
  const s = String(val || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s;
  if (/^[0-9a-fA-F]{6}$/.test(s)) return `#${s}`;
  return fallback;
}

function safeHttps(val) {
  try {
    const u = new URL(String(val || '').trim());
    return u.protocol === 'https:' ? u.toString() : '';
  } catch {
    return '';
  }
}

/**
 * Fetches and normalizes an AltStore v1 or v2 JSON repository source.
 */
export async function fetchAltStoreSource(rawUrl) {
  const buf = await safeFetchBuffer(rawUrl, { maxBytes: 5 * 1024 * 1024, timeoutMs: 9000 });
  let json;
  try {
    json = JSON.parse(buf.toString('utf8'));
  } catch {
    throw new Error('Bu adres geçerli bir AltStore JSON kaynağı değil.');
  }

  if (!json || typeof json !== 'object' || !Array.isArray(json.apps)) {
    throw new Error('JSON içinde "apps" listesi bulunamadı.');
  }

  const apps = json.apps.slice(0, 120).map((app, index) => {
    const versions = Array.isArray(app.versions) ? app.versions : [];
    const latest = versions[0] || {};
    const rawScreenshots = Array.isArray(app.screenshotURLs)
      ? app.screenshotURLs
      : Array.isArray(app.screenshots?.iphone)
        ? app.screenshots.iphone.map((item) => (typeof item === 'string' ? item : item?.imageURL))
        : [];

    return {
      id: String(app.bundleIdentifier || `app-${index}`),
      name: String(app.name || 'İsimsiz Uygulama').slice(0, 100),
      bundleIdentifier: String(app.bundleIdentifier || '').slice(0, 160),
      developerName: String(app.developerName || json.name || 'Geliştirici').slice(0, 80),
      subtitle: String(app.subtitle || '').slice(0, 160),
      localizedDescription: String(app.localizedDescription || '').slice(0, 1200),
      iconURL: safeHttps(app.iconURL),
      tintColor: normalizeColor(app.tintColor || json.tintColor, '#008084'),
      version: String(latest.version || app.version || '1.0').slice(0, 40),
      versionDate: String(latest.date || app.versionDate || '').slice(0, 40),
      versionDescription: String(latest.localizedDescription || app.versionDescription || '').slice(0, 600),
      downloadURL: safeHttps(latest.downloadURL || app.downloadURL),
      size: Number(latest.size || app.size || 0) || 0,
      minOSVersion: String(latest.minOSVersion || '').slice(0, 20),
      screenshotURLs: rawScreenshots.map(safeHttps).filter(Boolean).slice(0, 6),
      versionsCount: versions.length || 1,
    };
  });

  const news = Array.isArray(json.news)
    ? json.news.slice(0, 12).map((item, idx) => ({
        id: String(item.identifier || `news-${idx}`),
        title: String(item.title || '').slice(0, 120),
        caption: String(item.caption || '').slice(0, 260),
        date: String(item.date || '').slice(0, 40),
        tintColor: normalizeColor(item.tintColor || json.tintColor, '#008084'),
        imageURL: safeHttps(item.imageURL),
        url: safeHttps(item.url),
      }))
    : [];

  return {
    name: String(json.name || 'AltStore Kaynağı').slice(0, 100),
    subtitle: String(json.subtitle || '').slice(0, 180),
    description: String(json.description || '').slice(0, 400),
    identifier: String(json.identifier || '').slice(0, 160),
    iconURL: safeHttps(json.iconURL),
    tintColor: normalizeColor(json.tintColor, '#008084'),
    website: safeHttps(json.website),
    appsCount: apps.length,
    apps,
    news,
  };
}
