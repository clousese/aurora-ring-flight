// audio.js — fully synthesised WebAudio: engine hum tied to throttle,
// ring chimes, warning beeps, touchdown thud and UI clicks. No files.

export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let noiseGain = null;
  let muted = false;
  let lastWarn = 0;

  function ensure() {
    if (ctx) {
      if (ctx.state === "suspended") ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.55;
    master.connect(ctx.destination);

    // Engine: two detuned saws through a lowpass, plus prop wash noise.
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 520;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc = ctx.createOscillator();
    engineOsc.type = "sawtooth";
    engineOsc.frequency.value = 58;
    engineOsc2 = ctx.createOscillator();
    engineOsc2.type = "square";
    engineOsc2.frequency.value = 117;
    const g2 = ctx.createGain();
    g2.gain.value = 0.35;
    engineOsc.connect(filter);
    engineOsc2.connect(g2).connect(filter);
    filter.connect(engineGain).connect(master);
    engineOsc.start();
    engineOsc2.start();

    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04; // brownish
      data[i] = last * 3.2;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = "bandpass";
    noiseFilter.frequency.value = 900;
    noiseGain = ctx.createGain();
    noiseGain.gain.value = 0;
    noise.connect(noiseFilter).connect(noiseGain).connect(master);
    noise.start();
    return true;
  }

  function tone(freq, dur, type = "sine", vol = 0.22, slideTo = null, delay = 0) {
    if (!ensure()) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  return {
    unlock() { ensure(); },
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.55;
      return muted;
    },
    engine(throttle, speedKt, running) {
      if (!ctx) return;
      const t = ctx.currentTime;
      const rpm = running ? 52 + throttle * 96 + speedKt * 0.08 : 0;
      engineOsc.frequency.setTargetAtTime(Math.max(rpm, 30), t, 0.08);
      engineOsc2.frequency.setTargetAtTime(Math.max(rpm * 2.01, 60), t, 0.08);
      engineGain.gain.setTargetAtTime(running ? 0.05 + throttle * 0.11 : 0, t, 0.12);
      noiseGain.gain.setTargetAtTime(running ? 0.012 + speedKt * 0.00035 : 0, t, 0.15);
    },
    ring() {
      tone(880, 0.34, "sine", 0.24);
      tone(1318, 0.42, "sine", 0.2, null, 0.09);
      tone(1760, 0.5, "triangle", 0.14, null, 0.18);
    },
    warn() {
      const now = performance.now();
      if (now - lastWarn < 650) return;
      lastWarn = now;
      tone(1180, 0.14, "square", 0.07);
    },
    thud(hard = false) {
      tone(hard ? 58 : 84, hard ? 0.5 : 0.3, "sine", 0.4, 34);
      tone(190, 0.12, "triangle", 0.12, 90);
    },
    crash() {
      tone(120, 0.9, "sawtooth", 0.3, 28);
      tone(64, 1.1, "sine", 0.42, 24, 0.05);
    },
    click() { tone(660, 0.07, "triangle", 0.12); },
    fanfare() {
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.5, "triangle", 0.2, null, i * 0.14));
    },
  };
}
