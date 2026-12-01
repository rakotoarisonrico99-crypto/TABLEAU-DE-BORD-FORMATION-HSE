import type {
  EvaluationAcquis,
  EvaluationResultStatus,
  TrainingReport,
} from '../types/report.ts';

export interface CourseEvaluationRule {
  courseKey: string;
  displayName: string;
  noteMax: number;
  passThreshold: number;
  /** true means score >= passThreshold (e.g. >= 20/26), false means score > passThreshold (e.g. > 30/40) */
  passInclusive: boolean;
  retestMin: number;
  seuilReussiteLabel: string;
  passConditionText: string;
  retestConditionText: string;
  failConditionText: string;
}

const COURSE_EVALUATION_RULES: CourseEvaluationRule[] = [
  {
    courseKey: 'equipier de premiere intervention',
    displayName: 'Équipier de première intervention',
    noteMax: 40,
    passThreshold: 30,
    passInclusive: false,
    retestMin: 20,
    seuilReussiteLabel: '> 30/40 (75 %)',
    passConditionText:
      'Note initiale > 30 pts (> 75 %, recopiée en finale) ou initiale 20–30 pts avec finale > 30 pts → Certificat délivré',
    retestConditionText:
      'Initiale 20–30 pts + Finale > 30 pts → Acquis ; sinon (≤ 30 pts) → Refaire la formation',
    failConditionText:
      'Note initiale < 20 pts (< 50 %), ou notes initiale et finale entre 20 et 30 pts (50 % – 75 %), ou finale < 20 pts',
  },
  {
    courseKey: 'evaluation des risques',
    displayName: 'Évaluation des risques',
    noteMax: 30,
    passThreshold: 22.5,
    passInclusive: false,
    retestMin: 15,
    seuilReussiteLabel: '> 22,5/30 (75 %)',
    passConditionText:
      'Note initiale > 22,5 pts (> 75 %, recopiée en finale) ou initiale 15–22,5 pts avec finale > 22,5 pts → Certificat délivré',
    retestConditionText:
      'Initiale 15–22,5 pts + Finale > 22,5 pts → Acquis ; sinon (≤ 22,5 pts) → Refaire la formation',
    failConditionText:
      'Note initiale < 15 pts (< 50 %), ou notes initiale et finale entre 15 et 22,5 pts (50 % – 75 %), ou finale < 15 pts',
  },
  {
    courseKey: 'gestes et postures au travail',
    displayName: 'Gestes et postures au travail',
    noteMax: 10,
    passThreshold: 7,
    passInclusive: false,
    retestMin: 5,
    seuilReussiteLabel: '> 7/10 (75 %)',
    passConditionText:
      'Note initiale > 7 pts (> 75 %, recopiée en finale) ou initiale 5–7 pts avec finale > 7 pts → Certificat délivré',
    retestConditionText:
      'Initiale 5–7 pts + Finale > 7 pts → Acquis ; sinon (≤ 7 pts) → Refaire la formation',
    failConditionText:
      'Note initiale < 5 pts (< 50 %), ou notes initiale et finale entre 5 et 7 pts (50 % – 75 %), ou finale < 5 pts',
  },
  {
    courseKey: "inspection et gestion des equipements d'escalade",
    displayName: "Inspection et gestion des équipements d'escalade",
    noteMax: 26,
    passThreshold: 20,
    passInclusive: true,
    retestMin: 13,
    seuilReussiteLabel: '20/26 (> 75 %)',
    passConditionText:
      'Note initiale ≥ 20 pts (> 75 %, recopiée en finale) ou initiale 13–19,5 pts avec finale ≥ 20 pts → Certificat délivré',
    retestConditionText:
      'Initiale 13–19,5 pts + Finale ≥ 20 pts → Acquis ; sinon (< 20 pts) → Refaire la formation',
    failConditionText:
      'Note initiale < 13 pts (< 50 %), ou notes initiale et finale entre 13 et 19,5 pts (50 % – 75 %), ou finale < 13 pts',
  },
  {
    courseKey: 'mecanisme et gestion des griefs et doleances',
    displayName: 'Mécanisme et gestion des griefs et doléances',
    noteMax: 20,
    passThreshold: 15,
    passInclusive: false,
    retestMin: 10,
    seuilReussiteLabel: '> 15/20 (75 %)',
    passConditionText:
      'Note initiale > 15 pts (> 75 %, recopiée en finale) ou initiale 10–15 pts avec finale > 15 pts → Certificat délivré',
    retestConditionText:
      'Initiale 10–15 pts + Finale > 15 pts → Acquis ; sinon (≤ 15 pts) → Refaire la formation',
    failConditionText:
      'Note initiale < 10 pts (< 50 %), ou notes initiale et finale entre 10 et 15 pts (50 % – 75 %), ou finale < 10 pts',
  },
  {
    courseKey: 'operation et levage avec cordage',
    displayName: 'Opération et levage avec cordage',
    noteMax: 40,
    passThreshold: 30,
    passInclusive: false,
    retestMin: 20,
    seuilReussiteLabel: '> 30/40 (75 %)',
    passConditionText:
      'Note initiale > 30 pts (> 75 %, recopiée en finale) ou initiale 20–30 pts avec finale > 30 pts → Certificat délivré',
    retestConditionText:
      'Initiale 20–30 pts + Finale > 30 pts → Acquis ; sinon (≤ 30 pts) → Refaire la formation',
    failConditionText:
      'Note initiale < 20 pts (< 50 %), ou notes initiale et finale entre 20 et 30 pts (50 % – 75 %), ou finale < 20 pts',
  },
  {
    courseKey: 'operation et sauvetage en hauteur',
    displayName: 'Opération et sauvetage en hauteur',
    noteMax: 30,
    passThreshold: 22.5,
    passInclusive: false,
    retestMin: 15,
    seuilReussiteLabel: '> 22,5/30 (75 %)',
    passConditionText:
      'Note initiale > 22,5 pts (> 75 %, recopiée en finale) ou initiale 15–22,5 pts avec finale > 22,5 pts → Certificat délivré',
    retestConditionText:
      'Initiale 15–22,5 pts + Finale > 22,5 pts → Acquis ; sinon (≤ 22,5 pts) → Refaire la formation',
    failConditionText:
      'Note initiale < 15 pts (< 50 %), ou notes initiale et finale entre 15 et 22,5 pts (50 % – 75 %), ou finale < 15 pts',
  },
  {
    courseKey: 'evacuation incendie',
    displayName: 'Évacuation incendie',
    noteMax: 40,
    passThreshold: 30,
    passInclusive: false,
    retestMin: 20,
    seuilReussiteLabel: '> 30/40 (75 %)',
    passConditionText:
      'Note initiale > 30 pts (> 75 %, recopiée en finale) ou initiale 20–30 pts avec finale > 30 pts → Certificat délivré',
    retestConditionText:
      'Initiale 20–30 pts + Finale > 30 pts → Acquis ; sinon (≤ 30 pts) → Refaire la formation',
    failConditionText:
      'Note initiale < 20 pts (< 50 %), ou notes initiale et finale entre 20 et 30 pts (50 % – 75 %), ou finale < 20 pts',
  },
  {
    courseKey: "preparation a l'habilitation electrique h0b0",
    displayName: "Préparation à l'habilitation électrique H0B0",
    noteMax: 30,
    passThreshold: 22.5,
    passInclusive: false,
    retestMin: 15,
    seuilReussiteLabel: '> 22,5/30 (75 %)',
    passConditionText:
      'Note initiale > 22,5 pts (> 75 %, recopiée en finale) ou initiale 15–22,5 pts avec finale > 22,5 pts → Certificat délivré',
    retestConditionText:
      'Initiale 15–22,5 pts + Finale > 22,5 pts → Acquis ; sinon (≤ 22,5 pts) → Refaire la formation',
    failConditionText:
      'Note initiale < 15 pts (< 50 %), ou notes initiale et finale entre 15 et 22,5 pts (50 % – 75 %), ou finale < 15 pts',
  },
  {
    courseKey: 'travail en hauteur et protection contre les chutes',
    displayName: 'Travail en hauteur et protection contre les chutes',
    noteMax: 30,
    passThreshold: 22.5,
    passInclusive: false,
    retestMin: 15,
    seuilReussiteLabel: '> 22,5/30 (75 %)',
    passConditionText:
      'Note initiale > 22,5 pts (> 75 %, recopiée en finale) ou initiale 15–22,5 pts avec finale > 22,5 pts → Certificat délivré',
    retestConditionText:
      'Initiale 15–22,5 pts + Finale > 22,5 pts → Acquis ; sinon (≤ 22,5 pts) → Refaire la formation',
    failConditionText:
      'Note initiale < 15 pts (< 50 %), ou notes initiale et finale entre 15 et 22,5 pts (50 % – 75 %), ou finale < 15 pts',
  },
];

/**
 * Normalizes strings for accent-insensitive comparison
 */
export function normalizeForComparison(str?: string): string {
  return (str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u2018\u2019]/g, "'")
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Formats a number in French decimal style (e.g. 22.5 -> "22,5", 30 -> "30")
 */
export function formatFrenchNumber(n: number): string {
  return Number.isInteger(n) ? String(n) : String(n).replace('.', ',');
}

/**
 * Builds a dynamic CourseEvaluationRule for any custom noteMax
 */
export function buildRuleForNoteMax(
  noteMax: number,
  courseTitle?: string
): CourseEvaluationRule {
  const safeMax = Number.isFinite(noteMax) && noteMax > 0 ? noteMax : 30;

  if (safeMax === 26) {
    return {
      courseKey: normalizeForComparison(courseTitle),
      displayName: courseTitle || 'Formation',
      noteMax: 26,
      passThreshold: 20,
      passInclusive: true,
      retestMin: 13,
      seuilReussiteLabel: '20/26 (> 75 %)',
      passConditionText:
        'Note initiale ≥ 20 pts (> 75 %, recopiée en finale) ou initiale 13–19,5 pts avec finale ≥ 20 pts → Certificat délivré',
      retestConditionText:
        'Initiale 13–19,5 pts + Finale ≥ 20 pts → Acquis ; sinon (< 20 pts) → Refaire la formation',
      failConditionText:
        'Note initiale < 13 pts (< 50 %), ou notes initiale et finale entre 13 et 19,5 pts (50 % – 75 %), ou finale < 13 pts',
    };
  }

  if (safeMax === 10) {
    return {
      courseKey: normalizeForComparison(courseTitle),
      displayName: courseTitle || 'Formation',
      noteMax: 10,
      passThreshold: 7,
      passInclusive: false,
      retestMin: 5,
      seuilReussiteLabel: '> 7/10 (75 %)',
      passConditionText:
        'Note initiale > 7 pts (> 75 %, recopiée en finale) ou initiale 5–7 pts avec finale > 7 pts → Certificat délivré',
      retestConditionText:
        'Initiale 5–7 pts + Finale > 7 pts → Acquis ; sinon (≤ 7 pts) → Refaire la formation',
      failConditionText:
        'Note initiale < 5 pts (< 50 %), ou notes initiale et finale entre 5 et 7 pts (50 % – 75 %), ou finale < 5 pts',
    };
  }

  const passThreshold = Math.round(safeMax * 0.75 * 10) / 10;
  const retestMin = Math.round(safeMax * 0.5 * 10) / 10;
  const passStr = formatFrenchNumber(passThreshold);
  const retestStr = formatFrenchNumber(retestMin);

  return {
    courseKey: normalizeForComparison(courseTitle),
    displayName: courseTitle || 'Formation',
    noteMax: safeMax,
    passThreshold,
    passInclusive: false,
    retestMin,
    seuilReussiteLabel: `> ${passStr}/${safeMax} (75 %)`,
    passConditionText: `Note initiale > ${passStr} pts (> 75 %, recopiée en finale) ou initiale ${retestStr}–${passStr} pts avec finale > ${passStr} pts → Certificat délivré`,
    retestConditionText: `Initiale ${retestStr}–${passStr} pts + Finale > ${passStr} pts → Acquis ; sinon (≤ ${passStr} pts) → Refaire la formation`,
    failConditionText: `Note initiale < ${retestStr} pts (< 50 %), ou notes initiale et finale entre ${retestStr} et ${passStr} pts (50 % – 75 %), ou finale < ${retestStr} pts`,
  };
}

/**
 * Resolves the active evaluation rule for a training module (and optional custom noteMax override)
 */
export function getCourseEvaluationRule(
  courseTitle?: string,
  overrideNoteMax?: number
): CourseEvaluationRule {
  const norm = normalizeForComparison(courseTitle);
  const matched = COURSE_EVALUATION_RULES.find(
    (r) =>
      r.courseKey === norm ||
      (norm.includes('escalade') && r.courseKey.includes('escalade')) ||
      (norm.includes('grief') && r.courseKey.includes('grief')) ||
      (norm.includes('levage') && r.courseKey.includes('levage')) ||
      (norm.includes('sauvetage') && r.courseKey.includes('sauvetage')) ||
      (norm.includes('incendie') &&
        !norm.includes('equipier') &&
        r.courseKey === 'evacuation incendie') ||
      (norm.includes('equipier') && r.courseKey.includes('equipier')) ||
      (norm.includes('gestes et postures') &&
        r.courseKey.includes('gestes et postures')) ||
      (norm.includes('evaluation des risques') &&
        r.courseKey.includes('evaluation des risques')) ||
      (norm.includes('travail en hauteur') &&
        !norm.includes('sauvetage') &&
        r.courseKey.startsWith('travail en hauteur'))
  );

  if (matched) {
    if (
      typeof overrideNoteMax === 'number' &&
      overrideNoteMax > 0 &&
      overrideNoteMax !== matched.noteMax
    ) {
      return buildRuleForNoteMax(overrideNoteMax, courseTitle);
    }
    return matched;
  }

  return buildRuleForNoteMax(overrideNoteMax || 30, courseTitle);
}

/**
 * Extracts a numeric score from strings like "32", "32/40", "22,5", "22.5/30"
 */
export function parseNumericEvaluationScore(rawScore?: string): number | null {
  if (!rawScore) return null;
  const numeratorPart = String(rawScore).split('/')[0].replace(',', '.').trim();
  if (!numeratorPart) return null;
  const val = parseFloat(numeratorPart);
  return Number.isFinite(val) ? val : null;
}

/**
 * Returns true if the score exceeds the 75% pass threshold (or >= threshold for inclusive scales like 20/26)
 */
export function isScoreAbovePass(
  rawScore?: string | number,
  courseTitle?: string,
  noteMaxOverride?: number
): boolean {
  if (rawScore === undefined || rawScore === '') {
    return false;
  }
  const rule = getCourseEvaluationRule(courseTitle, noteMaxOverride);
  const num =
    typeof rawScore === 'number'
      ? rawScore
      : parseNumericEvaluationScore(rawScore);

  if (num === null || isNaN(num)) {
    return false;
  }
  return rule.passInclusive
    ? num >= rule.passThreshold
    : num > rule.passThreshold;
}

/**
 * Returns true if the initial evaluation score is strictly below 50% of noteMax
 */
export function isInitialScoreBelowHalf(
  rawInitialScore?: string | number,
  courseTitle?: string,
  noteMaxOverride?: number
): boolean {
  if (rawInitialScore === undefined || rawInitialScore === '') {
    return false;
  }
  const rule = getCourseEvaluationRule(courseTitle, noteMaxOverride);
  const numericInitial =
    typeof rawInitialScore === 'number'
      ? rawInitialScore
      : parseNumericEvaluationScore(rawInitialScore);

  return (
    numericInitial !== null &&
    !isNaN(numericInitial) &&
    numericInitial < rule.retestMin
  );
}

/**
 * Evaluates participant scores according to the 4 training rules:
 * 1. Initial < 50% -> 'Refaire la formation'
 * 2. Initial in [50%, 75%] and Final in [50%, 75%] (or < 50%) -> 'Refaire la formation'
 * 3. Initial in [50%, 75%] and Final > 75% -> 'Acquis'
 * 4. Initial > 75% -> 'Acquis' (and copies initial score into final score)
 */
export function evaluateScoreStatus(
  rawFinalScore: string | number,
  courseTitle?: string,
  noteMaxOverride?: number,
  _isSecondReevaluation: boolean = false,
  rawInitialScore?: string | number
): EvaluationResultStatus {
  const hasInitial =
    rawInitialScore !== undefined &&
    rawInitialScore !== '' &&
    parseNumericEvaluationScore(String(rawInitialScore)) !== null;

  if (hasInitial) {
    if (isScoreAbovePass(rawInitialScore, courseTitle, noteMaxOverride)) {
      return 'Acquis';
    }
    if (isInitialScoreBelowHalf(rawInitialScore, courseTitle, noteMaxOverride)) {
      return 'Refaire la formation';
    }
    if (isScoreAbovePass(rawFinalScore, courseTitle, noteMaxOverride)) {
      return 'Acquis';
    }
    return 'Refaire la formation';
  }

  const numericScore =
    typeof rawFinalScore === 'number'
      ? rawFinalScore
      : parseNumericEvaluationScore(rawFinalScore);

  if (numericScore === null || isNaN(numericScore)) {
    return 'Acquis';
  }

  return isScoreAbovePass(numericScore, courseTitle, noteMaxOverride)
    ? 'Acquis'
    : 'Refaire la formation';
}

const AUTO_OBSERVATION_VALUES = new Set([
  '',
  'aucune observation particulière.',
  'aucune observation particulière',
  'certificat délivré',
  'certificat délivré.',
  'repasser le test',
  'repasser le test de validation.',
  'test de validation à repasser.',
  'test à repasser',
  'refaire la formation',
  'refaire la formation complète.',
  'formation à refaire.',
  'formation à refaire (note initiale inférieure à 50 %).',
  'formation à refaire (note inférieure au seuil après une seconde réévaluation).',
  'à refaire',
]);

/**
 * Returns the default observation associated with an evaluation status
 */
export function getDefaultObservationForResult(
  status: EvaluationResultStatus,
  _isSecondReevaluation: boolean = false,
  isInitialBelowHalf: boolean = false
): string {
  switch (status) {
    case 'Acquis':
      return 'Certificat délivré.';
    case 'Repasser le test':
      return 'Test de validation à repasser.';
    case 'Refaire la formation':
      if (isInitialBelowHalf) {
        return 'Formation à refaire (note initiale inférieure à 50 %).';
      }
      return 'Formation à refaire.';
    default:
      return 'Aucune observation particulière.';
  }
}

/**
 * Updates an observation if the existing one is empty or auto-generated, while preserving custom trainer remarks
 */
export function syncObservationForResult(
  currentObservation: string | undefined,
  nextResult: EvaluationResultStatus,
  isSecondReevaluation: boolean = false,
  isInitialBelowHalf: boolean = false
): string {
  const normalized = (currentObservation || '').trim().toLowerCase();
  if (AUTO_OBSERVATION_VALUES.has(normalized)) {
    return getDefaultObservationForResult(
      nextResult,
      isSecondReevaluation,
      isInitialBelowHalf
    );
  }
  return currentObservation || '';
}

/**
 * Formats a score string onto the target noteMax denominator (e.g., "32" -> "32/40", "22,5" -> "22,5/30")
 */
export function formatScoreWithMax(rawScore: string, noteMax: number): string {
  const trimmed = (rawScore || '').trim();
  if (!trimmed) return '';
  if (trimmed.includes('/')) {
    const [left] = trimmed.split('/');
    const num = parseNumericEvaluationScore(left);
    if (num !== null) {
      const clamped = Math.min(noteMax, Math.max(0, num));
      return `${formatFrenchNumber(clamped)}/${noteMax}`;
    }
    return trimmed;
  }
  const num = parseNumericEvaluationScore(trimmed);
  if (num !== null) {
    const clamped = Math.min(noteMax, Math.max(0, num));
    return `${formatFrenchNumber(clamped)}/${noteMax}`;
  }
  return trimmed;
}

/**
 * Generates ordered score dropdown options from 0 up to noteMax (in 0.5-point steps, e.g. "0/40" .. "40/40"),
 * ensuring any existing custom score on the scale is also included.
 */
export function buildScoreSelectOptions(
  noteMax: number,
  currentScore?: string
): string[] {
  const safeMax = Number.isFinite(noteMax) && noteMax > 0 ? noteMax : 30;
  const totalSteps = Math.round(safeMax * 2);
  const options: string[] = [];

  for (let i = 0; i <= totalSteps; i++) {
    const val = i / 2;
    options.push(`${formatFrenchNumber(val)}/${safeMax}`);
  }

  const formattedCurrent = currentScore
    ? formatScoreWithMax(currentScore, safeMax)
    : '';
  if (formattedCurrent && !options.includes(formattedCurrent)) {
    const parsed = parseNumericEvaluationScore(formattedCurrent);
    if (parsed !== null && parsed >= 0 && parsed <= safeMax) {
      const insertIdx = options.findIndex((opt) => {
        const optVal = parseNumericEvaluationScore(opt);
        return optVal !== null && optVal > parsed;
      });
      if (insertIdx === -1) {
        options.push(formattedCurrent);
      } else {
        options.splice(insertIdx, 0, formattedCurrent);
      }
    }
  }

  return options;
}

/**
 * Resolves a participant evaluation row for a given pair of initial and final scores:
 * - If initial > 75%: copies initial into final and sets status to 'Acquis'
 * - If initial < 50%: sets status to 'Refaire la formation'
 * - If initial in [50%, 75%] and final > 75%: sets status to 'Acquis'
 * - If initial in [50%, 75%] and final in [50%, 75%] (or < 50%): sets status to 'Refaire la formation'
 */
export function resolveEvaluationRowForScores(
  ev: EvaluationAcquis,
  rawInitial: string,
  rawFinal: string,
  courseTitle?: string,
  noteMaxOverride?: number
): EvaluationAcquis {
  const rule = getCourseEvaluationRule(courseTitle, noteMaxOverride);
  const formattedInitial =
    formatScoreWithMax(rawInitial, rule.noteMax) || `0/${rule.noteMax}`;
  const isInitialPass = isScoreAbovePass(
    formattedInitial,
    courseTitle,
    rule.noteMax
  );
  const formattedFinal = isInitialPass
    ? formattedInitial
    : formatScoreWithMax(rawFinal, rule.noteMax) || `0/${rule.noteMax}`;
  const isInitialLow = isInitialScoreBelowHalf(
    formattedInitial,
    courseTitle,
    rule.noteMax
  );
  const isSecond = Boolean(ev.secondeReevaluation);
  const nextResult = evaluateScoreStatus(
    formattedFinal,
    courseTitle,
    rule.noteMax,
    isSecond,
    formattedInitial
  );
  const nextObservation = syncObservationForResult(
    ev.observation,
    nextResult,
    isSecond,
    isInitialLow
  );

  return {
    ...ev,
    scoreInitial: formattedInitial,
    scoreFinal: formattedFinal,
    resultat: nextResult,
    observation: nextObservation,
  };
}

/**
 * Rescales or updates all evaluation rows when the training syllabus / noteMax changes,
 * keeping existing scores proportional and automatically computing each participant's status.
 */
export function applyEvaluationScaleToRows(
  evaluations: EvaluationAcquis[],
  oldNoteMax: number,
  courseTitle: string,
  newNoteMax: number
): EvaluationAcquis[] {
  const safeOld = oldNoteMax > 0 ? oldNoteMax : 30;
  const safeNew = newNoteMax > 0 ? newNoteMax : 30;

  return (evaluations || []).map((ev) => {
    const rescaleStr = (raw: string): string => {
      const parsed = parseNumericEvaluationScore(raw);
      if (parsed === null) return raw;
      if (safeOld === safeNew) {
        const clamped = Math.min(safeNew, Math.max(0, parsed));
        return `${formatFrenchNumber(clamped)}/${safeNew}`;
      }
      // Proportional rescale to the new scale (rounded to nearest 0.5)
      const scaled = Math.round(((parsed / safeOld) * safeNew) * 2) / 2;
      const clamped = Math.min(safeNew, Math.max(0, scaled));
      return `${formatFrenchNumber(clamped)}/${safeNew}`;
    };

    const nextInitial = rescaleStr(ev.scoreInitial);
    const nextFinal = rescaleStr(ev.scoreFinal);
    return resolveEvaluationRowForScores(
      ev,
      nextInitial,
      nextFinal,
      courseTitle,
      safeNew
    );
  });
}

/**
 * Applies the active course evaluation scale and recalculates all evaluation results on a TrainingReport
 */
export function applyCourseEvaluationRuleToReport(
  report: TrainingReport,
  courseTitle: string,
  overrideNoteMax?: number
): TrainingReport {
  const rule = getCourseEvaluationRule(courseTitle, overrideNoteMax);
  const updatedEvaluations = applyEvaluationScaleToRows(
    report.evaluations,
    report.noteMax || 30,
    courseTitle,
    rule.noteMax
  );

  return {
    ...report,
    noteMax: rule.noteMax,
    seuilNumerique: rule.passThreshold,
    seuilReussite: rule.seuilReussiteLabel,
    evaluations: updatedEvaluations,
  };
}
