// Shared contract between backend props, frontend, art and visualizer.
// See docs/CONTRATO.md. Do not change signatures without updating every consumer.

export type Mood = 'idle' | 'happy' | 'worried' | 'thinking' | 'surprised';

export type DialogueLine = {
    speaker: string; // 'lumo' or a species slug
    mood: Mood;
    text: string; // may contain `code` in backticks
};

export type LevelType = 'write' | 'predict' | 'debug';

export type VisualStep = 'from' | 'where' | 'select' | 'order' | 'limit';

export type MismatchCode =
    | 'syntax'
    | 'columns'
    | 'missing_rows'
    | 'extra_rows'
    | 'order'
    | 'hidden_data'
    | 'not_read_only'
    | 'multi_statement'
    | 'forbidden'
    | 'timeout'
    | 'too_large';

export type LevelStatus = 'locked' | 'available' | 'solved';

// ---------- Inertia props ----------

export type MapLevel = {
    slug: string;
    position: number;
    title: string;
    type: LevelType;
    status: LevelStatus;
    stars: number; // 0..3
};

export type MapChapter = {
    slug: string;
    position: number;
    title: string;
    intro: string;
    zone: string;
    levels: MapLevel[];
};

export type PlayerSummary = {
    xp: number;
    solved: number;
    totalLevels: number;
    isGuest: boolean;
};

export type MapProps = {
    chapters: MapChapter[];
    player: PlayerSummary;
};

export type ColumnInfo = { name: string; type: string };
export type TableInfo = { name: string; columns: ColumnInfo[] };

export type LevelProps = {
    level: {
        slug: string;
        title: string;
        type: LevelType;
        concepts: string[];
        character: string;
        briefing: DialogueLine[];
        task: string;
        starterSql: string;
        check: { mode: 'result'; orderMatters: boolean };
        visualize: VisualStep[];
        hintsTotal: number;
        predict: { question: string } | null;
        chapter: { slug: string; title: string; position: number };
        position: number;
    };
    dataset: {
        setupSql: string; // visible schema + seed only
        tables: TableInfo[];
    };
    hints: string[]; // already unlocked hints, in order
    progress: {
        status: LevelStatus;
        stars: number;
        hintsUsed: number;
        /** predict levels: the row count fixed by the first submission (later ones are ignored). */
        predicted?: number | null;
    };
    nav: { prev: string | null; next: string | null };
    player: PlayerSummary;
};

// ---------- JSON endpoints ----------

export type SubmitRequest = {
    sql: string;
    predicted?: number | null; // only for type=predict
};

export type Misconception = {
    code: string; // eq_null, double_quotes_text, ...
    title: string;
    text: string; // explanation in Spanish, may contain `code`
};

export type ResultDiff = {
    columns: string[];
    /** Expected column names; the ones the task does not name come as HIDDEN_COLUMN ('?'). */
    expectedColumns: string[];
    /** Always empty: expected rows never reach the browser (use missingCount). Kept for compatibility. */
    missing: (string | number | null)[][];
    extra: (string | number | null)[][]; // the player's own rows that should not be there (at most DIFF_ROW_LIMIT)
    missingCount?: number; // how many expected rows are missing
    extraCount?: number; // how many rows are extra (may exceed extra.length)
};

/** Placeholder for an expected column the task does not name. */
export const HIDDEN_COLUMN = '?';

/** The server sends at most this many rows of each kind in a diff. */
export const DIFF_ROW_LIMIT = 50;

export type SubmitResponse = {
    correct: boolean;
    mismatch: MismatchCode | null;
    message: string; // short human message in Spanish
    error: string | null; // friendly SQL error explanation, if any
    misconception: Misconception | null;
    diff: ResultDiff | null; // only when it helps (visible dataset), never leaks hidden data
    stars: number; // stars now held for this level (0..3)
    xpGained: number;
    player: PlayerSummary;
    success: DialogueLine[]; // non-empty only when correct
    next: string | null; // next level slug
};

export type HintResponse = {
    hint: string;
    index: number; // 0-based
    hintsUsed: number;
    hintsTotal: number;
};

// ---------- In-browser SQL ----------

export type SqlValue = string | number | null;

export type RunResult = {
    ok: boolean;
    error: string | null;
    columns: string[];
    rows: SqlValue[][];
    truncated: boolean;
    ms: number;
};

export interface SqlClient {
    /** Fresh in-memory DB, run setupSql, then run sql; returns the LAST statement's result set. */
    run(setupSql: string, sql: string): Promise<RunResult>;
}

// ---------- Characters ----------

export type CharacterState =
    | 'idle'
    | 'thinking'
    | 'happy'
    | 'confused'
    | 'talking'
    | 'surprised';

export interface CharacterDriver {
    mount(el: HTMLElement): Promise<void>;
    setState(state: CharacterState): void;
    /** one-shot reactions */
    fire(trigger: 'correct' | 'wrong' | 'syntaxError' | 'hint' | 'poke'): void;
    setReducedMotion(reduced: boolean): void;
    destroy(): void;
}
