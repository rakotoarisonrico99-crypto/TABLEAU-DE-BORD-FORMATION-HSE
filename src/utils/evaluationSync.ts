import { EvaluationAcquis, ParticipantAttendance } from '../types/report';
import {
  evaluateScoreStatus,
  formatFrenchNumber,
  getCourseEvaluationRule,
  getDefaultObservationForResult,
  normalizeForComparison,
} from './evaluationHelper';
import { isParticipantPresent } from './presenceHelper';
import { isGenericParticipantLabel } from './satisfactionSync';

function isSyntheticParticipantId(id?: string): boolean {
  const trimmed = (id || '').trim();
  return !trimmed || trimmed === '-' || /^(?:p|eval|eval-manual)-\d+$/i.test(trimmed);
}

export function getPresentParticipantsList(
  participants: ParticipantAttendance[],
  datesList?: string[],
  fallbackDatesList?: string[]
): ParticipantAttendance[] {
  return (participants || []).filter((p) =>
    isParticipantPresent(p, datesList || [], fallbackDatesList)
  );
}

function matchesEvalParticipant(
  p: ParticipantAttendance,
  ev: EvaluationAcquis
): boolean {
  const cleanMat = (p.matricule || '').trim();
  const hasValidMat = Boolean(cleanMat && cleanMat !== '-');
  const eId = (ev.participantId || '').trim();

  if (
    hasValidMat &&
    !isSyntheticParticipantId(eId) &&
    eId.toLowerCase() === cleanMat.toLowerCase()
  ) {
    return true;
  }

  const pNom = (p.nom || '').trim();
  const eNom = (ev.nom || '').trim();
  if (
    pNom &&
    eNom &&
    !isGenericParticipantLabel(pNom) &&
    !isGenericParticipantLabel(eNom) &&
    normalizeForComparison(eNom) === normalizeForComparison(pNom)
  ) {
    return true;
  }

  return false;
}

/**
 * Checks whether `evaluations` is already synchronized with the list of present participants
 * from the Fiche de Présence (no missing present participant, no absent participant included,
 * no stale names).
 */
export function areEvaluationsSyncedWithPresentAttendance(
  participants: ParticipantAttendance[],
  evaluations: EvaluationAcquis[],
  datesList?: string[],
  fallbackDatesList?: string[]
): boolean {
  const safeAll = participants || [];
  const safeEvals = evaluations || [];
  const presentParticipants = getPresentParticipantsList(
    safeAll,
    datesList,
    fallbackDatesList
  );
  const absentParticipants = safeAll.filter(
    (p) => !isParticipantPresent(p, datesList || [], fallbackDatesList)
  );

  for (const absP of absentParticipants) {
    if (safeEvals.some((ev) => matchesEvalParticipant(absP, ev))) {
      return false;
    }
  }

  const nonManualEvals = safeEvals.filter(
    (ev) => !(ev.participantId || '').startsWith('eval-manual-')
  );
  if (nonManualEvals.length !== presentParticipants.length) {
    return false;
  }

  for (let i = 0; i < presentParticipants.length; i++) {
    const p = presentParticipants[i];
    const matched = safeEvals.find((ev) => matchesEvalParticipant(p, ev));
    if (matched) {
      if ((matched.nom || '').trim() !== (p.nom || '').trim()) {
        return false;
      }
      continue;
    }
    const atIdx = nonManualEvals[i];
    if (
      !atIdx ||
      (p.nom.trim() && (atIdx.nom || '').trim() !== p.nom.trim())
    ) {
      return false;
    }
  }

  return true;
}

/**
 * Synchronizes Evaluation rows exclusively from the PRESENT participants of the Fiche de Présence,
 * preserving existing scores & observations for matched participants, excluding absent participants,
 * and adding default score rows for newly present participants.
 */
export function syncEvaluationsFromAttendance(
  participants: ParticipantAttendance[],
  currentEvaluations: EvaluationAcquis[],
  datesList?: string[],
  fallbackDatesList?: string[],
  courseTitle?: string,
  noteMax?: number,
  parsedScores?: Record<string, string>
): EvaluationAcquis[] {
  const safeAll = participants || [];
  const safeCurrent = currentEvaluations || [];
  const presentParticipants = getPresentParticipantsList(
    safeAll,
    datesList,
    fallbackDatesList
  );
  const absentParticipants = safeAll.filter(
    (p) => !isParticipantPresent(p, datesList || [], fallbackDatesList)
  );

  const rule = getCourseEvaluationRule(courseTitle, noteMax);
  const defaultScoreVal = Math.min(
    rule.noteMax,
    Math.max(Math.ceil(rule.passThreshold + 0.5), Math.round(rule.noteMax * 0.85))
  );
  const defaultScoreStr = `${formatFrenchNumber(defaultScoreVal)}/${rule.noteMax}`;

  const absentEvalIndices = new Set<number>();
  safeCurrent.forEach((ev, eIdx) => {
    if (absentParticipants.some((absP) => matchesEvalParticipant(absP, ev))) {
      absentEvalIndices.add(eIdx);
    }
  });

  const usedEvalIndices = new Set<number>();
  const matchedEvalsByIdx: Array<EvaluationAcquis | null> = new Array(
    presentParticipants.length
  ).fill(null);

  // Pass 1: Match by Matricule or Name
  presentParticipants.forEach((p, idx) => {
    const eIdx = safeCurrent.findIndex(
      (ev, candIdx) =>
        !usedEvalIndices.has(candIdx) &&
        !absentEvalIndices.has(candIdx) &&
        matchesEvalParticipant(p, ev)
    );
    if (eIdx !== -1) {
      usedEvalIndices.add(eIdx);
      matchedEvalsByIdx[idx] = safeCurrent[eIdx];
    }
  });

  // Pass 2: Positional fallback only for blank/generic rows (never steal another named participant's row)
  presentParticipants.forEach((p, idx) => {
    if (matchedEvalsByIdx[idx]) return;
    if (
      idx < safeCurrent.length &&
      !usedEvalIndices.has(idx) &&
      !absentEvalIndices.has(idx) &&
      (isGenericParticipantLabel(safeCurrent[idx].nom) ||
        !p.nom.trim() ||
        (!safeCurrent[idx].nom.trim() && isSyntheticParticipantId(safeCurrent[idx].participantId)))
    ) {
      usedEvalIndices.add(idx);
      matchedEvalsByIdx[idx] = safeCurrent[idx];
    }
  });

  const syncedPresent: EvaluationAcquis[] = presentParticipants.map((p, idx) => {
    const existing = matchedEvalsByIdx[idx];
    const cleanMat = (p.matricule || '').trim();
    const matOrNameScore =
      parsedScores?.[p.nom] ||
      parsedScores?.[cleanMat] ||
      parsedScores?.[p.nom.trim()];

    let finalScoreStr = defaultScoreStr;
    if (matOrNameScore) {
      if (matOrNameScore.includes('/')) {
        finalScoreStr = matOrNameScore;
      } else {
        const rawNum = parseFloat(matOrNameScore.replace(',', '.'));
        if (!isNaN(rawNum)) {
          finalScoreStr = `${formatFrenchNumber(rawNum)}/${rule.noteMax}`;
        }
      }
    }

    if (existing) {
      const activeScore = matOrNameScore ? finalScoreStr : existing.scoreFinal;
      const nextInitial = matOrNameScore ? finalScoreStr : existing.scoreInitial;
      const nextResult = evaluateScoreStatus(
        activeScore,
        courseTitle,
        rule.noteMax,
        Boolean(existing.secondeReevaluation),
        nextInitial
      );

      return {
        ...existing,
        nom: p.nom,
        participantId:
          cleanMat && cleanMat !== '-'
            ? cleanMat
            : existing.participantId && !existing.participantId.startsWith('eval-manual-')
              ? existing.participantId
              : `p-${idx + 1}`,
        scoreInitial: nextInitial,
        scoreFinal: activeScore,
        resultat: nextResult,
        observation: matOrNameScore
          ? getDefaultObservationForResult(nextResult)
          : existing.observation,
      };
    }

    const calcResult = evaluateScoreStatus(finalScoreStr, courseTitle, rule.noteMax);
    return {
      participantId: cleanMat && cleanMat !== '-' ? cleanMat : `p-${idx + 1}`,
      nom: p.nom,
      scoreInitial: finalScoreStr,
      resultat: calcResult,
      scoreFinal: finalScoreStr,
      observation: getDefaultObservationForResult(calcResult),
    };
  });

  const preservedManualRows = safeCurrent.filter(
    (ev, idx) =>
      !usedEvalIndices.has(idx) &&
      !absentEvalIndices.has(idx) &&
      (ev.participantId || '').startsWith('eval-manual-')
  );

  return [...syncedPresent, ...preservedManualRows];
}
