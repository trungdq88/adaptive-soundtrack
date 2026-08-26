let ac = null;
let gain = null;
let source = null;

export function mixer(audio) {
  if (!ac) {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    gain = ac.createGain();
    gain.connect(ac.destination);
  }
  if (ac.state === 'suspended') ac.resume();
  if (!source) {
    try {
      source = ac.createMediaElementSource(audio);
      source.connect(gain);
    } catch (e) {
      source = null;
    }
  }
  return { ac, gain };
}

export function open(audio) {
  const { ac: ctx, gain: g } = mixer(audio);
  g.gain.cancelScheduledValues(ctx.currentTime);
  g.gain.setValueAtTime(1, ctx.currentTime);
}

const FLOOR = 0.0001;

export function shape(audio, seconds, rise, fall) {
  const { ac: ctx, gain: g } = mixer(audio);
  const now = ctx.currentTime;
  const span = Math.max(0, seconds);
  const end = now + span;
  const up = Math.min(Math.max(0, rise), span / 2);
  const down = Math.min(Math.max(0, fall), span / 2);
  g.gain.cancelScheduledValues(now);
  if (up > 0) {
    g.gain.setValueAtTime(FLOOR, now);
    g.gain.exponentialRampToValueAtTime(1, now + up);
  } else {
    g.gain.setValueAtTime(1, now);
  }
  g.gain.setValueAtTime(1, Math.max(now + up, end - down));
  if (down > 0) g.gain.exponentialRampToValueAtTime(FLOOR, end);
  else g.gain.setValueAtTime(FLOOR, end);
}
