# Refugio SQL — contrato de construcción (MVP)

Juego web para aprender SQL. El jugador es la nueva persona cuidadora del **Refugio del Valle Bruma**,
un santuario de criaturas fantásticas **100 % originales**. El bestiario del refugio ES la base de datos.
Guía: **Lumo**, una polilla-farol que habla con el jugador.

Diseño de referencia completo: `../docs/DISENO.md` (raíz AprendeSQL). Este archivo manda sobre él
cuando difieran (este es el recorte del MVP).

## Reglas duras

- Todo original: nada de Pokémon (nombres, criaturas, Pokébolas, tabla de tipos, estilo) ni de
  "Kingdom of Records" (código, textos, historia, formato de niveles, nombres easy/medium/hard).
  No leer ni usar la carpeta `../svg` (arte con copyright de terceros).
- Textos del juego en **español** neutro, tuteando, sin género para el jugador ("te damos la bienvenida").
- Código (clases, variables, claves JSON) en **inglés**.
- La solución, los resultados esperados y los datasets ocultos **nunca** llegan al navegador. El `diff` de una
  entrega solo lleva filas del propio jugador (`extra`), recuentos (`missingCount`, `extraCount`) y los nombres
  de columna esperados que la tarea ya muestra en `` `código` `` (el resto llega como `'?'`); `missing` va vacío.
  En niveles `predict` no hay `diff` hasta que la predicción queda fijada.
- La ruta del proyecto tiene doble espacio: `D:\Sistemas  PHP\Sistemas\AprendeSQL\refugio-sql`. Citar siempre.
- Entorno Windows. En Bash, antes de `npm`/`node`: `eval "$(fnm env --shell bash)"`. Composer:
  `php C:/Users/BryanR/bin/composer.phar`. PHP 8.4 con `sqlite3` y `pdo_sqlite`.
- Tests: PHPUnit (`php artisan test`). Frontend: `npm run build` y `npm run types:check`.
- Varios agentes trabajan a la vez en la misma carpeta. **Toca solo tus archivos** (tabla de abajo).
  Si un error de compilación viene de archivos de otro agente, ignóralo: lo arregla la integración.

## Reparto de archivos

| Agente                                     | Archivos                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| backend                                    | `sandbox/`, `app/Domain/**`, `app/Models/{Chapter,Level,Player,Attempt,LevelProgress}.php`, `app/Http/Controllers/Play/**`, `app/Http/Middleware/EnsurePlayer.php`, `app/Console/Commands/**`, `database/migrations/*_refugio_*`, `routes/play.php` (+ una línea `require` en `routes/web.php`), `bootstrap/app.php` (registro de middleware), `tests/Feature/Play/**`, `tests/Unit/Sql/**` |
| content                                    | `content/**`                                                                                                                                                                                                                                                                                                                                                                                |
| art                                        | `public/criaturas/*.svg`, `public/escenas/*.svg`, `resources/js/game/stage/**`, `resources/js/game/characters/**`                                                                                                                                                                                                                                                                           |
| frontend                                   | `resources/js/pages/play/**`, `resources/js/layouts/GameLayout.vue`, `resources/js/game/{sql,editor,results,hints,ui}/**`, `resources/js/app.ts`, `resources/css/game.css` (+ import en `app.css`)                                                                                                                                                                                          |
| visualizer                                 | `resources/js/game/visualizer/**`                                                                                                                                                                                                                                                                                                                                                           |
| compartido (ya escrito, no cambiar firmas) | `resources/js/game/types.ts`, `resources/js/game/events.ts`                                                                                                                                                                                                                                                                                                                                 |

## Dataset `refugio` (content/datasets/refugio/)

- `schema.sql`: `CREATE TABLE` de todas las tablas.
- `seed.sql`: datos **visibles** (los que ve y consulta el jugador).
- `hidden/a.sql`, `hidden/b.sql`, `hidden/c.sql`: mismos esquemas, **otros datos** (incluyen casos
  frontera: apodos todos NULL / ninguno NULL, empates, textos con mayúsculas distintas, etc.).
  Sirven para detectar respuestas "copiadas" del resultado (`hidden_data`).

Tablas (nombres que NO sean palabras clave de SQLite):

```sql
CREATE TABLE especies (
  especie   TEXT PRIMARY KEY,   -- 'musgolin', 'chispurra', ...
  nombre    TEXT NOT NULL,      -- 'Musgolín'
  elemento  TEXT NOT NULL,      -- 'planta','tormenta','fuego','agua','roca','sombra','viento','hielo'
  dieta     TEXT NOT NULL,      -- 'herbívora','omnívora','minerales','luz', ...
  imagen    TEXT NOT NULL       -- '/criaturas/musgolin.svg'
);
CREATE TABLE criaturas (
  id            INTEGER PRIMARY KEY,
  nombre        TEXT NOT NULL,         -- nombre propio: 'Bruma', 'Tizón', ...
  especie       TEXT NOT NULL REFERENCES especies(especie),
  edad_meses    INTEGER NOT NULL,
  peso_kg       REAL NOT NULL,
  salud         INTEGER NOT NULL,      -- 0..100
  corral        TEXT NOT NULL,         -- 'bosque','laguna','cueva','pradera','torre'
  apodo         TEXT,                  -- NULL a propósito en varias filas (capítulo de NULL)
  rescatada_en  TEXT NOT NULL          -- fecha ISO 'YYYY-MM-DD'
);
```

Seed visible: ~14–18 criaturas, todas las especies representadas, varias con `apodo` NULL.

### Especies originales (fijas; art y content deben usar exactamente estos slugs)

| slug        | nombre    | elemento | idea visual (original)                                           |
| ----------- | --------- | -------- | ---------------------------------------------------------------- |
| `musgolin`  | Musgolín  | planta   | bolita de musgo con setitas en la espalda, ojos grandes          |
| `chispurra` | Chispurra | tormenta | gato-nubecilla gris que suelta chispitas, cola en zigzag de nube |
| `brasetera` | Brasetera | fuego    | pequeña tetera viviente con brasas dentro y vapor por el pitorro |
| `gotalina`  | Gotalina  | agua     | medusa con forma de gota que flota, tentáculos cortos            |
| `cantillo`  | Cantillo  | roca     | guijarro tímido con musgo encima y patitas cortas                |
| `sombrilla` | Sombrilla | sombra   | murcielaguito-paraguas morado oscuro, ojos que brillan           |
| `plumbrisa` | Plumbrisa | viento   | búho-vilano de diente de león que flota                          |
| `escarchin` | Escarchín | hielo    | erizo pequeño con púas de cristal de hielo azul claro            |

Guía: `lumo` (polilla-farol con abdomen que brilla como un farolillo, alas suaves). No es especie del dataset.

## Formato de nivel (content/chapters/{NN-slug}/)

`chapter.json`:

```json
{
    "slug": "c01-recepcion",
    "position": 1,
    "title": "La recepción",
    "intro": "Texto corto…",
    "zone": "recepcion"
}
```

`levels/{NN}-{slug}.json` (el slug final del nivel = `{chapterPrefix}-n{NN}-{slug}`, p. ej. `c01-n01-primer-vistazo`):

```json
{
    "slug": "c03-n02-sin-apodo",
    "position": 2,
    "type": "write", // write | predict | debug
    "title": "Sin apodo",
    "concepts": ["is-null"],
    "dataset": "refugio",
    "character": "lumo",
    "briefing": [
        {
            "speaker": "lumo",
            "mood": "worried",
            "text": "Algunas criaturas aún no tienen apodo…"
        }
    ],
    "task": "Muestra el `nombre` de las criaturas que todavía no tienen `apodo`.",
    "starterSql": "", // en debug: la consulta rota que hay que arreglar
    "check": { "mode": "result", "orderMatters": false, "columns": "by_name" }, // by_name | by_position
    "solution": "SELECT nombre FROM criaturas WHERE apodo IS NULL;",
    "hints": ["…vago…", "…más concreto…", "…esqueleto con huecos ___…"],
    "predict": { "question": "¿Cuántas filas crees que saldrán?" }, // solo type=predict
    "visualize": ["from", "where", "select"], // subconjunto de from|where|select|order|limit
    "watch": ["eq_null"], // códigos de malentendidos a vigilar
    "success": [{ "speaker": "lumo", "mood": "happy", "text": "¡Eso es!" }],
    "tests": {
        "accept": ["SELECT c.nombre FROM criaturas AS c WHERE c.apodo IS NULL"],
        "reject": [
            {
                "sql": "SELECT nombre FROM criaturas WHERE apodo = NULL",
                "expect": "missing_rows"
            }
        ]
    }
}
```

Campos opcionales de la v3 (se guardan en `levels.content`; `LevelProps.level` los expone como `intro`,
`lesson` y `newColumns`, con `null` / `null` / `[]` si el nivel no los trae):

```json
{
    "intro": "Hoy toca pesar a los recién nacidos.", // ≤ 12 palabras: rótulo de una línea sobre la escena (de noche: la escena siempre es de noche)
    "lesson": {
        // tarjeta «Truco de Lumo»: title ≤ 60, text ≤ 400 caracteres
        "title": "Ponle nombre a una cuenta",
        "text": "Con `AS` le das nombre a una columna calculada…",
        "example": "SELECT nombre, edad_meses / 12.0 AS edad_anios FROM dragones;"
    },
    "newColumns": [
        // columnas que el jugador crea con AS (no están en las fichas)
        { "name": "peso_g", "from": "peso_kg * 1000", "how": "AS", "meaning": "peso en gramos" } // name ^[a-z_][a-z0-9_]*$, from ≤ 80, how ≤ 24, meaning ≤ 40 (opcional)
    ]
    // La ficha «Tu encargo» muestra «✦ name · meaning · se crea con how», nunca `from` (sería la solución).
    // El diálogo `success` es UNA línea de ≤ 15 palabras (no repite lo que ya muestran la escena y la tabla).
}
```

- `lesson.example` **nunca** es la solución ni una consulta de `tests.accept` (comparadas normalizadas);
  `levels:verify` comprueba que corre en el visible y devuelve filas. Enviar el ejemplo tal cual no cuenta como
  intento fallido para las estrellas (se guarda igual).
- Cada `newColumns[].name` debe salir entre las columnas del resultado de la solución en el visible (error);
  si ya existe en alguna tabla, `levels:sync` avisa.
- `tables` (opcional, lista de nombres de tabla): fichas que el nivel muestra primero. Sin él, `levels:sync` las
  calcula con las tablas que **lee la solución** (autorizador de SQLite al preparar la consulta) y las guarda en
  `levels.content.focusTables`; un nombre que no existe es error. `LevelProps.dataset.focusTables` las expone
  (todas si falta); el resto de fichas se pliegan bajo «Ver otras fichas (n)».
- Diálogos: cada línea puede llevar `name` (≤ 40 caracteres), el nombre propio del personaje («Ondina»).
  El bocadillo muestra `name`; si falta, el nombre de la especie con mayúscula («Marejo»). Lumo no lo necesita.

Moods: `idle`, `happy`, `worried`, `thinking`, `surprised`. Texto: `` `código` `` entre backticks.
Un nivel nunca exige un concepto no presentado antes (en un nivel previo o en su propio briefing/pistas).

## Backend

- `sandbox/run.php`: PHP puro (sin Laravel), ext `sqlite3`. Lee JSON por stdin, escribe JSON por stdout.
  Entrada `{ "mode":"result"|"state", "sql":"…", "datasets":[{"id":"visible","setup_sql":"…"}], "maxRows":500, "stateTables":[] }`.
  Salida `{ "datasets":[{ "id":"visible","ok":true,"error":null,"columns":["nombre"],"rows":[["Bruma"]],"truncated":false }] }`.
  Seguridad: `setAuthorizer` con lista blanca de funciones, deniega ATTACH/DETACH (y por tanto VACUUM INTO),
  PRAGMA fuera de lista de solo lectura, escrituras a `sqlite_*`; `PRAGMA hard_heap_limit`; en modo
  `result` una sola sentencia y `readOnly()`; límite 10 KB de SQL; 500 filas.
- `SandboxRunner` lanza el proceso con `Symfony\Component\Process\Process` en forma de **array**,
  `PHP_BINARY -n -d extension_dir=… -d extension=sqlite3`, env sin secretos, timeout 2 s. Si salta el timeout,
  se repite solo con el visible: si el visible es correcto, la respuesta es `hidden_data` (sin oráculo de tiempo).
  Cada dataset tiene un presupuesto de 512 KB al leer su resultado (`too_large`); un fallo del proceso se registra
  en el log y el jugador recibe `too_large` sin detalles. Un candado por jugador y 4 huecos globales limitan los
  procesos simultáneos (409 / 503).
- `php artisan levels:sync`: valida JSON, ejecuta la solución en visible + ocultos, guarda esperados,
  upsert de chapters/levels. Falla si la solución da error o 0 filas en el visible.
- `php artisan levels:verify`: cada `tests.accept` debe ser correcto y cada `tests.reject` fallar con su `expect`.
- Mismatch (códigos): `syntax`, `columns`, `missing_rows`, `extra_rows`, `order`, `hidden_data`,
  `not_read_only`, `multi_statement`, `forbidden`, `timeout`, `too_large`.
- Malentendidos (códigos MVP): `eq_null`, `double_quotes_text`, `missing_quotes_text`,
  `select_star`, `like_without_wildcard`, `case_sensitive_text`.
- Jugador: tabla `players` (id, user_id null unique, guest_token null unique, xp). Middleware
  `EnsurePlayer` crea un invitado con cookie `refugio_guest` (UUID) si no hay usuario. Si inicia sesión,
  se le asocia el jugador invitado si aún no tiene uno.
- Estrellas: 1 por resolver, +1 si `hintsUsed == 0`, +1 si resolvió en ≤ 2 intentos fallidos
  (en `predict`, en lugar de esto: +1 si acertó la predicción). XP = 10 × estrellas (solo se suma la mejora).
  La predicción se fija con el primer envío que la trae (`level_progress.predicted`, expuesta en
  `LevelProps.progress.predicted`); las siguientes se ignoran.
- Invitados: sin cookie, el `Player` no se guarda hasta la primera escritura (entrega o pista); los invitados
  sin intentos ni progreso se purgan a los 30 días (`model:prune`, programado a diario).

### Rutas (`routes/play.php`, middleware `web` + `EnsurePlayer`; sin login obligatorio)

| Método | URL                        | Nombre        | Respuesta                                                           |
| ------ | -------------------------- | ------------- | ------------------------------------------------------------------- |
| GET    | `/refugio`                 | `play.map`    | Inertia `play/Map` con `MapProps`                                   |
| GET    | `/niveles/{slug}`          | `play.level`  | Inertia `play/Level` con `LevelProps`                               |
| POST   | `/niveles/{slug}/entregas` | `play.submit` | JSON `SubmitResponse` (throttle 20/min por jugador, 200/min por IP) |
| POST   | `/niveles/{slug}/pistas`   | `play.hint`   | JSON `HintResponse` (throttle 30/min por jugador)                   |

Despliegue: `APP_ENV=production` y `APP_DEBUG=false` en cualquier entorno accesible (con debug, los errores JSON
incluyen rutas y trazas). Hace falta el scheduler (`php artisan schedule:run` cada minuto) para la purga.

La home `/` redirige o enlaza a `/refugio` (la pantalla Welcome se reemplaza por una portada del juego
que hace `frontend`: `resources/js/pages/Welcome.vue` también es de frontend).

Las formas exactas de `MapProps`, `LevelProps`, `SubmitResponse`, `HintResponse` están en
`resources/js/game/types.ts`. El backend las respeta tal cual (camelCase).

## Frontend

- Layout propio `GameLayout.vue` para páginas `play/*` (mapear en `app.ts`).
- SQL en el navegador: `resources/js/game/sql/worker.ts` (+ `client.ts`) con `@sqlite.org/sqlite-wasm`
  en un Web Worker; API en `types.ts` (`SqlClient`). Cada ejecución crea una BD en memoria nueva con
  `setupSql`, ejecuta y devuelve el **último** resultado. Watchdog 2 s → `terminate()` y recrear.
- Editor: CodeMirror 6 con `@codemirror/lang-sql` (dialecto SQLite, autocompletado con el esquema). Ctrl+Enter = Ejecutar.
- "Ejecutar" usa el worker (instantáneo). "Entregar" hace POST al servidor (decide de verdad).
- POST con `fetch`, cabeceras `Accept: application/json`, `Content-Type: application/json`,
  `X-XSRF-TOKEN` (de la cookie `XSRF-TOKEN`, decodeURIComponent).
- Eventos de juego por `gameBus` (`events.ts`): el escenario de personajes y el visualizador escuchan.

## Arte (SVG original, animable)

- Estilo: vector plano "acogedor", contorno suave oscuro (#2b2540, 3–4 px), sombras con un tono, sin
  degradados complejos, paleta cálida/pastel por elemento. viewBox `0 0 256 256`, criatura centrada,
  sombra elíptica en el suelo.
- Partes con **clases** (no ids, puede haber varias instancias): `c-shadow`, `c-body`, `c-eye`,
  `c-pupil`, `c-lid` (párpados, ocultos por defecto con `opacity="0"`), `c-mouth-neutral`, `c-mouth-happy`
  (oculta), `c-mouth-sad` (oculta), `c-accent` (partes que se mueven: cola, setas, chispas, alas, vapor).
  Opcional `data-pivot` no hace falta: usar `transform-box: fill-box; transform-origin: center bottom` en CSS.
- `CharacterStage.vue` (props `character: string` = slug de especie o `lumo`, `size?: number`) inyecta el SVG
  en línea y lo anima con GSAP según estados: `idle` (respirar + parpadeo aleatorio + accent), `thinking`,
  `happy` (salto con squash), `wrong`/`confused` (encogerse + ladear), `talking`. Escucha `gameBus`.
  Respeta `prefers-reduced-motion` (solo fundidos).
- `CharacterDriver` (interfaz en `types.ts`), implementación `SvgGsapDriver`. Más adelante, `RiveDriver`.
