import { beatCount } from './grid.js';
import { open, shape } from './mixer.js';

const CAP = 8000;
const TAIL = 0.02;
const PER_ROW = 4;
const STEP = 2;

function rms(mono, rate, a, b) {
  let sum = 0, n = 0;
  for (let i = Math.max(0, a * rate | 0); i < Math.min(mono.length, b * rate); i += 64, n++) {
    sum += mono[i] * mono[i];
  }
  return n ? Math.sqrt(sum / n) : 0;
}

export function initBeats({ host, audio, tempo, duration, samples, fmt, focus,
                            looping, fade, seamless, stopLoop, runFrom, marks }) {
  let cells = [];
  let groups = [];
  let names = {};
  let file = '';
  let lit = -1;
  let window = null;
  let timer = null;

  const store = () => 'beatnames:' + file;
  const save = () => { try { localStorage.setItem(store(), JSON.stringify(names)); } catch (e) {} };

  function adopt(next) {
    file = next;
    try { names = JSON.parse(localStorage.getItem(store())) || {}; } catch (e) { names = {}; }
  }

  function rename(i, cell, label) {
    const input = document.createElement('input');
    input.className = 'rename';
    input.value = names[i] || '';
    cell.replaceChild(input, label);
    input.focus();
    input.select();
    const finish = keep => {
      if (input.parentNode !== cell) return;
      if (keep) {
        const v = input.value.trim();
        if (v) names[i] = v; else delete names[i];
        save();
      }
      label.textContent = names[i] || '';
      cell.replaceChild(label, input);
    };
    input.onblur = () => finish(true);
    input.onkeydown = e => {
      e.stopPropagation();
      if (e.key === 'Enter') input.blur();
      if (e.key === 'Escape') { input.onblur = null; finish(false); }
    };
  }

  function rebuild() {
    host.textContent = '';
    cells = [];
    groups = [];
    lit = -1;
    const g = tempo();
    const count = beatCount(g, duration());
    if (!count || count > CAP) {
      host.textContent = count ? `${count} beats is too many to lay out` : 'no grid yet';
      host.className = 'empty';
      return;
    }
    host.className = '';
    const levels = [];
    const { mono, rate } = samples();
    for (let i = 0; i < count; i++) {
      levels.push(rms(mono, rate, g.off + i * g.beat, g.off + (i + 1) * g.beat));
    }
    const top = Math.max(...levels) || 1;
    const frag = document.createDocumentFragment();
    let group = null;
    const totalBars = Math.ceil(count / g.per);
    for (let i = 0; i < count; i++) {
      if (i % g.per === 0) {
        const bar = i / g.per;
        if (bar % PER_ROW === 0) frag.append(rowTag(bar, Math.min(bar + PER_ROW, totalBars), g));
        group = document.createElement('div');
        group.className = 'bargroup';
        const tag = document.createElement('button');
        const at = i;
        tag.className = 'bartag';
        tag.innerHTML = `<b>${i / g.per + 1}</b><i>&#9654;</i>`;
        tag.title = `play bar ${i / g.per + 1} · shift-click to play on from here`;
        tag.onclick = e => (e.shiftKey ? playFrom(at) : play(at, g.per));
        group.append(tag);
        groups.push(group);
        frag.append(group);
      }
      const cell = document.createElement('button');
      cell.className = i % g.per ? 'beat' : 'beat down';
      cell.style.setProperty('--heat', (levels[i] / top).toFixed(3));
      cell.title = `bar ${Math.floor(i / g.per) + 1} beat ${i % g.per + 1} · ${fmt(g.off + i * g.beat)}`
        + ' · shift-click to play on from here · double-click to name';
      const n = document.createElement('b');
      n.textContent = i + 1;
      const label = document.createElement('i');
      label.textContent = names[i] || '';
      cell.append(n, label);
      cell.onclick = e => (e.shiftKey ? playFrom(i) : play(i));
      cell.ondblclick = e => { e.preventDefault(); rename(i, cell, label); };
      group.append(cell);
      cells.push(cell);
    }
    host.append(frag);
    paintMarks();
  }

  function playFrom(i) {
    const g = tempo();
    if (!g) return;
    clearTimeout(timer);
    window = null;
    const from = g.off + i * g.beat;
    focus(from);
    runFrom(from);
  }

  function play(i, span = 1) {
    const g = tempo();
    if (!g) return;
    stopLoop();
    const from = g.off + i * g.beat;
    const to = from + g.beat * span;
    focus((from + to) / 2);
    clearTimeout(timer);
    window = null;
    if (seamless(from, to)) return;
    window = { from, to };
    audio.currentTime = Math.max(0, from);
    open(audio);
    audio.play();
    arm();
  }

  function arm(from) {
    clearTimeout(timer);
    if (!window) return;
    const at = from === undefined ? audio.currentTime : from;
    const left = (window.to - at) / (audio.playbackRate || 1);
    const rise = looping() ? fade() : 0;
    shape(audio, left, rise, Math.max(TAIL, rise));
    timer = setTimeout(edge, Math.max(0, (left - TAIL) * 1000));
  }

  function edge() {
    if (!window) return;
    if (audio.currentTime < window.to - 0.002) { timer = setTimeout(edge, STEP); return; }
    if (looping()) { audio.currentTime = window.from; arm(window.from); }
    else { audio.pause(); audio.currentTime = window.to; window = null; open(audio); }
  }

  function rowTag(first, last, g) {
    const tag = document.createElement('button');
    tag.className = 'rowtag';
    tag.innerHTML = `<b>${first + 1}&ndash;${last}</b><i>&#9654;</i>`;
    tag.title = `play bars ${first + 1}–${last} · shift-click to play on from here`;
    tag.onclick = e => (e.shiftKey
      ? playFrom(first * g.per)
      : play(first * g.per, (last - first) * g.per));
    return tag;
  }

  function paintMarks() {
    const g = tempo();
    if (!g) return;
    const { loops, exits, entries, parts, skipped, active } = marks();
    const MARKS = ['inloop', 'loopstart', 'loopend', 'looplive', 'exithere', 'entryhere', 'skipped'];
    const beat = t => Math.round((t - g.off) / g.beat);
    for (const el of cells) {
      el.classList.remove(...MARKS);
      el.removeAttribute('data-exit');
      const old = el.querySelector('u.tag');
      if (old) old.remove();
    }
    for (const el of groups) el.classList.remove('band');
    const tags = new Map();
    const note = (i, cls, text) => {
      if (!cells[i]) return;
      if (!tags.has(i)) tags.set(i, []);
      tags.get(i).push({ cls, text });
    };
    (parts || []).forEach((part, idx) => {
      note(Math.max(0, beat(part.t)), 'pn', part.name);
      if (idx % 2 === 0) return;
      const stop = (parts[idx + 1] || {}).t;
      for (let b = 0; b < groups.length; b++) {
        const at = g.off + b * g.bar;
        if (at >= part.t - 1e-6 && (stop === undefined || at < stop - 1e-6)) {
          groups[b].classList.add('band');
        }
      }
    });
    for (const sec of loops) {
      const live = active && active.label === sec.label;
      const first = beat(sec.from);
      const last = beat(sec.to) - 1;
      for (let i = Math.max(0, first); i <= last && i < cells.length; i++) {
        cells[i].classList.add('inloop');
        if (live) cells[i].classList.add('looplive');
      }
      if (cells[first]) {
        cells[first].classList.add('loopstart');
        note(first, 'lm', sec.ms ? `${sec.mode} ${sec.ms}` : sec.mode);
      }
      if (cells[last]) cells[last].classList.add('loopend');
    }
    for (const e of entries) {
      const i = beat(e.t);
      if (cells[i]) cells[i].classList.add('entryhere');
    }
    for (const done of skipped || []) {
      const list = parts || [];
      const after = list.filter(p => p.t > done.t + 1e-6).reduce((m, p) => Math.min(m, p.t), Infinity);
      const stop = after === Infinity ? cells.length : beat(after);
      for (let i = Math.max(0, beat(done.t)); i < stop && i < cells.length; i++) {
        cells[i].classList.add('skipped');
      }
    }
    for (const [i, bits] of tags) {
      const u = document.createElement('u');
      u.className = 'tag';
      for (const bit of bits) {
        const span = document.createElement('span');
        span.className = bit.cls;
        span.textContent = bit.text;
        u.append(span);
      }
      cells[i].append(u);
    }
    for (const e of exits) {
      const i = beat(e.t) - 1;
      if (!cells[i]) continue;
      cells[i].classList.add('exithere');
      cells[i].dataset.exit = 'exit' + (e.mode ? ` ${e.mode}` : '') + (e.ms ? ` ${e.ms}` : '');
    }
  }

  function playBars(a, b) {
    const g = tempo();
    if (!g) return null;
    const bars = Math.max(1, Math.ceil((duration() - g.off) / g.bar));
    const lo = Math.min(Math.max(1, Math.round(a) || 1), bars);
    const hi = Math.min(Math.max(lo, Math.round(b) || lo), bars);
    play((lo - 1) * g.per, (hi - lo + 1) * g.per);
    return { lo, hi };
  }

  function check() {
    if (window && audio.currentTime >= window.to) edge();
  }

  function follow(index) {
    if (index === lit) return;
    if (cells[lit]) cells[lit].classList.remove('on');
    if (cells[index]) cells[index].classList.add('on');
    lit = index;
  }

  return { rebuild, adopt, play, playBars, playFrom, check, follow, paintMarks,
           limit: () => (window ? window.to : Infinity),
           release: () => { clearTimeout(timer); window = null; open(audio); } };
}
