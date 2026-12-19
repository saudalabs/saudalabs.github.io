/*!
 * SaudaLabs — the toy bar (now works on LITERALLY the whole site!)
 *
 * Burn, freeze or slingshot almost any element across every tab: header, hero,
 * titles, nav items, cards, timeline steps, badges, buttons, images, and footer.
 * The ONLY protected pieces are the toy bar itself and the Restore button —
 * because even chaos needs an undo button.
 */
(() => {
  'use strict';

  const FX = window.SaudaFX;
  const A = window.SaudaAudio;
  const t = window.SaudaI18n.t;

  const MODES = ['browse', 'burn', 'freeze', 'slingshot'];
  const FLING_AT = 35;  // px of pull before the rubber band means business
  const MAX_PULL = 140;

  const PROTECTED_SELECTOR = '#toyBar, #gate, #stage, #endPanel, #demoDialog, #fxCanvas';
  // Structural containers we never vaporize directly (so a stray pixel click doesn't delete a whole tab).
  const SHELL_SELECTOR = 'html, body, #world, #siteMain, .tab-panel, .portfolio-grid, .timeline, .grid-3, .topbar-inner, .nav-row, .hero-quick-stats';
  // Meaningful atomic units we snap to when clicking nested text/spans.
  const TARGET_SELECTOR = [
    '.btn', '.tab-btn', '.boss-btn', '.boss-more', '.look-btn', '.brand',
    '.p-pill', '.eyebrow', '.t-head', '.t-icon', '.t-num', '.tier-price',
    '.stat-tile', '.cta-row', '.p-actions', '.p-visual',
    'h1', 'h2', 'h3', 'p', 'img', 'svg', 'a', 'code',
    '.p-card', '.t-step', '.tier-card', '.hero-strip', '.card',
    '.topbar', 'footer', '.look'
  ].join(', ');

  const buttons = [...document.querySelectorAll('.tool-btn[data-mode-set]')];
  const restoreBtn = document.getElementById('btnRestoreCards');
  const hint = document.getElementById('toyHint');
  const world = document.getElementById('world');

  let mode = 'browse';
  let drag = null;
  let hovered = null;
  let ignoreClicksUntil = 0;
  let leave = null; // our way out of the shared animation loop
  const ghosts = []; // elements currently in flight
  const destroyed = new Set();

  const gone = el => el.classList.contains('dismissed') || el.dataset.busy === '1';

  function isProtected(el) {
    if (!el || !world.contains(el)) return true;
    if (el.closest(PROTECTED_SELECTOR)) return true;
    if (el.matches(SHELL_SELECTOR)) return true;
    return false;
  }

  /* Picks the exact element under the pointer without accidentally nuking #world or #toyBar. */
  function pickTarget(raw) {
    if (!(raw instanceof Element)) return null;
    if (!world.contains(raw) || raw.closest(PROTECTED_SELECTOR)) return null;
    let el = raw.closest(TARGET_SELECTOR);
    while (el && (isProtected(el) || el.classList.contains('dismissed'))) {
      el = el.parentElement ? el.parentElement.closest(TARGET_SELECTOR) : null;
    }
    if (!el || isProtected(el)) return null;
    // Don't accidentally grab an ancestor that wraps #toyBar (safety belt).
    const toyBar = document.getElementById('toyBar');
    if (toyBar && el.contains(toyBar)) return null;
    // Skip zero-size or hidden elements.
    const r = el.getBoundingClientRect();
    if (r.width < 6 || r.height < 6) return null;
    return el;
  }

  function clearHover() {
    if (hovered) { hovered.classList.remove('fx-target'); hovered = null; }
  }

  function refresh() {
    const n = destroyed.size;
    restoreBtn.hidden = n === 0;
    restoreBtn.textContent = t('toy.restore', { n });
    hint.textContent = t('toy.hint.' + mode);
  }

  function dismiss(el) {
    delete el.dataset.busy;
    if (el === hovered) clearHover();
    if (el.dataset.origDisplay) { el.style.display = el.dataset.origDisplay; delete el.dataset.origDisplay; }
    FX.tidy(el);
    el.classList.add('dismissed');
    destroyed.add(el);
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
    clearHover();
    refresh();
  }

  /* ---------- hover highlight in destruction mode ---------- */

  document.addEventListener('pointermove', e => {
    if (mode === 'browse' || drag) { clearHover(); return; }
    if (document.documentElement.classList.contains('playing')) { clearHover(); return; }
    const next = pickTarget(e.target);
    if (next === hovered) return;
    clearHover();
    if (next && !gone(next)) {
      hovered = next;
      hovered.classList.add('fx-target');
    }
  }, { passive: true });

  document.addEventListener('pointerleave', clearHover);

  /* ---------- slingshot ---------- */

  function labelOf(el) {
    const head = el.querySelector && el.querySelector('h3, h2, h1');
    const txt = (head ? head.textContent : el.textContent || el.getAttribute('alt') || el.tagName) || '';
    return txt.replace(/\s+/g, ' ').trim().slice(0, 34) || 'YEET';
  }

  function letGo(withSound) {
    const { card } = drag;
    drag = null;
    card.style.transition = 'transform 0.28s cubic-bezier(0.22, 1.4, 0.36, 1)';
    card.style.transform = '';
    if (withSound) A.sfx.snap();
    setTimeout(() => {
      card.style.transition = '';
      if (card.dataset.origDisplay) { card.style.display = card.dataset.origDisplay; delete card.dataset.origDisplay; }
    }, 300);
  }

  function fling(el, rect, dx, dy) {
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
      w: Math.max(64, Math.min(rect.width, 460)),
      h: Math.max(34, Math.min(rect.height, 260)),
      title: labelOf(el)
    });
    FX.burst(x, y, ['#f5b95b', '#22d3ee', '#ff6b35'], 20);
    A.sfx.sling();
    dismiss(el);
  }

  function startPainting() {
    if (!leave) leave = FX.join({ move, draw });
  }

  document.addEventListener('pointerdown', e => {
    if (mode !== 'slingshot' || e.button !== 0) return;
    if (document.documentElement.classList.contains('playing')) return;
    const el = pickTarget(e.target);
    if (!el || gone(el)) return;
    e.preventDefault();
    e.stopPropagation();
    clearHover();
    if (getComputedStyle(el).display === 'inline') {
      el.dataset.origDisplay = el.style.display || 'inline';
      el.style.display = 'inline-block';
    }
    el.style.transition = 'none';
    drag = { card: el, id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, rect: el.getBoundingClientRect() };
    try { el.setPointerCapture(e.pointerId); } catch (_) { /* SVG or detached node */ }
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
    ctx.moveTo(rect.left + Math.min(26, rect.width * 0.2), cy);
    ctx.lineTo(x, y);
    ctx.lineTo(rect.right - Math.min(26, rect.width * 0.2), cy);
    ctx.stroke();

    if (dist > 10) { // the arrow points where this element is about to have a very bad day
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
      ctx.fillRect(-g.w / 2 + 8, -g.h / 2 + 8, g.w - 16, Math.max(10, g.h * 0.38));
      ctx.fillStyle = '#f3f0e9';
      ctx.font = '700 14px system-ui, sans-serif';
      ctx.fillText(g.title, -g.w / 2 + 12, 6);
      ctx.restore();
    }
    if (drag) paintBand(ctx);
  }

  /* ---------- wiring ---------- */

  buttons.forEach(b => b.addEventListener('click', () => setMode(b.dataset.modeSet)));

  // Capture-phase delegation across the whole #world so links, buttons, tabs,
  // header items, hero, footer, images, badges, and newly visited tabs all play along!
  document.addEventListener('click', e => {
    if (document.documentElement.classList.contains('playing')) return;
    if (e.target instanceof Element && e.target.closest(PROTECTED_SELECTOR)) return;
    if (mode === 'browse' && Date.now() >= ignoreClicksUntil) return;
    if (mode === 'slingshot' || Date.now() < ignoreClicksUntil) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    const el = pickTarget(e.target);
    if (!el || gone(el)) return;
    e.preventDefault(); // links & buttons must not navigate while on fire
    e.stopPropagation();
    el.dataset.busy = '1';
    FX[mode](el).then(() => dismiss(el));
  }, true);

  restoreBtn.addEventListener('click', () => {
    if (!destroyed.size) return;
    A.sfx.restore();
    const list = [...destroyed];
    destroyed.clear();
    list.forEach(el => {
      el.classList.remove('dismissed');
      FX.tidy(el);
      el.classList.add('restoring');
      setTimeout(() => el.classList.remove('restoring'), 420);
    });
    refresh();
  });

  document.addEventListener('sauda:lang', refresh);
  setMode('browse');
})();
