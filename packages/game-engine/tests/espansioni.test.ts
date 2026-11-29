import { describe, expect, it } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { AGE_BANDS, PHRASE_FAMILIES, fullPhrase, parseAge } from "../src/index.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const json = (p: string) => JSON.parse(readFileSync(resolve(root, p), "utf8"));
const cat = json("public/espansioni/catalogo.json") as { versione: number; mazzi: { id: string; cartella: string; carte: number; nomi?: string[]; frasiMegafono: { id: string; testo: string; verbo: string; famiglia: string; eta: string }[]; personaggi: number; frasi: number; anteprima: number; scatola: number[] }[] };

describe("espansioni", () => {
  it("il catalogo ha id univoci e le carte di ogni mazzo esistono", () => {
    expect(Number.isInteger(cat.versione)).toBe(true);
    expect(new Set(cat.mazzi.map((m) => m.id)).size).toBe(cat.mazzi.length);
    for (const m of cat.mazzi) {
      expect(m.carte).toBe(m.personaggi);
      expect(m.anteprima).toBeLessThan(m.carte);
      if (m.nomi) expect(m.nomi).toHaveLength(m.carte);
      for (const n of [...Array(m.carte).keys()].map((i) => i + 1)) expect(existsSync(resolve(root, "public" + m.cartella + "c" + String(n).padStart(2, "0") + ".webp")), `${m.id} c${n}`).toBe(true);
      for (const n of m.scatola) expect(n >= 1 && n <= m.carte).toBe(true);
    }
  });
  it("le frasi di ogni mazzo rispettano le regole del Megafono e il conto del catalogo", () => {
    for (const m of cat.mazzi) {
      const fr = m.frasiMegafono;
      expect(fr).toHaveLength(m.frasi);
      expect(new Set(fr.map((f) => f.id)).size).toBe(fr.length);
      expect(new Set(fr.map((f) => f.testo.toLowerCase())).size).toBe(fr.length);
      for (const f of fr) {
        expect(PHRASE_FAMILIES).toContain(f.famiglia);
        expect(AGE_BANDS).toContain(parseAge(f.eta));
        expect(f.testo.endsWith(".") && f.testo.length <= 80).toBe(true);
        expect(f.verbo).toBe(/^(i più|quelli che)(?=\s)/.test(f.testo) ? "salgono" : "sale");
        expect(/^(i più|quelli che|chi|il più)(?=[\s,])/.test(f.testo)).toBe(true);
        expect(fullPhrase({ verb: f.verbo as "sale", text: f.testo })).toMatch(/^Oggi (sale|salgono) sulla torre /);
      }
    }
  });
});

describe("etichette dei bot nel catalogo (facoltative: senza, i bot giocano le carte come neutre)", () => {
  const voc = json("public/espansioni/vocabolario.json") as { tipi: { id: string }[]; temi: { id: string }[]; ruoli: { id: string }[]; aspetti: { id: string }[]; limiti: { max_tipi: number; max_temi: number; pesi: number[] } };
  type Et = { tipi?: Record<string, number>; temi?: Record<string, number>; ruoli?: string[]; aspetto?: string[] } | null;
  const mazzi = cat.mazzi as unknown as { id: string; carte: number; frasiMegafono: unknown[]; etichette?: { carte?: Et[]; frasi?: Et[] } }[];
  it("le etichette sono allineate a carte e frasi e usano pesi, massimi, ruoli e aspetti ammessi", () => {
    const R = new Set(voc.ruoli.map((r) => r.id)), A = new Set(voc.aspetti.map((a) => a.id));
    for (const m of mazzi) {
      const et = m.etichette; if (!et) continue;
      expect((et.carte ?? []).length, `${m.id}: etichette carte`).toBeLessThanOrEqual(m.carte); expect((et.frasi ?? []).length, `${m.id}: etichette frasi`).toBeLessThanOrEqual(m.frasiMegafono.length);
      for (const e of [...(et.carte ?? []), ...(et.frasi ?? [])]) {
        if (!e) continue;
        for (const w of Object.values({ ...(e.tipi ?? {}), ...(e.temi ?? {}) })) expect(voc.limiti.pesi).toContain(w);
        expect(Object.keys(e.tipi ?? {}).length).toBeLessThanOrEqual(voc.limiti.max_tipi); expect(Object.keys(e.temi ?? {}).length).toBeLessThanOrEqual(voc.limiti.max_temi);
        for (const k of [...Object.keys(e.tipi ?? {}), ...Object.keys(e.temi ?? {})]) expect(k, `tag «${k}»`).toMatch(/^[a-z][a-z_]{1,24}$/);
        for (const r of (e as { ruoli?: string[] }).ruoli ?? []) expect(R.has(r), `ruolo ${r}`).toBe(true);
        for (const a of (e as { aspetto?: string[] }).aspetto ?? []) expect(A.has(a), `aspetto ${a}`).toBe(true);
      }
    }
  });
  it("Summit (personaggi reali): ruolo politico per tutti; l'aspetto solo da capi di vestiario visibili", () => {
    const s = mazzi.find((m) => m.id === "summit")!;
    expect(s.etichette!.carte).toHaveLength(36);
    s.etichette!.carte!.forEach((e, i) => { expect(e!.ruoli, `carta ${i + 1}`).toEqual(["politico"]); for (const a of e!.aspetto ?? []) expect(["completo", "cravatta", "occhiali", "divisa", "abito_elegante"], `carta ${i + 1}: ${a}`).toContain(a); });
  });
  it("il vocabolario pubblico (strumento /crea-mazzo.html) coincide con i file delle etichette; se cambia, rigeneralo con `node tools/espansioni/vocabolario.mjs`", () => {
    const cat2 = json("content/etichette/catalogo.json") as { tipi: { id: string }[]; temi: { id: string }[]; pesi: number[]; max_tipi: number; max_temi: number };
    expect(voc.tipi.map((t) => t.id)).toEqual(cat2.tipi.map((t) => t.id)); expect(voc.temi.map((t) => t.id)).toEqual(cat2.temi.map((t) => t.id));
    expect(voc.limiti).toEqual({ pesi: cat2.pesi, max_tipi: cat2.max_tipi, max_temi: cat2.max_temi });
    expect(voc.ruoli.map((r) => r.id)).toEqual((json("content/etichette/ruoli.json") as { ruoli: { id: string }[] }).ruoli.map((r) => r.id));
    expect(voc.aspetti.map((a) => a.id)).toEqual((json("content/etichette/aspetto.json") as { aspetti: { id: string }[] }).aspetti.map((a) => a.id));
    const html = readFileSync(resolve(root, "public/crea-mazzo.html"), "utf8"), m = /\/\*VOC\*\/([\s\S]*?)\/\*FINE\*\//.exec(html);   // copia nella pagina (per l'uso da file)
    expect(m && JSON.parse(m[1]!), "copia del vocabolario in crea-mazzo.html").toEqual(voc);
  });
  it("tipi e temi aggiunti con lo strumento (vocabolario-extra.json): nomi validi, con definizione, mai doppioni dell'elenco ufficiale", () => {
    const ex = json("public/espansioni/vocabolario-extra.json") as { tipi: { id: string; def: string }[]; temi: { id: string; def: string }[] };
    for (const kind of ["tipi", "temi"] as const) {
      const ufficiali = new Set(voc[kind].map((x) => x.id)), visti = new Set<string>();
      for (const v of ex[kind]) {
        expect(v.id, `nome ${v.id}`).toMatch(/^[a-z][a-z_]{1,24}$/); expect(v.def.length, `definizione di ${v.id}`).toBeGreaterThan(8);
        expect(ufficiali.has(v.id), `${v.id} è già nell'elenco ufficiale`).toBe(false); expect(visti.has(v.id), `${v.id} ripetuto`).toBe(false); visti.add(v.id);
      }
    }
  });
  it("applica-pacchetto: scrive le carte, inserisce il mazzo nel catalogo (versione + 1) e unisce i tipi nuovi", async () => {
    const { mkdtempSync, mkdirSync, writeFileSync, readFileSync: rd, existsSync } = await import("node:fs"), { tmpdir } = await import("node:os");
    const dir = mkdtempSync(resolve(tmpdir(), "pk-")); mkdirSync(resolve(dir, "public/espansioni"), { recursive: true });
    writeFileSync(resolve(dir, "public/espansioni/catalogo.json"), JSON.stringify({ versione: 4, aggiornato: "2026-01-01", mazzi: [{ id: "vecchio", nome: "Vecchio" }] }));
    writeFileSync(resolve(dir, "public/espansioni/vocabolario-extra.json"), JSON.stringify({ nota: "x", tipi: [{ id: "supereroe", def: "definizione lunga abbastanza" }], temi: [] }));
    // @ts-expect-error modulo .mjs senza tipi
    const { applica } = await import("../../../tools/espansioni/applica-pacchetto.mjs");
    const img = "data:image/webp;base64," + Buffer.from("RIFFxxxxWEBP").toString("base64");
    const r = applica({ formato: "giu-dalla-torre-pacchetto", voce: { id: "nuovo1", nome: "Nuovo", carte: 2 }, extra: { tipi: [{ id: "supereroe", def: "ripetuto" }, { id: "cinefilo", def: "Vive di film e di scene a memoria" }], temi: [] }, carte: [{ n: 1, img }, { n: 2, img }] }, dir);
    expect(r).toMatchObject({ id: "nuovo1", carte: 2, extra: 1, versione: 5 });
    expect(existsSync(resolve(dir, "public/espansioni/nuovo1/c02.webp"))).toBe(true);
    const cat = JSON.parse(rd(resolve(dir, "public/espansioni/catalogo.json"), "utf8")); expect(cat.mazzi.map((m: { id: string }) => m.id)).toEqual(["nuovo1", "vecchio"]);
    const ex = JSON.parse(rd(resolve(dir, "public/espansioni/vocabolario-extra.json"), "utf8")); expect(ex.tipi.map((t: { id: string }) => t.id)).toEqual(["supereroe", "cinefilo"]);
    expect(() => applica({ formato: "altro" }, dir)).toThrow();
  });
});
