import { terraceBaseHtml, terracePos } from "../scene/draw.ts";
import { cloudBankHtml } from "../scene/clouds.ts";
import { cardFull, loadCards } from "./cards.ts";

/**
 * La torre vera dell'app (fusto in mattoni, banco di nuvole, terrazza con merli) come immagine per le immagini da condividere, più le carte
 * nelle loro posizioni (`terracePos`). Il fondale è un SVG puro (nessun `foreignObject`: Chrome «sporcherebbe» il canvas e non si potrebbe esportare).
 * `y0`/`h`: fascia della scena (coordinate della torre) da mostrare; `s`: ingrandimento; `bankTop`: dove iniziano le nuvole.
 */
export async function scenaTorre(carte: string[], o: { y0: number; h: number; s: number; bankTop: number }): Promise<HTMLCanvasElement> {
  await loadCards();
  const imgs = await Promise.all(carte.map((id) => new Promise<HTMLImageElement>((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error(id)); i.src = cardFull(id); })));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(372 * o.s)}" height="${Math.round(o.h * o.s)}" viewBox="0 ${o.y0} 372 ${o.h}">${terraceBaseHtml()}<g transform="translate(0 ${o.bankTop})">${cloudBankHtml(0)}</g></svg>`;
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
  const fondo = await new Promise<HTMLImageElement>((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error("scena")); i.src = url; }).finally(() => setTimeout(() => URL.revokeObjectURL(url), 5000));
  const cv = document.createElement("canvas"); cv.width = Math.round(372 * o.s); cv.height = Math.round(o.h * o.s); const c = cv.getContext("2d")!;
  { // cielo come nell'app: azzurro con i raggi
    const g = c.createLinearGradient(0, 0, 0, cv.height); g.addColorStop(0, "#79d3ee"); g.addColorStop(1, "#4fbce6"); c.fillStyle = g; c.fillRect(0, 0, cv.width, cv.height);
    c.fillStyle = "#ffffff30"; const cx = 186 * o.s, cy = (300 - o.y0) * o.s, R = Math.hypot(cv.width, cv.height) * 1.5; for (let i = 0; i < 30; i += 2) { c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, R, (i / 30) * Math.PI * 2, ((i + 1) / 30) * Math.PI * 2); c.closePath(); c.fill(); }
  }
  c.drawImage(fondo, 0, 0, cv.width, cv.height);
  const pos = terracePos(carte.length, carte.length > 4), k = o.s;
  const ordine = Object.keys(pos).map(Number).sort((a, b) => pos[a]!.f - pos[b]!.f || a - b);
  for (const i of ordine) {
    const { x, f, w, h } = pos[i]!, X = x * k, Y = (f - h - 6 - o.y0) * k, W = w * k, H = h * k, rot = ((i % 3) - 1) * 0.025;
    c.save(); c.fillStyle = "#13224a"; c.globalAlpha = 0.3; c.beginPath(); c.ellipse(X + W / 2, Y + H + 8 * k, W * 0.52, 9 * k, 0, 0, 7); c.fill(); c.restore();
    c.save(); c.translate(X + W / 2, Y + H); c.rotate(rot); c.translate(-W / 2, -H);
    c.fillStyle = "#13224a"; c.beginPath(); c.roundRect(W * 0.35, H - 5 * k, W * 0.3, 13 * k, 4 * k); c.fill();   // il piedino nero
    c.shadowColor = "#13224a8c"; c.shadowOffsetX = 2 * k; c.shadowOffsetY = 3 * k; c.fillStyle = "#fff"; c.beginPath(); c.roundRect(0, 0, W, H, 9 * k); c.fill(); c.shadowColor = "transparent";
    const b = 4 * k; c.save(); c.beginPath(); c.roundRect(b, b, W - 2 * b, H - 2 * b, 6 * k); c.clip(); c.drawImage(imgs[i]!, b, b, W - 2 * b, H - 2 * b); c.restore();
    const g = c.createRadialGradient(-2 * k, -2 * k, 1, 3 * k, 3 * k, 12 * k); g.addColorStop(0, "#ffe9a0"); g.addColorStop(0.7, "#e0a52c"); c.fillStyle = g; c.strokeStyle = "#6e4310"; c.lineWidth = 3 * k; c.beginPath(); c.arc(3 * k, 3 * k, 11 * k, 0, 7); c.fill(); c.stroke();
    c.fillStyle = "#4a2a06"; c.font = `${12 * k}px Anton, Impact, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(String(i + 1), 3 * k, 4 * k); c.restore();
  }
  return cv;
}
