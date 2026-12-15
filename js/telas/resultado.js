import { h, bloco, aviso, fmtData, fmtPct } from '../ui.js';
import * as D from '../dados.js';
import * as P from '../prova.js';
import { relogio } from '../cronometro.js';
import { alternativas, fontesDa, figuras } from './sessao.js';

const redesenhar = () => window.dispatchEvent(new HashChangeEvent('hashchange'));
const mmss = s => relogio(s * 1000);
const fmtN = x => (Math.round(x * 10) / 10).toString().replace('.', ',');

export function telaResultado(id) {
  const t = D.est.tentativas.find(x => x.id === id);
  if (!t) return h('div', { class: 'tela' }, h('h1', null, 'Resultado não encontrado'), h('a', { href: '#/painel' }, 'Voltar ao painel'));
  const prova = P.semConsulta(t);
  const meta = D.est.metas.meta_acerto || 0.8;
  const pct = t.total ? t.acertos / t.total : 0;
  const media = t.total ? t.duracao_s / t.total / 60 : 0;

  // simulado: nota com os pesos e quadro por matéria
  let blocoSim = null, kNota = null;
  if (t.modo === 'simulado' && t.pontos_max) {
    const total = D.est.metas.pontos_total || 80, metaPts = D.est.metas.meta_pontos || 60, corte = D.est.metas.corte_2013 || 54;
    const proj = t.pontos / t.pontos_max * total;
    const completo = Math.round(t.pontos_max) === total;
    kNota = h('div', { class: 'kpi ' + (proj >= metaPts ? 'kpi-ok' : 'kpi-atencao') },
      h('span', { class: 'kpi-valor' }, completo ? `${fmtN(t.pontos)} de ${total}` : `${fmtN(proj)} de ${total}`),
      h('span', { class: 'kpi-rotulo' }, completo ? 'pontos (específicos valem 2)' : 'pontos, projeção para a prova inteira'),
      h('span', { class: 'kpi-detalhe' }, `corte 2013: ${corte} · meta: ${metaPts}${completo ? '' : ` · base: ${fmtN(t.pontos)} de ${fmtN(t.pontos_max)} pontos possíveis`}`));
    const linhas = D.est.materias.map(m => {
      const its = t.itens.filter(i => D.materiaDe(i.assunto) === m.codigo);
      return { m, n: its.length, c: its.filter(i => i.certa).length, p: its.reduce((s, i) => s + (i.certa ? i.peso : 0), 0), pm: its.reduce((s, i) => s + i.peso, 0) };
    }).filter(l => l.n);
    blocoSim = bloco({
      titulo: 'Por matéria',
      legenda: `Peso 1 nos Básicos e 2 nos Específicos, como na ALMT 2013. Verde: acerto na meta (${fmtPct(meta)}).`,
      fonte: 'este simulado e pesos por matéria (materias.json)',
    }, h('table', { class: 'tabela tabela-sim' },
      h('thead', null, h('tr', null, ['Matéria', 'Acertos', '%', 'Pontos'].map((x, i) => h('th', { scope: 'col', class: i >= 1 ? 'num' : null }, x)))),
      h('tbody', null, linhas.map(l => h('tr', null,
        h('td', { 'data-rot': 'Matéria' }, l.m.nome),
        h('td', { 'data-rot': 'Acertos', class: 'num' }, `${l.c} de ${l.n}`),
        h('td', { 'data-rot': '%', class: 'num' }, h('span', { class: 'tag tag-ac ac-' + (l.c / l.n >= meta ? 'ok' : l.c / l.n >= meta - 0.2 ? 'medio' : 'baixo') }, fmtPct(l.c / l.n))),
        h('td', { 'data-rot': 'Pontos', class: 'num' }, `${fmtN(l.p)} de ${fmtN(l.pm)}`)))),
      h('tfoot', null, h('tr', null, h('th', { scope: 'row' }, 'Total'), h('td', { class: 'num', 'data-rot': 'Acertos' }, `${t.acertos} de ${t.total}`), h('td', { class: 'num', 'data-rot': '%' }, fmtPct(pct)), h('td', { class: 'num', 'data-rot': 'Pontos' }, `${fmtN(t.pontos)} de ${fmtN(t.pontos_max)}`)))));
  }

  const numeros = bloco({
    titulo: 'Resultado', classe: 'b-largo',
    legenda: prova
      ? `Verde: acerto na meta (${fmtPct(meta)}) ou ritmo dentro de ${P.MIN_POR_QUESTAO} min por questão. Laranja: abaixo. A prova conta para o painel de acerto; o treino não, porque tem consulta.`
      : `Treino não conta para a nota estimada, porque tem consulta. Verde: acerto na meta (${fmtPct(meta)}).`,
    fonte: `dados/tentativas-${t.data.slice(0, 7)}.json no repositório privado`,
    recorte: `${prova ? 'prova' : 'treino'} de ${fmtData(t.data)} às ${t.hora}`,
  }, h('div', { class: 'kpis' },
    kNota,
    h('div', { class: 'kpi ' + (pct >= meta ? 'kpi-ok' : 'kpi-atencao') },
      h('span', { class: 'kpi-valor' }, `${t.acertos} de ${t.total}`),
      h('span', { class: 'kpi-rotulo' }, `${fmtPct(pct)} de acerto`),
      h('span', { class: 'kpi-detalhe' }, `meta: ${fmtPct(meta)}${t.em_branco ? ` · ${t.em_branco} em branco` : ''}`)),
    h('div', { class: 'kpi ' + (media <= P.MIN_POR_QUESTAO ? 'kpi-ok' : 'kpi-atencao') },
      h('span', { class: 'kpi-valor' }, mmss(t.duracao_s)),
      h('span', { class: 'kpi-rotulo' }, 'tempo total'),
      h('span', { class: 'kpi-detalhe' }, `${media.toFixed(1).replace('.', ',')} min por questão (prova real: ${P.MIN_POR_QUESTAO})${t.entrega === 'tempo' ? ' · entregue pelo tempo' : ''}`)),
    prova && h('div', { class: 'kpi ' + (t.saidas ? 'kpi-atencao' : 'kpi-ok') },
      h('span', { class: 'kpi-valor' }, String(t.saidas)),
      h('span', { class: 'kpi-rotulo' }, t.saidas === 1 ? 'saída da tela' : 'saídas da tela'),
      h('span', { class: 'kpi-detalhe' }, t.saidas ? `${mmss(t.fora_s)} fora da prova` : 'sem consulta'))));

  const lista = h('div', null, aviso('Carregando as questões…'));
  P.bancoDe(t.fontes || t.assuntos).then(banco => {
    const mapa = new Map(banco.map(q => [q.id, q]));
    lista.replaceChildren(...t.itens.map((it, i) => {
      const q = mapa.get(it.q);
      const estado = it.anulada ? 'Anulada (ponto para todos)' : it.certa ? 'Certa' : it.resposta ? 'Errada' : 'Em branco';
      return h('details', { class: 'revisao-q ' + (it.certa ? 'ok' : 'erro'), open: !it.certa },
        h('summary', null,
          h('span', { class: 'rq-num' }, String(i + 1)),
          h('span', { class: 'rq-estado' }, estado),
          h('span', { class: 'rot-sub' }, `${it.assunto} · ${mmss(it.segundos)}`)),
        q ? [
          q.texto_apoio && h('div', { class: 'q-apoio' }, q.texto_apoio),
          h('p', { class: 'q-enun' }, q.enunciado),
          figuras(q),
          alternativas(q, it, { revelar: true }),
          fontesDa(q),
        ] : h('p', { class: 'vazio' }, 'Esta questão não está mais no banco.'));
    }));
  }).catch(e => lista.replaceChildren(aviso('Não consegui carregar as questões: ' + e.message, 'erro')));

  const questoes = bloco({
    titulo: 'Questão por questão', classe: 'b-largo',
    legenda: 'Erradas e em branco vêm abertas. As letras são as que apareceram na sua prova (as alternativas são embaralhadas a cada vez).',
    fonte: 'questoes/<assunto>.json no repositório privado (gabarito, justificativa e trecho da fonte oficial)',
  }, lista);

  return h('div', { class: 'tela tela-resultado' },
    h('p', { class: 'olho' }, P.nomeModo(t.modo)),
    h('h1', null, t.titulo),
    h('div', { class: 'botoes topo-botoes' },
      h('a', { class: 'botao', href: t.voltar || '#/painel' }, '← Voltar'),
      D.nPendentes() > 0 && h('span', { class: 'tag tag-atencao' }, 'Enviando ao GitHub…')),
    h('div', { class: 'grade' }, numeros, blocoSim, questoes));
}

export { redesenhar };
