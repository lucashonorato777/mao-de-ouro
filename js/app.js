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
  let lastClientSnap = null;
  let activeSwapRequest = null;
  let toastTimerId = null;
  let toastHideId = null;
  let saveProfileBtnTimer = null;

  function showToast(text, variant = 'emerald', icon = '✓', duration = 2300) {
    const el = $('app-toast');
    if (!el) return;
    clearTimeout(toastTimerId);
    clearTimeout(toastHideId);
    $('app-toast-icon').textContent = icon || '✓';
    $('app-toast-text').textContent = text;
    el.className = 'app-toast' + (variant === 'gold' ? ' gold' : '');
    el.hidden = false;
    void el.offsetWidth;
    el.classList.add('show');
    toastTimerId = setTimeout(() => {
      el.classList.remove('show');
      el.classList.add('hide');
      toastHideId = setTimeout(() => {
        el.hidden = true;
        el.classList.remove('hide');
      }, 280);
    }, duration);
  }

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
  Audio.setMusicEnabled(engine.settings.musicEnabled !== false);

  function speedMult() {
    return engine && engine.settings.animSpeed === 'fast' ? 0.52 : 1.0;
  }

  function getLocalSeat() {
    if (mp.mode === 'host' || mp.mode === 'sim_room' || mp.mode === 'client') {
      return mp.mySeat || 0;
    }
    return 0;
  }

  function getLocalTeam() {
    if (mp.mode === 'client' && lastClientSnap && lastClientSnap.state) {
      return lastClientSnap.state.viewerTeam !== undefined ? lastClientSnap.state.viewerTeam : 0;
    }
    const p = engine.state && engine.state.players && engine.state.players[getLocalSeat()];
    return p ? p.team : 0;
  }

  function getView() {
    const seat = getLocalSeat();
    const isOnline = mp.mode !== 'offline';
    return Truco.buildPerspectiveView(engine.state, seat, engine.settings, engine.quedas, engine.stats, isOnline);
  }

  function getPosForSeat(seat) {
    if (mp.mode === 'client') {
      const pl = lastClientSnap && lastClientSnap.state && lastClientSnap.state.players && lastClientSnap.state.players[seat];
      return pl ? pl.pos : null;
    }
    const view = getView();
    const pl = view && view.state && view.state.players && view.state.players[seat];
    return pl ? pl.pos : null;
  }

  // ---- Instância Multiplayer ----
  const mp = new Truco.MultiplayerManager({
    onLobbyRoomsChanged(rooms) { renderPublicRooms(rooms); },
    onConnecting({ code }) { showMpBanner('info', `Conectando à sala ${code}...`); },
    onError(errMsg) { showMpBanner('error', errMsg); },
    onKicked(reason) {
      lastClientSnap = null;
      activeSwapRequest = null;
      $('mp-waiting-view').hidden = true;
      $('mp-browser-view').hidden = false;
      $('modal-multiplayer').hidden = false;
      showMpBanner('error', reason || 'Você foi removido da sala.');
      renderPublicRooms(mp.getPublicRooms());
    },
    onHostDisconnected(reason) {
      lastClientSnap = null;
      activeSwapRequest = null;
      if (!$('app').hidden) {
        goHomeScreen();
      }
      $('mp-waiting-view').hidden = true;
      $('mp-browser-view').hidden = false;
      $('modal-multiplayer').hidden = false;
      showMpBanner('error', reason || 'O anfitrião encerrou a sala.');
      renderPublicRooms(mp.getPublicRooms());
    },
    onRoomJoined(room) {
      hideMpBanners();
      openMpWaitingRoom(room);
    },
    onRoomUpdated(room) {
      if (!room) return;
      if (room.status === 'waiting') openMpWaitingRoom(room);
      renderChatLists(room.chat);
    },
    onSwapRequest(req) {
      activeSwapRequest = req;
      const banner = $('mp-swap-banner');
      if (!banner) return;
      if (!req) {
        banner.hidden = true;
        return;
      }
      $('mp-swap-text').textContent = `⇄ ${req.fromName} pediu para trocar de cadeira com você!`;
      banner.hidden = false;
      Audio.playButton();
    },
    onReturnToWaiting(room) {
      clearAllTimers();
      ui.clearAnimations();
      ui.clearBubbles();
      $('modal-match-end').hidden = true;
      $('ingame-chat-drawer').hidden = true;
      if ($('signals-popover')) $('signals-popover').hidden = true;
      $('app').hidden = true;
      $('home-screen').hidden = false;
      $('modal-multiplayer').hidden = false;
      openMpWaitingRoom(room);
    },
    onRematchRequested({ name }) {
      if (!$('modal-match-end').hidden) {
        ui.setMatchEndNote(`🔥 ${name} pediu revanche! Clique em "Jogar Revanche" para começar.`);
        Audio.playButton();
      }
    },
    onClientDisconnected({ seat, oldName, botProfile, inGame }) {
      if (!inGame || engine.state.phase === 'lobby' || engine.state.phase === 'match_end') return;
      engine.replacePlayerWithBot(seat, botProfile);
      if (Array.isArray(engine.customSlots) && engine.customSlots[seat]) {
        Object.assign(engine.customSlots[seat], {
          name: botProfile.name,
          avatar: botProfile.avatar,
          isHuman: false,
          isRemoteHuman: false,
          botProfileId: botProfile.id,
          connected: false,
        });
      }
      scheduleBotTurn(650, engine.sessionToken);
    },
    onTableChat({ seat, text }) {
      const pos = getPosForSeat(seat);
      if (pos) ui.showBubble(pos, text, false, 3000);
    },
    onRemotePlayerAction({ seat, action }) {
      if (mp.mode !== 'host') return;
      if (action.kind === 'play') engine.playCard(seat, action.cardIndex, action.isHidden);
      else if (action.kind === 'truco') engine.callTruco(seat);
      else if (action.kind === 'bet_resp') engine.respondBet(seat, action.resp);
      else if (action.kind === 'four_ouro') engine.useFourOuro(seat);
      else if (action.kind === 'cut_deck') engine.resolveCutDeck(seat, action.choice);
      else if (action.kind === 'signal') engine.sendSignal(seat, action.signalId);
      else if (action.kind === 'mao11') {
        const pl = engine.state.players[seat];
        if (pl) engine.respondMao11(pl.team, action.play);
      }
      else if (action.kind === 'envido') engine.callEnvido(seat, action.envKind);
      else if (action.kind === 'envido_resp') engine.respondEnvido(seat, action.resp);
    },
    onClientGameSnapshot(snap) {
      lastClientSnap = snap;
      const m = snap.settings && snap.settings.animSpeed === 'fast' ? 0.52 : 1.0;
      $('modal-multiplayer').hidden = true;
      if (snap.eventType === 'match_start' || snap.eventType === 'hand_dealt' || snap.eventType === 'cut_deck_ready') {
        $('modal-match-end').hidden = true;
        ui.resetTrickMatClasses();
        ui.clearAnimations();
      }
      enterTableScreen(true);
      ui.render(snap.state, snap.settings, snap.quedas, snap.actions);
      handleClientSnapshotFX(snap, m);
    },
  });

  function handleClientSnapshotFX(snap, m) {
    const type = snap.eventType;
    const payload = snap.eventPayload || {};
    const st = snap.state;
    const myTeam = st.viewerTeam !== undefined ? st.viewerTeam : 0;
    const findPl = (seat) => (st.players ? st.players[seat] : null);

    if (type === 'cut_deck_ready' || type === 'hand_dealt') {
      Audio.playShuffle();
      ui.animateShuffle();
      if (type === 'hand_dealt') {
        if (payload.isMaoDeFerro) {
          ui.shakeTable(true);
          ui.flashFelt('truco');
          Audio.playTrucoShout(12);
          ui.showCallout('MÃO DE FERRO!', `${snap.settings.targetScore - 1} × ${snap.settings.targetScore - 1} • NO ESCURO`, 'gold', Math.round(2000 * m));
        } else if (payload.isMaoDe11) {
          const isUs = payload.mao11Team === myTeam;
          ui.flashFelt('win');
          ui.showCallout('MÃO DE 11!', isUs ? 'SUA DUPLA DECIDE' : 'ADVERSÁRIOS DECIDEM', 'info', Math.round(1600 * m));
        }
      }
      return;
    }

    if (type === 'cut_deck_resolved') {
      Audio.playFlip();
      const cutter = findPl(payload.cutterSeat);
      if (cutter && cutter.isBot) {
        const qCat = payload.action === 'pass' ? 'cutPass' : payload.action === 'keep' ? 'cutKeep' : 'cutSkip';
        ui.showBubble(cutter.pos, C.pickQuip(qCat, cutter.botProfileId), false, Math.round(2100 * m));
      }
      return;
    }

    if (type === 'signal_sent' && payload.signal) {
      const sender = findPl(payload.seat);
      if (sender) {
        Audio.playButton();
        const br = ui.getCenterRect($(`badge-${sender.pos}`));
        ui.spawnRing(br.cx, br.cy, 'gold');
        ui.showBubble(sender.pos, payload.signal.gesture, false, Math.round(3000 * m), 'signal-bubble');
      }
      return;
    }

    if (type === 'four_ouro') {
      const p = findPl(payload.seat);
      Audio.playFourOuro();
      ui.flashFelt('gold');
      ui.shakeTable(true);
      if (p && p.isBot) ui.showBubble(p.pos, C.pickQuip('fourOuro', p.botProfileId), true, Math.round(2400 * m));
      ui.showCallout('4 DE OURO!', `${p ? p.name : ''} trocou o coringa • Manilha: ${payload.manilhaLabel}`, 'gold', Math.round(2200 * m));
      return;
    }

    if (type === 'card_played') {
      if (payload.isHidden) Audio.playFlip();
      else Audio.playCardSlap(payload.isManilha || payload.strength >= 8);
      const p = findPl(payload.seat);
      if (payload.isHidden && p && p.isBot) ui.showBubble(p.pos, C.pickQuip('hide', p.botProfileId), false, Math.round(1700 * m));
      return;
    }

    if (type === 'bet_called') {
      const p = findPl(payload.seat);
      Audio.playTrucoShout(payload.proposedStake);
      ui.shakeTable(true);
      ui.flashFelt('truco');
      const qCat = payload.proposedStake === 12 ? 'doze' : payload.proposedStake === 9 ? 'nove' : payload.proposedStake === 6 ? 'seis' : 'truco';
      if (p) ui.showBubble(p.pos, C.pickQuip(qCat, p.botProfileId), true, Math.round(2400 * m));
      ui.showCallout(payload.callLabel, `${p ? p.name : ''} • Valendo ${payload.proposedStake}`, '', Math.round(1700 * m));
      return;
    }

    if (type === 'bet_accepted') {
      const p = findPl(payload.seat);
      Audio.playWinChime(false);
      ui.flashFelt('gold');
      if (p) ui.showBubble(p.pos, C.pickQuip('accept', p.botProfileId), false, Math.round(2000 * m));
      ui.showCallout('ACEITOU!', `Mão agora vale ${payload.stake} tentos`, 'gold', Math.round(1250 * m));
      return;
    }

    if (type === 'bet_folded') {
      const p = findPl(payload.seat);
      const isUs = payload.winnerTeam === myTeam;
      if (p) ui.showBubble(p.pos, C.pickQuip('fold', p.botProfileId), false, Math.round(2000 * m));
      if (isUs) { Audio.playWinChime(false); ui.flashFelt('win'); }
      else Audio.playLoseTone();
      ui.showCallout(isUs ? 'CORRERAM!' : 'CORREMOS!', `${isUs ? 'Nós' : 'Eles'} +${payload.points} tento(s)`, isUs ? 'gold' : 'lose', Math.round(1800 * m));
      return;
    }

    if (type === 'mao11_result') {
      const deciderIsUs = payload.team === myTeam;
      ui.showCallout(
        payload.play ? 'VAMOS JOGAR!' : (deciderIsUs ? 'CORREMOS!' : 'CORRERAM!'),
        payload.play ? 'Mão de 11 valendo 3 tentos' : `${deciderIsUs ? 'Eles' : 'Nós'} ganham 1 tento`,
        payload.play ? 'gold' : 'lose',
        Math.round(1700 * m)
      );
      return;
    }

    if (type === 'player_replaced_by_bot' && payload.botProfile) {
      ui.showCallout('BOT ASSUMIU!', `${payload.oldName} saiu • ${payload.botProfile.name} entrou`, 'info', Math.round(2100 * m));
      return;
    }

    if (type === 'trick_ended') {
      if (payload.winner === 'tie') {
        Audio.playTie();
        ui.flashFelt('tie');
        ui.showCallout('EMPACHOU!', `Empate (${payload.reasonDetail || 'mesma força'})`, 'info', Math.round(1450 * m));
      } else {
        const isUs = payload.winner === myTeam;
        const wp = findPl(payload.winnerSeat);
        if (isUs) ui.flashFelt('win');
        ui.showCallout(isUs ? 'VAZA NOSSA!' : 'VAZA DELES', `${wp ? wp.name : ''} • ${payload.reasonDetail || ''}`, isUs ? 'gold' : 'info', Math.round(1450 * m));
      }
      return;
    }

    if (type === 'hand_ended') {
      if (payload.reason === 'tricks') {
        const isUs = payload.winnerTeam === myTeam;
        if (isUs) {
          Audio.playWinChime(payload.points >= 3);
          ui.flashFelt('win');
          ui.showCallout('MÃO NOSSA!', `+${payload.points} tento(s)`, 'gold', Math.round(1850 * m));
        } else {
          Audio.playLoseTone();
          ui.showCallout('MÃO DELES', `+${payload.points} tento(s)`, 'lose', Math.round(1850 * m));
        }
      } else if (payload.reason === 'triple_tie') {
        Audio.playTie();
        ui.flashFelt('tie');
        ui.showCallout('EMPACHOU NAS 3!', 'Empate triplo — ninguém pontuou', 'info', Math.round(1850 * m));
      }
      return;
    }

    if (type === 'match_ended') {
      const myTeamWon = st.lastWinnerTeam === 0;
      const statsForMe = snap.teamStats || payload.stats || {};
      Profile.recordMatchResult({
        won: myTeamWon,
        scores: st.scores,
        stats: statsForMe,
        gameMode: snap.settings.gameMode,
        isOnline: true,
      });
      refreshHomeHeader();
      if (myTeamWon) { Audio.playWinChime(true); ui.flashFelt('gold'); }
      else Audio.playLoseTone();
      ui.showMatchEnd(
        {
          winnerTeam: myTeamWon ? 0 : 1,
          scores: st.scores,
          quedas: snap.quedas,
          stats: statsForMe,
        },
        snap.settings,
        { isMultiplayer: true, isHost: false, note: 'Aguardando o anfitrião iniciar revanche ou voltar à sala.' }
      );
    }
  }

  // ---- Instância UI ----
  const ui = new Truco.GameUI({
    onStartMatch(settings) {
      const prof = Profile.updateIdentity(settings.playerName, Profile.loadProfile().avatar);
      settings.playerAvatar = prof.avatar;
      Profile.saveSettings(settings);
      mp.leaveRoom();
      lastClientSnap = null;
      engine.setCustomSlots(null);
      startLocalOrHostMatch(settings, false);
    },
    onRematch() {
      if (mp.mode === 'client') {
        mp.requestRematch();
        const btn = $('btn-rematch');
        if (btn) {
          btn.disabled = true;
          btn.textContent = '✓ Revanche Pedida';
        }
        ui.setMatchEndNote('Pedido de revanche enviado ao anfitrião! Aguardando início...');
        return;
      }
      $('modal-match-end').hidden = true;
      clearAllTimers();
      ui.clearAnimations();
      ui.clearBubbles();
      if (mp.mode === 'host' || mp.mode === 'sim_room') {
        const launch = mp.hostStartMatch();
        if (launch) {
          engine.setCustomSlots(launch.slots);
          engine.startMatch(launch.settings);
          return;
        }
      }
      engine.startMatch(engine.settings);
    },
    onReturnToMpRoom() {
      if (mp.mode === 'host' || mp.mode === 'sim_room') {
        mp.hostReturnToWaitingRoom();
      }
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
    onToggleMusic() {
      const next = !Audio.isMusicEnabled();
      Audio.setMusicEnabled(next);
      engine.updateSettings({ musicEnabled: next });
      Profile.saveSettings(engine.settings);
      syncMusicIcons(next);
      showToast(next ? 'Música de boteco ligada!' : 'Música de fundo pausada.', next ? 'emerald' : 'gold', next ? '🎵' : '🔇', 1800);
    },
    onPlayCard(cardIndex, isHidden) {
      if (mp.mode === 'client') mp.sendClientAction({ kind: 'play', cardIndex, isHidden });
      else engine.playCard(getLocalSeat(), cardIndex, isHidden);
    },
    onCallTruco() {
      if (mp.mode === 'client') mp.sendClientAction({ kind: 'truco' });
      else engine.callTruco(getLocalSeat());
    },
    onBetResponse(resp) {
      if (mp.mode === 'client') mp.sendClientAction({ kind: 'bet_resp', resp });
      else engine.respondBet(getLocalSeat(), resp);
    },
    onUseFourOuro() {
      if (mp.mode === 'client') mp.sendClientAction({ kind: 'four_ouro' });
      else engine.useFourOuro(getLocalSeat());
    },
    onCutDeckDecision(choice) {
      if (mp.mode === 'client') mp.sendClientAction({ kind: 'cut_deck', choice });
      else engine.resolveCutDeck(getLocalSeat(), choice);
    },
    onSendSignal(signalId) {
      if (mp.mode === 'client') mp.sendClientAction({ kind: 'signal', signalId });
      else engine.sendSignal(getLocalSeat(), signalId);
    },
    onMao11Decision(play) {
      if (mp.mode === 'client') mp.sendClientAction({ kind: 'mao11', play });
      else engine.respondMao11(getLocalTeam(), play);
    },
    onCallEnvido(envKind) {
      if (mp.mode === 'client') mp.sendClientAction({ kind: 'envido', envKind });
      else engine.callEnvido(getLocalSeat(), envKind);
    },
    onEnvidoResponse(resp) {
      if (mp.mode === 'client') mp.sendClientAction({ kind: 'envido_resp', resp });
      else engine.respondEnvido(getLocalSeat(), resp);
    },
    onRefresh() { renderNow(); },
  });

  function syncSoundIcons(on) {
    ui.updateSoundButton(on);
    const hIcon = $('home-sound-icon');
    const hBtn = $('btn-home-sound');
    if (hIcon) hIcon.textContent = on ? '🔊' : '🔇';
    if (hBtn) hBtn.classList.toggle('muted', !on);
  }

  function syncMusicIcons(on) {
    ui.updateMusicButton(on);
    const hIcon = $('home-music-icon');
    const hBtn = $('btn-home-music');
    if (hIcon) hIcon.textContent = on ? '🎵' : '🔇';
    if (hBtn) {
      hBtn.classList.toggle('muted', !on);
      hBtn.classList.toggle('music-on', !!on);
    }
  }

  function enterTableScreen(isMultiplayer) {
    $('home-screen').hidden = true;
    $('app').hidden = false;
    $('btn-table-chat').hidden = !isMultiplayer;
    $('btn-rules').hidden = mp.mode === 'client';
  }

  function goHomeScreen() {
    clearAllTimers();
    mp.leaveRoom();
    lastClientSnap = null;
    activeSwapRequest = null;
    engine.setCustomSlots(null);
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
    Audio.setMusicEnabled(settings.musicEnabled !== false);
    syncSoundIcons(settings.soundEnabled);
    syncMusicIcons(settings.musicEnabled !== false);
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
    mp.leaveRoom();
    engine.setCustomSlots(null);
    startLocalOrHostMatch(Object.assign({}, engine.settings, { gameMode: '2v2', playerName: p.name, playerAvatar: p.avatar }), false);
  });

  $('btn-menu-solo').addEventListener('click', () => {
    if (Audio) Audio.playButton();
    const p = Profile.loadProfile();
    mp.leaveRoom();
    engine.setCustomSlots(null);
    startLocalOrHostMatch(Object.assign({}, engine.settings, { gameMode: '1v1', playerName: p.name, playerAvatar: p.avatar }), false);
  });

  $('btn-menu-settings').addEventListener('click', () => {
    if (Audio) Audio.playButton();
    ui.showLobby(engine.settings, true);
  });

  $('btn-save-settings-only').addEventListener('click', () => {
    if (Audio) Audio.playWinChime(false);
    const s = ui.readLobbySettings();
    Profile.updateIdentity(s.playerName, Profile.loadProfile().avatar);
    engine.updateSettings(s);
    Profile.saveSettings(engine.settings);
    Audio.setEnabled(s.soundEnabled);
    Audio.setMusicEnabled(s.musicEnabled !== false);
    syncSoundIcons(s.soundEnabled);
    syncMusicIcons(s.musicEnabled !== false);
    $('modal-lobby').hidden = true;
    refreshHomeHeader();
    showToast('Regras da mesa salvas!', 'gold', '⚙️');
  });

  $('btn-menu-profile').addEventListener('click', () => { if (Audio) Audio.playButton(); openProfileModal(); });
  $('btn-home-profile-chip').addEventListener('click', () => { if (Audio) Audio.playButton(); openProfileModal(); });
  $('btn-close-profile').addEventListener('click', () => { $('modal-profile').hidden = true; });

  $('btn-home-guide').addEventListener('click', () => { if (Audio) Audio.playButton(); $('modal-guide').hidden = false; });
  $('btn-close-guide').addEventListener('click', () => { $('modal-guide').hidden = true; });
  $('btn-home-sound').addEventListener('click', () => ui.cb.onToggleSound());
  if ($('btn-home-music')) $('btn-home-music').addEventListener('click', () => ui.cb.onToggleMusic());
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
    (C.PLAYER_AVATARS || ['😎', '🧌', '🤠', '🧔', '🎩', '🧉', '🍺']).forEach((av) => {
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
    const updated = Profile.updateIdentity($('prof-name-input').value, selectedProfileAvatar, $('prof-bio-input').value);
    engine.updateSettings({ playerName: updated.name, playerAvatar: updated.avatar });
    Profile.saveSettings(engine.settings);
    refreshHomeHeader();

    // Atualiza campos no modal sem recriar o DOM e dispara a animação de confirmação
    $('prof-name-input').value = updated.name;
    $('prof-bio-input').value = updated.bio || '';
    const avEl = $('prof-current-avatar');
    avEl.textContent = updated.avatar;
    avEl.classList.remove('saved-pulse');
    void avEl.offsetWidth;
    avEl.classList.add('saved-pulse');

    const saveBtn = $('btn-save-profile');
    saveBtn.classList.remove('is-saved');
    void saveBtn.offsetWidth;
    saveBtn.classList.add('is-saved');
    saveBtn.textContent = '✓ Salvo!';
    clearTimeout(saveProfileBtnTimer);
    saveProfileBtnTimer = setTimeout(() => {
      saveBtn.classList.remove('is-saved');
      saveBtn.textContent = 'Salvar Perfil';
    }, 1750);

    if (Audio) Audio.playWinChime(false);
    showToast(`Perfil de ${updated.name} salvo!`, 'emerald', '✓');
  });

  $('btn-reset-stats').addEventListener('click', () => {
    if (Audio) Audio.playButton();
    Profile.resetStats();
    refreshHomeHeader();
    openProfileModal();
    showToast('Estatísticas zeradas.', 'gold', '↻');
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
    activeSwapRequest = null;
    if ($('mp-swap-banner')) $('mp-swap-banner').hidden = true;
    $('modal-multiplayer').hidden = true;
  });

  function switchMpTab(target) {
    hideMpBanners();
    document.querySelectorAll('.mp-tab').forEach((t) => t.classList.toggle('active', t.dataset.mptab === target));
    $('mp-panel-browse').hidden = target !== 'browse';
    $('mp-panel-create').hidden = target !== 'create';
    $('mp-panel-join').hidden = target !== 'join';
    if (target === 'browse') renderPublicRooms(mp.getPublicRooms());
  }

  document.querySelectorAll('.mp-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      if (Audio) Audio.playButton();
      switchMpTab(tab.dataset.mptab);
    });
  });

  $('btn-refresh-rooms').addEventListener('click', () => {
    if (Audio) Audio.playButton();
    renderPublicRooms(mp.getPublicRooms());
  });

  function renderPublicRooms(rooms) {
    const list = $('mp-rooms-list');
    if (!rooms || !rooms.length) {
      list.innerHTML = `
        <div class="mp-empty-state">
          <div class="mp-empty-icon">🃏</div>
          <strong>Nenhuma sala aberta no momento</strong>
          <p>Crie sua própria mesa pública ou com senha e envie o código para seus amigos, ou entre direto usando um código P2P.</p>
          <div class="mp-empty-actions">
            <button type="button" class="btn-mini-gold" id="btn-empty-create-room">✨ Criar Sala Agora</button>
            <button type="button" class="btn-mini" id="btn-empty-join-code">🔑 Entrar por Código</button>
          </div>
        </div>
      `;
      const btnCreate = $('btn-empty-create-room');
      const btnJoin = $('btn-empty-join-code');
      if (btnCreate) btnCreate.addEventListener('click', () => { if (Audio) Audio.playButton(); switchMpTab('create'); });
      if (btnJoin) btnJoin.addEventListener('click', () => { if (Audio) Audio.playButton(); switchMpTab('join'); });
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
          <div class="mp-room-avatar">${r.hostAvatar || '🧌'}</div>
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

  // Controles de Regras Rápidas da Sala (Host)
  document.querySelectorAll('.mp-pill-group').forEach((grp) => {
    grp.addEventListener('click', (e) => {
      const btn = e.target.closest('.mp-pill-btn');
      if (!btn || !mp.room) return;
      if (mp.mode !== 'host' && mp.mode !== 'sim_room') return;
      if (Audio) Audio.playButton();
      const rule = grp.dataset.mprule;
      const val = btn.dataset.value;
      const patch = {};
      if (rule === 'targetScore') patch.targetScore = parseInt(val, 10);
      else if (rule === 'manilhaMode') patch.manilhaMode = val;
      else if (rule === 'enableFourOuro') patch.enableFourOuro = val === 'true';
      else if (rule === 'difficulty') patch.difficulty = val;
      mp.updateRoomSettings(patch);
    });
  });

  const btnSwapAccept = $('btn-swap-accept');
  const btnSwapDecline = $('btn-swap-decline');
  if (btnSwapAccept) {
    btnSwapAccept.addEventListener('click', () => {
      if (activeSwapRequest) {
        if (Audio) Audio.playButton();
        mp.respondSwapRequest(activeSwapRequest.id, true);
        activeSwapRequest = null;
        $('mp-swap-banner').hidden = true;
      }
    });
  }
  if (btnSwapDecline) {
    btnSwapDecline.addEventListener('click', () => {
      if (activeSwapRequest) {
        if (Audio) Audio.playButton();
        mp.respondSwapRequest(activeSwapRequest.id, false);
        activeSwapRequest = null;
        $('mp-swap-banner').hidden = true;
      }
    });
  }

  const btnMpReady = $('btn-mp-ready');
  if (btnMpReady) {
    btnMpReady.addEventListener('click', () => {
      if (Audio) Audio.playButton();
      mp.toggleReady();
    });
  }

  function syncMpQuickRulesUI(room) {
    const s = room.settings || C.DEFAULT_SETTINGS;
    const hostPanel = $('mp-quick-rules-host');
    const clientPanel = $('mp-quick-rules-client');
    if (hostPanel) hostPanel.hidden = !room.isHost;
    if (clientPanel) clientPanel.hidden = !!room.isHost;

    if (room.isHost) {
      const setPill = (rule, val) => {
        const g = document.querySelector(`.mp-pill-group[data-mprule="${rule}"]`);
        if (!g) return;
        g.querySelectorAll('.mp-pill-btn').forEach((b) => b.classList.toggle('active', b.dataset.value === String(val)));
      };
      setPill('targetScore', s.targetScore || 12);
      setPill('manilhaMode', s.manilhaMode || 'catarinense');
      setPill('enableFourOuro', s.enableFourOuro !== false);
      setPill('difficulty', s.difficulty || 'medium');
      const wrap4 = $('mp-rule-4ouro-wrap');
      if (wrap4) wrap4.hidden = s.manilhaMode !== 'catarinense';
    } else if ($('mp-rules-pills')) {
      const diffLbl = s.difficulty === 'easy' ? 'Fácil' : s.difficulty === 'hard' ? 'Difícil' : 'Médio';
      const manilhaLbl = s.manilhaMode === 'gauderio' ? 'Gaudério (Fixas)' : 'Vira (SC)';
      const pills = [
        `🎯 ${s.targetScore || 12} tentos`,
        `🃏 ${manilhaLbl}`,
      ];
      if (s.manilhaMode !== 'gauderio') {
        pills.push(`🪙 4 de Ouro ${s.enableFourOuro !== false ? 'ON' : 'OFF'}`);
      }
      pills.push(`🤖 Bots: ${diffLbl}`);
      $('mp-rules-pills').innerHTML = pills.map((txt) => `<span class="mp-rule-pill-tag">${txt}</span>`).join('');
    }
  }

  function openMpWaitingRoom(room) {
    $('mp-browser-view').hidden = true;
    $('mp-waiting-view').hidden = false;
    $('mp-wait-name').textContent = room.name;
    $('mp-wait-lock').hidden = !room.hasPassword;
    $('mp-wait-net').textContent = room.netStatus || 'Online';
    $('mp-wait-code').textContent = room.code;

    syncMpQuickRulesUI(room);

    const seatsGrid = $('mp-seats-grid');
    seatsGrid.innerHTML = '';

    const is1v1 = room.gameMode === '1v1' || room.maxPlayers === 2;
    const teamConfigs = [
      { team: 0, title: is1v1 ? '🔵 Time A' : '🔵 Time A — Dupla Azul' },
      { team: 1, title: is1v1 ? '🔴 Time B' : '🔴 Time B — Dupla Vermelha' },
    ];

    teamConfigs.forEach((tc) => {
      const col = document.createElement('div');
      col.className = `mp-team-col team-col-${tc.team}`;

      const teamSeats = room.seats.filter((s) => s.team === tc.team);
      const myTeamMark = teamSeats.some((s) => s.seat === room.mySeat) ? 'SEU TIME' : '';
      const head = document.createElement('div');
      head.className = 'mp-team-head';
      head.innerHTML = `<span>${tc.title}</span><span>${myTeamMark}</span>`;
      col.appendChild(head);

      teamSeats.forEach((s) => {
        const isMe = s.seat === room.mySeat;
        const card = document.createElement('div');
        card.className = `mp-seat-card team-${s.team}${isMe ? ' is-me' : ''}`;

        const badges = [];
        if (s.isHost && !room.isSimulated) badges.push('<span class="mp-mini-badge host">👑 Host</span>');
        if (s.isBot) badges.push('<span class="mp-mini-badge bot">🤖 Bot 2026</span>');
        else if (!s.isHost) {
          badges.push(s.ready
            ? '<span class="mp-mini-badge ready">✓ Pronto</span>'
            : '<span class="mp-mini-badge wait">⏳ Aguardando</span>');
        }

        const seatSub = s.isBot
          ? `Cadeira ${s.seat + 1} • Vaga aberta (Bot assume)`
          : `Cadeira ${s.seat + 1}${isMe ? ' • Você está aqui' : ' • Jogador conectado'}`;

        card.innerHTML = `
          <div class="mp-seat-top">
            <div class="mp-seat-left">
              <div class="mp-seat-av">${s.avatar}</div>
              <div class="mp-seat-info">
                <div class="mp-seat-name-row">
                  <strong>${s.name}${isMe ? ' (Você)' : ''}</strong>
                  ${badges.join('')}
                </div>
                <small>${seatSub}</small>
              </div>
            </div>
          </div>
        `;

        const actionsEl = document.createElement('div');
        actionsEl.className = 'mp-seat-actions';

        if (!isMe && s.isBot) {
          const btnSit = document.createElement('button');
          btnSit.type = 'button';
          btnSit.className = 'mp-seat-btn sit';
          btnSit.textContent = '🪑 Sentar aqui';
          btnSit.addEventListener('click', () => {
            if (Audio) Audio.playButton();
            mp.requestMoveToSeat(s.seat);
          });
          actionsEl.appendChild(btnSit);
        }

        if (room.isHost && s.isBot) {
          const btnReroll = document.createElement('button');
          btnReroll.type = 'button';
          btnReroll.className = 'mp-seat-btn';
          btnReroll.textContent = '🎲 Trocar Bot';
          btnReroll.title = 'Sortear outro Bot Meme 2026';
          btnReroll.addEventListener('click', () => {
            if (Audio) Audio.playButton();
            mp.hostRerollBot(s.seat);
          });
          actionsEl.appendChild(btnReroll);
        }

        if (!isMe && !s.isBot) {
          const btnSwap = document.createElement('button');
          btnSwap.type = 'button';
          btnSwap.className = 'mp-seat-btn';
          btnSwap.textContent = room.isHost ? '⇄ Trocar comigo' : '⇄ Pedir troca';
          btnSwap.addEventListener('click', () => {
            if (Audio) Audio.playButton();
            mp.requestSwapWithSeat(s.seat);
          });
          actionsEl.appendChild(btnSwap);

          if (room.isHost) {
            const btnMove = document.createElement('button');
            btnMove.type = 'button';
            btnMove.className = 'mp-seat-btn';
            btnMove.textContent = '↔ Mudar Time';
            btnMove.addEventListener('click', () => {
              if (Audio) Audio.playButton();
              mp.hostMovePlayerToOtherTeam(s.seat);
            });
            actionsEl.appendChild(btnMove);

            const btnKick = document.createElement('button');
            btnKick.type = 'button';
            btnKick.className = 'mp-seat-btn kick';
            btnKick.textContent = '✕ Expulsar';
            btnKick.addEventListener('click', () => {
              if (Audio) Audio.playButton();
              mp.hostKickSeat(s.seat);
            });
            actionsEl.appendChild(btnKick);
          }
        }

        if (actionsEl.children.length > 0) card.appendChild(actionsEl);
        col.appendChild(card);
      });

      seatsGrid.appendChild(col);
    });

    // Footer: Ready / Start
    const humans = room.seats.filter((s) => !s.isBot);
    const readyCount = humans.filter((s) => s.ready).length;
    const readyHint = $('mp-ready-hint');
    const readyBtn = $('btn-mp-ready');
    const startBtn = $('btn-mp-start-match');

    if (room.isHost) {
      if (readyBtn) readyBtn.hidden = true;
      startBtn.hidden = false;
      if (humans.length > 1) {
        if (readyHint) {
          readyHint.hidden = false;
          readyHint.textContent = `${readyCount}/${humans.length} prontos`;
        }
        startBtn.textContent = readyCount < humans.length ? 'Iniciar Mesmo Assim' : 'Iniciar Partida da Sala';
      } else {
        if (readyHint) readyHint.hidden = true;
        startBtn.textContent = 'Iniciar Partida da Sala';
      }
    } else {
      startBtn.hidden = true;
      const mySeatObj = room.seats[room.mySeat];
      const amReady = !!(mySeatObj && mySeatObj.ready);
      if (readyBtn) {
        readyBtn.hidden = false;
        readyBtn.classList.toggle('is-ready', amReady);
        readyBtn.textContent = amReady ? '✓ Pronto! (Cancelar)' : '✅ Ficar Pronto';
      }
      if (readyHint) {
        readyHint.hidden = false;
        readyHint.textContent = `${readyCount}/${humans.length} prontos • Aguardando Host`;
      }
    }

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
      $('btn-copy-room-code').textContent = '✓ Copiado!';
      showToast(`Código ${mp.room.code} copiado!`, 'gold', '📋');
      setTimeout(() => { $('btn-copy-room-code').textContent = 'Copiar'; }, 1500);
    }
  });

  $('btn-leave-room').addEventListener('click', () => {
    mp.leaveRoom();
    activeSwapRequest = null;
    if ($('mp-swap-banner')) $('mp-swap-banner').hidden = true;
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
    engine.quedas = [0, 0];
    engine.setCustomSlots(launch.slots);
    startLocalOrHostMatch(launch.settings, true);
  });

  // ---- Render & Motor de Eventos da Mesa ----
  function renderNow(opts) {
    if (mp.mode === 'client') {
      if (lastClientSnap) ui.render(lastClientSnap.state, lastClientSnap.settings, lastClientSnap.quedas, lastClientSnap.actions, opts);
      return;
    }
    const view = getView();
    const acts = engine.getAvailableActions(getLocalSeat());
    ui.render(view.state, engine.settings, view.quedas, acts, opts);
  }

  function handleEngineEvent(type, payload, state) {
    const token = engine.sessionToken;
    const m = speedMult();
    const mySeat = getLocalSeat();
    const myTeam = getLocalTeam();

    if (mp.mode === 'host') {
      mp.broadcastGameSnapshot(engine, type, payload);
    }

    if (type === 'match_start') {
      ui.resetTrickMatClasses();
      ui.clearAnimations();
      ui.clearBubbles();
      return;
    }

    if (type === 'player_replaced_by_bot') {
      renderNow();
      if (payload && payload.botProfile) {
        const pos = getPosForSeat(payload.seat);
        if (pos) ui.showBubble(pos, `${payload.botProfile.avatar} Assumi a cadeira!`, false, Math.round(2500 * m));
        ui.showCallout('BOT ASSUMIU!', `${payload.oldName} saiu • ${payload.botProfile.name} entrou`, 'info', Math.round(2200 * m));
      }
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
      const cutterPos = getPosForSeat(payload.cutterSeat);
      const partnerPos = getPosForSeat(payload.partnerSeat);
      Audio.playFlip();

      if (payload.action === 'pass' && cutter && partnerPos) {
        if (!cutter.isHuman && cutterPos) ui.showBubble(cutterPos, C.pickQuip('cutPass', cutter.botProfileId), false, Math.round(2400 * m));
        const deckRect = ui.getCenterRect($('deck-stack'));
        const partnerRect = ui.getCenterRect($(`badge-${partnerPos}`));
        ui.spawnFlyingCard({
          fromRect: deckRect,
          toRect: partnerRect,
          card: cutterPos === 'south' ? payload.card : null,
          startFaceDown: cutterPos !== 'south',
          duration: Math.round(520 * m),
          arcHeight: 42,
          fadeOut: true,
        });
      } else if (payload.action === 'keep' && cutter && !cutter.isHuman && cutterPos) {
        ui.showBubble(cutterPos, C.pickQuip('cutKeep', cutter.botProfileId), false, Math.round(2200 * m));
      } else if (cutter && !cutter.isHuman && cutterPos) {
        ui.showBubble(cutterPos, C.pickQuip('cutSkip', cutter.botProfileId), false, Math.round(1800 * m));
      }
      return;
    }

    if (type === 'signal_sent') {
      const pos = getPosForSeat(payload.seat);
      if (pos && payload.signal) {
        Audio.playButton();
        const br = ui.getCenterRect($(`badge-${pos}`));
        ui.spawnRing(br.cx, br.cy, 'gold');
        ui.showBubble(pos, payload.signal.gesture, false, Math.round(3000 * m), 'signal-bubble');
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
        const viewState = getView().state;
        ui.animateDealSequence(viewState, m, () => {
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
                const partnerBot = state.players.find((pl) => pl.team === myTeam && !pl.isHuman && pl.seat !== mySeat);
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
              const isMyTeam11 = payload.mao11Team === myTeam;
              ui.flashFelt('win');
              ui.showCallout('MÃO DE 11!', isMyTeam11 ? 'SUA DUPLA DECIDE' : 'ADVERSÁRIOS DECIDEM', 'info', Math.round(1700 * m));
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
      const pos = getPosForSeat(payload.seat);
      Audio.playFourOuro();
      if (p && !p.isHuman && pos) ui.showBubble(pos, C.pickQuip('fourOuro', p.botProfileId), true, Math.round(2600 * m));
      renderNow();
      if (pos) ui.animateFourOuroSwap(payload, pos, m);
      const subTxt = payload.mode === 'direct'
        ? `${p.name} trocou direto • Manilha: ${payload.manilhaLabel}`
        : `${p.name} descartou o 4♦, comprou carta e mudou a manilha p/ ${payload.manilhaLabel}`;
      ui.showCallout('4 DE OURO!', subTxt, 'gold', Math.round(2350 * m));
      if (p && !p.isHuman) scheduleBotTurn(Math.round(2200 * m), token);
      return;
    }

    if (type === 'card_played') {
      const p = state.players[payload.seat];
      const pos = getPosForSeat(payload.seat);
      const srcRect = payload.seat === mySeat ? ui.lastHumanCardRect : null;
      if (payload.seat === mySeat) ui.lastHumanCardRect = null;
      const isFromFerro = !!(state.hand && state.hand.isMaoDeFerro);
      renderNow();
      if (payload.isHidden && p && !p.isHuman && pos) ui.showBubble(pos, C.pickQuip('hide', p.botProfileId), false, Math.round(1800 * m));
      if (pos) {
        ui.animatePlayCard(pos, payload.card, payload.isHidden, payload.isManilha, isFromFerro, srcRect, m, () => {
          if (token !== engine.sessionToken) return;
          if (payload.isHidden) Audio.playFlip();
          else Audio.playCardSlap(payload.isManilha || payload.strength >= 8);
        });
      }
      return;
    }

    if (type === 'bet_called') {
      const p = state.players[payload.seat];
      const pos = getPosForSeat(payload.seat);
      const br = ui.getCenterRect($(`badge-${pos}`));
      Audio.playTrucoShout(payload.proposedStake);
      ui.shakeTable(true);
      ui.flashFelt('truco');
      ui.spawnRing(br.cx, br.cy, 'crimson');
      ui.spawnSparks(br.cx, br.cy, 16, ['#fef08a', '#fb7185', '#f59e0b']);
      const qCat = payload.proposedStake === 12 ? 'doze' : payload.proposedStake === 9 ? 'nove' : payload.proposedStake === 6 ? 'seis' : 'truco';
      if (pos) ui.showBubble(pos, C.pickQuip(qCat, p && p.botProfileId), true, Math.round(2500 * m));
      ui.showCallout(payload.callLabel, `${p.name} • Valendo ${payload.proposedStake}`, '', Math.round(1700 * m));
      renderNow();
      scheduleBotTurn(Math.round(1350 * m), token);
      return;
    }

    if (type === 'bet_accepted') {
      const p = state.players[payload.seat];
      const pos = getPosForSeat(payload.seat);
      Audio.playWinChime(false);
      ui.flashFelt('gold');
      if (pos) ui.showBubble(pos, C.pickQuip('accept', p && p.botProfileId), false, Math.round(2100 * m));
      ui.showCallout('ACEITOU!', `Mão agora vale ${payload.stake} tentos`, 'gold', Math.round(1250 * m));
      renderNow();
      return;
    }

    if (type === 'bet_folded') {
      const p = state.players[payload.seat];
      const pos = getPosForSeat(payload.seat);
      const isUs = payload.winnerTeam === myTeam;
      if (pos) ui.showBubble(pos, C.pickQuip('fold', p && p.botProfileId), false, Math.round(2100 * m));
      if (isUs) { Audio.playWinChime(false); ui.flashFelt('win'); }
      else Audio.playLoseTone();
      ui.showCallout(isUs ? 'CORRERAM!' : 'CORREMOS!', `${isUs ? 'Nós' : 'Eles'} +${payload.points} tento(s)`, isUs ? 'gold' : 'lose', Math.round(1850 * m));
      renderNow();
      return;
    }

    if (type === 'mao11_result') {
      const deciderIsUs = payload.team === myTeam;
      ui.showCallout(
        payload.play ? 'VAMOS JOGAR!' : (deciderIsUs ? 'CORREMOS!' : 'CORRERAM!'),
        payload.play ? 'Mão de 11 valendo 3 tentos' : `${deciderIsUs ? 'Eles' : 'Nós'} ganham 1 tento`,
        payload.play ? 'gold' : 'lose',
        Math.round(1750 * m)
      );
      renderNow();
      return;
    }

    if (type === 'flor_awarded') {
      const p = state.players[payload.seat];
      const pos = getPosForSeat(payload.seat);
      Audio.playFourOuro();
      ui.flashFelt('gold');
      if (pos) ui.showBubble(pos, C.pickQuip('flor', p && p.botProfileId), true, Math.round(2500 * m));
      ui.showCallout('FLOR!', `${p.name} (${payload.florScore} pts) • +3 tentos`, 'gold', Math.round(2000 * m));
      renderNow();
      return;
    }

    if (type === 'envido_called') {
      const p = state.players[payload.callerSeat];
      const pos = getPosForSeat(payload.callerSeat);
      Audio.playTrucoShout(3);
      ui.flashFelt('gold');
      if (pos) ui.showBubble(pos, payload.label, true, Math.round(2400 * m));
      ui.showCallout(payload.label, p.name, 'info', Math.round(1600 * m));
      renderNow();
      scheduleBotTurn(Math.round(1350 * m), token);
      return;
    }

    if (type === 'envido_resolved') {
      const wonUs = payload.won === myTeam;
      if (wonUs) { Audio.playWinChime(false); ui.flashFelt('win'); }
      else Audio.playLoseTone();
      const mySc = payload.scores ? payload.scores[myTeam] : 0;
      const oppSc = payload.scores ? payload.scores[1 - myTeam] : 0;
      const sub = payload.reason === 'compare' && payload.scores
        ? `Nós ${mySc} × ${oppSc} Eles • +${payload.points} tentos`
        : `${wonUs ? 'Nós' : 'Eles'} +${payload.points} tento(s)`;
      ui.showCallout(`${payload.label.toUpperCase()}!`, sub, wonUs ? 'gold' : 'lose', Math.round(2100 * m));
      renderNow();
      return;
    }

    if (type === 'trick_ended') {
      const winnerPlayer = payload.winnerSeat !== null ? state.players[payload.winnerSeat] : null;
      const winnerPos = payload.winnerSeat !== null ? getPosForSeat(payload.winnerSeat) : null;
      schedule(Math.round(480 * m), () => {
        renderNow();
        if (payload.winner === 'tie') {
          Audio.playTie();
          ui.flashFelt('tie');
          ui.showCallout('EMPACHOU!', `Empate (${payload.reasonDetail || 'mesma força'})`, 'info', Math.round(1450 * m));
          const bots = state.players.filter((pl) => !pl.isHuman);
          if (bots.length > 0 && Math.random() < 0.7) {
            const speaker = bots[Math.floor(Math.random() * bots.length)];
            const spPos = getPosForSeat(speaker.seat);
            if (spPos) ui.showBubble(spPos, C.pickQuip('tie', speaker.botProfileId), false, Math.round(1900 * m));
          }
        } else {
          const isUs = payload.winner === myTeam;
          if (isUs) ui.flashFelt('win');
          const winSlot = winnerPos ? $(`trick-slot-${winnerPos}`) : null;
          if (winSlot) {
            const wr = ui.getCenterRect(winSlot);
            ui.spawnRing(wr.cx, wr.cy, 'gold');
            ui.spawnSparks(wr.cx, wr.cy, 12, ['#fef08a', '#f59e0b', '#ffffff']);
          }
          if (payload.roundIndex === 0 && winnerPlayer && !winnerPlayer.isHuman && winnerPos) {
            ui.showBubble(winnerPos, C.pickQuip('winTrick1', winnerPlayer.botProfileId), false, Math.round(1900 * m));
          }
          ui.showCallout(isUs ? 'VAZA NOSSA!' : 'VAZA DELES', `${winnerPlayer ? winnerPlayer.name : ''} • ${payload.reasonDetail || ''}`, isUs ? 'gold' : 'info', Math.round(1450 * m));
        }
      }, token);

      schedule(Math.round(2050 * m), () => {
        const viewPlayers = getView().state.players;
        ui.animateCollectTrick(payload.trickCards, viewPlayers, winnerPos, m, () => {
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
        const isUs = payload.winnerTeam === myTeam;
        if (isUs) {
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
        ui.showCallout('EMPACHOU NAS 3!', 'Empate triplo — ninguém pontuou', 'info', Math.round(1950 * m));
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
      const view = getView();
      const won = payload.winnerTeam === myTeam;
      const myStats = engine.getTeamStats(myTeam);
      Profile.recordMatchResult({
        won,
        scores: view.state.scores,
        stats: myStats,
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
      const isMp = mp.mode !== 'offline';
      schedule(Math.round(1150 * m), () => {
        ui.showMatchEnd(
          {
            winnerTeam: won ? 0 : 1,
            scores: view.state.scores,
            quedas: view.quedas,
            stats: myStats,
          },
          engine.settings,
          { isMultiplayer: isMp, isHost: true }
        );
      }, token);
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
      const pos = getPosForSeat(decider.seat);
      if (pos) ui.showBubble(pos, C.pickQuip(play ? 'mao11Play' : 'mao11Fold', decider.botProfileId), false, Math.round(2200 * m));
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

  // Atalhos de teclado: 1-3 jogar carta, T truco, S abrir sinais, H esconder carta, 4 trocar 4 de Ouro, Esc fechar gavetas
  // Funciona em Offline, Host em qualquer cadeira e Cliente Multiplayer!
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

    const isClient = mp.mode === 'client';
    const acts = isClient ? (lastClientSnap && lastClientSnap.actions) : engine.getAvailableActions(getLocalSeat());
    if (!acts) return;

    const key = e.key.toLowerCase();
    if (e.key === '1' || e.key === '2' || e.key === '3') {
      if (acts.canPlayCard) {
        const idx = parseInt(e.key, 10) - 1;
        const handEl = $('hand-south');
        const slots = handEl ? handEl.querySelectorAll('.card-slot') : [];
        if (idx < slots.length) {
          ui.lastHumanCardRect = ui.getCenterRect(slots[idx]);
          const hide = ui.hideMode && acts.canHideCard;
          ui.hideMode = false;
          ui.cb.onPlayCard(idx, hide);
        }
      }
    } else if (key === 't' && acts.canCallTruco) {
      Audio.playButton();
      ui.cb.onCallTruco();
    } else if (key === 's' && acts.canSendSignal) {
      Audio.playButton();
      const pop = $('signals-popover');
      if (pop) pop.hidden = !pop.hidden;
    } else if (key === 'h' && acts.canHideCard) {
      Audio.playButton();
      ui.hideMode = !ui.hideMode;
      renderNow();
    } else if (e.key === '4' && acts.canUseFourOuro) {
      Audio.playButton();
      ui.cb.onUseFourOuro();
    }
  });

  // ---- Background Animado da Home Screen (Cartas Espanholas + Naipes + Poeira Dourada) ----
  function initHomeBackgroundAnimation() {
    const container = $('home-bg-anim');
    const SVG = Truco.CardsSVG;
    if (!container || !SVG) return;
    container.innerHTML = '';

    // Cartas distribuídas principalmente nas laterais com camadas de profundidade (parallax)
    const floatingCards = [
      { card: { rank: 4, suit: 'ouros' }, x: 6, w: 78, dur: 25, delay: -4, r0: -18, r1: 16, dx: 24, layer: 'layer-near', hero4: true },
      { card: { rank: 1, suit: 'espadas' }, x: 88, w: 80, dur: 28, delay: -12, r0: 14, r1: -20, dx: -26, layer: 'layer-near' },
      { card: { rank: 1, suit: 'bastos' }, x: 15, w: 68, dur: 31, delay: -19, r0: -10, r1: 24, dx: 18, layer: 'layer-mid' },
      { card: { rank: 7, suit: 'ouros' }, x: 80, w: 70, dur: 27, delay: -2, r0: 18, r1: -14, dx: -20, layer: 'layer-mid' },
      { card: null, faceDown: true, x: 3, w: 62, dur: 34, delay: -26, r0: -22, r1: 12, dx: 30, layer: 'layer-far' },
      { card: { rank: 12, suit: 'ouros' }, x: 92, w: 66, dur: 32, delay: -21, r0: 12, r1: -24, dx: -22, layer: 'layer-mid' },
      { card: { rank: 3, suit: 'copas' }, x: 22, w: 58, dur: 36, delay: -9, r0: -15, r1: 19, dx: 14, layer: 'layer-far' },
      { card: { rank: 11, suit: 'espadas' }, x: 74, w: 60, dur: 35, delay: -16, r0: 16, r1: -18, dx: -16, layer: 'layer-far' },
      { card: null, faceDown: true, x: 84, w: 62, dur: 29, delay: -7, r0: -12, r1: 20, dx: -24, layer: 'layer-mid' },
      { card: { rank: 7, suit: 'espadas' }, x: 10, w: 64, dur: 30, delay: -15, r0: 10, r1: -16, dx: 22, layer: 'layer-mid' },
      { card: { rank: 10, suit: 'copas' }, x: 36, w: 54, dur: 40, delay: -24, r0: -8, r1: 14, dx: 12, layer: 'layer-far' },
      { card: { rank: 2, suit: 'bastos' }, x: 62, w: 54, dur: 39, delay: -11, r0: 12, r1: -10, dx: -14, layer: 'layer-far' },
    ];

    floatingCards.forEach((cfg, i) => {
      const wrap = document.createElement('div');
      wrap.className = `bg-float-card ${cfg.layer}${cfg.hero4 ? ' is-hero-4ouro' : ''}`;
      wrap.style.setProperty('--x', `${cfg.x}%`);
      wrap.style.setProperty('--w', `${cfg.w}px`);
      wrap.style.setProperty('--dur', `${cfg.dur}s`);
      wrap.style.setProperty('--delay', `${cfg.delay}s`);
      wrap.style.setProperty('--r0', `${cfg.r0}deg`);
      wrap.style.setProperty('--r1', `${cfg.r1}deg`);
      wrap.style.setProperty('--drift-x', `${cfg.dx}px`);
      wrap.style.setProperty('--sway-dur', `${6 + (i % 4) * 1.4}s`);

      const inner = document.createElement('div');
      inner.className = 'bg-card-inner';
      inner.appendChild(
        SVG.createCardElement(cfg.faceDown ? null : cfg.card, {
          faceDown: !!cfg.faceDown,
          size: 'sm',
          isManilha: !!cfg.hero4,
        })
      );
      wrap.appendChild(inner);
      container.appendChild(wrap);
    });

    // Naipes flutuantes sutis (Ouros, Copas, Espadas, Bastos, Estrela)
    const suits = [
      { sym: '♦', col: 'rgba(251, 191, 36, 0.42)', x: 8, sz: 22, dur: 20, delay: -3 },
      { sym: '♠', col: 'rgba(148, 197, 255, 0.3)', x: 18, sz: 19, dur: 24, delay: -11 },
      { sym: '♥', col: 'rgba(251, 113, 133, 0.35)', x: 29, sz: 17, dur: 22, delay: -7 },
      { sym: '♣', col: 'rgba(110, 231, 183, 0.34)', x: 71, sz: 20, dur: 23, delay: -14 },
      { sym: '♦', col: 'rgba(251, 191, 36, 0.44)', x: 83, sz: 24, dur: 19, delay: -5 },
      { sym: '✦', col: 'rgba(254, 240, 138, 0.42)', x: 93, sz: 18, dur: 21, delay: -16 },
      { sym: '♥', col: 'rgba(251, 113, 133, 0.32)', x: 46, sz: 15, dur: 27, delay: -18 },
      { sym: '♣', col: 'rgba(110, 231, 183, 0.3)', x: 56, sz: 16, dur: 25, delay: -9 },
    ];

    suits.forEach((s) => {
      const el = document.createElement('span');
      el.className = 'bg-float-suit';
      el.textContent = s.sym;
      el.style.setProperty('--x', `${s.x}%`);
      el.style.setProperty('--sz', `${s.sz}px`);
      el.style.setProperty('--col', s.col);
      el.style.setProperty('--dur', `${s.dur}s`);
      el.style.setProperty('--delay', `${s.delay}s`);
      el.style.setProperty('--drift-x', `${(s.x > 50 ? -1 : 1) * 18}px`);
      el.style.setProperty('--r1', `${(s.x > 50 ? -1 : 1) * 55}deg`);
      container.appendChild(el);
    });

    // Poeira dourada brilhando na luz da mesa
    for (let i = 0; i < 14; i++) {
      const mote = document.createElement('span');
      mote.className = 'bg-gold-mote';
      mote.style.setProperty('--x', `${6 + ((i * 7.1) % 88)}%`);
      mote.style.setProperty('--y', `${12 + ((i * 19.3) % 78)}%`);
      mote.style.setProperty('--sz', `${3 + (i % 3)}px`);
      mote.style.setProperty('--dur', `${4.5 + (i % 4) * 1.4}s`);
      mote.style.setProperty('--delay', `${-(i * 0.9)}s`);
      container.appendChild(mote);
    }
  }

  // Inicia música automaticamente no primeiro clique/toque/tecla do usuário (política de autoplay dos navegadores)
  function unlockAudioOnFirstGesture() {
    if (Audio.isMusicEnabled()) Audio.startMusic();
    document.removeEventListener('pointerdown', unlockAudioOnFirstGesture);
    document.removeEventListener('keydown', unlockAudioOnFirstGesture);
  }
  document.addEventListener('pointerdown', unlockAudioOnFirstGesture, { passive: true });
  document.addEventListener('keydown', unlockAudioOnFirstGesture, { passive: true });

  window.addEventListener('beforeunload', () => {
    if (mp.mode !== 'offline') mp.leaveRoom();
  });

  initHomeBackgroundAnimation();
  syncSoundIcons(engine.settings.soundEnabled);
  syncMusicIcons(engine.settings.musicEnabled !== false);
  refreshHomeHeader();
  renderNow();
})();
