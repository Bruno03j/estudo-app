// Estado do site: edital, matérias, metas e registros de estudo.
// Cada registro vai primeiro para uma fila neste aparelho e depois para o GitHub,
// assim nada se perde sem internet.
import * as gh from './gh.js';

const LS_FILA = 'ea.pendentes';
export const INTERVALOS_REVISAO = [1, 7, 30]; // dias depois da teoria, da 1ª e da 2ª revisão em diante

export const est = {
  edital: [], materias: [], metas: {}, metasSha: null,
  sessoes: [], banco: {}, carregado: false,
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
const arqMes = data => `dados/estudo-${data.slice(0, 7)}.json`;

// ---------- carga ----------
export async function carregar() {
  const [ed, ma, me, lista] = await Promise.all([
    gh.lerJson('edital.json'), gh.lerJson('materias.json'),
    gh.lerJson('dados/metas.json'), gh.listar('dados'),
  ]);
  if (!ed || !ma) throw new Error('O repositório não tem edital.json ou materias.json.');
  est.edital = ed.dados;
  est.materias = ma.dados;
  est.metas = me ? me.dados : { horas_semana: 22, meta_acerto: 0.8 };
  est.metasSha = me ? me.sha : null;
  const arquivos = lista.filter(f => /^estudo-\d{4}-\d{2}\.json$/.test(f.name));
  const lidos = await Promise.all(arquivos.map(f => gh.lerJson('dados/' + f.name)));
  est.sessoes = lidos.flatMap(l => (l ? l.dados : []));
  for (const op of fila()) est.sessoes = aplicar(est.sessoes, op);
  est.carregado = true;
}

export async function bancoDe(id) {
  if (!(id in est.banco)) {
    const r = await gh.lerJson(`questoes/${id}.json`);
    est.banco[id] = r ? r.dados : [];
  }
  return est.banco[id];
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
  if (op.op === 'add') return lista.some(s => s.id === op.sessao.id) ? lista : [...lista, op.sessao];
  return lista.filter(s => s.id !== op.id);
}

const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

function enfileirar(op) {
  op.k = novoId();
  gravarFila([...fila(), op]);
  est.sessoes = aplicar(est.sessoes, op);
  return enviar();
}

/** Registra um bloco de estudo: { assunto, data, hora, minutos, tipo, obs }. */
export function registrar(s) {
  const sessao = { id: novoId(), ...s, registrado_em: new Date().toISOString() };
  return enfileirar({ op: 'add', arq: arqMes(sessao.data), sessao });
}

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
        const o = ops[0];
        const msg = ops.length === 1 && o.op === 'add'
          ? `estudo: ${o.sessao.assunto}, ${o.sessao.minutos} min (${o.sessao.tipo})`
          : `estudo: ${ops.length} alterações em ${arq}`;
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
  return m;
}

/** Minutos no intervalo [ini, fim] (datas AAAA-MM-DD), opcionalmente só de uma matéria. */
export function minutos(ini, fim, codigo) {
  return est.sessoes
    .filter(s => s.data >= ini && s.data <= fim && (!codigo || materiaDe(s.assunto) === codigo))
    .reduce((t, s) => t + s.minutos, 0);
}
