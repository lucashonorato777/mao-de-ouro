/* =========================================================================
   Mão de Ouro — Motor de Estado e Regras
   - 4 de Ouro: descarta o 4 de Ouro, compra nova carta do monte e troca o coringa
   - Corte no Meio: olha 1 carta e passa p/ dupla, fica com ela ou corta seco
   - Truco em 2v2: revela as cartas do parceiro para consulta
   - Sinais de Mesa: gestos visíveis para todos na roda
   ========================================================================= */
(function (root) {
  const Truco = (root.Truco = root.Truco || {});
  const C = Truco.Constants;
  const D = Truco.Deck;

  class GameEngine {
    constructor(onEvent) {
      this.onEvent = typeof onEvent === 'function' ? onEvent : () => { };
      this.settings = Object.assign({}, C.DEFAULT_SETTINGS);
      this.quedas = [0, 0];
      this.sessionToken = 0;
      this.stats = this._createEmptyStats();
      this.state = this._createEmptyState();
    }

    _createEmptyStats() {
      return {
        handsPlayed: 0,
        handsWonUs: 0,
        trucosWonUs: 0,
        fourOuroUsed: 0,
        handsWonByTeam: [0, 0],
        trucosWonByTeam: [0, 0],
        fourOuroByTeam: [0, 0],
      };
    }

    getTeamStats(team) {
      const t = team === 1 ? 1 : 0;
      return {
        handsPlayed: this.stats.handsPlayed,
        handsWonUs: this.stats.handsWonByTeam[t] || 0,
        trucosWonUs: this.stats.trucosWonByTeam[t] || 0,
        fourOuroUsed: this.stats.fourOuroByTeam[t] || 0,
      };
    }

    _createEmptyState() {
      return {
        phase: 'lobby',
        players: [],
        scores: [0, 0],
        dealerSeat: 0,
        handNumber: 0,
        hand: null,
        history: [],
        lastWinnerTeam: null,
      };
    }

    _emit(type, payload = {}) { this.onEvent(type, payload, this.state); }

    _log(text, kind = 'info') {
      this.state.history.unshift({
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        text,
        kind,
        round: this.state.hand ? this.state.hand.roundIndex + 1 : 0,
      });
      if (this.state.history.length > 40) this.state.history.pop();
    }

    updateSettings(partial) {
      this.settings = Object.assign({}, this.settings, partial);
      if (this.settings.manilhaMode !== 'gauderio') this.settings.enableEnvidoFlor = false;
    }

    setCustomSlots(slots) { this.customSlots = slots || null; }

    _buildPlayers() {
      const name = (this.settings.playerName || 'Você').trim() || 'Você';
      const avatar = this.settings.playerAvatar || '😎';

      if (Array.isArray(this.customSlots) && this.customSlots.length >= 2) {
        const is1v1 = this.settings.gameMode === '1v1' || this.customSlots.length === 2;
        const posMap = is1v1 ? ['south', 'north'] : ['south', 'east', 'north', 'west'];
        const count = is1v1 ? 2 : 4;
        const players = [];
        for (let i = 0; i < count; i++) {
          const sl = this.customSlots[i] || {};
          const team = i % 2;
          players.push({
            seat: i, team, pos: posMap[i],
            name: sl.name || `Jogador ${i + 1}`,
            role: sl.role || (team === 0 ? 'Time A' : 'Time B'),
            avatar: sl.avatar || '🧌',
            isHuman: !!sl.isHuman,
            isRemoteHuman: !!sl.isRemoteHuman,
            botProfileId: sl.botProfileId || null,
            connected: sl.connected !== undefined ? !!sl.connected : !!sl.isHuman,
            hand: [], playedCount: 0,
          });
        }
        return players;
      }

      if (this.settings.gameMode === '1v1') {
        const [opp] = C.pickMemeBots(1, [], true);
        return [
          { seat: 0, team: 0, pos: 'south', name, role: 'Você', avatar, isHuman: true, botProfileId: null, connected: true, hand: [], playedCount: 0 },
          { seat: 1, team: 1, pos: 'north', name: opp.name, role: 'Adversário', avatar: opp.avatar, isHuman: false, botProfileId: opp.id, connected: false, hand: [], playedCount: 0 },
        ];
      }
      const [botEast, botPartner, botWest] = C.pickMemeBots(3, [], true);
      return [
        { seat: 0, team: 0, pos: 'south', name, role: 'Você (Nós)', avatar, isHuman: true, botProfileId: null, connected: true, hand: [], playedCount: 0 },
        { seat: 1, team: 1, pos: 'east', name: botEast.name, role: 'Adversário', avatar: botEast.avatar, isHuman: false, botProfileId: botEast.id, connected: false, hand: [], playedCount: 0 },
        { seat: 2, team: 0, pos: 'north', name: botPartner.name, role: 'Parceiro', avatar: botPartner.avatar, isHuman: false, botProfileId: botPartner.id, connected: false, hand: [], playedCount: 0 },
        { seat: 3, team: 1, pos: 'west', name: botWest.name, role: 'Adversário', avatar: botWest.avatar, isHuman: false, botProfileId: botWest.id, connected: false, hand: [], playedCount: 0 },
      ];
    }

    replacePlayerWithBot(seat, botProfile) {
      const p = this.state && this.state.players && this.state.players[seat];
      if (!p || !botProfile) return false;
      const oldName = p.name;
      p.isHuman = false;
      p.isRemoteHuman = false;
      p.connected = false;
      p.name = botProfile.name;
      p.avatar = botProfile.avatar;
      p.botProfileId = botProfile.id;
      this._log(`${oldName} saiu da mesa — ${botProfile.name} assumiu a cadeira!`, 'special');
      this._emit('player_replaced_by_bot', { seat, oldName, botProfile });
      return true;
    }

    startMatch(newSettings) {
      if (newSettings) this.updateSettings(newSettings);
      this.sessionToken++;
      const players = this._buildPlayers();
      this.stats = this._createEmptyStats();

      this.state = {
        phase: 'dealing',
        players,
        scores: [0, 0],
        dealerSeat: Math.floor(Math.random() * players.length),
        handNumber: 0,
        hand: null,
        history: [],
        lastWinnerTeam: null,
      };

      this._emit('match_start', { token: this.sessionToken });
      return this.startHand();
    }

    returnToLobby() {
      this.sessionToken++;
      this.state.phase = 'lobby';
      this._emit('lobby_open');
    }

    startHand() {
      const s = this.state;
      const n = s.players.length;
      s.handNumber++;
      s.dealerSeat = (s.dealerSeat + 1) % n;
      const maoSeat = (s.dealerSeat + 1) % n;
      const cutterSeat = (s.dealerSeat - 1 + n) % n;
      const partnerSeat = (cutterSeat + 2) % n;

      const deck = D.shuffleDeck(D.createDeck());
      for (const p of s.players) {
        p.hand = [];
        p.playedCount = 0;
      }

      const threshold = this.settings.targetScore - 1;
      const t0At = s.scores[0] === threshold;
      const t1At = s.scores[1] === threshold;
      const isBothAt11 = t0At && t1At;
      const isMaoDeFerro = isBothAt11 && !!this.settings.enableMaoDeFerro;
      const isMaoDe11 = !isBothAt11 && (t0At || t1At);
      const mao11Team = isMaoDe11 ? (t0At ? 0 : 1) : null;

      s.history = [];

      const canCutAndPass = n === 4 && this.settings.enableCutPassCard !== false && !isMaoDeFerro;

      if (canCutAndPass) {
        const midIdx = Math.floor(deck.length / 2);
        const peekCard = deck.splice(midIdx, 1)[0];

        s.hand = {
          manilhaMode: this.settings.manilhaMode,
          suitOrderPreset: this.settings.suitOrderPreset,
          remainingDeck: deck,
          vira: null,
          manilhaRank: null,
          maoSeat,
          cutterSeat,
          cutterPartnerSeat: partnerSeat,
          cutPeekCard: peekCard,
          trickStarterSeat: maoSeat,
          currentSeat: maoSeat,
          roundIndex: 0,
          trickCards: [],
          trickResults: [],
          lastTrickWinnerSeat: null,
          stake: 1,
          lastRaiserTeam: null,
          pendingBet: null,
          pendingEnvido: null,
          envidoResolved: false,
          florUsed: false,
          fourOuroUsed: false,
          isMaoDe11,
          mao11Team,
          isMaoDeFerro,
          isBothAt11,
          revealPartnerCards: false,
          revealPartnerReason: null,
          firstCardPlayed: false,
        };

        s.phase = 'cutting_deck';
        this._log(`${s.players[s.dealerSeat].name} embaralhou • ${s.players[cutterSeat].name} vai cortar o baralho.`, 'info');
        this._emit('cut_deck_ready', {
          token: this.sessionToken,
          dealerSeat: s.dealerSeat,
          cutterSeat,
          partnerSeat,
          peekCard,
        });
        return s.hand;
      }

      return this._dealCardsFromDeck(deck, null);
    }

    resolveCutDeck(seat, action) {
      const s = this.state;
      const h = s.hand;
      if (s.phase !== 'cutting_deck' || !h || h.cutterSeat !== seat) return false;

      const cutter = s.players[seat];
      const partner = s.players[h.cutterPartnerSeat];
      const card = h.cutPeekCard;
      const deck = h.remainingDeck;
      let preAssigned = null;

      if (action === 'pass' && card) {
        preAssigned = { targetSeat: partner.seat, card, mode: 'pass' };
        this._log(`${cutter.name} cortou no meio, olhou uma carta e passou para ${partner.name}!`, 'special');
      } else if (action === 'keep' && card) {
        preAssigned = { targetSeat: cutter.seat, card, mode: 'keep' };
        this._log(`${cutter.name} cortou o baralho, olhou uma carta e ficou com ela!`, 'special');
      } else {
        if (card) {
          const insertAt = Math.floor(Math.random() * (deck.length + 1));
          deck.splice(insertAt, 0, card);
        }
        this._log(`${cutter.name} cortou o baralho seco.`, 'info');
      }

      h.cutPeekCard = null;
      this._emit('cut_deck_resolved', { cutterSeat: seat, partnerSeat: partner.seat, action, card });
      this._dealCardsFromDeck(deck, preAssigned);
      return true;
    }

    _dealCardsFromDeck(deck, preAssigned) {
      const s = this.state;
      const n = s.players.length;
      const maoSeat = (s.dealerSeat + 1) % n;

      for (const p of s.players) {
        p.hand = [];
        p.playedCount = 0;
      }

      if (preAssigned && preAssigned.card) {
        s.players[preAssigned.targetSeat].hand.push(preAssigned.card);
      }

      for (let r = 0; r < 3; r++) {
        for (let offset = 1; offset <= n; offset++) {
          const seatIdx = (s.dealerSeat + offset) % n;
          if (s.players[seatIdx].hand.length < 3) {
            s.players[seatIdx].hand.push(deck.pop());
          }
        }
      }

      let vira = null;
      let manilhaRank = null;
      if (this.settings.manilhaMode === 'catarinense') {
        vira = deck.pop();
        manilhaRank = D.getManilhaRankFromVira(vira);
      }

      const threshold = this.settings.targetScore - 1;
      const t0At = s.scores[0] === threshold;
      const t1At = s.scores[1] === threshold;
      const isBothAt11 = t0At && t1At;
      const isMaoDeFerro = isBothAt11 && !!this.settings.enableMaoDeFerro;
      const isMaoDe11 = !isBothAt11 && (t0At || t1At);
      const mao11Team = isMaoDe11 ? (t0At ? 0 : 1) : null;

      s.hand = Object.assign(s.hand || {}, {
        manilhaMode: this.settings.manilhaMode,
        suitOrderPreset: this.settings.suitOrderPreset,
        remainingDeck: deck,
        vira,
        manilhaRank,
        maoSeat,
        cutPeekCard: null,
        cutPreAssigned: preAssigned,
        trickStarterSeat: maoSeat,
        currentSeat: maoSeat,
        roundIndex: 0,
        trickCards: [],
        trickResults: [],
        lastTrickWinnerSeat: null,
        stake: 1,
        lastRaiserTeam: null,
        pendingBet: null,
        pendingEnvido: null,
        envidoResolved: false,
        florUsed: false,
        fourOuroUsed: false,
        isMaoDe11,
        mao11Team,
        isMaoDeFerro,
        isBothAt11,
        revealPartnerCards: isMaoDe11 && mao11Team === 0 && n === 4,
        revealPartnerReason: isMaoDe11 && mao11Team === 0 && n === 4 ? 'mao11' : null,
        firstCardPlayed: false,
      });

      const teamLabel = (t) => (Array.isArray(this.customSlots) ? (t === 0 ? 'Time A' : 'Time B') : (t === 0 ? 'Nós' : 'Eles'));
      const handTag = isMaoDeFerro
        ? 'MÃO DE FERRO (no escuro!)'
        : isBothAt11
          ? `Decisão ${threshold} × ${threshold} (sem truco)`
          : isMaoDe11
            ? `Mão de 11 (${teamLabel(mao11Team)})`
            : `Mão #${s.handNumber}`;

      this._log(
        `${handTag} — Mão: ${s.players[maoSeat].name}` +
        (vira ? ` • Vira: ${D.getCardLabel(vira)} (Manilha: ${D.getManilhaLabel(s.hand)})` : ' • Manilhas Fixas'),
        'info'
      );

      s.phase = 'dealing';
      this._emit('hand_dealt', { token: this.sessionToken, vira, isMaoDe11, isMaoDeFerro, mao11Team, preAssigned });
      return s.hand;
    }

    _syncPartnerPeekState() {
      const s = this.state;
      const h = s.hand;
      if (!h) return;
      if (s.players.length !== 4 || h.isMaoDeFerro) {
        h.revealPartnerCards = false;
        h.revealPartnerReason = null;
        return;
      }
      if (s.phase === 'mao11_decision' && h.isMaoDe11 && h.mao11Team === 0) {
        h.revealPartnerCards = true;
        h.revealPartnerReason = 'mao11';
        return;
      }
      if (
        s.phase === 'awaiting_bet' &&
        h.pendingBet &&
        h.pendingBet.targetTeam === 0 &&
        this.settings.enableTrucoPartnerPeek !== false
      ) {
        h.revealPartnerCards = true;
        h.revealPartnerReason = 'truco';
        return;
      }
      h.revealPartnerCards = false;
      h.revealPartnerReason = null;
    }

    finishDealing() {
      const s = this.state;
      if (!s.hand || s.phase !== 'dealing') return;
      if (s.hand.isMaoDe11) {
        s.phase = 'mao11_decision';
        const teamHumans = s.players.filter((p) => p.team === s.hand.mao11Team && p.isHuman);
        const deciderSeat = teamHumans.length > 0 ? teamHumans[0].seat : s.players.find((p) => p.team === s.hand.mao11Team).seat;
        s.hand.mao11DeciderSeat = deciderSeat;
        this._syncPartnerPeekState();
        this._emit('phase_changed', { phase: s.phase, deciderSeat });
      } else {
        s.phase = 'playing';
        this._syncPartnerPeekState();
        this._emit('phase_changed', { phase: s.phase, currentSeat: s.hand.currentSeat });
      }
    }

    sendSignal(seat, signalId) {
      const s = this.state;
      const h = s.hand;
      if (!h || s.players.length !== 4 || this.settings.enableSignals === false) return false;
      if (!['playing', 'awaiting_bet', 'mao11_decision', 'awaiting_envido'].includes(s.phase)) return false;

      const p = s.players[seat];
      const sig = (C.TABLE_SIGNALS || []).find((x) => x.id === signalId);
      if (!p || !sig) return false;

      this._log(`${p.name} fez sinal na mesa: ${sig.gesture}`, 'special');
      this._emit('signal_sent', { seat, team: p.team, signal: sig });
      return true;
    }

    respondMao11(team, play) {
      const s = this.state;
      if (s.phase !== 'mao11_decision' || !s.hand || s.hand.mao11Team !== team) return false;
      const pName = Array.isArray(this.customSlots) ? (team === 0 ? 'Time A' : 'Time B') : (team === 0 ? 'Nós' : 'Eles');
      if (play) {
        s.hand.stake = 3;
        s.phase = 'playing';
        this._syncPartnerPeekState();
        this._log(`${pName} aceitaram jogar a Mão de 11 (valendo 3 tentos)!`, 'bet');
        this._emit('mao11_result', { team, play: true });
        this._emit('phase_changed', { phase: s.phase, currentSeat: s.hand.currentSeat });
      } else {
        this._syncPartnerPeekState();
        this._log(`${pName} correram da Mão de 11. Adversário ganha 1 tento.`, 'bet');
        this._emit('mao11_result', { team, play: false });
        this._finishHand(1 - team, 1, 'fold_mao11');
      }
      return true;
    }

    getAvailableActions(seat) {
      const s = this.state;
      const h = s.hand;
      const empty = {
        canCutDeck: false,
        cutPeekCard: null,
        canSendSignal: false,
        canPlayCard: false,
        canHideCard: false,
        canCallTruco: false,
        nextBetValue: null,
        nextBetName: '',
        canUseFourOuro: false,
        canRespondBet: false,
        betOptions: { accept: false, fold: false, raise: false, raiseValue: null, raiseName: '' },
        canCallEnvido: false,
        canCallRealEnvido: false,
        canCallFaltaEnvido: false,
        canCallFlor: false,
        canRespondEnvido: false,
        canDecideMao11: false,
      };
      if (!h) return empty;
      const p = s.players[seat];
      if (!p) return empty;

      const signalAllowed =
        s.players.length === 4 &&
        this.settings.enableSignals !== false &&
        ['playing', 'awaiting_bet', 'mao11_decision', 'awaiting_envido'].includes(s.phase);

      if (s.phase === 'cutting_deck') {
        if (h.cutterSeat === seat) return Object.assign(empty, { canCutDeck: true, cutPeekCard: h.cutPeekCard });
        return empty;
      }

      if (s.phase === 'mao11_decision') {
        if (h.mao11Team === p.team && h.mao11DeciderSeat === seat) {
          return Object.assign(empty, { canDecideMao11: true, canSendSignal: signalAllowed });
        }
        return Object.assign(empty, { canSendSignal: signalAllowed });
      }

      if (s.phase === 'awaiting_bet' && h.pendingBet) {
        if (h.pendingBet.responderSeat === seat) {
          const next = this._getNextBetStep(h.pendingBet.proposedStake);
          return Object.assign(empty, {
            canSendSignal: signalAllowed,
            canRespondBet: true,
            betOptions: {
              accept: true,
              fold: true,
              raise: !!next,
              raiseValue: next ? next.value : null,
              raiseName: next ? next.name : '',
            },
          });
        }
        return Object.assign(empty, { canSendSignal: signalAllowed });
      }

      if (s.phase === 'awaiting_envido' && h.pendingEnvido) {
        if (h.pendingEnvido.responderSeat === seat) {
          return Object.assign(empty, { canRespondEnvido: true, canSendSignal: signalAllowed });
        }
        return Object.assign(empty, { canSendSignal: signalAllowed });
      }

      if (s.phase === 'playing' && h.currentSeat === seat && p.hand.length > 0) {
        const nextBet = this._getNextBetStep(h.stake);
        const canCallTruco = !h.isMaoDe11 && !h.isBothAt11 && !h.isMaoDeFerro && !!nextBet && h.lastRaiserTeam !== p.team;
        const minDeckNeeded = this.settings.fourOuroMode === 'direct' ? 0 : 2;
        const canUseFourOuro =
          this.settings.manilhaMode === 'catarinense' &&
          this.settings.enableFourOuro &&
          !h.fourOuroUsed &&
          !h.isMaoDeFerro &&
          p.playedCount === 0 &&
          p.hand.some((c) => D.isFourOuro(c)) &&
          h.remainingDeck.length >= minDeckNeeded;

        const canHideCard = h.roundIndex >= 1 && !h.isMaoDeFerro;
        const envidoBaseAllowed =
          this.settings.manilhaMode === 'gauderio' &&
          this.settings.enableEnvidoFlor &&
          !h.isMaoDe11 &&
          !h.isMaoDeFerro &&
          h.roundIndex === 0 &&
          p.playedCount === 0 &&
          !h.envidoResolved &&
          !h.florUsed;

        return Object.assign(empty, {
          canSendSignal: signalAllowed,
          canPlayCard: true,
          canHideCard,
          canCallTruco,
          nextBetValue: nextBet ? nextBet.value : null,
          nextBetName: nextBet ? nextBet.name : '',
          canUseFourOuro,
          canCallEnvido: envidoBaseAllowed,
          canCallRealEnvido: envidoBaseAllowed,
          canCallFaltaEnvido: envidoBaseAllowed,
          canCallFlor: envidoBaseAllowed && D.hasFlor(p.hand),
        });
      }

      return Object.assign(empty, { canSendSignal: signalAllowed });
    }

    _getNextBetStep(currentValue) {
      const idx = C.BET_STEPS.findIndex((b) => b.value === currentValue);
      if (idx === -1 || idx >= C.BET_STEPS.length - 1) return null;
      return C.BET_STEPS[idx + 1];
    }

    // ---- 4 de Ouro: Descarta o 4 de Ouro, compra nova carta pra mão e vira novo coringa ----
    useFourOuro(seat) {
      const s = this.state;
      const h = s.hand;
      const acts = this.getAvailableActions(seat);
      if (!acts.canUseFourOuro) return false;

      const p = s.players[seat];
      const idx = p.hand.findIndex((c) => D.isFourOuro(c));
      if (idx === -1) return false;

      const oldVira = h.vira;
      const discardedFour = p.hand[idx];
      let newVira = null;
      let replacementCard = null;
      const mode = this.settings.fourOuroMode;

      if (mode === 'direct') {
        p.hand[idx] = oldVira;
        replacementCard = oldVira;
        newVira = discardedFour;
      } else {
        if (h.remainingDeck.length < 2) return false;
        replacementCard = h.remainingDeck.pop();
        newVira = h.remainingDeck.pop();
        p.hand[idx] = replacementCard;
      }

      h.vira = newVira;
      h.manilhaRank = D.getManilhaRankFromVira(newVira);
      h.fourOuroUsed = true;
      this.stats.fourOuroByTeam[p.team] = (this.stats.fourOuroByTeam[p.team] || 0) + 1;
      if (p.team === 0) this.stats.fourOuroUsed++;

      const desc =
        mode === 'direct'
          ? `${p.name} trocou o 4 de Ouro pela vira (${D.getCardLabel(oldVira)}). Nova vira: ${D.getCardLabel(newVira)} → Manilha: ${D.getManilhaLabel(h)}!`
          : `${p.name} descartou o 4 de Ouro, comprou nova carta do monte e trocou o coringa para ${D.getCardLabel(newVira)} → Manilha: ${D.getManilhaLabel(h)}!`;

      this._log(desc, 'special');
      this._emit('four_ouro', {
        seat, mode, oldVira, newVira, discardedFour, replacementCard,
        replacedIndex: idx, manilhaLabel: D.getManilhaLabel(h),
      });
      return true;
    }

    playCard(seat, cardIndex, isHidden = false) {
      const s = this.state;
      const h = s.hand;
      const acts = this.getAvailableActions(seat);
      if (!acts.canPlayCard) return false;

      const p = s.players[seat];
      if (cardIndex < 0 || cardIndex >= p.hand.length) return false;

      const effectiveHidden = isHidden && acts.canHideCard;
      const card = p.hand.splice(cardIndex, 1)[0];
      p.playedCount++;
      h.firstCardPlayed = true;

      const strength = D.getCardStrength(card, h, effectiveHidden);
      const isManilha = !effectiveHidden && D.isManilhaCard(card, h);

      h.trickCards.push({ seat, team: p.team, card, isHidden: effectiveHidden, strength, isManilha });

      const label = effectiveHidden ? 'uma carta escondida' : D.getCardLabel(card) + (isManilha ? ' ★' : '');
      this._log(`${p.name} jogou ${label}.`, 'info');
      this._emit('card_played', { seat, card, isHidden: effectiveHidden, isManilha, strength });

      if (h.trickCards.length === s.players.length) this._resolveTrick();
      else {
        h.currentSeat = (h.currentSeat + 1) % s.players.length;
        this._emit('turn_changed', { currentSeat: h.currentSeat });
      }
      return true;
    }

    callTruco(seat) {
      const s = this.state;
      const h = s.hand;
      const acts = this.getAvailableActions(seat);
      if (!acts.canCallTruco) return false;

      const caller = s.players[seat];
      const nextStep = this._getNextBetStep(h.stake);
      const targetTeam = 1 - caller.team;
      const responderSeat = this._pickResponderSeat(seat, targetTeam);

      h.pendingBet = {
        callerSeat: seat, callerTeam: caller.team, targetTeam, responderSeat,
        previousStake: h.stake, proposedStake: nextStep.value, betName: nextStep.name, callLabel: nextStep.callLabel,
      };
      s.phase = 'awaiting_bet';
      this._syncPartnerPeekState();

      const targetHasHuman = s.players.some((pl) => pl.team === targetTeam && pl.isHuman);
      const peekNote = targetHasHuman && s.players.length === 4 && this.settings.enableTrucoPartnerPeek !== false && !h.isMaoDeFerro
        ? ' (Cartas da dupla abertas p/ consulta!)'
        : '';
      this._log(`${caller.name} pediu ${nextStep.name.toUpperCase()} (${nextStep.value} tentos)!${peekNote}`, 'bet');
      this._emit('bet_called', {
        seat, team: caller.team, betName: nextStep.name, callLabel: nextStep.callLabel,
        proposedStake: nextStep.value, responderSeat,
      });
      return true;
    }

    respondBet(seat, action) {
      const s = this.state;
      const h = s.hand;
      if (s.phase !== 'awaiting_bet' || !h.pendingBet || h.pendingBet.responderSeat !== seat) return false;

      const pb = h.pendingBet;
      const responder = s.players[seat];

      if (action === 'accept') {
        h.stake = pb.proposedStake;
        h.lastRaiserTeam = pb.callerTeam;
        h.pendingBet = null;
        s.phase = 'playing';
        this._syncPartnerPeekState();
        this._log(`${responder.name} aceitou! Mão agora vale ${h.stake} tentos.`, 'bet');
        this._emit('bet_accepted', { seat, stake: h.stake });
        this._emit('phase_changed', { phase: s.phase, currentSeat: h.currentSeat });
        return true;
      }

      if (action === 'fold') {
        const winnerTeam = pb.callerTeam;
        const pts = pb.previousStake;
        h.pendingBet = null;
        this._syncPartnerPeekState();
        const winLabel = Array.isArray(this.customSlots)
          ? (winnerTeam === 0 ? 'Time A ganhou' : 'Time B ganhou')
          : (winnerTeam === 0 ? 'Nós ganhamos' : 'Eles ganharam');
        this._log(`${responder.name} correu! ${winLabel} ${pts} tento(s).`, 'bet');
        this._emit('bet_folded', { seat, winnerTeam, points: pts });
        this._finishHand(winnerTeam, pts, 'fold');
        return true;
      }

      if (action === 'raise') {
        const nextStep = this._getNextBetStep(pb.proposedStake);
        if (!nextStep) return false;
        const newTargetTeam = pb.callerTeam;
        const newResponderSeat = this._pickResponderSeat(seat, newTargetTeam);
        h.stake = pb.proposedStake;
        h.pendingBet = {
          callerSeat: seat, callerTeam: responder.team, targetTeam: newTargetTeam, responderSeat: newResponderSeat,
          previousStake: pb.proposedStake, proposedStake: nextStep.value, betName: nextStep.name, callLabel: nextStep.callLabel,
        };
        this._syncPartnerPeekState();
        this._log(`${responder.name} aumentou para ${nextStep.name.toUpperCase()} (${nextStep.value} tentos)!`, 'bet');
        this._emit('bet_called', {
          seat, team: responder.team, betName: nextStep.name, callLabel: nextStep.callLabel,
          proposedStake: nextStep.value, responderSeat: newResponderSeat,
        });
        return true;
      }

      return false;
    }

    _calcFaltaEnvidoPoints() {
      const target = this.settings.targetScore;
      const leader = Math.max(this.state.scores[0], this.state.scores[1]);
      return Math.max(1, target - leader);
    }

    callEnvido(seat, kind) {
      const s = this.state;
      const h = s.hand;
      const acts = this.getAvailableActions(seat);
      if (kind === 'flor' && !acts.canCallFlor) return false;
      if (kind === 'envido' && !acts.canCallEnvido) return false;
      if (kind === 'real_envido' && !acts.canCallRealEnvido) return false;
      if (kind === 'falta_envido' && !acts.canCallFaltaEnvido) return false;

      const caller = s.players[seat];
      const targetTeam = 1 - caller.team;
      const responderSeat = this._pickResponderSeat(seat, targetTeam);

      if (kind === 'flor') {
        const oppHasFlor = s.players.some((pl) => pl.team === targetTeam && D.hasFlor(pl.hand));
        if (!oppHasFlor) {
          h.florUsed = true;
          h.envidoResolved = true;
          const florScore = D.calculateFlorScore(caller.hand);
          this._log(`${caller.name} cantou FLOR (${florScore} pts)! +3 tentos!`, 'special');
          this._emit('flor_awarded', { seat, team: caller.team, points: 3, florScore });
          this._awardSidePoints(caller.team, 3, 'flor');
          return true;
        }
        const oppFlorSeat = s.players.find((pl) => pl.team === targetTeam && D.hasFlor(pl.hand)).seat;
        h.pendingEnvido = {
          type: 'flor', callerSeat: seat, callerTeam: caller.team, targetTeam,
          responderSeat: oppFlorSeat, label: 'FLOR!', previousPoints: 3, proposedPoints: 6, canRaise: false,
        };
        s.phase = 'awaiting_envido';
        this._emit('envido_called', Object.assign({}, h.pendingEnvido));
        return true;
      }

      const pts = kind === 'envido' ? 2 : kind === 'real_envido' ? 3 : this._calcFaltaEnvidoPoints();
      const label = kind === 'envido' ? 'ENVIDO!' : kind === 'real_envido' ? 'REAL ENVIDO!' : `FALTA ENVIDO (${pts})!`;

      h.pendingEnvido = {
        type: kind, callerSeat: seat, callerTeam: caller.team, targetTeam, responderSeat,
        label, previousPoints: 1, proposedPoints: pts, totalPoints: pts, canRaise: kind !== 'falta_envido',
      };
      s.phase = 'awaiting_envido';
      this._log(`${caller.name} cantou ${label}`, 'bet');
      this._emit('envido_called', Object.assign({}, h.pendingEnvido));
      return true;
    }

    respondEnvido(seat, action) {
      const s = this.state;
      const h = s.hand;
      if (s.phase !== 'awaiting_envido' || !h.pendingEnvido || h.pendingEnvido.responderSeat !== seat) return false;
      const pe = h.pendingEnvido;
      const responder = s.players[seat];

      if (action === 'fold') {
        const pts = pe.previousPoints;
        h.pendingEnvido = null;
        h.envidoResolved = true;
        if (pe.type === 'flor') h.florUsed = true;
        s.phase = 'playing';
        this._emit('envido_resolved', { won: pe.callerTeam, points: pts, reason: 'fold', label: pe.label });
        this._awardSidePoints(pe.callerTeam, pts, pe.type);
        return true;
      }

      if (action === 'real_envido' && pe.type === 'envido') {
        const newTotal = pe.totalPoints + 3;
        pe.previousPoints = pe.totalPoints;
        pe.totalPoints = newTotal;
        pe.proposedPoints = newTotal;
        pe.type = 'real_envido';
        pe.label = `REAL ENVIDO (${newTotal})!`;
        const oldCallerTeam = pe.callerTeam;
        pe.callerSeat = seat;
        pe.callerTeam = responder.team;
        pe.targetTeam = oldCallerTeam;
        pe.responderSeat = this._pickResponderSeat(seat, oldCallerTeam);
        this._emit('envido_called', Object.assign({}, pe));
        return true;
      }

      if (action === 'falta_envido' && pe.canRaise) {
        const faltaPts = this._calcFaltaEnvidoPoints();
        pe.previousPoints = pe.totalPoints;
        pe.totalPoints = faltaPts;
        pe.proposedPoints = faltaPts;
        pe.type = 'falta_envido';
        pe.label = `FALTA ENVIDO (${faltaPts})!`;
        pe.canRaise = false;
        const oldCallerTeam = pe.callerTeam;
        pe.callerSeat = seat;
        pe.callerTeam = responder.team;
        pe.targetTeam = oldCallerTeam;
        pe.responderSeat = this._pickResponderSeat(seat, oldCallerTeam);
        this._emit('envido_called', Object.assign({}, pe));
        return true;
      }

      if (action === 'accept' || action === 'contra_flor') {
        const pts = action === 'contra_flor' ? 6 : pe.totalPoints || pe.proposedPoints;
        const isFlor = pe.type === 'flor';
        h.pendingEnvido = null;
        h.envidoResolved = true;
        if (isFlor) h.florUsed = true;
        s.phase = 'playing';

        const n = s.players.length;
        let best = [{ score: -1, dist: 99, seat: -1 }, { score: -1, dist: 99, seat: -1 }];
        for (const pl of s.players) {
          if (isFlor && !D.hasFlor(pl.hand)) continue;
          const sc = isFlor ? D.calculateFlorScore(pl.hand) : D.calculateEnvidoScore(pl.hand);
          const dist = (pl.seat - h.maoSeat + n) % n;
          if (sc > best[pl.team].score || (sc === best[pl.team].score && dist < best[pl.team].dist)) {
            best[pl.team] = { score: sc, dist, seat: pl.seat };
          }
        }
        let winTeam = 0;
        if (best[1].score > best[0].score) winTeam = 1;
        else if (best[0].score === best[1].score) winTeam = best[0].dist <= best[1].dist ? 0 : 1;

        const tag = isFlor ? 'Flor' : 'Envido';
        this._emit('envido_resolved', { won: winTeam, points: pts, scores: [best[0].score, best[1].score], reason: 'compare', label: tag });
        this._awardSidePoints(winTeam, pts, isFlor ? 'flor' : 'envido');
        return true;
      }

      return false;
    }

    _awardSidePoints(team, points, reason) {
      const s = this.state;
      s.scores[team] = Math.min(this.settings.targetScore, s.scores[team] + points);
      this._emit('score_updated', { team, points, reason });
      if (s.scores[team] >= this.settings.targetScore) this._finishMatch(team);
      else this._emit('phase_changed', { phase: s.phase, currentSeat: s.hand.currentSeat });
    }

    _pickResponderSeat(callerSeat, targetTeam) {
      const s = this.state;
      const n = s.players.length;
      for (let i = 1; i <= n; i++) {
        const seat = (callerSeat + i) % n;
        if (s.players[seat].team === targetTeam && s.players[seat].isHuman) return seat;
      }
      for (let i = 1; i <= n; i++) {
        const seat = (callerSeat + i) % n;
        if (s.players[seat].team === targetTeam) return seat;
      }
      return 0;
    }

    _resolveTrick() {
      const s = this.state;
      const h = s.hand;
      let best0 = { strength: -999, seat: -1, card: null, isHidden: false, isManilha: false };
      let best1 = { strength: -999, seat: -1, card: null, isHidden: false, isManilha: false };

      for (const tc of h.trickCards) {
        if (tc.team === 0 && tc.strength > best0.strength) best0 = tc;
        if (tc.team === 1 && tc.strength > best1.strength) best1 = tc;
      }

      let winner = 'tie';
      let winnerSeat = null;
      let winningCard = null;
      let reasonDetail = '';
      let nextStarter = h.trickStarterSeat;

      if (best0.strength > best1.strength) {
        winner = 0; winnerSeat = best0.seat; winningCard = best0; nextStarter = best0.seat;
        reasonDetail = best0.isHidden ? 'Escondida' : `${D.getCardLabel(best0.card)}${best0.isManilha ? ' ★' : ''}`;
      } else if (best1.strength > best0.strength) {
        winner = 1; winnerSeat = best1.seat; winningCard = best1; nextStarter = best1.seat;
        reasonDetail = best1.isHidden ? 'Escondida' : `${D.getCardLabel(best1.card)}${best1.isManilha ? ' ★' : ''}`;
      } else {
        reasonDetail = best0.isHidden && best1.isHidden
          ? 'Ambas escondidas'
          : `${D.getCardShortLabel(best0.card)} × ${D.getCardShortLabel(best1.card)}`;
      }

      h.trickResults.push(winner);
      h.lastTrickWinnerSeat = winnerSeat;
      h.pendingNextStarter = nextStarter;

      const rLabel = `${h.roundIndex + 1}ª rodada`;
      if (winner === 'tie') this._log(`${rLabel} EMPACHOU! (${reasonDetail})`, 'tie');
      else this._log(`${rLabel}: ${s.players[winnerSeat].name} venceu com ${reasonDetail}.`, winner === 0 ? 'win-us' : 'win-them');

      s.phase = 'trick_end';
      this._emit('trick_ended', { roundIndex: h.roundIndex, winner, winnerSeat, winningCard, reasonDetail, trickCards: h.trickCards.slice() });
    }

    advanceAfterTrick() {
      const s = this.state;
      const h = s.hand;
      if (!h || s.phase !== 'trick_end') return;

      const handWinner = this._evaluateHandWinner(h.trickResults, h.maoSeat);
      if (handWinner !== undefined) {
        if (handWinner === null) this._finishHand(null, 0, 'triple_tie');
        else this._finishHand(handWinner, h.stake, 'tricks');
        return;
      }

      h.roundIndex++;
      h.trickCards = [];
      h.trickStarterSeat = h.pendingNextStarter;
      h.currentSeat = h.trickStarterSeat;
      s.phase = 'playing';
      this._emit('next_trick', { roundIndex: h.roundIndex, currentSeat: h.currentSeat });
    }

    _evaluateHandWinner(results, maoSeat) {
      const [r0, r1, r2] = results;
      if (results.length < 2) return undefined;
      if (results.length === 2) {
        if (r0 === 'tie' && r1 !== 'tie') return r1;
        if (r0 !== 'tie' && r1 === 'tie') return r0;
        if (r0 !== 'tie' && r0 === r1) return r0;
        return undefined;
      }
      if (r2 !== 'tie') return r2;
      if (r0 !== 'tie') return r0;
      if (r1 !== 'tie') return r1;
      if (this.settings.tripleTieRule === 'mao') return this.state.players[maoSeat].team;
      return null;
    }

    _finishHand(winnerTeam, points, reason) {
      const s = this.state;
      if (s.hand) {
        s.hand.revealPartnerCards = false;
        s.hand.revealPartnerReason = null;
      }
      this.stats.handsPlayed++;
      if (winnerTeam === 0 || winnerTeam === 1) {
        this.stats.handsWonByTeam[winnerTeam] = (this.stats.handsWonByTeam[winnerTeam] || 0) + 1;
        if (points >= 3 && reason === 'tricks') {
          this.stats.trucosWonByTeam[winnerTeam] = (this.stats.trucosWonByTeam[winnerTeam] || 0) + 1;
        }
      }
      if (winnerTeam === 0) {
        this.stats.handsWonUs++;
        if (points >= 3 && reason === 'tricks') this.stats.trucosWonUs++;
      }

      if (winnerTeam !== null && points > 0) {
        s.scores[winnerTeam] = Math.min(this.settings.targetScore, s.scores[winnerTeam] + points);
        s.lastWinnerTeam = winnerTeam;
        const winLbl = Array.isArray(this.customSlots)
          ? (winnerTeam === 0 ? 'TIME A' : 'TIME B')
          : (winnerTeam === 0 ? 'NÓS' : 'ELES');
        this._log(`Fim da mão: ${winLbl} +${points} tento(s)!`, winnerTeam === 0 ? 'win-us' : 'win-them');
      } else {
        s.lastWinnerTeam = null;
        this._log(`Empachou nas 3 rodadas — ninguém pontuou.`, 'tie');
      }

      this._emit('score_updated', { team: winnerTeam, points, reason });

      if (winnerTeam !== null && s.scores[winnerTeam] >= this.settings.targetScore) this._finishMatch(winnerTeam);
      else {
        s.phase = 'hand_end';
        this._emit('hand_ended', { winnerTeam, points, reason, scores: s.scores.slice() });
      }
    }

    _finishMatch(winnerTeam) {
      const s = this.state;
      this.quedas[winnerTeam]++;
      s.phase = 'match_end';
      this._emit('match_ended', { winnerTeam, scores: s.scores.slice(), quedas: this.quedas.slice(), stats: Object.assign({}, this.stats) });
    }
  }

  Truco.GameEngine = GameEngine;
})(window);