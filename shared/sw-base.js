// shared/sw-base.js — lógica de service worker reutilizável.
//
// No sw.js de cada app:
//   const VERSION = 'meu-app-v1';
//   importScripts('../../shared/sw-base.js');
//   iniciarSW({ versao: VERSION, arquivos: ['./', './index.html', ...] });
//
// Estratégia: network-first (online = sempre a versão nova; offline = cache).
// O cache de cada app tem o prefixo do slug, então limpar caches antigos de um
// app nunca apaga o cache de outro app do mesmo site.

/* global self, caches */
self.iniciarSW = function ({ versao, arquivos, tempoLimiteMs = 4000 }) {
  const prefixo = versao.replace(/-v\d+$/, '') + '-v';

  self.addEventListener('install', (ev) => {
    ev.waitUntil(
      caches
        .open(versao)
        .then((c) => c.addAll(arquivos.map((a) => new Request(a, { cache: 'reload' }))))
        .then(() => self.skipWaiting())
    );
  });

  self.addEventListener('activate', (ev) => {
    ev.waitUntil(
      caches
        .keys()
        .then((nomes) =>
          Promise.all(
            nomes
              .filter((n) => n.startsWith(prefixo) && n !== versao)
              .map((n) => caches.delete(n))
          )
        )
        .then(() => self.clients.claim())
    );
  });

  function comTempoLimite(promessa, ms) {
    return new Promise((ok, erro) => {
      const t = setTimeout(() => erro(new Error('timeout')), ms);
      promessa.then(
        (r) => { clearTimeout(t); ok(r); },
        (e) => { clearTimeout(t); erro(e); }
      );
    });
  }

  self.addEventListener('fetch', (ev) => {
    const req = ev.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return;

    ev.respondWith(
      (async () => {
        const cache = await caches.open(versao);
        try {
          const resp = await comTempoLimite(fetch(req, { cache: 'no-cache' }), tempoLimiteMs);
          if (resp.ok) cache.put(req, resp.clone());
          return resp;
        } catch (e) {
          const salvo = await cache.match(req, { ignoreSearch: true });
          if (salvo) return salvo;
          if (req.mode === 'navigate') {
            const inicio = (await cache.match('./index.html')) || (await cache.match('./'));
            if (inicio) return inicio;
          }
          return new Response('Sem conexão e sem cópia offline.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          });
        }
      })()
    );
  });
};
