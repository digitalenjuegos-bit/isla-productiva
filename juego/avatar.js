/* El constructor: figura propia de proporciones cortas (cabeza grande, cuerpo bajo),
   modelada en Blender (modelos/personaje.py). Se viste según la apariencia elegida.
   Si el modelo no carga, queda la figura de cajas de color plano. */
import * as THREE from 'three';
import { hay, modelo, tinte, cargar } from './modelos3d.js';

const mat = c => new THREE.MeshLambertMaterial({ color: c });
function caja(w, h, d, c, x, y, z) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c)); m.position.set(x, y, z); return m; }

/* Devuelve un grupo con origen en los pies, mirando hacia -Z, y una función para animar el paso */
export const crearConstructor = ap => (hay('torso') ? conModelo : conCajas)(ap);

function conModelo(ap) {
  const g = new THREE.Group(), cuerpo = new THREE.Group(), c = ap.c; g.add(cuerpo); cuerpo.rotation.y = Math.PI;   /* el modelo mira a +Z */
  const mats = { cuerpo: tinte(c.cuerpo), piernas: tinte(c.piernas), detalle: tinte(c.detalle), sombrero: tinte(c.sombrero) };
  const pon = (n, x = 0, y = 0) => { const m = modelo(n, mats); m.position.set(x, y, 0); cuerpo.add(m); return m; };
  const torso = pon('torso'), cabeza = pon('cabeza'); cabeza.add(modelo(ap.sombrero, mats));
  const piernas = [-1, 1].map((s, i) => pon('pierna' + i, s * 0.12, 0.46)), brazos = [-1, 1].map((s, i) => pon('brazo' + i, s * 0.315, 0.875));
  let fase = 0, reloj = 0, paso = 0;
  function animar(dt, velocidad) {
    fase += dt * 9 * Math.min(1, velocidad / 4); reloj += dt;
    paso += ((velocidad > 0.3 ? 1 : 0) - paso) * Math.min(1, dt * 12);
    const s = Math.sin(fase) * 0.62 * paso, aire = Math.sin(reloj * 2.2) * (1 - paso);
    piernas[0].rotation.x = s; piernas[1].rotation.x = -s; brazos[0].rotation.x = -s * 0.85; brazos[1].rotation.x = s * 0.85;
    brazos[0].rotation.z = -0.1 - aire * 0.02; brazos[1].rotation.z = 0.1 + aire * 0.02;
    cuerpo.position.y = Math.abs(Math.cos(fase)) * 0.035 * paso; cuerpo.rotation.x = 0.05 * paso;
    torso.scale.y = 1 + aire * 0.006; cabeza.position.y = aire * 0.006; cabeza.rotation.z = Math.sin(fase) * 0.025 * paso;
  }
  animar(0, 0);
  return { grupo: g, animar, brazos, piernas };
}

function conCajas(ap) {
  const g = new THREE.Group(), c = ap.c;
  const piernaI = new THREE.Group(), piernaD = new THREE.Group();
  piernaI.add(caja(0.2, 0.42, 0.22, c.piernas, 0, -0.21, 0)); piernaI.position.set(-0.13, 0.46, 0);
  piernaD.add(caja(0.2, 0.42, 0.22, c.piernas, 0, -0.21, 0)); piernaD.position.set(0.13, 0.46, 0);
  piernaI.add(caja(0.22, 0.08, 0.28, 0x3a2a1e, 0, -0.42, -0.03)); piernaD.add(caja(0.22, 0.08, 0.28, 0x3a2a1e, 0, -0.42, -0.03));
  g.add(piernaI, piernaD);
  g.add(caja(0.5, 0.48, 0.32, c.cuerpo, 0, 0.7, 0));
  g.add(caja(0.52, 0.06, 0.34, c.detalle, 0, 0.82, 0));                   /* franja del uniforme */
  const brazoI = new THREE.Group(), brazoD = new THREE.Group();
  brazoI.add(caja(0.14, 0.4, 0.16, c.cuerpo, 0, -0.18, 0)); brazoI.add(caja(0.14, 0.1, 0.16, 0xf1c7a0, 0, -0.42, 0)); brazoI.position.set(-0.33, 0.92, 0);
  brazoD.add(caja(0.14, 0.4, 0.16, c.cuerpo, 0, -0.18, 0)); brazoD.add(caja(0.14, 0.1, 0.16, 0xf1c7a0, 0, -0.42, 0)); brazoD.position.set(0.33, 0.92, 0);
  g.add(brazoI, brazoD);
  /* Cabeza redondeada (esfera achatada) con ojos y mejillas, distinta de una cabeza cúbica */
  const cabeza = new THREE.Mesh(new THREE.SphereGeometry(0.3, 18, 14), mat(0xf1c7a0)); cabeza.scale.set(1, 0.95, 0.95); cabeza.position.set(0, 1.22, 0); g.add(cabeza);
  [-0.1, 0.1].forEach(x => { const o = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), mat(0x1b2540)); o.position.set(x, 1.25, -0.275); g.add(o); });
  [-0.17, 0.17].forEach(x => { const o = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), mat(0xf29a8a)); o.position.set(x, 1.15, -0.24); g.add(o); });
  /* Sombrero según la apariencia */
  if (ap.sombrero === 'gorra') {
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.31, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(c.sombrero)).translateY(1.3));
    g.add(caja(0.34, 0.04, 0.22, c.sombrero, 0, 1.31, -0.32));
  } else if (ap.sombrero === 'casco') {
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.33, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(c.sombrero)).translateY(1.28));
    const ala = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 20), mat(c.sombrero)); ala.position.y = 1.29; g.add(ala);
    g.add(caja(0.06, 0.05, 0.5, c.detalle, 0, 1.6, 0));
  } else if (ap.sombrero === 'ala') {
    const ala = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.04, 24), mat(c.sombrero)); ala.position.y = 1.42; g.add(ala);
    const copa = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.26, 20), mat(c.sombrero)); copa.position.y = 1.56; g.add(copa);
    const cinta = new THREE.Mesh(new THREE.CylinderGeometry(0.265, 0.265, 0.06, 20), mat(c.detalle)); cinta.position.y = 1.47; g.add(cinta);
    g.add(caja(0.06, 0.34, 0.04, 0x9fd3ff, 0.3, 0.75, -0.2));               /* plano enrollado */
  } else if (ap.sombrero === 'corona') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.14, 12, 1, true), new THREE.MeshLambertMaterial({ color: c.sombrero, side: THREE.DoubleSide })); base.position.y = 1.5; g.add(base);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, p = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.14, 6), mat(c.sombrero)); p.position.set(Math.cos(a) * 0.25, 1.63, Math.sin(a) * 0.25); g.add(p); }
    const gema = new THREE.Mesh(new THREE.OctahedronGeometry(0.06), mat(0x3fd0c9)); gema.position.set(0, 1.5, -0.28); g.add(gema);
  }
  let fase = 0;
  function animar(dt, velocidad) {
    fase += dt * 9 * Math.min(1, velocidad / 4);
    const s = velocidad > 0.3 ? Math.sin(fase) * 0.6 : 0;
    piernaI.rotation.x = s; piernaD.rotation.x = -s; brazoI.rotation.x = -s * 0.8; brazoD.rotation.x = s * 0.8;
  }
  return { grupo: g, animar, brazos: [brazoI, brazoD], piernas: [piernaI, piernaD] };
}

/* Vista pequeña del constructor girando (pantalla final y vestuario) */
export function vitrina(canvas, ap) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  r.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); r.setSize(canvas.clientWidth || 160, canvas.clientHeight || 200, false);
  const s = new THREE.Scene(); s.add(new THREE.HemisphereLight(0xffffff, 0x8aa070, 1.8)); const d = new THREE.DirectionalLight(0xffffff, 0.9); d.position.set(2, 4, -3); s.add(d);
  const cam = new THREE.PerspectiveCamera(32, (canvas.clientWidth || 160) / (canvas.clientHeight || 200), 0.1, 20); cam.position.set(0, 1.05, -3.4); cam.lookAt(0, 0.85, 0);
  let fig = crearConstructor(ap), antes = 0; s.add(fig.grupo);
  const vestir = a => { ap = a; s.remove(fig.grupo); fig = crearConstructor(a); s.add(fig.grupo); };
  if (!hay('torso')) cargar('personaje').then(ok => { if (ok) vestir(ap); });
  r.setAnimationLoop(t => { fig.grupo.rotation.y = Math.sin(t / 1400) * 0.7; fig.animar(Math.min(0.1, (t - antes) / 1000), 0); antes = t; r.render(s, cam); });
  return { vestir, parar() { r.setAnimationLoop(null); r.dispose(); } };
}
