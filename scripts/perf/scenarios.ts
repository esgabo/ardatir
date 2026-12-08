// What `npm run perf` visits. Each says its quality, so nothing is ever guessed from swiftshader's
// processor, and `audio=off`, so a visit that fetches a recording anyway is caught.

import { QUALITIES, type Quality } from '../../src/scene/quality.ts';
import { PROFILES, type Profile } from './profiles.ts';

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

const event = (id: string, quality: Quality) => scenario(`${id}-${quality}`, 'event', `#/event/${id}?t=0`, quality);
const party = (quality: Quality) => event('unexpected-party', quality);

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

/**
 * All of them, or what `--only` names: a staged event's id is that event at every quality (the scene
 * review's performance item, docs/ART.md), anything else one scenario by name. `events` are the
 * ids that can be watched.
 */
export function pickScenarios(only: string | undefined, events: readonly string[] = []): readonly Scenario[] {
  if (only === undefined) return SCENARIOS;
  if (events.includes(only)) return QUALITIES.map((q) => event(only, q));
  const found = SCENARIOS.filter((s) => s.name === only);
  if (!found.length) throw new Error(`no scenario or staged event "${only}"; the scenarios are: ${SCENARIOS.map((s) => s.name).join(', ')}`);
  return found;
}

export interface Plan {
  /** The profiles the scenarios are measured on. */
  measure: Profile[];
  scenarios: readonly Scenario[];
  /** The profiles the smoke checks (smoke.ts) run on. */
  smoke: Profile[];
}

/** What `--only` and `--profile` ask for. `--only smoke` is the smoke checks alone. */
export function plan(only: string | undefined, profile: string | undefined, events: readonly string[] = []): Plan {
  const profiles = Object.values(PROFILES).filter((p) => profile === undefined || p.name === profile);
  if (!profiles.length) throw new Error(`no profile "${profile}"; there are: ${Object.keys(PROFILES).join(', ')}`);
  if (only === 'smoke') return { measure: [], scenarios: [], smoke: profiles };
  const scenarios = pickScenarios(only, events);
  const measure = profiles.filter((p) => p.measures);
  if (only !== undefined && !measure.length) {
    throw new Error(`${profile} runs the smoke checks only (--only smoke); scenarios are measured on: ${Object.values(PROFILES).filter((p) => p.measures).map((p) => p.name).join(', ')}`);
  }
  return { measure, scenarios, smoke: only === undefined ? profiles : [] };
}

export interface Visit { profile: Profile; scenario: Scenario }

/**
 * What `--counts` visits, the gate CI runs (#199): every staged event at every quality on the
 * laptop and at `low` on the phone (its portrait framing can hold what the laptop's does not, and
 * `low` is the tightest ceiling), and the views that are not events. `--only` and `--profile`
 * narrow it.
 */
export function countVisits(only: string | undefined, profile: string | undefined, events: readonly string[]): Visit[] {
  if (only === 'smoke') throw new Error('the smoke checks count nothing: leave out --counts');
  if (!events.length) throw new Error('there is no staged event to count');
  const all = events.flatMap((id) => QUALITIES.map((q) => event(id, q)));
  const views = SCENARIOS.filter((s) => s.kind !== 'event');
  const scenarios = only === undefined ? [...all, ...views] : pickScenarios(only, events);
  const phone = new Set(events.map((id) => `${id}-low`));
  const visits = [
    ...scenarios.map((scenario) => ({ profile: PROFILES.laptop, scenario })),
    ...scenarios.filter((s) => phone.has(s.name)).map((scenario) => ({ profile: PROFILES['android-mid'], scenario })),
  ].filter((v) => profile === undefined || v.profile.name === profile);
  if (!visits.length) throw new Error(`nothing to count on "${profile}"; the counts are read on laptop and android-mid`);
  return visits;
}
