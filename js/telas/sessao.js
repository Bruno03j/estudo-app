import { h, aviso } from '../ui.js';
import * as D from '../dados.js';
import * as P from '../prova.js';
import { relogio } from '../cronometro.js';

const LETRAS = ['A', 'B', 'C', 'D', 'E'];
const redesenhar = () => window.dispatchEvent(new HashChangeEvent('hashchange'));
let confirmando = 0; // hora do 1º clique em Entregar (pede um 2º clique em até 6 s)
let confirmandoSair = 0;

const letraNaTela = (it, orig) => LETRAS[it.ordem.indexOf(orig)];

const fontesDe = s => s.fontes || s.assuntos;
function mapaQuestoes(s) {
  if (!fontesDe(s).every(a => a in D.est.banco || (!a.startsWith('sim:') && !D.est.comBanco.has(a)))) return null;
  return new Map(fontesDe(s).flatMap(a => D.est.banco[a] || []).map(q => [q.id, q]));
}

/** Figuras da questão (PNG no repositório privado), carregadas pela API. */
export function figuras(q) {
  if (!q.imagens || !q.imagens.length) return null;
  return h('div', { class: 'q-figuras' }, q.imagens.map((cam, i) => {
    const img = h('img', { alt: `Figura ${i + 1} da questão`, loading: 'lazy' });
    D.imagem(cam).then(url => { if (url) img.src = url; else img.replaceWith(h('p', { class: 'vazio' }, 'Figura não encontrada: ' + cam)); });
    return img;
  }));
}

export function sairDaTelaCheia() {
  if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
}

function entregarAgora(s, motivo) {
  confirmando = 0;
  const { tentativa, envio } = P.entregar(s, motivo);
  sairDaTelaCheia();
  location.hash = tentativa ? '#/resultado/' + tentativa.id : (s.voltar || '#/painel');
  envio.then(redesenhar);
}

/** Fontes agrupadas por link: o link aparece uma vez, com os trechos citados embaixo. */
export function fontesDa(q) {
  const grupos = new Map();
  for (const f of q.fontes || []) {
    const k = /^https?:\/\//.test(f.url || '') ? f.url : '';
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(f);
  }
  const limpa = t => (t || '').replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim();
  return h('div', { class: 'q-fontes' },
    h('h3', null, 'Onde está escrito'),
    [...grupos.entries()].map(([url, fs]) => h('div', { class: 'q-fonte' },
      url ? h('p', null, h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, 'Abrir a fonte oficial'), h('span', { class: 'rot-sub' }, new URL(url).hostname)) : null,
      fs.map(f => [h('p', { class: 'q-fonte-desc' }, limpa(f.descricao)), f.trecho && h('blockquote', null, f.trecho)]))));
}

/** Alternativas na ordem sorteada. `revelar`: mostra certa/errada e justificativa. */
export function alternativas(q, it, { revelar, aoClicar } = {}) {
  return h('div', { class: 'alternativas', role: 'radiogroup', 'aria-labelledby': 'q-enun' },
    it.ordem.map((orig, i) => {
      const marcada = it.resposta === orig;
      const certa = orig === it.gabarito;
      const cls = 'alt' + (marcada ? ' marcada' : '') + (revelar ? (certa ? ' certa' : marcada ? ' errada' : ' neutra') : '');
      const props = { class: cls, role: 'radio', 'aria-checked': marcada ? 'true' : 'false' };
      if (aoClicar && !revelar) props.onclick = () => aoClicar(orig);
      else props['aria-disabled'] = 'true';
      return h(aoClicar ? 'button' : 'div', props,
        h('span', { class: 'alt-letra' }, LETRAS[i]),
        h('span', { class: 'alt-texto' }, q.alternativas[orig],
          revelar && h('span', { class: 'alt-just' },
            h('strong', null, certa ? (marcada ? 'Sua resposta, certa. ' : 'Resposta certa. ') : marcada ? 'Sua resposta, errada. ' : 'Errada. '),
            (q.justificativa && q.justificativa[orig]) || '')));
    }));
}

function cartao(s) {
  const prova = P.semConsulta(s);
  return h('section', { class: 'bloco cartao', 'aria-label': prova ? 'Cartão-resposta' : 'Andamento do treino' },
    h('h2', null, prova ? 'Cartão-resposta' : 'Andamento'),
    h('ol', { class: 'cartao-linhas' }, s.itens.map((it, i) => {
      const atual = i === s.atual;
      let estado = it.resposta ? `marcada ${letraNaTela(it, it.resposta)}` : 'em branco';
      if (!prova) estado = it.conferida ? (it.resposta === it.gabarito ? 'certa' : 'errada') : 'a responder';
      return h('li', { class: atual ? 'atual' : '' },
        h('button', { class: 'cartao-num', 'aria-current': atual ? 'step' : null, 'aria-label': `Questão ${i + 1}: ${estado}`, onclick: () => { P.irPara(s, i); redesenhar(); } }, String(i + 1)),
        prova
          ? h('span', { class: 'cartao-bolhas', 'aria-hidden': 'true' }, LETRAS.slice(0, it.ordem.length).map(l =>
            h('span', { class: 'cb' + (it.resposta && letraNaTela(it, it.resposta) === l ? ' cheia' : '') }, l)))
          : h('span', { class: 'cartao-estado ' + (it.conferida ? (it.resposta === it.gabarito ? 'ok' : 'erro') : '') }, estado));
    })),
    h('p', { class: 'legenda' }, prova
      ? 'Clique no número para ir à questão. Teclas: A a E marcam, setas trocam de questão.'
      : 'Clique no número para ir à questão. Teclas: A a E marcam, Enter responde e avança.'));
}

function conteudo(s, mapa) {
  const prova = P.semConsulta(s);
  const it = s.itens[s.atual];
  const q = mapa.get(it.q);
  const marcadas = s.itens.filter(i => i.resposta).length;
  const brancas = s.itens.length - marcadas;
  const confirmar = Date.now() - confirmando < 6000;
  const confirmarSair = Date.now() - confirmandoSair < 6000;

  const entregar = prova
    ? h('button', { class: 'botao botao-forte', onclick: () => {
      if (!confirmar) { confirmando = Date.now(); redesenhar(); return; }
      entregarAgora(s, 'manual');
    } }, confirmar ? (brancas ? `Confirmar entrega (${brancas} em branco)` : 'Confirmar entrega') : (s.modo === 'simulado' ? 'Entregar simulado' : 'Entregar prova'))
    : h('button', { class: 'botao', onclick: () => entregarAgora(s, 'manual') }, s.modo === 'revisao' ? 'Encerrar revisão' : 'Encerrar treino');

  const topo = h('div', { class: 'sessao-topo' },
    h('div', null,
      h('p', { class: 'olho' }, prova ? P.nomeModo(s.modo) + ' — sem consulta' : P.nomeModo(s.modo) + ': correção na hora'),
      h('h1', null, s.titulo)),
    h('div', { class: 'sessao-status' },
      h('span', { class: 'relogio-prova', [prova ? 'data-prova-relogio' : 'data-treino-relogio']: '', 'aria-label': prova ? 'Tempo restante' : 'Tempo de treino' },
        prova ? relogio(Math.max(0, P.restanteMs(s))) : relogio(Date.now() - s.inicio)),
      h('span', null, prova ? `${marcadas} de ${s.itens.length} marcadas` : `${s.itens.filter(i => i.conferida).length} de ${s.itens.length} respondidas`),
      prova && h('span', { class: s.saidas ? 'tag tag-atencao' : 'tag' }, `Saídas da tela: ${s.saidas}`),
      entregar));

  let corpo;
  if (!q) {
    corpo = h('section', { class: 'bloco questao' }, aviso('Esta questão saiu do banco depois que a prova começou. Pule para a próxima.', 'atencao'));
  } else {
    const revelar = !prova && it.conferida;
    const acertou = it.resposta === it.gabarito;
    const navProva = [
      h('button', { class: 'botao', disabled: s.atual === 0, onclick: () => { P.irPara(s, s.atual - 1); redesenhar(); } }, '← Anterior'),
      s.atual < s.itens.length - 1
        ? h('button', { class: 'botao botao-forte', onclick: () => { P.irPara(s, s.atual + 1); redesenhar(); } }, 'Próxima →')
        : h('span', { class: 'dica' }, 'Última questão. Confira o cartão-resposta e entregue.')];
    const proxBranco = s.itens.findIndex((x, i) => i > s.atual && !x.conferida);
    const navTreino = !it.conferida
      ? [h('button', { class: 'botao botao-forte', disabled: !it.resposta, onclick: () => { P.conferir(s); redesenhar(); } }, 'Responder')]
      : [proxBranco >= 0
        ? h('button', { class: 'botao botao-forte', onclick: () => { P.irPara(s, proxBranco); redesenhar(); } }, 'Próxima questão →')
        : s.itens.every(x => x.conferida)
          ? h('button', { class: 'botao botao-forte', onclick: () => entregarAgora(s, 'manual') }, 'Ver resultado')
          : h('button', { class: 'botao botao-forte', onclick: () => { P.irPara(s, s.itens.findIndex(x => !x.conferida)); redesenhar(); } }, 'Ir para a que falta')];

    corpo = h('section', { class: 'bloco questao' },
      h('p', { class: 'q-num' }, `Questão ${s.atual + 1} de ${s.itens.length}`, !prova && h('span', { class: 'rot-sub' }, it.assunto),
        s.modo === 'simulado' && h('span', { class: 'rot-sub' }, (D.materia(D.materiaDe(it.assunto)) || {}).nome)),
      q.texto_apoio && h('div', { class: 'q-apoio' }, q.texto_apoio),
      h('p', { class: 'q-enun', id: 'q-enun' }, q.enunciado),
      figuras(q),
      alternativas(q, it, { revelar, aoClicar: orig => { P.marcar(s, orig); redesenhar(); } }),
      revelar && aviso(acertou ? 'Você acertou.' : `Você marcou ${letraNaTela(it, it.resposta)}. A certa é ${letraNaTela(it, it.gabarito)}.`, acertou ? 'ok' : 'erro'),
      revelar && fontesDa(q),
      h('div', { class: 'botoes q-nav' }, prova ? navProva : navTreino));
  }

  const sair = h('p', { class: 'sessao-sair' },
    h('button', { class: 'botao botao-leve', onclick: () => {
      if (Date.now() - confirmandoSair >= 6000) { confirmandoSair = Date.now(); redesenhar(); return; }
      confirmandoSair = 0; P.abandonar(); sairDaTelaCheia(); location.hash = s.voltar || '#/painel';
    } }, confirmarSair ? 'Confirmar: abandonar sem gravar' : 'Abandonar sem gravar'));

  return [topo, prova && s.saidas > 0 && aviso(`Você saiu da tela da prova ${s.saidas} ${s.saidas === 1 ? 'vez' : 'vezes'}. Isso fica registrado no resultado.`, 'atencao'),
    h('div', { class: 'sessao-grade' }, corpo, cartao(s)), sair];
}

export function telaSessao() {
  const s = P.sessao();
  if (!s) {
    return h('div', { class: 'tela' }, h('h1', null, 'Nenhuma prova em andamento'),
      h('p', null, 'Comece um treino ou uma prova pela página de um assunto ou de uma matéria.'),
      h('a', { class: 'botao', href: '#/painel' }, 'Ir para o painel'));
  }
  const tela = h('div', { class: 'tela tela-sessao' });
  const mapa = mapaQuestoes(s);
  if (mapa) tela.append(...conteudo(s, mapa).filter(Boolean));
  else {
    tela.append(aviso('Carregando as questões…'));
    P.bancoDe(fontesDe(s)).then(redesenhar).catch(e => tela.replaceChildren(aviso('Não consegui carregar as questões: ' + e.message, 'erro')));
  }
  return tela;
}

// ---------- teclado, relógio e saídas da tela ----------
document.addEventListener('keydown', e => {
  if (!location.hash.startsWith('#/sessao') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target.closest && e.target.closest('input, select, textarea')) return;
  const s = P.sessao();
  if (!s) return;
  const it = s.itens[s.atual];
  const k = e.key.toUpperCase();
  const idx = LETRAS.indexOf(k) >= 0 ? LETRAS.indexOf(k) : ['1', '2', '3', '4', '5'].indexOf(e.key);
  if (idx >= 0 && idx < it.ordem.length) { P.marcar(s, it.ordem[idx]); }
  else if (e.key === 'ArrowRight') P.irPara(s, s.atual + 1);
  else if (e.key === 'ArrowLeft') P.irPara(s, s.atual - 1);
  else if (e.key === 'Enter' && !P.semConsulta(s) && e.target === document.body) {
    if (!it.conferida) P.conferir(s);
    else { const p = s.itens.findIndex(x => !x.conferida); if (p >= 0) P.irPara(s, p); else return entregarAgora(s, 'manual'); }
  } else return;
  e.preventDefault();
  redesenhar();
});

setInterval(() => {
  const s = P.sessao();
  if (!s) return;
  if (P.semConsulta(s)) {
    const r = P.restanteMs(s);
    document.querySelectorAll('[data-prova-relogio]').forEach(el => { el.textContent = relogio(Math.max(0, r)); el.classList.toggle('pouco-tempo', r < 5 * 60000); });
    if (r <= 0) entregarAgora(s, 'tempo');
  } else {
    document.querySelectorAll('[data-treino-relogio]').forEach(el => { el.textContent = relogio(Date.now() - s.inicio); });
  }
}, 500);

const aoSair = () => P.sair();
const aoVoltar = () => {
  const s = P.sessao();
  if (!s || !s.foraDesde) return;
  P.voltar();
  if (location.hash.startsWith('#/sessao')) redesenhar();
};
document.addEventListener('visibilitychange', () => (document.hidden ? aoSair() : aoVoltar()));
window.addEventListener('blur', aoSair);
window.addEventListener('focus', aoVoltar);
window.addEventListener('pagehide', aoSair);
export const conferirVolta = aoVoltar;
