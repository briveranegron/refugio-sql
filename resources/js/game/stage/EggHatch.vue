<script setup lang="ts">
import { gsap } from 'gsap';
import { computed, inject, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { characterName, eggSrc, isSafeSlug } from '../characters/catalog';
import type { CharacterTrigger } from '../characters/SvgGsapDriver';
import { loadDecorativeSvg } from '../characters/svgLoader';
import { burst } from '../effects/burst';
import { useReduced } from '../effects/motion';
import { hatchBurst, overlayHost, PARTICLE_HOST } from '../effects/particles';
import { sfx } from '../effects/sound';
import { useSceneActive } from '../effects/useSceneActive';
import type { CharacterState } from '../types';
import DragonSprite from './DragonSprite.vue';

/**
 * An egg of the species (public/dragones/huevos/{slug}.svg) that wobbles,
 * cracks along its zigzag (egg-top / egg-bottom) and opens to show the dragon.
 */
const props = withDefaults(
    defineProps<{
        slug: string;
        size?: number;
        /** Hatch by itself once it is on screen. */
        autoplay?: boolean;
        /** Seconds to wait before hatching (autoplay). */
        delay?: number;
        /** Balloon with the dragon's name after hatching. */
        name?: string;
    }>(),
    { size: 160, autoplay: true, delay: 0.4, name: undefined },
);

const emit = defineEmits<{ hatched: [] }>();

type SpriteHandle = {
    fire: (trigger: CharacterTrigger) => void;
};

const root = ref<HTMLElement | null>(null);
const eggHost = ref<HTMLElement | null>(null);
const dragonWrap = ref<HTMLElement | null>(null);
const glow = ref<HTMLElement | null>(null);
const fx = ref<HTMLElement | null>(null);
const sprite = ref<SpriteHandle | null>(null);

const reduced = useReduced();
const active = useSceneActive(root);
const particles = inject(PARTICLE_HOST, null) ?? overlayHost;
const hatched = ref(false);
const eggReady = ref(false);
const state = ref<CharacterState>('idle');
const label = computed(() =>
    hatched.value
        ? `${props.name ?? characterName(props.slug)} acaba de nacer`
        : `Huevo de ${characterName(props.slug)}`,
);

let parts: {
    top: Element | null;
    bottom: Element | null;
    crack: Element | null;
} = {
    top: null,
    bottom: null,
    crack: null,
};
let timeline: gsap.core.Timeline | null = null;
let idleWobble: gsap.core.Tween | null = null;
let autoCall: gsap.core.Tween | null = null;
let restCall: gsap.core.Tween | null = null;
let running = false;

async function loadEgg(): Promise<void> {
    eggReady.value = false;
    parts = { top: null, bottom: null, crack: null };

    if (!eggHost.value || !isSafeSlug(props.slug)) {
        return;
    }

    try {
        const svg = await loadDecorativeSvg(eggSrc(props.slug));

        if (!eggHost.value) {
            return;
        }

        eggHost.value.replaceChildren(svg);
        parts = {
            top: svg.querySelector('.egg-top'),
            bottom: svg.querySelector('.egg-bottom'),
            crack: svg.querySelector('.egg-crack'),
        };

        if (parts.crack) {
            gsap.set(parts.crack, { opacity: 0 });
        }

        eggReady.value = true;
    } catch {
        // No egg art: the dragon simply appears with a sparkle.
        eggHost.value?.replaceChildren();
    }
}

function startIdleWobble(): void {
    idleWobble?.kill();

    if (reduced.value || !eggHost.value || hatched.value) {
        return;
    }

    // A gentle rock while it waits.
    idleWobble = gsap.fromTo(
        eggHost.value,
        { rotation: -2 },
        {
            rotation: 2,
            transformOrigin: '50% 92%',
            duration: 1.2,
            ease: 'sine.inOut',
            yoyo: true,
            repeat: -1,
        },
    );
}

function seamBurst(
    kind: 'sparkles' | 'stars',
    count: number,
    spread: number,
): void {
    if (!fx.value) {
        return;
    }

    void burst(fx.value, props.size / 2, props.size * 0.5, kind, {
        count,
        spread,
        size: Math.max(12, props.size * 0.1),
        reduced: reduced.value,
    });
}

/** Shell bits, a warm glow, a ring and a flare where the egg opens. */
function hatchGlow(): void {
    const field = particles.field();
    const rect = root.value?.getBoundingClientRect();

    if (!field || !rect || rect.width === 0) {
        return;
    }

    const at = particles.toLocal(
        rect.left + rect.width / 2,
        rect.top + rect.height * 0.55,
    );
    hatchBurst(field, at.x, at.y, props.size);
}

function finish(resolve: () => void): void {
    running = false;
    hatched.value = true;
    state.value = 'happy';
    emit('hatched');
    resolve();
    restCall?.kill();
    restCall = gsap.delayedCall(2.2, () => {
        if (hatched.value) {
            state.value = 'idle';
        }
    });
}

/** Plays the whole hatching. Resolves once the dragon is out. */
function hatch(): Promise<void> {
    if (running || hatched.value || !eggHost.value || !dragonWrap.value) {
        return Promise.resolve();
    }

    running = true;
    autoCall?.kill();
    idleWobble?.kill();
    idleWobble = null;
    timeline?.kill();

    const egg = eggHost.value;
    const dragon = dragonWrap.value;
    const { top, bottom, crack } = parts;

    return new Promise((resolve) => {
        if (reduced.value) {
            sfx('hatch');
            timeline = gsap
                .timeline({ onComplete: () => finish(resolve) })
                .to(egg, { opacity: 0, duration: 0.45 }, 0)
                .to(dragon, { opacity: 1, duration: 0.45 }, 0.1)
                .add(() => seamBurst('sparkles', 6, 50), 0.1);

            return;
        }

        const tl = gsap.timeline({ onComplete: () => finish(resolve) });
        tl.set(egg, { transformOrigin: '50% 92%' });

        // 1. Wobbles, growing stronger.
        [-6, 6, -4, 4, 0].forEach((rotation) =>
            tl.to(egg, { rotation, duration: 0.11, ease: 'sine.inOut' }),
        );
        tl.to({}, { duration: 0.3 });
        [-10, 10, -9, 9, -6, 0].forEach((rotation, i) =>
            tl.to(egg, {
                rotation,
                y: i % 2 ? 0 : -props.size * 0.03,
                duration: 0.08,
                ease: 'sine.inOut',
            }),
        );

        // 2. It cracks along the zigzag.
        tl.add(() => seamBurst('sparkles', 5, props.size * 0.35));

        if (crack) {
            tl.to(crack, { opacity: 1, duration: 0.12 }, '<');
        }

        if (top) {
            tl.to(
                top,
                {
                    y: -3,
                    rotation: -4,
                    transformOrigin: '20% 100%',
                    duration: 0.14,
                    ease: 'power2.out',
                },
                '<',
            );
        }

        tl.to({}, { duration: 0.28 });

        // 3. It opens and the dragon pops out.
        tl.addLabel('open')
            .add(() => sfx('hatch'), 'open')
            .add(hatchGlow, 'open');

        if (top) {
            tl.to(
                top,
                {
                    y: -props.size * 0.55,
                    x: -props.size * 0.12,
                    rotation: -38,
                    opacity: 0,
                    duration: 0.6,
                    ease: 'power2.out',
                },
                'open',
            );
        }

        if (bottom) {
            tl.to(
                bottom,
                {
                    y: props.size * 0.06,
                    scaleY: 0.85,
                    transformOrigin: '50% 100%',
                    opacity: 0,
                    duration: 0.5,
                    ease: 'power1.in',
                },
                'open+=0.12',
            );
        }

        if (!top && !bottom) {
            tl.to(egg, { scale: 1.15, opacity: 0, duration: 0.35 }, 'open');
        }

        tl.fromTo(
            glow.value,
            { opacity: 0, scale: 0.6 },
            { opacity: 1, scale: 1.25, duration: 0.3, ease: 'power2.out' },
            'open',
        )
            .to(glow.value, { opacity: 0.35, scale: 1, duration: 0.8 }, '>')
            .fromTo(
                dragon,
                { opacity: 0, scale: 0.35, y: props.size * 0.12 },
                {
                    opacity: 1,
                    scale: 1,
                    y: 0,
                    transformOrigin: '50% 90%',
                    duration: 0.6,
                    ease: 'back.out(2.2)',
                },
                'open+=0.05',
            )
            .add(() => {
                seamBurst('stars', 7, props.size * 0.6);
                seamBurst('sparkles', 8, props.size * 0.45);
            }, 'open+=0.1')
            .add(() => sprite.value?.fire('correct'), 'open+=0.6');

        timeline = tl;
    });
}

/** Back to a closed egg (for replays). */
function reset(): void {
    timeline?.kill();
    timeline = null;
    running = false;
    hatched.value = false;
    state.value = 'idle';
    const boxes = [eggHost.value, dragonWrap.value, glow.value].filter(
        (el): el is HTMLElement => el !== null,
    );
    gsap.set(boxes, { clearProps: 'opacity,transform' });
    // SVG pieces may carry their own transform attribute: reset, never clear.
    const pieces = [parts.top, parts.bottom].filter(
        (el): el is Element => el !== null,
    );
    gsap.set(pieces, { x: 0, y: 0, rotation: 0, scale: 1, opacity: 1 });

    if (parts.crack) {
        gsap.set(parts.crack, { opacity: 0 });
    }

    startIdleWobble();
}

function scheduleAutoplay(): void {
    autoCall?.kill();
    autoCall = null;

    if (props.autoplay && active.value && !hatched.value && !running) {
        autoCall = gsap.delayedCall(props.delay, () => void hatch());
    }
}

onMounted(async () => {
    await loadEgg();
    startIdleWobble();
    scheduleAutoplay();
});

watch(active, scheduleAutoplay);
watch(reduced, startIdleWobble);
watch(
    () => props.slug,
    async () => {
        reset();
        await loadEgg();
        startIdleWobble();
        scheduleAutoplay();
    },
);

onBeforeUnmount(() => {
    restCall?.kill();
    autoCall?.kill();
    idleWobble?.kill();
    timeline?.kill();
});

defineExpose({ hatch, reset });
</script>

<template>
    <div
        ref="root"
        class="egg-hatch relative inline-block shrink-0 select-none"
        :style="{ width: `${size}px`, height: `${size}px` }"
        role="img"
        :aria-label="label"
    >
        <div ref="glow" class="egg-hatch__glow" aria-hidden="true" />
        <div ref="dragonWrap" class="egg-hatch__dragon absolute inset-0">
            <DragonSprite
                ref="sprite"
                :slug="slug"
                :size="size"
                :state="state"
                :name="hatched ? (name ?? undefined) : undefined"
                :paused="!active"
                label=""
            />
        </div>
        <div
            ref="eggHost"
            class="absolute inset-0"
            :class="{ 'is-missing': !eggReady }"
            aria-hidden="true"
        />
        <div
            ref="fx"
            class="pointer-events-none absolute inset-0 overflow-visible"
            aria-hidden="true"
        />
    </div>
</template>

<style scoped>
.egg-hatch__dragon {
    opacity: 0;
    will-change: transform, opacity;
}

.egg-hatch__glow {
    position: absolute;
    inset: -12%;
    border-radius: 50%;
    background: radial-gradient(
        closest-side,
        rgb(255 243 160 / 0.95),
        rgb(255 198 90 / 0.45) 55%,
        transparent
    );
    opacity: 0;
    pointer-events: none;
    will-change: transform, opacity;
}
</style>
