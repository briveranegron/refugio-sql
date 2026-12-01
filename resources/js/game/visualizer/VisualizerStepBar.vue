<script setup lang="ts">
defineProps<{
    labels: string[];
    /** Step being shown or animated (-1 = not started). */
    active: number;
    /** Last completed step. */
    done: number;
}>();

const emit = defineEmits<{ select: [index: number] }>();
</script>

<template>
    <nav aria-label="Pasos de la ejecución">
        <ol class="flex flex-wrap items-center gap-1.5">
            <li
                v-for="(label, i) in labels"
                :key="i"
                class="flex items-center gap-1.5"
            >
                <span
                    v-if="i > 0"
                    aria-hidden="true"
                    class="text-xs text-rf-ink-soft"
                    >→</span
                >
                <button
                    type="button"
                    class="rounded-full border px-3 py-1 font-mono text-xs font-semibold tracking-wide transition-colors focus-visible:ring-2 focus-visible:ring-rf-sky focus-visible:outline-none"
                    :class="
                        i === active
                            ? 'border-rf-lantern bg-rf-lantern-soft text-rf-ink'
                            : i <= done
                              ? 'border-rf-moss/40 bg-rf-moss-soft text-rf-ink'
                              : 'border-rf-line bg-rf-surface text-rf-ink-soft hover:bg-rf-surface-2'
                    "
                    :aria-current="i === active ? 'step' : undefined"
                    @click="emit('select', i)"
                >
                    {{ label }}
                </button>
            </li>
        </ol>
    </nav>
</template>
