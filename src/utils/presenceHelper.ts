import { ParticipantAttendance } from '../types/report';

export type PresenceStatus = 'Présent' | 'Présente' | 'Absent' | 'Absente';

/**
 * Normalizes any attendance status string into "Présent", "Présente", "Absent" or "Absente"
 */
export function normalizePresenceLabel(val?: string): PresenceStatus {
  if (!val) return 'Présent';
  const lower = val.trim().toLowerCase();
  if (lower === 'absente') {
    return 'Absente';
  }
  if (
    lower === 'absent' ||
    lower === 'absent(e)' ||
    lower === 'abs' ||
    lower === 'abs.' ||
    lower === 'non' ||
    lower === '0' ||
    lower === 'false' ||
    lower === '-' ||
    lower.startsWith('absent')
  ) {
    return 'Absent';
  }
  if (lower === 'présente' || lower === 'presente') {
    return 'Présente';
  }
  return 'Présent';
}

/**
 * Resolves the attendance value for a given full or legacy short date column key ("DD/MM/YYYY" or "DD/MM")
 */
export function getParticipantAttendanceValue(
  assiduite: Record<string, string> | undefined,
  dateCol: string,
  fallbackCols?: string[]
): string | undefined {
  if (!assiduite) return undefined;
  if (assiduite[dateCol] !== undefined) return assiduite[dateCol];
  const shortMatch = dateCol.match(/^(\d{2}\/\d{2})\/\d{4}$/);
  if (shortMatch && assiduite[shortMatch[1]] !== undefined) {
    return assiduite[shortMatch[1]];
  }
  if (/^\d{2}\/\d{2}$/.test(dateCol)) {
    const fullKey = Object.keys(assiduite).find((k) => k.startsWith(`${dateCol}/`));
    if (fullKey && assiduite[fullKey] !== undefined) {
      return assiduite[fullKey];
    }
  }
  if (fallbackCols && fallbackCols.length > 0 && assiduite[fallbackCols[0]] !== undefined) {
    return assiduite[fallbackCols[0]];
  }
  return undefined;
}

/**
 * Determines whether a participant is marked Présent(e) across all session dates
 */
export function isParticipantPresent(
  participant: ParticipantAttendance,
  datesList: string[],
  fallbackDatesList?: string[]
): boolean {
  const assiduite = participant.assiduite || {};
  const keys =
    datesList && datesList.length > 0
      ? datesList
      : Object.keys(assiduite);
  if (keys.length === 0) return true;
  const fallbackKeys =
    fallbackDatesList && fallbackDatesList.length > 0
      ? fallbackDatesList
      : Object.keys(assiduite);
  return keys.every((d) => {
    const raw = getParticipantAttendanceValue(assiduite, d, fallbackKeys);
    const normalized = normalizePresenceLabel(raw);
    return normalized === 'Présent' || normalized === 'Présente';
  });
}

/**
 * Returns the counts of present, absent, and total participants
 */
export function getParticipantAttendanceCounts(
  participants: ParticipantAttendance[],
  datesList: string[],
  fallbackDatesList?: string[]
): { presentCount: number; absentCount: number; total: number } {
  const safeList = participants || [];
  const presentCount = safeList.filter((p) =>
    isParticipantPresent(p, datesList, fallbackDatesList)
  ).length;
  const absentCount = safeList.length - presentCount;
  return {
    presentCount,
    absentCount,
    total: safeList.length,
  };
}
