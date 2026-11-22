# Notifiche push (torri degli utenti)

Chi vota una torre può chiedere di essere avvisato quando la torre chiude («La torre è chiusa! Scopri com'è finita»). Anche l'autore può chiederlo.
Le notifiche sono **spente finché non si aggiunge un segreto su Cloudflare**: senza, il pulsante non compare e il resto dell'app non cambia.

## Attivarle (una volta sola, ~5 minuti)
1. **Genera la chiave** sul tuo computer: `node tools/push/genera-chiavi.mjs`. Stampa una riga JSON (la chiave privata VAPID). **Non metterla nel repository e non incollarla in chat.**
2. **Aggiungila come segreto** su Cloudflare, con il nome **`VAPID_PRIVATE`**: dashboard → *Workers & Pages* → il Worker (`giu-dalla-torre`) → *Settings* → *Variables and Secrets* → *Add* → tipo **Secret**. Oppure da terminale: `npx wrangler secret put VAPID_PRIVATE`.
3. Fai lo stesso per la **copia di anteprima** (`giu-dalla-torre-anteprima`): i segreti sono per Worker (con `npx wrangler secret put VAPID_PRIVATE --name giu-dalla-torre-anteprima`). Usa la stessa riga o una diversa.
4. Non serve ripubblicare: il segreto vale subito e resta anche dopo i deploy. La chiave pubblica si ricava da sola da quella privata.
5. Prova: apri una torre, vota, nella finestra «Vuoi sapere com'è finita?» tocca **Avvisami con una notifica**, consenti, poi chiudi la torre in anticipo (autore → «Chiudi in anticipo…») e aspetta la notifica.
Per spegnerle: cancella il segreto.

## Come funziona
- **Cifratura e firma** (`worker/src/webpush.ts`): Web Push `aes128gcm` (RFC 8291) con firma VAPID ES256 (RFC 8292), solo con WebCrypto, senza librerie. Il test `worker/tests/webpush.test.ts` verifica la cifratura **byte per byte con il vettore di prova dell'RFC** e che la firma si verifichi con la chiave pubblica.
- **Iscrizione**: il telefono si iscrive al servizio di push del proprio browser (Google, Mozilla, Apple, Microsoft); il server salva l'iscrizione nella torre (una per dispositivo, massimo 1000 per torre). Si accettano solo indirizzi di questi servizi.
- **Invio**: all'allarme di chiusura della torre (`TowerPoll.alarm`) si inviano le notifiche **a lotti di 40** (un nuovo allarme dopo 1,5 s per il lotto seguente). La notifica **non contiene la frase** (potrebbe essere 14+ o 18+): solo «La torre è chiusa!» e il link ai risultati.
- **Service worker** (`public/sw.js`): mostra la notifica e, al tocco, apre `/t/<id>`.
- **iPhone/iPad**: funziona solo con l'app **aggiunta alla schermata Home** (limite di Apple); l'app lo dice a chi non l'ha fatto. Chi nega il permesso o non ha il supporto usa il promemoria del calendario o il link.

## Spazio e limiti di Cloudflare (piano gratuito)
**Il piano gratuito non addebita mai nulla**: se un limite giornaliero finisce, le richieste falliscono fino al reset (mezzanotte UTC) e l'app mostra un errore. Non c'è modo di pagare per sbaglio senza attivare un piano a pagamento. I limiti da tenere d'occhio (valori del piano gratuito al momento della scrittura: controllali su developers.cloudflare.com/workers/platform/limits e /durable-objects/platform/limits):

| Risorsa | Limite gratuito | Cosa consumano le torri |
|---|---|---|
| Richieste Worker | 100.000 al giorno | ~6 per ogni persona che apre, vota e salva il nome (pagina, vista, voto, ricarica, nickname, notifica) → **oltre 15.000 votanti al giorno** prima del limite, insieme al resto del gioco |
| Richieste Durable Object | 100.000 al giorno | circa quante le richieste Worker sulle torri; le notifiche usano 1 allarme ogni 40 destinatari (**1000 iscritti = 25 allarmi**) |
| Righe scritte (SQLite) | 100.000 al giorno | 3-4 per votante (voto, nickname, iscrizione) → **circa 25.000 votanti al giorno** |
| Spazio dati | 5 GB totali | una torre pesa da pochi KB (~5 KB) a circa 1 MB al massimo (immagine social + 5000 voti); si **cancella da sola 24 ore dopo la chiusura**: servirebbero migliaia di torri attive insieme per avvicinarsi |
| Chiamate esterne per invocazione | 50 | le notifiche partono a lotti di 40, proprio per restare sotto questo limite |
| Notifiche push | nessun costo né limite nostro | sono chiamate verso i servizi dei browser, non contano come richieste Worker |

I file statici (app, carte, immagini) non consumano richieste Worker. Le pagine `/t/<id>` passano dal Worker (servono per le anteprime social) e sono incluse nel conto sopra.
Protezioni: limiti per IP su creazione, voti e letture; 1000 iscrizioni e 5000 voti al massimo per torre; torri e iscrizioni cancellate dopo 24 ore dalla chiusura.
Se un giorno una torre diventasse virale, il peggio è che per qualche ora nuovi voti e aperture danno errore: nessun addebito. Cloudflare permette di attivare avvisi di utilizzo gratuiti (*Notifications*) per accorgersene.
