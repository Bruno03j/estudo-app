import { h, bloco, aviso, fmtData, fmtDM } from '../ui.js';
import * as D from '../dados.js';
import * as P from '../prova.js';

const ETAPA_ERRO = ['1 dia depois do erro', '7 dias depois', '30 dias depois'];

export function telaRevisao(q) {
  const hj = D.hoje();
  const mat = D.materia(q.materia);
  const cod = mat ? mat.codigo : '';
  const daMat = id => !cod || D.materiaDe(id) === cod;
  const cad = D.caderno().filter(x => daMat(x.assunto));
  const venc = cad.filter(x => x.vencida);
  const em7 = cad.filter(x => !x.vencida && x.proxima <= D.addDias(hj, 7)).length;
  const recorte = `situação de hoje, ${mat ? mat.nome : 'todas as matérias'}`;

  const filtros = h('section', { class: 'filtros', 'aria-label': 'Filtro da revisão' },
    h('label', null, 'Matéria',
      h('select', { onchange: e => { location.hash = '#/revisao' + (e.target.value ? '?materia=' + e.target.value : ''); } },
        h('option', { value: '' }, 'Todas'),
        D.est.materias.map(m => h('option', { value: m.codigo, selected: m.codigo === cod }, m.nome)))),
    h('p', { class: 'filtros-nota' }, 'O filtro vale para todos os blocos.'));

  const ativa = P.sessao();
  const botao = ativa
    ? [aviso(`Há uma sessão em andamento (${P.nomeModo(ativa.modo)}): ${ativa.titulo}.`, 'atencao'), h('a', { class: 'botao botao-forte', href: '#/sessao' }, 'Continuar')]
    : venc.length
      ? h('button', { class: 'botao botao-forte', onclick: async ev => {
        const b = ev.currentTarget; b.disabled = true;
        try {
          const { questoes, fontes } = await P.montarRevisao(venc);
          await P.iniciar({ modo: 'revisao', titulo: `Revisão de erros${mat ? ' — ' + mat.nome : ''}`, voltar: '#/revisao' + (cod ? '?materia=' + cod : ''), questoes, fontes });
          location.hash = '#/sessao';
        } catch (e) { b.after(aviso('Não deu para começar: ' + e.message, 'erro')); b.disabled = false; }
      } }, `Revisar agora (${venc.length} ${venc.length === 1 ? 'fato' : 'fatos'})`)
      : h('p', { class: 'vazio' }, 'Nada para revisar hoje.');

  const caderno = bloco({
    titulo: 'Caderno de erros', classe: 'b-largo',
    legenda: 'Cada questão errada (em prova, simulado, treino ou revisão) põe o fato no caderno. Ele volta 1 dia depois, numa versão diferente da mesma família. Acertou: volta em 7 dias, depois em 30. Acertou na de 30: sai do caderno. Errou de novo: recomeça em 1 dia. A revisão corrige na hora e não conta para a nota.',
    fonte: 'calculado das suas respostas (dados/tentativas-AAAA-MM.json)', recorte,
  }, h('div', { class: 'kpis' },
    h('div', { class: 'kpi ' + (venc.length ? 'kpi-atencao' : 'kpi-ok') }, h('span', { class: 'kpi-valor' }, String(venc.length)), h('span', { class: 'kpi-rotulo' }, 'fatos para revisar hoje')),
    h('div', { class: 'kpi' }, h('span', { class: 'kpi-valor' }, String(cad.length)), h('span', { class: 'kpi-rotulo' }, 'fatos no caderno')),
    h('div', { class: 'kpi' }, h('span', { class: 'kpi-valor' }, String(em7)), h('span', { class: 'kpi-rotulo' }, 'voltam nos próximos 7 dias'))),
  h('div', { class: 'botoes caderno-acao' }, botao),
  cad.length
    ? h('table', { class: 'tabela' },
      h('caption', { class: 'sr' }, 'Fatos no caderno de erros'),
      h('thead', null, h('tr', null, ['Assunto', 'Erros', 'Etapa', 'Próxima revisão'].map((x, i) => h('th', { scope: 'col', class: i === 1 ? 'num' : null }, x)))),
      h('tbody', null, cad.map(x => {
        const a = D.assunto(x.assunto);
        return h('tr', { class: x.vencida ? 'linha-vencida' : '' },
          h('td', { 'data-rot': 'Assunto' }, h('a', { href: '#/a/' + x.assunto, class: 'link-assunto' }, h('strong', null, x.assunto), ' ', a ? a.assunto : ''),
            h('span', { class: 'rot-sub' }, `fato ${x.familia} · último erro em ${fmtData(x.ultimoErro)}`)),
          h('td', { 'data-rot': 'Erros', class: 'num' }, String(x.erros)),
          h('td', { 'data-rot': 'Etapa' }, ETAPA_ERRO[x.etapa]),
          h('td', { 'data-rot': 'Próxima revisão' }, h('span', { class: x.vencida ? 'tag tag-atencao' : 'tag' }, x.proxima < hj ? `atrasada desde ${fmtDM(x.proxima)}` : x.proxima === hj ? 'hoje' : fmtData(x.proxima))));
      })))
    : h('p', { class: 'vazio' }, 'Caderno vazio. Os erros das provas e treinos entram aqui sozinhos.'));

  const sit = D.situacao();
  const assuntos = D.est.edital.filter(a => daMat(a.id) && sit.get(a.id).vencida)
    .sort((a, b) => sit.get(a.id).proxima.localeCompare(sit.get(b.id).proxima));
  const teoria = bloco({
    titulo: `Assuntos para revisar a teoria (${assuntos.length})`, classe: 'b-largo',
    legenda: 'Revisão espaçada do estudo: vence 1 dia depois da teoria, 7 dias depois da 1ª revisão e 30 dias depois das seguintes. Registre a revisão na página do assunto, com o tipo "Revisão".',
    fonte: 'seus registros de estudo (dados/estudo-AAAA-MM.json)', recorte,
  }, assuntos.length
    ? h('ul', { class: 'lista-rev' }, assuntos.map(a => {
      const p = sit.get(a.id).proxima;
      return h('li', null,
        h('a', { href: '#/a/' + a.id }, h('strong', null, a.id), ' ', a.assunto),
        h('span', { class: p < hj ? 'tag tag-atencao' : 'tag' }, p < hj ? `atrasada desde ${fmtDM(p)}` : 'hoje'));
    }))
    : h('p', { class: 'vazio' }, 'Nenhum assunto com revisão vencida.'));

  return h('div', { class: 'tela' }, h('h1', null, 'Revisão'),
    h('p', { class: 'cab-prova' }, 'O que voltar a ver hoje: fatos que você errou e assuntos com revisão vencida.'),
    filtros, h('div', { class: 'grade' }, caderno, teoria));
}

