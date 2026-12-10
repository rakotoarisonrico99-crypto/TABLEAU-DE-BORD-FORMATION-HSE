import { ModuleCode, ParticipantEntry, formatDateFR } from './hse2026Data';
import { CSV_PARTICIPANTS_2026, CsvParticipantRecord } from './participantsCsv2026';
import { expandFonctionAbbreviation } from '../utils/fonctionFormatter';

export interface KnownEmployee {
  matricule: string;
  nomPrenoms: string;
  fonction: string;
}

const employeeMap = new Map<string, KnownEmployee>();
CSV_PARTICIPANTS_2026.forEach((rec) => {
  const mat = rec.matricule.trim();
  const nom = rec.nomPrenoms.trim();
  const key = mat || nom.toLowerCase();
  if (!key) return;
  const existing = employeeMap.get(key);
  const formattedFonction = expandFonctionAbbreviation(rec.fonction);
  if (!existing) {
    employeeMap.set(key, {
      matricule: mat,
      nomPrenoms: nom,
      fonction: formattedFonction,
    });
  } else if (!existing.fonction && formattedFonction) {
    existing.fonction = formattedFonction;
  }
});

export const KNOWN_EMPLOYEES_DIRECTORY: KnownEmployee[] = Array.from(employeeMap.values()).sort(
  (a, b) => a.nomPrenoms.localeCompare(b.nomPrenoms, 'fr'),
);

export function findEmployeeByMatricule(matricule: string): KnownEmployee | undefined {
  const q = matricule.trim().toLowerCase();
  if (!q) return undefined;
  return KNOWN_EMPLOYEES_DIRECTORY.find((e) => e.matricule.toLowerCase() === q);
}

export function findEmployeeByName(nomPrenoms: string): KnownEmployee | undefined {
  const q = nomPrenoms.trim().toLowerCase();
  if (!q) return undefined;
  return KNOWN_EMPLOYEES_DIRECTORY.find((e) => e.nomPrenoms.toLowerCase() === q);
}

function normalizeModuleText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const MODULE_ALIASES_BY_CODE: Record<string, string[]> = {
  OPSH: ['operation et sauvetage en hauteur'],
  TH: ['travail en hauteur'],
  OPLC: ['operation de levage'],
  MGG: ['mecanisme de gestion des griefs', 'mecanismes de gestion des griefs'],
  EVAC: ['evacuation incendie'],
  EVAL: ['evaluation des risques'],
  EPI: ['equipier de premiere intervention'],
  GPW: ['gestes et postures au travail'],
  IGE: ['inspection et gestion des equipements'],
  EXSH: ['exercice - sauvetage en hauteur', 'exercice sauvetage en hauteur'],
};

export function matchesModuleRecord(
  recordModule: string,
  moduleCode: ModuleCode,
  intituleFormation?: string,
): boolean {
  const normRec = normalizeModuleText(recordModule);
  if (!normRec) return false;
  const aliases = MODULE_ALIASES_BY_CODE[String(moduleCode)] ?? [];
  if (aliases.includes(normRec)) return true;
  if (intituleFormation && normalizeModuleText(intituleFormation) === normRec) return true;
  return false;
}

function mapEntryDetailsToRecords(
  entry: ParticipantEntry,
  year: number,
  sessionCode: string,
): CsvParticipantRecord[] {
  if (!entry.participantDetails || entry.participantDetails.length === 0) return [];
  const isMultiDay = Boolean(entry.dateFin && entry.dateFin !== entry.dateFormation);
  const dateDebut = formatDateFR(entry.dateFormation);
  const dateFin = formatDateFR(entry.dateFin || entry.dateFormation);
  const mois = `${year}-${String(entry.moisNum).padStart(2, '0')}`;

  return entry.participantDetails
    .filter((detail) => Boolean(detail.nomPrenoms || detail.matricule || detail.fonction))
    .map((detail) => ({
      idSession: sessionCode,
      mois,
      moisNum: entry.moisNum,
      module: entry.intituleFormation,
      dateDebut,
      dateFin,
      lieu: entry.lieuFormation || '—',
      matricule: detail.matricule || '—',
      nomPrenoms: detail.nomPrenoms || 'Participant renseigné',
      fonction: expandFonctionAbbreviation(detail.fonction) || '—',
      nomDansLeRapport: detail.nomPrenoms || '—',
      presenceJour1: detail.presenceJour1 || detail.statut,
      presenceJour2: detail.presenceJour2 ?? (isMultiDay ? detail.statut : ''),
      statutGlobal: detail.statut,
      matriculeDansLeRapport: detail.matricule || '',
      noteInitiale: detail.noteInitiale,
      noteFinale: detail.noteFinale,
      moyenne: detail.moyenne,
      noteMax: detail.noteMax,
      seuilMinimum: detail.seuilMinimum,
      resultatEvaluation: detail.resultatEvaluation,
      eligibleCertificat: detail.eligibleCertificat,
    }));
}

export function buildCombinedParticipants(
  year: number,
  entries: ParticipantEntry[] = [],
): CsvParticipantRecord[] {
  const customRecords: CsvParticipantRecord[] = [];
  let customSessionSeq = 1;
  let reportSessionSeq = 1;

  // Chronological or reverse-chronological custom additions with nominative rows
  entries.forEach((entry) => {
    if (!entry.participantDetails || entry.participantDetails.length === 0) return;
    let sessionCode: string;
    if (entry.id.startsWith('csv-')) {
      sessionCode = entry.id.slice(4);
    } else if (entry.id.startsWith('report-')) {
      sessionCode = `RAP-${String(reportSessionSeq).padStart(2, '0')}`;
      reportSessionSeq += 1;
    } else {
      sessionCode = `SAJ-${String(customSessionSeq).padStart(2, '0')}`;
      customSessionSeq += 1;
    }
    customRecords.push(...mapEntryDetailsToRecords(entry, year, sessionCode));
  });

  const baseCsv = year === 2026 ? CSV_PARTICIPANTS_2026 : [];
  return [...customRecords, ...baseCsv];
}

export function getParticipantsForEntry(
  entry: ParticipantEntry,
  year: number,
): CsvParticipantRecord[] {
  if (entry.participantDetails && entry.participantDetails.length > 0) {
    const sessionCode = entry.id.startsWith('csv-')
      ? entry.id.slice(4)
      : entry.id.startsWith('report-')
        ? 'RAPPORT'
        : 'Session';
    return mapEntryDetailsToRecords(entry, year, sessionCode);
  }
  if (year === 2026 && entry.id.startsWith('csv-')) {
    const sessionId = entry.id.slice(4);
    return CSV_PARTICIPANTS_2026.filter((r) => r.idSession === sessionId);
  }
  return [];
}

export function getParticipantsForModule(
  moduleCode: ModuleCode,
  intituleFormation: string,
  year: number,
  entries: ParticipantEntry[] = [],
): CsvParticipantRecord[] {
  return buildCombinedParticipants(year, entries).filter((r) =>
    matchesModuleRecord(r.module, moduleCode, intituleFormation),
  );
}

