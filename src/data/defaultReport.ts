import { TrainingReport } from '../types/report';

export const defaultReport: TrainingReport = {
  id: 'report-travail-hauteur-2026',
  intitule: 'Travail en hauteur et protection contre les chutes',
  formateur: 'RAKOTOARISON Rico',
  dateDebut: '2026-10-15',
  dateFin: '2026-10-16',
  dates: '15 et 16 octobre 2026',
  datesAssiduiteList: ['15/10/2026', '16/10/2026'],
  duree: '2 jours (14 heures minimum)',
  lieu: 'CAMPUS - Salle AMBONDRONA',
  nombreParticipants: 3,

  // 1. Objectifs
  objectifs:
    "Prévenir les risques de chute et les accidents liés aux travaux en hauteur ; développer l'autonomie et les compétences réglementaires, les techniques d'accès et de progression sur cordes et l'utilisation des EPI.",

  // 2. Participants et assiduité
  participants: [
    {
      matricule: '990045',
      nom: 'Mika RASOLOFOJAONA',
      fonction: 'Technicien O&M; Field',
      assiduite: {
        '15/10/2026': 'Présent',
        '16/10/2026': 'Présent',
      },
    },
    {
      matricule: '218017',
      nom: 'Todiarimanjaka RAKOTONJANAHARY',
      fonction: 'Tec O&M; RAN',
      assiduite: {
        '15/10/2026': 'Présent',
        '16/10/2026': 'Présent',
      },
    },
    {
      matricule: 'AF00023',
      nom: 'Lova RANDRIAMBOLOLONA',
      fonction: 'Support Implementation Specialist',
      assiduite: {
        '15/10/2026': 'Présent',
        '16/10/2026': 'Présent',
      },
    },
  ],
  remarqueAssiduite: 'Les trois participants ont assisté aux deux journées de formation.',

  // 3. Programme
  programmeIntro:
    "La formation « Travail en hauteur » (16 heures (2 jours)) visait à prévenir les risques de chute et les accidents liés aux travaux en hauteur ; développer l'autonomie et les compétences réglementaires, les techniques d'accès et de progression sur cordes et l'utilisation des EPI. Elle a alterné des apports théoriques, des démonstrations et des exercices pratiques sur site, suivis d'une évaluation des acquis.",
  sessionTheoriqueTitre: 'Session théorique – 15 octobre 2026',
  sessionTheoriquePoints: [
    'Les huit Normes de performance de la SFI.',
    'Introduction et définitions des travaux en hauteur.',
    'Protection contre les chutes : énergie cinétique, force de choc et chute libre.',
    'Réglementation des travaux en hauteur : plan de protection contre les chutes, évaluation des risques et hiérarchie des mesures de prévention.',
    'Techniques de travaux en hauteur : interventions sur pylônes ou mâts, sur toitures et accès/travail sur façades.',
    "Gestion des équipements de protection contre les chutes : identification, limites d'utilisation, certification, normes, inspection et contrôle.",
    'Importance du contrôle croisé avant toute intervention en hauteur.',
    'Gestion du facteur de chute, distance de dégagement et effet pendulaire.',
    'Nœuds utiles à la prévention des chutes : nœud de huit double, papillon alpin et boucle double en huit.',
    'Lignes de vie temporaires (référence mentionnée dans le support : EN 795:2012), verticales et horizontales : installation et utilisation.',
  ],
  sessionPratiqueTitre: 'Session pratique – 16 octobre 2026',
  sessionPratiqueModules: [
    {
      titre: 'Préparation et vérification',
      points: [
        'Inspection visuelle des équipements.',
        'Mise en place du harnais et de ses accessoires, étape par étape.',
        'Vérification croisée en binôme.',
      ],
    },
    {
      titre: 'Réalisation des nœuds',
      points: ['Nœud de huit double.', 'Nœud papillon alpin.', 'Boucle double en huit.'],
    },
    {
      titre: 'Utilisation des équipements',
      points: ["Utilisation d'un mousqueton, d'un descendeur, d'un bloqueur, d'un ascenseur et d'un anneau cousu."],
    },
    {
      titre: 'Montée et descente sur pylône',
      points: [
        "Déplacement à l'aide d'une double longe avec absorbeur.",
        'Gestion des facteurs de chute et de la hauteur de dégagement.',
        'Utilisation de la longe de positionnement.',
      ],
    },
    {
      titre: 'Lignes de vie temporaires et permanentes',
      points: [
        "Installation et utilisation d'une ligne de vie verticale.",
        "Installation et utilisation d'une ligne de vie horizontale.",
      ],
    },
    {
      titre: 'Travail sur façade – accès sur corde',
      points: [
        "Mise en place du système de descente et sélection de points d'ancrage sûrs.",
        'Déplacement vertical sur corde : descente et montée.',
        "Utilisation d'un système de retenue au poste de travail.",
        "Mise en place de zones d'exclusion et balisage de sécurité.",
      ],
    },
  ],

  // 4. Méthodes
  methodesPedagogiques: [
    'Projection de présentations PowerPoint.',
    'Mise à disposition du support de cours.',
    'Quiz de vérification des connaissances.',
    'Présentation des équipements de protection contre les chutes.',
    'Démonstrations et exercices pratiques sur site.',
  ],

  // 5. Évaluation
  seuilReussite: '> 22,5/30 (75 %)',
  seuilNumerique: 22.5,
  noteMax: 30,
  evaluations: [
    {
      participantId: '990045',
      nom: 'Mika RASOLOFOJAONA',
      scoreInitial: '30/30',
      resultat: 'Acquis',
      scoreFinal: '30/30',
      observation:
        "Une habitude à corriger a été relevée concernant l'application des gestes de sécurité de base.",
    },
    {
      participantId: '218017',
      nom: 'Todiarimanjaka RAKOTONJANAHARY',
      scoreInitial: '27/30',
      resultat: 'Acquis',
      scoreFinal: '27/30',
      observation: 'Aucune observation particulière (N/A dans la trame initiale).',
    },
    {
      participantId: 'AF00023',
      nom: 'Lova RANDRIAMBOLOLONA',
      scoreInitial: '24/30',
      resultat: 'Acquis',
      scoreFinal: '24/30',
      observation: 'Aucune observation particulière (N/A dans la trame initiale).',
    },
  ],
  remarqueEvaluation: '',

  // 6. Satisfaction
  echelleSatisfaction: 'Échelle utilisée : 1 = Très insatisfait ; 2 = Insatisfait ; 3 = Satisfait ; 4 = Très satisfait.',
  tauxSatisfactionGlobal: 86,
  satisfactionRows: [
    {
      participantId: '990045',
      nom: 'Mika RASOLOFOJAONA',
      a: 3,
      b: 4,
      c: 4,
      d: 3,
      e: 3,
      f: 4,
      g: 4,
      moyenne: 3.57,
      pointsForts: 'Protection contre les chutes, montée sur corde',
      suggestions: 'Davantage de temps consacré à la pratique',
    },
    {
      participantId: '218017',
      nom: 'Todiarimanjaka RAKOTONJANAHARY',
      a: 3,
      b: 4,
      c: 4,
      d: 3,
      e: 3,
      f: 4,
      g: 4,
      moyenne: 3.57,
      pointsForts: 'Réduction des risques et gestes professionnels',
      suggestions: 'Mise à disposition de vidéos d’utilisation',
    },
    {
      participantId: 'AF00023',
      nom: 'Lova RANDRIAMBOLOLONA',
      a: 3,
      b: 3,
      c: 3,
      d: 3,
      e: 3,
      f: 3,
      g: 4,
      moyenne: 3.14,
      pointsForts: 'Clarté des explications et mise en confiance',
      suggestions: 'Entraînement régulier et préparation du matériel',
    },
  ],
  pointsFortsExprimes:
    'Protection contre les chutes, réduction des risques de blessures graves et simplification de certaines méthodes de travail en hauteur. Les participants ont également mentionné l’intérêt de la montée sur corde.',
  suggestionsRecueillies:
    'Davantage de temps consacré à la pratique ; mise à disposition de vidéos sur l’utilisation des nouveaux équipements, les techniques de cordage et les systèmes de descente ; entraînement régulier et attention portée aux capacités physiques et mentales ainsi qu’à la préparation du temps et du matériel.',

  // 7. Plan d'actions
  planActions: [
    {
      categorie: 'Compétences pratiques',
      situationConstatee: 'Demande d’exercices plus fréquents et de consolidation sur corde',
      actionsRecommandees:
        'Organiser des exercices réguliers de rappel sur la progression sur corde, les nœuds, les lignes de vie et l’utilisation des équipements. Prévoir davantage de temps de pratique lors des prochaines sessions.',
      pilotageActions: 'Responsable opérationnel / formateur\nÀ planifier selon les besoins',
    },
    {
      categorie: 'Comportements sécurité',
      situationConstatee: 'Nécessité de maintenir la rigueur dans le contrôle croisé',
      actionsRecommandees:
        'Rappeler l’application systématique des consignes avant, pendant et après les interventions ; maintenir le contrôle croisé en binôme. Effectuer un suivi ciblé des gestes de sécurité de base.',
      pilotageActions: 'Responsables hiérarchiques\nAvant et pendant les interventions',
    },
    {
      categorie: 'Équipements',
      situationConstatee: 'Vérification de l’état et de la conformité des EPI',
      actionsRecommandees:
        'Vérifier périodiquement l’état, la conformité et l’adéquation des équipements ; rappeler les limites d’utilisation, les critères de retrait et les règles d’inspection.',
      pilotageActions: 'Responsable des équipements / utilisateurs\nPériodiquement et avant usage',
    },
    {
      categorie: 'Supports pédagogiques',
      situationConstatee: 'Souhait d’illustrer les modules par des supports visuels ou vidéos',
      actionsRecommandees:
        'Étudier la mise à disposition de vidéos ou de supports visuels sur les équipements, les techniques de cordage et les systèmes de descente.',
      pilotageActions: 'Responsable formation\nÀ définir',
    },
    {
      categorie: 'Suivi post-formation',
      situationConstatee: 'Besoin d’évaluation et d’observations régulières sur site',
      actionsRecommandees:
        'Réaliser des observations sur le terrain afin de vérifier l’application des acquis, identifier les écarts et définir si nécessaire des actions correctives ou un recyclage.',
      pilotageActions: 'Responsable hiérarchique / HSE\nÀ planifier',
    },
  ],
  pointVigilanceIndividuel: '',

  // 8. Conclusion
  conclusionGenerale:
    'La formation « Travail en hauteur », organisée les 15 et 16 octobre 2026 au Campus – Ambodrona, a permis aux trois participants de suivre un parcours associant apports théoriques et exercices pratiques. Les résultats de l’évaluation indiquent que les trois participants ont atteint le seuil de réussite fixé à 22,5/30, avec une moyenne finale de 27/30.\n\nL’enquête de satisfaction fait ressortir un taux global de 86 %. Les retours soulignent l’intérêt des contenus abordés et identifient notamment le besoin de consacrer davantage de temps aux exercices pratiques et de compléter les supports par des vidéos d’utilisation des équipements.\n\nLa consolidation des acquis dépendra de leur mise en application régulière sur le terrain, du contrôle des équipements et du suivi des pratiques par l’encadrement. La mise en œuvre des recommandations formulées dans ce rapport contribuera à renforcer la prévention des chutes et la culture de sécurité lors des travaux en hauteur.',

  // 9. Photos illustratives
  photosIntro: 'Séquences théoriques et exercices pratiques réalisés pendant la formation.',
  photos: [
    {
      id: 'photo-1',
      url: '/evidence/photo1.jpg',
      titre: 'Session théorique en salle',
    },
    {
      id: 'photo-2',
      url: '/evidence/photo2.jpg',
      titre: 'Vérification croisée et port des EPI',
    },
    {
      id: 'photo-3',
      url: '/evidence/photo3.jpg',
      titre: 'Progression et sécurisation en hauteur',
    },
    {
      id: 'photo-4',
      url: '/evidence/photo4.jpg',
      titre: 'Exercice pratique de progression sur structure',
    },
    {
      id: 'photo-5',
      url: '/evidence/photo5.jpg',
      titre: 'Maintien au poste et positionnement',
    },
  ],
};
