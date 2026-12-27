/* Panel docente genérico (docente.html). Extraído del panel de Super Economía Kart.
   Notas, tema en juego, curso habilitado y ajustes son de ESTE juego; bancos, nóminas
   y clave se comparten con todos los juegos. */
import { JUEGO, LEVELS } from './config.js';
import * as Store from './store.js';
import * as L from './logic.js';
import * as I from './intentos.js';
import { RESULT_PREFIX, shortLink, longLink, gameBaseUrl } from './exam.js';
import { loadNomina } from './nomina.js';
import { calificarIntento } from './cierre.js';
import { botonCerrarIntentos } from './cerrar-intentos.js';
import { resumen as salidasDe, fmtFuera, leer as leerSalidas } from './salidas.js';
import { iniciarIdukay } from './idukay-panel.js';
import { cuidarSala } from './olvido.js';
import { iniciarTareas } from './tareas-panel.js';
import { toca } from './tareas.js';
import { enlazarLibreta } from './resguardo.js';
import { fmtFecha } from './tareas.js';
import { puerta, salirGoogle } from './acceso.js';
import { sha256, keyOk, sessionOk, setSessionKey } from './clave.js';

const $ = id => document.getElementById(id);
const esc = L.escapeHtml;
const PARAMS = new URLSearchParams(location.search);
let MET = JUEGO.metricas || [];   /* cambia con el ajuste «velocidad» de la ADA abierta */
function usarAjustes(st) { const m = L.metricasDe(JUEGO.metricas, st), cambio = m.length !== MET.length; MET = m; if (cambio) renderRows(); }
let banks = [], code = '', rows = [], activeCode = null, activeCourse = null;
let ROSTER = {}, PERIOD = '', PERIOD_KEY = '';
let pestTareas = null;   /* pestaña TAREAS, solo con JUEGO.tareas. En `banks`, una tarea es una evaluación más, con b.tarea */

function toastT(m) { let t = $('ev-toast'); if (!t) { t = document.createElement('div'); t.id = 'ev-toast'; document.body.appendChild(t); } t.textContent = m; t.classList.add('show'); clearTimeout(toastT.h); toastT.h = setTimeout(() => t.classList.remove('show'), 2800); }
/* Confirmación con doble clic (sin confirm(), que algunos navegadores bloquean) */
function arm(btn, fn) {
  if (btn.dataset.armed === '1') { btn.dataset.armed = '0'; btn.textContent = btn.dataset.label; fn(); return; }
  btn.dataset.label = btn.textContent; btn.dataset.armed = '1'; btn.textContent = '¿CONFIRMAR?';
  setTimeout(() => { if (btn.dataset.armed === '1') { btn.dataset.armed = '0'; btn.textContent = btn.dataset.label; } }, 3000);
}
function copy(text, btn) {
  const done = () => { const t = btn.textContent; btn.textContent = '¡COPIADO!'; setTimeout(() => { btn.textContent = t; }, 1500); };
  (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(done, () => { const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (e) {} ta.remove(); });
}
const examId = () => code ? RESULT_PREFIX + code : '';
const bank = c => banks.find(b => b.code === c);
const label = b => (b.level ? b.level + ' · ' : '') + (b.title || b.code) + (b.tarea ? ' · ' + b.tarea.cursos.join(', ') + ' · cierra ' + fmtFecha(b.tarea.fin) : '');
const withDb = q => { if (PARAMS.get('db')) q.set('db', PARAMS.get('db')); return q; };

/* ══════════ Clave ══════════ */
async function login(e) {
  e && e.preventDefault();
  const k = $('pKey').value.trim(); if (!k) return;
  if (!(await keyOk(k))) { $('pKeyErr').textContent = 'Clave incorrecta.'; $('pKey').select(); return; }
  setSessionKey(k); start();
}
async function changeKey() {
  const a = $('newKey1').value.trim(), b = $('newKey2').value.trim(), m = $('keyMsg');
  if (a.length < 6) { m.className = 'ev-bad'; m.textContent = 'La clave nueva debe tener al menos 6 caracteres.'; return; }
  if (a !== b) { m.className = 'ev-bad'; m.textContent = 'Las dos claves no coinciden.'; return; }
  try { await Store.saveTeacherHash(await sha256(a)); setSessionKey(a); $('newKey1').value = $('newKey2').value = ''; m.className = 'ev-good'; m.textContent = '✔ Clave cambiada en todos los juegos.'; }
  catch (e) { m.className = 'ev-bad'; m.textContent = 'No se pudo guardar (' + e.message + ').'; }
}

/* ══════════ Evaluaciones, tema en juego y curso habilitado ══════════ */
function renderExams() {
  const sel = $('pExam');
  if (!banks.length) { sel.innerHTML = '<option value="">(no hay bancos todavía: súbelos en NUEVA ADA)</option>'; code = ''; }
  else {
    sel.innerHTML = banks.map(b => '<option value="' + esc(b.code) + '">' + (b.code === activeCode ? '⭐ ' : '') + esc(label(b)) + (b.tarea ? '' : ' (' + b.total + ' preguntas)') + '</option>').join('');
    if (!bank(code)) code = bank(activeCode) ? activeCode : banks[0].code;
    sel.value = code;
  }
  $('activeName').textContent = activeCode ? (bank(activeCode) ? label(bank(activeCode)) : activeCode + ' (no encontrado)') : 'ninguno (los estudiantes verán un aviso)';
  const tar = !!(bank(code) || {}).tarea; $('btnSetActive').disabled = !code || code === activeCode || tar;
  $('btnSetActive').textContent = code && code === activeCode ? '⭐ ESTE ES EL TEMA EN JUEGO' : '⭐ PONER COMO TEMA EN JUEGO';
  ['btnCopyExamLink', 'btnTest', 'btnLive', 'btnEditBank', 'btnForget'].forEach(id => { $(id).disabled = !code; });
  if (tar) $('btnEditBank').disabled = true;   /* la tarea tiene su propia copia del banco */
  $('btnForget').textContent = tar ? 'BORRAR ESTA TAREA Y SUS NOTAS' : 'QUITAR DE ESTE JUEGO'; $('btnSala').hidden = !JUEGO.sala || tar;
}
function renderCourse() {
  const list = Object.keys(ROSTER).sort();
  if (activeCourse && !list.includes(activeCourse)) list.push(activeCourse);
  $('activeCourse').innerHTML = '<option value="">Todos los cursos</option>' + list.map(c => '<option value="' + esc(c) + '">' + esc(c) + (ROSTER[c] ? ' (' + ROSTER[c].length + ')' : ' (sin nómina)') + '</option>').join('');
  $('activeCourse').value = activeCourse || '';
}
async function refreshMeta() {
  const [b, a, c, ts] = await Promise.all([Store.listBanks().catch(() => []), Store.getActive().catch(() => null), Store.getActiveCourse().catch(() => null), JUEGO.tareas ? Store.listTareas().catch(() => []) : []]);
  banks = b.concat(ts.map(t => ({ code: t.id, title: 'Tarea · ' + t.titulo, level: t.nivel, total: t.total, tarea: t }))); activeCode = a; activeCourse = c;
  renderExams(); renderCourse();
}

/* ══════════ Ajustes ══════════ */
function buildExtra() {
  $('setExtra').innerHTML = (JUEGO.ajustesExtra || []).map(a => '<label>' + esc(a.etiqueta) + ' <select data-extra="' + esc(a.clave) + '">' +
    a.opciones.map(o => '<option value="' + esc(o[0]) + '">' + esc(o[1]) + '</option>').join('') + '</select></label>').join('');
  $('setExtra').querySelectorAll('select').forEach(s => s.addEventListener('change', saveSettings));
  $('setQuestions').max = String(JUEGO.maxPreguntas);
}
async function loadSettings() {
  $('setSaved').textContent = '';
  if (!code) return;
  const b = bank(code), max = Math.min(JUEGO.maxPreguntas, (b && b.total) || JUEGO.maxPreguntas);
  $('setQuestions').placeholder = 'todas (' + max + ')'; $('setQuestions').max = String(max); $('setQuestions').disabled = !!(b && b.tarea);
  try {
    const st = await Store.getSettings(examId());
    usarAjustes(st);
    $('setRanking').value = st.ranking === 'off' ? 'off' : 'visible';
    $('setOpen').value = st.open === false ? '0' : '1';
    $('setQuestions').value = st.questions ? String(st.questions) : '';
    $('setExtra').querySelectorAll('[data-extra]').forEach(s => { s.value = String(st[s.dataset.extra]); });
  } catch (e) { $('setSaved').textContent = 'No se pudieron leer los ajustes.'; }
}
async function saveSettings() {
  if (!code) return;
  const st = { ranking: $('setRanking').value, open: $('setOpen').value === '1', questions: ((bank(code) || {}).tarea || {}).cuantas || Number($('setQuestions').value) || null };
  $('setExtra').querySelectorAll('[data-extra]').forEach(s => { st[s.dataset.extra] = s.value; });
  $('setSaved').textContent = 'Guardando…';
  try { await Store.saveSettings(examId(), st); usarAjustes(st); $('setSaved').textContent = '✔ Guardado'; } catch (e) { $('setSaved').textContent = 'No se pudo guardar (' + e.message + ').'; }
}

/* ══════════ Notas ══════════ */
const filtered = () => { const f = $('pFilter').value; return f ? rows.filter(r => (r.course || '') === f) : rows; };
let extras = {};
async function cargarExtras() { const ex = examId(); const x = await Store.listExtras(ex).catch(() => ({})); if (ex === examId()) extras = x; }
async function loadRows() {
  if (!code) { rows = []; renderRows(); return; }
  $('pTable').innerHTML = '<p class="ev-help">Cargando notas…</p>'; aMedias = [];
  try { extras = {}; const [l] = await Promise.all([Store.listResults(examId()), cargarExtras()]); rows = l.filter(L.isCompletedRow).sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp))); }
  catch (e) { rows = []; $('pTable').innerHTML = '<p class="ev-bad">Error de conexión con el servidor.</p>'; return; }
  renderRows(); loadEnCurso();
}
/* Intentos empezados y sin terminar: quién va por dónde, con botón para reiniciar */
let avisoCierre = '';
async function loadEnCurso() {
  const ex = examId(), box = $('pCurso'); let av;
  try { av = await Store.listAvances(ex); } catch (e) { box.innerHTML = '<p class="ev-bad">No se pudieron leer los intentos en curso.</p>'; return; }
  if (ex !== examId()) return;
  const list = I.enCurso(av, rows, Store.studentKey); aMedias = list; renderFaltan();
  $('cursoCount').textContent = '(' + list.length + ')';
  box.innerHTML = !list.length ? '<p class="ev-help">No hay intentos a medias.</p>' :
    '<p class="ev-help"><b>CALIFICAR COMO ESTÁ</b>: pone la nota con lo que respondió; las preguntas que faltan cuentan como no respondidas. <b>SOBRE LO RESPONDIDO</b>: la nota es aciertos entre preguntas respondidas, sobre 10 (por ejemplo, si se acabó la hora). Si alguien debe terminar otro día, no lo califiques: al activar el juego continúa donde iba.</p>' +
    '<table><thead><tr><th>Apellidos</th><th>Nombres</th><th>Curso</th><th>Intento</th><th>Respondidas</th><th>Salidas</th><th>Última vez</th><th></th></tr></thead><tbody>' + list.map(a =>
      '<tr><td>' + esc(a.student_lastname) + '</td><td>' + esc(a.student_name) + '</td><td>' + esc(a.course) + '</td><td>' + (a.intento || 1) + '</td><td>' + (a.respondidas || 0) + ' / ' + (a.total || 0) + '</td><td class="sal">' + celdaSalidas((I.desempaquetar(a) || {}).salidas) + '</td><td>' +
      (a.actualizado ? new Date(a.actualizado).toLocaleString('es-EC') : '') + '</td><td><button class="ev-btn amarillo xs" data-calif="' + esc(a.id) + '">CALIFICAR COMO ESTÁ</button> ' + (a.respondidas ? '<button class="ev-btn amarillo xs" data-calif="' + esc(a.id) + '" data-sobre="respondidas">SOBRE LO RESPONDIDO</button> ' : '') + '<button class="ev-btn rojo xs" data-rei="' + esc(a.id) + '">REINICIAR INTENTO</button></td></tr>').join('') + '</tbody></table>';
  botonCerrarIntentos({ caja: box, lista: list, curso: $('pFilter').value, examId: ex, clases: { abrir: 'ev-btn rojo', ok: 'ev-btn rojo', no: 'ev-btn gris' }, esc, nota: L.computeGrade, releer: () => Store.listAvances(ex),
    calificar: (a, sobre) => calificarIntento({ examId: ex, avance: a, titulo: (bank(code) || {}).title || '', periodo: PERIOD, sobre }), borrar: a => Store.reiniciarIntento(ex, a.id), alTerminar: t => { avisoCierre = t; loadRows(); } });
  if (avisoCierre) { const p = document.createElement('p'); p.id = 'ciHecho'; p.className = 'ev-help'; p.setAttribute('role', 'status'); p.textContent = avisoCierre; box.prepend(p); avisoCierre = ''; }
  box.querySelectorAll('[data-rei]').forEach(b => b.addEventListener('click', () => arm(b, () => Store.reiniciarIntento(ex, b.dataset.rei)
    .then(() => toastT('✔ Intento reiniciado: el estudiante debe recargar la página.'), e => toastT('No se pudo (' + e.message + ')')).then(loadEnCurso))));
  box.querySelectorAll('[data-calif]').forEach(b => b.addEventListener('click', () => arm(b, async () => {
    const a = list.find(x => x.id === b.dataset.calif); if (!a) return;
    try { const f = await calificarIntento({ examId: ex, avance: a, titulo: (bank(code) || {}).title || '', periodo: PERIOD, sobre: b.dataset.sobre || 'total' }); toastT('✔ Nota registrada: ' + I.fmtNota(f.intento2 ? I.nota2(f) : I.nota1(f)) + ' (' + (a.respondidas || 0) + ' de ' + (a.total || 0) + ' respondidas).'); }
    catch (e) { toastT('No se pudo calificar (' + e.message + ')'); }
    loadRows();
  })));
}
/* Veces y tiempo fuera de la página, con el detalle al tocar. «—» = nota anterior a este registro */
function celdaSalidas(s) {
  const x = salidasDe(s); if (!x) return '—';
  const extra = (x.pregunta ? '<small class="preg">' + x.pregunta + ' con pregunta abierta</small>' : '') + (x.fuera ? '<small class="preg">Salió a las ' + new Date(x.fuera.t).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' }) + ' y no ha vuelto</small>' : '');
  return x.n ? '<details><summary>' + x.texto + '</summary>' + x.lista.map(t => '<small>' + esc(t) + '</small>').join('') + '</details>' + extra : (x.fuera ? '' : x.texto) + extra;
}
/* Cursos de la evaluación con su lista completa y la nota final de cada uno: NO HAN RENDIDO e Idukay */
let aMedias = [], idukay = null;
function listasCurso() {
  const b = bank(code) || {}, por = new Map(), medio = new Set(aMedias.map(a => a.id)), rowsP = rows.filter(r => !PERIOD || !(r.answers && r.answers.periodo) || r.answers.periodo === PERIOD);
  rowsP.forEach(r => { const k = Store.studentKey(r), p = por.get(k); if (!p || String(r.timestamp) > String(p.timestamp)) por.set(k, r); });
  const con = [...new Set(rowsP.map(r => r.course || ''))].filter(Boolean), cs = Object.keys(ROSTER).filter(c => b.tarea ? b.tarea.cursos.includes(c) : b.level ? c.indexOf(b.level) === 0 : con.includes(c)); con.forEach(c => { if (!cs.includes(c)) cs.push(c); });
  return cs.sort().map(course => {
    const vistos = new Set(), lista = (ROSTER[course] || []).map(full => { const p = L.splitFull(full), k = Store.studentKey({ course, student_lastname: p.lastname, student_name: p.name }), r = por.get(k); vistos.add(k);
      return { nombre: p.lastname + ', ' + p.name, nota: r ? I.notaFinal(r) : null, estado: medio.has(k) ? 'A medias' : b.tarea && !toca(b.tarea, course, k) ? 'No asignada' : 'Sin intento' }; });
    por.forEach((r, k) => { if (r.course === course && !vistos.has(k)) lista.push({ nombre: (r.student_lastname || '') + ', ' + (r.student_name || ''), nota: I.notaFinal(r), estado: '' }); });
    return { course, lista };
  });
}
function renderFaltan() {
  const f = $('pFilter').value, cs = !code ? [] : listasCurso().filter(c => (!f || c.course === f) && (ROSTER[c.course] || []).length).map(c => ({ course: c.course, lista: c.lista.filter(x => x.estado !== 'No asignada' || x.nota != null) })).map(c => ({ course: c.course, total: c.lista.length, l: c.lista.filter(x => x.nota == null) }));
  $('faltanCount').textContent = cs.length ? '(' + cs.reduce((n, c) => n + c.l.length, 0) + ')' : '';
  $('pFaltan').innerHTML = !cs.length ? '<p class="ev-help">No hay una nómina cargada para esta evaluación.</p>' : cs.map(c => '<div class="fal-curso"><b>' + esc(c.course) + ' · ' + (c.l.length ? 'faltan ' + c.l.length + ' de ' + c.total : 'todos rindieron (' + c.total + ')') + '</b>' +
    c.l.map(x => '<span class="' + (x.estado === 'A medias' ? 'medio' : '') + '">' + esc(x.nombre) + (x.estado === 'A medias' ? ' · a medias' : '') + '</span>').join('') + '</div>').join('');
  if (idukay) idukay.refrescar();
}
/* Con plantillas de Idukay de hoy: trae las notas nuevas sin pulsar ACTUALIZAR. Solo vuelve a pintar si algo cambió */
const marcaNotas = l => l.map(r => Store.studentKey(r) + (r.timestamp || '') + I.notaFinal(r) + (r.intento2 ? 2 : 1)).sort().join('|');
async function revisarNuevas() {
  if (!code || $('pBody').hidden || document.querySelector('[data-armed="1"]')) return;
  const ex = examId(); let l; try { l = (await Store.listResults(ex)).filter(L.isCompletedRow); } catch (e) { return; }
  if (ex !== examId() || marcaNotas(l) === marcaNotas(rows)) return;
  rows = l.sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp))); renderRows(); loadEnCurso();
}
/* Suma de los dos intentos; vacío si la nota es anterior a este registro */
function salidasExcel(r) {
  const l = r ? [r.answers && r.answers.salidas, r.intento2 && r.intento2.answers && r.intento2.answers.salidas].filter(Boolean).map(leerSalidas) : [];
  return l.length ? [l.reduce((n, x) => n + x.n, 0), fmtFuera(l.reduce((n, x) => n + x.ms, 0)), l.reduce((n, x) => n + x.p, 0)] : ['', '', ''];
}
function renderRows() {
  const sel = $('pFilter'), cur = sel.value, cs = [...new Set(rows.map(r => r.course || ''))].filter(Boolean).sort();
  sel.innerHTML = '<option value="">Todos los cursos</option>' + cs.map(c => '<option>' + esc(c) + '</option>').join('');
  if (cs.includes(cur)) sel.value = cur;
  const list = filtered(); renderFaltan();
  $('pCount').textContent = list.length ? list.length + ' registro(s)' : '';
  const n = list.length; $('btnClear').textContent = 'BORRAR ' + n + ' NOTA' + (n === 1 ? '' : 'S') + (sel.value ? ' DE ' + sel.value : ''); $('btnClear').disabled = !n;
  const avg = L.courseAverages(rows);
  $('pAvgs').innerHTML = avg.map(a => '<span class="ev-chip"><b>' + esc(a.course) + '</b> ' + a.avg.toFixed(2) + ' <small>(' + a.n + ')</small></span>').join('');
  if (!n) { $('pTable').innerHTML = '<p class="ev-help">No hay notas guardadas todavía.</p>'; renderItems(); return; }
  const place = new Map(L.rankRows(list, MET).map(x => [x.row, x.pos]));
  $('pTable').innerHTML = '<table><thead><tr><th>Apellidos</th><th>Nombres</th><th>Curso</th><th>Nota final /10</th><th>Primera nota</th><th>Carrera extra</th><th>Correctas</th><th>Lugar</th>' +
    MET.map(m => '<th>' + esc(m.etiqueta) + '</th>').join('') + '<th title="Veces que salió de la página mientras jugaba y tiempo fuera">Salidas</th><th>Fecha</th><th></th></tr></thead><tbody>' +
    list.map(r => { const g = I.notaFinal(r), s2 = r.intento2; return '<tr><td>' + esc(r.student_lastname) + '</td><td>' + esc(r.student_name) + '</td><td>' + esc(r.course) + '</td>' +
      '<td><b class="ev-pill ' + (g >= 7 ? 'ok' : g >= 5 ? 'mid' : 'low') + '">' + I.fmtNota(g) + '</b>' + (I.conDescuento(r) ? '<small class="tar-menos">−1 por salir del juego</small>' : '') + (JUEGO.sala && JUEGO.sala.premio ? (I.conPremio(r) ? '<small class="ev-good">+1 equipo ganador</small>' : '') + '<button class="ev-btn gris xs" data-premio="' + esc(String(r.id)) + '" title="' + (I.conPremio(r) ? 'Quita el punto extra' : 'Suma 1 punto extra a esta nota, sin pasar de 10') + '">' + (I.conPremio(r) ? 'QUITAR +1' : 'DAR +1') + '</button>' : '') + '</td><td>' + I.fmtNota(I.nota1(r)) + '</td><td>' + (s2 ? I.fmtNota(I.nota2(r)) : I.puedeRepetir(r, extras[Store.studentKey(r)]) ? '<span class="ev-good">✔ Habilitada</span> <button class="ev-btn gris xs" data-extra-no="' + esc(String(r.id)) + '">QUITAR</button>' : '<button class="ev-btn azul xs" data-extra-si="' + esc(String(r.id)) + '" title="Este estudiante podrá jugar una vez más, con otras preguntas del mismo tema">HABILITAR</button>') + '</td><td>' + (r.score || 0) + ' / ' + (r.total || 0) + (s2 ? ' · ' + (s2.score || 0) + ' / ' + (s2.total || 0) : '') + (r.answers.incompleto ? '<br><small title="Calificada por el docente con lo respondido">incompleta · ' + (r.answers.respondidas || 0) + ' de ' + (r.answers.preguntas_ada || 0) + '</small>' : '') + '</td><td>' + (place.get(r) || '—') + '</td>' +
      MET.map(m => '<td>' + L.fmtMetric(L.metricOf(r, m.clave), m) + '</td>').join('') +
      '<td class="sal">' + celdaSalidas(r.answers.salidas) + (s2 ? '<small>Extra:</small>' + celdaSalidas(s2.answers && s2.answers.salidas) : '') + '</td><td>' + (r.timestamp ? new Date(r.timestamp).toLocaleString('es-EC') : '') + '</td><td><button class="ev-del" data-del="' + esc(r.id) + '" title="Borrar esta nota (doble clic) y devolver los intentos">🗑</button></td></tr>'; }).join('') + '</tbody></table>';
  /* Carrera extra: solo para quien el docente elija */
  const conExtra = (b, f, msg) => { b.disabled = true; f().then(() => toastT(msg), e => toastT('No se pudo (' + e.message + ')')).then(() => cargarExtras().then(renderRows)); };
  $('pTable').querySelectorAll('[data-extra-si]').forEach(b => b.addEventListener('click', () => { const r = rows.find(x => String(x.id) === b.dataset.extraSi); if (r) conExtra(b, () => Store.saveExtra(examId(), Store.studentKey(r), I.nuevaExtra(r)), '✔ ' + (r.student_name || '') + ' ya puede entrar con su nombre a su carrera extra.'); }));
  $('pTable').querySelectorAll('[data-extra-no]').forEach(b => b.addEventListener('click', () => { const r = rows.find(x => String(x.id) === b.dataset.extraNo); if (r) conExtra(b, () => Store.deleteExtra(examId(), Store.studentKey(r)), 'Carrera extra quitada.'); }));
  /* Punto extra del equipo ganador: lo pone la sala; aquí se corrige a mano */
  $('pTable').querySelectorAll('[data-premio]').forEach(b => b.addEventListener('click', () => arm(b, async () => { const r = rows.find(x => String(x.id) === b.dataset.premio); if (!r) return; const si = !I.conPremio(r); try { if (si) await Store.savePremio(r, true, false); else { if (I.premiado(r)) await Store.savePremio(r, false, false); if (I.premiado(r.intento2)) await Store.savePremio(r, false, true); } toastT(si ? '✔ Punto extra sumado.' : 'Punto extra quitado.'); } catch (e) { toastT('No se pudo (' + e.message + ')'); } loadRows(); })));
  $('pTable').querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', () => arm(b, () => Store.deleteResults(examId(), [b.dataset.del]).then(loadRows, loadRows))));
  renderItems();
}
function renderItems() {
  const a = L.itemAnalysis(filtered());
  $('itemsCount').textContent = a.length ? '(' + a.length + ' preguntas)' : '';
  $('pItems').innerHTML = !a.length ? '<p class="ev-help">Aún no hay respuestas para analizar.</p>' :
    '<table><thead><tr><th>#</th><th>Pregunta</th><th>Aciertos</th><th>Respondieron</th><th>Correcta</th><th>Error más común</th></tr></thead><tbody>' +
    a.map((x, i) => '<tr><td>' + (i + 1) + '</td><td>' + esc(x.question) + '</td><td><b class="ev-pill ' + (x.pct >= 70 ? 'ok' : x.pct >= 50 ? 'mid' : 'low') + '">' + x.pct + ' %</b></td><td>' + x.ok + ' de ' + x.n + '</td><td>' + esc(x.correctText) + '</td><td>' + (x.topWrongN ? esc(x.topWrong) + ' <small>(' + x.topWrongN + ')</small>' : '—') + '</td></tr>').join('') + '</tbody></table>';
}
function clearShown() {
  const list = filtered(); if (!list.length) return;
  arm($('btnClear'), () => ($('pFilter').value ? Store.deleteResults(examId(), list.map(r => r.id)) : Store.deleteAllResults(examId())).then(loadRows, loadRows));
}
async function clearEvery() {
  try {
    const n = await Store.countEveryResult();
    if (!n) { toastT('No hay notas guardadas en este juego.'); return; }
    const ok = prompt('Se borrarán ' + n + ' nota(s) de TODAS las ADAs de ' + JUEGO.titulo + '. No toca otros juegos, bancos, ajustes ni nóminas. Quedarán 30 días en la papelera de LIBRETA Y RESPALDO.\n\nPara confirmar, escribe BORRAR:');
    if ((ok || '').trim().toUpperCase() !== 'BORRAR') { toastT('No se borró nada.'); return; }
    await Store.deleteEveryResult(); toastT('✔ Se borraron ' + n + ' notas.'); loadRows();
  } catch (e) { toastT('No se pudieron borrar (' + e.message + ')'); }
}
function forgetExam() {
  arm($('btnForget'), async () => {
    try {
      if (code === activeCode) { await Store.saveActive(null); activeCode = null; }
      const tar = (bank(code) || {}).tarea;
      await Store.deleteAllResults(examId()); await Store.deleteSettings(examId());
      if (tar) { await Store.deleteTarea(tar.id); toastT('✔ Tarea borrada.'); code = ''; await refreshMeta(); loadSettings(); loadRows(); return; }
      toastT('✔ Notas y ajustes de esta ADA borrados en ' + JUEGO.titulo + '. El banco se conserva.');
      renderExams(); loadSettings(); loadRows();
    } catch (e) { toastT('No se pudo (' + e.message + ')'); }
  });
}

/* ══════════ Excel: Resumen + una hoja por paralelo + Por pregunta ══════════ */
async function exportXlsx() {
  const btn = $('btnXlsx'), txt = btn.textContent; btn.disabled = true; btn.textContent = 'GENERANDO…';
  try {
    const XLSX = await import('./vendor/xlsx.mjs');
    const b = bank(code) || { title: code, level: '' }, f = $('pFilter').value;
    const rowsP = rows.filter(r => !PERIOD || !(r.answers && r.answers.periodo) || r.answers.periodo === PERIOD);
    const byKey = new Map(); rowsP.forEach(r => { const k = Store.studentKey(r), p = byKey.get(k); if (!p || String(r.timestamp) > String(p.timestamp)) byKey.set(k, r); });
    const rowCourses = [...new Set(rowsP.map(r => r.course || ''))].filter(Boolean);
    let courses = Object.keys(ROSTER).filter(c => b.tarea ? b.tarea.cursos.includes(c) : b.level ? c.indexOf(b.level) === 0 : rowCourses.includes(c));
    rowCourses.forEach(c => { if (!courses.includes(c)) courses.push(c); });
    if (f) courses = courses.filter(c => c === f);
    courses.sort();
    const place = new Map(L.rankRows([...byKey.values()], MET).map(x => [x.row, x.pos]));
    const HEAD = ['Apellidos', 'Nombres', 'Nota /10', 'Correctas', 'Preguntas', 'Estado', 'Fecha', 'Lugar ranking'].concat(MET.map(m => m.etiqueta), ['Intento 1', 'Intento 2', 'Correctas 2', 'Salidas', 'Tiempo fuera', 'Salidas con pregunta abierta'], b.tarea ? ['Descuento'] : [], JUEGO.sala && JUEGO.sala.premio ? ['Punto extra (equipo)'] : []), P1 = HEAD.indexOf('Intento 1') + 1;   /* columnas de los intentos (la hoja tiene una más al inicio) */
    const wb = XLSX.utils.book_new(), resumen = [];
    const fmtNota = ws => { const rg = XLSX.utils.decode_range(ws['!ref']); for (let i = rg.s.r; i <= rg.e.r; i++) { for (const k of [3, P1, P1 + 1]) { const c = ws[XLSX.utils.encode_cell({ r: i, c: k })]; if (c && c.t === 'n') c.z = '0.00'; } } };
    courses.forEach(course => {
      const lista = (ROSTER[course] || []).map(L.splitFull).filter(s => !b.tarea || toca(b.tarea, course, Store.studentKey({ course, student_lastname: s.lastname, student_name: s.name })));
      rowsP.filter(r => r.course === course).forEach(r => { if (!lista.some(s => Store.studentKey({ course, student_lastname: s.lastname, student_name: s.name }) === Store.studentKey(r))) lista.push({ lastname: r.student_lastname, name: r.student_name }); });
      const aoa = [['Nº'].concat(HEAD)];
      lista.forEach((s, i) => {
        const r = byKey.get(Store.studentKey({ course, student_lastname: s.lastname, student_name: s.name }));
        const row = [s.lastname, s.name, r ? I.notaFinal(r) : '', r ? r.score || 0 : '', r ? r.total || 0 : '', r ? 'Completado' : 'Sin intento', r && r.timestamp ? new Date(r.timestamp).toLocaleString('es-EC') : '', r ? place.get(r) || '' : '']
          .concat(MET.map(m => r ? L.fmtMetric(L.metricOf(r, m.clave), m) : ''), r ? [I.nota1(r), r.intento2 ? I.nota2(r) : '', r.intento2 ? r.intento2.score || 0 : ''] : ['', '', ''], salidasExcel(r), b.tarea ? [r ? -(I.restado(r) + I.restado(r.intento2)) || 0 : ''] : [], JUEGO.sala && JUEGO.sala.premio ? [r ? I.premiado(r) + I.premiado(r.intento2) : ''] : []);
        aoa.push([i + 1].concat(row)); resumen.push([course].concat(row));
      });
      const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = [{ wch: 4 }, { wch: 26 }, { wch: 24 }, { wch: 9 }, { wch: 10 }, { wch: 10 }, { wch: 12 }, { wch: 20 }, { wch: 12 }].concat(MET.map(() => ({ wch: 13 })), [{ wch: 10 }, { wch: 10 }, { wch: 12 }, { wch: 9 }, { wch: 13 }, { wch: 26 }]);
      fmtNota(ws); XLSX.utils.book_append_sheet(wb, ws, course.slice(0, 31));
    });
    const wsR = XLSX.utils.aoa_to_sheet([[JUEGO.titulo + ' · ' + (b.title || code)], ['Exportado: ' + new Date().toLocaleString('es-EC') + (f ? ' · ' + f : '') + (PERIOD ? ' · Periodo ' + PERIOD : '')], [], ['Curso'].concat(HEAD)].concat(resumen));
    wsR['!cols'] = [{ wch: 9 }, { wch: 26 }, { wch: 24 }, { wch: 9 }].concat(HEAD.slice(3).map(() => ({ wch: 13 })));
    fmtNota(wsR); XLSX.utils.book_append_sheet(wb, wsR, 'Resumen');
    const ia = L.itemAnalysis([...byKey.values()].filter(r => !f || r.course === f));
    if (ia.length) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Nº', 'Pregunta', '% aciertos', 'Aciertos', 'Respondieron', 'Respuesta correcta', 'Error más común', 'Veces']]
      .concat(ia.map((x, i) => [i + 1, x.question, x.pct, x.ok, x.n, x.correctText, x.topWrong, x.topWrongN || '']))), 'Por pregunta');
    wb.SheetNames.splice(wb.SheetNames.indexOf('Resumen'), 1); wb.SheetNames.unshift('Resumen');
    XLSX.writeFile(wb, 'notas_' + L.slugify(JUEGO.id + ' ' + code) + (f ? '_' + L.slugify(f) : '') + '.xlsx');
    $('pCount').textContent = 'Excel listo: ' + resumen.filter(r => r[6] === 'Completado').length + ' con nota de ' + resumen.length + ' estudiantes.';
  } catch (e) { console.warn(e); $('pCount').textContent = 'No se pudo generar el Excel (' + e.message + ').'; }
  btn.disabled = false; btn.textContent = txt;
}

/* ══════════ Nueva ADA (Aiken) ══════════ */
let parsed = null;
const invalidate = () => { parsed = null; $('btnAikPublish').disabled = true; $('aikResult').hidden = true; };
const readSmart = f => f.arrayBuffer().then(buf => { let t = new TextDecoder('utf-8').decode(buf); if (t.includes('�')) try { t = new TextDecoder('windows-1252').decode(buf); } catch (e) {} return t; });
function checkAiken() {
  invalidate();
  const title = $('aikTitle').value.trim(), c = L.slugify($('aikCode').value || title);
  const { questions, errors } = L.parseAiken($('aikText').value), out = [];
  if (!title) out.push('<p class="ev-bad">Escribe el nombre del tema.</p>');
  if (!c) out.push('<p class="ev-bad">Escribe un código para el enlace.</p>');
  if (!questions.length && !errors.length) out.push('<p class="ev-bad">No hay preguntas. Sube el .txt o pega el texto.</p>');
  if (errors.length) out.push('<p class="ev-bad"><b>' + errors.length + ' pregunta(s) con problemas:</b></p><ul>' + errors.slice(0, 30).map(e => '<li>Pregunta ' + e.n + (e.line ? ' (línea ' + e.line + ')' : '') + ': ' + esc(e.msg) + (e.stem ? ' <i>«' + esc(e.stem) + '…»</i>' : '') + '</li>').join('') + '</ul>');
  if (questions.length) {
    out.push('<p class="ev-good"><b>' + questions.length + ' pregunta(s) válidas.</b> Cada estudiante responde ' + Math.min(JUEGO.maxPreguntas, questions.length) + ' (o las que fijes en «Preguntas por estudiante»).</p>');
    if (bank(c)) out.push('<p class="ev-warn">Ya existe un banco con el código <b>' + esc(c) + '</b>. Si publicas, se reemplazan sus preguntas <b>en todos los juegos</b>; las notas se conservan.</p>');
  }
  $('aikReport').innerHTML = out.join('');
  if (title && c && questions.length && !errors.length) { parsed = { title, code: c, level: LEVELS.includes($('aikLevel').value) ? $('aikLevel').value : '', questions }; $('aikCode').value = c; $('btnAikPublish').disabled = false; }
}
async function publishAiken() {
  if (!parsed) return;
  const p = parsed, btn = $('btnAikPublish'); btn.disabled = true; btn.textContent = 'PUBLICANDO…';
  let html;
  try {
    await Store.saveBank(p);
    const link = shortLink(p.code);
    html = '<p class="ev-good"><b>¡Publicado!</b> Enlace de esta ADA: <input readonly value="' + esc(link) + '" class="ev-linkbox"> <button class="ev-btn azul xs" data-copy="' + esc(link) + '">COPIAR</button></p>' +
      '<p><button class="ev-btn verde xs" data-active="' + esc(p.code) + '">⭐ PONER COMO TEMA EN JUEGO</button></p>';
    code = p.code; await refreshMeta(); loadSettings(); loadRows();
  } catch (e) {
    const link = await longLink(p);
    html = '<p class="ev-warn">No se pudo guardar en el servidor (' + esc(e.message) + '). Enlace largo con las preguntas dentro (' + link.length + ' caracteres): <input readonly value="' + esc(link) + '" class="ev-linkbox"> <button class="ev-btn azul xs" data-copy="' + esc(link) + '">COPIAR</button></p>';
  }
  $('aikResult').innerHTML = html; $('aikResult').hidden = false;
  $('aikResult').querySelectorAll('[data-copy]').forEach(b => b.addEventListener('click', () => copy(b.dataset.copy, b)));
  $('aikResult').querySelectorAll('[data-active]').forEach(b => b.addEventListener('click', () => setActive(b.dataset.active).then(() => { b.textContent = '✔ TEMA EN JUEGO'; b.disabled = true; })));
  btn.textContent = 'PUBLICAR'; btn.disabled = false;
}
async function editBank() {
  const b = await Store.getBank(code).catch(() => null);
  if (!b) { toastT('No se pudieron leer las preguntas.'); return; }
  setTab('aiken');
  $('aikTitle').value = b.title || ''; $('aikLevel').value = LEVELS.includes(b.level) ? b.level : '1BGU'; $('aikCode').value = code; $('aikText').value = L.toAiken(b.questions);
  checkAiken();
  $('aikReport').insertAdjacentHTML('afterbegin', '<p class="ev-warn">Editas <b>' + esc(b.title) + '</b>. Al publicar con el mismo código se reemplazan las preguntas en todos los juegos.</p>');
}
async function setActive(c) {
  try { await Store.saveActive(c || null); activeCode = c || null; renderExams(); toastT('✔ Tema en juego: ' + (bank(c) ? label(bank(c)) : c)); }
  catch (e) { toastT('No se pudo cambiar el tema (' + e.message + ')'); }
}

/* ══════════ Nóminas (compartidas) ══════════ */
let periods = [], activePeriod = null, nomParsed = null;
const nomCourse = () => L.courseName($('nomLevel').value, $('nomPar').value);
async function refreshPeriods() {
  try {
    [periods, activePeriod] = await Promise.all([Store.listPeriods(), Store.getActivePeriod()]);
    const p = periods.find(x => x.key === activePeriod);
    $('nomNow').innerHTML = p ? 'Periodo en uso en todos los juegos: <b>' + esc(p.label) + '</b> · ' + p.courses.length + ' curso(s)' : '<b>No hay periodo en uso:</b> los estudiantes no verán listas. Carga las nóminas y pulsa USAR ESTE PERIODO.';
    if (!$('nomPeriod').value) $('nomPeriod').value = (p || periods[0] || { label: '' }).label;
    $('nomPeriodList').innerHTML = periods.map(x => '<option value="' + esc(x.label) + '">').join('');
    $('nomList').innerHTML = !periods.length ? '<p class="ev-help">Todavía no hay nóminas guardadas.</p>' : periods.map(x => '<div class="ev-period' + (x.key === activePeriod ? ' on' : '') + '"><b>' + esc(x.label) + '</b> ' +
      (x.key === activePeriod ? '<span class="ev-badge">EN USO</span>' : '<button class="ev-btn verde xs" data-use="' + esc(x.key) + '">USAR ESTE PERIODO</button>') +
      ' <button class="ev-btn rojo xs" data-delp="' + esc(x.key) + '">BORRAR PERIODO</button><table><tbody>' + x.courses.map(c => '<tr><td><b>' + esc(c.course) + '</b></td><td>' + c.students.length + ' estudiantes</td><td><button class="ev-link" data-edit="' + esc(x.key + '|' + c.course) + '">ver / editar</button> · <button class="ev-link" data-delc="' + esc(x.key + '|' + c.course) + '">borrar</button></td></tr>').join('') + '</tbody></table></div>').join('');
    $('nomList').querySelectorAll('[data-use]').forEach(b => b.addEventListener('click', async () => { await Store.setActivePeriod(b.dataset.use); await refreshPeriods(); await applyRoster(); toastT('✔ Todos los juegos usan ahora ese periodo'); }));
    $('nomList').querySelectorAll('[data-delp]').forEach(b => b.addEventListener('click', () => arm(b, async () => { if (b.dataset.delp === activePeriod) await Store.setActivePeriod(null); await Store.deletePeriod(b.dataset.delp); await refreshPeriods(); await applyRoster(); })));
    $('nomList').querySelectorAll('[data-delc]').forEach(b => b.addEventListener('click', () => arm(b, async () => { const [k, c] = b.dataset.delc.split('|'); await Store.deleteCourseRoster(k, c); await refreshPeriods(); await applyRoster(); })));
    $('nomList').querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => {
      const [k, c] = b.dataset.edit.split('|'), per = periods.find(x => x.key === k), cc = per && per.courses.find(x => x.course === c); if (!cc) return;
      $('nomPeriod').value = per.label; const m = c.match(/^(\dBGU)(?:\s+(\S+))?$/); if (m) { $('nomLevel').value = m[1]; $('nomPar').value = m[2] || ''; }
      $('nomText').value = cc.students.join('\n'); checkNomina();
    }));
  } catch (e) { $('nomNow').textContent = 'No se pudieron leer las nóminas (' + e.message + ').'; }
}
async function applyRoster() { const nom = await loadNomina(); ROSTER = nom.roster; PERIOD = nom.period; PERIOD_KEY = nom.periodKey; renderCourse(); }
function checkNomina() {
  nomParsed = null; $('btnNomSave').disabled = true;
  const lbl = $('nomPeriod').value.trim(), course = nomCourse(), { students, skipped, dupes } = L.parseRosterText($('nomText').value), out = [];
  if (!lbl) out.push('<p class="ev-bad">Escribe el periodo lectivo (por ejemplo 2026-2027).</p>');
  if (!students.length) out.push('<p class="ev-bad">No encontré nombres.</p>');
  if (dupes.length) out.push('<p class="ev-warn">Repetidos que se omiten: ' + dupes.map(d => esc(d.full)).join('; ') + '</p>');
  if (skipped.length) out.push('<p class="ev-help">Líneas ignoradas: ' + skipped.slice(0, 8).map(s => s.line + ' (' + s.why + ')').join(', ') + '</p>');
  if (students.length) out.push('<p class="ev-good"><b>' + students.length + ' estudiantes</b> para <b>' + esc(course) + '</b>. Revisa que apellidos y nombres estén bien separados:</p><table><tbody>' +
    students.map((s, i) => { const p = L.splitFull(s); return '<tr><td>' + (i + 1) + '</td><td>' + esc(p.lastname) + '</td><td>' + esc(p.name) + '</td></tr>'; }).join('') + '</tbody></table>');
  $('nomReport').innerHTML = out.join('');
  if (lbl && students.length) { nomParsed = { label: lbl, key: L.periodKey(lbl), course, students }; $('btnNomSave').disabled = false; }
}
async function saveNomina() {
  if (!nomParsed) return;
  const p = nomParsed; $('btnNomSave').disabled = true;
  try { await Store.saveCourseRoster(p.key, p.label, p.course, p.students); await refreshPeriods(); await applyRoster(); $('nomReport').innerHTML = '<p class="ev-good">✔ Nómina guardada: ' + esc(p.course) + ' · ' + esc(p.label) + ' · ' + p.students.length + ' estudiantes.</p>'; $('nomText').value = ''; nomParsed = null; }
  catch (e) { $('nomReport').insertAdjacentHTML('beforeend', '<p class="ev-bad">No se pudo guardar (' + esc(e.message) + ').</p>'); $('btnNomSave').disabled = false; }
}
async function readRosterFile(f) {
  if (/\.xlsx?$/i.test(f.name)) {
    const XLSX = await import('./vendor/xlsx.mjs'), wb = XLSX.read(await f.arrayBuffer());
    return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: '' }).map(r => r.map(c => String(c).trim()).filter(Boolean).join('\t')).filter(Boolean).join('\n');
  }
  return readSmart(f);
}

/* ══════════ Arranque ══════════ */
enlazarLibreta($('lnkLibreta'));
function setTab(t) {
  $('estBar').hidden = t === 'tareas';   /* las tareas no dependen de ACTIVAR 45 MIN */
  document.querySelectorAll('.ev-tab').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
  document.querySelectorAll('[data-pane]').forEach(p => { p.hidden = p.dataset.pane !== t; });
  if (t === 'nominas') refreshPeriods();
  if (t === 'tareas' && pestTareas) pestTareas.abrir();
}
/* ══════════ Estado del juego (activo / inactivo) ══════════ */
let estado = null;
function pintarEstado() {
  if (!estado) return;
  const on = Store.estaActivo(estado), hora = t => new Date(t).toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' });
  $('estBar').classList.toggle('on', on); $('estBar').classList.toggle('off', !on);
  $('estTxt').textContent = on ? 'JUEGO ACTIVO' : 'JUEGO INACTIVO';
  $('estSub').textContent = on ? 'Se cierra solo a las ' + hora(estado.hasta) + ', también para quien esté jugando. Si necesitas más tiempo, reinicia los 45 minutos.'
    : (estado.activo && estado.hasta ? 'Se cerró solo (' + hora(estado.hasta) + '). ' : '') + 'Nadie puede empezar ni retomar una partida, aunque tenga el enlace. A quien estaba jugando se le detiene la partida y su avance queda guardado.' + (JUEGO.tareas ? ' Esto no afecta a las tareas: ellas siguen su propio plazo.' : '');
  $('estOn').textContent = on ? 'REINICIAR LOS 45 MIN' : 'ACTIVAR 45 MIN';
}
async function cargarEstado() { try { estado = await Store.getEstado(); pintarEstado(); } catch (e) { $('estTxt').textContent = 'No se pudo leer el estado del juego'; } }
async function cambiarEstado(activo) {
  try { estado = await Store.activarJuego(activo); pintarEstado(); toastT(activo ? 'Juego activado por 45 minutos.' : 'Juego desactivado.'); }
  catch (e) { toastT('No se pudo cambiar el estado: ' + e.message); }
}
$('estOn').addEventListener('click', () => cambiarEstado(true));
$('estOff').addEventListener('click', () => cambiarEstado(false));
setInterval(pintarEstado, 20000);

async function start() {
  $('pLogin').hidden = true; $('pBody').hidden = false; $('btnLogout').hidden = false;
  cargarEstado();
  const ada = PARAMS.get('ada'); if (ada) code = L.slugify(ada);
  await Promise.all([refreshMeta(), applyRoster()]);
  loadSettings(); loadRows();
}
$('pGame').textContent = JUEGO.titulo;
document.title = 'Panel docente · ' + JUEGO.titulo;
buildExtra();
if (JUEGO.tareas) pestTareas = iniciarTareas({ bancos: () => banks.filter(b => !b.tarea), tareas: () => banks.filter(b => b.tarea).map(b => b.tarea), nomina: () => ({ roster: ROSTER, periodo: PERIOD, clave: PERIOD_KEY }), refrescar: refreshMeta, arm, copy, avisar: toastT,
  ver: id => { code = id; $('pFilter').value = ''; renderExams(); loadSettings(); loadRows(); setTab('notas'); $('faltanBox').open = $('cursoBox').open = true; } });
$('pLogin').addEventListener('submit', login);
$('btnLogout').addEventListener('click', async () => { setSessionKey(null); await salirGoogle(); location.reload(); });
$('btnChangeKey').addEventListener('click', changeKey);
document.querySelectorAll('.ev-tab').forEach(b => b.addEventListener('click', () => setTab(b.dataset.tab)));
$('pExam').addEventListener('change', function () { code = this.value; $('pFilter').value = ''; renderExams(); loadSettings(); loadRows(); });
$('btnSetActive').addEventListener('click', () => setActive(code));
$('activeCourse').addEventListener('change', async function () {
  try { await Store.saveActiveCourse(this.value || null); activeCourse = this.value || null; toastT(activeCourse ? '✔ Solo aparece el curso ' + activeCourse : '✔ Aparecen todos los cursos'); }
  catch (e) { toastT('No se pudo cambiar el curso (' + e.message + ')'); renderCourse(); }
});
$('btnCopyGameLink').addEventListener('click', function () { const c = $('activeCourse').value; copy(gameBaseUrl() + (c ? '?curso=' + encodeURIComponent(c.replace(/\s+/g, '-')) : ''), this); });
$('btnCopyExamLink').addEventListener('click', function () { if (code) copy(shortLink(code), this); });
$('btnTest').addEventListener('click', () => { const q = withDb(new URLSearchParams({ ada: code, prueba: '1' })); window.open(gameBaseUrl() + '?' + q, '_blank'); });
$('btnLive').addEventListener('click', () => { const q = withDb(new URLSearchParams({ ada: code })); window.open(gameBaseUrl() + 'ranking.html?' + q, '_blank'); });
$('btnSala').hidden = !JUEGO.sala;
$('btnSala').addEventListener('click', () => { const q = withDb(new URLSearchParams(code ? { ada: code } : {})); window.open(gameBaseUrl() + 'sala.html?' + q, '_blank'); });
['setRanking', 'setOpen', 'setQuestions'].forEach(id => $(id).addEventListener('change', saveSettings));
$('btnEditBank').addEventListener('click', editBank);
$('btnForget').addEventListener('click', forgetExam);
$('pFilter').addEventListener('change', renderRows);
$('btnXlsx').addEventListener('click', exportXlsx);
/* evalId lleva el juego: la misma ADA de Idukay usada desde dos juegos se avisa */
idukay = iniciarIdukay({ boton: $('btnIdukay'), archivo: $('iduFile'), caja: $('iduBox'), cursos: listasCurso, evaluacion: () => (bank(code) || {}).title || code, evalId: () => JUEGO.id + '/' + examId(), fmt: I.fmtNota, avisar: toastT, recargar: revisarNuevas });
$('btnReload').addEventListener('click', () => { refreshMeta(); loadRows(); });
$('btnClear').addEventListener('click', clearShown);
$('btnClearEvery').addEventListener('click', clearEvery);
['aikTitle', 'aikLevel', 'aikText'].forEach(id => $(id).addEventListener('input', invalidate));
$('aikTitle').addEventListener('input', () => { if ($('aikCode').dataset.touched !== '1') $('aikCode').value = L.slugify($('aikTitle').value); });
$('aikCode').addEventListener('input', function () { this.dataset.touched = this.value ? '1' : '0'; invalidate(); });
$('aikFile').addEventListener('change', function () { const f = this.files && this.files[0]; if (!f) return; readSmart(f).then(t => { $('aikText').value = t; if (!$('aikTitle').value.trim()) { $('aikTitle').value = f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '); $('aikCode').value = L.slugify($('aikTitle').value); } checkAiken(); }); });
$('btnAikCheck').addEventListener('click', checkAiken);
$('btnAikPublish').addEventListener('click', publishAiken);
['nomPeriod', 'nomLevel', 'nomPar', 'nomText'].forEach(id => $(id).addEventListener('input', () => { nomParsed = null; $('btnNomSave').disabled = true; }));
$('nomFile').addEventListener('change', function () { const f = this.files && this.files[0]; if (f) readRosterFile(f).then(t => { $('nomText').value = t; checkNomina(); }); });
$('btnNomCheck').addEventListener('click', checkNomina);
$('btnNomSave').addEventListener('click', saveNomina);
puerta({ caja: $('pLogin'), entrar: start, conClave: async () => { if (await sessionOk()) start(); else $('pKey').focus(); } });
cuidarSala();   /* cierra la sala que quedó olvidada de otra clase */
