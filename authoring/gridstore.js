const FIELDS = ['#bpm', '#off', '#per', '#div'];
const GRID = ['80', '0:14.925', '4', '1'];
const $ = s => document.querySelector(s);
const key = file => 'grid3:' + file;

export function saveGrid(file) {
  const kept = { base: GRID.join('|'), values: FIELDS.map(id => $(id).value) };
  try { localStorage.setItem(key(file), JSON.stringify(kept)); } catch (e) { /* private mode */ }
}

export function loadGrid(file) {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(key(file))); } catch (e) { saved = null; }
  const mine = saved && saved.base === GRID.join('|') && saved.values;
  FIELDS.forEach((id, i) => { $(id).value = mine ? mine[i] : GRID[i]; });
}

const SCRIPT = '../loops.txt';
const note = file => 'script:' + file;
let seeded = null;

export async function seedScript() {
  if (seeded === null) {
    try {
      const res = await fetch(SCRIPT);
      seeded = res.ok ? await res.text() : '';
    } catch (e) {
      seeded = '';
    }
  }
  return seeded;
}

export function saveScript(file, text, seed) {
  try { localStorage.setItem(note(file), JSON.stringify({ seed, text })); } catch (e) { /* private */ }
}

export function loadScript(file, seed) {
  let kept = null;
  try { kept = JSON.parse(localStorage.getItem(note(file))); } catch (e) { kept = null; }
  return kept && kept.seed === seed ? kept.text : seed;
}
