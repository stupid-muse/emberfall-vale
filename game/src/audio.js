// Emberfall Vale — sound, synthesised live with WebAudio. No audio files:
// every effect is a few oscillators shaped in code, so the game ships no
// samples and loads nothing over the network.
export function createAudio() {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (!ctx) {
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
      } catch {
        ctx = null;
      }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  function tone(freq, dur, type, vol, slideTo, delay = 0) {
    const c = ensure();
    if (!c || muted) return;
    const t0 = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }
  function noise(dur, vol, lowpass, delay = 0) {
    const c = ensure();
    if (!c || muted) return;
    const t0 = c.currentTime + delay;
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buf;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = c.createGain();
    gain.gain.value = vol;
    src.connect(filter).connect(gain).connect(c.destination);
    src.start(t0);
  }

  return {
    unlock() { ensure(); },
    setMuted(value) { muted = value; },
    isMuted() { return muted; },
    chop() { noise(0.09, 0.5, 900); tone(140, 0.08, 'triangle', 0.25, 70); },
    pickup() { tone(660, 0.09, 'sine', 0.22, 990); },
    build() { tone(220, 0.12, 'triangle', 0.3, 330); tone(330, 0.14, 'triangle', 0.25, 440, 0.09); },
    eat() { tone(420, 0.08, 'sine', 0.2, 300); tone(520, 0.08, 'sine', 0.18, 380, 0.09); },
    cook() { noise(0.25, 0.25, 2400); tone(880, 0.12, 'sine', 0.15, 1320, 0.1); },
    hurt() { tone(160, 0.22, 'sawtooth', 0.3, 60); noise(0.15, 0.4, 500); },
    wolfDown() { tone(300, 0.3, 'sawtooth', 0.25, 90); },
    dawn() { tone(523, 0.25, 'sine', 0.18); tone(659, 0.25, 'sine', 0.18, null, 0.12); tone(784, 0.4, 'sine', 0.18, null, 0.24); },
    dusk() { tone(392, 0.3, 'sine', 0.2, 330); tone(311, 0.5, 'sine', 0.18, 262, 0.15); },
    howl() { tone(620, 0.9, 'sine', 0.12, 880); tone(620, 0.7, 'sine', 0.08, 520, 0.9); },
    gameOver() { tone(330, 0.4, 'triangle', 0.25, 220); tone(220, 0.6, 'triangle', 0.25, 147, 0.35); },
  };
}
