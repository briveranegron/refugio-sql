import { ref } from 'vue';
import type { PlayerSummary } from '../types';

/**
 * Latest known player summary. GameLayout seeds it from page props; the level
 * page updates it after a submission so the XP badge reacts without a reload.
 */
export const currentPlayer = ref<PlayerSummary | null>(null);
