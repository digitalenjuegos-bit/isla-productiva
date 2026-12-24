/* Apertura de la sala: un video corto con los gráficos del propio juego que se repite, sin sonido, en la pantalla del
   docente mientras entran los estudiantes. No toca la sala: solo mira cuándo se ve la lista de espera.
   Uso, en el sala.html de cada juego: montarApertura('./juego/apertura/') → apertura.mp4 y apertura.webp.
   Si el video no carga (o el juego no tiene), la espera queda como siempre. Rehacer: qa/apertura/rodar.mjs */
export function montarApertura(carpeta) {
  const VIDEO = new URL(carpeta + 'apertura.mp4', document.baseURI).href, FOTO = new URL(carpeta + 'apertura.webp', document.baseURI).href;
  const espera = document.getElementById('sEspera'); if (!espera) return;
  let caja = null, video = null, falla = false;
  const quitar = () => { falla = true; espera.classList.remove('con-apertura'); if (caja) caja.remove(); caja = null; };
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function crear() {
    caja = document.createElement('div'); caja.className = 'sala-apertura';
    if (quieto) { const i = new Image(); i.alt = ''; i.onerror = quitar; i.src = FOTO; caja.append(i); }
    else {
      video = document.createElement('video'); Object.assign(video, { muted: true, loop: true, playsInline: true, poster: FOTO, preload: 'auto' });
      video.setAttribute('aria-hidden', 'true'); video.addEventListener('error', quitar); video.src = VIDEO; caja.append(video);
    }
    const datos = document.createElement('div'); datos.className = 'sala-datos'; datos.append(...espera.childNodes);
    espera.append(caja, datos); espera.classList.add('con-apertura');
  }
  const mirar = () => {
    const ver = !espera.hidden;
    if (ver && !caja && !falla) crear();
    if (video && caja) { if (ver) { if (video.paused) video.play().catch(() => {}); } else if (!video.paused) { video.pause(); video.currentTime = 0; } }
  };
  new MutationObserver(mirar).observe(espera, { attributes: true, attributeFilter: ['hidden'] }); mirar();
}
