import { defaultReport } from '../data/defaultReport';
import {
  ModuleCode,
  ModuleRecord,
  ParticipantDetailItem,
  ParticipantEntry,
  ReportStatus,
  computeAbsenteismeRate,
  isTwoDayModule,
  calculateAutomatedSessionDuration,
} from '../data/hse2026Data';
import { TrainingReport } from '../types/report';
import {
  formatIsoDateLocal,
  getParticipantAttendanceCounts,
  getParticipantAttendanceValue,
  getSessionDaysCount,
  normalizeLoadedReport,
  normalizePresenceLabel,
  resolveEffectiveAttendanceColumns,
  resolveReportSessionDates,
  updateReportWithSessionDates,
} from './dateHelper';
import {
  getCourseEvaluationRule,
  normalizeForComparison,
  parseNumericEvaluationScore,
} from './evaluationHelper';

export const REPORT_DRAFT_STORAGE_KEY = 'training_report_draft';
export const REPORT_SYNC_ID_STORAGE_KEY = 'training_report_sync_id_v1';
export const AUTO_SYNC_REPORT_STORAGE_KEY = 'hse_auto_sync_from_report_v1';

export function getAutoSyncFromReportEnabled(): boolean {
  try {
    const raw = window.localStorage.getItem(AUTO_SYNC_REPORT_STORAGE_KEY);
    if (raw === 'false') return false;
  } catch {
    // Ignore storage read error
  }
  return true;
}

export function setAutoSyncFromReportEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(AUTO_SYNC_REPORT_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage write error
  }
}

export function getOrCreateReportSyncId(): string {
  try {
    const existing = window.localStorage.getItem(REPORT_SYNC_ID_STORAGE_KEY);
    if (existing && existing.trim()) return existing.trim();
    const created = `rpt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    window.localStorage.setItem(REPORT_SYNC_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return `rpt-${Date.now()}`;
  }
}

export function rotateReportSyncId(): string {
  const created = `rpt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  try {
    window.localStorage.setItem(REPORT_SYNC_ID_STORAGE_KEY, created);
  } catch {
    // Ignore storage write error
  }
  return created;
}

export function loadActiveTrainingReportDraft(): TrainingReport | null {
  try {
    const raw = window.localStorage.getItem(REPORT_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return normalizeLoadedReport({ ...defaultReport, ...parsed });
    }
  } catch {
    // Ignore storage read error
  }
  return null;
}

/**
 * Checks whether the report still corresponds to the initial bundled defaultReport sample
 * (which already corresponds to baseline session csv-S097 on 15-16/10/2026).
 */
export function isUntouchedDefaultReport(report: TrainingReport): boolean {
  const { dateDebut, dateFin } = resolveReportSessionDates(report);
  if (normalizeForComparison(report.intitule) !== normalizeForComparison(defaultReport.intitule)) {
    return false;
  }
  if (dateDebut !== defaultReport.dateDebut || dateFin !== defaultReport.dateFin) {
    return false;
  }
  if (
    normalizeForComparison(report.lieu) !== normalizeForComparison(defaultReport.lieu)
  ) {
    return false;
  }
  const currentMats = (report.participants || []).map((p) => p.matricule.trim()).join('|');
  const defaultMats = defaultReport.participants.map((p) => p.matricule.trim()).join('|');
  if (currentMats !== defaultMats) {
    return false;
  }
  const effectiveCols = resolveEffectiveAttendanceColumns(report);
  const { presentCount, absentCount } = getParticipantAttendanceCounts(
    report.participants,
    effectiveCols,
    report.datesAssiduiteList,
  );
  return presentCount === 3 && absentCount === 0;
}

const REPORT_TITLE_TO_CODE_RULES: { keywords: string[]; code: ModuleCode }[] = [
  { keywords: ['operation et sauvetage en hauteur'], code: 'OPSH' },
  { keywords: ['exercice', 'sauvetage en hauteur'], code: 'EXSH' },
  { keywords: ['travail en hauteur'], code: 'TH' },
  { keywords: ['levage'], code: 'OPLC' },
  { keywords: ['grief'], code: 'MGG' },
  { keywords: ['evacuation incendie', 'evac'], code: 'EVAC' },
  { keywords: ['evaluation des risques'], code: 'EVAL' },
  { keywords: ['equipier de premiere intervention', 'equipier'], code: 'EPI' },
  { keywords: ['gestes et postures', 'gpw'], code: 'GPW' },
  { keywords: ['inspection et gestion des equipements', 'ceim'], code: 'IGE' },
];

export function resolveModuleForReportTitle(
  intitule: string,
  modules: ModuleRecord[],
): { moduleCode: ModuleCode; moduleLabel: string; matchedModule?: ModuleRecord } {
  const norm = normalizeForComparison(intitule || '');

  // 1. Direct match against existing modules (supports custom modules too)
  const exactMod = modules.find(
    (m) =>
      normalizeForComparison(m.module) === norm ||
      normalizeForComparison(m.code) === norm,
  );
  if (exactMod) {
    return { moduleCode: exactMod.code, moduleLabel: exactMod.module, matchedModule: exactMod };
  }

  // 2. Partial match against custom or built-in module names
  const partialMod = modules.find((m) => {
    const mNorm = normalizeForComparison(m.module);
    return mNorm.length >= 4 && (norm.includes(mNorm) || mNorm.includes(norm));
  });
  if (partialMod) {
    return {
      moduleCode: partialMod.code,
      moduleLabel: partialMod.module,
      matchedModule: partialMod,
    };
  }

  // 3. Syllabus title rules -> module codes
  for (const rule of REPORT_TITLE_TO_CODE_RULES) {
    if (rule.keywords.every((kw) => norm.includes(kw))) {
      const mod = modules.find((m) => m.code === rule.code);
      if (mod) {
        return { moduleCode: mod.code, moduleLabel: mod.module, matchedModule: mod };
      }
      return { moduleCode: rule.code, moduleLabel: intitule.trim() || rule.code };
    }
  }

  // Fallback for H0B0 or unmapped custom syllabus
  if (norm.includes('h0b0') || norm.includes('electrique')) {
    const h0b0Mod = modules.find((m) => normalizeForComparison(m.code) === 'h0b0');
    return {
      moduleCode: h0b0Mod?.code ?? 'H0B0',
      moduleLabel: h0b0Mod?.module ?? (intitule.trim() || 'Habilitation électrique H0B0'),
      matchedModule: h0b0Mod,
    };
  }

  const fallback = modules[0];
  return {
    moduleCode: fallback?.code ?? 'TH',
    moduleLabel: intitule.trim() || fallback?.module || 'Formation HSE',
    matchedModule: fallback,
  };
}

function parseDurationHours(dureeText: string, fallbackHours: number | null, daysCount: number): number {
  const raw = (dureeText || '').trim();
  const hMatch = /(\d+(?:[.,]\d+)?)\s*h(?:eure)?s?/i.exec(raw);
  if (hMatch) {
    const val = Number.parseFloat(hMatch[1].replace(',', '.'));
    if (Number.isFinite(val) && val > 0) return val;
  }
  if (fallbackHours && fallbackHours > 0) return fallbackHours;
  return daysCount >= 2 ? 16 : 8;
}

export interface BuiltReportEntryResult {
  entryId: string;
  year: number;
  payload: Omit<ParticipantEntry, 'id' | 'createdAt'>;
  isUntouchedDefault: boolean;
}

export function buildDashboardEntryPayloadFromReport(
  report: TrainingReport,
  modules: ModuleRecord[],
  sessionSyncId: string,
  options?: { statusOverride?: ReportStatus },
): BuiltReportEntryResult {
  const { moduleCode, moduleLabel, matchedModule } = resolveModuleForReportTitle(
    report.intitule,
    modules,
  );
  const { dateDebut, dateFin } = resolveReportSessionDates(report);
  const yearMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateDebut);
  const year = yearMatch ? Number.parseInt(yearMatch[1], 10) : new Date().getFullYear();
  const moisNum = yearMatch
    ? Math.min(12, Math.max(1, Number.parseInt(yearMatch[2], 10)))
    : new Date().getMonth() + 1;

  const daysCount = Math.max(
    getSessionDaysCount(report.duree),
    isTwoDayModule(moduleCode, modules) ? 2 : 1,
  );
  const effectiveCols = resolveEffectiveAttendanceColumns(report);
  const { presentCount, absentCount } = getParticipantAttendanceCounts(
    report.participants,
    effectiveCols,
    report.datesAssiduiteList,
  );

  const dureeHeures = calculateAutomatedSessionDuration(moduleCode, presentCount);

  const evalRule = getCourseEvaluationRule(report.intitule, report.noteMax);
  const participantDetails: ParticipantDetailItem[] = (report.participants || [])
    .filter((p) => Boolean((p.nom || '').trim() || (p.matricule || '').trim()))
    .map((p) => {
      const day1Col = effectiveCols[0];
      const day2Col = effectiveCols[1];
      const val1 = day1Col
        ? normalizePresenceLabel(getParticipantAttendanceValue(p.assiduite, day1Col, report.datesAssiduiteList))
        : 'Présent';
      const val2 = day2Col
        ? normalizePresenceLabel(getParticipantAttendanceValue(p.assiduite, day2Col, report.datesAssiduiteList))
        : undefined;

      const isPresentOverall =
        val1 === 'Présent' || (val2 !== undefined && val2 === 'Présent');

      const normNom = normalizeForComparison(p.nom);
      const normMat = normalizeForComparison(p.matricule);
      const matchedEval = (report.evaluations || []).find((ev) => {
        if (normMat && normalizeForComparison(ev.participantId) === normMat) return true;
        return Boolean(normNom && normalizeForComparison(ev.nom) === normNom);
      });

      const numFinal = parseNumericEvaluationScore(matchedEval?.scoreFinal);
      const numInitial = parseNumericEvaluationScore(matchedEval?.scoreInitial);
      const moyenneVal = numFinal ?? numInitial ?? undefined;
      const evalResult = matchedEval?.resultat;
      const isEligible =
        isPresentOverall &&
        (evalResult
          ? evalResult === 'Acquis'
          : moyenneVal !== undefined
            ? evalRule.passInclusive
              ? moyenneVal >= evalRule.passThreshold
              : moyenneVal >= evalRule.passThreshold
            : true);

      return {
        matricule: (p.matricule || '').trim(),
        nomPrenoms: (p.nom || '').trim(),
        fonction: (p.fonction || '').trim(),
        statut: isPresentOverall ? 'Présent' : 'Absent',
        presenceJour1: val1,
        presenceJour2: val2,
        noteInitiale: matchedEval?.scoreInitial,
        noteFinale: matchedEval?.scoreFinal,
        moyenne: moyenneVal,
        noteMax: evalRule.noteMax,
        seuilMinimum: evalRule.passThreshold,
        resultatEvaluation: evalResult,
        eligibleCertificat: isEligible,
      };
    });

  const resolvedDateFin = daysCount >= 2 && dateFin && dateFin >= dateDebut ? dateFin : undefined;
  const tauxAbs = computeAbsenteismeRate(presentCount, absentCount);
  const noteParts = [
    `Rapport : ${report.intitule}`,
    report.formateur ? `Formateur : ${report.formateur}` : '',
    `Satisfaction : ${report.tauxSatisfactionGlobal}%`,
    tauxAbs > 0 ? `Absentéisme : ${tauxAbs}%` : '',
  ].filter(Boolean);

  const sanitizedId = sessionSyncId.replace(/[^a-zA-Z0-9_-]/g, '');
  const entryId = `report-${sanitizedId || 'active'}`;

  return {
    entryId,
    year,
    isUntouchedDefault: isUntouchedDefaultReport(report),
    payload: {
      moduleCode,
      moisNum,
      dateFormation: dateDebut,
      dateFin: resolvedDateFin,
      intituleFormation: moduleLabel,
      type: 'interne',
      participants: presentCount,
      absentCount,
      lieuFormation: (report.lieu || '').trim() || undefined,
      dureeHeures,
      dureeTexte: `${dureeHeures} h (${daysCount >= 2 ? '2 jours' : '1 jour'})`,
      reportStatus: options?.statusOverride ?? 'en_cours',
      note: noteParts.join(' · '),
      participantDetails: participantDetails.length > 0 ? participantDetails : undefined,
      sourceReportId: entryId,
    },
  };
}

/**
 * Re-initializes the TrainingReport cleanly after PDF download:
 * resets Informations générales, Présence (liste des participants), Évaluation,
 * Satisfaction, and Photos so the editor is ready for the next training session.
 */
export function createFreshReportAfterPdfDownload(): TrainingReport {
  const todayIso = formatIsoDateLocal(new Date());
  const blankBase: TrainingReport = {
    ...defaultReport,
    id: `report-${Date.now()}`,
    formateur: 'RAKOTOARISON Rico',
    lieu: '',
    nombreParticipants: 0,
    participants: [],
    attendancePhotoUrl: '',
    remarqueAssiduite: 'Aucun participant enregistré.',
    evaluations: [],
    remarqueEvaluation: '',
    pointVigilanceIndividuel: '',
    satisfactionRows: [],
    tauxSatisfactionGlobal: 0,
    pointsFortsExprimes: '',
    suggestionsRecueillies: '',
    conclusionGenerale: '',
    photos: [],
    photosIntro: 'Séquences théoriques et exercices pratiques réalisés pendant la formation.',
    formateurSignatureUrl: '',
    formateurSignatureDate: '',
    responsableSignatureUrl: '',
    responsableSignatureDate: '',
  };

  return normalizeLoadedReport(updateReportWithSessionDates(blankBase, todayIso));
}

