/* Firebase Realtime Database por REST (sin librerías).
   Compartido entre juegos: bancos/, nominas/, nominas_activo, docente/claveHash.
   Propio de este juego:   juegos/<JUEGO.id>/notas, avances, reinicios, ajustes, activa, curso_activo. */
import { JUEGO, FIREBASE_DB_URL, FIREBASE_ROOT } from './config.js';
import { slugify } from './logic.js';
import { aPapelera } from './resguardo.js';
import { firmar, errorDe } from './acceso.js';
import { ajustarHora, leerEstado, nuevoEstado, nuevoSorteo, estaActivo } from './candado.js';

export const DEFAULT_SETTINGS = Object.freeze(Object.assign(
  { ranking: 'visible', open: true, questions: null, segundo: true },
  Object.fromEntries((JUEGO.ajustesExtra || []).map(a => [a.clave, a.defecto]))
));
export function fbKey(s) { return slugify(s) || 'x'; }
export function studentKey(row) { return fbKey((row.course || '') + ' ' + (row.student_lastname || '') + ' ' + (row.student_name || '')); }
const G = 'juegos/' + fbKey(JUEGO.id) + '/';

/* Una red «colgada» no da error: sin este límite la petición no terminaría nunca */
const LIMITE = () => (AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined);
async function fb(path, method = 'GET', body, extra) {
  const url = FIREBASE_DB_URL.replace(/\/+$/, '') + '/' + FIREBASE_ROOT + '/' + path + '.json' + (extra && extra.mudo ? '?print=silent' : extra && extra.claves ? '?shallow=true' : '');
  const r = await fetch(await firmar(url), Object.assign({ method, cache: 'no-store', headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined, body: body !== undefined ? JSON.stringify(body) : undefined, signal: LIMITE() }, extra || {}));
  if (!r.ok) { let m = ''; try { const j = await r.json(); m = (j && j.error) || ''; } catch (e) {} throw errorDe(r, m); }
  return r.status === 204 ? null : r.json();
}
async function fbRetry(path) { try { return await fb(path); } catch (e) { if (e.negado) throw e; return fb(path); } }
const str = v => (typeof v === 'string' && v ? v : null);

/* ══════════ Estado del juego: activo / inactivo, siempre con hora de cierre (ver candado.js) ══════════
   juegos/<id>/estado = { activo: bool, hasta: ms }. Sin dato o sin hora de cierre: INACTIVO. */
export async function getEstado() { const [v] = await Promise.all([fbRetry(G + 'estado'), ajustarHora()]); return anotar(leerEstado(v)); }
export async function activarJuego(activo) { await ajustarHora(); let previo = null; try { previo = leerEstado(await fb(G + 'estado')); } catch (err) {}
  const e = nuevoEstado(activo, undefined, activo && estaActivo(previo) && previo.sorteo ? previo.sorteo : undefined); await fb(G + 'estado', 'PUT', e); return leerEstado(e); }
export { estaActivo };
/* Sorteo de la clase leído la última vez; sin dato (sin red), el día */
let sorteo = ''; const anotar = e => { sorteo = e.sorteo || ''; return e; };
export const sorteoActual = () => sorteo || new Date().toDateString();
export async function cambiarSorteo() { await fb(G + 'estado/sorteo', 'PUT', nuevoSorteo()); }

/* ══════════ Notas (de este juego) ══════════ */
export async function listResults(examId) {
  const o = await fbRetry(G + 'notas/' + fbKey(examId));
  return Object.entries(o || {}).map(([k, v]) => Object.assign({}, v, { id: k }));
}
export const saveResult = row => fb(G + 'notas/' + fbKey(row.exam_id) + '/' + studentKey(row), 'PUT', row);
/* El segundo intento va aparte: con las reglas cerradas el estudiante no puede tocar su primera nota */
export const saveIntento2 = row => fb(G + 'notas/' + fbKey(row.exam_id) + '/' + studentKey(row) + '/intento2', 'PUT', row.intento2);
/* Punto extra del equipo ganador (lo pone la página del docente): sí = true lo da, false lo quita. extra = en la carrera extra */
export const savePremio = (row, si, extra) => fb(G + 'notas/' + fbKey(row.exam_id) + '/' + (row.id || studentKey(row)) + (extra ? '/intento2' : '') + '/premio', 'PUT', si ? 1 : null);
export const getResult = row => fbRetry(G + 'notas/' + fbKey(row.exam_id) + '/' + studentKey(row));
/* Borrar una nota devuelve los intentos: también se borra el avance que hubiera */
export async function deleteResults(examId, ids) {   /* antes, copia en la papelera */
  const filas = {}; for (const id of ids) filas[fbKey(id)] = await fbRetry(G + 'notas/' + fbKey(examId) + '/' + fbKey(id));
  await aPapelera(fb, fbKey(JUEGO.id), fbKey(examId), filas);
  for (const id of ids) { await fb(G + 'notas/' + fbKey(examId) + '/' + fbKey(id), 'DELETE'); await deleteAvance(examId, id); }
}
export async function deleteAllResults(examId) {
  await aPapelera(fb, fbKey(JUEGO.id), fbKey(examId), await fbRetry(G + 'notas/' + fbKey(examId)));
  for (const n of ['notas/', 'avances/', 'reinicios/', 'extra/']) await fb(G + n + fbKey(examId), 'DELETE');
}

/* ══════════ Avance de los intentos en curso (de este juego) ══════════
   avances/<examen>/<estudiante>: ver empaquetar() en intentos.js.
   reinicios/<examen>/<estudiante> = marca; un avance empezado antes de la marca ya no vale. */
export const getAvance = (examId, key) => fbRetry(G + 'avances/' + fbKey(examId) + '/' + key);
/* keepalive: para que llegue aunque se esté cerrando la página (el navegador lo limita a 64 KB) */
export function saveAvance(examId, key, av, cerrando) {
  return fb(G + 'avances/' + fbKey(examId) + '/' + key, 'PUT', av, cerrando && JSON.stringify(av).length < 30000 ? { keepalive: true } : null);
}
export const getSesion = (examId, key) => fbRetry(G + 'avances/' + fbKey(examId) + '/' + key + '/ses');
export const deleteAvance = (examId, key) => fb(G + 'avances/' + fbKey(examId) + '/' + key, 'DELETE');
export async function listAvances(examId) {
  const o = await fbRetry(G + 'avances/' + fbKey(examId));
  return Object.entries(o || {}).map(([k, v]) => Object.assign({}, v, { id: k }));
}
/* Carrera extra que el docente habilita a un estudiante: ver puedeRepetir() en intentos.js */
export const getExtra = (examId, key) => fbRetry(G + 'extra/' + fbKey(examId) + '/' + key);
export const listExtras = async examId => (await fbRetry(G + 'extra/' + fbKey(examId))) || {};
export const saveExtra = (examId, key, v) => fb(G + 'extra/' + fbKey(examId) + '/' + key, 'PUT', v);
export const deleteExtra = (examId, key) => fb(G + 'extra/' + fbKey(examId) + '/' + key, 'DELETE');
export const getReinicio = async (examId, key) => str(await fbRetry(G + 'reinicios/' + fbKey(examId) + '/' + key));
export async function reiniciarIntento(examId, key) {
  await fb(G + 'reinicios/' + fbKey(examId) + '/' + key, 'PUT', 'r' + Date.now().toString(36));
  await deleteAvance(examId, key);
}
export async function countEveryResult() {
  const all = (await fb(G + 'notas')) || {};
  return Object.values(all).reduce((n, ex) => n + Object.keys(ex || {}).length, 0);
}
export async function deleteEveryResult() { for (const [ex, filas] of Object.entries((await fbRetry(G + 'notas')) || {})) await aPapelera(fb, fbKey(JUEGO.id), ex, filas);
  for (const n of ['notas', 'avances', 'reinicios', 'extra']) await fb(G + n, 'DELETE'); }

/* ══════════ Sala en línea (ver sala.js): solo competencia, nunca notas ══════════ */
const MUDO = { mudo: true };   /* sin eco en la respuesta, para gastar menos descarga */
export const getSala = () => fb(G + 'sala/viva');
export const getSalaId = () => fb(G + 'sala/viva/id');
export const getSalaQuien = () => fb(G + 'sala/quien');
export const abrirSala = viva => fb(G + 'sala', 'PUT', { viva }, MUDO);   /* borra la anterior */
/* cierre (opcional): puestos finales. Reemplaza a la sala para que todos los equipos muestren el mismo podio */
export const cerrarSala = cierre => cierre ? fb(G + 'sala', 'PUT', { cierre }, MUDO) : fb(G + 'sala', 'DELETE');
export const getSalaCierre = () => fb(G + 'sala/cierre');
export const borrarSalaCierre = () => fb(G + 'sala/cierre', 'DELETE');
export const saveSalaCampo = (campo, v) => fb(G + 'sala/viva/' + campo, 'PUT', v, MUDO);
export const saveSalaPos = (jid, txt) => fb(G + 'sala/viva/p/' + jid, 'PUT', txt, MUDO);
export const saveSalaQuien = (jid, txt) => fb(G + 'sala/quien/' + jid, 'PUT', txt, MUDO);
/* Batalla en directo entre equipos (juegos con JUEGO.sala.equipos): textos cortos que se pisan, y aviso inmediato de cada cambio */
export const saveArena = (ruta, txt) => fb(G + 'sala/arena/' + ruta, 'PUT', txt, MUDO);
/* Reserva: escribe solo si nadie lo hizo antes. true = es tuya; false = otro llegó primero. Sin red, lanza error */
export async function reservarArena(ruta, txt) {
  const r = await fetch(await firmar(FIREBASE_DB_URL.replace(/\/+$/, '') + '/' + FIREBASE_ROOT + '/' + G + 'sala/arena/' + ruta + '.json'), { method: 'PUT', cache: 'no-store', headers: { 'Content-Type': 'application/json', 'if-match': 'null_etag' }, body: JSON.stringify(txt), signal: AbortSignal.timeout ? AbortSignal.timeout(4000) : undefined });
  if (r.status === 412) return false; if (!r.ok) throw new Error('reserva ' + r.status); return true;
}
export const soltarArena = ruta => fb(G + 'sala/arena/' + ruta, 'DELETE');
/* Pantalla en vivo: imagen del estudiante que el docente está mirando (en-vivo.js) */
export const saveVista = txt => fb(G + 'sala/vista', 'PUT', txt, MUDO);
export const borrarVista = () => fb(G + 'sala/vista', 'DELETE');
export function oirVista(f) { const e = new EventSource(FIREBASE_DB_URL.replace(/\/+$/, '') + '/' + FIREBASE_ROOT + '/' + G + 'sala/vista.json'); e.addEventListener('put', m => { try { const d = JSON.parse(m.data); if (d && typeof d.data === 'string') f(d.data); } catch (err) {} }); return () => e.close(); }
export function oirArena(ruta, f) {   /* f(camino, dato) en cada cambio; devuelve cómo dejar de oír. Se reconecta sola */
  const e = new EventSource(FIREBASE_DB_URL.replace(/\/+$/, '') + '/' + FIREBASE_ROOT + '/' + G + 'sala/arena/' + ruta + '.json');
  for (const k of ['put', 'patch']) e.addEventListener(k, m => { try { const d = JSON.parse(m.data); if (d) f(d.path, d.data); } catch (err) {} });
  return () => e.close();
}
/* Hora de Firebase en ms (la escribe el propio servidor): sirve para que todos los equipos compartan un reloj */
export const horaServidor = () => fb(G + 'hora', 'PUT', { '.sv': 'timestamp' });
export const deleteSalaJugador = async jid => { await fb(G + 'sala/viva/p/' + jid, 'DELETE'); await fb(G + 'sala/quien/' + jid, 'DELETE'); };

/* ══════════ Bancos (compartidos con todos los juegos y el kart) ══════════ */
export async function getBank(code) { const b = await fbRetry('bancos/' + fbKey(code)); return b && Array.isArray(b.questions) ? b : null; }
export async function saveBank(p) {
  const bank = { kind: 'kart-bank', v: 1, title: p.title, code: p.code, level: p.level, total: p.questions.length, timestamp: new Date().toISOString(), questions: p.questions };
  await fb('bancos/' + fbKey(p.code), 'PUT', bank);
  const back = await getBank(p.code);
  if (!back || back.questions.length !== p.questions.length) throw new Error('la verificación de la subida no coincidió');
}
export async function listBanks() {
  const o = await fbRetry('bancos');
  return Object.values(o || {}).filter(b => b && b.code)
    .map(b => ({ code: b.code, level: b.level, total: b.total || (b.questions || []).length, title: b.title, timestamp: b.timestamp }))
    .sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)));
}

/* ══════════ Ajustes por ADA (de este juego) ══════════ */
export async function getSettings(examId) { return Object.assign({}, DEFAULT_SETTINGS, (await fbRetry(G + 'ajustes/' + fbKey(examId))) || {}); }
export function cleanSettings(st) {
  const q = Math.round(Number(st.questions));
  const s = { ranking: st.ranking === 'off' ? 'off' : 'visible', open: st.open !== false, questions: q >= 1 ? Math.min(JUEGO.maxPreguntas, q) : null, segundo: st.segundo !== false };
  (JUEGO.ajustesExtra || []).forEach(a => { const v = String(st[a.clave]); s[a.clave] = a.opciones.some(o => o[0] === v) ? v : a.defecto; });
  return s;
}
export const saveSettings = (examId, st) => fb(G + 'ajustes/' + fbKey(examId), 'PUT', cleanSettings(st));
export const deleteSettings = examId => fb(G + 'ajustes/' + fbKey(examId), 'DELETE');

/* ══════════ Tema en juego y curso habilitado (de este juego) ══════════ */
export async function getActive() { return str(await fbRetry(G + 'activa')); }
export const saveActive = code => code ? fb(G + 'activa', 'PUT', code) : fb(G + 'activa', 'DELETE');
export async function getActiveCourse() { return str(await fbRetry(G + 'curso_activo')); }
export const saveActiveCourse = c => c ? fb(G + 'curso_activo', 'PUT', c) : fb(G + 'curso_activo', 'DELETE');

/* ══════════ Tareas para la casa (de este juego): ver tareas.js ══════════ */
const conId = (id, t) => t && t.fin ? Object.assign({}, t, { id, cursos: Object.values(t.cursos || {}), plazos: t.plazos || {}, parcial: Object.values(t.parcial || {}), solo: t.solo || {} }) : null;
export async function getTarea(id) { const [t] = await Promise.all([fbRetry(G + 'tareas/' + fbKey(id)), ajustarHora()]); return conId(id, t); }
export async function listTareas() { const [o] = await Promise.all([fbRetry(G + 'tareas'), ajustarHora()]); return Object.entries(o || {}).map(([k, t]) => conId(k, t)).filter(Boolean).sort((a, b) => b.inicio - a.inicio); }
export const getTareaBanco = async id => Object.values((await fbRetry(G + 'tareas_banco/' + fbKey(id))) || {});
export async function crearTarea(id, t, preguntas) {
  await fb(G + 'tareas_banco/' + fbKey(id), 'PUT', preguntas);
  if ((await getTareaBanco(id)).length !== preguntas.length) throw new Error('la verificación de las preguntas no coincidió');
  await fb(G + 'tareas/' + fbKey(id), 'PUT', t);
}
export const saveTareaCampo = (id, campo, v) => v == null ? fb(G + 'tareas/' + fbKey(id) + '/' + campo, 'DELETE') : fb(G + 'tareas/' + fbKey(id) + '/' + campo, 'PUT', v);
export async function deleteTarea(id) { await fb(G + 'tareas/' + fbKey(id), 'DELETE'); await fb(G + 'tareas_banco/' + fbKey(id), 'DELETE'); }
/* Códigos personales de las tareas, compartidos por todos los juegos: solo la huella (tareas.js) */
export const getCodigo = (periodo, key) => fbRetry('codigos/' + fbKey(periodo) + '/' + key);
export const listCodigos = async periodo => (await fbRetry('codigos/' + fbKey(periodo))) || {};
export const saveCodigo = (periodo, key, v) => fb('codigos/' + fbKey(periodo) + '/' + key, 'PUT', v);
/* Solo quiénes, sin bajar las respuestas */
export async function quienes(rama, examId) { return Object.keys((await fb(G + rama + '/' + fbKey(examId), 'GET', undefined, { claves: true })) || {}); }

/* ══════════ Nóminas por periodo (compartidas) ══════════ */
export async function getActivePeriod() { return str(await fbRetry('nominas_activo')); }
export const setActivePeriod = key => key ? fb('nominas_activo', 'PUT', key) : fb('nominas_activo', 'DELETE');
export async function listPeriods() {
  const o = await fbRetry('nominas');
  return Object.entries(o || {}).map(([key, p]) => ({ key, label: (p && p.label) || key,
    courses: Object.values((p && p.cursos) || {}).filter(c => c && c.course).map(c => ({ course: c.course, students: c.students || [], updated: c.updated }))
      .sort((a, b) => a.course.localeCompare(b.course)) })).sort((a, b) => b.label.localeCompare(a.label));
}
export async function getPeriod(key) {
  const p = await fbRetry('nominas/' + fbKey(key));
  return p ? { key, label: p.label || key, courses: Object.values(p.cursos || {}).filter(c => c && c.course) } : null;
}
export async function saveCourseRoster(key, label, course, students) {
  await fb('nominas/' + fbKey(key) + '/label', 'PUT', label);
  await fb('nominas/' + fbKey(key) + '/cursos/' + fbKey(course), 'PUT', { course, students, updated: new Date().toISOString() });
  const back = await fb('nominas/' + fbKey(key) + '/cursos/' + fbKey(course));
  if (!back || (back.students || []).length !== students.length) throw new Error('la verificación de la subida no coincidió');
}
export const deleteCourseRoster = (key, course) => fb('nominas/' + fbKey(key) + '/cursos/' + fbKey(course), 'DELETE');
export const deletePeriod = key => fb('nominas/' + fbKey(key), 'DELETE');

/* ══════════ Clave del panel (compartida: solo su huella SHA-256) ══════════ */
export async function getTeacherHash() { return str(await fbRetry('docente/claveHash')); }
export const saveTeacherHash = h => fb('docente/claveHash', 'PUT', h);
/* TODOS: una imagen chica por jugador (en-vivo-todos.js) */
export const saveVistas = (jid, txt) => fb(G + 'sala/vistas/' + jid, 'PUT', txt, MUDO);
export const borrarVistas = () => fb(G + 'sala/vistas', 'DELETE');
export function oirVistas(f) { const e = new EventSource(FIREBASE_DB_URL.replace(/\/+$/, '') + '/' + FIREBASE_ROOT + '/' + G + 'sala/vistas.json'); e.addEventListener('put', m => { try { const d = JSON.parse(m.data), k = d.path.split('/').filter(Boolean); if (k.length === 1) f(k[0], d.data); else if (!k.length && d.data) for (const j in d.data) f(j, d.data[j]); } catch (err) {} }); return () => e.close(); }
