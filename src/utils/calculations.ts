import { EvaluationAcquis, ParticipantAttendance, SatisfactionParticipant } from '../types/report';
import { buildSessionAttendanceSummary } from './dateHelper';
import {
  evaluateScoreStatus,
  formatFrenchNumber,
  parseNumericEvaluationScore,
} from './evaluationHelper';
import {
  areEvaluationsSyncedWithPresentAttendance,
  syncEvaluationsFromAttendance,
} from './evaluationSync';
import {
  calculateGlobalSatisfactionRate,
  syncSatisfactionRowsFromAttendance,
} from './satisfactionSync';

export {
  areEvaluationsSyncedWithPresentAttendance,
  syncEvaluationsFromAttendance,
};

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
 * Syncs participant lists across Attendance, Evaluation (present participants only), and Satisfaction,
 * incorporating any total points/scores parsed from Excel.
 */
export function syncParticipantsData(
  participants: ParticipantAttendance[],
  currentEvaluations: EvaluationAcquis[],
  currentSatisfaction: SatisfactionParticipant[],
  courseTitle?: string,
  noteMax?: number,
  parsedScores?: Record<string, string>,
  datesList?: string[],
  fallbackDatesList?: string[]
) {
  const syncedEvaluations = syncEvaluationsFromAttendance(
    participants,
    currentEvaluations,
    datesList,
    fallbackDatesList,
    courseTitle,
    noteMax,
    parsedScores
  );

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
