import { askAssistant } from "./assistant";
import { extractAssistantFiles } from "./assistantFiles";
import { backendRequest } from "./backendApi";
import { getBlob } from "./blobs";
import { firebaseAuth } from "./firebase";
import type {
  StudyCourseKit,
  StudyFlashcard,
  StudyGraphEdge,
  StudyGraphNode,
  StudyLabStage,
  StudyQuizQuestion,
  StudyScheduleItem,
  StudyTableData,
} from "./types";

type ScheduleAnalysisResult = {
  items: Omit<StudyScheduleItem, "id" | "mastery" | "reminderEnabled" | "createdAt">[];
  advice: string;
};

function extractJsonBlock(raw: string): unknown {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced?.[1]?.trim() || trimmed;
  const firstBrace = candidate.indexOf("{");
  const lastBrace = candidate.lastIndexOf("}");
  const slice = firstBrace >= 0 && lastBrace > firstBrace ? candidate.slice(firstBrace, lastBrace + 1) : candidate;
  return JSON.parse(slice);
}

export type StudyFocus = "full" | "summary" | "quiz";

export type StudyImagePayload = {
  base64: string;
  mimeType: string;
};

type StudyPackRequest = {
  mode: "course" | "schedule";
  title: string;
  subject: string;
  content: string;
  language: "fr" | "en";
  instructions?: string;
  focus?: StudyFocus;
  imageBase64?: string;
  imageMimeType?: string;
  images?: StudyImagePayload[];
};

function createTimeoutController(ms: number): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(new DOMException("Timeout", "AbortError")), ms);
  return {
    signal: controller.signal,
    cleanup: () => window.clearTimeout(timer),
  };
}

async function callStudyPackEndpoint<T>(payload: StudyPackRequest): Promise<T> {
  const baseUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim().replace(/\/+$/, "");
  const hasImage = Boolean(payload.imageBase64 || (payload.images && payload.images.length > 0));
  const { signal, cleanup } = createTimeoutController(90000);

  try {
    if (baseUrl) {
      if (!firebaseAuth?.currentUser) {
        throw new Error(
          payload.language === "fr"
            ? "Votre session a expiré. Reconnectez-vous pour générer le résumé."
            : "Your session expired. Please sign in again.",
        );
      }
      try {
        const res = await backendRequest<{ result: T }>("/api/ai/study-pack", payload, { signal });
        if (res && typeof res === "object" && "result" in res && res.result) return res.result;
        throw new Error(
          payload.language === "fr"
            ? "Le serveur a renvoyé une réponse vide. Réessaie."
            : "Server returned an empty response. Please retry.",
        );
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError" || /timeout|abort/i.test(err instanceof Error ? err.message : String(err))) {
          throw new Error(
            payload.language === "fr"
              ? "L’analyse de l’IA a pris un peu de temps. Réessaie avec une photo un peu plus légère ou un cours plus court."
              : "Generation timed out. Try a smaller image or shorter course.",
          );
        }
        // Only fall back to /api/ai/chat for text-only if the route isn't available on an older backend
        const msg = err instanceof Error ? err.message : "";
        const canFallbackToChat = !hasImage && (msg.includes("404") || msg.toLowerCase().includes("not found"));
        if (!canFallbackToChat) throw err;
      }
    } else {
      const response = await fetch("/api/ai/study-pack", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal,
      });
      const contentType = response.headers.get("content-type") || "";
      if (response.ok && contentType.includes("application/json")) {
        const json = (await response.json()) as { result?: T; error?: string };
        if (json?.result) return json.result;
        throw new Error(
          json?.error ||
            (payload.language === "fr"
              ? "Le serveur n’a renvoyé aucun résultat. Réessaie."
              : "No result returned by server."),
        );
      }
      if (contentType.includes("application/json")) {
        const errBody = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(
          errBody.error ||
            (payload.language === "fr"
              ? "Impossible de générer ce cours pour le moment."
              : "Unable to generate this course right now."),
        );
      }
      if (hasImage) {
        throw new Error(
          payload.language === "fr"
            ? "L’analyse photo nécessite une connexion active au serveur IA. Réessaie dans un instant."
            : "Photo analysis requires an active AI server connection.",
        );
      }
    }
  } catch (err) {
    if ((err as { name?: string })?.name === "AbortError") {
      throw new Error(
        payload.language === "fr"
          ? "La génération a pris trop de temps. Réessaie ou réduis le nombre de fichiers."
          : "Generation timed out. Please retry with fewer files.",
      );
    }
    throw err;
  } finally {
    cleanup();
  }

  // Last-resort text-only fallback via /api/ai/chat
  const focusHint =
    payload.focus === "summary"
      ? "Priorité : un résumé très clair, 5 points clés et 1 tableau récapitulatif (garde quiz/flashcards courts)."
      : payload.focus === "quiz"
        ? "Priorité : un résumé concis + 6 questions QCM précises + 5 flashcards."
        : "Produis un kit complet (résumé, 5 points clés, 1-2 tableaux, schéma 5-7 nœuds, labo, 5 flashcards, 5 QCM).";
  const prompt =
    payload.mode === "course"
      ? [
          `Réponds STRICTEMENT en JSON valide sans texte autour (langue: ${payload.language}).`,
          `Matière : ${payload.subject || "Générale"}. Titre : ${payload.title || "Cours"}.`,
          focusHint,
          payload.instructions ? `Consignes de l'étudiant : ${payload.instructions}` : "",
          `Format JSON : {"summary":"...","keyTakeaways":["..."],"tables":[{"title":"...","headers":["..."],"rows":[["..."]]}],"graph":{"title":"...","nodes":[{"id":"c1","label":"...","summary":"...","formula":"...","group":"..."}],"edges":[{"from":"c1","to":"c2","relation":"..."}]},"interactiveLab":{"title":"...","subtitle":"...","stages":[{"title":"...","description":"...","equationOrRule":"..."}],"parameter":{"name":"...","unit":"...","min":0,"max":100,"step":5,"defaultValue":50,"effect":"..."}},"flashcards":[{"id":"f1","front":"...","back":"..."}],"quiz":[{"id":"q1","question":"...","options":["...","...","...","..."],"correctIndex":0,"explanation":"..."}]}.`,
          `Contenu du cours :\n${payload.content.slice(0, 12500)}`,
        ]
          .filter(Boolean)
          .join("\n")
      : [
          `Réponds STRICTEMENT en JSON valide sans texte autour (langue: ${payload.language}).`,
          `Programme (${payload.title || "Semaine"}) : extrais chaque cours, contrôle, examen, TD/TP ou révision.`,
          `Format JSON : {"items":[{"subject":"...","topic":"...","dayOrDate":"YYYY-MM-DD ou jour/heure","kind":"Cours|Contrôle|Examen|TD / TP|Révision","notes":"..."}],"advice":"..."}.`,
          `Contenu :\n${payload.content.slice(0, 11500)}`,
        ].join("\n");

  const reply = await askAssistant([{ role: "user", content: prompt }]);
  return extractJsonBlock(reply.reply) as T;
}

function sanitizeCourseKit(raw: unknown, title: string, subject: string): StudyCourseKit {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const summary =
    typeof obj.summary === "string" && obj.summary.trim()
      ? obj.summary.trim()
      : `Synthèse structurée pour ${title || "ce cours"} (${subject || "Général"}).`;

  const keyTakeaways = Array.isArray(obj.keyTakeaways)
    ? obj.keyTakeaways.filter((x): x is string => typeof x === "string" && x.trim().length > 0).slice(0, 8)
    : [];

  const tables: StudyTableData[] = Array.isArray(obj.tables)
    ? obj.tables
        .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === "object"))
        .map((t, idx) => ({
          title: typeof t.title === "string" && t.title.trim() ? t.title.trim() : `Tableau ${idx + 1}`,
          headers: Array.isArray(t.headers) ? t.headers.map((h) => String(h ?? "")).filter(Boolean) : ["Concept", "Détail"],
          rows: Array.isArray(t.rows)
            ? t.rows.filter(Array.isArray).map((r) => r.map((c) => String(c ?? "")))
            : [],
        }))
        .filter((t) => t.headers.length > 0 && t.rows.length > 0)
    : [];

  const rawGraph = obj.graph && typeof obj.graph === "object" ? (obj.graph as Record<string, unknown>) : {};
  const nodes: StudyGraphNode[] = Array.isArray(rawGraph.nodes)
    ? rawGraph.nodes
        .filter((n): n is Record<string, unknown> => Boolean(n && typeof n === "object"))
        .map((n, idx) => ({
          id: typeof n.id === "string" && n.id.trim() ? n.id.trim() : `n${idx + 1}`,
          label: typeof n.label === "string" && n.label.trim() ? n.label.trim() : `Concept ${idx + 1}`,
          summary: typeof n.summary === "string" ? n.summary.trim() : "",
          ...(typeof n.formula === "string" && n.formula.trim() ? { formula: n.formula.trim() } : {}),
          ...(typeof n.group === "string" && n.group.trim() ? { group: n.group.trim() } : {}),
        }))
        .slice(0, 8)
    : [];
  const nodeIds = new Set(nodes.map((n) => n.id));
  const edges: StudyGraphEdge[] = Array.isArray(rawGraph.edges)
    ? rawGraph.edges
        .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === "object"))
        .map((e) => ({
          from: String(e.from ?? ""),
          to: String(e.to ?? ""),
          relation: typeof e.relation === "string" ? e.relation.trim() : "relie",
        }))
        .filter((e) => nodeIds.has(e.from) && nodeIds.has(e.to) && e.from !== e.to)
    : [];

  const rawLab = obj.interactiveLab && typeof obj.interactiveLab === "object" ? (obj.interactiveLab as Record<string, unknown>) : {};
  const stages: StudyLabStage[] = Array.isArray(rawLab.stages)
    ? rawLab.stages
        .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === "object"))
        .map((s, idx) => ({
          title: typeof s.title === "string" && s.title.trim() ? s.title.trim() : `Étape ${idx + 1}`,
          description: typeof s.description === "string" ? s.description.trim() : "",
          equationOrRule: typeof s.equationOrRule === "string" ? s.equationOrRule.trim() : "",
        }))
        .slice(0, 5)
    : [];

  const rawParam = rawLab.parameter && typeof rawLab.parameter === "object" ? (rawLab.parameter as Record<string, unknown>) : null;
  const minVal = rawParam && typeof rawParam.min === "number" && Number.isFinite(rawParam.min) ? rawParam.min : 0;
  const maxVal = rawParam && typeof rawParam.max === "number" && Number.isFinite(rawParam.max) && rawParam.max > minVal ? rawParam.max : minVal + 100;
  const parameter = rawParam
    ? {
        name: typeof rawParam.name === "string" && rawParam.name.trim() ? rawParam.name.trim() : "Intensité de maîtrise",
        unit: typeof rawParam.unit === "string" ? rawParam.unit.trim() : "%",
        min: minVal,
        max: maxVal,
        step: typeof rawParam.step === "number" && rawParam.step > 0 ? rawParam.step : Math.max(1, Math.round((maxVal - minVal) / 10)),
        defaultValue:
          typeof rawParam.defaultValue === "number" && rawParam.defaultValue >= minVal && rawParam.defaultValue <= maxVal
            ? rawParam.defaultValue
            : Math.round((minVal + maxVal) / 2),
        effect: typeof rawParam.effect === "string" ? rawParam.effect.trim() : "Observe comment le système réagit selon ce paramètre.",
      }
    : undefined;

  const flashcards: StudyFlashcard[] = Array.isArray(obj.flashcards)
    ? obj.flashcards
        .filter((f): f is Record<string, unknown> => Boolean(f && typeof f === "object"))
        .map((f, idx) => ({
          id: typeof f.id === "string" && f.id.trim() ? f.id.trim() : `fc-${idx + 1}`,
          front: typeof f.front === "string" ? f.front.trim() : "",
          back: typeof f.back === "string" ? f.back.trim() : "",
        }))
        .filter((f) => f.front && f.back)
        .slice(0, 10)
    : [];

  const quiz: StudyQuizQuestion[] = Array.isArray(obj.quiz)
    ? obj.quiz
        .filter((q): q is Record<string, unknown> => Boolean(q && typeof q === "object"))
        .map((q, idx) => {
          const opts = Array.isArray(q.options) ? q.options.map((o) => String(o ?? "").trim()).filter(Boolean).slice(0, 4) : [];
          const correctIndex =
            typeof q.correctIndex === "number" && Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex < opts.length
              ? q.correctIndex
              : 0;
          return {
            id: typeof q.id === "string" && q.id.trim() ? q.id.trim() : `q-${idx + 1}`,
            question: typeof q.question === "string" ? q.question.trim() : "",
            options: opts,
            correctIndex,
            explanation: typeof q.explanation === "string" && q.explanation.trim() ? q.explanation.trim() : "Relis ce passage dans le résumé du cours.",
          };
        })
        .filter((q) => q.question && q.options.length >= 2)
        .slice(0, 10)
    : [];

  return {
    summary,
    keyTakeaways,
    tables,
    graph: {
      title: typeof rawGraph.title === "string" && rawGraph.title.trim() ? rawGraph.title.trim() : `Schéma conceptuel · ${title || subject}`,
      nodes,
      edges,
    },
    interactiveLab: {
      title: typeof rawLab.title === "string" && rawLab.title.trim() ? rawLab.title.trim() : "Manipulateur interactif",
      subtitle: typeof rawLab.subtitle === "string" ? rawLab.subtitle.trim() : "Explore étape par étape les mécanismes du cours.",
      stages,
      ...(parameter ? { parameter } : {}),
    },
    flashcards,
    quiz,
  };
}

export async function generateCourseKit(input: {
  title: string;
  subject: string;
  content: string;
  language: "fr" | "en";
  instructions?: string;
  focus?: StudyFocus;
  imageBase64?: string;
  imageMimeType?: string;
  images?: StudyImagePayload[];
}): Promise<StudyCourseKit> {
  const cleanImages = (input.images ?? []).slice(0, 4).filter((img) => img.base64 && img.mimeType);
  const firstImage =
    cleanImages[0] ??
    (input.imageBase64 && input.imageMimeType
      ? { base64: input.imageBase64, mimeType: input.imageMimeType }
      : undefined);
  const cleanInstructions = input.instructions?.trim().slice(0, 1500);
  // Fold instructions directly into content as well so older deployed backends still follow them
  const combinedContent = [
    cleanInstructions ? `Consignes de l'étudiant : ${cleanInstructions}` : "",
    input.content.trim(),
  ]
    .filter(Boolean)
    .join("\n\n")
    .slice(0, 22000);

  const raw = await callStudyPackEndpoint<unknown>({
    mode: "course",
    title: input.title,
    subject: input.subject,
    content: combinedContent,
    language: input.language,
    ...(cleanInstructions ? { instructions: cleanInstructions } : {}),
    ...(input.focus ? { focus: input.focus } : {}),
    ...(firstImage ? { imageBase64: firstImage.base64, imageMimeType: firstImage.mimeType } : {}),
    ...(cleanImages.length ? { images: cleanImages } : {}),
  });
  return sanitizeCourseKit(raw, input.title, input.subject);
}

const VALID_KINDS = new Set(["Cours", "Contrôle", "Examen", "TD / TP", "Révision"]);

export async function analyzeWeeklySchedule(input: {
  title: string;
  content: string;
  language: "fr" | "en";
  imageBase64?: string;
  imageMimeType?: string;
  images?: StudyImagePayload[];
}): Promise<ScheduleAnalysisResult> {
  const cleanImages = (input.images ?? []).slice(0, 4).filter((img) => img.base64 && img.mimeType);
  const firstImage =
    cleanImages[0] ??
    (input.imageBase64 && input.imageMimeType
      ? { base64: input.imageBase64, mimeType: input.imageMimeType }
      : undefined);
  const raw = await callStudyPackEndpoint<Record<string, unknown>>({
    mode: "schedule",
    title: input.title,
    subject: "Programme",
    content: input.content,
    language: input.language,
    ...(firstImage ? { imageBase64: firstImage.base64, imageMimeType: firstImage.mimeType } : {}),
    ...(cleanImages.length ? { images: cleanImages } : {}),
  });
  const rawItems = Array.isArray(raw?.items) ? raw.items : [];
  const items = rawItems
    .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === "object"))
    .map((entry) => {
      const kindStr = String(entry.kind ?? "Cours").trim();
      const kind = (VALID_KINDS.has(kindStr) ? kindStr : "Cours") as StudyScheduleItem["kind"];
      return {
        subject: typeof entry.subject === "string" && entry.subject.trim() ? entry.subject.trim() : "Matière",
        topic: typeof entry.topic === "string" && entry.topic.trim() ? entry.topic.trim() : "Séance de révision",
        dayOrDate: typeof entry.dayOrDate === "string" && entry.dayOrDate.trim() ? entry.dayOrDate.trim() : "Cette semaine",
        kind,
        ...(typeof entry.notes === "string" && entry.notes.trim() ? { notes: entry.notes.trim() } : {}),
      };
    })
    .slice(0, 20);
  const advice = typeof raw?.advice === "string" ? raw.advice.trim() : "";
  return { items, advice };
}

export type CompressedStudyPhoto = {
  name: string;
  previewUrl: string;
  base64: string;
  mimeType: string;
};

export async function compressStudyImage(file: File): Promise<CompressedStudyPhoto> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Sélectionne une image (JPG, PNG ou WebP).");
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Impossible de lire cette photo."));
      el.src = objectUrl;
    });
    const maxDim = 1024;
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round((img.width || 800) * scale));
    const height = Math.max(1, Math.round((img.height || 600) * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Impossible de préparer la photo.");
    ctx.drawImage(img, 0, 0, width, height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.78);
    const base64 = dataUrl.split(",")[1] || "";

    // Compact thumbnail preview for local storage (keeps quota light)
    const thumbScale = Math.min(1, 220 / Math.max(width, height));
    const thumbCanvas = document.createElement("canvas");
    thumbCanvas.width = Math.max(1, Math.round(width * thumbScale));
    thumbCanvas.height = Math.max(1, Math.round(height * thumbScale));
    const thumbCtx = thumbCanvas.getContext("2d");
    if (thumbCtx) thumbCtx.drawImage(canvas, 0, 0, thumbCanvas.width, thumbCanvas.height);
    const previewUrl = thumbCtx ? thumbCanvas.toDataURL("image/jpeg", 0.65) : dataUrl;

    return { name: file.name, previewUrl, base64, mimeType: "image/jpeg" };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function renderScannedPdfPage(file: File): Promise<CompressedStudyPhoto | null> {
  try {
    const pdfjs = await import("pdfjs-dist");
    const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    const loadingTask = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
    const pdf = await loadingTask.promise;
    try {
      const page = await pdf.getPage(1);
      const viewport = page.getViewport({ scale: 1.5 });
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      await page.render({ canvas, canvasContext: ctx, viewport }).promise;
      const dataUrl = canvas.toDataURL("image/jpeg", 0.84);
      const base64 = dataUrl.split(",")[1] || "";
      const thumbScale = Math.min(1, 360 / Math.max(canvas.width, canvas.height));
      const thumbCanvas = document.createElement("canvas");
      thumbCanvas.width = Math.max(1, Math.round(canvas.width * thumbScale));
      thumbCanvas.height = Math.max(1, Math.round(canvas.height * thumbScale));
      thumbCanvas.getContext("2d")?.drawImage(canvas, 0, 0, thumbCanvas.width, thumbCanvas.height);
      return {
        name: `${file.name} (p.1)`,
        previewUrl: thumbCanvas.toDataURL("image/jpeg", 0.72),
        base64,
        mimeType: "image/jpeg",
      };
    } finally {
      await loadingTask.destroy();
    }
  } catch {
    return null;
  }
}

export async function extractStudyFile(file: File): Promise<{ name: string; content: string }> {
  const [extracted] = await extractAssistantFiles([file]);
  if (!extracted) throw new Error("Impossible d’extraire le contenu de ce document.");
  return { name: extracted.name, content: extracted.content };
}

const SUPPORTED_STUDY_EXT = /\.(txt|md|pdf|docx|png|jpe?g|webp|gif)$/i;

export async function extractStudyFiles(inputFiles: FileList | File[]): Promise<{
  label: string;
  text: string;
  photo: CompressedStudyPhoto | null;
  photos: CompressedStudyPhoto[];
  files: { name: string; text: string }[];
  fileCount: number;
  skippedCount: number;
}> {
  const all = Array.from(inputFiles).filter((f) => f.size > 0 && !f.name.startsWith("."));
  if (!all.length) throw new Error("Aucun fichier exploitable trouvé dans cette sélection.");

  const supported = all.filter((f) => f.type.startsWith("image/") || SUPPORTED_STUDY_EXT.test(f.name));
  const skippedCount = all.length - supported.length;
  if (!supported.length) {
    throw new Error("Choisis des fichiers PDF, DOCX, TXT, MD ou des photos (JPG/PNG/WebP).");
  }

  const chosen = supported.slice(0, 8);
  const textParts: string[] = [];
  const extractedFiles: { name: string; text: string }[] = [];
  const photos: CompressedStudyPhoto[] = [];
  const processedNames: string[] = [];

  for (const file of chosen) {
    if (file.type.startsWith("image/") || /\.(png|jpe?g|webp|gif)$/i.test(file.name)) {
      if (photos.length < 4) {
        const photo = await compressStudyImage(file);
        photos.push(photo);
        processedNames.push(file.name);
      }
      continue;
    }

    try {
      const [extracted] = await extractAssistantFiles([file]);
      if (extracted?.content.trim()) {
        const trimmed = extracted.content.trim();
        textParts.push(`=== ${file.name} ===\n${trimmed}`);
        extractedFiles.push({ name: file.name, text: trimmed });
        processedNames.push(file.name);
      }
    } catch {
      if (file.name.toLowerCase().endsWith(".pdf") && photos.length < 4) {
        const scannedPhoto = await renderScannedPdfPage(file);
        if (scannedPhoto) {
          photos.push(scannedPhoto);
          processedNames.push(file.name);
          continue;
        }
      }
    }
  }

  if (!textParts.length && !photos.length) {
    throw new Error("Impossible d’extraire du texte ou une image lisible depuis ces fichiers.");
  }

  const combinedText = textParts.join("\n\n").slice(0, 18000);
  const firstWithRel = chosen[0] as File & { webkitRelativePath?: string };
  const folderName = firstWithRel?.webkitRelativePath?.includes("/")
    ? firstWithRel.webkitRelativePath.split("/")[0]
    : "";
  const label = folderName
    ? `${folderName} (${processedNames.length} fichier${processedNames.length > 1 ? "s" : ""})`
    : processedNames.length > 1
      ? `${processedNames[0]?.replace(/\.[^.]+$/, "")} (+${processedNames.length - 1})`
      : (processedNames[0]?.replace(/\.[^.]+$/, "") || "Dossier de cours");

  return {
    label,
    text: combinedText,
    photo: photos[0] ?? null,
    photos,
    files: extractedFiles,
    fileCount: processedNames.length,
    skippedCount: skippedCount + Math.max(0, supported.length - chosen.length),
  };
}

export async function extractLibraryDocumentText(documentId: string, fileName: string, fallbackDescription: string): Promise<string> {
  let blob: Blob | null = null;
  try {
    const { url } = await backendRequest<{ url: string }>(`/api/library/${encodeURIComponent(documentId)}/download-url`);
    const res = await fetch(url);
    if (res.ok) blob = await res.blob();
  } catch {
    blob = (await getBlob(`savedlib:${documentId}`)) ?? (await getBlob(`lib:${documentId}`)) ?? null;
  }

  if (blob) {
    const lower = fileName.toLowerCase();
    const ext = lower.endsWith(".pdf") || blob.type.includes("pdf")
      ? "pdf"
      : lower.endsWith(".docx")
        ? "docx"
        : lower.endsWith(".md")
          ? "md"
          : "txt";
    const safeFileName = lower.endsWith(`.${ext}`) ? fileName : `${fileName}.${ext}`;
    try {
      const file = new File([blob], safeFileName, { type: blob.type || "text/plain" });
      const [extracted] = await extractAssistantFiles([file]);
      if (extracted?.content.trim()) return extracted.content;
    } catch {
      // Fall back to description if unreadable binary (e.g. scanned PDF/image)
    }
  }

  if (fallbackDescription.trim().length >= 15) {
    return `Document de la bibliothèque : ${fileName}\nDescription : ${fallbackDescription}`;
  }
  throw new Error(`Impossible de lire le texte automatique de « ${fileName} » (format binaire ou hors ligne). Tu peux coller les points clés du cours manuellement.`);
}
