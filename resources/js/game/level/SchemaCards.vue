<script setup lang="ts">
// "Fichas del refugio": one index card per table the level is about (table
// name on a paper tag, columns with dot leaders and their type in Spanish).
// Clicking a name writes it in the editor. The other tables fold away under
// "Ver otras fichas (n)".
import { computed, ref } from 'vue';
import type { TableInfo } from '../types';
import GameIcon from '../ui/GameIcon.vue';
import PaperCard from '../ui/PaperCard.vue';
import { columnKind } from './levelText';

const props = withDefaults(
    defineProps<{
        tables: TableInfo[];
        /** Tables the level is about; empty = every table. */
        focus?: string[];
        /** Without its own card frame (inside a folded section on a phone). */
        bare?: boolean;
    }>(),
    { focus: () => [], bare: false },
);
const emit = defineEmits<{ insert: [text: string] }>();

const focused = computed(() => {
    const list = props.tables.filter((t) => props.focus.includes(t.name));

    return list.length > 0 ? list : props.tables;
});
const others = computed(() =>
    props.tables.filter((t) => !focused.value.includes(t)),
);
const showOthers = ref(false);
const moreLabel = computed(() =>
    showOthers.value
        ? 'Ocultar otras fichas'
        : `Ver otras fichas (${others.value.length})`,
);

const INSERT_TIP = 'Pulsa para escribirla';
</script>

<template>
    <component
        :is="bare ? 'section' : PaperCard"
        v-bind="
            bare
                ? { 'aria-label': 'Fichas del refugio' }
                : {
                      tape: 'corner',
                      tapeColor: 'mint',
                      tilt: 0.3,
                      'aria-labelledby': 'schema-title',
                  }
        "
        class="sc"
    >
        <template v-if="!bare" #header>
            <GameIcon name="table" :size="22" />
            <h2 id="schema-title" class="sc__title">Fichas del refugio</h2>
            <button
                v-if="others.length > 0"
                type="button"
                class="sc__more rf-hand"
                :aria-expanded="showOthers"
                @click="showOthers = !showOthers"
            >
                <span class="sc__chevron" aria-hidden="true" />
                {{ moreLabel }}
            </button>
        </template>

        <div class="sc__grid">
            <template
                v-for="(group, g) in [focused, showOthers ? others : []]"
                :key="g"
            >
                <article
                    v-for="table in group"
                    :key="table.name"
                    class="sc__card"
                    :class="{ 'is-wide': table.columns.length > 5 }"
                >
                    <button
                        type="button"
                        class="sc__tag"
                        :title="INSERT_TIP"
                        :aria-label="`Escribir la tabla ${table.name} en el editor`"
                        @click="emit('insert', table.name)"
                    >
                        <span class="sc__hole" aria-hidden="true" />
                        {{ table.name }}
                    </button>
                    <ul class="sc__cols">
                        <li v-for="column in table.columns" :key="column.name">
                            <button
                                type="button"
                                class="sc__col"
                                :title="INSERT_TIP"
                                :aria-label="`Escribir la columna ${column.name} (${columnKind(column.name, column.type)}) en el editor`"
                                @click="emit('insert', column.name)"
                            >
                                <span class="sc__name">{{ column.name }}</span>
                                <span class="sc__dots" aria-hidden="true" />
                                <span class="sc__type">{{
                                    columnKind(column.name, column.type)
                                }}</span>
                            </button>
                        </li>
                    </ul>
                </article>
            </template>
        </div>

        <button
            v-if="bare && others.length > 0"
            type="button"
            class="sc__more sc__more--below rf-hand"
            :aria-expanded="showOthers"
            @click="showOthers = !showOthers"
        >
            <span class="sc__chevron" aria-hidden="true" />
            {{ moreLabel }}
        </button>
    </component>
</template>

<style scoped>
.sc__title {
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 1.05rem;
    line-height: 1.2;
}

.sc__grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
    gap: 1rem 0.75rem;
    padding-top: 0.55rem;
}

/* A long table spreads its columns in two rows-of-columns when it fits. */
.sc__card.is-wide {
    grid-column: 1 / -1;
}

.sc__card {
    position: relative;
    padding: 0.9rem 0.5rem 0.35rem;
    border: 2px solid var(--ink);
    border-radius: 10px;
    background: #fffdf6;
    box-shadow: 0 2px 0 rgba(43, 37, 64, 0.2);
}

.sc__tag {
    position: absolute;
    top: -0.8rem;
    left: 0.6rem;
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.05rem 0.65rem 0.05rem 0.45rem;
    border: 2px solid var(--ink);
    border-radius: 6px 14px 14px 6px;
    background: var(--lantern);
    font-family: var(--font-code);
    font-weight: 600;
    font-size: 0.85rem;
    color: var(--ink);
    box-shadow: 0 2px 0 var(--ink);
    cursor: pointer;
    transition: transform 90ms ease-out;
}

.sc__tag:hover {
    transform: translateY(-1px) rotate(-1deg);
}

.sc__tag:active {
    transform: translateY(1px);
}

.sc__hole {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--paper);
    box-shadow: 0 0 0 1.5px var(--ink);
}

.sc__cols {
    column-gap: 1rem;
}

.sc__card.is-wide .sc__cols {
    columns: 3 10rem;
}

.sc__cols li {
    break-inside: avoid;
}

.sc__col {
    display: flex;
    align-items: center;
    width: 100%;
    height: 22px;
    gap: 0.35rem;
    padding: 0 0.3rem;
    border-radius: 5px;
    text-align: left;
    line-height: 1;
    cursor: pointer;
}

.sc__col:hover {
    background: rgba(255, 198, 90, 0.25);
}

.sc__col:focus-visible,
.sc__tag:focus-visible,
.sc__more:focus-visible {
    outline: 3px solid var(--hint);
    outline-offset: 1px;
}

.sc__name {
    font-family: var(--font-code);
    font-size: 0.8rem;
    font-weight: 600;
    white-space: nowrap;
}

/* Dot leaders between the name and the type. */
.sc__dots {
    flex: 1 1 auto;
    align-self: flex-end;
    min-width: 0.6rem;
    margin-bottom: 7px;
    border-bottom: 2px dotted rgba(43, 37, 64, 0.3);
}

.sc__type {
    font-family: var(--font-handwriting);
    font-size: 0.88rem;
    color: var(--ink-soft);
    white-space: nowrap;
}

.sc__more {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    margin-left: auto;
    padding: 0.1rem 0.35rem;
    border-radius: 6px;
    font-size: 0.98rem;
    color: var(--ink-soft);
    text-decoration: underline;
    text-underline-offset: 3px;
    cursor: pointer;
}

.sc__more--below {
    margin: 0.4rem 0 0;
}

.sc__more:hover {
    color: var(--ink);
}

.sc__chevron {
    width: 7px;
    height: 7px;
    border-right: 2px solid currentColor;
    border-bottom: 2px solid currentColor;
    transform: rotate(-45deg);
    transition: transform 160ms ease;
}

.sc__more[aria-expanded='true'] .sc__chevron {
    transform: rotate(45deg);
}

@media (prefers-reduced-motion: reduce) {
    .sc__tag,
    .sc__tag:hover,
    .sc__tag:active,
    .sc__chevron {
        transition: none;
    }

    .sc__tag:hover,
    .sc__tag:active {
        transform: none;
    }
}
</style>
