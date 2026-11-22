import { useEffect, useState } from "react";
import { canPromptInstall, isIOS, isStandalone, promptInstall, shareApp, subscribeInstall } from "../lib/install.ts";
import { t, ts } from "../lib/testi.ts";
import { useAudio } from "../lib/audio.ts";
import { navigate } from "../ui.tsx";

/** Icone in Home: audio acceso/spento, condividi l'app e installa l'app. */
export default function HomeTools({ onHow }: { onHow?: () => void }) {
  const { sound, setSound } = useAudio(), [, force] = useState(0), [msg, setMsg] = useState<string | null>(null), [help, setHelp] = useState(false), [menu, setMenu] = useState(false);
  useEffect(() => subscribeInstall(() => force((n) => n + 1)), []);
  const say = (t: string) => { setMsg(t); setTimeout(() => setMsg(null), 2200); };
  const share = async () => { const r = await shareApp(); if (r === "copied") say(ts("ht.copiato")); else if (r === "failed") say(ts("ht.fallito")); };
  const install = async () => { if (!(await promptInstall())) setHelp(true); };
  const vai = (f: () => void) => () => { setMenu(false); f(); };
  return (
    <>
      <button onClick={() => setSound(!sound)} aria-label={sound ? ts("help.suoni.off") : ts("help.suoni.on")} title={sound ? ts("help.suoni.off") : ts("help.suoni.on")} data-testid="sound-toggle-home" className="home-sound">{sound ? "🔊" : "🔇"}</button>
      <button onClick={() => setMenu(!menu)} aria-expanded={menu} aria-label={ts("home.menu.aria")} data-testid="go-menu" className={`home-menu${menu ? " on" : ""}${canPromptInstall() ? " ready" : ""}`}>☰ {t("home.menu")}</button>
      {menu && <div className="home-over" onClick={() => setMenu(false)} />}
      {menu && (
        <div className="home-pop" role="menu" data-testid="home-menu">
          <button role="menuitem" onClick={vai(() => navigate("/statistiche"))} data-testid="go-stats">📊 {t("ht.stat")}</button>
          <button role="menuitem" onClick={vai(() => navigate("/espansioni"))} data-testid="go-espansioni">📦 {t("esp.home.aria")}</button>
          <button role="menuitem" onClick={vai(() => { void share(); })} data-testid="share-app">🔗 {t("ht.condividi")}</button>
          {!isStandalone() && <button role="menuitem" onClick={vai(() => { void install(); })} data-testid="install-app">⬇ {t("ht.installa")}</button>}
          <button role="menuitem" onClick={vai(() => onHow?.())} data-testid="go-how">❓ {t("home.come")}</button>
        </div>
      )}
      {msg && <div className="home-msg" role="status" data-testid="home-msg">{msg}</div>}
      {help && (
        <div className="zoom on" onClick={() => setHelp(false)} role="dialog" aria-label={ts("ht.installa")} data-testid="install-help">
          <div className="sheet" style={{ position: "absolute" }}>
            <h3>{t("ht.installa")}</h3>
            {isIOS()
              ? <p className="hint" style={{ textAlign: "left", fontSize: 15 }}>{t("ht.ios")}</p>
              : <p className="hint" style={{ textAlign: "left", fontSize: 15 }}>{t("ht.altri")}</p>}
            <div className="hint" style={{ textAlign: "center", marginTop: 8 }}>{t("ht.chiudi")}</div>
          </div>
        </div>
      )}
    </>
  );
}
