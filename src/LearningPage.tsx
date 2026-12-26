import { useEffect, useState } from "react";
import type { AppData, PageId } from "./types";
import { Btn, Sym } from "./ui";
import { askAssistant } from "./assistant";

type Lesson = {
  id: number;
  title: string;
  content: string;
  exercise: {
    question: string;
  };
  vocab: { target: string; ref: string }[];
};

export default function LearningPage({ 
  data, 
  updateData, 
  navigate 
}: { 
  data: AppData; 
  updateData: (update: (current: AppData) => AppData) => void;
  navigate: (page: PageId) => void 
}) {
  const { targetLanguage, referenceLanguage } = data.languageLearning;
  const [userAnswer, setUserAnswer] = useState("");
  const [feedback, setFeedback] = useState<{ text: string; isCorrect: boolean | null }>({ text: "", isCorrect: null });
  const [isChecking, setIsChecking] = useState(false);
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [isLoadingLesson, setIsLoadingLesson] = useState(false);
  const [offlineMode, setOfflineMode] = useState(false);

  const languages: Record<string, string> = {
    en: "Anglais",
    ja: "Japonais",
    it: "Italien",
    de: "Allemand",
    es: "Espagnol",
    fr: "Français",
    zh: "Chinois",
    ar: "Arabe",
  };

  const currentLevel = data.languageLearning.progress.find((p) => p.languageCode === targetLanguage)?.level ?? "Débutant";

  const isValidLesson = (value: unknown): value is Omit<Lesson, "id"> => {
    if (!value || typeof value !== "object") return false;
    const candidate = value as Record<string, unknown>;
    if (typeof candidate.title !== "string" || typeof candidate.content !== "string") return false;
    if (!Array.isArray(candidate.vocab)) return false;
    const vocabOk = candidate.vocab.every(
      (item) => item && typeof item === "object" && typeof (item as { target?: unknown }).target === "string" && typeof (item as { ref?: unknown }).ref === "string",
    );
    const exercise = candidate.exercise as { question?: unknown } | undefined;
    return vocabOk && Boolean(exercise && typeof exercise.question === "string");
  };

  const generateLesson = async (isCancelled: () => boolean = () => false) => {
    if (!targetLanguage) return;
    setIsLoadingLesson(true);
    setFeedback({ text: "", isCorrect: null });
    setUserAnswer("");
    try {
      const prompt = `Tu es un tuteur de langue intelligent. 
      Génère une leçon de langue interactive en utilisant des exemples authentiques de la vie quotidienne et de la culture.
      
      Langue à apprendre : ${languages[targetLanguage] || targetLanguage}
      Langue de référence : ${languages[referenceLanguage] || referenceLanguage}
      Niveau : ${currentLevel}
      
      Format JSON attendu (SANS TEXTE AUTOUR) :
      {
        "title": "Titre de la leçon (ex: Les expressions courantes à Tokyo)",
        "content": "Une petite anecdote ou un fait culturel sur cette langue.",
        "vocab": [{"target": "mot original", "ref": "traduction"}],
        "exercise": {"question": "Une question de traduction basée sur un contexte réel"}
      }`;

      const result = await askAssistant([{ role: "user", content: prompt }]);
      if (isCancelled()) return;
      const start = result.reply.indexOf("{");
      const end = result.reply.lastIndexOf("}");
      if (start === -1 || end <= start) {
        throw new Error("Réponse JSON introuvable.");
      }
      const parsed: unknown = JSON.parse(result.reply.substring(start, end + 1));
      if (!isValidLesson(parsed)) {
        throw new Error("Structure de leçon invalide.");
      }
      setOfflineMode(false);
      setLesson({ ...parsed, id: Date.now() });
    } catch {
      if (isCancelled()) return;
      setOfflineMode(true);
      const FALLBACKS: Record<string, Omit<Lesson, "id">> = {
        en: { title: "Daily greetings", content: "Start a polite conversation anywhere in English.", vocab: [{ target: "Hello", ref: "Bonjour" }, { target: "Thank you", ref: "Merci" }, { target: "Good morning", ref: "Bonjour (matin)" }, { target: "See you soon", ref: "À bientôt" }], exercise: { question: "Comment dit-on « Merci » en anglais ?" } },
        ja: { title: "Salutations quotidiennes", content: "En japonais, la politesse rythme chaque échange de la journée.", vocab: [{ target: "こんにちは", ref: "Bonjour" }, { target: "ありがとう", ref: "Merci" }, { target: "おはよう", ref: "Bonjour (matin)" }, { target: "またね", ref: "À bientôt" }], exercise: { question: "Comment écrit-on ou prononce-t-on « Merci » en japonais ?" } },
        it: { title: "Saluti quotidiani", content: "En italien, « Ciao » s’emploie entre amis et « Buongiorno » de manière polie.", vocab: [{ target: "Buongiorno", ref: "Bonjour" }, { target: "Grazie", ref: "Merci" }, { target: "Per favore", ref: "S’il vous plaît" }, { target: "A presto", ref: "À bientôt" }], exercise: { question: "Comment dit-on « Bonjour » poliment en italien ?" } },
        de: { title: "Alltägliche Begrüßungen", content: "En allemand, le nom commence toujours par une majuscule.", vocab: [{ target: "Guten Tag", ref: "Bonjour" }, { target: "Danke", ref: "Merci" }, { target: "Bitte", ref: "S’il vous plaît" }, { target: "Bis bald", ref: "À bientôt" }], exercise: { question: "Comment dit-on « Merci » en allemand ?" } },
        es: { title: "Saludos cotidianos", content: "En espagnol, les points d’exclamation et d’interrogation s’ouvrent aussi à l’envers (¡ ¿).", vocab: [{ target: "Hola", ref: "Bonjour" }, { target: "Gracias", ref: "Merci" }, { target: "Por favor", ref: "S’il vous plaît" }, { target: "Hasta pronto", ref: "À bientôt" }], exercise: { question: "Comment dit-on « S’il vous plaît » en espagnol ?" } },
        fr: { title: "Salutations du quotidien", content: "En français, on utilise « vous » par respect et « tu » entre proches.", vocab: [{ target: "Bonjour", ref: "Hello" }, { target: "Merci", ref: "Thank you" }, { target: "S’il vous plaît", ref: "Please" }, { target: "À bientôt", ref: "See you soon" }], exercise: { question: "How do you say « Thank you » in French?" } },
        zh: { title: "日常问候", content: "En mandarin, les tons changent le sens d’une syllabe : écoute chaque mot attentivement.", vocab: [{ target: "你好", ref: "Bonjour" }, { target: "谢谢", ref: "Merci" }, { target: "请", ref: "S’il vous plaît" }, { target: "再见", ref: "Au revoir" }], exercise: { question: "Comment dit-on « Bonjour » en chinois ?" } },
        ar: { title: "تحيات يومية", content: "L’arabe se lit de droite à gauche et comporte des expressions chaleureuses de bienvenue.", vocab: [{ target: "مرحبا", ref: "Bonjour" }, { target: "شكرا", ref: "Merci" }, { target: "من فضلك", ref: "S’il vous plaît" }, { target: "إلى اللقاء", ref: "À bientôt" }], exercise: { question: "Comment dit-on « Merci » en arabe ?" } },
      };
      setLesson({ ...(FALLBACKS[targetLanguage] ?? FALLBACKS.en!), id: 1 });
    } finally {
      if (!isCancelled()) setIsLoadingLesson(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    void generateLesson(() => cancelled);
    return () => { cancelled = true; };
  }, [targetLanguage, referenceLanguage, currentLevel]);

  if (!targetLanguage) {
    return (
      <div className="learning-page">
        <div className="card">
          <h2>Aucune langue sélectionnée</h2>
          <p>Retourne au hub pour choisir une langue à apprendre.</p>
          <Btn onClick={() => navigate("apprentissage-langues")}>Retour au Hub</Btn>
        </div>
      </div>
    );
  }

  const SPEECH_LANG: Record<string, string> = {
    en: "en-US", fr: "fr-FR", ja: "ja-JP", it: "it-IT", de: "de-DE", es: "es-ES", zh: "zh-CN", ar: "ar-SA",
  };
  const speak = (text: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = SPEECH_LANG[targetLanguage] ?? targetLanguage;
    window.speechSynthesis.speak(utterance);
  };

  const checkWithAI = async () => {
    if (!userAnswer.trim() || !lesson) return;
    setIsChecking(true);
    setFeedback({ text: "L'IA analyse ta réponse...", isCorrect: null });

    try {
      const prompt = `Tu es un tuteur de langue expert. L'élève apprend le ${languages[targetLanguage] || targetLanguage} avec le ${languages[referenceLanguage] || referenceLanguage} comme référence.
      Question : "${lesson.exercise.question}"
      Réponse de l'élève : "${userAnswer}"
      
      Analyse la réponse. Si elle est correcte, félicite-le brièvement. 
      Si elle est incorrecte ou contient des erreurs mineures, explique l'erreur de manière pédagogique et donne la correction.
      Réponds en ${languages[referenceLanguage] || referenceLanguage}.
      Format de réponse : Commence par "CORRECT" ou "INCORRECT" suivi de ton explication.`;

      const result = await askAssistant([{ role: "user", content: prompt }]);
      const isCorrect = result.reply.toUpperCase().startsWith("CORRECT");
      setFeedback({ 
        text: result.reply.replace(/^(CORRECT|INCORRECT)\s*:?\s*/i, ""), 
        isCorrect 
      });
    } catch (error) {
      setFeedback({ text: "Désolé, je n'ai pas pu contacter l'IA. Réessaie plus tard.", isCorrect: null });
    } finally {
      setIsChecking(false);
    }
  };

  const completeLesson = () => {
    updateData(prev => {
      const now = new Date().toISOString();
      const existing = prev.languageLearning.progress.find(p => p.languageCode === targetLanguage);
      const newProgress = existing 
        ? prev.languageLearning.progress.map(p => p.languageCode === targetLanguage ? { ...p, lessonsCompleted: Math.min(p.lessonsCompleted + 1, p.totalLessons), lastPracticed: now } : p)
        : [...prev.languageLearning.progress, { languageCode: targetLanguage, level: currentLevel, lessonsCompleted: 1, totalLessons: 10, lastPracticed: now }];
      
      return {
        ...prev,
        languageLearning: {
          ...prev.languageLearning,
          progress: newProgress
        }
      };
    });
    navigate("apprentissage-langues");
  };

  const currentTarget = targetLanguage as string;
  const currentReference = referenceLanguage;

  return (
    <div className="learning-page">
      <div className="page-heading">
        <div>
          <button type="button" className="text-button" onClick={() => navigate("apprentissage-langues")}>
            <Sym>arrow_back</Sym> Retour au Hub
          </button>
          <h1>Apprendre le {languages[currentTarget] || currentTarget}</h1>
          <p className="page-description">Langue de référence : {languages[currentReference] || currentReference}</p>
        </div>
      </div>
      {offlineMode && <div className="notice notice-info"><Sym>info</Sym><span>Le service IA n’est pas encore connecté. Tu utilises la leçon de démarrage hors ligne.</span></div>}

      {isLoadingLesson ? (
        <div className="lesson-card loading-state">
          <div className="spinner"></div>
          <p>L'IA prépare ta leçon personnalisée...</p>
        </div>
      ) : lesson ? (
        <div className="lesson-card">
          <div className="lesson-header">
            <p className="eyebrow">Leçon Personnalisée</p>
            <h2>{lesson.title}</h2>
          </div>
          
          <div className="lesson-content">
            <p>{lesson.content}</p>
            
            <div className="vocabulary-grid">
              {lesson.vocab.map((v, i) => (
                <div key={i} className="vocabulary-item">
                  <div className="vocab-row">
                    <strong>{v.target}</strong>
                    <button type="button" className="icon-button small" aria-label={`Écouter ${v.target}`} onClick={() => speak(v.target)}>
                      <Sym>volume_up</Sym>
                    </button>
                  </div>
                  <span className="muted">{v.ref}</span>
                </div>
              ))}
            </div>

            <div className="exercise-section">
              <p className="eyebrow">Exercice pratique</p>
              <p className="exercise-question">{lesson.exercise.question}</p>
              <textarea 
                className="exercise-input" 
                placeholder="Tape ta réponse ici..."
                value={userAnswer}
                onChange={(e) => setUserAnswer(e.target.value)}
              />
              
              {feedback.text && (
                <div className={`feedback-box ${feedback.isCorrect === true ? "correct" : feedback.isCorrect === false ? "incorrect" : "neutral"}`}>
                  <Sym>{feedback.isCorrect === true ? "check_circle" : feedback.isCorrect === false ? "error" : "info"}</Sym>
                  <p>{feedback.text}</p>
                </div>
              )}

              <div className="exercise-actions">
                <Btn onClick={checkWithAI} disabled={isChecking || !userAnswer.trim()}>
                  {isChecking ? "Vérification..." : "Vérifier avec l'IA"}
                </Btn>
                <Btn kind="secondary" onClick={() => { void generateLesson(); }}>
                  <Sym>refresh</Sym> Autre leçon
                </Btn>
              </div>
            </div>
          </div>

          <div className="lesson-actions">
            <Btn kind="primary" onClick={completeLesson}>Terminer et valider</Btn>
          </div>
        </div>
      ) : null}
    </div>
  );
}