<script setup lang="ts">
import type { LevelProps } from '../../types';
import { levelTypeHelp, levelTypeLabel } from '../labels';
import RichText from '../RichText.vue';
import StarRating from '../StarRating.vue';

defineProps<{ level: LevelProps['level']; stars: number }>();
</script>

<template>
    <section
        class="rf-card flex flex-col gap-3 p-4"
        aria-labelledby="level-title"
    >
        <p
            class="text-xs font-semibold tracking-wider text-rf-ink-soft uppercase"
        >
            Zona {{ level.chapter.position }} · {{ level.chapter.title }} ·
            Nivel {{ level.position }}
        </p>
        <div class="flex flex-wrap items-center justify-between gap-2">
            <h1 id="level-title" class="rf-title text-2xl sm:text-3xl">
                {{ level.title }}
            </h1>
            <StarRating :stars="stars" :size="22" />
        </div>
        <p class="flex flex-wrap items-center gap-2 text-xs">
            <span
                class="rounded-full bg-rf-sky-soft px-2 py-0.5 font-semibold text-rf-sky"
            >
                {{ levelTypeLabel[level.type] }}
            </span>
            <span class="text-rf-ink-soft">{{
                levelTypeHelp[level.type]
            }}</span>
        </p>
        <div class="rounded-xl bg-rf-lantern-soft p-3">
            <h2 class="mb-1 font-display text-sm font-semibold">Tu misión</h2>
            <RichText as="p" :text="level.task" class="text-base" />
        </div>
    </section>
</template>
