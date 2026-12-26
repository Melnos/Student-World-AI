import type { AppData, PageId } from "./types";
import { Sym } from "./ui";

export default function LangueHub({ 
  data, 
  updateData, 
  navigate 
}: { 
  data: AppData; 
  updateData: (update: (current: AppData) => AppData) => void;
  navigate: (page: PageId) => void 
}) {
  const langues = [
    { code: "en", nom: "Anglais", drapeau: "🇬🇧", niveaux: ["Débutant", "Intermédiaire", "Avancé"] },
    { code: "ja", nom: "Japonais", drapeau: "🇯🇵", niveaux: ["Débutant", "Intermédiaire", "Avancé"] },
    { code: "it", nom: "Italien", drapeau: "🇮🇹", niveaux: ["Débutant", "Intermédiaire", "Avancé"] },
    { code: "de", nom: "Allemand", drapeau: "🇩🇪", niveaux: ["Débutant", "Intermédiaire", "Avancé"] },
    { code: "es", nom: "Espagnol", drapeau: "🇪🇸", niveaux: ["Débutant", "Intermédiaire", "Avancé"] },
    { code: "fr", nom: "Français", drapeau: "🇫🇷", niveaux: ["Débutant", "Intermédiaire", "Avancé"] },
    { code: "zh", nom: "Chinois", drapeau: "🇨🇳", niveaux: ["Débutant", "Intermédiaire", "Avancé"] },
    { code: "ar", nom: "Arabe", drapeau: "🇸🇦", niveaux: ["Débutant", "Intermédiaire", "Avancé"] },
  ];

  const languesReference = [
    { code: "fr", nom: "Français", drapeau: "🇫🇷" },
    { code: "en", nom: "Anglais", drapeau: "🇬🇧" },
  ];

  const { referenceLanguage, targetLanguage, progress } = data.languageLearning;

  const setReferenceLanguage = (code: string) => {
    updateData(prev => ({
      ...prev,
      languageLearning: { ...prev.languageLearning, referenceLanguage: code }
    }));
  };

  const selectedLevelFor = (code: string) =>
    progress.find((p) => p.languageCode === code)?.level ?? "Débutant";

  const selectLevel = (code: string, level: string) => {
    updateData((prev) => {
      const existing = prev.languageLearning.progress.find((p) => p.languageCode === code);
      const nextProgress = existing
        ? prev.languageLearning.progress.map((p) => (p.languageCode === code ? { ...p, level } : p))
        : [...prev.languageLearning.progress, { languageCode: code, level, lessonsCompleted: 0, totalLessons: 10, lastPracticed: new Date().toISOString() }];
      return {
        ...prev,
        languageLearning: { ...prev.languageLearning, targetLanguage: code, progress: nextProgress },
      };
    });
  };

  const startLearning = (code: string, level?: string) => {
    updateData((prev) => {
      const existing = prev.languageLearning.progress.find((p) => p.languageCode === code);
      const chosenLevel = level ?? existing?.level ?? "Débutant";
      const nextProgress = existing
        ? prev.languageLearning.progress.map((p) => (p.languageCode === code ? { ...p, level: chosenLevel } : p))
        : [...prev.languageLearning.progress, { languageCode: code, level: chosenLevel, lessonsCompleted: 0, totalLessons: 10, lastPracticed: new Date().toISOString() }];
      return {
        ...prev,
        languageLearning: { ...prev.languageLearning, targetLanguage: code, progress: nextProgress },
      };
    });
    navigate("lecon-langue");
  };

  return (
    <div className="langue-hub">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Student World AI · Langues</p>
          <h1>Apprendre une nouvelle langue</h1>
          <p className="page-description">Choisis la langue que tu veux apprendre et ta langue de référence pour commencer tes leçons.</p>
        </div>
      </div>

      <section className="card langue-selector">
        <p className="eyebrow">Ma langue de référence</p>
        <div className="langue-grid">
          {languesReference.map((l) => (
            <button 
              key={l.code} 
              type="button" 
              className={`langue-chip ${referenceLanguage === l.code ? "on" : ""}`}
              onClick={() => setReferenceLanguage(l.code)}
            >
              <span>{l.drapeau}</span> {l.nom}
              {referenceLanguage === l.code && <Sym>check_circle</Sym>}
            </button>
          ))}
        </div>
      </section>

      <section className="card langues-liste">
        <div className="section-title-row">
          <div>
            <p className="eyebrow">Langues disponibles</p>
            <h2>Disponibles aujourd’hui</h2>
          </div>
        </div>
        <div className="langue-grid">
          {langues.map((l) => (
            <article key={l.code} className={`langue-card ${targetLanguage === l.code ? "active-learning" : ""}`}>
              <div className="langue-header">
                <span className="langue-drapeau">{l.drapeau}</span>
                <div>
                  <strong>{l.nom}</strong>
                  <p className="muted">{l.niveaux.length} niveaux disponibles</p>
                </div>
                <button 
                  type="button" 
                  className="langue-start" 
                  onClick={() => startLearning(l.code)}
                >
                  {targetLanguage === l.code ? "Continuer" : "Commencer"}
                </button>
              </div>
              <div className="langue-niveaux">
                {l.niveaux.map((niveau) => (
                  <button
                    key={niveau}
                    type="button"
                    className={`niveau-chip ${selectedLevelFor(l.code) === niveau ? "on" : ""}`}
                    onClick={() => selectLevel(l.code, niveau)}
                  >
                    {niveau}
                  </button>
                ))}
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="card langue-progression">
        <p className="eyebrow">Ta progression</p>
        <h2>Bienvenue sur l’espace langues</h2>
        {progress.length > 0 ? (
          <div className="progress-list">
            {progress.map((p) => {
              const pct = p.totalLessons > 0 ? Math.min(100, Math.round((p.lessonsCompleted / p.totalLessons) * 100)) : 0;
              return (
                <div key={p.languageCode} className="progress-item">
                  <div className="progress-info">
                    <strong>{langues.find((l) => l.code === p.languageCode)?.nom ?? p.languageCode}</strong>
                    <span>{p.level}</span>
                  </div>
                  <div className="progress-bar-bg">
                    <div className="progress-bar-fill" style={{ width: `${pct}%` }}></div>
                  </div>
                  <p className="muted">{p.lessonsCompleted} / {p.totalLessons} leçons terminées</p>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="muted">Sélectionne une langue ci-dessus pour commencer à suivre tes leçons et ta progression.</p>
        )}
      </section>
    </div>
  );
}