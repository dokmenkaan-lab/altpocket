import crypto from 'node:crypto';
import AdmZip from 'adm-zip';
import bplistParser from 'bplist-parser';
import plist from 'plist';
import forge from 'node-forge';

const MAX_PLIST_BYTES = 1024 * 1024; // 1 MiB
const ZIP_MAGIC = Buffer.from([0x50, 0x4b, 0x03, 0x04]);
const ED25519_PKCS8_PREFIX = Buffer.from('302e020100300506032b657004220420', 'hex');

const LOCKDOWN_REQUIRED_KEYS = [
  'HostCertificate',
  'HostPrivateKey',
  'DeviceCertificate',
  'HostID',
  'SystemBUID',
];

export const LOOPBACK_WG_CONF = `[Interface]
PrivateKey = AIIeeUDvk3NeAFJ9BWCQvPJize/9WZibMnGJ/0rt5k4=
Address = 10.7.0.10/24

[Peer]
PublicKey = kHDoekeYhBvfW9a9UQ+UCmpbG423eejTjcjW+DT+JF0=
AllowedIPs = 10.7.0.1/32
Endpoint = 127.0.0.1:51820
PersistentKeepalive = 25
`;

export const LOCALDEVVPN_DEFAULTS = {
  tunnelIp: '10.7.1.1/32',
  deviceIp: '10.7.0.1/32',
  compatTunnelIp: '10.7.1.1/30',
  legacyTunnelIp: '10.7.0.0/24',
  scheme: 'localdevvpn',
  repoUrl: 'https://github.com/jkcoxson/LocalDevVPN',
};

export function validateCidrIpv4(rawInput, defaultPrefix = 32) {
  const value = String(rawInput || '').trim();
  const match = value.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?:\/(\d{1,2}))?$/);
  if (!match) {
    throw new Error('Geçersiz IPv4 / CIDR formatı (örnek: 10.7.0.1/32).');
  }
  const octets = match.slice(1, 5).map(Number);
  if (octets.some((n) => n < 0 || n > 255)) {
    throw new Error('IPv4 oktetleri 0 ile 255 arasında olmalıdır.');
  }
  const prefix = match[5] !== undefined ? Number(match[5]) : defaultPrefix;
  if (prefix < 8 || prefix > 32) {
    throw new Error('CIDR ön eki /8 ile /32 arasında olmalıdır.');
  }
  const ip = octets.join('.');
  return { ip, prefix, cidr: `${ip}/${prefix}` };
}

/**
 * Builds a Clash Mi (mihomo) Loopback.yaml profile compatible with LocalDevVPN
 * routes (10.7.0.1 loopback without touching default internet traffic).
 */
export function buildClashMiLoopbackYaml({
  deviceIp = '10.7.0.1',
  tunnelIp = '10.7.1.1',
} = {}) {
  const peer = validateCidrIpv4(deviceIp, 32);
  const iface = validateCidrIpv4(tunnelIp, 32);
  if (peer.ip === iface.ip) {
    throw new Error('Tunnel IP ve Device IP aynı adres olamaz.');
  }
  const netParts = peer.ip.split('.');
  const routeSubnet = `${netParts[0]}.${netParts[1]}.0.0/16`;

  return `mode: rule
ipv6: false
proxies:
  - name: Direct
    type: direct
proxy-groups:
  - name: Loopback
    type: select
    proxies:
      - Direct
rules:
  - MATCH,DIRECT
dns:
  enable: true
  ipv6: false
  enhanced-mode: redir-host
  fake-ip-range: ${iface.ip}/16
  nameserver:
    - 1.1.1.1
    - 8.8.8.8
    - 9.9.9.9
tun:
  enable: true
  stack: gvisor
  mtu: 1280
  auto-route: true
  dns-hijack:
    - any:53
  loopback-address:
    - ${peer.ip}
  route-address:
    - ${routeSubnet}
    - 172.19.0.0/16
    - fdfe:dcbe:9876::/126
  route-exclude-address:
    - 0.0.0.0/0
  inet4-route-address:
    - ${routeSubnet}
    - 172.19.0.0/16
  inet6-route-address:
    - fdfe:dcbe:9876::/126
  inet4-route-exclude-address:
    - 0.0.0.0/0
`;
}

function hasBytesOrText(obj, key) {
  const val = obj?.[key];
  if (Buffer.isBuffer(val)) return val.length > 0;
  if (val instanceof Uint8Array) return val.byteLength > 0;
  if (typeof val === 'string') return val.trim().length > 0;
  return false;
}

function toBufferIfPossible(val) {
  if (Buffer.isBuffer(val)) return val;
  if (val instanceof Uint8Array) return Buffer.from(val);
  if (typeof val === 'string') {
    const cleaned = val.replace(/\s+/g, '');
    if (cleaned.length > 0 && /^[A-Za-z0-9+/=]+$/.test(cleaned)) {
      try {
        return Buffer.from(cleaned, 'base64');
      } catch {
        return null;
      }
    }
  }
  return null;
}

function sanitizeForPlist(value) {
  if (value === null || value === undefined) return undefined;
  if (Buffer.isBuffer(value)) return value;
  if (value instanceof Uint8Array) return Buffer.from(value);
  if (value instanceof Date) return value;
  if (typeof value === 'bigint') return Number(value);
  if (typeof value === 'boolean' || typeof value === 'number' || typeof value === 'string') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(sanitizeForPlist).filter((v) => v !== undefined);
  }
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      const sanitized = sanitizeForPlist(v);
      if (sanitized !== undefined) {
        out[k] = sanitized;
      }
    }
    return out;
  }
  return undefined;
}

function extractHostCertMeta(hostCertVal) {
  try {
    let certBuf = null;
    if (Buffer.isBuffer(hostCertVal)) {
      certBuf = hostCertVal;
    } else if (hostCertVal instanceof Uint8Array) {
      certBuf = Buffer.from(hostCertVal);
    } else if (typeof hostCertVal === 'string') {
      certBuf = Buffer.from(hostCertVal, 'utf8');
    }
    if (!certBuf || certBuf.length === 0) return { hostCertNotAfter: '', hostCertExpired: null };

    const text = certBuf.toString('utf8');
    let certObj;
    if (text.includes('BEGIN CERTIFICATE')) {
      certObj = forge.pki.certificateFromPem(text);
    } else {
      const der = forge.util.createBuffer(certBuf.toString('binary'));
      const asn1 = forge.asn1.fromDer(der);
      certObj = forge.pki.certificateFromAsn1(asn1);
    }
    const notAfterDate = certObj?.validity?.notAfter || null;
    return {
      hostCertNotAfter: notAfterDate ? notAfterDate.toISOString() : '',
      hostCertExpired: notAfterDate ? notAfterDate.getTime() < Date.now() : null,
    };
  } catch {
    return { hostCertNotAfter: '', hostCertExpired: null };
  }
}

function verifyEd25519Pair(dict) {
  const identifier = typeof dict.identifier === 'string' ? dict.identifier.trim() : '';
  if (!identifier) {
    return { valid: false, derivedPub: null };
  }
  const seedBuf = toBufferIfPossible(dict.private_key);
  if (!seedBuf || seedBuf.length !== 32) {
    return { valid: false, derivedPub: null };
  }
  try {
    const privObj = crypto.createPrivateKey({
      key: Buffer.concat([ED25519_PKCS8_PREFIX, seedBuf]),
      format: 'der',
      type: 'pkcs8',
    });
    const derivedPub = crypto
      .createPublicKey(privObj)
      .export({ type: 'spki', format: 'der' })
      .subarray(-32);

    if (dict.public_key !== undefined && dict.public_key !== null) {
      const pubBuf = toBufferIfPossible(dict.public_key);
      if (!pubBuf || pubBuf.length !== 32 || !derivedPub.equals(pubBuf)) {
        return { valid: false, derivedPub: null };
      }
    }
    return { valid: true, derivedPub: Buffer.from(derivedPub) };
  } catch {
    return { valid: false, derivedPub: null };
  }
}

/**
 * Inspects and normalizes an iOS pairing file (.mobiledevicepairing, .plist, .xml, or .zip)
 * strictly in memory without persisting or logging private keys.
 */
export function inspectPairingBuffer(inputBuffer, originalFilename = 'pairing.mobiledevicepairing') {
  if (!Buffer.isBuffer(inputBuffer) || inputBuffer.length === 0) {
    throw new Error('Lütfen geçerli bir pairing dosyası seçin.');
  }

  let plistBuf = inputBuffer;
  let extractedFromZip = false;
  let innerFilename = '';
  const safeFilename = String(originalFilename || 'pairing.mobiledevicepairing').slice(0, 120);

  if (inputBuffer.length >= 4 && inputBuffer.subarray(0, 4).equals(ZIP_MAGIC)) {
    let zip;
    try {
      zip = new AdmZip(inputBuffer);
    } catch {
      throw new Error('ZIP arşivi açılamadı. Dosyanın bozuk olmadığından emin olun.');
    }

    const candidates = zip.getEntries().filter((entry) => {
      if (entry.isDirectory) return false;
      const name = entry.entryName || '';
      if (name.startsWith('__MACOSX/') || name.includes('/__MACOSX/')) return false;
      const base = name.split('/').pop() || '';
      if (!base || base.startsWith('._')) return false;
      return true;
    });

    const preferred =
      candidates.find((e) => /\.(mobiledevicepairing|plist|xml)$/i.test(e.entryName)) ||
      (candidates.length === 1 ? candidates[0] : null);

    if (!preferred) {
      throw new Error('ZIP içinde .mobiledevicepairing veya .plist dosyası bulunamadı.');
    }
    if (preferred.header.size > MAX_PLIST_BYTES) {
      throw new Error('ZIP içindeki pairing dosyası beklenmedik derecede büyük (maks. 1 MB).');
    }

    plistBuf = preferred.getData();
    extractedFromZip = true;
    innerFilename = String(preferred.entryName.split('/').pop() || preferred.entryName).slice(0, 120);
  }

  if (plistBuf.length > MAX_PLIST_BYTES) {
    throw new Error('Pairing dosyası izin verilen boyut sınırını aşıyor (maks. 1 MB).');
  }

  let sourceFormat = 'xml-plist';
  let parsed;
  try {
    const isBinaryPlist =
      plistBuf.length >= 6 && plistBuf.subarray(0, 6).toString('ascii') === 'bplist';
    if (isBinaryPlist) {
      sourceFormat = 'binary-plist';
      const bp = bplistParser.parseBuffer(plistBuf);
      parsed = Array.isArray(bp) ? bp[0] : bp;
    } else {
      let xmlStr = plistBuf.toString('utf8');
      if (xmlStr.charCodeAt(0) === 0xfeff) {
        xmlStr = xmlStr.slice(1);
      }
      parsed = plist.parse(xmlStr);
    }
  } catch {
    throw new Error('Seçilen dosya geçerli bir XML veya binary plist olarak okunamadı.');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Pairing plist içeriği beklenen sözlük (dict) formatında değil.');
  }

  const hasLockdown = LOCKDOWN_REQUIRED_KEYS.every((k) => hasBytesOrText(parsed, k));
  const edCheck = verifyEd25519Pair(parsed);
  const hasRemotePairing = edCheck.valid;

  if (!hasLockdown && !hasRemotePairing) {
    throw new Error(
      'Seçilen dosya geçerli bir iOS Pairing (.mobiledevicepairing / .plist) kaydı içermiyor. Lütfen iLoader, idevice_pair, jitterbugpair veya SideStore tarafından üretilen dosyayı seçin.'
    );
  }

  const { hostCertNotAfter, hostCertExpired } = hasLockdown
    ? extractHostCertMeta(parsed.HostCertificate)
    : { hostCertNotAfter: '', hostCertExpired: null };

  const sanitizedDict = sanitizeForPlist(parsed) || {};
  if (hasRemotePairing && edCheck.derivedPub && !Buffer.isBuffer(sanitizedDict.public_key)) {
    sanitizedDict.public_key = edCheck.derivedPub;
  }
  if (hasRemotePairing && edCheck.derivedPub && Buffer.isBuffer(sanitizedDict.private_key)) {
    // keep Buffer as-is
  } else if (hasRemotePairing && typeof sanitizedDict.private_key === 'string') {
    const seed = toBufferIfPossible(sanitizedDict.private_key);
    if (seed && seed.length === 32) sanitizedDict.private_key = seed;
  }

  const normalizedXmlPlist = plist.build(sanitizedDict);
  const normalizedBase64 = Buffer.from(normalizedXmlPlist, 'utf8').toString('base64');

  let recordType = 'lockdown';
  if (hasLockdown && hasRemotePairing) recordType = 'combined';
  else if (hasRemotePairing) recordType = 'remotepairing';

  const compatibleApps = [
    {
      name: 'LocalDevVPN (10.7.0.1)',
      supported: true,
      note: hasRemotePairing
        ? 'Uçak Modu / Hücresel Veri Modu ve JIT dahil tam uyumludur (iOS 17.4–27+).'
        : 'iOS 26.3 ve altı Lockdown tünellerinde çalışır; iOS 26.4+ için RemotePairing veya VPNsiz doğrudan bağlantı önerilir.',
    },
    {
      name: 'siboot (a-Shell mini)',
      supported: true,
      note: hasLockdown
        ? 'VPN gerektirmeden veya LocalDevVPN / WireGuard ile bağlanır.'
        : 'LocalDevVPN, Clash Mi veya WireGuard Loopback.conf ile bağlanır.',
    },
    {
      name: 'SideInstaller',
      supported: true,
      note: hasLockdown
        ? 'Tek tıkla aktarım, VPNsiz bağlantı ve LocalDevVPN desteklenir.'
        : 'Tek tıkla aktarım (LocalDevVPN / Loopback VPN ile) desteklenir.',
    },
    {
      name: 'SideStore',
      supported: true,
      note: 'LocalDevVPN veya WireGuard EMProxy ile ALTPairingFile.mobiledevicepairing kullanır.',
    },
    {
      name: 'LiveContainer + SideStore',
      supported: true,
      note: 'LocalDevVPN ile 3 uygulama sınırını aşarak çoklu IPA çalıştırır.',
    },
    {
      name: 'StikDebug (JIT)',
      supported: true,
      note: hasRemotePairing
        ? 'LocalDevVPN veya Clash Mi üzerinden iOS 17.4+ JIT etkinleştirme için uyumludur.'
        : 'LocalDevVPN ile Lockdown DDI/JIT bağlama için uyumludur.',
    },
    {
      name: 'Feather',
      supported: true,
      note: 'LocalDevVPN açıkken cihaz içi kurulumda pairingFile.plist olarak kullanılır.',
    },
  ];

  return {
    filename: safeFilename,
    extractedFromZip,
    innerFilename,
    sourceFormat,
    recordType,
    hasLockdown,
    hasRemotePairing,
    ed25519Verified: Boolean(hasRemotePairing),
    udid:
      typeof parsed.UDID === 'string'
        ? parsed.UDID
        : typeof parsed.peer_udid === 'string'
          ? parsed.peer_udid
          : '',
    hostId: typeof parsed.HostID === 'string' ? parsed.HostID : '',
    remoteIdentifier: typeof parsed.identifier === 'string' ? parsed.identifier : '',
    systemBuidPresent: hasBytesOrText(parsed, 'SystemBUID'),
    wifiMac: typeof parsed.WiFiMACAddress === 'string' ? parsed.WiFiMACAddress : '',
    escrowBagPresent: hasBytesOrText(parsed, 'EscrowBag'),
    hostCertNotAfter,
    hostCertExpired,
    supportsDirectNoVpn: hasLockdown,
    supportsLoopbackVpn: true,
    compatibleApps,
    normalizedXmlPlist,
    normalizedBase64,
  };
}
