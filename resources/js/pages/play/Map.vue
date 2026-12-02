<script setup lang="ts">
import { Head, Link } from '@inertiajs/vue3';
import { gsap } from 'gsap';
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { saveContinue } from '@/game/map/continueStore';
import MapHeader from '@/game/map/MapHeader.vue';
import {
    DEFAULT_ANCHORS,
    sortedChapters,
    trailStops,
} from '@/game/map/mapLayout';
import ValleyMap from '@/game/map/ValleyMap.vue';
import type { MapProps } from '@/game/types';
import { setGameChrome } from '@/game/ui/gameChrome';
import GameIcon from '@/game/ui/GameIcon.vue';
import { levelTypeLabel } from '@/game/ui/labels';
import { prefersReducedMotion } from '@/game/ui/motion';
import StarMeter from '@/game/ui/StarMeter.vue';
import { levelUrl } from '@/game/ui/urls';

defineOptions({ inheritAttrs: false });

const props = defineProps<MapProps>();

setGameChrome({
    title: 'El Valle Bruma',
    kicker: 'Mapa del refugio',
    tagColor: 'lantern',
    // The header card already shows the rank and the XP.
    progress: false,
});

const chapters = computed(() => sortedChapters(props.chapters));
const stops = computed(() => trailStops(chapters.value, DEFAULT_ANCHORS));
const next = computed(
    () => stops.value.find((stop) => stop.status === 'available') ?? null,
);

const root = ref<HTMLElement | null>(null);
let ctx: gsap.Context | null = null;

onMounted(() => {
    saveContinue({
        slug: next.value?.slug ?? null,
        title: next.value?.title ?? null,
        chapterTitle: next.value?.chapterTitle ?? null,
        position: next.value?.position ?? null,
        solved: props.player.solved,
        total: props.player.totalLevels,
    });

    if (!root.value) {
        return;
    }

    ctx = gsap.context(() => {
        if (prefersReducedMotion()) {
            gsap.from('[data-rise]', { autoAlpha: 0, duration: 0.45 });

            return;
        }

        gsap.from('[data-rise]', {
            autoAlpha: 0,
            y: 28,
            duration: 0.6,
            ease: 'power2.out',
            stagger: 0.12,
        });
    }, root.value);
});

onBeforeUnmount(() => ctx?.revert());
</script>

<template>
    <Head title="Mapa del valle" />

    <div ref="root" class="mp">
        <h1 class="rf-sr-only">Mapa del Valle Bruma</h1>

        <div data-rise>
            <MapHeader :player="player" :next="next" />
        </div>

        <section data-rise class="mp__valley" aria-labelledby="valley-title">
            <h2 id="valley-title" class="rf-sr-only">Camino de farolillos</h2>
            <ValleyMap
                v-if="chapters.length > 0"
                :chapters="chapters"
                :current-slug="next?.slug ?? null"
            />
            <p v-else class="mp__empty rf-hand">
                Todavía no hay zonas abiertas en el refugio.
            </p>
            <p class="mp__keys rf-hand">
                Con el teclado: <kbd>Tab</kbd> llega al camino y las
                <kbd>flechas</kbd> recorren los farolillos.
            </p>
        </section>

        <!-- The same trail as a plain list (small screens, screen readers,
             and any level beyond the drawn anchors). -->
        <details data-rise class="mp__list">
            <summary>
                <GameIcon name="clipboard" :size="24" />
                <span>Lista de encargos</span>
            </summary>
            <div class="mp__chapters">
                <section
                    v-for="chapter in chapters"
                    :key="chapter.slug"
                    class="mp__chapter"
                    :aria-labelledby="`ch-${chapter.slug}`"
                >
                    <h3 :id="`ch-${chapter.slug}`" class="mp__chapter-title">
                        {{ chapter.title }}
                    </h3>
                    <p class="mp__intro">{{ chapter.intro }}</p>
                    <ol class="mp__levels">
                        <li
                            v-for="level in chapter.levels"
                            :key="level.slug"
                            class="mp__level"
                            :class="`mp__level--${level.status}`"
                        >
                            <span class="mp__num">{{ level.position }}</span>
                            <Link
                                v-if="level.status !== 'locked'"
                                :href="levelUrl(level.slug)"
                                class="mp__level-link"
                            >
                                {{ level.title }}
                            </Link>
                            <span v-else class="mp__level-locked">
                                {{ level.title }}
                                <span class="rf-sr-only">(bloqueado)</span>
                            </span>
                            <span class="mp__type">{{
                                levelTypeLabel[level.type]
                            }}</span>
                            <StarMeter
                                v-if="level.status === 'solved'"
                                :value="level.stars"
                                :size="16"
                            />
                            <GameIcon
                                v-else-if="level.status === 'locked'"
                                name="lock"
                                :size="18"
                            />
                            <GameIcon
                                v-else
                                name="lantern"
                                :size="18"
                                label="Disponible"
                            />
                        </li>
                    </ol>
                </section>
            </div>
        </details>
    </div>
</template>

<style scoped>
.mp {
    display: flex;
    flex-direction: column;
    gap: 1.4rem;
    width: 100%;
    max-width: 1280px;
    margin: 0 auto;
    padding: 0.75rem 16px 3rem;
}

.mp__valley {
    position: relative;
}

.mp__empty {
    padding: 2rem;
    border-radius: 20px;
    background: var(--paper);
    text-align: center;
    font-size: 1.3rem;
}

.mp__keys {
    margin-top: 0.6rem;
    text-align: center;
    font-size: 1.05rem;
    color: var(--paper);
    text-shadow:
        0 2px 0 var(--ink),
        0 0 6px rgba(43, 37, 64, 0.85);
}

.mp__keys kbd {
    padding: 0 0.35rem;
    border: 1.5px solid var(--ink);
    border-radius: 6px;
    background: var(--paper);
    color: var(--ink);
    font-family: var(--font-code);
    font-size: 0.8rem;
    text-shadow: none;
}

@media (hover: none) {
    .mp__keys {
        display: none;
    }
}

.mp__list {
    border: 2.5px solid var(--ink);
    border-radius: 16px;
    background-color: var(--paper);
    background-image:
        linear-gradient(var(--grid) 1px, transparent 1px),
        linear-gradient(90deg, var(--grid) 1px, transparent 1px);
    background-size: 22px 22px;
    box-shadow: 0 4px 0 var(--ink);
}

.mp__list summary {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.75rem 1rem;
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 1.1rem;
    cursor: pointer;
    list-style: none;
}

.mp__list summary::-webkit-details-marker {
    display: none;
}

.mp__list summary::after {
    content: '';
    width: 10px;
    height: 10px;
    margin-left: auto;
    border-right: 3px solid var(--ink);
    border-bottom: 3px solid var(--ink);
    transform: rotate(45deg);
    transition: transform 160ms ease;
}

.mp__list[open] summary::after {
    transform: rotate(225deg);
}

.mp__chapters {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
    gap: 1rem 1.5rem;
    padding: 0 1rem 1.1rem;
}

.mp__chapter-title {
    font-family: var(--font-title);
    font-weight: 700;
    font-size: 1.2rem;
}

.mp__intro {
    margin: 0.2rem 0 0.5rem;
    font-size: 0.88rem;
    color: var(--ink-soft);
}

.mp__levels {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
    margin: 0;
    padding: 0;
    list-style: none;
}

.mp__level {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-height: 36px;
}

.mp__num {
    display: grid;
    flex: none;
    place-items: center;
    width: 26px;
    height: 26px;
    border: 2px solid var(--ink);
    border-radius: 50%;
    background: var(--lantern);
    font-family: var(--font-title);
    font-weight: 700;
    font-size: 0.85rem;
}

.mp__level--locked .mp__num {
    background: var(--paper-3);
}

.mp__level-link {
    flex: 1 1 auto;
    min-width: 0;
    font-weight: 700;
    color: var(--ink);
    text-decoration: underline;
    text-decoration-color: rgba(90, 166, 214, 0.6);
    text-decoration-thickness: 2px;
    text-underline-offset: 3px;
}

.mp__level-locked {
    flex: 1 1 auto;
    min-width: 0;
    color: var(--ink-soft);
}

.mp__type {
    flex: none;
    font-family: var(--font-handwriting);
    color: var(--ink-soft);
}

@media (max-width: 640px) {
    .mp {
        gap: 1rem;
    }
}
</style>
