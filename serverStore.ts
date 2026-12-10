import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, '.data');
const STORE_PATH = path.join(DATA_DIR, 'hse-store.json');
const SECRET_PATH = path.join(DATA_DIR, 'session.key');
const SYLLABUS_SEED_PATH = path.resolve(__dirname, 'src/data/syllabusData.json');

export interface SyllabusVersionEntry {
  versionId: string;
  savedAt: string;
  savedBy: string;
  changeNote: string;
  snapshot: Record<string, unknown>;
}

export interface RegisteredCertificateRecord {
  certId: string;
  fingerprint: string;
  nomPrenoms: string;
  matricule: string;
  fonction?: string;
  sessionId?: string;
  formation: string;
  dateFormation: string;
  dateDelivrance: string;
  dateExpiration: string;
  reference: string;
  referenceDocumentaire: string;
  organisme: string;
  lieu: string;
  verificationUrl?: string;
  moyenne?: number;
  moyenneMax?: number;
  minAverageRequired?: number;
  resultatEvaluation?: string;
  eligible?: boolean;
  certStatus?: string;
  localCertPath?: string;
  sharepointCertUrl?: string;
  qrCardFileName?: string;
  qrCardFolder?: string;
  qrCardLocalPath?: string;
  qrCardSharepointUrl?: string;
  syncStatus?: 'synced' | 'partial' | 'pending' | 'error';
  correspondenceVerified?: boolean;
  revoked?: boolean;
  revokedAt?: string;
  revokedReason?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface CertificateDesignConfig {
  navyHex: string;
  lightBlueHex: string;
  yellowHex: string;
  backgroundHex: string;
  borderStyle: 'yas_l_bars' | 'full_frame' | 'double_gold' | 'minimal';
  borderThickness: number;
  fontFamily: 'helvetica' | 'times' | 'courier';
  titleFontSizePt: number;
  nameFontSizePt: number;
  moduleFontSizePt: number;
  logoWidthMm: number;
  logoOffsetXMm: number;
  logoOffsetYMm: number;
  nameOffsetYMm: number;
  moduleOffsetYMm: number;
  dateOffsetYMm: number;
  signatureOffsetYMm: number;
  signatureGapMm: number;
  showWatermarkGrid: boolean;
  showVerificationSeal: boolean;
  customSubtitle: string;
  footerLegalNote: string;
}

export const DEFAULT_CERTIFICATE_DESIGN: CertificateDesignConfig = {
  navyHex: '#00367C',
  lightBlueHex: '#5E99D1',
  yellowHex: '#FFD100',
  backgroundHex: '#FFFFFF',
  borderStyle: 'yas_l_bars',
  borderThickness: 1.55,
  fontFamily: 'helvetica',
  titleFontSizePt: 22,
  nameFontSizePt: 20,
  moduleFontSizePt: 18.5,
  logoWidthMm: 24.5,
  logoOffsetXMm: 0,
  logoOffsetYMm: 0,
  nameOffsetYMm: 0,
  moduleOffsetYMm: 0,
  dateOffsetYMm: 0,
  signatureOffsetYMm: 0,
  signatureGapMm: 0,
  showWatermarkGrid: false,
  showVerificationSeal: false,
  customSubtitle: 'pour sa participation réussie à la session de formation',
  footerLegalNote:
    '*Sous réserve du maintien des compétences et des recyclages prévus par Yas Madagascar',
};

export const DEFAULT_AUTHORIZED_MODULE_SYLLABI: Record<string, string[]> = {
  TH: ['Travail en hauteur et protection contre les chutes'],
  OPSH: ['Opération et sauvetage en hauteur'],
  OPLC: ['Opération et levage avec cordage'],
  MGG: ['Mécanisme et gestion des griefs et doléances'],
  EVAC: ['Évacuation incendie'],
  EVAL: ['Évaluation des risques'],
  EPI: ['Équipier de première intervention'],
  GPW: ['Gestes et postures au travail'],
  IGE: ["Inspection et gestion des équipements d'escalade"],
  EXSH: ['Opération et sauvetage en hauteur'],
  H0B0: ["Préparation à l'habilitation électrique H0B0"],
};

export const DEFAULT_SHAREPOINT_TARGET_URL =
  'https://axiangroup.sharepoint.com/sites/HSSES-TELMA/Shared%20Documents/Forms/AllItems.aspx?id=%2Fsites%2FHSSES%2DTELMA%2FShared%20Documents%2F05%2DResources%20and%20competencies%2F5%2E2%2DCompetencies%2F5%2E2%2E4%2DEnregistrement%2FCERTIFICAT&viewid=d9737b4e%2Dfe04%2D49de%2Db7f7%2D60396e69f16d';

export const DEFAULT_SHAREPOINT_QR_TARGET_URL =
  'https://axiangroup.sharepoint.com/sites/HSSES-TELMA/Shared%20Documents/Forms/AllItems.aspx?id=%2Fsites%2FHSSES%2DTELMA%2FShared%20Documents%2F05%2DResources%20and%20competencies%2F5%2E2%2DCompetencies%2F5%2E2%2E4%2DEnregistrement%2FCERTIFICAT%2FQR%20CODE';

export const DEFAULT_SHAREPOINT_EXCEL_TARGET_URL =
  'https://axiangroup.sharepoint.com/sites/HSSES-TELMA/Shared%20Documents/Forms/AllItems.aspx?id=%2Fsites%2FHSSES%2DTELMA%2FShared%20Documents%2F05%2DResources%20and%20competencies%2F5%2E2%2DCompetencies%2F5%2E2%2E4%2DEnregistrement%2FRAPPORTS%20EXCEL';

export interface ParsedSharePointTarget {
  sharepointUrl: string;
  host: string;
  sitePath: string;
  libraryName: string;
  folderPath: string;
}

export function parseSharePointTargetUrl(
  rawUrl: string,
  defaultFallbackUrl: string = DEFAULT_SHAREPOINT_TARGET_URL,
): ParsedSharePointTarget {
  const defaultFolder = defaultFallbackUrl.includes('RAPPORTS%20EXCEL')
    ? '05-Resources and competencies/5.2-Competencies/5.2.4-Enregistrement/RAPPORTS EXCEL'
    : defaultFallbackUrl.includes('QR%20CODE')
      ? '05-Resources and competencies/5.2-Competencies/5.2.4-Enregistrement/CERTIFICAT/QR CODE'
      : '05-Resources and competencies/5.2-Competencies/5.2.4-Enregistrement/CERTIFICAT';

  const fallback: ParsedSharePointTarget = {
    sharepointUrl: defaultFallbackUrl,
    host: 'axiangroup.sharepoint.com',
    sitePath: '/sites/HSSES-TELMA',
    libraryName: 'Shared Documents',
    folderPath: defaultFolder,
  };

  try {
    const u = new URL(rawUrl.trim());
    if (!u.hostname.endsWith('.sharepoint.com') && !u.hostname.endsWith('.sharepoint-df.com')) {
      return fallback;
    }
    const idParam = u.searchParams.get('id');
    const rawPath = idParam ? decodeURIComponent(idParam) : decodeURIComponent(u.pathname);
    // Expected e.g. /sites/HSSES-TELMA/Shared Documents/05-Resources...
    const siteMatch = /^(\/(?:sites|teams)\/[^/]+)\/([^/]+)(?:\/(.*))?$/i.exec(rawPath);
    if (siteMatch) {
      return {
        sharepointUrl: rawUrl.trim(),
        host: u.hostname,
        sitePath: siteMatch[1],
        libraryName: siteMatch[2],
        folderPath: (siteMatch[3] || '').replace(/^\/+|\/+$/g, ''),
      };
    }
    return {
      ...fallback,
      sharepointUrl: rawUrl.trim(),
      host: u.hostname,
    };
  } catch {
    return fallback;
  }
}

export interface SharePointSyncRecord {
  certId: string;
  nomPrenoms: string;
  matricule: string;
  sessionId: string;
  formation: string;
  fileName: string;
  sharepointPath: string;
  webUrl?: string;
  syncedAt: string;
  syncedAtDisplay: string;
  method: 'microsoft_graph' | 'power_automate';
  status: 'synced' | 'error';
  error?: string;
}

export interface SharePointOAuthTokens {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number; // epoch ms
  accountEmail?: string;
  accountName?: string;
  connectedAt?: string;
}

export interface SharePointStoreState {
  target: ParsedSharePointTarget;
  autoSyncEnabled: boolean;
  groupBySessionFolder: boolean;
  oauthTokens?: SharePointOAuthTokens | null;
  syncRecords: Record<string, SharePointSyncRecord>;
}

export const DEFAULT_LOCAL_FOLDER_PATH =
  'D:\\Utilisateurs\\rico\\OneDrive - Axian Group\\HSSES TELMA - CERTIFICAT';

export const DEFAULT_LOCAL_QR_CODE_FOLDER_PATH =
  'D:\\Utilisateurs\\rico\\OneDrive - Axian Group\\HSSES TELMA - QR CODE';

export const DEFAULT_LOCAL_EXCEL_FOLDER_PATH =
  'D:\\Utilisateurs\\rico\\OneDrive - Axian Group\\HSSES TELMA - RAPPORTS EXCEL';

export interface LocalFolderSyncRecord {
  certId: string;
  nomPrenoms: string;
  matricule: string;
  sessionId: string;
  formation: string;
  fileName: string;
  localRelativePath: string;
  savedAt: string;
  savedAtDisplay: string;
  method: 'fs_access_api' | 'local_windows_bridge';
  status: 'synced' | 'error';
  error?: string;
}

export interface LocalFolderStoreState {
  targetPath: string;
  autoSyncEnabled: boolean;
  groupBySessionFolder: boolean;
  syncRecords: Record<string, LocalFolderSyncRecord>;
}

export interface ExcelReportRecord {
  id: string;
  fileName: string;
  formation: string;
  year: number;
  moisLabel: string;
  participantCount: number;
  presentCount: number;
  eligibleCount: number;
  localPath: string;
  sharepointUrl?: string;
  sharepointPath?: string;
  generatedAt: string;
  generatedAtDisplay: string;
  updatedAt?: string;
  syncStatus: 'synced' | 'partial' | 'pending' | 'error';
  notes?: string;
}

export interface StorageConfigState {
  localCertificatesPath: string;
  sharepointCertificatesTarget: ParsedSharePointTarget;
  localExcelReportsPath: string;
  sharepointExcelReportsTarget: ParsedSharePointTarget;
  localQrCodesPath: string;
  sharepointQrCodesTarget: ParsedSharePointTarget;
  minAverageThresholdPct: number;
  autoSaveExcelEnabled: boolean;
  organizeByFormationYear: boolean;
  updatedAt?: string;
}

export interface PersistentAuditEvent {
  id: string;
  timestamp: string;
  timestampDisplay: string;
  user: string;
  scope: 'history' | 'syllabus' | 'certificate' | 'planning';
  action: string;
  details: string;
}

export interface HsePersistentStore {
  syllabi: Record<string, unknown>[];
  syllabusVersions: Record<string, SyllabusVersionEntry[]>;
  authorizedModuleSyllabi: Record<string, string[]>;
  certificateDesign: CertificateDesignConfig;
  certificates: Record<string, RegisteredCertificateRecord>;
  sharepoint: SharePointStoreState;
  localFolder: LocalFolderStoreState;
  qrCodeLocalFolder: LocalFolderStoreState;
  localExcelFolder: LocalFolderStoreState;
  excelReports: Record<string, ExcelReportRecord>;
  storageConfig: StorageConfigState;
  regionalPlanning: {
    collaborators: Record<string, unknown>[];
    sessions: Record<string, unknown>[];
    travelOverrides: Record<string, { hours?: number; distanceKm?: number; costAr?: number }>;
  };
  historyMetadata: Record<
    string,
    { responsableIntegration: string; insertedAtIso: string; insertedAtDisplay: string }
  >;
  auditEvents: PersistentAuditEvent[];
  sharepointLinksSeededAt?: string;
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function getOrCreateSessionSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16) {
    return process.env.SESSION_SECRET.trim();
  }
  ensureDataDir();
  if (fs.existsSync(SECRET_PATH)) {
    const existing = fs.readFileSync(SECRET_PATH, 'utf8').trim();
    if (existing.length >= 32) return existing;
  }
  const generated = crypto.randomBytes(48).toString('hex');
  fs.writeFileSync(SECRET_PATH, generated, { encoding: 'utf8', mode: 0o600 });
  return generated;
}

function loadSeedSyllabi(): Record<string, unknown>[] {
  try {
    if (fs.existsSync(SYLLABUS_SEED_PATH)) {
      const raw = fs.readFileSync(SYLLABUS_SEED_PATH, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (err) {
    console.warn('Impossible de charger syllabusData.json:', err);
  }
  return [];
}

function createInitialStorageConfig(): StorageConfigState {
  return {
    localCertificatesPath: DEFAULT_LOCAL_FOLDER_PATH,
    sharepointCertificatesTarget: parseSharePointTargetUrl(
      DEFAULT_SHAREPOINT_TARGET_URL,
      DEFAULT_SHAREPOINT_TARGET_URL,
    ),
    localExcelReportsPath: DEFAULT_LOCAL_EXCEL_FOLDER_PATH,
    sharepointExcelReportsTarget: parseSharePointTargetUrl(
      DEFAULT_SHAREPOINT_EXCEL_TARGET_URL,
      DEFAULT_SHAREPOINT_EXCEL_TARGET_URL,
    ),
    localQrCodesPath: DEFAULT_LOCAL_QR_CODE_FOLDER_PATH,
    sharepointQrCodesTarget: parseSharePointTargetUrl(
      DEFAULT_SHAREPOINT_QR_TARGET_URL,
      DEFAULT_SHAREPOINT_QR_TARGET_URL,
    ),
    minAverageThresholdPct: 75,
    autoSaveExcelEnabled: true,
    organizeByFormationYear: true,
  };
}

function createInitialStore(): HsePersistentStore {
  return {
    syllabi: loadSeedSyllabi(),
    syllabusVersions: {},
    authorizedModuleSyllabi: { ...DEFAULT_AUTHORIZED_MODULE_SYLLABI },
    certificateDesign: { ...DEFAULT_CERTIFICATE_DESIGN },
    certificates: {},
    sharepoint: {
      target: parseSharePointTargetUrl(DEFAULT_SHAREPOINT_TARGET_URL),
      autoSyncEnabled: true,
      groupBySessionFolder: true,
      oauthTokens: null,
      syncRecords: {},
    },
    localFolder: {
      targetPath: DEFAULT_LOCAL_FOLDER_PATH,
      autoSyncEnabled: true,
      groupBySessionFolder: true,
      syncRecords: {},
    },
    qrCodeLocalFolder: {
      targetPath: DEFAULT_LOCAL_QR_CODE_FOLDER_PATH,
      autoSyncEnabled: true,
      groupBySessionFolder: false,
      syncRecords: {},
    },
    localExcelFolder: {
      targetPath: DEFAULT_LOCAL_EXCEL_FOLDER_PATH,
      autoSyncEnabled: true,
      groupBySessionFolder: true,
      syncRecords: {},
    },
    excelReports: {},
    storageConfig: createInitialStorageConfig(),
    regionalPlanning: {
      collaborators: [],
      sessions: [],
      travelOverrides: {},
    },
    historyMetadata: {},
    auditEvents: [],
  };
}

let cachedStore: HsePersistentStore | null = null;

function migrateLocalFolder(
  parsedFolder: Partial<LocalFolderStoreState> | undefined,
  defaultPath: string,
  defaultGroupBySession: boolean,
): LocalFolderStoreState {
  if (!parsedFolder || typeof parsedFolder !== 'object') {
    return {
      targetPath: defaultPath,
      autoSyncEnabled: true,
      groupBySessionFolder: defaultGroupBySession,
      syncRecords: {},
    };
  }
  return {
    targetPath:
      typeof parsedFolder.targetPath === 'string' && parsedFolder.targetPath.trim()
        ? parsedFolder.targetPath.trim()
        : defaultPath,
    autoSyncEnabled:
      typeof parsedFolder.autoSyncEnabled === 'boolean' ? parsedFolder.autoSyncEnabled : true,
    groupBySessionFolder:
      typeof parsedFolder.groupBySessionFolder === 'boolean'
        ? parsedFolder.groupBySessionFolder
        : defaultGroupBySession,
    syncRecords:
      parsedFolder.syncRecords && typeof parsedFolder.syncRecords === 'object'
        ? parsedFolder.syncRecords
        : {},
  };
}

export function readStore(): HsePersistentStore {
  if (cachedStore) return cachedStore;
  ensureDataDir();
  if (fs.existsSync(STORE_PATH)) {
    try {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<HsePersistentStore>;
      const base = createInitialStore();
      const localFolder = migrateLocalFolder(
        parsed.localFolder,
        DEFAULT_LOCAL_FOLDER_PATH,
        true,
      );
      const qrCodeLocalFolder = migrateLocalFolder(
        parsed.qrCodeLocalFolder,
        DEFAULT_LOCAL_QR_CODE_FOLDER_PATH,
        false,
      );
      const localExcelFolder = migrateLocalFolder(
        parsed.localExcelFolder,
        DEFAULT_LOCAL_EXCEL_FOLDER_PATH,
        true,
      );
      const sharepoint: SharePointStoreState =
        parsed.sharepoint && typeof parsed.sharepoint === 'object'
          ? {
              target: parsed.sharepoint.target?.host
                ? parsed.sharepoint.target
                : base.sharepoint.target,
              autoSyncEnabled:
                typeof parsed.sharepoint.autoSyncEnabled === 'boolean'
                  ? parsed.sharepoint.autoSyncEnabled
                  : true,
              groupBySessionFolder:
                typeof parsed.sharepoint.groupBySessionFolder === 'boolean'
                  ? parsed.sharepoint.groupBySessionFolder
                  : true,
              oauthTokens: parsed.sharepoint.oauthTokens || null,
              syncRecords:
                parsed.sharepoint.syncRecords &&
                typeof parsed.sharepoint.syncRecords === 'object'
                  ? parsed.sharepoint.syncRecords
                  : {},
            }
          : base.sharepoint;

      const defaultCfg = createInitialStorageConfig();
      const parsedCfg = parsed.storageConfig;
      const storageConfig: StorageConfigState = {
        localCertificatesPath:
          parsedCfg?.localCertificatesPath?.trim() || localFolder.targetPath || DEFAULT_LOCAL_FOLDER_PATH,
        sharepointCertificatesTarget:
          parsedCfg?.sharepointCertificatesTarget?.host
            ? parsedCfg.sharepointCertificatesTarget
            : sharepoint.target,
        localExcelReportsPath:
          parsedCfg?.localExcelReportsPath?.trim() ||
          localExcelFolder.targetPath ||
          DEFAULT_LOCAL_EXCEL_FOLDER_PATH,
        sharepointExcelReportsTarget:
          parsedCfg?.sharepointExcelReportsTarget?.host
            ? parsedCfg.sharepointExcelReportsTarget
            : defaultCfg.sharepointExcelReportsTarget,
        localQrCodesPath:
          parsedCfg?.localQrCodesPath?.trim() ||
          qrCodeLocalFolder.targetPath ||
          DEFAULT_LOCAL_QR_CODE_FOLDER_PATH,
        sharepointQrCodesTarget:
          parsedCfg?.sharepointQrCodesTarget?.host
            ? parsedCfg.sharepointQrCodesTarget
            : defaultCfg.sharepointQrCodesTarget,
        minAverageThresholdPct:
          typeof parsedCfg?.minAverageThresholdPct === 'number' &&
          parsedCfg.minAverageThresholdPct >= 0 &&
          parsedCfg.minAverageThresholdPct <= 100
            ? parsedCfg.minAverageThresholdPct
            : 75,
        autoSaveExcelEnabled:
          typeof parsedCfg?.autoSaveExcelEnabled === 'boolean'
            ? parsedCfg.autoSaveExcelEnabled
            : true,
        organizeByFormationYear:
          typeof parsedCfg?.organizeByFormationYear === 'boolean'
            ? parsedCfg.organizeByFormationYear
            : true,
        updatedAt: parsedCfg?.updatedAt,
      };

      cachedStore = {
        syllabi: Array.isArray(parsed.syllabi) && parsed.syllabi.length > 0 ? parsed.syllabi : base.syllabi,
        syllabusVersions:
          parsed.syllabusVersions && typeof parsed.syllabusVersions === 'object'
            ? parsed.syllabusVersions
            : {},
        authorizedModuleSyllabi:
          parsed.authorizedModuleSyllabi && typeof parsed.authorizedModuleSyllabi === 'object'
            ? { ...DEFAULT_AUTHORIZED_MODULE_SYLLABI, ...parsed.authorizedModuleSyllabi }
            : { ...DEFAULT_AUTHORIZED_MODULE_SYLLABI },
        certificateDesign: {
          ...DEFAULT_CERTIFICATE_DESIGN,
          ...(parsed.certificateDesign || {}),
        },
        certificates:
          parsed.certificates && typeof parsed.certificates === 'object' ? parsed.certificates : {},
        sharepoint,
        localFolder,
        qrCodeLocalFolder,
        localExcelFolder,
        excelReports:
          parsed.excelReports && typeof parsed.excelReports === 'object' ? parsed.excelReports : {},
        storageConfig,
        regionalPlanning: {
          collaborators: Array.isArray(parsed.regionalPlanning?.collaborators)
            ? parsed.regionalPlanning!.collaborators
            : [],
          sessions: Array.isArray(parsed.regionalPlanning?.sessions)
            ? parsed.regionalPlanning!.sessions
            : [],
          travelOverrides:
            parsed.regionalPlanning?.travelOverrides &&
            typeof parsed.regionalPlanning.travelOverrides === 'object'
              ? parsed.regionalPlanning.travelOverrides
              : {},
        },
        historyMetadata:
          parsed.historyMetadata && typeof parsed.historyMetadata === 'object'
            ? parsed.historyMetadata
            : {},
        auditEvents: Array.isArray(parsed.auditEvents) ? parsed.auditEvents : [],
        sharepointLinksSeededAt: parsed.sharepointLinksSeededAt,
      };
      return cachedStore;
    } catch (err) {
      console.warn('Store corrompu, réinitialisation non destructive:', err);
    }
  }
  cachedStore = createInitialStore();
  writeStore(cachedStore);
  return cachedStore;
}

export function writeStore(store: HsePersistentStore): void {
  ensureDataDir();
  cachedStore = store;
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
}

export function formatFrenchDateTime(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const dd = pad(date.getDate());
  const mm = pad(date.getMonth() + 1);
  const yyyy = date.getFullYear();
  const hh = pad(date.getHours());
  const min = pad(date.getMinutes());
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

export function appendAuditEvent(
  store: HsePersistentStore,
  event: Omit<PersistentAuditEvent, 'id' | 'timestamp' | 'timestampDisplay'>,
): PersistentAuditEvent {
  const now = new Date();
  const created: PersistentAuditEvent = {
    ...event,
    id: `aud-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    timestamp: now.toISOString(),
    timestampDisplay: formatFrenchDateTime(now),
  };
  store.auditEvents = [created, ...store.auditEvents].slice(0, 500);
  return created;
}
