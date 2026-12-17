/* ══════════════════════════════════════════════════════════════════════════
   Isla Productiva — juego original de construcción con bloques, en primera persona.

   Cada ronda: una pregunta → si aciertas eliges UNO de dos lotes (el otro es tu costo
   de oportunidad; si fallas, lote pequeño) → tienes unos segundos para caminar por la
   isla, romper troncos y rocas para conseguir madera y piedra, y construir proyectos.
   Ladrillo y vidrio solo llegan en los lotes: son los bienes escasos.

   Valor de la isla = 1 punto por bloque puesto + bono de cada proyecto completo.
   Ranking: aciertos (ocultos), luego mayor valor, luego menor tiempo.
   ══════════════════════════════════════════════════════════════════════════ */
import * as THREE from 'three';
import { iniciarEvaluacion } from '../base/estudiante.js';
import * as M from './mundo.js';

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

/* ══════════ Reglas ══════════ */
const MATS = {
  madera:   { nombre: 'Madera',   color: 0xd1a066, bloque: M.B.MADERA },
  piedra:   { nombre: 'Piedra',   color: 0xb3bcc6, bloque: M.B.PIEDRA },
  ladrillo: { nombre: 'Ladrillo', color: 0xc8553d, bloque: M.B.LADRILLO },
  vidrio:   { nombre: 'Vidrio',   color: 0xa6e0f2, bloque: M.B.VIDRIO }
};
const ORDEN = ['madera', 'piedra', 'ladrillo', 'vidrio'];
/* Lo que da cada bloque natural al romperlo */
const RECOLECTA = { [M.B.TRONCO]: 'madera', [M.B.ROCA]: 'piedra' };
const C = M.CENTRO;
const PROYECTOS = [
  { nombre: 'Granja',  x0: C - 8, z0: C - 8, req: { madera: 8 },                       bono: 12, color: 0x6cbf4a },
  { nombre: 'Taller',  x0: C + 4, z0: C - 8, req: { piedra: 6, madera: 2 },            bono: 15, color: 0x6f7f8f },
  { nombre: 'Mercado', x0: C + 4, z0: C + 4, req: { madera: 4, piedra: 4, vidrio: 2 }, bono: 20, color: 0xe0a020 },
  { nombre: 'Escuela', x0: C - 8, z0: C + 4, req: { ladrillo: 6, vidrio: 3 },          bono: 24, color: 0xc0504d }
];
/* Madera y piedra se recolectan en la isla; los lotes reparten solo los bienes escasos,
   así cada elección tiene un costo de oportunidad real. */
const OFERTAS = [
  [{ ladrillo: 3 }, { vidrio: 2 }],
  [{ ladrillo: 2, vidrio: 1 }, { vidrio: 3 }],
  [{ ladrillo: 4 }, { ladrillo: 1, vidrio: 2 }],
  [{ ladrillo: 2 }, { vidrio: 2 }]
];
const CONSUELO = { ladrillo: 1 };
const textoLote = l => Object.entries(l).map(([m, n]) => n + ' de ' + MATS[m].nombre.toLowerCase()).join(' + ');
const hex = c => '#' + c.toString(16).padStart(6, '0');

/* ══════════ Escena (se arma antes, para la portada) ══════════ */
let pausado = false;
const TACTIL = matchMedia('(pointer: coarse)').matches;
const canvas = $('escena');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !TACTIL });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xbfe8ff); scene.fog = new THREE.Fog(0xbfe8ff, 26, 60);
const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 160);
camera.rotation.order = 'YXZ';
scene.add(new THREE.HemisphereLight(0xffffff, 0x8aa070, 1.7));
const sol = new THREE.DirectionalLight(0xffffff, 1.0); sol.position.set(20, 40, 10); scene.add(sol);
const agua = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), new THREE.MeshLambertMaterial({ color: 0x4fb0e6, transparent: true, opacity: 0.82 }));
agua.rotation.x = -Math.PI / 2; agua.position.set(M.W / 2, M.AGUA + 0.85, M.D / 2); scene.add(agua);
M.generar();
M.construirTodo(scene);
function ajustarTamano() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', ajustarTamano); ajustarTamano();

/* ══════════ Portada: la isla gira despacio detrás del menú ══════════ */
document.body.classList.add('en-portada');
$('juego').hidden = false;
scene.fog.near = 60; scene.fog.far = 140;
renderer.setAnimationLoop(now => {
  const a = now / 14000;
  camera.position.set(C + Math.cos(a) * 40, 24, C + Math.sin(a) * 40);
  camera.lookAt(C, M.SUELO - 1, C);
  renderer.render(scene, camera);
});
$('ipComo').addEventListener('click', () => { $('ipComoCapa').hidden = false; });
$('ipComoCerrar').addEventListener('click', () => { $('ipComoCapa').hidden = true; });
$('ipComoCapa').addEventListener('click', e => { if (e.target === $('ipComoCapa')) $('ipComoCapa').hidden = true; });

/* ══════════ Inicio (la base) ══════════ */
const sesion = await iniciarEvaluacion({
  raiz: $('inicio'),
  reglasExtra: 'Cada respuesta correcta te deja elegir <b>uno</b> de dos lotes (el otro es tu costo de oportunidad). Luego caminas por la isla: rompe troncos y rocas para conseguir madera y piedra, y construye. Ladrillo y vidrio solo llegan en los lotes.',
  alAbrirDocente: () => { pausado = true; if (document.pointerLockElement) document.exitPointerLock(); },
  alCerrarDocente: () => { pausado = false; }
});
$('portada').hidden = true; $('ipComoCapa').hidden = true;
document.body.classList.remove('en-portada');
scene.fog.near = 26; scene.fog.far = 60;
camera.rotation.order = 'YXZ';

const SEG = Number(sesion.ajustes.segundosConstruccion) || 30;
const ESCALA = Math.max(1, Math.round(sesion.preguntas.length / 6));
PROYECTOS.forEach(p => { Object.keys(p.req).forEach(m => { p.req[m] *= ESCALA; }); p.bono *= ESCALA; });
const respondidas = new Set(sesion.respondidas.map(a => a.pos));
const st = Object.assign({ fase: 'pregunta', qPos: null, inv: { madera: 4, piedra: 0, ladrillo: 0, vidrio: 0 }, bloques: {}, quitados: [], tiempoMs: 0, buildLeft: 0, loteOk: false,
  pos: [C + 0.5, M.SUELO + 0.01, C + 0.5], yaw: 0, pitch: -0.25 }, sesion.estadoGuardado || {});
const guardar = () => sesion.guardarEstado(st);
let matSel = 'madera', modo = 'romper';

/* Lo que el estudiante ya cambió en este equipo (al reanudar) */
if (st.quitados.length || Object.keys(st.bloques).length) {
  st.quitados.forEach(k => { const [x, y, z] = k.split(',').map(Number); M.set(x, y, z, M.B.AIRE); });
  Object.entries(st.bloques).forEach(([k, m]) => { const [x, y, z] = k.split(',').map(Number); M.set(x, y, z, MATS[m].bloque); });
  M.construirTodo(scene);
}

/* Parcelas de proyectos: piso de color y letrero */
function letrero(texto, color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 72; const g = c.getContext('2d');
  g.fillStyle = 'rgba(255,255,255,.92)'; g.beginPath(); g.roundRect(4, 4, 248, 64, 18); g.fill();
  g.fillStyle = hex(color); g.fillRect(4, 4, 14, 64);
  g.fillStyle = '#1b2540'; g.font = 'bold 34px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(texto, 136, 38);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), fog: false })); s.scale.set(2.6, 0.73, 1); return s;
}
PROYECTOS.forEach(p => {
  const piso = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({ color: p.color, transparent: true, opacity: 0.45, depthWrite: false }));
  piso.rotation.x = -Math.PI / 2; piso.position.set(p.x0 + 2, M.SUELO + 0.02, p.z0 + 2); scene.add(piso);
  const borde = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(4, 0.04, 4)), new THREE.LineBasicMaterial({ color: p.color }));
  borde.position.copy(piso.position); scene.add(borde);
  const l = letrero(p.nombre + ' +' + p.bono, p.color); l.position.set(p.x0 + 2, M.SUELO + 4.2, p.z0 + 2); scene.add(l);
});
const marco = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)), new THREE.LineBasicMaterial({ color: 0x1b2540 }));
marco.visible = false; scene.add(marco);

/* ══════════ Jugador ══════════ */
const pos = new THREE.Vector3(...st.pos), vel = new THREE.Vector3();
let yaw = st.yaw, pitch = st.pitch, enSuelo = false;
const R = 0.3, ALTO = 1.7, OJO = 1.55;
function choca(px, py, pz) {
  if (px - R < 0 || px + R > M.W || pz - R < 0 || pz + R > M.D) return true;
  for (let x = Math.floor(px - R); x <= Math.floor(px + R - 1e-6); x++)
    for (let y = Math.floor(py); y <= Math.floor(py + ALTO - 1e-6); y++)
      for (let z = Math.floor(pz - R); z <= Math.floor(pz + R - 1e-6); z++)
        if (M.solido(M.get(x, y, z))) return true;
  return false;
}
/* Si al reanudar quedó dentro de un bloque, subirlo */
while (choca(pos.x, pos.y, pos.z) && pos.y < M.H) pos.y += 1;

const teclas = new Set();
const joy = { x: 0, y: 0 }; let saltoTactil = false;
function moverJugador(dt) {
  let f = 0, s = 0;
  if (teclas.has('KeyW') || teclas.has('ArrowUp')) f += 1;
  if (teclas.has('KeyS') || teclas.has('ArrowDown')) f -= 1;
  if (teclas.has('KeyD')) s += 1;
  if (teclas.has('KeyA')) s -= 1;
  /* Girar: flechas izquierda/derecha y Q/E; en celular, la palanca hacia los lados también gira */
  let giro = 0;
  if (teclas.has('ArrowLeft') || teclas.has('KeyQ')) giro += 1;
  if (teclas.has('ArrowRight') || teclas.has('KeyE')) giro -= 1;
  giro -= joy.x;
  yaw += giro * 2.6 * dt;
  f += -joy.y;
  const len = Math.hypot(f, s); if (len > 1) { f /= len; s /= len; }
  const vmax = 4.4, sn = Math.sin(yaw), cs = Math.cos(yaw);
  vel.x = (-sn * f + cs * s) * vmax; vel.z = (-cs * f - sn * s) * vmax;
  const enAgua = pos.y < M.AGUA + 0.7;
  vel.y -= (enAgua ? 9 : 26) * dt; if (enAgua) vel.y = Math.max(vel.y, -3);
  if ((teclas.has('Space') || saltoTactil) && (enSuelo || enAgua)) vel.y = enAgua ? 4.2 : 8.2;
  const nx = pos.x + vel.x * dt; if (!choca(nx, pos.y, pos.z)) pos.x = nx;
  const nz = pos.z + vel.z * dt; if (!choca(pos.x, pos.y, nz)) pos.z = nz;
  const ny = pos.y + vel.y * dt;
  enSuelo = false;
  if (!choca(pos.x, ny, pos.z)) pos.y = ny; else { if (vel.y < 0) { enSuelo = true; pos.y = Math.floor(pos.y + 0.001); } vel.y = 0; }
  if (pos.y < 0.5) { pos.set(C + 0.5, M.SUELO + 0.01, C + 0.5); vel.set(0, 0, 0); }
}
function camara() { camera.position.set(pos.x, pos.y + OJO, pos.z); camera.rotation.set(pitch, yaw, 0); }

/* ══════════ Romper y poner ══════════ */
const dir = new THREE.Vector3();
function mira() { camera.getWorldDirection(dir); return M.apuntar(camera.position, dir, 5.5); }
const dentroJugador = (x, y, z) => x + 1 > pos.x - R && x < pos.x + R && z + 1 > pos.z - R && z < pos.z + R && y + 1 > pos.y && y < pos.y + ALTO;
function romper() {
  const h = mira(); if (!h || h.y === 0) return;
  const t = M.get(h.x, h.y, h.z), k = h.x + ',' + h.y + ',' + h.z;
  if (st.bloques[k]) { st.inv[st.bloques[k]]++; delete st.bloques[k]; }
  else { st.quitados.push(k); const m = RECOLECTA[t]; if (m) { st.inv[m]++; avisar('+1 ' + MATS[m].nombre.toLowerCase()); } }
  M.set(h.x, h.y, h.z, M.B.AIRE); M.actualizarEn(scene, h.x, h.z); actualizarHud(); guardar();
}
function poner() {
  const h = mira(); if (!h || !h.prev) return;
  const [x, y, z] = h.prev;
  if (!M.dentro(x, y, z) || dentroJugador(x, y, z)) return;
  if ((st.inv[matSel] || 0) <= 0) { avisar('No te queda ' + MATS[matSel].nombre.toLowerCase() + '. Rompe troncos o rocas, o elige otro material.'); return; }
  st.inv[matSel]--; st.bloques[x + ',' + y + ',' + z] = matSel;
  M.set(x, y, z, MATS[matSel].bloque); M.actualizarEn(scene, x, z); actualizarHud(); guardar();
}
const jugando = () => st.fase === 'construir' && !pausado;

/* Computador: clic para capturar el ratón; izq. rompe, der. pone; WASD, espacio, 1–4, Enter = LISTO */
canvas.addEventListener('mousedown', e => {
  if (TACTIL || !jugando()) return;
  if (document.pointerLockElement !== canvas) { canvas.requestPointerLock(); return; }
  if (e.button === 0) romper(); else if (e.button === 2) poner();
});
canvas.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('mousemove', e => {
  /* Mirar con el ratón capturado, o arrastrando con el botón presionado si el navegador no lo captura */
  if (!jugando() || TACTIL) return;
  if (document.pointerLockElement !== canvas && !(e.buttons && e.target === canvas)) return;
  yaw -= e.movementX * 0.0026; pitch = Math.max(-1.5, Math.min(1.5, pitch - e.movementY * 0.0026));
});
document.addEventListener('pointerlockchange', () => { $('ipAyuda').hidden = !!document.pointerLockElement || TACTIL || st.fase !== 'construir'; });
addEventListener('keydown', e => {
  if (!$('ipCapa').hidden || e.altKey || pausado || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(e.target.tagName)) return;
  if (/^Digit[1-4]$/.test(e.code)) { matSel = ORDEN[+e.code.slice(5) - 1]; actualizarHud(); return; }
  if (e.code === 'Enter' && st.fase === 'construir') { st.buildLeft = 0; return; }
  teclas.add(e.code); if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', e => teclas.delete(e.code));
addEventListener('blur', () => teclas.clear());
canvas.addEventListener('wheel', e => { if (!jugando()) return; const i = ORDEN.indexOf(matSel); matSel = ORDEN[(i + (e.deltaY > 0 ? 1 : 3)) % 4]; actualizarHud(); }, { passive: true });

/* Celular y tableta: palanca a la izquierda, arrastrar a la derecha para mirar, tocar para la acción */
const toques = new Map();
canvas.addEventListener('pointerdown', e => {
  if ((e.pointerType !== 'touch' && !TACTIL) || !jugando()) return;
  e.preventDefault();
  try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
  const izq = e.clientX < innerWidth * 0.4;
  toques.set(e.pointerId, { izq, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t: performance.now() });
  if (izq) { const j = $('ipJoy'); j.hidden = false; j.style.left = e.clientX + 'px'; j.style.top = e.clientY + 'px'; }
});
canvas.addEventListener('pointermove', e => {
  const t = toques.get(e.pointerId); if (!t) return;
  if (t.izq) { const dx = e.clientX - t.x0, dy = e.clientY - t.y0, l = Math.max(45, Math.hypot(dx, dy)); joy.x = dx / l; joy.y = dy / l; $('ipJoyK').style.transform = 'translate(' + joy.x * 34 + 'px,' + joy.y * 34 + 'px)'; }
  else { yaw -= (e.clientX - t.x) * 0.006; pitch = Math.max(-1.5, Math.min(1.5, pitch - (e.clientY - t.y) * 0.006)); }
  t.x = e.clientX; t.y = e.clientY;
});
const finToque = e => {
  const t = toques.get(e.pointerId); if (!t) return; toques.delete(e.pointerId);
  if (t.izq) { joy.x = joy.y = 0; $('ipJoy').hidden = true; $('ipJoyK').style.transform = ''; return; }
  if (Math.hypot(e.clientX - t.x0, e.clientY - t.y0) < 10 && performance.now() - t.t < 400 && jugando()) (modo === 'romper' ? romper : poner)();
};
canvas.addEventListener('pointerup', finToque); canvas.addEventListener('pointercancel', finToque);
$('ipSaltar').addEventListener('pointerdown', e => { e.preventDefault(); saltoTactil = true; });
['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => $('ipSaltar').addEventListener(ev, () => { saltoTactil = false; }));
function cambiarModo() { modo = modo === 'romper' ? 'poner' : 'romper'; $('ipModo').textContent = modo === 'romper' ? '⛏ ROMPER' : '✚ PONER'; $('ipModo').classList.toggle('quitar', modo === 'poner'); }
$('ipModo').addEventListener('click', cambiarModo);
document.body.classList.toggle('tactil', TACTIL);

/* ══════════ Valor de la isla y HUD ══════════ */
function evaluar() {
  const cnt = PROYECTOS.map(() => ({})); let bloques = 0;
  for (const [key, m] of Object.entries(st.bloques)) {
    bloques++; const [x, , z] = key.split(',').map(Number);
    PROYECTOS.forEach((p, n) => { if (x >= p.x0 && x < p.x0 + 4 && z >= p.z0 && z < p.z0 + 4) cnt[n][m] = (cnt[n][m] || 0) + 1; });
  }
  /* Solo cuenta lo que sirve a un proyecto (hasta su requisito) + el bono: romper y apilar rápido no da puntos. */
  let valor = 0;
  const estado = PROYECTOS.map((p, n) => {
    let ok = true;
    Object.entries(p.req).forEach(([m, q]) => { const c = cnt[n][m] || 0; valor += Math.min(c, q); if (c < q) ok = false; });
    if (ok) valor += p.bono; return { p, cnt: cnt[n], ok };
  });
  return { valor, bloques, estado };
}
const fmt = ms => { const t = Math.round(ms), m = Math.floor(t / 60000), s = Math.floor(t / 1000) % 60; return m + ':' + String(s).padStart(2, '0') + '.' + String(t % 1000).padStart(3, '0'); };
function actualizarHud() {
  const ev = evaluar();
  $('ipValor').textContent = ev.valor;
  $('ipRonda').textContent = Math.min(respondidas.size + (st.fase === 'pregunta' ? 1 : 0), sesion.preguntas.length) + ' / ' + sesion.preguntas.length;
  const proy = $('ipProy'); proy.textContent = '';
  ev.estado.forEach(({ p, cnt, ok }) => {
    const d = el('div', 'ip-p' + (ok ? ' ok' : '')); d.style.setProperty('--c', hex(p.color));
    d.append(el('b', null, (ok ? '✔ ' : '') + p.nombre + ' · +' + p.bono));
    d.append(el('div', 'ip-req', Object.entries(p.req).map(([m, q]) => MATS[m].nombre + ' ' + Math.min(cnt[m] || 0, q) + '/' + q).join(' · ')));
    proy.append(d);
  });
  const inv = $('ipInv'); inv.textContent = '';
  ORDEN.forEach((m, n) => {
    const b = el('button', 'ip-mat' + (m === matSel ? ' sel' : '') + (st.inv[m] ? '' : ' cero')); b.type = 'button';
    b.style.setProperty('--c', hex(MATS[m].color));
    b.append(el('i'), el('span', null, (TACTIL ? '' : (n + 1) + ' · ') + MATS[m].nombre), el('b', null, String(st.inv[m] || 0)));
    b.addEventListener('click', () => { matSel = m; if (TACTIL && modo === 'romper') cambiarModo(); actualizarHud(); });
    inv.append(b);
  });
  $('ipBar').classList.toggle('off', st.fase !== 'construir');
  $('ipAyuda').hidden = TACTIL || st.fase !== 'construir' || !!document.pointerLockElement;
  $('ipTactil').hidden = !TACTIL || st.fase !== 'construir';
}
function avisar(t) { let a = $('ev-toast'); if (!a) { a = el('div'); a.id = 'ev-toast'; document.body.append(a); } a.textContent = t; a.classList.add('show'); clearTimeout(avisar.h); avisar.h = setTimeout(() => a.classList.remove('show'), 1500); }

/* ══════════ Rondas: pregunta → lote → construir ══════════ */
const capa = $('ipCapa'), card = $('ipCard');
function abrir(...hijos) { if (document.pointerLockElement) document.exitPointerLock(); teclas.clear(); card.textContent = ''; card.append(...hijos); capa.hidden = false; actualizarHud(); }
function cerrar() { capa.hidden = true; }
function siguiente() {
  const p = sesion.preguntas.find(x => !respondidas.has(x.pos));
  if (!p) return finalizar();
  st.fase = 'pregunta'; st.qPos = p.pos; guardarPos(); guardar();
  const ops = el('div', 'ip-ops');
  const botones = p.options.map((o, i) => { const b = el('button', 'ip-op', 'ABCD'[i] + '.  ' + o); b.type = 'button'; b.addEventListener('click', () => responder(p, i, botones)); ops.append(b); return b; });
  abrir(el('h2', null, 'PREGUNTA ' + (respondidas.size + 1) + ' DE ' + sesion.preguntas.length), el('p', 'ip-q', p.q), ops);
}
function responder(p, i, botones) {
  if (respondidas.has(p.pos)) return;
  const r = sesion.responder(p.pos, i);
  respondidas.add(p.pos); st.fase = 'lote'; st.loteOk = r.ok; guardar();
  botones.forEach((b, k) => { b.disabled = true; if (k === r.correctaIdx) b.classList.add('ok'); else if (k === i) b.classList.add('bad'); });
  card.append(el('p', 'ip-fb ' + (r.ok ? 'ok' : 'bad'), r.ok ? '¡Correcto! Elige tu lote de materiales.' : 'No era esa. La correcta es la ' + 'ABCD'[r.correctaIdx] + '.'));
  if (r.explicacion) card.append(el('p', 'ip-exp', r.explicacion.replace(/\*\*/g, '')));
  const fila = el('div', 'ev-row'), seguir = el('button', 'ev-btn azul', 'CONTINUAR ▸'); seguir.type = 'button';
  seguir.addEventListener('click', mostrarLote); fila.append(seguir); card.append(fila); seguir.focus();
}
function mostrarLote() {
  st.fase = 'lote';
  const tomar = lote => {
    Object.entries(lote).forEach(([m, n]) => { st.inv[m] = (st.inv[m] || 0) + n; });
    empezarConstruir();
    if (!TACTIL) canvas.requestPointerLock?.();   /* el clic en el lote ya captura el ratón */
  };
  if (st.loteOk) {
    const [a, b] = OFERTAS[(respondidas.size - 1) % OFERTAS.length];
    const lotes = el('div', 'ip-lotes');
    [a, b].forEach((l, n) => {
      const otro = n ? a : b, btn = el('button', 'ip-lote', 'LOTE ' + 'AB'[n] + ': ' + textoLote(l)); btn.type = 'button';
      btn.append(el('small', null, 'Costo de oportunidad: renuncias a ' + textoLote(otro)));
      btn.addEventListener('click', () => tomar(l)); lotes.append(btn);
    });
    abrir(el('h2', null, 'ELIGE UN LOTE'), el('p', 'ip-q', 'Solo puedes llevarte uno. ¿Cuál te acerca más a tus proyectos?'), lotes);
  } else {
    const fila = el('div', 'ev-row'), b = el('button', 'ev-btn azul', 'TOMAR Y CONSTRUIR ▸'); b.type = 'button';
    b.addEventListener('click', () => tomar(CONSUELO)); fila.append(b);
    abrir(el('h2', null, 'LOTE PEQUEÑO'), el('p', 'ip-q', 'Por la respuesta incorrecta solo recibes ' + textoLote(CONSUELO) + '.'), fila);
  }
}
function empezarConstruir(seguir) {
  if (!seguir) { st.fase = 'construir'; st.buildLeft = SEG; guardar(); }
  cerrar(); actualizarHud();
}
$('ipListo').addEventListener('click', () => { if (st.fase === 'construir') st.buildLeft = 0; });
$('ipAyuda').addEventListener('click', () => { if (jugando()) canvas.requestPointerLock(); });

let terminado = false;
async function finalizar() {
  if (terminado) return; terminado = true;
  st.fase = 'fin'; guardar(); cerrar(); if (document.pointerLockElement) document.exitPointerLock();
  const ev = evaluar();
  const res = await sesion.terminar({ metricas: { valor: ev.valor, timeMs: Math.round(st.tiempoMs) } });
  $('juego').hidden = true; renderer.setAnimationLoop(null);
  sesion.mostrarResumen($('final'), res);
  const big = $('final').querySelector('.ev-big');
  if (big) big.insertAdjacentElement('afterend', el('p', null, 'Valor de tu isla: ' + ev.valor + (ev.estado.some(x => x.ok) ? ' (proyectos completos: ' + ev.estado.filter(x => x.ok).map(x => x.p.nombre).join(', ') + ')' : '') + ' · Tiempo ' + fmt(st.tiempoMs)));
}
function guardarPos() { st.pos = [pos.x, pos.y, pos.z]; st.yaw = yaw; st.pitch = pitch; }

/* ══════════ Bucle ══════════ */
let ultimo = performance.now(), guardadoEn = 0;
renderer.setAnimationLoop(now => {
  const dt = Math.min(now - ultimo, 100); ultimo = now;
  const activo = !pausado && !document.hidden;
  if (activo && st.fase === 'construir') {
    st.tiempoMs += dt; st.buildLeft -= dt / 1000;
    const s = dt / 1000; for (let i = 0; i < 4; i++) moverJugador(s / 4);
    if (st.buildLeft <= 0) { st.buildLeft = 0; teclas.clear(); siguiente(); }
  } else if (activo && st.fase === 'lote') st.tiempoMs += dt;
  if (now - guardadoEn > 3000 && st.fase === 'construir') { guardadoEn = now; guardarPos(); guardar(); }
  camara();
  const h = st.fase === 'construir' ? mira() : null;
  marco.visible = !!h; if (h) marco.position.set(h.x + 0.5, h.y + 0.5, h.z + 0.5);
  $('ipReloj').textContent = fmt(st.tiempoMs);
  const b = $('ipBuild'); b.textContent = st.fase === 'construir' ? '⏱ ' + Math.ceil(st.buildLeft) + ' s' : ''; b.classList.toggle('low', st.fase === 'construir' && st.buildLeft < 6);
  renderer.render(scene, camera);
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) ultimo = performance.now(); else { teclas.clear(); guardarPos(); guardar(); } });

/* ══════════ Reanudar donde iba (mismo equipo) ══════════ */
actualizarHud();
if (st.fase === 'pregunta' && st.qPos != null && respondidas.has(st.qPos)) {
  st.fase = 'lote'; const a = sesion.respondidas.find(x => x.pos === st.qPos); st.loteOk = !!(a && a.ok);
}
if (st.fase === 'lote' && respondidas.size) mostrarLote();
else if (st.fase === 'construir') empezarConstruir(true);
else siguiente();
window.__isla = { st, evaluar, sesion, romper, poner, pos, teclas, M, girar(y, p) { yaw = y; pitch = p; }, get yaw() { return yaw; } };   /* solo para pruebas */
