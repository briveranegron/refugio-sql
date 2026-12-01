import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { Ref } from 'vue';

/**
 * true while `target` is on screen and the tab is visible: animated scenes
 * pause themselves otherwise.
 */
export function useSceneActive(
    target: Readonly<Ref<HTMLElement | null>>,
): Readonly<Ref<boolean>> {
    const intersecting = ref(true);
    const pageVisible = ref(
        typeof document === 'undefined' ? true : !document.hidden,
    );
    const active = ref(true);
    let observer: IntersectionObserver | null = null;

    const update = (): void => {
        active.value = intersecting.value && pageVisible.value;
    };

    const onVisibility = (): void => {
        pageVisible.value = !document.hidden;
        update();
    };

    const observe = (el: HTMLElement | null): void => {
        observer?.disconnect();
        observer = null;

        if (!el || typeof IntersectionObserver === 'undefined') {
            return;
        }

        observer = new IntersectionObserver((entries) => {
            const entry = entries[entries.length - 1];
            intersecting.value = entry?.isIntersecting ?? true;
            update();
        });
        observer.observe(el);
    };

    onMounted(() => {
        document.addEventListener('visibilitychange', onVisibility);
        observe(target.value);
    });

    watch(target, observe);

    onBeforeUnmount(() => {
        document.removeEventListener('visibilitychange', onVisibility);
        observer?.disconnect();
        observer = null;
    });

    return active;
}
