import mitt from 'mitt';
import type { DialogueLine, RunResult, SubmitResponse } from './types';

// Game-wide event bus. Characters and the visualizer listen; the level page emits.
export type GameEvents = {
    'query:running': { sql: string };
    'query:result': { sql: string; result: RunResult };
    'attempt:submitting': { sql: string };
    'attempt:result': SubmitResponse;
    'hint:shown': { index: number; hint: string };
    'dialogue:line': DialogueLine;
    'dialogue:end': void;
    'character:poke': { character: string };
};

export const gameBus = mitt<GameEvents>();
