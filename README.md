# Isla Productiva

Juego original de construcción con bloques para Economía IB, hecho sobre la base `base-juegos-economia`
(evaluación, panel docente, nóminas, notas, Excel y ranking en `base/`; el juego en `juego/`).

## Cómo se juega

Cada ronda: una pregunta del banco Aiken → si acierta, el estudiante elige **uno de dos lotes** de materiales
(el otro es su costo de oportunidad); si falla, recibe un lote pequeño → camina por la isla en primera persona durante
los segundos que fije el docente (ajuste «Segundos para construir por ronda»). Al responder todas, el juego termina y guarda la nota.

- Computador: clic en la escena para capturar el ratón; W/S o ↑ ↓ para avanzar y retroceder, ← → o Q/E para girar, A/D para paso al lado,
  Espacio para saltar, ratón para mirar (o arrastrar con el botón presionado),
  clic izquierdo para romper, clic derecho para poner, 1 a 4 o la rueda para elegir material, Enter para LISTO, Esc para soltar el ratón.
- Celular o tableta: palanca en el lado izquierdo (adelante/atrás avanza, a los lados gira), arrastrar en el lado derecho para mirar, tocar para la acción,
  botón ROMPER/PONER y botón de salto.
- Romper un tronco da 1 de madera y una roca da 1 de piedra. Ladrillo y vidrio solo llegan en los lotes (bienes escasos).
  Romper un bloque propio devuelve el material. El fondo de la isla no se puede romper.
- Cuatro proyectos (Granja, Taller, Mercado, Escuela) en parcelas de 4 × 4 marcadas en el claro central. Cada uno pide materiales y da un bono.
- Los lotes solo traen ladrillo y vidrio, y cada lote elegido deja fuera el otro. Los requisitos crecen con el número de preguntas: quien acierta todo puede completar los cuatro proyectos si reparte bien sus elecciones; cada error deja algún proyecto sin terminar.
- Valor de la isla = bloques útiles en las parcelas (hasta el requisito de cada proyecto) + bonos de proyectos completos. Apilar bloques de más no suma.
- Ranking: aciertos (ocultos), luego mayor valor de la isla, luego menor tiempo. La nota solo la ve el docente.
- Se guarda el avance (bloques, materiales, posición) en cada acción y cada 3 s; al recargar sigue donde iba.

## Originalidad

Del género de construcción con bloques toma solo la mecánica general (caminar, recolectar, construir), que no tiene dueño.
Nombre, reglas, mundo y estilo son propios: bloques de color plano sin texturas pixeladas, sin personaje ni brazo visible,
sin criaturas, sin herramientas, sin mesa de fabricación, sin ciclo día/noche, con rondas de preguntas y proyectos económicos.
No usa nombres, imágenes, sonidos ni elementos de ningún juego comercial.

## Probar

`node qa/probar.mjs` levanta la página (8777) y un Firebase imitado (8776) con datos ficticios.
Abrir `http://localhost:8777/?db=http://localhost:8776`. Visor de modelos: `http://localhost:8777/qa/modelos.html?ver=trajes`
(también `poses`, `bloques`, `naturaleza`, `maquetas`, `mar`).
Three.js 0.160 se carga desde jsDelivr, como en el kart.

## Niveles, trajes y efectos

- Experiencia: el valor de la isla de cada partida se suma al perfil del estudiante (guardado en `juegos/isla-productiva/perfiles/`), de una ADA a otra. Se suma al terminar la partida; al terminar, el intento queda cerrado en ese equipo.
- Niveles: Aprendiz (0), Constructor (40), Arquitecto (120), Maestro de obras (250), Leyenda de la isla (450). Cada nivel desbloquea un traje del constructor, que se elige en la pantalla final.
- El nivel no depende de la nota y no se muestra la nota a nadie más que al docente.
- Vista desde atrás con V o el botón 👁; sonido con M o 🔊 (sintetizado, sin archivos).
- Al romper: el bloque se encoge y suelta polvo de su color. Al completar un proyecto: fuegos de colores, letrero y sonido.
- En modo prueba del docente la experiencia no se guarda en el servidor.

## Segunda pasada (opiniones de jugadores y docentes)

- Ajustes (⚙): sensibilidad para mirar, campo de visión, empezar con vista desde atrás y calidad de imagen. Se guardan en el equipo.
- Calidad automática: si el equipo no llega a unos 28 cuadros por segundo, baja la resolución y la distancia de visión (nunca sube sola).
- Deshacer (Z o ↶) las últimas 30 acciones; mantener presionado pone o rompe en línea (clic sostenido o dedo quieto en celular).
- Aviso de costo de oportunidad al poner ladrillo o vidrio, y resumen final «La economía de tu isla»: lotes elegidos y renunciados, bienes escasos usados, proyectos sin terminar.
- Al terminar: puesto propio en la ADA y botón «Seguir construyendo (sin nota)» (isla libre, sin reloj ni guardado).
- Ranking proyectado: solo el top 10 (`rankingMax` en base/config.js).

## Modelos 3D (Blender)

- Se generan sin abrir la ventana: `/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 -P modelos/personaje.py` (y `modelos/mundo.py`). Salen en `juego/modelos/*.glb`; `modelos/comun.py` es el taller compartido.
- `juego/modelos3d.js` los carga, `juego/mundo.js` los dibuja atados a su celda (choque, mira y valor dependen solo de la cuadrícula) y `juego/entorno.js` pone nubes, islotes, velero, maquetas y sombras.
- Si un GLB no carga, el juego sigue con los bloques planos y la figura de cajas.
- Calidad alta: todo con sombras. Media: sin sombras. Baja: copas planas, sin adornos ni nubes.
- Los iconos `ic-*.png` son fotos de los bloques (visor, `?ver=icono&m=madera`).
