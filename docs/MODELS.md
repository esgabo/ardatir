# Models: from Blender to the diorama

How a character (or a kit, or a prop) gets from a `.blend` file into an event's diorama. The art direction is in [`DESIGN.md`](DESIGN.md) §9, the list of what *The Hobbit* needs in [`ASSETS.md`](ASSETS.md). Pipeline issue: [#20](https://github.com/esgabo/ardatir/issues/20); clip playback: [#22](https://github.com/esgabo/ardatir/issues/22).

## Folder layout

```
assets/                          sources and exports, next to content/ (never served as a folder)
  characters/<id>/
    <id>.glb                     the export the site loads (meshopt-compressed, within budget)
    <id>.blend                   optional Blender source; never copied to the site
    <id>-<variant>.glb           another model of the same character, for a per-event override
  kits/<kit>/                    reusable pieces for a place: kits/shire/, kits/rivendell/
    <kit>.glb                    (or several files: hobbit-hole.glb, hedges.glb)
  props/<id>/<id>.glb            single things a scene needs: props/barrel/barrel.glb
```

- One asset per folder, named by its id (kebab-case, like content ids). A character's folder is named after its content id (`characters/bilbo/`).
- Only the `.glb` files that content points to are copied into the site (`public/data/models/<same path>`). Everything else in `assets/` stays in the repository only.
- **No Git LFS.** GitHub Pages doesn't serve LFS files, so every file here is a plain git file. Keep `.blend` sources under 20 MB (the build warns above that); purge unused data before committing (*File → Clean Up → Purge Unused Data*). Blender's backups (`.blend1`) are gitignored.
- Shared rigs and clip sets per body type ([#21](https://github.com/esgabo/ardatir/issues/21)) live in the Blender files; each character's export carries its own copy of the rig and the clips it needs, so one `.glb` is all the site loads per character.

## From Blender to the site

1. **Model** in Blender following the conventions below.
2. **Export** with the settings below to any folder outside the repository (say `~/exports/bilbo.glb`).
3. **Pack** it into `assets/` with meshopt compression and a budget check:
   ```sh
   npm run model:pack -- ~/exports/bilbo.glb characters/bilbo/bilbo.glb
   ```
   It prints the size before and after, the budget, and the clips it found. (It runs [gltfpack](https://meshoptimizer.org/gltf/) with `-cc -kn -km`: meshopt compression, quantized geometry, named nodes and materials kept, animations resampled at 30 Hz.)
4. **Link** it from content: `model: characters/bilbo/bilbo.glb` in `content/characters/bilbo.yaml` (see [Linking](#linking-from-content)).
5. **Check**: `npm run content` (no errors or warnings), then `npm run dev` and open a staged event with the character, e.g. `#/event/unexpected-party`.

## Models built by script

A character can also be built entirely in code, in headless Blender: low-poly parts, the shared rig for its body type, its clips, then the export with the settings below. Changing a colour or a proportion means editing the script and running it again. Scripts live in `scripts/models/blender/`:

- `lowpoly.py`: faceted parts (lofted tubes, ellipsoids, boxes, cones, open shells), flat-colour materials, and joining them into one flat-shaded mesh with each part's bone weights.
- `hobbit_rig.py`: the hobbit rig (#21): sixteen bones placed from a character's joints, and the base clips (`idle`, `walk`, `run`, `talk`, `hide`, `fight`, `sit`, and `sleep` and `lie`, #257, posed upright, tipped over at the hips and settled onto the ground by `settle`), each a pose function of the cycle's phase, keyed on every frame so it loops exactly. Walk and run are timed for `GAIT_PACE`. `reach`, `hold` and `seat` work a pose backwards from where a hand or foot should be. `CLOAK_BONES` and `with_cloak` add two cloak bones down the back and bake the cloak's swing into every clip (Bilbo travelling).
- `wizard_rig.py`: the wizard rig (#21): the hobbit's bones at a man's proportions, plus two for the cloak and two for the beard, whose swing is baked into the clips. The staff hand's rest pose is bent forward with the staff upright; its clips turn the hand so the staff keeps the lean they ask for. Seated (`sit`, #286), the staff is planted beside him and the cloak falls behind the seat. Asleep or laid out, the staff lies along him.
- `dwarf_rig.py`: the dwarf rig (#21): the hobbit's bones at a dwarf's build (`width` broadens it), plus two beard bones and two for the back of the tunic's hem (they go with the thighs on his feet and spread behind him on a seat), with a short heavy stride and an overhand blow for `fight`. Also `sit`, `play` (seated at his instrument, or singing), `sleep` and `lie`.
- `tallfolk_rig.py`: the tall-folk rig (#21): the hobbit's bones at an elf's or man's proportions (the legs are 49% of the height), plus two for a cloak and two for long hair, whose swing is baked into the clips. A character with short hair or no cloak simply weighs nothing on those bones. Its bearing is what makes the body type its own: a long level stride, little arm swing, a still `idle`, and a sword stroke for `fight` rather than the hobbit's jab. Serves the elves, the Men of Lake-town and Beorn in his man shape. `sit`, `sleep` and `lie` are a second table, `rest_clips` (#260), which a character asks for: it takes how far below the hip joint it is sat on (the thigh, or the clothes under it).
- `dwarves.py`: Thorin and the twelve from one dwarf body, a table of variants (hood, tunic, belt, beard colour and style, width, belly); `--only thorin,balin` builds some of them. Each carries their instrument from *The Hobbit*, chapter 1. `--branch` writes `thorin-branch.glb` instead: Thorin with no harp and with a burning branch in his right hand, seen only in `fight` (`held_only` in `hobbit_rig.py`, the rule the instruments follow in `play`), for roast-mutton.
- `dain.py`: Dáin on the same dwarf body (#262), dressed as *The Hobbit* ch. 17 has the dwarves of the Iron Hills: mail to the knees, iron cap and shoes, round shield, short sword and a forked beard in his belt, with a mattock on its own `mattock` bone: he rests on it in `idle` and `talk`, shoulders it on the move and swings it in `fight` (the base six). The usual model of `dain`; the track at Azanulbizar, where he is a stripling, asks for the placeholder.
- `sacks.py`: the dwarves in their sacks (#284, *The Hobbit* ch. 2): `<id>-sack.glb`, burlap to the waist with only the legs and boots out and the hood's point at the top in its owner's colour, as tall as the dwarf it stands in for, with two clips (`idle`, and `sleep`: on its back, kicking). One per hood colour: Kíli, Nori and Bofur share Fíli's, Dori's and Bifur's. Used by `becomes` in roast-mutton.
- `barrels.py`: the barrel, Bilbo astride and the silk cocoon (#268), moving props that are models of the figure who has them (`becomes`): `props/barrel/barrel.glb` (a closed wine butt: `idle` upright, `walk` afloat on its side, `sit` at rest on its side in the water), `characters/bilbo/bilbo-astride.glb` (Bilbo in his travelling look from `bilbo.py`, nothing else: `idle` and `sit` astride, thighs open, hands on the top; its rest pose is `bilbo-travel.glb`'s) and `props/cocoon/cocoon.glb` (a grey silk bundle with a boot toe, hung from its knot on a four-bone chain rooted there, `idle` a slow sway). Each is as tall at rest as the figure it stands in for, because the site scales every model to its figure. The root bone that moves the whole model is `float` (position and turn keyed by the script, as `hips` is in a person's). `blender --background --python scripts/models/blender/barrels.py -- [--only barrel,bilbo-astride,cocoon]`, then pack each (`props/barrel/barrel.glb`, `characters/bilbo/bilbo-astride.glb`, `props/cocoon/cocoon.glb`). `bilbo-astride` is built first when several are asked for: it takes `bilbo.py`'s materials, which a scene reset would delete.
- `instruments.py`: the golden harp, fiddles, flutes, drum, clarinets and viols (our own designs), each built into its player's mesh where it is held and weighted to an `instrument` bone (a bow to `instrument.bow`, in the right hand). Every clip but `play` scales those bones to nothing. Óin and Glóin have none named: they sing.
- `troll_rig.py`, `trolls.py`: Bert, Tom and William on one hunched troll body, each also in stone (`<id>-stone.glb`: one held pose as a two-frame `idle`). The living ones also `sit` (grumbling on a stump, #284); William has the purse on his belt, in both versions. An event's staging picks the stone one per track, either for the whole event (`model:`, as in the-troll-gold) or from the moment the dawn catches them (`becomes:`, as in roast-mutton).
- `quadruped_rig.py`: the quadruped rig (#261), for any animal that gives its own joints: a root at the hips, spine, chest, neck, head and jaw, tail, and three bones a leg; `idle`, `walk` (four beats), `run` (a bounding gallop) and `fight` (up on the hind legs, a blow with each forepaw). A paw on the ground is placed by `reach` and goes back at `GAIT_PACE` heights a second, so it does not skate at any proportions.
- `beorn_bear.py`: Beorn as a bear on the quadruped rig (#261), `characters/beorn/beorn-bear.glb`, which the battle's track picks. Like every model of a character it is scaled so that it stands, at rest, as tall as the character (`scale: 2.2`), so it is built with its head up and its hump under that, some two and a half tile units from nose to tail. The build's crowding check counts him as a disc, so `tests/beorn.test.ts` holds the others clear of his length.
- `gollum.py`, `gollum_rig.py`: Gollum on his own rig (#264): the hobbit's bones at his build and a jaw. He stands upright at rest, which is what the site measures him by, and no clip stands him up: `idle` squats, `walk` and `run` go on all fours (hands and feet placed, as the quadruped's paws are), then `talk`, `hide`, `fight` and `sit`. His eyes are a finish of their own with a little emission, so he costs two draw calls. `-- --boat` builds `gollum-boat.glb`: him in his boat, the boat the root so he rocks with it, `idle` adrift and `walk` paddling with his feet. At rest he stands in it with his soles level with the keel, so both models are the same height and he is the same size in and out. The keel is the model's origin and the water is about 0.07 of that height above it (0.05 tile units): a staging gives the boat `y` = water − 0.05. A staging swaps it in with `becomes:`.
- `goblins.py`, `goblin_rig.py`: the Great Goblin and Bolg (#263) on the goblin rig: the hobbit's bones and a jaw on a stooped body with long arms and short bent legs, each with its own joints, given as fractions of its height. The base six (`fight` is an overhand hacking blow with the right arm, the mouth open) and `lie` (slain, #263: flat on the back, arms flung out; no `sleep`), and `sit` for the Great Goblin, whose flat stone is the kit's. Feet and hands are placed, as Gollum's are, so they do not skate. The Great Goblin is one finish and so one draw call; Bolg is two (black mail and steel in one metal), and his scimitar lies forward from his fist at rest, so it never changes how tall the site makes him. `-- --only bolg` builds one.
- `lineup.py`: exports side by side in their rest pose (`--pose` keeps each model's first frame; `--spacing=` for big ones), for comparing a set of variants; `--clip=play:0` poses them all at a frame of a clip, `--elevation=48` looks down far enough to read figures lying (`sleep:0`, `lie:0`), `--turn=40` turns each about its own feet (a long animal seen head-on hides its length), and `--scales=1,2.2` (each file's `scale` from content) draws them as tall as the site does. A packed `.glb` from `assets/` imports too (Blender 5.2).
- `elrond.py`: Elrond on the tall-folk rig: a pale under-robe under a long twilight-blue mantle open at the front and trimmed in silver, dark hair worn loose to the middle of the back, a thin silver circlet. Beardless, as elves are.
- `thranduil.py`: Thranduil, the Elvenking, on the tall-folk rig (#258, *The Hobbit* ch. 8): a low wreath of red leaves and berries on golden hair, an olive-gold tunic to the knees with green and white gems, a deep green cloak; the base six and `sit`, with the cloak thrown back behind the seat. His sword is on its own `sword` bone, seen only in `fight` (`held_only`). `-- --staff` builds `thranduil-staff.glb`, the same king with his carved oak staff on its own `staff` bone: planted beside him in `idle`, `talk` and `sit`, carried on the move and swung in `fight`. At rest the staff lies forward from his hand, as Beorn's axe does. A staging picks it per track (`model:`).
- `lakemen.py`: Bard and the Master of Lake-town on the tall-folk rig (#259), one man's body and a table of two looks; `--only bard`. Bard: dark hair and short beard, green-grey tunic to mid-thigh under a leather jerkin, high boots, a quiver; his yew bow is a `bow` bone on the left hand with a `bow_string` bone on the right (`HELD_EXACT`: seen only in `fight`, which draws it to the cheek, the string following the right hand) and a `bow_arrow` bone on the right hand, taken away for the loose (`held_scale` in a pose) and nocked again; it also writes `bard-black-arrow.glb`, Bard with the black arrow nocked and an empty quiver. The Master: stout and bald with a white fringe, a brown-fur-trimmed, knee-length dark-green gown over a gold under-gown, a gold chain of office and a cloth-of-gold sash. Both the base six and `sit`, in two finishes (cloth and metal).
- `beorn_man.py`: Beorn in his man's shape on the tall-folk rig (#260; `beorn.py` is his house): huge, black mane and beard, bare arms and legs, a russet tunic to the knees; the base six, `sit`, `sleep` and `lie`. `-- --axe` builds `beorn-axe.glb`, the same man with his axe on its own `axe` bone (base six): he leans on it in `idle` and `talk`, shoulders it on the move and swings it in `fight`. At rest the axe lies forward from his hand, so its haft never changes how tall the site makes him. A staging picks it per track (`model:`, and `becomes:` to put it down).
- `eagles.py`, `eagle_rig.py`: the Lord of the Eagles (#265) on the eagle rig, `characters/lord-of-the-eagles/lord-of-the-eagles.glb`: a great bird of prey, brown and gold, perched with his wings folded as he stands at rest (so the site measures him by the perch, about 2.4 m, `scale: 2.4`). The rig is nineteen bones from the bird's own joints: the body (hips as the root, spine, chest, neck, head, a jaw for the beak, a tail), **three on each wing** (the arm, the forearm and the hand with its primaries: a wing folded against the flank is a Z, so two segments could not be both folded and spread to a span) and three on each leg. A wing bone is turned by `orient` (the way it points and the way its flat plate faces), so a wing folded with its dorsal face outward is spread with it facing up; `wing_frame` is the one place both the plates and the poses take that from. The clips: `idle`, `walk` (feet placed, going back at `GAIT_PACE`, the head thrust forward on each step), `fly` (a wingbeat loop, the body level, the neck out, the legs drawn up, nothing under the ground at `y = 0`), `fight` (the body thrown back, the feet struck up and forward with talons spread, the wings flared, the beak open) and `talk`; there is no `run`, which falls back to `walk`. One finish, so one draw call. The other eagles of the books are armies (`kind: eagle`), not models.
- `bilbo.py`, `gandalf.py`: one character each. Each writes `assets/characters/<id>/<id>.blend` and the raw export `out/models/<id>.glb`. `bilbo.py -- --look travel` builds `bilbo-travel.glb` instead (Dwalin's hood and cloak over shirt sleeves): its source is the script, and `--blend <path>` saves a copy to render. `gandalf.py -- --sword` builds `gandalf-glamdring.glb` (Glamdring in his free hand, `carried.py`, #285), and `-- --blaze` the same with the blade shining by itself (`blade_blaze`, an emissive finish of its own), `gandalf-glamdring-blazing.glb`, for the goblins' hall (#288).
- `kit.py`: what every diorama tile shares — the site's coordinate map (`P`), the palette, the noise, the painted terrain and plinth with their soil-to-rock strata, and the decor helpers (boxes, blobs, round doors, rocks, trees, flowers, hedges, strips for a lane or a stream). A tile sets `kit.ground`, `kit.top`, `kit.HALF` and `kit.DEPTH`, then builds only its own place. Painted parts (`Painted`, `finish_painted`: terrain, plinth, lids, every `sink-`/`burn-` part with more than one colour) carry their colours in a float vertex-colour layer, so a colour is what is packed. A part built `Painted(tuned=True)` goes through `kit.tuned` first: the colours of terrain, earth sides, lids and the rest were tuned against a double sRGB conversion the helper used to do (#410), so `tuned` does the same conversion on purpose and their packed colours stay what they were. **The default is `tuned=False`**: a new part gets the colours its script states, which is what a flat material of the same colour beside it draws. A composite built from `lp.material` colours (the fir glade's burning firs, Gollum's moored boats) must be untuned or it comes out about a tenth as bright as its neighbours. `tests/paintedColours.test.ts` holds every painted part of every kit to the colours it has now (the look before #410, but for the parts built untuned).
- `shire.py`: the Shire kit's Bag End tile (#24): the Hill with the rooms cut away (the hall, and the parlour, which is the whole back of the house: its hearth, a dresser with the pantry's shelves along the north wall), with the seats the whole company sits on for the song (stools and a great chair at a dwarf's seat height, 0.21; Bilbo's low armchair, 0.164) and a lane kept clear from the hall's doorway to the hearth (#108), the front bank with the round door and windows, the garden, hedges, lane, stream and waterfall, rocks, trees. Writes `out/models/bag-end.glb`, packed to `kits/shire/bag-end.glb`; the script is its source.
- `bywater.py`: the Shire kit's Bywater tile (#24): Bag End's own round door at the head of the lane, the lane east past a brook and its stone bridge to the Green Dragon (timbered under thatch, a painted sign, a hitching rail and a trough in the yard, the road from the village round its west corner; the ponies are not the kit's: below), the Water spread into Bywater Pool with the mill and its wheel, the village green, the ploughed field. Writes `out/models/green-dragon.glb`, packed to `kits/shire/green-dragon.glb`.
- `trollshaws.py`: the Trollshaws tile (#46): the road through a wood of oaks and beeches, the trolls' clearing with its great fire, the spit and the cask and the heap of sacks, the stumps they sit on, the fallen trunk Bilbo creeps behind, and the rock face at the back with the heavy door of their cave. Built for the dark: the fire is the only light in it. Writes `out/models/trolls-camp.glb`, packed to `kits/trollshaws/trolls-camp.glb`.
- `goblin_town.py`: the Goblin-town tile (#270): a cut-away of the mountain. The rock is part of `terrain` (the hollows are the floor, everywhere else the height climbs: a curb at the camera's corner, a wall at the back), so nobody can stand in it. Three places in it: the cave on the pass at the south-east (the company's shelter, dry and empty, closed but for its mouth and a narrow gap in its back wall that opens onto the gallery: `sink-crack` is the plug filling it, which a staging takes out and puts back), the gallery down to the Great Goblin's cavern at the north-west (three fires in stone bowls, each flame the part `burn-fire-a/b/c` with an `fx-fire-*` marker parented under it, his flat stone seat on a dais, `SEAT_TOP`), and a tunnel round the north. `cover-cavern` and `cover-cave` are slabs of rock a staging lifts (`reveal`), painted meshes so each is one draw call; the staging of *Captured in Goblin-town* keeps both lifted. The staging's own `x`/`z` points are read at build time and nothing is built on them. There is no plain `fx-fire` hearth marker: the only fire light follows the burning parts, so it is out when they are. `fx-lamp-*` are the torches. Writes `out/models/goblin-town.glb`, packed to `kits/goblin-town/goblin-town.glb`. The place's grade is `underground` (`src/scene/grade.ts`).
- `gollums_lake.py`: Gollum's lake tile (#271): a cut-away of the cavern with the black lake at the south-west (bed `terrain`, water a flat `walk` sheet at `WATER`, so a figure or a boat on it stands on the water and a boat's keyframe `y` is -0.05), the islet of slimy rock in the middle of the lake (water all round it; the script warns if it ever joins the shore), the wet shore, the passage rising to the back door at the north-east corner (`sink-daylight`, a pale patch of its floor the staging shows for the last passage), the end of the tunnel, stalagmites. His boat is a second model of him that vanishes with him, so the kit moors one at each end of the crossing: `sink-boat-islet` and `sink-boat-landing`, painted parts (one draw call each) shaped as `gollum-boat.glb`'s hull, at a position and heading that `BOAT_*` in the script says and the staging follows (hide in the instant `becomes` swaps the boat in, show it in the instant it swaps out; the hull is nearly the same both ways round, so a boat that was entered by a different way than it was left by still lines up; each lies with its bow at the land, so he steps from the islet's rim or the shore straight into the hull and nobody has to walk on the water, #289). Writes `out/models/gollums-lake.glb`, packed to `kits/gollums-lake/gollums-lake.glb`. The place's grade is `underground`.
- `elvenking.py`: the Elvenking's halls tile (#275; ch. 8-9), for `prisoners-of-the-elvenking` and `barrels-out-of-bond`: a cut-away of the cave-halls, the rock part of `terrain` (the hollows are the floor and the ground climbs everywhere else, low at the camera's corner and tall at the back). The pillared hall at the north-west with the throne on its dais (`walk`, so the king stands on its top with no `y`; `SEAT_TOP`), a rug, the great door (`door-great`, the west leaf of a pair, hinged and swinging inward; the east leaf stands open against its jamb), and the passage east to the cells (twelve, six a side, and Thorin's deeper behind a heavier door); the cellar south of them with the table, casks, racks, an open trapdoor over the pool and the water-gate (an arch with a raised portcullis) onto the river, with the stone bridge and the far bank to the south-west. The river, the channel and the pool are one flat `walk` sheet at `WATER`, as in the lake kit, so a barrel floats on it. Three lids the staging lifts (`cover-hall`, `cover-cells`, `cover-cellar`, painted slabs, one draw call each); three braziers `burn-brazier-a/b/c`, each flame with an `fx-fire-brazier-*` marker parented under it, there as built and lit by the staging at 1; `sink-keys`, the ring of keys hanging on the belt the captain of the guard has hung over his chair at the table's east end, a painted part the *Barrels* staging takes at the sleep (ch. 9: "from the captain's belt"). `fx-lamp-*` are the torches and the lanterns on iron lamp-posts in the cellar; their flames are `glow-fire` (lit by the hearth). Walls on the camera's side are curbs (`CURB`, 0.4), the tall ones are behind; `tests/elvenkingHalls.test.ts` casts sight lines to the camera from every cell and the cellar floor. The staging's own `x`/`z` points are read at build time so no prop stands on them. Writes `out/models/elvenking.glb`, packed to `kits/elvenking-halls/elvenkings-halls.glb`. Thorin's door leaf is 1.1 high, as his cell's posts and bar are (#293). The cell doors are shut leaves, each a painted part that starts shown (`sink-door-n0..n5`, `sink-door-s0..s5`, `sink-door-thorin`): *Prisoners* keys each hidden until its dwarf is in (two keys at one `t`), *Barrels Out of Bond* (#294) starts from them shut and keys them away. The row of hall pillars nearer the camera is pier-high (`PIER_H`), so the king's audience is seen over it (`tests/elvenkingHalls.test.ts` holds the audience and the king in sight). The place's grade is `underground`.
- `beorn.py`: Beorn's house tile (#48): the long low hall of oak logs under thatch, its two wings running south to make three sides of a courtyard, the wide porch, and inside it the long table, the benches and two stools (a place for each of fifteen), Beorn's seat at the head, the hearth in the middle of the floor under its smoke-hole and the straw pallets round the table and the hearth where the company sleeps (`BEDS`, and Gandalf's longer one, `LONG_BED`, which the staging of *Guests of Beorn* follows). In the court: his log and a bench by the west wing, the chopping block, and his axe standing by it (`sink-axe`, hidden until a staging shows it). Winter is two parts, `sink-snow` on the ground, hedge, hives and oaks and `sink-roofsnow` on the roofs: **every staging on this kit keys all three**, since a part nobody names is there as built (#286). The flower beds and the bees' clover are `sink-flowers`: a staging that shows the snow hides them for as long as it lies, or they bloom through it. They are exported as one painted mesh (`painted_part`): the site leaves a `sink-*` part as exported, so each colour would be a draw call of its own. Outside: the high thorn hedge with its wide gate, the lane of flowers in from it, the bee-pastures of hives and clover on the east, the ponies' paddock on the west, and oaks round the whole holding. Two covers, `cover-roof` and `cover-front`, so the staging can open the hall to the camera. Writes `out/models/beorns-house.glb`, packed to `kits/beorn/beorns-house.glb`.
- `rivendell.py`: the Rivendell tile (#46): the Last Homely House on its paved shelf — stone below, timber and plaster above, a steep shingled hall with a lower wing and a lanterned veranda — the lawn open to the south with its paved way, carved map stand, bench and brazier, a carved rail along the edge where the ground breaks into the Bruinen's gorge, two falls down the valley wall beyond the water, and a slender bridge across. Built for evening and night: the windows, the lanterns and the brazier are its own light. Writes `out/models/rivendell.glb`, packed to `kits/rivendell/last-homely-house.glb`.
- `bree.py`: the Prancing Pony's tile (#269, #287): a stone inn on the Great East Road with its front straight on the Road, under a shingled roof, a few broad steps up to its door and, east of the door, a wide arch through a gatehouse into the flagged court behind (a lamp over the arch, the pony sign hung out over the Road from the gatehouse's east side, the stable as the court's east wing), and inside the common room — a hearth in the north wall (`fx-fire`, `fx-fire-reach` at the far corner), a table apart by it with an armless high chair at its west end (seat 0.44, so a figure can come to it from the side) and a stool at its east (seat 0.36), a bar with casks, a second table and a settle. Two covers: `cover-roof` (the upper storey, ceiling beams, roof and the chimneys over the wall, and the gatehouse's storey and roof) and `cover-front` (the front and east walls of the ground floor, the arch's faces and the door's leaf), so the staging opens the room like a doll's house; the back and west walls stay. A hedge across the Road, a well and a cart in the court, and the Road along the front (`walk`: road earth, flags, the door's steps). Writes `out/models/prancing-pony.glb`, packed to `kits/bree/prancing-pony.glb`.
- `forest_gate.py`: the forest gate of Mirkwood (#273): the meadow at the forest's edge seen from the south-east, with the great arch of two leaning trees (ivy, lichen, roots) on the diagonal at the far corner, the path (`walk`) from the near corner into the gloom, a wall of tall dark trees closing the far corner and the north and west rims, the halt's trampled ground, and two parts the staging shows: `sink-packs` (the heap of packs and skins, from the unloading) and `sink-watcher` (Beorn's dark shape on the north rim). It reads the staging's own points and keeps trees off them. Writes `out/models/forest-gate.glb`, packed to `kits/mirkwood/forest-gate.glb`. The place's grade is `mirkwood`.
- `mirkwood.py`: deep Mirkwood, the spiders' glade (#274): a dark wood seen from the south-east (black trunks thick to the north-west and thin towards the camera, every crown inside the tile), the elf-path (`walk`), the round clearing of the feast on the north-west where the elves' board and benches are **one painted part `sink-feast`** and each of the three fires is a flames-only `burn-fire-<a|b|c>` part with its `fx-fire-<k>` marker under it (as in Goblin-town; no plain `fx-fire` hearth, whose light would stay on over an empty clearing), two limbs over it with twelve `fx-hang-<n>` empties at least 0.7 apart (the script asserts it, a test holds it) and a silk roof above each, more webs of thin silk rods between trunks, and a level patch of dry leaves in the north-east for the spiders. `blender --background --python scripts/models/blender/mirkwood.py -- --blend out/models/mirkwood.blend`, then `npm run model:pack -- out/models/mirkwood.glb kits/mirkwood/mirkwood.glb`. Trunks and webs are kept off every point the staging stands anybody and every lane between consecutive keyframes (read from the event's `staging.yaml`, interpolated every 0.4 units; #292). Bilbo's tree stands off the path at (2.9, 0.3). The crowns of trees that would stand over a figure from the second half of the dark on are one painted part `cover-canopy`, which the staging lifts away (`reveal`, as a roof); the crowns that stay are the painted part `crowns`.
- `fir_glade.py`: the glade of fir-trees on the Misty Mountains' slope (#272): ground climbing to the west and north-west into a level glade, a trodden way (`walk`), a ring of eight firs that burn (`burn-firs-<n>`: **one painted mesh** a tree, its flames one `glow-fire` object under it, `fx-fire-firs-<n>` under that, so two draw calls a tree; flames grow from the foot of their parent, so one tree is one part), the heaps of wood at their feet (`sink-wood`), a shelf of rock at the north-east for the eagles, rim firs, boulders and cones. It reads the staging's own points and keeps the ring clear of them. Writes `out/models/fir-glade.glb`, packed to `kits/eyrie/fir-glade.glb`. The place's grade is `mountain`.
- `ponies.py`: the company's ponies (#283), one body in three coats (bay, grey, dun) on twelve bones, with `idle` and `walk` clips; `saddle` in a staging is 0.72 of its height. `blender --background --python scripts/models/blender/ponies.py -- --out <dir> --blend assets/props/pony/pony.blend`, then pack each to `props/pony/pony-<coat>.glb`. A staging uses them as `beasts` (content/README.md).
- `turnaround.py`: review renders of a `.blend` (front, three-quarter, side, back, the diorama's angle, and any `clip:frame`); `--views=idle` takes the five views in a clip's first frame instead of at rest, and `--room=1.5` widens every view for a clip that lifts something above the head.

```sh
blender --background --python scripts/models/blender/bilbo.py
npm run model:pack -- out/models/bilbo.glb characters/bilbo/bilbo.glb
blender --background assets/characters/bilbo/bilbo.blend --python scripts/models/blender/turnaround.py -- /tmp/bilbo walk:5 hide:15
```

## Blender export settings

*File → Export → glTF 2.0 (.glb/.gltf)* (names as in Blender 4.x; older versions group them slightly differently). Save them as an operator preset ("Ardatir") so every export matches.

| Section | Setting | Value |
|---|---|---|
| Format | Format | **glTF Binary (.glb)** |
| Include | Limit to | **Selected Objects** (or *Active Collection*): one asset per file, no cameras or lights |
| Include | Custom Properties | off |
| Transform | +Y Up | **on** (glTF is Y-up; Blender converts from Z-up) |
| Data → Mesh | Apply Modifiers | **on** |
| Data → Mesh | UVs, Normals | on; Vertex Colors on if the materials use them |
| Data → Mesh | Tangents | off |
| Data → Material | Materials | Export; Images: *Automatic* (or *None* for flat colours) |
| Data → Shape Keys | | only if the model uses them |
| Data → Armature | Use Rest Position | on; *Export Deformation Bones Only* on |
| Data → Skinning | | on, *Include All Bone Influences* off (4 per vertex) |
| Data → Compression | Draco | **off** (the site decodes meshopt, not Draco; `model:pack` compresses) |
| Animation | Mode | **Actions** |
| Animation | Export all Armature Actions | on (every clip, not only the active one) |
| Animation | Sampling | on, rate 1 |
| Animation | Optimize Animation Size | on |

Before exporting:

- **Apply transforms** on every object (*Object → Apply → All Transforms*), so rotation 0, scale 1. The armature too, before skinning.
- **One scene per asset**, one root (the armature for a character, or an empty).
- **Flat shading** for the faceted look: *Shade Flat* (or split normals via *Auto Smooth* at a low angle for hard edges).

## Conventions

- **Size**: model at real height in metres (Bilbo about 1.05 m, Gandalf about 1.75 m). The site scales every character to the same unit height and multiplies by `Character.scale` in content, so `scale` stays the single source of relative heights; real sizes just keep Blender sane.
- **Origin** between the feet, on the ground (z = 0 in Blender). The site puts the lowest point of the model on the terrain.
- **Facing**: the character looks toward **−Y in Blender** (towards you in *Front* view, Numpad 1). With *+Y Up* that becomes glTF's +Z, which is "forward" in the diorama.
- **Materials**: flat colours (base colour, roughness) wherever possible; one small shared texture atlas at most. No transparency unless needed (hair cards are not the look).
- **Clips** (one action each, looping): `idle`, `walk`, `run`, `fly`, `talk`, `hide`, `fight`, `sit`, `play` (an instrument, seated), named exactly so (and `sleep` and `lie`, which the dwarf, wizard and hobbit rigs have, and Beorn on the tall-folk rig, and the goblin rig has `lie`; without them the site lays the idle figure down). The diorama plays the clip for the pose sampled at `t` in the event's `staging.yaml` (`action:` of the keyframes; a figure moving between keyframes walks, runs or flies). A missing clip falls back: `run` → `walk` → `idle`; `fly`, `talk`, `hide`, `fight`, `sit` → `idle`; `play` → `sit` → `idle`; `sleep` and `lie` → `idle`, held still. A `sleep` clip (curled on the right side, a loop of one breath, 2 s, played by the event's clock) or a `lie` clip (flat on the back, one pose, held on its first frame) is shown as exported, so it must lie the way the site would have laid the figure: the **head behind** (glTF −Z, +Y in Blender), the **middle of the body over the origin**, and what touches the bed **at the origin's height**. The site turns the figure so the head ends up away from a sleeper's `look`, and toward it for one laid out; for one that falls forward (it already faced the look) it rolls the whole clip round as it fades in. While a clip fades in or out the site also carries the hips round the feet and keeps the figure's lowest point on what it lies on (`sleep.ts`, `lowest.ts`), which needs a bone named `hips` at the root; the clip itself needs no motion down or up. A figure that hides, sits or plays without a clip that gets it down is lowered by the diorama. With no clips at all, the figure keeps the placeholder's motion (bobbing on the move, a creep in `hide` included, but not in the air or carried; crouching to hide, sit or play). The build warns about any other clip name; more clips (gesture) can be added here when staging gets a way to ask for them.
- **Walk and run cycles** loop seamlessly (first and last frame match) and stay in place (no root motion): the site moves the figure along its track. Make them at a natural pace: a walk covering about 0.8 of the figure's height per second, a run about 2 (`GAIT_PACE` in `src/scene/modelClips.ts`). A figure moving faster or slower on its track plays the cycle faster or slower to match, between half and two and a half times the clip's pace, so feet keep up with the ground.
- **Playback** (#22): when an action changes, the old clip fades into the new one over a quarter of a second of event time (`FADE_SECONDS`, `actionMix` in `src/timeline.ts`); a figure turns to face each new direction of travel over about a third of a second, the short way round, and keeps facing it while it stands (`headingAt`). All of it is worked out from the keyframes and `t` alone, so a scrub or a deep link lands on the same pose and heading. The selection ring stays under the model, and a selected (followed) character is kept in view: when they walk toward the edge, the camera glides after them.

## Draw calls

A model is drawn once for each material it uses, and again into the shadow map. The exports keep one material per colour (it is what the Blender scripts write, and what a change of palette edits); the site joins them when it loads a model (`src/scene/bake.ts`, #188): the parts of one node that share a **finish** (everything about the material but its colour: roughness, metalness, sides, emission) become one mesh with the colour on its corners. So, when making a model:

- A **colour** costs nothing. A new **finish** costs a draw call (two with shadows) in every figure or node that uses it: reuse the roughness and metalness already there (most things are 0.85 and 0).
- A figure that shares a scene with many is two finishes: **cloth** (0.85 and 0, `lp.material`'s default) and one **metal** (`lp.METAL` in `lowpoly.py`, 0.35 and 0.7). Each of the thirteen dwarves is, with the instrument in it, so two calls (#356). What is held only in a variant (a sword, a map, a burning branch) still has finishes of its own.
- A new **node** costs its own draw calls. Join the static pieces of a kit into few objects, as the scripts do.
- Left as exported, because the site drives them by name: `glow-*` materials, `cover-*`, `burn-*`, `sink-*`, `terrain` and `walk` nodes, and a mesh itself named `terrain`, `walk`, `cover-*`, `burn-*`, `sink-*`, `door*` or `fx-*` (an object of one material comes out as such a mesh); also anything textured or see-through.

What a frame may cost is in [`ART.md`](ART.md), "Budgets"; check an event with `npm run perf -- --only <event>`.

## Seats

A seated figure (`sit`, `play`) is put on a bench or chair with the keyframe's `y` ([`DESIGN.md`](DESIGN.md) §9.2): the keyframe's `x`, `z` are the seat, and the feet go on the ground a thigh's length in front. `y` = **seat height − seated hip height**, where the seated hip height is the underside of the hips and thighs (what touches the seat, not the joint), not the figure's origin. It is `SIT_HIP` in `src/scene/seats.ts`, a fraction of the figure's height per body type (a troll's is in `troll_rig.py`), and `sitY(seat, body, scale)` there does the sum:

| Figure | Seated hip height, tile units | On a seat 0.22 high (Bag End's chairs) |
|---|---|---|
| Bilbo (scale 1) | 0.16 | `y: 0.06` |
| a dwarf (scale 1.24 to 1.32) | 0.20 to 0.22 | `y: 0.00` to `0.02` |
| Gandalf (scale 1.7) | 0.35 | `y: -0.01` on a bench 0.34 high |
| Beorn (scale 2.2) | 0.45 | `y: 0.15` on his own seat, 0.6 high |
| Gollum (scale 0.95) | 0.16 | `y: 0.06` |
| the Great Goblin (scale 1.6) | 0.22 | `y: 0.08` on a stone 0.3 high |

The rigs make that height (`SIT_HIP`: in metres in `hobbit_rig.py`, `dwarf_rig.py`, `tallfolk_rig.py`, `wizard_rig.py` and `gollum_rig.py`, a fraction in `troll_rig.py` and `goblin_rig.py`), and `tests/seats.test.ts` measures the packed models against the site's number, so change both together. Hobbits, dwarves, the trolls, Gandalf, Beorn, Gollum and the Great Goblin have the clip. Gandalf's robe and cloak fall past the seat as cloth does, so his test measures the hip joint (a thigh above the seat) and what is above his waist.

## Riders

The Lord of the Eagles has a back to ride (#265; the planner's brief for the rescue puts a rider on it). While `fly` plays, the top of his back between the wing roots is level, nearly a metre across and **0.71 of his height at rest above his own origin** (`SADDLE` in `scripts/models/blender/eagles.py`, held to ±0.04 all through the stroke by `tests/eagles.test.ts`; it moves only a few centimetres with the wingbeat). A rider is `sit` at both ends of every move, so a carried rider stays on the carrier's line (DESIGN §9.2, "In the air"), and their keyframe's `y` is the eagle's own `y` plus `SADDLE × 0.82 × 2.4` (his height in tile units, 1.40) less the rider's seated hip height (`SIT_HIP[body] × 0.82 × scale`, as for any seat): a dwarf of scale 1.3 sits at `y` = the eagle's + 1.19. Only his own track can carry a rider `sit` to `sit` (Gandalf, in the rescue); the other twelve eagles of that scene are `beasts` with this model at `scale: 1.5` (back 1.01 above the origin, `saddle: 1.01`), whose rider's way is written from the beast's (DESIGN §9.2, "A beast may fly"). Riders get on and off while he is flying or hovering, never while he is perched, where his back is steep: as `fly` fades in he rises about 0.4 m (0.3 tile units; `FLY_RISE`), so a rider's keyframe waits until the clip has taken over (a moment after the eagle's own `fly` keyframe) and leaves a moment before it ends.

## Barrels

For #294 and #295 (`barrels-out-of-bond`, `welcome-at-lake-town`). A dwarf's track takes `props/barrel/barrel.glb` as its model (`becomes`), so the barrel is as tall as the dwarf (0.82 × `scale` tile units: Thorin's 1.07, Bombur's 1.02) and its girth is 0.62 of that.

- **Where it floats.** The model's origin is the water's surface. Stage the barrel at the height of the kit's water sheet (the `walk` layer), `y` = 0 on it: `walk` lays it on its side, brings its axis to a tenth of its radius above that surface, so more than half of it is under the sheet and it rides low. Do not lift it: a barrel at the sheet's height already floats. `idle` stands it upright with its foot at the origin, for the cellar floor, the quay or the bank, not for water; `sit` is its rest afloat.
- **Spinning.** `walk` plays while the barrel moves (the cycle follows the ground covered) and rolls it on its axis and turns it, so a slow barrel still turns. At rest in the water the barrel is `sit`: it floats on its side at the same level, rocking a little, never standing up out of it. `idle` is upright, for the cellar floor, the quay or the bank, so a barrel that stops in the river is `sit`, not `idle`.
- **Its top holds still.** In `walk` the highest point of the barrel's side is `SADDLE` = 0.341 of its height above the water, within ±0.03 (`tests/barrels.test.ts`). A rider is carried by keyframes only, so the rider's `y` = `SADDLE` × 0.82 × the dwarf's `scale` less the seat: `sitY(top, 'hobbit', 1)` (0.20 on Thorin's barrel, 0.18 on Bombur's).
- **Bilbo rides, he is not in it.** In ch. 9 he gets on top of one of the packed barrels and rides it astride. Stage him as a rider of a dwarf's barrel: his track is `becomes` `characters/bilbo/bilbo-astride.glb`, `sit` at both ends of every move, his keyframes copying that dwarf's (as Bilbo copies Dori's in Goblin-town), at the barrel's x and z and the `y` above. Getting on is a cut, as mounting a pony is. `crowding` leaves such a rider alone: a `sit` figure on another's own spot (within 0.05) and above it is carried, not crowded, **provided the carrier is itself `walk` (drifting) or `sit` (at rest)**; seated over one who stands, talks, lies or sleeps he is in him, and the build says so (`tests/barrels.test.ts`, "the rider recipe"). A rider cannot walk onto a barrel that is moving, since walking up to it is a brush; he crouches `sit` clear of it and is carried onto it in one sample of the check (`t = k/4000` to `(k+1)/4000`, `becomes` `bilbo-astride.glb` at the first), as in `barrels-out-of-bond`. Keep Bilbo `sit` at stops too, where his barrel is `sit`. Nothing of the barrel is his, so the Ring's veil (`unseen`, #251) fades only him.

## Budgets

Bytes on disk after `npm run model:pack`, per file, set in one place (`MODEL_BUDGETS` in `scripts/content/models.ts`):

| Type (`assets/<type>/`) | Budget | What it covers |
|---|---|---|
| `characters` | **300 kB** | one rigged character with its clips |
| `kits` | **800 kB** | one kit file of reusable pieces for a place |
| `props` | **100 kB** | one small thing |

The build rejects a model over its budget. Most of a character's size is its clips: keep them short (1–2 s loops) and the bone count modest. If an asset really needs more, raise its type's budget in that one file, with a comment saying why.

## Linking from content

A character's usual model, in `content/characters/<id>.yaml`:

```yaml
model: characters/bilbo/bilbo.glb    # a path under assets/
```

An event's own model for a character, in that event's `staging.yaml` (young Sméagol and Gollum are one character with two models; Bilbo in a barrel):

```yaml
tracks:
  - characterId: bilbo
    model: characters/bilbo/bilbo-travel.glb
    keyframes: [...]
```

Without either, the character is drawn as the placeholder figure; `model: placeholder` on a track asks for it where the character's usual model would be wrong in that scene and the right one isn't made yet (Beorn the man in the battle, where he comes as a bear). An `animated` event can't keep one. A track may also name a second model the character turns into partway through the event — `becomes: { t: 0.88, model: characters/william/william-stone.glb }` — and from that `t` the second one stands in the first one's place. Both are loaded up front and hang on the same figure, so the change costs nothing at the moment it happens, and it is a function of `t` like everything else: scrubbing back shows the first model again. `becomes` may also be a list, `[{ t, model? }, …]`, with rising `t`, where an entry without `model` returns to the usual one: a dwarf wrapped in silk and cut free, or in a barrel and out of it. What a figure carries or rides in (a barrel, a boat) is such a variant of its model, not a prop with a track of its own.

An event's place, in its `staging.yaml`: `set: kits/shire/bag-end.glb` puts the whole tile from the kit in place of the generic one (and `light:` keys say how its light changes, `content/README.md`). A set is in the site's own units (a hobbit is 0.82 tall, the tile runs from -7 to 7), Y up, origin at the tile's centre, and names what the site drives (`src/scene/sets.ts`):

| Name | What the site does with it |
|---|---|
| `terrain` (a mesh, or the node the packer leaves over it) | the ground characters stand on: it and all under it gives their height; nothing else is raycast, and it casts no shadow |
| `walk` (the same) | what is walked on over the terrain (lanes, mud, paving, doorsteps): ground too, the higher of the two counting. In the Blender scripts, build it with `into(walk_parts)` (`kit.py`). It is not baked, so each of its colours is a draw call |
| `glow-*` (materials) | emissive, lit with the light's `lamps` (windows, lamps); `glow-fire*` follows `hearth`, always glows a little and flickers |
| `burn-*` (objects) | charred as `kit` says (`content/README.md`); under one, `glow-fire*` is the fire itself and its `fx-*` markers burn with it (below) |
| `sink-*` (objects) | goes down by its own height, leaning, and fades, as `kit` says |
| `door*` (objects) | hinged at their origin, the leaf along +x; swing inward while a character is near |
| `fx-lamp-*`, `fx-fire` (empties) | warm point lights at dusk (`lamps`); the hearth's flickers and follows `hearth` |
| `fx-fire-reach` (empty) | the farthest corner of the fire's own room: the hearth light never reaches further than its distance from `fx-fire`, so it doesn't shine through the walls into the next room (`fireAt`'s `room`) |
| `fx-smoke*`, `fx-spray*`, `fx-fireflies-*` (empties) | chimney smoke, spray where water falls, fireflies at dusk |

Every name but `fx-fire` is matched by its prefix, so a tile may have as many chimneys, falls and
firefly corners as it likes (`fx-smoke-inn`, `fx-spray-wheel`); outside a burning part `fx-fire`
is matched exactly, so there is one flickering hearth light per set, and `fx-fire-reach` is the
one marker that says how far it goes.

### Parts that burn and sink

An object called `burn-<name>` or `sink-<name>` (lowercase letters, digits and hyphens; a
Blender duplicate's `.001` makes it a name no staging can write) is a part that `kit:` can drive
([`DESIGN.md`](DESIGN.md) §9.7). Everything parented to it goes with it, its empties included.

- **Flames** are objects under the part whose material is `glow-fire*`, with an emissive colour.
  They are not there until the part burns, and grow from the bottom of their object: model each
  cluster of flames as its own object, standing where it should rise from. A window that should
  only glow is a `glow-*` that is not `glow-fire*`.
- **A house that is also shown as a ruin** keeps its flames, `fx-fire*` and `fx-smoke*` in a `burn-` part
  of their own, *beside* it (`burn-hall-fire` next to `burn-hall`, not under it): the fire burns while
  both are named, and the ruin names only the house. A part under a burning part burns with it.
- **`fx-fire*` empties** under a `burn-` part say where it burns from. The set's one fire light
  stands among them; a burning part without one is lit only by its flames' glow.
- **`fx-smoke*`** under a `burn-` part smokes as much as it burns, so it is not a chimney that
  smokes before the fire. **`fx-lamp-*`** go out as their part burns or sinks.
- **A `sink-` part** goes straight down about its foot, so its object should be everything that
  founders together and nothing that stays (not the water, not the piles that remain).
- **Never `terrain` or `walk`**: a part is not stood on.
- **Cost**: a part is drawn a call per material, twice with shadows, and its smoke a call a puff
  (up to nine puffs a marker on `high`). Give a part few colours, or one painted material, and a
  kit few smoke markers; check with `npm run perf -- --only <event>`.
- A part and a `cover-*` may be nested either way: a roof can be lifted in one event and burn in
  another.

## What the build checks

`npm run content` (and `dev`, `build`) checks every `model:`:

- a `.glb` path under `assets/`, lowercase, of a known type (`characters/` for characters and tracks);
- the file exists (**error** otherwise);
- it is within its type's budget (**error**);
- it is a binary glTF 2.0 file, without Draco or KTX2 textures, which the site can't decode (**error**);
- it is meshopt-compressed, has one scene, and its clips are ones the diorama plays (**warnings**).

It copies each model once into `public/data/models/`, and warns about any `.blend` in `assets/` over 20 MB.

## How the site plays it

- `src/scene/models.ts` (its own chunk, loaded only when an event has a model): `GLTFLoader` with the meshopt decoder, one load per URL shared by every figure, a clone per figure (skeletons too), scaled to `0.82 × Character.scale` units, the height of the placeholder.
- `src/scene/dioramaStage.ts` draws the placeholder at once and swaps in the model when it arrives; if it fails to load, the placeholder stays (with a console warning).
- Clips are driven by an `AnimationMixer` whose weights and times are **set** from `t` each frame (`clipLayers` in `src/scene/modelClips.ts`: the event's seconds at `t`, or for walk and run the ground-paced `strideSeconds`, wrapped to the clip; two layers during a cross-fade), never advanced by the wall clock, so scrubbing and deep links show exactly the same frame.

## The test model

`tests/fixtures/valid/assets/characters/test-figure/test-figure.glb` is a tiny cloaked figure with `idle`, `walk` and `talk` clips, made in code by `node scripts/models/make-test-model.ts` (three.js's `GLTFExporter`, then the same packing as `model:pack`). Only the test fixture uses it (the fixture's Gandalf): it tests the loader, the budget and the missing-model errors end to end (`tests/build.test.ts`, `tests/models.test.ts`). Never link it from real content. To see it in a browser:

```sh
ARDATIR_CONTENT=tests/fixtures/valid/content npx vite build --outDir /tmp/fixture-site --emptyOutDir
npx vite preview --outDir /tmp/fixture-site       # then #/event/the-party?t=0.2
npm run content                                    # put the real content back in public/data/
```
