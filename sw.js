// Service worker: guarda o programa do site neste aparelho para abrir sem internet.
// Com internet, busca sempre a versão nova (rede primeiro); sem resposta em 4 s, usa a cópia.
// Os dados do GitHub não passam por aqui: o gh.js guarda a cópia deles (cache ea-dados-v1).
const VERSAO = 'ea-app-v1';
const PROGRAMA = [
  './', 'index.html', 'manifest.webmanifest', 'icone.svg', 'icones/icone-192.png', 'icones/icone-512.png',
  'css/app.css',
  'js/main.js', 'js/gh.js', 'js/dados.js', 'js/ui.js', 'js/cronometro.js', 'js/prova.js',
  'js/telas/ajustes.js', 'js/telas/assunto.js', 'js/telas/bloco-questoes.js', 'js/telas/entrada.js',
  'js/telas/materia.js', 'js/telas/painel.js', 'js/telas/resultado.js', 'js/telas/revisao.js',
  'js/telas/sessao.js', 'js/telas/simulado.js',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSAO).then(c => c.addAll(PROGRAMA.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(nomes => Promise.all(nomes.filter(n => n.startsWith('ea-app-') && n !== VERSAO).map(n => caches.delete(n))))
    .then(() => self.clients.claim()));
});

function comPrazo(promessa, ms) {
  return new Promise((ok, falha) => {
    const t = setTimeout(() => falha(new Error('demorou')), ms);
    promessa.then(r => { clearTimeout(t); ok(r); }, e => { clearTimeout(t); falha(e); });
  });
}

const ARQUIVOS = new Set(PROGRAMA.map(u => new URL(u, self.registration.scope).href));

self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  // Só o programa passa por aqui. A API do GitHub e qualquer outro endereço seguem direto.
  if (req.method !== 'GET' || (req.mode !== 'navigate' && !ARQUIVOS.has(url.origin + url.pathname))) return;
  e.respondWith((async () => {
    const cache = await caches.open(VERSAO);
    const chave = req.mode === 'navigate' ? 'index.html' : req;
    const rede = fetch(req, { cache: 'no-cache' }).then(async r => {
      if (r.ok) await cache.put(chave, r.clone());
      return r;
    });
    try {
      return await comPrazo(rede, 4000);
    } catch {
      const copia = await cache.match(chave, { ignoreSearch: true });
      if (copia) return copia;
      return rede; // sem cópia: espera a rede mesmo
    }
  })());
});
