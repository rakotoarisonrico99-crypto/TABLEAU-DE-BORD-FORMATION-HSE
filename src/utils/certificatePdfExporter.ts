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

const MODULE_CODE_TO_SYLLABUS: Record<string, string> = {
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
): SyllabusItem | undefined {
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
  // Avoid cutting right after a dangling French preposition/article/conjunction
  result = result
    .replace(/\s+(?:de|du|des|d'|et|ou|à|au|aux|en|sur|pour|par|avec|dans|les|la|le|un|une|vs|à partir|en cas)$/i, '')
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

  const parsed = parseObjectiveItems(syllabus.Objectifs);
  if (parsed.length >= 3) {
    return parsed.slice(0, 5).map((p) => shortenPoint(p, 68));
  }

  // Split narrative objective sentence into clean actionable clauses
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
  if (syllabus?.Formation) {
    const mapped = SYLLABUS_PROGRAM_MAP[normalizeForComparison(syllabus.Formation)];
    if (mapped) {
      return mapped;
    }
  }

  if (moduleCode === 'TH') {
    return SYLLABUS_PROGRAM_MAP[
      normalizeForComparison('Travail en hauteur et protection contre les chutes')
    ];
  }

  const theoItems: string[] = [];
  if (syllabus?.sessionTheoriqueModules && syllabus.sessionTheoriqueModules.length > 0) {
    syllabus.sessionTheoriqueModules.forEach((m) => {
      if (m.titre) theoItems.push(shortenPoint(m.titre, 43));
    });
  } else if (syllabus?.['Programme théorique']) {
    splitIntoPoints(syllabus['Programme théorique']).forEach((pt) => {
      theoItems.push(shortenPoint(pt, 43));
    });
  }

  const pracItems: string[] = [];
  if (syllabus?.sessionPratiqueModules && syllabus.sessionPratiqueModules.length > 0) {
    syllabus.sessionPratiqueModules.forEach((m) => {
      if (m.titre) pracItems.push(shortenPoint(m.titre, 43));
      (m.points || []).forEach((p) => pracItems.push(shortenPoint(p, 43)));
    });
  } else if (syllabus?.['Programme pratique'] && !hasNoPracticalSession(syllabus['Programme pratique'])) {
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
  return {
    left: capped.slice(0, mid),
    right: capped.slice(mid),
  };
}

export function resolveCertificateSyllabusData(
  moduleCode?: ModuleCode | string,
  moduleTitle?: string,
): CertificateSyllabusData {
  const syllabus = findSyllabusForCertificate(moduleCode, moduleTitle);
  const hasPractical = syllabus ? !hasNoPracticalSession(syllabus['Programme pratique']) : true;

  const displayTitle =
    (moduleCode && MODULE_CODE_TO_DISPLAY_TITLE[moduleCode]) ||
    (moduleTitle ? moduleTitle.toUpperCase() : syllabus?.Formation.toUpperCase() || 'TRAVAIL EN HAUTEUR');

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
  dateDelivrance: string;
  dateValidite: string;
} {
  const d1 = formatIsoToFrenchDate(dateDebutRaw) || '15/10/2026';
  const d2 = formatIsoToFrenchDate(dateFinRaw);
  const cleanLieu = (lieuText || 'Yas Madagascar').trim();

  let sentence = '';
  let refDate = d1;

  if (d2 && d2 !== d1) {
    sentence = `Effectuée du ${d1}  au ${d2} au sein de ${cleanLieu}.`;
    refDate = d2;
  } else if (/^\d{4}$/.test(d1)) {
    sentence = `Effectuée en ${d1} au sein de ${cleanLieu}.`;
    refDate = `31/12/${d1}`;
  } else if (/du\s+.+\s+au\s+/i.test(d1)) {
    const cleanRange = d1.replace(/^du\s+/i, '').trim();
    sentence = `Effectuée du ${cleanRange} au sein de ${cleanLieu}.`;
    const lastDateMatch = /(\d{2}\/\d{2}\/\d{4})\s*$/.exec(cleanRange);
    refDate = lastDateMatch ? lastDateMatch[1] : '16/10/2026';
  } else {
    sentence = `Effectuée le ${d1} au sein de ${cleanLieu}.`;
  }

  const dateDelivrance = /^\d{2}\/\d{2}\/\d{4}$/.test(refDate) ? refDate : '16/10/2026';
  const dateValidite = addYearsToFrenchDate(dateDelivrance, validityYears) || '16/10/2028';

  return { sentence, dateDelivrance, dateValidite };
}

export type CertificateQrMode = 'text' | 'url';

export function isPrivatePreviewOrigin(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location?.hostname || '';
  return host.startsWith('ais-dev-') || host.startsWith('ais-pre-');
}

export function buildCertificateQrPayload(
  participant: CertificateParticipant,
  dateDelivrance: string,
  dateExpiration: string,
  moduleDisplayTitle?: string,
  numeroCertificat?: string,
  options?: {
    mode?: CertificateQrMode;
    publicBaseUrl?: string;
  },
): string {
  const customBase = (options?.publicBaseUrl || '').trim().replace(/\/+$/, '');
  const resolvedMode: CertificateQrMode =
    options?.mode ?? (customBase || !isPrivatePreviewOrigin() ? 'url' : 'text');

  if (resolvedMode === 'url') {
    const baseUrl =
      customBase ||
      (typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '');
    if (baseUrl) {
      const params = new URLSearchParams();
      params.set('n', (participant.nomPrenoms || 'Participant').trim());
      params.set('m', (participant.matricule || 'Non renseigné').trim());
      if (moduleDisplayTitle) {
        params.set('f', moduleDisplayTitle.trim());
      }
      params.set('d', dateDelivrance);
      params.set('e', dateExpiration);
      if (numeroCertificat?.trim()) {
        params.set('num', numeroCertificat.trim());
      }
      return `${baseUrl}/verify?${params.toString()}`;
    }
  }

  const lines = [
    'YAS MADAGASCAR · ATTESTATION DE FORMATION HSE',
    `Nom : ${(participant.nomPrenoms || 'Participant').trim()}`,
    `Matricule : ${(participant.matricule || 'Non renseigné').trim()}`,
  ];
  if (moduleDisplayTitle) {
    lines.push(`Formation : ${moduleDisplayTitle.trim()}`);
  }
  lines.push(`Date de délivrance : ${dateDelivrance}`);
  lines.push(`Date d'expiration : ${dateExpiration}`);
  if (numeroCertificat?.trim()) {
    lines.push(`N° Certificat : ${numeroCertificat.trim()}`);
  }
  return lines.join('\n');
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

export async function generateCertificateQrDataUrl(payload: string): Promise<string | null> {
  try {
    if (typeof document === 'undefined') {
      return await QRCode.toDataURL(payload, {
        width: 320,
        margin: 2,
        errorCorrectionLevel: 'H',
        color: {
          dark: CERTIFICATE_COLORS.navyHex,
          light: '#FFFFFF',
        },
      });
    }

    const qr = QRCode.create(payload, { errorCorrectionLevel: 'H' });
    const count = qr.modules.size;
    const size = 380;
    const quietZone = 2.4;
    const cellSize = size / (count + quietZone * 2);
    const offset = quietZone * cellSize;

    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // White background
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, size, size);

    // Subtle YAS Yellow border around outer quiet zone
    ctx.strokeStyle = CERTIFICATE_COLORS.yellowHex;
    ctx.lineWidth = 4;
    drawRoundedRectPath(ctx, 2, 2, size - 4, size - 4, 14);
    ctx.stroke();

    // Draw QR modules in YAS Navy Blue
    ctx.fillStyle = CERTIFICATE_COLORS.navyHex;
    for (let r = 0; r < count; r += 1) {
      for (let c = 0; c < count; c += 1) {
        if (qr.modules.get(r, c)) {
          const x = offset + c * cellSize;
          const y = offset + r * cellSize;
          ctx.fillRect(Math.floor(x), Math.floor(y), Math.ceil(cellSize), Math.ceil(cellSize));
        }
      }
    }

    // Center YAS Logo inside crisp white badge with YAS Yellow ring
    const logoImg = await loadImageElement('/assets/aistudio/image_e9907d29.png');
    if (logoImg) {
      const badgeW = Math.round(size * 0.25);
      const badgeH = Math.round(badgeW * 0.92);
      const badgeX = Math.round((size - badgeW) / 2);
      const badgeY = Math.round((size - badgeH) / 2);

      ctx.fillStyle = '#FFFFFF';
      drawRoundedRectPath(ctx, badgeX, badgeY, badgeW, badgeH, 12);
      ctx.fill();

      ctx.strokeStyle = CERTIFICATE_COLORS.yellowHex;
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
      ctx.drawImage(
        logoImg,
        (size - drawW) / 2,
        (size - drawH) / 2,
        drawW,
        drawH,
      );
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

interface LoadedImageInfo {
  dataUrl: string;
  width: number;
  height: number;
}

function loadPublicImageBase64(src: string): Promise<LoadedImageInfo | null> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') return resolve(null);
    const timer = setTimeout(() => resolve(null), 1500);
    const img = new Image();
    img.onload = () => {
      clearTimeout(timer);
      try {
        const w = img.naturalWidth || 100;
        const h = img.naturalHeight || 100;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          resolve({ dataUrl: canvas.toDataURL('image/png'), width: w, height: h });
          return;
        }
      } catch (e) {
        console.warn('Cannot convert image to canvas:', src, e);
      }
      resolve(null);
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

function drawTargetIcon(doc: jsPDF, cx: number, cy: number): void {
  const [r, g, b] = CERTIFICATE_COLORS.yellowRgb;
  doc.setDrawColor(r, g, b);
  doc.setLineWidth(0.35);
  doc.circle(cx, cy, 4.3, 'S');
  doc.circle(cx, cy, 2.8, 'S');
  doc.circle(cx, cy, 1.3, 'S');
  doc.line(cx + 0.5, cy - 0.5, cx + 4.2, cy - 4.2);
  doc.line(cx + 3.0, cy - 4.2, cx + 4.2, cy - 4.2);
  doc.line(cx + 4.2, cy - 3.0, cx + 4.2, cy - 4.2);
}

function drawProgramIcon(doc: jsPDF, cx: number, cy: number): void {
  const [r, g, b] = CERTIFICATE_COLORS.yellowRgb;
  doc.setDrawColor(r, g, b);
  doc.setLineWidth(0.35);
  doc.circle(cx, cy, 4.3, 'S');
  doc.rect(cx - 2.0, cy - 2.2, 3.6, 4.4, 'S');
  doc.line(cx - 1.2, cy - 0.9, cx + 0.8, cy - 0.9);
  doc.line(cx - 1.2, cy + 0.1, cx + 0.4, cy + 0.1);
  doc.line(cx - 1.2, cy + 1.1, cx + 0.2, cy + 1.1);
  doc.line(cx + 0.8, cy + 0.5, cx + 2.6, cy - 1.3);
}

function drawCheckCircleIcon(
  doc: jsPDF,
  cx: number,
  cy: number,
  radius: number,
  rgb: readonly [number, number, number],
): void {
  doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
  doc.setLineWidth(0.38);
  doc.circle(cx, cy, radius, 'S');
  doc.line(cx - radius * 0.42, cy + 0.1, cx - radius * 0.1, cy + radius * 0.38);
  doc.line(cx - radius * 0.1, cy + radius * 0.38, cx + radius * 0.48, cy - radius * 0.34);
}

function drawMethodsIcon(doc: jsPDF, cx: number, cy: number): void {
  const [r, g, b] = CERTIFICATE_COLORS.yellowRgb;
  doc.setDrawColor(r, g, b);
  doc.setLineWidth(0.35);
  doc.circle(cx, cy, 4.3, 'S');
  // Two small people silhouettes
  doc.circle(cx - 1.1, cy - 1.0, 0.9, 'S');
  doc.circle(cx + 1.1, cy - 0.8, 0.8, 'S');
  doc.ellipse(cx - 1.1, cy + 1.6, 1.5, 1.1, 'S');
  doc.ellipse(cx + 1.1, cy + 1.6, 1.3, 0.9, 'S');
}

function drawSingleLineBullet(
  doc: jsPDF,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  baseFontSize = 8.4,
): void {
  const line = sanitizePdfText(`•  ${text}`);
  let fontSize = baseFontSize;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(fontSize);
  while (doc.getTextWidth(line) > maxWidth && fontSize > 6.8) {
    fontSize = Number((fontSize - 0.25).toFixed(2));
    doc.setFontSize(fontSize);
  }
  doc.text(line, x, y);
  doc.setFontSize(baseFontSize);
}

export interface GenerateCertificateOptions {
  moduleCode?: ModuleCode | string;
  moduleTitle: string;
  dureeText?: string;
  dateDebut?: string;
  dateFin?: string;
  lieuText?: string;
  numeroCertificat?: string;
  qrMode?: CertificateQrMode;
  publicBaseUrl?: string;
}

export async function generateCertificatePdf(
  participant: CertificateParticipant,
  options: GenerateCertificateOptions,
): Promise<jsPDF> {
  const syllabusData = resolveCertificateSyllabusData(options.moduleCode, options.moduleTitle);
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

  const qrPayload = buildCertificateQrPayload(
    participant,
    dateInfo.dateDelivrance,
    dateInfo.dateValidite,
    syllabusData.displayTitle,
    numeroText,
    {
      mode: options.qrMode,
      publicBaseUrl: options.publicBaseUrl,
    },
  );

  const [logoInfo, sigNatachaInfo, sigRicoInfo, qrDataUrl] = await Promise.all([
    loadPublicImageBase64('/assets/aistudio/image_e9907d29.png'),
    loadPublicImageBase64('/assets/aistudio/sig_natacha.png'),
    loadPublicImageBase64('/assets/aistudio/sig_rico.png'),
    generateCertificateQrDataUrl(qrPayload),
  ]);

  const [navyR, navyG, navyB] = CERTIFICATE_COLORS.navyRgb;
  const [lightR, lightG, lightB] = CERTIFICATE_COLORS.lightBlueRgb;
  const [yelR, yelG, yelB] = CERTIFICATE_COLORS.yellowRgb;
  const [slateR, slateG, slateB] = CERTIFICATE_COLORS.badgeSlateRgb;

  const doc = new jsPDF({
    orientation: 'p',
    unit: 'mm',
    format: 'a4',
  });

  const W = 210;
  const H = 297;
  const marginL = 15;
  const marginR = 15;

  // ================= PAGE 1 : ATTESTATION DE FORMATION =================
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, W, H, 'F');

  // Top-left & Bottom-right Yellow L-bars matching reference image_f64f0f9c.png
  doc.setDrawColor(yelR, yelG, yelB);
  doc.setLineWidth(1.55);
  // Top-left L
  doc.line(5.5, 4, 78, 4);
  doc.line(5.5, 3.2, 5.5, 76.5);
  // Bottom-right L
  doc.line(132, H - 6, W - 5.5, H - 6);
  doc.line(W - 5.5, H - 79, W - 5.5, H - 5.2);

  // Top right N°:
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(navyR, navyG, navyB);
  doc.text(sanitizePdfText(numeroText ? `N°: ${numeroText}` : 'N°:'), W - 22, 14, {
    align: 'right',
  });

  // YAS Logo top center with exact natural aspect ratio
  if (logoInfo) {
    try {
      const logoW = 24.5;
      const logoH = logoW * (logoInfo.height / logoInfo.width);
      doc.addImage(logoInfo.dataUrl, 'PNG', (W - logoW) / 2, 13.5, logoW, logoH);
    } catch (e) {
      console.warn('Logo render error:', e);
    }
  }

  // Title: ATTESTATION DE FORMATION (Bold Italic #00367C)
  doc.setFont('helvetica', 'bolditalic');
  doc.setFontSize(22);
  doc.setTextColor(navyR, navyG, navyB);
  doc.text('ATTESTATION DE FORMATION', W / 2, 52, { align: 'center' });

  // attribuée à
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(navyR, navyG, navyB);
  doc.text(sanitizePdfText('attribuée à'), W / 2, 69, { align: 'center' });

  // Participant Name (Bold Italic #00367C, centered above horizontal line)
  const nameLines = splitParticipantDisplayName(participant.nomPrenoms || 'Participant');
  doc.setFont('helvetica', 'bolditalic');
  doc.setFontSize(20);
  doc.setTextColor(navyR, navyG, navyB);

  const nameStartY = nameLines.length > 1 ? 91 : 96;
  nameLines.forEach((line, idx) => {
    doc.text(sanitizePdfText(line), W / 2, nameStartY + idx * 9.5, { align: 'center' });
  });

  const underlineY = nameStartY + (nameLines.length - 1) * 9.5 + 4;
  doc.setDrawColor(navyR, navyG, navyB);
  doc.setLineWidth(0.45);
  doc.line(39.5, underlineY, W - 39.5, underlineY);

  // Fonction
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(navyR, navyG, navyB);
  doc.text(
    sanitizePdfText(`Fonction : ${participant.fonction || 'Collaborateur Yas Madagascar'}`),
    W / 2,
    125,
    { align: 'center' },
  );

  // pour sa participation réussie à la session de formation
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(navyR, navyG, navyB);
  doc.text(
    sanitizePdfText('pour sa participation réussie à la session de formation'),
    W / 2,
    158,
    { align: 'center' },
  );

  // Module Name (Bold Italic Light Blue #5E99D1)
  doc.setFont('helvetica', 'bolditalic');
  doc.setFontSize(18.5);
  doc.setTextColor(lightR, lightG, lightB);
  const modLines = doc.splitTextToSize(sanitizePdfText(syllabusData.displayTitle), 174) as string[];
  const modStartY = modLines.length > 1 ? 168 : 171.5;
  modLines.forEach((line, idx) => {
    doc.text(line, W / 2, modStartY + idx * 8, { align: 'center' });
  });

  // Effectuée du ... au ... au sein de Yas Madagascar.
  const dateSentenceY = modStartY + (modLines.length - 1) * 8 + 12;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(navyR, navyG, navyB);
  doc.text(sanitizePdfText(dateInfo.sentence), W / 2, dateSentenceY, { align: 'center' });

  // Signatures Section
  const sigLineY = 229;
  const leftCenterX = 63;
  const rightCenterX = 147;

  if (sigNatachaInfo) {
    try {
      const sigW = 62;
      const sigH = sigW * (sigNatachaInfo.height / sigNatachaInfo.width);
      doc.addImage(sigNatachaInfo.dataUrl, 'PNG', leftCenterX - sigW / 2, sigLineY - sigH - 2, sigW, sigH);
    } catch {
      // ignore
    }
  }
  if (sigRicoInfo) {
    try {
      const sigW = 54;
      const sigH = sigW * (sigRicoInfo.height / sigRicoInfo.width);
      doc.addImage(sigRicoInfo.dataUrl, 'PNG', rightCenterX - sigW / 2, sigLineY - sigH - 2, sigW, sigH);
    } catch {
      // ignore
    }
  }

  doc.setDrawColor(navyR, navyG, navyB);
  doc.setLineWidth(0.42);
  doc.line(29, sigLineY, 97, sigLineY);
  doc.line(113, sigLineY, 181, sigLineY);

  // Left Signer
  doc.setFont('helvetica', 'bolditalic');
  doc.setFontSize(10);
  doc.setTextColor(navyR, navyG, navyB);
  doc.text('Natacha AZARHOUSSEN', leftCenterX, sigLineY + 5.2, { align: 'center' });
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(9);
  doc.text('Directeur QHSSES', leftCenterX, sigLineY + 10.2, { align: 'center' });

  // Right Signer
  doc.setFont('helvetica', 'bolditalic');
  doc.setFontSize(10);
  doc.text('Rico RAKOTOARISON', rightCenterX, sigLineY + 5.2, { align: 'center' });
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(9);
  doc.text('Formateur interne HSE', rightCenterX, sigLineY + 10.2, { align: 'center' });

  // Footer issuance & validity (kept clear of bottom-right 30x30mm QR at x=171mm)
  const footerLine1 = sanitizePdfText(
    `Date de délivrance : le ${dateInfo.dateDelivrance}   -   Date de validité* : ${dateInfo.dateValidite}`,
  );
  const footerLine2 = sanitizePdfText(
    '*Sous réserve du maintien des compétences et des recyclages prévus par Yas Madagascar',
  );
  const maxFooterWidth = 122; // 105 + 61 = 166mm (< 171mm QR left edge)
  let footerFont1 = 8;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(footerFont1);
  while (doc.getTextWidth(footerLine1) > maxFooterWidth && footerFont1 > 6.4) {
    footerFont1 = Number((footerFont1 - 0.2).toFixed(2));
    doc.setFontSize(footerFont1);
  }
  doc.setTextColor(navyR, navyG, navyB);
  doc.text(footerLine1, W / 2, 259.5, { align: 'center' });

  let footerFont2 = 7.2;
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(footerFont2);
  while (doc.getTextWidth(footerLine2) > maxFooterWidth && footerFont2 > 5.8) {
    footerFont2 = Number((footerFont2 - 0.2).toFixed(2));
    doc.setFontSize(footerFont2);
  }
  doc.text(footerLine2, W / 2, 264, { align: 'center' });

  // Enlarged QR code in bottom-right corner right next to the yellow L-bar
  if (qrDataUrl) {
    try {
      const qrSize = 30;
      const qrX = W - 5.5 - 3.5 - qrSize;
      const qrY = H - 6 - 3.5 - qrSize;
      doc.addImage(qrDataUrl, 'PNG', qrX, qrY, qrSize, qrSize);
    } catch (e) {
      console.warn('QR code render error:', e);
    }
  }

  // ================= PAGE 2 : ANNEXE À L'ATTESTATION =================
  doc.addPage('a4', 'p');
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, W, H, 'F');

  // Top Left: ANNEXE À L'ATTESTATION (Bold Italic #00367C)
  doc.setFont('helvetica', 'bolditalic');
  doc.setFontSize(20);
  doc.setTextColor(navyR, navyG, navyB);
  doc.text(sanitizePdfText('ANNEXE À L’ATTESTATION'), marginL, 21);

  // Top Right Logo
  if (logoInfo) {
    try {
      const logo2W = 21.5;
      const logo2H = logo2W * (logoInfo.height / logoInfo.width);
      doc.addImage(logoInfo.dataUrl, 'PNG', W - marginR - logo2W, 9.5, logo2W, logo2H);
    } catch (e) {
      console.warn('Logo page 2 render error:', e);
    }
  }

  // Sub header bar: Formation & Durée
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(navyR, navyG, navyB);
  doc.text(sanitizePdfText(`Formation : ${syllabusData.displayTitle}`), marginL, 43);
  doc.text(sanitizePdfText(`Durée : ${dureeText}`), W - marginR, 43, { align: 'right' });

  doc.setDrawColor(navyR, navyG, navyB);
  doc.setLineWidth(0.5);
  doc.line(marginL, 45.5, W - marginR, 45.5);

  let y = 60.5;
  const iconCenterX = 16.5;
  const sectionTextX = 24.5;

  // Section 1: OBJECTIF DE LA FORMATION
  drawTargetIcon(doc, iconCenterX, y - 1.5);
  doc.setFont('helvetica', 'bolditalic');
  doc.setFontSize(13.5);
  doc.setTextColor(navyR, navyG, navyB);
  doc.text('OBJECTIF DE LA FORMATION', sectionTextX, y);

  y += 8.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.text(
    sanitizePdfText('À l’issue de cette formation, le participant est capable de :'),
    sectionTextX,
    y,
  );

  y += 6.5;
  syllabusData.objectives.forEach((pt) => {
    drawSingleLineBullet(doc, pt, sectionTextX + 3, y, 166, 8.6);
    y += 5.2;
  });

  y += 10.5;

  // Section 2: CONTENU / PROGRAMME (2 columns, strictly 1 line per phrase)
  drawProgramIcon(doc, iconCenterX, y - 1.5);
  doc.setFont('helvetica', 'bolditalic');
  doc.setFontSize(13.5);
  doc.setTextColor(navyR, navyG, navyB);
  doc.text('CONTENU / PROGRAMME', sectionTextX, y);

  y += 9;

  const colLeftX = sectionTextX + 3;
  const colRightX = 113.5;
  const colMaxW = 82.5;
  let leftY = y;
  let rightY = y;

  syllabusData.programLeft.forEach((item) => {
    drawSingleLineBullet(doc, item, colLeftX, leftY, colMaxW, 8.4);
    leftY += 5.2;
  });

  syllabusData.programRight.forEach((item) => {
    drawSingleLineBullet(doc, item, colRightX, rightY, colMaxW, 8.4);
    rightY += 5.2;
  });

  y = Math.max(leftY, rightY) + 12.5;

  // Section 3: VALIDATION DES ACQUIS
  drawCheckCircleIcon(doc, iconCenterX, y - 1.5, 4.3, CERTIFICATE_COLORS.yellowRgb);
  doc.setFont('helvetica', 'bolditalic');
  doc.setFontSize(13.5);
  doc.setTextColor(navyR, navyG, navyB);
  doc.text('VALIDATION DES ACQUIS', sectionTextX, y);

  y += 9;
  const validStartY = y;
  syllabusData.validationItems.forEach((pt) => {
    drawSingleLineBullet(doc, pt, colLeftX, y, colMaxW, 8.4);
    y += 5.2;
  });

  // Right-side "Compétence validée" badge matching reference
  const badgeY = validStartY + 5;
  drawCheckCircleIcon(doc, 117, badgeY - 1, 2.7, [slateR, slateG, slateB]);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(navyR, navyG, navyB);
  doc.text(sanitizePdfText('Compétence validée'), 122, badgeY);

  y += 12.5;

  // Section 4: MÉTHODES PÉDAGOGIQUES
  drawMethodsIcon(doc, iconCenterX, y - 1.5);
  doc.setFont('helvetica', 'bolditalic');
  doc.setFontSize(13.5);
  doc.setTextColor(navyR, navyG, navyB);
  doc.text(sanitizePdfText('MÉTHODES PÉDAGOGIQUES'), sectionTextX, y);

  y += 9;
  let mLY = y;
  let mRY = y;
  syllabusData.methodsLeft.forEach((pt) => {
    drawSingleLineBullet(doc, pt, colLeftX, mLY, colMaxW, 8.4);
    mLY += 5.2;
  });
  syllabusData.methodsRight.forEach((pt) => {
    drawSingleLineBullet(doc, pt, colRightX, mRY, colMaxW, 8.4);
    mRY += 5.2;
  });

  // Footer Page 2
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(navyR, navyG, navyB);
  doc.text(
    sanitizePdfText('Référence documentaire : QHSSES-FRM-021 - Version 1.0 - Juin 2026'),
    W / 2,
    H - 10,
    { align: 'center' },
  );

  return doc;
}
