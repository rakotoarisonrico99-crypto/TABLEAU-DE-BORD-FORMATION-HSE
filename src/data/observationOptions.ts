export interface ObservationCategory {
  title: string;
  options: string[];
}

export const OBSERVATION_CATEGORIES: ObservationCategory[] = [
  {
    title: 'A. Observations générales',
    options: [
      'RAS (Rien à signaler)',
      'Aucune observation particulière',
      'Participation satisfaisante',
      'Bonne implication durant la formation',
      'Très bonne participation',
      'Attitude positive et constructive',
      'Comportement professionnel',
      'Respect des consignes',
      'Bonne compréhension des objectifs',
      'Progression satisfaisante',
    ],
  },
  {
    title: "B. Observations liées aux résultats de l'évaluation",
    options: [
      'Objectifs entièrement acquis',
      'Objectifs partiellement acquis',
      'Objectifs non acquis',
      'Compétences maîtrisées',
      'Compétences en cours d\'acquisition',
      'Compétences à renforcer',
      'Résultat satisfaisant',
      'Résultat très satisfaisant',
      'Résultat insuffisant',
      'Niveau conforme aux attentes',
      'Niveau supérieur aux attentes',
      'Niveau inférieur aux attentes',
    ],
  },
  {
    title: 'C. Observations après formation',
    options: [
      'Formation suivie avec succès',
      'Formation validée',
      'Formation non validée',
      'Bonne assimilation des contenus',
      'Acquisition des connaissances attendues',
      'Acquisition des compétences pratiques',
      'Mise en pratique satisfaisante',
      'Bonne capacité d\'application',
      'Besoin d\'un accompagnement complémentaire',
      'Besoin d\'une formation complémentaire',
      'Renforcement des acquis recommandé',
      'Formation à renouveler',
      'Évaluation complémentaire recommandée',
    ],
  },
  {
    title: 'D. Observations concernant les difficultés',
    options: [
      'Difficultés de compréhension',
      'Difficultés dans la mise en pratique',
      'Difficultés à appliquer les procédures',
      'Manque de maîtrise de certains points',
      'Besoin d\'explications supplémentaires',
      'Manque de participation',
      'Manque d\'assiduité',
      'Progression insuffisante',
      'Des améliorations sont nécessaires',
      'Des efforts supplémentaires sont attendus',
    ],
  },
  {
    title: 'E. Observations administratives et particulières',
    options: [
      'Certificat délivré',
      'Attestation de formation délivrée',
      'Certificat en attente de délivrance',
      'Absent à l\'évaluation',
      'Absent à la formation',
      'Évaluation reportée',
      'Évaluation non réalisée',
      'Formation interrompue',
      'Formation partiellement suivie',
      'Participant dispensé de l\'évaluation',
      'Résultat en attente de validation',
      'Observation complémentaire à préciser',
    ],
  },
];
