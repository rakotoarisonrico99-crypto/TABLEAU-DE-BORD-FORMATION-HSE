import React, { useEffect, useRef, useState } from 'react';
import { CalendarRange, Clock, GraduationCap, Moon, Plus, Route, Save, Trash2, X } from 'lucide-react';
import {
  DEFAULT_REGIONAL_ROUTES,
  MONTHLY_DATA,
  ModuleCode,
  ModuleRecord,
  PLAN_LIEU_OPTIONS,
  PLAN_SITE_LOGISTICS,
  PLAN_STATUS_META,
  PlanEntryKind,
  PlanStatus,
  PlannedSession,
  RealisationType,
  addDaysToIsoDate,
  computeDaytimeTravelSchedule,
  formatDateFR,
  formatTrajetDurationFR,
  getQuarterForMonth,
  getSessionEntryKind,
  isTwoDayModule,
  resolveSessionTrajetHours,
} from '../data/hse2026Data';
import { GOOGLE_MAPS_API_KEY } from '../utils/googleMaps';
import { GoogleMapsRoutePanel } from './GoogleMapsRouteHelper';

interface PlanSessionModalProps {
  isOpen: boolean;
  onClose: () => void;
  year: number;
  modules: ModuleRecord[];
  existingRegions: string[];
  existingTrajets: {
    region: string;
    trajet: string;
    etapes: string[];
    distanceKm?: number;
    dureeTrajetHeures?: number;
  }[];
  editingSession?: PlannedSession | null;
  prefill?: {
    entryKind?: PlanEntryKind;
    region?: string;
    trajet?: string;
    moisNum?: number;
    dateDebut?: string;
    moduleCode?: ModuleCode;
  };
  onSaveSession: (session: Omit<PlannedSession, 'id'>, editId?: string) => void;
  onDeleteSession?: (session: PlannedSession) => void;
}

function defaultDatesForMonth(year: number, moisNum: number): { start: string; end: string } {
  const mm = String(Math.min(12, Math.max(1, moisNum))).padStart(2, '0');
  return {
    start: `${year}-${mm}-12`,
    end: `${year}-${mm}-13`,
  };
}

const DEFAULT_FORMATEUR = 'Rico RAKOTOARISON';

const MORNING_SLOT_OPTIONS = [
  { value: '7h30 - 11h30', label: '07h30 - 11h30 (4 h)', hours: 4 },
  { value: '7h30 - 12h00', label: '07h30 - 12h00 (4 h 30)', hours: 4.5 },
  { value: '8h00 - 12h00', label: '08h00 - 12h00 (4 h)', hours: 4 },
  { value: '8h30 - 12h00', label: '08h30 - 12h00 (3 h 30)', hours: 3.5 },
  { value: '8h30 - 12h30', label: '08h30 - 12h30 (4 h)', hours: 4 },
  { value: '9h00 - 12h00', label: '09h00 - 12h00 (3 h)', hours: 3 },
  { value: 'Aucun', label: 'Aucun (matin libre)', hours: 0 },
] as const;

const AFTERNOON_SLOT_OPTIONS = [
  { value: '13h00 - 16h00', label: '13h00 - 16h00 (3 h)', hours: 3 },
  { value: '13h00 - 17h00', label: '13h00 - 17h00 (4 h)', hours: 4 },
  { value: '13h30 - 16h00', label: '13h30 - 16h00 (2 h 30)', hours: 2.5 },
  { value: '13h30 - 16h30', label: '13h30 - 16h30 (3 h)', hours: 3 },
  { value: '13h30 - 17h00', label: '13h30 - 17h00 (3 h 30)', hours: 3.5 },
  { value: '14h00 - 17h00', label: '14h00 - 17h00 (3 h)', hours: 3 },
  { value: 'Aucun', label: 'Aucun (après-midi libre)', hours: 0 },
] as const;

function normalizeSlotKey(raw: string): string {
  return raw.replace(/\s+/g, '').replace(/\b0(\d)/g, '$1').toLowerCase();
}

function getSlotHours(
  slotValue: string,
  options: readonly { value: string; hours: number }[],
): number {
  const key = normalizeSlotKey(slotValue);
  const matched = options.find((opt) => normalizeSlotKey(opt.value) === key);
  if (matched) return matched.hours;
  const rangeMatch = /^(\d{1,2})\s*[h:]\s*(\d{2})\s*[-–]\s*(\d{1,2})\s*[h:]\s*(\d{2})$/i.exec(
    slotValue.trim(),
  );
  if (!rangeMatch) return 0;
  const startMin = Number.parseInt(rangeMatch[1], 10) * 60 + Number.parseInt(rangeMatch[2], 10);
  const endMin = Number.parseInt(rangeMatch[3], 10) * 60 + Number.parseInt(rangeMatch[4], 10);
  if (endMin <= startMin) return 0;
  return Math.round(((endMin - startMin) / 60) * 10) / 10;
}

const BASE_DEPART_CITIES = [
  'Antananarivo',
  'Antsirabe',
  'Fianarantsoa',
  'Toamasina',
  'Moramanga',
  'Mahajanga',
  'Antsiranana',
  'Toliara',
  'Morondava',
  'Sambava',
  'Antalaha',
  'Antsohihy',
  'Mananjary',
  'Manakara',
  'Ambatondrazaka',
  'Miarinarivo',
];

const DEPART_CITY_OPTIONS: string[] = (() => {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const city of [...BASE_DEPART_CITIES, ...PLAN_LIEU_OPTIONS]) {
    const trimmed = city.trim();
    const key = trimmed.toLowerCase();
    if (trimmed && !seen.has(key)) {
      seen.add(key);
      result.push(trimmed);
    }
  }
  return result;
})();

const DEPART_TIME_OPTIONS: string[] = Array.from({ length: 30 }, (_, idx) => {
  const totalMin = 5 * 60 + idx * 30;
  const hh = String(Math.floor(totalMin / 60)).padStart(2, '0');
  const mm = String(totalMin % 60).padStart(2, '0');
  return `${hh}h${mm}`;
});

function normalizeDepartTimeKey(raw: string): string {
  const m = /^(\d{1,2})\s*[h:]\s*(\d{2})$/i.exec(raw.trim());
  if (!m) return raw.trim().toLowerCase();
  return `${m[1].padStart(2, '0')}h${m[2]}`;
}

export const PlanSessionModal: React.FC<PlanSessionModalProps> = ({
  isOpen,
  onClose,
  year,
  modules,
  existingRegions,
  existingTrajets,
  editingSession,
  prefill,
  onSaveSession,
  onDeleteSession,
}) => {
  const [entryKind, setEntryKind] = useState<PlanEntryKind>('formation');
  const [moduleCode, setModuleCode] = useState<ModuleCode>('EVAL');
  const [trajetBadge, setTrajetBadge] = useState<'TRAJET' | 'ROUTE'>('TRAJET');
  const [heureDepartMode, setHeureDepartMode] = useState<'select' | 'custom'>('select');
  const [heureDepart, setHeureDepart] = useState<string>('05h00');
  const [lieuDepartMode, setLieuDepartMode] = useState<'select' | 'custom'>('select');
  const [lieuDepart, setLieuDepart] = useState<string>('Antananarivo');
  const [heureArrivee, setHeureArrivee] = useState<string>('18h00');
  const [lieuArrivee, setLieuArrivee] = useState<string>('Fianarantsoa');
  const [regionMode, setRegionMode] = useState<'select' | 'custom'>('select');
  const [region, setRegion] = useState<string>(DEFAULT_REGIONAL_ROUTES[0].region);
  const [customRegion, setCustomRegion] = useState<string>('');
  const [trajetMode, setTrajetMode] = useState<'select' | 'custom'>('select');
  const [trajet, setTrajet] = useState<string>(DEFAULT_REGIONAL_ROUTES[0].trajet);
  const [customTrajet, setCustomTrajet] = useState<string>('');
  const [lieuMode, setLieuMode] = useState<'select' | 'custom'>('select');
  const [lieu, setLieu] = useState<string>(PLAN_LIEU_OPTIONS[0]);
  const [customLieu, setCustomLieu] = useState<string>('');
  const [distanceKm, setDistanceKm] = useState<string>('20');
  const [dureeTrajetHeures, setDureeTrajetHeures] = useState<string>('1');
  const [dateDebut, setDateDebut] = useState<string>(`${year}-11-12`);
  const [dateFin, setDateFin] = useState<string>(`${year}-11-13`);
  const [type, setType] = useState<RealisationType>('interne');
  const [participantsPrevus, setParticipantsPrevus] = useState<string>('20');
  const [formateur, setFormateur] = useState<string>(DEFAULT_FORMATEUR);
  const [statut, setStatut] = useState<PlanStatus>('planifiee');
  const [horaireMatinMode, setHoraireMatinMode] = useState<'select' | 'custom'>('select');
  const [horaireMatin, setHoraireMatin] = useState<string>('8h30 - 12h00');
  const [horaireApresMidiMode, setHoraireApresMidiMode] = useState<'select' | 'custom'>('select');
  const [horaireApresMidi, setHoraireApresMidi] = useState<string>('13h30 - 16h00');
  const [dureeFormationHeures, setDureeFormationHeures] = useState<string>('6');
  const [sousTitreJour1, setSousTitreJour1] = useState<string>('Théorique');
  const [sousTitreJour2, setSousTitreJour2] = useState<string>('Pratique');
  const [autoGoogleMaps, setAutoGoogleMaps] = useState<boolean>(true);
  const [autoTrajetDates, setAutoTrajetDates] = useState<boolean>(true);
  const [note, setNote] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<boolean>(false);
  const initialTrajetKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setConfirmDelete(false);

    if (editingSession) {
      const editKind = getSessionEntryKind(editingSession);
      setEntryKind(editKind);
      setModuleCode(editingSession.moduleCode);
      setTrajetBadge(editingSession.trajetBadge ?? 'TRAJET');
      const savedHeureDepart = editingSession.heureDepart ?? '05h00';
      const normHeureDepart = normalizeDepartTimeKey(savedHeureDepart);
      const matchedHeureDepart = DEPART_TIME_OPTIONS.find((opt) => opt === normHeureDepart);
      setHeureDepartMode(matchedHeureDepart ? 'select' : 'custom');
      const initialHeureStr = matchedHeureDepart ?? savedHeureDepart;
      setHeureDepart(initialHeureStr);

      const savedDepartLieu = (editingSession.lieuDepart ?? 'Antananarivo').trim() || 'Antananarivo';
      const matchedDepartLieu = DEPART_CITY_OPTIONS.find(
        (opt) => opt.toLowerCase() === savedDepartLieu.toLowerCase(),
      );
      setLieuDepartMode(matchedDepartLieu ? 'select' : 'custom');
      setLieuDepart(matchedDepartLieu ?? savedDepartLieu);
      setHeureArrivee(editingSession.heureArrivee ?? '18h00');
      setLieuArrivee(editingSession.lieuArrivee ?? editingSession.lieu);
      const knownRegion = existingRegions.includes(editingSession.region);
      setRegionMode(knownRegion ? 'select' : 'custom');
      setRegion(knownRegion ? editingSession.region : existingRegions[0] ?? '');
      setCustomRegion(knownRegion ? '' : editingSession.region);

      const knownTrajet = existingTrajets.some(
        (t) => t.region === editingSession.region && t.trajet === editingSession.trajet,
      );
      setTrajetMode(knownTrajet ? 'select' : 'custom');
      setTrajet(editingSession.trajet);
      setCustomTrajet(knownTrajet ? '' : editingSession.trajet);

      const matchedLieuOption = PLAN_LIEU_OPTIONS.find(
        (opt) => opt.toLowerCase() === editingSession.lieu.trim().toLowerCase(),
      );
      if (matchedLieuOption) {
        setLieuMode('select');
        setLieu(matchedLieuOption);
        setCustomLieu('');
      } else {
        setLieuMode('custom');
        setLieu(PLAN_LIEU_OPTIONS[0]);
        setCustomLieu(editingSession.lieu);
      }
      setDistanceKm(
        editingSession.distanceKm !== undefined ? String(editingSession.distanceKm) : '',
      );
      const resolvedHours = resolveSessionTrajetHours(editingSession);
      setDureeTrajetHeures(resolvedHours !== undefined ? String(resolvedHours) : '');
      setDateDebut(editingSession.dateDebut);
      setDateFin(editingSession.dateFin);
      setType(editingSession.type);
      setParticipantsPrevus(
        editingSession.participantsPrevus > 0 ? String(editingSession.participantsPrevus) : '20',
      );
      setFormateur(editingSession.formateur);
      setStatut(editingSession.statut);
      const savedMatin = editingSession.horaireMatin ?? '8h30 - 12h00';
      const matchedMatin = MORNING_SLOT_OPTIONS.find(
        (opt) => normalizeSlotKey(opt.value) === normalizeSlotKey(savedMatin),
      );
      setHoraireMatinMode(matchedMatin ? 'select' : 'custom');
      setHoraireMatin(matchedMatin ? matchedMatin.value : savedMatin);

      const savedApresMidi = editingSession.horaireApresMidi ?? '13h30 - 16h00';
      const matchedApresMidi = AFTERNOON_SLOT_OPTIONS.find(
        (opt) => normalizeSlotKey(opt.value) === normalizeSlotKey(savedApresMidi),
      );
      setHoraireApresMidiMode(matchedApresMidi ? 'select' : 'custom');
      setHoraireApresMidi(matchedApresMidi ? matchedApresMidi.value : savedApresMidi);

      setDureeFormationHeures(
        editingSession.dureeFormationHeures !== undefined
          ? String(editingSession.dureeFormationHeures)
          : '6',
      );
      setSousTitreJour1(editingSession.sousTitreJour1 ?? 'Théorique');
      setSousTitreJour2(editingSession.sousTitreJour2 ?? 'Pratique');
      setNote(editingSession.note ?? '');
      const editDurationStr = resolvedHours !== undefined ? String(resolvedHours) : '';
      initialTrajetKeyRef.current =
        editKind === 'trajet'
          ? `${editingSession.dateDebut}:::${initialHeureStr}:::${editDurationStr}`
          : null;
      setAutoTrajetDates(true);
      return;
    }

    const initialKind: PlanEntryKind = prefill?.entryKind ?? 'formation';
    const targetRegion = prefill?.region ?? existingRegions[0] ?? DEFAULT_REGIONAL_ROUTES[0].region;
    const regionTrajets = existingTrajets.filter((t) => t.region === targetRegion);
    const targetTrajet =
      prefill?.trajet ??
      regionTrajets[0]?.trajet ??
      DEFAULT_REGIONAL_ROUTES[0].trajet;
    const matchedPreset = existingTrajets.find(
      (t) => t.region === targetRegion && t.trajet === targetTrajet,
    );
    const matchingSitePreset =
      PLAN_SITE_LOGISTICS.find(
        (s) => s.region === targetRegion && s.trajet === targetTrajet,
      ) ??
      PLAN_SITE_LOGISTICS.find((s) => s.region === targetRegion) ??
      PLAN_SITE_LOGISTICS[0];
    const defaultStart =
      prefill?.dateDebut ?? defaultDatesForMonth(year, prefill?.moisNum ?? 11).start;
    const defaultTravelH =
      matchedPreset?.dureeTrajetHeures ?? matchingSitePreset.dureeTrajetHeures;
    const initialTravelSchedule = computeDaytimeTravelSchedule(
      defaultStart,
      '05h00',
      defaultTravelH,
    );

    const nextModule = prefill?.moduleCode ?? 'EVAL';
    initialTrajetKeyRef.current = null;
    setAutoTrajetDates(true);
    setEntryKind(initialKind);
    setModuleCode(nextModule);
    setTrajetBadge('TRAJET');
    setHeureDepartMode('select');
    setHeureDepart('05h00');
    setLieuDepartMode('select');
    setLieuDepart('Antananarivo');
    setHeureArrivee(initialTravelSchedule.heureArrivee);
    setLieuArrivee(matchingSitePreset.site);
    setRegionMode('select');
    setRegion(targetRegion);
    setCustomRegion('');
    setTrajetMode(matchedPreset ? 'select' : 'custom');
    setTrajet(targetTrajet);
    setCustomTrajet(matchedPreset ? '' : targetTrajet);
    setLieuMode('select');
    setLieu(matchingSitePreset.site);
    setCustomLieu('');
    setDistanceKm(
      matchedPreset?.distanceKm !== undefined
        ? String(matchedPreset.distanceKm)
        : String(matchingSitePreset.distanceKm),
    );
    setDureeTrajetHeures(String(defaultTravelH));
    setDateDebut(defaultStart);
    setDateFin(
      initialKind === 'trajet'
        ? initialTravelSchedule.endDate
        : isTwoDayModule(nextModule, modules)
          ? addDaysToIsoDate(defaultStart, 1)
          : defaultStart,
    );
    setType('interne');
    setParticipantsPrevus('20');
    setFormateur(DEFAULT_FORMATEUR);
    setStatut('planifiee');
    setHoraireMatinMode('select');
    setHoraireMatin('8h30 - 12h00');
    setHoraireApresMidiMode('select');
    setHoraireApresMidi('13h30 - 16h00');
    setDureeFormationHeures('6');
    setSousTitreJour1('Théorique');
    setSousTitreJour2('Pratique');
    setNote('');
  }, [isOpen, editingSession, prefill, year, existingRegions, existingTrajets]);

  // Automatiser dateFin et heureArrivee en mode Trajet selon la règle hors nuit (20h00–05h00)
  useEffect(() => {
    if (!isOpen || entryKind !== 'trajet' || !autoTrajetDates) return;
    const currentKey = `${dateDebut}:::${heureDepart || '05h00'}:::${dureeTrajetHeures}`;
    if (initialTrajetKeyRef.current !== null && currentKey === initialTrajetKeyRef.current) {
      return;
    }
    initialTrajetKeyRef.current = null;

    const parsedH = dureeTrajetHeures.trim()
      ? Number.parseFloat(dureeTrajetHeures.replace(',', '.'))
      : NaN;
    if (!dateDebut || !Number.isFinite(parsedH) || parsedH < 0) return;

    const schedule = computeDaytimeTravelSchedule(dateDebut, heureDepart || '05h00', parsedH);
    setDateFin(schedule.endDate);
    setHeureArrivee(schedule.heureArrivee);
  }, [isOpen, entryKind, autoTrajetDates, dateDebut, heureDepart, dureeTrajetHeures]);

  // Automatiser strictement dateFin en mode Planning de formation selon la durée du module
  useEffect(() => {
    if (!isOpen || entryKind !== 'formation' || !dateDebut) return;
    const twoDays = isTwoDayModule(moduleCode, modules);
    setDateFin(twoDays ? addDaysToIsoDate(dateDebut, 1) : dateDebut);
    if (twoDays) {
      setSousTitreJour1((prev) => prev || 'Théorique');
      setSousTitreJour2((prev) => prev || 'Pratique');
    }
  }, [isOpen, entryKind, moduleCode, dateDebut, modules]);

  if (!isOpen) return null;

  const activeRegion = regionMode === 'custom' ? customRegion.trim() : region;
  const trajetsForRegion = existingTrajets.filter((t) => t.region === activeRegion);
  const activeTrajet = trajetMode === 'custom' ? customTrajet.trim() : trajet;
  const activeLieu = lieuMode === 'custom' ? customLieu.trim() : lieu;

  const parsedMonth = (() => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateDebut);
    return m ? Number.parseInt(m[2], 10) : 1;
  })();
  const monthLabel = MONTHLY_DATA.find((m) => m.moisNum === parsedMonth)?.mois ?? 'Janvier';
  const quarterLabel = getQuarterForMonth(parsedMonth);

  const handleRegionSelectChange = (nextReg: string) => {
    if (nextReg === '__CUSTOM__') {
      setRegionMode('custom');
      setTrajetMode('custom');
      return;
    }
    setRegionMode('select');
    setRegion(nextReg);
    const firstTrajet = existingTrajets.find((t) => t.region === nextReg);
    if (firstTrajet) {
      setTrajetMode('select');
      setTrajet(firstTrajet.trajet);
      if (firstTrajet.distanceKm !== undefined) {
        setDistanceKm(String(firstTrajet.distanceKm));
      }
      if (firstTrajet.dureeTrajetHeures !== undefined) {
        setDureeTrajetHeures(String(firstTrajet.dureeTrajetHeures));
      }
    } else {
      setTrajetMode('custom');
    }
  };

  const handleTrajetSelectChange = (nextTrajet: string) => {
    if (nextTrajet === '__CUSTOM__') {
      setTrajetMode('custom');
      return;
    }
    setTrajetMode('select');
    setTrajet(nextTrajet);
    const matched = existingTrajets.find(
      (t) => t.region === activeRegion && t.trajet === nextTrajet,
    );
    if (matched) {
      if (matched.distanceKm !== undefined) {
        setDistanceKm(String(matched.distanceKm));
      }
      if (matched.dureeTrajetHeures !== undefined) {
        setDureeTrajetHeures(String(matched.dureeTrajetHeures));
      }
    }
  };

  const handleLieuSelectChange = (nextLieu: string) => {
    if (nextLieu === '__CUSTOM__') {
      setLieuMode('custom');
      return;
    }
    setLieuMode('select');
    setLieu(nextLieu);
    setLieuArrivee(nextLieu);
    const sitePreset = PLAN_SITE_LOGISTICS.find((s) => s.site === nextLieu);
    if (sitePreset) {
      if (existingRegions.includes(sitePreset.region)) {
        setRegionMode('select');
        setRegion(sitePreset.region);
      } else {
        setRegionMode('custom');
        setCustomRegion(sitePreset.region);
      }
      const hasPresetTrajet = existingTrajets.some(
        (t) => t.region === sitePreset.region && t.trajet === sitePreset.trajet,
      );
      if (hasPresetTrajet) {
        setTrajetMode('select');
        setTrajet(sitePreset.trajet);
      } else {
        setTrajetMode('custom');
        setCustomTrajet(sitePreset.trajet);
      }
      setDistanceKm(String(sitePreset.distanceKm));
      setDureeTrajetHeures(String(sitePreset.dureeTrajetHeures));
      const siteSched = computeDaytimeTravelSchedule(
        dateDebut,
        heureDepart || '05h00',
        sitePreset.dureeTrajetHeures,
      );
      setHeureArrivee(siteSched.heureArrivee);
      if (entryKind === 'trajet' && autoTrajetDates) {
        setDateFin(siteSched.endDate);
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const matchedSiteForRegion = PLAN_SITE_LOGISTICS.find(
      (s) => s.site.toLowerCase() === activeLieu.toLowerCase(),
    );
    const resolvedRegion =
      entryKind === 'formation'
        ? matchedSiteForRegion?.region ||
          activeRegion ||
          existingRegions[0] ||
          DEFAULT_REGIONAL_ROUTES[0].region
        : activeRegion;
    if (entryKind === 'trajet' && !resolvedRegion) {
      setError('Veuillez indiquer la région.');
      return;
    }
    const resolvedTrajet =
      activeTrajet ||
      matchedSiteForRegion?.trajet ||
      trajetsForRegion[0]?.trajet ||
      resolvedRegion;
    if (entryKind === 'trajet' && !activeTrajet) {
      setError('Veuillez indiquer le trajet ou l’axe routier.');
      return;
    }
    if (entryKind === 'trajet') {
      if (!lieuDepart.trim()) {
        setError('Veuillez indiquer le lieu de départ du trajet.');
        return;
      }
      const destLieu = lieuArrivee.trim() || activeLieu;
      if (!destLieu) {
        setError('Veuillez sélectionner ou saisir le lieu d’arrivée du trajet.');
        return;
      }
    } else if (!activeLieu) {
      setError('Veuillez sélectionner ou saisir le lieu de formation.');
      return;
    }
    const resolvedDateFin =
      entryKind === 'formation' && dateDebut
        ? isTwoDayModule(moduleCode, modules)
          ? addDaysToIsoDate(dateDebut, 1)
          : dateDebut
        : dateFin;
    if (!dateDebut || !resolvedDateFin) {
      setError('Veuillez renseigner les dates de début et de fin.');
      return;
    }
    if (resolvedDateFin < dateDebut) {
      setError('La date de fin doit être postérieure ou égale à la date de début.');
      return;
    }

    const parsedPart =
      entryKind === 'trajet' ? 0 : Number.parseInt(participantsPrevus, 10);
    if (entryKind === 'formation' && (!Number.isFinite(parsedPart) || parsedPart <= 0)) {
      setError('Le nombre de participants prévus doit être supérieur à 0.');
      return;
    }

    const parsedDist = distanceKm.trim() ? Number.parseInt(distanceKm, 10) : undefined;
    const parsedDureeTrajet = dureeTrajetHeures.trim()
      ? Number.parseFloat(dureeTrajetHeures.replace(',', '.'))
      : undefined;
    if (
      entryKind === 'trajet' &&
      (parsedDureeTrajet === undefined || !Number.isFinite(parsedDureeTrajet) || parsedDureeTrajet <= 0)
    ) {
      setError('Veuillez indiquer la durée prévue du trajet en heures.');
      return;
    }
    const parsedDureeForm = dureeFormationHeures.trim()
      ? Number.parseFloat(dureeFormationHeures.replace(',', '.'))
      : undefined;
    const isMultiDay = resolvedDateFin > dateDebut;
    const resolvedDest =
      entryKind === 'trajet' ? (lieuArrivee.trim() || activeLieu) : activeLieu;

    onSaveSession(
      {
        entryKind,
        moduleCode,
        region: resolvedRegion,
        trajet: resolvedTrajet,
        lieu: resolvedDest,
        dateDebut,
        dateFin: resolvedDateFin,
        moisNum: parsedMonth,
        type,
        participantsPrevus: parsedPart,
        formateur: formateur.trim() || DEFAULT_FORMATEUR,
        statut,
        distanceKm:
          entryKind === 'trajet'
            ? parsedDist && Number.isFinite(parsedDist)
              ? parsedDist
              : undefined
            : editingSession?.distanceKm,
        dureeTrajetHeures:
          entryKind === 'trajet'
            ? parsedDureeTrajet !== undefined && Number.isFinite(parsedDureeTrajet) && parsedDureeTrajet >= 0
              ? Math.round(parsedDureeTrajet * 10) / 10
              : undefined
            : editingSession?.dureeTrajetHeures ?? 0,
        trajetBadge: entryKind === 'trajet' ? trajetBadge : undefined,
        heureDepart: entryKind === 'trajet' ? (heureDepart.trim() || '05h00') : undefined,
        lieuDepart: entryKind === 'trajet' ? lieuDepart.trim() : undefined,
        heureArrivee: entryKind === 'trajet' ? (heureArrivee.trim() || '18h00') : undefined,
        lieuArrivee: entryKind === 'trajet' ? resolvedDest : undefined,
        horaireMatin: entryKind === 'formation' ? (horaireMatin.trim() || '8h30 - 12h00') : undefined,
        horaireApresMidi:
          entryKind === 'formation' ? (horaireApresMidi.trim() || '13h30 - 16h00') : undefined,
        dureeFormationHeures:
          entryKind === 'formation'
            ? parsedDureeForm !== undefined && Number.isFinite(parsedDureeForm) && parsedDureeForm > 0
              ? Math.round(parsedDureeForm * 10) / 10
              : 6
            : undefined,
        sousTitreJour1:
          entryKind === 'formation' && isMultiDay ? sousTitreJour1.trim() || 'Théorique' : undefined,
        sousTitreJour2:
          entryKind === 'formation' && isMultiDay ? sousTitreJour2.trim() || 'Pratique' : undefined,
        etapesTrajet:
          entryKind === 'formation' ? editingSession?.etapesTrajet ?? [] : undefined,
        note: note.trim() || undefined,
        convertedEntryId: editingSession?.convertedEntryId,
      },
      editingSession?.id,
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="plan-session-title"
    >
      <div className="bg-white border border-slate-200 border-t-[3px] border-t-[#FFD100] rounded-xl w-full max-w-2xl max-h-[92vh] overflow-y-auto shadow-xl">
        <div className="px-6 pt-5 pb-4 border-b border-slate-200 bg-[#F4F7FC]/60 flex items-start justify-between gap-4">
          <div className="flex items-start gap-2.5">
            <div className="p-2 rounded-lg bg-[#EBF2FC] text-[#003B82] mt-0.5">
              <CalendarRange className="w-4 h-4" />
            </div>
            <div>
              <h2 id="plan-session-title" className="text-base font-bold text-[#0B1F3A]">
                {editingSession
                  ? entryKind === 'trajet'
                    ? 'Modifier le trajet planifié'
                    : 'Modifier la session planifiée'
                  : entryKind === 'trajet'
                    ? `Planifier un trajet régional (${year})`
                    : `Planifier une formation régionale (${year})`}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {entryKind === 'trajet'
                  ? 'Enregistrez une journée de déplacement ou d’étape routière dans le calendrier'
                  : 'Positionnez la session de formation sur le calendrier annuel'}
              </p>
            </div>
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">
              {error}
            </div>
          )}

          {/* Option : Formation vs Trajet */}
          <div>
            <span className="block text-xs font-medium text-slate-700 mb-1.5">
              Type de planification (distinction Formation / Trajet)
            </span>
            <div className="grid grid-cols-2 gap-2.5 p-1.5 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setEntryKind('formation');
                  if (dateDebut) {
                    const twoDays = isTwoDayModule(moduleCode, modules);
                    setDateFin(twoDays ? addDaysToIsoDate(dateDebut, 1) : dateDebut);
                    if (twoDays) {
                      setSousTitreJour1((prev) => prev || 'Théorique');
                      setSousTitreJour2((prev) => prev || 'Pratique');
                    }
                  }
                }}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-semibold transition-all ${
                  entryKind === 'formation'
                    ? 'bg-[#16794B] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                <GraduationCap className="w-4 h-4" />
                Planning de formation
              </button>
              <button
                type="button"
                onClick={() => {
                  setEntryKind('trajet');
                  if (!editingSession && autoTrajetDates) {
                    const parsedH = dureeTrajetHeures.trim()
                      ? Number.parseFloat(dureeTrajetHeures.replace(',', '.'))
                      : 0;
                    if (Number.isFinite(parsedH) && parsedH >= 0) {
                      const sched = computeDaytimeTravelSchedule(
                        dateDebut,
                        heureDepart || '05h00',
                        parsedH,
                      );
                      setDateFin(sched.endDate);
                      setHeureArrivee(sched.heureArrivee);
                    } else {
                      setDateFin(dateDebut);
                    }
                  }
                  if (!lieuArrivee.trim()) {
                    setLieuArrivee(activeLieu);
                  }
                }}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-semibold transition-all ${
                  entryKind === 'trajet'
                    ? 'bg-[#2F66E8] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                <Route className="w-4 h-4" />
                Planning de trajet
              </button>
            </div>
          </div>

          {/* Module ou Type d'étape + Statut */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {entryKind === 'formation' ? (
              <div className="sm:col-span-2">
                <label htmlFor="plan-module" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Module de formation
                </label>
                <select
                  id="plan-module"
                  value={moduleCode}
                  onChange={(e) => {
                    const nextCode = e.target.value as ModuleCode;
                    const twoDays = isTwoDayModule(nextCode, modules);
                    setModuleCode(nextCode);
                    setDateFin(twoDays ? addDaysToIsoDate(dateDebut, 1) : dateDebut);
                    if (twoDays) {
                      setSousTitreJour1('Théorique');
                      setSousTitreJour2('Pratique');
                    }
                  }}
                  className="w-full text-xs font-medium bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus-visible:outline-2 focus-visible:outline-[#003B82]"
                >
                {modules.map((m) => (
                  <option key={m.code} value={m.code}>
                    {m.code} — {m.module} (reliquat : {Math.max(0, m.objectif - m.totalRealise)} pers.)
                  </option>
                ))}
              </select>
              </div>
            ) : (
              <div className="sm:col-span-2">
                <span className="block text-xs font-medium text-slate-700 mb-1.5">
                  Catégorie du déplacement
                </span>
                <div className="p-1 bg-slate-100 rounded-lg">
                  <div
                    className="w-full py-1.5 text-xs font-semibold rounded-md bg-[#2F66E8] text-white shadow-xs text-center"
                  >
                    TRAJET (Aller / Départ)
                  </div>
                </div>
              </div>
            )}

            <div>
              <label htmlFor="plan-status" className="block text-xs font-medium text-slate-700 mb-1.5">
                Statut de planification
              </label>
              <select
                id="plan-status"
                value={statut}
                onChange={(e) => setStatut(e.target.value as PlanStatus)}
                className="w-full text-xs font-medium bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus-visible:outline-2 focus-visible:outline-[#003B82]"
              >
                {(Object.keys(PLAN_STATUS_META) as PlanStatus[]).map((key) => (
                  <option key={key} value={key}>
                    {PLAN_STATUS_META[key].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Lieu de formation (Formation) ou Région + Trajet (Trajet) */}
          {entryKind === 'trajet' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="plan-region" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Région
                </label>
                <select
                  id="plan-region"
                  value={regionMode === 'custom' ? '__CUSTOM__' : region}
                  onChange={(e) => handleRegionSelectChange(e.target.value)}
                  className="w-full text-xs bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus-visible:outline-2 focus-visible:outline-[#003B82]"
                >
                  {existingRegions.map((reg) => (
                    <option key={reg} value={reg}>
                      {reg}
                    </option>
                  ))}
                  <option value="__CUSTOM__">+ Autre région personnalisée...</option>
                </select>
                {regionMode === 'custom' && (
                  <input
                    type="text"
                    value={customRegion}
                    onChange={(e) => setCustomRegion(e.target.value)}
                    placeholder="Ex. Ouest · Menabe"
                    className="mt-2 w-full text-xs bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-[#003B82]"
                  />
                )}
              </div>

              <div>
                <label htmlFor="plan-trajet" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Trajet / Axe routier
                </label>
                <select
                  id="plan-trajet"
                  value={trajetMode === 'custom' ? '__CUSTOM__' : trajet}
                  onChange={(e) => handleTrajetSelectChange(e.target.value)}
                  disabled={regionMode === 'custom'}
                  className="w-full text-xs bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 disabled:bg-slate-50 focus-visible:outline-2 focus-visible:outline-[#003B82]"
                >
                  {trajetsForRegion.map((t) => (
                    <option key={t.trajet} value={t.trajet}>
                      {t.trajet}
                    </option>
                  ))}
                  <option value="__CUSTOM__">+ Nouveau trajet / axe...</option>
                </select>
                {trajetMode === 'custom' && (
                  <input
                    type="text"
                    value={customTrajet}
                    onChange={(e) => setCustomTrajet(e.target.value)}
                    placeholder="Ex. Trajet RN35 (Antsirabe → Morondava)"
                    className="mt-2 w-full text-xs bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-[#003B82]"
                  />
                )}
              </div>
            </div>
          ) : (
            <div>
              <label htmlFor="plan-lieu" className="block text-xs font-medium text-slate-700 mb-1.5">
                Lieu de formation
              </label>
              <select
                id="plan-lieu"
                value={lieuMode === 'custom' ? '__CUSTOM__' : lieu}
                onChange={(e) => handleLieuSelectChange(e.target.value)}
                className="w-full text-xs bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus-visible:outline-2 focus-visible:outline-[#003B82]"
              >
                {PLAN_LIEU_OPTIONS.map((site) => (
                  <option key={site} value={site}>
                    {site}
                  </option>
                ))}
                <option value="__CUSTOM__">+ Autre lieu personnalisé...</option>
              </select>
              {lieuMode === 'custom' && (
                <input
                  type="text"
                  value={customLieu}
                  onChange={(e) => setCustomLieu(e.target.value)}
                  placeholder="Saisir un lieu de formation..."
                  className="mt-2 w-full text-xs bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-[#003B82]"
                />
              )}
            </div>
          )}

          {/* Bloc Trajet / Google Maps uniquement en mode Planning de trajet */}
          {entryKind === 'trajet' && (
            <div className="p-4 rounded-xl border border-blue-200 bg-[#EFF4FF]/60 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label htmlFor="plan-lieu-depart" className="block text-xs font-medium text-[#0F295C] mb-1">
                    Ville / Lieu de départ
                  </label>
                  <select
                    id="plan-lieu-depart"
                    value={lieuDepartMode === 'custom' ? '__CUSTOM__' : lieuDepart}
                    onChange={(e) => {
                      const next = e.target.value;
                      if (next === '__CUSTOM__') {
                        setLieuDepartMode('custom');
                        return;
                      }
                      setLieuDepartMode('select');
                      setLieuDepart(next);
                    }}
                    className="w-full text-xs bg-white border border-blue-200 rounded-lg px-3 py-2 text-slate-900 focus-visible:outline-2 focus-visible:outline-[#2F66E8]"
                  >
                    {DEPART_CITY_OPTIONS.map((city) => (
                      <option key={city} value={city}>
                        {city}
                      </option>
                    ))}
                    <option value="__CUSTOM__">+ Autre ville / lieu personnalisé...</option>
                  </select>
                  {lieuDepartMode === 'custom' && (
                    <input
                      type="text"
                      value={lieuDepart}
                      onChange={(e) => setLieuDepart(e.target.value)}
                      placeholder="Ex. Antananarivo, Moramanga..."
                      className="mt-2 w-full text-xs bg-white border border-blue-200 rounded-lg px-3 py-2 text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-[#2F66E8]"
                    />
                  )}
                </div>
                <div>
                  <label htmlFor="plan-heure-depart" className="block text-xs font-medium text-[#0F295C] mb-1">
                    Heure de départ
                  </label>
                  <select
                    id="plan-heure-depart"
                    value={heureDepartMode === 'custom' ? '__CUSTOM__' : heureDepart}
                    onChange={(e) => {
                      const next = e.target.value;
                      if (next === '__CUSTOM__') {
                        setHeureDepartMode('custom');
                        return;
                      }
                      setHeureDepartMode('select');
                      setHeureDepart(next);
                    }}
                    className="w-full text-xs font-mono bg-white border border-blue-200 rounded-lg px-3 py-2 text-slate-900 focus-visible:outline-2 focus-visible:outline-[#2F66E8]"
                  >
                    {DEPART_TIME_OPTIONS.map((timeOpt) => (
                      <option key={timeOpt} value={timeOpt}>
                        {timeOpt}
                      </option>
                    ))}
                    <option value="__CUSTOM__">+ Autre heure...</option>
                  </select>
                  {heureDepartMode === 'custom' && (
                    <input
                      type="text"
                      value={heureDepart}
                      onChange={(e) => setHeureDepart(e.target.value)}
                      placeholder="Ex. 05h15"
                      className="mt-2 w-full text-xs font-mono bg-white border border-blue-200 rounded-lg px-3 py-2 text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-[#2F66E8]"
                    />
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label htmlFor="plan-lieu" className="block text-xs font-medium text-[#0F295C] mb-1">
                    Ville / Site d’arrivée
                  </label>
                  <select
                    id="plan-lieu"
                    value={lieuMode === 'custom' ? '__CUSTOM__' : lieu}
                    onChange={(e) => handleLieuSelectChange(e.target.value)}
                    className="w-full text-xs bg-white border border-blue-200 rounded-lg px-3 py-2 text-slate-900 focus-visible:outline-2 focus-visible:outline-[#2F66E8]"
                  >
                    {PLAN_LIEU_OPTIONS.map((site) => (
                      <option key={site} value={site}>
                        {site}
                      </option>
                    ))}
                    <option value="__CUSTOM__">+ Autre ville / étape personnalisée...</option>
                  </select>
                  {lieuMode === 'custom' && (
                    <input
                      type="text"
                      value={customLieu}
                      onChange={(e) => {
                        setCustomLieu(e.target.value);
                        setLieuArrivee(e.target.value);
                      }}
                      placeholder="Ex. Fianarantsoa, Moramanga..."
                      className="mt-2 w-full text-xs bg-white border border-blue-200 rounded-lg px-3 py-2 text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-[#2F66E8]"
                    />
                  )}
                </div>
                <div>
                  <label htmlFor="plan-heure-arrivee" className="block text-xs font-medium text-[#0F295C] mb-1">
                    Heure d’arrivée
                  </label>
                  <div
                    id="plan-heure-arrivee"
                    className="w-full text-xs font-mono bg-slate-50 border border-blue-200/80 rounded-lg px-3 py-2 text-slate-800 flex items-center justify-between"
                  >
                    <span>{heureArrivee || '18h00'}</span>
                    <span className="text-[9.5px] font-sans font-medium text-[#1F4999]">Auto</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="plan-distance" className="block text-xs font-medium text-[#0F295C] mb-1">
                    Distance trajet (km)
                  </label>
                  <div
                    id="plan-distance"
                    className="w-full text-xs font-mono tabular-nums bg-slate-50 border border-blue-200/80 rounded-lg px-3 py-2 text-slate-800 flex items-center justify-between"
                  >
                    <span>{distanceKm || '0'}</span>
                    <span className="text-[9.5px] font-sans font-medium text-[#1F4999]">Maps</span>
                  </div>
                </div>
                <div>
                  <label htmlFor="plan-duree-trajet" className="block text-xs font-medium text-[#0F295C] mb-1">
                    Durée du trajet (h)
                  </label>
                  <div
                    id="plan-duree-trajet"
                    className="w-full text-xs font-mono tabular-nums bg-slate-50 border border-blue-200/80 rounded-lg px-3 py-2 text-slate-800 flex items-center justify-between"
                  >
                    <span>{dureeTrajetHeures || '1'}</span>
                    <span className="text-[9.5px] font-sans font-medium text-[#1F4999]">Maps</span>
                  </div>
                </div>
                <div>
                  <label htmlFor="plan-formateur" className="block text-xs font-medium text-[#0F295C] mb-1">
                    Équipe en déplacement
                  </label>
                  <input
                    id="plan-formateur"
                    type="text"
                    value={formateur}
                    onChange={(e) => setFormateur(e.target.value)}
                    placeholder="Ex. Rico RAKOTOARISON"
                    className="w-full text-xs bg-white border border-blue-200 rounded-lg px-3 py-2 text-slate-900"
                  />
                </div>
              </div>

              {GOOGLE_MAPS_API_KEY && (
                <GoogleMapsRoutePanel
                  variant="trajet"
                  origin={lieuDepart}
                  destination={lieuMode === 'custom' ? customLieu : lieu}
                  autoEnabled={autoGoogleMaps}
                  onToggleAuto={setAutoGoogleMaps}
                  skipInitialAuto={Boolean(editingSession)}
                  onRouteComputed={({ distanceKm: km, durationHours }) => {
                    initialTrajetKeyRef.current = null;
                    setDistanceKm(String(km));
                    setDureeTrajetHeures(String(durationHours));
                    const sched = computeDaytimeTravelSchedule(
                      dateDebut,
                      heureDepart || '05h00',
                      durationHours,
                    );
                    setHeureArrivee(sched.heureArrivee);
                    if (autoTrajetDates) {
                      setDateFin(sched.endDate);
                    }
                  }}
                />
              )}
            </div>
          )}

          {/* Dates */}
          <div className="space-y-3">
            {entryKind === 'trajet' && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#EFF4FF]/70 border border-blue-200">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[#0F295C] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoTrajetDates}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setAutoTrajetDates(next);
                      if (next) {
                        initialTrajetKeyRef.current = null;
                      }
                    }}
                    className="rounded border-blue-300 text-[#2F66E8] focus:ring-[#2F66E8]"
                  />
                  Automatiser la date de fin & l’arrivée selon la durée
                </label>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1F4999]">
                  <Moon className="w-3 h-3" />
                  Hors nuit (20h00 – 05h00 · max 15 h/j)
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="plan-start" className="block text-xs font-medium text-slate-700 mb-1.5">
                  {entryKind === 'trajet' ? 'Date du trajet' : 'Date de début'}
                </label>
                <input
                  id="plan-start"
                  type="date"
                  value={dateDebut}
                  onChange={(e) => {
                    const next = e.target.value;
                    setDateDebut(next);
                    if (entryKind === 'formation') {
                      setDateFin(
                        isTwoDayModule(moduleCode, modules) ? addDaysToIsoDate(next, 1) : next,
                      );
                    }
                  }}
                  className="w-full text-xs font-mono bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus-visible:outline-2 focus-visible:outline-[#003B82]"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Positionné sur : <strong className="text-slate-800">{monthLabel}</strong> ({quarterLabel})
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label htmlFor="plan-end" className="block text-xs font-medium text-slate-700">
                    Date de fin
                  </label>
                  {entryKind === 'trajet' && autoTrajetDates && (
                    <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-[#EFF4FF] text-[#1F4999] border border-[#C7D7FE]">
                      Auto
                    </span>
                  )}
                  {entryKind === 'formation' && (
                    <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-[#EAF9F1] text-[#166644] border border-[#BCE6CF]">
                      {isTwoDayModule(moduleCode, modules)
                        ? 'Auto · 2 jours (J1 Théorique · J2 Pratique)'
                        : 'Auto · 1 jour'}
                    </span>
                  )}
                </div>
                {entryKind === 'formation' ? (
                  <>
                    <div
                      id="plan-end"
                      aria-readonly="true"
                      className="w-full text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 flex items-center justify-between"
                    >
                      <span>{formatDateFR(dateFin)}</span>
                      <span className="text-[10px] font-sans font-medium text-[#166644]">
                        Calculée automatiquement
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Définie automatiquement selon le module sélectionné
                    </p>
                  </>
                ) : (
                  <input
                    id="plan-end"
                    type="date"
                    value={dateFin}
                    min={dateDebut}
                    onChange={(e) => {
                      if (autoTrajetDates) {
                        setAutoTrajetDates(false);
                      }
                      setDateFin(e.target.value);
                    }}
                    className="w-full text-xs font-mono bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus-visible:outline-2 focus-visible:outline-[#003B82]"
                  />
                )}
              </div>
            </div>

            {entryKind === 'trajet' && (() => {
              const parsedH = dureeTrajetHeures.trim()
                ? Number.parseFloat(dureeTrajetHeures.replace(',', '.'))
                : NaN;
              if (!dateDebut || !Number.isFinite(parsedH) || parsedH <= 0) return null;
              const sched = computeDaytimeTravelSchedule(dateDebut, heureDepart || '05h00', parsedH);
              return (
                <div className="rounded-lg border border-blue-200 bg-[#F8FAFF] px-3.5 py-2.5 text-[11px] space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#0F295C] inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#2F66E8]" />
                      Découpage journalier (conduite autorisée 05h00 – 20h00)
                    </span>
                    <span className="font-mono font-semibold text-[#1F4999]">
                      Arrivée : {formatDateFR(sched.endDate)} à {sched.heureArrivee}
                      {sched.nightStops > 0
                        ? ` · ${sched.nightStops} pause${sched.nightStops > 1 ? 's' : ''} nuit`
                        : ' · 1 journée'}
                    </span>
                  </div>

                  {sched.departWasCurfewShifted && (
                    <div className="px-2.5 py-1.5 rounded bg-amber-50 border border-amber-200 text-amber-900">
                      Départ saisi pendant l’interdiction nocturne (20h00–05h00) : reprise automatique à{' '}
                      <strong>{sched.effectiveHeureDepart}</strong> le{' '}
                      <strong>{formatDateFR(sched.effectiveStartDate)}</strong>.
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-1.5 text-slate-700">
                    {sched.segments.map((seg, idx) => (
                      <React.Fragment key={`${seg.date}-${seg.dayIndex}`}>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-blue-200 font-mono">
                          <span className="font-semibold text-[#1F4999]">J{seg.dayIndex}</span>
                          <span>({formatDateFR(seg.date)})</span>
                          <span>
                            {seg.heureDepart}→{seg.heureArrivee}
                          </span>
                          <span className="text-slate-500">· {formatTrajetDurationFR(seg.dureeHeures)}</span>
                        </span>
                        {idx < sched.segments.length - 1 && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-800 px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200">
                            <Moon className="w-2.5 h-2.5" />
                            Pause nuit 20h00–05h00
                          </span>
                        )}
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Type + Participants prévus + Formateur (Formation uniquement) */}
          {entryKind === 'formation' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <span className="block text-xs font-medium text-slate-700 mb-1.5">
                    Mode de réalisation
                  </span>
                  <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setType('interne')}
                      className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                        type === 'interne'
                          ? 'bg-white text-[#003B82] shadow-xs font-semibold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Interne
                    </button>
                    <button
                      type="button"
                      onClick={() => setType('axu')}
                      className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                        type === 'axu'
                          ? 'bg-white text-[#B47B00] shadow-xs font-semibold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      AXU
                    </button>
                  </div>
                </div>

                <div>
                  <label htmlFor="plan-part" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Participants prévus
                  </label>
                  <input
                    id="plan-part"
                    type="number"
                    min={1}
                    value={participantsPrevus}
                    onChange={(e) => setParticipantsPrevus(e.target.value)}
                    className="w-full text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus-visible:outline-2 focus-visible:outline-[#003B82]"
                  />
                </div>

                <div>
                  <label htmlFor="plan-formateur" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Formateur / Équipe
                  </label>
                  <input
                    id="plan-formateur"
                    type="text"
                    value={formateur}
                    onChange={(e) => setFormateur(e.target.value)}
                    placeholder="Rico RAKOTOARISON"
                    className="w-full text-xs bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-[#003B82]"
                  />
                </div>
              </div>

              {/* Horaires journaliers de la formation (liste déroulante Matin / Après-midi) */}
              <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70 space-y-3">
                <div className="text-xs font-semibold text-[#0B1F3A]">
                  Horaires journaliers de la formation (planning semaine)
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="plan-matin" className="block text-[11px] font-medium text-slate-600 mb-1">
                      Créneau Matin
                    </label>
                    <select
                      id="plan-matin"
                      value={horaireMatinMode === 'custom' ? '__CUSTOM__' : horaireMatin}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === '__CUSTOM__') {
                          setHoraireMatinMode('custom');
                          return;
                        }
                        setHoraireMatinMode('select');
                        setHoraireMatin(val);
                        const morningH = getSlotHours(val, MORNING_SLOT_OPTIONS);
                        const afternoonH = getSlotHours(horaireApresMidi, AFTERNOON_SLOT_OPTIONS);
                        const total = Math.round((morningH + afternoonH) * 10) / 10;
                        if (total > 0) setDureeFormationHeures(String(total));
                      }}
                      className="w-full text-xs font-mono bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-900 focus-visible:outline-2 focus-visible:outline-[#003B82]"
                    >
                      {MORNING_SLOT_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                      <option value="__CUSTOM__">+ Autre créneau...</option>
                    </select>
                    {horaireMatinMode === 'custom' && (
                      <input
                        type="text"
                        value={horaireMatin}
                        onChange={(e) => setHoraireMatin(e.target.value)}
                        placeholder="Ex. 8h30 - 12h00"
                        className="mt-1.5 w-full text-xs font-mono bg-white border border-slate-300 rounded-md px-2.5 py-1 text-slate-900"
                      />
                    )}
                  </div>

                  <div>
                    <label htmlFor="plan-apresmidi" className="block text-[11px] font-medium text-slate-600 mb-1">
                      Créneau Après-midi
                    </label>
                    <select
                      id="plan-apresmidi"
                      value={horaireApresMidiMode === 'custom' ? '__CUSTOM__' : horaireApresMidi}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === '__CUSTOM__') {
                          setHoraireApresMidiMode('custom');
                          return;
                        }
                        setHoraireApresMidiMode('select');
                        setHoraireApresMidi(val);
                        const morningH = getSlotHours(horaireMatin, MORNING_SLOT_OPTIONS);
                        const afternoonH = getSlotHours(val, AFTERNOON_SLOT_OPTIONS);
                        const total = Math.round((morningH + afternoonH) * 10) / 10;
                        if (total > 0) setDureeFormationHeures(String(total));
                      }}
                      className="w-full text-xs font-mono bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-900 focus-visible:outline-2 focus-visible:outline-[#003B82]"
                    >
                      {AFTERNOON_SLOT_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                      <option value="__CUSTOM__">+ Autre créneau...</option>
                    </select>
                    {horaireApresMidiMode === 'custom' && (
                      <input
                        type="text"
                        value={horaireApresMidi}
                        onChange={(e) => setHoraireApresMidi(e.target.value)}
                        placeholder="Ex. 13h30 - 16h00"
                        className="mt-1.5 w-full text-xs font-mono bg-white border border-slate-300 rounded-md px-2.5 py-1 text-slate-900"
                      />
                    )}
                  </div>

                  <div>
                    <label htmlFor="plan-duree-form" className="block text-[11px] font-medium text-slate-600 mb-1">
                      Heures formation / jour
                    </label>
                    <input
                      id="plan-duree-form"
                      type="number"
                      min={1}
                      max={12}
                      step={0.5}
                      value={dureeFormationHeures}
                      onChange={(e) => setDureeFormationHeures(e.target.value)}
                      className="w-full text-xs font-mono bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-900"
                    />
                  </div>
                </div>

                {dateFin > dateDebut && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="plan-sub1" className="block text-[11px] font-medium text-slate-600 mb-1">
                        Libellé Jour 1
                      </label>
                      <input
                        id="plan-sub1"
                        type="text"
                        value={sousTitreJour1}
                        onChange={(e) => setSousTitreJour1(e.target.value)}
                        placeholder="Théorique"
                        className="w-full text-xs bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-900"
                      />
                    </div>
                    <div>
                      <label htmlFor="plan-sub2" className="block text-[11px] font-medium text-slate-600 mb-1">
                        Libellé Jour 2
                      </label>
                      <input
                        id="plan-sub2"
                        type="text"
                        value={sousTitreJour2}
                        onChange={(e) => setSousTitreJour2(e.target.value)}
                        placeholder="Pratique"
                        className="w-full text-xs bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-slate-900"
                      />
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          {/* Note */}
          <div>
            <label htmlFor="plan-note" className="block text-xs font-medium text-slate-700 mb-1.5">
              {entryKind === 'trajet'
                ? 'Note logistique / regroupement trajet (optionnel)'
                : 'Note / observation formation (optionnel)'}
            </label>
            <input
              id="plan-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                entryKind === 'trajet'
                  ? 'Ex. Couplage mission RN2 avec visite site Brickaville'
                  : 'Ex. Prévoir équipements harnais et salle pratique'
              }
              className="w-full text-xs bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-[#003B82]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <div>
              {editingSession && onDeleteSession && (
                confirmDelete ? (
                  <div className="inline-flex items-center gap-2 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                    <span className="text-[11px] font-medium text-rose-800">
                      Effacer du planning ?
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteSession(editingSession);
                        onClose();
                      }}
                      className="px-2 py-1 text-[11px] font-semibold text-white bg-rose-600 rounded hover:bg-rose-700 transition-colors"
                    >
                      Oui, effacer
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="px-2 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50 transition-colors"
                    >
                      Non
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Effacer
                  </button>
                )
              )}
            </div>

            <div className="flex items-center gap-3 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
              >
                Annuler
              </button>
              <button
                type="submit"
                className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white rounded-lg transition-colors ${
                  entryKind === 'trajet'
                    ? 'bg-[#2F66E8] hover:bg-[#1E50C9]'
                    : 'bg-[#003B82] hover:bg-[#002B61]'
                }`}
              >
                {editingSession ? (
                  <Save className="w-3.5 h-3.5 text-[#FFD100]" />
                ) : (
                  <Plus className="w-3.5 h-3.5 text-[#FFD100]" />
                )}
                {editingSession
                  ? 'Enregistrer les modifications'
                  : entryKind === 'trajet'
                    ? 'Ajouter le trajet dans le calendrier'
                    : 'Ajouter dans le calendrier de formation'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
