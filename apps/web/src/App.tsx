import { useEffect, useState } from "react";
import { useAudio } from "./lib/audio.ts";
import { music } from "./lib/music.ts";
import AvvisoVersione from "./components/AvvisoVersione.tsx";
import Home from "./screens/Home.tsx";
import { CreateScreen, JoinScreen } from "./screens/Forms.tsx";
import RoomScreen from "./screens/Room.tsx";
import DisplayScreen from "./screens/Display.tsx";
import Simulator from "./screens/Simulator.tsx";
import Stats from "./screens/Stats.tsx";
import Espansioni from "./screens/Espansioni.tsx";
import TorreNuova from "./screens/TorreNuova.tsx";
import TorreUtente from "./screens/TorreUtente.tsx";
import Torre from "./screens/Torre.tsx";
import StandingsDemo, { TieDemo, FinalDemo, CharDemo, TerraceDemo, MiniDemo } from "./screens/StandingsDemo.tsx";

type Route = { name: "torre" } | { name: "sim" } | { name: "stats" } | { name: "espansioni" } | { name: "torrenuova" } | { name: "torreutente"; id: string } | { name: "home" } | { name: "create" } | { name: "join"; code: string } | { name: "room"; code: string } | { name: "display"; code: string };
function parse(): Route {
  const p = location.pathname, q = new URLSearchParams(location.search);
  let m: RegExpMatchArray | null;
  if ((m = p.match(/^\/stanza\/([A-Za-z0-9]{5})$/))) return { name: "room", code: m[1]!.toUpperCase() };
  if ((m = p.match(/^\/schermo\/([A-Za-z0-9]{5})$/))) return { name: "display", code: m[1]!.toUpperCase() };
  if (p === "/crea") return { name: "create" };
  if (p === "/statistiche") return { name: "stats" };
  if (p === "/espansioni") return { name: "espansioni" };
  if (p === "/torri/nuova") return { name: "torrenuova" };
  if ((m = p.match(/^\/t\/([a-z0-9]{8})$/))) return { name: "torreutente", id: m[1]! };
  if (p === "/torre" || p === "/oggi") return { name: "torre" };
  if (p === "/intervalli" || p === "/fuoriprogramma") return { name: "sim" };
  if (p === "/entra") return { name: "join", code: (q.get("c") ?? "").toUpperCase().slice(0, 5) };
  return { name: "home" };
}
export default function App() {
  const [route, setRoute] = useState<Route>(parse);
  // musica di sottofondo dall'apertura dell'app (non sul grande schermo TV né nel simulatore)
  const { sound, volume } = useAudio(), quiet = route.name === "display" || route.name === "sim";
  useEffect(() => { music.level(volume); }, [volume]);
  useEffect(() => { music.play(sound && !quiet ? "musica-tema.mp3" : null); }, [sound, quiet]);
  useEffect(() => { const f = () => setRoute(parse()); window.addEventListener("popstate", f); return () => window.removeEventListener("popstate", f); }, []);
  if (import.meta.env.DEV && location.pathname === "/__classifica") return <StandingsDemo />;
  if (import.meta.env.DEV && location.pathname === "/__personaggio") return <CharDemo />;
  if (import.meta.env.DEV && location.pathname === "/__terrazza") return <TerraceDemo />;
  if (import.meta.env.DEV && location.pathname === "/__intervallo") return <MiniDemo />;
  if (import.meta.env.DEV && location.pathname === "/__finale") return <FinalDemo />;
  if (import.meta.env.DEV && location.pathname === "/__pareggio") return <TieDemo />;
  // l'avviso di nuova versione non interrompe chi gioca o sta creando qualcosa
  return <><Schermata route={route} /><AvvisoVersione fermo={!["home", "stats", "espansioni", "torreutente"].includes(route.name)} /></>;
}
function Schermata({ route }: { route: Route }) {
  switch (route.name) {
    case "sim": return <Simulator />;
    case "stats": return <Stats />;
    case "espansioni": return <Espansioni />;
    case "torrenuova": return <TorreNuova />;
    case "torreutente": return <TorreUtente key={route.id} id={route.id} />;
    case "torre": return <Torre />;
    case "create": return <CreateScreen />;
    case "join": return <JoinScreen initialCode={route.code} />;
    case "room": return <RoomScreen key={route.code} code={route.code} />;
    case "display": return <DisplayScreen key={route.code} code={route.code} />;
    default: return <Home />;
  }
}
