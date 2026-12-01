<script setup lang="ts">
// v1 name kept for older callers: delegates to the v2 StarMeter.
import StarMeter from './StarMeter.vue';

withDefaults(
    defineProps<{
        stars: number;
        max?: number;
        size?: number;
        animate?: boolean;
    }>(),
    { max: 3, size: 20, animate: false },
);
</script>

<template>
    <StarMeter :value="stars" :max="max" :size="size" :animate="animate" />
</template>
