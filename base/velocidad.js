/* Velocidad de respuesta: SOLO para el ranking, nunca para la nota.
   El reloj corre desde que aparece la pregunta hasta que el estudiante elige, con la hora del equipo: no se
   detiene al recargar ni al cambiar de pestaña. Solo suman los aciertos (marcar al azar no da ventaja) y cada
   uno tiene un máximo. Requiere en config.js la métrica METRICA y el ajuste AJUSTE (se elige por ADA en el panel).

     const vel = crearVelocidad({ sesion, st, guardar });        // st: el estado que el juego guarda
     card.append(vel.reloj(p.pos), …);                           // al mostrar la pregunta
     const r = vel.contar(() => sesion.responder(p.pos, i));     // al responder
     vel.interrumpir();                                          // el docente cerró la sala con la pregunta abierta
     sesion.terminar({ metricas: { ...vel.metrica(), … } });                                                     */
import { velocidadCuenta } from './logic.js';

const POR_DEFECTO = 90;
export function crearVelocidad({ sesion, st, guardar }) {
  const activa = velocidadCuenta(sesion.ajustes), limite = (Number(sesion.ajustes.velocidad) || POR_DEFECTO) * 1000;
  /* Partida empezada antes de existir este dato: no se puede comparar, queda sin tiempo */
  if (st.respMs === undefined) st.respMs = sesion.respondidas.length ? null : 0;
  let h = 0;
  const ms = () => st.abre ? Math.max(0, Math.min(limite, Date.now() - st.abre.t)) : 0;
  const parar = () => { clearInterval(h); st.abre = null; };
  return {
    activa,
    reloj(pos) {
      if (!st.abre || st.abre.pos !== pos || st.abre.t > Date.now()) { st.abre = { pos, t: Date.now() }; guardar(); }
      clearInterval(h);
      const e = document.createElement('span'); e.className = 'ev-reloj'; e.hidden = !activa;
      if (!activa) return e;
      e.style.cssText = 'float:right;font-weight:800;font-size:16px;font-variant-numeric:tabular-nums;color:#2b5fc4';
      const ver = () => { const s = Math.floor(ms() / 1000); e.textContent = '⏱ ' + s + ' s' + (s >= limite / 1000 ? ' (máximo)' : ''); };
      ver(); h = setInterval(ver, 250);
      return e;
    },
    contar(responder) { const t = ms(); parar(); const r = responder(); if (r.ok && st.respMs !== null) st.respMs += t; return r; },
    /* el rato que algo tapó la pregunta (el podio) no cuenta: desde = cuándo la tapó */
    descontar(desde) { if (st.abre) { st.abre.t += Date.now() - Math.max(desde, st.abre.t); guardar(); } },
    interrumpir: parar,
    metrica: () => st.respMs === null ? {} : { respuesta: Math.round(st.respMs) },
    texto() { if (st.respMs === null) return '—'; const s = Math.round(st.respMs / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
  };
}
