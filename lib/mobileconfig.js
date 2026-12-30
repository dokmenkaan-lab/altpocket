import crypto from 'node:crypto';
import plist from 'plist';
import { renderAppIconPng } from './png-icon.js';
import { safeFetchBuffer } from './altstore-proxy.js';

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function slugify(input) {
  return String(input || 'app')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'app';
}

export function validateHttpsUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:') return null;
  return parsed.toString();
}

/**
 * Generates an Apple iOS Configuration Profile (.mobileconfig) containing a
 * full-screen WebClip payload so users can install an app icon directly to their
 * iPhone Home Screen without a PC or signing certificate.
 */
export async function buildWebClipMobileConfig({
  name,
  url,
  color = '#008084',
  letter = 'A',
  iconUrl = '',
  fullScreen = true,
}) {
  const safeUrl = validateHttpsUrl(url);
  if (!safeUrl) {
    throw new Error('Geçerli bir HTTPS URL gereklidir.');
  }

  const label = String(name || 'AltPocket App').trim().slice(0, 60);
  if (!label) {
    throw new Error('Uygulama adı boş olamaz.');
  }

  let iconBuffer = null;
  const safeIconUrl = validateHttpsUrl(iconUrl);
  if (safeIconUrl) {
    try {
      const fetched = await safeFetchBuffer(safeIconUrl, { maxBytes: 512 * 1024, timeoutMs: 4000 });
      if (fetched.length >= 8 && fetched.subarray(0, 8).equals(PNG_MAGIC)) {
        iconBuffer = fetched;
      }
    } catch {
      // Fallback cleanly to generated PNG monogram icon
    }
  }

  if (!iconBuffer) {
    iconBuffer = renderAppIconPng({
      letter: letter || label.slice(0, 2),
      bg: color,
      size: 180,
    });
  }

  const slug = slugify(label);
  const clipUuid = crypto.randomUUID().toUpperCase();
  const rootUuid = crypto.randomUUID().toUpperCase();

  const webClipPayload = {
    FullScreen: Boolean(fullScreen),
    Icon: iconBuffer,
    IgnoreManifestScope: false,
    IsRemovable: true,
    Label: label,
    PayloadDescription: `${label} uygulamasını Ana Ekrana ekler.`,
    PayloadDisplayName: label,
    PayloadIdentifier: `app.altpocket.webclip.${slug}.${clipUuid.slice(0, 8)}`,
    PayloadOrganization: 'AltPocket',
    PayloadType: 'com.apple.webClip.managed',
    PayloadUUID: clipUuid,
    PayloadVersion: 1,
    Precomposed: true,
    URL: safeUrl,
  };

  const configProfile = {
    ConsentText: {
      default: `${label} kısayolu iPhone Ana Ekranınıza eklenecektir. İstediğiniz zaman normal bir uygulama gibi silebilirsiniz.`,
    },
    PayloadContent: [webClipPayload],
    PayloadDescription: `${label} için PC gerektirmeyen Ana Ekran uygulama profili (AltPocket).`,
    PayloadDisplayName: `${label} — AltPocket`,
    PayloadIdentifier: `app.altpocket.profile.${slug}.${rootUuid.slice(0, 8)}`,
    PayloadOrganization: 'AltPocket',
    PayloadRemovalDisallowed: false,
    PayloadType: 'Configuration',
    PayloadUUID: rootUuid,
    PayloadVersion: 1,
  };

  const xml = plist.build(configProfile);
  return {
    xml,
    filename: `${slug}.mobileconfig`,
  };
}
