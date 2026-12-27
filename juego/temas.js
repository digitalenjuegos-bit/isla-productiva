/* Temas de desafío para la sala: composiciones propias en estilo de consola de 8 bits (dos ondas cuadradas, bajo triangular y percusión).
   Se calculan aquí, sin archivos ni grabaciones. Cada uno: 32 compases que se repiten sin corte. */
export const TEMAS = {
  d1: { nombre: 'Desafío', bpm: 150, acordes: ['Em Em C D Em G C B', 'C D Em Em C D B B'], voz: [
    ['E5:2 B4:2 E5:1 F#5:1 G5:2 F#5:2 E5:2 D5:2 B4:2', 'E5:3 G5:3 B5:4 A5:2 G5:2 F#5:2', 'G5:3 E5:3 C5:4 E5:2 G5:2 C6:2', 'B5:3 A5:3 F#5:4 D5:2 F#5:2 A5:2', 'B5:2 G5:2 E5:2 G5:2 B5:3 E6:3 D6:2', 'D6:3 B5:3 G5:4 B5:2 A5:2 G5:2', 'E5:2 G5:2 C6:4 B5:2 A5:2 G5:2 E5:2', 'F#5:4 D#5:4 F#5:2 A5:2 B5:4'],
    ['G5:6 E5:2 G5:4 C6:4', 'A5:6 F#5:2 A5:4 D6:4', 'B5:6 G5:2 E5:4 G5:4', 'B5:2 A5:2 G5:2 F#5:2 E5:4 -:4', 'C6:6 B5:2 A5:4 G5:4', 'A5:6 D6:2 C6:4 A5:4', 'B5:3 F#5:3 D#5:2 F#5:4 A5:4', 'B5:8 -:2 B4:2 D#5:2 F#5:2']] },
  d2: { nombre: 'A toda marcha', bpm: 164, acordes: ['Am F G Am Dm Am E E', 'F G C Am F G E E'], voz: [
    ['A4:1 C5:1 E5:2 A5:4 G5:2 E5:2 C5:2 E5:2', 'F5:3 A5:3 C6:4 A5:2 F5:2 C5:2', 'G5:3 D5:3 B4:4 D5:2 G5:2 B5:2', 'A5:4 E5:2 C5:2 E5:4 -:4', 'D5:2 F5:2 A5:2 D6:4 C6:2 A5:2 F5:2', 'E5:2 A5:2 C6:2 E6:4 C6:2 A5:2 E5:2', 'G#5:3 B5:3 E6:4 D6:2 B5:2 G#5:2', 'E5:4 F#5:2 G#5:2 B5:4 -:4'],
    ['A5:6 C6:6 F5:4', 'B5:6 D6:6 G5:4', 'E6:6 D6:2 C6:4 G5:4', 'A5:4 C6:4 E6:4 C6:4', 'F5:2 A5:2 C6:4 A5:2 C6:2 F6:4', 'G5:2 B5:2 D6:4 B5:2 D6:2 G6:4', 'E6:4 D6:4 B5:4 G#5:4', 'E5:2 G#5:2 B5:2 D6:2 E6:8']] },
  d3: { nombre: 'Duelo final', bpm: 172, acordes: ['Dm Dm A# C Gm Dm A A', 'A# C Dm F Gm A# A A'], voz: [
    ['D5:2 D5:1 F5:1 D5:2 A5:2 G5:2 F5:2 E5:2 C5:2', 'D5:2 D5:1 F5:1 A5:2 D6:4 C6:2 A5:2 F5:2', 'A#5:3 F5:3 D5:2 F5:4 A#5:4', 'G5:3 E5:3 C5:2 E5:4 G5:4', 'A#5:2 G5:2 D5:2 G5:2 A#5:4 D6:4', 'A5:2 F5:2 D5:2 F5:2 A5:4 D6:4', 'C#6:3 A5:3 E5:2 G5:4 E5:4', 'A5:2 -:2 A5:2 -:2 C#6:4 E6:4'],
    ['D6:8 C6:4 A#5:4', 'E6:8 D6:4 C6:4', 'F6:6 E6:2 D6:4 A5:4', 'C6:6 A5:2 F5:4 A5:4', 'A#5:4 D6:4 G5:4 A#5:4', 'D6:4 F6:4 A#5:4 D6:4', 'E6:3 C#6:3 A5:2 C#6:4 E6:4', 'A5:2 C#6:2 E6:2 G6:2 A6:8']] }
};
/* Música de mercado: marimba, bajo y maraca. La usan el juego fuera de la sala (sonido.js) y, para que suene igual en todos los equipos, la sala */
export const CORO = [0, 0, 5, 5, 7, 7, 0, 7], MEL = ['0.47.4.', '9.7.4.2.', '5.9.c.9.', '7.5.2...', '7.b.e.b.', '9.7.5.4.', '0.4.7.9.', '7...2...'];
export const NOMBRES = { mercado: 'Mercado', d1: 'Desafío', d2: 'A toda marcha', d3: 'Duelo final' };
export const HZ = 32000;
const N = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'], midi = n => N.indexOf(n.slice(0, -1)) + 12 * (Number(n.slice(-1)) + 1), hz = m => 440 * Math.pow(2, (m - 69) / 12);
const acorde = a => { const menor = a.endsWith('m'), r = N.indexOf(menor ? a.slice(0, -1) : a); return [r, r + (menor ? 3 : 4), r + 7]; };
export const duracion = id => { if (id === 'mercado') return Math.round(HZ * 30 / 104) * 128 / HZ; const paso = Math.round(HZ * 15 / TEMAS[id].bpm); return paso * 512 / HZ; };
/* Devuelve el tema como muestras. respiro(): pausa entre compases para no frenar el juego */
async function mercado(respiro) {
  const paso = Math.round(HZ * 30 / 104), L = paso * 128, S = new Float32Array(L), nota = n => 261.6 * Math.pow(2, n / 12); let sem = 7;
  const son = (en, f, dur, vol, tri) => { const k = Math.log(vol / 0.0004) / dur, d = f / HZ; let x = 0.25; for (let i = 0; i < dur * HZ; i++) { x += d; if (x >= 1) x -= 1; const s = i / HZ; S[(en + i) % L] += (tri ? 4 * Math.abs(x - 0.5) - 1 : Math.sin(6.2832 * d * i)) * vol * Math.min(1, i / 120) * Math.exp(-k * s); } };
  for (let i = 0; i < 128; i++) { const k = i >> 3 & 7, s = i & 7, m = MEL[k][s], b = CORO[k], en = i * paso;
    if (m && m !== '.') { const n = parseInt(m, 16) + (i >> 6 & 1 && s % 4 === 0 ? 12 : 0); son(en, nota(n), 0.32, 0.6); son(en, nota(n) * 4, 0.07, 0.15); }
    if (s === 0 || s === 3 || s === 6) son(en, nota(b - 24 + (s === 6 ? 7 : 0)), 0.49, 0.9, true);
    if (s === 2 || s === 5) [0, 4, 7].forEach(n => son(en, nota(b - 12 + n), 0.14, 0.17, true));
    let a = 0; for (let j = 0; j < HZ * 0.045; j++) { sem = sem * 16807 % 2147483647; const r = sem / 1073741823 - 1; S[(en + j) % L] += (r - a) * (s % 2 ? 0.05 : 0.09) * Math.exp(-j / HZ * 90); a = r; }
    if (respiro && s === 7) await respiro(); }
  return S;
}
export async function componer(id, respiro = null) {
  if (id === 'mercado') return mercado(respiro);
  const T = TEMAS[id], paso = Math.round(HZ * 15 / T.bpm), L = paso * 512, S = new Float32Array(L), blep = (t, d) => t < d ? (t /= d, t + t - t * t - 1) : t > 1 - d ? (t = (t - 1) / d, t * t + t + t + 1) : 0;
  const cuadrada = (en, largo, m, vol, ancho, cae, vib) => { const d0 = hz(m) / HZ, n = Math.floor(largo); let f = 0; for (let i = 0; i < n; i++) { const s = i / HZ, d = vib && s > 0.16 ? d0 * (1 + 0.006 * Math.sin(s * 38)) : d0; f += d; if (f >= 1) f -= 1; let y = (f < ancho ? 1 : -1) + blep(f, d) - blep((f - ancho + 1) % 1, d) - (2 * ancho - 1); S[(en + i) % L] += y * vol * Math.min(1, i / 60, (n - i) / 200) * (0.45 + 0.55 * Math.exp(-s * cae)); } };
  const triangulo = (en, largo, m, vol) => { const d = hz(m) / HZ, n = Math.floor(largo); let f = 0.25; for (let i = 0; i < n; i++) { f += d; if (f >= 1) f -= 1; S[(en + i) % L] += (4 * Math.abs(f - 0.5) - 1) * vol * Math.min(1, i / 50, (n - i) / 250); } };
  let sem = 7; const azar = () => (sem = sem * 16807 % 2147483647) / 1073741823 - 1;
  const bombo = en => { let f = 0; for (let i = 0; i < HZ * 0.13; i++) { const s = i / HZ; f += (48 + 130 * Math.exp(-s * 38)) / HZ; S[(en + i) % L] += Math.sin(f * 6.2832) * 0.5 * Math.exp(-s * 24); } };
  const caja = en => { let a = 0; for (let i = 0; i < HZ * 0.12; i++) { const s = i / HZ, r = azar(); a += (r - a) * 0.55; S[(en + i) % L] += (a * 0.34 + Math.sin(s * 1200) * 0.12 * Math.exp(-s * 40)) * Math.exp(-s * 26); } };
  const platillo = (en, vol, cae) => { let a = 0; for (let i = 0; i < HZ * 4 / cae; i++) { const r = azar(), y = r - a; a = r; S[(en + i) % L] += y * vol * Math.exp(-i / HZ * cae); } };
  for (let c = 0; c < 32; c++) {
    const parte = c >> 4, doble = (c >> 3 & 1) === 1, k = c % 8, en = c * 16 * paso, A = acorde(T.acordes[parte].split(' ')[k]); let p = 0;
    for (const x of T.voz[parte][k].split(' ')) { const [n, l] = x.split(':'), q = Number(l); if (n !== '-') { const t = en + p * paso, m = midi(n), largo = q * paso * 0.92; cuadrada(t, largo, m, 0.15, 0.25, 5, q > 3); cuadrada(t + 3 * paso, largo, m, 0.045, 0.125, 7, false); if (doble) cuadrada(t, largo, m - 12, 0.06, 0.5, 6, false); } p += q; }
    for (let s = 0; s < 16; s++) { const t = en + s * paso; cuadrada(t, paso * 0.8, 60 + A[s % 3] % 12 + (s % 6 > 2 ? 12 : 0), parte ? 0.05 : 0.036, 0.125, 16, false);
      const grave = 36 + A[0] % 12 - (A[0] % 12 > 7 ? 12 : 0); if (s % 4 !== 1) triangulo(t, paso * (s % 4 === 0 ? 1.7 : 0.85), grave + (s % 8 === 6 ? 12 : s % 8 === 7 ? 7 : 0), 0.27);
      const calma = parte && !doble; if (calma ? s === 0 || s === 8 : s % 8 === 0 || s === 6 || (doble && s === 14)) bombo(t); if (s % 8 === 4 || (k === 7 && s > 11)) caja(t); if (s % 2 === 0) platillo(t, s % 4 === 2 ? 0.045 : 0.028, 60); }
    if (k === 0) platillo(en, 0.07, 7); if (respiro) await respiro();
  }
  return S;
}
