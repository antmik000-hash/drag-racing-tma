(() => {
  'use strict';

  const LB_CACHE_KEY = 'nd_offline_lb_cache_v2';
  const TERR_CACHE_KEY = 'nd_global_terr_cache_v1';
  const CLAN_CACHE_KEY = 'nd_global_clan_cache_v1';

  const HUB = { open: false, tab: 'streets', liveDuel: null, tourney: null };
  const UG = { open: false, tab: 'scrap' }; // 'scrap' | 'mechanic' | 'market'
  const GLOBAL = { territories: {}, clans: [] };

  try { GLOBAL.territories = JSON.parse(localStorage.getItem(TERR_CACHE_KEY) || '{}') || {}; } catch {}
  try { GLOBAL.clans = JSON.parse(localStorage.getItem(CLAN_CACHE_KEY) || '[]') || []; } catch {}

  function getND() { return window.ND; }
  function getExp() { return window.NDData?.EXP || {}; }
  function getCars() { return window.NDData?.CARS || []; }
  function getDist(dk) {
    const list = window.NDData?.DIST || [];
    const idx = Math.max(0, Math.min(Math.max(0, list.length - 1), Number(dk) || 0));
    return list[idx] || { n: 'Центр', col: '#c93446' };
  }

  function injectStyles() {
    if (document.getElementById('ndExpHubCss')) return;
    const st = document.createElement('style');
    st.id = 'ndExpHubCss';
    st.textContent = `
      /* Смещённая компактная кнопка РЕЖИМЫ строго выше нижних кнопок карты (не перекрывает Сюжет/Город/Дрифт) */
      .hub-fab{position:fixed;left:10px;right:auto!important;bottom:126px;width:auto!important;max-width:124px!important;z-index:24;display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:7px 12px;border-radius:10px;cursor:pointer;background:linear-gradient(180deg,#24151c,#141017);border:1.5px solid #b83242;color:#f5e6e8;box-shadow:0 6px 18px rgba(0,0,0,.6);font-family:"JetBrains Mono",monospace;font-size:10px;font-weight:800}
      .hub-fab span{color:#d99a38}
      .hub-fab.hidden{display:none!important}

      .hub-inline-card{padding:9px;border-radius:9px;background:linear-gradient(180deg,#181c2a,#121622);border:1px solid #b83242;display:flex;flex-direction:column;gap:6px;margin-bottom:8px}
      .hub-clan-lb{padding:9px;border-radius:9px;background:#111622;border:1px solid #2b354d;display:flex;flex-direction:column;gap:6px;margin-bottom:10px}
      .hub-clan-row{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:6px 7px;border-radius:7px;background:#171d2c;border:1px solid #232c42}
      .hub-clan-tag{font-family:"JetBrains Mono",monospace;font-size:9.5px;font-weight:800;padding:2px 6px;border-radius:4px;color:#fff}

      .hub-overlay{position:fixed;inset:0;z-index:95;background:rgba(6,8,13,.84);backdrop-filter:blur(5px);display:flex;align-items:center;justify-content:center;padding:10px}
      .hub-overlay.hidden{display:none!important}
      .hub-modal{width:100%;max-width:460px;max-height:88vh;background:#0e121b;border:1.5px solid #2b344a;border-radius:12px;display:flex;flex-direction:column;overflow:hidden}
      .hub-head{display:flex;justify-content:space-between;align-items:center;padding:10px 12px;background:#131824;border-bottom:1px solid #232b3e}
      .hub-head h2{margin:0;font-size:14px;color:#f0f4fc}
      .hub-tabs{display:grid;grid-template-columns:repeat(3,1fr);gap:5px;padding:8px 10px;background:#10141f;border-bottom:1px solid #20283a}
      .hub-tabs .b{padding:7px 3px;font-size:9.5px}
      .hub-body{flex:1;overflow-y:auto;padding:10px;display:flex;flex-direction:column;gap:12px}
      .hub-sec{display:flex;flex-direction:column;gap:6px}
      .hub-sec h3{margin:0;font-size:10.5px;color:#d99a38;font-family:"JetBrains Mono",monospace}
      .hub-card{padding:9px;border-radius:8px;background:#131824;border:1px solid #252e42;display:flex;flex-direction:column;gap:6px}
      .hub-grid2{display:grid;grid-template-columns:repeat(2,1fr);gap:6px}
      .hub-grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:5px}
      .hub-feed-row{display:flex;align-items:center;gap:6px;font-size:10px;color:#cfd6e4;padding:3px 0;border-bottom:1px solid #1e2536}
      .hub-feed-row:last-child{border-bottom:none}

      /* Отдельная локация: ПОДПОЛЬНАЯ МАСТЕРСКАЯ И СВАЛКА */
      .ug-overlay{position:fixed;inset:0;z-index:98;background:#07060a;display:flex;flex-direction:column;overflow:hidden}
      .ug-overlay.hidden{display:none!important}
      .ug-top{display:flex;align-items:center;justify-content:space-between;padding:8px 12px;background:#120d11;border-bottom:1px solid #381a24}
      .ug-top h2{margin:0;font-size:13px;color:#fde68a;font-family:"JetBrains Mono",monospace}
      .ug-stage-wrap{position:relative;width:100%;height:34vh;min-height:195px;max-height:270px;background:#08060a;border-bottom:1.5px solid #4c1d2a;flex-shrink:0}
      .ug-stage-wrap canvas{width:100%;height:100%;display:block}
      .ug-tabs{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;padding:8px 10px;background:#100c10;border-bottom:1px solid #2b1820;flex-shrink:0}
      .ug-tabs .b{padding:7px 4px;font-size:9.5px}
      .ug-body{flex:1;overflow-y:auto;padding:10px;display:flex;flex-direction:column;gap:12px;background:linear-gradient(180deg,#0d0a0f,#08080c)}
      .mc-res-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:6px}
      .mc-drop{padding:8px;border-radius:8px;background:#141926;border:1.5px solid #334155;display:flex;flex-direction:column;gap:3px}
      .mc-drop b{font-size:10.5px;color:#f8fafc}
      .mc-drop span{font-size:9px;font-family:"JetBrains Mono",monospace}
      .mc-qty-row{display:grid;grid-template-columns:repeat(5,1fr);gap:4px}
      .mc-qty-row .b{padding:5px 2px;font-size:9.5px}
    `;
    document.head.appendChild(st);
  }

  function ensureExpState() {
    const ND = getND();
    if (!ND || !ND.S) return null;
    const S = ND.S;
    S.garSlots = 999;

    if (!S.exp || typeof S.exp !== 'object') S.exp = {};
    const E = S.exp;
    if (!E.clientDone) E.clientDone = {};
    if (!E.seasonDone) E.seasonDone = {};
    if (!E.projects) E.projects = {};
    if (!E.pawns) E.pawns = {};
    if (!E.serialOwned) E.serialOwned = [];
    if (!E.trophyPlates) E.trophyPlates = [];
    if (!E.clanWarPts) E.clanWarPts = {};
    if (!E.taxBanks) E.taxBanks = {}; // { dk: { bank, lastTick } }
    if (!E.sabotageLast) E.sabotageLast = 0;
    if (!Array.isArray(E.legends) || !E.legends.length) E.legends = [...(getExp().LEGEND_BOARD_SEED || [])];

    // Синхронизация глобальных владельцев территорий на карту
    const mapKings = {};
    const now = Date.now();
    Object.keys(GLOBAL.territories || {}).forEach(dk => {
      const t = GLOBAL.territories[dk];
      if (!t || !t.ownerNick) return;
      mapKings[dk] = { nick: t.ownerClan ? `[${t.ownerClan}] ${t.ownerNick}` : t.ownerNick, hp: t.hp, time: t.bestTime };
      // Налог капает ТОЛЬКО пока ты реально держишь район на общем сервере!
      if (t.ownerNick.toLowerCase() === String(S.nick || '').toLowerCase()) {
        if (!E.taxBanks[dk]) E.taxBanks[dk] = { bank: 0, lastTick: now };
        const mins = Math.floor((now - (E.taxBanks[dk].lastTick || now)) / 60000);
        if (mins >= 1) {
          E.taxBanks[dk].bank = Math.min(250000, (E.taxBanks[dk].bank || 0) + mins * (550 + Number(dk) * 200));
          E.taxBanks[dk].lastTick = now;
        }
      } else if (E.taxBanks[dk]) {
        E.taxBanks[dk].lastTick = now;
      }
    });
    // Применяем сохранённый подпольный форсаж (+500 л.с.) на все машины при загрузке
    if (S.st && typeof S.st === 'object') {
      for (const k in S.st) {
        const q = S.st[k];
        if (q && q.u && q.ugBonusHp) {
          try { Object.defineProperty(q.u, '_ugBonusHp', { value: Number(q.ugBonusHp) || 0, writable: true, enumerable: false, configurable: true }); } catch {}
        }
      }
    }
    S.districtKings = mapKings;
    return E;
  }

  function addLegend(dk, type, text) {
    const E = ensureExpState(); if (!E) return;
    E.legends.unshift({ ts: Date.now(), dk: dk || 0, type, text });
    if (E.legends.length > 25) E.legends.length = 25;
    getND()?.save();
  }

  // ===== СИНХРОНИЗАЦИЯ КЛАНОВ И ТЕРРИТОРИЙ С СЕРВЕРОМ =====
  function pushMyClanToServer() {
    const ND = getND();
    if (!ND?.S?.clan?.tag) return;
    const cl = ND.S.clan;
    window.NDWsSend?.({
      t: 'clan_sync',
      tag: cl.tag,
      name: cl.name || cl.tag,
      col: cl.col || '#9e2634',
      bank: Number(cl.bank) || 0,
      rep: Number(cl.rep) || 0,
      lvl: Number(cl.lvl) || 1
    });
  }

  function requestGlobalSync() {
    pushMyClanToServer();
    window.NDWsSend?.({ t: 'terr_req' });
    window.NDWsSend?.({ t: 'clan_lb_req' });
  }

  function bindServerSync() {
    window.NDWsOn?.(msg => {
      if (!msg || !msg.t) return;
      if (msg.t === '__ws_open') {
        setTimeout(requestGlobalSync, 350);
        return;
      }
      if (msg.t === 'terr_sync' || msg.t === 'world' || msg.t === 'clan_lb') {
        if (msg.territories && typeof msg.territories === 'object') {
          const merged = {};
          for (const dk in msg.territories) {
            const inc = msg.territories[dk];
            const prev = GLOBAL.territories[dk];
            const keepGhost = (!inc.ghost && prev && prev.ownerNick === inc.ownerNick && prev.bestTime === inc.bestTime && Array.isArray(prev.ghost)) ? prev.ghost : inc.ghost;
            merged[dk] = keepGhost ? { ...inc, ghost: keepGhost } : { ...inc };
          }
          GLOBAL.territories = merged;
          try { localStorage.setItem(TERR_CACHE_KEY, JSON.stringify(GLOBAL.territories)); } catch {}
          ensureExpState();
          window.NDMap?.refreshPOIs?.();
        }
        if (Array.isArray(msg.clans) && msg.clans.length) {
          GLOBAL.clans = msg.clans;
          try { localStorage.setItem(CLAN_CACHE_KEY, JSON.stringify(GLOBAL.clans)); } catch {}
          if (window.NDOnline?.state) window.NDOnline.state.clans = msg.clans;
        }
        if (msg.event && msg.event.nick) {
          const dName = getDist(msg.event.dk).n;
          const tagPre = msg.event.clan ? `[${msg.event.clan}] ` : '';
          addLegend(msg.event.dk, 'king', msg.event.prevNick
            ? `${tagPre}${msg.event.nick} отжал ${dName} у ${msg.event.prevNick}!`
            : `${tagPre}${msg.event.nick} захватил район ${dName}!`);
        }
        if (HUB.open) renderHub();
        refreshClanSheetLeaderboard();
      }
    });
  }

  function syncOfflineLeaderboard() {
    const ost = window.NDOnline?.state, ND = getND();
    if (!ost || !ND) return;
    let cache = {};
    try { cache = JSON.parse(localStorage.getItem(LB_CACHE_KEY) || '{}'); } catch {}

    const onlineSet = new Set();
    const ingest = r => {
      if (!r || !r.nick) return;
      const key = String(r.nick).toLowerCase();
      const prev = cache[key] || {};
      cache[key] = {
        ...prev, ...r,
        netWorth: Math.max(prev.netWorth || 0, r.netWorth || 0),
        maxHp: Math.max(prev.maxHp || 0, r.maxHp || r.hp || 0),
        bestCarHp: Math.max(prev.bestCarHp || 0, r.bestCarHp || r.maxHp || r.hp || 0),
        lastSeen: Date.now()
      };
    };

    (ost.players || []).forEach(p => { onlineSet.add(String(p.nick || '').toLowerCase()); ingest(p); });
    (ost.friends || []).forEach(f => { if (f.online) onlineSet.add(String(f.nick || '').toLowerCase()); ingest(f); });
    (ost.leaderboard?.byWealth || []).forEach(ingest);
    (ost.leaderboard?.byHp || []).forEach(ingest);

    const cars = getCars();
    let myMaxHp = 0, myTopCar = ND.S.cur, myWorth = Math.max(0, Math.round(ND.S.cash || 0));
    Object.keys(ND.S.o || {}).forEach(k => {
      if (!ND.S.o[k]) return;
      const ci = Number(k);
      myWorth += cars[ci]?.pr || 0;
      const hp = ND.stats(ci).hp;
      if (hp >= myMaxHp) { myMaxHp = hp; myTopCar = ci; }
    });
    onlineSet.add(String(ND.S.nick || '').toLowerCase());
    cache[String(ND.S.nick || '').toLowerCase()] = {
      id: ost.myId || 'me', nick: ND.S.nick, avatar: ND.S.avatar, lvl: ND.lvl(),
      clan: ND.S.clan?.tag || '', netWorth: myWorth, maxHp: myMaxHp,
      bestCar: myTopCar, bestCarHp: myMaxHp, online: true, isMe: true, lastSeen: Date.now()
    };

    try { localStorage.setItem(LB_CACHE_KEY, JSON.stringify(cache)); } catch {}
    const all = Object.values(cache)
      .filter(r => {
        const key = String(r.nick || '').toLowerCase();
        const isOnline = onlineSet.has(key);
        const isDummyBot = /^racer(_\d+)?$/i.test(String(r.nick || '').trim()) && (r.netWorth || 0) === 0 && (r.maxHp || 0) <= 130;
        return isOnline || !isDummyBot;
      })
      .map(r => ({ ...r, online: onlineSet.has(String(r.nick || '').toLowerCase()) }));
    ost.leaderboard = {
      byWealth: [...all].sort((a, b) => (b.netWorth || 0) - (a.netWorth || 0)).slice(0, 50),
      byHp: [...all].sort((a, b) => (b.maxHp || 0) - (a.maxHp || 0)).slice(0, 50)
    };
  }

  function updateFabVisibility() {
    const fab = document.getElementById('hubFab');
    if (!fab) return;
    const cl = document.body.classList;
    const onBareMap = cl.contains('mapmode') && !cl.contains('sheet-open') && !cl.contains('inrace') && !cl.contains('city') && !cl.contains('drift') && !cl.contains('poi-open') && !cl.contains('gar-open') && !UG.open;
    fab.classList.toggle('hidden', !onBareMap);
  }

  // ===== РЕНДЕР БЛОКА «ТОП КЛАНОВ» (ВСЕ КЛАНЫ ВСЕХ ИГРОКОВ) =====
  function buildClanLeaderboardHtml() {
    const ND = getND(), fmt = ND?.fmt$ || (v => '$' + v), myTag = ND?.S?.clan?.tag || '';
    const list = GLOBAL.clans || [];
    if (!list.length) {
      return '<div class="m">Кланы синхронизируются с сервером... Создай свой клан или нажми Обновить!</div>';
    }
    return list.slice(0, 20).map((cl, idx) => {
      const isMine = myTag && cl.tag === myTag;
      return `<div class="hub-clan-row" style="border-color:${isMine ? '#d99a38' : '#232c42'}">
        <div style="display:flex;align-items:center;gap:6px;min-width:0">
          <span class="mono" style="font-size:10px;color:${idx < 3 ? '#ebb434' : '#8c96ad'};width:18px">#${idx + 1}</span>
          <span class="hub-clan-tag" style="background:${cl.col || '#9e2634'}">[${cl.tag}]</span>
          <div style="min-width:0">
            <div style="font-size:10.5px;font-weight:700;color:#f0f4fc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${cl.name || cl.tag}</div>
            <div class="m mono" style="font-size:8.5px">👥 ${cl.membersCount || 1} (●${cl.onlineCount || 0}) · 🏴 ${cl.terrCount || 0} р-н · ★${cl.rep || 0} · ${fmt(cl.bank || 0, true)}</div>
          </div>
        </div>
        ${isMine
          ? '<span class="badge mono" style="color:#ebb434">ТВОЙ</span>'
          : (!myTag ? `<button class="b go" style="padding:4px 7px;font-size:8.5px" data-joinclan="${cl.tag}">ВОЙТИ</button>` : `<span class="mono" style="font-size:9px;color:#6ee0a0">${cl.score || 0}</span>`)}
      </div>`;
    }).join('');
  }

  function refreshClanSheetLeaderboard() {
    const box = document.getElementById('hubClanLbBox');
    if (!box) return;
    const inner = box.querySelector('#hubClanLbList');
    if (inner) inner.innerHTML = buildClanLeaderboardHtml();
  }

  function decorateActiveSheet() {
    const ND = getND(), body = document.getElementById('sheetBody');
    if (!ND || !body) return;
    const sh = ND.RT?.sheet;

    if (sh === 'clan' && !document.getElementById('hubClanLbBox')) {
      requestGlobalSync();
      const box = document.createElement('div');
      box.id = 'hubClanLbBox';
      box.className = 'hub-clan-lb';
      box.innerHTML = `
        <div class="row">
          <b style="font-size:11px;color:#ebb434">🏆 ТОП КЛАНОВ ГОРОДА (ВСЕ ИГРОКИ)</b>
          <button class="b" style="padding:3px 7px;font-size:8.5px" id="hubClanRef">ОБНОВИТЬ</button>
        </div>
        <div id="hubClanLbList">${buildClanLeaderboardHtml()}</div>`;
      box.querySelector('#hubClanRef').onclick = () => { requestGlobalSync(); ND.say('ОБНОВЛЯЕМ ТОП КЛАНОВ...', 1.0); };
      box.addEventListener('click', e => {
        const jb = e.target.closest('[data-joinclan]');
        if (!jb) return;
        const tag = jb.dataset.joinclan;
        const cl = GLOBAL.clans.find(x => x.tag === tag);
        window.NDWsSend?.({ t: 'clan_act', act: 'join', tag });
        if (cl && ND.S && !ND.S.clan) {
          ND.S.clan = { tag: cl.tag, name: cl.name, col: cl.col, lvl: cl.lvl || 1, bank: cl.bank || 0, rep: cl.rep || 0 };
          ND.save(); ND.ui?.();
          ND.say(`ТЫ ВСТУПИЛ В КЛАН [${cl.tag}]!`, 1.8);
        }
      });
      body.insertBefore(box, body.firstChild);
      return;
    }

    if (body.querySelector('.hub-inline-card')) return;
    if (sh === 'garage' || sh === 'workshop') {
      const box = document.createElement('div');
      box.className = 'hub-inline-card';
      box.innerHTML = `<div class="row"><b>ПОДПОЛЬНАЯ МАСТЕРСКАЯ И СВАЛКА</b><button class="b crim" style="padding:5px 9px;font-size:9.5px" data-openug="scrap">ВОЙТИ В ЛОКАЦИЮ ▸</button></div>
        <div class="m">Отдельный подземный бокс: Автосвалка (корчи с нуля), тёмный механик (чип 65%), слиперы и Чёрный рынок.</div>`;
      box.querySelector('[data-openug]').onclick = () => openUnderground('scrap');
      body.insertBefore(box, body.firstChild);
    } else if (sh === 'orders') {
      const box = document.createElement('div');
      box.className = 'hub-inline-card';
      box.innerHTML = `<div class="row"><b>УЛИЦЫ · СПЕЦОПЕРАЦИИ · ЗАХВАТ РАЙОНОВ</b><button class="b crim" style="padding:5px 9px;font-size:9.5px" data-openhub="streets">ОТКРЫТЬ ▸</button></div>
        <div class="m">Угон, Караван (таран-бой), VIP-засады, Судная ночь, Уличный спринт и общий PvP-захват 8 районов.</div>`;
      box.querySelector('[data-openhub]').onclick = () => openHub('streets');
      body.insertBefore(box, body.firstChild);
    } else if (sh === 'shop') {
      const box = document.createElement('div');
      box.className = 'hub-inline-card';
      box.innerHTML = buildMultiCaseSectionHtml();
      box.addEventListener('click', e => {
        const b = e.target.closest('[data-ha="opencase"]');
        if (!b || b.disabled) return;
        window.NDAudio?.init?.();
        openMultipleCases(Number(b.dataset.ci), Number(b.dataset.qty));
        box.innerHTML = buildMultiCaseSectionHtml();
      });
      body.insertBefore(box, body.firstChild);
    } else if (sh === 'online') {
      syncOfflineLeaderboard();
      requestGlobalSync();
      const box = document.createElement('div');
      box.className = 'hub-inline-card';
      box.innerHTML = `<div class="row"><b>ТОП КЛАНОВ · ЗАХВАТ · ТУРНИРЫ</b>
        <div class="row" style="gap:4px"><button class="b on" style="padding:5px 8px;font-size:9px" data-openhub="tourney">ТУРНИРЫ</button><button class="b crim" style="padding:5px 8px;font-size:9px" data-openug="market">ПОДПОЛЬЕ</button></div></div>
        <div class="m">Тотализатор 1v1, Сетка 4/8, Топ кланов, общий захват районов, Ломбард и Чёрный рынок.</div>`;
      box.querySelector('[data-openhub]').onclick = () => openHub('tourney');
      box.querySelector('[data-openug]').onclick = () => openUnderground('market');
      body.insertBefore(box, body.firstChild);
    }
  }

  function ensureLiveDuel() {
    if (HUB.liveDuel && HUB.liveDuel.endsAt > Date.now()) return HUB.liveDuel;
    const cars = getCars(), ost = window.NDOnline?.state;
    const pool = [...new Set([...(ost?.players || []).map(p => p.nick).filter(Boolean), 'VORTEX_77', 'KAZAN_JDM', 'DRIFT_KIRA', 'DARK_V12', 'SYNDICATE_X'])];
    const aNick = pool[Math.floor(Math.random() * pool.length)];
    let bNick = pool[Math.floor(Math.random() * pool.length)];
    if (bNick === aNick) bNick = 'NIGHT_RUNNER';
    const cA = Math.floor(Math.random() * Math.max(1, cars.length));
    const cB = Math.floor(Math.random() * Math.max(1, cars.length));
    const piA = Math.round(((cars[cA]?.hp || 200) / Math.max(700, cars[cA]?.w || 1200)) * 1000);
    const piB = Math.round(((cars[cB]?.hp || 200) / Math.max(700, cars[cB]?.w || 1200)) * 1000);
    const pA = Math.max(0.24, Math.min(0.76, piA / Math.max(1, piA + piB)));
    HUB.liveDuel = {
      a: { nick: aNick, car: cars[cA]?.n || 'Sport', odds: +(0.96 / pA).toFixed(2) },
      b: { nick: bNick, car: cars[cB]?.n || 'Coupe', odds: +(0.96 / (1 - pA)).toFixed(2) },
      pA, endsAt: Date.now() + 45000
    };
    return HUB.liveDuel;
  }

  // ===== DOM: ТОЛЬКО ОДНА СМЕЩЁННАЯ КНОПКА РЕЖИМЫ + ХАБ + ОТДЕЛЬНАЯ ЛОКАЦИЯ ПОДПОЛЬНАЯ МАСТЕРСКАЯ =====
  function ensureHubDom() {
    if (!document.getElementById('hubFab')) {
      const fab = document.createElement('button');
      fab.id = 'hubFab';
      fab.className = 'hub-fab hidden';
      fab.innerHTML = '<span>★</span> РЕЖИМЫ';
      fab.onclick = () => { window.NDAudio?.init?.(); openHub('streets'); };
      document.body.appendChild(fab);
    }

    if (!document.getElementById('hubOverlay')) {
      const ov = document.createElement('div');
      ov.id = 'hubOverlay';
      ov.className = 'hub-overlay hidden';
      ov.innerHTML = `
        <div class="hub-modal">
          <div class="hub-head">
            <div><h2>ЦЕНТР ГОРОДА</h2><div class="m mono">Общий онлайн · Территории · Кланы</div></div>
            <button class="b" id="hubClose" style="padding:5px 10px">✕</button>
          </div>
          <div class="hub-tabs" id="hubTabs">
            <button class="b" data-htab="streets">УЛИЦЫ / ЗАХВАТ</button>
            <button class="b" data-htab="tourney">ТУРНИРЫ / КЛАНЫ</button>
            <button class="b crim" data-htab="open_ug">ПОДПОЛЬЕ ▸</button>
          </div>
          <div class="hub-body" id="hubBody"></div>
        </div>`;
      document.body.appendChild(ov);
      ov.querySelector('#hubClose').onclick = closeHub;
      ov.onclick = e => { if (e.target === ov) closeHub(); };
      ov.querySelector('#hubTabs').onclick = e => {
        const b = e.target.closest('[data-htab]');
        if (!b) return;
        if (b.dataset.htab === 'open_ug') { closeHub(); openUnderground('scrap'); return; }
        HUB.tab = b.dataset.htab;
        renderHub();
      };
      ov.querySelector('#hubBody').onclick = e => {
        const b = e.target.closest('[data-ha]');
        if (!b || b.disabled) return;
        window.NDAudio?.init?.();
        handleAction(b.dataset.ha, b);
      };
    }

    // Отдельная локация: ПОДПОЛЬНАЯ МАСТЕРСКАЯ И СВАЛКА (свой живой канвас бункера!)
    if (!document.getElementById('ugOverlay')) {
      const ug = document.createElement('div');
      ug.id = 'ugOverlay';
      ug.className = 'ug-overlay hidden';
      ug.innerHTML = `
        <div class="ug-top">
          <div>
            <h2>ПОДПОЛЬНАЯ МАСТЕРСКАЯ</h2>
            <div class="m mono" id="ugSub">Локация: Подземный бокс и Автосвалка</div>
          </div>
          <button class="b crim" id="ugClose" style="padding:5px 10px;font-size:10px">ВЫЙТИ ✕</button>
        </div>
        <div class="ug-stage-wrap"><canvas id="ugStage"></canvas></div>
        <div class="ug-tabs" id="ugTabs">
          <button class="b" data-ugtab="scrap">СВАЛКА / КОРЧ</button>
          <button class="b" data-ugtab="mechanic">ТЁМНЫЙ МЕХАНИК</button>
          <button class="b" data-ugtab="market">ЧЁРНЫЙ РЫНОК</button>
        </div>
        <div class="ug-body" id="ugBody"></div>`;
      document.body.appendChild(ug);
      ug.querySelector('#ugClose').onclick = closeUnderground;
      ug.querySelector('#ugTabs').onclick = e => {
        const b = e.target.closest('[data-ugtab]');
        if (!b) return;
        UG.tab = b.dataset.ugtab;
        renderUnderground();
      };
      ug.querySelector('#ugBody').onclick = e => {
        const b = e.target.closest('[data-ha]');
        if (!b || b.disabled) return;
        window.NDAudio?.init?.();
        handleAction(b.dataset.ha, b);
      };
    }
  }

  function drawUgCanvas() {
    if (!UG.open) return;
    const cv = document.getElementById('ugStage');
    if (!cv) return;
    const w = cv.clientWidth || window.innerWidth;
    const h = cv.clientHeight || 210;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const tw = Math.round(w * dpr), th = Math.round(h * dpr);
    if (cv.width !== tw || cv.height !== th) { cv.width = tw; cv.height = th; }
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    window.NDR?.drawUndergroundStage?.(ctx, w, h);
  }

  function openUnderground(tabName) {
    ensureHubDom(); ensureExpState();
    closeHub();
    if (tabName) UG.tab = tabName;
    UG.open = true;
    window.__ND_UG_OPEN = true;
    // Полностью ставим на паузу фон карты и WebGL-шейдеры — убирает любые лаги в Подполье!
    window.NDMap?.setActive?.(false);
    const ND = getND();
    if (ND?.cv) window.NDShaders?.hide?.(ND.cv);
    document.getElementById('ugOverlay').classList.remove('hidden');
    updateFabVisibility();
    renderUnderground();
    requestAnimationFrame(drawUgCanvas);
  }

  function closeUnderground() {
    UG.open = false;
    window.__ND_UG_OPEN = false;
    document.getElementById('ugOverlay')?.classList.add('hidden');
    const ND = getND();
    if (ND?.RT?.mode === 'map' && !ND.RT.garOpen) window.NDMap?.setActive?.(true);
    updateFabVisibility();
  }

  function openHub(tabName) {
    ensureHubDom(); ensureExpState(); requestGlobalSync();
    if (tabName && tabName !== 'open_ug') HUB.tab = tabName;
    HUB.open = true;
    document.getElementById('hubOverlay').classList.remove('hidden');
    renderHub();
  }
  function closeHub() {
    HUB.open = false;
    document.getElementById('hubOverlay')?.classList.add('hidden');
  }

  function checkClientOrder(co, q) {
    const r = co.req || {};
    if (r.stiffMin && (q.suspStiff || 5) < r.stiffMin) return false;
    if (r.tireLv && (q.u?.[2] || 0) < r.tireLv) return false;
    if (r.engLv && (q.u?.[0] || 0) < r.engLv) return false;
    if (r.noWing && (q.ext?.sp || 0) > 0) return false;
    if (r.stockRim && (q.ext?.rim || 0) > 0) return false;
    if (r.fdMin && (q.fd || 3.8) < r.fdMin) return false;
    if (r.cltLv && (q.u?.[6] || 0) < r.cltLv) return false;
    if (r.n2oLv && (q.u?.[4] || 0) < r.n2oLv) return false;
    if (r.vinyl && (!q.vinyl || q.vinyl.id === 'none')) return false;
    if (r.fullMaint && ((q.tire || 0) < 95 || (q.turboHp ?? 100) < 95)) return false;
    return true;
  }


  // =========================================================================
  // ОТКРЫТИЕ НЕСКОЛЬКИХ КЕЙСОВ СРАЗУ (ДО 5 ЗА РАЗ)
  // =========================================================================
  function getCaseDefs() {
    const raw = window.NDData?.CASES;
    if (Array.isArray(raw) && raw.length) {
      return raw.map((c, idx) => ({
        idx,
        name: c.n || c.name || ('Кейс #' + (idx + 1)),
        pr: Number(c.pr ?? c.price ?? (15000 * Math.pow(3, idx))) || 15000,
        col: c.col || ['#60a5fa', '#a855f7', '#f59e0b', '#ef4444'][idx % 4]
      }));
    }
    return [
      { idx: 0, name: 'Уличный кейс',   pr: 15000,  col: '#60a5fa' },
      { idx: 1, name: 'Про-кейс',       pr: 55000,  col: '#a855f7' },
      { idx: 2, name: 'Кейс Синдиката', pr: 185000, col: '#f59e0b' },
      { idx: 3, name: 'Легендарный',    pr: 520000, col: '#ef4444' }
    ];
  }

  function rollSingleCaseReward(caseIdx, caseDef) {
    const ND = getND(), S = ND.S, cars = getCars(), fmt = ND.fmt$;
    const basePr = Math.max(10000, caseDef.pr || 25000);
    const tier = Math.max(0, caseIdx);
    const r = Math.random();

    // 1. Редкая машина (шанс 12%..22% в зависимости от тира кейса)
    if (r < 0.12 + Math.min(0.10, tier * 0.03) && cars.length) {
      const minPr = tier === 0 ? 15000 : (tier === 1 ? 85000 : (tier === 2 ? 320000 : 1200000));
      const maxPr = tier === 0 ? 160000 : (tier === 1 ? 680000 : (tier === 2 ? 3200000 : 9500000));
      const pool = cars.map((c, i) => ({ c, i })).filter(x => x.c && !x.c.isSpeedKing && (x.c.pr || 0) >= minPr && (x.c.pr || 0) <= maxPr);
      const pick = pool.length ? pool[Math.floor(Math.random() * pool.length)] : { c: cars[Math.floor(Math.random() * Math.min(cars.length - 1, 30))], i: 0 };
      if (S.o[pick.i]) {
        const comp = Math.round((pick.c.pr || basePr) * 0.55);
        S.cash += comp;
        return { rarity: 'ЭПИК', col: '#a855f7', title: pick.c.n + ' (ДУБЛЬ)', sub: '+' + fmt(comp, true) };
      }
      S.o[pick.i] = 1;
      return { rarity: 'ЛЕГЕНДА', col: '#f59e0b', title: pick.c.n, sub: 'НОВОЕ АВТО В ГАРАЖ!' };
    }

    // 2. Деталь тюнинга на склад S.inv (шанс 42%)
    if (r < 0.56) {
      const uNames = ['Блок цилиндров', 'Турбокомпрессор', 'Спортивные слики', 'Облегчённый кузов', 'Система N2O', 'Карбон-тормоза', 'Спорт-КПП', 'Винтовая подвеска'];
      const u = Math.floor(Math.random() * uNames.length);
      const partTier = Math.min(3, tier + (Math.random() < 0.3 ? 1 : 0));
      const rarNames = ['ОБЫЧНАЯ', 'РЕДКАЯ', 'ЭПИК', 'ЛЕГЕНДА'];
      const rarCols = ['#94a3b8', '#38bdf8', '#a855f7', '#f59e0b'];
      const sell = Math.round(basePr * (0.28 + partTier * 0.24));
      const pName = `${uNames[u]} [${rarNames[partTier]}]`;
      if (!Array.isArray(S.inv)) S.inv = [];
      S.inv.push({ kind: 'part', id: Date.now() + Math.random(), u, tier: partTier, name: pName, sell });
      return { rarity: rarNames[partTier], col: rarCols[partTier], title: uNames[u], sub: `На склад (цена ${fmt(sell, true)})` };
    }

    // 3. Крупный кэш + репутация
    const cashMul = r > 0.90 ? (1.8 + Math.random() * 1.4) : (0.55 + Math.random() * 0.95);
    const cashGain = Math.round(basePr * cashMul);
    const repGain = Math.round(6 + tier * 8 + Math.random() * 10);
    S.cash += cashGain;
    S.rep = (S.rep || 0) + repGain;
    const isJackpot = cashMul >= 1.8;
    return {
      rarity: isJackpot ? 'ДЖЕКПОТ' : 'КЭШ',
      col: isJackpot ? '#38e89b' : '#60a5fa',
      title: '+' + fmt(cashGain, true),
      sub: `+★${repGain} репутации`
    };
  }

  function openMultipleCases(caseIdx, count) {
    const ND = getND(); if (!ND?.S) return;
    const S = ND.S;
    const qty = Math.max(1, Math.min(5, Number(count) || 1));
    const defs = getCaseDefs();
    const def = defs[caseIdx] || defs[0];
    if (!S.cases || typeof S.cases !== 'object') S.cases = {};
    const have = Math.max(0, Number(S.cases[caseIdx]) || 0);
    const needBuy = Math.max(0, qty - have);
    const buyCost = needBuy * def.pr;

    if (needBuy > 0 && S.cash < buyCost) {
      ND.say(`НЕ ХВАТАЕТ НА ×${qty}: НУЖНО ${ND.fmt$(buyCost, true)}`, 1.8);
      return;
    }
    if (needBuy > 0) S.cash -= buyCost;
    S.cases[caseIdx] = Math.max(0, have - qty);

    const drops = [];
    for (let k = 0; k < qty; k++) {
      drops.push(rollSingleCaseReward(caseIdx, def));
    }
    ND.save();
    window.NDAudio?.beep?.(920, 0.16, 'triangle', 0.09);
    showMultiCaseResultModal(def, qty, drops, buyCost);
    rerenderActive();
    ND.ui?.();
  }

  function showMultiCaseResultModal(def, qty, drops, spent) {
    let ov = document.getElementById('mcResOverlay');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'mcResOverlay';
      ov.className = 'hub-overlay';
      ov.style.zIndex = '110';
      document.body.appendChild(ov);
    }
    const fmt = getND()?.fmt$ || (v => '$' + v);
    ov.classList.remove('hidden');
    ov.innerHTML = `
      <div class="hub-modal" style="max-width:440px">
        <div class="hub-head">
          <div><h2>ОТКРЫТО: ${def.name} ×${qty}</h2><div class="m mono">${spent > 0 ? 'Докуплено на ' + fmt(spent, true) : 'Из твоего инвентаря'}</div></div>
          <button class="b" id="mcResClose" style="padding:5px 10px">✕</button>
        </div>
        <div class="hub-body">
          <div class="mc-res-grid">
            ${drops.map((dr, i) => `<div class="mc-drop" style="border-color:${dr.col}">
              <span style="color:${dr.col};font-weight:800">#${i + 1} · ${dr.rarity}</span>
              <b>${dr.title}</b>
              <span class="m">${dr.sub}</span>
            </div>`).join('')}
          </div>
          <button class="b go" id="mcResOk">ЗАБРАТЬ ВСЁ ✓</button>
        </div>
      </div>`;
    const close = () => ov.classList.add('hidden');
    ov.querySelector('#mcResClose').onclick = close;
    ov.querySelector('#mcResOk').onclick = close;
    ov.onclick = e => { if (e.target === ov) close(); };
  }

  function buildMultiCaseSectionHtml() {
    const ND = getND(), S = ND?.S, fmt = ND?.fmt$ || (v => '$' + v);
    if (!S) return '';
    const defs = getCaseDefs();
    return `<div class="hub-sec"><h3>📦 МУЛЬТИ-ОТКРЫТИЕ КЕЙСОВ (ДО ×5 ЗА РАЗ)</h3>` +
      defs.map(c => {
        const have = Math.max(0, Number(S.cases?.[c.idx]) || 0);
        return `<div class="hub-card" style="border-color:${c.col}55">
          <div class="row"><b style="color:${c.col}">${c.name}</b><span class="badge mono">ЕСТЬ: ${have} · ${fmt(c.pr, true)}</span></div>
          <div class="mc-qty-row">
            ${[1, 2, 3, 4, 5].map(q => {
              const need = Math.max(0, q - have), cost = need * c.pr;
              const dis = need > 0 && S.cash < cost;
              return `<button class="b ${have >= q ? 'go' : 'on'}" data-ha="opencase" data-ci="${c.idx}" data-qty="${q}" ${dis ? 'disabled' : ''}>×${q}</button>`;
            }).join('')}
          </div>
        </div>`;
      }).join('') + `</div>`;
  }

  // ===== ОТРИСОВКА ЛОКАЦИИ «ПОДПОЛЬНАЯ МАСТЕРСКАЯ И СВАЛКА» =====
  function renderUnderground() {
    const ND = getND(), E = ensureExpState(), exp = getExp(), body = document.getElementById('ugBody');
    if (!ND || !E || !body) return;
    document.querySelectorAll('#ugTabs button').forEach(b => b.classList.toggle('on', b.dataset.ugtab === UG.tab));
    const S = ND.S, curCar = getCars()[S.cur] || { n: 'Авто' }, q = ND.st(S.cur), fmt = ND.fmt$;
    let h = '';

    if (UG.tab === 'scrap') {
      h += `<div class="hub-sec"><h3>АВТОСВАЛКА · СБОРКА КОРЧА С НУЛЯ</h3>` + (exp.PROJECT_CARS || []).map(pr => {
        const stP = E.projects[pr.id] || { bought: false, parts: 0, finished: false }, total = pr.partsNeeded.length;
        return `<div class="hub-card" style="border-color:#5c2b22"><div class="row"><b>${pr.name}</b><span class="badge mono">${stP.finished ? 'СОБРАН ✓' : (stP.bought ? `${stP.parts}/${total}` : fmt(pr.baseCost))}</span></div><div class="m">${pr.bonusDesc}</div>
        ${!stP.bought ? `<button class="b on" data-ha="projbuy" data-v="${pr.id}" ${S.cash < pr.baseCost ? 'disabled' : ''}>КУПИТЬ РЖАВЫЙ КУЗОВ · ${fmt(pr.baseCost)}</button>`
          : (!stP.finished ? `<div class="m mono">Узел: <b style="color:#fde68a">${pr.partsNeeded[stP.parts]}</b></div><button class="b go" data-ha="projpart" data-v="${pr.id}" ${S.cash < pr.partCost ? 'disabled' : ''}>ПОСТАВИТЬ УЗЕЛ · ${fmt(pr.partCost)}</button>` : '<span class="badge r3">PROJECT CAR В ГАРАЖЕ</span>')}</div>`;
      }).join('') + `</div>
      <div class="hub-sec"><h3>ЗАКАЗЫ ПОДПОЛЬНЫХ КЛИЕНТОВ</h3>` + (exp.CLIENT_ORDERS || []).map(co => {
        const done = !!E.clientDone[co.id], ok = checkClientOrder(co, q);
        return `<div class="hub-card"><div class="row"><b>${co.client}</b><span class="badge mono" style="color:#6ee0a0">${done ? '✓' : fmt(co.pay, true)}</span></div><div class="m">${co.task}</div><button class="b ${ok && !done ? 'go' : ''}" data-ha="clientok" data-v="${co.id}" ${done || !ok ? 'disabled' : ''}>${done ? 'СДАНО' : (ok ? 'СДАТЬ СБОРКУ' : 'ПОДГОНИ АВТО ПОД ТЗ')}</button></div>`;
      }).join('') + `</div>`;
    }

    if (UG.tab === 'mechanic') {
      const tt = exp.TRUST_TUNE || { cost: 45000, successChance: 0.65, rebuildCost: 65000 }, chip = q.chipped || 0;
      const hyp = exp.UG_HYPER_UPGRADE || { cost: 4500000000, addHp: 500 };
      const curUgHp = Number(q.ugBonusHp) || 0;
      const hasHyper = curUgHp >= hyp.addHp;
      const curTotalHp = ND.stats(S.cur).hp;
      h += `<div class="hub-sec"><h3>⚡ ПОДПОЛЬНЫЙ ФОРСАЖ +${hyp.addHp} Л.С. (ЛЮБОЕ АВТО)</h3>
        <div class="hub-card" style="border-color:${hasHyper ? '#3fb977' : '#f59e0b'};background:linear-gradient(180deg,#1c1614,#121016)">
          <div class="row"><b style="color:#fde68a">${curCar.n} · Сейчас ${curTotalHp} л.с.</b><span class="badge mono" style="color:${hasHyper ? '#6ee0a0' : '#f59e0b'}">${hasHyper ? '+' + curUgHp + ' Л.С. ✓' : '$4.50B'}</span></div>
          <div class="m">Секретная доработка мотора на любую машину в гараже — навсегда даёт <b>+${hyp.addHp} л.с.</b> поверх всех лимитов класса.</div>
          <button class="b ${hasHyper ? 'on' : 'go'}" data-ha="ughyper" ${hasHyper || S.cash < hyp.cost ? 'disabled' : ''}>${hasHyper ? 'ФОРСАЖ +500 Л.С. УСТАНОВЛЕН ✓' : 'УСТАНОВИТЬ +500 Л.С. · ' + fmt(hyp.cost, true)}</button>
        </div>
      </div>
      <div class="hub-sec"><h3>ПОДПОЛЬНЫЙ ТЮНИНГ НА ДОВЕРИИ (${curCar.n})</h3>
        <div class="hub-card" style="border-color:${chip === 1 ? '#3fb977' : (chip === -1 ? '#c93446' : '#3d242e')}">
          <div class="row"><b>Прошивка мозгов без стенда</b><span class="badge mono">${chip === 1 ? 'CHIPPED +6%' : (chip === -1 ? 'МОТОР УЛОЖЕН -20%' : 'СТОК')}</span></div>
          <div class="m">65% шанс выжать +6% сверх лимита класса. 35% шанс положить мотор до капиталки.</div>
          ${chip === -1 ? `<button class="b on" data-ha="trustfix" ${S.cash < tt.rebuildCost ? 'disabled' : ''}>КАПИТАЛЬНЫЙ РЕБИЛД · ${fmt(tt.rebuildCost)}</button>`
            : `<button class="b crim" data-ha="trustroll" ${chip === 1 || S.cash < tt.cost ? 'disabled' : ''}>${chip === 1 ? 'УЖЕ ПРОШИТ ✓' : 'РИСКНУТЬ И ПРОШИТЬ · ' + fmt(tt.cost)}</button>`}
        </div>
        <div class="hub-card">
          <div class="row"><b>Слипер · Маскировка под сток</b><span class="badge mono">СКРЫТО -${q.sleeperHide || 0}% PI</span></div>
          ${(exp.SLEEPER_MODS || []).map(sm => `<div class="row"><span class="m">${sm.name}</span><button class="b ${(q.sleeperHide || 0) >= sm.hidePct ? 'on' : 'go'}" style="padding:4px 8px;font-size:9px" data-ha="sleeper" data-v="${sm.id}" ${(q.sleeperHide || 0) >= sm.hidePct || S.cash < sm.pr ? 'disabled' : ''}>${(q.sleeperHide || 0) >= sm.hidePct ? 'СТОИТ' : fmt(sm.pr)}</button></div>`).join('')}
        </div>
        <div class="hub-card">
          <div class="row"><b>Подпольный бокс: Перекраска и сервис</b><span class="badge mono">ШИНЫ ${Math.round(q.tire ?? 100)}% · ТУРБО ${Math.round(q.turboHp ?? 100)}%</span></div>
          <div class="hub-grid2">
            <button class="b on" data-ha="ugpaint" ${S.cash < 3500 ? 'disabled' : ''}>СМЕНИТЬ ЦВЕТ · $3,500</button>
            <button class="b go" data-ha="ugfix" ${S.cash < 6000 ? 'disabled' : ''}>РЕМОНТ 100% · $6,000</button>
          </div>
        </div>
      </div>`;
    }

    if (UG.tab === 'market') {
      const curLoan = Math.round((curCar.pr || 0) * 0.6), ownedCnt = Object.keys(S.o || {}).filter(k => S.o[k]).length;
      const cdMin = Math.max(0, Math.ceil((E.sabotageLast + 3600000 - Date.now()) / 60000));
      h += buildMultiCaseSectionHtml() + `<div class="hub-sec"><h3>ЧЁРНЫЙ РЫНОК (НОМЕРНЫЕ ДЕТАЛИ)</h3>` + (exp.SERIAL_PARTS || []).map(sp => {
        const sold = E.serialOwned.filter(x => x.id === sp.id).length;
        return `<div class="hub-card"><div class="row"><b style="color:${sp.col}">${sp.name}</b><span class="badge mono">#${sold + 1}/${sp.maxEdition}</span></div><button class="b go" data-ha="buyserial" data-v="${sp.id}" ${sold >= sp.maxEdition || S.cash < sp.pr ? 'disabled' : ''}>${sold >= sp.maxEdition ? 'РАСПРОДАНО' : fmt(sp.pr, true)}</button></div>`;
      }).join('') + `</div>
      <div class="hub-sec"><h3>ЛОМБАРД (ЗАКЛАД АВТО НА 24Ч)</h3>
        <div class="hub-card"><div class="row"><b>${curCar.n}</b><span class="badge mono">${fmt(curLoan, true)}</span></div>
        <button class="b crim" data-ha="pawnput" ${ownedCnt <= 1 || curLoan < 1000 || E.pawns[S.cur] ? 'disabled' : ''}>${E.pawns[S.cur] ? 'В ЗАЛОГЕ' : 'ЗАЛОЖИТЬ ЗА ' + fmt(curLoan, true)}</button>
        ${Object.keys(E.pawns).map(ci => `<div class="row"><span class="m mono">${getCars()[Number(ci)]?.n || 'Авто'}</span><button class="b go" style="padding:4px 8px;font-size:9px" data-ha="pawnbuy" data-v="${ci}" ${S.cash < E.pawns[ci].repay ? 'disabled' : ''}>ВЫКУП ${fmt(E.pawns[ci].repay, true)}</button></div>`).join('')}</div>
      </div>
      <div class="hub-sec"><h3>ОХОТА · ДИВЕРСИИ · ОБМЕН С ДРУЗЬЯМИ</h3>
        <div class="hub-card"><button class="b crim" data-ha="bountyhunt">☠ ВЗЯТЬ КОНТРАКТ НА ГОЛОВУ ($45K–$160K) ▸</button></div>
        <div class="hub-card"><div class="row"><b>Диверсия</b><span class="badge mono">${cdMin > 0 ? 'КД ' + cdMin + 'м' : 'ГОТОВО'}</span></div><input class="text-input" id="hub-sab-nick" placeholder="Ник соперника"><div class="hub-grid3">${(exp.SABOTAGE_OPS || []).map(op => `<button class="b" style="padding:5px 3px;font-size:9px" data-ha="sabotage" data-v="${op.id}" ${cdMin > 0 || S.cash < op.cost ? 'disabled' : ''}>${op.name}<br>${fmt(op.cost, true)}</button>`).join('')}</div></div>
        <div class="hub-card"><div class="row"><input class="text-input" id="hub-trade-in" placeholder="Код обмена TRD-..."><button class="b go" data-ha="trdclaim">ЗАБРАТЬ</button></div><button class="b blu" data-ha="trdmake" ${!(S.inv && S.inv.length) ? 'disabled' : ''}>ОТПРАВИТЬ ДЕТАЛЬ ДРУГУ (${(S.inv || []).length})</button></div>
        <div class="hub-card"><b>Трофейные номера (${E.trophyPlates.length})</b>${E.trophyPlates.slice(0, 5).map(tp => `<div class="row mono" style="font-size:9.5px"><b style="color:#ebb434">[${tp.txt}|${tp.reg}]</b><span class="m">${tp.fromNick}</span></div>`).join('') || '<div class="m">Выигрывай дуэли на $25K+</div>'}</div>
      </div>`;
    }

    body.innerHTML = h;
    drawUgCanvas();
  }

  // ===== ОТРИСОВКА ОСНОВНОГО ХАБА (УЛИЦЫ + ОБЩИЙ ЗАХВАТ + ТУРНИРЫ + ТОП КЛАНОВ) =====
  function renderHub() {
    const ND = getND(), E = ensureExpState(), exp = getExp(), body = document.getElementById('hubBody');
    if (!ND || !E || !body) return;
    document.querySelectorAll('#hubTabs button').forEach(b => b.classList.toggle('on', b.dataset.htab === HUB.tab));
    const S = ND.S, s = ND.stats(S.cur), fmt = ND.fmt$, cars = getCars();
    let h = '';

    if (HUB.tab === 'streets') {
      const myTax = Object.keys(E.taxBanks || {}).reduce((a, dk) => {
        const holder = GLOBAL.territories[dk];
        const isMine = holder && holder.ownerNick?.toLowerCase() === String(S.nick || '').toLowerCase();
        return a + (isMine ? (E.taxBanks[dk]?.bank || 0) : 0);
      }, 0);

      h += `<div class="hub-sec"><h3>ЖИВЫЕ СПЕЦОПЕРАЦИИ В ГОРОДЕ (С ФИЗИКОЙ И GPS)</h3>
        <div class="hub-grid2">
          <button class="b crim" data-ha="cityop" data-v="heist">УГОН · ВЗЛОМ + ПОБЕГ</button>
          <button class="b on" data-ha="cityop" data-v="convoy">КАРАВАН · ТАРАН БОЙ</button>
          <button class="b blu" data-ha="cityop" data-v="vip">VIP · ЖИВЫЕ ЗАСАДЫ</button>
          <button class="b" data-ha="cityop" data-v="purge">СУДНАЯ НОЧЬ (3 БОТА)</button>
        </div>
        <button class="b go" data-ha="cityop" data-v="sprint">ЖИВОЙ УЛИЧНЫЙ СПРИНТ ПО ГОРОДУ (4 КТ) ▸</button>
      </div>
      <div class="hub-sec">
        <div class="row"><h3>ОБЩИЙ ЗАХВАТ ТЕРРИТОРИЙ (PvP СЕРВЕР)</h3>${myTax > 0 ? `<button class="b go" style="padding:4px 8px;font-size:9px" data-ha="claimtax">НАЛОГ ${fmt(myTax, true)}</button>` : ''}</div>
        <div class="m">Территории общие на всех игроков! Отжимай районы у других игроков и защищай свои.</div>
        <div class="hub-grid2">` + (window.NDData?.DIST || []).map((d, dk) => {
          const t = GLOBAL.territories[dk];
          const isMe = t && String(t.ownerNick || '').toLowerCase() === String(S.nick || '').toLowerCase();
          const holderLbl = t ? `${t.ownerClan ? '[' + t.ownerClan + '] ' : ''}${t.ownerNick}` : 'СВОБОДЕН';
          const hasGh = !!(t && (t.hasGhost || (Array.isArray(t.ghost) && t.ghost.length >= 2)));
          const subCar = t ? `${(cars[t.car]?.n || 'Авто').slice(0, 11)} · ${t.bestTime ? Number(t.bestTime).toFixed(2) + 'с' : (t.hp + 'л.с.')}${hasGh ? ' 🎬' : ''}` : 'Пусто · Запиши заезд!';
          return `<div class="hub-card" style="padding:7px;border-color:${isMe ? '#ebb434' : (t ? '#3b2430' : '#252e42')}">
            <div class="row"><b style="font-size:10px">${d.n}</b><span class="mono" style="font-size:8px;color:${isMe ? '#ebb434' : (t ? '#ff8a96' : '#6ee0a0')}">${t ? '👑 ' + holderLbl.slice(0, 11) : 'ПУСТО'}</span></div>
            <div class="m mono" style="font-size:8.5px">${subCar}</div>
            <button class="b ${isMe ? 'on' : 'crim'}" style="padding:4px;font-size:9px" data-ha="kingchal" data-v="${dk}" ${isMe ? 'disabled' : ''}>${isMe ? 'ТВОЙ РАЙОН' : (t ? 'ОТЖАТЬ У ' + t.ownerNick.slice(0, 8) : 'ЗАХВАТИТЬ ▸')}</button>
          </div>`;
        }).join('') + `</div></div>
        <div class="hub-sec"><h3>СЕЗОННЫЕ КОНТРАКТЫ И СХОДКИ</h3>` + (exp.SEASON_CONTRACTS || []).map(sc => {
          const done = !!E.seasonDone[sc.id], ok = (S.w || 0) >= sc.goals.drag && (S.jobs || 0) >= sc.goals.jobs;
          return `<div class="hub-card"><div class="row"><b>${sc.title}</b><span class="badge mono">${done ? '✓' : fmt(sc.prize, true)}</span></div><div class="m mono">Побед ${Math.min(S.w || 0, sc.goals.drag)}/${sc.goals.drag} · Заказов ${Math.min(S.jobs || 0, sc.goals.jobs)}/${sc.goals.jobs}</div><button class="b ${ok && !done ? 'go' : ''}" data-ha="seasonok" data-v="${sc.id}" ${done || !ok ? 'disabled' : ''}>${done ? 'ЗАБРАНО' : (ok ? 'ЗАБРАТЬ' : 'В ПРОЦЕССЕ')}</button></div>`;
        }).join('') + (exp.MEETUPS || []).map(mt => `<div class="hub-card"><div class="row"><b>${mt.name}</b><span class="badge mono">${fmt(mt.pot, true)}</span></div><button class="b on" data-ha="meetup" data-v="${mt.id}" ${s.pi < mt.minPi ? 'disabled' : ''}>НА СХОДКУ ▸</button></div>`).join('') + `</div>
        <div class="hub-sec"><h3>ДОСКА ЛЕГЕНД</h3><div class="hub-card">${E.legends.slice(0, 6).map(lg => `<div class="hub-feed-row"><span class="badge" style="font-size:8px">${getDist(lg.dk).n}</span><span>${lg.text}</span></div>`).join('')}</div></div>`;
    }

    if (HUB.tab === 'tourney') {
      const duel = ensureLiveDuel(), warDk = Math.floor(Date.now() / 3600000) % Math.max(1, (window.NDData?.DIST || []).length);
      h += `<div class="hub-sec">
          <div class="row"><h3>🏆 ТОП КЛАНОВ ГОРОДА (ВСЕ ИГРОКИ)</h3><button class="b" style="padding:3px 7px;font-size:8.5px" data-ha="refclans">ОБНОВИТЬ</button></div>
          <div class="hub-card">${buildClanLeaderboardHtml()}</div>
        </div>
        <div class="hub-sec"><h3>ТОТАЛИЗАТОР 1v1</h3><div class="hub-card" style="border-color:var(--acc)"><div class="row"><span class="badge r3">LIVE</span><span class="m mono">${duel.a.nick} vs ${duel.b.nick}</span></div>
        <div class="row"><input class="text-input" id="hub-bet-amt" type="number" value="5000" min="1000" style="width:95px"><button class="b go" style="flex:1" data-ha="bet" data-v="a">1-Й ×${duel.a.odds}</button><button class="b blu" style="flex:1" data-ha="bet" data-v="b">2-Й ×${duel.b.odds}</button></div></div></div>
        <div class="hub-sec"><h3>ТУРНИРЫ 4 / 8 ИГРОКОВ</h3>` + (HUB.tourney
          ? `<div class="hub-card"><div class="row"><b>${HUB.tourney.name}</b><span class="badge mono">РАУНД ${HUB.tourney.round}/${HUB.tourney.rounds}</span></div><button class="b crim" data-ha="trnplay">СТАРТ РАУНДА ▸</button></div>`
          : (exp.TOURNAMENTS || []).map(tr => `<div class="hub-card"><div class="row"><b>${tr.name}</b><span class="badge mono">${fmt(Math.round(tr.buyIn * tr.potMul), true)}</span></div><button class="b on" data-ha="trnjoin" data-v="${tr.id}" ${S.cash < tr.buyIn ? 'disabled' : ''}>ВОЙТИ · ${fmt(tr.buyIn, true)}</button></div>`).join('')) + `</div>
        <div class="hub-sec"><h3>ВОЙНА КЛАНОВ · ЭСТАФЕТА · ДРИФТ-БАТТЛ</h3>
        <div class="hub-card"><button class="b crim" data-ha="clanwar" data-v="${warDk}" ${S.clan ? '' : 'disabled'}>⚔ БОЙ ЗА ${getDist(warDk).n.toUpperCase()} (+25 ОЧК)</button>
        <div class="hub-grid2"><button class="b on" data-ha="relay" data-v="2">ЭСТАФЕТА 2v2</button><button class="b blu" data-ha="relay" data-v="3">ЭСТАФЕТА 3v3</button></div>
        <div class="hub-grid2"><button class="b crim" data-ha="streamrace" ${S.cash < 30000 ? 'disabled' : ''}>СТРИМ $30K</button><button class="b go" data-ha="driftbattle">ДРИФТ-БАТТЛ</button></div></div></div>`;
    }

    body.innerHTML = h;
    body.querySelectorAll('[data-joinclan]').forEach(jb => {
      jb.onclick = () => {
        const tag = jb.dataset.joinclan;
        const cl = GLOBAL.clans.find(x => x.tag === tag);
        window.NDWsSend?.({ t: 'clan_act', act: 'join', tag });
        if (cl && S && !S.clan) {
          S.clan = { tag: cl.tag, name: cl.name, col: cl.col, lvl: cl.lvl || 1, bank: cl.bank || 0, rep: cl.rep || 0 };
          ND.save(); ND.ui?.(); renderHub();
          ND.say(`ТЫ ВСТУПИЛ В КЛАН [${cl.tag}]!`, 1.8);
        }
      };
    });
  }

  let pendingSpecial = null;
  function launchTrackedRace(opts) {
    const ND = getND(), cars = getCars(), s = ND.stats(ND.S.cur);
    let oppCi = opts.oppCar != null ? Math.max(0, Math.min(cars.length - 1, opts.oppCar)) : -1;
    if (oppCi < 0) {
      let bestDiff = 1e9;
      cars.forEach((c, idx) => {
        const diff = Math.abs((c.hp / Math.max(600, c.w)) * 1000 - s.pi * (opts.hpMul || 1));
        if (diff < bestDiff) { bestDiff = diff; oppCi = idx; }
      });
    }
    pendingSpecial = opts;
    const maxDk = Math.max(0, (window.NDData?.DIST?.length || 8) - 1);
    const oppHp = opts.oppHp ? Math.max(95, opts.oppHp) : Math.max(95, Math.round((s.pi * (opts.hpMul || 1) * 1.12 * (cars[oppCi]?.w || 1200)) / 1000));
    ND.startRace(null, {
      name: opts.name, car: oppCi, oppCol: opts.oppCol,
      hp: oppHp,
      prize: opts.prize, dist: opts.dist || 402, wet: opts.wet || 0, dk: Math.min(maxDk, opts.dk || 0)
    });
  }

  function rerenderActive() {
    if (UG.open) renderUnderground();
    if (HUB.open) renderHub();
  }

  function handleAction(code, btn) {
    const ND = getND(), E = ensureExpState(), exp = getExp();
    if (!ND || !E) return;
    const S = ND.S, q = ND.st(S.cur), cars = getCars();

    if (code === 'refclans') { requestGlobalSync(); ND.say('ОБНОВЛЯЕМ...', 0.9); return; }
    if (code === 'cityop') { closeHub(); closeUnderground(); window.NDExpCore?.startCityOperation?.(btn.dataset.v); return; }
    if (code === 'ugpaint') {
      if (S.cash < 3500) return;
      S.cash -= 3500;
      q.c = ((q.c || 0) + 1) % Math.max(1, (window.NDData?.COL?.length || 10));
      ND.save(); window.NDAudio?.beep?.(820, 0.12); ND.say('КУЗОВ ПЕРЕКРАШЕН В ПОДПОЛЬЕ!', 1.5);
      rerenderActive(); ND.ui?.(); return;
    }
    if (code === 'ugfix') {
      if (S.cash < 6000) return;
      S.cash -= 6000; q.tire = 100; q.turboHp = 100; if (q.fuel != null) q.fuel = 100;
      ND.save(); window.NDAudio?.beep?.(880, 0.14); ND.say('ПОЛНЫЙ РЕМОНТ И ОБСЛУЖИВАНИЕ 100%!', 1.6);
      rerenderActive(); ND.ui?.(); return;
    }
    if (code === 'clientok') {
      const co = (exp.CLIENT_ORDERS || []).find(x => x.id === btn.dataset.v);
      if (!co || E.clientDone[co.id] || !checkClientOrder(co, q)) return;
      E.clientDone[co.id] = 1; S.cash += co.pay; S.rep += co.rep; S.jobs = (S.jobs || 0) + 1; ND.save(); ND.say('ЗАКАЗ СДАН!', 1.6); rerenderActive(); return;
    }
    if (code === 'projbuy') {
      const pr = (exp.PROJECT_CARS || []).find(x => x.id === btn.dataset.v);
      if (!pr || S.cash < pr.baseCost) return;
      S.cash -= pr.baseCost; E.projects[pr.id] = { bought: true, parts: 0, finished: false }; ND.save(); rerenderActive(); return;
    }
    if (code === 'projpart') {
      const pr = (exp.PROJECT_CARS || []).find(x => x.id === btn.dataset.v), stP = pr && E.projects[pr.id];
      if (!stP || stP.finished || S.cash < pr.partCost) return;
      S.cash -= pr.partCost; stP.parts++;
      if (stP.parts >= pr.partsNeeded.length) {
        stP.finished = true;
        let ci = cars.findIndex(c => c && pr.rewardCarMatch.test(c.n || ''));
        if (ci < 0) ci = Math.max(0, cars.length - 3);
        S.o[ci] = 1; ND.say(`СОБРАН: ${cars[ci]?.n}!`, 2.2);
      }
      ND.save(); rerenderActive(); return;
    }
    if (code === 'trustroll') {
      const tt = exp.TRUST_TUNE || { cost: 45000, successChance: 0.65 };
      if (S.cash < tt.cost) return; S.cash -= tt.cost;
      q.chipped = Math.random() < tt.successChance ? 1 : -1;
      ND.save(); ND.say(q.chipped === 1 ? 'ЧИП +6% УСТАНОВЛЕН!' : 'МОТОР УЛОЖЕН (-20%)!', 2.0); rerenderActive(); return;
    }
    if (code === 'trustfix') {
      const fee = exp.TRUST_TUNE?.rebuildCost || 65000;
      if (S.cash < fee) return; S.cash -= fee; q.chipped = 0; q.turboHp = 100; ND.save(); rerenderActive(); return;
    }
    if (code === 'sleeper') {
      const sm = (exp.SLEEPER_MODS || []).find(x => x.id === btn.dataset.v);
      if (!sm || S.cash < sm.pr) return; S.cash -= sm.pr; q.sleeperHide = sm.hidePct; ND.save(); rerenderActive(); return;
    }
    if (code === 'claimtax') {
      let tot = 0;
      Object.keys(E.taxBanks || {}).forEach(dk => {
        const holder = GLOBAL.territories[dk];
        if (holder && holder.ownerNick?.toLowerCase() === String(S.nick || '').toLowerCase() && E.taxBanks[dk].bank > 0) {
          tot += E.taxBanks[dk].bank; E.taxBanks[dk].bank = 0;
        }
      });
      if (tot > 0) { S.cash += tot; ND.save(); ND.say('+' + ND.fmt$(tot, true), 1.8); rerenderActive(); } return;
    }
    if (code === 'ughyper') {
      const hyp = exp.UG_HYPER_UPGRADE || { cost: 4500000000, addHp: 500 };
      if ((Number(q.ugBonusHp) || 0) >= hyp.addHp || S.cash < hyp.cost) return;
      S.cash -= hyp.cost;
      q.ugBonusHp = hyp.addHp;
      if (q.u) {
        try { Object.defineProperty(q.u, '_ugBonusHp', { value: hyp.addHp, writable: true, enumerable: false, configurable: true }); } catch {}
      }
      ND.save();
      window.NDAudio?.beep?.(980, 0.22, 'triangle', 0.1);
      ND.say(`ПОДПОЛЬНЫЙ ФОРСАЖ! ${cars[S.cur]?.n || 'АВТО'} +${hyp.addHp} Л.С.!`, 2.6);
      rerenderActive();
      ND.ui?.();
      return;
    }
    if (code === 'opencase') {
      openMultipleCases(Number(btn.dataset.ci), Number(btn.dataset.qty));
      return;
    }
    if (code === 'kingchal') {
      const dk = Number(btn.dataset.v);
      const holder = GLOBAL.territories[dk];
      closeHub(); closeUnderground();
      if (!holder) {
        // ПУСТАЯ ТЕРРИТОРИЯ: соло-заезд с записью призрака (проехал 402м — район твой!)
        window.NDExpCore?.setActiveGhost?.(null);
        pendingSpecial = { tag: 'king_empty', dk };
        const maxDk = Math.max(0, (window.NDData?.DIST?.length || 8) - 1);
        ND.say(`ЗАХВАТ ${getDist(dk).n.toUpperCase()}: ПРОЕДЬ 402м, ТВОЙ ЗАЕЗД ЗАПИШЕТСЯ ДЛЯ ЗАЩИТЫ!`, 2.4);
        ND.startRace(null, {
          ta: 1,
          name: `Захват: ${getDist(dk).n}`,
          car: 0, hp: 100,
          prize: Math.round(ND.streetBasePrize(dk) * 1.5),
          dist: 402, wet: 0, dk: Math.min(maxDk, dk)
        });
      } else {
        // ЗАНЯТАЯ ТЕРРИТОРИЯ: заезд строго против реальной записи (призрака) владельца!
        window.NDExpCore?.setActiveGhost?.(holder);
        pendingSpecial = { tag: 'king_take', dk, holderTime: Number(holder.bestTime) || 0, holderNick: holder.ownerNick };
        const maxDk = Math.max(0, (window.NDData?.DIST?.length || 8) - 1);
        const oppCi = Math.max(0, Math.min(cars.length - 1, Number(holder.car) || 0));
        ND.say(`ЗАЕЗД ПРОТИВ ЗАПИСИ ${holder.ownerNick} (${holder.bestTime ? Number(holder.bestTime).toFixed(2) + 'с' : ''})!`, 2.4);
        ND.startRace(null, {
          name: `Запись: ${holder.ownerNick}`,
          car: oppCi,
          oppCol: holder.col || 0,
          oppExt: holder.ext || {},
          hp: Math.max(95, Number(holder.hp) || 200),
          prize: Math.round(ND.streetBasePrize(dk) * 2.2),
          dist: 402, wet: 0, dk: Math.min(maxDk, dk)
        });
      }
      return;
    }
    if (code === 'seasonok') { const sc = (exp.SEASON_CONTRACTS || []).find(x => x.id === btn.dataset.v); if (!sc || E.seasonDone[sc.id]) return; E.seasonDone[sc.id] = 1; S.cash += sc.prize; S.rep += 35; ND.save(); rerenderActive(); return; }
    if (code === 'meetup') { const mt = (exp.MEETUPS || []).find(x => x.id === btn.dataset.v); if (!mt) return; closeHub(); launchTrackedRace({ tag: 'meetup', dk: mt.dk, name: mt.name, hpMul: 1.04, prize: mt.pot, dist: mt.dk === 7 ? 804 : 402 }); return; }
    if (code === 'pawnput') { const loan = Math.round((cars[S.cur]?.pr || 0) * 0.6); if (loan < 1000) return; S.cash += loan; E.pawns[S.cur] = { loan, repay: Math.round(loan * 1.15), until: Date.now() + 86400000 }; ND.save(); rerenderActive(); return; }
    if (code === 'pawnbuy') { const pw = E.pawns[btn.dataset.v]; if (!pw || S.cash < pw.repay) return; S.cash -= pw.repay; delete E.pawns[btn.dataset.v]; ND.save(); rerenderActive(); return; }
    if (code === 'buyserial') {
      const sp = (exp.SERIAL_PARTS || []).find(x => x.id === btn.dataset.v); if (!sp || S.cash < sp.pr) return;
      const num = E.serialOwned.filter(x => x.id === sp.id).length + 1; if (num > sp.maxEdition) return;
      S.cash -= sp.pr; E.serialOwned.push({ uid: 'sr_' + Date.now(), id: sp.id, name: sp.name, u: sp.u, num, max: sp.maxEdition });
      q.u[sp.u] = Math.min(12, (q.u[sp.u] || 0) + 1); ND.save(); ND.say(`${sp.name} #${num} ПОСТАВЛЕНА!`, 1.8); rerenderActive(); return;
    }
    if (code === 'trdmake') {
      if (!S.inv?.length) return;
      const it = S.inv.pop(), codeStr = 'TRD-' + btoa(unescape(encodeURIComponent(JSON.stringify({ n: it.name, u: it.u, t: it.tier, s: it.sell, f: S.nick }))));
      ND.save(); try { navigator.clipboard.writeText(codeStr); } catch {} prompt('Код для друга:', codeStr); rerenderActive(); return;
    }
    if (code === 'trdclaim') {
      const raw = (document.getElementById('hub-trade-in')?.value || '').trim(); if (!raw.startsWith('TRD-')) return;
      try { const d = JSON.parse(decodeURIComponent(escape(atob(raw.slice(4))))); S.inv.push({ kind: 'part', id: Date.now(), u: d.u || 0, tier: d.t || 0, name: d.n || 'Деталь', sell: d.s || 2000 }); ND.save(); ND.say('ПОЛУЧЕНО: ' + d.n, 1.8); rerenderActive(); } catch {} return;
    }
    if (code === 'bountyhunt') { closeHub(); closeUnderground(); launchTrackedRace({ tag: 'bounty', dk: 4, name: '☠ ЦЕЛЬ ОХОТЫ', hpMul: 1.06, prize: Math.round(45000 + Math.random() * 115000), dist: 402 }); return; }
    if (code === 'sabotage') {
      const op = (exp.SABOTAGE_OPS || []).find(x => x.id === btn.dataset.v), tgt = (document.getElementById('hub-sab-nick')?.value || '').trim();
      if (!op || S.cash < op.cost || tgt.length < 2) return; S.cash -= op.cost; E.sabotageLast = Date.now(); ND.save(); ND.say('ДИВЕРСИЯ НА ' + tgt, 1.8); rerenderActive(); return;
    }
    if (code === 'bet') {
      const amt = Math.max(1000, Math.round(Number(document.getElementById('hub-bet-amt')?.value) || 0)); if (S.cash < amt) return;
      const duel = ensureLiveDuel(); S.cash -= amt;
      const aWon = Math.random() < duel.pA, win = (btn.dataset.v === 'a' && aWon) || (btn.dataset.v === 'b' && !aWon);
      if (win) { const w = Math.round(amt * (btn.dataset.v === 'a' ? duel.a.odds : duel.b.odds)); S.cash += w; ND.say('СТАВКА ЗАШЛА +' + ND.fmt$(w, true), 2.0); }
      else ND.say('СТАВКА НЕ ЗАШЛА', 1.8);
      HUB.liveDuel = null; ND.save(); rerenderActive(); return;
    }
    if (code === 'trnjoin') { const tr = (exp.TOURNAMENTS || []).find(x => x.id === btn.dataset.v); if (!tr || S.cash < tr.buyIn) return; S.cash -= tr.buyIn; HUB.tourney = { id: tr.id, name: tr.name, round: 1, rounds: tr.size === 8 ? 3 : 2, pot: Math.round(tr.buyIn * tr.potMul) }; ND.save(); rerenderActive(); return; }
    if (code === 'trnplay' && HUB.tourney) { const t = HUB.tourney; closeHub(); launchTrackedRace({ tag: 'tourney', dk: 6, name: `${t.name} Р.${t.round}`, hpMul: 0.98 + t.round * 0.05, prize: t.round >= t.rounds ? t.pot : Math.round(t.pot * 0.15), dist: 402 }); return; }
    if (code === 'clanwar') { const dk = Number(btn.dataset.v); closeHub(); launchTrackedRace({ tag: 'clanwar', dk, name: '⚔ Война кланов', hpMul: 1.04, prize: Math.round(ND.streetBasePrize(dk) * 1.4), dist: 402 }); return; }
    if (code === 'relay') { const legs = Number(btn.dataset.v) || 2; closeHub(); launchTrackedRace({ tag: 'relay', dk: 0, name: `Эстафета ${legs}v${legs}`, hpMul: 1.03, prize: Math.round(ND.streetBasePrize(0) * 2.2), dist: 402 }); return; }
    if (code === 'streamrace') { if (S.cash < 30000) return; S.cash -= 30000; ND.save(); closeHub(); launchTrackedRace({ tag: 'stream', dk: 3, name: 'Стрим-рейсинг', hpMul: 1.05, prize: 95000, dist: 402, wet: 1 }); return; }
    if (code === 'driftbattle') { closeHub(); window.NDDrift?.enter?.({ targetScore: 16000, timeLimit: 45, pay: 55000, snow: !!S.winterMode }); return; }
  }

  let lastHandledRes = null;
  function checkFinish() {
    const ND = getND(); if (!ND || !ND.RT?.res || ND.RT.res === lastHandledRes) return;
    lastHandledRes = ND.RT.res;
    const res = ND.RT.res, E = ensureExpState(), S = ND.S;
    if (res.win && (res.pr || 0) >= 25000 && Math.random() < 0.5) {
      const L = 'АВЕКМНОРСТУХ', rL = () => L[Math.floor(Math.random() * L.length)];
      E.trophyPlates.unshift({ txt: rL() + (100 + Math.floor(Math.random() * 899)) + rL() + rL(), reg: '777', fromNick: ND.RT.R?.nm || 'Соперник' });
    }
    if (!pendingSpecial) { ND.save(); return; }
    const sp = pendingSpecial; pendingSpecial = null;
    const rec = window.NDExpCore?.getLastGhost?.() || { samples: [], finishT: 0 };
    const runTime = +(Math.max(2.2, Number(res.my) || Number(rec.finishT) || 12.5)).toFixed(3);
    const beatGhost = sp.tag === 'king_empty'
      ? (!res.forfeit && runTime > 1 && runTime < 60)
      : (sp.tag === 'king_take' && (res.win || (sp.holderTime > 0 && runTime < sp.holderTime)));

    if ((sp.tag === 'king_empty' || sp.tag === 'king_take' || sp.tag === 'king') && beatGhost) {
      const myHp = ND.stats(S.cur).hp, q = ND.st(S.cur);
      const tgUserId = window.Telegram?.WebApp?.initDataUnsafe?.user?.id || '';
      window.NDWsSend?.({
        t: 'terr_claim',
        dk: sp.dk,
        time: runTime,
        hp: myHp,
        car: S.cur,
        col: q.c || 0,
        ext: q.ext || {},
        ghost: rec.samples,
        profile: { tgId: tgUserId ? String(tgUserId) : undefined, nick: S.nick, clan: S.clan?.tag || '', clanCol: S.clan?.col || '#9e2634', car: S.cur, hp: myHp }
      });
      GLOBAL.territories[sp.dk] = {
        dk: sp.dk, ownerNick: S.nick, ownerClan: S.clan?.tag || '', ownerClanCol: S.clan?.col || '#9e2634',
        hp: myHp, bestTime: runTime, car: S.cur, col: q.c || 0, ext: q.ext || {}, ghost: rec.samples, hasGhost: rec.samples.length >= 2, capturedAt: Date.now()
      };
      try { localStorage.setItem(TERR_CACHE_KEY, JSON.stringify(GLOBAL.territories)); } catch {}
      addLegend(sp.dk, 'king', `${S.nick} захватил ${getDist(sp.dk).n} (${runTime.toFixed(2)}с · запись сохранена)!`);
      ND.say(`РАЙОН ${getDist(sp.dk).n.toUpperCase()} ТВОЙ (${runTime.toFixed(2)}с)! ТВОЙ ЗАЕЗД ЗАПИСАН!`, 2.8);
    } else if (sp.tag === 'king_take') {
      ND.say(`НЕ ОБОГНАЛ ЗАПИСЬ ${sp.holderNick || 'ВЛАДЕЛЬЦА'} (${sp.holderTime ? sp.holderTime.toFixed(2) + 'с' : ''})!`, 2.4);
    } else if (sp.tag === 'tourney' && HUB.tourney) {
      if (res.win) { if (HUB.tourney.round >= HUB.tourney.rounds) { ND.say('ЧЕМПИОН ТУРНИРА!', 2.4); HUB.tourney = null; } else HUB.tourney.round++; }
      else HUB.tourney = null;
    } else if (sp.tag === 'clanwar' && res.win && S.clan) {
      S.clan.rep = (S.clan.rep || 0) + 25;
      pushMyClanToServer();
      ND.say('+25 ОЧКОВ КЛАНУ В ОБЩИЙ ТОП!', 2.0);
    }
    ND.save();
  }

  function install() {
    const ND = getND();
    if (!ND) { setTimeout(install, 120); return; }
    if (ND._expHubInstalled) return;
    ND._expHubInstalled = true;

    injectStyles();
    ensureExpState();
    ensureHubDom();
    bindServerSync();
    syncOfflineLeaderboard();
    updateFabVisibility();
    setTimeout(requestGlobalSync, 800);

    new MutationObserver(() => updateFabVisibility()).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    const sb = document.getElementById('sheetBody');
    if (sb) new MutationObserver(() => decorateActiveSheet()).observe(sb, { childList: true });
    const rp = document.getElementById('racePanel');
    if (rp) new MutationObserver(() => checkFinish()).observe(rp, { childList: true });

    setInterval(() => { if (!UG.open) { syncOfflineLeaderboard(); updateFabVisibility(); } }, 12000);
    setInterval(() => { pushMyClanToServer(); }, 20000);
    window.NDHub = { open: openHub, close: closeHub, openUnderground, closeUnderground, openMultipleCases, onRaceFinishCheck: checkFinish };
  }

  install();
})();
