<script setup lang="ts">
// "Tu encargo": icon, title, the level type as a small badge and the task.
// Columns the player has to create (newColumns) stand out in the text and
// get one chip each under it: the name, what it means and the SQL tool that
// creates it (never the formula: that would be the answer). A click writes
// `AS name` in the editor.
import { computed } from 'vue';
import type { LevelType, NewColumn } from '../types';
import GameIcon from '../ui/GameIcon.vue';
import PaperCard from '../ui/PaperCard.vue';
import { newColumnHow, taskSegments } from './lessonText';
import { levelTypeHelp, levelTypeLabel } from './levelText';

const props = withDefaults(
    defineProps<{
        task: string;
        type: LevelType;
        newColumns?: NewColumn[];
    }>(),
    { newColumns: () => [] },
);

const emit = defineEmits<{ insert: [text: string] }>();

const segments = computed(() => taskSegments(props.task, props.newColumns));

function chipLabel(column: NewColumn): string {
    const meaning = column.meaning ? `: ${column.meaning}` : '';

    return `Escribir AS ${column.name} en el editor. Columna nueva ${column.name}${meaning}; ${newColumnHow(column)}.`;
}
</script>

<template>
    <PaperCard
        tape="top"
        tape-color="lantern"
        :tilt="-0.3"
        class="tn"
        aria-labelledby="task-title"
    >
        <template #header>
            <div class="tn__head">
                <GameIcon name="clipboard" :size="22" />
                <h2 id="task-title" class="tn__title">Tu encargo</h2>
                <span
                    class="tn__chip"
                    :class="`tn__chip--${type}`"
                    :title="levelTypeHelp[type]"
                >
                    {{ levelTypeLabel[type] }}
                </span>
            </div>
        </template>

        <p class="tn__task">
            <template v-for="(segment, i) in segments" :key="i">
                <span v-if="segment.kind === 'new-column'" class="tn__new">
                    <GameIcon name="sparkle" :size="13" />
                    <code class="tn__new-code">{{ segment.value }}</code>
                    <span class="rf-sr-only">(columna nueva)</span>
                </span>
                <code v-else-if="segment.kind === 'code'" class="rf-code">{{
                    segment.value
                }}</code>
                <template v-else>{{ segment.value }}</template>
            </template>
        </p>

        <ul v-if="newColumns.length > 0" class="tn__cols">
            <li v-for="column in newColumns" :key="column.name">
                <button
                    type="button"
                    class="tn__col"
                    :aria-label="chipLabel(column)"
                    @click="emit('insert', `AS ${column.name}`)"
                >
                    <GameIcon name="sparkle" :size="14" class="tn__col-icon" />
                    <span class="tn__col-text">
                        <code class="tn__col-name">{{ column.name }}</code>
                        <template v-if="column.meaning">
                            <span class="tn__col-dot" aria-hidden="true"
                                >·</span
                            >
                            <span class="tn__col-meaning">{{
                                column.meaning
                            }}</span>
                        </template>
                        <span class="tn__col-dot" aria-hidden="true">·</span>
                        <span class="tn__col-how rf-hand">{{
                            newColumnHow(column)
                        }}</span>
                    </span>
                </button>
            </li>
        </ul>
    </PaperCard>
</template>

<style scoped>
.tn__head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem;
    width: 100%;
}

.tn__title {
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 1.05rem;
    line-height: 1.2;
}

.tn__chip {
    padding: 0 0.45rem;
    border: 1.5px solid var(--ink);
    border-radius: 999px;
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 0.72rem;
    line-height: 1.45;
    background: var(--hint-bg);
}

.tn__chip--predict {
    background: #ece4fa;
}

.tn__chip--debug {
    background: var(--bad-bg);
}

.tn__task {
    font-size: 0.9375rem;
    font-weight: 600;
    line-height: 1.5;
}

/* A column the player creates: amber, dashed, with a sparkle. */
.tn__new {
    display: inline-flex;
    align-items: center;
    gap: 0.2rem;
    margin: 0 0.05rem;
    padding: 0 0.35rem 0 0.25rem;
    border: 2px dashed var(--lantern-deep);
    border-radius: 999px;
    background: #fff1cc;
    vertical-align: baseline;
    white-space: nowrap;
}

.tn__new-code {
    font-family: var(--font-code);
    font-size: 0.85em;
    font-weight: 700;
    color: var(--ink);
}

/* Each new column on its own line: name, meaning and the tool. */
.tn__cols {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
    margin-top: 0.45rem;
}

.tn__col {
    display: inline-flex;
    align-items: flex-start;
    gap: 0.35rem;
    max-width: 100%;
    padding: 0.2rem 0.6rem 0.2rem 0.4rem;
    border: 2px dashed var(--lantern-deep);
    border-radius: 10px;
    background: #fff1cc;
    text-align: left;
    color: var(--ink);
    cursor: pointer;
    transition: transform 90ms ease-out;
}

.tn__col:hover {
    transform: translateY(-1px);
    background: #ffe6aa;
}

.tn__col:focus-visible {
    outline: 3px solid var(--hint);
    outline-offset: 2px;
}

.tn__col-icon {
    flex: none;
    margin-top: 0.2rem;
}

.tn__col-text {
    min-width: 0;
    font-size: 0.88rem;
    line-height: 1.45;
    overflow-wrap: anywhere;
}

.tn__col-name {
    padding: 0 0.25rem;
    border-radius: 4px;
    background: var(--lantern);
    font-family: var(--font-code);
    font-size: 0.84rem;
    font-weight: 700;
}

/* Spaces as margins: the template's line breaks between spans collapse. */
.tn__col-dot {
    margin: 0 0.35em;
    color: var(--ink-soft);
}

.tn__col-meaning {
    font-weight: 600;
}

.tn__col-how {
    font-size: 1rem;
    color: #8a4a06;
}

@media (prefers-reduced-motion: reduce) {
    .tn__col,
    .tn__col:hover {
        transition: none;
        transform: none;
    }
}
</style>
