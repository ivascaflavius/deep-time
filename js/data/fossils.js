// Real fossil groups. Ranges are ROUNDED FOR PLAY ("typical range used in this game").
// `look` names the visible feature that separates a group from its look-alikes.
// `confuse` lists plausible wrong answers, nearest look-alikes first.
export const FOSSILS = {
  trilobite:    { name: 'Trilobites', one: 'trilobite', side: 'marine', from: 521, to: 252, family: 'Segmented', part: 'complete shell', look: 'Three lobes running lengthwise, many short segments', confuse: ['eurypterid', 'placoderm', 'nummulite', 'graptoloid'] },
  graptoloid:   { name: 'Graptoloids', one: 'graptoloid', side: 'marine', from: 485, to: 408, family: 'Colonies', part: 'colony', magnify: 6, look: 'Thin blades with a saw-tooth edge of tiny cups', confuse: ['conodont', 'belemnite', 'eurypterid', 'fusulinid'] },
  conodont:     { name: 'Conodonts', one: 'conodont element', side: 'marine', from: 500, to: 201, family: 'Microfossils', part: 'tooth element', magnify: 60, look: 'A curved base carrying one tall cusp and a comb of small teeth', confuse: ['graptoloid', 'mosasaur', 'shark', 'fusulinid'] },
  eurypterid:   { name: 'Eurypterids (sea scorpions)', one: 'eurypterid', side: 'marine', from: 467, to: 252, family: 'Segmented', part: 'complete shell', look: 'Tapering body with a tail spine and paddle-shaped limbs', confuse: ['trilobite', 'placoderm', 'ichthyosaur', 'graptoloid'] },
  placoderm:    { name: 'Placoderms (armoured fish)', one: 'placoderm', side: 'marine', from: 438, to: 359, family: 'Plates and teeth', part: 'head shield', look: 'Heavy bone plates with seams, and blade-like jaws without separate teeth', confuse: ['mosasaur', 'ichthyosaur', 'eurypterid', 'trilobite'] },
  rugose:       { name: 'Rugose corals', one: 'rugose coral', side: 'marine', from: 470, to: 252, family: 'Cones', part: 'skeleton', look: 'A curved horn with walls radiating inside its open cup', confuse: ['rudist', 'belemnite', 'ammonoid', 'nummulite'] },
  fusulinid:    { name: 'Fusulinids', one: 'fusulinid', side: 'marine', from: 330, to: 252, family: 'Microfossils', part: 'shells', magnify: 12, look: 'Rice-grain shells, pointed at both ends, with lengthwise furrows', confuse: ['nummulite', 'conodont', 'belemnite', 'graptoloid'] },
  ammonoid:     { name: 'Ammonoids', one: 'ammonoid', side: 'marine', from: 410, to: 66, family: 'Spirals', part: 'shell', look: 'A flat ribbed spiral crossed by zigzag suture lines', confuse: ['nummulite', 'rugose', 'rudist', 'trilobite'] },
  belemnite:    { name: 'Belemnites', one: 'belemnite', side: 'marine', from: 234, to: 66, family: 'Cones', part: 'guards', look: 'Smooth solid bullets, pointed at one end, with a single groove', confuse: ['rugose', 'fusulinid', 'rudist', 'graptoloid'] },
  ichthyosaur:  { name: 'Ichthyosaurs', one: 'ichthyosaur', side: 'marine', from: 250, to: 90, family: 'Skeletons', part: 'skull', look: 'A long thin snout and a huge eye with a ring of bone', confuse: ['mosasaur', 'placoderm', 'eurypterid', 'shark'] },
  mosasaur:     { name: 'Mosasaurs', one: 'mosasaur', side: 'marine', from: 98, to: 66, family: 'Skeletons', part: 'skull', look: 'A deep jaw with a hinge halfway along, and stout cone teeth', confuse: ['ichthyosaur', 'placoderm', 'shark', 'conodont'] },
  rudist:       { name: 'Rudist bivalves', one: 'rudist', side: 'marine', from: 155, to: 66, family: 'Cones', part: 'shell', look: 'A thick ribbed tube closed by a domed lid', confuse: ['rugose', 'belemnite', 'ammonoid', 'nummulite'] },
  nummulite:    { name: 'Large nummulites', one: 'nummulite', side: 'marine', from: 57, to: 28, family: 'Microfossils', part: 'shells', magnify: 4, look: 'Coin-shaped discs with a very tight spiral of many tiny chambers', confuse: ['ammonoid', 'fusulinid', 'rugose', 'trilobite'] },
  shark:        { name: 'Megalodon-type sharks', one: 'megalodon-type shark', side: 'marine', from: 23, to: 4, family: 'Plates and teeth', part: 'tooth', look: 'A broad triangular blade with fine serrations and a forked root', confuse: ['mosasaur', 'placoderm', 'conodont', 'belemnite'] },

  zosterophyll: { name: 'Zosterophylls (early plants)', one: 'zosterophyll', side: 'land', from: 420, to: 360, family: 'Plants', part: 'stems', look: 'Bare forking stems with round spore cases along the sides', confuse: ['archaeopteris', 'dicroidium', 'scaletree', 'flowering'] },
  archaeopteris:{ name: 'Archaeopteris (early trees)', one: 'Archaeopteris', side: 'land', from: 385, to: 359, family: 'Plants', part: 'branch', look: 'A straight branch with overlapping fan-shaped leaves', confuse: ['dicroidium', 'zosterophyll', 'glossopteris', 'flowering'] },
  scaletree:    { name: 'Giant scale trees', one: 'scale tree', side: 'land', from: 359, to: 299, family: 'Plants', part: 'bark', look: 'Bark covered in spiral rows of diamond-shaped leaf scars', confuse: ['zosterophyll', 'archaeopteris', 'mammoth', 'glossopteris'] },
  synapsid:     { name: 'Early synapsids (sail-backs and kin)', one: 'early synapsid', side: 'land', from: 318, to: 260, family: 'Skeletons', part: 'skull', look: 'One opening behind the eye, and teeth of clearly different sizes', confuse: ['dinosaur', 'horse', 'pterosaur', 'mammoth'] },
  glossopteris: { name: 'Glossopteris (seed fern)', one: 'Glossopteris', side: 'land', from: 299, to: 252, family: 'Plants', part: 'leaves', look: 'Tongue-shaped leaves with a strong midrib and smooth edges', confuse: ['flowering', 'dicroidium', 'archaeopteris', 'scaletree'] },
  dicroidium:   { name: 'Dicroidium (seed fern)', one: 'Dicroidium', side: 'land', from: 252, to: 201, family: 'Plants', part: 'frond', look: 'A frond that forks into two equal arms', confuse: ['archaeopteris', 'zosterophyll', 'glossopteris', 'flowering'] },
  dinosaur:     { name: 'Non-avian dinosaurs', one: 'non-avian dinosaur', side: 'land', from: 233, to: 66, family: 'Skeletons', part: 'skull', look: 'Several large openings in the skull and curved blade teeth', confuse: ['synapsid', 'pterosaur', 'horse', 'mammoth'] },
  pterosaur:    { name: 'Pterosaurs', one: 'pterosaur', side: 'land', from: 228, to: 66, family: 'Skeletons', part: 'wing', look: 'Three small claws beside one enormously long wing finger', confuse: ['dinosaur', 'synapsid', 'horse', 'zosterophyll'] },
  flowering:    { name: 'Flowering plants', one: 'flowering plant', side: 'land', from: 130, to: 0, family: 'Plants', part: 'leaf and flower', look: 'A broad toothed leaf with branching veins, beside a petalled flower', confuse: ['glossopteris', 'archaeopteris', 'dicroidium', 'zosterophyll'] },
  horse:        { name: 'Horse family', one: 'horse', side: 'land', from: 56, to: 0, family: 'Skeletons', part: 'skull', look: 'A gap between the front nippers and a row of tall grinding teeth', confuse: ['synapsid', 'dinosaur', 'mammoth', 'pterosaur'] },
  mammoth:      { name: 'Mammoths', one: 'mammoth', side: 'land', from: 5, to: 0, family: 'Skeletons', part: 'grinding tooth', look: 'A brick-like tooth crossed by many parallel enamel ridges', confuse: ['horse', 'scaletree', 'dinosaur', 'synapsid'] },
};

export const FOSSIL_IDS = Object.keys(FOSSILS);
export const MARINE_IDS = FOSSIL_IDS.filter((id) => FOSSILS[id].side === 'marine');
export const LAND_IDS = FOSSIL_IDS.filter((id) => FOSSILS[id].side === 'land');

export const RARE_KINDS = {
  soft:  { name: 'Soft tissue preserved', note: 'A dark film outlines parts that almost never survive.' },
  eggs:  { name: 'Found with eggs', note: 'A small clutch lies beside the bones.' },
  pair:  { name: 'Two together', note: 'A second, smaller individual lies in the same block.' },
};
// Groups that can plausibly be found with eggs.
export const EGG_GROUPS = ['dinosaur', 'pterosaur'];
