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
  const FIRE_AT = 0.06;  // power below this and the rubber band just sighs
  const GRAVITY = 540;

  const PROTECTED_SELECTOR = '#toyBar, #toyDock, #toast, #gate, #stage, #endPanel, #demoDialog, #fxCanvas, #eggs';
  // Structural containers we never vaporize directly (so a stray pixel click doesn't delete a whole tab).
  const SHELL_SELECTOR = 'html, body, #world, #siteMain, .tab-panel, .portfolio-grid, .timeline, .grid-3, .topbar-inner, .nav-row, .guide, .timeline-list';
  // Meaningful atomic units we snap to when clicking nested text/spans.
  const TARGET_SELECTOR = [
    '.btn', '.tab-btn', '.boss-btn', '.boss-more', '.look-btn', '.brand',
    '.p-pill', '.eyebrow', '.t-head', '.t-icon', '.t-num', '.tier-price',
    '.guide-item', '.logo-parts', '.cta-row', '.p-actions', '.p-visual',
    'h1', 'h2', 'h3', 'h4', 'p', 'img', 'svg', 'a', 'code',
    'li', 'summary', 'figure', 'figcaption', 'time', 'video', '.folder', '.avo', '.logo-card', '.about-top', '.hero-say',
    '.p-card', '.t-step', '.tier-card', '.hero-strip', '.card',
    '.topbar', 'footer', '.look', '.rune', '.rune-says', '#runes'
  ].join(', ');

  const buttons = [...document.querySelectorAll('.tool-btn[data-mode-set]')];
  const restoreBtn = document.getElementById('btnRestoreCards');
  const hint = document.getElementById('toyHint');
  // The toy bar scrolls away; this little dock does not. It is the emergency exit.
  const dock = document.getElementById('toyDock');
  const dockHint = dock.querySelector('span');
  const dockScore = document.getElementById('dockScore');
  const dockRestore = document.getElementById('dockRestore');
  const dockBar = document.getElementById('dockBar');
  const toast = document.getElementById('toast');
  const touchy = window.matchMedia('(pointer: coarse)').matches;
  const world = document.getElementById('world');

  let mode = 'browse';
  let drag = null;
  let hovered = null;
  let ignoreClicksUntil = 0;
  let leave = null; // our way out of the shared animation loop
  const ghosts = []; // elements currently in flight
  const flyers = []; // things that were minding their own business up there
  const destroyed = new Set();
  const ground = () => window.SaudaGround;
  const flags = () => window.SaudaFlags; // both load after this file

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
    const extras = ground() && (ground().creased() || flags().broken() > 0); // a wrinkled floor and naked poles count as damage
    const n = destroyed.size + (flags() ? flags().broken() : 0);
    for (const b of [restoreBtn, dockRestore]) {
      if (b === dockRestore) b.hidden = !n && !extras; // the big one is always there, like a good janitor
      if (b === dockRestore) dockRestore.dataset.any = n || extras ? '1' : '';
      b.classList.toggle('idle', !n && !extras);
      b.title = n ? t('toy.restore', { n }) : t('toy.restoreAll');
      b.textContent = b === dockRestore ? t('toy.restoreAll') : b.title;
    }
    hint.textContent = t('toy.hint.' + mode);
    showDock();
    dockHint.textContent = t((mode === 'slingshot' && touchy ? 'toy.dock.touch.' : 'toy.dock.') + mode);
    dockScore.hidden = mode !== 'slingshot';
    const set = SKY[document.documentElement.dataset.look] || SKY.normal;
    dockScore.textContent = `⭐ ${score}  🎒 ${set.filter(kind => bag.has(kind[1])).length}/3 ${powers().map(look => POWER[look]).join('')}`;
    dockScore.title = t('sling.bag');
    paintBar();
  }

  /* With a tool in your hand the dock is always there. Without one it only shows up when the page
     is broken and the toy bar is out of sight, with one single button on it. */
  let barInView = true;
  function showDock() {
    const idle = mode === 'browse';
    dock.hidden = idle && (barInView || !dockRestore.dataset.any || document.documentElement.classList.contains('playing'));
    dock.classList.toggle('mini', idle);
  }
  if (window.IntersectionObserver) new IntersectionObserver(([e]) => { barInView = e.isIntersecting; showDock(); }).observe(document.getElementById('toyBar'));

  /* How far you are from meeting somebody. */
  function paintBar() {
    if (mode === 'browse') return;
    let k = 0;
    let text = '';
    if (mode === 'slingshot') {
      const boss = flyers.find(f => f.boss);
      k = boss ? Math.max(0, boss.hp) / boss.max : Math.min(1, got / needed());
      text = boss ? `${boss.char} ${t('boss.bar', { n: boss.level })}` : t('wave.bar', { n: wave + 1, all: WAVES.length });
    } else {
      const { share, kind } = damage();
      const here = thanked.has(kind);
      k = here ? 1 : Math.min(1, share / ENOUGH);
      text = `${kind === 'ice' ? '❄️' : '🔥'} ${here ? t('golem.here') : t('golem.bar', { n: Math.floor(k * 100) })}`;
    }
    dockBar.style.setProperty('--k', k.toFixed(3));
    dockBar.dataset.kind = mode === 'slingshot' ? (flyers.some(f => f.boss) ? 'boss' : 'wave') : mode;
    dockBar.lastElementChild.textContent = text;
  }

  let brokeAt = 0;
  function dismiss(el, fate) {
    brokeAt = performance.now();
    delete el.dataset.busy;
    if (fate) el.dataset.fate = fate;
    if (el === hovered) clearHover();
    if (el.dataset.origDisplay) { el.style.display = el.dataset.origDisplay; delete el.dataset.origDisplay; }
    FX.tidy(el);
    el.classList.add('dismissed');
    destroyed.add(el);
    refresh();
    if (fate) census(el);
  }

  /* How much of this tab is left? Burn or freeze three quarters of it and somebody made of
     the same stuff comes to say thanks (js/golem.js). Fire and ice each have their
     own, and the second one only counts what the first one left. */
  const BITS = '.btn, .p-visual, .guide-item, .p-name, .tier-price, .t-num, .t-step img, .about-face, .logo-parts, h1, h2, h3, p, li, summary';
  const thanked = new Set();
  const ENOUGH = 0.75;
  function damage() {
    const bits = [...document.querySelectorAll('.tab-panel.active')].flatMap(tab => [...tab.querySelectorAll(BITS)]).filter(el => !el.closest('#runes, details p, details .btn'));
    let fire = 0;
    let ice = 0;
    for (const el of bits) {
      const lost = el.closest('.dismissed');
      if (lost && lost.dataset.fate === 'burn') fire++;
      else if (lost && lost.dataset.fate === 'freeze') ice++;
    }
    if (thanked.size) {
      const kind = mode === 'freeze' ? 'ice' : 'fire';
      const [mine, theirs] = kind === 'ice' ? [ice, fire] : [fire, ice];
      return { kind, share: mine / Math.max(1, bits.length - (thanked.has(kind) ? 0 : theirs)) };
    }
    return { share: (fire + ice) / (bits.length || 1), kind: fire + ice ? (fire >= ice ? 'fire' : 'ice') : mode === 'freeze' ? 'ice' : 'fire' };
  }
  function census() {
    if (mode === 'browse' || mode === 'slingshot' || !window.SaudaGolem) return;
    const { share, kind } = damage();
    if (share < ENOUGH || thanked.has(kind)) return;
    thanked.add(kind);
    paintBar();
    setTimeout(() => window.SaudaGolem.rise(kind), 500);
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
    if (mode === 'slingshot') {
      startPainting();
      if (!told) say(`<b>${t('glow.title')}</b><br>${legend()}`, 9);
      told = true;
      return;
    }
    endRound();
  }

  /* ---------- hover highlight in destruction mode ---------- */

  document.addEventListener('pointermove', e => {
    if (mode === 'browse' || drag || e.pointerType === 'touch') { clearHover(); return; }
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

  /* How far you have to pull for full power. Version one was at full blast after a sneeze.
     Version two needed a gym membership. This is version three. */
  const reachOf = () => Math.min(220, 70 + Math.min(window.innerWidth, window.innerHeight) * 0.26);
  const wanted = dist => Math.max(0, Math.min(1, (dist - 10) / (reachOf() - 10))) ** 1.25;
  const speedOf = power => 300 + power * 1650;

  function letGo(withSound) {
    const { card } = drag;
    drag = null;
    if (withSound) A.sfx.snap();
    if (!card) return; // a pebble. It will be fine.
    card.style.transition = 'transform 0.28s cubic-bezier(0.22, 1.4, 0.36, 1)';
    card.style.transform = '';
    setTimeout(() => {
      card.style.transition = '';
      if (card.dataset.origDisplay) { card.style.display = card.dataset.origDisplay; delete card.dataset.origDisplay; }
    }, 300);
  }

  /* Where the thing sits right now, and where it wants to go. */
  function aim() {
    const { rect, x0, y0, x, y } = drag;
    const dx = x - x0;
    const dy = y - y0;
    const dist = Math.hypot(dx, dy) || 1;
    const give = 120 * (1 - Math.exp(-dist / 170)); // the further you pull, the harder it fights
    return {
      dist, dx, dy, give,
      nx: -dx / dist,
      ny: -dy / dist,
      cx: rect.left + rect.width / 2 + (dx / dist) * give,
      cy: rect.top + rect.height / 2 + (dy / dist) * give
    };
  }

  function fling() {
    const { card, rect, power } = drag;
    const { nx, ny, cx, cy } = aim();
    const speed = speedOf(power);
    const flag = drag.flag;
    if (flag) flags().lose(flag);
    drag = null;
    const shot = { hits: 0, flying: 0 }; // everything that leaves with one pull shares the glory
    for (const spread of has('scifi') ? [0, -0.13, 0.13] : [0]) {
      const c = Math.cos(spread);
      const s = Math.sin(spread);
      const extra = spread !== 0; // the triple shot copies pebbles, not headlines
      shot.flying++;
      ghosts.push({
        shot,
        x: cx, y: cy, x0: cx, y0: cy,
        vx: (nx * c - ny * s) * speed,
        vy: (nx * s + ny * c) * speed,
        rot: 0,
        spin: (nx >= 0 ? 1 : -1) * (2 + power * 9),
        pebble: !card && !flag || extra,
        cloth: flag && !extra ? flag.cloth : null,
        house: flag ? flag.house : 0,
        r: card && !extra ? Math.max(26, Math.min(120, Math.sqrt(rect.width * rect.height) * 0.34)) : flag && !extra ? 26 : 14,
        // Only pebbles bounce, and only with the full toy set: three walls, one floor. Headlines just fall.
        walls: has('normal') && !card ? 3 : 0,
        floors: has('normal') && !card ? 1 : 0,
        w: card && !extra ? Math.max(64, Math.min(rect.width, 460)) : 30,
        h: card && !extra ? Math.max(34, Math.min(rect.height, 260)) : 30,
        title: card && !extra ? labelOf(card) : ''
      });
    }
    FX.burst(cx, cy, ['#f5b95b', '#22d3ee', '#ff6b35'], 6 + Math.round(power * 18));
    A.sfx.sling();
    if (card) dismiss(card); // throwing a headline is ammunition. Hitting somebody with it is progress.
  }

  function startPainting() {
    if (!leave) leave = FX.join({ move, draw });
  }

  document.addEventListener('pointerdown', e => {
    if (mode !== 'slingshot' || e.button !== 0 || drag || !e.isPrimary) return;
    if (document.documentElement.classList.contains('playing')) return;
    if (!(e.target instanceof Element) || e.target.closest(PROTECTED_SELECTOR)) return;
    const flag = flags().of(e.target);
    let el = flag ? null : pickTarget(e.target);
    if (el && gone(el)) el = null;
    e.preventDefault();
    e.stopPropagation();
    clearHover();
    let rect = { left: e.clientX - 15, top: e.clientY - 15, width: 30, height: 30, right: e.clientX + 15, bottom: e.clientY + 15 };
    if (el) {
      if (getComputedStyle(el).display === 'inline') {
        el.dataset.origDisplay = el.style.display || 'inline';
        el.style.display = 'inline-block';
      }
      el.style.transition = 'none';
      rect = el.getBoundingClientRect();
    }
    // No element under the finger? Then you found a pebble. Unlimited pebbles, courtesy of the house.
    drag = { card: el, flag: flag && flags().ready(flag) ? flag : null, target: e.target, vx: 0, vy: 0, id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, power: 0, rect };
    startPainting();
  }, true);

  window.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    drag.x = e.clientX;
    drag.y = e.clientY;
    if (!drag.card) return;
    const { dx, dy, dist, give } = aim();
    const k = give / dist;
    drag.card.style.transform = `translate(${(dx * k).toFixed(1)}px, ${(dy * k).toFixed(1)}px) rotate(${Math.max(-14, Math.min(14, dx * k * 0.08)).toFixed(2)}deg) scale(0.98)`;
  });

  function release(e) {
    if (!drag || e.pointerId !== drag.id) return;
    ignoreClicksUntil = Date.now() + 260; // the browser fires a click after a drag; it means nothing to us
    if (drag.power > FIRE_AT && e.type === 'pointerup') { fling(); return; }
    const { target } = drag;
    const still = aim().dist < 7;
    letGo(!still);
    if (!still || e.type !== 'pointerup') return;
    const fallen = flyers.find(f => (f.beaten || f.peace) && Math.hypot(f.x - e.clientX, f.y - e.clientY) < f.size * 0.6);
    if (fallen) { handOver(fallen); return; }
    // Two quick taps on a button still press it. Even artillery officers need to open a link sometimes.
    const button = target.closest('a, button, summary, input');
    const now = performance.now();
    if (!button) { ground().tap(e.clientX, e.clientY, target); return; }
    if (tapped.el === button && now - tapped.at < 420) {
      tapped.el = null;
      ignoreClicksUntil = 0;
      passing = true;
      button.click();
      passing = false;
      ignoreClicksUntil = Date.now() + 260;
    } else tapped = { el: button, at: now };
  }
  let tapped = { el: null, at: 0 };
  let passing = false; // true while one of our own double-tap clicks goes through
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);

  /* One finger pulls, two fingers scroll. Without this the slingshot takes the whole
     page hostage on a phone, which is funny for about four seconds. */
  let two = null;
  const middle = e => (e.touches[0].clientY + e.touches[1].clientY) / 2;
  window.addEventListener('touchstart', e => {
    if (mode !== 'slingshot' || e.touches.length !== 2) { two = null; return; }
    if (drag) letGo(false);
    two = middle(e);
  }, { passive: true });
  window.addEventListener('touchmove', e => {
    if (two === null || e.touches.length !== 2) return;
    const y = middle(e);
    window.scrollBy({ top: two - y, behavior: 'instant' });
    two = y;
  }, { passive: true });
  window.addEventListener('touchend', () => { two = null; }, { passive: true });
  // Long presses on links and images open menus and start drags. Not during target practice.
  for (const type of ['dragstart', 'contextmenu']) {
    document.addEventListener(type, e => { if (mode === 'slingshot' && !(e.target instanceof Element && e.target.closest(PROTECTED_SELECTOR))) e.preventDefault(); });
  }

  /* ---------- the sky ----------
     Each look has its own air traffic. Hit one and it drops something for your bag:
     nine different things, three per look. Only the ones with a golden glow carry something,
     and only if you hit them yourself. A full set of three is a power:
       medieval  shots explode      sci-fi  three shots at once      minimalist  shots bounce
     The other glows: blue slows the sky down, green takes everybody with it, red is a trap.
     Every hit fills the bar in the dock, and from the second wave on the bar leaks.
     From level 3 on the boss has a shield, and half dead he waves a white flag. Three waves, each one busier than the last, and
     then the big one comes. What happens after he falls depends on you, and nobody says so:
     one more shot finishes him. But he keeps looking at your slingshot. Tap him, or just put
     it down, and it is his now. */

  const SKY = {
    medieval: [['🐉', 'egg', '🥚'], ['🦅', 'feather', '🪶'], ['🧙', 'hat', '🎩']],
    scifi: [['🛸', 'probe', '📡'], ['🛰️', 'panel', '🔋'], ['🤖', 'bolt', '🔩']],
    normal: [['🎈', 'string', '🧵'], ['🦆', 'duck', '🛟'], ['📎', 'clippy', '💬']]
  };
  const ALL = Object.values(SKY).flat().map(kind => kind[1]);
  const BAG = 'saudalabs_bag2'; // the first bag filled itself. This one asks for some aim.
  let bag = new Set();
  try { bag = new Set((localStorage.getItem(BAG) || '').split(',').filter(id => ALL.includes(id))); } catch (_) { /* no pockets today */ }
  let nextFlyer = 0;
  const has = look => SKY[look].every(kind => bag.has(kind[1]));
  const POWER = { medieval: '💥', scifi: '🔱', normal: '🏀' };
  const powers = () => Object.keys(SKY).filter(has);

  const GLOW = { item: ['#ffd24a', '🎒'], slow: ['#3fb8ff', '🐌'], blast: ['#4fe388', '💣'], trap: ['#ff3b3b', '☠️'] };
  const legend = () => Object.entries(GLOW).map(([id, [color, icon]]) => `<i class="glow-dot" style="background:${color}"></i>${icon} ${t('glow.' + id)}`).join('<br>');
  let told = false;   // you heard the rules already
  let nextItem = 0;
  let slowUntil = 0;
  let lastGain = 0;
  let nextLeak = 0;

  const BEST = 'saudalabs_sling_best';
  const BOSS = { medieval: '🐲', scifi: '👽', normal: '🦖' };
  let score = 0;
  let streak = 0;    // shots in a row that hit something
  const WAVES = [
    { need: 7, max: 6, every: 720, fast: 1.55, size: 0.95, wiggle: 34, leak: 0 },
    { need: 12, max: 9, every: 440, fast: 2.05, size: 0.82, wiggle: 80, leak: 0.35 },
    { need: 18, max: 12, every: 300, fast: 2.55, size: 0.72, wiggle: 115, leak: 0.6, bombs: 2700 } // now they fight back
  ];
  let wave = 0;
  let got = 0;       // hits in this wave
  let nextBomb = 0;
  const thisWave = () => WAVES[Math.min(wave, WAVES.length - 1)];
  const needed = () => Math.ceil(thisWave().need * (1 + powers().length * 0.3)); // better toys, longer shift
  let level = 1;
  try { level = Math.max(1, Math.min(99, Number(localStorage.getItem('saudalabs_boss')) || 1)); } catch (_) { /* then everybody starts at one */ }
  let best = 0;
  try { best = Number(localStorage.getItem(BEST)) || 0; } catch (_) { /* no records, no pressure */ }

  function earn(points, x, y) {
    score += points;
    FX.label(x, y - 20, `+${points}`, '#ffe066');
    refresh();
  }

  /* One more thing knocked down. Enough of them and the sky gets worse. */
  function gain() {
    if (mode !== 'slingshot' || wave >= WAVES.length) return;
    lastGain = performance.now();
    if (++got >= needed()) {
      wave++;
      got = 0;
      A.sfx.unlock();
      if (wave === WAVES.length) callBoss();
      else setTimeout(() => { if (mode === 'slingshot' && wave < WAVES.length) say(`<b>${t('wave.bar', { n: wave + 1, all: WAVES.length })}</b> ${t('wave.' + (wave + 1))}`, 4); }, 900);
    }
    refresh();
  }

  function callBoss() {
    window.SaudaEggs.find('sling');
    const size = Math.max(110, Math.min(190, window.innerWidth * 0.24));
    const hp = 24 + level * 10 + powers().length * 10;
    say(`<b>${t('party.boss')} · ${t('boss.level', { n: level })}</b> ${t('boss.' + Math.min(4, level))}`, 6);
    flyers.push({ boss: true, level, hp, max: hp, char: BOSS[document.documentElement.dataset.look] || '🦖', size: size * (1 + Math.min(4, level - 1) * 0.08), x: -size, base: window.innerHeight * 0.32, y: window.innerHeight * 0.32, vx: 170 + level * 28, seed: 0, spit: performance.now() + 2600, safe: performance.now() + 2400, guard: 0, nextGuard: performance.now() + 4000, peace: 0 }); // safe: he always arrives in one piece
  }

  /* Bosses come in levels, and the level stays between visits. All of them spit fire at the
     site. The higher ones do it more often, dive deeper, and from level 4 on they have
     scales: pebbles bounce off. Throw furniture. */
  const damageOf = g => (g.pebble ? 1 : g.cloth ? 2 : Math.max(2, Math.round((g.r || 26) / 16)));
  function spit(f) {
    const prey = [...document.querySelectorAll('.tab-panel.active :is(.btn, h2, h3, .p-visual, .p-name, .guide-item)')].filter(el => {
      const r = el.getBoundingClientRect();
      return r.width > 10 && r.top > 70 && r.bottom < window.innerHeight && !gone(el) && !isProtected(el) && !(drag && (drag.card === el || el.contains(drag.card)));
    });
    const el = prey[Math.floor(Math.random() * prey.length)];
    if (!el) return;
    const r = el.getBoundingClientRect();
    FX.zap(f.x, f.y, r.left + r.width / 2, r.top + r.height / 2, '#ff8a2a', 0.35);
    el.dataset.busy = '1';
    FX.burn(el).then(() => dismiss(el));
  }

  function endRound() {
    const record = score > best;
    if (record) { best = score; try { localStorage.setItem(BEST, String(best)); } catch (_) { /* I will remember it for you. Until you close the tab. */ } }
    if (score) say(`<b>${t('round.over')}</b> ${t(record ? 'round.record' : 'round.score', { n: score, best })}`, 6);
    score = streak = wave = got = 0;
    const down = flyers.find(f => f.beaten || f.peace);
    if (down) handOver(down); // you put it on the floor. He picked it up.
    flyers.length = 0;
    refresh();
  }

  /* Emoji are text, and drawing text sixty times a second is silly. Draw once, stamp forever. */
  const stamps = new Map();
  function emoji(char) {
    let img = stamps.get(char);
    if (!img) {
      img = document.createElement('canvas');
      img.width = img.height = 112;
      const c = img.getContext('2d');
      c.font = '84px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(char, 56, 62);
      stamps.set(char, img);
    }
    return img;
  }

  function launchFlyer() {
    const kinds = SKY[document.documentElement.dataset.look] || SKY.normal;
    // Now and then one of them carries something you are missing. It glows, it is small and it is late for something.
    const now = performance.now();
    const boss = flyers.some(f => f.boss);
    const missing = kinds.filter(k => !bag.has(k[1]));
    let glow = '';
    const dice = Math.random();
    if (missing.length && now > nextItem && !flyers.some(f => f.glow === 'item')) { glow = 'item'; nextItem = now + 7000; }
    else if (dice < 0.08) glow = 'slow';
    else if (dice < 0.15 && !boss) glow = 'blast';
    else if (dice < 0.18 + 0.05 * Math.min(2, wave)) glow = 'trap';
    const [char, id, gift] = glow === 'item' ? missing[Math.floor(Math.random() * missing.length)] : kinds[Math.floor(Math.random() * kinds.length)];
    const right = Math.random() < 0.5;
    const { fast, size: small, wiggle } = thisWave();
    const size = Math.max(40, Math.min(64, window.innerWidth * 0.05 + 28)) * (glow === 'item' ? Math.min(0.8, small) : small);
    flyers.push({
      char, id, gift, size, glow,
      x: right ? -size : window.innerWidth + size,
      base: window.innerHeight * (0.12 + Math.random() * 0.4),
      y: 0,
      vx: (right ? 1 : -1) * (60 + Math.random() * 80) * fast * (glow === 'item' ? 1.3 : 1) * Math.min(1.6, 0.92 + level * 0.08),
      wiggle,
      seed: Math.random() * 9
    });
  }

  const hand = { x: -999, y: -999 }; // where your slingshot is. He never loses sight of it.
  window.addEventListener('pointermove', e => { hand.x = e.clientX; hand.y = e.clientY; }, { passive: true });

  let toastTimer = 0;
  function say(html, seconds = 3.6) {
    toast.innerHTML = html; // only ever our own sentences, from i18n.js
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.hidden = true; }, seconds * 1000);
  }

  /* Far shots pay more, streaks pay more, and hitting two things with one headline pays the most. */
  function worth(f, g) {
    const far = Math.round(Math.hypot(f.x - g.x0, f.y - g.y0) / 60);
    const gold = bag.size === ALL.length ? 2 : 1;
    return (10 + far) * Math.min(5, 1 + streak) * (g.pebble ? 1 : 2) * (g.shot.hits > 1 ? 2 : 1) * gold;
  }

  /* splash: somebody else's explosion, or somebody else's slingshot. It counts, but it does not collect. */
  function hit(f, g, splash = false) {
    if (f.beaten) { finishOff(f); return; }
    if (f.glow === 'trap' && !splash) { // you were told about red
      streak = 0;
      got = Math.max(0, got - 3);
      FX.label(f.x, f.y - 20, '☠️ -3', GLOW.trap[0]);
      FX.burst(f.x, f.y, ['#ff3b3b', '#3a0a12'], 40);
      A.sfx.land();
      for (let i = 0; i < 3; i++) setTimeout(() => { if (mode === 'slingshot') spit(f); }, i * 160);
      refresh();
      return;
    }
    if (f.boss) { hurt(f, g); refresh(); return; }
    g.shot.hits++;
    earn(worth(f, g), f.x, f.y);
    gain();
    FX.burst(f.x, f.y, FX.colors.FIRE, 26);
    A.sfx.bonk();
    if (navigator.vibrate) navigator.vibrate(30);
    if (splash || !f.glow) { refresh(); return; }
    const [color, icon] = GLOW[f.glow];
    FX.label(f.x, f.y - 46, icon, color);
    FX.burst(f.x, f.y, [color, '#ffffff'], 36);
    if (f.glow === 'slow') slowUntil = performance.now() + 5000;
    if (f.glow === 'blast') {
      for (const o of flyers.filter(o => !o.boss && o.glow !== 'item' && o.x > 0 && o.x < window.innerWidth)) {
        flyers.splice(flyers.indexOf(o), 1);
        hit(o, { shot: { hits: 0 }, x0: o.x, y0: o.y, pebble: true }, true);
      }
    }
    if (f.glow !== 'item') { refresh(); return; }
    const fresh = !bag.has(f.id);
    bag.add(f.id);
    try { localStorage.setItem(BAG, [...bag].join(',')); } catch (_) { /* your bag has a hole */ }
    if (fresh && bag.size === ALL.length) {
      A.sfx.unlock();
      say(`<b>${t('sling.full')}</b> ${t('sling.gold')}`, 7);
    } else if (fresh) {
      const set = Object.keys(SKY).find(look => SKY[look].some(kind => kind[1] === f.id));
      const n = SKY[set].filter(kind => bag.has(kind[1])).length;
      if (has(set)) A.sfx.unlock();
      say(has(set) ? `<b>${POWER[set]} ${t('power.new')}</b><br>${t('power.' + set)}` : `<b>${f.gift} ${t('sling.' + f.id)}</b><br>${n}/3 → ${POWER[set]} ${t('power.' + set)}`, has(set) ? 6 : 4);
    } // you already have one? Then you get the points and I keep quiet.
    refresh();
  }

  function hurt(f, g) {
    const hard = damageOf(g);
    const now = performance.now();
    if (f.peace) { // he was waving a flag!
      if (now - f.peace < 1100) return; // that stone left before the flag did
      f.peace = 0;
      f.vx = (Math.random() < 0.5 ? -1 : 1) * (330 + f.level * 20);
      f.hp = Math.min(f.max, f.hp + f.max * 0.2);
      f.safe = now + 700;
      f.spit = now + 500;
      FX.label(f.x, f.y - 40, '💢', '#ff5038');
      A.sfx.bonk();
      return;
    }
    if (now < f.safe || now < f.guard) {
      if (now < f.safe || hard < 4) {
        FX.label(f.x, f.y + 20, t('boss.clang'), '#9fe8ff');
        FX.burst(g.x || f.x, g.y || f.y, ['#9fe8ff', '#ffffff'], 12);
        if (g.vx) { g.vx *= -0.8; g.vy = -Math.abs(g.vy) * 0.6; }
        A.sfx.tick();
        return;
      }
      f.guard = 0; // half a website came through the shield
      f.nextGuard = now + 5000;
      FX.burst(f.x, f.y, ['#9fe8ff', '#ffffff', '#4cc4f0'], 60);
      A.sfx.bonk();
    }
    g.shot.hits++;
    earn(worth(f, g), f.x, f.y);
    if (f.level >= 4 && hard < 2) { // scales
      FX.label(f.x, f.y + 20, t('boss.clang'), '#cfe8ff');
      A.sfx.bonk();
      return;
    }
    f.hp -= hard;
    if (hard > 1) FX.label(f.x, f.y + 24, `-${hard}`, '#ff8a75');
    f.flash = 0.2;
    f.vx = Math.max(-430, Math.min(430, f.vx * 1.12)); // it takes these things personally
    A.sfx.land();
    if (navigator.vibrate) navigator.vibrate(60);
    FX.burst(f.x, f.y, FX.colors.FIRE, 40);
    if (f.level >= 3 && !f.asked && f.hp > 0 && f.hp <= f.max * 0.45) { // he had an idea
      f.asked = true;
      f.peace = now;
      f.guard = 0;
      A.sfx.tick();
      return;
    }
    if (f.hp > 0) return;
    f.beaten = true;
    f.vx = 0;
    A.sfx.unlock();
    earn(100 * f.level, f.x, f.y - 30);
    level = Math.min(99, f.level + 1);
    try { localStorage.setItem('saudalabs_boss', String(level)); } catch (_) { /* the dragon forgets you */ }
    f.downAt = performance.now();
    say(`<b>${f.char} ${t('boss.down')}</b>`, 3);
  }
  function finishOff(f) {
    for (let i = 0; i < 6; i++) setTimeout(() => FX.burst(f.x + (Math.random() - 0.5) * f.size, f.y + (Math.random() - 0.5) * f.size, FX.colors.FIRE, 34), i * 90);
    A.sfx.land();
    nextRound(f);
    say(`<b>${f.char} ${t('party.won')}</b> ${t('boss.next', { n: level })}`, 6);
    setTimeout(() => restoreAll(true), 900);
  }
  function handOver(f) {
    if (f.peace) {
      level = Math.min(99, f.level + 1);
      try { localStorage.setItem('saudalabs_boss', String(level)); } catch (_) { /* the dragon forgets you */ }
    }
    nextRound(f);
    window.SaudaPets.add('boss', { char: f.char, x: f.x, y: f.y, rush: true });
    say(`<b>${f.char} ${t('boss.friend')}</b> ${t('pet.where')}`, 8);
  }
  function nextRound(f) {
    const k = flyers.indexOf(f);
    if (k >= 0) flyers.splice(k, 1);
    wave = got = 0;
    refresh();
  }

  /* What is in the bag, what is missing, and what each set does. */
  function openBag() {
    say(Object.entries(SKY).map(([look, kinds]) =>
      `${kinds.map(([char, id, gift]) => bag.has(id) ? gift : `<span class="missing">${char}</span>`).join(' ')} <small>${has(look) ? '✓ ' : ''}${t('power.' + look)}</small>`).join('<br>')
      + `<br>${legend()}<br><small>${t('round.best', { best })}</small>`, 9);
  }

  /* ---------- paint ---------- */

  function paintBand(ctx) {
    const { rect, x, y, power, card, flag } = drag;
    const { nx, ny, cx, cy, dist } = aim();
    const ready = power > FIRE_AT;
    const color = bag.size === ALL.length ? '#ffd700' : `hsl(${Math.round(190 - power * 175)}, 92%, 60%)`; // cyan is calm, red is a decision
    const homeY = rect.top + rect.height / 2;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = 5.5 - power * 2.5; // rubber gets thinner when it stretches. Physics!
    ctx.strokeStyle = ready ? color : 'rgba(154, 169, 196, 0.75)';
    ctx.beginPath();
    const post = card ? Math.min(26, rect.width * 0.2) : -22;
    ctx.moveTo(rect.left + post, homeY);
    ctx.lineTo(x, y);
    ctx.lineTo(rect.right - post, homeY);
    ctx.stroke();
    if (flag) flags().paintCloth(ctx, flag.cloth, cx, cy, 0, performance.now());
    else if (!card) drawPebble(ctx, cx, cy);

    if (ready) { // the first half second of the flight. The rest is between you and gravity.
      const v = speedOf(power);
      ctx.fillStyle = color;
      for (let i = 1; i <= 11; i++) {
        const s = i * 0.045;
        ctx.globalAlpha = 1 - i / 13;
        ctx.beginPath();
        ctx.arc(cx + nx * v * s, cy + ny * v * s + 0.5 * GRAVITY * s * s, 5 - i * 0.25, 0, 7);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    if (dist > 10) {
      // The power bar. Ten blocks, big enough to read while your eyes are on the dragon.
      const wide = Math.min(230, window.innerWidth - 24);
      const bx = Math.max(12, Math.min(window.innerWidth - wide - 12, x - wide / 2));
      const by = y + 44 + 40 > window.innerHeight ? y - 84 : y + 44;
      ctx.fillStyle = 'rgba(9, 11, 24, 0.9)';
      ctx.fillRect(bx - 8, by - 8, wide + 16, 42);
      ctx.strokeStyle = power > 0.97 ? '#fff' : 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(bx - 8, by - 8, wide + 16, 42);
      const text = ready ? `${Math.round(power * 100)}%` : t('toy.pull');
      ctx.font = '700 17px system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff';
      const room = ready ? 52 : ctx.measureText(text).width + 6;
      ctx.fillText(text, bx, by + 13);
      const cell = (wide - room) / 10;
      for (let i = 0; i < 10; i++) {
        const full = Math.max(0, Math.min(1, power * 10 - i));
        ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.fillRect(bx + room + i * cell, by, cell - 3, 26);
        if (!full) continue;
        ctx.fillStyle = bag.size === ALL.length ? '#ffd700' : `hsl(${190 - i * 19}, 92%, 58%)`;
        ctx.fillRect(bx + room + i * cell, by + 26 * (1 - full), cell - 3, 26 * full);
      }
    }
    ctx.restore();
  }

  /* The slingshot itself, in your hand. You only see it when somebody else is looking at it. */
  function paintSling(ctx, x, y) {
    ctx.save();
    ctx.translate(x + 16, y + 4);
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#8a5a2c';
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(0, 30); ctx.lineTo(0, 8); ctx.lineTo(-12, -12); ctx.moveTo(0, 8); ctx.lineTo(12, -12); ctx.stroke();
    ctx.strokeStyle = '#ffcf6b';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-12, -12); ctx.quadraticCurveTo(0, 2, 12, -12); ctx.stroke();
    ctx.restore();
    FX.reach(x - 20, y - 30, x + 50, y + 50);
  }

  function drawPebble(ctx, x, y) {
    ctx.fillStyle = bag.size === ALL.length ? '#ffd700' : '#8d96a8';
    ctx.strokeStyle = 'rgba(8, 10, 24, 0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y, 14, 11, 0.4, 0, 7);
    ctx.fill();
    ctx.stroke();
  }

  function move(now, raw) {
    const dt = Math.min(0.05, raw);
    const onStage = document.documentElement.classList.contains('playing');
    let w = 0;
    for (const g of ghosts) {
      g.vy += GRAVITY * dt;
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      g.rot += g.spin * dt;
      const wall = g.walls > 0 && ((g.x < 15 && g.vx < 0) || (g.x > window.innerWidth - 15 && g.vx > 0));
      const floor = g.floors > 0 && g.y > window.innerHeight - 15 && g.vy > 0;
      if (wall) { g.vx *= -0.8; g.walls--; }
      if (floor) { g.vy *= -0.7; g.floors--; }
      if (wall || floor) { A.sfx.tick(); ground().thump(g.x, g.y, 420); }
      if (window.SaudaGolem && !g.bitten && window.SaudaGolem.at(g.x, g.y, g.r)) {
        g.bitten = true; // one stone, one bite
        g.shot.hits++;
        g.vx *= -0.4;
        window.SaudaGolem.hit(damageOf(g), g.x, g.y);
        earn(20, g.x, g.y);
      }
      const flag = !g.cloth && flags().at(g.x, g.y, g.r);
      if (flag) {
        flags().hit(flag, g.x, g.y, g.vx, g.vy);
        g.shot.hits++;
        g.vx *= 0.6;
        earn(25, g.x, g.y);
      }
      const far = Math.max(g.w, g.h) + 180;
      if (g.x < -far || g.x > window.innerWidth + far || g.y > window.innerHeight + far || g.y < -4000) { // up is allowed: it comes back
        if (!--g.shot.flying) streak = g.shot.hits ? streak + 1 : 0;
        continue;
      }
      ghosts[w++] = g;
      if (Math.random() < dt * 60) FX.mote(g.x, g.y, -g.vx * 0.08, -g.vy * 0.08, 4, 0.4, bag.size === ALL.length ? '#ffd700' : Math.random() > 0.4 ? '#f5b95b' : '#22d3ee', { drag: 0.94, g: 60 });
      const half = Math.hypot(g.w, g.h) * 0.43 + 3;
      FX.reach(g.x - half, Math.max(0, g.y - half), g.x + half, Math.max(1, g.y + half));
      // Big things get a bigger hitbox, though not all of it. Throwing a whole headline IS a strategy now.
      const boom = has('medieval') ? 95 : 0; // dragon egg inside. Do not shake.
      const near = f => Math.hypot(f.x - g.x, f.y - g.y) - f.size * 0.5 - g.r;
      const f = flyers.find(o => near(o) < 0 && o.last !== g && !(o.beaten && now - o.downAt < 900)); // shots that were already in the air do not count
      if (f) {
        const also = boom ? flyers.filter(o => o !== f && !o.boss && near(o) < boom) : [];
        if (boom) FX.burst(g.x, g.y, FX.colors.FIRE, 60);
        for (const o of [f, ...also]) {
          o.last = g; // a boss takes one hit per stone, not sixty per second
          if (!flyers.includes(o)) continue; // the bomb was faster
          if (!o.boss) flyers.splice(flyers.indexOf(o), 1);
          hit(o, g, o !== f);
        }
      }
    }
    ghosts.length = w;
    if (ghosts.length > 1 || drag) collide(dt);

    if (mode === 'slingshot' && !onStage) {
      const boss = flyers.find(f => f.boss);
      const { max, every, bombs, leak } = thisWave();
      const lazy = now < slowUntil ? 0.35 : 1;
      if (leak && !boss && got > 0 && now - lastGain > 2200) got = Math.max(0, got - leak * dt);
      if (now > nextLeak) { nextLeak = now + 250; paintBar(); }
      if (now > nextFlyer && !(boss && (boss.beaten || boss.peace)) && flyers.length < (boss ? 4 : max)) { launchFlyer(); nextFlyer = now + (boss ? 1600 : every * (0.7 + Math.random() * 0.6)); }
      if (bombs && !boss && now > nextBomb) {
        const f = flyers[Math.floor(Math.random() * flyers.length)];
        if (nextBomb && f && f.x > 0 && f.x < window.innerWidth) spit(f);
        nextBomb = now + bombs;
      }
      let k = 0;
      for (const f of flyers) {
        if (f.peace && now - f.peace > 8000) { setTimeout(() => { if (flyers.includes(f) && f.peace) handOver(f); }); }
        if (f.boss && f.level >= 3 && !f.peace && !f.beaten && now > f.nextGuard && ghosts.some(g => Math.hypot(g.x - f.x, g.y - f.y) < f.size * 0.5 + 240 && (f.x - g.x) * g.vx + (f.y - g.y) * g.vy > 0)) {
          f.guard = now + 1000; // he saw that one coming
          f.nextGuard = now + Math.max(1900, 3600 - f.level * 250);
        }
        if (f.beaten || f.peace) { // he sits in the middle, counting stars, until you decide
          f.x += (window.innerWidth / 2 - f.x) * Math.min(1, dt * 2);
          f.y += (window.innerHeight * 0.56 - f.y) * Math.min(1, dt * 2);
          f.near = Math.hypot(hand.x - f.x, hand.y - f.y) < f.size * 0.75;
          flyers[k++] = f;
          FX.reach(f.x - f.size, f.y - f.size, f.x + f.size, f.y + f.size);
          continue;
        }
        f.x += f.vx * dt * lazy;
        f.y = f.base + Math.sin(now / (f.boss ? 600 : 420) + f.seed) * (f.boss ? Math.min(170, 70 + f.level * 25) : f.wiggle);
        if (f.boss && now > f.spit) { f.spit = now + Math.max(1400, 4200 - f.level * 350); spit(f); }
        if (f.flash > 0) f.flash -= dt;
        if (f.boss && ((f.x < f.size * 0.4 && f.vx < 0) || (f.x > window.innerWidth - f.size * 0.4 && f.vx > 0))) f.vx *= -1; // it is not leaving
        if (f.x < -f.size * 2 || f.x > window.innerWidth + f.size * 2) continue;
        flyers[k++] = f;
        FX.reach(f.x - f.size, f.y - f.size, f.x + f.size, f.y + f.size);
      }
      flyers.length = k;
    }

    if (drag) {
      // Power follows your hand slowly on the way up and quickly on the way down.
      const want = wanted(aim().dist);
      drag.power += (want - drag.power) * (1 - Math.exp(-dt / (want > drag.power ? 0.12 : 0.08)));
      FX.reach(0, 0, window.innerWidth, window.innerHeight);
    } else if (!w && mode !== 'slingshot') {
      leave();
      leave = null;
    }
  }

  /* Billiards, but the balls are pebbles and headlines. Heavier things win arguments. */
  function bump(a, b, dx, dy, d) {
    const nx = dx / d;
    const ny = dy / d;
    const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    const total = 1 / a.m + 1 / b.m;
    const deep = a.r + b.r - d;
    if (a.m < 1e6) { a.x -= nx * deep / a.m / total; a.y -= ny * deep / a.m / total; }
    if (b.m < 1e6) { b.x += nx * deep / b.m / total; b.y += ny * deep / b.m / total; }
    if (closing <= 0) return;
    const push = (1.75 * closing) / total;
    a.vx -= push / a.m * nx; a.vy -= push / a.m * ny;
    b.vx += push / b.m * nx; b.vy += push / b.m * ny;
    const x = a.x + nx * a.r;
    const y = a.y + ny * a.r;
    if (closing > 90) {
      A.sfx.bonk();
      FX.burst(x, y, ['#ffffff', '#f5b95b'], 6);
      ground().thump(x, y, Math.min(900, closing));
    }
  }

  function collide(dt) {
    for (const g of ghosts) g.m = g.r * g.r;
    for (let i = 0; i < ghosts.length; i++) {
      for (let j = i + 1; j < ghosts.length; j++) {
        const a = ghosts[i];
        const b = ghosts[j];
        if (a.shot === b.shot) continue; // the triple shot leaves as friends
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d < a.r + b.r) bump(a, b, dx, dy, d);
      }
    }
    if (!drag) return;

    // Whatever you are holding is already a solid thing: it blocks, and it can swat.
    const { cx, cy, dist } = aim();
    if (drag.px !== undefined && dt > 0) {
      const k = 1 - Math.exp(-dt * 24);
      drag.vx += ((cx - drag.px) / dt - drag.vx) * k;
      drag.vy += ((cy - drag.py) / dt - drag.vy) * k;
    }
    drag.px = cx;
    drag.py = cy;
    if (dist < 7) return;
    const { rect, card } = drag;
    const held = { x: cx, y: cy, vx: drag.vx, vy: drag.vy, m: 1e9, r: card ? Math.max(26, Math.min(90, Math.min(rect.width, rect.height) * 0.5)) : 16 };
    for (const g of ghosts) {
      const dx = g.x - cx;
      const dy = g.y - cy;
      const d = Math.hypot(dx, dy) || 1;
      if (d < held.r + g.r) bump(held, g, dx, dy, d);
    }
    for (const f of [...flyers]) {
      if (f.beaten || Math.hypot(f.x - cx, f.y - cy) > held.r + f.size * 0.42 || performance.now() - (f.swat || 0) < 600) continue;
      f.swat = performance.now();
      if (Math.hypot(held.vx, held.vy) > 260 && !f.boss) { // a slap is also a hit, just a cheap one
        flyers.splice(flyers.indexOf(f), 1);
        hit(f, { shot: { hits: 0 }, x0: f.x, y0: f.y, pebble: true });
      } else {
        f.vx = (f.x < cx ? -1 : 1) * Math.abs(f.vx);
        A.sfx.bonk();
      }
    }
  }

  /* A soft light and eight rays, painted once per colour. */
  const halos = new Map();
  function halo(color) {
    let img = halos.get(color);
    if (!img) {
      img = document.createElement('canvas');
      img.width = img.height = 200;
      const c = img.getContext('2d');
      c.translate(100, 100);
      const light = c.createRadialGradient(0, 0, 20, 0, 0, 98);
      light.addColorStop(0, color);
      light.addColorStop(0.45, color + '99');
      light.addColorStop(1, color + '00');
      c.fillStyle = light;
      c.fillRect(-100, -100, 200, 200);
      c.fillStyle = color + 'aa';
      for (let i = 0; i < 8; i++) { c.rotate(Math.PI / 4); c.beginPath(); c.moveTo(-9, 0); c.lineTo(0, -99); c.lineTo(9, 0); c.fill(); }
      halos.set(color, img);
    }
    return img;
  }

  function draw(ctx) {
    const now = performance.now();
    for (const f of flyers) {
      if (f.glow) {
        const [color, icon] = GLOW[f.glow];
        const s = f.size * (2.1 + Math.sin(now / 160) * 0.15);
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(now / (f.glow === 'trap' ? -500 : 900));
        ctx.drawImage(halo(color), -s / 2, -s / 2, s, s);
        ctx.restore();
        ctx.drawImage(emoji(icon), f.x + f.size * 0.2, f.y + f.size * 0.12, f.size * 0.5, f.size * 0.5);
      }
      ctx.save();
      ctx.translate(f.x, f.y);
      const right = f.beaten || f.peace ? hand.x > f.x : f.vx > 0;
      if (right && f.char !== '📎') ctx.scale(-1, 1); // most emoji look left. Ask Unicode.
      if (f.beaten) { // leaning towards it, and hopping when it comes close
        const side = right ? -1 : 1;
        const pull = Math.max(-1, Math.min(1, (hand.x - f.x) / 260));
        ctx.translate(side * pull * 10, f.near ? -Math.abs(Math.sin(performance.now() / 130)) * 14 : 0);
        ctx.rotate(side * pull * 0.28);
      } else if (f.flash > 0) { ctx.rotate(Math.sin(f.flash * 60) * 0.25); ctx.globalAlpha = 0.6; }
      ctx.drawImage(emoji(f.char), -f.size / 2, -f.size / 2, f.size, f.size);
      ctx.restore();
      if (f.peace) { // no words, just a flag
        ctx.save();
        ctx.translate(f.x + f.size * 0.46, f.y - f.size * 0.1);
        ctx.rotate(Math.sin(now / 210) * 0.3);
        ctx.drawImage(emoji('🏳️'), -f.size * 0.08, -f.size * 0.55, f.size * 0.6, f.size * 0.6);
        ctx.restore();
      }
      if (f.boss && !f.beaten && (now < f.safe || now < f.guard)) {
        ctx.strokeStyle = '#9fe8ff';
        ctx.fillStyle = 'rgba(120, 220, 255, 0.2)';
        ctx.lineWidth = 3 + Math.sin(now / 50) * 1.5;
        ctx.beginPath(); ctx.arc(f.x, f.y, f.size * 0.68, 0, 7); ctx.fill(); ctx.stroke();
      }
      if (f.beaten) {
        if (hand.x > 0 && !drag) paintSling(ctx, hand.x, hand.y);
        for (let i = 0; i < 5 && performance.now() - f.downAt < 4000; i++) { // the stars go away, the interest stays
          const a = performance.now() / 420 + i * 1.257;
          ctx.drawImage(emoji('⭐'), f.x + Math.cos(a) * f.size * 0.45 - 11, f.y - f.size * 0.5 + Math.sin(a) * f.size * 0.12 - 11, 22, 22);
        }
      } else if (f.boss) {
        ctx.fillStyle = 'rgba(9, 11, 24, 0.82)';
        ctx.fillRect(f.x - 46, f.y - f.size / 2 - 14, 92, 10);
        ctx.fillStyle = '#ff5038';
        ctx.fillRect(f.x - 44, f.y - f.size / 2 - 12, 88 * Math.max(0, f.hp) / f.max, 6);
        ctx.fillStyle = '#fff';
        ctx.font = '700 12px system-ui, sans-serif';
        ctx.fillText(t('boss.level', { n: f.level }), f.x - 46, f.y - f.size / 2 - 20);
      }
    }
    for (const g of ghosts) {
      if (g.pebble) { drawPebble(ctx, g.x, g.y); continue; }
      if (g.cloth) { flags().paintCloth(ctx, g.cloth, g.x, g.y, Math.atan2(g.vy, g.vx), performance.now()); continue; }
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
    if (passing || document.documentElement.classList.contains('playing')) return;
    if (e.target instanceof Element && e.target.closest(PROTECTED_SELECTOR)) return;
    if (mode === 'browse' && Date.now() >= ignoreClicksUntil) return;
    if (mode === 'slingshot' || Date.now() < ignoreClicksUntil) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (ground().justKneaded()) { e.preventDefault(); e.stopPropagation(); return; } // that was a pull, not an execution
    const flag = flags().of(e.target);
    if (flag) {
      e.preventDefault();
      e.stopPropagation();
      if (flags().ready(flag)) flags()[mode](flag);
      return;
    }
    const el = pickTarget(e.target);
    if (!el) return;
    e.preventDefault(); // links & buttons must not navigate while on fire
    e.stopPropagation();
    if (gone(el)) return; // already burning, and an impatient second click changes nothing
    el.dataset.busy = '1';
    const fate = mode;
    FX[fate](el).then(() => dismiss(el, fate));
  }, true);

  document.getElementById('dockExit').addEventListener('click', () => setMode('browse'));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && mode !== 'browse') setMode('browse'); });

  /* only: 'fire' or 'ice', when a golem fell and the other one is still standing there. */
  const restoreAll = (quiet, only) => {
    A.sfx.restore();
    const golem = window.SaudaGolem;
    const guest = quiet !== true && golem && golem.state(); // you gave everything back while he was standing there
    // Everything you broke falls back into place, first in, last out. The janitors get the rest of the day off.
    tidyUp(guest, only).reverse().forEach((el, i) => {
      if (FX.calm || !el.animate) return;
      const side = Math.random() * 2 - 1;
      el.animate([
        { transform: `translate(${side * 260}px, -${window.innerHeight * 0.7}px) rotate(${side * 50}deg)`, opacity: 0, easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)' },
        { transform: 'translate(0, 0) scale(1.04, 0.92)', opacity: 1, offset: 0.7, easing: 'ease-out' },
        { transform: 'none' }
      ], { duration: 620, delay: Math.min(i * 70, 900), fill: 'backwards' });
      if (i < 12) setTimeout(() => A.sfx.hammer(i), Math.min(i * 70, 900) + 430);
    });
    if (guest) golem.befriend();
    else if (quiet !== true) say(`<b>${t('round.fixed')}</b>`, 3);
    refresh(); // the tool stays in your hand on purpose: half the fun is breaking it again
  };

  /* Everything back, right now, no show. Returns what was missing. */
  const FATE = { fire: 'burn', ice: 'freeze' };
  function tidyUp(guest, only) {
    if (only) thanked.delete(only);
    else {
      if (ground().creased()) ground().restore();
      flags().restore(); // always: a flag that is still burning or still in the air counts too
      for (let i = ghosts.length - 1; i >= 0; i--) if (ghosts[i].cloth) ghosts.splice(i, 1);
      if (window.SaudaGolem && !guest) window.SaudaGolem.leave();
      thanked.clear();
    }
    const list = [...destroyed].filter(el => !only || el.dataset.fate === FATE[only]);
    list.forEach(el => {
      destroyed.delete(el);
      el.style.visibility = '';
      el.classList.remove('dismissed');
      delete el.dataset.fate;
      FX.tidy(el);
    });
    return list;
  }
  restoreBtn.addEventListener('click', restoreAll);
  dockRestore.addEventListener('click', restoreAll);
  dockScore.addEventListener('click', openBag);

  document.addEventListener('sauda:lang', refresh);
  document.addEventListener('sauda:mess', refresh);
  setMode('browse');

  window.SaudaToys = {
    say,
    emoji,
    mode: () => mode,
    restoreAll,
    /* The intro builds the whole site from zero. For that, the whole site has to exist:
       tools away, golem out, nothing missing inside the pieces. */
    clean() { setMode('browse'); toast.hidden = true; tidyUp(); refresh(); },
    /* The residents ask these three: is something missing (and did you stop breaking things)? */
    lost(quietFor) {
      if (performance.now() - brokeAt < quietFor) return null;
      return [...destroyed].pop() || null;
    },
    mend(el, how, quiet) {
      destroyed.delete(el);
      delete el.dataset.fate;
      el.classList.remove('dismissed');
      if (!destroyed.size) thanked.clear();
      const r = el.getBoundingClientRect();
      if (r.width && r.bottom > 0 && r.top < window.innerHeight) FX[how](el, { dur: 520, quiet });
      refresh();
    },
    /* The big repair, in three steps. What is missing, from top to bottom: */
    jobs(kind) {
      const mine = FATE[kind] && window.SaudaGolem.standing(kind) ? FATE[kind] : null; // the other golem is not done with the rest
      return [...destroyed].filter(el => !mine || el.dataset.fate === mine)
        .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    },
    /* Where does it go? It takes its place on the page again, but nobody can see it yet. */
    place(el) {
      if (!destroyed.has(el) || !el.classList.contains('dismissed')) return null;
      el.classList.remove('dismissed');
      el.style.visibility = 'hidden';
      return el.getBoundingClientRect();
    },
    /* And there it is. */
    finish(el, how, quiet) {
      el.style.visibility = '';
      if (destroyed.has(el)) window.SaudaToys.mend(el, how, quiet);
    },
    mendRest(kind) {
      thanked.delete(kind);
      if (!window.SaudaGolem.standing()) { flags().restore(); if (ground().creased()) ground().restore(); }
      refresh();
    },
    /* Something in the sky for the apprentice to shoot at. */
    prey() {
      const list = flyers.filter(f => !f.boss && !f.glow && f.x > 60 && f.x < window.innerWidth - 60);
      return list[Math.floor(Math.random() * list.length)] || null;
    },
    strike(f) {
      const i = flyers.indexOf(f);
      if (i < 0) return;
      flyers.splice(i, 1);
      hit(f, { shot: { hits: 0 }, x0: f.x, y0: f.y, pebble: true }, true);
    },
    sky: () => ({ wave, got, needed: needed(), flyers }), // for the curious, and for the tests
    /* A flag somebody shot across the page, if there is one under this finger. */
    catchCloth(x, y) {
      const i = ghosts.findIndex(g => g.cloth && Math.abs(g.x - x) < 70 && Math.abs(g.y - y) < 56);
      if (i < 0) return null;
      const [g] = ghosts.splice(i, 1);
      g.shot.flying--;
      return g;
    }
  };
})();
