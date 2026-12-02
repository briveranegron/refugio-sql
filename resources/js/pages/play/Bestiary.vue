<script setup lang="ts">
import { Head } from '@inertiajs/vue3';
import { useMediaQuery } from '@vueuse/core';
import { gsap } from 'gsap';
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import EggShelf from '@/game/bestiary/EggShelf.vue';
import { takeNewSpecies } from '@/game/bestiary/seenSpecies';
import SpeciesPolaroid from '@/game/bestiary/SpeciesPolaroid.vue';
import DragonSprite from '@/game/stage/DragonSprite.vue';
import type { BestiaryProps } from '@/game/types';
import ChunkyButton from '@/game/ui/ChunkyButton.vue';
import { setGameChrome } from '@/game/ui/gameChrome';
import { prefersReducedMotion } from '@/game/ui/motion';
import { mapUrl } from '@/game/ui/urls';

defineOptions({ inheritAttrs: false });

const props = defineProps<BestiaryProps>();

setGameChrome({
    title: 'Bestiario',
    kicker: 'Dragoncitos del Valle Bruma',
    backHref: mapUrl,
    tagColor: 'leaf',
});

// Phones: two columns of compact cards (portrait, name, element); the diet
// and the fun fact open with a tap.
const twoUp = useMediaQuery('(max-width: 560px)');
const portrait = computed(() => (twoUp.value ? 104 : 168));

const found = computed(() => props.species.filter((s) => s.discovered).length);
const complete = computed(
    () => props.species.length > 0 && found.value === props.species.length,
);

const fresh = ref<Set<string>>(new Set());

/** A card was looked at: its "¡Nueva!" sticker peels off. */
function markSeen(slug: string): void {
    if (fresh.value.has(slug)) {
        const next = new Set(fresh.value);
        next.delete(slug);
        fresh.value = next;
    }
}

// A new card that stays on screen for a moment counts as seen, too.
const SEEN_AFTER_MS = 3000;
let viewObserver: IntersectionObserver | null = null;
const viewTimers = new Map<string, number>();

function watchCards(): void {
    if (typeof IntersectionObserver === 'undefined' || !root.value) {
        return;
    }

    viewObserver = new IntersectionObserver(
        (entries) => {
            for (const entry of entries) {
                const slug = (entry.target as HTMLElement).dataset.slug ?? '';

                if (!fresh.value.has(slug)) {
                    continue;
                }

                window.clearTimeout(viewTimers.get(slug));

                if (entry.isIntersecting) {
                    viewTimers.set(
                        slug,
                        window.setTimeout(() => markSeen(slug), SEEN_AFTER_MS),
                    );
                }
            }
        },
        { threshold: 0.6 },
    );

    root.value
        .querySelectorAll<HTMLElement>('[data-card]')
        .forEach((card) => viewObserver?.observe(card));
}

const lumoNote = computed(() => {
    if (found.value === 0) {
        return 'Cada vez que una consulta trae a un dragoncito nuevo, su cromo aparece en este álbum. ¡Todavía está todo por descubrir!';
    }

    if (complete.value) {
        return '¡Álbum completo! Conoces a todas las especies del valle. Toca un cromo para saludar a su dragoncito.';
    }

    return 'Toca un cromo (o pasa el puntero) para que su dragoncito despierte. Las siluetas son especies que aún no has conocido: irán apareciendo encargo a encargo.';
});

const root = ref<HTMLElement | null>(null);
let ctx: gsap.Context | null = null;

onMounted(() => {
    fresh.value = new Set(
        takeNewSpecies(
            props.species.filter((s) => s.discovered).map((s) => s.slug),
        ),
    );
    watchCards();

    if (!root.value) {
        return;
    }

    ctx = gsap.context(() => {
        if (prefersReducedMotion()) {
            gsap.from('[data-card]', { autoAlpha: 0, duration: 0.4 });

            return;
        }

        // Cards are "dealt" onto the page one by one.
        gsap.from('[data-card]', {
            autoAlpha: 0,
            y: 40,
            rotation: (i) => (i % 2 === 0 ? -9 : 8),
            scale: 0.85,
            duration: 0.6,
            ease: 'back.out(1.5)',
            stagger: 0.07,
            delay: 0.15,
        });
    }, root.value);
});

onBeforeUnmount(() => {
    ctx?.revert();
    viewObserver?.disconnect();
    viewTimers.forEach((timer) => window.clearTimeout(timer));
});
</script>

<template>
    <Head title="Bestiario" />

    <div ref="root" class="bs">
        <div class="bs__book rf-cloth">
            <div class="bs__page rf-paper">
                <header class="bs__header">
                    <div class="bs__intro">
                        <h1 class="bs__title">Bestiario del Valle Bruma</h1>
                        <div class="bs__lumo">
                            <div class="bs__portrait" aria-hidden="true">
                                <DragonSprite slug="lumo" :size="72" label="" />
                            </div>
                            <p class="bs__note">{{ lumoNote }}</p>
                        </div>
                    </div>
                    <EggShelf :species="species" />
                </header>

                <ul v-if="species.length > 0" class="bs__grid">
                    <li
                        v-for="(card, i) in species"
                        :key="card.slug"
                        data-card
                        :data-slug="card.slug"
                        class="bs__cell"
                    >
                        <SpeciesPolaroid
                            :species="card"
                            :index="i"
                            :portrait="portrait"
                            :fresh="fresh.has(card.slug)"
                            :compact="twoUp"
                            @seen="markSeen"
                        />
                    </li>
                </ul>
                <p v-else class="bs__empty">
                    El álbum todavía no tiene páginas.
                </p>

                <footer v-if="!complete" class="bs__foot">
                    <p class="bs__hint">
                        Muchos encargos presentan a una especie nueva: al
                        resolverlos, su cromo se llena en este cuaderno.
                    </p>
                    <ChunkyButton
                        variant="secondary"
                        size="md"
                        icon="map"
                        :href="mapUrl"
                    >
                        Volver al valle
                    </ChunkyButton>
                </footer>
            </div>
        </div>
    </div>
</template>

<style scoped>
.bs {
    width: 100%;
    max-width: 1220px;
    margin: 0 auto;
    padding: 0.75rem 16px 3rem;
}

.bs__book {
    padding: 14px;
}

.bs__page {
    position: relative;
    z-index: 1;
    padding: 1.5rem 1.6rem 2rem;
    border-radius: 14px;
    box-shadow: 0 2px 0 rgba(43, 37, 64, 0.25);
}

.bs__header {
    display: grid;
    grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
    gap: 1.25rem 2rem;
    align-items: end;
    padding-bottom: 1.25rem;
    margin-bottom: 2rem;
    border-bottom: 2px dashed rgba(43, 37, 64, 0.18);
}

.bs__title {
    font-family: var(--font-title);
    font-weight: 700;
    font-size: clamp(1.8rem, 4vw, 2.4rem);
    line-height: 1.1;
}

.bs__lumo {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    margin-top: 0.5rem;
}

.bs__portrait {
    flex: none;
    width: 72px;
    height: 72px;
    margin-left: -8px;
}

.bs__note {
    font-family: var(--font-handwriting);
    font-size: 1.15rem;
    line-height: 1.25;
    color: var(--ink-soft);
}

.bs__grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 14.5rem), 1fr));
    gap: 2.4rem 1.6rem;
    margin: 0;
    padding: 0;
    list-style: none;
}

.bs__cell {
    min-width: 0;
}

.bs__empty {
    margin: 2rem 0;
    text-align: center;
    font-family: var(--font-handwriting);
    font-size: 1.3rem;
    color: var(--ink-soft);
}

.bs__foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    margin-top: 2.25rem;
    padding-top: 1.1rem;
    border-top: 2px dashed rgba(43, 37, 64, 0.18);
}

.bs__hint {
    flex: 1 1 18rem;
    font-family: var(--font-handwriting);
    font-size: 1.12rem;
    color: var(--ink-soft);
}

@media (max-width: 820px) {
    .bs__header {
        grid-template-columns: minmax(0, 1fr);
    }
}

@media (max-width: 560px) {
    .bs__book {
        padding: 8px;
        border-radius: 16px;
    }

    .bs__page {
        padding: 1rem 0.85rem 1.5rem;
    }

    .bs__grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        align-items: start;
        gap: 1.4rem 0.75rem;
    }
}
</style>
