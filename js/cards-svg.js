/* =========================================================================
   Truco Catarinense — Gerador SVG Fiel ao Baralho Espanhol
   Inclui "pintas" tradicionais na moldura (quebras no topo e base):
     Ouros = contínua (0) | Copas = 1 | Espadas = 2 | Bastos = 3
   ========================================================================= */
(function (root) {
  const Truco = (root.Truco = root.Truco || {});
  const C = Truco.Constants;

  // Desenha a moldura interna tradicional com pintas
  function renderPintaFrame(suit, color) {
    const x1 = 10;
    const x2 = 90;
    const y1 = 13;
    const y2 = 135;
    const w = x2 - x1;

    function hLineWithGaps(y, gaps) {
      if (gaps === 0) {
        return `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="${color}" stroke-width="1.8" stroke-linecap="round"/>`;
      }
      const gapW = gaps === 1 ? 14 : gaps === 2 ? 10 : 8;
      const segs = gaps + 1;
      const totalGap = gapW * gaps;
      const segW = (w - totalGap) / segs;
      let out = '';
      let cx = x1;
      for (let i = 0; i < segs; i++) {
        out += `<line x1="${cx.toFixed(1)}" y1="${y}" x2="${(cx + segW).toFixed(1)}" y2="${y}" stroke="${color}" stroke-width="1.8" stroke-linecap="round"/>`;
        cx += segW + gapW;
      }
      return out;
    }

    const gaps = C.SUIT_META[suit] ? C.SUIT_META[suit].pintaGaps : 0;
    return `
      <g opacity="0.72">
        ${hLineWithGaps(y1, gaps)}
        ${hLineWithGaps(y2, gaps)}
        <line x1="${x1}" y1="${y1}" x2="${x1}" y2="${y2}" stroke="${color}" stroke-width="1.4" opacity="0.75"/>
        <line x1="${x2}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="1.4" opacity="0.75"/>
      </g>
    `;
  }

  // ---- Símbolos de Naipe (centrados em 0,0) ----
  function pipOuro(scale = 1) {
    return `
      <g transform="scale(${scale})">
        <circle cx="0" cy="0" r="11" fill="#e6a817" stroke="#7c4d03" stroke-width="1.3"/>
        <circle cx="0" cy="0" r="8.2" fill="#f7ca44" stroke="#a66804" stroke-width="0.9"/>
        <g stroke="#9b5f03" stroke-width="0.9" stroke-linecap="round">
          <line x1="0" y1="-10.5" x2="0" y2="-8.3"/>
          <line x1="0" y1="8.3" x2="0" y2="10.5"/>
          <line x1="-10.5" y1="0" x2="-8.3" y2="0"/>
          <line x1="8.3" y1="0" x2="10.5" y2="0"/>
          <line x1="-7.3" y1="-7.3" x2="-5.8" y2="-5.8"/>
          <line x1="5.8" y1="5.8" x2="7.3" y2="7.3"/>
          <line x1="7.3" y1="-7.3" x2="5.8" y2="-5.8"/>
          <line x1="-5.8" y1="5.8" x2="-7.3" y2="7.3"/>
        </g>
        <circle cx="0" cy="0" r="3.4" fill="#c9800a" stroke="#7c4d03" stroke-width="0.8"/>
        <circle cx="-1.3" cy="-1.3" r="1.1" fill="#fff2b0" opacity="0.85"/>
        <path d="M-4.5,-5.2 A6,6 0 0,1 3.5,-6.2" fill="none" stroke="#fff7cf" stroke-width="1.4" stroke-linecap="round" opacity="0.75"/>
      </g>
    `;
  }

  function pipCopa(scale = 1) {
    return `
      <g transform="scale(${scale})">
        <!-- Base -->
        <path d="M-7,11 L7,11 L5.5,8.2 L-5.5,8.2 Z" fill="#d49b1d" stroke="#6f1d1b" stroke-width="0.9"/>
        <!-- Haste -->
        <rect x="-2" y="3" width="4" height="5.5" rx="1" fill="#b91c1c" stroke="#6f1d1b" stroke-width="0.8"/>
        <ellipse cx="0" cy="5.7" rx="3.4" ry="1.5" fill="#e6a817" stroke="#6f1d1b" stroke-width="0.7"/>
        <!-- Taça -->
        <path d="M-8.5,-9.5 C-9,-2 -6,3.8 0,4.2 C6,3.8 9,-2 8.5,-9.5 Z" fill="#c81e1e" stroke="#6f1d1b" stroke-width="1.1"/>
        <path d="M-6.2,-8.5 C-6.4,-3 -4.2,1.6 -1.5,2.2" fill="none" stroke="#fca5a5" stroke-width="1.5" stroke-linecap="round" opacity="0.65"/>
        <!-- Borda dourada -->
        <ellipse cx="0" cy="-9.5" rx="8.6" ry="2.2" fill="#f3c548" stroke="#6f1d1b" stroke-width="0.9"/>
        <ellipse cx="0" cy="-9.5" rx="6.2" ry="1.1" fill="#7f1d1d"/>
      </g>
    `;
  }

  function pipEspada(scale = 1) {
    return `
      <g transform="scale(${scale})">
        <!-- Lâmina -->
        <path d="M0,-13.5 L3.2,-7.5 L2.6,4.5 L-2.6,4.5 L-3.2,-7.5 Z" fill="#cbd5e1" stroke="#1e293b" stroke-width="0.95"/>
        <path d="M0,-13 L0,4.2" stroke="#1e3a5f" stroke-width="0.85" opacity="0.7"/>
        <path d="M-2.2,-7.2 L0,-12.5 L0,3.8 L-1.9,3.8 Z" fill="#f1f5f9" opacity="0.7"/>
        <!-- Guarda -->
        <path d="M-7,4.2 C-4,5.8 4,5.8 7,4.2 L6.5,6.4 C3.5,7.4 -3.5,7.4 -6.5,6.4 Z" fill="#d4a020" stroke="#422006" stroke-width="0.85"/>
        <!-- Cabo -->
        <rect x="-1.6" y="6.6" width="3.2" height="5.2" rx="0.8" fill="#1e3a5f" stroke="#0f172a" stroke-width="0.75"/>
        <circle cx="0" cy="12.6" r="2.2" fill="#e6a817" stroke="#422006" stroke-width="0.8"/>
      </g>
    `;
  }

  function pipBasto(scale = 1) {
    return `
      <g transform="scale(${scale})">
        <!-- Folhinhas verdes -->
        <path d="M-2.8,-5 C-8.5,-6.5 -9,-2 -4.5,-0.5 C-3.2,-0.1 -2.5,-2 -2.8,-5 Z" fill="#2f855a" stroke="#14532d" stroke-width="0.8"/>
        <path d="M3,-2 C8.5,-4 9.2,0.8 4.8,2.2 C3.5,2.6 2.8,0.6 3,-2 Z" fill="#38a169" stroke="#14532d" stroke-width="0.8"/>
        <!-- Clava / Basto -->
        <path d="M-2.4,12.2 C-2.8,6 -4.6,-2 -4.9,-8.5 C-5,-12.2 -1.8,-13.5 0,-13.5 C1.8,-13.5 5,-12.2 4.9,-8.5 C4.6,-2 2.8,6 2.4,12.2 C2.2,13.4 -2.2,13.4 -2.4,12.2 Z"
              fill="#7c4a1d" stroke="#3b1d06" stroke-width="1.05"/>
        <path d="M-1.5,-11.5 C-2,-5 -1.4,4 -0.9,10.5" stroke="#b9834e" stroke-width="1.3" stroke-linecap="round" opacity="0.65"/>
        <!-- Nó de madeira -->
        <ellipse cx="-1.5" cy="-6.5" rx="1.6" ry="1" fill="#4a280a"/>
        <ellipse cx="1.6" cy="1.8" rx="1.5" ry="0.9" fill="#4a280a"/>
        <path d="M-3.5,7.2 Q0,8.4 3.5,7.2" fill="none" stroke="#c9973e" stroke-width="1.4"/>
      </g>
    `;
  }

  function renderSuitPip(suit, x, y, scale, rot = 0) {
    let body = '';
    if (suit === 'ouros') body = pipOuro(scale);
    else if (suit === 'copas') body = pipCopa(scale);
    else if (suit === 'espadas') body = pipEspada(scale);
    else body = pipBasto(scale);
    return `<g transform="translate(${x},${y}) rotate(${rot})">${body}</g>`;
  }

  // ---- Ases Ornamentados (1) ----
  function renderAce(suit) {
    if (suit === 'ouros') {
      return `
        <g transform="translate(50,74)">
          <circle cx="0" cy="0" r="30" fill="#fef3c7" stroke="#c98a12" stroke-width="1.2" opacity="0.6"/>
          <g stroke="#b47509" stroke-width="1.6" stroke-linecap="round">
            ${Array.from({ length: 12 }, (_, i) => {
              const a = (i * 30 * Math.PI) / 180;
              const x1 = Math.cos(a) * 23;
              const y1 = Math.sin(a) * 23;
              const x2 = Math.cos(a) * 32;
              const y2 = Math.sin(a) * 32;
              return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`;
            }).join('')}
          </g>
          ${pipOuro(2.05)}
          <circle cx="0" cy="0" r="14" fill="none" stroke="#7c4d03" stroke-width="0.9" stroke-dasharray="2.5 2"/>
        </g>
      `;
    }
    if (suit === 'copas') {
      return `
        <g transform="translate(50,75)">
          <path d="M-24,26 Q0,34 24,26" fill="none" stroke="#c98a12" stroke-width="2" opacity="0.7"/>
          <path d="M-19,-26 L-12,-33 L0,-27 L12,-33 L19,-26 L16,-20 L-16,-20 Z" fill="#f3c548" stroke="#6f1d1b" stroke-width="1.1"/>
          ${pipCopa(2.2)}
          <circle cx="-13" cy="-28" r="1.8" fill="#b91c1c"/>
          <circle cx="0" cy="-28" r="2.2" fill="#b91c1c"/>
          <circle cx="13" cy="-28" r="1.8" fill="#b91c1c"/>
        </g>
      `;
    }
    if (suit === 'espadas') {
      // Espadão icônico!
      return `
        <g transform="translate(50,74)">
          <ellipse cx="0" cy="0" rx="22" ry="38" fill="rgba(30,58,95,0.06)" stroke="#c98a12" stroke-width="1.2" stroke-dasharray="3 2.5"/>
          <path d="M-24,18 C-28,0 -22,-22 -8,-30" fill="none" stroke="#2f855a" stroke-width="2.2" stroke-linecap="round"/>
          <path d="M24,18 C28,0 22,-22 8,-30" fill="none" stroke="#2f855a" stroke-width="2.2" stroke-linecap="round"/>
          <g transform="scale(1.25)">
            <path d="M0,-33 L5.6,-21 L4.4,12 L-4.4,12 L-5.6,-21 Z" fill="#d8e1eb" stroke="#0f172a" stroke-width="1.15"/>
            <path d="M0,-32 L0,11.5" stroke="#1e3a5f" stroke-width="1.2"/>
            <path d="M-4,-20 L0,-31.5 L0,11 L-3.4,11 Z" fill="#f8fafc" opacity="0.72"/>
            <path d="M-15,10.5 C-8,14 8,14 15,10.5 L14,14.5 C7,17 -7,17 -14,14.5 Z" fill="#e6a817" stroke="#422006" stroke-width="1.1"/>
            <circle cx="-14.5" cy="12" r="2.6" fill="#f5c94c" stroke="#422006" stroke-width="0.9"/>
            <circle cx="14.5" cy="12" r="2.6" fill="#f5c94c" stroke="#422006" stroke-width="0.9"/>
            <rect x="-3" y="14.5" width="6" height="12" rx="1.4" fill="#1e3a5f" stroke="#0f172a" stroke-width="1"/>
            <path d="M-3,17.5 L3,19.5 M-3,21.5 L3,23.5" stroke="#d4a64a" stroke-width="1"/>
            <circle cx="0" cy="29.5" r="4.2" fill="#e6a817" stroke="#422006" stroke-width="1.1"/>
          </g>
        </g>
      `;
    }
    // Bastião icônico!
    return `
      <g transform="translate(50,74)">
        <g transform="scale(1.18)">
          <!-- Folhas grandes -->
          <path d="M-6,-18 C-21,-22 -24,-10 -12,-5 C-8,-3 -5,-8 -6,-18 Z" fill="#2f855a" stroke="#14532d" stroke-width="1.1"/>
          <path d="M7,-10 C22,-16 25,-3 13,2 C8,4 5,-1 7,-10 Z" fill="#38a169" stroke="#14532d" stroke-width="1.1"/>
          <path d="M-6,4 C-20,2 -22,12 -11,16 C-7,17 -4,12 -6,4 Z" fill="#48bb78" stroke="#14532d" stroke-width="1"/>
          <path d="M6,10 C19,8 21,17 10,20 C7,21 4,16 6,10 Z" fill="#2f855a" stroke="#14532d" stroke-width="1"/>
          <!-- Basto central -->
          <path d="M-6,29 C-7,14 -11,-8 -11.5,-22 C-11.8,-30 -4.2,-33 0,-33 C4.2,-33 11.8,-30 11.5,-22 C11,-8 7,14 6,29 C5.5,32.5 -5.5,32.5 -6,29 Z"
                fill="#7c4a1d" stroke="#3b1d06" stroke-width="1.4"/>
          <path d="M-3.5,-28 C-5,-12 -3.5,10 -2.2,26" stroke="#c7925b" stroke-width="2.2" stroke-linecap="round" opacity="0.65"/>
          <ellipse cx="-3.5" cy="-16" rx="3.4" ry="2.2" fill="#4a280a"/>
          <ellipse cx="4.2" cy="-2" rx="3" ry="1.9" fill="#4a280a"/>
          <ellipse cx="-2" cy="12" rx="2.8" ry="1.8" fill="#4a280a"/>
          <!-- Fita dourada -->
          <rect x="-8.5" y="17.5" width="17" height="5" rx="2" fill="#e6a817" stroke="#5c3603" stroke-width="0.9"/>
        </g>
      </g>
    `;
  }

  // ---- Figuras: 10 (Sota), 11 (Cavalo), 12 (Rei) ----
  function renderCourtFigure(rank, suit) {
    const suitColor = C.SUIT_META[suit].color;
    const pip = renderSuitPip(suit, 71, 56, 0.92, suit === 'espadas' ? -15 : 0);

    if (rank === 10) {
      // Sota (Valete / Pajem em pé com túnica colorida)
      return `
        <g>
          <rect x="16" y="24" width="68" height="100" rx="6" fill="rgba(212,166,74,0.09)" stroke="rgba(160,115,35,0.35)" stroke-width="1"/>
          <!-- Chapéu com pluma -->
          <path d="M31,42 C34,30 52,29 56,42 Z" fill="${suitColor}" stroke="#26170c" stroke-width="1.1"/>
          <path d="M46,31 C53,22 63,24 62,31" fill="none" stroke="#f59e0b" stroke-width="2.5" stroke-linecap="round"/>
          <!-- Rosto -->
          <circle cx="43" cy="48" r="8.5" fill="#f3d2b3" stroke="#5c3d28" stroke-width="1"/>
          <circle cx="40.5" cy="47" r="1.1" fill="#1e1810"/>
          <circle cx="45.8" cy="47" r="1.1" fill="#1e1810"/>
          <path d="M41.5,52 Q43.5,53.6 45.5,52" fill="none" stroke="#7c3f2c" stroke-width="0.9"/>
          <!-- Túnica -->
          <path d="M29,60 C34,56 52,56 57,60 L60,97 L26,97 Z" fill="${suitColor}" stroke="#23160c" stroke-width="1.2"/>
          <path d="M43,58 L43,97" stroke="#f3c548" stroke-width="2.2"/>
          <rect x="28" y="80" width="30" height="5" fill="#2b180a"/>
          <rect x="39" y="79" width="8" height="7" rx="1" fill="#f3c548" stroke="#5c3603" stroke-width="0.8"/>
          <!-- Gola -->
          <path d="M34,58 L43,66 L52,58" fill="#fdf6e6" stroke="#8a6c40" stroke-width="0.9"/>
          <!-- Botas -->
          <path d="M30,97 L38,97 L38,116 L27,116 Z" fill="#3a2210" stroke="#1e1209" stroke-width="0.9"/>
          <path d="M48,97 L56,97 L59,116 L48,116 Z" fill="#3a2210" stroke="#1e1209" stroke-width="0.9"/>
          <!-- Braço segurando o naipe -->
          <path d="M55,63 L67,58 L66,65 L55,70 Z" fill="#f3c548" stroke="#422006" stroke-width="0.8"/>
          ${pip}
          <text x="50" y="121" text-anchor="middle" font-size="7.5" font-weight="800" fill="#5b3d1e" letter-spacing="1.2" font-family="Georgia,serif">SOTA</text>
        </g>
      `;
    }

    if (rank === 11) {
      // Cavalo (Cavaleiro montado em cavalo empinado)
      return `
        <g>
          <rect x="16" y="24" width="68" height="100" rx="6" fill="rgba(212,166,74,0.09)" stroke="rgba(160,115,35,0.35)" stroke-width="1"/>
          <!-- Corpo do cavalo -->
          <path d="M24,108 L28,89 C29,82 40,78 52,78 C58,72 62,60 72,58 C78,57 80,62 76,68 C72,73 66,76 66,85 L68,108 L61,108 L59,93 L38,93 L33,108 Z"
                fill="#8c542b" stroke="#2c1607" stroke-width="1.2"/>
          <!-- Crina e cauda -->
          <path d="M24,89 C18,93 17,102 22,107" fill="none" stroke="#2c1607" stroke-width="3.2" stroke-linecap="round"/>
          <path d="M57,74 C60,65 65,58 69,56" fill="none" stroke="#2c1607" stroke-width="2.6" stroke-linecap="round"/>
          <circle cx="72.5" cy="62" r="1.2" fill="#111"/>
          <!-- Manta real -->
          <path d="M32,80 L55,80 L53,93 L34,93 Z" fill="${suitColor}" stroke="#f3c548" stroke-width="1.2"/>
          <!-- Cavaleiro -->
          <circle cx="43" cy="49" r="7.5" fill="#f3d2b3" stroke="#5c3d28" stroke-width="1"/>
          <path d="M35,45 C36,36 50,36 51,45 Z" fill="#64748b" stroke="#1e293b" stroke-width="1"/>
          <path d="M44,36 C50,29 58,31 56,37" fill="none" stroke="${suitColor}" stroke-width="2.5" stroke-linecap="round"/>
          <path d="M33,57 L52,57 L55,81 L32,81 Z" fill="${suitColor}" stroke="#23160c" stroke-width="1.1"/>
          <path d="M35,58 L50,80" stroke="#f3c548" stroke-width="2"/>
          ${renderSuitPip(suit, 27, 56, 0.85, -12)}
          <text x="50" y="121" text-anchor="middle" font-size="7.2" font-weight="800" fill="#5b3d1e" letter-spacing="0.9" font-family="Georgia,serif">CAVALO</text>
        </g>
      `;
    }

    // Rei (12 — Coroa dourada, barba real, manto)
    return `
      <g>
        <rect x="16" y="24" width="68" height="100" rx="6" fill="rgba(212,166,74,0.12)" stroke="rgba(180,130,30,0.5)" stroke-width="1.2"/>
        <!-- Manto real -->
        <path d="M22,115 L26,64 C32,56 58,56 64,64 L68,115 Z" fill="${suitColor}" stroke="#26170c" stroke-width="1.3"/>
        <path d="M36,62 L54,62 L52,115 L38,115 Z" fill="#fdf6e6" opacity="0.22"/>
        <!-- Gola de arminho -->
        <path d="M28,60 Q45,69 62,60 L60,68 Q45,76 30,68 Z" fill="#fffdf6" stroke="#b99c6b" stroke-width="0.9"/>
        <circle cx="35" cy="66" r="1.1" fill="#1e1810"/>
        <circle cx="45" cy="69" r="1.1" fill="#1e1810"/>
        <circle cx="55" cy="66" r="1.1" fill="#1e1810"/>
        <!-- Rosto + Barba -->
        <circle cx="45" cy="49" r="9" fill="#f3d2b3" stroke="#5c3d28" stroke-width="1"/>
        <path d="M36,52 C37,62 53,62 54,52 C51,55 39,55 36,52 Z" fill="#cbd5e1" stroke="#64748b" stroke-width="0.8"/>
        <circle cx="42" cy="47.5" r="1.15" fill="#1e1810"/>
        <circle cx="48" cy="47.5" r="1.15" fill="#1e1810"/>
        <!-- Coroa Dourada -->
        <path d="M33,42 L35,30 L40.5,36 L45,27 L49.5,36 L55,30 L57,42 Z" fill="#f5c542" stroke="#6e4502" stroke-width="1.1"/>
        <circle cx="45" cy="36.5" r="2" fill="#dc2626"/>
        <circle cx="39" cy="38.5" r="1.3" fill="#2563eb"/>
        <circle cx="51" cy="38.5" r="1.3" fill="#16a34a"/>
        <!-- Cetro + naipe -->
        <line x1="69" y1="98" x2="69" y2="59" stroke="#e6a817" stroke-width="2.6" stroke-linecap="round"/>
        ${pip}
        <text x="50" y="121" text-anchor="middle" font-size="8" font-weight="900" fill="#5b3d1e" letter-spacing="1.6" font-family="Georgia,serif">REI</text>
      </g>
    `;
  }

  // ---- Layout dos Pips (2..7) ----
  const PIP_LAYOUTS = {
    2: [[50, 44], [50, 104]],
    3: [[50, 38], [50, 74], [50, 110]],
    4: [[32, 42], [68, 42], [32, 106], [68, 106]],
    5: [[32, 40], [68, 40], [50, 74], [32, 108], [68, 108]],
    6: [[32, 38], [68, 38], [32, 74], [68, 74], [32, 110], [68, 110]],
    7: [[32, 38], [68, 38], [50, 56], [32, 74], [68, 74], [32, 110], [68, 110]],
  };

  function renderPips(rank, suit) {
    const coords = PIP_LAYOUTS[rank] || [[50, 74]];
    const scale = rank >= 6 ? 0.96 : rank >= 4 ? 1.04 : 1.15;
    return coords
      .map(([x, y]) => renderSuitPip(suit, x, y, scale, y > 88 && suit === 'copas' ? 0 : 0))
      .join('');
  }

  let svgUidCounter = 0;

  // ---- Renderiza Frente da Carta ----
  function renderCardFrontSVG(card, uid) {
    const meta = C.SUIT_META[card.suit] || C.SUIT_META.ouros;
    const rankStr = String(card.rank);
    svgUidCounter++;
    const gid = `bg_${uid || card.id}_${svgUidCounter}`;

    let centerArt = '';
    if (card.rank === 1) {
      centerArt = renderAce(card.suit);
    } else if (card.rank >= 10) {
      centerArt = renderCourtFigure(card.rank, card.suit);
    } else {
      centerArt = renderPips(card.rank, card.suit);
    }

    return `
      <svg viewBox="0 0 100 148" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${Truco.Deck.getCardLabel(card)}">
        <defs>
          <linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#fffaf0"/>
            <stop offset="65%" stop-color="#f7ecd2"/>
            <stop offset="100%" stop-color="#ebd9b0"/>
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="100" height="148" rx="8" fill="url(#${gid})"/>
        <rect x="2.5" y="2.5" width="95" height="143" rx="6" fill="none" stroke="#c8b082" stroke-width="0.8"/>

        <!-- Moldura com Pintas -->
        ${renderPintaFrame(card.suit, meta.color)}

        <!-- Arte Central -->
        ${centerArt}

        <!-- Índice Superior Esquerdo -->
        <text x="15" y="27" text-anchor="middle" font-family="Georgia, serif" font-size="${rankStr.length > 1 ? 14 : 16}" font-weight="900" fill="${meta.color}">${rankStr}</text>
        ${renderSuitPip(card.suit, 15, 36, 0.34)}

        <!-- Índice Inferior Direito (invertido) -->
        <g transform="translate(100,148) rotate(180)">
          <text x="15" y="27" text-anchor="middle" font-family="Georgia, serif" font-size="${rankStr.length > 1 ? 14 : 16}" font-weight="900" fill="${meta.color}">${rankStr}</text>
          ${renderSuitPip(card.suit, 15, 36, 0.34)}
        </g>
      </svg>
    `;
  }

  // ---- Renderiza Verso Clássico Espanhol ----
  function renderCardBackSVG() {
    return `
      <svg viewBox="0 0 100 148" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Carta virada para baixo">
        <defs>
          <pattern id="trucoBackPat" width="12" height="12" patternUnits="userSpaceOnUse">
            <path d="M6,0 L12,6 L6,12 L0,6 Z" fill="none" stroke="#d4a64a" stroke-width="0.7" opacity="0.48"/>
            <circle cx="6" cy="6" r="1.2" fill="#f3c548" opacity="0.4"/>
          </pattern>
          <radialGradient id="trucoBackBg" cx="50%" cy="48%" r="70%">
            <stop offset="0%" stop-color="#8b1e24"/>
            <stop offset="70%" stop-color="#5c1015"/>
            <stop offset="100%" stop-color="#36080b"/>
          </radialGradient>
        </defs>
        <rect x="0" y="0" width="100" height="148" rx="8" fill="#fdf6e6"/>
        <rect x="6" y="6" width="88" height="136" rx="5" fill="url(#trucoBackBg)" stroke="#d4a64a" stroke-width="1.6"/>
        <rect x="10" y="10" width="80" height="128" rx="3" fill="url(#trucoBackPat)" stroke="#f2cf78" stroke-width="0.8" opacity="0.95"/>
        <!-- Medalhão central -->
        <g transform="translate(50,74)">
          <circle cx="0" cy="0" r="22" fill="#460a0f" stroke="#f2cf78" stroke-width="1.6"/>
          <circle cx="0" cy="0" r="17" fill="none" stroke="#d4a64a" stroke-width="0.9" stroke-dasharray="2.5 2"/>
          <polygon points="0,-14 4,-4 14,0 4,4 0,14 -4,4 -14,0 -4,-4" fill="#f2cf78" opacity="0.92"/>
          <circle cx="0" cy="0" r="4" fill="#8b1e24" stroke="#fff3c4" stroke-width="1"/>
        </g>
        <!-- Cantoneiras douradas -->
        <circle cx="15" cy="15" r="2.2" fill="#f2cf78"/>
        <circle cx="85" cy="15" r="2.2" fill="#f2cf78"/>
        <circle cx="15" cy="133" r="2.2" fill="#f2cf78"/>
        <circle cx="85" cy="133" r="2.2" fill="#f2cf78"/>
      </svg>
    `;
  }

  /**
   * Cria um elemento DOM pronto da carta (frente ou verso), com selos opcionais.
   */
  function createCardElement(card, options = {}) {
    const {
      faceDown = false,
      size = 'normal', // 'normal' | 'sm' | 'trick'
      isManilha = false,
      isFourOuroHighlight = false,
      hiddenBadge = false,
    } = options;

    const el = document.createElement('div');
    el.className = 'sp-card';
    if (size === 'sm') el.classList.add('sm');
    if (size === 'trick') el.classList.add('trick');
    if (!faceDown && isManilha) el.classList.add('is-manilha');
    if (!faceDown && isFourOuroHighlight) el.classList.add('is-four-ouro');

    if (faceDown || !card) {
      el.innerHTML = renderCardBackSVG();
    } else {
      el.innerHTML = renderCardFrontSVG(card);
    }

    if (hiddenBadge) {
      const badge = document.createElement('span');
      badge.className = 'trick-hidden-badge';
      badge.textContent = 'ESCONDIDA';
      el.appendChild(badge);
    }

    return el;
  }

  Truco.CardsSVG = {
    renderCardFrontSVG,
    renderCardBackSVG,
    createCardElement,
  };
})(window);
