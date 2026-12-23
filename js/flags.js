/*!
 * SaudaLabs — the flags (medieval look)
 *
 * Each big keep flies a banner. Pull it and it stretches. Click it and another house moves in.
 * If the three keeps ever agree on one animal, the war is over and there is a party.
 * Pull too hard and it comes off the pole. It also burns, freezes and flies, each in its own way.
 * Good reflexes? Catch the cloth in mid-air and hang it back on any empty pole.
 */
(() => {
  'use strict';

  const FX = window.SaudaFX;
  const A = window.SaudaAudio;
  const t = window.SaudaI18n.t;
  const root = document.documentElement;
  const HOUSES = [['🐑', '#2f5d8a'], ['🐀', '#7a2230'], ['🦆', '#2c6b4a'], ['🐉', '#5a2f7d'], ['🧠', '#a3541b'], ['☕', '#3b3a46']];
  const W = 116;
  const H = 78;
  const CLOTH = 78; // length of the cloth, in pixels and in pride
  const flags = [];
  let raf = 0;

  function dye(f) {
    const [animal, color] = HOUSES[f.house];
    f.cloth = document.createElement('canvas');
    f.cloth.width = CLOTH * 2;
    f.cloth.height = 88;
    const c = f.cloth.getContext('2d');
    c.fillStyle = color;
    c.beginPath(); // swallowtail, very fashionable in 1340
    c.moveTo(0, 0); c.lineTo(156, 0); c.lineTo(128, 44); c.lineTo(156, 88); c.lineTo(0, 88);
    c.fill();
    c.fillStyle = '#ffcf6b';
    c.fillRect(0, 7, 142, 5);
    c.fillRect(0, 76, 142, 5);
    c.font = '46px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(animal, 62, 47);
  }

  function draw(f, now) {
    const c = f.ctx;
    const k = f.canvas.width / W;
    c.setTransform(k, 0, 0, k, 0, 0);
    c.clearRect(0, 0, W, H);
    c.fillStyle = f.ice > 0 ? '#9fc7da' : '#4a2f16';
    c.fillRect(6, 4, 4, H - 4);
    c.fillStyle = '#ffcf6b';
    c.beginPath(); c.arc(8, 5, 5, 0, 7); c.fill();
    if (f.gone) return;
    const amp = (2.6 + f.wind * 8) * (1 - f.ice); // frozen flags do not wave, they pose
    const left = 26 * (1 - f.fire);
    c.save();
    if (f.rip > 0) { c.translate(10, 14); c.rotate(f.rip * 0.32); c.translate(-10 + f.rip * 5, -14 + f.rip * 4); } // hanging by a thread
    for (let i = 0; i < left; i++) {
      const u = i / 26;
      const wave = Math.sin(f.phase - u * 6 + f.seed) * amp * u;
      const x = 10 + u * (CLOTH + f.px * u);
      const wide = (CLOTH + f.px * (2 * u + 0.08)) / 26 + 1;
      const y = 14 + wave + f.py * u ** 1.4;
      c.drawImage(f.cloth, i * 6, 0, 6, 88, x, y, Math.max(1.2, wide), 40);
      c.fillStyle = `rgba(0, 0, 0, ${(0.1 + 0.1 * Math.sin(f.phase - u * 6 + f.seed + 1.2)).toFixed(3)})`; // folds
      if (i < 21) c.fillRect(x, y, Math.max(1.2, wide - 1), 40);
      if (f.fire > 0 && left - i < 5) { // the burning edge walks towards the pole
        const hot = left - i;
        c.fillStyle = hot < 2 ? '#fff0a8' : hot < 3 ? '#ff8a2a' : 'rgba(40, 16, 6, 0.65)';
        for (let n = 0; n < 5; n++) c.fillRect(x, y + n * 8 + Math.sin(now / 60 + n * 9 + i) * 2, wide + 1, 7);
      }
      if (f.ice > 0) {
        c.fillStyle = `rgba(190, 240, 255, ${f.ice * 0.62})`;
        c.fillRect(x, y, wide, 40);
        if (i % 5 === 2 && i < 21) { // icicles, by law
          c.beginPath(); c.moveTo(x - 3, y + 40); c.lineTo(x + 4, y + 40); c.lineTo(x, y + 40 + f.ice * (9 + (i * 7) % 12)); c.fill();
        }
      }
    }
    c.restore();
  }

  /* ---------- how to lose a flag ---------- */

  const middle = f => { const r = f.el.getBoundingClientRect(); return { x: r.left + 48, y: r.top + 34 }; };
  const mess = () => document.dispatchEvent(new Event('sauda:mess'));

  function lose(f) {
    f.gone = true;
    f.held = null;
    f.rip = f.fire = f.ice = f.px = f.py = 0;
    f.busy = false;
    f.el.classList.add('bare');
    draw(f, 0);
    mess();
    if (flags.every(o => o.gone)) window.SaudaToys.say(`<b>${t('flag.bare')}</b> ${t('flag.bare2')}`, 6);
  }

  /* Torn off: the cloth becomes a loose piece that follows the hand, then the wind. */
  const loose = [];
  let blow = null;
  function tearOff(f, x, y, vx = 0, vy = 0, held = false) {
    const { cloth, house } = f;
    lose(f);
    A.sfx.snap();
    A.sfx.sling();
    FX.burst(x, y, [HOUSES[f.house][1], '#ffcf6b'], 16);
    if (FX.calm) return null;
    return drop({ cloth, house, x, y, vx, vy, rot: 0, held, t: 0 });
  }
  function drop(p) {
    loose.push(p);
    if (!blow) blow = FX.join({ move: drift, draw: paintLoose });
    return p;
  }

  /* ---------- catching ----------
     One hand, one cloth. It listens before everybody else, so a falling flag wins over
     whatever is behind it, in any tool. Let go near an empty pole and it is home. */
  let caught = null;
  let swallow = 0; // the click that comes after a catch is not for the link underneath
  const poleNear = (x, y) => flags.filter(f => f.gone && f.seen).map(f => [Math.hypot(middle(f).x - 20 - x, middle(f).y - y), f]).filter(o => o[0] < 110).sort((a, b) => a[0] - b[0]).map(o => o[1])[0];
  const within = (x, y) => loose.filter(p => !p.held && Math.abs(p.x - x) < 62 && Math.abs(p.y - y) < 48)[0];
  const showPoles = on => root.classList.toggle('carrying-flag', on);

  window.addEventListener('pointerdown', e => {
    if (e.button !== 0 || !e.isPrimary || root.dataset.look !== 'medieval') return;
    let p = within(e.clientX, e.clientY);
    if (!p) { // one that left with the slingshot counts too
      const g = window.SaudaToys.catchCloth(e.clientX, e.clientY);
      if (g) p = drop({ cloth: g.cloth, house: g.house, x: g.x, y: g.y, vx: 0, vy: 0, rot: 0, held: false, t: 0 });
    }
    if (!p) return;
    e.preventDefault();
    e.stopPropagation();
    p.held = true;
    caught = { p, id: e.pointerId };
    A.sfx.snap();
    showPoles(true);
  }, true);
  window.addEventListener('touchmove', e => { if (caught) e.preventDefault(); }, { passive: false });
  window.addEventListener('pointermove', e => {
    if (!caught) { if (loose.length || root.classList.contains('flag-near')) root.classList.toggle('flag-near', Boolean(within(e.clientX, e.clientY))); return; }
    if (e.pointerId === caught.id) wave(caught.p, e.clientX, e.clientY);
  });
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, e => {
    if (!caught || e.pointerId !== caught.id) return;
    const { p } = caught;
    caught = null;
    swallow = performance.now();
    letGo(p);
  }, true);
  window.addEventListener('click', e => { if (performance.now() - swallow < 350) { swallow = 0; e.preventDefault(); e.stopPropagation(); } }, true);

  function wave(p, x, y) {
    p.vx = (x - p.x) * 12;
    p.vy = (y - p.y) * 12;
    p.x = x;
    p.y = y;
    p.rot = Math.max(-0.9, Math.min(0.9, p.vx / 700));
  }
  function letGo(p) {
    p.held = false;
    showPoles(false);
    root.classList.remove('flag-near');
    const f = poleNear(p.x, p.y);
    if (f) hang(f, p);
  }
  function hang(f, p) {
    loose.splice(loose.indexOf(p), 1);
    f.gone = f.busy = false;
    f.life++;
    f.rip = f.fire = f.ice = f.px = f.py = 0;
    f.house = p.house;
    f.wind = 1.4;
    f.el.classList.remove('bare');
    dye(f);
    draw(f, 0);
    A.sfx.land();
    const m = middle(f);
    FX.burst(m.x, m.y, [HOUSES[f.house][1], '#ffcf6b'], 14);
    window.SaudaToys.say(t('flag.caught'), 3);
    mess();
    wake();
    if (flags.every(o => !o.gone && o.house === f.house)) peace(f);
  }
  function drift(now, raw) {
    const dt = Math.min(0.04, raw);
    let w = 0;
    for (const p of loose) {
      p.t += dt;
      if (!p.held) { // cloth falls like a leaf that has seen things
        p.vy += (115 - p.vy) * dt * 1.6;
        p.vx += (Math.sin(p.t * 3.4) * 190 - p.vx) * dt * 1.8;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot = Math.sin(p.t * 3.4 + 0.8) * 0.6;
      }
      if (p.y > window.innerHeight + 90) continue;
      loose[w++] = p;
      FX.reach(p.x - 100, p.y - 90, p.x + 100, p.y + 90);
    }
    loose.length = w;
    if (!w) { blow(); blow = null; }
  }
  /* Also used by the slingshot, for flags that chose violence. */
  function paintCloth(ctx, cloth, x, y, rot, now) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    for (let i = 0; i < 26; i++) ctx.drawImage(cloth, i * 6, 0, 6, 88, -39 + i * 3, -20 + Math.sin(now / 90 - i / 4) * 5 * (0.3 + i / 26), 3.6, 40);
    ctx.restore();
  }
  function paintLoose(ctx, now) { for (const p of loose) paintCloth(ctx, p.cloth, p.x, p.y, p.rot, now || performance.now()); }

  /* From the tip to the pole, one ember at a time. */
  function burnFlag(f) {
    f.busy = true;
    f.wind = 1.4;
    A.sfx.burn();
    later(f, 1500, k => {
      f.fire = k;
      const m = middle(f);
      const x = m.x - 38 + 78 * (1 - k);
      if (Math.random() < 0.8) FX.mote(x, m.y + (Math.random() - 0.5) * 34, 20 + Math.random() * 40, -60 - Math.random() * 90, 2 + Math.random() * 3, 0.7, Math.random() > 0.4 ? '#ff8a2a' : '#ffe066', { drag: 0.96, g: -50 });
      if (Math.random() < 0.3) FX.mote(x, m.y, 26, -40, 5, 1.1, '#5a4c48', { drag: 0.97, g: -40 });
    }, () => { lose(f); A.sfx.pop(); });
  }

  /* It stops mid-wave, thinks about its life, cracks, and drops in five pieces. */
  function freezeFlag(f) {
    f.busy = true;
    A.sfx.freeze();
    later(f, 1300, k => { f.ice = Math.min(1, k * 2.2); }, () => {
      const m = middle(f);
      const cloth = f.cloth;
      A.sfx.land();
      A.sfx.freeze();
      for (let i = 0; i < 5; i++) {
        const bit = document.createElement('canvas');
        bit.width = cloth.width;
        bit.height = cloth.height;
        const c = bit.getContext('2d');
        c.beginPath();
        c.moveTo(i * 32, 0); c.lineTo(i * 32 + 32 + (i % 2) * 14, 0); c.lineTo(i * 32 + 32 - (i % 2) * 10, 88); c.lineTo(i * 32 - (i % 2) * 6, 88);
        c.clip();
        c.drawImage(cloth, 0, 0);
        c.globalCompositeOperation = 'source-atop';
        c.fillStyle = 'rgba(190, 240, 255, 0.6)';
        c.fillRect(0, 0, 156, 88);
        shards.push({ bit, x: m.x + 2, y: m.y, vx: (i - 2) * 46, vy: -90 - Math.random() * 90, rot: 0, spin: (i - 2) * 1.9 });
      }
      FX.burst(m.x, m.y, FX.colors.ICE, 44);
      if (!shatter) shatter = FX.join({ move: fall, draw: paintShards });
      lose(f);
    });
  }
  const shards = [];
  let shatter = null;
  function fall(now, raw) {
    const dt = Math.min(0.04, raw);
    let w = 0;
    for (const s of shards) {
      s.vy += 900 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.rot += s.spin * dt;
      if (s.y > window.innerHeight + 90) continue;
      shards[w++] = s;
      FX.reach(s.x - 90, s.y - 90, s.x + 90, s.y + 90);
    }
    shards.length = w;
    if (!w) { shatter(); shatter = null; }
  }
  function paintShards(ctx) {
    for (const s of shards) { ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.rot); ctx.drawImage(s.bit, -39, -20, 78, 40); ctx.restore(); }
  }

  /* A tiny timeline: calls step(0 to 1), then done(). Restore can cancel it. */
  function later(f, ms, step, done) {
    const t0 = performance.now();
    const life = f.life;
    const go = now => {
      if (f.life !== life) return;
      const k = FX.calm ? 1 : Math.min(1, Math.max(0, now - t0) / ms);
      step(k);
      draw(f, now);
      if (k < 1) requestAnimationFrame(go); else done();
    };
    requestAnimationFrame(go);
  }

  function restore() {
    loose.length = 0; // whatever is still falling is needed upstairs
    caught = null;
    showPoles(false);
    shards.length = 0;
    flags.forEach(f => {
      f.held = f.loose = null;
      f.life++;
      f.busy = f.gone = false;
      f.rip = f.fire = f.ice = f.px = f.py = 0;
      f.wind = 1.2;
      f.el.classList.remove('bare');
      draw(f, 0);
    });
    wake();
  }

  let last = 0;
  function tick(now) {
    raf = 0;
    if (root.dataset.look !== 'medieval' || document.hidden) return;
    const awake = flags.filter(f => f.seen && !f.gone && !f.busy);
    if (!awake.length) return;
    raf = requestAnimationFrame(tick);
    for (const f of awake) if (!f.held && f.rip > 0) f.rip = Math.max(0, f.rip - 0.0016); // needlework, very slow
    const busy = awake.some(f => f.held || f.wind > 0.03 || Math.abs(f.px) + Math.abs(f.py) > 0.5);
    if (now - last < (busy ? 0 : 40)) return; // nobody looking closely? Then tavern frame rate.
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    for (const f of awake) {
      f.wind *= Math.exp(-dt * 0.9);
      f.phase += dt * (1.7 + f.wind * 4.5); // add up the steps. Dividing the clock by the wind made every gust jump a hundred waves.
      if (!f.held) for (const [p, v] of [['px', 'vx'], ['py', 'vy']]) {
        f[v] = (f[v] - f[p] * 260 * dt) * Math.exp(-dt * 7);
        f[p] += f[v] * dt;
      }
      draw(f, now);
    }
  }
  const wake = () => { if (!raf && !FX.calm) { last = performance.now(); raf = requestAnimationFrame(tick); } };

  function nextHouse(f) {
    f.house = (f.house + 1) % HOUSES.length;
    dye(f);
    f.wind = 1;
    A.sfx.pop();
    if (FX.calm) draw(f, 0);
    if (flags.every(o => o.house === f.house)) peace(f);
  }
  function peace(f) {
    window.SaudaEggs.find('flags');
    A.sfx.unlock();
    flags.forEach(o => {
      const r = o.el.getBoundingClientRect();
      o.wind = 1.6;
      FX.burst(r.left + r.width / 2, r.top + 30, ['#ffcf6b', '#ff6b35', '#9adca9', '#ffffff'], 40);
    });
    window.SaudaToys.say(`<b>${HOUSES[f.house][0]} ${t('flag.peace')}</b> ${t('flag.peace2')}`, 7);
  }

  const seen = new IntersectionObserver(list => {
    list.forEach(e => { flags.find(f => f.el === e.target).seen = e.isIntersecting; });
    wake();
  });

  document.querySelectorAll('.p-card.wide').forEach((card, i) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'flag';
    el.dataset.i18nLabel = 'flag.label';
    const canvas = document.createElement('canvas');
    canvas.width = W * 2;
    canvas.height = H * 2;
    el.appendChild(canvas);
    card.appendChild(el);
    const f = { el, canvas, ctx: canvas.getContext('2d'), house: i * 2 % HOUSES.length, seed: i * 2, phase: 0, wind: 0, px: 0, py: 0, vx: 0, vy: 0, held: null, far: 0, seen: false, rip: 0, fire: 0, ice: 0, gone: false, busy: false, life: 0, loose: null };
    flags.push(f);
    dye(f);
    draw(f, 0);
    seen.observe(el);

    el.addEventListener('pointerenter', () => { f.wind = Math.max(f.wind, 0.7); wake(); });
    el.addEventListener('pointerdown', e => {
      if (document.body.dataset.physicsMode !== 'browse' || f.gone || f.busy) return;
      el.setPointerCapture(e.pointerId);
      f.held = [e.clientX, e.clientY];
      f.last = [e.clientX, e.clientY];
      f.far = 0;
      wake();
    });
    el.addEventListener('pointermove', e => {
      if (f.loose) { wave(f.loose, e.clientX, e.clientY); return; } // it is yours now
      if (!f.held) return;
      const dx = e.clientX - f.held[0];
      const dy = e.clientY - f.held[1];
      f.far = Math.max(f.far, Math.hypot(dx, dy));
      f.px = Math.max(-52, 26 * Math.tanh(dx / 40)); // the canvas is small, the cloth knows it
      f.py = 22 * Math.tanh(dy / 40);
      // Every stitch counts the distance you pull while the cloth is already tight.
      const tug = Math.hypot(e.clientX - f.last[0], e.clientY - f.last[1]);
      f.last = [e.clientX, e.clientY];
      const before = f.rip;
      if (Math.hypot(dx, dy) > 45) f.rip = Math.min(1, f.rip + tug / 900);
      if (Math.floor(before * 5) !== Math.floor(f.rip * 5)) { A.sfx.rattle(f.rip); FX.burst(el.getBoundingClientRect().left + 10, el.getBoundingClientRect().top + 30, ['#ffcf6b', '#f3e6c8'], 5); }
      if (f.rip >= 1) { f.loose = tearOff(f, e.clientX, e.clientY, 0, 0, true); showPoles(Boolean(f.loose)); }
    });
    for (const type of ['pointerup', 'pointercancel']) el.addEventListener(type, () => {
      if (f.loose) { const p = f.loose; f.loose = null; letGo(p); return; }
      if (!f.held) return;
      f.held = null;
      f.wind = Math.min(1.4, 0.5 + f.far / 80);
      if (f.far > 8) A.sfx.snap();
    });
    el.addEventListener('click', () => { if (f.far <= 8 && !f.gone && !f.busy) nextHouse(f); f.far = 0; });
  });

  new MutationObserver(wake).observe(root, { attributes: true, attributeFilter: ['data-look'] });
  document.addEventListener('visibilitychange', wake);
  window.SaudaFlags = {
    of: el => { const box = el.closest('.flag'); return box ? flags.find(f => f.el === box) : null; },
    ready: f => !f.gone && !f.busy,
    burn: burnFlag,
    freeze: freezeFlag,
    lose,
    paintCloth,
    broken: () => flags.filter(f => f.gone).length,
    restore,
    /* Is there a flag right here? The slingshot asks this for every pebble. */
    at(x, y, r) {
      if (root.dataset.look !== 'medieval') return null;
      return flags.find(f => { if (!f.seen || f.gone || f.busy) return false; const m = middle(f); return Math.abs(m.x - x) < 44 + r && Math.abs(m.y - y) < 24 + r; });
    },
    hit(f, x, y, vx, vy) { tearOff(f, x, y, vx * 0.45, vy * 0.3 - 120); }
  };
  window.SaudaI18n.apply(); // the flags arrived late and still need their labels
})();
