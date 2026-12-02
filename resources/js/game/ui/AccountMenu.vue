<script setup lang="ts">
// Guests' single account button in the top bar ("Guardar progreso"): a
// small paper menu with "Crear cuenta" and "Ya tengo cuenta". It replaces
// the two separate "Entrar" / "Guardar progreso" buttons (less noise).
// Esc or a click outside closes it.
import { onBeforeUnmount, onMounted, ref, useId } from 'vue';
import { login, register } from '@/routes';
import ChunkyButton from './ChunkyButton.vue';
import IconButton from './IconButton.vue';

withDefaults(defineProps<{ compact?: boolean }>(), { compact: false });

const open = ref(false);
const root = ref<HTMLElement | null>(null);
const menuId = `account-menu-${useId()}`;

function toggle(): void {
    open.value = !open.value;
}

function onDocumentPointer(event: PointerEvent): void {
    if (open.value && !root.value?.contains(event.target as Node)) {
        open.value = false;
    }
}

function onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && open.value) {
        event.stopPropagation();
        open.value = false;
        root.value?.querySelector<HTMLElement>('[aria-controls]')?.focus();
    }
}

onMounted(() => document.addEventListener('pointerdown', onDocumentPointer));
onBeforeUnmount(() =>
    document.removeEventListener('pointerdown', onDocumentPointer),
);
</script>

<template>
    <div ref="root" class="am" @keydown="onKeydown">
        <IconButton
            v-if="compact"
            icon="user"
            label="Guardar progreso"
            :aria-expanded="open"
            :aria-controls="menuId"
            @click="toggle"
        />
        <ChunkyButton
            v-else
            variant="secondary"
            size="sm"
            icon="user"
            :aria-expanded="open"
            :aria-controls="menuId"
            @click="toggle"
        >
            Guardar progreso
        </ChunkyButton>

        <Transition name="am-menu">
            <div v-if="open" :id="menuId" class="am__menu">
                <p class="am__note rf-hand">
                    Con una cuenta, tu progreso te sigue a cualquier
                    dispositivo.
                </p>
                <ChunkyButton
                    :href="register.url()"
                    variant="secondary"
                    size="sm"
                    block
                >
                    Crear cuenta
                </ChunkyButton>
                <ChunkyButton
                    :href="login.url()"
                    variant="paper"
                    size="sm"
                    block
                >
                    Ya tengo cuenta: entrar
                </ChunkyButton>
            </div>
        </Transition>
    </div>
</template>

<style scoped>
.am {
    position: relative;
}

.am__menu {
    position: absolute;
    top: calc(100% + 10px);
    right: 0;
    z-index: 60;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    width: 15.5rem;
    padding: 0.75rem;
    border: 2.5px solid var(--ink);
    border-radius: 12px;
    background: var(--paper);
    box-shadow:
        0 4px 0 var(--ink),
        0 18px 30px -12px rgba(20, 10, 45, 0.7);
}

/* On paper the buttons need no sky rim (the top bar adds one). */
.am .am__menu :deep(.cb) {
    outline: none;
}

.am .am__menu :deep(.cb:focus-visible) {
    outline: 3px solid var(--hint);
    outline-offset: 3px;
}

.am__note {
    font-size: 1rem;
    line-height: 1.25;
    color: var(--ink-soft);
}

.am-menu-enter-active,
.am-menu-leave-active {
    transition:
        opacity 160ms ease-out,
        transform 160ms ease-out;
}

.am-menu-enter-from,
.am-menu-leave-to {
    opacity: 0;
    transform: translateY(-4px);
}

@media (prefers-reduced-motion: reduce) {
    .am-menu-enter-from,
    .am-menu-leave-to {
        transform: none;
    }
}
</style>
