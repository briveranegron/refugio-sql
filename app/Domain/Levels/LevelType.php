<?php

namespace App\Domain\Levels;

enum LevelType: string
{
    case Write = 'write';
    case Predict = 'predict';
    case Debug = 'debug';
}
