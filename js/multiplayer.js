/* =========================================================================
   Mão de Ouro — Sistema Multiplayer (Salas Públicas e Privadas com Senha)
   - WebRTC P2P online (PeerJS) + Rede Local entre abas (BroadcastChannel)
   - Seleção livre de Time (Time A vs Time B) e troca de assentos (incl. Host!)
   - Regras rápidas na sala, sistema de Pronto (Ready), Revanche e Voltar à Sala
   - Takeover instantâneo de Bot Meme 2026 ao desconectar no meio da partida
   ========================================================================= */
(function (root) {
  const Truco = (root.Truco = root.Truco || {});
  const C = Truco.Constants;

  const ROOMS_STORAGE_KEY = 'mao_de_ouro_rooms_registry_v1';
  const CHANNEL_NAME = 'mao_de_ouro_lobby_bus_v1';
  const PEER_PREFIX = 'maodeouro-sc-2026-';

  function genCode(len = 5) {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = '';
    for (let i = 0; i < len; i++) out += chars[Math.floor(Math.random() * chars.length)];
    return out;
  }

  function buildPerspectiveView(state, viewerSeat, settings, quedas, engineStats, isOnline = false) {
    if (!state || !state.players || !state.players.length) {
      return {
        state,
        quedas: quedas ? quedas.slice() : [0, 0],
        stats: engineStats || { handsPlayed: 0, handsWonUs: 0, trucosWonUs: 0, fourOuroUsed: 0 },
      };
    }

    const n = state.players.length;
    const safeViewerSeat = state.players[viewerSeat] ? viewerSeat : 0;
    const viewerTeam = state.players[safeViewerSeat].team;
    const flip = viewerTeam === 1;
    const posMap = n === 2 ? ['south', 'north'] : ['south', 'east', 'north', 'west'];
    const mapTeam = (t) => (t === 0 || t === 1 ? (flip ? 1 - t : t) : t);

    const allowTrucoPeek = !settings || settings.enableTrucoPartnerPeek !== false;

    const isTrucoPeek =
      state.hand &&
      !state.hand.isMaoDeFerro &&
      n === 4 &&
      allowTrucoPeek &&
      state.phase === 'awaiting_bet' &&
      state.hand.pendingBet &&
      state.hand.pendingBet.targetTeam === viewerTeam;

    const isMao11Peek =
      state.hand &&
      !state.hand.isMaoDeFerro &&
      n === 4 &&
      state.hand.isMaoDe11 &&
      state.hand.mao11Team === viewerTeam &&
      state.phase === 'mao11_decision';

    const canSeePartner = !!(isTrucoPeek || isMao11Peek);

    const players = state.players.map((p) => {
      const rel = (p.seat - safeViewerSeat + n) % n;
      const isSelf = p.seat === safeViewerSeat;
      const sameTeam = p.team === viewerTeam;
      return {
        seat: p.seat,
        team: mapTeam(p.team),
        pos: posMap[rel],
        name: p.name,
        role: isSelf ? 'Você' : sameTeam ? 'Parceiro' : 'Adversário',
        avatar: p.avatar,
        isHuman: isSelf,
        isBot: !p.isHuman,
        connected: p.connected !== undefined ? !!p.connected : !!p.isHuman,
        botProfileId: p.botProfileId || null,
        playedCount: p.playedCount,
        hand: p.hand.map((c) => (isSelf || (sameTeam && canSeePartner) ? c : { id: 'hidden', rank: 4, suit: 'ouros' })),
      };
    });

    const h = state.hand;
    const handCopy = h
      ? Object.assign({}, h, {
          remainingDeck: [],
          cutPeekCard: h.cutterSeat === safeViewerSeat ? h.cutPeekCard : null,
          mao11Team: h.mao11Team !== null ? mapTeam(h.mao11Team) : null,
          revealPartnerCards: canSeePartner,
          revealPartnerReason: isTrucoPeek ? 'truco' : isMao11Peek ? 'mao11' : null,
          trickCards: h.trickCards.map((tc) => Object.assign({}, tc, { team: mapTeam(tc.team) })),
          trickResults: h.trickResults.map(mapTeam),
          pendingBet: h.pendingBet
            ? Object.assign({}, h.pendingBet, {
                callerTeam: mapTeam(h.pendingBet.callerTeam),
                targetTeam: mapTeam(h.pendingBet.targetTeam),
              })
            : null,
          pendingEnvido: h.pendingEnvido
            ? Object.assign({}, h.pendingEnvido, {
                callerTeam: mapTeam(h.pendingEnvido.callerTeam),
                targetTeam: mapTeam(h.pendingEnvido.targetTeam),
              })
            : null,
        })
      : null;

    const mappedQuedas = quedas
      ? flip
        ? [quedas[1], quedas[0]]
        : quedas.slice()
      : [0, 0];

    let mappedStats = { handsPlayed: 0, handsWonUs: 0, trucosWonUs: 0, fourOuroUsed: 0 };
    if (engineStats) {
      if (Array.isArray(engineStats.handsWonByTeam)) {
        mappedStats = {
          handsPlayed: engineStats.handsPlayed || 0,
          handsWonUs: engineStats.handsWonByTeam[viewerTeam] || 0,
          trucosWonUs: (engineStats.trucosWonByTeam && engineStats.trucosWonByTeam[viewerTeam]) || 0,
          fourOuroUsed: (engineStats.fourOuroByTeam && engineStats.fourOuroByTeam[viewerTeam]) || 0,
        };
      } else {
        mappedStats = Object.assign({}, engineStats);
      }
    }

    return {
      state: {
        phase: state.phase,
        isOnline: !!isOnline,
        viewerSeat: safeViewerSeat,
        viewerTeam,
        players,
        scores: flip ? [state.scores[1], state.scores[0]] : state.scores.slice(),
        dealerSeat: state.dealerSeat,
        handNumber: state.handNumber,
        hand: handCopy,
        history: state.history.slice(0, 25),
        lastWinnerTeam: mapTeam(state.lastWinnerTeam),
      },
      quedas: mappedQuedas,
      stats: mappedStats,
    };
  }

  class MultiplayerManager {
    constructor(callbacks) {
      this.cb = callbacks || {};
      this.mode = 'offline';
      this.room = null;
      this.myPeer = null;
      this.hostConn = null;
      this.clientConns = new Map();
      this.mySeat = 0;
      this.myClientId = 'cl_' + genCode(6);
      this.pendingSwap = null;
      this.bus = null;
      this.heartbeatTimer = null;
      try {
        if (typeof BroadcastChannel !== 'undefined') {
          this.bus = new BroadcastChannel(CHANNEL_NAME);
          this.bus.onmessage = (ev) => this._handleBusMessage(ev.data);
        }
      } catch (_) { }
    }

    _emit(ev, data) {
      if (this.cb && typeof this.cb[ev] === 'function') this.cb[ev](data);
    }

    _syncMySeatFromRoom() {
      if (!this.room || !Array.isArray(this.room.seats)) return;
      const found = this.room.seats.find((s) => s.clientId === this.myClientId);
      if (found) this.mySeat = found.seat;
    }

    _usedBotIds() {
      if (!this.room) return [];
      return this.room.seats.filter((s) => s.botProfileId).map((s) => s.botProfileId);
    }

    _makeBotSeat(seatIdx, botProfile) {
      return {
        seat: seatIdx,
        team: seatIdx % 2,
        name: botProfile.name,
        avatar: botProfile.avatar,
        occupied: false,
        isHost: false,
        isBot: true,
        botProfileId: botProfile.id,
        clientId: null,
        peerKey: null,
        ready: true,
        connected: false,
      };
    }

    getPublicRooms() {
      const now = Date.now();
      let localRooms = [];
      try {
        const raw = localStorage.getItem(ROOMS_STORAGE_KEY);
        if (raw) localRooms = JSON.parse(raw).filter((r) => now - (r.updatedAt || 0) < 25000);
      } catch (_) { }
      return localRooms;
    }

    _publishRoomRegistry() {
      if (this.mode !== 'host' || !this.room) return;
      try {
        const now = Date.now();
        const raw = localStorage.getItem(ROOMS_STORAGE_KEY);
        let list = raw ? JSON.parse(raw).filter((r) => now - (r.updatedAt || 0) < 25000 && r.code !== this.room.code) : [];
        if (this.room.status === 'waiting') {
          list.unshift({
            code: this.room.code,
            name: this.room.name,
            hostName: this.room.hostName,
            hostAvatar: this.room.hostAvatar,
            gameMode: this.room.gameMode,
            manilhaMode: this.room.settings.manilhaMode,
            targetScore: this.room.settings.targetScore || 12,
            hasPassword: !!this.room.password,
            playersCount: this.room.seats.filter((s) => s.occupied && !s.isBot).length,
            maxPlayers: this.room.maxPlayers,
            isLocalLive: true,
            updatedAt: now,
          });
        }
        localStorage.setItem(ROOMS_STORAGE_KEY, JSON.stringify(list.slice(0, 15)));
        if (this.bus) this.bus.postMessage({ type: 'rooms_updated' });
      } catch (_) { }
    }

    createRoom({ roomName, password, gameMode, settings, profile }) {
      this.leaveRoom();
      const code = genCode(5);
      const maxPlayers = gameMode === '1v1' ? 2 : 4;
      const bots = C.pickMemeBots(maxPlayers - 1, [], true);

      const seats = [];
      for (let i = 0; i < maxPlayers; i++) {
        if (i === 0) {
          seats.push({
            seat: 0,
            team: 0,
            name: profile.name,
            avatar: profile.avatar,
            occupied: true,
            isHost: true,
            isBot: false,
            botProfileId: null,
            clientId: this.myClientId,
            peerKey: null,
            ready: true,
            connected: true,
          });
        } else {
          seats.push(this._makeBotSeat(i, bots[i - 1]));
        }
      }

      this.mode = 'host';
      this.mySeat = 0;
      this.pendingSwap = null;
      this.room = {
        code,
        name: (roomName || `Mesa de ${profile.name}`).trim().slice(0, 28),
        password: (password || '').trim(),
        hasPassword: !!(password || '').trim(),
        hostName: profile.name,
        hostAvatar: profile.avatar,
        gameMode,
        maxPlayers,
        settings: Object.assign({}, C.DEFAULT_SETTINGS, settings, { gameMode }),
        seats,
        status: 'waiting',
        chat: [
          {
            sender: 'Mesa',
            text: `Sala ${code} criada! Escolha seu time abaixo e compartilhe o código${password ? ' + senha' : ''}.`,
            system: true,
          },
        ],
        netStatus: 'Sala Local Ativa • Conectando P2P...',
      };

      this._startPeerHost(code);
      this._publishRoomRegistry();
      this.heartbeatTimer = setInterval(() => this._publishRoomRegistry(), 8000);
      this._emit('onRoomUpdated', this.getPublicRoomState());
      return this.room;
    }

    _startPeerHost(code) {
      if (typeof window.Peer !== 'function') return;
      try {
        const peer = new window.Peer(PEER_PREFIX + code, { debug: 0 });
        this.myPeer = peer;
        peer.on('open', () => {
          if (!this.room) return;
          this.room.netStatus = 'Online P2P Ativo (Internet + Rede Local)';
          this._emit('onRoomUpdated', this.getPublicRoomState());
        });
        peer.on('connection', (conn) => {
          conn.on('data', (msg) => this._handleHostIncomingMessage(msg, conn));
          conn.on('close', () => this._handleClientDisconnect(conn.peer, null));
          conn.on('error', () => this._handleClientDisconnect(conn.peer, null));
        });
        peer.on('error', () => {
          if (!this.room) return;
          this.room.netStatus = 'Rede Local Ativa (Abas do Navegador)';
          this._emit('onRoomUpdated', this.getPublicRoomState());
        });
      } catch (_) { }
    }

    joinRoom({ code, password, profile }) {
      const cleanCode = (code || '').trim().toUpperCase();
      if (!cleanCode) {
        this._emit('onError', 'Digite o código da sala.');
        return;
      }

      this.leaveRoom();
      this.mode = 'client';
      this.pendingJoin = { code: cleanCode };
      this._emit('onConnecting', { code: cleanCode });

      if (this.bus) {
        this.bus.postMessage({
          type: 'join_request',
          code: cleanCode,
          clientId: this.myClientId,
          password: (password || '').trim(),
          profile: { name: profile.name, avatar: profile.avatar },
        });
      }

      setTimeout(() => {
        if (this.mode !== 'client' || this.room) return;
        if (typeof window.Peer !== 'function') {
          this._emit('onError', `Sala "${cleanCode}" não encontrada localmente.`);
          this.leaveRoom();
          return;
        }
        try {
          const peer = new window.Peer({ debug: 0 });
          this.myPeer = peer;
          let connected = false;
          const tId = setTimeout(() => {
            if (!connected && !this.room) {
              this._emit('onError', `Sala "${cleanCode}" não encontrada.`);
              this.leaveRoom();
            }
          }, 7000);

          peer.on('open', () => {
            const conn = peer.connect(PEER_PREFIX + cleanCode, { reliable: true });
            this.hostConn = conn;
            conn.on('open', () => {
              conn.send({
                type: 'join_request',
                code: cleanCode,
                clientId: this.myClientId,
                password: (password || '').trim(),
                profile: { name: profile.name, avatar: profile.avatar },
              });
            });
            conn.on('data', (msg) => {
              connected = true;
              clearTimeout(tId);
              this._handleClientIncomingMessage(msg);
            });
            conn.on('close', () => {
              if (this.mode === 'client' && this.room) {
                this._emit('onHostDisconnected', 'A conexão com o anfitrião foi encerrada.');
                this.leaveRoom();
              }
            });
          });
          peer.on('error', () => {
            clearTimeout(tId);
            this._emit('onError', `Não foi possível conectar à sala "${cleanCode}".`);
            this.leaveRoom();
          });
        } catch (_) {
          this.leaveRoom();
        }
      }, 420);
    }

    _handleBusMessage(msg) {
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'rooms_updated') {
        this._emit('onLobbyRoomsChanged', this.getPublicRooms());
        return;
      }
      if (this.mode === 'host' && this.room && msg.code === this.room.code) {
        if (msg.toClientId && msg.toClientId !== 'HOST') return;
        this._handleHostIncomingMessage(msg, null);
      } else if (this.mode === 'client' && msg.fromHost) {
        const targetCode = this.room ? this.room.code : this.pendingJoin && this.pendingJoin.code;
        if (msg.code !== targetCode) return;
        if (msg.toClientId && msg.toClientId !== this.myClientId) return;
        this._handleClientIncomingMessage(msg);
      }
    }

    _sendToClient(clientId, conn, payload) {
      if (conn && conn.open) {
        conn.send(payload);
      } else if (this.bus && this.room) {
        this.bus.postMessage(Object.assign({}, payload, { code: this.room.code, fromHost: true, toClientId: clientId }));
      }
    }

    _sendToSeat(seatObj, payload) {
      if (!seatObj || !seatObj.clientId || seatObj.isHost || seatObj.isBot) return;
      const conn = seatObj.peerKey ? this.clientConns.get(seatObj.peerKey) : null;
      this._sendToClient(seatObj.clientId, conn, payload);
    }

    _broadcastFromHost(payload) {
      if (this.mode !== 'host' || !this.room) return;
      this.clientConns.forEach((c) => {
        if (c && c.open) c.send(payload);
      });
      if (this.bus) {
        this.bus.postMessage(Object.assign({}, payload, { code: this.room.code, fromHost: true }));
      }
    }

    _sendToHost(payload) {
      if (this.hostConn && this.hostConn.open) {
        this.hostConn.send(Object.assign({}, payload, { clientId: this.myClientId }));
      } else if (this.bus && this.room) {
        this.bus.postMessage(Object.assign({}, payload, { code: this.room.code, clientId: this.myClientId, toClientId: 'HOST' }));
      }
    }

    _broadcastRoomState() {
      if (!this.room) return;
      this._syncMySeatFromRoom();
      const pub = this.getPublicRoomState();
      if (this.mode === 'host') {
        this._publishRoomRegistry();
        this._broadcastFromHost({ type: 'room_state', room: pub });
      }
      this._emit('onRoomUpdated', pub);
    }

    // ---- Gerenciamento de Times & Assentos ----
    _swapTwoSeats(seatIdxA, seatIdxB, announceText) {
      if (!this.room || seatIdxA === seatIdxB) return false;
      const a = this.room.seats[seatIdxA];
      const b = this.room.seats[seatIdxB];
      if (!a || !b) return false;

      const fields = ['name', 'avatar', 'occupied', 'isHost', 'isBot', 'botProfileId', 'clientId', 'peerKey', 'ready', 'connected'];
      fields.forEach((k) => {
        const tmp = a[k];
        a[k] = b[k];
        b[k] = tmp;
      });
      a.seat = seatIdxA;
      a.team = seatIdxA % 2;
      b.seat = seatIdxB;
      b.team = seatIdxB % 2;

      this.pendingSwap = null;
      if (announceText) {
        this.room.chat.push({ sender: 'Mesa', text: announceText, system: true });
      }
      this._broadcastRoomState();
      return true;
    }

    _moveClientToSeat(clientId, targetSeatIdx) {
      if (!this.room || this.room.status !== 'waiting') return false;
      const fromSeat = this.room.seats.find((s) => s.clientId === clientId && !s.isBot);
      const toSeat = this.room.seats[targetSeatIdx];
      if (!fromSeat || !toSeat || fromSeat.seat === toSeat.seat) return false;
      if (!toSeat.isBot) return false;

      const teamLbl = toSeat.team === 0 ? 'Time A (Azul)' : 'Time B (Vermelho)';
      return this._swapTwoSeats(
        fromSeat.seat,
        toSeat.seat,
        `${fromSeat.name} sentou no ${teamLbl} (Cadeira ${toSeat.seat + 1}).`
      );
    }

    requestMoveToSeat(targetSeat) {
      if (!this.room || this.room.status !== 'waiting') return;
      if (this.mode === 'host' || this.mode === 'sim_room') {
        this._moveClientToSeat(this.myClientId, targetSeat);
      } else if (this.mode === 'client') {
        this._sendToHost({ type: 'move_seat', targetSeat });
      }
    }

    requestSwapWithSeat(targetSeat) {
      if (!this.room || this.room.status !== 'waiting') return;
      const target = this.room.seats[targetSeat];
      if (!target || target.seat === this.mySeat) return;

      if (target.isBot) {
        this.requestMoveToSeat(targetSeat);
        return;
      }

      if (this.mode === 'host' || this.mode === 'sim_room') {
        const me = this.room.seats[this.mySeat];
        this._swapTwoSeats(
          this.mySeat,
          targetSeat,
          `${me.name} e ${target.name} trocaram de cadeira!`
        );
      } else if (this.mode === 'client') {
        this._sendToHost({ type: 'swap_request', targetSeat });
      }
    }

    respondSwapRequest(requestId, accept) {
      if (!this.room || this.room.status !== 'waiting') return;
      if (this.mode === 'host') {
        this._resolvePendingSwap(requestId, this.myClientId, accept);
      } else if (this.mode === 'client') {
        this._sendToHost({ type: 'swap_response', requestId, accept });
      }
    }

    _resolvePendingSwap(requestId, responderClientId, accept) {
      const ps = this.pendingSwap;
      if (!ps || ps.id !== requestId || ps.toClientId !== responderClientId) return;
      this.pendingSwap = null;
      this._emit('onSwapRequest', null);
      if (accept) {
        this._swapTwoSeats(ps.fromSeat, ps.toSeat, `${ps.fromName} e ${ps.toName} trocaram de lugar!`);
      } else {
        this.room.chat.push({ sender: 'Mesa', text: `${ps.toName} recusou o pedido de troca de ${ps.fromName}.`, system: true });
        this._broadcastRoomState();
      }
    }

    hostMovePlayerToOtherTeam(seatIdx) {
      if (!this.room || this.room.status !== 'waiting') return false;
      if (this.mode !== 'host' && this.mode !== 'sim_room') return false;
      const src = this.room.seats[seatIdx];
      if (!src || src.isBot) return false;
      const otherTeam = 1 - src.team;
      const openTarget = this.room.seats.find((s) => s.team === otherTeam && s.isBot);
      if (openTarget) {
        const teamLbl = otherTeam === 0 ? 'Time A (Azul)' : 'Time B (Vermelho)';
        return this._swapTwoSeats(src.seat, openTarget.seat, `Host moveu ${src.name} para o ${teamLbl}.`);
      }
      // Se o outro time está cheio de humanos, troca com o primeiro humano do outro time
      const humanTarget = this.room.seats.find((s) => s.team === otherTeam);
      if (humanTarget) {
        return this._swapTwoSeats(src.seat, humanTarget.seat, `Host trocou ${src.name} e ${humanTarget.name} de time!`);
      }
      return false;
    }

    hostRerollBot(seatIdx) {
      if (!this.room || this.room.status !== 'waiting') return false;
      if (this.mode !== 'host' && this.mode !== 'sim_room') return false;
      const seat = this.room.seats[seatIdx];
      if (!seat || !seat.isBot) return false;
      const [newBot] = C.pickMemeBots(1, this._usedBotIds(), false);
      if (!newBot) return false;
      seat.name = newBot.name;
      seat.avatar = newBot.avatar;
      seat.botProfileId = newBot.id;
      this._broadcastRoomState();
      return true;
    }

    hostKickSeat(seatIdx) {
      if (this.mode !== 'host' || !this.room || this.room.status !== 'waiting') return false;
      const seat = this.room.seats[seatIdx];
      if (!seat || seat.isBot || seat.isHost) return false;

      const kickedName = seat.name;
      this._sendToSeat(seat, { type: 'kicked', reason: 'Você foi removido da sala pelo anfitrião.' });
      if (seat.peerKey && this.clientConns.has(seat.peerKey)) {
        try { this.clientConns.get(seat.peerKey).close(); } catch (_) { }
        this.clientConns.delete(seat.peerKey);
      }

      const [freshBot] = C.pickMemeBots(1, this._usedBotIds(), true);
      Object.assign(seat, this._makeBotSeat(seatIdx, freshBot));
      this.room.chat.push({ sender: 'Mesa', text: `${kickedName} foi removido da sala. ${freshBot.name} entrou no lugar.`, system: true });
      this._broadcastRoomState();
      return true;
    }

    toggleReady() {
      if (!this.room || this.room.status !== 'waiting') return;
      if (this.mode === 'client') {
        this._sendToHost({ type: 'toggle_ready' });
      }
    }

    updateRoomSettings(partial) {
      if (!this.room || this.room.status !== 'waiting') return false;
      if (this.mode !== 'host' && this.mode !== 'sim_room') return false;
      this.room.settings = Object.assign({}, this.room.settings, partial);
      if (this.room.settings.manilhaMode !== 'gauderio') {
        this.room.settings.enableEnvidoFlor = false;
      }
      this._broadcastRoomState();
      return true;
    }

    requestRematch() {
      if (this.mode === 'client' && this.room) {
        this._sendToHost({ type: 'rematch_vote' });
      }
    }

    hostReturnToWaitingRoom() {
      if (!this.room || (this.mode !== 'host' && this.mode !== 'sim_room')) return null;
      this.room.status = 'waiting';
      this.room.seats.forEach((s) => {
        if (!s.isBot && !s.isHost) s.ready = false;
      });
      this.room.chat.push({ sender: 'Mesa', text: 'Todos voltaram para a sala de espera!', system: true });
      this._syncMySeatFromRoom();
      const pub = this.getPublicRoomState();
      if (this.mode === 'host') {
        this._publishRoomRegistry();
        this._broadcastFromHost({ type: 'return_to_waiting', room: pub });
      }
      this._emit('onReturnToWaiting', pub);
      return pub;
    }

    _handleHostIncomingMessage(msg, conn) {
      if (!this.room || this.mode !== 'host') return;

      if (msg.type === 'join_request') {
        if (this.room.status !== 'waiting') {
          this._sendToClient(msg.clientId, conn, { type: 'join_rejected', reason: 'A partida desta sala já está em andamento!' });
          return;
        }
        if (this.room.password && (msg.password || '') !== this.room.password) {
          this._sendToClient(msg.clientId, conn, { type: 'join_rejected', reason: 'Senha incorreta para esta sala!' });
          return;
        }
        let seatObj = this.room.seats.find((s) => s.clientId === msg.clientId) || this.room.seats.find((s) => s.isBot);
        if (!seatObj) {
          this._sendToClient(msg.clientId, conn, { type: 'join_rejected', reason: 'A sala já está cheia!' });
          return;
        }
        seatObj.occupied = true;
        seatObj.isBot = false;
        seatObj.botProfileId = null;
        seatObj.name = (msg.profile && msg.profile.name) || 'Jogador';
        seatObj.avatar = (msg.profile && msg.profile.avatar) || '😎';
        seatObj.clientId = msg.clientId;
        seatObj.peerKey = conn ? conn.peer : msg.clientId;
        seatObj.ready = false;
        seatObj.connected = true;
        if (conn) this.clientConns.set(conn.peer, conn);

        const teamLbl = seatObj.team === 0 ? 'Time A' : 'Time B';
        this.room.chat.push({ sender: 'Mesa', text: `${seatObj.name} entrou no ${teamLbl} (Cadeira ${seatObj.seat + 1}).`, system: true });
        this._publishRoomRegistry();
        const pub = this.getPublicRoomState();
        this._sendToClient(msg.clientId, conn, { type: 'join_accepted', assignedSeat: seatObj.seat, room: pub });
        this._broadcastFromHost({ type: 'room_state', room: pub });
        this._emit('onRoomUpdated', pub);
        return;
      }

      if (msg.type === 'client_leaving') {
        this._handleClientDisconnect(conn ? conn.peer : null, msg.clientId);
        return;
      }

      if (msg.type === 'move_seat') {
        this._moveClientToSeat(msg.clientId, msg.targetSeat);
        return;
      }

      if (msg.type === 'swap_request') {
        if (this.room.status !== 'waiting') return;
        const fromSeat = this.room.seats.find((s) => s.clientId === msg.clientId && !s.isBot);
        const toSeat = this.room.seats[msg.targetSeat];
        if (!fromSeat || !toSeat || fromSeat.seat === toSeat.seat) return;
        if (toSeat.isBot) {
          this._moveClientToSeat(msg.clientId, msg.targetSeat);
          return;
        }
        const req = {
          id: 'sw_' + genCode(5),
          fromSeat: fromSeat.seat,
          toSeat: toSeat.seat,
          fromClientId: fromSeat.clientId,
          toClientId: toSeat.clientId,
          fromName: fromSeat.name,
          toName: toSeat.name,
        };
        this.pendingSwap = req;
        this.room.chat.push({ sender: 'Mesa', text: `${fromSeat.name} pediu para trocar de cadeira com ${toSeat.name}.`, system: true });
        this._broadcastRoomState();
        if (toSeat.isHost) {
          this._emit('onSwapRequest', req);
        } else {
          this._sendToSeat(toSeat, { type: 'swap_request_incoming', request: req });
        }
        return;
      }

      if (msg.type === 'swap_response') {
        this._resolvePendingSwap(msg.requestId, msg.clientId, !!msg.accept);
        return;
      }

      if (msg.type === 'toggle_ready') {
        if (this.room.status !== 'waiting') return;
        const s = this.room.seats.find((x) => x.clientId === msg.clientId && !x.isBot);
        if (!s) return;
        s.ready = !s.ready;
        this._broadcastRoomState();
        return;
      }

      if (msg.type === 'rematch_vote') {
        const s = this.room.seats.find((x) => x.clientId === msg.clientId);
        if (!s) return;
        this.room.chat.push({ sender: 'Mesa', text: `${s.name} pediu revanche! 🔥`, system: true });
        this._broadcastRoomState();
        this._emit('onRematchRequested', { seat: s.seat, name: s.name });
        return;
      }

      if (msg.type === 'chat_msg') {
        const s = this.room.seats.find((x) => x.clientId === msg.clientId);
        if (!s) return;
        const text = String(msg.text || '').slice(0, 140);
        this.room.chat.push({ sender: s.name, text, system: false });
        const pub = this.getPublicRoomState();
        this._broadcastFromHost({ type: 'room_state', room: pub });
        this._broadcastFromHost({ type: 'table_chat', seat: s.seat, text });
        this._emit('onRoomUpdated', pub);
        this._emit('onTableChat', { seat: s.seat, text });
        return;
      }

      if (msg.type === 'player_action') {
        const s = this.room.seats.find((x) => x.clientId === msg.clientId);
        if (s) this._emit('onRemotePlayerAction', { seat: s.seat, action: msg.action });
      }
    }

    _handleClientDisconnect(peerKey, clientId) {
      if (peerKey) this.clientConns.delete(peerKey);
      if (!this.room) return;
      const s = this.room.seats.find(
        (x) => !x.isHost && !x.isBot && ((peerKey && x.peerKey === peerKey) || (clientId && x.clientId === clientId))
      );
      if (!s) return;

      const oldName = s.name;
      const [freshBot] = C.pickMemeBots(1, this._usedBotIds(), true);
      Object.assign(s, this._makeBotSeat(s.seat, freshBot));

      this.room.chat.push({
        sender: 'Mesa',
        text: `${oldName} saiu da sala — ${freshBot.name} (${freshBot.avatar}) assumiu a cadeira!`,
        system: true,
      });

      this._broadcastRoomState();
      this._emit('onClientDisconnected', { seat: s.seat, oldName, botProfile: freshBot, inGame: this.room.status === 'in_game' });
    }

    _handleClientIncomingMessage(msg) {
      if (!msg || this.mode !== 'client') return;
      if (msg.type === 'join_rejected') {
        this._emit('onError', msg.reason);
        this.leaveRoom();
        return;
      }
      if (msg.type === 'kicked') {
        this._emit('onError', msg.reason || 'Você foi removido da sala.');
        this.leaveRoom();
        this._emit('onKicked', msg.reason);
        return;
      }
      if (msg.type === 'join_accepted') {
        this.room = msg.room;
        this.mySeat = msg.assignedSeat;
        this._syncMySeatFromRoom();
        this._emit('onRoomJoined', this.getPublicRoomState());
        return;
      }
      if (msg.type === 'room_state') {
        this.room = msg.room;
        this._syncMySeatFromRoom();
        this._emit('onRoomUpdated', this.getPublicRoomState());
        return;
      }
      if (msg.type === 'swap_request_incoming') {
        this._emit('onSwapRequest', msg.request);
        return;
      }
      if (msg.type === 'return_to_waiting') {
        this.room = msg.room;
        this._syncMySeatFromRoom();
        this._emit('onReturnToWaiting', this.getPublicRoomState());
        return;
      }
      if (msg.type === 'table_chat') {
        this._emit('onTableChat', { seat: msg.seat, text: msg.text });
        return;
      }
      if (msg.type === 'game_snapshot') {
        this.mySeat = msg.assignedSeat;
        this._emit('onClientGameSnapshot', msg);
        return;
      }
      if (msg.type === 'room_closed') {
        this._emit('onHostDisconnected', 'O anfitrião fechou a sala.');
        this.leaveRoom();
      }
    }

    sendChat(text) {
      const clean = (text || '').trim().slice(0, 140);
      if (!clean || !this.room) return;
      if (this.mode === 'host' || this.mode === 'sim_room') {
        this._syncMySeatFromRoom();
        const me = this.room.seats[this.mySeat];
        this.room.chat.push({ sender: me ? me.name : 'Você', text: clean, system: false });
        const pub = this.getPublicRoomState();
        if (this.mode === 'host') {
          this._broadcastFromHost({ type: 'room_state', room: pub });
          this._broadcastFromHost({ type: 'table_chat', seat: this.mySeat, text: clean });
        } else if (this.mode === 'sim_room') {
          setTimeout(() => {
            if (!this.room || this.mode !== 'sim_room') return;
            const botSeats = this.room.seats.filter((x) => x.isBot);
            const botSeat = botSeats[Math.floor(Math.random() * botSeats.length)];
            if (!botSeat) return;
            const replies = [
              'Bora puxar essa queda!',
              'Aqui o 4 de Ouro canta alto!',
              'Se empachar eu já grito TRUCO!',
              'Faz o urro e inicia logo! 🧌',
              'Calma, calabreso, bora jogar!',
            ];
            this.room.chat.push({
              sender: botSeat.name,
              text: replies[Math.floor(Math.random() * replies.length)],
              system: false,
            });
            this._emit('onRoomUpdated', this.getPublicRoomState());
          }, 620);
        }
        this._emit('onRoomUpdated', pub);
        this._emit('onTableChat', { seat: this.mySeat, text: clean });
      } else if (this.mode === 'client') {
        this._sendToHost({ type: 'chat_msg', text: clean });
      }
    }

    hostStartMatch() {
      if (!this.room || (this.mode !== 'host' && this.mode !== 'sim_room')) return null;
      this._syncMySeatFromRoom();
      this.room.status = 'in_game';
      this.pendingSwap = null;
      if (this.mode === 'host') {
        this._publishRoomRegistry();
        this._broadcastFromHost({ type: 'room_state', room: this.getPublicRoomState() });
      }
      return {
        mySeat: this.mySeat,
        settings: this.room.settings,
        slots: this.room.seats.map((s) => ({
          seat: s.seat,
          team: s.team,
          name: s.name,
          avatar: s.avatar,
          role: s.team === 0 ? 'Time A' : 'Time B',
          isHuman: s.occupied && !s.isBot,
          isRemoteHuman: s.occupied && !s.isBot && s.seat !== this.mySeat,
          botProfileId: s.botProfileId || null,
          connected: s.occupied && !s.isBot,
        })),
      };
    }

    broadcastGameSnapshot(engine, eventType, eventPayload) {
      if (this.mode !== 'host' || !this.room) return;
      this.room.seats.forEach((seatInfo) => {
        if (!seatInfo.occupied || seatInfo.isBot || seatInfo.isHost) return;
        const view = buildPerspectiveView(engine.state, seatInfo.seat, engine.settings, engine.quedas, engine.stats, true);
        const actions = engine.getAvailableActions(seatInfo.seat);
        const conn = seatInfo.peerKey ? this.clientConns.get(seatInfo.peerKey) : null;
        this._sendToClient(seatInfo.clientId, conn, {
          type: 'game_snapshot',
          assignedSeat: seatInfo.seat,
          eventType,
          eventPayload,
          state: view.state,
          settings: engine.settings,
          quedas: view.quedas,
          teamStats: view.stats,
          actions,
        });
      });
    }

    _buildPerspectiveState(state, viewerSeat, settings) {
      return buildPerspectiveView(state, viewerSeat, settings, null, null, true).state;
    }

    sendClientAction(action) {
      if (this.mode === 'client') this._sendToHost({ type: 'player_action', action });
    }

    getPublicRoomState() {
      if (!this.room) return null;
      this._syncMySeatFromRoom();
      return Object.assign({}, this.room, {
        password: '',
        isHost: this.mode === 'host' || this.mode === 'sim_room',
        isSimulated: this.mode === 'sim_room',
        mySeat: this.mySeat,
        myClientId: this.myClientId,
      });
    }

    leaveRoom() {
      if (this.heartbeatTimer) {
        clearInterval(this.heartbeatTimer);
        this.heartbeatTimer = null;
      }
      if (this.mode === 'client' && this.room) {
        try { this._sendToHost({ type: 'client_leaving' }); } catch (_) { }
      }
      if (this.mode === 'host') {
        this._broadcastFromHost({ type: 'room_closed' });
        try {
          const raw = localStorage.getItem(ROOMS_STORAGE_KEY);
          if (raw && this.room) {
            localStorage.setItem(
              ROOMS_STORAGE_KEY,
              JSON.stringify(JSON.parse(raw).filter((r) => r.code !== this.room.code))
            );
          }
          if (this.bus) this.bus.postMessage({ type: 'rooms_updated' });
        } catch (_) { }
      }
      this.clientConns.forEach((c) => {
        try { c.close(); } catch (_) { }
      });
      this.clientConns.clear();
      if (this.hostConn) {
        try { this.hostConn.close(); } catch (_) { }
        this.hostConn = null;
      }
      if (this.myPeer) {
        try { this.myPeer.destroy(); } catch (_) { }
        this.myPeer = null;
      }
      this.room = null;
      this.pendingSwap = null;
      this.mode = 'offline';
      this.mySeat = 0;
    }
  }

  Truco.buildPerspectiveView = buildPerspectiveView;
  Truco.MultiplayerManager = MultiplayerManager;
})(window);
