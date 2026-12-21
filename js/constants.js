/* =========================================================================
   Mão de Ouro — Constantes, Sinais de Mesa, Bots Memes 2026 e Configurações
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

  const PLAYER_AVATARS = ['😎', '🧌', '🤠', '🧔', '🎩', '🦊', '🦁', '👑', '🔥', '🃏', '🧉', '🍺', '🗿', '⚡'];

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
    musicEnabled: true,
    enableEnvidoFlor: false,
  };

  // Pool de Bots Temáticos (Memes BR atualizados até 2026, com Sherex em destaque!)
  const MEME_BOT_POOL = [
    {
      id: 'sherex',
      name: 'Sherex',
      avatar: '🧌',
      featured: true,
      quips: {
        truco: ['TRUCO DO PÂNTANO!', 'SAI DO MEU PÂNTANO! TRUCO!', 'FAZ O URRO: TRUCO! 🧌'],
        seis: ['SEIS CAMADAS DE CEBOLA!', 'FAZ O URRO MAIS ALTO: SEIS!'],
        nove: ['NOVE NO PÂNTANO! 🧌', 'QUEBRANDO O BARRACO: NOVE!'],
        doze: ['DOZE DO OGRO! VEM PRO PÂNTANO!', 'É DOZE OU NADA, BURRO!'],
        accept: ['Faz o urro! Aceito!', 'Cai pro pântano!', 'Tô dentro, manda!'],
        fold: ['Voltei pro pântano...', 'Deixa quieto, burro... corri.'],
        fourOuro: ['4 de Ouro no pântano! Troquei o coringa! 🧌', 'Xô 4 de Ouro, vem carta braba!'],
        tie: ['Empachou no pântano!', 'Empachou tudo, burro!'],
        winTrick1: ['Pântano dominado!', 'Essa primeira é do Sherex!'],
        cutPass: ['Cortei no pântano e passei a braba pro parceiro!'],
      },
    },
    {
      id: 'calabreso',
      name: 'Calabreso',
      avatar: '🌭',
      quips: {
        truco: ['CALMA, CALABRESO! TRUCO!', 'TRUCO, SEU CALABRESO!'],
        seis: ['CALMA QUE VIROU SEIS!', 'SEIS, CALABRESO!'],
        accept: ['Calma, eu aceito!', 'Desce aí, calabreso!'],
        fold: ['Calma, corri...', 'Tô calmo, essa é tua.'],
        tie: ['Empachou, calabreso!', 'Calma que empachou!'],
        fourOuro: ['Calma, calabreso! Troquei o 4 de Ouro!'],
      },
    },
    {
      id: 'casca_de_bala',
      name: 'Casca de Bala',
      avatar: '🤠',
      quips: {
        truco: ['TRUCO, CASCA DE BALA!', 'EU E MEU CASCA DE BALA: TRUCO!'],
        accept: ['Bora, casca de bala! Aceito!', 'Desce que a dupla segura!'],
        partnerNice: ['É nóis, casca de bala!', 'Parceiro raiz demais!'],
        tie: ['Empachou, casca de bala!'],
        cutPass: ['Cortei e mandei pro meu casca de bala!'],
      },
    },
    {
      id: 'amostradinho',
      name: 'Amostradinho',
      avatar: '😏',
      quips: {
        truco: ['BORA, AMOSTRADINHO! TRUCO!', 'TRUCO PRA APARECER NA RODA!'],
        seis: ['OLHA O AMOSTRADINHO PEDINDO SEIS!'],
        accept: ['Claro que aceito, gosto de aparecer!'],
        fold: ['Fui amostradinho demais... corri!'],
        fourOuro: ['Olha eu de amostradinho trocando o 4 de Ouro!'],
        tie: ['Empachou, seu amostradinho!'],
      },
    },
    {
      id: 'clt_cansado',
      name: 'CLT Cansado',
      avatar: '😮‍💨',
      quips: {
        truco: ['Escala 6x1 mas o TRUCO tá em dia!', 'TRUCO ANTES DE BATER O PONTO!'],
        accept: ['Aceito, só quero terminar o expediente...', 'Bora, já tô cansado mesmo.'],
        fold: ['Bati o ponto e corri...', 'Sem hora extra nessa mão.'],
        tie: ['Empachou igual busão na segunda!'],
        fourOuro: ['Pelo menos o 4 de Ouro me deu folga! Troquei!'],
      },
    },
    {
      id: 'aura_9999',
      name: 'Aura +9999',
      avatar: '🗿',
      quips: {
        truco: ['TRUCO! +10000 DE AURA 🗿', 'FARMANDO AURA: TRUCO!'],
        seis: ['SEIS! AURA IMBATÍVEL 🗿'],
        accept: ['Aura intacta. Aceito.', 'Sem perder aura: desce!'],
        fold: ['-5000 de aura... corri.'],
        fourOuro: ['4 de Ouro? Aura infinita trocando o coringa!'],
        tie: ['Empachou, aura empatada!'],
      },
    },
    {
      id: 'moggador',
      name: 'Moggador',
      avatar: '🤫',
      quips: {
        truco: ['MOGGADO! TRUCO! 🤫', 'TRUCO SEM QUEBRAR O MEWING!'],
        accept: ['Nem me moggou. Aceito!', 'Desce que eu moggo essa mesa!'],
        fold: ['Fui moggado nessa... corri.'],
        tie: ['Empachou o mewing!'],
        winTrick1: ['Moggados na primeira!'],
      },
    },
    {
      id: 'tigrinho_falido',
      name: 'Tigrinho Falido',
      avatar: '🐯',
      quips: {
        truco: ['SOLTA A CARTA, TIGRINHO! TRUCO!', 'AGORA PAGA! TRUCO!'],
        seis: ['DOBREI A BANCA: SEIS!'],
        accept: ['All-in no truco! Aceito!', 'Horário pagante, desce!'],
        fold: ['Quebrei a banca... corri!'],
        fourOuro: ['Bugou a plataforma! Troquei o 4 de Ouro!'],
        tie: ['Empachou, não soltou a carta!'],
      },
    },
    {
      id: 'receba',
      name: 'Receba',
      avatar: '🧤',
      quips: {
        truco: ['RECEBA ESSE TRUCO!', 'GRAÇAS A DEUS! TRUCO!'],
        seis: ['RECEBA SEIS! O MELHOR DO MUNDO!'],
        accept: ['RECEBA! Tô dentro!', 'Aqui é o melhor da mesa, aceito!'],
        winTrick1: ['RECEBA! Primeira é nossa!'],
        tie: ['Empachou, mas RECEBA!'],
      },
    },
    {
      id: 'bora_bill',
      name: 'Bora Bill',
      avatar: '📣',
      quips: {
        truco: ['BORA BILL! TRUCO!', 'TRUCO DO FI DO BILL!'],
        accept: ['BORA BILL! Aceito!'],
        fold: ['Correu o fi do Bill...'],
        tie: ['Empachou, bora Bill!'],
      },
    },
    {
      id: 'gege',
      name: 'Gegê',
      avatar: '😎',
      quips: {
        truco: ['GG EZ! TRUCO!', 'TRUCO, JÁ ERA A PARTIDA!'],
        accept: ['Aceito, já deu GG!'],
        fold: ['Dei FF... corri!'],
        tie: ['Empachou, quase GG!'],
      },
    },
    {
      id: 'la_ele',
      name: 'Lá Ele 3000',
      avatar: '🤨',
      quips: {
        truco: ['TRUCO! E LÁ ELE!', 'LÁ ELE MIL VEZES! TRUCO!'],
        accept: ['Aceito, mas lá ele!', 'Cai pra dentro!'],
        fold: ['Sai fora, lá ele! Corri.'],
        tie: ['Empachou! Lá ele!'],
      },
    },
    {
      id: 'miranha_br',
      name: 'Miranha BR',
      avatar: '🕷️',
      quips: {
        truco: ['SENTIDO ARANHA APITOU: TRUCO!', 'TRUCO NA TEIA!'],
        accept: ['Segurei na teia! Aceito!'],
        tie: ['Empachou igual os 3 Miranhas apontando!'],
      },
    },
    {
      id: 'capivara_sc',
      name: 'Capivara de SC',
      avatar: '🦫',
      quips: {
        truco: ['TRUCO DE BOA NA LAGOA!', 'DEIXA COM A CAPIVARA: TRUCO!'],
        accept: ['De boa, aceito!', 'Tranquilão, pode mandar!'],
        tie: ['Empachou de boa na lagoa!'],
        fourOuro: ['Capivara catarinense trocou o 4 de Ouro!'],
      },
    },
  ];

  function getBotProfileById(id) {
    if (!id) return null;
    return MEME_BOT_POOL.find((b) => b.id === id) || null;
  }

  function pickMemeBots(count, excludeIds = [], preferSherex = true) {
    const excluded = new Set(excludeIds || []);
    const available = MEME_BOT_POOL.filter((b) => !excluded.has(b.id));
    const pool = available.length >= count ? available.slice() : MEME_BOT_POOL.slice();

    // Fisher-Yates shuffle
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }

    const picked = [];
    if (preferSherex && count > 0 && !excluded.has('sherex') && Math.random() < 0.65) {
      const shIdx = pool.findIndex((b) => b.id === 'sherex');
      if (shIdx !== -1) {
        picked.push(pool.splice(shIdx, 1)[0]);
      }
    }

    while (picked.length < count && pool.length > 0) {
      picked.push(pool.shift());
    }

    // Embaralha a ordem dos escolhidos pra Sherex variar de posição (parceiro ou adversário)
    for (let i = picked.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = picked[i];
      picked[i] = picked[j];
      picked[j] = tmp;
    }

    return picked;
  }

  // Retrocompatibilidade
  const BOT_PROFILES = {
    partner: MEME_BOT_POOL[0],
    east: MEME_BOT_POOL[1],
    west: MEME_BOT_POOL[2],
    soloOpp: MEME_BOT_POOL[0],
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
    tie: ['Empachou!', 'Empachou tudo!', 'Amarrado, empachou!', 'Ih, empachou!'],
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

  function pickQuip(category, botProfileId) {
    if (botProfileId) {
      const prof = getBotProfileById(botProfileId);
      const custom = prof && prof.quips && prof.quips[category];
      if (custom && custom.length > 0 && Math.random() < 0.72) {
        return custom[Math.floor(Math.random() * custom.length)];
      }
    }
    const list = BOT_QUIPS[category];
    if (!list || list.length === 0) return '';
    return list[Math.floor(Math.random() * list.length)];
  }

  Truco.Constants = {
    SUITS, SUIT_META, RANKS, STRENGTH_ASC, RANK_NAMES,
    SUIT_ORDER_PRESETS, GAUDERIO_MANILHAS, BET_STEPS, ENVIDO_LEVELS,
    TABLE_SIGNALS, DEFAULT_SETTINGS, MEME_BOT_POOL, BOT_PROFILES, BOT_QUIPS,
    PLAYER_AVATARS, PLAYER_TITLES, getPlayerTitle, getBotProfileById, pickMemeBots, pickQuip,
  };
})(window);
