<script setup lang="ts">
// Little index card shown over a lantern on hover/focus: chapter · number,
// title, level type and stars or state. Purely visual (the lantern carries
// the same information in its accessible name).
import { computed } from 'vue';
import GameIcon from '../ui/GameIcon.vue';
import { levelTypeHelp, levelTypeLabel } from '../ui/labels';
import StarMeter from '../ui/StarMeter.vue';
import type { TrailStop } from './mapLayout';

const props = defineProps<{
    stop: TrailStop;
    placement: 'above' | 'below';
    align: 'start' | 'center' | 'end';
    /** Gap in px between the anchor point and the card. */
    offset: number;
}>();

const tilt = computed(() => (props.stop.index % 2 === 0 ? -1 : 1.2));
</script>

<template>
    <div
        class="lt"
        :class="[`lt--${placement}`, `lt--${align}`]"
        :style="{ '--lt-offset': `${offset}px`, '--lt-tilt': `${tilt}deg` }"
        aria-hidden="true"
    >
        <div class="lt__card">
            <span class="lt__clip" />
            <p class="lt__kicker">
                {{ stop.chapterTitle }} · {{ stop.position }}
            </p>
            <p class="lt__title">{{ stop.title }}</p>
            <p class="lt__type">
                <span class="lt__chip" :class="`lt__chip--${stop.type}`">
                    {{ levelTypeLabel[stop.type] }}
                </span>
                <span class="lt__help">{{ levelTypeHelp[stop.type] }}</span>
            </p>
            <div class="lt__foot">
                <template v-if="stop.status === 'solved'">
                    <StarMeter :value="stop.stars" :size="20" />
                    <span>{{
                        stop.stars < 3 ? '¿Vuelves a por más?' : '¡Perfecto!'
                    }}</span>
                </template>
                <template v-else-if="stop.status === 'available'">
                    <GameIcon name="lantern" :size="20" />
                    <span>¡Este encargo te espera!</span>
                </template>
                <template v-else>
                    <GameIcon name="lock" :size="20" />
                    <span>Se abre al terminar el anterior</span>
                </template>
            </div>
        </div>
    </div>
</template>

<style scoped>
.lt {
    position: absolute;
    z-index: 20;
    width: 15.5rem;
    max-width: 70vw;
    pointer-events: none;
    animation: lt-in 160ms ease-out both;
}

.lt--above {
    bottom: var(--lt-offset);
}

.lt--below {
    top: var(--lt-offset);
}

.lt--center {
    left: -7.75rem;
}

.lt--start {
    left: -1.5rem;
}

.lt--end {
    right: -1.5rem;
}

.lt__card {
    position: relative;
    padding: 0.85rem 0.9rem 0.7rem;
    border: 2.5px solid var(--ink);
    border-radius: 12px;
    background-color: #fffaf0;
    background-image:
        linear-gradient(var(--grid) 1px, transparent 1px),
        linear-gradient(90deg, var(--grid) 1px, transparent 1px);
    background-size: 18px 18px;
    box-shadow:
        0 4px 0 var(--ink),
        0 16px 26px -14px rgba(20, 10, 45, 0.7);
    transform: rotate(var(--lt-tilt));
    color: var(--ink);
    text-align: left;
}

/* Paper clip holding the card. */
.lt__clip {
    position: absolute;
    top: -12px;
    right: 18px;
    width: 12px;
    height: 28px;
    border: 2.5px solid #7d7396;
    border-radius: 8px;
    background: transparent;
    transform: rotate(8deg);
}

.lt__kicker {
    font-family: var(--font-handwriting);
    font-size: 0.98rem;
    line-height: 1.1;
    color: var(--ink-soft);
}

.lt__title {
    margin-top: 0.1rem;
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 1.12rem;
    line-height: 1.2;
}

.lt__type {
    display: flex;
    align-items: baseline;
    gap: 0.4rem;
    margin-top: 0.35rem;
    font-size: 0.82rem;
    line-height: 1.3;
    color: var(--ink-soft);
}

.lt__chip {
    flex: none;
    padding: 0 0.45rem;
    border: 2px solid var(--ink);
    border-radius: 999px;
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 0.78rem;
    color: var(--ink);
    background: var(--sky-btn);
}

.lt__chip--predict {
    background: #e7dcfa;
}

.lt__chip--debug {
    background: #ffd9c9;
}

.lt__foot {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    margin-top: 0.55rem;
    padding-top: 0.45rem;
    border-top: 2px dashed rgba(43, 37, 64, 0.2);
    font-family: var(--font-handwriting);
    font-size: 1rem;
    line-height: 1.1;
}

@keyframes lt-in {
    from {
        opacity: 0;
        transform: translateY(4px);
    }
    to {
        opacity: 1;
        transform: none;
    }
}

@keyframes lt-fade {
    from {
        opacity: 0;
    }
    to {
        opacity: 1;
    }
}

@media (prefers-reduced-motion: reduce) {
    .lt {
        animation-name: lt-fade;
    }
}
</style>
