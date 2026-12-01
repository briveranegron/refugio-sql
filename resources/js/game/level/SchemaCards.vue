<script setup lang="ts">
// "Fichas del refugio": one index card per table. Table name on a paper tag,
// columns with dot leaders and their type in Spanish. Clicking a name writes
// it in the editor.
import type { TableInfo } from '../types';
import GameIcon from '../ui/GameIcon.vue';
import PaperCard from '../ui/PaperCard.vue';
import { columnKind } from './levelText';

defineProps<{ tables: TableInfo[] }>();
const emit = defineEmits<{ insert: [text: string] }>();
</script>

<template>
    <PaperCard
        tape="corner"
        tape-color="mint"
        :tilt="0.7"
        aria-labelledby="schema-title"
    >
        <template #header>
            <GameIcon name="table" :size="26" />
            <h2 id="schema-title" class="sc__title">Fichas del refugio</h2>
        </template>

        <p class="sc__help rf-hand">
            Pulsa un nombre para escribirlo en tu consulta.
        </p>

        <div class="sc__grid">
            <article
                v-for="(table, t) in tables"
                :key="table.name"
                class="sc__card"
                :style="{ '--card-tilt': `${t % 2 ? 0.6 : -0.5}deg` }"
            >
                <button
                    type="button"
                    class="sc__tag"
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
                            :aria-label="`Escribir la columna ${column.name} (${columnKind(column.name, column.type)}) en el editor`"
                            @click="emit('insert', column.name)"
                        >
                            <span class="sc__name">{{ column.name }}</span>
                            <span class="sc__dots" aria-hidden="true" />
                            <span class="sc__type rf-hand">{{
                                columnKind(column.name, column.type)
                            }}</span>
                        </button>
                    </li>
                </ul>
            </article>
        </div>
    </PaperCard>
</template>

<style scoped>
.sc__title {
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 1.15rem;
    line-height: 1.2;
}

.sc__help {
    margin: -0.25rem 0 0.75rem;
    font-size: 1rem;
    color: var(--ink-soft);
}

.sc__grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr));
    gap: 1rem;
}

.sc__card {
    position: relative;
    padding: 1.4rem 0.75rem 0.6rem;
    border: 2px solid var(--ink);
    border-radius: 10px;
    background: #fffdf6;
    box-shadow: 0 3px 0 rgba(43, 37, 64, 0.2);
    transform: rotate(var(--card-tilt, 0deg));
}

.sc__tag {
    position: absolute;
    top: -0.85rem;
    left: 0.75rem;
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    padding: 0.15rem 0.75rem 0.15rem 0.5rem;
    border: 2px solid var(--ink);
    border-radius: 6px 14px 14px 6px;
    background: var(--lantern);
    font-family: var(--font-code);
    font-weight: 600;
    font-size: 0.9rem;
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
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--paper);
    box-shadow: 0 0 0 1.5px var(--ink);
}

.sc__cols {
    display: flex;
    flex-direction: column;
}

.sc__col {
    display: flex;
    align-items: baseline;
    width: 100%;
    gap: 0.35rem;
    padding: 0.12rem 0.3rem;
    border-radius: 6px;
    text-align: left;
    cursor: pointer;
}

.sc__col:hover {
    background: rgba(255, 198, 90, 0.25);
}

.sc__name {
    font-family: var(--font-code);
    font-size: 0.85rem;
    font-weight: 600;
    white-space: nowrap;
}

/* Dot leaders between the name and the type. */
.sc__dots {
    flex: 1 1 auto;
    min-width: 0.75rem;
    height: 0.6em;
    border-bottom: 2px dotted rgba(43, 37, 64, 0.35);
}

.sc__type {
    font-size: 0.95rem;
    color: var(--ink-soft);
    white-space: nowrap;
}

@media (prefers-reduced-motion: reduce) {
    .sc__tag,
    .sc__tag:hover,
    .sc__tag:active {
        transition: none;
        transform: none;
    }
}
</style>
