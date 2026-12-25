import { afterEach, describe, expect, it, vi } from "vitest";
import { improntaDi, nuovaVersione } from "../src/lib/versione.ts";

const rete = (r: Partial<Response> | Error) => vi.stubGlobal("fetch", vi.fn(async () => { if (r instanceof Error) throw r; return r; }));
afterEach(() => vi.unstubAllGlobals());
describe("avviso di nuova versione", () => {
  it("l'impronta è la stessa dalla pagina scritta dalla build e dagli elementi caricati, in qualunque ordine", () => {
    const html = '<script type="module" src="/assets/index-A1.js"></script><link rel="stylesheet" href="/assets/index-B2.css"><link rel="icon" href="/icons/x.png">';
    expect(improntaDi([html])).toBe("/assets/index-A1.js|/assets/index-B2.css"); expect(improntaDi(["/assets/index-B2.css", "/icons/x.png", "/assets/index-A1.js"])).toBe(improntaDi([html]));
  });
  it("avvisa solo se la versione pubblicata è diversa", async () => {
    rete({ ok: true, json: async () => ({ v: "b" }) }); expect(await nuovaVersione("a")).toBe("b"); expect(await nuovaVersione("b")).toBeNull();
  });
  it("senza rete, senza file o con una risposta strana non avvisa", async () => {
    rete(new Error("offline")); expect(await nuovaVersione("a")).toBeNull();
    rete({ ok: false }); expect(await nuovaVersione("a")).toBeNull();
    rete({ ok: true, json: async () => { throw new SyntaxError("html"); } }); expect(await nuovaVersione("a")).toBeNull();
    rete({ ok: true, json: async () => ({}) }); expect(await nuovaVersione("a")).toBeNull();
  });
});
