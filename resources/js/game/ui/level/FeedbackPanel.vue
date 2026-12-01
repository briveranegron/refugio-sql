<script setup lang="ts">
import { CircleCheck, CircleX, Sparkles } from '@lucide/vue';
import ResultDiff from '../../results/ResultDiff.vue';
import type { SubmitResponse } from '../../types';
import RichText from '../RichText.vue';

defineProps<{ response: SubmitResponse }>();
</script>

<template>
    <div
        class="flex flex-col gap-3 rounded-2xl border-2 p-4"
        :class="
            response.correct
                ? 'border-rf-moss bg-rf-moss-soft'
                : 'border-rf-ember bg-rf-ember-soft'
        "
    >
        <p class="flex items-start gap-2 font-display text-lg font-semibold">
            <CircleCheck
                v-if="response.correct"
                class="mt-0.5 size-6 shrink-0 text-rf-moss"
                aria-hidden="true"
            />
            <CircleX
                v-else
                class="mt-0.5 size-6 shrink-0 text-rf-ember"
                aria-hidden="true"
            />
            <span>
                <span class="sr-only">{{
                    response.correct ? 'Correcto: ' : 'Todavía no: '
                }}</span>
                <RichText :text="response.message" />
            </span>
        </p>

        <RichText
            v-if="response.error"
            as="p"
            :text="response.error"
            class="text-sm"
        />

        <div
            v-if="response.misconception"
            class="flex flex-col gap-1 rounded-xl bg-rf-surface p-3"
        >
            <p
                class="flex items-center gap-1.5 text-sm font-semibold text-rf-plum"
            >
                <Sparkles class="size-4" aria-hidden="true" />
                <RichText :text="response.misconception.title" />
            </p>
            <RichText
                as="p"
                :text="response.misconception.text"
                class="text-sm"
            />
        </div>

        <div v-if="response.diff" class="rounded-xl bg-rf-surface p-3">
            <ResultDiff :diff="response.diff" />
        </div>
    </div>
</template>
