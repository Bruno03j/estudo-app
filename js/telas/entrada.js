import { h, aviso } from '../ui.js';
import { conf, testar } from '../gh.js';

/** Tela para colar a chave. `aoEntrar` é chamado quando a chave abre o repositório. */
export function entrada(aoEntrar, erroInicial) {
  const msg = h('div', { 'aria-live': 'polite' }, erroInicial && aviso(erroInicial, 'erro'));
  const form = h('form', { class: 'form', onsubmit: async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const token = String(fd.get('token')).trim();
    const repo = String(fd.get('repo')).trim();
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) { msg.replaceChildren(aviso('Repositório no formato dono/nome, ex.: Bruno03j/estudo-almt.', 'erro')); return; }
    const botao = e.target.querySelector('button');
    botao.disabled = true;
    msg.replaceChildren(aviso('Conferindo a chave no GitHub…'));
    conf.salvar(token, repo);
    try {
      const r = await testar();
      if (!r) throw Object.assign(new Error(), { status: 404 });
      aoEntrar();
    } catch (err) {
      conf.esquecer();
      const t = err.status === 401 ? 'O GitHub recusou a chave: ela está errada ou expirou.'
        : err.status === 404 ? 'Repositório não encontrado, ou a chave não tem acesso a ele.'
          : err.status === 403 ? 'A chave não tem permissão neste repositório.'
            : 'Não consegui falar com o GitHub. Confira a internet e tente de novo.';
      msg.replaceChildren(aviso(t, 'erro'));
      botao.disabled = false;
    }
  } },
  h('label', null, 'Repositório de dados', h('input', { name: 'repo', value: conf.repo, required: true, autocomplete: 'off', spellcheck: 'false' })),
  h('label', null, 'Chave de acesso do GitHub', h('input', { name: 'token', type: 'password', required: true, autocomplete: 'off', placeholder: 'github_pat_…' })),
  h('button', { type: 'submit', class: 'botao botao-forte' }, 'Entrar'));

  return h('div', { class: 'tela tela-entrada' },
    h('h1', null, 'Estudo ALMT'),
    h('p', { class: 'cab-prova' }, 'Técnico Legislativo — Assembleia Legislativa de Mato Grosso'),
    h('section', { class: 'bloco' },
      h('h2', null, 'Entrar'),
      h('p', null, 'O site lê e grava seus dados num repositório privado do GitHub. Cole uma chave que só abre esse repositório.'),
      msg, form,
      h('p', { class: 'fonte' }, h('strong', null, 'Privacidade: '), 'a chave fica só neste navegador. Este site não tem servidor; ele fala direto com o GitHub.')),
    h('section', { class: 'bloco' },
      h('h2', null, 'Como gerar a chave (uma vez por ano)'),
      h('ol', { class: 'passos' },
        h('li', null, 'Abra ', h('a', { href: 'https://github.com/settings/personal-access-tokens/new', target: '_blank', rel: 'noopener noreferrer' }, 'github.com/settings/personal-access-tokens/new'), '.'),
        h('li', null, 'Nome: "estudo-almt". Validade: 1 ano.'),
        h('li', null, 'Em "Repository access", escolha "Only select repositories" e marque só o estudo-almt.'),
        h('li', null, 'Em "Permissions", "Repository permissions", "Contents": "Read and write".'),
        h('li', null, 'Clique em "Generate token", copie e cole aqui.')),
      h('p', { class: 'fonte' }, h('strong', null, 'Se perder o aparelho: '), 'apague a chave na mesma página do GitHub e gere outra.')));
}
