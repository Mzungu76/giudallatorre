import { ts } from "./testi.ts";
import type { TestoKey } from "./testi.ts";

/** Torri degli utenti (docs/TORRI_UTENTE.md): chiamate al server, identità del dispositivo e archivio delle proprie torri. */
export type Eta = 6 | 10 | 14 | 18;
export type Effetto = "cade" | "noncade" | "nulli";
export interface Riga { nick: string; punti: number; ordine: number; tu: boolean; /** Carta votata e voto annullato (assenti o null: in questa torre i voti restano segreti). */ pos?: number | null; annullato?: boolean | null }
export interface Risultati { /** Quanti hanno votato; null se sono pochi (si mostrano solo le percentuali). */ totale: number | null; percento: number[]; cadono: number[]; /** % dei voti andata alle carte che cadono. */ indovinato: number; semplice: boolean; segnalinoCaduta: boolean; classifica: Riga[]; effetto: Effetto | null; posSegnalino: number | null; votoAutore: number; annullati: number }
export interface VistaTorre {
  id: string; stato: "aperta" | "chiusa" | "annullata" | "nascosta"; eta: Eta; chiude: number; creata: number; carte: string[]; /** Null finché i voti sono pochi. */ numVoti: number | null; votato: boolean; semplice: boolean; /** Con Lui!: alla chiusura si vede la carta votata da ognuno. */ palesi?: boolean; hasOg: boolean;
  verbo?: "sale" | "salgono"; frase?: string; posSegnalino?: number | null; mioVoto?: number | null; mioNick?: string | null; /** Fino a quando posso cambiare il mio voto (null: non più). */ cambiaFino?: number | null; autore?: boolean; annullabile?: boolean; chiusaPrima?: boolean; risultati?: Risultati; scadeDati?: number;
}
export interface MiaTorre { id: string; admin: string; creata: number; frase: string }

const LS_DEV = "gdt.dev", LS_MIE = "gdt.torri", LS_ETA = "gdt.etaOk";
function rnd(n: number) { const a = new Uint8Array(n); crypto.getRandomValues(a); return [...a].map((b) => b.toString(16).padStart(2, "0")).join(""); }
/** Identificativo casuale di questo dispositivo (un voto per dispositivo): resta nel browser, il server ne salva solo l'impronta. */
export function dispositivo(): string { try { let d = localStorage.getItem(LS_DEV); if (!d) { d = rnd(16); localStorage.setItem(LS_DEV, d); } return d; } catch { return rnd(16); } }
export function mie(): MiaTorre[] { try { const x = JSON.parse(localStorage.getItem(LS_MIE) ?? "[]") as MiaTorre[]; return Array.isArray(x) ? x : []; } catch { return []; } }
export function salvaMia(m: MiaTorre) { try { localStorage.setItem(LS_MIE, JSON.stringify([m, ...mie().filter((x) => x.id !== m.id)].slice(0, 30))); } catch { /* memoria piena */ } }
export const adminDi = (id: string) => mie().find((m) => m.id === id)?.admin;
/** Fascia d'età già confermata su questo dispositivo (chi ha dichiarato 18 non deve riconfermare 14). */
export const etaConfermata = (): number => { try { return Number(localStorage.getItem(LS_ETA) ?? 0) || 0; } catch { return 0; } };
export const confermaEta = (e: number) => { try { localStorage.setItem(LS_ETA, String(Math.max(e, etaConfermata()))); } catch { /* niente */ } };

export class TorreApiErr extends Error { constructor(public code: string, public status: number) { super(code); } }
async function call<T>(path: string, body?: unknown): Promise<T> {
  let r: Response;
  try { r = await fetch(path, body === undefined ? { cache: "no-store" } : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); } catch { throw new TorreApiErr("NETWORK", 0); }
  const j = (await r.json().catch(() => ({}))) as { error?: string } & T; if (!r.ok) throw new TorreApiErr(j.error ?? "SERVER", r.status); return j;
}
export const erroreTorre = (e: unknown) => { const c = e instanceof TorreApiErr ? e.code : "altro"; return ts((TESTI_ERR.includes(c) ? `tu.err.${c}` : "tu.err.altro") as TestoKey); };
const TESTI_ERR = ["CARTE", "CARTA_NON_VALIDA", "FRASE", "FRASE_VIETATA", "FRASE_ETA", "NOME_PERSONA", "SEGNALINO", "VOTO", "DURATA", "NON_TROVATA", "CHIUSA", "GIA_VOTATO", "CAMBIO_SCADUTO", "NICK", "NICK_RICHIESTO", "NICK_USATO", "NON_AUTORE", "TARDI", "CONFERMA", "NON_AMMESSO", "RATE_LIMIT", "NETWORK", "PIENA"];

export interface NuovaTorre { carte: string[]; frase: string; eta?: number; personaggioPubblico: boolean; segnalino: { pos: number; effetto: Effetto } | null; votoAutore: number; durata: "30m" | "1h" | "3h" | "12h" | "24h" | "3g" | "7g" }
export const creaTorre = (b: NuovaTorre) => call<{ id: string; admin: string; chiude: number; eta: Eta }>("/api/torri", b);
export const vediTorre = (id: string, admin?: string) => call<VistaTorre>(`/api/torri/${id}/view?d=${encodeURIComponent(dispositivo())}${admin ? `&a=${encodeURIComponent(admin)}` : ""}`);
export const votaTorre = (id: string, pos: number, nick?: string) => call<{ ok: true }>(`/api/torri/${id}/vote`, { dev: dispositivo(), pos, ...(nick !== undefined ? { nick } : {}) });
/** Cambia il voto già dato (entro 10 minuti dal primo voto: lo controlla il server). */
export const cambiaVotoTorre = (id: string, pos: number) => call<{ ok: true }>(`/api/torri/${id}/vote`, { dev: dispositivo(), pos, cambia: true });
/** Ultimo nome usato in classifica su questo dispositivo (si ripropone alla prossima torre). */
export const nickSalvato = (): string => { try { return localStorage.getItem("gdt.nick") ?? ""; } catch { return ""; } };
export const salvaNick = (n: string) => { try { localStorage.setItem("gdt.nick", n); } catch { /* niente */ } };
export const nickTorre = (id: string, nick: string) => call<{ ok: true; nick: string }>(`/api/torri/${id}/nick`, { dev: dispositivo(), nick });
export const annullaTorre = (id: string, admin: string) => call<{ ok: true }>(`/api/torri/${id}/cancel`, { admin });
export const chiudiTorre = (id: string, admin: string, motivo: string, conferma: string) => call<{ ok: true }>(`/api/torri/${id}/close`, { admin, motivo, conferma });
export const segnalaTorre = (id: string) => call<{ ok: true }>(`/api/torri/${id}/report`, { dev: dispositivo() });
export const caricaOg = (id: string, admin: string, jpeg: Blob) => new Promise<void>((ok, ko) => { const r = new FileReader(); r.onload = () => { const s = String(r.result), i = s.indexOf(","); call(`/api/torri/${id}/og`, { admin, img: s.slice(i + 1) }).then(() => ok(), ko); }; r.onerror = () => ko(r.error); r.readAsDataURL(jpeg); });
/** Notifiche push (alla chiusura della torre). La chiave pubblica la dà il server solo se le notifiche sono configurate (altrimenti null e la funzione resta nascosta). */
export const chiavePush = () => call<{ chiave: string | null }>("/api/torri/push").then((r) => r.chiave).catch(() => null);
export const pushSupportato = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const u8 = (b64: string) => { const p = b64.replace(/-/g, "+").replace(/_/g, "/"), r = atob(p + "=".repeat((4 - (p.length % 4)) % 4)); return Uint8Array.from(r, (c) => c.charCodeAt(0)); };
export const pushAttivo = (id: string) => { try { return localStorage.getItem(`gdt.push.${id}`) === "1"; } catch { return false; } };
/** Chiede il permesso, si iscrive e lo comunica al server. Esiti: ok, negato (permesso rifiutato), errore. */
export async function attivaPush(id: string, chiave: string): Promise<"ok" | "negato" | "errore"> {
  try {
    if ((await Notification.requestPermission()) !== "granted") return "negato";
    const reg = await navigator.serviceWorker.ready, sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: u8(chiave) }));
    await call(`/api/torri/${id}/push`, { dev: dispositivo(), sub: sub.toJSON() });
    try { localStorage.setItem(`gdt.push.${id}`, "1"); } catch { /* niente */ }
    return "ok";
  } catch { return "errore"; }
}
export const linkTorre = (id: string) => `${location.origin}/t/${id}`;

/** «2 g 21 h», «5 h 12 min», «8 min»: tempo mancante. */
export function resta(ms: number): { g: number; h: number; m: number } { const m = Math.max(0, Math.floor(ms / 60_000)); return { g: Math.floor(m / 1440), h: Math.floor((m % 1440) / 60), m: m % 60 }; }

/** Come è andata a chi guarda i risultati: dove ha votato, se la carta è caduta e se ha vinto. */
export interface Esito {
  /** La carta votata (da 1). */ pos: number; /** La carta votata è caduta (un voto annullato da VOTI NULLI! non conta). */ caduta: boolean; annullato: boolean;
  /** Torre semplice: vince chi ha votato una carta caduta. Con Lui!: vince il primo in classifica con almeno 1 punto (a pari punti, chi ha votato prima). Null per l'autore con Lui! (non è in classifica). */ vinto: boolean | null;
  /** Solo con Lui!, per chi ha votato: punti, posto in classifica, quanti hanno votato e da dove vengono i punti. */ punti: number | null; posto: number | null; di: number | null; ptCarta: number; ptSeg: number; pariPrima: boolean;
}
export function esitoMio(v: VistaTorre): Esito | null {
  const r = v.risultati; if (!r) return null;
  const pos = v.autore ? r.votoAutore : v.mioVoto ?? 0; if (!pos) return null;
  const annullato = r.effetto === "nulli" && r.posSegnalino === pos, caduta = !annullato && r.cadono.includes(pos);
  if (r.semplice) return { pos, caduta, annullato, vinto: caduta, punti: null, posto: null, di: null, ptCarta: 0, ptSeg: 0, pariPrima: false };
  const riga = r.classifica.find((x) => x.tu);
  if (!riga) return { pos, caduta, annullato, vinto: null, punti: null, posto: null, di: null, ptCarta: 0, ptSeg: 0, pariPrima: false };
  const ptCarta = caduta ? 2 : 0, ptSeg = r.posSegnalino === pos ? (r.effetto === "cade" && r.segnalinoCaduta ? 4 : r.effetto === "noncade" && !r.segnalinoCaduta ? 2 : 0) : 0;
  return { pos, caduta, annullato, vinto: riga.ordine === 1 && riga.punti > 0, punti: riga.punti, posto: riga.ordine, di: r.classifica.length, ptCarta, ptSeg, pariPrima: riga.ordine > 1 && riga.punti === (r.classifica[0]?.punti ?? -1) };
}

/** Classifica compatta: i primi `n` e, se non è tra loro, la riga di chi guarda (con un «salto» in mezzo se mancano posti). */
export function righeClassifica(c: Riga[], n = 3): { riga: Riga; salto: boolean }[] {
  const top = c.slice(0, n).map((riga) => ({ riga, salto: false })), io = c.find((x) => x.tu);
  return io && io.ordine > n ? [...top, { riga: io, salto: io.ordine > n + 1 }] : top;
}
