// Acesso ao repositório privado de dados pela API do GitHub.
// A chave (fine-grained token) fica só no localStorage deste aparelho.
// Cada arquivo lido fica guardado neste aparelho (Cache Storage): sem internet, o site usa essa cópia.
// Com internet, pergunta ao GitHub só se o arquivo mudou (ETag); a resposta 304 não gasta o limite da API.

const LS = { token: 'ea.token', repo: 'ea.repo', api: 'ea.api' };
const REPO_PADRAO = 'Bruno03j/estudo-almt';

export const conf = {
  get token() { return localStorage.getItem(LS.token) || ''; },
  get repo() { return localStorage.getItem(LS.repo) || REPO_PADRAO; },
  // Só muda em teste local (proxy); no uso normal é sempre a API pública do GitHub.
  get api() { return localStorage.getItem(LS.api) || 'https://api.github.com'; },
  salvar(token, repo) {
    localStorage.setItem(LS.token, token.trim());
    localStorage.setItem(LS.repo, (repo || REPO_PADRAO).trim());
  },
  esquecer() { localStorage.removeItem(LS.token); return apagarCopia(); },
};

// ---------- cópia neste aparelho ----------
const CACHE = 'ea-dados-v1';
export const rede = { offline: false };
const ouvintesRede = new Set();
export const aoMudarRede = fn => ouvintesRede.add(fn);
function marcarRede(offline) {
  if (rede.offline === offline) return;
  rede.offline = offline;
  ouvintesRede.forEach(fn => fn(rede));
}

async function abrirCache() {
  try { return self.caches ? await caches.open(CACHE) : null; } catch { return null; }
}
async function guardar(url, corpo, etag) {
  const c = await abrirCache();
  if (!c) return;
  await c.put(url, new Response(JSON.stringify(corpo), {
    headers: { 'Content-Type': 'application/json', 'x-etag': etag || '', 'x-em': new Date().toISOString() },
  }));
}
/** Apaga a cópia dos dados deste aparelho (ao esquecer a chave). */
export async function apagarCopia() { if (self.caches) await caches.delete(CACHE).catch(() => {}); }

export class ErroGH extends Error {
  constructor(status, msg) { super(msg); this.status = status; }
}

async function req(caminho, opts = {}) {
  const url = conf.api + caminho;
  const leitura = !opts.method || opts.method === 'GET';
  const cache = leitura ? await abrirCache() : null;
  const copia = cache ? await cache.match(url) : null;
  const headers = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    Authorization: 'Bearer ' + conf.token,
  };
  if (opts.body) headers['Content-Type'] = 'application/json';
  const etag = copia && copia.headers.get('x-etag');
  if (etag) headers['If-None-Match'] = etag;
  let r;
  try {
    r = await fetch(url, { ...opts, headers, cache: 'no-store' });
  } catch {
    marcarRede(true);
    if (copia) return copia.json();
    throw new ErroGH(0, leitura ? 'Sem internet, e este arquivo ainda não foi baixado neste aparelho.' : 'Sem internet.');
  }
  marcarRede(false);
  if (r.status === 304 && copia) return copia.json();
  if (r.status === 404) { if (cache) await cache.delete(url); return null; }
  if (!r.ok) {
    let msg = r.statusText;
    try { msg = (await r.json()).message || msg; } catch { /* resposta sem JSON */ }
    throw new ErroGH(r.status, msg);
  }
  if (r.status === 204) return {};
  const corpo = await r.json();
  if (leitura) await guardar(url, corpo, r.headers.get('ETag'));
  return corpo;
}

const caminhoRepo = p => `/repos/${conf.repo}/contents/` + p.split('/').map(encodeURIComponent).join('/');

function b64dec(s) {
  const bin = atob(s.replace(/\s/g, ''));
  return new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
}

function b64enc(texto) {
  const bytes = new TextEncoder().encode(texto);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/** Confere se a chave abre o repositório. Devolve os dados do repositório ou null (não achado). */
export function testar() { return req(`/repos/${conf.repo}`); }

/** Lê um JSON do repositório. Devolve { dados, sha } ou null se o arquivo não existe. */
export async function lerJson(caminho) {
  const r = await req(caminhoRepo(caminho));
  if (!r) return null;
  if (r.encoding !== 'base64') throw new ErroGH(0, `${caminho} é grande demais para a API (mais de 1 MB).`);
  return { dados: JSON.parse(b64dec(r.content)), sha: r.sha };
}

/** Lê um arquivo binário (ex.: PNG) e devolve um endereço data: para mostrar na tela. */
export async function lerImagem(caminho) {
  const r = await req(caminhoRepo(caminho));
  if (!r || r.encoding !== 'base64') return null;
  const tipo = /\.jpe?g$/i.test(caminho) ? 'image/jpeg' : 'image/png';
  return `data:${tipo};base64,${r.content.replace(/\s/g, '')}`;
}

/** Grava um JSON (cria ou substitui). Devolve o sha novo. */
export async function gravarJson(caminho, dados, sha, mensagem) {
  const body = { message: mensagem, content: b64enc(JSON.stringify(dados, null, 1) + '\n') };
  if (sha) body.sha = sha;
  const r = await req(caminhoRepo(caminho), { method: 'PUT', body: JSON.stringify(body) });
  // A cópia local passa a ter o que acabou de ser gravado (sem ETag: a próxima leitura com internet confirma).
  await guardar(conf.api + caminhoRepo(caminho), { type: 'file', encoding: 'base64', content: body.content, sha: r.content.sha }, '');
  if (!sha) await incluirNaPasta(caminho, r.content.sha);
  return r.content.sha;
}

/** Arquivo novo: entra na cópia da listagem da pasta, para aparecer mesmo sem internet. */
async function incluirNaPasta(caminho, sha) {
  const c = await abrirCache();
  if (!c) return;
  const i = caminho.lastIndexOf('/');
  const url = conf.api + caminhoRepo(caminho.slice(0, i));
  const copia = await c.match(url);
  if (!copia) return;
  const lista = await copia.json();
  const nome = caminho.slice(i + 1);
  if (!Array.isArray(lista) || lista.some(f => f.name === nome)) return;
  lista.push({ name: nome, path: caminho, type: 'file', sha });
  await guardar(url, lista, '');
}

/** Este aparelho já tem a versão `sha` deste arquivo? */
export async function temCopia(caminho, sha) {
  const c = await abrirCache();
  const copia = c && await c.match(conf.api + caminhoRepo(caminho));
  if (!copia) return false;
  try { return !sha || (await copia.json()).sha === sha; } catch { return false; }
}

/** Lista uma pasta do repositório (vazia se não existe). */
export async function listar(pasta) {
  const r = await req(caminhoRepo(pasta));
  return Array.isArray(r) ? r : [];
}
