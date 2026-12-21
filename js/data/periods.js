// ICS International Chronostratigraphic Chart, https://stratigraphy.org/chart
// Ages in millions of years ago (Ma), oldest first.
export const PERIODS = [
  { id: 'cambrian',      name: 'Cambrian',      abbr: 'Cm', start: 538.8,  end: 486.85, color: '#7fa056' },
  { id: 'ordovician',    name: 'Ordovician',    abbr: 'O',  start: 486.85, end: 443.1,  color: '#2f9b84' },
  { id: 'silurian',      name: 'Silurian',      abbr: 'S',  start: 443.1,  end: 419.62, color: '#8fc4ab' },
  { id: 'devonian',      name: 'Devonian',      abbr: 'D',  start: 419.62, end: 358.86, color: '#cb8c37' },
  { id: 'carboniferous', name: 'Carboniferous', abbr: 'C',  start: 358.86, end: 298.9,  color: '#6fa5a6' },
  { id: 'permian',       name: 'Permian',       abbr: 'P',  start: 298.9,  end: 251.9,  color: '#e0573f' },
  { id: 'triassic',      name: 'Triassic',      abbr: 'Tr', start: 251.9,  end: 201.4,  color: '#a05fa8' },
  { id: 'jurassic',      name: 'Jurassic',      abbr: 'J',  start: 201.4,  end: 143.1,  color: '#46a9c9' },
  { id: 'cretaceous',    name: 'Cretaceous',    abbr: 'K',  start: 143.1,  end: 66.0,   color: '#86bd57' },
  { id: 'paleogene',     name: 'Paleogene',     abbr: 'Pg', start: 66.0,   end: 23.04,  color: '#f0a35e' },
  { id: 'neogene',       name: 'Neogene',       abbr: 'N',  start: 23.04,  end: 2.58,   color: '#f2d24a' },
  { id: 'quaternary',    name: 'Quaternary',    abbr: 'Q',  start: 2.58,   end: 0,      color: '#efe79a' },
];

export const PERIOD_INDEX = Object.fromEntries(PERIODS.map((p, i) => [p.id, i]));

export function periodAt(age) {
  return PERIODS.findIndex((p) => age <= p.start && age >= p.end);
}
