export const RULER = 16;

function rule(ctx, times, view, w, h, color, top) {
  ctx.strokeStyle = color;
  ctx.beginPath();
  for (const t of times) {
    if (t < view.start || t > view.start + view.dur) continue;
    const x = Math.round((t - view.start) / view.dur * w) + .5;
    ctx.moveTo(x, top); ctx.lineTo(x, h);
  }
  ctx.stroke();
}

export function gridBack(ctx, w, h, { g, view, series, div, show }) {
  if (!g || !show) return;
  const px = s => s / view.dur * w;
  if (px(g.bar) > 6) {
    ctx.fillStyle = 'rgba(159,214,240,.045)';
    series(g.bar, g.off).forEach((t, i) => {
      if (i % 2 || t > view.start + view.dur || t + g.bar < view.start) return;
      ctx.fillRect((t - view.start) / view.dur * w, RULER, px(g.bar), h - RULER);
    });
  }
  const sub = g.beat * div;
  if (sub < g.beat && px(sub) > 4) rule(ctx, series(sub, g.off), view, w, h, '#1c272e', RULER);
  if (px(g.beat) > 4) rule(ctx, series(g.beat, g.off), view, w, h, '#25353f', RULER);
}

export function gridBars(ctx, w, h, { g, view, series, show }) {
  ctx.fillStyle = '#0c1216';
  ctx.fillRect(0, 0, w, RULER);
  const edge = () => {
    ctx.strokeStyle = '#1d252c';
    ctx.beginPath(); ctx.moveTo(0, RULER + .5); ctx.lineTo(w, RULER + .5); ctx.stroke();
  };
  if (!g || !show) { edge(); return; }
  const bars = series(g.bar, g.off);
  const wide = g.bar / view.dur * w;
  if (wide > 3) {
    bars.forEach((t, i) => {
      if (i % 2 || t > view.start + view.dur || t + g.bar < view.start) return;
      ctx.fillStyle = '#16232b';
      ctx.fillRect((t - view.start) / view.dur * w, 0, wide, RULER);
    });
  }
  if (wide > 5) rule(ctx, bars, view, w, h, 'rgba(96,150,180,.45)', 0);
  edge();
  if (wide < 26) return;
  ctx.fillStyle = '#7fa8bd';
  ctx.font = '10px ui-monospace, Menlo, monospace';
  for (const t of bars) {
    const n = Math.round((t - g.off) / g.bar) + 1;
    if (n < 1 || t < view.start || t > view.start + view.dur) continue;
    ctx.fillText(String(n), (t - view.start) / view.dur * w + 4, 11);
  }
}
