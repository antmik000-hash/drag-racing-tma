(() => {
  'use strict';

  const TIERS = [
    {
      id: 'econ',
      name: 'КОНТЕЙНЕР ЭКОНОМ',
      origin: 'Внутренний порт · Причал D',
      col: '#7b879c',
      startBid: 14000,
      step: 3000,
      maxBotBid: 29000,
      carRange: [8000, 48000],
      cashRange: [2500, 9500],
      partTiers: [0, 0, 1],
      caseId: 0,
      caseChance: 0.28,
      filter: c => !c.bike && c.pr >= 8000 && c.pr <= 48000,
      desc: 'Классика и городские авто до $48K, обычные детали, шанс на Уличный кейс.'
    },
    {
      id: 'biz',
      name: 'КОНТЕЙНЕР БИЗНЕС',
      origin: 'Терминал B · Сектор C–B',
      col: '#4a90d9',
      startBid: 85000,
      step: 16000,
      maxBotBid: 195000,
      carRange: [45000, 260000],
      cashRange: [15000, 52000],
      partTiers: [0, 1, 1],
      caseId: 1,
      caseChance: 0.36,
      filter: c => !c.bike && c.pr >= 45000 && c.pr <= 260000,
      desc: 'Спорт-седаны и купе $45K–$260K, редкие детали и Турбо кейс.'
    },
    {
      id: 'jdm',
      name: 'КОНТЕЙНЕР JDM / ИМПОРТ',
      origin: 'Прямой рейс Йокогама',
      col: '#c94552',
      startBid: 185000,
      step: 35000,
      maxBotBid: 390000,
      carRange: [55000, 580000],
      cashRange: [28000, 92000],
      partTiers: [1, 1, 2],
      caseId: 1,
      caseChance: 0.42,
      filter: (c, idx, CC) => !c.bike && (CC[idx] === 'JDM' || /Nissei|Toyoda|Hondo|Mazdo|Subaro|Mitsubi|Datsin/i.test(c.n)) && c.pr <= 650000,
      desc: 'Только JDM-легенды (R-34, Supra, RX-7, S15, Evo, WRX, NSX) и спорт-детали.'
    },
    {
      id: 'euro',
      name: 'КОНТЕЙНЕР ЕВРО / СПОРТ',
      origin: 'Гамбург · Люкс-доки',
      col: '#936ce8',
      startBid: 1150000,
      step: 220000,
      maxBotBid: 2750000,
      carRange: [380000, 16500000],
      cashRange: [160000, 580000],
      partTiers: [1, 2, 2],
      caseId: 2,
      caseChance: 0.48,
      filter: c => !c.bike && c.pr >= 380000 && c.pr <= 16500000,
      desc: 'Европейские спорткары, маслкары и S-класс до $16.5M, эпические детали.'
    },
    {
      id: 'elite',
      name: 'КОНТЕЙНЕР ЭЛИТНЫЙ',
      origin: 'Закрытый причал · VIP-груз',
      col: '#d99a38',
      startBid: 28000000,
      step: 5500000,
      maxBotBid: 64000000,
      carRange: [12000000, 1200000000],
      cashRange: [3200000, 11500000],
      partTiers: [2, 2, 3],
      caseId: 4,
      caseChance: 0.25,
      filter: c => !c.bike && c.pr >= 12000000,
      desc: 'Суперкары и гиперкары от $12M (шанс на топ $500M+ строго ~0.4%).'
    }
  ];

  const BOTS = [
    { name: 'Макс Перекуп', col: '#d9822b' },
    { name: 'Виктор Док', col: '#52a5e0' },
    { name: 'Серый Брокер', col: '#9e2634' },
    { name: 'Кира Импорт', col: '#8c6cf0' },
    { name: 'Олег Таможня', col: '#3fb977' }
  ];

  let auc = null;
  let rev = null;
  let aucTimer = null;
  let revTimer = null;

  function carSrc(i) {
    const CARS = window.NDData?.CARS || [];
    return (CARS[i]?.src) || ('cars/car_' + String(i + 1).padStart(2, '0') + '.webp');
  }

  function clearTimers() {
    clearInterval(aucTimer); aucTimer = null;
    clearTimeout(revTimer); revTimer = null;
  }

  function haptic(level) {
    try { window.Telegram?.WebApp?.HapticFeedback?.impactOccurred(level || 'light'); } catch {}
  }

  function rollContents(tier) {
    const { CARS = [], CC = [], UP = [], RAR = [], CASES = [] } = window.NDData || {};
    const cash = Math.round(tier.cashRange[0] + Math.random() * (tier.cashRange[1] - tier.cashRange[0]));

    const parts = [];
    const partCnt = Math.random() < 0.56 ? 2 : 1;
    for (let k = 0; k < partCnt; k++) {
      const tr = tier.partTiers[Math.floor(Math.random() * tier.partTiers.length)];
      const u = Math.floor(Math.random() * UP.length);
      parts.push({ kind: 'part', id: Date.now() + Math.random() + k, u, tier: tr, name: UP[u][3][tr], sell: RAR[tr][3] });
    }

    const bonusCase = Math.random() < tier.caseChance ? CASES[tier.caseId] : null;

    let pool = [];
    CARS.forEach((c, idx) => { if (!c.bike && tier.filter(c, idx, CC)) pool.push(idx); });
    if (!pool.length) {
      CARS.forEach((c, idx) => {
        if (!c.bike && c.pr >= tier.carRange[0] && c.pr <= tier.carRange[1]) pool.push(idx);
      });
    }
    if (!pool.length) pool = [25];

    pool.sort((a, b) => CARS[a].pr - CARS[b].pr);
    const weighted = [];
    pool.forEach((ci, rank) => {
      const c = CARS[ci];
      let w;
      if (tier.id === 'elite' && c.pr >= 450000000) w = 1;
      else if (tier.id === 'elite' && c.pr >= 120000000) w = 4;
      else {
        const pos = rank / Math.max(1, pool.length - 1);
        w = Math.max(2, Math.round(32 * Math.pow(1 - pos, 1.75) + 2));
      }
      for (let k = 0; k < w; k++) weighted.push(ci);
    });
    const carIdx = weighted[Math.floor(Math.random() * weighted.length)];
    const car = CARS[carIdx];

    let carRarity = 0;
    if (car.pr >= 120000000) carRarity = 3;
    else if (car.pr >= 10000000) carRarity = 2;
    else if (car.pr >= 180000) carRarity = 1;

    return { cash, parts, bonusCase, carIdx, carRarity };
  }

  function renderTabHtml() {
    const ND = window.ND;
    const S = ND?.S || { cash: 0 };
    const fmt$ = ND?.fmt$ || (n => '$' + n);

    return `<div class="card" style="border-color:var(--acc);background:linear-gradient(135deg,rgba(217,154,56,.16),#151924 72%)">
      <div class="row"><div><h2>ПОРТОВЫЕ КОНТЕЙНЕРЫ</h2><div class="m">Живые торги против перекупов. Внутри: наличка, детали, кейсы и авто!</div></div><span class="badge r3">PORT</span></div>
    </div>` + TIERS.map(t => {
      const can = S.cash >= t.startBid;
      return `<div class="card cnt-tier-card" style="--cc:${t.col}">
        <div class="row">
          <div class="cnt-mini-head">
            <div class="cnt-mini-box"><span>${t.id.toUpperCase()}</span></div>
            <div>
              <h2 style="color:#fff">${t.name}</h2>
              <div class="m mono" style="font-size:9.5px;color:${t.col}">${t.origin}</div>
            </div>
          </div>
          <span class="badge mono">СТАРТ ${fmt$(t.startBid, t.startBid >= 1e6)}</span>
        </div>
        <div class="m">${t.desc}</div>
        <div class="row">
          <span class="m mono" style="font-size:9.5px">Шаг торгов: +${fmt$(t.step, t.step >= 1e6)}</span>
          <button class="b ${can ? 'on' : ''}" data-cnt="auc" data-id="${t.id}" ${can ? '' : 'disabled'}>НА АУКЦИОН ▸</button>
        </div>
      </div>`;
    }).join('');
  }

  function startAuction(tierId) {
    const ND = window.ND; if (!ND) return;
    const tier = TIERS.find(t => t.id === tierId); if (!tier) return;
    if (ND.S.cash < tier.startBid) { ND.say('НЕДОСТАТОЧНО СРЕДСТВ', 1.2); return; }

    clearTimers();
    const bots = [...BOTS].sort(() => Math.random() - 0.5).slice(0, 3).map(b => ({
      ...b,
      limit: Math.round(tier.startBid + (tier.maxBotBid - tier.startBid) * (0.28 + Math.random() * 0.72)),
      out: false
    }));

    auc = {
      tier, bots,
      bid: tier.startBid,
      leader: 'СТАРТ',
      leaderIsMe: false,
      timer: 7.0,
      lotNo: 'CNT-' + (1000 + Math.floor(Math.random() * 8999)),
      log: [`Лот выставлен за ${ND.fmt$(tier.startBid, tier.startBid >= 1e6)}`],
      done: false
    };

    renderAuctionModal();

    aucTimer = setInterval(() => {
      if (!auc || auc.done) return;
      auc.timer = +(auc.timer - 0.25).toFixed(2);

      if (auc.timer < 5.4 && auc.timer > 0.6 && Math.random() < 0.24) {
        const nextBid = auc.bid + auc.tier.step;
        const activeBots = auc.bots.filter(b => !b.out && b.limit >= nextBid && b.name !== auc.leader);
        if (activeBots.length) {
          const bot = activeBots[Math.floor(Math.random() * activeBots.length)];
          auc.bid = nextBid;
          auc.leader = bot.name;
          auc.leaderIsMe = false;
          auc.timer = 6.0;
          auc.log.unshift(`${bot.name}: ${ND.fmt$(nextBid, nextBid >= 1e6)}`);
          if (auc.log.length > 5) auc.log.pop();
          window.NDAudio?.beep(460, 0.04, 'triangle', 0.04);
        }
      }

      if (auc.timer <= 0) {
        auc.done = true;
        clearTimers();
        if (auc.leaderIsMe) {
          if (ND.S.cash < auc.bid) {
            ND.say('НЕ ХВАТИЛО ДЕНЕГ НА ОПЛАТУ', 1.5);
            closeModal();
            return;
          }
          ND.S.cash -= auc.bid;
          ND.save();
          window.NDAudio?.beep(880, 0.18, 'triangle', 0.08);
          haptic('medium');
          startReveal(auc.tier, auc.bid, auc.lotNo);
          return;
        } else {
          auc.log.unshift(`ПРОДАНО: ${auc.leader} за ${ND.fmt$(auc.bid, auc.bid >= 1e6)}`);
          window.NDAudio?.beep(210, 0.25, 'sawtooth', 0.06);
        }
      }
      renderAuctionModal();
    }, 250);
  }

  function placeMyBid(mult = 1) {
    const ND = window.ND; if (!ND || !auc || auc.done) return;
    const nextBid = auc.leader === 'СТАРТ' ? auc.bid : (auc.bid + auc.tier.step * mult);
    if (ND.S.cash < nextBid) { ND.say('НУЖНО ' + ND.fmt$(nextBid, nextBid >= 1e6), 1.2); return; }
    auc.bid = nextBid;
    auc.leader = 'ТЫ (' + ND.S.nick + ')';
    auc.leaderIsMe = true;
    auc.timer = 5.2;
    auc.log.unshift(`ТЫ: ${ND.fmt$(nextBid, nextBid >= 1e6)}`);
    if (auc.log.length > 5) auc.log.pop();
    window.NDAudio?.beep(740, 0.05, 'triangle', 0.05);
    haptic('light');
    renderAuctionModal();
  }

  function renderAuctionModal() {
    const ND = window.ND; if (!ND || !auc) return;
    const el = ND.$('#dlg'); el.classList.remove('hidden');
    const t = auc.tier;
    const next1 = auc.leader === 'СТАРТ' ? auc.bid : (auc.bid + t.step);
    const next2 = auc.leader === 'СТАРТ' ? (auc.bid + t.step) : (auc.bid + t.step * 2);
    const pct = Math.max(0, Math.min(100, (auc.timer / 6.2) * 100));

    el.innerHTML = `<div class="card" style="border-color:${t.col}">
      <div class="row">
        <div><h2>${t.name}</h2><div class="m mono">${auc.lotNo} · ${t.origin}</div></div>
        <span class="badge mono" style="color:${auc.timer < 2.2 ? '#e05252' : 'var(--acc)'}">${auc.done ? 'ТОРГИ ЗАКРЫТЫ' : auc.timer.toFixed(1) + 'с'}</span>
      </div>

      <div class="cnt-dock-scene" style="--cc:${t.col}">
        <div class="cnt-crane-bar"><span>PORT CRANE #4 · ${auc.lotNo} · ЗАПЕЧАТАНО</span></div>
        <div class="cnt-3d-shell">
          <div class="cnt-3d-door left"><div class="cnt-rod"></div><div class="cnt-rod r2"></div></div>
          <div class="cnt-3d-door right"><div class="cnt-rod"></div><div class="cnt-rod r2"></div></div>
          <div class="cnt-padlock">${auc.lotNo}</div>
        </div>
        <div class="cnt-hazard-strip"></div>
      </div>

      <div class="tbar"><div style="width:${pct}%;background:${auc.leaderIsMe ? '#3fb977' : t.col}"></div></div>

      <div class="stat-grid">
        <div class="stat-box"><span class="m">ТЕКУЩАЯ СТАВКА</span><b style="color:#6ee0a0">${ND.fmt$(auc.bid, auc.bid >= 1e6)}</b></div>
        <div class="stat-box"><span class="m">ЛИДЕР</span><b style="color:${auc.leaderIsMe ? '#3fb977' : '#e8ba4a'}">${auc.leader.slice(0, 14)}</b></div>
      </div>

      <div class="chat-box" style="max-height:84px">${auc.log.map(l => `<div class="chat-msg mono" style="font-size:10px">${l}</div>`).join('')}</div>

      ${auc.done
        ? `<div class="grid2"><button class="b" data-cnt="close">УЙТИ</button><button class="b on" data-cnt="auc" data-id="${t.id}">СЛЕДУЮЩИЙ ЛОТ</button></div>`
        : `<div class="grid2">
            <button class="b go" data-cnt="bid1" ${auc.leaderIsMe || ND.S.cash < next1 ? 'disabled' : ''}>СТАВКА ${ND.fmt$(next1, next1 >= 1e6)}</button>
            <button class="b on" data-cnt="bid2" ${auc.leaderIsMe || ND.S.cash < next2 ? 'disabled' : ''}>×2 · ${ND.fmt$(next2, next2 >= 1e6)}</button>
          </div>
          <button class="b crim" data-cnt="pass">ПАСОВАТЬ И ВЫЙТИ</button>`}
    </div>`;
  }

  function startReveal(tier, paidBid, lotNo) {
    const ND = window.ND;
    const { CARS = [], RAR = [], UP = [] } = window.NDData || {};
    const loot = rollContents(tier);
    const car = CARS[loot.carIdx] || CARS[0];

    ND.S.cash += loot.cash;
    loot.parts.forEach(p => ND.S.inv.push(p));
    if (loot.bonusCase) ND.S.cases[loot.bonusCase.id] = (ND.S.cases[loot.bonusCase.id] || 0) + 1;

    let isDup = false, dupCash = 0;
    if (ND.S.o[loot.carIdx]) {
      isDup = true;
      dupCash = Math.round(car.pr * 0.50);
      ND.S.cash += dupCash;
    } else {
      ND.S.o[loot.carIdx] = 1;
      ND.S.b = (ND.S.b || 0) + 1;
    }
    ND.S.xp += 65;
    ND.save();

    // 5 фаз: 0=резак пилит замок, 1=створки распахиваются с паром + кэш, 2=выгрузка деталей + кейс, 3=ИНТРИГА силуэт на подиуме, 4=ВСПЫШКА И ПОЛНОЕ РАСКРЫТИЕ
    rev = { tier, paidBid, lotNo, loot, car, isDup, dupCash, step: 0, RAR, UP };
    renderRevealModal();
    window.NDAudio?.beep(320, 0.25, 'sawtooth', 0.05);
    haptic('light');

    const schedule = [
      { delay: 980,  fn: () => { window.NDAudio?.bumpThump?.(0.8); window.NDAudio?.beep(460, 0.12, 'triangle', 0.07); haptic('medium'); } },
      { delay: 920,  fn: () => { window.NDAudio?.beep(640, 0.10, 'triangle', 0.06); haptic('light'); } },
      { delay: 1050, fn: () => { window.NDAudio?.beep(260, 0.48, 'sawtooth', 0.07); haptic('medium'); } },
      { delay: 1450, fn: () => {
        window.NDAudio?.beep(rev.loot.carRarity >= 2 ? 1080 : 880, 0.34, 'triangle', 0.12);
        if (rev.loot.carRarity >= 2) setTimeout(() => window.NDAudio?.beep(1320, 0.22, 'triangle', 0.09), 120);
        haptic('heavy');
      } }
    ];

    const nextStep = () => {
      if (!rev || rev.step >= 4) return;
      const cfg = schedule[rev.step];
      revTimer = setTimeout(() => {
        if (!rev) return;
        rev.step++;
        cfg.fn();
        renderRevealModal();
        nextStep();
      }, cfg.delay);
    };
    nextStep();
  }

  function renderRevealModal() {
    const ND = window.ND; if (!ND || !rev) return;
    const el = ND.$('#dlg'); el.classList.remove('hidden');
    const { tier, loot, car, isDup, dupCash, step, RAR, UP } = rev;
    const rCol = RAR[loot.carRarity]?.[1] || '#d99a38';
    const rName = RAR[loot.carRarity]?.[0] || 'РЕДКАЯ';
    const totalVal = loot.cash + (isDup ? dupCash : car.pr) + loot.parts.reduce((a, p) => a + p.sell, 0);
    const profit = totalVal - rev.paidBid;

    const statusBar = [
      'СРЕЗАЕМ ПЛОМБЫ БОЛГАРКОЙ...',
      'СТВОРКИ ОТКРЫТЫ · ОСМОТР ОТСЕКА',
      'НАЙДЕНЫ ЯЩИКИ С ЗАПЧАСТЯМИ',
      'ПОД ЧЕХЛОМ СТОИТ АВТОМОБИЛЬ...',
      `РАСКРЫТ ЛОТ · ${rName}`
    ][step] || '';

    const sparkDots = step === 0
      ? Array.from({ length: 10 }, (_, k) => {
          const left = 42 + ((k * 17) % 18);
          const top = 34 + ((k * 29) % 34);
          return `<div style="position:absolute;left:${left}%;top:${top}%;width:4px;height:4px;border-radius:50%;background:${k % 2 ? '#fff4b8' : '#ff8c2b'};box-shadow:0 0 8px #ffaa33;z-index:7"></div>`;
        }).join('')
      : '';

    const mistLayer = step >= 1 && step <= 3
      ? `<div style="position:absolute;inset:0;background:radial-gradient(ellipse at 50% 85%,rgba(195,212,238,${step === 1 ? '0.26' : '0.14'}),transparent 68%);pointer-events:none;z-index:3;transition:opacity .6s"></div>`
      : '';

    el.innerHTML = `<div class="card" style="border-color:${step >= 4 ? rCol : tier.col};box-shadow:${step >= 4 ? `0 0 46px ${rCol}66` : 'none'};transition:all .45s">
      <div class="row">
        <div><h2>ВСКРЫТИЕ ${rev.lotNo}</h2><div class="m mono" style="font-size:9.5px;color:${step >= 4 ? rCol : 'var(--acc)'}">${statusBar}</div></div>
        <span class="badge mono">${tier.name.replace('КОНТЕЙНЕР ', '')}</span>
      </div>

      <div class="cnt-3d-stage ${step >= 1 ? 'opened' : ''} ${step === 4 ? 'revealed' : ''}" style="--rc:${rCol};--cc:${tier.col}">
        <div class="cnt-crane-bar"><span>${step === 0 ? 'ВСКРЫТИЕ ПЛОМБЫ · ИСКРЫ' : (step < 4 ? 'ПОРТОВЫЙ ПОДИУМ · ОСМОТР' : `<i class="si star"></i> ${rName} · ${car.cls} КЛАСС <i class="si star"></i>`)}</span></div>
        <div class="cnt-3d-inner">
          <div class="cnt-3d-door left"><div class="cnt-rod"></div><div class="cnt-rod r2"></div></div>
          <div class="cnt-3d-door right"><div class="cnt-rod"></div><div class="cnt-rod r2"></div></div>
          <div class="cnt-turntable"></div>
          <div class="cnt-beams"></div>
          <div class="cnt-glow"></div>
          ${mistLayer}
          <div class="cnt-flash ${step === 4 ? 'go' : ''}"></div>

          ${step === 0 ? `<div class="cnt-sparks"></div><div class="cnt-torch"></div>${sparkDots}<div class="cnt-padlock" style="border-color:#ffaa33;color:#ffe699">РЕЗКА ЗАМКА...</div>` : ''}

          ${step === 1 || step === 2 ? `<div style="position:relative;z-index:2;text-align:center;padding:8px 0">
            <div class="mono" style="font-size:11px;color:#cfd6e6;letter-spacing:1.2px">${step === 1 ? 'ПРОВЕРЯЕМ КОНТЕЙНЕР...' : 'В ГЛУБИНЕ КОНТЕЙНЕРА ВИДЕН СИЛУЭТ...'}</div>
          </div>` : ''}

          ${step >= 3 ? `<div class="cnt-car-wrap ${step === 3 ? 'shadow' : 'show'}">
            <img src="${carSrc(loot.carIdx)}" alt="">
            ${step === 3
              ? `<div class="badge mono" style="margin-top:6px;border-color:var(--acc);color:var(--acc);letter-spacing:1.4px">СНИМАЕМ ЧЕХОЛ...</div>`
              : `<div class="badge" style="color:${rCol};border-color:${rCol};margin-top:4px;box-shadow:0 0 14px ${rCol}55">${rName} · ${car.cls} КЛАСС</div>
                 <b style="font-size:15px;color:#fff">${car.n}</b>
                 <div class="mono" style="font-size:10px;color:#aeb7cc">${car.hp} л.с. · ${car.w} кг · Цена ${ND.fmt$(car.pr, car.pr >= 1e6)}</div>
                 ${isDup
                   ? `<div class="mono" style="font-size:10px;color:#6ee0a0">ДУБЛИКАТ · КОМПЕНСАЦИЯ +${ND.fmt$(dupCash, dupCash >= 1e6)}</div>`
                   : `<div class="mono" style="font-size:10px;color:#6ee0a0">ДОСТАВЛЕНО В ТВОЙ ГАРАЖ!</div>`}`}
          </div>` : ''}
        </div>
        <div class="cnt-hazard-strip"></div>
      </div>

      <div class="tbar"><div style="width:${Math.round((step / 4) * 100)}%;background:${step >= 4 ? rCol : 'var(--acc)'}"></div></div>

      <div class="cnt-loot-list">
        ${step >= 1 ? `<div class="cnt-loot-row pop"><span>Найденная наличка</span><b class="mono" style="color:#6ee0a0">+${ND.fmt$(loot.cash, loot.cash >= 1e6)}</b></div>` : ''}
        ${step >= 2 ? loot.parts.map(p => `<div class="cnt-loot-row pop"><span>Деталь: <b style="color:${RAR[p.tier][1]}">${p.name}</b></span><span class="badge r${p.tier}">${UP[p.u][0]}</span></div>`).join('') : ''}
        ${step >= 2 && loot.bonusCase ? `<div class="cnt-loot-row pop"><span>Бонусный кейс</span><b class="mono" style="color:var(--acc)">+1 ${loot.bonusCase.n}</b></div>` : ''}
      </div>

      ${step >= 4
        ? `<div class="m mono" style="text-align:center">Оценка груза: <b style="color:#fff">${ND.fmt$(totalVal, totalVal >= 1e6)}</b> (${profit >= 0 ? `<span style="color:#6ee0a0">+${ND.fmt$(profit, Math.abs(profit) >= 1e6)}</span>` : `<span style="color:#e05252">-${ND.fmt$(-profit, Math.abs(profit) >= 1e6)}</span>`})</div>
           <div class="grid2">
             <button class="b" data-cnt="close">ЗАКРЫТЬ</button>
             ${!isDup ? `<button class="b go" data-cnt="gar" data-ci="${loot.carIdx}">В ГАРАЖ ▸</button>` : `<button class="b on" data-cnt="auc" data-id="${tier.id}">ЕЩЁ ЛОТ</button>`}
           </div>`
        : `<button class="b" data-cnt="skip">ПРОПУСТИТЬ АНИМАЦИЮ</button>`}
    </div>`;
  }

  function closeModal() {
    clearTimers();
    auc = null; rev = null;
    const el = window.ND?.$('#dlg');
    if (el) el.classList.add('hidden');
    window.ND?.ui?.();
  }

  function handleClick(btn) {
    const k = btn.dataset.cnt;
    if (k === 'auc') startAuction(btn.dataset.id);
    else if (k === 'bid1') placeMyBid(1);
    else if (k === 'bid2') placeMyBid(2);
    else if (k === 'pass' || k === 'close') closeModal();
    else if (k === 'skip' && rev) { clearTimers(); rev.step = 4; renderRevealModal(); }
    else if (k === 'gar') {
      const ci = +btn.dataset.ci;
      if (window.ND?.S && window.ND.S.o[ci]) { window.ND.S.cur = ci; window.ND.save(); }
      closeModal();
      window.ND?.enterGarage?.();
    }
  }

  window.NDContainers = { TIERS, renderTabHtml, startAuction, handleClick, closeModal };
})();
