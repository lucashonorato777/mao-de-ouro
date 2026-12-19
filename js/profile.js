(function (root) {
    const Truco = (root.Truco = root.Truco || {});
    const STORAGE_KEY_PROFILE = 'mao_de_ouro_profile_v1';
    const STORAGE_KEY_SETTINGS = 'mao_de_ouro_settings_v1';

    const DEFAULT_PROFILE = {
        name: 'Você',
        avatar: '😎',
        bio: 'Truqueiro de Santa Catarina',
        matchesPlayed: 0,
        matchesWon: 0,
        matchesLost: 0,
        soloWins: 0,
        duplaWins: 0,
        onlineMatches: 0,
        onlineWins: 0,
        handsPlayed: 0,
        handsWon: 0,
        trucosWon: 0,
        fourOuroUsed: 0,
        winStreak: 0,
        bestStreak: 0,
        xp: 0,
        recentHistory: [],
    };

    function loadProfile() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY_PROFILE);
            return raw ? Object.assign({}, DEFAULT_PROFILE, JSON.parse(raw)) : Object.assign({}, DEFAULT_PROFILE);
        } catch (_) {
            return Object.assign({}, DEFAULT_PROFILE);
        }
    }

    function saveProfile(profile) {
        try { localStorage.setItem(STORAGE_KEY_PROFILE, JSON.stringify(profile)); } catch (_) { }
        return profile;
    }

    function updateIdentity(name, avatar, bio) {
        const p = loadProfile();
        if (name && name.trim()) p.name = name.trim().slice(0, 16);
        if (avatar) p.avatar = avatar;
        if (typeof bio === 'string') p.bio = bio.trim().slice(0, 42);
        return saveProfile(p);
    }

    function recordMatchResult({ won, scores, stats, gameMode, isOnline }) {
        const p = loadProfile();
        p.matchesPlayed += 1;
        if (won) {
            p.matchesWon += 1;
            p.winStreak += 1;
            if (p.winStreak > p.bestStreak) p.bestStreak = p.winStreak;
            if (gameMode === '1v1') p.soloWins += 1;
            else p.duplaWins += 1;
            if (isOnline) p.onlineWins += 1;
            p.xp += 120 + (stats.trucosWonUs || 0) * 15 + (stats.fourOuroUsed || 0) * 20;
        } else {
            p.matchesLost += 1;
            p.winStreak = 0;
            p.xp += 35 + (stats.handsWonUs || 0) * 5;
        }
        if (isOnline) p.onlineMatches += 1;
        p.handsPlayed += stats.handsPlayed || 0;
        p.handsWon += stats.handsWonUs || 0;
        p.trucosWon += stats.trucosWonUs || 0;
        p.fourOuroUsed += stats.fourOuroUsed || 0;

        p.recentHistory.unshift({
            date: new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }),
            mode: isOnline ? `Online ${gameMode.toUpperCase()}` : `${gameMode === '1v1' ? 'Solo 1v1' : 'Dupla 2v2'}`,
            scoreUs: scores[0],
            scoreThem: scores[1],
            won: !!won,
        });
        if (p.recentHistory.length > 12) p.recentHistory.pop();
        return saveProfile(p);
    }

    function resetStats() {
        const curr = loadProfile();
        return saveProfile(Object.assign({}, DEFAULT_PROFILE, { name: curr.name, avatar: curr.avatar, bio: curr.bio }));
    }

    function getLevelInfo(xp) {
        const level = Math.floor(Math.sqrt((xp || 0) / 80)) + 1;
        const prevXp = Math.pow(level - 1, 2) * 80;
        const nextXp = Math.pow(level, 2) * 80;
        const progress = nextXp > prevXp ? Math.min(100, Math.round(((xp - prevXp) / (nextXp - prevXp)) * 100)) : 0;
        return { level, xp: xp || 0, nextXp, progress };
    }

    function getAchievements(p) {
        return [
            { id: 'first_win', icon: '🏆', name: 'Primeira Queda', desc: 'Vença sua primeira partida', unlocked: p.matchesWon >= 1 },
            { id: 'four_ouro', icon: '🪙', name: 'Dono do 4 de Ouro', desc: 'Troque o coringa 3 vezes', unlocked: p.fourOuroUsed >= 3 },
            { id: 'truco_king', icon: '🔥', name: 'Garganta de Ouro', desc: 'Vença 10 mãos trucadas', unlocked: p.trucosWon >= 10 },
            { id: 'streak_3', icon: '⚡', name: 'Embalado na Mesa', desc: 'Alcance 3 vitórias seguidas', unlocked: p.bestStreak >= 3 },
            { id: 'online_play', icon: '🌐', name: 'Roda Online', desc: 'Jogue uma sala Multiplayer', unlocked: p.onlineMatches >= 1 },
            { id: 'veteran', icon: '👑', name: 'Mestre Catarinense', desc: 'Acumule 15 vitórias no total', unlocked: p.matchesWon >= 15 },
        ];
    }

    function loadSavedSettings() {
        try { const r = localStorage.getItem(STORAGE_KEY_SETTINGS); return r ? JSON.parse(r) : null; } catch (_) { return null; }
    }

    function saveSettings(settings) {
        try { localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(settings)); } catch (_) { }
    }

    Truco.Profile = {
        loadProfile, saveProfile, updateIdentity, recordMatchResult,
        resetStats, getLevelInfo, getAchievements, loadSavedSettings, saveSettings,
    };
})(window);