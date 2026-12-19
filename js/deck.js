/* =========================================================================
   Truco Catarinense — Baralho Espanhol (40 cartas) e Cálculos de Força
   ========================================================================= */
(function (root) {
  const Truco = (root.Truco = root.Truco || {});
  const C = Truco.Constants;

  function createDeck() {
    const deck = [];
    for (const suit of C.SUITS) {
      for (const rank of C.RANKS) {
        deck.push({
          id: `${rank}-${suit}`,
          rank,
          suit,
        });
      }
    }
    return deck;
  }

  function shuffleDeck(cards) {
    const arr = cards.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function getNextRank(rank) {
    const idx = C.STRENGTH_ASC.indexOf(rank);
    if (idx === -1) return null;
    return C.STRENGTH_ASC[(idx + 1) % C.STRENGTH_ASC.length];
  }

  function getManilhaRankFromVira(viraCard) {
    if (!viraCard) return null;
    return getNextRank(viraCard.rank);
  }

  function isFourOuro(card) {
    return !!card && card.rank === 4 && card.suit === 'ouros';
  }

  function getGauderioManilha(card) {
    if (!card) return null;
    return C.GAUDERIO_MANILHAS.find(
      (m) => m.rank === card.rank && m.suit === card.suit
    ) || null;
  }

  function isManilhaCard(card, handContext) {
    if (!card || !handContext) return false;
    if (handContext.manilhaMode === 'gauderio') {
      return !!getGauderioManilha(card);
    }
    if (!handContext.manilhaRank) return false;
    return card.rank === handContext.manilhaRank;
  }

  /**
   * Retorna força numérica comparável da carta na mão atual.
   * - Carta escondida: -1
   * - Cartas comuns: 0..9 (posição em STRENGTH_ASC)
   * - Manilhas Catarinense (vira): 100..103 (segundo preset de naipes)
   * - Manilhas Gaudério (fixas): 101..104
   */
  function getCardStrength(card, handContext, isHidden) {
    if (!card || isHidden) return -1;
    if (handContext && handContext.manilhaMode === 'gauderio') {
      const gm = getGauderioManilha(card);
      if (gm) return gm.strength;
    } else if (handContext && handContext.manilhaRank && card.rank === handContext.manilhaRank) {
      const preset =
        C.SUIT_ORDER_PRESETS[handContext.suitOrderPreset] ||
        C.SUIT_ORDER_PRESETS['bastos-copas-espadas-ouros'];
      const suitIdx = preset.asc.indexOf(card.suit);
      return 100 + (suitIdx >= 0 ? suitIdx : 0);
    }
    return C.STRENGTH_ASC.indexOf(card.rank);
  }

  function getCardLabel(card) {
    if (!card) return '?';
    const rName = C.RANK_NAMES[card.rank] || String(card.rank);
    const sMeta = C.SUIT_META[card.suit];
    return `${rName} de ${sMeta ? sMeta.name : card.suit}`;
  }

  function getCardShortLabel(card) {
    if (!card) return '?';
    const sMeta = C.SUIT_META[card.suit];
    return `${card.rank}${sMeta ? sMeta.symbol : ''}`;
  }

  function getManilhaLabel(handContext) {
    if (!handContext) return '—';
    if (handContext.manilhaMode === 'gauderio') {
      return 'Fixas';
    }
    if (!handContext.manilhaRank) return '—';
    const r = handContext.manilhaRank;
    const name = C.RANK_NAMES[r] || String(r);
    return r >= 10 || r === 1 ? `${r} (${name})` : `${r}`;
  }

  // ---- Envido / Flor (Modo Gaudério) ----
  function envidoCardValue(rank) {
    return rank >= 10 ? 0 : rank;
  }

  function hasFlor(cards) {
    if (!cards || cards.length < 3) return false;
    return cards[0].suit === cards[1].suit && cards[1].suit === cards[2].suit;
  }

  function calculateFlorScore(cards) {
    if (!hasFlor(cards)) return 0;
    return (
      20 +
      envidoCardValue(cards[0].rank) +
      envidoCardValue(cards[1].rank) +
      envidoCardValue(cards[2].rank)
    );
  }

  function calculateEnvidoScore(cards) {
    if (!cards || cards.length === 0) return 0;
    const bySuit = {};
    for (const c of cards) {
      if (!bySuit[c.suit]) bySuit[c.suit] = [];
      bySuit[c.suit].push(envidoCardValue(c.rank));
    }
    let best = 0;
    for (const suit of Object.keys(bySuit)) {
      const vals = bySuit[suit].sort((a, b) => b - a);
      if (vals.length >= 2) {
        best = Math.max(best, 20 + vals[0] + vals[1]);
      } else {
        best = Math.max(best, vals[0]);
      }
    }
    return best;
  }

  Truco.Deck = {
    createDeck,
    shuffleDeck,
    getNextRank,
    getManilhaRankFromVira,
    isFourOuro,
    isManilhaCard,
    getGauderioManilha,
    getCardStrength,
    getCardLabel,
    getCardShortLabel,
    getManilhaLabel,
    hasFlor,
    calculateFlorScore,
    calculateEnvidoScore,
  };
})(window);
