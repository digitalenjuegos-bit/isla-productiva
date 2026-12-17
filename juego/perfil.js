/* Perfil del constructor: experiencia acumulada entre ADAs, nivel y apariencia elegida.
   Se guarda en juegos/isla-productiva/perfiles/<estudiante> (Firebase) y una copia en el equipo.
   La experiencia sale del valor de la isla, nunca de la nota, para no delatar quién respondió peor. */
import { JUEGO, FIREBASE_DB_URL, FIREBASE_ROOT, LS } from '../base/config.js';
import { studentKey, fbKey } from '../base/store.js';

export const NIVELES = [
  { n: 1, nombre: 'Aprendiz',           xp: 0 },
  { n: 2, nombre: 'Constructor',        xp: 40 },
  { n: 3, nombre: 'Arquitecto',         xp: 120 },
  { n: 4, nombre: 'Maestro de obras',   xp: 250 },
  { n: 5, nombre: 'Leyenda de la isla', xp: 450 }
];
/* Apariencias propias del juego: una se desbloquea en cada nivel */
export const APARIENCIAS = [
  { id: 'overol',   nombre: 'Overol azul',      nivel: 1, sombrero: 'gorra', c: { sombrero: 0x2f6fd0, cuerpo: 0x3f7fe0, piernas: 0x27406e, detalle: 0xf2f2f2 } },
  { id: 'casco',    nombre: 'Casco amarillo',   nivel: 2, sombrero: 'casco', c: { sombrero: 0xf4c430, cuerpo: 0x6c8f3a, piernas: 0x4a5560, detalle: 0xf4c430 } },
  { id: 'chaleco',  nombre: 'Chaleco naranja',  nivel: 3, sombrero: 'casco', c: { sombrero: 0xf7f7f7, cuerpo: 0xff8a1f, piernas: 0x30384a, detalle: 0xe8ff5a } },
  { id: 'arquitecto', nombre: 'Arquitecto',     nivel: 4, sombrero: 'ala',   c: { sombrero: 0x23324f, cuerpo: 0xb04a5a, piernas: 0x23324f, detalle: 0xffffff } },
  { id: 'dorado',   nombre: 'Dorado',           nivel: 5, sombrero: 'corona', c: { sombrero: 0xffd23f, cuerpo: 0xe0b020, piernas: 0x8a6a12, detalle: 0xfff3b0 } }
];
export const nivelDe = xp => NIVELES.filter(l => xp >= l.xp).pop();
export const siguiente = xp => NIVELES.find(l => l.xp > xp) || null;
export const apariencia = id => APARIENCIAS.find(a => a.id === id) || APARIENCIAS[0];

const ruta = k => FIREBASE_DB_URL.replace(/\/+$/, '') + '/' + FIREBASE_ROOT + '/juegos/' + fbKey(JUEGO.id) + '/perfiles/' + k + '.json';
const local = k => LS + 'perfil_' + k;
const vacio = () => ({ xp: 0, apariencia: 'overol', partidas: 0 });

export function claveDe(est) { return studentKey({ course: est.curso, student_lastname: est.apellido, student_name: est.nombre }); }

export async function cargar(est, prueba) {
  const k = claveDe(est);
  let p = null;
  try { p = JSON.parse(localStorage.getItem(local(k)) || 'null'); } catch (e) {}
  if (!prueba) {
    try { const r = await fetch(ruta(k), { cache: 'no-store', signal: AbortSignal.timeout ? AbortSignal.timeout(3000) : undefined }); if (r.ok) { const s = await r.json(); if (s && (!p || (s.xp || 0) >= (p.xp || 0))) p = s; } } catch (e) {}
  }
  return Object.assign(vacio(), p || {});
}

export async function guardar(est, perfil, prueba) {
  const k = claveDe(est);
  const limpio = { xp: Math.max(0, Math.round(perfil.xp || 0)), apariencia: apariencia(perfil.apariencia).id, partidas: perfil.partidas || 0, actualizado: new Date().toISOString() };
  try { localStorage.setItem(local(k), JSON.stringify(limpio)); } catch (e) {}
  if (prueba) return true;
  try { const r = await fetch(ruta(k), { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(limpio) }); return r.ok; }
  catch (e) { return false; }
}
