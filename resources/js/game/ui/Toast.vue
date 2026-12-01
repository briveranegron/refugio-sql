<script setup lang="ts">
// Toast host: mount once (GameLayout does). Shows the useToast() queue as
// small taped notes; "discovery" toasts show the new dragon in a polaroid.
import GameIcon from './GameIcon.vue';
import RichText from './RichText.vue';
import { useToast } from './useToast';
import type { ToastKind } from './useToast';
import WashiTape from './WashiTape.vue';

const { toasts, dismiss, pause, resume } = useToast();

const ICON: Record<ToastKind, string> = {
    info: 'lantern',
    success: 'check',
    error: 'cross',
    discovery: 'sparkle',
};

const TAPE: Record<ToastKind, string> = {
    info: 'lilac',
    success: 'mint',
    error: 'rose',
    discovery: 'lantern',
};
</script>

<template>
    <div class="tst" role="status" aria-live="polite" aria-relevant="additions">
        <TransitionGroup name="tst">
            <div
                v-for="(toast, index) in toasts"
                :key="toast.id"
                class="tst__item"
                :class="`tst__item--${toast.kind}`"
                :style="{ '--tilt': index % 2 ? '0.8deg' : '-0.7deg' }"
                @mouseenter="pause(toast.id)"
                @mouseleave="resume(toast.id)"
                @focusin="pause(toast.id)"
                @focusout="resume(toast.id)"
            >
                <WashiTape
                    class="tst__tape"
                    :color="TAPE[toast.kind]"
                    :width="70"
                    :angle="index % 2 ? 4 : -4"
                />

                <div v-if="toast.image" class="tst__media">
                    <span class="tst__rays" aria-hidden="true" />
                    <figure class="tst__photo">
                        <img
                            :src="toast.image"
                            :alt="toast.imageAlt ?? ''"
                            width="84"
                            height="84"
                        />
                    </figure>
                </div>
                <span v-else class="tst__icon" aria-hidden="true">
                    <GameIcon
                        :name="toast.icon ?? ICON[toast.kind]"
                        :size="24"
                    />
                </span>

                <div class="tst__body">
                    <p class="tst__title">{{ toast.title }}</p>
                    <RichText
                        v-if="toast.text"
                        :text="toast.text"
                        as="p"
                        class="tst__text"
                    />
                </div>

                <button
                    type="button"
                    class="tst__close"
                    aria-label="Cerrar aviso"
                    @click="dismiss(toast.id)"
                >
                    <GameIcon name="cross" :size="14" />
                </button>
            </div>
        </TransitionGroup>
    </div>
</template>

<style scoped>
.tst {
    position: fixed;
    top: 78px;
    left: 50%;
    z-index: 60;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    width: min(440px, calc(100vw - 32px));
    transform: translateX(-50%);
    pointer-events: none;
}

.tst__item {
    position: relative;
    display: flex;
    align-items: center;
    gap: 0.8rem;
    width: 100%;
    padding: 0.85rem 2.4rem 0.8rem 0.9rem;
    border: 2.5px solid var(--ink);
    border-radius: var(--radius-card);
    background-color: #fffaf0;
    background-image:
        linear-gradient(var(--grid) 1px, transparent 1px),
        linear-gradient(90deg, var(--grid) 1px, transparent 1px);
    background-size: 18px 18px;
    box-shadow:
        0 4px 0 var(--ink),
        var(--shadow-float);
    color: var(--ink);
    pointer-events: auto;
    transform: rotate(var(--tilt, 0deg));
}

.tst__tape {
    position: absolute;
    top: -11px;
    left: 50%;
    margin-left: -35px;
}

.tst__icon {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    border: 2.5px solid var(--ink);
    border-radius: 50%;
    background: var(--mist);
}

.tst__item--success .tst__icon {
    background: var(--ok-bg);
    color: var(--ok);
}

.tst__item--error .tst__icon {
    background: var(--bad-bg);
    color: var(--bad);
}

.tst__item--discovery {
    background-color: #fff6d6;
    padding-top: 1rem;
    padding-bottom: 1rem;
}

.tst__media {
    position: relative;
    flex: none;
}

.tst__photo {
    position: relative;
    margin: 0;
    padding: 5px 5px 14px;
    background: #ffffff;
    border: 2px solid var(--ink);
    border-radius: 4px;
    box-shadow: 0 3px 0 var(--ink);
    transform: rotate(-4deg);
}

.tst__photo img {
    position: relative;
    display: block;
    width: 84px;
    height: 84px;
    border-radius: 2px;
    background: radial-gradient(circle at 50% 60%, #fff3c4, var(--mist));
}

.tst__rays {
    position: absolute;
    inset: -12px;
    border-radius: 50%;
    background: repeating-conic-gradient(
        rgba(255, 198, 90, 0.55) 0deg 12deg,
        transparent 12deg 30deg
    );
    animation: rf-spin 14s linear infinite;
}

.tst__body {
    min-width: 0;
}

.tst__title {
    font-family: var(--font-title);
    font-weight: 600;
    font-size: 1.05rem;
    line-height: 1.2;
}

.tst__item--discovery .tst__title {
    font-size: 1.2rem;
}

.tst__text {
    margin-top: 0.15rem;
    font-size: 0.95rem;
    color: var(--ink-soft);
}

.tst__close {
    position: absolute;
    top: 8px;
    right: 8px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    border: 2px solid var(--ink);
    border-radius: 8px;
    background: var(--paper);
    color: var(--ink);
    cursor: pointer;
}

.tst__close:hover {
    background: var(--paper-2);
}

/* Enter: pop; leave: fade and lift. Transform/opacity only. */
.tst-enter-active {
    animation: tst-in 420ms cubic-bezier(0.3, 1.5, 0.5, 1) both;
}

.tst-leave-active {
    transition:
        opacity 220ms ease,
        transform 220ms ease;
}

.tst-leave-to {
    opacity: 0;
    transform: translateY(-10px) rotate(var(--tilt, 0deg));
}

.tst-move {
    transition: transform 240ms ease;
}

@keyframes tst-in {
    0% {
        opacity: 0;
        transform: translateY(-14px) scale(0.85) rotate(var(--tilt, 0deg));
    }
    100% {
        opacity: 1;
        transform: translateY(0) scale(1) rotate(var(--tilt, 0deg));
    }
}

@media (prefers-reduced-motion: reduce) {
    .tst-enter-active {
        animation: rf-fade-in 200ms ease both;
    }

    .tst-leave-to {
        transform: rotate(var(--tilt, 0deg));
    }

    .tst-move {
        transition: none;
    }

    .tst__rays {
        animation: none;
    }
}

@media (max-width: 640px) {
    .tst {
        top: 70px;
    }
}
</style>
