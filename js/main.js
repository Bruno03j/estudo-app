import { h, aviso } from './ui.js';
import { conf } from './gh.js';
import * as D from './dados.js';
import * as C from './cronometro.js';
import { painel } from './telas/painel.js';
import { materia } from './telas/materia.js';
import { assunto } from './telas/assunto.js';
import { ajustes } from './telas/ajustes.js';
import { entrada } from './telas/entrada.js';
import { telaSessao, conferirVolta } from './telas/sessao.js';
import { telaResultado } from './telas/resultado.js';
import { telaSimulado } from './telas/simulado.js';
import { telaRevisao } from './telas/revisao.js';
import * as P from './prova.js';

const raiz = document.getElementById('app');
const nav = document.getElementById('abas');
const barraCron = document.getElementById('barra-cronometro');
const statusEnvio = document.getElementById('status-envio');

function rota() {
  const [caminho, qs] = location.hash.replace(/^#/, '').split('?');
  const partes = caminho.split('/').filter(Boolean);
  return { tela: partes[0] || 'painel', param: partes[1] || '', q: Object.fromEntries(new URLSearchParams(qs || '')) };
}

let _pend = null;
const pendRevisao = () => _pend;
function contarRevisao() {
  const sit = D.situacao();
  _pend = D.caderno().filter(x => x.vencida).length + [...sit.values()].filter(x => x.vencida).length;
}

function desenharAbas(r) {
  contarRevisao();
  const atual = r.tela === 'm' ? r.param : r.tela === 'a' ? D.materiaDe(r.param) : r.tela;
  const aba = (href, chave, texto) => h('a', { href, class: 'aba', 'aria-current': chave === atual ? 'page' : null }, texto);
  nav.replaceChildren(
    aba('#/painel', 'painel', 'Painel'),
    ...D.est.materias.map(m => aba('#/m/' + m.codigo, m.codigo, m.curto)),
    aba('#/simulado', 'simulado', 'Simulado'),
    aba('#/revisao', 'revisao', ['Revisão', pendRevisao() ? h('span', { class: 'aba-num', 'aria-label': `${pendRevisao()} para hoje` }, String(pendRevisao())) : null]),
    aba('#/ajustes', 'ajustes', 'Ajustes'));
  const ativa = nav.querySelector('[aria-current]');
  if (ativa) ativa.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function desenharCronometro() {
  const c = C.estado();
  if (!c) { barraCron.hidden = true; return; }
  barraCron.hidden = false;
  barraCron.replaceChildren(
    h('span', null, c.rodando ? 'Estudando ' : 'Pausado em ', h('strong', null, c.assunto)),
    h('span', { class: 'relogio-mini', 'data-relogio': '' }, C.relogio(c.ms)),
    h('a', { href: '#/a/' + c.assunto }, 'Abrir'));
}

function desenharEnvio(r = {}) {
  const n = D.nPendentes();
  statusEnvio.className = 'status-envio' + (r.enviando ? '' : n ? ' pendente' : ' ok');
  statusEnvio.textContent = r.enviando ? 'Enviando…' : n ? `${n} a enviar` : 'Salvo no GitHub';
  statusEnvio.title = n ? 'Registros guardados neste aparelho, esperando envio. Veja em Ajustes.' : 'Tudo salvo no repositório privado.';
}

function desenhar() {
  if (!D.est.carregado) return;
  let r = rota();
  const s = P.sessao();
  const emProva = P.semConsulta(s);
  if (emProva && r.tela !== 'sessao') { history.replaceState(null, '', '#/sessao'); r = rota(); }
  document.body.classList.toggle('em-prova', emProva);
  const foco = document.activeElement && document.activeElement.id;
  const cursor = foco && document.activeElement.selectionStart;
  desenharAbas(r);
  desenharCronometro();
  desenharEnvio();
  let tela;
  if (r.tela === 'm') tela = materia(r.param, r.q);
  else if (r.tela === 'a') tela = assunto(r.param, r.q);
  else if (r.tela === 'ajustes') tela = ajustes();
  else if (r.tela === 'sessao') tela = telaSessao();
  else if (r.tela === 'resultado') tela = telaResultado(r.param);
  else if (r.tela === 'simulado') tela = telaSimulado();
  else if (r.tela === 'revisao') tela = telaRevisao(r.q);
  else tela = painel(r.q);
  raiz.replaceChildren(tela);
  const titulo = tela.querySelector('h1');
  document.title = (titulo ? titulo.textContent + ' · ' : '') + 'Estudo ALMT';
  if (foco) {
    const el = document.getElementById(foco);
    if (el) { el.focus(); if (cursor != null && el.setSelectionRange) el.setSelectionRange(cursor, cursor); }
  }
}

let ultimaRota = '';
window.addEventListener('hashchange', () => {
  const r = location.hash.split('?')[0];
  if (r !== ultimaRota) { ultimaRota = r; window.scrollTo(0, 0); }
  desenhar();
});

// Relógios: só troca o texto a cada segundo, sem redesenhar a tela.
setInterval(() => {
  const c = C.estado();
  if (c) document.querySelectorAll('[data-relogio]').forEach(el => { el.textContent = C.relogio(c.ms); });
}, 1000);

D.aoMudarEnvio(desenharEnvio);
window.addEventListener('online', () => D.enviar());

async function iniciar(erro) {
  if (!conf.token) {
    document.body.classList.add('sem-chave');
    raiz.replaceChildren(entrada(() => iniciar(), erro));
    return;
  }
  document.body.classList.remove('sem-chave');
  raiz.replaceChildren(h('div', { class: 'tela' }, aviso('Carregando seus dados do GitHub…')));
  try {
    await D.carregar();
  } catch (e) {
    if (e.status === 401) { conf.esquecer(); return iniciar('O GitHub recusou a chave salva (expirou ou foi apagada). Cole uma nova.'); }
    raiz.replaceChildren(h('div', { class: 'tela' },
      aviso('Não consegui carregar os dados: ' + e.message, 'erro'),
      h('button', { class: 'botao', onclick: () => iniciar() }, 'Tentar de novo')));
    return;
  }
  if (document.hasFocus()) conferirVolta();
  ultimaRota = location.hash.split('?')[0];
  desenhar();
  if (D.nPendentes()) D.enviar();
}

iniciar();
