/* COPIA COMÚN (original en base-juegos-economia/musica; TRUEKES tiene la suya, con el rock del escape).
   Música de la sala: el docente la elige en su página y suena a la vez en todos los equipos.
   La orden viaja en sala/viva/op/musica como «id de la sala|tema|volumen|inicio», y con el tema «auto», además «|salida|mitad|batalla final|podio»
   (hora común de cada cambio; 0 = aún no se sabe): Mercado, Desafío, A toda marcha, Duelo final y otra vez Mercado. inicio = hora común en que empieza el compás 1:
   cada equipo calcula solo en qué punto va el tema, así también coincide quien entra tarde o vuelve a la página.
   Nunca frena ni detiene la partida: cualquier fallo se ignora. */
import { JUEGO, FIREBASE_DB_URL, FIREBASE_ROOT, LS } from '../base/config.js';
import * as Store from '../base/store.js';
import { relojComun, salaPara } from '../base/sala.js';
import { NOMBRES, HZ, duracion, componer } from './temas.js';
import { salidaSonido, alPreparar } from './sonido.js';
export const ANTES = 5000, VOL = { 1: 0.05, 2: 0.1, 3: 0.17 };   /* ANTES: margen para que la orden llegue a todos */
const CADA = 3000, dormir = ms => new Promise(f => setTimeout(f, ms)), RUTA = FIREBASE_DB_URL.replace(/\/+$/, '') + '/' + FIREBASE_ROOT + '/juegos/' + JUEGO.id + '/sala/viva/op/musica.json';
const leer = async () => { const r = await fetch(RUTA, { cache: 'no-store', signal: AbortSignal.timeout ? AbortSignal.timeout(6000) : undefined }); if (!r.ok) throw new Error(r.status); return r.json(); };
export const abrirOrden = txt => { const a = String(txt || '').split('|'); return a.length >= 4 && vale(a[1]) ? { id: a[0], tema: a[1], vol: VOL[a[2]] ? Number(a[2]) : 1, t0: Number(a[3]) || 0, f: a.slice(4, 8).map(Number) } : null; };
const vale = t => !!NOMBRES[t] || t === 'auto' || t === 'no';
/* Lo que toca en ese instante: { tema, t0 } */
export function toca(o, ya) { if (!o || o.tema !== 'auto') return o; let r = { tema: 'mercado', t0: o.t0 }; ['d1', 'd2', 'd3', 'mercado'].forEach((tema, i) => { const t = o.f[i] || 0; if (t > 0 && ya >= t) r = { tema, t0: t }; }); return r; }

/* ══════════ Reproductor sincronizado ══════════ */
const hechos = {}, partitura = (id, c) => hechos[id] = hechos[id] || componer(id, () => dormir(0)).then(S => { const b = c.createBuffer(1, S.length, HZ); b.copyToChannel(S, 0); return b; }).catch(e => { delete hechos[id]; throw e; });
export function crearReproductor(hora) {
  let orden = null, act = null, fuente = null, gan = null, desde = 0, punto = 0, nivel = 1, fuera = 0, turno = 0;
  const demora = c => c.outputLatency || c.baseLatency || 0, meta = () => orden ? VOL[orden.vol] * nivel : 0;
  /* La anterior sigue hasta el instante en que entra la nueva: no queda silencio en medio */
  const soltar = (c, a = 0) => { if (!fuente) return; const f = fuente, g = gan, t = Math.max(a, c.currentTime); fuente = gan = null; try { g.gain.setTargetAtTime(0, t, 0.05); f.stop(t + 0.4); } catch (e) {} };
  const sigue = () => { const n = toca(orden, hora() + 1600); if (n && act && n.tema === act.tema && n.t0 === act.t0) return false; act = n; turno++; return true; };
  const parte = (T, dur) => ((T % dur) + dur) % dur;
  async function sonar() {
    const x = salidaSonido(); if (!x || !act || !NOMBRES[act.tema]) { if (x) soltar(x.c, act ? x.c.currentTime + (act.t0 - hora()) / 1000 : 0); return; }
    const c = x.c, o = act, n = ++turno; if (c.state !== 'running') return; let b; try { b = await partitura(o.tema, c); } catch (e) { return; } if (n !== turno || act !== o) return;
    const dur = b.duration, falta = (o.t0 - hora()) / 1000, a = c.currentTime + Math.max(0.08, falta - demora(c)); soltar(c, a);
    fuente = c.createBufferSource(); fuente.buffer = b; fuente.loop = true; gan = c.createGain(); gan.gain.setValueAtTime(0.0001, a); gan.gain.setTargetAtTime(meta(), a, 0.04); fuente.connect(gan).connect(x.a);
    desde = a; punto = parte((hora() - o.t0) / 1000 + (a - c.currentTime) + demora(c), dur); if (dur - punto < 0.002) punto = 0; fuente.start(a, punto); fuera = 0;
  }
  /* Diferencia en segundos entre lo que suena y lo que debería sonar en este instante */
  const desvio = () => { const x = salidaSonido(); if (!x || !fuente || !act || x.c.currentTime < desde) return 0; const dur = duracion(act.tema), d = parte(punto + x.c.currentTime - desde - demora(x.c) - (hora() - act.t0) / 1000, dur); return d > dur / 2 ? d - dur : d; };
  alPreparar(() => { if (act && !fuente) sonar(); });
  setInterval(() => { const x = salidaSonido(); if (orden && sigue()) return sonar(); if (!x || !act || !NOMBRES[act.tema] || document.hidden || x.c.state !== 'running') return; if (!fuente) return sonar(); if (Math.abs(desvio()) > 0.04) { if (++fuera > 1) sonar(); } else fuera = 0; }, 700);
  return {
    get orden() { return orden; }, hora: () => hora(), get suenaTema() { return act ? act.tema : ''; }, get suena() { return !!fuente; }, desvio,
    get lugar() { const x = salidaSonido(); return x && fuente && x.c.currentTime >= desde ? parte(punto + x.c.currentTime - desde, fuente.buffer.duration) : -1; }, get volumen() { return gan ? gan.gain.value : 0; },   /* solo para pruebas */
    poner(o) { orden = o; if (!o) { act = null; turno++; const x = salidaSonido(); if (x) soltar(x.c); return; } if (sigue()) sonar(); this.nivel(nivel);
      if (o.tema === 'auto') (async () => { for (const t of ['mercado', 'd1', 'd2', 'd3']) { const x = salidaSonido(); if (x) await partitura(t, x.c).catch(() => {}); await dormir(400); } })(); },   /* listos antes de que toquen */
    nivel(n) { nivel = n; const x = salidaSonido(); if (x && gan) gan.gain.setTargetAtTime(meta(), Math.max(desde, x.c.currentTime), 0.18); }
  };
}

/* ══════════ Estudiante ══════════ solo si su curso y su tema son los de la sala */
let rep = null, ultimo = 1;
export const musicaSala = () => rep && rep.orden ? rep.orden.tema : '';   /* '' = sin sala: suena la del juego */
export function nivelSala(n) { if (n === ultimo) return; ultimo = n; if (rep) rep.nivel(n); }
export async function oirSala(para) {
  let id = '';
  for (let k = 0; k < 5 && !id; k++) { try { const v = await Store.getSala(); if (!salaPara(v, para, ['espera', 'jugando', 'fin'])) return; id = v.id; } catch (e) { await dormir(3000); } }
  if (!id) return; const hora = await relojComun(); rep = crearReproductor(hora); rep.nivel(ultimo); let txt = null, vacio = 0;
  for (;;) { if (!document.hidden) try { const t = await leer(); if (t !== txt) { const o = abrirOrden(t); if (o && o.id === id) { txt = t; vacio = 0; rep.poner(o); } else if (++vacio > 1) { rep.poner(null); if (o) return; txt = null; let v = 1; try { v = await Store.getSalaId(); } catch (e) {} if (v !== 1 && v !== id) return; } } } catch (e) {} await dormir(CADA); }
}
export const sonidoSala = () => rep;   /* solo para pruebas */

/* ══════════ Página del docente ══════════ */
export async function controlesMusica(sitio) {
  const G = LS + 'sala_musica', el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  let m = { tema: 'auto', vol: 1 }, f = [0, 0, 0, 0]; try { const v = JSON.parse(localStorage.getItem(G)); if (v && vale(v.tema) && VOL[v.vol]) m = { tema: v.tema, vol: v.vol }; } catch (e) {}
  let id = '', t0 = Date.now(), aqui = false, mia = null, reloj = null, hora = () => Date.now(), pend = false;
  const c = el('div', 'sala-musica'), av = el('span', 'mu-av'); c.id = 'sMusica'; c.setAttribute('role', 'group'); c.setAttribute('aria-label', 'Música de la partida'); av.setAttribute('aria-live', 'polite');
  const temas = [['auto', 'Automática'], ...Object.entries(NOMBRES), ['no', 'Sin música']].map(([k, t]) => { const b = el('button', '', t); b.type = 'button'; b.dataset.tema = k; if (k === 'auto') b.title = 'Cambia sola: Mercado en la espera y en el podio, Desafío al empezar y, si la partida tiene reloj, A toda marcha en la segunda mitad'; b.addEventListener('click', () => { if (m.tema === k) return; m.tema = k; pide(true); }); return b; });
  /* Horas de los cambios, según la sala. La batalla final empieza cuando faltan «final» segundos de la duración prevista */
  const etapas = v => { const i = Number(v.inicio) || 0; if (!i || v.estado === 'espera') return [0, 0, 0, 0]; const d = Number(v.dura) || 0, F = Number(v.final) || 0, b = Math.min((Number(v.dura0) || d) - F, F ? d - 40 : d); return [i, d ? i + b * 500 : 0, d && F ? i + b * 1000 : 0, v.estado === 'fin' ? f[3] || Math.round(hora() + ANTES) : 0].map(Math.round); };
  const vol = el('select'); vol.setAttribute('aria-label', 'Volumen de la música'); [[1, 'Volumen bajo'], [2, 'Volumen medio'], [3, 'Volumen alto']].forEach(([v, t]) => { const o = el('option', '', t); o.value = v; vol.append(o); }); vol.addEventListener('change', () => { m.vol = Number(vol.value); pide(false); });
  const oir = el('button', 'mu-aqui'); oir.type = 'button'; oir.addEventListener('click', () => { aqui = !aqui; pintar(); oyeAqui(); });
  c.append(el('b', '', '🎵 Música'), ...temas, vol, oir, av); sitio.before(c);
  const orden = () => ({ id, tema: m.tema, vol: m.vol, t0, f }), pintar = () => { temas.forEach(b => b.setAttribute('aria-pressed', b.dataset.tema === m.tema)); vol.value = m.vol; vol.disabled = m.tema === 'no'; oir.textContent = aqui ? '🔊 Suena aquí' : '🔈 Oír aquí'; oir.setAttribute('aria-pressed', aqui); oir.hidden = m.tema === 'no'; };
  const oyeAqui = () => { if (!mia && aqui) { salidaSonido(true); mia = crearReproductor(() => hora()); } if (mia) mia.poner(aqui && m.tema !== 'no' ? orden() : null); };
  async function enviar() { if (!id) { pend = false; return; } try { const x = [id, m.tema, m.vol, Math.round(t0), ...(m.tema === 'auto' ? f : [])].join('|'); await Store.saveSalaCampo('op/musica', x); pend = false; av.textContent = ''; } catch (e) { pend = true; av.textContent = 'Sin conexión: se intentará otra vez.'; } }
  function pide(nueva) { if (nueva) t0 = hora() + (id ? ANTES : 300); localStorage.setItem(G, JSON.stringify(m)); pintar(); oyeAqui(); enviar(); if (nueva && id) { const n = t0; av.textContent = 'Cambia en unos segundos…'; setTimeout(() => { if (n === t0 && !pend) av.textContent = ''; }, ANTES); } }
  pintar();
  while (!c.offsetParent) await dormir(500);   /* sin la clave del docente no se manda nada */
  for (;;) { try {
    const v = await Store.getSala(), n = v && v.id || ''; if (n && !reloj) { reloj = relojComun(); hora = await reloj; }
    if (n !== id) { id = n; f = [0, 0, 0, 0]; if (id) { const o = abrirOrden(v.op && v.op.musica); if (o && o.id === id) { m = { tema: o.tema, vol: o.vol }; t0 = o.t0; if (o.f.length === 4) f = o.f; pintar(); } else { t0 = hora() + ANTES; f = etapas(v); await enviar(); } oyeAqui(); } }
    if (id) { const g = etapas(v); if (g.join() !== f.join()) { f = g; if (m.tema === 'auto') { await enviar(); oyeAqui(); } } }
    if (pend) await enviar();
  } catch (e) {} await dormir(2500); }
}
