/* Mundo de bloques de Isla Productiva: generación, datos y mallas.
   Aspecto propio: colores planos con sombreado por cara (sin texturas pixeladas). */
import * as THREE from 'three';

export const W = 48, D = 48, H = 22, AGUA = 5, CENTRO = 24, SUELO = 8;
export const B = { AIRE: 0, PASTO: 1, TIERRA: 2, ROCA: 3, ARENA: 4, TRONCO: 5, HOJAS: 6, BASE: 7, MADERA: 10, PIEDRA: 11, LADRILLO: 12, VIDRIO: 13 };
/* Color de arriba y de los lados de cada bloque */
export const COL = {
  1: [0x86c95f, 0xa7835a], 2: [0xa7835a, 0xa7835a], 3: [0x8d949c, 0x858c95], 4: [0xeedc9a, 0xe6d290],
  5: [0xc49a6c, 0x8a5a33], 6: [0x4fa152, 0x48974b], 7: [0x5d6470, 0x5d6470],
  10: [0xe0b077, 0xd1a066], 11: [0xc3cbd4, 0xb3bcc6], 12: [0xd8664c, 0xc8553d], 13: [0xbfeaf7, 0xa6e0f2]
};
export const transparente = t => t === B.VIDRIO;
export const solido = t => t !== B.AIRE;

const mundo = new Uint8Array(W * D * H);
const idx = (x, y, z) => x + z * W + y * W * D;
export const dentro = (x, y, z) => x >= 0 && x < W && z >= 0 && z < D && y >= 0 && y < H;
export const get = (x, y, z) => dentro(x, y, z) ? mundo[idx(x, y, z)] : B.AIRE;
export const set = (x, y, z, t) => { if (dentro(x, y, z)) mundo[idx(x, y, z)] = t; };
export const enClaro = (x, z) => Math.abs(x - CENTRO) <= 10 && Math.abs(z - CENTRO) <= 10;

/* Ruido determinista: todos los estudiantes juegan en la misma isla */
function prng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function ruido(seed) {
  const r = prng(seed), g = []; for (let i = 0; i < 64 * 64; i++) g.push(r());
  const v = (x, z) => g[((x & 63) + (z & 63) * 64)];
  const s = t => t * t * (3 - 2 * t);
  return (x, z) => { const xi = Math.floor(x), zi = Math.floor(z), fx = s(x - xi), fz = s(z - zi);
    const a = v(xi, zi), b = v(xi + 1, zi), c = v(xi, zi + 1), d = v(xi + 1, zi + 1);
    return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz; };
}
export function generar() {
  mundo.fill(0);
  const n1 = ruido(2026), n2 = ruido(77), r = prng(9);
  const alto = [];
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    const d = Math.hypot(x - CENTRO + 0.5, z - CENTRO + 0.5) / (W / 2);
    let h = Math.round(4 + n1(x / 9, z / 9) * 7 + n2(x / 4, z / 4) * 3 - Math.max(0, d - 0.62) * 22);
    if (enClaro(x, z)) h = SUELO;
    else if (Math.abs(x - CENTRO) <= 12 && Math.abs(z - CENTRO) <= 12) h = Math.round((h + SUELO * 2) / 3);
    h = Math.max(2, Math.min(H - 8, h)); alto[x + z * W] = h;
    for (let y = 0; y < h; y++) {
      const top = y === h - 1;
      set(x, y, z, y === 0 ? B.BASE : y < h - 3 ? B.ROCA : !top ? B.TIERRA : (h - 1 <= AGUA + 1 ? B.ARENA : B.PASTO));
    }
  }
  /* Árboles (fuera del claro central) */
  const arboles = [];
  for (let i = 0; i < 400 && arboles.length < 46; i++) {
    const x = 3 + Math.floor(r() * (W - 6)), z = 3 + Math.floor(r() * (D - 6)), h = alto[x + z * W];
    if (enClaro(x, z) || get(x, h - 1, z) !== B.PASTO || arboles.some(a => Math.abs(a[0] - x) < 3 && Math.abs(a[1] - z) < 3)) continue;
    arboles.push([x, z]);
    const t = 4 + Math.floor(r() * 2);
    for (let y = h; y < h + t; y++) set(x, y, z, B.TRONCO);
    for (let dy = t - 2; dy <= t; dy++) for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
      const rad = dy === t ? 1 : 2; if (Math.abs(dx) > rad || Math.abs(dz) > rad || (Math.abs(dx) === 2 && Math.abs(dz) === 2)) continue;
      if (get(x + dx, h + dy, z + dz) === B.AIRE) set(x + dx, h + dy, z + dz, B.HOJAS);
    }
  }
  /* Afloramientos de roca para recolectar piedra sin cavar */
  for (let i = 0; i < 14; i++) {
    const x = 4 + Math.floor(r() * (W - 8)), z = 4 + Math.floor(r() * (D - 8)); if (enClaro(x, z)) continue;
    const h = alto[x + z * W]; if (h - 1 <= AGUA) continue;
    for (let dx = 0; dx < 2; dx++) for (let dz = 0; dz < 2; dz++) { const hh = alto[x + dx + (z + dz) * W]; for (let y = hh; y < hh + 1 + ((dx + dz) % 2); y++) if (get(x + dx, y, z + dz) === B.AIRE) set(x + dx, y, z + dz, B.ROCA); }
  }
}

/* ══════════ Mallas por trozos de 16 × 16 (solo caras visibles) ══════════ */
const CH = 16;
const CARAS = [
  { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], luz: 1.0, top: true },
  { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], luz: 0.55 },
  { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], luz: 0.8 },
  { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], luz: 0.72 },
  { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], luz: 0.86 },
  { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], luz: 0.66 }
];
const matOpaco = new THREE.MeshLambertMaterial({ vertexColors: true });
const matVidrio = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false });
const trozos = new Map();
const tmp = new THREE.Color();
function construirTrozo(scene, cx, cz) {
  const k = cx + ',' + cz, prev = trozos.get(k);
  if (prev) prev.forEach(m => { scene.remove(m); m.geometry.dispose(); });
  const datos = [{ p: [], c: [], i: [] }, { p: [], c: [], i: [] }];
  for (let y = 0; y < H; y++) for (let z = cz * CH; z < cz * CH + CH; z++) for (let x = cx * CH; x < cx * CH + CH; x++) {
    const t = get(x, y, z); if (!t) continue;
    const tr = transparente(t), dst = datos[tr ? 1 : 0];
    const var_ = 0.94 + (((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) >>> 0) % 100 / 800;
    for (const f of CARAS) {
      const v = get(x + f.n[0], y + f.n[1], z + f.n[2]);
      if (v && !(transparente(v) && v !== t)) continue;
      if (!dentro(x + f.n[0], y + f.n[1], z + f.n[2]) && f.n[1] === 0) { /* borde del mundo: dibujar */ }
      const base = dst.p.length / 3;
      tmp.setHex(COL[t][f.top ? 0 : 1]).multiplyScalar(f.luz * var_);
      for (const c of f.c) { dst.p.push(x + c[0], y + c[1], z + c[2]); dst.c.push(tmp.r, tmp.g, tmp.b); }
      dst.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  const mallas = datos.map((d, n) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(d.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(d.c, 3));
    g.setIndex(d.i); g.computeVertexNormals();
    const m = new THREE.Mesh(g, n ? matVidrio : matOpaco); if (n) m.renderOrder = 2; scene.add(m); return m;
  });
  trozos.set(k, mallas);
}
export function construirTodo(scene) { for (let cz = 0; cz < D / CH; cz++) for (let cx = 0; cx < W / CH; cx++) construirTrozo(scene, cx, cz); }
export function actualizarEn(scene, x, z) {
  const cx = Math.floor(x / CH), cz = Math.floor(z / CH);
  construirTrozo(scene, cx, cz);
  if (x % CH === 0 && cx > 0) construirTrozo(scene, cx - 1, cz);
  if (x % CH === CH - 1 && cx < W / CH - 1) construirTrozo(scene, cx + 1, cz);
  if (z % CH === 0 && cz > 0) construirTrozo(scene, cx, cz - 1);
  if (z % CH === CH - 1 && cz < D / CH - 1) construirTrozo(scene, cx, cz + 1);
}

/* Rayo por la cuadrícula (DDA): primer bloque sólido y la casilla vacía anterior */
export function apuntar(o, d, alcance) {
  let x = Math.floor(o.x), y = Math.floor(o.y), z = Math.floor(o.z);
  const sx = Math.sign(d.x), sy = Math.sign(d.y), sz = Math.sign(d.z);
  const tdx = Math.abs(1 / d.x), tdy = Math.abs(1 / d.y), tdz = Math.abs(1 / d.z);
  let tx = (sx > 0 ? x + 1 - o.x : o.x - x) * tdx, ty = (sy > 0 ? y + 1 - o.y : o.y - y) * tdy, tz = (sz > 0 ? z + 1 - o.z : o.z - z) * tdz;
  let prev = null, t = 0;
  while (t <= alcance) {
    if (solido(get(x, y, z))) return { x, y, z, prev };
    prev = [x, y, z];
    if (tx < ty && tx < tz) { x += sx; t = tx; tx += tdx; } else if (ty < tz) { y += sy; t = ty; ty += tdy; } else { z += sz; t = tz; tz += tdz; }
  }
  return null;
}
