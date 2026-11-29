// Family trees (docs/DESIGN.md §3.6): how two people are related, drawn as a shape. One life at
// the centre, generations as bands — the centre's band lit, parents above, children below — and
// the lines grafted in with `also=` beside it. A tree has no time axis: its rows are generations
// counted from the centre, and a date is writing on a card, never a position. Lanes own time
// (§3.2) and hand off to here; every card hands back with *Follow their life →*.
//
// The arithmetic is all in kinGraph.ts (pure, tested): who stands in which band, which bands
// collapse, how far a single-child line runs, and the warm words for a relation. This file only
// draws it — the cards, and the ties measured and stroked once the cards have their places.
//
// The look is ours (§3.6, last paragraph): night ground, parchment ink, one gold accent, the
// diamond on a rule. No ruled boxes, no small capitals, and no `=` between spouses: a couple's
// tie is a stroked line with a diamond on it, because the published tables' layout and
// typography are Tolkien's own design and are not reproduced here.

import { hasFamily, index } from './chronicle';
import type { Character, Lang } from './data/types';
import { h } from './dom';
import { dateLabel } from './format';
import { ICONS } from './icons';
import { kinPhrase, t as ui, tr, type UiKey } from './i18n';
import {
  familyTree, kinGraph, lineLength, nearestCommonAncestor, relationTo,
  type KinGraph, type Tree, type TreeUnit,
} from './kinGraph';
import { hasLane } from './lanes';
import { sayHint } from './learn';
import { kinHref, livesHref, DEFAULT_DEPTH, type Depth } from './routes';

export interface KinState {
  id: string;
  up?: Depth;
  down?: Depth;
  also: string[];
}

export interface KinHost {
  lang(): Lang;
  /** Grown, collapsed or recentred: the URL follows in place, as scrubbing does (§7). */
  changed(s: KinState): void;
}

/** How many lines may be grafted in beside the centre, the same restraint the lanes keep. */
export const MAX_ALSO = 4;

// ---------- The graph, built once from the index's derived family ----------

let graph: KinGraph | undefined;
let spouseMap: Map<string, string[]> | undefined;
let kinMap: Map<string, string[]> | undefined;

function build(): { g: KinGraph; spouses: Map<string, string[]>; kin: Map<string, string[]> } {
  if (!graph || !spouseMap || !kinMap) {
    const fam = index.family ?? {};
    graph = kinGraph(Object.entries(fam).map(([id, f]) => [id, f.parents] as const));
    spouseMap = new Map();
    kinMap = new Map();
    for (const [id, f] of Object.entries(fam)) {
      const mates = [...f.spouses, ...f.betrothed].map((s) => s.id);
      if (mates.length) spouseMap.set(id, mates);
      if (f.kin.length) kinMap.set(id, f.kin.map((k) => k.id));
    }
  }
  return { g: graph, spouses: spouseMap, kin: kinMap };
}

const familyOf = (id: string) => index.family?.[id];
const charOf = (id: string) => index.characters.find((c) => c.id === id);

/** Bands the visitor has opened in place: not in the URL, since it is a look, not a place. */
let opened = new Set<number>();
let openedFor = '';

// ---------- Drawing ----------

export function renderKin(root: HTMLElement, st: KinState, host: KinHost): void {
  const L = host.lang();
  const S = (k: UiKey) => ui(k, L);
  const { g, spouses, kin } = build();
  const centre = st.id;
  const also = [...new Set(st.also)].filter((x) => x !== centre && !!familyOf(x)).slice(0, MAX_ALSO);
  const centres = [centre, ...also];
  const name = (id: string) => tr(charOf(id)?.name, L) || id;
  const key = `${centre}|${also.join(',')}|${String(st.up)}|${String(st.down)}`;
  if (openedFor !== key) { opened = new Set(); openedFor = key; }

  root.innerHTML = '';
  const art = h('article', { class: 'reader kin-page', lang: L });
  const self = charOf(centre);
  art.append(
    h('p', { class: 'r-over' }, S('kinTitle')),
    h('h1', { class: 'r-title', tabindex: '-1' }, name(centre), self && sayHint(self.pronounce, L)),
    h('p', { class: 'lp-intro' }, S('kinIntro').replace('{name}', name(centre))),
  );

  if (!hasFamily(centre)) {
    art.append(h('p', { class: 'r-quiet kn-nobody' }, S('kinNobody').replace('{name}', name(centre))));
    art.append(lifeLink(centre, L));
    art.append(h('footer', { class: 'r-foot' }, S('disclaimer')));
    root.append(art);
    return;
  }

  // ---- The lines grafted in, and the sentence that says how they meet the centre ----
  if (also.length) {
    const box = h('div', { class: 'kn-also' }, h('span', { class: 'r-label' }, S('kinAlso')));
    for (const id of also) {
      const x = h('button', { type: 'button', class: 'lp-x', 'aria-label': `${S('kinRemoveLine')}: ${name(id)}`, title: S('kinRemoveLine'), html: ICONS.close });
      x.addEventListener('click', () => host.changed({ ...st, also: also.filter((y) => y !== id) }));
      box.append(h('span', { class: 'kn-also-chip' }, h('span', {}, name(id)), x));
    }
    art.append(box);
    for (const id of also) art.append(h('p', { class: 'kn-relation' }, relationSentence(g, centre, id, L)));
  }

  // ---- The tree ----
  const tree = familyTree(g, {
    centres, up: st.up ?? DEFAULT_DEPTH, down: st.down ?? DEFAULT_DEPTH, spouses, kin, opened,
  });
  art.append(controls(g, st, tree, host, L));

  const scroller = h('div', { class: 'kn-tree' });
  const ties = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  ties.setAttribute('class', 'kn-ties');
  ties.setAttribute('aria-hidden', 'true');
  const inner = h('div', { class: 'kn-bands' });
  inner.append(ties); // absolute inside the bands, so the strokes share their coordinates
  for (const band of tree.bands) inner.append(drawBand(band, st, host, L));
  scroller.append(inner);
  art.append(scroller);
  art.append(h('footer', { class: 'r-foot' }, S('disclaimer')));
  root.append(art);

  // The ties are stroked from where the cards actually landed, so the drawing follows the text
  // at any width: measured after layout, and again whenever the layout changes.
  const paint = () => strokeTies(ties, inner, tree, g, kin);
  requestAnimationFrame(() => {
    paint();
    // A wide band can start off-screen, so the view opens on the person it is about.
    const card = inner.querySelector<HTMLElement>('.kn-card.centre');
    if (card) scroller.scrollLeft = Math.max(0, card.offsetLeft - scroller.clientWidth / 2 + card.offsetWidth / 2);
  });
  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(() => paint());
    ro.observe(inner);
  }
  if (document.fonts?.ready) void document.fonts.ready.then(paint);
}

/** A band: its generation label (sticky on a phone), its units, and the chip when it collapsed. */
function drawBand(band: Tree['bands'][number], st: KinState, host: KinHost, L: Lang): HTMLElement {
  const lv = band.level;
  const row = h('div', {
    class: `kn-band${lv === 0 ? ' lit' : ''}`, 'data-level': String(lv),
    'aria-label': bandLabel(lv, L),
  });
  row.append(h('div', { class: 'kn-band-label' }, h('span', { class: 'diamond', 'aria-hidden': 'true' }), h('span', {}, bandLabel(lv, L))));
  const units = h('div', { class: 'kn-units' });
  for (const u of band.units) units.append(drawUnit(u, st, host, L));
  if (band.hidden.length) units.append(moreChip(band.hidden, L, () => { opened.add(lv); host.changed(st); }));
  row.append(units);
  return row;
}

function drawUnit(u: TreeUnit, st: KinState, host: KinHost, L: Lang): HTMLElement {
  const box = h('div', { class: `kn-unit${u.people.length > 1 ? ' couple' : ''}` });
  for (const id of u.people) box.append(card(id, st, host, L));
  return box;
}

/**
 * A card: the name with how to say it, the kind (marked when it differs from the centre's — how
 * a half-elven tree reads at a glance), the honest dates where the content gives them, the one
 * line of summary, the relation to the centre in warm words, and the `fate` sentence where the
 * sources say something other than a death. Silence is silence: no date is invented, and an elf
 * never said to die is never drawn as dead.
 */
function card(id: string, st: KinState, host: KinHost, L: Lang): HTMLElement {
  const S = (k: UiKey) => ui(k, L);
  const c = charOf(id);
  const f = familyOf(id);
  const centre = st.id;
  const isCentre = id === centre;
  const isAlso = !isCentre && st.also.includes(id);
  const self = charOf(centre);
  const differs = !!c && !!self && c.kind !== self.kind;
  const box = h('div', {
    class: `kn-card${isCentre ? ' centre' : ''}${isAlso ? ' also' : ''}${differs ? ' other-kind' : ''}`,
    'data-id': id, 'aria-current': isCentre ? 'true' : undefined,
  });
  const nm = tr(c?.name, L) || id;
  if (isCentre) box.append(h('p', { class: 'kn-name' }, nm, c && sayHint(c.pronounce, L)));
  else {
    const say = c ? sayHint(c.pronounce, L) : null;
    const a = h('a', { class: 'kn-name', href: kinHref(id, L, { up: st.up, down: st.down, also: st.also }), title: S('seeFamily') }, nm, say);
    // Recentring behaves as scrubbing does: it replaces the entry instead of piling one up.
    a.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      e.preventDefault();
      host.changed({ id, up: st.up, down: st.down, also: st.also.filter((x) => x !== id) });
    });
    box.append(a);
  }
  if (c) {
    const kindText = ui(`kind_${c.kind}` as UiKey, L) || c.kind;
    box.append(h('span', {
      class: 'kn-kind', title: differs ? S('kinOtherKind').replace('{name}', tr(self?.name, L)) : undefined,
    }, kindText));
  }
  const dates = lifeDates(c, L);
  if (dates) box.append(h('span', { class: 'kn-dates' }, dates));
  if (c?.summary) box.append(h('span', { class: 'kn-sum' }, tr(c.summary, L)));
  const rel = cardRelation(id, st, L);
  if (rel) box.append(h('span', { class: 'kn-rel' }, rel));
  if (c?.fate) box.append(h('span', { class: 'kn-fate' }, tr(c.fate, L)));
  if (f?.twin) {
    const twin = tr(charOf(f.twin.id)?.name, L);
    if (twin) box.append(h('span', { class: 'kn-twin' }, kinPhrase('twin', nm, twin, L)));
  }
  box.append(lifeLink(id, L));
  return box;
}

/** *Follow their life →*: descent here, time there, one link each way (§3.2, §3.6). */
function lifeLink(id: string, L: Lang): HTMLElement | string {
  if (!hasLane(id)) return '';
  return h('a', { class: 'kn-life', href: livesHref([id], L) }, `${ui('followLife', L)} →`);
}

/** The honest dates, where the content gives them: *born F.A. 464*, *F.A. 472 – 501*. */
export function lifeDates(c: Character | undefined, L: Lang): string {
  const say = (d: NonNullable<Character['born']>) => (d.date && d.precision ? dateLabel(d.date, d.precision, L) : '');
  const born = c?.born ? say(c.born) : '';
  const died = c?.died ? say(c.died) : '';
  if (born && died) return `${born} – ${died}`;
  if (born) return ui('kinBorn', L).replace('{date}', born);
  if (died) return ui('kinDied', L).replace('{date}', died);
  return '';
}

/**
 * What this person is to the centre, in words: a term where one exists, and the authored ties
 * (a marriage, a twin, a `kin` the sources only assert) in their own words. Cousin degrees are
 * never printed; anything further off is left to the sentence under the heading.
 */
function cardRelation(id: string, st: KinState, L: Lang): string {
  const centre = st.id;
  if (id === centre) return '';
  const { g } = build();
  const f = familyOf(centre);
  const a = tr(charOf(id)?.name, L) || id, b = tr(charOf(centre)?.name, L) || centre;
  if (f?.twin?.id === id) return kinPhrase('twin', a, b, L);
  if (f?.spouses.some((s) => s.id === id)) return kinPhrase('spouse', a, b, L);
  if (f?.betrothed.some((s) => s.id === id)) return kinPhrase('betrothed', a, b, L);
  const tie = f?.kin.find((k) => k.id === id);
  if (tie) return kinPhrase(tie.as, a, b, L);
  const rel = relationTo(g, centre, id);
  if (rel?.kind !== 'term') return '';
  // The band already says parent, child, grandparent, grandchild and how many generations off:
  // saying it again on every card is noise, so the words are kept for what the rows cannot say.
  if (['parent', 'child', 'grandparent', 'grandchild', 'ancestor', 'descendant'].includes(rel.term)) return '';
  return kinPhrase(rel.term, a, b, L);
}

/**
 * How the centre and a grafted-in line meet: *Aragorn and Arwen share an ancestor: Eärendil,
 * …* — the thing a diagram cannot say. A term where one exists, the shared ancestor otherwise,
 * and the plain truth when our content joins them by nothing at all.
 */
export function relationSentence(g: KinGraph, a: string, b: string, L: Lang): string {
  const na = (id: string) => tr(charOf(id)?.name, L) || id;
  const term = cardRelation(b, { id: a, also: [] }, L);
  const common = nearestCommonAncestor(g, a, b);
  // The sentence a diagram cannot say, and it is said even when a term fits: Aragorn and Arwen
  // are married *and* share Eärendil sixty-odd generations back, which is the whole story.
  let share = '';
  if (common && common.upA > 0 && common.upB > 0) {
    const gen = (n: number) => (n === 1 ? ui('generationOne', L) : ui('generationMany', L).replace('{n}', String(n)));
    share = ui('kinShare', L)
      .replace('{name}', na(common.id))
      .replace('{ga}', gen(common.upA)).replace('{a}', na(a))
      .replace('{gb}', gen(common.upB)).replace('{b}', na(b));
  }
  if (term && share) return `${term}. ${share}`;
  if (term) return `${term}.`;
  if (share) return share;
  return ui('kinUnrelated', L).replace('{a}', na(a)).replace('{b}', na(b));
}

/** One band per generation; the deep ones are counted rather than named. */
export function bandLabel(level: number, L: Lang): string {
  const key = `band_${level}`;
  if (Object.hasOwn({ 'band_-2': 1, 'band_-1': 1, band_0: 1, band_1: 1, band_2: 1 }, key)) return ui(key as UiKey, L);
  return level < 0
    ? ui('bandAbove', L).replace('{n}', String(-level))
    : ui('bandBelow', L).replace('{n}', String(level));
}

/**
 * *and nine more Tooks*: a band too wide to read keeps the people joined to the centre and says
 * how many it left out, naming the family where they all share a name. It opens in place.
 */
function moreChip(hidden: string[], L: Lang, open: () => void): HTMLElement {
  const names = hidden.map((id) => tr(charOf(id)?.name, L) || id);
  const lastWord = (s: string) => s.trim().split(/\s+/).at(-1) ?? '';
  const shared = names.length > 1 && names.every((n) => lastWord(n) === lastWord(names[0])) ? lastWord(names[0]) : '';
  const text = shared
    ? ui('kinMoreFamily', L).replace('{n}', String(hidden.length)).replace('{name}', shared)
    : ui('kinMore', L).replace('{n}', String(hidden.length));
  const b = h('button', { type: 'button', class: 'kn-more', title: `${ui('kinShowBand', L)}: ${names.join(', ')}` },
    h('span', { class: 'lp-plus', 'aria-hidden': 'true' }, '+'), text);
  b.addEventListener('click', open);
  return b;
}

/**
 * Growing the tree: one control each way, and — where every generation has a single child —
 * the whole line in one tap instead of twenty (*Durin's Folk: twenty generations →*).
 */
function controls(g: KinGraph, st: KinState, tree: Tree, host: KinHost, L: Lang): HTMLElement {
  const S = (k: UiKey) => ui(k, L);
  const box = h('div', { class: 'kn-controls' });
  const num = (d: Depth | undefined) => (d === undefined ? DEFAULT_DEPTH : d);
  const step = (which: 'up' | 'down', by: number) => {
    const cur = num(st[which]);
    const next: Depth = cur === 'all' ? (by > 0 ? 'all' : 2) : Math.max(0, Math.min(99, cur + by));
    host.changed({ ...st, [which]: next });
  };
  const btn = (label: string, on: () => void, disabled = false) => {
    const b = h('button', { type: 'button', class: 'kn-btn', disabled }, label);
    b.addEventListener('click', on);
    return b;
  };
  const deepest = Math.min(...tree.bands.map((b) => b.level));
  const lowest = Math.max(...tree.bands.map((b) => b.level));
  const asked = (d: Depth | undefined) => { const v = num(d); return v === 'all' ? Infinity : v; };
  box.append(
    // Nothing to grow into: the line simply ends there, and the control says so by being off.
    btn(`↑ ${S('kinUpMore')}`, () => step('up', 1), deepest > -asked(st.up)),
    btn(S('kinUpLess'), () => step('up', -1), asked(st.up) <= 0),
    btn(`↓ ${S('kinDownMore')}`, () => step('down', 1), lowest < asked(st.down)),
    btn(S('kinDownLess'), () => step('down', -1), asked(st.down) <= 0),
  );
  // A single-child line: offered as one control, and only when there is more of it to see.
  const upLine = lineLength(g, st.id, 'up');
  const downLine = lineLength(g, st.id, 'down');
  const chain = upLine + downLine;
  // Offered only while there is more of the line than the tree is showing.
  const unseen = upLine > asked(st.up) || downLine > asked(st.down);
  if (chain >= 3 && unseen) {
    const house = index.houses.find((x) => x.members.includes(st.id));
    const label = house?.name
      ? S('kinWholeLineNamed').replace('{house}', tr(house.name, L)).replace('{n}', String(chain))
      : S('kinWholeLine').replace('{n}', String(chain));
    const b = h('button', { type: 'button', class: 'kn-btn whole' }, `${label} →`);
    b.addEventListener('click', () => host.changed({ ...st, up: 'all', down: 'all' }));
    box.append(b);
  }
  return box;
}

// ---------- The ties: stroked from where the cards landed ----------

const NS = 'http://www.w3.org/2000/svg';

/**
 * Couples' ties, the stems down to their children, and the dotted ties for what the sources
 * only assert. A child's stem joins the point between its own named parents, so Fëanor leaves
 * Finwë and Míriel while Fingolfin leaves Finwë and Indis, and a half-sibling with one parent
 * here hangs from that parent alone. Twins' stems leave at one point before splitting (§4.11).
 * Nothing here decides who is drawn — that is familyTree's; this only strokes what is there.
 */
function strokeTies(
  svg: SVGSVGElement, inner: HTMLElement, tree: Tree, g: KinGraph,
  kin: Map<string, readonly string[]>,
): void {
  const base = inner.getBoundingClientRect();
  if (!base.width) return;
  svg.setAttribute('width', String(inner.scrollWidth));
  svg.setAttribute('height', String(inner.scrollHeight));
  svg.setAttribute('viewBox', `0 0 ${inner.scrollWidth} ${inner.scrollHeight}`);
  svg.replaceChildren();
  const boxes = new Map<string, { x: number; top: number; bottom: number; left: number; right: number }>();
  for (const el of inner.querySelectorAll<HTMLElement>('.kn-card[data-id]')) {
    const r = el.getBoundingClientRect();
    boxes.set(el.dataset.id!, {
      x: r.left - base.left + r.width / 2, top: r.top - base.top, bottom: r.bottom - base.top,
      left: r.left - base.left, right: r.right - base.left,
    });
  }
  const line = (x1: number, y1: number, x2: number, y2: number, cls: string) => {
    const el = document.createElementNS(NS, 'line');
    el.setAttribute('x1', x1.toFixed(1)); el.setAttribute('y1', y1.toFixed(1));
    el.setAttribute('x2', x2.toFixed(1)); el.setAttribute('y2', y2.toFixed(1));
    el.setAttribute('class', cls);
    svg.append(el);
  };
  const mark = (x: number, y: number) => {
    const el = document.createElementNS(NS, 'rect');
    el.setAttribute('x', (x - 3).toFixed(1)); el.setAttribute('y', (y - 3).toFixed(1));
    el.setAttribute('width', '6'); el.setAttribute('height', '6');
    el.setAttribute('transform', `rotate(45 ${x.toFixed(1)} ${y.toFixed(1)})`);
    el.setAttribute('class', 'kn-knot');
    svg.append(el);
  };

  // A couple: a short tie between them, with a diamond on it. Never an "=".
  for (const band of tree.bands) for (const u of band.units) {
    for (let i = 0; i + 1 < u.people.length; i++) {
      const a = boxes.get(u.people[i]), b = boxes.get(u.people[i + 1]);
      if (!a || !b) continue;
      const y = (Math.max(a.top, b.top) + Math.min(a.bottom, b.bottom)) / 2;
      line(a.right, y, b.left, y, 'kn-tie');
      mark((a.right + b.left) / 2, y);
    }
  }

  // The stems: each group of children that share the same named parents comes off one point.
  const groups = new Map<string, { parents: string[]; kids: string[] }>();
  for (const [id, lv] of tree.level) {
    const ps = (g.parents.get(id) ?? []).filter((p) => tree.level.get(p) === lv - 1 && boxes.has(p));
    if (!ps.length || !boxes.has(id)) continue;
    const k = `${lv}|${[...ps].sort().join('+')}`;
    const got = groups.get(k) ?? { parents: ps, kids: [] };
    got.kids.push(id);
    groups.set(k, got);
  }
  for (const { parents, kids } of groups.values()) {
    const pb = parents.map((p) => boxes.get(p)!);
    const anchorX = parents.length === 2 ? (pb[0].x + pb[1].x) / 2 : pb[0].x;
    const anchorY = Math.max(...pb.map((b) => b.bottom));
    const kb = kids.map((id) => boxes.get(id)!);
    const barY = Math.min(...kb.map((b) => b.top)) - 14;
    if (barY <= anchorY + 2) continue; // the bands overlap: nothing readable to draw
    line(anchorX, anchorY, anchorX, barY, 'kn-stem');
    const xs = kb.map((b) => b.x);
    if (kids.length > 1) line(Math.min(...xs, anchorX), barY, Math.max(...xs, anchorX), barY, 'kn-stem');
    // Twins leave the tie at one point before splitting: a shared drop, then two short stems.
    const twins = new Set<string>();
    for (const id of kids) {
      const t = familyOf(id)?.twin?.id;
      if (t && kids.includes(t)) { twins.add(id); twins.add(t); }
    }
    for (const id of kids) {
      const b = boxes.get(id)!;
      if (twins.has(id)) continue;
      line(b.x, barY, b.x, b.top, 'kn-stem');
    }
    const pairs = new Set<string>();
    for (const id of twins) {
      const t = familyOf(id)!.twin!.id;
      const k = [id, t].sort().join('|');
      if (pairs.has(k) || !kids.includes(t)) continue;
      pairs.add(k);
      const a = boxes.get(id)!, c = boxes.get(t)!;
      const midX = (a.x + c.x) / 2, dropY = barY + 7;
      line(midX, barY, midX, dropY, 'kn-stem');
      line(Math.min(a.x, c.x), dropY, Math.max(a.x, c.x), dropY, 'kn-stem');
      line(a.x, dropY, a.x, a.top, 'kn-stem');
      line(c.x, dropY, c.x, c.top, 'kn-stem');
      mark(midX, barY);
    }
  }

  // What the sources only assert: a dotted tie, never a stem, and never a generation (§4.11).
  const done = new Set<string>();
  for (const id of tree.level.keys()) {
    for (const other of kin.get(id) ?? []) {
      const k = [id, other].sort().join('|');
      if (done.has(k)) continue;
      done.add(k);
      const a = boxes.get(id), b = boxes.get(other);
      if (!a || !b) continue;
      if (Math.abs(a.bottom - b.bottom) < 4) { // the same band: a dotted swag under them both
        const y = Math.max(a.bottom, b.bottom) + 9;
        line(a.x, a.bottom, a.x, y, 'kn-dotted');
        line(a.x, y, b.x, y, 'kn-dotted');
        line(b.x, y, b.x, b.bottom, 'kn-dotted');
      } else {
        const [hi, lo] = a.bottom < b.bottom ? [a, b] : [b, a];
        const y = (hi.bottom + lo.top) / 2;
        line(hi.x, hi.bottom, hi.x, y, 'kn-dotted');
        line(hi.x, y, lo.x, y, 'kn-dotted');
        line(lo.x, y, lo.x, lo.top, 'kn-dotted');
      }
    }
  }
}
