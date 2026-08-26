# Adaptive music from a single master

One continuous music track, a text script marking where it may loop and where it may leave,
and a Web Audio scheduler that crossfades the joins. The score holds on the section it is in
until the game says that section is done, then plays on to the next legal exit and lands on the
next section. No stems, no cuts.

Extracted from [Survive 10 Waves](https://www.survive10waves.com). `lib/` is the shipping
engine, unmodified.

## Run

```sh
python3 -m http.server 8000
```

- `index.html` — the demo. Press **play**, then **next section** to release each section.
- `authoring/markers.html` — the tool the script is written in.

## Script

One arrangement is one text file. `loops.txt` is the shipping one.

| Line | Means |
|---|---|
| `--combat1--` | Names a part. Parts after the first must follow a loop line. |
| `[35-58: blend]` | Bars 35–58 loop until released. |
| `[25-28: tail: 500]` | …with a 500 ms crossfade instead of the default. |
| `42:exit` | The music may leave at the end of bar 42. |
| `59:entry` | It may land at the top of bar 59. |
| `19:exit:head:250` | An exit with its own join shape and length. |
| `98.3` | Bar 98, beat 3. Valid anywhere a bar is. |
| `// …` | Comment to end of line. |

Join shapes, for both loops and exits:

| Mode | Crossfade sits |
|---|---|
| `hard` | nowhere — 20 ms de-click only |
| `fade` | on the slice itself; it eases in and out |
| `head` | before the loop start; the downbeat lands clean |
| `tail` | after the loop end; the last beat plays clean |
| `blend` | half either side of the loop point (default) |

`head-blend`, `tail-blend` and `blend-both` are accepted as aliases. Max crossfade 8000 ms.
The bar after every loop is an entry whether or not you write one. Two voices overlap at each
join, ramped on cosine curves so the level holds flat across it.

## Use

```js
import { SpecialWave } from './lib/specialwave.js';

const wave = new SpecialWave({
  track: 'music/score.m4a',        // or { buffer } if you decoded it yourself
  script: await (await fetch('loops.txt')).text(),
  grid: { bpm: 80, start: 14.925, per: 4 },   // first downbeat in seconds
  crossfade: 0.4,
  rig: () => ({ ac: audioContext, gain: musicBus }),
  onPartStart: (name) => director.enter(name),
  onBar: ({ bar }) => director.bar(bar),
});
await wave.load();
wave.play(0);

wave.markDone('combat1');   // when the game says that section is over
```

| | |
|---|---|
| `load()` `play(from)` `stop()` | transport |
| `markDone(name)` | release a section; arms the exit, idempotent |
| `reset()` `clearDone(name)` `isDone(name)` | done-set |
| `part` `parts` `where` `time` `bar` `beat` `playing` | position |
| `sincePart()` | seconds the current part has sounded — use this, not `time`, since parts loop |
| `onPartStart` `onPartEnd` `onBeat` `onBar` `onFinish` | events |

`lib/clock.js` wraps the player behind `openClock({ music, onEvent })` and gives you a
`silentClock` with the same interface that runs the same script with no audio — for when the
track has not decoded yet, or is muted.

## Layout

| | |
|---|---|
| `lib/sections.js` | script parser |
| `lib/chain.js` | scheduler — lookahead, voices, envelopes, arming |
| `lib/specialwave.js` | the player |
| `lib/clock.js` | audio clock and its silent twin |
| `authoring/` | the marker tool |
| `demo/` | the demo page only |
| `loops.txt` `music/` | the shipping arrangement and its master |

## Limits

- Horizontal only. One master, one intensity — no stems to thin out.
- The master is decoded whole and held. This one is 8.6 MB / 138 MB in RAM.
- Too few exits and the player waits after winning; too many and the loop never establishes.
- A loop running out straight into another loop's first bar is the one join not shaped for you.

Code is yours to take. The music is not — `music/` is under copyright and included so the demo
runs; swap in your own track.
