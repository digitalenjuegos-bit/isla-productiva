/* ══════════════════════════════════════════════════════════════════════════
   Lado del estudiante: todo lo que un juego necesita para evaluar, sin saber
   nada de Firebase ni de nóminas.

     import { iniciarEvaluacion } from './base/estudiante.js';
     const sesion = await iniciarEvaluacion({ raiz: document.getElementById('inicio'),
                                              alAbrirDocente: pausar, alCerrarDocente: reanudar });
     // sesion.preguntas[i] = { pos, q, options[4] (ya barajadas), answerIdx, explanation }
     const r = sesion.responder(i, opcionElegida);      // { ok, correctaIdx, explicacion }
     sesion.guardarEstado({ … });                       // estado propio del juego, para reanudar
     const fin = await sesion.terminar({ metricas: { timeMs: 83456 } });
     sesion.mostrarResumen(elemento, fin);
     sesion.esperarNota();   // el docente cerró la sala: tras avisoCerrada(), muestra ahí la nota si la registra
     sesion.alCerrarse(f);   // se acabó el tiempo de clase: detener el juego (ver candado.js); sin f, vuelve a la portada

   Incluye: elección de curso y nombre, uno o dos intentos (ver intentos.js), reanudar
   en cualquier equipo, reglas, guardado con reenvío automático si falla el
   internet, modo prueba del docente (?prueba=1 con la clave) y el punto oculto
   de la esquina con el acceso docente. El estudiante nunca ve nada del docente.
   ══════════════════════════════════════════════════════════════════════════ */
import { JUEGO, LS } from './config.js';
import * as L from './logic.js';
import * as I from './intentos.js';
import * as Store from './store.js';
import { resolveExam } from './exam.js';
import { loadNomina } from './nomina.js';
import { keyOk, sessionOk, sessionKey, setSessionKey } from './clave.js';
import { textosRetro, descargarPDF } from './retro.js';
import { vigilar, ahora } from './candado.js';
import * as Salidas from './salidas.js';
import { cuidarSala } from './olvido.js';
import { venia, podioPendiente } from './sala.js';
import * as T from './tareas.js';

const $ = id => document.getElementById(id);
const esc = L.escapeHtml;
const PARAMS = new URLSearchParams(location.search);
const TEST_NAME = 'PROFESOR, PRUEBA';
const PENDING = LS + 'pendientes';
const ls = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch (e) { return d; } },
  set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};

/* Guarda la nota (sin pisar un intento ya registrado) y borra el avance, que ya no hace falta */
async function enviarNota(row) {
  const g = await I.guardarNota(Store, row);
  if (g.nueva) Store.deleteAvance(row.exam_id, Store.studentKey(row)).catch(() => {});
  return g.nueva;
}

/* ══════════ Reenvío de notas pendientes (sin internet al terminar) ══════════ */
let pendingTimer = 0, pendingBusy = false;
function addPending(row) { const p = ls.get(PENDING, {}); p[row.exam_id + '|' + Store.studentKey(row)] = row; ls.set(PENDING, p); retry(); }
function retry(ms) { clearTimeout(pendingTimer); pendingTimer = setTimeout(flushPending, ms || 30000); }
export async function flushPending() {
  if (pendingBusy) return 0;
  const p = ls.get(PENDING, {}), keys = Object.keys(p); if (!keys.length) return 0;
  pendingBusy = true; let sent = 0;
  /* Se relee al borrar cada una: mientras se envía puede haberse agregado otra */
  const quedan = () => ls.get(PENDING, {});
  for (const k of keys) { try { if (await enviarNota(p[k])) sent++; const q = quedan(); if (q[k] && q[k].timestamp === p[k].timestamp) delete q[k]; ls.set(PENDING, Object.keys(q).length ? q : null); } catch (e) {} }
  pendingBusy = false;
  if (sent) toast(sent === 1 ? '✔ Se envió al docente un resultado que había quedado pendiente.' : '✔ Se enviaron al docente ' + sent + ' resultados pendientes.');
  if (Object.keys(quedan()).length) retry();
  return sent;
}
addEventListener('online', () => retry(1500));

/* ══════════ Avisos ══════════ */
export function toast(msg, ms) {
  let t = $('ev-toast');
  if (!t) { t = document.createElement('div'); t.id = 'ev-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), ms || 3200);
}

/* ══════════ Acceso docente: punto casi transparente + clave ══════════ */
let EXAM = null, hooks = {}, saveNow = () => {};
function examParam(q) { if (EXAM && EXAM.code) q.set('ada', EXAM.code); if (PARAMS.get('db')) q.set('db', PARAMS.get('db')); return q; }
export function instalarAccesoDocente() {
  if ($('ev-dot')) return;
  document.body.insertAdjacentHTML('beforeend',
    '<button class="ev-dot" id="ev-dot" aria-label="·" tabindex="-1"></button>' +
    '<div class="ev-overlay" id="ev-tkey" hidden role="dialog" aria-modal="true"><div class="ev-card ev-tk">' +
    '<button class="ev-x" id="ev-tkClose" aria-label="Cerrar">×</button><h2>ACCESO DOCENTE</h2>' +
    '<form id="ev-tkLogin" autocomplete="off"><input type="password" id="ev-tkKey" placeholder="Clave" aria-label="Clave">' +
    '<p class="ev-err" id="ev-tkErr"></p><button class="ev-btn azul" type="submit">INGRESAR</button></form>' +
    '<div id="ev-tkMenu" class="ev-tkmenu" hidden>' +
    '<button class="ev-btn azul" id="ev-tkPanel">PANEL DOCENTE</button><button class="ev-btn amarillo" id="ev-tkTest">PROBAR COMO DOCENTE</button>' +
    '<button class="ev-btn verde" id="ev-tkLive">RANKING EN VIVO</button><button class="ev-btn rojo" id="ev-tkExit">SALIR AL MENÚ</button>' +
    '<p class="ev-note">El panel se abre en otra ventana. «Probar como docente» juega sin guardar nota ni gastar intentos.</p></div></div></div>');
  const open = () => {
    if (!$('ev-tkey').hidden) return;
    hooks.alAbrirDocente && hooks.alAbrirDocente();
    $('ev-tkey').hidden = false; $('ev-tkErr').textContent = ''; $('ev-tkKey').value = '';
    $('ev-tkLogin').hidden = false; $('ev-tkMenu').hidden = true;
    sessionOk().then(ok => ok ? menu() : setTimeout(() => $('ev-tkKey').focus(), 50));
  };
  const close = () => { $('ev-tkey').hidden = true; hooks.alCerrarDocente && hooks.alCerrarDocente(); };
  const menu = () => { $('ev-tkLogin').hidden = true; $('ev-tkMenu').hidden = false; };
  $('ev-dot').addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); open(); });
  $('ev-tkClose').addEventListener('click', close);
  $('ev-tkLogin').addEventListener('submit', async e => {
    e.preventDefault(); const k = $('ev-tkKey').value.trim(); if (!k) return;
    if (!(await keyOk(k))) { $('ev-tkErr').textContent = 'Clave incorrecta.'; $('ev-tkKey').select(); return; }
    setSessionKey(k); menu();
  });
  /* Siempre una pestaña nueva y visible. Antes se reutilizaba una ventana con nombre fijo: si ya existía,
     el panel se abría escondido detrás y parecía que el botón no hacía nada. Si el navegador bloquea la
     ventana emergente, se abre en esta misma pestaña. */
  const abrirPagina = pagina => { const q = examParam(new URLSearchParams()), url = pagina + (q.toString() ? '?' + q : '');
    let w = null; try { w = window.open(url, '_blank'); } catch (e) {}
    if (w) { try { w.focus(); } catch (e) {} } else { try { saveNow(); } catch (e) {} location.href = url; } };
  $('ev-tkPanel').addEventListener('click', () => abrirPagina('docente.html'));
  $('ev-tkLive').addEventListener('click', () => abrirPagina('ranking.html'));
  $('ev-tkTest').addEventListener('click', () => { const q = examParam(new URLSearchParams()); q.set('prueba', '1'); location.href = location.pathname + '?' + q; });
  $('ev-tkExit').addEventListener('click', () => { try { saveNow(); } catch (e) {} location.reload(); });
  document.addEventListener('keydown', e => {
    if (e.altKey && e.shiftKey && (e.code === 'KeyD' || e.key === 'd' || e.key === 'D')) { e.preventDefault(); e.stopImmediatePropagation(); open(); return; }
    if (!$('ev-tkey').hidden) { e.stopImmediatePropagation(); if (e.key === 'Escape') close(); }
  }, true);
}

/* ══════════ Inicio: curso, nombre, intento y reglas ══════════ */
export async function iniciarEvaluacion(opts = {}) {
  if (JUEGO.sala) cuidarSala();
  hooks = opts;
  instalarAccesoDocente();
  const raiz = opts.raiz || document.body;
  raiz.innerHTML = '<div class="ev-card ev-start"><h1 class="ev-title">' + esc(JUEGO.titulo) + '</h1><p class="ev-sub" id="ev-sub">' + esc(JUEGO.subtitulo) + '</p>' +
    '<p class="ev-test" id="ev-test" hidden>MODO PRUEBA DEL DOCENTE · no se guarda nota ni se gasta ningún intento</p>' +
    '<label class="ev-l" id="ev-courseWrap">Curso<select id="ev-course"></select></label>' +
    '<label class="ev-l">Tu nombre<select id="ev-student"><option value="">Elige tu nombre</option></select></label>' +
    '<div class="ev-resume" id="ev-resume" hidden></div>' +
    '<button class="ev-btn verde grande" id="ev-start" disabled>COMENZAR</button>' +
    '<p class="ev-hint" id="ev-hint">Cargando la evaluación…</p><div class="ev-msg" id="ev-msg"></div></div>';

  const [ex, nom, test] = await Promise.all([resolveExam(), loadNomina(), PARAMS.get('prueba') === '1' ? sessionOk() : false]);
  EXAM = ex;
  const TEST = !!test;
  const ROSTER = nom.roster;
  flushPending(); retry(30000);
  $('ev-sub').textContent = EXAM.subtitle || JUEGO.subtitulo;
  document.title = JUEGO.titulo + (EXAM.title && EXAM.custom ? ' · ' + EXAM.title : '');
  $('ev-test').hidden = !TEST;
  const msg = (html, warn) => { $('ev-msg').innerHTML = html; $('ev-msg').className = 'ev-msg show ' + (warn ? 'warn' : 'err'); };
  /* Tarea para la casa: manda su plazo, no el candado de clase, y se entra con el nombre y el código personal (tareas.js) */
  const TAREA = EXAM.tarea || null;
  /* Terminó, recargó o volvió al inicio antes que los demás: el podio de su sala le sale aquí, a la misma hora que a todos */
  if (JUEGO.sala && !TAREA) import('./podio.js').then(({ crearPodio }) => podioPendiente((js, yo, r) => crearPodio({ alumno: true }).pintar(js, { ada: r.ada, curso: r.curso, mio: yo, salir: 'CONTINUAR', yo: yo && js.length > 1 ? 'Quedaste ' + yo.pos + '.º de ' + js.length : '' }))).catch(() => {});
  if (TAREA) {
    T.estilos(); $('ev-start').insertAdjacentHTML('beforebegin', '<p class="tar-plazo" id="ev-plazo"></p>' + (TAREA.codigo && !TEST ? T.CAMPO_CODIGO : ''));
    if ($('tarCodigo')) $('tarCodigo').addEventListener('keydown', e => { if (e.key === 'Enter' && !$('ev-start').disabled) $('ev-start').click(); });
    $('ev-plazo').innerHTML = ahora() < TAREA.fin ? '<b>Tarea para la casa.</b> Se cierra el <b>' + esc(T.fmtFecha(TAREA.fin)) + '</b>. Tienes un solo intento.' : '<b>El tiempo para esta tarea terminó</b> el ' + esc(T.fmtFecha(TAREA.fin)) + '. Si ya la hiciste, elige tu nombre para ver tu nota. Si no alcanzaste a hacerla, ponte en contacto con tu docente.' + (T.etapa(TAREA) === 'ampliada' ? ' Si tu docente te la reabrió, elige tu nombre y empieza.' : '');
  }
  const block = text => { msg(esc(text)); $('ev-start').disabled = true; $('ev-start').dataset.closed = '1'; $('ev-hint').hidden = true; $('ev-courseWrap').hidden = true; $('ev-student').closest('label').hidden = true; ['ev-plazo', 'tarCodigoWrap'].forEach(i => { if ($(i)) $(i).hidden = true; }); };

  /* Cursos: el del enlace (?curso=2BGU, 1BGU-B) o el habilitado en el panel; si no, todos los cursos de la nómina */
  const norm = x => String(x).toUpperCase().replace(/[^0-9A-Z]/g, '');
  const rawCourse = PARAMS.get('curso');
  let only = TAREA ? null : rawCourse ? (Object.keys(ROSTER).find(c => norm(c) === norm(rawCourse)) || rawCourse.toUpperCase()) : nom.activeCourse;
  const cursosDe = o => o ? (ROSTER[o] ? [o] : []) : Object.keys(ROSTER).sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));
  let courses = TEST ? ['DOCENTE'] : TAREA ? TAREA.cursos.filter(c => ROSTER[c]) : cursosDe(only);   /* sin curso habilitado: todos los niveles */
  const meToca = (n, c) => { const p = L.parseName(n); return T.toca(TAREA, c, Store.studentKey({ course: c, student_lastname: p.lastname, student_name: p.name })); };   /* tarea solo para algunos */
  const lists = TEST ? { DOCENTE: [TEST_NAME] } : TAREA ? Object.fromEntries(courses.map(c => [c, ROSTER[c].filter(n => meToca(n, c))])) : ROSTER;
  const pintarCursos = () => { $('ev-course').innerHTML = (courses.length > 1 ? '<option value="">Todos</option>' : '') + courses.map(c => '<option>' + esc(c) + '</option>').join(''); };
  pintarCursos();
  const fill = () => {
    const c = $('ev-course').value;
    $('ev-student').innerHTML = '<option value="">Elige tu nombre</option>' + courses.filter(x => !c || x === c).map(x =>
      '<optgroup label="' + esc(x) + '">' + (lists[x] || []).map(n => '<option>' + esc(n) + '</option>').join('') + '</optgroup>').join('');
    if (TEST) $('ev-student').value = TEST_NAME;
    onStudent();
  };
  const selectedCourse = () => { const op = $('ev-student').selectedOptions[0]; return op && op.parentNode.tagName === 'OPTGROUP' ? op.parentNode.label : $('ev-course').value; };

  const progressKey = LS + (EXAM.lsKey || 'x');
  const localAll = () => ls.get(progressKey, {});
  const localRec = full => localAll()[L.normalizeName(full)] || null;
  const setLocal = (full, rec) => { if (TEST) return; const a = localAll(); if (rec) a[L.normalizeName(full)] = rec; else delete a[L.normalizeName(full)]; ls.set(progressKey, a); };

  function onStudent() {
    if ($('ev-start').dataset.closed === '1') return;
    const v = $('ev-student').value, r = v ? localRec(v) : null;
    $('ev-resume').hidden = !(r && !r.completed && r.answered && r.answered.length);
    if (!$('ev-resume').hidden) $('ev-resume').innerHTML = '<b>Tienes un intento a medias en este equipo:</b> continúas con ' + r.answered.length + ' de ' + EXAM.cuantas + ' preguntas respondidas.';
    $('ev-start').disabled = !v; $('ev-hint').hidden = !!v; $('ev-msg').className = 'ev-msg';
  }
  $('ev-course').addEventListener('change', fill);
  $('ev-student').addEventListener('change', () => { if ($('tarCodigo')) $('tarCodigo').value = ''; onStudent(); });
  $('ev-hint').textContent = 'Elige tu nombre para empezar';

  if (EXAM.blocked) { block(EXAM.error || 'No hay evaluación disponible.'); return new Promise(() => {}); }
  if (!courses.length) { block(only ? 'Tu docente habilitó el curso ' + only + ', pero no tiene nómina cargada. Avísale.' : 'Todavía no hay nóminas cargadas' + (nom.period ? ' para el periodo ' + nom.period : '') + '. Avísale a tu docente.'); return new Promise(() => {}); }
  if (EXAM.settings.open === false && !TEST) { block('Esta evaluación está cerrada por el docente. Ya no acepta intentos.'); return new Promise(() => {}); }
  if (TAREA && !TEST && ahora() < TAREA.inicio) { block('Esta tarea se abre el ' + T.fmtFecha(TAREA.inicio) + ' y se cierra el ' + T.fmtFecha(TAREA.fin) + '. Vuelve a entrar con este mismo enlace.'); return new Promise(() => {}); }
  /* Juego inactivo: se mira cada 10 s y, cuando el docente lo activa, la página se abre sola con el nombre ya elegido */
  const NOMBRE = LS + 'nombre_elegido';
  const esperarActivo = full => {
    block('El juego no está activo en este momento. Cuando tu docente lo active, esta página se abre sola.');
    try { full ? sessionStorage.setItem(NOMBRE, full) : 0; } catch (e) {}
    const t = setInterval(async () => { try { const e = await Store.getEstado(); if (!e || Store.estaActivo(e)) { clearInterval(t); location.reload(); } } catch (err) {} }, 10000);
  };
  if (!TEST && !TAREA) { let e = null; try { e = await Store.getEstado(); } catch (err) {} if (e && !Store.estaActivo(e)) { esperarActivo(); return new Promise(() => {}); } }
  $('ev-courseWrap').hidden = courses.length === 1;
  if (courses.length === 1) $('ev-course').value = courses[0];
  fill();
  try { const n = sessionStorage.getItem(NOMBRE); sessionStorage.removeItem(NOMBRE); if (n && !TEST && [...$('ev-student').options].some(o => o.value === n)) { $('ev-student').value = n; onStudent(); } } catch (e) {}

  /* Si el docente cambia el curso o el tema mientras esta portada está abierta, se actualiza sola (cada 10 s y al volver a la pestaña) */
  let temaAlEntrar, mirandoCambios = false;
  const mirarCambios = async () => {
    if (mirandoCambios || document.hidden) return; mirandoCambios = true;
    try {
      const [c, tema] = await Promise.all([rawCourse ? only : Store.getActiveCourse(), PARAMS.get('ada') ? '' : Store.getActive()]);
      const libre = $('ev-start').textContent === 'COMENZAR' && !$('ev-ok') && $('ev-start').dataset.closed !== '1', full = $('ev-student').value;
      if (temaAlEntrar === undefined) temaAlEntrar = tema;
      if (!libre || !vigilaCambios) return;
      if (tema && tema !== temaAlEntrar) { try { if (full) sessionStorage.setItem(NOMBRE, full); } catch (e) {} location.reload(); return; }
      const nuevos = cursosDe(c || null);
      if (nuevos.length && nuevos.join('|') !== courses.join('|')) {
        const antes = full ? selectedCourse() : ''; only = c || null; courses = nuevos; pintarCursos(); $('ev-courseWrap').hidden = courses.length === 1; fill();
        if (full && courses.includes(antes)) { const op = [...$('ev-student').options].find(o => o.value === full && o.parentNode.label === antes); if (op) { op.selected = true; onStudent(); } } }
    } catch (e) { /* sin red: se queda como estaba */ } finally { mirandoCambios = false; }
  };
  let vigilaCambios = TEST || TAREA ? 0 : setInterval(mirarCambios, 10000);
  const alVolver = () => { if (vigilaCambios) mirarCambios(); }; if (vigilaCambios) { document.addEventListener('visibilitychange', alVolver); mirarCambios(); }
  const dejarDeMirar = () => { clearInterval(vigilaCambios); vigilaCambios = 0; document.removeEventListener('visibilitychange', alVolver); };

  const valido = r => L.isValidPlan(r.plan, EXAM.questions, EXAM.cuantas);
  /* ¿Puede jugar, qué intento y desde dónde? Manda el servidor: si el docente borró la nota, se vuelve a
     empezar; si hay un avance (de este u otro equipo), se continúa. */
  async function attempt(full, course) {
    if (TEST) return { blocked: false, intento: 1 };
    const local = localRec(full), pn = L.parseName(full);
    /* Resultado terminado sin internet y todavía en cola: cuenta como intento hecho */
    const key = Store.studentKey({ course, student_lastname: pn.lastname, student_name: pn.name });
    const enCola = () => ls.get(PENDING, {})[EXAM.examId + '|' + key];
    if (enCola()) { await flushPending(); if (enCola()) { retry(500); return { blocked: true, record: enCola(), enCola: true }; } }
    try {
      const [nota, remoto, reinicio, extra] = await Promise.all([Store.getResult({ exam_id: EXAM.examId, course, student_lastname: pn.lastname, student_name: pn.name }), Store.getAvance(EXAM.examId, key), Store.getReinicio(EXAM.examId, key), Store.getExtra(EXAM.examId, key)]);
      const found = nota && L.isCompletedRow(nota) ? nota : null;
      if (found && !I.puedeRepetir(found, extra)) return { blocked: true, record: found };
      const intento = found ? 2 : 1;
      const rec = I.elegirAvance({ local, remoto, reinicio, intento, lsKey: EXAM.lsKey, valido });
      if (local && local !== rec) setLocal(full, null);
      return { blocked: false, intento, base: found || null, reinicio: reinicio || '', rec };
    } catch (e) {
      if (local && local.completed) return { blocked: true, record: local, sinRed: true };
      if (e.negado) { msg('El servidor no permitió verificar tu intento. Recarga la página y, si sigue igual, avísale a tu docente.'); return null; }
      const sigue = local && valido(local) ? local : null;
      return { blocked: false, offline: true, intento: (sigue && sigue.intento) || 1, base: (sigue && sigue.base) || null, rec: sigue };
    }
  }

  /* Entrada a una tarea: internet y plazo. Devuelve el resultado de attempt() si puede jugar; si no, lo explica y devuelve null */
  async function entrarTarea(full, course) {
    const pn = L.parseName(full), key = Store.studentKey({ course, student_lastname: pn.lastname, student_name: pn.name });
    let t; try { t = await Store.getTarea(TAREA.id); } catch (e) { msg('Para entrar a la tarea necesitas internet. Revisa tu conexión e inténtalo otra vez.'); return null; }
    if (!t) { block('Esta tarea ya no está disponible. Avísale a tu docente.'); return null; }
    Object.assign(TAREA, t);
    if (!T.toca(TAREA, course, key)) { msg('Esta tarea no está asignada a tu nombre. Revisa que lo hayas elegido bien o ponte en contacto con tu docente.'); return null; }
    /* el código, antes de leer su nota o su avance */
    if (TAREA.codigo) { let mal; try { mal = await T.revisarCodigo(Store, nom.periodKey, key, full); } catch (e) { mal = 'Para entrar a la tarea necesitas internet. Revisa tu conexión e inténtalo otra vez.'; } if (mal) { msg(esc(mal)); return null; } }
    const res = await attempt(full, course), fin = T.plazoDe(TAREA, key);
    if (!res || res.blocked) return res; res.plazo = fin;
    if (ahora() >= fin) { const n = res.rec ? res.rec.answered.length : 0; msg('El tiempo para esta tarea terminó el ' + esc(T.fmtFecha(fin)) + '. ' + (n ? 'Quedó guardado lo que respondiste: ' + n + ' de ' + EXAM.cuantas + ' preguntas. Ponte en contacto con tu docente para saber cómo seguir.' : 'No tenemos respuestas tuyas. Ponte en contacto con tu docente para conversarlo.')); return null; }
    /* Sin saber qué hay en el servidor no se empieza: en casa permitiría jugar varias veces */
    if (res.offline) { msg('No se pudo verificar tu intento. Revisa tu internet e inténtalo otra vez.'); return null; }
    return res;
  }

  let entraSolo = false; const pasa = JUEGO.sala && !TAREA ? venia() : '';
  return new Promise(resolve => {
    setTimeout(() => { if (!pasa || $('ev-start').dataset.closed === '1') return; if (!TEST) { if (![...$('ev-student').options].some(o => o.value === pasa)) return; $('ev-student').value = pasa; onStudent(); } entraSolo = true; $('ev-start').click(); }, 0);
    $('ev-start').addEventListener('click', async () => {
      const full = $('ev-student').value; if (!full) return;
      const course = TEST ? 'PRUEBA' : selectedCourse();
      $('ev-start').disabled = true; $('ev-start').textContent = 'VERIFICANDO…';
      if (!TEST && !TAREA) { let e = null; try { e = await Store.getEstado(); } catch (err) {} if (e && !Store.estaActivo(e)) { esperarActivo(full); $('ev-start').textContent = 'COMENZAR'; return; } }
      const res = TAREA && !TEST ? await entrarTarea(full, course) : await attempt(full, course);
      /* Ya tiene nota, pero su docente abrió otra partida con los mismos participantes: juega sin que su nota cambie */
      if (res && res.blocked && !TAREA && JUEGO.sala && !res.enCola) try { const v = await Store.getSala(); if (v && v.de && v.ada === EXAM.code && (v.estado === 'espera' || v.estado === 'jugando') && (!v.curso || v.curso === course)) { res.vistas = res.record; res.practica = true; res.blocked = false; res.intento = 1; } } catch (e) {}
      const solo = entraSolo; entraSolo = false;
      $('ev-start').textContent = 'COMENZAR'; if (!res) { if ($('ev-start').dataset.closed !== '1') $('ev-start').disabled = false; return; }
      $('ev-start').disabled = false;
      if (res.offline) msg('No se pudo verificar el servidor, pero puedes continuar. Tu resultado se enviará solo cuando vuelva el internet.', true);
      if (res.blocked) {
        const r = res.record, f = r.timestamp ? new Date(r.timestamp).toLocaleString('es-EC') : '';
        msg('Ya completaste esta evaluación' + (f ? ' (registrada el ' + f + ')' : '') + '. Tu nota ' + (r.intento2 ? 'final ' : '') + 'es <b>' + I.fmtNota(I.notaFinal(r)) + '</b> sobre 10' +
          (r.intento2 ? ' (primer intento ' + I.fmtNota(I.nota1(r)) + ', carrera extra ' + I.fmtNota(I.nota2(r)) + ').' : ', con ' + (r.score ?? '?') + ' de ' + (r.total || EXAM.cuantas) + ' aciertos.') + (I.conDescuento(r) ? ' Incluye 1 punto menos por salir del juego.' : '') + (I.conPremio(r) ? ' Incluye el punto extra de tu equipo ganador.' : '') +
          (res.enCola || res.sinRed ? ' No hay conexión con el servidor: revisa tu internet.' : '') +
          (!TAREA ? '' : (r.answers ? '<div class="ev-row"><button class="ev-btn verde" id="ev-pdfTarea" type="button">DESCARGAR MI PDF</button><button class="ev-btn azul" id="ev-revTarea" type="button">VER LAS RESPUESTAS</button></div>' : '')));
        if (!TAREA && r.answers && r.answers.items) { const d = document.createElement('div'); d.className = 'ev-row'; d.append(T.botonPDF(r, { titulo: EXAM.title, clase: true }, EXAM.questions, 'ev-btn verde')); $('ev-msg').append(d); }
        if ($('ev-pdfTarea')) $('ev-pdfTarea').addEventListener('click', async ev => { const b = ev.currentTarget, x = b.textContent; b.disabled = true; b.textContent = 'PREPARANDO…'; try { await T.pdfDeNota(r, TAREA, EXAM.questions); b.textContent = '✔ PDF DESCARGADO'; } catch (e) { b.textContent = 'NO SE PUDO, INTÉNTALO OTRA VEZ'; } setTimeout(() => { b.disabled = false; b.textContent = x; }, 3000); });
        if ($('ev-revTarea')) $('ev-revTarea').addEventListener('click', () => T.mostrarRevision(r, EXAM.questions, { esc, explicar: L.renderExplanation }));
        return;
      }
      if (res.practica) toast('Partida adicional: tu nota de este tema ya está guardada y no cambia.', 7000);
      if (!solo && !res.practica && !(await reglas(res))) return;
      if (!(await vigente(full))) return;
      dejarDeMirar(); resolve(crearSesion(full, course, res));
    });
  });

  /* Justo antes de jugar: el docente pudo cerrar el juego o cambiar el tema mientras se leían las reglas */
  async function vigente(full) {
    if (TEST || TAREA) return true;
    try {
      /* Enlace de una partida anterior: si hay una sala abierta con otro tema, se pasa a ese tema */
      if (JUEGO.sala) { const v = await Store.getSala().catch(() => null), c = selectedCourse(); if (v && v.id && (v.estado === 'espera' || v.estado === 'jugando') && (!v.curso || v.curso === c) && v.ada && v.ada !== EXAM.code && Math.abs(ahora() - Number(v.latido || 0)) < 600000) { try { sessionStorage.setItem(NOMBRE, full); } catch (err) {} const u = new URL(location.href); u.searchParams.set('ada', v.ada); location.replace(u.href); return false; } }
      const [e, tema] = await Promise.all([Store.getEstado(), PARAMS.get('ada') ? '' : Store.getActive()]);
      if (e && !Store.estaActivo(e)) { esperarActivo(full); return false; }
      if (tema && tema !== EXAM.code) { try { sessionStorage.setItem(NOMBRE, full); } catch (err) {} location.reload(); return false; }
    } catch (err) {}   /* sin red: se juega igual, como siempre */
    return true;
  }
  function reglas(res) {
    const hechas = res.rec ? res.rec.answered.length : 0, segundo = res.intento === 2;
    return new Promise(ok => {
      const ov = document.createElement('div'); ov.className = 'ev-overlay';
      ov.innerHTML = '<div class="ev-card"><h2>' + (segundo ? 'CARRERA EXTRA' : 'ANTES DE EMPEZAR') + '</h2>' +
        (hechas ? '<p class="ev-resume"><b>Continúas donde ibas:</b> ' + hechas + ' de ' + EXAM.cuantas + ' preguntas respondidas.</p>' : '') + (TAREA ? T.REGLA_PESTANA : '') + '<ul class="ev-rules">' +
        '<li>Responderás <b>' + EXAM.cuantas + '</b> preguntas. Tu nota es sobre 10: cada acierto vale ' + String(Math.round(1000 / EXAM.cuantas) / 100).replace('.', ',') + ' puntos.</li>' +
        (segundo ? '<li>Tu docente te habilitó esta oportunidad, con otras preguntas del mismo tema. En la primera sacaste <b>' + I.fmtNota(I.nota1(res.base)) + '</b>. Si ahora sacas más, tu nota final será el <b>promedio</b> de los dos; si no, se queda la primera. Nunca baja.</li>'
          : '<li>Tienes <b>un solo intento</b>.</li>') +
        (TAREA ? (TEST ? '' : '<li>Vas a entrar como <b>' + esc($('ev-student').value) + '</b>. Si no eres tú, pulsa VOLVER: la nota quedará a ese nombre.</li>') + '<li>Puedes hacerla por partes hasta el <b>' + esc(T.fmtFecha(res.plazo || TAREA.fin)) + '</b>. A esa hora se cierra, aunque estés jugando.</li><li>Al responder verás si acertaste y cuál era la respuesta correcta.</li>' : '') +
        '<li>Si se cierra la página, vuelve a entrar con tu nombre y continúas donde ibas, también desde otro equipo. Empezar de nuevo no es posible.</li>' +
        '<li>' + (segundo ? 'El ranking cuenta solo la primera.</li><li>' : '') + 'En el ranking gana quien acierta más; entre empates, ' + L.metricasDe(JUEGO.metricas, EXAM.settings).map(m => esc(m.etiqueta.toLowerCase())).join(' y luego ') + '. Tu nota no se muestra a tus compañeros.</li>' +
        (JUEGO.metricas.some(m => m.clave === 'respuesta') ? '<li>Tu nota depende solo de tus aciertos: demorarte en responder <b>no te quita puntos</b>.' + (L.velocidadCuenta(EXAM.settings) ? ' Tu rapidez al acertar solo cuenta para el ranking.' : '') + '</li>' : '') +
        (TAREA ? '' : '<li>No cambies de pestaña ni de ventana mientras juegas: tu docente ve cuántas veces saliste de la página y por cuánto tiempo. No cambia tu nota.</li>') +
        (opts.reglasExtra ? '<li>' + opts.reglasExtra + '</li>' : '') + '</ul>' +
        '<label class="ev-check"><input type="checkbox" id="ev-ok"> Entendí las reglas</label>' +
        '<div class="ev-row"><button class="ev-btn gris" id="ev-no">VOLVER</button><button class="ev-btn verde" id="ev-yes" disabled>¡A JUGAR!</button></div></div>';
      document.body.appendChild(ov);
      ov.querySelector('#ev-ok').addEventListener('change', e => { ov.querySelector('#ev-yes').disabled = !e.target.checked; });
      ov.querySelector('#ev-no').addEventListener('click', () => { ov.remove(); ok(false); });
      ov.querySelector('#ev-yes').addEventListener('click', () => { ov.remove(); ok(true); });
    });
  }

  /* ══════════ Sesión de juego ══════════ */
  function crearSesion(full, course, res) {
    /* practica: otra partida de la misma sala para quien ya tiene su nota. Se juega igual, pero no guarda ni cambia nada */
    const PRACTICA = !!res.practica, SIN = TEST || PRACTICA;
    const p = L.parseName(full), intento = res.intento || 1, base = intento === 2 ? res.base : null;
    const rec = res.rec || { plan: L.buildPlan(EXAM.questions, EXAM.cuantas, Math.random, base || PRACTICA ? I.preguntasVistas(base || res.vistas) : null,
      SIN || res.reinicio ? null : { turno: (ROSTER[course] || []).indexOf(full), semilla: [JUEGO.id, EXAM.examId, course, TAREA ? TAREA.sorteo : Store.sorteoActual()].join('|') }), answered: [], estado: null, startedAt: new Date().toISOString() };
    rec.intento = intento; if (base) rec.base = base; else delete rec.base;
    if (!res.offline) rec.rei = res.reinicio || '';
    const key = Store.studentKey({ course, student_lastname: p.lastname, student_name: p.name });
    rec.salidas = res.rec ? Salidas.volver(Salidas.leer(rec.salidas), ahora(), true) : Salidas.vacias();   /* si quedó una abierta, había cerrado la página */
    if (TAREA) rec.salidas = Salidas.reglas(rec.salidas, ahora());   /* acaba de aceptar las reglas */
    let detenida = false, terminando = false, done = null;
    /* Antes que sincronizar(): al cerrar la página, la salida se anota y después sale el avance. La pregunta abierta la sabe velocidad.js (estado.abre) */
    const preguntaAbierta = () => { const a = rec.estado && rec.estado.abre; return a && !rec.answered.some(x => x.pos === a.pos) ? rec.answered.length + 1 : 0; };
    if (!TEST || TAREA) Salidas.vigilar({ activa: () => !done && !terminando && !detenida && !document.querySelector('.sala-espera'),
      pregunta: preguntaAbierta,
      tomar: () => rec.salidas, poner: s => { rec.salidas = s; }, avisar: () => save(true), ahora,
      alCambiar: TAREA ? v => T.avisoPestana(v, { parar: hooks.alAbrirDocente, seguir: hooks.alCerrarDocente, entendido: n => { rec.salidas = Salidas.entendido(rec.salidas, ahora(), n); save(true); } }) : null });
    if (TAREA) { T.protegerTexto(true); T.vigilarCopia(() => { if (done || terminando || detenida) return; rec.salidas = Salidas.copio(rec.salidas, ahora(), preguntaAbierta()); save(true); toast(T.AVISO_COPIA, 4000); }); }
    const local = () => PRACTICA ? null : setLocal(full, Object.assign({}, rec, { completed: false }));
    const sync = SIN ? null : I.sincronizar({ Store, examId: EXAM.examId, key,
      paquete: () => I.empaquetar(rec, { lsKey: EXAM.lsKey, nombre: p.name, apellido: p.lastname, curso: course, total: EXAM.cuantas }),
      alGuardar: () => { if (!rec.sync) { rec.sync = true; if (!terminando) local(); } },
      alPerder: () => { if (!terminando && !detenida) toast(I.AVISO_PERDIDO, 15000); } });
    const save = urgente => { rec.act = new Date().toISOString(); local(); if (sync) sync.marcar(urgente === true); };
    saveNow = save; save(true);
    const preguntas = rec.plan.map((_, i) => L.questionView(EXAM.questions, rec.plan, i));
    let alCerrarse = null, enSala = false;
    /* Candado de clase: al acabarse los 45 minutos, o si el docente desactiva el juego, se detiene la partida */
    const plazo = async () => { const t = await Store.getTarea(TAREA.id); if (t) Object.assign(TAREA, t); return { activo: !!t, hasta: t ? T.plazoDe(t, key) : null }; };
    if (!TEST) vigilar({ leer: TAREA ? plazo : Store.getEstado, avisar: t => { if (!done) toast(t, 6000); }, alCerrar: () => { if (enSala) setTimeout(detener, 6000); else detener(); } });
    function detener() {
      if (detenida) return; detenida = true;
      if (alCerrarse) { alCerrarse(); if (!done && !terminando) save(true); return; }
      if (done || terminando) return;
      save(true); setTimeout(() => location.reload(), 1500);
    }
    return {
      alCerrarse(f) { alCerrarse = f; }, set enSala(v) { enSala = v; },
      /* Sala cerrada a media partida: la nota que registre el docente aparece sola en el aviso */
      async esperarNota() {
        detenida = true; const aviso = () => document.querySelector('.sala-cerrada p'); if (PRACTICA && aviso()) { aviso().textContent = 'Tu docente terminó la partida adicional. Tu nota de este tema ya estaba guardada y no cambia.'; return; }
        if (SIN || done || !rec.answered.length || !aviso()) return;
        aviso().textContent = aviso().textContent.replace(/Todavía no tienes nota.*$/, 'Deja abierta esta página: si tu docente te pone la nota ahora, aparecerá aquí.');
        const fila = { exam_id: EXAM.examId, course, student_lastname: p.lastname, student_name: p.name };
        for (let k = 0; k < 90; k++) {
          await new Promise(r => setTimeout(r, k < 30 ? 4000 : 10000)); if (!aviso()) return;
          try {
            const r = await Store.getResult(fila), este = r && (intento === 2 ? r.intento2 : r); if (!este || !este.answers || este.answers.completed !== true) continue;
            sync.cerrar(); setLocal(full, null);
            aviso().textContent = 'Tu docente terminó la partida y registró tu nota: ' + I.fmtNota(este.grade) + ' sobre 10. Acertaste ' + (este.score || 0) + ' de ' + (este.total || 0) + (este.answers.nota_sobre === 'respondidas' ? ' preguntas respondidas.' : ' preguntas.') + (intento === 2 ? ' Tu nota final es ' + I.fmtNota(I.notaFinal(r)) + '.' : '');
            { const o = document.querySelector('.sala-cerrada'), v = o.querySelector('button'), d = document.createElement('div'); d.style.margin = '10px 0'; d.append(T.botonPDF(r, { titulo: EXAM.title, clase: true }, EXAM.questions, v ? v.className : 'ev-btn verde')); aviso().after(d); }
            return;
          } catch (e) {}
        }
      },
      tarea: TAREA ? { id: TAREA.id } : null,   /* el juego no abre sala ni enseña la respuesta correcta */
      examen: { titulo: EXAM.title, codigo: EXAM.code, nivel: EXAM.level }, ajustes: Object.assign({}, EXAM.settings),
      estudiante: { completo: full, nombre: p.name, apellido: p.lastname, curso: course }, prueba: TEST,
      preguntas, respondidas: rec.answered.slice(), estadoGuardado: rec.estado,
      /* Pregunta adicional del mismo banco, para juegos por tiempo: nunca una de la evaluación ni de `usadas` (los id ya mostrados).
         No se guarda como respuesta ni cambia la nota. Con `id` vuelve a mostrar esa. null = el banco se agotó */
      adicional(usadas = [], id = null) {
        const suyas = new Set(rec.plan.map(e => e.qi)), textos = new Set([...suyas].map(i => EXAM.questions[i].q.trim())), ya = new Set(usadas);
        const libres = EXAM.questions.map((_, i) => i).filter(i => !suyas.has(i) && !ya.has(i) && !textos.has(EXAM.questions[i].q.trim())); if (!libres.length && id === null) return null;
        const qi = id !== null && EXAM.questions[id] && !suyas.has(id) ? id : libres[Math.floor(Math.random() * libres.length)]; if (qi === undefined) return null;
        const una = [EXAM.questions[qi]], v = L.questionView(una, L.buildPlan(una, 1), 0);
        return { id: qi, q: v.q, options: v.options, responder: idx => ({ ok: idx === v.answerIdx, correctaIdx: v.answerIdx, explicacion: v.explanation }) };
      },
      responder(pos, idx) {
        const v = preguntas[pos]; if (!v) throw new Error('pregunta inexistente: ' + pos);
        const prev = rec.answered.find(a => a.pos === pos);
        const ok = idx === v.answerIdx;
        if (!prev) { rec.answered.push({ pos, id: v.id, q: v.q, options: v.options, correctIdx: v.answerIdx, selectedIdx: idx, ok, subtopic: v.subtopic }); if (TAREA) rec.salidas = Salidas.respondio(rec.salidas, ahora(), rec.answered.length, ok); save(true); }
        const bien = prev ? prev.ok : ok;   /* al fallar siempre se muestra la correcta, también en las tareas (decisión del docente, 25-dic-2026) */
        return { ok: bien, correctaIdx: v.answerIdx, explicacion: v.explanation, yaRespondida: !!prev };
      },
      guardarEstado(estado) { if (done || terminando) return; rec.estado = estado; save(); },   /* ya terminada: no reabrir el intento */
      /* sobre: 'respondidas' = la partida acabó antes que las preguntas (juegos por tiempo en la sala): aciertos entre lo respondido.
         'aparecidas' = entre las preguntas que le salieron (`vistas`): la que dejó pasar cuenta como error; la que nunca salió, no */
      /* pasadas: posiciones que le aparecieron y no respondió; quedan en la nota para el repaso y el PDF */
      async terminar({ metricas, sobre, vistas = 0, pasadas = [], sala = '' } = {}) {
        if (done) return done; const van = rec.answered.length, cuenta = sobre === 'aparecidas' ? Math.max(van, Math.min(EXAM.cuantas, vistas)) : sobre === 'respondidas' ? van : EXAM.cuantas, parcial = !TAREA && van > 0 && cuenta < EXAM.cuantas;
        terminando = true; if (sync) await sync.cerrar();
        const fuera = Salidas.volver(rec.salidas, ahora(), false), menos = I.descuentoDe(EXAM.examId, fuera);
        const saltadas = parcial && sobre === 'aparecidas' ? pasadas.filter(k => preguntas[k] && !rec.answered.some(a => a.pos === k)).map(k => ({ q: preguntas[k].q, options: preguntas[k].options, correctIdx: preguntas[k].answerIdx, subtopic: preguntas[k].subtopic || '', explanation: preguntas[k].explanation || '' })) : [];
        const row = L.buildResultRow({ studentName: p.name, studentLastname: p.lastname, course, examId: EXAM.examId, answered: rec.answered, total: parcial ? cuenta : EXAM.cuantas, metricas,
          extra: { ...(parcial ? { incompleto: true, respondidas: rec.answered.length, preguntas_ada: EXAM.cuantas, nota_sobre: sobre } : {}), sala: sala || undefined, pasadas: saltadas.length ? saltadas.map(a => ({ question: a.q, options: a.options, correct: a.correctIdx, topic: a.subtopic })) : undefined, game: JUEGO.id, salidas: SIN ? undefined : fuera, descuento: menos || undefined, periodo: nom.period || '', exam_title: EXAM.title, exam_code: EXAM.code } });
        let fila = intento === 2 ? I.combinar(base, row) : row;
        /* nota = la de ESTE intento; notaFinal = la que cuenta */
        const out = { nota: I.nota1(row), bruta: row.grade, descuento: menos, correctas: row.score, total: row.total, fila, respondidas: rec.answered.slice(), pasadas: saltadas, intento,
          nota1: I.nota1(fila), notaFinal: I.notaFinal(fila) };
        if (PRACTICA) { out.guardado = 'prueba'; out.practica = true; out.mensaje = 'Partida adicional: sirve para competir y practicar. Tu nota de este tema ya estaba guardada y no cambia.'; done = out; saveNow = () => {}; return out; }
        const finish = () => setLocal(full, { completed: true, grade: fila.grade, descuento: I.restado(fila), score: fila.score, total: fila.total, timestamp: fila.timestamp, intento2: intento === 2 ? { grade: row.grade, descuento: menos, score: row.score, total: row.total } : null });
        if (TEST) { out.guardado = 'prueba'; out.mensaje = 'Modo prueba del docente: esta nota no se guarda y ningún estudiante pierde su intento.'; }
        else {
          try { const nueva = await Promise.race([enviarNota(fila), new Promise((_, no) => setTimeout(() => no(new Error('tiempo de espera agotado')), 10000))]); finish(); out.guardado = 'ok'; out.mensaje = nueva ? '✔ Resultado guardado correctamente. ¡Buen trabajo!' : 'Este intento ya estaba registrado desde otro equipo: se conserva el que se guardó primero.'; }
          catch (e) { finish(); addPending(fila); out.guardado = 'pendiente'; out.mensaje = 'Sin conexión con el servidor. Tu resultado quedó guardado en este equipo y se enviará solo apenas vuelva el internet (vuelve a abrir el juego en este mismo equipo).'; }
        }
        saveNow = () => {}; if (TAREA) T.protegerTexto(false);
        done = out; return out;
      },
      /* Sala con premio: avisa cuando la página del docente ya sumó el punto extra al equipo ganador (hasta 5 minutos). Actualiza r */
      async esperarPremio(r, alLlegar) {
        if (TEST || PRACTICA || !r || !r.fila) return; const dos = r.intento === 2;
        for (let k = 0; k < 75; k++) { await new Promise(s => setTimeout(s, 4000)); let f = null; try { f = await Store.getResult(r.fila); } catch (e) { continue; }
          if (!f || !I.premiado(dos ? f.intento2 : f)) continue; const antes = dos ? r.notaFinal : r.nota; r.premio = I.PREMIO; r.nota = dos ? I.nota2(f) : I.nota1(f); r.nota1 = I.nota1(f); r.notaFinal = I.notaFinal(f); return alLlegar({ antes, ahora: dos ? r.notaFinal : r.nota }); }
      },
      /* Pantalla final (diseño del kart): trofeo, título, nota, 4 datos, guardado, retroalimentación, PDF y botones.
         opciones = { titulo, subtitulo, datos: [[valor, etiqueta], …] (hasta 3, además de los aciertos),
                      extras: [[etiqueta, valor], …] (van al PDF) }. Los colores salen de las variables --evf-* de cada juego. */
      mostrarResumen(el, r, opciones = {}) {
        const t = textosRetro(r);
        if (!document.getElementById('evf-fuente')) { const f = document.createElement('link'); f.id = 'evf-fuente'; f.rel = 'stylesheet'; f.href = 'https://fonts.googleapis.com/css2?family=Nunito:ital,wght@0,700;0,800;0,900;1,800;1,900&display=swap'; document.head.append(f); }
        el.classList.add('evf');
        const datos = [[r.correctas + '/' + r.total, 'Aciertos'], ...(opciones.datos || []).slice(0, 3)];
        const dos = r.intento === 2, nota = I.fmtNota(dos ? r.notaFinal : r.nota);
        el.innerHTML = '<div class="ev-card ev-final evf-card">' +
          '<div class="evf-trofeo" aria-hidden="true"><div class="evf-copa"></div><div class="evf-pie"></div></div>' +
          '<h2 class="evf-titulo">' + esc(opciones.titulo || t.titulo) + '</h2>' +
          (opciones.subtitulo ? '<p class="evf-sub">' + esc(opciones.subtitulo) + '</p>' : '') +
          '<div class="evf-fila"><div class="evf-nota" aria-label="Tu nota"><span class="evf-nota-l">' + (r.practica ? 'PRÁCTICA' : dos ? 'NOTA FINAL' : 'TU NOTA') + '</span><span class="evf-nota-n ev-big">' + nota + '</span><span class="evf-nota-d">/ 10</span></div>' +
          '<div class="evf-datos">' + datos.map(([v, l]) => '<div class="evf-dato"><span class="evf-v">' + esc(String(v)) + '</span><span class="evf-l">' + esc(String(l).toUpperCase()) + '</span></div>').join('') + '</div></div>' +
          '<p class="ev-save evf-save ' + esc(r.guardado) + '">' + esc(r.mensaje) + '</p>' +
          (dos ? '<p class="evf-intentos">Primera nota: <b>' + I.fmtNota(r.nota1) + '</b> · Carrera extra: <b>' + I.fmtNota(r.nota) + '</b>. ' + (r.nota > r.nota1 ? 'Mejoraste: tu nota final es el promedio de los dos.' : 'Se conserva tu primera nota.') + '</p>' : '') +
          (r.descuento ? '<p class="evf-intentos evf-menos">Por tus aciertos: <b>' + I.fmtNota(r.bruta) + '</b>. Se te restó <b>1 punto</b> por salir del juego dos veces.</p>' : '') +
          '<p class="evf-frase">' + esc(t.frase) + '</p>' +
          '<div class="evf-retro"><div class="evf-bien"><h3>Lo que hiciste bien</h3><ul>' + t.hiciste.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul></div>' +
          '<div class="evf-mejorar"><h3>Lo que debes mejorar</h3><ul>' + t.mejorar.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul></div></div>' +
          '<button class="evf-btn verde evf-pdf" id="ev-pdf" type="button">📄 DESCARGAR MI RETROALIMENTACIÓN (PDF)</button>' +
          '<div class="evf-acciones"><button class="evf-btn azul" id="ev-rev" type="button" aria-expanded="false">VER REVISIÓN DE RESPUESTAS</button>' +
          '<button class="evf-btn blanco" id="ev-home" type="button">' + 'VOLVER AL INICIO' + '</button></div>' +
          '<div class="evf-revision" id="ev-revbox" hidden>' + r.respondidas.slice().sort((a, b) => a.pos - b.pos).map((a, i) =>
            '<div class="ev-rq ' + (a.ok ? 'ok' : 'bad') + '"><b>' + (a.ok ? '✔ ' : '✖ ') + (i + 1) + '. ' + esc(a.q) + '</b><div>Tu respuesta: ' + esc(a.options[a.selectedIdx] ?? '—') + '</div>' +
            (a.ok ? '' : '<div>Correcta: ' + esc(a.options[a.correctIdx]) + '</div>') + (preguntas[a.pos] && preguntas[a.pos].explanation ? '<div class="ev-exp">' + L.renderExplanation(preguntas[a.pos].explanation) + '</div>' : '') + '</div>').join('') +
          (r.pasadas || []).map(a => '<div class="ev-rq bad"><b>✖ ' + esc(a.q) + '</b><div>La dejaste pasar.</div><div>Correcta: ' + esc(a.options[a.correctIdx]) + '</div>' + (a.explanation ? '<div class="ev-exp">' + L.renderExplanation(a.explanation) + '</div>' : '') + '</div>').join('') +
          '</div></div>';
        el.querySelector('#ev-rev').addEventListener('click', ev => {
          const box = el.querySelector('#ev-revbox'), abrir = box.hidden; box.hidden = !abrir;
          ev.currentTarget.textContent = abrir ? 'OCULTAR REVISIÓN' : 'VER REVISIÓN DE RESPUESTAS'; ev.currentTarget.setAttribute('aria-expanded', String(abrir));
        });
        el.querySelector('#ev-pdf').addEventListener('click', async ev => {
          const b = ev.currentTarget, txt = b.textContent; b.disabled = true; b.textContent = 'Preparando el PDF…';
          try { await descargarPDF(r, { estudiante: { nombre: p.name, apellido: p.lastname, curso: course }, examen: { titulo: EXAM.title }, preguntas, extras: opciones.extras || [], prueba: TEST }); b.textContent = '✔ PDF descargado'; }
          catch (e) { b.textContent = 'No se pudo crear el PDF. Inténtalo de nuevo.'; }
          setTimeout(() => { b.disabled = false; b.textContent = txt; }, 3000);
        });
        el.querySelector('#ev-home').addEventListener('click', () => { if (TEST) location.href = location.pathname + location.search.replace(/([?&])prueba=1&?/, '$1').replace(/[?&]$/, ''); else location.reload(); });
      }
    };
  }
}
