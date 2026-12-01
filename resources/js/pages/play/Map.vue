<script setup lang="ts">
import { Head, Link } from '@inertiajs/vue3';
import gsap from 'gsap';
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import CharacterStage from '@/game/stage/CharacterStage.vue';
import type { MapLevel, MapProps } from '@/game/types';
import ChapterZone from '@/game/ui/map/ChapterZone.vue';
import { prefersReducedMotion } from '@/game/ui/motion';
import { levelUrl } from '@/game/ui/urls';
import { register } from '@/routes';

const props = defineProps<MapProps>();

const root = ref<HTMLElement | null>(null);
let ctx: gsap.Context | null = null;

const chapters = computed(() =>
    [...props.chapters]
        .sort((a, b) => a.position - b.position)
        .map((chapter) => ({
            ...chapter,
            levels: [...chapter.levels].sort((a, b) => a.position - b.position),
        })),
);

const nextLevel = computed<MapLevel | null>(
    () =>
        chapters.value
            .flatMap((chapter) => chapter.levels)
            .find((level) => level.status === 'available') ?? null,
);

const progress = computed(() =>
    props.player.totalLevels > 0
        ? Math.round((props.player.solved / props.player.totalLevels) * 100)
        : 0,
);

const greeting = computed(() => {
    if (props.player.solved === 0) {
        return 'Te damos la bienvenida al refugio. Las criaturas guardan sus fichas en una base de datos: sigue las huellas brillantes y aprende a consultarla.';
    }

    if (!nextLevel.value) {
        return '¡Has recorrido todas las huellas del refugio! Puedes volver a cualquier nivel para mejorar tus estrellas.';
    }

    return `¡Buen trabajo! La siguiente huella te espera: «${nextLevel.value.title}».`;
});

onMounted(() => {
    if (!root.value) {
        return;
    }

    const reduced = prefersReducedMotion();

    ctx = gsap.context(() => {
        if (!reduced) {
            gsap.from('[data-zone]', {
                y: 40,
                autoAlpha: 0,
                duration: 0.6,
                ease: 'power2.out',
                stagger: 0.12,
            });
            gsap.from('[data-footprint]', {
                scale: 0.4,
                autoAlpha: 0,
                duration: 0.45,
                ease: 'back.out(2)',
                stagger: 0.035,
                delay: 0.25,
            });
            gsap.to('[data-glow]', {
                scale: 1.25,
                opacity: 0.35,
                duration: 1.1,
                ease: 'sine.inOut',
                repeat: -1,
                yoyo: true,
            });
        }
    }, root.value);

    const next = root.value.querySelector<HTMLElement>('[data-next]');
    const rect = next?.getBoundingClientRect();

    if (next && rect && rect.top > window.innerHeight) {
        next.scrollIntoView({
            block: 'center',
            behavior: reduced ? 'auto' : 'smooth',
        });
    }
});

onBeforeUnmount(() => ctx?.revert());
</script>

<template>
    <Head title="Mapa del refugio" />

    <div ref="root" class="relative isolate overflow-hidden">
        <div
            class="absolute inset-0 -z-10 bg-cover bg-top opacity-90 dark:opacity-50"
            :style="{ backgroundImage: 'url(/escenas/map.svg)' }"
            aria-hidden="true"
        />
        <div
            class="absolute inset-0 -z-10 bg-gradient-to-b from-rf-bg/30 via-rf-bg/10 to-rf-bg/60"
            aria-hidden="true"
        />

        <div
            class="mx-auto flex max-w-5xl flex-col gap-8 px-4 py-6 sm:px-6 sm:py-10"
        >
            <section
                class="rf-card flex flex-col items-center gap-4 p-4 sm:flex-row sm:items-end sm:p-6"
                aria-labelledby="map-title"
            >
                <div class="w-28 shrink-0 sm:w-32">
                    <CharacterStage
                        character="lumo"
                        :size="128"
                        fluid
                        :listen="false"
                    />
                </div>
                <div class="flex w-full flex-col gap-3">
                    <h1 id="map-title" class="rf-title text-3xl sm:text-4xl">
                        El Refugio del Valle Bruma
                    </h1>
                    <p
                        class="relative rounded-2xl bg-rf-lantern-soft px-4 py-3 text-base"
                    >
                        <span class="font-semibold">Lumo:</span>
                        {{ greeting }}
                    </p>
                    <div class="flex flex-wrap items-center gap-3">
                        <div class="min-w-48 flex-1">
                            <div
                                class="h-3 overflow-hidden rounded-full border-2 border-rf-ink bg-rf-surface-2"
                                role="progressbar"
                                :aria-valuenow="player.solved"
                                aria-valuemin="0"
                                :aria-valuemax="player.totalLevels"
                                :aria-label="`Progreso: ${player.solved} de ${player.totalLevels} niveles`"
                            >
                                <div
                                    class="h-full bg-rf-moss transition-[width] duration-700"
                                    :style="{ width: `${progress}%` }"
                                />
                            </div>
                            <p class="mt-1 text-xs text-rf-ink-soft">
                                {{ player.solved }} de {{ player.totalLevels }}
                                niveles resueltos
                            </p>
                        </div>
                        <Link
                            v-if="nextLevel"
                            :href="levelUrl(nextLevel.slug)"
                            class="rf-btn rf-btn-primary"
                        >
                            {{ player.solved === 0 ? 'Empezar' : 'Continuar' }}
                        </Link>
                    </div>
                    <p v-if="player.isGuest" class="text-xs text-rf-ink-soft">
                        Juegas como invitado: tu progreso se guarda en este
                        navegador.
                        <Link
                            :href="register()"
                            class="font-semibold text-rf-sky underline underline-offset-2"
                        >
                            Crea una cuenta
                        </Link>
                        para no perderlo.
                    </p>
                </div>
            </section>

            <div class="relative flex flex-col gap-10">
                <div
                    class="pointer-events-none absolute inset-y-6 left-1/2 hidden w-0 border-l-4 border-dotted border-rf-ink/20 md:block"
                    aria-hidden="true"
                />
                <ChapterZone
                    v-for="(chapter, i) in chapters"
                    :key="chapter.slug"
                    :chapter="chapter"
                    :next-slug="nextLevel?.slug ?? null"
                    :side="i % 2 === 0 ? 'left' : 'right'"
                />
                <p
                    v-if="chapters.length === 0"
                    class="rf-card p-6 text-center text-rf-ink-soft"
                >
                    Todavía no hay zonas abiertas en el refugio.
                </p>
            </div>
        </div>
    </div>
</template>
