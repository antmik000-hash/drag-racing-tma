'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 8080;
const ADMIN_SECRET = process.env.ADMIN_SECRET || 'ADMIN777';
const DATA_FILE = path.join(__dirname, 'server_data.json');

// ===== ПРОСТОЕ ХРАНИЛИЩЕ ПРОГРЕССА И КЛАНОВ =====
let DB = { saves: {}, clans: {} };
try {
  if (fs.existsSync(DATA_FILE)) {
    const raw = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    if (raw && typeof raw === 'object') {
      DB.saves = raw.saves || {};
      DB.clans = raw.clans || {};
    }
  }
} catch {}

let saveTimer = null;
function persistDB() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { fs.writeFileSync(DATA_FILE, JSON.stringify(DB)); } catch {}
  }, 1500);
}

// ===== HTTP-СЕРВЕР (НУЖЕН ДЛЯ HEALTH-CHECK НА RENDER / RAILWAY) =====
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
  res.end(JSON.stringify({ ok: true, online: clients.size, queue: queue.length, rooms: rooms.size }));
});

const wss = new WebSocketServer({ server });

const clients = new Map();    // ws -> { id, userKey, authedTg, p, roomId }
const queue = [];             // [{ ws, dist, wet, joinedAt }]
const rooms = new Map();      // rid -> { id, p1, p2, dist, dk, wet, fin: {} }
const challenges = new Map(); // cid -> { fromWs, toWs, dk, dist, wet, ts }

function uid(prefix = 'u') {
  return prefix + '_' + Math.random().toString(36).slice(2, 9);
}

function send(ws, obj) {
  if (ws && ws.readyState === 1) {
    try { ws.send(JSON.stringify(obj)); } catch {}
  }
}

// Извлечение Telegram ID из initData (без сложных проверок)
function extractTgUser(initData, fallbackUser) {
  if (typeof initData === 'string' && initData.includes('user=')) {
    try {
      const params = new URLSearchParams(initData);
      const uStr = params.get('user');
      if (uStr) return JSON.parse(uStr);
    } catch {}
  }
  return fallbackUser && fallbackUser.id ? fallbackUser : null;
}

function broadcastPresence() {
  const players = [];
  const byLoc = {};
  for (const c of clients.values()) {
    if (!c.p) continue;
    const loc = c.p.loc || 0;
    byLoc[loc] = (byLoc[loc] || 0) + 1;
    players.push({ ...c.p, id: c.id });
  }
  const msg = JSON.stringify({ t: 'presence', total: players.length, byLoc, players });
  for (const ws of clients.keys()) {
    if (ws.readyState === 1) {
      try { ws.send(msg); } catch {}
    }
  }
}

function broadcastClans() {
  const list = Object.values(DB.clans).map(cl => ({
    tag: cl.tag, name: cl.name, col: cl.col, lvl: cl.lvl || 1,
    bank: cl.bank || 0, rep: cl.rep || 0, open: cl.open !== false,
    leader: cl.leader, members: cl.members || []
  }));
  const msg = JSON.stringify({ t: 'clans', list });
  for (const ws of clients.keys()) {
    if (ws.readyState === 1) {
      try { ws.send(msg); } catch {}
    }
  }
}

function removeFromQueue(ws) {
  const idx = queue.findIndex(q => q.ws === ws);
  if (idx >= 0) queue.splice(idx, 1);
}

function startRoom(ws1, ws2, opts) {
  const c1 = clients.get(ws1), c2 = clients.get(ws2);
  if (!c1 || !c2) return;
  removeFromQueue(ws1);
  removeFromQueue(ws2);

  const rid = uid('r');
  const dist = opts.dist === 804 ? 804 : 402;
  const dk = Number.isFinite(opts.dk) ? opts.dk : Math.floor(Math.random() * 9);
  const wet = opts.wet ? 1 : 0;

  rooms.set(rid, { id: rid, p1: ws1, p2: ws2, dist, dk, wet, fin: {} });
  c1.roomId = rid;
  c2.roomId = rid;

  send(ws1, { t: 'race_start', rid, dk, dist, wet, opp: { ...c2.p, id: c2.id } });
  send(ws2, { t: 'race_start', rid, dk, dist, wet, opp: { ...c1.p, id: c1.id } });
}

function finishRoom(room) {
  const c1 = clients.get(room.p1), c2 = clients.get(room.p2);
  const t1 = room.fin[c1?.id], t2 = room.fin[c2?.id];
  if (t1 == null || t2 == null) return;

  const p1Win = t1 <= t2;
  send(room.p1, { t: 'race_result', rid: room.id, win: p1Win, myTime: t1, oppTime: t2, eloDelta: p1Win ? 24 : -14 });
  send(room.p2, { t: 'race_result', rid: room.id, win: !p1Win, myTime: t2, oppTime: t1, eloDelta: !p1Win ? 24 : -14 });

  if (c1) c1.roomId = null;
  if (c2) c2.roomId = null;
  rooms.delete(room.id);
}

function leaveRoom(ws) {
  const c = clients.get(ws);
  if (!c || !c.roomId) return;
  const room = rooms.get(c.roomId);
  c.roomId = null;
  if (!room) return;
  const oppWs = room.p1 === ws ? room.p2 : room.p1;
  const opp = clients.get(oppWs);
  if (opp) opp.roomId = null;
  send(oppWs, { t: 'opp_left', rid: room.id });
  rooms.delete(room.id);
}

// ===== АВТОПОДБОР СОПЕРНИКОВ ПО УРОВНЮ (КАЖДУЮ СЕКУНДУ) =====
setInterval(() => {
  const now = Date.now();
  // Очищаем отключившихся из очереди
  for (let i = queue.length - 1; i >= 0; i--) {
    if (!clients.has(queue[i].ws) || queue[i].ws.readyState !== 1) queue.splice(i, 1);
  }
  if (queue.length < 2) return;

  for (let i = 0; i < queue.length; i++) {
    const a = queue[i];
    const ca = clients.get(a.ws);
    if (!ca || !ca.p) continue;
    const waitSec = (now - a.joinedAt) / 1000;
    const maxLvlDiff = 3 + Math.floor(waitSec / 2) * 3; // Чем дольше ждёт — тем шире диапазон уровней

    let bestIdx = -1, bestDiff = 9999;
    for (let j = i + 1; j < queue.length; j++) {
      const b = queue[j];
      if (a.dist !== b.dist) continue;
      const cb = clients.get(b.ws);
      if (!cb || !cb.p) continue;
      const diff = Math.abs((ca.p.lvl || 1) - (cb.p.lvl || 1));
      if (diff <= maxLvlDiff && diff < bestDiff) {
        bestDiff = diff;
        bestIdx = j;
      }
    }

    if (bestIdx >= 0) {
      const b = queue[bestIdx];
      startRoom(a.ws, b.ws, { dist: a.dist, wet: a.wet || b.wet, dk: ca.p.loc || 0 });
      break;
    }
  }
}, 1000);

// ===== ОБРАБОТКА ПОДКЛЮЧЕНИЙ =====
wss.on('connection', ws => {
  const id = uid('p');
  clients.set(ws, { id, userKey: id, authedTg: false, p: null, roomId: null });

  ws.on('message', raw => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    if (!msg || !msg.t) return;
    const me = clients.get(ws);
    if (!me) return;

    if (msg.t === 'ping') {
      send(ws, { t: 'pong' });
      return;
    }

    if (msg.t === 'auth') {
      const tgUser = extractTgUser(msg.initData, msg.tgUser);
      if (tgUser && tgUser.id) {
        me.userKey = 'tg_' + tgUser.id;
        me.authedTg = true;
      } else if (msg.p?.nick) {
        me.userKey = 'n_' + String(msg.p.nick).toLowerCase().replace(/[^a-z0-9_@а-яё]/gi, '');
      }
      me.p = Object.assign({ nick: 'RACER', lvl: 1, elo: 1000, car: 27, loc: 0, status: 'map' }, msg.p || {});
      send(ws, { t: 'welcome', id: me.id, authedTg: me.authedTg, cloudSave: DB.saves[me.userKey] || null });

      if (me.p.clan && DB.clans[me.p.clan]) {
        send(ws, { t: 'clan_history', chat: DB.clans[me.p.clan].chat || [] });
      }
      broadcastPresence();
      broadcastClans();
      return;
    }

    if (msg.t === 'presence' && msg.p) {
      me.p = Object.assign(me.p || {}, msg.p);
      broadcastPresence();
      return;
    }

    if (msg.t === 'cloud_save' && msg.data && typeof msg.data === 'object') {
      DB.saves[me.userKey] = msg.data;
      persistDB();
      return;
    }

    // Автоподбор соперников
    if (msg.t === 'mm_join') {
      if (msg.p) me.p = Object.assign(me.p || {}, msg.p);
      removeFromQueue(ws);
      queue.push({ ws, dist: msg.dist === 804 ? 804 : 402, wet: msg.wet ? 1 : 0, joinedAt: Date.now() });
      send(ws, { t: 'mm_status', active: true, status: `Поиск соперника (в очереди: ${queue.length})...` });
      return;
    }
    if (msg.t === 'mm_leave') {
      removeFromQueue(ws);
      send(ws, { t: 'mm_status', active: false, status: 'Поиск отменён' });
      return;
    }

    // Прямой вызов игроку на карте или в списке
    if (msg.t === 'challenge') {
      let targetWs = null;
      for (const [w2, c2] of clients) if (c2.id === msg.to) { targetWs = w2; break; }
      if (!targetWs) { send(ws, { t: 'err', m: 'Игрок уже вышел' }); return; }
      const cid = uid('c');
      const ch = { id: cid, dk: msg.dk || 0, dist: msg.dist === 804 ? 804 : 402, wet: msg.wet ? 1 : 0 };
      challenges.set(cid, { fromWs: ws, toWs: targetWs, ...ch, ts: Date.now() });
      send(targetWs, { t: 'challenge_in', ch, from: { ...me.p, id: me.id } });
      send(ws, { t: 'challenge_sent', toNick: clients.get(targetWs)?.p?.nick || 'Игрок' });
      return;
    }
    if (msg.t === 'challenge_reply') {
      const ch = challenges.get(msg.cid);
      if (!ch) return;
      challenges.delete(msg.cid);
      if (msg.accept && clients.has(ch.fromWs)) startRoom(ch.fromWs, ws, ch);
      else send(ch.fromWs, { t: 'challenge_declined', nick: me.p?.nick || 'Игрок' });
      return;
    }

    // Синхронизация машин в заезде (без проверок)
    if (msg.t === 'race_state') {
      const room = rooms.get(msg.rid || me.roomId);
      if (!room) return;
      const oppWs = room.p1 === ws ? room.p2 : room.p1;
      send(oppWs, { t: 'race_state', s: msg.s });
      return;
    }
    if (msg.t === 'race_finish') {
      const room = rooms.get(msg.rid || me.roomId);
      if (!room) return;
      room.fin[me.id] = Number(msg.time) || 99;
      finishRoom(room);
      return;
    }
    if (msg.t === 'race_leave') {
      leaveRoom(ws);
      return;
    }

    // Кланы и чат клана
    if (msg.t === 'clan_create') {
      const tag = String(msg.tag || '').toUpperCase().slice(0, 4);
      if (tag.length < 2 || DB.clans[tag]) { send(ws, { t: 'err', m: 'Тег занят или слишком короткий' }); return; }
      const cl = {
        tag, name: String(msg.name || tag).slice(0, 18), col: msg.col || '#9e2634',
        lvl: 1, bank: 0, rep: 0, open: true, leader: me.id,
        members: [{ id: me.id, n: me.p?.nick || 'RACER', lv: me.p?.lvl || 1, on: 1 }],
        chat: []
      };
      DB.clans[tag] = cl;
      if (me.p) me.p.clan = tag;
      persistDB();
      send(ws, { t: 'clan_joined', clan: cl, chat: cl.chat });
      broadcastClans();
      broadcastPresence();
      return;
    }
    if (msg.t === 'clan_join') {
      const cl = DB.clans[String(msg.tag || '').toUpperCase()];
      if (!cl) return;
      if (!cl.members.some(m => m.id === me.id)) {
        cl.members.push({ id: me.id, n: me.p?.nick || 'RACER', lv: me.p?.lvl || 1, on: 1 });
      }
      if (me.p) me.p.clan = cl.tag;
      persistDB();
      send(ws, { t: 'clan_joined', clan: cl, chat: cl.chat || [] });
      broadcastClans();
      broadcastPresence();
      return;
    }
    if (msg.t === 'clan_donate' && me.p?.clan && DB.clans[me.p.clan]) {
      DB.clans[me.p.clan].bank = (DB.clans[me.p.clan].bank || 0) + (Number(msg.amt) || 0);
      DB.clans[me.p.clan].rep = (DB.clans[me.p.clan].rep || 0) + 8;
      persistDB();
      broadcastClans();
      return;
    }
    if (msg.t === 'clan_leave' && me.p?.clan && DB.clans[me.p.clan]) {
      const cl = DB.clans[me.p.clan];
      cl.members = (cl.members || []).filter(m => m.id !== me.id);
      me.p.clan = '';
      persistDB();
      broadcastClans();
      broadcastPresence();
      return;
    }
    if (msg.t === 'clan_chat' && me.p?.clan && DB.clans[me.p.clan]) {
      const cl = DB.clans[me.p.clan];
      const entry = { ts: Date.now(), nick: me.p.nick || 'RACER', txt: String(msg.txt || '').slice(0, 120) };
      cl.chat = cl.chat || [];
      cl.chat.push(entry);
      if (cl.chat.length > 60) cl.chat.shift();
      persistDB();
      for (const [w2, c2] of clients) {
        if (c2.p?.clan === cl.tag) send(w2, { t: 'clan_msg', entry });
      }
      return;
    }

    // Админ-подарки по сети
    if (msg.t === 'admin_gift' && msg.secret === ADMIN_SECRET && msg.gift) {
      const to = String(msg.to || '').trim().toLowerCase();
      for (const [w2, c2] of clients) {
        const nick = String(c2.p?.nick || '').toLowerCase();
        if (!to || nick === to || nick.replace(/^@/, '') === to.replace(/^@/, '')) {
          send(w2, { t: 'gift_in', gift: msg.gift });
        }
      }
    }
  });

  ws.on('close', () => {
    removeFromQueue(ws);
    leaveRoom(ws);
    clients.delete(ws);
    broadcastPresence();
  });
});

server.listen(PORT, () => console.log('Night Drag WS Server listening on port', PORT));
