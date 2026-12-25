import { useEffect, useRef, useState } from "react";
import type { PointerEvent, ReactNode } from "react";
import type { LuiSpec, PlayerView } from "@gdt/game-engine";
import { luiTok } from "../scene/draw.ts";
import { luiEffectHow, luiLabel } from "../lib/lui.ts";
import { useNow } from "../ui.tsx";
import { t, ts } from "../lib/testi.ts";
import { MegaIcon } from "./MegaIcon.tsx";
import { Who } from "./Persona.tsx";
import { tokenUrl } from "../lib/characters.ts";

/** Comandi delle finestre (chat, classifica, regolamento, segnalini Lui!) per il pannello in basso. */
export interface UiCtl { unread: number; chat: () => void; rank: () => void; rules: () => void; lui: () => void }

export const OPEN_MS = 6000;
/** Apertura a tempo: un tocco apre, un altro chiude, e si richiude da sola. */
export function useTimedOpen(ms = OPEN_MS) {
  const [open, setOpen] = useState(false), t = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const set = (v: boolean) => { clearTimeout(t.current); setOpen(v); if (v) t.current = setTimeout(() => setOpen(false), ms); };
  useEffect(() => () => clearTimeout(t.current), []);
  return [open, set] as const;
}

/** Riga in alto: turno (con il timer, se c'è) e Megafono. */
export function BMeta({ turn, mega, megaId, megaColor, right, deadline, cap, me }: { turn: string; mega?: string; /** Il Megafono: segnalino accanto al nome, e tocco sul nome/segnalino apre la sua persona. */ megaId?: string; megaColor?: string; right?: string; deadline?: number | null; /** Secondi del timer impostato: il conto parte da qui (prima il server concede il tempo delle animazioni). */ cap?: number; /** Il giocatore è il Megafono: chip dorato sempre visibile. */ me?: boolean }) {
  const now = useNow(), s = deadline ? Math.max(0, Math.min(cap ?? 1e9, Math.ceil((deadline - now) / 1000))) : null;
  return <div className="bmeta"><span>{turn}{s !== null && <b data-testid="countdown"> · ⏱ {s}s</b>}</span><span>{me ? <span className="rolechip" data-testid="role-chip"><MegaIcon s={18} />{t("bui.megachip")}</span> : right ?? <span className="bm-who"><MegaIcon s={18} />{megaId && megaColor ? <Who id={megaId} className="bm-id"><img className="bm-tok" src={tokenUrl(megaColor)} alt="" />{mega ?? ""}</Who> : mega ?? ""}</span>}</span></div>;
}

/** La frase del Megafono, sempre per intero (il corpo si riduce se è lunga). */
export function PhrasePill({ phrase, megaName }: { phrase: PlayerView["phrase"]; megaName: string }) {
  if (!phrase) return null;
  let label = ts("bui.urla"), body: string;
  if (phrase.mode === "free") { label = ts("bui.oggi.libera"); body = phrase.text ?? ts("bui.libera"); }
  else {
    const m = phrase.text.match(/^Oggi (sale|salgono) sulla torre /);
    if (m) { label = ts("bui.oggi", { verbo: m[1]! }); body = phrase.text.slice(m[0].length); } else body = phrase.text;
  }
  const theme = phrase.mode === "card" ? phrase.theme : undefined, len = body.length, size = len > 90 ? " xl" : len > 55 ? " l" : "";
  return (
    <div className={`phrase-card pk${size}`} data-testid="phrase" aria-label={ts("bui.frase.aria", { nome: megaName, label, testo: body })}>
      <span className="mega-ic" aria-hidden><MegaIcon s={30} /></span>{theme && <span className="ctx" data-testid="phrase-theme">{theme}</span>}<small>{label}</small><b>{body}</b>
    </div>
  );
}

/** Pannello fisso sotto il pollice: titolo, istruzione breve, scorciatoie (chat, classifica, regolamento) e il contenuto della fase. */
export function BSheet({ title, sub, ui, children, gold, giu }: { /** Pannello che si può abbassare (resta solo il titolo) per vedere le carte dietro. */ giu?: { chiuso: boolean; set: (chiuso: boolean) => void }; title: ReactNode; sub?: ReactNode; ui?: UiCtl | null; children?: ReactNode; /** Turno del Megafono: pannello dorato col badge 📣. */ gold?: boolean }) {
  const y0 = useRef<number | null>(null);
  const trascina = giu && { onPointerDown: (e: PointerEvent) => { y0.current = (e.target as HTMLElement).closest("button") ? null : e.clientY; }, onPointerCancel: () => { y0.current = null; },
    onPointerUp: (e: PointerEvent) => { const d = y0.current === null ? 0 : e.clientY - y0.current; y0.current = null; if (Math.abs(d) > 24) giu.set(d > 0); } };
  return (
    <div className={`pp bsheet${gold ? " gold" : ""}${giu ? " mobile" : ""}${giu?.chiuso ? " giu" : ""}`} data-testid="sheet">
      <span className="bgrip" />{gold && <i className="shb" aria-hidden><MegaIcon s={30} /></i>}
      <div className="bhd" {...trascina}>
        <b>{gold && ts("bui.sei")}{title}{sub && <small>{sub}</small>}</b>
        {ui && <>
          <button className="bib" onClick={ui.chat} aria-label={ui.unread ? ts("bui.chat.n", { n: ui.unread }) : ts("bui.chat")} data-testid="chat-open">💬{ui.unread > 0 && <i data-testid="chat-unread">{ui.unread > 9 ? "9+" : ui.unread}</i>}</button>
          <button className="bib" onClick={ui.rank} aria-label={ts("bui.classifica")} data-testid="standings-btn">🏆</button>
          <button className="bib" onClick={ui.rules} aria-label={ts("bui.aiuto")} data-testid="legend-btn">i</button>
        </>}
        {giu && <button type="button" className="bib" onClick={() => giu.set(!giu.chiuso)} aria-expanded={!giu.chiuso} aria-label={ts(giu.chiuso ? "bui.apri" : "bui.chiudi")} data-testid="sheet-giu">{giu.chiuso ? "▲" : "✕"}</button>}
      </div>
      {!giu?.chiuso && children}
    </div>
  );
}

/** I tre segnalini del Megafono (CADE, NON CADE, VOTI NULLI!): un tocco li apre grandi. */
export function LuiTray({ view, ui }: { view: PlayerView; ui?: UiCtl | null }) {
  const label = ts("bui.tray.aria", { elenco: view.luiTokens.map((x) => luiLabel(x)).join(", ") });
  return (
    <button className="bltr" onClick={ui?.lui} aria-label={label} data-testid="lui-tray">
      <span className="lab">{t("bui.lui.lab")}</span>
      {view.luiTokens.map((sp) => <span key={sp.slot} className="lt" title={luiLabel(sp)} dangerouslySetInnerHTML={{ __html: luiTok(sp, 34) }} />)}
    </button>
  );
}

export const Row = ({ children }: { children: ReactNode }) => <div className="bcrow">{children}</div>;

/** Messaggio di attesa al centro della scena. */
export function WaitCard({ text, sub }: { text: string; sub?: string }) {
  return <div className="bwait" data-testid="waiting"><div className="pp"><b>{text}</b>{sub && <small>{sub}</small>}</div></div>;
}

/** Popup sul segnalino posato sulla Torre (tocco sul gettone durante il voto): il Megafono vede il suo, gli altri i tre possibili (non dice quale). */
export function LuiInfo({ view, onClose }: { view: PlayerView; onClose: () => void }) {
  const mine = view.marks.filter((m) => m.slot).map((m) => view.luiTokens.find((x) => x.slot === m.slot)!).filter(Boolean), list = mine.length ? mine : view.luiTokens;
  return (
    <div className="bov" onClick={onClose} role="dialog" aria-label={ts("bui.info.titolo")} data-testid="lui-info">
      <div className="pp bpop" onClick={(e) => e.stopPropagation()}>
        <h3>{t("bui.info.titolo")}</h3>
        <div className="hint" style={{ margin: "0 0 6px" }}>{mine.length ? t("bui.info.cnc.mio", { a: view.marks[0]?.position ?? 0 }) : t("bui.info.cnc.altri", { a: view.marks[0]?.position ?? 0 })}</div>
        {list.map((sp) => (
          <div key={sp.slot} className="blrow">
            <span className="tk" dangerouslySetInnerHTML={{ __html: luiTok(sp, 64) }} />
            <div><b>{luiLabel(sp)}</b><small>{luiEffectHow(sp)}</small></div>
          </div>
        ))}
        <div className="hint" style={{ margin: "6px 0 10px" }}>{t("bui.info.nota.cnc")}</div>
        <button className="bt pap" style={{ fontSize: 18, padding: 10, width: "100%" }} onClick={onClose} data-testid="lui-info-close">{t("bui.chiudi")}</button>
      </div>
    </div>
  );
}

/** Popup dei segnalini in grande. */
export function LuiPopup({ view, onClose }: { view: PlayerView; onClose: () => void }) {
  return (
    <div className="bov" onClick={onClose} role="dialog" aria-label={ts("bui.popup.titolo")} data-testid="lui-popup">
      <div className="pp bpop" onClick={(e) => e.stopPropagation()}>
        <h3>{t("bui.popup.titolo")}</h3>
        {view.luiTokens.map((sp) => (
          <div key={sp.slot} className="blrow">
            <span className="tk" dangerouslySetInnerHTML={{ __html: luiTok(sp, 76) }} />
            <div><b>{luiLabel(sp)}</b><small>{luiEffectHow(sp)}</small></div>
            <span className="pt">{sp.pts > 0 ? `+${sp.pts}` : "0"}</span>
          </div>
        ))}
        <div className="hint" style={{ margin: "6px 0 10px" }}>{t("bui.popup.nota.cnc")}</div>
        <button className="bt pap" style={{ fontSize: 18, padding: 10, width: "100%" }} onClick={onClose} data-testid="lui-popup-close">{t("bui.chiudi")}</button>
      </div>
    </div>
  );
}
