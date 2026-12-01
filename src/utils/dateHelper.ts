import syllabusJson from '../data/syllabusData.json';
import { ParticipantAttendance, SyllabusItem, TrainingReport } from '../types/report';
import {
  applyCourseEvaluationRuleToReport,
  formatScoreWithMax,
  getCourseEvaluationRule,
  normalizeForComparison,
  resolveEvaluationRowForScores,
} from './evaluationHelper';
import {
  calculateGlobalSatisfactionRate,
  reconcileImportedSatisfactionWithAttendance,
  syncSatisfactionRowsFromAttendance,
} from './satisfactionSync';

export type PresenceStatus = 'Présent' | 'Présente' | 'Absent' | 'Absente';

export const FRENCH_MONTHS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];

const MONTH_NAME_TO_INDEX: Record<string, number> = {
  janvier: 0,
  janv: 0,
  février: 1,
  fevrier: 1,
  févr: 1,
  fevr: 1,
  mars: 2,
  avril: 3,
  avr: 3,
  mai: 4,
  juin: 5,
  juillet: 6,
  juil: 6,
  août: 7,
  aout: 7,
  septembre: 8,
  sept: 8,
  octobre: 9,
  oct: 9,
  novembre: 10,
  nov: 10,
  décembre: 11,
  decembre: 11,
  déc: 11,
  dec: 11,
};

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
 * Formats a day-of-month number in standard French ("1er" for 1, otherwise the number)
 */
export function formatFrenchDayNumber(day: number): string {
  return day === 1 ? '1er' : String(day);
}

/**
 * Parses an ISO "YYYY-MM-DD" string into a local Date at 12:00 (avoids UTC midnight timezone shifts)
 */
export function parseIsoDateLocal(iso?: string): Date | null {
  if (!iso || typeof iso !== 'string') return null;
  const match = iso.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!match) return null;
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10) - 1;
  const day = parseInt(match[3], 10);
  const d = new Date(year, month, day, 12, 0, 0);
  if (
    isNaN(d.getTime()) ||
    d.getFullYear() !== year ||
    d.getMonth() !== month ||
    d.getDate() !== day
  ) {
    return null;
  }
  return d;
}

/**
 * Formats a local Date into ISO "YYYY-MM-DD"
 */
export function formatIsoDateLocal(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Formats a local Date into full "DD/MM/YYYY" for the Fiche de Présence table column header
 */
export function formatShortColumnDate(date: Date): string {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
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
 * Adds N calendar days to an ISO "YYYY-MM-DD" string
 */
export function addDaysToIso(iso: string, days: number): string {
  const parsed = parseIsoDateLocal(iso);
  if (!parsed) return iso;
  const next = new Date(parsed.getTime());
  next.setDate(next.getDate() + days);
  return formatIsoDateLocal(next);
}

/**
 * Determines the number of session days (1 or 2+) from a module duration string.
 * Examples:
 * - "1 jour", "1 jour (8 heures)", "Demi-journée (4 heures)", "2 heures", "8 heures" -> 1
 * - "2 jours (14 heures minimum)", "16 heures (2 jours)" -> 2
 */
export function getSessionDaysCount(duree?: string): number {
  if (!duree) return 1;
  const lower = duree.toLowerCase().trim();
  if (!lower) return 1;

  const daysMatch = lower.match(/(\d+)\s*(?:jours?|j\b)/);
  if (daysMatch) {
    const n = parseInt(daysMatch[1], 10);
    if (!isNaN(n) && n >= 1) {
      return Math.min(5, n);
    }
  }

  if (/demi[- ]?journ[eé]e/.test(lower)) {
    return 1;
  }

  const hoursMatch = lower.match(/(\d+(?:[.,]\d+)?)\s*(?:heures?|h\b)/);
  if (hoursMatch) {
    const h = parseFloat(hoursMatch[1].replace(',', '.'));
    if (!isNaN(h)) {
      return h > 10 ? 2 : 1;
    }
  }

  return 1;
}

/**
 * Formats a start (and optional end) ISO date into clean French report prose:
 * - 1 day: "15 octobre 2026"
 * - 2 consecutive days same month: "15 et 16 octobre 2026"
 * - 2 consecutive days across months: "30 novembre et 1er décembre 2026"
 * - Multi-day range: "Du 15 au 18 octobre 2026"
 */
export function formatFrenchSessionDates(startIso: string, endIso?: string): string {
  const start = parseIsoDateLocal(startIso);
  if (!start) return startIso || '';

  const end = endIso ? parseIsoDateLocal(endIso) : start;
  if (!end || formatIsoDateLocal(end) <= formatIsoDateLocal(start)) {
    return `${formatFrenchDayNumber(start.getDate())} ${FRENCH_MONTHS[start.getMonth()]} ${start.getFullYear()}`;
  }

  const diffDays = Math.round((end.getTime() - start.getTime()) / 86_400_000);
  const startDay = formatFrenchDayNumber(start.getDate());
  const endDay = formatFrenchDayNumber(end.getDate());
  const startMonth = FRENCH_MONTHS[start.getMonth()];
  const endMonth = FRENCH_MONTHS[end.getMonth()];
  const startYear = start.getFullYear();
  const endYear = end.getFullYear();

  if (startYear === endYear && start.getMonth() === end.getMonth()) {
    if (diffDays <= 2) {
      return `${startDay} et ${endDay} ${startMonth} ${startYear}`;
    }
    return `Du ${startDay} au ${endDay} ${startMonth} ${startYear}`;
  }

  if (startYear === endYear) {
    if (diffDays === 1) {
      return `${startDay} ${startMonth} et ${endDay} ${endMonth} ${startYear}`;
    }
    return `Du ${startDay} ${startMonth} au ${endDay} ${endMonth} ${startYear}`;
  }

  return `${startDay} ${startMonth} ${startYear} et ${endDay} ${endMonth} ${endYear}`;
}

/**
 * Builds the array of full "DD/MM/YYYY" attendance column headers from session dates & duration
 */
export function buildAttendanceDatesList(
  startIso: string,
  endIso?: string,
  daysCount?: number
): string[] {
  const start = parseIsoDateLocal(startIso);
  const end = endIso ? parseIsoDateLocal(endIso) : null;
  const d1Str = start ? formatShortColumnDate(start) : '15/10/2026';

  if (daysCount === 1) {
    return [d1Str];
  }

  let d2Str = '16/10/2026';
  if (end && formatIsoDateLocal(end) > (start ? formatIsoDateLocal(start) : '')) {
    d2Str = formatShortColumnDate(end);
  } else if (start) {
    const nextDay = new Date(start.getTime());
    nextDay.setDate(nextDay.getDate() + 1);
    d2Str = formatShortColumnDate(nextDay);
  }

  return [d1Str, d2Str];
}

/**
 * Resolves the effective attendance date columns for a report.
 */
export function resolveEffectiveAttendanceColumns(report: TrainingReport): string[] {
  const daysCount = getSessionDaysCount(report.duree);
  const { dateDebut, dateFin } = resolveReportSessionDates(report);

  if (daysCount === 1) {
    const start = parseIsoDateLocal(dateDebut);
    const d1Str = start ? formatShortColumnDate(start) : '15/10/2026';
    return [d1Str];
  }

  return buildAttendanceDatesList(dateDebut, dateFin, daysCount);
}

/**
 * Synchronizes participant attendance maps when the session dates change (e.g. 1 day <-> 2 days or new date)
 */
export function syncParticipantsAttendanceDates(
  participants: ParticipantAttendance[],
  oldDates: string[],
  newDates: string[]
): ParticipantAttendance[] {
  return participants.map((p) => {
    const nextAssiduite: Record<string, string> = {};
    newDates.forEach((newCol, idx) => {
      const matchedVal = getParticipantAttendanceValue(p.assiduite, newCol);
      if (matchedVal !== undefined) {
        nextAssiduite[newCol] = normalizePresenceLabel(matchedVal);
      } else if (oldDates[idx] && p.assiduite && p.assiduite[oldDates[idx]] !== undefined) {
        nextAssiduite[newCol] = normalizePresenceLabel(p.assiduite[oldDates[idx]]);
      } else if (oldDates[0] && p.assiduite && p.assiduite[oldDates[0]] !== undefined) {
        nextAssiduite[newCol] = normalizePresenceLabel(p.assiduite[oldDates[0]]);
      } else {
        nextAssiduite[newCol] = 'Présent';
      }
    });
    return {
      ...p,
      assiduite: nextAssiduite,
    };
  });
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

/**
 * Adjusts the Fiche de Présence participant rows to match target present and absent counts,
 * preserving existing Excel-imported participants first and appending or trimming rows as needed.
 */
export function adjustParticipantsByCounts(
  participants: ParticipantAttendance[],
  datesList: string[],
  targetPresentCount: number,
  targetAbsentCount: number
): ParticipantAttendance[] {
  const safePresentTarget = Math.max(0, Math.floor(targetPresentCount));
  const safeAbsentTarget = Math.max(0, Math.floor(targetAbsentCount));
  const effectiveDates =
    datesList && datesList.length > 0 ? datesList : ['Présence'];

  const safeList = participants || [];
  const currentPresent = safeList.filter((p) =>
    isParticipantPresent(p, effectiveDates)
  );
  const currentAbsent = safeList.filter(
    (p) => !isParticipantPresent(p, effectiveDates)
  );

  const usedNames = new Set(
    safeList.map((p) => (p.nom || '').trim().toLowerCase())
  );

  // 1. Adjust present participants
  let nextPresent: ParticipantAttendance[];
  if (safePresentTarget <= currentPresent.length) {
    nextPresent = currentPresent.slice(0, safePresentTarget);
  } else {
    nextPresent = [...currentPresent];
    let counter = currentPresent.length + 1;
    while (nextPresent.length < safePresentTarget) {
      let candidateName = `Participant ${counter}`;
      while (usedNames.has(candidateName.toLowerCase())) {
        counter++;
        candidateName = `Participant ${counter}`;
      }
      usedNames.add(candidateName.toLowerCase());
      const assiduite: Record<string, string> = {};
      effectiveDates.forEach((d) => {
        assiduite[d] = 'Présent';
      });
      nextPresent.push({
        matricule: '-',
        nom: candidateName,
        fonction: '-',
        assiduite,
      });
      counter++;
    }
  }

  // 2. Adjust absent participants
  let nextAbsent: ParticipantAttendance[];
  if (safeAbsentTarget <= currentAbsent.length) {
    nextAbsent = currentAbsent.slice(0, safeAbsentTarget);
  } else {
    nextAbsent = [...currentAbsent];
    let counter = currentAbsent.length + 1;
    while (nextAbsent.length < safeAbsentTarget) {
      let candidateName = `Participant absent ${counter}`;
      while (usedNames.has(candidateName.toLowerCase())) {
        counter++;
        candidateName = `Participant absent ${counter}`;
      }
      usedNames.add(candidateName.toLowerCase());
      const assiduite: Record<string, string> = {};
      effectiveDates.forEach((d) => {
        assiduite[d] = 'Absent';
      });
      nextAbsent.push({
        matricule: '-',
        nom: candidateName,
        fonction: '-',
        assiduite,
      });
      counter++;
    }
  }

  return [...nextPresent, ...nextAbsent];
}

/**
 * Checks whether an attendance summary sentence was auto-generated (safe to keep in sync)
 */
export function isAutoGeneratedAttendanceSummary(remarque?: string): boolean {
  if (!remarque || !remarque.trim()) return true;
  const trimmed = remarque.trim();
  return (
    trimmed === 'Aucun participant enregistré.' ||
    trimmed.includes('ont assisté') ||
    trimmed.includes('a assisté') ||
    trimmed.includes('participant(s) présent(s)') ||
    /\d+\s+participants?\s+présents?\s+et\s+\d+\s+participants?\s+absents?/i.test(
      trimmed
    )
  );
}

/**
 * Builds the attendance summary sentence for Section 2 with proper singular (<= 1) / plural (> 1) agreement
 */
export function buildSessionAttendanceSummary(
  participants: ParticipantAttendance[],
  datesList: string[]
): string {
  const total = participants.length;
  if (total === 0) return 'Aucun participant enregistré.';

  const datesCount = datesList.length || 1;
  const { presentCount, absentCount } = getParticipantAttendanceCounts(
    participants,
    datesList
  );

  if (absentCount === 0) {
    const joursLabel = datesCount > 1 ? `aux ${datesCount} journées` : 'à la journée';
    if (total === 1) {
      return `Le participant a assisté ${joursLabel} de formation.`;
    }
    return `Les ${total} participants ont assisté ${joursLabel} de formation.`;
  }

  const presentLabel =
    presentCount > 1
      ? `${presentCount} participants présents`
      : `${presentCount} participant présent`;
  const absentLabel =
    absentCount > 1
      ? `${absentCount} participants absents`
      : `${absentCount} participant absent`;
  const totalLabel =
    total > 1 ? `${total} participants inscrits` : `${total} participant inscrit`;

  return `${presentLabel} et ${absentLabel} sur un total de ${totalLabel}.`;
}

/**
 * Returns an updated TrainingReport after changing the present or absent participant count
 */
export function updateReportWithAttendanceCounts(
  report: TrainingReport,
  nextPresentCount: number,
  nextAbsentCount: number
): TrainingReport {
  const effectiveDates = resolveEffectiveAttendanceColumns(report);

  const nextParticipants = adjustParticipantsByCounts(
    report.participants,
    effectiveDates,
    nextPresentCount,
    nextAbsentCount
  );

  const isAutoRemarque = isAutoGeneratedAttendanceSummary(report.remarqueAssiduite);

  const nextSatisfactionRows = syncSatisfactionRowsFromAttendance(
    nextParticipants,
    report.satisfactionRows || []
  );

  return {
    ...report,
    participants: nextParticipants,
    nombreParticipants: nextParticipants.length,
    satisfactionRows: nextSatisfactionRows,
    tauxSatisfactionGlobal: calculateGlobalSatisfactionRate(
      nextSatisfactionRows,
      nextSatisfactionRows.length === 0 ? 0 : report.tauxSatisfactionGlobal
    ),
    remarqueAssiduite: isAutoRemarque
      ? buildSessionAttendanceSummary(nextParticipants, effectiveDates)
      : report.remarqueAssiduite,
  };
}

/**
 * Parses a French human-readable session date string (like "15 et 16 octobre 2026" or "15 octobre 2026")
 * into ISO start/end strings
 */
export function parseFrenchDatesString(
  datesStr?: string,
  duree?: string
): { dateDebut: string; dateFin: string } {
  const daysCount = getSessionDaysCount(duree);
  const fallbackStart = formatIsoDateLocal(new Date());
  const fallbackEnd =
    daysCount > 1 ? addDaysToIso(fallbackStart, daysCount - 1) : fallbackStart;

  if (!datesStr || !datesStr.trim()) {
    return { dateDebut: fallbackStart, dateFin: fallbackEnd };
  }

  const clean = datesStr.trim().toLowerCase().replace(/\b1er\b/g, '1');

  // 1. Numeric DD/MM/YYYY format (single or range)
  const numericMatches = Array.from(
    clean.matchAll(/(\d{1,2})\/(\d{1,2})\/(\d{4})/g)
  );
  if (numericMatches.length >= 1) {
    const first = numericMatches[0];
    const d1 = new Date(
      parseInt(first[3], 10),
      parseInt(first[2], 10) - 1,
      parseInt(first[1], 10),
      12,
      0,
      0
    );
    if (!isNaN(d1.getTime())) {
      const startIso = formatIsoDateLocal(d1);
      if (numericMatches.length >= 2) {
        const second = numericMatches[1];
        const d2 = new Date(
          parseInt(second[3], 10),
          parseInt(second[2], 10) - 1,
          parseInt(second[1], 10),
          12,
          0,
          0
        );
        if (!isNaN(d2.getTime()) && d2 >= d1) {
          return { dateDebut: startIso, dateFin: formatIsoDateLocal(d2) };
        }
      }
      return {
        dateDebut: startIso,
        dateFin: daysCount > 1 ? addDaysToIso(startIso, daysCount - 1) : startIso,
      };
    }
  }

  // 2. French month names: e.g. "30 novembre et 1 décembre 2026" or "15 et 16 octobre 2026" or "15 octobre 2026"
  const crossMonthMatch = clean.match(
    /(?:du\s+)?(\d{1,2})\s+([a-zéû]+)(?:\s+(\d{4}))?\s*(?:et|au|-|–)\s*(\d{1,2})\s+([a-zéû]+)\s+(\d{4})/
  );
  if (crossMonthMatch) {
    const d1Num = parseInt(crossMonthMatch[1], 10);
    const m1Idx = MONTH_NAME_TO_INDEX[crossMonthMatch[2]];
    const y2Num = parseInt(crossMonthMatch[6], 10);
    const y1Num = crossMonthMatch[3] ? parseInt(crossMonthMatch[3], 10) : y2Num;
    const d2Num = parseInt(crossMonthMatch[4], 10);
    const m2Idx = MONTH_NAME_TO_INDEX[crossMonthMatch[5]];
    if (m1Idx !== undefined && m2Idx !== undefined) {
      const startD = new Date(y1Num, m1Idx, d1Num, 12, 0, 0);
      const endD = new Date(y2Num, m2Idx, d2Num, 12, 0, 0);
      if (!isNaN(startD.getTime()) && !isNaN(endD.getTime())) {
        return {
          dateDebut: formatIsoDateLocal(startD),
          dateFin: formatIsoDateLocal(endD >= startD ? endD : startD),
        };
      }
    }
  }

  const sameMonthMatch = clean.match(
    /(?:du\s+)?(\d{1,2})(?:\s*(?:et|au|-|–)\s*(\d{1,2}))?\s+([a-zéû]+)\s+(\d{4})/
  );
  if (sameMonthMatch) {
    const d1Num = parseInt(sameMonthMatch[1], 10);
    const d2Num = sameMonthMatch[2] ? parseInt(sameMonthMatch[2], 10) : d1Num;
    const mIdx = MONTH_NAME_TO_INDEX[sameMonthMatch[3]];
    const yNum = parseInt(sameMonthMatch[4], 10);
    if (mIdx !== undefined) {
      const startD = new Date(yNum, mIdx, d1Num, 12, 0, 0);
      const endD = new Date(yNum, mIdx, d2Num, 12, 0, 0);
      if (!isNaN(startD.getTime()) && !isNaN(endD.getTime())) {
        return {
          dateDebut: formatIsoDateLocal(startD),
          dateFin: formatIsoDateLocal(endD >= startD ? endD : startD),
        };
      }
    }
  }

  return { dateDebut: fallbackStart, dateFin: fallbackEnd };
}

/**
 * Resolves reliable dateDebut & dateFin ISO strings from a report
 */
export function resolveReportSessionDates(report: TrainingReport): {
  dateDebut: string;
  dateFin: string;
} {
  const parsedStart = parseIsoDateLocal(report.dateDebut);
  const parsedEnd = parseIsoDateLocal(report.dateFin);
  if (parsedStart) {
    const startIso = formatIsoDateLocal(parsedStart);
    const daysCount = getSessionDaysCount(report.duree);
    if (parsedEnd && formatIsoDateLocal(parsedEnd) >= startIso) {
      return { dateDebut: startIso, dateFin: formatIsoDateLocal(parsedEnd) };
    }
    return {
      dateDebut: startIso,
      dateFin: daysCount > 1 ? addDaysToIso(startIso, daysCount - 1) : startIso,
    };
  }
  return parseFrenchDatesString(report.dates, report.duree);
}

/**
 * Applies new calendar dates (and optional day count) to a TrainingReport,
 * updating dateDebut, dateFin, dates, datesAssiduiteList, participant attendance columns, and summary
 */
export function updateReportWithSessionDates(
  report: TrainingReport,
  nextStartIso: string,
  nextEndIso?: string,
  overrideDaysCount?: number
): TrainingReport {
  const daysCount = overrideDaysCount ?? getSessionDaysCount(report.duree);
  const validStart = parseIsoDateLocal(nextStartIso)
    ? nextStartIso
    : resolveReportSessionDates(report).dateDebut;

  let validEnd: string;
  if (daysCount <= 1) {
    validEnd = validStart;
  } else if (nextEndIso && parseIsoDateLocal(nextEndIso) && nextEndIso >= validStart) {
    validEnd = nextEndIso;
  } else {
    validEnd = addDaysToIso(validStart, daysCount - 1);
  }

  const formattedDates = formatFrenchSessionDates(validStart, validEnd);
  const nextAttendanceDates = buildAttendanceDatesList(validStart, validEnd, daysCount);
  const nextParticipants = syncParticipantsAttendanceDates(
    report.participants,
    report.datesAssiduiteList,
    nextAttendanceDates
  );

  const isAutoRemarque = isAutoGeneratedAttendanceSummary(report.remarqueAssiduite);

  const nextRemarque = isAutoRemarque
    ? buildSessionAttendanceSummary(nextParticipants, nextAttendanceDates)
    : report.remarqueAssiduite;

  const startD = parseIsoDateLocal(validStart);
  const endD = parseIsoDateLocal(validEnd);

  const startFormatted = startD
    ? `${startD.getDate()} ${FRENCH_MONTHS[startD.getMonth()]} ${startD.getFullYear()}`
    : '';
  const endFormatted = endD
    ? `${endD.getDate()} ${FRENCH_MONTHS[endD.getMonth()]} ${endD.getFullYear()}`
    : startFormatted;

  const sessionTheoriqueTitre = startFormatted
    ? `Session théorique – ${startFormatted}`
    : report.sessionTheoriqueTitre;
  const sessionPratiqueTitre = endFormatted
    ? `Session pratique – ${endFormatted}`
    : report.sessionPratiqueTitre;

  return {
    ...report,
    dateDebut: validStart,
    dateFin: validEnd,
    dates: formattedDates,
    datesAssiduiteList: nextAttendanceDates,
    participants: nextParticipants,
    remarqueAssiduite: nextRemarque,
    sessionTheoriqueTitre,
    sessionPratiqueTitre,
  };
}

/**
 * Normalizes a report loaded from localStorage or JSON import so dateDebut, dateFin,
 * and participant attendance labels ("Présent(e)" / "Absent(e)") are always valid
 */
export function normalizeLoadedReport(report: TrainingReport): TrainingReport {
  const { dateDebut, dateFin } = resolveReportSessionDates(report);
  const daysCount = getSessionDaysCount(report.duree);
  const effectiveAttendanceDates = buildAttendanceDatesList(dateDebut, dateFin, daysCount);
  const preNormalizedParticipants = (report.participants || []).map((p) => {
    const cleanAssiduite: Record<string, string> = {};
    Object.entries(p.assiduite || {}).forEach(([k, v]) => {
      cleanAssiduite[k] = normalizePresenceLabel(v);
    });
    return {
      ...p,
      assiduite: cleanAssiduite,
    };
  });
  const normalizedParticipants = syncParticipantsAttendanceDates(
    preNormalizedParticipants,
    report.datesAssiduiteList || [],
    effectiveAttendanceDates
  );

  const normTitle = normalizeForComparison(report.intitule);
  const canonicalIntitule =
    normTitle === 'operation de levage avec cordage'
      ? 'Opération et levage avec cordage'
      : normTitle === 'mecanisme de gestion des griefs/doleances' ||
        normTitle === 'mecanisme et gestion des griefs / doleances' ||
        normTitle === 'mecanisme et gestion de grief/doleance' ||
        normTitle === 'mecanisme et gestion de grief / doleance'
      ? 'Mécanisme et gestion des griefs et doléances'
      : report.intitule;

  const stripSessionNumbering = (title: string | undefined, fallback: string) =>
    (title || '').trim().replace(/^\d+(?:\.\d+)*\.?\s*[-–:]?\s*/, '') || fallback;

  const lookupNorm =
    normalizeForComparison(canonicalIntitule) === 'travail en hauteur'
      ? normalizeForComparison('Travail en hauteur et protection contre les chutes')
      : normalizeForComparison(canonicalIntitule);

  const matchedSyllabus = (syllabusJson as SyllabusItem[]).find(
    (c) => normalizeForComparison(c.Formation) === lookupNorm
  );
  const syllabusHasNoPractical = Boolean(
    matchedSyllabus &&
      (!matchedSyllabus['Programme pratique'] ||
        /non indiqué dans le syllabus|aucune partie pratique|pas de session pratique|pas de partie pratique|sans session pratique/i.test(
          matchedSyllabus['Programme pratique']
        ))
  );
  const hasOnlyLegacySyntheticPractical =
    (report.sessionPratiqueModules || []).length === 1 &&
    report.sessionPratiqueModules[0]?.titre === 'Études de cas et mise en application';

  const normalizedPracticalModules =
    syllabusHasNoPractical && hasOnlyLegacySyntheticPractical
      ? []
      : report.sessionPratiqueModules || [];

  const isLegacyDefaultObjectifs =
    !report.objectifs ||
    !report.objectifs.trim() ||
    report.objectifs.trim().startsWith('Présenter les huit Normes de performance');

  const syncedObjectifs =
    matchedSyllabus && matchedSyllabus.Objectifs && isLegacyDefaultObjectifs
      ? matchedSyllabus.Objectifs
      : report.objectifs;

  const reconciledSatisfactionRows = reconcileImportedSatisfactionWithAttendance(
    report.satisfactionRows || [],
    normalizedParticipants
  ).rows;

  const cleanRemarqueEvaluation =
    report.remarqueEvaluation && /moyenne/i.test(report.remarqueEvaluation)
      ? ''
      : report.remarqueEvaluation || '';

  const normalizedRemarqueAssiduite =
    report.remarqueAssiduite &&
    report.remarqueAssiduite.includes('participant(s) présent(s)')
      ? buildSessionAttendanceSummary(normalizedParticipants, effectiveAttendanceDates)
      : report.remarqueAssiduite;

  const baseNormalized: TrainingReport = {
    ...report,
    intitule: canonicalIntitule,
    objectifs: syncedObjectifs,
    remarqueEvaluation: cleanRemarqueEvaluation,
    remarqueAssiduite: normalizedRemarqueAssiduite,
    sessionTheoriqueTitre: stripSessionNumbering(
      report.sessionTheoriqueTitre,
      'Session théorique'
    ),
    sessionPratiqueTitre: stripSessionNumbering(
      report.sessionPratiqueTitre,
      'Session pratique'
    ),
    sessionPratiqueModules: normalizedPracticalModules,
    dateDebut,
    dateFin,
    datesAssiduiteList: effectiveAttendanceDates,
    participants: normalizedParticipants,
    nombreParticipants: normalizedParticipants.length,
    satisfactionRows: reconciledSatisfactionRows,
  };

  const courseRule = getCourseEvaluationRule(canonicalIntitule);
  const isLegacyGenericScale =
    !report.noteMax ||
    (report.noteMax === 30 &&
      courseRule.noteMax !== 30 &&
      (!report.seuilReussite || report.seuilReussite === '22,5/30'));

  if (isLegacyGenericScale) {
    return applyCourseEvaluationRuleToReport(baseNormalized, canonicalIntitule);
  }

  const activeRule = getCourseEvaluationRule(canonicalIntitule, report.noteMax);
  const normalizedEvaluations = (report.evaluations || []).map((ev) => {
    const formattedInitial =
      formatScoreWithMax(ev.scoreInitial, activeRule.noteMax) ||
      `0/${activeRule.noteMax}`;
    const formattedFinal =
      formatScoreWithMax(ev.scoreFinal, activeRule.noteMax) ||
      `0/${activeRule.noteMax}`;
    return resolveEvaluationRowForScores(
      ev,
      formattedInitial,
      formattedFinal,
      canonicalIntitule,
      activeRule.noteMax
    );
  });

  return {
    ...baseNormalized,
    noteMax: activeRule.noteMax,
    seuilNumerique: activeRule.passThreshold,
    seuilReussite:
      !report.seuilReussite || report.seuilReussite === '22,5/30'
        ? activeRule.seuilReussiteLabel
        : report.seuilReussite,
    evaluations: normalizedEvaluations,
  };
}

/**
 * Builds a clean, filesystem-safe base filename containing the training title and session dates
 */
export function buildReportFileBaseName(report: TrainingReport): string {
  const slugify = (text: string) =>
    text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .toLowerCase();

  const titleSlug = slugify(report.intitule || 'rapport') || 'session';
  const { dateDebut, dateFin } = resolveReportSessionDates(report);
  const rawDates =
    (report.dates || '').trim() || formatFrenchSessionDates(dateDebut, dateFin);
  const datesSlug = slugify(rawDates);

  return datesSlug
    ? `RAPPORT_DE_FORMATION_INTERNE_${titleSlug}_${datesSlug}`
    : `RAPPORT_DE_FORMATION_INTERNE_${titleSlug}`;
}

