import * as XLSX from 'xlsx';

export type BuiltinModuleCode =
  | 'OPSH'
  | 'TH'
  | 'OPLC'
  | 'MGG'
  | 'EVAC'
  | 'EVAL'
  | 'EPI'
  | 'GPW'
  | 'IGE'
  | 'EXSH';

export type ModuleCode = BuiltinModuleCode | (string & {});

export type QuarterKey = 'Q1' | 'Q2' | 'Q3' | 'Q4' | 'Non précisé';

export const QUARTER_LEGEND: { code: 'Q1' | 'Q2' | 'Q3' | 'Q4'; label: string }[] = [
  { code: 'Q1', label: 'Quaterly 1' },
  { code: 'Q2', label: 'Quaterly 2' },
  { code: 'Q3', label: 'Quaterly 3' },
  { code: 'Q4', label: 'Quaterly 4' },
];

export type PerformanceStatus = 'exceeded' | 'on_track' | 'moderate' | 'critical';

export type RealisationType = 'interne' | 'axu';

export type ReportStatus = 'deja_fait' | 'en_cours' | 'en_attente';

export const REPORT_STATUS_ORDER: ReportStatus[] = [
  'deja_fait',
  'en_cours',
  'en_attente',
];

export const REPORT_STATUS_META: Record<
  ReportStatus,
  { label: string; selectClass: string }
> = {
  deja_fait: {
    label: 'Déjà fait',
    selectClass: 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100/70',
  },
  en_cours: {
    label: 'En cours',
    selectClass: 'bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100/70',
  },
  en_attente: {
    label: 'En attente',
    selectClass: 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100/70',
  },
};

export function getEntryReportStatus(
  entry: Pick<ParticipantEntry, 'reportStatus'>,
): ReportStatus {
  const s = entry.reportStatus;
  if (s === 'deja_fait' || s === 'en_cours' || s === 'en_attente') {
    return s;
  }
  return 'en_attente';
}

export interface ParticipantDetailItem {
  matricule: string;
  nomPrenoms: string;
  fonction: string;
  statut: 'Présent' | 'Absent';
  presenceJour1?: string;
  presenceJour2?: string;
  noteInitiale?: string;
  noteFinale?: string;
  moyenne?: number;
  noteMax?: number;
  seuilMinimum?: number;
  resultatEvaluation?: string;
  eligibleCertificat?: boolean;
}

export interface ParticipantEntry {
  id: string;
  moduleCode: ModuleCode;
  moisNum: number;
  dateFormation: string;
  dateFin?: string;
  intituleFormation: string;
  moduleExcel?: string;
  type: RealisationType;
  participants: number;
  absentCount: number;
  lieuFormation?: string;
  dureeHeures: number;
  dureeTexte?: string;
  reportStatus?: ReportStatus;
  note?: string;
  remarqueExcel?: string;
  participantDetails?: ParticipantDetailItem[];
  sourceReportId?: string;
  createdAt: string;
  responsableIntegration?: string;
  insertedAt?: string;
}

export function formatDateTimeFR(input?: string | Date | null): string {
  const d =
    input instanceof Date
      ? input
      : input
        ? new Date(input)
        : new Date();
  if (Number.isNaN(d.getTime())) {
    return typeof input === 'string' ? input : '—';
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export interface ModuleRecord {
  code: ModuleCode;
  module: string;
  objectif: number;
  realiseInterne: number;
  tauxInternePct: number;
  realiseAxu: number;
  tauxAxuPct: number;
  totalRealise: number;
  tauxAtteinteGlobalPct: number;
  heuresParSession: number | null;
  nbSessions: number | null;
  dureeTotaleH: number | null;
  includedInSourceGlobal: boolean;
  dureeJours?: 1 | 2;
  isCustom?: boolean;
  note?: string;
}

export interface QuarterRecord {
  trimestre: QuarterKey;
  code: ModuleCode | 'H0B0';
  module: string;
  objectifAnnuel: number | null;
  realiseInterne: number;
  dureeHeures?: number;
  partObjectifAnnuelPct: number | null;
}

export interface MonthlyRecord {
  moisNum: number;
  mois: string;
  moisCourt: string;
  realisationsInternes: number | null;
  dureeHeures: number | null;
  remarque?: string;
}

export interface GlobalIndicator {
  indicateur: string;
  label: string;
  valeur: number;
  unite: string;
  definition: string;
}

export interface ComputedGlobals {
  objectifTotal: number;
  realiseInterneTotal: number;
  tauxInternePct: number;
  realiseAxuTotal: number;
  tauxAxuPct: number;
  totalRealiseComplete: number;
  tauxGlobalCompletePct: number;
  totalRealiseSourceScope: number;
  tauxGlobalSourcePct: number;
  dureeTotalePrevueH: number;
  totalSessionsPrevues: number;
  totalHeuresMensuelles: number;
  totalPersonnesMensuelles: number;
}

export interface ComputedDashboardData {
  modules: ModuleRecord[];
  quarters: QuarterRecord[];
  monthly: MonthlyRecord[];
  globals: ComputedGlobals;
}

export const MODULES_DATA: ModuleRecord[] = [
  {
    code: 'OPSH',
    module: 'Opération et sauvetage en hauteur',
    objectif: 184,
    realiseInterne: 0,
    tauxInternePct: 34.8,
    realiseAxu: 0,
    tauxAxuPct: 4.3,
    totalRealise: 72,
    tauxAtteinteGlobalPct: 39.1,
    heuresParSession: 16,
    nbSessions: 15,
    dureeTotaleH: 240,
    includedInSourceGlobal: true,
    note: '64 réalisations internes issues de 15 sessions CSV (199 h) + 8 réalisations AXU (1 session, 4 absents).',
  },
  {
    code: 'TH',
    module: 'Travail en hauteur',
    objectif: 125,
    realiseInterne: 0,
    tauxInternePct: 74.4,
    realiseAxu: 0,
    tauxAxuPct: 85.6,
    totalRealise: 200,
    tauxAtteinteGlobalPct: 160.0,
    heuresParSession: 16,
    nbSessions: 17,
    dureeTotaleH: 272,
    includedInSourceGlobal: true,
    note: 'Dépassement de l’objectif annuel (+75 personnes) porté par 107 réalisations AXU (13 sessions, 3 absents) et 93 internes (18 sessions CSV, 220 h).',
  },
  {
    code: 'OPLC',
    module: 'Opération de levage',
    objectif: 216,
    realiseInterne: 0,
    tauxInternePct: 35.2,
    realiseAxu: 0,
    tauxAxuPct: 6.5,
    totalRealise: 90,
    tauxAtteinteGlobalPct: 41.7,
    heuresParSession: 16,
    nbSessions: 16,
    dureeTotaleH: 256,
    includedInSourceGlobal: true,
    note: '76 réalisations internes issues de 17 sessions CSV (240 h, 5 absents) + 14 réalisations AXU (2 sessions : Rope rigging et Activités de levage).',
  },
  {
    code: 'MGG',
    module: 'Mécanismes de gestion des griefs',
    objectif: 87,
    realiseInterne: 0,
    tauxInternePct: 51.7,
    realiseAxu: 0,
    tauxAxuPct: 0,
    totalRealise: 45,
    tauxAtteinteGlobalPct: 51.7,
    heuresParSession: 2,
    nbSessions: 8,
    dureeTotaleH: 16,
    includedInSourceGlobal: true,
    note: 'Totalité des réalisations concentrée sur le 2e trimestre (8 sessions, 45 présents).',
  },
  {
    code: 'EVAC',
    module: 'Évacuation Incendie (EVAC)',
    objectif: 143,
    realiseInterne: 0,
    tauxInternePct: 72.0,
    realiseAxu: 0,
    tauxAxuPct: 0,
    totalRealise: 103,
    tauxAtteinteGlobalPct: 72.0,
    heuresParSession: 2,
    nbSessions: 13,
    dureeTotaleH: 26,
    includedInSourceGlobal: true,
    note: 'Plus fort volume de réalisations internes du programme (103 présents sur 13 sessions en Q1 et Q2, 9 absents).',
  },
  {
    code: 'EVAL',
    module: 'Évaluation des risques',
    objectif: 323,
    realiseInterne: 0,
    tauxInternePct: 26.0,
    realiseAxu: 0,
    tauxAxuPct: 9.3,
    totalRealise: 114,
    tauxAtteinteGlobalPct: 35.3,
    heuresParSession: 4,
    nbSessions: 12,
    dureeTotaleH: 48,
    includedInSourceGlobal: true,
    note: 'Plus grand objectif annuel du programme (323 personnes) ; 84 internes (13 sessions CSV) + 30 AXU (4 sessions) ; reliquat de 209 personnes.',
  },
  {
    code: 'EPI',
    module: 'Équipier de Première Intervention',
    objectif: 196,
    realiseInterne: 0,
    tauxInternePct: 46.4,
    realiseAxu: 0,
    tauxAxuPct: 25.0,
    totalRealise: 140,
    tauxAtteinteGlobalPct: 71.4,
    heuresParSession: 8,
    nbSessions: 10,
    dureeTotaleH: 80,
    includedInSourceGlobal: true,
    note: '91 réalisations internes (11 sessions CSV, 2 absents) + 49 réalisations AXU (7 sessions, 4 absents).',
  },
  {
    code: 'GPW',
    module: 'Gestes et postures au travail (GPW)',
    objectif: 9,
    realiseInterne: 0,
    tauxInternePct: 77.8,
    realiseAxu: 0,
    tauxAxuPct: 0,
    totalRealise: 7,
    tauxAtteinteGlobalPct: 77.8,
    heuresParSession: 8,
    nbSessions: 1,
    dureeTotaleH: 8,
    includedInSourceGlobal: true,
    note: '7 présents sur 2 sessions d’avril (Barikadimy et INSCAE).',
  },
  {
    code: 'IGE',
    module: 'Inspection et gestion des équipements',
    objectif: 316,
    realiseInterne: 0,
    tauxInternePct: 1.6,
    realiseAxu: 0,
    tauxAxuPct: 0,
    totalRealise: 5,
    tauxAtteinteGlobalPct: 1.6,
    heuresParSession: null,
    nbSessions: null,
    dureeTotaleH: null,
    includedInSourceGlobal: false,
    note: 'Intitulé CEIM dans les feuilles trimestrielles. 1 session en Q4 (22/10/2026 à Campus Ambondrona, 5 présents).',
  },
  {
    code: 'EXSH',
    module: 'Exercice - sauvetage en hauteur',
    objectif: 25,
    realiseInterne: 3,
    tauxInternePct: 12.0,
    realiseAxu: 0,
    tauxAxuPct: 0,
    totalRealise: 3,
    tauxAtteinteGlobalPct: 12.0,
    heuresParSession: null,
    nbSessions: null,
    dureeTotaleH: null,
    includedInSourceGlobal: false,
    note: 'Trimestre non précisé dans la source ; conservé en base (non inclus dans le journal des 98 sessions CSV).',
  },
];

export const QUARTERS_DATA: QuarterRecord[] = [
  // Q1 (rempli dynamiquement depuis les sessions CSV S001–S098 + saisies)
  { trimestre: 'Q1', code: 'OPSH', module: 'Opération et sauvetage en hauteur', objectifAnnuel: 184, realiseInterne: 0, partObjectifAnnuelPct: 0 },
  { trimestre: 'Q1', code: 'TH', module: 'Travail en hauteur', objectifAnnuel: 125, realiseInterne: 0, partObjectifAnnuelPct: 0 },
  { trimestre: 'Q1', code: 'OPLC', module: 'Opération de levage', objectifAnnuel: 216, realiseInterne: 0, partObjectifAnnuelPct: 0 },
  { trimestre: 'Q1', code: 'MGG', module: 'Mécanismes de gestion des griefs', objectifAnnuel: 87, realiseInterne: 0, partObjectifAnnuelPct: 0 },
  { trimestre: 'Q1', code: 'EVAC', module: 'Évacuation Incendie (EVAC)', objectifAnnuel: 143, realiseInterne: 0, partObjectifAnnuelPct: 0 },
  { trimestre: 'Q1', code: 'EVAL', module: 'Évaluation des risques', objectifAnnuel: 323, realiseInterne: 0, partObjectifAnnuelPct: 0 },
  { trimestre: 'Q1', code: 'EPI', module: 'Équipier de Première Intervention', objectifAnnuel: 196, realiseInterne: 0, partObjectifAnnuelPct: 0 },
  { trimestre: 'Q1', code: 'GPW', module: 'Gestes et postures au travail (GPW)', objectifAnnuel: 9, realiseInterne: 0, partObjectifAnnuelPct: 0 },
  // Q2
  { trimestre: 'Q2', code: 'OPSH', module: 'Opération et sauvetage en hauteur', objectifAnnuel: 184, realiseInterne: 0, partObjectifAnnuelPct: 0 },
  { trimestre: 'Q2', code: 'TH', module: 'Travail en hauteur', objectifAnnuel: 125, realiseInterne: 0, partObjectifAnnuelPct: 0 },
  { trimestre: 'Q2', code: 'OPLC', module: 'Opération de levage', objectifAnnuel: 216, realiseInterne: 0, partObjectifAnnuelPct: 0 },
  { trimestre: 'Q2', code: 'MGG', module: 'Mécanismes de gestion des griefs', objectifAnnuel: 87, realiseInterne: 0, partObjectifAnnuelPct: 0 },
  { trimestre: 'Q2', code: 'EVAC', module: 'Évacuation Incendie (EVAC)', objectifAnnuel: 143, realiseInterne: 0, partObjectifAnnuelPct: 0 },
  { trimestre: 'Q2', code: 'EVAL', module: 'Évaluation des risques', objectifAnnuel: 323, realiseInterne: 0, partObjectifAnnuelPct: 0 },
  { trimestre: 'Q2', code: 'EPI', module: 'Équipier de Première Intervention', objectifAnnuel: 196, realiseInterne: 0, partObjectifAnnuelPct: 0 },
  { trimestre: 'Q2', code: 'GPW', module: 'Gestes et postures au travail (GPW)', objectifAnnuel: 9, realiseInterne: 0, partObjectifAnnuelPct: 0 },
  // Q3
  { trimestre: 'Q3', code: 'OPSH', module: 'Opération et sauvetage en hauteur', objectifAnnuel: 184, realiseInterne: 0, partObjectifAnnuelPct: 0 },
  { trimestre: 'Q3', code: 'TH', module: 'Travail en hauteur', objectifAnnuel: 125, realiseInterne: 0, partObjectifAnnuelPct: 0 },
  { trimestre: 'Q3', code: 'OPLC', module: 'Opération de levage', objectifAnnuel: 216, realiseInterne: 0, partObjectifAnnuelPct: 0 },
  { trimestre: 'Q3', code: 'MGG', module: 'Mécanismes de gestion des griefs', objectifAnnuel: 87, realiseInterne: 0, partObjectifAnnuelPct: 0 },
  { trimestre: 'Q3', code: 'EVAC', module: 'Évacuation Incendie (EVAC)', objectifAnnuel: 143, realiseInterne: 0, partObjectifAnnuelPct: 0 },
  { trimestre: 'Q3', code: 'EVAL', module: 'Évaluation des risques', objectifAnnuel: 323, realiseInterne: 0, partObjectifAnnuelPct: 0 },
  { trimestre: 'Q3', code: 'EPI', module: 'Équipier de Première Intervention', objectifAnnuel: 196, realiseInterne: 0, partObjectifAnnuelPct: 0 },
  { trimestre: 'Q3', code: 'GPW', module: 'Gestes et postures au travail (GPW)', objectifAnnuel: 9, realiseInterne: 0, partObjectifAnnuelPct: 0 },
  // Q4 & spéciaux
  { trimestre: 'Q4', code: 'OPSH', module: 'Opération et sauvetage en hauteur', objectifAnnuel: 184, realiseInterne: 0, partObjectifAnnuelPct: 0 },
  { trimestre: 'Q4', code: 'TH', module: 'Travail en hauteur', objectifAnnuel: 125, realiseInterne: 0, partObjectifAnnuelPct: 0 },
  { trimestre: 'Q4', code: 'OPLC', module: 'Opération de levage', objectifAnnuel: 216, realiseInterne: 0, partObjectifAnnuelPct: 0 },
  { trimestre: 'Q4', code: 'MGG', module: 'Mécanismes de gestion des griefs', objectifAnnuel: 87, realiseInterne: 0, partObjectifAnnuelPct: 0 },
  { trimestre: 'Q4', code: 'EVAC', module: 'Évacuation Incendie (EVAC)', objectifAnnuel: 143, realiseInterne: 0, partObjectifAnnuelPct: 0 },
  { trimestre: 'Q4', code: 'EVAL', module: 'Évaluation des risques', objectifAnnuel: 323, realiseInterne: 0, partObjectifAnnuelPct: 0 },
  { trimestre: 'Q4', code: 'EPI', module: 'Équipier de Première Intervention', objectifAnnuel: 196, realiseInterne: 0, partObjectifAnnuelPct: 0 },
  { trimestre: 'Q4', code: 'GPW', module: 'Gestes et postures au travail (GPW)', objectifAnnuel: 9, realiseInterne: 0, partObjectifAnnuelPct: 0 },
  { trimestre: 'Q4', code: 'IGE', module: 'Inspection et gestion des équipements', objectifAnnuel: 316, realiseInterne: 0, partObjectifAnnuelPct: 0 },
  { trimestre: 'Non précisé', code: 'EXSH', module: 'Exercice - sauvetage en hauteur', objectifAnnuel: 25, realiseInterne: 3, partObjectifAnnuelPct: 12.0 },
  { trimestre: 'Q4', code: 'H0B0', module: 'Habilitation électrique H0B0', objectifAnnuel: null, realiseInterne: 1, partObjectifAnnuelPct: null },
];

export const MONTHLY_DATA: MonthlyRecord[] = [
  { moisNum: 1, mois: 'Janvier', moisCourt: 'Jan', realisationsInternes: 0, dureeHeures: 0 },
  { moisNum: 2, mois: 'Février', moisCourt: 'Fév', realisationsInternes: 0, dureeHeures: 0 },
  { moisNum: 3, mois: 'Mars', moisCourt: 'Mar', realisationsInternes: 0, dureeHeures: 0 },
  { moisNum: 4, mois: 'Avril', moisCourt: 'Avr', realisationsInternes: 0, dureeHeures: 0 },
  { moisNum: 5, mois: 'Mai', moisCourt: 'Mai', realisationsInternes: 0, dureeHeures: 0 },
  { moisNum: 6, mois: 'Juin', moisCourt: 'Juin', realisationsInternes: 0, dureeHeures: 0 },
  { moisNum: 7, mois: 'Juillet', moisCourt: 'Juil', realisationsInternes: 0, dureeHeures: 0 },
  { moisNum: 8, mois: 'Août', moisCourt: 'Août', realisationsInternes: 0, dureeHeures: 0 },
  { moisNum: 9, mois: 'Septembre', moisCourt: 'Sept', realisationsInternes: 0, dureeHeures: 0 },
  { moisNum: 10, mois: 'Octobre', moisCourt: 'Oct', realisationsInternes: 0, dureeHeures: 0 },
  { moisNum: 11, mois: 'Novembre', moisCourt: 'Nov', realisationsInternes: null, dureeHeures: null, remarque: 'non renseigné' },
  { moisNum: 12, mois: 'Décembre', moisCourt: 'Déc', realisationsInternes: null, dureeHeures: null, remarque: 'non renseigné' },
];

export const GLOBAL_INDICATORS: GlobalIndicator[] = [
  { indicateur: 'objectif_total', label: 'Objectif total', valeur: 1624, unite: 'pers.', definition: 'Somme des objectifs des 10 modules' },
  { indicateur: 'realise_interne_total', label: 'Réalisé interne', valeur: 571, unite: 'pers.', definition: '568 présents (98 sessions CSV S001–S098) + 3 exercices EXSH' },
  { indicateur: 'taux_interne_pct', label: 'Taux interne', valeur: 35.2, unite: '%', definition: '571 ÷ 1 624' },
  { indicateur: 'realise_axu_total', label: 'Réalisé AXU', valeur: 208, unite: 'pers.', definition: '208 présents issus de 27 sessions Partenaire AXU (11 absents)' },
  { indicateur: 'taux_axu_pct', label: 'Taux AXU', valeur: 12.8, unite: '%', definition: '208 ÷ 1 624' },
  { indicateur: 'total_realise', label: 'Total réalisé', valeur: 779, unite: 'pers.', definition: 'Total consolidé (571 internes + 208 AXU). Périmètre 8 modules initiaux : 771' },
  { indicateur: 'taux_atteinte_global_pct', label: 'Taux d’atteinte global', valeur: 48.0, unite: '%', definition: 'Consolidé sur 10 modules (779 ÷ 1 624). Périmètre initial : 47,5 %' },
  { indicateur: 'duree_totale_prevue_h', label: 'Durée totale prévue', valeur: 946, unite: 'h', definition: 'Heures × sessions prévues (823,5 h réalisées sur 98 sessions CSV)' },
];

export const ACRONYMS = [
  { code: 'OPSH', label: 'Opération et sauvetage en hauteur' },
  { code: 'TH', label: 'Travail en hauteur' },
  { code: 'OPLC', label: 'Opération de levage' },
  { code: 'MGG', label: 'Mécanismes de gestion des griefs' },
  { code: 'EVAC', label: 'Évacuation incendie' },
  { code: 'EVAL', label: 'Évaluation des risques' },
  { code: 'EPI', label: 'Équipier de première intervention' },
  { code: 'GPW', label: 'Gestes et postures au travail' },
  { code: 'IGE', label: 'Inspection et gestion des équipements (CEIM dans les feuilles trimestrielles)' },
  { code: 'EXSH', label: 'Exercice de sauvetage en hauteur' },
  { code: 'H0B0', label: 'Habilitation électrique (1 réalisation Q4 hors totaux)' },
];

export const ATTENTION_POINTS = [
  {
    titre: 'Intégration des 98 sessions internes CSV (568 présents)',
    detail: 'Les 98 sessions S001 à S098 (Février à Octobre 2026) totalisent 568 participants présents, 20 absents (taux d’absentéisme global de 3,4 %) et 823,5 h de formation répertoriées.',
  },
  {
    titre: 'Intégration des 27 sessions Partenaire AXU (208 présents)',
    detail: 'Les 27 formations dispensées par Axian University (Février à Septembre 2026) totalisent 208 présents et 11 absents : TH (107), EPI (49), EVAL (30), OPLC (14) et OPSH (8), portant le total global à 779 (48,0 %).',
  },
  {
    titre: 'Réconciliation du total interne (571) et écarts mis à jour',
    detail: '568 présents internes CSV + 3 exercices EXSH = 571 internes. Côté AXU, le suivi détaillé actualise TH (107 vs 103), OPLC (14 vs 8), EVAL (30 vs 22), OPSH (8 vs 12) et EPI (49 vs 60).',
  },
  {
    titre: 'Habilitation électrique H0B0 hors périmètre',
    detail: '1 réalisation « Habilitation électrique H0B0 » apparaît en Q4 mais n’est comptabilisée dans aucun total ni aucun objectif annuel.',
  },
  {
    titre: 'Heures prévues (946 h) vs heures des sessions CSV (823,5 h)',
    detail: 'La durée prévue reste de 946 h (92 sessions planifiées). Sur les 98 sessions internes CSV, 96 précisent un volume horaire totalisant 823,5 h (les sessions S031 et S052 mentionnent « 1 journée » sans volume horaire chiffré).',
  },
  {
    titre: 'Mois et modules non renseignés',
    detail: 'Novembre et Décembre ne sont pas encore renseignés ; Janvier affiche 0. Les 125 sessions (98 internes + 27 AXU) sont consultables, filtrables et exportables dans l’Historique des ajouts.',
  },
];

export function getQuarterForMonth(moisNum: number): 'Q1' | 'Q2' | 'Q3' | 'Q4' {
  if (moisNum <= 3) return 'Q1';
  if (moisNum <= 6) return 'Q2';
  if (moisNum <= 9) return 'Q3';
  return 'Q4';
}

const round1 = (val: number): number => Math.round(val * 10) / 10;

export function computeDashboardData(
  entries: ParticipantEntry[],
  objectifOverrides: Partial<Record<ModuleCode, number>> = {},
  customModules: ModuleRecord[] = [],
  axuOverrides: Partial<Record<ModuleCode, number>> = {},
  programYear: number = 2026,
): ComputedDashboardData {
  const is2026Baseline = programYear === 2026;

  // 1. Modules
  const allBaseModules: ModuleRecord[] = [...MODULES_DATA, ...customModules];
  const modules: ModuleRecord[] = allBaseModules.map((base) => {
    const objectif = objectifOverrides[base.code] ?? base.objectif;
    const modEntries = entries.filter((e) => e.moduleCode === base.code);

    const addInterne = modEntries
      .filter((e) => e.type === 'interne')
      .reduce((acc, e) => acc + e.participants, 0);
    const addAxu = modEntries
      .filter((e) => e.type === 'axu')
      .reduce((acc, e) => acc + e.participants, 0);

    const baseInterne = is2026Baseline ? base.realiseInterne : 0;
    const baseAxu = is2026Baseline ? base.realiseAxu : 0;

    const realiseInterne = baseInterne + addInterne;
    const computedAxu = baseAxu + addAxu;
    const realiseAxu =
      axuOverrides[base.code] !== undefined ? axuOverrides[base.code]! : computedAxu;
    const totalRealise = realiseInterne + realiseAxu;

    const baseDureeH = is2026Baseline ? (base.dureeTotaleH ?? 0) : 0;
    const addHours = modEntries
      .filter((e) => e.type === 'interne')
      .reduce((acc, e) => acc + (e.dureeHeures || 0), 0);
    const dureeTotaleH = base.dureeTotaleH !== null || addHours > 0 ? round1(baseDureeH + addHours) : null;

    return {
      ...base,
      objectif,
      realiseInterne,
      tauxInternePct: objectif > 0 ? round1((realiseInterne / objectif) * 100) : 0,
      realiseAxu,
      tauxAxuPct: objectif > 0 ? round1((realiseAxu / objectif) * 100) : 0,
      totalRealise,
      tauxAtteinteGlobalPct: objectif > 0 ? round1((totalRealise / objectif) * 100) : 0,
      dureeTotaleH,
      note:
        is2026Baseline || base.isCustom
          ? base.note
          : `Programme ${programYear} · ${realiseInterne} interne${realiseInterne > 1 ? 's' : ''}, ${realiseAxu} AXU`,
    };
  });

  // 2. Quarters (tracks realiseInterne & dureeHeures per module & quarter)
  const quartersMap = new Map<string, QuarterRecord>();
  if (is2026Baseline) {
    QUARTERS_DATA.forEach((q) => {
      const modOverride = q.code !== 'H0B0' ? objectifOverrides[q.code] : undefined;
      const objectifAnnuel = modOverride ?? q.objectifAnnuel;
      quartersMap.set(`${q.trimestre}::${q.code}`, {
        ...q,
        objectifAnnuel,
        dureeHeures: q.dureeHeures ?? 0,
        partObjectifAnnuelPct:
          objectifAnnuel && objectifAnnuel > 0
            ? round1((q.realiseInterne / objectifAnnuel) * 100)
            : null,
      });
    });
  } else {
    const standardQuarters: ('Q1' | 'Q2' | 'Q3' | 'Q4')[] = ['Q1', 'Q2', 'Q3', 'Q4'];
    standardQuarters.forEach((trimestre) => {
      modules.forEach((mod) => {
        quartersMap.set(`${trimestre}::${mod.code}`, {
          trimestre,
          code: mod.code,
          module: mod.module,
          objectifAnnuel: mod.objectif,
          realiseInterne: 0,
          dureeHeures: 0,
          partObjectifAnnuelPct: 0,
        });
      });
    });
  }

  entries
    .filter((e) => e.type === 'interne')
    .forEach((e) => {
      const trimestre = getQuarterForMonth(e.moisNum);
      const key = `${trimestre}::${e.moduleCode}`;
      const modCurrent = modules.find((m) => m.code === e.moduleCode);
      if (!modCurrent) return;

      const existing = quartersMap.get(key);
      if (existing) {
        const nextVal = existing.realiseInterne + e.participants;
        const nextHours = round1((existing.dureeHeures ?? 0) + (e.dureeHeures || 0));
        quartersMap.set(key, {
          ...existing,
          objectifAnnuel: modCurrent.objectif,
          realiseInterne: nextVal,
          dureeHeures: nextHours,
          partObjectifAnnuelPct:
            modCurrent.objectif > 0
              ? round1((nextVal / modCurrent.objectif) * 100)
              : null,
        });
      } else {
        quartersMap.set(key, {
          trimestre,
          code: e.moduleCode,
          module: modCurrent.module,
          objectifAnnuel: modCurrent.objectif,
          realiseInterne: e.participants,
          dureeHeures: round1(e.dureeHeures || 0),
          partObjectifAnnuelPct:
            modCurrent.objectif > 0
              ? round1((e.participants / modCurrent.objectif) * 100)
              : null,
        });
      }
    });

  const quarters = Array.from(quartersMap.values());

  // 3. Monthly
  const baseMonthly: MonthlyRecord[] = is2026Baseline
    ? MONTHLY_DATA
    : MONTHLY_DATA.map((m) => ({
        moisNum: m.moisNum,
        mois: m.mois,
        moisCourt: m.moisCourt,
        realisationsInternes: 0,
        dureeHeures: 0,
      }));

  const monthly: MonthlyRecord[] = baseMonthly.map((m) => {
    const monthEntries = entries.filter((e) => e.moisNum === m.moisNum);
    const internalMonthEntries = monthEntries.filter((e) => e.type === 'interne');
    if (internalMonthEntries.length === 0) return { ...m };

    const addInterne = internalMonthEntries.reduce((acc, e) => acc + e.participants, 0);
    const addHours = internalMonthEntries.reduce((acc, e) => acc + e.dureeHeures, 0);

    const nextPeople =
      m.realisationsInternes !== null
        ? m.realisationsInternes + addInterne
        : addInterne > 0
          ? addInterne
          : null;

    const nextHours =
      m.dureeHeures !== null
        ? round1(m.dureeHeures + addHours)
        : addHours > 0 || addInterne > 0
          ? round1(addHours)
          : null;

    return {
      ...m,
      realisationsInternes: nextPeople,
      dureeHeures: nextHours,
      remarque:
        m.remarque === 'non renseigné' && (addInterne > 0 || addHours > 0)
          ? 'complété via saisie'
          : m.remarque,
    };
  });

  // 4. Globals
  const objectifTotal = modules.reduce((acc, m) => acc + m.objectif, 0);
  const realiseInterneTotal = modules.reduce((acc, m) => acc + m.realiseInterne, 0);
  const realiseAxuTotal = modules.reduce((acc, m) => acc + m.realiseAxu, 0);
  const totalRealiseComplete = realiseInterneTotal + realiseAxuTotal;
  const totalRealiseSourceScope = modules
    .filter((m) => m.includedInSourceGlobal)
    .reduce((acc, m) => acc + m.totalRealise, 0);
  const dureeTotalePrevueH = modules.reduce((acc, m) => acc + (m.dureeTotaleH ?? 0), 0);
  const totalSessionsPrevues = modules.reduce((acc, m) => acc + (m.nbSessions ?? 0), 0);
  const totalHeuresMensuelles = round1(monthly.reduce((acc, m) => acc + (m.dureeHeures ?? 0), 0));
  const totalPersonnesMensuelles = monthly.reduce(
    (acc, m) => acc + (m.realisationsInternes ?? 0),
    0,
  );

  return {
    modules,
    quarters,
    monthly,
    globals: {
      objectifTotal,
      realiseInterneTotal,
      tauxInternePct: objectifTotal > 0 ? round1((realiseInterneTotal / objectifTotal) * 100) : 0,
      realiseAxuTotal,
      tauxAxuPct: objectifTotal > 0 ? round1((realiseAxuTotal / objectifTotal) * 100) : 0,
      totalRealiseComplete,
      tauxGlobalCompletePct:
        objectifTotal > 0 ? round1((totalRealiseComplete / objectifTotal) * 100) : 0,
      totalRealiseSourceScope,
      tauxGlobalSourcePct:
        objectifTotal > 0 ? round1((totalRealiseSourceScope / objectifTotal) * 100) : 0,
      dureeTotalePrevueH,
      totalSessionsPrevues,
      totalHeuresMensuelles,
      totalPersonnesMensuelles,
    },
  };
}

export function getModuleStatus(pct: number): {
  key: PerformanceStatus;
  label: string;
  textClass: string;
  barClass: string;
} {
  if (pct >= 100) {
    return {
      key: 'exceeded',
      label: 'Objectif dépassé',
      textClass: 'text-emerald-700',
      barClass: 'bg-emerald-600',
    };
  }
  if (pct >= 50) {
    return {
      key: 'on_track',
      label: 'Avancement solide',
      textClass: 'text-[#003B82]',
      barClass: 'bg-[#003B82]',
    };
  }
  if (pct >= 25) {
    return {
      key: 'moderate',
      label: 'En progression',
      textClass: 'text-amber-700',
      barClass: 'bg-[#F5B800]',
    };
  }
  return {
    key: 'critical',
    label: 'Retard critique',
    textClass: 'text-rose-700',
    barClass: 'bg-rose-600',
  };
}

export function getQuartersForModule(
  code: ModuleCode,
  quartersSource: QuarterRecord[] = QUARTERS_DATA,
): QuarterRecord[] {
  return quartersSource.filter((q) => q.code === code);
}

export function getMonthlyForModule(
  code: ModuleCode,
  entries: ParticipantEntry[],
  globalMonthly: MonthlyRecord[] = MONTHLY_DATA,
): MonthlyRecord[] {
  const modEntries = entries.filter((e) => e.moduleCode === code && e.type === 'interne');
  return MONTHLY_DATA.map((baseMonth, idx) => {
    const monthEntries = modEntries.filter((e) => e.moisNum === baseMonth.moisNum);
    const people = monthEntries.reduce((acc, e) => acc + e.participants, 0);
    const hours = round1(monthEntries.reduce((acc, e) => acc + (e.dureeHeures || 0), 0));
    const globalRef = globalMonthly[idx];
    const isUnpopulated =
      monthEntries.length === 0 && globalRef?.realisationsInternes === null;

    return {
      ...baseMonth,
      realisationsInternes: isUnpopulated ? null : people,
      dureeHeures: isUnpopulated ? null : hours,
      remarque: isUnpopulated
        ? 'non renseigné'
        : monthEntries.length > 0
          ? `${monthEntries.length} session${monthEntries.length > 1 ? 's' : ''}`
          : undefined,
    };
  });
}

export function formatNumberFR(value: number | null | undefined, decimals = 0): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return value.toLocaleString('fr-FR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function downloadCSV(filename: string, headers: string[], rows: (string | number | null)[][]): void {
  const escape = (val: string | number | null): string => {
    if (val === null || val === undefined) return '';
    const str = String(val);
    if (str.includes(';') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent =
    '\uFEFF' +
    [headers.map(escape).join(';'), ...rows.map((r) => r.map(escape).join(';'))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export interface ExcelSheetInput {
  name: string;
  headers: string[];
  rows: (string | number | null)[][];
  colWidths?: number[];
}

export function appendDownloadTimestampToFilename(
  filename: string,
  now: Date = new Date(),
): string {
  const pad2 = (n: number) => String(n).padStart(2, '0');
  const datePart = `${pad2(now.getDate())}-${pad2(now.getMonth() + 1)}-${now.getFullYear()}`;
  const timePart = `${pad2(now.getHours())}h${pad2(now.getMinutes())}m${pad2(now.getSeconds())}`;
  const stamp = `${datePart}_${timePart}`;
  const dotIdx = filename.lastIndexOf('.');
  if (dotIdx <= 0) return `${filename}_${stamp}`;
  return `${filename.slice(0, dotIdx)}_${stamp}${filename.slice(dotIdx)}`;
}

export function downloadWorkbookExcel(filename: string, sheets: ExcelSheetInput[]): void {
  const wb = XLSX.utils.book_new();
  sheets.forEach((sheet) => {
    const aoa = [
      sheet.headers,
      ...sheet.rows.map((row) => row.map((cell) => (cell === null || cell === undefined ? '' : cell))),
    ];
    const ws = XLSX.utils.aoa_to_sheet(aoa);

    // Style cells matching reference image
    const range = XLSX.utils.decode_range(ws['!ref'] || 'A1:E1');
    for (let R = range.s.r; R <= range.e.r; ++R) {
      for (let C = range.s.c; C <= range.e.c; ++C) {
        const cellAddress = XLSX.utils.encode_cell({ r: R, c: C });
        if (!ws[cellAddress]) continue;
        const cell = ws[cellAddress];
        const val = String(cell.v || '');

        if (!cell.s) cell.s = {};

        if (R === 0) {
          // Header row: dark navy background, white bold text
          cell.s.fill = { fgColor: { rgb: '1E293B' } };
          cell.s.font = { bold: true, color: { rgb: 'FFFFFF' }, sz: 11 };
          cell.s.alignment = { horizontal: 'center', vertical: 'center', wrapText: true };
        } else {
          cell.s.font = { sz: 10, color: { rgb: '0F172A' } };
          cell.s.alignment = { vertical: 'center', wrapText: true };

          if (sheet.name === 'Planning hebdomadaire') {
            if (val.includes('TRAJET')) {
              // Blue fill for travel rows
              cell.s.fill = { fgColor: { rgb: 'EFF4FF' } };
              cell.s.font = { color: { rgb: '0F295C' }, bold: val.includes('TRAJET') };
            } else if (val.includes('FORMATION')) {
              // Green fill for training rows
              cell.s.fill = { fgColor: { rgb: 'EAF9F1' } };
              cell.s.font = { color: { rgb: '0E3F2C' }, bold: val.includes('FORMATION') };
            } else if (val.includes('Total global')) {
              cell.s.fill = { fgColor: { rgb: 'F1F5F9' } };
              cell.s.font = { bold: true, color: { rgb: '0F172A' } };
            }
          }
        }
      }
    }

    if (sheet.colWidths && sheet.colWidths.length > 0) {
      ws['!cols'] = sheet.colWidths.map((wch) => ({ wch }));
    } else {
      ws['!cols'] = sheet.headers.map((h, idx) => {
        const maxLen = Math.max(
          h.length,
          ...sheet.rows.map((r) => String(r[idx] ?? '').length),
        );
        return { wch: Math.min(Math.max(maxLen + 3, 12), 42) };
      });
    }

    const safeName = sheet.name.slice(0, 31).replace(/[\\/?*[\]:]/g, ' ');
    XLSX.utils.book_append_sheet(wb, ws, safeName);
  });
  XLSX.writeFile(wb, appendDownloadTimestampToFilename(filename));
}

export function computeAbsenteismeRate(presents: number, absents: number): number {
  const totalInscrits = presents + absents;
  if (totalInscrits <= 0) return 0;
  return round1((absents / totalInscrits) * 100);
}

export function formatDateFR(isoDate: string | undefined | null): string {
  if (!isoDate) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`;
  }
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('fr-FR');
}

export const TWO_DAY_MODULES: ReadonlySet<ModuleCode> = new Set<ModuleCode>([
  'TH',
  'OPSH',
  'OPLC',
]);

export function isTwoDayModule(code: ModuleCode, modules?: ModuleRecord[]): boolean {
  if (TWO_DAY_MODULES.has(code)) return true;
  return Boolean(modules?.find((m) => m.code === code)?.dureeJours === 2);
}

export function addDaysToIsoDate(isoDate: string, days: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  const date = new Date(
    Date.UTC(
      Number.parseInt(match[1], 10),
      Number.parseInt(match[2], 10) - 1,
      Number.parseInt(match[3], 10),
    ),
  );
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function formatDateRangeFR(dateDebut: string, dateFin?: string | null): string {
  if (!dateFin || dateFin === dateDebut) {
    return formatDateFR(dateDebut);
  }
  const m1 = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateDebut);
  const m2 = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateFin);
  if (!m1 || !m2) {
    return `${formatDateFR(dateDebut)} - ${formatDateFR(dateFin)}`;
  }
  const [, y1, mo1, d1] = m1;
  const [, y2, mo2, d2] = m2;
  if (y1 === y2 && mo1 === mo2) {
    return `${d1}-${d2}/${mo1}/${y1}`;
  }
  if (y1 === y2) {
    return `${d1}/${mo1}-${d2}/${mo2}/${y1}`;
  }
  return `${d1}/${mo1}/${y1}-${d2}/${mo2}/${y2}`;
}

export function calculateAutomatedSessionDuration(moduleCode: ModuleCode, participants: number): number {
  const n = Math.max(0, participants);
  switch (moduleCode) {
    case 'TH': {
      // Théorie: 7h, Pratique: 7h pour 15 participants
      const theory = 7;
      const practical = 7 * (n / 15);
      return Math.round((theory + practical) * 10) / 10;
    }
    case 'OPSH': {
      // Théorie: 7h, Pratique: 7h30 (7.5h) pour 10 participants
      const theory = 7;
      const practical = 7.5 * (n / 10);
      return Math.round((theory + practical) * 10) / 10;
    }
    case 'OPLC': {
      // Théorie: 7h, Pratique: 7h pour 15 participants
      const theory = 7;
      const practical = 7 * (n / 15);
      return Math.round((theory + practical) * 10) / 10;
    }
    case 'IGE': {
      // Théorie: 3h30 (3.5h), Pratique: 3h30 (3.5h) pour 15 participants
      const theory = 3.5;
      const practical = 3.5 * (n / 15);
      return Math.round((theory + practical) * 10) / 10;
    }
    case 'EPI': {
      // Théorie: 3h30 (3.5h), Pratique: 3h30 (3.5h) pour 15 participants
      const theory = 3.5;
      const practical = 3.5 * (n / 15);
      return Math.round((theory + practical) * 10) / 10;
    }
    default: {
      const mod = MODULES_DATA.find((m) => m.code === moduleCode);
      if (mod && mod.heuresParSession !== null) {
        return mod.heuresParSession;
      }
      return n > 0 ? 8 : 2;
    }
  }
}

export function normalizeParticipantEntry(
  raw: Partial<ParticipantEntry> & { id: string; moduleCode: ModuleCode; moisNum: number; participants: number },
  defaultYear = 2026,
): ParticipantEntry {
  const mod = MODULES_DATA.find((m) => m.code === raw.moduleCode);
  const mm = String(Math.min(12, Math.max(1, raw.moisNum || 1))).padStart(2, '0');
  const fallbackDate = `${defaultYear}-${mm}-15`;
  const participantsCount = Math.max(0, Number(raw.participants) || 0);
  const rawDuree = Number(raw.dureeHeures);
  const dureeHeures = Number.isFinite(rawDuree) && rawDuree > 0
    ? rawDuree
    : calculateAutomatedSessionDuration(raw.moduleCode, participantsCount);
  const dureeTexte = raw.dureeTexte || `${dureeHeures} h`;

  return {
    id: raw.id,
    moduleCode: raw.moduleCode,
    moisNum: raw.moisNum || 1,
    dateFormation: raw.dateFormation || fallbackDate,
    dateFin: raw.dateFin,
    intituleFormation: raw.intituleFormation || mod?.module || raw.moduleCode,
    moduleExcel: raw.moduleExcel,
    type: raw.type === 'axu' ? 'axu' : 'interne',
    participants: participantsCount,
    absentCount: Math.max(0, Number(raw.absentCount) || 0),
    lieuFormation: raw.lieuFormation,
    dureeHeures,
    dureeTexte,
    reportStatus: getEntryReportStatus(raw),
    note: raw.note,
    remarqueExcel: raw.remarqueExcel,
    participantDetails: Array.isArray(raw.participantDetails)
      ? raw.participantDetails
          .filter((item): item is ParticipantDetailItem => Boolean(item && typeof item === 'object'))
          .map((item) => ({
            matricule: String(item.matricule ?? '').trim(),
            nomPrenoms: String(item.nomPrenoms ?? '').trim(),
            fonction: String(item.fonction ?? '').trim(),
            statut: item.statut === 'Absent' ? 'Absent' : 'Présent',
          }))
      : undefined,
    sourceReportId: raw.sourceReportId,
    createdAt: raw.createdAt || new Date().toISOString(),
    responsableIntegration: raw.responsableIntegration,
    insertedAt: raw.insertedAt,
  };
}

export type PlanStatus = 'planifiee' | 'confirmee' | 'realisee' | 'reportee';
export type PlanEntryKind = 'formation' | 'trajet';

export interface PlannedTravelLeg {
  badge: 'TRAJET' | 'ROUTE';
  date: string; // YYYY-MM-DD
  heureDepart: string;
  lieuDepart: string;
  heureArrivee: string;
  lieuArrivee: string;
  dureeHeures: number;
}

export interface PlannedSession {
  id: string;
  entryKind?: PlanEntryKind;
  moduleCode: ModuleCode;
  region: string;
  trajet: string;
  lieu: string;
  dateDebut: string;
  dateFin: string;
  moisNum: number;
  type: RealisationType;
  participantsPrevus: number;
  formateur: string;
  statut: PlanStatus;
  distanceKm?: number;
  dureeTrajetHeures?: number;
  trajetBadge?: 'TRAJET' | 'ROUTE';
  heureDepart?: string;
  lieuDepart?: string;
  heureArrivee?: string;
  lieuArrivee?: string;
  horaireMatin?: string;
  horaireApresMidi?: string;
  dureeFormationHeures?: number;
  sousTitreJour1?: string;
  sousTitreJour2?: string;
  etapesTrajet?: PlannedTravelLeg[];
  note?: string;
  convertedEntryId?: string;
}

export function getSessionEntryKind(
  session: Pick<PlannedSession, 'entryKind'>,
): PlanEntryKind {
  return session.entryKind === 'trajet' ? 'trajet' : 'formation';
}

export interface RegionalRoutePreset {
  region: string;
  trajet: string;
  etapes: string[];
  distanceKm: number;
  dureeTrajetHeures: number;
}

export interface SiteLogisticsPreset {
  site: string;
  region: string;
  trajet: string;
  distanceKm: number;
  dureeTrajetHeures: number;
}

export const PLAN_SITE_LOGISTICS: SiteLogisticsPreset[] = [
  {
    site: 'ANALAMANAGA',
    region: 'Centre · Analamanga',
    trajet: 'Axe Antananarivo & Périphérie',
    distanceKm: 20,
    dureeTrajetHeures: 1,
  },
  {
    site: 'TOLIARA',
    region: 'Sud · Vakinankaratra & Haute Matsiatra',
    trajet: 'Trajet RN7 (Antsirabe → Toliara)',
    distanceKm: 930,
    dureeTrajetHeures: 16,
  },
  {
    site: 'AMBATONDRAZAKA',
    region: 'Est · Atsinanana & Alaotra',
    trajet: 'Trajet RN44 (Moramanga → Amparafaravola)',
    distanceKm: 255,
    dureeTrajetHeures: 6,
  },
  {
    site: 'AMPARAFARAVOLA',
    region: 'Est · Atsinanana & Alaotra',
    trajet: 'Trajet RN44 (Moramanga → Amparafaravola)',
    distanceKm: 305,
    dureeTrajetHeures: 7.5,
  },
  {
    site: 'BRICKAVILLE',
    region: 'Est · Atsinanana & Alaotra',
    trajet: 'Trajet RN2 (Antananarivo → Toamasina)',
    distanceKm: 250,
    dureeTrajetHeures: 5.5,
  },
  {
    site: 'MAHAJANGA',
    region: 'Nord · Boeny & Diana',
    trajet: 'Trajet RN4 / RN6 (Mahajanga → Antsiranana)',
    distanceKm: 560,
    dureeTrajetHeures: 10,
  },
  {
    site: 'AMBONDROMAMY',
    region: 'Nord · Boeny & Diana',
    trajet: 'Trajet RN4 / RN6 (Mahajanga → Antsiranana)',
    distanceKm: 420,
    dureeTrajetHeures: 7.5,
  },
  {
    site: 'DIEGO TELMA',
    region: 'Nord · Boeny & Diana',
    trajet: 'Trajet RN4 / RN6 (Mahajanga → Antsiranana)',
    distanceKm: 1080,
    dureeTrajetHeures: 20,
  },
  {
    site: 'ARIVONIMAMO HUB',
    region: 'Centre · Itasy',
    trajet: 'Trajet RN1 (Antananarivo → Miarinarivo)',
    distanceKm: 48,
    dureeTrajetHeures: 1.5,
  },
  {
    site: 'MIARINARIVO',
    region: 'Centre · Itasy',
    trajet: 'Trajet RN1 (Antananarivo → Miarinarivo)',
    distanceKm: 95,
    dureeTrajetHeures: 2.5,
  },
  {
    site: 'MAINTIRANO',
    region: 'Ouest · Melaky & Menabe',
    trajet: 'Axe Ouest (Morondava → Maintirano)',
    distanceKm: 520,
    dureeTrajetHeures: 16,
  },
  {
    site: 'MORONDAVA SANFILY',
    region: 'Ouest · Melaky & Menabe',
    trajet: 'Axe Ouest (Morondava → Maintirano)',
    distanceKm: 660,
    dureeTrajetHeures: 12,
  },
  {
    site: 'SAMBAVA TELMA',
    region: 'Nord-Est · SAVA',
    trajet: 'Axe SAVA (Sambava → Antalaha)',
    distanceKm: 1150,
    dureeTrajetHeures: 22,
  },
  {
    site: 'ANTALAHA VILLE BASSE',
    region: 'Nord-Est · SAVA',
    trajet: 'Axe SAVA (Sambava → Antalaha)',
    distanceKm: 1235,
    dureeTrajetHeures: 24,
  },
  {
    site: 'ANTSOHIHY',
    region: 'Nord · Boeny & Diana',
    trajet: 'Trajet RN4 / RN6 (Mahajanga → Antsiranana)',
    distanceKm: 685,
    dureeTrajetHeures: 13,
  },
  {
    site: 'MANANJARY',
    region: 'Sud-Est · Anosy & Fitovinany',
    trajet: 'Axe Sud-Est (Mananjary → Manakara → Tolagnaro)',
    distanceKm: 520,
    dureeTrajetHeures: 11,
  },
  {
    site: 'MANAKARA',
    region: 'Sud-Est · Anosy & Fitovinany',
    trajet: 'Axe Sud-Est (Mananjary → Manakara → Tolagnaro)',
    distanceKm: 575,
    dureeTrajetHeures: 12,
  },
];

export const PLAN_LIEU_OPTIONS: string[] = PLAN_SITE_LOGISTICS.map((s) => s.site);

export function formatTrajetDurationFR(hours?: number): string {
  if (hours === undefined || !Number.isFinite(hours) || hours <= 0) return '—';
  const totalMinutes = Math.round(hours * 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${String(m).padStart(2, '0')}`;
}

export function resolveSessionTrajetHours(session: {
  dureeTrajetHeures?: number;
  lieu?: string;
  distanceKm?: number;
}): number | undefined {
  if (
    session.dureeTrajetHeures !== undefined &&
    Number.isFinite(session.dureeTrajetHeures) &&
    session.dureeTrajetHeures >= 0
  ) {
    return session.dureeTrajetHeures;
  }
  if (session.lieu) {
    const matched = PLAN_SITE_LOGISTICS.find(
      (s) => s.site.toLowerCase() === session.lieu!.trim().toLowerCase(),
    );
    if (matched) return matched.dureeTrajetHeures;
  }
  if (session.distanceKm !== undefined && Number.isFinite(session.distanceKm) && session.distanceKm > 0) {
    return Math.max(0.5, Math.round((session.distanceKm / 55) * 2) / 2);
  }
  return undefined;
}

const WEEKDAY_NAMES_FR = [
  'Dimanche',
  'Lundi',
  'Mardi',
  'Mercredi',
  'Jeudi',
  'Vendredi',
  'Samedi',
];

const SHORT_MONTHS_FR = [
  'janv.',
  'févr.',
  'mars',
  'avr.',
  'mai',
  'juin',
  'juil.',
  'août',
  'sept.',
  'oct.',
  'nov.',
  'déc.',
];

export function getMondayOfWeekIso(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  const date = new Date(
    Date.UTC(
      Number.parseInt(match[1], 10),
      Number.parseInt(match[2], 10) - 1,
      Number.parseInt(match[3], 10),
    ),
  );
  const day = date.getUTCDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  date.setUTCDate(date.getUTCDate() + diffToMonday);
  return date.toISOString().slice(0, 10);
}

export function getWeekdayNameFR(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return '';
  const date = new Date(
    Date.UTC(
      Number.parseInt(match[1], 10),
      Number.parseInt(match[2], 10) - 1,
      Number.parseInt(match[3], 10),
    ),
  );
  return WEEKDAY_NAMES_FR[date.getUTCDay()] ?? '';
}

export function formatShortDayMonthFR(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  const dayNum = Number.parseInt(match[3], 10);
  const monthIdx = Number.parseInt(match[2], 10) - 1;
  return `${dayNum} ${SHORT_MONTHS_FR[monthIdx] ?? ''}`;
}

export function formatHourClockFR(hoursFromMidnight: number): string {
  const totalMinutes = Math.max(0, Math.round(hoursFromMidnight * 60)) % (24 * 60);
  const hh = Math.floor(totalMinutes / 60);
  const mm = totalMinutes % 60;
  return `${String(hh).padStart(2, '0')}h${String(mm).padStart(2, '0')}`;
}

export const CURFEW_DAY_START_MINUTES = 5 * 60; // 05h00
export const CURFEW_DAY_END_MINUTES = 20 * 60; // 20h00

export function parseHourClockMinutes(rawClock: string, fallbackMinutes = 5 * 60): number {
  const cleaned = rawClock.trim();
  const match = /^(\d{1,2})\s*[h:]\s*(\d{1,2})?$/i.exec(cleaned);
  if (match) {
    const hh = Number.parseInt(match[1], 10);
    const mm = match[2] ? Number.parseInt(match[2], 10) : 0;
    if (Number.isFinite(hh) && Number.isFinite(mm) && hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
      return hh * 60 + mm;
    }
  }
  const hourOnly = /^(\d{1,2})$/.exec(cleaned);
  if (hourOnly) {
    const hh = Number.parseInt(hourOnly[1], 10);
    if (Number.isFinite(hh) && hh >= 0 && hh <= 23) {
      return hh * 60;
    }
  }
  return fallbackMinutes;
}

function formatClockMinutesFR(minutesFromMidnight: number): string {
  const clamped = Math.max(0, Math.min(24 * 60, Math.round(minutesFromMidnight)));
  const hh = Math.floor(clamped / 60);
  const mm = clamped % 60;
  return `${String(hh).padStart(2, '0')}h${String(mm).padStart(2, '0')}`;
}

export interface DaytimeTravelSegment {
  dayIndex: number;
  date: string;
  heureDepart: string;
  heureArrivee: string;
  dureeHeures: number;
}

export interface DaytimeTravelSchedule {
  effectiveStartDate: string;
  effectiveHeureDepart: string;
  endDate: string;
  heureArrivee: string;
  nightStops: number;
  departWasCurfewShifted: boolean;
  segments: DaytimeTravelSegment[];
}

/**
 * Calcule automatiquement la date de fin, l'heure d'arrivée et les étapes journalières
 * en respectant l'interdiction de circuler la nuit (20h00 à 05h00 -> fenêtre 05h00-20h00, max 15h/jour).
 */
export function computeDaytimeTravelSchedule(
  startDateIso: string,
  rawHeureDepart: string,
  durationHours: number,
): DaytimeTravelSchedule {
  const rawMinutes = parseHourClockMinutes(rawHeureDepart, CURFEW_DAY_START_MINUTES);
  let effectiveStartDate = startDateIso;
  let effectiveStartMin = rawMinutes;
  let departWasCurfewShifted = false;

  if (rawMinutes < CURFEW_DAY_START_MINUTES) {
    effectiveStartMin = CURFEW_DAY_START_MINUTES;
    departWasCurfewShifted = true;
  } else if (rawMinutes >= CURFEW_DAY_END_MINUTES) {
    effectiveStartDate = addDaysToIsoDate(startDateIso, 1);
    effectiveStartMin = CURFEW_DAY_START_MINUTES;
    departWasCurfewShifted = true;
  }

  const totalMinutes = Math.max(0, Math.round(durationHours * 60));
  if (totalMinutes === 0) {
    const clock = formatClockMinutesFR(effectiveStartMin);
    return {
      effectiveStartDate,
      effectiveHeureDepart: clock,
      endDate: effectiveStartDate,
      heureArrivee: clock,
      nightStops: 0,
      departWasCurfewShifted,
      segments: [],
    };
  }

  const segments: DaytimeTravelSegment[] = [];
  let remaining = totalMinutes;
  let cursorDate = effectiveStartDate;
  let cursorStartMin = effectiveStartMin;
  let endDate = effectiveStartDate;
  let heureArrivee = formatClockMinutesFR(effectiveStartMin);
  let guard = 0;

  while (remaining > 0 && guard < 30) {
    const availableToday = Math.max(0, CURFEW_DAY_END_MINUTES - cursorStartMin);
    const drivenToday = Math.min(remaining, availableToday);
    const endMinToday = cursorStartMin + drivenToday;

    segments.push({
      dayIndex: guard + 1,
      date: cursorDate,
      heureDepart: formatClockMinutesFR(cursorStartMin),
      heureArrivee: formatClockMinutesFR(endMinToday),
      dureeHeures: Math.round((drivenToday / 60) * 10) / 10,
    });

    remaining -= drivenToday;
    if (remaining <= 0) {
      endDate = cursorDate;
      heureArrivee = formatClockMinutesFR(endMinToday);
      break;
    }

    cursorDate = addDaysToIsoDate(cursorDate, 1);
    cursorStartMin = CURFEW_DAY_START_MINUTES;
    guard += 1;
  }

  return {
    effectiveStartDate,
    effectiveHeureDepart: formatClockMinutesFR(effectiveStartMin),
    endDate,
    heureArrivee,
    nightStops: Math.max(0, segments.length - 1),
    departWasCurfewShifted,
    segments,
  };
}

function formatSiteDisplayName(lieu: string): string {
  const trimmed = lieu.trim();
  if (!trimmed) return 'Site régional';
  if (trimmed === 'TOLIARA') return 'Toliara';
  if (trimmed === 'MAHAJANGA') return 'Mahajanga';
  if (trimmed === 'ANTSOHIHY') return 'Antsohihy';
  if (trimmed === 'MANAKARA') return 'Manakara';
  if (trimmed === 'MANANJARY') return 'Mananjary';
  if (trimmed === 'BRICKAVILLE') return 'Brickaville';
  if (trimmed === 'AMBATONDRAZAKA') return 'Ambatondrazaka';
  if (trimmed === 'AMPARAFARAVOLA') return 'Amparafaravola';
  if (trimmed === 'MIARINARIVO') return 'Miarinarivo';
  if (trimmed === 'MAINTIRANO') return 'Maintirano';
  return trimmed;
}

function inferRelayCity(session: Pick<PlannedSession, 'trajet' | 'lieu'>): {
  origin: string;
  relay: string;
} {
  const tr = session.trajet.toLowerCase();
  const lieu = session.lieu.toLowerCase();
  if (tr.includes('rn7') || lieu.includes('toliara') || lieu.includes('manakara') || lieu.includes('mananjary')) {
    return { origin: 'Antananarivo', relay: 'Fianarantsoa' };
  }
  if (tr.includes('rn44')) {
    return { origin: 'Antananarivo', relay: 'Moramanga' };
  }
  if (tr.includes('rn4') || tr.includes('rn6') || lieu.includes('diego')) {
    return { origin: 'Antananarivo', relay: 'Mahajanga' };
  }
  if (tr.includes('sava') || lieu.includes('sambava') || lieu.includes('antalaha')) {
    return { origin: 'Antananarivo', relay: 'Antsohihy' };
  }
  if (tr.includes('ouest') || lieu.includes('maintirano') || lieu.includes('morondava')) {
    return { origin: 'Antananarivo', relay: 'Morondava' };
  }
  return { origin: 'Antananarivo', relay: 'Étape intermédiaire' };
}

export function buildSessionTravelLegs(session: PlannedSession): PlannedTravelLeg[] {
  if (session.etapesTrajet !== undefined) {
    return session.etapesTrajet;
  }
  const totalHours = resolveSessionTrajetHours(session);
  if (!totalHours || totalHours < 2) return [];

  const dest = formatSiteDisplayName(session.lieu);
  const { origin, relay } = inferRelayCity(session);

  if (totalHours > 15 || (totalHours >= 13 && relay.toLowerCase() !== dest.toLowerCase())) {
    const schedule = computeDaytimeTravelSchedule(session.dateDebut, '05h00', totalHours);
    if (schedule.segments.length >= 2) {
      const totalDays = schedule.segments.length;
      return schedule.segments.map((seg, idx) => ({
        badge: idx === 0 ? 'TRAJET' : 'ROUTE',
        date: addDaysToIsoDate(session.dateDebut, -(totalDays - idx)),
        heureDepart: seg.heureDepart,
        lieuDepart: idx === 0 ? origin : relay,
        heureArrivee: seg.heureArrivee,
        lieuArrivee: idx === totalDays - 1 ? dest : relay,
        dureeHeures: seg.dureeHeures,
      }));
    }

    const leg1Hours = Math.min(15, Math.round((totalHours / 2) * 2) / 2);
    const leg2Hours = Math.min(15, Math.max(0.5, Math.round((totalHours - leg1Hours) * 2) / 2));
    return [
      {
        badge: 'TRAJET',
        date: addDaysToIsoDate(session.dateDebut, -2),
        heureDepart: '05h00',
        lieuDepart: origin,
        heureArrivee: formatHourClockFR(5 + leg1Hours),
        lieuArrivee: relay,
        dureeHeures: leg1Hours,
      },
      {
        badge: 'ROUTE',
        date: addDaysToIsoDate(session.dateDebut, -1),
        heureDepart: '05h00',
        lieuDepart: relay,
        heureArrivee: formatHourClockFR(5 + leg2Hours),
        lieuArrivee: dest,
        dureeHeures: leg2Hours,
      },
    ];
  }

  return [
    {
      badge: 'TRAJET',
      date: addDaysToIsoDate(session.dateDebut, -1),
      heureDepart: '05h00',
      lieuDepart: origin,
      heureArrivee: formatHourClockFR(5 + totalHours),
      lieuArrivee: dest,
      dureeHeures: totalHours,
    },
  ];
}

export const DEFAULT_REGIONAL_ROUTES: RegionalRoutePreset[] = [
  {
    region: 'Centre · Analamanga',
    trajet: 'Axe Antananarivo & Périphérie',
    etapes: ['ANALAMANAGA', 'Campus Ambondrona', 'Ankorondrano'],
    distanceKm: 35,
    dureeTrajetHeures: 1,
  },
  {
    region: 'Centre · Itasy',
    trajet: 'Trajet RN1 (Antananarivo → Miarinarivo)',
    etapes: ['ARIVONIMAMO HUB', 'MIARINARIVO'],
    distanceKm: 95,
    dureeTrajetHeures: 2.5,
  },
  {
    region: 'Est · Atsinanana & Alaotra',
    trajet: 'Trajet RN2 (Antananarivo → Toamasina)',
    etapes: ['Moramanga', 'BRICKAVILLE', 'Port de Toamasina'],
    distanceKm: 355,
    dureeTrajetHeures: 7.5,
  },
  {
    region: 'Est · Atsinanana & Alaotra',
    trajet: 'Trajet RN44 (Moramanga → Amparafaravola)',
    etapes: ['AMBATONDRAZAKA', 'AMPARAFARAVOLA'],
    distanceKm: 305,
    dureeTrajetHeures: 7.5,
  },
  {
    region: 'Nord · Boeny & Diana',
    trajet: 'Trajet RN4 / RN6 (Mahajanga → Antsiranana)',
    etapes: ['AMBONDROMAMY', 'MAHAJANGA', 'ANTSOHIHY', 'DIEGO TELMA'],
    distanceKm: 1080,
    dureeTrajetHeures: 20,
  },
  {
    region: 'Nord-Est · SAVA',
    trajet: 'Axe SAVA (Sambava → Antalaha)',
    etapes: ['SAMBAVA TELMA', 'ANTALAHA VILLE BASSE'],
    distanceKm: 1235,
    dureeTrajetHeures: 24,
  },
  {
    region: 'Ouest · Melaky & Menabe',
    trajet: 'Axe Ouest (Morondava → Maintirano)',
    etapes: ['MORONDAVA SANFILY', 'MAINTIRANO'],
    distanceKm: 660,
    dureeTrajetHeures: 16,
  },
  {
    region: 'Sud · Vakinankaratra & Haute Matsiatra',
    trajet: 'Trajet RN7 (Antsirabe → Toliara)',
    etapes: ['Antsirabe', 'Fianarantsoa', 'TOLIARA'],
    distanceKm: 930,
    dureeTrajetHeures: 16,
  },
  {
    region: 'Sud-Est · Anosy & Fitovinany',
    trajet: 'Axe Sud-Est (Mananjary → Manakara → Tolagnaro)',
    etapes: ['MANANJARY', 'MANAKARA', 'Tolagnaro'],
    distanceKm: 610,
    dureeTrajetHeures: 12,
  },
];

export const PLAN_STATUS_META: Record<
  PlanStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  planifiee: {
    label: 'Planifiée',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
    dotClass: 'bg-sky-600',
  },
  confirmee: {
    label: 'Confirmée',
    badgeClass: 'bg-[#EBF2FC] text-[#003B82] border-[#BDD3F2]',
    dotClass: 'bg-[#003B82]',
  },
  realisee: {
    label: 'Réalisée',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    dotClass: 'bg-emerald-600',
  },
  reportee: {
    label: 'Reportée',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    dotClass: 'bg-amber-600',
  },
};

export function createDefaultPlannedSessions(year = 2026): PlannedSession[] {
  const d = (mm: string, dd: string) => `${year}-${mm}-${dd}`;
  const pastStatus: PlanStatus = year <= 2026 ? 'realisee' : 'planifiee';
  const midStatus: PlanStatus = year <= 2026 ? 'confirmee' : 'planifiee';
  const rn7Monday = getMondayOfWeekIso(d('11', '23'));
  const rn7Tuesday = addDaysToIsoDate(rn7Monday, 1);
  const rn7Wednesday = addDaysToIsoDate(rn7Monday, 2);
  const rn7Thursday = addDaysToIsoDate(rn7Monday, 3);
  const rn7Friday = addDaysToIsoDate(rn7Monday, 4);
  return [
    {
      id: 'plan-1',
      moduleCode: 'EVAC',
      region: 'Centre · Analamanga',
      trajet: 'Axe Antananarivo & Périphérie',
      lieu: 'Campus Ambondrona',
      dateDebut: d('02', '10'),
      dateFin: d('02', '10'),
      moisNum: 2,
      type: 'interne',
      participantsPrevus: 28,
      formateur: 'Équipe HSE Centre',
      statut: pastStatus,
      distanceKm: 15,
      dureeTrajetHeures: 0.5,
      note: 'Vague 1 siège & campus',
    },
    {
      id: 'plan-2',
      moduleCode: 'EPI',
      region: 'Centre · Analamanga',
      trajet: 'Axe Antananarivo & Périphérie',
      lieu: 'Ankorondrano',
      dateDebut: d('03', '16'),
      dateFin: d('03', '17'),
      moisNum: 3,
      type: 'interne',
      participantsPrevus: 24,
      formateur: 'Équipe HSE Centre',
      statut: pastStatus,
      distanceKm: 20,
      dureeTrajetHeures: 1,
    },
    {
      id: 'plan-3',
      moduleCode: 'EVAL',
      region: 'Est · Atsinanana & Alaotra',
      trajet: 'Trajet RN2 (Antananarivo → Toamasina)',
      lieu: 'Moramanga',
      dateDebut: d('04', '07'),
      dateFin: d('04', '07'),
      moisNum: 4,
      type: 'interne',
      participantsPrevus: 22,
      formateur: 'Formateur Mobile Est',
      statut: pastStatus,
      distanceKm: 115,
      dureeTrajetHeures: 2.5,
      note: 'Étape aller RN2',
    },
    {
      id: 'plan-4',
      moduleCode: 'MGG',
      region: 'Est · Atsinanana & Alaotra',
      trajet: 'Trajet RN2 (Antananarivo → Toamasina)',
      lieu: 'Port de Toamasina',
      dateDebut: d('04', '09'),
      dateFin: d('04', '09'),
      moisNum: 4,
      type: 'interne',
      participantsPrevus: 25,
      formateur: 'Formateur Mobile Est',
      statut: pastStatus,
      distanceKm: 355,
      dureeTrajetHeures: 7.5,
      note: 'Regroupé sur la tournée RN2',
    },
    {
      id: 'plan-5',
      moduleCode: 'GPW',
      region: 'Sud · Vakinankaratra & Haute Matsiatra',
      trajet: 'Trajet RN7 (Antsirabe → Toliara)',
      lieu: 'Antsirabe',
      dateDebut: d('05', '12'),
      dateFin: d('05', '13'),
      moisNum: 5,
      type: 'interne',
      participantsPrevus: 12,
      formateur: 'Équipe HSE Sud',
      statut: pastStatus,
      distanceKm: 170,
      dureeTrajetHeures: 3.5,
    },
    {
      id: 'plan-6',
      moduleCode: 'OPSH',
      region: 'Nord · Boeny & Diana',
      trajet: 'Trajet RN4 / RN6 (Mahajanga → Antsiranana)',
      lieu: 'MAHAJANGA',
      dateDebut: d('07', '06'),
      dateFin: d('07', '07'),
      moisNum: 7,
      type: 'interne',
      participantsPrevus: 18,
      formateur: 'Équipe Technique Hauteur',
      statut: pastStatus,
      distanceKm: 560,
      dureeTrajetHeures: 10,
    },
    {
      id: 'plan-7',
      moduleCode: 'OPLC',
      region: 'Est · Atsinanana & Alaotra',
      trajet: 'Trajet RN2 (Antananarivo → Toamasina)',
      lieu: 'Port de Toamasina',
      dateDebut: d('08', '18'),
      dateFin: d('08', '19'),
      moisNum: 8,
      type: 'interne',
      participantsPrevus: 20,
      formateur: 'Formateur Levage Interne',
      statut: pastStatus,
      distanceKm: 355,
      dureeTrajetHeures: 7.5,
    },
    {
      id: 'plan-8',
      moduleCode: 'IGE',
      region: 'Centre · Analamanga',
      trajet: 'Axe Antananarivo & Périphérie',
      lieu: 'Campus Ambondrona',
      dateDebut: d('10', '22'),
      dateFin: d('10', '22'),
      moisNum: 10,
      type: 'interne',
      participantsPrevus: 15,
      formateur: 'Équipe HSE Centre',
      statut: pastStatus,
      distanceKm: 15,
      dureeTrajetHeures: 0.5,
    },
    {
      id: 'plan-9',
      moduleCode: 'EVAL',
      region: 'Est · Atsinanana & Alaotra',
      trajet: 'Trajet RN2 (Antananarivo → Toamasina)',
      lieu: 'BRICKAVILLE',
      dateDebut: d('11', '18'),
      dateFin: d('11', '18'),
      moisNum: 11,
      type: 'interne',
      participantsPrevus: 24,
      formateur: 'Formateur Mobile Est',
      statut: midStatus,
      distanceKm: 250,
      dureeTrajetHeures: 5.5,
      note: 'Tournée RN2 — étape 1',
    },
    {
      id: 'plan-10',
      moduleCode: 'OPLC',
      region: 'Est · Atsinanana & Alaotra',
      trajet: 'Trajet RN2 (Antananarivo → Toamasina)',
      lieu: 'Port de Toamasina',
      dateDebut: d('11', '20'),
      dateFin: d('11', '21'),
      moisNum: 11,
      type: 'axu',
      participantsPrevus: 26,
      formateur: 'Partenaire AXU',
      statut: midStatus,
      distanceKm: 355,
      dureeTrajetHeures: 7.5,
      note: 'Tournée RN2 — étape 2',
    },
    {
      id: 'plan-11',
      moduleCode: 'TH',
      region: 'Sud · Vakinankaratra & Haute Matsiatra',
      trajet: 'Trajet RN7 (Antsirabe → Toliara)',
      lieu: 'TOLIARA',
      dateDebut: rn7Wednesday,
      dateFin: rn7Thursday,
      moisNum: 11,
      type: 'interne',
      participantsPrevus: 24,
      formateur: 'Équipe HSE Sud',
      statut: 'planifiee',
      distanceKm: 930,
      dureeTrajetHeures: 26,
      horaireMatin: '8h30 - 12h00',
      horaireApresMidi: '13h30 - 16h00',
      dureeFormationHeures: 6,
      sousTitreJour1: 'Théorique',
      sousTitreJour2: 'Pratique',
      etapesTrajet: [
        {
          badge: 'TRAJET',
          date: rn7Monday,
          heureDepart: '05h00',
          lieuDepart: 'Antananarivo',
          heureArrivee: '18h00',
          lieuArrivee: 'Fianarantsoa',
          dureeHeures: 13,
        },
        {
          badge: 'ROUTE',
          date: rn7Tuesday,
          heureDepart: '05h00',
          lieuDepart: 'Fianarantsoa',
          heureArrivee: '18h00',
          lieuArrivee: 'Toliara',
          dureeHeures: 13,
        },
      ],
      note: 'Mission RN7 Sud — Travail en hauteur (Théorique & Pratique)',
    },
    {
      id: 'plan-11b',
      moduleCode: 'EPI',
      region: 'Sud · Vakinankaratra & Haute Matsiatra',
      trajet: 'Trajet RN7 (Antsirabe → Toliara)',
      lieu: 'TOLIARA',
      dateDebut: rn7Friday,
      dateFin: rn7Friday,
      moisNum: 11,
      type: 'interne',
      participantsPrevus: 20,
      formateur: 'Équipe HSE Sud',
      statut: 'planifiee',
      distanceKm: 0,
      dureeTrajetHeures: 0,
      horaireMatin: '8h30 - 12h00',
      horaireApresMidi: '13h30 - 16h00',
      dureeFormationHeures: 6,
      etapesTrajet: [],
      note: 'Couplé sur place à Toliara (mission RN7)',
    },
    {
      id: 'plan-12',
      moduleCode: 'OPSH',
      region: 'Nord · Boeny & Diana',
      trajet: 'Trajet RN4 / RN6 (Mahajanga → Antsiranana)',
      lieu: 'DIEGO TELMA',
      dateDebut: d('12', '03'),
      dateFin: d('12', '04'),
      moisNum: 12,
      type: 'interne',
      participantsPrevus: 20,
      formateur: 'Équipe Technique Hauteur',
      statut: 'planifiee',
      distanceKm: 1080,
      dureeTrajetHeures: 20,
    },
    {
      id: 'plan-13',
      moduleCode: 'EXSH',
      region: 'Nord · Boeny & Diana',
      trajet: 'Trajet RN4 / RN6 (Mahajanga → Antsiranana)',
      lieu: 'ANTSOHIHY',
      dateDebut: d('12', '07'),
      dateFin: d('12', '07'),
      moisNum: 12,
      type: 'interne',
      participantsPrevus: 14,
      formateur: 'Équipe Technique Hauteur',
      statut: 'planifiee',
      distanceKm: 685,
      dureeTrajetHeures: 13,
      note: 'Couplé avec mission Nord',
    },
    {
      id: 'plan-14',
      moduleCode: 'EVAL',
      region: 'Sud-Est · Anosy & Fitovinany',
      trajet: 'Axe Sud-Est (Mananjary → Manakara → Tolagnaro)',
      lieu: 'MANAKARA',
      dateDebut: d('12', '14'),
      dateFin: d('12', '15'),
      moisNum: 12,
      type: 'axu',
      participantsPrevus: 32,
      formateur: 'Partenaire AXU',
      statut: 'planifiee',
      distanceKm: 575,
      dureeTrajetHeures: 12,
    },
  ];
}

export function downloadPlanningExcel(
  sessions: PlannedSession[],
  modules: ModuleRecord[],
  year: number,
): void {
  const modMap = new Map(modules.map((m) => [m.code, m.module]));
  const activeSessions = sessions.filter((s) => s.statut !== 'reportee');
  const sortedSessions = [...activeSessions].sort((a, b) => a.dateDebut.localeCompare(b.dateDebut));

  const csvRows: (string | number | null)[][] = [];
  let rowId = 1;

  sortedSessions.forEach((s) => {
    const isTrajet = getSessionEntryKind(s) === 'trajet';
    const modTitle = modMap.get(s.moduleCode) ?? s.moduleCode;

    let cursor = s.dateDebut;
    let dayIdx = 0;
    while (cursor <= s.dateFin && dayIdx < 14) {
      const dayName = getWeekdayNameFR(cursor).toLowerCase();
      const dateIso = cursor;

      if (isTrajet) {
        const depart = s.lieuDepart ?? 'Antananarivo';
        const arrivee = s.lieuArrivee ?? s.lieu;
        const travelH = resolveSessionTrajetHours(s) ?? 13;
        const durMin = Math.round(travelH * 60);

        csvRows.push([
          rowId++,
          dateIso,
          dayName,
          'trajet',
          'Trajet routier',
          '',
          depart,
          arrivee,
          'journée',
          '05:00',
          '18:00',
          durMin,
          travelH,
          s.statut === 'planifiee' ? 'à faire' : s.statut,
          s.note ?? '',
        ]);
      } else {
        const isMulti = s.dateFin > s.dateDebut;
        let sub1 = s.sousTitreJour1?.toLowerCase() ?? (dayIdx === 0 ? 'théorique' : 'pratique');
        let sub2 = s.sousTitreJour2?.toLowerCase() ?? 'pratique';
        if (!isMulti) {
          sub1 = s.sousTitreJour1?.toLowerCase() ?? 'théorique';
          sub2 = '';
        } else if (dayIdx === 1) {
          sub1 = sub2;
          sub2 = '';
        }

        // Matin session
        csvRows.push([
          rowId++,
          dateIso,
          dayName,
          'formation',
          modTitle,
          sub1,
          '',
          '',
          'matin',
          '08:30',
          '12:00',
          210,
          3.5,
          s.statut === 'planifiee' ? 'à faire' : s.statut,
          s.note ?? '',
        ]);

        // Après-midi session
        csvRows.push([
          rowId++,
          dateIso,
          dayName,
          'formation',
          modTitle,
          sub2,
          '',
          '',
          'après-midi',
          '13:30',
          '16:00',
          150,
          2.5,
          s.statut === 'planifiee' ? 'à faire' : s.statut,
          s.note ?? '',
        ]);
      }

      cursor = addDaysToIsoDate(cursor, 1);
      dayIdx += 1;
    }
  });

  downloadWorkbookExcel(`hse_${year}_planning_semaine_ia.xlsx`, [
    {
      name: 'Planning Activites',
      headers: [
        'id',
        'date',
        'jour',
        'type',
        'activite',
        'detail',
        'lieu_depart',
        'lieu_arrivee',
        'periode',
        'heure_debut',
        'heure_fin',
        'duree_minutes',
        'duree_heures',
        'statut',
        'remarques',
      ],
      rows: csvRows,
      colWidths: [8, 14, 12, 12, 26, 16, 18, 18, 14, 14, 14, 14, 14, 12, 20],
    },
  ]);
}


