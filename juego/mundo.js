/* Mundo de bloques de Isla Productiva: generación, datos y mallas.
   Aspecto propio: colores planos con sombreado por cara (sin texturas pixeladas).
   Los bloques que se tocan (troncos, hojas, rocas y materiales) usan modelos de Blender,
   siempre atados a su celda: choque, mira y valor siguen dependiendo solo de la cuadrícula. */
import * as THREE from 'three';
import { MAT, partes, hay, modelo } from './modelos3d.js';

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
const alto = new Uint8Array(W * D);   /* altura original del suelo: lo que sobresale son afloramientos */
export function generar() {
  mundo.fill(0);
  const n1 = ruido(2026), n2 = ruido(77), r = prng(9);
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
const tmp = new THREE.Color(), hondo = new THREE.Color(0x2f8fc6);
const azar = (x, y, z) => (((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) >>> 0);
const azar2 = (x, z) => { let h = Math.imul(x + 311, 374761393) ^ Math.imul(z + 97, 668265263); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };

/* ── Modelos de Blender por celda ──
   nivel 0: solo bloques planos · 1: modelos sin copas ni adornos (equipos lentos) · 2: todo */
let nivel = 0;
export const nivelModelos = () => nivel;
export function usarModelos(n) { n = hay('madera') ? n : 0; if (n === nivel) return false; nivel = n; return true; }
const FIJOS = { [B.MADERA]: 'madera', [B.PIEDRA]: 'piedra', [B.LADRILLO]: 'ladrillo', [B.VIDRIO]: 'vidrio', [B.TRONCO]: 'tronco' };
function nombreModelo(t, x, y, z) {
  if (!nivel) return null;
  if (FIJOS[t]) return FIJOS[t];
  if (t === B.HOJAS) return nivel > 1 ? 'hojas' + (azar(x, y, z) & 1) : null;
  if (t === B.ROCA && y >= alto[x + z * W]) return 'roca' + (azar(x, y, z) & 1);
  return null;
}
/* Un bloque con modelo no llena su celda: no puede ocultar la cara del vecino */
const tapa = (x, y, z) => { const t = get(x, y, z); return t !== B.AIRE && !transparente(t) && !nombreModelo(t, x, y, z); };
const LADOS = [[0, 0, 1], [1, 0, 0], [0, 0, -1], [-1, 0, 0]];
const enParcela = (x, z) => { const f = v => (v >= CENTRO - 8 && v < CENTRO - 4) || (v >= CENTRO + 4 && v < CENTRO + 8); return f(x) && f(z); };
const mz = new THREE.Matrix4(), qt = new THREE.Quaternion(), ps = new THREE.Vector3(), es = new THREE.Vector3(), EJE = new THREE.Vector3(0, 1, 0);
function modelosDe(t, x, y, z, poner) {
  const n = nombreModelo(t, x, y, z), h = azar(x, y, z), claro = 0.94 + h % 100 / 800;
  if (n) {
    let visto = false; for (const f of CARAS) { const v = get(x + f.n[0], y + f.n[1], z + f.n[2]); if (!v || transparente(v)) { visto = true; break; } }
    if (!visto) return;
    if (t === B.TRONCO) { const g = Math.floor(azar2(x, z) * 4) * Math.PI / 2; poner(n, x, y, z, g, 1); const a = get(x, y - 1, z); if (a === B.PASTO || a === B.TIERRA || a === B.ARENA) poner('raiz', x, y, z, azar2(x, z) * 6, 1); }
    else if (t === B.HOJAS) poner(n, x, y, z, (h >> 3) % 4 * Math.PI / 2, 1, 0.8 + 0.07 * Math.min(4, Math.max(0, y - alto[x + z * W] - 2)) + claro * 0.05);
    else if (t === B.ROCA) poner(n, x, y, z, (h >> 3) % 4 * Math.PI / 2, 1, claro);
    else poner(n, x, y, z, t === B.VIDRIO ? 0 : (h >> 3) % 4 * Math.PI / 2, 1);
    return;
  }
  if (nivel < 2 || (t !== B.PASTO && t !== B.ARENA) || tapa(x, y + 1, z)) return;
  if (t === B.PASTO) LADOS.forEach((l, k) => { if (!tapa(x + l[0], y, z + l[2])) poner('fleco', x, y, z, k * Math.PI / 2, 1, claro); });
  if (get(x, y + 1, z) !== B.AIRE || enParcela(x, z)) return;
  const a = azar2(x, z), g = a * 997 % 6.28, lejos = !enClaro(x, z);
  if (t === B.ARENA) { if (y > AGUA && a < 0.09) poner('guijarro', x, y + 1, z, g, 1); }
  else if (a < (lejos ? 0.26 : 0.10)) poner('mata' + (a * 1000 & 1), x, y + 1, z, g, 0.9 + a * 2);
  else if (a > (lejos ? 0.955 : 0.985)) poner('flor' + Math.floor(a * 9973) % 3, x, y + 1, z, g, 1);
}
/* Oclusión en las esquinas del terreno: cuántos vecinos tapan la luz de cada vértice */
const SOMBRA = [1, 0.84, 0.72, 0.62];
function oclusion(x, y, z, n, c) {
  const e = [0, 1, 2].filter(k => !n[k]), o = [x + n[0], y + n[1], z + n[2]], s = k => (c[k] ? 1 : -1);
  const v = (a, b) => { const p = o.slice(); if (a) p[e[0]] += s(e[0]); if (b) p[e[1]] += s(e[1]); const t = get(...p); return t !== B.AIRE && t !== B.VIDRIO ? 1 : 0; };
  const l1 = v(1, 0), l2 = v(0, 1); return SOMBRA[l1 && l2 ? 3 : l1 + l2 + v(1, 1)];
}
function construirTrozo(scene, cx, cz) {
  const k = cx + ',' + cz, prev = trozos.get(k);
  /* La geometría de los modelos es compartida: solo se libera la propia del trozo */
  if (prev) prev.forEach(m => { scene.remove(m); if (m.isInstancedMesh) m.dispose(); else m.geometry.dispose(); });
  const datos = [{ p: [], c: [], i: [] }, { p: [], c: [], i: [] }], inst = new Map();
  const poner = (g, x, y, z, giro, esc, tono = 1) => { let l = inst.get(g); if (!l) inst.set(g, l = []); l.push([x + 0.5, y + 0.5, z + 0.5, giro, esc, tono]); };
  for (let y = 0; y < H; y++) for (let z = cz * CH; z < cz * CH + CH; z++) for (let x = cx * CH; x < cx * CH + CH; x++) {
    const t = get(x, y, z); if (!t) continue;
    if (nivel) { modelosDe(t, x, y, z, poner); if (nombreModelo(t, x, y, z)) continue; }
    const tr = transparente(t), dst = datos[tr ? 1 : 0];
    const var_ = 0.94 + azar(x, y, z) % 100 / 800;
    for (const f of CARAS) {
      const nx = x + f.n[0], ny = y + f.n[1], nz = z + f.n[2], v = get(nx, ny, nz);
      if (v && !(transparente(v) && v !== t) && !nombreModelo(v, nx, ny, nz)) continue;
      const base = dst.p.length / 3, luces = f.c.map(c => (nivel && !tr ? oclusion(x, y, z, f.n, c) : 1));
      for (let q = 0; q < 4; q++) { const c = f.c[q];
        tmp.setHex(COL[t][f.top ? 0 : 1]).multiplyScalar(f.luz * var_ * luces[q]);
        if (nivel) { const prof = AGUA + 0.85 - (y + c[1]); if (prof > 0) tmp.lerp(hondo, Math.min(1, prof / 2.8)); }   /* el fondo del mar se pierde en el azul */
        dst.p.push(x + c[0], y + c[1], z + c[2]); dst.c.push(tmp.r, tmp.g, tmp.b); }
      if (luces[0] + luces[2] >= luces[1] + luces[3]) dst.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
      else dst.i.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
    }
  }
  const mallas = datos.map((d, n) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(d.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(d.c, 3));
    g.setIndex(d.i); g.computeVertexNormals();
    const m = new THREE.Mesh(g, n ? matVidrio : matOpaco); if (n) m.renderOrder = 2; else m.castShadow = m.receiveShadow = true; scene.add(m); return m;
  });
  inst.forEach((l, g) => partes(g).forEach(({ mat, geo }) => {
    const m = new THREE.InstancedMesh(geo, MAT[mat] || MAT.fijo, l.length), tonos = l.some(o => o[5] !== 1);   /* si uno lleva tono, todos: el color sin fijar es negro */
    l.forEach(([x, y, z, giro, esc, tono], i) => {
      m.setMatrixAt(i, mz.compose(ps.set(x, y, z), qt.setFromAxisAngle(EJE, giro), es.setScalar(esc)));
      if (tonos) m.setColorAt(i, tmp.setRGB(tono, tono, tono));
    });
    if (mat === 'cristal') m.renderOrder = 2; else if (mat !== 'luz') { m.receiveShadow = true; m.castShadow = !/^(mata|flor|guijarro|fleco)/.test(g); }
    scene.add(m); mallas.push(m);
  }));
  trozos.set(k, mallas);
}
/* Copia suelta del modelo de una celda (para la animación al romper); null si es un bloque plano */
export function copiaModelo(t, x, y, z) { const n = nombreModelo(t, x, y, z); return n ? modelo(n) : null; }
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
