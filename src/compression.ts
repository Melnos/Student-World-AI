export interface CompressedResult {
  blob: Blob;
  originalSize: number;
  compressedSize: number;
  ratioPercent: number;
}

export async function compressFile(file: File): Promise<CompressedResult> {
  if (typeof CompressionStream === "undefined") {
    return {
      blob: file,
      originalSize: file.size,
      compressedSize: file.size,
      ratioPercent: 0,
    };
  }
  const stream = file.stream().pipeThrough(new CompressionStream("gzip"));
  const compressedBlob = await new Response(stream).blob();
  const ratioPercent =
    file.size > 0
      ? Math.max(0, Math.round((1 - compressedBlob.size / file.size) * 100))
      : 0;
  return {
    blob: compressedBlob,
    originalSize: file.size,
    compressedSize: compressedBlob.size,
    ratioPercent,
  };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
}
