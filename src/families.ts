// Familles de filières : large, extensible, avec une option « Autre ».
export const FAMILIES = [
  "Informatique, numérique et technologies",
  "Ingénierie et sciences industrielles",
  "Électronique, électrotechnique et automatisation",
  "Médecine et sciences de la santé",
  "Pharmacie et sciences pharmaceutiques",
  "Sciences infirmières et professions paramédicales",
  "Sciences biologiques et biotechnologies",
  "Sciences fondamentales et mathématiques",
  "Physique et chimie",
  "Droit et sciences juridiques",
  "Sciences politiques et relations internationales",
  "Économie et sciences économiques",
  "Gestion et management",
  "Comptabilité, finance et audit",
  "Commerce, marketing et entrepreneuriat",
  "Agronomie et sciences agricoles",
  "Environnement et développement durable",
  "Architecture et urbanisme",
  "Bâtiment et travaux publics",
  "Sciences de l’éducation et pédagogie",
  "Lettres, langues et linguistique",
  "Sciences humaines et sociales",
  "Psychologie et sociologie",
  "Communication et journalisme",
  "Arts, design et audiovisuel",
  "Tourisme, hôtellerie et restauration",
  "Transport et logistique",
  "Sciences vétérinaires et élevage",
  "Géographie et aménagement du territoire",
  "Autres disciplines et formations spécialisées",
  "Autre",
];

// Suggestions de spécialités (l'étudiant peut toujours saisir la sienne).
export const SPECIALTIES: Record<string, string[]> = {
  "Informatique, numérique et technologies": ["Génie logiciel", "Réseaux et télécommunications", "Cybersécurité", "Science des données", "Intelligence artificielle", "Systèmes embarqués"],
  "Ingénierie et sciences industrielles": ["Génie mécanique", "Génie industriel", "Génie civil", "Maintenance industrielle", "Énergétique"],
  "Électronique, électrotechnique et automatisation": ["Électronique", "Électrotechnique", "Automatisme et robotique", "Informatique industrielle"],
  "Médecine et sciences de la santé": ["Médecine générale", "Chirurgie", "Santé publique", "Biologie médicale"],
  "Droit et sciences juridiques": ["Droit privé", "Droit public", "Droit des affaires", "Droit international"],
  "Gestion et management": ["Management", "Ressources humaines", "Gestion de projet", "Entrepreneuriat"],
  "Arts, design et audiovisuel": ["Design graphique", "Cinéma et audiovisuel", "Arts plastiques", "Musique"],
  "Lettres, langues et linguistique": ["Langues étrangères", "Traduction", "Littérature", "Linguistique"],
};

export function countryNames(language: "en" | "fr" = "fr"): string[] {
  try {
    const names = new Intl.DisplayNames([language], { type: "region" });
    const out = new Set<string>();
    for (let a = 65; a <= 90; a++) {
      for (let b = 65; b <= 90; b++) {
        const code = String.fromCharCode(a, b);
        const label = names.of(code);
        if (label && label !== code) out.add(label);
      }
    }
    return Array.from(out).sort((x, y) => x.localeCompare(y, language));
  } catch {
    return [];
  }
}
