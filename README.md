# Evidence for #410: painted parts, before and after

Before = main at 37fdab8 (committed kits). After = this PR's kits (updated for the review of PR 414: the fir glade's burning firs and Gollum's moored boats are built at their stated colours). 1280x800, quality high, the event paused at `t`, rendered under swiftshader.
`mean |diff|` is the mean absolute difference per channel over the frame (0-255); `% over 12` the share of pixels that moved by more than 12.

| scene | event | t | mean abs diff | % pixels over 12 |
|---|---|---|---|---|
| bag-end | unexpected-party | 0.5 | 0.153 | 0.008 |
| green-dragon | bilbo-runs-to-the-green-dragon | 0.5 | 0.064 | 0.007 |
| rivendell | return-to-rivendell | 0.5 | 0.106 | 0.014 |
| trollshaws | roast-mutton | 0.45 | 0.045 | 0.013 |
| beorn-summer | guests-of-beorn | 0.5 | 0.359 | 0.008 |
| beorn-yule | yule-at-beorns | 0.5 | 0.006 | 0.001 |
| bree | meeting-in-bree | 0.5 | 0.058 | 0.032 |
| goblin-town-cave | captured-in-goblin-town | 0.3 | 0.073 | 0.023 |
| goblin-town-hall | captured-in-goblin-town | 0.75 | 0.052 | 0.07 |
| gollums-lake | riddles-in-the-dark | 0.5 | 0.044 | 0.002 |
| elvenkings-halls | prisoners-of-the-elvenking | 0.5 | 0.221 | 0 |
| fir-glade-before-fire | rescued-by-the-eagles | 0.2 | 2.22 | 10.495 |
| fir-glade-fire | rescued-by-the-eagles | 0.7 | 0.759 | 0.409 |
| forest-gate | gandalf-leaves-the-company | 0.5 | 0.072 | 0.007 |
| mirkwood | spiders-of-mirkwood | 0.5 | 0.756 | 3.26 |
| mirkwood-late | spiders-of-mirkwood | 0.85 | 0.708 | 2.531 |
| gollum-boat-model | riddles-in-the-dark | 0.3505 | 0.036 | 0 |
| gollum-boat-moored | riddles-in-the-dark | 0.352 | 0.043 | 0.001 |
| fir-glade-ring | rescued-by-the-eagles | 0.3 | 2.349 | 10.931 |

Intended changes: `mirkwood` and `mirkwood-late` (the earth sides now match every tile's); `fir-glade-before-fire`, `fir-glade-ring` and `fir-glade-fire` (the eight burning firs are as green as the rim firs, no longer black); `gollum-boat-model` / `gollum-boat-moored` (t 0.3505 and 0.352, either side of a swap: the moored hull keeps the boat model's colours). Everything else is parity.

Files: `renders/<scene>-before.png`, `renders/<scene>-after.png`.

<!-- factory: {"role": "worker", "model": "claude-sonnet-5-5", "advisor": "none"} -->
