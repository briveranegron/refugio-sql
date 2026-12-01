<script setup lang="ts">
import { computed } from 'vue';
import type { MapChapter } from '../../types';
import RichText from '../RichText.vue';
import LevelFootprint from './LevelFootprint.vue';

const props = defineProps<{
    chapter: MapChapter;
    nextSlug: string | null;
    side: 'left' | 'right';
}>();

const solved = computed(
    () => props.chapter.levels.filter((l) => l.status === 'solved').length,
);
const locked = computed(() =>
    props.chapter.levels.every((l) => l.status === 'locked'),
);
const headingId = computed(() => `zona-${props.chapter.slug}`);
</script>

<template>
    <section
        data-zone
        :aria-labelledby="headingId"
        class="relative w-full max-w-2xl rounded-[1.75rem] border-2 border-rf-line bg-rf-surface/90 p-4 shadow-[var(--rf-shadow)] backdrop-blur-sm sm:p-6"
        :class="[
            side === 'left' ? 'md:mr-auto' : 'md:ml-auto',
            { 'opacity-80': locked },
        ]"
    >
        <header
            class="mb-3 flex flex-wrap items-baseline justify-between gap-2"
        >
            <div>
                <p
                    class="text-xs font-semibold tracking-wider text-rf-ink-soft uppercase"
                >
                    Zona {{ chapter.position }}
                </p>
                <h2 :id="headingId" class="rf-title text-2xl">
                    {{ chapter.title }}
                </h2>
            </div>
            <p class="text-sm text-rf-ink-soft">
                {{ solved }} / {{ chapter.levels.length }} huellas
            </p>
        </header>

        <RichText
            v-if="chapter.intro"
            as="p"
            :text="chapter.intro"
            class="mb-4 text-sm text-rf-ink-soft"
        />

        <div class="relative">
            <!-- the trail the footprints follow -->
            <div
                class="pointer-events-none absolute inset-x-4 top-8 border-t-[3px] border-dashed border-rf-line"
                aria-hidden="true"
            />
            <ol
                class="relative flex flex-wrap justify-center gap-x-2 gap-y-4 sm:justify-start"
            >
                <li
                    v-for="(level, i) in chapter.levels"
                    :key="level.slug"
                    :class="i % 2 === 1 ? 'translate-y-3' : '-translate-y-1'"
                >
                    <LevelFootprint
                        :level="level"
                        :is-next="level.slug === nextSlug"
                    />
                </li>
            </ol>
        </div>
    </section>
</template>
