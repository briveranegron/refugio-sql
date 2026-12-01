// Turns raw SQLite error messages into short, kind explanations in Spanish.
// Text may contain `code` in backticks (rendered by RichText).

type Rule = {
    pattern: RegExp;
    message: (match: RegExpMatchArray) => string;
};

const RULES: Rule[] = [
    {
        pattern: /no such table: (\S+)/i,
        message: (m) =>
            `No existe ninguna tabla llamada \`${m[1]}\`. Revisa el nombre en el mapa de tablas.`,
    },
    {
        pattern: /no such column: (\S+)/i,
        message: (m) =>
            `No existe la columna \`${m[1]}\`. Si es un texto, va entre comillas simples: \`'${m[1]}'\`.`,
    },
    {
        pattern: /near "([^"]*)": syntax error/i,
        message: (m) =>
            `Hay un error de escritura cerca de \`${m[1]}\`. Revisa comas, comillas y el orden de las palabras.`,
    },
    {
        pattern: /incomplete input/i,
        message: () =>
            'La consulta está incompleta: quizá falta cerrar una comilla o un paréntesis.',
    },
    {
        pattern: /unrecognized token: "?([^"]*)"?/i,
        message: (m) => `No reconozco \`${m[1]}\`. ¿Falta cerrar una comilla?`,
    },
    {
        pattern: /ambiguous column name: (\S+)/i,
        message: (m) =>
            `La columna \`${m[1]}\` existe en varias tablas: indica de cuál con \`tabla.${m[1]}\`.`,
    },
    {
        pattern: /no such function: (\S+)/i,
        message: (m) => `La función \`${m[1]}\` no existe en SQLite.`,
    },
    {
        pattern: /misuse of aggregate/i,
        message: () =>
            'Las funciones de resumen (`COUNT`, `SUM`…) no pueden ir en `WHERE`; usa `HAVING`.',
    },
    {
        pattern: /wrong number of arguments to function (\S+)/i,
        message: (m) =>
            `La función \`${m[1]}\` recibe un número distinto de argumentos.`,
    },
];

export function friendlySqlError(raw: string): string {
    const clean = raw.replace(
        /^SQLITE_\w+:\s*(sqlite3 result code \d+:\s*)?/i,
        '',
    );

    for (const rule of RULES) {
        const match = clean.match(rule.pattern);

        if (match) {
            return rule.message(match);
        }
    }

    return `SQLite dice: ${clean}`;
}
