import { useEffect, useMemo, useRef } from "react";
import { FAST } from "../ui.tsx";
import { uccelliHtml } from "../scene/clouds.ts";

export interface Posatoio { x: number; y: number; id?: string }
/** Dove sta ogni uccello (id del posatoio) e quando: serve a chi muove il posatoio (es. una carta che cade) per aspettare che l'uccello sia ripartito. */
const dove = new Map<Element, string | undefined>();
export function occupato(id: string): boolean {
  for (const [el, i] of dove) {
    if (i !== id || !el.isConnected) continue;
    const a = el.getAnimations().find((x) => (x as CSSAnimation).animationName === "skgull"), d = Number(a?.effect?.getComputedTiming().duration);
    if (!a || !d || a.currentTime == null) return true;
    if ((Number(a.currentTime) % d) / d < 0.41) return true;
  }
  return false;
}
/**
 * Uccelli che arrivano, si posano su uno dei punti dati (merli, cima delle carte…), beccano e ripartono; ad ogni giro cambiano punto.
 * Le coordinate sono quelle del contenitore (372 × H). Con «riduci animazioni» non si vedono.
 */
export function Uccelli({ posatoi, n = 6, z = 40, h = 826 }: { posatoi: Posatoio[]; n?: number; z?: number; h?: number }) {
  const html = useMemo(() => (FAST ? "" : uccelliHtml(n)), [n]), ref = useRef<HTMLDivElement>(null), punti = useRef<Posatoio[]>([]);
  punti.current = posatoi;
  useEffect(() => {
    const root = ref.current; if (!root) return undefined;
    const usati = new Map<Element, number>(), sposta = (el: Element) => {
      const L = punti.current; if (!L.length) return; const altri = new Set(usati.values()); let k = 0;
      for (let t = 0; t < 8; t++) { k = Math.floor(Math.random() * L.length); if (!altri.has(k)) break; }
      usati.set(el, k); const q = L[k]!, e = el as HTMLElement; dove.set(el, q.id); e.style.left = `${q.x - 13}px`; e.style.top = `${q.y - 26}px`; e.style.setProperty("--d", Math.random() < 0.5 ? "-1" : "1");
    };
    root.querySelectorAll(".sk-gull").forEach(sposta);
    const on = (e: Event) => { if ((e as AnimationEvent).animationName === "skgull" && e.target instanceof Element && e.target.classList.contains("sk-gull")) sposta(e.target); };
    root.addEventListener("animationiteration", on); return () => { root.removeEventListener("animationiteration", on); root.querySelectorAll(".sk-gull").forEach((el) => dove.delete(el)); };
  }, [html]);
  return html ? <div ref={ref} aria-hidden="true" style={{ position: "absolute", left: 0, top: 0, width: 372, height: h, zIndex: z, pointerEvents: "none" }} dangerouslySetInnerHTML={{ __html: html }} /> : null;
}
