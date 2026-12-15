// Acesso ao repositório privado de dados pela API do GitHub.
// A chave (fine-grained token) fica só no localStorage deste aparelho.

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
  esquecer() { localStorage.removeItem(LS.token); },
};

export class ErroGH extends Error {
  constructor(status, msg) { super(msg); this.status = status; }
}

async function req(caminho, opts = {}) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    Authorization: 'Bearer ' + conf.token,
  };
  if (opts.body) headers['Content-Type'] = 'application/json';
  const r = await fetch(conf.api + caminho, { ...opts, headers, cache: 'no-store' });
  if (r.status === 404) return null;
  if (!r.ok) {
    let msg = r.statusText;
    try { msg = (await r.json()).message || msg; } catch { /* resposta sem JSON */ }
    throw new ErroGH(r.status, msg);
  }
  return r.status === 204 ? {} : r.json();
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
  return r.content.sha;
}

/** Lista uma pasta do repositório (vazia se não existe). */
export async function listar(pasta) {
  const r = await req(caminhoRepo(pasta));
  return Array.isArray(r) ? r : [];
}
