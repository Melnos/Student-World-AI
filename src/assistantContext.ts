import type { Account, LibraryItem, Shared } from "./accounts";
import { BUILTIN_CATEGORIES } from "./Library";
import type { AppData, PageId } from "./types";

export type AssistantAction = {
  id: string;
  kind: "library" | "study" | "offer" | "page";
  title: string;
  subtitle: string;
  page: PageId;
  context?: string;
  label: string;
};

export type SiteContextResult = {
  contextPrompt: string;
  matchedActions: AssistantAction[];
  directReply?: string;
};

const norm = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const STOP_WORDS = new Set([
  "le", "la", "les", "un", "une", "des", "du", "de", "d", "l",
  "et", "ou", "en", "au", "aux", "dans", "sur", "pour", "par", "avec", "sans", "chez",
  "je", "tu", "il", "elle", "on", "nous", "vous", "ils", "elles",
  "mon", "ma", "mes", "ton", "ta", "tes", "son", "sa", "ses", "notre", "votre", "leur",
  "ce", "cet", "cette", "ces", "qui", "que", "quoi", "dont",
  "est", "sont", "suis", "es", "avoir", "ai", "as", "a", "peux", "peut", "veux", "voudrais",
  "trouve", "trouver", "cherche", "chercher", "montre", "voir", "donne", "site", "bibliotheque",
  "the", "and", "for", "with", "find", "show", "library", "from", "about", "what", "how",
  "quel", "quelle", "quels", "quelles", "estce", "y", "t", "plus", "tout", "tous", "truc", "chose", "document", "docs", "fichier",
  "disponible", "disponibles", "liste", "lister", "affiche", "afficher",
]);

function tokenize(query: string): string[] {
  return Array.from(
    new Set(
      norm(query)
        .split(/[^a-z0-9]+/)
        .filter((token) => token.length >= 2 && !STOP_WORDS.has(token)),
    ),
  );
}

function scoreText(text: string, tokens: string[]): number {
  if (!tokens.length) return 0;
  const normalized = norm(text);
  let score = 0;
  for (const token of tokens) {
    if (normalized.includes(token)) {
      score += token.length >= 5 ? 3 : 2;
    }
  }
  return score;
}

function formatDateShort(iso?: string): string {
  if (!iso) return "";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso.slice(0, 10);
  return parsed.toISOString().slice(0, 10);
}

export function buildSiteContext(
  account: Account,
  shared: Shared,
  data: AppData,
  query: string,
): SiteContextResult {
  const tokens = tokenize(query);
  const nQuery = norm(query).trim();
  const libTotal = shared.library?.length ?? 0;

  // Instant 0-token greetings / thanks
  if (/^(bonjour|bonsoir|salut|coucou|hello|hi|hey|yo|merci(\s+beaucoup|\s+bien)?|ok|d'accord|super|parfait|au revoir|bye)[\s!.?]*$/.test(nQuery)) {
    const firstName = account.name.split(" ")[0] || "toi";
    const isThanks = /^merci|^ok|^d'accord|^super|^parfait/.test(nQuery);
    const isBye = /^au revoir|^bye/.test(nQuery);
    const text = isBye
      ? `À bientôt ${firstName} ! Bon courage dans tes révisions.`
      : isThanks
        ? `Avec plaisir ${firstName} ! Dis-moi si tu cherches un document ou si tu veux réviser un cours.`
        : `Salut ${firstName} ! Que veux-tu faire ? Je peux chercher dans la bibliothèque (${libTotal} doc${libTotal > 1 ? "s" : ""}), vérifier tes échéances ou t’aider sur un cours.`;
    return { contextPrompt: "", matchedActions: [], directReply: text };
  }

  const mentionsLibrary = /biblio|cours|livre|pdf|doc|resume|fiche|exercice|examen|memoire|these|note|trouv|cherch|etud|qcm|library/.test(nQuery);
  const mentionsOffers = /offre|bourse|stage|emploi|concours|candidat|deadline|echeance|opportunit|scholarship|intern/.test(nQuery);
  const mentionsSchedule = /calendrier|semaine|planning|emploi|revis|examen|controle|rdv|date|demain|bientot|echeance|schedule/.test(nQuery);
  const mentionsWorkspace = /espace|projet|fichier|groupe|entraide|communaut|message/.test(nQuery);

  const allCategories = [...BUILTIN_CATEGORIES, ...(shared.categories ?? [])];
  const categoryNameById = new Map<string, string>();
  for (const cat of allCategories) {
    categoryNameById.set(cat.id, cat.name);
  }

  // Score library items only when relevant or tokens match
  const scoredLibrary = (shared.library ?? []).map((item: LibraryItem) => {
    const catName = categoryNameById.get(item.categoryId) ?? "";
    const haystack = [item.title, item.subject, item.author, item.description, item.fileName, item.depositorName, catName, item.year].join(" ");
    return {
      item,
      catName,
      score: scoreText(haystack, tokens),
    };
  });

  const matchingLibrary = scoredLibrary
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || b.item.depositedAt.localeCompare(a.item.depositedAt));

  const recentLibrary = [...scoredLibrary].sort((a, b) => b.item.depositedAt.localeCompare(a.item.depositedAt));
  const needsLibrary = mentionsLibrary || matchingLibrary.length > 0;
  const selectedLibrary = needsLibrary
    ? (matchingLibrary.length ? [...matchingLibrary, ...recentLibrary.filter((r) => !matchingLibrary.some((m) => m.item.id === r.item.id))] : recentLibrary).slice(0, 10)
    : [];

  // Build clickable UI shortcut actions
  const matchedActions: AssistantAction[] = [];
  if (matchingLibrary.length) {
    for (const entry of matchingLibrary.slice(0, 3)) {
      matchedActions.push({
        id: `lib-${entry.item.id}`,
        kind: "library",
        title: entry.item.title,
        subtitle: [entry.catName, entry.item.subject || entry.item.depositorName, formatDateShort(entry.item.depositedAt)].filter(Boolean).join(" · "),
        page: "bibliotheque",
        label: "Ouvrir",
      });
      matchedActions.push({
        id: `study-${entry.item.id}`,
        kind: "study",
        title: `Étudier : ${entry.item.title}`,
        subtitle: "Résumé, fiches et QCM",
        page: "suivi-etudes",
        context: `lib:${entry.item.id}`,
        label: "QCM",
      });
    }
  } else if (mentionsLibrary) {
    matchedActions.push({
      id: "page-library",
      kind: "page",
      title: `Bibliothèque (${libTotal} doc${libTotal > 1 ? "s" : ""})`,
      subtitle: "Parcourir ou déposer un document",
      page: "bibliotheque",
      label: "Ouvrir",
    });
  }

  // Instant 0-token direct reply for simple "what is in the library" requests
  const isSimpleLibraryListing =
    mentionsLibrary &&
    !mentionsOffers &&
    !mentionsSchedule &&
    !/expliqu|resum|redig|corrig|lettre|plan|compar|calcul|pourquoi|comment|qcm/.test(nQuery) &&
    (nQuery.includes("bibliotheque") || /quels? (docs?|documents?|cours|livres?|fichiers?)/.test(nQuery));

  if (isSimpleLibraryListing && !tokens.length) {
    const top = recentLibrary.slice(0, 8);
    if (!top.length) {
      return {
        contextPrompt: "",
        matchedActions,
        directReply: "La bibliothèque est encore vide pour le moment. Tu peux y déposer ton premier cours ou livre depuis l’onglet Bibliothèque.",
      };
    }
    const listText = top
      .map((entry) => `- **${entry.item.title}**${entry.catName ? ` (${entry.catName})` : ""}${entry.item.subject ? ` · ${entry.item.subject}` : ""}`)
      .join("\n");
    return {
      contextPrompt: "",
      matchedActions: top.slice(0, 3).map((entry) => ({
        id: `lib-${entry.item.id}`,
        kind: "library" as const,
        title: entry.item.title,
        subtitle: [entry.catName, entry.item.depositorName].filter(Boolean).join(" · "),
        page: "bibliotheque" as const,
        label: "Ouvrir",
      })),
      directReply: `Voici ${top.length} document${top.length > 1 ? "s" : ""} disponible${top.length > 1 ? "s" : ""} dans la bibliothèque (${libTotal} au total) :\n\n${listText}`,
    };
  }

  // Only include other sections when relevant to slash prompt token cost!
  const offers = mentionsOffers
    ? [
        ...(shared.offers ?? []).filter((o) => o.status === "Validée").map((o) => ({
          id: o.id, title: o.title, org: o.organizer, kind: o.kind, field: o.field, country: o.country, deadline: o.deadline,
        })),
        ...(data.verifiedOpportunities ?? []).map((o) => ({
          id: o.id, title: o.title, org: o.organizer, kind: o.kind || "Opportunité", field: o.field, country: o.country, deadline: o.deadline,
        })),
      ]
    : [];

  const scoredOffers = offers
    .map((offer) => ({
      offer,
      score: scoreText(`${offer.title} ${offer.org} ${offer.kind} ${offer.field} ${offer.country}`, tokens),
    }))
    .sort((a, b) => b.score - a.score || a.offer.deadline.localeCompare(b.offer.deadline));

  const selectedOffers = scoredOffers.slice(0, 6);
  if (mentionsOffers) {
    const matchedOffers = scoredOffers.filter((entry) => entry.score > 0).slice(0, 2);
    if (matchedOffers.length) {
      for (const { offer } of matchedOffers) {
        matchedActions.push({
          id: `offer-${offer.id}`,
          kind: "offer",
          title: offer.title,
          subtitle: [offer.kind, offer.org, offer.deadline && `Éch. ${offer.deadline}`].filter(Boolean).join(" · "),
          page: "opportunites",
          label: "Voir",
        });
      }
    } else {
      matchedActions.push({
        id: "page-offers",
        kind: "page",
        title: "Opportunités vérifiées",
        subtitle: `${offers.length} offre(s) disponible(s)`,
        page: "opportunites",
        label: "Ouvrir",
      });
    }
  }

  if (mentionsSchedule && matchedActions.length < 4) {
    matchedActions.push({
      id: "page-study",
      kind: "study",
      title: "Suivi d’études & planning",
      subtitle: "Matières, examens et révisions",
      page: "suivi-etudes",
      label: "Ouvrir",
    });
  }

  // Ultra-lean prompt when question is purely general (saves ~95% input tokens!)
  const hasAnySiteContext = needsLibrary || mentionsOffers || mentionsSchedule || mentionsWorkspace;
  if (!hasAnySiteContext) {
    const profileNote = [account.name.split(" ")[0], account.student?.field].filter(Boolean).join(", ");
    return {
      contextPrompt: profileNote ? `[Étudiant: ${profileNote} · Réponds de façon concise]` : "",
      matchedActions: [],
    };
  }

  const lines: string[] = [
    "[CONTEXTE STUDENT WORLD AI]",
    `Étudiant: ${account.name}${account.student?.field ? ` (${account.student.field})` : ""}`,
  ];

  if (needsLibrary) {
    lines.push(`Bibliothèque (${libTotal} doc${libTotal > 1 ? "s" : ""}):`);
    if (!libTotal) {
      lines.push("- Vide");
    } else {
      for (const entry of selectedLibrary) {
        const i = entry.item;
        const meta = [entry.catName, i.subject, i.author !== "Auteur inconnu" ? i.author : "", i.year].filter(Boolean).join(", ");
        lines.push(`- ${i.title}${meta ? ` (${meta})` : ""}`);
      }
    }
  }

  if (mentionsOffers) {
    lines.push(`Offres (${offers.length}):`);
    for (const { offer } of selectedOffers) {
      lines.push(`- ${offer.title} (${offer.kind}, ${offer.org}${offer.deadline ? `, ${offer.deadline}` : ""})`);
    }
    const apps = (data.applications ?? []).slice(0, 4);
    if (apps.length) {
      lines.push(`Candidatures (${data.applications.length}): ${apps.map((a) => `${a.title} [${a.status}]`).join("; ")}`);
    }
  }

  if (mentionsSchedule) {
    const calendar = (data.calendarEntries ?? []).slice().sort((a, b) => a.date.localeCompare(b.date)).slice(0, 6);
    const schedule = (data.studySchedule ?? []).slice(0, 6);
    if (calendar.length || schedule.length) {
      lines.push("Planning:");
      for (const ev of calendar) lines.push(`- ${ev.date}: ${ev.title}`);
      for (const item of schedule) lines.push(`- ${item.dayOrDate} [${item.kind}] ${item.subject}: ${item.topic} (${item.mastery})`);
    }
  }

  if (mentionsWorkspace) {
    const projects = (shared.projects ?? []).filter((p) => p.visibility === "Public" || p.ownerId === account.id).slice(0, 4);
    const posts = (shared.posts ?? []).filter((p) => !p.closed).slice(0, 3);
    if (projects.length) lines.push(`Projets: ${projects.map((p) => `${p.name} (${p.files.length}f)`).join(", ")}`);
    if (posts.length) lines.push(`Entraide: ${posts.map((p) => p.title).join(" | ")}`);
  }

  lines.push("Réponds de façon concise à partir de ces données réelles sans inventer.");

  const rawPrompt = lines.join("\n");
  const contextPrompt = rawPrompt.length > 2200 ? `${rawPrompt.slice(0, 2180)}…` : rawPrompt;

  return {
    contextPrompt,
    matchedActions: matchedActions.slice(0, 4),
  };
}
