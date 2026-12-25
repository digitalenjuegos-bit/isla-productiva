/* Ranking en vivo para proyectar (ranking.html?ada=<código>): solo con la clave del docente.
   Se actualiza cada 5 s; muestra lugar, nombre corto, curso y las métricas del juego, nunca la nota. */
import { JUEGO } from './config.js';
import * as L from './logic.js';
import * as Store from './store.js';
import { RESULT_PREFIX } from './exam.js';
import { puerta } from './acceso.js';
import { keyOk, sessionOk, setSessionKey } from './clave.js';

const $ = id => document.getElementById(id);
const esc = L.escapeHtml; let MET = JUEGO.metricas || [];   /* cambia con el ajuste «velocidad» de la ADA */
const REFRESH_MS = 5000, MAX_ROWS = JUEGO.rankingMax || 30, FRESH_MS = 20000;   /* JUEGO.rankingMax: cuántos nombres se proyectan */
const PARAMS = new URLSearchParams(location.search);
const seenAt = new Map();
let code = L.slugify(PARAMS.get('ada') || ''), rows = [], banks = [], first = true;
let cols = '';
function cabecera() {
  cols = 'grid-template-columns: 70px 1fr 120px ' + MET.map(() => '170px').join(' ');
  $('lvHead').setAttribute('style', cols);
  $('lvHead').innerHTML = '<span>#</span><span>' + esc((JUEGO.palabraJugador || 'jugador').toUpperCase()) + '</span><span>CURSO</span>' + MET.map(m => '<span class="lv-m">' + esc(m.etiqueta.toUpperCase()) + '</span>').join('');
}

function render() {
  const course = $('lvCourse').value, list = L.rankRows(rows.filter(r => !course || r.course === course), MET);
  $('lvCount').textContent = list.length + ' ' + (list.length === 1 ? (JUEGO.palabraJugador || 'jugador') + ' terminó' : (JUEGO.palabraJugadores || 'jugadores') + ' terminaron');
  $('lvEmpty').hidden = list.length > 0;
  $('lvList').innerHTML = list.slice(0, MAX_ROWS).map(x => {
    const k = L.studentKeyOf(x.row), isNew = !seenAt.has(k);
    if (isNew) seenAt.set(k, first ? 0 : Date.now());
    const t = seenAt.get(k), fresh = t > 0 && Date.now() - t < FRESH_MS;
    return '<li class="lv-row' + (x.pos <= 3 ? ' top' + x.pos : '') + (fresh ? ' fresh' : '') + '" style="' + cols + '">' +
      '<span class="lv-pos">' + (x.pos <= 3 ? ['🥇', '🥈', '🥉'][x.pos - 1] : x.pos) + '</span><span class="lv-name">' + esc(x.name) + (fresh ? ' <em>¡NUEVO!</em>' : '') + '</span>' +
      '<span>' + esc(x.course) + '</span>' + MET.map(m => '<span class="lv-m">' + L.fmtMetric(x.m[m.clave], m) + '</span>').join('') + '</li>';
  }).join('') + (list.length > MAX_ROWS ? '<li class="lv-more">… y ' + (list.length - MAX_ROWS) + ' más</li>' : '');
  first = false;
}
async function refresh() {
  try {
    rows = code ? ((await Store.listResults(RESULT_PREFIX + code)) || []).filter(L.isCompletedRow) : [];
    if (code) { const m = L.metricasDe(JUEGO.metricas, await Store.getSettings(RESULT_PREFIX + code)); if (m.length !== MET.length) { MET = m; cabecera(); } }
    const sel = $('lvCourse'), cur = sel.value, cs = [...new Set(rows.map(r => r.course).filter(Boolean))].sort();
    sel.innerHTML = '<option value="">Todos los cursos</option>' + cs.map(c => '<option>' + esc(c) + '</option>').join(''); if (cs.includes(cur)) sel.value = cur;
    render();
    $('lvUpdated').textContent = 'Actualizado ' + new Date().toLocaleTimeString('es-EC'); $('lvUpdated').classList.remove('off');
  } catch (e) { $('lvUpdated').textContent = 'Sin conexión: reintentando…'; $('lvUpdated').classList.add('off'); }
  setTimeout(refresh, REFRESH_MS);
}
const go = c => { const q = new URLSearchParams(location.search); q.set('ada', c); location.search = q.toString(); };
async function checkActive() {
  try {
    const act = await Store.getActive();
    if (!act || act === code) { $('lvWarn').hidden = true; return; }
    const b = banks.find(x => x.code === act);
    $('lvWarn').innerHTML = '⚠ Los estudiantes que abren el enlace general están jugando <b>' + esc(b ? b.title : act) + '</b>. <a href="#" id="lvGo">Ver ese ranking</a>';
    $('lvWarn').hidden = false; $('lvGo').onclick = e => { e.preventDefault(); go(act); };
  } catch (e) {}
}
async function start() {
  $('lvLogin').hidden = true; $('lvBoard').hidden = false; $('lvTools').hidden = false;
  try { banks = await Store.listBanks(); } catch (e) { banks = []; }
  if (!code) { try { code = (await Store.getActive()) || ''; } catch (e) {} }
  if (!code && banks[0]) code = banks[0].code;
  const b = banks.find(x => x.code === code);
  $('lvTitle').textContent = b ? b.title : (code || 'Sin evaluación');
  document.title = 'Ranking en vivo · ' + $('lvTitle').textContent;
  $('lvAda').innerHTML = banks.map(x => '<option value="' + esc(x.code) + '">' + esc((x.level ? x.level + ' · ' : '') + x.title) + '</option>').join(''); $('lvAda').value = code;
  refresh(); checkActive(); setInterval(checkActive, 15000);
}
$('lvGame').textContent = JUEGO.titulo.toUpperCase();
cabecera();
$('lvCourse').addEventListener('change', render);
$('lvAda').addEventListener('change', function () { go(this.value); });
$('lvFull').addEventListener('click', () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}));
$('lvLogin').addEventListener('submit', async e => {
  e.preventDefault(); const k = $('lvKey').value.trim();
  if (!(await keyOk(k))) { $('lvErr').textContent = 'Clave incorrecta.'; return; }
  setSessionKey(k); start();
});
puerta({ caja: $('lvLogin'), entrar: start, conClave: async () => { if (await sessionOk()) start(); else { $('lvLogin').hidden = false; $('lvKey').focus(); } } });
