import { GRID, DURATION, SCRIPT } from '../lib/specialwave.js';

export const TRACK = 'music/Special/Alien Drift - Special Wave.m4a';

let ctx = null;
let master = null;
let buffer = null;
let loading = null;
let holder = null;

const watchers = new Set();
const tell = (state) => watchers.forEach((fn) => fn(state));

export const GRIDING = GRID;
export const script = SCRIPT;
export const beat = 60 / GRID.bpm;
export const bar = beat * GRID.per;
export const start = GRID.start;
export const span = () => (buffer ? buffer.duration : DURATION);
export const bars = () => Math.ceil((span() - start) / bar);
export const track = () => buffer;
export const loaded = () => !!buffer;

export const measures = () => ({
  bars: bars(),
  per: GRID.per,
  barStart: start,
  barLength: bar,
  beatLength: beat,
});

export function rig() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.85;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return { ac: ctx, gain: master };
}

export const setLevel = (v) => { rig().gain.gain.value = v; };

export function watch(fn) {
  watchers.add(fn);
  return () => watchers.delete(fn);
}

async function pull(res) {
  const total = +res.headers.get('content-length') || 0;
  if (!res.body || !res.body.getReader) {
    const whole = await res.arrayBuffer();
    tell({ phase: 'decode', got: whole.byteLength, total });
    return whole;
  }
  const reader = res.body.getReader();
  const chunks = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    got += value.length;
    tell({ phase: 'fetch', got, total });
  }
  const bytes = new Uint8Array(got);
  let at = 0;
  for (const chunk of chunks) { bytes.set(chunk, at); at += chunk.length; }
  tell({ phase: 'decode', got, total });
  return bytes.buffer;
}

export function load() {
  if (loading) return loading;
  loading = (async () => {
    const res = await fetch(encodeURI(TRACK));
    if (!res.ok) throw new Error(`${TRACK}: HTTP ${res.status}`);
    buffer = await rig().ac.decodeAudioData(await pull(res));
    tell({ phase: 'ready' });
    return buffer;
  })();
  loading.catch((error) => tell({ phase: 'failed', error }));
  return loading;
}

export function claim(stop) {
  if (holder && holder !== stop) holder();
  holder = stop;
}

export function release(stop) { if (holder === stop) holder = null; }

export function hush() { if (holder) { holder(); holder = null; } }

export const spot = (t) => {
  const i = Math.floor((t - start) / beat);
  return i < 0 ? { bar: 0, beat: 0 } : { bar: Math.floor(i / GRID.per) + 1, beat: (i % GRID.per) + 1 };
};

export const clock = (t) => {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(2)}`;
};
