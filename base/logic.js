/* Lógica pura de evaluación (sin DOM ni red): se prueba con Node (qa/logica-test.mjs).
   Extraída de Super Economía Kart y vuelta genérica. */

export const LETTERS = ['A', 'B', 'C', 'D'];

import { notaFinal, primeroNuevas, repartir } from './intentos.js';

/* ─── Nota ─── */
export function computeGrade(correct, total) {
  if (!(total > 0)) return 0;
  return Math.round(Math.min(10, Math.max(0, correct * 10 / total)) * 10) / 10;
}

/* ─── Utilidades ─── */
export function shuffle(arr, rnd = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
  return a;
}
export function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
export function normalizeName(s) { return String(s || '').toUpperCase().trim().replace(/\s+/g, ' '); }
export function slugify(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);
}
export function hashStr(s) {
  let h = 0x811c9dc5; const t = String(s);
  for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36);
}

/* «APELLIDOS, NOMBRES» → partes. Sin coma: los dos primeros como apellidos. */
export function parseName(fullName) {
  const s = String(fullName).trim();
  if (s.includes(',')) { const p = s.split(',').map(x => x.trim()); if (p.length === 2) return { lastname: p[0], name: p[1] }; }
  const t = s.split(/\s+/);
  const split = t.length <= 2 ? 1 : (t.length >= 5 ? 3 : 2);
  return { lastname: t.slice(0, split).join(' '), name: t.slice(split).join(' ') };
}
export function renderExplanation(text) {
  if (!text) return '';
  return String(text).split(/\n+/).map(s => s.trim()).filter(Boolean)
    .map(line => '<div class="exp-row">' + escapeHtml(line) + '</div>').join('');
}

/* ─── Plan de preguntas de un estudiante ───
   Sortea `cuantas` preguntas del banco y baraja las opciones de cada una (salvo las de
   «todas/ninguna de las anteriores»). Se guarda solo con índices para poder reanudar.
   vistas (Set de enunciados): en el segundo intento se eligen primero las que no salieron. */
export function correctIndexOf(q) { return (q.answer != null) ? Number(q.answer) : Number(q.correct); }
export function clampTarget(target, n, max) {
  const top = Math.min(max || n, n), t = Math.round(Number(target));
  return t >= 1 ? Math.min(t, top) : top;
}
/* reparto ({turno, semilla}): sin preguntas vistas ni reinicio, le toca su parte del banco (repartir en intentos.js) */
export function buildPlan(questions, cuantas, rnd = Math.random, vistas = null, reparto = null) {
  const elegidas = (!vistas && repartir(questions.length, cuantas, reparto)) || primeroNuevas(questions.map((_, i) => i), i => questions[i].q, vistas, a => shuffle(a, rnd)).slice(0, cuantas);
  return shuffle(elegidas, rnd).map(qi => {
    const q = questions[qi], ans = correctIndexOf(q);
    const order = q.noShuffle ? q.options.map((_, i) => i) : shuffle(q.options.map((_, i) => i), rnd);
    return { qi, order, answerIdx: order.indexOf(ans) };
  });
}
export function isValidPlan(plan, questions, cuantas) {
  return Array.isArray(plan) && plan.length === cuantas && plan.every(e => e && Number.isInteger(e.qi) && questions[e.qi] &&
    Array.isArray(e.order) && e.order.length === questions[e.qi].options.length);
}
export function questionView(questions, plan, pos) {
  const e = plan[pos], q = questions[e.qi];
  return { pos, id: q.id, q: q.q, options: e.order.map(i => q.options[i]), answerIdx: e.answerIdx, explanation: q.explanation || '', subtopic: q.subtopic || '' };
}

/* ─── Intentos ─── */
export function recordMatches(rec, normFull, course) {
  const a = normalizeName(((rec.student_lastname || '') + ' ' + (rec.student_name || '')).trim());
  const b = normalizeName(((rec.student_name || '') + ' ' + (rec.student_lastname || '')).trim());
  const c = normalizeName(((rec.student_lastname || '') + ', ' + (rec.student_name || '')).trim());
  if (!(a === normFull || b === normFull || c === normFull)) return false;
  return !(course && rec.course && normalizeName(rec.course) !== normalizeName(course));
}
export function isCompletedRow(r) { return !!(r && r.answers && r.answers.completed === true); }

/* ─── Fila de resultado (mismo esquema que el kart) ───
   answered: [{ pos, id, q, options, correctIdx, selectedIdx, ok, subtopic }] */
export function buildResultRow({ studentName, studentLastname, course, examId, answered, total, metricas, extra, timestamp }) {
  const correct = answered.filter(a => a.ok).length;
  return {
    student_name: studentName, student_lastname: studentLastname, course, exam_id: examId,
    score: correct, total, grade: computeGrade(correct, total), timestamp: timestamp || new Date().toISOString(), attempt: 1,
    answers: Object.assign({}, extra || {}, {
      completed: true, metricas: metricas || {},
      items: answered.map(a => ({ id: a.id, question: a.q, options: a.options, correct: a.correctIdx, selected: a.selectedIdx, ok: a.ok, topic: a.subtopic || '' }))
    })
  };
}

/* ─── Panel: promedios ─── */
export function courseAverages(rows) {
  const acc = {};
  rows.forEach(r => { const c = r.course || '—'; (acc[c] = acc[c] || { course: c, n: 0, sum: 0 }); acc[c].n++; acc[c].sum += notaFinal(r); });
  return Object.values(acc).sort((a, b) => a.course.localeCompare(b.course)).map(x => ({ course: x.course, n: x.n, avg: Math.round(x.sum / x.n * 100) / 100 }));
}

/* ─── Aiken (como Moodle) + línea opcional EXPLICACION: después de ANSWER: ─── */
const OPT_RE = /^([A-Za-z])\s*[.)]\s*(.*)$/;
const ANS_RE = /^ANSWER\s*:\s*([A-Za-z])\s*$/i;
const EXP_RE = /^(EXPLICACI[OÓ]N|EXPLICACION|FEEDBACK|RETROALIMENTACI[OÓ]N)\s*:\s*(.*)$/i;
const FIXED_RE = /\b(todas|ninguna|ambas|las\s+dos|las\s+tres)\b|\banteriores\b|\b(la\s+)?[a-d]\s+y\s+(la\s+)?[a-d]\b|\btanto\s+(la\s+)?[a-d]\s+como\b|\b(opci[oó]n|literal)\s+[a-d]\b|\ball of the above|\bnone of the above|\bboth\b/i;
export function parseAiken(text) {
  const lines = String(text || '').replace(/^﻿/, '').replace(/\r\n?/g, '\n').split('\n').map(l => l.replace(/\s+$/, ''));
  const questions = [], errors = [];
  let cur = null, n = 0, lastQ = null;
  const fail = (q, msg) => errors.push({ n: q ? q.n : n, line: q ? q.line : 0, msg, stem: q ? q.stem.join(' ').slice(0, 90) : '' });
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim(), ln = i + 1;
    if (!line) { if (cur && cur.opts.length) { fail(cur, 'falta la línea ANSWER: al final de la pregunta.'); cur = null; } continue; }
    const am = line.match(ANS_RE);
    if (am) {
      if (!cur) { errors.push({ n, line: ln, msg: 'hay una línea ANSWER: sin pregunta antes.', stem: '' }); continue; }
      const L2 = am[1].toUpperCase(), idx = cur.letters.indexOf(L2);
      if (cur.opts.length !== 4) fail(cur, 'tiene ' + cur.opts.length + ' opciones y se necesitan exactamente 4 (A, B, C y D).');
      else if (idx < 0) fail(cur, 'la respuesta "' + L2 + '" no es ninguna de las opciones.');
      else {
        const q = { id: String(cur.n), q: cur.stem.join(' ').replace(/\s+/g, ' ').trim(), options: cur.opts.slice(), answer: idx };
        if (cur.opts.some(o => FIXED_RE.test(o))) q.noShuffle = true;
        questions.push(q); lastQ = q;
      }
      cur = null; continue;
    }
    const em = line.match(EXP_RE);
    if (em && !cur) { if (lastQ) lastQ.explanation = em[2].trim(); continue; }
    const om = line.match(OPT_RE);
    if (cur && om && cur.stem.length) {
      const letter = om[1].toUpperCase(), expected = String.fromCharCode(65 + cur.opts.length);
      if (letter === expected) { cur.opts.push(om[2].trim()); cur.letters.push(letter); continue; }
    }
    if (cur && cur.opts.length) { cur.opts[cur.opts.length - 1] += ' ' + line; continue; }
    if (cur) { cur.stem.push(line); continue; }
    n++; cur = { n, line: ln, stem: [line], opts: [], letters: [] };
  }
  if (cur) fail(cur, cur.opts.length ? 'falta la línea ANSWER: al final de la pregunta.' : 'no tiene opciones A, B, C, D ni ANSWER:.');
  return { questions: questions.filter(q => q.q), errors };
}
export function toAiken(questions) {
  const one = t => String(t == null ? '' : t).replace(/\s*\n+\s*/g, ' ').trim();
  return (questions || []).map(q => [one(q.q)].concat(q.options.map((o, i) => 'ABCD'.charAt(i) + '. ' + one(o)), 'ANSWER: ' + 'ABCD'.charAt(correctIndexOf(q)))
    .concat(q.explanation ? ['EXPLICACION: ' + one(q.explanation)] : []).join('\n')).join('\n\n') + '\n';
}

/* ─── Ranking: aciertos (no se muestran) ↓ y luego las métricas del juego, en orden ─── */
export function shortName(r) {
  const first = String(r.student_name || '').trim().split(/\s+/)[0] || '';
  const ini = String(r.student_lastname || '').trim().charAt(0);
  return (first + (ini ? ' ' + ini + '.' : '')).trim() || 'Jugador';
}
export function metricOf(r, clave) {
  const v = Number(r && r.answers && r.answers.metricas && r.answers.metricas[clave]);
  return Number.isFinite(v) ? v : null;
}
/* Velocidad de respuesta: el docente puede no contarla en una ADA (ajuste «velocidad» = 'no') */
export const velocidadCuenta = ajustes => !(ajustes && ajustes.velocidad === 'no');
export const metricasDe = (metricas, ajustes) => (metricas || []).filter(m => m.clave !== 'respuesta' || velocidadCuenta(ajustes));
export function rankRows(rows, metricas = []) {
  const list = (rows || []).filter(isCompletedRow).map(r => ({ row: r, name: shortName(r), course: r.course || '', grade: r.answers.incompleto && r.answers.preguntas_ada ? computeGrade(Number(r.score || 0), r.answers.preguntas_ada) : Number(r.grade || 0),   /* incompleta: cuenta sobre todas las preguntas */
    m: Object.fromEntries(metricas.map(x => [x.clave, metricOf(r, x.clave)])) }));
  const key = (x, met) => { const v = x.m[met.clave]; if (v == null) return Infinity; return met.orden === 'desc' ? -v : v; };
  const cmp = (a, b) => (b.grade - a.grade) || metricas.reduce((d, met) => { if (d) return d; const x = key(a, met), y = key(b, met); return x === y ? 0 : x - y; }, 0);   /* sin dato en ambos: empate, no NaN */
  list.sort((a, b) => cmp(a, b) || a.name.localeCompare(b.name));
  let prev = null;
  list.forEach((x, i) => { x.pos = prev && cmp(prev, x) === 0 ? prev.pos : i + 1; prev = x; });
  return list;
}
export function fmtMs(ms) {
  if (!(ms > 0)) return '—';
  const t = Math.round(ms), m = Math.floor(t / 60000), s = Math.floor(t / 1000) % 60;
  return m + ':' + String(s).padStart(2, '0') + '.' + String(t % 1000).padStart(3, '0');
}
export function fmtMetric(v, met) {
  if (v == null) return '—';
  return met.formato === 'tiempo' ? fmtMs(v) : String(Math.round(v * 100) / 100).replace('.', ',');
}
export function studentKeyOf(r) { return normalizeName((r.student_lastname || '') + ', ' + (r.student_name || '')); }

/* ─── Análisis por pregunta: agrupa por texto (las opciones se barajan por estudiante) ─── */
export function itemAnalysis(rows) {
  const map = new Map();
  (rows || []).filter(isCompletedRow).forEach(r => (r.answers.items || []).forEach(it => {
    const q = String(it.question || '').trim(); if (!q) return;
    const opts = Array.isArray(it.options) ? it.options : [];
    let e = map.get(q);
    if (!e) { e = { question: q, topic: it.topic || '', correctText: opts[it.correct] != null ? String(opts[it.correct]) : '', n: 0, ok: 0, wrong: new Map() }; map.set(q, e); }
    e.n++;
    if (it.ok) e.ok++;
    else { const t = opts[it.selected] != null ? String(opts[it.selected]) : '(sin respuesta)'; e.wrong.set(t, (e.wrong.get(t) || 0) + 1); }
  }));
  return [...map.values()].map(e => {
    const top = [...e.wrong.entries()].sort((a, b) => b[1] - a[1])[0] || null;
    return { question: e.question, topic: e.topic, correctText: e.correctText, n: e.n, ok: e.ok, pct: e.n ? Math.round(e.ok / e.n * 100) : 0, topWrong: top ? top[0] : '', topWrongN: top ? top[1] : 0 };
  }).sort((a, b) => a.pct - b.pct || b.n - a.n || a.question.localeCompare(b.question));
}

/* ─── Nóminas pegadas desde Word, Excel, Idukay o PDF → «APELLIDOS, NOMBRES» ───
   Quita números de fila, cédulas, correos y encabezados (nunca se guardan). */
const HEADER_RE = /^(n[º°o]?\.?|#|apellidos?|nombres?|apellidos? y nombres?|nombres? y apellidos?|estudiantes?|alumnos?|c[eé]dula|correo|email|curso|paralelo)$/i;
export function parseRosterText(text) {
  const students = [], skipped = [], seen = new Set(), dupes = [];
  String(text || '').split(/\r?\n/).forEach((raw, i) => {
    const line = raw.replace(/ /g, ' ').trim(); if (!line) return;
    let cells = /[\t;]/.test(line) ? line.split(/[\t;]/) : [line];
    cells = cells.map(c => c.trim().replace(/^"|"$/g, '').trim())
      .map(c => c.replace(/^\d{1,3}\s*[.)\-–]?\s+(?=\D)/, ''))
      .map(c => c.replace(/\S+@\S+/g, '').replace(/\b\d{9,13}\b/g, '').trim())
      .filter(c => c && !/^[\d.,\-–\s]+$/.test(c));
    if (!cells.length) return;
    if (cells.every(c => HEADER_RE.test(c.replace(/[:.]$/, '')))) { skipped.push({ line: i + 1, why: 'encabezado' }); return; }
    let lastname, name;
    if (cells.length >= 2) { lastname = cells[0]; name = cells[1]; if (lastname.includes(',')) { const p = parseName(lastname); lastname = p.lastname; name = p.name || name; } }
    else { const p = parseName(cells[0]); lastname = p.lastname; name = p.name; }
    lastname = normalizeName(lastname).replace(/,/g, ''); name = normalizeName(name).replace(/,/g, '');
    if (!lastname || !/[A-ZÁÉÍÓÚÑÜ]/.test(lastname)) { skipped.push({ line: i + 1, why: 'sin nombre' }); return; }
    const full = name ? lastname + ', ' + name : lastname, k = slugify(full);
    if (seen.has(k)) { dupes.push({ line: i + 1, full }); return; }
    seen.add(k); students.push(full);
  });
  return { students, skipped, dupes };
}
export function courseName(level, paralelo) { return paralelo ? level + ' ' + paralelo : level; }
export function periodKey(label) { return slugify(label) || 'periodo'; }
export function splitFull(full) {
  const s = String(full).trim(), i = s.indexOf(',');
  return i > 0 ? { lastname: s.slice(0, i).trim(), name: s.slice(i + 1).trim() } : { lastname: s, name: '' };
}
