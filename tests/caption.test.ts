import { describe, expect, it } from 'vitest';
import { captionAt } from '../src/caption';

// Variant B (#190): the first passage is there as the loading card leaves, in the scene's own caption.
const first = { en: 'It began with a knock.' };
const at = (index: number, progress: number, text = first.en) => ({ index, progress, segment: { text: { en: text } } });
const caption = (c: Partial<Parameters<typeof captionAt>[0]>) =>
  captionAt({ playing: false, playhead: 0, seg: null, first, lang: 'en', ...c });

describe('the caption', () => {
  it('holds the whole first passage while the scene waits at its opening', () => {
    expect(caption({ seg: at(0, 0) })).toEqual({ text: 'It began with a knock.', shown: 1 });
    // A first passage placed a little after the start is there already.
    expect(caption({ seg: null })).toEqual({ text: 'It began with a knock.', shown: 1 });
  });

  it('play does not blank the first passage and type it out again', () => {
    expect(caption({ playing: true, playhead: 0.5, seg: at(0, 0.1) })).toEqual({ text: 'It began with a knock.', shown: 1 });
    expect(caption({ playing: true, playhead: 0, seg: null })).toEqual({ text: 'It began with a knock.', shown: 1 });
  });

  it('later passages are revealed as they are read', () => {
    const c = caption({ playing: true, playhead: 20, seg: at(1, 0.425, 'Then another.') });
    expect(c).toEqual({ text: 'Then another.', shown: 0.5 });
  });

  it('a deep link past the opening shows the passage of its own moment', () => {
    expect(caption({ playhead: 40, seg: at(2, 1, 'Much later.') })).toEqual({ text: 'Much later.', shown: 1 });
  });

  it('with no narration it still asks for play', () => {
    expect(caption({ first: undefined })).toEqual({ text: 'Press play to begin', shown: 1 });
  });
});
