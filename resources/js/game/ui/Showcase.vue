<script setup lang="ts">
// QA sheet for the v2 UI kit (not routed). Mount it anywhere, e.g. temporarily
// from a page, to eyeball every shared component and sound in one place.
import { ref } from 'vue';
import { play, useSound } from '../audio/sfx';
import type { SfxName } from '../audio/sfx';
import ChunkyButton from './ChunkyButton.vue';
import GameIcon from './GameIcon.vue';
import HangingTag from './HangingTag.vue';
import IconButton from './IconButton.vue';
import NotebookSpread from './NotebookSpread.vue';
import PaperCard from './PaperCard.vue';
import RankBadge from './RankBadge.vue';
import { rankForXp, RANKS } from './ranks';
import RichText from './RichText.vue';
import StarMeter from './StarMeter.vue';
import Toast from './Toast.vue';
import { useToast } from './useToast';
import WashiTape from './WashiTape.vue';
import XpBar from './XpBar.vue';

const ICONS = [
    'back',
    'sound-on',
    'sound-off',
    'manual',
    'bestiary',
    'hint',
    'clipboard',
    'check',
    'cross',
    'star',
    'star-empty',
    'lantern',
    'lock',
    'paw',
    'map',
    'egg',
    'heart',
    'sparkle',
    'user',
    'logout',
];

const SOUNDS: SfxName[] = [
    'pop',
    'chime',
    'bonk',
    'click',
    'whoosh',
    'sparkle',
    'hatch',
    'select',
    'error',
    'fanfare',
    'discover',
    'hop',
    'hop2',
    'confirm',
    'hint',
    'open',
    'close',
    'tick',
];

const sound = useSound();
const toast = useToast();

const xp = ref(40);
const stars = ref(2);
const replayStars = ref(false);
const loading = ref(false);

function addXp(amount: number): void {
    xp.value = Math.max(0, xp.value + amount);
}

function animateStars(): void {
    replayStars.value = false;
    requestAnimationFrame(() => {
        replayStars.value = true;
    });
}

function fakeLoad(): void {
    loading.value = true;
    window.setTimeout(() => (loading.value = false), 1500);
}

function discover(): void {
    toast.discover({ name: 'Brasilla', image: '/dragones/brasilla.svg' });
}
</script>

<template>
    <div class="rf-game rf-sky min-h-dvh px-4 py-8">
        <div class="mx-auto flex max-w-5xl flex-col gap-10">
            <header class="flex flex-wrap items-end gap-6">
                <h1 class="rf-title-outline text-5xl">Refugio SQL</h1>
                <p class="rf-hand text-xl text-rf-mist">
                    un refugio de dragoncitos que se cuida con SQL
                </p>
            </header>

            <!-- Buttons -->
            <PaperCard title="ChunkyButton" icon="star" tape="top" :tilt="-0.6">
                <div class="flex flex-wrap items-center gap-4">
                    <ChunkyButton size="lg" icon="paw">
                        ¡Llamar a los dragones!
                    </ChunkyButton>
                    <ChunkyButton variant="secondary" icon-right="back">
                        Secundario
                    </ChunkyButton>
                    <ChunkyButton variant="hint" icon="hint">
                        Pista · quedan 2
                    </ChunkyButton>
                    <ChunkyButton variant="paper" size="sm" icon="manual">
                        Manual
                    </ChunkyButton>
                    <ChunkyButton :loading="loading" @click="fakeLoad">
                        Cargando…
                    </ChunkyButton>
                    <ChunkyButton disabled>Desactivado</ChunkyButton>
                </div>
            </PaperCard>

            <!-- Icon buttons and icons -->
            <PaperCard
                title="IconButton y GameIcon"
                tape="corner"
                tape-color="mint"
                :tilt="0.8"
            >
                <div class="mb-4 flex flex-wrap items-center gap-3">
                    <IconButton icon="back" label="Volver al mapa" size="sm" />
                    <IconButton icon="manual" label="Manual" />
                    <IconButton icon="bestiary" label="Bestiario" current />
                    <IconButton
                        :icon="sound.enabled.value ? 'sound-on' : 'sound-off'"
                        label="Efectos de sonido"
                        :pressed="sound.enabled.value"
                        :sound="false"
                        @click="sound.toggle()"
                    />
                    <IconButton
                        icon="hint"
                        label="Pista"
                        variant="hint"
                        size="lg"
                    />
                    <IconButton icon="lock" label="Bloqueado" disabled />
                </div>
                <ul class="grid grid-cols-5 gap-3 sm:grid-cols-10">
                    <li
                        v-for="name in ICONS"
                        :key="name"
                        class="flex flex-col items-center gap-1 text-xs text-rf-ink-soft"
                    >
                        <GameIcon :name="name" :size="32" :label="name" />
                        {{ name }}
                    </li>
                </ul>
            </PaperCard>

            <!-- Tags -->
            <section class="flex flex-wrap items-start gap-8">
                <HangingTag kicker="El criadero · 1" text="Primer vistazo" />
                <HangingTag
                    text="Los nidos"
                    color="leaf"
                    size="lg"
                    :cord="30"
                />
                <HangingTag text="La niebla" color="mist" size="sm" />
                <HangingTag
                    text="Sin balanceo"
                    color="lantern"
                    :swing="false"
                />
            </section>

            <!-- Cards -->
            <div class="grid gap-8 md:grid-cols-3">
                <PaperCard
                    title="Tu encargo"
                    icon="clipboard"
                    tape="top"
                    :tilt="-1"
                >
                    <RichText
                        as="p"
                        text="Muestra el `nombre` de los dragones que viven en el nido `bosque`."
                    />
                </PaperCard>
                <PaperCard
                    variant="note"
                    tape="corner"
                    tape-color="rose"
                    :tilt="1.1"
                >
                    <p class="rf-hand text-lg">
                        Ojo: <code class="rf-code">NULL</code> no es igual a
                        nada, ni siquiera a sí mismo.
                    </p>
                </PaperCard>
                <PaperCard :tilt="0.6">
                    <p class="rf-eyebrow">Sin cinta</p>
                    <p class="rf-narration mt-2">
                        La niebla baja despacio por el valle…
                    </p>
                </PaperCard>
            </div>

            <!-- Progress -->
            <PaperCard
                title="Rango, XP y estrellas"
                icon="lantern"
                :tilt="-0.4"
            >
                <div class="flex flex-wrap items-center gap-6">
                    <RankBadge
                        v-for="r in RANKS"
                        :key="r.key"
                        :rank="rankForXp(r.from)"
                        tone="paper"
                    />
                </div>
                <div
                    class="mt-5 flex flex-wrap items-center gap-4 rounded-xl bg-rf-sky-1 p-4"
                >
                    <RankBadge :xp="xp" tone="sky" />
                    <XpBar :xp="xp" tone="sky" />
                    <ChunkyButton size="sm" @click="addXp(20)"
                        >+20 XP</ChunkyButton
                    >
                    <ChunkyButton size="sm" variant="paper" @click="addXp(-20)">
                        −20 XP
                    </ChunkyButton>
                </div>
                <div class="mt-5 flex flex-wrap items-center gap-4">
                    <XpBar :xp="xp" tone="paper" />
                    <StarMeter :value="stars" :animate="replayStars" sound />
                    <StarMeter :value="1" :size="18" />
                    <ChunkyButton
                        size="sm"
                        variant="secondary"
                        @click="
                            stars = (stars + 1) % 4;
                            animateStars();
                        "
                    >
                        Cambiar estrellas
                    </ChunkyButton>
                </div>
            </PaperCard>

            <!-- Toasts and sounds -->
            <PaperCard
                title="Toast y sonidos"
                icon="sparkle"
                tape="top"
                tape-color="lilac"
            >
                <div class="flex flex-wrap gap-3">
                    <ChunkyButton size="sm" @click="discover"
                        >Descubrir especie</ChunkyButton
                    >
                    <ChunkyButton
                        size="sm"
                        variant="secondary"
                        @click="
                            toast.push({
                                kind: 'success',
                                title: '¡Guardado!',
                                text: 'Tu progreso está a salvo.',
                            })
                        "
                    >
                        Éxito
                    </ChunkyButton>
                    <ChunkyButton
                        size="sm"
                        variant="paper"
                        @click="
                            toast.push({
                                kind: 'error',
                                title: 'Algo falló',
                                text: 'Revisa la coma antes de `FROM`.',
                            })
                        "
                    >
                        Error
                    </ChunkyButton>
                    <ChunkyButton
                        size="sm"
                        variant="paper"
                        @click="
                            toast.push({
                                title: 'Lumo dice',
                                text: 'Las luciérnagas ya están despiertas.',
                            })
                        "
                    >
                        Info
                    </ChunkyButton>
                </div>
                <div class="mt-4 flex flex-wrap gap-2">
                    <ChunkyButton
                        v-for="name in SOUNDS"
                        :key="name"
                        size="sm"
                        variant="paper"
                        :sound="false"
                        @click="play(name)"
                    >
                        {{ name }}
                    </ChunkyButton>
                </div>
            </PaperCard>

            <!-- Washi swatches -->
            <section class="flex flex-wrap gap-6">
                <WashiTape color="lantern" />
                <WashiTape color="mint" pattern="dots" :angle="3" />
                <WashiTape color="lilac" pattern="plain" />
                <WashiTape color="rose" :angle="5" />
                <WashiTape color="sky" pattern="dots" />
            </section>

            <!-- Notebook -->
            <NotebookSpread>
                <template #left>
                    <h2 class="rf-title text-2xl">Diario</h2>
                    <p class="rf-narration mt-3">
                        Las crías de dragón se acurrucan junto al farolillo.
                    </p>
                </template>
                <template #right>
                    <h2 class="rf-hand text-2xl">Tu consulta</h2>
                    <pre class="mt-3 font-mono text-sm">
SELECT nombre FROM dragones;</pre>
                </template>
            </NotebookSpread>
        </div>

        <Toast />
    </div>
</template>
