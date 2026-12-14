// Cronômetro de estudo. O estado fica no localStorage: sobrevive a recarregar a página.
const LS = 'ea.cronometro';

const ler = () => { try { return JSON.parse(localStorage.getItem(LS)); } catch { return null; } };
const gravar = c => (c ? localStorage.setItem(LS, JSON.stringify(c)) : localStorage.removeItem(LS));

/** { assunto, rodando, ms } ou null. */
export function estado() {
  const c = ler();
  if (!c) return null;
  const ms = c.acumulado + (c.inicio ? Date.now() - c.inicio : 0);
  return { assunto: c.assunto, rodando: !!c.inicio, ms };
}

export function iniciar(assunto) { gravar({ assunto, inicio: Date.now(), acumulado: 0 }); }

export function pausar() {
  const c = ler();
  if (c && c.inicio) gravar({ ...c, inicio: null, acumulado: c.acumulado + Date.now() - c.inicio });
}

export function continuar() {
  const c = ler();
  if (c && !c.inicio) gravar({ ...c, inicio: Date.now() });
}

/** Para e devolve { assunto, minutos } (mínimo 1 minuto). */
export function encerrar() {
  const e = estado();
  gravar(null);
  return e ? { assunto: e.assunto, minutos: Math.max(1, Math.round(e.ms / 60000)) } : null;
}

export function descartar() { gravar(null); }

export const relogio = ms => {
  const s = Math.floor(ms / 1000);
  const hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60;
  return (hh ? hh + ':' : '') + String(mm).padStart(2, '0') + ':' + String(ss).padStart(2, '0');
};
