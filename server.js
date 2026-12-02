'use strict';

// Запуск: npm init -y && npm i ws && node server.js
// Для бесплатного хостинга (Render / Railway / Fly.io) порт берётся из process.env.PORT
const http = require('http');
const { WebSocketServer } = require('ws');

const PORT = Number(process.env.PORT || 8080);

const server = http.createServer((req, res) => {
  res.writeHead(200, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*'
  });
  res.end(JSON.stringify({
    ok: true,
    service: 'night-drag-ws',
    online: players.size,
    clans: clans.size,
    rooms: rooms.size
  }));
});

const wss = new WebSocketServer({ server });

// Живые хранилища в памяти сервера
const players = new Map();    // id -> { ws, id, nick, lvl, elo, car, hp, col, ext, plate, clan, clanCol, loc, status, roomId, lastSeen }
const challenges = new Map(); // cid -> { id, from, to, dk, dist, wet, ts }
const rooms = new Map();      // rid -> { id, p1, p2, dk, dist, wet, startedAt }
const clans = new Map();      // TAG -> { tag, name, col, lvl, bank, rep, open, leader, officers:[], members:[{id,nick,lvl,elo,car,role}], requests:[{id,nick,lvl,elo}], chat:[] }

const send = (ws, obj) => {
  if (ws && ws.readyState === 1) {
    try { ws.send(JSON.stringify(obj)); } catch {}
  }
};

const safeStr = (v, max = 24) => String(v || '').replace(/[<>]/g, '').trim().slice(0, max);

function publicPlayer(p) {
  return {
    id: p.id,
    nick: p.nick,
    lvl: p.lvl || 1,
    elo: p.elo || 1000,
    car: p.car || 27,
    hp: p.hp || 100,
    col: p.col || 0,
    ext: p.ext || null,
    plate: p.plate || null,
    clan: p.clan || '',
    clanCol: p.clanCol || '#3b4659',
    loc: p.loc || 0,
    status: p.status || 'city'
  };
}

function publicClan(cl) {
  return {
    tag: cl.tag,
    name: cl.name,
    col: cl.col,
    lvl: cl.lvl,
    bank: cl.bank,
    rep: cl.rep,
    open: cl.open,
    leader: cl.leader,
    members: cl.members.map(m => ({
      ...m,
      on: players.has(m.id) ? 1 : 0
    })),
    requests: cl.requests.slice(0, 20)
  };
}

function broadcastPresence() {
  const list = [...players.values()].map(publicPlayer);
  const byLoc = {};
  for (const p of list) byLoc[p.loc] = (byLoc[p.loc] || 0) + 1;
  const payload = JSON.stringify({
    t: 'presence',
    total: list.length,
    byLoc,
    players: list
  });
  for (const p of players.values()) {
    if (p.ws.readyState === 1) {
      try { p.ws.send(payload); } catch {}
    }
  }
}

function broadcastClans(targetWs) {
  const list = [...clans.values()]
    .map(publicClan)
    .sort((a, b) => (b.rep - a.rep) || (b.lvl - a.lvl));
  const msg = { t: 'clans', list };
  if (targetWs) { send(targetWs, msg); return; }
  for (const p of players.values()) send(p.ws, msg);
}

function broadcastClanChat(tag, entry) {
  for (const p of players.values()) {
    if (p.clan === tag) send(p.ws, { t: 'clan_msg', tag, entry });
  }
}

let seq = 1;
wss.on('connection', ws => {
  const id = 'p' + (seq++) + '_' + Math.random().toString(36).slice(2, 6);
  const me = {
    ws, id, nick: 'RACER', lvl: 1, elo: 1000, car: 27, hp: 100, col: 0,
    ext: null, plate: null, clan: '', clanCol: '#3b4659', loc: 0, status: 'city',
    roomId: null, lastSeen: Date.now()
  };
  players.set(id, me);
  send(ws, { t: 'welcome', id });
  broadcastPresence();
  broadcastClans(ws);

  ws.on('message', raw => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }
    if (!msg || typeof msg.t !== 'string') return;
    me.lastSeen = Date.now();

    if (msg.t === 'ping') { send(ws, { t: 'pong' }); return; }

    // Обновление профиля и локации игрока
    if (msg.t === 'hello' || msg.t === 'presence') {
      const p = msg.p || msg;
      if (p.nick) me.nick = safeStr(p.nick, 18) || me.nick;
      if (p.lvl != null) me.lvl = Math.max(1, Math.min(99, Number(p.lvl) || 1));
      if (p.elo != null) me.elo = Math.max(500, Math.min(9999, Number(p.elo) || 1000));
      if (p.car != null) me.car = Math.max(0, Math.min(39, Number(p.car) || 0));
      if (p.hp != null) me.hp = Math.max(50, Math.min(5000, Number(p.hp) || 100));
      if (p.col != null) me.col = Number(p.col) || 0;
      if (p.ext) me.ext = p.ext;
      if (p.plate) me.plate = p.plate;
      if (p.clan != null) me.clan = safeStr(p.clan, 4).toUpperCase();
      if (p.clanCol) me.clanCol = safeStr(p.clanCol, 16);
      if (p.loc != null) me.loc = Math.max(0, Math.min(6, Number(p.loc) || 0));
      if (p.status) me.status = safeStr(p.status, 12);

      // Обновляем данные участника в его клане
      if (me.clan && clans.has(me.clan)) {
        const cl = clans.get(me.clan);
        const mb = cl.members.find(x => x.id === me.id || x.nick === me.nick);
        if (mb) { mb.id = me.id; mb.lvl = me.lvl; mb.elo = me.elo; mb.car = me.car; }
        send(ws, { t: 'clan_history', tag: cl.tag, chat: cl.chat.slice(-40) });
      }
      broadcastPresence();
      return;
    }

    // Вызов другого игрока на гонку
    if (msg.t === 'challenge') {
      const target = players.get(msg.to);
      if (!target || target.id === me.id) {
        send(ws, { t: 'err', m: 'Игрок не в сети' }); return;
      }
      if (target.roomId) {
        send(ws, { t: 'err', m: 'Игрок уже в заезде' }); return;
      }
      const cid = 'c' + Date.now().toString(36) + Math.floor(Math.random() * 99);
      const ch = {
        id: cid, from: me.id, to: target.id,
        dk: Number(msg.dk ?? me.loc) || 0,
        dist: Number(msg.dist) === 804 ? 804 : 402,
        wet: msg.wet ? 1 : 0,
        ts: Date.now()
      };
      challenges.set(cid, ch);
      send(target.ws, { t: 'challenge_in', ch, from: publicPlayer(me) });
      send(ws, { t: 'challenge_sent', cid, toNick: target.nick });
      return;
    }

    // Ответ на вызов
    if (msg.t === 'challenge_reply') {
      const ch = challenges.get(msg.cid);
      if (!ch || ch.to !== me.id) return;
      challenges.delete(msg.cid);
      const opp = players.get(ch.from);
      if (!opp) { send(ws, { t: 'err', m: 'Соперник вышел' }); return; }
      if (!msg.accept) {
        send(opp.ws, { t: 'challenge_declined', nick: me.nick });
        return;
      }
      const rid = 'r' + Date.now().toString(36) + Math.floor(Math.random() * 99);
      const room = { id: rid, p1: opp.id, p2: me.id, dk: ch.dk, dist: ch.dist, wet: ch.wet, startedAt: Date.now() };
      rooms.set(rid, room);
      opp.roomId = rid; me.roomId = rid;
      opp.status = 'race'; me.status = 'race';
      send(opp.ws, { t: 'race_start', rid, dk: ch.dk, dist: ch.dist, wet: ch.wet, opp: publicPlayer(me) });
      send(me.ws,  { t: 'race_start', rid, dk: ch.dk, dist: ch.dist, wet: ch.wet, opp: publicPlayer(opp) });
      broadcastPresence();
      return;
    }

    // Телеметрия гонки (~20 Гц)
    if (msg.t === 'race_state' && me.roomId) {
      const rm = rooms.get(me.roomId);
      if (!rm) return;
      const otherId = rm.p1 === me.id ? rm.p2 : rm.p1;
      const other = players.get(otherId);
      if (other) send(other.ws, { t: 'race_state', s: msg.s });
      return;
    }

    if (msg.t === 'race_leave' && me.roomId) {
      const rm = rooms.get(me.roomId);
      me.roomId = null; me.status = 'city';
      if (rm) {
        const otherId = rm.p1 === me.id ? rm.p2 : rm.p1;
        const other = players.get(otherId);
        if (other && other.roomId === rm.id) { other.roomId = null; other.status = 'city'; }
        rooms.delete(rm.id);
      }
      broadcastPresence();
      return;
    }

    // ===== КЛАНЫ И КЛАНОВЫЙ ЧАТ =====
    if (msg.t === 'clan_create') {
      const tag = safeStr(msg.tag, 4).toUpperCase().replace(/[^A-ZА-Я0-9]/g, '');
      const name = safeStr(msg.name, 20);
      if (tag.length < 2 || name.length < 3) { send(ws, { t: 'err', m: 'Неверный тег или название' }); return; }
      if (clans.has(tag)) { send(ws, { t: 'err', m: 'Тег уже занят' }); return; }
      const cl = {
        tag, name, col: safeStr(msg.col, 16) || '#8c6cf0',
        lvl: 1, bank: 0, rep: 0, open: msg.open !== false, leader: me.id,
        members: [{ id: me.id, nick: me.nick, lvl: me.lvl, elo: me.elo, car: me.car, role: 'leader' }],
        requests: [],
        chat: [{ ts: Date.now(), nick: 'СИСТЕМА', role: 'sys', txt: `Клан [${tag}] ${name} создан!` }]
      };
      clans.set(tag, cl);
      me.clan = tag; me.clanCol = cl.col;
      send(ws, { t: 'clan_joined', clan: publicClan(cl), chat: cl.chat });
      broadcastClans(); broadcastPresence();
      return;
    }

    if (msg.t === 'clan_join') {
      const tag = safeStr(msg.tag, 4).toUpperCase();
      const cl = clans.get(tag);
      if (!cl) { send(ws, { t: 'err', m: 'Клан не найден' }); return; }
      if (cl.members.some(x => x.id === me.id)) return;
      if (cl.open) {
        cl.members.push({ id: me.id, nick: me.nick, lvl: me.lvl, elo: me.elo, car: me.car, role: 'member' });
        me.clan = tag; me.clanCol = cl.col;
        const entry = { ts: Date.now(), nick: 'СИСТЕМА', role: 'sys', txt: `${me.nick} вступил в клан.` };
        cl.chat.push(entry);
        send(ws, { t: 'clan_joined', clan: publicClan(cl), chat: cl.chat.slice(-40) });
        broadcastClanChat(tag, entry);
        broadcastClans(); broadcastPresence();
      } else {
        if (!cl.requests.some(r => r.id === me.id)) {
          cl.requests.push({ id: me.id, nick: me.nick, lvl: me.lvl, elo: me.elo });
        }
        send(ws, { t: 'info', m: `Заявка в [${tag}] отправлена лидеру` });
        broadcastClans();
      }
      return;
    }

    if (msg.t === 'clan_approve') {
      const cl = clans.get(me.clan);
      if (!cl) return;
      const myM = cl.members.find(x => x.id === me.id);
      if (!myM || (myM.role !== 'leader' && myM.role !== 'officer')) return;
      const idx = cl.requests.findIndex(r => r.id === msg.targetId);
      if (idx < 0) return;
      const req = cl.requests.splice(idx, 1)[0];
      if (msg.accept) {
        const tp = players.get(req.id);
        cl.members.push({ id: req.id, nick: req.nick, lvl: req.lvl, elo: req.elo, car: tp?.car || 27, role: 'member' });
        if (tp) {
          tp.clan = cl.tag; tp.clanCol = cl.col;
          send(tp.ws, { t: 'clan_joined', clan: publicClan(cl), chat: cl.chat.slice(-40) });
        }
        const entry = { ts: Date.now(), nick: 'СИСТЕМА', role: 'sys', txt: `${req.nick} принят в клан.` };
        cl.chat.push(entry); broadcastClanChat(cl.tag, entry);
      }
      broadcastClans(); broadcastPresence();
      return;
    }

    if (msg.t === 'clan_role') {
      const cl = clans.get(me.clan);
      if (!cl || cl.leader !== me.id) return;
      const mb = cl.members.find(x => x.id === msg.targetId && x.id !== me.id);
      if (!mb) return;
      mb.role = mb.role === 'officer' ? 'member' : 'officer';
      broadcastClans();
      return;
    }

    if (msg.t === 'clan_donate') {
      const cl = clans.get(me.clan); if (!cl) return;
      const amt = Math.max(0, Math.min(10000000, Number(msg.amt) || 0));
      cl.bank += amt; cl.rep += Math.round(amt / 500);
      const entry = { ts: Date.now(), nick: 'КАЗНА', role: 'sys', txt: `${me.nick} внёс $${amt.toLocaleString('en-US')}` };
      cl.chat.push(entry); if (cl.chat.length > 60) cl.chat.shift();
      broadcastClanChat(cl.tag, entry); broadcastClans();
      return;
    }

    if (msg.t === 'clan_chat') {
      const cl = clans.get(me.clan); if (!cl) return;
      const txt = safeStr(msg.txt, 140); if (!txt) return;
      const mb = cl.members.find(x => x.id === me.id);
      const entry = { ts: Date.now(), nick: me.nick, role: mb?.role || 'member', txt };
      cl.chat.push(entry); if (cl.chat.length > 60) cl.chat.shift();
      broadcastClanChat(cl.tag, entry);
      return;
    }

    if (msg.t === 'clan_leave') {
      const cl = clans.get(me.clan);
      me.clan = ''; me.clanCol = '#3b4659';
      if (cl) {
        cl.members = cl.members.filter(x => x.id !== me.id);
        if (!cl.members.length) clans.delete(cl.tag);
        else if (cl.leader === me.id) { cl.leader = cl.members[0].id; cl.members[0].role = 'leader'; }
      }
      broadcastClans(); broadcastPresence();
      return;
    }

    // ===== АДМИН-ПОДАРОК ОНЛАЙН-ИГРОКУ =====
    if (msg.t === 'admin_gift' && msg.secret === 'ADMIN777' && msg.gift) {
      const toRaw = safeStr(msg.to, 32).toLowerCase();
      let delivered = 0;
      for (const p of players.values()) {
        const match = !toRaw || p.id === msg.to || p.nick.toLowerCase() === toRaw || p.nick.replace(/^@/, '').toLowerCase() === toRaw.replace(/^@/, '');
        if (match) { send(p.ws, { t: 'gift_in', gift: msg.gift }); delivered++; }
      }
      send(ws, { t: 'info', m: delivered ? `Подарок доставлен (${delivered})` : 'Игрок оффлайн — используй код GFT-...' });
    }
  });

  ws.on('close', () => {
    if (me.roomId) {
      const rm = rooms.get(me.roomId);
      if (rm) {
        const other = players.get(rm.p1 === me.id ? rm.p2 : rm.p1);
        if (other) { other.roomId = null; other.status = 'city'; send(other.ws, { t: 'opp_left' }); }
        rooms.delete(rm.id);
      }
    }
    players.delete(id);
    broadcastPresence();
  });
});

// Чистка просроченных вызовов (старше 45 сек)
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of challenges) if (now - v.ts > 45000) challenges.delete(k);
}, 15000);

server.listen(PORT, () => console.log(`[NIGHT DRAG WS] Listening on :${PORT}`));
