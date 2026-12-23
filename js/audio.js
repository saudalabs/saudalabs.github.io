/*!
 * SaudaLabs — shared audio
 *
 * One AudioContext for the whole page and zero audio files. Every sound is an
 * oscillator or a burst of noise wearing a tiny envelope as a hat.
 *
 * Hello, source reader! You opened the dev tools on a website that makes people
 * play a game before it loads. We are going to get along just fine.
 */
window.SaudaAudio = (() => {
  'use strict';

  const MUTE_KEY = 'saudalabs_muted';
  const VOLUME_KEY = 'saudalabs_volume';
  const PRESET_KEY = 'saudalabs_audio_preset';

  /* Three knobs from 0 to 1, like in osu!: everything, the music, the effects.
     Ears are not linear, so the knobs are squared:
       low    = 0.42 -> ~0.176 master gain (soft & headphone-friendly DEFAULT!)
       normal = 0.78 -> ~0.608 master gain */
  const PRESETS = { mute: 0, low: 0.42, normal: 0.78 };
  const volume = { master: PRESETS.low, music: 0.8, fx: 0.8 };
  let muted = false;
  let preset = 'low';
  const listeners = new Set();

  // Always start on gentle Low unless the visitor explicitly changed their preference before.
  try {
    const saved = JSON.parse(localStorage.getItem(VOLUME_KEY));
    if (saved && typeof saved === 'object') {
      if (typeof saved.music === 'number') volume.music = Math.max(0, Math.min(1, saved.music));
      if (typeof saved.fx === 'number') volume.fx = Math.max(0, Math.min(1, saved.fx));
    }
    const savedPreset = localStorage.getItem(PRESET_KEY);
    if (savedPreset) {
      preset = savedPreset;
      muted = savedPreset === 'mute';
      if (saved && typeof saved.master === 'number' && saved.master > 0) volume.master = Math.min(1, saved.master);
      else if (savedPreset === 'normal') volume.master = PRESETS.normal;
    }
  } catch (_) { /* factory settings: gentle Low it is */ }
  const gainOf = { master: v => v * v, music: v => (v * v) / 0.64, fx: v => (v * v) / 0.64 };

  function emit() {
    listeners.forEach(fn => { try { fn({ muted, preset, volume: { ...volume } }); } catch (_) {} });
  }

  function inferPreset() {
    if (muted || volume.master <= 0.01) return 'mute';
    return volume.master >= 0.6 ? 'normal' : 'low';
  }

  let ctx = null;
  let bus = null;    // every sound ends up here, after passing through its lane
  const lanes = { music: null, fx: null };
  let filter = null; // low-pass on the way out; Act 2 closes it so the world sounds frozen
  let noise = null;  // one second of white noise, recycled by every whoosh, hat and crackle

  /* Browsers only allow sound after a click, so the context is born on first use. */
  function wake() {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    if (!ctx) {
      ctx = new Ctor();
      bus = ctx.createGain();
      bus.gain.value = muted ? 0 : gainOf.master(volume.master);
      for (const name of Object.keys(lanes)) {
        lanes[name] = ctx.createGain();
        lanes[name].gain.value = gainOf[name](volume[name]);
        lanes[name].connect(bus);
      }
      filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 20000;
      const limiter = ctx.createDynamicsCompressor(); // seatbelt for 24 cards shattering at once
      bus.connect(filter).connect(limiter).connect(ctx.destination);

      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  /* Shared envelope: optional attack, then an exponential fall to silence. */
  function envelope(t, peak, dur, attack) {
    const amp = ctx.createGain();
    if (attack) {
      amp.gain.setValueAtTime(0.001, t);
      amp.gain.linearRampToValueAtTime(peak, t + attack);
    } else {
      amp.gain.setValueAtTime(peak, t);
    }
    amp.gain.exponentialRampToValueAtTime(0.001, t + dur);
    return amp;
  }

  /* Pitched sound. `f` is [start, [freq, seconds], …]; `t` is absolute context time. */
  function blip({ type = 'sine', f, g, d, t = ctx.currentTime, attack = 0, out = lanes.fx }) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(f[0], t);
    for (let i = 1; i < f.length; i++) osc.frequency.exponentialRampToValueAtTime(f[i][0], t + f[i][1]);
    osc.connect(envelope(t, g, d, attack)).connect(out);
    osc.start(t);
    osc.stop(t + d + 0.02);
  }

  /* Unpitched sound: the same idea, but with filtered noise. */
  function hiss({ type = 'bandpass', f, q = 1, g, d, t = ctx.currentTime, attack = 0, out = lanes.fx }) {
    const src = ctx.createBufferSource();
    const band = ctx.createBiquadFilter();
    src.buffer = noise;
    src.loop = true;
    band.type = type;
    band.Q.value = q;
    band.frequency.setValueAtTime(f[0], t);
    for (let i = 1; i < f.length; i++) band.frequency.exponentialRampToValueAtTime(f[i][0], t + f[i][1]);
    src.connect(band).connect(envelope(t, g, d, attack)).connect(out);
    src.start(t, Math.random() * 0.5);
    src.stop(t + d + 0.02);
  }

  const recipes = {
    burn(now) {
      hiss({ f: [520, [1450, 0.16], [280, 0.42]], q: 1.4, g: 0.25, d: 0.44, attack: 0.04, t: now });
      for (let i = 0; i < 6; i++) {
        hiss({ type: 'highpass', f: [1900 + Math.random() * 2200], g: 0.16, d: 0.034, t: now + 0.03 + i * 0.052 + Math.random() * 0.025 });
      }
    },
    /* A burn played backwards: the roar swells, then a stone lands. */
    ignite(now) {
      hiss({ f: [260, [1500, 0.34]], q: 1.2, g: 0.2, d: 0.42, attack: 0.3, t: now });
      blip({ f: [120, [46, 0.12]], g: 0.4, d: 0.2, t: now + 0.34 });
    },
    freeze(now) {
      [1760, 2349, 3136].forEach((f, i) => blip({ f: [f, [f * 1.12, 0.14]], g: 0.095, d: 0.22, t: now + i * 0.025 }));
      const crack = now + 0.155;
      hiss({ type: 'highpass', f: [3200], g: 0.27, d: 0.24, t: crack });
      [2637, 3520, 4186, 2960].forEach((f, i) => blip({ type: 'triangle', f: [f, [f * 0.78, 0.14]], g: 0.08, d: 0.15, t: crack + i * 0.024 }));
    },
    sling(now) {
      blip({ type: 'triangle', f: [160, [480, 0.11], [110, 0.3]], g: 0.32, d: 0.32, t: now });
      hiss({ f: [400, [2000, 0.18]], g: 0.28, d: 0.22, t: now });
    },
    snap(now) { blip({ type: 'triangle', f: [210, [130, 0.1]], g: 0.14, d: 0.11, t: now }); },
    restore(now) { [440, 554.37, 659.25].forEach((f, i) => blip({ f: [f], g: 0.12, d: 0.22, t: now + i * 0.045 })); },
    hit(now, combo = 0) {
      const base = 520 + Math.min(420, combo * 14);
      blip({ f: [base, [base * 1.4, 0.07]], g: 0.3, d: 0.1, t: now });
      hiss({ type: 'highpass', f: [2600], g: 0.2, d: 0.04, t: now });
    },
    hammer(now, n = 0) {
      blip({ type: 'square', f: [1180 + n * 90, [760, 0.05]], g: 0.1, d: 0.08, t: now });
      hiss({ type: 'highpass', f: [4200], g: 0.16, d: 0.05, t: now });
    },
    zap(now) { blip({ type: 'sawtooth', f: [940, [190, 0.19]], g: 0.16, d: 0.2, t: now }); },
    bonk(now) { blip({ type: 'triangle', f: [330, [120, 0.14]], g: 0.4, d: 0.18, t: now }); },
    pop(now) { blip({ type: 'triangle', f: [180, [760, 0.09]], g: 0.3, d: 0.14, t: now }); },
    rattle(now, k = 0) {
      blip({ type: 'square', f: [240 + k * 420, [170 + k * 300, 0.05]], g: 0.07, d: 0.06, t: now });
      hiss({ type: 'highpass', f: [3000], g: 0.12, d: 0.035, t: now });
    },
    unlock(now) {
      hiss({ type: 'highpass', f: [2400], g: 0.3, d: 0.05, t: now });
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => blip({ type: 'triangle', f: [f], g: 0.2, d: 0.2, t: now + 0.05 + i * 0.06 }));
    },
    /* Somebody with a keyboard falls out of the sky… */
    fall(now) { blip({ f: [1100, [150, 0.4]], g: 0.16, d: 0.42, t: now }); hiss({ f: [2600, [320, 0.4]], q: 1.5, g: 0.22, d: 0.42, attack: 0.1, t: now }); },
    /* …and arrives. */
    land(now) { blip({ f: [150, [38, 0.25]], g: 0.7, d: 0.35, t: now }); hiss({ f: [900, [200, 0.2]], q: 0.7, g: 0.5, d: 0.25, t: now }); },
    tick(now) { blip({ f: [1500], g: 0.1, d: 0.03, t: now }); },
    /* An empty construction site at night. */
    cricket(now) { for (let i = 0; i < 9; i++) blip({ f: [4300 + (i % 3) * 60], g: 0.09, d: 0.035, t: now + Math.floor(i / 3) * 0.32 + (i % 3) * 0.05 }); },
    /* A sheep, according to a sawtooth. */
    baa(now, k = Math.random()) {
      const f = 300 + k * 130;
      blip({ type: 'sawtooth', f: [f, [f * 1.1, 0.05], [f * 0.94, 0.1], [f * 1.08, 0.15], [f * 0.92, 0.2], [f * 1.05, 0.25], [f * 0.8, 0.42]], g: 0.13, d: 0.44, attack: 0.04, t: now });
    },
    dodge(now) { blip({ f: [420, [900, 0.09]], g: 0.12, d: 0.11, t: now }); },
    /* Sad trombone. Four notes of pure disappointment. */
    lame(now) {
      [233.08, 220, 207.65].forEach((f, i) => blip({ type: 'sawtooth', f: [f, [f * 0.985, 0.26]], g: 0.2, d: 0.34, t: now + i * 0.32, attack: 0.04 }));
      blip({ type: 'sawtooth', f: [196, [191, 0.3], [199, 0.45], [189, 0.6], [150, 1.1]], g: 0.24, d: 1.2, t: now + 0.96, attack: 0.05 });
    }
  };

  /* sfx.burn(), sfx.hit(combo)… each one wakes the context and respects mute. */
  const sfx = {};
  for (const name of Object.keys(recipes)) {
    sfx[name] = arg => { if (!muted && wake()) recipes[name](ctx.currentTime, arg); };
  }

  function setMuted(value) {
    muted = Boolean(value);
    preset = inferPreset();
    try {
      localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
      localStorage.setItem(PRESET_KEY, preset);
    } catch (_) { /* fine, forget it */ }
    if (ctx) bus.gain.setTargetAtTime(muted ? 0 : gainOf.master(volume.master), ctx.currentTime, 0.02);
    emit();
  }

  function setVolume(name, value) {
    volume[name] = Math.round(Math.max(0, Math.min(1, value)) * 100) / 100;
    if (name === 'master') preset = inferPreset();
    try {
      localStorage.setItem(VOLUME_KEY, JSON.stringify(volume));
      localStorage.setItem(PRESET_KEY, preset);
    } catch (_) { /* your ears will remember */ }
    if (ctx && !(name === 'master' && muted)) {
      (lanes[name] || bus).gain.setTargetAtTime(gainOf[name](volume[name]), ctx.currentTime, 0.02);
    }
    emit();
  }

  function setPreset(next) {
    if (next === 'mute') {
      preset = 'mute';
      muted = true;
    } else if (next === 'normal') {
      preset = 'normal';
      muted = false;
      volume.master = PRESETS.normal;
    } else {
      preset = 'low';
      muted = false;
      volume.master = PRESETS.low;
    }
    try {
      localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
      localStorage.setItem(PRESET_KEY, preset);
      localStorage.setItem(VOLUME_KEY, JSON.stringify(volume));
    } catch (_) { /* private mode */ }
    if (ctx) bus.gain.setTargetAtTime(muted ? 0 : gainOf.master(volume.master), ctx.currentTime, 0.02);
    emit();
  }

  return {
    wake,
    blip,
    hiss,
    sfx,
    setMuted,
    isMuted: () => muted,
    now: () => (ctx ? ctx.currentTime : 0),
    setVolume,
    setPreset,
    getPreset: () => preset,
    onChange: fn => { listeners.add(fn); return () => listeners.delete(fn); },
    volume: name => volume[name],
    lane: name => lanes[name],
    context: () => ctx,
    /* 20000 Hz = wide open, 400 Hz = the neighbours' party heard through a glacier */
    setFilter(freq, t) { if (ctx) filter.frequency.setTargetAtTime(freq, t || ctx.currentTime, 0.06); }
  };
})();
