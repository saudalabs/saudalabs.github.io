/*!
 * SaudaLabs — English / Português
 *
 * English page text lives in index.html, so the site still makes sense without
 * JavaScript. Portuguese lives in PT below. Text that scripts create at runtime
 * (the game, hints, tooltips) lives in LINES, in both languages.
 *
 *   <p data-i18n="hero.text">…</p>            swaps the HTML of the element
 *   <button data-i18n-label="look.scifi">      swaps title + aria-label
 *   <img data-lang-src="map-{lang}.jpg">       swaps src (data-lang-href for links)
 *
 * Found a typo? Congratulations, you have read more of this site than most people.
 */
window.SaudaI18n = (() => {
  'use strict';

  const KEY = 'saudalabs_lang';

  const PT = {
    'brand.sub': 'Laboratório 100% grátis e open source',
    'nav.portfolio': '✦ Portfólio',
    'nav.about': '🧭 Sobre mim',
    'nav.support': '☕ Apoie e áudio US$ 20+',

    'hero.eyebrow': 'Criador indie · Ex-SaudaLoL · Zero rastreamento',
    'hero.title': 'Eu faço ferramentas grátis, mundos musicais estranhos e experimentos jogáveis.',
    'hero.text': 'Tudo que é digital aqui é <strong>100% grátis e open source (MIT)</strong>: sem conta, sem rastreamento, sem paywall. Escolha um card para explorar, queime, congele ou atire longe os que você já viu, ou desafie a <strong>VELA</strong> para uma batalha de ritmo.',
    'hero.github': '⌘ GitHub (9 repositórios MIT) ↗',
    'hero.kofi': '☕ Ko-fi: recurso, ajuste ou app ↗',
    'hero.challenge': '⚔ Desafiar a VELA de novo',
    'nav.rematch': '⚔ Revanche contra a VELA',
    'nav.replay': '↺ Ver abertura do início',
    'audio.mute': '🔇 Mudo',
    'audio.low': '🔈 Baixo',
    'audio.normal': '🔊 Padrão',
    'end.rematch': '⚔ Revanche VELA',
    'stat.tools': 'Ferramentas grátis para o navegador',
    'stat.local': 'Local, zero rastreamento',
    'stat.packs': 'Pacotes WAV + MIDI',
    'stat.audio': 'Áudio sob medida US$ 20+',

    'toy.label': 'CUSTOMIZE O SITE:',
    'toy.browse': '👆 Navegar',
    'toy.burn': '🔥 Queimar',
    'toy.freeze': '❄️ Congelar',
    'toy.sling': '🏹 Estilingue',

    'vela.pill': '✦ PERSONAGEM DE IA ABERTA E RÁDIO NOTURNA',
    'vela.title': 'VELA · 10 ✦ — personagem aberta, laboratório interativo e 2h de rádio',
    'vela.text': '<strong>O que é a VELA · 10?</strong> Uma personagem noturna, open source e reproduzível (como a Claudia), criada ao dar liberdade artística ao Neon. Explore <strong>6 minijogos em WebAudio/Canvas</strong>, leia o diário bilíngue dela, veja 40 artes feitas em GPU local ou ouça sessões de 2h de bossa e ambient sem problema de DMCA.',
    'vela.open': '✦ Abrir o mundo da VELA ↗',
    'vela.radio': '▶ Rádio no YouTube ↗',
    'vela.packs': '⬇ WAV + MIDI grátis ($0+) ↗',

    'btn.firefox': 'Firefox ↗',
    'btn.github': 'GitHub MIT ↗',
    'btn.source': 'Código no GitHub ↗',
    'btn.play': '▶ Jogar agora ↗',

    'fpc.pill': 'FIREFOX + CHROMIUM · SÓ activeTab',
    'fpc.title': 'Full Page Capture – PNG, JPG e PDF',
    'fpc.text': 'Captura da página inteira com rolagem, editor offline grátis (borrar, pixelar, anotar) e PDF de várias páginas em JavaScript puro. Sem permissões invasivas, sem marca d’água.',
    'kit.pill': 'CHROMIUM MV3 · SUPER-APP 5 EM 1',
    'kit.title': 'Own Your Data — kit modular',
    'kit.text': 'As 5 ferramentas de privacidade da SaudaLabs atrás de botões simples de liga/desliga. Usa <code>optional_host_permissions</code>: um site só é tocado quando você liga a ferramenta dele.',
    'skin.pill': 'SIMULADOR JOGÁVEL · PSICOLOGIA × CÓDIGO',
    'skin.title': 'Skinner Box Lab — simulador de rato operante',
    'skin.text': 'Um laboratório interativo de psicologia comportamental! Teste esquemas de reforço (FR, VR, FI, VI), veja a curva cumulativa ao vivo e experimente direto no navegador.',
    'chat.pill': '5 PLATAFORMAS DE IA · EXPORTAÇÃO LOCAL',
    'chat.text': 'Guarde suas conversas do ChatGPT, Claude, Gemini, Perplexity e DeepSeek em Markdown, JSON ou HTML, 100% no seu computador.',
    'yt.pill': 'CÓPIA LIMPA · MD PARA OBSIDIAN · SRT',
    'yt.text': 'Busque palavras na transcrição do vídeo, clique no tempo para pular até lá e exporte em texto limpo, TXT, Markdown para Obsidian ou legendas SRT.',
    'soc.pill': 'ARQUIVO SOCIAL · 2 EXTENSÕES GRÁTIS',
    'soc.title': 'X Bookmarks e Instagram Top Posts',
    'soc.text': 'Duas extensões leves e locais: busque e faça backup dos seus itens salvos do X, ou ordene os posts e Reels de qualquer perfil do Instagram por curtidas, comentários ou visualizações.',
    'soc.x': 'Extensão do X ↗',
    'soc.ig': 'Extensão do IG ↗',
    'conj.pill': 'MAPA · CIÊNCIA × DESIGN',
    'conj.title': 'As 270 Claude Conjectures em forma de neurônio',
    'conj.text': 'As 270 hipóteses do Catálogo I (Genome Gazing), encontradas por agentes de IA em dados públicos de biologia, num desenho só: oito dendritos, um por capítulo, e uma espinha para cada conjectura. Mapa de fã, sem vínculo com a Anthropic.',
    'conj.full': '🔍 Ver o mapa inteiro ↗',
    'conj.explore': 'Explorar ↗',
    'voo.pill': 'PROTÓTIPO PRIVADO DE P&amp;D · WEBXR / 3D',
    'voo.title': 'VooCalmo — P&amp;D de exposição a voo em 3D / VR',
    'voo.text': 'Cabine de avião experimental em 3D/WebXR, feita com Three.js, Rapier3D e um protocolo de TCC baseado em evidências, para pesquisa de exposição ao medo de voar.',
    'voo.btn': '🔒 P&amp;D privado',

    'about.eyebrow': 'O humano por trás da SaudaLabs',
    'about.title': 'Do ferro de solda e do LoL Desafiante até a Psicologia e a IA.',
    'about.text': 'Nada no meu caminho foi em linha reta, e deve ser por isso que este laboratório mistura ciência do comportamento, ferramentas de navegador, arte interativa, música e impressão 3D debaixo do mesmo teto.',
    'ch1.num': 'CAPÍTULO 01', 'ch1.title': 'IFSC — Eletrônica',
    'ch1.text': 'Comecei estudando eletrônica no IFSC: circuitos, lógica e como as máquinas funcionam por dentro, até perceber que minha curiosidade de verdade eram as pessoas.',
    'ch2.num': 'CAPÍTULO 02', 'ch2.title': 'A virada para a Psicologia',
    'ch2.text': 'Larguei a eletrônica para estudar Psicologia. Me apaixonei por análise do comportamento, sistemas de aprendizagem e por como pequenas mudanças no ambiente remodelam hábitos.',
    'ch3.num': 'CAPÍTULO 03', 'ch3.title': 'Desafiante e coach profissional de LoL (SaudaLoL)',
    'ch3.text': 'Cheguei ao Desafiante no League of Legends e fui coach de equipes profissionais na <strong>Team Unity</strong> e na <strong>GTZ</strong>, vivendo de estratégia, dinâmica de time e decisões sob pressão.',
    'ch4.num': 'CAPÍTULO 04', 'ch4.title': 'Biofeedback cardíaco',
    'ch4.text': 'Explorei o encontro entre sensores fisiológicos, variabilidade cardíaca e autorregulação: sinais invisíveis do corpo virando retorno visual em tempo real.',
    'ch5.num': 'CAPÍTULO 05', 'ch5.title': 'Prática clínica',
    'ch5.text': 'Passei ao trabalho clínico do dia a dia, ajudando pessoas de verdade (tudo mantido bem separado deste parquinho criativo).',
    'ch6.num': 'CAPÍTULO 06 · AGORA', 'ch6.title': 'Era da IA → SaudaLabs',
    'ch6.text': 'Com a IA baixando o muro entre ideia e execução, conceitos guardados há décadas estão finalmente saindo do papel: extensões grátis e abertas, a <strong>VELA · 10</strong>, simuladores de psicologia, canais de música e impressões 3D.',

    'sup.eyebrow': 'Digital 100% grátis · Apoio voluntário',
    'sup.title': 'Use tudo de graça. Pague só para apoiar ou encomendar algo sob medida.',
    'sup.text': 'Toda extensão, pacote de áudio e experimento que eu lanço em formato digital continua <strong>100% grátis ($0+, pague quanto quiser)</strong>. Se minhas ferramentas te pouparam tempo, ou se você quer pedir um <strong>recurso novo, ajuste ou app novo</strong> (ou áudio sob medida), dá para fazer assim:',
    't1.pill': 'MAIS PEDIDO · VÁRIAS HORAS',
    't1.title': 'Música instrumental sob medida (1 faixa OU 1 a 4+ horas!)',
    't1.text': 'Sem voz e 100% segura para DMCA (zero Content ID). Escolha o gênero (Bossa-Noir, Muted Brass Rain, Tape Ambient, OST indie, Felt Piano) e peça uma faixa WAV 48 kHz + MIDI <strong>ou horas de áudio contínuo</strong> para YouTube, Twitch, cafés ou sala de estudo.',
    't1.kofi': 'Pedir no Ko-fi ↗',
    't2.pill': 'DESENVOLVIMENTO OPEN SOURCE',
    't2.title': 'Pedido prioritário: recurso novo, ajuste ou app',
    't2.text': 'Precisa de um <strong>recurso novo, ajuste ou app novo</strong>? Seu pedido vai para o topo da fila e sai grátis e open source (MIT) para todo mundo.',
    't2.kofi': 'Pedir no Ko-fi ↗',
    't3.pill': 'FEITO DO ZERO',
    't3.title': 'App novo, extensão ou modelo 3D sob medida',
    't3.text': 'Quer um <strong>app novo</strong>, ajuste, extensão de navegador ou peça 3D feita do zero? Mande a ideia no Ko-fi e a gente constrói junto.',
    't3.kofi': 'Conversar no Ko-fi ↗',
    'sup.packs': '⬇ Pegar os pacotes WAV + MIDI grátis ($0+) no Gumroad ↗',
    'sup.coffee': '☕ Apoiar no Ko-fi (pedir recurso novo, ajuste ou app novo) ↗',
    'foot.text': '<strong>SaudaLabs</strong> — 100% grátis, local e open source (MIT) · Feito com curiosidade',

    'gate.title': 'JOGUE PARA DESBLOQUEAR O SITE',
    'gate.avg': '(média: 30 segundos)',
    'gate.skip': 'Não gosto de jogos, ir direto pro site',
    'game.yours': 'clique nos círculos',
    'gate.sticker': 'não é vírus',
    'bug.how': '✊ SEGURE E CHACOALHE!',
    'bug.why': 'Esse virusinho trancou o site. (É de mentira, relaxa.)',
    'vol.music': 'Música',
    'vol.master': 'Geral',
    'vol.fx': 'Efeitos',
    'game.unlocks': 'O site abre em',
    'end.go': 'Fechar e explorar o site →',
    'look.medieval': 'Medieval',
    'look.scifi': 'Sci-fi',
    'look.normal': 'Normal'
  };

  const LINES = {
    en: {
      'meta.title': 'SaudaLabs — Free Local Tools, Playable Worlds & Indie Experiments',
      'toy.hint.browse': "Click links normally — or switch to Burn / Freeze / Slingshot to wreck anything on the site!",
      'toy.hint.burn': '🔥 Click almost anything (cards, header, titles, buttons, footer) to set it on fire.',
      'toy.hint.freeze': '❄️ Click almost anything to flash-freeze and shatter it. Restore brings it all back.',
      'toy.hint.slingshot': '🏹 Drag almost anything back and let go to fling it off the screen.',
      'toy.restore': '↺ Restore all ({n})',
      'toy.release': 'LET GO!',
      'look.group': 'Website look (hover to preview, click to keep)',
      'look.medieval': 'Medieval look — hover to preview, click to keep',
      'look.scifi': 'Sci-fi look — hover to preview, click to keep',
      'look.normal': 'Normal look — hover to preview, click to keep',
      'audio.group': 'Audio level before starting',
      'nav.more': 'More game options',
      'defense.label': 'Shield defense accuracy against VELA (75%+ cancels overwrite)',
      'mode.light': 'Switch to light mode',
      'mode.dark': 'Switch to dark mode',
      'lang.other': 'Mudar para português',
      'sound.on': 'Turn sound on',
      'sound.off': 'Turn sound off',
      'demo.watch': 'Watch demo',
      'demo.close': 'Close',
      'gate.tired': 'ok, ok… you got me 😮‍💨',
      'bug.label': 'Hold and shake the virus. On a keyboard, mash the arrow keys.',
      'bug.say0': 'Hehe. I locked your website.',
      'bug.say1': 'Hey! Hands off!',
      'bug.say2': 'Whoa-oa-oa-oa…',
      'bug.say3': 'I am gonna be siiick…',
      'bug.more': 'Is that all you got?',
      'bug.free': 'FINE! TAKE YOUR WEBSITE!',
      'lame.big': 'LAME.',
      'lame.small': 'fine. one boring website, coming right up.',
      'act1.title': 'BUILD IT!',
      'act1.text': 'Every circle you click raises a piece of the website.',
      'cut.title': 'CHALLENGER APPEARED!',
      'cut.text': 'VELA · 10 wants to play',
      'void.title': '404',
      'void.text': '…so, that was the website.',
      'act3.title': 'SEND IN THE ROBOTS',
      'act3.text': 'Every click gives them a boost.',
      'vela.hi': 'Cute castle. Mind if I play too?',
      'vela.fast': 'It gets faster now. Sorry. (Not sorry.)',
      'vela.oops': 'Oops.',
      'vela.fix': 'Relax. I know some robots.',
      'vela.wow': 'Wait… you kept up with me?!',
      'vela.hold': 'Wait… you\'re actually keeping up?!',
      'vela.bounce': 'My freeze just bounced off?!',
      'vela.sweat': 'Hey, chill! Stop clicking so fast!',
      'vela.gotcha': 'Aha! There\'s a crack in your shield!',
      'vela.yield': 'Okay, okay… you win! Keep your castle. I\'m out.',
      'vela.mine': 'Hey! This side is mine.',
      'vela.truce': 'Truce. My robots, your clicks.',
      'defend.title': 'DEFENSE HELD!',
      'defend.text': '75%+ accuracy — VELA\'s freeze bounced off. Site stays old-school!',
      'hit.perfect': 'PERFECT',
      'hit.good': 'NICE',
      'hit.miss': 'miss',
      'hit.saved': 'SAVED!',
      'hit.deflect': 'DEFLECTED!',
      'game.skip': 'Skip ⏭',
      'game.restart': 'Restart game',
      'game.area': 'Your game area. Click the circles, or press Space, Z or X.',
      'end.title': 'WEBSITE UNLOCKED',
      'end.win': 'WEBSITE UNLOCKED — VELA BACKED DOWN 👑',
      'end.defend': 'Old-school defended ({acc}%)! You cancelled the overwrite. Switch looks anytime below.',
      'end.stats': '{hits} circles hit · best combo {combo}x',
      'end.acc': ' · VELA duel: {acc}%',
      'end.record': ' · your record: {n}',
      'end.newRecord': ' · new record!',
      'end.close': 'Close and explore the site',
      'end.share': '📋 Copy my score',
      'end.copied': 'Copied ✓ Now go brag',
      'end.brag': 'I unlocked the SaudaLabs website with {hits} circles and a {combo}x combo. VELA was not impressed. https://saudalabs.github.io/',
      'end.bragWin': 'I held {acc}% accuracy against VELA and kept the SaudaLabs site old-school 👑 https://saudalabs.github.io/'
    },
    pt: {
      'meta.title': 'SaudaLabs — Ferramentas grátis e locais, mundos jogáveis e experimentos indie',
      'toy.hint.browse': 'Clique nos links normalmente, ou use Queimar / Congelar / Estilingue para destruir quase tudo no site!',
      'toy.hint.burn': '🔥 Clique em quase qualquer coisa (cards, topo, títulos, botões, rodapé) para botar fogo.',
      'toy.hint.freeze': '❄️ Clique em quase qualquer coisa para congelar e estilhaçar. Restaurar traz tudo de volta.',
      'toy.hint.slingshot': '🏹 Puxe quase qualquer item para trás e solte para atirar longe.',
      'toy.restore': '↺ Restaurar tudo ({n})',
      'toy.release': 'SOLTA!',
      'look.group': 'Visual do site (passe o mouse para ver, clique para fixar)',
      'look.medieval': 'Visual medieval — passe o mouse para testar, clique para fixar',
      'look.scifi': 'Visual sci-fi — passe o mouse para testar, clique para fixar',
      'look.normal': 'Visual normal — passe o mouse para testar, clique para fixar',
      'audio.group': 'Volume do áudio antes de começar',
      'nav.more': 'Mais opções do jogo',
      'defense.label': 'Precisão da defesa contra a VELA (75%+ cancela a troca)',
      'mode.light': 'Mudar para o modo claro',
      'mode.dark': 'Mudar para o modo escuro',
      'lang.other': 'Switch to English',
      'sound.on': 'Ligar o som',
      'sound.off': 'Desligar o som',
      'demo.watch': 'Ver demonstração',
      'demo.close': 'Fechar',
      'gate.tired': 'tá, tá… você me pegou 😮‍💨',
      'bug.label': 'Segure e chacoalhe o vírus. No teclado, aperte as setas sem parar.',
      'bug.say0': 'Hehe. Tranquei o seu site.',
      'bug.say1': 'Ei! Tira a mão!',
      'bug.say2': 'Opa-pa-pa-pa…',
      'bug.say3': 'Vou passar maaal…',
      'bug.more': 'Só isso?',
      'bug.free': 'TÁ BOM! TOMA SEU SITE!',
      'lame.big': 'SEM GRAÇA.',
      'lame.small': 'tá bom. um site sem emoção, saindo.',
      'act1.title': 'CONSTRUA!',
      'act1.text': 'Cada círculo que você clica ergue um pedaço do site.',
      'cut.title': 'UMA DESAFIANTE APARECEU!',
      'cut.text': 'VELA · 10 quer jogar',
      'void.title': '404',
      'void.text': '…então, esse era o site.',
      'act3.title': 'MANDEM OS ROBÔS',
      'act3.text': 'Cada clique dá um gás neles.',
      'vela.hi': 'Que castelinho fofo. Posso jogar também?',
      'vela.fast': 'Agora acelera. Foi mal. (Foi nada.)',
      'vela.oops': 'Ops.',
      'vela.fix': 'Calma. Eu conheço uns robôs.',
      'vela.wow': 'Pera… você me acompanhou?!',
      'vela.hold': 'Espera… você tá segurando?!',
      'vela.bounce': 'Meu freeze falhou?!',
      'vela.sweat': 'Ei, calma! Para de clicar tão rápido!',
      'vela.gotcha': 'Aí! Abriu uma brecha no escudo!',
      'vela.yield': 'Tá, tá… você venceu! Fica com o castelo. Tô saindo.',
      'vela.mine': 'Ei! Esse lado é meu.',
      'vela.truce': 'Trégua. Meus robôs, seus cliques.',
      'defend.title': 'DEFESA PERFEITA!',
      'defend.text': '75%+ de precisão — o freeze da VELA rebateu. O site continua old-school!',
      'hit.perfect': 'PERFEITO',
      'hit.good': 'BOA',
      'hit.miss': 'errou',
      'hit.saved': 'SALVOU!',
      'hit.deflect': 'REBATEU!',
      'game.skip': 'Pular ⏭',
      'game.restart': 'Reiniciar jogo',
      'game.area': 'Sua área de jogo. Clique nos círculos ou aperte Espaço, Z ou X.',
      'end.title': 'SITE DESBLOQUEADO',
      'end.win': 'SITE DESBLOQUEADO — A VELA RECUOU 👑',
      'end.defend': 'Old-school defendido ({acc}%)! Você cancelou a troca. Dá para mudar o visual quando quiser.',
      'end.stats': '{hits} círculos acertados · maior combo {combo}x',
      'end.acc': ' · duelo VELA: {acc}%',
      'end.record': ' · seu recorde: {n}',
      'end.newRecord': ' · novo recorde!',
      'end.close': 'Fechar e explorar o site',
      'end.share': '📋 Copiar meu resultado',
      'end.copied': 'Copiado ✓ Agora vai se gabar',
      'end.brag': 'Desbloqueei o site da SaudaLabs com {hits} círculos e combo de {combo}x. A VELA não ficou impressionada. https://saudalabs.github.io/',
      'end.bragWin': 'Segurei {acc}% contra a VELA e mantive o site da SaudaLabs old-school 👑 https://saudalabs.github.io/'
    }
  };

  /* First visit: Portuguese for browsers in Portuguese and for the countries that speak it.
     The time zone gives the country away, so no visitor is tracked and no service is asked.
     Everybody else, and everybody we cannot place, gets English. */
  const LUSOPHONE = new RegExp('^(Brazil/|Portugal$|Europe/Lisbon$|Atlantic/(Azores|Madeira|Cape_Verde)$|Africa/(Luanda|Maputo|Bissau|Sao_Tome)$|Asia/Dili$|' +
    'America/(Sao_Paulo|Bahia|Fortaleza|Recife|Belem|Maceio|Araguaina|Santarem|Manaus|Cuiaba|Campo_Grande|Porto_Velho|Boa_Vista|Rio_Branco|Porto_Acre|Eirunepe|Noronha)$)');
  function homeLang() {
    if (/^pt\b/i.test(navigator.language || '')) return 'pt';
    let zone = '';
    try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (_) { /* somewhere on Earth, probably */ }
    return LUSOPHONE.test(zone) ? 'pt' : 'en';
  }

  const english = new Map(); // element -> the HTML it was born with
  let lang = 'en';
  try { lang = localStorage.getItem(KEY) || ''; } catch (_) { lang = ''; }
  if (lang !== 'en' && lang !== 'pt') lang = homeLang();

  function t(key, vars = {}) {
    const line = LINES[lang][key] || LINES.en[key] || key;
    return line.replace(/\{(\w+)\}/g, (_, name) => vars[name]);
  }

  function apply() {
    document.documentElement.lang = lang === 'pt' ? 'pt-BR' : 'en';
    document.title = t('meta.title');
    // innerHTML is safe here: every string is written by hand in this repo.
    document.querySelectorAll('[data-i18n]').forEach(el => {
      if (!english.has(el)) english.set(el, el.innerHTML);
      el.innerHTML = (lang === 'pt' && PT[el.dataset.i18n]) || english.get(el);
    });
    document.querySelectorAll('[data-i18n-label]').forEach(el => {
      el.title = t(el.dataset.i18nLabel);
      el.setAttribute('aria-label', el.title);
    });
    document.querySelectorAll('[data-lang-src]').forEach(el => { el.src = el.dataset.langSrc.replace('{lang}', lang); });
    document.querySelectorAll('[data-lang-href]').forEach(el => { el.href = el.dataset.langHref.replace('{lang}', lang); });
    document.dispatchEvent(new Event('sauda:lang'));
  }

  function setLang(next) {
    lang = next === 'pt' ? 'pt' : 'en';
    try { localStorage.setItem(KEY, lang); } catch (_) { /* private mode */ }
    apply();
  }

  return { t, apply, setLang, get lang() { return lang; } };
})();
