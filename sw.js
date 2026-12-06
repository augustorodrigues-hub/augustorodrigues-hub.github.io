/* =========================================================
   Service worker do Blitz de Trajeto
   Deixa o app abrir e funcionar no patio, sem sinal.

   Enderecos:
   - https://augustorodrigues-hub.github.io/  -> este carregador
   - supabase .../blitz-app/index.html        -> o app de verdade
   Os dois ficam em cache. Com internet, busca a versao nova em
   segundo plano; sem internet, abre a ultima guardada.
   ========================================================= */
'use strict';

const VERSAO = 'blitz-v3';
const APP = 'https://ywpedilnbivthuqdtndg.supabase.co/storage/v1/object/public/blitz-app/index.html';
const ESSENCIAIS = ['./', './index.html', './manifest.json'];

self.addEventListener('install', (ev) => {
  ev.waitUntil((async () => {
    const c = await caches.open(VERSAO);
    await Promise.allSettled(ESSENCIAIS.map(u => c.add(new Request(u, { cache: 'reload' }))));
    try { await c.add(new Request(APP, { cache: 'reload' })); } catch (e) {}
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (ev) => {
  ev.waitUntil((async () => {
    const ks = await caches.keys();
    await Promise.all(ks.filter(k => k !== VERSAO).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (ev) => {
  const req = ev.request;
  if (req.method !== 'GET') return;            // envio de inspecao: sempre rede

  const url = new URL(req.url);
  const ehApp = url.pathname.endsWith('/blitz-app/index.html');
  const ehPublico = url.hostname.endsWith('supabase.co') && url.pathname.startsWith('/storage/v1/object/public/');

  // API do Supabase (dados, login, fotos assinadas): sempre rede, nunca cache
  if (url.hostname.endsWith('supabase.co') && !ehPublico) return;

  // O app e a propria pagina: rede primeiro, cache como rede de seguranca
  if (ehApp || req.mode === 'navigate') {
    ev.respondWith((async () => {
      try {
        const r = await fetch(req);
        if (r && r.ok) {
          const c = await caches.open(VERSAO);
          c.put(ehApp ? APP : req, r.clone()).catch(() => {});
        }
        return r;
      } catch (e) {
        const c = await caches.open(VERSAO);
        return (await c.match(ehApp ? APP : req)) || (await c.match('./index.html')) || (await c.match(APP));
      }
    })());
    return;
  }

  // Icones, manifesto, estaticos: cache primeiro
  ev.respondWith((async () => {
    const c = await caches.open(VERSAO);
    const hit = await c.match(req);
    if (hit) return hit;
    try {
      const r = await fetch(req);
      if (r && r.ok) c.put(req, r.clone()).catch(() => {});
      return r;
    } catch (e) {
      return new Response('', { status: 503 });
    }
  })());
});
