<script setup lang="ts">
// A dragonling peeking out from behind a bush at the bottom of the cover.
// Pops up with a bouncy, staggered entrance, then ducks now and then.
// Pointing at it (or clicking) makes it wave back.
import { gsap } from 'gsap';
import { computed, onBeforeUnmount, onMounted, ref, useId } from 'vue';
import { useReduced } from '../../effects/motion';
import DragonSprite from '../../stage/DragonSprite.vue';

const props = withDefaults(
    defineProps<{
        slug: string;
        size?: number;
        /** Entrance delay in seconds. */
        delay?: number;
        flip?: boolean;
    }>(),
    { size: 140, delay: 0, flip: false },
);

const reduced = useReduced();
const body = ref<HTMLElement | null>(null);
const sprite = ref<InstanceType<typeof DragonSprite> | null>(null);
const gradId = `peek-bush-${useId()}`;

const boxStyle = computed(() => ({
    width: `${props.size}px`,
    height: `${Math.round(props.size * 0.78)}px`,
}));

let ctx: gsap.Context | null = null;
let lastPoke = 0;

function wave(): void {
    const now = Date.now();

    if (now - lastPoke < 1200) {
        return;
    }

    lastPoke = now;
    sprite.value?.fire('poke');
}

onMounted(() => {
    const el = body.value;

    if (!el) {
        return;
    }

    ctx = gsap.context(() => {
        if (reduced.value) {
            gsap.from(el, {
                autoAlpha: 0,
                duration: 0.6,
                delay: props.delay,
            });

            return;
        }

        const hidden = props.size * 0.8;

        const rest = 5 + ((props.delay * 7) % 1) * 5;

        gsap.fromTo(
            el,
            { y: hidden },
            {
                y: 0,
                duration: 0.85,
                ease: 'back.out(2.1)',
                delay: props.delay,
            },
        );

        // Now and then: duck behind the bush, then pop back up.
        gsap.timeline({
            repeat: -1,
            repeatDelay: rest,
            delay: props.delay + 0.85 + rest,
        })
            .to(el, { y: props.size * 0.24, duration: 0.3, ease: 'power2.in' })
            .to(el, { y: 0, duration: 0.55, ease: 'back.out(2.4)' }, '+=0.7');
    }, el);
});

onBeforeUnmount(() => ctx?.revert());
</script>

<template>
    <div class="pk" :style="boxStyle" @pointerenter="wave">
        <div ref="body" class="pk__body">
            <DragonSprite
                ref="sprite"
                :slug="slug"
                :size="size"
                :flip="flip"
                label=""
            />
        </div>
        <svg
            class="pk__bush"
            viewBox="0 0 220 70"
            preserveAspectRatio="none"
            aria-hidden="true"
            focusable="false"
        >
            <defs>
                <linearGradient :id="gradId" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stop-color="#86b866" />
                    <stop offset=".5" stop-color="#5f914e" />
                    <stop offset="1" stop-color="#3f6a45" />
                </linearGradient>
            </defs>
            <path
                d="M2 74C2 56 8 42 22 40C24 28 36 20 50 24C56 14 72 12 82 20C92 10 112 10 120 20C130 12 148 14 154 24C168 20 182 28 184 40C200 40 216 52 218 74Z"
                :fill="`url(#${gradId})`"
                stroke="#2b2540"
                stroke-width="3"
                stroke-linejoin="round"
            />
            <path
                d="M28 46q2-8 10-10M86 26q6-6 14-5M158 30q8 0 12 6"
                fill="none"
                stroke="#b2dc84"
                stroke-width="3"
                stroke-linecap="round"
                opacity=".75"
            />
            <path
                d="M44 58q2-6 0-10M120 52q3-5 1-10M176 60q2-5 0-9"
                fill="none"
                stroke="#2f5a3e"
                stroke-width="2"
                stroke-linecap="round"
                opacity=".7"
            />
        </svg>
    </div>
</template>

<style scoped>
.pk {
    position: relative;
    /* Only the bottom edge clips: wings, jumps and the name stay visible. */
    clip-path: inset(-80% -60% 0 -60%);
}

.pk__body {
    position: absolute;
    left: 0;
    right: 0;
    top: 0;
    display: flex;
    justify-content: center;
    will-change: transform;
}

.pk__bush {
    position: absolute;
    left: -18%;
    right: -18%;
    bottom: -2px;
    width: 136%;
    height: 46%;
    pointer-events: none;
}
</style>
