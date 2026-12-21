/* =========================================================================
   Mão de Ouro — Motor de Áudio Sintético & Música de Fundo (Web Audio API)
   - Efeitos sonoros de mesa (batida, embaralhar, flip, truco, 4 de Ouro)
   - Música de fundo procedural: Violão de Nylon Bossa/Boteco + Baixo + Escovinha
   Zero arquivos externos, leve e desbloqueado na primeira interação.
   ========================================================================= */
(function (root) {
  const Truco = (root.Truco = root.Truco || {});

  let ctx = null;
  let enabled = true;

  // ---- Estado da Música de Fundo (BGM) ----
  let musicEnabled = true;
  let musicPlaying = false;
  let musicMasterGain = null;
  let musicDelayNode = null;
  let musicSchedulerId = null;
  let musicStep = 0;
  let nextStepTime = 0;
  let noiseBufShort = null;

  const BGM_VOLUME = 0.24;
  const STEP_SEC = 60 / 92 / 4; // ~92 BPM, semicolcheias (16 steps por compasso)

  function getOrCreateContext() {
    try {
      if (!ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        ctx = new AudioCtx();
      }
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return ctx;
    } catch (_) {
      return null;
    }
  }

  function ensureContext() {
    if (!enabled) return null;
    return getOrCreateContext();
  }

  function setEnabled(val) {
    enabled = !!val;
  }

  function isEnabled() {
    return enabled;
  }

  function noiseBuffer(audioCtx, duration) {
    const sampleRate = audioCtx.sampleRate;
    const len = Math.max(1, Math.floor(sampleRate * duration));
    const buffer = audioCtx.createBuffer(1, len, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  // =========================================================================
  // MÚSICA DE FUNDO — Violão de Boteco (Bossa / Choro Suave em Ré menor / Dó)
  // =========================================================================
  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  // 8 compassos quentes e aconchegantes (Dm7 -> G13 -> Cmaj7 -> A7 -> Dm9 -> G7 -> Em7 -> A7)
  const PROGRESSION = [
    { bass: [38, 45], chord: [57, 60, 64, 65], mel: [69, null, 67, 65, null, 64, null, 62] }, // Dm7
    { bass: [43, 38], chord: [55, 59, 64, 65], mel: [64, null, null, 65, 67, null, 64, null] }, // G13
    { bass: [36, 43], chord: [55, 59, 62, 64], mel: [64, null, 62, 60, null, 59, null, null] }, // Cmaj7
    { bass: [45, 40], chord: [55, 57, 61, 64], mel: [null, 61, 64, 67, null, 64, 61, null] }, // A7
    { bass: [38, 45], chord: [57, 60, 64, 69], mel: [69, null, 72, 69, null, 65, null, 64] }, // Dm9
    { bass: [43, 38], chord: [55, 59, 62, 65], mel: [67, null, 65, 62, null, 59, null, null] }, // G7
    { bass: [40, 47], chord: [55, 59, 62, 67], mel: [64, null, 67, 71, null, 67, 64, null] }, // Em7
    { bass: [45, 40], chord: [55, 57, 61, 67], mel: [64, null, 61, null, 57, null, null, null] }, // A7
  ];

  // Batida clássica de bossa nova (16 passos por compasso)
  const GUITAR_COMP_STEPS = new Set([0, 3, 6, 10, 12]);

  function ensureMusicGraph(ac) {
    if (musicMasterGain) return;
    musicMasterGain = ac.createGain();
    musicMasterGain.gain.setValueAtTime(0.0001, ac.currentTime);

    // Ambiência acústica suave (delay curto filtrado como sala de madeira)
    const dry = ac.createGain();
    dry.gain.value = 0.85;

    musicDelayNode = ac.createDelay(0.6);
    musicDelayNode.delayTime.value = 0.27;

    const fb = ac.createGain();
    fb.gain.value = 0.22;

    const delayFilter = ac.createBiquadFilter();
    delayFilter.type = 'lowpass';
    delayFilter.frequency.value = 1450;

    const wet = ac.createGain();
    wet.gain.value = 0.24;

    musicMasterGain.connect(dry).connect(ac.destination);
    musicMasterGain.connect(musicDelayNode);
    musicDelayNode.connect(delayFilter);
    delayFilter.connect(fb);
    fb.connect(musicDelayNode);
    delayFilter.connect(wet).connect(ac.destination);

    noiseBufShort = noiseBuffer(ac, 0.055);
  }

  function playNylonNote(ac, time, freq, duration, velocity) {
    if (!musicMasterGain) return;
    const osc1 = ac.createOscillator();
    const osc2 = ac.createOscillator();
    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq * 2, time);

    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(2400, freq * 4.5), time);
    filter.frequency.exponentialRampToValueAtTime(Math.max(360, freq * 1.45), time + duration);

    const g1 = ac.createGain();
    const g2 = ac.createGain();
    g1.gain.value = 0.82;
    g2.gain.value = 0.14;

    const env = ac.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(velocity, time + 0.012);
    env.gain.exponentialRampToValueAtTime(velocity * 0.42, time + duration * 0.35);
    env.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    osc1.connect(g1).connect(filter);
    osc2.connect(g2).connect(filter);
    filter.connect(env).connect(musicMasterGain);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + duration + 0.03);
    osc2.stop(time + duration + 0.03);
  }

  function playBassNote(ac, time, freq, duration, velocity) {
    if (!musicMasterGain) return;
    const osc = ac.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);

    const sub = ac.createOscillator();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(freq, time);

    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(280, time);

    const env = ac.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(velocity, time + 0.018);
    env.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    const subG = ac.createGain();
    subG.gain.value = 0.25;

    osc.connect(filter);
    sub.connect(subG).connect(filter);
    filter.connect(env).connect(musicMasterGain);

    osc.start(time);
    sub.start(time);
    osc.stop(time + duration + 0.03);
    sub.stop(time + duration + 0.03);
  }

  function playSoftShaker(ac, time, accented) {
    if (!musicMasterGain || !noiseBufShort) return;
    const src = ac.createBufferSource();
    src.buffer = noiseBufShort;

    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = accented ? 5800 : 4800;
    filter.Q.value = 2.2;

    const env = ac.createGain();
    const vol = accented ? 0.032 : 0.016;
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vol, time + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.048);

    src.connect(filter).connect(env).connect(musicMasterGain);
    src.start(time);
  }

  function scheduleMusicStep(ac, stepIndex, time) {
    const barIdx = Math.floor(stepIndex / 16) % PROGRESSION.length;
    const cycleIdx = Math.floor(stepIndex / (16 * PROGRESSION.length));
    const stepInBar = stepIndex % 16;
    const bar = PROGRESSION[barIdx];

    // 1) Baixo acústico suave em pulso bossa (tempos 1, 2-e, 3, 4-e)
    if (stepInBar === 0) {
      playBassNote(ac, time, midiToFreq(bar.bass[0]), STEP_SEC * 5.2, 0.36);
    } else if (stepInBar === 6) {
      playBassNote(ac, time, midiToFreq(bar.bass[0]), STEP_SEC * 2.0, 0.22);
    } else if (stepInBar === 8) {
      playBassNote(ac, time, midiToFreq(bar.bass[1]), STEP_SEC * 5.2, 0.32);
    } else if (stepInBar === 14) {
      playBassNote(ac, time, midiToFreq(bar.bass[1]), STEP_SEC * 2.0, 0.2);
    }

    // 2) Dedilhado / batida de violão de nylon
    if (GUITAR_COMP_STEPS.has(stepInBar)) {
      const isStrong = stepInBar === 0 || stepInBar === 6;
      const dur = stepInBar === 0 || stepInBar === 12 ? STEP_SEC * 3.4 : STEP_SEC * 2.4;
      bar.chord.forEach((midi, idx) => {
        const strumDelay = idx * 0.011; // dedilhado humano suave
        playNylonNote(ac, time + strumDelay, midiToFreq(midi), dur, isStrong ? 0.115 : 0.082);
      });
    }

    // 3) Escovinha / pandeiro muito discreto nas colcheias
    if (stepInBar % 2 === 0) {
      playSoftShaker(ac, time, stepInBar % 4 === 2);
    }

    // 4) Melodia suave que entra e respira entre os ciclos (não cansa o ouvido)
    const playMelodyThisCycle = cycleIdx % 3 !== 1;
    if (playMelodyThisCycle && stepInBar % 2 === 0) {
      const melNote = bar.mel[stepInBar / 2];
      if (melNote) {
        playNylonNote(ac, time + 0.005, midiToFreq(melNote), STEP_SEC * 3.8, 0.125);
      }
    }
  }

  function runMusicScheduler() {
    if (!musicPlaying || !ctx || ctx.state !== 'running') return;
    if (nextStepTime < ctx.currentTime - 0.12) {
      nextStepTime = ctx.currentTime + 0.05;
    }
    const lookAhead = 0.18;
    while (nextStepTime < ctx.currentTime + lookAhead) {
      scheduleMusicStep(ctx, musicStep, nextStepTime);
      nextStepTime += STEP_SEC;
      musicStep++;
    }
  }

  function startMusic() {
    if (!musicEnabled) return false;
    const ac = getOrCreateContext();
    if (!ac) return false;
    ensureMusicGraph(ac);

    const now = ac.currentTime;
    musicMasterGain.gain.cancelScheduledValues(now);
    musicMasterGain.gain.setValueAtTime(Math.max(0.0001, musicMasterGain.gain.value), now);
    musicMasterGain.gain.linearRampToValueAtTime(BGM_VOLUME, now + 1.0);

    if (musicPlaying) return true;
    musicPlaying = true;
    nextStepTime = now + 0.06;
    musicSchedulerId = setInterval(runMusicScheduler, 50);
    runMusicScheduler();
    return true;
  }

  function stopMusic() {
    musicPlaying = false;
    if (musicSchedulerId !== null) {
      clearInterval(musicSchedulerId);
      musicSchedulerId = null;
    }
    if (ctx && musicMasterGain) {
      const now = ctx.currentTime;
      musicMasterGain.gain.cancelScheduledValues(now);
      musicMasterGain.gain.setValueAtTime(Math.max(0.0001, musicMasterGain.gain.value), now);
      musicMasterGain.gain.linearRampToValueAtTime(0.0001, now + 0.35);
    }
  }

  function duckMusic(durationMs = 950) {
    if (!musicPlaying || !ctx || !musicMasterGain) return;
    const now = ctx.currentTime;
    musicMasterGain.gain.cancelScheduledValues(now);
    musicMasterGain.gain.setValueAtTime(Math.max(0.0001, musicMasterGain.gain.value), now);
    musicMasterGain.gain.linearRampToValueAtTime(BGM_VOLUME * 0.35, now + 0.08);
    musicMasterGain.gain.linearRampToValueAtTime(BGM_VOLUME, now + durationMs / 1000);
  }

  function setMusicEnabled(val) {
    musicEnabled = !!val;
    if (musicEnabled) startMusic();
    else stopMusic();
  }

  function isMusicEnabled() {
    return musicEnabled;
  }

  // Pausa suavemente ao minimizar/trocar de aba e retoma ao voltar
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (musicSchedulerId !== null) {
          clearInterval(musicSchedulerId);
          musicSchedulerId = null;
        }
      } else if (musicPlaying && musicEnabled && ctx) {
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        nextStepTime = ctx.currentTime + 0.08;
        if (musicSchedulerId === null) musicSchedulerId = setInterval(runMusicScheduler, 50);
      }
    });
  }

  // =========================================================================
  // EFEITOS SONOROS DA MESA
  // =========================================================================

  // Batida de carta na mesa (madeira + feltro)
  function playCardSlap(strong) {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;

    const src = ac.createBufferSource();
    src.buffer = noiseBuffer(ac, 0.08);
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(strong ? 950 : 1200, now);
    filter.Q.value = 1.4;
    const gain = ac.createGain();
    gain.gain.setValueAtTime(strong ? 0.34 : 0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    src.connect(filter).connect(gain).connect(ac.destination);
    src.start(now);

    const osc = ac.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(strong ? 160 : 120, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.09);
    const g2 = ac.createGain();
    g2.gain.setValueAtTime(strong ? 0.28 : 0.14, now);
    g2.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(g2).connect(ac.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  // Embaralhar / distribuir
  function playShuffle() {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;
    for (let i = 0; i < 6; i++) {
      const t = now + i * 0.055;
      const src = ac.createBufferSource();
      src.buffer = noiseBuffer(ac, 0.04);
      const filter = ac.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 1700 + i * 180;
      const g = ac.createGain();
      g.gain.setValueAtTime(0.08, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.038);
      src.connect(filter).connect(g).connect(ac.destination);
      src.start(t);
    }
  }

  // Virar carta (vira / revelar)
  function playFlip() {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;
    const src = ac.createBufferSource();
    src.buffer = noiseBuffer(ac, 0.06);
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1800, now);
    filter.frequency.exponentialRampToValueAtTime(3400, now + 0.055);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    src.connect(filter).connect(g).connect(ac.destination);
    src.start(now);
  }

  // "Grito" / impacto de Truco, Seis, Nove, Doze
  function playTrucoShout(level) {
    const ac = ensureContext();
    if (!ac) return;
    duckMusic(1100);
    const now = ac.currentTime;
    const base = level >= 12 ? 220 : level >= 9 ? 196 : level >= 6 ? 174 : 155;
    const freqs = [base, base * 1.25, base * 1.5, base * 2];

    freqs.forEach((f, idx) => {
      const osc = ac.createOscillator();
      osc.type = idx % 2 === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(f * 0.94, now);
      osc.frequency.exponentialRampToValueAtTime(f, now + 0.07);

      const filter = ac.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1800, now);
      filter.frequency.exponentialRampToValueAtTime(750, now + 0.36);

      const g = ac.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.085, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

      osc.connect(filter).connect(g).connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.4);
    });
    playCardSlap(true);
  }

  // Regra especial 4 de Ouro (brilho dourado)
  function playFourOuro() {
    const ac = ensureContext();
    if (!ac) return;
    duckMusic(1150);
    const now = ac.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((freq, i) => {
      const t = now + i * 0.065;
      const osc = ac.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      const g = ac.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(g).connect(ac.destination);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }

  // Vitória de vaza/mão
  function playWinChime(big) {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;
    const notes = big ? [392, 493.88, 587.33, 783.99] : [440, 554.37, 659.25];
    notes.forEach((freq, i) => {
      const t = now + i * 0.075;
      const osc = ac.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      const g = ac.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.13, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.connect(g).connect(ac.destination);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  // Derrota de mão / correr
  function playLoseTone() {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;
    const notes = [330, 277.18, 220];
    notes.forEach((freq, i) => {
      const t = now + i * 0.09;
      const osc = ac.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      const g = ac.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.1, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(g).connect(ac.destination);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  function playTie() {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;
    [349.23, 349.23].forEach((freq, i) => {
      const t = now + i * 0.12;
      const osc = ac.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      const g = ac.createGain();
      g.gain.setValueAtTime(0.1, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(g).connect(ac.destination);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  }

  function playButton() {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.045);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.07, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(g).connect(ac.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  Truco.Audio = {
    setEnabled,
    isEnabled,
    ensureContext,
    setMusicEnabled,
    isMusicEnabled,
    startMusic,
    stopMusic,
    playCardSlap,
    playShuffle,
    playFlip,
    playTrucoShout,
    playFourOuro,
    playWinChime,
    playLoseTone,
    playTie,
    playButton,
  };
})(window);
