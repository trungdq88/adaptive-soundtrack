const LOOKAHEAD = 0.2;
const PUMP = 40;
const SLIP = 0.03;

export function initMetronome({ audio, tempo, on, until }) {
  let ac = null;
  let timer = null;
  let cursor = 0;
  let anchor = null;
  let live = [];

  function click(at, accent) {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'square';
    osc.frequency.value = accent ? 1800 : 1150;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(accent ? 0.32 : 0.16, at + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.045);
    osc.connect(gain).connect(ac.destination);
    osc.start(at);
    osc.stop(at + 0.06);
    live.push(osc);
    osc.onended = () => { live = live.filter(o => o !== osc); };
  }

  function pump() {
    const g = tempo();
    if (!g || audio.paused || !on()) return;
    const now = audio.currentTime;
    const rate = audio.playbackRate || 1;
    if (!anchor || Math.abs((now - anchor.media) - (ac.currentTime - anchor.ctx) * rate) > SLIP) {
      anchor = { media: now, ctx: ac.currentTime };
    }
    if (cursor < now) cursor = now;
    const cap = until ? until() : Infinity;
    let i = Math.ceil((cursor - g.off) / g.beat);
    for (let t = g.off + i * g.beat; t <= now + LOOKAHEAD; i++, t = g.off + i * g.beat) {
      if (t >= cap - 1e-3) break;
      if (t < now) continue;
      const at = anchor.ctx + (t - anchor.media) / rate - (ac.outputLatency || ac.baseLatency || 0);
      click(Math.max(ac.currentTime, at), ((i % g.per) + g.per) % g.per === 0);
      cursor = t + 1e-4;
    }
  }

  function silence() {
    for (const osc of live) { try { osc.stop(); } catch (e) {} }
    live = [];
  }

  function stop() {
    clearInterval(timer);
    timer = null;
    silence();
  }

  function sync() {
    if (!on() || audio.paused) { stop(); return; }
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
    silence();
    anchor = null;
    cursor = audio.currentTime;
    if (!timer) timer = setInterval(pump, PUMP);
  }

  return { sync, stop };
}
