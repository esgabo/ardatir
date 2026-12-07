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
- Everything on one floor, with many rooms, pantries above all. The best rooms are on the left going in, and only they have windows: deep-set round ones over the garden and the meadows down to the river.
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

**Models**, bytes on disk after `npm run model:pack`, checked by the build (`MODEL_BUDGETS` in `scripts/content/models.ts`):

| Type | Budget |
|---|---|
| Character (rigged, with its clips) | 300 kB |
| Kit (one place's tile) | 800 kB |
| Prop | 100 kB |

A `.blend` source over 20 MB draws a warning. There is no separate triangle or texture limit: the file budget is the limit.

**Code**: every JavaScript chunk ≤ 500 kB, three.js ≤ 600 kB (`chunkBudgets` in `vite.config.ts`). Over budget is a warning locally and an error in CI.

**Render quality** (`src/scene/quality.ts`), guessed from the device, overridable with `?quality=`:

| | `high` | `medium` | `low` |
|---|---|---|---|
| Shadow map | 2048 | 1024 | off |
| Contact shadows | on | on | on |
| Max pixel ratio | 2 | 1.5 | 1 |
| Smoke puffs / fireflies / spray points | 9 / 9 / 40 | 6 / 6 / 22 | 4 / 4 / 10 |

A scene must read at every level: nothing the story needs may depend on shadows or on the number of particles.

## Scene review checklist

Run on a scene before it is called finished. Each line is **pass** or **fail**, with its evidence; there is no "mostly". A fail is fixed, or filed as an issue and linked, before sign-off.

1. **Characters at their beat.** Every character the event names is on screen and in frame at the moment the narration or the staging gives them something to do.
2. **No figure inside geometry.** No figure is buried in or passes through terrain, walls, furniture, doors or ceilings, standing or walking, through the whole playthrough.
3. **Silhouettes read.** At the default framing (no pan or zoom by the reviewer), each named character can be told from the others, and each action from standing still. On a phone (390×844) that is the shot's `portrait` width (DESIGN §9.3): a scene whose company stands in a ring or a doorway needs one, or its figures draw a third the size they do on a monitor.
4. **Light and grade.** The hour reads as the story says, the place's grade suits it, and faces and actions stay visible in the darkest moment.
5. **Narration readable at 390 px.** On the phone layout every passage can be read in full, is not covered by other controls, and does not hide the action it describes.
6. **Works muted.** With `?audio=off` the whole story can be followed: passages appear in order, beside the action they describe, with time to read them.
7. **EN and ES.** Both languages show every passage, thought and label, with no English fallback in ES and no overflow; both recordings play in step, where the event has them.
8. **No empty room.** While something is happening, the reveal and the camera never show an empty room or a closed cover in its place.
9. **No crowding warnings.** `npm run content` prints none.
10. **Style and IP.** The scene follows the style rules and the book notes above, and nothing in it comes from a film, series or published drawing.
11. **Quality levels.** Items 3 and 4 still hold with `?quality=low`.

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

How to take them:

- `npm run build && npm run preview`, then Playwright against `http://localhost:4173`.
- Headless Chromium needs `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader` for WebGL.
- Close the desktop sidebar before the page loads (its icon rail stays): set `localStorage['ardatir.sidebar']` to `{"view":"ages","open":false}` (`addInitScript`).
- `quality` is remembered in the browser: name it in every URL.
- Wait for the models and the set to load before each shot (the placeholder figures are drawn first).
- At a passage's own `t` only its first word is lit yet; the rest being dim there is not a fail.
- A software renderer may play unevenly; record the video on a machine with a GPU if it does.

## Lessons

Empty until a scene has been reviewed. Lessons from the Unexpected Party are written here as rules for later scenes.
