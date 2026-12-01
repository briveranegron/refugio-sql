<script setup lang="ts">
import { Head, Link } from '@inertiajs/vue3';
import { Eye, Footprints, Sparkles } from '@lucide/vue';
import gsap from 'gsap';
import { onBeforeUnmount, onMounted, ref } from 'vue';
import CharacterStage from '@/game/stage/CharacterStage.vue';
import { prefersReducedMotion } from '@/game/ui/motion';
import RefugioMark from '@/game/ui/RefugioMark.vue';
import { mapUrl } from '@/game/ui/urls';
import { login, register } from '@/routes';

const root = ref<HTMLElement | null>(null);
let ctx: gsap.Context | null = null;

const creatures = [
    { slug: 'musgolin', name: 'Musgolín', place: 'left-[4%] bottom-[6%]' },
    { slug: 'chispurra', name: 'Chispurra', place: 'right-[6%] bottom-[10%]' },
    { slug: 'gotalina', name: 'Gotalina', place: 'right-[24%] bottom-[2%]' },
    { slug: 'cantillo', name: 'Cantillo', place: 'left-[24%] bottom-[0%]' },
];

const features = [
    {
        icon: Eye,
        title: 'El bestiario es tu base de datos',
        text: 'Cada criatura tiene su ficha. Con SQL la buscas, la filtras y la ordenas.',
    },
    {
        icon: Footprints,
        title: 'Sigue las huellas',
        text: 'Niveles cortos, con pistas graduales y estrellas. Sin prisas.',
    },
    {
        icon: Sparkles,
        title: 'Mira tu consulta por dentro',
        text: 'Ve cómo FROM, WHERE y SELECT transforman las filas, paso a paso.',
    },
];

onMounted(() => {
    if (!root.value || prefersReducedMotion()) {
        return;
    }

    ctx = gsap.context(() => {
        gsap.from('[data-hero]', {
            y: 24,
            autoAlpha: 0,
            duration: 0.7,
            ease: 'power2.out',
            stagger: 0.12,
        });
        gsap.from('[data-creature]', {
            y: 60,
            autoAlpha: 0,
            duration: 0.8,
            ease: 'back.out(1.6)',
            stagger: 0.15,
            delay: 0.3,
        });
        gsap.to('[data-float]', {
            y: -10,
            duration: 2.4,
            ease: 'sine.inOut',
            repeat: -1,
            yoyo: true,
            stagger: { each: 0.6, from: 'random' },
        });
    }, root.value);
});

onBeforeUnmount(() => ctx?.revert());
</script>

<template>
    <Head title="Aprende SQL cuidando criaturas" />

    <div ref="root" class="rf-game flex min-h-dvh flex-col">
        <header
            class="mx-auto flex w-full max-w-6xl items-center gap-3 px-4 py-4 sm:px-6"
        >
            <span
                class="flex items-center gap-2 font-display text-xl font-bold"
            >
                <RefugioMark :size="34" />
                Refugio SQL
            </span>
            <nav class="ml-auto flex items-center gap-2" aria-label="Cuenta">
                <template v-if="$page.props.auth.user">
                    <Link :href="mapUrl" class="rf-btn rf-btn-ghost text-sm">
                        Mi refugio
                    </Link>
                </template>
                <template v-else>
                    <Link :href="login()" class="rf-btn rf-btn-ghost text-sm">
                        Entrar
                    </Link>
                    <Link :href="register()" class="rf-btn text-sm">
                        Crear cuenta
                    </Link>
                </template>
            </nav>
        </header>

        <main class="flex flex-1 flex-col">
            <section
                class="relative isolate mx-auto grid w-full max-w-6xl items-center gap-8 px-4 pt-6 pb-10 sm:px-6 lg:grid-cols-2 lg:pt-12"
                aria-labelledby="hero-title"
            >
                <div class="flex flex-col items-start gap-5">
                    <p
                        data-hero
                        class="rounded-full bg-rf-lantern-soft px-3 py-1 text-sm font-semibold"
                    >
                        Un juego para aprender SQL desde cero
                    </p>
                    <h1
                        id="hero-title"
                        data-hero
                        class="rf-title text-5xl sm:text-6xl"
                    >
                        Refugio SQL
                    </h1>
                    <p data-hero class="max-w-prose text-lg text-rf-ink-soft">
                        En el Valle Bruma hay un refugio de criaturas
                        fantásticas que necesita una nueva persona cuidadora.
                        Lumo, la polilla-farol, te enseñará a consultar el
                        bestiario con SQL: una pregunta cada vez.
                    </p>
                    <div data-hero class="flex flex-wrap items-center gap-3">
                        <Link
                            :href="mapUrl"
                            class="rf-btn rf-btn-primary px-6 text-lg"
                        >
                            Entrar al refugio
                        </Link>
                        <span class="text-sm text-rf-ink-soft">
                            Sin registro. Crea una cuenta si quieres guardar tu
                            progreso.
                        </span>
                    </div>
                </div>

                <div
                    class="relative mx-auto aspect-[5/4] w-full max-w-xl overflow-hidden rounded-[2rem] border-2 border-rf-line bg-gradient-to-b from-rf-sky-soft to-rf-moss-soft"
                    aria-hidden="true"
                >
                    <!-- soft valley hills (decorative) -->
                    <svg
                        viewBox="0 0 500 400"
                        preserveAspectRatio="none"
                        class="absolute inset-0 size-full"
                    >
                        <circle
                            cx="400"
                            cy="80"
                            r="34"
                            class="fill-rf-lantern/60"
                        />
                        <path
                            d="M0 260 C 90 210 170 230 250 250 S 420 210 500 240 V400 H0z"
                            class="fill-rf-moss/25"
                        />
                        <path
                            d="M0 310 C 120 280 220 300 300 320 S 440 300 500 310 V400 H0z"
                            class="fill-rf-moss/40"
                        />
                    </svg>
                    <div
                        data-creature
                        class="absolute top-[8%] left-1/2 w-[34%] -translate-x-1/2"
                    >
                        <div data-float>
                            <CharacterStage
                                character="lumo"
                                :size="170"
                                fluid
                                :listen="false"
                            />
                        </div>
                    </div>
                    <div
                        v-for="creature in creatures"
                        :key="creature.slug"
                        data-creature
                        class="absolute w-[24%]"
                        :class="creature.place"
                    >
                        <CharacterStage
                            :character="creature.slug"
                            :size="120"
                            fluid
                            :listen="false"
                        />
                    </div>
                </div>
            </section>

            <section
                class="mx-auto grid w-full max-w-6xl gap-4 px-4 pb-14 sm:px-6 md:grid-cols-3"
                aria-label="Cómo se juega"
            >
                <article
                    v-for="feature in features"
                    :key="feature.title"
                    class="rf-card flex flex-col gap-2 p-5"
                >
                    <component
                        :is="feature.icon"
                        class="size-7 text-rf-plum"
                        aria-hidden="true"
                    />
                    <h2 class="font-display text-xl font-semibold">
                        {{ feature.title }}
                    </h2>
                    <p class="text-rf-ink-soft">{{ feature.text }}</p>
                </article>
            </section>
        </main>

        <footer class="py-6 text-center text-xs text-rf-ink-soft">
            Refugio SQL · criaturas y mundo originales
        </footer>
    </div>
</template>
