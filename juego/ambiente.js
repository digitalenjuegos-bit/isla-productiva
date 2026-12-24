/* Ambiente de la isla: el día avanza de mañana a tarde dorada con las rondas, el mar brilla y hay hojas, gaviotas y mariposas.
   Solo se ve: no choca, no se rompe y no cuenta para el valor de la isla. */
import * as THREE from 'three';
import { crearVida } from './vida.js';

export function crearAmbiente({ scene, camera, renderer, agua, sol, C, SUELO, MAR }) {
  const vida = crearVida({ scene, renderer }), hemi = scene.children.find(o => o.isHemisphereLight), tMar = vida.u.t, dorado = { value: 0 }, COL = ['#ff8fb1', '#ffd23f', '#8fd8ff', '#ff9a4d', '#c79bff'];
  vida.hojas(46, ['#8fcf4f', '#c8e06a', '#ffd98a', '#ffb3c9'], [26, 9, 26], 0.1, SUELO + 0.1);
  const polen = vida.motas(46, '#fff3b0', [24, 4, 24], 0.09, SUELO + 0.4, 0.6), luciernagas = vida.motas(38, '#e6ff7a', [22, 2.6, 22], 0.2, SUELO + 0.4, 1.6); luciernagas.fuerza.value = 0;
  vida.alas([...Array.from({ length: 7 }, (_, i) => ({ c: [C + 4 - (i % 3) * 1.7, SUELO + 13 + (i % 4) * 0.9, C - 6 + i * 1.5], r: 17 + (i % 3), v: 0.16, tam: 0.62, bate: 5 + i % 3, color: i % 2 ? '#ffffff' : '#e9f1f7' })),
    ...Array.from({ length: 9 }, (_, i) => ({ c: [C - 8 + vida.az(0, 16), SUELO + 0.9 + vida.az(0, 0.8), C - 8 + vida.az(0, 16)], r: 1.1 + vida.az(0, 1), v: (i % 2 ? 1 : -1) * (0.55 + vida.az(0, 0.3)), tam: 0.13, bate: 17 + i, color: COL[i % 5], loco: 1 }))]);
  /* Destellos del mar, dentro del mismo material del agua */
  agua.material.onBeforeCompile = s => { s.uniforms.tMar = tMar; s.uniforms.oro = dorado; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vMar;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMar=position.xy;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vMar;uniform float tMar,oro;').replace('#include <fog_fragment>', 'vec2 pm=vMar;float om=sin(pm.x*1.25+tMar*1.1+sin(pm.y*.85+tMar*.6)*1.7)*sin(pm.y*1.6-tMar*.8+sin(pm.x*.7)*1.4),ob=sin(pm.x*.32+pm.y*.21+tMar*.5)*.5+.5;gl_FragColor.rgb+=(smoothstep(.86,1.,om)*(.3+.7*ob)*mix(vec3(.3),vec3(.5,.34,.16),oro)+ob*.03)*smoothstep(62.,24.,length(vMar));\n#include <fog_fragment>'); };
  agua.material.needsUpdate = true;
  const T = { cielo: ['#bfe8ff', '#a9ddff', '#ffd9b5'], hemi: ['#ffffff', '#ffffff', '#ffe6cf'], sol: ['#fff0d0', '#fff6e4', '#ffbf78'], agua: ['#4fb0e6', '#46aeea', '#5b9fd0'] }, V = {}; for (const k in T) V[k] = T[k].map(c => new THREE.Color(c));
  const _c = new THREE.Color(), mezcla = (k, a) => a < 0.5 ? _c.copy(V[k][0]).lerp(V[k][1], a * 2) : _c.copy(V[k][1]).lerp(V[k][2], (a - 0.5) * 2); let hora = 0;
  function mover(dt, avance, potencia, foco) {
    hora += (Math.max(0, Math.min(1, avance)) - hora) * Math.min(1, dt * 0.35); const tarde = Math.max(0, hora * 2 - 1);
    scene.background.copy(mezcla('cielo', hora)); scene.fog.color.copy(_c); hemi.color.copy(mezcla('hemi', hora)); hemi.intensity = 1.5 - tarde * 0.12; sol.color.copy(mezcla('sol', hora)); agua.material.color.copy(mezcla('agua', hora));
    dorado.value = tarde; luciernagas.fuerza.value = Math.max(0, tarde * 1.6 - 0.6); polen.fuerza.value = 0.75 * (1 - tarde * 0.6); vida.mover(dt, potencia, foco || camera.position);
  }
  return { mover, vida, get hora() { return hora; }, saltar(h) { hora = h; } };
}
