/* =========================================================================
   Truco Catarinense — Motor de Estado e Regras
   Máquina de estados determinística, desacoplada da UI.
   ========================================================================= */
(function (root) {
  const Truco = (root.Truco = root.Truco || {});
  const C = Truco.Constants;
  const D = Truco.Deck;

  class GameEngine {
    constructor(onEvent) {
      this.onEvent = typeof onEvent === 'function' ? onEvent : () => {};
      this.settings = Object.assign({}, C.DEFAULT_SETTINGS);
      this.quedas = [0, 0];
      this.sessionToken = 0;
      this.stats = { handsPlayed: 0, handsWonUs: 0, trucosWonUs: 0, fourOuroUsed: 0 };
      this.state = this._createEmptyState();
    }

    _createEmptyState() {
      return {
        phase: 'lobby', // lobby | dealing | mao11_decision | playing | awaiting_bet | awaiting_envido | trick_end | hand_end | match_end
        players: [],
        scores: [0, 0],
        dealerSeat: 0,
        handNumber: 0,
        hand: null,
        history: [],
        lastWinnerTeam: null,
      };
    }

    _emit(type, payload = {}) {
      this.onEvent(type, payload, this.state);
    }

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
      // Garante coerência: Envido/Flor só existe no modo Gaudério
      if (this.settings.manilhaMode !== 'gauderio') {
        this.settings.enableEnvidoFlor = false;
      }
    }

    setCustomSlots(slots) {
      this.customSlots = slots || null;
    }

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
            seat: i,
            team,
            pos: posMap[i],
            name: sl.name || `Jogador ${i + 1}`,
            role: sl.role || (team === 0 ? 'Nós' : 'Adversário'),
            avatar: sl.avatar || '🤠',
            isHuman: !!sl.isHuman,
            isRemoteHuman: !!sl.isRemoteHuman,
            hand: [],
            playedCount: 0,
          });
        }
        return players;
      }

      if (this.settings.gameMode === '1v1') {
        return [
          { seat: 0, team: 0, pos: 'south', name, role: 'Você', avatar, isHuman: true, hand: [], playedCount: 0 },
          { seat: 1, team: 1, pos: 'north', name: C.BOT_PROFILES.soloOpp.name, role: 'Adversário', avatar: C.BOT_PROFILES.soloOpp.avatar, isHuman: false, hand: [], playedCount: 0 },
        ];
      }
      return [
        { seat: 0, team: 0, pos: 'south', name, role: 'Você (Nós)', avatar, isHuman: true, hand: [], playedCount: 0 },
        { seat: 1, team: 1, pos: 'east', name: C.BOT_PROFILES.east.name, role: 'Adversário', avatar: C.BOT_PROFILES.east.avatar, isHuman: false, hand: [], playedCount: 0 },
        { seat: 2, team: 0, pos: 'north', name: C.BOT_PROFILES.partner.name, role: 'Parceiro', avatar: C.BOT_PROFILES.partner.avatar, isHuman: false, hand: [], playedCount: 0 },
        { seat: 3, team: 1, pos: 'west', name: C.BOT_PROFILES.west.name, role: 'Adversário', avatar: C.BOT_PROFILES.west.avatar, isHuman: false, hand: [], playedCount: 0 },
      ];
    }

    startMatch(newSettings) {
      if (newSettings) this.updateSettings(newSettings);
      this.sessionToken++;
      const players = this._buildPlayers();
      this.stats = { handsPlayed: 0, handsWonUs: 0, trucosWonUs: 0, fourOuroUsed: 0 };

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

      // Cria e embaralha o baralho espanhol de 40 cartas
      const deck = D.shuffleDeck(D.createDeck());
      for (const p of s.players) {
        p.hand = [];
        p.playedCount = 0;
      }

      // Distribui 3 cartas por jogador
      for (let r = 0; r < 3; r++) {
        for (let offset = 1; offset <= n; offset++) {
          const seatIdx = (s.dealerSeat + offset) % n;
          s.players[seatIdx].hand.push(deck.pop());
        }
      }

      // Define vira e manilha
      let vira = null;
      let manilhaRank = null;
      if (this.settings.manilhaMode === 'catarinense') {
        vira = deck.pop();
        manilhaRank = D.getManilhaRankFromVira(vira);
      }

      // Verifica Mão de 11 / Mão de Ferro (11 em jogo de 12; 23 em jogo de 24)
      const threshold = this.settings.targetScore - 1;
      const t0At = s.scores[0] === threshold;
      const t1At = s.scores[1] === threshold;
      const isBothAt11 = t0At && t1At;
      const isMaoDeFerro = isBothAt11 && !!this.settings.enableMaoDeFerro;
      const isMaoDe11 = !isBothAt11 && (t0At || t1At);
      const mao11Team = isMaoDe11 ? (t0At ? 0 : 1) : null;

      s.hand = {
        manilhaMode: this.settings.manilhaMode,
        suitOrderPreset: this.settings.suitOrderPreset,
        remainingDeck: deck,
        vira,
        manilhaRank,
        maoSeat,
        trickStarterSeat: maoSeat,
        currentSeat: maoSeat,
        roundIndex: 0,
        trickCards: [], // [{ seat, team, card, isHidden, strength }]
        trickResults: [], // [0 | 1 | 'tie']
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
        firstCardPlayed: false,
      };

      s.history = [];
      const handTag = isMaoDeFerro
        ? 'MÃO DE FERRO (no escuro!)'
        : isBothAt11
        ? `Decisão ${threshold} × ${threshold} (sem truco)`
        : isMaoDe11
        ? `Mão de 11 (${mao11Team === 0 ? 'Nós' : 'Eles'})`
        : `Mão #${s.handNumber}`;
      this._log(
        `${handTag} — Mão: ${s.players[maoSeat].name}` +
          (vira ? ` • Vira: ${D.getCardLabel(vira)} (Manilha: ${D.getManilhaLabel(s.hand)})` : ' • Manilhas Fixas'),
        'info'
      );

      s.phase = 'dealing';
      this._emit('hand_dealt', {
        token: this.sessionToken,
        vira,
        isMaoDe11,
        isMaoDeFerro,
        mao11Team,
      });

      return s.hand;
    }

    finishDealing() {
      const s = this.state;
      if (!s.hand || s.phase !== 'dealing') return;
      if (s.hand.isMaoDe11) {
        s.phase = 'mao11_decision';
        const teamHumans = s.players.filter((p) => p.team === s.hand.mao11Team && p.isHuman);
        const deciderSeat = teamHumans.length > 0 ? teamHumans[0].seat : s.players.find((p) => p.team === s.hand.mao11Team).seat;
        s.hand.mao11DeciderSeat = deciderSeat;
        this._emit('phase_changed', { phase: s.phase, deciderSeat });
      } else {
        s.phase = 'playing';
        this._emit('phase_changed', { phase: s.phase, currentSeat: s.hand.currentSeat });
      }
    }

    // ---- Mão de 11 ----
    respondMao11(team, play) {
      const s = this.state;
      if (s.phase !== 'mao11_decision' || !s.hand || s.hand.mao11Team !== team) return false;
      const pName = team === 0 ? 'Nós' : 'Eles';
      if (play) {
        s.hand.stake = 3;
        s.hand.revealPartnerCards = false; // mantém privacidade? Na mesa real só vê antes de decidir; depois volta ao normal
        s.phase = 'playing';
        this._log(`${pName} aceitaram jogar a Mão de 11 (valendo 3 tentos)!`, 'bet');
        this._emit('mao11_result', { team, play: true });
        this._emit('phase_changed', { phase: s.phase, currentSeat: s.hand.currentSeat });
      } else {
        this._log(`${pName} correram da Mão de 11. Adversário ganha 1 tento.`, 'bet');
        this._emit('mao11_result', { team, play: false });
        this._finishHand(1 - team, 1, 'fold_mao11');
      }
      return true;
    }

    // ---- Ações Disponíveis (Fonte Única da Verdade para UI e Bots) ----
    getAvailableActions(seat) {
      const s = this.state;
      const h = s.hand;
      const empty = {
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

      // Mão de 11
      if (s.phase === 'mao11_decision') {
        if (h.mao11Team === p.team && h.mao11DeciderSeat === seat) {
          return Object.assign(empty, { canDecideMao11: true });
        }
        return empty;
      }

      // Aguardando resposta de Truco/Seis/Nove/Doze
      if (s.phase === 'awaiting_bet' && h.pendingBet) {
        if (h.pendingBet.responderSeat === seat) {
          const next = this._getNextBetStep(h.pendingBet.proposedStake);
          return Object.assign(empty, {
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
        return empty;
      }

      // Aguardando resposta de Envido / Flor
      if (s.phase === 'awaiting_envido' && h.pendingEnvido) {
        if (h.pendingEnvido.responderSeat === seat) {
          return Object.assign(empty, { canRespondEnvido: true });
        }
        return empty;
      }

      // Jogada normal
      if (s.phase === 'playing' && h.currentSeat === seat && p.hand.length > 0) {
        const nextBet = this._getNextBetStep(h.stake);
        const canCallTruco =
          !h.isMaoDe11 &&
          !h.isBothAt11 &&
          !h.isMaoDeFerro &&
          !!nextBet &&
          h.lastRaiserTeam !== p.team;

        const canUseFourOuro =
          this.settings.manilhaMode === 'catarinense' &&
          this.settings.enableFourOuro &&
          !h.fourOuroUsed &&
          !h.isMaoDeFerro &&
          p.playedCount === 0 &&
          p.hand.some((c) => D.isFourOuro(c)) &&
          (this.settings.fourOuroMode === 'direct' || h.remainingDeck.length > 0);

        const canHideCard = h.roundIndex >= 1 && !h.isMaoDeFerro;

        // Envido / Flor apenas no modo Gaudério, 1ª rodada, antes de jogar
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

      return empty;
    }

    _getNextBetStep(currentValue) {
      const idx = C.BET_STEPS.findIndex((b) => b.value === currentValue);
      if (idx === -1 || idx >= C.BET_STEPS.length - 1) return null;
      return C.BET_STEPS[idx + 1];
    }

    // ---- Regra Especial: 4 de Ouro ----
    useFourOuro(seat) {
      const s = this.state;
      const h = s.hand;
      const acts = this.getAvailableActions(seat);
      if (!acts.canUseFourOuro) return false;

      const p = s.players[seat];
      const idx = p.hand.findIndex((c) => D.isFourOuro(c));
      if (idx === -1) return false;

      const oldVira = h.vira;
      let newVira = null;
      const mode = this.settings.fourOuroMode;

      if (mode === 'direct') {
        // Troca diretamente o 4 de Ouro da mão com a vira da mesa
        const fourCard = p.hand[idx];
        p.hand[idx] = oldVira;
        newVira = fourCard;
      } else {
        // Descarta a vira atual e puxa a próxima carta do monte
        newVira = h.remainingDeck.pop();
        if (!newVira) return false;
      }

      h.vira = newVira;
      h.manilhaRank = D.getManilhaRankFromVira(newVira);
      h.fourOuroUsed = true;
      if (p.team === 0) this.stats.fourOuroUsed++;

      const desc =
        mode === 'direct'
          ? `${p.name} trocou o 4 de Ouro pela vira (${D.getCardLabel(oldVira)}). Nova vira: ${D.getCardLabel(newVira)} → Manilha agora é ${D.getManilhaLabel(h)}!`
          : `${p.name} mostrou o 4 de Ouro e virou nova carta do monte: ${D.getCardLabel(newVira)} → Manilha agora é ${D.getManilhaLabel(h)}!`;

      this._log(desc, 'special');
      this._emit('four_ouro', {
        seat,
        mode,
        oldVira,
        newVira,
        manilhaLabel: D.getManilhaLabel(h),
      });
      return true;
    }

    // ---- Jogar Carta ----
    playCard(seat, cardIndex, isHidden = false) {
      const s = this.state;
      const h = s.hand;
      const acts = this.getAvailableActions(seat);
      if (!acts.canPlayCard) return false;

      const p = s.players[seat];
      if (cardIndex < 0 || cardIndex >= p.hand.length) return false;

      // Impede esconder na 1ª rodada ou na Mão de Ferro
      const effectiveHidden = isHidden && acts.canHideCard;
      const card = p.hand.splice(cardIndex, 1)[0];
      p.playedCount++;
      h.firstCardPlayed = true;

      const strength = D.getCardStrength(card, h, effectiveHidden);
      const isManilha = !effectiveHidden && D.isManilhaCard(card, h);

      h.trickCards.push({
        seat,
        team: p.team,
        card,
        isHidden: effectiveHidden,
        strength,
        isManilha,
      });

      const label = effectiveHidden ? 'uma carta escondida' : D.getCardLabel(card) + (isManilha ? ' ★' : '');
      this._log(`${p.name} jogou ${label}.`, 'info');
      this._emit('card_played', { seat, card, isHidden: effectiveHidden, isManilha, strength });

      // Verifica se todos os jogadores já jogaram nesta vaza
      if (h.trickCards.length === s.players.length) {
        this._resolveTrick();
      } else {
        h.currentSeat = (h.currentSeat + 1) % s.players.length;
        this._emit('turn_changed', { currentSeat: h.currentSeat });
      }
      return true;
    }

    // ---- Apostas: Truco / Seis / Nove / Doze ----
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
        callerSeat: seat,
        callerTeam: caller.team,
        targetTeam,
        responderSeat,
        previousStake: h.stake,
        proposedStake: nextStep.value,
        betName: nextStep.name,
        callLabel: nextStep.callLabel,
      };
      s.phase = 'awaiting_bet';

      this._log(`${caller.name} pediu ${nextStep.name.toUpperCase()} (${nextStep.value} tentos)!`, 'bet');
      this._emit('bet_called', {
        seat,
        team: caller.team,
        betName: nextStep.name,
        callLabel: nextStep.callLabel,
        proposedStake: nextStep.value,
        responderSeat,
      });
      return true;
    }

    respondBet(seat, action) {
      // action: 'accept' | 'fold' | 'raise'
      const s = this.state;
      const h = s.hand;
      if (s.phase !== 'awaiting_bet' || !h.pendingBet || h.pendingBet.responderSeat !== seat) {
        return false;
      }

      const pb = h.pendingBet;
      const responder = s.players[seat];

      if (action === 'accept') {
        h.stake = pb.proposedStake;
        h.lastRaiserTeam = pb.callerTeam;
        h.pendingBet = null;
        s.phase = 'playing';
        this._log(`${responder.name} aceitou! Mão agora vale ${h.stake} tentos.`, 'bet');
        this._emit('bet_accepted', { seat, stake: h.stake });
        this._emit('phase_changed', { phase: s.phase, currentSeat: h.currentSeat });
        return true;
      }

      if (action === 'fold') {
        const winnerTeam = pb.callerTeam;
        const pts = pb.previousStake;
        h.pendingBet = null;
        this._log(`${responder.name} correu! ${winnerTeam === 0 ? 'Nós ganhamos' : 'Eles ganharam'} ${pts} tento(s).`, 'bet');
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
          callerSeat: seat,
          callerTeam: responder.team,
          targetTeam: newTargetTeam,
          responderSeat: newResponderSeat,
          previousStake: pb.proposedStake,
          proposedStake: nextStep.value,
          betName: nextStep.name,
          callLabel: nextStep.callLabel,
        };
        this._log(`${responder.name} aumentou para ${nextStep.name.toUpperCase()} (${nextStep.value} tentos)!`, 'bet');
        this._emit('bet_called', {
          seat,
          team: responder.team,
          betName: nextStep.name,
          callLabel: nextStep.callLabel,
          proposedStake: nextStep.value,
          responderSeat: newResponderSeat,
        });
        return true;
      }

      return false;
    }

    // ---- Envido / Flor (Opcional no Modo Gaudério) ----
    _calcFaltaEnvidoPoints() {
      const target = this.settings.targetScore;
      const leader = Math.max(this.state.scores[0], this.state.scores[1]);
      return Math.max(1, target - leader);
    }

    callEnvido(seat, kind) {
      // kind: 'envido' | 'real_envido' | 'falta_envido' | 'flor'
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
          type: 'flor',
          callerSeat: seat,
          callerTeam: caller.team,
          targetTeam,
          responderSeat: oppFlorSeat,
          label: 'FLOR!',
          previousPoints: 3,
          proposedPoints: 6,
          canRaise: false,
        };
        s.phase = 'awaiting_envido';
        this._log(`${caller.name} cantou FLOR! Adversário também tem Flor — pode pedir Contra-Flor!`, 'special');
        this._emit('envido_called', Object.assign({}, h.pendingEnvido));
        return true;
      }

      const pts =
        kind === 'envido' ? 2 : kind === 'real_envido' ? 3 : this._calcFaltaEnvidoPoints();
      const label =
        kind === 'envido' ? 'ENVIDO!' : kind === 'real_envido' ? 'REAL ENVIDO!' : `FALTA ENVIDO (${pts})!`;

      h.pendingEnvido = {
        type: kind,
        callerSeat: seat,
        callerTeam: caller.team,
        targetTeam,
        responderSeat,
        label,
        previousPoints: 1,
        proposedPoints: pts,
        totalPoints: pts,
        canRaise: kind !== 'falta_envido',
      };
      s.phase = 'awaiting_envido';
      this._log(`${caller.name} cantou ${label}`, 'bet');
      this._emit('envido_called', Object.assign({}, h.pendingEnvido));
      return true;
    }

    respondEnvido(seat, action) {
      // action: 'accept' | 'fold' | 'real_envido' | 'falta_envido' | 'contra_flor'
      const s = this.state;
      const h = s.hand;
      if (s.phase !== 'awaiting_envido' || !h.pendingEnvido || h.pendingEnvido.responderSeat !== seat) {
        return false;
      }
      const pe = h.pendingEnvido;
      const responder = s.players[seat];

      if (action === 'fold') {
        const pts = pe.previousPoints;
        h.pendingEnvido = null;
        h.envidoResolved = true;
        if (pe.type === 'flor') h.florUsed = true;
        s.phase = 'playing';
        this._log(`${responder.name} não quis ${pe.label}. ${pe.callerTeam === 0 ? 'Nós ganhamos' : 'Eles ganharam'} ${pts} tento(s).`, 'bet');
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
        this._log(`${responder.name} aumentou para ${pe.label}`, 'bet');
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
        this._log(`${responder.name} pediu ${pe.label}`, 'bet');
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

        // Compara melhor pontuação de cada dupla (desempate pelo mão)
        const n = s.players.length;
        let best = [
          { score: -1, dist: 99, seat: -1 },
          { score: -1, dist: 99, seat: -1 },
        ];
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
        else if (best[0].score === best[1].score) {
          winTeam = best[0].dist <= best[1].dist ? 0 : 1;
        }
        const tag = isFlor ? 'Flor' : 'Envido';
        this._log(
          `${tag}: Nós ${best[0].score} × ${best[1].score} Eles → ${winTeam === 0 ? 'Nós vencemos' : 'Eles venceram'} (+${pts} tentos)!`,
          winTeam === 0 ? 'win-us' : 'win-them'
        );
        this._emit('envido_resolved', {
          won: winTeam,
          points: pts,
          scores: [best[0].score, best[1].score],
          reason: 'compare',
          label: tag,
        });
        this._awardSidePoints(winTeam, pts, isFlor ? 'flor' : 'envido');
        return true;
      }

      return false;
    }

    _awardSidePoints(team, points, reason) {
      const s = this.state;
      s.scores[team] = Math.min(this.settings.targetScore, s.scores[team] + points);
      this._emit('score_updated', { team, points, reason });
      if (s.scores[team] >= this.settings.targetScore) {
        this._finishMatch(team);
      } else {
        this._emit('phase_changed', { phase: s.phase, currentSeat: s.hand.currentSeat });
      }
    }

    _pickResponderSeat(callerSeat, targetTeam) {
      const s = this.state;
      // No modo 2v2, se o humano for da dupla alvo, ele sempre responde para maior controle!
      const human = s.players.find((p) => p.isHuman && p.team === targetTeam);
      if (human) return human.seat;
      const n = s.players.length;
      for (let i = 1; i <= n; i++) {
        const seat = (callerSeat + i) % n;
        if (s.players[seat].team === targetTeam) return seat;
      }
      return 0;
    }

    // ---- Resolução de Vaza (Rodada) ----
    _resolveTrick() {
      const s = this.state;
      const h = s.hand;

      let best0 = { strength: -999, seat: -1, card: null, isHidden: false, isManilha: false };
      let best1 = { strength: -999, seat: -1, card: null, isHidden: false, isManilha: false };

      for (const tc of h.trickCards) {
        if (tc.team === 0 && tc.strength > best0.strength) {
          best0 = tc;
        }
        if (tc.team === 1 && tc.strength > best1.strength) {
          best1 = tc;
        }
      }

      let winner = 'tie';
      let winnerSeat = null;
      let winningCard = null;
      let reasonDetail = '';
      let nextStarter = h.trickStarterSeat;

      if (best0.strength > best1.strength) {
        winner = 0;
        winnerSeat = best0.seat;
        winningCard = best0;
        nextStarter = best0.seat;
        reasonDetail = best0.isHidden
          ? 'Escondida'
          : `${D.getCardLabel(best0.card)}${best0.isManilha ? ' ★' : ''}`;
      } else if (best1.strength > best0.strength) {
        winner = 1;
        winnerSeat = best1.seat;
        winningCard = best1;
        nextStarter = best1.seat;
        reasonDetail = best1.isHidden
          ? 'Escondida'
          : `${D.getCardLabel(best1.card)}${best1.isManilha ? ' ★' : ''}`;
      } else {
        reasonDetail =
          best0.isHidden && best1.isHidden
            ? 'Ambas escondidas'
            : `${D.getCardShortLabel(best0.card)} × ${D.getCardShortLabel(best1.card)}`;
      }

      h.trickResults.push(winner);
      h.lastTrickWinnerSeat = winnerSeat;
      h.pendingNextStarter = nextStarter;

      const rLabel = `${h.roundIndex + 1}ª rodada`;
      if (winner === 'tie') {
        this._log(`${rLabel} EMPATOU (cangou)! (${reasonDetail})`, 'tie');
      } else {
        const wName = s.players[winnerSeat].name;
        this._log(`${rLabel}: ${wName} venceu com ${reasonDetail} (${winner === 0 ? 'Nós' : 'Eles'}).`, winner === 0 ? 'win-us' : 'win-them');
      }

      s.phase = 'trick_end';
      this._emit('trick_ended', {
        roundIndex: h.roundIndex,
        winner,
        winnerSeat,
        winningCard,
        reasonDetail,
        trickCards: h.trickCards.slice(),
      });
    }

    advanceAfterTrick() {
      const s = this.state;
      const h = s.hand;
      if (!h || s.phase !== 'trick_end') return;

      const handWinner = this._evaluateHandWinner(h.trickResults, h.maoSeat);
      if (handWinner !== undefined) {
        if (handWinner === null) {
          this._finishHand(null, 0, 'triple_tie');
        } else {
          this._finishHand(handWinner, h.stake, 'tricks');
        }
        return;
      }

      // Próxima vaza
      h.roundIndex++;
      h.trickCards = [];
      h.trickStarterSeat = h.pendingNextStarter;
      h.currentSeat = h.trickStarterSeat;
      s.phase = 'playing';
      this._emit('next_trick', { roundIndex: h.roundIndex, currentSeat: h.currentSeat });
    }

    /**
     * Retorna:
     *   undefined → mão continua
     *   0 | 1     → dupla vencedora
     *   null      → empate nas 3 (ninguém pontua)
     */
    _evaluateHandWinner(results, maoSeat) {
      const [r0, r1, r2] = results;
      if (results.length < 2) return undefined;

      if (results.length === 2) {
        if (r0 === 'tie' && r1 !== 'tie') return r1;
        if (r0 !== 'tie' && r1 === 'tie') return r0;
        if (r0 !== 'tie' && r0 === r1) return r0;
        return undefined; // precisa da 3ª
      }

      // 3 rodadas jogadas
      if (r2 !== 'tie') return r2;
      // 3ª empatou:
      if (r0 !== 'tie') return r0; // vence quem ganhou a 1ª
      if (r1 !== 'tie') return r1;
      // Empate nas 3!
      if (this.settings.tripleTieRule === 'mao') {
        return this.state.players[maoSeat].team;
      }
      return null;
    }

    _finishHand(winnerTeam, points, reason) {
      const s = this.state;
      this.stats.handsPlayed++;

      if (winnerTeam === 0) {
        this.stats.handsWonUs++;
        if (points >= 3 && reason === 'tricks') this.stats.trucosWonUs++;
      }

      if (winnerTeam !== null && points > 0) {
        s.scores[winnerTeam] = Math.min(this.settings.targetScore, s.scores[winnerTeam] + points);
        s.lastWinnerTeam = winnerTeam;
        this._log(
          `Fim da mão: ${winnerTeam === 0 ? 'NÓS' : 'ELES'} ganharam +${points} tento(s)! (${s.scores[0]} × ${s.scores[1]})`,
          winnerTeam === 0 ? 'win-us' : 'win-them'
        );
      } else {
        s.lastWinnerTeam = null;
        this._log(`Empate nas 3 rodadas — ninguém pontuou.`, 'tie');
      }

      this._emit('score_updated', { team: winnerTeam, points, reason });

      if (winnerTeam !== null && s.scores[winnerTeam] >= this.settings.targetScore) {
        this._finishMatch(winnerTeam);
      } else {
        s.phase = 'hand_end';
        this._emit('hand_ended', { winnerTeam, points, reason, scores: s.scores.slice() });
      }
    }

    _finishMatch(winnerTeam) {
      const s = this.state;
      this.quedas[winnerTeam]++;
      s.phase = 'match_end';
      this._emit('match_ended', {
        winnerTeam,
        scores: s.scores.slice(),
        quedas: this.quedas.slice(),
        stats: Object.assign({}, this.stats),
      });
    }
  }

  Truco.GameEngine = GameEngine;
})(window);
