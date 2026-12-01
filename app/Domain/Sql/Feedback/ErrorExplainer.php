<?php

namespace App\Domain\Sql\Feedback;

use App\Domain\Sql\Schema\DatasetSchema;

/**
 * Turns raw SQLite error messages into short, friendly Spanish explanations.
 */
class ErrorExplainer
{
    private const TYPOGRAPHIC_QUOTES = '/[‘’‚‛“”„‟«»]/u';

    /** Keywords a typo is compared with («FORM» → «FROM»). */
    private const KEYWORDS = ['SELECT', 'FROM', 'WHERE', 'ORDER', 'LIMIT', 'GROUP', 'HAVING', 'DISTINCT'];

    public function explain(string $rawError, ?string $errorCode, DatasetSchema $schema): string
    {
        $error = trim($rawError);

        return match ($errorCode) {
            'forbidden' => $this->forbidden($error),
            'multi_statement' => 'Solo se puede entregar una consulta. Quita el `;` del medio o deja una sola sentencia.',
            'not_read_only' => 'Aquí solo puedes leer datos con `SELECT`; no se permite modificar el refugio.',
            'too_large' => 'La consulta o su resultado ocupan demasiado. Prueba a pedir menos datos.',
            default => $this->sqlError($error, $schema),
        };
    }

    private function forbidden(string $error): string
    {
        if (preg_match('/not authorized to use function: (\S+)/i', $error, $match) === 1) {
            return "La función `{$match[1]}` no está disponible en el refugio.";
        }

        return 'Esa operación no está permitida en el refugio. Usa una consulta `SELECT` normal.';
    }

    private function sqlError(string $error, DatasetSchema $schema): string
    {
        $patterns = [
            '/^no such column: (.+)$/i' => fn (array $m) => $this->noSuchColumn($m[1], $schema),
            '/^no such table: (.+)$/i' => fn (array $m) => $this->noSuchTable($m[1], $schema),
            '/^ambiguous column name: (.+)$/i' => fn (array $m) => "La columna `{$m[1]}` está en varias tablas. "
                ."Indica de cuál la quieres, por ejemplo `tabla.{$m[1]}`.",
            '/^near "(.+)": syntax error$/i' => fn (array $m) => $this->nearSyntax($m[1]),
            '/^incomplete input$/i' => fn () => 'La consulta está incompleta. ¿Falta cerrar un paréntesis o unas comillas?',
            '/^unrecognized token: (.+)$/i' => fn (array $m) => "No reconozco {$m[1]}. ¿Hay unas comillas sin cerrar?",
            '/^misuse of aggregate( function)?:? ?(.*)$/i' => fn () => 'No puedes usar funciones de resumen como `COUNT` o `SUM` '
                .'dentro de `WHERE`. Para filtrar grupos usa `HAVING`.',
            '/^misuse of window function (.+)$/i' => fn (array $m) => "La función de ventana `{$m[1]}` no se puede usar ahí.",
            '/^no such function: (.+)$/i' => fn (array $m) => "La función `{$m[1]}` no existe en SQLite.",
            '/^wrong number of arguments to function (.+)\(\)$/i' => fn (array $m) => "La función `{$m[1]}` recibe otro número de argumentos.",
            '/^a GROUP BY clause is required before HAVING$/i' => fn () => '`HAVING` filtra grupos: necesita un `GROUP BY` antes.',
            '/ORDER BY term out of range - should be between 1 and (\d+)/i' => fn (array $m) => 'En `ORDER BY` usas un número de '
                ."columna que no existe: tu resultado solo tiene {$m[1]} ".($m[1] === '1' ? 'columna (solo puedes usar el 1).' : "columnas (puedes usar del 1 al {$m[1]})."),
            '/do not have the same number of result columns/i' => fn () => 'Las consultas unidas con `UNION` deben tener el mismo número de columnas.',
            '/^sub-select returns (\d+) columns - expected 1$/i' => fn (array $m) => "La subconsulta devuelve {$m[1]} columnas y aquí solo cabe una.",
            '/^row value misused$/i' => fn () => 'Hay paréntesis con varios valores donde SQLite espera uno solo.',
            '/^empty query$/i' => fn () => 'La consulta está vacía. Escribe algo como `'.$this->sampleQuery($schema).'`.',
        ];

        foreach ($patterns as $pattern => $explain) {
            if (preg_match($pattern, $error, $match) === 1) {
                return $explain($match);
            }
        }

        return "SQLite responde (en inglés): {$error}. Revisa comas, paréntesis y comillas.";
    }

    /** A tiny query on the dataset's own tables: the last one (the main table), its `nombre` if any. */
    private function sampleQuery(DatasetSchema $schema): string
    {
        $table = $schema->tables === [] ? null : $schema->tables[array_key_last($schema->tables)];

        if ($table === null || $table['columns'] === []) {
            return 'SELECT columna FROM tabla';
        }

        $columns = array_column($table['columns'], 'name');
        $column = in_array('nombre', $columns, true) ? 'nombre' : $columns[0];

        return "SELECT {$column} FROM {$table['name']}";
    }

    private function noSuchColumn(string $name, DatasetSchema $schema): string
    {
        if (preg_match(self::TYPOGRAPHIC_QUOTES, $name) === 1) {
            return $this->typographicQuotes($name, $schema);
        }

        $bare = str_contains($name, '.') ? substr($name, strrpos($name, '.') + 1) : $name;
        $message = "La columna `{$name}` no existe.";

        $suggestion = DatasetSchema::closest($bare, $schema->columnNames());
        $asWritten = $schema->textAsWritten($bare);

        if ($suggestion !== null && $asWritten === null) {
            return $message." ¿Quisiste decir `{$suggestion}`?";
        }

        if ($asWritten !== null || ! str_contains($name, '.')) {
            $text = $asWritten ?? $bare;

            return $message." Si `{$bare}` es un texto, escríbelo entre comillas simples: `'{$text}'`.";
        }

        return $message;
    }

    /** ‘laguna’ or “laguna” (auto-corrected quotes from phones and word processors). */
    private function typographicQuotes(string $name, DatasetSchema $schema): string
    {
        $inner = trim((string) preg_replace(self::TYPOGRAPHIC_QUOTES, '', $name));
        $text = $schema->textAsWritten($inner) ?? $inner;

        return "Esas comillas son tipográficas (‘ ’ o “ ”). SQL necesita la comilla recta `'`: escribe `'{$text}'`.";
    }

    private function noSuchTable(string $name, DatasetSchema $schema): string
    {
        $message = "La tabla `{$name}` no existe.";
        $suggestion = DatasetSchema::closest($name, $schema->tableNames());

        if ($suggestion !== null) {
            return $message." ¿Quisiste decir `{$suggestion}`?";
        }

        $tables = implode('`, `', $schema->tableNames());

        return $tables === '' ? $message : $message." Las tablas del refugio son: `{$tables}`.";
    }

    private function nearSyntax(string $token): string
    {
        $message = "Hay un error de sintaxis cerca de `{$token}`.";

        if (preg_match(self::TYPOGRAPHIC_QUOTES, $token) === 1) {
            return $message." Esas comillas son tipográficas (‘ ’ o “ ”): SQL necesita la comilla recta `'`.";
        }

        if (str_starts_with($token, "'")) {
            return $message.' ¿Falta una coma antes de este texto?';
        }

        $upper = strtoupper($token);
        $keyword = $this->keywordTypo($upper);

        return match (true) {
            $upper === 'FROM' => $message.' ¿Falta indicar qué columnas quieres, o sobra una coma antes de `FROM`?',
            $upper === ',' => $message.' ¿Hay dos comas seguidas o una coma de más?',
            in_array($upper, ['WHERE', 'ORDER', 'GROUP', 'LIMIT'], true) => $message.' Revisa lo que va justo antes: ¿falta algo o sobra una coma?',
            $upper === '=' => $message.' ¿Falta el nombre de una columna antes del `=`?',
            $upper === '<', $upper === '>' => $message.' ¿Querías escribir `<=` o `>=`? El `=` va detrás.',
            $keyword !== null => $message." ¿Querías escribir `{$keyword}`?",
            default => $message.' Revisa comas, paréntesis y comillas.',
        };
    }

    private function keywordTypo(string $word): ?string
    {
        if (preg_match('/^[A-Z]{3,}$/', $word) !== 1 || in_array($word, self::KEYWORDS, true)) {
            return null;
        }

        foreach (self::KEYWORDS as $keyword) {
            if (levenshtein($word, $keyword) <= 1 || (strlen($word) === strlen($keyword) && count_chars($word, 1) === count_chars($keyword, 1))) {
                return $keyword;
            }
        }

        return null;
    }
}
