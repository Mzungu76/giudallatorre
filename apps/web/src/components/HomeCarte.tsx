import { useEffect, useRef, useState } from "react";
import { cardFull, loadCards } from "../lib/cards.ts";
import { caricaCatalogo } from "../lib/espansioni.ts";
import { FAST } from "../ui.tsx";
import { t } from "../lib/testi.ts";
import { occupato } from "./Uccelli.tsx";

/** Dove stanno le tre carte sulla terrazza (mezze nascoste dalla parete della torre) e come sono inclinate. */
export const POSTI_HOME = [{ x: 64, y: 262, w: 86, r: -5 }, { x: 146, y: 244, w: 94, r: 2 }, { x: 228, y: 262, w: 86, r: 5 }] as const;
const ORDINE = [1, 0, 2];
/** Di quanto la carta viene scagliata di lato quando cade: sempre fuori dalla sagoma della torre. */
const SPINTA = [-150, 190, 150];

/** Tutte le carte: base e quelle di ogni espansione pubblicata (a prescindere da quelle possedute). */
async function tutteLeCarte(): Promise<string[]> {
  await loadCards();
  const [m, cat] = await Promise.all([fetch("/cards/manifest.json").then((r) => r.json() as Promise<{ id: string; overlay_of?: string }[]>).catch(() => []), caricaCatalogo()]);
  const exp = cat.mazzi.filter((x) => x.stato === "vendita").flatMap((x) => Array.from({ length: x.carte }, (_, i) => `${x.id}-c${String(i + 1).padStart(2, "0")}`));
  return [...m.filter((c) => !c.overlay_of).map((c) => c.id), ...exp];
}
interface Slot { id: string; k: number; fase: "in" | "su" | "cade" }

/** Tre carte sulla terrazza della torre: ogni pochi secondi una viene buttata giù («AAAAAH!») e ne spunta una nuova. */
export default function HomeCarte() {
  const [slot, setSlot] = useState<Slot[]>([]), pool = useRef<string[]>([]), n = useRef(0), giro = useRef(0), seq = useRef(0);
  const pesca = () => pool.current[Math.floor(Math.random() * pool.current.length)] ?? "p01-i01";
  useEffect(() => {
    let on = true; const timers: ReturnType<typeof setTimeout>[] = []; let iv: ReturnType<typeof setInterval> | undefined;
    void tutteLeCarte().then((p) => {
      if (!on || !p.length) return; pool.current = p;
      const usate = new Set<string>(), nuova = (): string => { for (let i = 0; i < 20; i++) { const c = pesca(); if (!usate.has(c)) { usate.add(c); return c; } } return pesca(); };
      setSlot([0, 1, 2].map((k) => ({ id: nuova(), k: ++seq.current, fase: FAST ? "su" : "in" })));
      if (FAST) return;
      iv = setInterval(() => {
        // non butta giù una carta mentre un uccellino ci sta sopra: passa alla prossima, o salta il giro
        let k = -1; for (let j = 0; j < 3 && k < 0; j++) { const c = ORDINE[(giro.current + j) % 3]!; if (!occupato(`c${c}`)) { k = c; giro.current += j + 1; } }
        if (k < 0) return;
        setSlot((s) => s.map((x, i) => (i === k ? { ...x, fase: "cade" } : x)));
        timers.push(setTimeout(() => { if (on) setSlot((s) => s.map((x, i) => (i === k ? { id: nuova(), k: ++seq.current, fase: "in" } : x))); }, 1700));
      }, 5200);
    });
    return () => { on = false; if (iv) clearInterval(iv); timers.forEach(clearTimeout); };
  }, []);
  void n;
  return (
    <div className="hc" data-testid="home-carte" aria-hidden="true">
      {slot.map((s, i) => { const p = POSTI_HOME[i]!, h = Math.round(p.w * 1.5), lato = i === 0 ? -1 : 1; return (
        <div key={s.k} className={`hc-c ${s.fase}`} style={{ left: p.x, top: p.y, width: p.w, height: h, backgroundImage: `url(${cardFull(s.id)})`, "--r": `${p.r}deg`, "--s": lato, "--dx": `${SPINTA[i]}px` } as React.CSSProperties}>
          <i>{i + 1}</i>
        </div>); })}
      {slot.map((s, i) => { const p = POSTI_HOME[i]!; return s.fase === "cade" ? <span key={`a${s.k}`} className="hc-aah" style={{ left: p.x + p.w / 2 - 52, top: p.y - 10, "--s": SPINTA[i]! < 0 ? -1 : 1, "--dx": `${SPINTA[i]}px` } as React.CSSProperties}>{t("fall.aaah")}</span> : null; })}
    </div>
  );
}
