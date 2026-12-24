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

  const generateLesson = async () => {
    if (!targetLanguage) return;
    setIsLoadingLesson(true);
    setFeedback({ text: "", isCorrect: null });
    setUserAnswer("");
    try {
      const prompt = `Tu es un tuteur de langue intelligent connecté à Google. 
      Génère une leçon de langue interactive en utilisant des exemples authentiques que l'on pourrait trouver sur le web (actualités, réseaux sociaux, culture).
      
      Langue à apprendre : ${languages[targetLanguage] || targetLanguage}
      Langue de référence : ${languages[referenceLanguage] || referenceLanguage}
      Niveau : Débutant/Intermédiaire
      
      Format JSON attendu (SANS TEXTE AUTOUR) :
      {
        "title": "Titre de la leçon (ex: Les expressions courantes à Tokyo)",
        "content": "Une petite anecdote ou un fait culturel trouvé via Google sur cette langue.",
        "vocab": [{"target": "mot original", "ref": "traduction"}],
        "exercise": {"question": "Une question de traduction basée sur un contexte réel"}
      }`;

      const result = await askAssistant([{ role: "user", content: prompt }]);
      const jsonStr = result.reply.substring(result.reply.indexOf("{"), result.reply.lastIndexOf("}") + 1);
      const generated = JSON.parse(jsonStr);
      setLesson({ ...generated, id: Date.now() });
    } catch (error) {
      console.error("Erreur génération leçon:", error);
      setLesson({
        id: 1,
        title: "Salutations",
        content: "Apprends les bases.",
        vocab: [{ target: "Hello", ref: "Bonjour" }],
        exercise: { question: "Comment dit-on Bonjour ?" }
      });
    } finally {
      setIsLoadingLesson(false);
    }
  };

  useEffect(() => {
    generateLesson();
  }, [targetLanguage]);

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

  const speak = (text: string) => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = targetLanguage === "en" ? "en-US" : targetLanguage === "fr" ? "fr-FR" : targetLanguage;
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
      const existing = prev.languageLearning.progress.find(p => p.languageCode === targetLanguage);
      const newProgress = existing 
        ? prev.languageLearning.progress.map(p => p.languageCode === targetLanguage ? { ...p, lessonsCompleted: Math.min(p.lessonsCompleted + 1, p.totalLessons) } : p)
        : [...prev.languageLearning.progress, { languageCode: targetLanguage, level: "Débutant", lessonsCompleted: 1, totalLessons: 10, lastPracticed: new Date().toISOString() }];
      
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
        <button className="text-button" onClick={() => navigate("apprentissage-langues")}>
          <Sym>arrow_back</Sym> Retour au Hub
        </button>
        <h1>Apprendre le {languages[currentTarget] || currentTarget}</h1>
        <p className="page-description">Langue de référence : {languages[currentReference] || currentReference}</p>
      </div>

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
                    <button className="icon-button small" onClick={() => speak(v.target)}>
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
                <Btn kind="secondary" onClick={generateLesson}>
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