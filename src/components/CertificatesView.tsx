import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FileText,
  FolderArchive,
  Globe,
  Link2,
  Lock,
  Palette,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Save,
  Settings,
  Settings2,
  ShieldCheck,
  Sliders,
  Upload,
  Users,
  X,
} from 'lucide-react';
import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import { ModuleRecord, ParticipantEntry } from '../data/hse2026Data';
import {
  getAllSyllabusCourses,
  subscribeSyllabiChange,
} from '../utils/syllabusHelper';
import {
  CERTIFICATE_COLORS,
  CertificateDesignConfig,
  CertificateParticipant,
  CertificateQrMode,
  DEFAULT_CERTIFICATE_DESIGN,
  MODULE_CODE_TO_SYLLABUS,
  buildCertificateDateInfo,
  buildLocalFallbackCertId,
  generateCertificatePdf,
  generateCertificateQrDataUrl,
  resolveCertificateSyllabusData,
  resolveModuleCodeFromLabel,
  sanitizeFileNameSegment,
  splitParticipantDisplayName,
  validateManualVerificationUrl,
} from '../utils/certificatePdfExporter';
import { buildCombinedParticipants } from '../data/participantsDirectory';
import { expandFonctionAbbreviation } from '../utils/fonctionFormatter';
import { apiFetch } from '../utils/apiClient';
import { VerifyPageClient } from './VerifyPageClient';
import { SyllabusItem } from '../types/report';
import {
  SharePointStatusResponse,
  SharePointSyncRecord,
} from './SharePointSyncPanel';
import {
  LocalFolderStatusResponse,
  LocalFolderSyncPanel,
  LocalFolderSyncRecord,
} from './LocalFolderSyncPanel';
import {
  FileSystemDirectoryHandleWithPerms,
  QR_CARD_HANDLE_KEY,
  checkWindowsLocalBridge,
  loadDirectoryHandleFromDb,
  verifyDirectoryHandlePermission,
  writePdfToBrowserDirectoryHandle,
  writePdfViaWindowsLocalBridge,
} from '../utils/localFolderStorage';
import {
  buildVerificationCardPdf,
  buildVerificationCardPdfFilename,
  loadYasLogoDataUriBrowser,
} from '../utils/verificationCardPdf';
import {
  CertificateRegistryPanel,
  ManualCertificateModal,
  QrZoomModal,
  ServerRegisteredCertificate,
  triggerPngDownload,
} from './CertificateRegistryPanel';
import {
  ExcelReportTrackingRecord,
  StorageConfigResponse,
} from '../utils/excelAutoArchive';
import {
  evaluateParticipantCertificateEligibility,
  resolveCertificateArchiveLocation,
} from '../utils/sharepointLinksImporter';
import { CertificatesAndReportsTrackingPanel } from './CertificatesAndReportsTrackingPanel';
import { StorageConfigSettingsPanel } from './StorageConfigSettingsPanel';

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

interface CertificatesViewProps {
  year: number;
  modules: ModuleRecord[];
  entries: ParticipantEntry[];
}

interface RegisteredServerCert {
  certId: string;
  fingerprint: string;
}

const DEFAULT_AUTH_MAP: Record<string, string[]> = {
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

function normalizeExcelDateCell(val: unknown): string {
  if (val === undefined || val === null || val === '') return '';
  if (typeof val === 'number' && val > 20000 && val < 90000) {
    const utcDays = Math.floor(val - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    if (!Number.isNaN(d.getTime())) {
      const dd = String(d.getUTCDate()).padStart(2, '0');
      const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
      const yy = d.getUTCFullYear();
      return `${dd}/${mm}/${yy}`;
    }
  }
  return String(val).trim();
}

function getPreviewFontCss(fontFamily: CertificateDesignConfig['fontFamily']): string {
  if (fontFamily === 'times') return 'Georgia, "Times New Roman", serif';
  if (fontFamily === 'courier') return '"Courier New", Courier, monospace';
  return 'Helvetica, Arial, sans-serif';
}

export const CertificatesView: React.FC<CertificatesViewProps> = ({
  year,
  modules,
  entries,
}) => {
  const initialModule = modules.find((m) => m.code === 'TH') ?? modules[0];
  const initialAuthorizedList =
    DEFAULT_AUTH_MAP[initialModule?.code ?? 'TH'] || [
      MODULE_CODE_TO_SYLLABUS[initialModule?.code ?? 'TH'] ||
        'Travail en hauteur et protection contre les chutes',
    ];
  const initialSyllabus = resolveCertificateSyllabusData(
    initialModule?.code ?? 'TH',
    initialModule?.module ?? 'Travail en hauteur',
    initialAuthorizedList[0],
  );

  const [syllabusCatalog, setSyllabusCatalog] = useState<SyllabusItem[]>(() =>
    getAllSyllabusCourses(),
  );
  const [authorizedModuleSyllabi, setAuthorizedModuleSyllabi] = useState<
    Record<string, string[]>
  >(() => ({ ...DEFAULT_AUTH_MAP }));
  const [selectedModuleCode, setSelectedModuleCode] = useState<string>(initialModule?.code ?? 'TH');
  const [selectedAuthorizedSyllabus, setSelectedAuthorizedSyllabus] = useState<string>(
    initialAuthorizedList[0] || '',
  );
  const [selectedCourseTitle, setSelectedCourseTitle] = useState<string>(
    initialSyllabus.displayTitle,
  );
  const [dureeText, setDureeText] = useState<string>(initialSyllabus.dureeText);
  const [dateDebut, setDateDebut] = useState<string>('15/10/2026');
  const [dateFin, setDateFin] = useState<string>('16/10/2026');
  const [lieuText, setLieuText] = useState<string>('Yas Madagascar');
  const [numeroPrefix, setNumeroPrefix] = useState<string>('');

  // Design customization state (§4)
  const [design, setDesign] = useState<CertificateDesignConfig>({
    ...DEFAULT_CERTIFICATE_DESIGN,
  });
  const [showDesignPanel, setShowDesignPanel] = useState<boolean>(false);
  const [showAuthRulesModal, setShowAuthRulesModal] = useState<boolean>(false);
  const [isSavingConfig, setIsSavingConfig] = useState<boolean>(false);
  const [configNotice, setConfigNotice] = useState<string | null>(null);

  const [importedParticipants, setImportedParticipants] = useState<CertificateParticipant[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string>('ALL');
  const [onlyPresent, setOnlyPresent] = useState<boolean>(true);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [previewKey, setPreviewKey] = useState<string>('');
  const [previewPage, setPreviewPage] = useState<'both' | 1 | 2>('both');
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [zipProgress, setZipProgress] = useState<{ current: number; total: number } | null>(null);
  const [qrVerifyModalCertId, setQrVerifyModalCertId] = useState<string | null>(null);
  const [qrMode] = useState<CertificateQrMode>('url');

  // Certificate Registry & Manual Verification URL state (§1, §2, §6)
  const [activeSubTab, setActiveSubTab] = useState<'generator' | 'tracking' | 'registry' | 'settings'>('generator');
  const [registryList, setRegistryList] = useState<ServerRegisteredCertificate[]>([]);
  const [registryById, setRegistryById] = useState<Record<string, ServerRegisteredCertificate>>({});
  const [storageConfig, setStorageConfig] = useState<StorageConfigResponse | null>(null);
  const [excelReportsList, setExcelReportsList] = useState<ExcelReportTrackingRecord[]>([]);
  const [manualUrlInput, setManualUrlInput] = useState<string>('');
  const lastLoadedCertIdRef = useRef<string>('');
  const [isSavingUrl, setIsSavingUrl] = useState<boolean>(false);
  const [isCheckingUrl, setIsCheckingUrl] = useState<boolean>(false);
  const [urlCopied, setUrlCopied] = useState<boolean>(false);
  const [urlActionFeedback, setUrlActionFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);
  const [batchUrlError, setBatchUrlError] = useState<string | null>(null);
  const [showQrZoomModal, setShowQrZoomModal] = useState<boolean>(false);
  const [showNewCertModal, setShowNewCertModal] = useState<boolean>(false);

  const [registeredPreviewCert, setRegisteredPreviewCert] =
    useState<ServerRegisteredCertificate | null>(null);

  const [sharepointStatus, setSharepointStatus] = useState<SharePointStatusResponse | null>(null);

  const [localFolderStatus, setLocalFolderStatus] = useState<LocalFolderStatusResponse | null>(null);
  const [localDirHandle, setLocalDirHandle] = useState<FileSystemDirectoryHandleWithPerms | null>(null);
  const [localDirGranted, setLocalDirGranted] = useState<boolean>(false);
  const [localBridgeActive, setLocalBridgeActive] = useState<boolean>(false);
  const [localBridgePath, setLocalBridgePath] = useState<string | undefined>(undefined);
  const [qrBridgePath, setQrBridgePath] = useState<string | undefined>(undefined);
  const [isSyncingLocal, setIsSyncingLocal] = useState<boolean>(false);
  const [localSyncProgress, setLocalSyncProgress] = useState<{
    current: number;
    total: number;
  } | null>(null);
  const [localSyncNotice, setLocalSyncNotice] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);

  const [qrLocalFolderStatus, setQrLocalFolderStatus] = useState<LocalFolderStatusResponse | null>(null);
  const [qrLocalDirHandle, setQrLocalDirHandle] = useState<FileSystemDirectoryHandleWithPerms | null>(null);
  const [qrLocalDirGranted, setQrLocalDirGranted] = useState<boolean>(false);
  const [isSyncingQrLocal, setIsSyncingQrLocal] = useState<boolean>(false);
  const [qrLocalSyncProgress, setQrLocalSyncProgress] = useState<{
    current: number;
    total: number;
  } | null>(null);
  const [qrLocalSyncNotice, setQrLocalSyncNotice] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);

  const refreshSharePointStatus = useCallback(async () => {
    try {
      const res = await apiFetch<SharePointStatusResponse>('/api/sharepoint/status');
      setSharepointStatus(res);
    } catch (err) {
      console.warn('Statut SharePoint indisponible:', err);
    }
  }, []);

  const refreshLocalFolderStatus = useCallback(async () => {
    try {
      const res = await apiFetch<LocalFolderStatusResponse>('/api/local-folder/status');
      setLocalFolderStatus(res);
    } catch (err) {
      console.warn('Statut dossier local indisponible:', err);
    }
  }, []);

  const refreshQrLocalFolderStatus = useCallback(async () => {
    try {
      const res = await apiFetch<LocalFolderStatusResponse>('/api/local-qr-folder/status');
      setQrLocalFolderStatus(res);
    } catch (err) {
      console.warn('Statut dossier local QR Code indisponible:', err);
    }
  }, []);

  const refreshLocalBridge = useCallback(async (): Promise<boolean> => {
    const res = await checkWindowsLocalBridge();
    setLocalBridgeActive(res.active);
    setLocalBridgePath(res.targetPath);
    setQrBridgePath(res.qrCodeTargetPath);
    return res.active;
  }, []);

  const refreshRegistry = useCallback(async () => {
    try {
      const res = await apiFetch<{
        certificates: ServerRegisteredCertificate[];
        certificatesById: Record<string, ServerRegisteredCertificate>;
      }>('/api/certificates/registry');
      if (Array.isArray(res.certificates)) setRegistryList(res.certificates);
      if (res.certificatesById) setRegistryById(res.certificatesById);
    } catch (err) {
      console.warn('Registre certificats indisponible:', err);
    }
  }, []);

  const refreshStorageConfig = useCallback(async () => {
    try {
      const res = await apiFetch<{ config: StorageConfigResponse }>('/api/storage-config');
      if (res.config) setStorageConfig(res.config);
    } catch (err) {
      console.warn('Config dossiers indisponible:', err);
    }
  }, []);

  const refreshExcelReports = useCallback(async () => {
    try {
      const res = await apiFetch<{ reports: ExcelReportTrackingRecord[] }>('/api/excel-reports');
      if (Array.isArray(res.reports)) setExcelReportsList(res.reports);
    } catch (err) {
      console.warn('Suivi Excel indisponible:', err);
    }
  }, []);

  useEffect(() => {
    return subscribeSyllabiChange((next) => setSyllabusCatalog(next));
  }, []);

  useEffect(() => {
    let active = true;
    apiFetch<{
      authorizedModuleSyllabi: Record<string, string[]>;
      certificateDesign: CertificateDesignConfig;
    }>('/api/certificates/config')
      .then((res) => {
        if (!active) return;
        if (res.authorizedModuleSyllabi) {
          setAuthorizedModuleSyllabi(res.authorizedModuleSyllabi);
          const list = res.authorizedModuleSyllabi[selectedModuleCode] || [];
          if (list.length > 0) {
            setSelectedAuthorizedSyllabus(list[0]);
          }
        }
        if (res.certificateDesign) {
          setDesign({ ...DEFAULT_CERTIFICATE_DESIGN, ...res.certificateDesign });
        }
      })
      .catch((err) => {
        console.warn('Config certificats serveur:', err);
      });
    void refreshSharePointStatus();
    void refreshLocalFolderStatus();
    void refreshQrLocalFolderStatus();
    void refreshLocalBridge();
    void loadDirectoryHandleFromDb().then(async (handle) => {
      if (!active || !handle) return;
      const granted = await verifyDirectoryHandlePermission(handle, false);
      if (!active) return;
      setLocalDirHandle(handle);
      setLocalDirGranted(granted);
    });
    void loadDirectoryHandleFromDb(QR_CARD_HANDLE_KEY).then(async (handle) => {
      if (!active || !handle) return;
      const granted = await verifyDirectoryHandlePermission(handle, false);
      if (!active) return;
      setQrLocalDirHandle(handle);
      setQrLocalDirGranted(granted);
    });
    void refreshRegistry();
    void refreshStorageConfig();
    void refreshExcelReports();

    const onWindowFocus = () => {
      void refreshLocalBridge();
    };
    window.addEventListener('focus', onWindowFocus);
    return () => {
      active = false;
      window.removeEventListener('focus', onWindowFocus);
    };
  }, [
    refreshSharePointStatus,
    refreshLocalFolderStatus,
    refreshQrLocalFolderStatus,
    refreshLocalBridge,
    refreshRegistry,
    refreshStorageConfig,
    refreshExcelReports,
  ]);

  const minAverageThresholdPct = storageConfig?.minAverageThresholdPct ?? 75;
  const organizeByFormationYear = storageConfig?.organizeByFormationYear !== false;

  const getParticipantEligibility = useCallback(
    (p: CertificateParticipant) =>
      evaluateParticipantCertificateEligibility(p, minAverageThresholdPct),
    [minAverageThresholdPct],
  );

  const authorizedSyllabiForSelectedModule = useMemo(() => {
    const allowed = authorizedModuleSyllabi[selectedModuleCode];
    if (Array.isArray(allowed) && allowed.length > 0) return allowed;
    const defaultMapped = MODULE_CODE_TO_SYLLABUS[selectedModuleCode];
    return defaultMapped ? [defaultMapped] : [];
  }, [authorizedModuleSyllabi, selectedModuleCode]);

  const appDirectoryParticipants = useMemo<CertificateParticipant[]>(() => {
    const combined = buildCombinedParticipants(year, entries);
    return combined.map((p) => ({
      matricule: p.matricule,
      nomPrenoms: p.nomPrenoms,
      fonction: expandFonctionAbbreviation(p.fonction),
      dateFormation: p.dateDebut,
      dateFin: p.dateFin,
      lieuFormation: p.lieu,
      sessionId: p.idSession,
      moduleLabel: p.module,
      statutGlobal: p.statutGlobal,
      moyenne: p.moyenne,
      noteMax: p.noteMax,
      seuilMinimum: p.seuilMinimum,
      resultatEvaluation: p.resultatEvaluation,
      eligibleCertificat: p.eligibleCertificat,
    }));
  }, [year, entries]);

  const rawSourceParticipants = useMemo(
    () => (importedParticipants.length > 0 ? importedParticipants : appDirectoryParticipants),
    [importedParticipants, appDirectoryParticipants],
  );

  const presentFilteredParticipants = useMemo(() => {
    if (!onlyPresent) return rawSourceParticipants;
    return rawSourceParticipants.filter((p) => {
      const s = (p.statutGlobal || '').trim().toLowerCase();
      return s !== 'absent' && s !== 'absente';
    });
  }, [rawSourceParticipants, onlyPresent]);

  interface SessionSummary {
    sessionId: string;
    moduleLabel: string;
    moduleCode: string;
    dateDebut: string;
    dateFin: string;
    lieu: string;
    count: number;
  }

  const availableSessions = useMemo<SessionSummary[]>(() => {
    const map = new Map<string, SessionSummary>();
    presentFilteredParticipants.forEach((p) => {
      const sId = (p.sessionId || 'SESSION-UNIQUE').trim();
      const existing = map.get(sId);
      if (existing) {
        existing.count += 1;
        return;
      }
      const modLabel = p.moduleLabel || selectedCourseTitle;
      const modCode = resolveModuleCodeFromLabel(modLabel) || selectedModuleCode;
      map.set(sId, {
        sessionId: sId,
        moduleLabel: modLabel,
        moduleCode: modCode,
        dateDebut: p.dateFormation || dateDebut,
        dateFin: p.dateFin || p.dateFormation || dateFin,
        lieu: p.lieuFormation || lieuText,
        count: 1,
      });
    });
    return Array.from(map.values());
  }, [
    presentFilteredParticipants,
    selectedCourseTitle,
    selectedModuleCode,
    dateDebut,
    dateFin,
    lieuText,
  ]);

  const activeParticipantsList = useMemo(() => {
    if (selectedSessionId === 'ALL') return presentFilteredParticipants;
    return presentFilteredParticipants.filter(
      (p) => (p.sessionId || 'SESSION-UNIQUE').trim() === selectedSessionId,
    );
  }, [presentFilteredParticipants, selectedSessionId]);

  const syllabusData = useMemo(
    () =>
      resolveCertificateSyllabusData(
        selectedModuleCode,
        selectedCourseTitle,
        selectedAuthorizedSyllabus,
      ),
    [selectedModuleCode, selectedCourseTitle, selectedAuthorizedSyllabus],
  );

  const getParticipantKey = (p: CertificateParticipant, idx: number): string =>
    `${p.sessionId || 'S'}-${p.matricule || 'M'}-${idx}-${p.nomPrenoms}`;

  const handleModuleChange = (value: string) => {
    setSelectedModuleCode(value);
    const foundMod = modules.find((m) => m.code === value);
    const allowedList = authorizedModuleSyllabi[value] || [];
    const nextAuthSyllabus = allowedList[0] || MODULE_CODE_TO_SYLLABUS[value] || '';
    setSelectedAuthorizedSyllabus(nextAuthSyllabus);

    const resolved = resolveCertificateSyllabusData(
      foundMod ? foundMod.code : value,
      foundMod ? foundMod.module : value,
      nextAuthSyllabus,
    );
    setSelectedCourseTitle(resolved.displayTitle);
    setDureeText(resolved.dureeText);
    setImportNotice(null);
  };

  const handleAuthorizedSyllabusChange = (syllabusTitle: string) => {
    setSelectedAuthorizedSyllabus(syllabusTitle);
    const resolved = resolveCertificateSyllabusData(
      selectedModuleCode,
      selectedCourseTitle,
      syllabusTitle,
    );
    setDureeText(resolved.dureeText);
  };

  const handleSessionChange = (nextSessionId: string) => {
    setSelectedSessionId(nextSessionId);
    if (nextSessionId === 'ALL') {
      setSelectedKeys(new Set());
      setPreviewKey('');
      return;
    }

    const sessionMeta = availableSessions.find((s) => s.sessionId === nextSessionId);
    if (sessionMeta) {
      const resolvedModCode =
        resolveModuleCodeFromLabel(sessionMeta.moduleLabel) || sessionMeta.moduleCode;
      const allowedList = authorizedModuleSyllabi[resolvedModCode] || [];
      const authSyl = allowedList[0] || MODULE_CODE_TO_SYLLABUS[resolvedModCode] || '';
      const resolvedSyllabus = resolveCertificateSyllabusData(
        resolvedModCode,
        sessionMeta.moduleLabel,
        authSyl,
      );
      setSelectedModuleCode(resolvedModCode);
      setSelectedAuthorizedSyllabus(authSyl);
      setSelectedCourseTitle(resolvedSyllabus.displayTitle);
      setDureeText(resolvedSyllabus.dureeText);
      if (sessionMeta.dateDebut && sessionMeta.dateDebut !== '—') {
        setDateDebut(sessionMeta.dateDebut);
      }
      if (sessionMeta.dateFin && sessionMeta.dateFin !== '—') {
        setDateFin(sessionMeta.dateFin);
      }
      if (sessionMeta.lieu && sessionMeta.lieu !== '—') {
        setLieuText(sessionMeta.lieu);
      }
    }

    const filtered = presentFilteredParticipants.filter(
      (p) => (p.sessionId || 'SESSION-UNIQUE').trim() === nextSessionId,
    );
    const keys = filtered.map((p, idx) => getParticipantKey(p, idx));
    setSelectedKeys(new Set(keys));
    if (keys.length > 0) setPreviewKey(keys[0]);
  };

  const previewParticipant = useMemo<CertificateParticipant>(() => {
    if (activeParticipantsList.length === 0) {
      return {
        matricule: '218017',
        nomPrenoms: 'Todiarimanjaka RAKOTONJANAHARY',
        fonction: 'Technicien O&M RAN',
      };
    }
    const foundIdx = activeParticipantsList.findIndex(
      (p, idx) => getParticipantKey(p, idx) === previewKey,
    );
    return foundIdx >= 0 ? activeParticipantsList[foundIdx] : activeParticipantsList[0];
  }, [activeParticipantsList, previewKey]);

  const registerCertificatesBatch = useCallback(
    async (
      items: Array<{
        participant: CertificateParticipant;
        formation: string;
        dateFormation: string;
        dateDelivrance: string;
        dateExpiration: string;
        reference: string;
        lieu: string;
        verificationUrl?: string;
      }>,
    ): Promise<ServerRegisteredCertificate[]> => {
      try {
        const res = await apiFetch<{
          success: boolean;
          certificates: ServerRegisteredCertificate[];
        }>('/api/certificates/register', {
          method: 'POST',
          body: JSON.stringify({
            certificates: items.map((it) => {
              const elig = evaluateParticipantCertificateEligibility(
                it.participant,
                minAverageThresholdPct,
              );
              return {
                nomPrenoms: it.participant.nomPrenoms,
                matricule: it.participant.matricule || 'Non renseigné',
                fonction: it.participant.fonction,
                sessionId: it.participant.sessionId,
                formation: it.formation,
                dateFormation: it.dateFormation,
                dateDelivrance: it.dateDelivrance,
                dateExpiration: it.dateExpiration,
                reference: it.reference,
                lieu: it.lieu,
                moyenne: it.participant.moyenne,
                moyenneMax: it.participant.noteMax,
                minAverageRequired: minAverageThresholdPct,
                resultatEvaluation: it.participant.resultatEvaluation,
                eligible: elig.eligible,
                ...(it.verificationUrl ? { verificationUrl: it.verificationUrl } : {}),
              };
            }),
          }),
        });
        const list = res.certificates || [];
        if (list.length > 0) {
          setRegistryById((prev) => {
            const next = { ...prev };
            list.forEach((c) => {
              next[c.certId] = c;
            });
            return next;
          });
        }
        return list;
      } catch (err) {
        console.warn('Enregistrement certificat serveur impossible:', err);
        return items.map((it) => ({
          certId: buildLocalFallbackCertId(it.participant, it.dateDelivrance),
          fingerprint: 'LOCAL',
          nomPrenoms: it.participant.nomPrenoms,
          matricule: it.participant.matricule || 'Non renseigné',
          fonction: it.participant.fonction,
          sessionId: it.participant.sessionId,
          formation: it.formation,
          dateFormation: it.dateFormation,
          dateDelivrance: it.dateDelivrance,
          dateExpiration: it.dateExpiration,
          reference: it.reference,
          referenceDocumentaire: 'QHSSES-FRM-021',
          organisme: 'YAS',
          lieu: it.lieu,
          verificationUrl: it.verificationUrl,
          createdAt: new Date().toISOString(),
        }));
      }
    },
    [],
  );

  const handleDownloadTemplate = () => {
    const sampleRows = [
      {
        'N°': '001',
        Session: 'S001',
        Module: 'Travail en hauteur',
        Matricule: '218017',
        'Nom et Prénoms': 'Todiarimanjaka RAKOTONJANAHARY',
        Fonction: 'Technicien O&M RAN',
        'Date début': '15/10/2026',
        'Date fin': '16/10/2026',
        Lieu: 'Yas Madagascar',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sampleRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Participants');
    XLSX.writeFile(wb, `Modele_Certificats_HSE_${year}.xlsx`);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = new Uint8Array(evt.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        const rawJson = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet);

        const parsed: CertificateParticipant[] = rawJson
          .map((row) => {
            const numero = String(
              row['N°'] ?? row['Numero'] ?? row['Numéro'] ?? row['N° Certificat'] ?? '',
            ).trim();
            const sessionIdRaw = String(
              row['Session'] ??
                row['ID Session'] ??
                row['Code Session'] ??
                row['idSession'] ??
                '',
            ).trim();
            const moduleLabelRaw = String(
              row['Module'] ?? row['Formation'] ?? row['Intitulé'] ?? row['Intitulé formation'] ?? '',
            ).trim();
            const statutRaw = String(
              row['Statut'] ?? row['Statut global'] ?? row['Présence'] ?? '',
            ).trim();
            const matricule = String(
              row['Matricule'] ?? row['matricule'] ?? row['MATRICULE'] ?? row['ID'] ?? '',
            ).trim();
            const fullNameDirect = String(
              row['Nom et Prénoms'] ??
                row['Nom & Prénoms'] ??
                row['Nom'] ??
                row['NOM'] ??
                row['nom'] ??
                row['Collaborateur'] ??
                row['Participant'] ??
                '',
            ).trim();
            const prenom = String(row['Prénom'] ?? row['Prénoms'] ?? row['Prenom'] ?? '').trim();
            const nomPrenoms =
              prenom && fullNameDirect && !fullNameDirect.includes(prenom)
                ? `${prenom} ${fullNameDirect}`
                : fullNameDirect || prenom;

            const rawFonction = String(
              row['Fonction'] ??
                row['FONCTION'] ??
                row['Poste'] ??
                row['Poste / Fonction'] ??
                row['poste'] ??
                '',
            ).trim();
            const fonction = expandFonctionAbbreviation(rawFonction);
            const dDebut = normalizeExcelDateCell(
              row['Date début'] ?? row['Date de début'] ?? row['Date'] ?? row['Date de formation'],
            );
            const dFin = normalizeExcelDateCell(row['Date fin'] ?? row['Date de fin']);
            const lieu = String(
              row['Lieu'] ?? row['Lieu de formation'] ?? row['Site'] ?? '',
            ).trim();

            const fallbackSession =
              sessionIdRaw ||
              (moduleLabelRaw || dDebut || lieu
                ? `${resolveModuleCodeFromLabel(moduleLabelRaw) || 'SESSION'}-${dDebut || 'Excel'}`
                : 'Session Excel');

            const rawMoy = row['Moyenne'] ?? row['moyenne'] ?? row['Note finale'] ?? row['Note'];
            const parsedMoy =
              typeof rawMoy === 'number'
                ? rawMoy
                : typeof rawMoy === 'string' && rawMoy.trim()
                  ? Number(rawMoy.replace(',', '.').replace(/[^0-9.-]/g, ''))
                  : Number.NaN;
            const rawMax = row['Note maximale'] ?? row['Note max'] ?? row['noteMax'];
            const parsedMax =
              typeof rawMax === 'number'
                ? rawMax
                : typeof rawMax === 'string' && rawMax.trim()
                  ? Number(rawMax.replace(',', '.'))
                  : Number.NaN;
            const rawSeuil = row['Seuil'] ?? row['Seuil minimal'] ?? row['seuilMinimum'];
            const parsedSeuil =
              typeof rawSeuil === 'number'
                ? rawSeuil
                : typeof rawSeuil === 'string' && rawSeuil.trim()
                  ? Number(rawSeuil.replace(',', '.'))
                  : Number.NaN;
            const resultatEvaluation = String(
              row['Résultat'] ?? row['Résultat évaluation'] ?? row['Resultat'] ?? '',
            ).trim();

            return {
              numeroCertificat: numero || undefined,
              matricule: matricule || undefined,
              nomPrenoms: nomPrenoms.trim(),
              fonction: fonction || undefined,
              dateFormation: dDebut || undefined,
              dateFin: dFin || undefined,
              lieuFormation: lieu || undefined,
              sessionId: fallbackSession,
              moduleLabel: moduleLabelRaw || undefined,
              statutGlobal: statutRaw || undefined,
              moyenne: Number.isFinite(parsedMoy) ? parsedMoy : undefined,
              noteMax: Number.isFinite(parsedMax) && parsedMax > 0 ? parsedMax : undefined,
              seuilMinimum: Number.isFinite(parsedSeuil) ? parsedSeuil : undefined,
              resultatEvaluation: resultatEvaluation || undefined,
            };
          })
          .filter((p) => Boolean(p.nomPrenoms));

        setImportedParticipants(parsed);
        setSelectedSessionId('ALL');
        const keys = parsed.map((p, idx) => getParticipantKey(p, idx));
        setSelectedKeys(new Set(keys));
        if (keys.length > 0) setPreviewKey(keys[0]);

        if (parsed[0]?.dateFormation) setDateDebut(parsed[0].dateFormation);
        if (parsed[0]?.dateFin) setDateFin(parsed[0].dateFin);
        if (parsed[0]?.lieuFormation) setLieuText(parsed[0].lieuFormation);
        if (parsed[0]?.moduleLabel) {
          const modCode = resolveModuleCodeFromLabel(parsed[0].moduleLabel);
          if (modCode) {
            const allowedList = authorizedModuleSyllabi[modCode] || [];
            const authSyl = allowedList[0] || MODULE_CODE_TO_SYLLABUS[modCode] || '';
            const resolved = resolveCertificateSyllabusData(
              modCode,
              parsed[0].moduleLabel,
              authSyl,
            );
            setSelectedModuleCode(modCode);
            setSelectedAuthorizedSyllabus(authSyl);
            setSelectedCourseTitle(resolved.displayTitle);
            setDureeText(resolved.dureeText);
          }
        }

        setImportNotice(`Import Excel réussi : ${parsed.length} participant(s) chargé(s).`);
      } catch (err) {
        console.error('Erreur lecture Excel:', err);
        setImportNotice('Erreur lors de la lecture du fichier Excel. Vérifiez le format.');
      }
    };
    reader.readAsArrayBuffer(file);
    e.target.value = '';
  };

  const toggleSelectAll = () => {
    if (selectedKeys.size === activeParticipantsList.length) {
      setSelectedKeys(new Set());
    } else {
      setSelectedKeys(
        new Set(activeParticipantsList.map((p, idx) => getParticipantKey(p, idx))),
      );
    }
  };

  const toggleSelectOne = (key: string) => {
    const next = new Set(selectedKeys);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setSelectedKeys(next);
  };

  const buildPdfOptionsForParticipant = (participant: CertificateParticipant, idx: number) => {
    const useFormOverride = selectedSessionId !== 'ALL';
    const pStart =
      !useFormOverride && participant.dateFormation && participant.dateFormation !== '—'
        ? participant.dateFormation
        : dateDebut;
    const pEnd =
      !useFormOverride && participant.dateFin && participant.dateFin !== '—'
        ? participant.dateFin
        : dateFin;
    const pLieu =
      !useFormOverride && participant.lieuFormation && participant.lieuFormation !== '—'
        ? participant.lieuFormation
        : lieuText;
    return {
      moduleCode: selectedModuleCode,
      moduleTitle: selectedCourseTitle,
      explicitSyllabusTitle: selectedAuthorizedSyllabus,
      dureeText,
      dateDebut: pStart,
      dateFin: pEnd,
      lieuText: pLieu,
      numeroCertificat:
        participant.numeroCertificat ||
        (numeroPrefix.trim() ? `${numeroPrefix.trim()}-${String(idx + 1).padStart(3, '0')}` : ''),
      qrMode,
      design,
    };
  };

  interface SharePointUploadPayload {
    certId: string;
    nomPrenoms: string;
    matricule: string;
    sessionId: string;
    formation: string;
    subFolder: string;
    fileName: string;
    pdfBase64: string;
  }

  const pushFilesToSharePoint = useCallback(
    async (files: SharePointUploadPayload[], _silentIfUnconfigured = false) => {
      if (files.length === 0) return;
      let latestRecords: Record<string, SharePointSyncRecord> | undefined;
      try {
        const batchSize = 3;
        for (let i = 0; i < files.length; i += batchSize) {
          const chunk = files.slice(i, i + batchSize);
          const res = await apiFetch<{
            success: boolean;
            syncedCount: number;
            totalCount: number;
            syncRecords?: Record<string, SharePointSyncRecord>;
          }>('/api/sharepoint/upload-certificates', {
            method: 'POST',
            body: JSON.stringify({ files: chunk }),
          });
          if (res.syncRecords) latestRecords = res.syncRecords;
        }
        if (latestRecords) {
          setSharepointStatus((prev) =>
            prev ? { ...prev, syncRecords: latestRecords! } : prev,
          );
        }
      } catch {
        // non-blocking background SharePoint upload
      }
    },
    [],
  );

  interface LocalFolderUploadPayload {
    certId: string;
    nomPrenoms: string;
    matricule: string;
    sessionId: string;
    formation: string;
    subFolder: string;
    fileName: string;
    pdfBuffer: ArrayBuffer;
  }

  const pushFilesToLocalFolder = useCallback(
    async (files: LocalFolderUploadPayload[], silentIfDisconnected = false) => {
      if (files.length === 0) return;

      let bridgeReady = localBridgeActive;
      if (!bridgeReady && !(localDirHandle && localDirGranted)) {
        bridgeReady = await refreshLocalBridge();
      }

      let dirReady = Boolean(localDirHandle && localDirGranted);
      if (!bridgeReady && localDirHandle && !dirReady && !silentIfDisconnected) {
        dirReady = await verifyDirectoryHandlePermission(localDirHandle, true);
        setLocalDirGranted(dirReady);
      }

      if (!bridgeReady && !dirReady) {
        if (!silentIfDisconnected) {
          setLocalSyncNotice({
            type: 'info',
            message:
              'Lancez YAS_Sync_Local.cmd sur votre PC Windows ou autorisez le dossier local en plein écran (Chrome/Edge) avant de synchroniser.',
          });
        }
        return;
      }

      setIsSyncingLocal(true);
      setLocalSyncProgress({ current: 0, total: files.length });
      if (!silentIfDisconnected) setLocalSyncNotice(null);

      const useSubFolder = localFolderStatus?.groupBySessionFolder ?? true;
      const recordedItems: LocalFolderSyncRecord[] = [];
      let savedCount = 0;
      let lastErrorMsg = '';

      try {
        for (let i = 0; i < files.length; i += 1) {
          const item = files[i];
          const subFolder = useSubFolder ? item.subFolder : '';
          try {
            let savedRelPath = item.fileName;
            let method: LocalFolderSyncRecord['method'] = 'fs_access_api';

            if (bridgeReady) {
              const bridgeRes = await writePdfViaWindowsLocalBridge({
                subFolder,
                fileName: item.fileName,
                pdfBase64: arrayBufferToBase64(item.pdfBuffer),
              });
              savedRelPath = bridgeRes.savedPath || item.fileName;
              method = 'local_windows_bridge';
            } else if (localDirHandle && dirReady) {
              savedRelPath = await writePdfToBrowserDirectoryHandle(localDirHandle, {
                subFolder,
                fileName: item.fileName,
                pdfBuffer: item.pdfBuffer,
              });
              method = 'fs_access_api';
            }

            savedCount += 1;
            const now = new Date();
            recordedItems.push({
              certId: item.certId,
              nomPrenoms: item.nomPrenoms,
              matricule: item.matricule,
              sessionId: item.sessionId,
              formation: item.formation,
              fileName: item.fileName,
              localRelativePath: savedRelPath,
              savedAt: now.toISOString(),
              savedAtDisplay: now.toLocaleString('fr-FR'),
              method,
              status: 'synced',
            });
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Erreur écriture locale';
            lastErrorMsg = msg;
            const now = new Date();
            recordedItems.push({
              certId: item.certId,
              nomPrenoms: item.nomPrenoms,
              matricule: item.matricule,
              sessionId: item.sessionId,
              formation: item.formation,
              fileName: item.fileName,
              localRelativePath: subFolder ? `${subFolder}/${item.fileName}` : item.fileName,
              savedAt: now.toISOString(),
              savedAtDisplay: now.toLocaleString('fr-FR'),
              method: bridgeReady ? 'local_windows_bridge' : 'fs_access_api',
              status: 'error',
              error: msg,
            });
          }
          setLocalSyncProgress({ current: i + 1, total: files.length });
        }

        if (recordedItems.length > 0) {
          try {
            const recRes = await apiFetch<{
              syncRecords?: Record<string, LocalFolderSyncRecord>;
            }>('/api/local-folder/record', {
              method: 'POST',
              body: JSON.stringify({ items: recordedItems }),
            });
            if (recRes.syncRecords) {
              setLocalFolderStatus((prev) =>
                prev ? { ...prev, syncRecords: recRes.syncRecords! } : prev,
              );
            }
          } catch {
            // keep local write feedback even if audit recording fails
          }
        }

        const displayTarget =
          bridgeReady && localBridgePath
            ? localBridgePath
            : localFolderStatus?.targetPath ||
              'D:\\Utilisateurs\\rico\\OneDrive - Axian Group\\HSSES TELMA - CERTIFICAT';
        if (savedCount === files.length) {
          setLocalSyncNotice({
            type: 'success',
            message: `${savedCount}/${files.length} certificat(s) enregistré(s) automatiquement dans ${displayTarget}.`,
          });
        } else {
          setLocalSyncNotice({
            type: savedCount > 0 ? 'info' : 'error',
            message: `${savedCount}/${files.length} certificat(s) enregistré(s) localement.${lastErrorMsg ? ` Dernière erreur : ${lastErrorMsg}` : ''}`,
          });
        }
      } finally {
        setIsSyncingLocal(false);
        setLocalSyncProgress(null);
      }
    },
    [
      localBridgeActive,
      localBridgePath,
      localDirHandle,
      localDirGranted,
      localFolderStatus?.groupBySessionFolder,
      localFolderStatus?.targetPath,
      refreshLocalBridge,
    ],
  );

  const prepareParticipantPdfJob = useCallback(
    (p: CertificateParticipant, idx: number) => {
      const useSessionSpecificMeta =
        selectedSessionId === 'ALL' && Boolean(p.moduleLabel);
      const resolvedModCode = useSessionSpecificMeta
        ? resolveModuleCodeFromLabel(p.moduleLabel) || selectedModuleCode
        : selectedModuleCode;
      const allowedList = authorizedModuleSyllabi[resolvedModCode] || [];
      const authSyl = useSessionSpecificMeta
        ? allowedList[0] || MODULE_CODE_TO_SYLLABUS[resolvedModCode]
        : selectedAuthorizedSyllabus;
      const resolvedSys = useSessionSpecificMeta
        ? resolveCertificateSyllabusData(resolvedModCode, p.moduleLabel, authSyl)
        : syllabusData;

      const useFormOverride = selectedSessionId !== 'ALL';
      const opts = {
        moduleCode: resolvedModCode,
        moduleTitle: useSessionSpecificMeta ? resolvedSys.displayTitle : selectedCourseTitle,
        explicitSyllabusTitle: authSyl,
        dureeText: useSessionSpecificMeta ? resolvedSys.dureeText : dureeText,
        dateDebut:
          !useFormOverride && p.dateFormation && p.dateFormation !== '—'
            ? p.dateFormation
            : dateDebut,
        dateFin:
          !useFormOverride && p.dateFin && p.dateFin !== '—'
            ? p.dateFin
            : dateFin,
        lieuText:
          !useFormOverride && p.lieuFormation && p.lieuFormation !== '—'
            ? p.lieuFormation
            : lieuText,
        numeroCertificat:
          p.numeroCertificat ||
          (numeroPrefix.trim()
            ? `${numeroPrefix.trim()}-${String(idx + 1).padStart(3, '0')}`
            : ''),
        qrMode,
        design,
      };
      const dInfo = buildCertificateDateInfo(
        opts.dateDebut,
        opts.dateFin,
        opts.lieuText,
        resolvedSys.validityYears,
      );
      return { p, opts, resolvedSys, dInfo };
    },
    [
      selectedSessionId,
      selectedModuleCode,
      authorizedModuleSyllabi,
      selectedAuthorizedSyllabus,
      syllabusData,
      selectedCourseTitle,
      dureeText,
      dateDebut,
      dateFin,
      lieuText,
      numeroPrefix,
      qrMode,
      design,
    ],
  );

  const resolveDraftUrlIfPreviewParticipant = useCallback(
    (p: CertificateParticipant): string | undefined => {
      const isSameAsPreview =
        p.nomPrenoms === previewParticipant.nomPrenoms &&
        (p.matricule || '') === (previewParticipant.matricule || '') &&
        (p.sessionId || '') === (previewParticipant.sessionId || '');
      if (isSameAsPreview) {
        const check = validateManualVerificationUrl(manualUrlInput);
        if (check.valid) return check.trimmed;
      }
      return p.verificationUrl?.trim() || undefined;
    },
    [previewParticipant, manualUrlInput],
  );

  const syncTargetsToLocalFolder = async (
    targets: Array<{ p: CertificateParticipant; idx: number }>,
  ) => {
    if (targets.length === 0) return;
    setBatchUrlError(null);
    setLocalSyncNotice(null);

    const eligibleTargets = targets.filter((t) => getParticipantEligibility(t.p).eligible);
    const excludedCount = targets.length - eligibleTargets.length;
    if (eligibleTargets.length === 0) {
      setLocalSyncNotice({
        type: 'error',
        message: `Aucun participant éligible (moyenne minimale requise : ${minAverageThresholdPct} %). Aucun certificat enregistré localement.`,
      });
      return;
    }

    let bridgeReady = localBridgeActive;
    if (!bridgeReady && !(localDirHandle && localDirGranted)) {
      bridgeReady = await refreshLocalBridge();
    }
    let dirReady = Boolean(localDirHandle && localDirGranted);
    if (!bridgeReady && localDirHandle && !dirReady) {
      dirReady = await verifyDirectoryHandlePermission(localDirHandle, true);
      setLocalDirGranted(dirReady);
    }
    if (!bridgeReady && !dirReady) {
      setLocalSyncNotice({
        type: 'info',
        message:
          'Autorisez le dossier local (Chrome/Edge en plein écran) ou lancez YAS_Sync_Local.cmd sur votre PC Windows avant d’enregistrer.',
      });
      return;
    }

    setIsSyncingLocal(true);
    setLocalSyncProgress({ current: 0, total: eligibleTargets.length });

    try {
      const prepared = eligibleTargets.map((t) => prepareParticipantPdfJob(t.p, t.idx));
      const registeredList = await registerCertificatesBatch(
        prepared.map((x) => ({
          participant: x.p,
          formation: x.resolvedSys.displayTitle,
          dateFormation: x.dInfo.dateFormationLabel,
          dateDelivrance: x.dInfo.dateDelivrance,
          dateExpiration: x.dInfo.dateValidite,
          reference: x.opts.numeroCertificat,
          lieu: x.opts.lieuText,
          verificationUrl: resolveDraftUrlIfPreviewParticipant(x.p),
        })),
      );

      const useSubFolder = localFolderStatus?.groupBySessionFolder ?? true;
      let pendingRecords: LocalFolderSyncRecord[] = [];
      let savedCount = 0;
      let withQrCount = 0;
      let withoutQrCount = 0;
      let lastErrorMsg = '';

      const flushLocalRecords = async () => {
        if (pendingRecords.length === 0) return;
        const chunk = pendingRecords;
        pendingRecords = [];
        try {
          const recRes = await apiFetch<{
            syncRecords?: Record<string, LocalFolderSyncRecord>;
          }>('/api/local-folder/record', {
            method: 'POST',
            body: JSON.stringify({ items: chunk }),
          });
          if (recRes.syncRecords) {
            setLocalFolderStatus((prev) =>
              prev ? { ...prev, syncRecords: recRes.syncRecords! } : prev,
            );
          }
        } catch {
          // keep streaming PDFs to local folder even if audit logging fails temporarily
        }
      };

      for (let i = 0; i < prepared.length; i += 1) {
        const { p, opts, resolvedSys, dInfo } = prepared[i];
        const reg = registeredList[i];
        const certId = reg?.certId || buildLocalFallbackCertId(p, dInfo.dateDelivrance);
        const manualUrl = reg?.verificationUrl?.trim() || '';
        if (manualUrl) withQrCount += 1;
        else withoutQrCount += 1;

        const sessionCode = (p.sessionId || 'Session').trim();
        const yearMatch = /(\d{4})$/.exec((opts.dateDebut || '').trim());
        const archiveLoc = resolveCertificateArchiveLocation({
          year: yearMatch ? yearMatch[1] : year,
          formation: resolvedSys.displayTitle,
          nomPrenoms: p.nomPrenoms,
          matricule: p.matricule,
          sessionId: sessionCode,
          dateDebut: opts.dateDebut,
          organizeByFormationYear,
        });
        const subFolder = useSubFolder ? archiveLoc.subFolder : '';
        const fileName = archiveLoc.fileName;

        try {
          const doc = await generateCertificatePdf(p, {
            ...opts,
            certId,
            fingerprint: reg?.fingerprint,
            manualVerificationUrl: manualUrl || undefined,
            requireManualUrl: true,
          });
          const buf = doc.output('arraybuffer');

          let savedRelPath = fileName;
          let method: LocalFolderSyncRecord['method'] = 'fs_access_api';

          if (bridgeReady) {
            const bridgeRes = await writePdfViaWindowsLocalBridge({
              subFolder,
              fileName,
              pdfBase64: arrayBufferToBase64(buf),
            });
            savedRelPath = bridgeRes.savedPath || fileName;
            method = 'local_windows_bridge';
          } else if (localDirHandle && dirReady) {
            savedRelPath = await writePdfToBrowserDirectoryHandle(localDirHandle, {
              subFolder,
              fileName,
              pdfBuffer: buf,
            });
            method = 'fs_access_api';
          }

          savedCount += 1;
          const now = new Date();
          pendingRecords.push({
            certId,
            nomPrenoms: p.nomPrenoms,
            matricule: p.matricule || '—',
            sessionId: sessionCode,
            formation: resolvedSys.displayTitle,
            fileName,
            localRelativePath: savedRelPath,
            savedAt: now.toISOString(),
            savedAtDisplay: now.toLocaleString('fr-FR'),
            method,
            status: 'synced',
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Erreur écriture locale';
          lastErrorMsg = msg;
          const now = new Date();
          pendingRecords.push({
            certId,
            nomPrenoms: p.nomPrenoms,
            matricule: p.matricule || '—',
            sessionId: sessionCode,
            formation: resolvedSys.displayTitle,
            fileName,
            localRelativePath: subFolder ? `${subFolder}/${fileName}` : fileName,
            savedAt: now.toISOString(),
            savedAtDisplay: now.toLocaleString('fr-FR'),
            method: bridgeReady ? 'local_windows_bridge' : 'fs_access_api',
            status: 'error',
            error: msg,
          });
        }

        if (pendingRecords.length >= 15) {
          await flushLocalRecords();
        }
        setLocalSyncProgress({ current: i + 1, total: prepared.length });
        await new Promise((r) => setTimeout(r, 0));
      }

      await flushLocalRecords();
      void refreshRegistry();

      const displayTarget =
        bridgeReady && localBridgePath
          ? localBridgePath
          : localFolderStatus?.targetPath ||
            'D:\\Utilisateurs\\rico\\OneDrive - Axian Group\\HSSES TELMA - CERTIFICAT';

      if (excludedCount > 0) {
        setBatchUrlError(
          `${excludedCount} participant(s) n’ayant pas atteint la moyenne minimale (${minAverageThresholdPct}%) ont été exclus automatiquement.`,
        );
      }
      if (savedCount === prepared.length) {
        const qrDetail =
          withoutQrCount > 0
            ? ` (${withQrCount} avec QR code, ${withoutQrCount} sans QR code car aucun lien URL de vérification n’a encore été saisi)`
            : ' (avec QR code officiel)';
        setLocalSyncNotice({
          type: 'success',
          message: `${savedCount}/${prepared.length} certificat(s) enregistré(s) dans ${displayTarget}${qrDetail}.`,
        });
      } else {
        setLocalSyncNotice({
          type: savedCount > 0 ? 'info' : 'error',
          message: `${savedCount}/${prepared.length} certificat(s) enregistré(s) localement.${lastErrorMsg ? ` Dernière erreur : ${lastErrorMsg}` : ''}`,
        });
      }
    } catch (err) {
      setLocalSyncNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Erreur d’enregistrement local.',
      });
    } finally {
      setIsSyncingLocal(false);
      setLocalSyncProgress(null);
    }
  };

  const syncQrCardTargetsToLocalFolder = useCallback(
    async (
      rawTargets: Array<{ p: CertificateParticipant; idx: number }>,
      options?: { silentIfDisconnected?: boolean; preRegistered?: ServerRegisteredCertificate[] },
    ) => {
      const targets = rawTargets.filter((t) => getParticipantEligibility(t.p).eligible);
      if (targets.length === 0) return;
      const silentIfDisconnected = Boolean(options?.silentIfDisconnected);
      if (!silentIfDisconnected) {
        setBatchUrlError(null);
        setQrLocalSyncNotice(null);
      }

      let bridgeReady = localBridgeActive;
      let latestQrBridgePath = qrBridgePath;
      if (!bridgeReady || !latestQrBridgePath) {
        const probe = await checkWindowsLocalBridge();
        setLocalBridgeActive(probe.active);
        setLocalBridgePath(probe.targetPath);
        setQrBridgePath(probe.qrCodeTargetPath);
        bridgeReady = probe.active;
        latestQrBridgePath = probe.qrCodeTargetPath;
      }

      const bridgeSupportsQr = bridgeReady && Boolean(latestQrBridgePath);
      let qrDirReady = Boolean(qrLocalDirHandle && qrLocalDirGranted);
      if (!bridgeSupportsQr && qrLocalDirHandle && !qrDirReady && !silentIfDisconnected) {
        qrDirReady = await verifyDirectoryHandlePermission(qrLocalDirHandle, true);
        setQrLocalDirGranted(qrDirReady);
      }

      if (!bridgeSupportsQr && !qrDirReady) {
        if (!silentIfDisconnected) {
          setQrLocalSyncNotice({
            type: 'info',
            message:
              bridgeReady && !latestQrBridgePath
                ? 'Le pont Windows détecté est une ancienne version : re-téléchargez et relancez YAS_Sync_Local.cmd pour activer le dossier HSSES TELMA - QR CODE (ou autorisez le dossier directement dans Chrome/Edge).'
                : 'Autorisez le dossier HSSES TELMA - QR CODE (Chrome/Edge en plein écran) ou lancez YAS_Sync_Local.cmd sur votre PC Windows avant d’enregistrer.',
          });
        }
        return;
      }

      setIsSyncingQrLocal(true);
      setQrLocalSyncProgress({ current: 0, total: targets.length });

      try {
        const prepared = targets.map((t) => prepareParticipantPdfJob(t.p, t.idx));
        const registeredList =
          options?.preRegistered && options.preRegistered.length === prepared.length
            ? options.preRegistered
            : await registerCertificatesBatch(
                prepared.map((x) => ({
                  participant: x.p,
                  formation: x.resolvedSys.displayTitle,
                  dateFormation: x.dInfo.dateFormationLabel,
                  dateDelivrance: x.dInfo.dateDelivrance,
                  dateExpiration: x.dInfo.dateValidite,
                  reference: x.opts.numeroCertificat,
                  lieu: x.opts.lieuText,
                  verificationUrl: resolveDraftUrlIfPreviewParticipant(x.p),
                })),
              );

        const logoDataUri = await loadYasLogoDataUriBrowser();
        const useSubFolder = qrLocalFolderStatus?.groupBySessionFolder ?? false;
        const usedFlatNames = new Set<string>();
        let pendingRecords: LocalFolderSyncRecord[] = [];
        let savedCount = 0;
        let lastErrorMsg = '';

        const flushQrRecords = async () => {
          if (pendingRecords.length === 0) return;
          const chunk = pendingRecords;
          pendingRecords = [];
          try {
            const recRes = await apiFetch<{
              syncRecords?: Record<string, LocalFolderSyncRecord>;
            }>('/api/local-qr-folder/record', {
              method: 'POST',
              body: JSON.stringify({ items: chunk }),
            });
            if (recRes.syncRecords) {
              setQrLocalFolderStatus((prev) =>
                prev ? { ...prev, syncRecords: recRes.syncRecords! } : prev,
              );
            }
          } catch {
            // keep local write active even if audit logging temporarily fails
          }
        };

        for (let i = 0; i < prepared.length; i += 1) {
          const { p, opts, resolvedSys, dInfo } = prepared[i];
          const reg = registeredList[i];
          const certId = reg?.certId || buildLocalFallbackCertId(p, dInfo.dateDelivrance);
          const sessionCode = (p.sessionId || 'Session').trim();
          const subFolderRaw = sanitizeFileNameSegment(
            `${sessionCode}_${resolvedSys.displayTitle}_${(opts.dateDebut || '').replace(/\//g, '-')}`,
          );
          const subFolder = useSubFolder ? subFolderRaw : '';

          let fileName = buildVerificationCardPdfFilename(p.matricule, p.nomPrenoms);
          const dedupKey = `${subFolder}/${fileName}`.toUpperCase();
          if (usedFlatNames.has(dedupKey)) {
            const stem = fileName.replace(/\.pdf$/i, '');
            const suffix = sanitizeFileNameSegment(sessionCode || certId).toUpperCase();
            fileName = `${stem}_${suffix}.pdf`;
          }
          usedFlatNames.add(`${subFolder}/${fileName}`.toUpperCase());

          try {
            const cardDoc = buildVerificationCardPdf({
              nomPrenoms: p.nomPrenoms || 'Participant',
              matricule:
                p.matricule && p.matricule !== '—' ? p.matricule : 'Non renseigné',
              formation: resolvedSys.displayTitle,
              dateFormation: dInfo.dateFormationLabel,
              dateDelivrance: dInfo.dateDelivrance,
              dateExpiration: dInfo.dateValidite,
              reference: certId,
              organisme: 'YAS',
              logoDataUri,
            });
            const buf = cardDoc.output('arraybuffer');

            let savedRelPath = fileName;
            let method: LocalFolderSyncRecord['method'] = 'fs_access_api';

            if (bridgeSupportsQr) {
              const bridgeRes = await writePdfViaWindowsLocalBridge({
                subFolder,
                fileName,
                pdfBase64: arrayBufferToBase64(buf),
                folderType: 'qr_code',
              });
              savedRelPath = bridgeRes.savedPath || fileName;
              method = 'local_windows_bridge';
            } else if (qrLocalDirHandle && qrDirReady) {
              savedRelPath = await writePdfToBrowserDirectoryHandle(qrLocalDirHandle, {
                subFolder,
                fileName,
                pdfBuffer: buf,
              });
              method = 'fs_access_api';
            }

            savedCount += 1;
            const now = new Date();
            pendingRecords.push({
              certId,
              nomPrenoms: p.nomPrenoms,
              matricule: p.matricule || '—',
              sessionId: sessionCode,
              formation: resolvedSys.displayTitle,
              fileName,
              localRelativePath: savedRelPath,
              savedAt: now.toISOString(),
              savedAtDisplay: now.toLocaleString('fr-FR'),
              method,
              status: 'synced',
            });
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Erreur écriture fiche QR';
            lastErrorMsg = msg;
            const now = new Date();
            pendingRecords.push({
              certId,
              nomPrenoms: p.nomPrenoms,
              matricule: p.matricule || '—',
              sessionId: sessionCode,
              formation: resolvedSys.displayTitle,
              fileName,
              localRelativePath: subFolder ? `${subFolder}/${fileName}` : fileName,
              savedAt: now.toISOString(),
              savedAtDisplay: now.toLocaleString('fr-FR'),
              method: bridgeSupportsQr ? 'local_windows_bridge' : 'fs_access_api',
              status: 'error',
              error: msg,
            });
          }

          if (pendingRecords.length >= 20) {
            await flushQrRecords();
          }
          setQrLocalSyncProgress({ current: i + 1, total: prepared.length });
          await new Promise((r) => setTimeout(r, 0));
        }

        await flushQrRecords();
        void refreshRegistry();

        const displayTarget =
          bridgeSupportsQr && latestQrBridgePath
            ? latestQrBridgePath
            : qrLocalFolderStatus?.targetPath ||
              'D:\\Utilisateurs\\rico\\OneDrive - Axian Group\\HSSES TELMA - QR CODE';

        if (savedCount === prepared.length) {
          setQrLocalSyncNotice({
            type: 'success',
            message: `${savedCount}/${prepared.length} fiche(s) Attestation / QR Code enregistrée(s) automatiquement dans ${displayTarget}.`,
          });
        } else {
          setQrLocalSyncNotice({
            type: savedCount > 0 ? 'info' : 'error',
            message: `${savedCount}/${prepared.length} fiche(s) enregistrée(s) localement.${lastErrorMsg ? ` Dernière erreur : ${lastErrorMsg}` : ''}`,
          });
        }
      } catch (err) {
        if (!silentIfDisconnected) {
          setQrLocalSyncNotice({
            type: 'error',
            message:
              err instanceof Error
                ? err.message
                : 'Erreur lors de l’enregistrement des fiches QR Code.',
          });
        }
      } finally {
        setIsSyncingQrLocal(false);
        setQrLocalSyncProgress(null);
      }
    },
    [
      localBridgeActive,
      qrBridgePath,
      qrLocalDirHandle,
      qrLocalDirGranted,
      qrLocalFolderStatus?.groupBySessionFolder,
      qrLocalFolderStatus?.targetPath,
      prepareParticipantPdfJob,
      registerCertificatesBatch,
      resolveDraftUrlIfPreviewParticipant,
      refreshRegistry,
    ],
  );

  const downloadOneCertificate = async (participant: CertificateParticipant, idx: number) => {
    setBatchUrlError(null);
    setUrlActionFeedback(null);
    const elig = getParticipantEligibility(participant);
    if (!elig.eligible) {
      const msg = `Génération bloquée pour ${participant.nomPrenoms} : ${elig.reason}. Seuil minimal requis : ${minAverageThresholdPct} %.`;
      setPreviewKey(getParticipantKey(participant, idx));
      setBatchUrlError(msg);
      setUrlActionFeedback({ type: 'error', message: msg });
      return;
    }

    setIsGenerating(true);
    try {
      const opts = buildPdfOptionsForParticipant(participant, idx);
      const dateInfo = buildCertificateDateInfo(
        opts.dateDebut,
        opts.dateFin,
        opts.lieuText,
        syllabusData.validityYears,
      );
      const [registered] = await registerCertificatesBatch([
        {
          participant,
          formation: syllabusData.displayTitle,
          dateFormation: dateInfo.dateFormationLabel,
          dateDelivrance: dateInfo.dateDelivrance,
          dateExpiration: dateInfo.dateValidite,
          reference: opts.numeroCertificat,
          lieu: opts.lieuText,
          verificationUrl: resolveDraftUrlIfPreviewParticipant(participant),
        },
      ]);

      const manualUrl = registered?.verificationUrl?.trim() || '';
      if (!manualUrl) {
        setPreviewKey(getParticipantKey(participant, idx));
        const msg = `Veuillez saisir le « LIEN URL DE VÉRIFICATION DU CERTIFICAT » pour ${participant.nomPrenoms} avant de pouvoir générer le QR code et le PDF.`;
        setUrlActionFeedback({ type: 'error', message: msg });
        setBatchUrlError(msg);
        return;
      }

      const certId = registered?.certId || buildLocalFallbackCertId(participant, dateInfo.dateDelivrance);
      const doc = await generateCertificatePdf(participant, {
        ...opts,
        certId,
        fingerprint: registered?.fingerprint,
        manualVerificationUrl: manualUrl,
        requireManualUrl: true,
      });
      const yearMatch = /(\d{4})$/.exec((opts.dateDebut || '').trim());
      const archiveLoc = resolveCertificateArchiveLocation({
        year: yearMatch ? yearMatch[1] : year,
        formation: syllabusData.displayTitle,
        nomPrenoms: participant.nomPrenoms,
        matricule: participant.matricule,
        sessionId: (participant.sessionId || 'Session').trim(),
        dateDebut: opts.dateDebut,
        organizeByFormationYear,
      });
      doc.save(archiveLoc.fileName);
      void refreshRegistry();

      const shouldAutoSp = Boolean(sharepointStatus?.connected && sharepointStatus.autoSyncEnabled);
      const shouldAutoLocal = Boolean(
        (localFolderStatus?.autoSyncEnabled ?? true) &&
          (localBridgeActive || localDirHandle),
      );

      if (shouldAutoSp || shouldAutoLocal) {
        const buf = doc.output('arraybuffer');
        const sessionCode = (participant.sessionId || 'Session').trim();

        if (shouldAutoLocal) {
          await pushFilesToLocalFolder(
            [
              {
                certId,
                nomPrenoms: participant.nomPrenoms,
                matricule: participant.matricule || '—',
                sessionId: sessionCode,
                formation: syllabusData.displayTitle,
                subFolder: archiveLoc.subFolder,
                fileName: archiveLoc.fileName,
                pdfBuffer: buf,
              },
            ],
            !localDirHandle && !localBridgeActive,
          );
        }

        if (shouldAutoSp) {
          await pushFilesToSharePoint(
            [
              {
                certId,
                nomPrenoms: participant.nomPrenoms,
                matricule: participant.matricule || '—',
                sessionId: sessionCode,
                formation: syllabusData.displayTitle,
                subFolder: archiveLoc.subFolder,
                fileName: archiveLoc.fileName,
                pdfBase64: arrayBufferToBase64(buf),
              },
            ],
            true,
          );
        }
      }
      const shouldAutoQrLocal = Boolean(
        (qrLocalFolderStatus?.autoSyncEnabled ?? true) &&
          ((localBridgeActive && Boolean(qrBridgePath)) || (qrLocalDirHandle && qrLocalDirGranted)),
      );
      if (shouldAutoQrLocal) {
        await syncQrCardTargetsToLocalFolder([{ p: participant, idx }], {
          silentIfDisconnected: true,
          preRegistered: registered ? [registered] : undefined,
        });
      }
    } catch (err) {
      console.error('Erreur génération certificat PDF:', err);
    } finally {
      setIsGenerating(false);
    }
  };

  const downloadSelectedCertificates = async () => {
    if (selectedKeys.size === 0) return;
    setBatchUrlError(null);
    const allTargets = activeParticipantsList
      .map((p, idx) => ({ p, idx, key: getParticipantKey(p, idx) }))
      .filter((item) => selectedKeys.has(item.key));

    const targets = allTargets.filter((item) => getParticipantEligibility(item.p).eligible);
    const excluded = allTargets.filter((item) => !getParticipantEligibility(item.p).eligible);
    if (targets.length === 0) {
      setBatchUrlError(
        `Aucun certificat généré : les ${excluded.length} participant(s) sélectionné(s) n’ont pas atteint la moyenne minimale requise (${minAverageThresholdPct} %).`,
      );
      return;
    }

    setIsGenerating(true);
    try {
      const regInputs = targets.map((item) => {
        const opts = buildPdfOptionsForParticipant(item.p, item.idx);
        const dateInfo = buildCertificateDateInfo(
          opts.dateDebut,
          opts.dateFin,
          opts.lieuText,
          syllabusData.validityYears,
        );
        return {
          item,
          opts,
          dateInfo,
          reg: {
            participant: item.p,
            formation: syllabusData.displayTitle,
            dateFormation: dateInfo.dateFormationLabel,
            dateDelivrance: dateInfo.dateDelivrance,
            dateExpiration: dateInfo.dateValidite,
            reference: opts.numeroCertificat,
            lieu: opts.lieuText,
            verificationUrl: resolveDraftUrlIfPreviewParticipant(item.p),
          },
        };
      });

      const registeredList = await registerCertificatesBatch(regInputs.map((r) => r.reg));
      const missingUrls = regInputs.filter((_, i) => !registeredList[i]?.verificationUrl);
      if (missingUrls.length > 0) {
        const sample = missingUrls
          .slice(0, 3)
          .map((x) => x.item.p.nomPrenoms)
          .join(', ');
        setBatchUrlError(
          `Veuillez saisir le « LIEN URL DE VÉRIFICATION DU CERTIFICAT » pour chaque certificat sélectionné avant de générer les QR codes (${missingUrls.length} manquant(s) : ${sample}${missingUrls.length > 3 ? '...' : ''}).`,
        );
        return;
      }

      const spQueue: SharePointUploadPayload[] = [];
      const localQueue: LocalFolderUploadPayload[] = [];
      const shouldAutoSync = Boolean(sharepointStatus?.connected && sharepointStatus.autoSyncEnabled);
      const shouldAutoLocal = Boolean(
        (localFolderStatus?.autoSyncEnabled ?? true) &&
          (localBridgeActive || localDirHandle),
      );

      for (let i = 0; i < regInputs.length; i += 1) {
        const { item, opts, dateInfo } = regInputs[i];
        const reg = registeredList[i];
        const certId = reg?.certId || buildLocalFallbackCertId(item.p, dateInfo.dateDelivrance);
        const doc = await generateCertificatePdf(item.p, {
          ...opts,
          certId,
          fingerprint: reg?.fingerprint,
          manualVerificationUrl: reg.verificationUrl,
          requireManualUrl: true,
        });
        const yearMatch = /(\d{4})$/.exec((opts.dateDebut || '').trim());
        const archiveLoc = resolveCertificateArchiveLocation({
          year: yearMatch ? yearMatch[1] : year,
          formation: syllabusData.displayTitle,
          nomPrenoms: item.p.nomPrenoms,
          matricule: item.p.matricule,
          sessionId: (item.p.sessionId || 'Session').trim(),
          dateDebut: opts.dateDebut,
          organizeByFormationYear,
        });
        doc.save(archiveLoc.fileName);

        if (shouldAutoSync || shouldAutoLocal) {
          const buf = doc.output('arraybuffer');
          const sessionCode = (item.p.sessionId || 'Session').trim();

          if (shouldAutoLocal) {
            localQueue.push({
              certId,
              nomPrenoms: item.p.nomPrenoms,
              matricule: item.p.matricule || '—',
              sessionId: sessionCode,
              formation: syllabusData.displayTitle,
              subFolder: archiveLoc.subFolder,
              fileName: archiveLoc.fileName,
              pdfBuffer: buf,
            });
          }

          if (shouldAutoSync) {
            spQueue.push({
              certId,
              nomPrenoms: item.p.nomPrenoms,
              matricule: item.p.matricule || '—',
              sessionId: sessionCode,
              formation: syllabusData.displayTitle,
              subFolder: archiveLoc.subFolder,
              fileName: archiveLoc.fileName,
              pdfBase64: arrayBufferToBase64(buf),
            });
          }
        }
        await new Promise((r) => setTimeout(r, 200));
      }

      if (excluded.length > 0) {
        const names = excluded.slice(0, 3).map((x) => x.p.nomPrenoms).join(', ');
        setBatchUrlError(
          `${excluded.length} participant(s) non éligible(s) (< ${minAverageThresholdPct} %) exclu(s) automatiquement : ${names}${excluded.length > 3 ? '...' : ''}.`,
        );
      }

      void refreshRegistry();
      if (shouldAutoLocal && localQueue.length > 0) {
        await pushFilesToLocalFolder(localQueue, !localDirHandle && !localBridgeActive);
      }
      if (shouldAutoSync && spQueue.length > 0) {
        await pushFilesToSharePoint(spQueue, true);
      }
      const shouldAutoQrLocal = Boolean(
        (qrLocalFolderStatus?.autoSyncEnabled ?? true) &&
          ((localBridgeActive && Boolean(qrBridgePath)) || (qrLocalDirHandle && qrLocalDirGranted)),
      );
      if (shouldAutoQrLocal) {
        await syncQrCardTargetsToLocalFolder(
          regInputs.map((r) => ({ p: r.item.p, idx: r.item.idx })),
          {
            silentIfDisconnected: true,
            preRegistered: registeredList,
          },
        );
      }
    } catch (err) {
      console.error('Erreur génération certificats groupés:', err);
    } finally {
      setIsGenerating(false);
    }
  };

  const downloadCertificatesZip = async () => {
    const allTargets = activeParticipantsList
      .map((p, idx) => ({ p, idx, key: getParticipantKey(p, idx) }))
      .filter((item) =>
        selectedKeys.size > 0
          ? selectedKeys.has(item.key)
          : selectedSessionId !== 'ALL',
      );

    if (allTargets.length === 0) return;

    const targets = allTargets.filter((item) => getParticipantEligibility(item.p).eligible);
    const excluded = allTargets.filter((item) => !getParticipantEligibility(item.p).eligible);
    if (targets.length === 0) {
      setBatchUrlError(
        `Archive ZIP annulée : aucun participant sélectionné n’a atteint la moyenne minimale requise (${minAverageThresholdPct} %).`,
      );
      return;
    }

    setBatchUrlError(null);
    setIsGenerating(true);
    setZipProgress({ current: 0, total: targets.length });
    try {
      const prepared = targets.map((item) => prepareParticipantPdfJob(item.p, item.idx));

      const registeredList = await registerCertificatesBatch(
        prepared.map((x) => ({
          participant: x.p,
          formation: x.resolvedSys.displayTitle,
          dateFormation: x.dInfo.dateFormationLabel,
          dateDelivrance: x.dInfo.dateDelivrance,
          dateExpiration: x.dInfo.dateValidite,
          reference: x.opts.numeroCertificat,
          lieu: x.opts.lieuText,
          verificationUrl: resolveDraftUrlIfPreviewParticipant(x.p),
        })),
      );

      const missingUrls = prepared.filter((_, i) => !registeredList[i]?.verificationUrl);
      if (missingUrls.length > 0) {
        const sample = missingUrls
          .slice(0, 3)
          .map((x) => x.p.nomPrenoms)
          .join(', ');
        setBatchUrlError(
          `Impossible de générer l’archive ZIP : ${missingUrls.length} certificat(s) n’ont pas encore de « LIEN URL DE VÉRIFICATION DU CERTIFICAT » (${sample}${missingUrls.length > 3 ? '...' : ''}). Utilisez le champ ci-dessus ou l’onglet Registre pour renseigner les URLs.`,
        );
        return;
      }

      const zip = new JSZip();
      const usedPaths = new Set<string>();
      const spQueue: SharePointUploadPayload[] = [];
      const localQueue: LocalFolderUploadPayload[] = [];
      const shouldAutoSync = Boolean(sharepointStatus?.connected && sharepointStatus.autoSyncEnabled);
      const shouldAutoLocal = Boolean(
        (localFolderStatus?.autoSyncEnabled ?? true) &&
          (localBridgeActive || localDirHandle),
      );

      for (let i = 0; i < prepared.length; i += 1) {
        const { p, opts, resolvedSys, dInfo } = prepared[i];
        const reg = registeredList[i];
        const certId = reg?.certId || buildLocalFallbackCertId(p, dInfo.dateDelivrance);

        const doc = await generateCertificatePdf(p, {
          ...opts,
          certId,
          fingerprint: reg?.fingerprint,
          manualVerificationUrl: reg.verificationUrl,
          requireManualUrl: true,
        });
        const pdfBuffer = doc.output('arraybuffer');

        const sessionCode = (p.sessionId || 'Session').trim();
        const yearMatch = /(\d{4})$/.exec((opts.dateDebut || '').trim());
        const archiveLoc = resolveCertificateArchiveLocation({
          year: yearMatch ? yearMatch[1] : year,
          formation: resolvedSys.displayTitle,
          nomPrenoms: p.nomPrenoms,
          matricule: p.matricule,
          sessionId: sessionCode,
          dateDebut: opts.dateDebut,
          organizeByFormationYear,
        });

        let candidatePath = archiveLoc.relativePath;
        let dupCounter = 2;
        while (usedPaths.has(candidatePath)) {
          const stem = archiveLoc.fileName.replace(/\.pdf$/i, '');
          const suffix = sanitizeFileNameSegment(p.matricule || String(dupCounter));
          candidatePath = `${archiveLoc.subFolder}/${stem}_${suffix}_${dupCounter}.pdf`;
          dupCounter += 1;
        }
        usedPaths.add(candidatePath);

        zip.file(candidatePath, pdfBuffer);
        if (shouldAutoLocal) {
          localQueue.push({
            certId,
            nomPrenoms: p.nomPrenoms,
            matricule: p.matricule || '—',
            sessionId: sessionCode,
            formation: resolvedSys.displayTitle,
            subFolder: archiveLoc.subFolder,
            fileName: archiveLoc.fileName,
            pdfBuffer,
          });
        }
        if (shouldAutoSync) {
          spQueue.push({
            certId,
            nomPrenoms: p.nomPrenoms,
            matricule: p.matricule || '—',
            sessionId: sessionCode,
            formation: resolvedSys.displayTitle,
            subFolder: archiveLoc.subFolder,
            fileName: archiveLoc.fileName,
            pdfBase64: arrayBufferToBase64(pdfBuffer),
          });
        }
        setZipProgress({ current: i + 1, total: prepared.length });
        await new Promise((r) => setTimeout(r, 0));
      }

      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const zipName =
        selectedSessionId !== 'ALL'
          ? `Certificats_${sanitizeFileNameSegment(selectedSessionId)}_${sanitizeFileNameSegment(selectedCourseTitle)}.zip`
          : `Certificats_HSE_${year}_FORMATIONS.zip`;

      const url = URL.createObjectURL(zipBlob);
      const link = document.createElement('a');
      link.href = url;
      link.download = zipName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      if (excluded.length > 0) {
        setBatchUrlError(
          `${excluded.length} participant(s) non éligible(s) (< ${minAverageThresholdPct} %) ont été exclus automatiquement de l’archive.`,
        );
      }

      void refreshRegistry();
      if (shouldAutoLocal && localQueue.length > 0) {
        await pushFilesToLocalFolder(localQueue, !localDirHandle && !localBridgeActive);
      }
      if (shouldAutoSync && spQueue.length > 0) {
        await pushFilesToSharePoint(spQueue, true);
      }
      const shouldAutoQrLocal = Boolean(
        (qrLocalFolderStatus?.autoSyncEnabled ?? true) &&
          ((localBridgeActive && Boolean(qrBridgePath)) || (qrLocalDirHandle && qrLocalDirGranted)),
      );
      if (shouldAutoQrLocal) {
        await syncQrCardTargetsToLocalFolder(targets, {
          silentIfDisconnected: true,
          preRegistered: registeredList,
        });
      }
    } catch (err) {
      console.error('Erreur génération archive ZIP par session:', err);
    } finally {
      setIsGenerating(false);
      setZipProgress(null);
    }
  };

  const handleSaveDesign = async () => {
    setIsSavingConfig(true);
    try {
      const res = await apiFetch<{ certificateDesign: CertificateDesignConfig }>(
        '/api/certificates/design',
        {
          method: 'PUT',
          body: JSON.stringify({ design }),
        },
      );
      if (res.certificateDesign) {
        setDesign(res.certificateDesign);
      }
      setConfigNotice('Design personnalisé enregistré avec succès.');
      setTimeout(() => setConfigNotice(null), 3500);
    } catch (err) {
      setConfigNotice(err instanceof Error ? err.message : 'Erreur sauvegarde design.');
    } finally {
      setIsSavingConfig(false);
    }
  };

  const handleResetDesign = async () => {
    setIsSavingConfig(true);
    try {
      const res = await apiFetch<{ certificateDesign: CertificateDesignConfig }>(
        '/api/certificates/design',
        {
          method: 'PUT',
          body: JSON.stringify({ reset: true }),
        },
      );
      setDesign(res.certificateDesign || { ...DEFAULT_CERTIFICATE_DESIGN });
      setConfigNotice('Modèle original YAS restauré.');
      setTimeout(() => setConfigNotice(null), 3500);
    } catch {
      setDesign({ ...DEFAULT_CERTIFICATE_DESIGN });
    } finally {
      setIsSavingConfig(false);
    }
  };

  const handleSaveAuthorizedMap = async (nextMap: Record<string, string[]>) => {
    setIsSavingConfig(true);
    try {
      const res = await apiFetch<{ authorizedModuleSyllabi: Record<string, string[]> }>(
        '/api/certificates/authorized-modules',
        {
          method: 'PUT',
          body: JSON.stringify({ authorizedModuleSyllabi: nextMap }),
        },
      );
      const updated = res.authorizedModuleSyllabi || nextMap;
      setAuthorizedModuleSyllabi(updated);
      const curList = updated[selectedModuleCode] || [];
      if (curList.length > 0 && !curList.includes(selectedAuthorizedSyllabus)) {
        setSelectedAuthorizedSyllabus(curList[0]);
      }
      setShowAuthRulesModal(false);
      setConfigNotice('Liste des syllabus autorisés par module mise à jour.');
      setTimeout(() => setConfigNotice(null), 3500);
    } catch (err) {
      setConfigNotice(err instanceof Error ? err.message : 'Erreur sauvegarde autorisations.');
    } finally {
      setIsSavingConfig(false);
    }
  };

  const previewIndex = Math.max(
    0,
    activeParticipantsList.findIndex((p, idx) => getParticipantKey(p, idx) === previewKey),
  );
  const previewOpts = buildPdfOptionsForParticipant(previewParticipant, previewIndex);
  const previewDateInfo = buildCertificateDateInfo(
    previewOpts.dateDebut,
    previewOpts.dateFin,
    previewOpts.lieuText,
    syllabusData.validityYears,
  );
  const previewNameLines = splitParticipantDisplayName(previewParticipant.nomPrenoms);

  // Register live preview certificate on server (debounced) so /verify?c= works immediately
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      registerCertificatesBatch([
        {
          participant: previewParticipant,
          formation: syllabusData.displayTitle,
          dateFormation: previewDateInfo.dateFormationLabel,
          dateDelivrance: previewDateInfo.dateDelivrance,
          dateExpiration: previewDateInfo.dateValidite,
          reference: previewOpts.numeroCertificat,
          lieu: previewOpts.lieuText,
        },
      ]).then(([reg]) => {
        if (active && reg) {
          setRegisteredPreviewCert(reg);
        }
      });
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [
    previewParticipant,
    syllabusData.displayTitle,
    previewDateInfo.dateFormationLabel,
    previewDateInfo.dateDelivrance,
    previewDateInfo.dateValidite,
    previewOpts.numeroCertificat,
    previewOpts.lieuText,
    registerCertificatesBatch,
  ]);

  const effectiveCertId =
    registeredPreviewCert?.certId ||
    buildLocalFallbackCertId(previewParticipant, previewDateInfo.dateDelivrance);

  const savedPreviewRecord = registryById[effectiveCertId] || registeredPreviewCert;

  // Initialize manualUrlInput exclusively from the certificate's saved manual URL (never auto-generated!)
  useEffect(() => {
    if (!effectiveCertId) return;
    if (lastLoadedCertIdRef.current !== effectiveCertId) {
      lastLoadedCertIdRef.current = effectiveCertId;
      setManualUrlInput(savedPreviewRecord?.verificationUrl || '');
      setUrlActionFeedback(null);
    }
  }, [effectiveCertId, savedPreviewRecord?.verificationUrl]);

  const previewUrlValidation = useMemo(
    () => validateManualVerificationUrl(manualUrlInput),
    [manualUrlInput],
  );
  const previewQrPayload = previewUrlValidation.valid ? previewUrlValidation.trimmed : '';

  const [previewQrUrl, setPreviewQrUrl] = useState<string>('');
  const [qrRegenKey, setQrRegenKey] = useState<number>(0);

  useEffect(() => {
    let active = true;
    if (!previewQrPayload) {
      setPreviewQrUrl('');
      return () => {
        active = false;
      };
    }
    generateCertificateQrDataUrl(previewQrPayload, design).then((url) => {
      if (active) setPreviewQrUrl(url || '');
    });
    return () => {
      active = false;
    };
  }, [previewQrPayload, design.navyHex, design.yellowHex, qrRegenKey]);

  const handleSavePreviewManualUrl = async () => {
    const check = validateManualVerificationUrl(manualUrlInput);
    if (!check.valid) {
      setUrlActionFeedback({
        type: 'error',
        message: check.error || 'Veuillez saisir une URL valide (http:// ou https://).',
      });
      return;
    }
    setIsSavingUrl(true);
    setUrlActionFeedback(null);
    setBatchUrlError(null);
    try {
      const [reg] = await registerCertificatesBatch([
        {
          participant: previewParticipant,
          formation: syllabusData.displayTitle,
          dateFormation: previewDateInfo.dateFormationLabel,
          dateDelivrance: previewDateInfo.dateDelivrance,
          dateExpiration: previewDateInfo.dateValidite,
          reference: previewOpts.numeroCertificat,
          lieu: previewOpts.lieuText,
          verificationUrl: check.trimmed,
        },
      ]);
      const targetId = reg?.certId || effectiveCertId;
      const updatedRes = await apiFetch<{
        success: boolean;
        certificate: ServerRegisteredCertificate;
      }>(`/api/certificates/${encodeURIComponent(targetId)}`, {
        method: 'PUT',
        body: JSON.stringify({ verificationUrl: check.trimmed }),
      });
      if (updatedRes.certificate) {
        setRegisteredPreviewCert(updatedRes.certificate);
        setRegistryById((prev) => ({ ...prev, [targetId]: updatedRes.certificate }));
      }
      await refreshRegistry();
      if (
        (qrLocalFolderStatus?.autoSyncEnabled ?? true) &&
        ((localBridgeActive && Boolean(qrBridgePath)) || (qrLocalDirHandle && qrLocalDirGranted))
      ) {
        void syncQrCardTargetsToLocalFolder([{ p: previewParticipant, idx: previewIndex }], {
          silentIfDisconnected: true,
          preRegistered: updatedRes.certificate ? [updatedRes.certificate] : undefined,
        });
      }
      setUrlActionFeedback({
        type: 'success',
        message: 'Lien URL enregistré individuellement et QR code synchronisé.',
      });
    } catch (err) {
      setUrlActionFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Erreur lors de la sauvegarde du lien URL.',
      });
    } finally {
      setIsSavingUrl(false);
    }
  };

  const handleCheckPreviewManualUrl = async () => {
    const check = validateManualVerificationUrl(manualUrlInput);
    if (!check.valid) {
      setUrlActionFeedback({
        type: 'error',
        message: check.error || 'Veuillez saisir une URL valide avant de tester.',
      });
      return;
    }
    setIsCheckingUrl(true);
    setUrlActionFeedback(null);
    try {
      const res = await apiFetch<{ reachable: boolean; message: string }>(
        '/api/certificates/check-url',
        {
          method: 'POST',
          body: JSON.stringify({ url: check.trimmed }),
        },
      );
      setUrlActionFeedback({
        type: res.reachable ? 'success' : 'info',
        message: res.message,
      });
    } catch (err) {
      setUrlActionFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Impossible de tester le lien.',
      });
    } finally {
      setIsCheckingUrl(false);
    }
  };

  const handleCopyManualUrl = async () => {
    const text = manualUrlInput.trim();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setUrlCopied(true);
      setTimeout(() => setUrlCopied(false), 1800);
    } catch {
      // ignore clipboard denial
    }
  };

  const previewFontCss = getPreviewFontCss(design.fontFamily);
  const logoOffsetXPct = (design.logoOffsetXMm / 210) * 100;
  const logoOffsetYPct = (design.logoOffsetYMm / 297) * 100;
  const nameOffsetYPct = (design.nameOffsetYMm / 297) * 100;
  const moduleOffsetYPct = (design.moduleOffsetYMm / 297) * 100;
  const dateMarginTopCqw = 3.3 + (design.dateOffsetYMm / 210) * 100;
  const sigTopPct = 77.1 + (design.signatureOffsetYMm / 297) * 100;
  const sigBottomPct = 23.57 - (design.signatureOffsetYMm / 297) * 100;
  const leftSigCenterPct = Math.max(18, 30 - ((design.signatureGapMm / 2) / 210) * 100);
  const rightSigCenterPct = Math.min(82, 70 + ((design.signatureGapMm / 2) / 210) * 100);

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-[#00367C] to-[#0B1F3A] rounded-xl p-5 sm:p-6 text-white shadow-md flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#FFD100]/20 text-[#FFD100] text-xs font-semibold mb-2">
            <Award className="w-3.5 h-3.5" />
            Attestations de Formation HSE · Modèle Officiel QHSSES-FRM-021
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
            Générateur d’Attestations & Certificats PDF Sécurisés
          </h1>
          <p className="text-xs sm:text-sm text-blue-100 mt-1 max-w-2xl">
            Sélection maîtrisée par module, URL de vérification manuelle par certificat, QR code synchronisé, PDF A4 haute résolution et registre administrateur.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowNewCertModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 bg-white/10 hover:bg-white/20 text-white border border-white/25 font-semibold text-xs rounded-lg transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#FFD100]" />
            <span>Nouveau certificat</span>
          </button>
          <button
            type="button"
            onClick={() => setShowDesignPanel((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-2.5 font-semibold text-xs rounded-lg border transition-colors cursor-pointer ${
              showDesignPanel
                ? 'bg-[#FFD100] text-[#00367C] border-[#FFD100]'
                : 'bg-white/10 hover:bg-white/20 text-white border-white/25'
            }`}
          >
            <Palette className="w-4 h-4" />
            <span>Personnalisation du certificat</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 bg-white/10 hover:bg-white/20 text-white border border-white/25 font-medium text-xs rounded-lg transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#FFD100]" />
            <span>Modèle Excel</span>
          </button>
          <label className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#FFD100] hover:bg-[#e6bd00] text-[#00367C] font-bold text-xs rounded-lg shadow-sm cursor-pointer transition-colors">
            <Upload className="w-4 h-4" />
            <span>Importer Excel</span>
            <input type="file" accept=".xlsx, .xls, .csv" onChange={handleFileUpload} className="hidden" />
          </label>
        </div>
      </div>

      {/* Sub-navigation: Generator, Tracking, Admin Registry & Settings */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
          <button
            type="button"
            onClick={() => setActiveSubTab('generator')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
              activeSubTab === 'generator'
                ? 'bg-[#00367C] text-white shadow-xs'
                : 'text-slate-600 hover:text-[#00367C]'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Création, Aperçu &amp; Export PDF</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveSubTab('tracking');
              void refreshRegistry();
              void refreshExcelReports();
            }}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
              activeSubTab === 'tracking'
                ? 'bg-[#00367C] text-white shadow-xs'
                : 'text-slate-600 hover:text-[#00367C]'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>Suivi Certificats, Liens &amp; Excel ({registryList.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveSubTab('registry');
              void refreshRegistry();
            }}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
              activeSubTab === 'registry'
                ? 'bg-[#00367C] text-white shadow-xs'
                : 'text-slate-600 hover:text-[#00367C]'
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5" />
            <span>Registre &amp; Gestion ({registryList.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveSubTab('settings');
              void refreshStorageConfig();
            }}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
              activeSubTab === 'settings'
                ? 'bg-[#00367C] text-white shadow-xs'
                : 'text-slate-600 hover:text-[#00367C]'
            }`}
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Configuration des dossiers</span>
          </button>
        </div>
      </div>

      {(importNotice || configNotice) && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{configNotice || importNotice}</span>
        </div>
      )}

      {batchUrlError && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-900 flex items-start justify-between gap-2">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span className="font-semibold">{batchUrlError}</span>
          </div>
          <button
            type="button"
            onClick={() => setBatchUrlError(null)}
            className="text-rose-500 hover:text-rose-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Design Customization Studio (§4) */}
      {showDesignPanel && (
        <section className="bg-white rounded-xl border border-[#BFDBFE] p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div>
              <h2 className="text-sm font-bold text-[#00367C] flex items-center gap-2">
                <Sliders className="w-4 h-4" />
                <span>Personnalisation du certificat (aperçu temps réel)</span>
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Chaque certificat PDF est généré en format A4 haute résolution aplati avec métadonnées d’authentification (afin de limiter toute modification sous Canva ou iLovePDF).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isSavingConfig}
                onClick={() => void handleResetDesign()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Revenir au modèle original YAS</span>
              </button>
              <button
                type="button"
                disabled={isSavingConfig}
                onClick={() => void handleSaveDesign()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-lg bg-[#00367C] hover:bg-[#00285E] text-white cursor-pointer"
              >
                <Save className="w-3.5 h-3.5 text-[#FFD100]" />
                <span>{isSavingConfig ? 'Sauvegarde...' : 'Enregistrer le design'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            {/* Colors */}
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5">
              <div className="font-bold text-[#00367C]">Couleurs & Arrière-plan</div>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-600 block">Couleur principale</span>
                  <input
                    type="color"
                    value={design.navyHex}
                    onChange={(e) => setDesign({ ...design, navyHex: e.target.value })}
                    className="w-full h-8 rounded border border-slate-300 cursor-pointer"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-600 block">Couleur module</span>
                  <input
                    type="color"
                    value={design.lightBlueHex}
                    onChange={(e) => setDesign({ ...design, lightBlueHex: e.target.value })}
                    className="w-full h-8 rounded border border-slate-300 cursor-pointer"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-600 block">Bordures / Accents</span>
                  <input
                    type="color"
                    value={design.yellowHex}
                    onChange={(e) => setDesign({ ...design, yellowHex: e.target.value })}
                    className="w-full h-8 rounded border border-slate-300 cursor-pointer"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-600 block">Fond de page</span>
                  <input
                    type="color"
                    value={design.backgroundHex}
                    onChange={(e) => setDesign({ ...design, backgroundHex: e.target.value })}
                    className="w-full h-8 rounded border border-slate-300 cursor-pointer"
                  />
                </label>
              </div>
            </div>

            {/* Typography */}
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
              <div className="font-bold text-[#00367C]">Polices & Tailles</div>
              <div>
                <label className="text-[11px] text-slate-600 block mb-1">Famille de police</label>
                <select
                  value={design.fontFamily}
                  onChange={(e) =>
                    setDesign({
                      ...design,
                      fontFamily: e.target.value as CertificateDesignConfig['fontFamily'],
                    })
                  }
                  className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-xs"
                >
                  <option value="helvetica">Helvetica / Sans-serif (Originale)</option>
                  <option value="times">Times / Classique Serif</option>
                  <option value="courier">Courier / Technique Mono</option>
                </select>
              </div>
              <div>
                <label className="flex justify-between text-[11px] text-slate-600">
                  <span>Titre principal</span>
                  <span className="font-mono">{design.titleFontSizePt} pt</span>
                </label>
                <input
                  type="range"
                  min={16}
                  max={28}
                  step={0.5}
                  value={design.titleFontSizePt}
                  onChange={(e) =>
                    setDesign({ ...design, titleFontSizePt: Number(e.target.value) })
                  }
                  className="w-full accent-[#00367C]"
                />
              </div>
              <div>
                <label className="flex justify-between text-[11px] text-slate-600">
                  <span>Nom participant</span>
                  <span className="font-mono">{design.nameFontSizePt} pt</span>
                </label>
                <input
                  type="range"
                  min={14}
                  max={26}
                  step={0.5}
                  value={design.nameFontSizePt}
                  onChange={(e) =>
                    setDesign({ ...design, nameFontSizePt: Number(e.target.value) })
                  }
                  className="w-full accent-[#00367C]"
                />
              </div>
              <div>
                <label className="flex justify-between text-[11px] text-slate-600">
                  <span>Intitulé formation</span>
                  <span className="font-mono">{design.moduleFontSizePt} pt</span>
                </label>
                <input
                  type="range"
                  min={13}
                  max={24}
                  step={0.5}
                  value={design.moduleFontSizePt}
                  onChange={(e) =>
                    setDesign({ ...design, moduleFontSizePt: Number(e.target.value) })
                  }
                  className="w-full accent-[#00367C]"
                />
              </div>
            </div>

            {/* Logo & Borders */}
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
              <div className="font-bold text-[#00367C]">Logo, Bordures & Protection</div>
              <div>
                <label className="text-[11px] text-slate-600 block mb-1">Style de bordure</label>
                <select
                  value={design.borderStyle}
                  onChange={(e) =>
                    setDesign({
                      ...design,
                      borderStyle: e.target.value as CertificateDesignConfig['borderStyle'],
                    })
                  }
                  className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded text-xs"
                >
                  <option value="yas_l_bars">Angles jaunes YAS (Original)</option>
                  <option value="full_frame">Cadre complet</option>
                  <option value="double_gold">Double cadre prestige</option>
                  <option value="minimal">Épuré sans bordure</option>
                </select>
              </div>
              <div>
                <label className="flex justify-between text-[11px] text-slate-600">
                  <span>Taille logo YAS</span>
                  <span className="font-mono">{design.logoWidthMm} mm</span>
                </label>
                <input
                  type="range"
                  min={16}
                  max={40}
                  step={0.5}
                  value={design.logoWidthMm}
                  onChange={(e) =>
                    setDesign({ ...design, logoWidthMm: Number(e.target.value) })
                  }
                  className="w-full accent-[#00367C]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] text-slate-600 block">Logo X ({design.logoOffsetXMm}mm)</label>
                  <input
                    type="range"
                    min={-55}
                    max={55}
                    step={1}
                    value={design.logoOffsetXMm}
                    onChange={(e) =>
                      setDesign({ ...design, logoOffsetXMm: Number(e.target.value) })
                    }
                    className="w-full accent-[#00367C]"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-600 block">Logo Y ({design.logoOffsetYMm}mm)</label>
                  <input
                    type="range"
                    min={-8}
                    max={15}
                    step={1}
                    value={design.logoOffsetYMm}
                    onChange={(e) =>
                      setDesign({ ...design, logoOffsetYMm: Number(e.target.value) })
                    }
                    className="w-full accent-[#00367C]"
                  />
                </div>
              </div>
              <div className="pt-1 space-y-1">
                <label className="flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={design.showWatermarkGrid}
                    onChange={(e) =>
                      setDesign({ ...design, showWatermarkGrid: e.target.checked })
                    }
                    className="rounded border-slate-300 text-[#00367C]"
                  />
                  <span>Filigrane de sécurité YAS en fond</span>
                </label>
                <label className="flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={design.showVerificationSeal}
                    onChange={(e) =>
                      setDesign({ ...design, showVerificationSeal: e.target.checked })
                    }
                    className="rounded border-slate-300 text-[#00367C]"
                  />
                  <span>Cartouche d’empreinte cryptographique</span>
                </label>
              </div>
            </div>

            {/* Positions & Texts */}
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
              <div className="font-bold text-[#00367C]">Dispositions & Signatures</div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] text-slate-600 block">Nom Y ({design.nameOffsetYMm}mm)</label>
                  <input
                    type="range"
                    min={-15}
                    max={15}
                    step={1}
                    value={design.nameOffsetYMm}
                    onChange={(e) =>
                      setDesign({ ...design, nameOffsetYMm: Number(e.target.value) })
                    }
                    className="w-full accent-[#00367C]"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-600 block">Module Y ({design.moduleOffsetYMm}mm)</label>
                  <input
                    type="range"
                    min={-15}
                    max={15}
                    step={1}
                    value={design.moduleOffsetYMm}
                    onChange={(e) =>
                      setDesign({ ...design, moduleOffsetYMm: Number(e.target.value) })
                    }
                    className="w-full accent-[#00367C]"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-600 block">Dates Y ({design.dateOffsetYMm}mm)</label>
                  <input
                    type="range"
                    min={-10}
                    max={15}
                    step={1}
                    value={design.dateOffsetYMm}
                    onChange={(e) =>
                      setDesign({ ...design, dateOffsetYMm: Number(e.target.value) })
                    }
                    className="w-full accent-[#00367C]"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-slate-600 block">Signat. Y ({design.signatureOffsetYMm}mm)</label>
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={1}
                    value={design.signatureOffsetYMm}
                    onChange={(e) =>
                      setDesign({ ...design, signatureOffsetYMm: Number(e.target.value) })
                    }
                    className="w-full accent-[#00367C]"
                  />
                </div>
              </div>
              <div>
                <label className="text-[11px] text-slate-600 block">Sous-titre mention</label>
                <input
                  type="text"
                  value={design.customSubtitle}
                  onChange={(e) => setDesign({ ...design, customSubtitle: e.target.value })}
                  className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-[11px]"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-600 block">Note de validité (bas de page)</label>
                <input
                  type="text"
                  value={design.footerLegalNote}
                  onChange={(e) => setDesign({ ...design, footerLegalNote: e.target.value })}
                  className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-[11px]"
                />
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Main Content: Tracking vs Settings vs Registry vs Split Generator */}
      {activeSubTab === 'tracking' ? (
        <CertificatesAndReportsTrackingPanel
          certificates={registryList}
          excelReports={excelReportsList}
          design={design}
          onRefreshAll={async () => {
            await Promise.all([refreshRegistry(), refreshExcelReports()]);
          }}
          onRegistryUpdated={(certs, byId) => {
            setRegistryList(certs);
            setRegistryById(byId);
          }}
          onOpenVerifyModal={(certId) => setQrVerifyModalCertId(certId)}
        />
      ) : activeSubTab === 'settings' ? (
        <StorageConfigSettingsPanel
          config={storageConfig}
          sharepointConnected={Boolean(sharepointStatus?.connected)}
          onConfigSaved={(next) => {
            setStorageConfig(next);
            void refreshLocalFolderStatus();
            void refreshQrLocalFolderStatus();
            void refreshSharePointStatus();
          }}
          onRegistryUpdated={(certs, byId) => {
            setRegistryList(certs);
            setRegistryById(byId);
          }}
        />
      ) : activeSubTab === 'registry' ? (
        <CertificateRegistryPanel
          certificates={registryList}
          design={design}
          defaultFormation={syllabusData.displayTitle}
          defaultLieu={lieuText}
          onRefresh={refreshRegistry}
          onOpenVerifyModal={(certId) => setQrVerifyModalCertId(certId)}
        />
      ) : (
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Column: Parameters + Participants Table */}
        <div className="xl:col-span-6 space-y-5">
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#00367C] flex items-center gap-2">
                <FileText className="w-4 h-4" />
                Paramètres du module & syllabus (sélection maîtrisée)
              </h2>
              <button
                type="button"
                onClick={() => setShowAuthRulesModal(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md border border-[#BFDBFE] bg-[#EBF2FC] text-[#00367C] hover:bg-[#DCE7F9] cursor-pointer"
              >
                <Settings2 className="w-3 h-3" />
                <span>Configurer syllabus autorisés</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="cert-module-select" className="block text-xs font-medium text-slate-700 mb-1">
                  Module de formation
                </label>
                <select
                  id="cert-module-select"
                  value={selectedModuleCode}
                  onChange={(e) => handleModuleChange(e.target.value)}
                  className="w-full text-xs bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus-visible:outline-2 focus-visible:outline-[#00367C]"
                >
                  {modules.map((m) => (
                    <option key={m.code} value={m.code}>
                      {m.code} — {m.module}
                    </option>
                  ))}
                  {!modules.some((m) => m.code === 'H0B0') && (
                    <option value="H0B0">H0B0 — Habilitation électrique H0B0</option>
                  )}
                </select>
              </div>

              <div>
                <label htmlFor="cert-auth-syllabus-select" className="block text-xs font-medium text-slate-700 mb-1">
                  Syllabus autorisé pour ce module
                </label>
                <select
                  id="cert-auth-syllabus-select"
                  value={selectedAuthorizedSyllabus}
                  onChange={(e) => handleAuthorizedSyllabusChange(e.target.value)}
                  className="w-full text-xs bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus-visible:outline-2 focus-visible:outline-[#00367C]"
                >
                  {authorizedSyllabiForSelectedModule.length === 0 ? (
                    <option value="">Aucun syllabus autorisé configuré</option>
                  ) : (
                    authorizedSyllabiForSelectedModule.map((sylTitle) => (
                      <option key={sylTitle} value={sylTitle}>
                        {sylTitle}
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="cert-title-input" className="block text-xs font-medium text-slate-700 mb-1">
                Titre affiché sur l’attestation (Validité : {syllabusData.validityYears} ans)
              </label>
              <input
                id="cert-title-input"
                type="text"
                value={selectedCourseTitle}
                onChange={(e) => setSelectedCourseTitle(e.target.value)}
                className="w-full text-xs bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus-visible:outline-2 focus-visible:outline-[#00367C]"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label htmlFor="cert-date-start" className="block text-xs font-medium text-slate-700 mb-1">
                  Date début
                </label>
                <input
                  id="cert-date-start"
                  type="text"
                  value={dateDebut}
                  onChange={(e) => setDateDebut(e.target.value)}
                  placeholder="15/10/2026"
                  className="w-full text-xs bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900"
                />
              </div>
              <div>
                <label htmlFor="cert-date-end" className="block text-xs font-medium text-slate-700 mb-1">
                  Date fin
                </label>
                <input
                  id="cert-date-end"
                  type="text"
                  value={dateFin}
                  onChange={(e) => setDateFin(e.target.value)}
                  placeholder="16/10/2026"
                  className="w-full text-xs bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900"
                />
              </div>
              <div>
                <label htmlFor="cert-duration-input" className="block text-xs font-medium text-slate-700 mb-1">
                  Durée (Annexe)
                </label>
                <input
                  id="cert-duration-input"
                  type="text"
                  value={dureeText}
                  onChange={(e) => setDureeText(e.target.value)}
                  placeholder="14 heures"
                  className="w-full text-xs bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900"
                />
              </div>
              <div>
                <label htmlFor="cert-num-prefix" className="block text-xs font-medium text-slate-700 mb-1">
                  Préfixe N° (opt.)
                </label>
                <input
                  id="cert-num-prefix"
                  type="text"
                  value={numeroPrefix}
                  onChange={(e) => setNumeroPrefix(e.target.value)}
                  placeholder="Ex. YAS-2026"
                  className="w-full text-xs bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900"
                />
              </div>
            </div>

            <div>
              <label htmlFor="cert-location-input" className="block text-xs font-medium text-slate-700 mb-1">
                Lieu / Entité (« au sein de ... »)
              </label>
              <input
                id="cert-location-input"
                type="text"
                value={lieuText}
                onChange={(e) => setLieuText(e.target.value)}
                placeholder="Yas Madagascar"
                className="w-full text-xs bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
              />
            </div>

            {/* Mandatory Manual Verification URL & Synchronized QR Code (§1, §2) */}
            <div className="p-3.5 bg-[#F4F7FC] border border-[#BFDBFE] rounded-xl space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="cert-manual-verification-url"
                  className="text-xs font-extrabold text-[#00367C] uppercase tracking-wide flex items-center gap-1.5"
                >
                  <ShieldCheck className="w-4 h-4 text-[#00367C]" />
                  <span>LIEN URL DE VÉRIFICATION DU CERTIFICAT *</span>
                </label>
                <span className="text-[11px] font-semibold text-slate-600">
                  {previewParticipant.nomPrenoms} · <code className="font-mono text-[#00367C]">{effectiveCertId}</code>
                </span>
              </div>

              <div className="space-y-2">
                <input
                  id="cert-manual-verification-url"
                  type="url"
                  required
                  value={manualUrlInput}
                  onChange={(e) => {
                    setManualUrlInput(e.target.value);
                    if (urlActionFeedback) setUrlActionFeedback(null);
                  }}
                  placeholder="Collez ou saisissez manuellement l’adresse https://... pour ce certificat"
                  className="w-full text-xs font-mono bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#00367C]/25 focus:border-[#00367C]"
                />
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isSavingUrl}
                    onClick={() => void handleSavePreviewManualUrl()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-bold rounded-md bg-[#00367C] hover:bg-[#00285E] disabled:opacity-50 text-white cursor-pointer"
                  >
                    <Save className="w-3 h-3 text-[#FFD100]" />
                    <span>{isSavingUrl ? 'Enregistrement...' : 'Enregistrer le lien'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={!manualUrlInput.trim()}
                    onClick={() => void handleCopyManualUrl()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md bg-white border border-slate-300 text-[#00367C] hover:bg-slate-50 disabled:opacity-45 cursor-pointer"
                  >
                    {urlCopied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                    <span>{urlCopied ? 'Copié' : 'Copier le lien'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isCheckingUrl || !manualUrlInput.trim()}
                    onClick={() => void handleCheckPreviewManualUrl()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-45 cursor-pointer"
                  >
                    <Globe className="w-3 h-3" />
                    <span>{isCheckingUrl ? 'Test...' : 'Tester le lien'}</span>
                  </button>
                  {previewUrlValidation.valid && (
                    <a
                      href={previewUrlValidation.trimmed}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md bg-white border border-slate-300 text-[#00367C] hover:bg-slate-50"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Ouvrir</span>
                    </a>
                  )}
                </div>
              </div>

              <p className="text-[11px] text-slate-600 leading-relaxed">
                L’URL saisie manuellement est conservée telle quelle sans jamais être modifiée ni raccourcie. Page de vérification de cette application pour ce certificat : <code className="font-mono text-[#00367C]">/verify?c={effectiveCertId}</code>.
              </p>

              {urlActionFeedback && (
                <div
                  className={`p-2 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 border ${
                    urlActionFeedback.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : urlActionFeedback.type === 'error'
                        ? 'bg-rose-50 border-rose-200 text-rose-800'
                        : 'bg-amber-50 border-amber-200 text-amber-800'
                  }`}
                >
                  {urlActionFeedback.type === 'success' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>{urlActionFeedback.message}</span>
                </div>
              )}

              {/* Synchronized QR Code block (§2) */}
              <div className="pt-2.5 border-t border-[#D9E6F7]">
                {!previewUrlValidation.valid ? (
                  <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-medium text-amber-900 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>
                      {manualUrlInput.trim()
                        ? previewUrlValidation.error
                        : 'Aucun lien URL renseigné. Veuillez saisir le « LIEN URL DE VÉRIFICATION DU CERTIFICAT » avant de pouvoir générer le QR code.'}
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {previewQrUrl && (
                        <button
                          type="button"
                          onClick={() => setShowQrZoomModal(true)}
                          className="shrink-0 p-1 bg-white rounded-lg border border-slate-200 hover:border-[#00367C] cursor-pointer"
                          title="Agrandir le QR code"
                        >
                          <img
                            src={previewQrUrl}
                            alt="QR code synchronisé"
                            className="w-12 h-12 object-contain"
                          />
                        </button>
                      )}
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold text-[#00367C]">
                          QR code synchronisé avec l’URL manuelle
                        </div>
                        <div className="text-[10px] font-mono text-slate-600 truncate max-w-[240px]">
                          {previewQrPayload}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setShowQrZoomModal(true)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-md bg-white border border-[#BFDBFE] text-[#00367C] hover:bg-blue-50 cursor-pointer"
                      >
                        <Eye className="w-3 h-3" />
                        <span>Visualiser</span>
                      </button>
                      {previewQrUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            triggerPngDownload(
                              previewQrUrl,
                              `QR_${sanitizeFileNameSegment(
                                previewParticipant.matricule && previewParticipant.matricule !== '—'
                                  ? `${previewParticipant.matricule}_${previewParticipant.nomPrenoms}`
                                  : previewParticipant.nomPrenoms,
                              )}.png`,
                            )
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-md bg-white border border-[#BFDBFE] text-[#00367C] hover:bg-blue-50 cursor-pointer"
                        >
                          <Download className="w-3 h-3" />
                          <span>QR (.png)</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setQrRegenKey((k) => k + 1);
                          setUrlActionFeedback({
                            type: 'success',
                            message: 'QR code régénéré à partir de l’URL exacte.',
                          });
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-md bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Régénérer</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setQrVerifyModalCertId(effectiveCertId)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md bg-[#FFD100] text-[#00367C] hover:bg-[#e6bd00] cursor-pointer"
                      >
                        <Lock className="w-3 h-3" />
                        <span>Tester /verify</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 space-y-3">
              {/* Session selector for filtering & ZIP grouping */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="cert-session-select" className="text-xs font-semibold text-[#00367C]">
                    Filtrer &amp; classer par session de formation ({availableSessions.length} session{availableSessions.length > 1 ? 's' : ''})
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={onlyPresent}
                      onChange={(e) => {
                        setOnlyPresent(e.target.checked);
                        setSelectedKeys(new Set());
                      }}
                      className="rounded border-slate-300 text-[#00367C]"
                    />
                    <span>Présents uniquement</span>
                  </label>
                </div>
                <select
                  id="cert-session-select"
                  value={selectedSessionId}
                  onChange={(e) => handleSessionChange(e.target.value)}
                  className="w-full text-xs bg-white border border-slate-300 rounded-md px-2.5 py-2 text-slate-900 focus-visible:outline-2 focus-visible:outline-[#00367C]"
                >
                  <option value="ALL">
                    Toutes les sessions ({presentFilteredParticipants.length} participants · classés par dossier session en ZIP)
                  </option>
                  {availableSessions.map((s) => (
                    <option key={s.sessionId} value={s.sessionId}>
                      {s.sessionId} · {s.moduleLabel} · {s.dateDebut}
                      {s.lieu && s.lieu !== '—' ? ` · ${s.lieu}` : ''} ({s.count})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-600 flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-[#00367C]" />
                  <span>
                    <strong>{selectedKeys.size}</strong> / {activeParticipantsList.length} sélectionné(s)
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {importedParticipants.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setImportedParticipants([]);
                        setSelectedSessionId('ALL');
                        setSelectedKeys(new Set());
                        setImportNotice(null);
                      }}
                      className="px-2.5 py-2 text-xs text-slate-600 hover:text-rose-600 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                    >
                      Réinitialiser
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={
                      isGenerating ||
                      (selectedKeys.size === 0 && selectedSessionId === 'ALL')
                    }
                    onClick={downloadCertificatesZip}
                    title="Télécharger les certificats PDF aplatis classés par dossier de session dans un fichier .zip"
                    className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#FFD100] hover:bg-[#e6bd00] disabled:opacity-45 text-[#00367C] font-bold text-xs rounded-lg shadow-xs transition-colors cursor-pointer"
                  >
                    <FolderArchive className="w-3.5 h-3.5" />
                    <span>
                      {zipProgress
                        ? `ZIP ${zipProgress.current}/${zipProgress.total}...`
                        : selectedSessionId !== 'ALL' && selectedKeys.size === 0
                          ? `Télécharger session ${selectedSessionId} (.zip)`
                          : 'Télécharger .ZIP (par session)'}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={selectedKeys.size === 0 || isGenerating}
                    onClick={downloadSelectedCertificates}
                    className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#00367C] hover:bg-[#00285e] disabled:opacity-45 text-white font-semibold text-xs rounded-lg shadow-xs transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-[#FFD100]" />
                    <span>
                      {isGenerating && !zipProgress
                        ? 'Génération PDF aplati...'
                        : `Télécharger ${selectedKeys.size} PDF aplati`}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Local Windows / OneDrive Folder Automatic Archival Panel (CERTIFICAT) */}
          <LocalFolderSyncPanel
            title="Enregistrement automatique des certificats PDF (Windows / OneDrive)"
            defaultTargetPath="D:\Utilisateurs\rico\OneDrive - Axian Group\HSSES TELMA - CERTIFICAT"
            apiBasePath="/api/local-folder"
            unitLabel="certificat(s)"
            defaultGroupBySessionFolder={true}
            status={localFolderStatus}
            dirHandle={localDirHandle}
            dirPermissionGranted={localDirGranted}
            bridgeActive={localBridgeActive}
            bridgeTargetPath={localBridgePath}
            totalParticipantsCount={activeParticipantsList.length}
            selectedCount={selectedKeys.size}
            isSyncing={isSyncingLocal}
            syncProgress={localSyncProgress}
            syncNotice={localSyncNotice}
            onDirectoryHandleChanged={(handle, granted) => {
              setLocalDirHandle(handle);
              setLocalDirGranted(granted);
            }}
            onRefreshBridge={refreshLocalBridge}
            onRefreshStatus={refreshLocalFolderStatus}
            onSyncAllLocal={() =>
              void syncTargetsToLocalFolder(
                activeParticipantsList.map((p, idx) => ({ p, idx })),
              )
            }
            onSyncSelectedLocal={() =>
              void syncTargetsToLocalFolder(
                activeParticipantsList
                  .map((p, idx) => ({ p, idx, key: getParticipantKey(p, idx) }))
                  .filter((item) => selectedKeys.has(item.key))
                  .map(({ p, idx }) => ({ p, idx })),
              )
            }
          />

          {/* Local Windows / OneDrive Folder Automatic Archival Panel (QR CODE - Fiches Attestation) */}
          <LocalFolderSyncPanel
            title="Enregistrement automatique — Fiches Attestation / QR Code (Windows / OneDrive)"
            defaultTargetPath="D:\Utilisateurs\rico\OneDrive - Axian Group\HSSES TELMA - QR CODE"
            apiBasePath="/api/local-qr-folder"
            handleStorageKey={QR_CARD_HANDLE_KEY}
            unitLabel="fiche(s) QR Code"
            autoSyncLabel="Enregistrer automatiquement la fiche Attestation / QR Code à chaque génération ou sauvegarde"
            syncAllButtonLabel={`Enregistrer toutes les fiches QR Code (${activeParticipantsList.length})`}
            defaultGroupBySessionFolder={false}
            status={qrLocalFolderStatus}
            dirHandle={qrLocalDirHandle}
            dirPermissionGranted={qrLocalDirGranted}
            bridgeActive={localBridgeActive && Boolean(qrBridgePath)}
            bridgeTargetPath={qrBridgePath}
            totalParticipantsCount={activeParticipantsList.length}
            selectedCount={selectedKeys.size}
            isSyncing={isSyncingQrLocal}
            syncProgress={qrLocalSyncProgress}
            syncNotice={qrLocalSyncNotice}
            onDirectoryHandleChanged={(handle, granted) => {
              setQrLocalDirHandle(handle);
              setQrLocalDirGranted(granted);
            }}
            onRefreshBridge={refreshLocalBridge}
            onRefreshStatus={refreshQrLocalFolderStatus}
            onSyncAllLocal={() =>
              void syncQrCardTargetsToLocalFolder(
                activeParticipantsList.map((p, idx) => ({ p, idx })),
              )
            }
            onSyncSelectedLocal={() =>
              void syncQrCardTargetsToLocalFolder(
                activeParticipantsList
                  .map((p, idx) => ({ p, idx, key: getParticipantKey(p, idx) }))
                  .filter((item) => selectedKeys.has(item.key))
                  .map(({ p, idx }) => ({ p, idx })),
              )
            }
          />

          {/* Participants Table */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
            <div className="px-4 py-3 bg-[#F4F7FC] border-b border-slate-200 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-bold text-[#00367C]">
                  Participants ({activeParticipantsList.length})
                  {selectedSessionId !== 'ALL' && (
                    <span className="ml-1.5 px-1.5 py-0.5 rounded bg-[#00367C] text-[#FFD100] font-mono text-[10px]">
                      {selectedSessionId}
                    </span>
                  )}
                </h2>
                <p className="text-[11px] text-slate-500">
                  Cliquez sur une ligne pour afficher son aperçu exact à droite
                </p>
              </div>
              <button
                type="button"
                onClick={toggleSelectAll}
                className="px-2.5 py-1 text-[11px] font-semibold text-[#00367C] bg-white hover:bg-blue-50 border border-[#BFDBFE] rounded-md transition-colors cursor-pointer"
              >
                {selectedKeys.size === activeParticipantsList.length && activeParticipantsList.length > 0
                  ? 'Tout décocher'
                  : 'Tout cocher'}
              </button>
            </div>

            {activeParticipantsList.length === 0 ? (
              <div className="p-8 text-center text-slate-500 text-xs">
                Aucun participant disponible. Importez un fichier Excel pour commencer.
              </div>
            ) : (
              <div className="overflow-x-auto max-h-[430px] overflow-y-auto">
                <table className="w-full text-xs border-collapse">
                  <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2 px-3 text-left w-8">
                        <input
                          type="checkbox"
                          checked={
                            selectedKeys.size === activeParticipantsList.length &&
                            activeParticipantsList.length > 0
                          }
                          onChange={toggleSelectAll}
                          className="rounded border-slate-300 text-[#00367C]"
                        />
                      </th>
                      <th className="py-2 px-2 text-left font-medium">Session</th>
                      <th className="py-2 px-2 text-left font-medium">Matricule</th>
                      <th className="py-2 px-2 text-left font-medium">Nom & Prénoms</th>
                      <th className="py-2 px-2 text-left font-medium">Fonction</th>
                      <th className="py-2 px-2 text-center font-medium">Moyenne / Élig.</th>
                      <th className="py-2 px-3 text-right font-medium">PDF</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeParticipantsList.map((p, idx) => {
                      const key = getParticipantKey(p, idx);
                      const isChecked = selectedKeys.has(key);
                      const isPreviewed =
                        previewParticipant.nomPrenoms === p.nomPrenoms &&
                        previewParticipant.matricule === p.matricule &&
                        previewParticipant.sessionId === p.sessionId;
                      const elig = getParticipantEligibility(p);
                      const modCodeForRow =
                        resolveModuleCodeFromLabel(p.moduleLabel) || selectedModuleCode;
                      const modTitleForRow = p.moduleLabel
                        ? resolveCertificateSyllabusData(modCodeForRow, p.moduleLabel).displayTitle
                        : syllabusData.displayTitle;
                      const dInfoForRow = buildCertificateDateInfo(
                        p.dateFormation && p.dateFormation !== '—' ? p.dateFormation : dateDebut,
                        p.dateFin && p.dateFin !== '—' ? p.dateFin : dateFin,
                        p.lieuFormation && p.lieuFormation !== '—' ? p.lieuFormation : lieuText,
                        syllabusData.validityYears,
                      );
                      const rowFallbackCid = buildLocalFallbackCertId(p, dInfoForRow.dateDelivrance);
                      const exactRegistryMatch =
                        registryById[rowFallbackCid] ||
                        registryList.find((r) => {
                          const sameSession =
                            !p.sessionId ||
                            !r.sessionId ||
                            r.sessionId.toUpperCase() === p.sessionId.toUpperCase();
                          const sameMat =
                            Boolean(p.matricule && p.matricule !== '—') &&
                            r.matricule === p.matricule;
                          const sameName =
                            r.nomPrenoms.toLowerCase() === p.nomPrenoms.toLowerCase();
                          const sameModule =
                            r.formation.toLowerCase() === modTitleForRow.toLowerCase();
                          return sameSession && (sameMat || (sameName && sameModule));
                        });
                      const rowCertId = exactRegistryMatch?.certId || rowFallbackCid;
                      const matchesSessionAndPerson = (r: {
                        certId?: string;
                        sessionId?: string;
                        matricule?: string;
                        nomPrenoms?: string;
                      }) => {
                        if (r.certId && r.certId === rowCertId) return true;
                        const sameSession =
                          !p.sessionId ||
                          !r.sessionId ||
                          r.sessionId.toUpperCase() === p.sessionId.toUpperCase();
                        return (
                          sameSession &&
                          (r.nomPrenoms || '').toLowerCase() === p.nomPrenoms.toLowerCase() &&
                          (r.matricule === (p.matricule || '—') || !p.matricule)
                        );
                      };
                      const syncedRec = Object.values(sharepointStatus?.syncRecords || {}).find(
                        (r) => r.status === 'synced' && matchesSessionAndPerson(r),
                      );
                      const localRec = Object.values(localFolderStatus?.syncRecords || {}).find(
                        (r) => r.status === 'synced' && matchesSessionAndPerson(r),
                      );
                      const qrLocalRec = Object.values(qrLocalFolderStatus?.syncRecords || {}).find(
                        (r) => r.status === 'synced' && matchesSessionAndPerson(r),
                      );
                      const spQrLink =
                        exactRegistryMatch?.qrCardSharepointUrl ||
                        exactRegistryMatch?.sharepointCertUrl;

                      return (
                        <tr
                          key={key}
                          onClick={() => setPreviewKey(key)}
                          className={`cursor-pointer transition-colors ${
                            isPreviewed ? 'bg-blue-50/80' : 'hover:bg-slate-50'
                          }`}
                        >
                          <td
                            className="py-2 px-3"
                            onClick={(ev) => {
                              ev.stopPropagation();
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleSelectOne(key)}
                              className="rounded border-slate-300 text-[#00367C]"
                            />
                          </td>
                          <td className="py-2 px-2 font-mono text-[10px] text-[#00367C] font-semibold whitespace-nowrap">
                            {p.sessionId || '—'}
                          </td>
                          <td className="py-2 px-2 font-mono text-[11px] text-slate-600">
                            {p.matricule || '—'}
                          </td>
                          <td className="py-2 px-2 font-semibold text-[#00367C]">
                            {p.nomPrenoms}
                          </td>
                          <td className="py-2 px-2 text-slate-600 text-[11px]">
                            {expandFonctionAbbreviation(p.fonction) || 'Collaborateur'}
                          </td>
                          <td className="py-2 px-2 text-center whitespace-nowrap">
                            <span
                              title={elig.reason}
                              className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                                elig.eligible
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                  : 'bg-rose-50 border-rose-200 text-rose-800'
                              }`}
                            >
                              {elig.moyenneDisplay || elig.badgeLabel}
                            </span>
                          </td>
                          <td
                            className="py-2 px-3 text-right"
                            onClick={(ev) => {
                              ev.stopPropagation();
                            }}
                          >
                            <div className="inline-flex items-center gap-1.5 justify-end">
                              {spQrLink && (
                                <a
                                  href={spQrLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title={`Lien SharePoint associé (${exactRegistryMatch?.qrCardFileName || 'Attestation QR'})`}
                                  className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-sky-50 border border-sky-200 text-[#00367C] hover:bg-sky-100"
                                >
                                  Lien SP ✓
                                </a>
                              )}
                              {qrLocalRec && (
                                <span
                                  title={`Fiche Attestation / QR Code enregistrée (${qrLocalRec.localRelativePath}) le ${qrLocalRec.savedAtDisplay}`}
                                  className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-[#FFFBEB] border border-[#FCD34D] text-[#00367C]"
                                >
                                  QR ✓
                                </span>
                              )}
                              {localRec && (
                                <span
                                  title={`Enregistré dans le dossier local (${localRec.localRelativePath}) le ${localRec.savedAtDisplay}`}
                                  className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-blue-50 border border-blue-200 text-[#00367C]"
                                >
                                  Local ✓
                                </span>
                              )}
                              {syncedRec &&
                                (syncedRec.webUrl ? (
                                  <a
                                    href={syncedRec.webUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title={`Enregistré sur SharePoint le ${syncedRec.syncedAtDisplay}`}
                                    className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-emerald-50 border border-emerald-200 text-emerald-700 hover:bg-emerald-100"
                                  >
                                    SP ✓
                                  </a>
                                ) : (
                                  <span
                                    title={`Enregistré sur SharePoint le ${syncedRec.syncedAtDisplay}`}
                                    className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-emerald-50 border border-emerald-200 text-emerald-700"
                                  >
                                    SP ✓
                                  </span>
                                ))}
                              <button
                                type="button"
                                disabled={isGenerating || !elig.eligible}
                                title={
                                  elig.eligible
                                    ? 'Télécharger le certificat PDF'
                                    : `Bloqué : ${elig.reason}`
                                }
                                onClick={() => downloadOneCertificate(p, idx)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#00367C] bg-white hover:bg-blue-50 disabled:opacity-45 disabled:cursor-not-allowed border border-[#BFDBFE] rounded-md transition-colors cursor-pointer"
                              >
                                <Download className="w-3 h-3 text-[#FFD100]" />
                                <span>{elig.eligible ? 'PDF' : 'Bloqué'}</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Exact Live Visual Preview (Page 1 & Page 2) */}
        <div className="xl:col-span-6 space-y-3">
          <div className="bg-white rounded-xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2 shadow-xs">
            <div className="flex items-center gap-2 text-xs font-bold text-[#00367C]">
              <Eye className="w-4 h-4" />
              <span>Aperçu exact en temps réel (PDF A4 aplati)</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setQrVerifyModalCertId(effectiveCertId)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-[#FFD100] bg-[#FFFBEB] hover:bg-[#FEF3C7] text-[#00367C] transition-colors cursor-pointer"
                title="Tester l'interface de vérification sécurisée au scan du QR code"
              >
                <QrCode className="w-3.5 h-3.5 text-[#00367C]" />
                <span>Aperçu scan QR</span>
              </button>
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
                <button
                  type="button"
                  onClick={() => setPreviewPage('both')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    previewPage === 'both'
                      ? 'bg-[#00367C] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Les 2 pages
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewPage(1)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    previewPage === 1
                      ? 'bg-[#00367C] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Page 1 · Attestation
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewPage(2)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    previewPage === 2
                      ? 'bg-[#00367C] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Page 2 · Annexe
                </button>
              </div>
            </div>
          </div>

          {/* Exact A4 Portrait Preview Canvas */}
          <div className="bg-slate-200/70 p-3 sm:p-5 rounded-xl border border-slate-300 flex flex-col items-center gap-5">
            {(previewPage === 'both' || previewPage === 1) && (
              <div
                className="relative shadow-lg w-full max-w-[560px] aspect-[210/297] overflow-hidden select-none"
                style={{
                  backgroundColor: design.backgroundHex || '#FFFFFF',
                  color: design.navyHex,
                  containerType: 'inline-size',
                  fontFamily: previewFontCss,
                }}
              >
                {design.showWatermarkGrid && (
                  <div
                    className="absolute inset-0 pointer-events-none flex flex-wrap items-center justify-center gap-8 opacity-[0.045] overflow-hidden"
                    style={{ transform: 'rotate(-28deg) scale(1.3)' }}
                  >
                    {Array.from({ length: 18 }).map((_, idx) => (
                      <span
                        key={idx}
                        className="font-bold whitespace-nowrap"
                        style={{ fontSize: '2.3cqw', color: design.navyHex }}
                      >
                        YAS MADAGASCAR · QHSSES
                      </span>
                    ))}
                  </div>
                )}

                {design.borderStyle === 'yas_l_bars' && (
                  <>
                    <div
                      className="absolute pointer-events-none"
                      style={{
                        top: '1.35%',
                        left: '2.62%',
                        width: '34.52%',
                        height: '24.41%',
                        borderTop: `0.74cqw solid ${design.yellowHex}`,
                        borderLeft: `0.74cqw solid ${design.yellowHex}`,
                      }}
                    />
                    <div
                      className="absolute pointer-events-none"
                      style={{
                        bottom: '2.02%',
                        right: '2.62%',
                        width: '34.52%',
                        height: '24.58%',
                        borderBottom: `0.74cqw solid ${design.yellowHex}`,
                        borderRight: `0.74cqw solid ${design.yellowHex}`,
                      }}
                    />
                  </>
                )}
                {design.borderStyle === 'full_frame' && (
                  <div
                    className="absolute pointer-events-none"
                    style={{
                      inset: '2.8%',
                      border: `0.74cqw solid ${design.yellowHex}`,
                    }}
                  />
                )}
                {design.borderStyle === 'double_gold' && (
                  <>
                    <div
                      className="absolute pointer-events-none"
                      style={{
                        inset: '2.6%',
                        border: `0.74cqw solid ${design.yellowHex}`,
                      }}
                    />
                    <div
                      className="absolute pointer-events-none"
                      style={{
                        inset: '4.1%',
                        border: `0.24cqw solid ${design.navyHex}`,
                      }}
                    />
                  </>
                )}

                {/* Top-right N°: */}
                <div
                  className="absolute text-right font-normal leading-none"
                  style={{
                    top: '3.70%',
                    right: '10.48%',
                    fontSize: '1.68cqw',
                    color: design.navyHex,
                  }}
                >
                  {previewOpts.numeroCertificat ? `N°: ${previewOpts.numeroCertificat}` : 'N°:'}
                </div>

                {/* YAS Logo */}
                <img
                  src="/assets/aistudio/image_e9907d29.png"
                  alt="Logo Yas"
                  className="absolute -translate-x-1/2 object-contain"
                  style={{
                    left: `${50 + logoOffsetXPct}%`,
                    top: `${4.55 + logoOffsetYPct}%`,
                    width: `${(design.logoWidthMm / 210) * 100}%`,
                    height: 'auto',
                  }}
                />

                {/* Title */}
                <div
                  className="absolute left-0 right-0 text-center font-bold italic leading-none"
                  style={{
                    top: '15.32%',
                    fontSize: `${(design.titleFontSizePt / 22) * 3.7}cqw`,
                    color: design.navyHex,
                  }}
                >
                  ATTESTATION DE FORMATION
                </div>

                {/* attribuée à */}
                <div
                  className="absolute left-0 right-0 text-center font-bold leading-none"
                  style={{
                    top: '22.15%',
                    fontSize: '1.68cqw',
                    color: design.navyHex,
                  }}
                >
                  attribuée à
                </div>

                {/* Participant Name */}
                <div
                  className="absolute text-center font-bold italic"
                  style={{
                    top: `${(previewNameLines.length > 1 ? 28.55 : 30.25) + nameOffsetYPct}%`,
                    left: '18.81%',
                    width: '62.38%',
                    fontSize: `${(design.nameFontSizePt / 20) * 3.36}cqw`,
                    lineHeight: '1.35',
                    color: design.navyHex,
                  }}
                >
                  {previewNameLines.map((line, i) => (
                    <div key={i}>{line}</div>
                  ))}
                </div>

                {/* Participant Name Underline */}
                <div
                  className="absolute"
                  style={{
                    top: `${(previewNameLines.length > 1 ? 35.19 : 33.67) + nameOffsetYPct}%`,
                    left: '18.81%',
                    width: '62.38%',
                    height: '0.22cqw',
                    backgroundColor: design.navyHex,
                  }}
                />

                {/* Fonction */}
                <div
                  className="absolute left-0 right-0 px-[10%] text-center font-bold leading-none"
                  style={{
                    top: `${40.9 + nameOffsetYPct}%`,
                    fontSize: '1.76cqw',
                    color: design.navyHex,
                  }}
                >
                  Fonction : {expandFonctionAbbreviation(previewParticipant.fonction) || 'Collaborateur Yas Madagascar'}
                </div>

                {/* Participation + Module + Date & Location block */}
                <div
                  className="absolute left-0 right-0 flex flex-col items-center text-center"
                  style={{
                    top: `${52.1 + moduleOffsetYPct}%`,
                    paddingLeft: '8.57%',
                    paddingRight: '8.57%',
                  }}
                >
                  <div
                    className="font-bold leading-none"
                    style={{
                      fontSize: '1.60cqw',
                      color: design.navyHex,
                    }}
                  >
                    {design.customSubtitle || 'pour sa participation réussie à la session de formation'}
                  </div>

                  <div
                    className="font-bold italic uppercase"
                    style={{
                      marginTop: '3.40cqw',
                      fontSize: `${(design.moduleFontSizePt / 18.5) * 3.11}cqw`,
                      lineHeight: '1.22',
                      color: design.lightBlueHex,
                    }}
                  >
                    {syllabusData.displayTitle}
                  </div>

                  <div
                    className="font-bold leading-none"
                    style={{
                      marginTop: `${Math.max(1.2, dateMarginTopCqw)}cqw`,
                      fontSize: '1.60cqw',
                      color: design.navyHex,
                    }}
                  >
                    {previewDateInfo.sentence}
                  </div>
                </div>

                {/* Left Signature */}
                <img
                  src="/assets/aistudio/sig_natacha.png"
                  alt="Signature Natacha Azarhoussen"
                  className="absolute -translate-x-1/2 object-contain pointer-events-none"
                  style={{
                    left: `${leftSigCenterPct}%`,
                    bottom: `${sigBottomPct}%`,
                    width: '29.52%',
                    height: 'auto',
                  }}
                />
                <div
                  className="absolute"
                  style={{
                    top: `${sigTopPct}%`,
                    left: `${leftSigCenterPct - 16.19}%`,
                    width: '32.38%',
                    height: '0.20cqw',
                    backgroundColor: design.navyHex,
                  }}
                />
                <div
                  className="absolute -translate-x-1/2 text-center font-bold italic whitespace-nowrap leading-none"
                  style={{
                    left: `${leftSigCenterPct}%`,
                    top: `${sigTopPct + 1}%`,
                    fontSize: '1.68cqw',
                    color: design.navyHex,
                  }}
                >
                  Natacha AZARHOUSSEN
                </div>
                <div
                  className="absolute -translate-x-1/2 text-center italic whitespace-nowrap leading-none"
                  style={{
                    left: `${leftSigCenterPct}%`,
                    top: `${sigTopPct + 2.85}%`,
                    fontSize: '1.51cqw',
                    color: design.navyHex,
                  }}
                >
                  Directeur QHSSES
                </div>

                {/* Right Signature */}
                <img
                  src="/assets/aistudio/sig_rico.png"
                  alt="Signature Rico Rakotoarison"
                  className="absolute -translate-x-1/2 object-contain pointer-events-none"
                  style={{
                    left: `${rightSigCenterPct}%`,
                    bottom: `${sigBottomPct}%`,
                    width: '25.71%',
                    height: 'auto',
                  }}
                />
                <div
                  className="absolute"
                  style={{
                    top: `${sigTopPct}%`,
                    left: `${rightSigCenterPct - 16.19}%`,
                    width: '32.38%',
                    height: '0.20cqw',
                    backgroundColor: design.navyHex,
                  }}
                />
                <div
                  className="absolute -translate-x-1/2 text-center font-bold italic whitespace-nowrap leading-none"
                  style={{
                    left: `${rightSigCenterPct}%`,
                    top: `${sigTopPct + 1}%`,
                    fontSize: '1.68cqw',
                    color: design.navyHex,
                  }}
                >
                  Rico RAKOTOARISON
                </div>
                <div
                  className="absolute -translate-x-1/2 text-center italic whitespace-nowrap leading-none"
                  style={{
                    left: `${rightSigCenterPct}%`,
                    top: `${sigTopPct + 2.85}%`,
                    fontSize: '1.51cqw',
                    color: design.navyHex,
                  }}
                >
                  Formateur interne HSE
                </div>

                {design.showVerificationSeal && (
                  <div
                    className="absolute rounded px-1.5 py-1 border bg-[#F4F7FC] text-left font-mono"
                    style={{
                      left: '5.5%',
                      bottom: '3.6%',
                      borderColor: design.navyHex,
                      color: design.navyHex,
                      fontSize: '1.05cqw',
                    }}
                  >
                    <div className="font-bold">CERTIFICAT SÉCURISÉ · YAS</div>
                    <div>ID: {effectiveCertId}</div>
                  </div>
                )}

                {/* Issuance & Validity Footer */}
                <div
                  className="absolute left-0 right-0 text-center font-normal whitespace-nowrap leading-none"
                  style={{
                    top: '86.65%',
                    fontSize: '1.34cqw',
                    color: design.navyHex,
                  }}
                >
                  Date de délivrance : le {previewDateInfo.dateDelivrance} &nbsp;&nbsp;-&nbsp;&nbsp; Date de validité* :{' '}
                  {previewDateInfo.dateValidite}
                </div>
                <div
                  className="absolute left-0 right-0 text-center italic whitespace-nowrap leading-none"
                  style={{
                    top: '88.35%',
                    fontSize: '1.21cqw',
                    color: design.navyHex,
                  }}
                >
                  {design.footerLegalNote ||
                    '*Sous réserve du maintien des compétences et des recyclages prévus par Yas Madagascar'}
                </div>

                {/* Enlarged QR Code or URL required prompt (§2) */}
                {previewQrUrl ? (
                  <button
                    type="button"
                    onClick={() => setQrVerifyModalCertId(effectiveCertId)}
                    title="Cliquer pour tester la vérification sécurisée par mot de passe"
                    className="absolute cursor-pointer transition-transform hover:scale-105"
                    style={{
                      bottom: '3.20%',
                      right: '4.29%',
                      width: '14.29%',
                    }}
                  >
                    <img
                      src={previewQrUrl}
                      alt="QR Code certificat Yas"
                      className="w-full h-auto object-contain"
                    />
                  </button>
                ) : (
                  <div
                    className="absolute border border-dashed border-amber-400 bg-amber-50/80 rounded flex items-center justify-center text-center p-1"
                    style={{
                      bottom: '3.20%',
                      right: '4.29%',
                      width: '14.29%',
                      aspectRatio: '1 / 1',
                      fontSize: '1.1cqw',
                      color: '#92400E',
                    }}
                  >
                    URL requise pour QR
                  </div>
                )}
              </div>
            )}

            {(previewPage === 'both' || previewPage === 2) && (
              <div
                className="relative shadow-lg w-full max-w-[560px] aspect-[210/297] overflow-hidden select-none px-[6%] py-[6%] flex flex-col justify-between"
                style={{
                  backgroundColor: design.backgroundHex || '#FFFFFF',
                  color: design.navyHex,
                  containerType: 'inline-size',
                  fontFamily: previewFontCss,
                }}
              >
                <div>
                  <div className="flex items-start justify-between gap-4">
                    <h2
                      className="font-bold italic tracking-wide pt-2"
                      style={{ fontSize: '3.9cqw' }}
                    >
                      ANNEXE À L’ATTESTATION
                    </h2>
                    <img
                      src="/assets/aistudio/image_e9907d29.png"
                      alt="Logo Yas"
                      className="object-contain shrink-0"
                      style={{ width: '11.4%', height: 'auto' }}
                    />
                  </div>

                  <div
                    className="mt-4 pb-1 flex items-center justify-between gap-2 font-bold"
                    style={{
                      borderBottom: `1.5px solid ${design.navyHex}`,
                      fontSize: '1.95cqw',
                    }}
                  >
                    <span>Formation : {syllabusData.displayTitle}</span>
                    <span className="shrink-0">Durée : {dureeText}</span>
                  </div>

                  {/* Section 1 */}
                  <div className="mt-5 flex items-start gap-2.5">
                    <svg className="w-[4.8cqw] h-[4.8cqw] shrink-0 -mt-0.5" viewBox="0 0 32 32" fill="none">
                      <circle cx="15" cy="16" r="11" stroke={design.yellowHex} strokeWidth="1.4" />
                      <circle cx="15" cy="16" r="7" stroke={design.yellowHex} strokeWidth="1.4" />
                      <circle cx="15" cy="16" r="3" stroke={design.yellowHex} strokeWidth="1.4" />
                      <path d="M16 15L27 4M23 4H27V8" stroke={design.yellowHex} strokeWidth="1.5" />
                    </svg>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-bold italic" style={{ fontSize: '2.55cqw' }}>
                        OBJECTIF DE LA FORMATION
                      </h3>
                      <p className="font-bold mt-1.5" style={{ fontSize: '1.72cqw' }}>
                        À l’issue de cette formation, le participant est capable de :
                      </p>
                      <ul className="mt-1 space-y-1 pl-1.5" style={{ fontSize: '1.46cqw' }}>
                        {syllabusData.objectives.map((pt, i) => (
                          <li key={i} className="flex items-center gap-1.5 whitespace-nowrap">
                            <span>•</span>
                            <span>{pt}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* Section 2 */}
                  <div className="mt-5 flex items-start gap-2.5">
                    <svg className="w-[4.8cqw] h-[4.8cqw] shrink-0 -mt-0.5" viewBox="0 0 32 32" fill="none">
                      <circle cx="16" cy="16" r="11" stroke={design.yellowHex} strokeWidth="1.4" />
                      <rect x="10.5" y="10" width="8.5" height="12" stroke={design.yellowHex} strokeWidth="1.3" />
                      <path d="M12.5 13.5H17M12.5 16H16M12.5 18.5H15.5M17.5 17.5L21.5 13.5" stroke={design.yellowHex} strokeWidth="1.2" strokeLinecap="round" />
                    </svg>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-bold italic" style={{ fontSize: '2.55cqw' }}>
                        CONTENU / PROGRAMME
                      </h3>
                      <div className="mt-2 grid grid-cols-2 gap-3 pl-1.5" style={{ fontSize: '1.42cqw' }}>
                        <ul className="space-y-1 min-w-0">
                          {syllabusData.programLeft.map((pt, i) => (
                            <li key={i} className="flex items-center gap-1.5 whitespace-nowrap">
                              <span>•</span>
                              <span>{pt}</span>
                            </li>
                          ))}
                        </ul>
                        <ul className="space-y-1 min-w-0">
                          {syllabusData.programRight.map((pt, i) => (
                            <li key={i} className="flex items-center gap-1.5 whitespace-nowrap">
                              <span>•</span>
                              <span>{pt}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>

                  {/* Section 3 */}
                  <div className="mt-5 flex items-start gap-2.5">
                    <svg className="w-[4.8cqw] h-[4.8cqw] shrink-0 -mt-0.5" viewBox="0 0 32 32" fill="none">
                      <circle cx="16" cy="16" r="11" stroke={design.yellowHex} strokeWidth="1.4" />
                      <path
                        d="M11 16.5L14.5 20L21.5 12"
                        stroke={design.yellowHex}
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-bold italic" style={{ fontSize: '2.55cqw' }}>
                        VALIDATION DES ACQUIS
                      </h3>
                      <div className="mt-2 grid grid-cols-2 gap-3 items-center pl-1.5" style={{ fontSize: '1.42cqw' }}>
                        <ul className="space-y-1 min-w-0">
                          {syllabusData.validationItems.map((pt, i) => (
                            <li key={i} className="flex items-center gap-1.5 whitespace-nowrap">
                              <span>•</span>
                              <span>{pt}</span>
                            </li>
                          ))}
                        </ul>
                        <div className="flex items-center gap-2 font-bold whitespace-nowrap" style={{ fontSize: '1.7cqw' }}>
                          <svg className="w-[3.4cqw] h-[3.4cqw] shrink-0" viewBox="0 0 24 24" fill="none">
                            <circle cx="12" cy="12" r="9.5" stroke={CERTIFICATE_COLORS.badgeSlateHex} strokeWidth="1.5" />
                            <path
                              d="M8 12.5L10.8 15.2L16.2 9.5"
                              stroke={CERTIFICATE_COLORS.badgeSlateHex}
                              strokeWidth="1.6"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                          <span>Compétence validée</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Section 4 */}
                  <div className="mt-5 flex items-start gap-2.5">
                    <svg className="w-[4.8cqw] h-[4.8cqw] shrink-0 -mt-0.5" viewBox="0 0 32 32" fill="none">
                      <circle cx="16" cy="16" r="11" stroke={design.yellowHex} strokeWidth="1.4" />
                      <circle cx="13" cy="13.5" r="2.2" stroke={design.yellowHex} strokeWidth="1.2" />
                      <circle cx="19" cy="14" r="1.9" stroke={design.yellowHex} strokeWidth="1.2" />
                      <path
                        d="M9.5 21C9.5 18.8 11 17.5 13 17.5C15 17.5 16.5 18.8 16.5 21M16.5 21C16.5 19.2 17.7 18 19.3 18C20.9 18 22 19.2 22 21"
                        stroke={design.yellowHex}
                        strokeWidth="1.2"
                      />
                    </svg>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-bold italic" style={{ fontSize: '2.55cqw' }}>
                        MÉTHODES PÉDAGOGIQUES
                      </h3>
                      <div className="mt-2 grid grid-cols-2 gap-3 pl-1.5" style={{ fontSize: '1.42cqw' }}>
                        <ul className="space-y-1 min-w-0">
                          {syllabusData.methodsLeft.map((pt, i) => (
                            <li key={i} className="flex items-center gap-1.5 whitespace-nowrap">
                              <span>•</span>
                              <span>{pt}</span>
                            </li>
                          ))}
                        </ul>
                        <ul className="space-y-1 min-w-0">
                          {syllabusData.methodsRight.map((pt, i) => (
                            <li key={i} className="flex items-center gap-1.5 whitespace-nowrap">
                              <span>•</span>
                              <span>{pt}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="text-center" style={{ fontSize: '1.55cqw' }}>
                  Référence documentaire : QHSSES-FRM-021 - Version 1.0 - Juin 2026
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
      )}

      {/* Modal: Password-protected QR Code Scan Simulation */}
      {qrVerifyModalCertId && (
        <div
          className="fixed inset-0 z-50 bg-[#00367C]/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setQrVerifyModalCertId(null)}
        >
          <VerifyPageClient
            certId={qrVerifyModalCertId}
            onClose={() => setQrVerifyModalCertId(null)}
          />
        </div>
      )}

      {/* Modal: Zoomed Synchronized QR Code Viewer (§2) */}
      {showQrZoomModal && previewQrPayload && (
        <QrZoomModal
          title={`QR Code · ${previewParticipant.nomPrenoms}`}
          subtitle={`${syllabusData.displayTitle} · Réf. ${previewOpts.numeroCertificat || effectiveCertId}`}
          url={previewQrPayload}
          matricule={previewParticipant.matricule}
          nomPrenoms={previewParticipant.nomPrenoms}
          design={design}
          onClose={() => setShowQrZoomModal(false)}
        />
      )}

      {/* Modal: Manual Certificate Creation (§1, §6) */}
      {showNewCertModal && (
        <ManualCertificateModal
          initialCert={null}
          defaultFormation={syllabusData.displayTitle}
          defaultLieu={lieuText}
          onClose={() => setShowNewCertModal(false)}
          onSaved={(savedCert) => {
            setShowNewCertModal(false);
            setRegistryById((prev) => ({ ...prev, [savedCert.certId]: savedCert }));
            void refreshRegistry();
            setActiveSubTab('registry');
            setConfigNotice(`Certificat créé et enregistré pour ${savedCert.nomPrenoms}.`);
            setTimeout(() => setConfigNotice(null), 4000);
          }}
        />
      )}

      {/* Modal: Controlled Authorized Module-Syllabus Mapping Manager (§3) */}
      {showAuthRulesModal && (
        <AuthorizedSyllabusRulesModal
          modules={modules}
          syllabusCatalog={syllabusCatalog}
          currentMap={authorizedModuleSyllabi}
          isSaving={isSavingConfig}
          onClose={() => setShowAuthRulesModal(false)}
          onSave={handleSaveAuthorizedMap}
        />
      )}
    </div>
  );
};

interface AuthorizedSyllabusRulesModalProps {
  modules: ModuleRecord[];
  syllabusCatalog: SyllabusItem[];
  currentMap: Record<string, string[]>;
  isSaving: boolean;
  onClose: () => void;
  onSave: (nextMap: Record<string, string[]>) => void;
}

const AuthorizedSyllabusRulesModal: React.FC<AuthorizedSyllabusRulesModalProps> = ({
  modules,
  syllabusCatalog,
  currentMap,
  isSaving,
  onClose,
  onSave,
}) => {
  const [draftMap, setDraftMap] = useState<Record<string, string[]>>(() => {
    const init: Record<string, string[]> = { ...DEFAULT_AUTH_MAP, ...currentMap };
    return init;
  });

  const moduleCodes = useMemo(() => {
    const set = new Set<string>(modules.map((m) => m.code));
    Object.keys(DEFAULT_AUTH_MAP).forEach((k) => set.add(k));
    return Array.from(set);
  }, [modules]);

  const toggleSyllabus = (modCode: string, sylTitle: string) => {
    setDraftMap((prev) => {
      const existing = prev[modCode] || [];
      const next = existing.includes(sylTitle)
        ? existing.filter((s) => s !== sylTitle)
        : [...existing, sylTitle];
      return { ...prev, [modCode]: next };
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-3xl w-full max-h-[85vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 bg-[#F4F7FC] border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-[#00367C]">
              Sélection maîtrisée des syllabus autorisés par module
            </h3>
            <p className="text-[11px] text-slate-500">
              Cochez uniquement les syllabus officiels autorisés pour chaque module afin d’éviter toute erreur lors de la délivrance des certificats.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4 text-xs">
          {moduleCodes.map((code) => {
            const modObj = modules.find((m) => m.code === code);
            const selectedForMod = draftMap[code] || [];
            return (
              <div key={code} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                <div className="font-bold text-[#00367C]">
                  <span className="font-mono px-1.5 py-0.5 rounded bg-[#EBF2FC] mr-2">
                    {code}
                  </span>
                  {modObj?.module || MODULE_CODE_TO_SYLLABUS[code] || code}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {syllabusCatalog.map((syl) => {
                    const checked = selectedForMod.includes(syl.Formation);
                    return (
                      <label
                        key={syl.Formation}
                        className={`flex items-center gap-2 p-2 rounded-lg border cursor-pointer transition-colors ${
                          checked
                            ? 'bg-white border-[#00367C] text-[#00367C] font-semibold'
                            : 'bg-white/60 border-slate-200 text-slate-600'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSyllabus(code, syl.Formation)}
                          className="rounded border-slate-300 text-[#00367C]"
                        />
                        <span className="truncate">{syl.Formation}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 rounded-lg cursor-pointer"
          >
            Annuler
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={() => onSave(draftMap)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#00367C] hover:bg-[#00285E] rounded-lg cursor-pointer"
          >
            <Save className="w-3.5 h-3.5 text-[#FFD100]" />
            <span>{isSaving ? 'Sauvegarde...' : 'Enregistrer les règles'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
