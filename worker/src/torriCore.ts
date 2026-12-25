import { nicknameAmmesso, valuta } from "@gdt/game-protocol";
import type { Eta } from "@gdt/game-protocol";

/**
 * Torri degli utenti (docs/TORRI_UTENTE.md): una torre è un sondaggio a tempo creato da un giocatore.
 * Questo modulo è la logica pura (nessun I/O): lo usa il Durable Object `TowerPoll` e i test.
 */
export const LIMITI = {
  minCarte: 3, maxCarte: 6, maxFrase: 80, minFrase: 8, maxNick: 20, maxVoti: 5000, sogliaNumeri: 10, annullaMs: 10 * 60_000, /** Per quanto si può cambiare il proprio voto, dal primo voto. */ cambiaMs: 10 * 60_000, risultatiMs: 24 * 3600_000, segnalazioniNascondi: 3,
  durate: { "30m": 30 * 60_000, "1h": 3600_000, "3h": 3 * 3600_000, "12h": 12 * 3600_000, "24h": 24 * 3600_000, "3g": 3 * 24 * 3600_000, "7g": 7 * 24 * 3600_000 } as Record<string, number>,
};
export type Effetto = "cade" | "noncade" | "nulli";
export type Stato = "aperta" | "chiusa" | "annullata" | "nascosta";
/** `at`: ora del voto che vale (decide a pari punti); `primo`: ora del primo voto, solo se poi è stato cambiato (i 10 minuti per cambiare partono da lì). */
export interface Voto { dev: string; pos: number; at: number; nick: string | null; primo?: number }
export interface TorreData {
  id: string; creata: number; chiude: number; elimina: number | null;
  carte: string[]; verbo: "sale" | "salgono"; frase: string; eta: Eta; personaggioPubblico: boolean;
  /** null = torre «semplice», senza il segnalino Lui!: cade la carta più votata (o tutte a pari merito). */
  segnalino: { pos: number; effetto: Effetto } | null; votoAutore: number;
  adminHash: string; voti: Voto[]; segnalazioni: string[]; /** L'immagine social sta in una riga a parte: qui solo un segno che c'è. */ og: string | null; chiusaPrima: { motivo: string; at: number } | null; annullata: boolean;
  /** Con Lui!: alla chiusura la classifica mostra la carta votata da ognuno. Manca nelle torri create prima di questa regola: lì chi ha votato non era stato avvisato e il voto resta segreto. */ votiPalesi?: boolean;
  /** Notifiche push alla chiusura: quante iscrizioni sono già state servite e se l'invio è finito. */ pushPos?: number; pushFine?: boolean;
}
export type Errore = "CARTE" | "CARTA_NON_VALIDA" | "FRASE" | "FRASE_VIETATA" | "FRASE_ETA" | "NOME_PERSONA" | "SEGNALINO" | "VOTO" | "DURATA" | "NON_TROVATA" | "CHIUSA" | "GIA_VOTATO" | "CAMBIO_SCADUTO" | "PIENA" | "NICK" | "NICK_RICHIESTO" | "NICK_USATO" | "NON_AUTORE" | "TARDI" | "CONFERMA" | "NON_AMMESSO" | "MODERAZIONE";
export class TorreErrore extends Error { constructor(public codice: Errore, msg = codice) { super(msg); } }

export interface Contesto { /** Carte valide (base + espansioni). */ cartaValida: (id: string) => boolean; /** Nomi di persone noti dei mazzi, per la moderazione. */ nomi?: ReadonlySet<string> }
export interface Creazione { carte: string[]; frase: string; eta?: number; personaggioPubblico?: boolean; segnalino?: { pos: number; effetto: Effetto } | null; votoAutore: number; durata: string }

/** La frase ripulita (spazi, minuscola iniziale, niente «Oggi sale sulla torre») e il verbo. */
export function normalizzaFrase(testo: string): { testo: string; verbo: "sale" | "salgono" } {
  let t = testo.normalize("NFKC").replace(/\s+/g, " ").trim().replace(/^oggi\s+(sale|salgono)\s+sulla\s+torre\s*/i, "");
  t = t.charAt(0).toLowerCase() + t.slice(1); if (t && !/[.!?…]$/.test(t)) t += ".";
  return { testo: t, verbo: /^(i più|quelli che)(?=\s)/i.test(t) ? "salgono" : "sale" };
}

export function creaTorre(c: Creazione, ctx: Contesto, id: string, adminHash: string, now: number): TorreData {
  if (!Array.isArray(c.carte) || c.carte.length < LIMITI.minCarte || c.carte.length > LIMITI.maxCarte || new Set(c.carte).size !== c.carte.length) throw new TorreErrore("CARTE");
  for (const x of c.carte) if (typeof x !== "string" || !ctx.cartaValida(x)) throw new TorreErrore("CARTA_NON_VALIDA");
  const f = normalizzaFrase(String(c.frase ?? ""));
  if (f.testo.length < LIMITI.minFrase || f.testo.length > LIMITI.maxFrase) throw new TorreErrore("FRASE");
  const e = valuta(f.testo, ctx.nomi ? { nomiNoti: ctx.nomi } : {});
  if (e.vietata) throw new TorreErrore("FRASE_VIETATA");
  if (e.nomiSospetti.length && !c.personaggioPubblico) throw new TorreErrore("NOME_PERSONA");
  const scelta = [6, 10, 14, 18].includes(c.eta as number) ? (c.eta as Eta) : 6;
  if ([6, 10, 14, 18].includes(c.eta as number) && scelta < e.etaMin) throw new TorreErrore("FRASE_ETA");   // l'età può solo salire
  const eta = Math.max(scelta, e.etaMin) as Eta;
  const n = c.carte.length, seg = c.segnalino, ok = (p: unknown) => Number.isInteger(p) && (p as number) >= 1 && (p as number) <= n;
  if (seg != null && (!ok(seg.pos) || !["cade", "noncade", "nulli"].includes(seg.effetto))) throw new TorreErrore("SEGNALINO");
  if (!ok(c.votoAutore) || (seg != null && seg.effetto === "nulli" && c.votoAutore === seg.pos)) throw new TorreErrore("VOTO");   // il Megafono non può votare la carta con VOTI NULLI!
  const durata = LIMITI.durate[c.durata]; if (!durata) throw new TorreErrore("DURATA");
  return { id, creata: now, chiude: now + durata, elimina: null, carte: c.carte.slice(), verbo: f.verbo, frase: f.testo, eta, personaggioPubblico: !!c.personaggioPubblico,
    segnalino: seg == null ? null : { pos: seg.pos, effetto: seg.effetto }, votoAutore: c.votoAutore, adminHash, voti: [], segnalazioni: [], og: null, chiusaPrima: null, annullata: false, ...(seg == null ? {} : { votiPalesi: true }) };
}

export function statoDi(d: TorreData, now: number): Stato {
  if (d.annullata) return "annullata";
  if (d.segnalazioni.length >= LIMITI.segnalazioniNascondi) return "nascosta";
  return now >= (d.chiusaPrima?.at ?? d.chiude) ? "chiusa" : "aperta";
}
/** Istante in cui la torre chiude davvero (anticipata o a scadenza) e in cui sparisce. */
export const chiusuraEffettiva = (d: TorreData) => d.chiusaPrima?.at ?? d.chiude;
export const scadenzaDati = (d: TorreData) => chiusuraEffettiva(d) + LIMITI.risultatiMs;

export interface Riga { nick: string; punti: number; ordine: number; tu: boolean; /** La carta votata e se il voto è stato annullato da VOTI NULLI!: null se in questa torre i voti restano segreti. */ pos: number | null; annullato: boolean | null }
export interface Risultati { /** Quanti hanno votato: null se sono pochi (sotto la soglia: pochi numeri sembrano inutili). */ totale: number | null; /** Percentuali su tutti i voti, annullati compresi (quelli non fanno cadere la carta). */ percento: number[]; cadono: number[]; /** Percentuale dei voti andata alle carte che cadono. */ indovinato: number; semplice: boolean; segnalinoCaduta: boolean; classifica: Riga[]; effetto: Effetto | null; posSegnalino: number | null; votoAutore: number; annullati: number }

/** Voti, carte che cadono e punti, con le regole del gioco: cade la più votata (pari merito: tutte), +2 a chi vota una carta che cade, CADE +4, NON CADE +2, VOTI NULLI annulla i voti su quella carta. */
export function calcola(d: TorreData, dev?: string): Risultati {
  const n = d.carte.length, seg = d.segnalino, nul = seg?.effetto === "nulli" ? seg.pos : 0;
  const validi = (p: number) => p !== nul, conteggi = Array(n).fill(0) as number[];
  const tutti: { pos: number }[] = [{ pos: d.votoAutore }, ...d.voti];
  for (const v of tutti) if (validi(v.pos)) conteggi[v.pos - 1]!++;
  const max = Math.max(0, ...conteggi), cadono = max > 0 ? conteggi.map((c, i) => (c === max ? i + 1 : 0)).filter(Boolean) : [];
  const cadeSeg = !!seg && cadono.includes(seg.pos);
  const righe = d.voti.map((v, i) => {
    let p = 0;
    if (validi(v.pos) && cadono.includes(v.pos)) p += 2;
    if (seg && v.pos === seg.pos) { if (seg.effetto === "cade" && cadeSeg) p += 4; else if (seg.effetto === "noncade" && !cadeSeg) p += 2; }
    return { v, i, p };
  });
  righe.sort((a, b) => b.p - a.p || a.v.at - b.v.at || a.i - b.i);   // a pari punti vince chi ha votato prima
  const classifica = righe.map((r, k) => ({ nick: r.v.nick || "Anonimo", punti: r.p, ordine: k + 1, tu: !!dev && r.v.dev === dev, pos: d.votiPalesi ? r.v.pos : null, annullato: d.votiPalesi ? !validi(r.v.pos) : null }));
  const annullati = tutti.filter((v) => !validi(v.pos)).length, totale = tutti.length;
  const sulleCadute = cadono.reduce((n2, p) => n2 + conteggi[p - 1]!, 0);
  return { totale: totale >= LIMITI.sogliaNumeri ? totale : null, percento: conteggi.map((c, i) => Math.round(((i + 1 === nul ? annullati : c) / totale) * 100)), cadono, indovinato: Math.round((sulleCadute / totale) * 100), semplice: !seg, segnalinoCaduta: cadeSeg, classifica,
    effetto: seg?.effetto ?? null, posSegnalino: seg?.pos ?? null, votoAutore: d.votoAutore, annullati };
}

/** Fino a quando questo voto si può cambiare: 10 minuti dal primo voto, mai oltre la chiusura. */
const cambiaFino = (d: TorreData, v: Voto) => Math.min((v.primo ?? v.at) + LIMITI.cambiaMs, chiusuraEffettiva(d));

/** Cosa può vedere chi guarda. Mai il voto dell'autore né il tipo di segnalino finché la torre è aperta. */
export function vista(d: TorreData, now: number, dev?: string, admin?: boolean) {
  const stato = statoDi(d, now), base = { id: d.id, stato, eta: d.eta, chiude: chiusuraEffettiva(d), creata: d.creata, carte: d.carte, numVoti: d.voti.length >= LIMITI.sogliaNumeri ? d.voti.length : null, votato: d.voti.length > 0, semplice: !d.segnalino, palesi: !!d.votiPalesi, hasOg: !!d.og };
  if (stato === "annullata" || stato === "nascosta") return { id: d.id, stato, eta: d.eta, chiude: base.chiude, creata: d.creata, carte: [] as string[], numVoti: null, votato: false, semplice: false, hasOg: false };
  const mio = dev ? d.voti.find((v) => v.dev === dev) : undefined;
  const aperta = { ...base, verbo: d.verbo, frase: d.frase, posSegnalino: d.segnalino?.pos ?? null, mioVoto: mio?.pos ?? null, mioNick: mio?.nick ?? null, autore: !!admin, annullabile: !!admin && now - d.creata <= LIMITI.annullaMs && stato === "aperta", chiusaPrima: !!d.chiusaPrima };
  if (stato === "aperta") return { ...aperta, cambiaFino: mio && now < cambiaFino(d, mio) ? cambiaFino(d, mio) : null };
  return { ...aperta, risultati: calcola(d, dev), scadeDati: scadenzaDati(d) };
}

const pulisciNick = (nick: unknown) => String(nick ?? "").normalize("NFKC").replace(/[\p{Cc}\p{Cf}]/gu, "").replace(/\s+/g, " ").trim().slice(0, LIMITI.maxNick);
/** Con Lui! il nome in classifica è obbligatorio e unico (senza distinguere maiuscole), altrimenti non si capirebbe chi ha vinto; nella torre semplice non c'è classifica. */
function verificaNick(d: TorreData, dev: string, n: string): void {
  if (!n || n.toLowerCase() === "anonimo") throw new TorreErrore("NICK_RICHIESTO");
  if (!nicknameAmmesso(n)) throw new TorreErrore("NICK");
  if (d.voti.some((v) => v.dev !== dev && v.nick?.toLowerCase() === n.toLowerCase())) throw new TorreErrore("NICK_USATO");
}
export function vota(d: TorreData, dev: string, pos: number, now: number, nick?: string): void {
  if (statoDi(d, now) !== "aperta") throw new TorreErrore("CHIUSA");
  if (!Number.isInteger(pos) || pos < 1 || pos > d.carte.length) throw new TorreErrore("VOTO");
  if (d.voti.some((v) => v.dev === dev)) throw new TorreErrore("GIA_VOTATO");
  if (d.voti.length >= LIMITI.maxVoti) throw new TorreErrore("PIENA");
  let n: string | null = null;
  if (d.segnalino) { n = pulisciNick(nick); verificaNick(d, dev, n); }
  d.voti.push({ dev, pos, at: now, nick: n });
}
/** Cambia il proprio voto entro i 10 minuti. Vale l'ora del cambio (chi vota a caso per primo non si prenota il posto a pari punti); il nome resta; riconfermare la stessa carta non cambia nulla. */
export function cambiaVoto(d: TorreData, dev: string, pos: number, now: number): void {
  if (statoDi(d, now) !== "aperta") throw new TorreErrore("CHIUSA");
  const v = d.voti.find((x) => x.dev === dev);
  if (!v || !Number.isInteger(pos) || pos < 1 || pos > d.carte.length) throw new TorreErrore("VOTO");
  if (now >= cambiaFino(d, v)) throw new TorreErrore("CAMBIO_SCADUTO");
  if (v.pos === pos) return;
  v.primo ??= v.at; v.pos = pos; v.at = now;
}
export function nickname(d: TorreData, dev: string, nick: string): string {
  const v = d.voti.find((x) => x.dev === dev); if (!v) throw new TorreErrore("VOTO");
  const n = pulisciNick(nick);
  if (d.segnalino) { verificaNick(d, dev, n); v.nick = n; return n; }
  if (!n) { v.nick = null; return "Anonimo"; }
  if (!nicknameAmmesso(n)) throw new TorreErrore("NICK");
  v.nick = n; return n;
}
export function annulla(d: TorreData, admin: boolean, now: number): void {
  if (!admin) throw new TorreErrore("NON_AUTORE");
  if (now - d.creata > LIMITI.annullaMs) throw new TorreErrore("TARDI");
  d.annullata = true; d.elimina = now;
}
/** Chiusura anticipata dell'autore (dopo i primi 10 minuti): serve il motivo e la conferma scritta «CHIUDI». */
export function chiudiPrima(d: TorreData, admin: boolean, motivo: string, conferma: string, now: number): void {
  if (!admin) throw new TorreErrore("NON_AUTORE");
  if (statoDi(d, now) !== "aperta") throw new TorreErrore("CHIUSA");
  if (String(conferma).trim().toUpperCase() !== "CHIUDI" || !["errore", "frase", "altro"].includes(motivo)) throw new TorreErrore("CONFERMA");
  d.chiusaPrima = { motivo, at: now };
}
export function segnala(d: TorreData, dev: string): void { if (!d.segnalazioni.includes(dev)) d.segnalazioni.push(dev); }
