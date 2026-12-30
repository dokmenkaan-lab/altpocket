import AdmZip from 'adm-zip';
import bplistParser from 'bplist-parser';
import plist from 'plist';
import forge from 'node-forge';
import crypto from 'node:crypto';

function parsePlistBuffer(buf) {
  if (!buf || buf.length < 8) {
    throw new Error('Plist dosyası boş veya bozuk.');
  }
  const magic = buf.subarray(0, 6).toString('ascii');
  if (magic === 'bplist') {
    const parsed = bplistParser.parseBuffer(buf);
    return Array.isArray(parsed) ? parsed[0] : parsed;
  }
  return plist.parse(buf.toString('utf8'));
}

export function parseMobileProvisionBuffer(buf) {
  const raw = buf.toString('latin1');
  const start = raw.indexOf('<?xml');
  const end = raw.indexOf('</plist>');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('Geçerli bir .mobileprovision dosyası çözümlenemedi.');
  }
  const xmlText = buf.subarray(start, end + '</plist>'.length).toString('utf8');
  const data = plist.parse(xmlText);
  const exp = data.ExpirationDate ? new Date(data.ExpirationDate) : null;
  const created = data.CreationDate ? new Date(data.CreationDate) : null;
  const devices = Array.isArray(data.ProvisionedDevices) ? data.ProvisionedDevices : [];
  const devCerts = Array.isArray(data.DeveloperCertificates) ? data.DeveloperCertificates : [];
  const certFingerprints = devCerts
    .filter((c) => Buffer.isBuffer(c))
    .map((c) => crypto.createHash('sha1').update(c).digest('hex').toUpperCase());

  let profileType = 'App Store / Bilinmiyor';
  if (data.ProvisionsAllDevices) {
    profileType = 'Enterprise (In-House)';
  } else if (devices.length > 0) {
    profileType = data.Entitlements?.['get-task-allow'] ? 'Development (Geliştirici)' : 'Ad-Hoc (Cihaz Bazlı)';
  }

  return {
    name: String(data.Name || ''),
    teamName: String(data.TeamName || ''),
    teamIdentifier: Array.isArray(data.TeamIdentifier) ? String(data.TeamIdentifier[0] || '') : '',
    appIdName: String(data.AppIDName || ''),
    applicationIdentifier: String(data.Entitlements?.['application-identifier'] || ''),
    profileType,
    provisionedDevicesCount: devices.length,
    provisionsAllDevices: Boolean(data.ProvisionsAllDevices),
    creationDate: created ? created.toISOString() : '',
    expirationDate: exp ? exp.toISOString() : '',
    isExpired: exp ? exp.getTime() < Date.now() : false,
    certFingerprints,
  };
}

/**
 * Inspects an uploaded .ipa archive in memory, reading Info.plist, code signature presence,
 * and embedded.mobileprovision metadata without storing the file.
 */
export function inspectIpaBuffer(ipaBuffer, originalFilename = 'app.ipa') {
  let zip;
  try {
    zip = new AdmZip(ipaBuffer);
  } catch {
    throw new Error('Geçerli bir .ipa (ZIP) arşivi açılamadı.');
  }

  const entries = zip.getEntries();
  const infoEntry = entries.find((e) => /^Payload\/[^/]+\.app\/Info\.plist$/.test(e.entryName));
  if (!infoEntry) {
    throw new Error('IPA içinde Payload/*.app/Info.plist bulunamadı.');
  }
  if (infoEntry.header.size > 5 * 1024 * 1024) {
    throw new Error('Info.plist beklenmedik derecede büyük.');
  }

  const appPrefix = infoEntry.entryName.replace(/Info\.plist$/, '');
  const info = parsePlistBuffer(infoEntry.getData());

  const hasCodeSignature = entries.some(
    (e) => e.entryName === `${appPrefix}_CodeSignature/CodeResources`
  );
  const provEntry = entries.find(
    (e) => e.entryName === `${appPrefix}embedded.mobileprovision`
  );

  let embeddedProvision = null;
  if (provEntry && provEntry.header.size <= 5 * 1024 * 1024) {
    try {
      embeddedProvision = parseMobileProvisionBuffer(provEntry.getData());
    } catch {
      embeddedProvision = null;
    }
  }

  return {
    filename: String(originalFilename).slice(0, 120),
    fileSizeBytes: ipaBuffer.length,
    appName: String(info.CFBundleDisplayName || info.CFBundleName || info.CFBundleExecutable || 'Bilinmeyen Uygulama'),
    bundleId: String(info.CFBundleIdentifier || ''),
    version: String(info.CFBundleShortVersionString || info.CFBundleVersion || '1.0'),
    buildVersion: String(info.CFBundleVersion || ''),
    minOsVersion: String(info.MinimumOSVersion || ''),
    executableName: String(info.CFBundleExecutable || ''),
    hasCodeSignature,
    embeddedProvision,
  };
}

/**
 * Validates a PKCS#12 (.p12) Apple signing certificate and optional .mobileprovision
 * strictly in memory (nothing is saved to disk or database).
 */
export function inspectCertAndProfile({ p12Buffer, password = '', provisionBuffer = null }) {
  let p12;
  try {
    const der = forge.util.createBuffer(p12Buffer.toString('binary'));
    const asn1 = forge.asn1.fromDer(der);
    p12 = forge.pkcs12.pkcs12FromAsn1(asn1, false, String(password || ''));
  } catch {
    throw new Error('.p12 sertifikası açılamadı. Parolanın doğru olduğundan emin olun.');
  }

  const certBags = p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] || [];
  const keyBags = p12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[forge.pki.oids.pkcs8ShroudedKeyBag] || [];
  const rawKeyBags = p12.getBags({ bagType: forge.pki.oids.keyBag })[forge.pki.oids.keyBag] || [];

  const certObj = certBags[0]?.cert;
  if (!certObj) {
    throw new Error('.p12 dosyasında sertifika bulunamadı.');
  }

  const certDerBytes = forge.asn1.toDer(forge.pki.certificateToAsn1(certObj)).getBytes();
  const sha1 = crypto.createHash('sha1').update(Buffer.from(certDerBytes, 'binary')).digest('hex').toUpperCase();

  const subjectCn = certObj.subject.getField('CN')?.value || '';
  const subjectOu = certObj.subject.getField('OU')?.value || '';
  const subjectO = certObj.subject.getField('O')?.value || '';
  const issuerCn = certObj.issuer.getField('CN')?.value || '';
  const notBefore = certObj.validity.notBefore ? certObj.validity.notBefore.toISOString() : '';
  const notAfter = certObj.validity.notAfter ? certObj.validity.notAfter.toISOString() : '';
  const isExpired = certObj.validity.notAfter ? certObj.validity.notAfter.getTime() < Date.now() : false;
  const hasPrivateKey = keyBags.length > 0 || rawKeyBags.length > 0;

  let provision = null;
  let certMatchesProvision = null;
  if (provisionBuffer) {
    provision = parseMobileProvisionBuffer(provisionBuffer);
    certMatchesProvision = provision.certFingerprints.includes(sha1);
  }

  return {
    certificate: {
      commonName: String(subjectCn),
      teamId: String(subjectOu),
      organization: String(subjectO),
      issuer: String(issuerCn),
      notBefore,
      notAfter,
      isExpired,
      hasPrivateKey,
      sha1Fingerprint: sha1,
    },
    provision,
    certMatchesProvision,
  };
}

/**
 * Generates Apple OTA XML manifest.plist for direct Safari installation via itms-services://
 */
export function buildOtaManifestPlist({ title, bundleId, bundleVersion, ipaUrl, iconUrl = '' }) {
  const assets = [
    {
      kind: 'software-package',
      url: ipaUrl,
    },
  ];
  if (iconUrl) {
    assets.push(
      { kind: 'display-image', url: iconUrl },
      { kind: 'full-size-image', url: iconUrl }
    );
  }

  const manifestObj = {
    items: [
      {
        assets,
        metadata: {
          'bundle-identifier': bundleId,
          'bundle-version': bundleVersion,
          kind: 'software',
          title,
        },
      },
    ],
  };
  return plist.build(manifestObj);
}
