<script setup lang="ts">
// The collection counter: one egg per species on a little shelf. Discovered
// species show their coloured egg (public/dragones/huevos/{slug}.svg);
// the rest are dashed outlines waiting to be filled.
import { computed } from 'vue';
import { eggSrc, isSafeSlug } from '../characters/catalog';
import type { SpeciesCard } from '../types';

const props = defineProps<{ species: SpeciesCard[] }>();

const found = computed(() => props.species.filter((s) => s.discovered).length);

const eggs = computed(() =>
    props.species.map((s, i) => ({
        slug: s.slug,
        discovered: s.discovered,
        src: isSafeSlug(s.slug) ? eggSrc(s.slug) : null,
        delay: `${i * 70}ms`,
    })),
);
</script>

<template>
    <div class="es">
        <p class="es__count">
            Has descubierto <strong>{{ found }}</strong> de
            {{ species.length }} especies
        </p>
        <ul class="es__shelf" aria-hidden="true">
            <li
                v-for="egg in eggs"
                :key="egg.slug"
                class="es__slot"
                :class="{ 'es__slot--on': egg.discovered }"
                :style="{ '--d': egg.delay }"
            >
                <img
                    v-if="egg.src"
                    :src="egg.src"
                    alt=""
                    width="44"
                    height="44"
                    decoding="async"
                />
            </li>
        </ul>
    </div>
</template>

<style scoped>
.es {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
}

.es__count {
    font-family: var(--font-handwriting);
    font-size: 1.25rem;
    line-height: 1.15;
}

.es__count strong {
    font-family: var(--font-title);
    font-weight: 700;
    font-size: 1.6rem;
}

.es__shelf {
    display: flex;
    flex-wrap: wrap;
    gap: 0.2rem;
    margin: 0;
    padding: 0 0.4rem 0.35rem;
    list-style: none;
    /* The shelf plank. */
    background: linear-gradient(
            transparent calc(100% - 9px),
            var(--paper-3) calc(100% - 9px),
            var(--paper-3) calc(100% - 3px),
            var(--ink) calc(100% - 3px)
        )
        no-repeat;
    border-radius: 0 0 6px 6px;
}

.es__slot {
    position: relative;
    display: grid;
    place-items: center;
    width: 44px;
    height: 48px;
}

.es__slot img {
    display: block;
    width: 44px;
    height: 44px;
}

.es__slot:not(.es__slot--on) img {
    filter: brightness(0);
    opacity: 0.16;
}

.es__slot:not(.es__slot--on)::after {
    content: '?';
    position: absolute;
    top: 30%;
    font-family: var(--font-title);
    font-weight: 700;
    font-size: 1rem;
    color: var(--ink-soft);
}

.es__slot--on img {
    animation: es-pop 520ms cubic-bezier(0.3, 1.6, 0.5, 1) both;
    animation-delay: var(--d);
}

@keyframes es-pop {
    from {
        opacity: 0;
        transform: scale(0.4) rotate(-14deg);
    }
    to {
        opacity: 1;
        transform: none;
    }
}

@media (prefers-reduced-motion: reduce) {
    .es__slot--on img {
        animation-name: es-fade;
    }
}

@keyframes es-fade {
    from {
        opacity: 0;
    }
    to {
        opacity: 1;
    }
}
</style>
