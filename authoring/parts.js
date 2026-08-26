export function initParts({ host, onChange }) {
  const ticks = {};
  let shown = '';

  function render(names) {
    const key = names.join('|');
    if (key === shown) return;
    shown = key;
    host.textContent = '';
    for (const name of names) {
      const label = document.createElement('label');
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = !!ticks[name];
      box.onchange = () => { ticks[name] = box.checked; onChange(); };
      label.append(box, document.createTextNode(name));
      host.append(label);
    }
    host.classList.toggle('empty', !names.length);
    if (!names.length) host.textContent = 'no parts';
  }

  const state = list => list.map(p => ({ ...p, done: !!ticks[p.name] }));

  function at(list, t) {
    let cur = null;
    for (const p of state(list)) if (p.t <= t + 1e-6 && (!cur || p.t > cur.t)) cur = p;
    return cur;
  }

  return { render, state, at };
}
