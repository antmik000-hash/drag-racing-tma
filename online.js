(() => {
  'use strict';

  const WS_KEY = 'nd_ws_url_v1';
  const MY_TAB_ID = 't_' + Math.random().toString(36).slice(2, 8);

  let ws = null, bc = null, reconnTimer = null, pingTimer = null, reconnDelay = 1500;
  let hooks = {};

  const state = {
    connected: false,
    mode: 'local', // 'ws' | 'p2p' | 'local'
    myId: MY_TAB_ID,
    totalOnline: 1,
    byLoc: { 0: 1 },
    players: [],
    serverClans: [],
    clanChat: [],
    incomingChallenge: null,
    activeRoomId: null,
    p2p: {
      peer: null, conn: null, code: '', role: '',
      status: 'Не подключено', opp: null, readyMe: false, readyOpp: false
    }
  };

  // ===== ПОДПИСАННЫЕ КОДЫ ПОДАРКОВ (РАБОТАЮТ И С СЕРВЕРОМ, И ОФФЛАЙН) =====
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

  // ===== ЛОКАЛЬНАЯ СИНХРОНИЗАЦИЯ ВКЛАДОК (РЕАЛЬНЫЙ ОНЛАЙН ПРИ ТЕСТЕ В 2 ОКНАХ) =====
  const localPeers = new Map(); // id -> { profile, ts }
  function initBroadcast() {
    if (typeof BroadcastChannel === 'undefined') return;
    try {
      bc = new BroadcastChannel('night_drag_live_v4');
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
    if (state.p2p.conn?.open && state.p2p.opp) {
      list.push({ ...state.p2p.opp, id: 'p2p_peer' });
    }
    const byLoc = {};
    for (const p of list) byLoc[p.loc || 0] = (byLoc[p.loc || 0] || 0) + 1;
    state.mode = state.p2p.conn?.open ? 'p2p' : 'local';
    state.players = list;
    state.totalOnline = list.length;
    state.byLoc = byLoc;
    notify();
  }

  // ===== WEBSOCKET-КЛИЕНТ К SERVER.JS =====
  function wsSend(obj) {
    if (ws && ws.readyState === 1) {
      try { ws.send(JSON.stringify(obj)); return true; } catch {}
    }
    return false;
  }

  function disconnectWS() {
    clearTimeout(reconnTimer); clearInterval(pingTimer);
    if (ws) { try { ws.close(); } catch {} ws = null; }
    state.connected = false;
    updateLocalPresence();
  }

  function connectWS(url) {
    const target = url || getServerUrl();
    if (!target) { updateLocalPresence(); return; }
    clearTimeout(reconnTimer);
    try {
      ws = new WebSocket(target);
    } catch {
      updateLocalPresence(); return;
    }

    ws.onopen = () => {
      state.connected = true;
      state.mode = 'ws';
      reconnDelay = 1500;
      const p = hooks.getProfile?.();
      if (p) wsSend({ t: 'hello', p });
      clearInterval(pingTimer);
      pingTimer = setInterval(() => wsSend({ t: 'ping' }), 20000);
      hooks.onToast?.('СЕРВЕР ОНЛАЙН ПОДКЛЮЧЁН', 1.5);
      notify();
    };

    ws.onmessage = e => {
      let msg; try { msg = JSON.parse(e.data); } catch { return; }
      if (!msg || !msg.t) return;
      if (msg.t === 'welcome') { state.myId = msg.id; }
      else if (msg.t === 'presence') {
        state.totalOnline = msg.total || 1;
        state.byLoc = msg.byLoc || {};
        state.players = msg.players || [];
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
        state.incomingChallenge = null;
        hooks.onRaceStart?.({ dk: msg.dk, dist: msg.dist, wet: msg.wet, opp: msg.opp, via: 'ws' });
      } else if (msg.t === 'race_state') {
        hooks.onRaceState?.(msg.s);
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
      ws = null;
      updateLocalPresence();
      if (getServerUrl()) {
        reconnTimer = setTimeout(() => connectWS(), reconnDelay);
        reconnDelay = Math.min(15000, Math.round(reconnDelay * 1.5));
      }
    };
  }

  // ===== LIVE P2P-КОМНАТЫ (РАБОТАЮТ НА VERCEL БЕЗ СЕРВЕРА) =====
  function p2pLeave() {
    try { state.p2p.conn?.close(); } catch {}
    try { state.p2p.peer?.destroy(); } catch {}
    state.p2p = { peer: null, conn: null, code: '', role: '', status: 'Не подключено', opp: null, readyMe: false, readyOpp: false };
    updateLocalPresence();
  }

  function p2pBind(conn) {
    state.p2p.conn = conn;
    conn.on('open', () => {
      state.p2p.status = 'Друг подключён!';
      conn.send({ t: 'hello', p: hooks.getProfile?.() });
      updateLocalPresence();
    });
    conn.on('data', msg => {
      if (!msg || !msg.t) return;
      if (msg.t === 'hello') {
        state.p2p.opp = msg.p;
        state.p2p.status = 'В комнате: ' + (msg.p.clan ? `[${msg.p.clan}] ` : '') + msg.p.nick;
        updateLocalPresence();
      } else if (msg.t === 'ready') {
        state.p2p.readyOpp = true;
        notify();
        if (state.p2p.role === 'host' && state.p2p.readyMe) p2pLaunchHost();
      } else if (msg.t === 'go') {
        state.p2p.readyMe = false; state.p2p.readyOpp = false;
        hooks.onRaceStart?.({ dk: msg.dk, dist: msg.dist, wet: msg.wet, opp: state.p2p.opp, via: 'p2p' });
      } else if (msg.t === 'st') {
        hooks.onRaceState?.(msg.s);
      } else if (msg.t === 'gift') {
        hooks.onGift?.(msg.g, true);
      } else if (msg.t === 'clan_msg') {
        state.clanChat.push(msg.entry);
        hooks.onClanChat?.(msg.entry);
        notify();
      }
    });
    conn.on('close', () => {
      state.p2p.status = 'Соперник вышел';
      state.p2p.opp = null; state.p2p.readyOpp = false;
      updateLocalPresence();
    });
  }

  function p2pHost() {
    if (typeof Peer === 'undefined') { hooks.onToast?.('P2P загружается...', 1.5); return; }
    p2pLeave();
    const code = String(1000 + Math.floor(Math.random() * 9000));
    state.p2p.code = code; state.p2p.role = 'host'; state.p2p.status = 'Создаю комнату...';
    notify();
    try {
      const peer = new Peer('ndrg-' + code);
      state.p2p.peer = peer;
      peer.on('open', () => { state.p2p.status = 'Код комнаты: ' + code; notify(); });
      peer.on('connection', c => p2pBind(c));
      peer.on('error', err => { state.p2p.status = 'Ошибка P2P (' + (err.type || 'retry') + ')'; notify(); });
    } catch { state.p2p.status = 'Ошибка P2P'; notify(); }
  }

  function p2pJoin(code) {
    code = String(code || '').replace(/\D/g, '').slice(0, 4);
    if (code.length < 4) { hooks.onToast?.('ВВЕДИ 4 ЦИФРЫ КОДА', 1.3); return; }
    if (typeof Peer === 'undefined') { hooks.onToast?.('P2P загружается...', 1.5); return; }
    p2pLeave();
    state.p2p.code = code; state.p2p.role = 'guest'; state.p2p.status = 'Подключение к ' + code + '...';
    notify();
    try {
      const peer = new Peer();
      state.p2p.peer = peer;
      peer.on('open', () => p2pBind(peer.connect('ndrg-' + code, { reliable: false })));
      peer.on('error', () => { state.p2p.status = 'Комната не найдена'; notify(); });
    } catch { state.p2p.status = 'Ошибка подключения'; notify(); }
  }

  function p2pLaunchHost() {
    const opts = hooks.getRaceOpts?.() || { dk: 0, dist: 402, wet: 0 };
    state.p2p.conn?.send({ t: 'go', ...opts });
    state.p2p.readyMe = false; state.p2p.readyOpp = false;
    hooks.onRaceStart?.({ ...opts, opp: state.p2p.opp, via: 'p2p' });
  }

  function p2pReady() {
    state.p2p.readyMe = true;
    state.p2p.conn?.send({ t: 'ready' });
    if (state.p2p.role === 'host' && state.p2p.readyOpp) p2pLaunchHost();
    notify();
  }

  // ===== ЕДИНЫЕ ДЕЙСТВИЯ ДЛЯ UI =====
  function pushPresence(loc, status) {
    const p = hooks.getProfile?.();
    if (!p) return;
    p.loc = loc ?? p.loc ?? 0;
    p.status = status || p.status || 'city';
    if (state.connected) wsSend({ t: 'presence', p });
    else {
      try { bc?.postMessage({ t: 'ping_tab', from: MY_TAB_ID, p: { ...p, id: MY_TAB_ID } }); } catch {}
      updateLocalPresence();
    }
  }

  function challengePlayer(targetId, opts) {
    if (state.connected) {
      wsSend({ t: 'challenge', to: targetId, dk: opts?.dk || 0, dist: opts?.dist || 402, wet: opts?.wet ? 1 : 0 });
    } else if (targetId === 'p2p_peer' && state.p2p.conn?.open) {
      p2pReady();
    } else {
      hooks.onToast?.('Подключи WebSocket-сервер или P2P-комнату', 1.8);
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
    if (state.connected && state.activeRoomId) wsSend({ t: 'race_state', s });
    else if (state.p2p.conn?.open) state.p2p.conn.send({ t: 'st', s });
  }

  function leaveRace() {
    if (state.connected && state.activeRoomId) {
      wsSend({ t: 'race_leave' });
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
      if (state.p2p.conn?.open) state.p2p.conn.send({ t: 'clan_msg', entry });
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
    if (state.p2p.conn?.open) {
      state.p2p.conn.send({ t: 'gift', g: gift });
      return 'p2p';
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
    pushPresence, challengePlayer, respondChallenge, sendRaceState, leaveRace,
    sendClanChat, clanAction, sendAdminGift,
    p2pHost, p2pJoin, p2pReady, p2pLeave,
    encodeGift, decodeGift
  };
})();
