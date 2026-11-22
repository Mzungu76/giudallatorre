import { useEffect, useState } from "react";
import { Stage, Btn, navigate } from "../ui.tsx";
import { IntroSlides } from "../components/Intro.tsx";
import HomeTools from "../components/HomeTools.tsx";
import { t } from "../lib/testi.ts";
import { dayId, loadTorre, nuovaTorre } from "../lib/torre.ts";
import { cardImage, loadCards } from "../lib/cards.ts";

/** Tre personaggi a caso (con il ritaglio affidabile) da mettere sopra la torre: cambiano a ogni apertura della Home. */
function useTrio(): string[] {
  const [ids, setIds] = useState<string[]>(["/cutouts/p05-i01.webp", "/cutouts/p05-i02.webp", "/cutouts/p05-i03.webp"]);
  useEffect(() => {
    let on = true;
    void loadCards().then(() => fetch("/cards/manifest.json")).then((r) => r.json() as Promise<{ id: string; overlay_of?: string }[]>).then((m) => {
      const buoni = m.filter((c) => !c.overlay_of && cardImage(c.id).cut).map((c) => cardImage(c.id).src), pick: string[] = [];
      while (pick.length < 3 && buoni.length) pick.push(buoni.splice(Math.floor(Math.random() * buoni.length), 1)[0]!);
      if (on && pick.length === 3) setIds(pick);
    }).catch(() => undefined);
    return () => { on = false; };
  }, []);
  return ids;
}

export default function Home() {
  const trio = useTrio();
  const [how, setHow] = useState(false), [nuova, setNuova] = useState(() => nuovaTorre(loadTorre(), dayId()));
  useEffect(() => {   // la nuova Torre compare a mezzanotte e un minuto, anche con l'app aperta
    const f = () => setNuova(nuovaTorre(loadTorre(), dayId())), i = setInterval(f, 20_000);
    document.addEventListener("visibilitychange", f); window.addEventListener("focus", f);
    return () => { clearInterval(i); document.removeEventListener("visibilitychange", f); window.removeEventListener("focus", f); };
  }, []);
  return (
    <Stage bg="sky" testId="home">
      <div className="logo">
        <div className="l1">{t("home.l1")}</div><div className="l2">{t("home.l2")}</div><div className="l3">{t("home.l3")}</div>
      </div>
      <img className="cut stk" alt="" src={trio[0]} style={{ position: "absolute", height: 136, left: 66, top: 283, zIndex: 5 }} />
      <img className="cut stk" alt="" src={trio[1]} style={{ position: "absolute", height: 148, left: 134, top: 262, zIndex: 5 }} />
      <img className="cut stk" alt="" src={trio[2]} style={{ position: "absolute", height: 136, left: 212, top: 283, zIndex: 5 }} />
      <img alt="" src="/scene/tower_pop.webp" style={{ position: "absolute", left: 52, top: 322, width: 261, zIndex: 6 }} />
      <div className="home-btns">
        <Btn onClick={() => navigate("/crea")} testId="go-create">{t("home.crea")}</Btn>
        <Btn kind="red" onClick={() => navigate("/entra")} testId="go-join">{t("home.entra")}</Btn>
        <div className="seg">
          <Btn kind="pap" onClick={() => navigate("/crea?flash=1")} style={{ fontSize: 16, padding: "10px 6px" }} testId="go-flash">⚡ {t("home.flash")}</Btn>
          <Btn kind={nuova ? "mus" : "pap"} onClick={() => navigate("/torre")} className={nuova ? "tn" : ""} style={{ fontSize: 16, padding: "10px 6px" }} testId="go-torre">🏰 {t("home.torre")}{nuova && <i className="tnew" data-testid="torre-nuova">{t("home.torre.nuova")}</i>}</Btn>
        </div>
        <Btn kind="pap" onClick={() => navigate("/torri/nuova")} style={{ fontSize: 16, padding: "10px 6px" }} testId="go-torri-utente">🗼 {t("tu.home.crea")}</Btn>
        <div className="seg">
          <Btn kind="pap" onClick={() => navigate("/crea?solo=1")} style={{ fontSize: 16, padding: "10px 6px" }} testId="go-solo">{t("home.solo")}</Btn>
          <Btn kind="pap" onClick={() => setHow(true)} style={{ fontSize: 16, padding: "10px 6px" }} testId="go-how">{t("home.come")}</Btn>
        </div>
      </div>
      <HomeTools />
      <div className="credit" data-testid="credit">{t("home.credito")}</div>
      {how && <IntroSlides onClose={() => setHow(false)} />}
    </Stage>
  );
}
