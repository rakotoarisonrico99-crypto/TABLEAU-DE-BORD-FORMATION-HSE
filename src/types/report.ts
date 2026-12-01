export interface SignatureData {
  signatureUrl?: string; // PNG / Data URL transparent
  signerName: string;
  signerRole: string; // "Formateur" | "Responsable" | "Participant"
  dateSigned?: string; // e.g. "16/10/2026 à 16:30"
}

export interface ParticipantAttendance {
  matricule: string;
  nom: string;
  fonction: string;
  assiduite: Record<string, string>; // e.g. { "15/10/2026": "Présent", "16/10/2026": "Présent" }
  signatureUrl?: string;
  signatureDate?: string;
}

export type EvaluationResultStatus =
  | 'Acquis'
  | 'Repasser le test'
  | 'Refaire la formation'
  | 'Non acquis';

export interface EvaluationAcquis {
  participantId: string;
  nom: string;
  scoreInitial: string; // e.g. "30/30"
  resultat: EvaluationResultStatus;
  scoreFinal: string; // e.g. "30/30"
  observation: string;
  secondeReevaluation?: boolean;
}

export interface SatisfactionParticipant {
  participantId: string;
  nom: string;
  a: number; // Satisfaction globale (1-4)
  b: number; // Atteinte des objectifs
  c: number; // Adéquation du contenu
  d: number; // Clarté du formateur
  e: number; // Compétences techniques du formateur
  f: number; // Qualité des supports
  g: number; // Utilité des compétences dans le travail
  moyenne: number; // Calculée automatiquement
  pointsForts?: string;
  suggestions?: string;
}

export interface ActionPlanRow {
  categorie: string;
  situationConstatee: string;
  actionsRecommandees: string;
  pilotageActions: string;
}

export interface EvidencePhoto {
  id: string;
  url: string;
  titre?: string;
}

export interface PracticalModule {
  titre: string;
  points: string[];
}

export interface TrainingReport {
  id: string;
  // Cartouche général
  intitule: string;
  formateur: string; // "RAKOTOARISON Rico"
  formateurSignatureUrl?: string;
  formateurSignatureDate?: string;
  responsableSignatureUrl?: string;
  responsableSignatureDate?: string;
  dateDebut?: string; // "2026-10-15"
  dateFin?: string; // "2026-10-16"
  dates: string; // "15 et 16 octobre 2026"
  datesAssiduiteList: string[]; // ["15/10/2026", "16/10/2026"]
  duree: string; // "16 heures (2 jours)"
  lieu: string; // "Campus – Ambodrona"
  nombreParticipants: number;

  // 1. Objectifs de la formation
  objectifs: string;

  // 2. Participants et assiduité
  participants: ParticipantAttendance[];
  remarqueAssiduite: string;
  attendancePhotoUrl?: string;

  // 3. Programme de la formation
  programmeIntro: string;
  sessionTheoriqueTitre: string;
  sessionTheoriquePoints: string[];
  sessionTheoriqueModules?: PracticalModule[];
  sessionPratiqueTitre: string;
  sessionPratiqueModules: PracticalModule[];

  // 4. Méthodes et outils pédagogiques
  methodesPedagogiques: string[];

  // 5. Évaluation des acquis
  seuilReussite: string; // "22,5/30"
  seuilNumerique: number; // 22.5
  noteMax: number; // 30
  evaluations: EvaluationAcquis[];
  remarqueEvaluation: string;

  // 6. Résultats de l'enquête de satisfaction
  echelleSatisfaction: string;
  tauxSatisfactionGlobal: number; // e.g. 86
  satisfactionRows: SatisfactionParticipant[];
  pointsFortsExprimes: string;
  suggestionsRecueillies: string;

  // 7. Recommandations et plan d'actions
  planActions: ActionPlanRow[];
  pointVigilanceIndividuel: string;

  // 8. Conclusion générale
  conclusionGenerale: string;

  // 9. Photos illustratives
  photosIntro: string;
  photos: EvidencePhoto[];
}

export interface SyllabusItem {
  Formation: string;
  'Public cible': string;
  Prérequis: string;
  Objectifs: string;
  'Effectif maximal': string;
  Durée: string;
  Recyclage: string;
  "Validité de l'attestation"?: string;
  Évaluations?: string;
  Formateur: string;
  'Note max'?: string;
  'Seuil de réussite'?: string;
  'Évaluation / attestation': string;
  'Programme théorique': string;
  'Programme pratique': string;
  sessionTheoriqueModules?: PracticalModule[];
  sessionPratiqueModules?: PracticalModule[];
  'Fichier source'?: string;
  Observations?: string;
  'Points forts / retours participants'?: string;
  'Suggestions des participants'?: string;
  "Recommandations / plan d'actions"?: string;
  'Méthodes pédagogiques'?: string;
  'Conclusion du rapport'?: string;
}
