/*!
 * SaudaLabs — the golem
 *
 * Burn or freeze three quarters of a page and what is left of it stands up.
 * He is made of 42 blocks and has 24 points of life. Break him and everything goes back to
 * its place. Fire and ice can be here at the same time: each one minds his own damage.
 * Or do not. Leave him alone for a while and he holds out a hand. Pat his head
 * (rub it, or tap it with no tool in your hand), take the hand, or give the site back, and
 * he stays (js/pets.js) and does the rebuilding. The page never explains any of this.
 */
(() => {
  'use strict';

  const FX = window.SaudaFX;
  const A = window.SaudaAudio;
  const t = window.SaudaI18n.t;
  const root = document.documentElement;

  /* The blueprint. One letter, one block: h head, e eye, b body, c core, a left arm, r right arm, l legs. */
  const PLAN = [
    '...hhh...',
    '...ehe...',
    'aabbbbbrr',
    'aabbcbbrr',
    'a.bbbbb.r',
    'a..bbb..r',
    'a..l.l..r',
    '...l.l...'
  ];
  const LOOKS = {
    fire: { stone: ['#4a1c10', '#6b2412', '#8c2f12', '#35130c'], edge: '#ff7a2a', glow: '#ffd35c', dust: () => FX.colors.FIRE },
    ice: { stone: ['#8fcbe6', '#b6e4f5', '#6fb2d6', '#d8f3fb'], edge: '#ffffff', glow: '#0d6ea8', dust: () => FX.colors.ICE }
  };
  const LIFE = 24;
  const SHY = 4;    // seconds without being hit until he holds out a hand
  const TRUST = 14; // and until he decides that you two are fine

  let crowd = [];
  let g = null; // the one we are talking about right now
  const each = fn => { for (const one of [...crowd]) { g = one; fn(); } };
  const standing = not => crowd.some(o => o.kind !== not && !o.dead && !o.friend);
  let out = null;
  const mouse = { x: 0, y: 0 };

  function rise(kind) {
    if (crowd.some(o => o.kind === kind) || root.classList.contains('playing')) return;
    const u = Math.min(46, window.innerHeight * 0.066, window.innerWidth / 11);
    const blocks = [];
    PLAN.forEach((row, r) => [...row].forEach((part, c) => {
      if (part === '.') return;
      blocks.push({ part, c, r, x: (Math.random() - 0.5) * window.innerWidth * 1.2, y: 60 + Math.random() * 240, rot: Math.random() * 6, wait: (PLAN.length - r) * 0.1 + Math.random() * 0.15, k: 0, tone: Math.floor(Math.random() * 4), vx: 0, vy: 0 });
    }));
    root.classList.add('golem-here'); // his speech goes to the top of the page, he is standing on the usual spot
    g = { kind, look: LOOKS[kind], u, blocks, hp: LIFE, x: window.innerWidth / 2, t: 0, shake: 0, step: 0, dead: 0, idle: 0, want: 0, friend: 0, offer: 0, love: 0 };
    crowd.push(g);
    A.sfx.land();
    window.SaudaEggs.find(kind);
    window.SaudaToys.say(t('golem.' + kind), 6);
    if (!out) out = FX.join({ move: (now, raw) => each(() => move(now, raw)), draw: ctx => each(() => draw(ctx)) });
  }

  /* He shrinks, walks to the back of the website, and starts working on it. */
  function befriend() {
    if (!g || g.dead || g.friend) return;
    g.friend = 0.001;
    A.sfx.ignite();
  }

  /* A pat. Enough of them and he is yours. */
  function pat(k, x, y) {
    if (!g || g.dead || g.friend || g.t < 1) return;
    const before = Math.floor(g.love * 5);
    g.love += k;
    if (Math.floor(g.love * 5) !== before) { FX.label(x, y - 24, '♥', '#ff6f91'); A.sfx.tick(); }
    if (g.love >= 1) befriend();
  }

  /* The open hand: how far it reaches (narrow screens get a raised arm), and where it is. */
  const reachOut = () => Math.max(0, Math.min(0.85, ((window.innerWidth - g.x) / g.u - 5) / 4));
  const palm = () => ({ x: g.x + (4 + 4 * reachOut()) * g.u, y: floor() - g.u * 5.1 });
  const onPalm = (x, y) => Boolean(g) && !g.friend && g.offer > 0.8 && Math.hypot(x - palm().x, y - palm().y) < g.u * 1.9;
  const onHead = (x, y) => Boolean(g) && Math.abs(x - g.x) < g.u * 2.6 && y < floor() - g.u * 5.4;

  const floor = () => window.innerHeight - 4;
  const box = () => ({ left: g.x - g.u * 4.6, right: g.x + g.u * 4.6, top: floor() - g.u * 8.2, bottom: floor() });

  /* Arms swing, legs walk, the head nods. Two sines and a lot of optimism. */
  function pose(b) {
    const walk = Math.sin(g.t * 4.2);
    const side = b.c < 4 ? -1 : 1;
    let x = (b.c - 4.5) * g.u;
    let y = -(PLAN.length - b.r) * g.u;
    if (b.part === 'a' || b.part === 'r') { x += Math.sin(g.t * 2.1 + side) * g.u * 0.12 * (b.r - 1); y += Math.sin(g.t * 2.1) * g.u * 0.1; }
    if (b.part === 'r') { x += (b.r - 2) * g.u * reachOut() * g.offer; y -= (b.r - 2) * g.u * 0.9 * g.offer; }
    if (b.part === 'l') y -= Math.max(0, walk * side) * g.u * 0.35 * (!g.offer && Math.abs(g.want - g.x) > 8 ? 1 : 0);
    else y += Math.sin(g.t * 2.1) * g.u * 0.07;
    return [x, y];
  }

  function move(now, raw) {
    const dt = Math.min(0.04, raw);
    g.t += dt;
    g.idle += dt;
    g.shake = Math.max(0, g.shake - dt * 3);
    if (g.friend) {
      g.friend += dt / 0.7;
      if (Math.random() < dt * 14) FX.label(g.x + (Math.random() - 0.5) * 120, floor() - g.u * 6 * (1 - g.friend) - 40, '♥', '#ff6f91');
      if (g.friend >= 1) {
        const { kind, x } = g;
        end();
        window.SaudaPets.add(kind, { x, rush: true });
        window.SaudaToys.say(`${t('golem.friend')} ${t('pet.where')}`, 8);
        return;
      }
    }
    if (g.dead) {
      g.dead += dt;
      for (const b of g.blocks) { b.vy += 1500 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.rot += b.vx * 0.01 * dt; if (b.y > 0 && b.vy > 0) { b.y = 0; b.vy *= -0.35; b.vx *= 0.7; } }
      if (g.dead > 1.5) { end(); return; }
    } else {
      for (const b of g.blocks) b.k = Math.min(1, Math.max(0, (g.t - b.wait) / 0.55));
      const w = window.innerWidth;
      const two = crowd.length > 1; // then they share the stage: fire on the left, ice on the right
      const reach = Math.min(w / 2, g.u * (two ? 3 : 5));
      const home = two ? w * (g.kind === 'fire' ? 0.27 : 0.73) : w / 2;
      g.offer = Math.max(0, Math.min(1, g.offer + (g.idle > SHY ? dt * 1.4 : -dt * 4)));
      if (g.idle > TRUST) befriend();
      g.want = (g.offer || g.love) && !two ? g.x : Math.max(reach, Math.min(w - reach, home + Math.sin(g.t * 0.35) * w * (two ? 0.05 : 0.3)));
      if (g.t > 2) g.x += Math.max(-1, Math.min(1, (g.want - g.x) / 60)) * (two ? 190 : 70) * dt;
      if (Math.floor(g.t * 1.34) !== g.step && g.t > 2) { g.step = Math.floor(g.t * 1.34); window.SaudaGround.thump(g.x, floor(), 260); }
      if (Math.random() < dt * 26) FX.mote(g.x + (Math.random() - 0.5) * g.u * 7, floor() - Math.random() * g.u * 8, (Math.random() - 0.5) * 30, g.kind === 'fire' ? -70 : 40, 2 + Math.random() * 3, 0.7, g.look.dust()[Math.floor(Math.random() * g.look.dust().length)], { drag: 0.97 });
    }
    FX.reach(0, floor() - g.u * 11, window.innerWidth, window.innerHeight);
  }

  function draw(ctx) {
    if (!g) return;
    const { u, look } = g;
    const crack = 1 - g.hp / LIFE;
    ctx.save();
    ctx.translate(g.x + Math.sin(g.t * 70) * g.shake * 9, floor());
    if (g.friend) { const k = 1 - (1 - 22 / u) * Math.min(1, g.friend) ** 2; ctx.scale(k, k); }
    for (const b of g.blocks) {
      let [x, y] = [b.x, b.y];
      let rot = b.rot;
      if (!g.dead) {
        const e = 1 - (1 - b.k) ** 3;
        const [px, py] = pose(b);
        x += (px - x) * e;
        y += (py - y) * e;
        rot *= 1 - e;
      }
      ctx.save();
      ctx.translate(x + u / 2, y + u / 2);
      ctx.rotate(rot);
      const s = u * 0.97;
      ctx.fillStyle = look.stone[b.tone];
      ctx.fillRect(-s / 2, -s / 2, s, s);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.fillRect(-s / 2, -s / 2, s, s * 0.16);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
      ctx.fillRect(-s / 2, s * 0.32, s, s * 0.18);
      ctx.strokeStyle = look.edge;
      ctx.globalAlpha = 0.35 + crack * 0.6; // the more you hit him, the more he shines through
      ctx.lineWidth = 1 + crack * 2.5;
      ctx.strokeRect(-s / 2, -s / 2, s, s);
      ctx.globalAlpha = 1;
      if (b.part === 'c' || b.part === 'e') {
        ctx.fillStyle = look.glow;
        if (b.part === 'c') {
          const p = s * (0.26 + Math.sin(g.t * 5) * 0.05);
          ctx.save(); ctx.globalAlpha = 0.25; ctx.fillStyle = look.edge; ctx.beginPath(); ctx.arc(0, 0, p * 1.7, 0, 7); ctx.fill(); ctx.restore();
          ctx.beginPath(); ctx.arc(0, 0, p, 0, 7); ctx.fill();
        } else {
          const dx = Math.max(-1, Math.min(1, (mouse.x - g.x) / 300)); // yes, he is looking at you
          const dy = Math.max(-1, Math.min(1, (mouse.y - (floor() - u * 7)) / 300));
          const ex = -s * 0.22 + dx * s * 0.16;
          const ey = -s * 0.14 + dy * s * 0.12;
          const eh = g.t % 3.7 < 0.13 ? 2 : s * 0.28;
          ctx.save(); ctx.globalAlpha = 0.28; ctx.fillStyle = look.edge; ctx.fillRect(ex - 2, ey - 2, s * 0.44 + 4, eh + 4); ctx.restore();
          ctx.fillRect(ex, ey, s * 0.44, eh);
        }
      }
      ctx.restore();
    }
    if (g.offer > 0.05 && !g.friend && !g.dead) { // a brick of your own website, on an open hand
      const p = palm();
      const k = g.offer;
      const by = p.y - floor() - u * (1.15 + Math.sin(g.t * 2.4) * 0.12);
      ctx.globalAlpha = k * 0.26;
      ctx.fillStyle = look.glow;
      ctx.fillRect(p.x - g.x - u * 0.56, by - u * 0.34, u * 1.12, u * 0.68);
      ctx.globalAlpha = k;
      ctx.fillRect(p.x - g.x - u * 0.45, by - u * 0.25, u * 0.9, u * 0.5);
      ctx.globalAlpha = 1;
    }
    if (!g.dead && !g.friend && g.hp < LIFE) {
      ctx.fillStyle = 'rgba(9, 11, 24, 0.85)';
      ctx.fillRect(-72, -u * 8.9, 144, 14);
      ctx.fillStyle = g.kind === 'fire' ? '#ff7a2a' : '#4cc4f0';
      ctx.fillRect(-69, -u * 8.9 + 3, 138 * g.hp / LIFE, 8);
    }
    ctx.restore();
  }

  function hit(power, x, y) {
    if (!g || g.dead || g.friend) return;
    g.hp -= power;
    g.shake = 1;
    g.idle = g.love = 0;
    A.sfx.land();
    if (navigator.vibrate) navigator.vibrate(30);
    FX.burst(x, y, g.look.dust(), 14 + power * 3);
    FX.label(x, y - 16, `-${power}`, g.look.edge);
    if (g.hp > 0) return;
    g.dead = 0.001;
    for (const b of g.blocks) { const [px, py] = pose(b); Object.assign(b, { x: px, y: py, vx: (Math.random() - 0.5) * 700, vy: -200 - Math.random() * 500 }); }
    A.sfx.unlock();
    window.SaudaToys.say(t('golem.dead'), 5);
    const only = standing(g.kind) ? g.kind : undefined; // the other one keeps what is his
    setTimeout(() => window.SaudaToys.restoreAll(true, only), 900);
  }

  function end() {
    crowd = crowd.filter(o => o !== g);
    g = null;
    if (crowd.length) return;
    if (out) out();
    out = null;
    root.classList.remove('on-golem', 'near-golem', 'golem-here');
  }

  const inside = (x, y, r) => {
    if (g.dead || g.friend || g.t < 0.9 || root.classList.contains('playing')) return false;
    const b = box();
    return onPalm(x, y) || x > b.left - r && x < b.right + r && y > b.top - r;
  };
  /* Is somebody standing there? If so, he is the one we are talking about from now on. */
  const at = (x, y, r = 0) => crowd.some(one => { g = one; return inside(x, y, r); });

  window.addEventListener('pointermove', e => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    if (!crowd.length) return;
    const here = at(e.clientX, e.clientY);
    const kind = here && (window.SaudaToys.mode() === 'browse' || onPalm(e.clientX, e.clientY));
    root.classList.toggle('on-golem', here && !kind);
    root.classList.toggle('near-golem', Boolean(kind));
    // Rubbing his head. With the finger down or up, it feels the same.
    const far = Math.hypot(e.movementX || 0, e.movementY || 0);
    if (press) press.far += far;
    if (here && far < 200 && onHead(e.clientX, e.clientY)) pat(far / 1700, e.clientX, e.clientY);
  }, { passive: true });
  /* He stands in front of everything, so a click on him is for him. The slingshot has its own way of saying hello. */
  let mine = 0;
  let press = null;
  const forHim = e => at(e.clientX, e.clientY) && window.SaudaToys.mode() !== 'slingshot' && !(e.target instanceof Element && e.target.closest('#toyDock, #toyBar, .topbar'));
  window.addEventListener('pointerdown', e => {
    if (e.button !== 0 || !forHim(e)) return;
    e.preventDefault();
    e.stopPropagation();
    press = { x: e.clientX, y: e.clientY, far: 0 };
  }, true);
  /* A short tap is a punch when you are holding fire or ice. With empty hands it is only a hand. */
  window.addEventListener('pointerup', e => {
    if (!press) return;
    const { x, y, far } = press;
    press = null;
    mine = performance.now();
    if (!at(x, y)) return;
    if (onPalm(x, y)) befriend();
    else if (window.SaudaToys.mode() === 'browse') pat(0.34, x, y);
    else if (far < 40) hit(2, x, y);
  }, true);
  window.addEventListener('pointercancel', () => { press = null; }, true);
  window.addEventListener('click', e => { if (mine && performance.now() - mine < 700) { mine = 0; e.preventDefault(); e.stopPropagation(); } }, true);

  window.SaudaGolem = { PLAN, LOOKS, rise, at, hit, standing,
    befriend: () => each(befriend),
    leave: () => each(() => { if (!g.dead) end(); }),
    state: () => { g = crowd.find(o => !o.dead && !o.friend) || null; return g && { kind: g.kind, hp: g.hp, x: g.x, love: g.love, offer: g.offer, palm: palm(), head: { x: g.x, y: floor() - g.u * 7 } }; },
    count: () => crowd.length };
})();
