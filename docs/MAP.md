# The maps: place coordinates

Every place in `content/places/` says where it is, so the world view (the middle zoom level,
`docs/DESIGN.md` §3) can put a place, a journey and an army somewhere, and so a route can be
drawn between two of them. This file is the whole scheme. It lives apart from `DESIGN.md`
because it is a reference an author reaches for while writing a place file, not a decision to
read once.

**We author numbers, never a drawing.** Relative position is fact — Hobbiton west of Bree,
Weathertop on the Road between Bree and the Ford, Gondolin encircled east of Sirion — and the
IP rules (`CLAUDE.md`) allow reading that off a published map as reference. No map image is
fetched, traced, scanned, layered or committed. Our own low-poly coastlines and mountains can
then be drawn, redrawn and replaced *at the same coordinates*, because the coordinates were
never the picture.

## The maps

Coastlines change, so one frame cannot hold the whole history. There are four maps, each with
its own origin and its own frame:

| `on` | Covers | Origin (0, 0) |
|---|---|---|
| `middle-earth` | Middle-earth from the end of the First Age on: the Second, Third and Fourth Ages | **Bree**, at the Prancing Pony |
| `beleriand` | the drowned north-west of the First Age | the **gates of Angband** |
| `aman` | the Undying Lands: Valinor, the Pelóri, Eldamar | **Tirion** upon Túna |
| `numenor` | the island, in the Second Age | **Armenelos**, at the foot of the Meneltarma |

`middle-earth` is the default when `on` is left out, since most places are on it.

Beleriand sinks at the end of the First Age, so its places share no frame with later
Middle-earth: a place on both ranges gets **one entry per map**, not an averaged compromise.
Only `ered-luin` (the Blue Mountains) needs that today — Beleriand's eastern wall and the
Shire's western one are the same range seen from two sides of a changed coast.

Each origin is a landmark chosen because everything near it is measured from it in the books:
nearly every distance in *The Hobbit* and *The Lord of the Rings* is told as so many miles
along the Road from Bree, and nearly every First Age position as so far from Angband.

## Axes and units

The ground plane is **x / z**, because y is up everywhere in the codebase (three.js, and
`staging.yaml`'s keyframes).

- **+x is east**, −x west.
- **+z is south**, −z north.
- **one unit is ten miles.**

So a place is `{ x: 12, z: -2 }` for *120 miles east of Bree and 20 miles north of it*. Looked
at from above with north up, x runs right and z runs down the screen, the way a map is read.

Ten miles to the unit was chosen so a whole number is already as precise as the sources are:
nobody knows where Weathertop is to the mile. Write **integers** for anything at country scale,
and **one decimal** (one mile) only inside a region, where it means something — Bag End sits a
little up the Hill from Bywater, so they are `-12.2` and `-11.8`, not the same point.

Spans, for a sense of the numbers: Middle-earth runs about x −40 (the Grey Havens) to +75
(Erebor) and z −13 (Erebor) to +129 (Umbar). Beleriand runs about x −24 to +38 and z −1 to +48.
Nothing we draw reaches ±500, and the build rejects an `x` or `z` past that as a typo.

## Writing a place's coordinates

A point:

```yaml
map: { on: middle-earth, x: 12, z: -2 }   # about 120 miles east of Bree, north of the Road
```

A **region** — a land or a forest rather than a spot — adds `radius`, how far it reaches from
that centre, in the same units:

```yaml
map: { on: middle-earth, x: -14, z: -1, radius: 7 }   # the Shire, Far Downs to the Brandywine
```

`radius` is one honest number, not a shape: it says *the Shire is about 140 miles across and
centred here*, which is all a label, a glow or a hit area needs. A region is deliberately not
drawn as a polygon, because we do not know its outline to that precision and inventing one
would be inventing geography.

A **long place** — a river, a mountain wall, a forest far longer than it is wide — runs along a
`line` instead, a course of `[x, z]` points in order, with an optional `width`, edge to edge:

```yaml
map: { on: middle-earth, x: 58, z: 15, line: [[60, -12], [57, 36]], width: 15 }   # Mirkwood
map: { on: aman, x: 2, z: 0, line: [[3, -30], [2, 0], [3, 30]], width: 5 }        # the Pelóri
```

A river takes no width and is drawn as a line; a wall or a forest is a band along it. This is
one shape and not a second kind of polygon, and it does not break the rule above: **a line is
not an outline**. We do not know where Mirkwood's eaves wander, but we do know which way it runs
and that the Forest Gate is on its western edge, and the books walk the Anduin past a dozen
places they name. So a course is threaded through places the content already holds — the
Anduin through Sarn Gebir, the Argonath, Osgiliath and Pelargir — and a breadth is set by what
the place's own neighbours say of it: Mirkwood is as wide as the Forest Gate and the
Elvenking's halls need it to be, and no wider, so Beorn's house stays out in the vale.

It exists because a circle failed three times: the Pelóri are a wall, not a disc; a circle wide
enough to reach the Elvenking's halls also covered the Anduin vale; and the black fleet's voyage
had nowhere to be but the port it left from. `radius` and `line` never go together — a region is
round or it is long.

The anchor, `x`/`z`, stays: it is where a pin or a name goes. It must lie on the band, within
half the `width` of the line (or twenty miles of a line with none), or the build refuses it, so
a typo in either cannot put a river's name a hundred miles from its water. A journey leg to a
long place is measured to the **nearest point of its course**, not to the anchor: a company
meets the Anduin wherever it reaches the river, and Pelargir stands on it. The world view draws it the
same way: a road that stops at a long place passes through the point of its course nearest where it came
from (`roadOf` in `src/worldScope.ts`), never through the anchor. All of this distance
lives in `src/data/geometry.ts`, as date math lives in `calendar.ts`.

**A road is straight between its stops** (`roadOf`), and an arc's telling paints it that way (#140).
A journey whose way goes round a feature needs a stop on the way, and the stop must be one the text
gives: the survivors of Gondolin leave by Cirith Thoronath, cross the mountains into the Vale of
Sirion and go down it through Nan-tathren to the Havens, each a stop of `the-flight-from-gondolin`,
so that no leg crosses Tumladen (a test samples every leg against the ring). The vale is a `line`
whose course begins below the Pass of Sirion, so the road from the cleft meets it there, outside the
ring, without a stop at the Pass, which the chapter never names (review of #177). A telling does not paint a road that cuts across a ring the people went round: it tells the
wrong story on the map, so such a road waits for its stops.

A place on **more than one map** gives a list:

```yaml
map:
  - { on: middle-earth, x: -33, z: 0, radius: 15 }
  - { on: beleriand, x: 38, z: 26, radius: 18 }
```

A place that belongs to **no map we draw** says so, with a comment saying why:

```yaml
map: nowhere   # in the Walls of the World, not in Arda at all
```

That is not the same as leaving `map:` out. `nowhere` is a decision; a missing `map:` is an
omission, and the build warns about one at a place where a scripted or staged event happens.
Five places are `nowhere` today: `almaren` and `cuivienen` (before or beyond every mapped
coast), `utumno` (only ever "the far north"), `helcaraxe` (the ice *between* Aman and
Middle-earth, so in neither frame) and `door-of-night` (outside the world).

**Two places that are one place take the same coordinates.** `minas-ithil` and `minas-morgul`,
`orodruin` and `mount-doom`, `eregion` and `hollin`, `dorthonion` and `taur-nu-fuin` are the
same ground under two names at two times, and saying so with equal numbers is more honest than
nudging them apart.

### How to place a new one by hand

1. **Find the nearest place that already has coordinates** — ideally the one the sources measure
   from. Read its `x`/`z`.
2. **Say in miles which way and how far** the new place lies from it, from the texts: *Lake-town
   is about 30 miles down the Long Lake from the Forest River's mouth.*
3. **Divide by ten, add to the neighbour.** East adds to `x`, south adds to `z`.
4. If it is a land rather than a spot, give it a `radius`: half its width, in units. If it is
   long — a river, a range, a long forest — give it a `line` through the places the sources put
   on it, and a `width` if it has one; then put the anchor somewhere on it.
5. Put the reasoning in a `#` comment on the line. Every place has one; they are what makes
   the next correction cheap.
6. `npm run content`. Nothing checks whether geography is *right* — only an author can — so the
   comment is the check.

Where the sources give no distance, claim less: a region with a wide `radius` says *somewhere
around here* far more honestly than a point does.

## What the build does with it

`scripts/content/build.ts` parses `map:` into `Place.map`, an array of
`{ on, x, z, radius?, line?, width? }` (`PlacePoint` in `src/data/types.ts`), one entry per map, carried into
`public/data/index.json`. A stage drawing one map picks its entry:

```ts
const here = place.map?.find((p) => p.on === 'middle-earth');
```

Errors: an unknown `on`, a missing or non-numeric `x`/`z`, a non-positive `radius`, a value
past ±500, a `line` of fewer than two `[x, z]` points or running off the map, a `width` without
a `line` or not positive, `radius` and `line` together, an anchor off its own band, the same map twice, or a `map:` that is neither a mapping, a list of mappings, nor
the word `nowhere`. An unknown field inside an entry is a warning, like everywhere else.

Warning: a place with no `map:` at all where a `scripted` or later event happens — the world
view would have nowhere to put that event.

## Geography: the drawing

Places say where things are; `content/maps/<map>.yaml` says what lies between them. One file per
map (`middle-earth.yaml` and `beleriand.yaml` today), read by `scripts/content/maps.ts`, compiled to
`public/data/maps/<id>.json` (`MapGeography` and `MapFeature` in `src/data/types.ts`), and drawn
under the places by `npm run map` and, later, by the world view's terrain. It is **apart from the
places on purpose**: redrawing a coast never moves a place, and the build can check the two
against each other.

**The outline is coarse, and never digitised from a published map.** The same rule as the
coordinates (above, and the IP rules in `CLAUDE.md`): the coastline and the mountains' outlines
are Christopher Tolkien's and Pauline Baynes' drawing, not facts. What the texts give us is
which way a range runs, which places stand on a shore, which river passes which city. So every
point of every outline is one of two things, and the build warns about a third:

- **a place id** (`grey-havens`): that place's own anchor on this map, which is a fact we hold; or
- **an `[x, z]` with a comment** saying which text, or which neighbouring place, puts it there,
  or that it is a guess at a straight stretch or the picture's frame;
- a bare coordinate with no comment is a warning (*has no reason comment*).

A sea or a lake of **more than forty points** is a warning too: forty is more coast than the
books describe, and a longer outline is a coastline traced. Ten or fifteen points is the
intended grain.

```yaml
map: middle-earth
seas:
  - id: gulf-of-lune
    name: { en: The Gulf of Lune, es: El Golfo de Lune }
    points:                      # a polygon, closed by the last point back to the first; at least three
      - [-46, -9]                # where the Gulf opens on the sea (an edge the sea shares: open)
      - grey-havens              # the Havens stand at its head
      - [-46, 1]                 # the south shore
lakes:    [ … ]                  # polygons too: Long Lake, Nen Hithoel, Evendim
ranges:
  - id: misty-mountains
    name: { en: The Misty Mountains, es: Las Montañas Nubladas }
    height: 5                    # 1 (low hills) to 5 (the highest peaks); anything else is an error
    width: 3.5                   # edge to edge, in units
    snow: true                   # its crests carry snow; left out, the range is bare rock however tall
    fine: true                   # seen close: the ground by it is cut finer than the grid (the Lonely Mountain and its spurs)
    course: [ … ]                # [x, z] points or place ids, at least two
rivers:
  - id: anduin
    place: anduin                # a river already held by a place with a `line`: the same course
  - id: isen
    name: { … }
    course: [ … ]
forests:
  - id: mirkwood
    place: mirkwood              # a place's `line` and `width`, or its `radius` as a round wood
  - id: chetwood
    circle: { x: 3, z: -3, radius: 2 }   # a round wood with no place of its own; comment the reason
  - id: eryn-vorn
    width: 4
    course: [ … ]
grounds:                         # country that is neither wood, water nor mountain, and is not grass (#143)
  - id: mordor
    name: { en: Mordor, es: Mordor }
    kind: ashen                  # ashen, marsh or barren; anything else is an error
    points: [ … ]                # a polygon, like a lake's
```

`seas`, `lakes` and `grounds` are `points`; `ranges`, `rivers` and `forests` are a `course`. A `place:` takes
the course (and width, or radius) from that place's entry on this map, so the two can never
disagree. Naming a place that does not exist, or is not on this map, is an error.

**Not every edge of the water is a coast.** A point may be written `{ at: [x, z], frame: true }`:
the edge between two such points is the picture's frame, not a shore (Belegaer's north, west and
south sides). An edge that two waters share exactly, point for point, is water continuing into
water (the Gulf of Lune's and the Bay of Belfalas's mouths on the Great Sea). The build records
both as `open` on the feature, the indices of its edges (edge `i` runs from `points[i]` to
`points[(i + 1) % n]`), so whatever measures distance to a shore skips them and raises no
shallow seam across open sea. `frame` belongs to an outline, never to a course.

A feature taken from a place (`place:`) takes the place's width or radius and nothing else: a
`width:` beside `place:` or a `circle:` is an error, since a second figure would silently
replace the first. A river has no width, and one written there is warned about and not copied.

The build also checks the geography **against the places**: a place whose anchor lies inside a
sea or a lake and **more than ten miles (one unit) from its shore** is a warning (*is drawn … miles
inside it*). A port stands on the shore and a town on a lake stands at its edge, so within a
unit of the water passes; a place well out in it means a coordinate or an outline is wrong, and
one of them moves.

Errors: an unknown `map` id, a feature id that is not kebab-case or is repeated, a sea or lake of
fewer than three points, a course of fewer than two, a `range` whose `height` is not 1–5, whose `snow` or `fine` is not true or false, or whose
width is missing, a forest along a course with no width, a `ground` whose `kind` is not `ashen`, `marsh` or `barren`, a point past ±500, and a place that is
unknown or not on the map. `npm run map` draws the water, named ground, woods, ranges and rivers under the
places in `out/map/<map>.svg`, a review aid that never ships.

**A mountain that stands alone is a short, broad range** (the Lonely Mountain, Mount Doom): the terrain
has one way to raise ground. Its mass is drawn where the story needs it to be, so the Lonely Mountain's
lies north of the Gate and the plain the Five Armies fight on stays a plain.

### Beleriand

`content/maps/beleriand.yaml` (#142) follows the same rules and is drawn from The Silmarillion
alone, a comment on every point. What it holds: the Great Sea down the west (the Firth of Drengist
running in from Losgar at its mouth, Vinyamar on Nevrast's shore, the Falas, a shallow Bay of
Balar below with the Mouths of Sirion and of the Gelion on it); Lake Mithrim; the Iron Mountains
with Thangorodrim taller on them; the Ered Wethrin, which closes Hithlum on the east and, by its
southern arm, on the south; the Ered Lómin on Hithlum's west, with Nevrast beyond; the Echoriath
as a ring of eight points five units round Gondolin (the city stands on the open plain inside,
and the cleft, Cirith Thoronath, is cut in its north side; the Crissaegrim are its southern
peaks); Dorthonion; the Blue Mountains as the eastern wall; and the Sirion, Narog, Teiglin,
Esgalduin and Gelion, each rising and joining where the text puts it. Doriath's wood is drawn
smaller than the realm's radius so it never reaches Tumladen; Brethil's is the strip between the
Teiglin and the Sirion; Nan Elmoth is taken from its place. The north is not claimed: nothing
in the book draws the coast there, so the land simply runs off the slab. Gondolin stands east of the Sirion's
upper course (Dimbar lies south of the Echoriath, between the Sirion and the Mindeb), as its
anchor at x 8 has it. Distances inside it are the judgment the coordinates already were (see the
confidence list on #88), so a river or a ring may move when a place does.

## Terrain: the land under the map

`src/scene/mapTerrain.ts` builds the land from a map's geography (`MapGeography`, `MapFeature` in
`src/data/types.ts`, as #132 compiles them: `points`, `width`, `height`, `snow`, `circle`) and nothing else, so it is pure and a test can stand a place on it.

- `heightAt(geo, x, z)`: sea and lakes below 0 (deeper away from the shore), land at or above 0, a
  range rising with its `height` (1–5), at full height across its band and falling away within a unit past it (steep foothills, so a plain beside a range stays a plain), a river a
  shallow channel, a gentle deterministic undulation so flat faces differ.
- `surfaceAt(geo, x, z)`: `sea`, `lake`, `snow` (only on a range whose geography says `snow: true`, inside its band, where the crest passes the snow line: a height-5 range throughout, a height-4 range such as the White Mountains on its highest peaks, because crests vary along their length; never guessed from the height, so Mordor's walls are bare), `mountain` (a range's band and a quarter-unit flank),
  the named ground it lies in (`ashen`, `marsh`, `barren`), `forest`, else `land`. Water wins over everything; a river is a dip, never a surface, so a place
  on a river still stands on land.
- `buildTerrain(geo, { cell, palette })`: flat-shaded, vertex-coloured triangles on a slab with cut earth
  sides. `cell` 1 stays under 60 000 triangles, cell 2 (low quality) under 20 000 (a test). A geography whose extent would give more than `MAX_TRIANGLES` (60 000) at the asked cell is built at the finest cell that fits (`cellFor`): the real Middle-earth frame is a little wider than a cell of exactly 1 allows.
- **The facets** (#143): the grid's corners stray a little from square, the same way every time, and a face a coast crosses is cut there, so a shore follows its outline instead of stepping, at any zoom. By a range that says `fine: true` each face is cut into sixteen on the ground itself (with no gap where they meet the others), because a mountain narrower than two cells would otherwise be three great slabs up close. A wood's corners stand a little above its floor (the canopy; `heightAt`, where places and roads stand, does not change). Each face takes the colour of its surface: sea shallow to deep away from a coast, low ground easing to upland and, gently, to a north and a south tint, steep rock darker, pools in a marsh, and a tone of its own with no pattern.
- **The colours** are the palette's (`src/scene/mapPalette.ts`): a hex there is what a flat face shows under the stage's lights (`albedoFor`).
- The sea runs to the slab's edge: past the outermost point the geography draws, the ground continues as it is at the nearest point inside, so an ocean is never given a shore nobody drew. A place stands on land or within 1 unit of water (Lake-town stands on its lake); the terrain never sees places.
- `insidePolygon` and `distanceToPolygon` in `src/data/geometry.ts` say whether a point is in a sea
  or lake ring (exactly on an edge it may go either way; the terrain clamps its own extent a hair
  inside so the sea's edge holds) and how far it is from the shore. Map distance and containment live there only.

The sea's open edges (`open` on a sea or lake: the picture's frame, a gulf's mouth on the sea) are not coast. Shore distance skips them, so open water stays deep up to the slab's rim, with no seam across it and no step where a coast meets the frame.

## The world stage: how the map is drawn

`src/scene/worldStage.ts` puts the terrain on screen (docs/DESIGN.md §2, "World"; #137). It reads three things and nothing else: the geography (`data/maps/<id>.json`, `loadMap`), the places' `map:` entries for that map (`mapPoint` in `src/scene/mapView.ts` picks the entry whose `on` is the map), and the language.

- A place with a point is a **pin** at its coordinates, standing on the terrain's height there. A place with a `radius` or a `line` is a **region**: named, not pinned, at its anchor, and when the view is framed on it, marked in gold (a round region by a ring at its radius; a long one by an outline round its course at its half-width, `courseOutline`, so the line never runs through its own name).
- **Framing** a place (`focusFraming`): a point 36 units of ground across (three hundred and sixty miles: its road and its neighbours, not a pin filling the screen); a region its diameter with a quarter more; a long place its course. The whole map (`wholeMapFraming`) is its extent, so the longer side always fits; on a wide screen the view holds a little more and looks north of the middle, so the card at the top left lies over empty sea.
- **Rivers** are drawn from the geography as ribbons a few pixels wide on any zoom, the longer the wider (`riverPx`), smoothed through every point of their course (`smoothPath`), over the land and under the roads.
- **Quality**: `mapCell` in `QUALITY` (1, 1.5 and 2 units for high, medium and low) is the terrain's grid; `buildTerrain` still builds finer than asked only when the budget demands it (see "Terrain").
- A place on a map with no `content/maps/<map>.yaml` is not drawn, and its events do not offer the World button; `index.maps` is the list of maps that have a geography. A place on two maps (the Blue Mountains) opens on the one its age is told on: `mapFor(place, age)` in `src/worldLink.ts` (docs/DESIGN.md §2).

### Hosts on the map (#141)

A telling's hosts stand at these coordinates and are drawn at the map's scale: a mark's radius is
**0.18 of a unit (about two miles) a weight point**, kept between a floor and a ceiling in screen pixels, so
the same host is a speck's worth wide on the whole of Middle-earth and a few miles across on a valley. That
number is a size for the eye, not a claim about how far an army spread, which no source gives; weight is
never a count. Where a host stands is the staging's word, and **two hosts closer than 0.25 unit
(about two and a half miles) are a build warning**: where the books give a valley and a side and no
distance (the Five Armies), the battle is composed, each host on ground of its own around the place and on the
side the text puts it, and says so in a comment. See `docs/DESIGN.md` §4.10, "How a host is drawn".

## Confidence

The coordinates were authored in one pass and are **relative geography, not surveying**. The
places whose position is a judgment call rather than a reading are listed in
[issue #88](https://github.com/esgabo/ardatir/issues/88), grouped confident / approximate /
guessed, for an author to check against the texts. Correcting one is editing one number in one
file; nothing else moves, which is the point of keeping the coordinates separate from the
drawing.
