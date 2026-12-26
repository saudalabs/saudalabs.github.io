/* FIZZ — Jogo Viral de Física Social & Ciência Comportamental (SaudaLabs)
   - Zero backend: Semente diária determinística (Schelling Point) + Modo Infinito + Modo Festa ("Passa a Garrafa")
   - Física de líquido + bolhas + suor no vidro + tremor crescente (sem mostrar o número = fricção produtiva!)
   - Escutar no ouvido (botão/tecla E ou inclinação lateral) revela a pressão por timbre acústico + anel sutil
   - Pico-Fim: abertura ASMR dourada OU hitstop 120ms + explosão com espuma limpável com o dedo! */
(function () {
  const $ = id => document.getElementById(id);

  // --- 5 Garrafas com personalidades físicas e acústicas distintas (Koster: renovar o grokking!) ---
  const BOTTLES = [
    {
      id: "soda", emoji: "🥤",
      pt: "Soda Clássica", en: "Classic Soda",
      descPt: "Equilibrada · curva honesta de gás", descEn: "Balanced · honest fizz curve",
      liq1: "#f97316", liq2: "#ea580c", foam: "#ffedd5", glass: "#bae6fd",
      cap: "#ef4444", vol: 1.0, vrSpike: 0.14, pitch: 1.0, minLim: 76, maxLim: 112
    },
    {
      id: "champagne", emoji: "🍾",
      pt: "Champanhe Brut", en: "Brut Champagne",
      descPt: "Alta pressão · estalos finos no vidro", descEn: "High pressure · crisp glass ticks",
      liq1: "#fde047", liq2: "#ca8a04", foam: "#fef9c3", glass: "#86efac",
      cap: "#fbbf24", vol: 1.18, vrSpike: 0.20, pitch: 1.22, minLim: 82, maxLim: 120
    },
    {
      id: "nitro", emoji: "☕",
      pt: "Nitro-Café", en: "Nitro Cold Brew",
      descPt: "Denso e enganoso · explode de repente", descEn: "Dense & sneaky · sudden surge",
      liq1: "#78350f", liq2: "#451a03", foam: "#e7d3b8", glass: "#cbd5e1",
      cap: "#f59e0b", vol: 0.92, vrSpike: 0.28, pitch: 0.78, minLim: 68, maxLim: 102
    },
    {
      id: "skinner", emoji: "🧪",
      pt: "Béquer do Skinner", en: "Skinner's Beaker",
      descPt: "Reforço VR puro · surtos imprevisíveis!", descEn: "Pure VR schedule · wild surges!",
      liq1: "#2dd4bf", liq2: "#0d9488", foam: "#ccfbf1", glass: "#a5f3fc",
      cap: "#38bdf8", vol: 1.12, vrSpike: 0.36, pitch: 1.32, minLim: 72, maxLim: 118
    },
    {
      id: "vela", emoji: "🖤",
      pt: "VELA · 10 Elixir", en: "VELA · 10 Elixir",
      descPt: "Obsidiana + neon-640 · som noturno", descEn: "Obsidian + neon-640 · midnight resonance",
      liq1: "#ff3b1f", liq2: "#7f1d1d", foam: "#ffd5cc", glass: "#93c5fd",
      cap: "#ff3b1f", vol: 1.24, vrSpike: 0.25, pitch: 0.92, minLim: 78, maxLim: 116
    }
  ];

  // --- Tradução PT / EN ---
  const TXT = {
    pt: {
      tag: "Chacoalhe. Escute. Não estoure.",
      sub: "Sem barra de pressão. Confie no som do vidro.",
      start: "🫧 PEGAR A GARRAFA",
      daily: "📅 Garrafa do Dia", endless: "♾️ Infinito", party: "🍻 Passa a Garrafa",
      foot: "Celular: chacoalhe de verdade · PC: aperte Espaço, clique em Chacoalhar ou arraste a garrafa",
      shake: "CHACOALHAR", shakeSub: "Espaço · clique · ou agite",
      listen: "ESCUTAR", listenSub: "segure E · ou no ouvido",
      open: "ABRIR!", openSub: "Enter · arriscar agora",
      cueShake: "Chacoalhe para carregar gás! 🫧",
      cueListen: "👂 Escutando o vidro... ouça o chiado e os estalos!",
      cueReady: "Pressionado! Escute ou abra a tampa antes que estoure.",
      cueTooWeak: "Ainda tá choco! Chacoalhe um pouco primeiro.",
      retry: "↻ Jogar de novo", copy: "📋 Copiar recibo",
      wipe: "Dica: passe o dedo para limpar a espuma!",
      listens: n => `👂 ${n} ${n === 1 ? "escutada" : "escutadas"}`,
      best: v => `🏆 Melhor: ${v ? v.toFixed(1) + "%" : "—"}`,
      copied: "📋 Recibo copiado! Cole onde quiser.",
      modalTitle: "Escolha sua Garrafa",
      partyTurn: p => `🍻 Jogador ${p}`,
      partyNeed: "Chacoalhe pelo menos 1×!",
      partyCanPass: "Pode passar (ou chacoalhar mais 😈)",
      partyPass: "Passar →",
      partyLose: p => `💥 JOGADOR ${p} ESTOUROU A GARRAFA!`,
      rank: r => r >= 94 ? ["🏆 DEUS DA ESPUMA", "Cirúrgico! O vidro quase gritou."]
        : r >= 85 ? ["🔥 LENDÁRIO", "Coragem absurda — PSSSSSHHH perfeito!"]
        : r >= 70 ? ["✨ PERFEITO", "Abertura limpa com gás no ponto."]
        : r >= 45 ? ["🙂 BOM", "Jogou seguro. Dava pra arriscar mais!"]
        : ["🧊 MORNO", "Abriu cedo demais — quase sem gás!"],
      boomBadge: "💥 ESTOUROU!",
      boomLine: "Espuma pra todo lado! O vidro não aguentou.",
      modeShort: { daily: "📅 Diário", endless: "♾️ Infinito", party: "🍻 Festa" }
    },
    en: {
      tag: "Shake. Listen. Don't pop.",
      sub: "No pressure bar. Trust the sound of the glass.",
      start: "🫧 GRAB THE BOTTLE",
      daily: "📅 Daily Bottle", endless: "♾️ Endless", party: "🍻 Pass the Bottle",
      foot: "Phone: shake it · Desktop: press Space, click Shake, or wiggle the bottle",
      shake: "SHAKE", shakeSub: "Space · click · or shake",
      listen: "LISTEN", listenSub: "hold E · or to your ear",
      open: "POP CAP!", openSub: "Enter · cash out now",
      cueShake: "Shake to build pressure! 🫧",
      cueListen: "👂 Listening to glass... hear the hiss & ticks!",
      cueReady: "Pressurized! Listen closely or pop before it blows.",
      cueTooWeak: "Still flat! Shake it first.",
      retry: "↻ Play again", copy: "📋 Copy receipt",
      wipe: "Tip: swipe with your finger to wipe the foam!",
      listens: n => `👂 ${n} ${n === 1 ? "listen" : "listens"}`,
      best: v => `🏆 Best: ${v ? v.toFixed(1) + "%" : "—"}`,
      copied: "📋 Receipt copied!",
      modalTitle: "Pick Your Bottle",
      partyTurn: p => `🍻 Player ${p}`,
      partyNeed: "Shake at least once!",
      partyCanPass: "Safe to pass (or push your luck 😈)",
      partyPass: "Pass →",
      partyLose: p => `💥 PLAYER ${p} POPPED THE BOTTLE!`,
      rank: r => r >= 94 ? ["🏆 FOAM GOD", "Surgical! The glass nearly snapped."]
        : r >= 85 ? ["🔥 LEGENDARY", "Nerves of steel — golden PSSSSSHHH!"]
        : r >= 70 ? ["✨ PERFECT", "Clean pop, crisp carbonation."]
        : r >= 45 ? ["🙂 SAFE", "Played it safe. You could go further!"]
        : ["🧊 FLAT", "Opened way too early!"],
      boomBadge: "💥 POPPED!",
      boomLine: "Foam everywhere! You pushed past the glass limit.",
      modeShort: { daily: "📅 Daily", endless: "♾️ Endless", party: "🍻 Party" }
    }
  };

  // --- Hash determinístico p/ Semente Diária (Schelling Point global, zero backend!) ---
  function todayInfo() {
    const d = new Date();
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const epoch = new Date(2026, 11, 25); // #001 = 26/12/2026
    const num = Math.max(1, Math.floor((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - epoch) / 86400000));
    let h = 2166136261;
    for (let i = 0; i < iso.length; i++) {
      h ^= iso.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return { iso, num, seed: (h >>> 0) };
  }
  function mulberry32(a) {
    return function () {
      let t = a += 0x6D2B79F5;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // --- Estado do jogo ---
  let lang = (navigator.language || "").toLowerCase().startsWith("pt") ? "pt" : "en";
  let mode = "daily"; // daily | endless | party
  let bottleIdx = 0;
  let started = false;
  let state = "idle"; // idle | play | hitstop | won | boom
  let pressure = 0;
  let limit = 100;
  let listens = 0;
  let shakes = 0;
  let listening = false;
  let rng = Math.random;
  let tries = 0;
  let lastScorePct = 0;
  let partyPlayer = 1;
  let partyShookThisTurn = false;
  let partyPasses = 0;

  // Física visual
  let tilt = 0, tiltVel = 0;
  let bottleX = 0, bottleY = 0, bottleVx = 0, bottleVy = 0;
  let shakeFlash = 0, screenShake = 0;
  let sloshAngle = 0, sloshVel = 0;
  let capLift = 0;
  let bubbles = [];
  let droplets = [];
  let confetti = [];
  let pulseRing = 0;

  // Input (mouse/toque/motion)
  let dragging = false, lastPtrX = 0, lastPtrY = 0, lastPtrT = 0;
  let lastMotionT = 0, lastSloshSfxT = 0, lastWipeSfxT = 0;
  let foamWiping = false;
  let motionActive = false;
  let autoEarListening = false;
  let manualListening = false;
  let lastShakeTime = 0;

  const gameCanvas = $("gameCanvas");
  const gctx = gameCanvas.getContext("2d");
  const foamCanvas = $("foamCanvas");
  const fctx = foamCanvas.getContext("2d");

  const STORE_KEY = "saudalabs_fizz_v1";
  let save = { bestPct: 0, dailyDone: {}, totalWins: 0, totalBooms: 0 };
  try { save = { ...save, ...JSON.parse(localStorage.getItem(STORE_KEY) || "{}") }; } catch {}
  function persist() { try { localStorage.setItem(STORE_KEY, JSON.stringify(save)); } catch {} }

  function T() { return TXT[lang]; }
  function curBottle() { return BOTTLES[bottleIdx]; }

  function toast(msg) {
    const el = $("toast");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.add("hidden"), 2200);
  }

  function resize() {
    const rect = $("arena").getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (const cv of [gameCanvas, foamCanvas]) {
      cv.width = Math.max(1, Math.round(rect.width * dpr));
      cv.height = Math.max(1, Math.round(rect.height * dpr));
    }
    gctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener("resize", resize);

  function setCue(txt) {
    const el = $("cue");
    el.textContent = txt || "";
    el.classList.toggle("empty", !txt);
  }

  function applyLang() {
    const t = T();
    $("langBtn").textContent = lang.toUpperCase();
    $("tTag").textContent = t.tag;
    $("tSub").textContent = t.sub;
    $("startBtn").textContent = t.start;
    $("pickDaily").textContent = t.daily;
    $("pickEndless").textContent = t.endless;
    $("pickParty").textContent = t.party;
    $("tFoot").textContent = t.foot;
    if ($("lblShake")) $("lblShake").textContent = t.shake;
    if ($("subShake")) $("subShake").textContent = t.shakeSub;
    $("lblListen").textContent = t.listen;
    $("subListen").textContent = t.listenSub;
    $("lblOpen").textContent = t.open;
    $("subOpen").textContent = t.openSub;
    $("retryBtn").textContent = t.retry;
    $("copyBtn").textContent = t.copy;
    $("wipeNote").textContent = t.wipe;
    $("mTitle").textContent = t.modalTitle;
    $("modeBtn").textContent = t.modeShort[mode];
    updateHud();
  }

  function updateHud() {
    const t = T();
    const b = curBottle();
    const td = todayInfo();
    $("seedPill").textContent = mode === "daily" ? `#${String(td.num).padStart(3, "0")}` : (mode === "party" ? "PARTY" : "∞");
    $("bottleName").textContent = `${b.emoji} ${lang === "pt" ? b.pt : b.en}`;
    $("listenCount").textContent = t.listens(listens);
    $("bestBadge").textContent = t.best(save.bestPct);
    $("modeBtn").textContent = t.modeShort[mode];

    const pb = $("partyBar");
    if (mode === "party" && started && state === "play") {
      pb.classList.remove("hidden");
      $("partyTurn").textContent = t.partyTurn(partyPlayer);
      $("partyReq").textContent = partyShookThisTurn ? t.partyCanPass : t.partyNeed;
      $("partyPassBtn").textContent = t.partyPass;
      $("partyPassBtn").disabled = !partyShookThisTurn;
    } else {
      pb.classList.add("hidden");
    }
  }

  function initRound(resetTries = false) {
    FizzAudio.stopListen();
    listening = false;
    $("listenBtn").classList.remove("listening");
    $("resultOverlay").classList.add("hidden");
    foamCanvas.classList.add("hidden");
    if (resetTries) tries = 0;
    tries++;

    const td = todayInfo();
    if (mode === "daily") {
      rng = mulberry32(td.seed);
      bottleIdx = Math.floor(rng() * BOTTLES.length);
    } else {
      rng = Math.random;
    }

    const b = curBottle();
    limit = b.minLim + rng() * (b.maxLim - b.minLim);
    pressure = 0;
    listens = 0;
    shakes = 0;
    capLift = 0;
    confetti = [];
    bubbles = [];
    droplets = [];
    partyPlayer = 1;
    partyShookThisTurn = false;
    partyPasses = 0;
    state = "play";

    // Cria gotinhas de condensação iniciais
    for (let i = 0; i < 24; i++) {
      droplets.push({ x: (Math.random() - 0.5) * 86, y: (Math.random() - 0.5) * 145, r: 1.2 + Math.random() * 2.4 });
    }
    setCue(T().cueShake);
    updateHud();
  }

  // --- Núcleo Comportamental: aplicar energia de chacoalho (DRH + VR) ---
  function applyShakeEnergy(energy, dirX = 0) {
    if (state !== "play" || listening) return;
    const b = curBottle();
    const clamped = Math.min(1.6, Math.max(0.08, energy));

    // Reforço diferencial + VR: chacoalho forte pode gerar surto variável de gás!
    const vrMult = 1 + (Math.random() < 0.24 ? (Math.random() * b.vrSpike * 2.4) : (Math.random() - 0.45) * b.vrSpike);
    const gain = clamped * 4.4 * b.vol * vrMult;
    pressure += gain;
    shakes++;
    lastShakeTime = performance.now();
    partyShookThisTurn = true;

    // Física visual suculenta
    tiltVel += (dirX !== 0 ? Math.sign(dirX) : (Math.random() < 0.5 ? -1 : 1)) * clamped * 0.26;
    sloshVel += (Math.random() - 0.5) * clamped * 0.9;
    bottleVy -= clamped * 4.5;
    shakeFlash = Math.min(1, shakeFlash + clamped * 0.45);

    // Gera bolhas proporcionais à pressão
    const ratio = pressure / limit;
    const nBub = Math.min(10, Math.ceil(1 + clamped * 4 + ratio * 4));
    for (let i = 0; i < nBub; i++) {
      bubbles.push({
        x: (Math.random() - 0.5) * 80,
        y: 65 - Math.random() * 110,
        r: 2 + Math.random() * (3 + ratio * 4),
        vy: 35 + Math.random() * (65 + ratio * 110),
        a: 0.45 + Math.random() * 0.5
      });
    }

    const now = performance.now();
    if (now - lastSloshSfxT > 75) {
      FizzAudio.playSlosh(clamped, Math.min(1.1, ratio), b.pitch);
      lastSloshSfxT = now;
    }
    if (navigator.vibrate && ratio > 0.55) {
      navigator.vibrate(Math.round(8 + ratio * 18));
    }

    if (shakes === 3) setCue(T().cueReady);
    else if (shakes > 6) setCue("");
    updateHud();

    // Passou do limite secreto → Hitstop 120ms + BOOM!
    if (pressure > limit) {
      triggerBoom();
    }
  }

  function startListen(isAuto = false) {
    if (state !== "play") return;
    if (isAuto) autoEarListening = true;
    else manualListening = true;
    if (listening) return;
    listening = true;
    listens++;
    $("listenBtn").classList.add("listening");
    setCue(T().cueListen);
    FizzAudio.startListen(() => pressure / limit, curBottle().pitch);
    updateHud();
  }

  function stopListen(isAuto = false) {
    if (isAuto) autoEarListening = false;
    else manualListening = false;
    if (autoEarListening || manualListening) return;
    if (!listening) return;
    listening = false;
    $("listenBtn").classList.remove("listening");
    FizzAudio.stopListen();
    setCue(pressure > 8 ? "" : T().cueShake);
  }

  // Abrir a tampa (clímax push-your-luck!)
  function openBottle() {
    if (state !== "play") return;
    stopListen();
    if (pressure < 3) {
      setCue(T().cueTooWeak);
      tiltVel += 0.2;
      return;
    }
    // Pequeno risco extra ao abrir se estiver > 96.5% (tensão real!)
    const ratio = pressure / limit;
    if (ratio > 1.0) {
      triggerBoom();
      return;
    }
    state = "won";
    capLift = 1;
    const pct = Math.min(99.9, ratio * 100);
    lastScorePct = pct;
    save.totalWins++;
    if (pct > save.bestPct) save.bestPct = pct;
    const td = todayInfo();
    if (mode === "daily") {
      const prev = save.dailyDone[td.iso] || 0;
      if (pct > prev) save.dailyDone[td.iso] = pct;
    }
    persist();

    FizzAudio.playOpenSuccess(ratio);
    if (navigator.vibrate) navigator.vibrate([25, 35, 55]);

    // Chuva dourada de bolhas ASMR
    const b = curBottle();
    const w = gameCanvas.clientWidth, h = gameCanvas.clientHeight;
    for (let i = 0; i < 65; i++) {
      const ang = -Math.PI / 2 + (Math.random() - 0.5) * 1.1;
      const spd = 160 + Math.random() * (240 + ratio * 220);
      confetti.push({
        x: w / 2, y: h * 0.34,
        vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
        r: 3 + Math.random() * 6,
        col: i % 3 === 0 ? "#fbbf24" : (i % 3 === 1 ? b.foam : b.liq1),
        life: 1.0 + Math.random() * 0.9
      });
    }

    setTimeout(() => showResult(true, pct), 480);
  }

  // Explosão com hitstop de 120ms + espuma limpável (Behavioral Residue!)
  function triggerBoom() {
    if (state !== "play") return;
    stopListen();
    state = "hitstop";
    save.totalBooms++;
    persist();
    screenShake = 22;
    if (navigator.vibrate) navigator.vibrate([90, 45, 180]);

    setTimeout(() => {
      state = "boom";
      FizzAudio.playExplosion();
      paintFoam();
      foamCanvas.classList.remove("hidden");
      setTimeout(() => showResult(false, (pressure / limit) * 100), 620);
    }, 120);
  }

  function paintFoam() {
    const w = foamCanvas.clientWidth, h = foamCanvas.clientHeight;
    const b = curBottle();
    fctx.globalCompositeOperation = "source-over";
    fctx.clearRect(0, 0, w, h);
    // Camada cremosa de espuma salpicada
    fctx.fillStyle = b.foam;
    fctx.globalAlpha = 0.88;
    fctx.fillRect(0, 0, w, h);
    fctx.globalAlpha = 1;
    for (let i = 0; i < 160; i++) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      const r = 10 + Math.random() * 44;
      fctx.beginPath();
      fctx.arc(x, y, r, 0, Math.PI * 2);
      fctx.fillStyle = i % 4 === 0 ? b.liq1 + "55" : "#ffffffcc";
      fctx.fill();
    }
  }

  function wipeFoamAt(clientX, clientY) {
    if (foamCanvas.classList.contains("hidden")) return;
    const rect = foamCanvas.getBoundingClientRect();
    const x = clientX - rect.left, y = clientY - rect.top;
    fctx.globalCompositeOperation = "destination-out";
    fctx.beginPath();
    fctx.arc(x, y, 36, 0, Math.PI * 2);
    fctx.fill();
    const now = performance.now();
    if (now - lastWipeSfxT > 70) {
      FizzAudio.playWipe();
      lastWipeSfxT = now;
    }
  }

  function showResult(won, pct) {
    const t = T();
    const b = curBottle();
    const badge = $("resBadge");
    if (won) {
      const [rk, line] = t.rank(pct);
      badge.textContent = rk;
      badge.classList.remove("boom");
      $("resPct").textContent = pct.toFixed(1) + "%";
      $("resPct").style.color = pct >= 85 ? "#fbbf24" : "#34d399";
      $("resLine").textContent = line;
      $("wipeNote").classList.add("hidden");
    } else {
      badge.textContent = mode === "party" ? t.partyLose(partyPlayer) : t.boomBadge;
      badge.classList.add("boom");
      $("resPct").textContent = "BOOM";
      $("resPct").style.color = "#f87171";
      $("resLine").textContent = t.boomLine;
      $("wipeNote").classList.remove("hidden");
    }
    $("resStats").innerHTML = `
      <span>${b.emoji} ${lang === "pt" ? b.pt : b.en}</span>
      <span>🫧 ${shakes}×</span>
      <span>${t.listens(listens)}</span>
      ${mode === "party" ? `<span>🍻 ${partyPasses} passes</span>` : `<span>#${tries}</span>`}
    `;
    $("resultOverlay").classList.remove("hidden");
    updateHud();
  }

  function copyReceipt() {
    const td = todayInfo();
    const b = curBottle();
    const tag = mode === "daily" ? `FIZZ #${String(td.num).padStart(3, "0")}` : "FIZZ";
    const line = state === "won"
      ? `${tag} ${b.emoji} ${lastScorePct.toFixed(1)}% | 👂 ${listens} | 🫧 ${shakes}× — saudalabs.github.io/fizz`
      : `${tag} 💥 BOOM! (${b.emoji} · 👂 ${listens} · 🫧 ${shakes}×) — saudalabs.github.io/fizz`;
    navigator.clipboard?.writeText(line).then(() => toast(T().copied)).catch(() => toast(line));
  }

  // --- Loop de renderização 60 FPS (garrafa estilizada + líquido dinâmico + anel acústico) ---
  let lastT = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;

    // Física de mola da garrafa
    tiltVel += (-tilt * 36 - tiltVel * 7.5) * dt;
    tilt += tiltVel * dt;
    bottleVx += (-bottleX * 50 - bottleVx * 9) * dt;
    bottleVy += (-bottleY * 50 - bottleVy * 9) * dt;
    bottleX += bottleVx * dt;
    bottleY += bottleVy * dt;
    sloshVel += (-sloshAngle * 22 - sloshVel * 4.5 + tiltVel * 0.9) * dt;
    sloshAngle += sloshVel * dt;
    shakeFlash = Math.max(0, shakeFlash - dt * 3.2);
    screenShake = Math.max(0, screenShake - dt * 55);

    const ratio = Math.min(1.15, pressure / Math.max(1, limit));
    if (listening) pulseRing = (pulseRing + dt * (1.2 + ratio * 3.6)) % 1;

    // Micro-tremor visual orgânico perto do limite (sem entregar o número!)
    let jitterX = 0, jitterY = 0;
    if (state === "play" && ratio > 0.52) {
      const mag = Math.pow((ratio - 0.52) / 0.48, 2) * (listening ? 3.2 : 6.2);
      jitterX = (Math.random() - 0.5) * mag;
      jitterY = (Math.random() - 0.5) * mag;
    }
    if (state === "hitstop" || screenShake > 0.5) {
      jitterX += (Math.random() - 0.5) * screenShake;
      jitterY += (Math.random() - 0.5) * screenShake;
    }

    const w = gameCanvas.clientWidth, h = gameCanvas.clientHeight;
    gctx.clearRect(0, 0, w, h);
    const b = curBottle();
    const cx = w / 2 + bottleX + jitterX;
    const cy = h * 0.53 + bottleY + jitterY;
    const scale = Math.min(1.18, Math.max(0.72, Math.min(w / 340, h / 430)));

    // Anel sutil de ressonância acústica no modo "Escutar" (acessibilidade visual em ambiente barulhento!)
    if (listening && state === "play") {
      const rMax = 140 * scale;
      const rad = 52 * scale + pulseRing * rMax;
      gctx.save();
      gctx.beginPath();
      gctx.arc(cx, cy, rad, 0, Math.PI * 2);
      gctx.strokeStyle = ratio > 0.8 ? `rgba(248,113,113,${(1 - pulseRing) * 0.7})`
        : (ratio > 0.5 ? `rgba(251,191,36,${(1 - pulseRing) * 0.55})` : `rgba(56,189,248,${(1 - pulseRing) * 0.45})`);
      gctx.lineWidth = 2 + ratio * 3;
      gctx.stroke();
      gctx.restore();
    }

    // Desenho da garrafa
    gctx.save();
    gctx.translate(cx, cy);
    gctx.scale(scale, scale);
    gctx.rotate(tilt + (listening ? -0.14 : 0));

    // Sombra suave abaixo
    gctx.fillStyle = "rgba(0,0,0,.35)";
    gctx.beginPath();
    gctx.ellipse(0, 142, 56, 12, 0, 0, Math.PI * 2);
    gctx.fill();

    // Silhueta da garrafa (Path reutilizável para clip do líquido!)
    function bottlePath(c) {
      c.beginPath();
      c.moveTo(-22, -130);
      c.lineTo(22, -130);
      c.lineTo(22, -88);
      c.bezierCurveTo(22, -62, 58, -50, 58, -14);
      c.lineTo(58, 108);
      c.quadraticCurveTo(58, 130, 34, 130);
      c.lineTo(-34, 130);
      c.quadraticCurveTo(-58, 130, -58, 108);
      c.lineTo(-58, -14);
      c.bezierCurveTo(-58, -50, -22, -62, -22, -88);
      c.closePath();
    }

    // Líquido e espuma dentro da garrafa (com clip!)
    gctx.save();
    bottlePath(gctx);
    gctx.clip();

    // Fundo escuro de vidro
    gctx.fillStyle = "rgba(15,23,42,.55)";
    gctx.fillRect(-70, -140, 140, 280);

    // Altura do líquido + camada de espuma cresce com pressão
    const foamThickness = 10 + ratio * 66 + shakeFlash * 18;
    const liqTop = -28 - ratio * 24;
    gctx.save();
    gctx.rotate(sloshAngle * 0.35);

    const grad = gctx.createLinearGradient(0, liqTop, 0, 135);
    grad.addColorStop(0, b.liq1);
    grad.addColorStop(1, b.liq2);
    gctx.fillStyle = grad;
    gctx.fillRect(-100, liqTop, 200, 220);

    // Camada de espuma borbulhante no topo do líquido
    gctx.fillStyle = b.foam;
    gctx.globalAlpha = 0.88;
    gctx.fillRect(-100, liqTop - foamThickness, 200, foamThickness + 6);
    gctx.globalAlpha = 1;
    gctx.restore();

    // Bolhas internas subindo
    for (let i = bubbles.length - 1; i >= 0; i--) {
      const p = bubbles[i];
      p.y -= p.vy * dt;
      p.x += Math.sin(now * 0.008 + i) * 14 * dt;
      if (p.y < -115) { bubbles.splice(i, 1); continue; }
      gctx.beginPath();
      gctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      gctx.fillStyle = `rgba(255,255,255,${p.a})`;
      gctx.fill();
    }
    // Bolhinhas passivas conforme pressão aumenta
    if (state === "play" && Math.random() < 0.15 + ratio * 0.65) {
      bubbles.push({
        x: (Math.random() - 0.5) * 90,
        y: 120,
        r: 1.5 + Math.random() * (2 + ratio * 3.5),
        vy: 30 + Math.random() * (55 + ratio * 95),
        a: 0.35 + ratio * 0.45
      });
    }
    gctx.restore();

    // Contorno e brilho do vidro
    bottlePath(gctx);
    gctx.strokeStyle = ratio > 0.82 ? "#fca5a5" : b.glass;
    gctx.lineWidth = 3.2;
    gctx.stroke();

    // Reflexo especular vertical esquerdo
    gctx.beginPath();
    gctx.moveTo(-42, -8);
    gctx.lineTo(-42, 102);
    gctx.strokeStyle = "rgba(255,255,255,.28)";
    gctx.lineWidth = 5;
    gctx.lineCap = "round";
    gctx.stroke();

    // Rótulo central minimalista
    gctx.fillStyle = "rgba(11,17,27,.72)";
    gctx.strokeStyle = "rgba(255,255,255,.18)";
    gctx.lineWidth = 1.5;
    gctx.beginPath();
    gctx.roundRect(-48, 8, 96, 62, 10);
    gctx.fill();
    gctx.stroke();
    gctx.fillStyle = "#eef3fa";
    gctx.font = "800 18px system-ui, sans-serif";
    gctx.textAlign = "center";
    gctx.fillText(b.emoji + " FIZZ", 0, 36);
    gctx.fillStyle = "#93a4bc";
    gctx.font = "600 10.5px ui-monospace, Consolas, monospace";
    gctx.fillText(listening ? "👂 LISTENING..." : (ratio > 0.72 ? "⚠ GLASS TENSE" : "SHAKE · LISTEN"), 0, 56);

    // Gotículas de suor no vidro (crescem com pressão!)
    gctx.fillStyle = "rgba(255,255,255,.35)";
    for (const d of droplets) {
      gctx.beginPath();
      gctx.arc(d.x, d.y, d.r * (0.7 + ratio * 0.6), 0, Math.PI * 2);
      gctx.fill();
    }

    // Tampa metálica (salta para cima quando vence!)
    if (state === "won") capLift = Math.min(180, capLift + dt * 520);
    gctx.save();
    gctx.translate(0, -138 - capLift);
    gctx.rotate(capLift * 0.02);
    gctx.fillStyle = b.cap;
    gctx.beginPath();
    gctx.roundRect(-26, -10, 52, 18, 5);
    gctx.fill();
    gctx.strokeStyle = "rgba(255,255,255,.45)";
    gctx.lineWidth = 1.5;
    gctx.stroke();
    gctx.restore();

    gctx.restore();

    // Partículas de vitória (chuva ASMR)
    for (let i = confetti.length - 1; i >= 0; i--) {
      const p = confetti[i];
      p.vy += 420 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) { confetti.splice(i, 1); continue; }
      gctx.globalAlpha = Math.max(0, p.life);
      gctx.fillStyle = p.col;
      gctx.beginPath();
      gctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      gctx.fill();
    }
    gctx.globalAlpha = 1;

    requestAnimationFrame(frame);
  }

  // --- Sensores reais de celular (iOS Safari + Android) ---
  function attachMotion() {
    if (motionActive) return;
    motionActive = true;
    window.addEventListener("devicemotion", (e) => {
      if (state !== "play" || listening) return;
      const a = e.acceleration || e.accelerationIncludingGravity;
      if (!a) return;
      const mag = Math.sqrt((a.x || 0) ** 2 + (a.y || 0) ** 2 + (a.z || 0) ** 2);
      const net = e.acceleration ? mag : Math.abs(mag - 9.81);
      const now = performance.now();
      if (net > 5.2 && now - lastMotionT > 55) {
        lastMotionT = now;
        applyShakeEnergy(Math.min(1.5, (net - 4.0) / 14), a.x || 0);
      }
    }, { passive: true });
  }

  function attachOrientation() {
    window.addEventListener("deviceorientation", (e) => {
      if (state !== "play" || e.beta == null || e.gamma == null) return;
      // Posição física real de encostar o celular de lado no ouvido (sem estar chacoalhando)
      const nearEar = Math.abs(e.gamma) > 52 && e.beta > 35 && e.beta < 125;
      const calm = performance.now() - lastShakeTime > 420;
      if (nearEar && calm && pressure > 2) {
        if (!autoEarListening) startListen(true);
      } else if (autoEarListening) {
        stopListen(true);
      }
    }, { passive: true });
  }

  async function handleStartClick() {
    // Regra crítica iOS Safari: chamar requestPermission() sincronamente no gesto do usuário antes de qualquer await longo!
    FizzAudio.ensure();
    if (typeof DeviceMotionEvent !== "undefined" && typeof DeviceMotionEvent.requestPermission === "function") {
      try {
        const res = await DeviceMotionEvent.requestPermission();
        if (res === "granted") attachMotion();
      } catch {}
    } else if ("ondevicemotion" in window) {
      attachMotion();
    }
    if (typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function") {
      try {
        const resO = await DeviceOrientationEvent.requestPermission();
        if (resO === "granted") attachOrientation();
      } catch {}
    } else if ("ondeviceorientation" in window) {
      attachOrientation();
    }
    started = true;
    $("startOverlay").classList.add("hidden");
    initRound(true);
  }

  // --- Eventos Pointer (Desktop click/drag-to-shake suave + toque sem abertura acidental!) ---
  let dragMoved = false;
  gameCanvas.addEventListener("pointerdown", (e) => {
    if (state !== "play") return;
    dragging = true;
    dragMoved = false;
    lastPtrX = e.clientX; lastPtrY = e.clientY; lastPtrT = performance.now();
    gameCanvas.setPointerCapture?.(e.pointerId);
  });
  gameCanvas.addEventListener("pointermove", (e) => {
    if (!dragging || state !== "play") return;
    const now = performance.now();
    const dt = Math.max(8, now - lastPtrT);
    const dx = e.clientX - lastPtrX, dy = e.clientY - lastPtrY;
    const dist = Math.hypot(dx, dy);
    const speed = dist / dt; // px/ms
    if (speed > 0.38 && dist > 10) {
      dragMoved = true;
      applyShakeEnergy(Math.min(1.35, speed * 0.45), dx);
      lastPtrX = e.clientX; lastPtrY = e.clientY; lastPtrT = now;
    }
  });
  gameCanvas.addEventListener("pointerup", () => {
    // Um clique simples na garrafa no PC também chacoalha com prazer tátil!
    if (dragging && !dragMoved && state === "play") {
      applyShakeEnergy(0.68, (Math.random() - 0.5) * 2);
    }
    dragging = false;
  });
  gameCanvas.addEventListener("pointercancel", () => { dragging = false; });

  // Botão dedicado CHACOALHAR (PC + toque com 1 mão!)
  const sBtn = $("shakeBtn");
  if (sBtn) {
    sBtn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      if (state !== "play") return;
      sBtn.classList.add("pumping");
      applyShakeEnergy(0.75, Math.random() < 0.5 ? -1 : 1);
      setTimeout(() => sBtn.classList.remove("pumping"), 110);
    });
  }

  // Limpar espuma na tela após explosão
  foamCanvas.addEventListener("pointerdown", (e) => { foamWiping = true; wipeFoamAt(e.clientX, e.clientY); });
  foamCanvas.addEventListener("pointermove", (e) => { if (foamWiping) wipeFoamAt(e.clientX, e.clientY); });
  window.addEventListener("pointerup", () => { foamWiping = false; });

  // Botões táteis
  $("startBtn").onclick = handleStartClick;
  $("retryBtn").onclick = () => initRound(false);
  $("copyBtn").onclick = copyReceipt;

  const lBtn = $("listenBtn");
  lBtn.addEventListener("pointerdown", (e) => { e.preventDefault(); startListen(); });
  lBtn.addEventListener("pointerup", stopListen);
  lBtn.addEventListener("pointerleave", stopListen);
  lBtn.addEventListener("pointercancel", stopListen);

  $("openBtn").onclick = openBottle;

  $("partyPassBtn").onclick = () => {
    if (mode !== "party" || !partyShookThisTurn || state !== "play") return;
    partyPlayer++;
    partyPasses++;
    partyShookThisTurn = false;
    setCue(`🍻 ${T().partyTurn(partyPlayer)}!`);
    updateHud();
  };

  // Teclado no PC (Espaço = chacoalhar, E = escutar, Enter = abrir, R = reiniciar)
  window.addEventListener("keydown", (e) => {
    if (!started) {
      if (e.code === "Space" || e.code === "Enter") { e.preventDefault(); handleStartClick(); }
      return;
    }
    if (e.code === "Space" && state === "play") {
      e.preventDefault();
      applyShakeEnergy(0.72, Math.random() - 0.5);
    } else if ((e.key === "e" || e.key === "E") && !e.repeat && state === "play") {
      startListen();
    } else if (e.code === "Enter") {
      if (state === "play") openBottle();
      else if (state === "won" || state === "boom") initRound(false);
    } else if ((e.key === "r" || e.key === "R") && (state === "won" || state === "boom")) {
      initRound(false);
    }
  });
  window.addEventListener("keyup", (e) => {
    if (e.key === "e" || e.key === "E") stopListen();
  });

  // Seletor de modo (tela inicial + topbar)
  document.querySelectorAll("[data-pick]").forEach(b => {
    b.onclick = () => {
      mode = b.dataset.pick;
      document.querySelectorAll("[data-pick]").forEach(x => x.classList.toggle("active", x === b));
      updateHud();
    };
  });
  $("modeBtn").onclick = () => {
    const order = ["daily", "endless", "party"];
    mode = order[(order.indexOf(mode) + 1) % order.length];
    document.querySelectorAll("[data-pick]").forEach(x => x.classList.toggle("active", x.dataset.pick === mode));
    if (started) initRound(true); else updateHud();
  };

  // Modal de garrafas
  function renderBottleModal() {
    $("bottleList").innerHTML = BOTTLES.map((b, i) => `
      <button type="button" class="b-opt ${i === bottleIdx ? "sel" : ""}" data-bi="${i}">
        <div><strong>${b.emoji} ${lang === "pt" ? b.pt : b.en}</strong><small>${lang === "pt" ? b.descPt : b.descEn}</small></div>
        <span style="width:18px;height:18px;border-radius:99px;background:${b.liq1};border:2px solid ${b.foam};flex-shrink:0"></span>
      </button>
    `).join("");
    $("bottleList").querySelectorAll("[data-bi]").forEach(btn => {
      btn.onclick = () => {
        bottleIdx = Number(btn.dataset.bi);
        if (mode === "daily") mode = "endless";
        $("bottleModal").classList.add("hidden");
        if (started) initRound(true); else updateHud();
      };
    });
  }
  $("bottleBtn").onclick = () => { renderBottleModal(); $("bottleModal").classList.remove("hidden"); };
  $("closeModal").onclick = () => $("bottleModal").classList.add("hidden");

  $("soundBtn").onclick = () => {
    FizzAudio.setMuted(!FizzAudio.isMuted());
    $("soundBtn").textContent = FizzAudio.isMuted() ? "🔇" : "🔊";
  };
  $("langBtn").onclick = () => {
    lang = lang === "pt" ? "en" : "pt";
    applyLang();
  };

  resize();
  applyLang();
  requestAnimationFrame(frame);
})();
