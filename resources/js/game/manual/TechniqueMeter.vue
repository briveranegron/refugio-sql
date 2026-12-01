<script setup lang="ts">
// "N de M técnicas": a chunky leaf-green bar that fills on arrival.
import { computed, onMounted, ref, watch } from 'vue';

const props = defineProps<{
    value: number;
    total: number;
}>();

const ratio = computed(() =>
    props.total > 0 ? Math.min(1, Math.max(0, props.value / props.total)) : 0,
);

// Start empty and fill once mounted (CSS transition; instant when reduced).
const shown = ref(0);

onMounted(() => {
    requestAnimationFrame(() => (shown.value = ratio.value));
});

watch(ratio, (value) => (shown.value = value));
</script>

<template>
    <div class="tm">
        <p class="tm__label">
            <strong>{{ value }}</strong> de {{ total }} técnicas
        </p>
        <div
            class="tm__track"
            role="progressbar"
            aria-label="Técnicas aprendidas"
            :aria-valuemin="0"
            :aria-valuemax="total"
            :aria-valuenow="value"
            :aria-valuetext="`${value} de ${total} técnicas aprendidas`"
        >
            <div
                class="tm__fill"
                :style="{ transform: `scaleX(${shown || 0})` }"
            />
            <div class="tm__shine" aria-hidden="true" />
        </div>
    </div>
</template>

<style scoped>
.tm {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    min-width: 0;
}

.tm__label {
    font-family: var(--font-handwriting);
    font-size: 1.2rem;
    line-height: 1.1;
}

.tm__label strong {
    font-family: var(--font-title);
    font-weight: 700;
    font-size: 1.55rem;
}

.tm__track {
    position: relative;
    height: 20px;
    overflow: hidden;
    border: 2.5px solid var(--ink);
    border-radius: 999px;
    background: var(--paper-3);
    box-shadow: 0 3px 0 var(--ink);
}

.tm__fill {
    position: absolute;
    inset: 0;
    transform-origin: left center;
    background-color: var(--leaf);
    background-image: repeating-linear-gradient(
        -45deg,
        rgba(255, 255, 255, 0.3) 0 7px,
        transparent 7px 14px
    );
    transition: transform 1100ms cubic-bezier(0.22, 1, 0.36, 1) 250ms;
}

.tm__shine {
    position: absolute;
    top: 3px;
    left: 8px;
    right: 8px;
    height: 4px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.5);
}

@media (prefers-reduced-motion: reduce) {
    .tm__fill {
        transition: none;
    }
}
</style>
