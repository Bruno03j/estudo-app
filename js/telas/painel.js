import { h, bloco, aviso, bolha, fmtH, fmtDM, fmtData, fmtNum, fmtPct } from '../ui.js';
import * as D from '../dados.js';

const FONTE_ESTUDO = 'seus registros de estudo (dados/estudo-AAAA-MM.json, no repositório privado)';

function kpi(valor, rotulo, detalhe, estado) {
  return h('div', { class: 'kpi' + (estado ? ' kpi-' + estado : '') },
    h('span', { class: 'kpi-valor' }, valor),
    h('span', { class: 'kpi-rotulo' }, rotulo),
    detalhe && h('span', { class: 'kpi-detalhe' }, detalhe));
}

function barra({ rotulo, sub, min, meta }, escala) {
  const ok = meta != null && min >= meta;
  return h('div', { class: 'barra-linha' },
    h('span', { class: 'barra-rot' }, h('strong', null, rotulo), sub && h('span', { class: 'rot-sub' }, sub)),
    h('div', { class: 'barra-trilho' },
      h('div', { class: 'barra-valor' + (ok ? ' ok' : ''), css: { width: (100 * min / escala).toFixed(1) + '%' } }),
      meta != null && h('div', { class: 'barra-meta', css: { left: (100 * meta / escala).toFixed(1) + '%' } })),
    h('span', { class: 'barra-num' }, meta != null ? `${fmtH(min)} de ${fmtH(meta)}` : fmtH(min)));
}

export function painel(q) {
  const hj = D.hoje();
  const semanaAtual = D.inicioSemana(hj);
  const semana = /^\d{4}-\d{2}-\d{2}$/.test(q.semana || '') ? D.inicioSemana(q.semana) : semanaAtual;
  const fim = D.addDias(semana, 6);
  const mat = D.materia(q.materia);
  const cod = mat ? mat.codigo : '';
  const sit = D.situacao();
  const assuntos = D.est.edital.filter(a => !cod || D.materiaDe(a.id) === cod);
  const metaMin = 60 * (mat ? mat.horas_semana : D.est.metas.horas_semana);
  const recorte = `semana de ${fmtData(semana)} a ${fmtData(fim)}, ${mat ? mat.nome : 'todas as matérias'}`;
  const noPeriodo = s => s.data >= semana && s.data <= fim && (!cod || D.materiaDe(s.assunto) === cod);

  // ---- filtros ----
  const ir = (s, c, extra = {}) => {
    const p = { semana: s, ...(c ? { materia: c } : {}), ...(q.mapa ? { mapa: q.mapa } : {}), ...extra };
    for (const k of Object.keys(p)) if (!p[k]) delete p[k];
    location.hash = '#/painel?' + new URLSearchParams(p);
  };
  const semanas = Array.from({ length: 12 }, (_, i) => D.addDias(semanaAtual, -7 * i));
  const filtros = h('section', { class: 'filtros', 'aria-label': 'Filtros do painel' },
    h('label', null, 'Semana (domingo a sábado)',
      h('select', { onchange: e => ir(e.target.value, cod) },
        semanas.map(s => h('option', { value: s, selected: s === semana }, `${fmtDM(s)} a ${fmtDM(D.addDias(s, 6))}`)))),
    h('label', null, 'Matéria',
      h('select', { onchange: e => ir(semana, e.target.value) },
        h('option', { value: '' }, 'Todas'),
        D.est.materias.map(m => h('option', { value: m.codigo, selected: m.codigo === cod }, m.nome)))),
    h('p', { class: 'filtros-nota' }, 'Os filtros valem para todos os blocos.'));

  // ---- números da semana ----
  const minSem = D.minutos(semana, fim, cod);
  const vistos = assuntos.filter(a => sit.get(a.id).teoria).length;
  const vencidas = assuntos.filter(a => sit.get(a.id).vencida);
  const dias = new Set(D.est.sessoes.filter(noPeriodo).map(s => s.data)).size;
  const numeros = bloco({
    titulo: 'A semana em números', classe: 'b-largo',
    legenda: 'Verde: meta batida. Laranja: abaixo da meta. Revisões contam a situação de hoje, não da semana escolhida.',
    fonte: FONTE_ESTUDO + ' e metas (dados/metas.json)', recorte,
  }, h('div', { class: 'kpis' },
    kpi(fmtH(minSem), 'estudadas na semana', `meta: ${fmtH(metaMin)}`, minSem >= metaMin ? 'ok' : 'atencao'),
    kpi(`${vistos} de ${assuntos.length}`, 'assuntos com teoria vista', mat ? mat.nome : 'edital inteiro'),
    kpi(String(vencidas.length), 'revisões para hoje ou atrasadas', vencidas.length ? 'veja a lista abaixo' : 'nada pendente', vencidas.length ? 'atencao' : 'ok'),
    kpi(`${dias} de 7`, 'dias com estudo na semana', null)));

  // ---- desempenho nas provas ----
  const meta = D.est.metas.meta_acerto || 0.8;
  const iniJanela = D.addDias(fim, -(D.JANELA_ACERTO - 1));
  const daMateria = i => !cod || D.materiaDe(i.assunto) === cod;
  const itensJanela = D.respostasProva(iniJanela, fim).filter(daMateria);
  const geral = D.resumo(itensJanela);
  const nota = D.notaEstimada(fim);
  const semanaN = D.respostasProva(semana, fim).filter(daMateria).length;
  const recorteJanela = `${D.JANELA_ACERTO} dias até ${fmtData(fim)}, ${mat ? mat.nome : 'todas as matérias'}`;
  const metaPts = D.est.metas.meta_pontos || 60, corte = D.est.metas.corte_2013 || 54;
  let kNota;
  if (mat) {
    const r = nota.porMateria[cod];
    kNota = r.n >= D.MIN_QUESTOES
      ? kpi(`${fmtNum(Math.round(r.pct * mat.pontos * 10) / 10)} de ${fmtNum(mat.pontos)}`, 'pontos estimados na matéria', `${fmtPct(r.pct)} de acerto × ${fmtNum(mat.pontos)} pontos`, r.pct >= meta ? 'ok' : 'atencao')
      : kpi('—', 'pontos estimados na matéria', `faltam provas: mínimo de ${D.MIN_QUESTOES} questões`);
  } else {
    kNota = nota.projecao != null
      ? kpi(`${Math.round(nota.projecao)} de ${nota.total}`, 'nota estimada na prova', `corte 2013: ${corte} · meta: ${metaPts} · base: ${fmtNum(Math.round(nota.cobertos))} de ${nota.total} pontos testados`, nota.projecao >= metaPts ? 'ok' : 'atencao')
      : kpi('—', 'nota estimada na prova', `faça provas: mínimo de ${D.MIN_QUESTOES} questões por matéria`);
  }
  const desempenho = bloco({
    titulo: 'Desempenho nas provas', classe: 'b-largo',
    legenda: `Só contam provas sem consulta (treino não entra). Nota estimada: acerto de cada matéria × pontos dela; matérias com menos de ${D.MIN_QUESTOES} questões ficam de fora, e a média das testadas é levada para os ${nota.total} pontos. Verde: na meta. Laranja: abaixo.`,
    fonte: 'suas provas (dados/tentativas-AAAA-MM.json), pesos por matéria (materias.json) e metas (dados/metas.json)',
    recorte: recorteJanela,
  }, h('div', { class: 'kpis' },
    kNota,
    kpi(geral.n ? fmtPct(geral.pct) : '—', 'de acerto nas provas', geral.n ? `${geral.certas} de ${geral.n} questões · meta ${fmtPct(meta)}` : 'nenhuma prova no período', geral.n ? (geral.pct >= meta ? 'ok' : 'atencao') : null),
    kpi(String(semanaN), 'questões de prova na semana', `semana de ${fmtDM(semana)} a ${fmtDM(fim)}`),
    kpi(geral.n ? `${fmtNum(Math.round(geral.seg / 6) / 10)} min` : '—', 'por questão, em média', `ritmo da prova real: ${4} min`, geral.n ? (geral.seg <= 240 ? 'ok' : 'atencao') : null),
    (() => {
      const sim = D.est.tentativas.filter(t => t.modo === 'simulado' && t.data <= fim && t.pontos_max).sort((a, b) => (b.data + b.hora).localeCompare(a.data + a.hora))[0];
      if (!sim) return kpi('—', 'último simulado', 'nenhum ainda: veja a aba Simulado');
      const n = sim.pontos / sim.pontos_max * nota.total;
      return kpi(`${fmtNum(Math.round(n * 10) / 10)} de ${nota.total}`, 'último simulado', `${fmtData(sim.data)} · ${sim.titulo}`, n >= metaPts ? 'ok' : 'atencao');
    })()));

  // acerto por matéria (ou por assunto)
  const linhasAc = mat
    ? assuntos.map(a => ({ rotulo: a.id, sub: a.assunto, r: D.resumo(itensJanela.filter(i => i.assunto === a.id)) }))
    : D.est.materias.map(m => ({ rotulo: m.curto, r: D.resumo(itensJanela.filter(i => D.materiaDe(i.assunto) === m.codigo)) }));
  const acerto = bloco({
    titulo: mat ? `Acerto por assunto — ${mat.nome}` : 'Acerto por matéria',
    legenda: `Barra: % de acerto. Traço vertical: meta de ${fmtPct(meta)}. Verde: na meta. Laranja: até 20 pontos abaixo. Vermelho: mais de 20 abaixo. Sem barra: nenhuma prova no período. A cor só aparece com ${D.MIN_QUESTOES} questões ou mais.`,
    fonte: 'suas provas (dados/tentativas-AAAA-MM.json)', recorte: recorteJanela,
  }, h('div', { class: 'barras' }, linhasAc.map(({ rotulo, sub, r }) => {
    const fx = D.faixa(r.pct, r.n);
    return h('div', { class: 'barra-linha' },
      h('span', { class: 'barra-rot' }, h('strong', null, rotulo), sub && h('span', { class: 'rot-sub' }, sub)),
      h('div', { class: 'barra-trilho' },
        r.n > 0 && h('div', { class: 'barra-valor ac-' + fx, css: { width: (100 * r.pct).toFixed(1) + '%' } }),
        h('div', { class: 'barra-meta', css: { left: (100 * meta).toFixed(1) + '%' } })),
      h('span', { class: 'barra-num' }, r.n ? `${fmtPct(r.pct)} (${r.n} q.)` : 'sem prova'));
  })));

  // ritmo: tempo médio por questão
  const linhasRitmo = mat
    ? assuntos.map(a => ({ rotulo: a.id, sub: a.assunto, r: D.resumo(itensJanela.filter(i => i.assunto === a.id)) }))
    : D.est.materias.map(m => ({ rotulo: m.curto, r: D.resumo(itensJanela.filter(i => D.materiaDe(i.assunto) === m.codigo)) }));
  const LIM = 240;
  const escRitmo = Math.max(LIM * 1.5, ...linhasRitmo.map(l => l.r.seg || 0)) * 1.04;
  const ritmo = bloco({
    titulo: mat ? `Tempo por questão — ${mat.nome}` : 'Tempo por questão',
    legenda: 'Barra: tempo médio por questão nas provas. Traço vertical: 4 min, o ritmo da prova real (60 questões em 4 horas). Verde: dentro do ritmo. Laranja: mais lento.',
    fonte: 'suas provas (dados/tentativas-AAAA-MM.json)', recorte: recorteJanela,
  }, h('div', { class: 'barras' }, linhasRitmo.map(({ rotulo, sub, r }) => h('div', { class: 'barra-linha' },
    h('span', { class: 'barra-rot' }, h('strong', null, rotulo), sub && h('span', { class: 'rot-sub' }, sub)),
    h('div', { class: 'barra-trilho' },
      r.n > 0 && h('div', { class: 'barra-valor ' + (r.seg <= LIM ? 'ac-ok' : 'ac-medio'), css: { width: (100 * r.seg / escRitmo).toFixed(1) + '%' } }),
      h('div', { class: 'barra-meta', css: { left: (100 * LIM / escRitmo).toFixed(1) + '%' } })),
    h('span', { class: 'barra-num' }, r.n ? `${fmtNum(Math.round(r.seg / 6) / 10)} min (${r.n} q.)` : 'sem prova')))));

  // acerto semana a semana (um quadrinho por matéria)
  const ws8 = Array.from({ length: 8 }, (_, i) => D.addDias(semana, -7 * (7 - i)));
  const itens8 = D.respostasProva(ws8[0], fim);
  const mini = m => {
    const vals = ws8.map(w => D.resumo(itens8.filter(i => D.materiaDe(i.assunto) === m.codigo && i.data >= w && i.data <= D.addDias(w, 6))));
    const ult = [...vals].reverse().find(v => v.n);
    return h('div', { class: 'mini' },
      h('p', { class: 'mini-tit' }, h('strong', null, m.curto), h('span', { class: 'mini-ult' }, ult ? fmtPct(ult.pct) : '—')),
      h('div', { class: 'mini-area', role: 'img', 'aria-label': `${m.nome}: ` + ws8.map((w, i) => `semana de ${fmtDM(w)} ${vals[i].n ? fmtPct(vals[i].pct) + ' em ' + vals[i].n + ' questões' : 'sem prova'}`).join('; ') },
        vals.map((v, i) => h('div', { class: 'mini-col' + (ws8[i] === semana ? ' atual' : ''), title: `${fmtDM(ws8[i])}: ${v.n ? fmtPct(v.pct) + ' (' + v.n + ' q.)' : 'sem prova'}` },
          v.n ? h('div', { class: 'mini-barra ac-' + (v.pct >= meta ? 'ok' : v.pct >= meta - 0.2 ? 'medio' : 'baixo'), css: { height: Math.max(4, 100 * v.pct).toFixed(0) + '%' } }) : h('div', { class: 'mini-vazio' }))),
        h('div', { class: 'mini-meta', css: { bottom: (100 * meta).toFixed(0) + '%' } })));
  };
  const semanas8 = bloco({
    titulo: 'Acerto semana a semana', classe: mat ? '' : 'b-largo',
    legenda: `Cada coluna é uma semana (domingo a sábado), da mais antiga à escolhida no filtro, que fica com contorno. Altura: % de acerto. Linha tracejada: meta de ${fmtPct(meta)}. Número ao lado do nome: última semana com prova. Traço baixo: semana sem prova.`,
    fonte: 'suas provas (dados/tentativas-AAAA-MM.json)',
    recorte: `8 semanas de ${fmtDM(ws8[0])} a ${fmtDM(fim)}, ${mat ? mat.nome : 'todas as matérias'}`,
  }, h('div', { class: mat ? 'minis um' : 'minis' }, (mat ? [mat] : D.est.materias).map(mini)));

  // ---- horas por matéria (ou por assunto, com matéria filtrada) ----
  const minAssunto = id => D.est.sessoes.filter(s => noPeriodo(s) && s.assunto === id).reduce((t, s) => t + s.minutos, 0);
  const linhas = mat
    ? assuntos.map(a => ({ rotulo: a.id, sub: a.assunto, min: minAssunto(a.id), meta: null }))
    : D.est.materias.map(m => ({ rotulo: m.curto, min: D.minutos(semana, fim, m.codigo), meta: 60 * m.horas_semana }));
  const escala = 1.04 * Math.max(60, ...linhas.map(l => Math.max(l.min, l.meta || 0)));
  const horas = bloco({
    titulo: mat ? `Horas por assunto — ${mat.nome}` : 'Horas por matéria na semana',
    legenda: mat
      ? 'Barra azul: horas estudadas em cada assunto na semana.'
      : 'Barra: horas estudadas. Traço vertical: horas da matéria no ciclo de 22 h. Barra verde: meta da matéria batida.',
    fonte: FONTE_ESTUDO + (mat ? '' : ' e ciclo de estudo (materias.json)'), recorte,
  }, h('div', { class: 'barras' }, linhas.map(l => barra(l, escala))));

  // ---- 8 semanas ----
  const ws = Array.from({ length: 8 }, (_, i) => D.addDias(semana, -7 * (7 - i)));
  const vals = ws.map(s => D.minutos(s, D.addDias(s, 6), cod));
  const topo = Math.max(metaMin, ...vals) * 1.08;
  const alturaRem = v => (10 * v / topo).toFixed(2) + 'rem';
  const evolucao = bloco({
    titulo: 'Horas por semana — últimas 8',
    legenda: `Número em cima: horas na semana. Linha tracejada: meta de ${fmtH(metaMin)}. Coluna verde: meta batida. Coluna com contorno: semana escolhida no filtro.`,
    fonte: FONTE_ESTUDO + ' e metas (dados/metas.json)',
    recorte: `8 semanas até ${fmtData(fim)}, ${mat ? mat.nome : 'todas as matérias'}`,
  }, h('div', { class: 'colunas', role: 'img', 'aria-label': ws.map((s, i) => `semana de ${fmtDM(s)}: ${fmtH(vals[i])}`).join('; ') },
    h('div', { class: 'col-area' },
      ws.map((s, i) => h('div', { class: 'col' + (s === semana ? ' atual' : '') },
        h('span', { class: 'col-num' }, fmtNum(vals[i] / 60)),
        h('div', { class: 'col-barra' + (vals[i] >= metaMin && vals[i] > 0 ? ' ok' : ''), css: { height: alturaRem(vals[i]) } }))),
      h('div', { class: 'col-meta', css: { bottom: alturaRem(metaMin) } })),
    h('div', { class: 'col-rotulos' }, ws.map(s => h('span', null, fmtDM(s))))));

  // ---- mapa do edital ----
  const mats = mat ? [mat] : D.est.materias;
  const porAcerto = q.mapa === 'acerto';
  const ROT_FAIXA = { sem: `Sem prova (menos de ${D.MIN_QUESTOES} questões)`, baixo: `Abaixo de ${fmtPct(meta - 0.2)}`, medio: `${fmtPct(meta - 0.2)} a ${fmtPct(meta - 0.01)}`, ok: `${fmtPct(meta)} ou mais` };
  const mapa = bloco({
    titulo: 'Mapa do edital', classe: 'b-largo',
    legenda: porAcerto
      ? h('span', { class: 'legenda-bolhas' }, ['sem', 'baixo', 'medio', 'ok'].map(f => h('span', null, h('span', { class: 'bolha ac-' + f, 'aria-hidden': 'true' }), ' ', ROT_FAIXA[f])))
      : h('span', { class: 'legenda-bolhas' },
        [0, 1, 2, 3].map(e => h('span', null, bolha(e), ' ', D.ETAPAS[e])),
        h('span', null, bolha(1, { vencida: true }), ' Revisão para hoje ou atrasada')),
    fonte: FONTE_ESTUDO + ' e edital ALMT 2013 (edital.json)',
    recorte: `situação de hoje, ${mat ? mat.nome : 'todas as matérias'}. Clique numa bolinha para abrir o assunto.`,
  }, h('div', { class: 'filtros filtros-bloco' },
    h('label', null, 'Pintar por',
      h('select', { onchange: e => ir(semana, cod, { mapa: e.target.value }) },
        h('option', { value: '' }, 'Estudo (teoria e revisões)'),
        h('option', { value: 'acerto', selected: porAcerto }, `Acerto nas provas (${D.JANELA_ACERTO} dias)`)))),
  h('div', { class: 'mapa' }, mats.map(m => {
    const lista = D.est.edital.filter(a => D.materiaDe(a.id) === m.codigo);
    return h('div', { class: 'mapa-linha' },
      h('a', { class: 'mapa-rot', href: '#/m/' + m.codigo }, m.curto,
        h('span', { class: 'rot-sub' }, `${lista.filter(a => sit.get(a.id).teoria).length}/${lista.length}`)),
      h('div', { class: 'mapa-bolhas' }, lista.map(a => {
        const x = sit.get(a.id);
        const rot = `${a.id}: ${a.assunto} (${x.status}${x.prova.n ? `, ${fmtPct(x.prova.pct)} em ${x.prova.n} questões` : ''})`;
        return porAcerto
          ? h('a', { class: 'bolha ac-' + x.faixa, href: '#/a/' + a.id, 'aria-label': rot, title: rot })
          : bolha(x.etapa, { vencida: x.vencida, rotulo: rot, href: '#/a/' + a.id });
      })));
  })));

  // ---- revisões ----
  const ordem = [...vencidas].sort((a, b) => sit.get(a.id).proxima.localeCompare(sit.get(b.id).proxima));
  const em7 = assuntos.filter(a => { const p = sit.get(a.id).proxima; return p && p > hj && p <= D.addDias(hj, 7); }).length;
  const revisoes = bloco({
    titulo: `Revisões para hoje (${ordem.length})`, classe: 'b-largo',
    legenda: `A revisão vence 1 dia depois da teoria, 7 dias depois da 1ª revisão e 30 dias depois das seguintes. Próximos 7 dias: ${em7} ${em7 === 1 ? 'revisão' : 'revisões'}.`,
    fonte: FONTE_ESTUDO, recorte: `situação de hoje, ${mat ? mat.nome : 'todas as matérias'}`,
  }, ordem.length
    ? h('ul', { class: 'lista-rev' }, ordem.slice(0, q.todas === '1' ? ordem.length : 8).map(a => {
      const p = sit.get(a.id).proxima;
      return h('li', null,
        h('a', { href: '#/a/' + a.id }, h('strong', null, a.id), ' ', a.assunto),
        h('span', { class: p < hj ? 'tag tag-atencao' : 'tag' }, p < hj ? `atrasada desde ${fmtDM(p)}` : 'hoje'));
    }))
    : h('p', { class: 'vazio' }, 'Nenhuma revisão pendente. Elas aparecem aqui depois que você registra um estudo do tipo Teoria.'),
  ordem.length > 8 && h('a', { class: 'botao botao-leve mais', href: '#/painel?' + new URLSearchParams({ semana, ...(cod ? { materia: cod } : {}), ...(q.todas === '1' ? {} : { todas: '1' }) }) },
    q.todas === '1' ? 'Mostrar só as 8 mais atrasadas' : `Ver todas (${ordem.length})`));

  const inicio = !D.est.sessoes.length && aviso('Nenhum estudo registrado ainda. Abra uma matéria, escolha um assunto e clique em "Começar a estudar". O painel se preenche sozinho.');

  return h('div', { class: 'tela tela-painel' },
    h('h1', null, 'Painel'), inicio, filtros,
    h('div', { class: 'grade' }, numeros, desempenho, acerto, ritmo, semanas8, horas, evolucao, mapa, revisoes));
}
