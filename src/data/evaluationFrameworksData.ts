import { EvaluationFramework } from '../types/evaluation';

export const defaultEvaluationFrameworks: Record<string, EvaluationFramework> = {
  "Travail en hauteur et protection contre les chutes": {
    "trainingTitle": "Travail en hauteur et protection contre les chutes",
    "maxScore": 30,
    "passingScore": 22.5,
    "durationMinutes": 45,
    "instructions": "Répondez aux questions ci-dessous. Chaque question rapporte le nombre de points indiqué. La note de passage est fixée à 22,5 / 30 (75 %).",
    "questions": [
      {
        "id": "th-1",
        "number": 1,
        "questionText": "Quelle est la définition réglementaire d'un travail en hauteur selon les normes de sécurité YAS ?",
        "points": 5,
        "type": "open",
        "expectedAnswer": "Tout travail effectué à partir d'un plan de travail surélevé ou présentant un risque de chute de hauteur susceptible de provoquer des blessures."
      },
      {
        "id": "th-2",
        "number": 2,
        "questionText": "Quel est le facteur de chute maximal théorique pouvant être généré lors d'une intervention avec double longe ?",
        "points": 5,
        "type": "qcm",
        "options": ["Facteur 0", "Facteur 1", "Facteur 2"],
        "expectedAnswer": "Facteur 2"
      },
      {
        "id": "th-3",
        "number": 3,
        "questionText": "Citez les trois vérifications indispensables à effectuer avant d'utiliser un harnais de sécurité.",
        "points": 5,
        "type": "open",
        "expectedAnswer": "Inspection visuelle des sangles (absence de coupure ou brûlure), état des coutures de sécurité, contrôle des boucles métalliques et du témoin de chute."
      },
      {
        "id": "th-4",
        "number": 4,
        "questionText": "Quel nœud d'arrêt réalise-t-on pour confectionner une boucle sécurisée sur une corde dynamique ou semi-statique ?",
        "points": 5,
        "type": "qcm",
        "options": ["Nœud de chaise", "Nœud de huit double", "Nœud plat"],
        "expectedAnswer": "Nœud de huit double"
      },
      {
        "id": "th-5",
        "number": 5,
        "questionText": "Expliquez brièvement l'effet pendulaire et comment l'éviter lors d'un déplacement sur ligne de vie.",
        "points": 5,
        "type": "open",
        "expectedAnswer": "L'effet pendulaire se produit lorsque le point d'ancrage n'est pas à la verticale de l'opérateur. En cas de chute, la balançoire peut provoquer un choc violent contre une structure. On l'évite en se positionnant le plus possible à l'aplomb de l'ancrage."
      },
      {
        "id": "th-6",
        "number": 6,
        "questionText": "Quelle est la norme européenne régissant les lignes de vie temporaires ?",
        "points": 5,
        "type": "qcm",
        "options": ["EN 353-2", "EN 795:2012", "EN 361"],
        "expectedAnswer": "EN 795:2012"
      }
    ]
  },
  "Évacuation incendie": {
    "trainingTitle": "Évacuation incendie",
    "maxScore": 40,
    "passingScore": 30,
    "durationMinutes": 30,
    "instructions": "Évaluation théorique des acquis sur les procédures d'évacuation et de sécurité incendie. Une seule réponse par question, sauf mention contraire.",
    "questions": [
      {
        "id": "ev-1",
        "number": 1,
        "questionText": "Quelle est la nuance précise entre une « Urgence » et une « Évacuation d'urgence » ?",
        "points": 1,
        "type": "qcm",
        "options": [
          "L'urgence est le déplacement, l'évacuation est l'événement",
          "L'urgence est la situation imprévue, l'évacuation est la réponse organisée de déplacement",
          "Il n'y a aucune différence technique",
          "L'urgence concerne les biens, l'évacuation uniquement les personnes"
        ],
        "expectedAnswer": "L'urgence est la situation imprévue, l'évacuation est la réponse organisée de déplacement"
      },
      {
        "id": "ev-2",
        "number": 2,
        "questionText": "Qu'est-ce qui définit spécifiquement l'évacuation INCENDIE ?",
        "points": 1,
        "type": "qcm",
        "options": [
          "Le déplacement vers le parking",
          "La réponse exclusive à une alerte sonore",
          "La sortie individuelle sans attendre les consignes",
          "Le déplacement organisé suite à un départ de feu ou une alerte"
        ],
        "expectedAnswer": "Le déplacement organisé suite à un départ de feu ou une alerte"
      },
      {
        "id": "ev-3",
        "number": 3,
        "questionText": "En cas d'incendie, comment les occupants sont-ils alertés ?",
        "points": 1,
        "type": "qcm",
        "options": [
          "Par SMS du COMINTERNE uniquement",
          "Par les cris des collègues",
          "Uniquement par les haut-parleurs",
          "Par le signal d'alarme"
        ],
        "expectedAnswer": "Par le signal d'alarme"
      },
      {
        "id": "ev-4",
        "number": 4,
        "questionText": "Quel élément doit impérativement jalonner les itinéraires d'évacuation ?",
        "points": 1,
        "type": "qcm",
        "options": [
          "Des capteurs de mouvement",
          "Un éclairage de sécurité et un fléchage visible",
          "Des caméras de surveillance",
          "Des extincteurs tous les 10 mètres"
        ],
        "expectedAnswer": "Un éclairage de sécurité et un fléchage visible"
      },
      {
        "id": "ev-5",
        "number": 5,
        "questionText": "Quelle est la définition exacte d'un « dégagement » ?",
        "points": 1,
        "type": "qcm",
        "options": [
          "C'est un espace de mise à l'abri provisoire pour les personnes handicapées",
          "C'est l'itinéraire obligatoire pour sortir d'un bâtiment en toute sécurité",
          "C'est uniquement la sortie de secours",
          "C'est la zone de rassemblement"
        ],
        "expectedAnswer": "C'est l'itinéraire obligatoire pour sortir d'un bâtiment en toute sécurité"
      },
      {
        "id": "ev-6",
        "number": 6,
        "questionText": "Parmi ces éléments, lequel n'est PAS considéré comme un dégagement ?",
        "points": 1,
        "type": "qcm",
        "options": ["Un ascenseur", "Une porte", "Un couloir", "Un escalier", "Une circulation horizontale"],
        "expectedAnswer": "Un ascenseur"
      },
      {
        "id": "ev-7",
        "number": 7,
        "questionText": "Quels sont les quatre types de dégagements mentionnés ?",
        "points": 1,
        "type": "qcm",
        "options": [
          "Primaires, secondaires, tertiaires, finaux",
          "Internes, externes, verticaux, horizontaux",
          "Entrée, Sortie, Fenêtre, Toit",
          "Normaux, accessoires, de secours, supplémentaires"
        ],
        "expectedAnswer": "Internes, externes, verticaux, horizontaux"
      },
      {
        "id": "ev-8",
        "number": 8,
        "questionText": "Sur quoi repose le calcul de la largeur minimale d'un dégagement ?",
        "points": 1,
        "type": "qcm",
        "options": [
          "Sur le nombre total de personnes devant l'emprunter",
          "Sur la taille du plus grand employé",
          "Sur la distance jusqu'au point de rassemblement",
          "Uniquement sur la hauteur sous plafond"
        ],
        "expectedAnswer": "Sur le nombre total de personnes devant l'emprunter"
      },
      {
        "id": "ev-9",
        "number": 9,
        "questionText": "Quelle est la largeur standard d'une Unité de Passage (UP) classique ?",
        "points": 1,
        "type": "qcm",
        "options": ["90 cm", "120 cm", "60 cm", "140 cm"],
        "expectedAnswer": "60 cm"
      },
      {
        "id": "ev-10",
        "number": 10,
        "questionText": "Dans un contexte incluant des personnes en situation de handicap, quelle est la valeur de 1 UP ?",
        "points": 1,
        "type": "qcm",
        "options": ["60 cm", "75 cm", "90 cm", "100 cm"],
        "expectedAnswer": "90 cm"
      },
      {
        "id": "ev-11",
        "number": 11,
        "questionText": "Pour un effectif de 51 à 100 personnes, quelle est la prescription de dégagement ? (Cochez 2 réponses)",
        "points": 2,
        "type": "qcm",
        "options": [
          "1 dégagement de 1 UP",
          "1 dégagement de 2 UP",
          "2 dégagements de 1 UP",
          "1 dégagement de 3 UP"
        ],
        "expectedAnswer": "2 dégagements de 1 UP"
      },
      {
        "id": "ev-12",
        "number": 12,
        "questionText": "Quel est l'objectif premier du point de rassemblement ?",
        "points": 1,
        "type": "qcm",
        "options": [
          "Organiser une réunion d'urgence",
          "Attendre que le feu s'éteigne tout seul",
          "Ne pas gêner les secours et comptabiliser le personnel",
          "Permettre aux employés de rentrer chez eux directement"
        ],
        "expectedAnswer": "Ne pas gêner les secours et comptabiliser le personnel"
      },
      {
        "id": "ev-13",
        "number": 13,
        "questionText": "Sur le plan d'évacuation fourni en exemple, que signifie le logo « RIA » ?",
        "points": 1,
        "type": "qcm",
        "options": [
          "Robinet d'Incendie Armé",
          "Risque Incendie Accidentel",
          "Réserve d'Intervention Alerte",
          "Zone de Repli Immédiat"
        ],
        "expectedAnswer": "Robinet d'Incendie Armé"
      },
      {
        "id": "ev-14",
        "number": 14,
        "questionText": "Où doit être situé idéalement le point de rassemblement ?",
        "points": 1,
        "type": "qcm",
        "options": [
          "Sur le toit",
          "À l'extérieur du bâtiment",
          "Dans la cave sécurisée",
          "Devant les bouches d'incendie des pompiers"
        ],
        "expectedAnswer": "À l'extérieur du bâtiment"
      },
      {
        "id": "ev-15",
        "number": 15,
        "questionText": "Quelle est la première action à faire à l'audition du signal sonore ?",
        "points": 1,
        "type": "qcm",
        "options": [
          "Finir son email",
          "Ouvrir toutes les fenêtres pour ventiler",
          "Arrêter son travail",
          "Appeler l'équipe HSE",
          "Courir vers la sortie la plus proche"
        ],
        "expectedAnswer": "Arrêter son travail"
      },
      {
        "id": "ev-16",
        "number": 16,
        "questionText": "Pourquoi est-il interdit de courir pendant l'évacuation ?",
        "points": 1,
        "type": "qcm",
        "options": [
          "Pour éviter les chutes et les mouvements de panique",
          "Pour ne pas transpirer",
          "Pour économiser son oxygène",
          "Pour laisser passer les cadres et votre N+1"
        ],
        "expectedAnswer": "Pour éviter les chutes et les mouvements de panique"
      },
      {
        "id": "ev-17",
        "number": 17,
        "questionText": "« Je ne crie pas ». Quel est l'objectif principal de ce calme ?",
        "points": 1,
        "type": "qcm",
        "options": [
          "Ne pas réveiller ceux qui dorment",
          "Éviter d'irriter les cordes vocales à cause de la fumée",
          "Respecter le silence de rigueur dans l'entreprise",
          "Permettre d'entendre les instructions vocales des guides-file ou des secours"
        ],
        "expectedAnswer": "Permettre d'entendre les instructions vocales des guides-file ou des secours"
      },
      {
        "id": "ev-18",
        "number": 18,
        "questionText": "Dans quel ordre logique ces actions doivent-elles idéalement être effectuées ?",
        "points": 2,
        "type": "qcm",
        "options": [
          "Fermer les fenêtres → Arrêter le travail → Courir vers la sortie.",
          "Arrêter le travail → Garder son calme → Évacuer sans ascenseur → Point de rassemblement.",
          "Rejoindre le point de rassemblement → Revenir chercher ses affaires → Fermer la porte.",
          "Crier pour alerter → Prendre l'ascenseur → S'arrêter de travailler."
        ],
        "expectedAnswer": "Arrêter le travail → Garder son calme → Évacuer sans ascenseur → Point de rassemblement."
      },
      {
        "id": "ev-19",
        "number": 19,
        "questionText": "Quelle instruction est cruciale concernant les portes et fenêtres en partant ?",
        "points": 1,
        "type": "qcm",
        "options": [
          "Les laisser grandes ouvertes",
          "Les verrouiller à clé",
          "Les casser pour aérer",
          "Les fermer sans les verrouiller"
        ],
        "expectedAnswer": "Les fermer sans les verrouiller"
      },
      {
        "id": "ev-20",
        "number": 20,
        "questionText": "Pourquoi l'utilisation des ascenseurs est-elle strictement proscrite ?",
        "points": 1,
        "type": "qcm",
        "options": [
          "Ils sont trop lents.",
          "Ils sont réservés aux chefs et aux directeurs.",
          "Risque de blocage par coupure d'énergie ou enfumage.",
          "Ils ne vont pas jusqu'au parking et au point de rassemblement."
        ],
        "expectedAnswer": "Risque de blocage par coupure d'énergie ou enfumage."
      },
      {
        "id": "ev-21",
        "number": 21,
        "questionText": "Une fois sorti, avez-vous le droit de revenir en arrière pour chercher un objet oublié ?",
        "points": 1,
        "type": "qcm",
        "options": [
          "Oui, si c'est rapide",
          "Oui, si l'incendie semble loin",
          "Non, jamais",
          "Uniquement avec l'accord d'un collègue"
        ],
        "expectedAnswer": "Non, jamais"
      },
      {
        "id": "ev-22",
        "number": 22,
        "questionText": "Pourquoi faut-il se baisser en présence de fumée ?",
        "points": 1,
        "type": "qcm",
        "options": [
          "Pour se cacher du feu",
          "L'air respirable et frais se trouve près du sol",
          "C'est plus confortable",
          "Pour ramasser ses affaires"
        ],
        "expectedAnswer": "L'air respirable et frais se trouve près du sol"
      },
      {
        "id": "ev-23",
        "number": 23,
        "questionText": "Quelle est la méthode de déplacement recommandée dans une zone enfumée ?",
        "points": 1,
        "type": "qcm",
        "options": [
          "Courir en apnée.",
          "Marcher normalement en fermant les yeux",
          "Avancer à quatre pattes ou en rampant",
          "Marcher à reculons"
        ],
        "expectedAnswer": "Avancer à quatre pattes ou en rampant"
      },
      {
        "id": "ev-24",
        "number": 24,
        "questionText": "Que faut-il utiliser pour couvrir son nez et sa bouche ?",
        "points": 2,
        "type": "qcm",
        "options": [
          "Sa main nue",
          "Un masque de sommeil",
          "Rien, il faut respirer normalement",
          "Un tissu (mouchoir, vêtement)"
        ],
        "expectedAnswer": "Un tissu (mouchoir, vêtement)"
      },
      {
        "id": "ev-25",
        "number": 25,
        "questionText": "Si vous êtes piégé et ne pouvez pas évacuer, que devez-vous faire en premier ?",
        "points": 1,
        "type": "qcm",
        "options": [
          "Sauter par la fenêtre immédiatement",
          "Se confiner dans une pièce et fermer la porte",
          "Se cacher sous un bureau",
          "Crier sans s'arrêter"
        ],
        "expectedAnswer": "Se confiner dans une pièce et fermer la porte"
      },
      {
        "id": "ev-26",
        "number": 26,
        "questionText": "Quel geste technique permet de limiter l'entrée de fumée sous une porte de confinement ?",
        "points": 2,
        "type": "qcm",
        "options": [
          "Mettre du scotch",
          "Souffler vers la porte",
          "Laisser un espace pour l'air",
          "Placer un linge mouillé sous la porte"
        ],
        "expectedAnswer": "Placer un linge mouillé sous la porte"
      },
      {
        "id": "ev-27",
        "number": 27,
        "questionText": "Quel est le numéro vert de sécurité mentionné pour les urgences ?",
        "points": 1,
        "type": "qcm",
        "options": ["034 00 346 66", "034 30 818 30", "911", "118"],
        "expectedAnswer": "034 00 346 66"
      },
      {
        "id": "ev-28",
        "number": 28,
        "questionText": "Quelle est la mission principale du Guide-File ?",
        "points": 1,
        "type": "qcm",
        "options": [
          "Appeler les pompiers",
          "Vérifier les toilettes",
          "Éteindre le feu",
          "Guider le groupe vers le point de rassemblement en connaissant les issues"
        ],
        "expectedAnswer": "Guider le groupe vers le point de rassemblement en connaissant les issues"
      },
      {
        "id": "ev-29",
        "number": 29,
        "questionText": "Que doit faire le Serre-File concernant les locaux ?",
        "points": 1,
        "type": "qcm",
        "options": [
          "S'assurer qu'aucune personne ne reste (bureaux, toilettes, zones isolées).",
          "Les ranger avant de partir.",
          "Éteindre toutes les lumières.",
          "Ouvrir toutes les portes."
        ],
        "expectedAnswer": "S'assurer qu'aucune personne ne reste (bureaux, toilettes, zones isolées)."
      },
      {
        "id": "ev-30",
        "number": 30,
        "questionText": "Pourquoi le Serre-File doit-il fermer les portes derrière lui ?",
        "points": 1,
        "type": "qcm",
        "options": [
          "Pour empêcher les voleurs d'entrer",
          "Par habitude ménagère",
          "Pour piéger le feu",
          "Pour confiner le feu et les fumées"
        ],
        "expectedAnswer": "Pour confiner le feu et les fumées"
      },
      {
        "id": "ev-31",
        "number": 31,
        "questionText": "Que doit faire le Serre-File après avoir vérifié une pièce vide ?",
        "points": 1,
        "type": "qcm",
        "options": [
          "Marquer la porte d'une croix à la craie",
          "Laisser un post-it",
          "Verrouiller la porte à double tour",
          "Crier « C'est vide ! »"
        ],
        "expectedAnswer": "Marquer la porte d'une croix à la craie"
      },
      {
        "id": "ev-32",
        "number": 32,
        "questionText": "Un Guide-File doit adapter son rythme. Pourquoi ?",
        "points": 1,
        "type": "qcm",
        "options": [
          "Pour que tout le monde puisse suivre sans courir",
          "Pour arriver le premier",
          "Pour tester l'endurance des collègues",
          "Pour attendre que la fumée se dissipe"
        ],
        "expectedAnswer": "Pour que tout le monde puisse suivre sans courir"
      },
      {
        "id": "ev-33",
        "number": 33,
        "questionText": "Quelle est la toute première mission du Responsable d'Évacuation dès l'alarme ?",
        "points": 1,
        "type": "qcm",
        "options": [
          "Évacuer tout le monde immédiatement sans réfléchir",
          "Effectuer une levée de doute (confirmer ou infirmer l'incendie)",
          "Appeler sa hiérarchie, l'équipe HSE",
          "Sortir du bâtiment en premier"
        ],
        "expectedAnswer": "Effectuer une levée de doute (confirmer ou infirmer l'incendie)"
      },
      {
        "id": "ev-34",
        "number": 34,
        "questionText": "Quelle action déclenche l'alarme générale ?",
        "points": 1,
        "type": "qcm",
        "options": [
          "Crier très fort",
          "Appuyer sur le Déclencheur Manuel",
          "Appuyer sur le DAI (Détecteur Automatique d'Incendie)",
          "Taper sur les murs"
        ],
        "expectedAnswer": "Appuyer sur le Déclencheur Manuel"
      },
      {
        "id": "ev-35",
        "number": 35,
        "questionText": "Qu'est-ce que l'« appel nominal » effectué au point de rassemblement ?",
        "points": 1,
        "type": "qcm",
        "options": [
          "Demander à chacun son nom pour faire connaissance",
          "Compter les personnes et identifier les absents",
          "Faire un discours de remerciement",
          "Appeler les pompiers pour leur donner les noms"
        ],
        "expectedAnswer": "Compter les personnes et identifier les absents"
      },
      {
        "id": "ev-36",
        "number": 36,
        "questionText": "Quel est l'objectif final du marquage des locaux ?",
        "points": 1,
        "type": "qcm",
        "options": [
          "Éviter les vérifications en double et gagner du temps pour les secours",
          "Indiquer qu'il y a une personne bloquée à l'intérieur",
          "Faire peur aux occupants",
          "Marquer la fin de la mission du guide-file"
        ],
        "expectedAnswer": "Éviter les vérifications en double et gagner du temps pour les secours"
      }
    ]
  },
  "Équipier de première intervention": {
    "trainingTitle": "Équipier de première intervention",
    "maxScore": 40,
    "passingScore": 30,
    "durationMinutes": 30,
    "instructions": "Test des connaissances théoriques et pratiques de l'équipier de première intervention (EPI). Une seule réponse par question.",
    "questions": [
      {
        "id": "epi-1",
        "number": 1,
        "questionText": "Citez les classes de feu selon la norme européenne EN 2.",
        "points": 10,
        "type": "open",
        "expectedAnswer": "Classe A (solides), Classe B (liquides), Classe C (gaz), Classe D (métaux), Classe F (huiles et graisses de cuisson)."
      },
      {
        "id": "epi-2",
        "number": 2,
        "questionText": "Quel agent extincteur est strictement interdit sur un feu d'origine électrique sous tension ?",
        "points": 10,
        "type": "qcm",
        "options": ["Dioxyde de carbone (CO2)", "Eau pulvérisée avec additif", "Poudre polyvalente"],
        "expectedAnswer": "Eau pulvérisée avec additif"
      },
      {
        "id": "epi-3",
        "number": 3,
        "questionText": "Quelle est la portée utile approximative d'un extincteur à eau pulvérisée de 6 litres ?",
        "points": 10,
        "type": "qcm",
        "options": ["1 à 2 mètres", "3 à 5 mètres", "8 à 10 mètres"],
        "expectedAnswer": "3 à 5 mètres"
      },
      {
        "id": "epi-4",
        "number": 4,
        "questionText": "Décrivez la méthode d'attaque d'un feu naissant à l'aide d'un extincteur portatif.",
        "points": 10,
        "type": "open",
        "expectedAnswer": "Dégoupiller, tester le jet, se positionner dos au vent, attaquer la base des flammes par des mouvements de balayage."
      }
    ]
  },
  "Évaluation des risques": {
    "trainingTitle": "Évaluation des risques",
    "maxScore": 30,
    "passingScore": 22.5,
    "durationMinutes": 30,
    "instructions": "Questions sur la maîtrise de l'évaluation des risques professionnels et la hiérarchie des mesures.",
    "questions": [
      {
        "id": "er-1",
        "number": 1,
        "questionText": "Définissez la différence fondamentale entre un danger et un risque.",
        "points": 10,
        "type": "open",
        "expectedAnswer": "Le danger est une propriété intrinsèque capable de causer un dommage. Le risque est la probabilité que ce dommage survienne effectivement."
      },
      {
        "id": "er-2",
        "number": 2,
        "questionText": "Quelle est la première étape de la hiérarchie des mesures de prévention ?",
        "points": 10,
        "type": "qcm",
        "options": ["Le port des EPI", "La suppression du danger / substitution", "L'affichage des consignes"],
        "expectedAnswer": "La suppression du danger / substitution"
      },
      {
        "id": "er-3",
        "number": 3,
        "questionText": "Sur quels critères quantitatifs repose généralement une matrice d'évaluation qualitative des risques ?",
        "points": 10,
        "type": "open",
        "expectedAnswer": "La gravité du dommage potentiel et la probabilité (ou fréquence) d'occurrence."
      }
    ]
  },
  "Inspection et gestion des équipements d'escalade": {
    "trainingTitle": "Inspection et gestion des équipements d'escalade",
    "maxScore": 26,
    "passingScore": 20,
    "durationMinutes": 30,
    "instructions": "Évaluation des compétences d'inspection et de contrôle des EPI antichute et d'accès sur cordes.",
    "questions": [
      {
        "id": "eq-1",
        "number": 1,
        "questionText": "Quels sont les trois types d'inspection obligatoires pour les équipements de protection antichute ?",
        "points": 8,
        "type": "open",
        "expectedAnswer": "1. Inspection avant chaque utilisation ; 2. Inspection périodique annuelle ; 3. Inspection exceptionnelle après un événement particulier."
      },
      {
        "id": "eq-2",
        "number": 2,
        "questionText": "Citez trois critères de rejet immédiat d'une sangle ou d'un harnais textile.",
        "points": 9,
        "type": "open",
        "expectedAnswer": "Coupures sur les fibres, traces de brûlure ou fusion, attaque chimique."
      },
      {
        "id": "eq-3",
        "number": 3,
        "questionText": "Quelle est la durée de vie maximale recommandée généralement pour les composants textiles stockés ?",
        "points": 9,
        "type": "qcm",
        "options": ["2 ans", "5 ans", "10 ans (plus 2 ans de stockage max)"],
        "expectedAnswer": "10 ans (plus 2 ans de stockage max)"
      }
    ]
  },
  "Opération et levage avec cordage": {
    "trainingTitle": "Opération et levage avec cordage",
    "maxScore": 40,
    "passingScore": 30,
    "durationMinutes": 45,
    "instructions": "Évaluation théorique des techniques de levage de charges légères (< 250 kg) avec cordage.",
    "questions": [
      {
        "id": "lev-1",
        "number": 1,
        "questionText": "Quelle est la limite de charge généralement admise pour les opérations de levage manuel avec cordage enseignées ?",
        "points": 10,
        "type": "qcm",
        "options": ["Moins de 50 kg", "Moins de 250 kg", "Jusqu'à 1 tonne"],
        "expectedAnswer": "Moins de 250 kg"
      },
      {
        "id": "lev-2",
        "number": 2,
        "questionText": "Expliquez l'avantage mécanique d'un système de démultiplication 3:1.",
        "points": 15,
        "type": "open",
        "expectedAnswer": "Pour soulever une charge de 30 kg, l'opérateur exerce un effort d'environ 10 kg, la corde parcourant trois fois la distance de levage."
      },
      {
        "id": "lev-3",
        "number": 3,
        "questionText": "Quel nœud d'amarrage est recommandé pour fixer solidement l'extrémité d'une corde sur un point d'ancrage ?",
        "points": 15,
        "type": "qcm",
        "options": ["Nœud de neuf ou nœud de huit double", "Nœud de cabestan simple sans clé", "Nœud plat"],
        "expectedAnswer": "Nœud de neuf ou nœud de huit double"
      }
    ]
  },
  "Opération et sauvetage en hauteur": {
    "trainingTitle": "Opération et sauvetage en hauteur",
    "maxScore": 30,
    "passingScore": 22.5,
    "durationMinutes": 45,
    "instructions": "Évaluation des procédures d'intervention d'urgence et de sauvetage en hauteur (délai maximal de 20 minutes).",
    "questions": [
      {
        "id": "sauv-1",
        "number": 1,
        "questionText": "Quel est le délai maximal critique à ne pas dépasser pour secourir un intervenant suspendu dans son harnais ?",
        "points": 10,
        "type": "qcm",
        "options": ["5 minutes", "20 minutes maximum", "1 heure"],
        "expectedAnswer": "20 minutes maximum"
      },
      {
        "id": "sauv-2",
        "number": 2,
        "questionText": "Qu'est-ce que le traumatisme de suspension (syndrome du harnais) ?",
        "points": 10,
        "type": "open",
        "expectedAnswer": "L'inmobilité en suspension orthostatique comprime les vaisseaux sanguins, provoquant une stagnation veineuse et un risque d'évanouissement."
      },
      {
        "id": "sauv-3",
        "number": 3,
        "questionText": "Quelle est la règle d'or absolue du sauveteur en hauteur avant d'engager toute manœuvre de secours ?",
        "points": 10,
        "type": "open",
        "expectedAnswer": "Assurer sa propre sécurité et celle de son équipier."
      }
    ]
  }
};
