export interface ActionPlanCatalogItem {
  categorie: string;
  situationConstatee: string;
  actionRecommandee: string;
}

export const ACTION_PLAN_CATALOG: ActionPlanCatalogItem[] = [
  // Acquisition des compétences
  {
    categorie: 'Acquisition des compétences',
    situationConstatee: "L'ensemble des objectifs pédagogiques a été atteint.",
    actionRecommandee: 'Maintenir le dispositif de formation et renforcer les acquis par des exercices périodiques.',
  },
  {
    categorie: 'Acquisition des compétences',
    situationConstatee: 'Les objectifs pédagogiques sont globalement atteints, avec quelques points à renforcer.',
    actionRecommandee: 'Prévoir des séances de consolidation sur les thématiques nécessitant un approfondissement.',
  },
  {
    categorie: 'Acquisition des compétences',
    situationConstatee: "Certains objectifs pédagogiques n'ont pas été suffisamment couverts.",
    actionRecommandee: 'Réviser le programme pédagogique et adapter le contenu aux besoins identifiés.',
  },
  {
    categorie: 'Acquisition des compétences',
    situationConstatee: 'Le contenu de la formation est globalement adapté aux attentes des participants.',
    actionRecommandee: 'Maintenir les contenus actuels et actualiser périodiquement les supports pédagogiques.',
  },
  {
    categorie: 'Acquisition des compétences',
    situationConstatee: 'Un décalage est constaté entre les objectifs de formation et les besoins opérationnels.',
    actionRecommandee: 'Réajuster les objectifs pédagogiques en fonction des réalités et des exigences du terrain.',
  },
  {
    categorie: 'Acquisition des compétences',
    situationConstatee: 'Niveau global de maîtrise des connaissances satisfaisant.',
    actionRecommandee: 'Maintenir les acquis par des évaluations périodiques et des rappels pédagogiques.',
  },
  {
    categorie: 'Acquisition des compétences',
    situationConstatee: 'Des écarts de niveau sont constatés entre les participants.',
    actionRecommandee: 'Adapter les approches pédagogiques et prévoir des séances de mise à niveau.',
  },
  {
    categorie: 'Acquisition des compétences',
    situationConstatee: 'Les connaissances théoriques sont mieux maîtrisées que les compétences pratiques.',
    actionRecommandee: 'Renforcer les démonstrations et les exercices pratiques.',
  },
  {
    categorie: 'Acquisition des compétences',
    situationConstatee: 'Les compétences pratiques sont globalement bien assimilées.',
    actionRecommandee: 'Maintenir les mises en situation et organiser des exercices de perfectionnement.',
  },
  {
    categorie: 'Acquisition des compétences',
    situationConstatee: 'Certaines notions nécessitent un approfondissement.',
    actionRecommandee: 'Programmer des modules complémentaires ciblés.',
  },
  {
    categorie: 'Acquisition des compétences',
    situationConstatee: 'Les résultats des évaluations sont globalement satisfaisants.',
    actionRecommandee: 'Consolider les acquis et assurer un suivi de leur application sur le terrain.',
  },

  // Organisation & suivi
  {
    categorie: 'Organisation & suivi',
    situationConstatee: 'Le déroulement général de la formation est satisfaisant.',
    actionRecommandee: "Maintenir les modalités d'organisation et les méthodes pédagogiques utilisées.",
  },
  {
    categorie: 'Organisation & suivi',
    situationConstatee: 'La durée de formation est insuffisante par rapport aux objectifs fixés.',
    actionRecommandee: 'Réévaluer la durée et prévoir davantage de temps pour les exercices pratiques.',
  },
  {
    categorie: 'Organisation & suivi',
    situationConstatee: 'Le temps consacré aux exercices pratiques est insuffisant.',
    actionRecommandee: 'Augmenter la proportion des activités pratiques dans le programme de formation.',
  },
  {
    categorie: 'Organisation & suivi',
    situationConstatee: 'Les conditions matérielles de formation sont satisfaisantes.',
    actionRecommandee: 'Maintenir les moyens logistiques et pédagogiques disponibles.',
  },
  {
    categorie: 'Organisation & suivi',
    situationConstatee: 'Les moyens pédagogiques sont insuffisants.',
    actionRecommandee: 'Renforcer les équipements, matériels de démonstration et supports pédagogiques.',
  },
  {
    categorie: 'Organisation & suivi',
    situationConstatee: "Des difficultés d'organisation ont été constatées.",
    actionRecommandee: 'Améliorer la planification, la coordination et la préparation des sessions.',
  },
  {
    categorie: 'Organisation & suivi',
    situationConstatee: 'Le nombre de participants est élevé par rapport aux moyens disponibles.',
    actionRecommandee: 'Adapter la taille des groupes pour garantir un meilleur encadrement pédagogique.',
  },
  {
    categorie: 'Organisation & suivi',
    situationConstatee: 'Les supports pédagogiques sont adaptés aux objectifs.',
    actionRecommandee: 'Maintenir les supports et procéder à leur actualisation périodique.',
  },
  {
    categorie: 'Organisation & suivi',
    situationConstatee: 'Les supports pédagogiques nécessitent une amélioration.',
    actionRecommandee: 'Réviser les documents et intégrer davantage d’exemples pratiques.',
  },
  {
    categorie: 'Organisation & suivi',
    situationConstatee: 'Les équipements de démonstration sont insuffisants.',
    actionRecommandee: 'Compléter les équipements nécessaires aux exercices et aux démonstrations.',
  },
  {
    categorie: 'Organisation & suivi',
    situationConstatee: 'Les supports de référence ne sont pas suffisamment accessibles.',
    actionRecommandee: 'Mettre à disposition les documents et fiches pratiques après la formation.',
  },
  {
    categorie: 'Organisation & suivi',
    situationConstatee: 'Les méthodes pédagogiques sont peu diversifiées.',
    actionRecommandee: 'Introduire des études de cas, simulations, démonstrations et exercices interactifs.',
  },

  // Participation & implication
  {
    categorie: 'Participation & implication',
    situationConstatee: 'Bonne participation et implication générale des participants.',
    actionRecommandee: "Maintenir les méthodes participatives et favoriser le partage d'expériences.",
  },
  {
    categorie: 'Participation & implication',
    situationConstatee: 'Participation globalement satisfaisante, mais inégale selon les activités.',
    actionRecommandee: "Diversifier les méthodes pédagogiques pour favoriser l'implication de tous.",
  },
  {
    categorie: 'Participation & implication',
    situationConstatee: 'Participation insuffisante durant les séances théoriques.',
    actionRecommandee: 'Introduire davantage d’échanges, de discussions et d’études de cas.',
  },
  {
    categorie: 'Participation & implication',
    situationConstatee: "Manque d'interaction entre le formateur et les participants.",
    actionRecommandee: 'Privilégier les méthodes interactives et les exercices collaboratifs.',
  },
  {
    categorie: 'Participation & implication',
    situationConstatee: 'Bonne dynamique collective durant les exercices pratiques.',
    actionRecommandee: 'Maintenir les travaux de groupe et les mises en situation collectives.',
  },

  // Application opérationnelle
  {
    categorie: 'Application opérationnelle',
    situationConstatee: 'Les acquis de la formation sont applicables aux activités professionnelles.',
    actionRecommandee: 'Encourager leur application quotidienne et effectuer des observations sur le terrain.',
  },
  {
    categorie: 'Application opérationnelle',
    situationConstatee: "L'application des acquis sur le terrain reste à vérifier.",
    actionRecommandee: 'Mettre en place un dispositif d’évaluation post-formation.',
  },
  {
    categorie: 'Application opérationnelle',
    situationConstatee: 'Des difficultés d’application des connaissances sont susceptibles de persister.',
    actionRecommandee: 'Prévoir un accompagnement opérationnel et des mises en situation complémentaires.',
  },
  {
    categorie: 'Application opérationnelle',
    situationConstatee: 'Les pratiques professionnelles nécessitent une amélioration.',
    actionRecommandee: 'Renforcer les actions de sensibilisation et les contrôles des pratiques.',
  },
  {
    categorie: 'Application opérationnelle',
    situationConstatee: 'Le maintien des compétences dans le temps nécessite un suivi.',
    actionRecommandee: 'Établir un programme périodique de recyclage et de suivi des compétences.',
  },
  {
    categorie: 'Application opérationnelle',
    situationConstatee: 'Les besoins de formation complémentaire sont identifiés.',
    actionRecommandee: 'Intégrer les besoins recensés dans le plan de formation annuel.',
  },
];
