<script setup lang="ts">
// "Tu encargo": the task card of the diary page.
import type { LevelType } from '../types';
import GameIcon from '../ui/GameIcon.vue';
import PaperCard from '../ui/PaperCard.vue';
import RichText from '../ui/RichText.vue';
import StarMeter from '../ui/StarMeter.vue';
import { levelTypeHelp, levelTypeLabel } from './levelText';

defineProps<{ task: string; type: LevelType; stars: number }>();
</script>

<template>
    <PaperCard
        tape="top"
        tape-color="lantern"
        :tilt="-0.8"
        aria-labelledby="task-title"
    >
        <template #header>
            <span class="tn__head">
                <GameIcon name="clipboard" :size="26" />
                <h2 id="task-title" class="tn__title">Tu encargo</h2>
                <span class="tn__chip" :class="`tn__chip--${type}`">
                    {{ levelTypeLabel[type] }}
                </span>
            </span>
        </template>

        <RichText as="p" :text="task" class="tn__task" />

        <footer class="tn__foot">
            <span class="tn__help rf-hand">{{ levelTypeHelp[type] }}</span>
            <StarMeter :value="stars" :size="20" />
        </footer>
    </PaperCard>
</template>

<style scoped>
.tn__head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    width: 100%;
}

.tn__title {
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 1.15rem;
    line-height: 1.2;
}

.tn__chip {
    margin-left: auto;
    padding: 0.1rem 0.6rem;
    border: 2px solid var(--ink);
    border-radius: 999px;
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 0.8rem;
    background: var(--hint-bg);
}

.tn__chip--predict {
    background: #ece4fa;
}

.tn__chip--debug {
    background: var(--bad-bg);
}

.tn__task {
    font-size: 1.05rem;
    font-weight: 600;
    line-height: 1.5;
}

.tn__foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    margin-top: 0.75rem;
    padding-top: 0.5rem;
    border-top: 2px dashed rgba(43, 37, 64, 0.18);
}

.tn__help {
    font-size: 1rem;
    color: var(--ink-soft);
}
</style>
