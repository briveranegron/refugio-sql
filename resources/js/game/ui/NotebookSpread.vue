<script setup lang="ts">
// The open field notebook: moss cloth cover, two grid-paper pages and a
// spiral between them. Below 900 px the pages stack (spiral on top).
withDefaults(
    defineProps<{
        /** Red notebook margin on the right page (the query page). */
        marginRight?: boolean;
        marginLeft?: boolean;
        leftLabel?: string;
        rightLabel?: string;
        /** Tighter pages and a narrower spiral (the level screen). */
        dense?: boolean;
    }>(),
    {
        dense: false,
        marginRight: true,
        marginLeft: false,
        leftLabel: 'Diario',
        rightLabel: 'Tu consulta',
    },
);
</script>

<template>
    <div class="nb rf-cloth" :class="{ 'nb--dense': dense }">
        <div class="nb__pages">
            <section
                class="nb__page nb__page--left rf-paper"
                :class="{ 'rf-paper-margin': marginLeft }"
                :aria-label="leftLabel"
            >
                <slot name="left" />
            </section>
            <div class="nb__spine" aria-hidden="true" />
            <section
                class="nb__page nb__page--right rf-paper"
                :class="{ 'rf-paper-margin': marginRight }"
                :aria-label="rightLabel"
            >
                <slot name="right" />
            </section>
        </div>
    </div>
</template>

<style scoped>
.nb {
    padding: 14px;
}

.nb__pages {
    position: relative;
    z-index: 1;
    display: grid;
    grid-template-columns: minmax(0, 1fr) 26px minmax(0, 1fr);
}

.nb__page {
    min-width: 0;
    padding: 1.25rem 1.25rem 1.5rem;
    box-shadow: 0 2px 0 rgba(43, 37, 64, 0.25);
}

.nb__page--left {
    border-radius: 12px 4px 4px 12px;
    box-shadow:
        inset -22px 0 24px -20px rgba(43, 37, 64, 0.38),
        0 2px 0 rgba(43, 37, 64, 0.25);
}

.nb__page--right {
    --margin-x: 34px;
    padding-left: calc(34px + 1rem);
    border-radius: 4px 12px 12px 4px;
    box-shadow:
        inset 22px 0 24px -20px rgba(43, 37, 64, 0.38),
        0 2px 0 rgba(43, 37, 64, 0.25);
}

.nb__page--left.rf-paper-margin {
    --margin-x: 34px;
    padding-left: calc(34px + 1rem);
}

.nb__spine {
    margin: 0 -6px;
    position: relative;
    z-index: 2;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='38' height='30'%3E%3Ccircle cx='6' cy='15' r='3' fill='%232b2540' opacity='.5'/%3E%3Ccircle cx='32' cy='15' r='3' fill='%232b2540' opacity='.5'/%3E%3Crect x='4' y='11' width='30' height='8' rx='4' fill='%23d9cdf0' stroke='%232b2540' stroke-width='2'/%3E%3Crect x='8' y='12.6' width='20' height='2' rx='1' fill='%23ffffff' opacity='.75'/%3E%3C/svg%3E");
    background-repeat: repeat-y;
    background-position: center 10px;
    background-size: 38px 30px;
}

/* Dense: less air, a narrower spiral. */
.nb--dense {
    padding: 10px;
}

.nb--dense .nb__pages {
    grid-template-columns: minmax(0, 1fr) 18px minmax(0, 1fr);
}

.nb--dense .nb__page {
    padding: 0.75rem 1rem 0.85rem;
}

.nb--dense .nb__page--right {
    --margin-x: 28px;
    padding-left: calc(28px + 0.85rem);
}

.nb--dense .nb__spine {
    margin: 0 -5px;
    background-position: center 8px;
    background-size: 28px 22px;
}

@media (max-width: 899px) {
    .nb {
        padding: 10px;
        border-radius: 18px;
    }

    .nb__pages {
        grid-template-columns: minmax(0, 1fr);
        grid-template-rows: auto 26px auto;
    }

    .nb__page,
    .nb--dense .nb__page {
        padding: 0.85rem 0.75rem 1rem;
    }

    .nb--dense .nb__pages {
        grid-template-columns: minmax(0, 1fr);
        grid-template-rows: auto 20px auto;
    }

    .nb__page--left,
    .nb__page--right {
        border-radius: 10px;
        box-shadow: 0 2px 0 rgba(43, 37, 64, 0.25);
    }

    .nb__page--right,
    .nb__page--left.rf-paper-margin,
    .nb--dense .nb__page--right {
        --margin-x: 24px;
        padding-left: calc(24px + 0.7rem);
    }

    .nb__spine {
        margin: -6px 0;
        background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='30' height='38'%3E%3Ccircle cx='15' cy='6' r='3' fill='%232b2540' opacity='.5'/%3E%3Ccircle cx='15' cy='32' r='3' fill='%232b2540' opacity='.5'/%3E%3Crect x='11' y='4' width='8' height='30' rx='4' fill='%23d9cdf0' stroke='%232b2540' stroke-width='2'/%3E%3Crect x='12.6' y='8' width='2' height='20' rx='1' fill='%23ffffff' opacity='.75'/%3E%3C/svg%3E");
        background-repeat: repeat-x;
        background-position: 10px center;
        background-size: 30px 38px;
    }

    .nb--dense .nb__spine {
        margin: -5px 0;
        background-size: 24px 30px;
    }
}
</style>
