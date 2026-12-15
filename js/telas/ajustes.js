import { h, bloco, aviso } from '../ui.js';
import * as D from '../dados.js';
import { conf, rede } from '../gh.js';

let recado = null;
const redesenhar = () => window.dispatchEvent(new HashChangeEvent('hashchange'));

export function ajustes() {
  const msg = recado && aviso(recado.texto, recado.tipo);
  recado = null;
  const metas = D.est.metas;
  const n = D.nPendentes();

  const conexao = bloco({
    titulo: 'Conexão com o GitHub',
    legenda: 'A chave fica só neste aparelho. Para usar em outro aparelho, cole a chave lá também.',
    fonte: 'configuração deste navegador',
  }, h('dl', { class: 'dl' },
    h('dt', null, 'Repositório de dados'), h('dd', null, conf.repo),
    h('dt', null, 'Chave'), h('dd', null, conf.token ? '••••' + conf.token.slice(-4) : 'nenhuma')),
  h('button', { class: 'botao', onclick: async () => {
    if (confirm('Apagar a chave e a cópia dos dados deste aparelho? Você vai precisar colar a chave de novo para entrar.')) { await conf.esquecer(); location.hash = '#/'; location.reload(); }
  } }, 'Esquecer a chave neste aparelho'));

  const envio = bloco({
    titulo: 'Envio ao GitHub',
    legenda: 'Sem internet, os registros ficam guardados neste aparelho e vão sozinhos quando a conexão voltar.',
    fonte: 'fila deste aparelho',
  }, h('p', null, n ? `${n} ${n === 1 ? 'registro esperando' : 'registros esperando'} envio.` : 'Tudo enviado.'),
  n > 0 && h('button', { class: 'botao botao-forte', onclick: async () => {
    const r = await D.enviar();
    recado = r.ok ? { texto: 'Tudo enviado ao GitHub.', tipo: 'ok' } : { texto: 'Não deu para enviar: ' + (r.erro && r.erro.message), tipo: 'erro' };
    redesenhar();
  } }, 'Enviar agora'));

  const form = h('form', { class: 'form', onsubmit: async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const horas = Number(fd.get('horas')), acerto = Number(fd.get('acerto'));
    if (!(horas >= 1 && horas <= 80) || !(acerto >= 50 && acerto <= 100)) { recado = { texto: 'Horas de 1 a 80 e acerto de 50% a 100%.', tipo: 'erro' }; redesenhar(); return; }
    try {
      await D.salvarMetas({ ...metas, horas_semana: horas, meta_acerto: acerto / 100 });
      recado = { texto: 'Metas salvas no GitHub.', tipo: 'ok' };
    } catch (err) { recado = { texto: 'Não deu para salvar as metas: ' + err.message, tipo: 'erro' }; }
    redesenhar();
  } },
  h('div', { class: 'form-linha' },
    h('label', null, 'Horas de estudo por semana', h('input', { type: 'number', name: 'horas', min: 1, max: 80, step: 0.5, value: metas.horas_semana, required: true })),
    h('label', null, 'Meta de acerto (%)', h('input', { type: 'number', name: 'acerto', min: 50, max: 100, step: 1, value: Math.round((metas.meta_acerto || 0.8) * 100), required: true }))),
  h('button', { type: 'submit', class: 'botao botao-forte' }, 'Salvar metas'));

  const metasB = bloco({
    titulo: 'Metas',
    legenda: `Prova ALMT 2013: ${metas.questoes_total || 60} questões, ${metas.pontos_total || 80} pontos, ${(metas.minutos_prova || 240) / 60} horas. Corte de 2013 em Cuiabá: ${metas.corte_2013 || 54} pontos. Meta de nota: ${metas.meta_pontos || 60}.`,
    fonte: 'dados/metas.json no repositório privado; corte do resultado final ALMT 2013',
  }, form);

  return h('div', { class: 'tela' }, h('h1', null, 'Ajustes'), msg, h('div', { class: 'grade' }, metasB, envio, blocoOffline(), conexao));
}

const quando = iso => iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : 'ainda não';
const instalado = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const ehIphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent);

function blocoOffline() {
  const copia = h('p', null, 'Conferindo a cópia neste aparelho…');
  const semRede = rede.offline || !navigator.onLine;
  D.estadoCopia().then(c => {
    copia.replaceChildren(
      h('strong', null, `${c.prontos} de ${c.total}`), ' arquivos de questões e figuras neste aparelho',
      c.prontos === c.total ? ': dá para fazer treino, prova e simulado sem internet.' : '. Os que faltam baixam sozinhos com internet.');
  }).catch(() => copia.replaceChildren('Não consegui conferir a cópia neste aparelho.'));

  const instalar = instalado() ? h('p', null, 'O site já está instalado neste aparelho.')
    : window.pedidoInstalar ? h('button', { class: 'botao botao-forte', onclick: async () => {
      const pedido = window.pedidoInstalar; window.pedidoInstalar = null;
      pedido.prompt();
      await pedido.userChoice.catch(() => {});
      redesenhar();
    } }, 'Instalar no aparelho')
      : h('p', null, ehIphone() ? 'Para instalar no iPhone: no Safari, toque em Compartilhar e depois em "Adicionar à Tela de Início".'
        : 'Para instalar: no Chrome, abra o menu ⋮ e toque em "Instalar app" ou "Adicionar à tela inicial".');

  return bloco({
    titulo: 'Estudar sem internet',
    legenda: 'Com o site instalado, ele abre sem internet com a última cópia dos seus dados. O que você registrar fica neste aparelho e vai para o GitHub quando a conexão voltar. Ao esquecer a chave, a cópia é apagada.',
    fonte: 'cópia guardada neste navegador (Cache Storage)',
  }, h('div', { class: 'caderno-acao' }, instalar),
  h('dl', { class: 'dl' },
    h('dt', null, 'Internet'), h('dd', null, semRede ? 'sem conexão agora' : 'conectado'),
    h('dt', null, 'Dados lidos do GitHub'), h('dd', null, quando(D.sincronizadoEm())),
    h('dt', null, 'Banco baixado'), h('dd', null, quando(D.baixadoEm()))),
  copia,
  !semRede && h('button', { class: 'botao', onclick: async ev => {
    const b = ev.currentTarget; b.disabled = true; b.textContent = 'Baixando…';
    const r = await D.baixarTudo().catch(e => ({ erro: e }));
    recado = r.erro ? { texto: 'Parte não baixou: ' + r.erro.message, tipo: 'erro' }
      : { texto: r.baixados ? `${r.baixados} arquivos atualizados neste aparelho.` : 'A cópia já estava em dia.', tipo: 'ok' };
    redesenhar();
  } }, 'Atualizar a cópia agora'));
}
