<script setup lang="ts">
// Inline icon from public/ui/{name}.svg (so it can use currentColor and be
// animated). Shows a built-in fallback of the same style while loading or
// when the file does not exist yet.
import { computed, ref, watch } from 'vue';
import { cachedIcon, fallbackIcon, loadIcon } from './icons';
import { nextIdSuffix, uniquifyMarkupIds } from './svgIds';

const props = withDefaults(
    defineProps<{
        name: string;
        size?: number | string;
        /** Accessible name. Without it the icon is decorative (aria-hidden). */
        label?: string;
    }>(),
    { size: 24, label: undefined },
);

const loaded = ref<string | null | undefined>(cachedIcon(props.name));

watch(
    () => props.name,
    (name) => {
        loaded.value = cachedIcon(name);

        if (loaded.value === undefined) {
            void loadIcon(name).then((markup) => {
                if (name === props.name) {
                    loaded.value = markup;
                }
            });
        }
    },
    { immediate: true },
);

/** Per-instance id suffix: repeated icons (washi gradients) keep their fills. */
const idSuffix = nextIdSuffix('g');

const markup = computed(() => {
    if (loaded.value) {
        return uniquifyMarkupIds(loaded.value, idSuffix);
    }

    const fallback = fallbackIcon(props.name);

    return fallback
        ? `<svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true" focusable="false">${fallback}</svg>`
        : '';
});

const dimension = computed(() =>
    typeof props.size === 'number' ? `${props.size}px` : props.size,
);
</script>

<template>
    <span
        class="rf-icon"
        :style="{ width: dimension, height: dimension }"
        :role="label ? 'img' : undefined"
        :aria-label="label"
        :aria-hidden="label ? undefined : 'true'"
        v-html="markup"
    />
</template>

<style scoped>
.rf-icon {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    line-height: 0;
}

.rf-icon :deep(svg) {
    display: block;
    width: 100%;
    height: 100%;
    overflow: visible;
}
</style>
