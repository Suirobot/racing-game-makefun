// Synthesised sound, no audio files: a two-oscillator engine whose pitch
// follows the player's speed, a filtered-noise skid while drifting, and short
// beeps for the countdown and the finish. Everything is created lazily on the
// first user gesture and every call is safe when the AudioContext is absent.

export function makeAudio() {
  let ctx = null;
  let engine = null;
  let engineGain = null;
  let skidGain = null;

  function ensure() {
    if (ctx !== null) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineGain.connect(ctx.destination);
      engine = ctx.createOscillator();
      engine.type = 'sawtooth';
      const sub = ctx.createOscillator();
      sub.type = 'square';
      const subGain = ctx.createGain();
      subGain.gain.value = 0.4;
      sub.connect(subGain);
      subGain.connect(engineGain);
      engine.connect(engineGain);
      engine.start();
      sub.start();
      engine._sub = sub;
      // Skid: looped noise through a band-pass, silent unless drifting.
      const len = ctx.sampleRate;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 900;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      noise.connect(band);
      band.connect(skidGain);
      skidGain.connect(ctx.destination);
      noise.start();
      return true;
    } catch {
      ctx = null;
      return false;
    }
  }

  function beep(freq, seconds, when = 0) {
    if (!ensure()) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + seconds);
  }

  return {
    /** Call from a click or key press so the browser lets the context run. */
    unlock() { if (ensure() && ctx.state === 'suspended') ctx.resume(); },
    /** Per-frame: engine pitch and skid volume from the player's car. */
    update(car, racing) {
      if (ctx === null || !racing) {
        if (engineGain) engineGain.gain.value = 0;
        if (skidGain) skidGain.gain.value = 0;
        return;
      }
      const speed = Math.abs(car.speed);
      const freq = 55 + speed * 0.42;
      engine.frequency.value = freq;
      if (engine._sub) engine._sub.frequency.value = freq / 2;
      engineGain.gain.value = Math.min(0.05, 0.012 + speed * 0.00006);
      skidGain.gain.value = car.drifting ? 0.05 : 0;
    },
    countBeep(final) { beep(final ? 880 : 440, final ? 0.35 : 0.14); },
    finishJingle() { beep(523, 0.16); beep(659, 0.16, 0.15); beep(784, 0.3, 0.3); },
  };
}
