import { describe, expect, it } from "vitest";
import { ENDPOINT_AMMESSO, b64u, chiavePubblica, cifraPush, intestazioneVapid, leggiChiave } from "../src/webpush.ts";

/** Vettore dell'appendice A di RFC 8291 («When I grow up, I want to be a watermelon»). */
const V = {
  plaintext: "When I grow up, I want to be a watermelon", uaPrivate: "q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94", uaPublic: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
  asPrivate: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw", asPublic: "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8", auth: "BTBZMqHH6r4Tts7J_aSIgg", salt: "DGv6ra1nlYgDCS1FRnbzlw",
  cifrato: "8pfeW0KbunFT06SuDKoJH9Ql87S1QUrdirN6GcG7sFz1y1sqLgVi1VhjVkHsUoEsbI_0LpXMuGvnzQ",
};
const jwkDa = (priv: string, pub: string): JsonWebKey => { const p = b64u.dec(pub); return { kty: "EC", crv: "P-256", d: priv, x: b64u.enc(p.slice(1, 33)), y: b64u.enc(p.slice(33, 65)) }; };
const coppia = async (priv: string, pub: string): Promise<CryptoKeyPair> => ({ privateKey: await crypto.subtle.importKey("jwk", jwkDa(priv, pub), { name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]), publicKey: await crypto.subtle.importKey("raw", b64u.dec(pub), { name: "ECDH", namedCurve: "P-256" }, true, []) });

/** Il destinatario che decifra (RFC 8291 §3.4), scritto indipendentemente dal mittente. */
async function decifra(body: Uint8Array, uaPriv: string, uaPub: string, auth: string): Promise<string> {
  const salt = body.slice(0, 16), idlen = body[20]!, asPub = body.slice(21, 21 + idlen), ct = body.slice(21 + idlen);
  const hk = async (s: Uint8Array, ikm: Uint8Array, info: string, n: number) => new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: s, info: new TextEncoder().encode(info) }, await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]), n * 8));
  const priv = await crypto.subtle.importKey("jwk", jwkDa(uaPriv, uaPub), { name: "ECDH", namedCurve: "P-256" }, false, ["deriveBits"]), as = await crypto.subtle.importKey("raw", asPub, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: as }, priv, 256));
  const info = new Uint8Array([...new TextEncoder().encode("WebPush: info\0"), ...b64u.dec(uaPub), ...asPub]);
  const ikm = new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: b64u.dec(auth), info }, await crypto.subtle.importKey("raw", ecdh, "HKDF", false, ["deriveBits"]), 256));
  const cek = await hk(salt, ikm, "Content-Encoding: aes128gcm\0", 16), nonce = await hk(salt, ikm, "Content-Encoding: nonce\0", 12);
  const pt = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce }, await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["decrypt"]), ct));
  expect(pt[pt.length - 1]).toBe(2);   // delimitatore dell'ultimo record
  return new TextDecoder().decode(pt.slice(0, -1));
}

describe("cifratura Web Push (RFC 8291)", () => {
  it("coincide con il vettore di prova dell'RFC", async () => {
    const out = await cifraPush(new TextEncoder().encode(V.plaintext), V.uaPublic, V.auth, { as: await coppia(V.asPrivate, V.asPublic), salt: b64u.dec(V.salt) });
    expect(out.slice(0, 16)).toEqual(b64u.dec(V.salt)); expect(out.slice(16, 20)).toEqual(new Uint8Array([0, 0, 0x10, 0])); expect(out[20]).toBe(65); expect(b64u.enc(out.slice(21, 86))).toBe(V.asPublic);
    expect(b64u.enc(out.slice(86))).toBe(V.cifrato);   // il testo cifrato dell'appendice A di RFC 8291, byte per byte
  });
  it("il destinatario decifra quello che il server cifra (chiavi casuali, testo con accenti ed emoji)", async () => {
    const ua = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]), jwk = await crypto.subtle.exportKey("jwk", ua.privateKey), pub = b64u.enc(new Uint8Array(await crypto.subtle.exportKey("raw", ua.publicKey)));
    const auth = b64u.enc(crypto.getRandomValues(new Uint8Array(16))), msg = JSON.stringify({ t: "La torre è chiusa! 🗼", u: "/t/abcd2345" });
    const body = await cifraPush(new TextEncoder().encode(msg), pub, auth);
    expect(body.length).toBeLessThan(4096); expect(await decifra(body, jwk.d!, pub, auth)).toBe(msg);
    expect(b64u.enc(await cifraPush(new TextEncoder().encode(msg), pub, auth))).not.toBe(b64u.enc(body));   // ogni invio ha salt e chiave nuovi
  });
  it("rifiuta iscrizioni malformate", async () => { await expect(cifraPush(new Uint8Array([1]), "AAAA", "BBBB")).rejects.toThrow(); });
});

describe("VAPID (RFC 8292)", () => {
  it("il JWT è firmato con la chiave privata e si verifica con la pubblica; claim corretti", async () => {
    const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]), jwk = await crypto.subtle.exportKey("jwk", kp.privateKey);
    const h = await intestazioneVapid("https://fcm.googleapis.com/fcm/send/abc", jwk, "https://esempio.workers.dev", 1_700_000_000_000);
    const m = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(h)!; expect(m).toBeTruthy();
    const claims = JSON.parse(new TextDecoder().decode(b64u.dec(m[2]!)));
    expect(claims).toEqual({ aud: "https://fcm.googleapis.com", exp: 1_700_000_000 + 43200, sub: "https://esempio.workers.dev" });
    expect(m[4]).toBe(chiavePubblica(jwk)); expect(b64u.dec(m[4]!)).toHaveLength(65);
    expect(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, kp.publicKey, b64u.dec(m[3]!), new TextEncoder().encode(`${m[1]}.${m[2]}`))).toBe(true);
  });
  it("leggiChiave accetta solo un JWK EC P-256 completo", async () => {
    const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]), jwk = await crypto.subtle.exportKey("jwk", kp.privateKey);
    expect(leggiChiave(JSON.stringify(jwk))).toBeTruthy(); expect(leggiChiave(undefined)).toBeNull(); expect(leggiChiave("non json")).toBeNull(); expect(leggiChiave(JSON.stringify({ ...jwk, d: undefined }))).toBeNull();
  });
});

describe("servizi di push ammessi", () => {
  it("solo i servizi dei browser, mai indirizzi qualsiasi", () => {
    for (const ok of ["https://fcm.googleapis.com/fcm/send/x", "https://updates.push.services.mozilla.com/wpush/v2/x", "https://web.push.apple.com/x", "https://wns2-par02p.notify.windows.com/w/?token=x"]) expect(ENDPOINT_AMMESSO.test(ok), ok).toBe(true);
    for (const no of ["http://fcm.googleapis.com/x", "https://evil.example.com/x", "https://fcm.googleapis.com.evil.com/x", "https://169.254.169.254/", "https://localhost/x"]) expect(ENDPOINT_AMMESSO.test(no), no).toBe(false);
  });
});
