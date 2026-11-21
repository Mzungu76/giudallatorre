/**
 * Notifiche push (Web Push) senza librerie: cifratura del messaggio (RFC 8291, `aes128gcm`) e identificazione del server con VAPID (RFC 8292, JWT ES256).
 * Usa solo WebCrypto, disponibile nei Worker. Vedi docs/NOTIFICHE_PUSH.md.
 */
const te = new TextEncoder();
export const b64u = {
  enc: (u: Uint8Array) => btoa(String.fromCharCode(...u)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""),
  dec: (s: string) => { const p = s.replace(/-/g, "+").replace(/_/g, "/"), b = atob(p + "=".repeat((4 - (p.length % 4)) % 4)); return Uint8Array.from(b, (c) => c.charCodeAt(0)); },
};
const concat = (...a: Uint8Array[]) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, len: number): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, k, len * 8));
}

/** Servizi di push ammessi (si evita di far chiamare al Worker indirizzi qualsiasi). */
export const ENDPOINT_AMMESSO = /^https:\/\/([a-z0-9-]+\.)*(googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com|push\.microsoft\.com)(\/|$)/i;

export interface Iscrizione { endpoint: string; p256dh: string; auth: string }
export interface ChiaviFisse { as: CryptoKeyPair; salt: Uint8Array }

/** Il corpo cifrato da inviare al servizio di push (salt, dimensione, chiave temporanea, testo cifrato). `fisse` serve solo ai test (vettori dell'RFC). */
export async function cifraPush(payload: Uint8Array, p256dh: string, auth: string, fisse?: ChiaviFisse): Promise<Uint8Array> {
  const uaPub = b64u.dec(p256dh), authSecret = b64u.dec(auth);
  if (uaPub.length !== 65 || uaPub[0] !== 4 || authSecret.length < 16) throw new Error("iscrizione non valida");
  const as = fisse?.as ?? (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
  const asPub = new Uint8Array((await crypto.subtle.exportKey("raw", as.publicKey)) as ArrayBuffer);
  const ua = await crypto.subtle.importKey("raw", uaPub, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: ua } as unknown as SubtleCryptoDeriveKeyAlgorithm, as.privateKey, 256));
  const salt = fisse?.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const ikm = await hkdf(authSecret, ecdh, concat(te.encode("WebPush: info\0"), uaPub, asPub), 32);
  const cek = await hkdf(salt, ikm, te.encode("Content-Encoding: aes128gcm\0"), 16), nonce = await hkdf(salt, ikm, te.encode("Content-Encoding: nonce\0"), 12);
  const aes = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, aes, concat(payload, new Uint8Array([2]))));
  return concat(salt, new Uint8Array([0, 0, 0x10, 0, asPub.length]), asPub, ct);
}

/** La chiave pubblica VAPID (65 byte, base64url) ricavata dalla chiave privata in formato JWK: basta un solo segreto. */
export function chiavePubblica(jwk: JsonWebKey): string { return b64u.enc(concat(new Uint8Array([4]), b64u.dec(jwk.x!), b64u.dec(jwk.y!))); }
/** Legge il segreto VAPID_PRIVATE (JWK in JSON): null se manca o non è valido. */
export function leggiChiave(testo: string | undefined): JsonWebKey | null {
  try { const j = JSON.parse(testo ?? "") as JsonWebKey; return j && j.kty === "EC" && j.crv === "P-256" && j.d && j.x && j.y ? j : null; } catch { return null; }
}
/** L'intestazione `Authorization` VAPID per un servizio di push (JWT firmato, valido 12 ore). */
export async function intestazioneVapid(endpoint: string, jwk: JsonWebKey, subject: string, ora = Date.now()): Promise<string> {
  const json = (o: unknown) => b64u.enc(te.encode(JSON.stringify(o)));
  const non = `${json({ typ: "JWT", alg: "ES256" })}.${json({ aud: new URL(endpoint).origin, exp: Math.floor(ora / 1000) + 12 * 3600, sub: subject })}`;
  const k = await crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", x: jwk.x, y: jwk.y, d: jwk.d }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const firma = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, k, te.encode(non)));
  return `vapid t=${non}.${b64u.enc(firma)}, k=${chiavePubblica(jwk)}`;
}

/** Invia una notifica; restituisce lo stato HTTP del servizio di push (201 = accettata, 404/410 = iscrizione non più valida). */
export async function inviaPush(s: Iscrizione, testo: string, jwk: JsonWebKey, subject: string, ttl = 86400): Promise<number> {
  if (!ENDPOINT_AMMESSO.test(s.endpoint)) return 0;
  const body = await cifraPush(te.encode(testo), s.p256dh, s.auth);
  const r = await fetch(s.endpoint, { method: "POST", headers: { authorization: await intestazioneVapid(s.endpoint, jwk, subject), "content-encoding": "aes128gcm", "content-type": "application/octet-stream", ttl: String(ttl), urgency: "high" }, body });
  await r.arrayBuffer().catch(() => undefined);
  return r.status;
}
