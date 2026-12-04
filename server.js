'use strict';

const fs = require('fs');
const path = require('path');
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
const LB_FILE = path.join(__dirname, 'leaderboard_cache.json');
try {
  if (fs.existsSync(LB_FILE)) {
    const savedLb = JSON.parse(fs.readFileSync(LB_FILE, 'utf8'));
    if (Array.isArray(savedLb)) {
      for (const r of savedLb) {
        if (!r || !r.ukey) continue;
        const isJunk = /^racer(_\d+)?$/i.test(String(r.nick || '').trim()) && (r.netWorth || 0) <= 0 && (r.maxHp || 0) <= 130;
        if (!isJunk) leaderboardDB.set(r.ukey, r);
      }
    }
  }
} catch {}

let lbSaveTimer = null;
function scheduleLbSave() {
  if (lbSaveTimer) return;
  lbSaveTimer = setTimeout(() => {
    lbSaveTimer = null;
    try {
      const list = [...leaderboardDB.values()]
        .sort((a, b) => (b.netWorth || 0) - (a.netWorth || 0))
        .slice(0, 500);
      fs.writeFileSync(LB_FILE, JSON.stringify(list));
    } catch {}
  }, 3000);
}
const clans = new Map();          // tag -> clanObj
const CLANS_FILE = path.join(__dirname, 'clans_cache.json');
const territories = new Map();    // dk (0..7) -> { dk, ownerKey, ownerNick, ownerClan, ownerClanCol, hp, bestTime, car, col, capturedAt }
const TERR_FILE = path.join(__dirname, 'territories_cache.json');
const houses = new Map();         // plotId (plot_1..plot_500) -> { plotId, plotNo, cls, ownerKey, ownerNick, ownerClan, ownerClanCol, boughtAt }
const HOUSES_FILE = path.join(__dirname, 'houses_cache.json');

try {
  if (fs.existsSync(CLANS_FILE)) {
    const savedClans = JSON.parse(fs.readFileSync(CLANS_FILE, 'utf8'));
    if (Array.isArray(savedClans)) {
      for (const cl of savedClans) {
        if (!cl || !cl.tag) continue;
        const mMap = new Map();
        (cl.members || []).forEach(m => { if (m && (m.ukey || m.id)) mMap.set(m.ukey || m.id, { ...m, on: false }); });
        clans.set(cl.tag, {
          tag: cl.tag, name: cl.name || cl.tag, col: cl.col || '#9e2634',
          lvl: Math.max(1, Number(cl.lvl) || 1),
          bank: Math.max(0, Number(cl.bank) || 0),
          rep: Math.max(0, Number(cl.rep) || 0),
          leader: cl.leader || '', leaderNick: cl.leaderNick || '',
          members: mMap, chat: Array.isArray(cl.chat) ? cl.chat.slice(-30) : []
        });
      }
    }
  }
} catch {}

try {
  if (fs.existsSync(TERR_FILE)) {
    const savedTerr = JSON.parse(fs.readFileSync(TERR_FILE, 'utf8'));
    if (Array.isArray(savedTerr)) {
      for (const t of savedTerr) {
        if (t && Number.isInteger(t.dk) && t.dk >= 0 && t.dk <= 7 && t.ownerKey) {
          territories.set(t.dk, t);
        }
      }
    }
  }
} catch {}

let clansSaveTimer = null;
function scheduleClansSave() {
  if (clansSaveTimer) return;
  clansSaveTimer = setTimeout(() => {
    clansSaveTimer = null;
    try {
      const arr = [...clans.values()].map(cl => ({
        tag: cl.tag, name: cl.name, col: cl.col, lvl: cl.lvl,
        bank: cl.bank, rep: cl.rep, leader: cl.leader, leaderNick: cl.leaderNick,
        members: [...cl.members.values()], chat: (cl.chat || []).slice(-30)
      }));
      fs.writeFileSync(CLANS_FILE, JSON.stringify(arr));
    } catch {}
  }, 2500);
}

let terrSaveTimer = null;
function scheduleTerrSave() {
  if (terrSaveTimer) return;
  terrSaveTimer = setTimeout(() => {
    terrSaveTimer = null;
    try { fs.writeFileSync(TERR_FILE, JSON.stringify([...territories.values()])); } catch {}
  }, 1500);
}

try {
  if (fs.existsSync(HOUSES_FILE)) {
    const savedHouses = JSON.parse(fs.readFileSync(HOUSES_FILE, 'utf8'));
    if (Array.isArray(savedHouses)) {
      for (const h of savedHouses) {
        if (h && h.plotId && h.ownerNick) houses.set(String(h.plotId), h);
      }
    }
  }
} catch {}

let housesSaveTimer = null;
function scheduleHousesSave() {
  if (housesSaveTimer) return;
  housesSaveTimer = setTimeout(() => {
    housesSaveTimer = null;
    try { fs.writeFileSync(HOUSES_FILE, JSON.stringify([...houses.values()])); } catch {}
  }, 1500);
}

function getHousesObj() {
  const out = {};
  for (const [plotId, rec] of houses.entries()) {
    const connId = byUserKey.get(rec.ownerKey);
    out[plotId] = { ...rec, online: !!(connId && clients.has(connId)) };
  }
  return out;
}

function getTerritoriesObj(includeGhost = true) {
  const out = {};
  for (const [dk, rec] of territories.entries()) {
    const connId = byUserKey.get(rec.ownerKey);
    const hasGhost = Array.isArray(rec.ghost) && rec.ghost.length >= 2;
    if (includeGhost) {
      out[dk] = { ...rec, hasGhost, online: !!(connId && clients.has(connId)) };
    } else {
      const { ghost, ...lite } = rec;
      out[dk] = { ...lite, hasGhost, online: !!(connId && clients.has(connId)) };
    }
  }
  return out;
}

function sanitizeGhost(raw) {
  if (!Array.isArray(raw) || raw.length < 2) return [];
  const out = [];
  const lim = Math.min(420, raw.length);
  for (let i = 0; i < lim; i++) {
    const s = raw[i];
    if (!Array.isArray(s) || s.length < 3) continue;
    out.push([
      Math.max(0, Math.min(60000, Math.round(Number(s[0]) || 0))),
      Math.max(0, Math.min(12000, Math.round(Number(s[1]) || 0))),
      Math.max(0, Math.min(3000, Math.round(Number(s[2]) || 0))),
      Math.round(Number(s[3]) || 0)
    ]);
  }
  return out;
}

function buildClanList() {
  const terrByClan = {};
  for (const t of territories.values()) {
    if (t.ownerClan) terrByClan[t.ownerClan] = (terrByClan[t.ownerClan] || 0) + 1;
  }
  return [...clans.values()].map(cl => {
    const mems = [...cl.members.values()].map(m => {
      const k = m.ukey || m.id;
      const cid = byUserKey.get(k);
      const liveC = cid ? clients.get(cid) : (clients.get(m.id) || null);
      return {
        id: liveC ? liveC.id : (m.id || ''),
        ukey: k,
        nick: liveC ? liveC.nick : (m.nick || 'RACER'),
        lvl: liveC ? liveC.lvl : (m.lvl || 1),
        on: !!liveC
      };
    });
    const terrCount = terrByClan[cl.tag] || 0;
    const score = terrCount * 250 + (cl.rep || 0) + Math.floor((cl.bank || 0) / 25000);
    return {
      tag: cl.tag, name: cl.name, col: cl.col, lvl: cl.lvl || 1,
      bank: cl.bank || 0, rep: cl.rep || 0,
      terrCount, score,
      leader: cl.leader || '', leaderNick: cl.leaderNick || (mems[0]?.nick || ''),
      onlineCount: mems.filter(x => x.on).length,
      membersCount: Math.max(1, mems.length),
      members: mems
    };
  }).sort((a, b) => b.score - a.score || b.rep - a.rep || b.bank - a.bank);
}

function ensureClanRecordForPlayer(c, extra = {}) {
  const tag = String(extra.tag || c.clan || '').toUpperCase().trim().slice(0, 5);
  if (!tag || !c || !c.ukey || c.ukey.startsWith('tmp_')) return null;
  let cl = clans.get(tag);
  if (!cl) {
    cl = {
      tag,
      name: String(extra.name || tag).slice(0, 20),
      col: extra.col || c.clanCol || '#9e2634',
      lvl: Math.max(1, Number(extra.lvl) || 1),
      bank: Math.max(0, Number(extra.bank) || 0),
      rep: Math.max(0, Number(extra.rep) || 0),
      leader: c.ukey,
      leaderNick: c.nick || 'RACER',
      members: new Map(),
      chat: []
    };
    clans.set(tag, cl);
  } else {
    if (extra.name && cl.name === cl.tag) cl.name = String(extra.name).slice(0, 20);
    if (extra.col) cl.col = extra.col;
    if (Number(extra.bank) > cl.bank) cl.bank = Math.round(Number(extra.bank));
    if (Number(extra.rep) > cl.rep) cl.rep = Math.round(Number(extra.rep));
    if (Number(extra.lvl) > cl.lvl) cl.lvl = Math.round(Number(extra.lvl));
  }
  cl.members.set(c.ukey, { ukey: c.ukey, id: c.id, nick: c.nick || 'RACER', lvl: c.lvl || 1, on: true });
  c.clan = tag;
  c.clanCol = cl.col;
  scheduleClansSave();
  return cl;
}

function broadcastGlobal(payload) {
  const raw = JSON.stringify(payload);
  for (const cl of clients.values()) {
    if (cl.ws && cl.ws.readyState === 1) {
      try { cl.ws.send(raw); } catch {}
    }
  }
}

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

function isJunkRacer(nick, netWorth, maxHp) {
  return /^racer(_\d+)?$/i.test(String(nick || '').trim()) && (Number(netWorth) || 0) <= 0 && (Number(maxHp) || 0) <= 130;
}

// Базовый список уличных легенд (чтобы Топ не оставался пустым после перезапуска Render!)
const SEED_LEADERBOARD = [
  { ukey: 'seed_voron',  nick: 'Ворон_Синдикат', clan: 'SYND', clanCol: '#d13b4c', lvl: 12, elo: 1840, netWorth: 4850000000, maxHp: 5200, bestCar: 38, bestCarHp: 5200, bestCarCol: 8, carsCount: 24 },
  { ukey: 'seed_razor',  nick: 'Razor_99',       clan: 'APEX', clanCol: '#e5a443', lvl: 11, elo: 1710, netWorth: 1920000000, maxHp: 3850, bestCar: 36, bestCarHp: 3850, bestCarCol: 2, carsCount: 18 },
  { ukey: 'seed_kira',   nick: 'Кира_GT',        clan: 'JDM',  clanCol: '#4da3ff', lvl: 10, elo: 1590, netWorth: 640000000,  maxHp: 2450, bestCar: 34, bestCarHp: 2450, bestCarCol: 5, carsCount: 14 },
  { ukey: 'seed_maks',   nick: 'Макс_Стрип',     clan: 'DRAG', clanCol: '#3cc47c', lvl: 9,  elo: 1480, netWorth: 285000000,  maxHp: 1780, bestCar: 30, bestCarHp: 1780, bestCarCol: 0, carsCount: 11 },
  { ukey: 'seed_valera', nick: 'Валера_Дизель',  clan: 'TURB', clanCol: '#d13b4c', lvl: 9,  elo: 1410, netWorth: 142000000,  maxHp: 1320, bestCar: 26, bestCarHp: 1320, bestCarCol: 7, carsCount: 9 },
  { ukey: 'seed_moryak', nick: 'Моряк_Порт',     clan: 'DOCK', clanCol: '#4da3ff', lvl: 8,  elo: 1340, netWorth: 68000000,   maxHp: 960,  bestCar: 22, bestCarHp: 960,  bestCarCol: 4, carsCount: 7 },
  { ukey: 'seed_sneg',   nick: 'Снежный_Барс',   clan: 'ICE',  clanCol: '#7db4e8', lvl: 8,  elo: 1290, netWorth: 34000000,   maxHp: 780,  bestCar: 18, bestCarHp: 780,  bestCarCol: 1, carsCount: 6 },
  { ukey: 'seed_korsh',  nick: 'Коршун_Центр',   clan: 'CNTR', clanCol: '#e5a443', lvl: 7,  elo: 1220, netWorth: 14500000,   maxHp: 580,  bestCar: 14, bestCarHp: 580,  bestCarCol: 3, carsCount: 5 },
  { ukey: 'seed_artem',  nick: 'Артём_Буст',     clan: 'JDM',  clanCol: '#4da3ff', lvl: 6,  elo: 1160, netWorth: 6200000,    maxHp: 440,  bestCar: 10, bestCarHp: 440,  bestCarCol: 6, carsCount: 4 },
  { ukey: 'seed_lera',   nick: 'Лера_VTEC',      clan: 'VTEC', clanCol: '#8a6fe8', lvl: 5,  elo: 1110, netWorth: 2400000,    maxHp: 340,  bestCar: 6,  bestCarHp: 340,  bestCarCol: 2, carsCount: 3 }
];

function updateLeaderboardEntry(c) {
  if (!c || !c.ukey || c.ukey.startsWith('tmp_')) return;
  const nw = Math.max(0, Math.round(Number(c.netWorth) || 0));
  const incomingBestHp = Math.max(0, Math.round(Number(c.bestCarHp) || Number(c.maxHp) || Number(c.hp) || 0));
  if (isJunkRacer(c.nick, nw, incomingBestHp)) return;
  const prev = leaderboardDB.get(c.ukey) || {};

  // Актуализируем состояние и РЕАЛЬНУЮ лучшую машину игрока (не замораживая старый индекс машины!)
  const realNw = nw > 0 ? nw : (prev.netWorth || 0);
  const hasRealCar = c.bestCar != null && incomingBestHp > 0;
  const finalBestCar = hasRealCar ? Math.max(0, Number(c.bestCar) || 0) : (prev.bestCar ?? Math.max(0, Number(c.car) || 0));
  const finalBestHp = hasRealCar ? incomingBestHp : Math.max(incomingBestHp, prev.maxHp || 0);
  const finalBestCol = hasRealCar
    ? (Number(c.bestCarCol ?? c.col ?? 0) || 0)
    : (Number(prev.bestCarCol ?? c.col ?? 0) || 0);

  leaderboardDB.set(c.ukey, {
    ukey: c.ukey,
    id: c.id,
    nick: c.nick || prev.nick || 'RACER',
    avatar: c.avatar || prev.avatar || 'av_helmet',
    lvl: Math.max(1, Number(c.lvl) || prev.lvl || 1),
    elo: Math.max(800, Number(c.elo) || prev.elo || 1000),
    clan: c.clan != null ? c.clan : (prev.clan || ''),
    clanCol: c.clanCol || prev.clanCol || '#465066',
    netWorth: realNw,
    maxHp: finalBestHp,
    bestCar: finalBestCar,
    bestCarHp: finalBestHp,
    bestCarCol: finalBestCol,
    carsCount: Math.max(1, Number(c.carsCount) || prev.carsCount || 1),
    updatedAt: Date.now()
  });
  scheduleLbSave();
}

function buildLeaderboardPayload() {
  const all = [];
  const seenKeys = new Set();
  for (const rec of leaderboardDB.values()) {
    const connId = byUserKey.get(rec.ukey);
    const online = !!(connId && clients.has(connId));
    seenKeys.add(rec.ukey);
    all.push({ ...rec, id: online ? connId : '', online });
  }
  // Добавляем уличных легенд, если реальных записей меньше 15 (чтобы таблица Топа всегда была живой!)
  if (all.length < 15) {
    for (const sr of SEED_LEADERBOARD) {
      if (seenKeys.has(sr.ukey)) continue;
      all.push({ ...sr, id: '', avatar: 'av_helmet', online: false, isSeed: true });
    }
  }
  const byWealth = [...all].sort((a, b) => (b.netWorth || 0) - (a.netWorth || 0)).slice(0, 50);
  const byHp = [...all].sort((a, b) => (b.maxHp || 0) - (a.maxHp || 0)).slice(0, 50);
  return { t: 'lb_data', byWealth, byHp };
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
    const oldCid = byUserKey.get(newKey);
    if (oldCid && oldCid !== c.id && clients.has(oldCid)) {
      const stale = clients.get(oldCid);
      clients.delete(oldCid);
      try { stale.ws.terminate(); } catch {}
    }
    c.ukey = newKey;
    byUserKey.set(c.ukey, c.id);
  }
  if (c.clan) ensureClanRecordForPlayer(c, { tag: c.clan, name: msg.clanName, col: c.clanCol, bank: msg.clanBank, rep: msg.clanRep, lvl: msg.clanLvl });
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
    if (c.ukey && c.ukey.startsWith('tmp_')) continue;
    players.push(publicProfile(c));
    byLoc[c.loc || 0] = (byLoc[c.loc || 0] || 0) + 1;
  }
  const clanList = buildClanList();
  const msg = JSON.stringify({ t: 'world', players, byLoc, totalOnline: clients.size, clans: clanList, territories: getTerritoriesObj(false) });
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

// ===== ГОНКИ 1 НА 1 (НАДЁЖНЫЙ СТАРТ ДЛЯ ОБОИХ ИГРОКОВ С UKEY-РЕЗЕРВОМ И ACK-ПОВТОРОМ) =====
function resolveLiveClient(connId, ukey) {
  let cl = connId ? clients.get(connId) : null;
  if (cl && cl.ws && cl.ws.readyState === 1) return cl;
  if (ukey) {
    const cid = byUserKey.get(ukey);
    cl = cid ? clients.get(cid) : null;
    if (cl && cl.ws && cl.ws.readyState === 1) return cl;
  }
  return null;
}

function startRaceRoom(a, b, opts) {
  const roomId = 'r_' + (nextId++);
  const startAt = Date.now() + 1700;
  const actualCarA = Math.max(0, Number(a.car) || 0);
  const actualCarB = Math.max(0, Number(b.car) || 0);
  const safeDk = Math.max(0, Math.min(7, Number(opts.dk) || 0));

  const profA = publicProfile(a);
  const profB = publicProfile(b);

  const payloadA = {
    t: 'race_start', roomId, startAt, srvTs: Date.now(),
    dk: safeDk, dist: opts.dist === 804 ? 804 : 402, wet: opts.wet ? 1 : 0,
    wagerType: opts.wagerType || 'cash', wagerAmt: Math.max(0, Number(opts.wagerAmt) || 0),
    myCar: actualCarA, opp: { ...profB, car: actualCarB }
  };
  const payloadB = {
    t: 'race_start', roomId, startAt, srvTs: Date.now(),
    dk: safeDk, dist: opts.dist === 804 ? 804 : 402, wet: opts.wet ? 1 : 0,
    wagerType: opts.wagerType || 'cash', wagerAmt: Math.max(0, Number(opts.wagerAmt) || 0),
    myCar: actualCarB, opp: { ...profA, car: actualCarA }
  };

  const race = {
    id: roomId, a: a.id, b: b.id, aUkey: a.ukey, bUkey: b.ukey,
    dk: safeDk, dist: payloadA.dist, wet: payloadA.wet,
    wagerType: payloadA.wagerType, wagerAmt: payloadA.wagerAmt,
    carA: actualCarA, carB: actualCarB,
    payloadA, payloadB, ack: {},
    fin: {}, resolved: false, startAt
  };
  raceRooms.set(roomId, race);
  a.raceId = roomId; b.raceId = roomId;
  a.status = 'race'; b.status = 'race';

  send(a.ws, payloadA);
  send(b.ws, payloadB);

  // Повторная доставка race_start тем, кто ещё не подтвердил старт (чинит баг «не зашёл тот, кто кинул вызов»)
  [650, 1350].forEach(delay => {
    setTimeout(() => {
      if (race.resolved) return;
      if (!race.ack.a) {
        const liveA = resolveLiveClient(race.a, race.aUkey);
        if (liveA) {
          race.a = liveA.id; liveA.raceId = roomId; liveA.status = 'race';
          send(liveA.ws, { ...race.payloadA, srvTs: Date.now(), retry: 1 });
        }
      }
      if (!race.ack.b) {
        const liveB = resolveLiveClient(race.b, race.bUkey);
        if (liveB) {
          race.b = liveB.id; liveB.raceId = roomId; liveB.status = 'race';
          send(liveB.ws, { ...race.payloadB, srvTs: Date.now(), retry: 1 });
        }
      }
    }, delay);
  });

  broadcastPresence();
}

function finalizeRace(race, forfeitId = null) {
  if (!race || race.resolved) return;
  race.resolved = true;
  clearTimeout(race.timer);

  const ca = resolveLiveClient(race.a, race.aUkey) || clients.get(race.a);
  const cb = resolveLiveClient(race.b, race.bUkey) || clients.get(race.b);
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
      const isA = race.a === c.id || race.aUkey === c.ukey;
      if (isA) { race.a = c.id; race.ack.a = true; } else { race.b = c.id; race.ack.b = true; }
      const opp = isA ? resolveLiveClient(race.b, race.bUkey) : resolveLiveClient(race.a, race.aUkey);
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
        send(ws, { t: 'terr_sync', territories: getTerritoriesObj(), clans: buildClanList() });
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

    if (msg.t === 'race_ack') {
      const rid = msg.roomId || c.raceId;
      const race = rid ? raceRooms.get(rid) : null;
      if (race) {
        if (race.a === c.id || race.aUkey === c.ukey) { race.a = c.id; race.ack.a = true; c.raceId = race.id; }
        if (race.b === c.id || race.bUkey === c.ukey) { race.b = c.id; race.ack.b = true; c.raceId = race.id; }
      }
      return;
    }

    if (msg.t === 'terr_req') {
      send(ws, { t: 'terr_sync', territories: getTerritoriesObj(), clans: buildClanList(), houses: getHousesObj() });
      return;
    }

    if (msg.t === 'houses_req') {
      send(ws, { t: 'houses_sync', houses: getHousesObj() });
      return;
    }

    if (msg.t === 'house_buy') {
      if (msg.profile) applyProfileFields(c, msg.profile);
      const plotId = String(msg.plotId || '').trim();
      const mPlot = /^plot_(\d+)$/.exec(plotId);
      if (!mPlot) return;
      const plotNo = Number(mPlot[1]);
      if (!Number.isInteger(plotNo) || plotNo < 1 || plotNo > 500) return;

      if (!c.ukey || c.ukey.startsWith('tmp_')) {
        const fbNick = String(msg.profile?.nick || msg.nick || c.nick || ('racer_' + c.id)).slice(0, 22);
        c.nick = fbNick;
        c.ukey = 'nk_' + fbNick.toLowerCase().replace(/^@/, '').trim();
        byUserKey.set(c.ukey, c.id);
      }

      const existing = houses.get(plotId);
      if (existing && existing.ownerKey && existing.ownerKey !== c.ukey) {
        send(ws, { t: 'house_buy_err', plotId, reason: 'Участок уже куплен другим игроком', houses: getHousesObj() });
        return;
      }

      const rec = {
        plotId,
        plotNo,
        cls: ['apt', 'house', 'mansion'].includes(msg.cls) ? msg.cls : 'house',
        ownerKey: c.ukey,
        ownerNick: String(c.nick || msg.nick || 'RACER').slice(0, 22),
        ownerClan: String(c.clan || msg.clan || '').slice(0, 6),
        ownerClanCol: String(c.clanCol || msg.clanCol || '#4da3ff').slice(0, 16),
        boughtAt: Date.now()
      };
      houses.set(plotId, rec);
      scheduleHousesSave();
      broadcastGlobal({
        t: 'houses_sync',
        houses: getHousesObj(),
        event: { plotId, plotNo, nick: rec.ownerNick, clan: rec.ownerClan }
      });
      return;
    }

    if (msg.t === 'terr_claim') {
      if (msg.profile) applyProfileFields(c, msg.profile);
      const dk = Number(msg.dk);
      if (!Number.isInteger(dk) || dk < 0 || dk > 7) return;
      // Гарантируем валидный ukey даже если игрок ещё не прислал tgId
      if (!c.ukey || c.ukey.startsWith('tmp_')) {
        const fallbackNick = String(msg.profile?.nick || msg.nick || c.nick || ('racer_' + c.id)).slice(0, 22);
        c.nick = fallbackNick;
        c.ukey = 'nk_' + fallbackNick.toLowerCase().replace(/^@/, '').trim();
        byUserKey.set(c.ukey, c.id);
      }
      const prev = territories.get(dk);
      const cleanGhost = sanitizeGhost(msg.ghost);
      const runTime = +(Math.max(2.2, Math.min(60, Number(msg.time) || 12.5))).toFixed(3);
      const rec = {
        dk,
        ownerKey: c.ukey,
        ownerNick: c.nick || 'RACER',
        ownerClan: c.clan || '',
        ownerClanCol: c.clanCol || '#465066',
        hp: Math.max(80, Math.round(Number(msg.hp) || c.hp || 150)),
        bestTime: runTime,
        car: Math.max(0, Number(msg.car ?? c.car) || 0),
        col: Number(msg.col ?? c.col) || 0,
        ext: (msg.ext && typeof msg.ext === 'object') ? msg.ext : (c.ext || {}),
        ghost: cleanGhost,
        capturedAt: Date.now()
      };
      territories.set(dk, rec);
      scheduleTerrSave();

      if (c.clan) {
        const cl = ensureClanRecordForPlayer(c, { tag: c.clan, col: c.clanCol });
        if (cl) { cl.rep = (cl.rep || 0) + 30; scheduleClansSave(); }
      }
      if (prev && prev.ownerKey && prev.ownerKey !== c.ukey) {
        const prevC = resolveLiveClient(null, prev.ownerKey);
        if (prevC) {
          send(prevC.ws, { t: 'toast', msg: ` ${c.nick} ПОБИЛ ТВОЮ ЗАПИСЬ И ОТЖАЛ РАЙОН #${dk + 1}!` });
        }
      }
      broadcastGlobal({
        t: 'terr_sync',
        territories: getTerritoriesObj(true),
        clans: buildClanList(),
        event: { dk, nick: c.nick, clan: c.clan || '', prevNick: prev?.ownerNick || '', time: runTime }
      });
      broadcastPresence();
      return;
    }

    if (msg.t === 'clan_sync') {
      if (msg.tag) {
        ensureClanRecordForPlayer(c, {
          tag: msg.tag, name: msg.name, col: msg.col,
          bank: msg.bank, rep: msg.rep, lvl: msg.lvl
        });
        broadcastGlobal({ t: 'clan_lb', clans: buildClanList() });
        broadcastPresence();
      }
      return;
    }

    if (msg.t === 'clan_lb_req') {
      send(ws, { t: 'clan_lb', clans: buildClanList(), territories: getTerritoriesObj() });
      return;
    }

    if (msg.t === 'chal') {
      if (msg.profile) applyProfileFields(c, msg.profile);
      if (c.raceId && !raceRooms.has(c.raceId)) c.raceId = null;
      const target = resolveLiveClient(msg.to, msg.to) || (byUserKey.get(msg.to) ? resolveLiveClient(byUserKey.get(msg.to), msg.to) : null);
      if (!target || target.id === c.id || target.ukey === c.ukey) { send(ws, { t: 'toast', msg: 'ИГРОК СЕЙЧАС НЕ В СЕТИ' }); return; }
      if (target.raceId && !raceRooms.has(target.raceId)) target.raceId = null;
      if (target.raceId) { send(ws, { t: 'toast', msg: 'ИГРОК УЖЕ В ЗАЕЗДЕ' }); return; }
      const chId = 'ch_' + (nextId++);
      const ch = {
        id: chId, from: c.id, fromUkey: c.ukey, to: target.id, toUkey: target.ukey,
        dk: Math.max(0, Math.min(7, Number(msg.dk) || 0)), dist: Number(msg.dist) === 804 ? 804 : 402, wet: msg.wet ? 1 : 0,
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
      if (!ch || (ch.to !== c.id && ch.toUkey !== c.ukey)) return;
      challenges.delete(ch.id);
      const fromC = resolveLiveClient(ch.from, ch.fromUkey);
      if (!fromC) { send(ws, { t: 'toast', msg: 'СОПЕРНИК ВЫШЕЛ ИЗ СЕТИ' }); return; }
      if (!msg.ok) { send(fromC.ws, { t: 'toast', msg: c.nick + ' ОТКЛОНИЛ ВЫЗОВ' }); return; }
      if (fromC.raceId && !raceRooms.has(fromC.raceId)) fromC.raceId = null;
      if (c.raceId && !raceRooms.has(c.raceId)) c.raceId = null;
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
        const tag = String(msg.tag).toUpperCase().slice(0, 5);
        if (!clans.has(tag)) {
          const cl = { tag, name: String(msg.name).slice(0, 20), col: msg.col || '#9e2634', lvl: 1, bank: 0, rep: 0, leader: c.ukey, leaderNick: c.nick, members: new Map(), chat: [] };
          cl.members.set(c.ukey, { ukey: c.ukey, id: c.id, nick: c.nick, lvl: c.lvl, on: true });
          clans.set(tag, cl); c.clan = tag; c.clanCol = cl.col;
          scheduleClansSave();
          updateLeaderboardEntry(c);
          send(ws, { t: 'clan_joined', clan: { tag: cl.tag, name: cl.name, col: cl.col, lvl: cl.lvl, bank: cl.bank, rep: cl.rep, leader: cl.leader, members: [...cl.members.values()] } });
          broadcastGlobal({ t: 'clan_lb', clans: buildClanList() });
          broadcastPresence();
        }
      } else if (a === 'join' && msg.tag) {
        const tag = String(msg.tag).toUpperCase().slice(0, 5);
        if (clans.has(tag)) {
          const cl = clans.get(tag);
          cl.members.set(c.ukey, { ukey: c.ukey, id: c.id, nick: c.nick, lvl: c.lvl, on: true });
          c.clan = cl.tag; c.clanCol = cl.col;
          scheduleClansSave();
          updateLeaderboardEntry(c);
          send(ws, { t: 'clan_joined', clan: { tag: cl.tag, name: cl.name, col: cl.col, lvl: cl.lvl, bank: cl.bank, rep: cl.rep, leader: cl.leader, members: [...cl.members.values()] } });
          broadcastGlobal({ t: 'clan_lb', clans: buildClanList() });
          broadcastPresence();
        }
      } else if (a === 'leave' && c.clan && clans.has(c.clan)) {
        const cl = clans.get(c.clan);
        cl.members.delete(c.ukey); cl.members.delete(c.id);
        c.clan = '';
        scheduleClansSave();
        updateLeaderboardEntry(c);
        broadcastGlobal({ t: 'clan_lb', clans: buildClanList() });
        broadcastPresence();
      } else if (a === 'donate' && c.clan && clans.has(c.clan)) {
        const cl = clans.get(c.clan); cl.bank += Math.max(0, Number(msg.amt) || 0); cl.rep += 8;
        scheduleClansSave();
        broadcastGlobal({ t: 'clan_lb', clans: buildClanList() });
        broadcastPresence();
      }
      return;
    }

    if (msg.t === 'clan_chat' && c.clan && clans.has(c.clan)) {
      const cl = clans.get(c.clan), item = { nick: c.nick, txt: String(msg.txt || '').slice(0, 120), ts: Date.now() };
      cl.chat.push(item); if (cl.chat.length > 40) cl.chat.shift();
      for (const [mk, mv] of cl.members.entries()) { const mc = resolveLiveClient(mv?.id || mk, mk); if (mc) send(mc.ws, { t: 'clan_chat', item }); } scheduleClansSave();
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
