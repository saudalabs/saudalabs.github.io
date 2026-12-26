/*!
 * SaudaLabs — the residents
 *
 * Whoever you did not destroy moves in here and lives behind the website:
 *   fire, ice   golems you made friends with (js/golem.js)
 *   boss        the big one from the sky, after slingshot lessons (js/card-physics.js)
 *   creature    enough biological neurons, connected (js/ground.js)
 *   robot       enough artificial ones
 *   cyborg      one kind connected to the other
 *
 *   rune        the stone with the five letters, once it can read itself
 *   knight      three sheep on top of each other
 *
 * They have their own canvas, below everything you can click. A faint copy of it goes on top
 * of the page, so you also see them through the boxes. Pick them up, throw them, drop them.
 * They walk around, meet each other, and put back what you break once you stop breaking it.
 * One of them owns a slingshot. Do not ask.
 *
 * The medieval look has three sheep and a dragon of its own. The minimalist look has nobody.
 * The canvas only repaints the spots where they stand.
 */
window.SaudaPets = (() => {
  'use strict';

  const FX = window.SaudaFX;
  const A = window.SaudaAudio;
  const t = (...a) => window.SaudaI18n.t(...a);
  const root = document.documentElement;
  const canvas = document.getElementById('pets');
  const ctx = canvas.getContext('2d');
  const ghost = document.getElementById('petsGhost'); // the faint copy
  const gtx = ghost.getContext('2d');
  const KINDS = ['fire', 'ice', 'boss', 'creature', 'robot', 'cyborg', 'rune', 'knight'];
  const ROOMS = 12;
  const KEY = 'saudalabs_pets';
  const OFF = 'saudalabs_pets_off';
  const TAU = Math.PI * 2;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  let W = 0;
  let H = 0;
  let pets = [];
  let wild = []; // the medieval locals. They are not saved, they come with the look.
  let raf = 0;
  let last = 0;
  let off = false;
  let dirty = []; // the boxes painted on the last frame
  const mouse = { x: -999, y: -999, at: 0 };

  const flies = p => p.kind === 'creature' || (p.kind === 'boss' && p.char !== '🦖');
  const ground = () => H - (root.dataset.look === 'scifi' && W >= 1340 ? 84 : 8); // the sci-fi look has instruments in both corners. They walk on top of them.
  const onAir = () => root.classList.contains('playing') || root.classList.contains('gated');
  const old = () => root.dataset.look === 'medieval';
  const everyone = () => (old() && !off ? [...wild, ...pets] : pets);
  const shown = () => !onAir() && !document.hidden && (pets.some(p => p.rush) || (!off && root.dataset.look !== 'normal'));

  function save() {
    try { localStorage.setItem(KEY, pets.map(p => p.kind + (p.char ? ':' + p.char : '')).join(',')); } catch (_) { /* they will find another house */ }
  }

  function make(kind, { x, y, char } = {}) {
    const p = {
      kind, char, x: x || rnd(60, Math.max(80, W - 60)), y: 0, face: 1, t: rnd(0, 9), size: 1,
      goal: null, rest: rnd(0.5, 3), jump: 0, vy: 0, spin: 0, love: 0, born: 1, work: 0, shoot: rnd(6, 12), rush: false,
      scale: 1, held: false, thrown: null, on: null, hop: null, jobs: null, pause: 0
    };
    p.y = flies(p) ? clamp(y || H * 0.7, 130, H - 90) : ground();
    if (y && !flies(p)) { p.jump = ground() - y; p.vy = 0; } // falls from where it was born
    return p;
  }

  /* A new resident, or an old one that you just made very happy. */
  function add(kind, { x, y, char, rush = false } = {}) {
    // Everybody gets a room until the house is full. After that, an old one of the same kind grows instead.
    const full = pets.length >= ROOMS;
    const twin = i => pets.some((o, j) => j !== i && o.kind === pets[i].kind);
    let p = full && pets.find(o => o.kind === kind && !o.rush && !o.held);
    if (full && !p) pets.splice(Math.max(0, pets.findIndex((o, i) => !o.rush && twin(i))), 1);
    if (p) {
      Object.assign(p, { x: x || p.x, size: Math.min(1.5, p.size + 0.12), spin: 1, love: 2, char: char || p.char });
    } else {
      p = make(kind, { x, y, char });
      p.born = 0;
      p.spin = 1;
      pets.push(p);
    }
    if (rush) { // still big, straight from the fight, and he starts right away
      p.rush = true;
      p.scale = BIG;
      p.born = 1;
      p.jobs = window.SaudaToys.jobs(kind);
      p.done = 0;
      p.pause = 0.25;
    }
    off = false;
    try { localStorage.removeItem(OFF); } catch (_) { /* fine */ }
    save();
    window.SaudaEggs.find(kind);
    if (A.context()) A.sfx.unlock();
    FX.burst(p.x, p.y - p.jump - 30, ['#ffffff', '#ffe066', '#7fd4f2'], 34);
    if (['creature', 'robot', 'cyborg', 'rune', 'knight'].includes(kind)) window.SaudaToys.say(t('pet.' + kind), 8);
    paintSwitch();
    wake();
    return p;
  }

  /* ---------- a day in the life ---------- */

  /* The page is in the middle, so they prefer the margins. Would you walk behind a wall all day? */
  function somewhere(p) {
    const side = Math.max(70, (W - 1200) / 2);
    const x = Math.random() < 0.65 ? (Math.random() < 0.5 ? rnd(36, side) : rnd(W - side, W - 36)) : rnd(40, W - 40);
    return { x, y: flies(p) ? rnd(H * 0.3, H - 100) : ground() };
  }

  const SPEED = { fire: 42, ice: 36, boss: 95, creature: 48, robot: 74, cyborg: 60, rune: 34, knight: 120, sheep: 20 };
  const BIG = 2.6;

  function live(p, dt, now) {
    p.t += dt;
    if (p.kind === 'drake') { glide(p, dt, now); return; }
    if (!p.rush && p.scale > 1) { // the job is done: back to the size of a pet, back behind the page
      p.scale = Math.max(1, p.scale - dt * 1.7);
      if (p.scale === 1 && !flies(p)) p.thrown = { vx: 0, vy: 0, t: 0 };
    }
    if (p.held) { p.hearts = null; return; }
    if (p.jobs) { p.work = Math.max(0, p.work - dt); build(p, dt); return; }
    if (p.scale > 1) { p.love = Math.max(0, p.love - dt); return; }
    if (p.thrown) { fall(p, dt); return; }
    if (p.on) { p.x = p.on.x; p.y = p.on.y - 29; p.face = p.on.face; if (!wild.includes(p.on)) p.on = null; return; }
    if (!flies(p)) p.y = ground();
    p.born = Math.min(1, p.born + dt * 1.6);
    p.love = Math.max(0, p.love - dt);
    p.work = Math.max(0, p.work - dt);
    if (p.spin > 0) p.spin = Math.max(0, p.spin - dt * 1.1);
    if (p.jump > 0 || p.vy > 0) {
      p.vy -= 900 * dt;
      p.jump = Math.max(0, p.jump + p.vy * dt);
      if (!p.jump) p.vy = 0;
    }
    if (p.love > 0 && Math.random() < dt * 5) p.hearts = [...(p.hearts || []), { x: rnd(-18, 18), y: -60, k: 0 }];
    if (p.hearts) p.hearts = p.hearts.filter(h => { h.k += dt * 0.9; h.y -= 34 * dt; return h.k < 1; });

    if (p.rest > 0) {
      p.rest -= dt;
      if (p.rest <= 0) p.goal = somewhere(p);
      if (flies(p)) p.y += Math.sin(p.t * 1.7) * 8 * dt;
      return;
    }
    if (!p.goal) p.goal = somewhere(p);
    // The creature is curious about your hand, but not too much.
    if (p.kind === 'creature' && now - mouse.at < 1500 && Math.hypot(mouse.x - p.x, mouse.y - p.y) < 420) p.goal = { x: mouse.x + (p.x < mouse.x ? -90 : 90), y: clamp(mouse.y, 130, H - 90) };
    const dx = p.goal.x - p.x;
    const dy = flies(p) ? p.goal.y - p.y : 0;
    const far = Math.hypot(dx, dy);
    if (far < 12) {
      p.goal = null;
      p.rest = rnd(1.5, 6);
      const mood = Math.random();
      if (mood < 0.25) p.spin = 1;
      else if (mood < 0.5 && !flies(p)) p.vy = 260;
      return;
    }
    const v = SPEED[p.kind] * (p.rush ? 2.2 : 1) * Math.min(1, far / 50 + 0.25);
    p.x += dx / far * v * dt;
    p.y += dy / far * v * dt;
    if (Math.abs(dx) > 4) p.face = dx < 0 ? -1 : 1;
  }

  /* You let go of him in the air. Some of them fly, the others find out that they do not. */
  function fall(p, dt) {
    const f = p.thrown;
    f.t += dt;
    p.x += f.vx * dt;
    if ((p.x < 30 && f.vx < 0) || (p.x > W - 30 && f.vx > 0)) f.vx *= -0.7;
    p.x = clamp(p.x, 20, W - 20);
    if (flies(p)) {
      p.y = clamp(p.y + f.vy * dt, 100, H - 70);
      f.vx *= Math.exp(-dt * 2.6);
      f.vy *= Math.exp(-dt * 2.6);
      if (Math.hypot(f.vx, f.vy) < 40) { p.thrown = null; p.rest = 1; }
      return;
    }
    f.vy += 1700 * dt;
    p.y += f.vy * dt;
    if (p.kind === 'sheep' && f.vy > 0) {
      const under = wild.find(o => o !== p && o.kind === 'sheep' && !o.held && !o.thrown && !wild.some(s => s.on === o) && Math.abs(o.x - p.x) < 34 && Math.abs(o.y - 29 - p.y) < 22);
      if (under) { land(p, under); return; }
    }
    if (p.y < ground()) return;
    p.y = ground();
    if (f.vy > 260) { f.vy *= -0.42; f.vx *= 0.6; if (p.kind !== 'sheep') window.SaudaGround.thump(p.x, p.y, 260); return; }
    p.thrown = null;
    p.rest = 0.9;
  }

  /* One sheep on top of another. With three they get ideas. */
  function land(p, under) {
    p.thrown = null;
    p.on = under;
    under.rest = 3;
    if (A.context()) A.sfx.tick();
    let tall = 1;
    let feet = p;
    while (feet.on) { feet = feet.on; tall++; }
    FX.label(p.x, p.y - 40, `${tall}/3`, '#ffe9a8');
    if (tall < 3) return;
    setTimeout(() => {
      const pile = [p, p.on, p.on && p.on.on];
      if (pile.some(s => !s || s.held || !wild.includes(s))) return;
      wild = wild.filter(s => !pile.includes(s));
      add('knight', { x: feet.x });
      setTimeout(settle, 20000); // more sheep, from wherever sheep come from
    }, 900);
  }
  function settle() {
    while (wild.filter(s => s.kind === 'sheep').length < 3) wild.push(make('sheep'));
    if (!wild.some(s => s.kind === 'drake')) wild.push(Object.assign(make('drake'), { x: -400, y: H * 0.2, face: 1, wait: rnd(4, 12) }));
  }

  /* The local dragon. He passes by. */
  function glide(p, dt) {
    if ((p.wait -= dt) > 0) return;
    p.puff = Math.max(0, (p.puff || 0) - dt);
    p.x += p.face * (p.puff ? 210 : 85) * dt;
    p.y += Math.sin(p.t * 0.9) * 14 * dt;
    if (p.puff && Math.random() < dt * 60) FX.mote(p.x + p.face * 48, p.y - 4, p.face * rnd(160, 300), rnd(-20, 60), rnd(2, 6), 0.6, Math.random() > 0.4 ? '#ff8a2a' : '#ffe066', { drag: 0.96 });
    if (p.x > -130 && p.x < W + 130) return;
    if (p.x * p.face < 0) return; // still on his way in
    p.face *= -1;
    p.x = p.face > 0 ? -120 : W + 120;
    p.y = rnd(H * 0.13, H * 0.34);
    p.wait = rnd(18, 40);
  }

  /* Two of them on the same spot? They say hello. */
  function meet(dt) {
    for (let i = 0; i < pets.length; i++) for (let j = i + 1; j < pets.length; j++) {
      const a = pets[i];
      const b = pets[j];
      if (a.held || b.held || a.rush || b.rush || a.thrown || b.thrown || (a.shy || 0) > 0 || (b.shy || 0) > 0 || Math.hypot(a.x - b.x, a.y - b.y) > 66) continue;
      a.shy = b.shy = 25;
      a.love = b.love = 1.6;
      a.rest = b.rest = 2;
      a.face = a.x < b.x ? 1 : -1;
      b.face = -a.face;
      for (const p of [a, b]) if (!flies(p)) p.vy = 230; else p.spin = 1;
      if ([a, b].every(p => p.kind === 'fire' || p.kind === 'ice')) for (let n = 0; n < 26; n++) FX.mote((a.x + b.x) / 2 + rnd(-20, 20), a.y - rnd(10, 60), rnd(-20, 20), -rnd(40, 110), rnd(3, 8), rnd(0.6, 1.3), '#e8eef4', { drag: 0.97 }); // steam
    }
    for (const p of pets) if (p.shy > 0) p.shy -= dt;
  }

  /* ---------- putting things back ---------- */

  /* The big repair. He jumps from hole to hole, in front of the page, and a wall grows where he
     lands. What is off screen gets done on the side, four at a time. */
  const how = p => (['fire', 'ice', 'boss', 'rune', 'knight'].includes(p.kind) ? 'raise' : 'assemble');
  function build(p, dt) {
    const toys = window.SaudaToys;
    if (p.hop) {
      const h = p.hop;
      h.k = Math.min(1, h.k + dt / 0.19);
      p.x = h.x0 + (h.x1 - h.x0) * h.k;
      p.y = h.y0 + (h.y1 - h.y0) * h.k - Math.sin(h.k * Math.PI) * 70;
      if (h.k < 1) return;
      p.hop = null;
      p.work = 0.3;
      p.pause = 0.05;
      toys.finish(h.el, how(p), p.done % 2 > 0);
      const r = h.el.getBoundingClientRect();
      FX.toss(p.x, p.y - 90, r, 6);
      FX.burst(p.x, p.y - 6, ['#ffe066', '#ffffff'], 8);
      return;
    }
    if ((p.pause -= dt) > 0) return;
    for (let n = 0; n < 4 && p.jobs.length; n++) {
      const el = p.jobs.shift();
      const r = toys.place(el);
      if (!r) continue; // somebody else already did it
      if (r.width && r.bottom > 80 && r.top < H - 10 && p.done < 18 && !FX.calm) {
        p.done++;
        const x = clamp(r.left + r.width * rnd(0.25, 0.75), 60, W - 60);
        p.face = x < p.x ? -1 : 1;
        p.hop = { el, k: 0, x0: p.x, y0: p.y - p.jump, x1: x, y1: clamp(flies(p) ? r.top + r.height / 2 : r.bottom, 200, H - 8) };
        p.jump = 0;
        return;
      }
      toys.finish(el, how(p), true);
    }
    p.pause = 0.05;
    if (p.jobs.length) return;
    p.jobs = null;
    p.rush = false;
    p.love = 1.6;
    toys.mendRest(p.kind);
  }

  /* Small repairs, from behind. They wait until you put the tool away, or forget about it. */
  let nextFix = 0;
  function repair(now) {
    if (now < nextFix || pets.some(p => p.rush)) return;
    const toys = window.SaudaToys;
    const crew = pets.filter(p => p.kind !== 'creature' && !p.held); // no hands
    const p = crew[Math.floor(Math.random() * crew.length)];
    if (!p) return;
    const el = toys.lost(toys.mode() === 'browse' ? 2500 : 25000);
    nextFix = now + (el ? 600 : 900);
    if (!el) return;
    p.work = 0.5;
    toys.mend(el, how(p), false);
    const r = el.getBoundingClientRect();
    if (r.width && r.bottom > 0 && r.top < H) {
      p.face = r.left + r.width / 2 < p.x ? -1 : 1;
      FX.toss(p.x, p.y - p.jump - 40, r, 5);
    }
  }

  /* ---------- the apprentice ----------
     Every now and then he knocks something down, looks proud, and puts it back. Nothing you
     are pointing at, and never a button. While your slingshot is out he shoots at the sky with you. */

  const PREY = '.tab-panel.active :is(h2, h3, .p-pill, .p-name, .t-num, .tier-price, .guide-pics img)';
  let shot = null;
  let leave = null;

  function practice(p, dt) {
    if ((p.shoot -= dt) > 0 || shot || FX.calm || p.rush || p.born < 1) return;
    const toys = window.SaudaToys;
    const hunting = toys.mode() === 'slingshot';
    p.shoot = hunting ? rnd(2.4, 4) : rnd(13, 24);
    let target = null;
    if (hunting) {
      const f = toys.prey();
      if (f) target = { x: f.x + f.vx * 0.6, y: f.y, f };
    } else if (toys.mode() === 'browse' && !document.querySelector('dialog[open]')) {
      const list = [...document.querySelectorAll(PREY)].filter(el => {
        const r = el.getBoundingClientRect();
        return r.width > 14 && r.top > 80 && r.bottom < H - 20 && !el.closest('.dismissed, .unbuilt, [data-busy]')
          && Math.hypot(clamp(mouse.x, r.left, r.right) - mouse.x, clamp(mouse.y, r.top, r.bottom) - mouse.y) > 170;
      });
      const el = list[Math.floor(Math.random() * list.length)];
      if (el) { const r = el.getBoundingClientRect(); target = { x: r.left + r.width / 2, y: r.top + r.height / 2, el }; }
    }
    if (!target) return;
    p.face = target.x < p.x ? -1 : 1;
    p.work = 0.7;
    shot = { ...target, x0: p.x + p.face * 20, y0: p.y - p.jump - 34, k: -0.35 };
    if (!leave) leave = FX.join({ move: flyShot, draw: paintShot });
  }
  const shotAt = s => {
    const k = Math.max(0, s.k);
    return [s.x0 + (s.x - s.x0) * k, s.y0 + (s.y - s.y0) * k - Math.sin(k * Math.PI) * 90];
  };
  function flyShot(now, raw) {
    if (!shot) { leave(); leave = null; return; }
    shot.k += Math.min(0.04, raw) / 0.6;
    const [x, y] = shotAt(shot);
    FX.reach(x - 20, y - 20, x + 20, y + 20);
    if (shot.k < 1) return;
    const { el, f } = shot;
    shot = null;
    FX.burst(x, y, ['#f5b95b', '#ffffff'], 12);
    if (f) { window.SaudaToys.strike(f); return; }
    if (!el || onAir() || el.closest('.dismissed, .unbuilt, [data-busy]')) return;
    if (el.animate) el.animate([{ rotate: '0deg' }, { rotate: '5deg' }, { rotate: '-7deg' }, { rotate: '0deg', translate: '0 30px', opacity: 0 }], { duration: 420, easing: 'ease-in' });
    setTimeout(() => { if (!onAir()) el.classList.add('unbuilt'); }, 400); // invisible, but it keeps its place: nobody's reading line moves
    setTimeout(() => {
      if (!el.classList.contains('unbuilt')) return;
      if (!onAir()) FX.raise(el, { dur: 700, quiet: true });
      else if (!el.matches('[data-build]')) el.classList.remove('unbuilt'); // the intro started: it only builds whole pieces
    }, 2300);
  }
  function paintShot(c) {
    if (!shot || shot.k < 0) return;
    const [x, y] = shotAt(shot);
    c.fillStyle = '#8d96a8';
    c.beginPath();
    c.ellipse(x, y, 8, 6, 0.4, 0, 7);
    c.fill();
  }

  /* ---------- portraits ---------- */

  function golem(p) {
    const { PLAN, LOOKS } = window.SaudaGolem;
    const look = LOOKS[p.kind];
    const u = 8.5;
    const walking = p.rest <= 0 ? 1 : 0;
    PLAN.forEach((row, r) => [...row].forEach((part, c) => {
      if (part === '.') return;
      let x = (c - 4.5) * u;
      let y = -(PLAN.length - r) * u;
      const side = c < 4 ? -1 : 1;
      if (part === 'l') y -= Math.max(0, Math.sin(p.t * 7) * side) * u * 0.4 * walking;
      else y += Math.sin(p.t * 3) * u * 0.08;
      if (part === 'a' || part === 'r') {
        x += Math.sin(p.t * 3 + side) * u * 0.1 * (r - 1);
        if (p.work > 0) { y -= (r - 2) * u * 1.6 * Math.abs(Math.sin(p.t * 14)); }
      }
      ctx.fillStyle = look.stone[(r * 3 + c * 5) % 4];
      ctx.fillRect(x, y, u - 0.4, u - 0.4);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.fillRect(x, y, u - 0.4, 1.4);
      if (part === 'e') { ctx.fillStyle = look.glow; ctx.fillRect(x + 1.6 + p.face, y + 2.4, 5, p.t % 3.7 < 0.13 ? 1 : 3.6); }
      if (part === 'c') { ctx.fillStyle = look.glow; ctx.beginPath(); ctx.arc(x + u / 2, y + u / 2, 2.4 + Math.sin(p.t * 5) * 0.6, 0, 7); ctx.fill(); }
    }));
  }

  /* A neuron that learned to swim. The dendrites do the work, the nucleus takes the credit. */
  function creature(p, gold, half = 0) {
    const pulse = Math.sin(p.t * 3.2);
    ctx.lineCap = 'round';
    ctx.strokeStyle = gold;
    ctx.fillStyle = gold;
    const n = 9;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + 0.3;
      if (half && Math.cos(a) > 0) continue;
      const long = 25 + (i * 7) % 11 + pulse * 4;
      const sway = Math.sin(p.t * 3.2 - 1 + i) * 0.35;
      const mx = Math.cos(a + sway * 0.4) * (long * 0.6);
      const my = Math.sin(a + sway * 0.4) * (long * 0.6);
      const ex = Math.cos(a + sway) * long;
      const ey = Math.sin(a + sway) * long;
      ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(mx, my, ex, ey); ctx.stroke();
      ctx.lineWidth = 1.7;
      ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx + Math.cos(a - 0.9) * 10, my + Math.sin(a - 0.9) * 10); ctx.stroke();
      ctx.beginPath(); ctx.arc(ex, ey, 2.4, 0, 7); ctx.fill();
    }
    ctx.beginPath();
    for (let i = 0; i <= 20; i++) {
      const a = (i / 20) * TAU;
      const r = 15 + Math.sin(a * 5 + p.t * 2) * 1.6 + pulse;
      if (!half || Math.cos(a) <= 0.05) ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.fill();
    eye(p, -5.5, -2);
    if (!half) { eye(p, 5.5, -2); mouth(); }
  }
  function eye(p, x, y) {
    const shut = p.t % 3.1 < 0.12;
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.ellipse(x, y, 4.2, shut ? 0.6 : 4.2, 0, 0, 7); ctx.fill();
    if (shut) return;
    ctx.fillStyle = '#10162a';
    ctx.beginPath(); ctx.arc(x + p.face * 1.4, y + 0.4, 2, 0, 7); ctx.fill();
  }
  function mouth() {
    ctx.strokeStyle = '#10162a';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(0, 3.5, 4, 0.3, Math.PI - 0.3); ctx.stroke();
  }

  /* Three layers, seven nodes, all connected. The architecture is from 1986 and it still works. */
  const NODES = [[-15, -46], [15, -46], [-20, -24], [0, -24], [20, -24], [-13, -6], [13, -6]];
  const EDGES = [[0, 1], [0, 2], [0, 3], [1, 3], [1, 4], [2, 3], [3, 4], [2, 5], [3, 5], [3, 6], [4, 6], [5, 6]];
  function robot(p, cyan, half = 0) {
    const live2 = i => NODES[i][0] + (half ? 0 : Math.sin(p.t * 2 + i) * 0.8);
    const ok = i => !half || NODES[i][0] >= 0;
    ctx.strokeStyle = cyan;
    ctx.lineWidth = 2;
    for (const [a, b] of EDGES) {
      if (!ok(a) || !ok(b)) continue;
      ctx.beginPath(); ctx.moveTo(live2(a), NODES[a][1]); ctx.lineTo(live2(b), NODES[b][1]); ctx.stroke();
    }
    const beat = Math.floor(p.t * 3) % EDGES.length; // somebody is doing matrix multiplication
    const [ea, eb] = EDGES[beat];
    if (ok(ea) && ok(eb)) {
      const k = (p.t * 3) % 1;
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(live2(ea) + (live2(eb) - live2(ea)) * k, NODES[ea][1] + (NODES[eb][1] - NODES[ea][1]) * k, 2.6, 0, 7); ctx.fill();
    }
    NODES.forEach(([, y], i) => {
      if (!ok(i)) return;
      const x = live2(i);
      const r = i < 2 ? 9 : i > 4 ? 6.5 : 6;
      ctx.fillStyle = '#10202b';
      ctx.strokeStyle = cyan;
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.stroke();
      if (i < 2) { ctx.fillStyle = '#fff'; const shut = p.t % 4.3 < 0.12; ctx.fillRect(x - 3 + p.face * 1.6, y - (shut ? 0.6 : 3.4), 5, shut ? 1.2 : 6.4); }
      if (i > 4) { const a = p.x / 6.5; ctx.beginPath(); ctx.moveTo(x - Math.cos(a) * r, y - Math.sin(a) * r); ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); ctx.stroke(); } // wheels
    });
    if (half) return;
    ctx.beginPath(); ctx.moveTo(0, -46); ctx.lineTo(0, -60); ctx.stroke();
    ctx.fillStyle = Math.sin(p.t * 6) > 0 ? '#ff7a50' : cyan;
    ctx.beginPath(); ctx.arc(0, -62, 3.2, 0, 7); ctx.fill();
  }

  /* Left half grown, right half built. They agree on where to walk. */
  function cyborg(p, cyan, gold) {
    ctx.save();
    ctx.translate(0, -26);
    ctx.scale(1.12, 1.12);
    creature(p, gold, 1);
    ctx.restore();
    robot(p, cyan, 1);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(0, -50); ctx.lineTo(0, -6); ctx.stroke();
    ctx.setLineDash([]);
  }

  function legs(p, color, y0, wide) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    const walk = p.held || p.thrown ? 1.6 : p.rest > 0 || p.on ? 0 : 1;
    [-wide, -wide + 6, wide - 6, wide].forEach((x, i) => {
      const a = Math.sin(p.t * (p.kind === 'knight' ? 16 : 9) + i * 1.9) * 5 * walk;
      ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x + a, -1); ctx.stroke();
    });
  }
  /* Wool is seven circles. */
  function sheep(p) {
    const eats = p.rest > 0 && !p.on && !p.held && Math.sin(p.t * 0.8) > 0;
    legs(p, '#2b2530', -12, 10);
    ctx.fillStyle = p.kind === 'knight' ? '#e4e8f0' : '#f1ead9';
    for (const [x, y, r] of [[-12, -20, 9], [-4, -26, 10], [6, -26, 10], [13, -20, 9], [-5, -16, 10], [6, -16, 10], [0, -21, 11]]) { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
    const hx = p.face * 20;
    const hy = eats ? -10 + Math.sin(p.t * 9) * 1.4 : -27;
    ctx.fillStyle = '#2b2530';
    ctx.beginPath(); ctx.ellipse(hx, hy, 7.5, 9, p.face * 0.35, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(hx - p.face * 8, hy - 4, 5.5, 2.6, p.face * 0.5, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff';
    if (p.t % 3.3 > 0.12) { ctx.beginPath(); ctx.arc(hx + p.face * 2, hy - 2, 2.1, 0, 7); ctx.fill(); }
    if (p.kind !== 'knight') return;
    ctx.fillStyle = '#8f99ab'; // the helmet
    ctx.beginPath(); ctx.arc(hx, hy - 4, 9.5, Math.PI, 0); ctx.closePath(); ctx.fill();
    ctx.fillRect(hx - 1.5, hy - 5, 3, 11);
    ctx.strokeStyle = '#d63a3a'; // the feather
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(hx, hy - 13); ctx.quadraticCurveTo(hx - p.face * 10, hy - 26, hx - p.face * 19, hy - 15); ctx.stroke();
    ctx.strokeStyle = '#8a5a2c'; // the lance
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-p.face * 16, -20); ctx.lineTo(p.face * 52, -25); ctx.stroke();
    ctx.fillStyle = '#c9d2df';
    ctx.beginPath(); ctx.moveTo(p.face * 62, -26); ctx.lineTo(p.face * 50, -29); ctx.lineTo(p.face * 50, -21); ctx.fill();
    ctx.fillStyle = '#a3222f'; // the shield
    ctx.beginPath(); ctx.moveTo(-8, -28); ctx.lineTo(8, -28); ctx.lineTo(7, -17); ctx.lineTo(0, -10); ctx.lineTo(-7, -17); ctx.fill();
    ctx.fillStyle = '#ffcf6b';
    ctx.fillRect(-1.2, -26, 2.4, 13);
    ctx.fillRect(-5, -23, 10, 2.4);
  }

  /* A small stone that learned to walk and to read, in that order. */
  function rune(p) {
    legs(p, '#5e574c', -12, 11);
    ctx.fillStyle = '#857c6c';
    ctx.beginPath(); ctx.moveTo(-19, -10); ctx.lineTo(-22, -34); ctx.lineTo(-12, -52); ctx.lineTo(8, -55); ctx.lineTo(21, -38); ctx.lineTo(18, -10); ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.beginPath(); ctx.moveTo(-22, -34); ctx.lineTo(-12, -52); ctx.lineTo(8, -55); ctx.lineTo(4, -50); ctx.lineTo(-10, -47); ctx.fill();
    const glow = 0.65 + Math.sin(p.t * 3) * 0.3;
    const ch = 'ᛊᚨᚢᛞᚨ'[Math.floor(p.t * 0.7) % 5];
    ctx.font = '22px "Segoe UI Historic", "Segoe UI Symbol", "Noto Sans Runic", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = `rgba(255, 154, 42, ${(glow * 0.35).toFixed(2)})`;
    ctx.fillText(ch, 0, -14);
    ctx.fillStyle = `rgba(255, 207, 107, ${glow.toFixed(2)})`;
    ctx.fillText(ch, 0, -15);
    ctx.textAlign = 'start';
    eye(p, -6, -42);
    eye(p, 6, -42);
  }

  function drake(p) {
    const flap = Math.sin(p.t * 5);
    ctx.save();
    ctx.scale(p.face, 1);
    ctx.fillStyle = root.dataset.mode === 'dark' ? '#0d0814' : '#4b3a34';
    ctx.beginPath(); // tail, back, neck, head, belly
    ctx.moveTo(-62, 6); ctx.quadraticCurveTo(-30, -8, 0, -7); ctx.quadraticCurveTo(24, -8, 34, -15); ctx.lineTo(40, -22); ctx.lineTo(42, -15); ctx.lineTo(56, -8); ctx.lineTo(42, -5); ctx.quadraticCurveTo(26, 4, 4, 9); ctx.quadraticCurveTo(-26, 8, -62, 6);
    ctx.fill();
    ctx.beginPath(); // the wing in front
    ctx.moveTo(12, -5); ctx.lineTo(-4, -14 - flap * 38); ctx.lineTo(-40, -6 - flap * 44); ctx.quadraticCurveTo(-26, -2 - flap * 16, -22, 0); ctx.quadraticCurveTo(-14, -4, -10, 2);
    ctx.fill();
    ctx.fillStyle = '#ffcf6b';
    ctx.beginPath(); ctx.arc(43, -13, 1.7, 0, 7); ctx.fill();
    ctx.restore();
  }

  function boss(p) {
    ctx.save();
    if (p.face > 0) ctx.scale(-1, 1); // most emoji look left
    ctx.drawImage(window.SaudaToys.emoji(p.char || '🦖'), -34, -64, 68, 68);
    ctx.restore();
    // His own slingshot. A small one, for safety.
    const pull = p.work > 0 ? Math.sin((0.7 - p.work) / 0.7 * Math.PI) * 13 : 0;
    ctx.save();
    ctx.translate(p.face * 34, -20);
    ctx.scale(p.face, 1);
    ctx.strokeStyle = '#8a5a2c';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 12); ctx.lineTo(0, 0); ctx.lineTo(-6, -10); ctx.moveTo(0, 0); ctx.lineTo(6, -10); ctx.stroke();
    ctx.strokeStyle = '#ffcf6b';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-6, -10); ctx.lineTo(-pull, -9); ctx.lineTo(6, -10); ctx.stroke();
    ctx.restore();
  }

  function draw(p, cyan, gold) {
    const x = p.x;
    const y = p.y - p.jump;
    const e = 1 - (1 - p.born) ** 3;
    const s = p.size * p.scale * (0.15 + 0.85 * e);
    if (x < -140 || x > W + 140) return;
    const middle = p.kind === 'creature' ? 0 : -30;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    if (p.held) ctx.rotate(clamp((p.sway || 0) / 900, -0.6, 0.6));
    if (p.spin > 0) {
      const a = (1 - (1 - p.spin) ** 2) * TAU;
      ctx.translate(0, middle);
      ctx.rotate(a);
      ctx.translate(0, -middle);
    }
    if (p.kind === 'fire' || p.kind === 'ice') golem(p);
    else if (p.kind === 'creature') creature(p, gold);
    else if (p.kind === 'robot') robot(p, cyan);
    else if (p.kind === 'cyborg') cyborg(p, cyan, gold);
    else if (p.kind === 'sheep' || p.kind === 'knight') sheep(p);
    else if (p.kind === 'rune') rune(p);
    else if (p.kind === 'drake') drake(p);
    else boss(p);
    ctx.restore();
    for (const h of p.hearts || []) {
      ctx.globalAlpha = 1 - h.k;
      ctx.fillStyle = '#ff6f91';
      ctx.font = '16px sans-serif';
      ctx.fillText('♥', x + h.x - 6, y + h.y);
    }
    ctx.globalAlpha = 1;
    const d = p.size * p.scale;
    dirty.push([Math.floor(x - 90 * d), Math.floor(y - 125 * d), Math.ceil(180 * d), Math.ceil(185 * d)]);
  }

  /* ---------- the loop ---------- */

  function wipe() {
    for (const [x, y, w, h] of dirty) { ctx.clearRect(x, y, w, h); gtx.clearRect(x, y, w, h); }
    dirty = [];
  }

  function tick(now) {
    raf = 0;
    if (!shown() || !everyone().length) { wipe(); return; }
    raf = requestAnimationFrame(tick);
    if (now - last < (FX.calm ? 400 : pets.some(p => p.rush || p.scale > 1) || everyone().some(p => p.held || p.thrown) ? 12 : 26)) return; // an afternoon walk does not need 144 frames per second
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const all = everyone();
    for (const p of all) {
      if (!FX.calm || p.jobs) live(p, dt, now); else p.born = 1;
      if (p.kind === 'boss') practice(p, dt);
    }
    if (!FX.calm) meet(dt);
    repair(now);
    const front = all.some(p => p.rush || p.held || p.scale > 1.15); // big repairs happen in front of the wall, where you can watch
    canvas.classList.toggle('front', front);
    ghost.hidden = front;
    wipe();
    const css = getComputedStyle(root);
    const cyan = root.dataset.look === 'medieval' ? '#2f7fa0' : css.getPropertyValue('--cyan').trim();
    const gold = root.dataset.look === 'medieval' ? '#c9862b' : css.getPropertyValue('--gold').trim();
    for (const p of all) draw(p, cyan, gold);
    if (front) return;
    const k = canvas.width / W;
    for (const [x, y, w, h] of dirty) { gtx.clearRect(x, y, w, h); gtx.drawImage(canvas, x * k, y * k, w * k, h * k, x, y, w, h); }
  }
  function wake() {
    if (raf) return;
    if (!shown() || !everyone().length) { wipe(); return; }
    last = performance.now() - 16;
    raf = requestAnimationFrame(tick);
  }

  function fit() {
    const k = (FX.small || FX.lite) ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * k);
    canvas.height = Math.round(H * k);
    ghost.width = canvas.width;
    ghost.height = canvas.height;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    gtx.setTransform(k, 0, 0, k, 0, 0);
    dirty = [];
    for (const p of [...pets, ...wild]) {
      if (p.kind === 'drake') continue;
      p.x = clamp(p.x, 30, W - 30);
      p.y = flies(p) ? clamp(p.y, 130, H - 90) : ground();
      p.goal = null;
    }
    wake();
  }

  const petAt = (x, y) => everyone().slice().reverse().find(o => !o.rush && (o.kind === 'drake'
    ? Math.abs(o.x - x) < 62 && Math.abs(o.y - y) < 30
    : Math.abs(o.x - x) < 40 * o.size && y < o.y - o.jump + (o.kind === 'creature' ? 40 : 6) && y > o.y - o.jump - (o.kind === 'sheep' ? 40 : 72) * o.size));

  function pet(p) {
    p.love = 1.5;
    p.rest = 1.4;
    if (p.kind === 'drake') p.puff = 1.1; else if (flies(p)) p.spin = 1; else if (!p.on) p.vy = 320;
    if (p.kind === 'sheep' && A.context()) A.sfx.baa(Math.random()); else if (A.context()) A.sfx.pop();
  }
  /* A finger on an empty spot, with a tool in the other hand. */
  function poke(x, y) {
    const p = shown() && petAt(x, y);
    if (p) pet(p);
    return Boolean(p);
  }

  /* ---------- picking them up ----------
     Also through the boxes, as long as there is nothing to click under the finger. */
  const BUSY = 'a, button, input, summary, label, video, iframe, dialog, .topbar, #toyBar, #toyDock, #gate, #stage, #endPanel, [data-part]';
  let grip = null;
  let swallow = 0;
  const free = e => shown() && window.SaudaToys.mode() === 'browse' && e.target instanceof Element && !e.target.closest(BUSY)
    && !(window.SaudaGolem && window.SaudaGolem.at(e.clientX, e.clientY)) && petAt(e.clientX, e.clientY);

  window.addEventListener('pointerdown', e => {
    if (e.button !== 0 || !e.isPrimary) return;
    const p = free(e);
    if (!p) return;
    e.preventDefault();
    e.stopPropagation();
    grip = { p, id: e.pointerId, dx: p.x - e.clientX, dy: p.y - p.jump - e.clientY, x: e.clientX, y: e.clientY, at: performance.now(), far: 0, vx: 0, vy: 0 };
  }, true);
  window.addEventListener('mousedown', e => { if (grip) e.preventDefault(); }, true); // carrying a sheep is not selecting text
  window.addEventListener('touchstart', e => { if (grip) e.preventDefault(); }, { passive: false, capture: true });
  window.addEventListener('touchmove', e => { if (grip) e.preventDefault(); }, { passive: false, capture: true });
  window.addEventListener('pointermove', e => {
    if (!grip) {
      if (e.pointerType !== 'touch') root.classList.toggle('on-pet', Boolean(free(e)));
      return;
    }
    if (e.pointerId !== grip.id) return;
    const { p } = grip;
    const now = performance.now();
    const dt = Math.max(0.004, (now - grip.at) / 1000);
    const k = 1 - Math.exp(-dt * 18);
    grip.vx += ((e.clientX - grip.x) / dt - grip.vx) * k;
    grip.vy += ((e.clientY - grip.y) / dt - grip.vy) * k;
    grip.far += Math.hypot(e.clientX - grip.x, e.clientY - grip.y);
    Object.assign(grip, { x: e.clientX, y: e.clientY, at: now });
    if (grip.far < 6 || p.kind === 'drake') return; // nobody carries the dragon
    if (!p.held) { p.held = true; p.on = p.thrown = p.goal = null; p.jump = p.vy = 0; root.classList.add('holding-pet'); if (A.context()) A.sfx.tick(); }
    p.x = e.clientX + grip.dx;
    p.y = Math.min(ground(), e.clientY + grip.dy);
    p.sway = grip.vx;
  }, true);
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, e => {
    if (!grip || e.pointerId !== grip.id) return;
    const { p, vx, vy, at } = grip;
    grip = null;
    swallow = performance.now();
    root.classList.remove('holding-pet');
    if (!p.held) { if (type === 'pointerup') pet(p); return; }
    p.held = false;
    const still = performance.now() - at > 90 ? 0 : 1; // you stopped before letting go
    p.thrown = { vx: clamp(vx * still, -1300, 1300), vy: clamp(vy * still, -1300, 900), t: 0 };
  }, true);
  window.addEventListener('click', e => { if (performance.now() - swallow < 350) { swallow = 0; e.preventDefault(); e.stopPropagation(); } }, true);

  /* ---------- the switch, next to the egg list ---------- */

  const button = document.getElementById('petSwitch');
  function paintSwitch() {
    button.hidden = !pets.length && !old();
    button.textContent = t(off ? 'pet.show' : 'pet.hide');
  }
  button.addEventListener('click', () => {
    off = !off;
    try { if (off) localStorage.setItem(OFF, '1'); else localStorage.removeItem(OFF); } catch (_) { /* they stay up tonight */ }
    paintSwitch();
    wake();
  });

  window.addEventListener('pointermove', e => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.at = performance.now(); }, { passive: true });
  window.addEventListener('resize', fit);
  document.addEventListener('visibilitychange', wake);
  document.addEventListener('sauda:lang', paintSwitch);
  new MutationObserver(() => { paintSwitch(); wake(); }).observe(root, { attributes: true, attributeFilter: ['data-look', 'class'] });

  W = window.innerWidth;
  H = window.innerHeight;
  try {
    off = localStorage.getItem(OFF) === '1';
    pets = (localStorage.getItem(KEY) || '').split(',').map(s => s.split(':')).filter(([k]) => KINDS.includes(k)).map(([k, char]) => make(k, { char }));
  } catch (_) { /* nobody home */ }
  settle();
  fit();
  paintSwitch();

  return { add, poke, count: kind => pets.filter(p => !kind || p.kind === kind).length, wild: () => wild, list: () => pets.map(p => ({ kind: p.kind, x: p.x, y: p.y, rush: p.rush, char: p.char })) };
})();
