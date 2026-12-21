/* Modelos hechos en Blender (carpeta modelos/) → juego/modelos/*.glb.
   Cada malla se llama «<grupo>__<material>__n». Si un archivo no carga, el juego sigue
   con los bloques planos y la figura de cajas de siempre. */
import * as THREE from 'three';

const lam = (o = {}) => new THREE.MeshLambertMaterial({ vertexColors: true, ...o });
export const MAT = { fijo: lam(), liso: lam(), luz: new THREE.MeshBasicMaterial({ vertexColors: true }),
  cristal: lam({ transparent: true, opacity: 0.42, depthWrite: false }), nube: lam({ fog: false, emissive: 0xdcebff, emissiveIntensity: 0.22 }) };
const tintes = new Map();
/* Material blanco teñido con un color plano (traje del constructor, cinta de las estacas) */
export const tinte = c => { if (!tintes.has(c)) tintes.set(c, lam({ color: c })); return tintes.get(c); };

const grupos = new Map(), lotes = new Map();
export const hay = g => grupos.has(g);
export const partes = g => grupos.get(g) || [];
async function leer(nombre) {
  try {
    const [{ GLTFLoader }, { mergeGeometries }] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/utils/BufferGeometryUtils.js')]);
    const gltf = await new GLTFLoader().loadAsync(new URL('./modelos/' + nombre + '.glb', import.meta.url).href);
    /* El archivo viene comprimido (normales en 8 bits, color RGBA): se pasa a tres números por vértice */
    const plano = at => { const v = new Float32Array(at.count * 3); for (let i = 0; i < at.count; i++) { v[i * 3] = at.getX(i); v[i * 3 + 1] = at.getY(i); v[i * 3 + 2] = at.getZ(i); } return new THREE.BufferAttribute(v, 3); };
    const sueltas = {}, nuevos = [];
    gltf.scene.traverse(o => { if (!o.isMesh) return; const [g, mat] = o.name.split('__'), geo = o.geometry;
      for (const k of ['normal', 'color']) geo.setAttribute(k, plano(geo.attributes[k]));
      ((sueltas[g] ||= {})[mat] ||= []).push(geo); });
    for (const g in sueltas) nuevos.push([g, Object.entries(sueltas[g]).map(([mat, l]) => { const geo = l.length > 1 ? mergeGeometries(l) : l[0]; if (!geo) throw new Error('modelo ' + g); return { mat, geo }; })]);
    nuevos.forEach(([g, l]) => grupos.set(g, l));   /* todo el archivo o nada */
    return true;
  } catch (e) { console.warn('Modelos «' + nombre + '» no disponibles:', e.message); return false; }
}
export const cargar = n => { if (!lotes.has(n)) lotes.set(n, leer(n)); return lotes.get(n); };
/* Grupo listo para colgar; mats cambia un material por otro ({cuerpo: …}) */
export function modelo(g, mats = {}) {
  const r = new THREE.Group();
  for (const { mat, geo } of partes(g)) { const m = new THREE.Mesh(geo, mats[mat] || MAT[mat] || MAT.fijo); if (mat === 'cristal') m.renderOrder = 2; r.add(m); }
  return r;
}
