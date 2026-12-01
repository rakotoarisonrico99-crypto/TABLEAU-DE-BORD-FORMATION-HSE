import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eraser,
  FileSpreadsheet,
  FileText,
  History,
  Plus,
  RefreshCw,
  Users,
  X,
} from 'lucide-react';
import {
  MONTHLY_DATA,
  ModuleCode,
  ModuleRecord,
  MonthlyRecord,
  ParticipantDetailItem,
  ParticipantEntry,
  REPORT_STATUS_META,
  REPORT_STATUS_ORDER,
  RealisationType,
  ReportStatus,
  addDaysToIsoDate,
  computeAbsenteismeRate,
  formatDateFR,
  formatDateRangeFR,
  formatNumberFR,
  getQuarterForMonth,
  isTwoDayModule,
} from '../data/hse2026Data';
import { downloadHistoryExcel } from '../data/excelExport';
import {
  KNOWN_EMPLOYEES_DIRECTORY,
  buildCombinedParticipants,
  findEmployeeByMatricule,
  findEmployeeByName,
} from '../data/participantsDirectory';
import {
  DEFAULT_HISTORY_FILTERS,
  HistoryFilterBar,
  HistoryFiltersState,
  filterHistoryEntries,
  hasActiveHistoryFilters,
} from './HistoryFilterBar';
import { HistoryTable } from './HistoryTable';
import { ParticipantsDirectoryPanel } from './ParticipantsDirectoryPanel';
import { findMatchingExistingSessions } from '../utils/duplicateSessions';
import {
  buildDashboardEntryPayloadFromReport,
  getOrCreateReportSyncId,
  loadActiveTrainingReportDraft,
} from '../utils/reportToDashboardSync';

interface AddParticipantsModalProps {
  isOpen: boolean;
  onClose: () => void;
  year: number;
  initialModuleCode?: ModuleCode;
  initialMoisNum?: number;
  modules: ModuleRecord[];
  monthly: MonthlyRecord[];
  entries: ParticipantEntry[];
  onAddEntry: (entry: Omit<ParticipantEntry, 'id' | 'createdAt'>) => ParticipantEntry | void;
  onRemoveEntry: (id: string) => void;
  onUpdateEntryStatus?: (id: string, status: ReportStatus) => void;
  onResetAll?: () => void;
  autoSyncFromReport?: boolean;
  onToggleAutoSyncFromReport?: (enabled: boolean) => void;
  onSyncDraftReportNow?: () => { synced: boolean; message: string } | void;
}

const LIEU_PRESETS = [
  'CAMPUS - Salle AMBONDRONA',
  'CAMPUS - Salle BARIKADIMY',
  'CAMPUS - Salle INSCAE',
  'CAMPUS - Rooftop',
  'CAMPUS - Salle Lazaret',
  'CAMPUS - Salle CODIR',
  'ANALAKELY - Rooftop',
  'ANALAKELY - Salle Miarinarivo Itasy',
] as const;

const OTHER_LOCATION_VALUE = '__AUTRE__';

function buildDefaultDate(year: number, moisNum: number): string {
  const mm = String(moisNum).padStart(2, '0');
  const today = new Date();
  if (today.getFullYear() === year && today.getMonth() + 1 === moisNum) {
    return `${year}-${mm}-${String(today.getDate()).padStart(2, '0')}`;
  }
  return `${year}-${mm}-15`;
}

interface DraftParticipantRow {
  matricule: string;
  nomPrenoms: string;
  fonction: string;
}

const MAX_DRAFT_ROWS_PER_STATUS = 200;

export const AddParticipantsModal: React.FC<AddParticipantsModalProps> = ({
  isOpen,
  onClose,
  year,
  initialModuleCode = 'OPSH',
  initialMoisNum = 11,
  modules,
  monthly,
  entries,
  onAddEntry,
  onRemoveEntry,
  onUpdateEntryStatus,
  onResetAll,
  autoSyncFromReport = true,
  onToggleAutoSyncFromReport,
  onSyncDraftReportNow,
}) => {
  const [modalTab, setModalTab] = useState<'new' | 'participants' | 'history'>('new');
  const [reportSyncFeedback, setReportSyncFeedback] = useState<string | null>(null);
  const [moduleCode, setModuleCode] = useState<ModuleCode>(initialModuleCode);
  const [dateFormation, setDateFormation] = useState<string>(
    buildDefaultDate(year, initialMoisNum),
  );
  const [dateFin, setDateFin] = useState<string>(() => {
    const start = buildDefaultDate(year, initialMoisNum);
    return isTwoDayModule(initialModuleCode, modules) ? addDaysToIsoDate(start, 1) : start;
  });
  const [moisNum, setMoisNum] = useState<number>(initialMoisNum);
  const [type, setType] = useState<RealisationType>('interne');
  const [participants, setParticipants] = useState<string>('10');
  const [absentCount, setAbsentCount] = useState<string>('0');
  const [presentRows, setPresentRows] = useState<DraftParticipantRow[]>([]);
  const [absentRows, setAbsentRows] = useState<DraftParticipantRow[]>([]);
  const [lieuSelection, setLieuSelection] = useState<string>('');
  const [customLieu, setCustomLieu] = useState<string>('');
  const [reportStatus, setReportStatus] = useState<ReportStatus>('en_attente');
  const [note, setNote] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [historyFilters, setHistoryFilters] =
    useState<HistoryFiltersState>(DEFAULT_HISTORY_FILTERS);

  const filteredHistoryEntries = useMemo(
    () => filterHistoryEntries(entries, historyFilters),
    [entries, historyFilters],
  );
  const isHistoryFiltered = hasActiveHistoryFilters(historyFilters);

  const combinedParticipantsCount = useMemo(
    () => buildCombinedParticipants(year, entries).length,
    [year, entries],
  );

  const modulesRef = useRef(modules);
  modulesRef.current = modules;

  const activeDraftSummary = useMemo(() => {
    if (!isOpen) return null;
    const draft = loadActiveTrainingReportDraft();
    if (!draft) return null;
    const syncId = getOrCreateReportSyncId();
    const built = buildDashboardEntryPayloadFromReport(draft, modules, syncId);
    const syncedEntry = entries.find((e) => e.id === built.entryId);
    const matchingExisting = findMatchingExistingSessions(entries, built.payload);
    return {
      draft,
      built,
      isSyncedInEntries: Boolean(syncedEntry),
      isCoveredInBaseline: built.isUntouchedDefault || matchingExisting.length > 0,
    };
  }, [isOpen, modules, entries, modalTab]);

  useEffect(() => {
    if (isOpen) {
      const start = buildDefaultDate(year, initialMoisNum);
      setModalTab('new');
      setReportSyncFeedback(null);
      setModuleCode(initialModuleCode);
      setMoisNum(initialMoisNum);
      setDateFormation(start);
      setDateFin(
        isTwoDayModule(initialModuleCode, modulesRef.current)
          ? addDaysToIsoDate(start, 1)
          : start,
      );
      setParticipants('10');
      setAbsentCount('0');
      setPresentRows([]);
      setAbsentRows([]);
      setLieuSelection('');
      setCustomLieu('');
      setReportStatus('en_attente');
      setNote('');
      setError(null);
      setSuccessMsg(null);
      setHistoryFilters(DEFAULT_HISTORY_FILTERS);
    }
  }, [isOpen, year, initialModuleCode, initialMoisNum]);

  if (!isOpen) return null;

  const handleLoadDraftIntoForm = () => {
    if (!activeDraftSummary) return;
    const { payload } = activeDraftSummary.built;
    setModuleCode(payload.moduleCode);
    setMoisNum(payload.moisNum);
    setDateFormation(payload.dateFormation);
    setDateFin(payload.dateFin || payload.dateFormation);
    setType(payload.type);
    setParticipants(String(payload.participants));
    setAbsentCount(String(payload.absentCount));

    const nextPresent: DraftParticipantRow[] = [];
    const nextAbsent: DraftParticipantRow[] = [];
    (payload.participantDetails || []).forEach((d) => {
      const row: DraftParticipantRow = {
        matricule: d.matricule,
        nomPrenoms: d.nomPrenoms,
        fonction: d.fonction,
      };
      if (d.statut === 'Absent') nextAbsent.push(row);
      else nextPresent.push(row);
    });
    setPresentRows(nextPresent);
    setAbsentRows(nextAbsent);

    const rawLieu = (payload.lieuFormation || '').trim();
    if (!rawLieu) {
      setLieuSelection('');
      setCustomLieu('');
    } else if (LIEU_PRESETS.includes(rawLieu as (typeof LIEU_PRESETS)[number])) {
      setLieuSelection(rawLieu);
      setCustomLieu('');
    } else {
      setLieuSelection(OTHER_LOCATION_VALUE);
      setCustomLieu(rawLieu);
    }
    setReportStatus(payload.reportStatus || 'en_cours');
    setNote(payload.note || '');
    setError(null);
    setSuccessMsg(null);
    setModalTab('new');
    setReportSyncFeedback('Formulaire pré-rempli depuis la rédaction du rapport.');
  };

  const handleSyncDraftButtonClick = () => {
    if (!onSyncDraftReportNow) return;
    const res = onSyncDraftReportNow();
    if (res && typeof res === 'object' && 'message' in res) {
      setReportSyncFeedback(res.message);
    } else {
      setReportSyncFeedback('Session du rapport enregistrée dans le tableau de bord.');
    }
  };

  const currentModule = modules.find((m) => m.code === moduleCode) ?? modules[0];
  const currentMonth = monthly.find((m) => m.moisNum === moisNum) ?? MONTHLY_DATA[10];
  const quarter = getQuarterForMonth(moisNum);
  const isTwoDay = isTwoDayModule(moduleCode, modules);
  const autoHours = currentModule.heuresParSession ?? (isTwoDay ? 16 : 0);

  const parsedPresents = Number.parseInt(participants, 10);
  const validPresents = Number.isFinite(parsedPresents) && parsedPresents >= 0 ? parsedPresents : 0;
  const parsedAbsents = Number.parseInt(absentCount, 10);
  const validAbsents = Number.isFinite(parsedAbsents) && parsedAbsents >= 0 ? parsedAbsents : 0;

  const projectedModuleTotal = currentModule.totalRealise + validPresents;
  const projectedModulePct =
    currentModule.objectif > 0 ? (projectedModuleTotal / currentModule.objectif) * 100 : 0;
  const previewAbsentRate = computeAbsenteismeRate(validPresents, validAbsents);

  const resolvedPreviewLieu =
    lieuSelection === OTHER_LOCATION_VALUE ? customLieu.trim() : lieuSelection.trim();
  const duplicateMatches = findMatchingExistingSessions(entries, {
    moduleCode,
    intituleFormation: currentModule.module,
    dateFormation,
    dateFin: isTwoDay ? dateFin : undefined,
    type,
    lieuFormation: resolvedPreviewLieu || undefined,
    participants: validPresents,
    absentCount: validAbsents,
  });

  const handleModuleChange = (nextCode: ModuleCode) => {
    setModuleCode(nextCode);
    setDateFin(isTwoDayModule(nextCode, modules) ? addDaysToIsoDate(dateFormation, 1) : dateFormation);
    setSuccessMsg(null);
  };

  const handleDateChange = (nextDate: string) => {
    setDateFormation(nextDate);
    setDateFin(isTwoDayModule(moduleCode, modules) ? addDaysToIsoDate(nextDate, 1) : nextDate);
    setSuccessMsg(null);
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(nextDate);
    if (match) {
      const m = Number.parseInt(match[2], 10);
      if (m >= 1 && m <= 12) {
        setMoisNum(m);
      }
    }
  };

  const displayPresentCount = Math.min(validPresents, MAX_DRAFT_ROWS_PER_STATUS);
  const displayAbsentCount = Math.min(validAbsents, MAX_DRAFT_ROWS_PER_STATUS);

  const updateDraftRow = (
    statusKind: 'present' | 'absent',
    index: number,
    field: keyof DraftParticipantRow,
    value: string,
  ) => {
    const updater = (prev: DraftParticipantRow[]): DraftParticipantRow[] => {
      const next = [...prev];
      while (next.length <= index) {
        next.push({ matricule: '', nomPrenoms: '', fonction: '' });
      }
      const current = { ...next[index], [field]: value };

      if (field === 'matricule') {
        const match = findEmployeeByMatricule(value);
        if (match) {
          if (!current.nomPrenoms.trim()) current.nomPrenoms = match.nomPrenoms;
          if (!current.fonction.trim()) current.fonction = match.fonction;
        }
      } else if (field === 'nomPrenoms') {
        const match = findEmployeeByName(value);
        if (match) {
          if (!current.matricule.trim()) current.matricule = match.matricule;
          if (!current.fonction.trim()) current.fonction = match.fonction;
        }
      }

      next[index] = current;
      return next;
    };

    if (statusKind === 'present') {
      setPresentRows(updater);
    } else {
      setAbsentRows(updater);
    }
    setSuccessMsg(null);
  };

  const filledPresentCount = Array.from({ length: displayPresentCount }).filter((_, idx) => {
    const r = presentRows[idx];
    return Boolean(r && (r.matricule.trim() || r.nomPrenoms.trim() || r.fonction.trim()));
  }).length;

  const filledAbsentCount = Array.from({ length: displayAbsentCount }).filter((_, idx) => {
    const r = absentRows[idx];
    return Boolean(r && (r.matricule.trim() || r.nomPrenoms.trim() || r.fonction.trim()));
  }).length;

  const totalFilledDraftRows = filledPresentCount + filledAbsentCount;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dateFormation) {
      setError('Veuillez sélectionner la date de formation.');
      return;
    }
    if (isTwoDay && (!dateFin || dateFin < dateFormation)) {
      setError('La date de fin doit être postérieure ou égale à la date de début.');
      return;
    }
    if (!Number.isFinite(parsedPresents) || parsedPresents < 0) {
      setError('Le nombre de participants présents doit être supérieur ou égal à 0.');
      return;
    }
    if (!Number.isFinite(parsedAbsents) || parsedAbsents < 0) {
      setError('Le nombre de participants absents doit être supérieur ou égal à 0.');
      return;
    }
    if (parsedPresents === 0 && parsedAbsents === 0) {
      setError('Saisissez au moins un participant présent ou absent.');
      return;
    }

    const resolvedLieu =
      lieuSelection === OTHER_LOCATION_VALUE ? customLieu.trim() : lieuSelection.trim();
    const resolvedDateFin = isTwoDay ? dateFin : undefined;
    const resolvedDureeTexte = isTwoDay
      ? `${autoHours} h (2 jours)`
      : autoHours > 0
        ? `${autoHours} h (1 jour)`
        : undefined;

    const collectedDetails: ParticipantDetailItem[] = [];
    for (let i = 0; i < displayPresentCount; i += 1) {
      const r = presentRows[i];
      if (!r) continue;
      const mat = r.matricule.trim();
      const nom = r.nomPrenoms.trim();
      const fct = r.fonction.trim();
      if (mat || nom || fct) {
        collectedDetails.push({
          matricule: mat,
          nomPrenoms: nom,
          fonction: fct,
          statut: 'Présent',
        });
      }
    }
    for (let i = 0; i < displayAbsentCount; i += 1) {
      const r = absentRows[i];
      if (!r) continue;
      const mat = r.matricule.trim();
      const nom = r.nomPrenoms.trim();
      const fct = r.fonction.trim();
      if (mat || nom || fct) {
        collectedDetails.push({
          matricule: mat,
          nomPrenoms: nom,
          fonction: fct,
          statut: 'Absent',
        });
      }
    }

    const payload: Omit<ParticipantEntry, 'id' | 'createdAt'> = {
      moduleCode,
      moisNum,
      dateFormation,
      dateFin: resolvedDateFin,
      intituleFormation: currentModule.module,
      type,
      participants: parsedPresents,
      absentCount: parsedAbsents,
      lieuFormation: resolvedLieu || undefined,
      dureeHeures: autoHours,
      dureeTexte: resolvedDureeTexte,
      reportStatus,
      note: note.trim() || undefined,
      participantDetails: collectedDetails.length > 0 ? collectedDetails : undefined,
    };

    const created = onAddEntry(payload);
    const entryForExport: ParticipantEntry = created ?? {
      ...payload,
      id: `${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    downloadHistoryExcel([entryForExport, ...entries], year);

    setPresentRows([]);
    setAbsentRows([]);
    setLieuSelection('');
    setCustomLieu('');
    setReportStatus('en_attente');
    setNote('');
    setError(null);
    setSuccessMsg(
      `Session enregistrée pour ${currentModule.code} (${formatDateRangeFR(dateFormation, resolvedDateFin)})${
        collectedDetails.length > 0
          ? ` avec ${collectedDetails.length} participant${collectedDetails.length > 1 ? 's' : ''} nominatif${collectedDetails.length > 1 ? 's' : ''}`
          : ''
      }. Le tableau de bord a été mis à jour et le fichier Excel téléchargé.`,
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-participants-title"
    >
      <div
        className={`bg-white border border-slate-200 border-t-[3px] border-t-[#FFD100] rounded-xl w-full ${
          modalTab === 'participants'
            ? 'max-w-6xl'
            : modalTab === 'history'
              ? 'max-w-5xl'
              : 'max-w-4xl'
        } max-h-[92vh] overflow-y-auto shadow-xl transition-all`}
      >
        {/* Header */}
        <div className="px-6 pt-5 pb-4 flex items-start justify-between gap-4">
          <div>
            <h2 id="add-participants-title" className="text-lg font-bold text-[#0B1F3A]">
              Ajouter des participants & suivi d’absentéisme
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Les présents mettent à jour automatiquement les KPI, graphiques et tableaux du programme {year}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-900 rounded-md transition-colors"
            aria-label="Fermer la fenêtre"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="px-6 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setModalTab('new')}
              className={`inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold border-b-[3px] rounded-t-lg transition-colors whitespace-nowrap shrink-0 ${
                modalTab === 'new'
                  ? 'border-[#003B82] text-[#003B82] bg-[#F4F7FC]'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <Plus className="w-4 h-4" />
              Nouvel ajout
            </button>
            <button
              type="button"
              onClick={() => setModalTab('participants')}
              className={`inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold border-b-[3px] rounded-t-lg transition-colors whitespace-nowrap shrink-0 ${
                modalTab === 'participants'
                  ? 'border-[#003B82] text-[#003B82] bg-[#F4F7FC]'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <Users className="w-4 h-4" />
              Consulter les participants ({combinedParticipantsCount})
            </button>
            <button
              type="button"
              onClick={() => setModalTab('history')}
              className={`inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold border-b-[3px] rounded-t-lg transition-colors whitespace-nowrap shrink-0 ${
                modalTab === 'history'
                  ? 'border-[#003B82] text-[#003B82] bg-[#F4F7FC]'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <History className="w-4 h-4" />
              Historique des ajouts ({entries.length})
            </button>
          </div>

          {modalTab === 'history' && (
            <button
              type="button"
              onClick={() => downloadHistoryExcel(filteredHistoryEntries, year)}
              disabled={filteredHistoryEntries.length === 0}
              className="mb-1.5 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Télécharger Excel (.xlsx)
            </button>
          )}
        </div>

        {/* Synchronisation au téléchargement du PDF depuis Rapport de formation */}
        {activeDraftSummary && (
          <div className="px-6 py-2.5 bg-[#F4F7FC] border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200 text-indigo-800 font-semibold text-[11px] shrink-0">
                <FileText className="w-3 h-3" />
                Rapport de formation
              </span>
              {activeDraftSummary.built.payload.participants === 0 &&
              activeDraftSummary.built.payload.absentCount === 0 ? (
                <span className="text-slate-600 truncate">
                  Rapport initialisé — les participants seront enregistrés dès le téléchargement du PDF.
                </span>
              ) : (
                <>
                  <span className="text-slate-700 truncate">
                    <strong className="text-[#0B1F3A]">
                      {activeDraftSummary.built.payload.moduleCode}
                    </strong>
                    {' · '}
                    {formatDateRangeFR(
                      activeDraftSummary.built.payload.dateFormation,
                      activeDraftSummary.built.payload.dateFin,
                    )}
                    {activeDraftSummary.built.payload.lieuFormation
                      ? ` · ${activeDraftSummary.built.payload.lieuFormation}`
                      : ''}
                    {' · '}
                    <span className="font-mono font-semibold text-emerald-700">
                      {activeDraftSummary.built.payload.participants} présent(s)
                    </span>
                    {activeDraftSummary.built.payload.absentCount > 0 && (
                      <span className="font-mono font-semibold text-rose-700">
                        {`, ${activeDraftSummary.built.payload.absentCount} absent(s)`}
                      </span>
                    )}
                  </span>

                  {activeDraftSummary.isSyncedInEntries ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 font-medium text-[11px]">
                      <CheckCircle2 className="w-3 h-3" />
                      Enregistré
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 font-medium text-[11px]">
                      En attente du téléchargement PDF
                    </span>
                  )}
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {onToggleAutoSyncFromReport && (
                <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 cursor-pointer select-none bg-white border border-slate-200 rounded-md px-2 py-1">
                  <input
                    type="checkbox"
                    checked={autoSyncFromReport}
                    onChange={(e) => onToggleAutoSyncFromReport(e.target.checked)}
                    className="rounded border-slate-300 text-[#003B82] focus:ring-[#003B82]"
                  />
                  <span>Enregistrement auto au PDF</span>
                </label>
              )}

              {onSyncDraftReportNow &&
                (activeDraftSummary.built.payload.participants > 0 ||
                  activeDraftSummary.built.payload.absentCount > 0) && (
                  <button
                    type="button"
                    onClick={handleSyncDraftButtonClick}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-[#003B82] hover:bg-[#002B61] rounded-md transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw className="w-3 h-3" />
                    {activeDraftSummary.isSyncedInEntries
                      ? 'Actualiser depuis le rapport'
                      : 'Enregistrer depuis le rapport'}
                  </button>
                )}

              {modalTab === 'new' &&
                (activeDraftSummary.built.payload.participants > 0 ||
                  activeDraftSummary.built.payload.absentCount > 0) && (
                  <button
                    type="button"
                    onClick={handleLoadDraftIntoForm}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#003B82] bg-white hover:bg-blue-50 border border-[#BFDBFE] rounded-md transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Pré-remplir le formulaire
                  </button>
                )}
            </div>

            {reportSyncFeedback && (
              <div className="w-full text-[11px] font-medium text-emerald-700 flex items-center gap-1.5 pt-0.5">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>{reportSyncFeedback}</span>
              </div>
            )}
          </div>
        )}

        {/* Tab 1: Nouvel ajout */}
        {modalTab === 'new' && (
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {error && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">
                {error}
              </div>
            )}

            {successMsg && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900 flex flex-wrap items-center justify-between gap-3">
                <span>{successMsg}</span>
                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => setModalTab('participants')}
                    className="font-semibold underline underline-offset-2 whitespace-nowrap"
                  >
                    Consulter les participants
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalTab('history')}
                    className="font-semibold underline underline-offset-2 whitespace-nowrap"
                  >
                    Voir l’historique
                  </button>
                </div>
              </div>
            )}

            {/* Intitulé de la formation (Module) */}
            <div>
              <label htmlFor="entry-module" className="block text-xs font-medium text-slate-700 mb-1.5">
                Intitulé de la formation (Module)
              </label>
              <select
                id="entry-module"
                value={moduleCode}
                onChange={(e) => handleModuleChange(e.target.value as ModuleCode)}
                className="w-full text-xs font-medium bg-white border border-slate-300 rounded-lg px-3 py-2.5 text-slate-900 focus-visible:outline-2 focus-visible:outline-[#003B82]"
              >
                {modules.map((m) => (
                  <option key={m.code} value={m.code}>
                    {m.code} — {m.module} ({m.totalRealise} / {m.objectif})
                    {isTwoDayModule(m.code, modules) ? ' · 2 jours' : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* Date de formation + Type de réalisation */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className={isTwoDay ? 'grid grid-cols-2 gap-2' : ''}>
                  <div>
                    <label htmlFor="entry-date" className="block text-xs font-medium text-slate-700 mb-1.5">
                      {isTwoDay ? 'Date de début' : 'Date de formation'}
                    </label>
                    <input
                      id="entry-date"
                      type="date"
                      value={dateFormation}
                      onChange={(e) => handleDateChange(e.target.value)}
                      className="w-full text-xs font-mono bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus-visible:outline-2 focus-visible:outline-[#003B82]"
                    />
                  </div>
                  {isTwoDay && (
                    <div>
                      <label htmlFor="entry-date-end" className="block text-xs font-medium text-slate-700 mb-1.5">
                        Date de fin (2 j)
                      </label>
                      <input
                        id="entry-date-end"
                        type="date"
                        value={dateFin}
                        min={dateFormation}
                        onChange={(e) => {
                          setDateFin(e.target.value);
                          setSuccessMsg(null);
                        }}
                        className="w-full text-xs font-mono bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus-visible:outline-2 focus-visible:outline-[#003B82]"
                      />
                    </div>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 mt-1.5">
                  {isTwoDay ? (
                    <>
                      <strong className="text-[#003B82]">2 jours automatiques</strong> ({autoHours} h) ·{' '}
                    </>
                  ) : autoHours > 0 ? (
                    <>
                      1 jour ({autoHours} h) ·{' '}
                    </>
                  ) : null}
                  Imputé sur : <strong className="text-slate-800">{currentMonth.mois}</strong> ({quarter})
                </p>
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-700 mb-1.5">
                  Type de réalisation
                </span>
                <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => {
                      setType('interne');
                      setSuccessMsg(null);
                    }}
                    className={`py-2 text-xs font-medium rounded-md transition-colors ${
                      type === 'interne'
                        ? 'bg-white text-[#003B82] shadow-xs font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Interne
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setType('axu');
                      setSuccessMsg(null);
                    }}
                    className={`py-2 text-xs font-medium rounded-md transition-colors ${
                      type === 'axu'
                        ? 'bg-white text-[#B47B00] shadow-xs font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Partenaire AXU
                  </button>
                </div>
              </div>
            </div>

            {/* Participants présents + Participants absents + Lieu de formation */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="entry-count" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Participants présents
                </label>
                <input
                  id="entry-count"
                  type="number"
                  min={0}
                  step={1}
                  value={participants}
                  onChange={(e) => {
                    setParticipants(e.target.value);
                    setSuccessMsg(null);
                  }}
                  className="w-full text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus-visible:outline-2 focus-visible:outline-[#003B82]"
                />
              </div>

              <div>
                <label htmlFor="entry-absent" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Participants absents
                </label>
                <input
                  id="entry-absent"
                  type="number"
                  min={0}
                  step={1}
                  value={absentCount}
                  onChange={(e) => {
                    setAbsentCount(e.target.value);
                    setSuccessMsg(null);
                  }}
                  className="w-full text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus-visible:outline-2 focus-visible:outline-[#003B82]"
                />
              </div>

              <div>
                <label htmlFor="entry-location" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Lieu de formation
                </label>
                <select
                  id="entry-location"
                  value={lieuSelection}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setLieuSelection(nextVal);
                    if (nextVal !== OTHER_LOCATION_VALUE) {
                      setCustomLieu('');
                    }
                    setSuccessMsg(null);
                  }}
                  className="w-full text-xs bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus-visible:outline-2 focus-visible:outline-[#003B82]"
                >
                  <option value="">Sélectionner un lieu...</option>
                  {LIEU_PRESETS.map((lieu) => (
                    <option key={lieu} value={lieu}>
                      {lieu}
                    </option>
                  ))}
                  <option value={OTHER_LOCATION_VALUE}>Autre (à taper manuellement)</option>
                </select>
                {lieuSelection === OTHER_LOCATION_VALUE && (
                  <input
                    id="entry-location-custom"
                    type="text"
                    value={customLieu}
                    onChange={(e) => setCustomLieu(e.target.value)}
                    placeholder="Taper le lieu de formation..."
                    aria-label="Autre lieu de formation"
                    autoFocus
                    className="mt-2 w-full text-xs bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-[#003B82]"
                  />
                )}
              </div>
            </div>

            {/* Dynamic Nominative Participant Lines based on Present & Absent counts */}
            <div className="border border-slate-200 rounded-lg overflow-hidden bg-white">
              <div className="px-4 py-2.5 bg-[#F4F7FC] border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-[#0B1F3A] flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[#003B82]" />
                    Liste des participants à remplir ({displayPresentCount + displayAbsentCount} ligne
                    {displayPresentCount + displayAbsentCount > 1 ? 's' : ''})
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    <span className="text-emerald-700 font-medium">{displayPresentCount} présent{displayPresentCount > 1 ? 's' : ''}</span>
                    {' · '}
                    <span className="text-rose-700 font-medium">{displayAbsentCount} absent{displayAbsentCount > 1 ? 's' : ''}</span>
                    {' · '}
                    {totalFilledDraftRows} renseignée{totalFilledDraftRows > 1 ? 's' : ''} (saisie d’un matricule connu pré-remplit nom et poste)
                  </p>
                </div>
                {totalFilledDraftRows > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPresentRows([]);
                      setAbsentRows([]);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:text-rose-700 bg-white border border-slate-200 rounded-md hover:border-rose-200 transition-colors"
                  >
                    <Eraser className="w-3 h-3" />
                    Vider les lignes
                  </button>
                )}
              </div>

              <datalist id="hse-known-matricules">
                {KNOWN_EMPLOYEES_DIRECTORY.filter((emp) => emp.matricule).map((emp) => (
                  <option key={`mat-${emp.matricule}`} value={emp.matricule}>
                    {emp.nomPrenoms} — {emp.fonction}
                  </option>
                ))}
              </datalist>
              <datalist id="hse-known-names">
                {KNOWN_EMPLOYEES_DIRECTORY.map((emp, idx) => (
                  <option key={`nom-${emp.matricule || idx}`} value={emp.nomPrenoms}>
                    {emp.matricule ? `${emp.matricule} · ` : ''}
                    {emp.fonction}
                  </option>
                ))}
              </datalist>

              {displayPresentCount + displayAbsentCount === 0 ? (
                <div className="px-4 py-4 text-xs text-slate-500 text-center">
                  Indiquez le nombre de participants présents ou absents ci-dessus pour afficher les lignes à remplir.
                </div>
              ) : (
                <div className="max-h-[260px] overflow-y-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-slate-500">
                      <tr>
                        <th className="py-2 px-3 text-left font-medium w-9">#</th>
                        <th className="py-2 px-2 text-left font-medium w-24">Statut</th>
                        <th className="py-2 px-2 text-left font-medium w-32">Matricule</th>
                        <th className="py-2 px-2 text-left font-medium">Nom & Prénoms</th>
                        <th className="py-2 px-3 text-left font-medium">Poste / Fonction</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {Array.from({ length: displayPresentCount }).map((_, idx) => {
                        const row = presentRows[idx] ?? { matricule: '', nomPrenoms: '', fonction: '' };
                        return (
                          <tr key={`present-row-${idx}`} className="hover:bg-emerald-50/20">
                            <td className="py-1.5 px-3 font-mono tabular-nums text-slate-400">
                              {idx + 1}
                            </td>
                            <td className="py-1.5 px-2 whitespace-nowrap">
                              <span className="inline-flex items-center px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold text-[11px]">
                                Présent
                              </span>
                            </td>
                            <td className="py-1.5 px-2">
                              <input
                                type="text"
                                list="hse-known-matricules"
                                value={row.matricule}
                                onChange={(e) =>
                                  updateDraftRow('present', idx, 'matricule', e.target.value)
                                }
                                placeholder="Matricule"
                                aria-label={`Matricule participant présent ${idx + 1}`}
                                className="w-full text-xs font-mono bg-white border border-slate-200 rounded px-2 py-1 text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-[#003B82]"
                              />
                            </td>
                            <td className="py-1.5 px-2">
                              <input
                                type="text"
                                list="hse-known-names"
                                value={row.nomPrenoms}
                                onChange={(e) =>
                                  updateDraftRow('present', idx, 'nomPrenoms', e.target.value)
                                }
                                placeholder="Nom et prénoms"
                                aria-label={`Nom et prénoms participant présent ${idx + 1}`}
                                className="w-full text-xs bg-white border border-slate-200 rounded px-2 py-1 text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-[#003B82]"
                              />
                            </td>
                            <td className="py-1.5 px-3">
                              <input
                                type="text"
                                value={row.fonction}
                                onChange={(e) =>
                                  updateDraftRow('present', idx, 'fonction', e.target.value)
                                }
                                placeholder="Poste / Fonction"
                                aria-label={`Poste participant présent ${idx + 1}`}
                                className="w-full text-xs bg-white border border-slate-200 rounded px-2 py-1 text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-[#003B82]"
                              />
                            </td>
                          </tr>
                        );
                      })}
                      {Array.from({ length: displayAbsentCount }).map((_, idx) => {
                        const row = absentRows[idx] ?? { matricule: '', nomPrenoms: '', fonction: '' };
                        return (
                          <tr key={`absent-row-${idx}`} className="hover:bg-rose-50/20">
                            <td className="py-1.5 px-3 font-mono tabular-nums text-slate-400">
                              {displayPresentCount + idx + 1}
                            </td>
                            <td className="py-1.5 px-2 whitespace-nowrap">
                              <span className="inline-flex items-center px-2 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-700 font-semibold text-[11px]">
                                Absent
                              </span>
                            </td>
                            <td className="py-1.5 px-2">
                              <input
                                type="text"
                                list="hse-known-matricules"
                                value={row.matricule}
                                onChange={(e) =>
                                  updateDraftRow('absent', idx, 'matricule', e.target.value)
                                }
                                placeholder="Matricule"
                                aria-label={`Matricule participant absent ${idx + 1}`}
                                className="w-full text-xs font-mono bg-white border border-slate-200 rounded px-2 py-1 text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-[#003B82]"
                              />
                            </td>
                            <td className="py-1.5 px-2">
                              <input
                                type="text"
                                list="hse-known-names"
                                value={row.nomPrenoms}
                                onChange={(e) =>
                                  updateDraftRow('absent', idx, 'nomPrenoms', e.target.value)
                                }
                                placeholder="Nom et prénoms"
                                aria-label={`Nom et prénoms participant absent ${idx + 1}`}
                                className="w-full text-xs bg-white border border-slate-200 rounded px-2 py-1 text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-[#003B82]"
                              />
                            </td>
                            <td className="py-1.5 px-3">
                              <input
                                type="text"
                                value={row.fonction}
                                onChange={(e) =>
                                  updateDraftRow('absent', idx, 'fonction', e.target.value)
                                }
                                placeholder="Poste / Fonction"
                                aria-label={`Poste participant absent ${idx + 1}`}
                                className="w-full text-xs bg-white border border-slate-200 rounded px-2 py-1 text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-[#003B82]"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              {(validPresents > MAX_DRAFT_ROWS_PER_STATUS ||
                validAbsents > MAX_DRAFT_ROWS_PER_STATUS) && (
                <div className="px-4 py-1.5 bg-amber-50 border-t border-amber-200 text-[11px] text-amber-800">
                  Affichage limité à {MAX_DRAFT_ROWS_PER_STATUS} lignes par statut.
                </div>
              )}
            </div>

            {/* Statut du rapport + Commentaire / session */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="entry-report-status"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Statut du rapport de formation
                </label>
                <select
                  id="entry-report-status"
                  value={reportStatus}
                  onChange={(e) => {
                    setReportStatus(e.target.value as ReportStatus);
                    setSuccessMsg(null);
                  }}
                  className="w-full text-xs bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus-visible:outline-2 focus-visible:outline-[#003B82]"
                >
                  {REPORT_STATUS_ORDER.map((statusKey) => (
                    <option key={statusKey} value={statusKey}>
                      {REPORT_STATUS_META[statusKey].label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="entry-note" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Commentaire / session (optionnel)
                </label>
                <input
                  id="entry-note"
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Ex. Session équipe maintenance"
                  className="w-full text-xs bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-[#003B82]"
                />
              </div>
            </div>

            {duplicateMatches.length > 0 && (
              <div
                role="alert"
                className="p-3.5 bg-rose-50 border border-rose-300 rounded-lg text-xs text-rose-950 space-y-1.5"
              >
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold">
                      Attention : {duplicateMatches.length} session
                      {duplicateMatches.length > 1 ? 's' : ''} strictement identique
                      {duplicateMatches.length > 1 ? 's' : ''} déjà enregistrée
                      {duplicateMatches.length > 1 ? 's' : ''} !
                    </div>
                    <p className="text-[11px] text-rose-800 mt-0.5">
                      Une session existe déjà avec la même date de formation, le même intitulé, la
                      même réalisation, le même lieu, le même nombre de présents, d’absents et le
                      même taux d’absentéisme :
                    </p>
                  </div>
                </div>
                <ul className="pl-6 space-y-1 text-[11px] text-rose-900 list-disc">
                  {duplicateMatches.slice(0, 4).map((dup) => (
                    <li key={dup.id}>
                      <span className="font-mono font-semibold">{dup.moduleCode}</span> ·{' '}
                      {dup.intituleFormation} · {formatDateRangeFR(dup.dateFormation, dup.dateFin)}{' '}
                      · <span className="uppercase">{dup.type}</span> ·{' '}
                      {dup.lieuFormation || 'Lieu non précisé'} ·{' '}
                      <span className="font-mono">
                        {dup.participants} présent{dup.participants > 1 ? 's' : ''},{' '}
                        {dup.absentCount} absent{dup.absentCount > 1 ? 's' : ''} (
                        {formatNumberFR(
                          computeAbsenteismeRate(dup.participants, dup.absentCount),
                          1,
                        )}{' '}
                        %)
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Live Impact Preview Card */}
            <div className="p-4 bg-[#F4F7FC] border border-[#D6E4F7] rounded-lg space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-slate-700">
                  Impact sur <strong className="text-[#0B1F3A]">{currentModule.code}</strong> ·{' '}
                  {isTwoDay ? formatDateRangeFR(dateFormation, dateFin) : formatDateFR(dateFormation)}{' '}
                  ({currentMonth.mois} · {quarter}
                  {isTwoDay ? ` · 2 jours / ${autoHours} h` : autoHours > 0 ? ` · ${autoHours} h` : ''})
                </div>
                <div
                  className={`font-mono font-semibold tabular-nums ${
                    type === 'interne' ? 'text-[#003B82]' : 'text-[#B47B00]'
                  }`}
                >
                  +{validPresents} présent(s) {type === 'interne' ? 'interne' : 'AXU'}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-slate-600">
                <div className="font-mono tabular-nums">
                  Réalisé : {currentModule.totalRealise} →{' '}
                  <strong className="text-slate-900">{projectedModuleTotal}</strong> /{' '}
                  {currentModule.objectif} ({formatNumberFR(projectedModulePct, 1)} %)
                </div>
                <div className="font-mono tabular-nums">
                  Taux d’absentéisme :{' '}
                  <strong className="text-slate-900">{formatNumberFR(previewAbsentRate, 1)} %</strong>
                </div>
              </div>
            </div>

            {/* Footer buttons */}
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
              >
                Fermer
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#003B82] text-white rounded-lg hover:bg-[#002B61] transition-colors"
              >
                <Plus className="w-3.5 h-3.5 text-[#FFD100]" />
                Enregistrer et mettre à jour
              </button>
            </div>
          </form>
        )}

        {/* Tab 2: Consulter les participants */}
        {modalTab === 'participants' && (
          <div>
            <ParticipantsDirectoryPanel
              year={year}
              entries={entries}
              initialMoisNum="ALL"
              resetKey={modalTab}
              maxTableHeightClass="max-h-[430px]"
            />
            <div className="px-6 py-3 border-t border-slate-200 bg-white flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
              >
                Fermer
              </button>
              <button
                type="button"
                onClick={() => setModalTab('new')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#003B82] text-white rounded-lg hover:bg-[#002B61] transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5 text-[#FFD100]" />
                Nouvel ajout
              </button>
            </div>
          </div>
        )}

        {/* Tab 3: Historique des ajouts */}
        {modalTab === 'history' && (
          <div className="p-6 space-y-4">
            <HistoryFilterBar
              entries={entries}
              filteredCount={filteredHistoryEntries.length}
              modules={modules}
              filters={historyFilters}
              onChange={setHistoryFilters}
              compact
            />
            <HistoryTable
              entries={filteredHistoryEntries}
              allEntries={entries}
              year={year}
              onRemoveEntry={onRemoveEntry}
              onUpdateEntryStatus={onUpdateEntryStatus}
              onResetAll={entries.length > 0 ? onResetAll : undefined}
              onOpenAddModal={() => setModalTab('new')}
              compact
              isFiltered={isHistoryFiltered}
              onResetFilters={() => setHistoryFilters(DEFAULT_HISTORY_FILTERS)}
            />
            <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={() => setModalTab('new')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#003B82] text-white rounded-lg hover:bg-[#002B61] transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5 text-[#FFD100]" />
                Nouvel ajout
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
