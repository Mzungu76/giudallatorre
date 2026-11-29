// Applica al repository un «pacchetto» creato dallo strumento Crea mazzo (artefatto di Claude, pulsante «Invia per la pubblicazione»).
// Uso: node tools/espansioni/applica-pacchetto.mjs percorso/pacchetto.json
// Scrive le carte nuove/sostituite in public/espansioni/<id>/cNN.webp, inserisce o aggiorna il mazzo in public/espansioni/catalogo.json (versione + 1)
// e unisce i tipi/temi nuovi in public/espansioni/vocabolario-extra.json. Poi: npm test, commit, push.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const R = (p) => resolve(root, p), J = (p) => JSON.parse(readFileSync(R(p), "utf8"));

export function applica(pk, base = root) {
  const P = (p) => resolve(base, p), JJ = (p) => JSON.parse(readFileSync(P(p), "utf8"));
  if (!pk || pk.formato !== "giu-dalla-torre-pacchetto") throw new Error("Non è un pacchetto di Crea mazzo.");
  const m = pk.voce; if (!m || !/^[a-z0-9]{2,12}$/.test(m.id)) throw new Error("Identificativo del mazzo non valido.");
  const out = { carte: 0, extra: 0 };
  for (const c of pk.carte || []) {
    const mm = /^data:image\/webp;base64,(.+)$/.exec(c.img || ""); if (!mm || !(c.n >= 1 && c.n <= (m.carte || 99))) throw new Error(`Carta ${c.n}: immagine non valida.`);
    const f = P(`public/espansioni/${m.id}/c${String(c.n).padStart(2, "0")}.webp`); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, Buffer.from(mm[1], "base64")); out.carte++;
  }
  const cat = JJ("public/espansioni/catalogo.json"), i = cat.mazzi.findIndex((x) => x.id === m.id);
  if (i >= 0) cat.mazzi[i] = m; else cat.mazzi.unshift(m);
  cat.versione += 1; cat.aggiornato = new Date().toISOString().slice(0, 10);
  writeFileSync(P("public/espansioni/catalogo.json"), JSON.stringify(cat, null, 1));
  const ex = JJ("public/espansioni/vocabolario-extra.json");
  for (const kind of ["tipi", "temi"]) for (const v of (pk.extra && pk.extra[kind]) || []) if (v.id && !ex[kind].some((y) => y.id === v.id)) { ex[kind].push({ id: v.id, def: v.def }); out.extra++; }
  writeFileSync(P("public/espansioni/vocabolario-extra.json"), JSON.stringify(ex, null, 1) + "\n");
  return { id: m.id, nome: m.nome, ...out, versione: cat.versione };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const f = process.argv[2]; if (!f) { console.error("Uso: node tools/espansioni/applica-pacchetto.mjs pacchetto.json"); process.exit(1); }
  const r = applica(JSON.parse(readFileSync(f, "utf8")));
  console.log(`Mazzo «${r.nome}» (${r.id}): ${r.carte} carte scritte, ${r.extra} tipi/temi nuovi, catalogo versione ${r.versione}.`);
}
