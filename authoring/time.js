export function fmt(t) {
  const s = Math.max(0, isFinite(t) ? t : 0);
  const m = Math.floor(s / 60), r = s - m * 60;
  return m + ':' + (r < 10 ? '0' : '') + r.toFixed(3);
}

export function parseTime(v) {
  const p = String(v).trim().split(':').map(Number);
  if (p.some(n => !isFinite(n))) return NaN;
  return p.length === 1 ? p[0] : p.length === 2 ? p[0] * 60 + p[1] : p[0] * 3600 + p[1] * 60 + p[2];
}
