export type WebAppCategory =
  | 'emulator'
  | 'tool'
  | 'design'
  | 'game'
  | 'productivity'
  | 'dev'
  | 'custom';

export interface WebAppRecord {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  url: string;
  developer: string;
  category: WebAppCategory;
  accentColor: string;
  iconLetter: string;
  iconUrl: string;
  fullScreen: boolean;
  isPublic: boolean;
  isCurated: boolean;
  ownerId: string;
  createdAt: string;
}

export interface AltSourceRecord {
  id: string;
  name: string;
  url: string;
  description: string;
  tintColor: string;
  isPublic: boolean;
  isCurated: boolean;
  ownerId: string;
  createdAt: string;
}

export interface InstallationRecord {
  id: string;
  ownerId: string;
  appName: string;
  appType: 'webclip' | 'ipa_ota' | 'ipa_pairing';
  targetUrl: string;
  bundleId: string;
  version: string;
  accentColor: string;
  iconLetter: string;
  iconUrl: string;
  fullScreen: boolean;
  otaManifestId: string;
  installedAt: string;
}

export interface OtaManifestRecord {
  id: string;
  ownerId: string;
  title: string;
  bundleId: string;
  bundleVersion: string;
  ipaUrl: string;
  iconUrl: string;
  createdAt: string;
}

export interface ParsedAltStoreApp {
  id: string;
  name: string;
  bundleIdentifier: string;
  developerName: string;
  subtitle: string;
  localizedDescription: string;
  iconURL: string;
  tintColor: string;
  version: string;
  versionDate: string;
  versionDescription: string;
  downloadURL: string;
  size: number;
  minOSVersion: string;
  screenshotURLs: string[];
  versionsCount: number;
}

export interface ParsedAltStoreNews {
  id: string;
  title: string;
  caption: string;
  date: string;
  tintColor: string;
  imageURL: string;
  url: string;
}

export interface ParsedAltStoreSource {
  name: string;
  subtitle: string;
  description: string;
  identifier: string;
  iconURL: string;
  tintColor: string;
  website: string;
  appsCount: number;
  apps: ParsedAltStoreApp[];
  news: ParsedAltStoreNews[];
}

export interface IpaInspectionResult {
  filename: string;
  fileSizeBytes: number;
  appName: string;
  bundleId: string;
  version: string;
  buildVersion: string;
  minOsVersion: string;
  executableName: string;
  hasCodeSignature: boolean;
  embeddedProvision: {
    name: string;
    teamName: string;
    teamIdentifier: string;
    appIdName: string;
    applicationIdentifier: string;
    profileType: string;
    provisionedDevicesCount: number;
    provisionsAllDevices: boolean;
    creationDate: string;
    expirationDate: string;
    isExpired: boolean;
  } | null;
}

export interface CertInspectionResult {
  certificate: {
    commonName: string;
    teamId: string;
    organization: string;
    issuer: string;
    notBefore: string;
    notAfter: string;
    isExpired: boolean;
    hasPrivateKey: boolean;
    sha1Fingerprint: string;
  };
  provision: IpaInspectionResult['embeddedProvision'];
  certMatchesProvision: boolean | null;
}

export interface PairingCompatibleApp {
  name: string;
  supported: boolean;
  note: string;
}

export interface PairingInspectionResult {
  filename: string;
  extractedFromZip: boolean;
  innerFilename: string;
  sourceFormat: 'xml-plist' | 'binary-plist';
  recordType: 'combined' | 'lockdown' | 'remotepairing';
  hasLockdown: boolean;
  hasRemotePairing: boolean;
  ed25519Verified: boolean;
  udid: string;
  hostId: string;
  remoteIdentifier: string;
  systemBuidPresent: boolean;
  wifiMac: string;
  escrowBagPresent: boolean;
  hostCertNotAfter: string;
  hostCertExpired: boolean | null;
  supportsDirectNoVpn: boolean;
  supportsLoopbackVpn: boolean;
  compatibleApps: PairingCompatibleApp[];
  normalizedXmlPlist: string;
  normalizedBase64: string;
}

export interface OtaPrefill {
  title: string;
  bundleId: string;
  bundleVersion: string;
  ipaUrl: string;
  iconUrl: string;
}

export type ActiveTab = 'browse' | 'sources' | 'ota' | 'my-apps' | 'settings';
