import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Car,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  FileSpreadsheet,
  Filter,
  Loader2,
  MapPin,
  Plus,
  Route,
  Save,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  MADAGASCAR_LOCALITIES_47,
  MADAGASCAR_LOCALITY_META,
  MadagascarLocality,
  estimateMadagascarTravelLeg,
  getTravelLegKey,
} from '../data/madagascarRegions';
import {
  CollaboratorAvailability,
  ExcelColumnMapping,
  ExcelImportPreviewRow,
  ExcelSheetInspection,
  PlanningConflict,
  REGIONAL_SESSION_STATUS_META,
  REGIONAL_SESSION_STATUS_ORDER,
  RegionalCollaborator,
  RegionalPlannedSession,
  RegionalSessionStatus,
  createSampleRegionalSeed,
  detectPlanningConflicts,
  generateOptimizedAnnualRoute,
  getCollaboratorRemainingNeeds,
  inspectNeedsWorkbook,
  normalizeFormationList,
  parseNeedsSheetWithMapping,
  splitIntoContinuousSessions,
} from '../utils/regionalPlannerEngine';
import { apiFetch } from '../utils/apiClient';
import {
  MONTHLY_DATA,
  downloadWorkbookExcel,
  formatDateFR,
  formatDateRangeFR,
  formatNumberFR,
} from '../data/hse2026Data';
import { expandFonctionAbbreviation } from '../utils/fonctionFormatter';
import { getAllSyllabusCourses } from '../utils/syllabusHelper';

type SubTabKey = 'needs' | 'optimizer' | 'kpi' | 'calendar';

interface RegionalPlanningViewProps {
  year: number;
  operatorName: string;
}

interface RegionalPlanningServerPayload {
  collaborators: RegionalCollaborator[];
  sessions: RegionalPlannedSession[];
  travelOverrides: Record<string, { hours?: number; distanceKm?: number; costAr?: number }>;
}

export const RegionalPlanningView: React.FC<RegionalPlanningViewProps> = ({
  year,
  operatorName,
}) => {
  const [subTab, setSubTab] = useState<SubTabKey>('needs');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveToast, setSaveToast] = useState<string | null>(null);

  const [collaborators, setCollaborators] = useState<RegionalCollaborator[]>([]);
  const [sessions, setSessions] = useState<RegionalPlannedSession[]>([]);
  const [travelOverrides, setTravelOverrides] = useState<
    Record<string, { hours?: number; distanceKm?: number; costAr?: number }>
  >({});

  // Filters for Needs & KPI & Calendar
  const [searchQuery, setSearchQuery] = useState('');
  const [filterLocality, setFilterLocality] = useState<string>('ALL');
  const [filterPdv, setFilterPdv] = useState<string>('ALL');
  const [filterCourse, setFilterCourse] = useState<string>('ALL');
  const [filterYear, setFilterYear] = useState<number>(year);

  // Optimizer settings
  const [maxCapacity, setMaxCapacity] = useState<number>(15);
  const [maxSimultaneousPdv, setMaxSimultaneousPdv] = useState<number>(1);
  const [departureBase, setDepartureBase] = useState<MadagascarLocality>('Antananarivo');
  const [defaultFormateur, setDefaultFormateur] = useState<string>(
    operatorName || 'RAKOTOARISON Rico',
  );

  // Calendar view state
  const [calendarMode, setCalendarMode] = useState<'months' | 'list'>('months');
  const [selectedMonth, setSelectedMonth] = useState<number>(1);
  const [editingSession, setEditingSession] = useState<RegionalPlannedSession | null>(null);

  // Collaborator modal
  const [editingColab, setEditingColab] = useState<RegionalCollaborator | null>(null);
  const [isColabModalOpen, setIsColabModalOpen] = useState(false);

  // Excel Multi-sheet Importer Modal
  const excelInputRef = useRef<HTMLInputElement | null>(null);
  const [importWorkbook, setImportWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [importSheets, setImportSheets] = useState<ExcelSheetInspection[]>([]);
  const [selectedSheetName, setSelectedSheetName] = useState<string>('');
  const [columnMapping, setColumnMapping] = useState<ExcelColumnMapping>({
    nomPrenoms: '',
    matricule: '',
    fonction: '',
    locality: '',
    pointDeVente: '',
    besoinsFormations: '',
    formationsObligatoires: '',
    formationsEffectuees: '',
    statutDisponibilite: '',
  });
  const [importFallbackLocality, setImportFallbackLocality] =
    useState<MadagascarLocality>('Antananarivo');
  const [skipDuplicates, setSkipDuplicates] = useState<boolean>(true);
  const [isImportModalOpen, setIsImportModalOpen] = useState<boolean>(false);

  // Load initial data from backend
  useEffect(() => {
    let active = true;
    setIsLoading(true);
    apiFetch<RegionalPlanningServerPayload>('/api/regional-planning')
      .then((res) => {
        if (!active) return;
        const colabs = Array.isArray(res.collaborators) ? res.collaborators : [];
        const sess = Array.isArray(res.sessions) ? res.sessions : [];
        if (colabs.length === 0 && sess.length === 0) {
          const seed = createSampleRegionalSeed(year);
          setCollaborators(seed.collaborators);
          setSessions(seed.sessions);
        } else {
          setCollaborators(colabs);
          setSessions(sess);
        }
        setTravelOverrides(res.travelOverrides || {});
      })
      .catch(() => {
        if (!active) return;
        const seed = createSampleRegionalSeed(year);
        setCollaborators(seed.collaborators);
        setSessions(seed.sessions);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [year]);

  const persistPlanning = useCallback(
    async (
      nextColabs: RegionalCollaborator[],
      nextSessions: RegionalPlannedSession[],
      nextOverrides: Record<string, { hours?: number; distanceKm?: number; costAr?: number }>,
      actionNote: string,
    ) => {
      setIsSaving(true);
      try {
        await apiFetch('/api/regional-planning', {
          method: 'PUT',
          body: JSON.stringify({
            collaborators: nextColabs,
            sessions: nextSessions,
            travelOverrides: nextOverrides,
            actionNote,
          }),
        });
        setSaveToast(actionNote);
        setTimeout(() => setSaveToast(null), 3500);
      } catch (err) {
        setSaveToast(
          err instanceof Error ? `Erreur sauvegarde : ${err.message}` : 'Erreur de sauvegarde',
        );
      } finally {
        setIsSaving(false);
      }
    },
    [],
  );

  // Derived data
  const syllabusTitles = useMemo(
    () => getAllSyllabusCourses().map((c) => c.Formation),
    [],
  );

  const uniquePdvs = useMemo(() => {
    return Array.from(new Set(collaborators.map((c) => c.pointDeVente).filter(Boolean))).sort(
      (a, b) => a.localeCompare(b, 'fr'),
    );
  }, [collaborators]);

  const allCourseNames = useMemo(() => {
    const set = new Set<string>(syllabusTitles);
    collaborators.forEach((c) => {
      c.besoinsFormations.forEach((m) => set.add(m));
      c.formationsObligatoires.forEach((m) => set.add(m));
    });
    sessions.forEach((s) => {
      if (s.kind === 'formation') set.add(s.moduleTitle);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'fr'));
  }, [collaborators, sessions, syllabusTitles]);

  const conflicts: PlanningConflict[] = useMemo(
    () => detectPlanningConflicts(sessions, collaborators),
    [sessions, collaborators],
  );

  const filteredCollaborators = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return collaborators.filter((c) => {
      if (filterLocality !== 'ALL' && c.locality !== filterLocality) return false;
      if (filterPdv !== 'ALL' && c.pointDeVente !== filterPdv) return false;
      if (filterCourse !== 'ALL') {
        const allC = [
          ...c.besoinsFormations,
          ...c.formationsObligatoires,
          ...c.formationsEffectuees,
        ];
        if (!allC.some((x) => x.toLowerCase() === filterCourse.toLowerCase())) return false;
      }
      if (!q) return true;
      return (
        c.nomPrenoms.toLowerCase().includes(q) ||
        c.matricule.toLowerCase().includes(q) ||
        c.fonction.toLowerCase().includes(q) ||
        c.pointDeVente.toLowerCase().includes(q) ||
        c.locality.toLowerCase().includes(q)
      );
    });
  }, [collaborators, filterLocality, filterPdv, filterCourse, searchQuery]);

  const filteredSessions = useMemo(() => {
    return sessions.filter((s) => {
      if (s.year && s.year !== filterYear) return false;
      if (filterLocality !== 'ALL' && s.locality !== filterLocality) return false;
      if (filterPdv !== 'ALL' && !s.pointDeVente.toLowerCase().includes(filterPdv.toLowerCase())) {
        return false;
      }
      if (
        filterCourse !== 'ALL' &&
        s.kind === 'formation' &&
        s.moduleTitle.toLowerCase() !== filterCourse.toLowerCase()
      ) {
        return false;
      }
      return true;
    });
  }, [sessions, filterYear, filterLocality, filterPdv, filterCourse]);

  // Excel import preview computation
  const importPreviewRows: ExcelImportPreviewRow[] = useMemo(() => {
    if (!importWorkbook || !selectedSheetName) return [];
    return parseNeedsSheetWithMapping(
      importWorkbook,
      selectedSheetName,
      columnMapping,
      collaborators,
      importFallbackLocality,
    );
  }, [
    importWorkbook,
    selectedSheetName,
    columnMapping,
    collaborators,
    importFallbackLocality,
  ]);

  const handleExcelFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const { workbook, sheets } = inspectNeedsWorkbook(buf);
      if (sheets.length === 0) return;
      setImportWorkbook(workbook);
      setImportSheets(sheets);
      setSelectedSheetName(sheets[0].sheetName);
      setColumnMapping(sheets[0].suggestedMapping);
      setIsImportModalOpen(true);
    } catch {
      setSaveToast('Impossible de lire le fichier Excel sélectionné.');
    }
  };

  const handleSelectImportSheet = (sheetName: string) => {
    setSelectedSheetName(sheetName);
    const meta = importSheets.find((s) => s.sheetName === sheetName);
    if (meta) {
      setColumnMapping(meta.suggestedMapping);
    }
  };

  const handleConfirmExcelImport = async () => {
    const rowsToAdd = importPreviewRows
      .filter((r) => !(skipDuplicates && r.isDuplicate))
      .map((r) => r.collaborator);
    if (rowsToAdd.length === 0) {
      setIsImportModalOpen(false);
      return;
    }
    const nextColabs = [...collaborators, ...rowsToAdd];
    setCollaborators(nextColabs);
    setIsImportModalOpen(false);
    await persistPlanning(
      nextColabs,
      sessions,
      travelOverrides,
      `Import Excel : +${rowsToAdd.length} collaborateur(s) ajoutés`,
    );
  };

  // Collaborator CRUD
  const openNewCollaborator = () => {
    const loc: MadagascarLocality =
      filterLocality !== 'ALL' ? (filterLocality as MadagascarLocality) : 'Antananarivo';
    setEditingColab({
      id: '',
      matricule: '',
      nomPrenoms: '',
      fonction: 'Responsable Yas Store',
      locality: loc,
      zone: MADAGASCAR_LOCALITY_META[loc].zone,
      pointDeVente: '',
      besoinsFormations: [],
      formationsObligatoires: [],
      formationsEffectuees: [],
      statutDisponibilite: 'Disponible',
      maxAbsentsPdV: 1,
    });
    setIsColabModalOpen(true);
  };

  const handleSaveCollaborator = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingColab || !editingColab.nomPrenoms.trim()) return;
    const normalized: RegionalCollaborator = {
      ...editingColab,
      id:
        editingColab.id ||
        `colab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      fonction: expandFonctionAbbreviation(editingColab.fonction) || editingColab.fonction,
      zone: MADAGASCAR_LOCALITY_META[editingColab.locality].zone,
      pointDeVente:
        editingColab.pointDeVente.trim() || `Point de vente ${editingColab.locality}`,
    };

    const exists = collaborators.some((c) => c.id === normalized.id);
    const nextColabs = exists
      ? collaborators.map((c) => (c.id === normalized.id ? normalized : c))
      : [normalized, ...collaborators];
    setCollaborators(nextColabs);
    setIsColabModalOpen(false);
    setEditingColab(null);
    await persistPlanning(
      nextColabs,
      sessions,
      travelOverrides,
      exists
        ? `Collaborateur mis à jour : ${normalized.nomPrenoms}`
        : `Collaborateur ajouté : ${normalized.nomPrenoms}`,
    );
  };

  const handleDeleteCollaborator = async (id: string) => {
    const target = collaborators.find((c) => c.id === id);
    const nextColabs = collaborators.filter((c) => c.id !== id);
    const nextSessions = sessions.map((s) => ({
      ...s,
      collaboratorIds: s.collaboratorIds.filter((cid) => cid !== id),
    }));
    setCollaborators(nextColabs);
    setSessions(nextSessions);
    await persistPlanning(
      nextColabs,
      nextSessions,
      travelOverrides,
      `Collaborateur retiré : ${target?.nomPrenoms || id}`,
    );
  };

  // Optimization & Splitting handlers
  const handleRunContinuitySplitOnly = async () => {
    const splitSessions = splitIntoContinuousSessions(collaborators, {
      year: filterYear,
      maxCapacityPerSession: maxCapacity,
      maxSimultaneousAbsentsPerPdv: maxSimultaneousPdv,
      defaultFormateur,
    });
    // Preserve realized or manual confirmed sessions if user wants, or replace planned
    const realized = sessions.filter((s) => s.statut === 'realisee');
    const nextSessions = [...realized, ...splitSessions];
    setSessions(nextSessions);
    await persistPlanning(
      collaborators,
      nextSessions,
      travelOverrides,
      `Découpage continuité PdV : ${splitSessions.length} session(s) générée(s)`,
    );
  };

  const handleRunFullRouteOptimizer = async () => {
    const result = generateOptimizedAnnualRoute(collaborators, {
      year: filterYear,
      maxCapacityPerSession: maxCapacity,
      maxSimultaneousAbsentsPerPdv: maxSimultaneousPdv,
      defaultFormateur,
      departureBase,
      travelOverrides,
    });
    const realized = sessions.filter((s) => s.statut === 'realisee');
    const nextSessions = [...realized, ...result.sessions];
    setSessions(nextSessions);
    await persistPlanning(
      collaborators,
      nextSessions,
      travelOverrides,
      `Tournée 12 mois optimisée : ${result.sessions.filter((s) => s.kind === 'formation').length} sessions · ${formatNumberFR(result.totalDistanceKm)} km`,
    );
  };

  const handleUpdateTravelOverride = async (
    legKey: string,
    field: 'hours' | 'distanceKm' | 'costAr',
    val: number,
  ) => {
    const nextOverrides = {
      ...travelOverrides,
      [legKey]: {
        ...(travelOverrides[legKey] || {}),
        [field]: val,
      },
    };
    // Update matching trajet sessions immediately
    const nextSessions = sessions.map((s) => {
      if (s.kind !== 'trajet' || !s.fromLocality) return s;
      const key = getTravelLegKey(s.fromLocality, s.locality);
      if (key !== legKey) return s;
      const updatedLeg = estimateMadagascarTravelLeg(s.fromLocality, s.locality, nextOverrides);
      return {
        ...s,
        dureeHeures: updatedLeg.hours,
        travelHours: updatedLeg.hours,
        distanceKm: updatedLeg.distanceKm,
        travelCostAr: updatedLeg.costAr,
      };
    });
    setTravelOverrides(nextOverrides);
    setSessions(nextSessions);
    await persistPlanning(
      collaborators,
      nextSessions,
      nextOverrides,
      `Paramètres trajet mis à jour (${legKey})`,
    );
  };

  const handleUpdateSessionStatus = async (
    sessionId: string,
    statut: RegionalSessionStatus,
  ) => {
    const nextSessions = sessions.map((s) =>
      s.id === sessionId ? { ...s, statut, updatedAt: new Date().toISOString() } : s,
    );
    setSessions(nextSessions);
    await persistPlanning(
      collaborators,
      nextSessions,
      travelOverrides,
      `Statut session mis à jour : ${REGIONAL_SESSION_STATUS_META[statut].label}`,
    );
  };

  const handleSaveEditedSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSession) return;
    const mMatch = /^\d{4}-(\d{2})-\d{2}$/.exec(editingSession.dateDebut);
    const updatedMonth = mMatch ? Number.parseInt(mMatch[1], 10) : editingSession.monthIndex;
    const updated: RegionalPlannedSession = {
      ...editingSession,
      monthIndex: updatedMonth,
      zone: MADAGASCAR_LOCALITY_META[editingSession.locality].zone,
      updatedAt: new Date().toISOString(),
    };
    const exists = sessions.some((s) => s.id === updated.id);
    const nextSessions = exists
      ? sessions.map((s) => (s.id === updated.id ? updated : s))
      : [...sessions, updated];
    setSessions(nextSessions);
    setEditingSession(null);
    await persistPlanning(
      collaborators,
      nextSessions,
      travelOverrides,
      `Session modifiée : ${updated.moduleTitle} (${updated.locality})`,
    );
  };

  const handleDeleteSession = async (id: string) => {
    const nextSessions = sessions.filter((s) => s.id !== id);
    setSessions(nextSessions);
    await persistPlanning(
      collaborators,
      nextSessions,
      travelOverrides,
      'Session supprimée du calendrier régional',
    );
  };

  // KPI metrics computation
  const kpiStats = useMemo(() => {
    const scopedColabs = filteredCollaborators;
    const totalColabs = scopedColabs.length;
    let totalObligatoires = 0;
    let totalDone = 0;
    let totalRemaining = 0;
    let fullyTrainedColabs = 0;

    scopedColabs.forEach((c) => {
      totalObligatoires += c.formationsObligatoires.length;
      const rem = getCollaboratorRemainingNeeds(c);
      totalRemaining += rem.length;
      totalDone += c.formationsEffectuees.length;
      if (rem.length === 0 && (c.besoinsFormations.length > 0 || c.formationsObligatoires.length > 0)) {
        fullyTrainedColabs += 1;
      }
    });

    const trainingSessions = filteredSessions.filter((s) => s.kind === 'formation');
    const travelSessions = filteredSessions.filter((s) => s.kind === 'trajet');
    const realisedSessions = trainingSessions.filter((s) => s.statut === 'realisee');
    const coveredLocalitiesSet = new Set<string>([
      ...collaborators.map((c) => c.locality),
      ...sessions.filter((s) => s.kind === 'formation').map((s) => s.locality),
    ]);

    const totalKm = travelSessions.reduce((acc, s) => acc + (s.distanceKm || 0), 0);
    const totalTravelH = travelSessions.reduce(
      (acc, s) => acc + (s.travelHours || s.dureeHeures || 0),
      0,
    );
    const totalCostAr = travelSessions.reduce((acc, s) => acc + (s.travelCostAr || 0), 0);

    const totalRequirements = totalDone + totalRemaining;
    const completionPct =
      totalRequirements > 0 ? Math.round((totalDone / totalRequirements) * 1000) / 10 : 0;

    // Group by Point de Vente
    const byPdv = new Map<
      string,
      { pdv: string; locality: string; total: number; toTrain: number; sessionsCount: number }
    >();
    scopedColabs.forEach((c) => {
      const key = `${c.pointDeVente}::${c.locality}`;
      const existing = byPdv.get(key) ?? {
        pdv: c.pointDeVente,
        locality: c.locality,
        total: 0,
        toTrain: 0,
        sessionsCount: 0,
      };
      existing.total += 1;
      if (getCollaboratorRemainingNeeds(c).length > 0) existing.toTrain += 1;
      byPdv.set(key, existing);
    });
    trainingSessions.forEach((s) => {
      for (const entry of byPdv.values()) {
        if (s.locality === entry.locality && s.pointDeVente.includes(entry.pdv)) {
          entry.sessionsCount += 1;
        }
      }
    });

    // Group by Course
    const byModule = new Map<string, { module: string; needed: number; planned: number; realised: number }>();
    scopedColabs.forEach((c) => {
      getCollaboratorRemainingNeeds(c).forEach((mod) => {
        const cur = byModule.get(mod) ?? { module: mod, needed: 0, planned: 0, realised: 0 };
        cur.needed += 1;
        byModule.set(mod, cur);
      });
    });
    trainingSessions.forEach((s) => {
      const cur = byModule.get(s.moduleTitle) ?? {
        module: s.moduleTitle,
        needed: 0,
        planned: 0,
        realised: 0,
      };
      cur.planned += s.collaboratorIds.length;
      if (s.statut === 'realisee') cur.realised += s.collaboratorIds.length;
      byModule.set(s.moduleTitle, cur);
    });

    return {
      totalColabs,
      totalObligatoires,
      totalDone,
      totalRemaining,
      fullyTrainedColabs,
      completionPct,
      trainingSessionsCount: trainingSessions.length,
      realisedSessionsCount: realisedSessions.length,
      coveredLocalitiesCount: coveredLocalitiesSet.size,
      coveredLocalitiesSet,
      totalKm,
      totalTravelH: Math.round(totalTravelH * 10) / 10,
      totalCostAr,
      pdvRows: Array.from(byPdv.values()).sort((a, b) => b.total - a.total),
      moduleRows: Array.from(byModule.values()).sort((a, b) => b.needed - a.needed),
    };
  }, [filteredCollaborators, filteredSessions, collaborators, sessions]);

  const handleExportRegionalExcel = () => {
    downloadWorkbookExcel(`hse_${filterYear}_planification_regionale.xlsx`, [
      {
        name: 'Collaborateurs & Besoins',
        headers: [
          'Matricule',
          'Nom & Prénoms',
          'Fonction',
          'Localité',
          'Zone / Corridor',
          'Point de vente',
          'Besoins',
          'Obligatoires',
          'Effectuées',
          'Restant à former',
          'Disponibilité',
        ],
        rows: collaborators.map((c) => [
          c.matricule,
          c.nomPrenoms,
          c.fonction,
          c.locality,
          c.zone,
          c.pointDeVente,
          c.besoinsFormations.join(' ; '),
          c.formationsObligatoires.join(' ; '),
          c.formationsEffectuees.join(' ; '),
          getCollaboratorRemainingNeeds(c).join(' ; '),
          c.statutDisponibilite,
        ]),
      },
      {
        name: 'Calendrier & Trajets',
        headers: [
          'Nature',
          'Mois',
          'Localité',
          'Point de vente / Étape',
          'Formation / Trajet',
          'Date début',
          'Date fin',
          'Horaires',
          'Durée (h)',
          'Distance (km)',
          'Coût estimé (Ar)',
          'Participants',
          'Formateur',
          'Statut',
          'Notes continuité',
        ],
        rows: sessions.map((s) => [
          s.kind === 'trajet' ? 'Trajet' : 'Formation',
          MONTHLY_DATA.find((m) => m.moisNum === s.monthIndex)?.mois || String(s.monthIndex),
          s.locality,
          s.pointDeVente,
          s.moduleTitle,
          formatDateFR(s.dateDebut),
          formatDateFR(s.dateFin),
          `${s.heureDebut} - ${s.heureFin}`,
          s.dureeHeures,
          s.distanceKm ?? '',
          s.travelCostAr ?? '',
          s.kind === 'trajet' ? '' : s.collaboratorIds.length,
          s.formateur,
          REGIONAL_SESSION_STATUS_META[s.statut].label,
          s.notes || '',
        ]),
      },
    ]);
  };

  if (isLoading) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-12 flex items-center justify-center gap-3 text-sm text-slate-600">
        <Loader2 className="w-5 h-5 animate-spin text-[#003B82]" />
        Chargement de la planification régionale HSE...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <section className="bg-white border border-slate-200 border-t-2 border-t-[#003B82] rounded-lg p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-[#0B1F3A]">
              Planification annuelle des formations par région & optimisation des trajets
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Référentiel exact des 47 localités Madagascar · Continuité des Points de vente ·
              Tournées optimisées sur 12 mois
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {saveToast && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-md">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {saveToast}
              </span>
            )}
            {isSaving && (
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Sauvegarde...
              </span>
            )}
            <button
              type="button"
              onClick={handleExportRegionalExcel}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Exporter planning Excel
            </button>
          </div>
        </div>

        {/* Subtabs */}
        <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {[
              { id: 'needs' as const, label: 'Besoins & Import Excel', icon: Users },
              {
                id: 'optimizer' as const,
                label: 'Découpage & Optimisation trajets',
                icon: Route,
              },
              { id: 'kpi' as const, label: 'Tableau de bord planification', icon: Sparkles },
              { id: 'calendar' as const, label: 'Calendrier interactif', icon: Calendar },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = subTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSubTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#003B82] text-white shadow-xs'
                      : 'text-slate-600 hover:text-[#003B82]'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#FFD100]' : ''}`} />
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="text-xs text-slate-500 font-mono tabular-nums">
            {formatNumberFR(collaborators.length)} collaborateurs ·{' '}
            {formatNumberFR(sessions.filter((s) => s.kind === 'formation').length)} sessions ·{' '}
            {conflicts.length > 0 ? (
              <span className="text-rose-700 font-semibold">
                {conflicts.length} alerte(s)
              </span>
            ) : (
              <span className="text-emerald-700 font-medium">0 conflit</span>
            )}
          </div>
        </div>
      </section>

      {/* Shared Multi-Filter Strip */}
      <section className="bg-white border border-slate-200 rounded-lg px-4 py-3 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
          <Filter className="w-3.5 h-3.5 text-[#003B82]" />
          Filtres :
        </div>
        <select
          value={filterYear}
          onChange={(e) => setFilterYear(Number(e.target.value))}
          aria-label="Année de planification"
          className="text-xs bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-800"
        >
          {[2026, 2027, 2028, 2029, 2030].map((yr) => (
            <option key={yr} value={yr}>
              Année {yr}
            </option>
          ))}
        </select>

        <select
          value={filterLocality}
          onChange={(e) => setFilterLocality(e.target.value)}
          aria-label="Filtrer par localité ou région"
          className="text-xs bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-800"
        >
          <option value="ALL">Toutes les 47 localités</option>
          {MADAGASCAR_LOCALITIES_47.map((loc) => (
            <option key={loc} value={loc}>
              {loc}
            </option>
          ))}
        </select>

        <select
          value={filterPdv}
          onChange={(e) => setFilterPdv(e.target.value)}
          aria-label="Filtrer par Point de vente"
          className="text-xs bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-800 max-w-[220px]"
        >
          <option value="ALL">Tous les Points de vente</option>
          {uniquePdvs.map((pdv) => (
            <option key={pdv} value={pdv}>
              {pdv}
            </option>
          ))}
        </select>

        <select
          value={filterCourse}
          onChange={(e) => setFilterCourse(e.target.value)}
          aria-label="Filtrer par formation"
          className="text-xs bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-800 max-w-[240px]"
        >
          <option value="ALL">Toutes les formations</option>
          {allCourseNames.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>

        {(filterLocality !== 'ALL' || filterPdv !== 'ALL' || filterCourse !== 'ALL' || searchQuery) && (
          <button
            type="button"
            onClick={() => {
              setFilterLocality('ALL');
              setFilterPdv('ALL');
              setFilterCourse('ALL');
              setSearchQuery('');
            }}
            className="text-xs text-[#003B82] hover:underline whitespace-nowrap cursor-pointer"
          >
            Réinitialiser
          </button>
        )}
      </section>

      {/* SUBTAB 1: BESOINS & IMPORT EXCEL */}
      {subTab === 'needs' && (
        <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher nom, matricule, fonction, Point de vente..."
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-md focus-visible:outline-2 focus-visible:outline-[#003B82]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={excelInputRef}
                type="file"
                accept=".xlsx,.xls"
                onChange={handleExcelFileSelected}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => excelInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-[#003B82] bg-[#EBF2FC] text-[#003B82] hover:bg-[#DCE7F9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Importer le fichier Excel des besoins de formation
              </button>
              <button
                type="button"
                onClick={openNewCollaborator}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#003B82] text-white rounded-md hover:bg-[#002B61] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[#FFD100]" />
                Ajouter un collaborateur
              </button>
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-[#F4F7FC] text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">Collaborateur</th>
                  <th className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">Fonction</th>
                  <th className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">Localité / Région</th>
                  <th className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">Point de vente</th>
                  <th className="py-2.5 px-3 text-left font-semibold">Besoins & Obligatoires</th>
                  <th className="py-2.5 px-3 text-left font-semibold">Déjà effectuées</th>
                  <th className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">Disponibilité</th>
                  <th className="py-2.5 px-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCollaborators.map((c) => {
                  const remaining = getCollaboratorRemainingNeeds(c);
                  return (
                    <tr key={c.id} className="hover:bg-[#F4F7FC]/70 transition-colors">
                      <td className="py-3 px-3 align-top">
                        <div className="font-semibold text-[#0B1F3A]">{c.nomPrenoms}</div>
                        <div className="text-[11px] font-mono text-slate-500">
                          {c.matricule || 'Sans matricule'}
                        </div>
                      </td>
                      <td className="py-3 px-3 align-top text-slate-700">{c.fonction}</td>
                      <td className="py-3 px-3 align-top whitespace-nowrap">
                        <div className="font-medium text-[#003B82]">{c.locality}</div>
                        <div className="text-[11px] text-slate-500">{c.zone}</div>
                      </td>
                      <td className="py-3 px-3 align-top text-slate-700">
                        <div>{c.pointDeVente}</div>
                        <div className="text-[11px] text-slate-400">
                          Max absents PdV : {c.maxAbsentsPdV ?? 1}
                        </div>
                      </td>
                      <td className="py-3 px-3 align-top max-w-[260px]">
                        {remaining.length > 0 ? (
                          <div className="space-y-1">
                            {remaining.map((m) => {
                              const isOblig = c.formationsObligatoires.includes(m);
                              return (
                                <div key={m} className="text-[11px] text-slate-800">
                                  {isOblig ? (
                                    <span className="font-semibold text-[#003B82]">[Oblig.] </span>
                                  ) : null}
                                  {m}
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <span className="text-[11px] text-emerald-700 font-medium">
                            À jour (aucun reliquat)
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 align-top max-w-[200px] text-[11px] text-slate-600">
                        {c.formationsEffectuees.length > 0
                          ? c.formationsEffectuees.join(' · ')
                          : '—'}
                      </td>
                      <td className="py-3 px-3 align-top whitespace-nowrap">
                        <span
                          className={`text-[11px] font-medium ${
                            c.statutDisponibilite === 'Disponible'
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {c.statutDisponibilite}
                        </span>
                      </td>
                      <td className="py-3 px-3 align-top text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingColab({ ...c });
                            setIsColabModalOpen(true);
                          }}
                          className="p-1.5 text-slate-500 hover:text-[#003B82] cursor-pointer"
                          title="Modifier"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCollaborator(c.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-700 cursor-pointer"
                          title="Supprimer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {filteredCollaborators.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-500">
                      Aucun collaborateur trouvé pour ces filtres. Importez un fichier Excel ou
                      ajoutez un collaborateur.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* SUBTAB 2: DECOUPAGE & OPTIMISATION TRAJETS */}
      {subTab === 'optimizer' && (
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Moteur de découpage multi-sessions & optimisation des trajets sur 12 mois
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Évite de vider un Point de vente en une seule fois et regroupe les localités par
                  corridor routier Madagascar
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleRunContinuitySplitOnly}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5 text-[#003B82]" />
                  Découper par continuité PdV
                </button>
                <button
                  type="button"
                  onClick={handleRunFullRouteOptimizer}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[#003B82] text-white hover:bg-[#002B61] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Route className="w-3.5 h-3.5 text-[#FFD100]" />
                  Optimiser tournée annuelle (12 mois + trajets)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2 border-t border-slate-100">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Capacité max / session
                </label>
                <input
                  type="number"
                  min={1}
                  max={40}
                  value={maxCapacity}
                  onChange={(e) => setMaxCapacity(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Max absents simultanés / Point de vente
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={maxSimultaneousPdv}
                  onChange={(e) =>
                    setMaxSimultaneousPdv(Math.max(1, Number(e.target.value) || 1))
                  }
                  className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Base de départ des formateurs
                </label>
                <select
                  value={departureBase}
                  onChange={(e) => setDepartureBase(e.target.value as MadagascarLocality)}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                >
                  {MADAGASCAR_LOCALITIES_47.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Formateur principal affecté
                </label>
                <input
                  type="text"
                  value={defaultFormateur}
                  onChange={(e) => setDefaultFormateur(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md"
                />
              </div>
            </div>
          </section>

          {/* Conflicts Panel */}
          {conflicts.length > 0 && (
            <section className="bg-amber-50/90 border border-amber-300 rounded-lg p-5 space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-amber-950">
                <AlertTriangle className="w-4 h-4 text-amber-700" />
                Alertes automatiques de planification ({conflicts.length})
              </div>
              <ul className="space-y-1 text-xs text-amber-900 list-disc pl-5">
                {conflicts.map((c) => (
                  <li key={c.id}>{c.message}</li>
                ))}
              </ul>
            </section>
          )}

          {/* Travel Legs Editable Table */}
          <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Jours de trajet & coûts logistiques intégrés au calendrier
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Les temps de trajet, distances et coûts peuvent être ajustés manuellement selon les
                  conditions routières
                </p>
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-700">
                Total : {formatNumberFR(kpiStats.totalKm)} km · {formatNumberFR(kpiStats.totalTravelH, 1)} h ·{' '}
                {formatNumberFR(kpiStats.totalCostAr)} Ar
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-xs border-collapse">
                <thead className="bg-[#F4F7FC] text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3 text-left font-semibold">Date trajet</th>
                    <th className="py-2.5 px-3 text-left font-semibold">Itinéraire</th>
                    <th className="py-2.5 px-3 text-left font-semibold">Axe / Note</th>
                    <th className="py-2.5 px-3 text-right font-semibold">Distance (km)</th>
                    <th className="py-2.5 px-3 text-right font-semibold">Durée (h)</th>
                    <th className="py-2.5 px-3 text-right font-semibold">Coût estimé (Ar)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSessions
                    .filter((s) => s.kind === 'trajet')
                    .map((t) => {
                      const legKey = getTravelLegKey(
                        t.fromLocality || departureBase,
                        t.locality,
                      );
                      return (
                        <tr key={t.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                            {formatDateRangeFR(t.dateDebut, t.dateFin)}
                          </td>
                          <td className="py-2.5 px-3 font-medium text-[#003B82] whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5">
                              <Car className="w-3.5 h-3.5 text-[#B47B00]" />
                              {t.fromLocality || departureBase} → {t.locality}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-slate-600">{t.notes}</td>
                          <td className="py-2.5 px-3 text-right">
                            <input
                              type="number"
                              min={0}
                              value={t.distanceKm ?? 0}
                              onChange={(e) =>
                                handleUpdateTravelOverride(
                                  legKey,
                                  'distanceKm',
                                  Number(e.target.value) || 0,
                                )
                              }
                              className="w-20 text-right font-mono text-xs border border-slate-200 rounded px-1.5 py-1"
                            />
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <input
                              type="number"
                              min={0.5}
                              step={0.5}
                              value={t.travelHours ?? t.dureeHeures}
                              onChange={(e) =>
                                handleUpdateTravelOverride(
                                  legKey,
                                  'hours',
                                  Number(e.target.value) || 0.5,
                                )
                              }
                              className="w-20 text-right font-mono text-xs border border-slate-200 rounded px-1.5 py-1"
                            />
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <input
                              type="number"
                              min={0}
                              step={10000}
                              value={t.travelCostAr ?? 0}
                              onChange={(e) =>
                                handleUpdateTravelOverride(
                                  legKey,
                                  'costAr',
                                  Number(e.target.value) || 0,
                                )
                              }
                              className="w-28 text-right font-mono text-xs border border-slate-200 rounded px-1.5 py-1"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  {filteredSessions.filter((s) => s.kind === 'trajet').length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500">
                        Cliquez sur « Optimiser tournée annuelle (12 mois + trajets) » pour calculer
                        automatiquement les trajets inter-régionaux.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* SUBTAB 3: TABLEAU DE BORD PLANIFICATION (KPI) */}
      {subTab === 'kpi' && (
        <div className="space-y-6">
          {/* 4-column KPI strip */}
          <div className="bg-white border border-slate-200 rounded-lg grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
            <div className="p-5">
              <div className="text-xs text-slate-500">Collaborateurs suivis</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#0B1F3A] mt-1">
                {formatNumberFR(kpiStats.totalColabs)}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                {formatNumberFR(kpiStats.fullyTrainedColabs)} entièrement à jour
              </div>
            </div>
            <div className="p-5">
              <div className="text-xs text-slate-500">Besoins & Obligatoires restants</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#003B82] mt-1">
                {formatNumberFR(kpiStats.totalRemaining)}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                {formatNumberFR(kpiStats.totalDone)} acquis · Taux {formatNumberFR(kpiStats.completionPct, 1)} %
              </div>
            </div>
            <div className="p-5">
              <div className="text-xs text-slate-500">Sessions programmées</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-[#0B1F3A] mt-1">
                {formatNumberFR(kpiStats.trainingSessionsCount)}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                {formatNumberFR(kpiStats.realisedSessionsCount)} réalisées ·{' '}
                {formatNumberFR(kpiStats.trainingSessionsCount - kpiStats.realisedSessionsCount)} restantes
              </div>
            </div>
            <div className="p-5">
              <div className="text-xs text-slate-500">Couverture des 47 localités</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
                {kpiStats.coveredLocalitiesCount} / 47
              </div>
              <div className="text-xs text-slate-500 mt-1">
                {47 - kpiStats.coveredLocalitiesCount} localités sans besoin saisi
              </div>
            </div>
          </div>

          {/* Charts / Breakdown Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="bg-white border border-slate-200 rounded-lg p-6">
              <h3 className="text-base font-semibold text-slate-900 mb-1">
                Besoins restants & planifiés par module
              </h3>
              <p className="text-xs text-slate-500 mb-4">
                Comparatif collaborateurs restant à former vs places planifiées
              </p>
              <div className="space-y-3">
                {kpiStats.moduleRows.slice(0, 10).map((row) => {
                  const pct =
                    row.needed > 0
                      ? Math.min(100, Math.round((row.planned / row.needed) * 100))
                      : 100;
                  return (
                    <div key={row.module} className="space-y-1">
                      <div className="flex items-center justify-between text-xs gap-2">
                        <span className="font-medium text-slate-800 truncate">{row.module}</span>
                        <span className="font-mono tabular-nums text-slate-600 shrink-0">
                          {row.planned} plan. / {row.needed} à former
                        </span>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#003B82] rounded-full"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
                {kpiStats.moduleRows.length === 0 && (
                  <p className="text-xs text-slate-500">Aucune donnée de besoin disponible.</p>
                )}
              </div>
            </section>

            <section className="bg-white border border-slate-200 rounded-lg p-6">
              <h3 className="text-base font-semibold text-slate-900 mb-1">
                Effectifs & continuité par Point de vente
              </h3>
              <p className="text-xs text-slate-500 mb-4">
                Effectif total, collaborateurs à former et nombre de vagues créées
              </p>
              <div className="overflow-x-auto border border-slate-200 rounded-lg max-h-72 overflow-y-auto">
                <table className="w-full text-xs border-collapse">
                  <thead className="bg-[#F4F7FC] text-slate-600 sticky top-0 border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3 text-left font-semibold">Point de vente</th>
                      <th className="py-2 px-3 text-left font-semibold">Localité</th>
                      <th className="py-2 px-3 text-right font-semibold">Effectif</th>
                      <th className="py-2 px-3 text-right font-semibold">À former</th>
                      <th className="py-2 px-3 text-right font-semibold">Sessions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {kpiStats.pdvRows.map((r) => (
                      <tr key={`${r.pdv}-${r.locality}`}>
                        <td className="py-2 px-3 font-medium text-slate-800">{r.pdv}</td>
                        <td className="py-2 px-3 text-[#003B82]">{r.locality}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">{r.total}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-amber-700">
                          {r.toTrain}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {r.sessionsCount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          {/* 47 Localities Coverage Matrix */}
          <section className="bg-white border border-slate-200 rounded-lg p-6">
            <h3 className="text-base font-semibold text-slate-900 mb-1">
              Couverture des 47 localités officielles de Madagascar
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Localités couvertes en bleu marine · Localités non encore planifiées en gris neutre
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6 gap-2">
              {MADAGASCAR_LOCALITIES_47.map((loc) => {
                const isCovered = kpiStats.coveredLocalitiesSet.has(loc);
                return (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => {
                      setFilterLocality(loc);
                      setSubTab('needs');
                    }}
                    className={`px-2.5 py-2 rounded-md border text-left text-xs transition-colors cursor-pointer ${
                      isCovered
                        ? 'bg-[#EBF2FC] border-[#93C5FD] text-[#003B82] font-semibold'
                        : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate">{loc}</span>
                      <MapPin className="w-3 h-3 shrink-0 opacity-70" />
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* SUBTAB 4: CALENDRIER INTERACTIF */}
      {subTab === 'calendar' && (
        <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setCalendarMode('months')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                    calendarMode === 'months'
                      ? 'bg-white text-[#003B82] shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  Par mois (12 mois)
                </button>
                <button
                  type="button"
                  onClick={() => setCalendarMode('list')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                    calendarMode === 'list'
                      ? 'bg-white text-[#003B82] shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  Liste annuelle complète
                </button>
              </div>
            </div>

            {calendarMode === 'months' && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedMonth((m) => (m > 1 ? m - 1 : 12))}
                  className="p-1.5 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                  aria-label="Mois précédent"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <select
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(Number(e.target.value))}
                  className="text-xs font-semibold border border-slate-300 rounded-md px-3 py-1.5 bg-white"
                >
                  {MONTHLY_DATA.map((m) => (
                    <option key={m.moisNum} value={m.moisNum}>
                      {m.mois} {filterYear}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setSelectedMonth((m) => (m < 12 ? m + 1 : 1))}
                  className="p-1.5 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                  aria-label="Mois suivant"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          {conflicts.length > 0 && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                {conflicts.length} conflit(s) ou chevauchement(s) détecté(s) : vérifiez les dates
                ou l’onglet Découpage & Optimisation.
              </span>
            </div>
          )}

          {(() => {
            const displayed =
              calendarMode === 'months'
                ? filteredSessions.filter((s) => s.monthIndex === selectedMonth)
                : filteredSessions;
            const sorted = [...displayed].sort((a, b) => a.dateDebut.localeCompare(b.dateDebut));

            return (
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-xs border-collapse">
                  <thead className="bg-[#F4F7FC] text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">Date</th>
                      <th className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">Horaire & Durée</th>
                      <th className="py-2.5 px-3 text-left font-semibold">Formation / Trajet</th>
                      <th className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">Région / Localité</th>
                      <th className="py-2.5 px-3 text-left font-semibold">Point de vente</th>
                      <th className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">Participants</th>
                      <th className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">Formateur</th>
                      <th className="py-2.5 px-3 text-left font-semibold whitespace-nowrap">Statut</th>
                      <th className="py-2.5 px-3 text-right font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sorted.map((s) => {
                      const isTrajet = s.kind === 'trajet';
                      const meta = REGIONAL_SESSION_STATUS_META[s.statut];
                      return (
                        <tr
                          key={s.id}
                          className={
                            isTrajet
                              ? 'bg-amber-50/35 hover:bg-amber-50/70'
                              : 'hover:bg-[#F4F7FC]'
                          }
                        >
                          <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap text-slate-800">
                            {formatDateRangeFR(s.dateDebut, s.dateFin)}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap text-slate-600 font-mono tabular-nums">
                            <div>
                              {s.heureDebut} – {s.heureFin}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              <Clock className="w-3 h-3 inline mr-1" />
                              {s.dureeHeures} h
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-[#0B1F3A]">
                              {isTrajet ? (
                                <span className="inline-flex items-center gap-1.5 text-[#8A5A00]">
                                  <Car className="w-3.5 h-3.5" />
                                  {s.moduleTitle}
                                </span>
                              ) : (
                                s.moduleTitle
                              )}
                            </div>
                            {s.notes && (
                              <div className="text-[11px] text-slate-500 mt-0.5">{s.notes}</div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <div className="font-medium text-[#003B82]">{s.locality}</div>
                            <div className="text-[11px] text-slate-500">{s.zone}</div>
                          </td>
                          <td className="py-2.5 px-3 text-slate-700">{s.pointDeVente}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold">
                            {isTrajet ? '—' : s.collaboratorIds.length}
                          </td>
                          <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                            {s.formateur}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <select
                              value={s.statut}
                              onChange={(e) =>
                                handleUpdateSessionStatus(
                                  s.id,
                                  e.target.value as RegionalSessionStatus,
                                )
                              }
                              className={`text-[11px] font-semibold border rounded-md px-2 py-1 ${meta.badgeClass}`}
                            >
                              {REGIONAL_SESSION_STATUS_ORDER.map((st) => (
                                <option key={st} value={st} className="bg-white text-slate-900">
                                  {REGIONAL_SESSION_STATUS_META[st].label}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setEditingSession({ ...s })}
                              className="p-1.5 text-slate-500 hover:text-[#003B82] cursor-pointer"
                              title="Modifier date / horaire / formateur"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSession(s.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-700 cursor-pointer"
                              title="Supprimer du calendrier"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                    {sorted.length === 0 && (
                      <tr>
                        <td colSpan={9} className="py-8 text-center text-slate-500">
                          Aucune session ou trajet planifié sur cette période.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            );
          })()}
        </section>
      )}

      {/* MODAL: COLLABORATOR ADD / EDIT */}
      {isColabModalOpen && editingColab && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => setIsColabModalOpen(false)}
        >
          <div
            className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-xl max-h-[92vh] overflow-y-auto p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <h3 className="text-base font-bold text-[#0B1F3A]">
                {editingColab.id ? 'Modifier le collaborateur' : 'Ajouter un collaborateur'}
              </h3>
              <button
                type="button"
                onClick={() => setIsColabModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCollaborator} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Nom & Prénoms *
                  </label>
                  <input
                    type="text"
                    required
                    value={editingColab.nomPrenoms}
                    onChange={(e) =>
                      setEditingColab({ ...editingColab, nomPrenoms: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Matricule</label>
                  <input
                    type="text"
                    value={editingColab.matricule}
                    onChange={(e) =>
                      setEditingColab({ ...editingColab, matricule: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Localité / Région (47 localités exactes) *
                  </label>
                  <select
                    value={editingColab.locality}
                    onChange={(e) =>
                      setEditingColab({
                        ...editingColab,
                        locality: e.target.value as MadagascarLocality,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
                  >
                    {MADAGASCAR_LOCALITIES_47.map((loc) => (
                      <option key={loc} value={loc}>
                        {loc}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Point de vente / Site *
                  </label>
                  <input
                    type="text"
                    value={editingColab.pointDeVente}
                    onChange={(e) =>
                      setEditingColab({ ...editingColab, pointDeVente: e.target.value })
                    }
                    placeholder="Ex: Yas Store Analakely"
                    className="w-full px-3 py-2 border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Poste / Fonction
                  </label>
                  <input
                    type="text"
                    value={editingColab.fonction}
                    onChange={(e) =>
                      setEditingColab({ ...editingColab, fonction: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-md"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      Disponibilité
                    </label>
                    <select
                      value={editingColab.statutDisponibilite}
                      onChange={(e) =>
                        setEditingColab({
                          ...editingColab,
                          statutDisponibilite: e.target.value as CollaboratorAvailability,
                        })
                      }
                      className="w-full px-2 py-2 border border-slate-300 rounded-md bg-white"
                    >
                      <option value="Disponible">Disponible</option>
                      <option value="En mission">En mission</option>
                      <option value="Absent">Absent</option>
                      <option value="Congé">Congé</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      Max absents PdV
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={editingColab.maxAbsentsPdV ?? 1}
                      onChange={(e) =>
                        setEditingColab({
                          ...editingColab,
                          maxAbsentsPdV: Math.max(1, Number(e.target.value) || 1),
                        })
                      }
                      className="w-full px-2 py-2 border border-slate-300 rounded-md font-mono"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Formations obligatoires (séparées par « ; »)
                </label>
                <input
                  type="text"
                  value={editingColab.formationsObligatoires.join(' ; ')}
                  onChange={(e) =>
                    setEditingColab({
                      ...editingColab,
                      formationsObligatoires: normalizeFormationList(e.target.value),
                    })
                  }
                  placeholder="Ex: Équipier de première intervention ; Évacuation incendie"
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Besoins exprimés (séparés par « ; »)
                </label>
                <input
                  type="text"
                  value={editingColab.besoinsFormations.join(' ; ')}
                  onChange={(e) =>
                    setEditingColab({
                      ...editingColab,
                      besoinsFormations: normalizeFormationList(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Formations déjà effectuées (séparées par « ; »)
                </label>
                <input
                  type="text"
                  value={editingColab.formationsEffectuees.join(' ; ')}
                  onChange={(e) =>
                    setEditingColab({
                      ...editingColab,
                      formationsEffectuees: normalizeFormationList(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsColabModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-md text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#003B82] text-white rounded-md font-semibold hover:bg-[#002B61] cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5 text-[#FFD100]" />
                  Enregistrer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: MULTI-SHEET EXCEL IMPORT */}
      {isImportModalOpen && importWorkbook && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4"
          onClick={() => setIsImportModalOpen(false)}
        >
          <div
            className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-[#F4F7FC]">
              <div>
                <h3 className="text-base font-bold text-[#0B1F3A]">
                  Import Excel multi-feuilles des besoins de formation
                </h3>
                <p className="text-xs text-slate-600">
                  Vérifiez la correspondance des colonnes, les doublons et les localités avant
                  validation
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsImportModalOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Feuille Excel à importer ({importSheets.length} détectée
                    {importSheets.length > 1 ? 's' : ''})
                  </label>
                  <select
                    value={selectedSheetName}
                    onChange={(e) => handleSelectImportSheet(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
                  >
                    {importSheets.map((sh) => (
                      <option key={sh.sheetName} value={sh.sheetName}>
                        {sh.sheetName} ({sh.rowCount} lignes)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Localité par défaut si non reconnue
                  </label>
                  <select
                    value={importFallbackLocality}
                    onChange={(e) =>
                      setImportFallbackLocality(e.target.value as MadagascarLocality)
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
                  >
                    {MADAGASCAR_LOCALITIES_47.map((loc) => (
                      <option key={loc} value={loc}>
                        {loc}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-end pb-1">
                  <label className="inline-flex items-center gap-2 cursor-pointer font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={skipDuplicates}
                      onChange={(e) => setSkipDuplicates(e.target.checked)}
                    />
                    Ignorer automatiquement les doublons détectés
                  </label>
                </div>
              </div>

              {/* Column mapping grid */}
              {(() => {
                const curSheet = importSheets.find((s) => s.sheetName === selectedSheetName);
                const headers = curSheet?.headers || [];
                const fields: { key: keyof ExcelColumnMapping; label: string }[] = [
                  { key: 'nomPrenoms', label: 'Nom & Prénoms' },
                  { key: 'matricule', label: 'Matricule' },
                  { key: 'fonction', label: 'Fonction / Poste' },
                  { key: 'locality', label: 'Localité / Région' },
                  { key: 'pointDeVente', label: 'Point de vente / Site' },
                  { key: 'besoinsFormations', label: 'Besoins de formation' },
                  { key: 'formationsObligatoires', label: 'Formations obligatoires' },
                  { key: 'formationsEffectuees', label: 'Formations effectuées' },
                  { key: 'statutDisponibilite', label: 'Disponibilité' },
                ];
                return (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-lg border border-slate-200 bg-slate-50/70">
                    {fields.map((f) => (
                      <div key={f.key}>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          {f.label}
                        </label>
                        <select
                          value={columnMapping[f.key]}
                          onChange={(e) =>
                            setColumnMapping((prev) => ({
                              ...prev,
                              [f.key]: e.target.value,
                            }))
                          }
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white text-xs"
                        >
                          <option value="">— Non mappé —</option>
                          {headers.map((h) => (
                            <option key={h} value={h}>
                              {h}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                );
              })()}

              {/* Preview summary */}
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-4 py-2.5 bg-[#F4F7FC] border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[#0B1F3A]">
                    Aperçu avant importation ({importPreviewRows.length} lignes analysées)
                  </span>
                  <div className="flex items-center gap-3 text-[11px]">
                    <span className="text-emerald-700 font-semibold">
                      {
                        importPreviewRows.filter(
                          (r) => !(skipDuplicates && r.isDuplicate),
                        ).length
                      }{' '}
                      à importer
                    </span>
                    <span className="text-amber-700 font-semibold">
                      {importPreviewRows.filter((r) => r.isDuplicate).length} doublon(s)
                    </span>
                    <span className="text-rose-700 font-semibold">
                      {importPreviewRows.filter((r) => r.missingFields.length > 0).length} alerte(s)
                      champ manquant
                    </span>
                  </div>
                </div>
                <div className="overflow-x-auto max-h-64 overflow-y-auto">
                  <table className="w-full text-[11px] border-collapse">
                    <thead className="bg-slate-50 text-slate-600 sticky top-0 border-b border-slate-200">
                      <tr>
                        <th className="py-2 px-2.5 text-left">Ligne</th>
                        <th className="py-2 px-2.5 text-left">Collaborateur</th>
                        <th className="py-2 px-2.5 text-left">Localité résolue</th>
                        <th className="py-2 px-2.5 text-left">Point de vente</th>
                        <th className="py-2 px-2.5 text-left">Besoins / Obligatoires</th>
                        <th className="py-2 px-2.5 text-left">Statut validation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {importPreviewRows.slice(0, 80).map((row) => (
                        <tr
                          key={row.rowIndex}
                          className={row.isDuplicate ? 'bg-amber-50/50' : ''}
                        >
                          <td className="py-1.5 px-2.5 font-mono text-slate-500">
                            L{row.rowIndex}
                          </td>
                          <td className="py-1.5 px-2.5 font-medium text-slate-900">
                            {row.collaborator.nomPrenoms}{' '}
                            {row.collaborator.matricule && `(${row.collaborator.matricule})`}
                          </td>
                          <td className="py-1.5 px-2.5 text-[#003B82] font-medium">
                            {row.collaborator.locality}
                          </td>
                          <td className="py-1.5 px-2.5 text-slate-700">
                            {row.collaborator.pointDeVente}
                          </td>
                          <td className="py-1.5 px-2.5 text-slate-700">
                            {getCollaboratorRemainingNeeds(row.collaborator).join(' · ') || '—'}
                          </td>
                          <td className="py-1.5 px-2.5">
                            {row.isDuplicate ? (
                              <span className="text-amber-800 font-semibold">
                                {row.duplicateReason}
                              </span>
                            ) : row.missingFields.length > 0 ? (
                              <span className="text-rose-700">
                                Manquant : {row.missingFields.join(', ')}
                              </span>
                            ) : (
                              <span className="text-emerald-700 font-semibold">Prêt</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsImportModalOpen(false)}
                className="px-4 py-2 text-xs font-medium border border-slate-300 rounded-md bg-white text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleConfirmExcelImport}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#003B82] text-white rounded-md hover:bg-[#002B61] cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-[#FFD100]" />
                Valider et fusionner dans la base
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: EDIT CALENDAR SESSION */}
      {editingSession && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => setEditingSession(null)}
        >
          <div
            className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-lg p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-4">
              <h3 className="text-base font-bold text-[#0B1F3A]">
                Ajuster la session planifiée
              </h3>
              <button
                type="button"
                onClick={() => setEditingSession(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditedSession} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Intitulé / Trajet
                </label>
                <input
                  type="text"
                  value={editingSession.moduleTitle}
                  onChange={(e) =>
                    setEditingSession({ ...editingSession, moduleTitle: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Localité</label>
                  <select
                    value={editingSession.locality}
                    onChange={(e) =>
                      setEditingSession({
                        ...editingSession,
                        locality: e.target.value as MadagascarLocality,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
                  >
                    {MADAGASCAR_LOCALITIES_47.map((loc) => (
                      <option key={loc} value={loc}>
                        {loc}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Statut</label>
                  <select
                    value={editingSession.statut}
                    onChange={(e) =>
                      setEditingSession({
                        ...editingSession,
                        statut: e.target.value as RegionalSessionStatus,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
                  >
                    {REGIONAL_SESSION_STATUS_ORDER.map((st) => (
                      <option key={st} value={st}>
                        {REGIONAL_SESSION_STATUS_META[st].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Date début</label>
                  <input
                    type="date"
                    value={editingSession.dateDebut}
                    onChange={(e) =>
                      setEditingSession({ ...editingSession, dateDebut: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Date fin</label>
                  <input
                    type="date"
                    value={editingSession.dateFin}
                    onChange={(e) =>
                      setEditingSession({ ...editingSession, dateFin: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Horaires</label>
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      value={editingSession.heureDebut}
                      onChange={(e) =>
                        setEditingSession({ ...editingSession, heureDebut: e.target.value })
                      }
                      className="w-full px-2 py-2 border border-slate-300 rounded-md font-mono"
                    />
                    <span>–</span>
                    <input
                      type="text"
                      value={editingSession.heureFin}
                      onChange={(e) =>
                        setEditingSession({ ...editingSession, heureFin: e.target.value })
                      }
                      className="w-full px-2 py-2 border border-slate-300 rounded-md font-mono"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Durée (h)</label>
                  <input
                    type="number"
                    min={0.5}
                    step={0.5}
                    value={editingSession.dureeHeures}
                    onChange={(e) =>
                      setEditingSession({
                        ...editingSession,
                        dureeHeures: Number(e.target.value) || 1,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Formateur</label>
                <input
                  type="text"
                  value={editingSession.formateur}
                  onChange={(e) =>
                    setEditingSession({ ...editingSession, formateur: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={editingSession.notes || ''}
                  onChange={(e) =>
                    setEditingSession({ ...editingSession, notes: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-md"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingSession(null)}
                  className="px-4 py-2 border border-slate-300 rounded-md text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#003B82] text-white rounded-md font-semibold hover:bg-[#002B61] cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5 text-[#FFD100]" />
                  Enregistrer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
