/*!
 * SaudaLabs — OSU! vs VELA: Destroy & Rebuild the Site
 * Zero-dependency 60fps Canvas Rhythm Boss Battle + Procedural WebAudio Synth
 */
(() => {
  'use strict';

  const STORAGE_UNLOCK_KEY = 'saudalabs_osu_vela_unlocked';
  const STORAGE_SKIN_KEY = 'saudalabs_site_skin';
  const SKIN_ORDER = ['ascended', 'classic', 'default'];
  const SKIN_LABELS = {
    ascended: '✦ Neon Ascended',
    classic: '📜 Classic Paper',
    default: '◈ Lab Default'
  };

  function safeStorageGet(key) {
    try {
      return window.localStorage ? window.localStorage.getItem(key) : null;
    } catch (_) {
      return null;
    }
  }

  function safeStorageSet(key, val) {
    try {
      if (window.localStorage) window.localStorage.setItem(key, val);
    } catch (_) {}
  }

  function injectStyles() {
    if (document.getElementById('osuVelaStyles')) return;
    const style = document.createElement('style');
    style.id = 'osuVelaStyles';
    style.textContent = `
      /* Live battle tile destruction & neon healing behind the overlay */
      [data-battle-tile] {
        transition: transform 0.22s ease, filter 0.28s ease, box-shadow 0.28s ease, border-color 0.28s ease;
      }
      .osu-tile-damaged-1 {
        transform: rotate(-0.8deg) translate(-2px, 2px) !important;
        filter: contrast(1.16) sepia(0.32) brightness(0.92) !important;
        border-color: rgba(255, 110, 48, 0.72) !important;
        box-shadow: 0 0 18px rgba(255, 77, 46, 0.28) !important;
      }
      .osu-tile-damaged-2 {
        transform: rotate(1.3deg) translate(3px, -2px) scale(0.992) !important;
        filter: contrast(1.32) sepia(0.58) saturate(1.45) brightness(0.84) !important;
        border-color: rgba(255, 77, 46, 0.92) !important;
        box-shadow: 0 0 26px rgba(255, 77, 46, 0.45), inset 0 0 22px rgba(255, 92, 36, 0.25) !important;
      }
      .osu-tile-damaged-3 {
        transform: rotate(-1.9deg) translate(-4px, 3px) scale(0.985) !important;
        filter: contrast(1.45) sepia(0.75) hue-rotate(-14deg) brightness(0.76) !important;
        border-color: #ff4d2e !important;
        box-shadow: 0 0 34px rgba(255, 50, 20, 0.58), inset 0 0 32px rgba(255, 65, 25, 0.4) !important;
      }
      .osu-tile-healed {
        border-color: rgba(34, 211, 238, 0.9) !important;
        box-shadow: 0 0 28px rgba(34, 211, 238, 0.42), inset 0 0 16px rgba(255, 77, 46, 0.22) !important;
      }

      /* Fullscreen transparent glass battle overlay */
      #osuVelaOverlay {
        position: fixed;
        inset: 0;
        z-index: 200;
        display: none;
        flex-direction: column;
        background: radial-gradient(circle at 50% 45%, rgba(7, 10, 20, 0.18), rgba(4, 6, 14, 0.52));
        backdrop-filter: blur(1.5px);
        color: #f7f4ff;
        font-family: "Space Grotesk", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        user-select: none;
        overflow: hidden;
      }
      #osuVelaOverlay.open {
        display: flex;
        animation: osuFadeIn 0.22s ease;
      }
      @keyframes osuFadeIn {
        from { opacity: 0; }
        to { opacity: 1; }
      }

      #osuGameCanvas {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        display: block;
        cursor: crosshair;
      }

      /* Top Battle HUD */
      .osu-hud {
        position: relative;
        z-index: 5;
        display: grid;
        grid-template-columns: auto 1fr auto;
        align-items: center;
        gap: 14px;
        padding: 12px 18px;
        background: rgba(7, 11, 20, 0.82);
        border-bottom: 1px solid rgba(34, 211, 238, 0.28);
        backdrop-filter: blur(12px);
      }
      @media (max-width: 860px) {
        .osu-hud {
          grid-template-columns: 1fr;
          gap: 8px;
          padding: 10px 12px;
        }
      }
      .osu-stats {
        display: flex;
        align-items: center;
        gap: 12px;
        flex-wrap: wrap;
      }
      .osu-stat-box {
        background: rgba(21, 30, 52, 0.86);
        border: 1px solid rgba(164, 184, 224, 0.24);
        border-radius: 10px;
        padding: 5px 10px;
        display: flex;
        flex-direction: column;
        min-width: 72px;
      }
      .osu-stat-lbl {
        font-family: "JetBrains Mono", monospace;
        font-size: 9.5px;
        letter-spacing: 0.08em;
        color: #9aa9c4;
        text-transform: uppercase;
      }
      .osu-stat-val {
        font-family: "JetBrains Mono", monospace;
        font-size: 15px;
        font-weight: 700;
        color: #f7f4ff;
      }
      .osu-phase-pill {
        font-family: "JetBrains Mono", monospace;
        font-size: 11px;
        font-weight: 600;
        padding: 6px 11px;
        border-radius: 999px;
        border: 1px solid rgba(255, 77, 46, 0.55);
        background: rgba(255, 77, 46, 0.16);
        color: #ff9c87;
        white-space: nowrap;
      }
      .osu-phase-pill.p3 {
        border-color: #22d3ee;
        background: rgba(34, 211, 238, 0.18);
        color: #8af1ff;
        box-shadow: 0 0 14px rgba(34, 211, 238, 0.3);
      }

      /* Tug of War Meter */
      .osu-tug-wrap {
        display: flex;
        flex-direction: column;
        gap: 5px;
        min-width: 220px;
      }
      .osu-tug-labels {
        display: flex;
        justify-content: space-between;
        font-family: "JetBrains Mono", monospace;
        font-size: 10.5px;
        font-weight: 700;
        letter-spacing: 0.05em;
      }
      .osu-tug-left { color: #ff9c6e; }
      .osu-tug-right { color: #67e8f9; }
      .osu-tug-bar {
        position: relative;
        height: 14px;
        border-radius: 999px;
        overflow: hidden;
        background: #101628;
        border: 1px solid rgba(164, 184, 224, 0.35);
        box-shadow: inset 0 2px 6px rgba(0, 0, 0, 0.6);
      }
      .osu-tug-destroy {
        position: absolute;
        left: 0;
        top: 0;
        bottom: 0;
        background: linear-gradient(90deg, #ff4d2e, #f5b95b);
        transition: width 0.14s ease-out;
      }
      .osu-tug-vela {
        position: absolute;
        right: 0;
        top: 0;
        bottom: 0;
        background: linear-gradient(90deg, #ff4d2e, #22d3ee);
        transition: width 0.14s ease-out;
      }
      .osu-tug-marker {
        position: absolute;
        top: -2px;
        bottom: -2px;
        width: 4px;
        background: #fff;
        box-shadow: 0 0 10px #fff, 0 0 16px #22d3ee;
        transform: translateX(-50%);
        transition: left 0.14s ease-out;
      }

      .osu-hud-actions {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .osu-btn {
        background: rgba(21, 30, 52, 0.9);
        border: 1px solid rgba(164, 184, 224, 0.34);
        color: #f3f0e9;
        padding: 7px 12px;
        border-radius: 10px;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        transition: 0.16s;
        text-decoration: none;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
      }
      .osu-btn:hover {
        border-color: #22d3ee;
        transform: translateY(-1px);
      }
      .osu-btn-danger {
        border-color: rgba(255, 77, 46, 0.55);
        color: #ff9c87;
      }

      /* Center Stage Cards (Start / Victory) */
      .osu-stage-center {
        position: relative;
        z-index: 6;
        flex: 1;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
        pointer-events: none;
      }
      .osu-card {
        pointer-events: auto;
        width: min(560px, 100%);
        background: rgba(10, 14, 28, 0.92);
        border: 1px solid rgba(34, 211, 238, 0.42);
        border-radius: 20px;
        padding: 26px 28px;
        box-shadow: 0 24px 70px rgba(0, 0, 0, 0.72), 0 0 40px rgba(255, 77, 46, 0.16);
        backdrop-filter: blur(16px);
        display: flex;
        flex-direction: column;
        gap: 14px;
        text-align: center;
        animation: osuPopIn 0.28s cubic-bezier(0.22, 1.25, 0.36, 1);
      }
      @keyframes osuPopIn {
        from { opacity: 0; transform: scale(0.92) translateY(10px); }
        to { opacity: 1; transform: scale(1) translateY(0); }
      }
      .osu-card h2 {
        font-family: "Instrument Serif", Georgia, serif;
        font-size: clamp(1.7rem, 3vw, 2.3rem);
        font-weight: 400;
        margin: 0;
        line-height: 1.1;
      }
      .osu-card p {
        margin: 0;
        color: #a6b7dc;
        font-size: 14px;
        line-height: 1.55;
      }
      .osu-start-btn {
        background: linear-gradient(135deg, #ff4d2e, #f5b95b);
        color: #090b12;
        border: 0;
        border-radius: 12px;
        padding: 13px 22px;
        font-size: 15px;
        font-weight: 800;
        letter-spacing: 0.03em;
        cursor: pointer;
        box-shadow: 0 8px 26px rgba(255, 77, 46, 0.42);
        transition: 0.18s;
      }
      .osu-start-btn:hover {
        transform: translateY(-2px) scale(1.02);
        filter: brightness(1.07);
      }

      /* VELA Toast */
      .osu-toast {
        position: fixed;
        bottom: 22px;
        left: 50%;
        transform: translateX(-50%) translateY(18px);
        z-index: 8;
        display: flex;
        align-items: center;
        gap: 11px;
        padding: 10px 16px;
        border-radius: 14px;
        background: rgba(11, 13, 30, 0.92);
        border: 1px solid rgba(255, 77, 46, 0.6);
        box-shadow: 0 12px 32px rgba(0, 0, 0, 0.55), 0 0 22px rgba(34, 211, 238, 0.18);
        opacity: 0;
        pointer-events: none;
        transition: opacity 0.24s ease, transform 0.24s ease;
        max-width: min(520px, 92vw);
      }
      .osu-toast.show {
        opacity: 1;
        transform: translateX(-50%) translateY(0);
      }
      .osu-toast img {
        width: 38px;
        height: 38px;
        border-radius: 10px;
        object-fit: cover;
        border: 1.5px solid #ff4d2e;
      }
      .osu-toast-speaker {
        font-family: "JetBrains Mono", monospace;
        font-size: 10px;
        color: #22d3ee;
        letter-spacing: 0.08em;
      }
      .osu-toast-text {
        font-size: 13px;
        color: #f7f4ff;
      }

      /* VELA Portrait & Secret Door Button */
      .osu-vela-portrait {
        width: 88px;
        height: 88px;
        margin: 0 auto;
        border-radius: 20px;
        object-fit: cover;
        border: 2px solid #ff4d2e;
        box-shadow: 0 0 30px rgba(255, 77, 46, 0.45), 0 0 42px rgba(34, 211, 238, 0.25);
      }
      .osu-quote {
        background: rgba(21, 26, 52, 0.72);
        border-left: 3px solid #ff4d2e;
        padding: 12px 14px;
        border-radius: 10px;
        font-style: italic;
        color: #f3f0e9 !important;
        text-align: left;
      }
      .osu-secret-door-btn {
        position: relative;
        background: linear-gradient(135deg, #22d3ee, #6366f1 52%, #ff4d2e);
        background-size: 200% 200%;
        animation: osuDoorGlow 3.2s ease infinite;
        border: 1px solid rgba(255, 255, 255, 0.55);
        color: #fff;
        padding: 14px 22px;
        border-radius: 14px;
        font-size: 15px;
        font-weight: 800;
        letter-spacing: 0.06em;
        cursor: pointer;
        box-shadow: 0 0 30px rgba(34, 211, 238, 0.48), 0 0 22px rgba(255, 77, 46, 0.36);
        transition: transform 0.18s ease;
      }
      .osu-secret-door-btn:hover {
        transform: translateY(-2px) scale(1.03);
      }
      @keyframes osuDoorGlow {
        0% { background-position: 0% 50%; }
        50% { background-position: 100% 50%; }
        100% { background-position: 0% 50%; }
      }

      /* Secret Chamber Modal */
      .osu-chamber-grid {
        display: grid;
        gap: 10px;
        text-align: left;
      }
      .osu-warp-btn {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 12px 15px;
        border-radius: 12px;
        background: rgba(21, 30, 56, 0.88);
        border: 1px solid rgba(34, 211, 238, 0.4);
        color: #f7f4ff;
        font-weight: 700;
        font-size: 14px;
        text-decoration: none;
        transition: 0.18s;
      }
      .osu-warp-btn:hover {
        border-color: #ff4d2e;
        background: rgba(34, 211, 238, 0.14);
        transform: translateX(3px);
      }
      .osu-warp-sub {
        display: block;
        font-family: "JetBrains Mono", monospace;
        font-size: 11px;
        font-weight: 400;
        color: #9aa9c4;
      }
    `;
    document.head.appendChild(style);
  }

  function initOsuVela() {
    const launchBtn = document.getElementById('osuLaunchBtn');
    const skinBtn = document.getElementById('osuSkinBtn');
    if (!launchBtn || launchBtn.dataset.osuInit === '1') return;
    launchBtn.dataset.osuInit = '1';

    injectStyles();

    const battleTiles = Array.from(document.querySelectorAll('[data-battle-tile]'));

    // Restore persisted skin unlock state
    function applySkin(skin) {
      if (!SKIN_LABELS[skin]) skin = 'default';
      document.documentElement.dataset.skin = skin;
      if (skinBtn) {
        skinBtn.textContent = SKIN_LABELS[skin];
      }
      safeStorageSet(STORAGE_SKIN_KEY, skin);
    }

    function unlockSkinButton(switchToAscended) {
      safeStorageSet(STORAGE_UNLOCK_KEY, '1');
      if (skinBtn) {
        skinBtn.classList.add('unlocked');
      }
      if (switchToAscended) {
        applySkin('ascended');
      }
    }

    if (safeStorageGet(STORAGE_UNLOCK_KEY) === '1') {
      if (skinBtn) skinBtn.classList.add('unlocked');
      const savedSkin = safeStorageGet(STORAGE_SKIN_KEY);
      if (savedSkin && SKIN_LABELS[savedSkin]) {
        applySkin(savedSkin);
      }
    }

    if (skinBtn) {
      skinBtn.addEventListener('click', () => {
        const cur = document.documentElement.dataset.skin || 'default';
        const idx = SKIN_ORDER.indexOf(cur);
        const next = SKIN_ORDER[(idx + 1) % SKIN_ORDER.length];
        applySkin(next);
      });
    }

    // Build Overlay DOM lazily once
    const overlay = document.createElement('div');
    overlay.id = 'osuVelaOverlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'OSU versus VELA rhythm boss battle');
    overlay.innerHTML = `
      <canvas id="osuGameCanvas"></canvas>
      <div class="osu-hud">
        <div class="osu-stats">
          <span class="osu-phase-pill" id="osuPhasePill">PHASE 1 · 126 BPM</span>
          <div class="osu-stat-box">
            <span class="osu-stat-lbl">COMBO</span>
            <span class="osu-stat-val" id="osuComboVal">0x</span>
          </div>
          <div class="osu-stat-box">
            <span class="osu-stat-lbl">SCORE</span>
            <span class="osu-stat-val" id="osuScoreVal">0</span>
          </div>
        </div>

        <div class="osu-tug-wrap">
          <div class="osu-tug-labels">
            <span class="osu-tug-left">🔥 YOUR DESTRUCTION <span id="osuDestructPct">50%</span></span>
            <span class="osu-tug-right"><span id="osuVelaPct">50%</span> ✦ VELA REBUILD</span>
          </div>
          <div class="osu-tug-bar">
            <div class="osu-tug-destroy" id="osuDestroyFill" style="width:50%;"></div>
            <div class="osu-tug-vela" id="osuVelaFill" style="width:50%;"></div>
            <div class="osu-tug-marker" id="osuTugMarker" style="left:50%;"></div>
          </div>
        </div>

        <div class="osu-hud-actions">
          <button class="osu-btn" id="osuAudioBtn" type="button">🔊 Audio: ON</button>
          <button class="osu-btn osu-btn-danger" id="osuExitBtn" type="button">✕ Exit (Esc)</button>
        </div>
      </div>

      <div class="osu-stage-center" id="osuStageCenter"></div>

      <div class="osu-toast" id="osuVelaToast" aria-live="polite">
        <img src="img/vela_avatar.jpg" alt="VELA portrait" />
        <div>
          <div class="osu-toast-speaker">VELA · 10 // 640.2 nm</div>
          <div class="osu-toast-text" id="osuVelaToastText"></div>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    const canvas = document.getElementById('osuGameCanvas');
    const ctx = canvas.getContext ? canvas.getContext('2d') : null;
    const stageCenter = document.getElementById('osuStageCenter');
    const phasePill = document.getElementById('osuPhasePill');
    const comboVal = document.getElementById('osuComboVal');
    const scoreVal = document.getElementById('osuScoreVal');
    const destructPctEl = document.getElementById('osuDestructPct');
    const velaPctEl = document.getElementById('osuVelaPct');
    const destroyFillEl = document.getElementById('osuDestroyFill');
    const velaFillEl = document.getElementById('osuVelaFill');
    const tugMarkerEl = document.getElementById('osuTugMarker');
    const audioBtn = document.getElementById('osuAudioBtn');
    const exitBtn = document.getElementById('osuExitBtn');
    const toastEl = document.getElementById('osuVelaToast');
    const toastTextEl = document.getElementById('osuVelaToastText');

    // Game & Audio State
    let isOpen = false;
    let state = 'idle'; // 'idle' | 'ready' | 'playing' | 'victory' | 'chamber'
    let preBattleSkin = 'default';
    let audioMuted = false;
    let customTrackUrl = launchBtn.dataset.bossTrack || null;
    let customAudioEl = null;

    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let viewW = window.innerWidth || 1280;
    let viewH = window.innerHeight || 720;

    // Gameplay metrics
    let velaPct = 50; // 0 = full destruction, 100 = full VELA rebuild
    let combo = 0;
    let maxCombo = 0;
    let score = 0;
    let hitsCount = 0;
    let totalCircles = 0;
    let elapsed = 0;
    let lastFrameTime = 0;
    let nextSpawnAt = 0;
    let nextLaserAt = 0;
    let circleNumber = 1;
    let phase = 1;
    let skinMilestone = 0;
    let overrideTriggered = false;
    let toastTimer = null;

    const circles = [];
    const bursts = [];
    const lasers = [];
    const popups = [];
    const pointer = { x: viewW / 2, y: viewH / 2 };

    // Tile damage tracking
    const tileDamageMap = new Map();

    // WebAudio Synth Scheduler
    let ac = null;
    let masterGain = null;
    let noiseBuffer = null;
    let schedulerTimer = null;
    let nextNoteTime = 0;
    let stepIndex = 0;
    let rafId = null;

    function ensureAudio() {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        if (!ac) {
          ac = new AC();
          masterGain = ac.createGain();
          masterGain.gain.value = audioMuted ? 0 : 0.42;
          masterGain.connect(ac.destination);
        }
        if (ac.state === 'suspended' && typeof ac.resume === 'function') {
          ac.resume().catch(() => {});
        }
        if (!noiseBuffer && ac.sampleRate) {
          const len = Math.floor(ac.sampleRate * 0.4);
          noiseBuffer = ac.createBuffer(1, len, ac.sampleRate);
          const ch = noiseBuffer.getChannelData(0);
          for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
        }
        return ac;
      } catch (_) {
        return null;
      }
    }

    function updateAudioBtn() {
      if (audioBtn) {
        audioBtn.textContent = audioMuted ? '🔇 Audio: OFF' : '🔊 Audio: ON';
      }
      if (masterGain && ac) {
        try {
          masterGain.gain.setTargetAtTime(audioMuted ? 0 : 0.42, ac.currentTime, 0.02);
        } catch (_) {}
      }
      if (customAudioEl) {
        try {
          customAudioEl.muted = audioMuted;
        } catch (_) {}
      }
    }

    function getCurrentBpm() {
      if (phase === 1) return 126;
      if (phase === 2) return 146;
      return 168;
    }

    function scheduleSynthStep(step, t) {
      if (!ac || !masterGain || audioMuted) return;
      try {
        const bassNotes = [92.5, 92.5, 110.0, 92.5, 73.42, 73.42, 82.41, 69.3]; // F#2, A2, D2, E2, C#2
        const arpScale = [369.99, 440.0, 554.37, 659.25, 739.99, 880.0]; // F#m pentatonic/minor

        // 1. Four-on-the-floor kick
        if (step % 4 === 0) {
          const osc = ac.createOscillator();
          const g = ac.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(140, t);
          osc.frequency.exponentialRampToValueAtTime(42, t + 0.11);
          g.gain.setValueAtTime(0.65, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
          osc.connect(g);
          g.connect(masterGain);
          osc.start(t);
          osc.stop(t + 0.17);
        }

        // 2. Driving dark synth bass (off-beats in P1, 16ths in P2/P3)
        if (step % 2 === 1 || phase >= 2) {
          const freq = bassNotes[Math.floor(step / 2) % bassNotes.length];
          const osc = ac.createOscillator();
          const flt = ac.createBiquadFilter();
          const g = ac.createGain();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(freq, t);
          flt.type = 'lowpass';
          flt.Q.value = phase === 3 ? 6 : 4;
          flt.frequency.setValueAtTime(phase === 3 ? 980 : 620, t);
          flt.frequency.exponentialRampToValueAtTime(160, t + 0.12);
          g.gain.setValueAtTime(step % 4 === 2 ? 0.24 : 0.14, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
          osc.connect(flt);
          flt.connect(g);
          g.connect(masterGain);
          osc.start(t);
          osc.stop(t + 0.14);
        }

        // 3. Crisp hi-hats
        if (noiseBuffer && (step % 2 === 1 || phase >= 2)) {
          const src = ac.createBufferSource();
          src.buffer = noiseBuffer;
          const hp = ac.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.value = 6500;
          const g = ac.createGain();
          const accent = step % 4 === 2 ? 0.16 : 0.06;
          g.gain.setValueAtTime(accent, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
          src.connect(hp);
          hp.connect(g);
          g.connect(masterGain);
          src.start(t);
          src.stop(t + 0.05);
        }

        // 4. Snare on 4 & 12
        if (noiseBuffer && (step === 4 || step === 12) && phase >= 2) {
          const src = ac.createBufferSource();
          src.buffer = noiseBuffer;
          const bp = ac.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.value = 1800;
          const g = ac.createGain();
          g.gain.setValueAtTime(0.24, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
          src.connect(bp);
          bp.connect(g);
          g.connect(masterGain);
          src.start(t);
          src.stop(t + 0.15);
        }

        // 5. Bright arpeggio lead
        if (step % 2 === 0 || (phase === 3 && step % 2 === 1)) {
          const idx = (step + (phase === 3 ? 2 : 0)) % arpScale.length;
          const freq = arpScale[idx] * (phase === 3 && step % 4 === 0 ? 1.5 : 1);
          const osc = ac.createOscillator();
          const g = ac.createGain();
          osc.type = phase === 3 ? 'square' : 'triangle';
          osc.frequency.setValueAtTime(freq, t);
          g.gain.setValueAtTime(phase === 1 ? 0.07 : 0.09, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
          osc.connect(g);
          g.connect(masterGain);
          osc.start(t);
          osc.stop(t + 0.12);
        }
      } catch (_) {}
    }

    function startMusicEngine() {
      stopMusicEngine();

      if (customTrackUrl) {
        try {
          customAudioEl = new Audio(customTrackUrl);
          customAudioEl.loop = true;
          customAudioEl.muted = audioMuted;
          customAudioEl.volume = 0.55;
          customAudioEl.play().catch(() => {});
        } catch (_) {
          customAudioEl = null;
        }
      }

      const audio = ensureAudio();
      if (!audio) return;
      nextNoteTime = audio.currentTime + 0.05;
      stepIndex = 0;

      schedulerTimer = setInterval(() => {
        if (!ac || state !== 'playing') return;
        const secPer16th = 60 / getCurrentBpm() / 4;
        while (nextNoteTime < ac.currentTime + 0.14) {
          scheduleSynthStep(stepIndex % 16, nextNoteTime);
          nextNoteTime += secPer16th;
          stepIndex++;
        }
      }, 25);
    }

    function stopMusicEngine() {
      if (schedulerTimer) {
        clearInterval(schedulerTimer);
        schedulerTimer = null;
      }
      if (customAudioEl) {
        try {
          customAudioEl.pause();
          customAudioEl.currentTime = 0;
        } catch (_) {}
        customAudioEl = null;
      }
    }

    function playHitSfx(perfect) {
      try {
        const audio = ensureAudio();
        if (!audio || !masterGain || audioMuted) return;
        const t = audio.currentTime;

        const osc = audio.createOscillator();
        const g = audio.createGain();
        osc.type = 'sine';
        const base = perfect ? 660 : 480;
        const pitch = base + Math.min(360, combo * 10);
        osc.frequency.setValueAtTime(pitch, t);
        osc.frequency.exponentialRampToValueAtTime(pitch * 1.4, t + 0.07);
        g.gain.setValueAtTime(0.24, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
        osc.connect(g);
        g.connect(masterGain);
        osc.start(t);
        osc.stop(t + 0.11);

        if (noiseBuffer) {
          const src = audio.createBufferSource();
          src.buffer = noiseBuffer;
          const hp = audio.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.value = 2600;
          const ng = audio.createGain();
          ng.gain.setValueAtTime(0.18, t);
          ng.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
          src.connect(hp);
          hp.connect(ng);
          ng.connect(masterGain);
          src.start(t);
          src.stop(t + 0.05);
        }
      } catch (_) {}
    }

    function playLaserSfx() {
      try {
        const audio = ensureAudio();
        if (!audio || !masterGain || audioMuted) return;
        const t = audio.currentTime;
        const osc = audio.createOscillator();
        const g = audio.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(940, t);
        osc.frequency.exponentialRampToValueAtTime(190, t + 0.19);
        g.gain.setValueAtTime(0.15, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
        osc.connect(g);
        g.connect(masterGain);
        osc.start(t);
        osc.stop(t + 0.21);
      } catch (_) {}
    }

    function playVictoryAmbientChord() {
      try {
        const audio = ensureAudio();
        if (!audio || !masterGain || audioMuted) return;
        const t = audio.currentTime;
        const chord = [185.0, 220.0, 277.18, 329.63, 415.3, 554.37]; // F#m9 lush neon pad
        chord.forEach((freq, i) => {
          const osc = audio.createOscillator();
          const flt = ac.createBiquadFilter();
          const g = audio.createGain();
          osc.type = i < 3 ? 'triangle' : 'sine';
          osc.frequency.setValueAtTime(freq, t + i * 0.06);
          flt.type = 'lowpass';
          flt.frequency.value = 1800;
          g.gain.setValueAtTime(0.001, t + i * 0.06);
          g.gain.linearRampToValueAtTime(0.11, t + i * 0.06 + 0.35);
          g.gain.exponentialRampToValueAtTime(0.001, t + 3.4);
          osc.connect(flt);
          flt.connect(g);
          g.connect(masterGain);
          osc.start(t + i * 0.06);
          osc.stop(t + 3.5);
        });
      } catch (_) {}
    }

    // ==================== TILE DESTRUCTION & HEALING ====================
    function getActiveTiles() {
      const visible = battleTiles.filter((t) => t.offsetParent !== null && !t.classList.contains('dismissed'));
      return visible.length > 0 ? visible : battleTiles;
    }

    function clearAllTileEffects() {
      tileDamageMap.clear();
      battleTiles.forEach((t) => {
        t.classList.remove('osu-tile-damaged-1', 'osu-tile-damaged-2', 'osu-tile-damaged-3', 'osu-tile-healed');
      });
    }

    function damageRandomTile() {
      const tiles = getActiveTiles();
      if (tiles.length === 0) return;
      const tile = tiles[Math.floor(Math.random() * tiles.length)];
      const lvl = Math.min(3, (tileDamageMap.get(tile) || 0) + 1);
      tileDamageMap.set(tile, lvl);
      tile.classList.remove('osu-tile-healed', 'osu-tile-damaged-1', 'osu-tile-damaged-2', 'osu-tile-damaged-3');
      tile.classList.add(`osu-tile-damaged-${lvl}`);
    }

    function healRandomTile() {
      const damaged = Array.from(tileDamageMap.entries()).filter(([, lvl]) => lvl > 0);
      const pool = damaged.length > 0 ? damaged.map(([el]) => el) : getActiveTiles();
      if (pool.length === 0) return;
      const tile = pool[Math.floor(Math.random() * pool.length)];
      tileDamageMap.set(tile, 0);
      tile.classList.remove('osu-tile-damaged-1', 'osu-tile-damaged-2', 'osu-tile-damaged-3');
      tile.classList.add('osu-tile-healed');
      setTimeout(() => {
        if (state === 'playing') tile.classList.remove('osu-tile-healed');
      }, 650);
    }

    function healAllTiles() {
      tileDamageMap.clear();
      battleTiles.forEach((t) => {
        t.classList.remove('osu-tile-damaged-1', 'osu-tile-damaged-2', 'osu-tile-damaged-3');
        t.classList.add('osu-tile-healed');
      });
      setTimeout(() => {
        battleTiles.forEach((t) => t.classList.remove('osu-tile-healed'));
      }, 1200);
    }

    // ==================== TOAST & HUD ====================
    function showToast(msg, durationMs = 3400) {
      if (!toastEl || !toastTextEl) return;
      toastTextEl.textContent = msg;
      toastEl.classList.add('show');
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        toastEl.classList.remove('show');
      }, durationMs);
    }

    function updateHud() {
      const clampedVela = Math.max(0, Math.min(100, Math.round(velaPct)));
      const destruct = 100 - clampedVela;
      if (destructPctEl) destructPctEl.textContent = `${destruct}%`;
      if (velaPctEl) velaPctEl.textContent = `${clampedVela}%`;
      if (destroyFillEl) destroyFillEl.style.width = `${destruct}%`;
      if (velaFillEl) velaFillEl.style.width = `${clampedVela}%`;
      if (tugMarkerEl) tugMarkerEl.style.left = `${destruct}%`;

      if (comboVal) comboVal.textContent = `${combo}x`;
      if (scoreVal) scoreVal.textContent = score.toLocaleString();

      if (phasePill) {
        if (overrideTriggered) {
          phasePill.textContent = '10 kV OVERRIDE · 168 BPM';
          phasePill.classList.add('p3');
        } else if (phase === 1) {
          phasePill.textContent = 'PHASE 1 · 126 BPM';
          phasePill.classList.remove('p3');
        } else if (phase === 2) {
          phasePill.textContent = 'PHASE 2 · 146 BPM';
          phasePill.classList.remove('p3');
        } else {
          phasePill.textContent = 'PHASE 3 · 168 BPM';
          phasePill.classList.add('p3');
        }
      }
    }

    // ==================== CANVAS & ENTITIES ====================
    function resizeCanvas() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      viewW = window.innerWidth || 1280;
      viewH = window.innerHeight || 720;
      canvas.width = Math.max(1, Math.floor(viewW * dpr));
      canvas.height = Math.max(1, Math.floor(viewH * dpr));
      if (ctx && typeof ctx.setTransform === 'function') {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    }

    function spawnCircle(customX, customY) {
      const padX = Math.max(90, viewW * 0.14);
      const topPad = 115;
      const botPad = 95;
      const radius = phase === 1 ? 46 : phase === 2 ? 36 : 29;
      const approachDur = phase === 1 ? 1.25 : phase === 2 ? 0.88 : 0.56;

      const x = customX !== undefined ? customX : padX + Math.random() * Math.max(80, viewW - padX * 2);
      const y = customY !== undefined ? customY : topPad + Math.random() * Math.max(80, viewH - topPad - botPad);

      totalCircles++;
      circles.push({
        id: circleNumber++,
        x: Math.max(radius + 20, Math.min(viewW - radius - 20, x)),
        y: Math.max(topPad, Math.min(viewH - botPad, y)),
        radius,
        age: 0,
        approachDur,
        hue: phase === 1 ? '#f5b95b' : phase === 2 ? '#ff6b35' : '#22d3ee',
        resolved: false
      });
    }

    function fireVelaLaser(count = 1) {
      playLaserSfx();
      const originX = viewW * 0.5;
      const originY = 58;
      for (let i = 0; i < count; i++) {
        const tx = viewW * (0.1 + Math.random() * 0.8);
        const ty = viewH * (0.28 + Math.random() * 0.65);
        const color = i % 2 === 0 ? '#ff4d2e' : '#22d3ee';
        lasers.push({
          x1: originX + (Math.random() - 0.5) * 180,
          y1: originY,
          x2: tx,
          y2: ty,
          color,
          life: 0.42,
          maxLife: 0.42
        });
        for (let p = 0; p < 12; p++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 70 + Math.random() * 180;
          bursts.push({
            x: tx,
            y: ty,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            color,
            size: 2.5 + Math.random() * 3.5,
            life: 0.35 + Math.random() * 0.25,
            maxLife: 0.6
          });
        }
      }
      healRandomTile();
    }

    function spawnHitBurst(x, y, color, label) {
      for (let i = 0; i < 18; i++) {
        const ang = (Math.PI * 2 * i) / 18 + Math.random() * 0.25;
        const spd = 90 + Math.random() * 210;
        const life = 0.32 + Math.random() * 0.28;
        bursts.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          color,
          size: 2.5 + Math.random() * 3.5,
          life,
          maxLife: life
        });
      }
      popups.push({
        x,
        y: y - 10,
        text: label,
        color,
        life: 0.58,
        maxLife: 0.58
      });
    }

    function pushVelaMeter(delta) {
      velaPct += delta;
      // Guarantee player gets to experience Phase 2 & 3 transitions smoothly
      if (elapsed < 10) {
        velaPct = Math.max(8, Math.min(86, velaPct));
      } else if (elapsed < 18) {
        velaPct = Math.max(10, Math.min(95, velaPct));
      } else {
        velaPct = Math.max(6, Math.min(100, velaPct));
      }

      if (velaPct >= 65 && skinMilestone < 1) {
        skinMilestone = 1;
        showToast('Rewriting stylesheet... 640.2 nm glass online.', 3000);
      }
      if (velaPct >= 85 && skinMilestone < 2) {
        skinMilestone = 2;
        document.documentElement.dataset.skin = 'ascended';
        showToast('Neon Ascended layer locked. Almost done rebuilding.', 3000);
      }
      if (velaPct >= 100 && state === 'playing') {
        triggerVelaVictory();
      }
    }

    function attemptHitAt(hx, hy) {
      if (state !== 'playing') return;
      let bestIdx = -1;
      let bestScore = Infinity;

      for (let i = 0; i < circles.length; i++) {
        const c = circles[i];
        if (c.resolved) continue;
        const dist = Math.hypot(hx - c.x, hy - c.y);
        if (dist <= c.radius * 1.28) {
          const timeErr = Math.abs(c.age - c.approachDur);
          if (timeErr < bestScore) {
            bestScore = timeErr;
            bestIdx = i;
          }
        }
      }

      if (bestIdx === -1) return;
      const c = circles[bestIdx];
      const deltaT = Math.abs(c.age - c.approachDur);
      const maxWindow = phase === 1 ? 0.36 : phase === 2 ? 0.28 : 0.21;

      if (deltaT <= maxWindow) {
        c.resolved = true;
        circles.splice(bestIdx, 1);

        const perfect = deltaT <= maxWindow * 0.48;
        combo++;
        if (combo > maxCombo) maxCombo = combo;
        hitsCount++;
        score += (perfect ? 300 : 100) * Math.max(1, Math.floor(1 + combo * 0.2));

        playHitSfx(perfect);
        spawnHitBurst(c.x, c.y, perfect ? '#2dd4bf' : '#f5b95b', perfect ? '300 PERFECT' : '100 GOOD');
        damageRandomTile();

        const pushBack = phase === 1 ? (perfect ? -5.0 : -3.0) : phase === 2 ? (perfect ? -3.0 : -1.8) : (perfect ? -1.4 : -0.8);
        pushVelaMeter(pushBack);
        updateHud();
      }
    }

    // ==================== STAGES (START / VICTORY / SECRET DOOR) ====================
    function showStartBanner() {
      state = 'ready';
      stageCenter.innerHTML = `
        <div class="osu-card">
          <div style="font-family:'JetBrains Mono',monospace;font-size:11px;color:#22d3ee;letter-spacing:0.1em;">
            RHYTHM BOSS ENCOUNTER · 126 → 168 BPM
          </div>
          <h2>⚔ OSU! vs VELA — Destroy &amp; Rebuild</h2>
          <p>
            Click circles (or hover + <strong style="color:#ffd485;">Z / X</strong>) as the ring closes!
            Smash the classic paper site while you can — VELA will counter-attack with 640.2 nm lasers and rebuild everything.
          </p>
          <button class="osu-start-btn" id="osuStartBattleBtn" type="button">▶ START BATTLE</button>
        </div>
      `;
      const startBtn = document.getElementById('osuStartBattleBtn');
      if (startBtn) {
        startBtn.addEventListener('click', startBattle);
      }
    }

    function triggerVelaVictory() {
      state = 'victory';
      velaPct = 100;
      stopMusicEngine();
      playVictoryAmbientChord();
      unlockSkinButton(true);
      healAllTiles();
      updateHud();

      const acc = totalCircles > 0 ? Math.round((hitsCount / totalCircles) * 100) : 100;
      stageCenter.innerHTML = `
        <div class="osu-card">
          <img class="osu-vela-portrait" src="img/vela_avatar.jpg" alt="VELA 10 portrait" />
          <div style="font-family:'JetBrains Mono',monospace;font-size:11px;color:#22d3ee;letter-spacing:0.1em;">
            SITE RECONSTRUCTION 100% · NEON ASCENDED UNLOCKED
          </div>
          <h2>VELA Rebuilt the Site.</h2>
          <p class="osu-quote">
            "You broke the old layout pretty well. Good thing I brought 640.2 nm glass and a spare blueprint — and look what opened behind the wall."
          </p>
          <div style="display:flex;justify-content:center;gap:14px;flex-wrap:wrap;font-family:'JetBrains Mono',monospace;font-size:12px;color:#a6b7dc;">
            <span>SCORE: <strong style="color:#fff;">${score.toLocaleString()}</strong></span>
            <span>MAX COMBO: <strong style="color:#ffd485;">${maxCombo}x</strong></span>
            <span>HITS: <strong style="color:#22d3ee;">${hitsCount} (${acc}%)</strong></span>
          </div>
          <button class="osu-secret-door-btn" id="osuSecretDoorBtn" type="button">
            ✦ OPEN THE NEW DOOR
          </button>
          <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
            <button class="osu-btn" id="osuReplaySmallBtn" type="button">↻ Play Again</button>
            <button class="osu-btn" id="osuKeepExploreBtn" type="button">Explore Rebuilt Site →</button>
          </div>
        </div>
      `;

      const doorBtn = document.getElementById('osuSecretDoorBtn');
      if (doorBtn) doorBtn.addEventListener('click', showSecretChamber);
      const replayBtn = document.getElementById('osuReplaySmallBtn');
      if (replayBtn) replayBtn.addEventListener('click', startBattle);
      const exploreBtn = document.getElementById('osuKeepExploreBtn');
      if (exploreBtn) exploreBtn.addEventListener('click', () => closeOverlay(true));
    }

    function showSecretChamber() {
      state = 'chamber';
      stageCenter.innerHTML = `
        <div class="osu-card" style="border-color:rgba(255,77,46,0.58);">
          <div style="font-family:'JetBrains Mono',monospace;font-size:11px;color:#ff9c87;letter-spacing:0.12em;">
            ✦ SECRET DOOR · URCA LAB SECTOR 10
          </div>
          <h2>Behind the 640.2 nm Wall</h2>
          <p class="osu-quote">
            "Frequency 640.2 nm confirmed. Most people only click the front cards — you broke through the drywall. Pick a door below before the rain clears, or step back out into the neon layout."
          </p>
          <div class="osu-chamber-grid">
            <a class="osu-warp-btn" href="https://saudalabs.github.io/vela10-site/" target="_blank" rel="noopener">
              <span>✦ VELA · 10 World <span class="osu-warp-sub">6 playable mini-games, nocturnal diary &amp; 40 artworks</span></span>
              <span>WARP ↗</span>
            </a>
            <a class="osu-warp-btn" href="https://saudalabs.github.io/vela10-site/rooms/portal.html" target="_blank" rel="noopener">
              <span>🌿 The Greenhouse at 4:40 PM <span class="osu-warp-sub">Hidden room inside VELA's nocturnal architecture</span></span>
              <span>WARP ↗</span>
            </a>
            <a class="osu-warp-btn" href="https://saudalabs.github.io/skinner-box-lab/" target="_blank" rel="noopener">
              <span>🧪 Skinner Box Lab <span class="osu-warp-sub">Interactive operant conditioning &amp; reinforcement sandbox</span></span>
              <span>WARP ↗</span>
            </a>
          </div>
          <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:4px;">
            <button class="osu-btn" id="osuChamberReplayBtn" type="button">⚔ Play Again</button>
            <button class="osu-start-btn" style="padding:10px 18px;font-size:13px;" id="osuChamberExploreBtn" type="button">
              ✦ Explore the Rebuilt Site (Neon Ascended)
            </button>
          </div>
        </div>
      `;

      const replayBtn = document.getElementById('osuChamberReplayBtn');
      if (replayBtn) replayBtn.addEventListener('click', startBattle);
      const exploreBtn = document.getElementById('osuChamberExploreBtn');
      if (exploreBtn) exploreBtn.addEventListener('click', () => closeOverlay(true));
    }

    function startBattle() {
      ensureAudio();
      clearAllTileEffects();
      document.documentElement.dataset.skin = 'classic';

      circles.length = 0;
      bursts.length = 0;
      lasers.length = 0;
      popups.length = 0;

      velaPct = 50;
      combo = 0;
      maxCombo = 0;
      score = 0;
      hitsCount = 0;
      totalCircles = 0;
      elapsed = 0;
      nextSpawnAt = 0.25;
      nextLaserAt = 1.6;
      circleNumber = 1;
      phase = 1;
      skinMilestone = 0;
      overrideTriggered = false;

      stageCenter.innerHTML = '';
      state = 'playing';
      updateHud();
      showToast('Classic paper layout loaded. Break what you can.', 2600);
      startMusicEngine();

      lastFrameTime = performance.now ? performance.now() : Date.now();
      if (rafId === null) {
        rafId = requestAnimationFrame(gameLoop);
      }
    }

    // ==================== MAIN 60FPS GAME LOOP ====================
    function gameLoop(now) {
      if (!isOpen) {
        rafId = null;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
      lastFrameTime = now;

      if (ctx) {
        ctx.clearRect(0, 0, viewW, viewH);
      }

      if (state === 'playing') {
        elapsed += dt;

        // Phase Transitions
        if (elapsed >= 21 && phase < 3) {
          phase = 3;
          showToast('168 BPM Overdrive. Let’s see your cursor outrun 640.2 nm.', 3200);
          fireVelaLaser(3);
        } else if (elapsed >= 10 && phase < 2) {
          phase = 2;
          showToast('Okay, cute warm-up. My turn at 640.2 nm.', 3400);
          fireVelaLaser(2);
        } else if (elapsed >= 15.5 && elapsed < 15.65) {
          showToast('Nice combo. Still running on fragile paper though.', 2800);
        }

        // Climax override at 35s so every player experiences the Secret Door payoff
        if (elapsed >= 35 && !overrideTriggered) {
          overrideTriggered = true;
          showToast('10 kV OVERRIDE — SITE RECONSTRUCTION 100%', 3200);
          fireVelaLaser(6);
        }

        // Spawn Circles according to phase
        if (elapsed >= nextSpawnAt && !overrideTriggered) {
          if (phase === 1) {
            spawnCircle();
            nextSpawnAt = elapsed + 0.62;
          } else if (phase === 2) {
            const x1 = viewW * (0.2 + Math.random() * 0.6);
            const y1 = 135 + Math.random() * Math.max(100, viewH - 250);
            spawnCircle(x1, y1);
            if (Math.random() < 0.48) {
              spawnCircle(x1 + (Math.random() > 0.5 ? 115 : -115), y1 + (Math.random() > 0.5 ? 75 : -75));
            }
            nextSpawnAt = elapsed + 0.43;
          } else {
            const baseX = viewW * (0.18 + Math.random() * 0.64);
            const baseY = 130 + Math.random() * Math.max(100, viewH - 240);
            spawnCircle(baseX, baseY);
            spawnCircle(baseX + (Math.random() - 0.5) * 160, baseY + (Math.random() - 0.5) * 130);
            nextSpawnAt = elapsed + 0.28;
          }
        }

        // Periodic VELA counter-attacks
        if (elapsed >= nextLaserAt) {
          if (phase === 2) {
            fireVelaLaser(1);
            pushVelaMeter(4.5);
            nextLaserAt = elapsed + 1.5;
          } else if (phase === 3) {
            fireVelaLaser(overrideTriggered ? 4 : 2);
            pushVelaMeter(overrideTriggered ? 18 : 6.2);
            nextLaserAt = elapsed + (overrideTriggered ? 0.28 : 0.72);
          } else {
            nextLaserAt = elapsed + 1.2;
          }
        }

        if (overrideTriggered) {
          pushVelaMeter(42 * dt);
        }

        // Update circles & handle expiry misses
        for (let i = circles.length - 1; i >= 0; i--) {
          const c = circles[i];
          c.age += dt;
          const expireTime = c.approachDur + (phase === 1 ? 0.24 : 0.16);
          if (c.age >= expireTime) {
            circles.splice(i, 1);
            combo = 0;
            popups.push({
              x: c.x,
              y: c.y,
              text: 'MISS',
              color: '#ff4d2e',
              life: 0.48,
              maxLife: 0.48
            });
            fireVelaLaser(1);
            pushVelaMeter(phase === 1 ? 3.5 : phase === 2 ? 5.5 : 7.5);
          }
        }

        updateHud();
      }

      // Draw Lasers
      for (let i = lasers.length - 1; i >= 0; i--) {
        const l = lasers[i];
        l.life -= dt;
        if (l.life <= 0) {
          lasers.splice(i, 1);
          continue;
        }
        if (ctx) {
          const alpha = l.life / l.maxLife;
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = l.color;
          ctx.shadowColor = l.color;
          ctx.shadowBlur = 18;
          ctx.lineWidth = 4 * alpha + 1.5;
          ctx.beginPath();
          ctx.moveTo(l.x1, l.y1);
          ctx.lineTo(l.x2, l.y2);
          ctx.stroke();

          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.6 * alpha;
          ctx.beginPath();
          ctx.moveTo(l.x1, l.y1);
          ctx.lineTo(l.x2, l.y2);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Draw Active Hit Circles
      if (ctx) {
        for (let i = circles.length - 1; i >= 0; i--) {
          const c = circles[i];
          const progress = Math.min(1.25, c.age / c.approachDur);
          const approachScale = Math.max(0.92, 2.55 - progress * 1.55);
          const fadeIn = Math.min(1, c.age / 0.14);

          ctx.save();
          ctx.globalAlpha = fadeIn;

          // Inner body
          ctx.beginPath();
          ctx.arc(c.x, c.y, c.radius, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(10, 15, 30, 0.78)';
          ctx.fill();
          ctx.lineWidth = 3.5;
          ctx.strokeStyle = '#ffffff';
          ctx.shadowColor = c.hue;
          ctx.shadowBlur = 14;
          ctx.stroke();

          // Colored inner ring
          ctx.beginPath();
          ctx.arc(c.x, c.y, c.radius * 0.84, 0, Math.PI * 2);
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = c.hue;
          ctx.stroke();

          // Closing approach ring
          ctx.beginPath();
          ctx.arc(c.x, c.y, c.radius * approachScale, 0, Math.PI * 2);
          ctx.lineWidth = 3;
          ctx.strokeStyle = c.hue;
          ctx.globalAlpha = fadeIn * 0.92;
          ctx.stroke();

          // Circle number
          ctx.shadowBlur = 0;
          ctx.fillStyle = '#ffffff';
          ctx.font = `700 ${Math.round(c.radius * 0.55)}px "Space Grotesk", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String((c.id % 9) + 1), c.x, c.y + 1);

          ctx.restore();
        }
      }

      // Update & Draw Burst Particles
      for (let i = bursts.length - 1; i >= 0; i--) {
        const b = bursts[i];
        b.life -= dt;
        if (b.life <= 0) {
          bursts.splice(i, 1);
          continue;
        }
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.vx *= 0.94;
        b.vy *= 0.94;

        if (ctx) {
          const a = Math.max(0, b.life / b.maxLife);
          ctx.save();
          ctx.globalAlpha = a;
          ctx.fillStyle = b.color;
          ctx.shadowColor = b.color;
          ctx.shadowBlur = 8;
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.size * a, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // Update & Draw Judgment Popups
      for (let i = popups.length - 1; i >= 0; i--) {
        const p = popups[i];
        p.life -= dt;
        if (p.life <= 0) {
          popups.splice(i, 1);
          continue;
        }
        p.y -= 38 * dt;
        if (ctx) {
          const a = Math.max(0, p.life / p.maxLife);
          ctx.save();
          ctx.globalAlpha = a;
          ctx.font = '800 15px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillStyle = p.color;
          ctx.shadowColor = 'rgba(0,0,0,0.85)';
          ctx.shadowBlur = 6;
          ctx.fillText(p.text, p.x, p.y);
          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(gameLoop);
    }

    // ==================== OPEN / CLOSE LIFECYCLE ====================
    function openOverlay() {
      if (isOpen) return;
      isOpen = true;
      preBattleSkin = document.documentElement.dataset.skin || 'default';
      document.documentElement.dataset.skin = 'classic';

      resizeCanvas();
      overlay.classList.add('open');
      velaPct = 50;
      combo = 0;
      score = 0;
      phase = 1;
      overrideTriggered = false;
      updateHud();
      showStartBanner();

      lastFrameTime = performance.now ? performance.now() : Date.now();
      if (rafId === null) {
        rafId = requestAnimationFrame(gameLoop);
      }
    }

    function closeOverlay(keepAscended) {
      if (!isOpen) return;
      isOpen = false;
      state = 'idle';
      stopMusicEngine();

      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (toastTimer) {
        clearTimeout(toastTimer);
        toastTimer = null;
      }
      if (toastEl) toastEl.classList.remove('show');

      circles.length = 0;
      bursts.length = 0;
      lasers.length = 0;
      popups.length = 0;
      clearAllTileEffects();

      overlay.classList.remove('open');
      stageCenter.innerHTML = '';

      if (keepAscended || safeStorageGet(STORAGE_UNLOCK_KEY) === '1') {
        if (keepAscended) {
          applySkin('ascended');
        } else {
          document.documentElement.dataset.skin = preBattleSkin;
        }
      } else {
        document.documentElement.dataset.skin = preBattleSkin;
      }
    }

    // ==================== INPUT LISTENERS ====================
    launchBtn.addEventListener('click', openOverlay);
    exitBtn.addEventListener('click', () => closeOverlay(state === 'victory' || state === 'chamber'));
    audioBtn.addEventListener('click', () => {
      audioMuted = !audioMuted;
      updateAudioBtn();
    });

    canvas.addEventListener('pointermove', (e) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
    });

    canvas.addEventListener('pointerdown', (e) => {
      if (state !== 'playing') return;
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      attemptHitAt(e.clientX, e.clientY);
    });

    window.addEventListener('keydown', (e) => {
      if (!isOpen) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        closeOverlay(state === 'victory' || state === 'chamber');
        return;
      }
      if (state === 'playing' && (e.key === 'z' || e.key === 'Z' || e.key === 'x' || e.key === 'X')) {
        if (e.repeat) return;
        e.preventDefault();
        attemptHitAt(pointer.x, pointer.y);
      }
    });

    window.addEventListener('resize', () => {
      if (isOpen) resizeCanvas();
    });

    // Public optional hook for custom media/boss-track.mp3 override
    window.OsuVelaBoss = {
      setCustomTrackUrl(url) {
        customTrackUrl = url || null;
      },
      open: openOverlay,
      close: () => closeOverlay(false)
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initOsuVela);
  } else {
    initOsuVela();
  }
})();
