<script setup lang="ts">
// "Tu encargo": the task card of the diary page. Columns the player has to
// create (newColumns) stand out with their own chip: they are in no table.
import { computed } from 'vue';
import type { LevelType, NewColumn } from '../types';
import GameIcon from '../ui/GameIcon.vue';
import PaperCard from '../ui/PaperCard.vue';
import StarMeter from '../ui/StarMeter.vue';
import { newColumnHow, taskSegments } from './lessonText';
import { levelTypeHelp, levelTypeLabel } from './levelText';

const props = withDefaults(
    defineProps<{
        task: string;
        type: LevelType;
        stars: number;
        newColumns?: NewColumn[];
    }>(),
    { newColumns: () => [] },
);

const segments = computed(() => taskSegments(props.task, props.newColumns));
</script>

<template>
    <PaperCard
        tape="top"
        tape-color="lantern"
        :tilt="-0.8"
        aria-labelledby="task-title"
    >
        <template #header>
            <span class="tn__head">
                <GameIcon name="clipboard" :size="26" />
                <h2 id="task-title" class="tn__title">Tu encargo</h2>
                <span class="tn__chip" :class="`tn__chip--${type}`">
                    {{ levelTypeLabel[type] }}
                </span>
            </span>
        </template>

        <p class="tn__task">
            <template v-for="(segment, i) in segments" :key="i">
                <span v-if="segment.kind === 'new-column'" class="tn__new">
                    <GameIcon name="sparkle" :size="15" />
                    <code class="tn__new-code">{{ segment.value }}</code>
                    <span class="rf-sr-only">(columna nueva)</span>
                </span>
                <code v-else-if="segment.kind === 'code'" class="rf-code">{{
                    segment.value
                }}</code>
                <template v-else>{{ segment.value }}</template>
            </template>
        </p>

        <ul v-if="newColumns.length > 0" class="tn__legend">
            <li v-for="column in newColumns" :key="column.name">
                <span class="tn__badge" aria-hidden="true">
                    <GameIcon name="sparkle" :size="14" />
                    columna nueva
                </span>
                <span class="tn__legend-text rf-hand">
                    <code class="rf-code">{{ column.name }}</code> no está en
                    las fichas: {{ newColumnHow(column) }}.
                </span>
            </li>
        </ul>

        <footer class="tn__foot">
            <span class="tn__help rf-hand">{{ levelTypeHelp[type] }}</span>
            <StarMeter :value="stars" :size="20" />
        </footer>
    </PaperCard>
</template>

<style scoped>
.tn__head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    width: 100%;
}

.tn__title {
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 1.15rem;
    line-height: 1.2;
}

.tn__chip {
    margin-left: auto;
    padding: 0.1rem 0.6rem;
    border: 2px solid var(--ink);
    border-radius: 999px;
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 0.8rem;
    background: var(--hint-bg);
}

.tn__chip--predict {
    background: #ece4fa;
}

.tn__chip--debug {
    background: var(--bad-bg);
}

.tn__task {
    font-size: 1.05rem;
    font-weight: 600;
    line-height: 1.6;
}

/* A column the player creates: amber, dashed, with a sparkle. */
.tn__new {
    display: inline-flex;
    align-items: center;
    gap: 0.2rem;
    margin: 0 0.05rem;
    padding: 0 0.4rem 0 0.3rem;
    border: 2px dashed var(--lantern-deep);
    border-radius: 999px;
    background: #fff1cc;
    vertical-align: baseline;
    white-space: nowrap;
}

.tn__new-code {
    font-family: var(--font-code);
    font-size: 0.9em;
    font-weight: 700;
    color: var(--ink);
}

.tn__legend {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    margin-top: 0.6rem;
}

.tn__legend li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.3rem 0.5rem;
}

.tn__badge {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: 0.25rem;
    padding: 0.05rem 0.5rem 0.05rem 0.35rem;
    border: 2px dashed var(--lantern-deep);
    border-radius: 999px;
    background: #fff1cc;
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 0.78rem;
}

.tn__legend-text {
    font-size: 1rem;
    line-height: 1.3;
    color: var(--ink-soft);
}

.tn__foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    margin-top: 0.75rem;
    padding-top: 0.5rem;
    border-top: 2px dashed rgba(43, 37, 64, 0.18);
}

.tn__help {
    font-size: 1rem;
    color: var(--ink-soft);
}
</style>
