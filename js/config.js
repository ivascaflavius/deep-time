// Every tunable number in the game lives here.
// [tested] = from the spec's prototype. Rerun `npm test` after changing any.
// [start]  = first guess, safe to tune by feel. `npm test` prints the effect on dig times.

export const CONFIG = {
  generator: {
    // [tested]
    maxAttempts: 5000,
    maxSubSeeds: 50,
    minGapMy: 4,
    maxOldestMa: 520,
    marineChance: 0.6,
    datedLayers: 3,
    maxFossilsPerLayer: 3,
    dateTolerance: 0.02,
    periodEdgeMy: 0.01,
    oldestPossibleMa: 538.8,
    difficulties: {
      easy:   { layers: [4, 4], youngest: [1, 331], span: [60, 120] },
      normal: { layers: [5, 7], youngest: [1, 331], span: [60, 200] },
      hard:   { layers: [6, 8], youngest: [1, 331], span: [100, 300] },
    },
    // [start]
    rareChance: 1 / 12,
    extraFindChance: 0.45,
  },

  // [start] chance of each structure, and [min, max] unconformities
  structure: {
    easy:   { tilt: 0,    fault: 0,   dyke: 0,   overturned: 0,    unconformities: [0, 0] },
    normal: { tilt: 0.65, fault: 0.4, dyke: 0.4, overturned: 0,    unconformities: [1, 1] },
    hard:   { tilt: 0.75, fault: 1,   dyke: 1,   overturned: 0.12, unconformities: [1, 2] },
    tiltUnderUnconformity: 0.7,
    tiltDegrees: [7, 12],
    faultThrow: [0.7, 1.1],
    crossingChance: 0.65,
  },

  cliff: { width: 10, height: 18, ground: 17 },

  hours: {
    quarry: 4,
    fossil: 3,
    dating: 10,
    wrongPick: 1,
    replacement: 4,
    hint: 2,
    perDay: 8,
    lowWarning: 5,
    budgetFactor: 1.5, // [start]
    budgetMin: 40,
    tutorialBudget: 90, // generous, so first attempts at digging cannot sink the lesson
  },

  dig: {
    grid: 96,
    // [start] tool table from the spec. `removes` is the depth one pass cuts in rock of hardness 1.
    tools: {
      hammer: { name: 'Hammer & chisel', short: 'Hammer', radius: 7, removes: 22, damage: 6, time: 1 },
      scribe: { name: 'Air scribe', short: 'Scribe', radius: 3, removes: 9, damage: 0.9, time: 2 },
      brush:  { name: 'Brush', short: 'Brush', radius: 5, removes: 3, damage: 0, time: 2 },
    },
    // [start] hours for one cell of travel at 1x time
    hoursPerCell: 0.0008,
    // [start] thickness of rock left over the highest bone, by hardness 1 to 4.
    // Harder rock is slower to cut, so those beds carry a thinner cover.
    cover: [0, 46, 20, 12, 8],
    boneRelief: 26,
    exposedWithin: 1.5,
    identifyAt: 0.4,
    ruinedAt: 0.5,
    plainQuality: 0.75,
    damageWeight: 1.25,
    maxParticles: 150,
    touchOffsetPx: 52,
  },

  // [start]
  scoring: {
    periods: 45,
    environments: 20,
    order: 15,
    specimens: 20,
    neighbourCredit: 0.4,
    confidence: {
      guess:   { right: -0.10, wrong: 0 },
      likely:  { right: 0, wrong: 0 },
      certain: { right: 0.10, wrong: -0.25 },
    },
    bestSpecimens: 3,
  },

  dating: { halfLifeMy: 4468, snapMy: 6, sliderMax: 540 },

  // Career points are the sum of site scores. They unlock difficulties and looks, never better tools.
  ranks: [
    { name: 'Volunteer',        at: 0,    unlocks: 'Easy sites' },
    { name: 'Field assistant',  at: 60,   unlocks: 'Ochre tool handles', tool: 'ochre' },
    { name: 'Field geologist',  at: 150,  unlocks: 'Normal sites', difficulty: 'normal' },
    { name: 'Preparator',       at: 300,  unlocks: 'Slate museum halls', museum: 'slate' },
    { name: 'Stratigrapher',    at: 450,  unlocks: 'Hard sites', difficulty: 'hard' },
    { name: 'Expedition lead',  at: 750,  unlocks: 'Verdigris tool handles', tool: 'verdigris' },
    { name: 'Curator',          at: 1200, unlocks: 'Marble museum halls', museum: 'marble' },
    { name: 'Keeper of Deep Time', at: 2000, unlocks: 'Bone tool handles', tool: 'bone' },
  ],

  revealSeconds: 20,
  pixelRatioCap: 2,
  storageKey: 'deeptime.v1',
  schemaVersion: 1,
};
