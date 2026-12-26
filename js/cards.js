/*!
 * SaudaLabs — the little scenes on the cards
 *
 * Rule of this file: if a card needs a paragraph to explain itself, the card is wrong.
 * So each one shows the thing happening. Scenes only move while you can see them.
 */
(() => {
  'use strict';

  const A = window.SaudaAudio;
  const calm = window.SaudaFX.calm;
  const toy = name => document.querySelector(`[data-toy="${name}"]`);

  const seen = new IntersectionObserver(list => list.forEach(e => e.target.classList.toggle('live', e.isIntersecting && !calm)), { threshold: 0.25 });
  document.querySelectorAll('.scene').forEach(el => seen.observe(el));

  /* ---------- jumping around the page ---------- */

  function jump(id) {
    const el = document.getElementById(id);
    if (!el || !el.closest('#tab-portfolio')) return false;
    window.SaudaSite.showTab('portfolio', { remember: false });
    const top = el.getBoundingClientRect().top + window.scrollY - document.querySelector('.topbar').offsetHeight - 18;
    window.scrollTo({ top, behavior: calm ? 'instant' : 'smooth' });
    if (el.matches('.p-card')) {
      el.classList.remove('hello');
      void el.offsetWidth;
      el.classList.add('hello');
    }
    return true;
  }
  document.querySelectorAll('[data-jump]').forEach(a => a.addEventListener('click', e => { if (jump(a.dataset.jump)) e.preventDefault(); }));
  if (location.hash) window.addEventListener('load', () => jump(location.hash.slice(1)), { once: true });

  /* ---------- Instagram: nine posts, one truth ---------- */

  const ig = toy('ig');
  const grid = ig.querySelector('.ig-grid');
  const likes = [12, 340, 8, 95, 1200, 41, 3, 610, 77];
  let sorted = false;
  const tiles = likes.map((n, i) => {
    const el = document.createElement('i');
    el.style.setProperty('--hue', (i * 47) % 360);
    el.style.setProperty('--heat', Math.min(1, Math.log10(n) / 3).toFixed(2));
    el.innerHTML = `<b>♥ ${n > 999 ? '1.2k' : n}</b>`;
    grid.appendChild(el);
    return { el, n, i };
  });
  function place() {
    const order = sorted ? [...tiles].sort((a, b) => b.n - a.n) : tiles;
    order.forEach(({ el }, k) => { el.style.transform = `translate(${(k % 3) * 100}%, ${Math.floor(k / 3) * 100}%)`; el.classList.toggle('top', sorted && k === 0); });
  }
  place();
  const sort = () => { sorted = !sorted; place(); };
  let handled = 0; // when a real person last pressed the button
  ig.querySelector('button').addEventListener('click', e => { sort(); if (e.isTrusted) { handled = performance.now(); A.sfx.pop(); } });
  // It sorts and shuffles by itself when visible, respecting reduced-motion.
  setInterval(() => {
    if (!calm && !document.hidden && ig.closest('.scene')?.classList.contains('live') && performance.now() - handled > 4000) sort();
  }, 2600);

  /* ---------- the kit: five switches ---------- */

  toy('kit').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true'));
    if (e.isTrusted) A.sfx.tick();
  });

  /* ---------- the ghost mouse ----------
     Shows what a card does while nobody touches it. A real hand on the card sends it home. */

  function ghostMouse(scene, targets, press) {
    if (calm) return;
    const arrow = document.createElement('span');
    arrow.className = 'ghost-mouse';
    arrow.innerHTML = '<svg viewBox="0 0 24 28" aria-hidden="true"><path d="M3 2v20l5-4.6 3.5 8 4-1.8-3.5-7.8H19z" fill="#fff" stroke="#10162a" stroke-width="2" stroke-linejoin="round"/></svg>';
    scene.appendChild(arrow);
    let n = 0;
    let busyUntil = 0;
    const away = () => { busyUntil = performance.now() + 4000; arrow.classList.remove('on'); };
    for (const type of ['pointerdown']) scene.addEventListener(type, e => { if (e.isTrusted) away(); });
    setInterval(() => {
      if (!scene.classList.contains('live') || document.hidden || performance.now() < busyUntil || document.documentElement.matches('.gated, .playing')) return;
      const spots = targets();
      const goal = spots[n++ % spots.length];
      const box = scene.getBoundingClientRect();
      const r = goal.getBoundingClientRect ? goal.getBoundingClientRect() : { left: box.left + goal.x * box.width, top: box.top + goal.y * box.height, width: 0, height: 0 };
      arrow.classList.add('on');
      arrow.style.translate = `${r.left - box.left + r.width * 0.55}px ${r.top - box.top + r.height * 0.5}px`;
      setTimeout(() => {
        if (performance.now() < busyUntil) return;
        arrow.classList.remove('press');
        void arrow.offsetWidth;
        arrow.classList.add('press');
        press(goal);
      }, 850);
    }, 2300);
  }
  ghostMouse(toy('kit'), () => [1, 3, 4, 0, 2].map(i => toy('kit').querySelectorAll('button')[i]), b => b.click());

  /* ---------- VELA: her radio plays right here, her website shows its rooms ---------- */

  const site = document.querySelector('.scene-vela');
  const rooms = [...site.querySelectorAll('img')];
  // Where each tab sits inside the pictures.
  ghostMouse(site, () => [{ x: 0.19, y: 0.11, room: 1 }, { x: 0.33, y: 0.11, room: 2 }, { x: 0.61, y: 0.11, room: 3 }, { x: 0.07, y: 0.11, room: 0 }],
    ({ room }) => rooms.forEach((img, i) => img.classList.toggle('now', i === room)));

  const radio = document.getElementById('velaPlay');
  radio.addEventListener('click', () => { // YouTube only loads after somebody asks for it
    const frame = document.createElement('iframe');
    frame.src = `https://www.youtube-nocookie.com/embed/${radio.dataset.video}?autoplay=1&playsinline=1&rel=0`;
    frame.title = 'Rio After Midnight, VELA · 10';
    frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    radio.closest('.duo').classList.add('on-air');
    radio.replaceWith(frame);
  });

  /* ---------- the rat: press, eat, repeat ----------
     The green line is a cumulative record. It only goes up, like a psychologist's coffee intake. */

  const rat = toy('rat');
  const path = rat.querySelector('path');
  const out = rat.querySelector('output');
  let presses = [];
  let started = 0;
  function record() {
    const now = performance.now();
    const span = Math.max(9000, now - started);
    const top = Math.max(12, presses.length);
    let d = 'M0 116';
    presses.forEach((t, i) => { const x = ((t - started) / span * 300).toFixed(1); d += ` L${x} ${(116 - i / top * 104).toFixed(1)} L${x} ${(116 - (i + 1) / top * 104).toFixed(1)}`; });
    path.setAttribute('d', d + ` L${((now - started) / span * 300).toFixed(1)} ${(116 - presses.length / top * 104).toFixed(1)}`);
  }
  rat.querySelector('button').addEventListener('click', () => {
    if (!presses.length) started = performance.now();
    presses.push(performance.now());
    if (presses.length > 80) presses = [];
    record();
    out.textContent = presses.length || '';
    rat.classList.remove('fed');
    void rat.offsetWidth;
    rat.classList.add('fed');
    A.sfx.pop();
  });

  /* ---------- the plane window ---------- */

  const voo = toy('voo');
  const shade = voo.querySelector('input');
  const pull = () => voo.style.setProperty('--shade', shade.value + '%');
  shade.addEventListener('input', pull);
  pull();
})();
