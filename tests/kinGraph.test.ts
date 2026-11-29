// The parentage graph (src/kinGraph.ts): the one authored edge in, every relation a tree needs
// out. Pure, so these are the real checks on siblings, half-siblings, generations, ancestors and
// the nearest common ancestor. docs/DESIGN.md §3.6, §4.11.

import { describe, expect, it } from 'vitest';
import {
  ancestorDepths, ancestors, derivedRelation, descendants, familyTree, generations, houses, kinGraph,
  lineLength, nearestCommonAncestor, parentageCycle, peopleOf, relationTo, siblings, type Tree,
} from '../src/kinGraph.ts';

/**
 * The half-elven crossing, which is the reason the view exists: Eärendil and Elwing's twin sons,
 * and one generation each side. Only the edge `parents` is given; everything else is derived.
 */
const HOUSE = kinGraph([
  ['earendil', ['tuor', 'idril']],
  ['elwing', ['dior']],
  ['elrond', ['earendil', 'elwing']],
  ['elros', ['earendil', 'elwing']],
  ['arwen', ['elrond', 'celebrian']],
  ['eldarion', ['aragorn', 'arwen']],
]);

describe('the graph itself', () => {
  it('derives children from parents, and knows everyone an edge touches', () => {
    expect(HOUSE.children.get('earendil')).toEqual(['elrond', 'elros']);
    expect(HOUSE.children.get('celebrian')).toEqual(['arwen']);
    expect(HOUSE.children.get('eldarion')).toBeUndefined();
    expect(peopleOf(HOUSE)).toContain('tuor');   // a parent with no file of his own here
    expect(peopleOf(HOUSE)).not.toContain('gandalf');
  });

  it('ignores a parent listed twice', () => {
    const g = kinGraph([['a', ['p', 'p']]]);
    expect(g.parents.get('a')).toEqual(['p']);
    expect(g.children.get('p')).toEqual(['a']);
  });
});

describe('siblings', () => {
  it('stands two full siblings side by side, and says which parents they share', () => {
    expect(siblings(HOUSE, 'elrond')).toEqual([{ id: 'elros', half: false, shared: ['earendil', 'elwing'] }]);
  });

  it('marks a half-sibling as half, where each has a second, different parent', () => {
    // Fëanor and Fingolfin: one father, two mothers, and most of the First Age out of that fact.
    const g = kinGraph([['feanor', ['finwe', 'miriel']], ['fingolfin', ['finwe', 'indis']], ['finarfin', ['finwe', 'indis']]]);
    expect(siblings(g, 'feanor')).toEqual([
      { id: 'fingolfin', half: true, shared: ['finwe'] },
      { id: 'finarfin', half: true, shared: ['finwe'] },
    ]);
    expect(siblings(g, 'fingolfin').find((s) => s.id === 'finarfin')).toEqual({ id: 'finarfin', half: false, shared: ['finwe', 'indis'] });
  });

  it('claims nothing where only one parent apiece is known: silence is silence', () => {
    const g = kinGraph([['fili', ['dis']], ['kili', ['dis']]]);
    expect(siblings(g, 'fili')).toEqual([{ id: 'kili', half: false, shared: ['dis'] }]);
  });

  it('gives an only child, and a person with no parents, no siblings', () => {
    expect(siblings(HOUSE, 'arwen')).toEqual([]);
    expect(siblings(HOUSE, 'tuor')).toEqual([]);
    expect(siblings(kinGraph([]), 'nobody')).toEqual([]);
  });
});

describe('ancestors and descendants', () => {
  it('counts how far above and below each one stands', () => {
    expect(ancestorDepths(HOUSE, 'eldarion').get('elrond')).toBe(2);
    expect(ancestorDepths(HOUSE, 'eldarion').get('earendil')).toBe(3);
    expect(ancestors(HOUSE, 'arwen').slice(0, 2).sort()).toEqual(['celebrian', 'elrond']);
    expect(descendants(HOUSE, 'earendil')).toEqual(['elrond', 'elros', 'arwen', 'eldarion']);
    expect(ancestors(HOUSE, 'tuor')).toEqual([]);
    expect(descendants(HOUSE, 'eldarion')).toEqual([]);
  });

  it('never makes anybody their own ancestor or their own descendant', () => {
    expect(ancestorDepths(HOUSE, 'elrond').get('elrond')).toBeUndefined();
    expect(descendants(HOUSE, 'elrond')).not.toContain('elrond');
  });
});

describe('the nearest common ancestor', () => {
  it('finds the brothers two lines rejoin through, and how far up each side', () => {
    expect(nearestCommonAncestor(HOUSE, 'arwen', 'elros')).toEqual({ id: 'earendil', upA: 2, upB: 1 });
  });

  it('counts a parent as the pair\'s own ancestor, zero generations above themselves', () => {
    expect(nearestCommonAncestor(HOUSE, 'elrond', 'earendil')).toEqual({ id: 'earendil', upA: 1, upB: 0 });
  });

  it('finds none between two unrelated people', () => {
    expect(nearestCommonAncestor(HOUSE, 'elrond', 'gandalf')).toBeUndefined();
  });
});

describe('generation depth', () => {
  it('counts rows from the people the content gives no parents', () => {
    const d = generations(HOUSE);
    expect(d.get('tuor')).toBe(0);
    expect(d.get('earendil')).toBe(1);
    expect(d.get('elrond')).toBe(2);
    expect(d.get('eldarion')).toBe(4);
  });

  it('takes the deeper parent, so a marriage inside a house does not flatten a row', () => {
    const g = kinGraph([['b', ['a']], ['c', ['a']], ['d', ['b', 'z']], ['e', ['c', 'd']]]);
    expect(generations(g).get('e')).toBe(3);   // through d (2), not through c (1)
  });

  it('is zero for a person with no kin at all', () => {
    expect(generations(kinGraph([['a', []]])).get('a')).toBe(0);
  });
});

describe('cycles and houses', () => {
  it('finds a parentage cycle, and says who is on it', () => {
    const g = kinGraph([['a', ['b']], ['b', ['c']], ['c', ['a']]]);
    const cycle = parentageCycle(g)!;
    expect(cycle[0]).toBe(cycle.at(-1));
    expect(new Set(cycle)).toEqual(new Set(['a', 'b', 'c']));
    expect(parentageCycle(HOUSE)).toBeUndefined();
  });

  it('splits the graph into its connected parts', () => {
    const g = kinGraph([['b', ['a']], ['c', ['a']], ['y', ['x']]]);
    expect(houses(g)).toEqual([['a', 'b', 'c'], ['x', 'y']]);
    expect(houses(kinGraph([]))).toEqual([]);
  });
});

describe('what the parentage already says', () => {
  const rel = (a: string, b: string) => derivedRelation(HOUSE, a, b);

  it('reads in the direction the authored `kin` words read in', () => {
    expect(rel('elrond', 'earendil')).toBe('parent');
    expect(rel('earendil', 'elrond')).toBe('child');
    expect(rel('elrond', 'elros')).toBe('sibling');
    expect(rel('arwen', 'earendil')).toBe('grandparent');
    expect(rel('earendil', 'arwen')).toBe('grandchild');
    expect(rel('eldarion', 'earendil')).toBe('ancestor');
    expect(rel('earendil', 'eldarion')).toBe('descendant');
    expect(rel('arwen', 'elros')).toBe('uncle');
    expect(rel('elros', 'arwen')).toBe('nephew');
  });

  it('says half-sibling where the parents say so', () => {
    const g = kinGraph([['feanor', ['finwe', 'miriel']], ['fingolfin', ['finwe', 'indis']]]);
    expect(derivedRelation(g, 'feanor', 'fingolfin')).toBe('half-sibling');
  });

  it('says cousin without printing a degree', () => {
    const g = kinGraph([['b', ['a']], ['c', ['a']], ['d', ['b']], ['e', ['c']], ['f', ['e']]]);
    expect(derivedRelation(g, 'd', 'e')).toBe('cousin');
    expect(derivedRelation(g, 'd', 'f')).toBe('cousin');   // once removed, and we do not say so
  });

  it('says nothing about two people the parentage cannot join, or about somebody and themselves', () => {
    expect(rel('elrond', 'gandalf')).toBeUndefined();
    expect(rel('elrond', 'elrond')).toBeUndefined();
    expect(derivedRelation(kinGraph([]), 'a', 'b')).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// The tree as data (docs/DESIGN.md §3.6): the bands a centre stands in, the collapse, the
// single-child line, and the warm words. The view (src/kin.ts) draws these and nothing more.
// ---------------------------------------------------------------------------

/** The house of Finwë as far as it is needed here, with the marriages that make the couples. */
const FINWE = kinGraph([
  ['feanor', ['finwe', 'miriel']],
  ['fingolfin', ['finwe', 'indis']],
  ['finarfin', ['finwe', 'indis']],
  ['fingon', ['fingolfin', 'anaire']],
  ['turgon', ['fingolfin', 'anaire']],
  ['galadriel', ['finarfin', 'earwen']],
  ['idril', ['turgon', 'elenwe']],
  ['maedhros', ['feanor', 'nerdanel']],
]);
const FINWE_SPOUSES = new Map<string, readonly string[]>([
  ['finwe', ['miriel', 'indis']],
  ['fingolfin', ['anaire']],
  ['feanor', ['nerdanel']],
  ['turgon', ['elenwe']],
  ['finarfin', ['earwen']],
]);

const bandOf = (tree: Tree, level: number) => tree.bands.find((b) => b.level === level);
const peopleIn = (tree: Tree, level: number) => bandOf(tree, level)?.units.flatMap((u) => u.people) ?? [];

describe('the bands a tree draws', () => {
  it('puts the centre in its own band, parents above and children below', () => {
    const tree = familyTree(FINWE, { centres: ['fingolfin'], up: 2, down: 2, spouses: FINWE_SPOUSES });
    expect(tree.level.get('fingolfin')).toBe(0);
    expect(tree.level.get('finwe')).toBe(-1);
    expect(tree.level.get('fingon')).toBe(1);
    expect(tree.level.get('idril')).toBe(2);
    expect(peopleIn(tree, 0)).toContain('feanor');     // a half-brother stands beside him
    expect(peopleIn(tree, 0)).toContain('finarfin');
  });

  it('never draws a parent the sources do not name: there is no empty box to find', () => {
    // Fíli and Kíli reach Thorin only through Dís, and no source names her husband (§4.11).
    const g = kinGraph([['dis', ['thrain']], ['thorin', ['thrain']], ['fili', ['dis']], ['kili', ['dis']]]);
    const tree = familyTree(g, { centres: ['fili'], up: 2, down: 2 });
    expect(peopleIn(tree, -1)).toContain('dis');
    expect(peopleIn(tree, -1)).not.toContain('fili');   // no stand-in for the father nobody names
    expect([...tree.level.keys()]).not.toContain('');
    expect(tree.level.get('thrain')).toBe(-2);
  });

  it('stands a couple side by side, and Finwë between the two he married', () => {
    const tree = familyTree(FINWE, { centres: ['fingolfin'], up: 1, down: 1, spouses: FINWE_SPOUSES });
    const unit = bandOf(tree, -1)!.units.find((u) => u.people.includes('finwe'))!;
    expect(unit.people).toEqual(['miriel', 'finwe', 'indis']);
    const own = bandOf(tree, 0)!.units.find((u) => u.people.includes('fingolfin'))!;
    expect(own.people).toEqual(['fingolfin', 'anaire']);
  });

  it('grows as far as it is asked, and no further', () => {
    const narrow = familyTree(FINWE, { centres: ['idril'], up: 1, down: 0 });
    expect(narrow.bands.map((b) => b.level)).toEqual([-1, 0]);
    const wide = familyTree(FINWE, { centres: ['idril'], up: 'all', down: 0 });
    expect(wide.level.get('finwe')).toBe(-3);
  });

  it('grafts a second line into one picture (`also=`), each in its own generation', () => {
    const g = kinGraph([['elrond', ['earendil']], ['arwen', ['elrond']], ['eldarion', ['aragorn', 'arwen']]]);
    const tree = familyTree(g, { centres: ['arwen', 'aragorn'], up: 1, down: 1 });
    expect(peopleIn(tree, 0)).toContain('aragorn');
    expect(peopleIn(tree, 1)).toEqual(['eldarion']);
  });

  it('places the tie that the sources only assert in the same band: a kin tie is never a generation', () => {
    const g = kinGraph([['frodo', ['drogo']]]);
    const tree = familyTree(g, { centres: ['frodo'], up: 1, down: 1, kin: new Map([['frodo', ['bilbo']]]) });
    expect(tree.level.get('bilbo')).toBe(0);
  });
});

describe('a band too wide to read', () => {
  const wide = kinGraph([...Array(14)].map((_, i) => [`kid${i}`, ['took']] as const));

  it('keeps the people joined to the centre and counts the rest', () => {
    const tree = familyTree(wide, { centres: ['kid0'], up: 1, down: 1, cap: 10 });
    const band = bandOf(tree, 0)!;
    expect(band.units.flatMap((u) => u.people)).toHaveLength(10);
    expect(band.hidden).toHaveLength(4);
    expect(band.units.flatMap((u) => u.people)).toContain('kid0'); // the centre is never hidden
  });

  it('opens in place, and then draws the whole generation', () => {
    const tree = familyTree(wide, { centres: ['kid0'], up: 1, down: 1, cap: 10, opened: [0] });
    expect(bandOf(tree, 0)!.hidden).toEqual([]);
    expect(bandOf(tree, 0)!.units.flatMap((u) => u.people)).toHaveLength(14);
  });

  it('leaves a narrow band whole', () => {
    const tree = familyTree(FINWE, { centres: ['fingolfin'], up: 1, down: 1, spouses: FINWE_SPOUSES });
    expect(tree.bands.every((b) => b.hidden.length === 0)).toBe(true);
  });

  it('never takes somebody out of a couple', () => {
    const g = kinGraph([...Array(12)].map((_, i) => [`kid${i}`, ['p']] as const));
    const spouses = new Map<string, readonly string[]>([['kid11', ['kid0']], ['kid0', ['kid11']]]);
    const tree = familyTree(g, { centres: ['kid0'], up: 1, down: 1, cap: 10, spouses });
    expect(bandOf(tree, 0)!.units.flatMap((u) => u.people)).toContain('kid11');
    expect(bandOf(tree, 0)!.hidden).not.toContain('kid11');
  });
});

describe('a single-child line', () => {
  const durin = kinGraph([['b', ['a']], ['c', ['b']], ['d', ['c']], ['e', ['d']], ['f2', ['e']], ['g2', ['e']]]);

  it('counts the generations a chain runs, so it can be offered as one control', () => {
    expect(lineLength(durin, 'e', 'up')).toBe(4);
    expect(lineLength(durin, 'd', 'down')).toBe(1); // it stops where the line forks
    expect(lineLength(durin, 'a', 'up')).toBe(0);
  });

  it('going up, stops where more than one parent is named: the line is no longer one line', () => {
    const g = kinGraph([['b', ['a', 'a2']], ['c', ['b']]]);
    expect(lineLength(g, 'c', 'up')).toBe(1);
    expect(lineLength(g, 'a', 'down')).toBe(2); // downwards it is still one child a generation
  });
});

describe('how two people are related, in words', () => {
  it('gives a term where one exists', () => {
    expect(relationTo(FINWE, 'fingon', 'galadriel')).toEqual({ kind: 'term', term: 'cousin' });
    expect(relationTo(FINWE, 'fingon', 'finarfin')).toEqual({ kind: 'term', term: 'uncle' });
    expect(relationTo(FINWE, 'feanor', 'fingolfin')).toEqual({ kind: 'term', term: 'half-sibling' });
  });

  it('never prints a cousin degree: anything further off is the ancestor they share', () => {
    const far = relationTo(FINWE, 'idril', 'galadriel');
    expect(far).toEqual({ kind: 'common', ancestor: 'finwe', upA: 3, upB: 2 });
  });

  it('says nothing where our content joins two people by nothing at all', () => {
    expect(relationTo(FINWE, 'fingon', 'bilbo')).toBeUndefined();
    expect(relationTo(FINWE, 'fingon', 'fingon')).toBeUndefined();
  });
});
