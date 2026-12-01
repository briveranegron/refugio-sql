<script setup lang="ts">
withDefaults(defineProps<{ size?: number }>(), { size: 32 });
</script>

<template>
    <!-- Small lantern-moth mark (original): two soft wings around a glowing lamp. -->
    <svg
        :width="size"
        :height="size"
        viewBox="0 0 48 48"
        aria-hidden="true"
        class="shrink-0"
    >
        <circle cx="24" cy="27" r="16" class="fill-rf-lantern/25" />
        <path
            d="M22 20C14 8 4 12 6 22c1.6 7 9 8 16 4z"
            class="fill-[#cdbbe8] stroke-[#2b2540]"
            stroke-width="2.5"
            stroke-linejoin="round"
        />
        <path
            d="M26 20c8-12 18-8 16 2-1.6 7-9 8-16 4z"
            class="fill-[#cdbbe8] stroke-[#2b2540]"
            stroke-width="2.5"
            stroke-linejoin="round"
        />
        <rect
            x="18"
            y="18"
            width="12"
            height="20"
            rx="6"
            class="fill-rf-lantern stroke-[#2b2540]"
            stroke-width="2.5"
        />
        <path
            d="M21 12c1 2 2 4 3 6M27 12c-1 2-2 4-3 6"
            class="stroke-[#2b2540]"
            stroke-width="2.2"
            stroke-linecap="round"
            fill="none"
        />
        <circle cx="24" cy="28" r="3" fill="#fff6d8" />
    </svg>
</template>
