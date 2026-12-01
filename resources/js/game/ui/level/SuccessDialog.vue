<script setup lang="ts">
import { Link } from '@inertiajs/vue3';
import gsap from 'gsap';
import { nextTick, ref, watch } from 'vue';
import { prefersReducedMotion } from '../motion';
import StarRating from '../StarRating.vue';
import { levelUrl, mapUrl } from '../urls';

const props = defineProps<{
    open: boolean;
    stars: number;
    xpGained: number;
    next: string | null;
}>();

const emit = defineEmits<{ close: [] }>();

const dialog = ref<HTMLDialogElement | null>(null);
const nextLink = ref<{ $el: HTMLElement } | null>(null);

watch(
    () => props.open,
    async (open) => {
        const el = dialog.value;

        if (!el) {
            return;
        }

        if (open && !el.open) {
            el.showModal();
            await nextTick();
            nextLink.value?.$el.focus();

            if (!prefersReducedMotion()) {
                gsap.from(el, {
                    scale: 0.85,
                    autoAlpha: 0,
                    duration: 0.35,
                    ease: 'back.out(1.8)',
                });
            }
        } else if (!open && el.open) {
            el.close();
        }
    },
);
</script>

<template>
    <dialog
        ref="dialog"
        class="m-auto w-[min(92vw,28rem)] rounded-[1.75rem] border-[3px] border-[#2b2540] bg-rf-surface p-0 text-rf-ink shadow-2xl backdrop:bg-[#2b2540]/50"
        aria-labelledby="success-title"
        @close="emit('close')"
    >
        <div class="flex flex-col items-center gap-4 p-6 text-center">
            <p
                class="rounded-full bg-rf-moss-soft px-3 py-1 text-sm font-semibold text-rf-moss"
            >
                ✓ Respuesta correcta
            </p>
            <h2 id="success-title" class="rf-title text-3xl">
                ¡Nivel superado!
            </h2>
            <StarRating :stars="stars" :size="44" :animate="open" />
            <p
                v-if="xpGained > 0"
                class="rounded-full border-2 border-[#2b2540] bg-rf-lantern px-4 py-0.5 font-display text-xl font-semibold text-[#2b2540]"
            >
                +{{ xpGained }} XP
            </p>
            <p v-else class="text-sm text-rf-ink-soft">
                Ya tenías estas estrellas: no hay XP nueva esta vez.
            </p>
            <div
                class="flex w-full flex-col gap-2 sm:flex-row sm:justify-center"
            >
                <Link
                    v-if="next"
                    ref="nextLink"
                    :href="levelUrl(next)"
                    class="rf-btn rf-btn-primary"
                >
                    Siguiente nivel →
                </Link>
                <Link
                    v-else
                    ref="nextLink"
                    :href="mapUrl"
                    class="rf-btn rf-btn-primary"
                >
                    Volver al mapa
                </Link>
                <button type="button" class="rf-btn" @click="emit('close')">
                    Quedarme aquí
                </button>
            </div>
        </div>
    </dialog>
</template>
