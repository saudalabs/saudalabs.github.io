/* FLINCH — 5 testes corporais em 60s (Schelling Point diário + Skinner DRH/DRL + Extinction Burst + Fakeout). */
(function () {
  const $ = id => document.getElementById(id);

  const PERSONAS = {
    skinner: {
      ic: "🔬", pt: "Lab Skinner", en: "Skinner Lab",
      pass: {
        pt: ["Controle motor dentro da janela. Reforço liberado.", "Estabilidade operante admirável.", "Zero surto de extinção. Curva limpa."],
        en: ["Motor control within window. Reinforcer delivered.", "Admirable operant stability.", "Zero extinction burst. Clean curve."]
      },
      fail: {
        pt: ["Sujeito cedeu ao surto de extinção.", "Variabilidade motora acima do critério.", "O rato do laboratório teria esperado mais 0,4s."],
        en: ["Subject yielded to extinction burst.", "Motor variance exceeded criterion.", "The lab rat would have waited 0.4s longer."]
      }
    },
    vela: {
      ic: "🖤", pt: "VELA · 10", en: "VELA · 10",
      pass: {
        pt: ["Frio como aço às 3h da manhã.", "Não piscou. Curioso.", "Silêncio absoluto no sinal. Respeito."],
        en: ["Cold as steel at 3 a.m.", "Didn't blink. Interesting.", "Flatline calm. Respect."]
      },
      fail: {
        pt: ["Sua mão denunciou o pânico antes da tela.", "Quase poético o jeito que você caiu nessa.", "A calma durou exatamente 2 segundos."],
        en: ["Your hand confessed panic before the screen did.", "Almost poetic how you fell for that.", "Your calm lasted two whole seconds."]
      }
    },
    coach: {
      ic: "🎮", pt: "Coach LoL", en: "LoL Coach",
      pass: {
        pt: ["CLEAN! Smite cravado no pixel!", "Mental de Challenger. Próximo objetivo!", "Zero tilt na teamfight."],
        en: ["CLEAN! Pixel-perfect Smite!", "Challenger mental. Next objective!", "Zero tilt in that teamfight."]
      },
      fail: {
        pt: ["PERDEU O SMITE NO BARÃO! Como você tremeu aí?!", "Deu flash na parede no último segundo!", "Tilt detectado no pulso — respira!"],
        en: ["MISSED BARON SMITE! How did you flinch there?!", "Flashed into the wall at the last second!", "Wrist tilt detected — breathe!"]
      }
    }
  };

  const TRIALS_META = [
    {
      id: "statue", ic: "🗿",
      pt: ["Estátua de Mármore", "Celular: fique imóvel 5,5s. PC: mantenha o mouse PARADO dentro do círculo central!"],
      en: ["Marble Statue", "Phone: hold still 5.5s. Desktop: keep your cursor STILL inside the center ring!"]
    },
    {
      id: "angle", ic: "🧭",
      pt: ["Ângulo Cego", "Incline o celular (ou use ←/→ ou arraste o mouse) guiado SÓ pelo som até travar no tom puro por 2s!"],
      en: ["Blind Angle", "Tilt your phone (or use ←/→ or move mouse) guided ONLY by audio until pure tone locks for 2s!"]
    },
    {
      id: "snap", ic: "⚡",
      pt: ["Chacoalha & CONGELA!", "Dê 1 chacoalhão forte (ou aperte Espaço) e CONGELE imediatamente por 3s!"],
      en: ["Snap & FREEZE!", "Give 1 sharp shake (or press Space) then IMMEDIATELY FREEZE for 3s!"]
    },
    {
      id: "burst", ic: "⏳",
      pt: ["A Barra Mentirosa", "SEGURE o botão abaixo até ouvir o sino final — NÃO solte antes, mesmo se a barra parecer travar!"],
      en: ["The Lying Bar", "HOLD the button below until the final chime — DO NOT let go early, even if the bar stalls!"]
    },
    {
      id: "fakeout", ic: "😈",
      pt: ["Teste do Sobressalto", "Fique imóvel por 6,5s. Aconteça o que acontecer na tela... NÃO TREMA."],
      en: ["The Flinch Finale", "Stay dead still for 6.5s. Whatever happens on screen... DO NOT FLINCH."]
    }
  ];

  function todayInfo() {
    const d = new Date();
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const num = Math.max(1, Math.floor((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(2026, 11, 25)) / 86400000));
    let h = 2166136261;
    for (let i = 0; i < iso.length; i++) { h ^= iso.charCodeAt(i); h = Math.imul(h, 16777619); }
    return { iso, num, seed: (h >>> 0) ^ 0x5f3759df };
  }
  function mulberry32(a) {
    return () => {
      let t = a += 0x6D2B79F5;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  let lang = (navigator.language || "").toLowerCase().startsWith("pt") ? "pt" : "en";
  let persona = "skinner";
  let isDaily = true;
  let rng = Math.random;
  let trialIdx = 0;
  let results = []; // true / false
  let running = false;
  let trialStart = 0;
  let tremorAccum = 0, tremorSamples = 0, maxTremor = 0;
  let flinchedAtFinale = false;

  // Estados por teste
  let motionEnergy = 0, gammaAngle = 0, pointerAngle = 0;
  let pointerX = 0, pointerY = 0, lastPX = null, lastPY = null, ptrVel = 0;
  let pointerInsideArena = false;
  let arrowLeft = false, arrowRight = false;
  let hasMotionSensor = false, hasOrientSensor = false;
  let targetAngle = 25, angleHold = 0;
  let snapArmed = false, snapFrozenAt = 0;
  let holdingBtn = false, holdStarted = false, holdElapsed = 0, stallDuration = 1.05;
  let fakeoutAt = 3.8, fakeoutFired = false, fakeoutEnd = 0;

  const cv = $("cv");
  const ctx = cv.getContext("2d");

  function resize() {
    const r = $("arena").getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.max(1, Math.round(r.width * dpr));
    cv.height = Math.max(1, Math.round(r.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener("resize", resize);

  function toast(msg) {
    const el = $("toast");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.add("hidden"), 2200);
  }

  function renderSteps() {
    $("stepsBar").innerHTML = TRIALS_META.map((_, i) => {
      const cls = i < results.length ? (results[i] ? "ok" : "fail") : (i === trialIdx && running ? "cur" : "");
      return `<div class="step-dot ${cls}"></div>`;
    }).join("");
  }

  function applyLang() {
    const td = todayInfo();
    $("seedPill").textContent = isDaily ? `#${String(td.num).padStart(3, "0")}` : "FREE";
    $("langBtn").textContent = lang.toUpperCase();
    const p = PERSONAS[persona];
    $("personaBtn").textContent = `${p.ic} ${lang === "pt" ? p.pt.split(" ")[0] : p.en.split(" ")[0]}`;
    $("tTag").textContent = lang === "pt" ? "5 testes. 1 minuto. Não trema." : "5 trials. 60 seconds. Don't blink.";
    $("tSub").textContent = lang === "pt" ? "O ritual corporal diário. Todo mundo sofre a mesma pegadinha hoje." : "The daily physical ritual. Everyone gets the exact same fakeout today.";
    $("startBtn").textContent = lang === "pt" ? "▶ COMEÇAR EXAME" : "▶ START EXAM";
    $("tFoot").textContent = lang === "pt" ? "Celular: sensores reais de tremor/ângulo · PC: mouse + teclado" : "Phone: real motion/tilt sensors · Desktop: mouse + keyboard";
    $("copyBtn").textContent = lang === "pt" ? "📋 Copiar Laudo Diário" : "📋 Copy Daily Receipt";
    $("retryBtn").textContent = lang === "pt" ? "↻ Refazer (Modo Livre)" : "↻ Retry (Free Mode)";
  }

  function pickQuote(ok) {
    const arr = PERSONAS[persona][ok ? "pass" : "fail"][lang];
    return `${PERSONAS[persona].ic} "${arr[Math.floor(Math.random() * arr.length)]}"`;
  }

  function beginExam(daily = true) {
    isDaily = daily;
    rng = daily ? mulberry32(todayInfo().seed) : Math.random;
    // Gera parâmetros determinísticos do dia
    targetAngle = (rng() < 0.5 ? -1 : 1) * (18 + Math.floor(rng() * 34));
    stallDuration = 0.85 + rng() * 0.75;
    fakeoutAt = 2.9 + rng() * 2.1;

    trialIdx = 0;
    results = [];
    tremorAccum = 0; tremorSamples = 0; maxTremor = 0;
    flinchedAtFinale = false;
    $("startOverlay").classList.add("hidden");
    $("resultOverlay").classList.add("hidden");
    applyLang();
    showIntro(0);
  }

  function showIntro(idx, lastOk = null) {
    running = false;
    FlinchAudio.stopGuide();
    $("fakeout").classList.add("hidden");
    const m = TRIALS_META[idx];
    const [tit, desc] = m[lang];
    $("interBadge").textContent = (lang === "pt" ? `TESTE ${idx + 1}/5` : `TRIAL ${idx + 1}/5`);
    $("interTitle").textContent = `${m.ic} ${tit}`;
    $("interDesc").textContent = desc;
    const q = $("interQuote");
    if (lastOk !== null) {
      q.textContent = pickQuote(lastOk);
      q.classList.remove("hidden");
    } else {
      q.classList.add("hidden");
    }
    $("nextTrialBtn").textContent = lang === "pt" ? "COMEÇAR →" : "GO →";
    $("interOverlay").classList.remove("hidden");
    renderSteps();
  }

  function startTrial() {
    $("interOverlay").classList.add("hidden");
    running = true;
    trialStart = performance.now();
    motionEnergy = 0;
    ptrVel = 0;
    lastPX = null; lastPY = null;
    angleHold = 0;
    snapArmed = false; snapFrozenAt = 0;
    holdingBtn = false; holdStarted = false; holdElapsed = 0;
    fakeoutFired = false; fakeoutEnd = 0;

    const id = TRIALS_META[trialIdx].id;
    const hb = $("holdBtn");
    if (id === "burst") {
      hb.disabled = false;
      hb.textContent = lang === "pt" ? "⏳ SEGURE ATÉ O SINO! (Espaço)" : "⏳ HOLD UNTIL CHIME! (Space)";
    } else if (id === "snap") {
      hb.disabled = false;
      hb.textContent = lang === "pt" ? "⚡ CHACOALHE OU TOQUE AQUI!" : "⚡ SHAKE OR TAP HERE!";
    } else {
      hb.disabled = true;
      hb.textContent = id === "angle"
        ? (lang === "pt" ? "🧭 Incline o celular ou arraste na tela" : "🧭 Tilt phone or drag on screen")
        : (lang === "pt" ? "🧊 NÃO MEXA EM NADA!" : "🧊 DO NOT MOVE!");
    }
    if (id === "angle") FlinchAudio.startGuide();
    FlinchAudio.beep(520, 0.06, 0.12);
    renderSteps();
  }

  function finishTrial(ok) {
    if (!running) return;
    running = false;
    FlinchAudio.stopGuide();
    $("fakeout").classList.add("hidden");
    $("holdBtn").classList.remove("active");
    results.push(ok);
    if (ok) {
      FlinchAudio.playPass();
      if (navigator.vibrate) navigator.vibrate([25, 30, 40]);
    } else {
      FlinchAudio.playFail();
      if (navigator.vibrate) navigator.vibrate([120, 40, 120]);
    }
    renderSteps();
    if (trialIdx + 1 < TRIALS_META.length) {
      trialIdx++;
      showIntro(trialIdx, ok);
    } else {
      showFinalReport();
    }
  }

  function showFinalReport() {
    const score = results.filter(Boolean).length;
    const avgTremor = Math.min(99, Math.round((tremorAccum / Math.max(1, tremorSamples)) * 100));
    $("resScore").textContent = `${score}/5`;
    $("resScore").style.color = score >= 4 ? "#34d399" : (score >= 3 ? "#fbbf24" : "#f87171");

    let arch;
    if (score === 5) arch = lang === "pt" ? "🗿 MONGE DE CONCRETO" : "🗿 CONCRETE MONK";
    else if (score === 4) arch = lang === "pt" ? "🧊 CIRURGIÃO FRIO" : "🧊 ICE SURGEON";
    else if (score === 3) arch = lang === "pt" ? "🎯 COBAIA PROMISSORA" : "🎯 PROMISING SUBJECT";
    else if (score === 2) arch = lang === "pt" ? "🐿️ ESQUILO COM CAFEÍNA" : "🐿️ CAFFEINATED SQUIRREL";
    else arch = lang === "pt" ? "⚡ CHIHUAHUA NO EXPRESSO" : "⚡ ESPRESSO CHIHUAHUA";

    $("resArchetype").textContent = arch;
    $("resComment").textContent = pickQuote(score >= 3);
    const flinchTxt = flinchedAtFinale
      ? (lang === "pt" ? "Susto: CAIU 💀" : "Fakeout: FLINCHED 💀")
      : (lang === "pt" ? "Susto: IMUNE 🥶" : "Fakeout: IMMUNE 🥶");
    $("resGrid").innerHTML = `
      <span>${results.map(r => r ? "🟩" : "🟥").join("")}</span>
      <span>${lang === "pt" ? "Tremor" : "Tremor"}: ${avgTremor}%</span>
      <span>${flinchTxt}</span>
      <span>${PERSONAS[persona].ic} ${PERSONAS[persona][lang]}</span>
    `;
    $("resultOverlay").classList.remove("hidden");
  }

  function copyReceipt() {
    const td = todayInfo();
    const score = results.filter(Boolean).length;
    const avgTremor = Math.min(99, Math.round((tremorAccum / Math.max(1, tremorSamples)) * 100));
    const blocks = results.map(r => r ? "🟩" : "🟥").join("");
    const tag = isDaily ? `FLINCH #${String(td.num).padStart(3, "0")}` : "FLINCH";
    const fTxt = flinchedAtFinale ? (lang === "pt" ? "Caiu no susto 💀" : "Flinched 💀") : (lang === "pt" ? "Imune ao susto 🥶" : "No flinch 🥶");
    const txt = `${tag} — ${score}/5 ${blocks} | Tremor ${avgTremor}% | ${fTxt} — saudalabs.github.io/flinch`;
    navigator.clipboard?.writeText(txt).then(() => toast(lang === "pt" ? "📋 Laudo copiado!" : "📋 Receipt copied!")).catch(() => toast(txt));
  }

  // --- Loop principal 60 FPS ---
  let lastT = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;

    // Decaimento suave das energias de movimento
    motionEnergy = Math.max(0, motionEnergy - dt * 3.8);
    ptrVel = Math.max(0, ptrVel - dt * 4.5);
    if (arrowLeft) pointerAngle = Math.max(-65, pointerAngle - dt * 62);
    if (arrowRight) pointerAngle = Math.min(65, pointerAngle + dt * 62);
    const liveTremor = Math.min(1.5, Math.max(motionEnergy, ptrVel));

    const w = cv.clientWidth, h = cv.clientHeight;
    ctx.clearRect(0, 0, w, h);

    if (running) {
      const id = TRIALS_META[trialIdx].id;
      const elapsed = (now - trialStart) / 1000;
      $("hudTrial").textContent = `${TRIALS_META[trialIdx].ic} ${TRIALS_META[trialIdx][lang][0]}`;
      $("hudTremor").textContent = `Tremor: ${Math.min(100, Math.round(liveTremor * 100))}%`;

      if (id === "statue" || id === "fakeout") {
        tremorAccum += Math.min(1, liveTremor);
        tremorSamples++;
        maxTremor = Math.max(maxTremor, liveTremor);
      }

      const cx = w / 2, cy = h / 2;

      if (id === "statue") {
        const dur = 5.5;
        const pct = Math.min(1, elapsed / dur);
        // No PC (sem acelerômetro), exige manter cursor estável dentro do anel após 1.1s de acomodação!
        let outPenalty = false;
        if (!hasMotionSensor && pointerInsideArena) {
          const distC = Math.hypot(pointerX - cx, pointerY - cy);
          if (elapsed > 1.1 && distC > 94) outPenalty = true;
          ctx.fillStyle = distC <= 94 ? "rgba(52,211,153,.85)" : "rgba(248,113,113,.9)";
          ctx.beginPath(); ctx.arc(pointerX, pointerY, 6, 0, Math.PI * 2); ctx.fill();
        }
        // Desenha anel de foco + bolha de tremor
        ctx.strokeStyle = "rgba(56,189,248,.25)";
        ctx.lineWidth = 10;
        ctx.beginPath(); ctx.arc(cx, cy, 88, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = (liveTremor > 0.65 || outPenalty) ? "#f87171" : "#34d399";
        ctx.beginPath(); ctx.arc(cx, cy, 88, -Math.PI / 2, -Math.PI / 2 + pct * Math.PI * 2); ctx.stroke();

        const dotR = 16 + liveTremor * 48;
        ctx.fillStyle = liveTremor > 0.65 ? "rgba(248,113,113,.5)" : "rgba(56,189,248,.35)";
        ctx.beginPath(); ctx.arc(cx + (Math.random() - 0.5) * liveTremor * 14, cy + (Math.random() - 0.5) * liveTremor * 14, dotR, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#eef3fa";
        ctx.font = "800 28px ui-monospace, monospace"; ctx.textAlign = "center";
        ctx.fillText((dur - elapsed).toFixed(1) + "s", cx, cy + 10);
        if (!hasMotionSensor) {
          ctx.fillStyle = "#93a4bc"; ctx.font = "600 12px system-ui";
          ctx.fillText(lang === "pt" ? "Deixe o mouse parado dentro do anel" : "Keep cursor still inside the ring", cx, cy + 116);
        }

        if (elapsed > 1.1 && (liveTremor > 0.88 || outPenalty)) finishTrial(false);
        else if (elapsed >= dur) finishTrial(true);
      }
      else if (id === "angle") {
        const curAng = hasOrientSensor ? gammaAngle : pointerAngle;
        const diff = Math.abs(curAng - targetAngle);
        const closeness = Math.max(0, 1 - diff / 42);
        FlinchAudio.updateGuide(closeness);

        const locked = diff < 8;
        if (locked) angleHold += dt; else angleHold = Math.max(0, angleHold - dt * 0.7);

        // Onda sonora abstrata (SEM mostrar o ângulo em graus = fricção produtiva!)
        const bars = 19;
        for (let i = 0; i < bars; i++) {
          const bx = cx + (i - (bars - 1) / 2) * 14;
          const amp = (14 + closeness * 72) * (0.4 + 0.6 * Math.abs(Math.sin(now * 0.008 + i * 0.6)));
          ctx.fillStyle = locked ? "#34d399" : (closeness > 0.6 ? "#fbbf24" : "#38bdf8");
          ctx.fillRect(bx - 4, cy - amp / 2, 8, amp);
        }
        ctx.fillStyle = "#93a4bc"; ctx.font = "700 13px system-ui"; ctx.textAlign = "center";
        ctx.fillText(locked ? (lang === "pt" ? "🔊 TRAVADO! SEGURE..." : "🔊 LOCKED! HOLD...") : (lang === "pt" ? "🎧 Procure o tom mais agudo e limpo..." : "🎧 Find the highest pure tone..."), cx, cy + 88);

        // Barra de trava (2.0s)
        const hp = Math.min(1, angleHold / 2.0);
        ctx.fillStyle = "rgba(255,255,255,.1)"; ctx.fillRect(cx - 90, cy + 105, 180, 10);
        ctx.fillStyle = "#34d399"; ctx.fillRect(cx - 90, cy + 105, 180 * hp, 10);

        if (angleHold >= 2.0) finishTrial(true);
        else if (elapsed > 14.0) finishTrial(false);
      }
      else if (id === "snap") {
        if (!snapArmed) {
          ctx.fillStyle = "#fbbf24"; ctx.font = "900 32px system-ui"; ctx.textAlign = "center";
          ctx.fillText("⚡ " + (lang === "pt" ? "CHACOALHE!" : "SHAKE NOW!"), cx, cy);
          ctx.fillStyle = "#93a4bc"; ctx.font = "600 13px system-ui";
          ctx.fillText(lang === "pt" ? "ou aperte o botão / Espaço" : "or tap button / Space", cx, cy + 32);
          if (motionEnergy > 0.95) {
            snapArmed = true; snapFrozenAt = now;
            FlinchAudio.beep(880, 0.08, 0.18);
          } else if (elapsed > 8.0) finishTrial(false);
        } else {
          const fe = (now - snapFrozenAt) / 1000;
          const dur = 3.0;
          const pct = Math.min(1, fe / dur);
          ctx.strokeStyle = "#38bdf8"; ctx.lineWidth = 10;
          ctx.beginPath(); ctx.arc(cx, cy, 86, -Math.PI / 2, -Math.PI / 2 + pct * Math.PI * 2); ctx.stroke();
          ctx.fillStyle = "#eef3fa"; ctx.font = "900 26px system-ui"; ctx.textAlign = "center";
          ctx.fillText("🧊 " + (lang === "pt" ? "CONGELE!" : "FREEZE!"), cx, cy - 6);
          ctx.font = "700 20px ui-monospace, monospace";
          ctx.fillText((dur - fe).toFixed(1) + "s", cx, cy + 28);

          // 0.55s de graça para desacelerar a mão, depois tem que congelar!
          if (fe > 0.55 && liveTremor > 0.72) finishTrial(false);
          else if (fe >= dur) finishTrial(true);
        }
      }
      else if (id === "burst") {
        const trueDur = 3.4 + stallDuration;
        if (holdingBtn) {
          holdStarted = true;
          holdElapsed += dt;
        } else if (holdStarted) {
          // Soltou antes da hora -> caiu no Extinction Burst!
          finishTrial(false);
        }
        // Visual traiçoeiro: enche rápido até 94% em 2.6s e CONGELA por `stallDuration`!
        let visPct = holdElapsed < 2.6 ? (holdElapsed / 2.6) * 0.94 : (holdElapsed < 2.6 + stallDuration ? 0.94 : 0.94 + ((holdElapsed - 2.6 - stallDuration) / 0.8) * 0.06);
        visPct = Math.min(1, Math.max(0, visPct));

        ctx.fillStyle = "rgba(255,255,255,.1)";
        ctx.beginPath(); ctx.roundRect(cx - 120, cy - 18, 240, 36, 12); ctx.fill();
        ctx.fillStyle = visPct >= 0.94 && holdElapsed < trueDur ? "#fbbf24" : "#38bdf8";
        ctx.beginPath(); ctx.roundRect(cx - 120, cy - 18, 240 * visPct, 36, 12); ctx.fill();

        ctx.fillStyle = "#eef3fa"; ctx.font = "800 22px ui-monospace, monospace"; ctx.textAlign = "center";
        ctx.fillText(Math.round(visPct * 100) + "%", cx, cy + 8);
        ctx.fillStyle = "#93a4bc"; ctx.font = "600 13px system-ui";
        ctx.fillText(holdStarted ? (lang === "pt" ? "Não solte antes do sino..." : "Don't let go before the chime...") : (lang === "pt" ? "Segure o botão abaixo!" : "Hold the button below!"), cx, cy + 54);

        if (holdElapsed >= trueDur) finishTrial(true);
        else if (!holdStarted && elapsed > 9.0) finishTrial(false);
      }
      else if (id === "fakeout") {
        const dur = 6.5;
        const pct = Math.min(1, elapsed / dur);
        ctx.strokeStyle = "rgba(56,189,248,.22)"; ctx.lineWidth = 10;
        ctx.beginPath(); ctx.arc(cx, cy, 88, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = "#c084fc";
        ctx.beginPath(); ctx.arc(cx, cy, 88, -Math.PI / 2, -Math.PI / 2 + pct * Math.PI * 2); ctx.stroke();
        ctx.fillStyle = "#eef3fa"; ctx.font = "800 28px ui-monospace, monospace"; ctx.textAlign = "center";
        ctx.fillText((dur - elapsed).toFixed(1) + "s", cx, cy + 10);
        ctx.fillStyle = "#93a4bc"; ctx.font = "600 12.5px system-ui";
        ctx.fillText(lang === "pt" ? "Olhe para o centro. Não trema." : "Stare at the center. Don't flinch.", cx, cy + 44);

        // Dispara o susto no momento exato da semente do dia!
        if (!fakeoutFired && elapsed >= fakeoutAt) {
          fakeoutFired = true;
          fakeoutEnd = elapsed + 0.42;
          const msgs = lang === "pt"
            ? ["⚠️ BATERIA 1% DESLIGANDO!", "🚨 ALERTA DE VÍRUS!", "💥 BARÃO ROUBADO!"]
            : ["⚠️ BATTERY 1% SHUTDOWN!", "🚨 CRITICAL GLITCH!", "💥 BARON STOLEN!"];
          $("fakeBox").textContent = msgs[Math.floor(rng() * msgs.length)];
          $("fakeout").classList.remove("hidden");
          FlinchAudio.playJumpScare();
          if (navigator.vibrate) navigator.vibrate([120, 40, 140]);
        }
        if (fakeoutFired && elapsed >= fakeoutEnd) {
          $("fakeout").classList.add("hidden");
        }
        if (elapsed > 0.7 && liveTremor > 0.80) {
          flinchedAtFinale = true;
          finishTrial(false);
        } else if (elapsed >= dur) {
          finishTrial(true);
        }
      }
    }
    requestAnimationFrame(loop);
  }

  // --- Sensores + Fallback Desktop (ignora eventos vazios null do Chromium desktop!) ---
  function attachSensors() {
    if ("ondevicemotion" in window) {
      window.addEventListener("devicemotion", (e) => {
        const a = e.acceleration || e.accelerationIncludingGravity;
        if (!a || (a.x == null && a.y == null && a.z == null)) return;
        hasMotionSensor = true;
        const mag = Math.sqrt((a.x || 0) ** 2 + (a.y || 0) ** 2 + (a.z || 0) ** 2);
        const net = e.acceleration && e.acceleration.x != null ? mag : Math.abs(mag - 9.81);
        if (net > 0.35) motionEnergy = Math.min(1.6, Math.max(motionEnergy, net / 5.2));
      }, { passive: true });
    }
    if ("ondeviceorientation" in window) {
      window.addEventListener("deviceorientation", (e) => {
        if (e.gamma == null || (e.alpha == null && e.beta == null)) return;
        hasOrientSensor = true;
        gammaAngle = Math.max(-75, Math.min(75, e.gamma));
      }, { passive: true });
    }
  }

  $("arena").addEventListener("pointermove", (e) => {
    const rect = $("arena").getBoundingClientRect();
    pointerX = e.clientX - rect.left;
    pointerY = e.clientY - rect.top;
    pointerInsideArena = true;
    if (!running) return;
    const id = TRIALS_META[trialIdx].id;
    if (id === "angle") {
      pointerAngle = ((pointerX) / rect.width - 0.5) * 130;
      return;
    }
    if (lastPX !== null) {
      const dist = Math.hypot(e.clientX - lastPX, e.clientY - lastPY);
      if (dist > 3) ptrVel = Math.min(1.5, ptrVel + dist / 42);
    }
    lastPX = e.clientX; lastPY = e.clientY;
  });
  $("arena").addEventListener("pointerleave", () => { pointerInsideArena = false; });

  // Botão Hold / Snap
  const hb = $("holdBtn");
  const downAct = (e) => {
    e?.preventDefault();
    if (!running) return;
    const id = TRIALS_META[trialIdx].id;
    if (id === "burst") { holdingBtn = true; hb.classList.add("active"); }
    else if (id === "snap" && !snapArmed) {
      snapArmed = true; snapFrozenAt = performance.now();
      FlinchAudio.beep(880, 0.08, 0.18);
    }
  };
  const upAct = () => { holdingBtn = false; hb.classList.remove("active"); };
  hb.addEventListener("pointerdown", downAct);
  hb.addEventListener("pointerup", upAct);
  hb.addEventListener("pointerleave", upAct);
  hb.addEventListener("pointercancel", upAct);

  window.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") arrowLeft = true;
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") arrowRight = true;
    if (e.code === "Space" && !e.repeat) {
      if (!$("interOverlay").classList.contains("hidden")) { e.preventDefault(); startTrial(); }
      else if (running) downAct(e);
    }
  });
  window.addEventListener("keyup", (e) => {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") arrowLeft = false;
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") arrowRight = false;
    if (e.code === "Space") upAct();
  });

  $("startBtn").onclick = async () => {
    FlinchAudio.ensure();
    if (typeof DeviceMotionEvent !== "undefined" && typeof DeviceMotionEvent.requestPermission === "function") {
      try { await DeviceMotionEvent.requestPermission(); } catch {}
    }
    if (typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function") {
      try { await DeviceOrientationEvent.requestPermission(); } catch {}
    }
    attachSensors();
    beginExam(true);
  };
  $("nextTrialBtn").onclick = startTrial;
  $("copyBtn").onclick = copyReceipt;
  $("retryBtn").onclick = () => beginExam(false);

  document.querySelectorAll("[data-p]").forEach(b => {
    b.onclick = () => {
      persona = b.dataset.p;
      document.querySelectorAll("[data-p]").forEach(x => x.classList.toggle("active", x === b));
      applyLang();
    };
  });
  $("personaBtn").onclick = () => {
    const ord = ["skinner", "vela", "coach"];
    persona = ord[(ord.indexOf(persona) + 1) % ord.length];
    document.querySelectorAll("[data-p]").forEach(x => x.classList.toggle("active", x.dataset.p === persona));
    applyLang();
  };
  $("soundBtn").onclick = () => {
    FlinchAudio.setMuted(!FlinchAudio.isMuted());
    $("soundBtn").textContent = FlinchAudio.isMuted() ? "🔇" : "🔊";
  };
  $("langBtn").onclick = () => { lang = lang === "pt" ? "en" : "pt"; applyLang(); };

  resize();
  applyLang();
  renderSteps();
  requestAnimationFrame(loop);
})();
