// Stockage des fichiers dans le navigateur (IndexedDB). En production, ce rôle revient au stockage serveur.
const DB_NAME = "student-world-ai-files";
const STORE = "blobs";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => { request.result.createObjectStore(STORE); };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const request = work(db.transaction(STORE, mode).objectStore(STORE));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
export async function putBlob(key: string, blob: Blob): Promise<void> { await run("readwrite", (s) => s.put(blob, key)); }
export async function getBlob(key: string): Promise<Blob | undefined> { return (await run("readonly", (s) => s.get(key))) as Blob | undefined; }
export async function removeBlob(key: string): Promise<void> { try { await run("readwrite", (s) => s.delete(key)); } catch { /* ignoré */ } }
export async function hasBlob(key: string): Promise<boolean> { try { return (await getBlob(key)) !== undefined; } catch { return false; } }

export async function gzip(file: Blob): Promise<Blob | null> {
  if (typeof CompressionStream === "undefined") return null;
  return new Response(file.stream().pipeThrough(new CompressionStream("gzip"))).blob();
}
export async function gunzip(file: Blob): Promise<Blob> {
  return new Response(file.stream().pipeThrough(new DecompressionStream("gzip"))).blob();
}
export function saveBlob(name: string, blob: Blob): void {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
export function sizeLabel(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / 1048576).toFixed(1)} Mo`;
}
