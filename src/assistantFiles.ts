export type AssistantAttachment = { name: string; content: string; size: number };

export const MAX_ASSISTANT_FILES_SIZE = 10 * 1024 * 1024;
export const MAX_ASSISTANT_FILES = 3;
export const MAX_EXTRACTED_TEXT = 10000;

export async function extractAssistantFiles(files: File[]): Promise<AssistantAttachment[]> {
  if (files.length > MAX_ASSISTANT_FILES) throw new Error(`Tu peux joindre jusqu’à ${MAX_ASSISTANT_FILES} fichiers à la fois.`);
  if (files.reduce((size, file) => size + file.size, 0) > MAX_ASSISTANT_FILES_SIZE) {
    throw new Error("La taille totale des fichiers ne peut pas dépasser 10 Mo.");
  }

  const attachments: AssistantAttachment[] = [];
  let remainingText = MAX_EXTRACTED_TEXT;
  for (const file of files) {
    if (file.size === 0) throw new Error(`« ${file.name} » est vide.`);
    const extension = file.name.split(".").pop()?.toLowerCase();
    let content: string;

    if (extension === "txt" || extension === "md") {
      content = await file.text();
    } else if (extension === "docx") {
      const mammoth = await import("mammoth");
      const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
      content = result.value;
    } else if (extension === "pdf") {
      const pdfjs = await import("pdfjs-dist");
      const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
      pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
      const loadingTask = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
      const pdf = await loadingTask.promise;
      try {
        const pages: string[] = [];
        let extractedLength = 0;
        const pageLimit = Math.min(pdf.numPages, 100);
        for (let pageNumber = 1; pageNumber <= pageLimit; pageNumber++) {
          const page = await pdf.getPage(pageNumber);
          const text = await page.getTextContent();
          const pageText = text.items.map((item) => ("str" in item ? item.str : "")).join(" ");
          pages.push(pageText);
          extractedLength += pageText.length;
          if (extractedLength >= MAX_EXTRACTED_TEXT) break;
        }
        content = pages.join("\n");
        if (pdf.numPages > pageLimit) content += "\n[Le document dépasse la limite d’analyse de 100 pages.]";
      } finally {
        await loadingTask.destroy();
      }
    } else {
      throw new Error(`« ${file.name} » n’est pas pris en charge. Choisis un fichier TXT, MD, PDF ou DOCX.`);
    }

    content = content.trim();
    if (!content) throw new Error(`Aucun texte exploitable n’a été trouvé dans « ${file.name} ».`);
    if (remainingText <= 0) throw new Error(`Le texte extrait dépasse la limite d’analyse de ${MAX_EXTRACTED_TEXT.toLocaleString("fr-FR")} caractères.`);
    if (content.length > remainingText) {
      const marker = "\n[Texte tronqué pour l’analyse.]";
      content = remainingText > marker.length
        ? `${content.slice(0, remainingText - marker.length)}${marker}`
        : content.slice(0, remainingText);
    }
    remainingText -= content.length;
    attachments.push({ name: file.name, content, size: file.size });
  }
  return attachments;
}
