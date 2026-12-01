import { usePreferredReducedMotion } from '@vueuse/core';
import { computed } from 'vue';
import type { ComputedRef } from 'vue';

/** true when the player asked the OS for reduced motion. */
export function useReducedMotion(): ComputedRef<boolean> {
    const preference = usePreferredReducedMotion();

    return computed(() => preference.value === 'reduce');
}

/** One-off check for non-component code. */
export function prefersReducedMotion(): boolean {
    return (
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
}
