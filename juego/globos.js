/* Globos aerostáticos para las portadas (mismo archivo en Huerto, Isla y TRUEKES). Solo adorno: se quitan al empezar a jugar.
   crearGlobos(scene, [{ x, y, z, tam, colores: [a, b], letra }]) → { mover(segundos), quitar() } */
import * as THREE from 'three';
const PERFIL = [[0.16, -1.02], [0.2, -0.98], [0.48, -0.62], [0.78, -0.2], [0.95, 0.2], [0.98, 0.5], [0.86, 0.82], [0.62, 1.06], [0.3, 1.2], [0, 1.24]].map(p => new THREE.Vector2(p[0], p[1]));
function tela(a, b) {
  const g = new THREE.LatheGeometry(PERFIL, 24).toNonIndexed(), p = g.attributes.position, c = new Float32Array(p.count * 3), A = new THREE.Color(a), B = new THREE.Color(b);
  for (let i = 0; i < p.count; i += 3) { const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3, q = Math.floor((Math.atan2(z, x) + Math.PI) / (Math.PI / 6)) % 2 ? A : B; for (let k = 0; k < 3; k++) q.toArray(c, (i + k) * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals(); const s = new THREE.LatheGeometry(PERFIL, 24).toNonIndexed(); g.setAttribute('normal', s.attributes.normal); return g;
}
function rotulo(letra) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#fff6e4'; x.beginPath(); x.arc(64, 64, 58, 0, 7); x.fill(); x.fillStyle = '#4a2a7a'; x.font = '900 78px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(letra, 64, 69);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function crearGlobos(scene, lista) {
  const G = new THREE.Group(), mTela = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, fog: false, emissive: '#ffffff', emissiveIntensity: 0 }), mCesta = new THREE.MeshStandardMaterial({ color: '#a8672f', roughness: 0.9, fog: false }), gCesta = new THREE.BoxGeometry(0.34, 0.26, 0.34), gCabo = new THREE.CylinderGeometry(0.012, 0.012, 0.5, 4), basura = [mTela, mCesta, gCesta, gCabo];
  const L = lista.map((d, i) => {
    const g = new THREE.Group(), geo = tela(...d.colores), cesta = new THREE.Mesh(gCesta, mCesta); cesta.position.y = -1.62; g.add(new THREE.Mesh(geo, mTela), cesta); basura.push(geo);
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const c = new THREE.Mesh(gCabo, mCesta); c.position.set(x * 0.15, -1.26, z * 0.15); g.add(c); }
    if (d.letra) { const t = rotulo(d.letra), m = new THREE.SpriteMaterial({ map: t, fog: false }), s = new THREE.Sprite(m); s.scale.setScalar(0.95); s.position.set(0, 0.35, 0); s.center.set(0.5, 0.5); m.depthTest = true; s.userData.frente = true; g.add(s); basura.push(t, m); }
    g.scale.setScalar(d.tam || 1); G.add(g); return { g, d, f: i * 2.1 };
  });
  scene.add(G); const v = new THREE.Vector3();
  return { grupo: G, mover(t, camera) { L.forEach(({ g, d, f }) => { g.position.set(d.x + Math.sin(t * 0.22 + f) * 1.1 * (d.tam || 1), d.y + Math.sin(t * 0.6 + f) * 0.42 * (d.tam || 1), d.z); g.rotation.set(0, t * 0.25 + f, Math.sin(t * 0.8 + f) * 0.05); if (camera) g.children.forEach(s => { if (s.userData.frente) { v.copy(camera.position); g.worldToLocal(v); v.y = 0; v.normalize().multiplyScalar(1.02); s.position.set(v.x, 0.35, v.z); } }); }); },
    quitar() { scene.remove(G); basura.forEach(b => b.dispose()); } };
}
