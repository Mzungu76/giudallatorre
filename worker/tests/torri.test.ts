import { describe, expect, it } from "vitest";
import { LIMITI, annulla, calcola, cambiaVoto, chiudiPrima, creaTorre, nickname, normalizzaFrase, segnala, statoDi, vista, vota } from "../src/torriCore.ts";
import type { Creazione, Contesto } from "../src/torriCore.ts";

const ctx: Contesto = { cartaValida: (id) => /^p\d\d-i\d\d$/.test(id) };
const base = (o: Partial<Creazione> = {}): Creazione => ({ carte: ["p01-i01", "p01-i02", "p01-i03", "p01-i04"], frase: "chi riderebbe alla propria battuta.", segnalino: { pos: 1, effetto: "cade" }, votoAutore: 3, durata: "24h", ...o });
const crea = (o: Partial<Creazione> = {}, now = 1_000_000) => creaTorre(base(o), ctx, "abc123", "h", now);
const err = (f: () => unknown) => { try { f(); } catch (e) { return (e as { codice?: string }).codice ?? String(e); } return null; };

describe("creazione di una torre", () => {
  it("accetta una torre valida; durate 24h / 3g / 7g; età dalla moderazione", () => {
    const d = crea(); expect(d.chiude - d.creata).toBe(24 * 3600_000); expect(d.eta).toBe(6); expect(d.verbo).toBe("sale");
    expect(crea({ durata: "7g" }).chiude - 1_000_000).toBe(7 * 24 * 3600_000);
    for (const [k, min] of [["30m", 30], ["1h", 60], ["3h", 180], ["12h", 720]] as const) expect(crea({ durata: k }).chiude - 1_000_000).toBe(min * 60_000);
    expect(crea({ frase: "i più generosi con i soldi." }).verbo).toBe("salgono");
    expect(crea({ frase: "chi si ubriacherebbe al matrimonio." }).eta).toBe(14);
    expect(crea({ frase: "chi direbbe che cazzo in pubblico.", eta: 18 }).eta).toBe(18);
  });
  it("l'età scelta può solo salire; la frase vietata o con nomi di persona è rifiutata (salvo personaggio pubblico)", () => {
    expect(crea({ frase: "chi riderebbe alla propria battuta.", eta: 14 }).eta).toBe(14);
    expect(err(() => crea({ frase: "chi si ubriacherebbe al matrimonio.", eta: 10 }))).toBe("FRASE_ETA");
    expect(err(() => crea({ frase: "chi scrive a mario@example.com e dice ti ammazzo." }))).toBe("FRASE_VIETATA");
    expect(err(() => crea({ frase: "chi litigherebbe con Marco al bar." }))).toBe("NOME_PERSONA");
    expect(crea({ frase: "chi litigherebbe con Marco al bar.", personaggioPubblico: true }).personaggioPubblico).toBe(true);
  });
  it("carte: da 3 a 6, senza doppioni e solo carte esistenti", () => {
    expect(err(() => crea({ carte: ["p01-i01", "p01-i02"] }))).toBe("CARTE");
    expect(err(() => crea({ carte: Array.from({ length: 7 }, (_, i) => `p01-i0${i + 1}`) }))).toBe("CARTE");
    expect(err(() => crea({ carte: ["p01-i01", "p01-i01", "p01-i02"] }))).toBe("CARTE");
    expect(err(() => crea({ carte: ["p01-i01", "p01-i02", "../x"] }))).toBe("CARTA_NON_VALIDA");
    expect(crea({ carte: ["p01-i01", "p01-i02", "p01-i03", "p01-i04", "p01-i05", "p01-i06"], segnalino: { pos: 6, effetto: "noncade" }, votoAutore: 2 }).carte).toHaveLength(6);
  });
  it("segnalino e voto dell'autore: posizioni valide; con VOTI NULLI l'autore non vota quella carta", () => {
    expect(err(() => crea({ segnalino: { pos: 9, effetto: "cade" } }))).toBe("SEGNALINO");
    expect(err(() => crea({ segnalino: { pos: 1, effetto: "boh" as never } }))).toBe("SEGNALINO");
    expect(err(() => crea({ votoAutore: 0 }))).toBe("VOTO");
    expect(err(() => crea({ segnalino: { pos: 2, effetto: "nulli" }, votoAutore: 2 }))).toBe("VOTO");
    expect(err(() => crea({ durata: "5h" }))).toBe("DURATA");
  });
  it("normalizza la frase", () => { expect(normalizzaFrase("  Oggi sale sulla torre   Chi RIDE  ")).toEqual({ testo: "chi RIDE.", verbo: "sale" }); expect(normalizzaFrase("I più veloci").verbo).toBe("salgono"); });
});

describe("voto, risultati e privacy", () => {
  it("un dispositivo vota una volta; il segnalino e il voto dell'autore restano nascosti finché è aperta", () => {
    const d = crea(); vota(d, "a", 2, 1_100_000, "Na");
    expect(err(() => vota(d, "a", 3, 1_100_001, "Na"))).toBe("GIA_VOTATO"); expect(err(() => vota(d, "b", 9, 1_100_002, "Nb"))).toBe("VOTO");
    const v = vista(d, 1_200_000, "a") as Record<string, unknown>;
    expect(v.stato).toBe("aperta"); expect(v.mioVoto).toBe(2); expect(v.posSegnalino).toBe(1); expect(v).not.toHaveProperty("risultati");
    expect(JSON.stringify(v)).not.toContain("percento"); expect(JSON.stringify(v)).not.toContain("indovinato"); expect(JSON.stringify(vista(d, 1_200_000, undefined, true))).not.toContain("percento");   // nemmeno all'autore, finché la torre è aperta
    expect(JSON.stringify(v)).not.toContain("votoAutore"); expect(JSON.stringify(v)).not.toContain("effetto"); expect(JSON.stringify(v)).not.toContain('"dev"');
  });
  it("dopo la scadenza non si vota più e compaiono i risultati", () => {
    const d = crea(); vota(d, "a", 3, 1_100_000, "Na");
    expect(err(() => vota(d, "b", 3, d.chiude + 1, "Nb"))).toBe("CHIUSA");
    const v = vista(d, d.chiude + 1, "a") as { stato: string; risultati: { percento: number[]; cadono: number[]; totale: number | null } };
    expect(v.stato).toBe("chiusa"); expect(v.risultati.percento).toEqual([0, 0, 100, 0]); expect(v.risultati.totale).toBeNull();   // pochi voti: niente numero expect(v.risultati.cadono).toEqual([3]);
  });
  it("punti come nel gioco: +2 voto giusto, CADE +4, pari punti vince chi ha votato prima", () => {
    const d = crea({ segnalino: { pos: 3, effetto: "cade" }, votoAutore: 3 });   // l'autore vota la 3
    vota(d, "a", 1, 10, "Na"); vota(d, "b", 3, 20, "Nb"); vota(d, "c", 3, 30, "Nc"); vota(d, "d", 2, 40, "Nd"); nickname(d, "b", "Giulia");
    const r = calcola(d, "c"); expect(r.percento).toEqual([20, 20, 60, 0]); expect(r.indovinato).toBe(60); expect(r.cadono).toEqual([3]); expect(r.segnalinoCaduta).toBe(true);
    expect(r.classifica.map((x) => [x.nick, x.punti])).toEqual([["Giulia", 6], ["Nc", 6], ["Na", 0], ["Nd", 0]]);
    expect(r.classifica[1]!.tu).toBe(true); expect(r.percento).toEqual([20, 20, 60, 0]);
  });
  it("torre semplice (senza segnalino): cade la più votata o tutte a pari merito; il voto dell'autore conta; niente bonus del segnalino", () => {
    const d = crea({ segnalino: null, votoAutore: 2 }); expect(d.segnalino).toBeNull();
    vota(d, "a", 2, 10, "Na"); vota(d, "b", 3, 20, "Nb"); vota(d, "c", 3, 30, "Nc");   // 2: autore+a = 2 voti; 3: b+c = 2 voti → pari merito, cadono entrambe
    const r = calcola(d); expect(r.semplice).toBe(true); expect(r.cadono).toEqual([2, 3]); expect(r.percento).toEqual([0, 50, 50, 0]); expect(r.indovinato).toBe(100); expect(r.effetto).toBeNull(); expect(r.posSegnalino).toBeNull();
    vota(d, "d", 2, 40, "Nd"); expect(calcola(d).cadono).toEqual([2]);
    const v = vista(d, 1_100_000) as { posSegnalino: number | null; semplice: boolean }; expect(v.semplice).toBe(true); expect(v.posSegnalino).toBeNull();
    expect(err(() => crea({ segnalino: null, votoAutore: 0 }))).toBe("VOTO");   // il voto dell'autore c'è sempre
    expect(err(() => crea({ segnalino: undefined, votoAutore: 9 }))).toBe("VOTO");
  });
  it("sotto la soglia di voti i numeri assoluti non si mostrano (solo le percentuali); da 10 in poi sì", () => {
    const d = crea(); for (let i = 0; i < 8; i++) vota(d, "x" + i, 3, 10 + i, "N" + i);   // 8 votanti + l'autore = 9 voti
    expect((vista(d, 1_100_000) as { numVoti: number | null; votato: boolean }).numVoti).toBeNull(); expect((vista(d, 1_100_000) as { votato: boolean }).votato).toBe(true);
    expect(calcola(d).totale).toBeNull(); vota(d, "y", 3, 50, "Ny"); expect(calcola(d).totale).toBe(10); expect((vista(d, 1_100_000) as { numVoti: number | null }).numVoti).toBeNull();   // 9 votanti (+ l'autore = 10 voti)
    vota(d, "z", 3, 60, "Nz"); expect((vista(d, 1_100_000) as { numVoti: number | null }).numVoti).toBe(10);
    expect(JSON.stringify(vista(d, 1_100_000))).not.toContain("conteggi");
  });
  it("NON CADE: +2 a chi vota la carta se resta su; VOTI NULLI: i voti su quella carta non contano", () => {
    const d = crea({ segnalino: { pos: 1, effetto: "noncade" }, votoAutore: 2 }); vota(d, "a", 1, 10, "Ada"); vota(d, "b", 2, 20, "Bea"); vota(d, "c", 2, 30, "Cleo");
    expect(calcola(d).classifica.map((x) => [x.punti])).toEqual([[2], [2], [2]]);   // b e c +2 (la carta 2 cade), a +2 (NON CADE: la carta 1 resta su)
    const n = crea({ segnalino: { pos: 1, effetto: "nulli" }, votoAutore: 2 }); vota(n, "a", 1, 10, "Ada"); vota(n, "b", 1, 20, "Bea"); vota(n, "c", 3, 30, "Cleo");
    const r = calcola(n); expect(r.percento).toEqual([50, 25, 25, 0]); expect(r.annullati).toBe(2); expect(r.cadono).toEqual([2, 3]);
  });
});

describe("classifica con la carta votata", () => {
  it("a torre chiusa ogni riga ha la carta votata e dice se il voto è annullato; finché è aperta niente", () => {
    const d = crea({ segnalino: { pos: 1, effetto: "nulli" }, votoAutore: 2 }); vota(d, "a", 1, 10, "Ada"); vota(d, "b", 2, 20, "Bea");
    const r = calcola(d); expect(r.classifica.map((x) => [x.nick, x.pos, x.annullato, x.punti])).toEqual([["Bea", 2, false, 2], ["Ada", 1, true, 0]]);
    const v = vista(d, 1_100_000, "b"); expect(v).toMatchObject({ palesi: true }); expect(v).not.toHaveProperty("risultati");
  });
  it("la carta annullata può avere la percentuale più alta ma non cade", () => {
    const d = crea({ segnalino: { pos: 1, effetto: "nulli" }, votoAutore: 2 }); for (const [i, x] of ["Ada", "Bea", "Cleo"].entries()) vota(d, x, 1, i, x);
    expect(calcola(d)).toMatchObject({ percento: [75, 25, 0, 0], cadono: [2] });
  });
  it("nelle torri create prima i voti restano segreti (chi ha votato non era avvisato)", () => {
    const d = crea({ segnalino: { pos: 1, effetto: "nulli" }, votoAutore: 2 }); delete d.votiPalesi; vota(d, "a", 1, 10, "Ada");
    expect(calcola(d).classifica[0]).toMatchObject({ nick: "Ada", pos: null, annullato: null }); expect(vista(d, 1_100_000)).toMatchObject({ palesi: false });
  });
});

describe("cambio del voto", () => {
  const T = 1_100_000, M = LIMITI.cambiaMs;
  it("entro 10 minuti dal primo voto, senza che il cambio faccia ripartire il tempo; il nome resta", () => {
    const d = crea(); vota(d, "a", 2, T, "Na"); expect((vista(d, T, "a") as { cambiaFino: number }).cambiaFino).toBe(T + M);
    cambiaVoto(d, "a", 3, T + M - 1); expect(d.voti).toEqual([{ dev: "a", pos: 3, at: T + M - 1, nick: "Na", primo: T }]);
    expect(err(() => cambiaVoto(d, "a", 1, T + M))).toBe("CAMBIO_SCADUTO"); expect(d.voti[0]!.pos).toBe(3);
    expect((vista(d, T + M, "a") as { cambiaFino: number | null }).cambiaFino).toBeNull();
    expect((vista(d, T, "b") as { cambiaFino: number | null }).cambiaFino).toBeNull();
  });
  it("mai oltre la chiusura, a scadenza o anticipata; solo chi ha votato e solo carte valide", () => {
    const d = crea({ durata: "30m" }); const t = d.chiude - 1000; vota(d, "a", 2, t, "Na"); expect((vista(d, t, "a") as { cambiaFino: number }).cambiaFino).toBe(d.chiude);
    expect(err(() => cambiaVoto(d, "a", 9, t))).toBe("VOTO"); expect(err(() => cambiaVoto(d, "b", 1, t))).toBe("VOTO");
    expect(err(() => cambiaVoto(d, "a", 1, d.chiude))).toBe("CHIUSA");
    const e = crea(); vota(e, "a", 2, T, "Na"); chiudiPrima(e, true, "altro", "CHIUDI", T + 10); expect(err(() => cambiaVoto(e, "a", 1, T + 20))).toBe("CHIUSA");
  });
  it("a pari punti vale l'ora del cambio; riconfermare la stessa carta non la sposta", () => {
    const d = crea({ segnalino: { pos: 1, effetto: "cade" }, votoAutore: 3 }); vota(d, "a", 2, 10, "Na"); vota(d, "b", 3, 20, "Nb"); vota(d, "c", 3, 30, "Nc");
    cambiaVoto(d, "b", 3, 50); cambiaVoto(d, "a", 3, 40);
    expect(calcola(d).classifica.map((x) => x.nick)).toEqual(["Nb", "Nc", "Na"]); expect(calcola(d).percento).toEqual([0, 0, 100, 0]);
  });
});

describe("nickname, annullamento, chiusura anticipata, segnalazioni", () => {
  it("nickname moderato, solo per chi ha votato (Con Lui! obbligatorio e unico; nella torre semplice Anonimo se vuoto)", () => {
    const d = crea(); vota(d, "a", 1, 10, "Na");
    expect(nickname(d, "a", "  Marta  ")).toBe("Marta"); expect(err(() => nickname(d, "a", ""))).toBe("NICK_RICHIESTO"); expect(err(() => nickname(d, "a", "stronzo"))).toBe("NICK"); expect(err(() => nickname(d, "x", "Ok"))).toBe("VOTO");
  });
  it("annullo libero per 10 minuti, solo l'autore; poi chiusura anticipata con motivo e «CHIUDI»", () => {
    const d = crea({}, 5_000_000);
    expect(err(() => annulla(d, false, 5_000_100))).toBe("NON_AUTORE"); expect(err(() => annulla(d, true, 5_000_000 + LIMITI.annullaMs + 1))).toBe("TARDI");
    const e = crea({}, 5_000_000); vota(e, "a", 2, 5_000_500, "Na");
    expect(err(() => chiudiPrima(e, true, "frase", "chiudi?", 5_000_000 + LIMITI.annullaMs + 5))).toBe("CONFERMA");
    expect(err(() => chiudiPrima(e, true, "boh", "CHIUDI", 5_000_000 + LIMITI.annullaMs + 5))).toBe("CONFERMA");
    chiudiPrima(e, true, "frase", " chiudi ", 5_000_000 + LIMITI.annullaMs + 5);
    expect(statoDi(e, 5_000_000 + LIMITI.annullaMs + 6)).toBe("chiusa"); expect((vista(e, 5_000_000 + LIMITI.annullaMs + 6) as { chiusaPrima: boolean }).chiusaPrima).toBe(true);
    annulla(d, true, 5_000_100); expect(statoDi(d, 5_000_200)).toBe("annullata"); expect((vista(d, 5_000_200) as { carte: string[] }).carte).toEqual([]);
  });
  it("con 3 segnalazioni di dispositivi diversi la torre si nasconde (una per dispositivo)", () => {
    const d = crea(); segnala(d, "a"); segnala(d, "a"); segnala(d, "b"); expect(statoDi(d, 1_000_100)).toBe("aperta"); segnala(d, "c");
    expect(statoDi(d, 1_000_100)).toBe("nascosta"); expect(JSON.stringify(vista(d, 1_000_100))).not.toContain("riderebbe");
  });
});

describe("Con Lui!: nome obbligatorio e unico", () => {
  it("non si vota senza nome (né «Anonimo»); il nome deve essere ammesso", () => {
    const d = crea();
    expect(err(() => vota(d, "a", 1, 10))).toBe("NICK_RICHIESTO"); expect(err(() => vota(d, "a", 1, 10, "   "))).toBe("NICK_RICHIESTO"); expect(err(() => vota(d, "a", 1, 10, "anonimo"))).toBe("NICK_RICHIESTO");
    expect(err(() => vota(d, "a", 1, 10, "stronzo"))).toBe("NICK"); expect(d.voti.length).toBe(0);
    vota(d, "a", 1, 10, "  Marta "); expect(d.voti[0]!.nick).toBe("Marta");
  });
  it("due votanti non possono avere lo stesso nome (maiuscole comprese); chi cambia nome può tenere il proprio", () => {
    const d = crea(); vota(d, "a", 1, 10, "Marta");
    expect(err(() => vota(d, "b", 2, 20, "marta"))).toBe("NICK_USATO"); vota(d, "b", 2, 20, "Luca");
    expect(err(() => nickname(d, "b", "MARTA"))).toBe("NICK_USATO"); expect(nickname(d, "a", "marta")).toBe("marta");
  });
  it("la torre semplice non chiede il nome", () => {
    const d = crea({ segnalino: null }); vota(d, "a", 1, 10); expect(d.voti[0]!.nick).toBeNull();
  });
});
