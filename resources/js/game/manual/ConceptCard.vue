<script setup lang="ts">
// One technique of the keeper's manual.
//   learned → a cardstock index card taped to the page: formula, an example
//             on the refuge's own data and a short explanation.
//   locked  → a dashed outline with a padlock and where it is taught.
import { computed } from 'vue';
import { play } from '../audio/sfx';
import type { ManualConcept } from '../types';
import GameIcon from '../ui/GameIcon.vue';
import IconButton from '../ui/IconButton.vue';
import PaperCard from '../ui/PaperCard.vue';
import RichText from '../ui/RichText.vue';
import { useToast } from '../ui/useToast';
import type { WashiColor } from '../ui/WashiTape.vue';
import SqlSnippet from './SqlSnippet.vue';

const props = defineProps<{
    concept: ManualConcept;
    /** Position in the list: alternates tilt and tape colour. */
    index: number;
}>();

const TAPES: WashiColor[] = ['lantern', 'mint', 'lilac', 'rose', 'sky'];

const tilt = computed(() => [-0.8, 0.6, -0.5, 0.9][props.index % 4]);
const tape = computed(() => TAPES[props.index % TAPES.length]);
const headingId = computed(() => `concept-${props.concept.key}`);

const where = computed(() => {
    const at = props.concept.learnedIn;

    return at ? `${at.chapterTitle} · ${at.position}` : null;
});

const toast = useToast();

async function copyExample(): Promise<void> {
    try {
        await navigator.clipboard.writeText(props.concept.example);
        play('pop');
        toast.push({
            kind: 'success',
            title: 'Ejemplo copiado',
            text: 'Pégalo en el editor de cualquier encargo para probarlo.',
            icon: 'clipboard',
            duration: 2600,
        });
    } catch {
        toast.push({
            kind: 'error',
            title: 'No se pudo copiar',
            text: 'Selecciona el ejemplo y cópialo a mano.',
        });
    }
}
</script>

<template>
    <PaperCard
        v-if="concept.learned"
        as="article"
        class="cc"
        :tilt="tilt"
        tape="top"
        :tape-color="tape"
        :aria-labelledby="headingId"
    >
        <header class="cc__head">
            <h3 :id="headingId" class="cc__label">{{ concept.title }}</h3>
            <span class="cc__stamp">
                <GameIcon name="check" :size="16" />
                Aprendida
            </span>
        </header>

        <p class="cc__eyebrow">Cómo se escribe</p>
        <SqlSnippet :sql="concept.formula" tone="formula" />

        <template v-if="concept.example">
            <div class="cc__eyebrow cc__eyebrow--row">
                <span>En el refugio</span>
                <IconButton
                    icon="clipboard"
                    label="Copiar el ejemplo"
                    size="sm"
                    :sound="false"
                    @click="copyExample"
                />
            </div>
            <SqlSnippet :sql="concept.example" tone="example" />
        </template>

        <RichText as="p" class="cc__text" :text="concept.explanation" />

        <p v-if="concept.learnedIn" class="cc__foot">
            Aprendida en {{ where }} — «{{ concept.learnedIn.levelTitle }}»
        </p>
    </PaperCard>

    <article v-else class="cc cc--locked" :aria-labelledby="headingId">
        <span class="cc__lock" aria-hidden="true">
            <GameIcon name="lock" :size="30" />
        </span>
        <div class="cc__locked-text">
            <h3 :id="headingId" class="cc__label cc__label--locked">
                {{ concept.title }}
                <span class="rf-sr-only">(por aprender)</span>
            </h3>
            <p v-if="where" class="cc__when">
                Se aprende en <strong>{{ where }}</strong>
                <span v-if="concept.learnedIn" class="cc__level">
                    «{{ concept.learnedIn.levelTitle }}»
                </span>
            </p>
            <p v-else class="cc__when">Se aprende más adelante.</p>
        </div>
    </article>
</template>

<style scoped>
.cc {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
    min-width: 0;
}

.cc__head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.6rem;
    margin-bottom: 0.15rem;
}

/* The concept name on a label sticker. */
.cc__label {
    display: inline-block;
    padding: 0.1rem 0.6rem 0.2rem;
    border: 2.5px solid var(--ink);
    border-radius: 8px;
    background: var(--lantern);
    box-shadow: 0 3px 0 var(--ink);
    font-family: var(--font-title);
    font-weight: 700;
    font-size: 1.12rem;
    line-height: 1.25;
    transform: rotate(-1.2deg);
}

.cc__stamp {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: 0.25rem;
    padding: 0.05rem 0.5rem;
    border: 2px solid var(--ok);
    border-radius: 999px;
    background: var(--ok-bg);
    color: #2f6e45;
    font-family: var(--font-handwriting);
    font-size: 0.98rem;
    transform: rotate(3deg);
}

.cc__eyebrow {
    margin-top: 0.35rem;
    font-family: var(--font-handwriting);
    font-size: 1.05rem;
    line-height: 1.1;
    color: var(--ink-soft);
}

.cc__eyebrow--row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
}

.cc__text {
    margin-top: 0.3rem;
    font-size: 0.95rem;
    line-height: 1.5;
}

.cc__foot {
    margin-top: auto;
    padding-top: 0.5rem;
    border-top: 2px dashed rgba(43, 37, 64, 0.16);
    font-family: var(--font-handwriting);
    font-size: 0.98rem;
    color: var(--ink-soft);
}

/* ---------- not learned yet ---------- */

.cc--locked {
    flex-direction: row;
    align-items: center;
    gap: 0.85rem;
    padding: 0.9rem 1rem;
    border: 2.5px dashed rgba(43, 37, 64, 0.45);
    border-radius: var(--radius-card);
    background-color: rgba(243, 232, 207, 0.72);
    background-image: repeating-linear-gradient(
        -45deg,
        rgba(255, 255, 255, 0.35) 0 8px,
        transparent 8px 16px
    );
}

.cc__lock {
    display: grid;
    flex: none;
    place-items: center;
    width: 52px;
    height: 52px;
    border: 2.5px dashed rgba(43, 37, 64, 0.4);
    border-radius: 50%;
    background: rgba(255, 250, 240, 0.8);
}

.cc__locked-text {
    min-width: 0;
}

.cc__label--locked {
    background: var(--paper-3);
    box-shadow: none;
    border-style: dashed;
    border-color: rgba(43, 37, 64, 0.5);
    color: var(--ink-soft);
}

.cc__when {
    margin-top: 0.45rem;
    font-family: var(--font-handwriting);
    font-size: 1.08rem;
    line-height: 1.25;
    color: var(--ink-soft);
}

.cc__when strong {
    font-weight: 400;
    color: var(--ink);
    text-decoration: underline wavy rgba(90, 166, 214, 0.7);
    text-underline-offset: 4px;
}

.cc__level {
    display: block;
}
</style>
