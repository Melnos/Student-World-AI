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

export function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function yesterdayKey(): string {
  const d = new Date(Date.now() - 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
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
    // Auto-regenerate hearts over time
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
  const langs = new Set(s.completedLessonIds.map((id) => id.split("-")[0]).filter(Boolean));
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
  for (const lang of CORE_LANGUAGES) {
    const idx = lang.lessons.findIndex((l) => l.id === lessonId);
    if (idx >= 0) return { lang, lesson: lang.lessons[idx]!, index: idx };
  }
  return null;
}

export type Exercise =
  | { kind: "mcq"; prompt: string; speakText?: string; options: string[]; answer: string; explain: string }
  | { kind: "listen"; prompt: string; speakText: string; options: string[]; answer: string; explain: string }
  | { kind: "build"; prompt: string; tokens: string[]; answer: string; explain: string }
  | { kind: "match"; prompt: string; pairs: VocabPair[]; explain: string }
  | { kind: "type"; prompt: string; answer: string; hint?: string; explain: string };

function rotate<T>(arr: T[], shift: number): T[] {
  if (arr.length === 0) return arr;
  const s = ((shift % arr.length) + arr.length) % arr.length;
  return [...arr.slice(s), ...arr.slice(0, s)];
}

export function buildExercises(lang: LangMeta, lesson: LessonDef): Exercise[] {
  const v = lesson.vocab;
  const out: Exercise[] = [];
  if (v.length >= 4) {
    // 1. MCQ translation
    out.push({
      kind: "mcq",
      prompt: `Que signifie « ${v[0]!.target} » ?`,
      speakText: v[0]!.target,
      options: rotate([v[0]!.translation, v[1]!.translation, v[2]!.translation, v[3]!.translation], 1),
      answer: v[0]!.translation,
      explain: `« ${v[0]!.target} »${v[0]!.phonetic ? ` (${v[0]!.phonetic})` : ""} signifie « ${v[0]!.translation} ».`,
    });
    // 2. Listen & choose
    out.push({
      kind: "listen",
      prompt: "Écoute attentivement et choisis la bonne traduction :",
      speakText: v[1]!.target,
      options: rotate([v[1]!.translation, v[0]!.translation, v[2]!.translation, v[3]!.translation], 2),
      answer: v[1]!.translation,
      explain: `Tu as entendu « ${v[1]!.target} » (${v[1]!.translation}).`,
    });
    // 3. Pair matching
    out.push({
      kind: "match",
      prompt: "Associe chaque expression à sa traduction :",
      pairs: v.slice(0, 4),
      explain: "Excellent réflexe de mémorisation !",
    });
  }
  // 4. Word bank build (pick a multi-word phrase if available)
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
        tokens: rotate([...words, ...distractors], 2),
        answer: phrase.target,
        explain: `La bonne phrase est : « ${phrase.target} ».`,
      });
    } else {
      out.push({
        kind: "mcq",
        prompt: `Comment dit-on « ${phrase.translation} » en ${lang.name} ?`,
        options: rotate(v.slice(0, 4).map((x) => x.target), 3),
        answer: phrase.target,
        explain: `« ${phrase.translation} » se dit « ${phrase.target} ».`,
      });
    }
  }
  // 5. Type answer (final challenge)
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
  return out;
}
