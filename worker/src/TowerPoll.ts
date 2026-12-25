import { DurableObject } from "cloudflare:workers";
import { TorreErrore, annulla, cambiaVoto, chiudiPrima, chiusuraEffettiva, creaTorre, nickname, scadenzaDati, segnala, statoDi, vista, vota } from "./torriCore.ts";
import type { Contesto, Creazione, TorreData } from "./torriCore.ts";
import { cryptoBytes } from "./security.ts";
import { ENDPOINT_AMMESSO, inviaPush, leggiChiave } from "./webpush.ts";

export interface TorriEnv { TORRI: DurableObjectNamespace<TowerPoll>; /** Segreto: chiave privata VAPID in formato JWK (JSON). Senza, le notifiche push sono spente. */ VAPID_PRIVATE?: string }
/** Quante notifiche si inviano per ogni allarme (il piano gratuito concede 50 chiamate esterne per invocazione) e quante iscrizioni al massimo per torre. */
export const PUSH_LOTTO = 40, PUSH_MAX = 1000;
interface Sub { dev: string; e: string; p: string; a: string }
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff" } });
export const sha = async (s: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const STATUS: Record<string, number> = { NON_TROVATA: 404, CHIUSA: 409, GIA_VOTATO: 409, CAMBIO_SCADUTO: 409, PIENA: 429, NON_AUTORE: 403, TARDI: 409 };

/**
 * Una torre degli utenti = un Durable Object (SQLite). Tiene i dati in una riga JSON; la chiusura e la cancellazione sono allarmi.
 * Rotte interne (le inoltra `index.ts`): create, view, vote, nick, cancel, close, report, og.
 */
export class TowerPoll extends DurableObject<TorriEnv> {
  private d: TorreData | null = null;
  private subs: Sub[] = []; private og: string | null = null; private origin = "";
  constructor(ctx: DurableObjectState, env: TorriEnv) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)");
      const get = (k: string) => { const r = ctx.storage.sql.exec("SELECT v FROM kv WHERE k = ?", k).toArray()[0]; return r ? (r.v as string) : null; };
      const row = get("torre"); if (row) this.d = JSON.parse(row) as TorreData;
      this.subs = JSON.parse(get("subs") ?? "[]") as Sub[]; this.og = get("og"); this.origin = get("origin") ?? "";   // iscrizioni, immagine e indirizzo stanno in righe a parte: la riga principale resta piccola
    });
  }
  private put(k: string, v: string) { this.ctx.storage.sql.exec("INSERT OR REPLACE INTO kv (k, v) VALUES (?, ?)", k, v); }
  private save() { if (this.d) this.ctx.storage.sql.exec("INSERT OR REPLACE INTO kv (k, v) VALUES ('torre', ?)", JSON.stringify(this.d)); }
  private async riarma() {
    if (!this.d) return; const now = Date.now(), st = statoDi(this.d, now);
    const daInviare = st === "chiusa" && !this.d.pushFine && this.subs.length > 0;
    const quando = st === "aperta" ? chiusuraEffettiva(this.d) : this.d.annullata ? now + 1000 : daInviare ? now + 1500 : scadenzaDati(this.d);
    await this.ctx.storage.setAlarm(Math.max(quando, now + 1000));
  }
  /** Invia un lotto di notifiche (al massimo PUSH_LOTTO per allarme, per restare nei limiti gratuiti) e segna a che punto si è. */
  private async inviaLotto() {
    const d = this.d!, jwk = leggiChiave(this.env.VAPID_PRIVATE), start = d.pushPos ?? 0;
    if (!jwk || start >= this.subs.length) { d.pushFine = true; return; }
    const lotto = this.subs.slice(start, start + PUSH_LOTTO), msg = JSON.stringify({ t: "La torre è chiusa!", b: "Scopri com'è finita: tocca per vedere i risultati.", u: `/t/${d.id}` });
    await Promise.all(lotto.map((x) => inviaPush({ endpoint: x.e, p256dh: x.p, auth: x.a }, msg, jwk, this.origin || "https://giu-dalla-torre.workers.dev").catch(() => 0)));
    d.pushPos = start + lotto.length; if (d.pushPos >= this.subs.length) d.pushFine = true;
  }
  override async alarm() {
    if (!this.d) return; const d = this.d, now = Date.now();
    if (d.annullata || now >= scadenzaDati(d)) { await this.ctx.storage.deleteAll(); this.d = null; return; }
    if (statoDi(d, now) === "chiusa" && !d.pushFine) { await this.inviaLotto(); this.save(); }
    await this.riarma();
  }
  override async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url), op = url.pathname.slice(1), now = Date.now();
    try {
      if (op === "create") {
        if (this.d) return json({ error: "ESISTE" }, 409);
        const b = await request.json() as { id: string; admin: string; origin?: string; creazione: Creazione; ctx: { nomi: string[]; carte: string[] } };
        const nomi = new Set(b.ctx.nomi), carte = new Set(b.ctx.carte), ctx: Contesto = { cartaValida: (x) => carte.has(x), nomi };
        this.d = creaTorre(b.creazione, ctx, b.id, await sha(b.admin), now); this.save(); this.origin = /^https:\/\/[\w.-]+$/.test(b.origin ?? "") ? b.origin! : ""; if (this.origin) this.put("origin", this.origin); await this.riarma();
        return json({ ok: true, chiude: this.d.chiude, eta: this.d.eta });
      }
      if (!this.d) return json({ error: "NON_TROVATA" }, 404);
      const d = this.d, b = (request.method === "POST" ? await request.json().catch(() => ({})) : {}) as Record<string, unknown>;
      const dv = String(b.dev ?? url.searchParams.get("d") ?? ""), dev = dv.length >= 8 ? await sha(dv) : undefined;
      const ad = String(b.admin ?? url.searchParams.get("a") ?? ""), adm = ad.length >= 16 ? (await sha(ad)) === d.adminHash : false;
      if (op === "view") return json(vista(d, now, dev, adm));
      if (op === "og") {
        if (request.method === "GET") { if (!this.og || statoDi(d, now) === "annullata" || statoDi(d, now) === "nascosta") return new Response("not found", { status: 404 }); const bin = Uint8Array.from(atob(this.og), (c) => c.charCodeAt(0)); return new Response(bin, { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=600" } }); }
        if (!adm) throw new TorreErrore("NON_AUTORE"); const img = String(b.img ?? ""); if (!/^[A-Za-z0-9+/=]+$/.test(img) || img.length > 330_000) throw new TorreErrore("NON_AMMESSO"); this.og = img; this.put("og", img); d.og = "1"; this.save(); return json({ ok: true });
      }
      if (op === "vote") { if (!dev) throw new TorreErrore("VOTO"); if (adm) throw new TorreErrore("NON_AMMESSO"); if (b.cambia === true) cambiaVoto(d, dev, Number(b.pos), now); else vota(d, dev, Number(b.pos), now, b.nick === undefined ? undefined : String(b.nick)); this.save(); return json({ ok: true }); }
      if (op === "nick") { if (!dev) throw new TorreErrore("VOTO"); const n = nickname(d, dev, String(b.nick ?? "")); this.save(); return json({ ok: true, nick: n }); }
      if (op === "push") {
        if (!dev) throw new TorreErrore("VOTO"); if (!leggiChiave(this.env.VAPID_PRIVATE)) throw new TorreErrore("NON_AMMESSO"); if (statoDi(d, now) !== "aperta") throw new TorreErrore("CHIUSA");
        const sub = b.sub as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | undefined, e = String(sub?.endpoint ?? ""), p = String(sub?.keys?.p256dh ?? ""), a = String(sub?.keys?.auth ?? "");
        if (!ENDPOINT_AMMESSO.test(e) || e.length > 600 || !/^[\w-]{80,100}$/.test(p) || !/^[\w-]{16,30}$/.test(a)) throw new TorreErrore("NON_AMMESSO");
        const i = this.subs.findIndex((x) => x.dev === dev);
        if (i < 0 && this.subs.length >= PUSH_MAX) throw new TorreErrore("PIENA");
        const nuova = { dev, e, p, a }; if (i >= 0) this.subs[i] = nuova; else this.subs.push(nuova);
        this.put("subs", JSON.stringify(this.subs)); await this.riarma(); return json({ ok: true });
      }
      if (op === "cancel") { annulla(d, adm, now); this.save(); await this.riarma(); return json({ ok: true }); }
      if (op === "close") { chiudiPrima(d, adm, String(b.motivo ?? ""), String(b.conferma ?? ""), now); this.save(); await this.riarma(); return json({ ok: true }); }
      if (op === "report") { if (!dev) throw new TorreErrore("VOTO"); segnala(d, dev); this.save(); return json({ ok: true }); }
      return json({ error: "NON_TROVATA" }, 404);
    } catch (e) {
      if (e instanceof TorreErrore) return json({ error: e.codice }, STATUS[e.codice] ?? 400);
      throw e;
    }
  }
}
export function nuovoId(): string { const A = "abcdefghjkmnpqrstuvwxyz23456789"; let o = ""; while (o.length < 8) for (const b of cryptoBytes(16)) if (b < 248 && o.length < 8) o += A[b % A.length]; return o; }
