import syllabusJson from '../data/syllabusData.json' with { type: 'json' };
import type {
  ActionPlanRow,
  SatisfactionParticipant,
  SyllabusItem,
} from '../types/report.ts';
import { normalizeForComparison } from './evaluationHelper.ts';

export const CRITERIA_SYNTHESIS_LABELS: Record<
  'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g',
  string
> = {
  a: "l'accueil, l'organisation et le déroulement global",
  b: "l'atteinte des objectifs pédagogiques",
  c: "l'adéquation et la clarté du contenu",
  d: 'la pédagogie et la clarté du formateur',
  e: 'la maîtrise technique du formateur',
  f: 'la qualité des supports et outils pédagogiques',
  g: "l'utilité pratique des compétences au poste de travail",
};

/**
 * Cleans an individual open-text response from an Excel survey cell.
 * Filters out non-responses such as "Aucun", "Aucuns", "Aucune", "RAS", "Rien", "Néant", "N/A", "-", etc.
 */
export function cleanFeedbackComment(raw: unknown): string {
  if (raw === undefined || raw === null) return '';
  let text = String(raw)
    .replace(/\r?\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[-•*–—\d.)\s]+/, '')
    .trim();

  if (!text) return '';

  // Fix spaces before French punctuation marks (e.g. "professionnelle , possible" -> "professionnelle, possible")
  text = text.replace(/\s+([,.;:!?])/g, '$1').trim();

  // Check normalized bare string against empty/negative placeholder responses
  const bare = text
    .toLowerCase()
    .replace(/[.!?;:,…()[\]"'«»\s]+$/g, '')
    .replace(/^[.!?;:,…()[\]"'«»\s]+/g, '')
    .trim();

  if (!bare || bare.length <= 1) return '';

  const nonFeedbackPatterns: RegExp[] = [
    /^aucun(e|s|es)?(\s+(point|points|commentaire|commentaires|remarque|remarques|suggestion|suggestions|retour|retours|élément|éléments|element|elements|avis|besoin|attente))?$/i,
    /^r\.?\s*a\.?\s*s\.?$/i,
    /^rien(\s+(à|a)\s+signaler|\s+de\s+(spécial|special|particulier|plus))?$/i,
    /^n[eé]ant$/i,
    /^n\/?a$/i,
    /^s\.?\s*o\.?$/i,
    /^sans\s+(objet|commentaire|remarque|avis)$/i,
    /^pas\s+de\s+(suggestion|suggestions|commentaire|commentaires|remarque|remarques|retour|point)$/i,
    /^(non|ok|x)$/i,
    /^[-–—_./*#?0-9]+$/,
  ];

  if (nonFeedbackPatterns.some((re) => re.test(bare))) {
    return '';
  }

  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Cleans and deduplicates an array of qualitative survey comments
 */
export function deduplicateComments(entries: Array<string | undefined>): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const item of entries) {
    const cleaned = cleanFeedbackComment(item);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase().replace(/[.!?;:,]+$/g, '').trim();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(cleaned);
    }
  }

  return result;
}

/**
 * Joins multiple cleaned French clauses into a single cohesive paragraph
 */
function joinCleanedClauses(clauses: string[]): string {
  if (clauses.length === 0) return '';

  const normalizedClauses = clauses.map((c, idx) => {
    const trimmed = c.replace(/[;\s]+$/g, '').trim();
    if (idx === 0) {
      return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
    }
    // Lowercase first letter after semicolon unless it's an acronym (e.g. "EPI", "HSSES", "SFI")
    const firstWord = trimmed.split(/\s+/)[0] || '';
    const isAcronym =
      firstWord.length >= 2 && firstWord === firstWord.toUpperCase() && /[A-Z]/.test(firstWord);
    const body = isAcronym
      ? trimmed
      : trimmed.charAt(0).toLowerCase() + trimmed.slice(1);
    // Avoid double sentence punctuation before semicolon
    return body.replace(/\.+$/g, '');
  });

  if (normalizedClauses.length > 1) {
    normalizedClauses[0] = normalizedClauses[0].replace(/\.+$/g, '');
  }

  const joined = normalizedClauses.join(' ; ');
  if (/[.!?]$/.test(joined)) {
    return joined;
  }
  return `${joined}.`;
}

export interface SynthesisInput {
  rows: SatisfactionParticipant[];
  tauxGlobal?: number;
  pointsFortsList?: string[];
  suggestionsList?: string[];
  courseTitle?: string;
}

export interface SynthesisOutput {
  pointsForts: string;
  suggestions: string;
  recommandations: ActionPlanRow[];
  conclusion: string;
}

/**
 * Automatically synthesizes "Principaux points forts exprimés", "Suggestions recueillies",
 * recommendations, and conclusion from the Excel satisfaction ratings (A-G) and respondent comments.
 */
export function synthesizeSatisfactionFeedback({
  rows,
  tauxGlobal,
  pointsFortsList = [],
  suggestionsList = [],
  courseTitle,
}: SynthesisInput): SynthesisOutput {
  const safeRows = rows || [];
  const count = safeRows.length;
  const keys: Array<'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g'> = [
    'a',
    'b',
    'c',
    'd',
    'e',
    'f',
    'g',
  ];

  const stats = keys.map((k) => {
    const avg =
      count > 0
        ? Math.round(
            (safeRows.reduce((sum, r) => sum + (Number(r[k]) || 0), 0) / count) * 100
          ) / 100
        : 3;
    return {
      key: k,
      letter: k.toUpperCase(),
      label: CRITERIA_SYNTHESIS_LABELS[k],
      avg,
      avgFormatted: avg.toFixed(2).replace('.', ','),
    };
  });

  const computedGlobalAvg =
    stats.reduce((sum, s) => sum + s.avg, 0) / (stats.length || 1);
  const effectiveTaux =
    typeof tauxGlobal === 'number' && !isNaN(tauxGlobal)
      ? tauxGlobal
      : Math.round((computedGlobalAvg / 4) * 100);

  const sortedDesc = [...stats].sort((x, y) => y.avg - x.avg);
  const sortedAsc = [...stats].sort((x, y) => x.avg - y.avg);

  const topCriteria = sortedDesc.filter((s) => s.avg >= 3.5).slice(0, 3);
  const weakCriteria = sortedAsc.filter((s) => s.avg < 3.5).slice(0, 2);
  const lowestCriterion = sortedAsc[0];

  const cleanStrengths = deduplicateComments([
    ...pointsFortsList,
    ...safeRows.map((r) => r.pointsForts),
  ]);

  const cleanSuggestions = deduplicateComments([
    ...suggestionsList,
    ...safeRows.map((r) => r.suggestions),
  ]);

  // 1. Build "Principaux points forts exprimés"
  let pointsForts = '';
  if (cleanStrengths.length > 0) {
    const lines = cleanStrengths.map((s) => {
      const trimmed = s.replace(/[.!?;\s]+$/g, '').trim();
      const cap = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
      return `• ${cap}.`;
    });
    if (topCriteria.length > 0) {
      const topHighlight = topCriteria
        .slice(0, 2)
        .map((c) => `${c.label} (${c.avgFormatted}/4)`)
        .join(' et ');
      lines.push(`• Appréciation particulièrement élevée sur ${topHighlight}.`);
    }
    pointsForts = lines.join('\n');
  } else if (count > 0) {
    const topText =
      topCriteria.length > 0
        ? topCriteria.map((c) => `${c.label} (${c.avgFormatted}/4)`).join(', ')
        : `${sortedDesc[0].label} (${sortedDesc[0].avgFormatted}/4)`;
    pointsForts = `• Très bonne appréciation globale de la session (${effectiveTaux} % de satisfaction sur ${count} participant${count > 1 ? 's' : ''}), marquée notamment par ${topText}.`;
  } else {
    pointsForts =
      "• Bonne réception d'ensemble de la session, notamment sur l'utilité pratique des acquis et l'accompagnement pédagogique du formateur.";
  }

  // 2. Build "Suggestions recueillies"
  let suggestions = '';
  if (cleanSuggestions.length > 0) {
    const lines = cleanSuggestions.map((s) => {
      const trimmed = s.replace(/[.!?;\s]+$/g, '').trim();
      const cap = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
      return `• ${cap}.`;
    });
    if (lowestCriterion && lowestCriterion.avg < 3.6) {
      lines.push(`• Axe quantitatif le plus perfectible : ${lowestCriterion.label} à ${lowestCriterion.avgFormatted}/4.`);
    }
    suggestions = lines.join('\n');
  } else if (count > 0) {
    if (weakCriteria.length > 0) {
      const weakText = weakCriteria
        .map((c) => `${c.label} (${c.avgFormatted}/4)`)
        .join(' et ');
      suggestions = `• Aucune suggestion écrite spécifique formulée ; l'analyse des notes invite toutefois à renforcer en priorité ${weakText}.`;
    } else {
      suggestions = `• Aucune remarque bloquante ni réserve majeure exprimée ; les participants encouragent le maintien des mises en situation pratiques (critère le plus perfectible : ${lowestCriterion.label} à ${lowestCriterion.avgFormatted}/4).`;
    }
  } else {
    suggestions =
      '• Aucune suggestion particulière recueillie à l’issue de la session.';
  }

  // 3. Build data-driven Recommendations
  const recommendations: ActionPlanRow[] = [
    {
      categorie: 'Compétences pratiques',
      situationConstatee: 'Nécessité de consolidation sur le terrain',
      actionsRecommandees:
        'Consolider les acquis par des mises en situation régulières sur le terrain et privilégier une approche interactive lors des sessions.',
      pilotageActions: 'Responsable opérationnel / formateur\nÀ planifier selon les besoins',
    },
  ];

  const supportsAvg = stats.find((s) => s.key === 'f')?.avg ?? 4;
  const mentionsMedia = cleanSuggestions.some((s) =>
    /vid[eé]o|animation|support|visuel|jeu|interactif/i.test(s)
  );
  if (supportsAvg < 3.6 || mentionsMedia) {
    recommendations.push({
      categorie: 'Supports & animation',
      situationConstatee: 'Retours sur les supports pédagogiques et l’animation',
      actionsRecommandees:
        'Enrichir les supports de formation avec davantage de visuels, vidéos ou animations et intégrer des séquences interactives pour maintenir l’attention.',
      pilotageActions: 'Formateur / Responsable formation\nAvant la prochaine session',
    });
  }

  if (cleanSuggestions.length > 0) {
    recommendations.push({
      categorie: 'Adaptation du contenu',
      situationConstatee: 'Remarques spécifiques formulées par les participants',
      actionsRecommandees: `Prendre en compte les retours spécifiques exprimés par les participants (${cleanSuggestions[0].replace(/[.!?]+$/, '')}).`,
      pilotageActions: 'Formateur (RAKOTOARISON Rico)\nMise à jour du module',
    });
  }

  recommendations.push({
    categorie: 'Suivi post-formation',
    situationConstatee: 'Vérification de l’application des bonnes pratiques',
    actionsRecommandees:
      'Réaliser des observations sur le terrain afin de vérifier l’application effective des bonnes pratiques au poste de travail.',
    pilotageActions: 'Responsables hiérarchiques / HSE\nSuivi périodique',
  });

  // 4. Build Conclusion aligned with syllabus objectives
  const titleLabel = courseTitle ? ` « ${courseTitle} »` : '';
  const matchedCourse = courseTitle
    ? (syllabusJson as SyllabusItem[]).find(
        (c) =>
          normalizeForComparison(c.Formation) ===
          normalizeForComparison(courseTitle)
      )
    : undefined;
  const rawSyllabusObj = (matchedCourse?.Objectifs || '').trim().replace(/\.+$/, '');
  const objLowerClause = rawSyllabusObj
    ? rawSyllabusObj
        .split(';')
        .map((c) => c.trim().replace(/\.+$/, ''))
        .filter(Boolean)
        .map((c) => {
          const fw = c.split(/\s+/)[0] || '';
          const isAcronym = fw.length >= 2 && fw === fw.toUpperCase() && /[A-Z]/.test(fw);
          return isAcronym ? c : c.charAt(0).toLowerCase() + c.slice(1);
        })
        .join(' ; ')
    : '';
  const objectiveAlignmentSentence = objLowerClause
    ? ` Les résultats obtenus confirment la progression des participants vis-à-vis des objectifs du module (${objLowerClause}).`
    : '';

  const conclusion = `L'enquête de satisfaction relative à la formation${titleLabel} (${count} participant${count > 1 ? 's' : ''} évalué${count > 1 ? 's' : ''}) fait ressortir un taux de satisfaction global de ${effectiveTaux} %. ${pointsForts}${objectiveAlignmentSentence}\n\n${suggestions} La prise en compte de ces retours et le suivi régulier sur le terrain contribueront à renforcer durablement l'efficacité des actions de formation.`;

  return {
    pointsForts,
    suggestions,
    recommandations: recommendations,
    conclusion,
  };
}
