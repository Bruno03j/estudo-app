import { h, bloco, aviso, fmtData, fmtPct } from '../ui.js';
import * as D from '../dados.js';
import * as P from '../prova.js';
import { relogio } from '../cronometro.js';

const NOME_SIM0 = 'almt-2013';
const fmtN = x => (Math.round(x * 10) / 10).toString().replace('.', ',');
const telaCheia = () => { if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {}); };
const ehSim0 = t => (t.fontes || []).includes('sim:' + NOME_SIM0);

function sessaoAtiva() {
  const s = P.sessao();
  return s && h('div', null,
    aviso(`Há uma sessão em andamento (${P.nomeModo(s.modo)}): ${s.titulo}.`, 'atencao'),
    h('a', { class: 'botao botao-forte', href: '#/sessao' }, 'Continuar'));
}

function blocoCompleto() {
  const alvo = h('div', null, h('p', { class: 'vazio' }, 'Conferindo o banco de questões…'));
  const comBanco = D.est.edital.map(a => a.id).filter(id => D.est.comBanco.has(id));
  P.bancoDe(comBanco).then(() => {
    const alvos = P.alvoSimulado();
    const linhas = D.est.materias.map(m => {
      const banco = D.est.edital.filter(a => D.materiaDe(a.id) === m.codigo).flatMap(a => D.est.banco[a.id] || []);
      const fams = P.familias(banco).length;
      return { m, alvo: alvos[m.codigo], fams, tem: Math.min(alvos[m.codigo], fams) };
    });
    const n = linhas.reduce((t, l) => t + l.tem, 0);
    const completo = n === linhas.reduce((t, l) => t + l.alvo, 0);
    alvo.replaceChildren(
      h('table', { class: 'tabela tabela-sim' },
        h('thead', null, h('tr', null, ['Matéria', 'Na prova', 'Famílias no banco', 'Entram no simulado'].map((x, i) => h('th', { scope: 'col', class: i >= 1 ? 'num' : null }, x)))),
        h('tbody', null, linhas.map(l => h('tr', null,
          h('td', { 'data-rot': 'Matéria' }, l.m.nome),
          h('td', { 'data-rot': 'Na prova', class: 'num' }, String(l.alvo)),
          h('td', { 'data-rot': 'Famílias no banco', class: 'num' }, String(l.fams)),
          h('td', { 'data-rot': 'Entram', class: 'num' }, h('span', { class: 'tag tag-ac ac-' + (l.tem === l.alvo ? 'ok' : l.tem ? 'medio' : 'baixo') }, `${l.tem} de ${l.alvo}`))))),
        h('tfoot', null, h('tr', null, h('th', { scope: 'row' }, 'Total'), h('td', { class: 'num', 'data-rot': 'Na prova' }, '60'), h('td'), h('td', { class: 'num', 'data-rot': 'Entram' }, `${n} de 60`)))),
      sessaoAtiva() || (n
        ? h('div', { class: 'modo modo-prova' },
          h('h3', null, completo ? 'Simulado completo' : 'Simulado parcial'),
          h('p', null, `${n} questões em ${relogio(n * P.MIN_POR_QUESTAO * 60000)} (4 min por questão), uma versão por família, na ordem das matérias da prova. ` +
            (completo ? 'Nota de 0 a 80 com os pesos do edital.' : 'Faltam questões em algumas matérias: a nota é projetada para os 80 pontos.')),
          h('button', { class: 'botao botao-forte', onclick: async ev => {
            const b = ev.currentTarget; telaCheia(); b.disabled = true;
            try {
              const { questoes } = await P.montarSimulado();
              await P.iniciar({ modo: 'simulado', titulo: completo ? 'Simulado ALMT' : `Simulado parcial (${questoes.length} questões)`, voltar: '#/simulado', questoes, fontes: comBanco });
              location.hash = '#/sessao';
            } catch (e) { alvo.prepend(aviso('Não deu para começar: ' + e.message, 'erro')); b.disabled = false; }
          } }, completo ? 'Começar o simulado' : 'Começar o simulado parcial'))
        : h('p', { class: 'vazio' }, 'Ainda não há questões no banco.')));
  }).catch(e => alvo.replaceChildren(aviso('Não consegui ler o banco: ' + e.message, 'erro')));

  return bloco({
    titulo: 'Simulado no formato da ALMT', classe: 'b-largo',
    legenda: '60 questões: Português 15, RLM 6, Conhecimentos Gerais 5, Legislação 4, Informática 10 e Específicos 20 (Adm. Pública 10, Adm. Materiais 5, Arquivologia 5, como em 2013). Prova de 4 horas, sem consulta, em tela cheia; saídas da tela ficam registradas. A versão de cada fato é sorteada e evita as que você viu nos últimos 30 dias.',
    fonte: 'questoes/<assunto>.json (banco do agente gerador) e materias.json; formato do edital ALMT 01/2013',
  }, alvo);
}

function blocoSim0() {
  if (!D.est.simulados.includes(NOME_SIM0)) {
    return bloco({ titulo: 'Simulado 0: a prova de 2013', classe: 'b-largo', fonte: 'simulados/almt-2013.json' },
      h('p', { class: 'vazio' }, 'A prova de 2013 ainda está sendo transcrita. Quando o arquivo estiver no repositório, ele aparece aqui.'));
  }
  const feitos = D.est.tentativas.filter(ehSim0);
  const alvo = h('div', null, h('p', { class: 'vazio' }, 'Carregando…'));
  P.bancoDe(['sim:' + NOME_SIM0]).then(qs => {
    const ordem = [...qs].sort((a, b) => (a.numero || 0) - (b.numero || 0));
    const anuladas = ordem.filter(q => q.anulada).length;
    alvo.replaceChildren(
      h('p', null, `${ordem.length} questões originais da FGV, na ordem e com as alternativas da prova, em ${relogio(ordem.length * P.MIN_POR_QUESTAO * 60000)}.` + (anuladas ? ` ${anuladas} ${anuladas === 1 ? 'questão anulada vale' : 'anuladas valem'} ponto para todos, como no concurso.` : '')),
      feitos.length && aviso(`Você já fez em ${[...new Set(feitos.map(t => fmtData(t.data)))].join(', ')}. Refazer mede memória, não conhecimento: os fatos que você errou voltam no caderno de erros em outras versões.`, 'atencao'),
      sessaoAtiva() || h('button', { class: 'botao ' + (feitos.length ? '' : 'botao-forte'), onclick: async ev => {
        const b = ev.currentTarget; telaCheia(); b.disabled = true;
        try {
          await P.iniciar({ modo: 'simulado', titulo: 'Simulado 0 — prova ALMT 2013', voltar: '#/simulado', questoes: ordem, fontes: ['sim:' + NOME_SIM0], fixo: true });
          location.hash = '#/sessao';
        } catch (e) { alvo.prepend(aviso('Não deu para começar: ' + e.message, 'erro')); b.disabled = false; }
      } }, feitos.length ? 'Refazer o Simulado 0' : 'Fazer o Simulado 0'));
  }).catch(e => alvo.replaceChildren(aviso('Não consegui ler a prova: ' + e.message, 'erro')));
  return bloco({
    titulo: 'Simulado 0: a prova de 2013', classe: 'b-largo',
    legenda: 'É o diagnóstico de janeiro do plano de estudo: faça uma vez, sem estudar antes, para saber de onde você parte. Corte de 2013 em Cuiabá: 54 pontos.',
    fonte: 'prova e gabarito oficiais ALMT 2013 (FGV), Técnico Legislativo, Tipo 1 (simulados/almt-2013.json)',
  }, alvo);
}

function blocoHistorico() {
  const sims = D.est.tentativas.filter(t => t.modo === 'simulado').sort((a, b) => (b.data + b.hora).localeCompare(a.data + a.hora));
  const total = D.est.metas.pontos_total || 80, metaPts = D.est.metas.meta_pontos || 60;
  return bloco({
    titulo: 'Seus simulados', classe: 'b-largo',
    legenda: `Nota com os pesos do edital; em simulado parcial, projetada para ${total} pontos. Verde: na meta de ${metaPts}. Laranja: abaixo. Clique na data para ver questão por questão.`,
    fonte: 'dados/tentativas-AAAA-MM.json no repositório privado',
  }, sims.length
    ? h('table', { class: 'tabela tabela-sim' },
      h('thead', null, h('tr', null, ['Data', 'Simulado', 'Nota', 'Acerto', 'Tempo', 'Saídas'].map((x, i) => h('th', { scope: 'col', class: i >= 2 ? 'num' : null }, x)))),
      h('tbody', null, sims.map(t => {
        const nota = t.pontos_max ? t.pontos / t.pontos_max * total : null;
        return h('tr', null,
          h('td', { 'data-rot': 'Data' }, h('a', { href: '#/resultado/' + t.id }, fmtData(t.data))),
          h('td', { 'data-rot': 'Simulado' }, t.titulo),
          h('td', { 'data-rot': 'Nota', class: 'num' }, nota == null ? '—' : h('span', { class: 'tag tag-ac ac-' + (nota >= metaPts ? 'ok' : 'medio') }, `${fmtN(nota)} de ${total}`)),
          h('td', { 'data-rot': 'Acerto', class: 'num' }, `${fmtPct(t.acertos / t.total)} (${t.acertos}/${t.total})`),
          h('td', { 'data-rot': 'Tempo', class: 'num' }, relogio(t.duracao_s * 1000)),
          h('td', { 'data-rot': 'Saídas', class: 'num' }, String(t.saidas)));
      })))
    : h('p', { class: 'vazio' }, 'Nenhum simulado ainda.'));
}

export function telaSimulado() {
  return h('div', { class: 'tela' },
    h('h1', null, 'Simulado'),
    h('p', { class: 'cab-prova' }, 'Prova inteira, no tempo e no formato da ALMT. Conta para a nota estimada do painel.'),
    h('div', { class: 'grade' }, blocoCompleto(), blocoSim0(), blocoHistorico()));
}
