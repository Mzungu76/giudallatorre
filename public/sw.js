// Service worker: apre offline solo i contenuti statici. Il gioco richiede Internet (nessuna partita offline).
const CACHE = "gdt-static-v5";
const SHELL = ["/", "/manifest.webmanifest", "/icons/icon-192.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/") || url.pathname.startsWith("/ws/") || url.pathname.startsWith("/audio/") || url.pathname === "/testi.json" || url.pathname === "/versione.json" || url.pathname === "/testi.html" || url.pathname === "/crea-mazzo.html") return; // API, WebSocket, testi e audio: sempre rete (l'audio usa richieste a pezzi, ci pensa la cache del browser) (i testi li legge l'app all'apertura)
  if (req.mode === "navigate") { e.respondWith(fetch(req).catch(() => caches.match("/"))); return; }
  // asset statici: dalla cache, aggiornati in background (stale-while-revalidate)
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const hit = await c.match(req);
    const net = fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => hit);
    return hit ?? net;
  }));
});

// Notifiche push (torri degli utenti: «la torre è chiusa»). Il messaggio arriva cifrato dal Worker: { t: titolo, b: testo, u: percorso da aprire }.
self.addEventListener("push", (e) => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (_) { /* testo non valido */ }
  const u = typeof d.u === "string" && d.u.startsWith("/") ? d.u : "/";
  e.waitUntil(self.registration.showNotification(String(d.t || "Giù dalla Torre").slice(0, 80), { body: String(d.b || "").slice(0, 200), icon: "/icons/icon-192.png", badge: "/icons/icon-192.png", data: { u }, tag: u }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close(); const u = (e.notification.data && e.notification.data.u) || "/";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((l) => { for (const c of l) { if (c.url && new URL(c.url).origin === self.location.origin && "focus" in c) { if ("navigate" in c) c.navigate(u); return c.focus(); } } return self.clients.openWindow(u); }));
});
