import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import {
  Award,
  BookOpen,
  Calendar,
  CalendarRange,
  ChartNoAxesColumn,
  ChevronDown,
  ClipboardList,
  Download,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Layers,
  LayoutDashboard,
  Loader2,
  LogOut,
  MapPin,
  Menu,
  Plus,
  Presentation,
  X,
} from 'lucide-react';
import { CertificatesView } from './components/CertificatesView';
import { LoginScreen } from './components/LoginScreen';
import { VerifyPageClient } from './components/VerifyPageClient';
import { SyllabusManagerView } from './components/SyllabusManagerView';
import { RegionalPlanningView } from './components/RegionalPlanningView';
import {
  apiFetch,
  fetchSessionState,
  logoutSession,
  registerUnauthorizedHandler,
} from './utils/apiClient';
import { setRuntimeSyllabi } from './utils/syllabusHelper';
import { exportDashboardToPptx } from './utils/pptxDashboardExporter';
import { RegionalCollaborator, RegionalPlannedSession } from './utils/regionalPlannerEngine';
import { SyllabusItem } from './types/report';
import {
  ComputedDashboardData,
  MONTHLY_DATA,
  ModuleCode,
  ModuleRecord,
  PLAN_STATUS_META,
  ParticipantEntry,
  PlanStatus,
  PlannedSession,
  REPORT_STATUS_META,
  ReportStatus,
  computeAbsenteismeRate,
  computeDashboardData,
  createDefaultPlannedSessions,
  downloadCSV,
  downloadWorkbookExcel,
  formatDateFR,
  formatDateTimeFR,
  formatNumberFR,
  getEntryReportStatus,
  getQuarterForMonth,
  getSessionEntryKind,
  normalizeParticipantEntry,
  resolveSessionTrajetHours,
} from './data/hse2026Data';
import { INITIAL_SESSION_ENTRIES } from './data/csvSessions2026';
import { ACTION_PLAN_STATUS_META, ActionPlanItem } from './data/actionPlan';
import { GOOGLE_MAPS_API_KEY } from './utils/googleMaps';
import { TrainingReport } from './types/report';
import {
  buildDashboardEntryPayloadFromReport,
  getAutoSyncFromReportEnabled,
  getOrCreateReportSyncId,
  loadActiveTrainingReportDraft,
  setAutoSyncFromReportEnabled,
} from './utils/reportToDashboardSync';
import { OverviewView } from './components/OverviewView';
import { ModuleDashboardView } from './components/ModuleDashboardView';
import { QuarterlyView } from './components/QuarterlyView';
import { MonthlyView } from './components/MonthlyView';
import { PlanningView } from './components/PlanningView';
import { HistoryAuditEventItem, HistoryView } from './components/HistoryView';
import { MethodologyView } from './components/MethodologyView';
import { TrainingReportApp } from './components/TrainingReportApp';
import { AddParticipantsModal } from './components/AddParticipantsModal';
import { EditObjectifModal } from './components/EditObjectifModal';
import { EditAxuModal } from './components/EditAxuModal';
import { AddModuleModal, NewModulePayload } from './components/AddModuleModal';
import {
  ConfirmDeleteHistoryModal,
  DeleteHistoryTarget,
} from './components/ConfirmDeleteHistoryModal';

type TabKey =
  | 'overview'
  | 'modules'
  | 'quarters'
  | 'monthly'
  | 'planning'
  | 'regional-planning'
  | 'history'
  | 'report'
  | 'syllabus'
  | 'certificates'
  | 'methodology';

const PREVIOUS_2026_STORAGE_KEY = 'hse_2026_participant_entries_v2_csv';
const CUSTOM_MODULES_STORAGE_KEY = 'hse_2026_custom_modules_v1';
const YEAR_STORAGE_KEY = 'hse_program_year_v1';

const getEntriesStorageKey = (year: number): string =>
  year === 2026
    ? 'hse_2026_participant_entries_v3_axu'
    : `hse_${year}_participant_entries_v1`;

const getObjectifStorageKey = (year: number): string =>
  year === 2026
    ? 'hse_2026_objectif_overrides_v1'
    : `hse_${year}_objectif_overrides_v1`;

const getAxuStorageKey = (year: number): string =>
  year === 2026
    ? 'hse_2026_axu_overrides_v1'
    : `hse_${year}_axu_overrides_v1`;

const getPlannedStorageKey = (year: number): string =>
  year === 2026
    ? 'hse_2026_planned_sessions_v1'
    : `hse_${year}_planned_sessions_v1`;

const getActionPlanStorageKey = (year: number): string =>
  year === 2026
    ? 'hse_2026_action_plan_v2'
    : `hse_${year}_action_plan_v2`;

function loadOverridesForYear(storageKey: string): Partial<Record<ModuleCode, number>> {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return parsed as Partial<Record<ModuleCode, number>>;
      }
    }
  } catch {
    // Ignore storage read error
  }
  return {};
}

function loadEntriesForYear(year: number): ParticipantEntry[] {
  try {
    const raw = window.localStorage.getItem(getEntriesStorageKey(year));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((item) => normalizeParticipantEntry(item, year));
      }
    }

    if (year === 2026) {
      const prevRaw = window.localStorage.getItem(PREVIOUS_2026_STORAGE_KEY);
      if (prevRaw) {
        const prevParsed = JSON.parse(prevRaw);
        if (Array.isArray(prevParsed)) {
          const savedStatusById = new Map<string, ReportStatus>();
          const customEntries: ParticipantEntry[] = [];
          for (const item of prevParsed) {
            if (!item || typeof item !== 'object') continue;
            const normalized = normalizeParticipantEntry(item, year);
            if (normalized.reportStatus) {
              savedStatusById.set(normalized.id, normalized.reportStatus);
            }
            if (!normalized.id.startsWith('csv-') && !normalized.id.startsWith('axu-')) {
              customEntries.push(normalized);
            }
          }
          const mergedInitial = INITIAL_SESSION_ENTRIES.map((entry) => {
            const preservedStatus = savedStatusById.get(entry.id);
            return preservedStatus
              ? normalizeParticipantEntry({ ...entry, reportStatus: preservedStatus }, year)
              : normalizeParticipantEntry(entry, year);
          });
          return [...customEntries, ...mergedInitial].sort((a, b) =>
            b.dateFormation.localeCompare(a.dateFormation),
          );
        }
      }
    }
  } catch {
    // Ignore storage read error
  }
  return year === 2026 ? INITIAL_SESSION_ENTRIES : [];
}

function loadPlannedForYear(year: number): PlannedSession[] {
  try {
    const raw = window.localStorage.getItem(getPlannedStorageKey(year));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed as PlannedSession[];
      }
    }
  } catch {
    // Ignore storage read error
  }
  return createDefaultPlannedSessions(year);
}

function loadActionPlanForYear(year: number): ActionPlanItem[] {
  try {
    const raw = window.localStorage.getItem(getActionPlanStorageKey(year));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed as ActionPlanItem[];
      }
    }
  } catch {
    // Ignore storage read error
  }
  return [];
}

export default function App() {
  const verifyCertId = useMemo(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const isVerifyPath =
      window.location.pathname === '/verify' || params.has('verify') || params.has('c');
    if (!isVerifyPath) return null;
    return (params.get('c') || params.get('num') || '').trim();
  }, []);

  const [authState, setAuthState] = useState<{
    checking: boolean;
    authenticated: boolean;
    operatorName: string;
  }>({
    checking: true,
    authenticated: false,
    operatorName: 'RAKOTOARISON Rico',
  });

  useEffect(() => {
    if (verifyCertId !== null) return;
    let active = true;
    registerUnauthorizedHandler(() => {
      if (!active) return;
      setAuthState((prev) => ({ ...prev, checking: false, authenticated: false }));
    });
    fetchSessionState()
      .then((res) => {
        if (!active) return;
        setAuthState({
          checking: false,
          authenticated: Boolean(res.authenticated),
          operatorName: res.operatorName || 'RAKOTOARISON Rico',
        });
      })
      .catch(() => {
        if (!active) return;
        setAuthState((prev) => ({ ...prev, checking: false, authenticated: false }));
      });
    return () => {
      active = false;
      registerUnauthorizedHandler(null);
    };
  }, [verifyCertId]);

  const handleLogout = useCallback(async () => {
    try {
      await logoutSession();
    } catch {
      // Ignore logout network glitch
    }
    setAuthState({
      checking: false,
      authenticated: false,
      operatorName: 'RAKOTOARISON Rico',
    });
  }, []);

  if (verifyCertId !== null) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#00367C] via-[#0A254D] to-[#00367C] flex items-center justify-center p-4">
        <VerifyPageClient certId={verifyCertId} />
      </div>
    );
  }

  if (authState.checking) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#00367C] via-[#0B1F3A] to-[#00285E] flex items-center justify-center p-4">
        <div className="bg-white rounded-xl px-6 py-5 shadow-xl border border-slate-200 flex items-center gap-3 text-sm font-medium text-[#0B1F3A]">
          <Loader2 className="w-5 h-5 animate-spin text-[#003B82]" />
          Vérification de la session sécurisée...
        </div>
      </div>
    );
  }

  if (!authState.authenticated) {
    return (
      <LoginScreen
        onAuthenticated={(operatorName) =>
          setAuthState({
            checking: false,
            authenticated: true,
            operatorName,
          })
        }
      />
    );
  }

  return <AppMain operatorName={authState.operatorName} onLogout={handleLogout} />;
}

interface AppMainProps {
  operatorName: string;
  onLogout: () => void;
}

function AppMain({ operatorName, onLogout }: AppMainProps) {
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [selectedModule, setSelectedModule] = useState<ModuleCode>('TH');
  const [moduleSubMode, setModuleSubMode] = useState<'grid' | 'detail'>('grid');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);
  const [auditEvents, setAuditEvents] = useState<HistoryAuditEventItem[]>([]);
  const [isExportingPptx, setIsExportingPptx] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  const [programYear, setProgramYear] = useState<number>(() => {
    try {
      const raw = window.localStorage.getItem(YEAR_STORAGE_KEY);
      if (raw) {
        const parsed = Number.parseInt(raw, 10);
        if (Number.isFinite(parsed) && parsed >= 2020 && parsed <= 2050) {
          return parsed;
        }
      }
    } catch {
      // Ignore storage read error
    }
    return 2026;
  });

  const [objectifOverridesState, setObjectifOverridesState] = useState<{
    year: number;
    data: Partial<Record<ModuleCode, number>>;
  }>(() => ({
    year: programYear,
    data: loadOverridesForYear(getObjectifStorageKey(programYear)),
  }));
  const objectifOverrides = objectifOverridesState.data;
  const setObjectifOverrides = (
    updater:
      | Partial<Record<ModuleCode, number>>
      | ((prev: Partial<Record<ModuleCode, number>>) => Partial<Record<ModuleCode, number>>),
  ) => {
    setObjectifOverridesState((prev) => ({
      year: prev.year,
      data: typeof updater === 'function' ? updater(prev.data) : updater,
    }));
  };

  const [axuOverridesState, setAxuOverridesState] = useState<{
    year: number;
    data: Partial<Record<ModuleCode, number>>;
  }>(() => ({
    year: programYear,
    data: loadOverridesForYear(getAxuStorageKey(programYear)),
  }));
  const axuOverrides = axuOverridesState.data;
  const setAxuOverrides = (
    updater:
      | Partial<Record<ModuleCode, number>>
      | ((prev: Partial<Record<ModuleCode, number>>) => Partial<Record<ModuleCode, number>>),
  ) => {
    setAxuOverridesState((prev) => ({
      year: prev.year,
      data: typeof updater === 'function' ? updater(prev.data) : updater,
    }));
  };

  const [entriesState, setEntriesState] = useState<{
    year: number;
    items: ParticipantEntry[];
  }>(() => ({
    year: programYear,
    items: loadEntriesForYear(programYear),
  }));
  const entries = entriesState.items;
  const setEntries = (
    updater: ParticipantEntry[] | ((prev: ParticipantEntry[]) => ParticipantEntry[]),
  ) => {
    setEntriesState((prev) => ({
      year: prev.year,
      items: typeof updater === 'function' ? updater(prev.items) : updater,
    }));
  };

  useEffect(() => {
    let active = true;
    apiFetch<{ syllabi: SyllabusItem[] }>('/api/syllabi')
      .then((res) => {
        if (active && Array.isArray(res.syllabi) && res.syllabi.length > 0) {
          setRuntimeSyllabi(res.syllabi);
        }
      })
      .catch(() => {
        // Fallback to bundled seed if offline
      });

    apiFetch<{
      historyMetadata: Record<
        string,
        { responsableIntegration: string; insertedAtDisplay: string }
      >;
      auditEvents: HistoryAuditEventItem[];
    }>('/api/history-audit')
      .then((res) => {
        if (!active) return;
        if (Array.isArray(res.auditEvents)) {
          setAuditEvents(res.auditEvents);
        }
        if (res.historyMetadata && typeof res.historyMetadata === 'object') {
          setEntriesState((prev) => ({
            year: prev.year,
            items: prev.items.map((entry) => {
              const meta = res.historyMetadata[entry.id];
              if (!meta) return entry;
              return {
                ...entry,
                responsableIntegration:
                  entry.responsableIntegration || meta.responsableIntegration,
                insertedAt: entry.insertedAt || meta.insertedAtDisplay,
              };
            }),
          }));
        }
      })
      .catch(() => {
        // Ignore initial audit fetch error
      });

    return () => {
      active = false;
    };
  }, []);

  const recordAuditServer = useCallback(
    (entryId: string, action: string, details: string, insertedAtDisplay?: string) => {
      apiFetch<{ auditEvent?: HistoryAuditEventItem }>('/api/history-audit/record', {
        method: 'POST',
        body: JSON.stringify({
          entryId,
          action,
          details,
          insertedAtDisplay: insertedAtDisplay || formatDateTimeFR(),
        }),
      })
        .then((res) => {
          if (res.auditEvent) {
            setAuditEvents((prev) => [res.auditEvent!, ...prev].slice(0, 500));
          }
        })
        .catch(() => {
          // Non-blocking audit telemetry
        });
    },
    [],
  );

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [modalInitialModule, setModalInitialModule] = useState<ModuleCode>('OPSH');
  const [modalInitialMonth, setModalInitialMonth] = useState<number>(11);

  const [isEditObjectifOpen, setIsEditObjectifOpen] = useState(false);
  const [editObjectifModule, setEditObjectifModule] = useState<ModuleCode>('OPSH');

  const [isEditAxuOpen, setIsEditAxuOpen] = useState(false);
  const [editAxuModule, setEditAxuModule] = useState<ModuleCode>('OPSH');

  const [isAddModuleOpen, setIsAddModuleOpen] = useState(false);
  const [deleteHistoryTarget, setDeleteHistoryTarget] = useState<DeleteHistoryTarget | null>(null);

  const [customModules, setCustomModules] = useState<ModuleRecord[]>(() => {
    try {
      const raw = window.localStorage.getItem(CUSTOM_MODULES_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed as ModuleRecord[];
        }
      }
    } catch {
      // Ignore storage read error
    }
    return [];
  });

  const [plannedSessionsState, setPlannedSessionsState] = useState<{
    year: number;
    items: PlannedSession[];
  }>(() => ({
    year: programYear,
    items: loadPlannedForYear(programYear),
  }));
  const plannedSessions = plannedSessionsState.items;
  const setPlannedSessions = (
    updater: PlannedSession[] | ((prev: PlannedSession[]) => PlannedSession[]),
  ) => {
    setPlannedSessionsState((prev) => ({
      year: prev.year,
      items: typeof updater === 'function' ? updater(prev.items) : updater,
    }));
  };

  const [actionPlanState, setActionPlanState] = useState<{
    year: number;
    items: ActionPlanItem[];
  }>(() => ({
    year: programYear,
    items: loadActionPlanForYear(programYear),
  }));
  const actionPlanItems = actionPlanState.items;
  const setActionPlanItems = (
    updater: ActionPlanItem[] | ((prev: ActionPlanItem[]) => ActionPlanItem[]),
  ) => {
    setActionPlanState((prev) => ({
      year: prev.year,
      items: typeof updater === 'function' ? updater(prev.items) : updater,
    }));
  };

  useEffect(() => {
    try {
      window.localStorage.setItem(
        getEntriesStorageKey(entriesState.year),
        JSON.stringify(entriesState.items),
      );
    } catch {
      // Ignore storage write error
    }
  }, [entriesState]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        getObjectifStorageKey(objectifOverridesState.year),
        JSON.stringify(objectifOverridesState.data),
      );
    } catch {
      // Ignore storage write error
    }
  }, [objectifOverridesState]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        getAxuStorageKey(axuOverridesState.year),
        JSON.stringify(axuOverridesState.data),
      );
    } catch {
      // Ignore storage write error
    }
  }, [axuOverridesState]);

  useEffect(() => {
    try {
      window.localStorage.setItem(CUSTOM_MODULES_STORAGE_KEY, JSON.stringify(customModules));
    } catch {
      // Ignore storage write error
    }
  }, [customModules]);

  useEffect(() => {
    try {
      window.localStorage.setItem(YEAR_STORAGE_KEY, String(programYear));
    } catch {
      // Ignore storage write error
    }
  }, [programYear]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        getPlannedStorageKey(plannedSessionsState.year),
        JSON.stringify(plannedSessionsState.items),
      );
    } catch {
      // Ignore storage write error
    }
  }, [plannedSessionsState]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        getActionPlanStorageKey(actionPlanState.year),
        JSON.stringify(actionPlanState.items),
      );
    } catch {
      // Ignore storage write error
    }
  }, [actionPlanState]);

  const switchProgramYear = (
    nextYear: number,
    extraObjectifOverride?: Partial<Record<ModuleCode, number>>,
  ) => {
    setProgramYear(nextYear);
    setEntriesState({
      year: nextYear,
      items: loadEntriesForYear(nextYear),
    });
    const loadedObj = loadOverridesForYear(getObjectifStorageKey(nextYear));
    setObjectifOverridesState({
      year: nextYear,
      data: extraObjectifOverride ? { ...loadedObj, ...extraObjectifOverride } : loadedObj,
    });
    setAxuOverridesState({
      year: nextYear,
      data: loadOverridesForYear(getAxuStorageKey(nextYear)),
    });
    setPlannedSessionsState({
      year: nextYear,
      items: loadPlannedForYear(nextYear),
    });
    setActionPlanState({
      year: nextYear,
      items: loadActionPlanForYear(nextYear),
    });
  };

  const dashboardData: ComputedDashboardData = useMemo(
    () =>
      computeDashboardData(
        entries,
        objectifOverrides,
        customModules,
        axuOverrides,
        programYear,
      ),
    [entries, objectifOverrides, customModules, axuOverrides, programYear],
  );

  const openModuleDashboard = (code: ModuleCode) => {
    setSelectedModule(code);
    setModuleSubMode('detail');
    setActiveTab('modules');
    setMobileMenuOpen(false);
  };

  const openAllModulesGrid = () => {
    setModuleSubMode('grid');
    setActiveTab('modules');
    setMobileMenuOpen(false);
  };

  const openAddModal = (moduleCode?: ModuleCode, moisNum?: number) => {
    setModalInitialModule(
      moduleCode ?? (activeTab === 'modules' && moduleSubMode === 'detail' ? selectedModule : 'OPSH'),
    );
    const defaultMonth =
      programYear === 2026
        ? 11
        : new Date().getFullYear() === programYear
          ? new Date().getMonth() + 1
          : 1;
    setModalInitialMonth(moisNum ?? defaultMonth);
    setIsAddModalOpen(true);
  };

  const [autoSyncFromReport, setAutoSyncFromReport] = useState<boolean>(() =>
    getAutoSyncFromReportEnabled(),
  );

  const upsertReportEntryForYear = (
    targetYear: number,
    entryId: string,
    payload: Omit<ParticipantEntry, 'id' | 'createdAt'>,
    markReportDone?: boolean,
  ) => {
    const nowIso = new Date().toISOString();
    const nowDisplay = formatDateTimeFR(nowIso);
    const applyUpsert = (list: ParticipantEntry[]): ParticipantEntry[] => {
      const existingIdx = list.findIndex((e) => e.id === entryId);
      if (existingIdx !== -1) {
        const existing = list[existingIdx];
        const nextStatus: ReportStatus = markReportDone
          ? 'deja_fait'
          : existing.reportStatus === 'deja_fait'
            ? existing.reportStatus
            : (payload.reportStatus ?? 'en_cours');
        const updated: ParticipantEntry = {
          ...existing,
          ...payload,
          id: entryId,
          reportStatus: nextStatus,
          responsableIntegration: existing.responsableIntegration || operatorName,
          insertedAt: existing.insertedAt || nowDisplay,
        };
        const copy = [...list];
        copy[existingIdx] = updated;
        return copy;
      }
      const newEntry: ParticipantEntry = {
        ...payload,
        id: entryId,
        reportStatus: markReportDone ? 'deja_fait' : (payload.reportStatus ?? 'en_cours'),
        createdAt: nowIso,
        responsableIntegration: operatorName,
        insertedAt: nowDisplay,
      };
      return [newEntry, ...list];
    };

    if (targetYear === programYear) {
      setEntries((prev) => applyUpsert(prev));
    } else {
      const yearList = loadEntriesForYear(targetYear);
      const nextList = applyUpsert(yearList);
      try {
        window.localStorage.setItem(
          getEntriesStorageKey(targetYear),
          JSON.stringify(nextList),
        );
      } catch {
        // Ignore storage write error
      }
    }
    recordAuditServer(
      entryId,
      'Synchronisation depuis rapport',
      `${payload.moduleCode} · ${payload.participants} présent(s), ${payload.absentCount} absent(s)`,
      nowDisplay,
    );
  };

  const handleSyncReportToDashboard = (
    report: TrainingReport,
    sessionSyncId: string,
    options?: { markReportDone?: boolean; force?: boolean },
  ): { synced: boolean; message: string } => {
    const built = buildDashboardEntryPayloadFromReport(
      report,
      dashboardData.modules,
      sessionSyncId,
      options?.markReportDone ? { statusOverride: 'deja_fait' } : undefined,
    );

    if (!options?.force && built.isUntouchedDefault) {
      return {
        synced: false,
        message: 'Le modèle initial correspond déjà à la session S097 en base.',
      };
    }

    if (built.payload.participants === 0 && built.payload.absentCount === 0) {
      return {
        synced: false,
        message: 'Aucun participant saisi dans le rapport à enregistrer.',
      };
    }

    upsertReportEntryForYear(
      built.year,
      built.entryId,
      built.payload,
      options?.markReportDone,
    );

    const details = built.payload.participantDetails || [];
    if (details.length > 0 && (options?.markReportDone || details.some((d) => typeof d.moyenne === 'number'))) {
      const dateDebutFR = formatDateFR(built.payload.dateFormation);
      const dateFinFR = built.payload.dateFin ? formatDateFR(built.payload.dateFin) : dateDebutFR;
      const dateDeliv = dateFinFR !== '—' ? dateFinFR : dateDebutFR;
      const validityYears = /h0b0/i.test(built.payload.moduleCode) ? 3 : 2;
      const mDate = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(dateDeliv);
      const dateExpiration = mDate
        ? `${mDate[1]}/${mDate[2]}/${Number(mDate[3]) + validityYears}`
        : dateDeliv;
      const certFormationTitle = built.payload.intituleFormation
        .replace(/\s*\([A-Z0-9]+\)\s*$/, '')
        .trim()
        .toUpperCase();

      const certsToSync = details
        .filter((d) => d.statut !== 'Absent')
        .map((d) => ({
          nomPrenoms: d.nomPrenoms,
          matricule: d.matricule || 'Non renseigné',
          fonction: d.fonction || 'Collaborateur',
          sessionId: built.entryId || sessionSyncId,
          formation: certFormationTitle,
          dateFormation:
            dateFinFR && dateFinFR !== dateDebutFR
              ? `${dateDebutFR} au ${dateFinFR}`
              : dateDebutFR,
          dateDelivrance: dateDeliv,
          dateExpiration,
          lieu: built.payload.lieuFormation || 'Yas Madagascar',
          moyenne: d.moyenne,
          moyenneMax: d.noteMax,
          minAverageRequired: d.seuilMinimum ?? 75,
          resultatEvaluation: d.resultatEvaluation,
          eligible: d.eligibleCertificat !== false,
          certStatus:
            d.eligibleCertificat === false
              ? 'Non éligible (< seuil minimal)'
              : 'Éligible · Prêt à générer',
        }));

      if (certsToSync.length > 0) {
        void fetch('/api/certificates/register', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ certificates: certsToSync }),
        }).catch(() => {
          // non-blocking background certificate tracking sync
        });
      }
    }

    const eligibleCount = details.filter(
      (d) => d.statut !== 'Absent' && d.eligibleCertificat !== false,
    ).length;
    const blockedCount = details.filter(
      (d) => d.statut !== 'Absent' && d.eligibleCertificat === false,
    ).length;
    const evalSummary =
      details.some((d) => typeof d.moyenne === 'number')
        ? ` · Certificats : ${eligibleCount} éligible(s)${blockedCount > 0 ? `, ${blockedCount} bloqué(s) (< seuil)` : ''}`
        : '';

    return {
      synced: true,
      message: `Session ${built.payload.moduleCode} (${formatDateFR(built.payload.dateFormation)}) enregistrée automatiquement (${built.payload.participants} présent${built.payload.participants > 1 ? 's' : ''}, ${built.payload.absentCount} absent${built.payload.absentCount > 1 ? 's' : ''}${evalSummary}).`,
    };
  };

  const handleSyncDraftReportNow = (): { synced: boolean; message: string } => {
    const draft = loadActiveTrainingReportDraft();
    if (!draft) {
      return {
        synced: false,
        message: 'Aucun rapport en cours de rédaction trouvé.',
      };
    }
    const syncId = getOrCreateReportSyncId();
    return handleSyncReportToDashboard(draft, syncId, { force: true });
  };

  const handleToggleAutoSyncFromReport = (enabled: boolean) => {
    setAutoSyncFromReport(enabled);
    setAutoSyncFromReportEnabled(enabled);
  };

  const handleAddEntry = (
    newEntry: Omit<ParticipantEntry, 'id' | 'createdAt'>,
  ): ParticipantEntry => {
    const nowIso = new Date().toISOString();
    const nowDisplay = formatDateTimeFR(nowIso);
    const entry: ParticipantEntry = {
      ...newEntry,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      createdAt: nowIso,
      responsableIntegration: operatorName,
      insertedAt: nowDisplay,
    };
    setEntries((prev) => [entry, ...prev]);
    recordAuditServer(
      entry.id,
      'Ajout session historique',
      `${entry.moduleCode} · ${entry.participants} présent(s), ${entry.absentCount} absent(s)`,
      nowDisplay,
    );

    if (newEntry.type === 'axu') {
      setAxuOverrides((prev) => {
        const current = prev[newEntry.moduleCode];
        if (current === undefined) return prev;
        return {
          ...prev,
          [newEntry.moduleCode]: current + newEntry.participants,
        };
      });
    }

    return entry;
  };

  const performRemoveEntry = (id: string) => {
    const target = entries.find((e) => e.id === id);
    setEntries((prev) => prev.filter((e) => e.id !== id));
    if (target) {
      recordAuditServer(
        id,
        'Suppression session historique',
        `${target.moduleCode} (${formatDateFR(target.dateFormation)})`,
      );
    }
    if (target && target.type === 'axu') {
      setAxuOverrides((prev) => {
        const current = prev[target.moduleCode];
        if (current === undefined) return prev;
        return {
          ...prev,
          [target.moduleCode]: Math.max(0, current - target.participants),
        };
      });
    }
  };

  const handleRemoveEntry = (id: string) => {
    const target = entries.find((e) => e.id === id);
    if (!target) return;
    setDeleteHistoryTarget({
      mode: 'single',
      entry: target,
    });
  };

  const handleUpdateEntryStatus = (id: string, status: ReportStatus) => {
    setEntries((prev) =>
      prev.map((e) => (e.id === id ? { ...e, reportStatus: status } : e)),
    );
    recordAuditServer(id, 'Mise à jour statut rapport', `Nouveau statut : ${REPORT_STATUS_META[status].label}`);
  };

  const performResetAllEntries = () => {
    setEntries(programYear === 2026 ? INITIAL_SESSION_ENTRIES : []);
    recordAuditServer(`reset-${programYear}`, 'Réinitialisation historique', `Exercice ${programYear}`);
  };

  const handleResetAllEntries = () => {
    setDeleteHistoryTarget({
      mode: 'reset',
      count: entries.length,
    });
  };

  const openEditObjectifModal = (moduleCode?: ModuleCode) => {
    setEditObjectifModule(
      moduleCode ?? (activeTab === 'modules' && moduleSubMode === 'detail' ? selectedModule : 'OPSH'),
    );
    setIsEditObjectifOpen(true);
  };

  const handleSaveObjectif = (
    moduleCode: ModuleCode,
    newObjectif: number,
    newYear: number,
  ) => {
    if (newYear !== programYear) {
      switchProgramYear(newYear, { [moduleCode]: newObjectif });
      return;
    }
    setObjectifOverrides((prev) => ({
      ...prev,
      [moduleCode]: newObjectif,
    }));
  };

  const handleResetObjectifs = () => {
    setObjectifOverrides({});
  };

  const openEditAxuModal = (moduleCode?: ModuleCode) => {
    setEditAxuModule(
      moduleCode ?? (activeTab === 'modules' && moduleSubMode === 'detail' ? selectedModule : 'OPSH'),
    );
    setIsEditAxuOpen(true);
  };

  const handleSaveAxu = (moduleCode: ModuleCode, newAxu: number) => {
    setAxuOverrides((prev) => ({
      ...prev,
      [moduleCode]: newAxu,
    }));
  };

  const handleResetAxu = () => {
    setAxuOverrides({});
  };

  const handleAddCustomModule = (payload: NewModulePayload) => {
    const dureeTotaleH =
      payload.nbSessions !== null
        ? Math.round(payload.nbSessions * payload.heuresParSession * 10) / 10
        : null;
    const newMod: ModuleRecord = {
      code: payload.code,
      module: payload.module,
      objectif: payload.objectif,
      realiseInterne: 0,
      tauxInternePct: 0,
      realiseAxu: 0,
      tauxAxuPct: 0,
      totalRealise: 0,
      tauxAtteinteGlobalPct: 0,
      heuresParSession: payload.heuresParSession,
      nbSessions: payload.nbSessions,
      dureeTotaleH,
      includedInSourceGlobal: true,
      dureeJours: payload.dureeJours,
      isCustom: true,
      note: payload.note,
    };
    setCustomModules((prev) => [...prev, newMod]);
    setSelectedModule(newMod.code);
    setModuleSubMode('detail');
    setActiveTab('modules');
    setMobileMenuOpen(false);
  };

  const handleRemoveCustomModule = (code: ModuleCode) => {
    setCustomModules((prev) => prev.filter((m) => m.code !== code));
    if (selectedModule === code) {
      setSelectedModule('TH');
    }
  };

  const handleSavePlannedSession = (
    sessionData: Omit<PlannedSession, 'id'>,
    editId?: string,
  ) => {
    if (editId) {
      setPlannedSessions((prev) =>
        prev.map((s) => (s.id === editId ? { ...sessionData, id: editId } : s)),
      );
      return;
    }
    const created: PlannedSession = {
      ...sessionData,
      id: `plan-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    };
    setPlannedSessions((prev) => [...prev, created]);
  };

  const handleUpdatePlannedStatus = (id: string, statut: PlanStatus) => {
    setPlannedSessions((prev) =>
      prev.map((s) => (s.id === id ? { ...s, statut } : s)),
    );
  };

  const handleDeletePlannedSession = (id: string) => {
    setPlannedSessions((prev) => prev.filter((s) => s.id !== id));
  };

  const handleConvertPlannedToRealisation = (session: PlannedSession) => {
    if (getSessionEntryKind(session) === 'trajet') return;
    const mod = dashboardData.modules.find((m) => m.code === session.moduleCode);
    const entryId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const nowIso = new Date().toISOString();
    const nowDisplay = formatDateTimeFR(nowIso);
    const newEntry: ParticipantEntry = {
      id: entryId,
      moduleCode: session.moduleCode,
      moisNum: session.moisNum,
      dateFormation: session.dateDebut,
      intituleFormation: mod?.module ?? session.moduleCode,
      type: session.type,
      participants: session.participantsPrevus,
      absentCount: 0,
      lieuFormation: session.lieu,
      dureeHeures: mod?.heuresParSession ?? 0,
      note: session.note
        ? `${session.trajet} · ${session.note}`
        : `Planifié : ${session.region} (${session.trajet})`,
      createdAt: nowIso,
      responsableIntegration: operatorName,
      insertedAt: nowDisplay,
    };
    setEntries((prev) => [newEntry, ...prev]);
    recordAuditServer(
      entryId,
      'Conversion session planifiée en réalisation',
      `${session.moduleCode} · ${session.lieu} (${session.participantsPrevus} pers.)`,
      nowDisplay,
    );
    if (session.type === 'axu') {
      setAxuOverrides((prev) => {
        const current = prev[session.moduleCode];
        if (current === undefined) return prev;
        return {
          ...prev,
          [session.moduleCode]: current + session.participantsPrevus,
        };
      });
    }
    setPlannedSessions((prev) =>
      prev.map((s) =>
        s.id === session.id
          ? { ...s, statut: 'realisee', convertedEntryId: entryId }
          : s,
      ),
    );
  };

  const performResetPlanning = () => {
    setPlannedSessions(createDefaultPlannedSessions(programYear));
  };

  const performClearPlanning = () => {
    setPlannedSessions([]);
  };

  const handleResetPlanning = () => {
    setDeleteHistoryTarget({
      mode: 'reset_planning',
      count: plannedSessions.length,
    });
  };

  const handleClearPlanning = () => {
    setDeleteHistoryTarget({
      mode: 'clear_planning',
      count: plannedSessions.length,
    });
  };

  const handleAddActionItem = (item: Omit<ActionPlanItem, 'id' | 'createdAt'>) => {
    const created: ActionPlanItem = {
      ...item,
      id: `ap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    setActionPlanItems((prev) => [created, ...prev]);
  };

  const handleUpdateActionItem = (id: string, patch: Partial<ActionPlanItem>) => {
    setActionPlanItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  };

  const handleDeleteActionItem = (id: string) => {
    setActionPlanItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleExportCSV = () => {
    if (activeTab === 'quarters') {
      downloadCSV(
        `hse_${programYear}_trimestres.csv`,
        ['Trimestre', 'Code', 'Module', 'Objectif annuel', 'Réalisé interne', 'Part objectif (%)'],
        dashboardData.quarters.map((q) => [
          q.trimestre,
          q.code,
          q.module,
          q.objectifAnnuel,
          q.realiseInterne,
          q.partObjectifAnnuelPct,
        ]),
      );
      return;
    }

    if (activeTab === 'monthly') {
      downloadCSV(
        `hse_${programYear}_mensuel.csv`,
        ['N° Mois', 'Mois', 'Réalisations internes', 'Durée (h)', 'Remarque'],
        dashboardData.monthly.map((m) => [
          m.moisNum,
          m.mois,
          m.realisationsInternes,
          m.dureeHeures,
          m.remarque ?? '',
        ]),
      );
      return;
    }

    if (activeTab === 'planning') {
      downloadCSV(
        `hse_${programYear}_calendrier_trajets.csv`,
        [
          'Nature',
          'Région',
          'Trajet / Axe',
          'Lieu / Étape',
          'Distance (km)',
          'Durée trajet (h)',
          'Date début',
          'Date fin',
          'Code module / Catégorie',
          'Type',
          'Formateur / Équipe',
          'Participants prévus',
          'Statut',
          'Remarque',
        ],
        plannedSessions.map((s) => {
          const isTrajet = getSessionEntryKind(s) === 'trajet';
          const lieuLabel = isTrajet
            ? `${s.lieuDepart || 'Départ'} → ${s.lieuArrivee || s.lieu}`
            : s.lieu;
          return [
            isTrajet ? 'Trajet' : 'Formation',
            s.region,
            s.trajet,
            lieuLabel,
            s.distanceKm ?? '',
            resolveSessionTrajetHours(s) ?? '',
            formatDateFR(s.dateDebut),
            formatDateFR(s.dateFin),
            isTrajet ? (s.trajetBadge ?? 'TRAJET') : s.moduleCode,
            isTrajet
              ? `${s.heureDepart ?? '05h00'} → ${s.heureArrivee ?? '18h00'}`
              : s.type === 'interne'
                ? 'Interne'
                : 'Partenaire AXU',
            s.formateur,
            isTrajet ? '' : s.participantsPrevus,
            PLAN_STATUS_META[s.statut].label,
            s.note ?? '',
          ];
        }),
      );
      return;
    }

    if (activeTab === 'history') {
      downloadCSV(
        `hse_${programYear}_historique_ajouts.csv`,
        [
          'Date de formation',
          'Code module',
          'Intitulé de la formation',
          'Type',
          'Lieu de formation',
          'Participants présents',
          'Participants absents',
          'Taux d’absentéisme (%)',
          'Status',
          'Commentaire',
          "Responsable de l'intégration",
          "Date et heure d'insertion",
        ],
        entries.map((e) => [
          formatDateFR(e.dateFormation),
          e.moduleCode,
          e.intituleFormation,
          e.type === 'interne' ? 'Interne' : 'Partenaire AXU',
          e.lieuFormation ?? '',
          e.participants,
          e.absentCount,
          computeAbsenteismeRate(e.participants, e.absentCount),
          REPORT_STATUS_META[getEntryReportStatus(e)].label,
          e.note ?? '',
          e.responsableIntegration || 'RAKOTOARISON Rico',
          e.insertedAt || formatDateTimeFR(e.createdAt),
        ]),
      );
      return;
    }

    downloadCSV(
      `hse_${programYear}_modules.csv`,
      [
        'Code',
        'Module',
        'Objectif',
        'Réalisé interne',
        'Taux interne (%)',
        'Réalisé AXU',
        'Taux AXU (%)',
        'Total réalisé',
        'Taux global (%)',
        'Heures/session',
        'Nb sessions',
        'Durée prévue (h)',
      ],
      dashboardData.modules.map((m) => [
        m.code,
        m.module,
        m.objectif,
        m.realiseInterne,
        m.tauxInternePct,
        m.realiseAxu,
        m.tauxAxuPct,
        m.totalRealise,
        m.tauxAtteinteGlobalPct,
        m.heuresParSession,
        m.nbSessions,
        m.dureeTotaleH,
      ]),
    );
  };

  const handleExportExcel = () => {
    const totalPresents = entries.reduce((acc, e) => acc + e.participants, 0);
    const totalAbsents = entries.reduce((acc, e) => acc + e.absentCount, 0);

    const historyRows: (string | number | null)[][] = entries.map((e) => [
      formatDateFR(e.dateFormation),
      MONTHLY_DATA.find((m) => m.moisNum === e.moisNum)?.mois ?? '',
      getQuarterForMonth(e.moisNum),
      e.moduleCode,
      e.intituleFormation,
      e.type === 'interne' ? 'Interne' : 'Partenaire AXU',
      e.lieuFormation ?? '',
      e.participants,
      e.absentCount,
      computeAbsenteismeRate(e.participants, e.absentCount),
      REPORT_STATUS_META[getEntryReportStatus(e)].label,
      e.note ?? '',
      e.responsableIntegration || 'RAKOTOARISON Rico',
      e.insertedAt || formatDateTimeFR(e.createdAt),
    ]);

    if (entries.length > 0) {
      historyRows.push([
        `Total (${entries.length} session${entries.length > 1 ? 's' : ''})`,
        '',
        '',
        '',
        '',
        '',
        '',
        totalPresents,
        totalAbsents,
        computeAbsenteismeRate(totalPresents, totalAbsents),
        '',
        '',
        '',
        '',
      ]);
    }

    downloadWorkbookExcel(`hse_${programYear}_tableau_de_bord.xlsx`, [
      {
        name: 'Modules',
        headers: [
          'Code',
          'Module',
          'Objectif',
          'Réalisé interne',
          'Taux interne (%)',
          'Réalisé AXU',
          'Taux AXU (%)',
          'Total réalisé',
          'Taux global (%)',
          'Heures/session',
          'Nb sessions',
          'Durée prévue (h)',
        ],
        rows: dashboardData.modules.map((m) => [
          m.code,
          m.module,
          m.objectif,
          m.realiseInterne,
          m.tauxInternePct,
          m.realiseAxu,
          m.tauxAxuPct,
          m.totalRealise,
          m.tauxAtteinteGlobalPct,
          m.heuresParSession,
          m.nbSessions,
          m.dureeTotaleH,
        ]),
      },
      {
        name: 'Trimestres Q1-Q4',
        headers: [
          'Trimestre',
          'Code',
          'Module',
          'Objectif annuel',
          'Réalisé interne',
          'Part objectif (%)',
        ],
        rows: dashboardData.quarters.map((q) => [
          q.trimestre,
          q.code,
          q.module,
          q.objectifAnnuel,
          q.realiseInterne,
          q.partObjectifAnnuelPct,
        ]),
      },
      {
        name: 'Suivi mensuel',
        headers: ['N° Mois', 'Mois', 'Réalisations internes', 'Durée (h)', 'Remarque'],
        rows: dashboardData.monthly.map((m) => [
          m.moisNum,
          m.mois,
          m.realisationsInternes,
          m.dureeHeures,
          m.remarque ?? '',
        ]),
      },
      {
        name: 'Historique ajouts',
        headers: [
          'Date de formation',
          'Mois',
          'Trimestre',
          'Code module',
          'Intitulé de la formation',
          'Type de réalisation',
          'Lieu de formation',
          'Participants présents',
          'Participants absents',
          "Taux d'absentéisme (%)",
          'Status',
          'Commentaire',
          "Responsable de l'intégration",
          "Date et heure d'insertion",
        ],
        rows: historyRows,
      },
      {
        name: 'Planning trajets',
        headers: [
          'Nature',
          'Région',
          'Trajet / Axe',
          'Lieu / Étape',
          'Distance (km)',
          'Durée trajet (h)',
          'Date début',
          'Date fin',
          'Code module / Catégorie',
          'Type',
          'Formateur / Équipe',
          'Participants prévus',
          'Statut',
          'Remarque',
        ],
        rows: plannedSessions.map((s) => {
          const isTrajet = getSessionEntryKind(s) === 'trajet';
          const lieuLabel = isTrajet
            ? `${s.lieuDepart || 'Départ'} → ${s.lieuArrivee || s.lieu}`
            : s.lieu;
          return [
            isTrajet ? 'Trajet' : 'Formation',
            s.region,
            s.trajet,
            lieuLabel,
            s.distanceKm ?? null,
            resolveSessionTrajetHours(s) ?? null,
            formatDateFR(s.dateDebut),
            formatDateFR(s.dateFin),
            isTrajet ? (s.trajetBadge ?? 'TRAJET') : s.moduleCode,
            isTrajet
              ? `${s.heureDepart ?? '05h00'} → ${s.heureArrivee ?? '18h00'}`
              : s.type === 'interne'
                ? 'Interne'
                : 'Partenaire AXU',
            s.formateur,
            isTrajet ? null : s.participantsPrevus,
            PLAN_STATUS_META[s.statut].label,
            s.note ?? '',
          ];
        }),
      },
      {
        name: "Plan d'action HSE",
        headers: [
          'Module / Axe',
          'Recommandation',
          "Plan d'action",
          'Pilote',
          'Échéance',
          'Statut',
        ],
        rows: actionPlanItems.map((item) => [
          item.moduleCode,
          item.recommandation,
          item.planAction,
          item.pilote,
          formatDateFR(item.echeance),
          ACTION_PLAN_STATUS_META[item.statut].label,
        ]),
      },
    ]);
  };

  const handleExportPptx = async () => {
    setIsExportingPptx(true);
    try {
      let regionalCollaborators: RegionalCollaborator[] = [];
      let regionalSessions: RegionalPlannedSession[] = [];
      try {
        const regRes = await apiFetch<{
          collaborators: RegionalCollaborator[];
          sessions: RegionalPlannedSession[];
        }>('/api/regional-planning');
        regionalCollaborators = regRes.collaborators || [];
        regionalSessions = regRes.sessions || [];
      } catch {
        // Proceed with global KPIs even if regional planning is empty
      }

      await exportDashboardToPptx({
        year: programYear,
        dashboardData,
        entries,
        plannedSessions,
        regionalCollaborators,
        regionalSessions,
        operatorName,
      });
    } finally {
      setIsExportingPptx(false);
    }
  };

  const navItems: { id: TabKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'overview', label: 'Vue globale', icon: LayoutDashboard },
    { id: 'modules', label: 'Par module', icon: Layers },
    { id: 'quarters', label: 'Trimestres Q1–Q4', icon: ChartNoAxesColumn },
    { id: 'monthly', label: 'Suivi mensuel', icon: Calendar },
    { id: 'planning', label: 'Calendrier & trajets', icon: CalendarRange },
    { id: 'regional-planning', label: 'Planification régionale', icon: MapPin },
    { id: 'history', label: 'Historique ajouts', icon: ClipboardList },
    { id: 'report', label: 'Rapport de formation', icon: FileText },
    { id: 'syllabus', label: 'Syllabus', icon: GraduationCap },
    { id: 'certificates', label: 'Certificats de formation', icon: Award },
    { id: 'methodology', label: 'Notes & audit', icon: BookOpen },
  ];

  const breadcrumbLabel = (() => {
    if (activeTab === 'overview') return 'Vue globale';
    if (activeTab === 'modules') {
      return moduleSubMode === 'grid'
        ? `Par module · Grille des ${dashboardData.modules.length} modules`
        : `Par module · ${selectedModule}`;
    }
    if (activeTab === 'quarters') return 'Trimestres (Q1–Q4)';
    if (activeTab === 'monthly') return 'Suivi mensuel';
    if (activeTab === 'planning') return 'Calendrier annuel & trajets';
    if (activeTab === 'regional-planning') return 'Planification régionale (47 localités)';
    if (activeTab === 'history') return 'Historique des ajouts';
    if (activeTab === 'report') return 'Rapport de formation';
    if (activeTab === 'syllabus') return 'Gestion & export des syllabus';
    if (activeTab === 'certificates') return 'Certificats de formation';
    return 'Notes & réconciliation';
  })();

  const availableYears = useMemo(() => {
    const base = [2026, 2027, 2028, 2029, 2030];
    if (!base.includes(programYear)) {
      return [...base, programYear].sort((a, b) => a - b);
    }
    return base;
  }, [programYear]);

  const SidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="h-14 px-3 border-b border-slate-200 border-t-[3px] border-t-[#FFD100] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <img
            src="/assets/aistudio/image_e9907d29.png"
            alt="Logo Yas"
            className="h-7 w-auto object-contain shrink-0"
          />
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="font-display text-xs lg:text-[13px] font-bold tracking-tight text-[#0B1F3A] whitespace-nowrap">
              FORMATION HSE -
            </span>
            <div className="relative inline-flex items-center shrink-0">
              <select
                value={programYear}
                onChange={(e) => switchProgramYear(Number(e.target.value))}
                aria-label="Sélectionner l’année de FORMATION HSE"
                className="appearance-none font-mono text-xs font-bold text-[#003B82] bg-[#EBF2FC] hover:bg-[#DCE7F9] border border-[#BFDBFE] rounded-md pl-2 pr-5 py-0.5 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[#003B82]"
              >
                {availableYears.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3 h-3 text-[#003B82] pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2" />
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="md:hidden p-1.5 text-slate-500 hover:text-slate-900 shrink-0"
          aria-label="Fermer le menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="p-2.5 space-y-0.5" aria-label="Navigation principale">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-[#003B82] text-white shadow-xs'
                  : 'text-slate-600 hover:bg-[#EBF2FC]/70 hover:text-[#003B82]'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#FFD100]' : ''}`} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="mt-1 pt-2.5 border-t border-slate-200 px-2.5 flex-1 overflow-y-auto">
        <div className="px-2 pb-1.5 flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-slate-500">
            Accès direct par module
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setIsAddModuleOpen(true);
                setMobileMenuOpen(false);
              }}
              className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#003B82] hover:text-[#002B61] whitespace-nowrap"
              title="Ajouter un nouveau module de formation"
            >
              <Plus className="w-3 h-3" />
              Ajouter
            </button>
            <button
              type="button"
              onClick={openAllModulesGrid}
              className="text-[11px] font-semibold text-[#003B82] hover:text-[#002B61] whitespace-nowrap"
            >
              Voir grille
            </button>
          </div>
        </div>

        <div className="space-y-0.5 pb-2">
          {dashboardData.modules.map((mod) => {
            const isSelected =
              activeTab === 'modules' &&
              moduleSubMode === 'detail' &&
              selectedModule === mod.code;
            return (
              <button
                key={mod.code}
                type="button"
                onClick={() => openModuleDashboard(mod.code)}
                className={`w-full flex items-center justify-between gap-2 px-2 py-1 rounded text-xs transition-colors ${
                  isSelected
                    ? 'bg-[#EBF2FC] text-[#003B82] font-semibold'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="truncate text-left">
                  <span
                    className={`font-mono text-[11px] mr-1.5 ${
                      isSelected ? 'text-[#003B82]' : 'text-slate-500'
                    }`}
                  >
                    {mod.code}
                  </span>
                  {mod.module}
                </span>
                <span className="font-mono text-[11px] tabular-nums shrink-0 text-slate-500">
                  {formatNumberFR(mod.tauxAtteinteGlobalPct, 0)}%
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              setIsAddModuleOpen(true);
              setMobileMenuOpen(false);
            }}
            className="mt-1.5 w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md border border-dashed border-[#003B82]/35 bg-[#F4F7FC] text-[#003B82] hover:bg-[#EBF2FC] text-xs font-medium transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Ajouter un module
          </button>
        </div>
      </div>

      <div className="p-3.5 border-t border-slate-200 space-y-2 text-[11px] text-slate-600">
        <div className="flex items-center justify-between gap-2">
          <div className="truncate">
            <div className="text-[10px] text-slate-400">Session active</div>
            <div className="font-semibold text-[#003B82] truncate">{operatorName}</div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            title="Déconnexion sécurisée"
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded transition-colors shrink-0 cursor-pointer"
          >
            <LogOut className="w-3 h-3" />
            Quitter
          </button>
        </div>
        <div className="text-[10px] text-slate-400">
          {programYear === 2026
            ? 'Source : HSSES_sessions_2026.csv & AXU'
            : `Exercice ${programYear} · Tableau de bord automatisé`}
        </div>
      </div>
    </div>
  );

  const appBody = (
    <div className="min-h-screen bg-[#F4F7FB] text-slate-900 flex flex-col print:bg-white print:min-h-0">
      {gmpQuotaExceeded && (
        <div className="no-print bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <div className="flex-1 flex">
        <aside className="no-print hidden md:block w-60 lg:w-64 shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">
          <SidebarContent />
        </aside>

        {mobileMenuOpen && (
          <div className="no-print fixed inset-0 z-50 md:hidden flex">
            <div
              className="fixed inset-0 bg-slate-900/40"
              onClick={() => setMobileMenuOpen(false)}
            />
            <aside className="relative z-10 w-72 max-w-[85vw] bg-white h-full border-r border-slate-200">
              <SidebarContent />
            </aside>
          </div>
        )}

        <div className="flex-1 min-w-0 flex flex-col">
          <header className="no-print h-14 bg-white border-b border-slate-200 border-t-[3px] border-t-[#FFD100] px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="md:hidden p-1.5 -ml-1 text-slate-600 hover:text-slate-900 rounded-md"
                aria-label="Ouvrir la navigation"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src="/assets/aistudio/image_e9907d29.png"
                  alt="Logo Yas"
                  className="h-8 w-auto object-contain shrink-0"
                />
                <div className="flex items-center gap-2 text-xs sm:text-sm truncate">
                  <span className="text-[#003B82] font-medium whitespace-nowrap">
                    FORMATION HSE - {programYear}
                  </span>
                  <span className="text-slate-300">/</span>
                  <h1 className="font-semibold text-[#0B1F3A] truncate">
                    {breadcrumbLabel}
                  </h1>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => openAddModal()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#003B82] text-white rounded-md hover:bg-[#002B61] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[#FFD100]" />
                <span>Ajouter participants</span>
              </button>
              <button
                type="button"
                onClick={handleExportPptx}
                disabled={isExportingPptx}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-[#003B82] bg-[#EBF2FC] text-[#003B82] hover:bg-[#DCE7F9] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title="Exporter le tableau de bord en PowerPoint (.pptx)"
              >
                {isExportingPptx ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Presentation className="w-3.5 h-3.5 text-[#B47B00]" />
                )}
                <span className="hidden lg:inline">PowerPoint (.pptx)</span>
              </button>
              <button
                type="button"
                onClick={handleExportExcel}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title="Télécharger le tableau de bord complet au format Excel (.xlsx)"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Excel (.xlsx)</span>
              </button>
              <button
                type="button"
                onClick={handleExportCSV}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#0B1F3A] text-white rounded-md hover:bg-[#003B82] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Exporter CSV</span>
              </button>
              <button
                type="button"
                onClick={onLogout}
                title="Déconnexion sécurisée"
                aria-label="Déconnexion sécurisée"
                className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium rounded-md border border-slate-200 bg-white text-slate-600 hover:text-rose-700 hover:border-rose-200 hover:bg-rose-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">Déconnexion</span>
              </button>
            </div>
          </header>

          <nav
            className="no-print md:hidden bg-white border-b border-slate-200 px-3 py-2 flex items-center gap-1.5 overflow-x-auto"
            aria-label="Navigation mobile"
          >
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-[#003B82] text-white'
                      : 'text-slate-600 bg-slate-100 hover:text-[#003B82]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <main
            className={`flex-1 w-full mx-auto print:p-0 print:max-w-none ${
              activeTab === 'report'
                ? 'p-3 sm:p-5 max-w-[1440px]'
                : 'p-4 sm:p-6 max-w-[1380px]'
            }`}
          >
            {activeTab === 'overview' && (
              <OverviewView
                year={programYear}
                modules={dashboardData.modules}
                quarters={dashboardData.quarters}
                monthly={dashboardData.monthly}
                globals={dashboardData.globals}
                entries={entries}
                addedEntriesCount={entries.length}
                onOpenModule={openModuleDashboard}
                onOpenAllModulesGrid={openAllModulesGrid}
                onOpenAddModal={(code) => openAddModal(code)}
                onOpenAddModule={() => setIsAddModuleOpen(true)}
                onOpenEditObjectif={(code) => openEditObjectifModal(code)}
                onOpenEditAxu={(code) => openEditAxuModal(code)}
                onRemoveEntry={handleRemoveEntry}
                onUpdateEntryStatus={handleUpdateEntryStatus}
                onResetAllEntries={handleResetAllEntries}
                actionPlanItems={actionPlanItems}
                onAddActionItem={handleAddActionItem}
                onUpdateActionItem={handleUpdateActionItem}
                onDeleteActionItem={handleDeleteActionItem}
                onExportPptx={handleExportPptx}
              />
            )}

            {activeTab === 'modules' && (
              <ModuleDashboardView
                year={programYear}
                modules={dashboardData.modules}
                quarters={dashboardData.quarters}
                entries={entries}
                globals={dashboardData.globals}
                selectedCode={selectedModule}
                onSelectCode={setSelectedModule}
                subMode={moduleSubMode}
                onChangeSubMode={setModuleSubMode}
                onOpenAddModal={(code) => openAddModal(code)}
                onOpenAddModule={() => setIsAddModuleOpen(true)}
                onOpenEditObjectif={(code) => openEditObjectifModal(code)}
                onOpenEditAxu={(code) => openEditAxuModal(code)}
              />
            )}

            {activeTab === 'quarters' && (
              <QuarterlyView
                year={programYear}
                modules={dashboardData.modules}
                quarters={dashboardData.quarters}
                entries={entries}
                globals={dashboardData.globals}
                onSelectModule={openModuleDashboard}
              />
            )}

            {activeTab === 'monthly' && (
              <MonthlyView
                year={programYear}
                monthly={dashboardData.monthly}
                modules={dashboardData.modules}
                entries={entries}
                globals={dashboardData.globals}
                onOpenAddForMonth={(moisNum, moduleCode) =>
                  openAddModal(moduleCode, moisNum)
                }
              />
            )}

            {activeTab === 'planning' && (
              <PlanningView
                year={programYear}
                modules={dashboardData.modules}
                globals={dashboardData.globals}
                sessions={plannedSessions}
                onSaveSession={handleSavePlannedSession}
                onUpdateStatus={handleUpdatePlannedStatus}
                onDeleteSession={handleDeletePlannedSession}
                onConvertToRealisation={handleConvertPlannedToRealisation}
                onResetPlanning={handleResetPlanning}
                onClearPlanning={handleClearPlanning}
              />
            )}

            {activeTab === 'regional-planning' && (
              <RegionalPlanningView year={programYear} operatorName={operatorName} />
            )}

            {activeTab === 'history' && (
              <HistoryView
                year={programYear}
                entries={entries}
                modules={dashboardData.modules}
                auditEvents={auditEvents}
                onRemoveEntry={handleRemoveEntry}
                onUpdateEntryStatus={handleUpdateEntryStatus}
                onResetAll={handleResetAllEntries}
                onOpenAddModal={(code) => openAddModal(code)}
              />
            )}

            {activeTab === 'report' && (
              <TrainingReportApp
                autoSyncEnabled={autoSyncFromReport}
                onSyncReportToDashboard={handleSyncReportToDashboard}
              />
            )}

            {activeTab === 'syllabus' && <SyllabusManagerView />}

            {activeTab === 'certificates' && (
              <CertificatesView
                year={programYear}
                modules={dashboardData.modules}
                entries={entries}
              />
            )}

            {activeTab === 'methodology' && <MethodologyView />}
          </main>
        </div>

        <AddParticipantsModal
          isOpen={isAddModalOpen}
          onClose={() => setIsAddModalOpen(false)}
          year={programYear}
          initialModuleCode={modalInitialModule}
          initialMoisNum={modalInitialMonth}
          modules={dashboardData.modules}
          monthly={dashboardData.monthly}
          entries={entries}
          onAddEntry={handleAddEntry}
          onRemoveEntry={handleRemoveEntry}
          onUpdateEntryStatus={handleUpdateEntryStatus}
          onResetAll={handleResetAllEntries}
          autoSyncFromReport={autoSyncFromReport}
          onToggleAutoSyncFromReport={handleToggleAutoSyncFromReport}
          onSyncDraftReportNow={handleSyncDraftReportNow}
        />

        <EditObjectifModal
          isOpen={isEditObjectifOpen}
          onClose={() => setIsEditObjectifOpen(false)}
          initialModuleCode={editObjectifModule}
          currentYear={programYear}
          modules={dashboardData.modules}
          objectifOverrides={objectifOverrides}
          onSaveObjectif={handleSaveObjectif}
          onResetObjectifs={handleResetObjectifs}
        />

        <EditAxuModal
          isOpen={isEditAxuOpen}
          onClose={() => setIsEditAxuOpen(false)}
          initialModuleCode={editAxuModule}
          modules={dashboardData.modules}
          entries={entries}
          axuOverrides={axuOverrides}
          onSaveAxu={handleSaveAxu}
          onResetAxu={handleResetAxu}
        />

        <AddModuleModal
          isOpen={isAddModuleOpen}
          onClose={() => setIsAddModuleOpen(false)}
          year={programYear}
          existingModules={dashboardData.modules}
          customModules={customModules}
          onAddModule={handleAddCustomModule}
          onRemoveCustomModule={handleRemoveCustomModule}
        />

        <ConfirmDeleteHistoryModal
          target={deleteHistoryTarget}
          onClose={() => setDeleteHistoryTarget(null)}
          onConfirmDeleteSingle={performRemoveEntry}
          onConfirmResetAll={performResetAllEntries}
          onConfirmResetPlanning={performResetPlanning}
          onConfirmClearPlanning={performClearPlanning}
        />
      </div>
    </div>
  );

  return (
    <APIProvider
      apiKey={GOOGLE_MAPS_API_KEY}
      language="fr"
      region="MG"
      libraries={['routes', 'marker']}
    >
      {appBody}
    </APIProvider>
  );
}
