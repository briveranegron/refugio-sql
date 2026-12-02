# Refugio SQL — Rediseño (v2): que se sienta un JUEGO

El usuario juzgó la v1 "horrible": parece un panel de administración oscuro y genérico. El listón de calidad
es un juego web educativo pulido (estudiamos uno publicado): mundo vivo arriba, un soporte físico cálido
abajo, bocadillos con retrato, botones gruesos, resultados que cobran vida, efectos de sonido.
**Igualamos ese nivel de calidad y de jugabilidad con identidad 100 % propia.** No copiamos su aspecto:
nada de pixel art, pergamino medieval, marcos de madera, cintas/banderolas de tela, "conjuros", "Registro",
"pasar página", teal+madera. Ni sus textos ni sus nombres.

## Temática v2: REFUGIO DE DRAGONCITOS (decisión del usuario)

El refugio del Valle Bruma cuida **crías de dragón**. Sustituye a las 8 criaturas de la v1 (se retiran sus SVG).
Guía: **Lumo**, polilla-farol amiga de los dragones (rediseñada en el mismo estilo).

| slug       | nombre   | elemento | idea                               |
| ---------- | -------- | -------- | ---------------------------------- |
| `brasilla` | Brasilla | fuego    | brasa, llamita en la cola          |
| `marejo`   | Marejo   | agua     | marea, aletas, burbujas            |
| `musgario` | Musgario | planta   | musgo, cresta de hojas, flores     |
| `nimbo`    | Nimbo    | tormenta | nube esponjosa, chispitas          |
| `geodo`    | Geodo    | roca     | piedra con cristales de amatista   |
| `escarcha` | Escarcha | hielo    | cuernos de hielo, copos            |
| `penumbra` | Penumbra | sombra   | noche estrellada, luna en el pecho |
| `vilano`   | Vilano   | viento   | alas de diente de león             |

Arte final en `public/dragones/{slug}.svg` y `public/dragones/lumo.svg` (clases de animación: `c-shadow`,
`c-body`, `c-tail`, `c-wing-l`, `c-wing-r`, `c-eye`, `c-pupil`, `c-lid`, `c-mouth-neutral|happy|sad`, `c-accent`;
ids prefijados con el slug). Fuente: el workflow de arte deja los SVG en el scratchpad y se copian.

**Dataset v2** (renombrado): tabla `especies(especie, nombre, elemento, dieta, imagen)` con los 8 slugs de arriba
e `imagen = '/dragones/{slug}.svg'`; tabla **`dragones`** (antes `criaturas`): `id, nombre, especie, edad_meses,
peso_kg, salud, nido, apodo (NULL a propósito), llegada (fecha ISO)`. `nido` ∈ `'bosque','laguna','cueva','pradera','torre'`.
Capítulos v2: **c01 "El criadero"** (zona `criadero`: huevos que eclosionan, SELECT), **c02 "Los nidos"**
(zona `nidos`, WHERE), **c03 "La niebla"** (zona `niebla`, NULL/ORDER/LIMIT). Historia reescrita para dragones,
misma progresión pedagógica y mismos tipos de nivel; todos los niveles re-verificados.

## Identidad visual: "Cuaderno de campo del Valle Bruma"

- **Hora y lugar**: un valle con niebla al atardecer/anochecer. Cielo índigo-violeta → lavanda → melocotón en el
  horizonte; niebla lila que se desplaza; luciérnagas; farolillos ámbar. Cálido y mágico, no oscuro-SaaS.
- **Soporte de la interfaz**: un **cuaderno de campo** abierto (dos páginas) de **papel cuadriculado crema**
  con tapa de tela **verde musgo** y cantos redondeados, sujeto con **cinta washi** de colores, **clips**,
  **pegatinas** de las criaturas y anotaciones a mano. Las tarjetas son **fichas** de cartulina ligeramente
  giradas (±0.6–1.2°) con sombra suave. Nada de madera ni pergamino.
- **Paleta (tokens CSS en `resources/css/game.css`)**:
    - `--sky-1 #2a2350` `--sky-2 #4b3f7a` `--sky-3 #9b86c9` `--dusk #f3b89a` `--mist #d9cdf0`
    - `--moss #4f7d4a` `--moss-dark #355a35` `--leaf #8fbf6a`
    - `--lantern #ffc65a` `--lantern-deep #f29a3a` `--ember #e86a4a`
    - `--paper #fbf4e4` `--paper-2 #f3e8cf` `--grid rgba(84,110,160,.13)` `--ink #2b2540` `--ink-soft #5b5372`
    - estados: `--ok #4fa36b` + fondo `#e6f4e3`; `--bad #d9534f` + fondo `#fbe3df`; `--hint #5aa6d6`
- **Tipografía** (vía bunny en `vite.config.ts`): títulos **Fredoka** 600/700 (redondeada y gruesa, con
  contorno/sombra dura `--ink`), anotaciones a mano **Patrick Hand**, texto **Nunito** 500/700,
  código **JetBrains Mono**.
- **Botones "gruesos"**: borde 3 px `--ink`, radio 14 px, sombra dura inferior 4 px (`0 4px 0 var(--ink)`),
  al pulsar bajan 3 px y la sombra se reduce. Primario ámbar (`--lantern`), secundario azul pista, neutro papel.
  Iconos SVG propios (no emojis en UI principal).
- **Movimiento**: todo con GSAP o CSS; `prefers-reduced-motion` → solo fundidos. Se anima `transform`/`opacity`.
- **Sonido**: efectos sintetizados con WebAudio (sin archivos): `pop` (burbuja de diálogo), `chime` (acierto,
  arpegio), `bonk` (error suave), `click` (botones), `whoosh` (transición), `sparkle` (descubrimiento).
  Botón de sonido on/off en la barra (persistido en localStorage). Sin música en esta versión.

## Estructura de pantallas

### 1. Portada (`/`)

Pantalla completa con la **ilustración del valle al anochecer** en capas (montañas lejanas, bosque, niebla
que se desplaza en bucle, luciérnagas en partículas, farolillos que titilan). Logo **"Refugio SQL"** en
Fredoka con contorno grueso y ligera ondulación; subtítulo a mano "un refugio de criaturas que se cuida con SQL".
Lumo revolotea; 3–4 criaturas se asoman desde la hierba (aparecen con un rebote escalonado). Botón grueso
**"Entrar al refugio"** (o **"Continuar"** + nivel actual si hay progreso). Barra superior mínima: sonido, entrar.

### 2. Mapa del valle (`/refugio`)

Ilustración grande del valle (no una tarjeta oscura): camino serpenteante con **farolillos-hito** (un hito por
nivel) que recorre las 3 zonas (Recepción → Corrales → Niebla). Hito resuelto = farolillo encendido +
estrellas; disponible = farolillo que pulsa y Lumo revoloteando encima; bloqueado = apagado y con niebla.
Al pasar el ratón: ficha con título, tipo y estrellas. Cartel de madera NO; usa **etiquetas de papel con
cordel** colgando para nombres de zona. Cabecera: rango del jugador + barra de XP + contadores
(niveles, especies descubiertas). Acceso a **Bestiario** y **Manual**.

### 3. Nivel (`/niveles/{slug}`) — la pantalla clave

1. **Barra superior** (altura ~64 px, sobre el cielo): botón cuadrado "volver al mapa", **etiqueta de papel colgante**
   con "Recepción · 1 — Primer vistazo", a la derecha: Manual, Bestiario, sonido.
2. **Escena viva** (ancho completo, ~220–260 px de alto): hábitat ilustrado de la zona (capas con parallax suave),
   niebla y luciérnagas animadas, **Lumo** revoloteando. **Mecánica central: "los dragones acuden a tu consulta"**:
   al ejecutar, por cada fila del resultado que identifique a una criatura (columna `id`, `nombre` o `especie`
   que exista en el dataset visible) aparece su dragón en la escena (entra saltando desde un lado,
   escalonado, con globo de nombre). Filas no identificables → fichas de papel que caen. Límite ~12 sprites
    - "+N". Al **acertar**: todas saltan, corazones/destellos, Lumo hace una voltereta, sonido `chime`.
      Al **fallar**: soplo de niebla, los dragones se miran confundidos, Lumo se encoge, `bonk`.
      Antes de la primera consulta: 1–2 criaturas del capítulo deambulan en idle.
3. **Cuaderno abierto** (dos páginas sobre la tapa de tela verde, separadas por una espiral/costura):
    - **Página izquierda — Diario**: narración en cursiva con filete lateral; **bocadillos de diálogo** con
      retrato animado (mini `CharacterStage`) que aparecen uno a uno con `pop` y efecto máquina de escribir
      (clic = completar). Los textos de `success` se **añaden** como nuevos bocadillos al acertar.
      Debajo, ficha **"Tu encargo"** (icono de portapapeles, washi arriba) con la tarea; y ficha
      **"Fichas del refugio"** con cada tabla: nombre en etiqueta, columnas con puntos guía y tipo en español
      (número / texto / decimal / fecha); clic en un nombre lo inserta en el editor.
    - **Página derecha — Tu consulta**: título a mano, botones pequeños **Manual** y **Borrar**; editor
      CodeMirror con estilo de ficha (número de línea en margen rojo de cuaderno); botón grande
      **"¡Llamar a los dragones!"** (Ctrl+Enter) que ejecuta en el navegador **y** entrega al servidor en un
      solo gesto; botón **Pista · quedan N** (azul); atajo visible. Debajo **"Respuesta del refugio"**: tabla
      con cabecera tinta, filas con stagger, nº de filas; botón discreto **"Ver paso a paso"** que abre el
      Visualizador de ejecución en un panel/drawer. Tarjeta de **veredicto**: verde con check dibujado
      ("¡Los dragones responden! Consulta correcta") o roja con aspa y explicación (mensaje, error amable,
      malentendido, diff de filas). Si correcto: estrellas que se rellenan una a una + "+XP" que sube, y
      botón grueso **"Siguiente encargo →"**. Para `predict`: antes de la 1ª consulta, ficha con la pregunta
      y campo numérico.
4. **Transición entre niveles**: la página del cuaderno se desliza/gira (whoosh).
5. **Responsive**: < 900 px las páginas se apilan; la escena baja a 160 px.

### 4. Manual de la cuidadora (`/manual`)

Cuaderno con una ficha por concepto SQL: nombre en etiqueta (`SELECT … FROM`), "Cómo se escribe" (fórmula),
"En el refugio" (ejemplo con el dataset), explicación corta. Conceptos aprendidos se muestran; los que no,
con borde discontinuo, candado y "Se aprende en Corrales · 3". Barra de progreso "N de M técnicas".
Contenido en `content/concepts.json` (lo escribe backend).

### 5. Bestiario (`/bestiario`) — el toque coleccionista

Rejilla de los 8 dragones como **cromos** (polaroid con washi): retrato animado en hover, nombre, elemento
con insignia de color, dieta, dato curioso. Los no descubiertos: **silueta** oscura y "???". Una especie se
descubre al resolver un nivel cuya solución devuelve dragones de esa especie (calculado en `levels:sync`).
Al descubrir una nueva tras acertar: **toast/modal "¡Nueva especie descubierta!"** con destello y `sparkle`.

### 6. Rango

Por XP: Semilla (0) → Brote (60) → Farolillo (170) → Luz del Valle (400). El rango máximo llega en el capítulo 3 (17 niveles dan como mucho 510 XP). Se muestra en mapa y barra.

## Cambios de backend/contenido (v2)

- `content/concepts.json`: lista ordenada `{ key, title, formula, example, explanation, introducedBy: levelSlug }`
  cubriendo todos los conceptos de los 17 niveles.
- `content/species.json` (o leer de la tabla `especies` del seed): `{ slug, name, element, diet, fact }` con dato curioso original.
- `levels:sync` calcula `reveals` (especies cuyas criaturas aparecen en el resultado de la solución en el dataset
  visible, identificadas por `id`, `nombre` o `especie`).
- `SubmitResponse` añade `discovered: SpeciesCard[]` (especies nuevas desbloqueadas en esta entrega) y `rank`.
- Rutas nuevas: `GET /manual` (`play/Manual`), `GET /bestiario` (`play/Bestiary`). `PlayerSummary` añade
  `rank: { key, title, nextAt: number|null }` y `discovered: number`, `totalSpecies: number`.
- Todo esto se refleja en `resources/js/game/types.ts` (tipos añadidos, sin romper los existentes).

## Criterios de "listo"

- A primera vista parece un juego ilustrado y cálido, no un dashboard. Ningún fondo plano oscuro tipo app.
- El flujo de un nivel se completa con un solo botón principal y produce una reacción visible en la escena.
- Coherencia: mismas tipografías, botones, fichas, iconos y paleta en todas las pantallas.
- Sin errores de consola; `npm run types:check`, `npm run build`, `php artisan test`, `levels:verify` en verde.
- Funciona a 1366×860 y a 390×844.
