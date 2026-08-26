import * as deck from './deck.js';

const box = (cls, style, text) => {
  const el = document.createElement('div');
  el.className = cls;
  if (style) el.setAttribute('style', style);
  if (text !== undefined) el.textContent = text;
  return el;
};

const ROWS = ['sections', 'loops', 'score', 'exits', 'entries'];
const WHOLE = () => ({ from: 0, to: deck.span() });

export function mount(host, view = WHOLE) {
  host.textContent = '';
  const lane = {};
  for (const name of ROWS) {
    host.appendChild(box('tl-name', null, name));
    lane[name] = box(`tl-lane tl-${name}`);
    host.appendChild(lane[name]);
  }
  const head = box('tl-head');
  lane.score.appendChild(head);

  const pct = (t) => {
    const v = view();
    return ((t - v.from) / (v.to - v.from)) * 100;
  };
  const at = (t) => `${pct(t)}%`;
  const wide = (a, b) => `${pct(b) - pct(a)}%`;
  const inside = (t) => { const v = view(); return t >= v.from - 1e-6 && t <= v.to + 1e-6; };

  const spell = (at) => (at.beat === 1 ? `${at.bar}` : `${at.bar}.${at.beat}`);

  function mark(kind, t, label) {
    const el = box(`tl-mark ${kind}`, `left:${at(t)}`);
    el.append(box('tl-pin'), box('tl-lab', null, label));
    return el;
  }

  function annotate(loop) {
    const el = box('tl-loopmark', `left:${at(loop.from)};width:${wide(loop.from, loop.to)}`);
    el.dataset.label = loop.label;
    el.title = `${loop.label} · ${loop.mode}${loop.ms ? ` · ${loop.ms}ms` : ''}`;
    el.appendChild(box('tl-lab', null, '↻ loop'));
    return el;
  }

  function draw(plan) {
    for (const name of ROWS) lane[name].textContent = '';
    lane.score.appendChild(head);

    const v = view();
    if (inside(deck.start)) {
      lane.score.appendChild(box('tl-lead', `left:${at(v.from)};width:${wide(v.from, deck.start)}`));
    }
    const step = deck.bars() > 40 ? deck.GRIDING.per : 1;
    for (let b = 1; b <= deck.bars(); b += step) {
      const t = deck.start + (b - 1) * deck.bar;
      if (inside(t)) lane.score.appendChild(box('tl-tick', `left:${at(t)}`));
    }

    for (const loop of plan.loops) {
      const fill = box('tl-loop', `left:${at(loop.from)};width:${wide(loop.from, loop.to)}`);
      fill.dataset.label = loop.label;
      lane.score.appendChild(fill);
      lane.loops.appendChild(annotate(loop));
    }
    for (const exit of plan.exits) {
      if (inside(exit.t)) lane.exits.appendChild(mark('exit', exit.t, exit.label));
    }
    for (const entry of plan.entries) {
      if (!inside(entry.t)) continue;
      const label = entry.label || spell(deck.spot(entry.t));
      lane.entries.appendChild(mark(entry.implied ? 'entry implied' : 'entry', entry.t, label));
    }
    plan.parts.forEach((part, i) => {
      const ends = plan.parts[i + 1] ? plan.parts[i + 1].t : deck.span();
      const el = box('tl-part', `left:${at(part.t)};width:${wide(part.t, ends)}`, part.name);
      el.dataset.name = part.name;
      lane.sections.appendChild(el);
    });
  }

  function playhead(t, live = {}) {
    head.style.opacity = t === null || !inside(t) ? '0' : '1';
    if (t !== null) head.style.left = at(t);
    head.classList.toggle('armed', !!live.armed);
    for (const el of host.querySelectorAll('.tl-loop, .tl-loopmark')) {
      el.classList.toggle('live', el.dataset.label === live.loop);
    }
    for (const el of lane.sections.children) {
      el.classList.toggle('now', el.dataset.name === live.part);
      el.classList.toggle('done', !!live.done && live.done.includes(el.dataset.name));
    }
  }

  return { draw, playhead };
}
