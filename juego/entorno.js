/* Lo que rodea la isla y no se toca: nubes, islotes, velero, maquetas de los proyectos,
   estacas de las parcelas y sombras. Nada de esto choca, se rompe ni cuenta para el valor. */
import * as THREE from 'three';
import { hay, modelo, tinte } from './modelos3d.js';
import * as M from './mundo.js';

export function armarEntorno({ scene, camera, renderer, sol, C }) {
  const MAR = M.AGUA + 0.85, cielo = new THREE.Group(), mar = new THREE.Group(), maquetas = new Map(), hechas = new Set();
  scene.add(cielo, mar); let velero = null, lista = null, puesto = false;

  /* Fondo del mar: mismo azul al que se funde el terreno sumergido, para que la isla no muestre su base cuadrada */
  const fondo = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshLambertMaterial({ color: 0x2f8fc6 })); fondo.rotation.x = -Math.PI / 2; fondo.position.set(C, 2.95, C); fondo.visible = false; scene.add(fondo);

  /* Sombras: el sol no se mueve, así que el mapa solo se recalcula cuando cambia un bloque */
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  sol.target.position.set(C, 6, C); sol.position.set(C + 20, 46, C + 10); scene.add(sol.target);
  const s = sol.shadow; s.mapSize.set(2048, 2048); s.bias = -0.0004; s.normalBias = 0.05;
  Object.assign(s.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 5, far: 80 }); s.camera.updateProjectionMatrix();
  const sombras = () => { renderer.shadowMap.needsUpdate = true; };

  /* Sombra redonda del constructor sobre el bloque que tiene debajo */
  const mancha = new THREE.Mesh(new THREE.CircleGeometry(0.36, 20), new THREE.MeshBasicMaterial({ color: 0x10202a, transparent: true, opacity: 0.28, depthWrite: false }));
  mancha.rotation.x = -Math.PI / 2; mancha.visible = false; scene.add(mancha);
  function sombraDe(p) {
    mancha.visible = !!p; if (!p) return;
    const x = Math.floor(p.x), z = Math.floor(p.z); let y = Math.floor(p.y + 0.01); while (y > 0 && !M.solido(M.get(x, y - 1, z))) y--;
    mancha.position.set(p.x, y + 0.03, p.z); mancha.scale.setScalar(Math.max(0.5, 1 - (p.y - y) * 0.25));
  }

  function poner() {   /* cuando ya cargaron los modelos */
    if (puesto || !hay('nube0')) return; puesto = true; fondo.visible = true;
    /* Las nubes acompañan a la cámara y se dibujan primero: siempre quedan detrás de todo */
    for (let k = 0; k < 9; k++) {
      const a = k / 9 * Math.PI * 2 + (k % 3) * 0.2, n = modelo('nube' + k % 3), e = 1.5 + (k * 7 % 5) * 0.28;
      n.position.set(Math.cos(a) * 34, 7 + (k * 5 % 4) * 3, Math.sin(a) * 34); n.scale.set(e, e * 0.85, e); n.rotation.y = -a + Math.PI / 2;
      n.children.forEach(m => { m.renderOrder = -10; }); cielo.add(n);
    }
    const limpia = new THREE.Mesh(new THREE.PlaneGeometry(0.01, 0.01), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    limpia.renderOrder = -9; limpia.frustumCulled = false; limpia.onAfterRender = r => r.clearDepth(); cielo.add(limpia);
    [['islote0', -40, -27, 0.5], ['islote1', 47, 12, 1.2]].forEach(([g, x, z, giro]) => { const m = modelo(g); m.position.set(C + x, MAR, C + z); m.rotation.y = giro; mar.add(m); });
    velero = modelo('velero'); velero.position.set(C + 6, MAR, C + 38); velero.scale.setScalar(1.25); mar.add(velero);
    if (lista) proyectos(lista);
  }
  function proyectos(l) {
    lista = l; if (!puesto || maquetas.size) return;
    l.forEach(p => {
      const m = modelo(p.nombre.toLowerCase()); m.position.set(p.x0 + 2, M.SUELO + 5.35, p.z0 + 2); m.userData = { y: M.SUELO + 5.35, giro: Math.atan2(C - p.x0 - 2, C - p.z0 - 2), e: 1.1, vuelta: 0 }; scene.add(m); maquetas.set(p.nombre, m);
      for (const a of [0, 4]) for (const b of [0, 4]) { const e = modelo('estaca', { tinte: tinte(p.color) }); e.position.set(p.x0 + a, M.SUELO, p.z0 + b); e.rotation.y = a ? 0 : Math.PI; scene.add(e); }
    });
    hechas.forEach(n => { const m = maquetas.get(n); if (m) m.userData.e = 1.5; });
  }
  /* Proyecto completo: su maqueta crece y da vueltas */
  function completar(nombre) { hechas.add(nombre); const m = maquetas.get(nombre); if (m) { m.userData.e = 1.5; m.userData.vuelta = Math.PI * 4; } }

  let antes = 0;
  function mover(now, portada) {
    const dt = Math.min(0.1, (now - antes) / 1000); antes = now;
    cielo.position.set(camera.position.x, camera.position.y - (portada ? 7 : 0), camera.position.z); cielo.rotation.y = now / (portada ? 60000 : 260000);
    if (velero) { velero.rotation.set(Math.sin(now / 1300) * 0.05, 0.4 + Math.sin(now / 9000) * 0.2, Math.sin(now / 1700) * 0.04); velero.position.y = MAR + Math.sin(now / 1100) * 0.06; }
    maquetas.forEach(m => { const u = m.userData; u.vuelta *= Math.exp(-dt * 1.6); m.scale.setScalar(m.scale.x + (u.e - m.scale.x) * Math.min(1, dt * 4)); m.rotation.y = u.giro + Math.sin(now / 2600) * 0.35 + u.vuelta; m.position.y = u.y + Math.sin(now / 1500 + u.giro) * 0.07; });
  }
  function calidad(q) { const alta = q === 'alta'; if (sol.castShadow !== alta) { sol.castShadow = alta; sombras(); } cielo.visible = q !== 'baja'; }
  return { poner, proyectos, completar, mover, calidad, sombras, sombraDe };
}
