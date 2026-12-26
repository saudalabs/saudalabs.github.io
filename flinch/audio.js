/* FLINCH — Motor WebAudio Procedural (pings de ângulo cego, bipe de polígrafo, susto falso e resultado). */
window.FlinchAudio = (function () {
  let ctx = null, muted = false;
  let guideOsc = null, guideGain = null;

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  }
  function setMuted(m) { muted = !!m; if (muted) stopGuide(); }
  function isMuted() { return muted; }

  function beep(freq = 660, dur = 0.08, vol = 0.14, type = "sine") {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    const now = c.currentTime;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, now);
    const g = c.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o.connect(g).connect(c.destination);
    o.start(now);
    o.stop(now + dur + 0.02);
  }

  function startGuide() {
    if (muted) return;
    const c = ensure();
    if (!c || guideOsc) return;
    guideOsc = c.createOscillator();
    guideOsc.type = "triangle";
    guideOsc.frequency.value = 260;
    guideGain = c.createGain();
    guideGain.gain.value = 0.05;
    guideOsc.connect(guideGain).connect(c.destination);
    guideOsc.start();
  }

  function updateGuide(closeness) {
    if (!guideOsc || !ctx) return;
    // closeness 0..1 -> sobe de 220Hz dissonante até 523.25Hz cristalino!
    const f = 220 + closeness * 303.25;
    guideOsc.frequency.setTargetAtTime(f, ctx.currentTime, 0.04);
    guideGain.gain.setTargetAtTime(0.03 + closeness * 0.08, ctx.currentTime, 0.04);
  }

  function stopGuide() {
    if (!guideOsc) return;
    try { guideOsc.stop(); } catch {}
    guideOsc = null; guideGain = null;
  }

  function playPass() {
    stopGuide();
    beep(523.25, 0.12, 0.15, "triangle");
    setTimeout(() => beep(659.25, 0.14, 0.15, "triangle"), 75);
    setTimeout(() => beep(783.99, 0.24, 0.16, "triangle"), 150);
  }

  function playFail() {
    stopGuide();
    beep(210, 0.18, 0.22, "sawtooth");
    setTimeout(() => beep(140, 0.28, 0.22, "sawtooth"), 120);
  }

  // Susto cômico/agudo do Teste 5!
  function playJumpScare() {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    const now = c.currentTime;
    [980, 1420, 1890].forEach(f => {
      const o = c.createOscillator();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(f, now);
      o.frequency.exponentialRampToValueAtTime(f * 0.52, now + 0.24);
      const g = c.createGain();
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
      o.connect(g).connect(c.destination);
      o.start(now);
      o.stop(now + 0.28);
    });
  }

  return { ensure, setMuted, isMuted, beep, startGuide, updateGuide, stopGuide, playPass, playFail, playJumpScare };
})();
