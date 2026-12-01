import { EvaluationAcquis, ParticipantAttendance, SatisfactionParticipant } from '../types/report';
import { buildSessionAttendanceSummary } from './dateHelper';
import {
  evaluateScoreStatus,
  formatFrenchNumber,
  getCourseEvaluationRule,
  getDefaultObservationForResult,
  normalizeForComparison,
  parseNumericEvaluationScore,
} from './evaluationHelper';
import {
  calculateGlobalSatisfactionRate,
  isGenericParticipantLabel,
  syncSatisfactionRowsFromAttendance,
} from './satisfactionSync';

/**
 * Calculates evaluation statistics: pass rate, count of Acquis, and average score
 */
export function calculateEvaluationStats(
  evaluations: EvaluationAcquis[],
  seuilNumerique: number = 22.5,
  noteMax: number = 30,
  courseTitle?: string
) {
  const total = evaluations.length;
  if (total === 0) {
    return {
      participantsEvalues: 0,
      participantsReussite: 0,
      tauxReussite: 0,
      moyenneFinale: `0/${noteMax}`,
      numericAvg: 0,
    };
  }

  let passedCount = 0;
  let scoreSum = 0;
  const parsedScores: number[] = [];

  evaluations.forEach((ev) => {
    const val = parseNumericEvaluationScore(ev.scoreFinal);
    const validVal = val === null ? 0 : val;
    parsedScores.push(validVal);
    scoreSum += validVal;

    const computedStatus =
      ev.resultat && ev.resultat !== 'Non acquis'
        ? ev.resultat
        : evaluateScoreStatus(
            validVal,
            courseTitle,
            noteMax || (seuilNumerique > 0 ? Math.round(seuilNumerique / 0.75) : 30),
            Boolean(ev.secondeReevaluation),
            ev.scoreInitial
          );

    if (computedStatus === 'Acquis') {
      passedCount++;
    }
  });

  const numericAvg = Math.round((scoreSum / total) * 10) / 10;
  const tauxReussite = Math.round((passedCount / total) * 100);
  const formattedAvg = `${formatFrenchNumber(numericAvg)}/${noteMax}`;

  return {
    participantsEvalues: total,
    participantsReussite: passedCount,
    tauxReussite,
    moyenneFinale: formattedAvg,
    numericAvg,
    scoreList: parsedScores,
  };
}

/**
 * Builds the dynamic conclusion sentence for attendance
 */
export function buildAttendanceSummary(
  participants: ParticipantAttendance[],
  datesList: string[]
): string {
  return buildSessionAttendanceSummary(participants, datesList);
}

/**
 * Syncs participant lists across Attendance, Evaluation, and Satisfaction,
 * incorporating any total points/scores parsed from Excel.
 */
export function syncParticipantsData(
  participants: ParticipantAttendance[],
  currentEvaluations: EvaluationAcquis[],
  currentSatisfaction: SatisfactionParticipant[],
  courseTitle?: string,
  noteMax?: number,
  parsedScores?: Record<string, string>
) {
  const rule = getCourseEvaluationRule(courseTitle, noteMax);
  const defaultScoreVal = Math.min(
    rule.noteMax,
    Math.max(Math.ceil(rule.passThreshold + 0.5), Math.round(rule.noteMax * 0.85))
  );
  const defaultScoreStr = `${formatFrenchNumber(defaultScoreVal)}/${rule.noteMax}`;
  const defaultResult = evaluateScoreStatus(defaultScoreVal, courseTitle, rule.noteMax);
  const defaultObs = getDefaultObservationForResult(defaultResult);

  const usedEvalIndices = new Set<number>();
  const matchedEvalsByIdx: Array<EvaluationAcquis | null> = new Array(
    participants.length
  ).fill(null);

  participants.forEach((p, idx) => {
    const cleanMat = (p.matricule || '').trim();
    const hasValidMat = Boolean(cleanMat && cleanMat !== '-');
    const eIdx = (currentEvaluations || []).findIndex((e, candIdx) => {
      if (usedEvalIndices.has(candIdx)) return false;
      const eId = (e.participantId || '').trim();
      if (
        hasValidMat &&
        eId &&
        eId !== '-' &&
        !/^p-\d+$/i.test(eId) &&
        eId.toLowerCase() === cleanMat.toLowerCase()
      ) {
        return true;
      }
      if (
        p.nom.trim() &&
        e.nom.trim() &&
        normalizeForComparison(e.nom) === normalizeForComparison(p.nom)
      ) {
        return true;
      }
      return false;
    });
    if (eIdx !== -1) {
      usedEvalIndices.add(eIdx);
      matchedEvalsByIdx[idx] = currentEvaluations[eIdx];
    }
  });

  participants.forEach((p, idx) => {
    if (matchedEvalsByIdx[idx]) return;
    if (
      idx < (currentEvaluations || []).length &&
      !usedEvalIndices.has(idx) &&
      (isGenericParticipantLabel(currentEvaluations[idx].nom) || !p.nom.trim())
    ) {
      usedEvalIndices.add(idx);
      matchedEvalsByIdx[idx] = currentEvaluations[idx];
    }
  });

  const syncedEvaluations: EvaluationAcquis[] = participants.map((p, idx) => {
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
      const nextResult = evaluateScoreStatus(
        activeScore,
        courseTitle,
        rule.noteMax,
        Boolean(existing.secondeReevaluation),
        matOrNameScore ? finalScoreStr : existing.scoreInitial
      );

      return {
        ...existing,
        nom: p.nom,
        participantId:
          cleanMat && cleanMat !== '-'
            ? cleanMat
            : existing.participantId || `p-${idx + 1}`,
        scoreInitial: matOrNameScore ? finalScoreStr : existing.scoreInitial,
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

  const syncedSatisfaction = syncSatisfactionRowsFromAttendance(
    participants,
    currentSatisfaction
  );
  const tauxSatisfactionGlobal =
    calculateGlobalSatisfactionRate(syncedSatisfaction);

  return {
    syncedEvaluations,
    syncedSatisfaction,
    tauxSatisfactionGlobal,
  };
}
