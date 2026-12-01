import { onScopeDispose, toValue, watch } from 'vue';
import type { MaybeRefOrGetter, Ref } from 'vue';
import { gameBus } from '../events';
import type { GameEvents } from '../events';
import type { CharacterDriver, CharacterState } from '../types';
import { moodToState } from './catalog';

/** Typewriter speed shared with DialogueBox, used to guess how long a line is "spoken". */
export const TYPEWRITER_MS_PER_CHAR = 28;

const HAPPY_HOLD_MS = 2400;
const CONFUSED_HOLD_MS = 2200;
const THINKING_TIMEOUT_MS = 8000;
const MAX_TALK_MS = 6000;

type Handlers = { [K in keyof GameEvents]?: (payload: GameEvents[K]) => void };

/**
 * Translates gameBus events into states for one character.
 * Pure TypeScript (no Vue), so it can be reused outside components.
 */
export class CharacterDirector {
    private driver: CharacterDriver | null = null;
    private state: CharacterState = 'idle';
    private timer: ReturnType<typeof setTimeout> | null = null;
    private readonly handlers: Handlers;

    constructor(private readonly character: () => string) {
        this.handlers = {
            'query:running': () => this.go('thinking', THINKING_TIMEOUT_MS),
            'attempt:submitting': () =>
                this.go('thinking', THINKING_TIMEOUT_MS),
            'query:result': ({ result }) => {
                if (!result.ok) {
                    this.go('idle');
                    this.driver?.fire('syntaxError');
                } else if (this.state === 'thinking') {
                    this.go('idle');
                }
            },
            'attempt:result': (response) => {
                if (response.correct) {
                    this.go('happy', HAPPY_HOLD_MS);
                } else if (response.mismatch === 'syntax') {
                    this.go('idle');
                    this.driver?.fire('syntaxError');
                } else {
                    this.go('confused', CONFUSED_HOLD_MS);
                }
            },
            'hint:shown': () => this.driver?.fire('hint'),
            'dialogue:line': (line) => {
                if (line.speaker !== this.character()) {
                    this.go('idle');

                    return;
                }

                this.go('talking');
                const talkMs = Math.min(
                    line.text.length * TYPEWRITER_MS_PER_CHAR,
                    MAX_TALK_MS,
                );
                this.later(talkMs, () => {
                    const rest = moodToState(line.mood);
                    this.go(rest, rest === 'happy' ? HAPPY_HOLD_MS : undefined);
                });
            },
            'dialogue:end': () => this.go('idle'),
            'character:poke': ({ character }) => {
                if (character === this.character()) {
                    this.driver?.fire('poke');
                }
            },
        };
    }

    attach(driver: CharacterDriver | null): void {
        this.driver = driver;
        driver?.setState(this.state);
    }

    start(): void {
        for (const [event, handler] of Object.entries(this.handlers)) {
            gameBus.on(event as keyof GameEvents, handler as never);
        }
    }

    stop(): void {
        for (const [event, handler] of Object.entries(this.handlers)) {
            gameBus.off(event as keyof GameEvents, handler as never);
        }

        this.clearTimer();
    }

    /** Switches state; with holdMs, returns to idle afterwards. */
    private go(state: CharacterState, holdMs?: number): void {
        this.clearTimer();
        this.state = state;
        this.driver?.setState(state);

        if (holdMs !== undefined) {
            this.later(holdMs, () => this.go('idle'));
        }
    }

    private later(ms: number, fn: () => void): void {
        this.clearTimer();
        this.timer = setTimeout(fn, ms);
    }

    private clearTimer(): void {
        if (this.timer !== null) {
            clearTimeout(this.timer);
            this.timer = null;
        }
    }
}

/**
 * Vue wrapper: listens to gameBus while `enabled` is true and drives whatever
 * driver is currently in `driver` (it may arrive later, after an async mount).
 */
export function useCharacterDirector(
    driver: Readonly<Ref<CharacterDriver | null>>,
    character: MaybeRefOrGetter<string>,
    enabled: MaybeRefOrGetter<boolean> = true,
): CharacterDirector {
    const director = new CharacterDirector(() => toValue(character));

    watch(driver, (current) => director.attach(current), { immediate: true });

    watch(
        () => toValue(enabled),
        (on) => (on ? director.start() : director.stop()),
        { immediate: true },
    );

    onScopeDispose(() => director.stop());

    return director;
}
