import { describe, expect, it } from "vitest";
import { esitoMio } from "../src/lib/torriUtente.ts";
import type { Risultati, VistaTorre } from "../src/lib/torriUtente.ts";

const ris = (o: Partial<Risultati>): Risultati => ({ totale: null, percento: [40, 30, 30], cadono: [1], indovinato: 40, semplice: true, segnalinoCaduta: false, classifica: [], effetto: null, posSegnalino: null, votoAutore: 1, annullati: 0, ...o });
const vista = (o: Partial<VistaTorre>, r: Risultati): VistaTorre => ({ id: "x", stato: "chiusa", eta: 6, chiude: 0, creata: 0, carte: ["a", "b", "c"], numVoti: null, votato: true, semplice: r.semplice, hasOg: false, risultati: r, ...o });

describe("esito di chi guarda i risultati", () => {
  it("torre semplice: vince chi ha votato la carta caduta", () => {
    expect(esitoMio(vista({ mioVoto: 1 }, ris({})))).toMatchObject({ pos: 1, caduta: true, vinto: true });
    expect(esitoMio(vista({ mioVoto: 2 }, ris({})))).toMatchObject({ pos: 2, caduta: false, vinto: false });
  });
  it("chi non ha votato non ha un esito; l'autore vota con il voto fisso", () => {
    expect(esitoMio(vista({ mioVoto: null }, ris({})))).toBeNull();
    expect(esitoMio(vista({ autore: true, mioVoto: null }, ris({ votoAutore: 2 })))).toMatchObject({ pos: 2, vinto: false });
  });
  it("Con Lui!: vince il primo in classifica con punti; segnalino CADE azzeccato = +4 +2", () => {
    const r = ris({ semplice: false, effetto: "cade", posSegnalino: 1, segnalinoCaduta: true, classifica: [{ nick: "tu", punti: 6, ordine: 1, tu: true }, { nick: "b", punti: 2, ordine: 2, tu: false }] });
    expect(esitoMio(vista({ mioVoto: 1 }, r))).toMatchObject({ vinto: true, punti: 6, posto: 1, di: 2, ptCarta: 2, ptSeg: 4 });
  });
  it("Con Lui!: a pari punti vince chi ha votato prima (chi è secondo ha perso e lo sa)", () => {
    const r = ris({ semplice: false, effetto: "noncade", posSegnalino: 3, classifica: [{ nick: "a", punti: 2, ordine: 1, tu: false }, { nick: "tu", punti: 2, ordine: 2, tu: true }] });
    expect(esitoMio(vista({ mioVoto: 1 }, r))).toMatchObject({ vinto: false, posto: 2, pariPrima: true });
  });
  it("Con Lui!: zero punti non è una vittoria nemmeno al primo posto; VOTI NULLI annulla il voto; l'autore non è in classifica", () => {
    const r = ris({ semplice: false, effetto: "nulli", posSegnalino: 2, classifica: [{ nick: "tu", punti: 0, ordine: 1, tu: true }] });
    expect(esitoMio(vista({ mioVoto: 2 }, r))).toMatchObject({ vinto: false, annullato: true, caduta: false });
    expect(esitoMio(vista({ autore: true }, ris({ semplice: false, effetto: "cade", posSegnalino: 1, votoAutore: 1, classifica: [] })))).toMatchObject({ vinto: null, pos: 1 });
  });
});

import { righeClassifica } from "../src/lib/torriUtente.ts";
describe("classifica compatta", () => {
  const riga = (i: number, tu = false) => ({ nick: `n${i}`, punti: 10 - i, ordine: i, tu });
  const tutti = (tu: number) => Array.from({ length: 8 }, (_, k) => riga(k + 1, k + 1 === tu));
  it("mostra i primi 3 e, se non sei tra loro, la tua riga", () => {
    expect(righeClassifica(tutti(2)).map((x) => x.riga.ordine)).toEqual([1, 2, 3]);
    expect(righeClassifica(tutti(4)).map((x) => [x.riga.ordine, x.salto])).toEqual([[1, false], [2, false], [3, false], [4, false]]);
    expect(righeClassifica(tutti(7)).map((x) => [x.riga.ordine, x.salto])).toEqual([[1, false], [2, false], [3, false], [7, true]]);
  });
  it("senza la tua riga mostra solo i primi", () => { expect(righeClassifica(tutti(0)).length).toBe(3); });
});
