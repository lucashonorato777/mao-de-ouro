/* =========================================================================
   Mão de Ouro — Controlador Principal (Home, Solo, Dupla, Sinais, Corte e MP)
   ========================================================================= */
(function () {
  const C = Truco.Constants;
  const Audio = Truco.Audio;
  const BotAI = Truco.BotAI;
  const Profile = Truco.Profile;

  const $ = (id) => document.getElementById(id);

  let activeTimers = [];
  let botTimerId = null;
  let selectedProfileAvatar = '😎';
  let pendingPwdRoomCode = null;

  const savedSettings = Profile.loadSavedSettings();
  const initialProfile = Profile.loadProfile();

  function clearAllTimers() {
    for (const id of activeTimers) clearTimeout(id);
    activeTimers = [];
    if (botTimerId !== null) { clearTimeout(botTimerId); botTimerId = null; }
  }

  function schedule(ms, fn, expectedToken) {
    const id = setTimeout(() => {
      activeTimers = activeTimers.filter((t) => t !== id);
      if (expectedToken !== undefined && expectedToken !== engine.sessionToken) return;
      fn();
    }, ms);
    activeTimers.push(id);
    return id;
  }

  function scheduleBotTurn(ms, expectedToken) {
    if (botTimerId !== null) clearTimeout(botTimerId);
    botTimerId = setTimeout(() => {
      botTimerId = null;
      if (expectedToken !== undefined && expectedToken !== engine.sessionToken) return;
      maybeRunBot();
    }, ms);
  }

  const engine = new Truco.GameEngine(handleEngineEvent);
  if (savedSettings) engine.updateSettings(savedSettings);
  engine.updateSettings({ playerName: initialProfile.name, playerAvatar: initialProfile.avatar });
  Audio.setEnabled(engine.settings.soundEnabled);

  function speedMult() {
    return engine && engine.settings.animSpeed === 'fast' ? 0.52 : 1.0;
  }

  // ---- Instância Multiplayer ----
  const mp = new Truco.MultiplayerManager({
    onLobbyRoomsChanged(rooms) { renderPublicRooms(rooms); },
    onConnecting({ code }) { showMpBanner('info', `Conectando à sala ${code}...`); },
    onError(errMsg) { showMpBanner('error', errMsg); },
    onRoomJoined(room) {
      hideMpBanners();
      openMpWaitingRoom(room);
    },
    onRoomUpdated(room) {
      if (!room) return;
      openMpWaitingRoom(room);
      renderChatLists(room.chat);
    },
    onTableChat({ seat, text }) {
      const p = engine.state.players[seat];
      if (p) ui.showBubble(p.pos, text, false, 3000);
    },
    onRemotePlayerAction({ seat, action }) {
      if (mp.mode !== 'host') return;
      if (action.kind === 'play') engine.playCard(seat, action.cardIndex, action.isHidden);
      else if (action.kind === 'truco') engine.callTruco(seat);
      else if (action.kind === 'bet_resp') engine.respondBet(seat, action.resp);
      else if (action.kind === 'four_ouro') engine.useFourOuro(seat);
      else if (action.kind === 'cut_deck') engine.resolveCutDeck(seat, action.choice);
      else if (action.kind === 'signal') engine.sendSignal(seat, action.signalId);
      else if (action.kind === 'mao11') engine.respondMao11(engine.state.players[seat].team, action.play);
      else if (action.kind === 'envido') engine.callEnvido(seat, action.envKind);
      else if (action.kind === 'envido_resp') engine.respondEnvido(seat, action.resp);
    },
    onClientGameSnapshot(snap) {
      $('modal-multiplayer').hidden = true;
      enterTableScreen(true);
      ui.render(snap.state, snap.settings, snap.quedas, snap.actions);
      if (snap.eventType === 'signal_sent' && snap.eventPayload && snap.eventPayload.signal) {
        const sender = snap.state.players.find((pl) => pl.seat === snap.eventPayload.seat);
        if (sender) {
          ui.showBubble(sender.pos, snap.eventPayload.signal.gesture, false, 2900, 'signal-bubble');
        }
      }
      if (snap.eventType === 'match_ended' && snap.eventPayload) {
        const myTeamWon = snap.state.lastWinnerTeam === 0;
        Profile.recordMatchResult({
          won: myTeamWon,
          scores: snap.state.scores,
          stats: snap.eventPayload.stats || {},
          gameMode: snap.settings.gameMode,
          isOnline: true,
        });
        refreshHomeHeader();
        ui.showMatchEnd(
          Object.assign({}, snap.eventPayload, { winnerTeam: myTeamWon ? 0 : 1, scores: snap.state.scores }),
          snap.settings
        );
      }
    },
  });

  // ---- Instância UI ----
  const ui = new Truco.GameUI({
    onStartMatch(settings) {
      const prof = Profile.updateIdentity(settings.playerName, Profile.loadProfile().avatar);
      settings.playerAvatar = prof.avatar;
      Profile.saveSettings(settings);
      mp.leaveRoom();
      engine.setCustomSlots(null);
      startLocalOrHostMatch(settings, false);
    },
    onRematch() {
      if (mp.mode === 'client') return;
      clearAllTimers();
      ui.clearAnimations();
      ui.clearBubbles();
      engine.startMatch(engine.settings);
    },
    onOpenLobby() { goHomeScreen(); },
    onOpenRules() { ui.showLobby(engine.settings, true); },
    onToggleSound() {
      const next = !Audio.isEnabled();
      Audio.setEnabled(next);
      engine.updateSettings({ soundEnabled: next });
      Profile.saveSettings(engine.settings);
      syncSoundIcons(next);
    },
    onPlayCard(cardIndex, isHidden) {
      if (mp.mode === 'client') mp.sendClientAction({ kind: 'play', cardIndex, isHidden });
      else engine.playCard(0, cardIndex, isHidden);
    },
    onCallTruco() {
      if (mp.mode === 'client') mp.sendClientAction({ kind: 'truco' });
      else engine.callTruco(0);
    },
    onBetResponse(resp) {
      if (mp.mode === 'client') mp.sendClientAction({ kind: 'bet_resp', resp });
      else engine.respondBet(0, resp);
    },
    onUseFourOuro() {
      if (mp.mode === 'client') mp.sendClientAction({ kind: 'four_ouro' });
      else engine.useFourOuro(0);
    },
    onCutDeckDecision(choice) {
      if (mp.mode === 'client') mp.sendClientAction({ kind: 'cut_deck', choice });
      else engine.resolveCutDeck(0, choice);
    },
    onSendSignal(signalId) {
      if (mp.mode === 'client') mp.sendClientAction({ kind: 'signal', signalId });
      else engine.sendSignal(0, signalId);
    },
    onMao11Decision(play) {
      if (mp.mode === 'client') mp.sendClientAction({ kind: 'mao11', play });
      else engine.respondMao11(0, play);
    },
    onCallEnvido(envKind) {
      if (mp.mode === 'client') mp.sendClientAction({ kind: 'envido', envKind });
      else engine.callEnvido(0, envKind);
    },
    onEnvidoResponse(resp) {
      if (mp.mode === 'client') mp.sendClientAction({ kind: 'envido_resp', resp });
      else engine.respondEnvido(0, resp);
    },
    onRefresh() { renderNow(); },
  });

  function syncSoundIcons(on) {
    ui.updateSoundButton(on);
    const hIcon = $('home-sound-icon');
    if (hIcon) hIcon.textContent = on ? '🔊' : '🔇';
  }

  function enterTableScreen(isMultiplayer) {
    $('home-screen').hidden = true;
    $('app').hidden = false;
    $('btn-table-chat').hidden = !isMultiplayer;
  }

  function goHomeScreen() {
    clearAllTimers();
    mp.leaveRoom();
    engine.returnToLobby();
    $('modal-lobby').hidden = true;
    $('modal-match-end').hidden = true;
    $('modal-multiplayer').hidden = true;
    $('ingame-chat-drawer').hidden = true;
    if ($('signals-popover')) $('signals-popover').hidden = true;
    $('app').hidden = true;
    $('home-screen').hidden = false;
    refreshHomeHeader();
  }

  function startLocalOrHostMatch(settings, isOnline) {
    clearAllTimers();
    ui.clearAnimations();
    ui.clearBubbles();
    Audio.ensureContext();
    Audio.setEnabled(settings.soundEnabled);
    syncSoundIcons(settings.soundEnabled);
    enterTableScreen(isOnline);
    engine.startMatch(settings);
  }

  function refreshHomeHeader() {
    const p = Profile.loadProfile();
    const lv = Profile.getLevelInfo(p.xp);
    const title = C.getPlayerTitle ? C.getPlayerTitle(p.matchesWon) : 'Truqueiro';
    $('home-pchip-avatar').textContent = p.avatar;
    $('home-pchip-name').textContent = p.name;
    $('home-pchip-title').textContent = `Nv. ${lv.level} • ${title}`;
    $('home-stats-summary').textContent = `${p.matchesWon} vitórias • ${p.matchesPlayed} partidas • Ver perfil`;

    const s = engine.settings;
    const mStr = s.manilhaMode === 'catarinense' ? 'Modo Vira' : 'Modo Gaudério';
    const oStr = s.manilhaMode === 'catarinense' && s.enableFourOuro ? '4 de Ouro Ativo' : 'Manilhas Tradicionais';
    $('home-rules-summary').textContent = `${mStr} • ${oStr} • ${s.targetScore} tentos`;
  }

  // ---- Eventos do Menu Inicial ----
  $('btn-menu-dupla').addEventListener('click', () => {
    if (Audio) Audio.playButton();
    const p = Profile.loadProfile();
    engine.setCustomSlots(null);
    startLocalOrHostMatch(Object.assign({}, engine.settings, { gameMode: '2v2', playerName: p.name, playerAvatar: p.avatar }), false);
  });

  $('btn-menu-solo').addEventListener('click', () => {
    if (Audio) Audio.playButton();
    const p = Profile.loadProfile();
    engine.setCustomSlots(null);
    startLocalOrHostMatch(Object.assign({}, engine.settings, { gameMode: '1v1', playerName: p.name, playerAvatar: p.avatar }), false);
  });

  $('btn-menu-settings').addEventListener('click', () => {
    if (Audio) Audio.playButton();
    ui.showLobby(engine.settings, true);
  });

  $('btn-save-settings-only').addEventListener('click', () => {
    if (Audio) Audio.playButton();
    const s = ui.readLobbySettings();
    Profile.updateIdentity(s.playerName, Profile.loadProfile().avatar);
    engine.updateSettings(s);
    Profile.saveSettings(engine.settings);
    syncSoundIcons(s.soundEnabled);
    $('modal-lobby').hidden = true;
    refreshHomeHeader();
  });

  $('btn-menu-profile').addEventListener('click', () => { if (Audio) Audio.playButton(); openProfileModal(); });
  $('btn-home-profile-chip').addEventListener('click', () => { if (Audio) Audio.playButton(); openProfileModal(); });
  $('btn-close-profile').addEventListener('click', () => { $('modal-profile').hidden = true; });

  $('btn-home-guide').addEventListener('click', () => { if (Audio) Audio.playButton(); $('modal-guide').hidden = false; });
  $('btn-close-guide').addEventListener('click', () => { $('modal-guide').hidden = true; });
  $('btn-home-sound').addEventListener('click', () => ui.cb.onToggleSound());
  $('btn-end-home').addEventListener('click', goHomeScreen);

  function openProfileModal() {
    const p = Profile.loadProfile();
    selectedProfileAvatar = p.avatar;
    $('prof-current-avatar').textContent = p.avatar;
    $('prof-name-input').value = p.name;
    $('prof-bio-input').value = p.bio || '';

    const lv = Profile.getLevelInfo(p.xp);
    const title = C.getPlayerTitle ? C.getPlayerTitle(p.matchesWon) : 'Truqueiro';
    $('prof-rank-label').textContent = `Nv. ${lv.level} • ${title}`;
    $('prof-xp-text').textContent = `${lv.xp} / ${lv.nextXp} XP`;
    $('prof-xp-fill').style.width = `${Math.max(6, lv.progress)}%`;

    const avGrid = $('prof-avatar-grid');
    avGrid.innerHTML = '';
    (C.PLAYER_AVATARS || ['😎', '🤠', '🧔', '🎩', '🧉', '🍺']).forEach((av) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'av-pick-btn' + (av === selectedProfileAvatar ? ' selected' : '');
      b.textContent = av;
      b.addEventListener('click', () => {
        selectedProfileAvatar = av;
        $('prof-current-avatar').textContent = av;
        avGrid.querySelectorAll('.av-pick-btn').forEach((x) => x.classList.remove('selected'));
        b.classList.add('selected');
      });
      avGrid.appendChild(b);
    });

    const winRate = p.matchesPlayed > 0 ? Math.round((p.matchesWon / p.matchesPlayed) * 100) : 0;
    $('prof-stats-grid').innerHTML = `
      <div class="stat-pill"><span class="stat-pill-label">Vitórias</span><span class="stat-pill-val">${p.matchesWon}</span></div>
      <div class="stat-pill"><span class="stat-pill-label">Aproveitamento</span><span class="stat-pill-val">${winRate}%</span></div>
      <div class="stat-pill"><span class="stat-pill-label">Trucos Ganhos</span><span class="stat-pill-val">${p.trucosWon}</span></div>
      <div class="stat-pill"><span class="stat-pill-label">4 de Ouro Usados</span><span class="stat-pill-val">${p.fourOuroUsed}</span></div>
    `;

    $('prof-achievements-grid').innerHTML = Profile.getAchievements(p)
      .map((a) => `
        <div class="ach-card${a.unlocked ? ' unlocked' : ''}">
          <span class="ach-icon">${a.icon}</span>
          <div class="ach-meta"><strong>${a.name}</strong><small>${a.desc}</small></div>
        </div>
      `).join('');

    const recEl = $('prof-recent-list');
    recEl.innerHTML = p.recentHistory.length
      ? p.recentHistory.map((r) => `
          <div class="recent-row${r.won ? '' : ' lost'}">
            <span><strong>${r.won ? 'VITÓRIA' : 'DERROTA'}</strong> • ${r.mode}</span>
            <span>${r.scoreUs} × ${r.scoreThem} <small style="color:var(--muted)">(${r.date})</small></span>
          </div>
        `).join('')
      : '<p class="history-empty">Nenhuma partida finalizada ainda.</p>';

    $('modal-profile').hidden = false;
  }

  $('btn-save-profile').addEventListener('click', () => {
    if (Audio) Audio.playButton();
    const updated = Profile.updateIdentity($('prof-name-input').value, selectedProfileAvatar, $('prof-bio-input').value);
    engine.updateSettings({ playerName: updated.name, playerAvatar: updated.avatar });
    Profile.saveSettings(engine.settings);
    refreshHomeHeader();
    openProfileModal();
  });

  $('btn-reset-stats').addEventListener('click', () => {
    Profile.resetStats();
    refreshHomeHeader();
    openProfileModal();
  });

  // ---- Modal Multiplayer ----
  function showMpBanner(kind, text) {
    $('mp-error-banner').hidden = kind !== 'error';
    $('mp-info-banner').hidden = kind !== 'info';
    if (kind === 'error') $('mp-error-banner').textContent = text;
    if (kind === 'info') $('mp-info-banner').textContent = text;
  }
  function hideMpBanners() {
    $('mp-error-banner').hidden = true;
    $('mp-info-banner').hidden = true;
  }

  $('btn-menu-multi').addEventListener('click', () => {
    if (Audio) Audio.playButton();
    hideMpBanners();
    $('mp-waiting-view').hidden = true;
    $('mp-browser-view').hidden = false;
    renderPublicRooms(mp.getPublicRooms());
    $('modal-multiplayer').hidden = false;
  });

  $('btn-close-mp').addEventListener('click', () => {
    if (mp.room && mp.room.status === 'waiting') mp.leaveRoom();
    $('modal-multiplayer').hidden = true;
  });

  document.querySelectorAll('.mp-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      if (Audio) Audio.playButton();
      hideMpBanners();
      document.querySelectorAll('.mp-tab').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      const target = tab.dataset.mptab;
      $('mp-panel-browse').hidden = target !== 'browse';
      $('mp-panel-create').hidden = target !== 'create';
      $('mp-panel-join').hidden = target !== 'join';
      if (target === 'browse') renderPublicRooms(mp.getPublicRooms());
    });
  });

  $('btn-refresh-rooms').addEventListener('click', () => renderPublicRooms(mp.getPublicRooms()));

  function renderPublicRooms(rooms) {
    const list = $('mp-rooms-list');
    if (!rooms || !rooms.length) {
      list.innerHTML = '<p class="history-empty">Nenhuma sala aberta no momento. Crie a sua!</p>';
      return;
    }
    list.innerHTML = '';
    rooms.forEach((r) => {
      const row = document.createElement('div');
      row.className = 'mp-room-item';
      const modeTag = r.gameMode === '1v1' ? 'Solo 1v1' : 'Dupla 2v2';
      const ruleTag = r.manilhaMode === 'gauderio' ? 'Gaudério' : 'Vira + 4 de Ouro';
      row.innerHTML = `
        <div class="mp-room-meta">
          <div class="mp-room-avatar">${r.hostAvatar || '🤠'}</div>
          <div class="mp-room-texts">
            <strong>${r.hasPassword ? '🔒 ' : ''}${r.name}</strong>
            <small>Host: ${r.hostName} • ${modeTag} • ${ruleTag} • Cód: <b>${r.code}</b></small>
          </div>
        </div>
        <div class="mp-room-right">
          <span class="mp-slots-pill">${r.playersCount}/${r.maxPlayers}</span>
          <button type="button" class="btn-mini-gold">Entrar</button>
        </div>
      `;
      row.querySelector('button').addEventListener('click', () => {
        if (r.hasPassword) {
          pendingPwdRoomCode = r.code;
          $('pwd-modal-desc').textContent = `Digite a senha para entrar em "${r.name}":`;
          $('pwd-modal-input').value = '';
          $('modal-room-pwd').hidden = false;
        } else {
          mp.joinRoom({ code: r.code, password: '', profile: Profile.loadProfile() });
        }
      });
      list.appendChild(row);
    });
  }

  $('btn-pwd-cancel').addEventListener('click', () => { pendingPwdRoomCode = null; $('modal-room-pwd').hidden = true; });
  $('btn-pwd-confirm').addEventListener('click', () => {
    const pwd = $('pwd-modal-input').value;
    const code = pendingPwdRoomCode;
    $('modal-room-pwd').hidden = true;
    if (code) mp.joinRoom({ code, password: pwd, profile: Profile.loadProfile() });
  });

  $('btn-create-room-confirm').addEventListener('click', () => {
    const prof = Profile.loadProfile();
    const gmBtn = document.querySelector('.segmented[data-setting="mpGameMode"] .seg-btn.active');
    const mmBtn = document.querySelector('.segmented[data-setting="mpManilhaMode"] .seg-btn.active');
    const gameMode = gmBtn ? gmBtn.dataset.value : '2v2';
    const manilhaMode = mmBtn ? mmBtn.dataset.value : 'catarinense';
    const roomSettings = Object.assign({}, engine.settings, { gameMode, manilhaMode, playerName: prof.name, playerAvatar: prof.avatar });
    const room = mp.createRoom({
      roomName: $('mp-room-name').value,
      password: $('mp-room-password').value,
      gameMode,
      settings: roomSettings,
      profile: prof,
    });
    openMpWaitingRoom(mp.getPublicRoomState() || room);
  });

  $('btn-join-room-confirm').addEventListener('click', () => {
    mp.joinRoom({ code: $('mp-join-code').value, password: $('mp-join-password').value, profile: Profile.loadProfile() });
  });

  function openMpWaitingRoom(room) {
    $('mp-browser-view').hidden = true;
    $('mp-waiting-view').hidden = false;
    $('mp-wait-name').textContent = room.name;
    $('mp-wait-lock').hidden = !room.hasPassword;
    $('mp-wait-net').textContent = room.netStatus || 'Online';
    $('mp-wait-code').textContent = room.code;

    const seatsGrid = $('mp-seats-grid');
    seatsGrid.innerHTML = '';
    room.seats.forEach((s) => {
      const card = document.createElement('div');
      card.className = `mp-seat-card team-${s.team}`;
      const teamName = s.team === 0 ? 'Dupla A (Nós)' : 'Dupla B (Eles)';
      const statusTxt = s.occupied ? (s.isBot ? 'Bot na Roda' : 'Jogador Conectado') : 'Aguardando (Bot assume)';
      card.innerHTML = `
        <div class="mp-seat-left">
          <div class="mp-seat-av">${s.avatar}</div>
          <div class="mp-seat-info">
            <strong>${s.name}${s.seat === room.mySeat ? ' (Você)' : ''}</strong>
            <small>${teamName} • ${statusTxt}</small>
          </div>
        </div>
      `;
      seatsGrid.appendChild(card);
    });

    $('btn-mp-start-match').hidden = !room.isHost;
    renderChatLists(room.chat || []);
  }

  function renderChatLists(chatArr) {
    const html = (chatArr || []).map((c) =>
      c.system ? `<div class="chat-line sys">• ${c.text}</div>` : `<div class="chat-line"><strong>${c.sender}:</strong> ${c.text}</div>`
    ).join('');
    $('mp-chat-messages').innerHTML = html;
    $('mp-chat-messages').scrollTop = $('mp-chat-messages').scrollHeight;
    $('ingame-chat-list').innerHTML = html || '<p class="history-empty">Sem mensagens ainda.</p>';
  }

  $('btn-copy-room-code').addEventListener('click', () => {
    if (mp.room && navigator.clipboard) {
      navigator.clipboard.writeText(mp.room.code).catch(() => { });
      $('btn-copy-room-code').textContent = 'Copiado!';
      setTimeout(() => { $('btn-copy-room-code').textContent = 'Copiar'; }, 1400);
    }
  });

  $('btn-leave-room').addEventListener('click', () => {
    mp.leaveRoom();
    $('mp-waiting-view').hidden = true;
    $('mp-browser-view').hidden = false;
    renderPublicRooms(mp.getPublicRooms());
  });

  $('form-mp-chat').addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = $('input-mp-chat');
    if (inp.value.trim()) { mp.sendChat(inp.value); inp.value = ''; }
  });

  $('btn-table-chat').addEventListener('click', () => { const d = $('ingame-chat-drawer'); d.hidden = !d.hidden; });
  $('btn-close-ingame-chat').addEventListener('click', () => { $('ingame-chat-drawer').hidden = true; });
  $('form-ingame-chat').addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = $('input-ingame-chat');
    if (inp.value.trim()) { mp.sendChat(inp.value); inp.value = ''; }
  });
  document.querySelectorAll('.emote-chip').forEach((chip) => {
    chip.addEventListener('click', () => mp.sendChat(chip.dataset.msg));
  });

  $('btn-mp-start-match').addEventListener('click', () => {
    const launch = mp.hostStartMatch();
    if (!launch) return;
    $('modal-multiplayer').hidden = true;
    engine.setCustomSlots(launch.slots);
    startLocalOrHostMatch(launch.settings, true);
  });

  // ---- Render & Motor de Eventos da Mesa ----
  function renderNow(opts) {
    if (mp.mode === 'client') return;
    const acts = engine.getAvailableActions(0);
    ui.render(engine.state, engine.settings, engine.quedas, acts, opts);
  }

  function handleEngineEvent(type, payload, state) {
    const token = engine.sessionToken;
    const m = speedMult();

    if (mp.mode === 'host') {
      mp.broadcastGameSnapshot(engine, type, payload);
    }

    if (type === 'match_start') {
      ui.resetTrickMatClasses();
      ui.clearAnimations();
      ui.clearBubbles();
      return;
    }

    if (type === 'cut_deck_ready') {
      ui.resetTrickMatClasses();
      ui.clearAnimations();
      renderNow();
      ui.animateShuffle();
      Audio.playShuffle();
      const cutter = state.players[payload.cutterSeat];
      if (cutter && !cutter.isHuman) {
        scheduleBotTurn(Math.round(1150 * m), token);
      }
      return;
    }

    if (type === 'cut_deck_resolved') {
      const cutter = state.players[payload.cutterSeat];
      const partner = state.players[payload.partnerSeat];
      Audio.playFlip();

      if (payload.action === 'pass' && cutter && partner) {
        if (!cutter.isHuman) ui.showBubble(cutter.pos, C.pickQuip('cutPass'), false, Math.round(2400 * m));
        const deckRect = ui.getCenterRect($('deck-stack'));
        const partnerRect = ui.getCenterRect($(`badge-${partner.pos}`));
        ui.spawnFlyingCard({
          fromRect: deckRect,
          toRect: partnerRect,
          card: cutter.pos === 'south' ? payload.card : null,
          startFaceDown: cutter.pos !== 'south',
          duration: Math.round(520 * m),
          arcHeight: 42,
          fadeOut: true,
        });
      } else if (payload.action === 'keep' && cutter) {
        if (!cutter.isHuman) ui.showBubble(cutter.pos, C.pickQuip('cutKeep'), false, Math.round(2200 * m));
      } else if (cutter && !cutter.isHuman) {
        ui.showBubble(cutter.pos, C.pickQuip('cutSkip'), false, Math.round(1800 * m));
      }
      return;
    }

    if (type === 'signal_sent') {
      const p = state.players[payload.seat];
      if (p && payload.signal) {
        Audio.playButton();
        const br = ui.getCenterRect($(`badge-${p.pos}`));
        ui.spawnRing(br.cx, br.cy, 'gold');
        ui.showBubble(p.pos, payload.signal.gesture, false, Math.round(3000 * m), 'signal-bubble');
      }
      renderNow();
      return;
    }

    if (type === 'hand_dealt') {
      ui.resetTrickMatClasses();
      ui.clearAnimations();
      renderNow({ dealAnim: false });
      ui.animateShuffle();
      Audio.playShuffle();

      const afterShuffle = Math.round(520 * m);
      const viraHolder = $('vira-card-holder');
      if (viraHolder && payload.vira) viraHolder.classList.add('in-flight');

      schedule(afterShuffle, () => {
        ui.animateDealSequence(state, m, () => {
          if (token !== engine.sessionToken) return;
          const startPlayAfterBanner = (extraDelay) => {
            schedule(extraDelay, () => {
              engine.finishDealing();
              // No início da 1ª rodada em 2v2, parceiro Bot pode mandar um sinal discreto pra você!
              if (
                state.players.length === 4 &&
                engine.settings.enableSignals !== false &&
                state.hand &&
                !state.hand.isMaoDeFerro
              ) {
                const partnerBot = state.players.find((pl) => pl.team === 0 && !pl.isHuman);
                if (partnerBot && Math.random() < 0.65) {
                  schedule(Math.round(650 * m), () => {
                    if (engine.state.phase === 'playing') {
                      const sigId = BotAI.pickBotSignal(partnerBot.seat, engine.state, engine.settings);
                      if (sigId) engine.sendSignal(partnerBot.seat, sigId);
                    }
                  }, token);
                }
              }
            }, token);
          };

          const showSpecialHandBanner = () => {
            if (payload.isMaoDeFerro) {
              ui.shakeTable(true);
              ui.flashFelt('truco');
              Audio.playTrucoShout(12);
              ui.showCallout('MÃO DE FERRO!', `${engine.settings.targetScore - 1} × ${engine.settings.targetScore - 1} • NO ESCURO`, 'gold', Math.round(2100 * m));
              startPlayAfterBanner(Math.round(1900 * m));
            } else if (state.hand && state.hand.isBothAt11) {
              ui.flashFelt('gold');
              ui.showCallout(`${engine.settings.targetScore - 1} × ${engine.settings.targetScore - 1}!`, 'CARTAS ABERTAS • SEM TRUCO', 'info', Math.round(1800 * m));
              startPlayAfterBanner(Math.round(1500 * m));
            } else if (payload.isMaoDe11) {
              ui.flashFelt('win');
              ui.showCallout('MÃO DE 11!', payload.mao11Team === 0 ? 'SUA VEZ DE DECIDIR' : 'ADVERSÁRIOS DECIDEM', 'info', Math.round(1700 * m));
              startPlayAfterBanner(Math.round(1400 * m));
            } else {
              startPlayAfterBanner(Math.round(280 * m));
            }
          };

          if (payload.vira) {
            ui.animateViraReveal(payload.vira, m, () => {
              if (token !== engine.sessionToken) return;
              showSpecialHandBanner();
            });
          } else {
            showSpecialHandBanner();
          }
        });
      }, token);
      return;
    }

    if (type === 'four_ouro') {
      const p = state.players[payload.seat];
      Audio.playFourOuro();
      if (!p.isHuman) ui.showBubble(p.pos, C.pickQuip('fourOuro'), true, Math.round(2600 * m));
      renderNow();
      ui.animateFourOuroSwap(payload, p.pos, m);
      const subTxt = payload.mode === 'direct'
        ? `${p.name} trocou direto • Manilha: ${payload.manilhaLabel}`
        : `${p.name} descartou o 4♦, comprou carta e mudou a manilha p/ ${payload.manilhaLabel}`;
      ui.showCallout('4 DE OURO!', subTxt, 'gold', Math.round(2350 * m));
      if (!p.isHuman) scheduleBotTurn(Math.round(2200 * m), token);
      return;
    }

    if (type === 'card_played') {
      const p = state.players[payload.seat];
      const srcRect = p.seat === 0 ? ui.lastHumanCardRect : null;
      if (p.seat === 0) ui.lastHumanCardRect = null;
      const isFromFerro = !!(state.hand && state.hand.isMaoDeFerro);
      renderNow();
      if (payload.isHidden && !p.isHuman) ui.showBubble(p.pos, C.pickQuip('hide'), false, Math.round(1800 * m));
      ui.animatePlayCard(p.pos, payload.card, payload.isHidden, payload.isManilha, isFromFerro, srcRect, m, () => {
        if (token !== engine.sessionToken) return;
        if (payload.isHidden) Audio.playFlip();
        else Audio.playCardSlap(payload.isManilha || payload.strength >= 8);
      });
      return;
    }

    if (type === 'bet_called') {
      const p = state.players[payload.seat];
      const br = ui.getCenterRect($(`badge-${p.pos}`));
      Audio.playTrucoShout(payload.proposedStake);
      ui.shakeTable(true);
      ui.flashFelt('truco');
      ui.spawnRing(br.cx, br.cy, 'crimson');
      ui.spawnSparks(br.cx, br.cy, 16, ['#fef08a', '#fb7185', '#f59e0b']);
      const qCat = payload.proposedStake === 12 ? 'doze' : payload.proposedStake === 9 ? 'nove' : payload.proposedStake === 6 ? 'seis' : 'truco';
      ui.showBubble(p.pos, C.pickQuip(qCat), true, Math.round(2500 * m));
      ui.showCallout(payload.callLabel, `${p.name} • Valendo ${payload.proposedStake}`, '', Math.round(1700 * m));
      renderNow();
      scheduleBotTurn(Math.round(1350 * m), token);
      return;
    }

    if (type === 'bet_accepted') {
      const p = state.players[payload.seat];
      Audio.playWinChime(false);
      ui.flashFelt('gold');
      ui.showBubble(p.pos, C.pickQuip('accept'), false, Math.round(2100 * m));
      ui.showCallout('ACEITOU!', `Mão agora vale ${payload.stake} tentos`, 'gold', Math.round(1250 * m));
      renderNow();
      return;
    }

    if (type === 'bet_folded') {
      const p = state.players[payload.seat];
      ui.showBubble(p.pos, C.pickQuip('fold'), false, Math.round(2100 * m));
      if (payload.winnerTeam === 0) { Audio.playWinChime(false); ui.flashFelt('win'); }
      else Audio.playLoseTone();
      ui.showCallout(payload.winnerTeam === 0 ? 'CORRERAM!' : 'CORREMOS!', `${payload.winnerTeam === 0 ? 'Nós' : 'Eles'} +${payload.points} tento(s)`, payload.winnerTeam === 0 ? 'gold' : 'lose', Math.round(1850 * m));
      renderNow();
      return;
    }

    if (type === 'mao11_result') {
      ui.showCallout(payload.play ? 'VAMOS JOGAR!' : 'CORRERAM!', payload.play ? 'Mão de 11 valendo 3 tentos' : `${payload.team === 0 ? 'Eles' : 'Nós'} ganham 1 tento`, payload.play ? 'gold' : 'lose', Math.round(1750 * m));
      renderNow();
      return;
    }

    if (type === 'flor_awarded') {
      const p = state.players[payload.seat];
      Audio.playFourOuro();
      ui.flashFelt('gold');
      ui.showBubble(p.pos, C.pickQuip('flor'), true, Math.round(2500 * m));
      ui.showCallout('FLOR!', `${p.name} (${payload.florScore} pts) • +3 tentos`, 'gold', Math.round(2000 * m));
      renderNow();
      return;
    }

    if (type === 'envido_called') {
      const p = state.players[payload.callerSeat];
      Audio.playTrucoShout(3);
      ui.flashFelt('gold');
      ui.showBubble(p.pos, payload.label, true, Math.round(2400 * m));
      ui.showCallout(payload.label, p.name, 'info', Math.round(1600 * m));
      renderNow();
      scheduleBotTurn(Math.round(1350 * m), token);
      return;
    }

    if (type === 'envido_resolved') {
      const wonUs = payload.won === 0;
      if (wonUs) { Audio.playWinChime(false); ui.flashFelt('win'); }
      else Audio.playLoseTone();
      const sub = payload.reason === 'compare' && payload.scores
        ? `Nós ${payload.scores[0]} × ${payload.scores[1]} Eles • +${payload.points} tentos`
        : `${wonUs ? 'Nós' : 'Eles'} +${payload.points} tento(s)`;
      ui.showCallout(`${payload.label.toUpperCase()}!`, sub, wonUs ? 'gold' : 'lose', Math.round(2100 * m));
      renderNow();
      return;
    }

    if (type === 'trick_ended') {
      const winnerPlayer = payload.winnerSeat !== null ? state.players[payload.winnerSeat] : null;
      schedule(Math.round(480 * m), () => {
        renderNow();
        if (payload.winner === 'tie') {
          Audio.playTie();
          ui.flashFelt('tie');
          ui.showCallout('CANGOU!', `Empate (${payload.reasonDetail || 'mesma força'})`, 'info', Math.round(1450 * m));
        } else {
          const isUs = payload.winner === 0;
          if (isUs) ui.flashFelt('win');
          const winSlot = winnerPlayer ? $(`trick-slot-${winnerPlayer.pos}`) : null;
          if (winSlot) {
            const wr = ui.getCenterRect(winSlot);
            ui.spawnRing(wr.cx, wr.cy, 'gold');
            ui.spawnSparks(wr.cx, wr.cy, 12, ['#fef08a', '#f59e0b', '#ffffff']);
          }
          if (payload.roundIndex === 0 && winnerPlayer && !winnerPlayer.isHuman) {
            ui.showBubble(winnerPlayer.pos, C.pickQuip('winTrick1'), false, Math.round(1900 * m));
          }
          ui.showCallout(isUs ? 'VAZA NOSSA!' : 'VAZA DELES', `${winnerPlayer ? winnerPlayer.name : ''} • ${payload.reasonDetail || ''}`, isUs ? 'gold' : 'info', Math.round(1450 * m));
        }
      }, token);

      schedule(Math.round(2050 * m), () => {
        ui.animateCollectTrick(payload.trickCards, state.players, winnerPlayer ? winnerPlayer.pos : null, m, () => {
          if (token !== engine.sessionToken) return;
          ui.resetTrickMatClasses();
          engine.advanceAfterTrick();
        });
      }, token);
      return;
    }

    if (type === 'next_trick' || type === 'turn_changed' || type === 'phase_changed') {
      renderNow();
      if (state.phase === 'playing' || state.phase === 'mao11_decision') {
        scheduleBotTurn(type === 'next_trick' ? Math.round(780 * m) : Math.round(1050 * m), token);
      }
      return;
    }

    if (type === 'hand_ended') {
      renderNow();
      const cx = window.innerWidth / 2;
      const cy = window.innerHeight / 2;
      if (payload.reason === 'tricks') {
        if (payload.winnerTeam === 0) {
          Audio.playWinChime(payload.points >= 3);
          ui.flashFelt('win');
          ui.spawnSparks(cx, cy, 24, ['#fde68a', '#38bdf8', '#ffffff', '#34d399']);
          ui.showCallout('MÃO NOSSA!', `+${payload.points} tento(s)`, 'gold', Math.round(1950 * m));
        } else {
          Audio.playLoseTone();
          ui.showCallout('MÃO DELES', `+${payload.points} tento(s)`, 'lose', Math.round(1950 * m));
        }
      } else if (payload.reason === 'triple_tie') {
        Audio.playTie();
        ui.flashFelt('tie');
        ui.showCallout('EMPATE TRIPLO!', 'Ninguém pontuou', 'info', Math.round(1950 * m));
      }
      schedule(Math.round(2350 * m), () => engine.startHand(), token);
      return;
    }

    if (type === 'score_updated') {
      renderNow();
      return;
    }

    if (type === 'match_ended') {
      clearAllTimers();
      renderNow();
      const won = payload.winnerTeam === 0;
      Profile.recordMatchResult({
        won,
        scores: payload.scores,
        stats: payload.stats || {},
        gameMode: engine.settings.gameMode,
        isOnline: mp.mode !== 'offline',
      });
      refreshHomeHeader();

      if (won) {
        Audio.playWinChime(true);
        ui.flashFelt('gold');
        ui.spawnSparks(window.innerWidth / 2, window.innerHeight / 2, 32, ['#fde68a', '#38bdf8', '#34d399', '#ffffff']);
      } else {
        Audio.playLoseTone();
      }
      schedule(Math.round(1150 * m), () => ui.showMatchEnd(payload, engine.settings), token);
    }
  }

  function maybeRunBot() {
    if (mp.mode === 'client') return;
    const s = engine.state;
    const h = s.hand;
    if (!h) return;
    const m = speedMult();

    if (s.phase === 'cutting_deck') {
      const cutter = s.players[h.cutterSeat];
      if (!cutter || cutter.isHuman) return;
      const choice = BotAI.decideCutDeck(cutter.seat, h.cutPeekCard, s, engine.settings);
      engine.resolveCutDeck(cutter.seat, choice);
      return;
    }

    if (s.phase === 'mao11_decision') {
      const decider = s.players[h.mao11DeciderSeat];
      if (!decider || decider.isHuman) return;
      const play = BotAI.decideMao11(decider.seat, s, engine.settings);
      ui.showBubble(decider.pos, C.pickQuip(play ? 'mao11Play' : 'mao11Fold'), false, Math.round(2200 * m));
      schedule(Math.round(900 * m), () => engine.respondMao11(decider.team, play), engine.sessionToken);
      return;
    }

    if (s.phase === 'awaiting_bet' && h.pendingBet) {
      const responder = s.players[h.pendingBet.responderSeat];
      if (!responder || responder.isHuman) return;
      engine.respondBet(responder.seat, BotAI.decideBetResponse(responder.seat, s, engine.settings));
      return;
    }

    if (s.phase === 'awaiting_envido' && h.pendingEnvido) {
      const responder = s.players[h.pendingEnvido.responderSeat];
      if (!responder || responder.isHuman) return;
      engine.respondEnvido(responder.seat, BotAI.decideEnvidoResponse(responder.seat, s, engine.settings));
      return;
    }

    if (s.phase === 'playing') {
      const curr = s.players[h.currentSeat];
      if (!curr || curr.isHuman) return;
      const acts = engine.getAvailableActions(curr.seat);
      const decision = BotAI.decideTurnAction(curr.seat, s, acts, engine.settings);
      if (decision.type === 'four_ouro') engine.useFourOuro(curr.seat);
      else if (decision.type === 'flor') engine.callEnvido(curr.seat, 'flor');
      else if (decision.type === 'envido') engine.callEnvido(curr.seat, decision.kind);
      else if (decision.type === 'truco') engine.callTruco(curr.seat);
      else if (decision.type === 'play') engine.playCard(curr.seat, decision.cardIndex, decision.isHidden);
    }
  }

  // Atalhos de teclado: 1-3 jogar carta, T truco, S abrir sinais, Esc fechar gavetas
  document.addEventListener('keydown', (e) => {
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (e.key === 'Escape') {
      if (!$('history-drawer').hidden) $('history-drawer').hidden = true;
      if (!$('ingame-chat-drawer').hidden) $('ingame-chat-drawer').hidden = true;
      if ($('signals-popover') && !$('signals-popover').hidden) $('signals-popover').hidden = true;
      return;
    }
    if (!$('home-screen').hidden) return;
    if (!$('modal-lobby').hidden || !$('modal-match-end').hidden || !$('modal-multiplayer').hidden) return;

    const acts = engine.getAvailableActions(0);
    if (e.key === '1' || e.key === '2' || e.key === '3') {
      if (acts.canPlayCard && mp.mode !== 'client') {
        const idx = parseInt(e.key, 10) - 1;
        const handEl = $('hand-south');
        const slot = handEl && handEl.querySelectorAll('.card-slot')[idx];
        if (idx < engine.state.players[0].hand.length) {
          if (slot) ui.lastHumanCardRect = ui.getCenterRect(slot);
          const hide = ui.hideMode && acts.canHideCard;
          ui.hideMode = false;
          engine.playCard(0, idx, hide);
        }
      }
    } else if (e.key.toLowerCase() === 't' && acts.canCallTruco && mp.mode !== 'client') {
      Audio.playButton();
      engine.callTruco(0);
    } else if (e.key.toLowerCase() === 's' && acts.canSendSignal) {
      Audio.playButton();
      const pop = $('signals-popover');
      if (pop) pop.hidden = !pop.hidden;
    }
  });

  syncSoundIcons(engine.settings.soundEnabled);
  refreshHomeHeader();
  renderNow();
})();