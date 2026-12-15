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

/** Prova e simulado: sem consulta, com tempo e correção só no fim. Treino e revisão: correção na hora. */
export const semConsulta = s => !!s && (s.modo === 'prova' || s.modo === 'simulado');

const NOMES_MODO = { prova: 'Prova sem consulta', simulado: 'Simulado', treino: 'Treino', revisao: 'Revisão de erros' };
export const nomeModo = m => NOMES_MODO[m] || m;

/**
 * Cria a sessão e devolve. modo: 'prova' | 'treino' | 'simulado' | 'revisao'.
 * Ou sorteia do banco dos `assuntos` (n questões, umaPorFamilia), ou usa `questoes` já escolhidas.
 * `fontes`: de onde recarregar as questões (IDs de assunto ou 'sim:<nome>'); `fixo`: mantém a ordem da prova original.
 */
export async function iniciar({ modo, titulo, voltar, assuntos, n, umaPorFamilia, questoes, fontes, fixo }) {
  const sc = modo === 'prova' || modo === 'simulado';
  const escolhidas = questoes || escolher(await bancoDe(assuntos), n, umaPorFamilia || sc);
  if (!escolhidas.length) throw new Error('Não há questões para isso.');
  const agora = Date.now();
  const s = {
    id: D.novaId(), modo, titulo, voltar,
    assuntos: assuntos || [...new Set(escolhidas.map(q => q.assunto))],
    fontes: fontes || assuntos || [...new Set(escolhidas.map(q => q.assunto))],
    inicio: agora, limite_ms: sc ? escolhidas.length * MIN_POR_QUESTAO * 60000 : null,
    atual: 0, entrouEm: agora, saidas: 0, fora_ms: 0, foraDesde: null,
    itens: escolhidas.map(q => {
      const letras = LETRAS.filter(k => k in q.alternativas);
      return {
        q: q.id, assunto: q.assunto, familia: q.familia || q.id, gabarito: q.gabarito, anulada: !!q.anulada,
        ordem: fixo ? letras : embaralhar(letras), resposta: null, conferida: false, ms: 0,
      };
    }),
  };
  salvar(s);
  return s;
}

// ---------- simulado e revisão de erros ----------

/** Quantas questões de cada matéria no simulado: como na ALMT 2013 (os 20 dos Específicos divididos 7, 7 e 6). */
export function alvoSimulado() {
  const alvo = {};
  let restoEsp = 20;
  const esp = D.est.materias.filter(m => m.bloco === 'Específicos');
  for (const m of D.est.materias) if (m.bloco !== 'Específicos') alvo[m.codigo] = Math.round(m.questoes);
  esp.forEach((m, i) => { const n = Math.ceil(restoEsp / (esp.length - i)); alvo[m.codigo] = n; restoEsp -= n; });
  return alvo;
}

/** Sorteia o simulado: por matéria, uma versão por família, até o alvo. Devolve { questoes, porMateria }. */
export async function montarSimulado() {
  const alvo = alvoSimulado();
  const questoes = [], porMateria = {};
  for (const m of D.est.materias) {
    const ids = D.est.edital.filter(a => D.materiaDe(a.id) === m.codigo).map(a => a.id);
    const banco = await bancoDe(ids);
    const lista = escolher(banco, alvo[m.codigo], true);
    porMateria[m.codigo] = { alvo: alvo[m.codigo], tem: lista.length, familias: familias(banco).length };
    questoes.push(...lista);
  }
  return { questoes, porMateria }; // em ordem de matéria, como na prova real
}

/** Questões para rever os fatos vencidos do caderno de erros: outra versão da família quando existir. */
export async function montarRevisao(vencidas) {
  const fontes = new Set(vencidas.map(v => v.assunto));
  for (const nome of D.est.simulados) fontes.add('sim:' + nome);
  const banco = await bancoDe([...fontes]);
  const porFam = new Map();
  for (const q of banco) { const f = q.familia || q.id; if (!porFam.has(f)) porFam.set(f, []); porFam.get(f).push(q); }
  const questoes = [];
  for (const v of vencidas) {
    const vs = porFam.get(v.familia) || [];
    if (!vs.length) continue;
    const outras = vs.filter(q => q.id !== v.ultimaQ);
    const p = outras.length ? outras : vs;
    questoes.push(p[Math.floor(Math.random() * p.length)]);
  }
  return { questoes: embaralhar(questoes), fontes: [...fontes] };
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
  if (!semConsulta(s) && it.conferida) return;
  it.resposta = it.resposta === letraOriginal && semConsulta(s) ? null : letraOriginal; // na prova, clicar de novo desmarca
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
  if (!semConsulta(s) || s.foraDesde) return;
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
  const valem = semConsulta(s) ? s.itens : s.itens.filter(i => i.conferida);
  const peso = a => { const m = D.materia(D.materiaDe(a)); return m ? m.peso : 1; };
  const itens = valem.map(i => ({
    q: i.q, assunto: i.assunto, familia: i.familia, ordem: i.ordem, resposta: i.resposta, gabarito: i.gabarito,
    certa: i.anulada || i.resposta === i.gabarito, ...(i.anulada ? { anulada: true } : {}), peso: peso(i.assunto), segundos: Math.round(i.ms / 1000),
  }));
  const ini = new Date(s.inicio);
  const tentativa = {
    id: s.id, modo: s.modo, titulo: s.titulo, assuntos: s.assuntos,
    data: D.ymd(ini), hora: `${String(ini.getHours()).padStart(2, '0')}:${String(ini.getMinutes()).padStart(2, '0')}`,
    duracao_s: Math.round((Math.min(fim, s.limite_ms ? s.inicio + s.limite_ms : fim) - s.inicio) / 1000),
    limite_s: s.limite_ms ? s.limite_ms / 1000 : null,
    entrega: motivo, saidas: s.saidas, fora_s: Math.round(s.fora_ms / 1000),
    total: itens.length, acertos: itens.filter(i => i.certa).length, em_branco: itens.filter(i => !i.resposta).length,
    pontos: itens.reduce((t, i) => t + (i.certa ? i.peso : 0), 0), pontos_max: itens.reduce((t, i) => t + i.peso, 0),
    fontes: s.fontes, voltar: s.voltar, itens,
  };
  limpar();
  if (!itens.length) return { tentativa: null, envio: Promise.resolve({ ok: true }) };
  const envios = [D.registrarTentativa(tentativa)];
  // tempo de estudo: soma por assunto, em minutos
  const porAssunto = {};
  for (const i of itens) porAssunto[i.assunto] = (porAssunto[i.assunto] || 0) + i.segundos;
  for (const [assunto, seg] of Object.entries(porAssunto)) {
    const minutos = Math.round(seg / 60);
    if (minutos >= 1) envios.push(D.registrar({ assunto, data: tentativa.data, hora: tentativa.hora, minutos, tipo: 'questoes', obs: `${nomeModo(s.modo)} no site` }));
  }
  return { tentativa, envio: Promise.all(envios).then(rs => rs.find(r => !r.ok) || { ok: true }) };
}

export function abandonar() { limpar(); }
