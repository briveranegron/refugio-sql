<script setup lang="ts">
import { computed } from 'vue';
import { parseRichText } from './richText';

const props = withDefaults(defineProps<{ text: string; as?: string }>(), {
    as: 'span',
});

const segments = computed(() => parseRichText(props.text));
</script>

<template>
    <component :is="as">
        <template v-for="(segment, i) in segments" :key="i">
            <code v-if="segment.kind === 'code'" class="rf-code">{{
                segment.value
            }}</code>
            <template v-else>{{ segment.value }}</template>
        </template>
    </component>
</template>
