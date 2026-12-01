import { ParticipantEntry, computeAbsenteismeRate } from '../data/hse2026Data';

export interface DuplicateSessionGroup {
  key: string;
  moduleCode: string;
  intituleFormation: string;
  dateFormation: string;
  dateFin?: string;
  type: ParticipantEntry['type'];
  lieuDisplay: string;
  participants: number;
  absentCount: number;
  absenteismeRate: number;
  entries: ParticipantEntry[];
}

export interface DuplicateDetectionResult {
  groups: DuplicateSessionGroup[];
  duplicateEntryIds: Set<string>;
  groupByEntryId: Record<string, DuplicateSessionGroup>;
}

export interface DuplicateCandidate {
  moduleCode: string;
  intituleFormation: string;
  dateFormation: string;
  dateFin?: string;
  type: ParticipantEntry['type'];
  lieuFormation?: string;
  participants: number;
  absentCount: number;
}

function normalizeText(raw?: string): string {
  return (raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeDateFin(dateFormation: string, dateFin?: string): string {
  const start = (dateFormation ?? '').trim();
  const end = (dateFin ?? '').trim();
  if (!end || end === start) return '';
  return end;
}

export function buildDuplicateKey(
  entry: Pick<
    ParticipantEntry,
    | 'dateFormation'
    | 'dateFin'
    | 'moduleCode'
    | 'intituleFormation'
    | 'type'
    | 'lieuFormation'
    | 'participants'
    | 'absentCount'
  >,
): string {
  const dateKey = (entry.dateFormation ?? '').trim();
  const dateEndKey = normalizeDateFin(entry.dateFormation, entry.dateFin);
  const modKey = (entry.moduleCode ?? '').trim().toUpperCase();
  const intituleKey = normalizeText(entry.intituleFormation);
  const typeKey = entry.type;
  const lieuKey = normalizeText(entry.lieuFormation);
  const presentsKey = Number.isFinite(entry.participants) ? entry.participants : 0;
  const absentsKey = Number.isFinite(entry.absentCount) ? entry.absentCount : 0;
  const rateKey = computeAbsenteismeRate(presentsKey, absentsKey).toFixed(1);

  return [
    dateKey,
    dateEndKey,
    modKey,
    intituleKey,
    typeKey,
    lieuKey,
    presentsKey,
    absentsKey,
    rateKey,
  ].join('|');
}

export function detectDuplicateSessions(entries: ParticipantEntry[]): DuplicateDetectionResult {
  const buckets = new Map<string, ParticipantEntry[]>();

  for (const entry of entries) {
    const key = buildDuplicateKey(entry);
    const list = buckets.get(key);
    if (list) {
      list.push(entry);
    } else {
      buckets.set(key, [entry]);
    }
  }

  const groups: DuplicateSessionGroup[] = [];
  const duplicateEntryIds = new Set<string>();
  const groupByEntryId: Record<string, DuplicateSessionGroup> = {};

  for (const [key, list] of buckets.entries()) {
    if (list.length < 2) continue;

    const first = list[0];
    const absenteismeRate = computeAbsenteismeRate(first.participants, first.absentCount);
    const group: DuplicateSessionGroup = {
      key,
      moduleCode: first.moduleCode,
      intituleFormation: first.intituleFormation,
      dateFormation: first.dateFormation,
      dateFin: first.dateFin,
      type: first.type,
      lieuDisplay: first.lieuFormation?.trim() || 'Lieu non précisé',
      participants: first.participants,
      absentCount: first.absentCount,
      absenteismeRate,
      entries: list,
    };

    groups.push(group);
    for (const item of list) {
      duplicateEntryIds.add(item.id);
      groupByEntryId[item.id] = group;
    }
  }

  groups.sort((a, b) => b.dateFormation.localeCompare(a.dateFormation));

  return {
    groups,
    duplicateEntryIds,
    groupByEntryId,
  };
}

export function findMatchingExistingSessions(
  entries: ParticipantEntry[],
  candidate: DuplicateCandidate,
): ParticipantEntry[] {
  if (!candidate.dateFormation.trim() || !candidate.moduleCode.trim()) {
    return [];
  }
  const targetKey = buildDuplicateKey(candidate);
  return entries.filter((entry) => buildDuplicateKey(entry) === targetKey);
}
