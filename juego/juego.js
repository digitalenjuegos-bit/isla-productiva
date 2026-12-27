/* ══════════════════════════════════════════════════════════════════════════
   Isla Productiva — juego original de construcción con bloques, en primera persona.

   Cada ronda: una pregunta → si aciertas eliges UNO de dos lotes (el otro es tu costo
   de oportunidad; si fallas, lote pequeño) → tienes unos segundos para caminar por la
   isla, romper troncos y rocas para conseguir madera y piedra, y construir proyectos.
   Ladrillo y vidrio solo llegan en los lotes: son los bienes escasos.

   Valor de la isla = 1 punto por bloque puesto + bono de cada proyecto completo.
   Ranking: aciertos (ocultos), luego mayor valor, luego menor tiempo.
   ══════════════════════════════════════════════════════════════════════════ */
import { crearPortada } from './portada.js';
import { crearGlobos } from './globos.js';
import * as THREE from 'three';
import { crearVelocidad } from '../base/velocidad.js';
import { iniciarEvaluacion } from '../base/estudiante.js';
import { JUEGO, LS } from '../base/config.js';
import { podioEnJuego } from '../base/podio.js';
import { dormirOculto } from '../base/pulso.js';
import { entrarSala, salidaComun, avisoCerrada, vigilarCierre } from '../base/sala.js';
import { avisoTiempo } from '../base/candado.js';
import { avisoPlazo } from '../base/tareas.js';
import { tableroSala, tarjetaSala, textoFin, textoCerrada } from '../base/sala-hud.js';
import * as Store from '../base/store.js';
import * as L from '../base/logic.js';
import * as M from './mundo.js';
import * as P from './perfil.js';
import { crearConstructor, vitrina } from './avatar.js';
import { cargar } from './modelos3d.js';
import { armarEntorno } from './entorno.js';
import { crearAmbiente } from './ambiente.js';
import { crearMovimiento } from './movimiento.js';
import { crearCelebracion } from './celebrar.js';
import { sonar, alternarMudo, estaMudo } from './sonido.js';
import { oirSala, nivelSala, sonidoSala } from './musica.js';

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
let estabaEnPausa = false, pausado = false, mirando = false;   /* mirando: el podio está a la vista */
const TACTIL = matchMedia('(pointer: coarse)').matches;
const canvas = $('escena');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !TACTIL });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xbfe8ff); scene.fog = new THREE.Fog(0xbfe8ff, 26, 60);
const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 160);
camera.rotation.order = 'YXZ';
scene.add(new THREE.HemisphereLight(0xffffff, 0x9fb488, 1.5));
const sol = new THREE.DirectionalLight(0xfff6e4, 1.75); sol.position.set(20, 40, 10); scene.add(sol);
const agua = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshLambertMaterial({ color: 0x4fb0e6, transparent: true, opacity: 0.82 }));
agua.rotation.x = -Math.PI / 2; agua.position.set(M.W / 2, M.AGUA + 0.85, M.D / 2); scene.add(agua);
M.generar();
M.construirTodo(scene);
const entorno = armarEntorno({ scene, camera, renderer, sol, C });   /* nubes, islotes, velero, maquetas y sombras */
const ambiente = crearAmbiente({ scene, camera, renderer, agua, sol, C, SUELO: M.SUELO });   /* hora del día, mar, hojas y aves: solo se ve */
const reconstruir = () => { M.construirTodo(scene); entorno.sombras(); };
function ajustarTamano() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', ajustarTamano); ajustarTamano();

/* ══════════ Ajustes del jugador (en este equipo) y calidad gráfica ══════════ */
const AJ = Object.assign({ sens: 1, fov: 70, calidad: 'auto', atras: false }, (() => { try { return JSON.parse(localStorage.getItem(LS + 'ajustes') || '{}'); } catch (e) { return {}; } })());
const guardarAjustes = () => { try { localStorage.setItem(LS + 'ajustes', JSON.stringify(AJ)); } catch (e) {} };
const NIVELES_CAL = { baja: { px: 0.7, cerca: 16, lejos: 38 }, media: { px: 1, cerca: 22, lejos: 50 }, alta: { px: Math.min(window.devicePixelRatio || 1, 1.25), cerca: 26, lejos: 60 } };
let calidadAuto = TACTIL ? 'media' : 'alta', enJuego = false;
function aplicarCalidad() {
  const c = NIVELES_CAL[AJ.calidad === 'auto' ? calidadAuto : AJ.calidad];
  renderer.setPixelRatio(c.px); ajustarTamano();
  if (enJuego) { scene.fog.near = c.cerca; scene.fog.far = c.lejos; camera.far = c.lejos + 8; }
  camera.fov = AJ.fov; camera.updateProjectionMatrix();
  const q = AJ.calidad === 'auto' ? calidadAuto : AJ.calidad;
  entorno.calidad(q); if (M.usarModelos(q === 'baja' ? 1 : 2)) reconstruir();
}
/* Los modelos llegan después: mientras tanto (o si fallan) se ven los bloques planos */
const conMundo = cargar('mundo'); conMundo.then(ok => { if (ok) { entorno.poner(); aplicarCalidad(); } });
const conPersonaje = cargar('personaje');
/* Calidad automática: si el equipo no llega a ~28 cuadros por segundo, baja un nivel (nunca sube sola) */
const medidor = { t0: 0, cuadros: 0 };
function medirRendimiento(now) {
  if (AJ.calidad !== 'auto' || calidadAuto === 'baja' || !enJuego || document.hidden || pausado || !$('ipCapa').hidden) { medidor.t0 = 0; return; }
  if (!medidor.t0) { medidor.t0 = now; medidor.cuadros = 0; return; }   /* primera ventana: empieza ahora, no al cargar la página */
  medidor.cuadros++;
  if (now - medidor.t0 > 2500) {
    const fps = medidor.cuadros * 1000 / (now - medidor.t0);
    if (fps < 28) { calidadAuto = calidadAuto === 'alta' ? 'media' : 'baja'; aplicarCalidad(); }
    medidor.t0 = now; medidor.cuadros = 0;
  }
}

/* ══════════ Portada: la isla gira despacio detrás del menú ══════════ */
document.body.classList.add('en-portada'); const CENTRO_ISLA = new THREE.Vector3(C, M.SUELO, C);
let obra = null; Promise.all([conPersonaje, conMundo]).then(() => { if (!enJuego) obra = crearPortada(scene, C, M.SUELO); });
$('juego').hidden = false;
scene.fog.near = 60; scene.fog.far = 140;
const globos = crearGlobos(scene, [[0, 17, 25, 2.3, '#f2574a', '#fff3df', '$'], [1.6, 21, 24, 1.9, '#2f8fd8', '#ffd23f', ''], [3.1, 16, 27, 2.4, '#2fa86a', '#fff3df', '$'], [4.7, 20, 24, 2.1, '#ff9a2e', '#7b4fd0', '']].map(([a, y, r, tam, c1, c2, letra]) => ({ x: C + Math.cos(a) * r, y: M.SUELO + y - 8, z: C + Math.sin(a) * r, tam, colores: [c1, c2], letra }))), calma = matchMedia('(prefers-reduced-motion: reduce)').matches;
renderer.setAnimationLoop(now => {
  const w = innerWidth, h = innerHeight, ancha = w > h * 1.15, a = calma ? 0 : Math.sin(now / 5200) * 0.16, r = 9, fv = ancha ? 54 : 80;   /* la cámara no sale del claro: más lejos quedaría dentro de los árboles */
  if (camera.fov !== fv) { camera.fov = fv; camera.updateProjectionMatrix(); }
  camera.position.set(C + Math.sin(a) * r, M.SUELO + 3.7, C + Math.cos(a) * r); camera.lookAt(C, M.SUELO + 2.1, C);
  if (ancha) camera.setViewOffset(w, h, -w * 0.215, 0, w, h); else camera.setViewOffset(w, h, 0, -h * 0.29, w, h);   /* la obra queda en el hueco que deja el menú */
  if (obra) obra.mover(now / 1000);
  if (!calma) globos.mover(now / 1000, camera); entorno.mover(now, true); ambiente.mover(1 / 60, 0, 1, CENTRO_ISLA);
  renderer.render(scene, camera);
});
$('ipComo').addEventListener('click', () => { $('ipComoCapa').hidden = false; });
$('ipComoCerrar').addEventListener('click', () => { $('ipComoCapa').hidden = true; });
$('ipComoCapa').addEventListener('click', e => { if (e.target === $('ipComoCapa')) $('ipComoCapa').hidden = true; });

/* ══════════ Inicio (la base) ══════════ */
const sesion = await iniciarEvaluacion({
  raiz: $('inicio'),
  reglasExtra: 'Cada respuesta correcta te deja elegir <b>uno</b> de dos lotes (el otro es tu costo de oportunidad). Luego caminas por la isla: rompe troncos y rocas para conseguir madera y piedra, y construye. Ladrillo y vidrio solo llegan en los lotes.',
  alAbrirDocente: () => { estabaEnPausa = pausado; pausado = true; if (document.pointerLockElement) document.exitPointerLock(); },
  alCerrarDocente: () => { pausado = estabaEnPausa; }
});
/* Sala en línea: si el docente abrió una, aquí se espera la salida. null = partida normal, como siempre */
const perfil = await P.cargar(sesion.estudiante, sesion.prueba);   /* antes de la sala: su apariencia sale en el podio */
if (!sesion.tarea) oirSala({ ada: sesion.examen.codigo, curso: sesion.estudiante.curso, prueba: sesion.prueba }).catch(() => {});   /* música de la sala: nunca frena la entrada */
const sala = sesion.tarea ? null : await entrarSala({ sesion, personaje: perfil.apariencia });
if (sala && sala.salida) await salidaComun(sala, x => (x === 'ya' ? sonar.lote : sonar.reloj)());
globos.quitar(); if (obra) obra.quitar(); obra = null; $('portada').hidden = true; $('ipComoCapa').hidden = true; camera.clearViewOffset();
document.body.classList.remove('en-portada');
enJuego = true; aplicarCalidad();
camera.rotation.order = 'YXZ';

const SEG = Number(sesion.ajustes.segundosConstruccion) || 30;
const ESCALA = Math.max(1, Math.round(sesion.preguntas.length / 6));
PROYECTOS.forEach(p => { Object.keys(p.req).forEach(m => { p.req[m] *= ESCALA; }); p.bono *= ESCALA; });
const respondidas = new Set(sesion.respondidas.map(a => a.pos));
const st = Object.assign({ fase: 'pregunta', qPos: null, inv: { madera: 4, piedra: 0, ladrillo: 0, vidrio: 0 }, bloques: {}, quitados: [], tiempoMs: 0, buildLeft: 0, loteOk: false,
  pos: [C + 0.5, M.SUELO + 0.01, C + 0.5], yaw: 0, pitch: -0.25 }, sesion.estadoGuardado || {});
let terminado = false, cerrada = false;   /* cerrada: el docente cerró la sala */
const guardar = () => { if (!terminado) sesion.guardarEstado(st); };
const ritmo = crearVelocidad({ sesion, st, guardar });   /* solo para el ranking, nunca para la nota */
let matSel = 'madera', modo = 'romper';

/* Perfil del constructor (experiencia y apariencia, de una ADA a otra) */
let fig = crearConstructor(P.apariencia(perfil.apariencia)); fig.grupo.visible = false; scene.add(fig.grupo);
conPersonaje.then(ok => { if (!ok) return; scene.remove(fig.grupo); fig = crearConstructor(P.apariencia(perfil.apariencia)); fig.grupo.visible = false; scene.add(fig.grupo); });
/* Efectos de movimiento: solo dibujan (ver movimiento.js) */
const movi = crearMovimiento({ scene, camera, renderer, sueloEn: p => M.get(Math.floor(p.x), Math.floor(p.y - 0.3), Math.floor(p.z)), colores: t => (M.COL[t] || [0xc9b28a])[0] });
const vestirMovi = () => movi.vestir(fig, P.apariencia(perfil.apariencia).c.cuerpo); vestirMovi(); conPersonaje.then(ok => { if (ok) vestirMovi(); });
let tercera = !!st.tercera;

/* Lo que el estudiante ya cambió en este equipo (al reanudar) */
if (st.quitados.length || Object.keys(st.bloques).length) {
  st.quitados.forEach(k => { const [x, y, z] = k.split(',').map(Number); M.set(x, y, z, M.B.AIRE); });
  Object.entries(st.bloques).forEach(([k, m]) => { const [x, y, z] = k.split(',').map(Number); M.set(x, y, z, MATS[m].bloque); });
  reconstruir();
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
entorno.proyectos(PROYECTOS);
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
const atras = new THREE.Vector3();
/* Punto de giro de la vista desde atrás: sobre la cabeza, o a la altura de los ojos si arriba hay hojas o techo */
const pivoteY = () => M.solido(M.get(Math.floor(pos.x), Math.floor(pos.y + OJO + 0.5), Math.floor(pos.z))) ? pos.y + OJO : pos.y + OJO + 0.5;
function camara(dt) {
  fig.grupo.visible = tercera; entorno.sombraDe(tercera ? pos : null);
  if (!tercera) { camera.position.set(pos.x, pos.y + OJO, pos.z); camera.rotation.set(pitch, yaw, 0); return; }
  /* Vista desde atrás: la cámara sigue al constructor a 3,6 bloques */
  camera.rotation.set(pitch, yaw, 0); camera.getWorldDirection(atras);
  /* Acercar la cámara si detrás hay un árbol, una roca o el suelo */
  const hx = pos.x, hy = pivoteY(), hz = pos.z; let d = 0.3;
  while (d < 3.6 && !M.solido(M.get(Math.floor(hx - atras.x * (d + 0.25)), Math.floor(hy - atras.y * (d + 0.25)), Math.floor(hz - atras.z * (d + 0.25))))) d += 0.1;
  camera.position.set(hx - atras.x * d, hy - atras.y * d, hz - atras.z * d);
  fig.grupo.position.copy(pos); fig.grupo.rotation.y = yaw; fig.animar(dt || 0, Math.hypot(vel.x, vel.z));
}
function cambiarVista() { tercera = !tercera; st.tercera = tercera; $('ipVista').textContent = tercera ? '👁 1.ª PERSONA' : '👁 VER CONSTRUCTOR'; }

/* ══════════ Romper y poner ══════════ */
const dir = new THREE.Vector3();
const cabeza = new THREE.Vector3();
function mira() {
  camera.getWorldDirection(dir);
  /* En vista desde atrás el rayo sale del constructor (sobre la línea de la mira), no de la cámara */
  if (tercera) { cabeza.set(pos.x, pivoteY(), pos.z); return M.apuntar(cabeza, dir, 6); }
  return M.apuntar(camera.position, dir, 5.5);
}

/* ══════════ Partículas: polvo al romper, fuegos al completar un proyecto ══════════ */
const cubito = new THREE.BoxGeometry(0.14, 0.14, 0.14), mats = new Map(), vivos = [];
const matDe = c => { if (!mats.has(c)) mats.set(c, new THREE.MeshBasicMaterial({ color: c, transparent: true })); return mats.get(c); };
function particulas(x, y, z, color, n, { rapidez = 3, vida = 0.7, grav = 14, arriba = 2.5 } = {}) {
  for (let i = 0; i < n && vivos.length < 260; i++) {
    const m = new THREE.Mesh(cubito, matDe(color)); m.position.set(x, y, z);
    const a = Math.random() * Math.PI * 2, e = Math.random() * 0.9 + 0.1;
    vivos.push({ m, v: new THREE.Vector3(Math.cos(a) * rapidez * e, arriba + Math.random() * rapidez, Math.sin(a) * rapidez * e), vida, t: 0, grav, encoge: false });
    scene.add(m);
  }
}
function fantasma(x, y, z, color, copia) {   /* el bloque se encoge antes de desaparecer */
  if (copia) { copia.position.set(x + 0.5, y + 0.5, z + 0.5); scene.add(copia); vivos.push({ m: copia, v: new THREE.Vector3(), vida: 0.18, t: 0, grav: 0, encoge: true }); return; }
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color, transparent: true }));
  m.position.set(x + 0.5, y + 0.5, z + 0.5); scene.add(m);
  vivos.push({ m, v: new THREE.Vector3(), vida: 0.18, t: 0, grav: 0, encoge: true });
}
function moverParticulas(dt) {
  for (let i = vivos.length - 1; i >= 0; i--) {
    const p = vivos[i]; p.t += dt;
    if (p.encoge) { const k = Math.max(0.01, 1 - p.t / p.vida); p.m.scale.setScalar(k); if (p.m.material) p.m.material.opacity = k; }
    else { p.v.y -= p.grav * dt; p.m.position.addScaledVector(p.v, dt); p.m.rotation.x += dt * 6; p.m.rotation.y += dt * 5; }
    if (p.t >= p.vida) { scene.remove(p.m); if (p.encoge && p.m.geometry) { p.m.geometry.dispose(); p.m.material.dispose(); } vivos.splice(i, 1); }
  }
}
const FUEGOS = [0xff5a5f, 0xffd23f, 0x3fd0c9, 0x9b7bff, 0x7ee36b];
function celebrar(p) {
  sonar.proyecto(); entorno.completar(p.nombre);
  const cx = p.x0 + 2, cz = p.z0 + 2; movi.fiesta(cx, M.SUELO + 1, cz, p.color);
  for (let k = 0; k < 4; k++) setTimeout(() => particulas(cx + (Math.random() - 0.5) * 3, M.SUELO + 5 + Math.random() * 2, cz + (Math.random() - 0.5) * 3, FUEGOS[(k + p.bono) % FUEGOS.length], 34, { rapidez: 5, vida: 1.3, grav: 4, arriba: 1 }), k * 220);
  const f = $('ipFiesta'); f.textContent = '¡' + p.nombre + ' completa! +' + p.bono; f.style.setProperty('--c', hex(p.color));
  f.classList.remove('show'); void f.offsetWidth; f.classList.add('show');
}
function revisarProyectos() {
  st.celebrados = st.celebrados || [];
  evaluar().estado.forEach(({ p, ok }) => { if (ok && !st.celebrados.includes(p.nombre)) { st.celebrados.push(p.nombre); celebrar(p); } });
}
const dentroJugador = (x, y, z) => x + 1 > pos.x - R && x < pos.x + R && z + 1 > pos.z - R && z < pos.z + R && y + 1 > pos.y && y < pos.y + ALTO;
function romper() {
  const h = mira(); if (!h || h.y === 0) return;
  const t = M.get(h.x, h.y, h.z), k = h.x + ',' + h.y + ',' + h.z, color = (M.COL[t] || [0x999999, 0x999999])[1];
  movi.golpe('romper'); sonar.romper(t === M.B.ROCA || t === M.B.PIEDRA || t === M.B.LADRILLO || t === M.B.VIDRIO);
  const paso = { tipo: 'romper', x: h.x, y: h.y, z: h.z, t, puesto: st.bloques[k] || null, gano: null };
  if (st.bloques[k]) { st.inv[st.bloques[k]]++; delete st.bloques[k]; }
  else { st.quitados.push(k); const m = RECOLECTA[t]; if (m) { st.inv[m]++; paso.gano = m; avisar('+1 ' + MATS[m].nombre.toLowerCase()); sonar.recolectar(); } }
  recordar(paso);
  const copia = M.copiaModelo(t, h.x, h.y, h.z);
  M.set(h.x, h.y, h.z, M.B.AIRE); M.actualizarEn(scene, h.x, h.z); entorno.sombras();
  movi.impacto(h.x + 0.5, h.y + 0.5, h.z + 0.5, color, t === M.B.ROCA || t === M.B.PIEDRA || t === M.B.LADRILLO || t === M.B.VIDRIO); fantasma(h.x, h.y, h.z, color, copia); particulas(h.x + 0.5, h.y + 0.5, h.z + 0.5, color, 12);
  actualizarHud(); guardar();
}
function poner() {
  const h = mira(); if (!h || !h.prev) return;
  const [x, y, z] = h.prev;
  if (!M.dentro(x, y, z) || dentroJugador(x, y, z)) return;
  if ((st.inv[matSel] || 0) <= 0) { sonar.nada(); avisar('No te queda ' + MATS[matSel].nombre.toLowerCase() + '. Rompe troncos o rocas, o elige otro material.'); return; }
  st.inv[matSel]--; st.bloques[x + ',' + y + ',' + z] = matSel; recordar({ tipo: 'poner', x, y, z, m: matSel });
  M.set(x, y, z, MATS[matSel].bloque); M.actualizarEn(scene, x, z); entorno.sombras(); sonar.poner();
  if (st.fase === 'construir') avisoCosto(matSel, x, z);
  movi.golpe('poner'); movi.bloque(x, y, z, M.copiaModelo(MATS[matSel].bloque, x, y, z), MATS[matSel].color);
  actualizarHud(); revisarProyectos(); guardar();
}
/* ══════════ Deshacer (últimas 30 acciones de esta partida) ══════════ */
const hist = [];
function recordar(p) { hist.push(p); if (hist.length > 30) hist.shift(); }
function deshacer() {
  const p = hist.pop(); if (!p) { avisar('No hay nada que deshacer.'); return; }
  const k = p.x + ',' + p.y + ',' + p.z;
  if (p.tipo === 'poner') {
    if (st.bloques[k] !== p.m) { actualizarHud(); return; }
    delete st.bloques[k]; st.inv[p.m]++; M.set(p.x, p.y, p.z, M.B.AIRE);
  } else {
    if (M.get(p.x, p.y, p.z) !== M.B.AIRE || dentroJugador(p.x, p.y, p.z)) { hist.push(p); avisar('Muévete un poco: estás donde iba el bloque.'); return; }
    if (p.puesto) { if (!st.inv[p.puesto]) { avisar('Ya usaste ese material; no se puede deshacer.'); return; } st.inv[p.puesto]--; st.bloques[k] = p.puesto; }
    else {
      if (p.gano) { if (!st.inv[p.gano]) { avisar('Ya usaste esa ' + MATS[p.gano].nombre.toLowerCase() + '; no se puede deshacer.'); return; } st.inv[p.gano]--; }
      const i = st.quitados.lastIndexOf(k); if (i >= 0) st.quitados.splice(i, 1);
    }
    M.set(p.x, p.y, p.z, p.t);
  }
  M.actualizarEn(scene, p.x, p.z); entorno.sombras(); sonar.poner(); actualizarHud(); guardar();
}
/* Aviso de costo de oportunidad al usar un bien escaso */
const art = n => (n === 'Escuela' || n === 'Granja') ? 'la ' : 'el ';
function avisoCosto(m, x, z) {
  if (m !== 'ladrillo' && m !== 'vidrio') return;
  const nombre = MATS[m].nombre.toLowerCase(), ev = evaluar();
  const aqui = PROYECTOS.find(p => x >= p.x0 && x < p.x0 + 4 && z >= p.z0 && z < p.z0 + 4);
  if (!aqui) { avisar('Fuera de los proyectos: este ' + nombre + ' no suma valor.'); return; }
  if (!aqui.req[m]) { avisar(art(aqui.nombre).replace(/^./, c => c.toUpperCase()) + aqui.nombre + ' no usa ' + nombre + ': este bloque no suma.'); return; }
  const otro = ev.estado.find(e => e.p !== aqui && e.p.req[m] && !e.ok);
  if (otro) avisar('Costo de oportunidad: este ' + nombre + ' ya no podrá ir ' + (art(otro.p.nombre) === 'la ' ? 'a la ' : 'al ') + otro.p.nombre + '.');
}
const enIsla = () => st.fase === 'construir' || st.fase === 'libre';
const jugando = () => enIsla() && !pausado && !mirando && !cerrada;

/* Computador: clic para capturar el ratón; izq. rompe, der. pone; WASD, espacio, 1–4, Enter = LISTO */
canvas.addEventListener('mousedown', e => {
  if (TACTIL || !jugando()) return;
  if (document.pointerLockElement !== canvas) { canvas.requestPointerLock(); return; }
  if (e.button === 0) romper(); else if (e.button === 2) poner();
  mantener = { accion: e.button === 0 ? romper : e.button === 2 ? poner : null, desde: performance.now(), ultimo: performance.now() };
});
addEventListener('mouseup', () => { mantener = null; });
let mantener = null;   /* botón presionado: repite la acción (poner o romper en línea) */
function repetirMantenido(now) {
  if (mantener && mantener.accion && jugando() && now - mantener.desde > 320 && now - mantener.ultimo > 170) { mantener.ultimo = now; mantener.accion(); }
  toques.forEach(t => { if (!t.izq && jugando() && Math.hypot(t.x - t.x0, t.y - t.y0) < 10 && now - t.t > 380 && now - (t.rep || 0) > 200) { t.rep = now; (modo === 'romper' ? romper : poner)(); } });
}
canvas.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('mousemove', e => {
  /* Mirar con el ratón capturado, o arrastrando con el botón presionado si el navegador no lo captura */
  if (!jugando() || TACTIL) return;
  if (document.pointerLockElement !== canvas && !(e.buttons && e.target === canvas)) return;
  const k = 0.0026 * AJ.sens; yaw -= e.movementX * k; pitch = Math.max(-1.5, Math.min(1.5, pitch - e.movementY * k));
});
document.addEventListener('pointerlockchange', () => { $('ipAyuda').hidden = !!document.pointerLockElement || TACTIL || !enIsla(); });
addEventListener('keydown', e => {
  if (cerrada || !$('ipCapa').hidden || e.altKey || pausado || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(e.target.tagName)) return;
  if (/^Digit[1-4]$/.test(e.code)) { matSel = ORDEN[+e.code.slice(5) - 1]; actualizarHud(); return; }
  if (e.code === 'Enter' && st.fase === 'construir') { st.buildLeft = 0; return; }
  if (e.code === 'KeyV' && enIsla()) { cambiarVista(); return; }
  if ((e.code === 'KeyZ' || e.code === 'Backspace') && jugando()) { deshacer(); e.preventDefault(); return; }
  if (e.code === 'KeyM') { $('ipMudo').click(); return; }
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
  else { const k = 0.006 * AJ.sens; yaw -= (e.clientX - t.x) * k; pitch = Math.max(-1.5, Math.min(1.5, pitch - (e.clientY - t.y) * k)); }
  t.x = e.clientX; t.y = e.clientY;
});
const finToque = e => {
  const t = toques.get(e.pointerId); if (!t) return; toques.delete(e.pointerId);
  if (t.izq) { joy.x = joy.y = 0; $('ipJoy').hidden = true; $('ipJoyK').style.transform = ''; return; }
  if (!t.rep && Math.hypot(e.clientX - t.x0, e.clientY - t.y0) < 10 && performance.now() - t.t < 400 && jugando()) (modo === 'romper' ? romper : poner)();
};
canvas.addEventListener('pointerup', finToque); canvas.addEventListener('pointercancel', finToque);
$('ipSaltar').addEventListener('pointerdown', e => { e.preventDefault(); saltoTactil = true; });
['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => $('ipSaltar').addEventListener(ev, () => { saltoTactil = false; }));
function cambiarModo() { modo = modo === 'romper' ? 'poner' : 'romper'; $('ipModo').textContent = modo === 'romper' ? '⛏ ROMPER' : '✚ PONER'; $('ipModo').classList.toggle('quitar', modo === 'poner'); }
$('ipModo').addEventListener('click', cambiarModo);
$('ipVista').addEventListener('click', cambiarVista);
$('ipMudo').textContent = estaMudo() ? '🔇' : '🔊';
$('ipMudo').addEventListener('click', () => { $('ipMudo').textContent = alternarMudo() ? '🔇' : '🔊'; });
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
  $('ipNivel').textContent = P.nivelDe(perfil.xp).n;
  $('ipRonda').textContent = st.fase === 'libre' ? 'LIBRE' : Math.min(respondidas.size + (st.fase === 'pregunta' ? 1 : 0), sesion.preguntas.length) + ' / ' + sesion.preguntas.length;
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
    if (!TACTIL) b.append(el('em', null, String(n + 1)));
    const ico = el('i'); ico.style.backgroundImage = 'url(juego/modelos/ic-' + m + '.png)';
    b.append(ico, el('b', null, String(st.inv[m] || 0)), el('span', null, MATS[m].nombre));
    b.title = MATS[m].nombre;
    b.addEventListener('click', () => { matSel = m; if (TACTIL && modo === 'romper') cambiarModo(); actualizarHud(); });
    inv.append(b);
  });
  $('ipBar').classList.toggle('off', !enIsla());
  $('ipAyuda').hidden = TACTIL || !enIsla() || !!document.pointerLockElement;
  $('ipTactil').hidden = !TACTIL || !enIsla();
  $('ipDeshacer').disabled = !hist.length;
}
function avisar(t, ms = 1500) { let a = $('ev-toast'); if (!a) { a = el('div'); a.id = 'ev-toast'; document.body.append(a); } a.textContent = t; a.classList.add('show'); clearTimeout(avisar.h); avisar.h = setTimeout(() => a.classList.remove('show'), ms); }

/* ══════════ Rondas: pregunta → lote → construir ══════════ */
const capa = $('ipCapa'), card = $('ipCard');
const celebra = crearCelebracion({ figura: () => './juego/podio/' + (JUEGO.sala.podio.figuras.includes(perfil.apariencia) ? perfil.apariencia : 'overol') + '.webp' });   /* solo visual */
new Image().src = './juego/podio/' + (JUEGO.sala.podio.figuras.includes(perfil.apariencia) ? perfil.apariencia : 'overol') + '.webp';
function abrir(...hijos) { if (document.pointerLockElement) document.exitPointerLock(); teclas.clear(); card.textContent = ''; card.append(...hijos); capa.hidden = false; actualizarHud(); }
function cerrar() { capa.hidden = true; }
function siguiente() {
  if (cerrada) return;
  const p = sesion.preguntas.find(x => !respondidas.has(x.pos));
  if (!p) return finalizar();
  st.fase = 'pregunta'; st.qPos = p.pos; guardarPos(); guardar();
  const ops = el('div', 'ip-ops');
  const botones = p.options.map((o, i) => { const b = el('button', 'ip-op'); b.append(el('b', 'ip-letra', 'ABCD'[i]), el('span', null, ' ' + o)); b.type = 'button'; b.addEventListener('click', () => responder(p, i, botones)); ops.append(b); return b; });
  abrir(ritmo.reloj(p.pos), el('h2', null, 'PREGUNTA ' + (respondidas.size + 1) + ' DE ' + sesion.preguntas.length), el('p', 'ip-q', p.q), ops);
}
function responder(p, i, botones) {
  if (cerrada || respondidas.has(p.pos)) return;
  const r = ritmo.contar(() => sesion.responder(p.pos, i));
  respondidas.add(p.pos); st.fase = 'lote'; st.loteOk = r.ok; guardar();
  (r.ok ? sonar.acierto : sonar.fallo)();
  botones.forEach((b, k) => { b.disabled = true; if (k === r.correctaIdx) b.classList.add('ok'); else if (k === i) b.classList.add('bad'); });
  r.ok ? celebra.acertar(botones[i], card) : celebra.fallar(botones[i], botones[r.correctaIdx]);
  card.append(el('p', 'ip-fb ' + (r.ok ? 'ok' : 'bad'), r.ok ? '¡Correcto! Elige tu lote de materiales.' : 'No era esa. La correcta es la ' + 'ABCD'[r.correctaIdx] + '.'));
  if (r.explicacion) card.append(el('p', 'ip-exp', r.explicacion.replace(/\*\*/g, '')));
  const fila = el('div', 'ev-row'), seguir = el('button', 'ev-btn azul', 'CONTINUAR ▸'); seguir.type = 'button';
  seguir.addEventListener('click', mostrarLote); fila.append(seguir); card.append(fila); seguir.focus();
}
function mostrarLote() {
  celebra.limpiar();
  if (cerrada) return;
  st.fase = 'lote';
  const tomar = (lote, dejo) => {
    Object.entries(lote).forEach(([m, n]) => { st.inv[m] = (st.inv[m] || 0) + n; st.recibido = st.recibido || {}; st.recibido[m] = (st.recibido[m] || 0) + n; });
    (st.decisiones = st.decisiones || []).push({ ronda: respondidas.size, tomo: textoLote(lote), dejo: dejo ? textoLote(dejo) : null });
    sonar.lote(); empezarConstruir();
    if (!TACTIL) canvas.requestPointerLock?.();   /* el clic en el lote ya captura el ratón */
  };
  if (st.loteOk) {
    const [a, b] = OFERTAS[(respondidas.size - 1) % OFERTAS.length];
    const lotes = el('div', 'ip-lotes');
    [a, b].forEach((l, n) => {
      const otro = n ? a : b, btn = el('button', 'ip-lote', 'LOTE ' + 'AB'[n] + ': ' + textoLote(l)); btn.type = 'button';
      const dib = el('div', 'ip-lote-dib'); Object.entries(l).forEach(([m, c]) => { for (let i = 0; i < c; i++) { const im = el('img'); im.src = 'juego/modelos/ic-' + m + '.png'; im.alt = ''; dib.append(im); } }); btn.prepend(dib);
      btn.append(el('small', null, 'Costo de oportunidad: renuncias a ' + textoLote(otro)));
      btn.addEventListener('click', () => tomar(l, otro)); lotes.append(btn);
    });
    abrir(el('h2', null, 'ELIGE UN LOTE'), el('p', 'ip-q', 'Solo puedes llevarte uno. ¿Cuál te acerca más a tus proyectos?'), lotes);
  } else {
    const fila = el('div', 'ev-row'), b = el('button', 'ev-btn azul', 'TOMAR Y CONSTRUIR ▸'); b.type = 'button';
    b.addEventListener('click', () => tomar(CONSUELO)); fila.append(b);
    abrir(el('h2', null, 'LOTE PEQUEÑO'), el('p', 'ip-q', 'Por la respuesta incorrecta solo recibes ' + textoLote(CONSUELO) + '.'), fila);
  }
}
function empezarConstruir(seguir) {
  if (cerrada) return;
  if (!seguir) { st.fase = 'construir'; st.buildLeft = SEG; guardar(); }
  cerrar(); actualizarHud();
}
$('ipListo').addEventListener('click', () => { if (st.fase === 'construir') st.buildLeft = 0; else if (st.fase === 'libre') salirLibre(); });
$('ipDeshacer').addEventListener('click', () => { if (jugando()) deshacer(); });
$('ipAyuda').addEventListener('click', () => { if (jugando()) canvas.requestPointerLock(); });

/* ══════════ Sala en línea ══════════ */
const tablero = sala ? tableroSala(sala, { alTerminar: s => { if (!terminado) avisar(textoFin(s), 7000); } }) : null;
/* El docente cerró la sala o se acabó el tiempo de clase (porHora): con todo respondido se registra la nota; si faltan
   preguntas, queda guardado sin nota. Al acabarse el tiempo también se cierra la isla libre. */
let sinLibre = false;
function cerrarPartida(porHora) {
  if (tablero) tablero.quitar();
  if (porHora) { sinLibre = true; $('final').querySelector('.ip-libre-btn')?.remove(); if (st.fase === 'libre') { salirLibre(); avisar((sesion.tarea ? 'Terminó el plazo de la tarea.' : 'Terminó el tiempo de juego de la clase.') + ' Tu nota ya está registrada.', 6000); } }
  if (terminado || cerrada) return;
  $('ipAjCapa').hidden = true;
  if (respondidas.size >= sesion.preguntas.length) { finalizar(); return; }
  ritmo.interrumpir(); guardarPos(); guardar(); cerrada = true; cerrar(); teclas.clear(); mantener = null;
  if (document.pointerLockElement) document.exitPointerLock();
  renderer.setAnimationLoop(null);
  if (porHora && sesion.tarea) avisoPlazo(respondidas.size, sesion.preguntas.length); else if (porHora) avisoTiempo(respondidas.size, sesion.preguntas.length); else { avisoCerrada(textoCerrada(respondidas.size, sesion.preguntas.length)); sesion.esperarNota(); }
}
function iniciarSala() {
  sesion.alCerrarse(() => cerrarPartida(true));
  if (!sala) return;
  sala.alCerrarse(() => cerrarPartida(false));
  sala.mover(() => ({ lugar: 0, dx: 0, dy: 0, puntos: evaluar().valor, prog: respondidas.size / sesion.preguntas.length, llegada: 0 }), dormirOculto);   /* el puesto y los compañeros se mantienen al día aunque la ventana no se vea */
  /* Podio en la pantalla del estudiante al terminar la competencia o cerrarse la sala */
  podioEnJuego({ sala, ada: sesion.examen.titulo || '', curso: sesion.estudiante.curso, vel: ritmo, jugando: () => !terminado && !cerrada, ocupado: () => !$('ipCapa').hidden,
    alAbrir() { mirando = true; teclas.clear(); mantener = null; if (document.pointerLockElement) document.exitPointerLock(); }, alCerrar() { mirando = false; ultimo = performance.now(); } });
}

async function finalizar() {
  if (terminado) return;
  st.fase = 'fin'; guardar(); terminado = true; cerrar(); if (document.pointerLockElement) document.exitPointerLock();
  const ev = evaluar(), salaTermina = sala ? sala.terminar() : null;   /* en paralelo: no demora ni condiciona la nota */
  /* Experiencia: el valor de la isla se suma al perfil del constructor */
  const antes = P.nivelDe(st.xpDada ? perfil.xp - ev.valor : perfil.xp);
  if (!st.xpDada) { perfil.xp += ev.valor; perfil.partidas = (perfil.partidas || 0) + 1; st.xpDada = true; sesion.guardarEstado(st); }   /* nunca se suma dos veces */
  const ahora = P.nivelDe(perfil.xp);
  P.guardar(sesion.estudiante, perfil, sesion.prueba);   /* antes de enviar la nota, por si se cierra la pestaña */
  const res = await sesion.terminar({ metricas: { ...ritmo.metrica(), valor: ev.valor, timeMs: Math.round(st.tiempoMs), nivel: ahora.n } });
  if (tablero) tablero.quitar();
  $('juego').hidden = true; renderer.setAnimationLoop(null);
  const proy = ev.estado.filter(x => x.ok).map(x => x.p.nombre);
  sesion.mostrarResumen($('final'), res, { titulo: proy.length ? '¡ISLA CONSTRUIDA!' : 'ISLA TERMINADA', subtitulo: proy.length ? 'Proyectos completos: ' + proy.join(', ') + '.' : 'Respondiste las preguntas y construiste tu isla.',
    datos: [[ev.valor, 'Valor de la isla'], ritmo.activa ? [ritmo.texto(), 'Tiempo de respuesta'] : [fmt(st.tiempoMs).split('.')[0], 'Tiempo'], [ahora.n, 'Nivel']], extras: [...(ritmo.activa ? [['Tiempo de respuesta (aciertos)', ritmo.texto()]] : []), ['Valor de la isla', ev.valor], ['Proyectos completos', proy.length ? proy.join(', ') : 'Ninguno'], ['Tiempo de juego', fmt(st.tiempoMs)], ['Nivel', ahora.n]] });
  if (res.guardado === 'ok') mostrarPuesto(res.fila);
  const libre = el('button', 'evf-btn amarillo ip-libre-btn', '🏝 SEGUIR CONSTRUYENDO (SIN NOTA)'); libre.type = 'button';
  libre.addEventListener('click', entrarLibre);
  if (!sinLibre) $('final').querySelector('#ev-home')?.insertAdjacentElement('beforebegin', libre);
  mostrarConstructor(ev.valor, antes, ahora);
  mostrarEconomia(ev);
  if (salaTermina) salaTermina.then(s => { const t = tarjetaSala(tablero.fin || s, sala); if (t) $('final').append(t); }).catch(() => {});
}

/* Tu puesto en el ranking de esta ADA (solo el propio; el ranking proyectado muestra el top 10) */
async function mostrarPuesto(fila) {
  try {
    const lista = L.rankRows(await Store.listResults(fila.exam_id), L.metricasDe(JUEGO.metricas, sesion.ajustes));
    const yo = lista.find(x => L.studentKeyOf(x.row) === L.studentKeyOf(fila));
    if (!yo) return;
    $('final').querySelector('.ev-save')?.insertAdjacentElement('afterend', el('p', 'ip-puesto', 'Tu puesto en esta ADA: ' + yo.pos + ' de ' + lista.length));
  } catch (e) {}
}

/* La economía de tu isla: lo que elegiste, a qué renunciaste y qué quedó sin terminar */
function mostrarEconomia(ev) {
  const t = el('div', 'ev-card ip-eco');
  t.append(el('h3', null, 'LA ECONOMÍA DE TU ISLA'));
  const dec = st.decisiones || [];
  if (dec.length) {
    const ul = el('ul');
    dec.forEach(d => ul.append(el('li', null, 'Ronda ' + d.ronda + ': ' + (d.dejo ? 'elegiste ' + d.tomo + ' y renunciaste a ' + d.dejo + '.' : 'recibiste solo ' + d.tomo + ' (respuesta incorrecta).'))));
    t.append(ul);
  }
  const usados = {}; ev.estado.forEach(({ p, cnt }) => Object.entries(p.req).forEach(([m, q]) => { usados[m] = (usados[m] || 0) + Math.min(cnt[m] || 0, q); }));
  const rec = st.recibido || {};
  ['ladrillo', 'vidrio'].forEach(m => { if (rec[m]) { const u = usados[m] || 0; t.append(el('p', null, 'Bien escaso · ' + MATS[m].nombre + ': recibiste ' + rec[m] + ' y ' + u + (u === 1 ? ' sirvió' : ' sirvieron') + ' a un proyecto.')); } });
  const faltan = ev.estado.filter(e => !e.ok);
  if (!faltan.length) t.append(el('p', 'ip-eco-ok', '¡Completaste los cuatro proyectos! Asignaste bien tus recursos escasos.'));
  const lista = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' y ' + a[a.length - 1] : a[0];
  let faltoEscaso = false, faltoComun = false;
  faltan.forEach(({ p, cnt }) => {
    const ms = Object.entries(p.req).filter(([m, q]) => (cnt[m] || 0) < q);
    ms.forEach(([m]) => { if (m === 'ladrillo' || m === 'vidrio') { if (!st.inv[m]) faltoEscaso = true; } else faltoComun = true; });
    t.append(el('p', null, art(p.nombre).replace(/^./, c => c.toUpperCase()) + p.nombre + ' quedó sin terminar: faltaron ' + lista(ms.map(([m, q]) => (q - (cnt[m] || 0)) + ' de ' + MATS[m].nombre.toLowerCase())) + '.'));
  });
  ['ladrillo', 'vidrio'].forEach(m => { const n = st.inv[m] || 0; if (n && faltan.some(e => e.p.req[m] && (e.cnt[m] || 0) < e.p.req[m])) t.append(el('p', 'ip-eco-nota', 'Te ' + (n === 1 ? 'sobró 1 ' + MATS[m].nombre.toLowerCase() : 'sobraron ' + n + ' de ' + MATS[m].nombre.toLowerCase()) + ' sin usar, y un proyecto lo necesitaba: tenías el recurso, pero no lo asignaste.')); });
  if (faltoEscaso) t.append(el('p', 'ip-eco-nota', 'Con ladrillo y vidrio escasos no se puede tener todo: cada lote que elegiste dejó otro proyecto sin materiales. Ese es el costo de oportunidad.'));
  if (faltoComun) t.append(el('p', 'ip-eco-nota', 'La madera y la piedra abundan en la isla: ahí lo que te limitó fue el tiempo, que también es un recurso escaso.'));
  $('final').querySelector('.ev-card')?.insertAdjacentElement('afterend', t);
}

/* Isla libre: después de terminar, construir sin nota ni reloj mientras los demás acaban */
let bucleJuego = null, dejarDeVigilar = null;
function entrarLibre() {
  st.fase = 'libre'; ORDEN.forEach(m => { st.inv[m] = 99; }); hist.length = 0;
  $('final').hidden = true; $('juego').hidden = false;
  $('ipListo').textContent = 'SALIR ▸'; document.body.classList.add('libre');
  ultimo = performance.now(); renderer.setAnimationLoop(bucleJuego); actualizarHud(); $('ipRonda').textContent = 'LIBRE';
  avisar('Isla libre: construye lo que quieras. Esto ya no cuenta para tu nota.');
  /* Al cerrar la sala también se acaba la isla libre */
  if (sala && sala.id) dejarDeVigilar = vigilarCierre(sala.id, () => { salirLibre(); $('final').querySelector('.ip-libre-btn')?.remove(); avisar('Tu docente cerró la sala. Tu nota ya está registrada.', 6000); });
}
function salirLibre() {
  if (dejarDeVigilar) { dejarDeVigilar(); dejarDeVigilar = null; }
  st.fase = 'fin'; if (document.pointerLockElement) document.exitPointerLock(); teclas.clear();
  renderer.setAnimationLoop(null); $('juego').hidden = true; $('final').hidden = false; window.scrollTo(0, 0);
}

/* Tarjeta del constructor en la pantalla final: nivel, experiencia y vestuario */
function mostrarConstructor(ganado, antes, ahora) {
  const tarjeta = el('div', 'ev-card ip-perfil');
  const lienzo = el('canvas', 'ip-vitrina');
  const info = el('div', 'ip-pinfo');
  info.append(el('h3', null, 'Nivel ' + ahora.n + ' · ' + ahora.nombre));
  const sig = P.siguiente(perfil.xp);
  const barra = el('div', 'ip-xp'), lleno = el('i'); barra.append(lleno);
  lleno.style.width = (sig ? Math.round((perfil.xp - ahora.xp) / (sig.xp - ahora.xp) * 100) : 100) + '%';
  info.append(el('p', 'ip-xpt', '+' + ganado + ' de experiencia · ' + perfil.xp + (sig ? ' / ' + sig.xp + ' para ' + sig.nombre : ' (nivel máximo)')), barra);
  if (ahora.n > antes.n) {
    const nueva = P.APARIENCIAS.find(a => a.nivel === ahora.n);
    info.append(el('p', 'ip-sube', '¡Subiste a ' + ahora.nombre + '!' + (nueva ? ' Desbloqueaste: ' + nueva.nombre + '.' : '')));
    sonar.nivel();
  }
  info.append(el('p', 'ip-vt', 'VESTUARIO'));
  const fila = el('div', 'ip-vest');
  info.append(fila);
  if (sesion.prueba) info.append(el('p', 'ip-xpt', 'Modo prueba: la experiencia no se guarda en el servidor.'));
  tarjeta.append(lienzo, info);
  $('final').querySelector('.ev-card')?.insertAdjacentElement('afterend', tarjeta);
  const v = vitrina(lienzo, P.apariencia(perfil.apariencia));
  const pintar = () => {
    fila.textContent = '';
    P.APARIENCIAS.forEach(a => {
      const libre = ahora.n >= a.nivel, b = el('button', 'ip-ves' + (perfil.apariencia === a.id ? ' sel' : '') + (libre ? '' : ' bloq')); b.type = 'button';
      b.style.setProperty('--c', hex(a.c.cuerpo)); b.style.setProperty('--h', hex(a.c.sombrero));
      b.append(el('i'), el('span', null, libre ? a.nombre : '🔒 Nivel ' + a.nivel)); b.disabled = !libre;
      b.addEventListener('click', () => { perfil.apariencia = a.id; v.vestir(a); P.guardar(sesion.estudiante, perfil, sesion.prueba); pintar(); });
      fila.append(b);
    });
  };
  pintar();
}
function guardarPos() { st.pos = [pos.x, pos.y, pos.z]; st.yaw = yaw; st.pitch = pitch; }

/* ══════════ Bucle ══════════ */
let ultimo = performance.now(), guardadoEn = 0;
bucleJuego = now => {
  const dt = Math.min(now - ultimo, 100); ultimo = now;
  const activo = !pausado && !mirando && !document.hidden;
  medirRendimiento(now); repetirMantenido(now);
  if (activo && st.fase === 'libre') { const s = dt / 1000; for (let i = 0; i < 4; i++) moverJugador(s / 4); }
  if (activo && st.fase === 'construir') {
    st.tiempoMs += dt; st.buildLeft -= dt / 1000;
    const s = dt / 1000; for (let i = 0; i < 4; i++) moverJugador(s / 4);
    if (st.buildLeft <= 0) { st.buildLeft = 0; teclas.clear(); siguiente(); }
  } else if (activo && st.fase === 'lote') st.tiempoMs += dt;
  if (now - guardadoEn > 3000 && st.fase === 'construir') { guardadoEn = now; guardarPos(); guardar(); }
  const seg = Math.ceil(st.buildLeft);
  if (st.fase === 'construir' && seg <= 5 && seg > 0 && seg !== camara.ultimoSeg) sonar.reloj();
  camara.ultimoSeg = seg;
  moverParticulas(dt / 1000);
  camara(dt / 1000); entorno.mover(now); ambiente.mover(dt / 1000, sesion.preguntas.length > 1 ? (respondidas.size - 1) / (sesion.preguntas.length - 1) : 0, (AJ.calidad === 'auto' ? calidadAuto : AJ.calidad) === 'baja' ? 0 : movi.fx.potencia, pos);
  movi.mover(dt / 1000, { pos, vel, enSuelo, tercera, yaw, pitch, activo: activo && enIsla(), calidad: AJ.calidad === 'auto' ? calidadAuto : AJ.calidad });
  const h = enIsla() ? mira() : null;
  marco.visible = !!h; if (h) marco.position.set(h.x + 0.5, h.y + 0.5, h.z + 0.5);
  $('ipReloj').textContent = fmt(st.tiempoMs);
  nivelSala(pausado ? 0 : $('ipCapa').hidden ? 1 : 0.5);
  const b = $('ipBuild'); b.textContent = st.fase === 'construir' ? '⏱ ' + Math.ceil(st.buildLeft) + ' s' : st.fase === 'libre' ? '∞ LIBRE' : ''; b.classList.toggle('low', st.fase === 'construir' && st.buildLeft <= 5);
  movi.dibujar(() => renderer.render(scene, camera), tercera);
};
renderer.setAnimationLoop(bucleJuego);
document.addEventListener('visibilitychange', () => { if (!document.hidden) ultimo = performance.now(); else { teclas.clear(); guardarPos(); guardar(); } });

/* ══════════ Ventana de ajustes ══════════ */
function abrirAjustes() {
  pausado = true; teclas.clear(); if (document.pointerLockElement) document.exitPointerLock();
  $('ajSens').value = AJ.sens; $('ajFov').value = AJ.fov; $('ajCal').value = AJ.calidad; $('ajAtras').checked = !!AJ.atras;
  $('ajSensV').textContent = Number(AJ.sens).toFixed(1) + '×'; $('ajFovV').textContent = AJ.fov + '°';
  $('ipAjCapa').hidden = false;
}
$('ipAjustes').addEventListener('click', abrirAjustes);
$('ajSens').addEventListener('input', e => { AJ.sens = +e.target.value; $('ajSensV').textContent = AJ.sens.toFixed(1) + '×'; guardarAjustes(); });
$('ajFov').addEventListener('input', e => { AJ.fov = +e.target.value; $('ajFovV').textContent = AJ.fov + '°'; aplicarCalidad(); guardarAjustes(); });
$('ajCal').addEventListener('change', e => { AJ.calidad = e.target.value; aplicarCalidad(); guardarAjustes(); });
$('ajAtras').addEventListener('change', e => { AJ.atras = e.target.checked; if (tercera !== AJ.atras) cambiarVista(); guardarAjustes(); });
$('ajCerrar').addEventListener('click', () => { $('ipAjCapa').hidden = true; pausado = false; ultimo = performance.now(); });

/* ══════════ Reanudar donde iba (mismo equipo) ══════════ */
if (!st.celebrados) st.celebrados = evaluar().estado.filter(x => x.ok).map(x => x.p.nombre);
st.celebrados.forEach(entorno.completar);
if (st.tercera == null && AJ.atras) tercera = true;
if (tercera) { tercera = false; cambiarVista(); }
actualizarHud(); iniciarSala();
if (st.fase === 'pregunta' && st.qPos != null && respondidas.has(st.qPos)) {
  st.fase = 'lote'; const a = sesion.respondidas.find(x => x.pos === st.qPos); st.loteOk = !!(a && a.ok);
}
if (st.fase === 'lote' && respondidas.size) mostrarLote();
else if (st.fase === 'construir') empezarConstruir(true);
else siguiente();
window.__isla = { sala, movi, ambiente, get respondidas() { return respondidas; }, st, evaluar, sesion, romper, poner, pos, teclas, M, girar(y, p) { yaw = y; pitch = p; }, get yaw() { return yaw; }, perfil, cambiarVista, vivos, mira, camera, deshacer, hist, AJ, get calidad() { return calidadAuto; }, entrarLibre, renderer, get fig() { return fig; }, info: () => ({ tri: renderer.info.render.triangles, llamadas: renderer.info.render.calls, nivel: M.nivelModelos() }) };   /* solo para pruebas */
