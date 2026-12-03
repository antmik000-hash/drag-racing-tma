(() => {
  'use strict';

  // ===== СОСТОЯНИЕ БЛОКА 3 (ДРАГ, ОВЕРБУСТ, ТЕЛЕМЕТРИЯ, ГОРОД) =====
  const EXP_RT = {
    // Овербуст
    obHeld: false,
    obHeat: 0,
    obBlown: false,
    obUsedTime: 0,
    obWarnT: 0,

    // Точная телеметрия текущего заезда
    raceRef: null,
    tele: null,
    lastGear: 1,
    goStartClock: 0,

    // Город: погода, стелс и активные спецоперации
    weatherIdx: 0,
    weatherNextAt: 0,
    stealthOff: false,
    duelCooldown: 0,
    cityOp: null,       // { type: 'heist'|'vip'|'convoy'|'purge', ... }
    fxCv: null,
    fxCtx: null,
    rainDrops: []
  };

  function getExp() { return window.NDData?.EXP || {}; }
  function getDist(dk) { return window.NDData?.DIST?.[dk] || window.NDData?.DIST?.[0] || { n: 'Центр', surface: 'асфальт' }; }
  function isPurgeNow() {
    const cfg = getExp().PURGE_CFG || { everyHours: 4, durationMin: 20 };
    const d = new Date();
    return (d.getHours() % cfg.everyHours === 0) && d.getMinutes() < cfg.durationMin;
  }

  // ===== МЕТА-БОНУС КПП И ПОДВЕСКИ ПОД ПОКРЫТИЕ (МЕХАНИКА №18) =====
  function evalSurfaceMeta(dk, carIdx) {
    const ND = window.ND;
    if (!ND) return { match: false, mult: 1, surface: 'асфальт', hint: '' };
    const d = getDist(dk);
    const surf = (d.surface || 'асфальт').toLowerCase();
    const metaMap = getExp().SURFACE_META || {};
    const cfg = metaMap[surf] || metaMap['асфальт'] || { idealStiff: [5, 9], idealFd: [3.5, 4.1], bonus: 1.05, hint: '' };
    const q = ND.st(carIdx);
    const stiffOk = q.suspStiff >= cfg.idealStiff[0] && q.suspStiff <= cfg.idealStiff[1];
    const fdOk = q.fd >= cfg.idealFd[0] && q.fd <= cfg.idealFd[1];
    const score = (stiffOk ? 1 : 0) + (fdOk ? 1 : 0);
    const mult = score === 2 ? cfg.bonus : (score === 1 ? 1 + (cfg.bonus - 1) * 0.45 : 1);
    return { match: score === 2, partial: score === 1, mult, surface: surf, hint: cfg.hint, stiffOk, fdOk };
  }

  // ===== ИНИЦИАЛИЗАЦИЯ ТЕЛЕМЕТРИИ ДЛЯ НОВОГО ЗАЕЗДА =====
  function resetRaceTracking(R) {
    const ND = window.ND;
    EXP_RT.raceRef = R;
    EXP_RT.obHeld = false;
    EXP_RT.obHeat = 0;
    EXP_RT.obBlown = false;
    EXP_RT.obUsedTime = 0;
    EXP_RT.obWarnT = 0;
    EXP_RT.lastGear = R.me?.gear || 1;
    EXP_RT.goStartClock = 0;

    const meta = evalSurfaceMeta(R.dk, ND.S.cur);
    EXP_RT.tele = {
      reactTime: null,
      launchRpmRatio: 0,
      t60ft: 0,
      t100: 0,
      t200: 0,
      trapKmh: 0,
      peakKmh: 0,
      slipSec: 0,
      bumpLoss: 0,
      shifts: [],          // { from, to, ratio, quality, lossMs }
      meta,
      obGainSec: 0,
      obBlown: false
    };
  }

  // ===== ШАГ ФИЗИКИ ДРАГА: ФИКС СТАТЫ + ОВЕРБУСТ + PHANTOM VIII + МЕТА =====
  function stepDragSystems(dt) {
    const ND = window.ND;
    if (!ND) return;
    const R = ND.RT?.R;
    if (ND.RT?.mode !== 'race' || !R) {
      EXP_RT.obHeld = false;
      EXP_RT.raceRef = null;
      return;
    }

    if (EXP_RT.raceRef !== R) resetRaceTracking(R);
    const tele = EXP_RT.tele;
    const me = R.me;
    const ai = R.ai;
    const car = window.NDData?.CARS?.[ND.S.cur];
    const obCfg = getExp().OVERBOOST_CFG || {
      powerMul: 1.24, heatRate: 0.48, coolRate: 0.34,
      dangerThreshold: 0.80, blowThreshold: 1.00, blowSpeedCut: 0.62, blowTurboDmg: 45
    };

    // 1. Старт и время реакции
    if (R.ph === 'stage') {
      EXP_RT.obHeat = Math.max(0, EXP_RT.obHeat - dt * 0.6);
      EXP_RT.lastGear = me.gear;
    }

    if (R.ph === 'go') {
      if (tele.reactTime === null && me.gas) {
        tele.reactTime = Math.max(0.01, R.clock);
        tele.launchRpmRatio = (me.launch || me.rpm) / Math.max(1, me.max);
      }

      // 2. Учёт мета-настройки КПП/подвески под покрытие
      if (me.gas && me.gear >= 1 && !me.lock && me.z <= 0.03) {
        if (tele.meta.mult > 1) {
          me.v += (tele.meta.mult - 1) * 14.5 * dt;
        }
        // 3. Абсолютная максималка Rolls-Royce Phantom VIII ($5B)
        if (car?.isSpeedKing && me.v > 42) {
          const kingBoost = (car.topSpeedMul || 1.34) - 1;
          me.v += kingBoost * 24 * dt;
        }
        // 4. Модификатор чипа на доверии / диверсии (из профиля машины)
        const q = ND.st(ND.S.cur);
        if (q.chipped === 1) me.v += 1.45 * dt;
        else if (q.chipped === -1) me.v = Math.max(0, me.v - 2.6 * dt);
      }

      // 5. Динамический Овербуст (Механика №14)
      if (EXP_RT.obHeld && !EXP_RT.obBlown && me.gas && me.gear >= 1) {
        EXP_RT.obUsedTime += dt;
        EXP_RT.obHeat = Math.min(1.05, EXP_RT.obHeat + obCfg.heatRate * dt);
        const boostAdd = ((obCfg.powerMul - 1) * (me.hp / Math.max(700, me.w)) * 18.5) * dt;
        me.v += Math.min(16 * dt, boostAdd);
        tele.obGainSec += dt * 0.08;

        // Пламя из выхлопа при овербусте
        if (Math.random() < 0.85) {
          ND.addPart(me.x - (car?.len || 4.4) * 0.96, -3, -38, (Math.random() - 0.5) * 18, 0.18,
            EXP_RT.obHeat >= obCfg.dangerThreshold ? '#ff3b3b' : '#4cc3ff', 5.2, 'dot', 0);
        }

        // Предупреждение в красной зоне
        if (EXP_RT.obHeat >= obCfg.dangerThreshold) {
          EXP_RT.obWarnT -= dt;
          if (EXP_RT.obWarnT <= 0) {
            EXP_RT.obWarnT = 0.16;
            window.NDAudio?.beep?.(980, 0.05, 'sawtooth', 0.06);
          }
        }

        // ВЗРЫВ ТУРБИНЫ / МОТОРА ПРИ ПЕРЕДУВЕ
        if (EXP_RT.obHeat >= obCfg.blowThreshold) {
          EXP_RT.obBlown = true;
          EXP_RT.obHeld = false;
          tele.obBlown = true;
          me.v *= obCfg.blowSpeedCut;
          me.nit = false;
          me.pv += 0.28;
          const q = ND.st(ND.S.cur);
          q.turboHp = Math.max(0, +((q.turboHp ?? 100) - obCfg.blowTurboDmg).toFixed(1));
          ND.save();
          window.NDAudio?.blowout?.();
          window.NDAudio?.beep?.(140, 0.4, 'sawtooth', 0.12);
          for (let k = 0; k < 24; k++) {
            ND.addPart(me.x, -4, -10 - Math.random() * 25, (Math.random() - 0.5) * 28,
              0.7 + Math.random() * 0.5, k % 3 === 0 ? '#ff6a2b' : '#4a5263', 7 + Math.random() * 6, 'dot', 6);
          }
          ND.say('ПЕРЕДУВ! ВЗРЫВ ТУРБИНЫ (-' + obCfg.blowTurboDmg + '%)', 2.4);
        }
      } else {
        EXP_RT.obHeat = Math.max(0, EXP_RT.obHeat - obCfg.coolRate * dt);
      }

      // 6. Фиксация переключений передач для телеметрии
      if (me.gear !== EXP_RT.lastGear) {
        if (me.gear > EXP_RT.lastGear && EXP_RT.lastGear >= 1) {
          const ratio = Math.min(1.05, me.rpm / Math.max(1, me.max));
          const tCfg = getExp().TELEMETRY_CFG || { idealShiftLow: 0.84, idealShiftHigh: 0.97 };
          let quality = 'ИДЕАЛ', lossMs = 0;
          if (ratio < tCfg.idealShiftLow) {
            quality = 'РАНО';
            lossMs = Math.round((tCfg.idealShiftLow - ratio) * 420);
          } else if (ratio > tCfg.idealShiftHigh) {
            quality = 'ПЕРЕКРУТ';
            lossMs = Math.round((ratio - tCfg.idealShiftHigh) * 580 + 45);
          }
          tele.shifts.push({ from: EXP_RT.lastGear, to: me.gear, ratio, quality, lossMs });
        }
        EXP_RT.lastGear = me.gear;
      }

      // 7. Точная статистика скорости, 60ft, 0-100, 0-200, букса и финиша
      const kmh = Math.max(0, me.v * 3.6);
      if (kmh > tele.peakKmh) tele.peakKmh = kmh;
      if (!tele.t60ft && me.x >= 18.288) tele.t60ft = R.clock;
      if (!tele.t100 && kmh >= 100) { tele.t100 = R.clock; R.t100 = R.clock; }
      if (!tele.t200 && kmh >= 200) tele.t200 = R.clock;
      if (me.slipLevel > 0.22) tele.slipSec += dt;
      if (me.bumpSlip > 0.05) tele.bumpLoss += dt;
      if (me.x >= R.D && !tele.trapKmh) {
        tele.trapKmh = Math.round(kmh);
        R.trap = tele.trapKmh;
      }
    }

    // 8. Исправление итоговой статистики в RT.res (чтобы не было нулей и сбитых цифр)
    if (R.ph === 'finish' && ND.RT.res) {
      const res = ND.RT.res;
      if (!res.t100 && tele.t100) res.t100 = tele.t100;
      const realTrap = tele.trapKmh || Math.round(tele.peakKmh);
      if (realTrap > (res.trap || 0)) res.trap = realTrap;
      res._tele = tele;
    }

    // 9. Обновление живой плашки статистики и датчика Овербуста
    updateLiveDragHud(R, tele);
  }

  function updateLiveDragHud(R, tele) {
    const hud = document.getElementById('expRaceHud');
    if (!hud || R.ph === 'finish') return;
    const kmh = Math.round(Math.max(0, (R.me?.v || 0) * 3.6));
    const remM = Math.max(0, Math.round(R.D - (R.me?.x || 0)));
    const gapM = R.ta ? 0 : ((R.me?.x || 0) - (R.ai?.x || 0));
    const gapStr = R.ta ? `ЦЕЛЬ ${R.D}м` : `${gapM >= 0 ? '+' : ''}${gapM.toFixed(1)}м`;
    const t100Str = tele.t100 ? tele.t100.toFixed(2) + 'с' : '—';
    const heatPct = Math.round(Math.min(100, EXP_RT.obHeat * 100));
    const barCol = EXP_RT.obBlown ? '#666' : (heatPct >= 80 ? '#e03e4a' : (heatPct >= 45 ? '#ebb434' : '#4aa3f0'));

    hud.innerHTML = `
      <div class="exp-stat-strip">
        <span><b>${kmh}</b> км/ч</span>
        <span>0-100: <b>${t100Str}</b></span>
        <span>ОСТ: <b>${remM}м</b></span>
        <span style="color:${gapM >= 0 ? '#6ee0a0' : '#ff6b78'}">${gapStr}</span>
        <span>${tele.meta.match ? '<b style="color:#6ee0a0">МЕТА ✓</b>' : (tele.meta.partial ? 'МЕТА ~' : 'СТОК')}</span>
      </div>
      <div class="exp-ob-row">
        <span class="mono" style="font-size:9px;color:${EXP_RT.obBlown ? '#e05252' : '#cfd6e4'}">${EXP_RT.obBlown ? 'ТУРБИНА ПРОБИТА' : 'ОВЕРБУСТ ' + heatPct + '%'}</span>
        <div class="exp-ob-track"><div style="width:${heatPct}%;background:${barCol}"></div></div>
      </div>`;

    const obBtn = document.getElementById('btnOverboost');
    if (obBtn) {
      obBtn.disabled = EXP_RT.obBlown || R.ph !== 'go';
      obBtn.classList.toggle('danger', !EXP_RT.obBlown && heatPct >= 80);
      obBtn.classList.toggle('pressed', EXP_RT.obHeld && !EXP_RT.obBlown);
    }
  }

  // ===== РЕНДЕР КНОПКИ ОВЕРБУСТА И ТЕЛЕМЕТРИИ ПОСЛЕ ФИНИША =====
  function decorateRacePanel() {
    const ND = window.ND;
    if (!ND || ND.RT?.mode !== 'race') return;
    const rp = document.getElementById('racePanel');
    if (!rp) return;

    // 1. Во время заезда — вставляем живую полосу статы + кнопку Овербуста
    if (!ND.RT.res) {
      const bar = rp.querySelector('.race-bar');
      if (bar && !document.getElementById('expRaceHud')) {
        const hud = document.createElement('div');
        hud.id = 'expRaceHud';
        hud.className = 'exp-race-hud';
        bar.insertBefore(hud, bar.firstChild);
      }
      const mid = rp.querySelector('.ctl3 .mid');
      if (mid && !document.getElementById('btnOverboost')) {
        const btn = document.createElement('button');
        btn.id = 'btnOverboost';
        btn.className = 'b exp-ob-btn';
        btn.textContent = 'BOOST';
        btn.addEventListener('pointerdown', e => {
          e.preventDefault();
          try { btn.setPointerCapture(e.pointerId); } catch {}
          if (!EXP_RT.obBlown && ND.RT?.R?.ph === 'go') {
            EXP_RT.obHeld = true;
            window.NDAudio?.init?.();
            window.NDAudio?.beep?.(640, 0.04, 'triangle', 0.05);
          }
        });
        const rel = () => { EXP_RT.obHeld = false; };
        ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => btn.addEventListener(ev, rel));
        mid.appendChild(btn);
      }
      return;
    }

    // 2. После финиша — вставляем подробный разбор телеметрии (Механика №8)
    const card = rp.querySelector('.card');
    const tele = EXP_RT.tele;
    if (!card || !tele || document.getElementById('expTeleBox')) return;

    const totalShiftLoss = tele.shifts.reduce((a, s) => a + s.lossMs, 0);
    const slipLossMs = Math.round(tele.slipSec * 260);
    const rtStr = tele.reactTime != null ? tele.reactTime.toFixed(3) + 'с' : '—';
    const t60Str = tele.t60ft ? tele.t60ft.toFixed(2) + 'с' : '—';
    const t200Str = tele.t200 ? tele.t200.toFixed(2) + 'с' : '—';

    let advice = 'Отличный чистый проезд — настройки хорошо попадают в трассу.';
    if (tele.obBlown) advice = 'Передержал Овербуст за 100% — отпускай на 85–90%, чтобы не взрывать турбину.';
    else if (slipLossMs > 280) advice = `Потеря ~${(slipLossMs / 1000).toFixed(2)}с на буксе. ${tele.meta.hint || 'Сделай длиннее 1-ю передачу и проверь шины.'}`;
    else if (totalShiftLoss > 160) advice = `Потеря ~${(totalShiftLoss / 1000).toFixed(2)}с на переключениях. Переключайся строго на 85–96% оборотов.`;
    else if (!tele.meta.match && tele.meta.hint) advice = `Под покрытие «${tele.meta.surface}»: ${tele.meta.hint}.`;

    const shiftChips = tele.shifts.slice(0, 7).map(s => {
      const cls = s.quality === 'ИДЕАЛ' ? 'ok' : (s.quality === 'РАНО' ? 'early' : 'late');
      return `<span class="tele-chip ${cls}">${s.from}→${s.to} ${s.quality}${s.lossMs ? ' -' + (s.lossMs / 1000).toFixed(2) + 'с' : ''}</span>`;
    }).join('');

    const box = document.createElement('div');
    box.id = 'expTeleBox';
    box.className = 'exp-tele-box';
    box.innerHTML = `
      <div class="row" style="margin-bottom:4px">
        <b style="font-size:10.5px;color:#e8ecf4">ТЕЛЕМЕТРИЯ ЗАЕЗДА</b>
        <span class="badge mono">${tele.meta.match ? 'МЕТА +БОНУС' : tele.meta.surface.toUpperCase()}</span>
      </div>
      <div class="exp-tele-grid mono">
        <div><span>РЕАКЦИЯ</span><b>${rtStr}</b></div>
        <div><span>60FT (18м)</span><b>${t60Str}</b></div>
        <div><span>0–200 КМ/Ч</span><b>${t200Str}</b></div>
        <div><span>БУКС</span><b style="color:${slipLossMs > 220 ? '#ff6b78' : '#6ee0a0'}">${tele.slipSec.toFixed(2)}с</b></div>
      </div>
      ${shiftChips ? `<div class="exp-shift-strip">${shiftChips}</div>` : ''}
      <div class="exp-tele-tip">${advice}</div>`;

    const btns = card.querySelector('.grid2, .b.go');
    if (btns) card.insertBefore(box, btns);
    else card.appendChild(box);
  }

  // ===== АПГРЕЙД ГОРОДА: ПОГОДА, СТЕЛС, ДУЭЛЬ НА СВЕТОФОРЕ, УГОН, VIP-ЭСКОРТ, КАРАВАН, СУДНАЯ НОЧЬ =====
  function ensureCityFxCanvas() {
    if (EXP_RT.fxCv && document.body.contains(EXP_RT.fxCv)) return EXP_RT.fxCv;
    const c = document.createElement('canvas');
    c.id = 'expCityFx';
    c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:12;display:none';
    document.body.appendChild(c);
    EXP_RT.fxCv = c;
    EXP_RT.fxCtx = c.getContext('2d');
    EXP_RT.rainDrops = Array.from({ length: 65 }, () => ({
      x: Math.random(), y: Math.random(), l: 10 + Math.random() * 14, sp: 0.7 + Math.random() * 0.6
    }));
    return c;
  }

  function ensureCityActionBar() {
    let bar = document.getElementById('expCityBar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'expCityBar';
      bar.className = 'exp-city-bar hidden';
      document.body.appendChild(bar);
      bar.addEventListener('click', e => {
        const b = e.target.closest('[data-ca]');
        if (!b || b.disabled) return;
        handleCityAction(b.dataset.ca);
      });
    }
    return bar;
  }

  function handleCityAction(code) {
    const ND = window.ND;
    if (!ND || ND.RT?.mode !== 'city') return;
    window.NDAudio?.init?.();

    if (code === 'stealth') {
      EXP_RT.stealthOff = !EXP_RT.stealthOff;
      window.NDAudio?.beep?.(EXP_RT.stealthOff ? 220 : 520, 0.08);
      ND.say(EXP_RT.stealthOff ? 'МОТОР ЗАГЛУШЕН · РОЗЫСК ОСТЫВАЕТ ×3' : 'МОТОР ЗАПУЩЕН', 1.4);
      renderCityBar();
    } else if (code === 'duel') {
      if (EXP_RT.duelCooldown > 0) { ND.say(`ПОДОЖДИ ${Math.ceil(EXP_RT.duelCooldown)}С`, 1.0); return; }
      const dCfg = getExp().STREET_DUEL_CFG || { dist: 280, minBet: 2500 };
      const bet = Math.max(dCfg.minBet, Math.min(75000, Math.round(ND.streetBasePrize(ND.RT.cityLoc || 0) * 0.9)));
      const s = ND.stats(ND.S.cur);
      const cars = window.NDData?.CARS || [];
      let bestCi = 0, bestDiff = 1e9;
      cars.forEach((c, idx) => {
        const pi = (c.hp / Math.max(600, c.w)) * 1000;
        const diff = Math.abs(pi - s.pi * 0.96);
        if (diff < bestDiff) { bestDiff = diff; bestCi = idx; }
      });
      EXP_RT.duelCooldown = dCfg.cooldownSec || 25;
      ND.say('ДАЛЬНИЙ СВЕТ! ДУЭЛЬ НА СВЕТОФОРЕ 280м!', 1.5);
      ND.startRace(null, {
        name: 'Спринт со светофора',
        car: bestCi,
        hp: Math.max(70, Math.round((s.pi * (0.92 + Math.random() * 0.12) * (cars[bestCi]?.w || 1200)) / 1000)),
        prize: bet, dist: dCfg.dist, wet: EXP_RT.weatherIdx === 1 ? 1 : 0, dk: ND.RT.cityLoc || 0
      });
    } else if (code === 'heist') {
      startCityOperation('heist');
    } else if (code === 'vip') {
      startCityOperation('vip');
    } else if (code === 'convoy') {
      startCityOperation('convoy');
    } else if (code === 'purge') {
      startCityOperation('purge');
    } else if (code === 'cancelop') {
      EXP_RT.cityOp = null;
      ND.say('СПЕЦОПЕРАЦИЯ ОТМЕНЕНА', 1.1);
      renderCityBar();
    }
  }

  function startCityOperation(type) {
    const ND = window.ND;
    const exp = getExp();
    if (!ND) return;
    if (ND.RT.mode !== 'city') window.NDR?.enterCity?.(ND.RT.cityLoc || 0);

    if (type === 'heist') {
      const list = exp.HEIST_TARGETS || [];
      const t = list[Math.floor(Math.random() * list.length)] || { name: 'Заказной Nissan GT-R', time: 75, jammerPulse: 15, pay: 95000 };
      EXP_RT.cityOp = {
        type: 'heist', title: `УГОН: ${t.name}`, timeLeft: t.time, maxTime: t.time,
        jammerT: t.jammerPulse, jammerPeriod: t.jammerPulse, distLeft: 1450, pay: t.pay, flashed: false
      };
      ND.say(`УГОН НАЧАТ! ДОВЕЗИ ЗА ${t.time}С, ГЛУШИЛКА СБОИТ КАЖДЫЕ ${t.jammerPulse}С`, 2.4);
    } else if (type === 'vip') {
      const list = exp.VIP_ESCORTS || [];
      const v = list[Math.floor(Math.random() * list.length)] || { title: 'Свидетель из Центра', armor: 100, pay: 58000, ambushes: 2 };
      EXP_RT.cityOp = {
        type: 'vip', title: `VIP: ${v.title}`, armor: v.armor, maxArmor: v.armor,
        distLeft: 1650, maxDist: 1650, pay: v.pay, nextAmbush: 0.72, ambushesLeft: v.ambushes
      };
      ND.say('VIP-ЭСКОРТ: БЕРЕГИ БРОНЮ ОТ ЗАСАД ДЛЯ ×3 ВЫПЛАТЫ!', 2.2);
    } else if (type === 'convoy') {
      const cfg = exp.CONVOY_CFG || { truckHp: 100, cashLoot: 140000, caseId: 2 };
      EXP_RT.cityOp = {
        type: 'convoy', title: 'КАРАВАН СИНДИКАТА', truckHp: cfg.truckHp, maxHp: cfg.truckHp,
        timeLeft: 95, pay: cfg.cashLoot, caseId: cfg.caseId, hitCD: 0
      };
      ND.say('РЕЙД НА КАРАВАН! РАЗГОНЯЙСЯ 90+ КМ/Ч ДЛЯ ПЕРЕХВАТА БРОНЕВИКА', 2.4);
    } else if (type === 'purge') {
      EXP_RT.cityOp = {
        type: 'purge', title: 'СУДНАЯ НОЧЬ (СБОР ЯЩИКОВ)', boxes: 0, targetBoxes: 5,
        distToNext: 380, timeLeft: 120, payPerBox: 22000
      };
      ND.say('СУДНАЯ НОЧЬ: КОПОВ НЕТ! СОБЕРИ 5 КОНТРАБАНДНЫХ ЯЩИКОВ', 2.4);
    }
    renderCityBar();
  }

  function renderCityBar() {
    const ND = window.ND;
    const bar = ensureCityActionBar();
    if (!ND || ND.RT?.mode !== 'city') {
      bar.classList.add('hidden');
      return;
    }
    bar.classList.remove('hidden');
    const wList = getExp().WEATHER_TRAPS || [{ name: 'Ясно', bonusMul: 1 }];
    const wObj = wList[EXP_RT.weatherIdx % wList.length] || wList[0];
    const purgeActive = isPurgeNow();
    const op = EXP_RT.cityOp;

    let opHtml = '';
    if (op) {
      let info = '';
      if (op.type === 'heist') info = `${Math.ceil(op.distLeft)}м · ${Math.ceil(op.timeLeft)}с · Глушилка ${Math.ceil(op.jammerT)}с`;
      else if (op.type === 'vip') info = `${Math.ceil(op.distLeft)}м · Броня ${Math.round(op.armor)}% · ×${(1 + (op.armor / op.maxArmor) * 2).toFixed(1)}`;
      else if (op.type === 'convoy') info = `Броня конвоя ${Math.round(op.truckHp)}% · ${Math.ceil(op.timeLeft)}с`;
      else if (op.type === 'purge') info = `Ящики ${op.boxes}/${op.targetBoxes} · До след. ${Math.ceil(op.distToNext)}м`;
      opHtml = `<div class="exp-op-pill">
        <div><b>${op.title}</b><span class="mono">${info}</span></div>
        <button class="b crim" style="padding:3px 7px;font-size:9px" data-ca="cancelop">✕</button>
      </div>`;
    } else {
      opHtml = `<div class="exp-op-row">
        <button class="b" data-ca="heist">УГОН</button>
        <button class="b" data-ca="vip">VIP-ЭСКОРТ</button>
        <button class="b" data-ca="convoy">КАРАВАН</button>
        ${purgeActive ? '<button class="b crim" data-ca="purge">СУДНАЯ НОЧЬ</button>' : ''}
      </div>`;
    }

    bar.innerHTML = `
      <div class="exp-city-top">
        <span class="exp-w-badge">${wObj.name}${wObj.bonusMul > 1 ? ' ×' + wObj.bonusMul.toFixed(2) : ''}</span>
        <button class="b ${EXP_RT.stealthOff ? 'on' : ''}" style="padding:4px 8px;font-size:9.5px" data-ca="stealth">${EXP_RT.stealthOff ? 'МОТОР OFF (СТЕЛС)' : 'ЗАГЛУШИТЬ'}</button>
        <button class="b crim" style="padding:4px 8px;font-size:9.5px" data-ca="duel">${EXP_RT.duelCooldown > 0 ? 'ДУЭЛЬ ' + Math.ceil(EXP_RT.duelCooldown) + 'с' : 'СВЕТОФОР 280м'}</button>
      </div>
      ${opHtml}`;
  }

  let lastCityBarTick = 0;
  function stepCitySystems(dt, now) {
    const ND = window.ND;
    const fx = ensureCityFxCanvas();
    if (!ND || ND.RT?.mode !== 'city') {
      fx.style.display = 'none';
      EXP_RT.stealthOff = false;
      document.getElementById('expCityBar')?.classList.add('hidden');
      return;
    }

    fx.style.display = 'block';
    const C = ND.RT.C;
    if (EXP_RT.duelCooldown > 0) EXP_RT.duelCooldown = Math.max(0, EXP_RT.duelCooldown - dt);

    // 1. Погода в реальном времени (смена раз в 3 минуты)
    const wList = getExp().WEATHER_TRAPS || [{ id: 'w_clear', name: 'Ясно', gripMul: 1, bonusMul: 1 }];
    if (now > EXP_RT.weatherNextAt) {
      EXP_RT.weatherNextAt = now + 180000;
      EXP_RT.weatherIdx = Math.floor(Date.now() / 180000) % wList.length;
    }
    const wObj = wList[EXP_RT.weatherIdx % wList.length] || wList[0];

    // 2. Скрытность и остывание розыска (Механика №3)
    if (C) {
      if (EXP_RT.stealthOff) {
        C.gasB = false;
        C.nit = false;
        if (typeof C.v === 'number') C.v *= Math.exp(-3.5 * dt);
        if (typeof C.vx === 'number') { C.vx *= Math.exp(-3.5 * dt); C.vy *= Math.exp(-3.5 * dt); }
      }
      // Влияние скользкой погоды (дождь/гололёд) на скорость/занос
      if (wObj.gripMul < 0.9 && typeof C.vx === 'number' && Math.hypot(C.vx, C.vy) > 6) {
        C.drf = C.drf || (wObj.id === 'w_ice' && Math.abs(C.angV || 0) > 0.6);
      }
    }

    // Ускоряем спад розыска в стелсе или убираем полицию во время «Судной ночи»
    const copObj = ND.RT.COP;
    if (isPurgeNow() && copObj) {
      if (typeof copObj.stars === 'number') copObj.stars = 0;
      if (typeof copObj.heat === 'number') copObj.heat = 0;
    } else if (EXP_RT.stealthOff && copObj) {
      const sCfg = getExp().STEALTH_CFG || { engineOffCoolMul: 2.6 };
      if (typeof copObj.cool === 'number') copObj.cool += dt * (sCfg.engineOffCoolMul - 1);
      if (typeof copObj.heat === 'number' && copObj.heat > 0) copObj.heat = Math.max(0, copObj.heat - dt * 6.5);
    }

    // 3. Прогресс активной спецоперации в городе (Угон / VIP / Караван / Судная ночь)
    const op = EXP_RT.cityOp;
    if (op && C) {
      const spdPx = typeof C.v === 'number' ? Math.abs(C.v) : Math.hypot(C.vx || 0, C.vy || 0);
      const kmh = spdPx > 45 ? spdPx * 0.45 : spdPx * 3.6;
      const travelM = Math.max(0, (kmh / 3.6) * dt);

      if (op.type === 'heist') {
        op.timeLeft -= dt;
        op.jammerT -= dt;
        op.distLeft = Math.max(0, op.distLeft - travelM);
        if (op.jammerT <= 0) {
          op.jammerT = op.jammerPeriod;
          window.NDAudio?.beep?.(880, 0.14, 'sawtooth', 0.07);
          ND.say('СБОЙ ГЛУШИЛКИ! МАЯЧОК ЗАСВЕТИЛСЯ КОПАМ!', 1.8);
          if (copObj && typeof copObj.stars === 'number') copObj.stars = Math.min(5, Math.max(2, copObj.stars + 1));
        }
        if (op.distLeft <= 0) {
          const reward = Math.round(op.pay * (wObj.bonusMul || 1) * ND.clanCashMult());
          ND.S.cash += reward; ND.S.rep += 32; ND.S.jobs = (ND.S.jobs || 0) + 1; ND.save();
          window.NDAudio?.beep?.(940, 0.22, 'triangle', 0.09);
          ND.say(`УГОН ЗАВЕРШЁН! +${ND.fmt$(reward, true)} И +★32 РЕП`, 2.6);
          EXP_RT.cityOp = null;
        } else if (op.timeLeft <= 0) {
          ND.say('ТАЙМЕР ГЛУШИЛКИ ИСТЁК — УГОН ПРОВАЛЕН!', 2.2);
          EXP_RT.cityOp = null;
        }
      } else if (op.type === 'vip') {
        op.distLeft = Math.max(0, op.distLeft - travelM);
        const prog = 1 - op.distLeft / op.maxDist;
        if (op.ambushesLeft > 0 && prog >= (1 - op.nextAmbush)) {
          op.ambushesLeft--;
          op.nextAmbush -= 0.26;
          const dmg = kmh > 105 ? 8 : 22;
          op.armor = Math.max(0, op.armor - dmg);
          window.NDAudio?.bumpThump?.(0.9);
          ND.say(kmh > 105 ? `ПРОРВАЛ ЗАСАДУ НА СКОРОСТИ (-${dmg}% брони)` : `ПОПАЛ В КОРОБОЧКУ ЗАСАДЫ! (-${dmg}% брони)`, 1.9);
        }
        if (op.armor <= 0) {
          ND.say('VIP-АВТО УНИЧТОЖЕНО В ЗАСАДЕ!', 2.2);
          EXP_RT.cityOp = null;
        } else if (op.distLeft <= 0) {
          const mul = 1 + (op.armor / op.maxArmor) * 2;
          const reward = Math.round(op.pay * mul * (wObj.bonusMul || 1));
          ND.S.cash += reward; ND.S.rep += 28; ND.S.jobs = (ND.S.jobs || 0) + 1; ND.save();
          window.NDAudio?.beep?.(920, 0.22, 'triangle', 0.09);
          ND.say(`VIP ДОСТАВЛЕН (×${mul.toFixed(1)})! +${ND.fmt$(reward, true)}`, 2.6);
          EXP_RT.cityOp = null;
        }
      } else if (op.type === 'convoy') {
        op.timeLeft -= dt;
        op.hitCD = Math.max(0, op.hitCD - dt);
        if (kmh >= 85 && op.hitCD <= 0) {
          op.hitCD = 1.6;
          const hit = 14 + Math.random() * 10;
          op.truckHp = Math.max(0, op.truckHp - hit);
          window.NDAudio?.bumpThump?.(0.8);
          ND.say(`ТАРАН БРОНЕВИКА! ОСТАЛОСЬ ${Math.round(op.truckHp)}%`, 1.1);
        }
        if (op.truckHp <= 0) {
          const reward = Math.round(op.pay * (wObj.bonusMul || 1));
          ND.S.cash += reward; ND.S.rep += 45;
          if (ND.S.cases) ND.S.cases[op.caseId] = (ND.S.cases[op.caseId] || 0) + 1;
          ND.save();
          window.NDAudio?.beep?.(980, 0.25, 'triangle', 0.1);
          ND.say(`КАРАВАН ВСКРЫТ! +${ND.fmt$(reward, true)} И ПРО-КЕЙС!`, 2.8);
          EXP_RT.cityOp = null;
        } else if (op.timeLeft <= 0) {
          ND.say('КАРАВАН УШЁЛ В ПОРТ!', 2.0);
          EXP_RT.cityOp = null;
        }
      } else if (op.type === 'purge') {
        op.timeLeft -= dt;
        op.distToNext -= travelM;
        if (op.distToNext <= 0) {
          op.boxes++;
          op.distToNext = 360 + Math.random() * 180;
          ND.S.cash += op.payPerBox; ND.save();
          window.NDAudio?.beep?.(860, 0.14, 'triangle', 0.08);
          ND.say(`ЯЩИК #${op.boxes}/${op.targetBoxes} СОБРАН! +${ND.fmt$(op.payPerBox)}`, 1.6);
          if (op.boxes >= op.targetBoxes) {
            ND.S.rep += 40; ND.save();
            ND.say('ВСЕ ЯЩИКИ СУДНОЙ НОЧИ В ГАРАЖЕ! +★40 РЕП', 2.6);
            EXP_RT.cityOp = null;
          }
        } else if (op.timeLeft <= 0) {
          EXP_RT.cityOp = null;
        }
      }
    }

    // 4. Визуальный эффект погоды / Судной ночи поверх города
    drawCityWeatherOverlay(fx, EXP_RT.fxCtx, wObj, dt);

    if (now - lastCityBarTick > 350) {
      lastCityBarTick = now;
      renderCityBar();
    }
  }

  function drawCityWeatherOverlay(cv, g, wObj, dt) {
    if (!cv || !g) return;
    const rw = window.innerWidth, rh = window.innerHeight;
    if (cv.width !== rw || cv.height !== rh) { cv.width = rw; cv.height = rh; }
    g.clearRect(0, 0, rw, rh);

    if (wObj.id === 'w_rain') {
      g.strokeStyle = 'rgba(155, 195, 235, 0.28)';
      g.lineWidth = 1.2;
      g.beginPath();
      for (const r of EXP_RT.rainDrops) {
        r.y += dt * r.sp * 1.4;
        r.x -= dt * 0.16;
        if (r.y > 1) { r.y = -0.05; r.x = Math.random(); }
        if (r.x < 0) r.x += 1;
        const px = r.x * rw, py = r.y * rh;
        g.moveTo(px, py);
        g.lineTo(px - 3, py + r.l);
      }
      g.stroke();
    } else if (wObj.id === 'w_fog') {
      const fog = g.createRadialGradient(rw / 2, rh / 2, Math.min(rw, rh) * 0.18, rw / 2, rh / 2, Math.max(rw, rh) * 0.65);
      fog.addColorStop(0, 'rgba(18, 26, 38, 0.04)');
      fog.addColorStop(1, 'rgba(18, 26, 38, 0.56)');
      g.fillStyle = fog;
      g.fillRect(0, 0, rw, rh);
    } else if (wObj.id === 'w_ice') {
      const ice = g.createRadialGradient(rw / 2, rh / 2, Math.min(rw, rh) * 0.3, rw / 2, rh / 2, Math.max(rw, rh) * 0.7);
      ice.addColorStop(0, 'rgba(120, 185, 240, 0)');
      ice.addColorStop(1, 'rgba(120, 185, 240, 0.16)');
      g.fillStyle = ice;
      g.fillRect(0, 0, rw, rh);
    }

    if (EXP_RT.stealthOff) {
      g.fillStyle = 'rgba(5, 8, 14, 0.34)';
      g.fillRect(0, 0, rw, rh);
    } else if (isPurgeNow()) {
      const vg = g.createRadialGradient(rw / 2, rh / 2, Math.min(rw, rh) * 0.32, rw / 2, rh / 2, Math.max(rw, rh) * 0.72);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(155, 20, 32, 0.30)');
      g.fillStyle = vg;
      g.fillRect(0, 0, rw, rh);
    }
  }

  // ===== ГЛАВНЫЙ ЦИКЛ И ХУК В window.ND =====
  let lastT = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    if (document.hidden) { lastT = now; return; }
    const dt = Math.min((now - lastT) / 1000, 0.05);
    lastT = now;
    stepDragSystems(dt);
    stepCitySystems(dt, now);
  }

  function bindKeyboard() {
    addEventListener('keydown', e => {
      if (e.code === 'KeyO' || e.code === 'ShiftRight') {
        if (!EXP_RT.obBlown && window.ND?.RT?.R?.ph === 'go') EXP_RT.obHeld = true;
      }
    });
    addEventListener('keyup', e => {
      if (e.code === 'KeyO' || e.code === 'ShiftRight') EXP_RT.obHeld = false;
    });
    addEventListener('blur', () => { EXP_RT.obHeld = false; });
  }

  function installHook() {
    const ND = window.ND;
    if (!ND) { setTimeout(installHook, 120); return; }
    if (ND._expCoreInstalled) return;
    ND._expCoreInstalled = true;

    const origUi = ND.ui;
    ND.ui = function () {
      const ret = origUi.apply(this, arguments);
      decorateRacePanel();
      renderCityBar();
      return ret;
    };

    window.NDExpCore = {
      state: EXP_RT,
      startCityOperation,
      evalSurfaceMeta,
      isPurgeNow
    };

    bindKeyboard();
    requestAnimationFrame(loop);
  }

  installHook();
})();
