// Télécharge les photos de l'accueil dans src/assets/landing pour ne plus dépendre d'internet.
// Utilisation : npm run photos
import { mkdir, readFile, writeFile } from "node:fs/promises";

const list = JSON.parse(await readFile(new URL("../src/photo-list.json", import.meta.url), "utf8"));
const dir = new URL("../src/assets/landing/", import.meta.url);
await mkdir(dir, { recursive: true });
let ok = 0;
for (const [i, url] of list.entries()) {
  const name = `photo-${String(i + 1).padStart(2, "0")}.jpg`;
  try {
    const res = await fetch(url, { headers: { "user-agent": "Mozilla/5.0" } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    await writeFile(new URL(name, dir), Buffer.from(await res.arrayBuffer()));
    ok += 1;
    console.log("OK     ", name);
  } catch (error) {
    console.log("ÉCHEC  ", url, String(error));
  }
}
console.log(`${ok}/${list.length} photos téléchargées. Supprime dans src/assets/landing celles qui ne te plaisent pas.`);
