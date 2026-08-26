import { SpecialWave } from '../lib/specialwave.js';
import * as deck from './deck.js';
import { mount } from './timeline.js';

const mb = (n) => `${(n / 1048576).toFixed(1)} MB`;

export function initRun() {
  const go = document.getElementById('go');
  const next = document.getElementById('next');
  const where = document.getElementById('where');
  const state = document.getElementById('state');
  const note = document.getElementById('note');
  const fill = document.getElementById('bar-fill');
  const chips = document.getElementById('sections');
  const view = mount(document.getElementById('tl'));
  let player = null;
  let frame = null;
  let asked = null;
  let leaves = null;

  deck.watch((s) => {
    if (s.phase === 'fetch') {
      fill.style.width = `${s.total ? (s.got / s.total) * 100 : 0}%`;
      note.textContent = s.total ? `${mb(s.got)} of ${mb(s.total)}` : mb(s.got);
    } else if (s.phase === 'decode') {
      fill.style.width = '100%';
      note.textContent = 'decoding…';
    } else if (s.phase === 'ready') {
      note.textContent = `${deck.clock(deck.span()).split('.')[0]} · ${deck.GRIDING.bpm} bpm`;
    } else if (s.phase === 'failed') {
      note.textContent = s.error.message;
      go.disabled = false;
      go.textContent = 'retry';
    }
  });

  const partAfter = (t) => {
    let best = null;
    for (const p of player.plan.parts) {
      if (p.t > t + 1e-6 && !player.finished.has(p.name) && (!best || p.t < best.t)) best = p;
    }
    return best;
  };

  function bookLeave() {
    const t = player.time;
    const loop = player.chain.looping();
    let exit = null;
    if (loop) {
      for (const e of player.plan.exits) {
        if (e.t > t + 1e-6 && e.t > loop.from + 1e-6 && e.t <= loop.to + 1e-6
            && (!exit || e.t < exit.t)) exit = e;
      }
    }
    const land = partAfter(t);
    return { exit: exit && exit.label, loop: loop && loop.label,
             bar: land && deck.spot(land.t).bar };
  }

  function paint(part, done) {
    for (const chip of chips.children) {
      chip.classList.toggle('now', chip.dataset.name === part);
      chip.classList.toggle('done', done.includes(chip.dataset.name));
    }
  }

  function release(name) {
    if (!player || !player.part) return;
    if (name === player.part) {
      asked = name;
      leaves = bookLeave();
    }
    player.markDone(name);
  }

  function stop() {
    if (player) player.stop();
    cancelAnimationFrame(frame);
    frame = null;
    asked = null;
    leaves = null;
    deck.release(stop);
    view.playhead(null);
    where.textContent = '';
    state.textContent = '';
    state.className = 'flag';
    go.textContent = 'play';
    next.disabled = true;
    paint(null, []);
  }

  function say() {
    if (asked) {
      const said = [];
      if (leaves.exit) said.push(`leaving at bar ${leaves.exit}`);
      else if (leaves.loop) said.push(`leaving at the end of bars ${leaves.loop}`);
      if (leaves.bar) said.push(`landing on bar ${leaves.bar}`);
      return ['flag armed', said.join(' · ') || 'leaving'];
    }
    const loop = player.chain.looping();
    return ['flag', loop ? `holding on bars ${loop.label}` : 'playing on'];
  }

  function tick() {
    if (!player.playing) { stop(); return; }
    if (asked && player.part !== asked) { asked = null; leaves = null; }
    const at = player.where;
    const done = [...player.finished];
    const loop = player.chain.looping();
    view.playhead(player.time, { part: player.part, done, loop: loop ? loop.label : null,
                                 armed: !!asked });
    where.textContent = `${player.part || '—'} · bar ${at.bar} beat ${at.beat} · `
      + `${player.sincePart().toFixed(1)}s in`;
    const [cls, words] = say();
    state.className = cls;
    state.textContent = words;
    paint(player.part, done);
    next.disabled = !player.part;
    frame = requestAnimationFrame(tick);
  }

  async function begin() {
    go.disabled = true;
    if (!deck.loaded()) {
      go.textContent = 'loading';
      deck.rig();
      try { await deck.load(); } catch { go.disabled = false; return; }
    }
    if (!player) {
      player = new SpecialWave({ buffer: deck.track(), rig: deck.rig });
      await player.load();
      view.draw(player.plan);
      for (const name of player.parts) {
        const chip = document.createElement('button');
        chip.className = 'chip';
        chip.dataset.name = name;
        chip.textContent = name;
        chip.onclick = () => release(name);
        chips.appendChild(chip);
      }
    }
    player.reset();
    asked = null;
    leaves = null;
    deck.claim(stop);
    player.play(0);
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(tick);
    go.disabled = false;
    go.textContent = 'stop';
  }

  go.addEventListener('click', () => (player && player.playing ? stop() : begin()));
  next.addEventListener('click', () => { if (player) release(player.part); });
  next.disabled = true;
}
