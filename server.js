import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import multer from 'multer';
import { initializeApp as initializeAdminApp, getApps as getAdminApps } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore';
import { renderAppIconPng } from './lib/png-icon.js';
import { buildWebClipMobileConfig, validateHttpsUrl } from './lib/mobileconfig.js';
import { fetchAltStoreSource } from './lib/altstore-proxy.js';
import { inspectIpaBuffer, inspectCertAndProfile, buildOtaManifestPlist } from './lib/ipa-tools.js';
import {
  inspectPairingBuffer,
  LOOPBACK_WG_CONF,
  LOCALDEVVPN_DEFAULTS,
  buildClashMiLoopbackYaml,
} from './lib/pairing-tools.js';
import { seedCuratedCatalog } from './lib/seed-data.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const firebaseConfig = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf8')
);

const adminApp = getAdminApps().length
  ? getAdminApps()[0]
  : initializeAdminApp({ projectId: firebaseConfig.projectId });

const adminAuth = getAdminAuth(adminApp);
const adminDb = getAdminFirestore(adminApp, firebaseConfig.firestoreDatabaseId);

let catalogSeeded = false;
let seedingPromise = null;

async function ensureSeeded() {
  if (catalogSeeded) return true;
  if (!seedingPromise) {
    seedingPromise = seedCuratedCatalog(adminDb)
      .then(() => {
        catalogSeeded = true;
        return true;
      })
      .catch((err) => {
        console.warn('Curated catalog seed deferred:', err?.message || err);
        seedingPromise = null;
        return false;
      });
  }
  return seedingPromise;
}

const app = express();
app.set('trust proxy', true);
app.use(express.json({ limit: '1mb' }));

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const ipaUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 80 * 1024 * 1024, files: 1 },
});

const certUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 2 },
});

const pairingUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
});

function getPublicOrigin(req) {
  const proto = req.get('x-forwarded-proto')?.split(',')[0]?.trim() || req.protocol || 'https';
  const host = req.get('x-forwarded-host')?.split(',')[0]?.trim() || req.get('host');
  return `${proto}://${host}`;
}

async function verifyBearerToken(req, res) {
  const authHeader = req.get('authorization') || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Bu işlem için Google hesabınızla giriş yapmalısınız.' });
    return null;
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken) {
    res.status(401).json({ error: 'Geçersiz oturum belirteci.' });
    return null;
  }
  try {
    return await adminAuth.verifyIdToken(idToken);
  } catch {
    res.status(401).json({ error: 'Oturum doğrulanamadı. Lütfen tekrar giriş yapın.' });
    return null;
  }
}

app.get('/api/health', async (_req, res) => {
  const seeded = await ensureSeeded();
  res.json({ ok: true, seeded });
});

app.get('/api/icon.png', (req, res) => {
  const letter = String(req.query.letter || 'AP').slice(0, 2);
  const bg = String(req.query.bg || '#008084');
  const size = Number(req.query.size) || 180;
  const png = renderAppIconPng({ letter, bg, size });
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.send(png);
});

app.get('/api/mobileconfig/self', async (req, res) => {
  try {
    const origin = getPublicOrigin(req);
    const targetUrl = origin.startsWith('https://') ? `${origin}/` : `https://${req.get('host')}/`;
    const { xml, filename } = await buildWebClipMobileConfig({
      name: 'AltPocket',
      url: targetUrl,
      color: '#008084',
      letter: 'AP',
      fullScreen: true,
    });
    res.setHeader('Content-Type', 'application/x-apple-aspen-config; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(xml);
  } catch (err) {
    res.status(400).json({ error: err?.message || 'Profil oluşturulamadı.' });
  }
});

app.get('/api/mobileconfig', async (req, res) => {
  try {
    const name = String(req.query.name || '').trim();
    const url = String(req.query.url || '').trim();
    const color = String(req.query.color || '#008084').trim();
    const letter = String(req.query.letter || name.slice(0, 2) || 'A').trim();
    const iconUrl = String(req.query.iconUrl || '').trim();
    const fullScreen = req.query.fullScreen !== 'false';

    const { xml, filename } = await buildWebClipMobileConfig({
      name,
      url,
      color,
      letter,
      iconUrl,
      fullScreen,
    });

    res.setHeader('Content-Type', 'application/x-apple-aspen-config; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(xml);
  } catch (err) {
    res.status(400).json({ error: err?.message || 'WebClip profili oluşturulamadı.' });
  }
});

app.get('/api/sources/fetch', async (req, res) => {
  const sourceUrl = String(req.query.url || '').trim();
  if (!sourceUrl) {
    return res.status(400).json({ error: 'AltStore kaynak URL adresi gereklidir.' });
  }
  try {
    const sourceData = await fetchAltStoreSource(sourceUrl);
    res.setHeader('Cache-Control', 'public, max-age=120');
    res.json(sourceData);
  } catch (err) {
    res.status(400).json({ error: err?.message || 'AltStore kaynağı okunamadı.' });
  }
});

app.post('/api/ipa/inspect', (req, res) => {
  ipaUpload.single('ipa')(req, res, (uploadErr) => {
    if (uploadErr) {
      return res.status(400).json({ error: 'IPA dosyası yüklenemedi (maksimum 80 MB).' });
    }
    if (!req.file?.buffer) {
      return res.status(400).json({ error: 'Lütfen bir .ipa dosyası seçin.' });
    }
    try {
      const result = inspectIpaBuffer(req.file.buffer, req.file.originalname);
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err?.message || 'IPA dosyası analiz edilemedi.' });
    }
  });
});

app.post('/api/cert/inspect', (req, res) => {
  certUpload.fields([
    { name: 'p12', maxCount: 1 },
    { name: 'provision', maxCount: 1 },
  ])(req, res, (uploadErr) => {
    if (uploadErr) {
      return res.status(400).json({ error: 'Sertifika dosyaları yüklenemedi (maksimum 10 MB).' });
    }
    const p12File = req.files?.p12?.[0];
    const provFile = req.files?.provision?.[0];
    if (!p12File?.buffer) {
      return res.status(400).json({ error: 'Lütfen bir .p12 sertifika dosyası seçin.' });
    }
    try {
      const password = String(req.body?.password || '');
      const result = inspectCertAndProfile({
        p12Buffer: p12File.buffer,
        password,
        provisionBuffer: provFile?.buffer || null,
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err?.message || 'Sertifika doğrulanamadı.' });
    }
  });
});

app.post('/api/pairing/inspect', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  pairingUpload.single('pairing')(req, res, (uploadErr) => {
    if (uploadErr) {
      return res.status(400).json({ error: 'Pairing dosyası yüklenemedi (maksimum 5 MB).' });
    }
    if (!req.file?.buffer) {
      return res.status(400).json({ error: 'Lütfen bir .mobiledevicepairing, .plist veya .zip dosyası seçin.' });
    }
    try {
      const result = inspectPairingBuffer(req.file.buffer, req.file.originalname);
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err?.message || 'Pairing dosyası doğrulanamadı.' });
    }
  });
});

app.get('/api/pairing/loopback.conf', (_req, res) => {
  res.setHeader('Content-Type', 'application/octet-stream');
  res.setHeader('Content-Disposition', 'attachment; filename="Loopback.conf"');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(LOOPBACK_WG_CONF);
});

app.get('/api/pairing/loopback.yaml', (req, res) => {
  try {
    const deviceIp = String(req.query.deviceIp || '10.7.0.1').trim();
    const tunnelIp = String(req.query.tunnelIp || '10.7.1.1').trim();
    const yaml = buildClashMiLoopbackYaml({ deviceIp, tunnelIp });
    res.setHeader('Content-Type', 'application/x-yaml; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="Loopback.yaml"');
    res.setHeader('Cache-Control', 'public, max-age=600');
    res.send(yaml);
  } catch (err) {
    res.status(400).json({ error: err?.message || 'Loopback.yaml oluşturulamadı.' });
  }
});

app.get('/api/localdevvpn/info', (_req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.json({
    ...LOCALDEVVPN_DEFAULTS,
    presets: [
      {
        id: 'v13-default',
        label: 'LocalDevVPN v1.3+ (Varsayılan)',
        tunnelIp: '10.7.1.1/32',
        deviceIp: '10.7.0.1/32',
      },
      {
        id: 'sidestore-compat',
        label: 'SideStore Uyumluluk (/30)',
        tunnelIp: '10.7.1.1/30',
        deviceIp: '10.7.0.1/32',
      },
      {
        id: 'legacy-v11',
        label: 'Klasik v1.1 (/24)',
        tunnelIp: '10.7.0.0/24',
        deviceIp: '10.7.0.1/32',
      },
    ],
    deepLinks: {
      enable: 'localdevvpn://enable',
      disable: 'localdevvpn://disable',
      enableSideStore: 'localdevvpn://enable?scheme=sidestore',
      enableSideInstaller: 'localdevvpn://enable?scheme=sideinstaller',
      enableStikDebug: 'localdevvpn://enable?scheme=stikdebug',
      enableAShellMini: 'localdevvpn://enable?scheme=ashell-mini',
    },
  });
});

app.post('/api/ota/manifest', async (req, res) => {
  const decoded = await verifyBearerToken(req, res);
  if (!decoded) return;

  const title = String(req.body?.title || '').trim().slice(0, 80);
  const bundleId = String(req.body?.bundleId || '').trim().slice(0, 150);
  const bundleVersion = String(req.body?.bundleVersion || '1.0').trim().slice(0, 40);
  const ipaUrl = validateHttpsUrl(req.body?.ipaUrl);
  const iconUrl = req.body?.iconUrl ? (validateHttpsUrl(req.body.iconUrl) || '') : '';

  if (!title || !bundleId || !ipaUrl) {
    return res.status(400).json({
      error: 'Uygulama adı, Bundle ID ve geçerli bir HTTPS .ipa URL adresi gereklidir.',
    });
  }
  if (!/^[a-zA-Z0-9._-]+$/.test(bundleId)) {
    return res.status(400).json({ error: 'Bundle ID yalnızca harf, rakam, nokta, tire ve alt çizgi içerebilir.' });
  }

  try {
    const manifestId = crypto.randomBytes(16).toString('hex');
    const createdAt = new Date().toISOString();
    const record = {
      ownerId: decoded.uid,
      title,
      bundleId,
      bundleVersion,
      ipaUrl,
      iconUrl,
      createdAt,
    };

    await adminDb.collection('otaManifests').doc(manifestId).set(record);

    const origin = getPublicOrigin(req);
    const httpsOrigin = origin.startsWith('https://') ? origin : `https://${req.get('host')}`;
    const manifestUrl = `${httpsOrigin}/api/ota/manifest/${manifestId}.plist`;
    const itmsUrl = `itms-services://?action=download-manifest&url=${encodeURIComponent(manifestUrl)}`;

    res.status(201).json({
      id: manifestId,
      ...record,
      manifestUrl,
      itmsUrl,
    });
  } catch (err) {
    console.error('Failed to store OTA manifest:', err);
    res.status(500).json({ error: 'OTA kurulum manifesti kaydedilemedi.' });
  }
});

app.get('/api/ota/manifest/:id.plist', async (req, res) => {
  const manifestId = String(req.params.id || '');
  if (!/^[a-f0-9]{32}$/.test(manifestId)) {
    return res.status(404).send('Not found');
  }
  try {
    const snap = await adminDb.collection('otaManifests').doc(manifestId).get();
    if (!snap.exists) {
      return res.status(404).send('Not found');
    }
    const data = snap.data();
    const origin = getPublicOrigin(req);
    const httpsOrigin = origin.startsWith('https://') ? origin : `https://${req.get('host')}`;
    const fallbackIcon = `${httpsOrigin}/api/icon.png?letter=${encodeURIComponent(data.title.slice(0, 2))}&bg=008084&size=180`;

    const plistXml = buildOtaManifestPlist({
      title: data.title,
      bundleId: data.bundleId,
      bundleVersion: data.bundleVersion || '1.0',
      ipaUrl: data.ipaUrl,
      iconUrl: data.iconUrl || fallbackIcon,
    });

    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.send(plistXml);
  } catch (err) {
    console.error('Error serving OTA manifest:', err);
    res.status(500).send('Internal server error');
  }
});

app.delete('/api/ota/manifest/:id', async (req, res) => {
  const decoded = await verifyBearerToken(req, res);
  if (!decoded) return;

  const manifestId = String(req.params.id || '');
  if (!/^[a-f0-9]{32}$/.test(manifestId)) {
    return res.status(400).json({ error: 'Geçersiz manifest kimliği.' });
  }

  try {
    const docRef = adminDb.collection('otaManifests').doc(manifestId);
    const snap = await docRef.get();
    if (!snap.exists) {
      return res.status(404).json({ error: 'Manifest bulunamadı.' });
    }
    if (snap.data()?.ownerId !== decoded.uid) {
      return res.status(403).json({ error: 'Bu manifesti silme yetkiniz yok.' });
    }
    await docRef.delete();
    res.json({ deleted: true, id: manifestId });
  } catch (err) {
    console.error('Failed to delete OTA manifest:', err);
    res.status(500).json({ error: 'Manifest silinemedi.' });
  }
});

// Serve Vite production build
const distDir = path.join(__dirname, 'dist');
app.use(express.static(distDir, { maxAge: '1h', index: false }));

app.get('/{*splat}', (_req, res) => {
  const indexFile = path.join(distDir, 'index.html');
  if (fs.existsSync(indexFile)) {
    res.sendFile(indexFile);
  } else {
    res.status(503).send('Build output not found. Run npm run build first.');
  }
});

const port = Number(process.env.PORT) || 8080;
const host = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';

app.listen(port, host, () => {
  console.log(`AltPocket running at http://localhost:${port}`);
  ensureSeeded();
});
