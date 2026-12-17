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

```
python3 qa/fake-firebase.py 8766
python3 -m http.server 8771
```

Abrir `http://localhost:8771/?db=http://localhost:8766` (necesita un banco y una nómina en el servidor falso).
Three.js 0.160 se carga desde jsDelivr, como en el kart.
