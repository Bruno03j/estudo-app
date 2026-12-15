// Estado do site: edital, matérias, metas e registros de estudo.
// Cada registro vai primeiro para uma fila neste aparelho e depois para o GitHub,
// assim nada se perde sem internet.
import * as gh from './gh.js';

const LS_FILA = 'ea.pendentes';
export const INTERVALOS_REVISAO = [1, 7, 30]; // dias depois da teoria, da 1ª e da 2ª revisão em diante

export const est = {
  edital: [], materias: [], metas: {}, metasSha: null,
  sessoes: [], tentativas: [], banco: {}, comBanco: new Set(), simulados: [], imagens: {}, carregado: false,
  arquivos: { questoes: [], simulados: [] }, // listagens com o sha de cada arquivo, para a cópia offline
};

// ---------- datas (sempre no fuso do aparelho, formato AAAA-MM-DD) ----------
const z = n => String(n).padStart(2, '0');
export const ymd = d => `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
export const paraData = s => { const [a, m, d] = s.split('-').map(Number); return new Date(a, m - 1, d); };
export const hoje = () => ymd(new Date());
export const agoraHora = () => { const d = new Date(); return `${z(d.getHours())}:${z(d.getMinutes())}`; };
export const addDias = (s, n) => { const d = paraData(s); d.setDate(d.getDate() + n); return ymd(d); };
/** Semana de domingo a sábado: devolve o domingo. */
export const inicioSemana = s => { const d = paraData(s); d.setDate(d.getDate() - d.getDay()); return ymd(d); };

export const materiaDe = id => id.slice(0, 3);
export const materia = codigo => est.materias.find(m => m.codigo === codigo);
export const assunto = id => est.edital.find(a => a.id === id);
const PREFIXO = { sessoes: 'estudo', tentativas: 'tentativas' };
const arqMes = (data, col = 'sessoes') => `dados/${PREFIXO[col]}-${data.slice(0, 7)}.json`;

// ---------- carga ----------
export async function carregar() {
  const [ed, ma, me, lista, banco, sims] = await Promise.all([
    gh.lerJson('edital.json'), gh.lerJson('materias.json'),
    gh.lerJson('dados/metas.json'), gh.listar('dados'), gh.listar('questoes'), gh.listar('simulados'),
  ]);
  est.simulados = sims.filter(f => f.type !== 'dir' && f.name.endsWith('.json')).map(f => f.name.replace(/\.json$/, ''));
  if (!ed || !ma) throw new Error('O repositório não tem edital.json ou materias.json.');
  est.edital = ed.dados;
  est.materias = ma.dados;
  est.metas = me ? me.dados : { horas_semana: 22, meta_acerto: 0.8 };
  est.metasSha = me ? me.sha : null;
  est.comBanco = new Set(banco.map(f => f.name.replace(/\.json$/, '')));
  est.arquivos = { questoes: banco.filter(f => f.name.endsWith('.json')), simulados: sims };
  for (const col of Object.keys(PREFIXO)) {
    const re = new RegExp(`^${PREFIXO[col]}-\\d{4}-\\d{2}\\.json$`);
    const lidos = await Promise.all(lista.filter(f => re.test(f.name)).map(f => gh.lerJson('dados/' + f.name)));
    est[col] = lidos.flatMap(l => (l ? l.dados : []));
  }
  for (const op of fila()) est[op.col || 'sessoes'] = aplicar(est[op.col || 'sessoes'], op);
  est.carregado = true;
  if (!gh.rede.offline) localStorage.setItem(LS_SINC, new Date().toISOString());
}

// ---------- cópia para estudar sem internet ----------
const LS_SINC = 'ea.sincronizado_em';
const LS_BAIXADO = 'ea.baixado_em';
export const sincronizadoEm = () => localStorage.getItem(LS_SINC);
export const baixadoEm = () => localStorage.getItem(LS_BAIXADO);

/** Tudo o que a prova e o simulado precisam: bancos, simulados prontos e as figuras deles. */
async function arquivosParaCopia() {
  const lista = est.arquivos.questoes.map(f => ({ caminho: 'questoes/' + f.name, sha: f.sha, tipo: 'json' }));
  for (const f of est.arquivos.simulados) {
    if (f.type === 'dir') {
      let figuras = [];
      try { figuras = await gh.listar('simulados/' + f.name); } catch { /* sem internet e sem cópia da pasta */ }
      for (const im of figuras) {
        if (/\.(png|jpe?g)$/i.test(im.name)) lista.push({ caminho: `simulados/${f.name}/${im.name}`, sha: im.sha, tipo: 'imagem' });
      }
    } else if (f.name.endsWith('.json')) lista.push({ caminho: 'simulados/' + f.name, sha: f.sha, tipo: 'json' });
  }
  return lista;
}

/** Situação da cópia: { total, prontos }. */
export async function estadoCopia() {
  const lista = await arquivosParaCopia();
  const ok = await Promise.all(lista.map(a => gh.temCopia(a.caminho, a.sha)));
  return { total: lista.length, prontos: ok.filter(Boolean).length };
}

let baixando = null;
/** Baixa para este aparelho o que falta ou mudou. Devolve { total, baixados, erro }. */
export function baixarTudo() {
  if (!baixando) baixando = _baixarTudo().finally(() => { baixando = null; });
  return baixando;
}
async function _baixarTudo() {
  const lista = await arquivosParaCopia();
  let baixados = 0, erro = null;
  for (const a of lista) {
    if (await gh.temCopia(a.caminho, a.sha)) continue;
    try {
      if (a.tipo === 'imagem') { const url = await gh.lerImagem(a.caminho); if (url) est.imagens[a.caminho] = url; }
      else {
        const r = await gh.lerJson(a.caminho);
        const id = a.caminho.startsWith('questoes/') ? a.caminho.slice(9, -5) : 'sim:' + a.caminho.slice(10, -5);
        if (r) est.banco[id] = r.dados;
      }
      baixados++;
    } catch (e) { erro = e; if (gh.rede.offline) break; }
  }
  if (!erro) localStorage.setItem(LS_BAIXADO, new Date().toISOString());
  return { total: lista.length, baixados, erro };
}

/** Questões de um assunto (ID do edital) ou de um simulado pronto ('sim:<nome>'). */
export async function bancoDe(id) {
  if (id.startsWith('sim:')) {
    if (!(id in est.banco)) { const r = await gh.lerJson(`simulados/${id.slice(4)}.json`); est.banco[id] = r ? r.dados : []; }
    return est.banco[id];
  }
  if (!est.comBanco.has(id)) return [];
  if (!(id in est.banco)) {
    const r = await gh.lerJson(`questoes/${id}.json`);
    est.banco[id] = r ? r.dados : [];
  }
  return est.banco[id];
}

export async function imagem(caminho) {
  if (!(caminho in est.imagens)) est.imagens[caminho] = await gh.lerImagem(caminho);
  return est.imagens[caminho];
}

export async function salvarMetas(novas) {
  est.metasSha = await gh.gravarJson('dados/metas.json', novas, est.metasSha, 'metas: atualiza');
  est.metas = novas;
}

// ---------- fila de envio ----------
function fila() { try { return JSON.parse(localStorage.getItem(LS_FILA)) || []; } catch { return []; } }
function gravarFila(f) { localStorage.setItem(LS_FILA, JSON.stringify(f)); }
export const nPendentes = () => fila().length;

function aplicar(lista, op) {
  const item = op.item || op.sessao;
  if (op.op === 'add') return lista.some(s => s.id === item.id) ? lista : [...lista, item];
  return lista.filter(s => s.id !== op.id);
}

const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

function enfileirar(op) {
  op.k = novoId();
  op.col = op.col || 'sessoes';
  gravarFila([...fila(), op]);
  est[op.col] = aplicar(est[op.col], op);
  return enviar();
}

/** Registra um bloco de estudo: { assunto, data, hora, minutos, tipo, obs }. */
export function registrar(s) {
  const sessao = { id: novoId(), ...s, registrado_em: new Date().toISOString() };
  return enfileirar({ op: 'add', arq: arqMes(sessao.data), item: sessao });
}

/** Registra uma prova ou treino terminado. */
export function registrarTentativa(t) {
  const item = { ...t, registrado_em: new Date().toISOString() };
  return enfileirar({ op: 'add', col: 'tentativas', arq: arqMes(item.data, 'tentativas'), item });
}
export const novaId = () => novoId();

export function apagar(sessao) {
  return enfileirar({ op: 'del', arq: arqMes(sessao.data), id: sessao.id });
}

let emAndamento = null;
const ouvintes = new Set();
export const aoMudarEnvio = fn => ouvintes.add(fn);
const avisar = r => ouvintes.forEach(fn => fn(r));

/** Envia a fila ao GitHub. Devolve { ok, erro }. Chamadas simultâneas esperam a mesma rodada. */
export function enviar() {
  if (!emAndamento) emAndamento = _enviar().then(r => { avisar(r); return r; }).finally(() => { emAndamento = null; });
  return emAndamento;
}

async function _enviar() {
  avisar({ enviando: true });
  for (let volta = 0; volta < 20; volta++) {
    const f = fila();
    if (!f.length) return { ok: true };
    const arq = f[0].arq;
    const ops = f.filter(o => o.arq === arq);
    let ok = false, erro = null;
    for (let tentativa = 0; tentativa < 3 && !ok; tentativa++) {
      try {
        const atual = await gh.lerJson(arq);
        let lista = atual ? atual.dados : [];
        for (const op of ops) lista = aplicar(lista, op);
        lista.sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
        const o = ops[0], it = o.item || o.sessao;
        const msg = ops.length > 1 || o.op !== 'add' ? `dados: ${ops.length} alterações em ${arq}`
          : o.col === 'tentativas' ? `questoes: ${it.modo} ${it.assuntos.join(', ')}, ${it.acertos}/${it.total}`
            : `estudo: ${it.assunto}, ${it.minutos} min (${it.tipo})`;
        await gh.gravarJson(arq, lista, atual && atual.sha, msg);
        ok = true;
      } catch (e) {
        erro = e;
        if (![409, 422].includes(e.status)) break; // 409/422: alguém gravou antes; lê de novo e tenta
      }
    }
    if (!ok) return { ok: false, erro };
    const feitos = new Set(ops.map(o => o.k));
    gravarFila(fila().filter(o => !feitos.has(o.k)));
  }
  return { ok: true };
}

// ---------- contas ----------
export const ETAPAS = ['Não iniciado', 'Teoria vista', '1 revisão feita', '2 revisões ou mais'];

/** Situação de cada assunto: minutos, teoria, revisões, próxima revisão e etapa (0 a 3). */
export function situacao() {
  const m = new Map(est.edital.map(a => [a.id, { min: 0, sessoes: [], teoria: null, revisoes: [], proxima: null }]));
  const ordem = [...est.sessoes].sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
  for (const s of ordem) {
    const x = m.get(s.assunto);
    if (!x) continue;
    x.min += s.minutos;
    x.sessoes.push(s);
    if (s.tipo === 'teoria' && !x.teoria) x.teoria = s.data;
    else if (s.tipo === 'revisao' && x.teoria && s.data >= x.teoria) x.revisoes.push(s.data);
  }
  const h = hoje();
  for (const x of m.values()) {
    if (x.teoria) {
      const base = x.revisoes.at(-1) || x.teoria;
      x.proxima = addDias(base, INTERVALOS_REVISAO[Math.min(x.revisoes.length, INTERVALOS_REVISAO.length - 1)]);
    }
    x.etapa = x.teoria ? 1 + Math.min(x.revisoes.length, 2) : 0;
    x.status = x.etapa ? ETAPAS[x.etapa] : (x.sessoes.length ? 'Em estudo' : ETAPAS[0]);
    x.vencida = !!x.proxima && x.proxima <= h;
  }
  // acerto nas provas dos últimos JANELA_ACERTO dias
  const itens = respostasProva(addDias(h, -(JANELA_ACERTO - 1)), h);
  const meta = est.metas.meta_acerto || 0.8;
  for (const [id, x] of m) {
    x.prova = resumo(itens.filter(i => i.assunto === id));
    x.faixa = faixa(x.prova.pct, x.prova.n);
    if (x.prova.n >= MIN_QUESTOES && x.prova.pct >= meta && x.revisoes.length >= 2) x.status = DOMINADO;
  }
  return m;
}

// ---------- acerto (só prova e simulado; treino tem consulta e não entra) ----------
export const JANELA_ACERTO = 60;   // dias
export const MIN_QUESTOES = 5;     // mínimo de questões para a conta valer
export const DOMINADO = 'Dominado';

/** Respostas de prova entre ini e fim (datas AAAA-MM-DD), cada uma com a data da prova. */
export function respostasProva(ini, fim) {
  return est.tentativas
    .filter(t => (t.modo === 'prova' || t.modo === 'simulado') && t.data >= ini && t.data <= fim)
    .flatMap(t => t.itens.map(i => ({ ...i, data: t.data })));
}

/** { n, certas, pct, seg } de uma lista de respostas (em branco conta como erro). */
export function resumo(itens) {
  const n = itens.length, certas = itens.filter(i => i.certa).length;
  return { n, certas, pct: n ? certas / n : null, seg: n ? itens.reduce((t, i) => t + (i.segundos || 0), 0) / n : null };
}

/** Faixa de cor: 'sem' (poucas questões), 'baixo' (< meta - 20 p.p.), 'medio', 'ok' (>= meta). */
export function faixa(pct, n) {
  const meta = est.metas.meta_acerto || 0.8;
  if (pct == null || n < MIN_QUESTOES) return 'sem';
  return pct >= meta ? 'ok' : pct >= meta - 0.2 ? 'medio' : 'baixo';
}

/**
 * Nota estimada até `fim`: acerto de cada matéria (últimos JANELA_ACERTO dias) × pontos da matéria.
 * Só entram matérias com MIN_QUESTOES ou mais. A projeção leva a média das matérias testadas para os 80 pontos.
 */
export function notaEstimada(fim) {
  const itens = respostasProva(addDias(fim, -(JANELA_ACERTO - 1)), fim);
  let pontos = 0, cobertos = 0;
  const porMateria = {};
  for (const m of est.materias) {
    const r = resumo(itens.filter(i => materiaDe(i.assunto) === m.codigo));
    porMateria[m.codigo] = r;
    if (r.n >= MIN_QUESTOES) { pontos += r.pct * m.pontos; cobertos += m.pontos; }
  }
  const total = est.metas.pontos_total || 80;
  return { pontos, cobertos, total, projecao: cobertos ? pontos / cobertos * total : null, porMateria, n: itens.length };
}

/** Minutos no intervalo [ini, fim] (datas AAAA-MM-DD), opcionalmente só de uma matéria. */
export function minutos(ini, fim, codigo) {
  return est.sessoes
    .filter(s => s.data >= ini && s.data <= fim && (!codigo || materiaDe(s.assunto) === codigo))
    .reduce((t, s) => t + s.minutos, 0);
}

// ---------- caderno de erros ----------
export const INTERVALOS_ERRO = [1, 7, 30]; // dias até rever o fato depois de errar, e depois de cada acerto na revisão

/**
 * Caderno de erros, calculado a partir de todas as respostas (qualquer modo), em ordem.
 * Errou: o fato (família) entra no caderno e volta em 1 dia. Acertou na data ou depois: avança para 7 e 30 dias;
 * acertou na de 30 dias: sai do caderno. Errou de novo: volta para 1 dia.
 * Devolve uma lista { familia, assunto, etapa, proxima, erros, ultimaQ, vencida }.
 */
export function caderno() {
  const resp = est.tentativas
    .flatMap(t => t.itens.map(i => ({ ...i, data: t.data, hora: t.hora })))
    .sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
  const m = new Map();
  for (const r of resp) {
    const fam = r.familia || r.q;
    let x = m.get(fam);
    if (!r.certa && !r.anulada) {
      if (!x) { x = { familia: fam, assunto: r.assunto, erros: 0 }; m.set(fam, x); }
      x.erros += 1; x.etapa = 0; x.proxima = addDias(r.data, INTERVALOS_ERRO[0]); x.ultimaQ = r.q; x.ultimoErro = r.data;
    } else if (x && x.etapa != null && r.data >= x.proxima) {
      x.etapa += 1;
      if (x.etapa >= INTERVALOS_ERRO.length) x.etapa = null; // saiu do caderno
      else x.proxima = addDias(r.data, INTERVALOS_ERRO[x.etapa]);
    }
  }
  const h = hoje();
  return [...m.values()].filter(x => x.etapa != null).map(x => ({ ...x, vencida: x.proxima <= h }))
    .sort((a, b) => a.proxima.localeCompare(b.proxima));
}
