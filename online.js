(() => {
  'use strict';

  const LS_URL = 'nd_ws_url_v2';
  let ws = null, hooks = {}, reconnectTimer = null, pingTimer = null, mmFallbackTimer = null;
  let clockOffset = 0; // serverTime - Date.now()
  let lastRStateSend = 0, lastPStateSend = 0;

  const state = {
    connected: false,
    authedTg: false,
    myId: '',
    ping: 0,
    jitter: 0,
    totalOnline: 1,
    players: [],
    byLoc: {},
    serverClans: [],
    clanChat: [],
    friends: [],
    friendRequests: [],
    incomingChallenge: null,
    incomingRoomInv: null,
    matchmaking: { active: false, status: '' },
    room: null,          // текущая кооп-комната (город / дрифт)
    openRooms: []
  };

  // Буферы интерполяции для плавного движения без дёрганий
  const raceBuf = [];            // снимки соперника в драге
  const peerBufs = new Map();    // peerId -> [snaps]

  function serverNow() { return Date.now() + clockOffset; }

  function lerpAngle(a, b, t) {
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return a + d * t;
  }

  function pushSnap(buf, snap) {
    buf.push(snap);
    if (buf.length > 12) buf.shift();
  }

  // Плавная интерполяция позиции соперника в драг-гонке
  function sampleRaceOpp() {
    if (!raceBuf.length) return null;
    const delay = Math.max(70, Math.min(165, state.ping * 0.65 + state.jitter * 1.4 + 45));
    const renderTs = serverNow() - delay;

    if (raceBuf.length === 1 || renderTs <= raceBuf[0].srvTs) {
      return raceBuf[0];
    }
    const last = raceBuf[raceBuf.length - 1];
    if (renderTs >= last.srvTs) {
      // Мягкая экстраполяция (не больше 240 мс), чтобы не замирал при задержке пакета
      const extSec = Math.min(0.24, (renderTs - last.srvTs) / 1000);
      return { ...last, x: last.x + (last.v || 0) * extSec };
    }
    for (let i = 0; i < raceBuf.length - 1; i++) {
      const a = raceBuf[i], b = raceBuf[i + 1];
      if (renderTs >= a.srvTs && renderTs <= b.srvTs) {
        const span = Math.max(1, b.srvTs - a.srvTs);
        const f = Math.max(0, Math.min(1, (renderTs - a.srvTs) / span));
        return {
          x: a.x + (b.x - a.x) * f,
          v: a.v + (b.v - a.v) * f,
          rpm: a.rpm + (b.rpm - a.rpm) * f,
          g: b.g,
          n: b.n,
          b: b.b,
          pt: a.pt + (b.pt - a.pt) * f,
          bn: a.bn + (b.bn - a.bn) * f,
          fin: b.fin || a.fin || 0
        };
      }
    }
    return last;
  }

  // Плавная интерполяция всех друзей в Городе / Дрифте (до 4 игроков)
  function sampleRoomPeers() {
    const out = [];
    if (!state.room) return out;
    const delay = Math.max(75, Math.min(170, state.ping * 0.65 + state.jitter * 1.4 + 50));
    const renderTs = serverNow() - delay;

    for (const mem of state.room.members || []) {
      if (mem.id === state.myId) continue;
      const buf = peerBufs.get(mem.id);
      if (!buf || !buf.length) continue;

      let res = buf[buf.length - 1];
      if (buf.length > 1 && renderTs < res.srvTs) {
        if (renderTs <= buf[0].srvTs) {
          res = buf[0];
        } else {
          for (let i = 0; i < buf.length - 1; i++) {
            const a = buf[i], b = buf[i + 1];
            if (renderTs >= a.srvTs && renderTs <= b.srvTs) {
              const f = Math.max(0, Math.min(1, (renderTs - a.srvTs) / Math.max(1, b.srvTs - a.srvTs)));
              res = {
                x: a.x + (b.x - a.x) * f,
                y: a.y + (b.y - a.y) * f,
                a: lerpAngle(a.a || 0, b.a || 0, f),
                vx: (a.vx || 0) + ((b.vx || 0) - (a.vx || 0)) * f,
                vy: (a.vy || 0) + ((b.vy || 0) - (a.vy || 0)) * f,
                steer: (a.steer || 0) + ((b.steer || 0) - (a.steer || 0)) * f,
                drf: b.drf, nit: b.nit, brk: b.brk, score: b.score || 0
              };
              break;
            }
          }
        }
      } else if (renderTs > res.srvTs) {
        const extSec = Math.min(0.22, (renderTs - res.srvTs) / 1000);
        res = { ...res, x: res.x + (res.vx || 0) * extSec, y: res.y + (res.vy || 0) * extSec };
      }

      out.push({ ...mem, ...res });
    }
    return out;
  }

  function getServerUrl() {
    try {
      return localStorage.getItem(LS_URL) || window.ND_WS_URL || 'wss://drag-racing-tma.onrender.com';
    } catch { return window.ND_WS_URL || ''; }
  }

  function setServerUrl(url) {
    url = String(url || '').trim();
    try { if (url) localStorage.setItem(LS_URL, url); else localStorage.removeItem(LS_URL); } catch {}
    connect();
  }

  function send(obj) {
    if (ws && ws.readyState === 1) {
      try { ws.send(JSON.stringify(obj)); return true; } catch {}
    }
    return false;
  }

  function sendAuth() {
    const prof = hooks.getProfile ? hooks.getProfile() : {};
    const tgUser = window.Telegram?.WebApp?.initDataUnsafe?.user;
    if (tgUser?.id) state.authedTg = true;
    send({ t: 'auth', tgId: tgUser?.id || '', ...prof });
  }

  function connect() {
    clearTimeout(reconnectTimer);
    clearInterval(pingTimer);
    const url = getServerUrl();
    if (!url) return;
    if (ws) { try { ws.onclose = null; ws.close(); } catch {} }

    try { ws = new WebSocket(url); } catch {
      reconnectTimer = setTimeout(connect, 4000);
      return;
    }

    ws.onopen = () => {
      state.connected = true;
      sendAuth();
      send({ t: 'ping', ts: Date.now() });
      pingTimer = setInterval(() => {
        if (ws && ws.readyState === 1) send({ t: 'ping', ts: Date.now() });
      }, 2500);
      hooks.onUpdate?.();
    };

    ws.onmessage = e => {
      let msg;
      try { msg = JSON.parse(e.data); } catch { return; }
      if (!msg || !msg.t) return;

      if (msg.t === 'hello') {
        state.myId = msg.id;
        if (msg.srvTs) clockOffset = msg.srvTs - Date.now();
        return;
      }

      if (msg.t === 'pong') {
        const rtt = Math.max(1, Date.now() - (msg.ts || Date.now()));
        const diff = Math.abs(rtt - (state.ping || rtt));
        state.jitter = Math.round(state.jitter * 0.7 + diff * 0.3);
        state.ping = state.ping ? Math.round(state.ping * 0.6 + rtt * 0.4) : rtt;
        if (msg.srv) {
          const sampleOff = msg.srv + rtt * 0.5 - Date.now();
          clockOffset = clockOffset ? (clockOffset * 0.75 + sampleOff * 0.25) : sampleOff;
        }
        hooks.onPingUpdate?.(state.ping);
        return;
      }

      if (msg.t === 'world') {
        state.players = msg.players || [];
        state.byLoc = msg.byLoc || {};
        state.totalOnline = Math.max(1, msg.totalOnline || state.players.length || 1);
        state.serverClans = msg.clans || [];
        hooks.onUpdate?.();
        return;
      }

      if (msg.t === 'cloud_data' && msg.save) {
        hooks.onCloudLoad?.(msg.save);
        return;
      }

      if (msg.t === 'fr_sync') {
        state.friends = msg.friends || [];
        state.friendRequests = msg.incoming || [];
        hooks.onFriendsUpdate?.();
        hooks.onUpdate?.();
        return;
      }

      if (msg.t === 'fr_req_in') {
        hooks.onToast?.('ЗАЯВКА В ДРУЗЬЯ ОТ ' + (msg.from?.nick || 'ИГРОКА'), 2.4);
        hooks.onFriendsUpdate?.();
        return;
      }

      if (msg.t === 'chal_in') {
        state.incomingChallenge = { ch: msg.ch, from: msg.from };
        hooks.onChallenge?.(state.incomingChallenge);
        return;
      }

      if (msg.t === 'chal_sent') {
        hooks.onToast?.('ВЫЗОВ ОТПРАВЛЕН: ' + (msg.toNick || ''), 2.0);
        return;
      }

      if (msg.t === 'race_start') {
        clearTimeout(mmFallbackTimer);
        state.matchmaking.active = false;
        state.incomingChallenge = null;
        raceBuf.length = 0;
        hooks.onRaceStart?.(msg);
        return;
      }

      if (msg.t === 'rstate' && msg.s) {
        pushSnap(raceBuf, { ...msg.s, srvTs: msg.srvTs || serverNow() });
        hooks.onRaceState?.(msg.s);
        return;
      }

      if (msg.t === 'race_res') {
        hooks.onServerRaceResult?.(msg);
        return;
      }

      if (msg.t === 'room_joined') {
        state.room = msg.room;
        state.incomingRoomInv = null;
        peerBufs.clear();
        hooks.onRoomJoined?.(msg.room);
        hooks.onUpdate?.();
        return;
      }

      if (msg.t === 'room_upd') {
        state.room = msg.room;
        hooks.onRoomUpdate?.(msg.room);
        hooks.onUpdate?.();
        return;
      }

      if (msg.t === 'room_start') {
        state.room = msg.room;
        hooks.onRoomStart?.(msg.room);
        return;
      }

      if (msg.t === 'room_tick') {
        if (state.room) {
          state.room.timeLeft = msg.timeLeft;
          state.room.itId = msg.itId;
          state.room.zoneR = msg.zoneR;
          for (const m of state.room.members || []) {
            if (msg.scores && msg.scores[m.id] != null) m.score = msg.scores[m.id];
            if (msg.hp && msg.hp[m.id] != null) m.hp = msg.hp[m.id];
            if (msg.alive && msg.alive[m.id] != null) m.alive = msg.alive[m.id];
          }
        }
        return;
      }

      if (msg.t === 'room_end') {
        state.room = msg.room;
        hooks.onRoomEnd?.(msg);
        return;
      }

      if (msg.t === 'room_notice') {
        if (state.room && msg.itId) state.room.itId = msg.itId;
        hooks.onToast?.(msg.msg, 2.2);
        return;
      }

      if (msg.t === 'room_inv_in') {
        state.incomingRoomInv = msg;
        hooks.onRoomInvite?.(msg);
        return;
      }

      if (msg.t === 'room_list') {
        state.openRooms = msg.rooms || [];
        hooks.onUpdate?.();
        return;
      }

      if (msg.t === 'pstate' && msg.id && msg.s) {
        if (!peerBufs.has(msg.id)) peerBufs.set(msg.id, []);
        pushSnap(peerBufs.get(msg.id), { ...msg.s, srvTs: msg.srvTs || serverNow() });
        return;
      }

      if (msg.t === 'clan_joined' && msg.clan) {
        hooks.onClanJoined?.(msg.clan);
        return;
      }

      if (msg.t === 'clan_chat' && msg.item) {
        state.clanChat.push(msg.item);
        if (state.clanChat.length > 40) state.clanChat.shift();
        hooks.onClanChat?.(msg.item);
        return;
      }

      if (msg.t === 'gift' && msg.gift) {
        hooks.onGift?.(msg.gift, true);
        return;
      }

      if (msg.t === 'toast' && msg.msg) {
        hooks.onToast?.(msg.msg, 2.0);
      }
    };

    ws.onclose = () => {
      state.connected = false;
      clearInterval(pingTimer);
      hooks.onUpdate?.();
      reconnectTimer = setTimeout(connect, 3500);
    };
    ws.onerror = () => { try { ws.close(); } catch {} };
  }

  function pushPresence(loc, status) {
    const prof = hooks.getProfile ? hooks.getProfile() : {};
    send({ t: 'presence', ...prof, loc: loc ?? prof.loc ?? 0, status: status || prof.status || 'map' });
  }

  function saveCloud(saveObj) {
    send({ t: 'cloud_save', save: saveObj });
  }

  function addFriend(query) { send({ t: 'fr_add', query }); }
  function respondFriend(fromKey, ok) { send({ t: 'fr_rep', fromKey, ok }); }
  function removeFriend(key) { send({ t: 'fr_del', key }); }

  function challengePlayer(targetId, opts = {}) {
    if (!state.connected) {
      hooks.onToast?.('СЕРВЕР ПОДКЛЮЧАЕТСЯ... ПОДОЖДИ 3 СЕК', 2.0);
      return;
    }
    send({
      t: 'chal',
      to: targetId,
      dk: opts.dk || 0,
      dist: opts.dist || 402,
      wet: opts.wet ? 1 : 0,
      wagerType: opts.wagerType || 'cash',
      wagerAmt: opts.wagerAmt || 0
    });
  }

  function respondChallenge(id, ok) {
    state.incomingChallenge = null;
    send({ t: 'chal_rep', id, ok });
  }

  function joinMatchmaking(opts = {}) {
    state.matchmaking = { active: true, status: 'Поиск живого соперника...' };
    hooks.onUpdate?.();
    if (!state.connected) {
      state.matchmaking.active = false;
      hooks.onLocalQuickMatch?.(opts);
      return;
    }
    send({ t: 'mm_join', dist: opts.dist || 402, wet: opts.wet ? 1 : 0 });
    clearTimeout(mmFallbackTimer);
    mmFallbackTimer = setTimeout(() => {
      if (state.matchmaking.active) {
        leaveMatchmaking();
        hooks.onToast?.('ЖИВОЙ СОПЕРНИК НЕ НАЙДЕН · БЫСТРЫЙ БОТ-ЗАЕЗД', 1.8);
        hooks.onLocalQuickMatch?.(opts);
      }
    }, 6500);
  }

  function leaveMatchmaking() {
    clearTimeout(mmFallbackTimer);
    state.matchmaking.active = false;
    send({ t: 'mm_leave' });
    hooks.onUpdate?.();
  }

  function sendRaceState(s, force = false) {
    const now = performance.now();
    if (!force && now - lastRStateSend < 48) return; // ровно ~20 Гц для стабильного пинга
    lastRStateSend = now;
    send({ t: 'rstate', s });
  }
  function submitRaceFinish(data) { send({ t: 'rfin', time: data.time }); }
  function leaveRace() { raceBuf.length = 0; send({ t: 'rleave' }); }

  // Комнаты Город / Дрифт
  function createRoom(kind, mode, dk) { send({ t: 'room_create', kind, mode, dk }); }
  function joinRoom(code) { send({ t: 'room_join', code }); }
  function leaveRoom() { state.room = null; peerBufs.clear(); send({ t: 'room_leave' }); hooks.onUpdate?.(); }
  function requestRoomList() { send({ t: 'room_list' }); }
  function inviteToRoom(targetId) { send({ t: 'room_invite', to: targetId }); }
  function setRoomMode(mode) { send({ t: 'room_mode', mode }); }
  function startRoomRound() { send({ t: 'room_start' }); }
  function sendRoomEvent(ev, data = {}) { send({ t: 'room_event', ev, ...data }); }

  function sendPeerState(s) {
    if (!state.room) return;
    const now = performance.now();
    if (now - lastPStateSend < 50) return; // 20 Гц
    lastPStateSend = now;
    send({ t: 'pstate', s });
  }

  function clanAction(act, data = {}) { send({ t: 'clan_act', act, ...data }); }
  function sendClanChat(txt) { send({ t: 'clan_chat', txt }); }

  function encodeGift(g) {
    try { return 'GFT-' + btoa(unescape(encodeURIComponent(JSON.stringify(g)))); } catch { return ''; }
  }
  function decodeGift(code) {
    try { return JSON.parse(decodeURIComponent(escape(atob(String(code).replace(/^GFT-/, ''))))); } catch { return null; }
  }
  function sendAdminGift(to, g) {
    if (!state.connected) return 'code';
    send({ t: 'admin_gift', to, gift: g });
    return 'live';
  }

  function init(h) {
    hooks = h || {};
    connect();
  }

  window.NDOnline = {
    state, init, getServerUrl, setServerUrl, serverNow,
    pushPresence, saveCloud,
    addFriend, respondFriend, removeFriend,
    challengePlayer, respondChallenge,
    joinMatchmaking, leaveMatchmaking,
    sendRaceState, submitRaceFinish, leaveRace, sampleRaceOpp,
    createRoom, joinRoom, leaveRoom, requestRoomList, inviteToRoom,
    setRoomMode, startRoomRound, sendRoomEvent, sendPeerState, sampleRoomPeers,
    clanAction, sendClanChat, encodeGift, decodeGift, sendAdminGift
  };
})();
