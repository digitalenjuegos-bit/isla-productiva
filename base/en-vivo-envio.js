/* Pantalla en vivo de la sala, lado del estudiante. Mientras el docente lo mira, este equipo manda una imagen pequeña de su juego
   unas dos veces por segundo; si nadie lo mira no manda nada. Solo se copia el dibujo del juego (el lienzo): las preguntas, las
   opciones y todo lo escrito en la página quedan fuera. Un fallo de red se ignora y nunca frena la partida ni toca la nota.
     sala/viva/mira = "<jid>|<contador>"      lo escribe la página del docente; el contador cambia mientras sigue mirando
     sala/vista     = "<jid>|<n>|<fase>|data:image/jpeg;base64,…"      fase: 'lee' = tiene una ventana abierta (pregunta o mensaje) */
import { saveVista } from './store.js';
const OLVIDO = 20000, CADA = 400, LADO = 512, TOPE = 90000;
let mira = '', visto = 0, activa = false, n = Date.now() % 1e6, yo = '', pintor = null, tela = null;
const dormir = ms => new Promise(r => setTimeout(r, ms)), vigente = () => !!yo && mira.split('|')[0] === yo && performance.now() - visto < OLVIDO;
/* Para juegos sin lienzo propio: f(contexto, ancho, alto) dibuja lo que verá el docente */
export const pintarEnVivo = f => { pintor = f; };
export function atender(txt, id) { yo = id; if (txt !== mira) { mira = txt; visto = performance.now(); } if (vigente() && !activa) emitir(); }
function lienzo() {
  let mejor = null, area = 20000;
  document.querySelectorAll('canvas').forEach(c => { const r = c.getBoundingClientRect(), a = r.width * r.height; if (a > area * 1.02 && c.width && getComputedStyle(c).visibility !== 'hidden') { mejor = c; area = a; } });
  return mejor;
}
const fase = () => { const e = document.elementFromPoint(innerWidth / 2, innerHeight / 2); return e && e.closest('[id$=Card],[id$=Capa],[role=dialog],[role=alertdialog],[aria-modal=true],.ev-overlay') ? 'lee' : ''; };
/* El dibujo 3D solo existe en el mismo cuadro en que se pinta: se copia justo después. Si ese cuadro no se dibujó, sale vacío y se prueba con el siguiente */
function copiar() {
  return new Promise(listo => {
    let k = 0; const limite = setTimeout(() => { k = 99; listo(null); }, 1500), acaba = v => { clearTimeout(limite); listo(v); };
    const paso = () => {
      if (k++ > 8) return k < 99 ? acaba(null) : 0;
      try {
        const c = pintor ? null : lienzo(); if (!c && !pintor) return acaba(null);
        const w0 = c ? c.width : 640, h0 = c ? c.height : 360, z = Math.min(1, LADO / Math.max(w0, h0)), w = Math.round(w0 * z), h = Math.round(h0 * z);
        tela = tela || document.createElement('canvas'); if (tela.width !== w || tela.height !== h) { tela.width = w; tela.height = h; }
        const x = tela.getContext('2d', { willReadFrequently: true }); x.clearRect(0, 0, w, h); if (c) x.drawImage(c, 0, 0, w, h); else { x.save(); x.scale(z, z); pintor(x, w0, h0); x.restore(); }
        if (c && ![[.5, .5], [.25, .3], [.75, .7], [.5, .9]].some(([a, b]) => x.getImageData(w * a | 0, h * b | 0, 1, 1).data[3])) return requestAnimationFrame(paso);
        acaba(tela);
      } catch (e) { acaba(null); }
    };
    requestAnimationFrame(paso);
  });
}
async function emitir() {
  activa = true;
  try {
    while (vigente()) {
      const t = performance.now(), c = document.hidden ? null : await copiar();
      if (c && vigente()) { let d = c.toDataURL('image/jpeg', .5); if (d.length > TOPE) d = c.toDataURL('image/jpeg', .25); if (d.length < TOPE) try { await saveVista([yo, ++n, fase(), d].join('|')); } catch (e) { await dormir(2000); } }
      await dormir(Math.max(120, CADA - (performance.now() - t)));
    }
  } finally { activa = false; }
}
