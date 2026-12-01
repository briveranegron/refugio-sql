<script setup lang="ts">
// Unlocked hints as small blue sticky notes, plus the "it costs a star"
// confirmation before the first one.
import { nextTick, ref, watch } from 'vue';
import ChunkyButton from '../ui/ChunkyButton.vue';
import GameIcon from '../ui/GameIcon.vue';
import RichText from '../ui/RichText.vue';

const props = defineProps<{
    hints: string[];
    /** Index of the hint that just arrived (gets focus and a pop). */
    fresh: number | null;
    confirming: boolean;
    loading: boolean;
    error: string | null;
}>();

const emit = defineEmits<{ confirm: []; cancel: [] }>();

const list = ref<HTMLOListElement | null>(null);

watch(
    () => [props.fresh, props.hints.length] as const,
    async ([index]) => {
        if (index === null) {
            return;
        }

        await nextTick();
        list.value
            ?.querySelector<HTMLElement>(`[data-hint="${index}"]`)
            ?.focus();
    },
);
</script>

<template>
    <div class="hn">
        <div
            v-if="confirming"
            class="hn__confirm"
            role="group"
            aria-label="Confirmar pista"
        >
            <p>
                <span class="rf-hand hn__ask">¿Pedir una pista?</span>
                Ya no podrás ganar la estrella de «sin pistas».
            </p>
            <div class="hn__buttons">
                <ChunkyButton
                    v-focus
                    variant="hint"
                    size="sm"
                    icon="hint"
                    :loading="loading"
                    @click="emit('confirm')"
                >
                    Sí, dame una pista
                </ChunkyButton>
                <ChunkyButton variant="paper" size="sm" @click="emit('cancel')">
                    Mejor no
                </ChunkyButton>
            </div>
        </div>

        <ol
            v-if="hints.length > 0"
            ref="list"
            class="hn__list"
            aria-label="Pistas"
            aria-live="polite"
        >
            <li
                v-for="(hint, i) in hints"
                :key="i"
                :data-hint="i"
                tabindex="-1"
                class="hn__note"
                :class="{ 'is-fresh': i === fresh }"
                :style="{ '--note-tilt': `${i % 2 ? 0.8 : -0.7}deg` }"
            >
                <GameIcon name="hint" :size="20" />
                <p>
                    <span class="hn__num rf-hand">Pista {{ i + 1 }}:</span>
                    {{ ' ' }}
                    <RichText :text="hint" />
                </p>
            </li>
        </ol>

        <p v-if="error" role="alert" class="hn__error">{{ error }}</p>
    </div>
</template>

<style scoped>
.hn {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
}

.hn:empty {
    display: none;
}

.hn__confirm {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    padding: 0.7rem 0.85rem;
    border: 2.5px dashed var(--hint);
    border-radius: 12px;
    background: var(--hint-bg);
}

.hn__ask {
    margin-right: 0.3rem;
    font-size: 1.15rem;
}

.hn__buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
}

.hn__list {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
}

.hn__note {
    display: flex;
    align-items: flex-start;
    gap: 0.5rem;
    padding: 0.55rem 0.8rem;
    border-radius: 4px 4px 12px 4px;
    background: #e8f3fb;
    border-left: 5px solid var(--hint);
    box-shadow: 4px 8px 14px -10px rgba(30, 18, 60, 0.55);
    font-size: 0.95rem;
    transform: rotate(var(--note-tilt, 0deg));
}

.hn__note.is-fresh {
    animation: hn-in 420ms cubic-bezier(0.3, 1.5, 0.5, 1) both;
}

@keyframes hn-in {
    from {
        opacity: 0;
        transform: translateY(-8px) rotate(-4deg) scale(0.95);
    }
    to {
        opacity: 1;
        transform: rotate(var(--note-tilt, 0deg));
    }
}

.hn__num {
    font-size: 1.05rem;
    color: #2f6f99;
}

.hn__error {
    font-size: 0.9rem;
    font-weight: 700;
    color: var(--bad);
}

@media (prefers-reduced-motion: reduce) {
    .hn__note.is-fresh {
        animation-name: hn-fade;
    }

    @keyframes hn-fade {
        from {
            opacity: 0;
        }
        to {
            opacity: 1;
        }
    }
}
</style>
