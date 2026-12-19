/* =========================================================================
   Mão de Ouro — Sistema Multiplayer (Salas Públicas e Privadas com Senha)
   Suporta WebRTC P2P online (PeerJS) + Rede Local entre abas (BroadcastChannel)
   Compatível com Corte do Baralho, Sinais de Mesa e Consulta de Cartas no Truco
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

    const FEATURED_ROOMS = [
        {
            code: 'SC400', name: 'Roda da Ilha (Floripa)', hostName: 'Manézinho', hostAvatar: '🤠',
            gameMode: '2v2', manilhaMode: 'catarinense', hasPassword: false, playersCount: 3, maxPlayers: 4, isSimulated: true,
            bots: [{ name: 'Manézinho', avatar: '🤠' }, { name: 'Guga', avatar: '😎' }, { name: 'Seu Joca', avatar: '🧔' }],
        },
        {
            code: 'SERRA', name: 'Galpão de Lages (Gaudério)', hostName: 'Tião da Serra', hostAvatar: '🧉',
            gameMode: '2v2', manilhaMode: 'gauderio', hasPassword: false, playersCount: 2, maxPlayers: 4, isSimulated: true,
            bots: [{ name: 'Tião da Serra', avatar: '🧉' }, { name: 'Gaudério', avatar: '🎩' }],
        },
        {
            code: 'OURO4', name: 'Mesa VIP Blumenau (Senha: 1234)', hostName: 'Fritz', hostAvatar: '🍺',
            gameMode: '1v1', manilhaMode: 'catarinense', hasPassword: true, passwordDemo: '1234', playersCount: 1, maxPlayers: 2, isSimulated: true,
            bots: [{ name: 'Fritz', avatar: '🍺' }],
        },
    ];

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

        getPublicRooms() {
            const now = Date.now();
            let localRooms = [];
            try {
                const raw = localStorage.getItem(ROOMS_STORAGE_KEY);
                if (raw) localRooms = JSON.parse(raw).filter((r) => now - (r.updatedAt || 0) < 25000);
            } catch (_) { }
            return [...localRooms, ...FEATURED_ROOMS];
        }

        _publishRoomRegistry() {
            if (this.mode !== 'host' || !this.room) return;
            try {
                const now = Date.now();
                const raw = localStorage.getItem(ROOMS_STORAGE_KEY);
                let list = raw ? JSON.parse(raw).filter((r) => now - (r.updatedAt || 0) < 25000 && r.code !== this.room.code) : [];
                list.unshift({
                    code: this.room.code,
                    name: this.room.name,
                    hostName: this.room.hostName,
                    hostAvatar: this.room.hostAvatar,
                    gameMode: this.room.gameMode,
                    manilhaMode: this.room.settings.manilhaMode,
                    hasPassword: !!this.room.password,
                    playersCount: this.room.seats.filter((s) => s.occupied).length,
                    maxPlayers: this.room.maxPlayers,
                    isLocalLive: true,
                    updatedAt: now,
                });
                localStorage.setItem(ROOMS_STORAGE_KEY, JSON.stringify(list.slice(0, 15)));
                if (this.bus) this.bus.postMessage({ type: 'rooms_updated' });
            } catch (_) { }
        }

        createRoom({ roomName, password, gameMode, settings, profile }) {
            this.leaveRoom();
            const code = genCode(5);
            const maxPlayers = gameMode === '1v1' ? 2 : 4;
            const defaultBots = maxPlayers === 2
                ? [null, { name: 'Bot Tião', avatar: '🧔' }]
                : [null, { name: 'Bot Beto', avatar: '🎩' }, { name: 'Bot Seu Joca', avatar: '🤠' }, { name: 'Bot Chico', avatar: '🧔' }];

            const seats = [];
            for (let i = 0; i < maxPlayers; i++) {
                seats.push(i === 0
                    ? { seat: 0, team: 0, name: profile.name, avatar: profile.avatar, occupied: true, isHost: true, isBot: false, clientId: this.myClientId }
                    : { seat: i, team: i % 2, name: defaultBots[i].name, avatar: defaultBots[i].avatar, occupied: false, isHost: false, isBot: true, clientId: null }
                );
            }

            this.mode = 'host';
            this.mySeat = 0;
            this.room = {
                code,
                name: (roomName || `Mesa de ${profile.name}`).trim().slice(0, 28),
                password: (password || '').trim(),
                hasPassword: !!(password || '').trim(),
                hostName: profile.name,
                hostAvatar: profile.avatar,
                gameMode,
                maxPlayers,
                settings: Object.assign({}, settings, { gameMode }),
                seats,
                status: 'waiting',
                chat: [{ sender: 'Mesa', text: `Sala ${code} criada! Compartilhe o código${password ? ' e a senha' : ''}.`, system: true }],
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
                    conn.on('close', () => this._handleClientDisconnect(conn.peer));
                    conn.on('error', () => this._handleClientDisconnect(conn.peer));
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

            const featured = FEATURED_ROOMS.find((r) => r.code === cleanCode);
            if (featured) {
                if (featured.hasPassword && (password || '').trim() !== featured.passwordDemo) {
                    this._emit('onError', 'Senha incorreta para esta sala privada!');
                    return;
                }
                this._joinSimulatedRoom(featured, profile);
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

        _joinSimulatedRoom(featured, profile) {
            this.leaveRoom();
            this.mode = 'sim_room';
            this.mySeat = 0;
            const seats = [
                { seat: 0, team: 0, name: profile.name, avatar: profile.avatar, occupied: true, isHost: false, isBot: false, clientId: this.myClientId },
            ];
            for (let i = 1; i < featured.maxPlayers; i++) {
                const b = featured.bots[i - 1] || { name: `Truqueiro ${i}`, avatar: '🤠' };
                seats.push({
                    seat: i,
                    team: i % 2,
                    name: b.name,
                    avatar: b.avatar,
                    occupied: i <= featured.playersCount,
                    isHost: i === 1,
                    isBot: true,
                    clientId: `sim_${i}`,
                });
            }
            this.room = {
                code: featured.code,
                name: featured.name,
                password: '',
                hasPassword: featured.hasPassword,
                hostName: featured.hostName,
                hostAvatar: featured.hostAvatar,
                gameMode: featured.gameMode,
                maxPlayers: featured.maxPlayers,
                isSimulated: true,
                settings: Object.assign({}, C.DEFAULT_SETTINGS, {
                    gameMode: featured.gameMode,
                    manilhaMode: featured.manilhaMode,
                    playerName: profile.name,
                    playerAvatar: profile.avatar,
                }),
                seats,
                status: 'waiting',
                chat: [
                    { sender: 'Mesa', text: `Você entrou em "${featured.name}".`, system: true },
                    { sender: featured.hostName, text: 'Opa, chegou mais um! Pode puxar a partida quando quiser!', system: false },
                ],
                netStatus: 'Sala Catarinense Pronta',
            };
            this._emit('onRoomJoined', this.getPublicRoomState());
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
                const targetCode = this.room ? this.room.code : (this.pendingJoin && this.pendingJoin.code);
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

        _handleHostIncomingMessage(msg, conn) {
            if (!this.room || this.mode !== 'host') return;
            if (msg.type === 'join_request') {
                if (this.room.password && (msg.password || '') !== this.room.password) {
                    this._sendToClient(msg.clientId, conn, { type: 'join_rejected', reason: 'Senha incorreta para esta sala!' });
                    return;
                }
                let seatObj = this.room.seats.find((s) => s.clientId === msg.clientId) || this.room.seats.find((s) => !s.occupied);
                if (!seatObj) {
                    this._sendToClient(msg.clientId, conn, { type: 'join_rejected', reason: 'A sala já está cheia!' });
                    return;
                }
                seatObj.occupied = true;
                seatObj.isBot = false;
                seatObj.name = (msg.profile && msg.profile.name) || 'Jogador';
                seatObj.avatar = (msg.profile && msg.profile.avatar) || '🤠';
                seatObj.clientId = msg.clientId;
                seatObj.peerKey = conn ? conn.peer : msg.clientId;
                if (conn) this.clientConns.set(conn.peer, conn);

                this.room.chat.push({ sender: 'Mesa', text: `${seatObj.name} entrou na sala (Lugar ${seatObj.seat + 1}).`, system: true });
                this._publishRoomRegistry();
                const pub = this.getPublicRoomState();
                this._sendToClient(msg.clientId, conn, { type: 'join_accepted', assignedSeat: seatObj.seat, room: pub });
                this._broadcastFromHost({ type: 'room_state', room: pub });
                this._emit('onRoomUpdated', pub);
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

        _handleClientDisconnect(peerKey) {
            this.clientConns.delete(peerKey);
            if (!this.room) return;
            const s = this.room.seats.find((x) => x.peerKey === peerKey && !x.isHost);
            if (s) {
                s.occupied = false;
                s.isBot = true;
                s.name = 'Bot ' + s.name.slice(0, 8);
                const pub = this.getPublicRoomState();
                this._broadcastFromHost({ type: 'room_state', room: pub });
                this._emit('onRoomUpdated', pub);
            }
        }

        _handleClientIncomingMessage(msg) {
            if (!msg || this.mode !== 'client') return;
            if (msg.type === 'join_rejected') {
                this._emit('onError', msg.reason);
                this.leaveRoom();
                return;
            }
            if (msg.type === 'join_accepted') {
                this.mySeat = msg.assignedSeat;
                this.room = msg.room;
                this._emit('onRoomJoined', this.getPublicRoomState());
                return;
            }
            if (msg.type === 'room_state') {
                this.room = msg.room;
                this._emit('onRoomUpdated', this.getPublicRoomState());
                return;
            }
            if (msg.type === 'table_chat') {
                this._emit('onTableChat', { seat: msg.seat, text: msg.text });
                return;
            }
            if (msg.type === 'game_snapshot') {
                this._emit('onClientGameSnapshot', msg);
                return;
            }
            if (msg.type === 'room_closed') {
                this._emit('onError', 'O anfitrião fechou a sala.');
                this.leaveRoom();
            }
        }

        sendChat(text) {
            const clean = (text || '').trim().slice(0, 140);
            if (!clean || !this.room) return;
            if (this.mode === 'host' || this.mode === 'sim_room') {
                const me = this.room.seats[this.mySeat];
                this.room.chat.push({ sender: me ? me.name : 'Você', text: clean, system: false });
                const pub = this.getPublicRoomState();
                if (this.mode === 'host') {
                    this._broadcastFromHost({ type: 'room_state', room: pub });
                    this._broadcastFromHost({ type: 'table_chat', seat: this.mySeat, text: clean });
                } else if (this.mode === 'sim_room') {
                    setTimeout(() => {
                        if (!this.room || this.mode !== 'sim_room') return;
                        const replies = ['Bora jogar!', 'Aqui o 4 de Ouro canta!', 'Prepara que hoje tem zap!', 'Dale! Pode iniciar!'];
                        const botSeat = this.room.seats[1];
                        this.room.chat.push({
                            sender: botSeat.name,
                            text: replies[Math.floor(Math.random() * replies.length)],
                            system: false,
                        });
                        this._emit('onRoomUpdated', this.getPublicRoomState());
                    }, 650);
                }
                this._emit('onRoomUpdated', pub);
                this._emit('onTableChat', { seat: this.mySeat, text: clean });
            } else if (this.mode === 'client') {
                this._sendToHost({ type: 'chat_msg', text: clean });
            }
        }

        hostStartMatch() {
            if (!this.room || (this.mode !== 'host' && this.mode !== 'sim_room')) return null;
            this.room.status = 'in_game';
            if (this.mode === 'host') this._broadcastFromHost({ type: 'room_state', room: this.getPublicRoomState() });
            return {
                settings: this.room.settings,
                slots: this.room.seats.map((s) => ({
                    seat: s.seat,
                    name: s.name,
                    avatar: s.avatar,
                    role: s.team === 0 ? 'Nós' : 'Eles',
                    isHuman: s.occupied && !s.isBot,
                    isRemoteHuman: s.occupied && !s.isBot && s.seat !== 0,
                })),
            };
        }

        broadcastGameSnapshot(engine, eventType, eventPayload) {
            if (this.mode !== 'host' || !this.room) return;
            this.room.seats.forEach((seatInfo) => {
                if (!seatInfo.occupied || seatInfo.isBot || seatInfo.isHost) return;
                const perspectiveState = this._buildPerspectiveState(engine.state, seatInfo.seat, engine.settings);
                const actions = engine.getAvailableActions(seatInfo.seat);
                const conn = seatInfo.peerKey ? this.clientConns.get(seatInfo.peerKey) : null;
                this._sendToClient(seatInfo.clientId, conn, {
                    type: 'game_snapshot',
                    assignedSeat: seatInfo.seat,
                    eventType,
                    eventPayload,
                    state: perspectiveState,
                    settings: engine.settings,
                    quedas: engine.quedas,
                    actions,
                });
            });
        }

        _buildPerspectiveState(state, viewerSeat, settings) {
            const n = state.players.length;
            const viewerTeam = state.players[viewerSeat].team;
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
                const rel = (p.seat - viewerSeat + n) % n;
                const isSelf = p.seat === viewerSeat;
                const sameTeam = p.team === viewerTeam;
                return {
                    seat: p.seat,
                    team: mapTeam(p.team),
                    pos: posMap[rel],
                    name: p.name,
                    role: isSelf ? 'Você' : sameTeam ? 'Parceiro' : 'Adversário',
                    avatar: p.avatar,
                    isHuman: isSelf,
                    playedCount: p.playedCount,
                    hand: p.hand.map((c) => (isSelf || (sameTeam && canSeePartner) ? c : { id: 'hidden', rank: 4, suit: 'ouros' })),
                };
            });

            const h = state.hand;
            const handCopy = h ? Object.assign({}, h, {
                remainingDeck: [],
                cutPeekCard: h.cutterSeat === viewerSeat ? h.cutPeekCard : null,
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
            }) : null;

            return {
                phase: state.phase,
                players,
                scores: flip ? [state.scores[1], state.scores[0]] : state.scores.slice(),
                dealerSeat: state.dealerSeat,
                handNumber: state.handNumber,
                hand: handCopy,
                history: state.history.slice(0, 20),
                lastWinnerTeam: mapTeam(state.lastWinnerTeam),
            };
        }

        sendClientAction(action) {
            if (this.mode === 'client') this._sendToHost({ type: 'player_action', action });
        }

        getPublicRoomState() {
            if (!this.room) return null;
            return Object.assign({}, this.room, {
                password: '',
                isHost: this.mode === 'host' || this.mode === 'sim_room',
                mySeat: this.mySeat,
            });
        }

        leaveRoom() {
            if (this.heartbeatTimer) {
                clearInterval(this.heartbeatTimer);
                this.heartbeatTimer = null;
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
            this.mode = 'offline';
            this.mySeat = 0;
        }
    }

    Truco.MultiplayerManager = MultiplayerManager;
})(window);