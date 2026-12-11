// The diorama says what it is fetching, file by file (Stage.loads), so the loading card's thread
// is drawn from the same files the build counted (EventDetail.payload).

import { describe, expect, it, vi } from 'vitest';
import { eventPayload } from '../scripts/content/payload.ts';
import type { Character, EventDetail } from '../src/data/types';
import { loadingView, trackFiles } from '../src/loading';
import { createDioramaStage } from '../src/scene/dioramaStage';
import { QUALITY } from '../src/scene/quality';

const arrive = new Map<string, (ok: boolean) => void>();
const fetched = new Map<string, Promise<unknown>>();
/** A stand-in for the loader's cache: one promise per URL, finished by hand. */
const fakeLoad = (url: string) => {
  const key = url.replace(/^\//, '');
  if (!fetched.has(key)) fetched.set(key, new Promise((res, rej) => arrive.set(key, (ok) => (ok ? res({}) : rej(new Error('404'))))));
  return fetched.get(key)!;
};
vi.mock('../src/scene/models', () => ({ loadModel: (url: string) => fakeLoad(url), instantiate: () => { throw new Error('not in this test'); } }));
vi.mock('../src/scene/sets', () => ({ loadSet: (url: string) => fakeLoad(url) }));

const characters = new Map([
  ['bilbo', { id: 'bilbo', color: '#888', model: 'data/models/bilbo.glb' }],
  ['bert', { id: 'bert', color: '#888', model: 'data/models/troll.glb' }],
  ['tom', { id: 'tom', color: '#888', model: 'data/models/troll.glb' }],
] as [string, Character][]);
const event = {
  id: 'x', place: 'trollshaws', set: 'data/models/wood.glb', audioFiles: { en: { src: 'data/audio/x/en.mp3' } },
  tracks: [
    { characterId: 'bilbo', keyframes: [{ t: 0, x: 0, z: 0, action: 'idle' }] },
    { characterId: 'bert', keyframes: [{ t: 0, x: 1, z: 0, action: 'idle' }], becomes: [{ t: 0.5, model: 'data/models/stone.glb' }] },
    { characterId: 'tom', keyframes: [{ t: 0, x: 2, z: 0, action: 'idle' }] },
  ],
} as unknown as EventDetail;

const tick = () => new Promise((r) => setTimeout(r, 10));

describe("the diorama's loads", () => {
  it('name every file the payload counts, and each settles when its file arrives or fails', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const payload = eventPayload(event, (id) => characters.get(id)?.model, () => 100);
    const stage = createDioramaStage(event, characters, 'en', new Map(), { ...QUALITY.low, contactShadows: false }); // no canvas here
    expect([...stage.loads!.keys()].sort()).toEqual(payload.filter((p) => p.kind !== 'recording').map((p) => p.src).sort());

    const files = trackFiles(payload, stage.loads!);
    const progress = () => loadingView({ sinceMs: 0, files, ready: false }).progress;
    await tick();
    expect(progress()).toBe(0);
    arrive.get('data/models/troll.glb')!(true);
    await tick();
    expect(progress()).toBe(0.25);
    arrive.get('data/models/wood.glb')!(false);
    arrive.get('data/models/bilbo.glb')!(false);
    arrive.get('data/models/stone.glb')!(false);
    await tick();
    expect(progress()).toBe(1);
    await expect(stage.ready).resolves.toBeUndefined();
  });
});
