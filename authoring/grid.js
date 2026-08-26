export function tempoFrom(bpm, off, per) {
  if (!(bpm > 0) || !isFinite(off)) return null;
  const beats = Math.max(1, Math.round(per) || 4);
  return { beat: 60 / bpm, bar: 60 / bpm * beats, per: beats, off };
}

export function series(step, off, duration) {
  const out = [];
  if (!(step > 0)) return out;
  for (let t = off % step; t < duration; t += step) if (t >= 0) out.push(t);
  return out;
}

export function beatCount(g, duration) {
  return g ? Math.max(0, Math.ceil((duration - g.off) / g.beat)) : 0;
}

export function barAt(t, g) {
  if (!g) return null;
  const n = Math.floor((t - g.off) / g.bar);
  return { bar: n + 1, beat: Math.floor((t - g.off - n * g.bar) / g.beat) + 1 };
}
