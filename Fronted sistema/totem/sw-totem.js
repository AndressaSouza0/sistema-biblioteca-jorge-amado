const CACHE  = 'totem-v11';
const ASSETS = [
    '/Fronted sistema/totem/totem.html',
    '/Fronted sistema/totem/totem.css',
    '/Fronted sistema/totem/totem.js',
    '/Fronted sistema/totem/manifest-totem.json',
    '/img/favicon-32.png',
    '/img/brasao-192.png',

    'https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.min.css',
    'https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&display=swap',
    '/Fronted sistema/compartilhado/supabase.js',
    '/Fronted sistema/chatbot/conexao-api.js',
];

self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE).then(cache =>

            Promise.allSettled(ASSETS.map(url => cache.add(new Request(url, { cache: 'reload' }))))
        )
    );
    self.skipWaiting();
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys().then(keys =>
            Promise.all(
                keys.filter(k => k !== CACHE).map(k => caches.delete(k))
            )
        )
    );
    self.clients.claim();
});

self.addEventListener('fetch', event => {
    const { request } = event;
    const url = new URL(request.url);

    if (url.hostname.endsWith('supabase.co') &&
        (url.pathname.startsWith('/rest/') || url.pathname.startsWith('/auth/'))) {
        event.respondWith(fetch(request));
        return;
    }

    if (request.method !== 'GET' || url.pathname.startsWith('/api/')) {
        event.respondWith(fetch(request));
        return;
    }

    if (url.origin === self.location.origin) {
        event.respondWith(
            fetch(request, { cache: 'no-cache' }).then(response => {
                if (response && response.status === 200) {
                    const clone = response.clone();
                    caches.open(CACHE).then(cache => cache.put(request, clone));
                }
                return response;
            }).catch(() => caches.match(request).then(cached => cached || paginaOffline(request)))
        );
        return;
    }

    event.respondWith(
        caches.match(request).then(cached => {
            if (cached) return cached;

            return fetch(request).then(response => {

                if (response && response.status === 200 && response.type !== 'opaque') {
                    const clone = response.clone();
                    caches.open(CACHE).then(cache => cache.put(request, clone));
                }
                return response;
            }).catch(() => paginaOffline(request));
        })
    );
});

function paginaOffline(request) {
    if (request.destination === 'document') {
                    return new Response(
                        `<!DOCTYPE html><html lang="pt-br"><head><meta charset="UTF-8">
                        <meta name="viewport" content="width=device-width,initial-scale=1">
                        <title>Sem conexão</title>
                        <style>
                          body{font-family:sans-serif;display:flex;flex-direction:column;
                               align-items:center;justify-content:center;height:100vh;
                               background:#eef2ff;color:#1d1d1f;text-align:center;gap:16px;}
                          h2{font-size:1.6rem;color:#1a73e8;}
                          p{color:#5f6368;font-size:1rem;}
                          button{padding:14px 28px;background:#1a73e8;color:#fff;border:none;
                                 border-radius:12px;font-size:1rem;cursor:pointer;}
                        </style></head><body>
                        <h2>📶 Sem conexão</h2>
                        <p>Verifique a internet e tente novamente.</p>
                        <button onclick="location.reload()">Tentar novamente</button>
                        </body></html>`,
                        { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
                    );
    }
    return Response.error();
}
