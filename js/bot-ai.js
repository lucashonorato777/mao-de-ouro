/* =========================================================================
   Truco Catarinense — Inteligência Artificial dos Bots (1v1 e 2v2)
   Níveis: Fácil, Médio e Difícil — com coordenação de dupla, blefe,
   uso do 4 de Ouro, Mão de 11 e Envido/Flor.
   ========================================================================= */
(function (root) {
  const Truco = (root.Truco = root.Truco || {});
  const C = Truco.Constants;
  const D = Truco.Deck;

  function cardPowerScore(strength) {
    if (strength >= 104) return 100; // Espadão
    if (strength >= 103) return 96;  // Zap / Bastião
    if (strength >= 102) return 90;  // Copas / 7E
    if (strength >= 101) return 84;  // Espadas / 7O
    if (strength >= 100) return 78;  // Ouros (manilha mais fraca)
    // Cartas normais: 0 (4) .. 9 (3)
    const map = [4, 8, 13, 19, 25, 32, 39, 48, 56, 66];
    return map[Math.max(0, Math.min(9, strength))] || 0;
  }

  function evaluateHandQuality(seat, state) {
    const h = state.hand;
    const p = state.players[seat];
    if (!h || !p) return 0;

    // Soma poder das cartas ainda na mão
    let total = 0;
    let manilhas = 0;
    let highCount = 0;
    const powers = p.hand.map((c) => {
      const st = D.getCardStrength(c, h, false);
      if (st >= 100) manilhas++;
      else if (st >= 8) highCount++; // 2 ou 3
      return cardPowerScore(st);
    });
    powers.sort((a, b) => b - a);
    total += powers.reduce((a, b) => a + b, 0);

    // Média normalizada
    let q = powers.length > 0 ? total / powers.length : 0;
    if (manilhas >= 2) q += 32;
    else if (manilhas === 1 && highCount >= 1) q += 18;
    else if (manilhas === 1) q += 10;

    // Verifica situação das rodadas anteriores
    const myTeam = p.team;
    const r0 = h.trickResults[0];
    const r1 = h.trickResults[1];
    if (r0 === myTeam) q += 18; // ganhou a primeira!
    else if (r0 === 1 - myTeam) q -= 16;
    else if (r0 === 'tie') q += 4;

    if (r1 === myTeam) q += 22;
    else if (r1 === 1 - myTeam) q -= 22;

    // Verifica se já tem carta do time vencendo na vaza atual
    const board = getTrickStatus(seat, state);
    if (board.myTeamWinning && board.allOppsPlayed) {
      q += 28;
    } else if (board.myTeamWinning && board.myBestStrength >= 100) {
      q += 14;
    }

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
        if (tc.seat !== seat && tc.strength > partnerBestStrength) {
          partnerBestStrength = tc.strength;
        }
      } else {
        oppsPlayed++;
        if (tc.strength > oppBestStrength) oppBestStrength = tc.strength;
      }
    }

    const totalOpps = n / 2;
    const allOppsPlayed = oppsPlayed >= totalOpps;
    const partnerWinning =
      partnerBestStrength > -999 && partnerBestStrength > oppBestStrength;
    const myTeamWinning =
      myBestStrength > -999 && myBestStrength > oppBestStrength;

    return {
      myBestStrength,
      oppBestStrength,
      partnerBestStrength,
      partnerWinning,
      myTeamWinning,
      allOppsPlayed,
      isLeading: h.trickCards.length === 0,
      isLast: h.trickCards.length === n - 1,
    };
  }

  function shouldUseFourOuro(seat, state, settings) {
    const h = state.hand;
    const p = state.players[seat];
    if (!h || !p) return false;
    const diff = settings.difficulty;
    if (diff === 'easy') {
      return Math.random() < 0.45;
    }

    const currentQ = evaluateHandQuality(seat, state);
    const hasManilha = p.hand.some((c) => D.getCardStrength(c, h, false) >= 100);

    if (settings.fourOuroMode === 'direct') {
      // Simula troca direta: 4 de Ouro vira a nova vira → manilha vira 5
      const simulatedManilhaRank = D.getManilhaRankFromVira({ rank: 4, suit: 'ouros' });
      const simHand = Object.assign({}, h, { manilhaRank: simulatedManilhaRank });
      const fourIdx = p.hand.findIndex((c) => D.isFourOuro(c));
      const newCards = p.hand.slice();
      newCards[fourIdx] = h.vira;
      let simTotal = 0;
      for (const c of newCards) {
        simTotal += cardPowerScore(D.getCardStrength(c, simHand, false));
      }
      const simQ = simTotal / newCards.length;
      return simQ >= currentQ - 2;
    }

    // Modo monte: troca se não tiver manilha e a mão for fraca/mediana
    if (hasManilha && currentQ >= 52) return false;
    return currentQ < 44;
  }

  function decideMao11(seat, state, settings) {
    const myTeam = state.players[seat].team;
    const teamPlayers = state.players.filter((p) => p.team === myTeam);
    let totalQ = 0;
    for (const pl of teamPlayers) {
      totalQ += evaluateHandQuality(pl.seat, state);
    }
    const avgQ = totalQ / teamPlayers.length;
    if (settings.difficulty === 'easy') {
      return Math.random() < 0.65;
    }
    const threshold = settings.difficulty === 'hard' ? 40 : 37;
    return avgQ >= threshold;
  }

  function decideBetResponse(seat, state, settings) {
    const h = state.hand;
    const pb = h.pendingBet;
    if (!pb) return 'accept';
    const diff = settings.difficulty;
    const q = evaluateHandQuality(seat, state);
    const canRaise = pb.proposedStake < 12;
    const stake = pb.proposedStake;

    // Limites escalam com o valor apostado
    const acceptFloor =
      stake === 3 ? 34 : stake === 6 ? 50 : stake === 9 ? 65 : 78;
    const raiseFloor =
      stake === 3 ? 68 : stake === 6 ? 80 : 92;

    const jitter = diff === 'easy' ? (Math.random() - 0.5) * 26 : diff === 'medium' ? (Math.random() - 0.5) * 14 : (Math.random() - 0.5) * 8;
    const effQ = q + jitter;

    // Chance pequena de blefe no aumento (apenas Médio/Difícil)
    const bluffRaiseChance = diff === 'hard' ? 0.14 : diff === 'medium' ? 0.08 : 0;
    if (canRaise && (effQ >= raiseFloor || (stake === 3 && Math.random() < bluffRaiseChance))) {
      return 'raise';
    }
    if (effQ >= acceptFloor) {
      return 'accept';
    }
    return 'fold';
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
    if (pe.type === 'falta_envido') {
      return eScore >= 30 ? 'accept' : 'fold';
    }
    if (pe.type === 'envido' && eScore >= 31 && Math.random() < 0.55) {
      return 'real_envido';
    }
    if (eScore >= 26) return 'accept';
    if (settings.difficulty === 'easy' && Math.random() < 0.4) return 'accept';
    return 'fold';
  }

  function pickCardToPlay(seat, state, acts, settings) {
    const h = state.hand;
    const p = state.players[seat];
    const diff = settings.difficulty;
    const handEntries = p.hand.map((card, index) => ({
      index,
      card,
      strength: D.getCardStrength(card, h, false),
    }));
    const asc = handEntries.slice().sort((a, b) => a.strength - b.strength);
    const desc = handEntries.slice().sort((a, b) => b.strength - a.strength);

    // Fácil: mais aleatório
    if (diff === 'easy' && Math.random() < 0.35) {
      const pick = asc[Math.floor(Math.random() * asc.length)];
      return { cardIndex: pick.index, isHidden: false };
    }

    const board = getTrickStatus(seat, state);
    const myTeam = p.team;
    const wonFirst = h.trickResults[0] === myTeam;
    const lostFirst = h.trickResults[0] === 1 - myTeam;

    // 1. Se parceiro (2v2) já está vencendo a vaza:
    if (board.partnerWinning) {
      const shouldSave =
        board.allOppsPlayed ||
        board.partnerBestStrength >= 9 || // parceiro jogou 3 ou manilha
        (diff === 'hard' && board.partnerBestStrength >= 7);
      if (shouldSave) {
        const weak = asc[0];
        const hideIt = acts.canHideCard && weak.strength <= 3 && Math.random() < 0.45;
        return { cardIndex: weak.index, isHidden: hideIt };
      }
    }

    // 2. Se está abrindo a rodada (primeiro a jogar)
    if (board.isLeading) {
      if (h.roundIndex === 0) {
        // 1ª rodada: tenta fazer a primeira com carta boa, mas sem torrar Zap de cara se tiver opção
        if (asc.length === 3 && desc[0].strength >= 102 && desc[1].strength >= 7) {
          return { cardIndex: desc[1].index, isHidden: false };
        }
        return { cardIndex: desc[0].index, isHidden: false };
      }
      if (h.roundIndex === 1) {
        if (wonFirst) {
          // Ganhou a primeira: pode jogar a mais fraca para provocar empate ou guardar forte para 3ª
          if (desc[0].strength >= 100 && asc[0].strength < 7) {
            return { cardIndex: asc[0].index, isHidden: false };
          }
          return { cardIndex: desc[0].index, isHidden: false };
        }
        return { cardIndex: desc[0].index, isHidden: false };
      }
      // 3ª rodada
      return { cardIndex: desc[0].index, isHidden: false };
    }

    // 3. Se o adversário está vencendo (ou empatando):
    const target = board.oppBestStrength;
    const winners = asc.filter((e) => e.strength > target);
    const tiers = asc.filter((e) => e.strength === target);

    // Tenta empatar propositalmente se já ganhou a 1ª (empate na 2ª ou 3ª dá a vitória!)
    if ((wonFirst || h.roundIndex === 2) && tiers.length > 0 && h.roundIndex >= 1) {
      return { cardIndex: tiers[0].index, isHidden: false };
    }

    if (winners.length > 0) {
      // "Mata no menor": menor carta que supera o adversário
      const bestChoice = winners[0];
      // Na 1ª rodada, evita gastar manilha fortíssima se estiver em desvantagem? Em geral vale garantir a 1ª!
      return { cardIndex: bestChoice.index, isHidden: false };
    }

    // Se empatar for bom (1ª rodada ou perdeu a 1ª? Na 1ª rodada empatar é ok; se ganhou 1ª, empate vence!)
    if (tiers.length > 0 && (wonFirst || (h.roundIndex === 0 && !lostFirst))) {
      return { cardIndex: tiers[0].index, isHidden: false };
    }

    // Não consegue vencer nem empatar: descarta a mais fraca (pode esconder na 2ª/3ª)
    const dump = asc[0];
    const hideDump = acts.canHideCard && !h.isMaoDeFerro && Math.random() < 0.35;
    return { cardIndex: dump.index, isHidden: hideDump };
  }

  /**
   * Decide a próxima ação completa do bot na sua vez de jogar.
   * Retorna:
   *  - { type: 'four_ouro' }
   *  - { type: 'flor' }
   *  - { type: 'envido', kind }
   *  - { type: 'truco' }
   *  - { type: 'play', cardIndex, isHidden }
   */
  function decideTurnAction(seat, state, acts, settings) {
    const h = state.hand;
    const p = state.players[seat];
    const diff = settings.difficulty;

    // 1. Regra especial do 4 de Ouro
    if (acts.canUseFourOuro && shouldUseFourOuro(seat, state, settings)) {
      return { type: 'four_ouro' };
    }

    // 2. Flor (sempre canta!)
    if (acts.canCallFlor) {
      return { type: 'flor' };
    }

    // 3. Envido (apenas Gaudério 1ª rodada)
    if (acts.canCallEnvido && !h.envidoResolved && Math.random() < 0.65) {
      const es = D.calculateEnvidoScore(p.hand);
      if (es >= 31) return { type: 'envido', kind: 'real_envido' };
      if (es >= 27 || (diff === 'hard' && es >= 24 && Math.random() < 0.25)) {
        return { type: 'envido', kind: 'envido' };
      }
    }

    // 4. Pedir Truco / Aumentar
    if (acts.canCallTruco) {
      const q = evaluateHandQuality(seat, state);
      const nextVal = acts.nextBetValue;
      const callFloor = nextVal === 3 ? 62 : nextVal === 6 ? 76 : nextVal === 9 ? 88 : 96;
      const bluffChance =
        diff === 'hard' ? 0.16 : diff === 'medium' ? 0.1 : 0.04;

      const board = getTrickStatus(seat, state);
      const goodSpotToBluff =
        nextVal === 3 && (h.trickResults[0] === p.team || board.myTeamWinning || h.roundIndex >= 1);

      if (q >= callFloor && Math.random() < 0.72) {
        return { type: 'truco' };
      }
      if (goodSpotToBluff && q >= 32 && Math.random() < bluffChance) {
        return { type: 'truco' };
      }
    }

    // 5. Jogar uma carta
    const choice = pickCardToPlay(seat, state, acts, settings);
    return Object.assign({ type: 'play' }, choice);
  }

  Truco.BotAI = {
    evaluateHandQuality,
    decideMao11,
    decideBetResponse,
    decideEnvidoResponse,
    decideTurnAction,
  };
})(window);
