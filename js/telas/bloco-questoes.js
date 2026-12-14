import { h, bloco, aviso, fmtData, fmtPct } from '../ui.js';
import * as D from '../dados.js';
import * as P from '../prova.js';

const redesenhar = () => window.dispatchEvent(new HashChangeEvent('hashchange'));

function historico(assuntos) {
  const lista = D.est.tentativas
    .filter(t => t.assuntos.some(a => assuntos.includes(a)))
    .sort((a, b) => (b.data + b.hora).localeCompare(a.data + a.hora))
    .slice(0, 6);
  if (!lista.length) return h('p', { class: 'vazio' }, 'Nenhum treino ou prova ainda.');
  return h('ul', { class: 'historico' }, lista.map(t => {
    const itens = t.itens.filter(i => assuntos.includes(i.assunto));
    const ac = itens.filter(i => i.certa).length;
    return h('li', null,
      h('a', { href: '#/resultado/' + t.id },
        h('strong', null, fmtData(t.data)), ` · ${t.modo === 'prova' ? 'Prova' : 'Treino'} · ${ac} de ${itens.length}`),
      h('span', { class: 'tag ' + (itens.length && ac / itens.length >= (D.est.metas.meta_acerto || 0.8) ? '' : 'tag-atencao') }, itens.length ? fmtPct(ac / itens.length) : '—'));
  }));
}

/**
 * Bloco com o banco de questões e os botões de treino e prova.
 * assuntos: IDs; titulo: nome da sessão; voltar: endereço da página atual; fontes: lista as fontes oficiais.
 */
export function blocoQuestoes({ assuntos, titulo, voltar, maxQuestoes = 10, fontes = false }) {
  const alvo = h('div', null, h('p', { class: 'vazio' }, 'Carregando as questões…'));
  const comBanco = assuntos.filter(a => D.est.comBanco.has(a));

  const preencher = banco => {
    alvo.replaceChildren();
    if (!banco.length) { alvo.append(h('p', { class: 'vazio' }, 'Ainda não há questões aqui. O agente gerador cria em lotes.')); return; }
    const fams = P.familias(banco).length;
    const porDif = [1, 2, 3].map(d => banco.filter(q => q.dificuldade === d).length);
    const nProva = Math.min(maxQuestoes, fams);
    const nTreino = Math.min(maxQuestoes, banco.length);
    const ativa = P.sessao();

    const comecar = (modo, n) => async ev => {
      const botao = ev.currentTarget;
      if (modo === 'prova' && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
      botao.disabled = true;
      try {
        await P.iniciar({ modo, titulo, voltar, assuntos: comBanco, n, umaPorFamilia: modo === 'prova' });
        location.hash = '#/sessao';
      } catch (e) {
        alvo.prepend(aviso('Não deu para começar: ' + e.message, 'erro'));
        botao.disabled = false;
      }
    };

    alvo.append(
      h('p', { class: 'banco-num' }, h('strong', null, `${banco.length} questões`),
        ` em ${fams} ${fams === 1 ? 'família' : 'famílias'} de variantes · fácil ${porDif[0]}, média ${porDif[1]}, difícil ${porDif[2]}`),
      ativa
        ? [aviso(`Há ${ativa.modo === 'prova' ? 'uma prova' : 'um treino'} em andamento: ${ativa.titulo}.`, 'atencao'),
          h('div', { class: 'botoes' },
            h('a', { class: 'botao botao-forte', href: '#/sessao' }, 'Continuar'),
            h('button', { class: 'botao botao-leve', onclick: () => { if (confirm('Abandonar sem gravar?')) { P.abandonar(); redesenhar(); } } }, 'Abandonar'))]
        : h('div', { class: 'modos' },
          h('div', { class: 'modo' },
            h('h3', null, 'Treino'),
            h('p', null, `${nTreino} questões. Corrige na hora, com justificativa e o trecho da lei. Pode consultar.`),
            h('button', { class: 'botao', onclick: comecar('treino', nTreino) }, 'Treinar')),
          h('div', { class: 'modo modo-prova' },
            h('h3', null, 'Prova sem consulta'),
            h('p', null, `${nProva} questões, uma por família, em ${nProva * P.MIN_POR_QUESTAO} min. Tela cheia; correção só no fim; saídas da tela ficam registradas.`),
            h('button', { class: 'botao botao-forte', onclick: comecar('prova', nProva) }, 'Fazer a prova'))),
      h('h3', null, 'Últimos treinos e provas'),
      historico(assuntos));

    if (fontes) {
      const m = new Map();
      for (const q of banco) for (const f of q.fontes || []) { const k = f.url || f.descricao; if (k && !m.has(k)) m.set(k, f); }
      alvo.append(h('h3', null, 'Fontes oficiais usadas nas questões (bom para estudar)'),
        h('ul', { class: 'fontes' }, [...m.values()].slice(0, 12).map(f => h('li', null,
          /^https?:\/\//.test(f.url || '') ? h('a', { href: f.url, target: '_blank', rel: 'noopener noreferrer' }, f.descricao || f.url) : (f.descricao || '')))));
    }
  };

  P.bancoDe(comBanco).then(preencher).catch(e => alvo.replaceChildren(aviso('Não consegui ler as questões: ' + e.message, 'erro')));

  return bloco({
    titulo: 'Questões', classe: 'b-largo',
    legenda: 'Cada família cobra o mesmo fato de jeitos diferentes. A prova sorteia uma versão de cada família, evita as que você viu nos últimos 30 dias e embaralha as alternativas. O tempo gasto entra no registro de estudo como "Questões".',
    fonte: `questoes/<assunto>.json no repositório privado (gerado pelo agente gerador-questoes) e dados/tentativas-AAAA-MM.json`,
    recorte: assuntos.length === 1 ? assuntos[0] : `${comBanco.length} de ${assuntos.length} assuntos têm questões`,
  }, alvo);
}
