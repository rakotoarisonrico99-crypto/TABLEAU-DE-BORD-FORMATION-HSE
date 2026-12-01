import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileSpreadsheet,
  Info,
  Lock,
  MapPin,
  Pencil,
  Plus,
  RotateCcw,
  Route,
  Trash2,
  X,
} from 'lucide-react';
import {
  ComputedGlobals,
  DEFAULT_REGIONAL_ROUTES,
  MONTHLY_DATA,
  ModuleCode,
  ModuleRecord,
  PLAN_STATUS_META,
  PlanEntryKind,
  PlanStatus,
  PlannedSession,
  PlannedTravelLeg,
  addDaysToIsoDate,
  buildSessionTravelLegs,
  computeDaytimeTravelSchedule,
  downloadPlanningExcel,
  formatDateFR,
  formatNumberFR,
  formatShortDayMonthFR,
  formatTrajetDurationFR,
  getMondayOfWeekIso,
  getSessionEntryKind,
  getWeekdayNameFR,
  resolveSessionTrajetHours,
} from '../data/hse2026Data';
import { PlanSessionModal } from './PlanSessionModal';

interface PlanningViewProps {
  year: number;
  modules: ModuleRecord[];
  globals: ComputedGlobals;
  sessions: PlannedSession[];
  onSaveSession: (session: Omit<PlannedSession, 'id'>, editId?: string) => void;
  onUpdateStatus: (id: string, statut: PlanStatus) => void;
  onDeleteSession: (id: string) => void;
  onConvertToRealisation: (session: PlannedSession) => void;
  onResetPlanning: () => void;
  onClearPlanning: () => void;
}

type PlanningSubView = 'weekly' | 'calendar' | 'routes' | 'table';

type WeeklyDayCard =
  | {
      kind: 'travel';
      date: string;
      leg: PlannedTravelLeg;
      session: PlannedSession;
    }
  | {
      kind: 'formation';
      date: string;
      session: PlannedSession;
      moduleTitle: string;
      subtitle?: string;
      horaireMatin: string;
      horaireApresMidi: string;
      dureeHeures: number;
    };

function formatShortDayRange(startIso: string, endIso: string): string {
  const s = /^(\d{4})-(\d{2})-(\d{2})$/.exec(startIso);
  const e = /^(\d{4})-(\d{2})-(\d{2})$/.exec(endIso);
  if (!s || !e) return startIso;
  const sd = Number.parseInt(s[3], 10);
  const ed = Number.parseInt(e[3], 10);
  if (startIso === endIso) return `${sd}`;
  if (s[2] === e[2]) return `${sd}–${ed}`;
  return `${sd}/${s[2]}–${ed}/${e[2]}`;
}

function datesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}

export const PlanningView: React.FC<PlanningViewProps> = ({
  year,
  modules,
  globals,
  sessions,
  onSaveSession,
  onUpdateStatus,
  onDeleteSession,
  onConvertToRealisation,
  onResetPlanning,
  onClearPlanning,
}) => {
  const [subView, setSubView] = useState<PlanningSubView>('weekly');
  const [weeklyPeriodMode, setWeeklyPeriodMode] = useState<'week' | 'month'>('week');
  const [selectedWeekIso, setSelectedWeekIso] = useState<string | null>(null);
  const [selectedMonthNum, setSelectedMonthNum] = useState<number>(4);
  const [showAllWeeks, setShowAllWeeks] = useState<boolean>(false);
  const [kindFilter, setKindFilter] = useState<'ALL' | PlanEntryKind>('ALL');
  const [regionFilter, setRegionFilter] = useState<string>('ALL');
  const [trajetFilter, setTrajetFilter] = useState<string>('ALL');
  const [moduleFilter, setModuleFilter] = useState<'ALL' | ModuleCode>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | PlanStatus>('ALL');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSession, setEditingSession] = useState<PlannedSession | null>(null);
  const [modalPrefill, setModalPrefill] = useState<{
    entryKind?: PlanEntryKind;
    region?: string;
    trajet?: string;
    moisNum?: number;
    dateDebut?: string;
    moduleCode?: ModuleCode;
  }>({});
  const [deleteNotice, setDeleteNotice] = useState<string | null>(null);

  const moduleMap = useMemo(() => new Map(modules.map((m) => [m.code, m])), [modules]);

  // Combine preset routes + any custom regions/trajets created by user
  const allRoutes = useMemo(() => {
    const map = new Map<
      string,
      {
        region: string;
        trajet: string;
        etapes: string[];
        distanceKm?: number;
        dureeTrajetHeures?: number;
      }
    >();
    DEFAULT_REGIONAL_ROUTES.forEach((r) => {
      map.set(`${r.region}:::${r.trajet}`, {
        region: r.region,
        trajet: r.trajet,
        etapes: [...r.etapes],
        distanceKm: r.distanceKm,
        dureeTrajetHeures: r.dureeTrajetHeures,
      });
    });
    sessions.forEach((s) => {
      const key = `${s.region}:::${s.trajet}`;
      const existing = map.get(key);
      const resolvedHours = resolveSessionTrajetHours(s);
      if (existing) {
        if (s.lieu && !existing.etapes.includes(s.lieu)) {
          existing.etapes.push(s.lieu);
        }
        if (existing.dureeTrajetHeures === undefined && resolvedHours !== undefined) {
          existing.dureeTrajetHeures = resolvedHours;
        }
      } else {
        map.set(key, {
          region: s.region,
          trajet: s.trajet,
          etapes: s.lieu ? [s.lieu] : [],
          distanceKm: s.distanceKm,
          dureeTrajetHeures: resolvedHours,
        });
      }
    });
    return Array.from(map.values());
  }, [sessions]);

  const allRegions = useMemo(
    () => Array.from(new Set(allRoutes.map((r) => r.region))),
    [allRoutes],
  );

  const filteredRoutesForSelect = useMemo(() => {
    if (regionFilter === 'ALL') return allRoutes;
    return allRoutes.filter((r) => r.region === regionFilter);
  }, [allRoutes, regionFilter]);

  const filteredSessions = useMemo(() => {
    return sessions
      .filter((s) => {
        const entryKind = getSessionEntryKind(s);
        if (kindFilter !== 'ALL' && entryKind !== kindFilter) return false;
        if (regionFilter !== 'ALL' && s.region !== regionFilter) return false;
        if (trajetFilter !== 'ALL' && s.trajet !== trajetFilter) return false;
        if (moduleFilter !== 'ALL' && (entryKind === 'trajet' || s.moduleCode !== moduleFilter)) {
          return false;
        }
        if (statusFilter !== 'ALL' && s.statut !== statusFilter) return false;
        return true;
      })
      .sort((a, b) => a.dateDebut.localeCompare(b.dateDebut));
  }, [sessions, kindFilter, regionFilter, trajetFilter, moduleFilter, statusFilter]);

  // Rows displayed in the 12-month calendar matrix
  const matrixRoutes = useMemo(() => {
    return allRoutes.filter((r) => {
      if (regionFilter !== 'ALL' && r.region !== regionFilter) return false;
      if (trajetFilter !== 'ALL' && r.trajet !== trajetFilter) return false;
      return true;
    });
  }, [allRoutes, regionFilter, trajetFilter]);

  // Detect grouped route missions (2+ sessions on same trajet in same month) & trainer conflicts
  const logisticsInsights = useMemo(() => {
    const groupMap = new Map<string, PlannedSession[]>();
    filteredSessions.forEach((s) => {
      if (s.statut === 'reportee') return;
      const key = `${s.region}:::${s.trajet}:::${s.moisNum}`;
      const list = groupMap.get(key) ?? [];
      list.push(s);
      groupMap.set(key, list);
    });
    const groupedTours = Array.from(groupMap.values()).filter((g) => g.length >= 2);

    const conflicts: { a: PlannedSession; b: PlannedSession }[] = [];
    for (let i = 0; i < filteredSessions.length; i++) {
      for (let j = i + 1; j < filteredSessions.length; j++) {
        const a = filteredSessions[i];
        const b = filteredSessions[j];
        if (a.statut === 'reportee' || b.statut === 'reportee') continue;
        if (
          a.formateur.toLowerCase() === b.formateur.toLowerCase() &&
          a.trajet !== b.trajet &&
          datesOverlap(a.dateDebut, a.dateFin, b.dateDebut, b.dateFin)
        ) {
          conflicts.push({ a, b });
        }
      }
    }

    return { groupedTours, conflicts };
  }, [filteredSessions]);

  const kpis = useMemo(() => {
    const activeSessions = filteredSessions.filter((s) => s.statut !== 'reportee');
    const formationSessions = activeSessions.filter(
      (s) => getSessionEntryKind(s) === 'formation',
    );
    const trajetSessions = activeSessions.filter((s) => getSessionEntryKind(s) === 'trajet');

    const totalPlannedParticipants = formationSessions.reduce(
      (acc, s) => acc + s.participantsPrevus,
      0,
    );
    const upcomingParticipants = formationSessions
      .filter((s) => s.statut === 'planifiee' || s.statut === 'confirmee')
      .reduce((acc, s) => acc + s.participantsPrevus, 0);

    const distinctRegions = new Set(activeSessions.map((s) => s.region)).size;
    const distinctTrajets = new Set(activeSessions.map((s) => s.trajet)).size;
    const totalDistanceKm = activeSessions.reduce((acc, s) => acc + (s.distanceKm ?? 0), 0);
    const totalTravelHours = activeSessions.reduce(
      (acc, s) => acc + (resolveSessionTrajetHours(s) ?? 0),
      0,
    );
    const reliquat = Math.max(0, globals.objectifTotal - globals.totalRealiseComplete);
    const reliquatCoverPct =
      reliquat > 0 ? Math.min(999, Math.round((upcomingParticipants / reliquat) * 1000) / 10) : 100;

    return {
      sessionCount: activeSessions.length,
      formationCount: formationSessions.length,
      trajetCount: trajetSessions.length,
      totalPlannedParticipants,
      upcomingParticipants,
      distinctRegions,
      distinctTrajets,
      totalDistanceKm,
      totalTravelHours,
      reliquat,
      reliquatCoverPct,
    };
  }, [filteredSessions, globals.objectifTotal, globals.totalRealiseComplete]);

  // Map every active date (YYYY-MM-DD) to its travel & formation cards
  const dayCardsByDate = useMemo(() => {
    const activeSessions = filteredSessions.filter((s) => s.statut !== 'reportee');
    const map = new Map<string, WeeklyDayCard[]>();

    const pushCard = (date: string, card: WeeklyDayCard) => {
      const list = map.get(date) ?? [];
      list.push(card);
      map.set(date, list);
    };

    // 1. Place all formation days first
    activeSessions.forEach((sess) => {
      if (getSessionEntryKind(sess) !== 'formation') return;
      const mod = moduleMap.get(sess.moduleCode);
      const moduleTitle = mod?.module ?? sess.moduleCode;
      const isMultiDay = sess.dateFin > sess.dateDebut;
      let cursor = sess.dateDebut;
      let dayIndex = 0;

      while (cursor <= sess.dateFin && dayIndex < 7) {
        let subtitle: string | undefined;
        if (isMultiDay) {
          if (dayIndex === 0) subtitle = sess.sousTitreJour1 ?? 'Théorique';
          else if (dayIndex === 1) subtitle = sess.sousTitreJour2 ?? 'Pratique';
          else subtitle = `Jour ${dayIndex + 1}`;
        }
        pushCard(cursor, {
          kind: 'formation',
          date: cursor,
          session: sess,
          moduleTitle,
          subtitle,
          horaireMatin: sess.horaireMatin ?? '8h30 - 12h00',
          horaireApresMidi: sess.horaireApresMidi ?? '13h30 - 16h00',
          dureeHeures: sess.dureeFormationHeures ?? 6,
        });
        cursor = addDaysToIsoDate(cursor, 1);
        dayIndex += 1;
      }
    });

    // 2. Place standalone Trajet / Route entries directly onto their planned date range (hors nuit 20h00–05h00 si multi-jours)
    activeSessions.forEach((sess) => {
      if (getSessionEntryKind(sess) !== 'trajet') return;
      const travelHours = resolveSessionTrajetHours(sess) ?? 8;
      const departLieu = sess.lieuDepart ?? 'Antananarivo';
      const arriveeLieu = sess.lieuArrivee ?? sess.lieu;

      if (sess.dateFin > sess.dateDebut) {
        const schedule = computeDaytimeTravelSchedule(
          sess.dateDebut,
          sess.heureDepart ?? '05h00',
          travelHours,
        );
        if (schedule.segments.length >= 2) {
          schedule.segments.forEach((seg, idx) => {
            const isFirst = idx === 0;
            const isLast = idx === schedule.segments.length - 1;
            pushCard(seg.date, {
              kind: 'travel',
              date: seg.date,
              leg: {
                badge: isFirst ? sess.trajetBadge ?? 'TRAJET' : 'ROUTE',
                date: seg.date,
                heureDepart: seg.heureDepart,
                lieuDepart: isFirst
                  ? departLieu
                  : `Étape nuit (J${idx + 1}/${schedule.segments.length})`,
                heureArrivee: seg.heureArrivee,
                lieuArrivee: isLast
                  ? arriveeLieu
                  : `Pause 20h–05h (vers ${arriveeLieu})`,
                dureeHeures: seg.dureeHeures,
              },
              session: sess,
            });
          });
          return;
        }
      }

      let cursor = sess.dateDebut;
      let dayIndex = 0;
      while (cursor <= sess.dateFin && dayIndex < 7) {
        pushCard(cursor, {
          kind: 'travel',
          date: cursor,
          leg: {
            badge: sess.trajetBadge ?? 'TRAJET',
            date: cursor,
            heureDepart: sess.heureDepart ?? '05h00',
            lieuDepart: departLieu,
            heureArrivee: sess.heureArrivee ?? '18h00',
            lieuArrivee: arriveeLieu,
            dureeHeures: travelHours,
          },
          session: sess,
        });
        cursor = addDaysToIsoDate(cursor, 1);
        dayIndex += 1;
      }
    });

    // 3. Place explicit custom travel legs attached to formation sessions on open dates
    activeSessions.forEach((sess) => {
      if (getSessionEntryKind(sess) !== 'formation' || sess.etapesTrajet === undefined) return;
      sess.etapesTrajet.forEach((leg) => {
        const existing = map.get(leg.date) ?? [];
        if (existing.some((c) => c.kind === 'formation' || c.kind === 'travel')) return;
        pushCard(leg.date, {
          kind: 'travel',
          date: leg.date,
          leg,
          session: sess,
        });
      });
    });

    // 4. Auto-synthesize travel legs for formation sessions without custom legs onto open days
    activeSessions.forEach((sess) => {
      if (getSessionEntryKind(sess) !== 'formation' || sess.etapesTrajet !== undefined) return;
      const legs = buildSessionTravelLegs(sess);
      legs.forEach((leg) => {
        const existing = map.get(leg.date) ?? [];
        if (existing.some((c) => c.kind === 'formation' || c.kind === 'travel')) return;
        pushCard(leg.date, {
          kind: 'travel',
          date: leg.date,
          leg,
          session: sess,
        });
      });
    });

    return map;
  }, [filteredSessions, moduleMap]);

  // Build weekly boards (Monday–Friday + weekend if active) combining travel legs & training cards
  const weeklyBoards = useMemo(() => {
    // Group dates by ISO week (Monday)
    const weekMap = new Map<string, Set<string>>();
    Array.from(dayCardsByDate.keys()).forEach((dateIso) => {
      const mondayIso = getMondayOfWeekIso(dateIso);
      const set = weekMap.get(mondayIso) ?? new Set<string>();
      set.add(dateIso);
      weekMap.set(mondayIso, set);
    });

    return Array.from(weekMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([mondayIso, dateSet]) => {
        const fridayIso = addDaysToIsoDate(mondayIso, 4);
        const saturdayIso = addDaysToIsoDate(mondayIso, 5);
        const sundayIso = addDaysToIsoDate(mondayIso, 6);

        const dayDates = [0, 1, 2, 3, 4].map((offset) => addDaysToIsoDate(mondayIso, offset));
        if (dateSet.has(saturdayIso)) dayDates.push(saturdayIso);
        if (dateSet.has(sundayIso)) dayDates.push(sundayIso);

        const days = dayDates.map((dateIso) => ({
          date: dateIso,
          dayName: getWeekdayNameFR(dateIso),
          shortDate: formatShortDayMonthFR(dateIso),
          cards: dayCardsByDate.get(dateIso) ?? [],
        }));

        const allCards = days.flatMap((d) => d.cards);
        const travelHours = allCards.reduce(
          (acc, c) => acc + (c.kind === 'travel' ? c.leg.dureeHeures : 0),
          0,
        );
        const trainingHours = allCards.reduce(
          (acc, c) => acc + (c.kind === 'formation' ? c.dureeHeures : 0),
          0,
        );
        const hasTravel = allCards.some((c) => c.kind === 'travel');
        const hasFormation = allCards.some((c) => c.kind === 'formation');

        const weekSessions = Array.from(
          new Map(allCards.map((c) => [c.session.id, c.session])).values(),
        );
        const primarySession = weekSessions[0];
        const routeLabels = Array.from(new Set(weekSessions.map((s) => s.trajet)));

        return {
          mondayIso,
          fridayIso,
          label: `Semaine du ${formatShortDayMonthFR(mondayIso)} au ${formatShortDayMonthFR(fridayIso)}`,
          routeLabel: routeLabels.join(' · '),
          regionLabel: primarySession?.region ?? '',
          days,
          travelHours,
          trainingHours,
          hasTravel,
          hasFormation,
          primarySession,
        };
      });
  }, [dayCardsByDate]);

  const monthlyViewData = useMemo(() => {
    const monthSummaryByNum = new Map<
      number,
      { travelCount: number; formationCount: number; travelHours: number; trainingHours: number }
    >();
    MONTHLY_DATA.forEach((m) => {
      monthSummaryByNum.set(m.moisNum, {
        travelCount: 0,
        formationCount: 0,
        travelHours: 0,
        trainingHours: 0,
      });
    });

    dayCardsByDate.forEach((cards, dateIso) => {
      const mMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateIso);
      if (!mMatch || Number.parseInt(mMatch[1], 10) !== year) return;
      const mNum = Number.parseInt(mMatch[2], 10);
      const summary = monthSummaryByNum.get(mNum);
      if (!summary) return;
      cards.forEach((c) => {
        if (c.kind === 'travel') {
          summary.travelCount += 1;
          summary.travelHours += c.leg.dureeHeures;
        } else {
          summary.formationCount += 1;
          summary.trainingHours += c.dureeHeures;
        }
      });
    });

    const monthStr = String(selectedMonthNum).padStart(2, '0');
    const firstDayIso = `${year}-${monthStr}-01`;
    const daysInMonth = new Date(Date.UTC(year, selectedMonthNum, 0)).getUTCDate();
    const lastDayIso = `${year}-${monthStr}-${String(daysInMonth).padStart(2, '0')}`;
    const gridStartIso = getMondayOfWeekIso(firstDayIso);
    const lastDayMondayIso = getMondayOfWeekIso(lastDayIso);
    const gridEndIso = addDaysToIsoDate(lastDayMondayIso, 6);

    const gridDates: string[] = [];
    let cursor = gridStartIso;
    while (cursor <= gridEndIso && gridDates.length < 42) {
      gridDates.push(cursor);
      cursor = addDaysToIsoDate(cursor, 1);
    }

    const monthMeta = MONTHLY_DATA.find((m) => m.moisNum === selectedMonthNum) ?? MONTHLY_DATA[0];
    const activeStats = monthSummaryByNum.get(selectedMonthNum) ?? {
      travelCount: 0,
      formationCount: 0,
      travelHours: 0,
      trainingHours: 0,
    };

    return {
      monthMeta,
      monthSummaryByNum,
      gridDates,
      activeStats,
      quarterLabel:
        selectedMonthNum <= 3
          ? 'Q1'
          : selectedMonthNum <= 6
            ? 'Q2'
            : selectedMonthNum <= 9
              ? 'Q3'
              : 'Q4',
    };
  }, [dayCardsByDate, selectedMonthNum, year]);

  const activeWeekBoard = useMemo(() => {
    if (weeklyBoards.length === 0) return null;
    if (selectedWeekIso) {
      const matched = weeklyBoards.find((w) => w.mondayIso === selectedWeekIso);
      if (matched) return matched;
    }
    // Prefer a 5-day mission week featuring both travel and formation cards (e.g. RN7 Toliara mission)
    const fullMission =
      weeklyBoards.find(
        (w) =>
          w.hasTravel &&
          w.hasFormation &&
          w.days.filter((d) => d.cards.length > 0).length >= 4,
      ) ??
      weeklyBoards.find((w) => w.hasTravel && w.hasFormation) ??
      weeklyBoards[0];
    return fullMission;
  }, [weeklyBoards, selectedWeekIso]);

  const activeWeekIdx = activeWeekBoard
    ? weeklyBoards.findIndex((w) => w.mondayIso === activeWeekBoard.mondayIso)
    : -1;

  const openCreateModal = (prefill?: {
    entryKind?: PlanEntryKind;
    region?: string;
    trajet?: string;
    moisNum?: number;
    dateDebut?: string;
    moduleCode?: ModuleCode;
  }) => {
    setEditingSession(null);
    setModalPrefill(prefill ?? {});
    setIsModalOpen(true);
  };

  const openEditModal = (session: PlannedSession) => {
    setEditingSession(session);
    setModalPrefill({});
    setIsModalOpen(true);
  };

  const openCreateFromCurrentFilters = () => {
    openCreateModal({
      entryKind: kindFilter !== 'ALL' ? kindFilter : undefined,
      region: regionFilter !== 'ALL' ? regionFilter : undefined,
      trajet: trajetFilter !== 'ALL' ? trajetFilter : undefined,
      moduleCode: moduleFilter !== 'ALL' ? moduleFilter : undefined,
    });
  };

  const handleSaveSessionFromModal = (
    sessionData: Omit<PlannedSession, 'id'>,
    editId?: string,
  ) => {
    onSaveSession(sessionData, editId);
    if (!editId) {
      if ((sessionData.entryKind ?? 'formation') === 'trajet') {
        const depart = sessionData.lieuDepart || 'Départ';
        const arrivee = sessionData.lieuArrivee || sessionData.lieu;
        setDeleteNotice(
          `Trajet « ${depart} → ${arrivee} » ajouté dans le calendrier (${year}).`,
        );
      } else {
        setDeleteNotice(
          `Session « ${sessionData.moduleCode} · ${sessionData.lieu} » ajoutée dans le calendrier de formation (${year}).`,
        );
      }
    }
  };

  const handleDeletePlanningRow = (sess: PlannedSession) => {
    onDeleteSession(sess.id);
    const label =
      getSessionEntryKind(sess) === 'trajet'
        ? `${sess.trajetBadge ?? 'TRAJET'} · ${
            sess.lieuDepart ? `${sess.lieuDepart} → ${sess.lieuArrivee || sess.lieu}` : sess.lieu
          }`
        : `${sess.moduleCode} · ${sess.lieu}`;
    setDeleteNotice(
      sess.convertedEntryId
        ? `Ligne « ${label} » supprimée du planning uniquement. L’enregistrement déjà comptabilisé dans l’Historique des ajouts et le tableau de bord est conservé.`
        : `Ligne « ${label} » supprimée du planning uniquement. L’Historique des ajouts et le tableau de bord restent inchangés.`,
    );
  };

  const handleDeleteWeeklyCard = (card: WeeklyDayCard) => {
    if (card.kind === 'travel' && getSessionEntryKind(card.session) === 'formation') {
      const baseLegs = card.session.etapesTrajet ?? buildSessionTravelLegs(card.session);
      let removed = false;
      const remainingLegs = baseLegs.filter((l) => {
        if (
          !removed &&
          l.date === card.leg.date &&
          l.badge === card.leg.badge &&
          l.heureDepart === card.leg.heureDepart &&
          l.lieuArrivee === card.leg.lieuArrivee
        ) {
          removed = true;
          return false;
        }
        return true;
      });
      const { id, ...rest } = card.session;
      onSaveSession({ ...rest, etapesTrajet: remainingLegs }, id);
      setDeleteNotice(
        `Étape « ${card.leg.badge} · ${card.leg.lieuDepart} → ${card.leg.lieuArrivee} » effacée du planning.`,
      );
      return;
    }
    handleDeletePlanningRow(card.session);
  };

  const handleClearPlanningRows = () => {
    onClearPlanning();
  };

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <section className="bg-white border border-slate-200 border-t-2 border-t-[#003B82] rounded-lg grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-5">
          <div className="text-xs text-slate-500">Planning Formations & Trajets ({year})</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#0B1F3A] mt-1">
            {formatNumberFR(kpis.sessionCount)}{' '}
            <span className="text-xs font-normal text-slate-500">
              ({formatNumberFR(kpis.totalPlannedParticipants)} pers.)
            </span>
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {kpis.formationCount} formation{kpis.formationCount > 1 ? 's' : ''} · {kpis.trajetCount}{' '}
            trajet{kpis.trajetCount > 1 ? 's' : ''} · {formatNumberFR(kpis.upcomingParticipants)} pers. à venir
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs text-slate-500">Couverture régionale & axes</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#003B82] mt-1">
            {kpis.distinctRegions}{' '}
            <span className="text-xs font-normal text-slate-500">
              région{kpis.distinctRegions > 1 ? 's' : ''} · {kpis.distinctTrajets} trajet
              {kpis.distinctTrajets > 1 ? 's' : ''}
            </span>
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {allRoutes.length} axes régionaux configurés
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs text-slate-500">Optimisation & durée des trajets</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#0B1F3A] mt-1">
            {formatTrajetDurationFR(kpis.totalTravelHours)}{' '}
            <span className="text-xs font-normal text-slate-500">
              ({formatNumberFR(kpis.totalDistanceKm)} km · {logisticsInsights.groupedTours.length}{' '}
              tournée{logisticsInsights.groupedTours.length > 1 ? 's' : ''})
            </span>
          </div>
          <div className="text-xs mt-1">
            {logisticsInsights.conflicts.length > 0 ? (
              <span className="text-rose-700 font-medium">
                {logisticsInsights.conflicts.length} chevauchement(s) formateur à vérifier
              </span>
            ) : (
              <span className="text-emerald-700">Aucun conflit de dates formateur</span>
            )}
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs text-slate-500">Couverture du reliquat annuel</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#B47B00] mt-1">
            {formatNumberFR(kpis.reliquatCoverPct, 1)} %
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {formatNumberFR(kpis.upcomingParticipants)} prévues sur {formatNumberFR(kpis.reliquat)} pers. restantes
          </div>
        </div>
      </section>

      {/* Toolbar: Sub-views + Filters + Actions */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#0B1F3A]">
              Calendrier annuel & outil de planification par région et trajet ({year})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Planifiez vos formations sur les 12 mois, regroupez les étapes par axe routier et convertissez les sessions réalisées
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => downloadPlanningExcel(filteredSessions, modules, year)}
              disabled={filteredSessions.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Calendrier excel
            </button>
            <button
              type="button"
              onClick={() => openCreateModal({ entryKind: 'trajet' })}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#EFF4FF] text-[#1F4999] border border-[#6C93F8] rounded-lg hover:bg-[#DFE9FF] transition-colors whitespace-nowrap shrink-0"
            >
              <Route className="w-3.5 h-3.5 text-[#2F66E8]" />
              Planifier un trajet
            </button>
            <button
              type="button"
              onClick={() => openCreateModal({ entryKind: 'formation' })}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#003B82] text-white rounded-lg hover:bg-[#002B61] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 text-[#FFD100]" />
              Planifier une formation
            </button>
          </div>
        </div>

        {/* Sub-view switcher + Filter controls */}
        <div className="pt-3 border-t border-slate-100 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="inline-flex flex-wrap items-center p-1 bg-slate-100 rounded-lg w-fit gap-0.5">
            <button
              type="button"
              onClick={() => setSubView('weekly')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                subView === 'weekly'
                  ? 'bg-[#003B82] text-white shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              Trajet & Formation (Semaine / Mois)
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={kindFilter}
              onChange={(e) => setKindFilter(e.target.value as 'ALL' | PlanEntryKind)}
              aria-label="Filtrer par type (formation ou trajet)"
              className="text-xs bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-800 font-medium focus-visible:outline-2 focus-visible:outline-[#003B82]"
            >
              <option value="ALL">Formations & Trajets</option>
              <option value="formation">Planning de formation</option>
              <option value="trajet">Planning de trajet</option>
            </select>

            <select
              value={regionFilter}
              onChange={(e) => {
                setRegionFilter(e.target.value);
                setTrajetFilter('ALL');
              }}
              aria-label="Filtrer par région"
              className="text-xs bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-800 focus-visible:outline-2 focus-visible:outline-[#003B82]"
            >
              <option value="ALL">Toutes les régions</option>
              {allRegions.map((reg) => (
                <option key={reg} value={reg}>
                  {reg}
                </option>
              ))}
            </select>

            <select
              value={trajetFilter}
              onChange={(e) => setTrajetFilter(e.target.value)}
              aria-label="Filtrer par trajet"
              className="text-xs bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-800 max-w-[230px] focus-visible:outline-2 focus-visible:outline-[#003B82]"
            >
              <option value="ALL">Tous les trajets</option>
              {filteredRoutesForSelect.map((r) => (
                <option key={`${r.region}-${r.trajet}`} value={r.trajet}>
                  {r.trajet}
                </option>
              ))}
            </select>

            <select
              value={moduleFilter}
              onChange={(e) => setModuleFilter(e.target.value as 'ALL' | ModuleCode)}
              aria-label="Filtrer par module"
              className="text-xs bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-800 focus-visible:outline-2 focus-visible:outline-[#003B82]"
            >
              <option value="ALL">Tous les modules</option>
              {modules.map((m) => (
                <option key={m.code} value={m.code}>
                  {m.code} — {m.module}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | PlanStatus)}
              aria-label="Filtrer par statut"
              className="text-xs bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-800 focus-visible:outline-2 focus-visible:outline-[#003B82]"
            >
              <option value="ALL">Tous statuts</option>
              {(Object.keys(PLAN_STATUS_META) as PlanStatus[]).map((key) => (
                <option key={key} value={key}>
                  {PLAN_STATUS_META[key].label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Conflict Warning Banner if overlapping trainer dates across routes */}
        {logisticsInsights.conflicts.length > 0 && (
          <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold">
                Attention : {logisticsInsights.conflicts.length} chevauchement(s) détecté(s) sur des trajets différents
              </span>
              <div className="text-amber-800 mt-0.5 space-y-0.5">
                {logisticsInsights.conflicts.slice(0, 3).map((c, idx) => (
                  <div key={idx}>
                    {c.a.formateur} :{' '}
                    <strong>
                      {getSessionEntryKind(c.a) === 'trajet'
                        ? c.a.trajetBadge ?? 'TRAJET'
                        : c.a.moduleCode}
                    </strong>{' '}
                    ({c.a.trajet}, {formatDateFR(c.a.dateDebut)}) chevauche{' '}
                    <strong>
                      {getSessionEntryKind(c.b) === 'trajet'
                        ? c.b.trajetBadge ?? 'TRAJET'
                        : c.b.moduleCode}
                    </strong>{' '}
                    ({c.b.trajet}, {formatDateFR(c.b.dateDebut)}).
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      {deleteNotice && (
        <div className="px-4 py-2.5 rounded-lg border border-[#BDD3F2] bg-[#EBF2FC] flex flex-wrap items-center justify-between gap-3 text-xs text-[#003B82]">
          <span className="inline-flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#003B82] shrink-0" />
            {deleteNotice}
          </span>
          <div className="flex items-center gap-2">
            {subView !== 'calendar' && (
              <button
                type="button"
                onClick={() => setSubView('calendar')}
                className="px-2.5 py-1 text-[11px] font-medium bg-white border border-[#BDD3F2] text-[#003B82] rounded hover:bg-[#F4F7FC] transition-colors"
              >
                Voir le calendrier (12 mois)
              </button>
            )}
            <button
              type="button"
              onClick={() => setDeleteNotice(null)}
              className="p-1 text-[#003B82]/70 hover:text-[#003B82] rounded"
              aria-label="Fermer le message"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* SUBVIEW 0: Weekly Mission Card Grid (Trajet / Route + Formation) */}
      {subView === 'weekly' && (
        <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-5">
          {/* Week / Month navigation & summary bar */}
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Toggle Vue semaine / Vue mensuelle */}
              <div
                className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200"
                role="group"
                aria-label="Mode d’affichage temporel"
              >
                <button
                  type="button"
                  onClick={() => setWeeklyPeriodMode('week')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                    weeklyPeriodMode === 'week'
                      ? 'bg-[#003B82] text-white shadow-2xs font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Vue semaine
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (weeklyPeriodMode !== 'month' && activeWeekBoard) {
                      const m = Number.parseInt(activeWeekBoard.mondayIso.slice(5, 7), 10);
                      if (Number.isFinite(m) && m >= 1 && m <= 12) {
                        setSelectedMonthNum(m);
                      }
                    }
                    setWeeklyPeriodMode('month');
                  }}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                    weeklyPeriodMode === 'month'
                      ? 'bg-[#003B82] text-white shadow-2xs font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Vue mensuelle
                </button>
              </div>

              {weeklyPeriodMode === 'week' ? (
                <>
                  {weeklyBoards.length > 0 && activeWeekBoard && !showAllWeeks && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          if (activeWeekIdx > 0) {
                            setSelectedWeekIso(weeklyBoards[activeWeekIdx - 1].mondayIso);
                          }
                        }}
                        disabled={activeWeekIdx <= 0}
                        className="p-1.5 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                        aria-label="Semaine précédente"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <select
                        value={activeWeekBoard.mondayIso}
                        onChange={(e) => setSelectedWeekIso(e.target.value)}
                        aria-label="Sélectionner une semaine de mission"
                        className="text-xs font-medium bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-[#0B1F3A] focus-visible:outline-2 focus-visible:outline-[#003B82]"
                      >
                        {weeklyBoards.map((w) => (
                          <option key={w.mondayIso} value={w.mondayIso}>
                            {w.label} — {w.routeLabel}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          if (activeWeekIdx >= 0 && activeWeekIdx < weeklyBoards.length - 1) {
                            setSelectedWeekIso(weeklyBoards[activeWeekIdx + 1].mondayIso);
                          }
                        }}
                        disabled={activeWeekIdx < 0 || activeWeekIdx >= weeklyBoards.length - 1}
                        className="p-1.5 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                        aria-label="Semaine suivante"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </>
                  )}
                  {weeklyBoards.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setShowAllWeeks((v) => !v)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                        showAllWeeks
                          ? 'bg-[#003B82] text-white border-[#003B82]'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {showAllWeeks
                        ? 'Afficher la semaine active uniquement'
                        : `Voir toutes les semaines (${weeklyBoards.length})`}
                    </button>
                  )}
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setSelectedMonthNum((m) => Math.max(1, m - 1))}
                    disabled={selectedMonthNum <= 1}
                    className="p-1.5 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                    aria-label="Mois précédent"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <select
                    value={selectedMonthNum}
                    onChange={(e) => setSelectedMonthNum(Number.parseInt(e.target.value, 10))}
                    aria-label="Sélectionner un mois"
                    className="text-xs font-medium bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-[#0B1F3A] focus-visible:outline-2 focus-visible:outline-[#003B82]"
                  >
                    {MONTHLY_DATA.map((m) => {
                      const s = monthlyViewData.monthSummaryByNum.get(m.moisNum);
                      const parts: string[] = [];
                      if (s && s.travelCount > 0) {
                        parts.push(`${s.travelCount} trajet${s.travelCount > 1 ? 's' : ''}`);
                      }
                      if (s && s.formationCount > 0) {
                        parts.push(`${s.formationCount} form.`);
                      }
                      return (
                        <option key={m.moisNum} value={m.moisNum}>
                          {m.mois} {year}
                          {parts.length > 0 ? ` — ${parts.join(' · ')}` : ''}
                        </option>
                      );
                    })}
                  </select>
                  <button
                    type="button"
                    onClick={() => setSelectedMonthNum((m) => Math.min(12, m + 1))}
                    disabled={selectedMonthNum >= 12}
                    className="p-1.5 rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                    aria-label="Mois suivant"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#2F66E8] inline-block" />
                Trajet / Route
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#16794B] inline-block" />
                Formation (Matin & Après-midi)
              </span>
              <span className="text-slate-400">
                · Cliquer sur une carte pour modifier ou sur la corbeille pour effacer
              </span>
            </div>
          </div>

          {weeklyPeriodMode === 'month' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#0B1F3A]">
                    {monthlyViewData.monthMeta.mois} {year}{' '}
                    <span className="text-xs font-medium text-slate-500">
                      ({monthlyViewData.quarterLabel})
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500">
                    Vue mensuelle complète — cliquez sur + pour planifier un trajet ou une formation à une date précise
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                  {monthlyViewData.activeStats.travelHours > 0 && (
                    <span className="px-2.5 py-1 rounded-md bg-[#EFF4FF] text-[#1F4999] border border-[#C7D7FE] font-semibold">
                      {formatTrajetDurationFR(monthlyViewData.activeStats.travelHours)} trajet
                    </span>
                  )}
                  {monthlyViewData.activeStats.trainingHours > 0 && (
                    <span className="px-2.5 py-1 rounded-md bg-[#EAF9F1] text-[#166644] border border-[#BCE6CF] font-semibold">
                      {formatTrajetDurationFR(monthlyViewData.activeStats.trainingHours)} formation
                    </span>
                  )}
                  {monthlyViewData.activeStats.travelCount === 0 &&
                    monthlyViewData.activeStats.formationCount === 0 && (
                      <span className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-500 border border-slate-200">
                        Aucune activité ce mois-ci
                      </span>
                    )}
                </div>
              </div>

              <div className="overflow-x-auto">
                <div className="min-w-[820px] border border-slate-200 rounded-xl overflow-hidden">
                  <div className="grid grid-cols-7 bg-[#F4F7FC] border-b border-slate-200">
                    {['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'].map(
                      (dayLabel, idx) => (
                        <div
                          key={dayLabel}
                          className={`py-2 px-2.5 text-center text-[11px] font-semibold border-r last:border-r-0 border-slate-200 ${
                            idx >= 5 ? 'text-slate-500' : 'text-[#0B1F3A]'
                          }`}
                        >
                          {dayLabel}
                        </div>
                      ),
                    )}
                  </div>

                  <div className="grid grid-cols-7 divide-x divide-y divide-slate-200">
                    {monthlyViewData.gridDates.map((dateIso) => {
                      const dMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateIso);
                      const cellMonthNum = dMatch ? Number.parseInt(dMatch[2], 10) : selectedMonthNum;
                      const dayNum = dMatch ? Number.parseInt(dMatch[3], 10) : 1;
                      const isCurrentMonth = cellMonthNum === selectedMonthNum;
                      const cards = dayCardsByDate.get(dateIso) ?? [];
                      const isWeekend =
                        getWeekdayNameFR(dateIso) === 'Samedi' ||
                        getWeekdayNameFR(dateIso) === 'Dimanche';

                      return (
                        <div
                          key={dateIso}
                          className={`min-h-[124px] p-2 flex flex-col gap-1.5 group transition-colors ${
                            !isCurrentMonth
                              ? 'bg-slate-50/80 text-slate-400'
                              : isWeekend
                                ? 'bg-slate-50/40'
                                : 'bg-white'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span
                              className={`text-xs font-mono font-semibold ${
                                isCurrentMonth ? 'text-[#0B1F3A]' : 'text-slate-400'
                              }`}
                            >
                              {dayNum}
                              {!isCurrentMonth && (
                                <span className="ml-1 text-[10px] font-sans font-normal">
                                  {MONTHLY_DATA.find((m) => m.moisNum === cellMonthNum)?.moisCourt}
                                </span>
                              )}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                openCreateModal({
                                  region: regionFilter !== 'ALL' ? regionFilter : undefined,
                                  trajet: trajetFilter !== 'ALL' ? trajetFilter : undefined,
                                  dateDebut: dateIso,
                                })
                              }
                              className="p-0.5 rounded text-slate-400 opacity-60 group-hover:opacity-100 hover:text-[#003B82] hover:bg-[#EBF2FC] transition-all"
                              title={`Planifier le ${formatDateFR(dateIso)}`}
                              aria-label={`Planifier le ${formatDateFR(dateIso)}`}
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="space-y-1 flex-1">
                            {cards.map((card, idx) => {
                              if (card.kind === 'travel') {
                                return (
                                  <div
                                    key={`${card.session.id}-tr-${idx}`}
                                    role="button"
                                    tabIndex={0}
                                    onClick={() => openEditModal(card.session)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault();
                                        openEditModal(card.session);
                                      }
                                    }}
                                    className="rounded-lg border border-[#6C93F8] bg-[#EFF4FF] px-2 py-1.5 text-[10.5px] leading-tight cursor-pointer hover:border-[#2F66E8] hover:shadow-2xs transition-all"
                                    title={`${card.leg.badge} : ${card.leg.lieuDepart} → ${card.leg.lieuArrivee} (${card.leg.heureDepart} → ${card.leg.heureArrivee})`}
                                  >
                                    <div className="flex items-center justify-between gap-1">
                                      <span className="bg-[#2F66E8] text-white text-[8.5px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded">
                                        {card.leg.badge}
                                      </span>
                                      <div className="flex items-center gap-0.5">
                                        <span className="font-mono text-[9.5px] text-[#1F4999]">
                                          {card.leg.heureDepart}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleDeleteWeeklyCard(card);
                                          }}
                                          className="p-0.5 rounded text-[#4C6CB0] hover:text-rose-700 hover:bg-rose-50 transition-colors"
                                          title="Effacer du planning"
                                          aria-label={`Effacer ${card.leg.badge} du ${formatDateFR(dateIso)}`}
                                        >
                                          <Trash2 className="w-3 h-3" />
                                        </button>
                                      </div>
                                    </div>
                                    <div className="font-medium text-[#0F295C] mt-1 line-clamp-2">
                                      {card.leg.lieuDepart} → {card.leg.lieuArrivee}
                                    </div>
                                    <div className="text-[9.5px] font-mono text-[#2A4C96] mt-0.5">
                                      {card.leg.heureDepart}–{card.leg.heureArrivee} ·{' '}
                                      {formatTrajetDurationFR(card.leg.dureeHeures)}
                                    </div>
                                  </div>
                                );
                              }

                              return (
                                <div
                                  key={`${card.session.id}-fm-${idx}`}
                                  role="button"
                                  tabIndex={0}
                                  onClick={() => openEditModal(card.session)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault();
                                      openEditModal(card.session);
                                    }
                                  }}
                                  className="rounded-lg border border-[#56B886] bg-[#EAF9F1] px-2 py-1.5 text-[10.5px] leading-tight cursor-pointer hover:border-[#16794B] hover:shadow-2xs transition-all"
                                  title={`${card.moduleTitle} (${card.session.lieu}) · ${card.horaireMatin} / ${card.horaireApresMidi}`}
                                >
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="bg-[#16794B] text-white text-[8.5px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded">
                                      {card.session.moduleCode}
                                    </span>
                                    <div className="flex items-center gap-0.5">
                                      <span className="font-mono text-[9.5px] text-[#166644]">
                                        {formatTrajetDurationFR(card.dureeHeures)}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleDeleteWeeklyCard(card);
                                        }}
                                        className="p-0.5 rounded text-[#2A7254] hover:text-rose-700 hover:bg-rose-50 transition-colors"
                                        title="Effacer du planning"
                                        aria-label={`Effacer ${card.moduleTitle} du ${formatDateFR(dateIso)}`}
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    </div>
                                  </div>
                                  <div className="font-semibold text-[#0E3F2C] mt-1 line-clamp-2">
                                    {card.moduleTitle}
                                  </div>
                                  {card.subtitle && (
                                    <div className="text-[9.5px] text-[#2A7254]">{card.subtitle}</div>
                                  )}
                                  <div className="text-[9.5px] text-[#2A7254] truncate mt-0.5">
                                    {card.session.lieu}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          ) : weeklyBoards.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500 space-y-3">
              <p>Aucune mission planifiée ne correspond aux filtres sélectionnés.</p>
              <button
                type="button"
                onClick={openCreateFromCurrentFilters}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#003B82] text-white rounded-lg hover:bg-[#002B61] transition-colors"
              >
                <Plus className="w-3.5 h-3.5 text-[#FFD100]" />
                Ajouter dans le calendrier de formation
              </button>
            </div>
          ) : (
            <div className="space-y-8">
              {(showAllWeeks ? weeklyBoards : activeWeekBoard ? [activeWeekBoard] : []).map(
                (week) => (
                  <div key={week.mondayIso} className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-[#0B1F3A]">{week.label}</h3>
                        <p className="text-xs text-slate-500">
                          {week.regionLabel ? `${week.regionLabel} · ` : ''}
                          {week.routeLabel}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                        {week.travelHours > 0 && (
                          <span className="px-2.5 py-1 rounded-md bg-[#EFF4FF] text-[#1F4999] border border-[#C7D7FE] font-semibold">
                            {formatTrajetDurationFR(week.travelHours)} trajet
                          </span>
                        )}
                        {week.trainingHours > 0 && (
                          <span className="px-2.5 py-1 rounded-md bg-[#EAF9F1] text-[#166644] border border-[#BCE6CF] font-semibold">
                            {formatTrajetDurationFR(week.trainingHours)} formation
                          </span>
                        )}
                      </div>
                    </div>

                    <div
                      className={`grid grid-cols-1 sm:grid-cols-2 ${
                        week.days.length > 5 ? 'lg:grid-cols-4 xl:grid-cols-7' : 'lg:grid-cols-5'
                      } gap-3.5`}
                    >
                      {week.days.map((day) => {
                        const primaryCard = day.cards[0];

                        if (!primaryCard) {
                          return (
                            <button
                              key={day.date}
                              type="button"
                              onClick={() =>
                                openCreateModal({
                                  region:
                                    week.primarySession?.region ??
                                    (regionFilter !== 'ALL' ? regionFilter : undefined),
                                  trajet:
                                    week.primarySession?.trajet ??
                                    (trajetFilter !== 'ALL' ? trajetFilter : undefined),
                                  dateDebut: day.date,
                                })
                              }
                              className="border border-dashed border-slate-300 bg-slate-50/60 rounded-xl p-4 flex flex-col justify-between min-h-[296px] text-left hover:border-[#003B82]/50 hover:bg-[#EBF2FC]/40 transition-colors group"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <div className="text-[15px] font-bold text-slate-700">
                                    {day.dayName}
                                  </div>
                                  <div className="text-[11px] text-slate-400">{day.shortDate}</div>
                                </div>
                              </div>
                              <div className="flex flex-col items-center justify-center gap-1.5 text-slate-400 group-hover:text-[#003B82] py-8">
                                <Plus className="w-5 h-5" />
                                <span className="text-xs font-medium">Planifier</span>
                              </div>
                              <div className="pt-3 border-t border-slate-200 text-[11px] text-slate-400">
                                Journée libre
                              </div>
                            </button>
                          );
                        }

                        if (primaryCard.kind === 'travel') {
                          const { leg, session } = primaryCard;
                          return (
                            <div
                              key={day.date}
                              role="button"
                              tabIndex={0}
                              onClick={() => openEditModal(session)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  openEditModal(session);
                                }
                              }}
                              className="bg-[#EFF4FF] border border-[#6C93F8] rounded-xl p-4 flex flex-col justify-between min-h-[296px] text-left transition-all hover:shadow-md hover:border-[#2F66E8] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#2F66E8]"
                              title={`Cliquer pour modifier l’étape de trajet (${leg.lieuDepart} → ${leg.lieuArrivee})`}
                            >
                              <div className="flex items-start justify-between gap-2 w-full">
                                <div>
                                  <div className="text-[15px] font-bold text-[#0F295C]">
                                    {day.dayName}
                                  </div>
                                  <div className="text-[11px] text-[#4C6CB0]">{day.shortDate}</div>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  <span className="bg-[#2F66E8] text-white text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded-md">
                                    {leg.badge}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleDeleteWeeklyCard(primaryCard);
                                    }}
                                    className="p-1 rounded-md text-[#4C6CB0] hover:text-rose-700 hover:bg-rose-50 transition-colors"
                                    title="Effacer du planning"
                                    aria-label={`Effacer ${leg.badge} (${leg.lieuDepart} → ${leg.lieuArrivee}) du planning`}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              <div className="flex-1 flex flex-col justify-between my-5 relative pl-5 w-full">
                                <span
                                  aria-hidden="true"
                                  className="absolute left-[4px] top-[10px] bottom-[22px] border-l-2 border-dashed border-[#5D87F4]"
                                />
                                <div className="relative">
                                  <span
                                    aria-hidden="true"
                                    className="absolute -left-5 top-[4px] w-2.5 h-2.5 rounded-full bg-[#2F66E8]"
                                  />
                                  <div className="font-mono text-[15px] font-bold text-[#0F295C] leading-none">
                                    {leg.heureDepart}
                                  </div>
                                  <div className="text-xs font-medium text-[#2A4C96] mt-1">
                                    {leg.lieuDepart}
                                  </div>
                                </div>

                                <div className="relative">
                                  <span
                                    aria-hidden="true"
                                    className="absolute -left-5 top-[4px] w-2.5 h-2.5 rounded-full bg-[#2F66E8]"
                                  />
                                  <div className="font-mono text-[15px] font-bold text-[#0F295C] leading-none">
                                    {leg.heureArrivee}
                                  </div>
                                  <div className="text-xs font-medium text-[#2A4C96] mt-1">
                                    {leg.lieuArrivee}
                                  </div>
                                </div>
                              </div>

                              <div className="pt-3 border-t border-[#C7D7FE] text-xs font-medium text-[#1F4999] w-full">
                                {formatTrajetDurationFR(leg.dureeHeures)} de trajet prévu
                              </div>
                            </div>
                          );
                        }

                        // Green FORMATION card (handles 1 or more formation cards on the same day cleanly)
                        const formationCards = day.cards.filter(
                          (c): c is Extract<WeeklyDayCard, { kind: 'formation' }> =>
                            c.kind === 'formation',
                        );
                        const mainForm = formationCards[0];
                        const totalDayFormHours = formationCards.reduce(
                          (acc, c) => acc + c.dureeHeures,
                          0,
                        );

                        return (
                          <div
                            key={day.date}
                            role="button"
                            tabIndex={0}
                            onClick={() => openEditModal(mainForm.session)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                openEditModal(mainForm.session);
                              }
                            }}
                            className="bg-[#EAF9F1] border border-[#56B886] rounded-xl p-4 flex flex-col justify-between min-h-[296px] text-left transition-all hover:shadow-md hover:border-[#16794B] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#16794B]"
                            title={`Cliquer pour modifier ${mainForm.moduleTitle} (${mainForm.session.lieu})`}
                          >
                            <div className="w-full">
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <div className="text-[15px] font-bold text-[#0E3F2C]">
                                    {day.dayName}
                                  </div>
                                  <div className="text-[11px] text-[#2A7254]">{day.shortDate}</div>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  <span className="bg-[#16794B] text-white text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded-md">
                                    FORMATION
                                  </span>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleDeleteWeeklyCard(mainForm);
                                    }}
                                    className="p-1 rounded-md text-[#2A7254] hover:text-rose-700 hover:bg-rose-50 transition-colors"
                                    title="Effacer du planning"
                                    aria-label={`Effacer la formation ${mainForm.moduleTitle} (${mainForm.session.lieu}) du planning`}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              <div className="mt-3">
                                <div className="text-[13.5px] font-bold text-[#0E3F2C] leading-snug">
                                  {mainForm.moduleTitle}
                                </div>
                                {mainForm.subtitle && (
                                  <div className="text-xs font-medium text-[#2A7254] mt-0.5">
                                    {mainForm.subtitle}
                                  </div>
                                )}
                                {formationCards.length > 1 && (
                                  <div className="text-[11px] font-medium text-[#16794B] mt-1">
                                    + {formationCards.length - 1} autre session
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="my-3 space-y-2 w-full">
                              <div className="bg-white border border-[#BCE6CF] rounded-lg px-3 py-2 shadow-2xs">
                                <div className="text-[11px] text-[#357E5F]">Matin</div>
                                <div className="font-mono text-xs font-bold text-[#0F2F21] mt-0.5">
                                  {mainForm.horaireMatin}
                                </div>
                              </div>
                              <div className="bg-white border border-[#BCE6CF] rounded-lg px-3 py-2 shadow-2xs">
                                <div className="text-[11px] text-[#357E5F]">Après-midi</div>
                                <div className="font-mono text-xs font-bold text-[#0F2F21] mt-0.5">
                                  {mainForm.horaireApresMidi}
                                </div>
                              </div>
                            </div>

                            <div className="pt-3 border-t border-[#BCE6CF] text-xs font-medium text-[#166644] flex items-center justify-between gap-2 w-full">
                              <span>{formatTrajetDurationFR(totalDayFormHours)} de formation</span>
                              <span className="text-[10px] font-mono text-[#2A7254] truncate">
                                {mainForm.session.lieu}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ),
              )}
            </div>
          )}
        </section>
      )}

      {/* SUBVIEW 1: Annual 12-Month Calendar Matrix by Region & Trajet */}
      {subView === 'calendar' && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-[#F4F7FC]">
            <div className="text-xs text-slate-600">
              Cliquez sur <strong className="text-[#0B1F3A]">+</strong> dans une case pour planifier sur ce trajet et ce mois, ou cliquez sur une session pour la modifier.
            </div>
            <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600">
              {(Object.keys(PLAN_STATUS_META) as PlanStatus[]).map((key) => (
                <span key={key} className="inline-flex items-center gap-1.5">
                  <span className={`w-2 h-2 rounded-xs ${PLAN_STATUS_META[key].dotClass}`} />
                  {PLAN_STATUS_META[key].label}
                </span>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse min-w-[1180px]">
              <thead>
                <tr className="border-b border-slate-200 bg-[#F4F7FC] text-slate-600">
                  <th className="py-2.5 px-3.5 text-left font-semibold sticky left-0 z-10 bg-[#F4F7FC] border-r border-slate-200 min-w-[230px]">
                    Région & Trajet / Axe
                  </th>
                  {MONTHLY_DATA.map((m) => (
                    <th
                      key={m.moisNum}
                      className="py-2.5 px-2 text-center font-semibold border-r border-slate-100 min-w-[92px]"
                    >
                      <div>{m.moisCourt}</div>
                      <div className="text-[10px] font-normal text-slate-400">
                        {m.moisNum <= 3 ? 'Q1' : m.moisNum <= 6 ? 'Q2' : m.moisNum <= 9 ? 'Q3' : 'Q4'}
                      </div>
                    </th>
                  ))}
                  <th className="py-2.5 px-3 text-right font-semibold min-w-[95px]">Total axe</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {matrixRoutes.map((route) => {
                  const routeSessions = filteredSessions.filter(
                    (s) => s.region === route.region && s.trajet === route.trajet,
                  );
                  const activeRouteSessions = routeSessions.filter((s) => s.statut !== 'reportee');
                  const routeParticipants = activeRouteSessions
                    .filter((s) => getSessionEntryKind(s) === 'formation')
                    .reduce((acc, s) => acc + s.participantsPrevus, 0);
                  const routeTravelHours = activeRouteSessions.reduce(
                    (acc, s) => acc + (resolveSessionTrajetHours(s) ?? 0),
                    0,
                  );

                  return (
                    <tr key={`${route.region}:::${route.trajet}`} className="align-top">
                      <td className="p-3 sticky left-0 z-10 bg-white border-r border-slate-200">
                        <div className="text-[11px] font-medium text-[#003B82]">{route.region}</div>
                        <div className="font-semibold text-[#0B1F3A] leading-snug mt-0.5">
                          {route.trajet}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                          <span>
                            {route.distanceKm ? `${formatNumberFR(route.distanceKm)} km` : 'Axe régional'}
                          </span>
                          {route.dureeTrajetHeures ? (
                            <span className="inline-flex items-center gap-0.5 text-[#003B82] font-medium">
                              · <Clock className="w-2.5 h-2.5" />{' '}
                              {formatTrajetDurationFR(route.dureeTrajetHeures)} trajet
                            </span>
                          ) : null}
                        </div>
                        {route.etapes.length > 0 && (
                          <div className="text-[10px] text-slate-400 mt-0.5 truncate max-w-[215px]">
                            {route.etapes.slice(0, 3).join(' → ')}
                          </div>
                        )}
                      </td>

                      {MONTHLY_DATA.map((m) => {
                        const cellSessions = routeSessions.filter((s) => s.moisNum === m.moisNum);
                        return (
                          <td
                            key={m.moisNum}
                            className={`p-1.5 border-r border-slate-100 group align-top ${
                              cellSessions.length >= 2 ? 'bg-[#EBF2FC]/60' : ''
                            }`}
                          >
                            <div className="space-y-1.5 min-h-[58px]">
                              {cellSessions.map((sess) => {
                                const meta = PLAN_STATUS_META[sess.statut];
                                const travelHours = resolveSessionTrajetHours(sess);
                                const isTrajet = getSessionEntryKind(sess) === 'trajet';

                                if (isTrajet) {
                                  const depart = sess.lieuDepart || 'Départ';
                                  const arrivee = sess.lieuArrivee || sess.lieu;
                                  return (
                                    <button
                                      key={sess.id}
                                      type="button"
                                      onClick={() => openEditModal(sess)}
                                      className="w-full text-left p-1.5 rounded border text-[11px] leading-tight transition-shadow hover:shadow-xs bg-[#EFF4FF] border-[#6C93F8] text-[#0F295C]"
                                      title={`${sess.trajetBadge ?? 'TRAJET'} : ${depart} → ${arrivee} (${formatDateFR(
                                        sess.dateDebut,
                                      )})${
                                        travelHours ? ` · ${formatTrajetDurationFR(travelHours)}` : ''
                                      } · Cliquer pour modifier`}
                                    >
                                      <div className="flex items-center justify-between gap-1 font-semibold">
                                        <span className="px-1 py-0.5 rounded-xs bg-[#2F66E8] text-white text-[9px] font-bold uppercase tracking-wide">
                                          {sess.trajetBadge ?? 'TRAJET'}
                                        </span>
                                        <span className="font-mono text-[10px]">
                                          {formatShortDayRange(sess.dateDebut, sess.dateFin)}
                                        </span>
                                      </div>
                                      <div className="truncate mt-0.5 text-[10px] font-medium">
                                        {depart} → {arrivee}
                                      </div>
                                      <div className="flex items-center justify-between gap-1 font-mono text-[10px] mt-0.5 text-[#1F4999]">
                                        <span>{sess.heureDepart ?? '05h00'}</span>
                                        {travelHours !== undefined && travelHours > 0 && (
                                          <span className="inline-flex items-center gap-0.5">
                                            <Clock className="w-2.5 h-2.5" />
                                            {formatTrajetDurationFR(travelHours)}
                                          </span>
                                        )}
                                      </div>
                                    </button>
                                  );
                                }

                                return (
                                  <button
                                    key={sess.id}
                                    type="button"
                                    onClick={() => openEditModal(sess)}
                                    className={`w-full text-left p-1.5 rounded border text-[11px] leading-tight transition-shadow hover:shadow-xs ${meta.badgeClass}`}
                                    title={`${sess.moduleCode} — ${sess.lieu} (${formatDateFR(sess.dateDebut)})${
                                      travelHours && travelHours > 0
                                        ? ` · Trajet ${formatTrajetDurationFR(travelHours)}`
                                        : ''
                                    }${sess.distanceKm ? ` (${sess.distanceKm} km)` : ''} · Cliquer pour modifier`}
                                  >
                                    <div className="flex items-center justify-between gap-1 font-semibold">
                                      <span className="font-mono">{sess.moduleCode}</span>
                                      <span className="font-mono text-[10px]">
                                        {formatShortDayRange(sess.dateDebut, sess.dateFin)}
                                      </span>
                                    </div>
                                    <div className="truncate mt-0.5 text-[10px] opacity-90">
                                      {sess.lieu}
                                    </div>
                                    <div className="flex items-center justify-between gap-1 font-mono text-[10px] mt-0.5 opacity-85">
                                      <span>{sess.participantsPrevus} p.</span>
                                      {travelHours !== undefined && travelHours > 0 && (
                                        <span className="inline-flex items-center gap-0.5">
                                          <Clock className="w-2.5 h-2.5" />
                                          {formatTrajetDurationFR(travelHours)}
                                        </span>
                                      )}
                                    </div>
                                  </button>
                                );
                              })}

                              <button
                                type="button"
                                onClick={() =>
                                  openCreateModal({
                                    region: route.region,
                                    trajet: route.trajet,
                                    moisNum: m.moisNum,
                                  })
                                }
                                className={`w-full py-1 rounded border border-dashed border-slate-200 text-slate-400 hover:text-[#003B82] hover:border-[#003B82]/40 hover:bg-[#EBF2FC]/60 transition-colors flex items-center justify-center ${
                                  cellSessions.length === 0
                                    ? 'opacity-40 group-hover:opacity-100 h-[52px]'
                                    : 'opacity-0 group-hover:opacity-100 text-[10px]'
                                }`}
                                aria-label={`Planifier sur ${route.trajet} en ${m.mois}`}
                                title={`Planifier en ${m.mois} sur ${route.trajet}`}
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          </td>
                        );
                      })}

                      <td className="p-3 text-right align-middle bg-[#F4F7FC]/60">
                        <div className="font-mono font-semibold tabular-nums text-[#0B1F3A]">
                          {activeRouteSessions.length} sess.
                        </div>
                        <div className="font-mono text-[11px] tabular-nums text-[#003B82] mt-0.5">
                          {formatNumberFR(routeParticipants)} pers.
                        </div>
                        {routeTravelHours > 0 && (
                          <div className="font-mono text-[10px] tabular-nums text-slate-500 mt-0.5">
                            {formatTrajetDurationFR(routeTravelHours)} traj.
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-200 bg-[#F4F7FC] font-semibold text-[#0B1F3A]">
                  <td className="py-2.5 px-3.5 sticky left-0 z-10 bg-[#F4F7FC] border-r border-slate-200">
                    Total mensuel prévu
                  </td>
                  {MONTHLY_DATA.map((m) => {
                    const mSess = filteredSessions.filter(
                      (s) => s.moisNum === m.moisNum && s.statut !== 'reportee',
                    );
                    const mPers = mSess
                      .filter((s) => getSessionEntryKind(s) === 'formation')
                      .reduce((acc, s) => acc + s.participantsPrevus, 0);
                    const mHours = mSess.reduce(
                      (acc, s) => acc + (resolveSessionTrajetHours(s) ?? 0),
                      0,
                    );
                    return (
                      <td
                        key={m.moisNum}
                        className="py-2 px-1.5 text-center font-mono tabular-nums border-r border-slate-100"
                      >
                        {mSess.length > 0 ? (
                          <div>
                            <div className="text-slate-900">{mPers}</div>
                            <div className="text-[10px] font-normal text-slate-500">
                              {mSess.length} s.
                              {mHours > 0 ? ` · ${formatTrajetDurationFR(mHours)}` : ''}
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                    );
                  })}
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900">
                    <div>{formatNumberFR(kpis.totalPlannedParticipants)} pers.</div>
                    {kpis.totalTravelHours > 0 && (
                      <div className="text-[10px] font-normal text-[#003B82]">
                        {formatTrajetDurationFR(kpis.totalTravelHours)} traj.
                      </div>
                    )}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      )}

      {/* SUBVIEW 2: Route-by-route Itinerary & Logistics Grouping */}
      {subView === 'routes' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {matrixRoutes.map((route) => {
            const routeSessions = filteredSessions.filter(
              (s) => s.region === route.region && s.trajet === route.trajet,
            );
            const activeCount = routeSessions.filter((s) => s.statut !== 'reportee').length;
            const totalPers = routeSessions
              .filter((s) => s.statut !== 'reportee' && getSessionEntryKind(s) === 'formation')
              .reduce((acc, s) => acc + s.participantsPrevus, 0);
            const totalAxisTravelHours = routeSessions
              .filter((s) => s.statut !== 'reportee')
              .reduce((acc, s) => acc + (resolveSessionTrajetHours(s) ?? 0), 0);

            // Find months with 2+ sessions on this route (optimized tours)
            const monthCounts = new Map<number, number>();
            routeSessions
              .filter((s) => s.statut !== 'reportee')
              .forEach((s) => monthCounts.set(s.moisNum, (monthCounts.get(s.moisNum) ?? 0) + 1));
            const groupedMonths = Array.from(monthCounts.entries())
              .filter(([, count]) => count >= 2)
              .map(([mNum, count]) => ({
                mois: MONTHLY_DATA.find((m) => m.moisNum === mNum)?.mois ?? '',
                count,
              }));

            return (
              <section
                key={`${route.region}:::${route.trajet}`}
                className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-medium text-[#003B82]">{route.region}</div>
                      <h3 className="text-sm font-bold text-[#0B1F3A] mt-0.5">{route.trajet}</h3>
                      <div className="text-[11px] text-slate-500 mt-1">
                        {route.distanceKm ? `Distance axe : ${formatNumberFR(route.distanceKm)} km · ` : ''}
                        {route.dureeTrajetHeures
                          ? `Durée trajet axe : ${formatTrajetDurationFR(route.dureeTrajetHeures)} · `
                          : ''}
                        Étapes : {route.etapes.length > 0 ? route.etapes.join(' → ') : 'À définir'}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono text-sm font-bold tabular-nums text-[#0B1F3A]">
                        {activeCount} sess.
                      </div>
                      <div className="font-mono text-xs tabular-nums text-[#003B82]">
                        {formatNumberFR(totalPers)} pers.
                      </div>
                      {totalAxisTravelHours > 0 && (
                        <div className="font-mono text-[11px] tabular-nums text-slate-500">
                          {formatTrajetDurationFR(totalAxisTravelHours)} traj.
                        </div>
                      )}
                    </div>
                  </div>

                  {groupedMonths.length > 0 && (
                    <div className="mt-3 px-3 py-2 bg-[#EBF2FC] border border-[#BDD3F2] rounded-md text-[11px] text-[#003B82]">
                      Tournée optimisée :{' '}
                      {groupedMonths.map((gm) => `${gm.count} sessions regroupées en ${gm.mois}`).join(' · ')}
                    </div>
                  )}

                  <div className="mt-4 divide-y divide-slate-100 border-t border-slate-100">
                    {routeSessions.length === 0 ? (
                      <div className="py-6 text-center text-xs text-slate-400">
                        Aucune session planifiée sur cet axe pour les filtres actuels.
                      </div>
                    ) : (
                      routeSessions.map((sess) => {
                        const mod = moduleMap.get(sess.moduleCode);
                        const meta = PLAN_STATUS_META[sess.statut];
                        const travelHours = resolveSessionTrajetHours(sess);
                        const isTrajet = getSessionEntryKind(sess) === 'trajet';
                        return (
                          <div
                            key={sess.id}
                            className="py-2.5 flex items-start justify-between gap-3 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono font-semibold text-slate-900">
                                  {formatDateFR(sess.dateDebut)}
                                  {sess.dateFin !== sess.dateDebut
                                    ? ` → ${formatDateFR(sess.dateFin)}`
                                    : ''}
                                </span>
                                <span className="text-slate-300">·</span>
                                {isTrajet ? (
                                  <>
                                    <span className="px-1.5 py-0.5 rounded bg-[#2F66E8] text-white text-[10px] font-bold uppercase tracking-wider">
                                      {sess.trajetBadge ?? 'TRAJET'}
                                    </span>
                                    <span className="font-semibold text-[#0F295C]">
                                      {sess.lieuDepart || 'Départ'} → {sess.lieuArrivee || sess.lieu}
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <span className="px-1.5 py-0.5 rounded bg-[#16794B] text-white text-[10px] font-bold uppercase tracking-wider">
                                      FORMATION
                                    </span>
                                    <span className="font-semibold text-slate-900">
                                      {sess.moduleCode}
                                    </span>
                                    <span className="text-slate-600 truncate">{mod?.module}</span>
                                  </>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                {isTrajet ? (
                                  <>
                                    Horaires :{' '}
                                    <strong className="text-slate-700 font-mono">
                                      {sess.heureDepart ?? '05h00'} → {sess.heureArrivee ?? '18h00'}
                                    </strong>
                                    {travelHours !== undefined && travelHours > 0
                                      ? ` · Durée ${formatTrajetDurationFR(travelHours)}`
                                      : ''}
                                    {sess.distanceKm ? ` (${sess.distanceKm} km)` : ''} · {sess.formateur}
                                  </>
                                ) : (
                                  <>
                                    Étape : <strong className="text-slate-700">{sess.lieu}</strong>
                                    {travelHours !== undefined && travelHours > 0
                                      ? ` · Trajet ${formatTrajetDurationFR(travelHours)}`
                                      : ''}
                                    {sess.distanceKm ? ` (${sess.distanceKm} km)` : ''} ·{' '}
                                    {sess.formateur} ({sess.type === 'interne' ? 'Interne' : 'AXU'}) ·{' '}
                                    <span className="font-mono font-medium text-slate-800">
                                      {sess.participantsPrevus} pers.
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <span
                                className={`px-2 py-0.5 text-[11px] font-medium rounded border ${meta.badgeClass}`}
                              >
                                {meta.label}
                              </span>
                              <button
                                type="button"
                                onClick={() => openEditModal(sess)}
                                className="p-1 text-slate-400 hover:text-slate-900"
                                title="Modifier"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeletePlanningRow(sess)}
                                className="p-1 text-slate-400 hover:text-rose-700"
                                title="Effacer du planning"
                                aria-label={`Effacer ${isTrajet ? sess.lieu : sess.moduleCode} du planning`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      openCreateModal({ region: route.region, trajet: route.trajet })
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#003B82] hover:text-[#002B61]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Ajouter une étape sur ce trajet
                  </button>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* SUBVIEW 3: Detailed Action Plan Table */}
      {subView === 'table' && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-200 bg-[#F4F7FC] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-[#003B82] shrink-0" />
              La suppression dans cette liste retire uniquement la ligne du planning : elle n’affecte ni l’Historique des ajouts ni le tableau de bord.
            </span>
            <button
              type="button"
              onClick={openCreateFromCurrentFilters}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#003B82] text-white rounded-md hover:bg-[#002B61] transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 text-[#FFD100]" />
              Ajouter dans le calendrier de formation
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-[#F4F7FC] text-slate-600">
                  <th className="py-2.5 px-3.5 text-left font-semibold whitespace-nowrap">Dates</th>
                  <th className="py-2.5 px-3.5 text-left font-semibold">Région & Trajet</th>
                  <th className="py-2.5 px-3.5 text-left font-semibold">Lieu / Étape</th>
                  <th className="py-2.5 px-3.5 text-left font-semibold">Type & Module / Trajet</th>
                  <th className="py-2.5 px-3.5 text-left font-semibold">Formateur</th>
                  <th className="py-2.5 px-3.5 text-right font-semibold">Prévus</th>
                  <th className="py-2.5 px-3.5 text-left font-semibold">Statut</th>
                  <th className="py-2.5 px-3.5 text-right font-semibold whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-2">
                      <span>Actions</span>
                      <button
                        type="button"
                        onClick={openCreateFromCurrentFilters}
                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-[#003B82] bg-white border border-[#BDD3F2] rounded hover:bg-[#EBF2FC] transition-colors"
                        title="Ajouter dans le calendrier"
                      >
                        <Plus className="w-3 h-3" />
                        Ajouter
                      </button>
                    </div>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSessions.map((sess) => {
                  const mod = moduleMap.get(sess.moduleCode);
                  const isTrajet = getSessionEntryKind(sess) === 'trajet';
                  const trajetSummary = `${sess.lieuDepart || 'Départ'} → ${
                    sess.lieuArrivee || sess.lieu
                  }`;
                  return (
                    <tr
                      key={sess.id}
                      className={
                        isTrajet
                          ? 'bg-[#EFF4FF]/40 hover:bg-[#EFF4FF]/80 transition-colors'
                          : 'hover:bg-slate-50/70 transition-colors'
                      }
                    >
                      <td className="py-3 px-3.5 font-mono tabular-nums text-slate-800 whitespace-nowrap">
                        <div>{formatDateFR(sess.dateDebut)}</div>
                        {sess.dateFin !== sess.dateDebut && (
                          <div className="text-[11px] text-slate-400">
                            → {formatDateFR(sess.dateFin)}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3.5">
                        <div className="text-[11px] font-medium text-[#003B82]">{sess.region}</div>
                        <div className="font-medium text-[#0B1F3A]">{sess.trajet}</div>
                      </td>
                      <td className="py-3 px-3.5 text-slate-700">
                        <div>{isTrajet ? trajetSummary : sess.lieu}</div>
                        {(sess.distanceKm || resolveSessionTrajetHours(sess) !== undefined) && (
                          <div className="text-[11px] text-slate-500 font-mono flex flex-wrap items-center gap-1.5 mt-0.5">
                            {sess.distanceKm ? <span>{sess.distanceKm} km</span> : null}
                            {sess.distanceKm && resolveSessionTrajetHours(sess) !== undefined ? (
                              <span className="text-slate-300">·</span>
                            ) : null}
                            {resolveSessionTrajetHours(sess) !== undefined ? (
                              <span className="inline-flex items-center gap-0.5 text-[#003B82] font-medium">
                                <Clock className="w-3 h-3" />
                                {formatTrajetDurationFR(resolveSessionTrajetHours(sess))}
                              </span>
                            ) : null}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3.5">
                        {isTrajet ? (
                          <div className="flex flex-wrap items-center gap-1.5 font-medium text-[#0F295C]">
                            <span className="px-1.5 py-0.5 rounded bg-[#2F66E8] text-white text-[10px] font-bold uppercase tracking-wider">
                              {sess.trajetBadge ?? 'TRAJET'}
                            </span>
                            <span className="font-mono text-[11px]">
                              {sess.heureDepart ?? '05h00'} → {sess.heureArrivee ?? '18h00'}
                            </span>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-1.5 font-medium text-slate-900">
                            <span className="px-1.5 py-0.5 rounded bg-[#16794B] text-white text-[10px] font-bold uppercase tracking-wider">
                              FORMATION
                            </span>
                            <span>
                              <span className="font-mono font-semibold mr-1">{sess.moduleCode}</span>
                              · {mod?.module}
                            </span>
                          </div>
                        )}
                        {sess.note && <div className="text-[11px] text-slate-500 mt-0.5">{sess.note}</div>}
                      </td>
                      <td className="py-3 px-3.5 text-slate-600">
                        <div>{sess.formateur}</div>
                        <div className="text-[11px] text-slate-400">
                          {isTrajet
                            ? 'Déplacement / Route'
                            : sess.type === 'interne'
                              ? 'Interne'
                              : 'Partenaire AXU'}
                        </div>
                      </td>
                      <td className="py-3 px-3.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {isTrajet ? (
                          <span className="text-slate-400 font-normal">—</span>
                        ) : (
                          formatNumberFR(sess.participantsPrevus)
                        )}
                      </td>
                      <td className="py-3 px-3.5">
                        <select
                          value={sess.statut}
                          onChange={(e) => onUpdateStatus(sess.id, e.target.value as PlanStatus)}
                          aria-label={`Statut pour ${
                            isTrajet ? trajetSummary : `${sess.moduleCode} à ${sess.lieu}`
                          }`}
                          className={`text-[11px] font-medium rounded border px-2 py-1 ${
                            PLAN_STATUS_META[sess.statut].badgeClass
                          }`}
                        >
                          {(Object.keys(PLAN_STATUS_META) as PlanStatus[]).map((key) => (
                            <option key={key} value={key}>
                              {PLAN_STATUS_META[key].label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {!isTrajet && !sess.convertedEntryId && sess.statut !== 'reportee' && (
                            <button
                              type="button"
                              onClick={() => onConvertToRealisation(sess)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded hover:bg-emerald-100 transition-colors"
                              title="Enregistrer les participants prévus dans les réalisations du tableau de bord"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              Valider réel
                            </button>
                          )}
                          {!isTrajet && sess.convertedEntryId && (
                            <span className="text-[11px] text-emerald-700 font-medium px-1.5">
                              Comptabilisée
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditModal(sess)}
                            className="p-1 text-slate-400 hover:text-slate-900"
                            title={isTrajet ? 'Modifier le trajet' : 'Modifier la session'}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeletePlanningRow(sess)}
                            className="p-1 text-slate-400 hover:text-rose-700"
                            title="Supprimer du planning uniquement (n’affecte pas l’historique ni le tableau de bord)"
                            aria-label={`Supprimer ${
                              isTrajet ? trajetSummary : `${sess.moduleCode} à ${sess.lieu}`
                            } du planning uniquement`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredSessions.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-xs text-slate-500">
                      <div className="space-y-3">
                        <p>Aucune session planifiée ne correspond aux filtres sélectionnés.</p>
                        <button
                          type="button"
                          onClick={openCreateFromCurrentFilters}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#003B82] text-white rounded-lg hover:bg-[#002B61] transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5 text-[#FFD100]" />
                          Ajouter dans le calendrier de formation
                        </button>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Footer Planning Management Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
        <span>
          Astuce : utilisez « Valider réel » dans l’onglet Liste pour basculer une session terminée vers les réalisations du tableau de bord.
        </span>
        <div className="flex items-center gap-3">
          {sessions.length > 0 && (
            <button
              type="button"
              onClick={handleClearPlanningRows}
              title="Vider le planning (code de sécurité requis)"
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-rose-700 transition-colors"
            >
              <Lock className="w-3 h-3" />
              Vider le planning
            </button>
          )}
          <button
            type="button"
            onClick={onResetPlanning}
            title="Restaurer le planning type (code de sécurité requis)"
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-900 transition-colors"
          >
            <Lock className="w-3 h-3" />
            <RotateCcw className="w-3 h-3" />
            Restaurer planning type
          </button>
        </div>
      </div>

      <PlanSessionModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        year={year}
        modules={modules}
        existingRegions={allRegions}
        existingTrajets={allRoutes}
        editingSession={editingSession}
        prefill={modalPrefill}
        onSaveSession={handleSaveSessionFromModal}
        onDeleteSession={handleDeletePlanningRow}
      />
    </div>
  );
};
