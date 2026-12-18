/*!
 * SaudaLabs — Card Physics & Tactile Toy Bar
 * Zero-dependency 60fps Canvas + WebAudio particle & slingshot physics
 */
(() => {
  'use strict';

  const MODE_HINTS = {
    browse: "Click links normally — or switch to Burn / Freeze / Slingshot to clear cards you've seen!",
    burn: '🔥 Burn Mode: Click any card to ignite embers and turn it to rising ash.',
    freeze: '❄️ Freeze Mode: Click any card to flash-freeze & shatter it into flying ice shards.',
    slingshot: '🏹 Slingshot Mode: Drag any card back past 35px and release to fling it off-screen!'
  };

  function initCardPhysics() {
    const canvas = document.getElementById('physicsCanvas');
    if (!canvas || canvas.dataset.physicsInit === '1') return;
    canvas.dataset.physicsInit = '1';

    const ctx = canvas.getContext ? canvas.getContext('2d') : null;
    const toolButtons = Array.from(document.querySelectorAll('.tool-btn[data-mode]'));
    const restoreBtn = document.getElementById('btnRestoreCards');
    const dismissedCountEl = document.getElementById('dismissedCount');
    const toyHintEl = document.getElementById('toyHint');
    const cards = Array.from(document.querySelectorAll('[data-destructible]'));

    let currentMode = (document.body && document.body.dataset && document.body.dataset.physicsMode) || 'browse';
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let viewW = window.innerWidth || 1280;
    let viewH = window.innerHeight || 720;

    // Active animation entities
    const particles = [];
    const burnOverlays = [];
    const freezeFlashes = [];
    const iceShards = [];
    const flyingCards = [];

    let rafId = null;
    let lastTime = 0;

    // Slingshot state
    let dragState = null;
    let suppressNextClickUntil = 0;

    // Lazy WebAudio context
    let audioCtx = null;
    let noiseBuffer = null;

    function getAudio() {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        if (!audioCtx) {
          audioCtx = new AC();
        }
        if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
          audioCtx.resume().catch(() => {});
        }
        if (!noiseBuffer && audioCtx.sampleRate) {
          const len = Math.floor(audioCtx.sampleRate * 0.6);
          noiseBuffer = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
          const data = noiseBuffer.getChannelData(0);
          for (let i = 0; i < len; i++) {
            data[i] = Math.random() * 2 - 1;
          }
        }
        return audioCtx;
      } catch (_) {
        return null;
      }
    }

    function playBurnSound() {
      try {
        const ac = getAudio();
        if (!ac || !noiseBuffer) return;
        const now = ac.currentTime;

        // Whoosh + ember roar
        const src = ac.createBufferSource();
        src.buffer = noiseBuffer;
        const filter = ac.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(520, now);
        filter.frequency.exponentialRampToValueAtTime(1450, now + 0.16);
        filter.frequency.exponentialRampToValueAtTime(280, now + 0.42);
        filter.Q.value = 1.4;

        const gain = ac.createGain();
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.18, now + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);

        src.connect(filter);
        filter.connect(gain);
        gain.connect(ac.destination);
        src.start(now);
        src.stop(now + 0.46);

        // Crisp crackle pops
        for (let i = 0; i < 6; i++) {
          const t = now + 0.03 + i * 0.052 + Math.random() * 0.025;
          const pop = ac.createBufferSource();
          pop.buffer = noiseBuffer;
          const hp = ac.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.value = 1900 + Math.random() * 2200;
          const pg = ac.createGain();
          pg.gain.setValueAtTime(0.12, t);
          pg.gain.exponentialRampToValueAtTime(0.001, t + 0.032);
          pop.connect(hp);
          hp.connect(pg);
          pg.connect(ac.destination);
          pop.start(t);
          pop.stop(t + 0.036);
        }
      } catch (_) {}
    }

    function playFreezeSound() {
      try {
        const ac = getAudio();
        if (!ac) return;
        const now = ac.currentTime;

        // Initial crystal freeze ping
        const freqs = [1760, 2349, 3136];
        freqs.forEach((f, idx) => {
          const osc = ac.createOscillator();
          const g = ac.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(f, now + idx * 0.025);
          osc.frequency.exponentialRampToValueAtTime(f * 1.12, now + idx * 0.025 + 0.14);
          g.gain.setValueAtTime(0.07, now + idx * 0.025);
          g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.025 + 0.22);
          osc.connect(g);
          g.connect(ac.destination);
          osc.start(now + idx * 0.025);
          osc.stop(now + idx * 0.025 + 0.24);
        });

        // Shatter burst at ~155ms
        if (noiseBuffer) {
          const tShatter = now + 0.155;
          const src = ac.createBufferSource();
          src.buffer = noiseBuffer;
          const hp = ac.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.value = 3200;
          const g = ac.createGain();
          g.gain.setValueAtTime(0.22, tShatter);
          g.gain.exponentialRampToValueAtTime(0.001, tShatter + 0.24);
          src.connect(hp);
          hp.connect(g);
          g.connect(ac.destination);
          src.start(tShatter);
          src.stop(tShatter + 0.25);

          // Tinkling glass shards
          [2637, 3520, 4186, 2960].forEach((f, i) => {
            const st = tShatter + i * 0.024;
            const osc = ac.createOscillator();
            const sg = ac.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(f, st);
            osc.frequency.exponentialRampToValueAtTime(f * 0.78, st + 0.14);
            sg.gain.setValueAtTime(0.06, st);
            sg.gain.exponentialRampToValueAtTime(0.001, st + 0.15);
            osc.connect(sg);
            sg.connect(ac.destination);
            osc.start(st);
            osc.stop(st + 0.16);
          });
        }
      } catch (_) {}
    }

    function playSlingshotSound(launched) {
      try {
        const ac = getAudio();
        if (!ac) return;
        const now = ac.currentTime;

        const osc = ac.createOscillator();
        const g = ac.createGain();
        osc.type = 'triangle';
        if (launched) {
          osc.frequency.setValueAtTime(160, now);
          osc.frequency.exponentialRampToValueAtTime(480, now + 0.11);
          osc.frequency.exponentialRampToValueAtTime(110, now + 0.3);
          g.gain.setValueAtTime(0.16, now);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
          osc.connect(g);
          g.connect(ac.destination);
          osc.start(now);
          osc.stop(now + 0.34);

          if (noiseBuffer) {
            const src = ac.createBufferSource();
            src.buffer = noiseBuffer;
            const bp = ac.createBiquadFilter();
            bp.type = 'bandpass';
            bp.frequency.setValueAtTime(400, now);
            bp.frequency.exponentialRampToValueAtTime(2000, now + 0.18);
            const ng = ac.createGain();
            ng.gain.setValueAtTime(0.14, now);
            ng.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
            src.connect(bp);
            bp.connect(ng);
            ng.connect(ac.destination);
            src.start(now);
            src.stop(now + 0.24);
          }
        } else {
          osc.frequency.setValueAtTime(210, now);
          osc.frequency.exponentialRampToValueAtTime(130, now + 0.1);
          g.gain.setValueAtTime(0.07, now);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
          osc.connect(g);
          g.connect(ac.destination);
          osc.start(now);
          osc.stop(now + 0.12);
        }
      } catch (_) {}
    }

    function playRestoreSound() {
      try {
        const ac = getAudio();
        if (!ac) return;
        const now = ac.currentTime;
        [440, 554.37, 659.25].forEach((f, idx) => {
          const osc = ac.createOscillator();
          const g = ac.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(f, now + idx * 0.045);
          g.gain.setValueAtTime(0.06, now + idx * 0.045);
          g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.045 + 0.22);
          osc.connect(g);
          g.connect(ac.destination);
          osc.start(now + idx * 0.045);
          osc.stop(now + idx * 0.045 + 0.24);
        });
      } catch (_) {}
    }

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

    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    function updateDismissedUI() {
      const count = cards.filter((c) => c.classList.contains('dismissed')).length;
      if (dismissedCountEl) dismissedCountEl.textContent = String(count);
      if (restoreBtn) {
        restoreBtn.style.display = count > 0 ? 'inline-flex' : 'none';
      }
    }

    function dismissCard(card) {
      delete card.dataset.animating;
      card.style.transition = '';
      card.style.transform = '';
      card.style.clipPath = '';
      card.style.opacity = '';
      card.style.filter = '';
      card.classList.add('dismissed');
      updateDismissedUI();
    }

    function setMode(mode) {
      if (!MODE_HINTS[mode]) mode = 'browse';
      currentMode = mode;
      if (document.body && document.body.dataset) {
        document.body.dataset.physicsMode = mode;
      }
      toolButtons.forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.mode === mode);
      });
      if (toyHintEl) {
        toyHintEl.textContent = MODE_HINTS[mode];
      }
      if (dragState) {
        cancelSlingshotDrag(false);
      }
    }

    function ensureLoop() {
      if (rafId !== null) return;
      lastTime = performance.now ? performance.now() : Date.now();
      rafId = requestAnimationFrame(tick);
    }

    function hasActiveWork() {
      return (
        particles.length > 0 ||
        burnOverlays.length > 0 ||
        freezeFlashes.length > 0 ||
        iceShards.length > 0 ||
        flyingCards.length > 0 ||
        dragState !== null
      );
    }

    // ==================== BURN EFFECT ====================
    function triggerBurn(card) {
      if (card.dataset.animating === '1' || card.classList.contains('dismissed')) return;
      card.dataset.animating = '1';

      const rect = card.getBoundingClientRect();
      playBurnSound();

      const duration = 340;
      const startTime = performance.now ? performance.now() : Date.now();

      burnOverlays.push({
        card,
        x: rect.left,
        y: rect.top,
        w: rect.width,
        h: rect.height,
        start: startTime,
        duration,
        finished: false
      });

      // Spawn 78 glowing fire sparks + dark ash smoke
      const firePalette = ['#ff4d2e', '#ff7b29', '#ffad33', '#ffe066', '#ff3314'];
      for (let i = 0; i < 66; i++) {
        const px = rect.left + Math.random() * rect.width;
        const py = rect.bottom - Math.random() * (rect.height * 0.45);
        const speedY = -(90 + Math.random() * 210);
        const speedX = (Math.random() - 0.5) * 95;
        particles.push({
          kind: 'spark',
          x: px,
          y: py,
          vx: speedX,
          vy: speedY,
          size: 2 + Math.random() * 4.5,
          life: 0.45 + Math.random() * 0.55,
          maxLife: 0,
          color: firePalette[i % firePalette.length],
          drag: 0.985,
          gravity: -40 // hot updraft
        });
        particles[particles.length - 1].maxLife = particles[particles.length - 1].life;
      }

      // Dark ash & smoke plumes
      for (let i = 0; i < 24; i++) {
        const px = rect.left + Math.random() * rect.width;
        const py = rect.top + rect.height * (0.25 + Math.random() * 0.65);
        const life = 0.55 + Math.random() * 0.6;
        particles.push({
          kind: 'ash',
          x: px,
          y: py,
          vx: (Math.random() - 0.5) * 60,
          vy: -(45 + Math.random() * 95),
          size: 4 + Math.random() * 8,
          life,
          maxLife: life,
          color: i % 3 === 0 ? '#3a2c26' : '#1b1d24',
          drag: 0.97,
          gravity: -18
        });
      }

      ensureLoop();
    }

    // ==================== FREEZE & SHATTER EFFECT ====================
    function buildCrackLines(rect) {
      const cx = rect.left + rect.width * (0.35 + Math.random() * 0.3);
      const cy = rect.top + rect.height * (0.3 + Math.random() * 0.4);
      const lines = [];
      const rays = 11;
      for (let i = 0; i < rays; i++) {
        const baseAngle = (Math.PI * 2 * i) / rays + (Math.random() - 0.5) * 0.35;
        let x = cx;
        let y = cy;
        const segs = [{ x, y }];
        const steps = 3 + Math.floor(Math.random() * 3);
        const stepLen = Math.max(rect.width, rect.height) * 0.2;
        for (let s = 0; s < steps; s++) {
          const ang = baseAngle + (Math.random() - 0.5) * 0.55;
          x += Math.cos(ang) * stepLen * (0.55 + Math.random() * 0.6);
          y += Math.sin(ang) * stepLen * (0.55 + Math.random() * 0.6);
          x = Math.max(rect.left + 2, Math.min(rect.right - 2, x));
          y = Math.max(rect.top + 2, Math.min(rect.bottom - 2, y));
          segs.push({ x, y });
        }
        lines.push(segs);
      }
      return lines;
    }

    function spawnIceShards(rect) {
      const cols = 6;
      const rows = 5; // 30 polygonal ice shards
      const cellW = rect.width / cols;
      const cellH = rect.height / rows;
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const sx = rect.left + (c + 0.5) * cellW + (Math.random() - 0.5) * cellW * 0.3;
          const sy = rect.top + (r + 0.5) * cellH + (Math.random() - 0.5) * cellH * 0.3;
          const dx = sx - centerX;
          const dy = sy - centerY;
          const dist = Math.max(18, Math.hypot(dx, dy));

          // Random 4-5 vertex shard polygon
          const verts = [];
          const sides = 3 + Math.floor(Math.random() * 3);
          const rx = cellW * (0.45 + Math.random() * 0.35);
          const ry = cellH * (0.45 + Math.random() * 0.35);
          for (let v = 0; v < sides; v++) {
            const a = (Math.PI * 2 * v) / sides + (Math.random() - 0.5) * 0.4;
            verts.push({
              x: Math.cos(a) * rx * (0.65 + Math.random() * 0.45),
              y: Math.sin(a) * ry * (0.65 + Math.random() * 0.45)
            });
          }

          iceShards.push({
            x: sx,
            y: sy,
            vx: (dx / dist) * (95 + Math.random() * 170) + (Math.random() - 0.5) * 60,
            vy: (dy / dist) * (70 + Math.random() * 120) - 95 - Math.random() * 70,
            rot: Math.random() * Math.PI * 2,
            vRot: (Math.random() - 0.5) * 11,
            verts,
            alpha: 0.92,
            tint: (r + c) % 3 === 0 ? 'rgba(224, 252, 255, 0.78)' : 'rgba(56, 224, 255, 0.56)'
          });
        }
      }

      // Ice mist sparkles
      for (let i = 0; i < 22; i++) {
        const life = 0.35 + Math.random() * 0.45;
        particles.push({
          kind: 'frost',
          x: rect.left + Math.random() * rect.width,
          y: rect.top + Math.random() * rect.height,
          vx: (Math.random() - 0.5) * 160,
          vy: (Math.random() - 0.5) * 140 - 40,
          size: 2 + Math.random() * 3.5,
          life,
          maxLife: life,
          color: i % 2 === 0 ? '#bff8ff' : '#38e0ff',
          drag: 0.95,
          gravity: 140
        });
      }
    }

    function triggerFreeze(card) {
      if (card.dataset.animating === '1' || card.classList.contains('dismissed')) return;
      card.dataset.animating = '1';

      const rect = card.getBoundingClientRect();
      playFreezeSound();

      card.style.transition = 'filter 0.14s ease, transform 0.14s ease';
      card.style.filter = 'brightness(1.22) saturate(1.4) hue-rotate(155deg)';
      card.style.transform = 'scale(1.015)';

      const startTime = performance.now ? performance.now() : Date.now();
      freezeFlashes.push({
        card,
        x: rect.left,
        y: rect.top,
        w: rect.width,
        h: rect.height,
        cracks: buildCrackLines(rect),
        start: startTime,
        duration: 165,
        shattered: false
      });

      ensureLoop();
    }

    // ==================== SLINGSHOT EFFECT ====================
    function extractCardSnapshot(card, rect) {
      const titleEl = card.querySelector('h3');
      const pillEl = card.querySelector('.p-pill');
      return {
        w: rect.width,
        h: rect.height,
        title: titleEl ? titleEl.textContent.trim().slice(0, 38) : 'SaudaLabs Card',
        pill: pillEl ? pillEl.textContent.trim().slice(0, 26) : 'SAUDALABS'
      };
    }

    function cancelSlingshotDrag(withSnapSound) {
      if (!dragState) return;
      const card = dragState.card;
      dragState = null;
      card.style.transition = 'transform 0.28s cubic-bezier(0.22, 1.4, 0.36, 1)';
      card.style.transform = '';
      if (withSnapSound) playSlingshotSound(false);
      setTimeout(() => {
        if (!card.classList.contains('dismissed')) {
          card.style.transition = '';
        }
      }, 300);
    }

    function launchCardGhost(card, rect, pullDx, pullDy) {
      const dist = Math.hypot(pullDx, pullDy);
      const nx = -pullDx / Math.max(1, dist);
      const ny = -pullDy / Math.max(1, dist);
      const speed = Math.min(2100, Math.max(780, dist * 9.5));

      const snap = extractCardSnapshot(card, rect);
      const visualPullX = pullDx * 0.42;
      const visualPullY = pullDy * 0.42;

      flyingCards.push({
        x: rect.left + rect.width / 2 + visualPullX,
        y: rect.top + rect.height / 2 + visualPullY,
        vx: nx * speed,
        vy: ny * speed - 120,
        rot: (visualPullX * 0.06 * Math.PI) / 180,
        vRot: ((nx >= 0 ? 1 : -1) * (3.5 + Math.min(7, dist / 28))),
        w: snap.w,
        h: snap.h,
        title: snap.title,
        pill: snap.pill,
        alpha: 1,
        trailTimer: 0
      });

      // Launch burst sparks at release origin
      const burstColors = ['#f5b95b', '#22d3ee', '#ff6b35', '#fff2c2'];
      for (let i = 0; i < 20; i++) {
        const life = 0.28 + Math.random() * 0.32;
        particles.push({
          kind: 'spark',
          x: rect.left + rect.width / 2 + visualPullX,
          y: rect.top + rect.height / 2 + visualPullY,
          vx: nx * (180 + Math.random() * 300) + (Math.random() - 0.5) * 180,
          vy: ny * (180 + Math.random() * 300) + (Math.random() - 0.5) * 180,
          size: 2.2 + Math.random() * 3.5,
          life,
          maxLife: life,
          color: burstColors[i % burstColors.length],
          drag: 0.94,
          gravity: 220
        });
      }

      playSlingshotSound(true);
      dismissCard(card);
      ensureLoop();
    }

    function onPointerDown(e) {
      if (currentMode !== 'slingshot') return;
      if (e.button !== undefined && e.button !== 0) return;
      const card = e.target && e.target.closest ? e.target.closest('[data-destructible]') : null;
      if (!card || card.classList.contains('dismissed') || card.dataset.animating === '1') return;

      e.preventDefault();
      const rect = card.getBoundingClientRect();
      card.style.transition = 'none';
      dragState = {
        card,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        curX: e.clientX,
        curY: e.clientY,
        rect
      };

      try {
        if (card.setPointerCapture && e.pointerId !== undefined) {
          card.setPointerCapture(e.pointerId);
        }
      } catch (_) {}

      ensureLoop();
    }

    function onPointerMove(e) {
      if (!dragState) return;
      if (dragState.pointerId !== undefined && e.pointerId !== undefined && e.pointerId !== dragState.pointerId) return;

      dragState.curX = e.clientX;
      dragState.curY = e.clientY;
      const dx = dragState.curX - dragState.startX;
      const dy = dragState.curY - dragState.startY;
      const dist = Math.hypot(dx, dy);

      // Elastic dampened pull on DOM card
      const maxPull = 140;
      const scale = dist > 0 ? Math.min(maxPull, dist * 0.45) / dist : 0;
      const pullX = dx * scale;
      const pullY = dy * scale;
      const rotDeg = Math.max(-14, Math.min(14, pullX * 0.08));

      dragState.card.style.transform = `translate(${pullX.toFixed(1)}px, ${pullY.toFixed(1)}px) rotate(${rotDeg.toFixed(2)}deg) scale(0.98)`;
    }

    function onPointerUp(e) {
      if (!dragState) return;
      if (dragState.pointerId !== undefined && e.pointerId !== undefined && e.pointerId !== dragState.pointerId) return;

      const state = dragState;
      const dx = (e.clientX !== undefined ? e.clientX : state.curX) - state.startX;
      const dy = (e.clientY !== undefined ? e.clientY : state.curY) - state.startY;
      const dist = Math.hypot(dx, dy);

      suppressNextClickUntil = Date.now() + 260;

      if (dist > 35) {
        dragState = null;
        launchCardGhost(state.card, state.rect, dx, dy);
      } else {
        cancelSlingshotDrag(dist > 6);
      }
    }

    // ==================== RENDER & PHYSICS STEP ====================
    function drawSlingshotOverlay() {
      if (!dragState || !ctx) return;
      const { startX, startY, curX, curY, rect } = dragState;
      const dx = curX - startX;
      const dy = curY - startY;
      const dist = Math.hypot(dx, dy);

      const anchorCenterX = rect.left + rect.width / 2;
      const anchorCenterY = rect.top + rect.height / 2;
      const anchorLeftX = rect.left + 26;
      const anchorRightX = rect.right - 26;
      const anchorY = rect.top + rect.height * 0.5;

      const pullRatio = Math.min(1, dist / 140);
      const readyToFire = dist > 35;

      ctx.save();

      // Glowing rubber bands from anchor corners to pulled pointer
      ctx.lineWidth = 3.5 + pullRatio * 2.5;
      ctx.lineCap = 'round';
      ctx.strokeStyle = readyToFire ? '#f5b95b' : 'rgba(154, 169, 196, 0.75)';
      ctx.shadowColor = readyToFire ? 'rgba(245, 185, 91, 0.8)' : 'rgba(34, 211, 238, 0.3)';
      ctx.shadowBlur = readyToFire ? 14 : 6;

      ctx.beginPath();
      ctx.moveTo(anchorLeftX, anchorY);
      ctx.lineTo(curX, curY);
      ctx.lineTo(anchorRightX, anchorY);
      ctx.stroke();

      // Anchor ring
      ctx.beginPath();
      ctx.arc(anchorCenterX, anchorCenterY, 7, 0, Math.PI * 2);
      ctx.fillStyle = readyToFire ? '#22d3ee' : 'rgba(255,255,255,0.5)';
      ctx.fill();

      // Aim arrow in opposite (launch!) direction
      if (dist > 10) {
        const nx = -dx / dist;
        const ny = -dy / dist;
        const arrowLen = Math.min(190, 28 + dist * 1.15);
        const tipX = anchorCenterX + nx * arrowLen;
        const tipY = anchorCenterY + ny * arrowLen;

        ctx.setLineDash([7, 6]);
        ctx.lineWidth = 3;
        ctx.strokeStyle = readyToFire ? '#22d3ee' : 'rgba(255,255,255,0.4)';
        ctx.shadowColor = '#22d3ee';
        ctx.shadowBlur = readyToFire ? 12 : 0;
        ctx.beginPath();
        ctx.moveTo(anchorCenterX, anchorCenterY);
        ctx.lineTo(tipX, tipY);
        ctx.stroke();
        ctx.setLineDash([]);

        // Arrowhead
        const headSize = 11;
        const angle = Math.atan2(ny, nx);
        ctx.fillStyle = readyToFire ? '#22d3ee' : 'rgba(255,255,255,0.45)';
        ctx.beginPath();
        ctx.moveTo(tipX, tipY);
        ctx.lineTo(tipX - headSize * Math.cos(angle - 0.45), tipY - headSize * Math.sin(angle - 0.45));
        ctx.lineTo(tipX - headSize * Math.cos(angle + 0.45), tipY - headSize * Math.sin(angle + 0.45));
        ctx.closePath();
        ctx.fill();
      }

      // Tension badge near pointer
      ctx.shadowBlur = 0;
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.fillStyle = readyToFire ? '#ffd485' : '#cbd5e1';
      ctx.fillText(readyToFire ? 'RELEASE TO FLING!' : `PULL ${Math.round(dist)}/35px`, curX + 14, curY - 12);

      ctx.restore();
    }

    function tick(now) {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (ctx) {
        ctx.clearRect(0, 0, viewW, viewH);
      }

      // 1. Update & render burn edge overlays (bottom -> top over ~340ms)
      for (let i = burnOverlays.length - 1; i >= 0; i--) {
        const b = burnOverlays[i];
        const p = Math.min(1, (now - b.start) / b.duration);

        // Clip DOM card bottom-to-top as burn sweeps upward
        const clipBottomPct = (p * 100).toFixed(1);
        b.card.style.clipPath = `inset(0 0 ${clipBottomPct}% 0)`;
        b.card.style.opacity = String(Math.max(0.15, 1 - p * 0.45));

        const burnY = b.y + b.h * (1 - p);

        // Spawn continuous sparks along the live glowing burn line
        if (Math.random() < 0.92 && p < 0.96) {
          for (let s = 0; s < 3; s++) {
            const life = 0.25 + Math.random() * 0.38;
            particles.push({
              kind: 'spark',
              x: b.x + Math.random() * b.w,
              y: burnY + (Math.random() - 0.5) * 8,
              vx: (Math.random() - 0.5) * 85,
              vy: -(75 + Math.random() * 140),
              size: 1.8 + Math.random() * 3.2,
              life,
              maxLife: life,
              color: s === 0 ? '#fff0a6' : '#ff6b2b',
              drag: 0.98,
              gravity: -35
            });
          }
        }

        if (ctx) {
          ctx.save();
          const grad = ctx.createLinearGradient(0, burnY - 22, 0, burnY + 18);
          grad.addColorStop(0, 'rgba(255, 77, 46, 0)');
          grad.addColorStop(0.45, 'rgba(255, 120, 36, 0.85)');
          grad.addColorStop(0.65, 'rgba(255, 232, 130, 0.98)');
          grad.addColorStop(1, 'rgba(30, 18, 12, 0)');
          ctx.fillStyle = grad;
          ctx.fillRect(b.x - 4, burnY - 22, b.w + 8, 40);
          ctx.restore();
        }

        if (p >= 1) {
          dismissCard(b.card);
          burnOverlays.splice(i, 1);
        }
      }

      // 2. Update & render freeze crystalline crack flashes (~165ms)
      for (let i = freezeFlashes.length - 1; i >= 0; i--) {
        const f = freezeFlashes[i];
        const p = Math.min(1, (now - f.start) / f.duration);

        if (ctx) {
          ctx.save();
          ctx.fillStyle = `rgba(120, 235, 255, ${0.18 + p * 0.22})`;
          ctx.strokeStyle = 'rgba(210, 252, 255, 0.92)';
          ctx.lineWidth = 2;
          ctx.fillRect(f.x, f.y, f.w, f.h);
          ctx.strokeRect(f.x, f.y, f.w, f.h);

          // Crystalline crack lines
          ctx.shadowColor = '#38e0ff';
          ctx.shadowBlur = 12;
          ctx.lineWidth = 2.2;
          ctx.strokeStyle = '#e6fdff';
          for (const segs of f.cracks) {
            ctx.beginPath();
            ctx.moveTo(segs[0].x, segs[0].y);
            const maxIdx = Math.max(1, Math.ceil((segs.length - 1) * Math.min(1, p * 1.45)));
            for (let k = 1; k <= maxIdx && k < segs.length; k++) {
              ctx.lineTo(segs[k].x, segs[k].y);
            }
            ctx.stroke();
          }
          ctx.restore();
        }

        if (p >= 1 && !f.shattered) {
          f.shattered = true;
          spawnIceShards({ left: f.x, top: f.y, right: f.x + f.w, bottom: f.y + f.h, width: f.w, height: f.h });
          dismissCard(f.card);
          freezeFlashes.splice(i, 1);
        }
      }

      // 3. Update & render tumbling ice shards
      for (let i = iceShards.length - 1; i >= 0; i--) {
        const s = iceShards[i];
        s.vy += 880 * dt;
        s.vx *= 0.992;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.rot += s.vRot * dt;
        if (s.y > viewH * 0.72) {
          s.alpha -= 1.35 * dt;
        }

        if (ctx && s.alpha > 0) {
          ctx.save();
          ctx.translate(s.x, s.y);
          ctx.rotate(s.rot);
          ctx.globalAlpha = Math.max(0, s.alpha);
          ctx.fillStyle = s.tint;
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(s.verts[0].x, s.verts[0].y);
          for (let v = 1; v < s.verts.length; v++) {
            ctx.lineTo(s.verts[v].x, s.verts[v].y);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }

        if (s.y > viewH + 120 || s.alpha <= 0) {
          iceShards.splice(i, 1);
        }
      }

      // 4. Update & render slingshot flying card ghosts
      for (let i = flyingCards.length - 1; i >= 0; i--) {
        const fc = flyingCards[i];
        fc.vy += 540 * dt;
        fc.x += fc.vx * dt;
        fc.y += fc.vy * dt;
        fc.rot += fc.vRot * dt;
        fc.trailTimer += dt;

        if (fc.trailTimer >= 0.018) {
          fc.trailTimer = 0;
          const life = 0.28 + Math.random() * 0.22;
          particles.push({
            kind: 'spark',
            x: fc.x + (Math.random() - 0.5) * 34,
            y: fc.y + (Math.random() - 0.5) * 34,
            vx: -fc.vx * 0.08 + (Math.random() - 0.5) * 60,
            vy: -fc.vy * 0.08 + (Math.random() - 0.5) * 60,
            size: 2.5 + Math.random() * 3,
            life,
            maxLife: life,
            color: Math.random() > 0.4 ? '#f5b95b' : '#22d3ee',
            drag: 0.94,
            gravity: 60
          });
        }

        if (ctx) {
          ctx.save();
          ctx.translate(fc.x, fc.y);
          ctx.rotate(fc.rot);
          const scale = 0.85;
          ctx.scale(scale, scale);
          const hw = fc.w / 2;
          const hh = fc.h / 2;

          ctx.shadowColor = 'rgba(245, 185, 91, 0.45)';
          ctx.shadowBlur = 20;
          ctx.fillStyle = 'rgba(14, 20, 36, 0.94)';
          ctx.strokeStyle = '#f5b95b';
          ctx.lineWidth = 2;

          if (ctx.roundRect) {
            ctx.beginPath();
            ctx.roundRect(-hw, -hh, fc.w, fc.h, 16);
            ctx.fill();
            ctx.stroke();
          } else {
            ctx.fillRect(-hw, -hh, fc.w, fc.h);
            ctx.strokeRect(-hw, -hh, fc.w, fc.h);
          }

          // Top visual strip accent
          ctx.shadowBlur = 0;
          ctx.fillStyle = 'rgba(34, 211, 238, 0.16)';
          ctx.fillRect(-hw + 12, -hh + 12, fc.w - 24, Math.min(110, fc.h * 0.42));

          ctx.fillStyle = '#ffd485';
          ctx.font = '600 11px "JetBrains Mono", monospace';
          ctx.fillText(fc.pill, -hw + 22, -hh + 34);

          ctx.fillStyle = '#f3f0e9';
          ctx.font = '700 16px "Space Grotesk", sans-serif';
          ctx.fillText(fc.title, -hw + 22, 14);
          ctx.restore();
        }

        const margin = Math.max(fc.w, fc.h) + 180;
        if (fc.x < -margin || fc.x > viewW + margin || fc.y < -margin || fc.y > viewH + margin) {
          flyingCards.splice(i, 1);
        }
      }

      // 5. Update & render sparks / ash / frost particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.life -= dt;
        if (pt.life <= 0) {
          particles.splice(i, 1);
          continue;
        }
        pt.vy += (pt.gravity || 0) * dt;
        pt.vx *= pt.drag || 0.98;
        pt.vy *= pt.drag || 0.98;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;

        if (ctx) {
          const alpha = Math.max(0, pt.life / pt.maxLife);
          ctx.save();
          ctx.globalAlpha = pt.kind === 'ash' ? alpha * 0.65 : alpha;
          ctx.fillStyle = pt.color;
          if (pt.kind === 'spark') {
            ctx.shadowColor = pt.color;
            ctx.shadowBlur = 8;
          }
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size * (pt.kind === 'ash' ? 1 + (1 - alpha) * 0.7 : 0.4 + alpha * 0.6), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // 6. Slingshot rubber band & aim arrow on top
      drawSlingshotOverlay();

      if (hasActiveWork()) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = null;
        if (ctx) ctx.clearRect(0, 0, viewW, viewH);
      }
    }

    // ==================== EVENT WIRING ====================
    toolButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        setMode(btn.dataset.mode || 'browse');
      });
    });

    cards.forEach((card) => {
      // Intercept clicks in destructible modes so links never open accidentally
      card.addEventListener(
        'click',
        (e) => {
          if (Date.now() < suppressNextClickUntil) {
            e.preventDefault();
            e.stopPropagation();
            return;
          }
          if (currentMode === 'browse') return;

          e.preventDefault();
          e.stopPropagation();

          if (currentMode === 'burn') {
            triggerBurn(card);
          } else if (currentMode === 'freeze') {
            triggerFreeze(card);
          }
        },
        true
      );
    });

    document.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);

    if (restoreBtn) {
      restoreBtn.addEventListener('click', () => {
        const dismissed = cards.filter((c) => c.classList.contains('dismissed'));
        if (dismissed.length === 0) return;

        playRestoreSound();
        dismissed.forEach((card) => {
          delete card.dataset.animating;
          card.style.transition = '';
          card.style.transform = '';
          card.style.clipPath = '';
          card.style.opacity = '';
          card.style.filter = '';
          card.classList.remove('dismissed');
          card.classList.add('restoring');
          setTimeout(() => card.classList.remove('restoring'), 420);
        });
        updateDismissedUI();
      });
    }

    setMode(currentMode);
    updateDismissedUI();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initCardPhysics);
  } else {
    initCardPhysics();
  }
})();
