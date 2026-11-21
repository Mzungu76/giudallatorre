// Genera la coppia di chiavi VAPID per le notifiche push (una volta sola). Uso: node tools/push/genera-chiavi.mjs
// Stampa UNA riga JSON: è il valore del segreto VAPID_PRIVATE su Cloudflare (la chiave pubblica si ricava da sola). Non metterla nel repository.
import { webcrypto as c } from "node:crypto";
const k = await c.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const j = await c.subtle.exportKey("jwk", k.privateKey);
console.log(JSON.stringify({ kty: j.kty, crv: j.crv, x: j.x, y: j.y, d: j.d }));
console.error("\nCopia la riga qui sopra come segreto VAPID_PRIVATE (vedi docs/NOTIFICHE_PUSH.md). Non condividerla e non salvarla nel repository.");
