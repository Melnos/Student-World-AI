export type LangCode = "en" | "fr" | "es" | "de" | "pt" | "ja";

export type VocabPair = {
  target: string;
  translation: string;
  phonetic?: string;
};

export type LessonDef = {
  id: string;
  unit: number;
  unitTitle: string;
  title: string;
  tip: string;
  xp: number;
  vocab: VocabPair[];
  dialogue: { speaker: string; line: string; translation: string }[];
  isDaily?: boolean;
  dailySlot?: number;
};

export type LangMeta = {
  code: LangCode;
  name: string;
  nativeName: string;
  flag: string;
  speechLang: string;
  tagline: string;
  lessons: LessonDef[];
};

const makeLesson = (
  code: LangCode,
  unit: number,
  unitTitle: string,
  idx: number,
  title: string,
  tip: string,
  xp: number,
  vocab: VocabPair[],
  dialogue: { speaker: string; line: string; translation: string }[],
): LessonDef => ({
  id: `${code}-u${unit}-l${idx}`,
  unit,
  unitTitle,
  title,
  tip,
  xp,
  vocab,
  dialogue,
});

export const CORE_LANGUAGES: LangMeta[] = [
  {
    code: "en",
    name: "Anglais",
    nativeName: "English",
    flag: "🇬🇧",
    speechLang: "en-US",
    tagline: "La langue incontournable pour les études et les carrières internationales.",
    lessons: [
      makeLesson("en", 1, "Unité 1 · Premiers contacts", 1, "Saluer et remercier", "En anglais, « Good morning » s’emploie le matin et « Hello » à tout moment.", 20,
        [
          { target: "Hello", translation: "Bonjour" },
          { target: "Good morning", translation: "Bonjour (le matin)" },
          { target: "Thank you", translation: "Merci" },
          { target: "Please", translation: "S’il vous plaît" },
          { target: "Goodbye", translation: "Au revoir" },
        ],
        [
          { speaker: "A", line: "Hello, good morning!", translation: "Bonjour, bon matin !" },
          { speaker: "B", line: "Thank you, have a nice day!", translation: "Merci, passe une bonne journée !" },
        ],
      ),
      makeLesson("en", 1, "Unité 1 · Premiers contacts", 2, "Se présenter", "L’ordre de base en anglais est toujours Sujet + Verbe + Complément.", 25,
        [
          { target: "My name is Alex", translation: "Je m’appelle Alex" },
          { target: "I am a student", translation: "Je suis étudiant" },
          { target: "Nice to meet you", translation: "Enchanté de vous rencontrer" },
          { target: "Where are you from", translation: "D’où venez-vous" },
          { target: "I speak French", translation: "Je parle français" },
        ],
        [
          { speaker: "A", line: "My name is Alex. I am a student.", translation: "Je m’appelle Alex. Je suis étudiant." },
          { speaker: "B", line: "Nice to meet you! Where are you from?", translation: "Enchanté ! D’où viens-tu ?" },
        ],
      ),
      makeLesson("en", 2, "Unité 2 · Vie étudiante", 1, "À l’université", "Les adjectifs se placent toujours avant le nom : « a big library ».", 25,
        [
          { target: "The library", translation: "La bibliothèque" },
          { target: "I have a class", translation: "J’ai un cours" },
          { target: "A difficult exam", translation: "Un examen difficile" },
          { target: "I need help", translation: "J’ai besoin d’aide" },
          { target: "See you tomorrow", translation: "À demain" },
        ],
        [
          { speaker: "A", line: "I need help for the exam.", translation: "J’ai besoin d’aide pour l’examen." },
          { speaker: "B", line: "Let’s meet at the library tomorrow.", translation: "Retrouvons-nous à la bibliothèque demain." },
        ],
      ),
      makeLesson("en", 2, "Unité 2 · Vie étudiante", 2, "Poser des questions", "Pour poser une question au présent, place « Do » ou « Does » au début.", 30,
        [
          { target: "Do you understand", translation: "Comprenez-vous" },
          { target: "How much does it cost", translation: "Combien ça coûte" },
          { target: "What time is it", translation: "Quelle heure est-il" },
          { target: "Can you repeat please", translation: "Pouvez-vous répéter s’il vous plaît" },
          { target: "Where is the station", translation: "Où est la gare" },
        ],
        [
          { speaker: "A", line: "What time is it?", translation: "Quelle heure est-il ?" },
          { speaker: "B", line: "Can you repeat please?", translation: "Pouvez-vous répéter s’il vous plaît ?" },
        ],
      ),
      makeLesson("en", 3, "Unité 3 · Entretien & Pro", 1, "Parler de son projet", "Utilise « I want to » pour exprimer un objectif clair et motivant.", 30,
        [
          { target: "I want to learn", translation: "Je veux apprendre" },
          { target: "This is my project", translation: "Voici mon projet" },
          { target: "I work in a team", translation: "Je travaille en équipe" },
          { target: "I have experience", translation: "J’ai de l’expérience" },
          { target: "Thank you for your time", translation: "Merci pour votre temps" },
        ],
        [
          { speaker: "A", line: "This is my project. I work in a team.", translation: "Voici mon projet. Je travaille en équipe." },
          { speaker: "B", line: "Thank you for your time!", translation: "Merci pour votre temps !" },
        ],
      ),
      makeLesson("en", 3, "Unité 3 · Entretien & Pro", 2, "Objectifs & bourses", "En entretien, reste concis : une idée par phrase.", 35,
        [
          { target: "A scholarship", translation: "Une bourse d’études" },
          { target: "My internship", translation: "Mon stage" },
          { target: "The deadline is Friday", translation: "La date limite est vendredi" },
          { target: "I am ready", translation: "Je suis prêt" },
          { target: "Good luck", translation: "Bonne chance" },
        ],
        [
          { speaker: "A", line: "The deadline is Friday for the scholarship.", translation: "La date limite est vendredi pour la bourse." },
          { speaker: "B", line: "I am ready. Good luck!", translation: "Je suis prêt. Bonne chance !" },
        ],
      ),
    ],
  },
  {
    code: "fr",
    name: "Français",
    nativeName: "Français",
    flag: "🇫🇷",
    speechLang: "fr-FR",
    tagline: "Maîtrise le français académique, professionnel et du quotidien.",
    lessons: [
      makeLesson("fr", 1, "Unité 1 · Bases essentielles", 1, "Salutations polies", "En français, on utilise « vous » pour la politesse et « tu » entre proches.", 20,
        [
          { target: "Bonjour", translation: "Hello" },
          { target: "Merci beaucoup", translation: "Thank you very much" },
          { target: "S’il vous plaît", translation: "Please" },
          { target: "Excusez-moi", translation: "Excuse me" },
          { target: "À bientôt", translation: "See you soon" },
        ],
        [
          { speaker: "A", line: "Bonjour, excusez-moi.", translation: "Hello, excuse me." },
          { speaker: "B", line: "Merci beaucoup, à bientôt !", translation: "Thank you very much, see you soon!" },
        ],
      ),
      makeLesson("fr", 1, "Unité 1 · Bases essentielles", 2, "Se présenter", "Chaque nom a un genre en français : masculin (un/le) ou féminin (une/la).", 25,
        [
          { target: "Je suis étudiant", translation: "I am a student" },
          { target: "J’étudie l’informatique", translation: "I study computer science" },
          { target: "J’habite ici", translation: "I live here" },
          { target: "Je comprends un peu", translation: "I understand a little" },
          { target: "Enchanté", translation: "Nice to meet you" },
        ],
        [
          { speaker: "A", line: "Je suis étudiant, j’étudie l’informatique.", translation: "I am a student, I study computer science." },
          { speaker: "B", line: "Enchanté !", translation: "Nice to meet you!" },
        ],
      ),
      makeLesson("fr", 2, "Unité 2 · Vie académique", 1, "Rédiger et échanger", "Les expressions de liaison structurent clairement tes idées.", 30,
        [
          { target: "La bibliothèque", translation: "The library" },
          { target: "Un dossier complet", translation: "A complete application" },
          { target: "Une lettre de motivation", translation: "A cover letter" },
          { target: "La date limite", translation: "The deadline" },
          { target: "Félicitations", translation: "Congratulations" },
        ],
        [
          { speaker: "A", line: "Je prépare une lettre de motivation.", translation: "I am preparing a cover letter." },
          { speaker: "B", line: "La date limite approche, bon courage !", translation: "The deadline is coming, good luck!" },
        ],
      ),
      makeLesson("fr", 2, "Unité 2 · Vie académique", 2, "En entretien", "Garde un ton clair, posé et précis lors d’une présentation orale.", 35,
        [
          { target: "Mon parcours", translation: "My background" },
          { target: "Travailler en équipe", translation: "To work in a team" },
          { target: "Mes objectifs", translation: "My goals" },
          { target: "Je suis motivé", translation: "I am motivated" },
          { target: "Merci pour l’échange", translation: "Thank you for the talk" },
        ],
        [
          { speaker: "A", line: "Je suis motivé pour travailler en équipe.", translation: "I am motivated to work in a team." },
          { speaker: "B", line: "Merci pour l’échange !", translation: "Thank you for the conversation!" },
        ],
      ),
    ],
  },
  {
    code: "es",
    name: "Espagnol",
    nativeName: "Español",
    flag: "🇪🇸",
    speechLang: "es-ES",
    tagline: "Plus de 500 millions de locuteurs dans le monde étudiant et pro.",
    lessons: [
      makeLesson("es", 1, "Unité 1 · Saludos", 1, "Premiers mots", "En espagnol, les questions s’ouvrent aussi avec ¿ et s’écrivent ¡ !.", 20,
        [
          { target: "Hola", translation: "Bonjour" },
          { target: "Buenos días", translation: "Bonjour (matin)" },
          { target: "Gracias", translation: "Merci" },
          { target: "Por favor", translation: "S’il vous plaît" },
          { target: "Hasta luego", translation: "À plus tard" },
        ],
        [
          { speaker: "A", line: "¡Hola! Buenos días.", translation: "Salut ! Bonjour." },
          { speaker: "B", line: "Gracias, hasta luego.", translation: "Merci, à plus tard." },
        ],
      ),
      makeLesson("es", 1, "Unité 1 · Saludos", 2, "Se présenter", "Le pronom sujet (yo, tú) est souvent omis car le verbe l’indique déjà.", 25,
        [
          { target: "Me llamo Sara", translation: "Je m’appelle Sara" },
          { target: "Soy estudiante", translation: "Je suis étudiant" },
          { target: "Mucho gusto", translation: "Enchanté" },
          { target: "Hablo un poco", translation: "Je parle un peu" },
          { target: "No entiendo", translation: "Je ne comprends pas" },
        ],
        [
          { speaker: "A", line: "Me llamo Sara, soy estudiante.", translation: "Je m’appelle Sara, je suis étudiante." },
          { speaker: "B", line: "¡Mucho gusto!", translation: "Enchanté !" },
        ],
      ),
      makeLesson("es", 2, "Unité 2 · En la universidad", 1, "Campus & cours", "« Biblioteca » et « examen » ressemblent beaucoup au français.", 25,
        [
          { target: "La biblioteca", translation: "La bibliothèque" },
          { target: "Necesito ayuda", translation: "J’ai besoin d’aide" },
          { target: "El examen", translation: "L’examen" },
          { target: "Quiero aprender", translation: "Je veux apprendre" },
          { target: "Nos vemos mañana", translation: "À demain" },
        ],
        [
          { speaker: "A", line: "Necesito ayuda para el examen.", translation: "J’ai besoin d’aide pour l’examen." },
          { speaker: "B", line: "Nos vemos mañana en la biblioteca.", translation: "À demain à la bibliothèque." },
        ],
      ),
      makeLesson("es", 2, "Unité 2 · En la universidad", 2, "Projets & opportunités", "Pour parler d’un futur proche, utilise « voy a + infinitif ».", 30,
        [
          { target: "Una beca", translation: "Une bourse" },
          { target: "Mi proyecto", translation: "Mon projet" },
          { target: "Muy bien", translation: "Très bien" },
          { target: "Buena suerte", translation: "Bonne chance" },
          { target: "Estoy listo", translation: "Je suis prêt" },
        ],
        [
          { speaker: "A", line: "Voy a presentar mi proyecto.", translation: "Je vais présenter mon projet." },
          { speaker: "B", line: "¡Muy bien! Buena suerte.", translation: "Très bien ! Bonne chance." },
        ],
      ),
    ],
  },
  {
    code: "de",
    name: "Allemand",
    nativeName: "Deutsch",
    flag: "🇩🇪",
    speechLang: "de-DE",
    tagline: "Clé pour les bourses européennes, l’ingénierie et la recherche.",
    lessons: [
      makeLesson("de", 1, "Unité 1 · Grundlagen", 1, "Salutations", "En allemand, tous les noms communs prennent une majuscule !", 20,
        [
          { target: "Guten Tag", translation: "Bonjour" },
          { target: "Hallo", translation: "Salut" },
          { target: "Danke schön", translation: "Merci beaucoup" },
          { target: "Bitte", translation: "S’il vous plaît / De rien" },
          { target: "Auf Wiedersehen", translation: "Au revoir" },
        ],
        [
          { speaker: "A", line: "Guten Tag! Wie geht es dir?", translation: "Bonjour ! Comment vas-tu ?" },
          { speaker: "B", line: "Danke schön, sehr gut!", translation: "Merci beaucoup, très bien !" },
        ],
      ),
      makeLesson("de", 1, "Unité 1 · Grundlagen", 2, "Se présenter", "Dans une phrase simple, le verbe conjugué occupe toujours la 2e position.", 25,
        [
          { target: "Ich heiße Marc", translation: "Je m’appelle Marc" },
          { target: "Ich bin Student", translation: "Je suis étudiant" },
          { target: "Ich lerne Deutsch", translation: "J’apprends l’allemand" },
          { target: "Freut mich", translation: "Enchanté" },
          { target: "Bis bald", translation: "À bientôt" },
        ],
        [
          { speaker: "A", line: "Ich bin Student und lerne Deutsch.", translation: "Je suis étudiant et j’apprends l’allemand." },
          { speaker: "B", line: "Freut mich! Bis bald.", translation: "Enchanté ! À bientôt." },
        ],
      ),
      makeLesson("de", 2, "Unité 2 · Studium", 1, "À l’université", "Les mots composés s’attachent en un seul mot : Sprach + Kurs = Sprachkurs.", 30,
        [
          { target: "Die Bibliothek", translation: "La bibliothèque" },
          { target: "Die Prüfung", translation: "L’examen" },
          { target: "Ich brauche Hilfe", translation: "J’ai besoin d’aide" },
          { target: "Das Stipendium", translation: "La bourse" },
          { target: "Viel Erfolg", translation: "Bonne réussite" },
        ],
        [
          { speaker: "A", line: "Ich brauche Hilfe für die Prüfung.", translation: "J’ai besoin d’aide pour l’examen." },
          { speaker: "B", line: "Viel Erfolg!", translation: "Bonne réussite !" },
        ],
      ),
    ],
  },
  {
    code: "pt",
    name: "Portugais",
    nativeName: "Português",
    flag: "🇵🇹",
    speechLang: "pt-BR",
    tagline: "Une langue stratégique en Europe, Afrique lusophone et Amérique latine.",
    lessons: [
      makeLesson("pt", 1, "Unité 1 · Primeiros passos", 1, "Salutations", "En portugais, « Obrigado » se dit par un homme et « Obrigada » par une femme.", 20,
        [
          { target: "Olá", translation: "Bonjour" },
          { target: "Bom dia", translation: "Bonjour (matin)" },
          { target: "Obrigado", translation: "Merci" },
          { target: "Por favor", translation: "S’il vous plaît" },
          { target: "Até logo", translation: "À bientôt" },
        ],
        [
          { speaker: "A", line: "Olá, bom dia!", translation: "Salut, bonjour !" },
          { speaker: "B", line: "Obrigado, até logo!", translation: "Merci, à bientôt !" },
        ],
      ),
      makeLesson("pt", 1, "Unité 1 · Primeiros passos", 2, "Se présenter", "Utilise « Eu sou » pour te présenter de manière naturelle.", 25,
        [
          { target: "Eu sou estudante", translation: "Je suis étudiant" },
          { target: "Prazer em conhecer", translation: "Enchanté" },
          { target: "Meu nome é Ana", translation: "Je m’appelle Ana" },
          { target: "Eu falo francês", translation: "Je parle français" },
          { target: "Boa sorte", translation: "Bonne chance" },
        ],
        [
          { speaker: "A", line: "Meu nome é Ana. Eu sou estudante.", translation: "Je m’appelle Ana. Je suis étudiante." },
          { speaker: "B", line: "Prazer em conhecer! Boa sorte.", translation: "Enchanté ! Bonne chance." },
        ],
      ),
      makeLesson("pt", 2, "Unité 2 · Estudos", 1, "Campus & carrière", "Le vocabulaire universitaire est très proche du français et de l’espagnol.", 30,
        [
          { target: "A biblioteca", translation: "La bibliothèque" },
          { target: "Uma bolsa", translation: "Une bourse" },
          { target: "Meu projeto", translation: "Mon projet" },
          { target: "Preciso de ajuda", translation: "J’ai besoin d’aide" },
          { target: "Muito bem", translation: "Très bien" },
        ],
        [
          { speaker: "A", line: "Preciso de ajuda no meu projeto.", translation: "J’ai besoin d’aide sur mon projet." },
          { speaker: "B", line: "Muito bem, vamos lá!", translation: "Très bien, allons-y !" },
        ],
      ),
    ],
  },
  {
    code: "ja",
    name: "Japonais",
    nativeName: "日本語",
    flag: "🇯🇵",
    speechLang: "ja-JP",
    tagline: "Très prisé dans la tech, le design, l’ingénierie et les bourses MEXT.",
    lessons: [
      makeLesson("ja", 1, "Unité 1 · あいさつ", 1, "Salutations polies", "En japonais, la prononciation s’affiche en romaji sous chaque mot pour démarrer vite.", 25,
        [
          { target: "こんにちは", translation: "Bonjour", phonetic: "Konnichiwa" },
          { target: "ありがとう", translation: "Merci", phonetic: "Arigatō" },
          { target: "すみません", translation: "Excusez-moi", phonetic: "Sumimasen" },
          { target: "おねがいします", translation: "S’il vous plaît", phonetic: "Onegaishimasu" },
          { target: "またね", translation: "À bientôt", phonetic: "Mata ne" },
        ],
        [
          { speaker: "A", line: "こんにちは！", translation: "Bonjour !" },
          { speaker: "B", line: "ありがとう、またね。", translation: "Merci, à bientôt." },
        ],
      ),
      makeLesson("ja", 1, "Unité 1 · あいさつ", 2, "Se présenter", "Le verbe se place toujours à la fin de la phrase : « Watashi wa gakusei desu ».", 30,
        [
          { target: "がくせい", translation: "Étudiant", phonetic: "Gakusei" },
          { target: "はじめまして", translation: "Enchanté", phonetic: "Hajimemashite" },
          { target: "わたし", translation: "Je / Moi", phonetic: "Watashi" },
          { target: "わかりました", translation: "J’ai compris", phonetic: "Wakarimashita" },
          { target: "がんばって", translation: "Bon courage", phonetic: "Ganbatte" },
        ],
        [
          { speaker: "A", line: "はじめまして、がくせいです。", translation: "Enchanté, je suis étudiant." },
          { speaker: "B", line: "がんばって！", translation: "Bon courage !" },
        ],
      ),
      makeLesson("ja", 2, "Unité 2 · がっこう", 1, "Études & campus", "Les particules (wa, no, wo) indiquent le rôle de chaque mot dans la phrase.", 35,
        [
          { target: "としょかん", translation: "Bibliothèque", phonetic: "Toshokan" },
          { target: "べんきょう", translation: "Étude", phonetic: "Benkyō" },
          { target: "せんせい", translation: "Professeur", phonetic: "Sensei" },
          { target: "にほんご", translation: "Langue japonaise", phonetic: "Nihongo" },
          { target: "しけん", translation: "Examen", phonetic: "Shiken" },
        ],
        [
          { speaker: "A", line: "としょかんで べんきょう します。", translation: "J’étudie à la bibliothèque." },
          { speaker: "B", line: "しけん、がんばって！", translation: "Bon courage pour l’examen !" },
        ],
      ),
    ],
  },
];

// Large multi-topic daily pool so each day serves 12 distinct, varied lessons that rotate cleanly
type DailyTheme = {
  theme: string;
  tip: string;
  vocab: Record<LangCode, VocabPair[]>;
};

const DAILY_THEMES: DailyTheme[] = [
  {
    theme: "Technologie & Code",
    tip: "Le vocabulaire technique est très utile pour les stages et projets d’équipe.",
    vocab: {
      en: [
        { target: "Write clean code", translation: "Écrire un code propre" },
        { target: "Fix a bug", translation: "Corriger un bogue" },
        { target: "Share the file", translation: "Partager le fichier" },
        { target: "Save your work", translation: "Enregistrer ton travail" },
        { target: "Check the update", translation: "Vérifier la mise à jour" },
        { target: "Test the app", translation: "Tester l’application" },
      ],
      fr: [
        { target: "Écrire un programme", translation: "Write a program" },
        { target: "Corriger une erreur", translation: "Fix an error" },
        { target: "Enregistrer le dossier", translation: "Save the folder" },
        { target: "Partager le lien", translation: "Share the link" },
        { target: "Mettre à jour", translation: "Update" },
        { target: "Vérifier la connexion", translation: "Check the connection" },
      ],
      es: [
        { target: "Escribir código", translation: "Écrire du code" },
        { target: "Guardar el archivo", translation: "Enregistrer le fichier" },
        { target: "Compartir el enlace", translation: "Partager le lien" },
        { target: "Probar la aplicación", translation: "Tester l’application" },
        { target: "Buscar una solución", translation: "Chercher une solution" },
        { target: "Trabajar en línea", translation: "Travailler en ligne" },
      ],
      de: [
        { target: "Daten speichern", translation: "Enregistrer des données" },
        { target: "Einen Fehler finden", translation: "Trouver une erreur" },
        { target: "Die Datei teilen", translation: "Partager le fichier" },
        { target: "Am Projekt arbeiten", translation: "Travailler sur le projet" },
        { target: "Das Programm starten", translation: "Lancer le programme" },
        { target: "Eine Lösung suchen", translation: "Chercher une solution" },
      ],
      pt: [
        { target: "Salvar o arquivo", translation: "Enregistrer le fichier" },
        { target: "Testar o sistema", translation: "Tester le système" },
        { target: "Compartilhar ideias", translation: "Partager des idées" },
        { target: "Resolver o problema", translation: "Résoudre le problème" },
        { target: "Criar um projeto", translation: "Créer un projet" },
        { target: "Enviar mensagem", translation: "Envoyer un message" },
      ],
      ja: [
        { target: "パソコン", translation: "Ordinateur", phonetic: "Pasokon" },
        { target: "プログラム", translation: "Programme", phonetic: "Puroguramu" },
        { target: "ほぞんする", translation: "Sauvegarder", phonetic: "Hozon suru" },
        { target: "しつもん", translation: "Question", phonetic: "Shitsumon" },
        { target: "かいけつ", translation: "Solution", phonetic: "Kaiketsu" },
        { target: "プロジェクト", translation: "Projet", phonetic: "Purojekuto" },
      ],
    },
  },
  {
    theme: "Sciences & Laboratoire",
    tip: "Apprends à décrire une expérience, un résultat et une mesure précise.",
    vocab: {
      en: [
        { target: "Measure the volume", translation: "Mesurer le volume" },
        { target: "Observe the reaction", translation: "Observer la réaction" },
        { target: "Analyze the data", translation: "Analyser les données" },
        { target: "Compare the results", translation: "Comparer les résultats" },
        { target: "Write a report", translation: "Rédiger un rapport" },
        { target: "Check the temperature", translation: "Vérifier la température" },
      ],
      fr: [
        { target: "Mesurer la masse", translation: "Measure the mass" },
        { target: "Observer le résultat", translation: "Observe the result" },
        { target: "Analyser les chiffres", translation: "Analyze the figures" },
        { target: "Rédiger un compte rendu", translation: "Write a lab report" },
        { target: "Comparer deux courbes", translation: "Compare two curves" },
        { target: "Vérifier l’hypothèse", translation: "Test the hypothesis" },
      ],
      es: [
        { target: "Medir el tiempo", translation: "Mesurer le temps" },
        { target: "Analizar los datos", translation: "Analyser les données" },
        { target: "Comparar resultados", translation: "Comparer des résultats" },
        { target: "Escribir el informe", translation: "Rédiger le rapport" },
        { target: "Probar la teoría", translation: "Tester la théorie" },
        { target: "Observar el cambio", translation: "Observer le changement" },
      ],
      de: [
        { target: "Daten analysieren", translation: "Analyser les données" },
        { target: "Das Ergebnis prüfen", translation: "Vérifier le résultat" },
        { target: "Die Temperatur messen", translation: "Mesurer la température" },
        { target: "Einen Bericht schreiben", translation: "Rédiger un rapport" },
        { target: "Zwei Werte vergleichen", translation: "Comparer deux valeurs" },
        { target: "Im Labor arbeiten", translation: "Travailler au laboratoire" },
      ],
      pt: [
        { target: "Analisar os dados", translation: "Analyser les données" },
        { target: "Medir a distância", translation: "Mesurer la distance" },
        { target: "Escrever o relatório", translation: "Rédiger le rapport" },
        { target: "Comparar os resultados", translation: "Comparer les résultats" },
        { target: "Observar a reação", translation: "Observer la réaction" },
        { target: "Confirmar a hipótese", translation: "Confirmer l’hypothèse" },
      ],
      ja: [
        { target: "かがく", translation: "Science / Chimie", phonetic: "Kagaku" },
        { target: "じっけん", translation: "Expérience", phonetic: "Jikken" },
        { target: "データ", translation: "Données", phonetic: "Dēta" },
        { target: "けっか", translation: "Résultat", phonetic: "Kekka" },
        { target: "ほうこく", translation: "Rapport", phonetic: "Hōkoku" },
        { target: "ぶんせき", translation: "Analyse", phonetic: "Bunseki" },
      ],
    },
  },
  {
    theme: "Voyage & Transports",
    tip: "Indispensable quand tu pars en échange universitaire ou en stage à l’étranger.",
    vocab: {
      en: [
        { target: "Book a ticket", translation: "Réserver un billet" },
        { target: "Find the platform", translation: "Trouver le quai" },
        { target: "Arrive on time", translation: "Arriver à l’heure" },
        { target: "Carry my luggage", translation: "Porter mes bagages" },
        { target: "Take the bus", translation: "Prendre le bus" },
        { target: "Ask for directions", translation: "Demander son chemin" },
      ],
      fr: [
        { target: "Prendre le train", translation: "Take the train" },
        { target: "Réserver une place", translation: "Book a seat" },
        { target: "Arriver en avance", translation: "Arrive early" },
        { target: "Trouver l’adresse", translation: "Find the address" },
        { target: "Traverser la rue", translation: "Cross the street" },
        { target: "Montrer son billet", translation: "Show your ticket" },
      ],
      es: [
        { target: "Comprar un billete", translation: "Acheter un billet" },
        { target: "Tomar el autobús", translation: "Prendre le bus" },
        { target: "Llegar a tiempo", translation: "Arriver à l’heure" },
        { target: "Buscar la estación", translation: "Chercher la gare" },
        { target: "Llevar la maleta", translation: "Porter la valise" },
        { target: "Seguir todo recto", translation: "Continuer tout droit" },
      ],
      de: [
        { target: "Eine Fahrkarte kaufen", translation: "Acheter un billet" },
        { target: "Den Zug nehmen", translation: "Prendre le train" },
        { target: "Pünktlich ankommen", translation: "Arriver à l’heure" },
        { target: "Nach dem Weg fragen", translation: "Demander le chemin" },
        { target: "Am Bahnhof warten", translation: "Attendre à la gare" },
        { target: "Nach links gehen", translation: "Aller à gauche" },
      ],
      pt: [
        { target: "Comprar uma passagem", translation: "Acheter un billet" },
        { target: "Pegar o ônibus", translation: "Prendre le bus" },
        { target: "Chegar no horário", translation: "Arriver à l’heure" },
        { target: "Procurar o endereço", translation: "Chercher l’adresse" },
        { target: "Virar à direita", translation: "Tourner à droite" },
        { target: "Ir para o aeroporto", translation: "Aller à l’aéroport" },
      ],
      ja: [
        { target: "えき", translation: "Gare / Station", phonetic: "Eki" },
        { target: "きっぷ", translation: "Billet", phonetic: "Kippu" },
        { target: "でんしゃ", translation: "Train", phonetic: "Densha" },
        { target: "バス", translation: "Bus", phonetic: "Basu" },
        { target: "みぎ", translation: "Droite", phonetic: "Migi" },
        { target: "ひだり", translation: "Gauche", phonetic: "Hidari" },
      ],
    },
  },
  {
    theme: "Gestion du temps & Révisions",
    tip: "Parler de son emploi du temps aide à organiser ses projets de groupe.",
    vocab: {
      en: [
        { target: "Every morning", translation: "Chaque matin" },
        { target: "Before the exam", translation: "Avant l’examen" },
        { target: "Review my notes", translation: "Relire mes notes" },
        { target: "Stay focused", translation: "Rester concentré" },
        { target: "Plan the week", translation: "Planifier la semaine" },
        { target: "Finish on Friday", translation: "Terminer vendredi" },
      ],
      fr: [
        { target: "Planifier la semaine", translation: "Plan the week" },
        { target: "Réviser un chapitre", translation: "Review a chapter" },
        { target: "Rester concentré", translation: "Stay focused" },
        { target: "Rendre le devoir", translation: "Hand in the assignment" },
        { target: "Prendre des notes", translation: "Take notes" },
        { target: "Fixer un objectif", translation: "Set a goal" },
      ],
      es: [
        { target: "Repasar las notas", translation: "Relire les notes" },
        { target: "Planificar la semana", translation: "Planifier la semaine" },
        { target: "Antes del examen", translation: "Avant l’examen" },
        { target: "Cada mañana", translation: "Chaque matin" },
        { target: "Terminar la tarea", translation: "Terminer le devoir" },
        { target: "Estudiar con calma", translation: "Étudier calmement" },
      ],
      de: [
        { target: "Für die Prüfung lernen", translation: "Réviser pour l’examen" },
        { target: "Die Woche planen", translation: "Planifier la semaine" },
        { target: "Jeden Morgen", translation: "Chaque matin" },
        { target: "Notizen lesen", translation: "Lire des notes" },
        { target: "Ein Ziel setzen", translation: "Fixer un objectif" },
        { target: "Rechtzeitig fertig sein", translation: "Finir à temps" },
      ],
      pt: [
        { target: "Revisar os apontamentos", translation: "Relire les notes" },
        { target: "Planejar a semana", translation: "Planifier la semaine" },
        { target: "Antes da prova", translation: "Avant l’examen" },
        { target: "Manter o foco", translation: "Rester concentré" },
        { target: "Entregar o trabalho", translation: "Rendre le travail" },
        { target: "Estudar todos os dias", translation: "Étudier tous les jours" },
      ],
      ja: [
        { target: "まいにち", translation: "Tous les jours", phonetic: "Mainichi" },
        { target: "よてい", translation: "Programme / Planning", phonetic: "Yotei" },
        { target: "しゅくだい", translation: "Devoir", phonetic: "Shukudai" },
        { target: "ふくしゅう", translation: "Révision", phonetic: "Fukushū" },
        { target: "ノート", translation: "Cahier / Notes", phonetic: "Nōto" },
        { target: "もくひょう", translation: "Objectif", phonetic: "Mokuhyō" },
      ],
    },
  },
  {
    theme: "Logement & Vie quotidienne",
    tip: "Essentiel pour louer un studio étudiant ou discuter avec des colocataires.",
    vocab: {
      en: [
        { target: "Rent a room", translation: "Louer une chambre" },
        { target: "Sign the contract", translation: "Signer le contrat" },
        { target: "Pay the rent", translation: "Payer le loyer" },
        { target: "Near the campus", translation: "Près du campus" },
        { target: "Clean the kitchen", translation: "Nettoyer la cuisine" },
        { target: "Turn on the light", translation: "Allumer la lumière" },
      ],
      fr: [
        { target: "Chercher un logement", translation: "Look for housing" },
        { target: "Signer le bail", translation: "Sign the lease" },
        { target: "Près du campus", translation: "Near campus" },
        { target: "Payer le loyer", translation: "Pay the rent" },
        { target: "Ouvrir la fenêtre", translation: "Open the window" },
        { target: "Partager un appartement", translation: "Share an apartment" },
      ],
      es: [
        { target: "Alquilar una habitación", translation: "Louer une chambre" },
        { target: "Cerca del campus", translation: "Près du campus" },
        { target: "Firmar el contrato", translation: "Signer le contrat" },
        { target: "Pagar el alquiler", translation: "Payer le loyer" },
        { target: "Abrir la ventana", translation: "Ouvrir la fenêtre" },
        { target: "Compartir piso", translation: "Partager un appartement" },
      ],
      de: [
        { target: "Ein Zimmer mieten", translation: "Louer une chambre" },
        { target: "In der Nähe wohnen", translation: "Habiter à proximité" },
        { target: "Die Miete zahlen", translation: "Payer le loyer" },
        { target: "Den Vertrag unterschreiben", translation: "Signer le contrat" },
        { target: "Das Fenster öffnen", translation: "Ouvrir la fenêtre" },
        { target: "Eine Wohnung teilen", translation: "Partager un appartement" },
      ],
      pt: [
        { target: "Alugar um quarto", translation: "Louer une chambre" },
        { target: "Perto da faculdade", translation: "Près de la fac" },
        { target: "Assinar o contrato", translation: "Signer le contrat" },
        { target: "Pagar o aluguel", translation: "Payer le loyer" },
        { target: "Abrir a janela", translation: "Ouvrir la fenêtre" },
        { target: "Dividir apartamento", translation: "Partager un appartement" },
      ],
      ja: [
        { target: "へや", translation: "Chambre", phonetic: "Heya" },
        { target: "アパート", translation: "Appartement", phonetic: "Apāto" },
        { target: "やちん", translation: "Loyer", phonetic: "Yachin" },
        { target: "ちかい", translation: "Proche", phonetic: "Chikai" },
        { target: "かぎ", translation: "Clé", phonetic: "Kagi" },
        { target: "でんき", translation: "Électricité / Lumière", phonetic: "Denki" },
      ],
    },
  },
  {
    theme: "Restauration & Convivialité",
    tip: "Commander un repas, signaler une allergie ou partager un café sur le campus.",
    vocab: {
      en: [
        { target: "Have lunch together", translation: "Déjeuner ensemble" },
        { target: "A glass of water", translation: "Un verre d’eau" },
        { target: "Check the menu", translation: "Regarder le menu" },
        { target: "Pay by card", translation: "Payer par carte" },
        { target: "It is delicious", translation: "C’est délicieux" },
        { target: "With no sugar", translation: "Sans sucre" },
      ],
      fr: [
        { target: "Déjeuner à midi", translation: "Have lunch at noon" },
        { target: "Un verre d’eau", translation: "A glass of water" },
        { target: "Prendre un café", translation: "Have a coffee" },
        { target: "Régler par carte", translation: "Pay by card" },
        { target: "C’est très bon", translation: "It is very good" },
        { target: "L’addition s’il vous plaît", translation: "The bill please" },
      ],
      es: [
        { target: "Almorzar juntos", translation: "Déjeuner ensemble" },
        { target: "Un vaso de agua", translation: "Un verre d’eau" },
        { target: "Pagar con tarjeta", translation: "Payer par carte" },
        { target: "Sin azúcar", translation: "Sans sucre" },
        { target: "La cuenta por favor", translation: "L’addition s’il vous plaît" },
        { target: "Está delicioso", translation: "C’est délicieux" },
      ],
      de: [
        { target: "Zusammen essen", translation: "Manger ensemble" },
        { target: "Ein Glas Wasser", translation: "Un verre d’eau" },
        { target: "Mit Karte zahlen", translation: "Payer par carte" },
        { target: "Ohne Zucker", translation: "Sans sucre" },
        { target: "Die Rechnung bitte", translation: "L’addition s’il vous plaît" },
        { target: "Es schmeckt gut", translation: "C’est bon" },
      ],
      pt: [
        { target: "Almoçar juntos", translation: "Déjeuner ensemble" },
        { target: "Um copo de água", translation: "Un verre d’eau" },
        { target: "Pagar com cartão", translation: "Payer par carte" },
        { target: "Sem açúcar", translation: "Sans sucre" },
        { target: "A conta por favor", translation: "L’addition s’il vous plaît" },
        { target: "Está muito bom", translation: "C’est très bon" },
      ],
      ja: [
        { target: "みず", translation: "Eau", phonetic: "Mizu" },
        { target: "コーヒー", translation: "Café", phonetic: "Kōhī" },
        { target: "おいしい", translation: "Délicieux", phonetic: "Oishii" },
        { target: "メニュー", translation: "Menu", phonetic: "Menyū" },
        { target: "カード", translation: "Carte", phonetic: "Kādo" },
        { target: "ひるごはん", translation: "Déjeuner", phonetic: "Hirugohan" },
      ],
    },
  },
  {
    theme: "Santé & Bien-être",
    tip: "Savoir expliquer comment on se sent ou prendre un rendez-vous médical.",
    vocab: {
      en: [
        { target: "See a doctor", translation: "Consulter un médecin" },
        { target: "Take some rest", translation: "Se reposer un peu" },
        { target: "Drink more water", translation: "Boire plus d’eau" },
        { target: "Book an appointment", translation: "Prendre rendez-vous" },
        { target: "Feel much better", translation: "Se sentir bien mieux" },
        { target: "Sleep eight hours", translation: "Dormir huit heures" },
      ],
      fr: [
        { target: "Prendre rendez-vous", translation: "Make an appointment" },
        { target: "Se reposer aujourd’hui", translation: "Rest today" },
        { target: "Boire de l’eau", translation: "Drink water" },
        { target: "Aller à la pharmacie", translation: "Go to the pharmacy" },
        { target: "Se sentir mieux", translation: "Feel better" },
        { target: "Faire du sport", translation: "Exercise / Do sports" },
      ],
      es: [
        { target: "Pedir una cita", translation: "Prendre rendez-vous" },
        { target: "Descansar un poco", translation: "Se reposer un peu" },
        { target: "Beber más agua", translation: "Boire plus d’eau" },
        { target: "Sentirse mejor", translation: "Se sentir mieux" },
        { target: "Ir a la farmacia", translation: "Aller à la pharmacie" },
        { target: "Dormir bien", translation: "Bien dormir" },
      ],
      de: [
        { target: "Einen Termin machen", translation: "Prendre rendez-vous" },
        { target: "Sich ausruhen", translation: "Se reposer" },
        { target: "Viel Wasser trinken", translation: "Boire beaucoup d’eau" },
        { target: "Sich besser fühlen", translation: "Se sentir mieux" },
        { target: "Zum Arzt gehen", translation: "Aller chez le médecin" },
        { target: "Gesund bleiben", translation: "Rester en bonne santé" },
      ],
      pt: [
        { target: "Marcar uma consulta", translation: "Prendre rendez-vous" },
        { target: "Descansar um pouco", translation: "Se reposer un peu" },
        { target: "Beber mais água", translation: "Boire plus d’eau" },
        { target: "Sentir-se melhor", translation: "Se sentir mieux" },
        { target: "Ir à farmácia", translation: "Aller à la pharmacie" },
        { target: "Dormir oito horas", translation: "Dormir huit heures" },
      ],
      ja: [
        { target: "びょういん", translation: "Hôpital / Clinique", phonetic: "Byōin" },
        { target: "くすり", translation: "Médicament", phonetic: "Kusuri" },
        { target: "やすむ", translation: "Se reposer", phonetic: "Yasumu" },
        { target: "げんき", translation: "En forme", phonetic: "Genki" },
        { target: "ねむい", translation: "Avoir sommeil", phonetic: "Nemui" },
        { target: "よやく", translation: "Rendez-vous / Réservation", phonetic: "Yoyaku" },
      ],
    },
  },
  {
    theme: "Travail d’équipe & Débats",
    tip: "Exprimer ton accord, nuancer une idée et proposer une piste en réunion.",
    vocab: {
      en: [
        { target: "I agree with you", translation: "Je suis d’accord avec toi" },
        { target: "In my opinion", translation: "À mon avis" },
        { target: "Good point", translation: "Bonne remarque" },
        { target: "Let us try this", translation: "Essayons ceci" },
        { target: "Explain your idea", translation: "Explique ton idée" },
        { target: "Work side by side", translation: "Travailler côte à côte" },
      ],
      fr: [
        { target: "À mon avis", translation: "In my opinion" },
        { target: "Je suis d’accord", translation: "I agree" },
        { target: "Bonne remarque", translation: "Good point" },
        { target: "Donner un exemple", translation: "Give an example" },
        { target: "Proposer une idée", translation: "Suggest an idea" },
        { target: "Prendre une décision", translation: "Make a decision" },
      ],
      es: [
        { target: "Estoy de acuerdo", translation: "Je suis d’accord" },
        { target: "En mi opinión", translation: "À mon avis" },
        { target: "Buena idea", translation: "Bonne idée" },
        { target: "Dar un ejemplo", translation: "Donner un exemple" },
        { target: "Explicar el plan", translation: "Expliquer le plan" },
        { target: "Decidir juntos", translation: "Décider ensemble" },
      ],
      de: [
        { target: "Ich stimme zu", translation: "Je suis d’accord" },
        { target: "Meiner Meinung nach", translation: "À mon avis" },
        { target: "Eine gute Idee", translation: "Une bonne idée" },
        { target: "Ein Beispiel geben", translation: "Donner un exemple" },
        { target: "Den Plan erklären", translation: "Expliquer le plan" },
        { target: "Zusammen entscheiden", translation: "Décider ensemble" },
      ],
      pt: [
        { target: "Eu concordo", translation: "Je suis d’accord" },
        { target: "Na minha opinião", translation: "À mon avis" },
        { target: "Boa ideia", translation: "Bonne idée" },
        { target: "Dar um exemplo", translation: "Donner un exemple" },
        { target: "Explicar o plano", translation: "Expliquer le plan" },
        { target: "Decidir juntos", translation: "Décider ensemble" },
      ],
      ja: [
        { target: "さんせい", translation: "D’accord", phonetic: "Sansei" },
        { target: "いけん", translation: "Opinion / Avis", phonetic: "Iken" },
        { target: "いいアイデア", translation: "Bonne idée", phonetic: "Ii aidea" },
        { target: "たとえば", translation: "Par exemple", phonetic: "Tatoeba" },
        { target: "せつめい", translation: "Explication", phonetic: "Setsumei" },
        { target: "きょうりょく", translation: "Coopération", phonetic: "Kyōryoku" },
      ],
    },
  },
];

export type LangState = {
  xp: number;
  hearts: number;
  lastHeartLossAt: number;
  streak: number;
  streakFreezes: number;
  lastPracticeDate: string; // YYYY-MM-DD
  completedLessonIds: string[];
  activeLessonId: string;
  selectedLang: LangCode;
  referenceLang: "fr" | "en";
};

const MAX_HEARTS = 5;
const HEART_REGEN_MS = 30 * 60 * 1000;
export const DAILY_LESSON_COUNT = 12;

export function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function yesterdayKey(): string {
  const d = new Date(Date.now() - 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededShuffle<T>(items: T[], seedNum: number): T[] {
  const arr = [...items];
  let s = seedNum || 1;
  for (let i = arr.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    [arr[i], arr[j]] = [arr[j]!, arr[i]!];
  }
  return arr;
}

export function getDailyLessons(code: LangCode, dateKey = todayKey()): LessonDef[] {
  const lang = findLang(code);
  const allStaticVocab = lang.lessons.flatMap((l) => l.vocab);
  const themeCards = DAILY_THEMES.map((t, idx) => ({
    title: t.theme,
    tip: t.tip,
    vocab: t.vocab[code] ?? t.vocab.en,
    idx,
  }));

  // Build 12 distinct daily cards combining rotating themes + unit refreshes (never identical day to day)
  const daySeed = hashSeed(`${code}:${dateKey}`);
  const rotatedThemes = seededShuffle(themeCards, daySeed);
  const rotatedUnits = seededShuffle(lang.lessons, daySeed ^ 0x9e3779b9);

  const tiers = [
    { label: "Bases", xp: 20 },
    { label: "Écoute & phrases", xp: 25 },
    { label: "Défis mixtes", xp: 30 },
  ];

  // Rank vocab from shortest/simplest words to richer expressions so lesson 1 starts easy
  const sortedByDifficulty = (items: VocabPair[]) =>
    [...items].sort((a, b) => a.target.trim().length - b.target.trim().length);

  const list: LessonDef[] = [];
  for (let slot = 0; slot < DAILY_LESSON_COUNT; slot++) {
    const tierIdx = slot < 4 ? 0 : slot < 8 ? 1 : 2;
    const tier = tiers[tierIdx]!;
    const slotNum = slot + 1;
    const slotSeed = hashSeed(`${code}:${dateKey}:slot:${slotNum}`);

    let title = "";
    let tip = "";
    let pool: VocabPair[] = [];

    if (slot < 4) {
      // Stage 1: short everyday words, gentle start
      const th = rotatedThemes[slot % rotatedThemes.length]!;
      const easyWords = sortedByDifficulty([...th.vocab, ...seededShuffle(allStaticVocab, slotSeed).slice(0, 4)]);
      title = `${tier.label} · ${th.title}`;
      tip = `Commence par des mots courts et fréquents (${th.title.toLowerCase()}). ${th.tip}`;
      pool = easyWords.slice(0, 5);
    } else if (slot < 8) {
      // Stage 2: medium expressions and listening comprehension
      const th = rotatedThemes[slot % rotatedThemes.length]!;
      const mixedExtra = seededShuffle(allStaticVocab, slotSeed).slice(0, 3);
      const ordered = sortedByDifficulty([...th.vocab, ...mixedExtra]);
      title = `${tier.label} · ${th.title}`;
      tip = `Passe aux expressions courtes et à l’écoute active. ${th.tip}`;
      pool = seededShuffle(ordered.slice(1, 7), slotSeed).slice(0, 5);
    } else {
      // Stage 3: mixed challenges combining guided units and rotating themes
      const u = rotatedUnits[(slot - 8) % rotatedUnits.length]!;
      const secondaryTheme = rotatedThemes[slot % rotatedThemes.length]!;
      title = `${tier.label} · ${u.title}`;
      tip = `${u.tip} Combine les expressions de plusieurs thèmes.`;
      pool = seededShuffle([...u.vocab, ...secondaryTheme.vocab], slotSeed).slice(0, 5);
    }

    const d1 = pool[0];
    const d2 = pool[1] ?? pool[0];
    list.push({
      id: `daily-${code}-${dateKey}-${slotNum}`,
      unit: 99,
      unitTitle: `Programme du jour (${dateKey})`,
      title,
      tip,
      xp: tier.xp,
      vocab: pool,
      dialogue: d1 && d2
        ? [
            { speaker: "A", line: d1.target, translation: d1.translation },
            { speaker: "B", line: d2.target, translation: d2.translation },
          ]
        : [],
      isDaily: true,
      dailySlot: slotNum,
    });
  }
  return list;
}

export function defaultLangState(): LangState {
  return {
    xp: 0,
    hearts: MAX_HEARTS,
    lastHeartLossAt: 0,
    streak: 0,
    streakFreezes: 0,
    lastPracticeDate: "",
    completedLessonIds: [],
    activeLessonId: "",
    selectedLang: "en",
    referenceLang: "fr",
  };
}

const storageKey = (ownerId: string) => `student-world-ai.duolang.v1.${ownerId || "anon"}`;

export function loadLangState(ownerId: string): LangState {
  if (typeof window === "undefined") return defaultLangState();
  try {
    const raw = window.localStorage.getItem(storageKey(ownerId));
    const parsed = raw ? (JSON.parse(raw) as Partial<LangState>) : {};
    const state: LangState = { ...defaultLangState(), ...parsed };
    if (state.hearts < MAX_HEARTS && state.lastHeartLossAt > 0) {
      const gained = Math.floor((Date.now() - state.lastHeartLossAt) / HEART_REGEN_MS);
      if (gained > 0) {
        state.hearts = Math.min(MAX_HEARTS, state.hearts + gained);
        state.lastHeartLossAt = state.hearts >= MAX_HEARTS ? 0 : state.lastHeartLossAt + gained * HEART_REGEN_MS;
      }
    }
    return state;
  } catch {
    return defaultLangState();
  }
}

export function saveLangState(ownerId: string, state: LangState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(storageKey(ownerId), JSON.stringify(state));
  } catch { /* ignore */ }
}

export function applyLessonCompletion(state: LangState, lessonId: string, earnedXp: number): LangState {
  const today = todayKey();
  let streak = state.streak;
  let freezes = state.streakFreezes;
  if (state.lastPracticeDate === today) {
    // already practiced today
  } else if (state.lastPracticeDate === yesterdayKey()) {
    streak += 1;
  } else if (!state.lastPracticeDate) {
    streak = 1;
  } else if (freezes > 0) {
    freezes -= 1;
    streak += 1;
  } else {
    streak = 1;
  }
  const completed = state.completedLessonIds.includes(lessonId)
    ? state.completedLessonIds
    : [...state.completedLessonIds, lessonId];
  return {
    ...state,
    xp: state.xp + earnedXp,
    streak,
    streakFreezes: freezes,
    lastPracticeDate: today,
    completedLessonIds: completed,
  };
}

export function consumeHeart(state: LangState): LangState {
  const nextHearts = Math.max(0, state.hearts - 1);
  return {
    ...state,
    hearts: nextHearts,
    lastHeartLossAt: state.lastHeartLossAt || Date.now(),
  };
}

export function getLangSummary(ownerId: string): { langLessons: number; langStreak: number; langLanguages: number; langXp: number } {
  const s = loadLangState(ownerId);
  const langs = new Set(
    s.completedLessonIds
      .map((id) => (id.startsWith("daily-") ? id.split("-")[1] : id.split("-")[0]))
      .filter(Boolean),
  );
  return {
    langLessons: s.completedLessonIds.length,
    langStreak: s.streak,
    langLanguages: langs.size,
    langXp: s.xp,
  };
}

export function normalizeAnswer(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[.,!?;:¿¡"'’()-]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function findLang(code: string): LangMeta {
  return CORE_LANGUAGES.find((l) => l.code === code) ?? CORE_LANGUAGES[0]!;
}

export function findLessonById(lessonId: string): { lang: LangMeta; lesson: LessonDef; index: number } | null {
  if (lessonId.startsWith("daily-")) {
    // Format: daily-<code:2>-<YYYY-MM-DD>-<slot>
    const match = /^daily-([a-z]{2})-(\d{4}-\d{2}-\d{2})-(\d+)$/.exec(lessonId);
    if (match) {
      const code = match[1] as LangCode;
      const dateStr = match[2]!;
      const lang = findLang(code);
      const daily = getDailyLessons(code, dateStr);
      const idx = daily.findIndex((l) => l.id === lessonId);
      if (idx >= 0) return { lang, lesson: daily[idx]!, index: idx };
    }
  }
  for (const lang of CORE_LANGUAGES) {
    const idx = lang.lessons.findIndex((l) => l.id === lessonId);
    if (idx >= 0) return { lang, lesson: lang.lessons[idx]!, index: idx };
  }
  return null;
}

export type Exercise =
  | { kind: "mcq"; prompt: string; speakText?: string; targetTerm?: string; optionsAreTarget?: boolean; options: string[]; answer: string; explain: string }
  | { kind: "listen"; prompt: string; speakText: string; options: string[]; answer: string; explain: string }
  | { kind: "build"; prompt: string; tokens: string[]; answer: string; explain: string }
  | { kind: "match"; prompt: string; pairs: VocabPair[]; explain: string }
  | { kind: "type"; prompt: string; answer: string; hint?: string; explain: string };

export function buildExercises(lang: LangMeta, lesson: LessonDef, variantSeed = 0): Exercise[] {
  const seed = hashSeed(`${lesson.id}:${variantSeed}`);
  const v = seededShuffle(lesson.vocab, seed);
  const out: Exercise[] = [];

  if (v.length >= 4) {
    out.push({
      kind: "mcq",
      prompt: "Que signifie cette expression ?",
      targetTerm: v[0]!.target,
      speakText: v[0]!.target,
      options: seededShuffle([v[0]!.translation, v[1]!.translation, v[2]!.translation, v[3]!.translation], seed + 1),
      answer: v[0]!.translation,
      explain: `« ${v[0]!.target} »${v[0]!.phonetic ? ` (${v[0]!.phonetic})` : ""} signifie « ${v[0]!.translation} ».`,
    });

    out.push({
      kind: "listen",
      prompt: "Écoute attentivement et choisis la bonne traduction :",
      speakText: v[1]!.target,
      options: seededShuffle([v[1]!.translation, v[0]!.translation, v[2]!.translation, v[3]!.translation], seed + 2),
      answer: v[1]!.translation,
      explain: `Tu as entendu « ${v[1]!.target} » (${v[1]!.translation}).`,
    });

    out.push({
      kind: "match",
      prompt: "Associe chaque expression à sa traduction :",
      pairs: v.slice(0, 4),
      explain: "Excellent réflexe de mémorisation !",
    });
  }

  const phrase = v.find((p) => p.target.includes(" ") && p.target.split(" ").length >= 2) ?? v[2] ?? v[0];
  if (phrase) {
    const words = phrase.target.split(/\s+/).filter(Boolean);
    if (words.length >= 2) {
      const distractors = v
        .filter((item) => item.target !== phrase.target)
        .flatMap((item) => item.target.split(/\s+/))
        .filter((w) => w && !words.includes(w))
        .slice(0, 2);
      out.push({
        kind: "build",
        prompt: `Construis en ${lang.name} : « ${phrase.translation} »`,
        tokens: seededShuffle([...words, ...distractors], seed + 3),
        answer: phrase.target,
        explain: `La bonne phrase est : « ${phrase.target} ».`,
      });
    } else {
      out.push({
        kind: "mcq",
        prompt: `Comment dit-on « ${phrase.translation} » en ${lang.name} ?`,
        optionsAreTarget: true,
        options: seededShuffle(v.slice(0, 4).map((x) => x.target), seed + 4),
        answer: phrase.target,
        explain: `« ${phrase.translation} » se dit « ${phrase.target} ».`,
      });
    }
  }

  const finalItem = v[v.length - 1] ?? v[0];
  if (finalItem) {
    out.push({
      kind: "type",
      prompt: `Écris en ${lang.name} : « ${finalItem.translation} »`,
      answer: finalItem.target,
      ...(finalItem.phonetic ? { hint: `Prononciation : ${finalItem.phonetic}` } : {}),
      explain: `Réponse attendue : « ${finalItem.target} ».`,
    });
  }

  return out.length > 2 && variantSeed % 2 === 1
    ? [out[1]!, out[0]!, ...out.slice(2)]
    : out;
}
