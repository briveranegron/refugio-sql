<script setup lang="ts">
// "Ver paso a paso": the execution visualizer in a side drawer (a bottom
// sheet on phones). Escape or the backdrop closes it; focus returns to the
// button that opened it.
import { nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { sqlClient } from '../sql/client';
import type { LookupRow } from '../stage/sceneActors';
import type { VisualStep } from '../types';
import IconButton from '../ui/IconButton.vue';
import PaperCard from '../ui/PaperCard.vue';
import ExecutionVisualizer from '../visualizer/ExecutionVisualizer.vue';

const props = defineProps<{
    open: boolean;
    sql: string;
    setupSql: string;
    steps: VisualStep[];
    lookup: readonly LookupRow[];
}>();

const emit = defineEmits<{ close: [] }>();

const panel = ref<HTMLElement | null>(null);
let opener: HTMLElement | null = null;
let focusTimer: number | undefined;

/**
 * "Reproducir" gets the focus as soon as the steps are ready (they load in
 * a moment): one key press starts the show. Until then, the panel has it.
 */
function focusPlay(triesLeft = 30): void {
    window.clearTimeout(focusTimer);
    const play = panel.value?.querySelector<HTMLElement>(
        '.vc-ctl__play [aria-label="Reproducir"]',
    );

    if (play) {
        play.focus({ preventScroll: true });

        return;
    }

    if (triesLeft > 0 && props.open) {
        focusTimer = window.setTimeout(() => focusPlay(triesLeft - 1), 60);
    }
}

function onKey(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
        event.stopPropagation();
        emit('close');

        return;
    }

    if (event.key !== 'Tab' || !panel.value) {
        return;
    }

    // Keep Tab inside the drawer.
    const focusable = Array.from(
        panel.value.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        ),
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    if (!first || !last) {
        return;
    }

    if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
    }
}

watch(
    () => props.open,
    async (open) => {
        if (open) {
            opener =
                document.activeElement instanceof HTMLElement
                    ? document.activeElement
                    : null;
            await nextTick();
            panel.value?.focus();
            focusPlay();
        } else {
            window.clearTimeout(focusTimer);
            opener?.focus();
            opener = null;
        }
    },
);

onBeforeUnmount(() => {
    window.clearTimeout(focusTimer);
    opener = null;
});
</script>

<template>
    <Teleport to="body">
        <Transition name="vd">
            <div v-if="open" class="vd rf-game" @keydown="onKey">
                <div
                    class="vd__backdrop"
                    aria-hidden="true"
                    @click="emit('close')"
                />
                <aside
                    ref="panel"
                    class="vd__panel rf-cloth"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="drawer-title"
                    tabindex="-1"
                >
                    <header class="vd__head">
                        <div>
                            <p class="vd__kicker rf-hand">Cuaderno de campo</p>
                            <h2 id="drawer-title" class="vd__title">
                                Paso a paso
                            </h2>
                        </div>
                        <IconButton
                            icon="close"
                            label="Cerrar el paso a paso"
                            size="sm"
                            @click="emit('close')"
                        />
                    </header>
                    <div class="vd__body">
                        <PaperCard tape="top" tape-color="mint" :tilt="-0.4">
                            <ExecutionVisualizer
                                :setup-sql="setupSql"
                                :sql="sql"
                                :steps="steps"
                                :client="sqlClient"
                                :framed="false"
                                :lookup="lookup"
                                start-on-first
                            />
                        </PaperCard>
                    </div>
                </aside>
            </div>
        </Transition>
    </Teleport>
</template>

<style scoped>
.vd {
    position: fixed;
    inset: 0;
    z-index: 60;
    display: flex;
    justify-content: flex-end;
}

.vd__backdrop {
    position: absolute;
    inset: 0;
    background: rgba(26, 20, 52, 0.55);
}

.vd__panel {
    position: relative;
    display: flex;
    flex-direction: column;
    width: min(640px, 100%);
    height: 100%;
    border-left: 3px solid var(--ink);
    border-radius: 22px 0 0 22px;
    box-shadow: -18px 0 40px -18px rgba(20, 10, 45, 0.7);
    outline: none;
}

.vd__head {
    position: relative;
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 1rem 1.25rem 0.5rem;
}

.vd__kicker {
    font-size: 1rem;
    color: var(--mist);
}

.vd__title {
    font-family: var(--font-title);
    font-weight: 700;
    font-size: 1.4rem;
    line-height: 1.1;
    color: var(--paper);
    text-shadow: 0 2px 0 var(--ink);
}

.vd__body {
    position: relative;
    z-index: 1;
    flex: 1 1 auto;
    overflow-y: auto;
    padding: 1.25rem 1.1rem 1.5rem;
    overscroll-behavior: contain;
}

/* The step controls stay at the bottom of the drawer, on paper, however
   long the table of rows is: the show starts without scrolling. */
.vd__body :deep(.vc-ctl) {
    position: sticky;
    bottom: -1.5rem;
    z-index: 5;
    margin: 0 -1rem -1rem;
    padding: 0.6rem 1rem calc(0.6rem + 1.5rem);
    border-top: 2px dashed rgba(43, 37, 64, 0.25);
    border-radius: 0 0 12px 12px;
    background: var(--paper);
    box-shadow: 0 -10px 14px -10px rgba(43, 37, 64, 0.35);
}

.vd-enter-active,
.vd-leave-active {
    transition: opacity 240ms ease;
}

.vd-enter-active .vd__panel,
.vd-leave-active .vd__panel {
    transition: transform 320ms cubic-bezier(0.2, 0.9, 0.3, 1);
}

.vd-enter-from,
.vd-leave-to {
    opacity: 0;
}

.vd-enter-from .vd__panel,
.vd-leave-to .vd__panel {
    transform: translateX(100%);
}

@media (max-width: 720px) {
    .vd {
        align-items: flex-end;
    }

    .vd__panel {
        width: 100%;
        height: min(88dvh, 100%);
        border-left: none;
        border-top: 3px solid var(--ink);
        border-radius: 18px 18px 0 0;
    }

    .vd-enter-from .vd__panel,
    .vd-leave-to .vd__panel {
        transform: translateY(100%);
    }
}

@media (prefers-reduced-motion: reduce) {
    .vd-enter-active .vd__panel,
    .vd-leave-active .vd__panel {
        transition: none;
    }

    .vd-enter-from .vd__panel,
    .vd-leave-to .vd__panel {
        transform: none;
    }
}
</style>
