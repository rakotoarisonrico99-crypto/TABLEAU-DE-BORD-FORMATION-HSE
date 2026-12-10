import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { ModuleCode } from '../data/hse2026Data';
import { SyllabusItem } from '../types/report';
import {
  allSyllabusCourses,
  findSyllabusByTitle,
  hasNoPracticalSession,
  parseObjectiveItems,
  splitIntoPoints,
} from './syllabusHelper';
import { normalizeForComparison } from './evaluationHelper';
import { expandFonctionAbbreviation } from './fonctionFormatter';

export interface CertificateParticipant {
  numeroCertificat?: string;
  matricule?: string;
  nomPrenoms: string;
  fonction?: string;
  dateFormation?: string;
  dateFin?: string;
  lieuFormation?: string;
  sessionId?: string;
  moduleLabel?: string;
  statutGlobal?: string;
  verificationUrl?: string;
  moyenne?: number;
  noteMax?: number;
  seuilMinimum?: number;
  resultatEvaluation?: string;
  eligibleCertificat?: boolean;
  qrCardSharepointUrl?: string;
  sharepointCertUrl?: string;
}

export interface CertificateSyllabusData {
  displayTitle: string;
  syllabusTitle: string;
  dureeText: string;
  validityYears: number;
  hasPractical: boolean;
  objectives: string[];
  programLeft: string[];
  programRight: string[];
  validationItems: string[];
  methodsLeft: string[];
  methodsRight: string[];
}

export interface CertificateDesignConfig {
  navyHex: string;
  lightBlueHex: string;
  yellowHex: string;
  backgroundHex: string;
  borderStyle: 'yas_l_bars' | 'full_frame' | 'double_gold' | 'minimal';
  borderThickness: number;
  fontFamily: 'helvetica' | 'times' | 'courier';
  titleFontSizePt: number;
  nameFontSizePt: number;
  moduleFontSizePt: number;
  logoWidthMm: number;
  logoOffsetXMm: number;
  logoOffsetYMm: number;
  nameOffsetYMm: number;
  moduleOffsetYMm: number;
  dateOffsetYMm: number;
  signatureOffsetYMm: number;
  signatureGapMm: number;
  showWatermarkGrid: boolean;
  showVerificationSeal: boolean;
  customSubtitle: string;
  footerLegalNote: string;
}

export const DEFAULT_CERTIFICATE_DESIGN: CertificateDesignConfig = {
  navyHex: '#00367C',
  lightBlueHex: '#5E99D1',
  yellowHex: '#FFD100',
  backgroundHex: '#FFFFFF',
  borderStyle: 'yas_l_bars',
  borderThickness: 1.55,
  fontFamily: 'helvetica',
  titleFontSizePt: 22,
  nameFontSizePt: 20,
  moduleFontSizePt: 18.5,
  logoWidthMm: 24.5,
  logoOffsetXMm: 0,
  logoOffsetYMm: 0,
  nameOffsetYMm: 0,
  moduleOffsetYMm: 0,
  dateOffsetYMm: 0,
  signatureOffsetYMm: 0,
  signatureGapMm: 0,
  showWatermarkGrid: false,
  showVerificationSeal: false,
  customSubtitle: 'pour sa participation réussie à la session de formation',
  footerLegalNote:
    '*Sous réserve du maintien des compétences et des recyclages prévus par Yas Madagascar',
};

export const CERTIFICATE_COLORS = {
  navyHex: '#00367C',
  navyRgb: [0, 54, 124] as const,
  lightBlueHex: '#5E99D1',
  lightBlueRgb: [94, 153, 209] as const,
  yellowHex: '#FFD100',
  yellowRgb: [255, 209, 0] as const,
  badgeSlateHex: '#4A6B94',
  badgeSlateRgb: [74, 107, 148] as const,
};

export const MODULE_CODE_TO_SYLLABUS: Record<string, string> = {
  TH: 'Travail en hauteur et protection contre les chutes',
  OPSH: 'Opération et sauvetage en hauteur',
  OPLC: 'Opération et levage avec cordage',
  MGG: 'Mécanisme et gestion des griefs et doléances',
  EVAC: 'Évacuation incendie',
  EVAL: 'Évaluation des risques',
  EPI: 'Équipier de première intervention',
  GPW: 'Gestes et postures au travail',
  IGE: "Inspection et gestion des équipements d'escalade",
  EXSH: 'Opération et sauvetage en hauteur',
  H0B0: "Préparation à l'habilitation électrique H0B0",
};

const MODULE_CODE_TO_DISPLAY_TITLE: Record<string, string> = {
  TH: 'TRAVAIL EN HAUTEUR',
  OPSH: 'OPÉRATION ET SAUVETAGE EN HAUTEUR',
  OPLC: 'OPÉRATION ET LEVAGE AVEC CORDAGE',
  MGG: 'MÉCANISMES DE GESTION DES GRIEFS',
  EVAC: 'ÉVACUATION INCENDIE',
  EVAL: 'ÉVALUATION DES RISQUES',
  EPI: 'ÉQUIPIER DE PREMIÈRE INTERVENTION',
  GPW: 'GESTES ET POSTURES AU TRAVAIL',
  IGE: 'INSPECTION ET GESTION DES ÉQUIPEMENTS',
  EXSH: 'EXERCICE - SAUVETAGE EN HAUTEUR',
  H0B0: 'HABILITATION ÉLECTRIQUE H0B0',
};

export function sanitizeFileNameSegment(raw?: string): string {
  if (!raw) return 'Sans_nom';
  return (
    raw
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[/\\:*?"<>|]/g, '-')
      .replace(/\s+/g, '_')
      .replace(/_+/g, '_')
      .replace(/^[_-]+|[_-]+$/g, '') || 'Sans_nom'
  );
}

export function resolveModuleCodeFromLabel(moduleLabel?: string): string | undefined {
  if (!moduleLabel) return undefined;
  const norm = normalizeForComparison(moduleLabel);
  if (!norm) return undefined;

  for (const code of Object.keys(MODULE_CODE_TO_DISPLAY_TITLE)) {
    if (normalizeForComparison(code) === norm) return code;
  }
  if (norm.includes('sauvetage')) return norm.includes('exercice') ? 'EXSH' : 'OPSH';
  if (norm.includes('travail en hauteur')) return 'TH';
  if (norm.includes('levage')) return 'OPLC';
  if (norm.includes('grief')) return 'MGG';
  if (norm.includes('evacuation')) return 'EVAC';
  if (norm.includes('evaluation') || norm.includes('risque')) return 'EVAL';
  if (norm.includes('equipier') || norm.includes('premiere intervention')) return 'EPI';
  if (norm.includes('geste') || norm.includes('posture')) return 'GPW';
  if (norm.includes('inspection') || norm.includes('escalade') || norm.includes('equipement')) {
    return 'IGE';
  }
  if (norm.includes('h0b0') || norm.includes('electrique')) return 'H0B0';
  return undefined;
}

function sanitizePdfText(str?: string): string {
  if (!str) return '';
  return str
    .replace(/–/g, '-')
    .replace(/—/g, '-')
    .replace(/…/g, '...')
    .replace(/“|”/g, '"')
    .replace(/[\u00A0\u202F\u2009\u2007]/g, ' ')
    .replace(/→/g, '->')
    .replace(/←/g, '<-')
    .replace(/↔/g, '<->')
    .trim();
}

export function findSyllabusForCertificate(
  moduleCode?: ModuleCode | string,
  moduleTitle?: string,
  explicitSyllabusTitle?: string,
): SyllabusItem | undefined {
  if (explicitSyllabusTitle) {
    const byExplicit = findSyllabusByTitle(explicitSyllabusTitle);
    if (byExplicit) return byExplicit;
  }
  if (moduleCode && MODULE_CODE_TO_SYLLABUS[moduleCode]) {
    const byCode = findSyllabusByTitle(MODULE_CODE_TO_SYLLABUS[moduleCode]);
    if (byCode) return byCode;
  }
  if (moduleTitle) {
    const exact = findSyllabusByTitle(moduleTitle);
    if (exact) return exact;
    const norm = normalizeForComparison(moduleTitle);
    const partial = allSyllabusCourses.find((c) => {
      const cNorm = normalizeForComparison(c.Formation);
      return cNorm.includes(norm) || norm.includes(cNorm);
    });
    if (partial) return partial;
  }
  return allSyllabusCourses.find((c) => c.Formation.includes('Travail en hauteur'));
}

function cleanDurationFromSyllabus(rawDur?: string): string {
  if (!rawDur) return '14 heures';
  const hMatch = /(\d+(?:[.,]\d+)?)\s*heures?/i.exec(rawDur);
  if (hMatch) {
    const num = hMatch[1].replace(',', '.');
    return `${num} heure${Number.parseFloat(num) > 1 ? 's' : ''}`;
  }
  return rawDur.trim();
}

function shortenPoint(raw: string, maxLen = 46): string {
  const cleaned = raw
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/\.+$/, '')
    .trim();
  const capped = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  if (capped.length <= maxLen) return capped;
  const cut = capped.slice(0, maxLen);
  const lastSpace = cut.lastIndexOf(' ');
  let result = (lastSpace > 20 ? cut.slice(0, lastSpace) : cut).trim();
  result = result
    .replace(
      /\s+(?:de|du|des|d'|et|ou|à|au|aux|en|sur|pour|par|avec|dans|les|la|le|un|une|vs|à partir|en cas)$/i,
      '',
    )
    .trim();
  return result;
}

const SYLLABUS_OBJECTIVES_MAP: Record<string, string[]> = {
  [normalizeForComparison("Préparation à l'habilitation électrique H0B0")]: [
    'Identifier les dangers du courant électrique',
    'Appliquer les règles de prévention de la norme NF C 18-510',
    'Respecter les limites de l’habilitation électrique B0/H0',
    'Travailler en sécurité à proximité d’installations électriques',
  ],
  [normalizeForComparison('Travail en hauteur et protection contre les chutes')]: [
    'Prévenir les chutes et accidents liés aux travaux en hauteur',
    'Maîtriser les exigences réglementaires applicables',
    'Appliquer les techniques d’accès par cordes',
    'Utiliser correctement les équipements de protection individuelle',
    'Respecter strictement les normes en vigueur',
  ],
  [normalizeForComparison('Opération et sauvetage en hauteur')]: [
    'Intervenir efficacement en situation d’urgence en hauteur',
    'Maîtriser les équipements et le kit de secours en hauteur',
    'Réaliser l’évacuation sécurisée d’une victime suspendue',
    'Respecter le délai d’intervention de 20 minutes maximum',
  ],
  [normalizeForComparison('Opération et levage avec cordage')]: [
    'Réaliser en sécurité des opérations de levage avec cordage (< 250 kg)',
    'Mettre en œuvre les techniques de levage à avantage mécanique',
    'Vérifier les points d’ancrage et les équipements de levage',
    'Assurer la coordination et la sécurité lors des manœuvres de levage',
  ],
  [normalizeForComparison('Équipier de première intervention')]: [
    'Maîtriser les fondamentaux du feu et les moyens d’extinction associés',
    'Identifier et utiliser l’extincteur adapté à chaque classe de feu',
    'Localiser les dispositifs du Système de Sécurité Incendie (SSI)',
    'Mener une intervention rapide, efficace et sécurisée',
    'Respecter les consignes et procédures incendie internes de YAS',
  ],
  [normalizeForComparison('Évacuation incendie')]: [
    'Réagir efficacement lors d’une alarme et évacuation incendie',
    'Appliquer les exigences HSSES de YAS en matière d’évacuation',
    'Maîtriser les procédures, rôles et missions d’évacuation',
    'Assurer la sécurité des occupants lors de l’évacuation',
  ],
  [normalizeForComparison('Évaluation des risques')]: [
    'Maîtriser la méthodologie d’évaluation des risques professionnels',
    'Identifier les dangers et analyser les situations à risques',
    'Évaluer la criticité des risques professionnels rencontrés',
    'Définir et mettre en œuvre les mesures et plans d’action adaptés',
  ],
  [normalizeForComparison('Gestes et postures au travail')]: [
    'Analyser les risques posturaux d’une situation de travail',
    'Corriger sa posture et ses gestes au poste de travail',
    'Proposer des améliorations ergonomiques simples à son poste',
    'Reconnaître les premiers signes de TMS pour les signaler',
  ],
  [normalizeForComparison("Inspection et gestion des équipements d'escalade")]: [
    'Contrôler, entretenir et gérer les équipements contre les chutes',
    'Réaliser les inspections visuelles et fonctionnelles avant utilisation',
    'Identifier les critères d’usure et de mise au rebut des équipements',
    'Prendre les décisions adaptées pour garantir la sécurité',
  ],
  [normalizeForComparison('Mécanisme et gestion des griefs et doléances')]: [
    'Comprendre les mécanismes de réception des griefs et doléances',
    'Appliquer le processus de catégorisation et traitement des griefs',
    'Transmettre les valeurs d’équité et de responsabilité de YAS',
  ],
};

function buildObjectivesList(syllabus?: SyllabusItem, moduleCode?: string): string[] {
  if (syllabus?.Objectifs) {
    const parsed = parseObjectiveItems(syllabus.Objectifs);
    if (parsed.length >= 3) {
      return parsed.slice(0, 5).map((p) => shortenPoint(p, 68));
    }
  }

  if (syllabus?.Formation) {
    const mapped = SYLLABUS_OBJECTIVES_MAP[normalizeForComparison(syllabus.Formation)];
    if (mapped && mapped.length > 0) {
      return mapped;
    }
  }

  if (moduleCode === 'TH') {
    return SYLLABUS_OBJECTIVES_MAP[
      normalizeForComparison('Travail en hauteur et protection contre les chutes')
    ];
  }

  if (!syllabus?.Objectifs) {
    return [
      'Identifier les risques liés à la situation de travail',
      'Maîtriser les exigences réglementaires et normes HSE applicables',
      'Appliquer les procédures opérationnelles de sécurité',
      'Utiliser correctement les équipements de protection adaptés',
      'Adopter les bons réflexes en situation d’intervention',
    ];
  }

  const raw = syllabus.Objectifs
    .replace(
      /^À l['’]issue de (?:cette |la )?formation,\s*(?:le|chaque) (?:participant|collaborateur) (?:saura|sera capable de|pourra|maîtrisera)\s*/i,
      '',
    )
    .replace(
      /^Cette formation (?:a pour objectif(?: principal)? de|vise à)\s*(?:rendre les participants capables de|doter (?:chaque|les) participants? des connaissances et compétences nécessaires pour|familiariser chaque participant avec|qualifier les techniciens pour)?\s*/i,
      '',
    )
    .trim();
  const clauses = raw
    .split(/[,;.]|\bet\b|\bainsi que\b/i)
    .map((s) => s.replace(/^\s*(?:de|d'|à|pour)\s+/i, '').trim())
    .filter((s) => s.length >= 14);

  if (clauses.length >= 2) {
    return clauses.slice(0, 5).map((c) => shortenPoint(c, 68));
  }
  return [shortenPoint(syllabus.Objectifs, 72)];
}

const SYLLABUS_PROGRAM_MAP: Record<string, { left: string[]; right: string[] }> = {
  [normalizeForComparison("Préparation à l'habilitation électrique H0B0")]: {
    left: [
      'Norme NF C 18-510/A1 et habilitation',
      'Principes généraux de prévention',
      'Grandeurs électriques et loi d’Ohm',
      'Effets du choc électrique sur le corps',
      'Chaîne de distribution et schéma TT',
    ],
    right: [
      'Types de contacts et court-circuit',
      'Domaines de tension électrique',
      'Habilitation électrique B0/H0',
      'Distances limites et zones d’accès',
      'Rôles des techniciens habilités B0/H0',
    ],
  },
  [normalizeForComparison('Travail en hauteur et protection contre les chutes')]: {
    left: [
      'Inspection et vérification du matériel',
      'Équipement et ajustement du harnais',
      'Vérification croisée en binôme',
      'Maîtrise des nœuds essentiels',
      'Utilisation des équipements antichute',
    ],
    right: [
      'Installation d’une ligne de vie temporaire',
      'Techniques de déplacement en hauteur',
      'Intervention sur pylônes, mâts et toitures',
      'Gestion du facteur de chute',
      'Respect des normes applicables',
    ],
  },
  [normalizeForComparison('Opération et sauvetage en hauteur')]: {
    left: [
      'Cadre réglementaire du sauvetage',
      'Syndrome du harnais et suspension',
      'Principes et plan de sauvetage',
      'Gestion de la ligne de guidage',
      'Nœuds indispensables au sauvetage',
    ],
    right: [
      'Vérification du harnais et équipements',
      'Kit de sauvetage Rescue Kit / Gravity',
      'Pose de la sangle anti-compression',
      'Simulation chronométrée (< 20 minutes)',
      'Évacuation et prise en charge au sol',
    ],
  },
  [normalizeForComparison('Opération et levage avec cordage')]: {
    left: [
      'Cadre réglementaire HSSES et levage',
      'Équipements et points d’ancrage sûrs',
      'Nœuds essentiels aux opérations de levage',
      'Systèmes à avantage mécanique',
      'Communication durant les manœuvres',
    ],
    right: [
      'Inspection pré-utilisation du matériel',
      'Utilisation de poulies et sangles de levage',
      'Systèmes simples 1:1 et 2:1 (Top/Bottom)',
      'Systèmes complexes 3:1 et combinés',
      'Manœuvres de charges < 250 kg en sécurité',
    ],
  },
  [normalizeForComparison('Équipier de première intervention')]: {
    left: [
      'Cadre réglementaire et rôle de l’EPI',
      'Connaissance du feu et triangle du feu',
      'Classes de feux et propagation',
      'Moyens et agents d’extinction adaptés',
    ],
    right: [
      'Système de Sécurité Incendie (SSI)',
      'Repérage des DM, extincteurs et RIA',
      'Manipulation d’extincteurs (pression)',
      'Simulation pratique sur feu de classe A',
    ],
  },
  [normalizeForComparison('Évacuation incendie')]: {
    left: [
      'Cadre réglementaire et exigences HSSES',
      'Concepts de base de l’évacuation',
      'Dispositifs et matériels d’évacuation',
      'Organisation, rôles et missions',
    ],
    right: [
      'Comportement et consignes d’évacuation',
      'Repérage des issues et cheminements',
      'Points de rassemblement et unités (UP)',
      'Localisation des DM, extincteurs et RIA',
    ],
  },
  [normalizeForComparison('Évaluation des risques')]: {
    left: [
      'Cadre réglementaire et engagement HSSES',
      'Introduction aux risques professionnels',
      'Méthodologie d’évaluation des risques',
      'Identification des dangers sur le terrain',
    ],
    right: [
      'Atelier pratique : analyse sur photos',
      'Analyse des risques et cotation',
      'Détermination des mesures de contrôle',
      'Élaboration du plan d’action correctif',
    ],
  },
  [normalizeForComparison('Gestes et postures au travail')]: {
    left: [
      'Enjeux des gestes et postures au travail',
      'Prévention des TMS au poste de travail',
      'Principes d’économie d’effort et posture',
    ],
    right: [
      'Réglage ergonomique siège, écran et plan',
      'Correction des gestes au quotidien',
      'Exercices d’étirements et pauses actives',
    ],
  },
  [normalizeForComparison("Inspection et gestion des équipements d'escalade")]: {
    left: [
      'Cadre réglementaire et norme ISO 22846',
      'Achat, certification et marquage EPI',
      'Les 3 types d’inspection des équipements',
      'Durée de vie, nettoyage et entretien',
      'Critères d’usure textile et métallique',
    ],
    right: [
      'Checklist visuelle par composant EPI',
      'Critères de rejet et mise au rebut',
      'Inspection cordes, harnais et longes',
      'Contrôle mousquetons, poulies et bloqueurs',
      'Remplissage de la fiche d’inspection',
    ],
  },
  [normalizeForComparison('Mécanisme et gestion des griefs et doléances')]: {
    left: [
      'Cadre réglementaire et valeurs HSSES YAS',
      'Définition des griefs et doléances',
      'Mécanismes de réception et d’écoute',
    ],
    right: [
      'Catégorisation et recevabilité',
      'Processus de traitement et suivi',
      'Principes d’équité et de responsabilité',
    ],
  },
};

function buildProgramColumns(
  syllabus?: SyllabusItem,
  moduleCode?: string,
): { left: string[]; right: string[] } {
  if (syllabus?.sessionTheoriqueModules && syllabus.sessionTheoriqueModules.length > 0) {
    const theoItems = syllabus.sessionTheoriqueModules
      .map((m) => (m.titre ? shortenPoint(m.titre, 43) : ''))
      .filter(Boolean);
    const pracItems: string[] = [];
    if (syllabus.sessionPratiqueModules && syllabus.sessionPratiqueModules.length > 0) {
      syllabus.sessionPratiqueModules.forEach((m) => {
        if (m.titre) pracItems.push(shortenPoint(m.titre, 43));
      });
    }
    const combined = [...theoItems, ...pracItems];
    if (combined.length >= 4) {
      const capped = combined.slice(0, 10);
      const mid = Math.ceil(capped.length / 2);
      return { left: capped.slice(0, mid), right: capped.slice(mid) };
    }
  }

  if (syllabus?.Formation) {
    const mapped = SYLLABUS_PROGRAM_MAP[normalizeForComparison(syllabus.Formation)];
    if (mapped) return mapped;
  }

  if (moduleCode === 'TH') {
    return SYLLABUS_PROGRAM_MAP[
      normalizeForComparison('Travail en hauteur et protection contre les chutes')
    ];
  }

  const theoItems: string[] = [];
  if (syllabus?.['Programme théorique']) {
    splitIntoPoints(syllabus['Programme théorique']).forEach((pt) => {
      theoItems.push(shortenPoint(pt, 43));
    });
  }

  const pracItems: string[] = [];
  if (syllabus?.['Programme pratique'] && !hasNoPracticalSession(syllabus['Programme pratique'])) {
    splitIntoPoints(syllabus['Programme pratique']).forEach((pt) => {
      pracItems.push(shortenPoint(pt, 43));
    });
  }

  const combined = [...theoItems, ...pracItems].filter(Boolean);
  if (combined.length === 0) {
    return {
      left: [
        'Cadre réglementaire et politique HSSES',
        'Identification et analyse des risques',
        'Équipements de protection et normes',
      ],
      right: [
        'Procédures d’intervention sécurisées',
        'Exercices pratiques et mises en situation',
        'Contrôles et bonnes pratiques terrain',
      ],
    };
  }

  const capped = combined.slice(0, 10);
  const mid = Math.ceil(capped.length / 2);
  return { left: capped.slice(0, mid), right: capped.slice(mid) };
}

export function resolveCertificateSyllabusData(
  moduleCode?: ModuleCode | string,
  moduleTitle?: string,
  explicitSyllabusTitle?: string,
): CertificateSyllabusData {
  const syllabus = findSyllabusForCertificate(moduleCode, moduleTitle, explicitSyllabusTitle);
  const hasPractical = syllabus ? !hasNoPracticalSession(syllabus['Programme pratique']) : true;

  const displayTitle =
    (moduleTitle && moduleTitle.trim() ? moduleTitle.trim().toUpperCase() : '') ||
    (moduleCode && MODULE_CODE_TO_DISPLAY_TITLE[moduleCode]) ||
    syllabus?.Formation.toUpperCase() ||
    'TRAVAIL EN HAUTEUR';

  const validStr = syllabus?.["Validité de l'attestation"] || '2 ans';
  const validMatch = /(\d+)/.exec(validStr);
  const validityYears = validMatch ? Number.parseInt(validMatch[1], 10) : 2;

  const program = buildProgramColumns(syllabus, moduleCode);

  return {
    displayTitle,
    syllabusTitle: syllabus?.Formation || moduleTitle || displayTitle,
    dureeText: cleanDurationFromSyllabus(syllabus?.Durée),
    validityYears,
    hasPractical,
    objectives: buildObjectivesList(syllabus, moduleCode),
    programLeft: program.left,
    programRight: program.right,
    validationItems: hasPractical
      ? ['Évaluation théorique', 'Évaluation pratique', 'Respect des critères de réussite définis']
      : ['Évaluation théorique', 'Respect des critères de réussite définis'],
    methodsLeft: ['Exposés interactifs', 'Études de cas'],
    methodsRight: hasPractical
      ? ['Exercices pratiques', 'Mises en situation']
      : ['Analyses de risques', 'Mises en situation'],
  };
}

export function formatIsoToFrenchDate(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (iso) {
    return `${iso[3]}/${iso[2]}/${iso[1]}`;
  }
  return trimmed;
}

export function addYearsToFrenchDate(frDate: string, years: number): string {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(frDate.trim());
  if (!m) return '';
  const nextYear = Number.parseInt(m[3], 10) + years;
  return `${m[1]}/${m[2]}/${nextYear}`;
}

export function buildCertificateDateInfo(
  dateDebutRaw: string,
  dateFinRaw: string | undefined,
  lieuText: string,
  validityYears: number,
): {
  sentence: string;
  dateFormationLabel: string;
  dateDelivrance: string;
  dateValidite: string;
} {
  const d1 = formatIsoToFrenchDate(dateDebutRaw) || '15/10/2026';
  const d2 = formatIsoToFrenchDate(dateFinRaw);
  const cleanLieu = (lieuText || 'Yas Madagascar').trim();

  let sentence = '';
  let dateFormationLabel = d1;
  let refDate = d1;

  if (d2 && d2 !== d1) {
    sentence = `Effectuée du ${d1} au ${d2} au sein de ${cleanLieu}.`;
    dateFormationLabel = `Du ${d1} au ${d2}`;
    refDate = d2;
  } else if (/^\d{4}$/.test(d1)) {
    sentence = `Effectuée en ${d1} au sein de ${cleanLieu}.`;
    dateFormationLabel = d1;
    refDate = `31/12/${d1}`;
  } else if (/du\s+.+\s+au\s+/i.test(d1)) {
    const cleanRange = d1.replace(/^du\s+/i, '').trim();
    sentence = `Effectuée du ${cleanRange} au sein de ${cleanLieu}.`;
    dateFormationLabel = `Du ${cleanRange}`;
    const lastDateMatch = /(\d{2}\/\d{2}\/\d{4})\s*$/.exec(cleanRange);
    refDate = lastDateMatch ? lastDateMatch[1] : '16/10/2026';
  } else {
    sentence = `Effectuée le ${d1} au sein de ${cleanLieu}.`;
    dateFormationLabel = d1;
  }

  const dateDelivrance = /^\d{2}\/\d{2}\/\d{4}$/.test(refDate) ? refDate : '16/10/2026';
  const dateValidite = addYearsToFrenchDate(dateDelivrance, validityYears) || '16/10/2028';

  return { sentence, dateFormationLabel, dateDelivrance, dateValidite };
}

export type CertificateQrMode = 'text' | 'url';

export function isPrivatePreviewOrigin(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location?.hostname || '';
  return host.startsWith('ais-dev-') || host.startsWith('ais-pre-');
}

export function buildLocalFallbackCertId(
  participant: CertificateParticipant,
  dateDelivrance: string,
): string {
  const raw = `${participant.matricule || '0'}-${participant.nomPrenoms}-${dateDelivrance}`;
  let h = 2166136261;
  for (let i = 0; i < raw.length; i += 1) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `YAS-HSE-${(h >>> 0).toString(16).toUpperCase().padStart(8, '0')}`;
}

export function validateManualVerificationUrl(raw?: string): {
  valid: boolean;
  trimmed: string;
  error?: string;
} {
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    return {
      valid: false,
      trimmed: '',
      error: 'Veuillez saisir le « LIEN URL DE VÉRIFICATION DU CERTIFICAT ».',
    };
  }
  try {
    const u = new URL(trimmed);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') {
      return {
        valid: false,
        trimmed,
        error: 'L’adresse URL doit commencer par https:// ou http://.',
      };
    }
    if (!u.hostname) {
      return {
        valid: false,
        trimmed,
        error: 'Nom de domaine manquant dans l’URL saisie.',
      };
    }
    // Preserve exact admin string verbatim
    return { valid: true, trimmed };
  } catch {
    return {
      valid: false,
      trimmed,
      error: 'Format d’URL invalide (exemple : https://votre-domaine.mg/verify?c=...)',
    };
  }
}

export function buildCertificateQrPayload(
  participant: CertificateParticipant,
  dateDelivrance: string,
  _dateExpiration: string,
  _moduleDisplayTitle?: string,
  _numeroCertificat?: string,
  options?: {
    mode?: CertificateQrMode;
    publicBaseUrl?: string;
    certId?: string;
    manualVerificationUrl?: string;
    requireManualUrl?: boolean;
  },
): string {
  // Always use the exact manually entered verification URL verbatim if provided (§1, §2)
  const manual = (options?.manualVerificationUrl ?? participant.verificationUrl ?? '').trim();
  if (manual) {
    return manual;
  }
  if (options?.requireManualUrl) {
    return '';
  }

  const customBase = (options?.publicBaseUrl || '').trim().replace(/\/+$/, '');
  const baseUrl =
    customBase ||
    (typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '');
  const certId = (options?.certId || buildLocalFallbackCertId(participant, dateDelivrance)).trim();

  if (baseUrl) {
    return `${baseUrl}/verify?c=${encodeURIComponent(certId)}`;
  }
  return `/verify?c=${encodeURIComponent(certId)}`;
}

function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') return resolve(null);
    const timer = setTimeout(() => resolve(null), 1500);
    const img = new Image();
    img.onload = () => {
      clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export async function generateCertificateQrDataUrl(
  payload: string,
  design?: Partial<CertificateDesignConfig>,
): Promise<string | null> {
  const navyColor = design?.navyHex || CERTIFICATE_COLORS.navyHex;
  const yellowColor = design?.yellowHex || CERTIFICATE_COLORS.yellowHex;

  try {
    if (typeof document === 'undefined') {
      return await QRCode.toDataURL(payload, {
        width: 320,
        margin: 2,
        errorCorrectionLevel: 'H',
        color: {
          dark: navyColor,
          light: '#FFFFFF',
        },
      });
    }

    const qr = QRCode.create(payload, { errorCorrectionLevel: 'H' });
    const count = qr.modules.size;
    const size = 400;
    const quietZone = 2.4;
    const cellSize = size / (count + quietZone * 2);
    const offset = quietZone * cellSize;

    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = yellowColor;
    ctx.lineWidth = 4;
    drawRoundedRectPath(ctx, 2, 2, size - 4, size - 4, 14);
    ctx.stroke();

    ctx.fillStyle = navyColor;
    for (let r = 0; r < count; r += 1) {
      for (let c = 0; c < count; c += 1) {
        if (qr.modules.get(r, c)) {
          const x = offset + c * cellSize;
          const y = offset + r * cellSize;
          ctx.fillRect(Math.floor(x), Math.floor(y), Math.ceil(cellSize), Math.ceil(cellSize));
        }
      }
    }

    const logoImg = await loadImageElement('/assets/aistudio/image_e9907d29.png');
    if (logoImg) {
      const badgeW = Math.round(size * 0.25);
      const badgeH = Math.round(badgeW * 0.92);
      const badgeX = Math.round((size - badgeW) / 2);
      const badgeY = Math.round((size - badgeH) / 2);

      ctx.fillStyle = '#FFFFFF';
      drawRoundedRectPath(ctx, badgeX, badgeY, badgeW, badgeH, 12);
      ctx.fill();

      ctx.strokeStyle = yellowColor;
      ctx.lineWidth = 3;
      drawRoundedRectPath(ctx, badgeX, badgeY, badgeW, badgeH, 12);
      ctx.stroke();

      const pad = 8;
      const maxLogoW = badgeW - pad * 2;
      const maxLogoH = badgeH - pad * 2;
      const ratio = (logoImg.naturalWidth || 138) / (logoImg.naturalHeight || 125);
      let drawW = maxLogoW;
      let drawH = drawW / ratio;
      if (drawH > maxLogoH) {
        drawH = maxLogoH;
        drawW = drawH * ratio;
      }
      ctx.drawImage(logoImg, (size - drawW) / 2, (size - drawH) / 2, drawW, drawH);
    }

    return canvas.toDataURL('image/png');
  } catch (e) {
    console.warn('Erreur génération QR code:', e);
    return null;
  }
}

export function splitParticipantDisplayName(fullName: string): string[] {
  const trimmed = (fullName || 'Participant').trim();
  if (trimmed.length <= 22) return [trimmed];
  const parts = trimmed.split(/\s+/);
  if (parts.length >= 2) {
    const mid = Math.ceil(parts.length / 2);
    return [parts.slice(0, mid).join(' '), parts.slice(mid).join(' ')];
  }
  return [trimmed];
}

function getCanvasFontFamily(fontFamily: CertificateDesignConfig['fontFamily']): string {
  if (fontFamily === 'times') return 'Georgia, "Times New Roman", serif';
  if (fontFamily === 'courier') return '"Courier New", Courier, monospace';
  return 'Helvetica, Arial, sans-serif';
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

export interface GenerateCertificateOptions {
  moduleCode?: ModuleCode | string;
  moduleTitle: string;
  explicitSyllabusTitle?: string;
  dureeText?: string;
  dateDebut?: string;
  dateFin?: string;
  lieuText?: string;
  numeroCertificat?: string;
  qrMode?: CertificateQrMode;
  publicBaseUrl?: string;
  certId?: string;
  fingerprint?: string;
  manualVerificationUrl?: string;
  requireManualUrl?: boolean;
  design?: CertificateDesignConfig;
}

function drawCanvasBorder(
  ctx: CanvasRenderingContext2D,
  mm: (val: number) => number,
  design: CertificateDesignConfig,
): void {
  const W = 210;
  const H = 297;
  ctx.strokeStyle = design.yellowHex;
  ctx.lineWidth = mm(design.borderThickness);
  ctx.lineCap = 'square';

  if (design.borderStyle === 'yas_l_bars') {
    ctx.beginPath();
    ctx.moveTo(mm(5.5), mm(4));
    ctx.lineTo(mm(78), mm(4));
    ctx.moveTo(mm(5.5), mm(3.2));
    ctx.lineTo(mm(5.5), mm(76.5));
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(mm(132), mm(H - 6));
    ctx.lineTo(mm(W - 5.5), mm(H - 6));
    ctx.moveTo(mm(W - 5.5), mm(H - 79));
    ctx.lineTo(mm(W - 5.5), mm(H - 5.2));
    ctx.stroke();
  } else if (design.borderStyle === 'full_frame') {
    ctx.strokeRect(mm(6), mm(6), mm(W - 12), mm(H - 12));
  } else if (design.borderStyle === 'double_gold') {
    ctx.strokeRect(mm(5.5), mm(5.5), mm(W - 11), mm(H - 11));
    ctx.strokeStyle = design.navyHex;
    ctx.lineWidth = mm(0.45);
    ctx.strokeRect(mm(8.5), mm(8.5), mm(W - 17), mm(H - 17));
  }
}

function drawCanvasWatermark(
  ctx: CanvasRenderingContext2D,
  mm: (val: number) => number,
  design: CertificateDesignConfig,
): void {
  if (!design.showWatermarkGrid) return;
  ctx.save();
  ctx.globalAlpha = 0.045;
  ctx.fillStyle = design.navyHex;
  ctx.font = `bold ${mm(7)}px ${getCanvasFontFamily(design.fontFamily)}`;
  ctx.translate(mm(105), mm(148.5));
  ctx.rotate(-Math.PI / 5);
  for (let row = -6; row <= 6; row += 1) {
    for (let col = -3; col <= 3; col += 1) {
      ctx.fillText('YAS MADAGASCAR · QHSSES', col * mm(75), row * mm(32));
    }
  }
  ctx.restore();
}

function drawCanvasTargetIcon(
  ctx: CanvasRenderingContext2D,
  mm: (v: number) => number,
  cx: number,
  cy: number,
  yellowHex: string,
): void {
  ctx.save();
  ctx.strokeStyle = yellowHex;
  ctx.lineWidth = mm(0.38);
  [4.3, 2.8, 1.3].forEach((r) => {
    ctx.beginPath();
    ctx.arc(mm(cx), mm(cy), mm(r), 0, Math.PI * 2);
    ctx.stroke();
  });
  ctx.beginPath();
  ctx.moveTo(mm(cx + 0.5), mm(cy - 0.5));
  ctx.lineTo(mm(cx + 4.2), mm(cy - 4.2));
  ctx.moveTo(mm(cx + 3.0), mm(cy - 4.2));
  ctx.lineTo(mm(cx + 4.2), mm(cy - 4.2));
  ctx.lineTo(mm(cx + 4.2), mm(cy - 3.0));
  ctx.stroke();
  ctx.restore();
}

function drawCanvasProgramIcon(
  ctx: CanvasRenderingContext2D,
  mm: (v: number) => number,
  cx: number,
  cy: number,
  yellowHex: string,
): void {
  ctx.save();
  ctx.strokeStyle = yellowHex;
  ctx.lineWidth = mm(0.38);
  ctx.beginPath();
  ctx.arc(mm(cx), mm(cy), mm(4.3), 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeRect(mm(cx - 2.0), mm(cy - 2.2), mm(3.6), mm(4.4));
  ctx.beginPath();
  ctx.moveTo(mm(cx - 1.2), mm(cy - 0.9));
  ctx.lineTo(mm(cx + 0.8), mm(cy - 0.9));
  ctx.moveTo(mm(cx - 1.2), mm(cy + 0.1));
  ctx.lineTo(mm(cx + 0.4), mm(cy + 0.1));
  ctx.moveTo(mm(cx - 1.2), mm(cy + 1.1));
  ctx.lineTo(mm(cx + 0.2), mm(cy + 1.1));
  ctx.moveTo(mm(cx + 0.8), mm(cy + 0.5));
  ctx.lineTo(mm(cx + 2.6), mm(cy - 1.3));
  ctx.stroke();
  ctx.restore();
}

function drawCanvasCheckIcon(
  ctx: CanvasRenderingContext2D,
  mm: (v: number) => number,
  cx: number,
  cy: number,
  r: number,
  colorHex: string,
): void {
  ctx.save();
  ctx.strokeStyle = colorHex;
  ctx.lineWidth = mm(0.4);
  ctx.beginPath();
  ctx.arc(mm(cx), mm(cy), mm(r), 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(mm(cx - r * 0.42), mm(cy + 0.1));
  ctx.lineTo(mm(cx - r * 0.1), mm(cy + r * 0.38));
  ctx.lineTo(mm(cx + r * 0.48), mm(cy - r * 0.34));
  ctx.stroke();
  ctx.restore();
}

function drawCanvasMethodsIcon(
  ctx: CanvasRenderingContext2D,
  mm: (v: number) => number,
  cx: number,
  cy: number,
  yellowHex: string,
): void {
  ctx.save();
  ctx.strokeStyle = yellowHex;
  ctx.lineWidth = mm(0.38);
  ctx.beginPath();
  ctx.arc(mm(cx), mm(cy), mm(4.3), 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(mm(cx - 1.1), mm(cy - 1.0), mm(0.9), 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(mm(cx + 1.1), mm(cy - 0.8), mm(0.8), 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(mm(cx - 1.1), mm(cy + 1.6), mm(1.5), mm(1.1), 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(mm(cx + 1.1), mm(cy + 1.6), mm(1.3), mm(0.9), 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawCanvasSingleLineBullet(
  ctx: CanvasRenderingContext2D,
  mm: (v: number) => number,
  pt: (v: number) => number,
  fontFamilyCss: string,
  text: string,
  xMm: number,
  yMm: number,
  maxWidthMm: number,
  baseFontPt = 8.4,
): void {
  const line = `•  ${text}`;
  let fontPt = baseFontPt;
  ctx.font = `normal ${pt(fontPt)}px ${fontFamilyCss}`;
  while (ctx.measureText(line).width > mm(maxWidthMm) && fontPt > 6.6) {
    fontPt = Number((fontPt - 0.25).toFixed(2));
    ctx.font = `normal ${pt(fontPt)}px ${fontFamilyCss}`;
  }
  ctx.fillText(line, mm(xMm), mm(yMm));
}

async function renderFlattenedPage1Canvas(
  participant: CertificateParticipant,
  syllabusData: CertificateSyllabusData,
  dateInfo: ReturnType<typeof buildCertificateDateInfo>,
  numeroText: string,
  certId: string,
  design: CertificateDesignConfig,
  logoImg: HTMLImageElement | null,
  sigNatachaImg: HTMLImageElement | null,
  sigRicoImg: HTMLImageElement | null,
  qrImg: HTMLImageElement | null,
): Promise<string> {
  // 200 DPI A4 Portrait (210mm x 297mm -> 1654 x 2339 px)
  const canvas = document.createElement('canvas');
  canvas.width = 1654;
  canvas.height = 2339;
  const ctx = canvas.getContext('2d')!;
  const scale = canvas.width / 210; // px per mm
  const mm = (v: number) => v * scale;
  const pt = (p: number) => p * 0.352778 * scale;
  const fontFamilyCss = getCanvasFontFamily(design.fontFamily);
  const W = 210;
  const H = 297;

  // Background
  ctx.fillStyle = design.backgroundHex || '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  drawCanvasWatermark(ctx, mm, design);
  drawCanvasBorder(ctx, mm, design);

  // Top-right N°:
  ctx.fillStyle = design.navyHex;
  ctx.font = `normal ${pt(10)}px ${fontFamilyCss}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(numeroText ? `N°: ${numeroText}` : 'N°:', mm(W - 22), mm(14));

  // Logo top center with custom size/offset
  if (logoImg) {
    const logoW = design.logoWidthMm;
    const ratio = (logoImg.naturalHeight || 125) / (logoImg.naturalWidth || 138);
    const logoH = logoW * ratio;
    const lx = (W - logoW) / 2 + design.logoOffsetXMm;
    const ly = 13.5 + design.logoOffsetYMm;
    ctx.drawImage(logoImg, mm(lx), mm(ly), mm(logoW), mm(logoH));
  }

  // Title: ATTESTATION DE FORMATION
  ctx.fillStyle = design.navyHex;
  ctx.textAlign = 'center';
  ctx.font = `italic bold ${pt(design.titleFontSizePt)}px ${fontFamilyCss}`;
  ctx.fillText('ATTESTATION DE FORMATION', mm(W / 2), mm(52));

  // attribuée à
  ctx.font = `bold ${pt(10)}px ${fontFamilyCss}`;
  ctx.fillText('attribuée à', mm(W / 2), mm(69));

  // Participant Name
  const nameLines = splitParticipantDisplayName(participant.nomPrenoms || 'Participant');
  const nameStartY = (nameLines.length > 1 ? 91 : 96) + design.nameOffsetYMm;
  ctx.font = `italic bold ${pt(design.nameFontSizePt)}px ${fontFamilyCss}`;
  nameLines.forEach((line, idx) => {
    ctx.fillText(line, mm(W / 2), mm(nameStartY + idx * 9.5));
  });

  // Underline
  const underlineY = nameStartY + (nameLines.length - 1) * 9.5 + 4;
  ctx.strokeStyle = design.navyHex;
  ctx.lineWidth = mm(0.45);
  ctx.beginPath();
  ctx.moveTo(mm(39.5), mm(underlineY));
  ctx.lineTo(mm(W - 39.5), mm(underlineY));
  ctx.stroke();

  // Fonction (expanded abbreviations!)
  const expandedFonction = expandFonctionAbbreviation(
    participant.fonction || 'Collaborateur Yas Madagascar',
  );
  ctx.font = `bold ${pt(10.5)}px ${fontFamilyCss}`;
  ctx.fillText(
    `Fonction : ${expandedFonction || 'Collaborateur Yas Madagascar'}`,
    mm(W / 2),
    mm(125 + design.nameOffsetYMm),
  );

  // Subtitle
  ctx.font = `bold ${pt(9.5)}px ${fontFamilyCss}`;
  ctx.fillText(
    design.customSubtitle || 'pour sa participation réussie à la session de formation',
    mm(W / 2),
    mm(158 + design.moduleOffsetYMm),
  );

  // Module Name
  ctx.fillStyle = design.lightBlueHex;
  ctx.font = `italic bold ${pt(design.moduleFontSizePt)}px ${fontFamilyCss}`;
  const modLines = wrapCanvasText(ctx, syllabusData.displayTitle, mm(174));
  const modStartY = (modLines.length > 1 ? 168 : 171.5) + design.moduleOffsetYMm;
  modLines.forEach((line, idx) => {
    ctx.fillText(line, mm(W / 2), mm(modStartY + idx * 8));
  });

  // Date & Location sentence
  const dateSentenceY =
    modStartY + (modLines.length - 1) * 8 + 12 + design.dateOffsetYMm;
  ctx.fillStyle = design.navyHex;
  ctx.font = `bold ${pt(9.5)}px ${fontFamilyCss}`;
  ctx.fillText(dateInfo.sentence, mm(W / 2), mm(dateSentenceY));

  // Signatures section
  const sigLineY = 229 + design.signatureOffsetYMm;
  const leftCenterX = Math.max(38, 63 - design.signatureGapMm / 2);
  const rightCenterX = Math.min(172, 147 + design.signatureGapMm / 2);

  if (sigNatachaImg) {
    const sigW = 62;
    const sigH = sigW * ((sigNatachaImg.naturalHeight || 80) / (sigNatachaImg.naturalWidth || 220));
    ctx.drawImage(
      sigNatachaImg,
      mm(leftCenterX - sigW / 2),
      mm(sigLineY - sigH - 2),
      mm(sigW),
      mm(sigH),
    );
  }
  if (sigRicoImg) {
    const sigW = 54;
    const sigH = sigW * ((sigRicoImg.naturalHeight || 80) / (sigRicoImg.naturalWidth || 200));
    ctx.drawImage(
      sigRicoImg,
      mm(rightCenterX - sigW / 2),
      mm(sigLineY - sigH - 2),
      mm(sigW),
      mm(sigH),
    );
  }

  ctx.strokeStyle = design.navyHex;
  ctx.lineWidth = mm(0.42);
  ctx.beginPath();
  ctx.moveTo(mm(leftCenterX - 34), mm(sigLineY));
  ctx.lineTo(mm(leftCenterX + 34), mm(sigLineY));
  ctx.moveTo(mm(rightCenterX - 34), mm(sigLineY));
  ctx.lineTo(mm(rightCenterX + 34), mm(sigLineY));
  ctx.stroke();

  ctx.fillStyle = design.navyHex;
  ctx.font = `italic bold ${pt(10)}px ${fontFamilyCss}`;
  ctx.fillText('Natacha AZARHOUSSEN', mm(leftCenterX), mm(sigLineY + 5.2));
  ctx.fillText('Rico RAKOTOARISON', mm(rightCenterX), mm(sigLineY + 5.2));

  ctx.font = `italic ${pt(9)}px ${fontFamilyCss}`;
  ctx.fillText('Directeur QHSSES', mm(leftCenterX), mm(sigLineY + 10.2));
  ctx.fillText('Formateur interne HSE', mm(rightCenterX), mm(sigLineY + 10.2));

  // Verification seal (optional)
  if (design.showVerificationSeal) {
    ctx.save();
    ctx.strokeStyle = design.navyHex;
    ctx.fillStyle = '#F4F7FC';
    drawRoundedRectPath(ctx, mm(12), mm(H - 23), mm(50), mm(12), mm(2));
    ctx.fill();
    ctx.lineWidth = mm(0.35);
    ctx.stroke();
    ctx.fillStyle = design.navyHex;
    ctx.textAlign = 'left';
    ctx.font = `bold ${pt(6.6)}px "Courier New", monospace`;
    ctx.fillText(`CERTIFICAT SÉCURISÉ · YAS`, mm(14.5), mm(H - 17.5));
    ctx.font = `normal ${pt(6)}px "Courier New", monospace`;
    ctx.fillText(`ID: ${certId}`, mm(14.5), mm(H - 13.5));
    ctx.restore();
  }

  // Footer issuance & validity
  ctx.textAlign = 'center';
  ctx.fillStyle = design.navyHex;
  const fLine1 = `Date de délivrance : le ${dateInfo.dateDelivrance}   -   Date de validité* : ${dateInfo.dateValidite}`;
  let f1Pt = 8;
  ctx.font = `normal ${pt(f1Pt)}px ${fontFamilyCss}`;
  while (ctx.measureText(fLine1).width > mm(122) && f1Pt > 6.2) {
    f1Pt -= 0.2;
    ctx.font = `normal ${pt(f1Pt)}px ${fontFamilyCss}`;
  }
  ctx.fillText(fLine1, mm(W / 2), mm(259.5));

  const fLine2 =
    design.footerLegalNote ||
    '*Sous réserve du maintien des compétences et des recyclages prévus par Yas Madagascar';
  let f2Pt = 7.2;
  ctx.font = `italic ${pt(f2Pt)}px ${fontFamilyCss}`;
  while (ctx.measureText(fLine2).width > mm(122) && f2Pt > 5.6) {
    f2Pt -= 0.2;
    ctx.font = `italic ${pt(f2Pt)}px ${fontFamilyCss}`;
  }
  ctx.fillText(fLine2, mm(W / 2), mm(264));

  // QR Code bottom-right next to yellow L-bar
  if (qrImg) {
    const qrSize = 30;
    const qrX = W - 5.5 - 3.5 - qrSize;
    const qrY = H - 6 - 3.5 - qrSize;
    ctx.drawImage(qrImg, mm(qrX), mm(qrY), mm(qrSize), mm(qrSize));
  }

  return canvas.toDataURL('image/png');
}

async function renderFlattenedPage2Canvas(
  syllabusData: CertificateSyllabusData,
  dureeText: string,
  design: CertificateDesignConfig,
  logoImg: HTMLImageElement | null,
): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = 1654;
  canvas.height = 2339;
  const ctx = canvas.getContext('2d')!;
  const scale = canvas.width / 210;
  const mm = (v: number) => v * scale;
  const pt = (p: number) => p * 0.352778 * scale;
  const fontFamilyCss = getCanvasFontFamily(design.fontFamily);
  const W = 210;
  const H = 297;
  const marginL = 15;
  const marginR = 15;

  ctx.fillStyle = design.backgroundHex || '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  drawCanvasWatermark(ctx, mm, design);

  // Header
  ctx.fillStyle = design.navyHex;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `italic bold ${pt(20)}px ${fontFamilyCss}`;
  ctx.fillText('ANNEXE À L’ATTESTATION', mm(marginL), mm(21));

  if (logoImg) {
    const logo2W = 21.5;
    const ratio = (logoImg.naturalHeight || 125) / (logoImg.naturalWidth || 138);
    ctx.drawImage(
      logoImg,
      mm(W - marginR - logo2W),
      mm(9.5),
      mm(logo2W),
      mm(logo2W * ratio),
    );
  }

  // Sub header
  ctx.font = `bold ${pt(10)}px ${fontFamilyCss}`;
  ctx.textAlign = 'left';
  ctx.fillText(`Formation : ${syllabusData.displayTitle}`, mm(marginL), mm(43));
  ctx.textAlign = 'right';
  ctx.fillText(`Durée : ${dureeText}`, mm(W - marginR), mm(43));

  ctx.strokeStyle = design.navyHex;
  ctx.lineWidth = mm(0.5);
  ctx.beginPath();
  ctx.moveTo(mm(marginL), mm(45.5));
  ctx.lineTo(mm(W - marginR), mm(45.5));
  ctx.stroke();

  let y = 60.5;
  const iconCenterX = 16.5;
  const sectionTextX = 24.5;
  const colLeftX = sectionTextX + 3;
  const colRightX = 113.5;
  const colMaxW = 82.5;

  // Section 1
  drawCanvasTargetIcon(ctx, mm, iconCenterX, y - 1.5, design.yellowHex);
  ctx.textAlign = 'left';
  ctx.fillStyle = design.navyHex;
  ctx.font = `italic bold ${pt(13.5)}px ${fontFamilyCss}`;
  ctx.fillText('OBJECTIF DE LA FORMATION', mm(sectionTextX), mm(y));

  y += 8.5;
  ctx.font = `bold ${pt(9.2)}px ${fontFamilyCss}`;
  ctx.fillText('À l’issue de cette formation, le participant est capable de :', mm(sectionTextX), mm(y));

  y += 6.5;
  syllabusData.objectives.forEach((item) => {
    drawCanvasSingleLineBullet(ctx, mm, pt, fontFamilyCss, item, sectionTextX + 3, y, 166, 8.6);
    y += 5.2;
  });

  y += 10.5;

  // Section 2
  drawCanvasProgramIcon(ctx, mm, iconCenterX, y - 1.5, design.yellowHex);
  ctx.font = `italic bold ${pt(13.5)}px ${fontFamilyCss}`;
  ctx.fillText('CONTENU / PROGRAMME', mm(sectionTextX), mm(y));

  y += 9;
  let leftY = y;
  let rightY = y;
  syllabusData.programLeft.forEach((item) => {
    drawCanvasSingleLineBullet(ctx, mm, pt, fontFamilyCss, item, colLeftX, leftY, colMaxW, 8.4);
    leftY += 5.2;
  });
  syllabusData.programRight.forEach((item) => {
    drawCanvasSingleLineBullet(ctx, mm, pt, fontFamilyCss, item, colRightX, rightY, colMaxW, 8.4);
    rightY += 5.2;
  });

  y = Math.max(leftY, rightY) + 12.5;

  // Section 3
  drawCanvasCheckIcon(ctx, mm, iconCenterX, y - 1.5, 4.3, design.yellowHex);
  ctx.font = `italic bold ${pt(13.5)}px ${fontFamilyCss}`;
  ctx.fillText('VALIDATION DES ACQUIS', mm(sectionTextX), mm(y));

  y += 9;
  const validStartY = y;
  syllabusData.validationItems.forEach((item) => {
    drawCanvasSingleLineBullet(ctx, mm, pt, fontFamilyCss, item, colLeftX, y, colMaxW, 8.4);
    y += 5.2;
  });

  const badgeY = validStartY + 5;
  drawCanvasCheckIcon(ctx, mm, 117, badgeY - 1, 2.7, CERTIFICATE_COLORS.badgeSlateHex);
  ctx.font = `bold ${pt(9.5)}px ${fontFamilyCss}`;
  ctx.fillStyle = design.navyHex;
  ctx.fillText('Compétence validée', mm(122), mm(badgeY));

  y += 12.5;

  // Section 4
  drawCanvasMethodsIcon(ctx, mm, iconCenterX, y - 1.5, design.yellowHex);
  ctx.font = `italic bold ${pt(13.5)}px ${fontFamilyCss}`;
  ctx.fillText('MÉTHODES PÉDAGOGIQUES', mm(sectionTextX), mm(y));

  y += 9;
  let mLY = y;
  let mRY = y;
  syllabusData.methodsLeft.forEach((item) => {
    drawCanvasSingleLineBullet(ctx, mm, pt, fontFamilyCss, item, colLeftX, mLY, colMaxW, 8.4);
    mLY += 5.2;
  });
  syllabusData.methodsRight.forEach((item) => {
    drawCanvasSingleLineBullet(ctx, mm, pt, fontFamilyCss, item, colRightX, mRY, colMaxW, 8.4);
    mRY += 5.2;
  });

  // Footer
  ctx.textAlign = 'center';
  ctx.font = `normal ${pt(7.5)}px ${fontFamilyCss}`;
  ctx.fillText(
    'Référence documentaire : QHSSES-FRM-021 - Version 1.0 - Juin 2026',
    mm(W / 2),
    mm(H - 10),
  );

  return canvas.toDataURL('image/png');
}

export async function generateCertificatePdf(
  participant: CertificateParticipant,
  options: GenerateCertificateOptions,
): Promise<jsPDF> {
  const design: CertificateDesignConfig = {
    ...DEFAULT_CERTIFICATE_DESIGN,
    ...(options.design || {}),
  };
  const syllabusData = resolveCertificateSyllabusData(
    options.moduleCode,
    options.moduleTitle,
    options.explicitSyllabusTitle,
  );
  const dureeText = (options.dureeText || syllabusData.dureeText).trim();
  const lieuText = (participant.lieuFormation || options.lieuText || 'Yas Madagascar').trim();
  const dateDebut = participant.dateFormation || options.dateDebut || '15/10/2026';
  const dateFin = participant.dateFin ?? options.dateFin;
  const dateInfo = buildCertificateDateInfo(
    dateDebut,
    dateFin,
    lieuText,
    syllabusData.validityYears,
  );
  const numeroText = (participant.numeroCertificat ?? options.numeroCertificat ?? '').trim();
  const certId = (
    options.certId || buildLocalFallbackCertId(participant, dateInfo.dateDelivrance)
  ).trim();

  const qrPayload = buildCertificateQrPayload(
    participant,
    dateInfo.dateDelivrance,
    dateInfo.dateValidite,
    syllabusData.displayTitle,
    numeroText,
    {
      mode: options.qrMode,
      publicBaseUrl: options.publicBaseUrl,
      certId,
      manualVerificationUrl: options.manualVerificationUrl,
      requireManualUrl: options.requireManualUrl,
    },
  );

  const [logoImg, sigNatachaImg, sigRicoImg, qrDataUrl] = await Promise.all([
    loadImageElement('/assets/aistudio/image_e9907d29.png'),
    loadImageElement('/assets/aistudio/sig_natacha.png'),
    loadImageElement('/assets/aistudio/sig_rico.png'),
    qrPayload ? generateCertificateQrDataUrl(qrPayload, design) : Promise.resolve(null),
  ]);

  const doc = new jsPDF({
    orientation: 'p',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  doc.setProperties({
    title: sanitizePdfText(`Attestation HSE - ${participant.nomPrenoms || 'Participant'}`),
    subject: sanitizePdfText(`Formation ${syllabusData.displayTitle} (${certId})`),
    author: 'YAS - Direction QHSSES',
    creator: 'YAS HSE Dashboard · Document aplati haute résolution',
    keywords: sanitizePdfText(`YAS, QHSSES, Attestation, ${certId}, ${options.fingerprint || ''}`),
  });

  if (typeof document !== 'undefined') {
    const qrImg = qrDataUrl ? await loadImageElement(qrDataUrl) : null;
    const page1Png = await renderFlattenedPage1Canvas(
      participant,
      syllabusData,
      dateInfo,
      numeroText,
      certId,
      design,
      logoImg,
      sigNatachaImg,
      sigRicoImg,
      qrImg,
    );
    const page2Png = await renderFlattenedPage2Canvas(
      syllabusData,
      dureeText,
      design,
      logoImg,
    );

    // Flattened non-editable full-bleed A4 rasterized pages (§4)
    doc.addImage(page1Png, 'PNG', 0, 0, 210, 297, undefined, 'FAST');
    doc.addPage('a4', 'p');
    doc.addImage(page2Png, 'PNG', 0, 0, 210, 297, undefined, 'FAST');
    return doc;
  }

  return doc;
}
