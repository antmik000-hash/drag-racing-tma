(() => {
  'use strict';

  const LB_CACHE_KEY = 'nd_offline_lb_cache_v1';

  const HUB = {
    open: false,
    tab: 'garage', // 'garage' | 'streets' | 'shadows' | 'tourney'
    guideHidden: false,
    activeBet: null,
    liveDuel: null,
    tourney: null,
    relay: null
  };

  function getND() { return window.ND; }
  function getExp() { return window.NDData?.EXP || {}; }
  function getCars() { return window.NDData?.CARS || []; }
  function getDist(dk) { return window.NDData?.DIST?.[dk] || window.NDData?.DIST?.[0] || { n: 'Центр', col: '#c93446' }; }

  // ===== ИНИЦИАЛИЗАЦИЯ СОСТОЯНИЯ В S.exp + БЕЗЛИМИТ ГАРАЖА =====
  function ensureExpState() {
    const ND = getND();
    if (!ND || !ND.S) return null;
    const S = ND.S;
    S.garSlots = 999; // Безлимит машин в гараже

    if (!S.exp || typeof S.exp !== 'object') S.exp = {};
    const E = S.exp;
    if (!E.clientDone) E.clientDone = {};
    if (!E.seasonDone) E.seasonDone = {};
    if (!E.projects) E.projects = {};             // { projId: { bought, parts: [0..5], finished } }
    if (!E.pawns) E.pawns = {};                   // { carIdx: { loan, repay, until } }
    if (!E.serialOwned) E.serialOwned = [];       // [{ uid, id, name, u, num, max, bonusPct, eqCar }]
    if (!E.marketLots) E.marketLots = [];         // [{ id, name, price, seller, kind, payload }]
    if (!E.trophyPlates) E.trophyPlates = [];     // [{ txt, reg, fromNick, date }]
    if (!E.districtKings) E.districtKings = {};   // { dk: { nick, hp, time, car, taxBank, lastTick } }
    if (!E.clanWarPts) E.clanWarPts = {};         // { hourSlot: pts }
    if (!E.sabotageLast) E.sabotageLast = 0;
    if (!E.guideOff) E.guideOff = false;
    if (!E.bountyActive) E.bountyActive = null;
    if (!Array.isArray(E.legends) || !E.legends.length) {
      E.legends = [...(getExp().LEGEND_BOARD_SEED || [])];
    }

    // Синхронизация Королей Улицы с картой
    S.districtKings = E.districtKings;
    // Пассивный налог с захваченных районов
    const now = Date.now();
    Object.keys(E.districtKings).forEach(dk => {
      const k = E.districtKings[dk];
      if (k && k.nick === S.nick) {
        const mins = Math.floor((now - (k.lastTick || now)) / 60000);
        if (mins >= 1) {
          const gain = Math.min(250000, mins * (450 + Number(dk) * 180));
          k.taxBank = (k.taxBank || 0) + gain;
          k.lastTick = now;
        }
      }
    });

    // Истечение залогов в ломбарде (24ч)
    Object.keys(E.pawns).forEach(ciStr => {
      const pw = E.pawns[ciStr];
      if (pw && now > pw.until) {
        const ci = Number(ciStr);
        delete E.pawns[ciStr];
        const owned = Object.keys(S.o).filter(k => S.o[k]);
        if (S.o[ci] && owned.length > 1) {
          delete S.o[ci];
          delete S.st[ci];
          addLegend(4, 'pawn', `${S.nick} не выкупил ${getCars()[ci]?.n || 'авто'} — машина ушла на аукцион Порта`);
        }
      }
    });

    return E;
  }

  function addLegend(dk, type, text) {
    const E = ensureExpState();
    if (!E) return;
    E.legends.unshift({ ts: Date.now(), dk: dk || 0, type, text });
    if (E.legends.length > 28) E.legends.length = 28;
    getND()?.save();
  }

  // ===== КЛИЕНТСКИЙ ОФФЛАЙН-КЭШ ТОПА (ДОПОЛНЯЕТ server.js) =====
  function syncOfflineLeaderboard() {
    const ost = window.NDOnline?.state;
    const ND = getND();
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
        lastSeen: Date.now()
      };
    };

    (ost.players || []).forEach(p => { onlineSet.add(String(p.nick || '').toLowerCase()); ingest(p); });
    (ost.leaderboard?.byWealth || []).forEach(ingest);
    (ost.leaderboard?.byHp || []).forEach(ingest);

    // Обязательно пишем текущего игрока
    const myS = ND.stats(ND.S.cur);
    let myMaxHp = myS.hp, myBestCar = ND.S.cur, myWorth = Math.max(0, Math.round(ND.S.cash || 0));
    Object.keys(ND.S.o || {}).forEach(k => {
      if (!ND.S.o[k]) return;
      const ci = Number(k);
      myWorth += getCars()[ci]?.pr || 0;
      const hp = ND.stats(ci).hp;
      if (hp > myMaxHp) { myMaxHp = hp; myBestCar = ci; }
    });
    onlineSet.add(String(ND.S.nick || '').toLowerCase());
    ingest({
      id: ost.myId || 'me', nick: ND.S.nick, avatar: ND.S.avatar, lvl: ND.lvl(),
      clan: ND.S.clan?.tag || '', netWorth: myWorth, maxHp: myMaxHp,
      bestCar: myBestCar, bestCarHp: myMaxHp, online: true, isMe: true
    });

    try { localStorage.setItem(LB_CACHE_KEY, JSON.stringify(cache)); } catch {}

    const all = Object.values(cache).map(r => ({
      ...r, online: onlineSet.has(String(r.nick || '').toLowerCase())
    }));
    ost.leaderboard = {
      byWealth: [...all].sort((a, b) => (b.netWorth || 0) - (a.netWorth || 0)).slice(0, 50),
      byHp: [...all].sort((a, b) => (b.maxHp || 0) - (a.maxHp || 0)).slice(0, 50)
    };
  }

  // ===== ГЕНЕРАЦИЯ ТЕКУЩЕЙ LIVE-ДУЭЛИ ДЛЯ СТАВОК (МЕХАНИКА №9) =====
  function ensureLiveDuel() {
    if (HUB.liveDuel && HUB.liveDuel.endsAt > Date.now()) return HUB.liveDuel;
    const cars = getCars();
    const ost = window.NDOnline?.state;
    const nicks = (ost?.players || []).map(p => p.nick).filter(Boolean);
    const pool = [...new Set([...nicks, 'VORTEX_77', 'KAZAN_JDM', 'DRIFT_KIRA', 'DARK_V12', 'SYNDICATE_X', 'TURBO_MAX'])];
    const aNick = pool[Math.floor(Math.random() * pool.length)];
    let bNick = pool[Math.floor(Math.random() * pool.length)];
    if (bNick === aNick) bNick = 'NIGHT_RUNNER';
    const cA = Math.floor(Math.random() * Math.max(1, cars.length));
    const cB = Math.floor(Math.random() * Math.max(1, cars.length));
    const piA = Math.round(((cars[cA]?.hp || 200) / Math.max(700, cars[cA]?.w || 1200)) * 1000);
    const piB = Math.round(((cars[cB]?.hp || 200) / Math.max(700, cars[cB]?.w || 1200)) * 1000);
    const pA = Math.max(0.24, Math.min(0.76, piA / Math.max(1, piA + piB)));
    HUB.liveDuel = {
      id: Date.now(),
      a: { nick: aNick, car: cars[cA]?.n || 'Sport', pi: piA, odds: +(0.96 / pA).toFixed(2) },
      b: { nick: bNick, car: cars[cB]?.n || 'Coupe', pi: piB, odds: +(0.96 / (1 - pA)).toFixed(2) },
      pA, endsAt: Date.now() + 45000
    };
    return HUB.liveDuel;
  }

  // ===== UI: КНОПКА ЗАПУСКА И МОДАЛЬНЫЙ ХАБ =====
  function ensureHubDom() {
    if (!document.getElementById('hubFab')) {
      const fab = document.createElement('button');
      fab.id = 'hubFab';
      fab.className = 'hub-fab';
      fab.innerHTML = '<span>ЦЕНТР ГОРОДА</span><small>РЕЖИМЫ</small>';
      fab.addEventListener('click', () => {
        window.NDAudio?.init?.();
        openHub('streets');
      });
      document.body.appendChild(fab);
    }

    if (!document.getElementById('hubOverlay')) {
      const ov = document.createElement('div');
      ov.id = 'hubOverlay';
      ov.className = 'hub-overlay hidden';
      ov.innerHTML = `
        <div class="hub-modal">
          <div class="hub-head">
            <div>
              <h2>ЦЕНТР ГОРОДА</h2>
              <div class="m mono" id="hubSub">Все режимы сгруппированы по 4 разделам</div>
            </div>
            <button class="b" id="hubClose" style="padding:5px 10px">✕</button>
          </div>
          <div class="hub-tabs" id="hubTabs">
            <button class="b" data-htab="garage">МАСТЕРСКАЯ+</button>
            <button class="b" data-htab="streets">УЛИЦЫ</button>
            <button class="b" data-htab="shadows">ТЕНИ</button>
            <button class="b" data-htab="tourney">ТУРНИРЫ</button>
          </div>
          <div class="hub-body" id="hubBody"></div>
        </div>`;
      document.body.appendChild(ov);

      ov.querySelector('#hubClose').addEventListener('click', closeHub);
      ov.addEventListener('click', e => { if (e.target === ov) closeHub(); });
      ov.querySelector('#hubTabs').addEventListener('click', e => {
        const b = e.target.closest('[data-htab]');
        if (!b) return;
        HUB.tab = b.dataset.htab;
        renderHub();
      });
      ov.querySelector('#hubBody').addEventListener('click', e => {
        const b = e.target.closest('[data-ha]');
        if (!b || b.disabled) return;
        window.NDAudio?.init?.();
        handleHubAction(b.dataset.ha, b);
      });
    }
  }

  function openHub(tabName) {
    ensureHubDom();
    ensureExpState();
    if (tabName) HUB.tab = tabName;
    HUB.open = true;
    document.getElementById('hubOverlay').classList.remove('hidden');
    renderHub();
  }

  function closeHub() {
    HUB.open = false;
    document.getElementById('hubOverlay')?.classList.add('hidden');
  }

  // ===== ПОСТРОЕНИЕ ВКЛАДОК ХАБА (4 ЧИСТЫХ РАЗДЕЛА БЕЗ КАШИ) =====
  function renderHub() {
    const ND = getND();
    const E = ensureExpState();
    const exp = getExp();
    const body = document.getElementById('hubBody');
    if (!ND || !E || !body) return;

    document.querySelectorAll('#hubTabs button').forEach(b => b.classList.toggle('on', b.dataset.htab === HUB.tab));
    const S = ND.S, curCar = getCars()[S.cur] || { n: 'Авто' }, q = ND.st(S.cur), s = ND.stats(S.cur);
    const fmt = ND.fmt$;
    let h = '';

    // Компактная подсказка для новичка (сворачивается в 1 клик)
    if (!E.guideOff) {
      h += `<div class="hub-guide">
        <div class="row"><b>МАРШРУТ НОВИЧКА (ЧТОБЫ НЕ ЗАПУТАТЬСЯ)</b><button class="b" style="padding:2px 6px;font-size:9px" data-ha="hideguide">ПОНЯЛ ✓</button></div>
        <div class="m">1. <b>Мастерская+</b> — выполняй заказы клиентов и собирай корч со свалки.<br>2. <b>Улицы</b> — забирай трон Короля Улицы и закрывай контракты районов.<br>3. <b>Тени</b> — лови номерные детали, ставь слиперы и бери заказы на головы.<br>4. <b>Турниры</b> — ставь на дуэли зрителей, залетай в сетку на 4/8 и войну кланов.</div>
      </div>`;
    }

    // =========================================================================
    // ВКЛАДКА 1: МАСТЕРСКАЯ+ (Заказы клиентов, Свалка/Корч, Чип на доверии, Слиперы)
    // =========================================================================
    if (HUB.tab === 'garage') {
      // (1) Заказы клиентов
      h += `<div class="hub-sec"><h3>ЗАКАЗЫ КЛИЕНТОВ В МАСТЕРСКОЙ</h3>` +
        (exp.CLIENT_ORDERS || []).map(co => {
          const done = !!E.clientDone[co.id];
          const ok = checkClientOrder(co, q, s);
          return `<div class="hub-card">
            <div class="row"><b>${co.client} · ${co.car}</b><span class="badge mono" style="color:#6ee0a0">${done ? 'ВЫПОЛНЕНО ✓' : fmt(co.pay, true)}</span></div>
            <div class="m">${co.task}</div>
            <button class="b ${ok && !done ? 'go' : ''}" data-ha="clientok" data-v="${co.id}" ${done || !ok ? 'disabled' : ''}>${done ? 'ЗАКАЗ СДАН' : (ok ? 'СДАТЬ СБОРКУ +' + fmt(co.pay, true) : 'ПОДГОНИ ТЕКУЩЕЕ АВТО ПОД ТЗ')}</button>
          </div>`;
        }).join('') + '</div>';

      // (13) Свалка и сборка Корча с нуля (Project Car)
      h += `<div class="hub-sec"><h3>АВТОСВАЛКА · СБОРКА КОРЧА С НУЛЯ</h3>` +
        (exp.PROJECT_CARS || []).map(pr => {
          const stP = E.projects[pr.id] || { bought: false, parts: 0, finished: false };
          const total = pr.partsNeeded.length;
          return `<div class="hub-card">
            <div class="row"><b>${pr.name}</b><span class="badge mono">${stP.finished ? 'СОБРАН ✓' : (stP.bought ? `${stP.parts}/${total} узлов` : fmt(pr.baseCost))}</span></div>
            <div class="m">${pr.bonusDesc}</div>
            ${!stP.bought
              ? `<button class="b on" data-ha="projbuy" data-v="${pr.id}" ${S.cash < pr.baseCost ? 'disabled' : ''}>КУПИТЬ РЖАВЫЙ КУЗОВ · ${fmt(pr.baseCost)}</button>`
              : (!stP.finished
                ? `<div class="tbar"><div style="width:${Math.round(stP.parts / total * 100)}%;background:var(--acc)"></div></div>
                   <div class="m mono">Следующий узел: <b style="color:#fff">${pr.partsNeeded[stP.parts]}</b></div>
                   <button class="b go" data-ha="projpart" data-v="${pr.id}" ${S.cash < pr.partCost ? 'disabled' : ''}>УСТАНОВИТЬ УЗЕЛ · ${fmt(pr.partCost)}</button>`
                : '<span class="badge r3">PROJECT CAR В ТВОЁМ ГАРАЖЕ</span>')}
          </div>`;
        }).join('') + '</div>';

      // (23) Подпольный Тюнинг на доверии (Рулетка)
      const tt = exp.TRUST_TUNE || { cost: 45000, successChance: 0.65, rebuildCost: 65000 };
      const chipState = q.chipped || 0;
      h += `<div class="hub-sec"><h3>ПОДПОЛЬНЫЙ ТЮНИНГ НА ДОВЕРИИ</h3>
        <div class="hub-card" style="border-color:${chipState === 1 ? '#3fb977' : (chipState === -1 ? '#c93446' : 'var(--line)')}">
          <div class="row"><b>${curCar.n}</b><span class="badge mono">${chipState === 1 ? 'CHIPPED +6%' : (chipState === -1 ? 'МОТОР УЛОЖЕН -20%' : 'СТОК МОЗГИ')}</span></div>
          <div class="m">Шанс ${Math.round(tt.successChance * 100)}% выжать +6% сверх лимита класса. Риск 35% положить мотор до ребилда.</div>
          ${chipState === -1
            ? `<button class="b on" data-ha="trustfix" ${S.cash < tt.rebuildCost ? 'disabled' : ''}>КАПИТАЛЬНЫЙ РЕБИЛД · ${fmt(tt.rebuildCost)}</button>`
            : `<button class="b crim" data-ha="trustroll" ${chipState === 1 || S.cash < tt.cost ? 'disabled' : ''}>${chipState === 1 ? 'УЖЕ ПРОШИТ ✓' : 'РИСКНУТЬ И ПРОШИТЬ · ' + fmt(tt.cost)}</button>`}
        </div>
      </div>`;

      // (29) Слиперы (Тюнинг под прикрытием)
      const curHide = q.sleeperHide || 0;
      h += `<div class="hub-sec"><h3>СЛИПЕР · МАСКИРОВКА ПОД СТОК</h3>
        <div class="hub-card">
          <div class="row"><b>Текущее прикрытие: ${curCar.n}</b><span class="badge mono">СКРЫТО -${curHide}% PI</span></div>
          <div class="m">В онлайн-дуэлях соперник видит заниженную мощность твоей машины.</div>
          ${(exp.SLEEPER_MODS || []).map(sm => {
            const act = curHide >= sm.hidePct;
            return `<div class="row"><span class="m">${sm.name} (-${sm.hidePct}% PI)</span><button class="b ${act ? 'on' : 'go'}" style="padding:5px 8px;font-size:9.5px" data-ha="sleeper" data-v="${sm.id}" ${act || S.cash < sm.pr ? 'disabled' : ''}>${act ? 'СТОИТ' : fmt(sm.pr)}</button></div>`;
          }).join('')}
        </div>
      </div>`;
    }

    // =========================================================================
    // ВКЛАДКА 2: УЛИЦЫ (Король Улицы, Контракты районов, Сходки, Операции, Доска)
    // =========================================================================
    if (HUB.tab === 'streets') {
      // (11) Король Улицы — живой трон в 12 районах
      const myTaxTotal = Object.values(E.districtKings).reduce((a, k) => a + (k.nick === S.nick ? (k.taxBank || 0) : 0), 0);
      h += `<div class="hub-sec">
        <div class="row"><h3>КОРОЛЬ УЛИЦЫ (12 РАЙОНОВ)</h3>${myTaxTotal > 0 ? `<button class="b go" style="padding:4px 8px;font-size:9.5px" data-ha="claimtax">СОБРАТЬ НАЛОГ ${fmt(myTaxTotal, true)}</button>` : ''}</div>
        <div class="hub-grid2">` +
        (window.NDData?.DIST || []).map((d, dk) => {
          const king = E.districtKings[dk];
          const isMe = king && king.nick === S.nick;
          return `<div class="hub-card" style="padding:7px;border-color:${isMe ? 'var(--acc)' : 'var(--line)'}">
            <div class="row"><b style="font-size:10.5px">${d.n}</b><span class="mono" style="font-size:9px;color:${isMe ? '#ebb434' : '#8d99b2'}">${king ? '👑 ' + king.nick.slice(0, 10) : 'СВОБОДЕН'}</span></div>
            <button class="b ${isMe ? 'on' : 'crim'}" style="padding:5px 6px;font-size:9.5px" data-ha="kingchal" data-v="${dk}" ${isMe ? 'disabled' : ''}>${isMe ? 'ТВОЙ РАЙОН' : 'ОТЖАТЬ ТРОН ▸'}</button>
          </div>`;
        }).join('') + '</div></div>';

      // (6) Сезонные контракты районов
      h += `<div class="hub-sec"><h3>СЕЗОННЫЕ КОНТРАКТЫ РАЙОНОВ</h3>` +
        (exp.SEASON_CONTRACTS || []).map(sc => {
          const done = !!E.seasonDone[sc.id];
          const ok = (S.w || 0) >= sc.goals.drag && (S.jobs || 0) >= sc.goals.jobs;
          return `<div class="hub-card">
            <div class="row"><b>${sc.title}</b><span class="badge mono" style="color:#6ee0a0">${done ? 'ЗАКРЫТ ✓' : fmt(sc.prize, true)}</span></div>
            <div class="m mono">Побед: ${Math.min(S.w || 0, sc.goals.drag)}/${sc.goals.drag} · Заказов: ${Math.min(S.jobs || 0, sc.goals.jobs)}/${sc.goals.jobs} · Приз: ${sc.rewardTag}</div>
            <button class="b ${ok && !done ? 'go' : ''}" data-ha="seasonok" data-v="${sc.id}" ${done || !ok ? 'disabled' : ''}>${done ? 'ПОЛУЧЕНО' : (ok ? 'ЗАБРАТЬ НАГРАДУ' : 'В ПРОЦЕССЕ')}</button>
          </div>`;
        }).join('') + '</div>';

      // (2) Ночные сходки + (10, 20, 26, 28) Быстрый старт спецопераций в городе
      h += `<div class="hub-sec"><h3>НОЧНЫЕ СХОДКИ И ВЫЕЗДЫ В ГОРОД</h3>
        <div class="hub-grid2">
          <button class="b crim" data-ha="cityop" data-v="heist">УГОН И ПЕРЕГОН</button>
          <button class="b on" data-ha="cityop" data-v="vip">VIP-ЭСКОРТ ×3</button>
          <button class="b blu" data-ha="cityop" data-v="convoy">КАРАВАН СИНДИКАТА</button>
          <button class="b" data-ha="cityop" data-v="purge">СУДНАЯ НОЧЬ</button>
        </div>` +
        (exp.MEETUPS || []).map(mt => `<div class="hub-card">
          <div class="row"><b>${mt.name}</b><span class="badge mono">${fmt(mt.pot, true)}</span></div>
          <div class="m">${mt.desc} · Приз: ${mt.reward}</div>
          <button class="b on" data-ha="meetup" data-v="${mt.id}" ${s.pi < mt.minPi ? 'disabled' : ''}>${s.pi < mt.minPi ? 'НУЖЕН PI ' + mt.minPi : 'ЗАЕХАТЬ НА СХОДКУ ▸'}</button>
        </div>`).join('') + '</div>';

      // (31) Живая Доска позора и легенд
      h += `<div class="hub-sec"><h3>ДОСКА ПОЗОРА И ЛЕГЕНД</h3>
        <div class="hub-card">${E.legends.slice(0, 8).map(lg => `<div class="hub-feed-row"><span class="badge" style="font-size:8px">${getDist(lg.dk).n}</span><span>${lg.text}</span></div>`).join('')}</div>
      </div>`;
    }

    // =========================================================================
    // ВКЛАДКА 3: ТЕНИ (Ломбард, Номерные детали, Аукцион с друзьями, Баунти, Диверсии, Трофеи)
    // =========================================================================
    if (HUB.tab === 'shadows') {
      // (17) Нелегальный Ломбард / Заклад тачки
      const pwCfg = exp.PAWN_CFG || { loanRatio: 0.6, interestRatio: 0.15 };
      const activePawns = Object.keys(E.pawns);
      const curLoan = Math.round((curCar.pr || 0) * pwCfg.loanRatio);
      const ownedCnt = Object.keys(S.o || {}).filter(k => S.o[k]).length;
      h += `<div class="hub-sec"><h3>НЕЛЕГАЛЬНЫЙ ЛОМБАРД (ЗАКЛАД НА 24Ч)</h3>
        <div class="hub-card">
          <div class="row"><b>Текущее авто: ${curCar.n}</b><span class="badge mono">${fmt(curLoan, true)}</span></div>
          <div class="m">Получи 60% цены наличкой на 24ч. Не выкупишь (+15%) — машина уйдёт в Порт!</div>
          <button class="b crim" data-ha="pawnput" ${ownedCnt <= 1 || curLoan < 1000 || E.pawns[S.cur] ? 'disabled' : ''}>${E.pawns[S.cur] ? 'УЖЕ В ЗАЛОГЕ' : (ownedCnt <= 1 ? 'НУЖНО МИНИМУМ 2 АВТО' : 'ЗАЛОЖИТЬ ЗА ' + fmt(curLoan, true))}</button>
          ${activePawns.map(ciStr => {
            const pw = E.pawns[ciStr], hrs = Math.max(1, Math.ceil((pw.until - Date.now()) / 3600000));
            return `<div class="row" style="border-top:1px solid var(--line);padding-top:5px"><span class="m mono">${getCars()[Number(ciStr)]?.n || 'Авто'} · ост. ${hrs}ч</span><button class="b go" style="padding:4px 8px;font-size:9.5px" data-ha="pawnbuy" data-v="${ciStr}" ${S.cash < pw.repay ? 'disabled' : ''}>ВЫКУП ${fmt(pw.repay, true)}</button></div>`;
          }).join('')}
        </div>
      </div>`;

      // (19) Чёрный рынок редких деталей с серийными номерами
      h += `<div class="hub-sec"><h3>ЧЁРНЫЙ РЫНОК · НОМЕРНЫЕ ДЕТАЛИ</h3>` +
        (exp.SERIAL_PARTS || []).map(sp => {
          const sold = E.serialOwned.filter(x => x.id === sp.id).length;
          const left = Math.max(0, sp.maxEdition - sold);
          return `<div class="hub-card">
            <div class="row"><b style="color:${sp.col}">${sp.name}</b><span class="badge mono">#${sold + 1}/${sp.maxEdition} · +${sp.bonusPct}%</span></div>
            <button class="b go" data-ha="buyserial" data-v="${sp.id}" ${!left || S.cash < sp.pr ? 'disabled' : ''}>${left ? 'КУПИТЬ СЕРИЙНУЮ · ' + fmt(sp.pr, true) : 'ТИРАЖ РАСПРОДАН'}</button>
          </div>`;
        }).join('') +
        (E.serialOwned.length ? `<div class="hub-card"><div class="m mono">ТВОИ НОМЕРНЫЕ ДЕТАЛИ (${E.serialOwned.length}):</div>` +
          E.serialOwned.map(it => `<div class="row"><span class="m mono" style="color:#ebb434">${it.name} #${String(it.num).padStart(2, '0')}/${it.max}</span><button class="b on" style="padding:4px 8px;font-size:9px" data-ha="eqserial" data-v="${it.uid}">${it.eqCar === S.cur ? 'СТОИТ ✓' : 'НА АВТО'}</button></div>`).join('') + '</div>' : '') +
      '</div>';

      // (7) Аукцион / обмен редким лутом с друзьями
      h += `<div class="hub-sec"><h3>ОБМЕН ЛУТОМ И АУКЦИОН С ДРУЗЬЯМИ</h3>
        <div class="hub-card">
          <div class="m">Отправь другу деталь со склада по коду обмена или активируй код друга.</div>
          <div class="row"><input class="text-input" id="hub-trade-in" placeholder="Код обмена TRD-..."><button class="b go" data-ha="trdclaim">ЗАБРАТЬ</button></div>
          <button class="b blu" data-ha="trdmake" ${!(S.inv && S.inv.length) ? 'disabled' : ''}>СОЗДАТЬ КОД ОБМЕНА ИЗ СКЛАДА (${(S.inv || []).length})</button>
        </div>
      </div>`;

      // (16) Охота за головами + (30) Контракт на диверсию
      const cdMin = Math.max(0, Math.ceil((E.sabotageLast + 3600000 - Date.now()) / 60000));
      h += `<div class="hub-sec"><h3>ОХОТА ЗА ГОЛОВАМИ И ДИВЕРСИИ</h3>
        <div class="hub-card" style="border-color:var(--crim2)">
          <div class="row"><b>☠ КОНТРАКТ НА ГОЛОВУ</b><span class="badge r3">$45,000–$180,000</span></div>
          <div class="m">Выбей лидера со стриком 5+ в дуэли и забери награду за голову.</div>
          <button class="b crim" data-ha="bountyhunt">ВЗЯТЬ КОНТРАКТ И ВЫЙТИ НА ОХОТУ ▸</button>
        </div>
        <div class="hub-card">
          <div class="row"><b>КОНТРАКТ НА ДИВЕРСИЮ</b><span class="badge mono">${cdMin > 0 ? 'КД ' + cdMin + 'м' : 'ГОТОВО'}</span></div>
          <input class="text-input" id="hub-sab-nick" placeholder="Ник соперника (@name)">
          <div class="hub-grid3">${(exp.SABOTAGE_OPS || []).map(op => `<button class="b" style="padding:6px 4px;font-size:9px" data-ha="sabotage" data-v="${op.id}" ${cdMin > 0 || S.cash < op.cost ? 'disabled' : ''}>${op.name.split(' ')[0]}<br>${fmt(op.cost, true)}</button>`).join('')}</div>
        </div>
      </div>`;

      // (25) Трофейные номера
      h += `<div class="hub-sec"><h3>ПОЛКА ТРОФЕЙНЫХ НОМЕРОВ (${E.trophyPlates.length})</h3>
        <div class="hub-card">${E.trophyPlates.length
          ? E.trophyPlates.slice(0, 6).map(tp => `<div class="row mono" style="font-size:10px"><b style="color:#ebb434">[${tp.txt} | ${tp.reg}]</b><span class="m">скручен у ${tp.fromNick}</span></div>`).join('')
          : '<div class="m">Побеждай на высоких ставках ($25K+) и забирай номера соперников на полку.</div>'}
        </div>
      </div>`;
    }

    // =========================================================================
    // ВКЛАДКА 4: ТУРНИРЫ (Ставки зрителей, Турниры 4/8, Эстафета, Стрим-рейсинг, Война кланов, Дрифт-баттл)
    // =========================================================================
    if (HUB.tab === 'tourney') {
      // (9) Ставки на чужие заезды (Тотализатор)
      const duel = ensureLiveDuel();
      h += `<div class="hub-sec"><h3>ТОТАЛИЗАТОР · СТАВКИ НА ЭФИР 1v1</h3>
        <div class="hub-card" style="border-color:var(--acc)">
          <div class="row"><span class="badge r3">LIVE ЭФИР</span><span class="m mono">${duel.a.nick} vs ${duel.b.nick}</span></div>
          <div class="hub-grid2">
            <div class="stat-box"><span class="m">${duel.a.nick}</span><b>${duel.a.car.slice(0, 14)}</b><span class="mono" style="color:#6ee0a0">×${duel.a.odds}</span></div>
            <div class="stat-box"><span class="m">${duel.b.nick}</span><b>${duel.b.car.slice(0, 14)}</b><span class="mono" style="color:#6ee0a0">×${duel.b.odds}</span></div>
          </div>
          <div class="row"><input class="text-input" id="hub-bet-amt" type="number" value="5000" min="1000" style="width:110px">
            <button class="b go" style="flex:1" data-ha="bet" data-v="a">НА 1-ГО (×${duel.a.odds})</button>
            <button class="b blu" style="flex:1" data-ha="bet" data-v="b">НА 2-ГО (×${duel.b.odds})</button>
          </div>
        </div>
      </div>`;

      // (15) Стрит-турниры на выбывание (4 / 8 игроков)
      h += `<div class="hub-sec"><h3>СТРИТ-ТУРНИРЫ НА ВЫБЫВАНИЕ</h3>` +
        (HUB.tourney
          ? `<div class="hub-card" style="border-color:#3fb977">
              <div class="row"><b>${HUB.tourney.name}</b><span class="badge mono">РАУНД ${HUB.tourney.round}/${HUB.tourney.rounds}</span></div>
              <div class="m">Призовой фонд: <b style="color:#6ee0a0">${fmt(HUB.tourney.pot, true)}</b> · Выиграй следующий заезд сетки!</div>
              <button class="b crim" data-ha="trnplay">СТАРТ РАУНДА ${HUB.tourney.round} ▸</button>
            </div>`
          : (exp.TOURNAMENTS || []).map(tr => `<div class="hub-card">
              <div class="row"><b>${tr.name}</b><span class="badge mono">БАНК ${fmt(Math.round(tr.buyIn * tr.potMul), true)}</span></div>
              <div class="m">Взнос: ${fmt(tr.buyIn, true)} · Сетка на ${tr.size} гонщиков (до класса ${tr.clsMax}).</div>
              <button class="b on" data-ha="trnjoin" data-v="${tr.id}" ${S.cash < tr.buyIn ? 'disabled' : ''}>ВОЙТИ В СЕТКУ · ${fmt(tr.buyIn, true)}</button>
            </div>`).join('')) + '</div>';

      // (12) Битва за Территории между Кланами
      const warDk = Math.floor(Date.now() / 3600000) % Math.max(1, (window.NDData?.DIST || []).length);
      const warSlot = Math.floor(Date.now() / 3600000);
      const myWarPts = E.clanWarPts[warSlot] || 0;
      h += `<div class="hub-sec"><h3>ВОЙНА КЛАНОВ ЗА РАЙОН</h3>
        <div class="hub-card" style="border-color:var(--crim2)">
          <div class="row"><b>⚔ СЕКТОР: ${getDist(warDk).n.toUpperCase()}</b><span class="badge mono">${myWarPts} ОЧКОВ</span></div>
          <div class="m">Клан-победитель получает налог с контейнеров и бесплатный ремонт в секторе на 24ч.</div>
          <button class="b crim" data-ha="clanwar" data-v="${warDk}" ${S.clan ? '' : 'disabled'}>${S.clan ? 'ЗАЕЗД ЗА КЛАН [' + S.clan.tag + '] (+25 ОЧК) ▸' : 'ВСТУПИ В КЛАН ДЛЯ УЧАСТИЯ'}</button>
        </div>
      </div>`;

      // (21) Эстафета 2v2/3v3 + (24) Стрим-рейсинг + (27) Дрифт-баттл бампер в бампер
      h += `<div class="hub-sec"><h3>КОМАНДНЫЕ И ОСОБЫЕ РЕЖИМЫ</h3>
        <div class="hub-card">
          <div class="row"><b>ЭСТАФЕТНЫЙ ДРАГ 2v2 / 3v3</b><span class="badge mono">×2.2 ПРИЗ</span></div>
          <div class="m">Твой этап идёт в общий командный зачёт. Реакция на старте даёт бонус напарнику.</div>
          <div class="hub-grid2"><button class="b on" data-ha="relay" data-v="2">ЭСТАФЕТА 2v2 ▸</button><button class="b blu" data-ha="relay" data-v="3">ЭСТАФЕТА 3v3 ▸</button></div>
        </div>
        <div class="hub-card">
          <div class="row"><b>СТРИМ-РЕЙСИНГ (ПОДПОЛЬНЫЙ БАНК)</b><span class="badge r3">РИСК ОБЛАВЫ</span></div>
          <div class="m">Организуй свой заезд на $30,000 банка. Выжившие после облавы делят весь куш.</div>
          <button class="b crim" data-ha="streamrace" ${S.cash < 30000 ? 'disabled' : ''}>ЗАПУСТИТЬ СТРИМ-ЗАЕЗД ($30K) ▸</button>
        </div>
        <div class="hub-card">
          <div class="row"><b>ДРИФТ-БАТТЛ БАМПЕР В БАМПЕР</b><span class="badge mono">×4 БЛИЗОСТЬ</span></div>
          <div class="m">Парный заезд Лидер / Преследователь на узкой 2.5D-арене с оценкой судей.</div>
          <button class="b go" data-ha="driftbattle">НАЧАТЬ ДРИФТ-БАТТЛ ▸</button>
        </div>
      </div>`;
    }

    body.innerHTML = h;
  }

  function checkClientOrder(co, q, s) {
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

  // ===== ОБРАБОТЧИК ВСЕХ КНОПОК ХАБА =====
  function handleHubAction(code, btn) {
    const ND = getND(), E = ensureExpState(), exp = getExp();
    if (!ND || !E) return;
    const S = ND.S, q = ND.st(S.cur), s = ND.stats(S.cur), cars = getCars();

    if (code === 'hideguide') {
      E.guideOff = true; ND.save(); renderHub(); return;
    }

    if (code === 'clientok') {
      const co = (exp.CLIENT_ORDERS || []).find(x => x.id === btn.dataset.v);
      if (!co || E.clientDone[co.id] || !checkClientOrder(co, q, s)) return;
      E.clientDone[co.id] = 1; S.cash += co.pay; S.rep += co.rep; S.jobs = (S.jobs || 0) + 1;
      ND.save(); window.NDAudio?.beep?.(900, 0.16); ND.say(`ЗАКАЗ СДАН! +${ND.fmt$(co.pay, true)}`, 1.8);
      renderHub(); ND.ui(); return;
    }

    if (code === 'projbuy') {
      const pr = (exp.PROJECT_CARS || []).find(x => x.id === btn.dataset.v);
      if (!pr || S.cash < pr.baseCost) return;
      S.cash -= pr.baseCost;
      E.projects[pr.id] = { bought: true, parts: 0, finished: false };
      ND.save(); window.NDAudio?.beep?.(780, 0.12); ND.say('КУЗОВ ДОСТАВЛЕН В АНГАР!', 1.5);
      renderHub(); ND.ui(); return;
    }

    if (code === 'projpart') {
      const pr = (exp.PROJECT_CARS || []).find(x => x.id === btn.dataset.v);
      const stP = pr && E.projects[pr.id];
      if (!stP || !stP.bought || stP.finished || S.cash < pr.partCost) return;
      S.cash -= pr.partCost;
      stP.parts++;
      if (stP.parts >= pr.partsNeeded.length) {
        stP.finished = true;
        let ci = cars.findIndex(c => c && pr.rewardCarMatch.test(c.n || ''));
        if (ci < 0) ci = Math.max(0, cars.length - 3);
        S.o[ci] = 1;
        const pq = ND.st(ci);
        pq.u = pq.u.map((v, k) => Math.max(v || 0, k <= 2 ? 6 : 4));
        addLegend(1, 'project', `${S.nick} собрал с нуля ${pr.name} на Автосвалке!`);
        ND.say(`КОРЧ СОБРАН! ${cars[ci]?.n || pr.name} В ГАРАЖЕ!`, 2.6);
      } else {
        ND.say(`УСТАНОВЛЕНО: ${pr.partsNeeded[stP.parts - 1]}`, 1.4);
      }
      ND.save(); window.NDAudio?.beep?.(880, 0.14); renderHub(); ND.ui(); return;
    }

    if (code === 'trustroll') {
      const tt = exp.TRUST_TUNE || { cost: 45000, successChance: 0.65 };
      if (S.cash < tt.cost) return;
      S.cash -= tt.cost;
      if (Math.random() < tt.successChance) {
        q.chipped = 1;
        window.NDAudio?.beep?.(960, 0.2);
        ND.say('УСПЕХ! НЕЛЕГАЛЬНЫЙ ЧИП +6% УСТАНОВЛЕН!', 2.2);
        addLegend(4, 'chip', `${S.nick} прошил ${cars[S.cur]?.n} у тёмного механика (CHIPPED)`);
      } else {
        q.chipped = -1;
        window.NDAudio?.blowout?.();
        ND.say('МЕХАНИК ПОЛОЖИЛ МОТОР! МОЩНОСТЬ -20% ДО РЕБИЛДА', 2.4);
      }
      ND.save(); renderHub(); ND.ui(); return;
    }

    if (code === 'trustfix') {
      const fee = exp.TRUST_TUNE?.rebuildCost || 65000;
      if (S.cash < fee) return;
      S.cash -= fee; q.chipped = 0; q.turboHp = 100;
      ND.save(); window.NDAudio?.beep?.(820, 0.12); ND.say('МОТОР ПОЛНОСТЬЮ ВОССТАНОВЛЕН!', 1.6);
      renderHub(); ND.ui(); return;
    }

    if (code === 'sleeper') {
      const sm = (exp.SLEEPER_MODS || []).find(x => x.id === btn.dataset.v);
      if (!sm || S.cash < sm.pr) return;
      S.cash -= sm.pr; q.sleeperHide = sm.hidePct;
      ND.save(); window.NDAudio?.beep?.(760, 0.12); ND.say(`СЛИПЕР АКТИВЕН (-${sm.hidePct}% ВИДИМОГО PI)`, 1.8);
      renderHub(); ND.ui(); return;
    }

    if (code === 'claimtax') {
      let total = 0;
      Object.values(E.districtKings).forEach(k => {
        if (k.nick === S.nick && k.taxBank > 0) { total += k.taxBank; k.taxBank = 0; }
      });
      if (total > 0) {
        S.cash += total; ND.save(); window.NDAudio?.beep?.(920, 0.18);
        ND.say(`СОБРАН НАЛОГ КОРОЛЯ: +${ND.fmt$(total, true)}`, 2.0);
        renderHub(); ND.ui();
      }
      return;
    }

    if (code === 'kingchal') {
      const dk = Number(btn.dataset.v);
      const d = getDist(dk);
      closeHub();
      launchTrackedRace({
        tag: 'king', dk,
        name: `Трон: ${d.n}`,
        hpMul: 1.03 + dk * 0.015,
        prize: Math.round(ND.streetBasePrize(dk) * 1.9),
        dist: d.dist || 402, wet: d.wet || 0
      });
      return;
    }

    if (code === 'seasonok') {
      const sc = (exp.SEASON_CONTRACTS || []).find(x => x.id === btn.dataset.v);
      if (!sc || E.seasonDone[sc.id]) return;
      E.seasonDone[sc.id] = 1; S.cash += sc.prize; S.rep += 35;
      ND.save(); window.NDAudio?.beep?.(940, 0.2); ND.say(`КОНТРАКТ ЗАКРЫТ! +${ND.fmt$(sc.prize, true)}`, 2.2);
      renderHub(); ND.ui(); return;
    }

    if (code === 'cityop') {
      closeHub();
      window.NDExpCore?.startCityOperation?.(btn.dataset.v);
      return;
    }

    if (code === 'meetup') {
      const mt = (exp.MEETUPS || []).find(x => x.id === btn.dataset.v);
      if (!mt) return;
      closeHub();
      launchTrackedRace({ tag: 'meetup', dk: mt.dk, name: mt.name, hpMul: 1.04, prize: mt.pot, dist: mt.dk === 7 ? 804 : 402, wet: 0 });
      return;
    }

    if (code === 'pawnput') {
      const pwCfg = exp.PAWN_CFG || { loanRatio: 0.6, interestRatio: 0.15, durationHours: 24 };
      const loan = Math.round((cars[S.cur]?.pr || 0) * pwCfg.loanRatio);
      if (loan < 1000) return;
      S.cash += loan;
      E.pawns[S.cur] = { loan, repay: Math.round(loan * (1 + pwCfg.interestRatio)), until: Date.now() + pwCfg.durationHours * 3600000 };
      ND.save(); window.NDAudio?.beep?.(660, 0.14); ND.say(`ПОЛУЧЕНО ${ND.fmt$(loan, true)} · ВЫКУП ЗА 24Ч!`, 2.2);
      renderHub(); ND.ui(); return;
    }

    if (code === 'pawnbuy') {
      const ciStr = btn.dataset.v, pw = E.pawns[ciStr];
      if (!pw || S.cash < pw.repay) return;
      S.cash -= pw.repay; delete E.pawns[ciStr];
      ND.save(); window.NDAudio?.beep?.(880, 0.16); ND.say('МАШИНА ВЫКУПЛЕНА ИЗ ЛОМБАРДА!', 1.8);
      renderHub(); ND.ui(); return;
    }

    if (code === 'buyserial') {
      const sp = (exp.SERIAL_PARTS || []).find(x => x.id === btn.dataset.v);
      if (!sp || S.cash < sp.pr) return;
      const num = E.serialOwned.filter(x => x.id === sp.id).length + 1;
      if (num > sp.maxEdition) return;
      S.cash -= sp.pr;
      E.serialOwned.push({ uid: 'sr_' + Date.now(), id: sp.id, name: sp.name, u: sp.u, num, max: sp.maxEdition, bonusPct: sp.bonusPct, eqCar: null });
      ND.save(); window.NDAudio?.beep?.(940, 0.18);
      ND.say(`КУПЛЕНО: ${sp.name} #${String(num).padStart(2, '0')}/${sp.maxEdition}`, 2.0);
      addLegend(4, 'serial', `${S.nick} выкупил ${sp.name} #${String(num).padStart(2, '0')}/${sp.maxEdition}`);
      renderHub(); ND.ui(); return;
    }

    if (code === 'eqserial') {
      const it = E.serialOwned.find(x => x.uid === btn.dataset.v);
      if (!it) return;
      it.eqCar = it.eqCar === S.cur ? null : S.cur;
      if (it.eqCar === S.cur) {
        q.u[it.u] = Math.min(window.NDData?.UP_MAX_LV?.[it.u] || 12, (q.u[it.u] || 0) + 1);
      }
      ND.save(); window.NDAudio?.beep?.(860, 0.12);
      ND.say(it.eqCar === S.cur ? `ДЕТАЛЬ #${it.num} УСТАНОВЛЕНА!` : 'ДЕТАЛЬ СНЯТА НА СКЛАД', 1.5);
      renderHub(); ND.ui(); return;
    }

    if (code === 'trdmake') {
      if (!S.inv || !S.inv.length) return;
      const item = S.inv.pop();
      const payload = btoa(unescape(encodeURIComponent(JSON.stringify({ n: item.name, u: item.u, t: item.tier, s: item.sell, f: S.nick }))));
      const trdCode = 'TRD-' + payload;
      ND.save();
      try { navigator.clipboard.writeText(trdCode); } catch {}
      prompt('Передай этот код другу (скопирован в буфер):', trdCode);
      renderHub(); ND.ui(); return;
    }

    if (code === 'trdclaim') {
      const raw = (document.getElementById('hub-trade-in')?.value || '').trim();
      if (!raw.startsWith('TRD-')) { ND.say('НЕВЕРНЫЙ КОД ОБМЕНА', 1.3); return; }
      try {
        const d = JSON.parse(decodeURIComponent(escape(atob(raw.slice(4)))));
        S.inv.push({ kind: 'part', id: Date.now() + Math.random(), u: d.u || 0, tier: d.t || 0, name: d.n || 'Деталь', sell: d.s || 2000 });
        ND.save(); window.NDAudio?.beep?.(900, 0.16);
        ND.say(`ПОЛУЧЕНО ОТ ${d.f || 'ДРУГА'}: ${d.n}`, 2.0);
        renderHub(); ND.ui();
      } catch { ND.say('ПОВРЕЖДЁННЫЙ КОД', 1.3); }
      return;
    }

    if (code === 'bountyhunt') {
      closeHub();
      const reward = Math.round(45000 + Math.random() * 115000);
      launchTrackedRace({ tag: 'bounty', dk: 4, name: '☠ ЦЕЛЬ ОХОТЫ (СТРИК 6)', hpMul: 1.06, prize: reward, dist: 402, wet: 0 });
      return;
    }

    if (code === 'sabotage') {
      const op = (exp.SABOTAGE_OPS || []).find(x => x.id === btn.dataset.v);
      const tgt = (document.getElementById('hub-sab-nick')?.value || '').trim();
      if (!op || S.cash < op.cost) return;
      if (tgt.length < 2) { ND.say('ВВЕДИ НИК СОПЕРНИКА', 1.2); return; }
      S.cash -= op.cost; E.sabotageLast = Date.now();
      ND.save(); window.NDAudio?.beep?.(420, 0.16);
      ND.say(`ДИВЕРСИЯ НА ${tgt} ОФОРМЛЕНА!`, 2.0);
      addLegend(4, 'sabotage', `В Подполье заказана диверсия против ${tgt}`);
      renderHub(); ND.ui(); return;
    }

    if (code === 'bet') {
      const side = btn.dataset.v;
      const amt = Math.max(1000, Math.round(Number(document.getElementById('hub-bet-amt')?.value) || 0));
      if (S.cash < amt) { ND.say('НЕ ХВАТАЕТ ДЕНЕГ НА СТАВКУ', 1.3); return; }
      const duel = ensureLiveDuel();
      S.cash -= amt;
      const aWon = Math.random() < duel.pA;
      const playerWon = (side === 'a' && aWon) || (side === 'b' && !aWon);
      const odds = side === 'a' ? duel.a.odds : duel.b.odds;
      if (playerWon) {
        const winCash = Math.round(amt * odds);
        S.cash += winCash;
        window.NDAudio?.beep?.(920, 0.2);
        ND.say(`СТАВКА ЗАШЛА! +${ND.fmt$(winCash, true)} (победил ${aWon ? duel.a.nick : duel.b.nick})`, 2.4);
      } else {
        window.NDAudio?.beep?.(200, 0.22, 'sawtooth');
        ND.say(`МИМО! Победил ${aWon ? duel.a.nick : duel.b.nick}`, 2.0);
      }
      HUB.liveDuel = null;
      ND.save(); renderHub(); ND.ui(); return;
    }

    if (code === 'trnjoin') {
      const tr = (exp.TOURNAMENTS || []).find(x => x.id === btn.dataset.v);
      if (!tr || S.cash < tr.buyIn) return;
      S.cash -= tr.buyIn;
      HUB.tourney = { id: tr.id, name: tr.name, round: 1, rounds: tr.size === 8 ? 3 : 2, pot: Math.round(tr.buyIn * tr.potMul) };
      ND.save(); window.NDAudio?.beep?.(820, 0.14); renderHub(); ND.ui(); return;
    }

    if (code === 'trnplay' && HUB.tourney) {
      const t = HUB.tourney;
      closeHub();
      launchTrackedRace({
        tag: 'tourney', dk: 6,
        name: `${t.name} · Раунд ${t.round}/${t.rounds}`,
        hpMul: 0.96 + t.round * 0.05,
        prize: t.round >= t.rounds ? t.pot : Math.round(t.pot * 0.15),
        dist: 402, wet: 0
      });
      return;
    }

    if (code === 'clanwar') {
      const dk = Number(btn.dataset.v);
      closeHub();
      launchTrackedRace({ tag: 'clanwar', dk, name: `⚔ Война кланов · ${getDist(dk).n}`, hpMul: 1.02, prize: Math.round(ND.streetBasePrize(dk) * 1.4), dist: 402, wet: 0 });
      return;
    }

    if (code === 'relay') {
      const legs = Number(btn.dataset.v) || 2;
      closeHub();
      launchTrackedRace({ tag: 'relay', legs, dk: 0, name: `Эстафета ${legs}v${legs}`, hpMul: 1.02, prize: Math.round(ND.streetBasePrize(0) * 2.2), dist: 402, wet: 0 });
      return;
    }

    if (code === 'streamrace') {
      if (S.cash < 30000) return;
      S.cash -= 30000; ND.save();
      closeHub();
      launchTrackedRace({ tag: 'stream', dk: 8, name: 'Стрим-рейсинг (Банк $95K)', hpMul: 1.04, prize: 95000, dist: 402, wet: 1 });
      return;
    }

    if (code === 'driftbattle') {
      closeHub();
      window.NDDrift?.enter?.({ targetScore: 16000, timeLimit: 45, pay: 55000, snow: !!S.winterMode });
      ND.say('ДРИФТ-БАТТЛ! ДЕРЖИ УГОЛ И ПОБЕЙ 16,000 ОЧКОВ', 2.2);
      return;
    }
  }

  // ===== ЗАПУСК СПЕЦИАЛЬНЫХ ЗАЕЗДОВ И ОБРАБОТКА ИХ ФИНИША =====
  let pendingSpecial = null;
  function launchTrackedRace(opts) {
    const ND = getND(), cars = getCars(), s = ND.stats(ND.S.cur);
    let bestCi = 0, bestDiff = 1e9;
    cars.forEach((c, idx) => {
      const pi = (c.hp / Math.max(600, c.w)) * 1000;
      const diff = Math.abs(pi - s.pi * (opts.hpMul || 1));
      if (diff < bestDiff) { bestDiff = diff; bestCi = idx; }
    });
    pendingSpecial = opts;
    ND.startRace(null, {
      name: opts.name, car: bestCi,
      hp: Math.max(75, Math.round((s.pi * (opts.hpMul || 1) * (cars[bestCi]?.w || 1200)) / 1000)),
      prize: opts.prize, dist: opts.dist || 402, wet: opts.wet || 0, dk: opts.dk || 0
    });
  }

  let handledResRef = null;
  function checkSpecialFinish() {
    const ND = getND();
    if (!ND || !ND.RT?.res || ND.RT.res === handledResRef) return;
    handledResRef = ND.RT.res;
    const res = ND.RT.res, E = ensureExpState(), S = ND.S;

    // Трофейный номер при крупной победе ($25K+)
    if (res.win && (res.pr || 0) >= 25000 && Math.random() < 0.55) {
      const letters = 'АВЕКМНОРСТУХ';
      const rndL = () => letters[Math.floor(Math.random() * letters.length)];
      const txt = rndL() + (100 + Math.floor(Math.random() * 899)) + rndL() + rndL();
      E.trophyPlates.unshift({ txt, reg: '777', fromNick: ND.RT.R?.nm || 'Соперник', date: new Date().toLocaleDateString() });
      ND.say(`ТРОФЕЙНЫЙ НОМЕР [${txt} | 777] НА ПОЛКЕ!`, 2.2);
    }

    if (!pendingSpecial) { ND.save(); return; }
    const sp = pendingSpecial;
    pendingSpecial = null;

    if (sp.tag === 'king' && res.win) {
      E.districtKings[sp.dk] = { nick: S.nick, hp: ND.stats(S.cur).hp, time: res.my, car: S.cur, taxBank: 0, lastTick: Date.now() };
      addLegend(sp.dk, 'king', `${S.nick} стал новым Королём района ${getDist(sp.dk).n}!`);
      window.NDMap?.refreshPOIs?.();
      ND.say(`ТЫ ТЕПЕРЬ КОРОЛЬ РАЙОНА ${getDist(sp.dk).n.toUpperCase()}!`, 2.6);
    } else if (sp.tag === 'tourney' && HUB.tourney) {
      if (res.win) {
        if (HUB.tourney.round >= HUB.tourney.rounds) {
          addLegend(6, 'tourney', `${S.nick} выиграл турнир «${HUB.tourney.name}»!`);
          ND.say(`ЧЕМПИОН ТУРНИРА! +${ND.fmt$(HUB.tourney.pot, true)}`, 2.6);
          HUB.tourney = null;
        } else {
          HUB.tourney.round++;
          ND.say(`ПРОШЁЛ В РАУНД ${HUB.tourney.round}! ЗАЙДИ В «ТУРНИРЫ»`, 2.4);
        }
      } else {
        ND.say('ВЫЛЕТ ИЗ ТУРНИРНОЙ СЕТКИ', 2.0);
        HUB.tourney = null;
      }
    } else if (sp.tag === 'clanwar' && res.win) {
      const slot = Math.floor(Date.now() / 3600000);
      E.clanWarPts[slot] = (E.clanWarPts[slot] || 0) + 25;
      if (S.clan) S.clan.rep = (S.clan.rep || 0) + 25;
      ND.say('+25 ОЧКОВ КЛАНУ В БИТВЕ ЗА РАЙОН!', 2.2);
    } else if (sp.tag === 'bounty' && res.win) {
      addLegend(4, 'bounty', `${S.nick} закрыл контракт за голову на ${ND.fmt$(sp.prize, true)}!`);
    }
    ND.save();
  }

  // ===== СВЯЗКА НОВЫХ ЗДАНИЙ КАРТЫ (map.js) С ХАБОМ И АЗС =====
  function patchMapBuildings() {
    const mapApi = window.NDMap;
    if (!mapApi || mapApi._hubPatched) return;
    mapApi._hubPatched = true;
    const origInit = mapApi.init;
    mapApi.init = function (canvas, callbacks) {
      const wrapped = { ...(callbacks || {}) };
      const origPoi = wrapped.onSelectPOI;
      wrapped.onSelectPOI = p => {
        if (p && p.kind === 'scrapyard') { openHub('garage'); return; }
        if (p && p.kind === 'pawnshop') { openHub('shadows'); return; }
        if (p && p.kind === 'meetup') { openHub('streets'); return; }
        if (p && p.kind === 'board') { openHub('streets'); return; }
        if (p && p.kind === 'gas') {
          const ND = getND();
          if (ND) {
            const fee = ND.refuelCost(ND.S.cur);
            if (fee <= 0) ND.say('БАК УЖЕ ПОЛНЫЙ 100%', 1.2);
            else if (ND.S.cash >= fee) {
              ND.S.cash -= fee; ND.st(ND.S.cur).fuel = 100; ND.save();
              window.NDAudio?.beep?.(820, 0.12); ND.say(`ЗАПРАВЛЕНО НА АЗС (-${ND.fmt$(fee)})`, 1.5);
            } else ND.say('НУЖНО ' + ND.fmt$(fee), 1.2);
          }
          return;
        }
        origPoi?.(p);
      };
      return origInit.call(this, canvas, wrapped);
    };
  }

  // ===== ХУК И ЗАПУСК =====
  function install() {
    patchMapBuildings();
    const ND = getND();
    if (!ND) { setTimeout(install, 120); return; }
    if (ND._expHubInstalled) return;
    ND._expHubInstalled = true;

    ensureExpState();
    ensureHubDom();

    const origUi = ND.ui;
    ND.ui = function () {
      ensureExpState();
      syncOfflineLeaderboard();
      const ret = origUi.apply(this, arguments);
      checkSpecialFinish();
      const fab = document.getElementById('hubFab');
      if (fab) fab.classList.toggle('hidden', ND.RT.mode !== 'map' || ND.RT.sheet !== 'map');
      return ret;
    };

    window.NDHub = { open: openHub, close: closeHub, render: renderHub };
  }

  install();
})();
