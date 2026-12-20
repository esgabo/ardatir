# Content

Everything Ardatir shows comes from here: one YAML file per thing, linked by id. Run `npm run content` to validate it; `npm run dev` revalidates on every save. The design behind it is in [`docs/DESIGN.md`](../docs/DESIGN.md) §4.

```
ages/          the ages and their place on the shared time axis
characters/    one file per character
places/        one file per place
arcs/          named periods that group events (The War of the Ring)
arcs/<id>/     an arc that tells its own story over the map: arc.yaml, narration.yaml, staging.yaml
journeys/      dated paths of characters between places
factions/      one file per side in battles (the Elves of Mirkwood)
events/<age>/<sort-key>-<id>/
  event.yaml       facts (every event)
  narration.yaml   the script (from status: scripted)
  staging.yaml     the animation (from status: staged)
  audio/<lang>.mp3 + audio/<lang>.yaml   a narration recording and its timing (optional)
```

Ids are kebab-case (`battle-of-the-pelennor-fields`) and match the file name. Every text is `{ en, es }`; English is required.

## Writing a new event

1. Make a folder under `events/<age>/`, named `<sort-key>-<id>`. **The sort key is the story order**: events are ordered by it, not by their dates. Use `YYYY-MM-DD-n`, as precise as you like, with a season written as a month (spring `03`, summer `07`, autumn `09`, winter `12`) and `-1`, `-2`… for events in the same stretch: `2941-07-1-captured-in-goblin-town`, `2941-07-2-riddles-in-the-dark`. First Age years get four digits: `0495-…`. Days outside the months sort under the month they sit beside: `2-yule` (first day of the year) as `01`, `1-yule` (last day of the year) as `12`, and the Lithe days (`1-lithe`, `midyear`, `overlithe`, `2-lithe`) as `06`, so Midsummer's Eve is `2941-06-…`.
2. Add `event.yaml` with `status: outline`. Start from this:

```yaml
id: battle-of-the-pelennor-fields
age: third-age
when:
  start: { age: third-age, year: 3019, month: 3, day: 15 }
  # end: { ... }          # for events that last
  precision: day          # day | month | season | year | decade | approximate
place: pelennor-fields
characters: [ theoden, eowyn, merry, witch-king ]
arcs: [ the-war-of-the-ring ]
journeys: []              # journeys this event is a stop on
sides:                    # battles only: groups of allied factions, each against the others
  - [ riders-of-rohan, men-of-gondor ]
  - [ host-of-mordor, haradrim ]
tags: [ lord-of-the-rings, battle ]
born: []                  # characters whose life begins in this scene (must be in `characters`)
died: [ theoden ]         # and whose life ends in it: the build dates them from this event's honest range
status: outline           # outline | scripted | staged | animated
source: { book: the-return-of-the-king, chapter: The Battle of the Pelennor Fields }
title: { en: The Battle of the Pelennor Fields, es: La batalla de los Campos del Pelennor }
summary:
  en: In our own words, two or three sentences.
  es: En nuestras palabras, dos o tres frases.
links:                    # only what time alone can't show; the build adds the reverse
  - to: battle-of-pelargir
    type: enabled-by      # caused-by | enabled-by | concurrent | crossing (+ causes, enables)
    note: { en: Why they connect., es: Por qué se conectan. }
beats:                    # named turning points; their times go in staging.yaml
  - { id: dawn, label: { en: Dawn, es: Amanecer } }
```

3. Any new character, place, arc or journey it mentions gets its own file. The build tells you which ids it doesn't know.

### Dates, honestly

- Fill only what the sources say. A season goes in `season:` (not a month); a known day needs its month.
- Days outside the months (Shire Reckoning, *The Return of the King* Appendix D) are named with `day:` and no month: `2-yule` (first day of the year), `1-lithe`, `midyear` (Mid-year's Day), `overlithe` (leap years only: every fourth year, except the last of a century), `2-lithe` (between months 6 and 7), and `1-yule` (last day of the year). Midsummer's Eve is `{ age: third-age, year: 2941, day: 1-lithe }` with `precision: day`. Summer includes the Lithe days; winter includes Yule.
- `precision` must match: `day` needs a day, `month` a month, `season` a season.
- Unsure? Claim less (`year`) and leave a `#` comment saying why.
- Events in a timeless age (before the world) have no `when`.

### What is foretold

Prophecy, not history (the Last Battle, the Second Music), goes in `events/foretold/`: the age `foretold` is timeless, comes after the Fourth Age, and has `foretold: true`, so the site marks every event in it as foretold (docs/DESIGN.md §4.8). Such an event has no `when`, **must have a `source`** (its page says where the prophecy comes from), and may say who foretells it:

```yaml
age: foretold
source: { book: the-lost-road, chapter: "Quenta Silmarillion" }
foretoldBy: mandos        # a character id; only in a foretold age; leave it out when the source names no one
```

Add a comment saying which version you tell and where the others differ. Links to history work as usual (`caused-by` the curse on Húrin's house).

### A note for readers: `note`

When the sources disagree or say nothing, and a scene had to choose, say so where visitors will see it, in our own words. Any event may have a `note`; it appears first in *About this scene* and under the summary on the event's page. Keep the details for the YAML comment.

```yaml
note:
  en: Tolkien never said what shape the world takes after the end, so this scene shows ...
  es: Tolkien nunca dijo qué forma tiene el mundo después del fin, así que esta escena muestra ...
```

## Writing the script: `narration.yaml`

Passages in order, one to three sentences each, in our own words. Set `status: scripted`.

```yaml
- id: fire
  en: Cold, wet and lost in the hills, the company spotted a light among the trees.
  es: Con frío, empapados y perdidos entre las colinas, vieron una luz entre los árboles.
- id: trolls
  en: ...
  es: ...
```

## Staging: `staging.yaml`

Where everything falls in the animation (`t` from 0 to 1), and the character tracks. Set `status: staged`.

```yaml
stage: diorama            # cosmos | diorama
duration: 24              # seconds, when there is no recording
narration: { fire: 0, trolls: 0.25 }       # every passage id, rising
beats: { dawn: 0.9 }                       # every beat id from event.yaml
tracks:
  - characterId: bilbo
    keyframes:
      - { t: 0, x: -4, z: 3, action: walk, thought: { en: ..., es: ... } }
```

A keyframe's `action` is one of `idle` (the default), `walk`, `run`, `fly`, `fight`, `talk`, `hide`, `sit`, `play` (an instrument, seated), `sleep` (asleep, on its side: the keyframe is the middle of the body and the head lies away from `look`), `lie` (the wounded and the dead, flat on the back and still: the middle of the body, and `y` the top of the bed or bier, with nothing taken off for a hip as a seat has; see below), `hang` (holding on under what carries them; see *In the air*); the build rejects any other. A figure moving between keyframes walks; it runs or flies if the keyframe it is going to says `run` or `fly`. There is no action for fire on the wing: a `fight` keyframe up in the air, come to from a `fly` one, is flown and breathes fire (below, *In the air*). A model without a clip for the action falls back (`docs/MODELS.md`, "Clips").

**Where the head of a `lie` figure goes.** It lies **toward the `look` written on that `lie` keyframe itself**. A `look` from an earlier keyframe does not count: a `lie` keyframe without one keeps the heading the figure had, and it falls straight back, its head **behind** the way it faced. Nobody turns round to lie down: a figure facing away from the `look` tips back onto it, and one facing toward it falls forward and rolls onto its back on the way down. (A sleeper turned to `lie` with a `look` at its feet does swing end for end where it lies; leave the `look` off to keep it as it was.) A move between two `lie` keyframes is a body **carried**: it stays lying the way it was, goes in a straight line from `y` to `y`, and makes no footstep. Its bearers are other figures, staged beside it.

An event may be staged in a place built for it, and say how its light changes:

```yaml
set: kits/shire/bag-end.glb   # a kit under assets/kits/ (docs/MODELS.md), instead of the generic tile
light:                        # the look at each t, blended between; without it, a plain day
  - { t: 0, preset: morning }   # dawn | morning | day | evening | dusk | night | firelight | feast | flash | daybreak
                              # daybreak: a brighter dawn, for a place whose grade halves the sun (a cave's morning)
                              # firelight: dark but for the hearth (a set's `fx-fire`); feast: the same fire, the whole table lit
  - { t: 0.75, preset: dusk }   # lamps, windows and fires light up, fireflies come out
grade: winter                 # optional: a grade from src/scene/grade.ts in place of the place's own (Yule's snow, cool)   # cave: Riddles in the Dark and the Goblin-town flight, the underground a little lifted
scape: cave                   # optional: a sound from src/sound/scape.ts in place of the place's own (a tomb under a windy mountain);
                              # or a list, faded between: [ { t: 0.82, scape: shire }, { t: 0.89, scape: hall } ]
```

A track may give the character this event's own model, `model: characters/bilbo/bilbo-travel.glb` (next to `characterId`), instead of their usual one (`docs/MODELS.md`). `model: placeholder` draws the placeholder figure there, where the usual model would be wrong and the right one isn't made yet (Beorn in the battle, a bear). It may also give a second model the character turns into partway through:

```yaml
  - characterId: william
    becomes: { t: 0.88, model: characters/william/william-stone.glb }   # the dawn catches the trolls
```

From that `t` the second model stands in the first one's place. Like everything else it is a function of `t`, so scrubbing back shows the troll alive again. Keep the track still from a little before the change, since the stone holds one pose.

A figure that changes more than once, or changes back, takes a list with rising `t`; an entry without `model` returns to the track's usual one (its `model`, else the character's):

```yaml
  - characterId: bombur
    becomes:
      - { t: 0.2, model: props/cocoon/cocoon.glb }   # wrapped in silk
      - { t: 0.6 }                                   # cut free
```

A `becomes` model is under `characters/` (the figure's own variants: stone, a sword in hand) or `props/` (a thing that stands in for the figure: the cocoon, the barrel). Anywhere else (`kits/`) is an error, and the model needs a clip for whatever the figure does while it wears it (a cocoon has `idle` only, so keep the figure `idle` until it is cut free). Swap back at the bottom of a fall, not the top: the figure's own model has no business hanging in the air.

This is also how a figure takes up a moving prop (a barrel, a cocoon, a boat): a model of the figure with the prop in it, never a track of its own.

Standing on something, `y`:

```yaml
      - { t: 0.2, x: 1.95, z: -0.85, y: 0.49, action: idle }   # on the stump by the fire
```

A figure is placed on the kit's walkable `terrain`, which runs underneath the things the kit builds on top of it — a log, a bench, a doorstep, a bridge. Without `y` a figure placed at a seat's own spot stands *inside* it, buried to the waist. `y` is how high that surface is, in tile units; it is interpolated like `x` and `z`, so a figure can step up onto something and down again. Leave it out for anyone on the ground.

Facing, `look`:

```yaml
      - { t: 0.55, x: -1.6, z: -3.2, y: 0.01, action: sit, look: { x: -3.4, z: -3.65 } }   # on the stool, facing the hearth
```

A figure faces the way it last walked, which is wrong for one who has sat down to face the fire. `look` is a point on the ground (a point, so nobody has to know which way the compass runs): from that keyframe the figure turns to face it, standing or not, over the same third of a second a turn on the move takes. A move from the same keyframe takes the heading back. Give every `sit` and `play` a `look`.

A figure that `sit`s or `play`s (an instrument, seated) is put on its seat with `y` = **the seat's height above the ground − the pose's hip height** (how high the hips are in that figure's seated clip, in tile units), so `y` is often negative for a low seat. A figure moving to a seat walks there, so give it a `sit` keyframe where it arrives and another where it gets up: seated at both ends of a move it is carried (below), not walking. The build warns when two figures end up in the same spot (`stand inside each other`), since nothing pushes them apart at render time — where everyone stands is the staging's composition, and has to stay a pure function of `t`.

### Flying, and riding a flier

```yaml
  - characterId: eagle
    keyframes:
      - { t: 0,   x: -9, z: 2, y: 3,   action: fly }   # offstage, already up
      - { t: 0.3, x: -1, z: 1,         action: fly }   # comes down in the glade
      - { t: 0.4, x: -1, z: 1,         action: fly }   # waits, wings going
      - { t: 0.7, x: 4,  z: -3, y: 3,  action: fly }   # away
  - characterId: bilbo
    keyframes:
      - { t: 0.4, x: -1, z: 1, y: 0.6, action: sit }   # on its back
      - { t: 0.7, x: 4,  z: -3, y: 3.6, action: sit }  # as far above it as before
```

- **A move whose next keyframe says `fly` plays `fly`**, up, down or straight up. A `y` is -1 to 4; a `fly` or `fight` keyframe may go up to 8, and a `fly` one down to -6, to dive out of sight under a lake (Smaug, #299). The figure goes in a straight line through the air from the ground it left (plus `y`) to the ground it comes to (plus `y`): it does not rise and dip with the country below.
- **A figure in the air may be tipped**: `bank` (degrees, -180 to 180; positive lifts its left side, 180 is on its back) and `pitch` (-80 to 80; positive lifts its nose, negative dives), on a `fly` keyframe or a `fight` one come to from it, eased between keyframes like `y`; level where a keyframe says nothing. It turns about the middle of the figure's height, and is never carried to a rider.
- **To land, say `fly` on the keyframe where it comes down**, then give what it does there in a keyframe a moment later at the same spot. A move that leaves a `fly` keyframe above the ground for anything but `fly` would walk down through the air, so the build refuses it.
- **To fight on the wing, say `fight` with a `y` above 0, straight after a `fly`** (or after another such `fight`): the figure flies there playing `fly-fire` (Smaug's fire), or its own `fight` without that clip, and hovers if it stays. Fire on a move ends as it sets off for a `fly` keyframe, so a sweep is `fly`, `fight`, `fight`, `fly`. To fight on a perch after landing, put an `idle` between the `fly` and the `fight`: a `fight` at the very spot the `fly` before it ends hovers there, and the build warns of it.
- **A rider sits at both ends of the move** and is carried in a straight line too. Give rider and carrier the same `t`, `x` and `z`, and the same difference in `y` at each end: the rider's `y` is the flier's `y` plus the height of its back, less the seated hip height. The straight line is for fliers: a rider on a *walking* carrier over uneven ground would not follow it.
- **One who hangs on says `hang`** (Bilbo from Dori's legs): they are caught up in the instant of that keyframe, with no glide to it from where they stood, and every later move to a `hang` keyframe is carried in a straight line, like a rider's. So put the keyframe within reach of where they were, at the place under the carrier where their fists meet it. They face where that keyframe says to `look`, and keep facing so while carried.
- **To get down, land the flier first** and keep it there until the rider is off: a rider who leaves a ride while the flier that carried them is still in the air, or already gone, is a build error.

Fliers and riders make no footsteps, open no doors, and keep no walking pace; a flier's contact shadow fades as it rises, and a rider has none for the whole ride, hovering included.

Something done at an exact moment, `once`:

```yaml
      - { t: 0.784,  x: 0.1, z: -0.4, action: fight, once: true }   # draws and looses, one time
      - { t: 0.8139, x: 0.1, z: -0.4, action: idle }
```

The clip plays through one time, first frame to last, from that keyframe to the next, which must be later and at the same spot. Without `once` a clip loops on the event's seconds, and those are the recording's, so a moment inside it (an arrow loosed, a blow landing on its sound) falls somewhere else in each language. Not for `walk`, `run`, `fly`, `sleep` or `lie`. Leave it about the clip's own length of time, or it looks hurried or slow. A blow that repeats (picks on a wall, a snail on a stone) is a `once` keyframe a stroke, each with its sound where the clip strikes; a `fight` with no moment in it (a melee, a heave) is left to loop and listed as such (docs/ART.md, "Lessons from the clip moments").

Out of sight, `unseen`:

```yaml
      - { t: 0.4, x: 1.2, z: -0.6, unseen: true }    # Bilbo slips on the Ring
      - { t: 0.7, x: 3.0, z: -1.4, unseen: false }   # and takes it off
```

From a keyframe with `unseen: true` the figure can't be seen, until one says `unseen: false`; keyframes that say neither change nothing. It is drawn faint and cool so a visitor can still follow it, fading over 0.4 s, with a gold glint at the hand as it goes (`docs/DESIGN.md` §9.2). It walks, thinks and is heard as before, so give it the action it is really doing: use `unseen` for the Ring, not `hide`.

### `beasts`: ponies and horses, and who rides them

```yaml
beasts:
  - id: pony-thorin                      # its own id, not a character's
    model: props/pony/pony-bay.glb       # under assets/props/, with `idle` and `walk` clips
    rider: thorin                        # optional: who is on its back
    saddle: 0.69                         # with a rider: how high its back is above the ground
    from: 0.9                            # optional: when they mount (0 by default)
    scale: 0.82                          # optional: its height against the model's own, 0.5 to 2
    becomes: { t: 0.9, model: props/pony/pony-bay-sack.glb }   # optional: another model of it from t, as for a track
    keyframes:                           # t, x, z, and optionally y and look: no action, no thought
      - { t: 0, x: 3.7, z: 2.2 }
      - { t: 0.6, x: 6.0, z: 2.4 }
```

A beast is not a character: it has no page and no name. It walks while its keyframes take it somewhere and stands otherwise, so time its keyframes at a walking pace. **A rider's way is written on the beast**: from `from` on, the build writes the rider's keyframes from the beast's (seated, at the seated hip height for their body below `saddle`), so give the rider no keyframes of their own from then on. A hobbit, dwarf or wizard on a pony or a horse rides astride (`ride`; docs/MODELS.md, "Riding"); anyone else, and anyone on a beast that flies, sits. A rider who is up before `from` as well (they ride in, get down and mount again later) has those keyframes of their own: copy the beast's `x`, `z` and `t`, give `y` as high as the seat, and say `action: ride`, never `sit` (the build refuses `ride` for anyone who is not the `rider` of a beast on foot, and a test refuses `sit` on a pony's back). One who mounts partway needs their own keyframes before it; one up from the start needs no track at all. Hobbits, dwarves, men, elves, wizards, goblins, trolls and gollums have a seat. There is no mounting animation, only a cut: the rider stays where their last keyframe left them until `from`, and from that instant is on the beast, facing as it does. So bring them to its flank just before. The build counts beasts when it warns about two things in one spot (never a beast and its own rider), and `animated` asks each beast's model, and every one it `becomes`, for both clips. `becomes` changes what is drawn and nothing else (a pony with a sack hung on it): one change or a list, and no `model` returns to its usual one.

### `camera`: how the scene is framed

Without it the whole tile is always in frame, which is right outdoors and much too far away for
a scene played in a room. `camera` is a list of keys, eased between like `light`:

```yaml
camera:
  - { t: 0, x: -0.2, z: 1.0, width: 13 }      # wide on the Hill
  - { t: 0.4, x: -1.1, z: -2.1, width: 6 }    # in through the door
  - { t: 0.74, x: -1.15, z: -3.5, width: 4.4 }  # close on the parlour
```

`x`, `z` is the point on the ground the view centres on; `width` is the side of the square of
ground kept in frame, in tile units (the whole tile is 14, one of Bag End's rooms about 3). A
narrow window shows more ground rather than cropping the scene, so on a phone held upright a
shot written for a monitor draws its figures about a third the size. Where that matters, add
`portrait` to the key: the width of ground to hold on a phone (2 up to the key's `width`), blended
in as the window narrows. The company is a column of the screen there, not a square, so measure
how far across the screen it stands (`(dx − dz)/√2` from the look-at point) and give it half a
figure to spare; `tests/unexpectedParty.test.ts` does that with `onScreen`. A key without one
holds its `width` on a phone too.

```yaml
  - { t: 0.66, x: -1.49, z: -5.21, width: 5.4, portrait: 2.7 }  # the song: the ring fills a phone
```

A visitor's own pan and zoom survive as an offset, so the framing guides without taking the view
away. See `docs/DESIGN.md` §9.3.

### `reveal`: lifting a cover off an indoor scene

Pointing the camera at a room under a hill only gets you a closer look at the hill. A kit names
what can be lifted — objects called `cover-<name>` — and `reveal` says when each one rises out
of the way and fades, like the lid off a doll's house. Bag End has two: `hill` (the turf over
the rooms) and `vaults` (the ceilings under it).

```yaml
reveal:
  - { t: 0.26, cover: hill, amount: 0 }    # shut for the wide shot of the Hill
  - { t: 0.42, cover: hill, amount: 1 }    # off as the view goes inside
  - { t: 0.30, cover: vaults, amount: 0 }  # the ceilings follow a moment behind,
  - { t: 0.48, cover: vaults, amount: 1 }  # so the hole opens from the top down
```

`amount` is 0 (closed) to 1 (lifted clear). Each cover is its own track, so one may open while
another stays shut, and a key pair in reverse shuts it again. The build checks the name against
the covers the kit really has, and only an event with a `set` can have a `reveal`. See
`docs/DESIGN.md` §9.4.

### `kit`: parts that burn and sink

A kit names what can go: objects called `burn-<name>` and `sink-<name>`. `kit` says how far gone
each is at each moment, from `amount` 0 (as built) to 1 (burnt out, or gone under), eased between
that part's own keys.

```yaml
kit:
  - { t: 0.30, part: burn-hall, amount: 0 }    # the roof catches
  - { t: 0.55, part: burn-hall, amount: 1 }    # burnt black
  - { t: 0.60, part: sink-jetty, amount: 0 }
  - { t: 0.80, part: sink-jetty, amount: 1 }   # and under the lake
```

A burning part chars, its flames grow, its smoke thickens and its lamps go out; a sinking part
goes down by its own height, leaning, and fades. A place already in ruins is one key,
`{ t: 0, part: burn-hall, amount: 1 }`, and no fire: a kit that shows a house both ablaze and
burnt out keeps its flames in a part of their own (`burn-hall-fire`), which the ruin never names.
The build checks each name against the kit, and only an event with a `set` can have a `kit`. See
`docs/DESIGN.md` §9.7.

### `storm`: rain and lightning

```yaml
storm:
  rain:                                     # where it falls: ellipses on the ground (middle and radius each way)
    - { x: 4.6, z: 3.6, rx: 5.6, rz: 5.6 }
  dry:                                      # and where it doesn't: a cave's floor under a lifted lid
    - { x: 4.2, z: 3.1, rx: 2.9, rz: 2.8 }
  keys:                                     # how hard it rains, 0 to 1, eased between
    - { t: 0, amount: 1 }
    - { t: 0.43, amount: 1 }
    - { t: 0.48, amount: 0 }
  lightning: [0.03, 0.09, 0.17]             # when it strikes; `dry` and `lightning` are optional
```

A `dry` patch is dry in the picture too: rain in front of it falls from low enough not to be drawn
across it. A strike needs rain at its `t`, and must be 3 s (of `duration`) or more from the strike
before and from any `flash` key of the light, so nobody is shown flashes faster than is safe. A
visitor who has asked for less motion sees no lightning. See `docs/DESIGN.md` §9.8.

### `sound`: what the scene does

An event's **ambience** needs nothing written here: the wind, the leaves, the birds, the crickets,
the water and the hearth come from the event's **place** and the hour the `light` keys ask for
(`PLACE_SCAPES` in `src/sound/scape.ts`), so every staged event in a place somebody has listened
for is heard the moment it is staged. **Footsteps** come free too, off the figures' own gaits.

`sound` is for what the story *does* at a moment:

```yaml
sound:
  - { t: 0.4, cue: chime }               # the doorbell at Bag End
  - { t: 0.412, cue: door, gain: 0.8 }   # and the round door opened to it
  - { t: 0.63, cue: clatter }            # the supper carried to the fire (only while somebody is on their feet)
```

The vocabulary is closed, and the build checks it: `knock`, `door`, `thud`, `clang`, `splash`,
`crack`, `whoosh`, `wings`, `rumble`, `chime`, `pour`, `clatter`. A cue the engine cannot build
out of noise and a filter would simply be silence, so there is no point writing one. `gain` is
optional and goes from 0 to 2, louder or softer than that cue's own level. `step` is not on the
list: a footstep placed by hand would land where the legs are not.

Keys rise in `t`, like everything else. Nothing is sampled — it is all synthesized in the browser
— so there is no audio file to add and nothing to licence. See `docs/DESIGN.md` §9.5.

The tile runs about -7 to 7 on both axes. A figure whose position is off the tile (say `x: 11, z: 11`) is not drawn: off the tile = offstage. Use it to wait out the scenes before an entrance. A figure moving between two `hide` keyframes stays hidden (it is not shown walking).

## Status `animated`: the finished scene

`status: animated` says nothing in the scene is a placeholder, and the build holds the event to it (`docs/DESIGN.md` §4.3). On top of what `staged` needs, each of these is an error:

- no `set`, `light` or `camera` in `staging.yaml`;
- a track with no model, neither its own `model` nor the character's;
- an action with no clip of its own in the model (no fallback to `idle` or `walk`): every keyframe `action`, the `walk`, `run` or `fly` a figure plays while it moves between keyframes, and, after `becomes`, whatever it does as the second model; and each of the `beasts` models needs `idle` and `walk` (a rider astride has `ride` and `ride-walk` from their rig's riding file, and their own model needs `sit`);
- no recording in `en` or in `es`, or one that is not current: no `textHash`, or any of the stale warnings below.

A cosmos event has no set or models, so it cannot be `animated` yet. Arcs are not held to these rules.

## Recordings: `audio/<lang>.mp3` + `audio/<lang>.yaml`

Made by `npm run narration:render` and `npm run narration:publish` on the homelab Voice Studio (`docs/LOCAL.md`). The words must match `narration.yaml` exactly. The timing file says how long the recording is, the second each passage starts, and which text was read; the animation stretches to match.

```yaml
duration: 31.5
starts: { fire: 0.4, trolls: 7.2 }
textHash: sha256:758a7a017a977923   # the text this recording reads
narrator: { id: the-elder, version: 1 }                       # who read it (optional)
passages: { fire: sha256:1f0c…, trolls: sha256:9a2b… }        # each passage's hash (optional)
```

`narrator`, `passages` and `takes` (each passage's take, `<cache key>@<seed>`) are written by `npm run narration:publish`; `takes` is how the pipeline knows a respelling, a voice change or a rejected take means the recording must be published again. A recording whose words no longer match `narration.yaml` (a passage added, removed, reworded or reordered) is **not published**: the build leaves it out of the site with a *note* (never a warning), and the event plays on the staging's `duration`, read without a voice, until it is re-recorded. With `passages`, the note names which: `+id` added, `-id` removed, `~id` reworded; the pipeline re-records only those. With `narrator`, the build still warns when the narrator's voice has a newer `version`, or when the age now has a different narrator. A passage's hash is the same line `textHash` hashes, for that passage alone (`passageHash` in `scripts/narration/text.ts`).

**Getting the script to record:** `npm run narration:export` writes, for every event with a `narration.yaml` and every language:

- `out/narration/<event>/<lang>.txt`: the words to read, one paragraph per passage, in order;
- `out/narration/<event>/<lang>.json`: `{ event, lang, title, textHash, passages: [{ id, text }] }`, plus `fallback: [ids]` when some passages have no text in that language and use the English.

`out/` is generated and gitignored. Options: `--only <event>` (event id, repeatable), `--lang es` (repeatable), `--changed` (only what needs recording: no recording yet, a stale one, or one without a `textHash`). For example: `npm run narration:export -- --changed --lang es`.

**`textHash`** is `sha256:` followed by the first 16 hex digits of SHA-256 over one line per passage, in order: `<id>`, a tab, the passage's text in that language (English where it is missing), a newline; whitespace in the text is collapsed first, so re-wrapping the YAML doesn't change it. Copy it from the exported `.json` into `audio/<lang>.yaml` when the recording comes back. The build then leaves the recording out, with a note, when a passage's words, ids or order change after recording (so text can land before its recording; `npm run content` counts the recordings waiting), and warns when a recording has no `textHash`. The code is in `scripts/narration/text.ts`.

## Narrators: `narrators/<id>.yaml`

One narrator per age, per audio language; the age points to it with `narrator: <id>`. A voice is designed at audition (`instruct` + `seed`), then every recording clones its **reference**, our own designed sample next to the yaml. It is never a real actor's voice. `narrators/README.md` says where each sample came from.

```yaml
id: the-elder
brief: { en: A deep, slow, warm, kind elder…, es: … }
voices:
  en:
    engine: omnivoice
    engineVersion: 0.5.6          # VoiceStudio version it was made on
    instruct: "male, elderly, low pitch, british accent"
    seed: 101                     # the audition take; in production the seed only picks a take
    speed: 0.9
    reference: the-elder.en.flac  # next to this file, about 14 s
    referenceHash: sha256:…       # the build checks the file still matches
    refText: …                    # the exact words of the reference
    gap: 0.8                      # optional: seconds between passages
    version: 1                    # bump when the voice changes: its recordings go stale
```

A changed reference needs a new `referenceHash` and a new `version`. The build warns when an age with staged events has no narrator.

## Pronunciation: `pronunciation.yaml`

Per language, a name as written and how to say it: `Eä: "AY-ah"`. The pipeline swaps the respelling into the text it sends to the Voice Studio, for whole words only, case-sensitive. Changing an entry re-renders the passages that use it. Add a name when a take says it wrong; common names the voice already says well need none.

## Journeys

```yaml
id: tuors-road-to-gondolin
title: { en: Tuor's Road to Gondolin, es: El camino de Tuor a Gondolin }
characters: [ tuor, voronwe ]
waypoints:                # in order; at least two
  - { place: ivrin,    date: { age: first-age, year: 495, season: winter }, precision: season }
  - { place: gondolin, date: { age: first-age, year: 496 }, precision: year }
```

A stay known only within bounds takes an optional `end`, like an event's `when.end`: the waypoint covers from the start of `date` to the end of `end`, and its best guess stays inside that range. Use it instead of inventing a date:

```yaml
  - { place: dol-guldur, date: { age: third-age, year: 2941, season: summer }, end: { age: third-age, year: 2941, season: autumn }, precision: season }
```

`end` has the same precision as `date` unless `endPrecision` gives its own, for a stay whose end is known better (or worse) than its start. The company reaches Rivendell some time in June and is still there on Midsummer's Eve:

```yaml
  - { place: rivendell, date: { age: third-age, year: 2941, month: 6 }, end: { age: third-age, year: 2941, day: 1-lithe }, precision: month, endPrecision: day }
```

`endPrecision` must match `end` the way `precision` matches `date`, and `end` must not finish before `date` does (narrow the date instead).

An event on a journey is matched to the waypoint at its place whose range it overlaps, and that waypoint takes the event's best guess. The build warns when an event at one of the journey's places overlaps none of the waypoints there: widen the waypoint (often with an `end`) or check the dates.

## Arcs: a story told over the map

An arc groups the scenes that belong together (*The War of the Ring*, *The Fall of Gondolin*). Most arcs are only that, and stay one flat file:

```yaml
id: the-fall-of-gondolin
title: { en: The Fall of Gondolin, es: La Caída de Gondolin }
summary:
  en: Tuor's coming to the hidden city, his years there, and its betrayal and ruin.
  es: La llegada de Tuor a la ciudad oculta, sus años allí, y su traición y ruina.
```

The event list is derived by the build, never written here.

An arc may also **tell its own story over the map of its age** — how the war moved across the country, where the host marched, which road the survivors took — with its scenes pinned on the map as diamonds a visitor can drop into (`docs/DESIGN.md` §4.10). That needs more than one file, so the arc becomes a folder, exactly as an event does:

```
arcs/the-fall-of-gondolin/
  arc.yaml           the fields above, plus status, sources, beats
  narration.yaml     the script, passage by passage          (status: scripted)
  staging.yaml       the map, the framing, the hosts          (status: staged)
  audio/<lang>.mp3 + audio/<lang>.yaml                        (optional)
```

Move the flat file into the folder as `arc.yaml` when you promote it; an arc that exists as both a file and a folder is an error. The id does not change, so nothing that links to the arc has to.

### `arc.yaml`

```yaml
id: the-fall-of-gondolin
title: { en: The Fall of Gondolin, es: La Caída de Gondolin }
summary:
  en: Tuor's coming to the hidden city, his years there, and its betrayal and ruin.
  es: La llegada de Tuor a la ciudad oculta, sus años allí, y su traición y ruina.
status: staged            # outline | scripted | staged | animated
sources:                  # the chapters the telling is drawn from; cited, never quoted
  - { book: the-silmarillion, chapter: "Of Tuor and the Fall of Gondolin" }
narratedBy: first-age     # only when the arc's events span ages: whose voice tells it
beats:                    # turning points for the scrubber; their times go in staging.yaml
  - { id: treason, label: { en: Maeglin is taken, es: Maeglin es capturado } }
```

An arc's **status means the same four things an event's does**, and is **independent of its events'**: an arc can be staged while every scene in it is still an outline, which is the point — the overview can be watched long before its dioramas are built.

The **narrator** is the one of the age of the arc's first event in story order (`docs/DESIGN.md` §5: a voice belongs to an age, never to a story). `narratedBy` names an age instead, and is only for an arc whose events cross an age boundary; the build warns when such an arc leaves it out.

### `narration.yaml`

Exactly an event's: passages in order, one to three sentences, in our own words, `en` required. Set `status: scripted`. The pipeline (`npm run narration:export`, `:render`, `:publish`) treats an arc like an event, under `out/narration/arc/<id>/`, and `audio/<lang>.yaml` carries the same `duration`, `starts` and `textHash`, with the same staleness warnings.

### `staging.yaml`

```yaml
map: beleriand                 # which map this plays on: beleriand | middle-earth | aman | numenor
duration: 110                  # seconds, when there is no recording
narration: { hidden: 0, treason: 0.26, assault: 0.4 }   # every passage id, rising
beats: { treason: 0.26, assault: 0.4 }                  # every beat id from arc.yaml
camera:                        # the framing, as an event's (tile units become map units)
  - { t: 0, x: 2, z: 24, width: 70 }     # the whole of Beleriand
  - { t: 0.4, x: 8, z: 24, width: 16 }   # in on the Encircling Mountains
  - { t: 0.9, x: 4, z: 46, width: 40, portrait: 22 }   # `portrait`: the width held on a phone held upright (optional, ≤ width)
scenes: { maeglin-betrays-gondolin: 0.26, fall-of-gondolin: 0.42 }
hosts: [ ... ]                 # see below
roads: [ ... ]                 # see below
```

Every place an arc's scenes, hosts and roads name must have an entry for the map the arc plays on. There is **no `light`, no `sound` and no `reveal`**: a country has no hour and a map has no lid to lift, so an arc's telling carries the voice and nothing else (`docs/DESIGN.md` §9.5, §4.10). The map's look belongs to the map, one per age, not to each telling.

#### `scenes`: when the telling reaches each event

The diamonds need no authoring — every event of the arc is derived, and its place has coordinates. `scenes` says only **when the words arrive**: an event listed here lights at its `t` and stays lit (dim before it), and an event of the arc that the telling never stops at stays dim for good, which reads as *there is a scene here, but these words are not about it*. The build checks each id is an event of this arc and that the `t`s rise in the arc's own story order.

Clicking a diamond opens that event (its stage, or its page) and pauses the telling; the back link returns to the arc at the same `t`, because the arc's route carries it (`#/arc/<id>?t=0.42`).

#### `hosts`: a body of people at map scale

At tile scale an `armies` entry is a band of small figures (`docs/DESIGN.md` §4.9). Across a country a host is a **mark on a map**, so it has its own key and its own closed vocabulary:

```yaml
hosts:
  - faction: host-of-angband                # a faction file: its name and banner colour
    mark: column                            # column | mass | swarm | trickle | fleet | flight
    weight: 4                               # 1..5: how much of the country it fills
    keyframes:
      - { t: 0.26, at: angband, action: hold }
      - { t: 0.40, x: 7, z: 17, action: march }     # a point that is no place: over the heights
      - { t: 0.44, at: gondolin, action: fight }
  - label: { en: The survivors of Gondolin, es: Los supervivientes de Gondolin }
    color: "#8fb6c8"                        # a body that is nobody's side in a battle
    mark: trickle
    weight: 1
    keyframes:
      - { t: 0.64, at: gondolin, action: hold }
      - { t: 0.90, at: havens-of-sirion, action: flee }
```

- **`faction` or `label`, never both.** A fighting side is a faction (`factions/<id>.yaml`), so the map, the battle pages and the search all say the same words. Refugees, a migration or a fleet of exiles are not a side in any battle, and a faction file for them would claim they fought something: give them a `label` and a `color` instead.
- **`mark`** is how it is drawn, from a closed list the build checks, as the sound cues are: `column` (a thickening line with a head: an army on a road or through a pass), `mass` (a block on the ground: a host encamped, a siege), `swarm` (scattered, no front), `trickle` (a thin thread: refugees, a small company), `fleet` (on water), `flight` (above the ground: eagles, dragons).
- **`weight` is 1 to 5**, how much of the country the mark fills — never a number of soldiers. The sources rarely give one, and a figure invented for the renderer would be a precision the content is not allowed to claim.
- **A keyframe may carry its own `mark` or `weight`**, which the host keeps from there on: a column that arrives and becomes a `mass` besieging a city is one body of people, not two hosts.
- **A keyframe names a place** wherever one exists (`at: angband`): the map knows where it is (`map:` in `places/`, `docs/MAP.md`), it reads better than numbers, and it survives the geography being redrawn. `x`, `z` are for a point that is no place — a pass, a river crossing, open sea — in the map's own units (one unit ten miles, `x` east, `z` south). Exactly one of `at` or `x`/`z`.
- **`action` is what the host does on the way to that keyframe**, as an army's is: `march`, `ride`, `sail`, `fly`, `flee`, `hold`, `fight`, `fade`. `hold` and `fight` happen where it stands; `fade` is a host destroyed or dispersed, the mark thinning to nothing where it is. Before its first keyframe a host is not on the map at all, which is how one arrives.
- **`named: false`** on a keyframe draws the host without its name until the next keyframe that does not say it: for a dash its name could not follow without blinking. Rare, and never a way to save room. The build refuses a quiet stretch, or a named one beside it, shorter than 0.01 of the telling.

Keys rise in `t`, and everything about a host is a pure function of `t`.

**Give each host its own ground.** Two hosts on the same spot are drawn one on the other, so the build warns when two that are both on the map are closer than 0.25 unit (about two and a half miles) at any moment of the telling (`docs/DESIGN.md` §4.10, "How a host is drawn"). Where the books name a valley and a side and give no distance (the Five Armies), stand each host a few miles from the others with `x`/`z`, on the side the text puts it and arriving in the text's order, and say in a comment that the battle is composed. Keep a host clear of the diamonds too: a diamond covers the mark under it. A host with a `fade` keyframe thins to nothing *on the way there*, so stand it where it dies; a keyframe's `mark` or `weight` change eases in over a couple of seconds, it does not pop.

#### `roads`: a journey painted on the map

```yaml
roads:
  - { journey: the-flight-from-gondolin, from: 0.64, to: 0.9 }
```

Between `from` and `to` the road paints itself along the journey's waypoints in order; after `to` the whole road stays. The events the build matched to waypoints sit on it as diamonds, and **a leg with no event is plain road** — so the map says, in a picture, which parts of a journey we have told and which we have not. That is the reason to draw it this way: a stretch of road with nothing on it reads as a road not yet walked.

## Characters

```yaml
id: tuor
name: { en: Tuor, es: Tuor }        # use published translations
kind: man                            # hobbit, elf, man, dwarf, wizard, ...
summary: { en: ..., es: ... }
color: "#3a6a8a"                     # placeholder for staging
scale: 1.85                          # height relative to a hobbit
parents: [ huor, rian ]              # optional: 0, 1 or 2 known parents (each needs its own file)
spouse: [ idril ]                    # optional: in the order they were married
home: old-forest                     # optional: a place they stay in (see below)
model: characters/tuor/tuor.glb      # optional: their glTF model, a path under assets/ (docs/MODELS.md)
```

`model` points to an export in `assets/characters/`; the build checks that it exists and fits the budget (300 kB), and copies it into the site. Without one, the diorama draws the placeholder figure in `color`, `scale` tall.

### Family: `parents`, `spouse`, `kin`

A family tree is drawn from **one edge, `parents`** (`docs/DESIGN.md` §3.6, §4.11). Everything else — siblings, half-siblings, cousins, uncles, nephews, descendants, generation depth — is **derived by the build**, exactly as a character's events are, and must never be written by hand.

```yaml
parents: [ finwe, indis ]   # order carries no meaning; list only the parents the sources name
spouse: [ miriel, indis ]   # a list, in the order they were married (Finwë: Míriel, then Indis)
betrothed: [ ]              # only for a betrothal that never became a marriage: rare
twin: elrohir               # optional: born together, which parentage cannot say (symmetric)
kin:                        # only what parentage cannot say (closed list below)
  - { id: thingol, as: foster-parent }
house: { en: Durin's Folk, es: El Pueblo de Durin }   # on a founder, where the books name the house their own way
```

- **List the parents you were told about**, one or two. There is no placeholder for a parent the sources never name: the tree draws a single stem, and an empty box would be a claim about somebody we know nothing of. `father:`/`mother:` do not exist — characters have no gender field, on purpose.
- `spouse` and `betrothed` are **symmetric**: write them once, on either side, and the build adds the reverse (like event links). Two parents who are also spouses are drawn as a couple; two who are not are drawn as two stems meeting.
- `twin` is a single id, symmetric like `spouse`, and the only reason it exists is that twins have exactly the same parents as any other siblings, so the fact cannot be derived. It must name someone who shares a parent with them. It is **not** a `kin` word: a twin *is* a sibling and stands in that band; the view says it in words (*Elladan, twin of Elrohir* / *Elladan y Elrohir, gemelos*) rather than drawing a different shape.
- `kin` is for relations **parentage cannot express**, and its vocabulary is closed and checked: `ancestor`, `descendant`, `cousin` (where no common ancestor is in our content), `sibling` (the books say they are brother or sister and name no parent of either), `kin` (related, and the sources say no more), `foster-parent`, `fosterling`. They are drawn as a dotted tie and never count as a generation. It is load-bearing, not a fallback: the sources give Dori, Nori, Ori, Bifur, Bofur and Bombur no parentage at all, so six of the thirteen dwarves of Thorin's Company stand in Durin's line only as `as: kin`.
- `house` is the one authored thing about a house: there is no `content/houses/`, since the members are derived and the usual name comes from a template (*The House of Finwë*). Give it only where the books name it otherwise.
- **Migrating an old `kin` entry:** anything derivable — `brother`, `sister`, `father`, `son`, `grandfather`, `grandson`, `uncle`, `nephew` — becomes `parents` on the people in between and is then deleted (`brother`/`sister` becomes `as: sibling` where no source names either parent); `wife`, `husband` and today's one `betrothed` become `spouse`; `cousin` becomes `parents` on both where the common ancestor is in our content, and stays `kin` where it is not; `kin` stays. A word outside the closed list is an **error**, with the replacement named: all 36 files were migrated when the rule shipped, because a test pins the real content to zero warnings, so there was never a warning phase to live in. The full table is in `docs/DESIGN.md` §4.11.

### Dates: `born`, `died`, `fate`

Births and deaths belong to the event that tells them, where there is one: `event.yaml` takes `born: [ ids ]` and `died: [ ids ]` (characters it already lists), and the build takes the character's date from that event's **honest range**, at its precision. For the many dates Appendix A gives that will never be a scene, the character says it itself:

```yaml
born: { date: { age: third-age, year: 2644 }, precision: year }
died: { date: { age: third-age, year: 2850 }, precision: year }
fate:                       # optional: one sentence, for a life that ends in something else
  en: She did not die; at the end of the Third Age she took ship over Sea.
  es: No murió; al final de la Tercera Edad se embarcó hacia el Oeste.
```

Write a date only as precisely as the sources give it, as for an event (§ *Dates, honestly*). **Leave `died` out when the sources do not say they died** — the tree then draws no end, which is the honest answer and the reason an elf is never drawn as dead. When both an event and the character give a date, they must agree: a date outside the event's honest range is an error. No date is ever guessed from a generation.

### How to say a name: `pronounce`

Characters, places and ages with a hard name (and events whose title is one, like the Ainulindalë) may say how to pronounce it, for readers of each language:

```yaml
pronounce: { en: ee-LOO-va-tar, es: i-LÚ-va-tar }
```

Write it in the *AR-da* style: syllables joined by hyphens, the **stressed syllable in capitals**, exactly one per word, words separated by spaces (`KIR-ith OON-gol`); letters only. Each language respells for its own readers: Spanish writes *th* as *z* (`ZIN-gol`), *h* as *j* (`JÚ-rin`), a hard *g* before *e*/*i* as *gu* (`e-RE-gui-on`), *w* as *u* (`MAN-ue`). Stress follows Tolkien's rules for the Elvish tongues (*The Return of the King*, Appendix E: the second-last syllable when it is long, else the one before it). The site shows it as a small hint after the name; the build refuses a respelling without exactly one stressed syllable per word.

`home` is for characters who don't travel: Tom Bombadil stays in his own country (save his trip to Maggot's in a hobbit rhyme). Between their first and last events (honest ranges), when no journey of theirs covers the moment, the time cursor shows them *in their own country* at that place, in a quiet "At home" group. It must be a known place id. Travellers don't need it: their journeys say where they are.

## Places

```yaml
id: weathertop
name: { en: Weathertop, es: La Cima de los Vientos }
summary: { en: ..., es: ... }
map: { on: middle-earth, x: 12, z: -2 }   # about 120 miles east of Bree, north of the Road
```

`map` is where the place sits on one of the four maps the world view draws (`middle-earth`,
`beleriand`, `aman`, `numenor`; `middle-earth` is the default). The ground plane is x/z, **+x
east, +z south, one unit ten miles**, each map measured from its own landmark — Middle-earth
from Bree. A land rather than a spot adds `radius`, how far it reaches from that centre; a
long place — a river, a mountain wall, a long forest — runs along a `line` of `[x, z]` points
instead, with a `width` if it has one, and its anchor on the band; a place on two maps gives a list of entries; a place on no map we draw says `map: nowhere` with
a comment saying why. Always leave a `#` comment saying where the position came from. The
whole scheme, and how to work out a new place's numbers by hand, is in
[`docs/MAP.md`](../docs/MAP.md).

The land and water between the places — seas, lakes, ranges, rivers, forests — is `maps/<map>.yaml`,
one file per map, and every point of it is a place id or a commented `[x, z]`: see "Geography: the
drawing" in `docs/MAP.md`.

## Factions: sides in battles, and crowds

One file per side or people, `factions/<id>.yaml`, reused across events (the Dwarves of the Iron Hills fight at Azanulbizar and at the Five Armies):

```yaml
id: elves-of-mirkwood
name: { en: Elves of Mirkwood, es: Elfos del Bosque Negro }   # plural, as a host is named
color: "#2f7a5c"           # banner colour: chips on pages, the army's figures and its banner on a diorama
kind: elf                  # a character kind (elf, man, dwarf, goblin, orc, wolf, eagle, spider...): shapes the army's figures
summary: { en: ..., es: ... }
leaders: [ thranduil ]     # optional, character ids, in any battle
```

**What is a faction?** A host that fights as one body under its own banner. One being who comes alone, like Beorn at the Five Armies, is a character with his own track, not a faction. A small named band whose members all have tracks (Thorin's company) can still be a faction, so the sides are said in full, but needs no army in staging.

**A battle lists its sides** in `event.yaml`: a list of at least two groups of allied faction ids, each group against the others. List who fought together in the end: at the Five Armies, dwarves, elves and men are on one side, though they nearly fought each other first.

```yaml
sides:
  - [ thorins-company, dwarves-of-the-iron-hills, elves-of-mirkwood, men-of-lake-town, eagles-of-the-misty-mountains ]
  - [ goblins-of-the-misty-mountains, wargs ]
```

The build checks every id, that no faction is on two sides, and that leaders are known characters; it warns about a faction that is in no battle, no event's `armies` and no arc's `hosts`. Pages and the time cursor say the sides in words (*Men of Dale and Dwarves of Erebor against Easterlings*), and the sidebar's search finds a faction's battles (`index.byFaction`; a faction that is only ever a crowd is not offered).

**Armies** in `staging.yaml` place a faction on the diorama as a band of small people (or wolves, eagles, spiders) in its colour. In a battle they are its hosts, each with a banner; named characters keep their own tracks and lead them:

```yaml
armies:
  - faction: goblins-of-the-misty-mountains   # in a battle, must be on one of the event's sides
    size: large                               # one | small | medium | large: how many figures
    keyframes:
      - { t: 0, x: -13, z: -13 }              # off the tile = offstage
      - { t: 0.2, x: -5.4, z: -5.6, action: run }
      - { t: 0.62, x: -2.9, z: -3.6, action: fight }
```

An army's keyframes give its centre. **Its `action` says what it does on the way to that keyframe**: `walk` or `run` there, or wait (`idle`, the default) or `fight` where it stands, so `{ t: 0.62, action: fight }` after an arrival means it fights from the moment it arrives. The block faces the way it last marched (before it first moves, the way it will), and wheels round when it turns. Figures past the tile's edge are not drawn, so a host marches on and off. Wolves run in packs, eagles fly over the field and spiders scuttle low, by `kind`. On an event with a `set`, they stand on the kit's ground.

Soldiers carry spears, dwarves mattocks. `weapon: bow` or `weapon: axe` on an army gives its figures that instead (archers, men hewing a bridge); an `unarmed` gathering carries nothing, and the build refuses both together.

**`size: one`** is a single creature, a giant of its kind (the spider Bilbo kills), drawn larger than a crowd's figure. An army's `action: fall` is how it goes down, dead or wounded: the keyframe goes down where the army stood (the same `x`, `z` as the keyframe before) over the segment that ends there, and stays down. A person goes over backwards and lies face up, the head behind the way they faced; a creature (a spider, a wolf, an eagle) rolls over with its legs in the air. Nothing may follow a `fall` keyframe. A standing army faces where it last marched, or the middle of the tile; give a keyframe `look: { x, z }` and from then on it turns to face that point (its guests no longer each their own way), until it next moves; several armies with their `look` keys a moment apart turn a crowd round a few at a time. For somebody lying wounded from the start, give one keyframe with `action: fall` and `look: { x, z }`, the point their head is towards (as for a character's `lie`); the keyframe is where their feet are.

**Crowds.** In an event that is no battle (no `sides`), `armies` draws any known faction as a body of people: goblins in their town, guards in a hall, spiders in a wood. The keys are the same; no banner flies, and the event is not counted among the faction's battles. A faction that is only ever a crowd, like `spiders-of-mirkwood`, needs no battle. An army keyframe's `y` (0 or less) takes the figures that far under the ground: townsfolk up to their shoulders in a lake (`y: -0.95` for a man at `scale: 0.8`); not for `sleeping`. A move with a `y` at either end goes in a straight line from the ground plus `y` at one end to the other, so to jump off a quay put a keyframe at its very edge and the next one a moment later out on the water. A gathering that is no host (guests at a feast, townsfolk) says `unarmed: true` on its entry: no spears, bare heads where its kind wears helms, men and women among them, standing in a loose cluster instead of ranks. Guards that must go where a block would not fit (a bridge, a door, a passage) say `abreast: 2` (a whole number from 1 to 12): foot soldiers in ranks that many across, so twelve of them are a file two wide and six deep, about 0.7 wide and 2 long, and the whole file turns as one block, so keep its keyframes on straight lines through narrow places and wheel it where there is room. `scale` (0.5 to 3) draws an army's figures that much bigger, standing that much further apart: the townsfolk of Lake-town, each a `size: one` army at `scale: 0.8`, are the height of the named men beside them. Each unarmed `size: one` figure wears a shade of its faction's colour of its own. One unarmed person asleep at a table is `action: sleeping` on a single keyframe, with `look: { x, z }` (the table), `seat` and `table` (their heights above the ground): `{ t: 0, x: -1.5, z: 1.65, action: sleeping, look: { x: -1.5, z: 2.35 }, seat: 0.32, table: 0.54 }` (#425). Legs and head follow the figure's height, but the reach onto the table is the same for every kind (tuned to an elf at `scale: 0.8` with the seat 0.33 behind the table's edge), so look before putting a short sleeper at a table.
