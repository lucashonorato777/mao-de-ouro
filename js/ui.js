/* =========================================================================
   Mão de Ouro — Camada de Interface, Animações 3D, Corte, Peek e Sinais
   ========================================================================= */
(function (root) {
  const Truco = (root.Truco = root.Truco || {});
  const C = Truco.Constants;
  const D = Truco.Deck;
  const SVG = Truco.CardsSVG;

  const $ = (id) => document.getElementById(id);

  class GameUI {
    constructor(callbacks) {
      this.cb = callbacks || {};
      this.hideMode = false;
      this.calloutTimer = null;
      this.bubbleTimers = {};
      this.lastScores = [0, 0];
      this._bindStaticEvents();
    }

    _bindStaticEvents() {
      const musicBtn = $('btn-music');
      if (musicBtn) musicBtn.addEventListener('click', () => { if (this.cb.onToggleMusic) this.cb.onToggleMusic(); });
      $('btn-sound').addEventListener('click', () => { if (this.cb.onToggleSound) this.cb.onToggleSound(); });
      $('btn-history').addEventListener('click', () => { const d = $('history-drawer'); d.hidden = !d.hidden; });
      $('btn-close-history').addEventListener('click', () => { $('history-drawer').hidden = true; });
      $('btn-rules').addEventListener('click', () => { if (this.cb.onOpenRules) this.cb.onOpenRules(); });
      $('btn-new-match').addEventListener('click', () => { if (this.cb.onOpenLobby) this.cb.onOpenLobby(); });
      $('btn-close-lobby').addEventListener('click', () => { $('modal-lobby').hidden = true; });

      $('btn-rematch').addEventListener('click', () => {
        if (this.cb.onRematch) this.cb.onRematch();
      });
      $('btn-end-lobby').addEventListener('click', () => {
        $('modal-match-end').hidden = true;
        if (this.cb.onOpenRules) this.cb.onOpenRules();
      });
      const btnEndMpRoom = $('btn-end-mp-room');
      if (btnEndMpRoom) {
        btnEndMpRoom.addEventListener('click', () => {
          $('modal-match-end').hidden = true;
          if (this.cb.onReturnToMpRoom) this.cb.onReturnToMpRoom();
        });
      }

      document.querySelectorAll('.segmented').forEach((group) => {
        group.addEventListener('click', (e) => {
          const btn = e.target.closest('.seg-btn');
          if (!btn) return;
          group.querySelectorAll('.seg-btn').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          this._syncLobbyDependentFields();
          if (Truco.Audio) Truco.Audio.playButton();
        });
      });

      $('opt-four-ouro').addEventListener('change', () => this._syncLobbyDependentFields());
      $('opt-mao-ferro').addEventListener('change', () => this._syncLobbyDependentFields());

      $('btn-start-game').addEventListener('click', () => {
        if (Truco.Audio) Truco.Audio.ensureContext();
        const settings = this.readLobbySettings();
        $('modal-lobby').hidden = true;
        if (this.cb.onStartMatch) this.cb.onStartMatch(settings);
      });

      const closeSigBtn = $('btn-close-signals');
      if (closeSigBtn) {
        closeSigBtn.addEventListener('click', () => { $('signals-popover').hidden = true; });
      }
      this._buildSignalsGrid();
      this._syncLobbyDependentFields();
    }

    _buildSignalsGrid() {
      const grid = $('signals-grid');
      if (!grid) return;
      grid.innerHTML = '';
      (C.TABLE_SIGNALS || []).forEach((sig) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'signal-item-btn';
        btn.innerHTML = `
          <span class="sig-emoji">${sig.emoji}</span>
          <span class="sig-texts">
            <strong>${sig.name}</strong>
            <small>${sig.meaning}</small>
          </span>
        `;
        btn.addEventListener('click', () => {
          if (Truco.Audio) Truco.Audio.playButton();
          $('signals-popover').hidden = true;
          if (this.cb.onSendSignal) this.cb.onSendSignal(sig.id);
        });
        grid.appendChild(btn);
      });
    }

    _getSegValue(settingName) {
      const g = document.querySelector(`.segmented[data-setting="${settingName}"] .seg-btn.active`);
      return g ? g.dataset.value : null;
    }

    _setSegValue(settingName, value) {
      const group = document.querySelector(`.segmented[data-setting="${settingName}"]`);
      if (!group) return;
      group.querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.value === String(value)));
    }

    _syncLobbyDependentFields() {
      const manilhaMode = this._getSegValue('manilhaMode') || 'catarinense';
      const isVira = manilhaMode === 'catarinense';

      $('wrap-suit-order').hidden = !isVira;
      $('wrap-four-ouro').hidden = !isVira;
      $('wrap-envido').hidden = isVira;

      $('hint-manilha-mode').textContent = isVira
        ? 'Uma carta é virada na mesa; as 4 cartas imediatamente acima são as manilhas da mão.'
        : 'Sem vira. Fixas: 1 de Espadas (Espadão) > 1 de Bastos (Bastião) > 7 de Espadas > 7 de Ouros (Sete Belo).';

      $('wrap-four-ouro-behavior').hidden = !$('opt-four-ouro').checked;

      const fourMode = this._getSegValue('fourOuroMode') || 'deck';
      $('hint-four-ouro-mode').textContent =
        fourMode === 'direct'
          ? 'O 4 de Ouro entra no lugar da vira (manilhas viram 5) e a vira antiga vai para a mão do jogador.'
          : 'Você descarta o 4 de Ouro, compra outra carta do baralho pra substituir na mão e vira um novo coringa.';

      $('hint-mao-ferro').textContent = $('opt-mao-ferro').checked
        ? 'Em 11 × 11 (ou 23 × 23), todos jogam no escuro — cartas só revelam ao cair na mesa.'
        : 'Desativada: em 11 × 11 as cartas ficam visíveis normalmente (sem permitir trucar).';
    }

    applySettingsToLobby(settings) {
      $('opt-player-name').value = settings.playerName || 'Você';
      this._setSegValue('gameMode', settings.gameMode);
      this._setSegValue('difficulty', settings.difficulty);
      this._setSegValue('manilhaMode', settings.manilhaMode);
      $('opt-suit-order').value = settings.suitOrderPreset;
      $('opt-four-ouro').checked = !!settings.enableFourOuro;
      this._setSegValue('fourOuroMode', settings.fourOuroMode);
      $('opt-mao-ferro').checked = settings.enableMaoDeFerro !== false;
      if ($('opt-truco-peek')) $('opt-truco-peek').checked = settings.enableTrucoPartnerPeek !== false;
      if ($('opt-cut-pass')) $('opt-cut-pass').checked = settings.enableCutPassCard !== false;
      if ($('opt-signals')) $('opt-signals').checked = settings.enableSignals !== false;
      this._setSegValue('animSpeed', settings.animSpeed || 'normal');
      this._setSegValue('targetScore', String(settings.targetScore));
      this._setSegValue('tripleTieRule', settings.tripleTieRule);
      this._setSegValue('tallyStyle', settings.tallyStyle);
      $('opt-sound').checked = !!settings.soundEnabled;
      if ($('opt-music')) $('opt-music').checked = settings.musicEnabled !== false;
      $('opt-envido').checked = !!settings.enableEnvidoFlor;
      this._syncLobbyDependentFields();
    }

    readLobbySettings() {
      return {
        playerName: ($('opt-player-name').value || 'Você').trim() || 'Você',
        gameMode: this._getSegValue('gameMode') || '2v2',
        difficulty: this._getSegValue('difficulty') || 'medium',
        manilhaMode: this._getSegValue('manilhaMode') || 'catarinense',
        suitOrderPreset: $('opt-suit-order').value || 'bastos-copas-espadas-ouros',
        enableFourOuro: $('opt-four-ouro').checked,
        fourOuroMode: this._getSegValue('fourOuroMode') || 'deck',
        enableMaoDeFerro: $('opt-mao-ferro').checked,
        enableTrucoPartnerPeek: $('opt-truco-peek') ? $('opt-truco-peek').checked : true,
        enableCutPassCard: $('opt-cut-pass') ? $('opt-cut-pass').checked : true,
        enableSignals: $('opt-signals') ? $('opt-signals').checked : true,
        animSpeed: this._getSegValue('animSpeed') || 'normal',
        targetScore: parseInt(this._getSegValue('targetScore') || '12', 10),
        tripleTieRule: this._getSegValue('tripleTieRule') || 'nobody',
        tallyStyle: this._getSegValue('tallyStyle') || 'matches',
        soundEnabled: $('opt-sound').checked,
        musicEnabled: $('opt-music') ? $('opt-music').checked : true,
        enableEnvidoFlor: $('opt-envido').checked,
      };
    }

    showLobby(settings, allowClose) {
      this.applySettingsToLobby(settings);
      $('btn-close-lobby').hidden = !allowClose;
      $('btn-start-game').textContent = allowClose ? 'Aplicar e Nova Partida' : 'Iniciar Partida';
      $('modal-lobby').hidden = false;
    }

    updateSoundButton(enabled) {
      $('icon-sound').textContent = enabled ? '🔊' : '🔇';
      $('btn-sound').classList.toggle('muted', !enabled);
    }

    updateMusicButton(enabled) {
      const icon = $('icon-music');
      const btn = $('btn-music');
      if (icon) icon.textContent = enabled ? '🎵' : '🔇';
      if (btn) {
        btn.classList.toggle('muted', !enabled);
        btn.classList.toggle('music-on', !!enabled);
      }
    }

    showMatchEnd(payload, settings, mpCtx = {}) {
      const won = payload.winnerTeam === 0;
      const isMp = !!mpCtx.isMultiplayer;
      const isHost = mpCtx.isHost !== false;
      $('match-end-trophy').textContent = won ? '🏆' : '🃏';
      $('match-end-title').textContent = won ? 'Vitória da sua Mesa!' : 'Derrota desta vez...';
      $('match-end-subtitle').textContent = won
        ? `Você fechou a partida em ${payload.scores[0]} × ${payload.scores[1]} (meta: ${settings.targetScore}).`
        : `Adversários fecharam em ${payload.scores[1]} × ${payload.scores[0]}. Bora revanche!`;

      const st = payload.stats || { handsPlayed: 0, trucosWonUs: 0, fourOuroUsed: 0 };
      const qd = payload.quedas || [0, 0];
      $('match-end-stats').innerHTML = `
        <div class="stat-pill"><span class="stat-pill-label">Quedas (Nós × Eles)</span><span class="stat-pill-val">${qd[0]} × ${qd[1]}</span></div>
        <div class="stat-pill"><span class="stat-pill-label">Mãos Jogadas</span><span class="stat-pill-val">${st.handsPlayed || 0}</span></div>
        <div class="stat-pill"><span class="stat-pill-label">Trucos Vencidos</span><span class="stat-pill-val">${st.trucosWonUs || 0}</span></div>
        <div class="stat-pill"><span class="stat-pill-label">4 de Ouro Usados</span><span class="stat-pill-val">${st.fourOuroUsed || 0}</span></div>
      `;

      $('btn-end-lobby').hidden = isMp;
      if ($('btn-end-mp-room')) $('btn-end-mp-room').hidden = !(isMp && isHost);
      const rematchBtn = $('btn-rematch');
      rematchBtn.disabled = false;
      rematchBtn.textContent = isMp && !isHost ? 'Pedir Revanche' : 'Jogar Revanche';
      this.setMatchEndNote(mpCtx.note || '');
      $('modal-match-end').hidden = false;
    }

    setMatchEndNote(text) {
      const el = $('match-end-mp-note');
      if (!el) return;
      el.textContent = text || '';
      el.hidden = !text;
    }

    showCallout(mainText, subText = '', variant = '', duration = 1450) {
      const el = $('table-callout');
      $('callout-sub').textContent = subText;
      $('callout-main').textContent = mainText;
      el.className = 'table-callout' + (variant ? ' ' + variant : '');
      el.hidden = false;
      void el.offsetWidth;
      clearTimeout(this.calloutTimer);
      this.calloutTimer = setTimeout(() => { el.hidden = true; }, duration);
    }

    showBubble(pos, text, isShout = false, duration = 2100, extraClass = '') {
      const el = $(`bubble-${pos}`);
      if (!el || !text) return;
      el.textContent = text;
      el.className = 'speech-bubble' + (isShout ? ' shout' : '') + (extraClass ? ` ${extraClass}` : '');
      el.hidden = false;
      clearTimeout(this.bubbleTimers[pos]);
      this.bubbleTimers[pos] = setTimeout(() => { el.hidden = true; }, duration);
    }

    clearBubbles() {
      ['north', 'south', 'east', 'west'].forEach((pos) => {
        clearTimeout(this.bubbleTimers[pos]);
        const el = $(`bubble-${pos}`);
        if (el) el.hidden = true;
      });
    }

    clearAnimations() {
      if ($('anim-layer')) $('anim-layer').innerHTML = '';
      if ($('fx-layer')) $('fx-layer').innerHTML = '';
      document.querySelectorAll('.riffle-card').forEach((el) => el.remove());
      if ($('vira-card-holder')) $('vira-card-holder').classList.remove('in-flight');
      document.querySelectorAll('.trick-slot.in-flight').forEach((el) => el.classList.remove('in-flight'));
    }

    flashFelt(variant) {
      const el = $('felt-flash');
      if (!el) return;
      el.className = 'felt-flash';
      void el.offsetWidth;
      el.classList.add(`flash-${variant}`);
    }

    shakeTable(strong = false) {
      const frame = document.querySelector('.table-frame');
      if (!frame) return;
      frame.classList.remove('shake', 'shake-soft');
      void frame.offsetWidth;
      frame.classList.add(strong ? 'shake' : 'shake-soft');
    }

    spawnRing(x, y, variant = 'gold') {
      const layer = $('fx-layer');
      if (!layer) return;
      const ring = document.createElement('div');
      ring.className = 'fx-ring' + (variant && variant !== 'gold' ? ` ${variant}` : '');
      ring.style.left = `${x}px`;
      ring.style.top = `${y}px`;
      layer.appendChild(ring);
      setTimeout(() => ring.remove(), 750);
    }

    spawnSparks(x, y, count = 14, colors = ['#fde68a', '#f59e0b', '#ffffff']) {
      const layer = $('fx-layer');
      if (!layer) return;
      for (let i = 0; i < count; i++) {
        const sp = document.createElement('div');
        sp.className = 'fx-spark';
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const dist = 42 + Math.random() * 68;
        const color = colors[i % colors.length];
        sp.style.left = `${x}px`;
        sp.style.top = `${y}px`;
        sp.style.color = color;
        sp.style.background = color;
        sp.style.setProperty('--tx', `${(Math.cos(angle) * dist).toFixed(1)}px`);
        sp.style.setProperty('--ty', `${(Math.sin(angle) * dist).toFixed(1)}px`);
        sp.style.setProperty('--dur', `${(0.5 + Math.random() * 0.35).toFixed(2)}s`);
        layer.appendChild(sp);
        setTimeout(() => sp.remove(), 950);
      }
    }

    getCenterRect(el) {
      if (!el) return { left: window.innerWidth / 2 - 30, top: window.innerHeight / 2 - 44, width: 60, height: 88, cx: window.innerWidth / 2, cy: window.innerHeight / 2 };
      const r = el.getBoundingClientRect();
      return { left: r.left, top: r.top, width: r.width, height: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
    }

    spawnFlyingCard(opts) {
      const layer = $('anim-layer');
      if (!layer) { if (opts.onDone) opts.onDone(); return null; }
      const {
        fromRect, toRect, card = null, startFaceDown = true, flipToFront = false, isManilha = false,
        duration = 440, arcHeight = 32, startRot = -6, endRot = 0, fadeOut = false, delay = 0, onDone = null,
      } = opts;

      const w = Math.max(44, toRect.width || fromRect.width || 60);
      const h = Math.max(65, toRect.height || fromRect.height || 88);
      const startX = (fromRect.cx || fromRect.left + w / 2) - w / 2;
      const startY = (fromRect.cy || fromRect.top + h / 2) - h / 2;
      const endX = (toRect.cx || toRect.left + w / 2) - w / 2;
      const endY = (toRect.cy || toRect.top + h / 2) - h / 2;
      const scaleStart = fromRect.width ? Math.max(0.55, Math.min(1.25, fromRect.width / w)) : 0.85;

      const wrap = document.createElement('div');
      wrap.className = 'flying-card';
      wrap.style.left = '0px';
      wrap.style.top = '0px';
      wrap.style.width = `${w}px`;
      wrap.style.height = `${h}px`;
      wrap.style.opacity = delay > 0 ? '0' : '1';

      const inner = document.createElement('div');
      inner.className = 'flying-card-inner' + (!startFaceDown ? ' flipped' : '');

      const backFace = document.createElement('div');
      backFace.className = 'flying-face back';
      backFace.appendChild(SVG.createCardElement(null, { faceDown: true }));

      const frontFace = document.createElement('div');
      frontFace.className = 'flying-face front';
      frontFace.appendChild(card ? SVG.createCardElement(card, { faceDown: false, isManilha }) : SVG.createCardElement(null, { faceDown: true }));

      inner.appendChild(backFace);
      inner.appendChild(frontFace);
      wrap.appendChild(inner);
      layer.appendChild(wrap);

      const midX = (startX + endX) / 2;
      const midY = (startY + endY) / 2 - arcHeight;
      const keyframes = [
        { transform: `translate(${startX}px, ${startY}px) scale(${scaleStart}) rotate(${startRot}deg)`, opacity: 1 },
        { transform: `translate(${midX}px, ${midY}px) scale(${Math.max(1.06, scaleStart)}) rotate(${(startRot + endRot) / 2}deg)`, opacity: 1, offset: 0.52 },
        { transform: `translate(${endX}px, ${endY}px) scale(${fadeOut ? 0.5 : 1}) rotate(${endRot}deg)`, opacity: fadeOut ? 0 : 1 },
      ];

      let anim;
      if (typeof wrap.animate === 'function') {
        anim = wrap.animate(keyframes, { duration, delay, easing: 'cubic-bezier(0.22, 0.9, 0.3, 1)', fill: 'forwards' });
      }
      if (flipToFront && card) {
        setTimeout(() => { inner.classList.add('flipped'); }, delay + Math.round(duration * 0.32));
      }

      let finished = false;
      let fallbackTimer = null;
      const finish = () => {
        if (finished) return;
        finished = true;
        if (fallbackTimer !== null) clearTimeout(fallbackTimer);
        wrap.remove();
        if (onDone) onDone();
      };
      fallbackTimer = setTimeout(finish, delay + duration + 140);
      if (anim) {
        anim.onfinish = finish;
        anim.oncancel = () => { if (fallbackTimer !== null) clearTimeout(fallbackTimer); wrap.remove(); };
      }
      return wrap;
    }

    animateShuffle() {
      const stack = $('deck-stack');
      if (!stack) return;
      stack.classList.remove('shuffling');
      stack.querySelectorAll('.riffle-card').forEach((el) => el.remove());
      ['r1', 'r2', 'r3', 'r4'].forEach((cls) => {
        const rc = document.createElement('div');
        rc.className = `riffle-card ${cls}`;
        stack.appendChild(rc);
      });
      void stack.offsetWidth;
      stack.classList.add('shuffling');
      setTimeout(() => { stack.querySelectorAll('.riffle-card').forEach((el) => el.remove()); }, 760);
    }

    animateDealSequence(state, mult, onComplete) {
      const fromRect = this.getCenterRect($('deck-stack'));
      const n = state.players.length;
      const stagger = Math.round(92 * mult);
      const flight = Math.round(410 * mult);
      let idx = 0;

      state.players.forEach((p) => {
        const handEl = $(`hand-${p.pos}`);
        if (!handEl) return;
        Array.from(handEl.children).forEach((el) => { if (el.classList.contains('card-slot')) el.classList.add('deal-pending'); });
      });

      const isFerro = state.hand && state.hand.isMaoDeFerro;
      let totalLastEnd = 0;

      for (let r = 0; r < 3; r++) {
        for (let offset = 1; offset <= n; offset++) {
          const seatIdx = (state.dealerSeat + offset) % n;
          const p = state.players[seatIdx];
          const handEl = $(`hand-${p.pos}`);
          const slots = handEl ? Array.from(handEl.querySelectorAll('.card-slot')) : [];
          const slotEl = slots[r];
          const toRect = this.getCenterRect(slotEl || handEl || $(`badge-${p.pos}`));
          const cardData = p.hand[r] || null;
          const delay = idx * stagger;
          totalLastEnd = Math.max(totalLastEnd, delay + flight);
          idx++;

          this.spawnFlyingCard({
            fromRect, toRect, card: cardData, startFaceDown: true,
            flipToFront: p.pos === 'south' && !isFerro,
            isManilha: p.pos === 'south' && !isFerro && state.hand && D.isManilhaCard(cardData, state.hand),
            duration: flight, delay, arcHeight: 38, startRot: -12,
            endRot: p.pos === 'south' ? (r - 1) * 4 : 0,
            onDone: () => {
              if (slotEl) slotEl.classList.remove('deal-pending');
              if (Truco.Audio) Truco.Audio.playFlip();
            },
          });
        }
      }
      setTimeout(() => { if (onComplete) onComplete(); }, totalLastEnd + 60);
    }

    animateViraReveal(viraCard, mult, onComplete) {
      const deckRect = this.getCenterRect($('deck-stack'));
      const viraHolder = $('vira-card-holder');
      const viraRect = this.getCenterRect(viraHolder);
      if (viraHolder) viraHolder.classList.add('in-flight');

      this.spawnFlyingCard({
        fromRect: deckRect, toRect: viraRect, card: viraCard,
        startFaceDown: true, flipToFront: true, duration: Math.round(540 * mult),
        arcHeight: 46, startRot: -15, endRot: 9,
        onDone: () => {
          if (viraHolder) { viraHolder.classList.remove('in-flight'); this.animateViraFlip(); }
          this.spawnRing(viraRect.cx, viraRect.cy, 'gold');
          this.spawnSparks(viraRect.cx, viraRect.cy, 12, ['#fef08a', '#f59e0b', '#ffffff']);
          if (Truco.Audio) Truco.Audio.playFlip();
          if (onComplete) onComplete();
        },
      });
    }

    animateFourOuroSwap(payload, playerPos, mult) {
      const deckRect = this.getCenterRect($('deck-stack'));
      const viraHolder = $('vira-card-holder');
      const viraRect = this.getCenterRect(viraHolder);
      const seatRect = this.getCenterRect($(`hand-${playerPos}`) || $(`badge-${playerPos}`));

      this.flashFelt('gold');
      this.shakeTable(true);
      this.spawnRing(seatRect.cx, seatRect.cy, 'emerald');
      this.spawnSparks(seatRect.cx, seatRect.cy, 18, ['#6ee7b7', '#fde68a', '#34d399', '#ffffff']);

      if (viraHolder) viraHolder.classList.add('in-flight');

      if (payload.mode === 'direct') {
        const offHand = Object.assign({}, seatRect, { width: viraRect.width, height: viraRect.height });
        this.spawnFlyingCard({ fromRect: viraRect, toRect: offHand, card: payload.oldVira, startFaceDown: false, duration: Math.round(620 * mult), arcHeight: 55, startRot: 9, endRot: -10 });
        this.spawnFlyingCard({
          fromRect: offHand, toRect: viraRect, card: payload.newVira, startFaceDown: false,
          duration: Math.round(620 * mult), arcHeight: -38, startRot: -8, endRot: 9,
          onDone: () => {
            if (viraHolder) { viraHolder.classList.remove('in-flight'); this.animateViraFlip(); }
            this.spawnRing(viraRect.cx, viraRect.cy, 'gold');
            this.spawnSparks(viraRect.cx, viraRect.cy, 16, ['#fef08a', '#34d399', '#ffffff']);
          },
        });
      } else {
        const discardRect = {
          left: viraRect.left + 80, top: viraRect.top - 90,
          width: viraRect.width, height: viraRect.height,
          cx: viraRect.cx + 80, cy: viraRect.cy - 90,
        };
        const handContainer = $(`hand-${playerPos}`);
        const slots = handContainer ? handContainer.querySelectorAll('.card-slot') : [];
        const targetSlot = (payload.replacedIndex !== undefined && slots[payload.replacedIndex]) ? slots[payload.replacedIndex] : null;
        const targetHandRect = this.getCenterRect(targetSlot || handContainer || $(`badge-${playerPos}`));

        // 1) Descarta o 4 de Ouro da mão
        this.spawnFlyingCard({
          fromRect: targetHandRect, toRect: discardRect,
          card: payload.discardedFour || { id: '4-ouros', rank: 4, suit: 'ouros' },
          startFaceDown: false, fadeOut: true, duration: Math.round(480 * mult), arcHeight: 35, startRot: 0, endRot: -28,
        });

        // 2) Compra nova carta do baralho p/ substituir o 4 de Ouro na mão
        if (targetSlot) targetSlot.classList.add('deal-pending');
        this.spawnFlyingCard({
          fromRect: deckRect, toRect: targetHandRect,
          card: playerPos === 'south' ? payload.replacementCard : null,
          startFaceDown: true, flipToFront: playerPos === 'south',
          duration: Math.round(540 * mult), delay: Math.round(140 * mult), arcHeight: 42, startRot: -10, endRot: 0,
          onDone: () => {
            if (targetSlot) targetSlot.classList.remove('deal-pending');
            if (Truco.Audio) Truco.Audio.playFlip();
          },
        });

        // 3) Troca a vira na mesa
        this.spawnFlyingCard({ fromRect: viraRect, toRect: discardRect, card: payload.oldVira, startFaceDown: false, fadeOut: true, duration: Math.round(460 * mult), arcHeight: 20, startRot: 9, endRot: 36 });
        this.spawnFlyingCard({
          fromRect: deckRect, toRect: viraRect, card: payload.newVira,
          startFaceDown: true, flipToFront: true, duration: Math.round(620 * mult), delay: Math.round(220 * mult),
          arcHeight: 50, startRot: -12, endRot: 9,
          onDone: () => {
            if (viraHolder) { viraHolder.classList.remove('in-flight'); this.animateViraFlip(); }
            this.spawnRing(viraRect.cx, viraRect.cy, 'gold');
            this.spawnSparks(viraRect.cx, viraRect.cy, 18, ['#fef08a', '#34d399', '#ffffff']);
          },
        });
      }
    }

    animatePlayCard(pos, card, isHidden, isManilha, isFromFaceDown, sourceRect, mult, onLand) {
      const slotEl = $(`trick-slot-${pos}`);
      const fromRect = sourceRect || this.getCenterRect($(`hand-${pos}`) || $(`badge-${pos}`));
      const toRect = this.getCenterRect(slotEl);
      if (slotEl) slotEl.classList.add('in-flight');

      const shouldFlip = isFromFaceDown && !isHidden;
      const rotByPos = { north: 3, south: -2, west: -6, east: 6 };

      this.spawnFlyingCard({
        fromRect, toRect, card, startFaceDown: isHidden || isFromFaceDown, flipToFront: shouldFlip, isManilha,
        duration: Math.round((shouldFlip ? 560 : 410) * mult), arcHeight: 34,
        startRot: pos === 'west' ? -18 : pos === 'east' ? 18 : 0, endRot: rotByPos[pos] || 0,
        onDone: () => {
          if (slotEl) slotEl.classList.remove('in-flight');
          if (!isHidden && isManilha) {
            this.shakeTable(false);
            this.spawnRing(toRect.cx, toRect.cy, 'gold');
            this.spawnSparks(toRect.cx, toRect.cy, 14, ['#fef08a', '#f59e0b', '#ffffff']);
          }
          if (onLand) onLand();
        },
      });
    }

    animateCollectTrick(trickCards, players, winnerPos, mult, onDone) {
      const targetRect = this.getCenterRect(winnerPos ? $(`badge-${winnerPos}`) : $('deck-stack'));
      const flight = Math.round(520 * mult);
      document.querySelectorAll('.trick-slot').forEach((s) => { s.style.visibility = 'hidden'; });

      let done = 0;
      const total = trickCards ? trickCards.length : 0;
      if (total === 0) {
        document.querySelectorAll('.trick-slot').forEach((s) => (s.style.visibility = ''));
        if (onDone) onDone();
        return;
      }

      trickCards.forEach((tc, idx) => {
        const p = players[tc.seat];
        const fromRect = this.getCenterRect(p ? $(`trick-slot-${p.pos}`) : null);
        this.spawnFlyingCard({
          fromRect, toRect: targetRect, card: tc.card, startFaceDown: tc.isHidden, isManilha: !tc.isHidden && tc.isManilha,
          duration: flight, delay: idx * Math.round(70 * mult), arcHeight: 28, fadeOut: true, endRot: winnerPos === 'west' ? -25 : 25,
          onDone: () => {
            done++;
            if (done === total) {
              document.querySelectorAll('.trick-slot').forEach((s) => (s.style.visibility = ''));
              if (winnerPos) {
                this.spawnRing(targetRect.cx, targetRect.cy, 'gold');
                this.spawnSparks(targetRect.cx, targetRect.cy, 10, ['#fde68a', '#38bdf8', '#ffffff']);
              }
              if (onDone) onDone();
            }
          },
        });
      });
    }

    animateViraFlip() {
      const holder = $('vira-card-holder');
      if (!holder) return;
      holder.classList.remove('flip-in');
      void holder.offsetWidth;
      holder.classList.add('flip-in');
    }

    resetTrickMatClasses() {
      $('trick-mat').className = 'trick-mat';
      document.querySelectorAll('.trick-slot').forEach((s) => {
        s.style.visibility = '';
        s.classList.remove('in-flight');
      });
    }

    _renderTally(containerId, count, style) {
      const el = $(containerId);
      if (!el) return;
      el.innerHTML = '';
      if (count <= 0) return;

      if (style === 'beans') {
        const wrap = document.createElement('div');
        wrap.className = 'tally-beans';
        for (let i = 1; i <= count; i++) {
          const b = document.createElement('span');
          b.className = 'bean-dot' + (i % 5 === 0 && i < count ? ' five-sep' : '');
          wrap.appendChild(b);
        }
        el.appendChild(wrap);
        return;
      }

      let rem = count;
      while (rem > 0) {
        const n = Math.min(5, rem);
        const grp = document.createElement('div');
        grp.className = 'tally-group-matches';
        for (let i = 1; i <= n; i++) {
          const m = document.createElement('span');
          m.className = `matchstick m${i}`;
          grp.appendChild(m);
        }
        el.appendChild(grp);
        rem -= n;
      }
    }

    render(state, settings, quedas, humanActions, opts = {}) {
      const h = state.hand;
      const is2v2 = settings.gameMode === '2v2';

      const modeLbl = settings.manilhaMode === 'catarinense' ? 'Modo Vira' : 'Modo Gaudério';
      const diffLbl = settings.difficulty === 'easy' ? 'Fácil' : settings.difficulty === 'hard' ? 'Difícil' : 'Médio';
      $('hud-mode-subtitle').textContent = `Baralho Espanhol • ${modeLbl} • ${diffLbl}`;
      $('score-target-label').textContent = settings.targetScore === 24 ? '12M + 12B' : 'até 12';

      const renderTeamScore = (idx, numId, phaseId, tallyId, quedasId) => {
        const sc = state.scores[idx];
        const numEl = $(numId);
        const phaseEl = $(phaseId);
        let displayCount = sc;
        if (settings.targetScore === 24) {
          const isBuenos = sc >= 12;
          phaseEl.hidden = false;
          phaseEl.textContent = isBuenos ? 'BUENOS' : 'MALOS';
          phaseEl.classList.toggle('buenos', isBuenos);
          displayCount = isBuenos ? sc - 12 : sc;
        } else {
          phaseEl.hidden = true;
        }
        numEl.textContent = String(sc);
        if (sc > this.lastScores[idx]) {
          numEl.classList.remove('bump');
          void numEl.offsetWidth;
          numEl.classList.add('bump');
        }
        this._renderTally(tallyId, displayCount, settings.tallyStyle);
        $(quedasId).textContent = `${quedas[idx]} ${quedas[idx] === 1 ? 'queda' : 'quedas'}`;
      };
      renderTeamScore(0, 'score-num-us', 'phase-team-us', 'tally-us', 'quedas-us');
      renderTeamScore(1, 'score-num-them', 'phase-team-them', 'tally-them', 'quedas-them');
      this.lastScores = state.scores.slice();

      const stake = h ? h.stake : 1;
      const shownStake = h && h.pendingBet ? h.pendingBet.proposedStake : stake;
      $('stake-value').textContent = String(shownStake);
      $('stake-pill').classList.toggle('hot', shownStake >= 3);

      $('round-dots').querySelectorAll('.r-dot').forEach((dot, i) => {
        dot.className = 'r-dot';
        if (h && h.trickResults[i] !== undefined) {
          const r = h.trickResults[i];
          if (r === 0) dot.classList.add('win-us');
          else if (r === 1) dot.classList.add('win-them');
          else dot.classList.add('tie');
        }
      });

      $('seat-west').hidden = !is2v2;
      $('seat-east').hidden = !is2v2;
      this._renderLegend(settings);

      const deckTop = $('deck-top-card');
      deckTop.innerHTML = '';
      deckTop.appendChild(SVG.createCardElement(null, { faceDown: true, size: 'sm' }));

      const viraSlot = $('vira-slot');
      const viraHolder = $('vira-card-holder');
      const manilhaVal = $('manilha-pill-value');

      if (h && settings.manilhaMode === 'catarinense' && h.vira) {
        viraSlot.hidden = false;
        viraHolder.innerHTML = '';
        viraHolder.appendChild(SVG.createCardElement(h.vira, { size: 'sm' }));
        manilhaVal.textContent = D.getManilhaLabel(h);
        $('manilha-pill').hidden = false;
      } else {
        viraSlot.hidden = true;
        if (settings.manilhaMode === 'gauderio') {
          $('manilha-pill').hidden = false;
          manilhaVal.textContent = 'Fixas';
        } else {
          $('manilha-pill').hidden = true;
        }
      }

      if (!humanActions || !humanActions.canHideCard) this.hideMode = false;

      const activeSeat =
        h && state.phase === 'cutting_deck'
          ? h.cutterSeat
          : h && state.phase === 'playing'
            ? h.currentSeat
            : h && state.phase === 'awaiting_bet' && h.pendingBet
              ? h.pendingBet.responderSeat
              : h && state.phase === 'awaiting_envido' && h.pendingEnvido
                ? h.pendingEnvido.responderSeat
                : h && state.phase === 'mao11_decision'
                  ? h.mao11DeciderSeat
                  : -1;

      state.players.forEach((p) => {
        const badge = $(`badge-${p.pos}`);
        if (!badge) return;
        const isSouth = p.pos === 'south';
        badge.className = `seat-badge ${isSouth ? 'seat-badge-human ' : ''}team-${p.team === 0 ? 'us' : 'them'}${p.seat === activeSeat ? ' active-turn' : ''}`;
        const nameEl = $(`name-${p.pos}`);
        if (!isSouth && p.seat === activeSeat && (state.phase === 'playing' || state.phase === 'cutting_deck')) {
          nameEl.innerHTML = `${p.name}<span class="thinking-dots" aria-hidden="true"><span></span><span></span><span></span></span>`;
        } else {
          nameEl.textContent = p.name;
        }
        $(`role-${p.pos}`).textContent = p.role;
        $(`avatar-${p.pos}`).textContent = p.avatar;
        const connEl = $(`conn-${p.pos}`);
        if (connEl) {
          if (state.isOnline) {
            connEl.hidden = false;
            connEl.className = `conn-dot ${p.isBot ? 'bot' : 'online'}`;
            connEl.title = p.isBot ? 'Bot na mesa' : 'Jogador online conectado';
          } else {
            connEl.hidden = true;
          }
        }
        $(`dealer-${p.pos}`).hidden = state.dealerSeat !== p.seat;
        $(`mao-${p.pos}`).hidden = !h || h.maoSeat !== p.seat;

        const handEl = $(`hand-${p.pos}`);
        handEl.innerHTML = '';

        if (isSouth) {
          this._renderHumanHand(handEl, p, h, humanActions, !!opts.dealAnim);
        } else {
          const revealPartner = h && h.revealPartnerCards && p.team === 0 && !isSouth;
          if (revealPartner) {
            const peekTag = document.createElement('span');
            const isTrucoPeek = h.revealPartnerReason === 'truco';
            peekTag.className = 'partner-peek-label' + (isTrucoPeek ? ' truco-peek' : '');
            peekTag.textContent = isTrucoPeek ? '👀 CARTAS DA DUPLA (TRUCO!)' : 'MÃO DO PARCEIRO';
            handEl.appendChild(peekTag);
          }
          p.hand.forEach((card) => {
            const slot = document.createElement('div');
            slot.className = 'card-slot';
            slot.appendChild(SVG.createCardElement(card, {
              faceDown: !revealPartner,
              size: 'sm',
              isManilha: revealPartner && D.isManilhaCard(card, h),
            }));
            handEl.appendChild(slot);
          });
        }
      });

      this._renderTrickMat(state, h);
      $('center-status').textContent = this._buildStatusText(state, h);
      this._renderHistory(state);

      // Painel de Corte do Baralho no meio
      const cutOverlay = $('cut-deck-overlay');
      if (cutOverlay) {
        const showHumanCut = state.phase === 'cutting_deck' && humanActions && humanActions.canCutDeck && humanActions.cutPeekCard;
        cutOverlay.hidden = !showHumanCut;
        if (showHumanCut) {
          const dealer = state.players[state.dealerSeat];
          const partner = state.players[h.cutterPartnerSeat];
          $('cut-deck-eyebrow').textContent = `${dealer ? dealer.name : 'Adversário'} EMBARALHOU • SEU CORTE`;
          $('cut-deck-title').textContent = `Você olhou: ${D.getCardLabel(humanActions.cutPeekCard)}`;
          $('cut-deck-hint').textContent = `Passe para ${partner ? partner.name : 'sua dupla'}, guarde pra você ou corte seco deixando no monte.`;
          const slot = $('cut-deck-card-slot');
          slot.innerHTML = '';
          slot.appendChild(SVG.createCardElement(humanActions.cutPeekCard, {
            size: 'normal',
            isFourOuroHighlight: settings.manilhaMode === 'catarinense' && settings.enableFourOuro && D.isFourOuro(humanActions.cutPeekCard),
          }));
        }
      }

      if (!humanActions || !humanActions.canSendSignal) {
        if ($('signals-popover')) $('signals-popover').hidden = true;
      }

      this._renderActionBar(state, h, humanActions);
    }

    _renderHumanHand(handEl, player, h, acts, dealAnim) {
      const canPlay = acts && acts.canPlayCard;
      const inFerro = h && h.isMaoDeFerro;

      player.hand.forEach((card, idx) => {
        const slot = document.createElement('div');
        slot.className = 'card-slot' + (canPlay ? ' playable' : ' disabled');
        if (this.hideMode && canPlay) slot.classList.add('hide-mode-ready');
        if (dealAnim) {
          slot.classList.add('just-dealt');
          slot.style.animationDelay = `${idx * 90}ms`;
        }

        const isManilha = !inFerro && h && D.isManilhaCard(card, h);
        const is4OuroHighlight = !inFerro && acts && acts.canUseFourOuro && D.isFourOuro(card);

        slot.appendChild(SVG.createCardElement(card, {
          faceDown: inFerro,
          size: 'normal',
          isManilha,
          isFourOuroHighlight: is4OuroHighlight,
        }));

        if (inFerro) {
          const rib = document.createElement('span');
          rib.className = 'card-ribbon ouro4';
          rib.textContent = 'NO ESCURO';
          slot.appendChild(rib);
        } else if (isManilha) {
          const rib = document.createElement('span');
          rib.className = 'card-ribbon manilha';
          rib.textContent = 'MANILHA';
          slot.appendChild(rib);
        } else if (is4OuroHighlight) {
          const rib = document.createElement('span');
          rib.className = 'card-ribbon ouro4';
          rib.textContent = '4 DE OURO';
          slot.appendChild(rib);
        }

        if (canPlay) {
          slot.addEventListener('click', () => {
            this.lastHumanCardRect = this.getCenterRect(slot);
            const hide = this.hideMode && acts.canHideCard;
            this.hideMode = false;
            if (this.cb.onPlayCard) this.cb.onPlayCard(idx, hide);
          });
        }

        handEl.appendChild(slot);
      });
    }

    _renderTrickMat(state, h) {
      ['north', 'south', 'east', 'west'].forEach((pos) => { $(`trick-slot-${pos}`).innerHTML = ''; });
      if (!h || !h.trickCards.length) return;

      const isTrickEnd = state.phase === 'trick_end';
      const winnerSeat = isTrickEnd ? h.lastTrickWinnerSeat : null;

      h.trickCards.forEach((tc) => {
        const p = state.players[tc.seat];
        if (!p) return;
        const slot = $(`trick-slot-${p.pos}`);
        if (!slot) return;

        const isWinner = winnerSeat !== null && winnerSeat === tc.seat;
        const isLoser = winnerSeat !== null && winnerSeat !== tc.seat;

        const wrap = document.createElement('div');
        wrap.className = 'trick-card-wrap' + (isWinner ? ' winner-glow' : '') + (isLoser ? ' loser-dim' : '');
        wrap.appendChild(SVG.createCardElement(tc.card, {
          faceDown: tc.isHidden, size: 'trick', isManilha: !tc.isHidden && tc.isManilha, hiddenBadge: tc.isHidden,
        }));

        const tag = document.createElement('span');
        tag.className = 'trick-player-tag';
        tag.textContent = p.name.split(' ')[0];
        wrap.appendChild(tag);

        if (isWinner) {
          const winRib = document.createElement('span');
          winRib.className = 'trick-win-ribbon';
          winRib.textContent = '★ VENCEU';
          wrap.appendChild(winRib);
        }
        slot.appendChild(wrap);
      });
    }

    _renderLegend(settings) {
      const items = $('legend-items');
      const title = $('legend-title');
      if (settings.manilhaMode === 'gauderio') {
        title.textContent = 'Manilhas Fixas (Gaudério)';
        items.innerHTML = '1♠ &gt; 1♣ &gt; 7♠ &gt; 7♦';
      } else {
        title.textContent = 'Desempate Manilhas';
        const preset = C.SUIT_ORDER_PRESETS[settings.suitOrderPreset];
        if (preset) {
          items.innerHTML = preset.asc.slice().reverse().map((s) => `${C.SUIT_META[s].symbol} ${C.SUIT_META[s].name}`).join(' &gt; ');
        }
      }
    }

    _buildStatusText(state, h) {
      if (state.phase === 'lobby') return 'Configure a mesa e inicie a partida';
      if (state.phase === 'cutting_deck' && h) {
        const cutter = state.players[h.cutterSeat];
        const dealer = state.players[state.dealerSeat];
        return `${dealer ? dealer.name : ''} embaralhou • ${cutter && cutter.pos === 'south' ? 'Sua vez de cortar o baralho no meio!' : `${cutter ? cutter.name : ''} está cortando o baralho...`}`;
      }
      if (state.phase === 'dealing') return 'Embaralhando e distribuindo as cartas...';
      if (!h) return '';
      if (state.phase === 'mao11_decision') {
        return `Mão de 11! ${h.mao11Team === 0 ? 'Sua dupla está' : 'Adversários estão'} decidindo se jogam (vale 3)...`;
      }
      if (state.phase === 'awaiting_bet' && h.pendingBet) {
        return `${state.players[h.pendingBet.callerSeat].name} pediu ${h.pendingBet.betName.toUpperCase()} (${h.pendingBet.proposedStake} tentos)!`;
      }
      if (state.phase === 'awaiting_envido' && h.pendingEnvido) {
        return `${state.players[h.pendingEnvido.callerSeat].name} cantou ${h.pendingEnvido.label}`;
      }
      if (state.phase === 'trick_end') {
        const lastRes = h.trickResults[h.trickResults.length - 1];
        if (lastRes === 'tie') return 'Empachou!';
        const w = state.players[h.lastTrickWinnerSeat];
        return `${w ? w.name : ''} venceu a ${h.roundIndex + 1}ª rodada!`;
      }
      if (state.phase === 'hand_end') return 'Preparando próxima mão...';
      if (state.phase === 'match_end') return 'Partida encerrada!';
      const curr = state.players[h.currentSeat];
      const prefix = h.isMaoDeFerro ? 'MÃO DE FERRO • ' : `${h.roundIndex + 1}ª rodada • `;
      return `${prefix}Vez de ${curr ? (curr.pos === 'south' ? 'você' : curr.name) : ''}`;
    }

    _renderHistory(state) {
      const list = $('history-list');
      if (!state.history.length) {
        list.innerHTML = '<p class="history-empty">Nenhuma jogada registrada ainda.</p>';
        return;
      }
      list.innerHTML = state.history.slice(0, 25).map((item) => `<div class="history-item ${item.kind}">${item.text}</div>`).join('');
    }

    _renderActionBar(state, h, acts) {
      const promptEl = $('action-prompt');
      const btnsEl = $('action-buttons');
      btnsEl.innerHTML = '';
      if (!h || !acts) {
        promptEl.textContent = '';
        return;
      }

      const addBtn = (label, cls, onClick, disabled = false) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `act-btn ${cls}`;
        b.textContent = label;
        b.disabled = disabled;
        b.addEventListener('click', () => {
          if (Truco.Audio) Truco.Audio.playButton();
          onClick();
        });
        btnsEl.appendChild(b);
      };

      const appendSignalToggleBtn = () => {
        if (!acts.canSendSignal) return;
        const pop = $('signals-popover');
        const isOpen = pop && !pop.hidden;
        addBtn('😉 Sinais', `signal-btn${isOpen ? ' active' : ''}`, () => {
          if (!pop) return;
          pop.hidden = !pop.hidden;
          this._renderActionBar(state, h, acts);
        });
      };

      // Corte do Baralho
      if (acts.canCutDeck) {
        const partner = state.players[h.cutterPartnerSeat];
        promptEl.textContent = 'Corte do baralho — escolha o destino da carta:';
        addBtn(`🤝 Passar p/ ${partner ? partner.name.split(' ')[0] : 'Dupla'}`, 'special', () => {
          if (this.cb.onCutDeckDecision) this.cb.onCutDeckDecision('pass');
        });
        addBtn('✋ Ficar pra Mim', 'accept', () => {
          if (this.cb.onCutDeckDecision) this.cb.onCutDeckDecision('keep');
        });
        addBtn('✂️ Cortar Seco', 'hide-card', () => {
          if (this.cb.onCutDeckDecision) this.cb.onCutDeckDecision('skip');
        });
        return;
      }

      // Mão de 11
      if (acts.canDecideMao11) {
        promptEl.textContent = 'Mão de 11! Jogar valendo 3?';
        addBtn('✓ Jogar (vale 3)', 'accept', () => this.cb.onMao11Decision(true));
        addBtn('✕ Correr (+1 p/ Eles)', 'fold', () => this.cb.onMao11Decision(false));
        appendSignalToggleBtn();
        return;
      }

      // Responder Truco / Seis / Nove / Doze
      if (acts.canRespondBet && h.pendingBet) {
        const pb = h.pendingBet;
        promptEl.textContent = h.revealPartnerCards
          ? `Pediram ${pb.betName.toUpperCase()} (${pb.proposedStake})! 👀 Veja as cartas da dupla no topo:`
          : `Pediram ${pb.betName.toUpperCase()} (${pb.proposedStake})!`;
        addBtn(`✓ Aceitar (${pb.proposedStake})`, 'accept', () => this.cb.onBetResponse('accept'));
        if (acts.betOptions.raise) {
          addBtn(`🔥 ${acts.betOptions.raiseName.toUpperCase()} (${acts.betOptions.raiseValue})`, 'truco', () => this.cb.onBetResponse('raise'));
        }
        addBtn(`✕ Correr (Eles +${pb.previousStake})`, 'fold', () => this.cb.onBetResponse('fold'));
        appendSignalToggleBtn();
        return;
      }

      // Responder Envido / Flor
      if (acts.canRespondEnvido && h.pendingEnvido) {
        const pe = h.pendingEnvido;
        promptEl.textContent = `${pe.label}`;
        if (pe.type === 'flor') {
          addBtn('🌹 Contra-Flor (6)', 'flor', () => this.cb.onEnvidoResponse('contra_flor'));
          addBtn('✕ Correr (3)', 'fold', () => this.cb.onEnvidoResponse('fold'));
        } else {
          addBtn(`✓ Aceitar (${pe.totalPoints || pe.proposedPoints})`, 'accept', () => this.cb.onEnvidoResponse('accept'));
          if (pe.type === 'envido') addBtn('Real Envido', 'envido', () => this.cb.onEnvidoResponse('real_envido'));
          if (pe.canRaise) addBtn('Falta Envido', 'envido', () => this.cb.onEnvidoResponse('falta_envido'));
          addBtn(`✕ Correr (${pe.previousPoints})`, 'fold', () => this.cb.onEnvidoResponse('fold'));
        }
        appendSignalToggleBtn();
        return;
      }

      // Jogada normal do humano
      if (acts.canPlayCard) {
        promptEl.textContent = this.hideMode
          ? 'Clique na carta para jogar ESCONDIDA:'
          : h.isMaoDeFerro
            ? 'Mão de Ferro! Escolha uma carta no escuro:'
            : 'Sua vez — escolha uma carta:';

        if (acts.canUseFourOuro) {
          addBtn('✨ Trocar Coringa (Descarta 4♦)', 'special', () => this.cb.onUseFourOuro());
        }
        if (acts.canCallTruco) {
          addBtn(`🔥 ${acts.nextBetName.toUpperCase()} (${acts.nextBetValue})`, 'truco', () => this.cb.onCallTruco());
        }
        if (acts.canHideCard) {
          addBtn(
            this.hideMode ? '🙈 Cancelar Esconder' : '🙈 Esconder Carta',
            `hide-card${this.hideMode ? ' active' : ''}`,
            () => {
              this.hideMode = !this.hideMode;
              if (this.cb.onRefresh) this.cb.onRefresh();
            }
          );
        }
        if (acts.canCallFlor) addBtn('🌹 Flor', 'flor', () => this.cb.onCallEnvido('flor'));
        if (acts.canCallEnvido) {
          addBtn('Envido', 'envido', () => this.cb.onCallEnvido('envido'));
          addBtn('Real Envido', 'envido', () => this.cb.onCallEnvido('real_envido'));
          addBtn('Falta Envido', 'envido', () => this.cb.onCallEnvido('falta_envido'));
        }
        appendSignalToggleBtn();
        return;
      }

      promptEl.textContent = this._buildStatusText(state, h);
      appendSignalToggleBtn();
    }
  }

  Truco.GameUI = GameUI;
})(window);