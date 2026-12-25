/**
 * Avviso «c'è una nuova versione»: `versione.json` (scritto dalla build, vedi vite.config.ts) elenca i file con impronta della versione pubblicata;
 * se sono diversi da quelli caricati in questa pagina, l'app aperta è vecchia. Il file delle Torri del giorno non cambia l'impronta: niente avvisi a vuoto.
 */
export const improntaDi = (riferimenti: string[]): string => [...new Set(riferimenti.flatMap((x) => x.match(/\/assets\/[^"?#]+\.(?:js|css)/g) ?? []))].sort().join("|");

const OGNI = 15 * 60_000, MINIMO = 60_000;
/** I file di questa pagina, letti subito all'avvio (dopo, il browser potrebbe aggiungerne altri). */
const mia = typeof document === "undefined" ? "" : improntaDi([...document.querySelectorAll("script[src],link[href]")].map((e) => e.getAttribute("src") ?? e.getAttribute("href") ?? ""));

/** L'impronta pubblicata se è diversa da quella in uso, altrimenti null (anche senza rete). */
export async function nuovaVersione(attuale = mia): Promise<string | null> {
  if (!attuale) return null;
  try { const r = await fetch("/versione.json", { cache: "no-store" }); if (!r.ok) return null; const x = (await r.json()) as { v?: unknown }; return typeof x.v === "string" && x.v && x.v !== attuale ? x.v : null; } catch { return null; }
}
/** Controlla all'avvio, quando l'app torna in primo piano e ogni 15 minuti finché è visibile. */
export function seguiVersione(trovata: (v: string) => void): () => void {
  let ultimo = 0;
  const guarda = () => { if (document.visibilityState !== "visible" || Date.now() - ultimo < MINIMO) return; ultimo = Date.now(); void nuovaVersione().then((v) => { if (v) trovata(v); }); };
  const primo = setTimeout(guarda, 3000), giro = setInterval(guarda, OGNI);
  document.addEventListener("visibilitychange", guarda); window.addEventListener("focus", guarda); window.addEventListener("online", guarda);
  return () => { clearTimeout(primo); clearInterval(giro); document.removeEventListener("visibilitychange", guarda); window.removeEventListener("focus", guarda); window.removeEventListener("online", guarda); };
}
