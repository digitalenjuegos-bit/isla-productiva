/* Poner nota a un intento sin terminar, desde el panel (INTENTOS EN CURSO) o al terminar la clase en la sala.
   sobre 'total': lo que falta cuenta como no respondido · sobre 'respondidas': aciertos ÷ respondidas × 10.
   No lleva las métricas del juego (altura, tiempo…): la partida quedó a medias y no se puede comparar. */
import { JUEGO } from './config.js';
import * as Store from './store.js';
import * as I from './intentos.js';
import * as L from './logic.js';
import { RESULT_PREFIX } from './exam.js';
import { volver } from './salidas.js';
import { idJugador } from './sala.js';

const respuestas = a => { const rec = I.desempaquetar(a); return rec ? (rec.answered || []).filter(x => x && typeof x === 'object') : []; };

export async function calificarIntento({ examId, avance: a, titulo = '', periodo = '', sobre = 'total', sala = '' }) {
  const rec = I.desempaquetar(a); if (!rec) throw new Error('el avance no se pudo leer');
  const answered = respuestas(a), ada = Number(a.total) || answered.length, total = sobre === 'respondidas' ? answered.length : ada, code = examId.slice(RESULT_PREFIX.length);
  if (sobre === 'respondidas' && !total) throw new Error('no respondió ninguna pregunta');
  const extra = { game: JUEGO.id, periodo, exam_title: titulo || code, exam_code: code, incompleto: answered.length < ada, respondidas: answered.length, preguntas_ada: ada, nota_sobre: sobre, calificado_por_docente: new Date().toISOString() };
  if (sala) extra.sala = sala;
  if (rec.salidas) extra.salidas = volver(rec.salidas, Date.now(), true);
  extra.descuento = I.descuentoDe(examId, extra.salidas) || undefined;
  let final = L.buildResultRow({ studentName: a.student_name, studentLastname: a.student_lastname, course: a.course, examId, answered, total, extra });
  if ((a.intento || 1) === 2) {
    const base = (await Store.listResults(examId)).filter(L.isCompletedRow).find(r => Store.studentKey(r) === a.id);
    if (!base) throw new Error('no se encontró la nota del primer intento');
    final = I.combinar(base, final);
  }
  const r = await I.guardarNota(Store, final);
  if (!r.nueva) throw new Error('ese intento ya tenía nota');
  await Store.deleteAvance(examId, a.id).catch(() => {});
  return r.fila;
}

/* Para la sala (sala.html): quién quedó a medias y qué nota le toca sobre lo respondido.
   Solo quienes estuvieron en la sala, o los de ese curso que jugaron sin ella mientras estuvo abierta: no toca intentos de otros días */
export function calificador() {
  const titulos = new Map(); let periodo = '';
  return {
    async listar({ ada, curso, desde, jugadores }) {
      if (!titulos.size) { (await Store.listBanks().catch(() => [])).forEach(b => titulos.set(b.code, b.title)); try { const k = await Store.getActivePeriod(), p = k && await Store.getPeriod(k); periodo = (p && p.label) || ''; } catch (e) {} }
      const ex = RESULT_PREFIX + ada, [av, filas] = await Promise.all([Store.listAvances(ex), Store.listResults(ex)]), en = new Set(jugadores);
      return I.enCurso(av, filas.filter(L.isCompletedRow), Store.studentKey)
        .filter(a => en.has(idJugador(a.course, a.student_lastname, a.student_name)) || (curso && a.course === curso && Date.parse(a.actualizado) >= desde))
        .map(a => { const r = respuestas(a), ok = r.filter(x => x.ok).length;
          return { id: a.id, nombre: ((a.student_lastname || '') + ' ' + (a.student_name || '')).trim(), curso: a.course, intento: a.intento || 1, respondidas: r.length, aciertos: ok, total: Number(a.total) || r.length, nota: r.length ? L.computeGrade(ok, r.length) : null, avance: a }; })
        .sort((x, y) => x.nombre.localeCompare(y.nombre));
    },
    registrar: (ada, x, sala) => calificarIntento({ sala, examId: RESULT_PREFIX + ada, avance: x.avance, titulo: titulos.get(ada) || '', periodo, sobre: 'respondidas' })
  };
}
