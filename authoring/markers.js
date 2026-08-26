import { tempoFrom, series as ticksOf, barAt as barOf } from './grid.js';
import { initBeats } from './beats.js';
import { initMetronome } from './metronome.js';
import { mixer, open } from './mixer.js';
import { initSeamless } from './seamless.js';
import { initChain } from '../lib/chain.js';
import { parseSections } from '../lib/sections.js';
import { initParts } from './parts.js';
import { saveGrid, loadGrid, seedScript, saveScript, loadScript } from './gridstore.js';
import { RULER, gridBack, gridBars } from './gridpaint.js';
import { fmt, parseTime } from './time.js';

export function init() {
  const $ = s => document.querySelector(s);
  const DEFAULT = '../music/Special/Alien Drift - Special Wave.m4a';
  const BUCKET = 256;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  const audio = new Audio();
  const wave = $('#wave'), over = $('#over');
  const wctx = wave.getContext('2d'), octx = over.getContext('2d');

  let mono = null, mip = null, rate = 48000, duration = 0, fileName = '', pcm = null;
  let view = { start: 0, dur: 1 };
  let markers = [], sel = -1, drag = null, odrag = false, lit = '', seed = '';

  function fit(c) {
    const dpr = devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
    if (c.width !== Math.round(w * dpr)) c.width = Math.round(w * dpr);
    if (c.height !== Math.round(h * dpr)) c.height = Math.round(h * dpr);
    c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w, h };
  }

  function surface(c, ctx) {
    const { w, h } = fit(c);
    ctx.fillStyle = '#101519';
    ctx.fillRect(0, 0, w, h);
    return { w, h };
  }

  function buildMip() {
    const n = Math.ceil(mono.length / BUCKET);
    mip = { lo: new Float32Array(n), hi: new Float32Array(n) };
    for (let i = 0; i < n; i++) {
      let lo = 1, hi = -1;
      const a = i * BUCKET, b = Math.min(mono.length, a + BUCKET);
      for (let j = a; j < b; j++) { const v = mono[j]; if (v < lo) lo = v; if (v > hi) hi = v; }
      mip.lo[i] = lo; mip.hi[i] = hi;
    }
  }

  function span(a, b) {
    let lo = 1, hi = -1;
    a = clamp(a | 0, 0, mono.length - 1);
    b = clamp(b | 0, a + 1, mono.length);
    if (b - a >= BUCKET * 2) {
      const i0 = Math.floor(a / BUCKET), i1 = Math.min(mip.lo.length, Math.ceil(b / BUCKET));
      for (let i = i0; i < i1; i++) { if (mip.lo[i] < lo) lo = mip.lo[i]; if (mip.hi[i] > hi) hi = mip.hi[i]; }
    } else {
      for (let i = a; i < b; i++) { const v = mono[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
    }
    return hi < lo ? [0, 0] : [lo, hi];
  }

  function waveform(ctx, w, h, start, dur, color, top = 0) {
    if (!mono) return;
    const mid = top + (h - top) / 2, reach = (h - top) / 2;
    ctx.fillStyle = color;
    for (let x = 0; x < w; x++) {
      const [lo, hi] = span((start + x / w * dur) * rate, (start + (x + 1) / w * dur) * rate);
      const y = mid - hi * reach * .94;
      ctx.fillRect(x, y, 1, Math.max(1, (mid - lo * reach * .94) - y));
    }
  }

  const tempo = () => duration
    ? tempoFrom(+$('#bpm').value, parseTime($('#off').value || '0'), +$('#per').value) : null;
  const series = (step, off) => ticksOf(step, off, duration);

  function gridTimes() {
    const g = tempo();
    return g ? series(g.beat * +$('#div').value, g.off) : [];
  }


  function ticks(ctx, w, h) {
    const steps = [.01, .05, .1, .25, .5, 1, 2, 5, 10, 15, 30, 60, 120];
    const step = steps.find(s => s >= view.dur / (w / 92)) || 120;
    ctx.fillStyle = '#4a5f6c';
    ctx.font = '10px ui-monospace, Menlo, monospace';
    ctx.strokeStyle = '#1b232a';
    ctx.beginPath();
    for (let t = Math.ceil(view.start / step) * step; t < view.start + view.dur; t += step) {
      const x = Math.round((t - view.start) / view.dur * w) + .5;
      ctx.moveTo(x, RULER); ctx.lineTo(x, h);
      ctx.fillText(fmt(t).replace(/\.000$/, ''), x + 4, h - 5);
    }
    ctx.stroke();
  }

  function marks(ctx, w, h, start, dur, heads, top = 0) {
    ctx.font = '10px ui-monospace, Menlo, monospace';
    markers.forEach((m, i) => {
      const x = (m.t - start) / dur * w;
      if (x < -60 || x > w + 60) return;
      ctx.fillStyle = i === sel ? '#ffd970' : '#ff5c7a';
      ctx.fillRect(x - .5, 0, 1.5, h);
      if (!heads) return;
      ctx.fillRect(x - 5, top, 11, 10);
      ctx.fillText(m.label || String(i + 1), x + 9, top + 9);
    });
  }

  function head(ctx, w, h, start, dur) {
    const x = (audio.currentTime - start) / dur * w;
    ctx.fillStyle = '#7ee0a1';
    ctx.fillRect(x - .5, 0, 1.5, h);
  }

  function render() {
    const o = surface(over, octx);
    waveform(octx, o.w, o.h, 0, duration || 1, '#2c5468');
    if (duration) {
      const x = view.start / duration * o.w, vw = Math.max(2, view.dur / duration * o.w);
      octx.fillStyle = 'rgba(159,214,240,.13)';
      octx.fillRect(x, 0, vw, o.h);
      octx.strokeStyle = '#9fd6f0';
      octx.strokeRect(x + .5, .5, vw - 1, o.h - 1);
    }
    marks(octx, o.w, o.h, 0, duration || 1, false);
    head(octx, o.w, o.h, 0, duration || 1);

    const s = surface(wave, wctx);
    const paint = { g: tempo(), view, series, div: +$('#div').value, show: $('#show').checked };
    gridBack(wctx, s.w, s.h, paint);
    ticks(wctx, s.w, s.h);
    waveform(wctx, s.w, s.h, view.start, view.dur, '#3f7f9c', RULER);
    gridBars(wctx, s.w, s.h, paint);
    marks(wctx, s.w, s.h, view.start, view.dur, true, RULER);
    head(wctx, s.w, s.h, view.start, view.dur);
    $('#clock').textContent = fmt(clock());
    const g = tempo();
    const held = clock() - (audio.paused && !seam.playing() && !chain.playing() ? 0.004 : 0);
    const on = chain.looping();
    const out = chain.leaving();
    $('#chainNow').textContent = $('#nosections').checked ? 'sections off'
      : on ? `looping ${on.label} (${on.mode})`
      : out ? `leaving ${out} at the exit`
      : chain.playing() ? (chain.armed() ? 'heading for the exit' : 'playing through') : 'idle';
    const badge = (on && on.label) || out || '';
    if (badge !== lit) { lit = badge; beats.paintMarks(); }
    const at = barOf(held, g);
    $('#where').textContent = !at ? 'no grid'
      : at.bar > 0 ? `bar ${at.bar} · beat ${at.beat}` : 'before bar 1';
    beats.follow(g ? Math.floor((held - g.off) / g.beat) : -1);
  }


  const beats = initBeats({
    host: $('#bars'), audio, tempo, fmt,
    duration: () => duration,
    samples: () => ({ mono, rate }),
    focus: t => { centre(t); render(); },
    looping: () => $('#loop').value !== 'off',
    fade: () => ($('#loop').value === 'fade' ? Math.max(0, +$('#fade').value) / 1000 : 0),
    seamless: (from, to) => {
      const edges = $('#loop').value;
      return ['both', 'head', 'tail'].includes(edges)
        && seam.start(from, to, Math.max(0, +$('#fade').value) / 1000, edges)
        && (($('#play').innerHTML = '&#10073;&#10073;'), requestAnimationFrame(frame), true);
    },
    stopLoop: () => { seam.stop(); chain.stop(); },
    runFrom: t => playOn(t),
    marks: () => ($('#nosections').checked
      ? { loops: [], exits: [], entries: [] }
      : { ...cut(), skipped: parts.state(cut().parts).filter(p => p.done),
          active: chain.looping() || (chain.leaving() ? { label: chain.leaving() } : null) }),
  });

  const refreshGrid = () => { saveGrid(fileName); beats.rebuild(); metro.sync(); render(); };
  const shiftGrid = by => { $('#off').value = fmt(parseTime($('#off').value || '0') + by); refreshGrid(); };

  const seam = initSeamless({ audio, buffer: () => pcm });
  const cut = () => {
    const g = tempo();
    if (!g) return { loops: [], exits: [], entries: [], parts: [], bad: [] };
    return parseSections($('#sections').value, { per: g.per, barStart: g.off,
      barLength: g.bar, beatLength: g.beat, bars: Math.ceil((duration - g.off) / g.bar) });
  };
  const parts = initParts({ host: $('#parts'), onChange: () => {
    const here = parts.at(cut().parts, clock());
    if (chain.playing() && here && here.done) chain.next();
    beats.paintMarks(); render();
  } });
  const chain = initChain({ buffer: () => pcm, plan: cut,
    parts: () => parts.state(cut().parts),
    crossfade: () => Math.max(0, +$('#fade').value) / 1000,
    rig: () => { audio.pause(); const gear = mixer(audio); open(audio); return gear; } });
  const clock = () => (chain.playing() ? chain.position()
    : seam.playing() ? seam.position() : audio.currentTime);

  const metro = initMetronome({ audio, tempo, on: () => $('#metro').checked,
                                until: () => beats.limit() });

  const key = () => 'markers:' + fileName;
  const save = () => { try { localStorage.setItem(key(), JSON.stringify(markers)); } catch (e) {} };
  const load = () => { try { markers = JSON.parse(localStorage.getItem(key())) || []; } catch (e) { markers = []; } };

  function sortMarks() {
    const keep = markers[sel];
    markers.sort((a, b) => a.t - b.t);
    sel = keep ? markers.indexOf(keep) : -1;
  }

  function commit() { sortMarks(); save(); renderList(); render(); }

  function addMarker(t) {
    if (!duration) return;
    markers.push({ t: clamp(t, 0, duration), label: '' });
    sel = markers.length - 1;
    commit();
  }

  function renderList() {
    const rows = $('#rows');
    rows.textContent = '';
    $('#empty').style.display = markers.length ? 'none' : 'block';
    markers.forEach((m, i) => {
      const tr = document.createElement('tr');
      if (i === sel) tr.className = 'on';
      const n = document.createElement('td'); n.className = 'n'; n.textContent = i + 1;
      const tc = document.createElement('td'); const ti = document.createElement('input');
      ti.className = 't'; ti.value = fmt(m.t); tc.append(ti);
      const lc = document.createElement('td'); const li = document.createElement('input');
      li.className = 'l'; li.value = m.label || ''; li.placeholder = 'label'; lc.append(li);
      const ac = document.createElement('td'); ac.className = 'a';
      const go = document.createElement('button'); go.textContent = 'go';
      const del = document.createElement('button'); del.className = 'del'; del.textContent = '×';
      ac.append(go, del);

      ti.onchange = () => {
        const v = parseTime(ti.value);
        if (isFinite(v)) { m.t = clamp(v, 0, duration); sel = i; commit(); } else ti.value = fmt(m.t);
      };
      li.oninput = () => { m.label = li.value; save(); render(); };
      go.onclick = () => { sel = i; audio.currentTime = m.t; centre(m.t); commit(); };
      del.onclick = () => { markers.splice(i, 1); sel = -1; commit(); };
      tr.onclick = e => { if (e.target === tr || e.target === n) { sel = i; commit(); } };

      tr.append(n, tc, lc, ac);
      rows.append(tr);
    });
  }

  function payload() {
    return JSON.stringify({
      file: fileName,
      duration: +duration.toFixed(3),
      markers: markers.map(m => ({ t: +m.t.toFixed(3), time: fmt(m.t), label: m.label || '' })),
    }, null, 2);
  }

  async function ingest(buf, label) {
    $('#file').textContent = 'decoding ' + label;
    audio.src = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
    const ac = new AudioContext();
    const ab = await ac.decodeAudioData(buf);
    ac.close();
    pcm = ab;
    rate = ab.sampleRate;
    duration = ab.duration;
    fileName = label;
    mono = new Float32Array(ab.length);
    for (let c = 0; c < ab.numberOfChannels; c++) {
      const d = ab.getChannelData(c);
      for (let i = 0; i < d.length; i++) if (Math.abs(d[i]) > Math.abs(mono[i])) mono[i] = d[i];
    }
    buildMip();
    view = { start: 0, dur: duration };
    sel = -1;
    load();
    $('#file').textContent = label;
    $('#stat').textContent = fmt(duration) + ' · ' + rate + ' Hz · ' + ab.numberOfChannels + 'ch';
    renderList();
    render();
    beats.adopt(label);
    loadGrid(fileName);
    seed = await seedScript();
    $('#sections').value = loadScript(fileName, seed);
    beats.rebuild(); retune(); render();
  }

  async function open(url, label) {
    $('#file').textContent = 'loading ' + label;
    const res = await fetch(url);
    if (!res.ok) throw new Error(res.status + ' ' + res.statusText);
    await ingest(await res.arrayBuffer(), label);
  }

  function zoomTo(nd, anchor) {
    const f = clamp((anchor - view.start) / view.dur, 0, 1);
    view.dur = clamp(nd, .05, duration || 1);
    view.start = clamp(anchor - f * view.dur, 0, Math.max(0, duration - view.dur));
  }

  function centre(t) {
    view.start = clamp(t - view.dur / 2, 0, Math.max(0, duration - view.dur));
  }

  const tAt = (c, e, start, dur) =>
    start + (e.clientX - c.getBoundingClientRect().left) / c.clientWidth * dur;

  wave.addEventListener('pointerdown', e => {
    if (!duration) return;
    wave.setPointerCapture(e.pointerId);
    const t = tAt(wave, e, view.start, view.dur), grab = view.dur / wave.clientWidth * 5;
    const hit = markers.findIndex(m => Math.abs(m.t - t) < grab);
    if (hit >= 0) { sel = hit; drag = 'marker'; renderList(); render(); return; }
    drag = 'seek';
    beats.release();
    seam.stop();
    chain.stop();
    audio.currentTime = clamp(t, 0, duration);
    render();
  });

  wave.addEventListener('pointermove', e => {
    if (!drag) return;
    const t = clamp(tAt(wave, e, view.start, view.dur), 0, duration);
    if (drag === 'marker') markers[sel].t = t; else audio.currentTime = t;
    render();
  });

  wave.addEventListener('pointerup', () => { if (drag === 'marker') commit(); drag = null; });

  wave.addEventListener('wheel', e => {
    if (!duration) return;
    e.preventDefault();
    if (e.shiftKey) view.start = clamp(view.start + e.deltaY / wave.clientWidth * view.dur,
                                       0, Math.max(0, duration - view.dur));
    else zoomTo(view.dur * Math.exp(e.deltaY * .0015), tAt(wave, e, view.start, view.dur));
    render();
  }, { passive: false });

  function moveView(e) {
    if (!duration) return;
    centre(tAt(over, e, 0, duration));
    render();
  }
  over.addEventListener('pointerdown', e => { odrag = true; over.setPointerCapture(e.pointerId); moveView(e); });
  over.addEventListener('pointermove', e => { if (odrag) moveView(e); });
  over.addEventListener('pointerup', () => { odrag = false; });

  const inPlan = () => {
    if ($('#nosections').checked) return false;
    const { loops, exits } = cut();
    return loops.length > 0 || exits.length > 0;
  };

  function playOn(at) {
    beats.release(); seam.stop(); chain.stop(); mixer(audio);
    if (inPlan() && chain.start(at)) {
      $('#play').innerHTML = '&#10073;&#10073;';
      requestAnimationFrame(frame);
      return;
    }
    audio.currentTime = Math.max(0, Math.min(at, duration - 0.01));
    audio.play();
  }

  const toggle = () => {
    const at = clock();
    const busy = chain.playing() || seam.playing() || !audio.paused;
    beats.release(); seam.stop(); chain.stop(); audio.pause();
    if (!busy) { playOn(at); return; }
    audio.currentTime = Math.max(0, Math.min(at, duration - 0.01));
    $('#play').innerHTML = '&#9654;';
    render();
  };
  function frame() {
    beats.check();
    if (audio.paused && !seam.playing() && !chain.playing()) return;
    const t = clock();
    if (t > view.start + view.dur * .92 || t < view.start) centre(t);
    render(); requestAnimationFrame(frame);
  }
  audio.onplay = () => {
    $('#play').innerHTML = '&#10073;&#10073;'; metro.sync(); requestAnimationFrame(frame);
  };
  audio.onpause = () => { $('#play').innerHTML = '&#9654;'; metro.stop(); render(); };
  audio.onseeked = () => { metro.sync(); render(); };

  $('#play').onclick = toggle;
  $('#add').onclick = () => addMarker(audio.currentTime);
  $('#addAt').onclick = () => {
    const v = parseTime($('#at').value);
    if (isFinite(v)) { addMarker(v); $('#at').value = ''; }
  };
  $('#at').onkeydown = e => { if (e.key === 'Enter') $('#addAt').click(); };
  $('#zin').onclick = () => { zoomTo(view.dur / 1.6, audio.currentTime); render(); };
  $('#zout').onclick = () => { zoomTo(view.dur * 1.6, audio.currentTime); render(); };
  $('#zfit').onclick = () => { view = { start: 0, dur: duration || 1 }; render(); };
  $('#fill').onclick = () => {
    const times = gridTimes(), g = tempo();
    if (!times.length) return;
    markers = times.map(t => {
      const rel = (t - g.off) / g.bar;
      const on = Math.abs(rel - Math.round(rel)) < 1e-6 && rel > -1e-6;
      return { t, label: on ? String(Math.round(rel) + 1) : '' };
    });
    sel = -1;
    commit();
  };
  $('#snap').onclick = () => {
    const times = gridTimes();
    if (!times.length) return;
    markers.forEach(m => {
      m.t = times.reduce((a, b) => Math.abs(b - m.t) < Math.abs(a - m.t) ? b : a, times[0]);
    });
    markers = markers.sort((a, b) => a.t - b.t).filter((m, i, a) => !i || m.t - a[i - 1].t > 1e-4);
    sel = -1;
    commit();
  };
  for (const id of ['#bpm', '#off', '#div', '#per', '#show'])
    $(id).oninput = refreshGrid;

  $('#metro').onchange = metro.sync;
  $('#runChain').onclick = () => playOn(clock());
  $('#nosections').onchange = () => beats.paintMarks();
  $('#nextChain').onclick = () => chain.next();
  function retune() {
    const { bad, parts: list } = cut();
    $('#chainBad').textContent = bad.length ? `line ${bad[0].n}: ${bad[0].why}` : '';
    parts.render(list.map(p => p.name)); beats.paintMarks();
  }
  $('#sections').oninput = () => { saveScript(fileName, $('#sections').value, seed); retune(); };
  const playRange = () => {
    const r = beats.playBars(+$('#barA').value, +$('#barB').value);
    if (r) { $('#barA').value = r.lo; $('#barB').value = r.hi; }
  };
  $('#playRange').onclick = playRange;
  for (const id of ['#barA', '#barB']) $(id).onkeydown = e => { if (e.key === 'Enter') playRange(); };
  for (const b of $('#nudge').children) b.onclick = () => shiftGrid(+b.dataset.ms / 1000);

  $('#copy').onclick = () => navigator.clipboard.writeText(payload());
  $('#exp').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([payload()], { type: 'application/json' }));
    a.download = fileName.replace(/\.[^.]+$/, '') + '.markers.json';
    a.click();
  };
  $('#clr').onclick = () => { if (confirm('Remove all markers?')) { markers = []; sel = -1; commit(); } };
  $('#pick').onchange = async e => {
    const f = e.target.files[0];
    if (f) await ingest(await f.arrayBuffer(), f.name);
  };
  $('#imp').onchange = async e => {
    const f = e.target.files[0];
    if (!f) return;
    const raw = JSON.parse(await f.text());
    const list = Array.isArray(raw) ? raw : raw.markers || [];
    if (raw.bpm) { $('#bpm').value = raw.bpm; saveGrid(fileName); }
    markers = list.map(m => typeof m === 'number'
      ? { t: m, label: '' }
      : { t: m.t ?? parseTime(m.time), label: m.label || '' }).filter(m => isFinite(m.t));
    sel = -1;
    commit();
    if (markers.length) $('#off').value = fmt(markers[0].t);
  };

  addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT') { if (e.key === 'Escape') e.target.blur(); return; }
    const k = e.key.toLowerCase();
    if (k === ' ') { e.preventDefault(); toggle(); }
    else if (k === 'm') { e.preventDefault(); addMarker(audio.currentTime); }
    else if (k === 'arrowleft' || k === 'arrowright') {
      e.preventDefault();
      const d = (e.shiftKey ? .1 : 1) * (k === 'arrowleft' ? -1 : 1);
      audio.currentTime = clamp(audio.currentTime + d, 0, duration);
      render();
    } else if (k === 'home') { audio.currentTime = 0; render(); }
    else if (k === 'delete' || k === 'backspace') {
      if (sel >= 0) { markers.splice(sel, 1); sel = -1; commit(); }
    } else if (k === '+' || k === '=') { zoomTo(view.dur / 1.6, audio.currentTime); render(); }
    else if (k === '-') { zoomTo(view.dur * 1.6, audio.currentTime); render(); }
    else if (k === '[' || k === ']') {
      shiftGrid((k === '[' ? -1 : 1) * (e.shiftKey ? 0.01 : 0.001));
    }
  });

  addEventListener('resize', render);

  render();
  open(DEFAULT, DEFAULT.split('/').pop()).catch(err => {
    $('#file').textContent = 'open a wav';
    $('#stat').textContent = String(err.message || err);
  });
}
