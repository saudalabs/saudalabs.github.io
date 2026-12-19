/*!
 * SaudaLabs — the sensible file
 * Tabs, looks (medieval / sci-fi / normal × light / dark), language and demo videos.
 * Every project needs one file that behaves. This is that file.
 */
window.SaudaSite = (() => {
  'use strict';

  const FX = window.SaudaFX;
  const A = window.SaudaAudio;
  const I18n = window.SaudaI18n;
  const root = document.documentElement;
  const world = document.getElementById('world');

  /* ---------- demo videos ----------
     To publish a demo: save it as media/demos/<id>.mp4 (and, if you like,
     <id>.en.vtt / <id>.pt.vtt for captions), then list the id here.
     Cards ask for ids in data-demo and only show a play button for listed ones,
     so nobody ever clicks on a video that does not exist. */
  const READY_DEMOS = [];

  const LOOKS = ['medieval', 'scifi', 'normal'];
  const FONTS = {
    medieval: 'family=Alegreya:wght@400;600;700&family=Pirata+One',
    scifi: 'family=Chakra+Petch:wght@400;600;700'
  };

  const store = {
    get(key) { try { return localStorage.getItem('saudalabs_' + key); } catch (_) { return null; } },
    set(key, value) { try { localStorage.setItem('saudalabs_' + key, value); } catch (_) { /* private mode */ } }
  };

  /* Each look brings its own fonts, downloaded the first time somebody asks. */
  function loadFonts(look) {
    if (!FONTS[look] || document.getElementById('fonts-' + look)) return;
    const link = document.createElement('link');
    link.id = 'fonts-' + look;
    link.rel = 'stylesheet';
    link.href = `https://fonts.googleapis.com/css2?${FONTS[look]}&display=swap`;
    document.head.appendChild(link);
  }

  /* ---------- tabs ---------- */

  const tabs = [...document.querySelectorAll('.tab-btn[data-tab]')];
  const panels = [...document.querySelectorAll('.tab-panel')];

  function showTab(id, { remember = true } = {}) {
    if (!document.getElementById('tab-' + id)) return;
    tabs.forEach(b => {
      const on = b.dataset.tab === id;
      b.classList.toggle('active', on);
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    panels.forEach(p => p.classList.toggle('active', p.id === 'tab-' + id));
    if (remember) {
      history.replaceState(null, '', id === 'portfolio' ? location.pathname + location.search : '#' + id);
      window.scrollTo({ top: 0 });
    }
  }

  tabs.forEach(b => b.addEventListener('click', () => showTab(b.dataset.tab)));
  document.querySelector('.brand').addEventListener('click', () => showTab('portfolio'));

  /* ---------- looks ---------- */

  const lookButtons = [...document.querySelectorAll('[data-look-set]')];
  const modeButtons = [...document.querySelectorAll('[data-mode-toggle]')];

  let lockedLook = root.dataset.look || 'normal';

  function paintButtons() {
    const mode = root.dataset.mode;
    // Pressed state reflects the locked-in choice (so hover previews never lie).
    lookButtons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lookSet === lockedLook)));
    const label = I18n.t(mode === 'dark' ? 'mode.light' : 'mode.dark');
    modeButtons.forEach(b => {
      b.querySelector('.mode-icon').textContent = mode === 'dark' ? '☀️' : '🌙';
      b.title = label;
      b.setAttribute('aria-label', label);
    });
  }

  /* Pieces of the website the visitor can see right now */
  function piecesInView() {
    return [...document.querySelectorAll('[data-build]')].filter(el => {
      if (!el.offsetParent || el.classList.contains('dismissed')) return false;
      const r = el.getBoundingClientRect();
      return r.bottom > 0 && r.top < window.innerHeight;
    });
  }

  function setLook(look, mode, { animate = false, save = true } = {}) {
    if (!LOOKS.includes(look)) look = 'normal';
    loadFonts(look);
    const prevLook = root.dataset.look;
    const changed = prevLook !== look;
    root.dataset.look = look;
    root.dataset.mode = mode === 'light' ? 'light' : 'dark';
    if (save) {
      lockedLook = look;
      store.set('look', look);
      store.set('mode', root.dataset.mode);
    }
    paintButtons();
    if (!animate || !changed || FX.calm) return;

    // New look, same town: masons rebuild the castle, robots rebuild the lab.
    const build = { medieval: FX.raise, scifi: FX.assemble }[look];
    if (!build) return;
    const pieces = piecesInView();
    pieces.forEach(el => el.classList.add('unbuilt'));
    pieces.forEach((el, i) => setTimeout(() => build(el, { quiet: i % 3 > 0 }), i * 80));
  }

  // Instant hover / keyboard-focus preview on theme buttons: hover to peek, click to keep!
  let previewing = false;
  lookButtons.forEach(b => {
    const peek = () => {
      const target = b.dataset.lookSet;
      if (target === lockedLook && root.dataset.look === lockedLook) return;
      previewing = true;
      setLook(target, root.dataset.mode, { save: false, animate: false });
    };
    const revert = () => {
      if (!previewing) return;
      previewing = false;
      if (root.dataset.look !== lockedLook) setLook(lockedLook, root.dataset.mode, { save: false, animate: false });
    };
    b.addEventListener('mouseenter', peek);
    b.addEventListener('focus', peek);
    b.addEventListener('mouseleave', revert);
    b.addEventListener('blur', revert);
    b.addEventListener('click', () => {
      const target = b.dataset.lookSet;
      const shouldAnimate = target !== lockedLook;
      previewing = false;
      setLook(target, root.dataset.mode, { save: true, animate: shouldAnimate });
    });
  });
  modeButtons.forEach(b => b.addEventListener('click', () => setLook(lockedLook, root.dataset.mode === 'dark' ? 'light' : 'dark')));

  /* ---------- language ---------- */

  document.querySelectorAll('[data-lang-toggle]').forEach(b => {
    b.addEventListener('click', () => I18n.setLang(I18n.lang === 'pt' ? 'en' : 'pt'));
  });
  document.addEventListener('sauda:lang', () => {
    document.querySelectorAll('[data-lang-toggle]').forEach(b => { b.textContent = I18n.lang === 'pt' ? 'EN' : 'PT'; });
    paintButtons();
  });

  /* ---------- demos ---------- */

  const dialog = document.getElementById('demoDialog');

  function openDemo(id, title) {
    const video = document.createElement('video');
    video.src = `media/demos/${id}.mp4`;
    video.controls = true;
    video.autoplay = true;
    video.playsInline = true;
    for (const code of ['en', 'pt']) {
      const track = document.createElement('track');
      track.kind = 'captions';
      track.srclang = code;
      track.label = code === 'pt' ? 'Português' : 'English';
      track.src = `media/demos/${id}.${code}.vtt`;
      track.default = code === I18n.lang;
      video.appendChild(track);
    }
    dialog.querySelector('h2').textContent = title;
    dialog.querySelector('.demo-slot').replaceChildren(video);
    dialog.showModal();
  }

  dialog.querySelector('button').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => dialog.querySelector('.demo-slot').replaceChildren()); // also stops the sound

  document.querySelectorAll('[data-demo]').forEach(card => {
    const ids = card.dataset.demo.split(' ').filter(id => READY_DEMOS.includes(id));
    if (!ids.length) return;
    const row = document.createElement('div');
    row.className = 'demo-row';
    ids.forEach(id => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'demo-btn';
      b.addEventListener('click', () => openDemo(id, card.querySelector('h3').textContent));
      row.appendChild(b);
    });
    card.querySelector('.p-visual').appendChild(row);
    const label = () => [...row.children].forEach((b, i) => {
      b.textContent = ids.length > 1 ? `▶ ${ids[i].startsWith('x-') ? 'X' : 'IG'}` : `▶ ${I18n.t('demo.watch')}`;
      b.setAttribute('aria-label', `${I18n.t('demo.watch')}: ${ids[i]}`);
    });
    label();
    document.addEventListener('sauda:lang', label);
  });

  /* ---------- opening the doors ---------- */

  function unlock() {
    store.set('unlocked', '1');
    root.classList.remove('gated', 'playing');
    world.inert = false;
    world.style.transform = '';
    document.querySelectorAll('[data-build]').forEach(el => { el.classList.remove('unbuilt'); FX.tidy(el); });
  }

  /* ---------- start ---------- */

  I18n.apply();
  setLook(root.dataset.look, root.dataset.mode, { save: false });
  if (store.get('crown') === '1') root.dataset.crown = '1';
  if (location.hash) showTab(location.hash.slice(1), { remember: false });
  window.addEventListener('hashchange', () => showTab(location.hash.slice(1) || 'portfolio', { remember: false }));

  return { store, showTab, setLook, loadFonts, unlock, world, piecesInView, openDemo, mute: A.setMuted };
})();
