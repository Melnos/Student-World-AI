import type { PageId } from "./types";
export default function LangueHub({ navigate }: { navigate: (page: PageId) => void }) {
  const langues = [
    { code: "en", nom: "Anglais", drapeau: "🇬🇧", niveaux: ["Débutant", "Intermédiaire", "Avancé"] },
    { code: "ja", nom: "Japonais", drapeau: "🇯🇵", niveaux: ["Débutant", "Intermédiaire", "Avancé"] },
    { code: "it", nom: "Italien", drapeau: "🇮🇹", niveaux: ["Débutant", "Intermédiaire", "Avancé"] },
    { code: "de", nom: "Allemand", drapeau: "🇩🇪", niveaux: ["Débutant", "Intermédiaire", "Avancé"] },
    { code: "es", nom: "Espagnol", drapeau: "🇪🇸", niveaux: ["Débutant", "Intermédiaire", "Avancé"] },
    { code: "fr", nom: "Français", drapeau: "🇫🇷", niveaux: ["Débutant", "Intermédiaire", "Avancé"] },
  ];

  const languesApprentissage = [
    { code: "fr", nom: "Français" },
    { code: "en", nom: "Anglais" },
  ];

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
        <p className="eyebrow">Langue de référence</p>
        <div className="langue-grid">
          {languesApprentissage.map((l) => (
            <button key={l.code} type="button" className="langue-chip">
              <span>{l.code === "fr" ? "🇫🇷" : "🇬🇧"}</span> {l.nom}
            </button>
          ))}
        </div>
      </section>

      <section className="card langues-liste">
        <div className="section-title-row">
          <div><p className="eyebrow">Langues disponibles</p><h2>Disponibles aujourd’hui</h2></div>
        </div>
        <div className="langue-grid">
          {langues.map((l) => (
            <article key={l.code} className="langue-card">
              <div className="langue-header">
                <span className="langue-drapeau">{l.drapeau}</span>
                <div>
                  <strong>{l.nom}</strong>
                  <p className="muted">{l.niveaux.length} niveaux disponibles</p>
                </div>
                          <button type="button" className="langue-start" onClick={() => navigate("apprentissage-langues" as any)}>Commencer</button>
              </div>
              <div className="langue-niveaux">
                {l.niveaux.map((niveau) => (
                  <button key={niveau} type="button" className="niveau-chip">{niveau}</button>
                ))}
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="card langue-progression">
        <p className="eyebrow">Ta progression</p>
        <h2>Bienvenue sur l’espace langues</h2>
        <p className="muted">Sélectionne une langue ci-dessus pour commencer à suivre tes leçons et ta progression.</p>
      </section>
    </div>
  );
}