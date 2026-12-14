// Treino e prova sem consulta: monta a sessão, guarda o andamento e entrega.
// A sessão em andamento fica no localStorage: recarregar a página não perde nada
// (na prova, recarregar conta como saída da tela).
import * as D from './dados.js';

const LS = 'ea.sessao';
export const MIN_POR_QUESTAO = 4; // ALMT 2013: 60 questões em 4 horas
const LETRAS = ['A', 'B', 'C', 'D', 'E'];

export function sessao() { try { return JSON.parse(localStorage.getItem(LS)); } catch { return null; } }
export function salvar(s) { localStorage.setItem(LS, JSON.stringify(s)); }
function limpar() { localStorage.removeItem(LS); }

const embaralhar = arr => {
  for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
  return arr;
};

/** Questões respondidas nos últimos 30 dias (qualquer modo). */
function recentes() {
  const desde = D.addDias(D.hoje(), -30);
  return new Set(D.est.tentativas.filter(t => t.data >= desde).flatMap(t => t.itens.map(i => i.q)));
}

/** Famílias do banco: uma lista de versões por família. */
export function familias(questoes) {
  const m = new Map();
  for (const q of questoes) { if (!m.has(q.familia)) m.set(q.familia, []); m.get(q.familia).push(q); }
  return [...m.values()];
}

/**
 * Escolhe as questões: no máximo uma versão por família, preferindo versões não vistas
 * nos últimos 30 dias. No treino, se faltar família, completa com outras versões.
 */
export function escolher(questoes, n, umaPorFamilia) {
  const vistas = recentes();
  const temNova = f => f.some(v => !vistas.has(v.id));
  const fams = embaralhar(familias(questoes)).sort((a, b) => (temNova(a) ? 0 : 1) - (temNova(b) ? 0 : 1));
  const pega = vs => { const novas = vs.filter(v => !vistas.has(v.id)); const p = novas.length ? novas : vs; return p[Math.floor(Math.random() * p.length)]; };
  const lista = fams.slice(0, n).map(pega);
  if (!umaPorFamilia && lista.length < n) {
    const usadas = new Set(lista.map(q => q.id));
    const resto = embaralhar(questoes.filter(q => !usadas.has(q.id))).sort((a, b) => (vistas.has(a.id) ? 1 : 0) - (vistas.has(b.id) ? 1 : 0));
    lista.push(...resto.slice(0, n - lista.length));
  }
  return embaralhar(lista);
}

/** Banco de vários assuntos de uma vez. */
export async function bancoDe(assuntos) {
  const listas = await Promise.all(assuntos.map(a => D.bancoDe(a)));
  return listas.flat();
}

/**
 * Cria a sessão e devolve. modo: 'prova' | 'treino'.
 * n: quantas questões; umaPorFamilia: nunca duas versões do mesmo fato.
 */
export async function iniciar({ modo, titulo, voltar, assuntos, n, umaPorFamilia }) {
  const banco = await bancoDe(assuntos);
  const escolhidas = escolher(banco, n, umaPorFamilia || modo === 'prova');
  if (!escolhidas.length) throw new Error('Não há questões para esses assuntos.');
  const agora = Date.now();
  const s = {
    id: D.novaId(), modo, titulo, voltar, assuntos,
    inicio: agora, limite_ms: modo === 'prova' ? escolhidas.length * MIN_POR_QUESTAO * 60000 : null,
    atual: 0, entrouEm: agora, saidas: 0, fora_ms: 0, foraDesde: null,
    itens: escolhidas.map(q => ({
      q: q.id, assunto: q.assunto, familia: q.familia, gabarito: q.gabarito,
      ordem: embaralhar(LETRAS.filter(k => k in q.alternativas)), resposta: null, conferida: false, ms: 0,
    })),
  };
  salvar(s);
  return s;
}

/** Soma o tempo na questão atual (chamar antes de trocar de questão ou entregar). */
export function fecharTempo(s) {
  const agora = Date.now();
  s.itens[s.atual].ms += agora - s.entrouEm;
  s.entrouEm = agora;
}

export function irPara(s, i) {
  if (i < 0 || i >= s.itens.length || i === s.atual) return;
  fecharTempo(s);
  s.atual = i;
  salvar(s);
}

export function marcar(s, letraOriginal) {
  const it = s.itens[s.atual];
  if (s.modo === 'treino' && it.conferida) return;
  it.resposta = it.resposta === letraOriginal && s.modo === 'prova' ? null : letraOriginal; // na prova, clicar de novo desmarca
  salvar(s);
}

export function conferir(s) {
  const it = s.itens[s.atual];
  if (!it.resposta || it.conferida) return;
  it.conferida = true;
  fecharTempo(s);
  salvar(s);
}

export const restanteMs = s => (s.limite_ms ? s.inicio + s.limite_ms - Date.now() : null);

// ---------- saídas da tela (só na prova) ----------
export function sair() {
  const s = sessao();
  if (!s || s.modo !== 'prova' || s.foraDesde) return;
  s.foraDesde = Date.now();
  s.saidas += 1;
  salvar(s);
}
export function voltar() {
  const s = sessao();
  if (!s || !s.foraDesde) return;
  s.fora_ms += Date.now() - s.foraDesde;
  s.foraDesde = null;
  salvar(s);
}

/** Entrega: grava a tentativa e o tempo de estudo (tipo Questões) de cada assunto. Devolve { tentativa, envio }. */
export function entregar(s, motivo) {
  if (s.foraDesde) { s.fora_ms += Date.now() - s.foraDesde; s.foraDesde = null; }
  fecharTempo(s);
  const fim = Date.now();
  const valem = s.modo === 'treino' ? s.itens.filter(i => i.conferida) : s.itens;
  const itens = valem.map(i => ({ q: i.q, assunto: i.assunto, familia: i.familia, ordem: i.ordem, resposta: i.resposta, gabarito: i.gabarito, certa: i.resposta === i.gabarito, segundos: Math.round(i.ms / 1000) }));
  const ini = new Date(s.inicio);
  const tentativa = {
    id: s.id, modo: s.modo, titulo: s.titulo, assuntos: s.assuntos,
    data: D.ymd(ini), hora: `${String(ini.getHours()).padStart(2, '0')}:${String(ini.getMinutes()).padStart(2, '0')}`,
    duracao_s: Math.round((Math.min(fim, s.limite_ms ? s.inicio + s.limite_ms : fim) - s.inicio) / 1000),
    limite_s: s.limite_ms ? s.limite_ms / 1000 : null,
    entrega: motivo, saidas: s.saidas, fora_s: Math.round(s.fora_ms / 1000),
    total: itens.length, acertos: itens.filter(i => i.certa).length, em_branco: itens.filter(i => !i.resposta).length,
    voltar: s.voltar, itens,
  };
  limpar();
  if (!itens.length) return { tentativa: null, envio: Promise.resolve({ ok: true }) };
  const envios = [D.registrarTentativa(tentativa)];
  // tempo de estudo: soma por assunto, em minutos
  const porAssunto = {};
  for (const i of itens) porAssunto[i.assunto] = (porAssunto[i.assunto] || 0) + i.segundos;
  for (const [assunto, seg] of Object.entries(porAssunto)) {
    const minutos = Math.round(seg / 60);
    if (minutos >= 1) envios.push(D.registrar({ assunto, data: tentativa.data, hora: tentativa.hora, minutos, tipo: 'questoes', obs: `${s.modo === 'prova' ? 'Prova sem consulta' : 'Treino'} no site` }));
  }
  return { tentativa, envio: Promise.all(envios).then(rs => rs.find(r => !r.ok) || { ok: true }) };
}

export function abandonar() { limpar(); }
