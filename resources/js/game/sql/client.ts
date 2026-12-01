import type { RunResult, SqlClient } from '../types';
import { RUN_TIMEOUT_MS } from './protocol';
import type { WorkerMessage, WorkerRequest } from './protocol';

const TIMEOUT_MESSAGE =
    'La consulta tardó demasiado (más de 2 segundos) y la detuvimos. ¿Hay algún bucle o una combinación enorme de tablas?';

function failed(error: string, ms = 0): RunResult {
    return { ok: false, error, columns: [], rows: [], truncated: false, ms };
}

type Pending = {
    id: number;
    resolve: (result: RunResult) => void;
};

/**
 * Runs SQL in a dedicated module worker. Runs are serialized so every query
 * gets its own 2 s watchdog; on timeout the worker is terminated and a new
 * one is created lazily for the next run.
 */
class WorkerSqlClient implements SqlClient {
    private worker: Worker | null = null;
    private ready: Promise<void> | null = null;
    private pending: Pending | null = null;
    private queue: Promise<unknown> = Promise.resolve();
    private nextId = 1;

    run(setupSql: string, sql: string): Promise<RunResult> {
        const job = this.queue.then(() => this.runNow(setupSql, sql));
        this.queue = job.catch(() => undefined);

        return job;
    }

    /** Starts the worker early (e.g. when a level page mounts). */
    warmUp(): void {
        void this.ensureWorker().catch(() => undefined);
    }

    private async runNow(setupSql: string, sql: string): Promise<RunResult> {
        try {
            await this.ensureWorker();
        } catch {
            return failed(
                'No se pudo cargar el motor SQL del navegador. Recarga la página o prueba con «Entregar».',
            );
        }

        const worker = this.worker as Worker;
        const request: WorkerRequest = { id: this.nextId++, setupSql, sql };
        const started = performance.now();

        return new Promise<RunResult>((resolve) => {
            const timer = window.setTimeout(() => {
                this.pending = null;
                this.reset();
                resolve(
                    failed(
                        TIMEOUT_MESSAGE,
                        Math.round(performance.now() - started),
                    ),
                );
            }, RUN_TIMEOUT_MS);

            this.pending = {
                id: request.id,
                resolve: (result) => {
                    window.clearTimeout(timer);
                    this.pending = null;
                    resolve(result);
                },
            };

            worker.postMessage(request);
        });
    }

    private ensureWorker(): Promise<void> {
        if (this.ready) {
            return this.ready;
        }

        const worker = new Worker(new URL('./worker.ts', import.meta.url), {
            type: 'module',
        });
        this.worker = worker;

        this.ready = new Promise<void>((resolve, reject) => {
            worker.addEventListener(
                'message',
                (event: MessageEvent<WorkerMessage>) => {
                    const message = event.data;

                    if (message.type === 'ready') {
                        resolve();
                    } else if (message.type === 'init-error') {
                        reject(new Error(message.error));
                        this.reset();
                    } else if (this.pending?.id === message.id) {
                        this.pending.resolve(message.result);
                    }
                },
            );

            worker.addEventListener('error', (event) => {
                reject(new Error(event.message));
                this.pending?.resolve(
                    failed('El motor SQL se detuvo inesperadamente.'),
                );
                this.reset();
            });
        });

        return this.ready;
    }

    private reset(): void {
        this.pending = null;
        this.worker?.terminate();
        this.worker = null;
        this.ready = null;
    }
}

export const sqlClient = new WorkerSqlClient();
