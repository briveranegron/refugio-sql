// v2 UI kit barrel: `import { ChunkyButton, PaperCard } from '@/game/ui/kit'`.

export { default as ChunkyButton } from './ChunkyButton.vue';
export { default as GameIcon } from './GameIcon.vue';
export { default as HangingTag } from './HangingTag.vue';
export { default as IconButton } from './IconButton.vue';
export { default as NotebookSpread } from './NotebookSpread.vue';
export { default as PaperCard } from './PaperCard.vue';
export { default as RankBadge } from './RankBadge.vue';
export { default as RichText } from './RichText.vue';
export { default as StarMeter } from './StarMeter.vue';
export { default as Toast } from './Toast.vue';
export { default as WashiTape } from './WashiTape.vue';
export { default as XpBar } from './XpBar.vue';
export { useToast } from './useToast';
export type { ToastKind, ToastOptions, DiscoveredSpecies } from './useToast';
export { setGameChrome } from './gameChrome';
export type { GameChrome } from './gameChrome';
export { rankForXp, rankOf, rankProgress, RANKS } from './ranks';
export type { RankInfo, RankKey, PlayerSummaryV2 } from './ranks';
export { play, useSound } from '../audio/sfx';
export type { SfxName } from '../audio/sfx';
