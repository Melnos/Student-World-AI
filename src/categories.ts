export type StudyFamily = { id: string; name: string; specialties: string[] };

export const OTHER_FAMILY = "Autres disciplines et formations spécialisées";

export const studyFamilies: StudyFamily[] = [
  { id: "numerique", name: "Informatique, numérique et technologies", specialties: ["Génie logiciel", "Réseaux et télécoms", "Cybersécurité", "Data science et IA", "Systèmes d’information"] },
  { id: "ingenierie", name: "Ingénierie et sciences industrielles", specialties: ["Génie mécanique", "Génie civil", "Génie industriel", "Énergétique", "Maintenance industrielle"] },
  { id: "electro", name: "Électronique, électrotechnique et automatisation", specialties: ["Électronique", "Électrotechnique", "Automatisme", "Robotique", "Énergies renouvelables"] },
  { id: "medecine", name: "Médecine et sciences de la santé", specialties: ["Médecine générale", "Chirurgie dentaire", "Santé publique", "Biologie médicale", "Radiologie"] },
  { id: "pharmacie", name: "Pharmacie et sciences pharmaceutiques", specialties: ["Pharmacie d’officine", "Industrie pharmaceutique", "Pharmacologie", "Toxicologie"] },
  { id: "infirmier", name: "Sciences infirmières et professions paramédicales", specialties: ["Soins infirmiers", "Sage-femme", "Kinésithérapie", "Nutrition et diététique", "Imagerie médicale"] },
  { id: "biologie", name: "Sciences biologiques et biotechnologies", specialties: ["Biologie cellulaire", "Microbiologie", "Biotechnologies", "Génétique", "Biochimie"] },
  { id: "fondamentales", name: "Sciences fondamentales et mathématiques", specialties: ["Mathématiques", "Statistiques", "Mathématiques appliquées", "Informatique fondamentale"] },
  { id: "physchim", name: "Physique et chimie", specialties: ["Physique", "Chimie", "Chimie analytique", "Sciences des matériaux"] },
  { id: "droit", name: "Droit et sciences juridiques", specialties: ["Droit privé", "Droit public", "Droit des affaires", "Droit international", "Carrières judiciaires"] },
  { id: "politique", name: "Sciences politiques et relations internationales", specialties: ["Science politique", "Relations internationales", "Diplomatie", "Administration publique"] },
  { id: "economie", name: "Économie et sciences économiques", specialties: ["Économie du développement", "Économétrie", "Économie internationale", "Politiques publiques"] },
  { id: "gestion", name: "Gestion et management", specialties: ["Management", "Ressources humaines", "Gestion de projet", "Administration des entreprises"] },
  { id: "finance", name: "Comptabilité, finance et audit", specialties: ["Comptabilité", "Finance d’entreprise", "Audit et contrôle de gestion", "Banque et assurance"] },
  { id: "commerce", name: "Commerce, marketing et entrepreneuriat", specialties: ["Marketing", "Commerce international", "Entrepreneuriat", "Vente et négociation"] },
  { id: "agro", name: "Agronomie et sciences agricoles", specialties: ["Production végétale", "Agroéconomie", "Agroalimentaire", "Pêche et aquaculture"] },
  { id: "environnement", name: "Environnement et développement durable", specialties: ["Gestion de l’environnement", "Changement climatique", "Eau et assainissement", "Énergies et climat"] },
  { id: "architecture", name: "Architecture et urbanisme", specialties: ["Architecture", "Urbanisme", "Architecture d’intérieur", "Paysagisme"] },
  { id: "btp", name: "Bâtiment et travaux publics", specialties: ["Bâtiment", "Travaux publics", "Géomètre-topographe", "Conduite de chantier"] },
  { id: "education", name: "Sciences de l’éducation et pédagogie", specialties: ["Enseignement primaire", "Enseignement secondaire", "Ingénierie pédagogique", "Éducation spécialisée"] },
  { id: "lettres", name: "Lettres, langues et linguistique", specialties: ["Lettres modernes", "Anglais", "Linguistique", "Traduction et interprétation"] },
  { id: "shs", name: "Sciences humaines et sociales", specialties: ["Histoire", "Philosophie", "Anthropologie", "Travail social"] },
  { id: "psycho", name: "Psychologie et sociologie", specialties: ["Psychologie clinique", "Psychologie du travail", "Sociologie", "Démographie"] },
  { id: "communication", name: "Communication et journalisme", specialties: ["Journalisme", "Communication d’entreprise", "Relations publiques", "Médias numériques"] },
  { id: "arts", name: "Arts, design et audiovisuel", specialties: ["Arts plastiques", "Design graphique", "Cinéma et audiovisuel", "Musique", "Mode"] },
  { id: "tourisme", name: "Tourisme, hôtellerie et restauration", specialties: ["Tourisme", "Hôtellerie", "Restauration", "Événementiel"] },
  { id: "transport", name: "Transport et logistique", specialties: ["Logistique", "Transport maritime", "Gestion de la chaîne d’approvisionnement", "Transit et douane"] },
  { id: "veterinaire", name: "Sciences vétérinaires et élevage", specialties: ["Médecine vétérinaire", "Zootechnie", "Santé animale"] },
  { id: "geographie", name: "Géographie et aménagement du territoire", specialties: ["Géographie", "Aménagement du territoire", "Cartographie et SIG", "Développement local"] },
  { id: "autres", name: OTHER_FAMILY, specialties: [] },
];

export const OTHER_SPECIALTY = "Autre (à préciser)";

export function normalize(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("fr");
}

/** Recherche une famille par son nom ou l'une de ses spécialités. */
export function searchFamilies(query: string): StudyFamily[] {
  const q = normalize(query.trim());
  if (!q) return studyFamilies;
  return studyFamilies.filter((family) => normalize(`${family.name} ${family.specialties.join(" ")}`).includes(q));
}

export function familyByName(name: string): StudyFamily | undefined {
  return studyFamilies.find((family) => family.name === name);
}
