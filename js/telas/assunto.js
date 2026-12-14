import { h, bloco, aviso, bolha, fmtH, fmtMin, fmtData, fmtDM } from '../ui.js';
import * as D from '../dados.js';
import * as C from '../cronometro.js';

const TIPOS = [
  { v: 'teoria', rot: 'Teoria', dica: 'primeiro estudo do assunto: aula, leitura da lei, resumo' },
  { v: 'revisao', rot: 'Revisão', dica: 'rever o que já estudou (conta para a revisão espaçada)' },
  { v: 'questoes', rot: 'Questões', dica: 'questões feitas fora do site' },
];
const ROT_TIPO = Object.fromEntries(TIPOS.map(t => [t.v, t.rot]));

let recado = null; // mensagem que sobrevive a um redesenho
const redesenhar = () => window.dispatchEvent(new HashChangeEvent('hashchange'));

function blocoCronometro(id) {
  const c = C.estado();
  let corpo;
  if (!c) {
    corpo = [h('p', null, 'Ligue o cronômetro ao começar. Ao encerrar, o tempo vai para o registro abaixo.'),
      h('button', { class: 'botao botao-forte', onclick: () => { C.iniciar(id); redesenhar(); } }, 'Começar a estudar')];
  } else if (c.assunto !== id) {
    corpo = [aviso(`O cronômetro está ligado em ${c.assunto}. Encerre por lá antes de começar outro assunto.`, 'atencao'),
      h('a', { class: 'botao', href: '#/a/' + c.assunto }, `Ir para ${c.assunto}`)];
  } else {
    corpo = [
      h('p', { class: 'relogio', 'data-relogio': '' }, C.relogio(c.ms)),
      h('p', { class: 'relogio-estado' }, c.rodando ? 'Contando' : 'Pausado'),
      h('div', { class: 'botoes' },
        c.rodando
          ? h('button', { class: 'botao', onclick: () => { C.pausar(); redesenhar(); } }, 'Pausar')
          : h('button', { class: 'botao', onclick: () => { C.continuar(); redesenhar(); } }, 'Continuar'),
        h('button', { class: 'botao botao-forte', onclick: () => {
          const r = C.encerrar();
          history.replaceState(null, '', `#/a/${id}?min=${r.minutos}`);
          recado = { texto: `Cronômetro encerrado: ${fmtMin(r.minutos)}. Confira o tipo e clique em Salvar.`, tipo: 'info' };
          redesenhar();
        } }, 'Encerrar e registrar'),
        h('button', { class: 'botao botao-leve', onclick: () => { if (confirm('Descartar o tempo do cronômetro sem registrar?')) { C.descartar(); redesenhar(); } } }, 'Descartar')),
    ];
  }
  return bloco({
    titulo: 'Estudar agora',
    legenda: 'O cronômetro continua contando se você recarregar a página ou trocar de aba.',
    fonte: 'cronômetro deste aparelho',
  }, corpo);
}

function blocoRegistro(id, x, q) {
  const tipoPadrao = !x.teoria ? 'teoria' : 'revisao';
  const min = Number(q.min) > 0 ? Math.min(600, Number(q.min)) : '';
  const form = h('form', { class: 'form', onsubmit: async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const minutos = Math.round(Number(fd.get('minutos')));
    if (!(minutos >= 1 && minutos <= 600)) { recado = { texto: 'Informe os minutos (de 1 a 600).', tipo: 'erro' }; redesenhar(); return; }
    const data = String(fd.get('data'));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || data > D.hoje()) { recado = { texto: 'Informe uma data válida, até hoje.', tipo: 'erro' }; redesenhar(); return; }
    e.target.querySelector('button[type=submit]').disabled = true;
    const p = D.registrar({ assunto: id, data, hora: data === D.hoje() ? D.agoraHora() : '12:00', minutos, tipo: String(fd.get('tipo')), obs: String(fd.get('obs') || '').trim().slice(0, 300) });
    history.replaceState(null, '', '#/a/' + id);
    recado = { texto: `Registrado: ${fmtMin(minutos)} de ${ROT_TIPO[fd.get('tipo')]}. Enviando ao GitHub…`, tipo: 'info' };
    redesenhar();
    const r = await p;
    recado = r.ok
      ? { texto: `Registrado e salvo no GitHub: ${fmtMin(minutos)} de ${ROT_TIPO[fd.get('tipo')]}.`, tipo: 'ok' }
      : { texto: 'Registrado neste aparelho, mas ainda não foi para o GitHub. Ele vai sozinho quando a conexão voltar.', tipo: 'atencao' };
    redesenhar();
  } },
  h('div', { class: 'form-linha' },
    h('label', null, 'Data', h('input', { type: 'date', name: 'data', value: D.hoje(), max: D.hoje(), required: true })),
    h('label', null, 'Minutos líquidos', h('input', { type: 'number', name: 'minutos', min: 1, max: 600, step: 1, value: min, required: true, inputmode: 'numeric' }))),
  h('fieldset', null, h('legend', null, 'Tipo de estudo'),
    TIPOS.map(t => h('label', { class: 'radio' },
      h('input', { type: 'radio', name: 'tipo', value: t.v, checked: t.v === tipoPadrao }),
      h('span', null, h('strong', null, t.rot), ' — ', t.dica)))),
  h('label', null, 'Observação (opcional)', h('input', { type: 'text', name: 'obs', maxlength: 300, placeholder: 'ex.: art. 1º a 30, falta ver licenças' })),
  h('button', { type: 'submit', class: 'botao botao-forte' }, 'Salvar'));

  return bloco({
    titulo: 'Registrar estudo',
    legenda: 'Minutos líquidos: só o tempo estudando, sem pausas. Também serve para lançar estudo feito longe do site.',
    fonte: `grava em dados/estudo-${D.hoje().slice(0, 7)}.json no repositório privado`,
  }, form);
}

function blocoSituacao(x) {
  const hj = D.hoje();
  return bloco({
    titulo: 'Situação do assunto',
    legenda: 'A revisão vence 1 dia depois da teoria, 7 dias depois da 1ª revisão e 30 dias depois das seguintes.',
    fonte: 'seus registros de estudo deste assunto',
  }, h('dl', { class: 'dl' },
    h('dt', null, 'Situação'), h('dd', null, bolha(x.etapa, { vencida: x.vencida }), ' ', x.status),
    h('dt', null, 'Tempo total'), h('dd', null, x.min ? fmtMin(x.min) : 'nada ainda'),
    h('dt', null, 'Teoria em'), h('dd', null, fmtData(x.teoria)),
    h('dt', null, 'Revisões feitas'), h('dd', null, x.revisoes.length ? x.revisoes.map(fmtDM).join(', ') : 'nenhuma'),
    h('dt', null, 'Próxima revisão'), h('dd', null,
      x.proxima ? h('span', { class: x.vencida ? 'tag tag-atencao' : 'tag' }, x.proxima < hj ? `atrasada desde ${fmtData(x.proxima)}` : x.proxima === hj ? 'hoje' : fmtData(x.proxima)) : 'depois da primeira teoria')));
}

function blocoHistorico(x) {
  const lista = [...x.sessoes].reverse();
  return bloco({
    titulo: 'Histórico',
    legenda: 'Do mais recente ao mais antigo. Apagar remove o registro do GitHub também.',
    fonte: 'seus registros de estudo deste assunto',
  }, lista.length
    ? h('ul', { class: 'historico' }, lista.map(s => h('li', null,
      h('span', null, h('strong', null, fmtData(s.data)), ` · ${fmtMin(s.minutos)} · ${ROT_TIPO[s.tipo] || s.tipo}`, s.obs && h('span', { class: 'rot-sub' }, s.obs)),
      h('button', { class: 'botao botao-leve', onclick: async () => {
        if (!confirm(`Apagar o registro de ${fmtData(s.data)} (${fmtMin(s.minutos)})?`)) return;
        const p = D.apagar(s); recado = { texto: 'Registro apagado. Enviando ao GitHub…', tipo: 'info' }; redesenhar();
        const r = await p;
        recado = r.ok ? { texto: 'Registro apagado do GitHub.', tipo: 'ok' } : { texto: 'Apagado neste aparelho; o GitHub recebe quando a conexão voltar.', tipo: 'atencao' };
        redesenhar();
      } }, 'Apagar'))))
    : h('p', { class: 'vazio' }, 'Nenhum registro ainda.'));
}

function blocoBanco(id) {
  const alvo = h('div', null, h('p', { class: 'vazio' }, 'Carregando as questões…'));
  D.bancoDe(id).then(qs => {
    alvo.replaceChildren();
    if (!qs.length) { alvo.append(h('p', { class: 'vazio' }, 'Ainda não há questões deste assunto. O agente gerador cria em lotes.')); return; }
    const familias = new Set(qs.map(q => q.familia)).size;
    const porDif = [1, 2, 3].map(d => qs.filter(q => q.dificuldade === d).length);
    const fontes = new Map();
    for (const q of qs) for (const f of q.fontes || []) {
      const chave = f.url || f.descricao;
      if (!fontes.has(chave)) fontes.set(chave, f);
    }
    alvo.append(
      h('p', { class: 'banco-num' }, h('strong', null, `${qs.length} questões`), ` em ${familias} ${familias === 1 ? 'família' : 'famílias'} de variantes · fácil ${porDif[0]}, média ${porDif[1]}, difícil ${porDif[2]}`),
      h('p', null, 'Treino e prova sem consulta entram na fase 2 do site.'),
      h('h3', null, 'Fontes oficiais usadas nas questões (bom para estudar)'),
      h('ul', { class: 'fontes' }, [...fontes.values()].slice(0, 12).map(f => h('li', null,
        /^https?:\/\//.test(f.url || '') ? h('a', { href: f.url, target: '_blank', rel: 'noopener noreferrer' }, f.descricao || f.url) : (f.descricao || '')))));
  }).catch(e => { alvo.replaceChildren(h('p', { class: 'aviso aviso-erro' }, 'Não consegui ler as questões: ' + e.message)); });
  return bloco({
    titulo: 'Questões no banco',
    legenda: 'Cada família cobra o mesmo fato de jeitos diferentes, para você treinar o conteúdo e não decorar a prova.',
    fonte: `questoes/${id}.json no repositório privado (gerado pelo agente gerador-questoes)`,
  }, alvo);
}

export function assunto(id, q) {
  const a = D.assunto(id);
  if (!a) return h('div', { class: 'tela' }, h('h1', null, 'Assunto não encontrado'), h('a', { href: '#/painel' }, 'Voltar ao painel'));
  const m = D.materia(D.materiaDe(id));
  const x = D.situacao().get(id);
  const msg = recado && aviso(recado.texto, recado.tipo);
  recado = null;
  return h('div', { class: 'tela tela-assunto' },
    h('nav', { class: 'trilha', 'aria-label': 'Caminho' }, h('a', { href: '#/m/' + m.codigo }, '← ' + m.nome)),
    h('p', { class: 'olho' }, id),
    h('h1', null, a.assunto),
    msg,
    h('div', { class: 'grade' }, blocoCronometro(id), blocoRegistro(id, x, q), blocoSituacao(x), blocoHistorico(x), blocoBanco(id)));
}
