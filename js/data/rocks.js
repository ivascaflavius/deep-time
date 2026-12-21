// `surface` and `maybe` are what the weathered cliff shows for free: always at least two
// environments. `clue` appears on the fresh rock inside a quarry and settles it.
export const ENVIRONMENTS = {
  shallow: { name: 'Warm shallow sea', side: 'marine', short: 'Shallow sea' },
  deep:    { name: 'Deep, still, low-oxygen water', side: 'marine', short: 'Deep water' },
  drying:  { name: 'Drying sea or lake', side: 'marine', short: 'Drying sea' },
  desert:  { name: 'Desert dunes', side: 'land', short: 'Desert' },
  river:   { name: 'River or beach', side: 'land', short: 'River/beach' },
  flood:   { name: 'Floodplain', side: 'land', short: 'Floodplain' },
  swamp:   { name: 'Swamp', side: 'land', short: 'Swamp' },
  glacier: { name: 'Glacier', side: 'land', short: 'Glacier' },
};

export const ROCKS = {
  limestone:  { name: 'Limestone', side: 'marine', env: 'shallow', hardness: 3, weight: 5,
    surface: 'Pale, blocky carbonate rock that fizzes in weak acid.', maybe: ['shallow', 'drying'],
    clue: 'Shell fragments and ripple marks.', proves: 'Broken shells and ripples need waves over a living sea floor.' },
  shale:      { name: 'Dark shale', side: 'marine', env: 'deep', hardness: 1, weight: 4,
    surface: 'Soft, dark rock that splits into sheets.', maybe: ['deep', 'swamp'],
    clue: 'Paper-thin laminations, never disturbed.', proves: 'Nothing burrowed here: the bottom was still and short of oxygen.' },
  evaporite:  { name: 'Evaporite', side: 'marine', env: 'drying', hardness: 1, weight: 1.2,
    surface: 'Pale, crumbly beds with a chalky feel.', maybe: ['drying', 'shallow'],
    clue: 'Interlocking salt crystals.', proves: 'Salt only settles out when water evaporates.' },
  dune:       { name: 'Sandstone', side: 'land', env: 'desert', hardness: 2, weight: 2,
    surface: 'Sandstone with slanted beds.', maybe: ['desert', 'river'],
    clue: 'Frosted, round grains in very large slanted beds.', proves: 'Wind frosts grains and builds dunes metres high.' },
  riversand:  { name: 'Sandstone', side: 'land', env: 'river', hardness: 2, weight: 3,
    surface: 'Sandstone with slanted beds.', maybe: ['river', 'desert'],
    clue: 'Small ripples, cross-beds and flakes of mud.', proves: 'Moving water makes small ripples and tears up mud.' },
  mudstone:   { name: 'Mudstone', side: 'land', env: 'flood', hardness: 1, weight: 3, maxAge: 385,
    surface: 'Fine, soft mud rock in dull bands.', maybe: ['flood', 'deep'],
    clue: 'Root traces and mud cracks.', proves: 'Roots and drying cracks mean the mud was often above water.' },
  coal:       { name: 'Coal', side: 'land', env: 'swamp', hardness: 1, weight: 1.6, maxAge: 359,
    surface: 'Black, light, crumbly rock.', maybe: ['swamp', 'deep'],
    clue: 'Pressed bark, stems and leaves.', proves: 'Packed plant matter builds up in waterlogged swamps.' },
  tillite:    { name: 'Tillite', side: 'land', env: 'glacier', hardness: 4, weight: 1,
    surface: 'Mixed stones of every size set in mud.', maybe: ['glacier', 'river'],
    clue: 'Stones scratched in parallel lines.', proves: 'Ice drags stones over bedrock and leaves scratches.' },
};

// Rock types that suit particular groups, as a multiplier on the weights above.
export const ROCK_AFFINITY = {
  rugose: { limestone: 3 }, rudist: { limestone: 5, shale: 0.2, evaporite: 0.3 }, nummulite: { limestone: 4 },
  fusulinid: { limestone: 3 }, graptoloid: { shale: 4, evaporite: 0.2 }, ichthyosaur: { shale: 2 },
  scaletree: { coal: 5, dune: 0.1, tillite: 0.1 }, glossopteris: { coal: 2, dune: 0.2 },
  zosterophyll: { dune: 0.1 }, archaeopteris: { dune: 0.1 }, dicroidium: { dune: 0.2 }, flowering: { dune: 0.2 },
};

export const EXTRA_FINDS = {
  marine: ['Burrows from an unknown animal', 'Shell hash, too broken to identify', 'Trails of something that crawled'],
  land: ['Fragments of petrified wood', 'Burrows from an unknown animal', 'Bone chips, too worn to identify'],
};

export const WAY_UP_CLUES = {
  graded: { name: 'Graded bedding', up: 'grains get finer towards the top of the bed', down: 'grains get finer towards the bottom of the bed', why: 'Coarse grains settle first, so fine grains mark the original top.' },
  cracks: { name: 'Mud cracks', up: 'cracks narrow downwards', down: 'cracks narrow upwards', why: 'Cracks open at the surface and taper down into the mud.' },
  ripples: { name: 'Ripple crests', up: 'sharp crests point up', down: 'sharp crests point down', why: 'Waves leave sharp crests pointing to the original top.' },
};
