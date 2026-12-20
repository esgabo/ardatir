// Ardatir's compiled data model: what the content build (scripts/content) writes
// to public/data/ and what the site loads. Authors write YAML in content/; see
// docs/DESIGN.md §4 for the authoring format.
//
// All text is written in our own words: summaries, not quotations from the books.

/** Supported languages. English is the default and is always required. */
export const LANGS = ['en', 'es'] as const;
export type Lang = (typeof LANGS)[number];
export const DEFAULT_LANG: Lang = 'en';

/** Text in every language we have; `en` is required, the others fall back to it. */
export type LocalizedText = { en: string } & Partial<Record<Lang, string>>;

// ---------- Time ----------

export const PRECISIONS = ['day', 'month', 'season', 'year', 'decade', 'approximate'] as const;
export type Precision = (typeof PRECISIONS)[number];
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;
export type Season = (typeof SEASONS)[number];

/**
 * The days outside the twelve months in the Shire Reckoning (The Return of the King,
 * Appendix D), in calendar order: `2-yule` opens the year, `1-lithe`, `midyear` (Mid-year's
 * Day), `overlithe` (leap years only) and `2-lithe` fall between months 6 and 7, and `1-yule`
 * closes the year. Written as `day: <name>` with no month; see calendar.ts for their place.
 */
export const EXTRA_DAYS = ['2-yule', '1-lithe', 'midyear', 'overlithe', '2-lithe', '1-yule'] as const;
export type ExtraDay = (typeof EXTRA_DAYS)[number];

/** A date as the sources give it. Only fill what the sources support. */
export interface StoryDate {
  age: string;
  year: number;
  month?: number;
  /** 1–30 within `month`, or the name of a day outside the months (then no month). */
  day?: number | ExtraDay;
  season?: Season;
}

export interface When {
  start: StoryDate;
  end?: StoryDate;
  precision: Precision;
}

/** A position range on the shared axis, in years of the Sun (fractional), already widened by precision. */
export interface Span {
  from: number;
  to: number;
}

// ---------- Entities ----------

export interface Age {
  id: string;
  order: number;
  name: LocalizedText;
  abbr?: LocalizedText;
  summary: LocalizedText;
  /** Timeless ages (before the world, and what is foretold after it) have no axis. */
  axis?: { start: number; yearLength: number };
  /**
   * What is foretold, not told as history (the Last Battle, the Second Music): a timeless age
   * placed after the dated ones. Every event in it is prophecy, and the site says so wherever
   * it shows one (docs/DESIGN.md §4.8).
   */
  foretold?: boolean;
  /** How to say a hard name (`ee-LOO-va-tar`), per language: data/pronounce.ts, docs/DESIGN.md §3.5. */
  pronounce?: LocalizedText;
  /** The narrator who tells this age's events (content/narrators/<id>.yaml). */
  narrator?: string;
}

/** How one narrator sounds in one language, on the Voice Studio (content/narrators/README.md). */
export interface NarratorVoice {
  engine: string;
  engineVersion: string;
  /** Voice-design attributes the voice was made from at audition. */
  instruct: string;
  /** Seed of the chosen audition take; in production the seed only picks a take. */
  seed: number;
  speed: number;
  params?: Record<string, number | string | boolean>;
  /** Our own designed sample every recording is cloned from, next to the yaml. */
  reference: string;
  /** `sha256:` + 64 hex digits of the reference file. */
  referenceHash: string;
  /** The exact words the reference says. */
  refText: string;
  /** Seconds between passages in a recording (default 0.8). */
  gap?: number;
  /** Bumped when the voice changes; older recordings are then stale. */
  version: number;
}

export interface Narrator {
  id: string;
  brief: LocalizedText;
  voices: Partial<Record<Lang, NarratorVoice>>;
}

/**
 * The closed list of `kin` words: exactly what parentage cannot say (docs/DESIGN.md §4.11).
 * Everything a tree can derive from `parents` is not a field, so `brother`, `father` and the
 * rest are gone, and a word outside this list is an error naming its replacement. `sibling` is
 * here for the one case §4.11's table misses: Bofur and Bombur are brothers in the published
 * *Hobbit* and no source gives either of them a parent, so the fact is unrecoverable from the
 * edges, exactly as `dori`/`nori`/`ori`'s `kin` is.
 */
export const KIN_WORDS = ['ancestor', 'descendant', 'cousin', 'sibling', 'kin', 'foster-parent', 'fosterling'] as const;
export type KinWord = (typeof KIN_WORDS)[number];

export interface Kin {
  id: string;
  /**
   * Relation keyword: one of KIN_WORDS. Typed as a string while the 36 files written against the
   * open vocabulary are migrated (§4.11), since an un-migrated word is a warning, not an error.
   */
  as: string;
}

/**
 * A birth or a death: the date as written (by the character, or by the event that declares it),
 * its honest range, and the event that declares it where one does. Silence is silence — a
 * character with no `died` has none, and nothing may infer one (§4.11).
 */
export interface LifeDate {
  date?: StoryDate;
  precision?: Precision;
  /** The honest range on the shared axis (src/data/calendar.ts). */
  span?: Span;
  /** The event whose `born:`/`died:` names this character, when one does. */
  event?: string;
}

/** One side of a family tie. `reverse` marks the side the build derived, as event links do (§4.5). */
export interface FamilyTie {
  id: string;
  reverse?: boolean;
}

/** A sibling, derived from `parents`: `half` when one parent is shared and each has another (§4.11). */
export interface FamilySibling extends FamilyTie {
  half: boolean;
  /** The parents the two share. */
  shared: string[];
  /** Born together: the one sibling fact parentage cannot reach, so it is authored (`twin`). */
  twin?: boolean;
}

/**
 * A character's family, derived by the build from `parents`, `spouse`, `betrothed` and `twin`
 * (docs/DESIGN.md §4.11). Nothing here is authored but the parents, the spouses, the betrothals
 * and the twin: children, siblings, half-siblings, generation depth and the house are
 * consequences, exactly as a character's events are.
 */
export interface Family {
  /** Authored: 0–2 parents, order meaningless. */
  parents: string[];
  /** Derived from everyone else's `parents`, in content order. */
  children: string[];
  /** Authored where written, in the order married; the other side is derived and marked. */
  spouses: FamilyTie[];
  betrothed: FamilyTie[];
  /** Authored on one side, derived on the other. */
  twin?: FamilyTie;
  siblings: FamilySibling[];
  /** Authored, and only for what parentage cannot say. */
  kin: Kin[];
  /** 0 for a character whose parents the content does not give, one more than the deepest parent. */
  generation: number;
  /** The house they stand in: the id of the part of the parentage graph (its eldest member). */
  house?: string;
}

/** A house: a connected part of the parentage graph, named by the books where they name it (§4.11). */
export interface House {
  /** The eldest known member of this part of the graph, or the one carrying `house:`. */
  id: string;
  /** From `house:` on the founder, where the books name it their own way (*Durin's Folk*). */
  name?: LocalizedText;
  /** Every member, in content order. */
  members: string[];
}

export interface Character {
  id: string;
  /** Names are localized too: Bilbo Baggins / Bilbo Bolsón. */
  name: LocalizedText;
  /** e.g. "hobbit", "dwarf", "wizard", "troll". */
  kind: string;
  summary: LocalizedText;
  /** Placeholder colour until real low-poly models exist. */
  color?: string;
  /** Relative height (1 = hobbit-sized), keeps film-like proportions between races. */
  scale?: number;
  kin?: Kin[];
  /** 0, 1 or 2 known parents, order meaningless: the one edge a family tree is drawn from (§4.11). */
  parents?: string[];
  /** Spouses in the order they were married; symmetric, the other side derived (§4.11). */
  spouse?: string[];
  /** A betrothal that never became a marriage: rare, and symmetric too. */
  betrothed?: string[];
  /** Born together with this character: symmetric, and unrecoverable from `parents` (§4.11). */
  twin?: string;
  /** From the character's own `born:`, or from the event that declares the birth. */
  born?: LifeDate;
  /** Likewise — and left out entirely when the sources do not say they died. */
  died?: LifeDate;
  /** One sentence for a life that ended in something other than a death (the Choice of the Half-elven). */
  fate?: LocalizedText;
  /** On a founder, where the books name their house their own way (*Durin's Folk*). */
  house?: LocalizedText;
  /**
   * Where a character who doesn't travel lives (Tom Bombadil: the Old Forest). The time cursor
   * shows them there when no journey of theirs covers the moment, within the span of their events.
   */
  home?: string;
  /**
   * The character's glTF model, as a URL under the site root (`data/models/characters/bilbo/bilbo.glb`),
   * from `model:` (a path under assets/). Without one, the diorama draws the placeholder figure.
   */
  model?: string;
  /** How to say a hard name (`ee-LOO-va-tar`), per language: data/pronounce.ts, docs/DESIGN.md §3.5. */
  pronounce?: LocalizedText;
}

/**
 * The maps the world view draws. Beleriand sinks at the end of the First Age, so its places
 * share no coordinate frame with later Middle-earth; Aman and Númenor are their own lands.
 * See docs/MAP.md.
 */
export const MAP_IDS = ['middle-earth', 'beleriand', 'aman', 'numenor'] as const;
export type MapId = typeof MAP_IDS[number];

/**
 * A place's position on one map: the ground plane is x/z (y is up, as everywhere in three.js),
 * +x east and +z south, one unit ten miles. `radius` is how far across a region reaches from
 * that centre, in the same units; a place with a point and no extent has none. docs/MAP.md.
 */
export interface PlacePoint {
  on: MapId;
  x: number;
  z: number;
  radius?: number;
  /**
   * For a place that runs along a line rather than sitting round a point — a river, a mountain
   * wall, a long forest — its course as `[x, z]` points in order, at least two. `x`/`z` stay the
   * place's anchor (where a pin or a name goes) and must lie on the band. Never with `radius`: a
   * region is round or it is long, and a circle cannot hold the Anduin. docs/MAP.md.
   */
  line?: [number, number][];
  /** How wide the band along `line` is, edge to edge, in units: the Pelóri's thickness, Mirkwood's breadth. A river may have none. */
  width?: number;
}

export interface Place {
  id: string;
  name: LocalizedText;
  summary: LocalizedText;
  /**
   * Where the place sits on Ardatir's own maps (`map:` in content/places/, docs/MAP.md). One
   * entry per map it appears on — the Blue Mountains are on both Beleriand and Middle-earth —
   * so a world stage picks the entry whose `on` is the map it draws. Missing for a place that
   * belongs to no frame we draw (`map: nowhere`).
   */
  map?: PlacePoint[];
  /** How to say a hard name (`ee-LOO-va-tar`), per language: data/pronounce.ts, docs/DESIGN.md §3.5. */
  pronounce?: LocalizedText;
}

/** The kinds of feature a geography holds, in drawing order (docs/MAP.md, "Geography: the drawing"). */
export const GEOGRAPHY_KINDS = ['seas', 'lakes', 'ranges', 'rivers', 'forests', 'grounds'] as const;
export type GeographyKind = typeof GEOGRAPHY_KINDS[number];
export const GROUND_KINDS = ['ashen', 'marsh', 'barren'] as const;
export type GroundKind = typeof GROUND_KINDS[number];

/**
 * One thing the map draws under its places (content/maps/<map>.yaml): the outline of a sea or a
 * lake, the course of a range, a river or a forest, or a forest as a circle. Every point is a
 * place's anchor or a coarse `[x, z]` the author gave a reason for; the build resolves the
 * place ids, so the site never reads `content/`.
 */
export interface MapFeature {
  id: string;
  /** What a `grounds` feature is: land that is not meadow. */
  kind?: GroundKind;
  name?: LocalizedText;
  /** A sea's or lake's outline, in order (closed by the last point back to the first); a range's, river's or forest's course. */
  points?: [number, number][];
  /** Edge to edge, in map units: a range's thickness, a forest's breadth. */
  width?: number;
  /** A range's height, 1 (hills) to 5 (the Misty Mountains' highest). */
  height?: number;
  /** A range whose crests carry snow. Said by the geography, never guessed from the height: Mordor's walls are as tall as the White Mountains and bare. */
  snow?: boolean;
  /** A range seen close, so the ground by it is cut finer: a lone mountain and its spurs are narrower than the grid. */
  fine?: boolean;
  /**
   * A sea's or lake's edges that are not a coast: the picture's frame (between two points marked
   * `frame: true`) and edges another sea or lake shares exactly (a gulf's mouth on the sea).
   * Edge `i` runs from `points[i]` to `points[(i + 1) % n]`. Whatever measures the distance to a
   * shore skips these, or it raises a shallow seam across open water. Absent when there are none.
   */
  open?: number[];
  /** A forest drawn as a round wood. */
  circle?: { x: number; z: number; radius: number };
  /** The place this feature was taken from (`place:` in the geography): its course, width or radius. */
  place?: string;
}

/** data/maps/<id>.json: the land and water under one map's places. */
export interface MapGeography {
  id: MapId;
  seas: MapFeature[];
  lakes: MapFeature[];
  ranges: MapFeature[];
  rivers: MapFeature[];
  forests: MapFeature[];
  /** Ground that is not meadow: Mordor's ash, a marsh, a waste. Outlines, like a lake's. */
  grounds?: MapFeature[];
}

/**
 * A side in battles (content/factions/<id>.yaml): who fights together under one banner,
 * reused across battles (the Dwarves of the Iron Hills at Azanulbizar and the Five Armies). A people
 * that only ever stands in a crowd (the spiders of Mirkwood) is one too.
 */
export interface Faction {
  id: string;
  name: LocalizedText;
  /** Banner colour, #rrggbb: chips on pages, the army's figures and banner on a diorama. */
  color: string;
  /** What they are, as a character kind (elf, man, dwarf, orc, wolf, eagle, spider…): it shapes the army's figures. */
  kind: string;
  summary: LocalizedText;
  /** Characters who lead it (character ids), in any battle. */
  leaders: string[];
}

export interface Arc {
  id: string;
  title: LocalizedText;
  summary: LocalizedText;
  /** Derived: the arc's events in chronological order. */
  events: string[];
  span?: Span;
  /**
   * The telling's own status (docs/DESIGN.md §4.10), through the same four words an event runs
   * and **independent of its events'**: `outline` for an arc that is only a grouping (one flat
   * file), `scripted` once it has a narration.yaml, `staged` once it plays over the map.
   */
  status: Status;
  /** The chapters the telling is drawn from; cited, never quoted. */
  sources?: { book: string; chapter?: string | number }[];
  /** Whose voice tells it: authored only where the arc's events cross ages (§4.10, §5). */
  narratedBy?: string;
  /** Derived: the age whose narrator reads the telling (`narratedBy`, else the first event's age). */
  voiceOf?: string;
  /** Which map the telling plays on (staging.yaml `map`), for an arc that has a staging. */
  map?: MapId;
  /** Which languages this arc has a recording in. */
  audio?: Lang[];
}

export interface Waypoint {
  place: string;
  date: StoryDate;
  /** For a stay known only within bounds: the latest the sources allow, like an event's `when.end`. */
  end?: StoryDate;
  precision: Precision;
  /** Precision of `end` when it differs from `precision` (a stay from "June" until "1 Lithe"). Only with `end`. */
  endPrecision?: Precision;
  /** Honest range: from the start of `date` to the end of `end` (or of `date`), widened by precision. */
  span: Span;
  /** Best-guess moment inside `span`: the matching event's `at` when there is one. */
  at: number;
  /** Derived: the event on this journey that happens at this waypoint, when there is one. */
  event?: string;
}

export interface Journey {
  id: string;
  title: LocalizedText;
  characters: string[];
  waypoints: Waypoint[];
  span?: Span;
  /** Derived: events that are part of this journey, chronological. */
  events: string[];
}

// ---------- Events ----------

export const LINK_TYPES = ['caused-by', 'causes', 'enabled-by', 'enables', 'concurrent', 'crossing'] as const;
export type LinkType = (typeof LINK_TYPES)[number];

export interface EventLink {
  to: string;
  type: LinkType;
  note?: LocalizedText;
  /** True when the build added this as the reverse of a link written on the other event. */
  reverse?: boolean;
}

export const STATUSES = ['outline', 'scripted', 'staged', 'animated'] as const;
export type Status = (typeof STATUSES)[number];

export type StageKind = 'cosmos' | 'world' | 'diorama';

/**
 * How a best guess was placed (`estimatePositions` in scripts/content/build.ts):
 * - `exact`: dated to within about a month (an anchor), placed at its middle.
 * - `between-anchors`, `after-anchor`, `before-anchor`: its honest range narrowed by the nearest
 *   exact-dated events before (`after`) and after (`before`) it in a shared character's lane.
 * - `range-midpoint`: no anchor narrows it and nothing shares its stretch: the middle of its range.
 * - `spaced-in-range`: no anchor narrows it; spread evenly with the others sharing that range, in story order.
 * - `after-predecessor`: the window put it too early, so it is moved just after `follows`, an
 *   earlier event in a shared lane (`via: 'lane'`) or one it is caused or enabled by.
 */
export const AT_REASON_KINDS = ['exact', 'between-anchors', 'after-anchor', 'before-anchor', 'range-midpoint', 'spaced-in-range', 'after-predecessor'] as const;
export type AtReasonKind = (typeof AT_REASON_KINDS)[number];

export interface AtReason {
  kind: AtReasonKind;
  /** The exact-dated event just before it in a shared lane, which the guess comes after. */
  after?: string;
  /** The exact-dated event just after it in a shared lane, which the guess comes before. */
  before?: string;
  /** Characters whose lanes gave those anchors (or the predecessor), at most two. */
  lane?: string[];
  /** For `after-predecessor`: the event it is placed just after, and why it must follow it. */
  follows?: string;
  via?: 'lane' | 'caused-by' | 'enabled-by';
  /** How many events share the window (the guess is spaced among them in story order); omitted when alone. */
  shared?: number;
  /** The window the guess was placed in: the honest span, narrowed by the anchors (axis years, rounded). */
  window?: [number, number];
}

/** What the index knows about every event: enough for the timeline, time cursor and lanes. */
export interface EventSummary {
  id: string;
  age: string;
  when?: When;
  /** Honest bounds: when the sources allow it to have happened. Absent for timeless events. */
  span?: Span;
  /**
   * Best-guess moment, inside `span`. Events with exact dates are anchors; vaguely dated
   * events between them in a character's lane are spaced out in story order. The time
   * cursor uses it for "likely happening now", and `span` for "possibly now".
   */
  at?: number;
  /** Why `at` landed where it did (docs/DESIGN.md §4.4), so the site can explain the guess. */
  atReason?: AtReason;
  place?: string;
  characters: string[];
  arcs: string[];
  journeys: string[];
  tags: string[];
  status: Status;
  source?: { book: string; chapter?: string | number };
  /** In a foretold age: who foretells it (a character id, e.g. Mandos), when the source names one. */
  foretoldBy?: string;
  title: LocalizedText;
  /** How to say the title, when it is a hard name (the Ainulindalë). */
  pronounce?: LocalizedText;
  summary: LocalizedText;
  /**
   * A short note for readers, in our own words: where the sources disagree or are silent, and
   * what the scene chose (the remade world's shape at the end of days). Shown in "About this
   * scene" and on the event's page.
   */
  note?: LocalizedText;
  links: EventLink[];
  /**
   * A battle's sides: groups of allied faction ids, each group against the others
   * (`[[elves, men, dwarves], [goblins, wargs]]`). Absent for events that aren't battles.
   */
  sides?: string[][];
  /** Present when the event can be played. */
  stage?: StageKind;
  /** Languages with a narration recording. */
  audio: Lang[];
}

/** What a character is doing at a moment of an event. */
export interface Keyframe {
  /** Normalised event time, 0 → 1. */
  t: number;
  /** Position inside the event's diorama (local units, origin at the tile centre). */
  x: number;
  z: number;
  /**
   * How high the character stands above the ground here, in tile units (default 0).
   *
   * A figure is placed on the kit's `terrain` mesh, which is the walkable ground. A kit also
   * builds things a character can be *on* — a log by the fire, a bench outside the inn, a
   * doorstep, a bridge — and the terrain runs underneath those, so a troll sitting on a log
   * placed at ground level is buried in it to the waist. `y` is the author saying how far up
   * that surface is. Staging already names an exact spot in a tile the kit built; this is the
   * third number of that spot.
   *
   * It is interpolated like `x` and `z`, so a figure can step up onto something and down again.
   */
  y?: number;
  /**
   * How far a figure in the air is tipped, in degrees, eased between keyframes like `y`; level
   * where a keyframe says nothing. `bank` rolls it about its own length (positive: its left side
   * up; 180 is on its back), `pitch` lifts its nose (negative: a dive). Only on a figure aloft,
   * and never carried to a rider.
   */
  bank?: number;
  pitch?: number;
  /**
   * What the figure does from here. A figure moving between keyframes walks, or runs or flies if
   * the keyframe it is going to says `run` or `fly`; seated at both ends it is carried, and stays
   * seated (a dwarf on an eagle's back). `hang` is one holding on under what carries them (Bilbo
   * from Dori's legs): caught hold of in an instant, at that keyframe, and carried from there.
   */
  action?: (typeof TRACK_ACTIONS)[number];
  /**
   * The action is done once, from its clip's first frame at this keyframe to its last at the
   * next, instead of looping on the event's seconds. The length of the clock (the recording's,
   * or the staging's) can't then move a moment inside the clip, like the loosing of an arrow.
   */
  once?: boolean;
  thought?: LocalizedText;
  /**
   * A point on the ground the figure turns to face from this keyframe on, standing still or
   * not (a move from the same keyframe takes the heading back). Without it a figure faces the
   * way it last walked, which is wrong for one who has sat down to face the fire.
   */
  look?: { x: number; z: number };
  /**
   * From this keyframe on the figure can't be seen (Bilbo with the Ring on), until one says
   * `false`: drawn faint, so a visitor can still follow where it goes (src/scene/unseen.ts).
   */
  unseen?: boolean;
  /**
   * On a beast's back from here (`EventDetail.beasts`): written by the build into a rider's
   * track from the beast's, never authored. The rider rides (or sits), goes where the beast goes, and its
   * `y` is how high that back is above the ground under it.
   */
  mounted?: boolean;
  /**
   * Written by the build into a rider's keyframe when the beast's move to it is a flight: the
   * rider takes the same straight line through the air, whatever the ground does below (an eagle
   * and the dwarf on its back). Never authored.
   */
  flown?: boolean;
}

/** Every action a character's keyframe may name; the build rejects any other. */
export const TRACK_ACTIONS = ['idle', 'walk', 'run', 'fly', 'fight', 'talk', 'hide', 'sit', 'play', 'sleep', 'lie', 'hang', 'ride'] as const;

/**
 * What a figure is seen to do: a keyframe's action, or `fly-fire`, which no staging writes. It is
 * a `fight` up in the air (`flownFight` in src/timeline.ts; docs/MODELS.md, "Clips"). (`ride` is a
 * rider astride a beast that goes on foot: the build writes it from the beast's `from`, and a
 * staging may write it for that beast's rider before then.)
 */
export type PoseAction = (typeof TRACK_ACTIONS)[number] | 'fly-fire';

export interface Track {
  characterId: string;
  keyframes: Keyframe[];
  /**
   * This event's model for the character, overriding `Character.model` (same URL form). Empty
   * (staging's `model: placeholder`) draws the placeholder figure even where they have one.
   */
  model?: string;
  /**
   * Other models the character takes on partway through the event, with rising `t`: each holds
   * from its `t` to the next, and an entry without `model` goes back to the usual one. The trolls
   * caught by the dawn; a dwarf in silk and cut free again. Pure in `t` (`modelAt`), so scrubbing
   * back shows the earlier model.
   */
  becomes?: { t: number; model?: string }[];
}

/**
 * A pony, a horse or an eagle on a diorama (staging `beasts`): it stands, walks or flies and may
 * carry a rider, whose track the build then writes from this one. Not a character: it has no page
 * and no name. It walks while its keyframes take it somewhere and stands otherwise, so they carry
 * no action, except `fly` (#290): a move to a `fly` keyframe flies, a straight line through the
 * air as a character's does, and it hovers, still flying, where it stays.
 */
export interface Beast {
  id: string;
  /** A model under data/models/props/ or characters/, with `idle` and `walk` clips (and `fly` where it flies). */
  model: string;
  /** Its height against the model's own (1 by default). */
  scale?: number;
  /** Other models from a moment onwards, as a track's: the pony with a sack of gold on its back (#307). */
  becomes?: { t: number; model?: string }[];
  /** The riding clips of the rider's rig (src/data/ride.ts), added to their model while they ride. */
  ride?: string;
  /** The character on its back, from the first `mounted` keyframe of their track on. */
  rider?: string;
  keyframes: Keyframe[];
}

/** `one` is a single creature (the spider Bilbo kills), drawn larger than a crowd's figure; the rest are blocks. */
export const ARMY_SIZES = ['one', 'small', 'medium', 'large'] as const;
export type ArmySize = (typeof ARMY_SIZES)[number];
/**
 * `fall`: on reaching the keyframe the army goes down where it stands and stays down (nothing may follow it):
 * a person on their back, the head behind the way they face; a creature rolled over, legs up.
 * `sleeping`: one unarmed person asleep on a seat at a table, head on their folded arms (#425).
 */
export const ARMY_ACTIONS = ['idle', 'walk', 'run', 'fight', 'fall', 'sleeping'] as const;
export type ArmyAction = (typeof ARMY_ACTIONS)[number];
/** Faction kinds a diorama has a look for (src/scene/armies.ts); any other kind is drawn as men, and the build warns. */
export const ARMY_KINDS = ['elf', 'man', 'dwarf', 'goblin', 'orc', 'hobbit', 'wolf', 'warg', 'eagle', 'spider'] as const;
export type ArmyKind = (typeof ARMY_KINDS)[number];

/** Where an army's centre is at a moment of an event, and what it is doing. Off the tile = offstage. */
export interface ArmyKeyframe {
  t: number;
  x: number;
  z: number;
  action?: ArmyAction;
  /** How far under the ground the figures stand (0 or less): a crowd that has taken to the water. */
  y?: number;
  /**
   * The point a standing crowd turns to look at from this keyframe on, until it next moves. For a
   * sleeper, the point it faces (the table); for one down from their first keyframe, their head lies toward it.
   * On a keyframe whose action is `fight`, the move to it keeps the army facing this point (#502).
   */
  look?: { x: number; z: number };
  /** `sleeping` only: the seat's and the table top's height above the ground. */
  seat?: number;
  table?: number;
}

/** A faction's host or crowd on a diorama, drawn as a block of small figures in its colour; named characters keep their own tracks. */
export interface Army {
  faction: string;
  size: ArmySize;
  /** A gathering rather than a host (guests, townsfolk): no spears, and no helms. */
  unarmed?: boolean;
  /** What soldiers carry instead of their usual spear (or, for dwarves, mattock): archers, axemen. */
  weapon?: 'bow' | 'axe';
  /** Foot soldiers in ranks this many across (a file, to go where a block would not fit); default a block wider than deep. */
  abreast?: number;
  /** How much bigger its figures are drawn, and stand apart (0.5–3; default 1): a town's people as tall as its named men. */
  scale?: number;
  keyframes: ArmyKeyframe[];
}

/**
 * A body of people at map scale (an arc's staging.yaml `hosts`, docs/DESIGN.md §4.10).
 *
 * A tile `army` is a block of small figures with a count and legs; across a country a host is a
 * **mark on a map**, and a thousand orcs and ten thousand differ in how much of the country they
 * fill, not in how many bodies can be counted. So the map has its own closed vocabulary, and
 * `armies` stays honest at tile scale.
 */
export const HOST_MARKS = ['column', 'mass', 'swarm', 'trickle', 'fleet', 'flight'] as const;
export type HostMark = (typeof HOST_MARKS)[number];
/** What a host does on the way to a keyframe. `hold` and `fight` happen where it stands; `fade` thins the mark to nothing. */
export const HOST_ACTIONS = ['march', 'ride', 'sail', 'fly', 'flee', 'hold', 'fight', 'fade'] as const;
export type HostAction = (typeof HOST_ACTIONS)[number];
/** How much of the country a mark fills, 1 to 5. Never a count of soldiers (§4.4 applies to numbers too). */
export const HOST_WEIGHTS = [1, 2, 3, 4, 5] as const;

/**
 * Where a host is at a moment of an arc's telling. Exactly one of `at` (a place, whose `map:`
 * coordinates the map already knows) or `x`/`z` (a point that is no place: a pass, a river
 * crossing, open sea), in map units. A keyframe may change the host's `mark` or `weight` from
 * there on: a column that arrives and becomes a mass besieging a city is one body of people.
 */
export interface HostKeyframe {
  t: number;
  /** A place id (preferred wherever a place exists). */
  at?: string;
  x?: number;
  z?: number;
  action?: HostAction;
  mark?: HostMark;
  weight?: number;
  /** `false`: from here to the next keyframe the host is drawn without its name (a dash its name could not follow). */
  named?: boolean;
}

/** A host on the map: a faction (its name and banner colour) or its own `label` and `color`, never both. */
export interface Host {
  faction?: string;
  label?: LocalizedText;
  color?: string;
  mark: HostMark;
  weight: number;
  keyframes: HostKeyframe[];
}

/**
 * A journey painted along its waypoints inside an arc's telling (`roads`): nothing before
 * `from`, painting itself between `from` and `to`, the whole road after. A leg with no event on
 * it is plain road, which is how the map says which parts of a journey we have told.
 */
export interface Road {
  journey: string;
  from: number;
  to: number;
}

/** When the telling reaches one of the arc's events: it lights at `t` and stays lit. */
export interface ArcScene {
  event: string;
  t: number;
}

/** The light of a diorama at a moment (src/scene/lighting.ts has the look of each). */
export const LIGHT_PRESETS = ['dawn', 'morning', 'day', 'evening', 'dusk', 'night', 'firelight', 'feast', 'flash', 'daybreak'] as const;
export type LightPreset = (typeof LIGHT_PRESETS)[number];
/** A scape named at `t` (staging.yaml `scape`): the sound fades evenly from one key to the next. */
export interface ScapeKey {
  t: number;
  scape: string;
}

/** From `t` on, the light moves towards `preset` (staging.yaml `light`); between keys it blends. */
export interface LightKey {
  t: number;
  preset: LightPreset;
}

/**
 * Where the view looks at a moment, and how much ground it holds (staging.yaml `camera`).
 *
 * Without this an event is seen from one fixed wide shot holding the whole tile, which is right
 * for a scene played across a hillside and wrong for one played in a room: at that distance a
 * hobbit is a few dozen pixels and an interior is a tenth of the picture, so the action gets
 * pushed out onto the open ground where it can be seen. The framing is the author's, like the
 * light and the blocking, and it is interpolated between keys so the view glides.
 */
export interface CameraKey {
  t: number;
  /** The point on the ground the view centres on (tile units, origin at the tile centre). */
  x: number;
  z: number;
  /**
   * How much ground to hold in frame: the side of a square centred on (x, z) that is kept
   * visible, in tile units. The whole tile is 14 across; Bag End's parlour is about 3.
   */
  width: number;
  /**
   * The same, for a phone held upright (staging.yaml `portrait`; DESIGN §9.3). A tall narrow
   * window is limited by its width, so the `width` that frames a room well on a monitor draws
   * every figure about a third the size on a phone. Optional: a key without one means its `width`.
   * Between a monitor and a phone the two are blended by the window's aspect (`framingWidth`).
   */
  portrait?: number;
}

/**
 * A cover the diorama lifts away so the scene under it can be seen (staging.yaml `reveal`).
 *
 * A scene played indoors is hidden by whatever keeps the weather off it: the earth over a
 * hobbit-hole, a hall's shingled roof, an inn's thatch. Rather than build those places open —
 * which would cost them their silhouette, and a hobbit-hole is its hill — a kit names each
 * cover (an object called `cover-<name>`), and the staging says when it rises out of the way,
 * like a lid off a doll's house. `amount` is 0 for closed and 1 for fully lifted, eased between
 * keys, and it is the author's call at every moment, never a consequence of where the camera is.
 */
export interface CoverKey {
  t: number;
  /** Which cover: the `<name>` of a `cover-<name>` object in the kit (`hill` for Bag End). */
  cover: string;
  /** 0 = closed, 1 = lifted clear and faded out. */
  amount: number;
}

/**
 * What a kit names that can burn or sink (staging.yaml `kit`): an object called `burn-<name>` or
 * `sink-<name>`.
 */
export const KIT_PART = /^(burn|sink)-[a-z0-9-]+$/;

/**
 * A part of the diorama burning or sinking (staging.yaml `kit`; docs/DESIGN.md §9.7): Lake-town
 * set ablaze and falling into the lake, fir-trees fired under the company, a town in ruins. The
 * kit names the part and the staging says how far gone it is at each moment, eased between keys
 * as a cover's lift is.
 */
export interface KitKey {
  t: number;
  /** The name of a `burn-<name>` or `sink-<name>` object in the kit. */
  part: string;
  /** 0 = as built, 1 = burnt out (`burn-`) or gone under (`sink-`). */
  amount: number;
}

/**
 * The whole vocabulary of one-shot sounds (src/sound/engine.ts). It is small on purpose: each is
 * a shape the engine can build out of noise and a filter, and a cue nobody can synthesize is a
 * cue that would simply be silent. It lives here because the content build checks `sound` against
 * it and the site plays from it.
 */
export const CUES = [
  'step',     // a foot down (never authored: it comes from the gait)
  'knock',    // knuckles on a door
  'door',     // a leaf swinging, and its latch
  'thud',     // something heavy set down, or a fall
  'clang',    // metal on metal
  'splash',   // into water
  'crack',    // wood breaking, a whip, a stone split
  'whoosh',   // something large moving past
  'wings',    // one slow wingbeat
  'rumble',   // stone moving, thunder, a mountain at work
  'chime',    // a bell, or elvish glass
  'pour',     // drink into a vessel
  'clatter',  // crockery and cutlery
] as const;

export type CueKind = (typeof CUES)[number];

/**
 * What an author may write in `sound`: everything but a footstep, which comes from the gait and
 * placed by hand would land where the legs are not.
 */
export const AUTHORED_CUES: readonly CueKind[] = CUES.filter((c) => c !== 'step');

/**
 * A sound that belongs to a moment rather than to a place (staging.yaml `sound`).
 *
 * The ambience of an event comes from its place and the hour, with nothing authored (DESIGN §9.5);
 * what the story *does* — a knock at a door, crockery on a table, a sword, a wingbeat — belongs to
 * a beat, so the author places it at a `t`, for the same reason the camera and the covers are
 * authored: a knock that happened because somebody was standing near a door would be a sound
 * caused by the blocking rather than by the story. Footsteps are the exception, and come free from
 * the gait. `cue` is one of `CUE_KINDS` in src/sound/cues.ts.
 */
export interface SoundKey {
  t: number;
  cue: CueKind;
  /** Louder or softer than that cue's own level (1 by default). */
  gain?: number;
}

export interface Beat {
  id: string;
  t: number;
  label: LocalizedText;
}

/** One passage of narration: what the audio reads and the screen shows, starting at `t`. */
export interface NarrationSegment {
  id: string;
  /** Moment of the animation this passage belongs to (0 → 1). */
  t: number;
  text: LocalizedText;
}

/** A narration recording in one language. */
export interface NarrationAudio {
  /** Path relative to the site root. */
  src: string;
  /** Length in seconds; the event lasts this long in this language. */
  duration: number;
  /** Second at which each passage begins, same order as `narration`. */
  starts?: number[];
}

/** A patch of ground, as an ellipse: its middle and its radius each way, in tile units. */
export interface Patch {
  x: number;
  z: number;
  rx: number;
  rz: number;
}

/** The shortest the build allows between two flashes, in seconds of the staging's own duration. */
export const LIGHTNING_GAP = 3;

/**
 * A storm over a diorama (staging.yaml `storm`; src/scene/storm.ts): rain that falls on the `rain`
 * patches and not on the `dry` ones (a cave's floor, under a lid that has been lifted), as hard as
 * `keys` say, and lightning that strikes at each `lightning` t.
 */
export interface Storm {
  rain: Patch[];
  dry?: Patch[];
  /** 0 dry to 1 pouring, eased between keys. */
  keys: { t: number; amount: number }[];
  lightning?: number[];
}

/** A playable event: loaded from data/events/<id>.json when opened. */
export interface EventDetail extends EventSummary {
  stage: StageKind;
  /** Length when no recording exists for the current language, in seconds. */
  durationSeconds: number;
  narration: NarrationSegment[];
  beats: Beat[];
  tracks: Track[];
  /** A battle's armies, or another event's crowds (staging.yaml `armies`), when it has any. */
  armies?: Army[];
  /** The crowd figures' model (a URL), when an army is of people (src/data/crowd.ts). */
  crowd?: string;
  beasts?: Beast[];
  /** The place built for this event (staging.yaml `set`: a kit model's URL), instead of the generic tile. */
  set?: string;
  /** How the light changes through the event (staging.yaml `light`); without it, a fixed day. */
  light?: LightKey[];
  /** A grade (src/scene/grade.ts) for this event in place of its place's own: Yule's snow is cool, the summer visit is not. */
  grade?: string;
  /** A scape (src/sound/scape.ts) for this event in place of its place's own: a chamber deep under a mountain whose slopes are windy.
   * A list of them where the scene goes from one to another (out of doors to the hearth). */
  scape?: string | ScapeKey[];
  /** How the view is framed through the event (staging.yaml `camera`); without it, the whole tile. */
  camera?: CameraKey[];
  /** Covers the set lifts away (staging.yaml `reveal`); without it, the place stays shut. */
  reveal?: CoverKey[];
  /** Parts of the set that burn or sink (staging.yaml `kit`); without it, the set stands as built. */
  kit?: KitKey[];
  /** Rain and lightning (staging.yaml `storm`); without it, fair weather. */
  storm?: Storm;
  /** One-shot sounds at their moments (staging.yaml `sound`); the ambience needs no authoring. */
  sound?: SoundKey[];
  audioFiles: Partial<Record<Lang, NarrationAudio>>;
  /** Every file this event can fetch beyond the site, with its size (scripts/content/payload.ts). */
  payload: PayloadFile[];
}

/** One file of an event's download: its URL in the site and its size on disk. */
export interface PayloadFile {
  src: string;
  bytes: number;
  kind: 'set' | 'model' | 'recording';
}

/**
 * An arc that tells its own story over the map (data/arcs/<id>.json, docs/DESIGN.md §4.10):
 * the event machinery at map scale. One clock, passages at a `t`, an authored `camera` — and no
 * `light`, `sound` or `reveal`, because a map is not a place and a country has no hour.
 */
export interface ArcDetail extends Arc {
  /** Which map it plays on. */
  map: MapId;
  /** Length when no recording exists for the current language, in seconds. */
  durationSeconds: number;
  narration: NarrationSegment[];
  beats: Beat[];
  /** How the view sweeps the map, in map units (as an event's `camera`, §9.3). */
  camera?: CameraKey[];
  /** When the telling reaches each of the arc's events; the rest are drawn hollow from the first frame. */
  scenes: ArcScene[];
  /** Bodies of people moving over the country. */
  hosts: Host[];
  /** Journeys painted along their waypoints. */
  roads: Road[];
  audioFiles: Partial<Record<Lang, NarrationAudio>>;
}

/** data/scripts/<id>.json: an event's narration as text, for every event that has a narration.yaml. */
export interface EventScript {
  id: string;
  passages: { id: string; text: LocalizedText }[];
}

/** One step of a character's lane: an event they are in, or a waypoint of one of their journeys. */
export type LaneEntry = { event: string } | { journey: string; waypoint: number };

/** data/index.json */
export interface ContentIndex {
  ages: Age[];
  characters: Character[];
  places: Place[];
  arcs: Arc[];
  journeys: Journey[];
  /** Every event: timeless ones first (by age order), then by axis position. */
  events: EventSummary[];
  byCharacter: Record<string, string[]>;
  /**
   * Each character's lane (docs/DESIGN.md §3.2): their events in story order, with the legs
   * of their journeys that no event of theirs covers placed between them.
   */
  lanes: Record<string, LaneEntry[]>;
  byPlace: Record<string, string[]>;
  /** The sides in battles. */
  factions: Faction[];
  /** Derived: each faction's battles (events whose `sides` name it), in story order. */
  byFaction: Record<string, string[]>;
  /** Derived: factions that are only ever a crowd: an event's `armies` draws them, and no battle or telling has them. */
  crowds: string[];
  /**
   * Each character's family (docs/DESIGN.md §3.6, §4.11), derived from the authored `parents`,
   * `spouse`, `betrothed` and `twin` with the reverses marked — exactly as byCharacter and lanes
   * are derived. Every character has an entry, even one with no kin at all.
   */
  family: Record<string, Family>;
  /** Derived: the connected parts of the parentage graph. */
  houses: House[];
  /** The maps that have a geography to draw (`data/maps/<id>.json`): the world view offers no other. */
  maps: MapId[];
}
