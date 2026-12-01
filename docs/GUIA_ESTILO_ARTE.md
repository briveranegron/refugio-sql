# Guía de estilo: Refugio de Dragoncitos del Valle Bruma

Referencias canónicas: `brasilla.svg` (fuego) y `marejo.svg` (agua). Antes de dibujar, ábrelas y **copia su esqueleto**. Si algo no está aquí, manda lo que hagan ellas.
Hoja de estados (neutral, ojos cerrados + feliz, triste y 96 px): `referencia_estados.png`.

## 1. Sensación

Libro ilustrado infantil o juego indie cozy. Crías rechonchas, blanditas y brillantes, como un juguete de vinilo iluminado por un farolillo al anochecer. Todo es redondeado: no hay puntas afiladas, y hasta los pinchos tienen la punta curvada.
Los diseños son 100 % originales. No te acerques a Pokémon, Spyro, Cómo entrenar a tu dragón ni a ninguna otra franquicia. Si un diseño recuerda a una criatura conocida, cambia la silueta o el motivo elemental (ver la sección 9).

## 2. Lienzo y proporciones (viewBox 0 0 256 256)

| Elemento                                             | Valor de referencia                                                                                  |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Altura total (de los cuernos o la cresta a los pies) | unos 195 px (y ≈ 30 → 234), un 75 %                                                                  |
| Cabeza                                               | unos 45-48 % de la altura: elipse de unos 115 × 96 centrada en (128, 96). Es más ancha que el cuerpo |
| Cuerpo                                               | forma de pera de unos 96 × 93 (y 136 → 229). La cabeza lo solapa                                     |
| Panza                                                | elipse de unos 62 × 64 centrada en (126, 193), con 3 arcos de segmento                               |
| Pies                                                 | 2 elipses de unos 36 × 22 en y ≈ 223, con 2 líneas de dedos cada una                                 |
| Bracitos                                             | elipses de 16 × 27 giradas ±28°, apoyadas sobre la panza                                             |
| Ojos                                                 | **enormes**: rx 13-14,5 y ry 16-17, con los centros en y ≈ 100 y unos 46 px de separación            |
| Sombra                                               | elipse en (132, 231) de 70 × 9, color #2b2540 con opacidad .18                                       |

Vista de 3/4 hacia la izquierda del espectador, muy sutil: el ojo izquierdo (el lejano) es un poco más pequeño (13×16 frente a 14,5×17) y los rasgos se desplazan unos 4 px a la izquierda. La boca va en x ≈ 124, y ≈ 121. La cola sale por la derecha.
Los diseñadores pueden variar la silueta (más alto, más redondo, con orejas o crestas distintas), pero deben mantener la cabeza grande, los ojos, la posición de la boca y los pies cortitos.

## 3. Contorno

- Tinta cálida **#2b2540**. Se pone en el grupo `c-body`: `stroke="#2b2540" stroke-linecap="round" stroke-linejoin="round"`.
- Grosores: **3,5** en siluetas grandes (cabeza, cuerpo, pies, alas y cola), **3** en piezas medianas (brazos, orejas, llama, boca) y **2-2,2** en detalles de tinta (dedos, garritas).
- Las líneas internas que no son tinta (costillas de las alas, segmentos de la panza) usan un tono oscuro del propio elemento, con grosor 1,8-2 y opacidad .8, nunca la tinta.
- La tinta de cabeza y cuerpo es un `<use>` con `fill="none"` dibujado _después_ del sombreado, para que el contorno quede encima de todo.

## 4. Luz y sombreado (la luz viene de arriba a la izquierda)

Cada parte grande se construye con 4 capas, en este orden:

1. **Relleno**: un `radialGradient` con `gradientUnits="userSpaceOnUse"` y el foco arriba a la izquierda de la pieza. Para la cabeza: cx 100, cy 66, r 120. Para el cuerpo: cx 108, cy 150, r 100. Paradas: claro (0) → base (.45-.5) → sombra (1).
2. **Media luna de sombra**: un path en `evenodd` (rectángulo menos una elipse desplazada arriba a la izquierda) recortado con el clipPath de la pieza. Va con color de sombra profunda y opacidad .35. Así sale una sombra suave abajo a la derecha.
3. **Oclusión de la barbilla**: una elipse en (128, 141) de 92 × 26, con el color de sombra y opacidad .3, recortada al cuerpo. Es la sombra que la cabeza proyecta sobre el pecho. Dibújala _después_ de la panza.
4. **Luz de borde**: un trazo de 2,5 px con el tono de borde del elemento y opacidad .7-.8, unos 4 px por dentro del borde inferior derecho de la cabeza, el cuerpo y la cola. Es el reflejo del farolillo y da el toque mágico.
   Como los degradados usan `userSpaceOnUse`, los párpados pueden rellenarse con el mismo `url(#slug-grad-head)` y encajan sin costuras.

## 5. Brillos

- En la cabeza: una elipse blanca de 15 × 6,5 girada -28° en (98, 66) con opacidad .45-.5, y un punto de r 2,6 en (116, 58) con opacidad .55-.6.
- En los pies: una elipse blanca de 6 × 2,6 con opacidad .35. En la panza, un destello de r 1,8.
- En los ojos hay **2 reflejos** dentro de `c-pupil`: uno grande arriba a la izquierda (elipse de unos 4,6 × 5,2) y uno pequeño abajo a la derecha (círculo de r 2,2-2,4), los dos en blanco puro.
- El iris es un degradado vertical: tinta (.35) → tono oscuro del elemento (.75) → tono brillante del elemento (1). La pupila es #1a1426 y es grande (7 × 9).
- En las alas, una línea blanca con opacidad .5 recorre el borde de ataque.

## 6. Paletas por elemento

Columnas: claro / base / sombra (paradas del degradado de piel) · sombra profunda (media luna y oclusión) · borde · panza (centro → medio → borde y trazo) · alas o membrana (arriba → abajo, costillas) · iris (oscuro → brillante) · acento.

| Elemento                                 | Piel claro / base / sombra  | Sombra prof. | Borde   | Panza                                      | Alas o membrana                      | Iris              | Acento                                                                    |
| ---------------------------------------- | --------------------------- | ------------ | ------- | ------------------------------------------ | ------------------------------------ | ----------------- | ------------------------------------------------------------------------- |
| **Fuego** (Brasilla)                     | #ffac78 / #f7744a / #dc4a3c | #c4442b      | #ffd0a0 | #fffbe6 → #ffe6a6 → #ffa95a, trazo #e98a45 | #ffc9a0 → #ff7d6b, costillas #d9473f | #7a3226 → #ff9b3d | llama #fff4b0, #ffe680, #ff9a2e, #f04f2e; carbón #4a3352 / #ff9a45        |
| **Agua** (Marejo)                        | #9ff0e4 / #43c3d0 / #2b88c4 | #1f5fa3      | #c9fff6 | #f4fffb → #c6f7e6 → #86e2cc, trazo #3fb5a9 | #d4f8ff → #5fb4ef, costillas #2f86c2 | #1d5878 → #5fe3ff | burbujas #fff → #cff6ff → #7fd3f5 (trazo #2f86c2); espuma #e9fcff         |
| **Planta**                               | #c8f08a / #7cc95a / #3f9a52 | #2e7a4a      | #eaffc0 | #fffde8 → #f1f7c4 → #d2e98e, trazo #9cc35a | #e4ffb0 → #8fd06a, nervios #4a9a48   | #2f5a2e → #a8e85a | hojas #9be26a / #5fb04e, flor #ff9fc0 con centro #ffe27a                  |
| **Tormenta**                             | #c9b8ff / #8f7ae6 / #5a4bb8 | #43379a      | #e6dcff | #fdfbff → #e6e0ff → #b8aef0, trazo #8a7cd8 | #e0d6ff → #9d8cf0, costillas #5a4bb8 | #3a2f7a → #ffe45c | chispas #ffe45c / #fff6b0, nubecita #eef0ff                               |
| **Roca**                                 | #e2c9a6 / #b8946c / #85674c | #6a503c      | #f6e4c8 | #fffaf0 → #f0e2c8 → #d8c09c, trazo #b79a74 | #e8d4b4 → #b08a64, costillas #7d5f46 | #4a3828 → #f0b050 | gemas #7fd8c8 / #ff9fb0, guijarros #9a8470                                |
| **Hielo**                                | #eafcff / #a9e4f7 / #6bb4e0 | #4f8ec8      | #ffffff | #ffffff → #eaf8ff → #c4e8fa, trazo #8cc8ea | #f4fdff → #b4e2f8, costillas #6bb4e0 | #2d4f7a → #9ae8ff | copos y cristal #ffffff / #c8f2ff, con trazo #6bb4e0                      |
| **Sombra**                               | #8a7aa8 / #5b4a7e / #3a2e58 | #261d40      | #c8a8ff | #f3ecff → #d8c8f4 → #a890d8, trazo #7e68b0 | #b49ad8 → #6a548f, costillas #3a2e58 | #2b2540 → #d08cff | motas estelares #f0d8ff, lunita #fff3c4 (luz que contrasta)               |
| **Viento**                               | #f4fff6 / #bfeedd / #84cdb8 | #5ea89a      | #ffffff | #ffffff → #effff8 → #cdeee2, trazo #8acbb8 | #ffffff → #c8f0e4, costillas #84cdb8 | #2f4f5a → #7ff0d0 | espirales y remolinos #ffffff / #a8e8d8, hojitas #f6c86a                  |
| **Guía** (el anciano amable del refugio) | #ffe8a8 / #f5c25a / #d9963c | #b8782e      | #fff4d0 | #fffdf2 → #fff0c8 → #f2d48c, trazo #d8ac5a | #ffe6f0 → #f2a8c8, costillas #c8749a | #5a3a2a → #ffcf5a | farolillo #ffd86a con brillo #fff6c8 y marco #6a4a3a; luciérnagas #fff3a0 |

Compartido por todos:

- Mejillas: una elipse de unos 10-11 × 6-6,5 bajo cada ojo. En pieles cálidas, #ff6f8a con opacidad .45. En pieles frías, #ff9aa2 con opacidad .6, porque el rosa sobre azul se vuelve lila.
- Pecas: 3 puntitos en abanico junto a cada mejilla, con el color de luz del elemento (fuego #ffd46a, agua #dafff8…).
- Fosas nasales: 2 trazos cortos de 3 px con el tono oscuro de la piel.
- Boca abierta: #7a2638. Lengua: #ff7f94.
- Cuernos (si los hay): crema `#fff2d2 → #f0b76f` o perla `#ffffff → #b9e9e4`, con 1 anillo de 2 px en un tono tostado.

## 7. Estructura obligatoria (copia y rellena)

Todos los `id` llevan el prefijo del slug. Las clases van en los grupos, nunca en los `id`. Se dibuja de atrás hacia delante.

```xml
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 256 256" data-slug="SLUG">
<defs>
  <radialGradient id="SLUG-grad-head" gradientUnits="userSpaceOnUse" cx="100" cy="66" r="120">…</radialGradient>
  <radialGradient id="SLUG-grad-body" gradientUnits="userSpaceOnUse" cx="108" cy="150" r="100">…</radialGradient>
  <radialGradient id="SLUG-grad-belly" …/> <linearGradient id="SLUG-grad-wing" …/> <linearGradient id="SLUG-grad-iris" …/>
  <path id="SLUG-p-head" d="…"/>  <path id="SLUG-p-body" d="…"/>
  <clipPath id="SLUG-clip-head"><use xlink:href="#SLUG-p-head"/></clipPath>
  <clipPath id="SLUG-clip-body"><use xlink:href="#SLUG-p-body"/></clipPath>
</defs>
<ellipse class="c-shadow" cx="132" cy="231" rx="70" ry="9" fill="#2b2540" opacity=".18"/>
<g class="c-body" stroke="#2b2540" stroke-linecap="round" stroke-linejoin="round">
  <g class="c-tail"> cola (su base queda oculta tras el cuerpo) [+ c-accent si va pegado a la cola] </g>
  <g class="c-wing-r"> ala lejana: base en el hombro derecho (unos 158,163) </g>
  <g class="c-wing-l"> ala cercana: base en el hombro izquierdo (unos 100,163) </g>
  cuerpo: relleno (use), media luna, panza y segmentos, oclusión de la barbilla, luz de borde, tinta (use)
  brazos, pies y dedos, brillos de los pies
  cuernos u orejas o crestas (DETRÁS de la cabeza)
  cabeza: relleno (use), media luna, luz de borde, brillos, mechón, tinta (use)
  mejillas, pecas, fosas nasales
  <g class="c-eye"> iris (con tinta) <g class="c-pupil"> pupila + 2 reflejos </g></g>   ← ojo izquierdo
  <g class="c-eye"> … </g>                                                        ← ojo derecho
  <g class="c-lid" opacity="0"> 2 elipses con fill url(#SLUG-grad-head) unos 2,5 px mayores que cada ojo + 2 arcos ‿ de tinta </g>
  <g class="c-mouth-neutral"> … </g>
  <g class="c-mouth-happy" opacity="0"> … </g>
  <g class="c-mouth-sad" opacity="0"> … </g>
</g>
<g class="c-accent"> si el acento flota (burbujas, chispas, copos…) va aquí, fuera de c-body </g>
</svg>
```

Las tres bocas comparten centro, en (124, 121-128):

- Neutral: la "w" `M114 121Q119 126 124 121Q129 126 134 121`, con colmillito opcional.
- Feliz: una "D" `M112 119Q124 121 136 119Q134 135 124 136Q114 135 112 119Z` con lengua.
- Triste: `M115 127Q124 119 133 127`.

Pivotes para animar (con transform-box: fill-box): `c-wing-l` gira desde su esquina inferior derecha y `c-wing-r` desde la inferior izquierda, así que la base del ala tiene que estar en esa esquina. `c-tail` gira desde su extremo izquierdo inferior, el que se une al cuerpo. Las alas y la cola deben solapar el cuerpo unos 8-10 px para que no se vea un hueco al moverse.

## 8. Comprobaciones antes de entregar

- Renderiza a 512 px y mira el resultado. Luego a 96 px: la silueta y los ojos deben leerse, y el acento debe verse como una mancha de color clara.
- Pon `c-lid` y `c-mouth-happy` a opacidad 1: el párpado no debe dejar ver el borde del ojo y la boca debe caer en el mismo sitio.
- Menos de 20 KB (las referencias pesan unos 10 KB). Sin `<script>`, `<image>`, `<text>` ni filtros. Todos los `id` con el prefijo `slug-`.

## 9. Errores que hay que evitar

- Que parezca otra cosa: ojos pequeños, hocico largo, cuerpo delgado o patas largas (se pierde el aire de cría). Proporciones de "lagarto naranja con llama en la cola" (para Brasilla, la llama nace de un **carbón facetado** y lleva cuernos, alas de murciélago y aletas en las orejas: no la simplifiques). Siluetas que recuerden a monstruos de franquicias conocidas.
- Contorno negro puro o de grosor irregular. Esquinas en inglete (usa siempre `round`). Líneas internas en tinta gruesa.
- Sombreado plano sin media luna, o una media luna demasiado oscura (no pases de opacidad .4). Luz que viene de la derecha.
- Gradientes con `objectBoundingBox` en cabeza y cuerpo (luego los párpados no encajan).
- Rosa sobre azul sin compensar (queda lila sucio). Paletas de más de unos 6 tonos por dragón, sin contar las mejillas y los acentos.
- Acentos demasiado pequeños o pegados a la silueta (a 96 px desaparecen), o tantos que ensucian. Bastan 3-4 elementos.
- Alas tan grandes que tapan la cola o el acento. Partes que se salen del lienzo (deja 8 px de margen).
- `id` sin prefijo, clases en `id`, bocas en posiciones distintas, o `opacity` en el path en lugar del grupo `c-lid` o `c-mouth-*`.
