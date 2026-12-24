/* Efectos de movimiento: polvo, estirar y aplastar, golpe de herramienta, rebote de bloques y vaivén de la vista.
   Solo dibuja. Lee la posición y la velocidad del constructor, pero nunca las cambia: el salto, la mira, los materiales
   y el valor de la isla son los mismos con efectos o sin ellos. */
import * as THREE from 'three';
import { crearEfectos } from './efectos.js';

const lam = (c, extra = {}) => new THREE.MeshLambertMaterial({ color: c, ...extra });
const MAX = 36;
/* Azar propio: así los efectos no alteran los sorteos del juego */
let semilla = 20261223; const azar = () => { semilla = semilla * 16807 % 2147483647; return (semilla - 1) / 2147483646; };
export function crearMovimiento({ scene, camera, renderer, sueloEn, colores }) {
  const fx = crearEfectos({ scene, renderer }), giro = fx.cinta({ ancho: 0.16, color: '#ffd76a', vida: 0.22 }), salto = fx.cinta({ ancho: 0.2, color: '#bff2ff', vida: 0.45, fuerza: 0.6 }), _v = new THREE.Vector3(); let sacude = 0;
  const calma = matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* Nubecitas de polvo: un solo dibujo para todas */
  const nubes = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 1), lam(0xffffff, { transparent: true, opacity: 0.5, emissive: 0xffffff, emissiveIntensity: 0.22, depthWrite: false }), MAX), lista = Array.from({ length: MAX }, () => ({ t: 9, vida: 1 })), O = new THREE.Object3D(), col = new THREE.Color(); let sig = 0, densidad = 1;
  nubes.frustumCulled = false; for (let i = 0; i < MAX; i++) nubes.setColorAt(i, col.set(0xffffff)); scene.add(nubes);
  function nube(x, y, z, vx, vy, vz, tam, vida, color) { const i = sig; sig = (sig + 1) % MAX; Object.assign(lista[i], { t: 0, x, y, z, vx, vy, vz, tam, vida }); nubes.setColorAt(i, col.set(color).lerp(BLANCO, 0.68)); nubes.instanceColor.needsUpdate = true; }
  const BLANCO = new THREE.Color(0xffffff);
  function anillo(x, y, z, n, fuerza, color) { n = Math.max(3, Math.round(n * densidad)); for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2 + azar() * 0.4; nube(x + Math.cos(a) * 0.2, y + 0.06, z + Math.sin(a) * 0.2, Math.cos(a) * 1.5 * fuerza, 0.35 + azar() * 0.4, Math.sin(a) * 1.5 * fuerza, 0.36 + 0.2 * fuerza, 0.42 + azar() * 0.15, color); } }

  /* Herramienta: un mazo, en la mano del constructor y en la vista en primera persona */
  function mazo() { const g = new THREE.Group(), pon = (geo, c, x, y, z, rx = 0, rz = 0) => { const m = new THREE.Mesh(geo, lam(c)); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); g.add(m); };
    pon(new THREE.CylinderGeometry(0.028, 0.034, 0.62, 10), 0xa9743f, 0, 0.2, 0); pon(new THREE.CylinderGeometry(0.105, 0.105, 0.3, 14), 0x5d6b7c, 0, 0.5, 0, Math.PI / 2); [-0.155, 0.155].forEach(z => pon(new THREE.CylinderGeometry(0.115, 0.115, 0.035, 14), 0xf2b632, 0, 0.5, z, Math.PI / 2)); return g; }
  const vista = new THREE.Group(), brazo = new THREE.Group(), manga = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.42, 4, 12), lam(0x3f7fe0)), mano = new THREE.Mesh(new THREE.SphereGeometry(0.088, 14, 10), lam(0xf1c7a0)), mz = mazo();
  manga.position.set(0.05, -0.3, 0.1); manga.rotation.x = 0.35; mano.position.set(0.02, -0.03, 0); mz.position.set(0, -0.08, 0); brazo.add(manga, mano, mz); vista.add(brazo); vista.visible = false; camera.add(vista); if (!camera.parent) scene.add(camera);
  let fig = null, mazoFig = null;
  function vestir(f, color) { fig = f; manga.material.color.set(color); if (mazoFig) mazoFig.removeFromParent(); mazoFig = null; if (f.brazos) { mazoFig = mazo(); mazoFig.scale.setScalar(0.85); mazoFig.position.set(0, -0.42, 0.05); mazoFig.rotation.set(1.15, 0, 0.5); f.brazos[0].add(mazoFig); } }

  /* Rebote del bloque recién puesto: una copia por encima del verdadero que se asienta */
  const rebotes = [];
  function bloque(x, y, z, copia, color) { const g = new THREE.Group(); if (copia) g.add(copia); else g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), lam(color)));
    g.position.set(x + 0.5, y, z + 0.5); g.children[0].position.y = 0.5; scene.add(g); rebotes.push({ g, t: 0, suelto: !copia }); anillo(x + 0.5, y, z + 0.5, 6, 0.9, color); fx.onda(x + 0.5, y + 0.06, z + 0.5, '#fff0b8', { radio: 1.5, vida: 0.4 }); for (let k = 0; k < 12; k++) { const a = k / 12 * 6.283; fx.luz(x + 0.5 + Math.cos(a) * 0.62, y + 0.1, z + 0.5 + Math.sin(a) * 0.62, k % 2 ? '#ffe27a' : '#ffffff', { vy: 1.6 + fx.azar() * 1.4, tam: 0.2, vida: 0.55 }); } }
  /* Al romper: chispas, destello y onda en el sitio del golpe */
  function impacto(x, y, z, color, duro) { fx.fogonazo(x, y, z, duro ? '#fff2c0' : '#ffe9b0', 1.5); fx.estallido(x, y, z, duro ? '#ffd45a' : color, duro ? 26 : 18, 1.15, { color2: '#ffffff', grav: 7 }); fx.onda(x, y - 0.45, z, '#ffffff', { radio: 1.3, vida: 0.35 }); sacude = 1; }
  /* Proyecto terminado: columna de luz, ondas y fuegos */
  function fiesta(x, y, z, color) { for (let k = 0; k < 5; k++) setTimeout(() => { const c = [color, '#ffd23f', '#ffffff', '#7ee3ff', '#ff8fb1'][k]; fx.onda(x, y + 0.1, z, c, { radio: 4.5, vida: 0.9 }); fx.fogonazo(x + (fx.azar() - 0.5) * 4, y + 4 + fx.azar() * 2, z + (fx.azar() - 0.5) * 4, c, 3); fx.estallido(x + (fx.azar() - 0.5) * 4, y + 4 + fx.azar() * 2, z + (fx.azar() - 0.5) * 4, c, 46, 1.7, { color2: '#ffffff', grav: 3, tam: 0.34, vida: 1.2 }); for (let j = 0; j < 14; j++) { const a = fx.azar() * 6.283; fx.luz(x + Math.cos(a) * 2, y + 0.2, z + Math.sin(a) * 2, c, { vy: 4 + fx.azar() * 3, tam: 0.3, vida: 1.1, freno: 1 }); } }, k * 230); }

  let golpeT = 9, tipoGolpe = 'romper', aplasta = 0, vAplasta = 0, era = true, vyAntes = 0, andado = 0, fase = 0, paso = 0, bajon = 0, vBajon = 0, lado = 0, frente = 0, aire = 0, giroX = 0, giroY = 0, yawAntes = null, pitchAntes = 0;
  const D = { x: 0, y: 0, r: 0 };
  function golpe(tipo) { golpeT = 0; tipoGolpe = tipo; }
  function mover(dt, e) {   /* e = { pos, vel, enSuelo, tercera, yaw, pitch, activo, calidad } */
    densidad = e.calidad === 'baja' ? 0.4 : e.calidad === 'media' ? 0.7 : 1; dt = Math.min(dt, 0.05);
    const v = e.activo ? Math.hypot(e.vel.x, e.vel.z) : 0, { pos } = e, color = () => { const c = colores(sueloEn(pos)); return c; };
    if (e.activo) {
      if (era && !e.enSuelo && e.vel.y > 3) { vAplasta = -5.2; anillo(pos.x, pos.y, pos.z, 6, 0.8, color()); }
      if (!era && e.enSuelo && vyAntes < -4) { const f = Math.min(1, -vyAntes / 13); vAplasta = 3.5 + 4 * f; vBajon = -1.5 * f; anillo(pos.x, pos.y, pos.z, 6 + 6 * f, 0.8 + 0.6 * f, color()); fx.onda(pos.x, pos.y + 0.05, pos.z, '#ffffff', { radio: 1 + f, vida: 0.4 }); }
      if (e.enSuelo && v > 1) { andado += v * dt; if (andado > 1.05) { andado = 0; const sn = Math.sin(e.yaw), cs = Math.cos(e.yaw); paso = -paso || 1; nube(pos.x + cs * 0.13 * paso - e.vel.x * 0.05, pos.y + 0.07, pos.z - sn * 0.13 * paso - e.vel.z * 0.05, -e.vel.x * 0.12, 0.5, -e.vel.z * 0.12, 0.42, 0.5, color()); } }
      era = e.enSuelo; vyAntes = e.vel.y;
    }
    /* Muelles: el cuerpo se aplasta y se recupera; la vista baja un poco al caer */
    vAplasta += (-aplasta * 260 - vAplasta * 17) * dt; aplasta = Math.max(-0.22, Math.min(0.3, aplasta + vAplasta * dt)); vBajon += (-bajon * 150 - vBajon * 18) * dt; bajon += vBajon * dt;
    aire += ((e.enSuelo ? 0 : 1) - aire) * Math.min(1, dt * 12); golpeT += dt;
    /* u: 0 en reposo → sube la herramienta → baja de golpe → vuelve */
    const G = tipoGolpe === 'romper' ? 0.3 : 0.22, u = golpeT / G, arco = u >= 1 ? 0 : u < 0.25 ? -0.35 * (u / 0.25) : u < 0.55 ? -0.35 + 1.35 * ((u - 0.25) / 0.3) : 1 - (u - 0.55) / 0.45;
    const sn = Math.sin(e.yaw), cs = Math.cos(e.yaw), vl = v ? (e.vel.x * cs - e.vel.z * sn) / 4.4 : 0, vf = v ? (-e.vel.x * sn - e.vel.z * cs) / 4.4 : 0; lado += (vl - lado) * Math.min(1, dt * 9); frente += (vf - frente) * Math.min(1, dt * 9);

    if (fig && e.tercera) { const g = fig.grupo; g.rotation.order = 'YXZ'; g.scale.set(1 + aplasta * 0.55, 1 - aplasta, 1 + aplasta * 0.55); g.rotation.x = -frente * 0.1; g.rotation.z = -lado * 0.12;
      if (fig.brazos) { const b = fig.brazos, p = fig.piernas; b.forEach((q, i) => { q.rotation.x += (-0.5 - q.rotation.x) * aire * 0.8; q.rotation.z += (i ? 1 : -1) * 0.75 * aire; }); p.forEach((q, i) => { q.rotation.x += ((i ? 0.55 : -0.7) - q.rotation.x) * aire * 0.8; }); if (u < 1) { b[0].rotation.x = -1.9 + arco * 1.5; b[0].rotation.z = -0.1; } } }
    /* Primera persona: la mano se balancea al andar, se queda atrás al girar y golpea al romper o poner */
    vista.visible = !e.tercera && e.activo && e.calidad !== 'baja';
    fase += dt * (e.enSuelo ? v : 0) * 2.3; const an = Math.min(1, v / 4) * (e.enSuelo ? 1 : 0.2), k = calma ? 0 : 1;
    if (yawAntes != null && dt > 0) { let dy = e.yaw - yawAntes; if (Math.abs(dy) > 1) dy = 0; giroX += (Math.max(-0.09, Math.min(0.09, dy * 1.6)) - giroX) * Math.min(1, dt * 10); giroY += (Math.max(-0.06, Math.min(0.06, (e.pitch - pitchAntes) * 1.4)) - giroY) * Math.min(1, dt * 10); } yawAntes = e.yaw; pitchAntes = e.pitch;
    const asp = Math.min(1.35, camera.aspect); vista.position.set(0.2 + 0.2 * asp + Math.cos(fase) * 0.02 * an * k + giroX, -0.42 + Math.abs(Math.sin(fase)) * 0.022 * an * k + bajon * 0.35 - aire * 0.03 - giroY, -0.82); vista.scale.setScalar(asp < 1 ? 0.3 : 0.62); if (asp < 1) { vista.position.x = 0.4 * asp + giroX * 0.5; vista.position.y -= -0.08; }
    if (tipoGolpe === 'romper') { brazo.rotation.set(-0.25 - arco * 1.15, 0.25 + arco * 0.35, 0.18 + arco * 0.25); brazo.position.set(-Math.max(0, arco) * 0.2, 0, -Math.max(0, arco) * 0.3); } else { brazo.rotation.set(-0.25 - Math.max(0, arco) * 0.5, 0.25, 0.18); brazo.position.set(-Math.max(0, arco) * 0.12, Math.max(0, arco) * 0.05, -Math.max(0, arco) * 0.4); }
    if (e.tercera && !e.enSuelo && e.activo) salto.punto(pos.x, pos.y + 0.12, pos.z);
    const m = e.tercera ? mazoFig : mz; if (m && u < 1 && u > 0.2 && e.activo && (e.tercera || vista.visible)) { m.updateWorldMatrix(true, false); giro.ancho = e.tercera ? 0.16 : 0.07; giro.punto(..._v.set(0, 0.5, 0).applyMatrix4(m.matrixWorld).toArray()); }
    sacude = Math.max(0, sacude - dt * 5);
    D.x = Math.cos(fase) * 0.018 * an * k; D.y = (Math.abs(Math.sin(fase)) * 0.034 * an + bajon) * k; D.r = -lado * 0.012 * k; if (!calma && sacude) { D.x += Math.sin(sacude * 31) * 0.014 * sacude; D.y += Math.cos(sacude * 27) * 0.014 * sacude; }
    fx.cuadro(dt, camera);

    for (let i = rebotes.length - 1; i >= 0; i--) { const r = rebotes[i]; r.t += dt; const q = r.t / 0.26; if (q >= 1) { scene.remove(r.g); if (r.suelto) { r.g.children[0].geometry.dispose(); r.g.children[0].material.dispose(); } rebotes.splice(i, 1); continue; } const s = Math.pow(1 - q, 2); r.g.scale.set(1.012 + 0.2 * s, 1.012 + 0.2 * s * Math.abs(Math.cos(q * 7)), 1.012 + 0.2 * s); }
    let hay = false; lista.forEach((p, i) => { if (p.t < p.vida) { hay = true; p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const f = Math.exp(-dt * 4); p.vx *= f; p.vz *= f; const q = Math.min(1, p.t / p.vida); O.position.set(p.x, p.y, p.z); O.rotation.set(i, i * 2, 0); O.scale.setScalar(Math.max(0.0001, p.tam * (0.45 + q * 0.75) * (1 - q * q))); } else O.scale.setScalar(0); O.updateMatrix(); nubes.setMatrixAt(i, O.matrix); }); nubes.visible = hay; if (hay) nubes.instanceMatrix.needsUpdate = true;
  }
  /* El vaivén se suma solo mientras se dibuja y se quita enseguida: la mira nunca se mueve */
  function dibujar(hacer, tercera) { if (tercera) return hacer(); const p = camera.position, x = p.x, y = p.y, z = p.z, r = camera.rotation.z, cs = Math.cos(camera.rotation.y), sn = Math.sin(camera.rotation.y); p.set(x + cs * D.x, y + D.y, z - sn * D.x); camera.rotation.z = r + D.r; hacer(); p.set(x, y, z); camera.rotation.z = r; }
  return { fx, impacto, fiesta, mover, golpe, bloque, vestir, dibujar, get estado() { return { aplasta, golpeT, vista: vista.visible, polvo: lista.filter(p => p.t < p.vida).length }; } };
}
