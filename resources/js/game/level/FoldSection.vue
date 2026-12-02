<script setup lang="ts">
// A notebook section that folds away on small screens: a paper strip with a
// summary line that opens the content. With `fold` false it renders the
// content as is (desktop).
import { ref, watch } from 'vue';
import GameIcon from '../ui/GameIcon.vue';

const props = withDefaults(
    defineProps<{
        fold: boolean;
        title: string;
        /** One line under the title (a teaser of what is inside). */
        summary?: string;
        icon?: string;
        /** Small badge next to the title ("2 nuevos"). */
        badge?: string | null;
        defaultOpen?: boolean;
    }>(),
    { summary: '', icon: 'manual', badge: null, defaultOpen: false },
);

const emit = defineEmits<{ toggle: [open: boolean] }>();

const open = ref(props.defaultOpen);

watch(
    () => props.fold,
    () => (open.value = props.defaultOpen),
);

function onToggle(event: Event): void {
    open.value = (event.target as HTMLDetailsElement).open;
    emit('toggle', open.value);
}

defineExpose({ open });
</script>

<template>
    <slot v-if="!fold" :open="true" />

    <details v-else class="fs" :open="open" @toggle="onToggle">
        <summary class="fs__summary">
            <GameIcon :name="icon" :size="24" />
            <span class="fs__text">
                <span class="fs__title">
                    {{ title }}
                    <span v-if="badge" class="fs__badge">{{ badge }}</span>
                </span>
                <span v-if="summary" class="fs__teaser rf-hand">{{
                    summary
                }}</span>
            </span>
            <span class="fs__chevron" aria-hidden="true" />
        </summary>
        <div class="fs__body">
            <slot :open="open" />
        </div>
    </details>
</template>

<style scoped>
.fs {
    border: 2.5px solid var(--ink);
    border-radius: 12px;
    background: #fffdf6;
    box-shadow: 0 3px 0 rgba(43, 37, 64, 0.25);
}

.fs__summary {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    min-height: 3rem;
    padding: 0.45rem 0.75rem;
    list-style: none;
    cursor: pointer;
}

.fs__summary::-webkit-details-marker {
    display: none;
}

.fs__summary:focus-visible {
    outline: 3px solid var(--hint);
    outline-offset: 2px;
    border-radius: 10px;
}

.fs__text {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-width: 0;
}

.fs__title {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.15rem 0.4rem;
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 1.05rem;
    line-height: 1.2;
}

.fs__badge {
    flex: none;
    padding: 0 0.45rem;
    white-space: nowrap;
    border: 2px solid var(--ink);
    border-radius: 999px;
    background: var(--lantern);
    font-size: 0.75rem;
    line-height: 1.4;
}

.fs__teaser {
    overflow: hidden;
    font-size: 0.98rem;
    color: var(--ink-soft);
    white-space: nowrap;
    text-overflow: ellipsis;
}

.fs__chevron {
    flex: none;
    width: 10px;
    height: 10px;
    margin-right: 0.2rem;
    border-right: 3px solid var(--ink);
    border-bottom: 3px solid var(--ink);
    transform: rotate(45deg);
    transition: transform 200ms ease;
}

.fs[open] .fs__chevron {
    transform: rotate(-135deg);
}

.fs__body {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    padding: 0.25rem 0.75rem 0.9rem;
}

@media (prefers-reduced-motion: reduce) {
    .fs__chevron {
        transition: none;
    }
}
</style>
