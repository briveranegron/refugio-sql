<?php

namespace App\Domain\Sql\Checking;

/**
 * Why an attempt was not accepted. Values match MismatchCode in resources/js/game/types.ts.
 */
enum Mismatch: string
{
    case Syntax = 'syntax';
    case Columns = 'columns';
    case MissingRows = 'missing_rows';
    case ExtraRows = 'extra_rows';
    case Order = 'order';
    case HiddenData = 'hidden_data';
    case NotReadOnly = 'not_read_only';
    case MultiStatement = 'multi_statement';
    case Forbidden = 'forbidden';
    case Timeout = 'timeout';
    case TooLarge = 'too_large';
    case Unavailable = 'unavailable';

    /** Maps a sandbox errorCode to a mismatch. */
    public static function fromSandboxError(?string $errorCode): self
    {
        return match ($errorCode) {
            'forbidden' => self::Forbidden,
            'multi_statement' => self::MultiStatement,
            'not_read_only' => self::NotReadOnly,
            'too_large' => self::TooLarge,
            default => self::Syntax,
        };
    }

    /** Short, kind message in Spanish for the player. */
    public function message(): string
    {
        return match ($this) {
            self::Syntax => 'No pudimos entender la consulta.',
            self::Columns => 'Las columnas no son las que pide la tarea.',
            self::MissingRows => 'Faltan filas en tu resultado.',
            self::ExtraRows => 'Tu resultado tiene filas de más.',
            self::Order => 'Las filas son correctas, pero el orden no.',
            self::HiddenData => 'Con estos dragones funciona, pero con otros del refugio da otro resultado. Revisa que la '
                .'condición haga exactamente lo que pide la tarea (límites como «menos de» o «ambos incluidos», '
                .'`NULL` frente a texto vacío) y que no dependa de nombres o números concretos.',
            self::NotReadOnly => 'Aquí solo se permite consultar (SELECT), no modificar datos.',
            self::MultiStatement => 'Escribe una sola consulta cada vez.',
            self::Forbidden => 'Esa operación no está permitida en el refugio.',
            self::Timeout => 'La consulta tardó demasiado. ¿Hay algo que se repite sin fin?',
            self::TooLarge => 'La consulta o su resultado son demasiado grandes.',
            self::Unavailable => 'El refugio no pudo revisar tu consulta ahora mismo (es un problema del servidor, no tuyo). Inténtalo de nuevo en un momento.',
        };
    }

    /** Whether a visible-dataset diff helps the player understand this mismatch. */
    public function hasDiff(): bool
    {
        return in_array($this, [self::Columns, self::MissingRows, self::ExtraRows, self::Order], true);
    }
}
