# Deep Time: build specification

**How to use this file:** put it in the root of an empty repo and tell Claude Code: "Read deep-time-spec.md in full. Build Phase 1 only, then stop and summarise." Continue one phase at a time.

## Instructions to the implementer

- Build only the phase you are asked for. Stop at the end of each phase, list what was done, and list what I should check by hand.
- Numbers marked **[tested]** come from a headless prototype of the site generator run on 2,000 seeds per difficulty. Implement them exactly before changing anything. Numbers marked **[start]** are untested first guesses to tune.
- Test generation and deduction logic with headless Node scripts. Do not run repeated in-browser visual testing loops; I do visual and device testing myself.
- If the `responsive-webapp` skill is available, follow it.
- No placeholder code. If something is simplified or left out, say so.
- If this spec contradicts itself or proves unworkable, say so and propose a fix. Do not silently work around it.

---

## 1. The game

**Pitch:** Every cliff is a crime scene millions of years old. Dig carefully, read the rocks, and work out what happened here before your field season runs out.

**Core loop**
1. **Survey** a seeded cliff face and choose where to dig.
2. **Excavate** fossils by hand. Fast tools save hours but break bones.
3. **Deduce** the age and environment of each layer, and the order of events.
4. **Publish** your findings, see the truth, and add specimens to your museum.

**What makes it work:** the hours are shared. Every hour spent cleaning a beautiful skull is an hour not spent dating the layer it came from.

**What makes it hard to put down**
- Touch: brushing rock away from a fossil has to feel good by itself.
- Mystery: something is always half exposed.
- Certainty: the "it must be Permian" moment, reached by real reasoning.
- Collection: a museum that fills over time.

**Session:** one site takes 10 to 15 minutes and can be saved at any point. There is no real-time clock; hours are only spent by actions.

**What it teaches:** superposition, cross-cutting relationships, index fossils, radiometric dating, reading past environments from rock, unconformities, mass extinctions, and the difference between evidence and guesswork.

---

## 2. Technical constraints

- Vanilla HTML, CSS and JavaScript (ES modules). No build step, framework, backend, external assets, fonts or CDN.
- Deploys to GitHub Pages from the repo root. All paths relative, so it works under `/repo-name/`.
- ES modules need a local server (`python3 -m http.server`); note this in the README.
- Touch and mouse only, through Pointer Events. No keyboard-only or hover-only feature. Buttons are real `<button>` elements and must still work with keyboard focus.
- Target devices: Galaxy S25 Ultra (portrait first), iPad mini (both orientations), MacBook Air.
- Generation is deterministic from the seed. No `Math.random()` in `gen/` or `logic/`. Use separate mulberry32 streams for strata, fossils, damage detail and visuals.
- Share a site with `?seed=&d=` (`d` = easy, normal or hard). The seed must never reveal the answer in the interface.

```
index.html
css/style.css
js/main.js              boot, state machine
js/config.js            every tunable number in this spec
js/rng.js
js/data/periods.js
js/data/fossils.js
js/data/rocks.js
js/gen/site.js          layers, ages, evidence, structure
js/gen/fossilArt.js     procedural skeletons, shells and leaves
js/logic/solver.js      constraint solver, shared by generator and tests
js/logic/scoring.js
js/ui/                  survey, prep, notebook, publish, museum, tutorial
js/storage.js
js/audio.js
tests/gen.test.mjs      headless, run with node
```

---

## 3. Real data

Use real periods and real fossil groups. Individual species and specimens are invented and must be labelled as such.

### 3.1 Periods (millions of years ago)
From the ICS International Chronostratigraphic Chart (2024/12). Re-check https://stratigraphy.org before release.

| Period | Start | End |
|---|---|---|
| Cambrian | 538.8 | 486.85 |
| Ordovician | 486.85 | 443.1 |
| Silurian | 443.1 | 419.62 |
| Devonian | 419.62 | 358.86 |
| Carboniferous | 358.86 | 298.9 |
| Permian | 298.9 | 251.9 |
| Triassic | 251.9 | 201.4 |
| Jurassic | 201.4 | 143.1 |
| Cretaceous | 143.1 | 66.0 |
| Paleogene | 66.0 | 23.04 |
| Neogene | 23.04 | 2.58 |
| Quaternary | 2.58 | 0 |

### 3.2 Fossil groups
These ranges are **rounded for play** and written from general knowledge, not taken from one source. Before release, check each against the Paleobiology Database or a textbook, and rerun the generator tests if any change. In the game, call them "typical range used in this game".

| Marine group | From | To | | Land group | From | To |
|---|---|---|---|---|---|---|
| Trilobites | 521 | 252 | | Zosterophylls (early plants) | 420 | 360 |
| Graptoloids | 485 | 408 | | Archaeopteris (early trees) | 385 | 359 |
| Conodonts | 500 | 201 | | Giant scale trees | 359 | 299 |
| Eurypterids (sea scorpions) | 467 | 252 | | Early synapsids (sail-backs and kin) | 318 | 260 |
| Placoderms (armoured fish) | 438 | 359 | | Glossopteris (seed fern) | 299 | 252 |
| Rugose corals | 470 | 252 | | Dicroidium (seed fern) | 252 | 201 |
| Fusulinids | 330 | 252 | | Non-avian dinosaurs | 233 | 66 |
| Ammonoids | 410 | 66 | | Pterosaurs | 228 | 66 |
| Belemnites | 234 | 66 | | Flowering plants | 130 | 0 |
| Ichthyosaurs | 250 | 90 | | Horse family | 56 | 0 |
| Mosasaurs | 98 | 66 | | Mammoths | 5 | 0 |
| Rudist bivalves | 155 | 66 | | | | |
| Large nummulites | 57 | 28 | | | | |
| Megalodon-type sharks | 23 | 4 | | | | |

A group on the "wrong" side in reality (eurypterids lived in brackish and fresh water too, and pterosaurs often fossilised in marine rock) keeps one side for clarity. Say so on the "What we simplified" page.

### 3.3 Rocks and environments

| Rock | Environment | Other clue | Hardness 1 to 4 |
|---|---|---|---|
| Limestone | warm shallow sea | shell fragments, ripple marks | 3 |
| Dark shale | deep, still, low-oxygen water | thin laminations | 1 |
| Sandstone, large slanted beds | desert dunes | frosted round grains | 2 |
| Sandstone, small ripples | river or beach | cross-beds, mud flakes | 2 |
| Mudstone with roots | floodplain | root traces, mud cracks | 1 |
| Coal | swamp | plant matter | 1 |
| Tillite | glacier | scratched mixed stones | 4 |
| Evaporite | drying sea or lake | salt crystals | 1 |
| Volcanic ash bed | eruption | zircon crystals, can be dated | 2 |

An ash bed is a thin band *inside* a normal layer, not a layer of its own. Marine layers use limestone, shale or evaporite; land layers use the rest. The rock must allow at least two environments until a second clue is found, so the player has to look.

---

## 4. Site generator

### 4.1 Difficulty **[tested]**

| | Layers | Youngest layer age | Time span | Dateable layers |
|---|---|---|---|---|
| Easy | 4 | 1 to 331 Ma | 60 to 120 My | 3 |
| Normal | 5 to 7 | 1 to 331 Ma | 60 to 200 My | 3 |
| Hard | 6 to 8 | 1 to 331 Ma | 100 to 300 My | 3 |

### 4.2 Algorithm **[tested]**
```
repeat up to 5000 times, continuing the same PRNG stream:
  1. Pick n, the lower bound of the ages and the span. Pick n ages uniformly in
     that window; sort oldest first.
  2. Reject if the oldest is over 520 Ma, or any two neighbours are under 4 My apart.
  3. Choose 3 distinct layers to contain a dateable ash bed.
  4. Each layer is marine (60%) or land (40%).
  5. Give each layer up to 3 random fossil groups of that type whose range contains
     its age. Reject if a layer has fewer than 2 groups and no ash bed.
  6. Run the solver with all evidence. Accept only if every layer has exactly one
     possible period.
```

### 4.3 Solver **[tested]**
Each layer has a possible age window, starting at 0 to 538.8 Ma.
1. Each fossil group narrows its layer to the group's range.
2. A dated ash bed narrows it to the true age ±2%.
3. **Superposition:** going up, no layer can be older than the oldest possible age of the layer below it. Going down, no layer can be younger than the youngest possible age of the layer above it. Apply one upward and one downward pass.
4. A period is possible if the window overlaps it by more than 0.01 My at each edge.

Prototype results on 2,000 seeds each: every easy and normal site was solvable within 498 attempts. On hard, about 5% of seeds were still unsolved at 1,000 attempts (median 227), which is why the limit is 5,000. If the limit is ever reached, continue with the next sub-seed. Run generation in small chunks behind a short survey animation so the interface never freezes.

### 4.4 Fair budget
Solvable is not enough; it must also be affordable.
1. Start with all evidence. Try removing each item, most expensive first, and drop it if the site stays solvable. The rest is the **minimal evidence set**.
2. Minimal cost = 4 h per layer to open a quarry + 3 h per fossil identified + 10 h per dating.
3. **Budget = minimal cost × 1.5, at least 40 h**, rounded to whole hours. **[start]**

Prototype minimal cost, median / highest: easy 39 / 52 h, normal 46 / 70 h, hard 53 / 77 h. Show the budget in field days of 8 hours.

### 4.5 Structure
Structure changes how the cliff looks, never which layer is truly older. Add these after the ages are accepted:

| Feature | Easy | Normal | Hard | What the player learns |
|---|---|---|---|---|
| Tilted beds | no | often | often | layers were laid flat first |
| Unconformity | no | 1 | 1 to 2 | missing time |
| Fault | no | sometimes | yes | a fault is younger than what it cuts |
| Igneous dyke | no | sometimes | yes | the same rule, with baked edges |
| Overturned beds | no | no | rare | "way up" clues |

- An unconformity always goes at the largest age gap.
- With overturned beds, always include at least two visible way-up clues, such as mud cracks and graded bedding.
- The solver uses the true layer order. If the visible order is ambiguous without a clue, that clue must be visible for free in the survey.

---

## 5. Playing a site

### 5.1 Survey
- The cliff is a cross-section, 10 × 18 cells, filling the screen on a phone. Layer edges are noise-displaced, never straight grid lines.
- Free actions: zoom, tap a layer to read its visible rock features, add notes.
- **Open a quarry** in a layer: 4 h, once per layer. It reveals its fossils as partly exposed blocks and shows any ash bed. Extra non-diagnostic finds (burrows, wood, shell hash) may appear, clearly described as such.
- **Sample ash:** 10 h, gives a radiometric date.

### 5.2 Excavation (the heart of the game)
Each fossil sits in a block that opens full screen.

**Model:** a 96 × 96 grid with `rock` (depth of rock remaining, 0 to 100) and `bone` (depth at which bone begins). Dragging a tool lowers `rock` under it. If a stroke cuts below the bone surface, that cell is damaged.

| Tool | Radius (cells) | Removes per step | Bone damage | Time |
|---|---|---|---|---|
| Hammer and chisel | 7 | 22 | high | 1× |
| Air scribe | 3 | 9 | low | 2× |
| Brush | 5 | 3 | none | 2× |

All values **[start]**.
- Each stroke is sampled at even distances along its path, one step per cell travelled, so the result does not depend on frame rate or device. Rock removed is divided by the layer's hardness.
- **Time is spent by distance dragged, not by the clock.** Tune so a careful player identifies a fossil in about 3 h and fully cleans it in about 8 h, while a careless one does it in half the time with visible damage.
- Show hours used live, and give a clear warning at 5 h remaining.
- **Identification:** at 40% of diagnostic area exposed, the fossil can be identified by choosing from 4 candidates. A wrong pick costs 1 h. Damage of over 50% to the diagnostic area makes identification uncertain: the player gets two groups, of which one is right.
- **Never lock the player out:** a ruined specimen can be replaced by a second, plainer one from the same quarry for 4 h.
- The player may stop at any point. Leaving a fossil half cleaned is a valid choice.

**Feel, in priority order:** immediate response under the finger; chips and dust that follow the stroke; changing sound by tool and rock; a lighter tone as bone gets close; short vibration on bone contact where supported; soft light from the top left giving the block real depth.

Keep the cursor offset or show a small loupe on touch, so the finger never hides the working spot.

### 5.3 Radiometric dating
Sampling an ash bed opens a short interactive step:
- Show the measured lead-206 to uranium-238 ratio and the decay curve.
- The player slides along the curve until it matches the ratio, and reads the age.
- `age = ln(1 + ratio) / λ`, with a U-238 half-life of 4,468 million years (`λ = ln 2 / 4468` per My).
- The result is shown as age ±2% and enters the notebook. The slider snaps when close; it teaches and is not a precision test.
- One glossary note explains why carbon-14 cannot be used here: it only works to about 50,000 years.

### 5.4 Field notebook
The deduction screen, available at any time.
- One row per layer, in the visible order from the cliff.
- Each row holds evidence chips (fossils, dates, rock clues), a period picker, an environment picker and a confidence setting: Guess, Likely or Certain.
- A shared timeline shows each fossil's range as a bar with overlaps shaded. **The overlap is the lesson, so make it beautiful and clear.**
- The game never says that an answer is wrong here. It does flag contradictions the player has created: "You placed Jurassic above Cretaceous, but these beds are not overturned."
- On normal and hard: an ordering task, dragging event cards (layers, tilt, fault, dyke, erosion) into sequence. Accept every order that the visible evidence allows.
- **Hint:** 2 h. Points to the most useful evidence not yet collected. Never gives the answer.

### 5.5 Publish
The player can publish whenever they like, and is prompted when hours run out. Running out of hours only stops spending; notebook work stays open.

**Score out of 100 [start]**

| Part | Points |
|---|---|
| Periods correct, partial credit for a neighbouring period | 45 |
| Environments correct | 20 |
| Order of events (on easy, added to periods) | 15 |
| Specimen quality, average of best three | 20 |

Confidence adjusts each period answer: Certain gives +10% when right and −25% when wrong; Guess gives −10% when right and no penalty when wrong; Likely is neutral. Clamp the total to 0 to 100.

**Reveal:** play the site's history from the oldest layer up: sea arrives, creatures live, ash falls, land tilts, erosion cuts. About 20 seconds, can be skipped. Then show each layer with the player's answer, the truth and the evidence that proves it. For anything missed, say which find would have settled it.

---

## 6. Between sites

- **Museum:** halls by period, with the player's real specimens, their quality and visible damage. Empty plinths show what is missing. Tap one to see its invented species name, its group, where it was found and the site link.
- **Career ranks** unlock difficulty, plus cosmetic museum styles and tool skins. They never unlock stronger tools, so shared seeds stay comparable.
- **Daily site:** the UTC date is the seed, on normal difficulty. Share text shows score and emoji strata with no spoilers. No streak penalties.
- **Rare finds:** about 1 in 12 sites has an exceptional specimen, such as soft tissue, eggs or two animals together. It gives museum value only and never affects the score. **[start]**

---

## 7. Fossil art

Everything is drawn procedurally on canvas from the seed. Each group gets a generator with 4 to 6 parameters, so no two specimens are identical but the group is always recognisable.

| Family of shapes | Groups |
|---|---|
| Spirals and cones | ammonoids, belemnites, rudists, rugose corals |
| Segmented | trilobites, eurypterids |
| Small colonies and microfossils, shown magnified | graptoloids, conodonts, fusulinids, nummulites |
| Plants | zosterophylls, Archaeopteris, scale trees, Glossopteris, Dicroidium, flowering plants |
| Skeletons, one adjustable rig | early synapsids, dinosaurs, pterosaurs, ichthyosaurs, mosasaurs, horses, mammoths |
| Plates and teeth | placoderms, megalodon-type sharks |

- Each generator outputs outline, height map and a **diagnostic mask** marking the area used to identify it, such as an ammonoid's suture lines.
- For large animals the block holds one recognisable part: skull, jaw, limb, tooth or partial skeleton.
- Wrong options in identification must be plausible, and each must differ by a feature that can be seen.

---

## 8. Interface

**Art direction:** a field geologist's notebook and lamplit workshop. Warm sandstone, ochre, slate and bone on a near-black background (#0B0907, good on OLED). Rock texture made from layered noise. Hand-ruled lines and stamped labels, serif display face from system fonts. Keep it tactile and calm. Avoid cartoon-caveman styling.

**States:** `MENU → SITE_SELECT → SURVEY ⇄ EXCAVATE / DATING / NOTEBOOK → PUBLISH → REVEAL → MUSEUM`, with `PAUSED` available from play. Pause animation and audio on tab hide or blur; as there is no clock, returning can go straight back to the same screen.

**Phone portrait:** the cliff or block fills the screen. Hours remaining at the top. Tools in a bottom bar in thumb reach. The notebook is a full-height sheet.

**Tablet:** landscape shows the cliff or block on the left and the notebook permanently on the right. Portrait uses the phone layout with a wider sheet.

**Desktop (≥1100 px):** three columns: site list and tools, work area, notebook.

**Accessibility:** touch targets at least 44 × 44 px, text contrast at least 4.5:1, rock types told apart by texture and label as well as colour, `prefers-reduced-motion` respected, a left-handed layout option, safe-area insets, `100dvh` layout. Scrolling and dragging must not conflict: set `touch-action: none` on the block and cliff only.

**Audio:** Web Audio only, off until the first tap, with a mute button. Synthesised scrape, tap and brush sounds from filtered noise, plus quiet wind.

---

## 9. Learning layer

- Teach one idea per early site, by needing it: superposition, then index fossils, then dating, then environments, then unconformities, then faults and dykes.
- **Tutorial:** one hand-made site with 3 layers, under 4 minutes, can be skipped.
- **Glossary** entries unlock when first met, at most 60 words each.
- After each reveal, one "In the real world" note linked to the site, such as the end-Permian extinction.
- **"What we simplified" page.** Include at least:
  - Fossil ranges are rounded and differ between regions.
  - Species are invented, but the groups are real.
  - Real excavation and dating take months or years, and labs use several methods.
  - A real cliff rarely holds so much evidence.
  - Most living things never fossilise, so the absence of a fossil proves little.
  - Real fossil collecting may need permission; leave important finds in place and contact a museum.

---

## 10. Saving

- `localStorage`, key `deeptime.v1`, wrapped in try/catch, with a `schemaVersion`.
- Autosave after each action and on tab hide. Regenerate the site from its seed and store only changes: hours, quarries, notebook and excavation grids (run-length encoded).
- Museum specimens store seed, group, parameters and a 32 × 32 damage map, not images.
- Handle storage being full with a clear message; never lose the current site silently.
- Settings include Export and Import as a JSON file, and Reset with confirmation.

## 11. Performance targets

- Excavation responds within one frame. Update only the changed area of the grid and redraw that rectangle.
- 60 fps while digging on all three devices. At most 150 live particles.
- Cap canvas pixel ratio at 2. Stop the render loop when nothing is moving.
- Generation under 1 second on the phone for a normal site.

---

## 12. Phases

**Phase 1: The dig (go or no-go).** The excavation screen only: one ammonoid, one trilobite and one skull, three tools, damage, hours, sound and dust.
*Pass if:* cleaning a fossil is satisfying with no goal attached, on phone and with a mouse. **Stop here and wait for my decision.**

**Phase 2: Headless generator.** Data, site generator, solver, budget and scoring, with tests. No interface.

**Phase 3: One full site.** Survey, quarries, all fossil generators, dating, notebook, publish and a simple reveal, on easy.
*Pass if:* I can reach a certain answer by reasoning, and I understand why when I am wrong.

**Phase 4: Full game.** Normal and hard, geological structures, event ordering, animated reveal, museum, ranks, daily site, saving.

**Phase 5: Polish.** Tutorial, glossary, audio pass, tablet and desktop refinement, accessibility and performance passes, icon and share image, README, GitHub Pages deployment.

**Later, not in this build:** multiplayer digs, a site editor, food-web reconstruction, real-world locations. Do not add hooks or stubs for these.

## 13. Required headless tests

Run on 1,000 seeds per difficulty and report the results:
- [ ] Every accepted site has exactly one possible period per layer
- [ ] The minimal evidence set is affordable within the budget
- [ ] Every fossil's range contains the age of its layer
- [ ] No seed fails to produce a site
- [ ] The same seed always gives the same site
- [ ] Every period from Cambrian to Quaternary appears at least once across normal and hard
- [ ] A perfect answer scores 100 when specimens are perfect
- [ ] Event ordering accepts every order the evidence allows

## 14. Done means

- [ ] All headless tests pass
- [ ] Works in portrait and landscape at 360, 768 and 1440 px wide with no page scroll or clipped controls
- [ ] Reloading mid-site resumes exactly, including a half-cleaned fossil
- [ ] The same stroke costs the same hours on phone and desktop
- [ ] No external requests and no console errors
- [ ] README covers running locally, deploying, project structure, data sources and tuning through `config.js`
