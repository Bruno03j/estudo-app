import { h, bloco, bolha, fmtH, fmtDM, fmtData, fmtNum, fmtPct } from '../ui.js';
import * as D from '../dados.js';
import { blocoQuestoes } from './bloco-questoes.js';

export function materia(codigo, q) {
  const m = D.materia(codigo);
  if (!m) return h('div', { class: 'tela' }, h('h1', null, 'Matéria não encontrada'), h('a', { href: '#/painel' }, 'Voltar ao painel'));

  const hj = D.hoje();
  const sem = D.inicioSemana(hj);
  const sit = D.situacao();
  const todos = D.est.edital.filter(a => D.materiaDe(a.id) === codigo);
  const total = D.est.metas.pontos_total || 80;

  // ---- filtros (ficam no endereço para sobreviver a recarregar) ----
  const f = { busca: q.busca || '', status: q.status || '', rev: q.rev === '1' };
  const ir = novo => {
    const p = { ...f, ...novo };
    const qs = new URLSearchParams();
    if (p.busca) qs.set('busca', p.busca);
    if (p.status) qs.set('status', p.status);
    if (p.rev) qs.set('rev', '1');
    history.replaceState(null, '', `#/m/${codigo}` + (qs.toString() ? '?' + qs : ''));
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  };
  const statusOpcoes = ['Não iniciado', 'Em estudo', ...D.ETAPAS.slice(1), D.DOMINADO];
  const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const lista = todos.filter(a => {
    const x = sit.get(a.id);
    return (!f.busca || norm(a.id + ' ' + a.assunto).includes(norm(f.busca)))
      && (!f.status || x.status === f.status)
      && (!f.rev || x.vencida);
  });

  const especifico = m.bloco === 'Específicos';
  const cabecalho = h('div', { class: 'cab-materia' },
    h('p', { class: 'olho' }, m.bloco),
    h('h1', null, m.nome),
    h('p', { class: 'cab-prova' },
      especifico
        ? `20 questões de peso 2 no bloco de Específicos, divididas entre 3 matérias: cerca de ${fmtNum(m.pontos)} pontos (${fmtPct(m.pontos / total)} da nota).`
        : `${m.questoes} questões de peso ${m.peso}: ${fmtNum(m.pontos)} pontos (${fmtPct(m.pontos / total)} da nota).`));

  const minSem = D.minutos(sem, D.addDias(sem, 6), codigo);
  const vistos = todos.filter(a => sit.get(a.id).teoria).length;
  const venc = todos.filter(a => sit.get(a.id).vencida).length;
  const meta = D.est.metas.meta_acerto || 0.8;
  const prova = D.resumo(D.respostasProva(D.addDias(hj, -(D.JANELA_ACERTO - 1)), hj).filter(i => D.materiaDe(i.assunto) === codigo));
  const dominados = todos.filter(a => sit.get(a.id).status === D.DOMINADO).length;
  const resumo = bloco({
    titulo: 'Como está a matéria',
    legenda: `Verde: meta batida. Laranja: abaixo da meta ou revisão pendente. Acerto: só provas sem consulta dos últimos ${D.JANELA_ACERTO} dias. Dominado: acerto na meta com ${D.MIN_QUESTOES} questões ou mais e 2 revisões feitas.`,
    fonte: 'seus registros de estudo, suas provas (dados/tentativas-AAAA-MM.json) e ciclo de estudo (materias.json)',
    recorte: `semana atual (${fmtDM(sem)} a ${fmtDM(D.addDias(sem, 6))}) e situação de hoje`,
  }, h('div', { class: 'kpis' },
    h('div', { class: 'kpi ' + (minSem >= m.horas_semana * 60 ? 'kpi-ok' : 'kpi-atencao') },
      h('span', { class: 'kpi-valor' }, fmtH(minSem)), h('span', { class: 'kpi-rotulo' }, 'na semana'),
      h('span', { class: 'kpi-detalhe' }, `meta do ciclo: ${fmtH(m.horas_semana * 60)}`)),
    h('div', { class: 'kpi' }, h('span', { class: 'kpi-valor' }, `${vistos} de ${todos.length}`),
      h('span', { class: 'kpi-rotulo' }, 'assuntos com teoria vista')),
    h('div', { class: 'kpi ' + (venc ? 'kpi-atencao' : 'kpi-ok') }, h('span', { class: 'kpi-valor' }, String(venc)),
      h('span', { class: 'kpi-rotulo' }, 'revisões para hoje ou atrasadas')),
    h('div', { class: 'kpi ' + (prova.n ? (prova.pct >= meta ? 'kpi-ok' : 'kpi-atencao') : '') },
      h('span', { class: 'kpi-valor' }, prova.n ? fmtPct(prova.pct) : '—'),
      h('span', { class: 'kpi-rotulo' }, 'de acerto nas provas'),
      h('span', { class: 'kpi-detalhe' }, prova.n ? `${prova.certas} de ${prova.n} questões · meta ${fmtPct(meta)}` : 'nenhuma prova ainda')),
    h('div', { class: 'kpi' }, h('span', { class: 'kpi-valor' }, `${dominados} de ${todos.length}`),
      h('span', { class: 'kpi-rotulo' }, 'assuntos dominados'))));

  let tempo;
  const filtros = h('div', { class: 'filtros filtros-bloco', role: 'search' },
    h('label', null, 'Buscar assunto',
      h('input', { type: 'search', id: 'busca', value: f.busca, placeholder: 'ex.: crase, posse, arquivo', oninput: e => { clearTimeout(tempo); const v = e.target.value; tempo = setTimeout(() => ir({ busca: v }), 300); } })),
    h('label', null, 'Situação',
      h('select', { onchange: e => ir({ status: e.target.value }) },
        h('option', { value: '' }, 'Todas'),
        statusOpcoes.map(s => h('option', { value: s, selected: s === f.status }, s)))),
    h('label', { class: 'check' },
      h('input', { type: 'checkbox', checked: f.rev, onchange: e => ir({ rev: e.target.checked }) }),
      'Só revisão para hoje'));

  const tabela = h('table', { class: 'tabela' },
    h('caption', { class: 'sr' }, `Assuntos de ${m.nome}`),
    h('thead', null, h('tr', null,
      ['', 'Assunto', 'Situação', 'Horas', 'Acerto (provas)', 'Teoria em', 'Próxima revisão'].map(t => h('th', { scope: 'col' }, t)))),
    h('tbody', null, lista.map(a => {
      const x = sit.get(a.id);
      return h('tr', { class: x.vencida ? 'linha-vencida' : '' },
        h('td', { class: 'td-bolha' }, bolha(x.etapa, { vencida: x.vencida })),
        h('td', { 'data-rot': 'Assunto' }, h('a', { href: '#/a/' + a.id, class: 'link-assunto' }, h('strong', null, a.id), ' ', a.assunto)),
        h('td', { 'data-rot': 'Situação' }, x.status),
        h('td', { 'data-rot': 'Horas', class: 'num' }, x.min ? fmtH(x.min) : '—'),
        h('td', { 'data-rot': 'Acerto (provas)', class: 'num' }, x.prova.n ? h('span', { class: 'tag tag-ac ac-' + x.faixa }, `${fmtPct(x.prova.pct)} · ${x.prova.n} q.`) : '—'),
        h('td', { 'data-rot': 'Teoria em' }, fmtData(x.teoria)),
        h('td', { 'data-rot': 'Próxima revisão' },
          x.proxima ? h('span', { class: x.vencida ? 'tag tag-atencao' : 'tag' }, x.proxima < hj ? `atrasada (${fmtDM(x.proxima)})` : x.proxima === hj ? 'hoje' : fmtData(x.proxima)) : '—'));
    })));

  const assuntos = bloco({
    titulo: `Assuntos do edital (${lista.length} de ${todos.length})`, classe: 'b-largo',
    legenda: h('span', { class: 'legenda-bolhas' },
      [0, 1, 2, 3].map(e => h('span', null, bolha(e), ' ', D.ETAPAS[e])),
      h('span', null, bolha(1, { vencida: true }), ' Revisão para hoje ou atrasada')),
    fonte: 'Anexo I do edital ALMT 01/2013, Técnico Legislativo (edital.json) e seus registros de estudo',
    recorte: [f.busca && `busca "${f.busca}"`, f.status && `situação ${f.status}`, f.rev && 'só revisão para hoje'].filter(Boolean).join(', ') || 'todos os assuntos',
  }, filtros, lista.length ? tabela : h('p', { class: 'vazio' }, 'Nenhum assunto com esses filtros.'),
  h('p', { class: 'dica' }, 'Clique no assunto para estudar, registrar o tempo e ver as questões.'));

  const questoes = blocoQuestoes({ assuntos: todos.map(a => a.id), titulo: m.nome, voltar: '#/m/' + codigo });
  return h('div', { class: 'tela tela-materia' }, cabecalho, h('div', { class: 'grade' }, resumo, questoes, assuntos));
}
