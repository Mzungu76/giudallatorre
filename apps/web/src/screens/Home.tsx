import { useEffect, useMemo, useState } from "react";
import { Stage, Btn, FAST, navigate, useStage } from "../ui.tsx";
import { IntroSlides } from "../components/Intro.tsx";
import HomeTools from "../components/HomeTools.tsx";
import { t } from "../lib/testi.ts";
import { useCatalogo } from "../lib/espansioni.ts";
import { dayId, loadTorre, nuovaTorre } from "../lib/torre.ts";
import GameIcon from "../components/GameIcon.tsx";
import HomeCarte, { POSTI_HOME } from "../components/HomeCarte.tsx";
import { Uccelli } from "../components/Uccelli.tsx";
import { skyLifeHtml, cloudBankHtml } from "../scene/clouds.ts";

export default function Home() {
  const cat = useCatalogo(), novita = !!cat?.mazzi.some((m) => m.stato === "vendita" && m.novita), [how, setHow] = useState(false), [nuova, setNuova] = useState(() => nuovaTorre(loadTorre(), dayId()));
  useEffect(() => {   // la nuova Torre compare a mezzanotte e un minuto, anche con l'app aperta
    const f = () => setNuova(nuovaTorre(loadTorre(), dayId())), i = setInterval(f, 20_000);
    document.addEventListener("visibilitychange", f); window.addEventListener("focus", f);
    return () => { clearInterval(i); document.removeEventListener("visibilitychange", f); window.removeEventListener("focus", f); };
  }, []);
  return (
    <Stage bg="sky" testId="home">
      <HomeScena>
        <div className="logo">
          <div className="l1">{t("home.l1")}</div><div className="l2">{t("home.l2")}</div><div className="l3">{t("home.l3")}</div>
        </div>
        <HomeCarte />
        <img alt="" src="/scene/tower_pop.webp" style={{ position: "absolute", left: 36, top: 316, width: 300, zIndex: 6 }} />
      </HomeScena>
      <div className="home-dock" data-testid="home-dock">
        <button type="button" className="hd" onClick={() => navigate("/crea?flash=1")} data-testid="go-flash"><i><GameIcon name="fulmine" size={38} /></i><b>{t("home.flash")}</b></button>
        <button type="button" className={`hd y${nuova ? " tn" : ""}`} onClick={() => navigate("/torre")} data-testid="go-torre"><i><GameIcon name="torre" size={38} /></i><b>{t("home.t.giorno")}</b>{nuova && <em data-testid="torre-nuova">{t("home.torre.nuova")}</em>}</button>
        <button type="button" className="hd" onClick={() => navigate("/torri/nuova")} data-testid="go-torri-utente"><i><GameIcon name="costruisci" size={38} /></i><b>{t("home.t.torre")}</b></button>
        <button type="button" className="hd y big" onClick={() => navigate("/espansioni")} data-testid="go-espansioni"><i><GameIcon name="mazzo" size={54} /></i><b>{t("home.t.esp")}</b>{novita && <em data-testid="esp-nuove">{t("home.esp.nuove")}</em>}</button>
      </div>
      <div className="home-btns">
        <Btn onClick={() => navigate("/crea")} testId="go-create">{t("home.crea")}</Btn>
        <Btn kind="red" onClick={() => navigate("/entra")} testId="go-join">{t("home.entra")}</Btn>
      </div>
      <HomeTools onHow={() => setHow(true)} />
      <div className="credit" data-testid="credit">{t("home.credito")}</div>
      {how && <IntroSlides onClose={() => setHow(false)} />}
    </Stage>
  );
}

/** Cielo vivo (nuvole che scorrono, uccellini) e banco di nuvole in basso, dietro e davanti alla torre della Home. */
function HomeScena({ children }: { children: React.ReactNode }) {
  const { H } = useStage(), cielo = useMemo(() => skyLifeHtml(!FAST), []), banco = useMemo(() => cloudBankHtml(0), []);
  const posatoi = useMemo(() => [...POSTI_HOME.flatMap((p, i) => [{ x: p.x + p.w * 0.3, y: p.y - 1, id: `c${i}` }, { x: p.x + p.w * 0.72, y: p.y - 1, id: `c${i}` }]), { x: 58, y: 330 }, { x: 98, y: 322 }, { x: 274, y: 322 }, { x: 316, y: 332 }], []);
  return (
    <>
      <div className="hs-cielo" style={{ height: H }} dangerouslySetInnerHTML={{ __html: cielo }} />
      {children}
      <Uccelli posatoi={posatoi} n={6} z={8} h={H} />
      <div className="hs-banco" style={{ top: H - 150, height: 160 }} dangerouslySetInnerHTML={{ __html: banco }} />
    </>
  );
}
