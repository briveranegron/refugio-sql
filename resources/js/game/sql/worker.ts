// Module Web Worker that runs SQL on a fresh in-memory SQLite database per request.
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import type { Database, Sqlite3Static } from '@sqlite.org/sqlite-wasm';
import type { RunResult, SqlValue } from '../types';
import { friendlySqlError } from './friendlyError';
import { MAX_ROWS } from './protocol';
import type { WorkerMessage, WorkerRequest } from './protocol';

// Minimal worker scope typing (the project compiles with the DOM lib only).
const scope = self as unknown as {
    postMessage(message: WorkerMessage): void;
    addEventListener(
        type: 'message',
        listener: (event: MessageEvent<WorkerRequest>) => void,
    ): void;
};

type StatementResult = {
    columns: string[];
    rows: SqlValue[][];
    truncated: boolean;
};

const EMPTY: StatementResult = { columns: [], rows: [], truncated: false };

function post(message: WorkerMessage): void {
    scope.postMessage(message);
}

function toSqlValue(value: unknown): SqlValue {
    if (value === null || value === undefined) {
        return null;
    }

    if (typeof value === 'bigint') {
        return Number.isSafeInteger(Number(value))
            ? Number(value)
            : value.toString();
    }

    if (typeof value === 'number' || typeof value === 'string') {
        return value;
    }

    if (value instanceof Uint8Array) {
        return `[BLOB ${value.byteLength} bytes]`;
    }

    return JSON.stringify(value) ?? null;
}

/** Steps one prepared statement, collecting up to MAX_ROWS rows. */
function collect(
    sqlite3: Sqlite3Static,
    db: Database,
    pStmt: number,
): StatementResult {
    const { capi } = sqlite3;
    const columnCount = capi.sqlite3_column_count(pStmt);
    const columns = Array.from({ length: columnCount }, (_, i) =>
        capi.sqlite3_column_name(pStmt, i),
    );
    const rows: SqlValue[][] = [];
    let truncated = false;

    for (;;) {
        const rc = Number(capi.sqlite3_step(pStmt));

        if (rc === capi.SQLITE_DONE) {
            break;
        }

        if (rc !== capi.SQLITE_ROW) {
            throw new Error(capi.sqlite3_errmsg(db.pointer as number));
        }

        if (rows.length >= MAX_ROWS) {
            truncated = true;
            break;
        }

        rows.push(
            columns.map((_, i) =>
                toSqlValue(capi.sqlite3_column_js(pStmt, i, false)),
            ),
        );
    }

    return { columns, rows, truncated };
}

/**
 * Runs every statement in `sql` (same loop as oo1 DB.exec, which only
 * evaluates the first result set) and keeps the last one that has columns.
 */
function runAll(
    sqlite3: Sqlite3Static,
    db: Database,
    sql: string,
): StatementResult {
    const { wasm, capi } = sqlite3;
    const ptrSize = 4; // the published build is wasm32
    const dbPtr = db.pointer as number;
    const stack = wasm.scopedAllocPush();
    let pStmt = 0;
    let last = EMPTY;

    try {
        let byteLen = wasm.jstrlen(sql) ?? 0;
        const ppStmt = wasm.scopedAlloc(2 * ptrSize + byteLen + 1);
        const pzTail = ppStmt + ptrSize;
        let pSql = pzTail + ptrSize;
        const pEnd = pSql + byteLen;

        wasm.jstrcpy(sql, wasm.heap8(), pSql, byteLen, false);
        wasm.poke8(pEnd, 0);

        while (pSql && Number(wasm.peek8(pSql))) {
            wasm.pokePtr(ppStmt, 0);
            wasm.pokePtr(pzTail, 0);

            const rc = Number(
                capi.sqlite3_prepare_v3(
                    dbPtr,
                    pSql,
                    byteLen,
                    0,
                    ppStmt,
                    pzTail,
                ),
            );

            if (rc !== capi.SQLITE_OK) {
                throw new Error(capi.sqlite3_errmsg(dbPtr));
            }

            pStmt = Number(wasm.peekPtr(ppStmt));
            pSql = Number(wasm.peekPtr(pzTail));
            byteLen = pEnd - pSql;

            if (!pStmt) {
                continue; // only whitespace or comments
            }

            const result = collect(sqlite3, db, pStmt);

            if (result.columns.length > 0) {
                last = result;
            }

            capi.sqlite3_finalize(pStmt);
            pStmt = 0;
        }
    } finally {
        if (pStmt) {
            capi.sqlite3_finalize(pStmt);
        }

        wasm.scopedAllocPop(stack);
    }

    return last;
}

function errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

function run(sqlite3: Sqlite3Static, request: WorkerRequest): RunResult {
    const db = new sqlite3.oo1.DB(':memory:', 'c');

    try {
        try {
            if (request.setupSql.trim() !== '') {
                db.exec(request.setupSql);
            }
        } catch (error) {
            return failure(
                `No se pudieron preparar los datos del nivel (${errorMessage(error)}).`,
                0,
            );
        }

        const started = performance.now();

        try {
            const result = runAll(sqlite3, db, request.sql);

            return {
                ok: true,
                error: null,
                ...result,
                ms: Math.round(performance.now() - started),
            };
        } catch (error) {
            return failure(
                friendlySqlError(errorMessage(error)),
                Math.round(performance.now() - started),
            );
        }
    } finally {
        db.close();
    }
}

function failure(error: string, ms: number): RunResult {
    return { ok: false, error, columns: [], rows: [], truncated: false, ms };
}

const ready = sqlite3InitModule().then(
    (sqlite3) => {
        post({ type: 'ready' });

        return sqlite3;
    },
    (error: unknown) => {
        post({ type: 'init-error', error: errorMessage(error) });

        throw error;
    },
);

scope.addEventListener('message', (event) => {
    const request = event.data;

    void ready
        .then((sqlite3) => run(sqlite3, request))
        .catch(() =>
            failure('El motor SQL no pudo arrancar. Recarga la página.', 0),
        )
        .then((result) => post({ type: 'result', id: request.id, result }));
});
