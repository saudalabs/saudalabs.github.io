/* FIZZ — Motor WebAudio 100% Procedural (zero MP3 externo, latência < 10 ms).
   Gera: chacoalho de líquido, chiado acústico de estetoscópio (grokking!), micro-estalos de vidro,
   abertura ASMR PSSSSSHHHH proporcional à pressão e explosão cômica com espuma chiando. */
window.FizzAudio = (function () {
  let ctx = null;
  let muted = false;
  let noiseBuf = null;

  // Nós contínuos do modo "Escutar no ouvido"
  let listenNodes = null;
  let crackleTimer = null;

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      ctx.addEventListener("statechange", () => {
        if (ctx.state === "interrupted") ctx.resume().catch(() => {});
      });
      // Gera buffer de ruído rosa/branco reutilizável (2s)
      const sr = ctx.sampleRate;
      noiseBuf = ctx.createBuffer(1, sr * 2, sr);
      const data = noiseBuf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < data.length; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        data[i] = (b0 + b1 + b2 + w * 0.18) * 0.7;
      }
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  }

  function setMuted(m) {
    muted = !!m;
    if (muted) stopListen();
  }

  function isMuted() { return muted; }

  // Som de chacoalho: filtro bandpass de líquido cujo pitch sobe sutilmente com a razão de pressão (0..1)
  function playSlosh(intensity, ratio, pitchBias = 1.0) {
    if (muted) return;
    const c = ensure();
    if (!c || !noiseBuf) return;
    const now = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;

    const bp = c.createBiquadFilter();
    bp.type = "bandpass";
    const baseFreq = (260 + ratio * 620) * pitchBias;
    bp.frequency.setValueAtTime(baseFreq, now);
    bp.frequency.exponentialRampToValueAtTime(baseFreq * 1.45, now + 0.06);
    bp.frequency.exponentialRampToValueAtTime(baseFreq * 0.85, now + 0.14);
    bp.Q.value = 2.6 + ratio * 3.0;

    const g = c.createGain();
    const amp = Math.min(0.32, 0.06 + intensity * 0.22);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(amp, now + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

    src.connect(bp).connect(g).connect(c.destination);
    src.start(now, Math.random() * 1.2, 0.18);

    // Pequeno "tink" metálico/vidro quando a pressão já passou de 65%
    if (ratio > 0.65 && Math.random() < (ratio - 0.55) * 0.9) {
      playGlassTick(ratio, pitchBias, 0.06);
    }
  }

  // Micro-estalo do vidro sob tensão (sinal acústico apreendível — Koster grokking!)
  function playGlassTick(ratio, pitchBias = 1.0, vol = 0.09) {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    osc.type = "sine";
    const f = (1650 + ratio * 1900 + Math.random() * 260) * pitchBias;
    osc.frequency.setValueAtTime(f, now);
    osc.frequency.exponentialRampToValueAtTime(f * 0.72, now + 0.045);

    const g = c.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);

    osc.connect(g).connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  // Modo "Encostar no ouvido" (Estetoscópio acústico)
  function startListen(getRatio, pitchBias = 1.0) {
    if (muted) return;
    const c = ensure();
    if (!c || !noiseBuf || listenNodes) return;
    const now = c.currentTime;

    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;

    const bp = c.createBiquadFilter();
    bp.type = "bandpass";
    const r0 = Math.max(0.02, getRatio());
    bp.frequency.setValueAtTime((700 + r0 * 3200) * pitchBias, now);
    bp.Q.value = 3.5 + r0 * 5.0;

    // Sub-hum sutil de tensão do vidro
    const hum = c.createOscillator();
    hum.type = "triangle";
    hum.frequency.setValueAtTime((95 + r0 * 170) * pitchBias, now);

    const humGain = c.createGain();
    humGain.gain.setValueAtTime(0.012 + r0 * 0.065, now);

    const g = c.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.05 + r0 * 0.19, now + 0.12);

    src.connect(bp).connect(g).connect(c.destination);
    hum.connect(humGain).connect(c.destination);
    src.start(now);
    hum.start(now);
    listenNodes = { src, bp, hum, humGain, g };

    // Loop de micro-estalos (quanto mais perto de 100%, mais rápidos e agudos!)
    function tick() {
      if (!listenNodes) return;
      const r = Math.min(1.15, Math.max(0, getRatio()));
      if (r > 0.38) {
        playGlassTick(r, pitchBias, 0.04 + r * 0.09);
      }
      const nextMs = Math.max(65, 520 - r * 430) + Math.random() * 90;
      crackleTimer = setTimeout(tick, nextMs);
    }
    tick();
  }

  function stopListen() {
    if (crackleTimer) { clearTimeout(crackleTimer); crackleTimer = null; }
    if (!listenNodes || !ctx) return;
    const now = ctx.currentTime;
    try {
      listenNodes.g.gain.setTargetAtTime(0.0001, now, 0.04);
      listenNodes.humGain.gain.setTargetAtTime(0.0001, now, 0.04);
      const ref = listenNodes;
      setTimeout(() => {
        try { ref.src.stop(); ref.hum.stop(); } catch {}
      }, 140);
    } catch {}
    listenNodes = null;
  }

  // Vitória ASMR: clique metálico da tampa + PSSSSSHHHH dourado + acorde cristalino
  function playOpenSuccess(ratio) {
    stopListen();
    if (muted) return;
    const c = ensure();
    if (!c || !noiseBuf) return;
    const now = c.currentTime;

    // 1. Pop da tampa
    const pop = c.createOscillator();
    pop.type = "sine";
    pop.frequency.setValueAtTime(340, now);
    pop.frequency.exponentialRampToValueAtTime(920, now + 0.045);
    const pg = c.createGain();
    pg.gain.setValueAtTime(0.28, now);
    pg.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
    pop.connect(pg).connect(c.destination);
    pop.start(now);
    pop.stop(now + 0.08);

    // 2. PSSSSSHHHH ASMR (duração e brilho sobem com a % alcançada!)
    const dur = 0.55 + ratio * 1.15;
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;

    const hp = c.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.setValueAtTime(1900, now);
    hp.frequency.exponentialRampToValueAtTime(4200, now + dur);

    const g = c.createGain();
    g.gain.setValueAtTime(0.001, now + 0.03);
    g.gain.linearRampToValueAtTime(0.14 + ratio * 0.22, now + 0.09);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(hp).connect(g).connect(c.destination);
    src.start(now + 0.03, 0, dur);

    // 3. Acorde recompensador (mais rico se > 85%)
    const notes = ratio >= 0.88 ? [523.25, 659.25, 783.99, 1046.5] : (ratio >= 0.65 ? [440, 554.37, 659.25] : [392, 493.88]);
    notes.forEach((freq, i) => {
      const o = c.createOscillator();
      o.type = "triangle";
      o.frequency.setValueAtTime(freq, now + 0.14 + i * 0.055);
      const ng = c.createGain();
      ng.gain.setValueAtTime(0.0001, now + 0.14 + i * 0.055);
      ng.gain.linearRampToValueAtTime(0.09, now + 0.17 + i * 0.055);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.85 + i * 0.055);
      o.connect(ng).connect(c.destination);
      o.start(now + 0.14 + i * 0.055);
      o.stop(now + 0.92 + i * 0.055);
    });
  }

  // Explosão cômica: sub-bass BOOM + vidro + espuma chiando na tela
  function playExplosion() {
    stopListen();
    if (muted) return;
    const c = ensure();
    if (!c || !noiseBuf) return;
    const now = c.currentTime;

    // 1. Sub-bass punch
    const sub = c.createOscillator();
    sub.type = "sine";
    sub.frequency.setValueAtTime(165, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + 0.36);
    const sg = c.createGain();
    sg.gain.setValueAtTime(0.55, now);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
    sub.connect(sg).connect(c.destination);
    sub.start(now);
    sub.stop(now + 0.44);

    // 2. Blast + espuma chiando por 1.4s
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(4800, now);
    lp.frequency.exponentialRampToValueAtTime(900, now + 1.35);
    const ng = c.createGain();
    ng.gain.setValueAtTime(0.42, now);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + 1.4);
    src.connect(lp).connect(ng).connect(c.destination);
    src.start(now, 0, 1.45);
  }

  function playWipe() {
    if (muted) return;
    const c = ensure();
    if (!c || !noiseBuf) return;
    const now = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    const bp = c.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(1100 + Math.random() * 500, now);
    bp.Q.value = 4.0;
    const g = c.createGain();
    g.gain.setValueAtTime(0.04, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
    src.connect(bp).connect(g).connect(c.destination);
    src.start(now, Math.random(), 0.07);
  }

  return { ensure, setMuted, isMuted, playSlosh, playGlassTick, startListen, stopListen, playOpenSuccess, playExplosion, playWipe };
})();
