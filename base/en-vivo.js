/* Pantalla en vivo de la sala, lado del docente: se enciende sola al empezar y muestra jugar a un estudiante junto al ranking.
   En AUTO pasa de uno a otro; al tocar un nombre se queda con ese. Solo el estudiante que se mira manda su imagen (en-vivo-envio.js).
   TODOS divide la pantalla y muestra a todos los participantes a la vez (en-vivo-todos.js).
   Se apaga en un juego con JUEGO.sala.vivo = false. */
import { saveSalaCampo, oirVista, borrarVista } from './store.js'; import { crearTodos } from './en-vivo-todos.js';
const SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="4" width="20" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10 8v6l5-3zM8 21h8" fill="currentColor" stroke="currentColor"/></svg>', TURNO = 15000, LATIDO = 7000;
export function crearVivo() {
  let caja = null, actual = '', auto = true, desde = 0, js = [], sala = null, deja = null, latido = 0, cont = Date.now() % 1e6, imagen = 0, fase = '', cual = ''; const todos = crearTodos(id => { auto = false; mostrar(id); });
  const id$ = i => document.getElementById(i), $ = q => caja.querySelector(q), pon = (e, t) => { if (e.textContent !== t) e.textContent = t; }, juega = j => j.activo && !j.fin && !(j.llegada > 0);
  function crear() {
    caja = document.createElement('section'); caja.className = 'ev-vivo'; caja.hidden = true; caja.setAttribute('aria-label', 'Partida en vivo');
    caja.innerHTML = '<header><span class="luz">EN VIVO</span><div><h2></h2><p></p></div><button type="button" class="ev-btn azul xs" data-d="-1" aria-label="Jugador anterior">◂</button><button type="button" class="ev-btn azul xs" data-d="1" aria-label="Jugador siguiente">▸</button><button type="button" class="ev-btn xs" data-d="auto"></button><button type="button" class="ev-btn azul xs" data-d="todos"></button><button type="button" class="ev-btn azul xs" data-d="gran">AMPLIAR</button></header><div class="tv"><canvas width="512" height="288"></canvas><b role="status"></b></div>';
    const izq = document.createElement('div'), m = id$('sMonte'); izq.className = 'ev-izq'; m.before(izq); izq.append(caja, m); $('.tv').append(todos.nodo); id$('sVivo').classList.add('con-vivo');
    caja.addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (!b) return; const d = b.dataset.d;
      if (d === 'auto') { auto = !auto; desde = Date.now(); rotular(); } else if (d === 'todos') { if (todos.abierto) mostrar(actual || (js[0] || {}).id); else dividir(); } else if (d === 'gran') { if (document.fullscreenElement === caja) document.exitFullscreen(); else caja.requestFullscreen().catch(() => {}); } else { auto = false; salta(+d); } });
    document.addEventListener('fullscreenchange', () => pon($('[data-d="gran"]'), document.fullscreenElement === caja ? 'REDUCIR' : 'AMPLIAR'));
    id$('sTabla').addEventListener('click', e => { const li = e.target.closest('li'), b = li && li.querySelector('.ev-tv'); if (!b || caja.hidden) return; auto = false; mostrar(b.dataset.id); caja.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); });
    setInterval(() => { if (caja.hidden) return; if (todos.abierto) return rotular(); if (auto && Date.now() - desde > TURNO) salta(1); if (actual && !document.hidden && Date.now() - latido > LATIDO) pedir(); rotular(); }, 1000);
  }
  const pedir = () => { latido = Date.now(); saveSalaCampo('mira', actual + '|' + (++cont)).catch(() => {}); };
  function salta(d) { const L = js.filter(j => !auto || juega(j)); if (!L.length) return; const i = L.findIndex(j => j.id === actual); mostrar(L[i < 0 ? 0 : (i + d + L.length) % L.length].id); }
  function dividir() { if (deja) deja(); deja = null; todos.pintar(js); todos.abrir(); rotular(); }
  function mostrar(id) { if (!id) return; const vuelve = todos.abierto; todos.cerrar(false); desde = Date.now(); if (id !== actual || vuelve) { actual = id; imagen = 0; fase = ''; pedir(); if (!deja) deja = oirVista(llega); } rotular(); }
  function llega(t) {
    const a = String(t || '').split('|'); if (a.length !== 4 || a[0] !== actual || !a[3].startsWith('data:image/jpeg;base64,')) return;
    const i = new Image(), de = actual; i.onload = () => { if (de !== actual) return; const c = $('canvas'); if (c.width !== i.width || c.height !== i.height) { c.width = i.width; c.height = i.height; } c.getContext('2d').drawImage(i, 0, 0); imagen = Date.now(); fase = a[2]; cual = de; rotular(); }; i.src = a[3];
  }
  function rotular() {
    const T = todos.abierto; caja.classList.toggle('con-todos', T); pon($('[data-d="todos"]'), T ? 'VER UNO' : 'TODOS'); caja.querySelectorAll('[data-d="-1"],[data-d="1"],[data-d="auto"]').forEach(b => { b.hidden = T; });
    if (T) { pon($('h2'), 'Todos los participantes'); pon($('p'), js.filter(juega).length + ' jugando · toca una pantalla para verla en grande'); pon($('.tv b'), ''); document.querySelectorAll('#sTabla .en-vivo').forEach(l => l.classList.remove('en-vivo')); return; }
    const j = js.find(x => x.id === actual), b = $('[data-d="auto"]'); pon(b, auto ? 'AUTO: SÍ' : 'AUTO: NO'); b.classList.toggle('verde', auto); b.classList.toggle('gris', !auto); b.setAttribute('aria-pressed', auto); b.title = auto ? 'Cambia de jugador cada 15 segundos' : 'Se queda con este jugador';
    const espera = Date.now() - (imagen || desde), viejo = !imagen || espera > 9000;
    pon($('h2'), j ? j.pos + '.º ' + j.nombre : 'Esperando jugadores'); pon($('p'), !j ? '' : j.fin || j.llegada > 0 ? 'Ya terminó' : !j.activo ? 'Sin señal' : fase === 'lee' && !viejo ? 'Responde una pregunta o lee un mensaje' : 'Jugando');
    pon($('.tv b'), !j ? '' : !viejo ? '' : j.fin || j.llegada > 0 ? j.nombre + ' ya terminó' : espera < 9000 ? 'Conectando con ' + j.nombre + '…' : 'Sin imagen de ' + j.nombre + ': puede tener el juego en segundo plano o estar sin internet'); $('canvas').classList.toggle('vieja', viejo || cual !== actual);
    document.querySelectorAll('#sTabla li').forEach(li => { const t = li.querySelector('.ev-tv'); li.classList.toggle('en-vivo', !!t && t.dataset.id === actual); });
  }
  function apagar() { todos.cerrar(false); if (deja) deja(); deja = null; actual = ''; auto = true; if (document.fullscreenElement === caja) document.exitFullscreen(); caja.hidden = true; document.querySelectorAll('#sTabla .en-vivo').forEach(l => l.classList.remove('en-vivo')); [3000, 9000].forEach(ms => setTimeout(() => { if (caja.hidden) borrarVista().catch(() => {}); }, ms));   /* no queda guardada ninguna imagen */ }
  return { pintar(l, s) {
    if (!caja) { if (!s || !id$('sMonte')) return; crear(); }
    if (sala && s && s.id !== sala.id && (actual || todos.abierto)) apagar(); js = l; sala = s;
    if (!s || s.estado !== 'jugando') { if (!caja.hidden) apagar(); id$('sVivo').classList.remove('jugando'); return; }
    caja.hidden = false; id$('sVivo').classList.add('jugando');
    js.forEach((j, i) => { const li = id$('sTabla').children[i]; if (!li) return; let b = li.querySelector('.ev-tv'); if (!b) { b = document.createElement('button'); b.type = 'button'; b.className = 'ev-tv'; b.innerHTML = SVG; li.append(b); } if (b.dataset.id !== j.id) { b.dataset.id = j.id; b.title = 'Ver a ' + j.nombre; b.setAttribute('aria-label', 'Ver en vivo a ' + j.nombre); } });
    if (todos.abierto) { todos.pintar(js); return rotular(); }
    const j = js.find(x => x.id === actual); if (!j) { actual = ''; auto = true; salta(1); if (!actual && js.length) mostrar(js[0].id); } else if (auto && !juega(j) && Date.now() - desde > 4000) salta(1);
    rotular();
  } };
}
