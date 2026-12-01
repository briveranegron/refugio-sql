import { usePreferredReducedMotion } from '@vueuse/core';
import { computed } from 'vue';
import type { ComputedRef } from 'vue';

/** true when the player asked the OS for reduced motion (then: fades only). */
export function useReduced(): ComputedRef<boolean> {
    const preference = usePreferredReducedMotion();

    return computed(() => preference.value === 'reduce');
}

export function prefersReduced(): boolean {
    return (
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
}
