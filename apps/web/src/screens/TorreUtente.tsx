import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Stage, Btn, Toast, FAST, navigate, useNow, useStage, PLAYER_COLORS } from "../ui.tsx";
import { useAudio } from "../lib/audio.ts";
import { sfx } from "../lib/sfx.ts";
import { Terrace } from "../components/Terrace.tsx";
import Zoom from "../components/Zoom.tsx";
import SceneHost from "../components/SceneHost.tsx";
import { ResultMarks } from "../components/ResultsView.tsx";
import { sunk, visibleRect } from "../lib/results.ts";
import type { SceneApi } from "../scene/fallScene.ts";
import { BSheet, PhrasePill, Row } from "../components/BUi.tsx";
import { luiTok, terracePos } from "../scene/draw.ts";
import { useCards } from "../lib/cards.ts";
import { isIOS, isStandalone } from "../lib/install.ts";
import { adminDi, annullaTorre, cambiaVotoTorre, esitoMio, righeClassifica, nickSalvato, salvaNick, attivaPush, chiavePush, pushAttivo, pushSupportato, chiudiTorre, confermaEta, erroreTorre, etaConfermata, linkTorre, nickTorre, resta, segnalaTorre, vediTorre, votaTorre } from "../lib/torriUtente.ts";
import type { VistaTorre } from "../lib/torriUtente.ts";
import { disegnaTorre } from "../lib/torriOg.ts";
import { cardFull } from "../lib/cards.ts";
import { t, ts } from "../lib/testi.ts";
import type { TestoKey } from "../lib/testi.ts";

const specDi = (e: string) => ({ slot: "s", k: 1, pts: e === "cade" ? 4 : e === "noncade" ? 2 : 0, effect: e });
/** Percentuali di voto sulle carte (a torre chiusa), mai sopra le facce: sul fondo della parte visibile di ogni carta; sulle carte che cadono, a cavallo del bordo esterno (sotto c'è la freccia, sopra la faccia). */
function Percentuali({ n, pct, cadono, nulla }: { n: number; pct: number[]; cadono: number[]; /** La carta con VOTI NULLI!: la percentuale si vede barrata. */ nulla: number }) {
  const { ts: sc, ty } = useStage(), pos = useMemo(() => sunk(terracePos(n, n > 4), cadono), [n, cadono]);
  return <>{Object.keys(pos).map((i) => { const k = Number(i), num = k + 1, ann = num === nulla && !!pct[k], rect = visibleRect(pos, k), cade = cadono.includes(num), sinistra = rect.x + rect.w / 2 < 186;
    const cx = cade ? (sinistra ? rect.x + 2 : rect.x + rect.w - 2) : rect.x + rect.w / 2, cy = cade ? rect.y + rect.h * 0.62 : rect.y + rect.h - 5;
    const x = (cx - 186) * sc + 186, y = (cy - 300) * sc + 300 + ty - (cade ? 11 : ann ? 29 : 22);
    return <div key={i} className={`tu-pct${cade ? " fall" : ""}${ann ? " ann" : ""}`} style={{ left: x, top: y }} data-testid={`tu-pct-${num}`}>{ann ? <><s>{pct[k]}%</s><small>{ts("tu.pct.ann")}</small></> : <>{pct[k] ?? 0}%</>}</div>; })}</>;
}
type Riga = NonNullable<VistaTorre["risultati"]>["classifica"][number];
const Mini = ({ v, pos }: { v: VistaTorre; pos: number }) => <span className="tu-mini" role="img" aria-label={ts("rv.carta.aria", { n: pos })}><img src={cardFull(v.carte[pos - 1]!)} alt="" loading="lazy" /><em>{pos}</em></span>;
/** Una riga della classifica: posto, nome, voto annullato, carta votata e punti. */
const RigaClass = ({ x, v, salto }: { x: Riga; v: VistaTorre; salto?: boolean }) => (
  <li className={`${x.tu ? "tu" : ""}${salto ? " salto" : ""}${x.ordine === 1 && x.punti > 0 ? " vince" : ""}`}><i>{x.ordine}</i>
    <span>{x.ordine === 1 && x.punti > 0 ? "🏆 " : ""}{x.nick}{x.tu ? ` ${ts("tu.tu")}` : ""}{x.annullato && <small>{ts("tu.class.ann")}</small>}</span>
    {!!x.pos && <Mini v={v} pos={x.pos} />}<b>{x.punti}</b></li>
);
/** Tutti i votanti a pieno schermo; il creatore sta in fondo, fuori classifica. */
function Votanti({ v, r, onClose }: { v: VistaTorre; r: NonNullable<VistaTorre["risultati"]>; onClose: () => void }) {
  return (
    <div className="tu-tutti" role="dialog" aria-label={ts("tu.class.t")} data-testid="tu-tutti">
      <div className="tu-tutti-h"><h3>{t("tu.class.t")}</h3><button type="button" className="bib big" onClick={onClose} aria-label={ts("tu.class.chiudi")} data-testid="tu-tutti-x">✕</button></div>
      {!v.palesi && <p>{t("tu.class.segreti")}</p>}
      <ol className="tu-class">
        {r.classifica.map((x) => <RigaClass key={x.ordine} x={x} v={v} />)}
        {!r.classifica.length && <li className="vuota">{t("tu.ris.nessuno")}</li>}
        {v.palesi && <li className="crea" data-testid="tu-riga-creatore"><i>📣</i><span>{ts("tu.class.creatore")}<small>{ts("tu.class.fuori")}</small></span><Mini v={v} pos={r.votoAutore} /></li>}
      </ol>
    </div>
  );
}
const tempo = (ms: number) => { const r = resta(ms); return r.g ? ts("tu.t.gh", { g: r.g, h: r.h }) : r.h ? ts("tu.t.hm", { h: r.h, m: r.m }) : ts("tu.t.m", { m: Math.max(1, r.m) }); };
const tok = (e: string | null, sz = 30) => <span className="tu-tk" style={{ width: sz, height: sz }} dangerouslySetInnerHTML={{ __html: luiTok(e ? specDi(e) as never : null, sz, !e) }} />;
/** Prima di votare (Con Lui!): in tre secondi, cos'è il segnalino e quanto si rischia. */
function Regole() {
  return (
    <div className="tu-reg" data-testid="tu-reg">
      <div className="tu-reg-base"><span>{t("tu.reg.base1")}</span><span>{t("tu.reg.base2")}</span></div>
      <div className="tu-reg-lui">
        <div className="tu-reg-h">{tok(null, 34)}<span><b>{t("tu.reg.t")}</b><small>{t("tu.reg.x")}</small></span></div>
        <div className="tu-reg-3">
          {(["cade", "noncade", "nulli"] as const).map((e) => <div key={e} className={`tu-reg-${e}`}>{tok(e, 50)}<span>{ts(`tu.reg.${e}.x` as TestoKey)}</span></div>)}
        </div>
      </div>
    </div>
  );
}
/** Risultati Con Lui!: da dove vengono i punti, con la scommessa del creatore scoperta (ci ha preso o era un bluff). */
function Scontrino({ es, r }: { es: NonNullable<ReturnType<typeof esitoMio>>; r: NonNullable<VistaTorre["risultati"]> }) {
  const e = r.effetto ?? "nulli", mia = es.pos === r.posSegnalino, esito = e === "nulli" ? "annulla" : r.segnalinoCaduta === (e === "cade") ? "ok" : "bluff";
  return (
    <div className="tu-sc" data-testid="tu-scontrino">
      <div className={`tu-sc-r${es.caduta ? "" : " zero"}`}><span>{ts(es.annullato ? "tu.sc.carta.ann" : es.caduta ? "tu.sc.carta.si" : "tu.sc.carta.no")}</span><em>{es.ptCarta ? `+${es.ptCarta}` : "0"}</em></div>
      <div className={`tu-sc-lui ${esito}`}>
        <div className="tu-sc-h">{tok(e, 32)}<span><b>{ts("tu.sc.lui.t")}</b><small>{ts(`tu.sc.punta.${e}` as TestoKey, { p: r.posSegnalino ?? 0 })}</small></span><i>{ts(`tu.sc.esito.${esito}` as TestoKey)}</i></div>
        <div className={`tu-sc-r${es.ptSeg ? "" : " zero"}`}><span>{ts(es.annullato ? "tu.sc.tuo.ann" : mia ? (es.ptSeg ? "tu.sc.tuo.si" : "tu.sc.tuo.no0") : "tu.sc.tuo.no")}</span><em>{es.ptSeg ? `+${es.ptSeg}` : "0"}</em></div>
      </div>
    </div>
  );
}
/** «Hai vinto / Hai perso» e dove si è votato: torre semplice (vince chi vota una carta caduta) e Con Lui! (punti e posto in classifica). */
function Verdetto({ es, r, senzaScontrino }: { es: NonNullable<ReturnType<typeof esitoMio>>; r: NonNullable<VistaTorre["risultati"]>; senzaScontrino?: boolean }) {
  const c0 = r.classifica[0], c1 = r.classifica[1], vincitore = c0 && c0.punti > 0 ? c0 : null, parita = !!vincitore && !!c1 && c1.punti === c0!.punti;
  const classe = es.vinto === null ? "neutro" : es.vinto ? "vinto" : "perso", titolo = es.vinto === null ? (r.semplice ? t("tu.v.tuo") : vincitore ? t("tu.v.vince", { n: vincitore.nick }) : t("tu.v.nessuno")) : es.vinto ? t("tu.v.vinto") : t("tu.v.perso");
  const dove = t(es.annullato ? "tu.v.annullato" : es.caduta ? "tu.v.cade" : "tu.v.nocade", { c: es.pos });
  return (
    <>
      <div className={`tu-verd ${classe}`} data-testid="tu-verdetto" data-esito={classe}>
        <b>{titolo}</b>
        <span>{dove}</span>
        {es.vinto === null && vincitore && <span>{t(vincitore.punti === 1 ? "tu.v.vince.p1" : "tu.v.vince.p", { p: vincitore.punti })}</span>}
        {es.punti !== null && <span data-testid="tu-verd-punti">{t(es.punti === 1 ? "tu.v.punto" : "tu.v.punti", { p: es.punti, n: es.posto ?? 0, m: es.di ?? 0 })}</span>}
        {(es.pariPrima || parita) && <small>{t("tu.v.pari")}</small>}
      </div>
      {es.punti !== null && !senzaScontrino && <Scontrino es={es} r={r} />}
    </>
  );
}
const frasePill = (v: VistaTorre) => ({ mode: "card", text: `Oggi ${v.verbo ?? "sale"} sulla torre ${v.frase ?? ""}` }) as never;

/** La pagina di una torre condivisa (`/t/<id>`): conferma dell'età, voto, nickname, risultati; per l'autore anche condivisione e gestione. */
export default function TorreUtente({ id }: { id: string }) {
  const ready = useCards(), now = useNow(1000), admin = useMemo(() => adminDi(id), [id]);
  const [v, setV] = useState<VistaTorre | null>(null), [errore, setErrore] = useState<string | null>(null), [nf, setNf] = useState(false), [sel, setSel] = useState(0), [busy, setBusy] = useState(false), [cambio, setCambio] = useState(false), [giu, setGiu] = useState(false);
  const [caduta, setCaduta] = useState(() => { try { return FAST || localStorage.getItem(`gdt.tuCad.${id}`) === "1"; } catch { return FAST; } }), [rivedi, setRivedi] = useState(false), [classOn, setClassOn] = useState(false), [tutti, setTutti] = useState(false), [nickV, setNickV] = useState(nickSalvato), apiRef = useRef<SceneApi | null>(null);
  const [chiave, setChiave] = useState<string | null>(null), [push, setPush] = useState<"idle" | "busy" | "ok" | "negato" | "errore">(() => (pushAttivo(id) ? "ok" : "idle")), { sound } = useAudio(), [festa, setFesta] = useState(false), [avviso, setAvviso] = useState(false), [nickSt, setNickSt] = useState<null | { ok: boolean; testo: string }>(null), [info, setInfo] = useState(false), [nick, setNick] = useState(""), [msg, setMsg] = useState<string | null>(null), [eta, setEta] = useState(() => etaConfermata()), [segn, setSegn] = useState(false), [chiudi, setChiudi] = useState<null | "motivo" | "conferma">(null), [motivo, setMotivo] = useState("errore"), [conf, setConf] = useState("");
  const carica = useCallback(() => vediTorre(id, admin).then((x) => { setV(x); setNf(false); }).catch((e: { code?: string }) => { if (e?.code === "NON_TROVATA") setNf(true); else setErrore(erroreTorre(e)); }), [id, admin]);
  useEffect(() => { void carica(); }, [carica]);
  useEffect(() => { if (v?.stato === "aperta" && now >= v.chiude) void carica(); }, [now > 0 && v ? now >= v.chiude : false]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!msg) return undefined; const x = setTimeout(() => setMsg(null), 3200); return () => clearTimeout(x); }, [msg]);
  useEffect(() => { void chiavePush().then(setChiave); }, []);
  const iosDaInstallare = chiave !== null && isIOS() && !isStandalone(), pushPossibile = chiave !== null && pushSupportato() && !iosDaInstallare;
  const attiva = async () => { if (!chiave || push === "busy") return; setPush("busy"); const r = await attivaPush(id, chiave); setPush(r); if (r === "ok") { toast(ts("tu.push.fatto")); try { navigator.vibrate?.(30); } catch { /* niente */ } } else toast(ts(r === "negato" ? "tu.push.negato" : "tu.push.errore")); };
  const chiudiInfo = () => { setInfo(false); try { localStorage.setItem("gdt.tuInfo", "1"); } catch { /* niente */ } };
  // la prima volta, a chi arriva da un link a una torre semplice, la spiegazione si apre da sola (con Lui! basta il riquadro delle regole sopra il voto) (dopo la conferma dell'età)
  useEffect(() => { if (!v || !v.semplice || v.autore || v.stato !== "aperta" || v.mioVoto != null || (v.eta >= 14 && eta < v.eta)) return; try { if (!localStorage.getItem("gdt.tuInfo")) setInfo(true); } catch { /* niente */ } }, [v?.id, eta]); // eslint-disable-line react-hooks/exhaustive-deps
  const toast = (s: string) => setMsg(s);
  const puoCambiare = v?.stato === "aperta" && !v.autore && v.mioVoto != null && !!v.cambiaFino && now < v.cambiaFino;
  useEffect(() => { if (!cambio || puoCambiare) return; setCambio(false); setSel(0); if (v?.stato === "aperta" && now < v.chiude) toast(ts("tu.err.CAMBIO_SCADUTO")); }, [cambio, puoCambiare]); // eslint-disable-line react-hooks/exhaustive-deps
  const fallita = (e: unknown) => toast(erroreTorre(e));
  const ok = async (f: () => Promise<unknown>) => { if (busy) return; setBusy(true); try { await f(); await carica(); } catch (e) { fallita(e); } setBusy(false); };

  const testo = (vv: VistaTorre) => ts("tu.share.testo", { eta: vv.eta >= 10 ? `${vv.eta}+ ` : "" });
  const condividi = async (come: "wa" | "tg" | "sys" | "copia") => {
    if (!v) return; const link = linkTorre(id), txt = testo(v);
    if (come === "wa") window.open(`https://wa.me/?text=${encodeURIComponent(`${txt} ${link}`)}`, "_blank", "noopener");
    else if (come === "tg") window.open(`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(txt)}`, "_blank", "noopener");
    else if (come === "sys" && navigator.share) { try { await navigator.share({ title: ts("tu.og.titolo"), text: txt, url: link }); } catch { /* annullato */ } }
    else { try { await navigator.clipboard.writeText(link); toast(ts("tu.copiato")); } catch { toast(link); } }
  };
  const storia = async () => {
    if (!v?.frase) return; setBusy(true);
    try { const blob = await disegnaTorre({ carte: v.carte, frase: v.frase, verbo: v.verbo ?? "sale", eta: v.eta, chiude: v.chiude, formato: "storia" }), file = new File([blob], `torre-${id}.jpg`, { type: "image/jpeg" });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], url: linkTorre(id) }); else { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); } } catch { /* annullato */ }
    setBusy(false);
  };
  const ics = () => { if (!v) return; const f = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d+/, ""), s = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//GDT//IT", "BEGIN:VEVENT", `UID:${id}@giudallatorre`, `DTSTAMP:${f(Date.now())}`, `DTSTART:${f(v.chiude)}`, `DTEND:${f(v.chiude + 900_000)}`, `SUMMARY:${ts("tu.ics.titolo")}`, `DESCRIPTION:${linkTorre(id)}`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([s], { type: "text/calendar" })); a.download = `torre-${id}.ics`; a.click(); };

  if (nf || v?.stato === "annullata" || v?.stato === "nascosta") return (
    <Stage bg="sky" testId="tu-vuota"><div className="tu-msg"><h2>{t(nf ? "tu.nf.t" : v!.stato === "annullata" ? "tu.ann.t" : "tu.nas.t")}</h2><p>{t(nf ? "tu.nf.x" : v!.stato === "annullata" ? "tu.ann.x" : "tu.nas.x")}</p>
      <Btn onClick={() => navigate("/torri/nuova")} testId="tu-crea">{t("tu.crea")}</Btn><Btn kind="pap" onClick={() => navigate("/")}>{t("tu.home")}</Btn></div></Stage>
  );
  if (!v) return <Stage bg="sky" testId="tu-carico"><div className="tu-msg"><p>{errore ?? t("tu.carico")}</p>{errore && <Btn onClick={() => { setErrore(null); void carica(); }}>{t("tu.riprova")}</Btn>}</div></Stage>;
  if (v.eta >= 14 && eta < v.eta && !v.autore) return (
    <Stage bg="sky" testId="tu-eta"><div className="tu-msg"><span className="tu-age" data-testid="tu-age">{v.eta}+</span><h2>{t("tu.eta.t")}</h2><p>{t("tu.eta.x", { eta: v.eta })}</p>
      <Btn onClick={() => { confermaEta(v.eta); setEta(v.eta); }} testId="tu-eta-si">{t("tu.eta.si", { eta: v.eta })}</Btn><Btn kind="pap" onClick={() => navigate("/")} testId="tu-eta-no">{t("tu.eta.no")}</Btn><small>{t("tu.eta.nota")}</small></div></Stage>
  );

  const chiusa = v.stato === "chiusa" && !!v.risultati, n = v.carte.length, r = v.risultati, mioVoto = v.mioVoto ?? null, restoMs = v.chiude - now;
  const inScena = chiusa && !!r && r.cadono.length > 0 && (!caduta || rivedi), es = chiusa ? esitoMio(v) : null;
  const fineScena = () => { setCaduta(true); setRivedi(false); try { localStorage.setItem(`gdt.tuCad.${id}`, "1"); } catch { /* niente */ } };
  let seed = 7; for (const c of id) seed = (seed * 31 + c.charCodeAt(0)) | 0; seed = Math.abs(seed);
  const marks = chiusa && r?.effetto && r.posSegnalino ? [{ pos: r.posSegnalino, spec: specDi(r.effetto) as never }] : !chiusa && v.posSegnalino ? [{ pos: v.posSegnalino, spec: null }] : null;
  const cambia = cambio && puoCambiare, vota = !chiusa && !v.autore && (mioVoto === null || cambia), titolo = chiusa ? t("tu.ris.t") : v.autore ? t("tu.aut.t") : cambia ? t("tu.cambia.t") : vota ? t("tu.vota.t") : t("tu.dopo.t");
  const votaOra = () => { const pos = sel; if (!pos) return; void ok(async () => { if (!v.semplice) { await votaTorre(id, pos, nickV); salvaNick(nickV.trim()); } else await votaTorre(id, pos); setSel(0); setGiu(false); sfx.stamp(sound); try { navigator.vibrate?.(40); } catch { /* niente */ } if (FAST) setAvviso(true); else { setFesta(true); setTimeout(() => { setFesta(false); setAvviso(true); }, 1500); } }); };
  const cambiaOra = () => { const pos = sel; if (!pos) return; if (pos === mioVoto) { setSel(0); setCambio(false); return; }
    void ok(async () => { try { await cambiaVotoTorre(id, pos); } catch (e) { setSel(0); setCambio(false); void carica(); throw e; } setV((x) => x && { ...x, mioVoto: pos }); setSel(0); setCambio(false); sfx.stamp(sound); toast(ts("tu.cambia.ok", { n: pos })); try { navigator.vibrate?.(40); } catch { /* niente */ } }); };
  const chiusuraAnticipo = async () => { if (!admin) return; setBusy(true); try { await chiudiTorre(id, admin, motivo, conf); setChiudi(null); setConf(""); await carica(); } catch (e) { fallita(e); } setBusy(false); };
  if (inScena && r && ready) return (
    <Stage bg="sky" testId="tu-scena"><SceneHost cardIds={v.carte} cue={{ fallPositions: r.cadono, seed }} sound={sound} onDone={fineScena} apiRef={apiRef} />
      <button className="skip" onClick={() => apiRef.current?.skip()} data-testid="tu-salta">{ts("g.salta")}</button></Stage>
  );
  return (
    <Stage bg="sky" testId="tu">
      {ready && <Terrace cardIds={v.carte} spread={n > 4} selected={chiusa ? null : vota ? sel || mioVoto : mioVoto} marks={marks} votes={es ? [{ p: es.pos, c: PLAYER_COLORS[0]!, mega: !!v.autore }] : undefined} sink={chiusa && r ? r.cadono : undefined} onPick={vota ? (p) => setSel(p) : undefined} />}
      {chiusa && r && r.cadono.length > 0 && <ResultMarks still spread={n > 4} sink={r.cadono} n={n} fallen={r.cadono} />}
      {chiusa && r && <Percentuali n={n} pct={r.percento} cadono={r.cadono} nulla={r.effetto === "nulli" ? r.posSegnalino ?? 0 : 0} />}
      <div className="bl">
        <div className="tu-top" style={{ pointerEvents: "auto" }}><span className="chip" data-testid="tu-stato">{chiusa ? t("tu.chiusa") : t("tu.chiude", { t: tempo(restoMs) })}</span><span className="tu-dx">{v.eta >= 10 && <span className="tu-age sm">{v.eta}+</span>}<button type="button" className="tu-ib" onClick={() => setInfo(true)} aria-label={ts("tu.info.aria")} data-testid="tu-info">i</button></span></div>
        <PhrasePill phrase={frasePill(v)} megaName="" />
        <div className="bsp" />
        <BSheet giu={vota && (cambia || v.semplice) ? undefined : { chiuso: giu, set: setGiu }} title={titolo} sub={chiusa && v.scadeDati ? t("tu.ris.scade", { t: tempo(v.scadeDati - now) }) : cambia ? t("tu.cambia.x", { n: mioVoto ?? 0 }) : vota ? t(v.semplice ? "tu.vota.x.s" : v.palesi ? "tu.vota.x.p" : "tu.vota.x") : v.autore ? (v.numVoti !== null ? t("tu.aut.x", { n: v.numVoti }) : t(v.votato ? "tu.aut.xp" : "tu.aut.x0")) : t("tu.dopo.x", { t: tempo(restoMs) })}>
          {vota && !cambia && !v.semplice && <><Regole /><Btn kind="mus" onClick={() => setGiu(true)} style={{ fontSize: 16, padding: "9px 6px" }} testId="tu-carte">{t("tu.reg.carte")}</Btn></>}
          {cambia && <>{!v.semplice && <span className="hint" data-testid="tu-cambia-ora">{t("tu.cambia.ora")}</span>}
            <Btn kind="pap" onClick={() => { setCambio(false); setSel(0); }} style={{ fontSize: 15, padding: "8px 6px" }} testId="tu-cambia-no">{t("tu.cambia.no", { n: mioVoto ?? 0 })}</Btn></>}
          {!vota && !chiusa && !v.autore && <>
            {puoCambiare && <Btn kind="pap" disabled={busy} onClick={() => { setSel(0); setCambio(true); }} style={{ fontSize: 15, padding: "8px 6px" }} testId="tu-cambia">{t("tu.cambia.btn", { t: tempo((v.cambiaFino ?? 0) - now) })}</Btn>}
            {!v.semplice && <div className="tu-nick"><input value={nick || v.mioNick || ""} maxLength={20} onChange={(e) => { setNick(e.target.value); setNickSt(null); }} className={nickSt ? (nickSt.ok ? "ok" : "no") : ""} placeholder={ts("tu.nick.ph")} aria-label={ts("tu.nick.ph")} data-testid="tu-nick" />
              <Btn kind={nickSt?.ok ? "mus" : "pap"} disabled={busy} onClick={() => void (async () => { if (busy) return; setBusy(true); try { const r = await nickTorre(id, nick || v.mioNick || ""); setNickSt({ ok: true, testo: r.nick === "Anonimo" ? ts("tu.nick.anon") : ts("tu.nick.come", { nick: r.nick }) }); setNick(r.nick === "Anonimo" ? "" : r.nick); try { navigator.vibrate?.(25); } catch { /* niente */ } await carica(); } catch (e) { setNickSt({ ok: false, testo: erroreTorre(e) }); } setBusy(false); })()} style={{ fontSize: 15, padding: "8px 10px" }} testId="tu-nick-ok">{nickSt?.ok ? t("tu.nick.salvato") : t("tu.nick.salva")}</Btn></div>}
            {!v.semplice && nickSt && <div className={`tu-fb ${nickSt.ok ? "ok" : "no"}`} role="status" data-testid="tu-nick-fb">{nickSt.testo}</div>}
            {pushPossibile && (push === "ok" ? <div className="tu-fb ok" role="status" data-testid="tu-push-ok">{t("tu.push.attive")}</div> : <Btn kind="mus" disabled={push === "busy"} onClick={() => void attiva()} style={{ fontSize: 15, padding: "8px 6px" }} testId="tu-push">{t("tu.push.btn")}</Btn>)}
            <Row><Btn kind="pap" onClick={ics} style={{ fontSize: 14, padding: "8px 4px" }} testId="tu-ics">{t("tu.ricorda")}</Btn><Btn kind="pap" onClick={() => navigate("/torri/nuova")} style={{ fontSize: 14, padding: "8px 4px" }}>{t("tu.crea")}</Btn></Row>
          </>}
          {chiusa && r && <>
            {es && <Verdetto es={es} r={r} senzaScontrino={classOn} />}
            {!(es && classOn) && <div className="tu-ris" data-testid="tu-ris"><b>{r.cadono.length ? t("tu.ris.cade", { c: r.cadono.join(", "), p: r.percento[r.cadono[0]! - 1] ?? 0 }) : t("tu.ris.nessuna")}</b>
              {r.semplice ? <span>{t("tu.ris.indovinato", { p: r.indovinato })}{r.totale !== null ? ` · ${ts("tu.ris.tot", { n: r.totale })}` : ""}</span>
                : <span>{es ? "" : t("tu.ris.seg", { s: ts(`lui.e.${r.effetto ?? "nulli"}` as TestoKey), p: r.posSegnalino ?? 0, ok: ts(r.segnalinoCaduta === (r.effetto === "cade") ? "tu.ris.si" : "tu.ris.no") })}{r.totale !== null ? `${es ? "" : " · "}${ts("tu.ris.tot", { n: r.totale })}` : ""}</span>}</div>}
            {r.semplice
              ? <ul className="tu-bars" data-testid="tu-bars">{r.percento.map((p, i) => <li key={i} className={r.cadono.includes(i + 1) ? "fall" : ""}><i>{i + 1}</i><u><s style={{ width: `${p}%` }} /></u><b>{p}%</b></li>)}</ul>
              : <>{(!es || classOn) && <ol className="tu-class compatta" data-testid="tu-class">{righeClassifica(r.classifica).map(({ riga, salto }) => <RigaClass key={riga.ordine} x={riga} v={v} salto={salto} />)}{!r.classifica.length && <li className="vuota">{t("tu.ris.nessuno")}</li>}</ol>}
                {(!es || classOn) && r.classifica.length > 0 && <Btn kind="pap" onClick={() => setTutti(true)} style={{ fontSize: 15, padding: "8px 6px" }} testId="tu-tutti-btn">{t("tu.class.tutti")}</Btn>}
                {es && <button type="button" className="linkbtn" onClick={() => setClassOn((x) => !x)} data-testid="tu-class-toggle">{t(classOn ? "tu.class.nascondi" : "tu.class.mostra")}</button>}</>}
            <Row><Btn kind="pap" onClick={() => void condividi(typeof navigator.share === "function" ? "sys" : "copia")} style={{ fontSize: 14, padding: "8px 4px" }}>{t("tu.condividi")}</Btn><Btn onClick={() => navigate("/torri/nuova")} style={{ fontSize: 14, padding: "8px 4px" }}>{t("tu.crea")}</Btn></Row>
            {r.cadono.length > 0 && !FAST && <button type="button" className="linkbtn" onClick={() => setRivedi(true)} data-testid="tu-rivedi">{t("tu.rivedi")}</button>}
          </>}
          {v.autore && !chiusa && !chiudi && <>
            <Row><Btn onClick={() => void condividi("wa")} style={{ fontSize: 15, padding: "8px 4px" }} testId="tu-wa">{t("tu.wa")}</Btn><Btn kind="pap" onClick={() => void condividi("tg")} style={{ fontSize: 15, padding: "8px 4px" }}>{t("tu.tg")}</Btn></Row>
            <Row><Btn kind="pap" onClick={() => void condividi("copia")} style={{ fontSize: 14, padding: "8px 4px" }} testId="tu-copia">{t("tu.copia")}</Btn><Btn kind="pap" disabled={busy} onClick={() => void storia()} style={{ fontSize: 14, padding: "8px 4px" }} testId="tu-storia">{t("tu.storia")}</Btn>{typeof navigator.share === "function" && <Btn kind="pap" onClick={() => void condividi("sys")} style={{ fontSize: 14, padding: "8px 4px" }}>{t("tu.altro")}</Btn>}</Row>
            {pushPossibile && (push === "ok" ? <div className="tu-fb ok" role="status">{t("tu.push.attive")}</div> : <Btn kind="pap" disabled={push === "busy"} onClick={() => void attiva()} style={{ fontSize: 14, padding: "8px 4px" }} testId="tu-push">{t("tu.push.btn.aut")}</Btn>)}
            {v.annullabile ? <Btn kind="red" disabled={busy} onClick={() => void ok(() => annullaTorre(id, admin!))} style={{ fontSize: 15, padding: "8px 6px" }} testId="tu-annulla">{t("tu.annulla", { t: tempo(v.creata + 600_000 - now) })}</Btn>
              : <Btn kind="pap" onClick={() => setChiudi("motivo")} style={{ fontSize: 15, padding: "8px 6px" }} testId="tu-chiudi">{t("tu.chiudi")}</Btn>}
          </>}
          {v.autore && chiudi === "motivo" && <><span className="hint">{t("tu.chiudi.m")}</span><div className="wchips g3">{["errore", "frase", "altro"].map((m) => <button key={m} type="button" className={`wchip${motivo === m ? " on" : ""}`} onClick={() => setMotivo(m)}>{t(`tu.motivo.${m}` as TestoKey)}</button>)}</div><Row><Btn kind="pap" onClick={() => setChiudi(null)} style={{ fontSize: 15, padding: "8px 6px" }}>{t("tu.indietro")}</Btn><Btn onClick={() => setChiudi("conferma")} style={{ fontSize: 15, padding: "8px 6px" }}>{t("tu.avanti")}</Btn></Row></>}
          {v.autore && chiudi === "conferma" && <><span className="hint">{t("tu.chiudi.c")}</span><input className="tn-cerca" value={conf} onChange={(e) => setConf(e.target.value)} placeholder="CHIUDI" aria-label="CHIUDI" data-testid="tu-conf" /><Row><Btn kind="pap" onClick={() => setChiudi("motivo")} style={{ fontSize: 15, padding: "8px 6px" }}>{t("tu.indietro")}</Btn><Btn kind="red" disabled={busy || conf.trim().toUpperCase() !== "CHIUDI"} onClick={() => void chiusuraAnticipo()} style={{ fontSize: 15, padding: "8px 6px" }} testId="tu-chiudi-ok">{t("tu.chiudi.ok")}</Btn></Row></>}
          {!v.autore && <button type="button" className="linkbtn" onClick={() => { if (segn) { void segnalaTorre(id).then(() => toast(ts("tu.segnalata"))).catch(fallita); setSegn(false); } else setSegn(true); }} data-testid="tu-segnala">{segn ? t("tu.segnala.conf") : t("tu.segnala")}</button>}
        </BSheet>
      </div>
      {festa && (
        <div className="tu-festa" data-testid="tu-festa" role="status"><div className="tu-stamp">{t("tu.festa.t")}<small>{t("tu.festa.x")}</small></div></div>
      )}
      {avviso && !festa && (
        <div className="tu-over tu-avv" data-testid="tu-avviso" onClick={() => setAvviso(false)}>
          <div className="tu-sheet" role="dialog" aria-label={ts("tu.avv.t")} onClick={(e) => e.stopPropagation()}>
            <span className="tu-bell" aria-hidden="true">🔔</span>
            <h3>{t("tu.avv.t")}</h3>
            <p className="tu-gioco">{t("tu.avv.x", { t: tempo(restoMs) })}</p>
            {pushPossibile && <Btn disabled={push === "busy"} onClick={() => void attiva().then(() => setAvviso(false))} testId="tu-avv-push">{t("tu.push.si")}</Btn>}
            {iosDaInstallare && <p className="tu-gioco" data-testid="tu-avv-ios">{t("tu.push.ios")}</p>}
            <Btn kind={pushPossibile ? "pap" : "mus"} onClick={() => { ics(); toast(ts("tu.avv.ics.ok")); setAvviso(false); }} style={pushPossibile ? { fontSize: 16, padding: "9px 6px" } : undefined} testId="tu-avv-ics">{t("tu.avv.ics")}</Btn>
            <Btn kind="pap" onClick={() => { void condividi("copia"); setAvviso(false); }} style={{ fontSize: 16, padding: "9px 6px" }}>{t("tu.avv.link")}</Btn>
            <button type="button" className="linkbtn" onClick={() => setAvviso(false)} data-testid="tu-avv-no">{t("tu.avv.no")}</button>
          </div>
        </div>
      )}
      {tutti && chiusa && r && <Votanti v={v} r={r} onClose={() => setTutti(false)} />}
      {info && (
        <div className="tu-over" data-testid="tu-info-sheet" onClick={chiudiInfo}>
          <div className="tu-sheet" role="dialog" aria-label={ts("tu.info.t")} onClick={(e) => e.stopPropagation()}>
            <h3>{t("tu.info.t")}</h3>
            <p className="tu-p"><i>1</i><span>{t("tu.info.p1")}</span></p>
            {!v.semplice && <div className="tu-lui" data-testid="tu-info-lui">
              <p className="tu-p"><i>2</i><span><b>{t("tu.info.seg.t")}</b> {t("tu.info.seg.x")}</span></p>
              <div className="tu-toks">
                <figure><span dangerouslySetInnerHTML={{ __html: luiTok(null, 58, true) }} /><figcaption>{t("tu.info.coperto")}</figcaption></figure>
                <span className="tu-freccia" aria-hidden="true">→</span>
                {(["cade", "noncade", "nulli"] as const).map((e) => <figure key={e}><span dangerouslySetInnerHTML={{ __html: luiTok(specDi(e), 58) }} /><figcaption>{t(`tu.info.${e}` as TestoKey)}</figcaption></figure>)}
              </div>
            </div>}
            <p className="tu-p"><i>{v.semplice ? 2 : 3}</i><span>{t(v.semplice ? "tu.info.p3s" : v.palesi ? "tu.info.p3.p" : "tu.info.p3")}</span></p>
            <p className="tu-gioco">{t("tu.info.gioco")}</p>
            <Btn onClick={chiudiInfo} testId="tu-info-ok">{t("tu.info.ok")}</Btn>
            <Row><Btn kind="pap" onClick={() => navigate("/")} style={{ fontSize: 15, padding: "8px 4px" }} testId="tu-info-gioco">{t("tu.info.scopri")}</Btn><Btn kind="pap" onClick={() => navigate("/torri/nuova")} style={{ fontSize: 15, padding: "8px 4px" }}>{t("tu.crea")}</Btn></Row>
          </div>
        </div>
      )}
      {vota && sel > 0 && v.carte[sel - 1] && <Zoom cardId={v.carte[sel - 1]!} pos={sel} total={n} onClose={() => setSel(0)} onNav={setSel} title={cambia ? ts("tu.cambia.t") : ts("tu.zoom.t")} actionLabel={ts(cambia ? (sel === mioVoto ? "tu.cambia.no" : "tu.cambia.si") : "tu.zoom.vota", { n: sel })} onAction={cambia ? cambiaOra : votaOra} actionDisabled={busy || (!cambia && !v.semplice && !nickV.trim())}
        extra={cambia ? (!v.semplice && sel !== mioVoto ? <div className="znome"><span>{ts("tu.cambia.ora")}</span></div> : undefined) : !v.semplice ? <label className="znome"><span>{ts(v.palesi ? "tu.zoom.nick.p" : "tu.zoom.nick.x")}</span><input value={nickV} maxLength={20} onChange={(e) => setNickV(e.target.value)} placeholder={ts("tu.zoom.nick.ph")} aria-label={ts("tu.zoom.nick.ph")} data-testid="zoom-nick" /></label> : undefined} />}
      <Toast text={msg} />
    </Stage>
  );
}
