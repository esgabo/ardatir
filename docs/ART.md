# Art direction and scene review

What every model and scene is judged against. [`DESIGN.md`](DESIGN.md) §9 says how the look is built (light, framing, covers, sound); this says what it should look like and how a finished scene is checked. [`MODELS.md`](MODELS.md) is the pipeline, [`ASSETS.md`](ASSETS.md) the list of what to make.

The aim is the project's: people should be amazed, and feel good learning these stories. A scene that passes every line below and is not beautiful has not finished.

## Style

- **Low-poly, flat-shaded facets**, with flat colours or one small shared atlas. Enough detail to look good: spend polygons where they carry character (hair as chunky faceted curls, beards, hats, coat tails, hands, feet; folds become a few large facets) and keep the rest simple.
- **More detail on characters and trees than on terrain.** Terrain is faceted, on a tile with cut earth sides.
- **Film-like proportions**: realistic heights and builds, no enlarged heads. A hobbit is a small adult, not a toy. Relative heights come from `Character.scale`, never from the model.
- **Simplified faces**: clear nose, brow and beard shapes, small modest eyes, no likeness. Expression comes from posture and animation.
- **Silhouette first.** At the default framing a character is small: hat, hood, beard, build and a block of colour must say who it is before any detail does. Colour in bold blocks.
- **A made object on a dark field**: a lit diorama, graded by light and not by post-processing, with contact shadows (DESIGN §9.1).
- **Colour follows the place and the hour.** The grade of a place is in `src/scene/grade.ts` and the light of an hour in `src/scene/lighting.ts`; a model carries its own local colour and no baked light. Shire starting palette: moss green, pale straw yellow, cream, chestnut brown, muted earth-brown; vary it from hobbit to hobbit.
- **Designs come from Tolkien's descriptions.** Where the books say nothing, the choice is ours; say which is which in the build script's header, as `dwarves.py` does.

## References, in words

The author's references are third-party images and are **never committed**; what we take from them is written here ([#19](https://github.com/esgabo/ardatir/issues/19) has the discussion).

| Reference | Take | Leave |
|---|---|---|
| A hobbit costume | Coat cut longer at the back, buttoned waistcoat, high-collared shirt, knee breeches leaving the feet bare, hooded travelling cloak with a clasp; the Shire palette above | — |
| A grey sculpted statue of a wizard on a rock | Tall realistic proportions with a full-size head; wide-brimmed pointed hat, long beard spread over the chest, layered robes with a cord belt, tall gnarled staff with a light at the top; mood of low warm sun, mist and dark forest | The film-style staff and towers; the grey-stone colouring (the hat is blue in *The Hobbit*) |
| A collectible hobbit figurine | Hair as chunky faceted curls; bold colour blocking (rust coat, orange waistcoat, green cloak); large readable shapes; bare hairy feet | The big head and large eyes; its likeness to film merchandise |

Two further references were shared as links that could not be opened, and nothing here comes from them. There are no references yet for the dwarves, Shire houses or faceted terrain; those are judged on the notes below.

## Asset notes from the books

Cited for checking, in our own words. All *The Hobbit* ch. 1 ("An Unexpected Party") unless said otherwise.

### Hobbits

- About half a man's height, smaller than dwarves, beardless, inclined to be round in the middle.
- Bright colours, chiefly green and yellow. No shoes: tough soles, thick curly brown hair on the feet. Curly hair on the head, long clever fingers, good-natured faces. See also *The Lord of the Rings*, Prologue.
- Bilbo has two looks: at home, waistcoat and coat; on the road, a borrowed hood and cloak too big for him (ch. 2).

### Gandalf

- An old man with a staff. Tall pointed blue hat, long grey cloak, silver scarf, a long white beard hanging below his waist, immense black boots.
- Bushy eyebrows that stick out beyond the hat's brim.
- Grey throughout in *The Lord of the Rings*; the blue hat is *The Hobbit*'s.
- He is too tall for a hobbit-hole: stage him so he never passes through its ceilings.

### The dwarves

Each arrives hooded, and the hood is how a visitor tells them apart:

| Dwarf | Hood | Also in the book |
|---|---|---|
| Dwalin | dark green | blue beard tucked into a golden belt |
| Balin | scarlet | very old-looking, white beard |
| Fíli, Kíli | blue | yellow beards, silver belts |
| Dori, Nori | purple | |
| Ori | grey | |
| Óin | brown | |
| Glóin | white | |
| Bifur, Bofur | yellow | |
| Bombur | pale green | immensely fat and heavy |
| Thorin | sky blue, with a long silver tassel | haughty, the important one |

The book lists the five hoods of Dori, Nori, Ori, Óin and Glóin together (two purple, a grey, a brown, a white); matching them to names in that order is our reading. Every colour, beard and build not named here is our choice (`scripts/models/blender/dwarves.py`).

### Bag End

- A hole in the Hill, dry and comfortable. A perfectly round door like a porthole, painted green, with a shiny yellow brass knob in the exact middle.
- A tube-shaped hall like a tunnel: panelled walls, tiled and carpeted floor, polished chairs, many pegs for hats and coats.
- Everything on one floor, with many rooms, pantries above all. Our kit has no pantry room: the parlour takes the back of the house and the pantry is a dresser's shelves along its north wall (#108). The auction (`the-auction-at-bag-end`, ch. 19) reuses this tile; if it ever needs a pantry, the kit gains one then. The best rooms are on the left going in, and only they have windows: deep-set round ones over the garden and the meadows down to the river.
- Gandalf scratches his mark on the door; until then the paint is unmarked.
- Our cut-away is a diorama device (DESIGN §9.4): the green Hill and its round door must still be the picture a visitor first sees.

### The instruments

Played after supper, in the dark, by the light of the fire (ch. 1):

| Player | Instrument |
|---|---|
| Thorin | a golden harp, brought wrapped in green cloth |
| Fíli, Kíli | little fiddles |
| Dori, Nori, Ori | flutes, from inside their coats |
| Bombur | a drum |
| Bifur, Bofur | clarinets |
| Dwalin, Balin | viols as big as themselves |
| Óin, Glóin | none named |

Their song is the book's own text: we never quote, set or closely paraphrase it.

## The IP line

A non-commercial fan project (DESIGN §10).

- Maps, models, terrain, art and sound are **original**. Published maps may be looked at, never traced, scanned or used as layers.
- **No imagery or likenesses from the films or series**: no recognisable designs, props, buildings or actors' faces. Proportions and mood may echo film-like realism; a design may not.
- No licensed merchandise as a model: technique and palette at most.
- Third-party reference images are **never committed**, attached to the repository's issues or PRs, or shipped. Describe them in words.
- Text is our own; cite book and chapter, don't quote. No cloned voices of real actors.

## Budgets

The one page for performance ([#30](https://github.com/esgabo/ardatir/issues/30)). **Bytes and render counts gate**: they come out the same on every machine. **Times are reported** against targets, and **frame rates are checked on real devices**, never under emulation. The measured numbers are of 2026-12-07; the Unexpected Party's stand beside each target, as the first finished scene.

| What | Gates? | Checked by | Where |
|---|---|---|---|
| Model and chunk sizes | yes, CI | `npm run content`, `npm run build` | below |
| What a visitor downloads | yes, CI and deploy | `npm run budget` | "Downloads" |
| Draw calls and triangles of a frame | yes, CI and deploy | `npm run perf -- --counts` | "Render counts" |
| Times on an emulated phone | no, reported | `npm run perf` | "Times" |
| Frame rate | by eye and by `?perf=1`, on devices | [#189](https://github.com/esgabo/ardatir/issues/189) | "Frame rate on real devices" |

**Models**, bytes on disk after `npm run model:pack`, checked by the build (`MODEL_BUDGETS` in `scripts/content/models.ts`):

| Type | Budget |
|---|---|
| Character (rigged, with its clips) | 300 kB |
| Kit (one place's tile) | 800 kB |
| Prop | 100 kB |

A `.blend` source over 20 MB draws a warning. There is no separate triangle or texture limit: the file budget is the limit.

**Code**: every JavaScript chunk ≤ 500 kB, three.js ≤ 600 kB (`chunkBudgets` in `vite.config.ts`). Over budget is a warning locally and an error in CI.

**Downloads**: what a visitor fetches, measured on the built site by `npm run budget` after `npm run build` (`BUDGETS` in `scripts/budget.ts`), in CI and again on deploy. Counted: JS, CSS, HTML and JSON gzipped, as GitHub Pages sends them; `.mp3` and `.glb` as they are on disk. Pages does gzip a `.glb` too, to about 40% of its size, so a visitor downloads less than the budget counts for a model; the ceiling is held on the unpacked bytes on purpose, since counting the packed ones would let it hold twice as much. 1 kB = 1000 bytes. Over a budget fails, naming the item and its three largest files.

| Download | Budget | What is counted | Measured (2026-12-07) |
|---|---|---|---|
| First load (`#/`, to the cosmos' first frame) | 500 kB | `index.html`, the entry chunk and its static imports, the CSS, the `three` and `cosmos` chunks, `data/index.json`, the Ainulindalë's `events/ainulindale.json`, and any recording the player asks for before anyone presses anything (none) | 422 kB |
| `data/index.json` alone | 250 kB | the part that grows with the content | 184 kB |
| A cold event (each staged one, reached by a link, muted; over the first load) | 2500 kB | its `events/<id>.json`, the set and models of its `payload` (a model two events share counts in each), and for a diorama the `dioramaStage`, `models` and `sets` chunks and what they import | **The Unexpected Party: 1.94 MB**. Largest: *Roast Mutton*, 2.17 MB |
| A recording, per event and language | 1000 kB | the `.mp3` | largest: *Riddles in the Dark* (es), 872 kB. The Unexpected Party's are out until re-recorded |
| The world (over the first load) | 100 kB | the `worldStage` chunk, what only it imports, and the largest `maps/<id>.json` | 15 kB |
| An arc's telling (over the first load, muted) | 100 kB | its `arcs/<id>.json`, its map, the `worldStage` chunk and what only it imports. Its recordings count as recordings | largest: *The Quest of Erebor*, 20 kB |
| A cosmos animation (over the first load) | 50 kB | each chunk `scene/cosmos.ts` loads for one event, with what it imports that the front door doesn't | largest: `cosmosRekindled`, 12 kB |

Google Fonts are third-party: the report lists them and does not count them. A recording is fetched only when the visitor plays it unmuted (`src/narration.ts`, #193), so no event's cold number includes one; the check replays that player on the front door, and anything it requests there counts in the first load. A chunk name the report looks for must match exactly one chunk. Vite's manifest, which the report reads, is removed before the site is deployed.

**Render counts**: what one frame may cost at each quality, in any view, the shadow pass counted in the draw calls (`RENDER_BUDGETS` in `src/scene/quality.ts`). Checked at 40 moments of each scenario by `npm run perf` (`docs/LOCAL.md`); over one fails the run. CI and the deploy run `npm run perf -- --counts` ([#199](https://github.com/esgabo/ardatir/issues/199)): every staged event at all three qualities on a laptop and at `low` on the phone, and the three views that are not events. A ceiling is not raised to make a scene pass.

| Quality | Draw calls | Triangles | The Unexpected Party's peak draw calls, laptop / phone | Its peak triangles |
|---|---|---|---|---|
| `low` | 150 | 300 000 | **66 / 68** | 66 306 / 66 270 |
| `medium` | 300 | 500 000 | **113 / 116** | 128 865 / 128 849 |
| `high` | 400 | 750 000 | **114 / 119** | 128 865 / 128 909 |

Also at `medium`: *Roast Mutton* 128 draw calls, *The Battle of Five Armies* 177 on a laptop and 149 on a phone (100 of 150 on `low` on a laptop); the front door, the map and the Quest of Erebor's telling stay under 40. Triangles are nowhere near theirs. Draw calls are what a scene runs out of, and they come from materials and separate objects, not from detail: a model's flat colours are drawn together as it loads ([`MODELS.md`](MODELS.md), "Draw calls"). Before that ([#188](https://github.com/esgabo/ardatir/issues/188)) the Party drew 263 / 509 / 510 on a laptop, and 109 / 199 / 200 until each dwarf was two finishes ([#356](https://github.com/esgabo/ardatir/issues/356)).

**Times**, on the emulated mid-range phone (`android-mid`), from the start of the visit (`TIME_TARGETS` in `scripts/perf/profiles.ts`). Marked in the report when over, never failing it: they move with what else the machine is doing.

| Time | Target | Measured |
|---|---|---|
| First paint, any view | ≤ 1 s | the Unexpected Party 0.77 s; the front door 0.80 s |
| The front door's first canvas frame | ≤ 5 s | 3.7 s |
| An event ready (whole, on screen) | ≤ 15 s | **the Unexpected Party 9.2 to 10.0 s**; *Roast Mutton* 9.1 to 10.3 s (2026-12-08). Both read about 5 s more until the run sent models gzipped, as the site does ([#209](https://github.com/esgabo/ardatir/issues/209)) |

**Frame rate on real devices**, read with `?perf=1` ([`LOCAL.md`](LOCAL.md), "Reading performance on a device"). No emulated number stands in for these: the harness draws in software, where the Party plays at a few frames a second whatever is done to it.

| Device | Target | The Unexpected Party |
|---|---|---|
| A laptop, `high` | **60 fps**: median ≤ 17 ms | not measured yet ([#189](https://github.com/esgabo/ardatir/issues/189)) |
| A mid-range phone, at the quality it chooses | **30 fps**: median ≤ 33 ms, p95 ≤ 50 ms | not measured yet ([#189](https://github.com/esgabo/ardatir/issues/189)) |

**The emulated matrix.** Each profile of `npm run perf` (`scripts/perf/profiles.ts`) stands for one target of the goal (`MATRIX`). All five run the smoke checks (the front door draws; the Unexpected Party is whole and plays to its end with no console error; on the two phones its caption stays on screen); render counts, times and bytes are measured on the two Chromium ones.

| Profile | What it is | Stands for | Not covered |
|---|---|---|---|
| `laptop` | Chromium, 1280×800 | desktop Chrome | a real GPU |
| `android-mid` | Chromium, Playwright's Pixel 7, processor four times slower, Slow 4G | Android Chrome on a mid-range phone | a real GPU, heat, memory |
| `laptop-firefox` | Playwright's Firefox, 1280×800 | desktop Firefox | a real GPU |
| `laptop-webkit` | Playwright's WebKit, 1280×800 | desktop Safari | Safari itself: this is its engine, built for Linux |
| `iphone` | Playwright's WebKit as an iPhone 13: 390×664 (what Safari's bars leave of 390×844), pixel ratio 3, touch | iOS Safari | iOS itself: audio unlocking, the moving toolbars, memory limits, speed |

**Render quality** (`src/scene/quality.ts`), guessed from the device, corrected by measuring it behind the loading card, overridable with `?quality=`:

| | `high` | `medium` | `low` |
|---|---|---|---|
| Shadow map | 2048 | 1024 | off |
| Contact shadows | on | on | on |
| Max pixel ratio | 2 | 1.5 | 1 |
| Smoke puffs / fireflies / spray points | 9 / 9 / 40 | 6 / 6 / 22 | 4 / 4 / 10 |
| Rain streaks in a storm (two triangles each, one draw call) | 900 | 500 | 250 |

- A visit starts at what `?quality=` asks, else the visitor's own remembered choice, else the level the device was stepped down to in the last 7 days, else the guess from cores, memory and touch.
- Where nobody chose it, the device draws the scene 24 times behind the loading card; **two loads in a row** with a median over **33 ms** take it one level down before the scene is seen (never up within a visit). The pixel ratio and the shadow map change at once; the particle counts and the map's grid and trees with the next stage. A step down is remembered for 7 days, then measured again. A screenshot or review always names `quality`, so it is never measured.

A scene must read at every level: nothing the story needs may depend on shadows or on the number of particles. A device can arrive at `medium` or `low` without anyone asking for it.

## Scene review checklist

Run on a scene before it is called finished. Each line is **pass** or **fail**, with its evidence; there is no "mostly". A fail is fixed, or filed as an issue and linked, before sign-off.

1. **Characters at their beat.** Every character the event names is on screen and in frame at the moment the narration or the staging gives them something to do.
2. **No figure inside geometry.** No figure is buried in or passes through terrain, walls, furniture, doors or ceilings, standing or walking, through the whole playthrough. A walker is judged by its whole drawn body, width, head and hat, not by its middle: `tests/walkWidths.test.ts` holds every kit scene's walks to that and names what it lets pass, and a new allowance is looked at on the built site first.
3. **Silhouettes read.** At the default framing (no pan or zoom by the reviewer), each named character can be told from the others, and each action from standing still. On a phone (390×844) that is the shot's `portrait` width (DESIGN §9.3): a scene whose company stands in a ring or a doorway needs one, or its figures draw a third the size they do on a monitor.
4. **Light and grade.** The hour reads as the story says, the place's grade suits it, and faces and actions stay visible in the darkest moment.
5. **Narration readable at 390 px.** On the phone layout every passage can be read in full, is not covered by other controls, and does not hide the action it describes.
6. **Works muted.** With `?audio=off` the whole story can be followed: passages appear in order, beside the action they describe, with time to read them.
7. **EN and ES.** Both languages show every passage, thought and label, with no English fallback in ES and no overflow; both recordings play in step, where the event has them.
8. **No empty room.** While something is happening, the reveal and the camera never show an empty room or a closed cover in its place.
9. **No crowding warnings.** `npm run content` prints none.
10. **Style and IP.** The scene follows the style rules and the book notes above, and nothing in it comes from a film, series or published drawing.
11. **Quality levels.** Items 3 and 4 still hold with `?quality=low`.
12. **Performance.** `npm run budget` passes, and `npm run perf -- --only <event>` is within the render budgets at every quality on every profile that measures (`laptop` and `android-mid`).

### Evidence a review attaches

Post these on the review's issue or PR. Screenshots and video are attachments, never committed.

**The named `t`s.** List them first, with a word on each: `0`, `1`, every narration passage's `t`, every moment a named character arrives or starts something, and the `t` of each reveal and light change in `staging.yaml`.

**Screenshots** (Playwright) at each of those `t`s:

| Viewport | Sidebar | Languages |
|---|---|---|
| 1280×800 | closed | EN and ES |
| 390×844 | closed (the phone drawer) | EN and ES |

at `#/event/<id>?t=<t>&lang=<en|es>&quality=high`, plus the darkest `t` and one wide `t` with `quality=low` (item 11).

**A silent full playthrough video** at 1280×800, sidebar closed: open `#/event/<id>?t=0&audio=off&quality=high`, press play, record until the event ends.

**The output of `npm run content`** (item 9).

**The performance report** (item 12): `out/perf/<date>/report.md` from `npm run perf -- --only <event>` after `npm run build`, and the event's line from `npm run budget`.

How to take them:

- `npm run build && npm run preview`, then Playwright against `http://localhost:4173`.
- Headless Chromium needs `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader` for WebGL.
- Close the desktop sidebar before the page loads (its icon rail stays): set `localStorage['ardatir.sidebar']` to `{"view":"ages","open":false}` (`addInitScript`).
- `quality` is remembered in the browser: name it in every URL.
- Wait for the loading card to have gone before each shot (`#loading` hidden, DESIGN §3.7): until then the scene, map or telling is not on screen. It leaves after 20 s even if a model is missing, so check the shot for placeholder figures.
- At a passage's own `t` only its first word is lit yet; the rest being dim there is not a fail.
- A software renderer may play unevenly; record the video on a machine with a GPU if it does. Where there is none, record at whatever speed it plays (swiftshader, 1280×800: about a quarter), re-time the clip to the event's own length (`ffmpeg -ss <start> -i in.webm -filter:v "setpts=<story seconds ÷ wall seconds>*PTS,fps=25" out.mp4`) and say in the review that it was re-timed.

## Map review

The world view is judged on its own list: it is read, not watched. Its colours are one of two palettes in `src/scene/mapPalette.ts`, **A**, a warm atlas (dark ink on warm paper, blue-grey water), and **B**, a natural landscape (sage and moss, a deep sea, pale names), chosen by one line, `MAP_PALETTE`. **A is the pick** ([#143](https://github.com/esgabo/ardatir/issues/143)). Run the list when the palette, a map's geography or what a year or a telling draws on a map changes. As for a scene, each line is **pass** or **fail** with its evidence, and a fail is fixed, or filed as an issue and linked, before sign-off.

1. **Places legible and on land.** The place a view is framed on is always named, and every name shown can be read against what is under it. Every place stands on land or within a unit of water (`npm run content` warns; `tests/mapTerrain.real.test.ts`).
2. **The land says what the books say.** Seas, lakes, rivers, ranges, woods and named ground (ash, marsh, waste) can be told apart; snow only on a range the geography calls snowy; a mountain the story turns on looks like one; no stripes, checks or stair-stepped coasts.
3. **Roads told apart.** Each road of a year can be told from the ones beside it, from the ground and water under it, and from a river (never a blue or a teal; its casing is what a river has not); past eight journeys the colours come round dashed and then dotted, so no two roads share a line; where two share a leg both show; the key says whose each is without covering the map.
4. **Labels readable at 390 px.** On a phone (390×844) every name shown is whole, clear of the title bar, the card, the caption and the footer, and not on another name or a diamond; no scene's diamond lies faint under the chrome; the map fills the screen where its shot allows.
5. **EN and ES.** Names, card, key and captions show in both, with no English fallback in ES and no overflow.
6. **Low quality.** With `?quality=low` (a terrain grid twice as coarse) items 1 to 3 still hold.
7. **Nothing traced.** Every point in `content/maps/` is a place the content holds or carries a comment saying which text puts it there; no sea or lake has more than forty points; colours, symbols and lettering are ours.

**Evidence.** Screenshots with the sidebar closed at 1280×800 and 390×844, in EN, ES and `quality=low`, of three framings: all of Middle-earth (`#/world/middle-earth`), the Shire to Rivendell (open `#/world/middle-earth/third-age/2941?focus=prancing-pony` and zoom out), and Erebor (`#/world/middle-earth/third-age/2941?focus=erebor`). Add a crowded year (`…/third-age/3019`) for item 3, each telling at its closest shots for item 4, and the output of `npm run content`. To compare palettes, change `MAP_PALETTE`, build and shoot again.

## Loading review

The wait is the opening of a scene (DESIGN §3.7), and it is judged on its own list. Its look is **A**, the title card with the place, the date and a first line, picked by Gabriel ([#190](https://github.com/esgabo/ardatir/issues/190)) over a quieter B, the title and the thread alone. Run it when the first paint, the loading card, what a card says or when it comes and goes changes. As for a scene, each line is **pass** or **fail** with its evidence, and a fail is fixed, or filed as an issue and linked, before sign-off.

1. **Nothing turns forever.** No spinner, no percentage, nothing that loops or creeps on its own: every animation on the first paint and the card runs once, the thread moves only when something has arrived, and the card is gone after 20 s whatever is still missing.
2. **Nothing shows half-built.** Until the card has gone there is no grey placeholder figure, empty tile or half-made map to be seen, and no clock moves (a file that failed, or is still missing at 20 s, excepted). A cached revisit shows no card at all.
3. **The card is readable at 390 px, EN and ES.** On a phone (390×844) every word on a card is whole and inside the stage, clear of the title bar, the transport and the small print, for the longest title and line the content has; what is foretold still says so.
4. **The hand-over has no jump.** The first paint gives way to the card or the Void on the same field; the card fades over a stage already drawn at the moment it opens on; the play button does not move; the view being left never flashes back.
5. **Reduced motion respected.** With `prefers-reduced-motion: reduce` nothing rises or lifts and the thread jumps to its length; the card only crossfades.

**Evidence.** Screenshots at 1280×800 and 390×844, sidebar closed, in EN and ES: the first paint (JavaScript blocked), an event's card just up, half loaded and leaving, a map's card (`#/world/middle-earth/third-age/2941?focus=erebor`) and a telling's (`#/arc/the-quest-of-erebor`), each with `quality=` in the URL. Hold a card still by holding its requests back (Playwright `page.route`): the models for an event, the world stage's chunk for a map or a telling. The leaving frame lasts half a second, so freeze a copy of the card half faded. For item 3, open every staged event with its models held and measure the card's box in the page; for items 1 and 5, read the computed animations and transitions; `tests/loading.test.ts` covers the timing rules.

## Lessons from the loading review

What reviewing the wait ([#190](https://github.com/esgabo/ardatir/issues/190)) taught, as rules for the next change to it.

1. **The card keeps its words.** The quieter B was built and compared, and A was picked. Before taking a line off a card, check what else on the screen says it: without B's lines a map's year was said nowhere while it loaded, and a prophecy no longer said who foretold it.
2. **Nothing can be read in a half-second fade.** Words meant to be read go on the card, which stays at least 700 ms, or into the scene's own caption. Never add a wait to make room for them.
3. **Hold each state still to look at it.** Hold the requests back with `page.route`; keep a half-faded copy of the card for the leaving frame; once the paused scene is drawn, stop the page's frame loop, or software rendering can starve the screenshot.
4. **Wait for the web font before a shot, and remember a visitor may not have it.** One map card was shot in the fallback serif, heavier than the title was designed. The card's fallback is only `Georgia, serif`; the first paint names a serif per platform.
5. **Measure only what is on screen.** A hidden element reports its top as 0, which made every card in the first sweep seem to overlap the footer. The front door's own event has no card on a first load, so a sweep of cards leaves it out.
6. **Put the two looks side by side, large enough to read.** The first sheet shrank the desktop frames until the card's line could not be read, which is the very thing being compared.

## Lessons from the Unexpected Party

What the first finished scene ([#28](https://github.com/esgabo/ardatir/issues/28), staged in #108, reviewed in #109) taught, as rules for the next. Each says what went wrong first, because that is what a later scene will repeat.

1. **Stage the book's order, then test it by name.** The book brings the company in five summonses (four rings and a knock, ch. 1), not as thirteen separate arrivals, and it is the knots that make the scene funny. Write the knots down in the staging's header, and pin them in a test: *who is on the step when the door opens to each*. Test the moment the door opens, not the gaps between bells: people wait on the step before a bell as often as after it.
2. **Whoever makes a sound is seen making it, at the moment it is heard.** A knock is the knocker's; a clatter is somebody carrying plates. Put the `sound` cue where the figure is on the spot, and check it by sampling the staging at the cue (the test for Gandalf and the knock, the test for the supper cues). A reviewer finds an early cue by looking at the scene muted; no recording is needed.
3. **A thought comes after what it is about.** Bilbo's *why are they eating my cakes* came before the first plate of the supper. Place a `thought` just after the beat it answers and not at the keyframe that happens to be handy; it stays on screen until the next one, so a mistimed one is wrong for a long time.
4. **The shot is authored, and every figure the passage names is in it.** `camera` keys frame the arrivals tightly, so test with `inFrame` that each named figure is inside the promised square at its beat, with half a figure's width to spare. `inFrame` says a figure is inside the shot, not that it can be seen (DESIGN §9.1): a figure behind a wall or in a dark room passes it, so also test that the figures are in the lit room, clear of the walls (how the song is tested). At the first passage a figure may still be walking in (Gandalf comes up the lane in the first two seconds); that is an entrance and not a fail, but the passage must not name somebody who stays out of frame.
5. **A kit is dressed for the event it serves, and says what it gave up.** Bag End lost its pantry room when the parlour was made to hold fifteen (#108); the shelves stayed. Write what a kit dropped in `docs/ASSETS.md` the day it is dropped, so the next event in that tile does not find out on the stage.
6. **Seats, looks, light.** A seated figure's `y` comes from `sitY` and not by eye; every `sit` and `play` has a `look`; a room by its fire at night is the `firelight` preset, and every figure at the song is inside the fire's reach (all tested, `tests/unexpectedParty.test.ts`). A scene with seated figures needs the same four tests.
7. **Muted first.** The event plays without a recording until a recording matches the words (DESIGN §5): give each passage the time a calm reader needs (under 160 words a minute in English, 165 in Spanish: a test), and judge the scene muted. A passage reworded after it was recorded is a build *note*, never a warning; list the pending re-records on one issue.
8. **A review is numbers where numbers exist.** Items 1 and 9 are checked by sampling the staging (`framingAt` and `inFrame`, `samplePose`, `crowding`) at every named `t`, not by eye. Crowding has to be sampled at a fine step as well: the build samples 200 times (about 0.4 s apart), and three figures ran through two others on the step at the knock without a warning; `tests/unexpectedParty.test.ts` samples 4000 times, until [#165](https://github.com/esgabo/ardatir/issues/165) raises the build's own count; the rest are decided on the screenshots and the playthrough. Do the sampling first: it is how the knock sounding before Gandalf reached the door was found, which no still shows.
9. **At 390 px the figures are small, and nothing in today's `camera` can fix it.** `zoomFor` keeps the whole promised square in view, so a phone draws the same ground in a third of the pixels: at the song the dwarves are about 25 px tall and cannot be told apart by their hoods ([#160](https://github.com/esgabo/ardatir/issues/160)). Look at the phone screenshot of every beat, and name in the review which beats fail item 3 at 390 px; until #160 is decided that is a filed fail, not a reason to crowd the shot.
10. **Deploy what CI checked.** The deploy workflow must run the same steps as `CI`; it skipped `npm run content`, so a test that reads `public/data/` failed on `main` and nothing deployed. A change to what the tests read changes both workflows.
11. **Time the walks when the beats are written.** The arrivals were given one short passage and walked at twice a walking pace, muted; slowing them later meant moving every figure's keyframes ([#223](https://github.com/esgabo/ardatir/issues/223)). A walk is 1.0 to 1.6 m/s and a run 1.6 to 4.5, on the muted clock and on the narrator's (`tests/groundStaging.test.ts`; a flight has no band), and it may run on past the next beat: people still filing in as the bell rings reads better than people hurrying.

## Lessons from the clip moments

What [#458](https://github.com/esgabo/ardatir/issues/458) taught: a scene that was right in every test fell apart with its narration on.

1. **A moment in a clip is done `once`, a keyframe a stroke.** A looping clip runs on `t` × the clock's length, and that is the recording's whenever there is one (even muted or paused), so a moment timed on the staging's `duration` falls somewhere else in each language and moves with every re-recording. The picks of the secret door met the rock under their cracks with the audio off, and were being lifted at them in English. A pick's blow, a snail's knock, a breath of fire, a staff brought down at a flash: give each its own keyframe with `once: true`, at about the clip's own length of time, and put the sound where the clip strikes (read it from the clip: a pick meets the rock 0.71 of the way through).
2. **Test it on every clock, as drawn.** `everyClock` and `clipAt` (`tests/helpers/scene.ts`) give the lengths a scene can have (audio off, each take, a stale one too, and 10% either way) and the frame the diorama draws; ask the posed model whether the thing is where it should be at the sound.
3. **A `fight` that loops says why.** `tests/questOfErebor.finished.test.ts` refuses a standing `fight` that is neither `once` nor listed in its `GENERAL` as fighting with no moment in it (a melee, a heave, a key turning), and refuses a sound or a flash inside a listed one unless the entry names it as something else being heard. An army's fighting is drawn on `ambient` and flown fire is out all through, so neither is asked. It covers `fight`; another clip with a moment in it (a `play`ed beat) would need the same care.
4. **Whoever stops is `idle`.** A figure plays the action of the keyframe it stands on, so holding somebody in place by giving a walk's keyframes one spot leaves them stepping there: fourteen of the company marched on the spot through Roäc's warning ([#301](https://github.com/esgabo/ardatir/issues/301)), and every test of *where* they stood passed. Drop those keys, and follow a walk's last key with an `idle` one at once. `expectNoMarkingTime` (`tests/helpers/scene.ts`) asks it of a scene, on its longest clock.

## Lessons from the map review

What reviewing the map ([#143](https://github.com/esgabo/ardatir/issues/143)) taught, as rules for the next change to it. Each says what went wrong first.

1. **Ask what is missing before picking colours.** The first map did not feel like Middle-earth, and colour was the smaller part: no rivers, a green Mordor with snow on its walls, no Lonely Mountain. Two tints of that map would have been no choice at all.
2. **A colour in the file is the colour on the screen.** The first colours looked washed out because three.js reads vertex colours as linear light. Every colour lives in `scene/mapPalette.ts`, and `albedoFor` works the paint back from the lights.
3. **Pick a palette for the job the map does.** A was chosen because names and roads carry the telling, and dark ink on pale paper reads at 390 px. B tells the land apart better. So look hardest at A's weak spot, dark ground: Mordor's ash against its walls, and names over dark rock in a close shot. B stays in the file; switching is `MAP_PALETTE` and the test that records the choice.
4. **What the land is, the geography says, point by point.** Snow guessed from height put it on Mordor, so it lies only on a range with `snow: true`. A named ground ends where the books end it: the first outline of Mordor's ash took in Nurn's worked fields.
5. **Never move a place to suit the drawing.** Minas Tirith stood in Mindolluin's snow, and the first fix moved the city. Change the drawing instead: the range's high crest now stops at the mountain's summit.
6. **A new thing on the map is checked against everything already on it.** Rivers arrived and the blue and teal roads turned into rivers; the darkest roads vanished on ash. No road is a blue or a teal, every road lies on a casing no river has, and the key's swatches wear the same edge.
7. **A name on the wrong ground says something false.** To dodge roads, a name was let move to a side, and THE ANDUIN stood on Mordor. A region's name moves only up and down, and a long place's slides along its own course. A single place's name may move aside while it still spans its point, or stand beside its mark hard against it (#179): that is still its own ground. Test it with the diamond where a long place really has it, away from the name's own point: with both on one spot the fault cannot happen.
8. **Look at the widest framing and the closest.** Coasts that read well on Lake-town were stair steps on the Sea of Rhûn from further out; the Lonely Mountain that read well from the year's view was three slabs under the Five Armies. A face a coast crosses is cut along it, and a range seen close says `fine: true`. What is draped on the ground meets the new slopes too: the Wargs' specks smeared into bars until each lay level.
9. **The phone builds this map, so time it.** The new facets first made `buildTerrain` nearly twice as slow as before, which nobody saw until the review timed it against `main`. Survey each point once. Watch the triangle budget as well: Middle-earth at `quality=low` already builds about 19 000 of its 20 000.
10. **A pass names the views it was looked at on.** The first run passed "no stair-stepped coasts" and "roads told apart" for 2941, and both were false on views nobody had opened closely enough. Open every view a line speaks of, and where a line can be measured, measure it in the page (which names lie on a diamond or on each other). A line that still fails is filed and linked, as a crowded year's repeating road colours and one focused name on a diamond were ([#179](https://github.com/esgabo/ardatir/issues/179)).
11. **Time a whole playing telling, not one fit.** A telling moves its camera and hosts nearly every frame, so a placing rule that is cheap once can be most of a phone's frame. Draw every frame of the longest telling at 390×844, add up the time in `update`, and compare with `main` in the same sitting, alternating the two: on a shared machine the same code can differ by half.
11. **Look in both languages, with the page's own chrome.** The Spanish key takes a line more than the English one, so its card is taller, and the one name that still lay on a road after the fix did so only in Spanish. What can be measured without a browser is in `tests/worldNames.real.test.ts`, with the chrome's sizes as a browser measured them.
12. **Measure the road where it is drawn.** A road is draped over the land: over a range it falls tens of pixels from the straight line between its stops, so a name kept off that line still lay on the road. Draped is not yet drawn: a line sampled every two units on the bare ground was still a name's height from the ribbon on a battle's close shot (#205), so test against the ribbon's own triangles.
13. **What a passage is about is never under its caption.** The camera was on the way to Gondolin while the words told of the attack on it, and the city lay under them. Say what each passage is about (`SUBJECTS` in `tests/passageSubjects.real.test.ts`), and move the camera's keys, never the place. A new passage needs a row there.
14. **A mark must not borrow another's shape.** The wolves' square specks read as hollow scene diamonds. A diamond means *a scene*; nothing else on the map is a square on its corner.
15. **What looks past the edge may be the shape, not the place.** On a phone the Eagles and Dáin's dwarves were cut at the sides; moving them in cost other names their room. A column's tail points the way it came, and a flight's V turns with its last heading: change the way in first (#237).
