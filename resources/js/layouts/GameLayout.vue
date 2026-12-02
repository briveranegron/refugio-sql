<script setup lang="ts">
// Game shell: dusk sky, a light top bar (back/logo, hanging title tag, rank +
// XP, Manual, Bestiary, sound, one account button) and the toast host.
// Pages configure the bar with setGameChrome() (game/ui/gameChrome.ts) or,
// when the layout is used as a wrapper, with props and the #tag slot.
import { Link, router, usePage } from '@inertiajs/vue3';
import { useMediaQuery } from '@vueuse/core';
import { computed, useSlots, watch } from 'vue';
import { useSound } from '@/game/audio/sfx';
import type { PlayerSummary } from '@/game/types';
import AccountMenu from '@/game/ui/AccountMenu.vue';
import HangingTag from '@/game/ui/HangingTag.vue';
import IconButton from '@/game/ui/IconButton.vue';
import { currentPlayer } from '@/game/ui/playerStore';
import RankBadge from '@/game/ui/RankBadge.vue';
import { rankOf } from '@/game/ui/ranks';
import type { PlayerSummaryV2 } from '@/game/ui/ranks';
import RefugioMark from '@/game/ui/RefugioMark.vue';
import Toast from '@/game/ui/Toast.vue';
import { bestiaryUrl, homeUrl, manualUrl } from '@/game/ui/urls';
import XpBar from '@/game/ui/XpBar.vue';
import { logout } from '@/routes';

const props = withDefaults(
    defineProps<{
        /** 'cover' = transparent bar over a full-screen page (Welcome). */
        variant?: 'default' | 'cover';
        title?: string;
        kicker?: string;
        backHref?: string | null;
        backLabel?: string;
        tagColor?: 'paper' | 'lantern' | 'mist' | 'leaf';
        /** Rank + XP in the bar (the map hides them: its header shows them). */
        progress?: boolean;
        /** Comes from the page props (every play/* page sends it). */
        player?: PlayerSummary | null;
    }>(),
    {
        variant: 'default',
        title: undefined,
        kicker: undefined,
        backHref: null,
        backLabel: 'Volver al mapa',
        tagColor: 'paper',
        progress: true,
        player: null,
    },
);

const page = usePage();
const slots = useSlots();
const sound = useSound();
/** Narrow bars: the account button shrinks to an icon. */
const narrowBar = useMediaQuery('(max-width: 1100px)');

// Keep the shared store in sync with page props; the level page updates it
// after a submission so the bar reacts without a reload.
watch(
    () => props.player,
    (player) => {
        currentPlayer.value = player ?? null;
    },
    { immediate: true },
);

const player = computed<PlayerSummaryV2 | null>(
    () => currentPlayer.value ?? props.player ?? null,
);
const rank = computed(() => (player.value ? rankOf(player.value) : null));
const user = computed(() => page.props.auth?.user ?? null);
const path = computed(() => page.url.split('?')[0]);
const isCover = computed(() => props.variant === 'cover');
const hasTag = computed(
    () => !isCover.value && (Boolean(props.title) || Boolean(slots.tag)),
);

function signOut(): void {
    router.flushAll();
    router.post(logout.url());
}
</script>

<template>
    <div class="gl rf-game rf-sky" :class="`gl--${variant}`">
        <a href="#contenido" class="gl__skip">Saltar al contenido</a>

        <header class="gl__bar" :class="{ 'gl__bar--back': backHref }">
            <div class="gl__lead">
                <IconButton
                    v-if="backHref"
                    icon="back"
                    :label="backLabel"
                    :href="backHref"
                />
                <Link
                    v-else-if="!isCover"
                    :href="homeUrl"
                    class="gl__logo"
                    aria-label="Refugio SQL: portada"
                >
                    <RefugioMark :size="40" />
                    <span class="gl__word rf-title-outline" aria-hidden="true">
                        Refugio SQL
                    </span>
                </Link>
            </div>

            <div v-if="hasTag" class="gl__tag">
                <slot name="tag">
                    <HangingTag
                        :text="title"
                        :kicker="kicker"
                        :color="tagColor"
                        :cord="12"
                    />
                </slot>
            </div>

            <div class="gl__tools">
                <div
                    v-if="player && rank && !isCover && progress"
                    class="gl__progress"
                >
                    <RankBadge :rank="rank" :size="38" tone="sky" />
                    <XpBar
                        class="gl__xp"
                        :xp="player.xp"
                        :rank="rank"
                        tone="sky"
                        compact
                    />
                </div>

                <nav v-if="!isCover" class="gl__nav" aria-label="Cuaderno">
                    <IconButton
                        icon="manual"
                        label="Manual del refugio"
                        :href="manualUrl"
                        :current="path === manualUrl"
                    />
                    <IconButton
                        icon="bestiary"
                        label="Bestiario"
                        :href="bestiaryUrl"
                        :current="path === bestiaryUrl"
                    />
                </nav>

                <IconButton
                    :icon="sound.enabled.value ? 'sound-on' : 'sound-off'"
                    label="Efectos de sonido"
                    :pressed="sound.enabled.value"
                    :sound="false"
                    @click="sound.toggle()"
                />

                <IconButton
                    v-if="user"
                    icon="logout"
                    :label="`Cerrar sesión (${user.name})`"
                    @click="signOut"
                />
                <AccountMenu v-else :compact="narrowBar" />
            </div>
        </header>

        <main id="contenido" class="gl__main" tabindex="-1">
            <slot />
        </main>

        <Toast />
    </div>
</template>

<style scoped>
.gl {
    display: flex;
    flex-direction: column;
    min-height: 100dvh;
    /* Pages slide in from the side: never a horizontal scroll (clip keeps
       sticky elements working, unlike hidden). */
    overflow-x: clip;
}

.gl__skip {
    position: absolute;
    top: 8px;
    left: 8px;
    z-index: 70;
    padding: 0.5rem 0.9rem;
    border: 2.5px solid var(--ink);
    border-radius: 10px;
    background: var(--paper);
    color: var(--ink);
    font-family: var(--font-title);
    font-weight: 600;
    transform: translateY(-160%);
}

.gl__skip:focus {
    transform: none;
}

.gl__bar {
    position: relative;
    z-index: 30;
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    grid-template-areas: 'lead tag tools';
    align-items: center;
    column-gap: 14px;
    width: 100%;
    max-width: 1440px;
    min-height: 68px;
    margin: 0 auto;
    padding: 10px 16px 8px;
}

.gl--cover .gl__bar {
    position: absolute;
    top: 0;
    left: 50%;
    transform: translateX(-50%);
}

.gl__lead {
    grid-area: lead;
    display: flex;
    align-items: center;
}

.gl__logo {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    border-radius: 12px;
    text-decoration: none;
}

.gl__word {
    font-size: 1.45rem;
    white-space: nowrap;
}

.gl__tag {
    grid-area: tag;
    align-self: start;
    justify-self: start;
    min-width: 0;
    max-width: 100%;
    margin-top: -10px;
}

.gl__tools {
    grid-area: tools;
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 10px;
}

.gl__progress {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-right: 6px;
}

.gl__nav {
    display: flex;
    align-items: center;
    gap: 10px;
}

/* On the dark sky the ink border and hard shadow of the top-bar buttons
   disappear: a faint paper rim outlines them (same look as on paper). */
.gl__tools :deep(.cb),
.gl__lead :deep(.ib),
.gl__tools :deep(.ib) {
    outline: 2px solid rgba(255, 250, 240, 0.3);
    outline-offset: 1px;
}

.gl__tools :deep(.cb:focus-visible),
.gl__lead :deep(.ib:focus-visible),
.gl__tools :deep(.ib:focus-visible) {
    outline: 3px solid var(--hint);
    outline-offset: 3px;
}

.gl__main {
    position: relative;
    flex: 1 1 auto;
    outline: none;
}

@media (max-width: 900px) {
    .gl__word {
        display: none;
    }

    .gl__progress :deep(.rb__text) {
        display: none;
    }
}

/* Phones: controls on one row, the title tag hangs centred below. */
@media (max-width: 720px) {
    .gl__bar {
        grid-template-columns: auto minmax(0, 1fr);
        grid-template-areas:
            'lead tools'
            'tag tag';
        column-gap: 8px;
        min-height: 60px;
        padding: 8px 16px 6px;
    }

    .gl__tag {
        justify-self: center;
        margin-top: -4px;
    }

    .gl__tools,
    .gl__nav {
        gap: 6px;
    }

    .gl__progress {
        margin-right: 0;
    }

    .gl__tools :deep(.ib) {
        --ib-size: 38px;
        --ib-depth: 3px;
        border-radius: 11px;
    }
}

@media (max-width: 520px) {
    .gl__xp {
        display: none;
    }
}

/*
 * Phones, pages with a way back (level, manual, bestiary): ONE row of about
 * 56 px. The title tag sits small beside "volver" (no cord), and the rank
 * leaves the bar: the level's verdict and the map show it.
 */
@media (max-width: 720px) {
    .gl__bar--back {
        grid-template-columns: auto minmax(0, 1fr) auto;
        grid-template-areas: 'lead tag tools';
        min-height: 56px;
        padding: 8px 12px 6px;
    }

    .gl__bar--back .gl__tag {
        align-self: center;
        justify-self: start;
        margin-top: 0;
    }

    .gl__bar--back .gl__progress {
        display: none;
    }

    .gl__bar--back .gl__lead :deep(.ib) {
        --ib-size: 38px;
        --ib-depth: 3px;
        border-radius: 11px;
    }

    .gl__bar--back .gl__tag :deep(.ht) {
        animation: none;
    }

    .gl__bar--back .gl__tag :deep(.ht__cord) {
        display: none;
    }

    .gl__bar--back .gl__tag :deep(.ht__tag) {
        min-width: 0;
        padding: 0.15rem 0.55rem 0.2rem;
        border-radius: 9px;
        box-shadow: 0 2px 0 var(--ink);
    }

    .gl__bar--back .gl__tag :deep(.ht__hole) {
        display: none;
    }

    .gl__bar--back .gl__tag :deep(.ht__tag) {
        align-items: flex-start;
        text-align: left;
    }

    .gl__bar--back .gl__tag :deep(.ht__kicker) {
        max-width: 100%;
        overflow: hidden;
        font-size: 0.78rem;
    }

    .gl__bar--back .gl__tag :deep(.ht__text) {
        font-size: 0.86rem;
        line-height: 1.15;
    }
}
</style>
