(() => {
  'use strict';

  const WS_KEY = 'nd_ws_url_v1';
  const MY_TAB_ID = 't_' + Math.random().toString(36).slice(2, 8);

  let ws = null, bc = null, reconnTimer = null, pingTimer = null, reconnDelay = 1500;
  let hooks = {};
  const localPeers = new Map();

  const state = {
    connected: false,
    authedTg: false,
    mode: 'local', // 'ws' | 'local'
    myId: MY_TAB_ID,
    totalOnline: 1,
    byLoc: { 0: 1 },
    players: [],
    serverClans: [],
    clanChat: [],
    incomingChallenge: null,
    activeRoomId: null,
    matchmaking: {
      active: false,
      startedAt: 0,
      status: 'Не в поиске',
      dist: 402
    }
  };

  // ===== ПОДПИСАННЫЕ КОДЫ ПОДАРКОВ (АДМИНКА v3) =====
  function giftHash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
    return (h >>> 0).toString(36).slice(0, 5).toUpperCase();
  }
  function encodeGift(payload) {
    const raw = JSON.stringify(payload);
    const b64 = btoa(unescape(encodeURIComponent(raw))).replace(/=+$/, '');
    return 'GFT-' + b64 + '.' + giftHash(b64 + '#ND99');
  }
  function decodeGift(code) {
    code = String(code || '').trim();
    if (!code.startsWith('GFT-')) return null;
    const body = code.slice(4), dot = body.lastIndexOf('.');
    if (dot < 2) return null;
    const b64 = body.slice(0, dot), sig = body.slice(dot + 1).toUpperCase();
    if (giftHash(b64 + '#ND99') !== sig) return null;
    try { return JSON.parse(decodeURIComponent(escape(atob(b64)))); } catch { return null; }
  }

  function getServerUrl() {
    try { return localStorage.getItem(WS_KEY) || window.ND_WS_URL || ''; } catch { return ''; }
  }
  function setServerUrl(url) {
    const clean = String(url || '').trim();
    try {
      if (clean) localStorage.setItem(WS_KEY, clean);
      else localStorage.removeItem(WS_KEY);
    } catch {}
    disconnectWS();
    if (clean) connectWS(clean);
    else updateLocalPresence();
  }

  function notify() { hooks.onUpdate?.(state); }

  function wsSend(obj) {
    if (ws && ws.readyState === 1) {
      try { ws.send(JSON.stringify(obj)); return true; } catch {}
    }
    return false;
  }

  // ===== ЛОКАЛЬНАЯ СИНХРОНИЗАЦИЯ ВКЛАДОК (ДЛЯ ТЕСТА БЕЗ ВНЕШНЕГО СЕРВЕРА) =====
  function initBroadcast() {
    if (typeof BroadcastChannel === 'undefined') return;
    try {
      bc = new BroadcastChannel('night_drag_live_v5');
      bc.onmessage = e => {
        const msg = e.data;
        if (!msg || msg.from === MY_TAB_ID) return;
        if (msg.t === 'ping_tab' && msg.p) {
          localPeers.set(msg.from, { p: msg.p, ts: Date.now() });
          if (!state.connected) updateLocalPresence();
        } else if (msg.t === 'clan_msg') {
          state.clanChat.push(msg.entry);
          if (state.clanChat.length > 60) state.clanChat.shift();
          hooks.onClanChat?.(msg.entry);
          notify();
        } else if (msg.t === 'challenge_in' && msg.to === MY_TAB_ID) {
          state.incomingChallenge = { ch: msg.ch, from: msg.p };
          hooks.onChallenge?.(state.incomingChallenge);
          notify();
        } else if (msg.t === 'gift_in') {
          hooks.onGift?.(msg.gift, true);
        }
      };
    } catch {}
  }

  function updateLocalPresence() {
    if (state.connected) return;
    const now = Date.now();
    for (const [k, v] of localPeers) if (now - v.ts > 9000) localPeers.delete(k);
    const me = hooks.getProfile?.();
    const list = [];
    if (me) list.push({ ...me, id: MY_TAB_ID });
    for (const v of localPeers.values()) list.push(v.p);
    const byLoc = {};
    for (const p of list) byLoc[p.loc || 0] = (byLoc[p.loc || 0] || 0) + 1;
    state.mode = 'local';
    state.players = list;
    state.totalOnline = list.length;
    state.byLoc = byLoc;
    notify();
  }

  // ===== WEBSOCKET К SERVER.JS (TELEGRAM AUTH + АВТОПОДБОР + АНТИЧИТ + ОБЛАЧНОЕ СОХРАНЕНИЕ) =====
  function disconnectWS() {
    clearTimeout(reconnTimer); clearInterval(pingTimer);
    if (ws) { try { ws.close(); } catch {} ws = null; }
    state.connected = false;
    state.authedTg = false;
    state.matchmaking.active = false;
    state.matchmaking.status = 'Не в поиске';
    updateLocalPresence();
  }

  function connectWS(url) {
    const target = url || getServerUrl();
    if (!target) { updateLocalPresence(); return; }
    clearTimeout(reconnTimer);
    try { ws = new WebSocket(target); } catch { updateLocalPresence(); return; }

    ws.onopen = () => {
      state.connected = true;
      state.mode = 'ws';
      reconnDelay = 1500;
      const tg = window.Telegram?.WebApp;
      const p = hooks.getProfile?.();
      wsSend({
        t: 'auth',
        initData: tg?.initData || '',
        tgUser: tg?.initDataUnsafe?.user || null,
        p
      });
      clearInterval(pingTimer);
      pingTimer = setInterval(() => wsSend({ t: 'ping' }), 20000);
      hooks.onToast?.('СЕРВЕР ОНЛАЙН ПОДКЛЮЧЁН', 1.5);
      notify();
    };

    ws.onmessage = e => {
      let msg; try { msg = JSON.parse(e.data); } catch { return; }
      if (!msg || !msg.t) return;

      if (msg.t === 'welcome') {
        state.myId = msg.id;
        state.authedTg = !!msg.authedTg;
        if (msg.cloudSave) hooks.onCloudLoad?.(msg.cloudSave);
        notify();
      } else if (msg.t === 'presence') {
        state.totalOnline = msg.total || 1;
        state.byLoc = msg.byLoc || {};
        state.players = msg.players || [];
        notify();
      } else if (msg.t === 'mm_status') {
        state.matchmaking.active = !!msg.active;
        state.matchmaking.status = msg.status || (msg.active ? 'Поиск соперника...' : 'Остановлено');
        notify();
      } else if (msg.t === 'clans') {
        state.serverClans = msg.list || [];
        notify();
      } else if (msg.t === 'clan_history') {
        state.clanChat = msg.chat || [];
        notify();
      } else if (msg.t === 'clan_msg') {
        state.clanChat.push(msg.entry);
        if (state.clanChat.length > 60) state.clanChat.shift();
        hooks.onClanChat?.(msg.entry);
        notify();
      } else if (msg.t === 'clan_joined') {
        state.clanChat = msg.chat || [];
        hooks.onClanJoined?.(msg.clan);
        notify();
      } else if (msg.t === 'challenge_in') {
        state.incomingChallenge = { ch: msg.ch, from: msg.from };
        hooks.onChallenge?.(state.incomingChallenge);
        notify();
      } else if (msg.t === 'challenge_sent') {
        hooks.onToast?.(`ВЫЗОВ ОТПРАВЛЕН → ${msg.toNick}`, 1.8);
      } else if (msg.t === 'challenge_declined') {
        hooks.onToast?.(`${msg.nick} ОТКЛОНИЛ ВЫЗОВ`, 1.8);
      } else if (msg.t === 'race_start') {
        state.activeRoomId = msg.rid;
        state.matchmaking.active = false;
        state.matchmaking.status = 'Соперник найден!';
        state.incomingChallenge = null;
        hooks.onRaceStart?.({
          rid: msg.rid, dk: msg.dk, dist: msg.dist, wet: msg.wet,
          opp: msg.opp, serverAuth: true
        });
        notify();
      } else if (msg.t === 'race_state') {
        hooks.onRaceState?.(msg.s);
      } else if (msg.t === 'race_result') {
        // Официальный античит-вердикт от сервера!
        state.activeRoomId = null;
        hooks.onServerRaceResult?.(msg);
      } else if (msg.t === 'opp_left') {
        state.activeRoomId = null;
        hooks.onToast?.('СОПЕРНИК ВЫШЕЛ ИЗ ЗАЕЗДА', 1.8);
      } else if (msg.t === 'gift_in') {
        hooks.onGift?.(msg.gift, true);
      } else if (msg.t === 'info' || msg.t === 'err') {
        hooks.onToast?.(msg.m, 1.8);
      }
    };

    ws.onclose = () => {
      clearInterval(pingTimer);
      state.connected = false;
      state.matchmaking.active = false;
      ws = null;
      updateLocalPresence();
      if (getServerUrl()) {
        reconnTimer = setTimeout(() => connectWS(), reconnDelay);
        reconnDelay = Math.min(15000, Math.round(reconnDelay * 1.5));
      }
    };
  }

  // ===== АВТОПОДБОР СОПЕРНИКА БЕЗ КОДОВ КОМНАТ =====
  function joinMatchmaking(opts = {}) {
    if (!state.connected) {
      // Если отдельный WebSocket-сервер ещё не подключён — используем встроенный быстрый подбор
      hooks.onLocalQuickMatch?.(opts);
      return;
    }
    const p = hooks.getProfile?.();
    state.matchmaking.active = true;
    state.matchmaking.startedAt = Date.now();
    state.matchmaking.dist = opts.dist === 804 ? 804 : 402;
    state.matchmaking.status = 'Подбор соперника по уровню...';
    wsSend({ t: 'mm_join', dist: state.matchmaking.dist, wet: opts.wet ? 1 : 0, p });
    notify();
  }

  function leaveMatchmaking() {
    if (state.matchmaking.active && state.connected) wsSend({ t: 'mm_leave' });
    state.matchmaking.active = false;
    state.matchmaking.status = 'Не в поиске';
    notify();
  }

  // ===== ПОЗИЦИЯ НА КАРТЕ, ВЫЗОВЫ, ТЕЛЕМЕТРИЯ И ОБЛАЧНОЕ СОХРАНЕНИЕ =====
  function pushPresence(loc, status, mapPos) {
    const p = hooks.getProfile?.();
    if (!p) return;
    p.loc = loc ?? p.loc ?? 0;
    p.status = status || p.status || 'map';
    if (mapPos) { p.mx = mapPos.x; p.my = mapPos.y; }
    if (state.connected) wsSend({ t: 'presence', p });
    else {
      try { bc?.postMessage({ t: 'ping_tab', from: MY_TAB_ID, p: { ...p, id: MY_TAB_ID } }); } catch {}
      updateLocalPresence();
    }
  }

  let cloudTimer = 0;
  function saveCloud(saveObj) {
    if (!state.connected || !saveObj) return;
    clearTimeout(cloudTimer);
    cloudTimer = setTimeout(() => {
      wsSend({ t: 'cloud_save', data: saveObj });
    }, 1200);
  }

  function challengePlayer(targetId, opts) {
    if (state.connected) {
      wsSend({ t: 'challenge', to: targetId, dk: opts?.dk || 0, dist: opts?.dist || 402, wet: opts?.wet ? 1 : 0 });
    } else {
      hooks.onToast?.('Подключи WebSocket-сервер в Настройках для PvP', 1.8);
    }
  }

  function respondChallenge(cid, accept) {
    state.incomingChallenge = null;
    if (state.connected) wsSend({ t: 'challenge_reply', cid, accept: !!accept });
    notify();
  }

  let lastTelemetry = 0;
  function sendRaceState(s, force = false) {
    const now = performance.now();
    if (!force && now - lastTelemetry < 45) return;
    lastTelemetry = now;
    if (state.connected && state.activeRoomId) {
      wsSend({ t: 'race_state', rid: state.activeRoomId, s });
    }
  }

  function submitRaceFinish(payload) {
    if (state.connected && state.activeRoomId) {
      wsSend({ t: 'race_finish', rid: state.activeRoomId, ...payload });
      return true;
    }
    return false;
  }

  function leaveRace() {
    if (state.connected && state.activeRoomId) {
      wsSend({ t: 'race_leave', rid: state.activeRoomId });
      state.activeRoomId = null;
    }
  }

  function sendClanChat(txt) {
    const p = hooks.getProfile?.();
    if (!txt || !p?.clan) return;
    if (state.connected) {
      wsSend({ t: 'clan_chat', txt });
    } else {
      const entry = { ts: Date.now(), nick: p.nick, role: 'member', txt };
      state.clanChat.push(entry);
      if (state.clanChat.length > 60) state.clanChat.shift();
      try { bc?.postMessage({ t: 'clan_msg', from: MY_TAB_ID, entry }); } catch {}
      hooks.onClanChat?.(entry);
      notify();
    }
  }

  function clanAction(action, data = {}) {
    if (state.connected) wsSend({ t: 'clan_' + action, ...data });
  }

  function sendAdminGift(toNick, gift) {
    if (state.connected) {
      wsSend({ t: 'admin_gift', secret: 'ADMIN777', to: toNick, gift });
      return 'ws';
    }
    try { bc?.postMessage({ t: 'gift_in', from: MY_TAB_ID, gift }); } catch {}
    return 'code';
  }

  function init(h) {
    hooks = h || {};
    initBroadcast();
    connectWS();
    setInterval(() => {
      if (!state.connected) {
        const p = hooks.getProfile?.();
        if (p) try { bc?.postMessage({ t: 'ping_tab', from: MY_TAB_ID, p: { ...p, id: MY_TAB_ID } }); } catch {}
        updateLocalPresence();
      }
    }, 3000);
  }

  window.NDOnline = {
    init, state, getServerUrl, setServerUrl, connectWS, disconnectWS,
    pushPresence, saveCloud, joinMatchmaking, leaveMatchmaking,
    challengePlayer, respondChallenge, sendRaceState, submitRaceFinish, leaveRace,
    sendClanChat, clanAction, sendAdminGift,
    encodeGift, decodeGift
  };
})();
