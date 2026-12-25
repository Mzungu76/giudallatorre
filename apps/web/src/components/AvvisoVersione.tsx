import { useEffect, useState } from "react";
import { t, ts } from "../lib/testi.ts";
import { seguiVersione } from "../lib/versione.ts";

/** «C'è una nuova versione»: un tocco ricarica l'app. `fermo` = si sta giocando o creando qualcosa: l'avviso aspetta la fine. */
export default function AvvisoVersione({ fermo }: { fermo: boolean }) {
  const [nuova, setNuova] = useState<string | null>(null), [chiusa, setChiusa] = useState<string | null>(null), [busy, setBusy] = useState(false);
  useEffect(() => seguiVersione(setNuova), []);
  if (!nuova || fermo || chiusa === nuova) return null;
  return (
    <div className="avv-ver" role="status" data-testid="avviso-versione">
      <span><b>{t("ver.t")}</b>{t("ver.x")}</span>
      <button type="button" className="bt mus" disabled={busy} onClick={() => { setBusy(true); location.reload(); }} data-testid="versione-aggiorna">{t("ver.btn")}</button>
      <button type="button" className="bib" onClick={() => setChiusa(nuova)} aria-label={ts("ver.dopo")} data-testid="versione-dopo">✕</button>
    </div>
  );
}
