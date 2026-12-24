# Deep Time

**Play it here: https://ivascaflavius.github.io/deep-time/**

Every cliff is a crime scene millions of years old. Dig carefully, read the rocks, and work out what happened before your field season runs out.

![A cleaned ammonoid beside a cliff cut by a dyke and a fault](img/share.png)

A browser game about geology for phone, tablet and desktop. It uses vanilla HTML, CSS and JavaScript with no build step, no dependencies and no network calls beyond its own files.

## How to play

1. **Survey** a cliff. Tap a bed to read its rock, and open quarries where you want to look closer.
2. **Excavate** fossils by hand. The hammer is fast but breaks bone, the air scribe is precise, and the brush is slow and safe.
3. **Deduce** the age and environment of each bed in your notebook. Fossil ranges overlap, ash beds can be dated, and older beds lie below younger ones.
4. **Publish**, watch what really happened, and add your specimens to the museum.

Only actions spend hours, so there is no clock. Every hour spent cleaning a skull is an hour not spent dating the bed it came from.

- **Three difficulties.** Normal and hard add unconformities, tilting, faults, dykes and an order-of-events task. Hard cliffs are occasionally upside down.
- **Shareable sites.** A site is fully described by its link: `?seed=K7Q2MX&d=normal`, where `d` is `easy`, `normal` or `hard`.
- **A daily site**, the same for everyone, based on the UTC date.
- **Works offline** once it has loaded, and can be installed from Settings. The menu says when there's a new version.
- **Saves itself** in the browser after every action. Use Settings to export or import a save.

## Run it locally

ES modules need a web server; opening `index.html` as a file will not work.

```sh
python3 -m http.server 8000   # then open http://localhost:8000
```

Local copies skip the offline worker, so you always see your latest edit. Add `?sw` to the address to try it.

## Tests

The tests are headless, have no dependencies, and need Node 20 or newer.

```sh
npm test                          # everything, with 1,000 seeds per difficulty
node tests/gen.test.mjs 5000      # more seeds
```

They check that every site has exactly one solution, that it is affordable, that generation is deterministic, that scoring and event ordering are fair, and that saves restore exactly. They also print simulated dig times, which helps when tuning.

## Deploy to GitHub Pages

Every push to `main` runs the tests, then publishes to GitHub Pages if they pass (`.github/workflows/pages.yml`). Once per repository, set **Settings → Pages → Source** to **GitHub Actions**.

All paths are relative, so it also works in a fork under another name. If you do fork it, update the absolute `og:` links in `index.html`.

## Project structure

```
index.html            page shell
css/style.css         all layouts: phone, tablet, desktop
js/main.js            boot and state machine
js/game.js            rules for one site in play (no DOM)
js/config.js          every tunable number
js/rng.js             seeded random streams and noise
js/storage.js         saving, import, export
js/audio.js           synthesised sound
js/data/              periods, fossil groups, rocks, glossary, notes
js/gen/site.js        layers, ages, evidence, budget
js/gen/structure.js   tilts, faults, dykes, unconformities, and the cliff as a history
js/gen/fossilArt.js   procedural drawings for all 25 fossil groups
js/logic/             constraint solver, scoring, excavation model
js/ui/                screens and rendering
js/navigation.js      the Back button, one step at a time
js/updates.js, sw.js  offline play, installing and updates
js/errors.js          what people see if something breaks
tests/                headless tests: sites and rules, Back, and what gets published
spec/                 the original build specification
```

## Tuning

Everything adjustable is in [`js/config.js`](js/config.js). Values marked `[tested]` control whether sites can be solved, so rerun the tests after changing them. Values marked `[start]` are matters of feel.

| To change | Edit |
|---|---|
| How long digging takes | `dig.hoursPerCell`, `dig.cover` |
| How each tool feels | `dig.tools` |
| How generous a season is | `hours.budgetFactor` |
| How often faults and tilts appear | `structure` |
| Points and confidence | `scoring` |
| Career ranks | `ranks` |

## Where it differs from the spec

- **Youngest bed.** Its age is drawn directly from the 1–331 Ma range. Treating that range only as a lower bound, as the algorithm in section 4.2 does, left the Quaternary out of all 2,000 normal and hard test sites.
- **Tool strength.** The "removes" values are depth per pass, not per one-cell step. Per step, a single hammer drag went straight through to bone.
- **Rock cover.** Harder rock has a thinner cover, so beds of different hardness take more similar times to clean.
- **Three-column layout.** It needs a fine pointer as well as 1,100 px, because an iPad mini in landscape is wider than that and should show two columns.

## Data sources

- **Period dates:** [International Chronostratigraphic Chart](https://stratigraphy.org/chart), International Commission on Stratigraphy, v2024/12. Checked against the [change log](https://stratigraphy.org/ICSchart/ChangeLog2012-2026.txt) up to v2026/06, which moved no period boundary.
- **Fossil ranges:** real groups, with ranges rounded for play. They are written from general knowledge and have not yet been checked against the [Paleobiology Database](https://paleobiodb.org).
- **Species and specimens:** invented.

The game lists its other simplifications under **What we simplified**.

## Licence

Copyright © 2026 Flavius Ivasca.

Deep Time is free software under the [GNU General Public License, version 3](LICENSE). You may use, study, share and change it, but anything you distribute that is based on it must stay open under the same licence.

Built with AI (Claude).
