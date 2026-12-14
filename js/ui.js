// Montagem de tela sem innerHTML: todo texto entra como texto, nunca como HTML.

export function h(tag, props, ...filhos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'css') for (const [p, val] of Object.entries(v)) el.style.setProperty(p, val);
    else if (['value', 'checked', 'disabled', 'selected', 'hidden'].includes(k)) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  const add = c => {
    if (c == null || c === false) return;
    if (Array.isArray(c)) c.forEach(add);
    else el.append(c instanceof Node ? c : String(c));
  };
  filhos.forEach(add);
  return el;
}

const dec = (x, casas) => x.toFixed(casas).replace('.', ',');
/** 95 → "1,6 h"; 600 → "10 h". */
export const fmtH = min => { const x = min / 60; return (x >= 10 || x === Math.round(x) ? dec(x, 0) : dec(x, 1)) + ' h'; };
/** 95 → "1 h 35 min". */
export const fmtMin = min => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`);
export const fmtData = s => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : '—');
export const fmtDM = s => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}` : '—');
export const fmtPct = x => Math.round(x * 100) + '%';
export const fmtNum = (x, casas = 1) => (x === Math.round(x) ? String(x) : dec(x, casas));

/** Bloco padrão de painel: título, conteúdo, legenda e fonte. */
export function bloco({ titulo, classe, legenda, fonte, recorte }, ...conteudo) {
  return h('section', { class: 'bloco ' + (classe || '') },
    h('h2', null, titulo),
    conteudo,
    legenda && h('p', { class: 'legenda' }, legenda),
    h('p', { class: 'fonte' },
      h('strong', null, 'Fonte: '), fonte,
      recorte && [h('br'), h('strong', null, 'Recorte: '), recorte]),
  );
}

export function aviso(texto, tipo = 'info') {
  return h('p', { class: 'aviso aviso-' + tipo, role: tipo === 'erro' ? 'alert' : 'status' }, texto);
}

/** Bolinha do cartão-resposta: etapa 0 a 3. */
export function bolha(etapa, { vencida, rotulo, href } = {}) {
  const cls = `bolha e${etapa}` + (vencida ? ' vencida' : '');
  return href
    ? h('a', { class: cls, href, 'aria-label': rotulo, title: rotulo })
    : h('span', { class: cls, 'aria-hidden': 'true' });
}
