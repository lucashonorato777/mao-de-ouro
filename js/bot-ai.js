/* =========================================================================
   Mão de Ouro — Inteligência Artificial dos Bots (1v1 e 2v2)
   Com descarte do 4 de Ouro, Corte do Baralho, Sinais e Consulta no Truco.
   ========================================================================= */
(function (root) {
  const Truco = (root.Truco = root.Truco || {});
  const D = Truco.Deck;

  function cardPowerScore(strength) {
    if (strength >= 104) return 100;
    if (strength >= 103) return 96;
    if (strength >= 102) return 90;
    if (strength >= 101) return 84;
    if (strength >= 100) return 78;
    const map = [4, 8, 13, 19, 25, 32, 39, 48, 56, 66];
    return map[Math.max(0, Math.min(9, strength))] || 0;
  }

  function evaluateHandQuality(seat, state) {
    const h = state.hand;
    const p = state.players[seat];
    if (!h || !p) return 0;

    let total = 0;
    let manilhas = 0;
    let highCount = 0;
    const powers = p.hand.map((c) => {
      const st = D.getCardStrength(c, h, false);
      if (st >= 100) manilhas++;
      else if (st >= 8) highCount++;
      return cardPowerScore(st);
    });
    powers.sort((a, b) => b - a);
    total += powers.reduce((a, b) => a + b, 0);

    let q = powers.length > 0 ? total / powers.length : 0;
    if (manilhas >= 2) q += 32;
    else if (manilhas === 1 && highCount >= 1) q += 18;
    else if (manilhas === 1) q += 10;

    const myTeam = p.team;
    const r0 = h.trickResults[0];
    const r1 = h.trickResults[1];
    if (r0 === myTeam) q += 18;
    else if (r0 === 1 - myTeam) q -= 16;
    else if (r0 === 'tie') q += 4;

    if (r1 === myTeam) q += 22;
    else if (r1 === 1 - myTeam) q -= 22;

    const board = getTrickStatus(seat, state);
    if (board.myTeamWinning && board.allOppsPlayed) q += 28;
    else if (board.myTeamWinning && board.myBestStrength >= 100) q += 14;

    return Math.max(0, Math.min(120, q));
  }

  function getTrickStatus(seat, state) {
    const h = state.hand;
    const myTeam = state.players[seat].team;
    const n = state.players.length;
    let myBestStrength = -999;
    let oppBestStrength = -999;
    let partnerBestStrength = -999;
    let oppsPlayed = 0;

    for (const tc of h.trickCards) {
      if (tc.team === myTeam) {
        if (tc.strength > myBestStrength) myBestStrength = tc.strength;
        if (tc.seat !== seat && tc.strength > partnerBestStrength) partnerBestStrength = tc.strength;
      } else {
        oppsPlayed++;
        if (tc.strength > oppBestStrength) oppBestStrength = tc.strength;
      }
    }

    const totalOpps = n / 2;
    const allOppsPlayed = oppsPlayed >= totalOpps;
    const partnerWinning = partnerBestStrength > -999 && partnerBestStrength > oppBestStrength;
    const myTeamWinning = myBestStrength > -999 && myBestStrength > oppBestStrength;

    return {
      myBestStrength, oppBestStrength, partnerBestStrength,
      partnerWinning, myTeamWinning, allOppsPlayed,
      isLeading: h.trickCards.length === 0,
      isLast: h.trickCards.length === n - 1,
    };
  }

  function shouldUseFourOuro(seat, state, settings) {
    const h = state.hand;
    const p = state.players[seat];
    if (!h || !p) return false;
    if (settings.difficulty === 'easy') return Math.random() < 0.55;

    const currentQ = evaluateHandQuality(seat, state);
    const hasManilha = p.hand.some((c) => D.getCardStrength(c, h, false) >= 100);

    if (settings.fourOuroMode === 'direct') {
      const simulatedManilhaRank = D.getManilhaRankFromVira({ rank: 4, suit: 'ouros' });
      const simHand = Object.assign({}, h, { manilhaRank: simulatedManilhaRank });
      const fourIdx = p.hand.findIndex((c) => D.isFourOuro(c));
      const newCards = p.hand.slice();
      newCards[fourIdx] = h.vira;
      let simTotal = 0;
      for (const c of newCards) simTotal += cardPowerScore(D.getCardStrength(c, simHand, false));
      return simTotal / newCards.length >= currentQ - 2;
    }

    // Modo padrão SC: descarta o 4 de Ouro (carta mais fraca), compra nova carta e vira novo coringa!
    if (hasManilha && currentQ >= 48) return false;
    return currentQ < 58;
  }

  function decideMao11(seat, state, settings) {
    const myTeam = state.players[seat].team;
    const teamPlayers = state.players.filter((p) => p.team === myTeam);
    let totalQ = 0;
    for (const pl of teamPlayers) totalQ += evaluateHandQuality(pl.seat, state);
    const avgQ = totalQ / teamPlayers.length;
    if (settings.difficulty === 'easy') return Math.random() < 0.65;
    const threshold = settings.difficulty === 'hard' ? 40 : 37;
    return avgQ >= threshold;
  }

  function decideBetResponse(seat, state, settings) {
    const h = state.hand;
    const pb = h.pendingBet;
    if (!pb) return 'accept';
    const diff = settings.difficulty;
    let q = evaluateHandQuality(seat, state);

    const myPlayer = state.players[seat];
    if (myPlayer && state.players.length === 4 && settings.enableTrucoPartnerPeek !== false && !h.isMaoDeFerro) {
      const partner = state.players.find((pl) => pl.team === myPlayer.team && pl.seat !== seat);
      if (partner && partner.hand && partner.hand.length > 0) {
        const pq = evaluateHandQuality(partner.seat, state);
        q = Math.max(q, pq, (q + pq) * 0.56);
      }
    }

    const canRaise = pb.proposedStake < 12;
    const stake = pb.proposedStake;
    const acceptFloor = stake === 3 ? 34 : stake === 6 ? 50 : stake === 9 ? 65 : 78;
    const raiseFloor = stake === 3 ? 68 : stake === 6 ? 80 : 92;

    const jitter = diff === 'easy' ? (Math.random() - 0.5) * 26 : diff === 'medium' ? (Math.random() - 0.5) * 14 : (Math.random() - 0.5) * 8;
    const effQ = q + jitter;

    const bluffRaiseChance = diff === 'hard' ? 0.14 : diff === 'medium' ? 0.08 : 0;
    if (canRaise && (effQ >= raiseFloor || (stake === 3 && Math.random() < bluffRaiseChance))) return 'raise';
    if (effQ >= acceptFloor) return 'accept';
    return 'fold';
  }

  function decideCutDeck(seat, peekCard, state, settings) {
    if (!peekCard) return 'skip';
    const simCtx = { manilhaMode: settings.manilhaMode, suitOrderPreset: settings.suitOrderPreset, manilhaRank: null };
    const st = D.getCardStrength(peekCard, simCtx, false);
    const is4Ouro = settings.manilhaMode === 'catarinense' && settings.enableFourOuro && D.isFourOuro(peekCard);

    if (st >= 100 || st >= 7 || is4Ouro) return Math.random() < 0.8 ? 'pass' : 'keep';
    if (st >= 5) return Math.random() < 0.45 ? 'pass' : 'skip';
    return 'skip';
  }

  function pickBotSignal(seat, state, settings) {
    const h = state.hand;
    const p = state.players[seat];
    if (!h || !p || !p.hand || p.hand.length === 0 || h.isMaoDeFerro) return null;

    if (settings.difficulty === 'hard' && Math.random() < 0.14) {
      return Math.random() < 0.5 ? 'zap' : 'tres';
    }

    let bestSt = -1;
    for (const c of p.hand) {
      const st = D.getCardStrength(c, h, false);
      if (st > bestSt) bestSt = st;
    }

    if (bestSt >= 103) return 'zap';
    if (bestSt === 102) return 'copas';
    if (bestSt === 101) return 'espadas';
    if (bestSt === 100) return 'ouros';
    if (bestSt === 9) return 'tres';
    if (bestSt === 8) return 'dois';
    if (bestSt <= 4) return 'cego';
    return null;
  }

  function decideEnvidoResponse(seat, state, settings) {
    const h = state.hand;
    const pe = h.pendingEnvido;
    const p = state.players[seat];
    if (!pe || !p) return 'fold';

    if (pe.type === 'flor') {
      const fScore = D.calculateFlorScore(p.hand);
      return fScore >= 29 || Math.random() < 0.3 ? 'contra_flor' : 'fold';
    }

    const eScore = D.calculateEnvidoScore(p.hand);
    if (pe.type === 'falta_envido') return eScore >= 30 ? 'accept' : 'fold';
    if (pe.type === 'envido' && eScore >= 31 && Math.random() < 0.55) return 'real_envido';
    if (eScore >= 26) return 'accept';
    if (settings.difficulty === 'easy' && Math.random() < 0.4) return 'accept';
    return 'fold';
  }

  function pickCardToPlay(seat, state, acts, settings) {
    const h = state.hand;
    const p = state.players[seat];
    const diff = settings.difficulty;
    const handEntries = p.hand.map((card, index) => ({ index, card, strength: D.getCardStrength(card, h, false) }));
    const asc = handEntries.slice().sort((a, b) => a.strength - b.strength);
    const desc = handEntries.slice().sort((a, b) => b.strength - a.strength);

    if (diff === 'easy' && Math.random() < 0.35) {
      const pick = asc[Math.floor(Math.random() * asc.length)];
      return { cardIndex: pick.index, isHidden: false };
    }

    const board = getTrickStatus(seat, state);
    const myTeam = p.team;
    const wonFirst = h.trickResults[0] === myTeam;
    const lostFirst = h.trickResults[0] === 1 - myTeam;

    if (board.partnerWinning) {
      const shouldSave = board.allOppsPlayed || board.partnerBestStrength >= 9 || (diff === 'hard' && board.partnerBestStrength >= 7);
      if (shouldSave) {
        const weak = asc[0];
        const hideIt = acts.canHideCard && weak.strength <= 3 && Math.random() < 0.45;
        return { cardIndex: weak.index, isHidden: hideIt };
      }
    }

    if (board.isLeading) {
      if (h.roundIndex === 0) {
        if (asc.length === 3 && desc[0].strength >= 102 && desc[1].strength >= 7) return { cardIndex: desc[1].index, isHidden: false };
        return { cardIndex: desc[0].index, isHidden: false };
      }
      if (h.roundIndex === 1) {
        if (wonFirst && desc[0].strength >= 100 && asc[0].strength < 7) return { cardIndex: asc[0].index, isHidden: false };
        return { cardIndex: desc[0].index, isHidden: false };
      }
      return { cardIndex: desc[0].index, isHidden: false };
    }

    const target = board.oppBestStrength;
    const winners = asc.filter((e) => e.strength > target);
    const tiers = asc.filter((e) => e.strength === target);

    if ((wonFirst || h.roundIndex === 2) && tiers.length > 0 && h.roundIndex >= 1) return { cardIndex: tiers[0].index, isHidden: false };
    if (winners.length > 0) return { cardIndex: winners[0].index, isHidden: false };
    if (tiers.length > 0 && (wonFirst || (h.roundIndex === 0 && !lostFirst))) return { cardIndex: tiers[0].index, isHidden: false };

    const dump = asc[0];
    const hideDump = acts.canHideCard && !h.isMaoDeFerro && Math.random() < 0.35;
    return { cardIndex: dump.index, isHidden: hideDump };
  }

  function decideTurnAction(seat, state, acts, settings) {
    const h = state.hand;
    const p = state.players[seat];
    const diff = settings.difficulty;

    if (acts.canUseFourOuro && shouldUseFourOuro(seat, state, settings)) return { type: 'four_ouro' };
    if (acts.canCallFlor) return { type: 'flor' };

    if (acts.canCallEnvido && !h.envidoResolved && Math.random() < 0.65) {
      const es = D.calculateEnvidoScore(p.hand);
      if (es >= 31) return { type: 'envido', kind: 'real_envido' };
      if (es >= 27 || (diff === 'hard' && es >= 24 && Math.random() < 0.25)) return { type: 'envido', kind: 'envido' };
    }

    if (acts.canCallTruco) {
      const q = evaluateHandQuality(seat, state);
      const nextVal = acts.nextBetValue;
      const callFloor = nextVal === 3 ? 62 : nextVal === 6 ? 76 : nextVal === 9 ? 88 : 96;
      const bluffChance = diff === 'hard' ? 0.16 : diff === 'medium' ? 0.1 : 0.04;
      const board = getTrickStatus(seat, state);
      const goodSpotToBluff = nextVal === 3 && (h.trickResults[0] === p.team || board.myTeamWinning || h.roundIndex >= 1);

      if (q >= callFloor && Math.random() < 0.72) return { type: 'truco' };
      if (goodSpotToBluff && q >= 32 && Math.random() < bluffChance) return { type: 'truco' };
    }

    return Object.assign({ type: 'play' }, pickCardToPlay(seat, state, acts, settings));
  }

  Truco.BotAI = {
    decideCutDeck,
    pickBotSignal,
    evaluateHandQuality,
    decideMao11,
    decideBetResponse,
    decideEnvidoResponse,
    decideTurnAction,
  };
})(window);