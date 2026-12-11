// "Elrond Reads the Moon-letters" (#285), read as the site reads it: who is where at each passage
// (the scene's order, docs/ART.md "Lessons from the Unexpected Party"), what is in whose hands,
// and what is heard and thought only once there is something to hear or answer. Pure samplers on
// the real staging.

import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildContent } from '../scripts/content/build.ts';
import type { EventDetail } from '../src/data/types.ts';
import { modelAt, onTile, samplePose } from '../src/timeline.ts';
import { loadCharacter, vertices } from './helpers/model.ts';
import { expectInFrame, expectOnPhone, expectReadable } from './helpers/scene.ts';

const root = path.resolve(import.meta.dirname, '..');
const built = buildContent(path.join(root, 'content'));
const scene = built.details.find((d) => d.id === 'elrond-reads-the-moon-letters') as EventDetail;

const track = (id: string) => scene.tracks.find((t) => t.characterId === id)!;
const at = (id: string, t: number) => samplePose(track(id), t);
const passage = (id: string) => scene.narration.find((n) => n.id === id)!.t;
const endOf = (id: string) => scene.narration[scene.narration.findIndex((n) => n.id === id) + 1]?.t ?? 1;
const SAMPLES = Array.from({ length: 2001 }, (_, i) => i / 2000);
const between = (from: number, to: number) => SAMPLES.filter((t) => t >= from && t <= to);
const first = (is: (t: number) => boolean) => SAMPLES.find(is) ?? NaN;
const apart = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

/** What `id` holds at t: the model's own name, or '' for the usual one. */
const holds = (id: string, t: number) => modelAt(track(id), t)?.split('/').at(-1)?.replace('.glb', '') ?? '';
/** The carved stand on the lawn (scripts/models/blender/rivendell.py). */
const STAND = { x: -0.55, z: -1.55 };
const ALL = ['elrond', 'thorin', 'bilbo', 'gandalf'];
const thought = (id: string, re: RegExp) => first((t) => re.test(at(id, t).thought?.en ?? ''));

describe('the order of the scene', () => {
  it('valley: Thorin, Bilbo and Gandalf walk in from the south-east, and Elrond comes to meet them', () => {
    for (const id of ['thorin', 'bilbo', 'gandalf']) {
      const from = at(id, 0);
      expect(from.x + from.z, `${id} starts out on the path`).toBeGreaterThan(8);
      expect(between(0, endOf('valley')).some((t) => at(id, t).moving), id).toBe(true);
    }
    expect(apart(at('elrond', 0), STAND)).toBeGreaterThan(2);
    const met = between(0, endOf('valley')).filter((t) => !at('elrond', t).moving && !at('thorin', t).moving);
    expect(met.some((t) => apart(at('elrond', t), at('thorin', t)) < 1.8)).toBe(true);
  });

  it('swords: at the stand, Gandalf holds Glamdring and Thorin Orcrist, and Elrond names them', () => {
    const t = (passage('swords') + endOf('swords')) / 2;
    expect(holds('gandalf', t)).toBe('gandalf-glamdring');
    expect(holds('thorin', t)).toBe('thorin-orcrist');
    for (const id of ['gandalf', 'thorin', 'elrond']) {
      expect(at(id, t).moving, id).toBe(false);
      expect(apart(at(id, t), STAND), id).toBeLessThan(1.4);
    }
    expect(between(passage('swords'), endOf('swords')).some((s) => at('elrond', s).action === 'talk')).toBe(true);
    for (const id of ['gandalf', 'thorin']) expect(holds(id, passage('valley')), id).toBe('');
  });

  it('map: Thorin hands Elrond the map from within reach, and Elrond holds it up', () => {
    const takes = first((t) => holds('elrond', t) === 'elrond-map');
    expect(takes).toBeGreaterThan(passage('map'));
    expect(takes).toBeLessThan(endOf('map'));
    expect(holds('thorin', takes - 0.01), 'Thorin had it').toBe('thorin-map');
    expect(holds('thorin', takes + 0.005), 'and has given it up').toBe('');
    expect(apart(at('thorin', takes), at('elrond', takes))).toBeLessThan(1);
  });

  it('letters: the runes come out, and all four lean in to look', () => {
    const shine = first((t) => holds('elrond', t) === 'elrond-moon-letters');
    expect(shine).toBeGreaterThanOrEqual(passage('letters'));
    expect(shine).toBeLessThan(endOf('letters') - 0.1);
    for (const id of ['thorin', 'bilbo', 'gandalf']) {
      const after = at(id, endOf('letters'));
      expect(apart(after, at('elrond', endOf('letters'))), `${id} is closer`)
        .toBeLessThan(apart(at(id, passage('letters')), at('elrond', passage('letters'))));
    }
    for (const id of ALL) expect(apart(at(id, endOf('letters')), STAND), id).toBeLessThan(1.5);
  });

  it('message: Elrond reads them aloud from the map', () => {
    for (const t of between(passage('message') + 0.01, endOf('message') - 0.01)) {
      expect(holds('elrond', t), `${t}`).toBe('elrond-moon-letters');
      expect(at('elrond', t).action, `${t}`).toBe('talk');
    }
  });

  it('durin: Thorin explains it, with the map back in his hands', () => {
    const t = (passage('durin') + 1) / 2;
    expect(at('thorin', t).action).toBe('talk');
    expect(holds('thorin', t)).toBe('thorin-map');
    expect(holds('elrond', t)).toBe('');
  });

  it('durin: the map is already back in Thorin\'s hands as the passage begins', () => {
    expect(holds('thorin', passage('durin'))).toBe('thorin-map');
    expect(holds('elrond', passage('durin'))).toBe('');
  });
});

describe('what is seen', () => {
  const NAMED: Record<string, string[]> = {
    valley: ['thorin', 'bilbo', 'gandalf'], swords: ['elrond', 'thorin', 'gandalf'], map: ['elrond', 'thorin'],
    letters: ALL, message: ALL, durin: ['thorin'],
  };

  it('names every passage', () => expect(Object.keys(NAMED)).toEqual(scene.narration.map((n) => n.id)));

  it.each(Object.entries(NAMED))('%s: whoever it names is in frame, and whole on a phone', (id, ids) => {
    // at the passage's own moment, and once its action is under way
    for (const t of [passage(id), (passage(id) + endOf(id)) / 2]) {
      expectInFrame(scene, t, ids);
      expectOnPhone(scene, t, ids);
    }
  });

  it('every shot after the arrival is written for a phone, close enough to tell them apart', () => {
    expect(scene.camera!.length).toBeGreaterThan(0);
    for (const k of scene.camera!) expect(k.portrait, `camera at ${k.t}`).toBeDefined();
    for (const k of scene.camera!.filter((c) => c.t >= passage('swords'))) expect(k.portrait!, `camera at ${k.t}`).toBeLessThan(3.5);
  });

  it('everyone is on the tile throughout', () => {
    for (const id of ALL) for (const t of between(0, 1)) expect(onTile(at(id, t)), `${id} at ${t}`).toBe(true);
  });
});

describe('what is heard and thought', () => {
  const cues = () => scene.sound ?? [];

  it('is the swords coming out and the letters shining, each in somebody\'s hands (lesson 2)', () => {
    expect(cues().map((c) => c.cue)).toEqual(['clang', 'clang', 'chime']);
    const [one, two, chime] = cues();
    expect(Math.abs(one.t - first((t) => holds('gandalf', t) === 'gandalf-glamdring'))).toBeLessThan(0.005);
    expect(Math.abs(two.t - first((t) => holds('thorin', t) === 'thorin-orcrist'))).toBeLessThan(0.005);
    expect(Math.abs(chime.t - first((t) => holds('elrond', t) === 'elrond-moon-letters'))).toBeLessThan(0.005);
  });

  it('comes after what it answers (lesson 3)', () => {
    expect(thought('elrond', /Gondolin/)).toBeGreaterThan(thought('thorin', /blades/));
    expect(thought('thorin', /blades/)).toBeGreaterThanOrEqual(passage('swords'));
    const shine = first((t) => holds('elrond', t) === 'elrond-moon-letters');
    for (const [id, re] of [['thorin', /never saw/], ['bilbo', /see them/], ['gandalf', /Luck/]] as const) {
      expect(thought(id, re), id).toBeGreaterThan(shine);
    }
    expect(thought('thorin', /Durin's Day/)).toBeGreaterThanOrEqual(passage('durin'));
  });

  it('has Elrond greet them only once they have reached him (lesson 3)', () => {
    const t = thought('elrond', /Weary travellers/);
    for (const id of ['thorin', 'bilbo', 'gandalf']) expect(apart(at(id, t), at('elrond', t)), id).toBeLessThan(3);
  });

  // Seen from above and before him: a sheet below the middle of his head leaves his face clear.
  it.each(['idle', 'talk'])('holds the moon-letters below his face as he reads (%s)', async (clip) => {
    const model = await loadCharacter('elrond', 'elrond-moon-letters');
    const mixer = new THREE.AnimationMixer(model.scene);
    mixer.clipAction(model.clips.find((c) => c.name === clip)!).play();
    for (const f of [0, 0.25, 0.5, 0.75]) {
      mixer.setTime(model.clips.find((c) => c.name === clip)!.duration * f);
      const vs = vertices(model.scene);
      const head = vs.filter((v) => v.bone === 'head').map((v) => v.p.y);
      const sheet = Math.max(...vs.filter((v) => v.bone === 'prop').map((v) => v.p.y));
      expect(head.length).toBeGreaterThan(0);
      expect(sheet, `at ${f}`).toBeLessThan((Math.min(...head) + Math.max(...head)) / 2);
    }
  });

  it('can be read muted', () => expectReadable(scene));
});
