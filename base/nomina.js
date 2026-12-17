/* Nómina que ve el estudiante: la del periodo activo (compartida entre juegos) y el
   curso habilitado de ESTE juego. Si el servidor no responde, la última copia guardada
   en este navegador. No hay listas incluidas en el código: sin nómina, no hay lista. */
import { LS } from './config.js';
import * as Store from './store.js';

const CACHE = LS + 'nomina', CACHE_CURSO = LS + 'curso';
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('tiempo de espera agotado')), ms))]);
const ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} } };

export function rosterFromPeriod(p) {
  const out = {};
  p.courses.slice().sort((a, b) => a.course.localeCompare(b.course)).forEach(c => { if ((c.students || []).length) out[c.course] = c.students.slice(); });
  return out;
}

/* → { roster: { '2BGU': ['APELLIDOS, NOMBRES', …] }, period, periodKey, source, activeCourse } */
export async function loadNomina() {
  const info = { roster: {}, period: '', periodKey: '', source: 'ninguna', activeCourse: null };
  const courseP = withTimeout(Store.getActiveCourse(), 7000)
    .then(c => { info.activeCourse = c; ls.set(CACHE_CURSO, c); })
    .catch(() => { info.activeCourse = ls.get(CACHE_CURSO); });
  try {
    const key = await withTimeout(Store.getActivePeriod(), 7000);
    const p = key ? await withTimeout(Store.getPeriod(key), 7000) : null;
    if (p && p.courses.length) {
      Object.assign(info, { roster: rosterFromPeriod(p), period: p.label, periodKey: p.key, source: 'servidor' });
      ls.set(CACHE, JSON.stringify({ label: p.label, key: p.key, roster: info.roster }));
    } else ls.set(CACHE, null);
  } catch (e) {
    console.warn('[nómina]', e);
    try { const c = JSON.parse(ls.get(CACHE) || 'null'); if (c && c.roster) Object.assign(info, { roster: c.roster, period: c.label, periodKey: c.key, source: 'copia' }); } catch (_) {}
  }
  await courseP;
  return info;
}
