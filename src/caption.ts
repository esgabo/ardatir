// What the narration caption says at the playhead (variant B, #190): the first passage is there, whole,
// as the loading card leaves, and stays while the scene waits at its opening. Pure.

import type { Lang, LocalizedText } from './data/types';
import type { SegmentState } from './eventClock';
import { t as ui, tr } from './i18n';

export interface CaptionState {
  playing: boolean;
  /** Seconds of narration. */
  playhead: number;
  seg: Pick<SegmentState, 'index' | 'progress'> & { segment: { text: LocalizedText } } | null;
  /** The telling's first passage, if it has any words. */
  first: LocalizedText | undefined;
  lang: Lang;
}

/** The words, and how much of them has been reached, 0 → 1. */
export function captionAt({ playing, playhead, seg, first, lang }: CaptionState): { text: string; shown: number } {
  // Already read as the card left: play must not take it back and type it out again.
  if (seg?.index === 0 || (!seg && first)) return { text: tr(seg?.segment.text ?? first, lang), shown: 1 };
  if (!playing && playhead === 0) return { text: ui('pressPlay', lang), shown: 1 };
  // Speech usually ends a little before the next passage starts, so finish revealing early.
  return seg ? { text: tr(seg.segment.text, lang), shown: Math.min(seg.progress / 0.85, 1) } : { text: '', shown: 1 };
}
