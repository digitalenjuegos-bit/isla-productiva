/* Celebración al responder: estallido de luz desde la respuesta correcta, el personaje asoma y festeja, y crece con la racha.
   Solo se ve: ocurre cuando la respuesta ya está guardada, no tapa botones ni frena al estudiante. Copia idéntica en cada juego. */
const calma = matchMedia('(prefers-reduced-motion: reduce)').matches;
const CSS = `.cel-lienzo,.cel-borde,.cel-figura,.cel-racha{position:fixed;pointer-events:none;z-index:80}.cel-lienzo{inset:0;width:100%;height:100%}
.cel-borde{inset:0;opacity:0;box-shadow:inset 0 0 min(16vw,150px) var(--c);animation:cel-borde 1.3s ease-out}@keyframes cel-borde{18%{opacity:.75}100%{opacity:0}}
.cel-figura{width:var(--t);height:var(--t);transform-origin:50% 100%;animation:cel-sube 2.3s cubic-bezier(.3,1.5,.5,1) both}.cel-figura i{display:block;width:100%;height:100%;background-size:1600% 100%;animation:cel-cuadros .95s steps(15) infinite}
@keyframes cel-cuadros{to{background-position:100% 0}}@keyframes cel-sube{0%{transform:translateY(60%) scale(.3);opacity:0}16%{transform:none;opacity:1}84%{transform:none;opacity:1}100%{transform:translateY(30%) scale(.6);opacity:0}}
.cel-racha{font:900 clamp(15px,2vw,24px)/1 var(--ev-fuente,system-ui);color:#fff;background:linear-gradient(120deg,var(--c),#ff5c8a);padding:9px 16px;border-radius:99px;box-shadow:0 6px 20px rgba(20,35,61,.35);white-space:nowrap;animation:cel-racha 2.3s cubic-bezier(.3,1.6,.5,1) both}
@keyframes cel-racha{0%{transform:scale(0) rotate(-12deg)}18%,84%{transform:rotate(-3deg);opacity:1}100%{transform:scale(.8);opacity:0}}
.cel-bien{animation:cel-bien .7s ease-out}@keyframes cel-bien{0%{box-shadow:0 0 0 0 rgba(59,178,115,.75)}35%{transform:scale(1.025)}100%{box-shadow:0 0 0 16px rgba(59,178,115,0)}}
.cel-mal{animation:cel-mal .32s ease-out}@keyframes cel-mal{25%{transform:translateX(-5px)}60%{transform:translateX(4px)}}
@media (prefers-reduced-motion:reduce){.cel-figura,.cel-racha{animation:cel-quieto 2.3s both}.cel-figura i,.cel-borde,.cel-bien,.cel-mal{animation:none}@keyframes cel-quieto{0%,100%{opacity:0}12%,85%{opacity:1}}}`;
const COLOR = ['#3bb273', '#3bb273', '#29b6d8', '#ffb020', '#ff7a3d', '#ff4d8d'], CONFETI = ['#ffd23f', '#ff5c8a', '#3fd0c9', '#7ee36b', '#8f7bff', '#ffffff'];

/* figura(): ruta de una tira de 16 cuadros, o nada si el personaje ya se ve en el juego */
export function crearCelebracion({ figura = () => null } = {}) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
  let racha = 0, lienzo = null, ctx = null, ps = [], anillos = [], antes = 0, lento = false, quitar = [];
  const caja = (clase, estilo = {}) => { const d = document.createElement('div'); d.className = clase; d.setAttribute('aria-hidden', 'true'); for (const k in estilo) k.startsWith('--') ? d.style.setProperty(k, estilo[k]) : d.style[k] = estilo[k]; document.body.append(d); const h = setTimeout(() => d.remove(), 2400); quitar.push(() => { clearTimeout(h); d.remove(); }); return d; };
  function limpiar() { quitar.forEach(f => f()); quitar = []; ps = []; anillos = []; }
  function cuadro(t) {
    if (!lienzo) return; const real = t - antes, dt = Math.min(0.04, real / 1000); antes = t; if (real > 45 && real < 400) lento = true;
    ctx.clearRect(0, 0, lienzo.width, lienzo.height);
    for (const a of anillos) { a.t += dt; const u = a.t / a.vida; if (u < 0 || u >= 1) continue; ctx.globalAlpha = (1 - u) * 0.8; ctx.strokeStyle = a.c; ctx.lineWidth = 14 * (1 - u) + 1; ctx.beginPath(); ctx.arc(a.x, a.y, a.r * (1 - Math.pow(1 - u, 3)), 0, 7); ctx.stroke(); }
    for (const p of ps) { p.t += dt; const u = p.t / p.vida; if (u < 0 || u >= 1) continue; p.vx *= 1 - dt * 1.7; p.vy = p.vy * (1 - dt * 1.7) + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; ctx.globalAlpha = 1 - u * u; ctx.fillStyle = p.c;
      if (p.luz) { ctx.globalAlpha *= 0.35; ctx.beginPath(); ctx.arc(p.x, p.y, p.s * 2.1 * (1 - u * 0.6), 0, 7); ctx.fill(); ctx.globalAlpha = 1 - u * u; ctx.beginPath(); ctx.arc(p.x, p.y, p.s * 0.8 * (1 - u * 0.6), 0, 7); ctx.fill(); }
      else { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a + p.t * p.w); ctx.scale(1, Math.cos(p.t * 9 + p.a)); ctx.fillRect(-p.s, -p.s * 0.55, p.s * 2, p.s * 1.1); ctx.restore(); } }
    ps = ps.filter(p => p.t < p.vida); anillos = anillos.filter(a => a.t < a.vida);
    if (ps.length || anillos.length) requestAnimationFrame(cuadro); else { lienzo.remove(); lienzo = null; }
  }
  function estallido(x, y, n, f, color, espera = 0) {
    if (calma) return; if (lento) n = Math.round(n * 0.4);
    if (!lienzo) { lienzo = document.createElement('canvas'); lienzo.className = 'cel-lienzo'; lienzo.width = innerWidth; lienzo.height = innerHeight; document.body.append(lienzo); ctx = lienzo.getContext('2d'); antes = performance.now(); requestAnimationFrame(cuadro); }
    anillos.push({ x, y, r: 90 + 60 * f, c: color, t: -espera, vida: 0.6 });
    for (let k = 0; k < n; k++) { const a = Math.random() * 6.283, v = (130 + Math.random() * 420) * f, luz = k % 5 < 2; ps.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 170 * f, g: luz ? 180 : 620, t: -espera, vida: 0.7 + Math.random() * 0.8, s: luz ? 3 + Math.random() * 4 : 4 + Math.random() * 5, c: luz ? (k % 2 ? '#fff2b0' : color) : CONFETI[k % 6], luz, a, w: (Math.random() - 0.5) * 14 }); }
  }
  function acertar(boton, tarjeta) { racha++; limpiar(); queueMicrotask(() => festejar(boton, tarjeta)); return racha; }   /* se mide cuando la tarjeta ya creció con la explicación */
  function festejar(boton, tarjeta) {
    const g = Math.min(5, racha), c = COLOR[g], b = boton.getBoundingClientRect(), t = tarjeta.getBoundingClientRect(), y = Math.max(20, Math.min(innerHeight - 20, b.top + b.height / 2));
    boton.classList.add('cel-bien'); estallido(b.left + b.width / 2, y, 34 + g * 16, 0.75 + g * 0.09, c);
    if (g >= 3) { caja('cel-borde', { '--c': c }); estallido(innerWidth * 0.12, innerHeight * 0.42, 24, 0.9, c, 0.18); estallido(innerWidth * 0.88, innerHeight * 0.42, 24, 0.9, c, 0.32); }
    if (g >= 5) estallido(innerWidth / 2, innerHeight * 0.22, 50, 1.25, '#ffd23f', 0.5);
    const src = figura(), lado = Math.round(Math.min(150, innerWidth * 0.27) * (0.86 + g * 0.05)), alto = Math.max(4, t.top - lado * 0.8);
    if (src) { const d = caja('cel-figura', { '--t': lado + 'px', left: Math.min(innerWidth - lado - 4, t.right - lado * 0.95) + 'px', top: alto + 'px' }), i = document.createElement('i'); i.style.backgroundImage = `url("${src}")`; d.append(i); }
    if (racha >= 2) { const d = caja('cel-racha', { '--c': c }); d.textContent = racha + ' aciertos seguidos' + (g >= 5 ? ' · ¡Imparable!' : g >= 3 ? ' · ¡Qué racha!' : ''); d.style.left = Math.max(6, t.left + 6) + 'px'; d.style.top = Math.max(6, t.top - 50) + 'px'; }
  }
  /* Al fallar: un gesto breve en la opción elegida y un brillo suave en la correcta, sin nada más */
  function fallar(elegida, correcta) { racha = 0; limpiar(); elegida.classList.add('cel-mal'); correcta?.classList.add('cel-bien'); }
  return { acertar, fallar, limpiar, get racha() { return racha; } };
}
