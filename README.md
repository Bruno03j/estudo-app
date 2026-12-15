# estudo-app

Site de estudo para o concurso de Técnico Legislativo da ALMT: uma aba por matéria do edital, cronômetro de estudo, revisão espaçada e painel de evolução.

Este repositório tem **só o programa** (HTML, CSS e JavaScript, sem dependências). Não há questões nem dados de ninguém aqui. Ao abrir, o site pede uma chave do GitHub (*fine-grained token*) que dá acesso a um repositório **privado** de dados. Ele lê e grava lá direto pela API do GitHub, sem servidor no meio.

- A chave fica só no `localStorage` do navegador.
- A política de segurança da página (CSP) só permite falar com `api.github.com`; nenhum script de fora é carregado.
- Todo texto vindo do repositório de dados é exibido como texto, nunca como HTML.
- Funciona sem internet: o service worker (`sw.js`) guarda o programa, e cada arquivo lido do repositório de dados fica numa cópia no navegador (Cache Storage). Com internet, o site pergunta ao GitHub só se o arquivo mudou (ETag). Ao esquecer a chave, a cópia é apagada.
- Instalável no celular e no PC (`manifest.webmanifest`).
