// "In the real world": one short note after each reveal, matched to something in the site.
export const BOUNDARY_NOTES = [
  { between: ['ordovician', 'silurian'], text: 'Around 443 million years ago a burst of glaciation and falling seas helped drive the end-Ordovician extinction, one of the five largest known.' },
  { between: ['devonian', 'carboniferous'], text: 'The Late Devonian saw a series of extinctions that hit reefs hard. The armoured placoderms did not survive into the Carboniferous.' },
  { between: ['permian', 'triassic'], text: 'The end-Permian extinction, about 252 million years ago, is the largest known. Huge eruptions in Siberia are the leading suspect. Trilobites, already rare, were gone for good.' },
  { between: ['triassic', 'jurassic'], text: 'The end-Triassic extinction, about 201 million years ago, lines up with vast eruptions as the Atlantic began to open. Dinosaurs became far more common afterwards.' },
  { between: ['cretaceous', 'paleogene'], text: 'Sixty-six million years ago an asteroid struck what is now Mexico. A thin clay layer rich in iridium marks the moment in rocks around the world.' },
];
export const FEATURE_NOTES = {
  unconformity: 'At Siccar Point in Scotland, gently sloping red sandstone lies across upright older beds. In 1788 James Hutton used it to argue that the Earth must be immensely old.',
  fault: 'Geologists still map faults the way you just did: anything the fault cuts is older, and anything lying unbroken across it is younger.',
  dyke: 'On the Isle of Arran in Scotland, dozens of igneous dykes cut the shore. Many stand up like walls because they resist the sea better than the rock around them.',
  overturned: 'In parts of the Alps, whole stacks of beds lie upside down after mountain building. Geologists there check way-up clues before trusting any order.',
};
export const PERIOD_NOTES = {
  cambrian: 'The Cambrian holds the first rich record of animals with hard parts. The Burgess Shale in Canada even preserves soft bodies.',
  ordovician: 'During the Ordovician, graptoloids drifted across whole oceans. The same species turn up on several continents, which is why they date rocks so well.',
  silurian: 'Some of the earliest known land plants with water-carrying tissue come from Silurian rocks. Most were only a few centimetres tall.',
  devonian: 'Archaeopteris, a Devonian tree, had wood like a conifer but reproduced with spores. Its forests helped to change soils and rivers.',
  carboniferous: 'Much of the coal that powered the Industrial Revolution formed in Carboniferous swamps filled with giant scale trees.',
  permian: 'Glossopteris leaves occur in Africa, Antarctica, Australia, India and South America, an early clue that these lands were once joined.',
  triassic: 'Dicroidium seed ferns covered the southern lands in the Triassic, filling space left empty by the end-Permian extinction.',
  jurassic: 'William Smith, a canal surveyor, noticed that beds in England could be recognised by their fossils. His 1815 map is a landmark of geology.',
  cretaceous: 'Chalk is mostly made of the plates of microscopic algae. Its name in Latin, creta, gave the Cretaceous its own.',
  paleogene: 'The blocks of the Great Pyramid at Giza are full of nummulites: coin-sized shells made by single cells.',
  neogene: 'Megalodon teeth are common enough to find on some beaches. The rest of the skeleton was cartilage, so almost nothing else survives.',
  quaternary: 'The Quaternary is the time of the great ice ages. Some mammoths outlived them, surviving on Wrangel Island until about 4,000 years ago.',
};
export const SIMPLIFIED = [
  'Fossil ranges are rounded for play, and real ranges differ between regions. In the game they are the “typical range used in this game”.',
  'Every species name here is invented. The fossil groups are real.',
  'Real excavation and dating take months or years, and laboratories use several methods and check them against each other.',
  'A real cliff rarely holds this much evidence.',
  'Most living things never fossilise, so the absence of a fossil proves little.',
  'Each group is kept on one side, sea or land. In reality eurypterids also lived in brackish and fresh water, and pterosaurs often fossilised in marine rock.',
  'Evaporites are treated as marine here, although many form in salt lakes far from the sea.',
  'Some rocks that do not normally hold good fossils, such as salt beds and glacial tillite, can hold them in this game.',
  'The cover of rock is thinner on harder rocks, so that each bed takes a similar time to work.',
  'Real fossil collecting may need permission. Leave important finds in place and contact a museum.',
];
export const LESSONS = {
  superposition: { title: 'Older below, younger above', text: 'Each bed was laid on the one beneath it. If you can place one bed, you have a limit for all the others.' },
  indexfossil: { title: 'Look for the overlap', text: 'Two fossils in one bed lived at the same time. The bed’s age lies where their ranges overlap in your notebook.' },
  dating: { title: 'Dates are expensive and powerful', text: 'An ash date costs ten hours but pins one bed to within 2%. Spend it on a bed that will squeeze its neighbours too.' },
  environments: { title: 'One clue is not enough', text: 'The weathered cliff fits more than one environment. Open a quarry to see fresh rock and find the second clue.' },
  unconformity: { title: 'Missing time', text: 'Look for the worn, pebbly line. Beds on either side of it may differ in age by far more than you expect.' },
  cutting: { title: 'What cuts is younger', text: 'This cliff has a break or a dyke. Trace how high it reaches: it is younger than every bed it cuts, and older than what covers it.' },
};
