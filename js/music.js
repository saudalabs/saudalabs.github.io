/*!
 * SaudaLabs — the 30-second soundtrack
 *
 * 144 BPM × 72 beats = exactly 30 seconds. Three acts of 10 seconds each.
 * That is not a coincidence, that is the only reason this file is proud of itself.
 * (On a 144 Hz monitor every beat also lasts exactly 60 frames. We checked. Twice.)
 *
 *   Act 1  bars  0–5    a lute walks into a nightclub
 *   Act 2  bars  6–11   everything freezes, then goes quiet
 *   Act 3  bars 12–17   the robots remember the lute's tune and play it louder
 *
 * play(step, when) is a pure function of the step: no hidden state, so the game
 * can ask for any 16th note at any moment and always get the same music.
 */
window.SaudaMusic = (() => {
  'use strict';

  const A = window.SaudaAudio;
  const blip = o => A.blip({ out: A.lane('music'), ...o });
  const hiss = o => A.hiss({ out: A.lane('music'), ...o });
  const BPM = 144;
  const BEATS = 72;
  const BARS = 6; // per act
  const hz = midi => 440 * 2 ** ((midi - 69) / 12);

  const CHORDS = {
    Dm: [50, 53, 57], C: [48, 52, 55], G: [43, 47, 50], Bb: [46, 50, 53],
    Gm: [43, 46, 50], A: [45, 49, 52], D: [50, 54, 57]
  };
  // One chord per bar, one line per act.
  const SONG = [
    'Dm', 'Dm', 'C', 'C', 'G', 'Dm',
    'Dm', 'Dm', 'Bb', 'Gm', 'A', 'A',
    'Bb', 'Bb', 'C', 'C', 'Dm', 'D'
  ];

  // One tune in 8th notes (0 = rest). D dorian: the official scale of taverns.
  const TUNE = [
    [74, 0, 76, 77, 79, 0, 81, 0], [81, 0, 79, 77, 76, 0, 74, 0],
    [72, 0, 74, 76, 79, 0, 76, 0], [76, 74, 72, 74, 76, 0, 0, 0],
    [79, 0, 81, 83, 81, 0, 79, 0], [74, 0, 0, 74, 74, 0, 74, 0]
  ];
  const ENCORE = [...TUNE.slice(0, 4), [77, 0, 76, 74, 76, 0, 72, 0]];
  const STABS = [1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0];

  let duck = null; // bass and chords step aside for the kick, like polite people in a lift

  function ducked() {
    if (!duck) {
      duck = A.context().createGain();
      duck.connect(A.lane('music'));
    }
    return duck;
  }

  function kick(t, g = 0.85) {
    blip({ f: [150, [45, 0.11]], g, d: 0.2, t });
    const gain = ducked().gain;
    gain.setValueAtTime(0.3, t);
    gain.linearRampToValueAtTime(1, t + 0.2);
  }
  const snare = (t, g = 0.4) => { hiss({ f: [1800], q: 0.8, g, d: 0.15, t }); blip({ type: 'triangle', f: [210, [150, 0.08]], g: g * 0.5, d: 0.1, t }); };
  const hat = (t, g = 0.12, d = 0.045) => hiss({ type: 'highpass', f: [7000], g, d, t });
  const bass = (t, midi, g = 0.26, d = 0.16) => blip({ type: 'sawtooth', f: [hz(midi - 12)], g, d, t, out: ducked() });
  const lute = (t, midi, g = 0.2) => { blip({ type: 'triangle', f: [hz(midi)], g, d: 0.34, t }); blip({ type: 'sawtooth', f: [hz(midi) * 1.003], g: g * 0.22, d: 0.12, t }); };
  const bell = (t, midi, g = 0.09) => { blip({ f: [hz(midi)], g, d: 0.5, t }); blip({ f: [hz(midi) * 2.76], g: g * 0.4, d: 0.18, t }); };
  const chord = (t, notes, type, g, d, attack = 0) => notes.forEach((m, i) => blip({ type, f: [hz(m + 12) * (1 + (i - 1) * 0.002)], g, d, t, attack, out: ducked() }));

  function actOne(bar, s, t, notes) {
    if (s % 4 === 0) kick(t);
    if (s % 4 === 2) hat(t, 0.14);
    if (bar >= 2 && (s === 4 || s === 12)) snare(t, 0.3);
    if (bar === 5 && s >= 12) snare(t, 0.2 + (s - 12) * 0.06);
    if (s === 0) chord(t, [notes[0], notes[0] + 7], 'sawtooth', 0.05, 1.6, 0.3); // hurdy-gurdy drone
    if (s % 4 === 2) bass(t, notes[0]);
    if (s % 2 === 0) {
      lute(t, notes[[0, 2, 1, 2][(s / 2) % 4]] + 12, 0.11);
      const m = TUNE[bar][s / 2];
      if (m) lute(t, m, 0.24);
    }
  }

  function actTwo(bar, s, t, notes) {
    if (bar === 5) { // the website is gone: wind, one heartbeat, then a breath in
      if (s === 0) { hiss({ f: [300, [700, 0.8], [240, 1.6]], q: 2, g: 0.22, d: 1.65, attack: 0.45, t }); kick(t, 0.5); }
      if (s === 8) kick(t, 0.4);
      if (s === 12) hiss({ type: 'highpass', f: [400, [6000, 0.4]], g: 0.35, d: 0.42, attack: 0.39, t });
      return;
    }
    const rushing = bar >= 3;
    if (rushing ? s % 2 === 0 : s === 0 || s === 6 || s === 10) kick(t, rushing ? 0.7 : 0.8);
    if (s === 4 || s === 12) snare(t);
    if (bar === 4 && s >= 8) snare(t, 0.1 + (s - 8) * 0.045);
    hat(t, s % 4 === 2 ? 0.14 : 0.06);
    if (s % 2 === 0) bass(t, notes[0], 0.2);
    bell(t, notes[(s * 2 + bar) % 3] + 24 + (s % 8 >= 4 ? 12 : 0), rushing ? 0.08 : 0.06);
  }

  function actThree(bar, s, t, notes) {
    if (bar === 5) { // the last chord gets a whole bar to enjoy itself
      if (s === 0) {
        kick(t);
        hiss({ type: 'highpass', f: [3000], g: 0.35, d: 1.4, t });
        chord(t, [...notes, notes[0] + 12], 'sawtooth', 0.11, 1.9);
        bell(t, 86, 0.2);
      }
      return;
    }
    if (s % 4 === 0) kick(t, 0.95);
    if (s === 4 || s === 12) snare(t, 0.42);
    if (s % 4 === 2) hat(t, 0.2, 0.12);
    hat(t, 0.06);
    if (s % 4 !== 0) bass(t, notes[0] + (s % 8 === 7 ? 12 : 0), 0.28, 0.12);
    if (STABS[s]) chord(t, notes, 'sawtooth', 0.085, 0.2);
    if (s % 2 === 0) {
      const m = ENCORE[bar][s / 2];
      if (m) blip({ type: 'square', f: [hz(m), [hz(m) * 1.01, 0.05]], g: 0.1, d: 0.16, t });
    }
  }

  const ACTS = [actOne, actTwo, actThree];

  function play(step, when) {
    if (step < 0 || step >= BEATS * 4 || !A.context()) return;
    const bar = Math.floor(step / 16);
    const act = Math.floor(bar / BARS);
    // Act 2 slowly sinks under the ice; the first beat of Act 3 breaks the surface.
    const depth = act === 1 ? Math.max(0, (step - 144) / 32) : 0;
    A.setFilter(20000 * Math.pow(0.03, Math.min(1, depth)), when);
    if (!A.isMuted()) ACTS[act](bar % BARS, step % 16, when, CHORDS[SONG[bar]]);
  }

  /* The waiting room. Same lute, same bass player, a different and lazier song, sixteen
     bars long. The real tune stays a surprise, and nobody hears the same bar three times. */
  const LOBBY = ['Gm', 'Dm', 'Bb', 'C', 'Gm', 'Bb', 'C', 'Dm', 'Bb', 'C', 'Gm', 'Dm', 'Bb', 'Gm', 'C', 'Dm'];
  const HUM = [
    [70, 0, 0, 74, 0, 0, 69, 0], [69, 0, 65, 0, 0, 0, 0, 0], [65, 0, 0, 70, 0, 72, 0, 0], [67, 0, 0, 0, 0, 64, 0, 0],
    [70, 0, 0, 74, 0, 0, 77, 0], [74, 0, 70, 0, 0, 0, 0, 0], [72, 0, 0, 76, 0, 74, 0, 72], [69, 0, 0, 0, 0, 0, 0, 0]
  ];
  function lobby(step, t) {
    if (!A.context() || A.isMuted()) return;
    const bar = Math.floor(step / 16) % LOBBY.length;
    const s = step % 16;
    const notes = CHORDS[LOBBY[bar]];
    if (step % 256 === 0) A.setFilter(20000, t);
    if (s === 0 || s === 8) kick(t, 0.7);
    if (s === 4 || s === 12) snare(t, 0.2);
    if (s % 4 === 2) hat(t, 0.1);
    if (s === 0 || s === 6 || s === 10) bass(t, notes[0], 0.24, 0.24);
    if (s === 0) chord(t, notes, 'triangle', 0.06, 1.5, 0.12);
    if (s % 4 === 0) lute(t, notes[(s / 4 + bar) % 3] + 12, 0.15);
    const m = s % 2 === 0 && HUM[bar % 8][s / 2];
    if (m && bar >= 2) (bar >= 8 ? bell : lute)(t, m + (bar >= 8 ? 12 : 0), bar >= 8 ? 0.13 : 0.2);
  }

  return { play, lobby, BPM, BEATS };
})();
