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
     READY_DEMOS replaces the static drawing on the card with a silent loop.
     MODAL_DEMOS keeps the card's interactive mini-toy intact and adds a Demo button. */
  const READY_DEMOS = ['ai-chat-exporter', 'full-page-capture', 'youtube-transcript-exporter', 'x-bookmarks'];
  const MODAL_DEMOS = ['instagram-top-posts', 'own-your-data-toolkit'];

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
    if (!document.getElementById('tab-' + id)) return; // probably a card (#ai-chat-exporter). See cards.js.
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

  // The card plays the clip by itself: silent, looping, and only while you are looking at it.
  const watcher = new IntersectionObserver(list => list.forEach(({ target, isIntersecting }) => {
    if (isIntersecting && !FX.calm) target.play().catch(() => { /* data saver. Respect. */ }); else target.pause();
  }), { threshold: 0.4 });

  document.querySelectorAll('[data-demo]').forEach(card => {
    const id = card.dataset.demo;
    if (READY_DEMOS.includes(id)) {
      const clip = document.createElement('video');
      Object.assign(clip, { src: `media/demos/${id}.mp4`, muted: true, loop: true, playsInline: true, preload: 'none', className: 'demo-loop' });
      clip.setAttribute('aria-label', `${I18n.t('demo.watch')}: ${id}`);
      clip.addEventListener('click', () => openDemo(id, card.querySelector('h3').textContent));
      card.querySelector('.p-visual').replaceChildren(clip);
      watcher.observe(clip);
    } else if (MODAL_DEMOS.includes(id)) {
      const actions = card.querySelector('.p-actions');
      if (actions) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn';
        btn.textContent = '▶ Demo';
        btn.setAttribute('aria-label', `${I18n.t('demo.watch')}: ${id}`);
        btn.addEventListener('click', () => openDemo(id, card.querySelector('h3').textContent));
        actions.appendChild(btn);
      }
    }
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
  /* The instrument panel of the sci-fi look: where you are, what time it is in the lab, how far down you went. */
  const hud = document.getElementById('hud');
  const [ruler, left, right] = hud.children;
  const clock = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  let pilot = [0, 0];
  let queued = false;
  function instruments() {
    queued = false;
    if (document.hidden || getComputedStyle(hud).display === 'none') return;
    const room = document.documentElement.scrollHeight - window.innerHeight;
    const at = room > 0 ? Math.min(1, window.scrollY / room) : 0;
    ruler.style.setProperty('--at', at.toFixed(3));
    left.textContent = `LAB  27.60°S 48.52°W\n${I18n.t('hud.clock')}  ${clock.format(new Date())}`;
    right.textContent = `X ${String(pilot[0]).padStart(4, '0')}  Y ${String(pilot[1]).padStart(4, '0')}\n${I18n.t('hud.depth')} ${String(Math.round(at * 100)).padStart(3, '0')}%`;
  }
  const later = () => { if (!queued) { queued = true; requestAnimationFrame(instruments); } };
  setInterval(later, 1000);
  window.addEventListener('scroll', later, { passive: true });
  window.addEventListener('pointermove', e => { pilot = [Math.round(e.clientX), Math.round(e.clientY)]; later(); }, { passive: true });

  /* Sci-fi look: a scanner goes over everything on screen, one panel after the other, four times a minute. */
  function scan(el) {
    const r = el.getBoundingClientRect();
    const beam = document.createElement('i');
    beam.className = 'beam';
    beam.setAttribute('aria-hidden', 'true');
    beam.style.cssText = `left: ${r.left + window.scrollX}px; top: ${r.top + window.scrollY}px; width: ${r.width}px; height: ${r.height}px`;
    document.body.appendChild(beam);
    beam.addEventListener('animationend', () => beam.remove());
    setTimeout(() => beam.remove(), 2500); // in case somebody switched the animation off
  }
  if (!FX.calm) setInterval(() => {
    if (root.dataset.look !== 'scifi' || document.hidden || root.classList.contains('gated') || root.classList.contains('playing')) return;
    piecesInView().filter(el => !el.classList.contains('unbuilt')).forEach((el, i) => setTimeout(() => {
      if (root.dataset.look === 'scifi' && !root.classList.contains('playing')) scan(el);
    }, i * 170));
  }, 16000);

  document.querySelectorAll('[data-copy]').forEach(b => b.addEventListener('click', () => {
    const what = b.dataset.copy;
    const done = () => window.SaudaToys.say(I18n.t('copy.done', { what }), 2.5);
    if (navigator.clipboard) navigator.clipboard.writeText(what).then(done, () => {}); // no clipboard? The name is written right there.
  }));

  if (location.hash) showTab(location.hash.slice(1), { remember: false });
  window.addEventListener('hashchange', () => showTab(location.hash.slice(1) || 'portfolio', { remember: false }));

  return { store, showTab, setLook, loadFonts, unlock, world, piecesInView, openDemo, mute: A.setMuted };
})();
