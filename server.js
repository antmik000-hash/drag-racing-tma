'use strict';

const fs = require('fs'); const path = require('path');
// === ПОСТОЯННЫЙ ОФФЛАЙН-ТОП ИГРОКОВ ===
const LB_FILE = path.join(__dirname, 'leaderboard_cache.json');
const lbStore = new Map();
try {
  if (fs.existsSync(LB_FILE)) {
    const saved = JSON.parse(fs.readFileSync(LB_FILE, 'utf8'));
    if (Array.isArray(saved)) saved.forEach(r => { if (r && r.key) lbStore.set(r.key, r); });
  }
} catch {}

let lbSaveTimer = null;
function scheduleLbSave() {
  if (lbSaveTimer) return;
  lbSaveTimer = setTimeout(() => {
    lbSaveTimer = null;
    try { fs.writeFileSync(LB_FILE, JSON.stringify([...lbStore.values()].slice(0, 500))); } catch {}
  }, 4000);
}

function recordPlayerToLeaderboard(p) {
  if (!p || !p.nick) return;
  const key = String(p.ukey || p.nick).toLowerCase();
  const prev = lbStore.get(key) || {};
  lbStore.set(key, {
    key,
    id: p.id || prev.id || key,
    nick: p.nick,
    avatar: p.avatar || prev.avatar || 'av_helmet',
    lvl: Math.max(1, Number(p.lvl) || prev.lvl || 1),
    clan: p.clan || '',
    netWorth: Math.max(0, Number(p.netWorth) || prev.netWorth || 0),
    maxHp: Math.max(0, Number(p.maxHp) || Number(p.hp) || prev.maxHp || 0),
    bestCar: p.bestCar ?? p.car ?? prev.bestCar ?? 0,
    bestCarHp: Math.max(0, Number(p.bestCarHp) || Number(p.hp) || prev.bestCarHp || 0),
    carsCount: Math.max(1, Number(p.carsCount) || prev.carsCount || 1),
    lastSeen: Date.now()
  });
  scheduleLbSave();
}

function buildOfflineLeaderboard(onlinePlayersList) {
  const onlineKeys = new Set();
  for (const p of onlinePlayersList) {
    recordPlayerToLeaderboard(p);
    onlineKeys.add(String(p.ukey || p.nick || '').toLowerCase());
  }
  const all = [...lbStore.values()].map(r => ({
    ...r,
    online: onlineKeys.has(r.key)
  }));
  return {
    byWealth: [...all].sort((a, b) => (b.netWorth || 0) - (a.netWorth || 0)).slice(0, 50),
    byHp: [...all].sort((a, b) => (b.maxHp || 0) - (a.maxHp || 0)).slice(0, 50)
  };
}
const http = require('http');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;
const startedAt = Date.now();

const server = http.createServer((req, res) => {
  res.writeHead(200, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*'
  });
  res.end(JSON.stringify({
    ok: true,
    service: 'drag-racing-street-ws',
    uptimeSec: Math.floor((Date.now() - startedAt) / 1000),
    online: clients.size,
    rooms: coopRooms.size,
    rankedPlayers: leaderboardDB.size
  }));
});

const wss = new WebSocketServer({
  server,
  maxPayload: 512 * 1024,
  perMessageDeflate: false
});

const clients = new Map();        // connId -> client
const byUserKey = new Map();      // userKey -> connId
const cloudSaves = new Map();     // userKey -> saveObj
const leaderboardDB = new Map();  // userKey -> rankRecord
const clans = new Map();          // tag -> clanObj
const friendsDB = new Map();      // userKey -> { friends: Set, incoming: Map, meta: {} }
const challenges = new Map();     // chalId -> chalObj
const raceRooms = new Map();      // raceId -> raceObj
const coopRooms = new Map();      // code -> roomObj
const mmQueue = [];

let nextId = 1;
let presenceTimer = null;

function send(ws, obj) {
  if (ws && ws.readyState === 1) {
    try { ws.send(JSON.stringify(obj)); } catch {}
  }
}

function userKeyOf(c) {
  if (c.tgId) return 'tg_' + c.tgId;
  return 'nk_' + String(c.nick || c.id).toLowerCase().replace(/^@/, '').trim();
}

function ensureFriendRec(key) {
  if (!friendsDB.has(key)) friendsDB.set(key, { friends: new Set(), incoming: new Map(), meta: {} });
  return friendsDB.get(key);
}

function updateLeaderboardEntry(c) {
  if (!c || !c.ukey || c.ukey.startsWith('tmp_')) return;
  const prev = leaderboardDB.get(c.ukey) || {};
  leaderboardDB.set(c.ukey, {
    ukey: c.ukey,
    id: c.id,
    nick: c.nick || prev.nick || 'RACER',
    avatar: c.avatar || prev.avatar || 'av_helmet',
    lvl: Math.max(1, Number(c.lvl) || prev.lvl || 1),
    elo: Math.max(800, Number(c.elo) || prev.elo || 1000),
    clan: c.clan != null ? c.clan : (prev.clan || ''),
    clanCol: c.clanCol || prev.clanCol || '#465066',
    netWorth: Math.max(0, Math.round(Number(c.netWorth) || 0)),
    maxHp: Math.max(0, Math.round(Number(c.maxHp) || Number(c.hp) || 0)),
    bestCar: c.bestCar != null ? Math.max(0, Number(c.bestCar) || 0) : Math.max(0, Number(c.car) || 0),
    bestCarHp: Math.max(0, Math.round(Number(c.bestCarHp) || Number(c.maxHp) || Number(c.hp) || 0)),
    bestCarCol: Number(c.bestCarCol ?? c.col ?? 0) || 0,
    carsCount: Math.max(1, Number(c.carsCount) || 1),
    updatedAt: Date.now()
  });
}

function buildLeaderboardPayload() {
  const all = [];
  for (const rec of leaderboardDB.values()) {
    const connId = byUserKey.get(rec.ukey);
    const online = !!(connId && clients.has(connId));
    all.push({ ...rec, id: online ? connId : '', online });
  }
  const byWealth = [...all]
    .sort((a, b) => (b.netWorth - a.netWorth) || (b.maxHp - a.maxHp))
    .slice(0, 50);
  const byHp = [...all]
    .sort((a, b) => (b.maxHp - a.maxHp) || (b.netWorth - a.netWorth))
    .slice(0, 50);
  return { t: 'lb_data', byWealth, byHp, total: all.length };
}

function applyProfileFields(c, msg) {
  if (msg.tgId) c.tgId = String(msg.tgId);
  if (msg.nick) c.nick = String(msg.nick).slice(0, 22);
  if (msg.avatar) c.avatar = String(msg.avatar).slice(0, 24);
  if (msg.lvl != null) c.lvl = Number(msg.lvl) || 1;
  if (msg.elo != null) c.elo = Number(msg.elo) || 1000;
  if (msg.car != null) c.car = Math.max(0, Number(msg.car) || 0);
  if (msg.hp != null) c.hp = Number(msg.hp) || 100;
  if (msg.w != null) c.w = Number(msg.w) || 1200;
  if (msg.col != null) c.col = Number(msg.col) || 0;
  if (msg.ext) c.ext = msg.ext;
  if (msg.plate) c.plate = msg.plate;
  if (msg.clan != null) c.clan = String(msg.clan).slice(0, 5);
  if (msg.clanCol) c.clanCol = msg.clanCol;
  if (msg.loc != null) c.loc = Number(msg.loc) || 0;
  if (msg.status) c.status = msg.status;
  if (msg.netWorth != null) c.netWorth = Math.max(0, Math.round(Number(msg.netWorth) || 0));
  if (msg.maxHp != null) c.maxHp = Math.max(0, Math.round(Number(msg.maxHp) || 0));
  if (msg.bestCar != null) c.bestCar = Math.max(0, Number(msg.bestCar) || 0);
  if (msg.bestCarHp != null) c.bestCarHp = Math.max(0, Math.round(Number(msg.bestCarHp) || 0));
  if (msg.bestCarCol != null) c.bestCarCol = Number(msg.bestCarCol) || 0;
  if (msg.carsCount != null) c.carsCount = Math.max(1, Number(msg.carsCount) || 1);
  if (Number.isFinite(msg.mx)) c.mx = msg.mx;
  if (Number.isFinite(msg.my)) c.my = msg.my;

  const newKey = userKeyOf(c);
  if (c.ukey !== newKey) {
    if (byUserKey.get(c.ukey) === c.id) byUserKey.delete(c.ukey);
    c.ukey = newKey;
    byUserKey.set(c.ukey, c.id);
  }
  updateLeaderboardEntry(c);
}

function publicProfile(c) {
  return {
    id: c.id,
    ukey: c.ukey,
    nick: c.nick || 'RACER',
    avatar: c.avatar || 'av_helmet',
    lvl: c.lvl || 1,
    elo: c.elo || 1000,
    car: Math.max(0, Number(c.car) || 0),
    hp: c.hp || 100,
    w: c.w || 1200,
    col: c.col || 0,
    ext: c.ext || {},
    plate: c.plate || null,
    clan: c.clan || '',
    clanCol: c.clanCol || '#465066',
    loc: c.loc || 0,
    status: c.status || 'map',
    netWorth: c.netWorth || 0,
    maxHp: c.maxHp || c.hp || 100,
    bestCar: c.bestCar != null ? c.bestCar : (c.car || 0),
    bestCarHp: c.bestCarHp || c.maxHp || c.hp || 100,
    bestCarCol: c.bestCarCol ?? c.col ?? 0,
    carsCount: c.carsCount || 1,
    mx: c.mx,
    my: c.my,
    roomCode: c.roomCode || ''
  };
}

function flushPresence() {
  presenceTimer = null;
  const players = [];
  const byLoc = {};
  for (const c of clients.values()) {
    players.push(publicProfile(c));
    byLoc[c.loc || 0] = (byLoc[c.loc || 0] || 0) + 1;
  }
  const clanList = [...clans.values()].map(cl => ({
    tag: cl.tag, name: cl.name, col: cl.col, lvl: cl.lvl,
    bank: cl.bank, rep: cl.rep, leader: cl.leader,
    members: [...cl.members.values()]
  }));
  const msg = JSON.stringify({ t: 'world', players, byLoc, totalOnline: clients.size, clans: clanList });
  for (const c of clients.values()) {
    if (c.ws.readyState === 1) {
      try { c.ws.send(msg); } catch {}
    }
  }
}

function broadcastPresence() {
  if (!presenceTimer) presenceTimer = setTimeout(flushPresence, 120);
}

function pushFriends(c) {
  if (!c || !c.ukey) return;
  const rec = ensureFriendRec(c.ukey);
  const friends = [];
  for (const fKey of rec.friends) {
    const fConnId = byUserKey.get(fKey);
    const fc = fConnId ? clients.get(fConnId) : null;
    if (fc) {
      friends.push({ ...publicProfile(fc), online: true });
    } else {
      const saved = rec.meta?.[fKey] || leaderboardDB.get(fKey) || {};
      friends.push({
        ukey: fKey, id: '', nick: saved.nick || fKey.replace(/^(tg_|nk_)/, ''),
        avatar: saved.avatar || 'av_helmet',
        lvl: saved.lvl || 1, elo: saved.elo || 1000,
        bestCar: saved.bestCar ?? 25, bestCarHp: saved.bestCarHp || 100,
        online: false, status: 'offline', roomCode: ''
      });
    }
  }
  const incoming = [...rec.incoming.values()];
  send(c.ws, { t: 'fr_sync', friends, incoming });
}

function notifyFriendsOf(c) {
  if (!c || !c.ukey) return;
  const rec = ensureFriendRec(c.ukey);
  for (const fKey of rec.friends) {
    const fConnId = byUserKey.get(fKey);
    const fc = fConnId ? clients.get(fConnId) : null;
    if (fc) pushFriends(fc);
  }
}

// ===== КОМНАТЫ (ГОРОД / ДРИФТ ДО 4 ИГРОКОВ) =====
function genRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 4; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return coopRooms.has(out) ? genRoomCode() : out;
}

function roomSummary(rm) {
  const members = [];
  for (const cid of rm.members) {
    const c = clients.get(cid);
    if (c) members.push({ ...publicProfile(c), score: rm.scores[cid] || 0, hp: rm.hp[cid] ?? 100, alive: rm.alive[cid] !== false });
  }
  return {
    code: rm.code, kind: rm.kind, mode: rm.mode, dk: rm.dk, host: rm.host,
    active: rm.active,
    timeLeft: rm.active ? Math.max(0, Math.round((rm.endAt - Date.now()) / 1000)) : 0,
    itId: rm.itId || '', zoneR: rm.zoneR || 900, members
  };
}

function broadcastRoom(rm, payload) {
  const raw = JSON.stringify(payload);
  for (const cid of rm.members) {
    const c = clients.get(cid);
    if (c && c.ws.readyState === 1) {
      try { c.ws.send(raw); } catch {}
    }
  }
}

function leaveCoopRoom(c) {
  if (!c.roomCode) return;
  const rm = coopRooms.get(c.roomCode);
  c.roomCode = '';
  if (!rm) return;
  rm.members.delete(c.id);
  delete rm.scores[c.id];
  delete rm.hp[c.id];
  delete rm.alive[c.id];
  if (rm.members.size === 0) {
    coopRooms.delete(rm.code);
  } else {
    if (rm.host === c.id) rm.host = [...rm.members][0];
    if (rm.itId === c.id) rm.itId = [...rm.members][0];
    broadcastRoom(rm, { t: 'room_upd', room: roomSummary(rm) });
  }
}

function startCoopRound(rm) {
  const ids = [...rm.members];
  rm.active = true;
  rm.scores = {}; rm.hp = {}; rm.alive = {};
  ids.forEach(id => { rm.scores[id] = 0; rm.hp[id] = 100; rm.alive[id] = true; });
  rm.tagLockUntil = 0;

  if (rm.kind === 'drift') { rm.mode = 'tandem'; rm.endAt = Date.now() + 90000; }
  else if (rm.mode === 'tag') { rm.itId = ids[Math.floor(Math.random() * ids.length)]; rm.endAt = Date.now() + 75000; }
  else if (rm.mode === 'knockout') { rm.zoneR = 880; rm.endAt = Date.now() + 90000; }
  else if (rm.mode === 'cops') { rm.endAt = Date.now() + 65000; }
  else { rm.active = false; rm.endAt = 0; }
  broadcastRoom(rm, { t: 'room_start', room: roomSummary(rm), srvTs: Date.now() });
}

setInterval(() => {
  const now = Date.now();
  for (const rm of coopRooms.values()) {
    if (!rm.active) continue;
    if (rm.mode === 'knockout') rm.zoneR = Math.max(160, (rm.zoneR || 880) - 4.2);
    if (rm.mode === 'tag' && rm.itId) {
      for (const cid of rm.members) if (cid !== rm.itId) rm.scores[cid] = (rm.scores[cid] || 0) + 5;
    }
    const aliveIds = [...rm.members].filter(id => rm.alive[id] !== false);
    const finished = (rm.endAt && now >= rm.endAt) || (rm.mode === 'knockout' && rm.members.size > 1 && aliveIds.length <= 1) || (rm.mode === 'cops' && aliveIds.length === 0);

    if (finished) {
      rm.active = false;
      let winnerId = '';
      if (rm.mode === 'knockout') winnerId = aliveIds[0] || '';
      else if (rm.mode === 'cops') winnerId = aliveIds.length > 0 ? 'SQUAD' : '';
      else {
        let best = -1;
        for (const cid of rm.members) if ((rm.scores[cid] || 0) > best) { best = rm.scores[cid] || 0; winnerId = cid; }
      }
      const winnerNick = winnerId === 'SQUAD' ? 'КОМАНДА ВЫРВАЛАСЬ!' : (clients.get(winnerId)?.nick || 'НИЧЬЯ');
      broadcastRoom(rm, { t: 'room_end', winnerId, winnerNick, room: roomSummary(rm) });
    } else {
      broadcastRoom(rm, { t: 'room_tick', timeLeft: Math.max(0, Math.round((rm.endAt - now) / 1000)), itId: rm.itId || '', zoneR: Math.round(rm.zoneR || 880), scores: rm.scores, hp: rm.hp, alive: rm.alive });
    }
  }
}, 500);

// ===== ГОНКИ 1 НА 1 =====
function startRaceRoom(a, b, opts) {
  const roomId = 'r_' + (nextId++);
  const startAt = Date.now() + 1600;
  const actualCarA = Math.max(0, Number(a.car) || 0);
  const actualCarB = Math.max(0, Number(b.car) || 0);

  const race = {
    id: roomId, a: a.id, b: b.id,
    dk: opts.dk || 0, dist: opts.dist || 402, wet: opts.wet ? 1 : 0,
    wagerType: opts.wagerType || 'cash', wagerAmt: Math.max(0, Number(opts.wagerAmt) || 0),
    carA: actualCarA, carB: actualCarB,
    fin: {}, resolved: false, startAt
  };
  raceRooms.set(roomId, race);
  a.raceId = roomId; b.raceId = roomId;
  a.status = 'race'; b.status = 'race';

  const profA = publicProfile(a);
  const profB = publicProfile(b);

  send(a.ws, {
    t: 'race_start', roomId, startAt, srvTs: Date.now(),
    dk: race.dk, dist: race.dist, wet: race.wet,
    wagerType: race.wagerType, wagerAmt: race.wagerAmt,
    myCar: actualCarA, opp: { ...profB, car: actualCarB }
  });
  send(b.ws, {
    t: 'race_start', roomId, startAt, srvTs: Date.now(),
    dk: race.dk, dist: race.dist, wet: race.wet,
    wagerType: race.wagerType, wagerAmt: race.wagerAmt,
    myCar: actualCarB, opp: { ...profA, car: actualCarA }
  });
  broadcastPresence();
}

function finalizeRace(race, forfeitId = null) {
  if (!race || race.resolved) return;
  race.resolved = true;
  clearTimeout(race.timer);

  const ca = clients.get(race.a);
  const cb = clients.get(race.b);
  let tA = race.fin[race.a] || 999;
  let tB = race.fin[race.b] || 999;
  if (forfeitId === race.a) tA = 9999;
  if (forfeitId === race.b) tB = 9999;

  const aWon = tA <= tB;
  if (ca) {
    ca.raceId = null; ca.status = 'map';
    send(ca.ws, {
      t: 'race_res', win: aWon, myTime: tA, oppTime: tB,
      wagerType: race.wagerType, wagerAmt: race.wagerAmt,
      wonCar: aWon && race.wagerType === 'car' ? race.carB : -1,
      lostCar: !aWon && race.wagerType === 'car' ? race.carA : -1,
      forfeit: !!forfeitId
    });
  }
  if (cb) {
    cb.raceId = null; cb.status = 'map';
    send(cb.ws, {
      t: 'race_res', win: !aWon, myTime: tB, oppTime: tA,
      wagerType: race.wagerType, wagerAmt: race.wagerAmt,
      wonCar: !aWon && race.wagerType === 'car' ? race.carA : -1,
      lostCar: aWon && race.wagerType === 'car' ? race.carB : -1,
      forfeit: !!forfeitId
    });
  }
  raceRooms.delete(race.id);
  broadcastPresence();
}

function removeFromMM(id) {
  const idx = mmQueue.findIndex(x => x.id === id);
  if (idx >= 0) mmQueue.splice(idx, 1);
}

// Очистка зависших соединений раз в 25 секунд
setInterval(() => {
  for (const c of clients.values()) {
    if (c.isAlive === false) {
      try { c.ws.terminate(); } catch {}
      continue;
    }
    c.isAlive = false;
    try { c.ws.ping(); } catch {}
  }
}, 25000);

wss.on('connection', (ws, req) => {
  // Мгновенная отправка мелких пакетов без задержки TCP Nagle
  try {
    req.socket.setNoDelay(true);
    req.socket.setKeepAlive(true, 15000);
  } catch {}

  const id = 'p_' + (nextId++);
  const c = {
    ws, id, ukey: 'tmp_' + id, nick: 'RACER_' + nextId, avatar: 'av_helmet',
    lvl: 1, elo: 1000, car: 25, hp: 110, w: 950, col: 0, loc: 0, status: 'map',
    netWorth: 0, maxHp: 110, bestCar: 25, bestCarHp: 110, bestCarCol: 0, carsCount: 1,
    roomCode: '', raceId: null, isAlive: true
  };
  clients.set(id, c);

  ws.on('pong', () => { c.isAlive = true; });
  send(ws, { t: 'hello', id, srvTs: Date.now() });

  ws.on('message', raw => {
    c.isAlive = true;
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    if (!msg || !msg.t) return;

    // Самые частые real-time пакеты обрабатываем первыми (минимальный пинг)
    if (msg.t === 'ping') { send(ws, { t: 'pong', ts: msg.ts, srv: Date.now() }); return; }

    if (msg.t === 'rstate' && c.raceId) {
      const race = raceRooms.get(c.raceId); if (!race) return;
      const opp = clients.get(race.a === c.id ? race.b : race.a);
      if (opp && opp.ws.readyState === 1) {
        try { opp.ws.send(JSON.stringify({ t: 'rstate', s: msg.s, srvTs: Date.now() })); } catch {}
      }
      return;
    }

    if (msg.t === 'pstate' && c.roomCode) {
      const rm = coopRooms.get(c.roomCode); if (!rm) return;
      if (rm.kind === 'drift' && Number.isFinite(msg.s?.score)) rm.scores[c.id] = Math.max(rm.scores[c.id] || 0, Math.round(msg.s.score));
      const pkt = JSON.stringify({ t: 'pstate', id: c.id, s: msg.s, srvTs: Date.now() });
      for (const cid of rm.members) {
        if (cid !== c.id) {
          const peer = clients.get(cid);
          if (peer && peer.ws.readyState === 1) { try { peer.ws.send(pkt); } catch {} }
        }
      }
      return;
    }

    if (msg.t === 'auth' || msg.t === 'presence') {
      applyProfileFields(c, msg);
      if (msg.t === 'auth') {
        const saved = cloudSaves.get(c.ukey);
        if (saved) send(ws, { t: 'cloud_data', save: saved });
        send(ws, buildLeaderboardPayload());
        pushFriends(c);
        notifyFriendsOf(c);
      }
      broadcastPresence();
      return;
    }

    if (msg.t === 'lb_req') {
      if (msg.profile) applyProfileFields(c, msg.profile);
      send(ws, buildLeaderboardPayload());
      return;
    }

    if (msg.t === 'cloud_save' && msg.save && typeof msg.save === 'object') {
      cloudSaves.set(c.ukey, msg.save);
      if (msg.meta) applyProfileFields(c, msg.meta);
      return;
    }

    if (msg.t === 'fr_add') {
      const q = String(msg.query || '').trim().toLowerCase().replace(/^@/, '');
      if (!q) return;
      let target = null;
      for (const other of clients.values()) {
        if (other.id === c.id) continue;
        const on = String(other.nick || '').toLowerCase().replace(/^@/, '');
        if (other.id === q || other.ukey === q || on === q || on.includes(q)) { target = other; break; }
      }
      if (!target) { send(ws, { t: 'toast', msg: 'ИГРОК НЕ НАЙДЕН В ОНЛАЙНЕ' }); return; }
      const myRec = ensureFriendRec(c.ukey);
      if (myRec.friends.has(target.ukey)) { send(ws, { t: 'toast', msg: 'УЖЕ В ДРУЗЬЯХ' }); return; }
      const tgtRec = ensureFriendRec(target.ukey);
      tgtRec.incoming.set(c.ukey, { ukey: c.ukey, id: c.id, nick: c.nick, avatar: c.avatar, lvl: c.lvl, elo: c.elo });
      send(ws, { t: 'toast', msg: 'ЗАЯВКА ОТПРАВЛЕНА: ' + target.nick });
      send(target.ws, { t: 'fr_req_in', from: publicProfile(c) });
      pushFriends(target);
      return;
    }

    if (msg.t === 'fr_rep') {
      const fromKey = String(msg.fromKey || '');
      const myRec = ensureFriendRec(c.ukey);
      const reqItem = myRec.incoming.get(fromKey);
      myRec.incoming.delete(fromKey);
      if (msg.ok && fromKey) {
        myRec.friends.add(fromKey);
        myRec.meta = myRec.meta || {};
        if (reqItem) myRec.meta[fromKey] = { nick: reqItem.nick, avatar: reqItem.avatar || 'av_helmet', lvl: reqItem.lvl, elo: reqItem.elo };
        const otherRec = ensureFriendRec(fromKey);
        otherRec.friends.add(c.ukey);
        otherRec.meta = otherRec.meta || {};
        otherRec.meta[c.ukey] = { nick: c.nick, avatar: c.avatar || 'av_helmet', lvl: c.lvl, elo: c.elo };
        const fCid = byUserKey.get(fromKey);
        const fc = fCid ? clients.get(fCid) : null;
        if (fc) { send(fc.ws, { t: 'toast', msg: c.nick + ' ПРИНЯЛ ЗАЯВКУ В ДРУЗЬЯ!' }); pushFriends(fc); }
      }
      pushFriends(c);
      return;
    }

    if (msg.t === 'fr_del') {
      const fKey = String(msg.key || '');
      ensureFriendRec(c.ukey).friends.delete(fKey);
      ensureFriendRec(fKey).friends.delete(c.ukey);
      pushFriends(c);
      const fCid = byUserKey.get(fKey);
      if (fCid && clients.get(fCid)) pushFriends(clients.get(fCid));
      return;
    }

    if (msg.t === 'chal') {
      if (msg.profile) applyProfileFields(c, msg.profile);
      const target = clients.get(msg.to) || (byUserKey.get(msg.to) ? clients.get(byUserKey.get(msg.to)) : null);
      if (!target || target.id === c.id) { send(ws, { t: 'toast', msg: 'ИГРОК СЕЙЧАС НЕ В СЕТИ' }); return; }
      if (target.raceId) { send(ws, { t: 'toast', msg: 'ИГРОК УЖЕ В ЗАЕЗДЕ' }); return; }
      const chId = 'ch_' + (nextId++);
      const ch = {
        id: chId, from: c.id, to: target.id,
        dk: Number(msg.dk) || 0, dist: Number(msg.dist) === 804 ? 804 : 402, wet: msg.wet ? 1 : 0,
        wagerType: msg.wagerType === 'car' ? 'car' : 'cash',
        wagerAmt: Math.max(0, Math.round(Number(msg.wagerAmt) || 0)),
        ts: Date.now()
      };
      challenges.set(chId, ch);
      setTimeout(() => challenges.delete(chId), 45000);
      send(target.ws, { t: 'chal_in', ch, from: publicProfile(c) });
      send(ws, { t: 'chal_sent', ch, toNick: target.nick });
      return;
    }

    if (msg.t === 'chal_rep') {
      if (msg.profile) applyProfileFields(c, msg.profile);
      const ch = challenges.get(msg.id);
      if (!ch || ch.to !== c.id) return;
      challenges.delete(ch.id);
      const fromC = clients.get(ch.from);
      if (!fromC) { send(ws, { t: 'toast', msg: 'СОПЕРНИК ВЫШЕЛ ИЗ СЕТИ' }); return; }
      if (!msg.ok) { send(fromC.ws, { t: 'toast', msg: c.nick + ' ОТКЛОНИЛ ВЫЗОВ' }); return; }
      leaveCoopRoom(fromC);
      leaveCoopRoom(c);
      startRaceRoom(fromC, c, ch);
      return;
    }

    if (msg.t === 'rfin' && c.raceId) {
      const race = raceRooms.get(c.raceId); if (!race || race.resolved) return;
      race.fin[c.id] = Number(msg.time) || 99;
      if (race.fin[race.a] != null && race.fin[race.b] != null) finalizeRace(race);
      else if (!race.timer) race.timer = setTimeout(() => finalizeRace(race), 8000);
      return;
    }

    if (msg.t === 'rleave' && c.raceId) {
      const race = raceRooms.get(c.raceId);
      if (race && !race.resolved) finalizeRace(race, c.id);
      c.raceId = null;
      return;
    }

    if (msg.t === 'mm_join') {
      if (msg.profile) applyProfileFields(c, msg.profile);
      removeFromMM(c.id);
      const item = { id: c.id, lvl: c.lvl, dist: msg.dist || 402, wet: msg.wet ? 1 : 0, ts: Date.now() };
      const oppIdx = mmQueue.findIndex(x => x.id !== c.id && clients.has(x.id) && !clients.get(x.id).raceId);
      if (oppIdx >= 0) {
        const oppItem = mmQueue.splice(oppIdx, 1)[0];
        const oppC = clients.get(oppItem.id);
        leaveCoopRoom(c); leaveCoopRoom(oppC);
        startRaceRoom(oppC, c, { dk: c.loc || 0, dist: item.dist, wet: item.wet, wagerType: 'cash', wagerAmt: 0 });
      } else {
        mmQueue.push(item);
        send(ws, { t: 'mm_wait', pos: mmQueue.length });
      }
      return;
    }

    if (msg.t === 'mm_leave') { removeFromMM(c.id); return; }

    if (msg.t === 'room_create') {
      if (msg.profile) applyProfileFields(c, msg.profile);
      leaveCoopRoom(c);
      const code = genRoomCode();
      const kind = msg.kind === 'drift' ? 'drift' : 'city';
      const mode = kind === 'drift' ? 'tandem' : (msg.mode || 'free');
      const rm = { code, kind, mode, dk: Number(msg.dk) || 0, host: c.id, members: new Set([c.id]), active: false, endAt: 0, itId: '', zoneR: 880, scores: { [c.id]: 0 }, hp: { [c.id]: 100 }, alive: { [c.id]: true } };
      coopRooms.set(code, rm);
      c.roomCode = code; c.status = kind;
      send(ws, { t: 'room_joined', room: roomSummary(rm), srvTs: Date.now() });
      broadcastPresence();
      return;
    }

    if (msg.t === 'room_join') {
      if (msg.profile) applyProfileFields(c, msg.profile);
      const code = String(msg.code || '').toUpperCase().trim();
      const rm = coopRooms.get(code);
      if (!rm) { send(ws, { t: 'toast', msg: 'КОМНАТА НЕ НАЙДЕНА' }); return; }
      if (rm.members.size >= 4 && !rm.members.has(c.id)) { send(ws, { t: 'toast', msg: 'КОМНАТА ЗАПОЛНЕНА (4/4)' }); return; }
      leaveCoopRoom(c);
      rm.members.add(c.id);
      rm.scores[c.id] = 0; rm.hp[c.id] = 100; rm.alive[c.id] = true;
      c.roomCode = code; c.status = rm.kind;
      send(ws, { t: 'room_joined', room: roomSummary(rm), srvTs: Date.now() });
      broadcastRoom(rm, { t: 'room_upd', room: roomSummary(rm) });
      broadcastPresence();
      return;
    }

    if (msg.t === 'room_leave') { leaveCoopRoom(c); c.status = 'map'; broadcastPresence(); return; }
    if (msg.t === 'room_list') { send(ws, { t: 'room_list', rooms: [...coopRooms.values()].filter(r => r.members.size < 4).map(r => roomSummary(r)) }); return; }
    if (msg.t === 'room_invite' && c.roomCode) {
      const rm = coopRooms.get(c.roomCode);
      const target = clients.get(msg.to) || (byUserKey.get(msg.to) ? clients.get(byUserKey.get(msg.to)) : null);
      if (!rm || !target) { send(ws, { t: 'toast', msg: 'ИГРОК НЕ В СЕТИ' }); return; }
      send(target.ws, { t: 'room_inv_in', code: rm.code, kind: rm.kind, mode: rm.mode, dk: rm.dk, from: publicProfile(c) });
      send(ws, { t: 'toast', msg: 'ПРИГЛАШЕНИЕ ОТПРАВЛЕНО: ' + target.nick });
      return;
    }
    if (msg.t === 'room_mode' && c.roomCode) { const rm = coopRooms.get(c.roomCode); if (rm && rm.host === c.id) { rm.mode = String(msg.mode || 'free'); rm.active = false; broadcastRoom(rm, { t: 'room_upd', room: roomSummary(rm) }); } return; }
    if (msg.t === 'room_start' && c.roomCode) { const rm = coopRooms.get(c.roomCode); if (rm && rm.host === c.id) startCoopRound(rm); return; }

    if (msg.t === 'room_event' && c.roomCode) {
      const rm = coopRooms.get(c.roomCode); if (!rm || !rm.active) return;
      const now = Date.now();
      if (msg.ev === 'tag' && rm.mode === 'tag' && rm.itId === c.id && now > (rm.tagLockUntil || 0)) {
        if (rm.members.has(msg.targetId)) { rm.itId = msg.targetId; rm.tagLockUntil = now + 2200; broadcastRoom(rm, { t: 'room_notice', msg: (clients.get(msg.targetId)?.nick || 'ИГРОК') + ' ТЕПЕРЬ ВОДА!', itId: rm.itId }); }
      } else if (msg.ev === 'ko_hit' && rm.mode === 'knockout') {
        const tid = msg.targetId;
        if (rm.members.has(tid) && rm.alive[tid] !== false) { rm.hp[tid] = Math.max(0, (rm.hp[tid] ?? 100) - Math.min(30, Number(msg.dmg) || 12)); if (rm.hp[tid] <= 0) { rm.alive[tid] = false; broadcastRoom(rm, { t: 'room_notice', msg: (clients.get(tid)?.nick || 'ИГРОК') + ' ВЫБЫЛ!' }); } }
      } else if (msg.ev === 'ko_out' && rm.mode === 'knockout') {
        rm.hp[c.id] = Math.max(0, (rm.hp[c.id] ?? 100) - 8);
        if (rm.hp[c.id] <= 0 && rm.alive[c.id] !== false) { rm.alive[c.id] = false; broadcastRoom(rm, { t: 'room_notice', msg: c.nick + ' ВЫБЫЛ ЗА ЗОНОЙ!' }); }
      } else if (msg.ev === 'busted' && rm.mode === 'cops') {
        if (rm.alive[c.id] !== false) { rm.alive[c.id] = false; broadcastRoom(rm, { t: 'room_notice', msg: c.nick + ' ПОЙМАН ПОЛИЦИЕЙ!' }); }
      }
      return;
    }

    if (msg.t === 'clan_act') {
      const a = msg.act;
      if (a === 'create' && msg.tag && msg.name) {
        const tag = String(msg.tag).toUpperCase().slice(0, 4);
        if (!clans.has(tag)) {
          const cl = { tag, name: String(msg.name).slice(0, 18), col: msg.col || '#9e2634', lvl: 1, bank: 0, rep: 0, leader: c.id, members: new Map(), chat: [] };
          cl.members.set(c.id, { id: c.id, nick: c.nick, lvl: c.lvl, on: true });
          clans.set(tag, cl); c.clan = tag; c.clanCol = cl.col;
          updateLeaderboardEntry(c);
          send(ws, { t: 'clan_joined', clan: { tag: cl.tag, name: cl.name, col: cl.col, lvl: cl.lvl, bank: cl.bank, rep: cl.rep, leader: cl.leader, members: [...cl.members.values()] } });
          broadcastPresence();
        }
      } else if (a === 'join' && msg.tag && clans.has(msg.tag)) {
        const cl = clans.get(msg.tag); cl.members.set(c.id, { id: c.id, nick: c.nick, lvl: c.lvl, on: true }); c.clan = cl.tag; c.clanCol = cl.col;
        updateLeaderboardEntry(c);
        send(ws, { t: 'clan_joined', clan: { tag: cl.tag, name: cl.name, col: cl.col, lvl: cl.lvl, bank: cl.bank, rep: cl.rep, leader: cl.leader, members: [...cl.members.values()] } });
        broadcastPresence();
      } else if (a === 'leave' && c.clan && clans.has(c.clan)) {
        clans.get(c.clan).members.delete(c.id); c.clan = ''; updateLeaderboardEntry(c); broadcastPresence();
      } else if (a === 'donate' && c.clan && clans.has(c.clan)) {
        const cl = clans.get(c.clan); cl.bank += Math.max(0, Number(msg.amt) || 0); cl.rep += 8; broadcastPresence();
      }
      return;
    }

    if (msg.t === 'clan_chat' && c.clan && clans.has(c.clan)) {
      const cl = clans.get(c.clan), item = { nick: c.nick, txt: String(msg.txt || '').slice(0, 120), ts: Date.now() };
      cl.chat.push(item); if (cl.chat.length > 40) cl.chat.shift();
      for (const cid of cl.members.keys()) { const mc = clients.get(cid); if (mc) send(mc.ws, { t: 'clan_chat', item }); }
      return;
    }

    if (msg.t === 'admin_gift' && msg.gift) {
      const to = String(msg.to || '').toLowerCase().replace(/^@/, '');
      for (const other of clients.values()) {
        const on = String(other.nick || '').toLowerCase().replace(/^@/, '');
        if (!to || on === to) send(other.ws, { t: 'gift', gift: msg.gift });
      }
    }
  });

  ws.on('close', () => {
    removeFromMM(id);
    leaveCoopRoom(c);
    if (c.raceId) { const race = raceRooms.get(c.raceId); if (race && !race.resolved) finalizeRace(race, id); }
    if (byUserKey.get(c.ukey) === id) byUserKey.delete(c.ukey);
    clients.delete(id);
    notifyFriendsOf(c);
    broadcastPresence();
  });
});

server.listen(PORT, () => console.log('Drag Racing Street WS Server listening on :' + PORT));
