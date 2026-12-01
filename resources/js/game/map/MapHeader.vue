<script setup lang="ts">
// The keeper's card above the map: rank medallion + XP, counters (levels,
// species), Lumo's note and the main "Continuar" button, plus the doors to
// the Bestiary and the Manual.
import { Link } from '@inertiajs/vue3';
import { computed } from 'vue';
import DragonSprite from '../stage/DragonSprite.vue';
import type { PlayerSummary } from '../types';
import ChunkyButton from '../ui/ChunkyButton.vue';
import GameIcon from '../ui/GameIcon.vue';
import PaperCard from '../ui/PaperCard.vue';
import RankBadge from '../ui/RankBadge.vue';
import { rankOf } from '../ui/ranks';
import type { PlayerSummaryV2 } from '../ui/ranks';
import { bestiaryUrl, levelUrl, manualUrl } from '../ui/urls';
import XpBar from '../ui/XpBar.vue';
import { register } from '@/routes';
import type { TrailStop } from './mapLayout';

const props = defineProps<{
    player: PlayerSummary;
    next: TrailStop | null;
}>();

const summary = computed<PlayerSummaryV2>(() => props.player);
const rank = computed(() => rankOf(summary.value));
const discovered = computed(() => summary.value.discovered ?? 0);
const totalSpecies = computed(() => summary.value.totalSpecies ?? 0);

const note = computed(() => {
    if (props.player.solved === 0) {
        return 'Te damos la bienvenida al Valle Bruma. Sigue el camino de farolillos: cada uno es un encargo del refugio.';
    }

    if (!props.next) {
        return '¡Has encendido todos los farolillos del valle! Puedes volver a cualquier encargo para conseguir más estrellas.';
    }

    return `¡Buen trabajo! El siguiente farolillo te espera: «${props.next.title}».`;
});
</script>

<template>
    <div class="mh">
        <PaperCard
            class="mh__card"
            :tilt="-0.4"
            tape="corner"
            tape-color="lilac"
        >
            <!-- One row on wide screens: rank + XP | counters | Lumo | go. -->
            <div class="mh__row">
                <div class="mh__rank">
                    <RankBadge
                        :rank="rank"
                        :size="52"
                        :show-title="false"
                        tone="paper"
                    />
                    <div class="mh__rank-text">
                        <p class="rf-eyebrow">Tu rango</p>
                        <p class="mh__rank-title">{{ rank.title }}</p>
                        <XpBar :xp="player.xp" :rank="rank" tone="paper" />
                    </div>
                </div>

                <dl class="mh__counters">
                    <div class="mh__counter">
                        <dt>
                            <GameIcon name="lantern" :size="22" />
                            <span>Farolillos</span>
                        </dt>
                        <dd>
                            <strong>{{ player.solved }}</strong>
                            <span>de {{ player.totalLevels }}</span>
                        </dd>
                    </div>
                    <div class="mh__counter">
                        <dt>
                            <GameIcon name="egg" :size="22" />
                            <span>Especies</span>
                        </dt>
                        <dd>
                            <strong>{{ discovered }}</strong>
                            <span>de {{ totalSpecies }}</span>
                        </dd>
                    </div>
                </dl>

                <div class="mh__lumo">
                    <div class="mh__portrait" aria-hidden="true">
                        <DragonSprite slug="lumo" :size="54" label="" />
                    </div>
                    <p class="mh__note">
                        <span class="mh__speaker">Lumo</span>
                        {{ note }}
                    </p>
                </div>

                <div class="mh__actions">
                    <ChunkyButton
                        v-if="next"
                        class="mh__go"
                        icon-right="arrow-right"
                        :href="levelUrl(next.slug)"
                    >
                        {{ player.solved === 0 ? 'Empezar' : 'Continuar' }}
                    </ChunkyButton>
                    <nav class="mh__doors" aria-label="Cuaderno del refugio">
                        <ChunkyButton
                            variant="paper"
                            size="sm"
                            icon="bestiary"
                            :href="bestiaryUrl"
                        >
                            Bestiario
                        </ChunkyButton>
                        <ChunkyButton
                            variant="paper"
                            size="sm"
                            icon="manual"
                            :href="manualUrl"
                        >
                            Manual
                        </ChunkyButton>
                    </nav>
                </div>
            </div>

            <p v-if="player.isGuest" class="mh__guest">
                Juegas sin cuenta: tu progreso se guarda en este navegador.
                <Link :href="register.url()" class="mh__link"
                    >Crea una cuenta</Link
                >
                para llevarlo contigo.
            </p>
        </PaperCard>
    </div>
</template>

<style scoped>
.mh__card {
    padding: 0.8rem 1.1rem 0.7rem;
}

.mh__row {
    display: grid;
    grid-template-columns: auto auto minmax(0, 1fr) auto;
    grid-template-areas: 'rank counters lumo actions';
    align-items: center;
    gap: 0.75rem 1.25rem;
}

.mh__rank {
    grid-area: rank;
    display: flex;
    align-items: center;
    gap: 0.65rem;
    min-width: 0;
}

.mh__rank-text {
    display: flex;
    flex-direction: column;
    gap: 0.1rem;
    min-width: 0;
}

.mh__rank-title {
    font-family: var(--font-title);
    font-weight: 700;
    font-size: 1.25rem;
    line-height: 1.1;
}

.mh__counters {
    grid-area: counters;
    display: flex;
    gap: 0.6rem;
    margin: 0;
}

.mh__counter {
    min-width: 0;
    padding: 0.3rem 0.65rem 0.35rem;
    border: 2px dashed rgba(43, 37, 64, 0.3);
    border-radius: 12px;
    background: rgba(255, 250, 240, 0.75);
}

.mh__counter dt {
    display: flex;
    align-items: center;
    gap: 0.3rem;
    font-family: var(--font-handwriting);
    font-size: 0.98rem;
    color: var(--ink-soft);
}

.mh__counter dd {
    display: flex;
    align-items: baseline;
    gap: 0.3rem;
    margin: 0;
    font-family: var(--font-title);
    font-size: 0.9rem;
    color: var(--ink-soft);
}

.mh__counter dd strong {
    font-size: 1.35rem;
    font-weight: 700;
    line-height: 1.1;
    color: var(--ink);
    font-variant-numeric: tabular-nums;
}

.mh__lumo {
    grid-area: lumo;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-width: 0;
}

.mh__portrait {
    flex: none;
    width: 54px;
    height: 54px;
}

.mh__note {
    flex: 1 1 auto;
    min-width: 0;
    font-family: var(--font-handwriting);
    font-size: 1.1rem;
    line-height: 1.2;
}

.mh__speaker {
    display: inline-block;
    margin-right: 0.35rem;
    padding: 0 0.45rem;
    border: 2px solid var(--ink);
    border-radius: 8px;
    background: var(--lantern);
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 0.8rem;
    line-height: 1.4;
    transform: rotate(-2deg);
}

.mh__actions {
    grid-area: actions;
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 0.5rem;
}

.mh__doors {
    display: flex;
    gap: 0.45rem;
}

.mh__doors > * {
    flex: 1 1 0;
}

.mh__guest {
    margin-top: 0.45rem;
    font-size: 0.85rem;
    color: var(--ink-soft);
}

.mh__link {
    font-weight: 700;
    color: var(--ink);
    text-decoration: underline;
    text-decoration-color: var(--hint);
    text-decoration-thickness: 2px;
    text-underline-offset: 3px;
}

/* Medium: Lumo's note moves to its own line. */
@media (max-width: 1100px) {
    .mh__row {
        grid-template-columns: auto minmax(0, 1fr) auto;
        grid-template-areas:
            'rank counters actions'
            'lumo lumo lumo';
    }
}

/* Phones: rank and counters, then Lumo and the big button. The Manual and
   the Bestiary are already in the top bar. */
@media (max-width: 640px) {
    .mh__card {
        padding: 0.75rem 0.8rem 0.7rem;
    }

    .mh__row {
        grid-template-columns: minmax(0, 1fr);
        grid-template-areas:
            'rank'
            'counters'
            'lumo'
            'actions';
        gap: 0.6rem;
    }

    .mh__counters > * {
        flex: 1 1 0;
    }

    .mh__doors {
        display: none;
    }

    .mh__note {
        font-size: 1.02rem;
    }
}
</style>
