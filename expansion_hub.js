(() => {
  'use strict';

  const LB_CACHE_KEY = 'nd_offline_lb_cache_v2';
  const HUB = { open: false, tab: 'streets', liveDuel: null, tourney: null };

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
      .hub-fab{position:fixed;left:10px;right:auto!important;bottom:76px;width:auto!important;max-width:128px!important;z-index:24;display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:7px 12px;border-radius:10px;cursor:pointer;background:linear-gradient(180deg,#24151c,#141017);border:1.5px solid #b83242;color:#f5e6e8;box-shadow:0 6px 18px rgba(0,0,0,.6);font-family:"JetBrains Mono",monospace;font-size:10px;font-weight:800}
      .hub-fab span{color:#d99a38}
      .hub-fab.hidden{display:none!important}
      .hub-ws-fab{position:fixed;left:128px;right:auto!important;bottom:76px;width:auto!important;max-width:142px!important;z-index:24;display:inline-flex;align-items:center;justify-content:center;gap:5px;padding:7px 11px;border-radius:10px;cursor:pointer;background:linear-gradient(180deg,#2b2012,#17130e);border:1.5px solid #f59e0b;color:#fde68a;box-shadow:0 6px 18px rgba(0,0,0,.6);font-family:"JetBrains Mono",monospace;font-size:10px;font-weight:800}
      .hub-ws-fab.hidden{display:none!important}
      .hub-inline-card{padding:9px;border-radius:9px;background:linear-gradient(180deg,#181c2a,#121622);border:1px solid #b83242;display:flex;flex-direction:column;gap:6px;margin-bottom:8px}
      .hub-overlay{position:fixed;inset:0;z-index:95;background:rgba(6,8,13,.84);backdrop-filter:blur(5px);display:flex;align-items:center;justify-content:center;padding:10px}
      .hub-overlay.hidden{display:none!important}
      .hub-modal{width:100%;max-width:460px;max-height:88vh;background:#0e121b;border:1.5px solid #2b344a;border-radius:12px;display:flex;flex-direction:column;overflow:hidden}
      .hub-head{display:flex;justify-content:space-between;align-items:center;padding:10px 12px;background:#131824;border-bottom:1px solid #232b3e}
      .hub-head h2{margin:0;font-size:14px;color:#f0f4fc}
      .hub-tabs{display:grid;grid-template-columns:repeat(4,1fr);gap:5px;padding:8px 10px;background:#10141f;border-bottom:1px solid #20283a}
      .hub-tabs .b{padding:7px 3px;font-size:9.5px}
      .hub-body{flex:1;overflow-y:auto;padding:10px;display:flex;flex-direction:column;gap:12px}
      .hub-sec{display:flex;flex-direction:column;gap:6px}
      .hub-sec h3{margin:0;font-size:10.5px;color:#d99a38;font-family:"JetBrains Mono",monospace}
      .hub-card{padding:9px;border-radius:8px;background:#131824;border:1px solid #252e42;display:flex;flex-direction:column;gap:6px}
      .hub-grid2{display:grid;grid-template-columns:repeat(2,1fr);gap:6px}
      .hub-grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:5px}
      .hub-feed-row{display:flex;align-items:center;gap:6px;font-size:10px;color:#cfd6e4;padding:3px 0;border-bottom:1px solid #1e2536}
      .hub-feed-row:last-child{border-bottom:none}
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
    if (!E.districtKings) E.districtKings = {};
    if (!E.clanWarPts) E.clanWarPts = {};
    if (!E.sabotageLast) E.sabotageLast = 0;
    if (!Array.isArray(E.legends) || !E.legends.length) E.legends = [...(getExp().LEGEND_BOARD_SEED || [])];
    S.districtKings = E.districtKings;

    const now = Date.now();
    Object.keys(E.districtKings).forEach(dk => {
      const k = E.districtKings[dk];
      if (k && k.nick === S.nick) {
        const mins = Math.floor((now - (k.lastTick || now)) / 60000);
        if (mins >= 1) { k.taxBank = (k.taxBank || 0) + Math.min(250000, mins * (450 + Number(dk) * 180)); k.lastTick = now; }
      }
    });
    return E;
  }

  function addLegend(dk, type, text) {
    const E = ensureExpState(); if (!E) return;
    E.legends.unshift({ ts: Date.now(), dk: dk || 0, type, text });
    if (E.legends.length > 25) E.legends.length = 25;
    getND()?.save();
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
    const wsFab = document.getElementById('hubWsFab');
    const cl = document.body.classList;
    const onBareMap = cl.contains('mapmode') && !cl.contains('sheet-open') && !cl.contains('inrace') && !cl.contains('city') && !cl.contains('drift') && !cl.contains('poi-open') && !cl.contains('gar-open');
    if (fab) fab.classList.toggle('hidden', !onBareMap);
    if (wsFab) wsFab.classList.toggle('hidden', !onBareMap);
  }

  function decorateActiveSheet() {
    const ND = getND(), body = document.getElementById('sheetBody');
    if (!ND || !body || body.querySelector('.hub-inline-card')) return;
    const sh = ND.RT?.sheet;

    if (sh === 'garage' || sh === 'workshop') {
      const box = document.createElement('div');
      box.className = 'hub-inline-card';
      box.innerHTML = `<div class="row"><b>МАСТЕРСКАЯ+ · КОРЧ · СЛИПЕРЫ</b><button class="b crim" style="padding:5px 9px;font-size:9.5px" data-openhub="garage">ОТКРЫТЬ ▸</button></div>
        <div class="m">Заказы клиентов, Автосвалка (Project Car с нуля), Чип на доверии и маскировка Слипера.</div>`;
      box.querySelector('[data-openhub]').onclick = () => openHub('garage');
      body.insertBefore(box, body.firstChild);
    } else if (sh === 'orders') {
      const box = document.createElement('div');
      box.className = 'hub-inline-card';
      box.innerHTML = `<div class="row"><b>УЛИЦЫ · УГОН (GPS) · КОРОЛЬ УЛИЦЫ</b><button class="b crim" style="padding:5px 9px;font-size:9.5px" data-openhub="streets">ОТКРЫТЬ ▸</button></div>
        <div class="m">Угон и VIP-эскорт с GPS, Караван, Судная ночь, Сходки, Контракты районов и Доска легенд.</div>`;
      box.querySelector('[data-openhub]').onclick = () => openHub('streets');
      body.insertBefore(box, body.firstChild);
    } else if (sh === 'online') {
      syncOfflineLeaderboard();
      const box = document.createElement('div');
      box.className = 'hub-inline-card';
      box.innerHTML = `<div class="row"><b>СТАВКИ 1v1 · ТУРНИРЫ · ЛОМБАРД</b>
        <div class="row" style="gap:4px"><button class="b on" style="padding:5px 8px;font-size:9px" data-openhub="tourney">ТУРНИРЫ</button><button class="b crim" style="padding:5px 8px;font-size:9px" data-openhub="shadows">ТЕНИ</button></div></div>
        <div class="m">Тотализатор на эфиры 1v1, Сетка 4/8, Война кланов, Эстафета, Охота за головами и Обмен лутом.</div>`;
      box.querySelectorAll('[data-openhub]').forEach(b => { b.onclick = () => openHub(b.dataset.openhub); });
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

  function ensureHubDom() {
    if (!document.getElementById('hubFab')) {
      const fab = document.createElement('button');
      fab.id = 'hubFab';
      fab.className = 'hub-fab hidden';
      fab.innerHTML = '<span>★</span> РЕЖИМЫ';
      fab.onclick = () => { window.NDAudio?.init?.(); openHub('streets'); };
      document.body.appendChild(fab);
    }
    if (!document.getElementById('hubWsFab')) {
      const wsf = document.createElement('button');
      wsf.id = 'hubWsFab';
      wsf.className = 'hub-ws-fab hidden';
      wsf.innerHTML = '<span>🔧</span> МАСТЕРСКАЯ';
      wsf.onclick = () => {
        window.NDAudio?.init?.();
        const ND = getND();
        if (!ND) return;
        ND.enterGarage?.();
        setTimeout(() => {
          if (ND.RT) ND.RT.sheet = 'workshop';
          document.querySelector('[data-a="openws"], [data-tab="workshop"], [data-sh="workshop"]')?.click();
          ND.ui?.();
        }, 60);
      };
      document.body.appendChild(wsf);
    }
    if (!document.getElementById('hubOverlay')) {
      const ov = document.createElement('div');
      ov.id = 'hubOverlay';
      ov.className = 'hub-overlay hidden';
      ov.innerHTML = `
        <div class="hub-modal">
          <div class="hub-head">
            <div><h2>ЦЕНТР ГОРОДА</h2><div class="m mono">Выбери раздел ниже</div></div>
            <button class="b" id="hubClose" style="padding:5px 10px">✕</button>
          </div>
          <div class="hub-tabs" id="hubTabs">
            <button class="b" data-htab="garage">МАСТЕР.</button>
            <button class="b" data-htab="streets">УЛИЦЫ</button>
            <button class="b" data-htab="shadows">ТЕНИ</button>
            <button class="b" data-htab="tourney">ТУРНИРЫ</button>
          </div>
          <div class="hub-body" id="hubBody"></div>
        </div>`;
      document.body.appendChild(ov);
      ov.querySelector('#hubClose').onclick = closeHub;
      ov.onclick = e => { if (e.target === ov) closeHub(); };
      ov.querySelector('#hubTabs').onclick = e => {
        const b = e.target.closest('[data-htab]');
        if (!b) return;
        HUB.tab = b.dataset.htab;
        renderHub();
      };
      ov.querySelector('#hubBody').onclick = e => {
        const b = e.target.closest('[data-ha]');
        if (!b || b.disabled) return;
        window.NDAudio?.init?.();
        handleHubAction(b.dataset.ha, b);
      };
    }
  }

  function openHub(tabName) {
    ensureHubDom(); ensureExpState();
    if (tabName) HUB.tab = tabName;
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

  function renderHub() {
    const ND = getND(), E = ensureExpState(), exp = getExp(), body = document.getElementById('hubBody');
    if (!ND || !E || !body) return;
    document.querySelectorAll('#hubTabs button').forEach(b => b.classList.toggle('on', b.dataset.htab === HUB.tab));
    const S = ND.S, curCar = getCars()[S.cur] || { n: 'Авто' }, q = ND.st(S.cur), s = ND.stats(S.cur), fmt = ND.fmt$;
    let h = '';

    if (HUB.tab === 'garage') {
      h += `<div class="hub-sec"><h3>ЗАКАЗЫ КЛИЕНТОВ</h3>` + (exp.CLIENT_ORDERS || []).map(co => {
        const done = !!E.clientDone[co.id], ok = checkClientOrder(co, q);
        return `<div class="hub-card"><div class="row"><b>${co.client}</b><span class="badge mono" style="color:#6ee0a0">${done ? '✓' : fmt(co.pay, true)}</span></div><div class="m">${co.task}</div><button class="b ${ok && !done ? 'go' : ''}" data-ha="clientok" data-v="${co.id}" ${done || !ok ? 'disabled' : ''}>${done ? 'СДАНО' : (ok ? 'СДАТЬ ЗАКАЗ' : 'ПОДГОНИ АВТО ПОД ТЗ')}</button></div>`;
      }).join('') + `</div><div class="hub-sec"><h3>АВТОСВАЛКА · КОРЧ С НУЛЯ</h3>` + (exp.PROJECT_CARS || []).map(pr => {
        const stP = E.projects[pr.id] || { bought: false, parts: 0, finished: false }, total = pr.partsNeeded.length;
        return `<div class="hub-card"><div class="row"><b>${pr.name}</b><span class="badge mono">${stP.finished ? 'СОБРАН ✓' : (stP.bought ? `${stP.parts}/${total}` : fmt(pr.baseCost))}</span></div><div class="m">${pr.bonusDesc}</div>
        ${!stP.bought ? `<button class="b on" data-ha="projbuy" data-v="${pr.id}" ${S.cash < pr.baseCost ? 'disabled' : ''}>КУПИТЬ КУЗОВ · ${fmt(pr.baseCost)}</button>`
          : (!stP.finished ? `<div class="m mono">Узел: <b style="color:#fff">${pr.partsNeeded[stP.parts]}</b></div><button class="b go" data-ha="projpart" data-v="${pr.id}" ${S.cash < pr.partCost ? 'disabled' : ''}>ПОСТАВИТЬ · ${fmt(pr.partCost)}</button>` : '<span class="badge r3">В ГАРАЖЕ</span>')}</div>`;
      }).join('') + `</div>`;

      const tt = exp.TRUST_TUNE || { cost: 45000, successChance: 0.65, rebuildCost: 65000 }, chip = q.chipped || 0;
      h += `<div class="hub-sec"><h3>ЧИП НА ДОВЕРИИ И СЛИПЕР (${curCar.n})</h3>
        <div class="hub-card"><div class="row"><b>Подпольная прошивка</b><span class="badge mono">${chip === 1 ? 'CHIPPED +6%' : (chip === -1 ? 'УЛОЖЕН -20%' : 'СТОК')}</span></div>
        ${chip === -1 ? `<button class="b on" data-ha="trustfix" ${S.cash < tt.rebuildCost ? 'disabled' : ''}>РЕБИЛД · ${fmt(tt.rebuildCost)}</button>`
          : `<button class="b crim" data-ha="trustroll" ${chip === 1 || S.cash < tt.cost ? 'disabled' : ''}>${chip === 1 ? 'ПРОШИТ ✓' : 'РИСКНУТЬ (65%) · ' + fmt(tt.cost)}</button>`}</div>
        <div class="hub-card"><div class="row"><b>Слипер-маскировка</b><span class="badge mono">СКРЫТО -${q.sleeperHide || 0}% PI</span></div>
        ${(exp.SLEEPER_MODS || []).map(sm => `<div class="row"><span class="m">${sm.name}</span><button class="b ${(q.sleeperHide || 0) >= sm.hidePct ? 'on' : 'go'}" style="padding:4px 8px;font-size:9px" data-ha="sleeper" data-v="${sm.id}" ${(q.sleeperHide || 0) >= sm.hidePct || S.cash < sm.pr ? 'disabled' : ''}>${(q.sleeperHide || 0) >= sm.hidePct ? 'СТОИТ' : fmt(sm.pr)}</button></div>`).join('')}</div></div>`;
    }

    if (HUB.tab === 'streets') {
      const myTax = Object.values(E.districtKings).reduce((a, k) => a + (k.nick === S.nick ? (k.taxBank || 0) : 0), 0);
      h += `<div class="hub-sec"><h3>ЖИВЫЕ СПЕЦОПЕРАЦИИ В ГОРОДЕ (С ФИЗИКОЙ И GPS)</h3>
        <div class="hub-grid2">
          <button class="b crim" data-ha="cityop" data-v="heist">УГОН · ВЗЛОМ + ПОБЕГ</button>
          <button class="b on" data-ha="cityop" data-v="convoy">КАРАВАН · ТАРАН БОЙ</button>
          <button class="b blu" data-ha="cityop" data-v="vip">VIP · ЖИВЫЕ ЗАСАДЫ</button>
          <button class="b" data-ha="cityop" data-v="purge">СУДНАЯ НОЧЬ (3 БОТА)</button>
        </div>
        <button class="b go" data-ha="cityop" data-v="sprint">ЖИВОЙ УЛИЧНЫЙ СПРИНТ ПО ГОРОДУ (4 КТ) ▸</button>
      </div>
        <div class="hub-sec"><div class="row"><h3>КОРОЛЬ УЛИЦЫ</h3>${myTax > 0 ? `<button class="b go" style="padding:4px 8px;font-size:9px" data-ha="claimtax">НАЛОГ ${fmt(myTax, true)}</button>` : ''}</div>
        <div class="hub-grid2">` + (window.NDData?.DIST || []).map((d, dk) => {
          const king = E.districtKings[dk], isMe = king && king.nick === S.nick;
          return `<div class="hub-card" style="padding:7px"><div class="row"><b style="font-size:10px">${d.n}</b><span class="mono" style="font-size:8.5px;color:${isMe ? '#ebb434' : '#8d99b2'}">${king ? '👑 ' + king.nick.slice(0, 9) : 'СВОБОДЕН'}</span></div><button class="b ${isMe ? 'on' : 'crim'}" style="padding:4px;font-size:9px" data-ha="kingchal" data-v="${dk}" ${isMe ? 'disabled' : ''}>${isMe ? 'ТВОЙ' : 'ОТЖАТЬ ▸'}</button></div>`;
        }).join('') + `</div></div>
        <div class="hub-sec"><h3>СЕЗОННЫЕ КОНТРАКТЫ И СХОДКИ</h3>` + (exp.SEASON_CONTRACTS || []).map(sc => {
          const done = !!E.seasonDone[sc.id], ok = (S.w || 0) >= sc.goals.drag && (S.jobs || 0) >= sc.goals.jobs;
          return `<div class="hub-card"><div class="row"><b>${sc.title}</b><span class="badge mono">${done ? '✓' : fmt(sc.prize, true)}</span></div><div class="m mono">Побед ${Math.min(S.w || 0, sc.goals.drag)}/${sc.goals.drag} · Заказов ${Math.min(S.jobs || 0, sc.goals.jobs)}/${sc.goals.jobs}</div><button class="b ${ok && !done ? 'go' : ''}" data-ha="seasonok" data-v="${sc.id}" ${done || !ok ? 'disabled' : ''}>${done ? 'ЗАБРАНО' : (ok ? 'ЗАБРАТЬ' : 'В ПРОЦЕССЕ')}</button></div>`;
        }).join('') + (exp.MEETUPS || []).map(mt => `<div class="hub-card"><div class="row"><b>${mt.name}</b><span class="badge mono">${fmt(mt.pot, true)}</span></div><button class="b on" data-ha="meetup" data-v="${mt.id}" ${s.pi < mt.minPi ? 'disabled' : ''}>НА СХОДКУ ▸</button></div>`).join('') + `</div>
        <div class="hub-sec"><h3>ДОСКА ЛЕГЕНД</h3><div class="hub-card">${E.legends.slice(0, 6).map(lg => `<div class="hub-feed-row"><span class="badge" style="font-size:8px">${getDist(lg.dk).n}</span><span>${lg.text}</span></div>`).join('')}</div></div>`;
    }

    if (HUB.tab === 'shadows') {
      const curLoan = Math.round((curCar.pr || 0) * 0.6), ownedCnt = Object.keys(S.o || {}).filter(k => S.o[k]).length;
      const cdMin = Math.max(0, Math.ceil((E.sabotageLast + 3600000 - Date.now()) / 60000));
      h += `<div class="hub-sec"><h3>ЛОМБАРД (ЗАКЛАД НА 24Ч)</h3><div class="hub-card"><div class="row"><b>${curCar.n}</b><span class="badge mono">${fmt(curLoan, true)}</span></div>
        <button class="b crim" data-ha="pawnput" ${ownedCnt <= 1 || curLoan < 1000 || E.pawns[S.cur] ? 'disabled' : ''}>${E.pawns[S.cur] ? 'В ЗАЛОГЕ' : 'ЗАЛОЖИТЬ ЗА ' + fmt(curLoan, true)}</button>
        ${Object.keys(E.pawns).map(ci => `<div class="row"><span class="m mono">${getCars()[Number(ci)]?.n || 'Авто'}</span><button class="b go" style="padding:4px 8px;font-size:9px" data-ha="pawnbuy" data-v="${ci}" ${S.cash < E.pawns[ci].repay ? 'disabled' : ''}>ВЫКУП ${fmt(E.pawns[ci].repay, true)}</button></div>`).join('')}</div></div>
        <div class="hub-sec"><h3>ЧЁРНЫЙ РЫНОК (НОМЕРНЫЕ ДЕТАЛИ)</h3>` + (exp.SERIAL_PARTS || []).map(sp => {
          const sold = E.serialOwned.filter(x => x.id === sp.id).length;
          return `<div class="hub-card"><div class="row"><b style="color:${sp.col}">${sp.name}</b><span class="badge mono">#${sold + 1}/${sp.maxEdition}</span></div><button class="b go" data-ha="buyserial" data-v="${sp.id}" ${sold >= sp.maxEdition || S.cash < sp.pr ? 'disabled' : ''}>${sold >= sp.maxEdition ? 'РАСПРОДАНО' : fmt(sp.pr, true)}</button></div>`;
        }).join('') + `</div>
        <div class="hub-sec"><h3>ОХОТА ЗА ГОЛОВАМИ · ДИВЕРСИИ · ОБМЕН</h3>
        <div class="hub-card"><button class="b crim" data-ha="bountyhunt">☠ ВЗЯТЬ КОНТРАКТ НА ГОЛОВУ ($45K–$160K) ▸</button></div>
        <div class="hub-card"><div class="row"><b>Диверсия</b><span class="badge mono">${cdMin > 0 ? 'КД ' + cdMin + 'м' : 'ГОТОВО'}</span></div><input class="text-input" id="hub-sab-nick" placeholder="Ник соперника"><div class="hub-grid3">${(exp.SABOTAGE_OPS || []).map(op => `<button class="b" style="padding:5px 3px;font-size:9px" data-ha="sabotage" data-v="${op.id}" ${cdMin > 0 || S.cash < op.cost ? 'disabled' : ''}>${op.name}<br>${fmt(op.cost, true)}</button>`).join('')}</div></div>
        <div class="hub-card"><div class="row"><input class="text-input" id="hub-trade-in" placeholder="Код обмена TRD-..."><button class="b go" data-ha="trdclaim">ЗАБРАТЬ</button></div><button class="b blu" data-ha="trdmake" ${!(S.inv && S.inv.length) ? 'disabled' : ''}>ОТПРАВИТЬ ДЕТАЛЬ ДРУГУ (${(S.inv || []).length})</button></div>
        <div class="hub-card"><b>Трофейные номера (${E.trophyPlates.length})</b>${E.trophyPlates.slice(0, 5).map(tp => `<div class="row mono" style="font-size:9.5px"><b style="color:#ebb434">[${tp.txt}|${tp.reg}]</b><span class="m">${tp.fromNick}</span></div>`).join('') || '<div class="m">Выигрывай дуэли на $25K+</div>'}</div></div>`;
    }

    if (HUB.tab === 'tourney') {
      const duel = ensureLiveDuel(), warDk = Math.floor(Date.now() / 3600000) % Math.max(1, (window.NDData?.DIST || []).length);
      h += `<div class="hub-sec"><h3>ТОТАЛИЗАТОР 1v1</h3><div class="hub-card" style="border-color:var(--acc)"><div class="row"><span class="badge r3">LIVE</span><span class="m mono">${duel.a.nick} vs ${duel.b.nick}</span></div>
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
  }

  let pendingSpecial = null;
  function launchTrackedRace(opts) {
    const ND = getND(), cars = getCars(), s = ND.stats(ND.S.cur);
    let bestCi = 0, bestDiff = 1e9;
    cars.forEach((c, idx) => {
      const diff = Math.abs((c.hp / Math.max(600, c.w)) * 1000 - s.pi * (opts.hpMul || 1));
      if (diff < bestDiff) { bestDiff = diff; bestCi = idx; }
    });
    pendingSpecial = opts;
    const maxDk = Math.max(0, (window.NDData?.DIST?.length || 8) - 1);
    const boostMul = (opts.hpMul || 1) * 1.12;
    ND.startRace(null, {
      name: opts.name, car: bestCi,
      hp: Math.max(95, Math.round((s.pi * boostMul * (cars[bestCi]?.w || 1200)) / 1000)),
      prize: opts.prize, dist: opts.dist || 402, wet: opts.wet || 0, dk: Math.min(maxDk, opts.dk || 0)
    });
  }

  function handleHubAction(code, btn) {
    const ND = getND(), E = ensureExpState(), exp = getExp();
    if (!ND || !E) return;
    const S = ND.S, q = ND.st(S.cur), cars = getCars();

    if (code === 'cityop') { closeHub(); window.NDExpCore?.startCityOperation?.(btn.dataset.v); return; }
    if (code === 'clientok') {
      const co = (exp.CLIENT_ORDERS || []).find(x => x.id === btn.dataset.v);
      if (!co || E.clientDone[co.id] || !checkClientOrder(co, q)) return;
      E.clientDone[co.id] = 1; S.cash += co.pay; S.rep += co.rep; S.jobs = (S.jobs || 0) + 1; ND.save(); ND.say('ЗАКАЗ СДАН!', 1.6); renderHub(); return;
    }
    if (code === 'projbuy') {
      const pr = (exp.PROJECT_CARS || []).find(x => x.id === btn.dataset.v);
      if (!pr || S.cash < pr.baseCost) return;
      S.cash -= pr.baseCost; E.projects[pr.id] = { bought: true, parts: 0, finished: false }; ND.save(); renderHub(); return;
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
      ND.save(); renderHub(); return;
    }
    if (code === 'trustroll') {
      const tt = exp.TRUST_TUNE || { cost: 45000, successChance: 0.65 };
      if (S.cash < tt.cost) return; S.cash -= tt.cost;
      q.chipped = Math.random() < tt.successChance ? 1 : -1;
      ND.save(); ND.say(q.chipped === 1 ? 'ЧИП +6% УСТАНОВЛЕН!' : 'МОТОР УЛОЖЕН (-20%)!', 2.0); renderHub(); return;
    }
    if (code === 'trustfix') {
      const fee = exp.TRUST_TUNE?.rebuildCost || 65000;
      if (S.cash < fee) return; S.cash -= fee; q.chipped = 0; q.turboHp = 100; ND.save(); renderHub(); return;
    }
    if (code === 'sleeper') {
      const sm = (exp.SLEEPER_MODS || []).find(x => x.id === btn.dataset.v);
      if (!sm || S.cash < sm.pr) return; S.cash -= sm.pr; q.sleeperHide = sm.hidePct; ND.save(); renderHub(); return;
    }
    if (code === 'claimtax') {
      let tot = 0; Object.values(E.districtKings).forEach(k => { if (k.nick === S.nick && k.taxBank > 0) { tot += k.taxBank; k.taxBank = 0; } });
      if (tot > 0) { S.cash += tot; ND.save(); ND.say('+' + ND.fmt$(tot, true), 1.8); renderHub(); } return;
    }
    if (code === 'kingchal') { const dk = Number(btn.dataset.v); closeHub(); launchTrackedRace({ tag: 'king', dk, name: 'Трон: ' + getDist(dk).n, hpMul: 1.03, prize: Math.round(ND.streetBasePrize(dk) * 1.8), dist: 402 }); return; }
    if (code === 'seasonok') { const sc = (exp.SEASON_CONTRACTS || []).find(x => x.id === btn.dataset.v); if (!sc || E.seasonDone[sc.id]) return; E.seasonDone[sc.id] = 1; S.cash += sc.prize; S.rep += 35; ND.save(); renderHub(); return; }
    if (code === 'meetup') { const mt = (exp.MEETUPS || []).find(x => x.id === btn.dataset.v); if (!mt) return; closeHub(); launchTrackedRace({ tag: 'meetup', dk: mt.dk, name: mt.name, hpMul: 1.04, prize: mt.pot, dist: mt.dk === 7 ? 804 : 402 }); return; }
    if (code === 'pawnput') { const loan = Math.round((cars[S.cur]?.pr || 0) * 0.6); if (loan < 1000) return; S.cash += loan; E.pawns[S.cur] = { loan, repay: Math.round(loan * 1.15), until: Date.now() + 86400000 }; ND.save(); renderHub(); return; }
    if (code === 'pawnbuy') { const pw = E.pawns[btn.dataset.v]; if (!pw || S.cash < pw.repay) return; S.cash -= pw.repay; delete E.pawns[btn.dataset.v]; ND.save(); renderHub(); return; }
    if (code === 'buyserial') {
      const sp = (exp.SERIAL_PARTS || []).find(x => x.id === btn.dataset.v); if (!sp || S.cash < sp.pr) return;
      const num = E.serialOwned.filter(x => x.id === sp.id).length + 1; if (num > sp.maxEdition) return;
      S.cash -= sp.pr; E.serialOwned.push({ uid: 'sr_' + Date.now(), id: sp.id, name: sp.name, u: sp.u, num, max: sp.maxEdition });
      q.u[sp.u] = Math.min(12, (q.u[sp.u] || 0) + 1); ND.save(); ND.say(`${sp.name} #${num} ПОСТАВЛЕНА!`, 1.8); renderHub(); return;
    }
    if (code === 'trdmake') {
      if (!S.inv?.length) return;
      const it = S.inv.pop(), codeStr = 'TRD-' + btoa(unescape(encodeURIComponent(JSON.stringify({ n: it.name, u: it.u, t: it.tier, s: it.sell, f: S.nick }))));
      ND.save(); try { navigator.clipboard.writeText(codeStr); } catch {} prompt('Код для друга:', codeStr); renderHub(); return;
    }
    if (code === 'trdclaim') {
      const raw = (document.getElementById('hub-trade-in')?.value || '').trim(); if (!raw.startsWith('TRD-')) return;
      try { const d = JSON.parse(decodeURIComponent(escape(atob(raw.slice(4))))); S.inv.push({ kind: 'part', id: Date.now(), u: d.u || 0, tier: d.t || 0, name: d.n || 'Деталь', sell: d.s || 2000 }); ND.save(); ND.say('ПОЛУЧЕНО: ' + d.n, 1.8); renderHub(); } catch {} return;
    }
    if (code === 'bountyhunt') { closeHub(); launchTrackedRace({ tag: 'bounty', dk: 4, name: '☠ ЦЕЛЬ ОХОТЫ', hpMul: 1.05, prize: Math.round(45000 + Math.random() * 115000), dist: 402 }); return; }
    if (code === 'sabotage') {
      const op = (exp.SABOTAGE_OPS || []).find(x => x.id === btn.dataset.v), tgt = (document.getElementById('hub-sab-nick')?.value || '').trim();
      if (!op || S.cash < op.cost || tgt.length < 2) return; S.cash -= op.cost; E.sabotageLast = Date.now(); ND.save(); ND.say('ДИВЕРСИЯ НА ' + tgt, 1.8); renderHub(); return;
    }
    if (code === 'bet') {
      const amt = Math.max(1000, Math.round(Number(document.getElementById('hub-bet-amt')?.value) || 0)); if (S.cash < amt) return;
      const duel = ensureLiveDuel(); S.cash -= amt;
      const aWon = Math.random() < duel.pA, win = (btn.dataset.v === 'a' && aWon) || (btn.dataset.v === 'b' && !aWon);
      if (win) { const w = Math.round(amt * (btn.dataset.v === 'a' ? duel.a.odds : duel.b.odds)); S.cash += w; ND.say('СТАВКА ЗАШЛА +' + ND.fmt$(w, true), 2.0); }
      else ND.say('СТАВКА НЕ ЗАШЛА', 1.8);
      HUB.liveDuel = null; ND.save(); renderHub(); return;
    }
    if (code === 'trnjoin') { const tr = (exp.TOURNAMENTS || []).find(x => x.id === btn.dataset.v); if (!tr || S.cash < tr.buyIn) return; S.cash -= tr.buyIn; HUB.tourney = { id: tr.id, name: tr.name, round: 1, rounds: tr.size === 8 ? 3 : 2, pot: Math.round(tr.buyIn * tr.potMul) }; ND.save(); renderHub(); return; }
    if (code === 'trnplay' && HUB.tourney) { const t = HUB.tourney; closeHub(); launchTrackedRace({ tag: 'tourney', dk: 6, name: `${t.name} Р.${t.round}`, hpMul: 0.96 + t.round * 0.05, prize: t.round >= t.rounds ? t.pot : Math.round(t.pot * 0.15), dist: 402 }); return; }
    if (code === 'clanwar') { const dk = Number(btn.dataset.v); closeHub(); launchTrackedRace({ tag: 'clanwar', dk, name: '⚔ Война кланов', hpMul: 1.02, prize: Math.round(ND.streetBasePrize(dk) * 1.4), dist: 402 }); return; }
    if (code === 'relay') { const legs = Number(btn.dataset.v) || 2; closeHub(); launchTrackedRace({ tag: 'relay', dk: 0, name: `Эстафета ${legs}v${legs}`, hpMul: 1.02, prize: Math.round(ND.streetBasePrize(0) * 2.2), dist: 402 }); return; }
    if (code === 'streamrace') { if (S.cash < 30000) return; S.cash -= 30000; ND.save(); closeHub(); launchTrackedRace({ tag: 'stream', dk: 3, name: 'Стрим-рейсинг', hpMul: 1.04, prize: 95000, dist: 402, wet: 1 }); return; }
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
    if (sp.tag === 'king' && res.win) {
      E.districtKings[sp.dk] = { nick: S.nick, hp: ND.stats(S.cur).hp, time: res.my, car: S.cur, taxBank: 0, lastTick: Date.now() };
      addLegend(sp.dk, 'king', `${S.nick} захватил район ${getDist(sp.dk).n}!`);
      ND.say(`ТЫ КОРОЛЬ РАЙОНА ${getDist(sp.dk).n.toUpperCase()}!`, 2.4);
    } else if (sp.tag === 'tourney' && HUB.tourney) {
      if (res.win) { if (HUB.tourney.round >= HUB.tourney.rounds) { ND.say('ЧЕМПИОН ТУРНИРА!', 2.4); HUB.tourney = null; } else HUB.tourney.round++; }
      else HUB.tourney = null;
    } else if (sp.tag === 'clanwar' && res.win && S.clan) {
      S.clan.rep = (S.clan.rep || 0) + 25; ND.say('+25 ОЧКОВ КЛАНУ!', 2.0);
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
    syncOfflineLeaderboard();
    updateFabVisibility();

    new MutationObserver(() => updateFabVisibility()).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    const sb = document.getElementById('sheetBody');
    if (sb) new MutationObserver(() => decorateActiveSheet()).observe(sb, { childList: true });
    const rp = document.getElementById('racePanel');
    if (rp) new MutationObserver(() => checkFinish()).observe(rp, { childList: true });

    setInterval(() => { syncOfflineLeaderboard(); updateFabVisibility(); }, 2500);
    window.NDHub = { open: openHub, close: closeHub };
  }

  install();
})();
