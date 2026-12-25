/* ¿Qué evaluación se juega?
   · ?ada=<código>: ese banco (compartido) de Firebase.
   · ?ada=tarea-xxxxxx: una tarea para la casa, con su plazo y su copia del banco (tareas.js).
   · #k=<datos>: banco comprimido dentro del enlace (respaldo sin servidor).
   · Sin nada: el tema en juego que el docente eligió en el panel de ESTE juego.
   Si no hay tema o algo falla, la evaluación queda bloqueada con un mensaje:
   nunca se abre otro tema por error. Las notas se guardan con exam_id "ada-<código>". */
import { JUEGO, LEVELS } from './config.js';
import * as L from './logic.js';
import * as Store from './store.js';
import { esTarea } from './tareas.js';

export const RESULT_PREFIX = 'ada-';
const blocked = error => ({ blocked: true, error, custom: false, code: '', examId: '', title: JUEGO.titulo, subtitle: JUEGO.subtitulo, level: '', questions: [], settings: Object.assign({}, Store.DEFAULT_SETTINGS) });

/* ─── Enlaces largos sin servidor (#k=) ─── */
const b64url = b => { let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64 = str => { const s = atob(str.replace(/-/g, '+').replace(/_/g, '/')); const o = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) o[i] = s.charCodeAt(i); return o; };
const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
export async function encodePayload(p) {
  const json = JSON.stringify({ v: 1, t: p.title, c: p.code, n: p.level, q: p.questions.map(q => [q.q, ...q.options, q.answer, q.explanation || '', q.noShuffle ? 1 : 0]) });
  return b64url(await pipe(new TextEncoder().encode(json), new CompressionStream('deflate-raw')));
}
async function decodePayload(str) {
  const o = JSON.parse(new TextDecoder().decode(await pipe(unb64(str), new DecompressionStream('deflate-raw'))));
  return { title: o.t, code: o.c, level: o.n, questions: (o.q || []).map((a, i) => Object.assign({ id: String(i + 1), q: a[0], options: a.slice(1, 5), answer: a[5] }, a[6] ? { explanation: a[6] } : {}, a[7] ? { noShuffle: true } : {})) };
}

/* ─── Enlaces: siempre la página del juego, aunque se llame desde docente.html ─── */
export function gameBaseUrl() { return location.origin + location.pathname.replace(/[^/]*\.html$/, ''); }
export const shortLink = code => gameBaseUrl() + '?ada=' + encodeURIComponent(code);
export const longLink = async p => gameBaseUrl() + '#k=' + await encodePayload(p);

export function examFromPayload(p, settings) {
  const code = L.slugify(p.code || p.title) || 'ada';
  const questions = (p.questions || []).filter(q => q && q.q && Array.isArray(q.options) && q.options.length === 4 && q.answer >= 0 && q.answer < 4);
  if (!questions.length) throw new Error('el banco no tiene preguntas válidas');
  const st = Object.assign({}, Store.DEFAULT_SETTINGS, settings || {});
  const cuantas = L.clampTarget(st.questions, questions.length, JUEGO.maxPreguntas);
  const title = String(p.title || code).trim();
  return { custom: true, blocked: false, error: null, code, examId: RESULT_PREFIX + code, title, subtitle: JUEGO.subtitulo + ' · ' + title,
    level: LEVELS.includes(p.level) ? p.level : '', questions, cuantas, settings: st,
    lsKey: 'avance_' + code + '_' + L.hashStr(JSON.stringify(questions) + '|' + cuantas) };
}

const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('tiempo de espera agotado')), ms))]);
async function loadSettings(examId) {
  try { return await withTimeout(Store.getSettings(examId), 6000); } catch (e) { return Object.assign({}, Store.DEFAULT_SETTINGS, { offline: true }); }
}
async function fromCode(ada) {
  try {
    const p = await withTimeout(Store.getBank(L.slugify(ada)), 12000);
    if (!p) return blocked('No existe ninguna evaluación con el código «' + ada + '». Revisa el enlace que te dio tu docente.');
    return examFromPayload(p, await loadSettings(RESULT_PREFIX + L.slugify(p.code || ada)));
  } catch (e) { console.warn('[evaluación]', e); return blocked('No se pudo cargar la evaluación (sin conexión con el servidor). Revisa tu internet y recarga la página.'); }
}

async function fromTarea(id) {
  try {
    const [t, questions] = await withTimeout(Promise.all([Store.getTarea(id), Store.getTareaBanco(id)]), 12000);
    if (!t || !questions.length) return blocked('Esta tarea ya no está disponible. Pídele a tu docente el enlace correcto.');
    const st = await loadSettings(RESULT_PREFIX + id);
    return Object.assign(examFromPayload({ title: 'Tarea · ' + t.titulo, code: id, level: t.nivel, questions }, Object.assign({}, st, { questions: t.cuantas })), { tarea: t });
  } catch (e) { console.warn('[tarea]', e); return blocked('No se pudo cargar la tarea (sin conexión con el servidor). Revisa tu internet y recarga la página.'); }
}

/* opts.sinTemaActivo: en el panel y el ranking, sin ?ada= no se busca el tema en juego */
export async function resolveExam(opts = {}) {
  const params = new URLSearchParams(location.search);
  const ada = params.get('ada');
  const hash = location.hash.indexOf('#k=') === 0 ? location.hash.slice(3) : null;
  if (hash) {
    try { const p = await decodePayload(hash); return examFromPayload(p, await loadSettings(RESULT_PREFIX + L.slugify(p.code || p.title))); }
    catch (e) { return blocked('El enlace de esta evaluación está incompleto o dañado. Pídele a tu docente que lo vuelva a compartir.'); }
  }
  if (ada && JUEGO.tareas && esTarea(ada)) return fromTarea(ada);
  if (ada) return fromCode(ada);
  if (opts.sinTemaActivo) return blocked('');
  let act;
  try { act = await withTimeout(Store.getActive(), 10000); }
  catch (e) { return blocked('No se pudo cargar el tema de hoy (sin conexión con el servidor). Revisa tu internet y recarga la página.'); }
  if (!act) return blocked('Tu docente todavía no eligió el tema de hoy. Espera un momento y recarga la página.');
  const ex = await fromCode(act);
  if (ex.blocked && /No existe/.test(ex.error || '')) ex.error = 'El tema que eligió tu docente ya no está disponible. Avísale para que elija otro.';
  return Object.assign(ex, { active: true });
}
