import { mixer, open } from './mixer.js';

const AHEAD = 0.4;
const TICK = 50;
const POINTS = 128;

function ramp(rising) {
  const c = new Float32Array(POINTS);
  for (let i = 0; i < POINTS; i++) {
    const p = i / (POINTS - 1);
    c[i] = Math.cos((rising ? 1 - p : p) * Math.PI / 2);
  }
  return c;
}
const UP = ramp(true);
const DOWN = ramp(false);

export function initSeamless({ audio, buffer }) {
  let region = null;
  let ctx = null;
  let out = null;
  let nextAt = 0;
  let origin = 0;
  let timer = null;
  const live = new Set();

  function voice(at) {
    const pcm = buffer();
    const { from, to, lead, run } = region;
    const head = Math.max(0, from - lead);
    const tail = Math.min(pcm.duration, to + run);
    const rise = (from + run) - head;
    const hold = to - from;
    const span = tail - head;

    const src = ctx.createBufferSource();
    src.buffer = pcm;
    const g = ctx.createGain();
    src.connect(g).connect(out);
    g.gain.setValueAtTime(0.0001, at);
    if (rise > 0) g.gain.setValueCurveAtTime(UP, at, rise);
    g.gain.setValueAtTime(1, at + rise);
    if (span > hold) g.gain.setValueCurveAtTime(DOWN, at + hold, span - hold);
    src.start(at, head, span);
    src.stop(at + span + 0.01);
    live.add(src);
    src.onended = () => live.delete(src);
  }

  function pump() {
    if (!region) return;
    const step = region.to - region.from;
    while (nextAt < ctx.currentTime + AHEAD) {
      voice(nextAt);
      nextAt += step;
    }
  }

  function stop() {
    clearInterval(timer);
    timer = null;
    for (const src of live) {
      try { src.stop(); } catch (e) { /* already finished */ }
    }
    live.clear();
    region = null;
  }

  function start(from, to, cross, edges) {
    stop();
    if (!buffer()) return false;
    audio.pause();
    const rig = mixer(audio);
    ctx = rig.ac;
    out = rig.gain;
    open(audio);
    const size = Math.max(0, Math.min(cross, to - from));
    const lead = edges === 'head' ? size : edges === 'both' ? size / 2 : 0;
    const run = edges === 'tail' ? size : edges === 'both' ? size / 2 : 0;
    region = { from, to, lead, run };
    nextAt = ctx.currentTime + 0.08;
    origin = nextAt + lead;
    pump();
    timer = setInterval(pump, TICK);
    return true;
  }

  function position() {
    if (!region) return 0;
    const step = region.to - region.from;
    const gone = ctx.currentTime - origin;
    return region.from + ((gone % step) + step) % step;
  }

  return { start, stop, position, playing: () => !!region };
}
