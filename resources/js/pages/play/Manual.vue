<script setup lang="ts">
import { Head } from '@inertiajs/vue3';
import { useMediaQuery } from '@vueuse/core';
import { gsap } from 'gsap';
import {
    computed,
    nextTick,
    onBeforeUnmount,
    onMounted,
    ref,
    watch,
} from 'vue';
import ConceptCard from '@/game/manual/ConceptCard.vue';
import TechniqueMeter from '@/game/manual/TechniqueMeter.vue';
import DragonSprite from '@/game/stage/DragonSprite.vue';
import type { ManualConcept, ManualProps } from '@/game/types';
import { setGameChrome } from '@/game/ui/gameChrome';
import { prefersReducedMotion } from '@/game/ui/motion';
import { mapUrl } from '@/game/ui/urls';

defineOptions({ inheritAttrs: false });

const props = defineProps<ManualProps>();

setGameChrome({
    title: 'Manual del refugio',
    kicker: 'Técnicas de la persona cuidadora',
    backHref: mapUrl,
    tagColor: 'lantern',
});

type Filter = 'all' | 'learned' | 'pending';

const filter = ref<Filter>('all');

const learnedCount = computed(
    () => props.concepts.filter((concept) => concept.learned).length,
);
const pendingCount = computed(() => props.concepts.length - learnedCount.value);

const filters = computed(() => [
    { value: 'all' as const, label: 'Todas', count: props.concepts.length },
    {
        value: 'learned' as const,
        label: 'Aprendidas',
        count: learnedCount.value,
    },
    {
        value: 'pending' as const,
        label: 'Por aprender',
        count: pendingCount.value,
    },
]);

const visible = computed(() =>
    props.concepts.filter((concept) =>
        filter.value === 'all'
            ? true
            : filter.value === 'learned'
              ? concept.learned
              : !concept.learned,
    ),
);

type Group = {
    key: string;
    title: string;
    items: { concept: ManualConcept; index: number }[];
    learned: number;
    total: number;
};

// Chapters in the order their techniques appear (the list comes ordered).
const groups = computed<Group[]>(() => {
    const map = new Map<string, Group>();

    props.concepts.forEach((concept, index) => {
        const title = concept.learnedIn?.chapterTitle ?? 'Más técnicas';
        let group = map.get(title);

        if (!group) {
            group = {
                key: `g${map.size}`,
                title,
                items: [],
                learned: 0,
                total: 0,
            };
            map.set(title, group);
        }

        group.total++;
        group.learned += concept.learned ? 1 : 0;

        if (visible.value.includes(concept)) {
            group.items.push({ concept, index });
        }
    });

    return [...map.values()];
});

// ---------- chapters: fold and jump (the phone page is very long) ----------

const phone = useMediaQuery('(max-width: 640px)');
const collapsed = ref<Set<string>>(new Set());

/** Phone: only the first chapter starts open; desktop: all of them. */
function initCollapse(): void {
    collapsed.value = new Set(
        phone.value ? groups.value.slice(1).map((group) => group.key) : [],
    );
}

function toggleGroup(key: string): void {
    const next = new Set(collapsed.value);

    if (!next.delete(key)) {
        next.add(key);
    }

    collapsed.value = next;
}

async function jumpTo(key: string): Promise<void> {
    if (collapsed.value.has(key)) {
        toggleGroup(key);
        await nextTick();
    }

    document.getElementById(`${key}-title`)?.scrollIntoView({
        block: 'start',
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    });
}

const jumpGroups = computed(() =>
    groups.value.filter((group) => group.items.length > 0),
);

watch(phone, initCollapse);

/** "1 técnica apuntada" / "3 técnicas apuntadas". */
function techniquesWord(n: number): string {
    return n === 1 ? '1 técnica apuntada' : `${n} técnicas apuntadas`;
}

const lumoNote = computed(() => {
    if (learnedCount.value === 0) {
        return 'Aquí apunto cada técnica que aprendes en el refugio. De momento las páginas están en blanco… ¡vamos a llenarlas!';
    }

    if (pendingCount.value === 0) {
        return '¡Manual completo! Ya conoces todas las técnicas del valle. Vuelve cuando quieras repasar.';
    }

    return `Llevas ${techniquesWord(learnedCount.value)}. Cada encargo nuevo añade una ficha a este cuaderno.`;
});

// ---------- entrance ----------

const root = ref<HTMLElement | null>(null);
let ctx: gsap.Context | null = null;

function animateCards(): void {
    if (!root.value) {
        return;
    }

    ctx?.revert();
    ctx = gsap.context(() => {
        if (prefersReducedMotion()) {
            gsap.from('[data-card]', { autoAlpha: 0, duration: 0.35 });

            return;
        }

        gsap.from('[data-card]', {
            autoAlpha: 0,
            y: 20,
            rotation: -2,
            duration: 0.5,
            ease: 'back.out(1.6)',
            stagger: 0.04,
        });
    }, root.value);
}

onMounted(() => {
    initCollapse();
    animateCards();
});
watch(filter, () => void nextTick(animateCards));
onBeforeUnmount(() => ctx?.revert());
</script>

<template>
    <Head title="Manual del refugio" />

    <div ref="root" class="mn">
        <div class="mn__book rf-cloth">
            <div class="mn__page rf-paper rf-paper-margin">
                <header class="mn__header">
                    <div class="mn__intro">
                        <h1 class="mn__title">Manual del refugio</h1>
                        <div class="mn__lumo">
                            <div class="mn__portrait" aria-hidden="true">
                                <DragonSprite slug="lumo" :size="72" label="" />
                            </div>
                            <p class="mn__note">{{ lumoNote }}</p>
                        </div>
                    </div>

                    <div class="mn__progress">
                        <TechniqueMeter
                            :value="learnedCount"
                            :total="concepts.length"
                        />
                        <fieldset class="mn__filters">
                            <legend class="rf-sr-only">Mostrar técnicas</legend>
                            <label
                                v-for="option in filters"
                                :key="option.value"
                                class="mn__filter"
                                :class="{ 'is-on': filter === option.value }"
                            >
                                <input
                                    v-model="filter"
                                    type="radio"
                                    name="manual-filter"
                                    :value="option.value"
                                    class="rf-sr-only"
                                />
                                {{ option.label }}
                                <span class="mn__count">{{
                                    option.count
                                }}</span>
                            </label>
                        </fieldset>
                    </div>
                </header>

                <nav
                    v-if="jumpGroups.length > 1"
                    class="mn__jump"
                    aria-label="Ir a un capítulo"
                >
                    <span class="mn__jump-label rf-hand">Ir a:</span>
                    <button
                        v-for="group in jumpGroups"
                        :key="group.key"
                        type="button"
                        class="mn__jump-link"
                        @click="jumpTo(group.key)"
                    >
                        {{ group.title }}
                    </button>
                </nav>

                <p v-if="concepts.length === 0" class="mn__empty">
                    El manual todavía está en blanco.
                </p>

                <template v-for="group in groups" :key="group.key">
                    <section
                        v-if="group.items.length > 0"
                        class="mn__group"
                        :aria-labelledby="`${group.key}-title`"
                    >
                        <h2 :id="`${group.key}-title`" class="mn__group-head">
                            <button
                                type="button"
                                class="mn__group-title"
                                :aria-expanded="!collapsed.has(group.key)"
                                :aria-controls="`${group.key}-grid`"
                                @click="toggleGroup(group.key)"
                            >
                                <span>{{ group.title }}</span>
                                <span class="mn__group-count">
                                    {{ group.learned }}/{{ group.total }}
                                </span>
                                <span class="mn__chevron" aria-hidden="true" />
                            </button>
                        </h2>
                        <div
                            v-show="!collapsed.has(group.key)"
                            :id="`${group.key}-grid`"
                            class="mn__grid"
                        >
                            <div
                                v-for="item in group.items"
                                :key="item.concept.key"
                                data-card
                                class="mn__cell"
                            >
                                <ConceptCard
                                    :concept="item.concept"
                                    :index="item.index"
                                />
                            </div>
                        </div>
                    </section>
                </template>

                <p
                    v-if="concepts.length > 0 && visible.length === 0"
                    class="mn__empty"
                >
                    {{
                        filter === 'learned'
                            ? 'Aún no hay técnicas apuntadas: resuelve tu primer encargo.'
                            : '¡No queda ninguna técnica por aprender!'
                    }}
                </p>
            </div>
        </div>
    </div>
</template>

<style scoped>
.mn {
    width: 100%;
    max-width: 1180px;
    margin: 0 auto;
    padding: 0.75rem 16px 3rem;
}

.mn__book {
    padding: 14px;
}

.mn__page {
    --margin-x: 38px;

    position: relative;
    z-index: 1;
    padding: 1.5rem 1.5rem 2rem calc(38px + 1.25rem);
    border-radius: 14px;
    box-shadow: 0 2px 0 rgba(43, 37, 64, 0.25);
}

.mn__header {
    display: grid;
    grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
    gap: 1.25rem 2rem;
    align-items: end;
    padding-bottom: 1.25rem;
    margin-bottom: 0.5rem;
    border-bottom: 2px dashed rgba(43, 37, 64, 0.18);
}

.mn__title {
    font-family: var(--font-title);
    font-weight: 700;
    font-size: clamp(1.8rem, 4vw, 2.4rem);
    line-height: 1.1;
}

.mn__lumo {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    margin-top: 0.5rem;
}

.mn__portrait {
    flex: none;
    width: 72px;
    height: 72px;
    margin-left: -8px;
}

.mn__note {
    font-family: var(--font-handwriting);
    font-size: 1.15rem;
    line-height: 1.25;
    color: var(--ink-soft);
}

.mn__progress {
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
}

.mn__filters {
    display: flex;
    flex-wrap: wrap;
    gap: 0.45rem;
    margin: 0;
    padding: 0;
    border: 0;
}

.mn__filter {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    min-height: 36px;
    padding: 0.2rem 0.75rem;
    border: 2.5px solid var(--ink);
    border-radius: 999px;
    background: var(--paper);
    box-shadow: 0 3px 0 var(--ink);
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 0.92rem;
    cursor: pointer;
    transition:
        transform 90ms ease-out,
        box-shadow 90ms ease-out,
        background-color 120ms ease;
}

.mn__filter:hover {
    background: #fffaf0;
}

.mn__filter.is-on {
    background: var(--lantern);
    transform: translateY(2px);
    box-shadow: 0 1px 0 var(--ink);
}

.mn__filter:has(input:focus-visible) {
    outline: 3px solid var(--hint);
    outline-offset: 3px;
}

.mn__count {
    min-width: 1.5em;
    padding: 0 0.3rem;
    border-radius: 999px;
    background: rgba(43, 37, 64, 0.1);
    font-size: 0.8rem;
    text-align: center;
}

.mn__group {
    margin-top: 1.5rem;
}

.mn__group-head {
    margin: 0;
    scroll-margin-top: 1rem;
}

.mn__group-title {
    display: inline-flex;
    color: inherit;
    text-align: left;
    cursor: pointer;
    align-items: baseline;
    gap: 0.6rem;
    margin-bottom: 1.1rem;
    padding-bottom: 0.1rem;
    font-family: var(--font-handwriting);
    font-weight: 400;
    font-size: 1.75rem;
    line-height: 1.1;
    background-image: url('/ui/underline.svg');
    background-repeat: no-repeat;
    background-position: left bottom;
    background-size: 100% 10px;
    padding-right: 0.5rem;
}

.mn__group-title:focus-visible {
    outline: 3px solid var(--hint);
    outline-offset: 3px;
    border-radius: 8px;
}

.mn__chevron {
    flex: none;
    align-self: center;
    width: 9px;
    height: 9px;
    margin-left: 0.1rem;
    border-right: 3px solid var(--ink-soft);
    border-bottom: 3px solid var(--ink-soft);
    transform: translateY(-2px) rotate(45deg);
    transition: transform 200ms ease;
}

.mn__group-title[aria-expanded='false'] .mn__chevron {
    transform: rotate(-45deg);
}

.mn__jump {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem 0.5rem;
    margin-top: 1rem;
}

.mn__jump-label {
    font-size: 1.1rem;
    color: var(--ink-soft);
}

.mn__jump-link {
    padding: 0.1rem 0.6rem;
    border: 2px dashed rgba(43, 37, 64, 0.45);
    border-radius: 999px;
    background: rgba(255, 250, 240, 0.7);
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 0.88rem;
    color: var(--ink);
    cursor: pointer;
}

.mn__jump-link:hover {
    border-style: solid;
}

.mn__jump-link:focus-visible {
    outline: 3px solid var(--hint);
    outline-offset: 2px;
}

.mn__group-count {
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 0.95rem;
    color: var(--ink-soft);
}

.mn__grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 19rem), 1fr));
    gap: 1.6rem 1.4rem;
    align-items: start;
}

.mn__cell {
    min-width: 0;
}

.mn__empty {
    margin: 2rem 0;
    text-align: center;
    font-family: var(--font-handwriting);
    font-size: 1.3rem;
    color: var(--ink-soft);
}

@media (max-width: 820px) {
    .mn__header {
        grid-template-columns: minmax(0, 1fr);
    }
}

@media (max-width: 640px) {
    /* Chips wrap onto a second line: nothing hides off the edge. */
    .mn__filters {
        min-inline-size: 0;
        max-width: 100%;
        flex-wrap: wrap;
    }

    .mn__filter {
        flex: none;
        min-height: 34px;
        padding: 0.15rem 0.6rem;
        font-size: 0.86rem;
        white-space: nowrap;
    }

    .mn__book {
        padding: 8px;
        border-radius: 16px;
    }

    .mn__page {
        --margin-x: 22px;

        padding: 1rem 0.85rem 1.5rem calc(22px + 0.75rem);
    }
}

@media (prefers-reduced-motion: reduce) {
    .mn__filter {
        transition: background-color 120ms ease;
    }

    .mn__chevron {
        transition: none;
    }
}
</style>
