<script setup lang="ts">
import { Link } from '@inertiajs/vue3';
import { ChevronLeft, ChevronRight, Map as MapIcon } from '@lucide/vue';
import { levelUrl, mapUrl } from '../urls';

defineProps<{ prev: string | null; next: string | null; label: string }>();
</script>

<template>
    <nav :aria-label="label" class="flex items-center justify-between gap-2">
        <Link
            v-if="prev"
            :href="levelUrl(prev)"
            class="rf-btn rf-btn-ghost px-2 text-sm"
        >
            <ChevronLeft class="size-4" aria-hidden="true" />
            Anterior
        </Link>
        <span v-else />
        <Link :href="mapUrl" class="rf-btn rf-btn-ghost px-2 text-sm">
            <MapIcon class="size-4" aria-hidden="true" />
            Mapa
        </Link>
        <Link
            v-if="next"
            :href="levelUrl(next)"
            class="rf-btn rf-btn-ghost px-2 text-sm"
        >
            Siguiente
            <ChevronRight class="size-4" aria-hidden="true" />
        </Link>
        <span v-else />
    </nav>
</template>
