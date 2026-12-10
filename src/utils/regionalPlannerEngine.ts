import * as XLSX from 'xlsx';
import {
  MADAGASCAR_LOCALITIES_47,
  MADAGASCAR_LOCALITY_META,
  MadagascarLocality,
  estimateMadagascarTravelLeg,
  resolveMadagascarLocality,
} from '../data/madagascarRegions';
import { addDaysToIsoDate } from '../data/hse2026Data';
import { expandFonctionAbbreviation } from './fonctionFormatter';

export type CollaboratorAvailability = 'Disponible' | 'Absent' | 'En mission' | 'Congé';

export interface RegionalCollaborator {
  id: string;
  matricule: string;
  nomPrenoms: string;
  fonction: string;
  locality: MadagascarLocality;
  zone: string;
  pointDeVente: string;
  besoinsFormations: string[];
  formationsObligatoires: string[];
  formationsEffectuees: string[];
  statutDisponibilite: CollaboratorAvailability;
  notesAbsence?: string;
  maxAbsentsPdV?: number;
}

export type RegionalSessionStatus =
  | 'a_planifier'
  | 'planifiee'
  | 'confirmee'
  | 'en_cours'
  | 'realisee'
  | 'reportee'
  | 'annulee';

export const REGIONAL_SESSION_STATUS_ORDER: RegionalSessionStatus[] = [
  'a_planifier',
  'planifiee',
  'confirmee',
  'en_cours',
  'realisee',
  'reportee',
  'annulee',
];

export const REGIONAL_SESSION_STATUS_META: Record<
  RegionalSessionStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  a_planifier: {
    label: 'À planifier',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
    dotClass: 'bg-slate-400',
  },
  planifiee: {
    label: 'Planifiée',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
    dotClass: 'bg-sky-600',
  },
  confirmee: {
    label: 'Confirmée',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    dotClass: 'bg-indigo-600',
  },
  en_cours: {
    label: 'En cours',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    dotClass: 'bg-amber-500',
  },
  realisee: {
    label: 'Réalisée',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    dotClass: 'bg-emerald-600',
  },
  reportee: {
    label: 'Reportée',
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-200',
    dotClass: 'bg-orange-500',
  },
  annulee: {
    label: 'Annulée',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
    dotClass: 'bg-rose-600',
  },
};

export interface RegionalPlannedSession {
  id: string;
  kind: 'formation' | 'trajet';
  year: number;
  monthIndex: number; // 1..12
  locality: MadagascarLocality;
  fromLocality?: MadagascarLocality;
  zone: string;
  pointDeVente: string;
  moduleTitle: string;
  dateDebut: string; // YYYY-MM-DD
  dateFin: string; // YYYY-MM-DD
  heureDebut: string;
  heureFin: string;
  dureeHeures: number;
  travelHours?: number;
  distanceKm?: number;
  travelCostAr?: number;
  formateur: string;
  collaboratorIds: string[];
  maxCapacity: number;
  maxSimultaneousPdV: number;
  statut: RegionalSessionStatus;
  sessionGroupLabel?: string;
  notes?: string;
  updatedAt?: string;
}

export interface PlanningConflict {
  id: string;
  severity: 'error' | 'warning';
  kind:
    | 'date_overlap'
    | 'trainer_double_booked'
    | 'collaborator_double_booked'
    | 'pdv_continuity_exceeded'
    | 'travel_overlap'
    | 'capacity_exceeded';
  message: string;
  sessionIds: string[];
}

export interface ExcelSheetInspection {
  sheetName: string;
  headers: string[];
  rowCount: number;
  sampleRows: Record<string, string>[];
  suggestedMapping: ExcelColumnMapping;
}

export interface ExcelColumnMapping {
  nomPrenoms: string;
  matricule: string;
  fonction: string;
  locality: string;
  pointDeVente: string;
  besoinsFormations: string;
  formationsObligatoires: string;
  formationsEffectuees: string;
  statutDisponibilite: string;
}

export interface ExcelImportPreviewRow {
  rowIndex: number;
  sheetName: string;
  collaborator: RegionalCollaborator;
  isDuplicate: boolean;
  duplicateReason?: string;
  missingFields: string[];
  rawLocality: string;
}

export function normalizeFormationList(raw: string): string[] {
  if (!raw || !raw.trim()) return [];
  const lower = raw.trim().toLowerCase();
  if (lower === 'aucun' || lower === 'aucune' || lower === 'néant' || lower === 'ras' || lower === '-') {
    return [];
  }
  return Array.from(
    new Set(
      raw
        .split(/[;\n,|]+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 1),
    ),
  );
}

function normalizeTextKey(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function detectColumnMapping(headers: string[]): ExcelColumnMapping {
  const findCol = (patterns: RegExp[]): string => {
    for (const pattern of patterns) {
      const match = headers.find((h) => pattern.test(normalizeTextKey(h)));
      if (match) return match;
    }
    return '';
  };

  return {
    nomPrenoms: findCol([
      /nom\s*&?\s*prenoms?/,
      /collaborateur/,
      /participant/,
      /salarie/,
      /employe/,
      /^nom$/,
    ]),
    matricule: findCol([/matricule/, /^id$/, /code\s*agent/]),
    fonction: findCol([/fonction/, /poste/, /metier/, /intitule\s*poste/]),
    locality: findCol([/localite/, /region/, /ville/, /site/, /zone/]),
    pointDeVente: findCol([/point\s*de\s*vente/, /\bpdv\b/, /boutique/, /yas\s*store/, /agence/, /service/, /entite/]),
    besoinsFormations: findCol([/besoin/, /formation.*suivre/, /demande/, /module.*prevu/, /modules?/]),
    formationsObligatoires: findCol([/obligatoire/, /requis/, /reglementaire/, /habilit/]),
    formationsEffectuees: findCol([/effectue/, /realise/, /deja\s*fait/, /acquis/, /fait/]),
    statutDisponibilite: findCol([/disponib/, /statut/, /absence/, /presence/]),
  };
}

export function inspectNeedsWorkbook(arrayBuffer: ArrayBuffer): {
  workbook: XLSX.WorkBook;
  sheets: ExcelSheetInspection[];
} {
  const workbook = XLSX.read(arrayBuffer, { type: 'array' });
  const sheets: ExcelSheetInspection[] = workbook.SheetNames.map((sheetName) => {
    const ws = workbook.Sheets[sheetName];
    const rowsMatrix = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      defval: '',
    });

    // Find best header row in first 8 rows
    let headerIdx = 0;
    let bestScore = -1;
    for (let i = 0; i < Math.min(8, rowsMatrix.length); i++) {
      const row = rowsMatrix[i] || [];
      const nonEmpty = row.map((v) => String(v ?? '').trim()).filter(Boolean);
      const score = nonEmpty.length;
      if (score > bestScore && nonEmpty.length >= 2) {
        bestScore = score;
        headerIdx = i;
      }
    }

    const rawHeaders = (rowsMatrix[headerIdx] || []).map((v, idx) => {
      const txt = String(v ?? '').trim();
      return txt || `Colonne ${idx + 1}`;
    });
    const headers = Array.from(new Set(rawHeaders));

    const dataRows = rowsMatrix
      .slice(headerIdx + 1)
      .filter((r) => Array.isArray(r) && r.some((cell) => String(cell ?? '').trim().length > 0));

    const sampleRows = dataRows.slice(0, 6).map((row) => {
      const rec: Record<string, string> = {};
      headers.forEach((h, i) => {
        rec[h] = String(row[i] ?? '').trim();
      });
      return rec;
    });

    return {
      sheetName,
      headers,
      rowCount: dataRows.length,
      sampleRows,
      suggestedMapping: detectColumnMapping(headers),
    };
  });

  return { workbook, sheets };
}

export function parseNeedsSheetWithMapping(
  workbook: XLSX.WorkBook,
  sheetName: string,
  mapping: ExcelColumnMapping,
  existingCollaborators: RegionalCollaborator[],
  fallbackLocality: MadagascarLocality = 'Antananarivo',
): ExcelImportPreviewRow[] {
  const ws = workbook.Sheets[sheetName];
  if (!ws) return [];
  const rowsMatrix = XLSX.utils.sheet_to_json<unknown[]>(ws, {
    header: 1,
    defval: '',
  });

  let headerIdx = 0;
  let bestScore = -1;
  for (let i = 0; i < Math.min(8, rowsMatrix.length); i++) {
    const row = rowsMatrix[i] || [];
    const nonEmpty = row.map((v) => String(v ?? '').trim()).filter(Boolean);
    if (nonEmpty.length > bestScore && nonEmpty.length >= 2) {
      bestScore = nonEmpty.length;
      headerIdx = i;
    }
  }

  const headers = (rowsMatrix[headerIdx] || []).map((v, idx) => {
    const txt = String(v ?? '').trim();
    return txt || `Colonne ${idx + 1}`;
  });

  const existingKeys = new Map<string, RegionalCollaborator>();
  for (const colab of existingCollaborators) {
    if (colab.matricule) {
      existingKeys.set(`m:${colab.matricule.toLowerCase()}`, colab);
    }
    existingKeys.set(`n:${normalizeTextKey(colab.nomPrenoms)}::${normalizeTextKey(colab.locality)}`, colab);
  }

  const seenInBatch = new Set<string>();
  const previewRows: ExcelImportPreviewRow[] = [];

  for (let r = headerIdx + 1; r < rowsMatrix.length; r++) {
    const row = rowsMatrix[r] || [];
    const getVal = (colHeader: string): string => {
      if (!colHeader) return '';
      const idx = headers.indexOf(colHeader);
      if (idx === -1) return '';
      return String(row[idx] ?? '').trim();
    };

    const nomPrenoms = getVal(mapping.nomPrenoms);
    const matricule = getVal(mapping.matricule);
    const rawFonction = getVal(mapping.fonction);
    const rawLocality = getVal(mapping.locality);
    const pointDeVente = getVal(mapping.pointDeVente);
    const rawBesoins = getVal(mapping.besoinsFormations);
    const rawObligatoires = getVal(mapping.formationsObligatoires);
    const rawEffectuees = getVal(mapping.formationsEffectuees);
    const rawDispo = getVal(mapping.statutDisponibilite);

    if (!nomPrenoms && !matricule && !rawBesoins) continue;

    const resolvedLoc = resolveMadagascarLocality(rawLocality) ?? fallbackLocality;
    const locMeta = MADAGASCAR_LOCALITY_META[resolvedLoc];
    const besoins = normalizeFormationList(rawBesoins);
    const obligatoires = normalizeFormationList(rawObligatoires);
    const effectuees = normalizeFormationList(rawEffectuees);

    const missingFields: string[] = [];
    if (!nomPrenoms) missingFields.push('Nom et prénoms');
    if (!rawLocality || !resolveMadagascarLocality(rawLocality)) {
      missingFields.push(rawLocality ? `Localité non reconnue ("${rawLocality}")` : 'Localité/Région');
    }
    if (!pointDeVente) missingFields.push('Point de vente / Site');
    if (besoins.length === 0 && obligatoires.length === 0) missingFields.push('Besoin ou module obligatoire');

    let statutDisponibilite: CollaboratorAvailability = 'Disponible';
    const dispoNorm = normalizeTextKey(rawDispo);
    if (dispoNorm.includes('absent')) statutDisponibilite = 'Absent';
    else if (dispoNorm.includes('mission')) statutDisponibilite = 'En mission';
    else if (dispoNorm.includes('conge')) statutDisponibilite = 'Congé';

    const mKey = matricule ? `m:${matricule.toLowerCase()}` : '';
    const nKey = `n:${normalizeTextKey(nomPrenoms)}::${normalizeTextKey(resolvedLoc)}`;
    let isDuplicate = false;
    let duplicateReason: string | undefined;

    if ((mKey && existingKeys.has(mKey)) || existingKeys.has(nKey)) {
      isDuplicate = true;
      duplicateReason = 'Déjà présent dans la base';
    } else if ((mKey && seenInBatch.has(mKey)) || seenInBatch.has(nKey)) {
      isDuplicate = true;
      duplicateReason = 'Doublon dans ce fichier Excel';
    }

    if (mKey) seenInBatch.add(mKey);
    seenInBatch.add(nKey);

    const collaborator: RegionalCollaborator = {
      id: `colab-${Date.now()}-${r}-${Math.random().toString(36).slice(2, 6)}`,
      matricule,
      nomPrenoms: nomPrenoms || `Collaborateur ligne ${r + 1}`,
      fonction: expandFonctionAbbreviation(rawFonction) || 'Non précisé',
      locality: resolvedLoc,
      zone: locMeta.zone,
      pointDeVente: pointDeVente || `Point de vente ${resolvedLoc}`,
      besoinsFormations: besoins,
      formationsObligatoires: obligatoires,
      formationsEffectuees: effectuees,
      statutDisponibilite,
      maxAbsentsPdV: 1,
    };

    previewRows.push({
      rowIndex: r + 1,
      sheetName,
      collaborator,
      isDuplicate,
      duplicateReason,
      missingFields,
      rawLocality,
    });
  }

  return previewRows;
}

export function getCollaboratorRemainingNeeds(c: RegionalCollaborator): string[] {
  const doneSet = new Set(c.formationsEffectuees.map(normalizeTextKey));
  const combined = Array.from(new Set([...c.formationsObligatoires, ...c.besoinsFormations]));
  return combined.filter((mod) => !doneSet.has(normalizeTextKey(mod)));
}

export interface ContinuitySplitOptions {
  year: number;
  maxCapacityPerSession: number;
  maxSimultaneousAbsentsPerPdv: number;
  defaultFormateur: string;
  startMonth?: number;
}

/**
 * Splits needed collaborators by (locality, module) into non-overlapping waves/sessions
 * guaranteeing that no Point de Vente loses more than maxSimultaneousAbsentsPerPdv
 * collaborators at the same time (service continuity).
 */
export function splitIntoContinuousSessions(
  collaborators: RegionalCollaborator[],
  options: ContinuitySplitOptions,
): RegionalPlannedSession[] {
  const maxCap = Math.max(1, options.maxCapacityPerSession);
  const maxPdv = Math.max(1, options.maxSimultaneousAbsentsPerPdv);

  // Group eligible collaborators by (locality, module)
  type NeedBucket = {
    locality: MadagascarLocality;
    moduleTitle: string;
    collaborators: RegionalCollaborator[];
  };
  const buckets = new Map<string, NeedBucket>();

  for (const colab of collaborators) {
    if (colab.statutDisponibilite === 'Absent' || colab.statutDisponibilite === 'Congé') {
      continue;
    }
    const remaining = getCollaboratorRemainingNeeds(colab);
    for (const mod of remaining) {
      const key = `${colab.locality}::${mod}`;
      const existing = buckets.get(key);
      if (existing) {
        if (!existing.collaborators.some((x) => x.id === colab.id)) {
          existing.collaborators.push(colab);
        }
      } else {
        buckets.set(key, {
          locality: colab.locality,
          moduleTitle: mod,
          collaborators: [colab],
        });
      }
    }
  }

  const sessions: RegionalPlannedSession[] = [];

  for (const bucket of buckets.values()) {
    // Group collaborators in this bucket by Point de Vente
    const byPdv = new Map<string, RegionalCollaborator[]>();
    for (const c of bucket.collaborators) {
      const pdvKey = c.pointDeVente.trim() || `PdV ${c.locality}`;
      const arr = byPdv.get(pdvKey) ?? [];
      arr.push(c);
      byPdv.set(pdvKey, arr);
    }

    // Build waves so each wave takes at most min(maxPdv, c.maxAbsentsPdV) from each PdV
    // and total per session <= maxCap
    const pdvQueues = Array.from(byPdv.entries()).map(([pdv, members]) => ({
      pdv,
      limit: Math.min(
        maxPdv,
        ...members.map((m) => m.maxAbsentsPdV ?? maxPdv),
      ),
      remaining: [...members],
    }));

    let waveIndex = 1;
    while (pdvQueues.some((q) => q.remaining.length > 0)) {
      const waveMembers: RegionalCollaborator[] = [];
      const pdvCounts = new Map<string, number>();

      // Round-robin pick from PdVs up to each PdV continuity limit and overall capacity
      let progressed = true;
      while (waveMembers.length < maxCap && progressed) {
        progressed = false;
        for (const q of pdvQueues) {
          if (waveMembers.length >= maxCap) break;
          if (q.remaining.length === 0) continue;
          const alreadyFromPdv = pdvCounts.get(q.pdv) ?? 0;
          if (alreadyFromPdv >= Math.max(1, q.limit)) continue;

          const picked = q.remaining.shift()!;
          waveMembers.push(picked);
          pdvCounts.set(q.pdv, alreadyFromPdv + 1);
          progressed = true;
        }
      }

      if (waveMembers.length === 0) break;

      const meta = MADAGASCAR_LOCALITY_META[bucket.locality];
      const targetMonth = options.startMonth ?? meta.recommendedMonth;
      const pdvList = Array.from(pdvCounts.keys()).join(', ');
      const totalWavesEstimate = Math.max(
        waveIndex,
        ...pdvQueues.map((q) => waveIndex + Math.ceil(q.remaining.length / Math.max(1, q.limit))),
      );

      const durationDays =
        /hauteur|sauvetage|levage/i.test(bucket.moduleTitle) ? 2 : 1;
      const dureeHeures = durationDays === 2 ? 16 : 8;
      const mmStr = String(targetMonth).padStart(2, '0');
      const dayStart = Math.min(26, 2 + (waveIndex - 1) * 3);
      const dateDebut = `${options.year}-${mmStr}-${String(dayStart).padStart(2, '0')}`;
      const dateFin = durationDays > 1 ? addDaysToIsoDate(dateDebut, durationDays - 1) : dateDebut;

      sessions.push({
        id: `reg-${options.year}-${Date.now()}-${sessions.length}-${Math.random().toString(36).slice(2, 5)}`,
        kind: 'formation',
        year: options.year,
        monthIndex: targetMonth,
        locality: bucket.locality,
        zone: meta.zone,
        pointDeVente: pdvList,
        moduleTitle: bucket.moduleTitle,
        dateDebut,
        dateFin,
        heureDebut: '08:00',
        heureFin: '17:00',
        dureeHeures,
        formateur: options.defaultFormateur,
        collaboratorIds: waveMembers.map((m) => m.id),
        maxCapacity: maxCap,
        maxSimultaneousPdV: maxPdv,
        statut: 'a_planifier',
        sessionGroupLabel: `Vague ${waveIndex}/${totalWavesEstimate} · Continuité PdV`,
        notes: Array.from(pdvCounts.entries())
          .map(([pdv, cnt]) => `${pdv}: ${cnt} absent(s)`)
          .join(' · '),
      });

      waveIndex += 1;
    }
  }

  return sessions;
}

function getWorkingDateFromCursor(year: number, monthIndex: number, dayOffset: number): string {
  const mm = String(Math.min(12, Math.max(1, monthIndex))).padStart(2, '0');
  const clampedDay = Math.min(28, Math.max(1, dayOffset));
  return `${year}-${mm}-${String(clampedDay).padStart(2, '0')}`;
}

export interface RouteOptimizationResult {
  sessions: RegionalPlannedSession[];
  totalDistanceKm: number;
  totalTravelHours: number;
  totalTravelCostAr: number;
  totalTrainingHours: number;
}

/**
 * Optimizes training sessions + dedicated travel days across 12 months
 * grouped by Madagascar geographic corridors, avoiding overlaps and respecting PdV continuity.
 */
export function generateOptimizedAnnualRoute(
  collaborators: RegionalCollaborator[],
  options: ContinuitySplitOptions & {
    departureBase?: MadagascarLocality;
    travelOverrides?: Record<string, { hours?: number; distanceKm?: number; costAr?: number }>;
  },
): RouteOptimizationResult {
  const baseLocality: MadagascarLocality = options.departureBase ?? 'Antananarivo';
  const rawSessions = splitIntoContinuousSessions(collaborators, {
    ...options,
    startMonth: undefined,
  });

  // Sort by recommended month -> zone -> locality -> module -> wave
  rawSessions.sort((a, b) => {
    const mA = MADAGASCAR_LOCALITY_META[a.locality].recommendedMonth;
    const mB = MADAGASCAR_LOCALITY_META[b.locality].recommendedMonth;
    if (mA !== mB) return mA - mB;
    if (a.zone !== b.zone) return a.zone.localeCompare(b.zone, 'fr');
    if (a.locality !== b.locality) return a.locality.localeCompare(b.locality, 'fr');
    return a.moduleTitle.localeCompare(b.moduleTitle, 'fr');
  });

  // Group into months 1..12 without date collisions
  const byMonth = new Map<number, RegionalPlannedSession[]>();
  for (const s of rawSessions) {
    const m = MADAGASCAR_LOCALITY_META[s.locality].recommendedMonth;
    const arr = byMonth.get(m) ?? [];
    arr.push(s);
    byMonth.set(m, arr);
  }

  const finalSchedule: RegionalPlannedSession[] = [];
  let totalDistanceKm = 0;
  let totalTravelHours = 0;
  let totalTravelCostAr = 0;
  let totalTrainingHours = 0;

  for (let month = 1; month <= 12; month++) {
    const monthTrainings = byMonth.get(month) ?? [];
    if (monthTrainings.length === 0) continue;

    let dayCursor = 2; // Start on the 2nd of the month
    let currentLocation: MadagascarLocality = baseLocality;

    for (const training of monthTrainings) {
      // Insert travel day if moving to a different locality
      if (currentLocation !== training.locality) {
        const leg = estimateMadagascarTravelLeg(
          currentLocation,
          training.locality,
          options.travelOverrides,
        );
        const travelDays = leg.hours > 10 ? 2 : 1;
        // If currentLocation == training.locality same urban hub, still log short urban move only if > 0.5h
        if (leg.distanceKm > 0 || leg.hours >= 1) {
          const travelStart = getWorkingDateFromCursor(options.year, month, dayCursor);
          const travelEnd =
            travelDays > 1
              ? getWorkingDateFromCursor(options.year, month, dayCursor + travelDays - 1)
              : travelStart;

          finalSchedule.push({
            id: `trajet-${options.year}-m${month}-${finalSchedule.length}`,
            kind: 'trajet',
            year: options.year,
            monthIndex: month,
            locality: training.locality,
            fromLocality: currentLocation,
            zone: MADAGASCAR_LOCALITY_META[training.locality].zone,
            pointDeVente: `Déplacement ${currentLocation} → ${training.locality}`,
            moduleTitle: `Trajet ${currentLocation} → ${training.locality}`,
            dateDebut: travelStart,
            dateFin: travelEnd,
            heureDebut: '05:30',
            heureFin: leg.hours >= 8 ? '18:00' : '14:00',
            dureeHeures: leg.hours,
            travelHours: leg.hours,
            distanceKm: leg.distanceKm,
            travelCostAr: leg.costAr,
            formateur: training.formateur,
            collaboratorIds: [],
            maxCapacity: 0,
            maxSimultaneousPdV: 0,
            statut: 'planifiee',
            notes: leg.routeLabel,
          });

          totalDistanceKm += leg.distanceKm;
          totalTravelHours += leg.hours;
          totalTravelCostAr += leg.costAr;
          dayCursor += travelDays;
        }
        currentLocation = training.locality;
      }

      // If dayCursor exceeds 27, shift overflow cleanly while staying in valid calendar days
      const trainingDays = training.dureeHeures > 8 ? 2 : 1;
      if (dayCursor + trainingDays - 1 > 28) {
        dayCursor = 28 - trainingDays + 1;
      }
      const startIso = getWorkingDateFromCursor(options.year, month, dayCursor);
      const endIso =
        trainingDays > 1
          ? getWorkingDateFromCursor(options.year, month, dayCursor + trainingDays - 1)
          : startIso;

      finalSchedule.push({
        ...training,
        monthIndex: month,
        dateDebut: startIso,
        dateFin: endIso,
        statut: 'planifiee',
      });
      totalTrainingHours += training.dureeHeures;
      dayCursor += trainingDays + 1; // +1 day buffer for continuity between waves
    }

    // Return trip to base at end of monthly regional mission if away from base
    if (currentLocation !== baseLocality && monthTrainings.length > 0) {
      const returnLeg = estimateMadagascarTravelLeg(
        currentLocation,
        baseLocality,
        options.travelOverrides,
      );
      if (returnLeg.distanceKm > 30) {
        const retDays = returnLeg.hours > 10 ? 2 : 1;
        const retStart = getWorkingDateFromCursor(
          options.year,
          month,
          Math.min(28, dayCursor),
        );
        const retEnd =
          retDays > 1
            ? getWorkingDateFromCursor(options.year, month, Math.min(28, dayCursor + retDays - 1))
            : retStart;
        finalSchedule.push({
          id: `trajet-ret-${options.year}-m${month}-${finalSchedule.length}`,
          kind: 'trajet',
          year: options.year,
          monthIndex: month,
          locality: baseLocality,
          fromLocality: currentLocation,
          zone: MADAGASCAR_LOCALITY_META[baseLocality].zone,
          pointDeVente: `Retour mission ${currentLocation} → ${baseLocality}`,
          moduleTitle: `Trajet retour ${currentLocation} → ${baseLocality}`,
          dateDebut: retStart,
          dateFin: retEnd,
          heureDebut: '06:00',
          heureFin: '18:00',
          dureeHeures: returnLeg.hours,
          travelHours: returnLeg.hours,
          distanceKm: returnLeg.distanceKm,
          travelCostAr: returnLeg.costAr,
          formateur: options.defaultFormateur,
          collaboratorIds: [],
          maxCapacity: 0,
          maxSimultaneousPdV: 0,
          statut: 'planifiee',
          notes: `Retour base · ${returnLeg.routeLabel}`,
        });
        totalDistanceKm += returnLeg.distanceKm;
        totalTravelHours += returnLeg.hours;
        totalTravelCostAr += returnLeg.costAr;
      }
    }
  }

  return {
    sessions: finalSchedule,
    totalDistanceKm: Math.round(totalDistanceKm),
    totalTravelHours: Math.round(totalTravelHours * 10) / 10,
    totalTravelCostAr,
    totalTrainingHours,
  };
}

function datesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}

export function detectPlanningConflicts(
  sessions: RegionalPlannedSession[],
  collaborators: RegionalCollaborator[],
): PlanningConflict[] {
  const conflicts: PlanningConflict[] = [];
  const activeSessions = sessions.filter((s) => s.statut !== 'annulee');
  const colabById = new Map(collaborators.map((c) => [c.id, c]));

  // 1. Capacity & PdV simultaneous absence checks per training session
  for (const s of activeSessions) {
    if (s.kind === 'formation') {
      if (s.maxCapacity > 0 && s.collaboratorIds.length > s.maxCapacity) {
        conflicts.push({
          id: `cap-${s.id}`,
          severity: 'warning',
          kind: 'capacity_exceeded',
          message: `${s.moduleTitle} (${s.locality}, ${s.dateDebut}) dépasse la capacité (${s.collaboratorIds.length}/${s.maxCapacity}).`,
          sessionIds: [s.id],
        });
      }

      // Check simultaneous absences on overlapping dates across all sessions
      const pdvCounts = new Map<string, number>();
      for (const id of s.collaboratorIds) {
        const c = colabById.get(id);
        if (!c) continue;
        pdvCounts.set(c.pointDeVente, (pdvCounts.get(c.pointDeVente) ?? 0) + 1);
      }
      for (const [pdv, cnt] of pdvCounts.entries()) {
        if (s.maxSimultaneousPdV > 0 && cnt > s.maxSimultaneousPdV) {
          conflicts.push({
            id: `pdv-${s.id}-${pdv}`,
            severity: 'error',
            kind: 'pdv_continuity_exceeded',
            message: `Continuité Point de vente dépassée à ${pdv} le ${s.dateDebut} : ${cnt} absents simultanés (max ${s.maxSimultaneousPdV}).`,
            sessionIds: [s.id],
          });
        }
      }
    }
  }

  // 2. Pairwise date overlaps (trainer, collaborator, travel vs training)
  for (let i = 0; i < activeSessions.length; i++) {
    for (let j = i + 1; j < activeSessions.length; j++) {
      const a = activeSessions[i];
      const b = activeSessions[j];
      if (!datesOverlap(a.dateDebut, a.dateFin, b.dateDebut, b.dateFin)) continue;

      // Same trainer overlap
      if (
        a.formateur &&
        b.formateur &&
        a.formateur.trim().toLowerCase() === b.formateur.trim().toLowerCase()
      ) {
        if (a.kind === 'trajet' || b.kind === 'trajet') {
          conflicts.push({
            id: `trv-${a.id}-${b.id}`,
            severity: 'error',
            kind: 'travel_overlap',
            message: `Chevauchement trajet / formation pour ${a.formateur} entre ${a.dateDebut} et ${b.dateFin} (${a.locality} / ${b.locality}).`,
            sessionIds: [a.id, b.id],
          });
        } else {
          conflicts.push({
            id: `trn-${a.id}-${b.id}`,
            severity: 'error',
            kind: 'trainer_double_booked',
            message: `Formateur ${a.formateur} déjà mobilisé sur ${a.locality} (${a.moduleTitle}) et ${b.locality} (${b.moduleTitle}) le ${a.dateDebut}.`,
            sessionIds: [a.id, b.id],
          });
        }
      }

      // Same collaborator double-booked across two sessions on overlapping dates
      if (a.kind === 'formation' && b.kind === 'formation') {
        const shared = a.collaboratorIds.filter((id) => b.collaboratorIds.includes(id));
        if (shared.length > 0) {
          const names = shared
            .map((id) => colabById.get(id)?.nomPrenoms || id)
            .slice(0, 3)
            .join(', ');
          conflicts.push({
            id: `col-${a.id}-${b.id}`,
            severity: 'error',
            kind: 'collaborator_double_booked',
            message: `Doublon de convocation pour ${names} le ${a.dateDebut} (${a.moduleTitle} / ${b.moduleTitle}).`,
            sessionIds: [a.id, b.id],
          });
        }
      }
    }
  }

  return conflicts;
}

export function createSampleRegionalSeed(year: number): {
  collaborators: RegionalCollaborator[];
  sessions: RegionalPlannedSession[];
} {
  const sampleColabs: RegionalCollaborator[] = [
    {
      id: 'reg-c-1',
      matricule: '208101',
      nomPrenoms: 'RAKOTOZAFY Jean Luc',
      fonction: 'Responsable Yas Store',
      locality: 'Toamasina',
      zone: MADAGASCAR_LOCALITY_META.Toamasina.zone,
      pointDeVente: 'Yas Store Toamasina Bazary Be',
      besoinsFormations: ['Équipier de première intervention', 'Évacuation incendie'],
      formationsObligatoires: ['Équipier de première intervention'],
      formationsEffectuees: ['Mécanisme et gestion des griefs et doléances'],
      statutDisponibilite: 'Disponible',
      maxAbsentsPdV: 1,
    },
    {
      id: 'reg-c-2',
      matricule: '208102',
      nomPrenoms: 'RASOAMANANA Fanja',
      fonction: 'Conseiller Clientèle Yas Store',
      locality: 'Toamasina',
      zone: MADAGASCAR_LOCALITY_META.Toamasina.zone,
      pointDeVente: 'Yas Store Toamasina Bazary Be',
      besoinsFormations: ['Équipier de première intervention', 'Évaluation des risques'],
      formationsObligatoires: ['Équipier de première intervention'],
      formationsEffectuees: [],
      statutDisponibilite: 'Disponible',
      maxAbsentsPdV: 1,
    },
    {
      id: 'reg-c-3',
      matricule: '215044',
      nomPrenoms: 'ANDRIAMBELO Hery',
      fonction: 'Technicien Maintenance Pylône',
      locality: 'Mahajanga',
      zone: MADAGASCAR_LOCALITY_META.Mahajanga.zone,
      pointDeVente: 'Base Technique Mahajanga',
      besoinsFormations: ['Travail en hauteur et protection contre les chutes', 'Opération et sauvetage en hauteur'],
      formationsObligatoires: ['Travail en hauteur et protection contre les chutes'],
      formationsEffectuees: [],
      statutDisponibilite: 'Disponible',
      maxAbsentsPdV: 1,
    },
    {
      id: 'reg-c-4',
      matricule: '219320',
      nomPrenoms: 'RANDRIANASOLO Miora',
      fonction: 'Responsable Yas Store',
      locality: 'Antsirabe',
      zone: MADAGASCAR_LOCALITY_META.Antsirabe.zone,
      pointDeVente: 'Yas Store Antsirabe Centre',
      besoinsFormations: ['Évaluation des risques', 'Évacuation incendie'],
      formationsObligatoires: ['Évaluation des risques'],
      formationsEffectuees: [],
      statutDisponibilite: 'Disponible',
      maxAbsentsPdV: 1,
    },
    {
      id: 'reg-c-5',
      matricule: '221088',
      nomPrenoms: 'TSIRESY Alain',
      fonction: 'Conseiller Clientèle Yas Store',
      locality: 'Toliara',
      zone: MADAGASCAR_LOCALITY_META.Toliara.zone,
      pointDeVente: 'Yas Store Toliara',
      besoinsFormations: ['Équipier de première intervention'],
      formationsObligatoires: ['Équipier de première intervention'],
      formationsEffectuees: [],
      statutDisponibilite: 'Disponible',
      maxAbsentsPdV: 1,
    },
  ];

  const route = generateOptimizedAnnualRoute(sampleColabs, {
    year,
    maxCapacityPerSession: 15,
    maxSimultaneousAbsentsPerPdv: 1,
    defaultFormateur: 'RAKOTOARISON Rico',
  });

  return {
    collaborators: sampleColabs,
    sessions: route.sessions,
  };
}

export { MADAGASCAR_LOCALITIES_47 };
