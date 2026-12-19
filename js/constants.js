/* =========================================================================
   Truco Catarinense — Constantes e Configurações
   ========================================================================= */
(function (root) {
  const Truco = (root.Truco = root.Truco || {});

  const SUITS = ['ouros', 'copas', 'espadas', 'bastos'];

  const SUIT_META = {
    ouros: {
      id: 'ouros',
      name: 'Ouros',
      short: 'O',
      symbol: '♦',
      color: '#c98a12',
      pintaGaps: 0, // borda contínua (clássico baralho espanhol)
    },
    copas: {
      id: 'copas',
      name: 'Copas',
      short: 'C',
      symbol: '♥',
      color: '#b91c1c',
      pintaGaps: 1, // 1 quebra na borda
    },
    espadas: {
      id: 'espadas',
      name: 'Espadas',
      short: 'E',
      symbol: '♠',
      color: '#1e3a5f',
      pintaGaps: 2, // 2 quebras na borda
    },
    bastos: {
      id: 'bastos',
      name: 'Bastos',
      short: 'B',
      symbol: '♣',
      color: '#2c5f2d',
      pintaGaps: 3, // 3 quebras na borda
    },
  };

  // Valores presentes no Baralho Espanhol de 40 cartas (sem 8 e sem 9)
  const RANKS = [1, 2, 3, 4, 5, 6, 7, 10, 11, 12];

  // Ordem base de força (da MAIS FRACA para a MAIS FORTE)
  // 4 < 5 < 6 < 7 < 10 < 11 < 12 < 1 < 2 < 3
  const STRENGTH_ASC = [4, 5, 6, 7, 10, 11, 12, 1, 2, 3];

  const RANK_NAMES = {
    1: 'Ás',
    2: '2',
    3: '3',
    4: '4',
    5: '5',
    6: '6',
    7: '7',
    10: 'Sota',
    11: 'Cavalo',
    12: 'Rei',
  };

  // Presets de desempate dos naipes das manilhas no Modo Vira
  // Ordem armazenada da MAIS FRACA para a MAIS FORTE
  const SUIT_ORDER_PRESETS = {
    'bastos-copas-espadas-ouros': {
      label: 'Bastos > Copas > Espadas > Ouros',
      asc: ['ouros', 'espadas', 'copas', 'bastos'],
    },
    'espadas-bastos-copas-ouros': {
      label: 'Espadas > Bastos > Copas > Ouros',
      asc: ['ouros', 'copas', 'bastos', 'espadas'],
    },
    'ouros-espadas-copas-bastos': {
      label: 'Ouros > Espadas > Copas > Bastos',
      asc: ['bastos', 'copas', 'espadas', 'ouros'],
    },
  };

  // Manilhas fixas no Modo Gaudério / Cego (maior -> menor)
  const GAUDERIO_MANILHAS = [
    { rank: 1, suit: 'espadas', label: 'Espadão (1 de Espadas)', strength: 104 },
    { rank: 1, suit: 'bastos', label: 'Bastião (1 de Bastos)', strength: 103 },
    { rank: 7, suit: 'espadas', label: '7 de Espadas', strength: 102 },
    { rank: 7, suit: 'ouros', label: 'Sete Belo (7 de Ouros)', strength: 101 },
  ];

  // Escalada de apostas do Truco
  const BET_STEPS = [
    { value: 1, name: 'Normal', callLabel: '' },
    { value: 3, name: 'Truco', callLabel: 'TRUCO!' },
    { value: 6, name: 'Seis', callLabel: 'SEIS!' },
    { value: 9, name: 'Nove', callLabel: 'NOVE!' },
    { value: 12, name: 'Doze', callLabel: 'DOZE!' },
  ];

  // Valores para Envido / Flor
  const ENVIDO_LEVELS = {
    envido: { id: 'envido', label: 'Envido', points: 2 },
    real_envido: { id: 'real_envido', label: 'Real Envido', points: 3 },
    falta_envido: { id: 'falta_envido', label: 'Falta Envido', points: 0 }, // calculado dinamicamente
  };


  const PLAYER_AVATARS = ['😎', '🤠', '🧔', '🎩', '🦊', '🦁', '👑', '🔥', '🃏', '🧉', '🍺', '⚡'];

  const PLAYER_TITLES = [
    { minWins: 0, title: 'Novato da Roda' },
    { minWins: 3, title: 'Truqueiro de Boteco' },
    { minWins: 8, title: 'Rei do 4 de Ouro' },
    { minWins: 15, title: 'Mestre Catarinense' },
    { minWins: 30, title: 'Lenda Mão de Ouro' },
  ];

  function getPlayerTitle(wins) {
    let current = PLAYER_TITLES[0].title;
    for (const t of PLAYER_TITLES) {
      if ((wins || 0) >= t.minWins) current = t.title;
    }
    return current;
  }

  const DEFAULT_SETTINGS = {
    playerAvatar: '😎',
    playerName: 'Você',
    gameMode: '2v2', // '1v1' | '2v2'
    difficulty: 'medium', // 'easy' | 'medium' | 'hard'
    manilhaMode: 'catarinense', // 'catarinense' | 'gauderio'
    suitOrderPreset: 'bastos-copas-espadas-ouros',
    enableFourOuro: true,
    fourOuroMode: 'deck', // 'deck' | 'direct'
    enableMaoDeFerro: true, // Mão às cegas (no escuro) quando empatado em 11x11 (ou 23x23)
    animSpeed: 'normal', // 'normal' (cinemático) | 'fast' (ágil)
    targetScore: 12, // 12 | 24
    tripleTieRule: 'nobody', // 'nobody' | 'mao'
    tallyStyle: 'matches', // 'matches' | 'beans'
    soundEnabled: true,
    enableEnvidoFlor: false,
  };

  // Perfis de bots
  const BOT_PROFILES = {
    partner: { name: 'Seu Joca', avatar: '🤠' },
    east: { name: 'Beto', avatar: '🎩' },
    west: { name: 'Chico', avatar: '🧔' },
    soloOpp: { name: 'Tião da Serra', avatar: '🧔' },
  };

  // Frases típicas para os balões de fala
  const BOT_QUIPS = {
    truco: ['TRUCO!', 'TRUCO, MARRECO!', 'TRUCO NA MESA!', 'DESCE AÍ, TRUCO!'],
    seis: ['SEIS, LADRÃO!', 'SEIS NESSA!', 'AUMENTO: SEIS!'],
    nove: ['NOVE, TCHÊ!', 'NOVE NA VEIA!', 'QUERO VER: NOVE!'],
    doze: ['DOZE NA MESA!', 'É DOZE OU NADA!', 'VALE TUDO: DOZE!'],
    accept: ['Cai!', 'Aceito!', 'Desce!', 'Tô dentro!', 'Pode mandar!'],
    fold: ['Corri...', 'Essa é tua.', 'Tô fora!', 'Não pago pra ver.'],
    fourOuro: ['Troquei o coringa!', 'Olha o 4 de Ouro!', 'Mudei a vira!'],
    winTrick1: ['Primeira é nossa!', 'Boa!', 'Começamos bem!'],
    partnerNice: ['Boa, parceiro!', 'Segura essa!', 'É nóis!'],
    tie: ['Cangou!', 'Embuchou!', 'Parda!'],
    hide: ['Escondi!', 'Vai no escuro!', 'Segredo...'],
    envido: ['ENVIDO!', 'Envido na mesa!'],
    realEnvido: ['REAL ENVIDO!'],
    faltaEnvido: ['FALTA ENVIDO!'],
    flor: ['FLOR! 🌹', 'Tenho Flor!'],
    contraFlor: ['CONTRA-FLOR!'],
    mao11Play: ['Vamos jogar!', 'Essa dá pra nós!'],
    mao11Fold: ['Melhor correr...', 'Não deu jogo.'],
    bluffWin: ['Era blefe! Haha!', 'Peguei no susto!'],
  };

  function pickQuip(category) {
    const list = BOT_QUIPS[category];
    if (!list || list.length === 0) return '';
    return list[Math.floor(Math.random() * list.length)];
  }

  Truco.Constants = {
    SUITS,
    SUIT_META,
    RANKS,
    STRENGTH_ASC,
    RANK_NAMES,
    SUIT_ORDER_PRESETS,
    GAUDERIO_MANILHAS,
    BET_STEPS,
    ENVIDO_LEVELS,
    DEFAULT_SETTINGS,
    BOT_PROFILES,
    BOT_QUIPS,
    PLAYER_AVATARS,
    PLAYER_TITLES,
    getPlayerTitle,
    pickQuip,
  };
})(window);
