/*!
 * SaudaLabs — the toy bar
 *
 * Burn, freeze or slingshot the cards you have already seen. The fire and the ice
 * themselves live in fx.js; this file only decides who deserves them.
 *
 * Yes, you can throw the portfolio of the person who made this website off the
 * screen. No, they will not take it personally. (They will.)
 */
(() => {
  'use strict';

  const FX = window.SaudaFX;
  const A = window.SaudaAudio;
  const t = window.SaudaI18n.t;

  const MODES = ['browse', 'burn', 'freeze', 'slingshot'];
  const FLING_AT = 35;  // px of pull before the rubber band means business
  const MAX_PULL = 140;

  const buttons = [...document.querySelectorAll('.tool-btn[data-mode-set]')];
  const cards = [...document.querySelectorAll('[data-destructible]')];
  const restoreBtn = document.getElementById('btnRestoreCards');
  const hint = document.getElementById('toyHint');

  let mode = 'browse';
  let drag = null;
  let ignoreClicksUntil = 0;
  let leave = null; // our way out of the shared animation loop
  const ghosts = []; // cards currently in flight

  const gone = card => card.classList.contains('dismissed') || card.dataset.busy === '1';

  function refresh() {
    const n = cards.filter(c => c.classList.contains('dismissed')).length;
    restoreBtn.hidden = n === 0;
    restoreBtn.textContent = t('toy.restore', { n });
    hint.textContent = t('toy.hint.' + mode);
  }

  function dismiss(card) {
    delete card.dataset.busy;
    FX.tidy(card);
    card.classList.add('dismissed');
    refresh();
  }

  function setMode(next) {
    mode = MODES.includes(next) ? next : 'browse';
    document.body.dataset.physicsMode = mode;
    buttons.forEach(b => {
      b.classList.toggle('active', b.dataset.modeSet === mode);
      b.setAttribute('aria-pressed', String(b.dataset.modeSet === mode));
    });
    if (drag) letGo(false);
    refresh();
  }

  /* ---------- slingshot ---------- */

  function letGo(withSound) {
    const { card } = drag;
    drag = null;
    card.style.transition = 'transform 0.28s cubic-bezier(0.22, 1.4, 0.36, 1)';
    card.style.transform = '';
    if (withSound) A.sfx.snap();
    setTimeout(() => { card.style.transition = ''; }, 300);
  }

  function fling(card, rect, dx, dy) {
    const dist = Math.hypot(dx, dy);
    const nx = -dx / dist;
    const ny = -dy / dist;
    const speed = Math.min(2100, Math.max(780, dist * 9.5));
    const x = rect.left + rect.width / 2 + dx * 0.42;
    const y = rect.top + rect.height / 2 + dy * 0.42;
    ghosts.push({
      x, y,
      vx: nx * speed,
      vy: ny * speed - 120,
      rot: 0,
      spin: (nx >= 0 ? 1 : -1) * (3.5 + Math.min(7, dist / 28)),
      w: rect.width,
      h: rect.height,
      title: card.querySelector('h3').textContent.trim().slice(0, 38)
    });
    FX.burst(x, y, ['#f5b95b', '#22d3ee', '#ff6b35'], 20);
    A.sfx.sling();
    dismiss(card);
  }

  function startPainting() {
    if (!leave) leave = FX.join({ move, draw });
  }

  document.addEventListener('pointerdown', e => {
    if (mode !== 'slingshot' || e.button !== 0) return;
    const card = e.target.closest('[data-destructible]');
    if (!card || gone(card)) return;
    e.preventDefault();
    card.style.transition = 'none';
    drag = { card, id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, rect: card.getBoundingClientRect() };
    card.setPointerCapture(e.pointerId);
    startPainting();
  }, true);

  window.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    drag.x = e.clientX;
    drag.y = e.clientY;
    const dx = drag.x - drag.x0;
    const dy = drag.y - drag.y0;
    const dist = Math.hypot(dx, dy);
    const k = dist ? Math.min(MAX_PULL, dist * 0.45) / dist : 0; // the further you pull, the harder it fights
    const tilt = Math.max(-14, Math.min(14, dx * k * 0.08));
    drag.card.style.transform = `translate(${(dx * k).toFixed(1)}px, ${(dy * k).toFixed(1)}px) rotate(${tilt.toFixed(2)}deg) scale(0.98)`;
  });

  function release(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const { card, rect, x0, y0, x, y } = drag;
    const dx = x - x0;
    const dy = y - y0;
    const dist = Math.hypot(dx, dy);
    ignoreClicksUntil = Date.now() + 260; // the browser fires a click after a drag; it means nothing to us
    if (dist > FLING_AT && e.type === 'pointerup') {
      drag = null;
      fling(card, rect, dx, dy);
    } else {
      letGo(dist > 6);
    }
  }
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);

  function paintBand(ctx) {
    const { x0, y0, x, y, rect } = drag;
    const dx = x - x0;
    const dy = y - y0;
    const dist = Math.hypot(dx, dy);
    const ready = dist > FLING_AT;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = 3.5 + Math.min(1, dist / MAX_PULL) * 2.5;
    ctx.strokeStyle = ready ? '#f5b95b' : 'rgba(154, 169, 196, 0.75)';
    ctx.beginPath();
    ctx.moveTo(rect.left + 26, cy);
    ctx.lineTo(x, y);
    ctx.lineTo(rect.right - 26, cy);
    ctx.stroke();

    if (dist > 10) { // the arrow points where the card is about to have a very bad day
      const len = Math.min(190, 28 + dist * 1.15);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.atan2(-dy, -dx));
      ctx.strokeStyle = ctx.fillStyle = ready ? '#22d3ee' : 'rgba(160, 170, 190, 0.7)';
      ctx.lineWidth = 3;
      ctx.setLineDash([7, 6]);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(len, 0); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(len + 8, 0); ctx.lineTo(len - 5, -7); ctx.lineTo(len - 5, 7); ctx.fill();
      ctx.restore();
    }
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillStyle = ready ? '#ffb020' : '#8b98b3';
    ctx.fillText(ready ? t('toy.release') : `${Math.round(dist)} / ${FLING_AT}px`, x + 14, y - 12);
    ctx.restore();
  }

  function move(now, raw) {
    const dt = Math.min(0.05, raw);
    let w = 0;
    for (const g of ghosts) {
      g.vy += 540 * dt;
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      g.rot += g.spin * dt;
      const far = Math.max(g.w, g.h) + 180;
      if (g.x < -far || g.x > window.innerWidth + far || g.y > window.innerHeight + far || g.y < -far * 2) continue;
      ghosts[w++] = g;
      if (Math.random() < dt * 60) FX.mote(g.x, g.y, -g.vx * 0.08, -g.vy * 0.08, 4, 0.4, Math.random() > 0.4 ? '#f5b95b' : '#22d3ee', { drag: 0.94, g: 60 });
      const half = Math.hypot(g.w, g.h) * 0.43 + 3;
      FX.reach(g.x - half, g.y - half, g.x + half, g.y + half);
    }
    ghosts.length = w;
    if (drag) {
      const { rect, x, y } = drag;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      FX.reach(Math.min(rect.left, x - 10, cx - 205), Math.min(rect.top, y - 30, cy - 205), Math.max(rect.right, x + 150, cx + 205), Math.max(rect.bottom, y + 10, cy + 205));
    } else if (!w) {
      leave();
      leave = null;
    }
  }

  function draw(ctx) {
    for (const g of ghosts) {
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(g.rot);
      ctx.scale(0.85, 0.85);
      ctx.fillStyle = 'rgba(14, 20, 36, 0.94)';
      ctx.strokeStyle = '#f5b95b';
      ctx.lineWidth = 2;
      ctx.fillRect(-g.w / 2, -g.h / 2, g.w, g.h);
      ctx.strokeRect(-g.w / 2, -g.h / 2, g.w, g.h);
      ctx.fillStyle = 'rgba(34, 211, 238, 0.16)';
      ctx.fillRect(-g.w / 2 + 12, -g.h / 2 + 12, g.w - 24, g.h * 0.42);
      ctx.fillStyle = '#f3f0e9';
      ctx.font = '700 16px system-ui, sans-serif';
      ctx.fillText(g.title, -g.w / 2 + 22, 24);
      ctx.restore();
    }
    if (drag) paintBand(ctx);
  }

  /* ---------- wiring ---------- */

  buttons.forEach(b => b.addEventListener('click', () => setMode(b.dataset.modeSet)));

  cards.forEach(card => card.addEventListener('click', e => {
    if (mode === 'browse' && Date.now() >= ignoreClicksUntil) return;
    e.preventDefault(); // links must not open while their card is on fire
    e.stopPropagation();
    if ((mode !== 'burn' && mode !== 'freeze') || gone(card)) return;
    card.dataset.busy = '1';
    FX[mode](card).then(() => dismiss(card));
  }, true));

  restoreBtn.addEventListener('click', () => {
    A.sfx.restore();
    cards.filter(c => c.classList.contains('dismissed')).forEach(card => {
      card.classList.remove('dismissed');
      card.classList.add('restoring');
      setTimeout(() => card.classList.remove('restoring'), 420);
    });
    refresh();
  });

  document.addEventListener('sauda:lang', refresh);
  setMode('browse');
})();
