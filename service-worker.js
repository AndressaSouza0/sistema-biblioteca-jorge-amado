const CACHE_NAME = 'biblioteca-ja-v6';

const ASSETS_TO_CACHE = [
  '/Fronted sistema/login/login.html',
  '/Fronted sistema/login/login.css',
  '/Fronted sistema/login/login.js',
  '/Fronted sistema/dashboard/dashboard.html',
  '/Fronted sistema/dashboard/dashboard.css',
  '/Fronted sistema/dashboard/dashboard.js',
  '/Fronted sistema/cadastro de livro/cadastro.html',
  '/Fronted sistema/cadastro de livro/cadastro.css',
  '/Fronted sistema/cadastro de livro/cadastro.js',
  '/Fronted sistema/cadastro de alunos/alunos.html',
  '/Fronted sistema/cadastro de alunos/alunos.css',
  '/Fronted sistema/cadastro de alunos/alunos.js',
  '/Fronted sistema/cadastro de doações/doações.html',
  '/Fronted sistema/cadastro de doações/doações.css',
  '/Fronted sistema/cadastro de doações/doações.js',
  '/Fronted sistema/Empréstimo/emprestimo.html',
  '/Fronted sistema/Empréstimo/emprestimo.css',
  '/Fronted sistema/Empréstimo/emprestimo.js',
  '/Fronted sistema/chatbot/chatbot.html',
  '/Fronted sistema/chatbot/chatbot.css',
  '/Fronted sistema/chatbot/chatbot.js',
  '/Fronted sistema/compartilhado/shared.css',
  '/Fronted sistema/compartilhado/logout-modal.css',
  '/Fronted sistema/compartilhado/tema.js',
  '/Fronted sistema/compartilhado/acessibilidade.js',
  '/Fronted sistema/compartilhado/custom-select.js',
  '/Fronted sistema/compartilhado/filtro-generos.js',
  '/img/favicon-32.png',
  '/img/brasao-192.png',
  '/manifest.json'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache =>
      Promise.all(
        ASSETS_TO_CACHE.map(url =>
          cache.add(url).catch(() => {})
        )
      )
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(key => key !== CACHE_NAME)
          .map(key => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);

  if (url.origin !== location.origin) {
    return;
  }

  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/enviar-')) {
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then(response => {
        const clone = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
        return response;
      })
      .catch(() => caches.match(event.request).then(cached => {
        if (cached) return cached;
        if (event.request.headers.get('accept')?.includes('text/html')) {
          return caches.match('/Fronted sistema/login/login.html');
        }
        return new Response('Offline', { status: 503, statusText: 'Service Unavailable' });
      }))
  );
});
