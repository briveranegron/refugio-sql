# Refugio SQL 🐉

**Aprende SQL desde cero cuidando un refugio de dragones.**

Refugio SQL es un juego web gratuito y de código abierto para aprender SQL en español. En cada nivel llevas
el día a día del refugio (anotar eclosiones, revisar nidos, encontrar a los dragoncitos perdidos en la niebla)
escribiendo consultas SQL de verdad.

**Juega aquí:** https://refugiosql.grupoveltrix.com

> *A free, open-source game that teaches SQL to Spanish speakers by running a dragon sanctuary with real SQL queries.*

## Qué lo hace distinto

- **SQL real, ejecutado de verdad.** Cada consulta se ejecuta en un sandbox SQLite aislado, no se compara texto.
- **Sin trampas.** Tu consulta se comprueba también con conjuntos de datos ocultos, así que tiene que ser
  correcta y no solo dar el resultado esperado en pantalla.
- **Errores explicados en español.** Un detector de errores típicos de principiante (`= NULL` en lugar de
  `IS NULL`, comillas dobles para textos, AND/OR sin paréntesis…) te dice qué falla y por qué, en vez de
  mostrar el error crudo del motor.
- **Pistas, estrellas y bestiario.** Pistas graduales, estrellas por nivel, un manual de conceptos y un
  bestiario de dragones que se va desbloqueando.

## Contenido

| Capítulo | Niveles | Conceptos |
| --- | --- | --- |
| 1. El criadero | 4 | `SELECT … FROM`, columnas, cálculos, `AS`, `DISTINCT` |
| 2. Los nidos | 7 | `WHERE`, comparaciones, textos, `AND`/`OR`, paréntesis, `IN`, `BETWEEN`, `LIKE` |
| 3. La niebla | 6 | `NULL`, `IS NULL`, `COALESCE`, `ORDER BY`, `LIMIT` |

Próximamente: `JOIN`, `GROUP BY`/`HAVING`, subconsultas y modificación de datos.

## Tecnología

- **Backend:** PHP 8.3+, Laravel 13, Fortify, Inertia
- **Frontend:** Vue 3, TypeScript, Tailwind CSS 4, CodeMirror
- **Base de datos:** SQLite (aplicación y sandbox)

## Instalación local

Requisitos: PHP 8.3+ con `sqlite3` y `pdo_sqlite`, Composer y Node 22+.

```bash
git clone https://github.com/briveranegron/refugio-sql.git
cd refugio-sql
composer setup          # dependencias, .env, clave, migraciones y build del frontend
php artisan levels:sync # carga capítulos y niveles desde content/
composer dev            # arranca el servidor de desarrollo
```

Comandos útiles:

| Comando | Para qué sirve |
| --- | --- |
| `php artisan levels:sync` | Valida `content/`, calcula los resultados esperados en el sandbox y actualiza los niveles |
| `php artisan levels:verify` | Comprueba que cada nivel acepta y rechaza las consultas que debe |
| `php artisan sandbox:check` | Comprueba que el sandbox SQL puede ejecutarse en este servidor |
| `composer test` | Lint, análisis estático y tests |

Para desplegar en un hosting compartido (cPanel), consulta [DEPLOY.md](DEPLOY.md).

## Crear niveles

Los niveles son archivos JSON en [`content/chapters`](content/chapters). Cada uno define la historia, la
solución, las pistas y las consultas que deben aceptarse o rechazarse. Los datos del refugio están en
[`content/datasets`](content/datasets), con conjuntos ocultos para la comprobación.

## Créditos

Creado con cariño por **AngelinS** y **BryanR**.

Sonidos y partículas de [Kenney](https://kenney.nl) (CC0).

## Licencia

[MIT](LICENSE)
