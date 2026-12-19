/* =========================================================================
   Mão de Ouro — Constantes, Sinais de Mesa, Perfis e Configurações
   ========================================================================= */
(function (root) {
  const Truco = (root.Truco = root.Truco || {});

  const SUITS = ['ouros', 'copas', 'espadas', 'bastos'];

  const SUIT_META = {
    ouros: { id: 'ouros', name: 'Ouros', short: 'O', symbol: '♦', color: '#c98a12', pintaGaps: 0 },
    copas: { id: 'copas', name: 'Copas', short: 'C', symbol: '♥', color: '#b91c1c', pintaGaps: 1 },
    espadas: { id: 'espadas', name: 'Espadas', short: 'E', symbol: '♠', color: '#1e3a5f', pintaGaps: 2 },
    bastos: { id: 'bastos', name: 'Bastos', short: 'B', symbol: '♣', color: '#2c5f2d', pintaGaps: 3 },
  };

  const RANKS = [1, 2, 3, 4, 5, 6, 7, 10, 11, 12];
  const STRENGTH_ASC = [4, 5, 6, 7, 10, 11, 12, 1, 2, 3];

  const RANK_NAMES = {
    1: 'Ás', 2: '2', 3: '3', 4: '4', 5: '5',
    6: '6', 7: '7', 10: 'Sota', 11: 'Cavalo', 12: 'Rei',
  };

  const SUIT_ORDER_PRESETS = {
    'bastos-copas-espadas-ouros': { label: 'Bastos > Copas > Espadas > Ouros', asc: ['ouros', 'espadas', 'copas', 'bastos'] },
    'espadas-bastos-copas-ouros': { label: 'Espadas > Bastos > Copas > Ouros', asc: ['ouros', 'copas', 'bastos', 'espadas'] },
    'ouros-espadas-copas-bastos': { label: 'Ouros > Espadas > Copas > Bastos', asc: ['bastos', 'copas', 'espadas', 'ouros'] },
  };

  const GAUDERIO_MANILHAS = [
    { rank: 1, suit: 'espadas', label: 'Espadão (1 de Espadas)', strength: 104 },
    { rank: 1, suit: 'bastos', label: 'Bastião (1 de Bastos)', strength: 103 },
    { rank: 7, suit: 'espadas', label: '7 de Espadas', strength: 102 },
    { rank: 7, suit: 'ouros', label: 'Sete Belo (7 de Ouros)', strength: 101 },
  ];

  const BET_STEPS = [
    { value: 1, name: 'Normal', callLabel: '' },
    { value: 3, name: 'Truco', callLabel: 'TRUCO!' },
    { value: 6, name: 'Seis', callLabel: 'SEIS!' },
    { value: 9, name: 'Nove', callLabel: 'NOVE!' },
    { value: 12, name: 'Doze', callLabel: 'DOZE!' },
  ];

  const ENVIDO_LEVELS = {
    envido: { id: 'envido', label: 'Envido', points: 2 },
    real_envido: { id: 'real_envido', label: 'Real Envido', points: 3 },
    falta_envido: { id: 'falta_envido', label: 'Falta Envido', points: 0 },
  };

  const TABLE_SIGNALS = [
    { id: 'zap', emoji: '😉', name: 'Piscada', meaning: 'Maior Manilha (Bastos/Espadão)', gesture: '😉 Piscou um olho pro parceiro!' },
    { id: 'copas', emoji: '🤨', name: 'Sobrancelha', meaning: '2ª Manilha (Copas/Bastião)', gesture: '🤨 Levantou a sobrancelha!' },
    { id: 'espadas', emoji: '😗', name: 'Biquinho', meaning: '3ª Manilha (Espadas)', gesture: '😗 Fez biquinho pro lado!' },
    { id: 'ouros', emoji: '👅', name: 'Ponta da Língua', meaning: '4ª Manilha (Ouros / 7 Belo)', gesture: '👅 Mostrou a ponta da língua!' },
    { id: 'tres', emoji: '😤', name: 'Morder Lábio', meaning: 'Tenho 3 (Carta Forte)', gesture: '😤 Mordeu o lábio discretamente!' },
    { id: 'dois', emoji: '🤷', name: 'Mexer Ombro', meaning: 'Tenho 2', gesture: '🤷 Levantou o ombro!' },
    { id: 'cego', emoji: '😑', name: 'Fechar os Olhos', meaning: 'Tô Cego (Nada na mão)', gesture: '😑 Fechou os dois olhos (cego)!' },
    { id: 'truca', emoji: '🫡', name: 'Queixada', meaning: 'Pode Trucar / Garanto!', gesture: '🫡 Deu uma queixada pra mesa!' },
  ];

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
    gameMode: '2v2',
    difficulty: 'medium',
    manilhaMode: 'catarinense',
    suitOrderPreset: 'bastos-copas-espadas-ouros',
    enableFourOuro: true,
    fourOuroMode: 'deck',
    enableMaoDeFerro: true,
    enableTrucoPartnerPeek: true,
    enableCutPassCard: true,
    enableSignals: true,
    animSpeed: 'normal',
    targetScore: 12,
    tripleTieRule: 'nobody',
    tallyStyle: 'matches',
    soundEnabled: true,
    enableEnvidoFlor: false,
  };

  const BOT_PROFILES = {
    partner: { name: 'Seu Joca', avatar: '🤠' },
    east: { name: 'Beto', avatar: '🎩' },
    west: { name: 'Chico', avatar: '🧔' },
    soloOpp: { name: 'Tião da Serra', avatar: '🧔' },
  };

  const BOT_QUIPS = {
    truco: ['TRUCO!', 'TRUCO, MARRECO!', 'TRUCO NA MESA!', 'DESCE AÍ, TRUCO!'],
    seis: ['SEIS, LADRÃO!', 'SEIS NESSA!', 'AUMENTO: SEIS!'],
    nove: ['NOVE, TCHÊ!', 'NOVE NA VEIA!', 'QUERO VER: NOVE!'],
    doze: ['DOZE NA MESA!', 'É DOZE OU NADA!', 'VALE TUDO: DOZE!'],
    accept: ['Cai!', 'Aceito!', 'Desce!', 'Tô dentro!', 'Pode mandar!'],
    fold: ['Corri...', 'Essa é tua.', 'Tô fora!', 'Não pago pra ver.'],
    fourOuro: ['Descartei o 4 de Ouro e troquei o coringa!', 'Tchau 4 de Ouro, vem carta nova!', 'Troquei o coringa!'],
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
    cutPass: ['Cortei no meio, olhei e passei pro parceiro!', 'Toma essa do corte, parceiro!', 'Olhei no corte e mandei pra dupla!'],
    cutKeep: ['Cortei e segurei essa pra mim!', 'Essa do corte fica comigo!'],
    cutSkip: ['Cortei seco, pode dar as cartas!', 'Só cortei o monte!'],
  };

  function pickQuip(category) {
    const list = BOT_QUIPS[category];
    if (!list || list.length === 0) return '';
    return list[Math.floor(Math.random() * list.length)];
  }

  Truco.Constants = {
    SUITS, SUIT_META, RANKS, STRENGTH_ASC, RANK_NAMES,
    SUIT_ORDER_PRESETS, GAUDERIO_MANILHAS, BET_STEPS, ENVIDO_LEVELS,
    TABLE_SIGNALS, DEFAULT_SETTINGS, BOT_PROFILES, BOT_QUIPS,
    PLAYER_AVATARS, PLAYER_TITLES, getPlayerTitle, pickQuip,
  };
})(window);