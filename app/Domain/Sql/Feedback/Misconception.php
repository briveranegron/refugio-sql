<?php

namespace App\Domain\Sql\Feedback;

/**
 * A known SQL misconception with a kind explanation. Codes match the contract (MVP set).
 */
enum Misconception: string
{
    case EqNull = 'eq_null';
    case DoubleQuotesText = 'double_quotes_text';
    case MissingQuotesText = 'missing_quotes_text';
    case SelectStar = 'select_star';
    case LikeWithoutWildcard = 'like_without_wildcard';
    case CaseSensitiveText = 'case_sensitive_text';

    public function title(): string
    {
        return match ($this) {
            self::EqNull => 'NULL no se compara con =',
            self::DoubleQuotesText => 'Comillas dobles para un texto',
            self::MissingQuotesText => 'Un texto sin comillas',
            self::SelectStar => 'SELECT * trae de más',
            self::LikeWithoutWildcard => 'LIKE sin comodines',
            self::CaseSensitiveText => 'Mayúsculas y minúsculas cuentan',
        };
    }

    public function text(): string
    {
        return match ($this) {
            self::EqNull => '`NULL` significa «no lo sabemos». Nada es igual ni distinto a algo desconocido, ni '
                .'siquiera otro `NULL`, así que `= NULL` y `!= NULL` nunca se cumplen. Para preguntar por un '
                .'hueco, SQL tiene una forma propia de escribirlo.',
            self::DoubleQuotesText => 'En SQL los textos van entre comillas simples, como `\'bosque\'`. Las comillas '
                .'dobles son para nombres de columnas o tablas. SQLite a veces lo perdona, pero otros motores no.',
            self::MissingQuotesText => 'Si escribes un texto sin comillas, SQL cree que es el nombre de una columna. '
                .'Para comparar con un texto, ponlo entre comillas simples, como `\'bosque\'`.',
            self::SelectStar => '`SELECT *` muestra todas las columnas, y la tarea pide solo algunas. '
                .'Escríbelas separadas por comas, por ejemplo `SELECT nombre, especie`.',
            self::LikeWithoutWildcard => '`LIKE` sin `%` ni `_` busca el texto exacto, casi como `=`. '
                .'Usa `%` para «cualquier cosa», por ejemplo `LIKE \'Bru%\'`.',
            self::CaseSensitiveText => 'Con `=`, `\'bruma\'` y `\'Bruma\'` son textos distintos. Escribe el texto '
                .'exactamente como aparece en los datos (míralo con `SELECT DISTINCT` sobre esa columna).',
        };
    }

    /** @return array{code: string, title: string, text: string} */
    public function toArray(): array
    {
        return ['code' => $this->value, 'title' => $this->title(), 'text' => $this->text()];
    }
}
