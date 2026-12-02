<script setup lang="ts">
// Game cover: the valley at dusk, the logo, Lumo fluttering around it and a
// few dragonlings peeking out of the bushes. GameLayout ('cover' variant)
// floats the sound / sign-in buttons on top.
import { Head, Link } from '@inertiajs/vue3';
import { useMediaQuery } from '@vueuse/core';
import { gsap } from 'gsap';
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useReduced } from '@/game/effects/motion';
import { readContinue } from '@/game/map/continueStore';
import type { ContinueBookmark } from '@/game/map/continueStore';
import PeekingDragon from '@/game/map/home/PeekingDragon.vue';
import ValleyCover from '@/game/map/home/ValleyCover.vue';
import WavyTitle from '@/game/map/home/WavyTitle.vue';
import DragonSprite from '@/game/stage/DragonSprite.vue';
import Fireflies from '@/game/stage/Fireflies.vue';
import ChunkyButton from '@/game/ui/ChunkyButton.vue';
import { levelUrl, mapUrl } from '@/game/ui/urls';
import WashiTape from '@/game/ui/WashiTape.vue';

defineOptions({ inheritAttrs: false });

const reduced = useReduced();
const narrow = useMediaQuery('(max-width: 640px)');

const bookmark = ref<ContinueBookmark | null>(null);

const resume = computed(() => {
    const b = bookmark.value;

    if (!b || b.solved === 0) {
        return null;
    }

    if (b.slug === null) {
        return b.solved >= b.total
            ? {
                  label: 'Volver al valle',
                  href: mapUrl,
                  line: `Has encendido los ${b.total} farolillos del valle.`,
              }
            : {
                  label: 'Continuar',
                  href: mapUrl,
                  line: `${b.solved} de ${b.total} encargos resueltos`,
              };
    }

    const where =
        b.chapterTitle && b.position !== null
            ? `${b.chapterTitle} · ${b.position}`
            : 'Siguiente encargo';

    return {
        label: 'Continuar',
        href: levelUrl(b.slug),
        line: b.title ? `${where} — ${b.title}` : where,
    };
});

const peekers = computed(() => {
    const all = [
        { slug: 'brasilla', place: 'left: 4%', delay: 0.9, flip: true },
        { slug: 'musgario', place: 'left: 21%', delay: 1.15, flip: true },
        { slug: 'marejo', place: 'right: 20%', delay: 1.4, flip: false },
        { slug: 'vilano', place: 'right: 3%', delay: 1.65, flip: false },
    ];

    return narrow.value ? [all[0], all[3]] : all;
});
const peekSize = computed(() => (narrow.value ? 112 : 150));

// ---------- Lumo flutters around the logo ----------

const flightArea = ref<HTMLElement | null>(null);
const lumo = ref<HTMLElement | null>(null);
const lumoFlip = ref(true);
let ctx: gsap.Context | null = null;

onMounted(() => {
    bookmark.value = readContinue();

    const area = flightArea.value;
    const moth = lumo.value;

    if (!area || !moth) {
        return;
    }

    ctx = gsap.context(() => {
        gsap.from('[data-intro]', {
            autoAlpha: 0,
            y: reduced.value ? 0 : 26,
            duration: 0.7,
            ease: 'power2.out',
            stagger: 0.18,
        });

        if (reduced.value) {
            return;
        }

        const span = () =>
            Math.max(40, area.clientWidth / 2 - (narrow.value ? 72 : 64));

        gsap.fromTo(
            moth,
            { x: () => -span() - 160, autoAlpha: 0 },
            {
                x: () => -span(),
                autoAlpha: 1,
                duration: 1.2,
                ease: 'power2.out',
                delay: 0.4,
                onComplete: () => {
                    // Back and forth over the title (Lumo looks where it flies).
                    gsap.to(moth, {
                        x: () => span(),
                        duration: 7.5,
                        ease: 'sine.inOut',
                        repeat: -1,
                        yoyo: true,
                        onStart: () => (lumoFlip.value = true),
                        onRepeat: () => (lumoFlip.value = !lumoFlip.value),
                    });
                },
            },
        );
        // Phone: a short bob, so Lumo stays below the top bar (72 px).
        gsap.to(moth, {
            y: () => (narrow.value ? -10 : -34),
            duration: 1.9,
            ease: 'sine.inOut',
            repeat: -1,
            yoyo: true,
        });
        gsap.to(moth, {
            rotation: 6,
            duration: 2.7,
            ease: 'sine.inOut',
            repeat: -1,
            yoyo: true,
        });
    });
});

onBeforeUnmount(() => ctx?.revert());
</script>

<template>
    <Head title="Aprende SQL cuidando dragoncitos" />

    <div class="wc">
        <ValleyCover />
        <Fireflies :count="narrow ? 12 : 22" :top="38" :bottom="92" />

        <div class="wc__content">
            <div ref="flightArea" class="wc__brand">
                <div
                    ref="lumo"
                    class="wc__lumo"
                    :class="{ 'wc__lumo--still': reduced }"
                    aria-hidden="true"
                >
                    <DragonSprite
                        slug="lumo"
                        :size="narrow ? 84 : 112"
                        :flip="!reduced && lumoFlip"
                        :flying="!reduced"
                        label=""
                    />
                </div>

                <div data-intro>
                    <WavyTitle text="Refugio SQL" />
                </div>

                <div data-intro class="wc__note">
                    <WashiTape
                        class="wc__tape wc__tape--l"
                        color="mint"
                        :angle="-28"
                        :width="58"
                    />
                    <WashiTape
                        class="wc__tape wc__tape--r"
                        color="rose"
                        :angle="24"
                        :width="58"
                    />
                    <p class="wc__subtitle">
                        un refugio de dragoncitos que se cuida con SQL
                    </p>
                </div>
            </div>

            <div data-intro class="wc__cta">
                <ChunkyButton
                    size="lg"
                    :href="resume?.href ?? mapUrl"
                    :icon="resume ? undefined : 'lantern'"
                    :icon-right="resume ? 'arrow-right' : undefined"
                >
                    {{ resume?.label ?? 'Entrar al refugio' }}
                </ChunkyButton>
                <p v-if="resume" class="wc__resume">
                    {{ resume.line }}
                </p>
                <p class="wc__fine">
                    Aprende SQL desde cero · sin registro
                    <template v-if="resume">
                        ·
                        <Link :href="mapUrl" class="wc__maplink"
                            >ver el mapa</Link
                        >
                    </template>
                </p>
            </div>

            <p class="wc__credits">
                Creado con cariño por <strong>AngelinS</strong> y
                <strong>BryanR</strong>
            </p>
        </div>

        <div class="wc__peekers" aria-hidden="true">
            <PeekingDragon
                v-for="peeker in peekers"
                :key="peeker.slug"
                class="wc__peeker"
                :style="peeker.place"
                :slug="peeker.slug"
                :size="peekSize"
                :delay="peeker.delay"
                :flip="peeker.flip"
            />
        </div>
    </div>
</template>

<style scoped>
.wc {
    --peek-h: 118px;

    position: relative;
    isolation: isolate;
    min-height: 100dvh;
    overflow: hidden;
}

.wc__content {
    position: relative;
    z-index: 2;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: flex-start;
    gap: clamp(1.75rem, 4.5vh, 2.75rem);
    min-height: 100dvh;
    padding: max(92px, 12vh) 16px calc(var(--peek-h) + 12px);
    pointer-events: none;
}

.wc__brand {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1.1rem;
    width: min(100%, 46rem);
}

.wc__lumo {
    position: absolute;
    left: 50%;
    top: -70px;
    margin-left: -56px;
    z-index: 3;
    will-change: transform;
}

.wc__lumo--still {
    top: -84px;
    margin-left: 0;
    left: auto;
    right: 4%;
}

.wc__note {
    position: relative;
    /* The washi strips stick out ~22 px: they stay inside the 16 px gutter. */
    max-width: calc(100% - 48px);
    padding: 0.55rem 1.4rem 0.6rem;
    border: 2.5px solid var(--ink);
    border-radius: 6px 14px 8px 12px;
    background-color: var(--paper);
    background-image:
        linear-gradient(var(--grid) 1px, transparent 1px),
        linear-gradient(90deg, var(--grid) 1px, transparent 1px);
    background-size: 18px 18px;
    box-shadow:
        0 4px 0 var(--ink),
        0 18px 30px -16px rgba(20, 10, 45, 0.8);
    transform: rotate(-1.6deg);
}

.wc__tape {
    position: absolute;
    top: -10px;
}

.wc__tape--l {
    left: -22px;
}

.wc__tape--r {
    right: -22px;
}

.wc__subtitle {
    font-family: var(--font-handwriting);
    font-size: clamp(1.2rem, 3.4vw, 1.65rem);
    line-height: 1.2;
    text-align: center;
    color: var(--ink);
}

.wc__cta {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.6rem;
    pointer-events: auto;
}

.wc__resume {
    max-width: 22rem;
    padding: 0.15rem 0.75rem 0.25rem;
    border: 2px solid var(--ink);
    border-radius: 10px;
    background: var(--paper);
    box-shadow: 0 3px 0 var(--ink);
    font-family: var(--font-handwriting);
    font-size: 1.1rem;
    line-height: 1.2;
    text-align: center;
    transform: rotate(1deg);
}

.wc__fine {
    font-family: var(--font-title);
    font-weight: 500;
    font-size: 0.92rem;
    color: var(--paper);
    text-align: center;
    text-shadow:
        0 2px 0 rgba(43, 37, 64, 0.85),
        0 0 10px rgba(43, 37, 64, 0.6);
}

/* Pushed to the bottom of the column, just above the peeking dragons. */
.wc__credits {
    margin-top: auto;
    padding: 0.2rem 0.85rem 0.3rem;
    border: 2px solid var(--ink);
    border-radius: 10px;
    background: var(--paper);
    box-shadow: 0 3px 0 var(--ink);
    font-family: var(--font-handwriting);
    font-size: 1.05rem;
    line-height: 1.2;
    text-align: center;
    color: var(--ink);
    transform: rotate(-0.8deg);
    pointer-events: auto;
}

.wc__credits strong {
    font-family: var(--font-title);
    font-weight: 700;
    color: var(--lantern-deep);
}

.wc__maplink {
    color: var(--lantern);
    text-decoration: underline;
    text-underline-offset: 3px;
}

.wc__peekers {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 1;
    height: var(--peek-h);
}

.wc__peeker {
    position: absolute;
    bottom: 0;
}

@media (max-width: 640px) {
    .wc {
        --peek-h: 88px;
    }

    /* Lumo flies in its own lane above the logo (below the top bar, never
       behind its buttons): the letters of "Refugio" are never covered. */
    .wc__content {
        padding-top: 80px;
    }

    .wc__brand {
        padding-top: 88px;
    }

    .wc__lumo {
        top: 0;
        margin-left: -42px;
    }

    .wc__lumo--still {
        top: 0;
        margin-left: 0;
    }

    .wc__note {
        padding: 0.45rem 0.9rem 0.5rem;
    }
}
</style>
