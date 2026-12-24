/* Motor de efectos visuales compartido: destellos, ondas de choque, cintas de luz, siluetas y líneas de velocidad.
   Solo dibuja; nunca toca reglas, puntos ni nota. Mide la fluidez y baja su propia «potencia» (1 → 0,6 → 0,3 → 0)
   antes de que el juego tenga que bajar su calidad. Copia idéntica en juego/efectos.js de cada juego. */
import * as THREE from 'three';

let semilla = 48271; const azar = () => { semilla = semilla * 16807 % 2147483647; return (semilla - 1) / 2147483646; };   /* azar propio: no altera los sorteos del juego */
const MEZCLA = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
const _c = new THREE.Color(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _s = new THREE.Vector3();
const rgb = color => { _c.set(color).convertLinearToSRGB(); return _c; };

export function crearEfectos({ scene, renderer, tactil = matchMedia('(pointer: coarse)').matches }) {
  const calma = matchMedia('(prefers-reduced-motion: reduce)').matches, NIV = [1, 0.6, 0.3, 0];
  let gpu = ''; try { const g = renderer.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'); gpu = x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''; } catch (e) {}
  let niv = /swiftshader|llvmpipe|software|basic render/i.test(gpu) ? 3 : tactil ? 1 : 0;

  /* ── Destellos: puntos de luz, un solo dibujo ── */
  const NP = 420, P = new Float32Array(NP * 3), C = new Float32Array(NP * 4), T = new Float32Array(NP), part = Array.from({ length: NP }, () => ({ t: 1, vida: 0 })); let ip = 0;
  const gP = new THREE.BufferGeometry(); gP.setAttribute('position', new THREE.BufferAttribute(P, 3)); gP.setAttribute('tinte', new THREE.BufferAttribute(C, 4)); gP.setAttribute('tam', new THREE.BufferAttribute(T, 1));
  const uAlto = { value: 700 };
  const puntos = new THREE.Points(gP, new THREE.ShaderMaterial({ ...MEZCLA, uniforms: { alto: uAlto },
    vertexShader: 'attribute vec4 tinte;attribute float tam;varying vec4 k;uniform float alto;void main(){k=tinte;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=min(420.,tam*alto*projectionMatrix[1][1]*.5/max(.1,-m.z));}',
    fragmentShader: 'varying vec4 k;void main(){float d=length(gl_PointCoord-.5)*2.;if(d>1.)discard;float h=pow(1.-d,2.2),n=smoothstep(.42,.0,d);vec3 c=k.rgb*h*1.15+vec3(1.)*n*.55;float a=k.a;gl_FragColor=vec4(c*a,min(1.,h*.55+n*.6)*a);}' }));
  puntos.frustumCulled = false; puntos.renderOrder = 20; scene.add(puntos);
  function luz(x, y, z, color, { vx = 0, vy = 0, vz = 0, tam = 0.25, vida = 0.5, grav = 0, freno = 2, crece = 0 } = {}) { if (niv === 3) return; const c = rgb(color), p = part[ip]; ip = (ip + 1) % NP; Object.assign(p, { t: 0, x, y, z, vx, vy, vz, tam, vida, grav, freno, crece, r: c.r, g: c.g, b: c.b }); }
  /* estallido de luces en todas direcciones; `plano` lo aplasta contra el suelo */
  function estallido(x, y, z, color, n = 16, f = 1, { color2 = null, plano = false, grav = 5, tam = 0.22, vida = 0.6 } = {}) { n = Math.round(n * NIV[niv]); for (let k = 0; k < n; k++) { const a = azar() * 6.283, e = plano ? 0.12 : azar() * 2 - 1, r = Math.sqrt(1 - e * e), v = (1.6 + azar() * 3) * f; luz(x, y, z, color2 && k % 2 ? color2 : color, { vx: Math.cos(a) * r * v, vy: e * v + (plano ? 0.4 : 1.2) * f, vz: Math.sin(a) * r * v, tam: tam * (0.6 + azar() * 0.8), vida: vida * (0.6 + azar() * 0.7), grav }); } }
  const fogonazo = (x, y, z, color, tam = 1.4) => { if (!calma) luz(x, y, z, color, { tam, vida: 0.2, crece: 3 }); };

  /* ── Ondas de choque: anillos que se abren ── */
  const gA = new THREE.PlaneGeometry(2, 2), ondas = Array.from({ length: 12 }, () => { const m = new THREE.Mesh(gA, new THREE.ShaderMaterial({ ...MEZCLA, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color() }, u: { value: 1 } },
    vertexShader: 'varying vec2 q;void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec2 q;uniform vec3 c;uniform float u;void main(){float d=length(q),w=mix(.34,.06,u),a=smoothstep(1.-w*2.,1.-w,d)*smoothstep(1.,1.-w*.6,d)*(1.-u)*(1.-u*.4);if(a<.004)discard;gl_FragColor=vec4((c*.85+.25)*a,a*.6);}' })); m.visible = false; m.renderOrder = 19; m.userData = { t: 9, vida: 1 }; scene.add(m); return m; }); let io = 0;
  function onda(x, y, z, color, { radio = 1.4, vida = 0.45, suelo = true } = {}) { if (niv >= 2) return; const m = ondas[io]; io = (io + 1) % ondas.length; m.position.set(x, y, z); m.rotation.set(suelo ? -Math.PI / 2 : 0, 0, 0); m.userData = { t: 0, vida, radio }; const c = rgb(color); m.material.uniforms.c.value.setRGB(c.r, c.g, c.b); m.visible = true; }

  /* ── Cintas de luz: siguen un punto y se afinan ── */
  const cintas = [];
  function cinta({ n = 22, ancho = 0.16, color = '#ffffff', vida = 0.4, fuerza = 0.8 } = {}) {
    const g = new THREE.BufferGeometry(), pos = new Float32Array(n * 6), col = new Float32Array(n * 8), idx = []; for (let i = 0; i < n - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('tinte', new THREE.BufferAttribute(col, 4)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...MEZCLA, side: THREE.DoubleSide, vertexShader: 'attribute vec4 tinte;varying vec4 k;void main(){k=tinte;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec4 k;void main(){gl_FragColor=vec4(k.rgb*k.a,k.a*.55);}' })); m.frustumCulled = false; m.renderOrder = 18; m.visible = false; scene.add(m);
    const pts = [], o = { ancho, vida, fuerza, m, color(c) { const q = rgb(c); o.r = q.r; o.g = q.g; o.b = q.b; }, punto(x, y, z) { if (niv >= 2) return; pts.unshift({ x, y, z, t: 0 }); if (pts.length > n) pts.pop(); }, mover(dx, dy, dz) { for (const p of pts) { p.x += dx; p.y += dy; p.z += dz; } }, cortar() { pts.length = 0; },
      pintar(dt, cam) { for (const p of pts) p.t += dt; while (pts.length && pts[pts.length - 1].t > o.vida) pts.pop(); m.visible = pts.length > 1; if (!m.visible) return;
        for (let i = 0; i < n; i++) { const p = pts[Math.min(i, pts.length - 1)], a = pts[Math.max(0, Math.min(i, pts.length - 1) - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; _a.set(a.x - b.x, a.y - b.y, a.z - b.z); _b.set(cam.position.x - p.x, cam.position.y - p.y, cam.position.z - p.z); _s.crossVectors(_a, _b); const L = _s.length() || 1, q = Math.max(0, 1 - p.t / o.vida), w = o.ancho * q / L; _s.multiplyScalar(w); pos.set([p.x + _s.x, p.y + _s.y, p.z + _s.z, p.x - _s.x, p.y - _s.y, p.z - _s.z], i * 6); const f = i < pts.length ? q * o.fuerza : 0; col.set([o.r, o.g, o.b, f, o.r, o.g, o.b, f], i * 8); }
        g.attributes.position.needsUpdate = g.attributes.tinte.needsUpdate = true; } };
    o.color(color); cintas.push(o); return o;
  }

  /* ── Siluetas: la figura queda un instante en el aire y se desvanece ── */
  const sil = [];
  function silueta(obj, color, vida = 0.35) { if (niv > 0 || calma || sil.length > 5) return; obj.updateWorldMatrix(true, true); const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.4, depthWrite: false });
    obj.traverseVisible(o => { if (!o.isMesh || o.isSkinnedMesh || o.material.side === THREE.BackSide || o.material.transparent) return; const m = new THREE.Mesh(o.geometry, mat); m.matrixAutoUpdate = false; m.matrix.copy(o.matrixWorld); g.add(m); }); scene.add(g); sil.push({ g, mat, t: 0, vida }); }

  /* ── Líneas de velocidad en los bordes de la pantalla ── */
  const uL = { k: { value: 0 }, t: { value: 0 }, asp: { value: 1 }, c: { value: new THREE.Color(1, 1, 1) } }, lin = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...MEZCLA, depthTest: false, uniforms: uL, vertexShader: 'varying vec2 q;void main(){q=position.xy;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: 'varying vec2 q;uniform float k,t,asp;uniform vec3 c;float h(float n){return fract(sin(n*91.7)*4375.5);}void main(){vec2 p=q*vec2(min(1.,asp),1.);float r=length(q),a=atan(p.y,p.x)*19.1,i=floor(a),f=abs(fract(a)-.5)*2.,s=h(i),z=fract(s*7.+t*(1.6+s*1.8)+r*.35);float v=step(.52,s)*smoothstep(1.,.2,f)*smoothstep(.62,1.25,r)*smoothstep(0.,.25,z)*smoothstep(1.,.5,z)*k;if(v<.004)discard;gl_FragColor=vec4(c*v,v*.5);}' })); lin.frustumCulled = false; lin.renderOrder = 99; lin.visible = false; scene.add(lin); let quiere = 0;
  function velocidad(k, color) { quiere = calma ? 0 : k; if (color) { const c = rgb(color); uL.c.value.setRGB(c.r, c.g, c.b); } }

  let mt = 0, mn = 0, antes = performance.now();
  function cuadro(dt, camera) {   /* una vez por cuadro, justo antes de dibujar */
    const ya = performance.now(), real = ya - antes; antes = ya;
    if (real < 250 && !document.hidden) { mt += real; mn++; if (mt > 2500) { if (mn / mt * 1000 < 48 && niv < 3) niv++; mt = mn = 0; } } else mt = mn = 0;
    renderer.getDrawingBufferSize(_dim); uAlto.value = _dim.y; uL.asp.value = camera.aspect;
    let vivas = false; for (let i = 0; i < NP; i++) { const p = part[i]; if (p.t < p.vida) { vivas = true; p.t += dt; const f = Math.max(0, 1 - p.freno * dt); p.vx *= f; p.vz *= f; p.vy = p.vy * f - p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const u = Math.min(1, p.t / p.vida); P[i * 3] = p.x; P[i * 3 + 1] = p.y; P[i * 3 + 2] = p.z; C[i * 4] = p.r; C[i * 4 + 1] = p.g; C[i * 4 + 2] = p.b; C[i * 4 + 3] = 1 - u * u; T[i] = u >= 1 ? 0 : p.tam * (1 + p.crece * u) * (p.crece ? 1 : 1 - u * 0.5); } else T[i] = 0; }
    puntos.visible = vivas; if (vivas) gP.attributes.position.needsUpdate = gP.attributes.tinte.needsUpdate = gP.attributes.tam.needsUpdate = true;
    for (const m of ondas) { if (!m.visible) continue; const d = m.userData; d.t += dt; const u = d.t / d.vida; if (u >= 1) { m.visible = false; continue; } m.scale.setScalar(d.radio * (0.15 + 0.85 * (1 - Math.pow(1 - u, 2.5)))); m.material.uniforms.u.value = u; }
    for (const c of cintas) c.pintar(dt, camera);
    for (let i = sil.length - 1; i >= 0; i--) { const s = sil[i]; s.t += dt; const u = s.t / s.vida; s.mat.opacity = 0.4 * (1 - u); if (u >= 1) { scene.remove(s.g); s.mat.dispose(); sil.splice(i, 1); } }
    uL.k.value += (quiere * NIV[niv] - uL.k.value) * Math.min(1, dt * 6); uL.t.value += dt; lin.visible = niv < 2 && uL.k.value > 0.02;
  }
  function mover(dx, dy, dz) { for (const p of part) if (p.t < p.vida) { p.x += dx; p.y += dy; p.z += dz; } for (const m of ondas) if (m.visible) { m.position.x += dx; m.position.y += dy; m.position.z += dz; } for (const c of cintas) c.mover(dx, dy, dz); }
  const _dim = new THREE.Vector2();
  return { luz, estallido, fogonazo, onda, cinta, silueta, velocidad, cuadro, mover, azar, calma, get potencia() { return NIV[niv]; }, set nivel(n) { niv = n; } };
}
