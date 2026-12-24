/* Vida del escenario: hojas al viento, aves y mariposas, motas de luz, humo y halos. Todo se mueve en la tarjeta gráfica
   (casi sin costo) y nada choca, tapa ni cuenta. Copia idéntica en juego/vida.js de Isla y Huerto. */
import * as THREE from 'three';

const calma = matchMedia('(prefers-reduced-motion: reduce)').matches;
const rgb = c => { const k = new THREE.Color(c).convertLinearToSRGB(); return [k.r, k.g, k.b]; };
export function crearVida({ scene, renderer }) {
  let s = 9973; const az = (a = 0, b = 1) => { s = s * 16807 % 2147483647; return a + (b - a) * (s - 1) / 2147483646; };
  const u = { t: { value: 0 }, alto: { value: 700 }, centro: { value: new THREE.Vector3() }, viento: { value: 1 } }, todo = [];
  const instancias = (geo, n, attrs) => { const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; g.setAttribute('position', geo.attributes.position); for (const k in attrs) { const [d, f] = attrs[k], a = new Float32Array(n * d); for (let i = 0; i < n; i++) a.set(f(i), i * d); g.setAttribute(k, new THREE.InstancedBufferAttribute(a, d)); } g.instanceCount = n; return g; };
  const poner = (o, n) => { o.frustumCulled = false; scene.add(o); todo.push({ o, n }); return o; };

  /* Hojas o pétalos dentro de una caja que sigue al centro; al salir por un lado vuelven por el otro */
  function hojas(n, colores, [bx, by, bz], tam = 0.13, base = 0) {
    if (calma) return null; const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, -1, 0.55, 0.12, 0, -0.55, 0.12, 0, 0, 0, 1]), 3)); f.setIndex([0, 1, 2, 2, 1, 3]);
    return poner(new THREE.Mesh(instancias(f, n, { a: [4, () => [az(), az(), az(), az(0, 6.28)]], c: [4, i => [...rgb(colores[i % colores.length]), az(0.7, 1.3)]] }), new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...u, caja: { value: new THREE.Vector3(bx, by, bz) }, tam: { value: tam }, base: { value: base } },
      vertexShader: `attribute vec4 a,c;varying vec3 k;uniform float t,tam,base,viento;uniform vec3 centro,caja;
        void main(){float f=a.w,v=.6+c.w*.5;vec3 p=a.xyz*caja+vec3(t*1.1*viento*v+sin(t*.9+f)*.6,-t*.42*v,t*.35*viento+cos(t*.7+f*1.7)*.6);p=mod(p-centro+caja*.5,caja)-caja*.5+centro;p.y=mod(a.y*caja.y-t*.42*v,caja.y)+base;
        float e=t*(1.2+c.w)+f,cx=cos(e),sx=sin(e),cy=cos(e*.7+f),sy=sin(e*.7+f);vec3 q=position*tam*c.w;q.yz=mat2(cx,sx,-sx,cx)*q.yz;q.xz=mat2(cy,sy,-sy,cy)*q.xz;
        vec3 d=abs(p-centro)/caja*2.;float b=smoothstep(1.,.8,max(d.x,d.z))*smoothstep(0.,.12,(p.y-base)/caja.y)*smoothstep(1.,.85,(p.y-base)/caja.y);k=c.rgb*(.8+.25*cx);gl_Position=projectionMatrix*viewMatrix*vec4(p+q*b,1.);}`, fragmentShader: 'varying vec3 k;void main(){gl_FragColor=vec4(k,1.);}' })), n);
  }
  /* Aves y mariposas: dos alas que baten mientras dan vueltas. lista: [{ c:[x,y,z], r, v, tam, bate, color, loco }] */
  function alas(lista) {
    const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, -0.35, 1, 0, -0.1, 0, 0, 0.4, 0, 0, -0.35, 0, 0, 0.4, -1, 0, -0.1, 0.55, 0, 0.42, -0.55, 0, 0.42]), 3)); f.setIndex([0, 1, 2, 3, 4, 5, 2, 1, 6, 4, 7, 5]);
    return poner(new THREE.Mesh(instancias(f, lista.length, { a: [4, i => [...lista[i].c, az(0, 6.28)]], b: [4, i => [lista[i].r, lista[i].v * (calma ? 0.4 : 1), lista[i].tam, lista[i].bate]], c: [4, i => [...rgb(lista[i].color), lista[i].loco || 0]] }), new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: u,
      vertexShader: `attribute vec4 a,b,c;varying vec3 k;uniform float t;vec3 ruta(float h){return vec3(cos(h)*b.x+sin(h*2.7+a.w)*b.x*.25*c.w,sin(h*1.7+a.w)*b.x*.16+sin(h*6.)*.12*c.w,sin(h)*b.x*.75+cos(h*3.1)*b.x*.2*c.w);}
        void main(){float h=t*b.y+a.w;vec3 p=a.xyz+ruta(h),d=normalize(ruta(h+.03*sign(b.y))-ruta(h));float bat=sin(t*b.w+a.w*3.)*.9+.15;vec3 q=position*b.z;float x=abs(position.x)*b.z;q.y=x*sin(bat);q.x*=cos(bat);vec3 l=normalize(vec3(d.z,0.,-d.x));k=c.rgb*(.82+.25*bat);gl_Position=projectionMatrix*viewMatrix*vec4(p+l*q.x+vec3(0.,q.y,0.)-d*q.z,1.);}`, fragmentShader: 'varying vec3 k;void main(){gl_FragColor=vec4(k,1.);}' })), lista.length);
  }
  const puntos = (n, attrs, vs, extra = {}) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); for (const k in attrs) { const [d, f] = attrs[k], a = new Float32Array(n * d); for (let i = 0; i < n; i++) a.set(f(i), i * d); g.setAttribute(k, new THREE.BufferAttribute(a, d)); } const uf = { ...u, k: { value: 1 }, ...extra };
    const m = poner(new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: uf, vertexShader: 'attribute vec4 a,c;varying vec4 z;uniform float t,alto,k;uniform vec3 centro;' + vs, fragmentShader: 'varying vec4 z;uniform float cuerpo;void main(){float d=length(gl_PointCoord-.5)*2.;if(d>1.)discard;float h=(1.-d)*(1.-d)*z.a;gl_FragColor=vec4(z.rgb*h,h*cuerpo);}' })), n); m.fuerza = uf.k; return m; };
  const TAM = 'gl_PointSize=min(300.,s*alto*projectionMatrix[1][1]*.5/max(.1,-m.z));gl_Position=projectionMatrix*m;}';
  /* Motas que flotan y titilan: polen de día, luciérnagas al anochecer */
  const motas = (n, color, [bx, by, bz], tam, y0 = 0, titila = 1) => puntos(n, { a: [4, () => [az(), az(), az(), az(0, 6.28)]], c: [4, () => [...rgb(color), az(0.6, 1.4)]] },
    'uniform vec3 caja;uniform float y0,tam,tit;void main(){vec3 p=a.xyz*caja+vec3(sin(t*.31+a.w)*1.4+t*.12,sin(t*.47+a.w*2.)*.5,cos(t*.27+a.w*1.3)*1.4);p.xz=mod(p.xz-centro.xz+caja.xz*.5,caja.xz)-caja.xz*.5+centro.xz;p.y=a.y*caja.y+y0+sin(t*.47+a.w*2.)*.4;vec2 d=abs(p.xz-centro.xz)/caja.xz*2.;float s=tam*c.w,l=.5+.5*sin(t*(1.+tit*c.w)+a.w*5.);z=vec4(c.rgb,k*smoothstep(1.,.75,max(d.x,d.y))*mix(1.,l*l,min(1.,tit)));vec4 m=viewMatrix*vec4(p,1.);' + TAM,
    { caja: { value: new THREE.Vector3(bx, by, bz) }, y0: { value: y0 }, tam: { value: tam }, tit: { value: titila }, cuerpo: { value: 0.35 } });
  /* Humo de chimeneas: sube, se inclina con el viento y se deshace */
  const humo = (lugares, cada = 7) => puntos(lugares.length * cada, { a: [4, i => [...lugares[Math.floor(i / cada)], (i % cada) / cada]], c: [4, () => [0.93, 0.9, 0.92, az(0.8, 1.2)]] },
    'void main(){float f=fract(a.w+t*.11),s=(.3+f*1.1)*c.w;vec3 p=a.xyz+vec3(f*f*1.5+sin(t*.8+a.w*9.)*.12*f,f*2.1,0.);z=vec4(c.rgb,k*.55*smoothstep(0.,.15,f)*(1.-f));vec4 m=viewMatrix*vec4(p,1.);' + TAM, { cuerpo: { value: 1 } });
  /* Halos fijos para faroles y sol */
  const halos = (lugares, color, tam) => puntos(lugares.length, { a: [4, i => [...lugares[i], az(0, 6.28)]], c: [4, () => [...rgb(color), 1]] },
    'uniform float tam;void main(){float s=tam*(1.+sin(t*1.7+a.w)*.05);z=vec4(c.rgb,k);vec4 m=viewMatrix*vec4(a.xyz,1.);' + TAM, { tam: { value: tam }, cuerpo: { value: 0.1 } });

  const dim = new THREE.Vector2();
  function mover(dt, potencia = 1, centro) { u.t.value += Math.min(0.1, dt); renderer.getDrawingBufferSize(dim); u.alto.value = dim.y; if (centro) u.centro.value.copy(centro); u.viento.value = 1; for (const { o, n } of todo) { o.visible = potencia > 0 && !(o.fuerza && o.fuerza.value < 0.02); if (o.isMesh) o.geometry.instanceCount = Math.ceil(n * potencia); else o.geometry.setDrawRange(0, Math.ceil(n * potencia)); } }
  return { hojas, alas, motas, humo, halos, mover, az, calma, u };
}
