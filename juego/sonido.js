/* Sonidos propios, sintetizados con Web Audio (sin archivos de audio). */
import { LS } from '../base/config.js';

let ctx = null, mudo = localStorage.getItem(LS + 'mudo') === '1';
function ac() {
  if (!ctx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; ctx = new C(); ctx.addEventListener('statechange', () => { if (ctx.state === 'running') listosM.forEach(f => f()); }); }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
addEventListener('pointerdown', () => ac(), { once: true, capture: true });
addEventListener('keydown', () => ac(), { once: true, capture: true });

export const estaMudo = () => mudo;
export function alternarMudo() { mudo = !mudo; if (saleM) saleM.gain.value = mudo ? 0 : 1; localStorage.setItem(LS + 'mudo', mudo ? '1' : '0'); return mudo; }

function tono(f, dur, { tipo = 'sine', vol = 0.18, a = 0, fin = null } = {}) {
  const c = ac(); if (!c || mudo) return;
  const t = c.currentTime + a, o = c.createOscillator(), g = c.createGain();
  o.type = tipo; o.frequency.setValueAtTime(f, t); if (fin) o.frequency.exponentialRampToValueAtTime(fin, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
}
function ruido(dur, { vol = 0.25, corte = 1800, a = 0 } = {}) {
  const c = ac(); if (!c || mudo) return;
  const t = c.currentTime + a, n = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = b; f.type = 'lowpass'; f.frequency.value = corte; g.gain.value = vol;
  s.connect(f).connect(g).connect(c.destination); s.start(t);
}

export const sonar = {
  romper(duro) { ruido(0.16, { corte: duro ? 2600 : 1200, vol: 0.3 }); tono(duro ? 180 : 120, 0.12, { tipo: 'triangle', vol: 0.12, fin: 60 }); },
  recolectar() { tono(660, 0.08, { tipo: 'square', vol: 0.06 }); tono(990, 0.1, { tipo: 'square', vol: 0.06, a: 0.06 }); },
  poner() { tono(210, 0.09, { tipo: 'triangle', vol: 0.2, fin: 140 }); ruido(0.05, { corte: 900, vol: 0.12 }); },
  nada() { tono(160, 0.12, { tipo: 'sawtooth', vol: 0.05 }); },
  acierto() { [523, 659, 784].forEach((f, i) => tono(f, 0.16, { tipo: 'triangle', vol: 0.16, a: i * 0.09 })); },
  fallo() { tono(330, 0.18, { tipo: 'triangle', vol: 0.14 }); tono(247, 0.3, { tipo: 'triangle', vol: 0.14, a: 0.15 }); },
  lote() { tono(440, 0.08, { tipo: 'sine', vol: 0.12 }); tono(587, 0.12, { tipo: 'sine', vol: 0.12, a: 0.07 }); },
  proyecto() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tono(f, 0.2, { tipo: 'triangle', vol: 0.15, a: i * 0.1 })); ruido(0.4, { corte: 4000, vol: 0.08, a: 0.55 }); },
  nivel() { [392, 523, 659, 784, 1047].forEach((f, i) => tono(f, 0.25, { tipo: 'square', vol: 0.07, a: i * 0.12 })); },
  reloj() { tono(880, 0.05, { tipo: 'square', vol: 0.05 }); }
};

/* Salida para la música de la sala (musica.js): respeta el botón de sonido */
let saleM = null; const listosM = [];
export const salidaSonido = abrir => { if (abrir) ac(); if (!ctx) return null; if (!saleM) { saleM = ctx.createGain(); saleM.gain.value = mudo ? 0 : 1; saleM.connect(ctx.destination); } return { c: ctx, a: saleM }; };
export const alPreparar = f => { listosM.push(f); };
