import {
  ParticipantAttendance,
  SatisfactionParticipant,
  TrainingReport,
} from '../types/report';
import { normalizeForComparison } from './evaluationHelper';

const GENERIC_PARTICIPANT_NAME_RE =
  /^(?:participant|r[eé]pondant|stagiaire|agent|employ[eé]|collaborateur|anonyme|utilisateur|personne|candidat)(?:\s*(?:n[°o]?\s*)?[\w-]+)?$/i;

/**
 * Returns true when a label is empty or a generic placeholder (e.g. "Participant 1", "Anonyme")
 */
export function isGenericParticipantLabel(name?: string): boolean {
  if (!name) return true;
  const trimmed = name.trim();
  if (!trimmed || trimmed === '-') return true;
  if (/^\d+$/.test(trimmed)) return true;
  return GENERIC_PARTICIPANT_NAME_RE.test(trimmed);
}

/**
 * Calculates the global satisfaction percentage (0..100) from satisfaction rows
 */
export function calculateGlobalSatisfactionRate(
  rows: SatisfactionParticipant[],
  fallbackTaux: number = 86
): number {
  if (!rows || rows.length === 0) return fallbackTaux;
  const totalAvg =
    rows.reduce((sum, r) => {
      const rowAvg =
        typeof r.moyenne === 'number' && !isNaN(r.moyenne) && r.moyenne > 0
          ? r.moyenne
          : (r.a + r.b + r.c + r.d + r.e + r.f + r.g) / 7;
      return sum + rowAvg;
    }, 0) / rows.length;
  return Math.round((totalAvg / 4) * 100);
}

/**
 * Creates a default SatisfactionParticipant row for an attendance participant
 */
export function createDefaultSatisfactionRow(
  participant: { matricule?: string; nom?: string },
  idx: number
): SatisfactionParticipant {
  const cleanMat = (participant.matricule || '').trim();
  return {
    participantId: cleanMat && cleanMat !== '-' ? cleanMat : `p-${idx + 1}`,
    nom: participant.nom ?? '',
    a: 3,
    b: 4,
    c: 4,
    d: 3,
    e: 3,
    f: 4,
    g: 4,
    moyenne: 3.57,
    pointsForts: '',
    suggestions: '',
  };
}

function areMatriculesEqual(matA?: string, matB?: string): boolean {
  const a = (matA || '').trim();
  const b = (matB || '').trim();
  if (!a || !b || a === '-' || b === '-') return false;
  if (/^p-\d+$/i.test(a) || /^p-\d+$/i.test(b)) return false;
  if (a.toLowerCase() === b.toLowerCase()) return true;
  if (/^\d+$/.test(a) && /^\d+$/.test(b)) {
    return a.replace(/^0+/, '') === b.replace(/^0+/, '');
  }
  return false;
}

function getSortedNameTokens(name: string): string {
  return normalizeForComparison(name)
    .split(/\s+/)
    .filter((t) => t.length >= 2)
    .sort()
    .join('|');
}

function areNamesMatching(nameA?: string, nameB?: string): boolean {
  if (!nameA || !nameB) return false;
  if (isGenericParticipantLabel(nameA) || isGenericParticipantLabel(nameB)) {
    return false;
  }
  const normA = normalizeForComparison(nameA);
  const normB = normalizeForComparison(nameB);
  if (!normA || !normB) return false;
  if (normA === normB) return true;

  const tokensA = getSortedNameTokens(nameA);
  const tokensB = getSortedNameTokens(nameB);
  return tokensA.includes('|') && tokensA === tokensB;
}

/**
 * Finds the best matching attendance participant index for a given satisfaction row
 */
function findMatchingAttendanceIndex(
  satRow: SatisfactionParticipant,
  satIdx: number,
  participants: ParticipantAttendance[],
  usedParticipantIndices: Set<number>
): number {
  if (!participants || participants.length === 0) return -1;

  // 1. Match by Matricule / Participant ID
  for (let pIdx = 0; pIdx < participants.length; pIdx++) {
    if (usedParticipantIndices.has(pIdx)) continue;
    if (areMatriculesEqual(participants[pIdx].matricule, satRow.participantId)) {
      return pIdx;
    }
  }

  // 2. Match by normalized full name or token set
  for (let pIdx = 0; pIdx < participants.length; pIdx++) {
    if (usedParticipantIndices.has(pIdx)) continue;
    if (areNamesMatching(participants[pIdx].nom, satRow.nom)) {
      return pIdx;
    }
  }

  // 3. Positional fallback when survey row has empty/generic name or matricule as name
  const satNomTrim = (satRow.nom || '').trim();
  const satIdTrim = (satRow.participantId || '').trim();
  const hasPlaceholderOrIdAsName =
    isGenericParticipantLabel(satNomTrim) ||
    (Boolean(satIdTrim) && satNomTrim === satIdTrim);

  if (
    hasPlaceholderOrIdAsName &&
    satIdx < participants.length &&
    !usedParticipantIndices.has(satIdx) &&
    participants[satIdx].nom.trim()
  ) {
    return satIdx;
  }

  return -1;
}

/**
 * Reconciles imported or existing satisfaction rows against the attendance sheet (`participants`),
 * automatically displaying official names from the attendance sheet when rows match by matricule,
 * normalized name, or positional index (for unnamed/anonymous survey rows).
 */
export function reconcileImportedSatisfactionWithAttendance(
  importedRows: SatisfactionParticipant[],
  participants: ParticipantAttendance[]
): { rows: SatisfactionParticipant[]; matchedFromAttendanceCount: number } {
  if (!participants || participants.length === 0) {
    return { rows: importedRows, matchedFromAttendanceCount: 0 };
  }

  const usedParticipantIndices = new Set<number>();
  let matchedFromAttendanceCount = 0;

  const reconciled = importedRows.map((row, idx) => {
    const pIdx = findMatchingAttendanceIndex(
      row,
      idx,
      participants,
      usedParticipantIndices
    );
    if (pIdx === -1) return row;

    usedParticipantIndices.add(pIdx);
    const matched = participants[pIdx];
    const officialNom = (matched.nom || '').trim();
    const officialMat = (matched.matricule || '').trim();

    if (officialNom && officialNom !== (row.nom || '').trim()) {
      matchedFromAttendanceCount++;
    }

    return {
      ...row,
      nom: officialNom || row.nom,
      participantId:
        officialMat && officialMat !== '-' ? officialMat : row.participantId,
    };
  });

  return {
    rows: reconciled,
    matchedFromAttendanceCount,
  };
}

/**
 * Synchronizes the full satisfaction table from the attendance sheet (`participants`),
 * preserving existing survey ratings & comments for matched participants and adding default
 * rows for any newly added attendance participants.
 */
export function syncSatisfactionRowsFromAttendance(
  participants: ParticipantAttendance[],
  currentSatisfaction: SatisfactionParticipant[]
): SatisfactionParticipant[] {
  const safeCurrent = currentSatisfaction || [];
  const usedSatIndices = new Set<number>();
  const matchedByParticipantIdx: Array<SatisfactionParticipant | null> = new Array(
    participants.length
  ).fill(null);

  // Pass 1: Match by Matricule or Name
  participants.forEach((p, pIdx) => {
    const sIdx = safeCurrent.findIndex(
      (s, idx) =>
        !usedSatIndices.has(idx) &&
        (areMatriculesEqual(p.matricule, s.participantId) ||
          areNamesMatching(p.nom, s.nom) ||
          (Boolean(p.nom.trim()) &&
            normalizeForComparison(p.nom) === normalizeForComparison(s.nom)))
    );
    if (sIdx !== -1) {
      usedSatIndices.add(sIdx);
      matchedByParticipantIdx[pIdx] = safeCurrent[sIdx];
    }
  });

  // Pass 2: Match remaining by index when satisfaction row had generic/empty name or synthetic ID
  participants.forEach((p, pIdx) => {
    if (matchedByParticipantIdx[pIdx]) return;
    if (pIdx < safeCurrent.length && !usedSatIndices.has(pIdx)) {
      const cand = safeCurrent[pIdx];
      if (
        isGenericParticipantLabel(cand.nom) ||
        !p.nom.trim() ||
        (safeCurrent.length === participants.length &&
          /^p-\d+$/i.test((cand.participantId || '').trim()))
      ) {
        usedSatIndices.add(pIdx);
        matchedByParticipantIdx[pIdx] = cand;
      }
    }
  });

  return participants.map((p, pIdx) => {
    const existing = matchedByParticipantIdx[pIdx];
    const cleanMat = (p.matricule || '').trim();
    if (existing) {
      return {
        ...existing,
        nom: p.nom,
        participantId:
          cleanMat && cleanMat !== '-'
            ? cleanMat
            : existing.participantId || `p-${pIdx + 1}`,
      };
    }
    return createDefaultSatisfactionRow(p, pIdx);
  });
}

/**
 * Updates satisfaction rows immediately when a participant's name or matricule is edited in Tab 4
 */
export function updateSatisfactionRowsOnAttendanceEdit(
  report: TrainingReport,
  participantIndex: number,
  prevNom: string,
  nextNom: string,
  nextMatricule?: string
): SatisfactionParticipant[] {
  const nextRows = [...(report.satisfactionRows || [])];
  const participant = report.participants[participantIndex];
  const mat = (nextMatricule ?? participant?.matricule ?? '').trim();

  let targetIdx = -1;

  // 1. Match by non-empty previous name
  if (prevNom.trim()) {
    const prevNorm = normalizeForComparison(prevNom);
    targetIdx = nextRows.findIndex(
      (r) => normalizeForComparison(r.nom) === prevNorm
    );
  }

  // 2. Match by matricule
  if (targetIdx === -1 && mat && mat !== '-') {
    targetIdx = nextRows.findIndex((r) => areMatriculesEqual(r.participantId, mat));
  }

  // 3. Match by same index if empty/generic/same-length
  if (targetIdx === -1 && nextRows[participantIndex]) {
    const cand = nextRows[participantIndex];
    if (
      cand.nom === prevNom ||
      isGenericParticipantLabel(cand.nom) ||
      nextRows.length === report.participants.length
    ) {
      targetIdx = participantIndex;
    }
  }

  if (targetIdx !== -1) {
    nextRows[targetIdx] = {
      ...nextRows[targetIdx],
      nom: nextNom,
      participantId:
        mat && mat !== '-'
          ? mat
          : nextRows[targetIdx].participantId || `p-${targetIdx + 1}`,
    };
  } else if (nextRows.length < report.participants.length) {
    while (nextRows.length < report.participants.length) {
      const fillIdx = nextRows.length;
      const pItem =
        fillIdx === participantIndex
          ? { ...participant, nom: nextNom, matricule: mat }
          : report.participants[fillIdx];
      nextRows.push(createDefaultSatisfactionRow(pItem || {}, fillIdx));
    }
  }

  return nextRows;
}

/**
 * Resolves the display name for a satisfaction row in the report preview,
 * falling back to the attendance sheet participant name when needed.
 */
export function resolveSatisfactionRowDisplayName(
  satRow: SatisfactionParticipant,
  idx: number,
  participants: ParticipantAttendance[]
): string {
  const rawNom = (satRow.nom || '').trim();
  const safeParticipants = participants || [];

  if (rawNom && !isGenericParticipantLabel(rawNom)) {
    // Check if the name field accidentally contains a matricule present in the attendance sheet
    const matchedByMat = safeParticipants.find((p) =>
      areMatriculesEqual(p.matricule, rawNom)
    );
    if (matchedByMat && matchedByMat.nom.trim()) {
      return matchedByMat.nom.trim();
    }
    return rawNom;
  }

  // Otherwise resolve from attendance sheet via participantId or index
  const matchedById = safeParticipants.find((p) =>
    areMatriculesEqual(p.matricule, satRow.participantId)
  );
  if (matchedById && matchedById.nom.trim()) {
    return matchedById.nom.trim();
  }

  const byIndex = safeParticipants[idx];
  if (byIndex && byIndex.nom.trim()) {
    return byIndex.nom.trim();
  }

  return rawNom || `Participant ${idx + 1}`;
}

/**
 * Returns true if any non-empty participant name from the attendance sheet is not yet
 * reflected in `satisfactionRows` (or if any satisfaction row has a generic placeholder name
 * that can be populated from the attendance sheet).
 */
export function hasUnsyncedSatisfactionParticipants(
  participants: ParticipantAttendance[],
  satisfactionRows: SatisfactionParticipant[]
): boolean {
  const safeParts = participants || [];
  const safeSat = satisfactionRows || [];
  if (safeParts.length === 0) return false;

  if (safeSat.length !== safeParts.length) return true;

  return safeParts.some((p, idx) => {
    const pNom = (p.nom || '').trim();
    if (!pNom) return false;
    const matchedInSat = safeSat.some(
      (s) =>
        areNamesMatching(pNom, s.nom) ||
        normalizeForComparison(pNom) === normalizeForComparison(s.nom)
    );
    if (!matchedInSat) return true;
    const rowAtIdx = safeSat[idx];
    if (rowAtIdx && isGenericParticipantLabel(rowAtIdx.nom)) return true;
    return false;
  });
}
