// Service worker MÍNIMO. No cachea nada: la app necesita la red (Supabase) y ya hace cache-busting de los
// .js con ?v=. Existe solo para que el navegador (sobre todo Android/Chrome) ofrezca "Instalar app" y la
// abra a pantalla completa. Todo pasa directo a la red.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => { /* sin respondWith → el navegador va a la red normalmente */ });
