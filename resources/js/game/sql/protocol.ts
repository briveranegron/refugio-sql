import type { RunResult } from '../types';

/** Max rows the in-browser engine returns (same limit as the server sandbox). */
export const MAX_ROWS = 500;

/** Watchdog: a run that takes longer than this kills and recreates the worker. */
export const RUN_TIMEOUT_MS = 2000;

export type WorkerRequest = {
    id: number;
    setupSql: string;
    sql: string;
};

export type WorkerMessage =
    | { type: 'ready' }
    | { type: 'init-error'; error: string }
    | { type: 'result'; id: number; result: RunResult };
