// playSound: every sound in Teluk Senja is synthesized with WebAudio —
// short filtered blips and thumps, no audio files. The context is created
// on the first user gesture (browsers block sound before that).

let ctx = null;
let muted = false;

/** ensureAudioContext(): lazily create the shared AudioContext. */
export function ensureAudioContext() {
  if (!ctx) {
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      ctx = null;
    }
  }
  if (ctx && ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** setMuted(m): silence all sounds; returns the new state. */
export function setMuted(m) {
  muted = m;
  return muted;
}

/** isMuted(): current mute state, for the sound button label. */
export function isMuted() {
  return muted;
}

/**
 * playSound(name): one named effect. chop = woody knock, build = hammer
 * tap, coin = bright ding, harvest = soft chime, complete = little fanfare,
 * click = UI tick, warn = low buzz, fish = plip.
 */
export function playSound(name) {
  if (muted) return;
  const ac = ensureAudioContext();
  if (!ac) return;
  const now = ac.currentTime;
  const playTone = (freq, dur, type, gain, when = 0, slideTo = null) => {
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now + when);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + when + dur);
    g.gain.setValueAtTime(gain, now + when);
    g.gain.exponentialRampToValueAtTime(0.001, now + when + dur);
    osc.connect(g).connect(ac.destination);
    osc.start(now + when);
    osc.stop(now + when + dur + 0.02);
  };
  switch (name) {
    case 'chop':
      playTone(180, 0.09, 'square', 0.12, 0, 90);
      break;
    case 'build':
      playTone(320, 0.07, 'square', 0.10, 0, 200);
      playTone(480, 0.06, 'square', 0.06, 0.05);
      break;
    case 'coin':
      playTone(880, 0.12, 'sine', 0.12);
      playTone(1320, 0.18, 'sine', 0.10, 0.08);
      break;
    case 'harvest':
      playTone(660, 0.10, 'triangle', 0.10);
      playTone(990, 0.14, 'triangle', 0.08, 0.07);
      break;
    case 'complete':
      playTone(523, 0.12, 'triangle', 0.12);
      playTone(659, 0.12, 'triangle', 0.12, 0.10);
      playTone(784, 0.22, 'triangle', 0.12, 0.20);
      break;
    case 'click':
      playTone(700, 0.04, 'square', 0.05);
      break;
    case 'warn':
      playTone(160, 0.25, 'sawtooth', 0.10, 0, 110);
      break;
    case 'fish':
      playTone(500, 0.08, 'sine', 0.08, 0, 900);
      break;
    case 'arrive':
      playTone(392, 0.12, 'triangle', 0.10);
      playTone(523, 0.18, 'triangle', 0.10, 0.10);
      break;
    default:
      playTone(440, 0.06, 'sine', 0.06);
  }
}

/** playEventSound(type): map a sim event to its sound. */
export function playEventSound(type) {
  const map = {
    chop: 'chop', build: 'build', coins: 'coin', harvest: 'harvest',
    complete: 'complete', fish: 'fish', planks: 'build', leave: 'warn',
  };
  playSound(map[type] ?? 'click');
}
