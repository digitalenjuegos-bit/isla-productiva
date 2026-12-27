/* Portada: tres constructores levantan una casita bloque a bloque en el claro de la isla, festejan y vuelven a empezar.
   Un ciclo dura CICLO segundos. Con «menos movimiento» queda la casita terminada y ellos quietos. Se quita al jugar. */
import * as THREE from 'three';
import { crearConstructor } from './avatar.js';
import { apariencia } from './perfil.js';
import { hay, modelo } from './modelos3d.js';
const CICLO = 16, CADA = 0.62, VUELO = 0.55, lim = x => Math.max(0, Math.min(1, x)), suave = x => { x = lim(x); return x * x * (3 - 2 * x); };
/* La casita: [x, y, z, material], en el orden en que se pone */
const CASA = []; for (const y of [0, 1]) for (const [x, z] of [[-1, 0], [1, 0], [-1, -1], [1, -1], [0, -1]]) CASA.push([x, y, z, y ? (z || !x ? 'ladrillo' : 'vidrio') : 'piedra']);
for (const [x, z] of [[-1, 0], [0, 0], [1, 0], [-1, -1], [0, -1], [1, -1]]) CASA.push([x, 2, z, 'madera']); CASA.push([0, 3, 0, 'ladrillo'], [0, 3, -1, 'ladrillo']);
const PLANO = { madera: 0xb9824a, piedra: 0x9aa3ad, ladrillo: 0xd0573c, vidrio: 0xa8e0f5 };
const GENTE = [['chaleco', -3.1, 0.9, 0.55], ['overol', 3.1, 0.9, -0.55], ['casco', 1.75, 2.5, -0.35]];   /* apariencia, x, z, hacia dónde mira */
export function crearPortada(scene, C, SUELO) {
  const g = new THREE.Group(); g.position.set(C, SUELO, C); scene.add(g); const calma = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const bloque = m => { const b = new THREE.Group(), q = hay(m) ? modelo(m) : new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: PLANO[m] })), k = new THREE.Box3().setFromObject(q), c = k.getCenter(new THREE.Vector3()), t = k.getSize(new THREE.Vector3()), e = 0.98 / Math.max(t.x, t.y, t.z, 0.01); q.position.sub(c).multiplyScalar(e); q.scale.multiplyScalar(e); b.add(q); g.add(b); return b; };
  const casa = CASA.map(([x, y, z, m], i) => ({ g: bloque(m), x, y: y + 0.5, z: z - 0.6, de: i % 2, sale: 1 + i * CADA })), fin = 1 + CASA.length * CADA + VUELO;
  const gente = GENTE.map(([id, x, z, giro], i) => { const q = crearConstructor(apariencia(id)); q.grupo.scale.setScalar(1.45); g.add(q.grupo); return { ...q, x, z, giro, i }; });
  const polvo = Array.from({ length: 40 }, () => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), new THREE.MeshLambertMaterial({ color: 0xffffff })); m.visible = false; g.add(m); return { m, v: 0 }; }); let ip = 0;
  const salta = (x, y, z, n, f, colores) => { for (let i = 0; i < n; i++) { const p = polvo[ip = (ip + 1) % polvo.length], a = Math.random() * 6.283; Object.assign(p, { v: 0.6 + Math.random() * 0.4, vx: Math.cos(a) * f, vz: Math.sin(a) * f, vy: 1.5 + Math.random() * 2 * f }); p.m.position.set(x, y, z); p.m.material.color.set(colores[i % colores.length]); p.m.visible = true; } };
  let t0 = null, antes = 0;
  return {
    mover(t) {
      if (t0 === null) { t0 = t; antes = t; } const dt = Math.min(0.05, t - antes), c = calma ? fin + 1.2 : (t - t0) % CICLO, ca = calma ? c : (antes - t0) % CICLO; antes = t; const festeja = calma ? 0 : suave((c - fin) / 0.3) * (1 - suave((c - 14.6) / 0.3)), ll = u => ca < u && c >= u;
      casa.forEach((b, i) => {
        const q = (c - b.sale) / VUELO, va = suave(q), P = gente[b.de], quita = suave((c - 14.7 - (casa.length - i) * 0.03) / 0.5), lista = c > b.sale - CADA * 1.4;
        b.g.visible = lista && quita < 1; const mx = P.x, my = 2.75, mz = P.z + 0.1; b.g.position.set(mx + (b.x - mx) * va, my + (b.y - my) * va + Math.sin(lim(q) * Math.PI) * 1.5 + quita * 3, mz + (b.z - mz) * va); b.g.rotation.set(0, Math.sin(lim(q) * Math.PI) * 1.2 + quita * 3, Math.sin(lim(q) * Math.PI) * 0.7);
        const nace = suave((c - b.sale + CADA * 1.4) / 0.25), rebote = q > 1 ? 1 + Math.sin(Math.min(1, (q - 1) * 2.2) * Math.PI) * 0.14 : 1; b.g.scale.set(nace * (1 - quita) * rebote, nace * (1 - quita) * (2 - rebote), nace * (1 - quita) * rebote);
        if (!calma && ll(b.sale + VUELO)) salta(b.x, b.y - 0.3, b.z + 0.6, 4, 1.1, ['#fff3df', '#d9c3a4']); });
      if (!calma && ll(fin)) for (const x of [-1.4, 0, 1.4]) salta(x, 3.4, 0.2, 12, 2.4, ['#ffd23f', '#f2574a', '#2fa86a', '#2f8fd8']);
      gente.forEach(P => {
        const mio = casa.find(b => b.de === P.i && c < b.sale + 0.35 && c > b.sale - CADA * 1.4), k = mio ? (c - mio.sale) / 0.35 : -9, lanza = k > 0 ? Math.sin(lim(k) * Math.PI) : 0, carga = mio && k <= 0 ? suave((c - mio.sale + CADA * 1.4) / 0.25) : 0, br = festeja ? Math.abs(Math.sin(t * 5.4 + P.i * 1.1)) * 0.62 * festeja : 0;
        P.animar(dt, 0); P.grupo.position.set(P.x, br + lanza * 0.22, P.z); P.grupo.rotation.y = Math.PI + (P.giro + (festeja && P.i === 2 ? Math.sin(t * 3) * 0.35 : 0)) * -1 * (1 - festeja * 0.7); P.grupo.scale.set(1.45, 1.45 * (1 - (br > 0.02 && br < 0.12 ? 0.07 : 0) - carga * 0.03 + lanza * 0.06), 1.45); P.grupo.rotation.x = 0;
        P.brazos.forEach((b, i) => { const s = i ? 1 : -1; if (festeja) { b.rotation.x = -2.7 + Math.sin(t * 11 + i + P.i) * 0.25; b.rotation.z = s * 0.35; }
          else if (P.i < 2) { b.rotation.x = -2.85 * carga - lanza * 1.5 - (mio ? 0 : 0.1); b.rotation.z = s * (0.1 - 0.2 * carga); }
          else if (i) { b.rotation.x = -2.2 + Math.sin(t * 4.2) * 0.55; b.rotation.z = 0.3; } else { b.rotation.x = -0.5; b.rotation.z = -0.35; } }); });   /* el tercero dirige la obra */
      for (const p of polvo) if (p.v > 0) { p.v -= dt * 1.3; p.vy -= 9 * dt; p.m.position.x += p.vx * dt; p.m.position.y = Math.max(0.06, p.m.position.y + p.vy * dt); p.m.position.z += p.vz * dt; p.m.rotation.x += dt * 6; p.m.scale.setScalar(Math.max(0.01, p.v)); if (p.v <= 0) p.m.visible = false; }
    },
    quitar() { scene.remove(g); polvo.forEach(p => { p.m.geometry.dispose(); p.m.material.dispose(); }); }
  };
}
