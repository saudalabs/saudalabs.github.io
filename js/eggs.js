/*!
 * SaudaLabs — the egg basket
 *
 * A very small list at the very bottom of the page: which easter eggs you already found.
 * Click on one and it tells you exactly how.
 * Other files call SaudaEggs.find('name'). The list lives in your browser and nowhere else.
 */
window.SaudaEggs = (() => {
  'use strict';

  const I18n = window.SaudaI18n;
  const KEY = 'saudalabs_eggs';
  const LIST = [
    ['fire', '🔥'], ['ice', '❄️'], ['creature', '🪼'], ['robot', '🤖'], ['cyborg', '🦾'],
    ['sling', '🏹'], ['lose', '🥀'], ['win', '👑'], ['runes', 'ᛊ'], ['flags', '🏳️'], ['sheep', '🐑'],
    ['rune', '🗿'], ['knight', '🐏']
  ];
  let found = new Set();
  try { found = new Set((localStorage.getItem(KEY) || '').split(',').filter(id => LIST.some(e => e[0] === id))); } catch (_) { /* a basket with a hole */ }

  const count = document.querySelector('#eggs > summary b');
  const box = document.querySelector('#eggs ul');
  const pop = document.getElementById('eggPop');

  function paint() {
    count.textContent = `${found.size}/${LIST.length}`;
    const open = [...box.querySelectorAll('details')].map(d => d.open);
    box.innerHTML = LIST.map(([id, icon], i) => {
      const got = found.has(id);
      const name = got ? `<i>${icon}</i><b>${I18n.t('egg.' + id)}</b>` : `<i>?</i><span>${I18n.t('egg.' + id + '?')}</span>`;
      return `<li${got ? '' : ' class="lost"'}><details${open[i] ? ' open' : ''}><summary>${name}</summary><p>${I18n.t('egg.' + id + '+')}</p></details></li>`;
    }).join('');
  }

  let timer = 0;
  function find(id) {
    if (found.has(id) || !LIST.some(e => e[0] === id)) return;
    found.add(id);
    try { localStorage.setItem(KEY, [...found].join(',')); } catch (_) { /* then it stays between us */ }
    paint();
    pop.textContent = `🥚 ${I18n.t(found.size === LIST.length ? 'egg.all' : 'egg.found', { n: found.size, all: LIST.length })}`;
    pop.hidden = false;
    clearTimeout(timer);
    timer = setTimeout(() => { pop.hidden = true; }, 5000);
  }

  // Beat her before this list existed? That counts.
  try { if (localStorage.getItem('saudalabs_crown') === '1') found.add('win'); } catch (_) { /* no crown, no egg */ }

  document.addEventListener('sauda:lang', paint);
  paint();
  return { find, found: () => [...found] };
})();
