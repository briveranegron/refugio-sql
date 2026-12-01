<?php

namespace App\Domain\Sql\Checking;

/**
 * How result columns are compared: by their names (any order) or only by position.
 */
enum ColumnMatch: string
{
    case ByName = 'by_name';
    case ByPosition = 'by_position';
}
