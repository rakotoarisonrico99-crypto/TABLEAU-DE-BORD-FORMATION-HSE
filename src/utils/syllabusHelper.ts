import syllabusJson from '../data/syllabusData.json';
import {
  ActionPlanRow,
  PracticalModule,
  SyllabusItem,
  TrainingReport,
} from '../types/report';
import { calculateEvaluationStats } from './calculations';
import {
  addDaysToIso,
  getSessionDaysCount,
  resolveReportSessionDates,
  updateReportWithSessionDates,
} from './dateHelper';
import {
  applyCourseEvaluationRuleToReport,
  getCourseEvaluationRule,
  normalizeForComparison,
} from './evaluationHelper';

export const allSyllabusCourses: SyllabusItem[] = [...(syllabusJson as SyllabusItem[])];

export interface SyllabusVersionRecord {
  versionId: string;
  savedAt: string;
  savedBy: string;
  changeNote: string;
  snapshot: SyllabusItem;
}

type SyllabiListener = (courses: SyllabusItem[]) => void;
const syllabiListeners = new Set<SyllabiListener>();

export function getAllSyllabusCourses(): SyllabusItem[] {
  return [...allSyllabusCourses];
}

export function setRuntimeSyllabi(courses: SyllabusItem[]): void {
  if (!Array.isArray(courses) || courses.length === 0) return;
  allSyllabusCourses.splice(0, allSyllabusCourses.length, ...courses);
  syllabiListeners.forEach((listener) => listener([...allSyllabusCourses]));
}

export function subscribeSyllabiChange(listener: SyllabiListener): () => void {
  syllabiListeners.add(listener);
  return () => {
    syllabiListeners.delete(listener);
  };
}

const LEGACY_TITLE_ALIASES: Record<string, string> = {
  'travail en hauteur': 'Travail en hauteur et protection contre les chutes',
  'operation de levage avec cordage': 'Opération et levage avec cordage',
  'mecanisme de gestion des griefs/doleances':
    'Mécanisme et gestion des griefs et doléances',
  'mecanisme et gestion des griefs / doleances':
    'Mécanisme et gestion des griefs et doléances',
  'mecanisme et gestion de grief/doleance':
    'Mécanisme et gestion des griefs et doléances',
  'mecanisme et gestion de grief / doleance':
    'Mécanisme et gestion des griefs et doléances',
};

/**
 * Returns the canonical syllabus title when a legacy title variant is encountered
 */
export function canonicalizeCourseTitle(title: string): string {
  const norm = normalizeForComparison(title);
  return LEGACY_TITLE_ALIASES[norm] || title;
}

/**
 * Finds a syllabus item matching a given training title (case- and accent-insensitive)
 */
export function findSyllabusByTitle(title: string): SyllabusItem | undefined {
  if (!title) return undefined;
  const canonical = canonicalizeCourseTitle(title);
  const normalized = normalizeForComparison(canonical);
  return allSyllabusCourses.find(
    (c) => normalizeForComparison(c.Formation) === normalized
  );
}

/**
 * Splits semicolon or numbered lists into clean bullet points
 */
export function splitIntoPoints(raw: string): string[] {
  if (!raw) return [];
  // If text already has numbered points like "1. ... 2. ..."
  if (/\b\d+\.\s+/.test(raw)) {
    return raw
      .split(/\b\d+\.\s+/)
      .map((s) => s.trim().replace(/;\s*$/, ''))
      .filter((s) => s.length > 0);
  }
  // Otherwise split by semicolon or line break
  return raw
    .split(/[;\n]/)
    .map((s) => s.trim().replace(/^[-•*]\s*/, ''))
    .filter((s) => s.length > 2);
}

/**
 * Returns true when the syllabus indicates that there is no separate practical session
 */
export function hasNoPracticalSession(raw?: string): boolean {
  const lower = (raw || '').trim().toLowerCase();
  if (!lower) return true;
  return (
    lower.includes('non indiqué dans le syllabus') ||
    lower.includes('aucune partie pratique') ||
    lower.includes('pas de session pratique') ||
    lower.includes('pas de partie pratique') ||
    lower.includes('sans session pratique') ||
    lower === 'aucun' ||
    lower === 'aucune' ||
    lower === 'néant' ||
    lower === 'n/a'
  );
}

/**
 * Parses practical text into structured modules (returns empty array when no practical session exists)
 */
export function parsePracticalModules(raw: string): PracticalModule[] {
  if (hasNoPracticalSession(raw)) {
    return [];
  }

  const points = splitIntoPoints(raw);
  if (points.length === 0) {
    return [];
  }
  if (points.length <= 4) {
    return [
      {
        titre: 'Mise en application pratique',
        points,
      },
    ];
  }
  // Group points into 2 thematic blocks
  const mid = Math.ceil(points.length / 2);
  return [
    {
      titre: 'Préparation et vérification des équipements',
      points: points.slice(0, mid),
    },
    {
      titre: 'Exercices pratiques et simulations sur site',
      points: points.slice(mid),
    },
  ];
}

/**
 * Parses semicolon- or newline-separated objectives into clean capitalized items
 */
export function parseObjectiveItems(raw?: string): string[] {
  if (!raw || !raw.trim()) return [];
  const rawParts = raw.includes(';')
    ? raw.split(';')
    : raw.split(/\r?\n+/);

  return rawParts
    .map((part) => part.trim().replace(/^[-•*]\s*/, ''))
    .filter((part) => part.length > 0)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1));
}

/**
 * Formats syllabus or report objectives into a smooth lowercase clause for embedding in sentences
 */
export function formatObjectivesLowerClause(raw?: string): string {
  const trimmed = (raw || '').trim().replace(/\.+$/, '');
  if (!trimmed) return '';
  const clauses = trimmed
    .split(';')
    .map((c) => c.trim().replace(/^[-•*]\s*/, '').replace(/\.+$/, ''))
    .filter(Boolean)
    .map((c) => {
      const cleaned = c
        .replace(
          /^(cette formation vise [aà]|cette formation a pour objectif de|ce module vise [aà]|l'objectif (est de|visé est de)|vise [aà]|doter les participants|permettre de|permettre aux participants de)\s+/i,
          ''
        )
        .trim();
      const firstWord = cleaned.split(/\s+/)[0] || '';
      const isAcronym =
        firstWord.length >= 2 &&
        firstWord === firstWord.toUpperCase() &&
        /[A-Z]/.test(firstWord);
      return isAcronym ? cleaned : cleaned.charAt(0).toLowerCase() + cleaned.slice(1);
    });
  return clauses.join(' ; ');
}

/**
 * Builds an automated Section 3 "Introduction du programme" tailored to the training title and syllabus objectives
 */
export function buildProgrammeIntro(
  formationTitle: string,
  duree?: string,
  customObjectifs?: string
): string {
  const cleanTitle = (formationTitle || 'Formation professionnelle').trim();
  const matched = findSyllabusByTitle(cleanTitle);
  const effectiveDuree = (duree || matched?.Durée || '').trim();
  const effectiveObjectifs = (
    customObjectifs !== undefined ? customObjectifs : matched?.Objectifs || ''
  ).trim();
  const objectivesClause = formatObjectivesLowerClause(effectiveObjectifs);
  const noPractical = matched
    ? hasNoPracticalSession(matched['Programme pratique'])
    : false;

  const dureeClause = effectiveDuree
    ? ` (${effectiveDuree.toLowerCase()})`
    : '';

  if (objectivesClause) {
    if (noPractical) {
      return `La formation « ${cleanTitle} »${dureeClause} visait à ${objectivesClause}. Elle s'est articulée autour d'apports théoriques, réglementaires et méthodologiques ciblés, suivis d'une évaluation des acquis.`;
    }
    return `La formation « ${cleanTitle} »${dureeClause} visait à ${objectivesClause}. Elle a alterné des apports théoriques, des démonstrations et des exercices pratiques sur site, suivis d'une évaluation des acquis.`;
  }

  if (noPractical) {
    return `La formation « ${cleanTitle} »${dureeClause} a porté sur l'acquisition des connaissances théoriques et réglementaires liées au module. Une évaluation des acquis a été réalisée en fin de session.`;
  }

  return `La formation « ${cleanTitle} »${dureeClause} a alterné des apports théoriques, des démonstrations et des exercices pratiques sur site. Une évaluation des acquis théoriques et pratiques a été réalisée en fin de session.`;
}

/**
 * Generates automated Section 7 post-training recommendations tailored to the syllabus objectives & theme
 */
export function buildActionPlanFromSyllabus(
  formationTitle: string,
  customObjectifs?: string,
  matchedCourse?: SyllabusItem
): ActionPlanRow[] {
  const cleanTitle = (formationTitle || 'Formation professionnelle').trim();
  const course = matchedCourse || findSyllabusByTitle(cleanTitle);
  const rawObjectifs = (
    customObjectifs !== undefined ? customObjectifs : course?.Objectifs || ''
  ).trim();
  const objectivesClause = formatObjectivesLowerClause(rawObjectifs);
  const hasPractical = course
    ? !hasNoPracticalSession(course['Programme pratique'])
    : true;
  const lowerTitle = cleanTitle.toLowerCase();
  const recyclageLabel = (course?.Recyclage || 'Selon la périodicité en vigueur').trim();

  const rows: ActionPlanRow[] = [
    {
      categorie: 'Objectifs pédagogiques',
      situationConstatee: 'Validation des acquis théoriques et pratiques',
      actionsRecommandees: objectivesClause
        ? `Consolider sur le terrain l'atteinte des objectifs du module : ${objectivesClause}.`
        : `Consolider l'application des compétences développées lors de la formation « ${cleanTitle} ».`,
      pilotageActions: 'Formateur (RAKOTOARISON Rico) / Encadrement\nSuivi post-formation',
    },
  ];

  if (hasPractical) {
    if (lowerTitle.includes('incendie') || lowerTitle.includes('equipier') || lowerTitle.includes('équipier')) {
      rows.push({
        categorie: 'Exercices & sécurité incendie',
        situationConstatee: 'Maîtrise des interventions de premier secours et d’évacuation',
        actionsRecommandees:
          "Organiser des exercices pratiques périodiques d'intervention et d'évacuation et vérifier régulièrement l'accessibilité des équipements SSI et extincteurs.",
        pilotageActions: 'Équipe HSSES / Responsables de site\nPériodiquement',
      });
    } else if (
      lowerTitle.includes('hauteur') ||
      lowerTitle.includes('levage') ||
      lowerTitle.includes('escalade')
    ) {
      rows.push({
        categorie: 'Pratique & contrôle des EPI',
        situationConstatee: 'Sécurité lors des travaux et manipulation des équipements',
        actionsRecommandees:
          "Maintenir les inspections pré-utilisation des équipements, le contrôle croisé en binôme et le respect strict des procédures de sécurité lors des interventions.",
        pilotageActions: 'Techniciens / Équipe HSSES\nAvant chaque intervention',
      });
    } else {
      rows.push({
        categorie: 'Application au poste de travail',
        situationConstatee: 'Mise en œuvre opérationnelle des compétences acquises',
        actionsRecommandees:
          "Accompagner les participants dans la mise en œuvre pratique des méthodes acquises lors des situations de travail et des analyses de risques.",
        pilotageActions: 'Responsables hiérarchiques / HSSES\nSuivi régulier',
      });
    }
  } else {
    rows.push({
      categorie: 'Application des procédures',
      situationConstatee: 'Respect des consignes réglementaires et internes',
      actionsRecommandees:
        'Veiller au respect des règles, normes et procédures présentées dans le syllabus lors des situations opérationnelles concernées.',
      pilotageActions: 'Responsables opérationnels / HSSES\nEn continu',
    });
  }

  rows.push({
    categorie: 'Supports pédagogiques',
    situationConstatee: 'Mise à disposition des supports de référence',
    actionsRecommandees: `Mettre à disposition des participants les supports de cours et fiches de référence associés à la formation « ${cleanTitle} ».`,
    pilotageActions: 'Formateur / Responsable formation\nÀ l’issue de la session',
  });

  rows.push({
    categorie: 'Suivi & recyclage',
    situationConstatee: 'Périodicité de validité et maintien des compétences',
    actionsRecommandees: `Réaliser des observations sur le terrain pour vérifier l'appropriation des acquis et planifier le recyclage (${recyclageLabel.toLowerCase()}).`,
    pilotageActions: `Responsables hiérarchiques / HSSES\n${recyclageLabel}`,
  });

  return rows;
}

/**
 * Builds an automated Section 8 Conclusion générale aligned with the syllabus objectives & session results
 */
export function buildConclusionFromReport(
  report: TrainingReport,
  customObjectifs?: string,
  matchedCourse?: SyllabusItem
): string {
  const cleanTitle = (report.intitule || 'Formation professionnelle').trim();
  const course = matchedCourse || findSyllabusByTitle(cleanTitle);
  const rawObjectifs = (
    customObjectifs !== undefined ? customObjectifs : report.objectifs || course?.Objectifs || ''
  ).trim();
  const objectivesClause = formatObjectivesLowerClause(rawObjectifs);
  const daysCount = getSessionDaysCount(report.duree);

  const dateClause = report.dates
    ? daysCount === 1
      ? ` organisée le ${report.dates}${report.lieu ? ` au ${report.lieu}` : ''},`
      : report.dates.toLowerCase().startsWith('du ')
      ? ` organisée ${report.dates.toLowerCase()}${report.lieu ? ` au ${report.lieu}` : ''},`
      : ` organisée les ${report.dates}${report.lieu ? ` au ${report.lieu}` : ''},`
    : '';

  const activeRule = getCourseEvaluationRule(cleanTitle, report.noteMax);
  const evalStats = calculateEvaluationStats(
    report.evaluations || [],
    activeRule.passThreshold,
    activeRule.noteMax,
    cleanTitle
  );

  const introSentence = objectivesClause
    ? `La formation « ${cleanTitle} »,${dateClause} animée par ${report.formateur || 'RAKOTOARISON Rico'}, avait pour objectifs de ${objectivesClause}.`
    : `La formation « ${cleanTitle} »,${dateClause} animée par ${report.formateur || 'RAKOTOARISON Rico'}, a permis aux participants de consolider leurs connaissances et compétences opérationnelles.`;

  const evalSentence =
    evalStats.participantsEvalues > 0
      ? `À l'issue de l'évaluation des acquis, ${evalStats.participantsReussite} participant${evalStats.participantsReussite > 1 ? 's' : ''} sur ${evalStats.participantsEvalues} (${evalStats.tauxReussite} %) ${evalStats.participantsReussite > 1 ? 'ont' : 'a'} atteint le seuil de réussite (${activeRule.seuilReussiteLabel}). L'enquête de satisfaction enregistre un taux global de ${report.tauxSatisfactionGlobal} %.`
      : `L'enquête de satisfaction enregistre un taux global de ${report.tauxSatisfactionGlobal} %.`;

  const closingSentence =
    'La mise en application régulière des acquis sur le terrain et le suivi des recommandations formulées permettront de pérenniser durablement les compétences développées.';

  return `${introSentence}\n\n${evalSentence}\n\n${closingSentence}`;
}

/**
 * Automates report sections (programmeIntro, planActions, conclusionGenerale) from the active objectives
 */
export function applyObjectivesAutomationToReport(
  existingReport: TrainingReport,
  nextObjectifs: string,
  matchedCourse?: SyllabusItem
): TrainingReport {
  const course = matchedCourse || findSyllabusByTitle(existingReport.intitule);
  const updatedWithObj: TrainingReport = {
    ...existingReport,
    objectifs: nextObjectifs,
    programmeIntro: buildProgrammeIntro(
      existingReport.intitule,
      existingReport.duree,
      nextObjectifs
    ),
    planActions: buildActionPlanFromSyllabus(
      existingReport.intitule,
      nextObjectifs,
      course
    ),
  };

  return {
    ...updatedWithObj,
    conclusionGenerale: buildConclusionFromReport(
      updatedWithObj,
      nextObjectifs,
      course
    ),
  };
}

export function parseTheoreticalModuleItem(itemStr: string): PracticalModule {
  const match = itemStr.match(/^([^(]+)(?:\((.+)\))?$/);
  if (!match) {
    return { titre: itemStr.trim(), points: [] };
  }
  const titre = match[1].trim();
  const subRaw = match[2] ? match[2].trim() : '';
  const points = subRaw
    ? subRaw
        .split(/[,;]/)
        .map((s) => s.trim().replace(/^[-•*]\s*/, ''))
        .filter((s) => s.length > 0)
        .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    : [];
  return { titre, points };
}

export function resolveTheoreticalModules(report: TrainingReport): PracticalModule[] {
  if (
    Array.isArray(report.sessionTheoriqueModules) &&
    report.sessionTheoriqueModules.length > 0
  ) {
    return report.sessionTheoriqueModules;
  }
  const points = report.sessionTheoriquePoints || [];
  return points.map(parseTheoreticalModuleItem);
}

export function resolveSessionTitles(report: TrainingReport): {
  theoriqueTitle: string;
  pratiqueTitle: string;
} {
  const daysCount = getSessionDaysCount(report.duree);
  const rawTheo = (report.sessionTheoriqueTitre || '').trim();
  const rawPrat = (report.sessionPratiqueTitre || '').trim();

  let theoriqueTitle = rawTheo;
  let pratiqueTitle = rawPrat;

  if (
    !theoriqueTitle ||
    /session th[eé]orique/i.test(theoriqueTitle) ||
    /partie th[eé]orique/i.test(theoriqueTitle)
  ) {
    theoriqueTitle = daysCount > 1 ? 'PARTIE THÉORIQUE – JOUR 1' : 'PARTIE THÉORIQUE';
  }
  if (
    !pratiqueTitle ||
    /session pratique/i.test(pratiqueTitle) ||
    /partie pratique/i.test(pratiqueTitle)
  ) {
    pratiqueTitle = daysCount > 1 ? 'PARTIE PRATIQUE – JOUR 2' : 'PARTIE PRATIQUE';
  }

  return {
    theoriqueTitle: theoriqueTitle.toUpperCase(),
    pratiqueTitle: pratiqueTitle.toUpperCase(),
  };
}

/**
 * Applies a selected training syllabus to an existing or blank report,
 * automatically adjusting 1-day vs 2-day session dates, objectives, programme,
 * evaluation scale, recommendations, and conclusion.
 */
export function applySyllabusToReport(
  course: SyllabusItem,
  existingReport: TrainingReport
): TrainingReport {
  const theoreticalPoints = splitIntoPoints(course['Programme théorique']);
  const theoreticalModules =
    Array.isArray(course.sessionTheoriqueModules) &&
    course.sessionTheoriqueModules.length > 0
      ? course.sessionTheoriqueModules.map((mod) => ({
          titre: mod.titre,
          points: [...mod.points],
        }))
      : theoreticalPoints.map(parseTheoreticalModuleItem);

  const practicalModules =
    !hasNoPracticalSession(course['Programme pratique']) &&
    Array.isArray(course.sessionPratiqueModules) &&
    course.sessionPratiqueModules.length > 0
      ? course.sessionPratiqueModules.map((mod) => ({
          titre: mod.titre,
          points: [...mod.points],
        }))
      : parsePracticalModules(course['Programme pratique']);
  const methodes = course['Méthodes pédagogiques']
    ? splitIntoPoints(course['Méthodes pédagogiques'])
    : practicalModules.length > 0
    ? [
        'Projection de présentations PowerPoint.',
        'Mise à disposition du support de cours.',
        'Quiz de vérification des connaissances.',
        'Présentation des équipements de protection et de sécurité.',
        'Démonstrations et exercices pratiques sur site.',
      ]
    : [
        'Projection de présentations PowerPoint.',
        'Mise à disposition du support de cours.',
        'Échanges interactifs et études de situations.',
        'Quiz de vérification des connaissances.',
      ];

  const duree = course['Durée'] || existingReport.duree;
  const courseObjectifs = course.Objectifs || existingReport.objectifs;
  const programmeIntro = buildProgrammeIntro(
    course.Formation,
    duree,
    courseObjectifs
  );
  const daysCount = getSessionDaysCount(duree);
  const { dateDebut } = resolveReportSessionDates(existingReport);
  const dateFin = daysCount > 1 ? addDaysToIso(dateDebut, daysCount - 1) : dateDebut;

  const isSwitchingCourse =
    normalizeForComparison(existingReport.intitule) !==
    normalizeForComparison(course.Formation);
  const isDefaultMikaVigilance =
    (existingReport.pointVigilanceIndividuel || '').includes('Mika RASOLOFOJAONA') &&
    !(existingReport.evaluations || []).some(
      (e) =>
        e.nom.toLowerCase().includes('mika') &&
        (e.observation || '').toLowerCase().includes('habitude à corriger')
    );

  const baseReport: TrainingReport = {
    ...existingReport,
    intitule: course.Formation,
    formateur: 'RAKOTOARISON Rico',
    duree,
    objectifs: courseObjectifs,
    programmeIntro,
    sessionTheoriqueTitre: daysCount > 1 ? 'PARTIE THÉORIQUE – JOUR 1' : 'PARTIE THÉORIQUE',
    sessionTheoriquePoints:
      theoreticalPoints.length > 0
        ? theoreticalPoints
        : [
            "Cadre réglementaire et engagement HSSES de l'entreprise",
            'Principes fondamentaux et gestion des risques',
            'Identification et utilisation des équipements',
          ],
    sessionTheoriqueModules: theoreticalModules,
    sessionPratiqueTitre: daysCount > 1 ? 'PARTIE PRATIQUE – JOUR 2' : 'PARTIE PRATIQUE',
    sessionPratiqueModules: practicalModules,
    methodesPedagogiques: methodes,
    planActions: buildActionPlanFromSyllabus(
      course.Formation,
      courseObjectifs,
      course
    ),
    pointVigilanceIndividuel:
      isSwitchingCourse && isDefaultMikaVigilance
        ? ''
        : existingReport.pointVigilanceIndividuel,
  };

  const syncedReport = updateReportWithSessionDates(
    baseReport,
    dateDebut,
    dateFin,
    daysCount
  );

  const parsedCourseMax = course['Note max']
    ? parseFloat(String(course['Note max']).replace(',', '.'))
    : undefined;
  const evaluatedReport = applyCourseEvaluationRuleToReport(
    syncedReport,
    course.Formation,
    parsedCourseMax && Number.isFinite(parsedCourseMax) ? parsedCourseMax : undefined
  );

  return {
    ...evaluatedReport,
    conclusionGenerale: buildConclusionFromReport(
      evaluatedReport,
      courseObjectifs,
      course
    ),
  };
}
