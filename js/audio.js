/* =========================================================================
   Truco Catarinense — Motor de Áudio Sintético (Web Audio API)
   Zero arquivos externos, leve e desbloqueado na primeira interação.
   ========================================================================= */
(function (root) {
  const Truco = (root.Truco = root.Truco || {});

  let ctx = null;
  let enabled = true;

  function ensureContext() {
    if (!enabled) return null;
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

  // Batida de carta na mesa (madeira + feltro)
  function playCardSlap(strong) {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;

    // Estalo seco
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

    // Grave de madeira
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
    // Batida forte na mesa junto do grito
    playCardSlap(true);
  }

  // Regra especial 4 de Ouro (brilho dourado)
  function playFourOuro() {
    const ac = ensureContext();
    if (!ac) return;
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
