// What `npm run perf` visits. Each says its quality, so nothing is ever guessed from swiftshader's
// processor, and `audio=off`, so a visit that fetches a recording anyway is caught.

import type { Quality } from '../../src/scene/quality.ts';

export interface Scenario {
  name: string;
  /** What is measured against which time target. */
  kind: 'front' | 'event' | 'world' | 'arc';
  quality: Quality;
  hash: string;
}

function scenario(name: string, kind: Scenario['kind'], route: string, quality: Quality): Scenario {
  return { name, kind, quality, hash: `${route}${route.includes('?') ? '&' : '?'}quality=${quality}&audio=off` };
}

const party = (quality: Quality) => scenario(`unexpected-party-${quality}`, 'event', '#/event/unexpected-party?t=0', quality);

export const SCENARIOS: readonly Scenario[] = [
  scenario('front-door', 'front', '#/', 'medium'),
  party('low'),
  party('medium'),
  party('high'),
  scenario('roast-mutton', 'event', '#/event/roast-mutton', 'medium'),
  scenario('battle-of-five-armies', 'event', '#/event/battle-of-five-armies', 'medium'),
  scenario('world-erebor', 'world', '#/world/middle-earth/third-age/2941?focus=erebor', 'medium'),
  scenario('quest-of-erebor', 'arc', '#/arc/the-quest-of-erebor', 'medium'),
];

/** All of them, or the one `--only` names. */
export function pickScenarios(only: string | undefined): readonly Scenario[] {
  if (only === undefined) return SCENARIOS;
  const found = SCENARIOS.filter((s) => s.name === only);
  if (!found.length) throw new Error(`no scenario "${only}"; there are: ${SCENARIOS.map((s) => s.name).join(', ')}`);
  return found;
}
