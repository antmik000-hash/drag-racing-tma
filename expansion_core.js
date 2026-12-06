// v35
(() => {
  'use strict';

  const EXP_RT = {
    obHeld: false, obHeat: 0, obBlown: false, obWarnT: 0,
    bogT: 0,
    aiObActive: false, aiObCount: 0, aiObMax: 1, aiObLeft: 0,
    aiTier: 'УЛИЧНЫЙ', aiTierCode: 'street', aiStyle: 'launch',
    aiPace: 1.0, aiReactSec: 0.16, aiErrAt: [], aiErrLeft: 0,
    pendingRival: null, activeRival: null,
    pendingBoss: null, activeBoss: null,
    raceRef: null, tele: null, lastGear: 1,
    // Запись заезда игрока и воспроизведение записи (призрака) владельца территории
    recSamples: [], recNextT: 0, recDone: false, recFinishT: 0,
    pendingGhost: null, activeGhost: null,
    weatherIdx: 0, weatherNextAt: 0, stealthOff: false, duelCooldown: 0,
    fxCv: null, fxCtx: null, rainDrops: []
  };

  function sampleGhostAt(samples, tSec) {
    if (!Array.isArray(samples) || samples.length < 2) return null;
    const t100 = Math.max(0, tSec * 100);
    const last = samples[samples.length - 1];
    if (t100 >= last[0]) {
      const extraSec = (t100 - last[0]) / 100;
      const v = Math.max(0, last[2] / 10);
      return { x: last[1] / 10 + v * extraSec, v, flags: last[3] || 0 };
    }
    let lo = 0, hi = samples.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (samples[mid][0] <= t100) lo = mid; else hi = mid;
    }
    const a = samples[lo], b = samples[hi];
    const span = Math.max(1, b[0] - a[0]);
    const f = Math.max(0, Math.min(1, (t100 - a[0]) / span));
    return {
      x: (a[1] + (b[1] - a[1]) * f) / 10,
      v: (a[2] + (b[2] - a[2]) * f) / 10,
      flags: a[3] || 0
    };
  }

  function getExp() { return window.NDData?.EXP || {}; }
  function getDist(dk) {
    const list = window.NDData?.DIST || [];
    const idx = Math.max(0, Math.min(Math.max(0, list.length - 1), Number(dk) || 0));
    return list[idx] || { n: 'Центр', surface: 'асфальт' };
  }
  function isPurgeNow() {
    const cfg = getExp().PURGE_CFG || { everyHours: 4, durationMin: 20 };
    const d = new Date();
    return (d.getHours() % cfg.everyHours === 0) && d.getMinutes() < cfg.durationMin;
  }

  function injectStyles() {
    if (document.getElementById('ndExpCoreCss')) return;
    const st = document.createElement('style');
    st.id = 'ndExpCoreCss';
    st.textContent = `
      /* Стабилизация кнопок и мультитача ТОЛЬКО на панели педалей (.ctl3), не блокируя скролл карточки финиша! */
      #racePanel .ctl3, #racePanel .ctl3 .mid, #racePanel .ctl3 button{
        touch-action:none!important;user-select:none!important;-webkit-user-select:none!important;-webkit-touch-callout:none!important;box-sizing:border-box;
      }
      #racePanel{
        overflow-y:auto!important;-webkit-overflow-scrolling:touch!important;
      }
      #racePanel .card{
        max-height:calc(100dvh - 108px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px))!important;
        overflow-y:auto!important;-webkit-overflow-scrolling:touch!important;
        touch-action:pan-y!important;padding-bottom:22px!important;
      }
      #racePanel .ctl3 .mid{display:flex!important;flex-direction:column!important;gap:5px!important;justify-content:stretch!important}
      #racePanel .ctl3 .mid button{flex:1 1 0!important;min-height:0!important;margin:0!important}
      .exp-race-hud{display:flex;flex-direction:column;justify-content:center;gap:3px;height:46px;min-height:46px;max-height:46px;overflow:hidden;padding:4px 8px;border-radius:8px;background:#0d1018;border:1px solid #262e42;margin-bottom:4px;contain:layout style}
      .exp-sec-pill{font-family:"JetBrains Mono",monospace;font-size:8.5px;padding:1px 5px;border-radius:4px;background:#192236;color:#93c5fd;border:1px solid rgba(77,163,255,.35);white-space:nowrap}
      .exp-sec-pill.warn{background:#341c24;color:#ff9ba6;border-color:rgba(209,59,76,.5)}
      .exp-sec-pill.good{background:#183425;color:#7ee6ad;border-color:rgba(60,196,124,.5)}
      .exp-stat-strip{display:flex;justify-content:space-between;align-items:center;font-family:"JetBrains Mono",monospace;font-size:10px;color:#aeb7cc}
      .exp-stat-strip b{color:#f0f4fc}
      .exp-ob-row{display:flex;align-items:center;gap:8px}
      .exp-ob-track{flex:1;height:6px;border-radius:4px;overflow:hidden;background:#1a2030;border:1px solid #293247}
      .exp-ob-track>div{height:100%;transition:width .07s linear}
      .exp-ob-btn{background:#2b1820!important;border-color:#9e2634!important;color:#ffd0d5!important;font-size:10px!important;font-weight:800;padding:4px 2px!important}
      .exp-ob-btn.pressed{background:#9e2634!important;color:#fff!important}
      .exp-ob-btn.danger{background:#c92434!important;border-color:#ff7a85!important;box-shadow:0 0 12px rgba(224,62,74,.65)}
      .exp-tele-box{padding:8px;border-radius:8px;background:#0d111a;border:1px solid #273045;display:flex;flex-direction:column;gap:5px}
      .exp-tele-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;text-align:center}
      .exp-tele-grid>div{background:#141926;border-radius:6px;padding:4px 2px;display:flex;flex-direction:column;gap:1px}
      .exp-tele-grid span{font-size:8px;color:#8c96ad}
      .exp-tele-grid b{font-size:10px;color:#fff}
      .exp-shift-strip{display:flex;flex-wrap:wrap;gap:4px}
      .tele-chip{font-family:"JetBrains Mono",monospace;font-size:8.5px;padding:2px 5px;border-radius:4px;background:#1a2132;color:#cfd6e4}
      .tele-chip.ok{border:1px solid #2d8a5b;color:#6ee0a0}
      .tele-chip.early{border:1px solid #a87b2d;color:#ebb434}
      .tele-chip.late{border:1px solid #a8323f;color:#ff7a85}
      .exp-tele-tip{font-size:10px;line-height:1.35;color:#c4cde0;border-top:1px solid #20283a;padding-top:4px}
      .exp-city-side{position:fixed;left:8px;top:276px;z-index:48;display:flex;flex-direction:column;gap:6px;pointer-events:auto}
      .exp-city-side.hidden{display:none!important}
      .exp-city-side button{width:60px;padding:6px 3px;border-radius:10px;background:rgba(14,18,28,.94);border:1px solid #2c354c;color:#dbe2f0;font-family:"JetBrains Mono",monospace;font-size:8.2px;font-weight:700;cursor:pointer;text-align:center;line-height:1.15;pointer-events:auto}
      .exp-city-side button.on{border-color:#d99a38;color:#ebb434;background:rgba(36,26,14,.94)}
      .exp-city-side button.crim{border-color:#9e2634;color:#ffb8bf;background:rgba(38,14,19,.94)}
      .exp-city-side button.ws{border-color:#e11d48;color:#fecdd3;background:rgba(36,12,20,.94)}
      .exp-city-side button.cfg{border-color:#f59e0b;color:#fde68a;background:rgba(28,22,12,.94)}
      .exp-drift-cfg{position:fixed;left:8px;top:178px;z-index:48;padding:6px 9px;border-radius:9px;background:rgba(24,20,12,.94);border:1px solid #f59e0b;color:#fde68a;font-family:"JetBrains Mono",monospace;font-size:9px;font-weight:700;cursor:pointer;pointer-events:auto}
      .exp-drift-cfg.hidden{display:none!important}
      body.exp-hud-editing{touch-action:none!important;overscroll-behavior:none!important;user-select:none!important}
      .exp-hud-ed-bar{position:fixed;left:8px;right:8px;top:52px;z-index:130;padding:8px 10px;border-radius:10px;background:rgba(10,14,22,.97);border:1.5px solid #f59e0b;box-shadow:0 8px 26px rgba(0,0,0,.82);display:flex;flex-direction:column;gap:6px;pointer-events:auto}
      .exp-hud-ed-bar.hidden{display:none!important}
      .exp-hud-ed-row{display:flex;align-items:center;justify-content:space-between;gap:5px;flex-wrap:wrap}
      .exp-hud-ed-bar b{font-size:10px;color:#fde68a;font-family:"JetBrains Mono",monospace}
      .exp-hud-ed-bar .eb{padding:6px 9px;border-radius:6px;border:1px solid #334155;background:#1e293b;color:#f8fafc;font-family:"JetBrains Mono",monospace;font-size:9.5px;font-weight:700;cursor:pointer}
      .exp-hud-ed-bar .eb.ok{background:#15803d;border-color:#22c55e}
      .exp-hud-ed-bar .eb.rst{background:#7f1d1d;border-color:#ef4444}
      .exp-hud-editable{outline:2px dashed #f59e0b!important;outline-offset:2px;box-shadow:0 0 14px rgba(245,158,11,.55)!important;touch-action:none!important;user-select:none!important;pointer-events:auto!important}
      .exp-hud-selected{outline:2.5px solid #38e89b!important;box-shadow:0 0 20px rgba(56,232,155,.8)!important}
      /* Карточка соперника до и после драга (имя, аватар, стиль, реплика) */
      .exp-rival-pre{
        position:fixed;left:10px;right:10px;top:calc(52px + env(safe-area-inset-top, 0px));z-index:95;
        display:flex;align-items:center;gap:9px;padding:7px 10px;border-radius:10px;
        background:rgba(14,18,28,.94);border:1px solid #303a52;pointer-events:none;
        box-shadow:0 8px 22px rgba(0,0,0,.65);
        transition:opacity .35s ease,transform .35s ease
      }
      .exp-rival-pre.fade{opacity:0;transform:translateY(-6px);pointer-events:none}
      .exp-rival-av{
        width:36px;height:36px;border-radius:10px;background:#1c2436;border:1.5px solid #d99a38;
        display:flex;align-items:center;justify-content:center;font:700 13px/1 "JetBrains Mono",monospace;color:#f5d593;flex-shrink:0
      }
      .exp-rival-meta{flex:1;min-width:0}
      .exp-rival-top{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap}
      .exp-rival-top b{font-size:11px;color:#f4f7fc}
      .exp-rival-tag{
        font-family:"JetBrains Mono",monospace;font-size:8.5px;font-weight:800;
        padding:2px 6px;border-radius:5px;background:#232b40;color:#f2c96b;border:1px solid rgba(217,154,56,.4)
      }
      .exp-rival-tag.pro{background:#1c2940;color:#8cc4ff;border-color:rgba(74,143,214,.45)}
      .exp-rival-tag.elite{background:#341820;color:#ff9ba6;border-color:rgba(184,50,66,.55)}
      .exp-rival-quote{font-size:10.5px;color:#cfd7e8;line-height:1.3;margin-top:2px;font-style:italic}
      .exp-rival-post{
        display:flex;align-items:flex-start;gap:9px;padding:8px 9px;border-radius:9px;
        background:#111622;border:1px solid #2b354d;margin-bottom:6px
      }

    `;
    document.head.appendChild(st);
  }

  function fixDriftButtons() {
    if (!document.body.classList.contains('drift')) return;
    const ids = ['dExit', 'dSnw', 'dRoom'];
    const els = ids.map(id => document.getElementById(id)).filter(Boolean);
    if (!els.length) return;
    const parent = els[0].parentElement;
    if (parent && parent !== document.body && els.every(el => el.parentElement === parent)) {
      parent.style.top = '138px';
    } else {
      els.forEach(el => {
        const p = el.parentElement;
        if (p && p !== document.body && p.children.length <= 3) p.style.top = '138px';
        else el.style.top = '138px';
      });
    }
  }

  function evalSurfaceMeta(dk, carIdx) {
    const ND = window.ND;
    if (!ND) return { match: false, partial: false, mult: 1, surface: 'асфальт', hint: '' };
    const d = getDist(dk);
    const surf = (d.surface || 'асфальт').toLowerCase();
    const metaMap = getExp().SURFACE_META || {};
    const cfg = metaMap[surf] || metaMap['асфальт'] || { idealStiff: [5, 9], idealFd: [3.5, 4.1], bonus: 1.05, hint: '' };
    const q = ND.st(carIdx);
    const stiffOk = q.suspStiff >= cfg.idealStiff[0] && q.suspStiff <= cfg.idealStiff[1];
    const fdOk = q.fd >= cfg.idealFd[0] && q.fd <= cfg.idealFd[1];
    const score = (stiffOk ? 1 : 0) + (fdOk ? 1 : 0);
    return {
      match: score === 2,
      partial: score === 1,
      mult: score === 2 ? cfg.bonus : (score === 1 ? 1 + (cfg.bonus - 1) * 0.45 : 1),
      surface: surf,
      hint: cfg.hint
    };
  }

  function pickRivalForRace(R) {
    const exp = getExp();
    const nm = String(R.nm || '');
    if (EXP_RT.pendingBoss) {
      const b = EXP_RT.pendingBoss;
      EXP_RT.pendingBoss = null;
      return {
        tierCode: 'elite',
        tierLabel: 'БОСС · ' + (b.title || 'ЭЛИТА').toUpperCase(),
        boss: b,
        rival: {
          name: b.name,
          initials: 'БС',
          style: b.mechanic === 'launch_pressure' ? 'launch' : (b.mechanic === 'long_804_king' ? 'topend' : 'precision'),
          styleLabel: b.title || 'Босс главы',
          pre: b.intro || 'Покажи, на что способен!',
          win: b.onWin || 'Ты оказался быстрее...',
          lose: b.onLose || 'Тебе ещё рано сюда.'
        }
      };
    }

    if (EXP_RT.pendingRival) {
      const rv = EXP_RT.pendingRival;
      EXP_RT.pendingRival = null;
      const tc = rv.tier || 'street';
      const tl = tc === 'elite' ? 'ЭЛИТА' : (tc === 'pro' ? 'ПРОФИ' : 'УЛИЧНЫЙ');
      return { tierCode: tc, tierLabel: tl, boss: null, rival: rv };
    }

    let tierCode = 'street';
    if (R.boss || /босс|турнир|гран-при|элит|синдикат/i.test(nm) || (R.pr || 0) >= 95000) tierCode = 'elite';
    else if (/сходк|профи|клан|война|эстафет|стрим/i.test(nm) || (R.pr || 0) >= 30000) tierCode = 'pro';

    const pool = exp.DRAG_RIVALS?.[tierCode] || exp.DRAG_RIVALS?.street || [];
    const pick = pool.length
      ? pool[Math.floor(Math.random() * pool.length)]
      : { name: nm || 'Соперник', initials: 'СП', style: 'precision', styleLabel: 'Уличный темп', pre: 'Покажи всё, на что способна твоя тачка!', win: 'Хороший заезд, зачёт!', lose: 'В следующий раз повезёт больше.' };
    const tierLabel = tierCode === 'elite' ? 'ЭЛИТА' : (tierCode === 'pro' ? 'ПРОФИ' : 'УЛИЧНЫЙ');
    return { tierCode, tierLabel, boss: null, rival: pick };
  }

  function resetRaceTracking(R) {
    const ND = window.ND;
    EXP_RT.raceRef = R;
    EXP_RT.obHeld = false;
    EXP_RT.obHeat = 0;
    EXP_RT.obBlown = false;
    EXP_RT.obWarnT = 0;
    EXP_RT.bogT = 0;
    EXP_RT.aiObActive = false;
    EXP_RT.aiObCount = 0;
    EXP_RT.aiObMax = 1;
    EXP_RT.aiObLeft = 0;
    EXP_RT.aiErrLeft = 0;
    EXP_RT.lastGear = R.me?.gear || 1;

    // Инициализируем запись заезда и подключаем призрака, если это захват территории
    EXP_RT.recSamples = [[0, 0, 0, 0]];
    EXP_RT.recNextT = 0.08;
    EXP_RT.recDone = false;
    EXP_RT.recFinishT = 0;
    EXP_RT.activeGhost = EXP_RT.pendingGhost || null;
    EXP_RT.pendingGhost = null;
    EXP_RT.activeRival = null;
    EXP_RT.activeBoss = null;

    const nm = String(R.nm || '');
    if (EXP_RT.activeGhost) {
      EXP_RT.aiTier = 'ЗАПИСЬ ' + String(EXP_RT.activeGhost.ownerNick || 'ИГРОКА').slice(0, 10);
      EXP_RT.aiTierCode = 'pro';
      EXP_RT.aiStyle = 'precision';
      EXP_RT.aiPace = 1.0;
      EXP_RT.aiErrAt = [];
      EXP_RT.activeRival = {
        name: EXP_RT.activeGhost.ownerNick || 'Владелец района',
        initials: 'ЗП',
        style: 'precision',
        styleLabel: 'Реальная запись',
        pre: 'Попробуй обогнать мой лучший заезд в этом районе!',
        win: 'Мой рекорд пал... район теперь твой.',
        lose: 'Моя запись всё ещё быстрее!'
      };
    } else if (R.ta && /захват/i.test(nm)) {
      EXP_RT.aiTier = 'ЗАПИСЬ ЗАХВАТА';
      EXP_RT.aiTierCode = 'street';
      EXP_RT.aiStyle = 'precision';
      EXP_RT.aiPace = 1.0;
      EXP_RT.aiErrAt = [];
    } else if (R.online || R.live) {
      EXP_RT.aiTier = 'ОНЛАЙН 1v1';
      EXP_RT.aiTierCode = 'elite';
      EXP_RT.aiStyle = 'precision';
      EXP_RT.aiPace = 1.0;
      EXP_RT.aiErrAt = [];
    } else {
      const picked = pickRivalForRace(R);
      EXP_RT.aiTierCode = picked.tierCode;
      EXP_RT.aiTier = picked.tierLabel;
      EXP_RT.activeRival = picked.rival;
      EXP_RT.activeBoss = picked.boss;
      EXP_RT.aiStyle = picked.rival?.style || 'precision';

      const isPrologue = /пролог/i.test(nm);
      const mySt = ND.stats ? ND.stats(ND.S.cur) : { pi: 100, hp: 120 };
      const myPi = Number(mySt.pi) || 100;
      const myQ = ND.st ? ND.st(ND.S.cur) : null;
      const hasN2o = (myQ?.u?.[4] || 0) > 0;

      if (isPrologue) {
        EXP_RT.aiPace = 0.84;
        EXP_RT.aiReactSec = 0.28;
        EXP_RT.aiObMax = 0;
        EXP_RT.aiErrAt = [0.36, 0.70];
      } else if (picked.boss) {
        // Справедливый баланс сюжетных боссов: стабильно проходимы за 1–3 попытки без овербуста
        const recPi = Math.max(80, Number(picked.boss.recPi) || 110);
        const piRatio = myPi / recPi;
        const attempts = Math.min(6, Number(ND.S?.exp?.story?.bossAttempts?.[picked.boss.id]) || 1);
        const chapterBase = [0.57, 0.70, 0.77, 0.82, 0.85, 0.86, 0.87, 0.88, 0.89][picked.boss.chapterId || 0] || 0.79;
        const retryRelief = Math.max(0, attempts - 1) * 0.038;
        const tuneDelta = piRatio >= 1.0
          ? -Math.min(0.09, (piRatio - 1.0) * 0.14) - retryRelief
          : Math.min(0.07, (1.0 - piRatio) * 0.12) - retryRelief;
        const powerRelief = piRatio >= 2 ? Math.min(0.32, (piRatio - 1) * 0.05) : 0;
        EXP_RT.aiPace = Math.max(0.38, Math.min(0.92, chapterBase + tuneDelta - powerRelief));
        EXP_RT.aiReactSec = 0.24;
        EXP_RT.aiObMax = picked.boss.mechanic === 'overboost_burst' ? 1 : 0;
        EXP_RT.aiErrAt = [0.38, 0.72];
      } else if (picked.tierCode === 'elite') {
        const tuneShift = Math.min(0.025, Math.max(-0.025, (myPi - 420) * 0.00008));
        EXP_RT.aiPace = 0.985 + tuneShift + Math.random() * 0.028;
        EXP_RT.aiReactSec = 0.075 + Math.random() * 0.045;
        EXP_RT.aiObMax = hasN2o ? 1 : 0;
        EXP_RT.aiErrAt = EXP_RT.aiStyle === 'precision' ? [] : [0.58];
      } else if (picked.tierCode === 'pro') {
        EXP_RT.aiPace = 0.94 + Math.random() * 0.036;
        EXP_RT.aiReactSec = 0.11 + Math.random() * 0.065;
        EXP_RT.aiObMax = hasN2o ? 1 : 0;
        EXP_RT.aiErrAt = EXP_RT.aiStyle === 'precision' ? [0.66] : [0.46];
      } else {
        EXP_RT.aiPace = 0.895 + Math.random() * 0.038;
        EXP_RT.aiReactSec = 0.18 + Math.random() * 0.09;
        EXP_RT.aiObMax = 0;
        EXP_RT.aiErrAt = [0.34 + Math.random() * 0.12, 0.68 + Math.random() * 0.10];
      }

      if (EXP_RT.aiStyle === 'launch') EXP_RT.aiReactSec *= 0.72;
      else if (EXP_RT.aiStyle === 'topend') EXP_RT.aiReactSec *= 1.15;
    }

    EXP_RT.finishExtrasDone = false;
    EXP_RT.defectWarned = false;
    EXP_RT.lastSectorType = '';
    // Если узнаваемость тачки >= 50%, соперник узнаёт её прямо на старте!
    const noto = window.NDData?.getCarNotoriety?.(ND.S, ND.S.cur) || 0;
    if (noto >= 50 && EXP_RT.activeRival && !EXP_RT.activeBoss) {
      const carN = window.NDData?.CARS?.[ND.S.cur]?.n || 'эта тачка';
      EXP_RT.activeRival = {
        ...EXP_RT.activeRival,
        pre: `О, так это же та самая ${carN} (${noto}% слуха)! Посмотрим, стоит ли она легенд.`
      };
    }
    EXP_RT.tele = {
      reactTime: null, t60ft: 0, t100: 0, t200: 0, trapKmh: 0, peakKmh: 0,
      slipSec: 0, shifts: [], meta: evalSurfaceMeta(R.dk, ND.S.cur), obBlown: false,
      notorietyAtStart: noto
    };
  }

  function stepDragSystems(dt) {
    const ND = window.ND;
    if (!ND) return;
    const R = ND.RT?.R;
    if (ND.RT?.mode !== 'race' || !R) {
      EXP_RT.obHeld = false;
      EXP_RT.raceRef = null;
      return;
    }
    if (R.ph === 'finish') {
      EXP_RT.obHeld = false;
      if (R.me) { R.me.gas = false; R.me.nit = false; }
    }

    const maxDk = Math.max(0, (window.NDData?.DIST?.length || 8) - 1);
    if (R.dk > maxDk) R.dk = R.dk % (maxDk + 1);

    if (EXP_RT.raceRef !== R) resetRaceTracking(R);
    const tele = EXP_RT.tele, me = R.me, ai = R.ai;
    const car = window.NDData?.CARS?.[ND.S.cur];
    const obCfg = getExp().OVERBOOST_CFG || { powerMul: 1.24, heatRate: 0.46, coolRate: 0.36, dangerThreshold: 0.8, blowThreshold: 1, blowSpeedCut: 0.65, blowTurboDmg: 40 };

    if (R.ph === 'stage') {
      EXP_RT.obHeat = Math.max(0, EXP_RT.obHeat - dt * 0.6);
      EXP_RT.lastGear = me.gear;
    }

    if (R.ph === 'go') {
      // 1. Фиксация реакции старта и провала на перегазовке
      if (tele.reactTime === null && me.gas) {
        tele.reactTime = Math.max(0.01, R.clock);
        const launchR = (me.launch || me.rpm) / Math.max(1, me.max);
        const wetLimit = (EXP_RT.activeBoss?.mechanic === 'wet_grip' || R.wet) ? 0.87 : 0.91;
        if (launchR > wetLimit) {
          EXP_RT.bogT = Math.max(EXP_RT.bogT, R.wet ? 0.46 : 0.35);
          ND.say(R.wet ? 'БУКС НА МОКРОМ СТАРТЕ!' : 'ПЕРЕГАЗОВКА НА СТАРТЕ! БУКС!', 1.0);
        }
      }

      // 2. Штраф за ошибки: турбояма при раннем шифте и отсечка при перекруте
      if (EXP_RT.bogT > 0) {
        EXP_RT.bogT = Math.max(0, EXP_RT.bogT - dt);
        me.v = Math.max(0, me.v - 6.8 * dt);
      }
      if (me.gas && me.gear >= 1 && me.rpm / Math.max(1, me.max) > 0.985) {
        me.v = Math.max(0, me.v - 5.2 * dt);
        EXP_RT.obHeat = Math.min(1.02, EXP_RT.obHeat + 0.16 * dt);
      }

      if (me.gas && me.gear >= 1 && !me.lock && me.z <= 0.03) {
        if (tele.meta.mult > 1) me.v += (tele.meta.mult - 1) * 12.5 * dt;
        // Динамические сектора покрытия по ходу прямой (сухой / влажный / стыки / клейкий стрип)
        const sec = window.NDData?.getSectorAt?.(R.dk, R.D, me.x);
        if (sec) {
          if (sec.type !== EXP_RT.lastSectorType) {
            EXP_RT.lastSectorType = sec.type;
            if (me.x > 30 && (sec.type === 'wet' || sec.type === 'ice' || sec.type === 'joints')) {
              ND.say(`ПОКРЫТИЕ: ${sec.label.toUpperCase()}!`, 1.0);
            }
          }
          if (sec.grip < 0.94) {
            const penalty = (1 - sec.grip) * (me.nit ? 11.5 : 6.2) * dt;
            me.v = Math.max(0, me.v - penalty);
            if (sec.type === 'joints') me.bounce = (me.bounce || 0) + (Math.random() - 0.5) * 1.4;
          } else if (sec.grip > 1.03) {
            me.v += (sec.grip - 1) * 14.0 * dt;
          }
        }
        // Кофейный баф из квартиры (+5% к стартовому зацепу на первых 160 м)
        const cBuff = window.NDData?.getCoffeeBuff?.(ND.S);
        if (cBuff && cBuff.type === 'grip' && me.x < 160) {
          me.v += 2.2 * dt;
        }
        // Скрытые дефекты б/у машины (проявляются в первом заезде!)
        const def = window.NDData?.getCarDefect?.(ND.S, ND.S.cur);
        if (def) {
          if (!EXP_RT.defectWarned && R.clock > 1.2) {
            EXP_RT.defectWarned = true;
            window.NDData?.revealCarDefect?.(ND.S, ND.S.cur);
            ND.save?.();
            ND.say(`СКРЫТЫЙ ДЕФЕКТ: ${def.name.toUpperCase()}!`, 2.2);
          }
          if (def.id === 'engine_knock') me.v = Math.max(0, me.v - 2.6 * dt);
          else if (def.id === 'turbo_wear' && me.v > 32) { me.v = Math.max(0, me.v - 2.0 * dt); EXP_RT.obHeat = Math.min(1.02, EXP_RT.obHeat + 0.08 * dt); }
          else if (def.id === 'bad_align' && sec && sec.grip < 0.95) me.v = Math.max(0, me.v - 2.4 * dt);
        }
        // Способ 2 победы: грамотное нитро во второй половине прямой против стартовых боссов (Коршун)
        if (me.nit && EXP_RT.activeBoss && (me.x / Math.max(100, R.D)) > 0.45) me.v += 2.4 * dt;
        if (car?.isSpeedKing && me.v > 42) me.v += ((car.topSpeedMul || 1.34) - 1) * 18 * dt;
        const q = ND.st(ND.S.cur);
        if (q.chipped === 1) me.v += 1.3 * dt;
        else if (q.chipped === -1) me.v = Math.max(0, me.v - 2.8 * dt);
      }

      // 3. Овербуст игрока
      if (EXP_RT.obHeld && !EXP_RT.obBlown && me.gas && me.gear >= 1) {
        EXP_RT.obHeat = Math.min(1.05, EXP_RT.obHeat + obCfg.heatRate * dt);
        me.v += Math.min(15 * dt, ((obCfg.powerMul - 1) * (me.hp / Math.max(700, me.w)) * 16.5) * dt);
        if (Math.random() < 0.8) {
          ND.addPart(me.x - (car?.len || 4.4) * 0.96, -3, -36, (Math.random() - 0.5) * 16, 0.16,
            EXP_RT.obHeat >= obCfg.dangerThreshold ? '#ff3b3b' : '#4cc3ff', 5, 'dot', 0);
        }
        if (EXP_RT.obHeat >= obCfg.dangerThreshold) {
          EXP_RT.obWarnT -= dt;
          if (EXP_RT.obWarnT <= 0) { EXP_RT.obWarnT = 0.16; window.NDAudio?.beep?.(980, 0.05, 'sawtooth', 0.06); }
        }
        if (EXP_RT.obHeat >= obCfg.blowThreshold) {
          EXP_RT.obBlown = true; EXP_RT.obHeld = false; tele.obBlown = true;
          me.v *= obCfg.blowSpeedCut; me.nit = false;
          const q = ND.st(ND.S.cur);
          q.turboHp = Math.max(0, +((q.turboHp ?? 100) - obCfg.blowTurboDmg).toFixed(1));
          ND.save();
          window.NDAudio?.blowout?.();
          ND.say('ПЕРЕДУВ! ТУРБИНА ПРОБИТА (-' + obCfg.blowTurboDmg + '%)', 2.2);
        }
      } else {
        EXP_RT.obHeat = Math.max(0, EXP_RT.obHeat - obCfg.coolRate * dt);
      }

      // 3B. ЗАПИСЬ ТРАЕКТОРИИ ИГРОКА ДЛЯ ПРИЗРАКА ТЕРРИТОРИИ (КАЖДЫЕ 80мс)
      if (!EXP_RT.recDone && EXP_RT.recSamples.length < 410) {
        const flags = (me.nit ? 1 : 0) | (EXP_RT.obHeld ? 2 : 0) | ((Math.max(0, me.gear || 0) & 15) << 2);
        if (me.x >= R.D) {
          EXP_RT.recSamples.push([Math.round(R.clock * 100), Math.round(R.D * 10), Math.round(Math.max(0, me.v) * 10), flags]);
          EXP_RT.recDone = true;
          EXP_RT.recFinishT = R.clock;
        } else if (R.clock >= EXP_RT.recNextT) {
          EXP_RT.recNextT = R.clock + 0.08;
          EXP_RT.recSamples.push([Math.round(R.clock * 100), Math.round(Math.max(0, me.x) * 10), Math.round(Math.max(0, me.v) * 10), flags]);
        }
      }

      // 4. ПРИЗРАК ВЛАДЕЛЬЦА ТЕРРИТОРИИ ИЛИ УМНЫЙ СТИЛЕВОЙ ИИ (УЛИЧНЫЕ / ПРОФИ / ЭЛИТА / БОССЫ)
      if (EXP_RT.activeGhost && !R.ta && ai) {
        const gh = EXP_RT.activeGhost;
        if (Array.isArray(gh.ghost) && gh.ghost.length >= 2) {
          const gs = sampleGhostAt(gh.ghost, R.clock);
          if (gs) {
            ai.x = gs.x;
            ai.v = gs.v;
            ai.nit = !!(gs.flags & 1);
            ai.spin = (ai.spin || 0) + gs.v * dt * 2.8;
            const ghOb = !!(gs.flags & 2);
            EXP_RT.aiObActive = ghOb;
            if (ghOb && Math.random() < 0.7) {
              ND.addPart(ai.x - 4.2, -33, -34, (Math.random() - 0.5) * 14, 0.15, '#4cc3ff', 4.5, 'dot', 0);
            }
          }
        } else if (gh.bestTime > 2) {
          const f = Math.min(1.25, R.clock / gh.bestTime);
          const gx = R.D * Math.pow(Math.max(0, f), 1.38);
          const gv = (R.D * 1.38 / gh.bestTime) * Math.pow(Math.max(0.05, f), 0.38);
          ai.x = gx; ai.v = gv;
          ai.spin = (ai.spin || 0) + gv * dt * 2.8;
          ai.nit = f > 0.35 && f < 0.85;
        }
      } else if (!R.ta && !R.live && !R.online && ai && ai.x < R.D) {
        const curStats = ND.stats ? ND.stats(ND.S.cur) : { hp: me.hp || 150, w: me.w || 1200 };
        const myPwr = (curStats.hp || me.hp || 150) / Math.max(650, curStats.w || me.w || 1200);
        const progAi = Math.max(0, Math.min(1, ai.x / Math.max(100, R.D)));

        // Учитываем реакцию игрока: если игрок проспал старт, соперник реально уходит вперёд
        const reactPenaltyMul = (tele.reactTime != null && tele.reactTime > 0.30) ? 1.035 : (tele.reactTime != null && tele.reactTime < 0.11 ? 0.985 : 1.0);

        // Профиль стиля вождения (старт / верха / точность) + особые механики боссов
        let styleMul = 1.0;
        const bossMech = EXP_RT.activeBoss?.mechanic || '';
        if (EXP_RT.aiStyle === 'launch' || bossMech === 'launch_pressure') {
          styleMul = progAi < 0.32 ? 1.04 : (progAi > 0.55 ? 0.88 : 0.96);
        } else if (EXP_RT.aiStyle === 'topend' || bossMech === 'long_804_king') {
          // Убран читерский финишный разгон боссов на последних 100 м
          styleMul = EXP_RT.activeBoss
            ? (progAi < 0.28 ? 0.94 : (progAi > 0.76 ? 0.95 : 1.01))
            : (progAi < 0.28 ? 0.94 : (progAi > 0.50 ? 1.08 : 1.02));
        } else {
          styleMul = EXP_RT.activeBoss ? (progAi > 0.76 ? 0.94 : 0.99) : 1.01;
        }

        // Микро-ошибки переключения у соперников (на высоких уровнях реже)
        if (EXP_RT.aiErrAt.length && progAi >= EXP_RT.aiErrAt[0]) {
          EXP_RT.aiErrAt.shift();
          EXP_RT.aiErrLeft = EXP_RT.aiTierCode === 'street' ? 0.26 : 0.14;
        }
        if (EXP_RT.aiErrLeft > 0) {
          EXP_RT.aiErrLeft = Math.max(0, EXP_RT.aiErrLeft - dt);
          styleMul *= 0.84;
        }

        const aiTime = Math.max(0, R.clock - EXP_RT.aiReactSec);
        if (aiTime > 0) {
          const targetAccel = (10.8 + Math.min(44, myPwr * 32.5)) * EXP_RT.aiPace * styleMul * reactPenaltyMul;
          const desiredV = Math.min(155, targetAccel * Math.pow(aiTime, 0.72) * (car?.isSpeedKing ? 1.14 : 1.0));
          const catchRate = EXP_RT.aiTierCode === 'elite' ? 16 : (EXP_RT.aiTierCode === 'pro' ? 13 : 10);
          if (ai.v < desiredV) {
            ai.v += Math.min(catchRate * dt, (desiredV - ai.v) * 2.4 * dt);
          } else if (EXP_RT.aiErrLeft > 0) {
            ai.v *= Math.exp(-1.1 * dt);
          }
        }

        // Тактический овербуст соперника (у Валеры «Дизеля» — 2 всплеска)
        const triggerProg = EXP_RT.aiObCount === 0
          ? (bossMech === 'overboost_burst' ? 0.34 : (EXP_RT.aiStyle === 'topend' ? 0.58 : 0.45))
          : 0.68;
        if (EXP_RT.aiObCount < EXP_RT.aiObMax && !EXP_RT.aiObActive && progAi >= triggerProg && progAi <= 0.84) {
          EXP_RT.aiObActive = true;
          EXP_RT.aiObCount++;
          EXP_RT.aiObLeft = EXP_RT.aiTierCode === 'elite' ? 1.65 : (EXP_RT.aiTierCode === 'pro' ? 1.3 : 0.95);
          const rName = EXP_RT.activeRival?.name || 'СОПЕРНИК';
          ND.say(`${rName.toUpperCase()} ВКЛЮЧИЛ ОВЕРБУСТ`, 1.1);
        }
        if (EXP_RT.aiObActive && EXP_RT.aiObLeft > 0) {
          EXP_RT.aiObLeft -= dt;
          const obPush = EXP_RT.aiTierCode === 'elite' ? 6.4 : (EXP_RT.aiTierCode === 'pro' ? 5.1 : 3.8);
          ai.v += obPush * dt;
          ai.nit = true;
          if (Math.random() < 0.7) {
            ND.addPart(ai.x - 4.2, -33, -34, (Math.random() - 0.5) * 14, 0.15, '#ff4a5a', 4.5, 'dot', 0);
          }
          if (EXP_RT.aiObLeft <= 0) EXP_RT.aiObActive = false;
        }
      }

      // 5. Фиксация шифтов и наказание за раннее/позднее переключение
      if (me.gear !== EXP_RT.lastGear) {
        if (me.gear > EXP_RT.lastGear && EXP_RT.lastGear >= 1) {
          const ratio = Math.min(1.05, me.rpm / Math.max(1, me.max));
          const tCfg = getExp().TELEMETRY_CFG || { idealShiftLow: 0.84, idealShiftHigh: 0.97 };
          let quality = 'ИДЕАЛ', lossMs = 0;
          if (ratio < tCfg.idealShiftLow) {
            quality = 'РАНО';
            lossMs = Math.round((tCfg.idealShiftLow - ratio) * 480);
            if (ratio < 0.79) EXP_RT.bogT = Math.max(EXP_RT.bogT, 0.45);
          } else if (ratio > tCfg.idealShiftHigh) {
            quality = 'ПЕРЕКРУТ';
            lossMs = Math.round((ratio - tCfg.idealShiftHigh) * 620 + 60);
            EXP_RT.bogT = Math.max(EXP_RT.bogT, 0.32);
          } else {
            // Способ 1 победы: награда за идеальный зелёный шифт (усилена против Коршуна и Снежного Барса)
            me.v += EXP_RT.activeBoss?.mechanic === 'cold_precision' ? 2.15 : (EXP_RT.activeBoss?.id === 'boss_korshun' ? 1.75 : 1.35);
            window.NDAudio?.shift?.(true);
          }
          tele.shifts.push({ from: EXP_RT.lastGear, to: me.gear, quality, lossMs });
        }
        EXP_RT.lastGear = me.gear;
      }

      const kmh = Math.max(0, me.v * 3.6);
      if (kmh > tele.peakKmh) tele.peakKmh = kmh;
      if (!tele.t60ft && me.x >= 18.288) tele.t60ft = R.clock;
      if (!tele.t100 && kmh >= 100) { tele.t100 = R.clock; R.t100 = R.clock; }
      if (!tele.t200 && kmh >= 200) tele.t200 = R.clock;
      if (me.slipLevel > 0.22) tele.slipSec += dt;
      if (me.x >= R.D && !tele.trapKmh) { tele.trapKmh = Math.round(kmh); R.trap = tele.trapKmh; }
    }

    if (R.ph === 'finish' && ND.RT.res) {
      if (!ND.RT.res.t100 && tele.t100) ND.RT.res.t100 = tele.t100;
      const realTrap = tele.trapKmh || Math.round(tele.peakKmh);
      if (realTrap > (ND.RT.res.trap || 0)) ND.RT.res.trap = realTrap;
      if (!EXP_RT.recDone) {
        EXP_RT.recDone = true;
        EXP_RT.recFinishT = ND.RT.res.my || R.clock || 12;
        EXP_RT.recSamples.push([Math.round(EXP_RT.recFinishT * 100), Math.round(R.D * 10), Math.round(Math.max(10, me.v) * 10), 0]);
      }
      if (!EXP_RT.finishExtrasDone) {
        EXP_RT.finishExtrasDone = true;
        const won = !!ND.RT.res.win;
        const addN = won ? (R.boss ? 16 : 9) : 3;
        window.NDData?.addCarNotoriety?.(ND.S, ND.S.cur, addN);
        const notoNow = window.NDData?.getCarNotoriety?.(ND.S, ND.S.cur) || 0;
        if (won && notoNow >= 50) {
          const notoRep = Math.max(3, Math.round(notoNow * 0.08));
          ND.S.rep = (ND.S.rep || 0) + notoRep;
        }
        const cb = window.NDData?.getCoffeeBuff?.(ND.S);
        if (cb) {
          if (won && cb.type === 'rep') ND.S.rep = (ND.S.rep || 0) + 5;
          window.NDData?.consumeCoffeeBuff?.(ND.S);
        }
        ND.save?.();
      }
      window.NDHub?.onRaceFinishCheck?.();
      window.NDStory?.onRaceFinishCheck?.();
    }

    updateLiveDragHud(R, tele);
  }

  let _lastDragHudMs = 0;
  function updateLiveDragHud(R, tele) {
    const hud = document.getElementById('expRaceHud');
    if (!hud || R.ph === 'finish') return;

    const nowMs = performance.now();
    if (nowMs - _lastDragHudMs < 85) return; // макс ~12 обновлений/сек — 0 лагов и 0 дёрганий layout!
    _lastDragHudMs = nowMs;

    if (!hud._refs) {
      hud.innerHTML = `
        <div class="exp-stat-strip">
          <span><b data-r="kmh">0</b> км/ч</span>
          <span>0-100: <b data-r="t100">—</b></span>
          <span data-r="gapW"><b data-r="gap">0.0м</b></span>
          <span data-r="tier"></span>
        </div>
        <div class="exp-ob-row">
          <span class="mono" style="font-size:9px" data-r="obTxt">ОВЕРБУСТ 0%</span>
          <div class="exp-ob-track"><div data-r="obBar" style="width:0%"></div></div>
        </div>`;
      hud._refs = {
        kmh: hud.querySelector('[data-r="kmh"]'),
        t100: hud.querySelector('[data-r="t100"]'),
        gapW: hud.querySelector('[data-r="gapW"]'),
        gap: hud.querySelector('[data-r="gap"]'),
        tier: hud.querySelector('[data-r="tier"]'),
        obTxt: hud.querySelector('[data-r="obTxt"]'),
        obBar: hud.querySelector('[data-r="obBar"]')
      };
    }

    const rf = hud._refs;
    const kmh = Math.round(Math.max(0, (R.me?.v || 0) * 3.6));
    const gapM = R.ta ? 0 : ((R.me?.x || 0) - (R.ai?.x || 0));
    const heatPct = Math.round(Math.min(100, EXP_RT.obHeat * 100));
    const barCol = EXP_RT.obBlown ? '#666' : (heatPct >= 80 ? '#e03e4a' : (heatPct >= 45 ? '#ebb434' : '#4aa3f0'));

    if (rf.kmh) rf.kmh.textContent = String(kmh);
    if (rf.t100) rf.t100.textContent = tele.t100 ? tele.t100.toFixed(2) + 'с' : '—';
    if (rf.gap) rf.gap.textContent = R.ta ? `${R.D}м` : `${gapM >= 0 ? '+' : ''}${gapM.toFixed(1)}м`;
    if (rf.gapW) rf.gapW.style.color = gapM >= 0 ? '#6ee0a0' : '#ff6b78';
    if (rf.tier) {
      const secs = window.NDData?.getDynamicSectors?.(R.dk, R.D) || [];
      const curX = R.me?.x || 0;
      const nxtSec = secs.find(s => s.startM > curX + 4 && s.startM - curX <= 65 && s.type !== 'dry');
      if (nxtSec && R.ph === 'go') {
        rf.tier.textContent = `Ч/З ${Math.round(nxtSec.startM - curX)}м: ${nxtSec.label.toUpperCase()}`;
        rf.tier.style.color = nxtSec.grip < 0.94 ? '#ff7a85' : '#6ee0a0';
      } else {
        const curSec = window.NDData?.getSectorAt?.(R.dk, R.D, curX);
        rf.tier.textContent = EXP_RT.aiObActive ? 'ИИ BOOST!' : (curSec && curSec.type !== 'dry' ? curSec.label.toUpperCase() : EXP_RT.aiTier);
        rf.tier.style.color = EXP_RT.aiObActive ? '#ff5268' : (curSec && curSec.grip < 0.94 ? '#ff9ba6' : '#d99a38');
      }
    }
    if (rf.obTxt) {
      rf.obTxt.textContent = EXP_RT.obBlown ? 'ТУРБИНА ПРОБИТА' : 'ОВЕРБУСТ ' + heatPct + '%';
      rf.obTxt.style.color = EXP_RT.obBlown ? '#e05252' : '#cfd6e4';
    }
    if (rf.obBar) {
      rf.obBar.style.width = heatPct + '%';
      rf.obBar.style.background = barCol;
    }

    const preEl = document.getElementById('expRivalPre');
    if (preEl) {
      const hidePre = R.ph === 'go' && R.clock > 1.8;
      preEl.classList.toggle('fade', hidePre);
      if (hidePre && R.clock > 2.4) preEl.style.display = 'none';
    }

    const obBtn = document.getElementById('btnOverboost');
    if (obBtn) {
      obBtn.disabled = EXP_RT.obBlown || R.ph !== 'go';
      obBtn.classList.toggle('danger', !EXP_RT.obBlown && heatPct >= 80);
      obBtn.classList.toggle('pressed', EXP_RT.obHeld && !EXP_RT.obBlown);
    }
  }

  function patchDragButtonsPointerGuard(rp) { window._ndPatchDragGuard?.(rp); }

  function decorateRacePanel() {
    const ND = window.ND;
    if (!ND || ND.RT?.mode !== 'race') return;
    const rp = document.getElementById('racePanel');
    if (!rp) return;

    if (!ND.RT.res) {
      const bar = rp.querySelector('.race-bar');
      if (bar && !document.getElementById('expRaceHud')) {
        const hud = document.createElement('div');
        hud.id = 'expRaceHud';
        hud.className = 'exp-race-hud';
        bar.insertBefore(hud, bar.firstChild);
      }
      // Баннер соперника с аватаром, стилем и предстартовой репликой
      if (bar && EXP_RT.activeRival && !document.getElementById('expRivalPre')) {
        const rv = EXP_RT.activeRival;
        const pre = document.createElement('div');
        pre.id = 'expRivalPre';
        pre.className = 'exp-rival-pre';
        pre.innerHTML = `
          <div class="exp-rival-av">${rv.initials || String(rv.name || 'СП').slice(0, 2).toUpperCase()}</div>
          <div class="exp-rival-meta">
            <div class="exp-rival-top">
              <b>${rv.name || 'Соперник'}</b>
              <span class="exp-rival-tag ${EXP_RT.aiTierCode}">${EXP_RT.aiTier} · ${rv.styleLabel || 'Драг'}</span>
            </div>
            <div class="exp-rival-quote">«${rv.pre || 'Погнали!'}»</div>
          </div>`;
        bar.insertBefore(pre, bar.firstChild);
      }
      const mid = rp.querySelector('.ctl3 .mid');
      if (mid && !document.getElementById('btnOverboost')) {
        const btn = document.createElement('button');
        btn.id = 'btnOverboost';
        btn.className = 'b exp-ob-btn';
        btn.textContent = 'BOOST';
        const pressOb = e => {
          e.preventDefault();
          e.stopPropagation();
          if (e.pointerId != null) { try { btn.setPointerCapture(e.pointerId); } catch {} }
          if (!EXP_RT.obBlown && ND.RT?.R?.ph === 'go') {
            if (!EXP_RT.obHeld) {
              window.NDAudio?.init?.();
              window.NDAudio?.beep?.(640, 0.04, 'triangle', 0.05);
            }
            EXP_RT.obHeld = true;
          }
        };
        const relOb = e => { if (e && e.cancelable) e.preventDefault(); EXP_RT.obHeld = false; };
        btn.addEventListener('pointerdown', pressOb, { passive: false });
        btn.addEventListener('touchstart', pressOb, { passive: false });
        ['pointerup', 'pointercancel', 'lostpointercapture', 'touchend', 'touchcancel'].forEach(ev => btn.addEventListener(ev, relOb, { passive: false }));
        mid.appendChild(btn);
      }
      patchDragButtonsPointerGuard(rp);
      return;
    }

    const card = rp.querySelector('.card');
    const tele = EXP_RT.tele;
    if (!card || !tele || document.getElementById('expTeleBox')) return;

    card.querySelectorAll('.stat-box').forEach(sb => {
      const lbl = sb.querySelector('.m')?.textContent || '';
      const val = sb.querySelector('b');
      if (!val) return;
      if (lbl.includes('0–100') && tele.t100) val.textContent = tele.t100.toFixed(2) + 'c';
      if (lbl.includes('ФИНИШ') && (tele.trapKmh || tele.peakKmh)) val.textContent = (tele.trapKmh || Math.round(tele.peakKmh)) + ' км/ч';
    });

    // Реакция соперника после заезда (победа / поражение)
    if (EXP_RT.activeRival && !document.getElementById('expRivalPost')) {
      const rv = EXP_RT.activeRival;
      const line = ND.RT.res.win ? (rv.win || 'Хорош! Чистая победа.') : (rv.lose || 'Потренируй переключения и приезжай ещё.');
      const post = document.createElement('div');
      post.id = 'expRivalPost';
      post.className = 'exp-rival-post';
      post.innerHTML = `
        <div class="exp-rival-av">${rv.initials || String(rv.name || 'СП').slice(0, 2).toUpperCase()}</div>
        <div class="exp-rival-meta">
          <div class="exp-rival-top">
            <b>${rv.name || 'Соперник'}</b>
            <span class="exp-rival-tag ${EXP_RT.aiTierCode}">${rv.styleLabel || EXP_RT.aiTier}</span>
          </div>
          <div class="exp-rival-quote">«${line}»</div>
        </div>`;
      const btns0 = card.querySelector('.grid2, .b.go');
      if (btns0) card.insertBefore(post, btns0);
      else card.appendChild(post);
    }

    const totalShiftLoss = tele.shifts.reduce((a, s) => a + s.lossMs, 0);
    const slipLossMs = Math.round(tele.slipSec * 260);
    let advice = 'Чистый проезд — настройки хорошо попадают в покрытие.';
    if (tele.obBlown) advice = 'Передержал Овербуст за 100% — отпускай на 85–90%.';
    else if (slipLossMs > 280) advice = `Потеря ~${(slipLossMs / 1000).toFixed(2)}с на буксе. ${tele.meta.hint || 'Удлини 1-ю передачу.'}`;
    else if (totalShiftLoss > 160) advice = `Потеря ~${(totalShiftLoss / 1000).toFixed(2)}с на переключениях (переключай на 85–96%).`;
    else if (!tele.meta.match && tele.meta.hint) advice = `Под «${tele.meta.surface}»: ${tele.meta.hint}.`;

    const shiftChips = tele.shifts.slice(0, 7).map(s => {
      const cls = s.quality === 'ИДЕАЛ' ? 'ok' : (s.quality === 'РАНО' ? 'early' : 'late');
      return `<span class="tele-chip ${cls}">${s.from}→${s.to} ${s.quality}</span>`;
    }).join('');

    const box = document.createElement('div');
    box.id = 'expTeleBox';
    box.className = 'exp-tele-box';
    box.innerHTML = `
      <div class="row"><b style="font-size:10px;color:#e8ecf4">ТЕЛЕМЕТРИЯ</b><span class="badge mono">${tele.meta.match ? 'МЕТА' : tele.meta.surface.toUpperCase()}</span></div>
      <div class="exp-tele-grid mono">
        <div><span>РЕАКЦИЯ</span><b>${tele.reactTime != null ? tele.reactTime.toFixed(3) + 'с' : '—'}</b></div>
        <div><span>60FT</span><b>${tele.t60ft ? tele.t60ft.toFixed(2) + 'с' : '—'}</b></div>
        <div><span>0–200</span><b>${tele.t200 ? tele.t200.toFixed(2) + 'с' : '—'}</b></div>
        <div><span>БУКС</span><b style="color:${slipLossMs > 220 ? '#ff6b78' : '#6ee0a0'}">${tele.slipSec.toFixed(2)}с</b></div>
      </div>
      ${shiftChips ? `<div class="exp-shift-strip">${shiftChips}</div>` : ''}
      <div class="exp-tele-tip">${advice}</div>`;

    const btns = card.querySelector('.grid2, .b.go');
    if (btns) card.insertBefore(box, btns);
    else card.appendChild(box);

    document.getElementById('expRivalPre')?.remove();
    window.NDStory?.onRaceFinishCheck?.();
    window.NDStory?.injectFinishStoryButton?.();
  }

  // =========================================================================
  // КЕЙСЫ ТОЛЬКО В БРАУЗЕРЕ (Вкладка «Кейсер», строго по одному)
  // =========================================================================
  function openSingleCase(caseIdx) {
    if (window.NDPhone?.openBrowserTab) {
      window.NDPhone.openBrowserTab('cases', Number(caseIdx) || 0);
    } else {
      window.ND?.say?.('Кейсы доступны дома в телефоне: Браузер -> Кейсер', 2.0);
    }
  }

  function enforceBrowserOnlyCases() {
    const sb = document.getElementById('sheetBody');
    if (!sb) return;
    // Убираем любые кнопки массового открытия x5 и кейсов из автосалона/шторок
    sb.querySelectorAll('button').forEach(b => {
      const txt = (b.textContent || '').toLowerCase();
      if (/(×|x|х)\s*5|открыть\s*5|5\s*кейс/.test(txt)) b.style.display = 'none';
      if ((window.ND?.RT?.sheet === 'shop' || window.ND?.RT?.sheet === 'cases') && /кейс/.test(txt)) {
        b.style.display = 'none';
      }
    });
    const oldBox = document.getElementById('expSingleCaseBox');
    if (oldBox) oldBox.remove();
  }

  function ensureCityUi() {
    if (!document.getElementById('expCitySide')) {
      const side = document.createElement('div');
      side.id = 'expCitySide';
      side.className = 'exp-city-side hidden';
      side.innerHTML = `
        <button id="expBtnStealth" data-ca="stealth">СТЕЛС<br>МОТОР</button>
        <button id="expBtnDuel" class="crim" data-ca="sprint">СПРИНТ<br>ГОРОД</button>
        <button id="expBtnWsGps" class="ws" data-ca="uggps">ПОДПОЛЬЕ<br>GPS</button>
        <button id="expBtnHudEd" class="cfg" data-ca="huded">КНОПКИ<br>HUD</button>`;
      side.addEventListener('click', e => {
        const b = e.target.closest('[data-ca]');
        if (b && !b.disabled) handleCityAction(b.dataset.ca);
      });
      document.body.appendChild(side);
    }
    if (!EXP_RT.fxCv) {
      const c = document.createElement('canvas');
      c.id = 'expCityFx';
      c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:12;display:none';
      document.body.appendChild(c);
      EXP_RT.fxCv = c;
      EXP_RT.fxCtx = c.getContext('2d');
      EXP_RT.rainDrops = Array.from({ length: 55 }, () => ({ x: Math.random(), y: Math.random(), l: 10 + Math.random() * 14, sp: 0.7 + Math.random() * 0.6 }));
    }
  }


  // =========================================================================
  // КАСТОМИЗАЦИЯ КНОПОК УПРАВЛЕНИЯ (ГОРОД И ДРИФТ) — DRAG + РАЗМЕР + ПРОЗРАЧНОСТЬ
  // =========================================================================
  const HUD_KEY = 'nd_hud_layout_v2';
  const HUD_ED = { active: false, mode: '', selKey: '', els: new Map(), drag: null, bound: false };

  function loadHudLayouts() {
    try { return JSON.parse(localStorage.getItem(HUD_KEY) || '{}'); } catch { return {}; }
  }
  function saveHudLayouts(obj) {
    try { localStorage.setItem(HUD_KEY, JSON.stringify(obj)); } catch {}
  }

  function getActiveDrivingMode() {
    const ND = window.ND;
    if (document.body.classList.contains('city') || ND?.RT?.mode === 'city') return 'city';
    if (document.body.classList.contains('drift') || ND?.RT?.mode === 'drift') return 'drift';
    return '';
  }

  function btnStableKey(el, idx) {
    if (el.id) return 'id_' + el.id;
    const txt = (el.textContent || '').replace(/\s+/g, '').slice(0, 14);
    return 'tx_' + (txt || idx);
  }

  function isElementVisible(el) {
    if (!el || !el.isConnected) return false;
    let cur = el;
    while (cur && cur !== document.body) {
      const st = getComputedStyle(cur);
      if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return false;
      cur = cur.parentElement;
    }
    const r = el.getBoundingClientRect();
    return r.width >= 24 && r.height >= 20;
  }

  function discoverControlButtons(mode) {
    const found = new Map();
    const skipIds = new Set([
      'dExit', 'dSnw', 'dRoom', 'cExit', 'bExit', 'bSpot',
      'expBtnStealth', 'expBtnDuel', 'expBtnWsGps', 'expBtnHudEd', 'expDriftCfgBtn',
      'hubFab', 'hubClose', 'ugClose', 'mcResClose', 'mcResOk'
    ]);
    const knownIds = mode === 'city'
      ? ['bLt', 'bRt', 'bG', 'bB', 'bDr', 'bN']
      : ['dLt', 'dRt', 'dL', 'dR', 'dLeft', 'dRight', 'dGas', 'dG', 'dBrk', 'dB', 'dBrake', 'dHb', 'dH', 'dHand', 'dDr', 'dN2o', 'dN'];

    knownIds.forEach(id => {
      const el = document.getElementById(id);
      if (el && isElementVisible(el)) found.set(btnStableKey(el, 0), el);
    });

    // Универсальный поиск всех видимых кнопок / тач-педалей управления в нижней части экрана
    const minY = window.innerHeight * 0.36;
    const maxW = window.innerWidth * 0.55;
    const maxH = window.innerHeight * 0.36;
    document.querySelectorAll('button, [role="button"], .cbtn, .dbtn, .dctl > div, .ctl > div').forEach((el, idx) => {
      if (skipIds.has(el.id)) return;
      if (el.closest('#expHudEdBar, #hubOverlay, #ugOverlay, #mcResOverlay, #sheet, #nav, .top, .exp-city-side, #racePanel')) return;
      if (el.querySelector('button')) return; // пропускаем контейнеры-обёртки
      if (!isElementVisible(el)) return;
      const r = el.getBoundingClientRect();
      if (r.top < minY || r.width > maxW || r.height > maxH) return;
      const key = btnStableKey(el, idx);
      if (!found.has(key)) found.set(key, el);
    });
    return found;
  }

  function setBtnFixedStyle(el, xPx, yPx, wPx, hPx, sc, op, zIdx) {
    el.style.setProperty('position', 'fixed', 'important');
    el.style.setProperty('left', Math.round(xPx) + 'px', 'important');
    el.style.setProperty('top', Math.round(yPx) + 'px', 'important');
    el.style.setProperty('right', 'auto', 'important');
    el.style.setProperty('bottom', 'auto', 'important');
    el.style.setProperty('margin', '0', 'important');
    if (wPx > 0) el.style.setProperty('width', Math.round(wPx) + 'px', 'important');
    if (hPx > 0) el.style.setProperty('height', Math.round(hPx) + 'px', 'important');
    el.style.setProperty('transform', `scale(${sc || 1})`, 'important');
    el.style.setProperty('transform-origin', 'center center', 'important');
    el.style.setProperty('opacity', String(op ?? 1), 'important');
    el.style.setProperty('z-index', String(zIdx || 38), 'important');
  }

  function applySavedHudLayout(mode) {
    if (!mode || HUD_ED.active) return;
    const all = loadHudLayouts();
    const map = all[mode];
    if (!map || !Object.keys(map).length) return;
    const btns = discoverControlButtons(mode);
    // Сначала снимаем размеры, потом применяем position:fixed (чтобы flex/grid не прыгали!)
    const snap = [];
    btns.forEach((el, key) => {
      const cfg = map[key];
      if (!cfg) return;
      if (!el.dataset.origStyleSaved) {
        el.dataset.origStyleSaved = '1';
        el.dataset.origStyle = el.getAttribute('style') || '';
      }
      const r = el.getBoundingClientRect();
      snap.push({ el, cfg, w: cfg.w || r.width, h: cfg.h || r.height });
    });
    snap.forEach(({ el, cfg, w, h }) => {
      const xPx = Math.max(4, Math.min(window.innerWidth - Math.max(36, w) - 4, cfg.x * window.innerWidth));
      const yPx = Math.max(76, Math.min(window.innerHeight - Math.max(36, h) - 4, cfg.y * window.innerHeight));
      setBtnFixedStyle(el, xPx, yPx, w, h, cfg.sc || 1, cfg.op ?? 1, 38);
    });
  }

  function ensureDriftCfgButton() {
    let b = document.getElementById('expDriftCfgBtn');
    if (!b) {
      b = document.createElement('button');
      b.id = 'expDriftCfgBtn';
      b.className = 'exp-drift-cfg hidden';
      b.textContent = 'КНОПКИ HUD';
      b.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        openHudEditor('drift');
      });
      document.body.appendChild(b);
    }
    const inDrift = document.body.classList.contains('drift') || window.ND?.RT?.mode === 'drift';
    b.classList.toggle('hidden', !inDrift || HUD_ED.active);
    if (inDrift && !HUD_ED.active) {
      setTimeout(() => applySavedHudLayout('drift'), 90);
      setTimeout(() => applySavedHudLayout('drift'), 320);
    }
  }

  function ensureHudEdBar() {
    let bar = document.getElementById('expHudEdBar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'expHudEdBar';
      bar.className = 'exp-hud-ed-bar hidden';
      bar.innerHTML = `
        <div class="exp-hud-ed-row">
          <b id="expHudEdTitle">НАСТРОЙКА КНОПОК · ТЯНИ ПАЛЬЦЕМ</b>
          <button class="eb ok" data-hed="done">ГОТОВО</button>
        </div>
        <div class="exp-hud-ed-row">
          <button class="eb" data-hed="sm">РАЗМЕР −</button>
          <button class="eb" data-hed="lg">РАЗМЕР +</button>
          <button class="eb" data-hed="op">ПРОЗРАЧН.</button>
          <button class="eb rst" data-hed="reset">СБРОС</button>
        </div>`;
      bar.addEventListener('click', e => {
        const b = e.target.closest('[data-hed]');
        if (!b) return;
        e.preventDefault();
        e.stopPropagation();
        const act = b.dataset.hed;
        if (act === 'done') closeHudEditor(true);
        else if (act === 'reset') resetHudEditor();
        else if (act === 'sm') nudgeSelectedBtn(-0.1, 0);
        else if (act === 'lg') nudgeSelectedBtn(0.1, 0);
        else if (act === 'op') nudgeSelectedBtn(0, -0.15);
      });
      document.body.appendChild(bar);
    }
    return bar;
  }

  function openHudEditor(mode) {
    const m = mode || getActiveDrivingMode();
    if (!m) return;
    const found = discoverControlButtons(m);
    if (!found.size) {
      window.ND?.say?.('НЕТ КНОПОК НА ЭКРАНЕ (ВКЛЮЧИ КНОПКИ В НАСТРОЙКАХ)', 2.0);
      return;
    }

    // Сбрасываем залипшие нажатия авто на время редактирования
    const C = window.ND?.RT?.C;
    if (C) { C.lt = false; C.rt = false; C.gasB = false; C.brake = false; C.drf = false; C.nit = false; }

    HUD_ED.active = true;
    HUD_ED.mode = m;
    HUD_ED.selKey = '';
    HUD_ED.els = found;
    document.body.classList.add('exp-hud-editing');

    // ШАГ 1: сначала читаем реальные координаты ВСЕХ кнопок (до изменения layout!)
    const all = loadHudLayouts();
    if (!all[m]) all[m] = {};
    const rects = new Map();
    HUD_ED.els.forEach((el, key) => {
      if (!el.dataset.origStyleSaved) {
        el.dataset.origStyleSaved = '1';
        el.dataset.origStyle = el.getAttribute('style') || '';
      }
      const r = el.getBoundingClientRect();
      rects.set(key, r);
      if (!all[m][key]) {
        all[m][key] = {
          x: r.left / window.innerWidth,
          y: r.top / window.innerHeight,
          w: Math.round(r.width),
          h: Math.round(r.height),
          sc: 1,
          op: 1
        };
      }
    });

    // ШАГ 2: фиксируем каждую кнопку в координатах экрана
    HUD_ED.els.forEach((el, key) => {
      const cfg = all[m][key];
      const r = rects.get(key);
      const w = cfg.w || Math.round(r.width);
      const h = cfg.h || Math.round(r.height);
      const xPx = Math.max(4, Math.min(window.innerWidth - Math.max(36, w) - 4, cfg.x * window.innerWidth));
      const yPx = Math.max(112, Math.min(window.innerHeight - Math.max(36, h) - 4, cfg.y * window.innerHeight));
      setBtnFixedStyle(el, xPx, yPx, w, h, cfg.sc || 1, cfg.op ?? 1, 120);
      el.classList.add('exp-hud-editable');
    });
    saveHudLayouts(all);

    const bar = ensureHudEdBar();
    bar.classList.remove('hidden');
    document.getElementById('expHudEdTitle').textContent = `НАСТРОЙКА (${m === 'drift' ? 'ДРИФТ' : 'ГОРОД'}) · НАЙДЕНО ${found.size}`;
    document.getElementById('expDriftCfgBtn')?.classList.add('hidden');
    window.ND?.say?.('ТЯНИ ЛЮБУЮ КНОПКУ ПАЛЬЦЕМ И ЖМИ ГОТОВО', 1.8);
  }

  function nudgeSelectedBtn(dSc, dOp) {
    if (!HUD_ED.active || !HUD_ED.selKey) {
      window.ND?.say?.('СНАЧАЛА НАЖМИ НА КНОПКУ, ЧТОБЫ ВЫБРАТЬ ЕЁ', 1.4);
      return;
    }
    const all = loadHudLayouts(), cfg = all[HUD_ED.mode]?.[HUD_ED.selKey];
    const el = HUD_ED.els.get(HUD_ED.selKey);
    if (!cfg || !el) return;
    if (dSc) cfg.sc = Math.max(0.6, Math.min(1.6, +((cfg.sc || 1) + dSc).toFixed(2)));
    if (dOp) {
      let next = +((cfg.op ?? 1) + dOp).toFixed(2);
      if (next < 0.4) next = 1.0;
      cfg.op = next;
    }
    el.style.setProperty('transform', `scale(${cfg.sc})`, 'important');
    el.style.setProperty('opacity', String(cfg.op), 'important');
    saveHudLayouts(all);
    document.getElementById('expHudEdTitle').textContent = `РАЗМЕР ${Math.round(cfg.sc * 100)}% · ПРОЗР. ${Math.round(cfg.op * 100)}%`;
  }

  function resetHudEditor() {
    const all = loadHudLayouts();
    delete all[HUD_ED.mode];
    saveHudLayouts(all);
    HUD_ED.els.forEach(el => {
      el.classList.remove('exp-hud-editable', 'exp-hud-selected');
      el.setAttribute('style', el.dataset.origStyle || '');
    });
    closeHudEditor(false);
    window.ND?.say?.('РАСКЛАДКА КНОПОК СБРОШЕНА ПО УМОЛЧАНИЮ', 1.5);
  }

  function closeHudEditor(showToast) {
    HUD_ED.active = false;
    HUD_ED.drag = null;
    document.body.classList.remove('exp-hud-editing');
    HUD_ED.els.forEach(el => {
      el.classList.remove('exp-hud-editable', 'exp-hud-selected');
      if (el.style.position === 'fixed') el.style.setProperty('z-index', '38', 'important');
    });
    document.getElementById('expHudEdBar')?.classList.add('hidden');
    ensureDriftCfgButton();
    if (showToast) window.ND?.say?.('РАСКЛАДКА КНОПОК СОХРАНЕНА', 1.5);
  }

  function bindHudEditorPointerCapture() {
    if (HUD_ED.bound) return;
    HUD_ED.bound = true;

    const findHit = (target, cx, cy) => {
      let hitKey = '', hitEl = null;
      HUD_ED.els.forEach((el, k) => {
        if (hitEl) return;
        if (el === target || el.contains(target)) { hitKey = k; hitEl = el; }
      });
      if (!hitEl && Number.isFinite(cx) && Number.isFinite(cy)) {
        HUD_ED.els.forEach((el, k) => {
          if (hitEl) return;
          const r = el.getBoundingClientRect();
          if (cx >= r.left - 8 && cx <= r.right + 8 && cy >= r.top - 8 && cy <= r.bottom + 8) {
            hitKey = k; hitEl = el;
          }
        });
      }
      return { hitKey, hitEl };
    };

    // Блокируем свайп Telegram WebApp во время перетаскивания кнопки
    addEventListener('touchmove', e => {
      if (HUD_ED.active && HUD_ED.drag) e.preventDefault();
    }, { passive: false, capture: true });

    addEventListener('pointerdown', e => {
      if (!HUD_ED.active) return;
      if (e.target.closest('#expHudEdBar')) return;
      const { hitKey, hitEl } = findHit(e.target, e.clientX, e.clientY);
      if (!hitEl) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      HUD_ED.els.forEach(el => el.classList.remove('exp-hud-selected'));
      hitEl.classList.add('exp-hud-selected');
      HUD_ED.selKey = hitKey;
      const r = hitEl.getBoundingClientRect();
      const origL = Number.isFinite(parseFloat(hitEl.style.left)) ? parseFloat(hitEl.style.left) : r.left;
      const origT = Number.isFinite(parseFloat(hitEl.style.top)) ? parseFloat(hitEl.style.top) : r.top;
      HUD_ED.drag = {
        key: hitKey, el: hitEl, pid: e.pointerId,
        startX: e.clientX, startY: e.clientY,
        origL, origT, btnW: r.width || 56, btnH: r.height || 56
      };
      const lbl = (hitEl.textContent || hitEl.id || 'КНОПКА').replace(/\s+/g, ' ').trim().slice(0, 12);
      const titleEl = document.getElementById('expHudEdTitle');
      if (titleEl) titleEl.textContent = `ВЫБРАНО: ${lbl} · ТЯНИ`;
    }, true);

    addEventListener('pointermove', e => {
      if (!HUD_ED.active || !HUD_ED.drag || e.pointerId !== HUD_ED.drag.pid) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const d = HUD_ED.drag;
      const maxX = Math.max(8, window.innerWidth - Math.max(36, d.btnW) - 4);
      const maxY = Math.max(114, window.innerHeight - Math.max(36, d.btnH) - 4);
      const nx = Math.max(4, Math.min(maxX, d.origL + (e.clientX - d.startX)));
      const ny = Math.max(112, Math.min(maxY, d.origT + (e.clientY - d.startY)));
      d.el.style.setProperty('left', Math.round(nx) + 'px', 'important');
      d.el.style.setProperty('top', Math.round(ny) + 'px', 'important');
    }, true);

    const endDrag = e => {
      if (!HUD_ED.active || !HUD_ED.drag || e.pointerId !== HUD_ED.drag.pid) return;
      e.stopImmediatePropagation();
      const d = HUD_ED.drag;
      const all = loadHudLayouts();
      if (!all[HUD_ED.mode]) all[HUD_ED.mode] = {};
      const prev = all[HUD_ED.mode][d.key] || { sc: 1, op: 1, w: Math.round(d.btnW), h: Math.round(d.btnH) };
      all[HUD_ED.mode][d.key] = {
        ...prev,
        x: (parseFloat(d.el.style.left) || 0) / window.innerWidth,
        y: (parseFloat(d.el.style.top) || 0) / window.innerHeight
      };
      saveHudLayouts(all);
      HUD_ED.drag = null;
    };
    addEventListener('pointerup', endDrag, true);
    addEventListener('pointercancel', endDrag, true);
  }

  function handleCityAction(code) {
    const ND = window.ND;
    if (!ND || ND.RT?.mode !== 'city') return;
    window.NDAudio?.init?.();
    if (code === 'stealth') {
      EXP_RT.stealthOff = !EXP_RT.stealthOff;
      window.NDAudio?.beep?.(EXP_RT.stealthOff ? 220 : 520, 0.08);
      ND.say(EXP_RT.stealthOff ? 'МОТОР OFF · РОЗЫСК СПАДАЕТ ×3' : 'МОТОР ЗАПУЩЕН', 1.4);
      renderCityUi();
    } else if (code === 'sprint') {
      if (EXP_RT.duelCooldown > 0) { ND.say(`ЖДИ ${Math.ceil(EXP_RT.duelCooldown)}С`, 1.0); return; }
      EXP_RT.duelCooldown = 12;
      window.NDCity?.startSpecialOp?.('sprint');
    } else if (code === 'uggps') {
      window.NDCity?.setGpsToNearest?.('underground');
    } else if (code === 'huded') {
      openHudEditor('city');
    }
  }

  function startCityOperation(type) {
    window.NDCity?.startSpecialOp?.(type);
  }

  function renderCityUi() {
    ensureCityUi();
    const ND = window.ND;
    const inCity = !!(ND && ND.RT?.mode === 'city');
    const side = document.getElementById('expCitySide');
    if (!inCity) {
      side.classList.add('hidden');
      return;
    }
    side.classList.remove('hidden');
    const stBtn = document.getElementById('expBtnStealth');
    const duBtn = document.getElementById('expBtnDuel');
    if (stBtn) { stBtn.classList.toggle('on', EXP_RT.stealthOff); stBtn.innerHTML = EXP_RT.stealthOff ? 'МОТОР<br>OFF' : 'СТЕЛС<br>МОТОР'; }
    if (duBtn) duBtn.innerHTML = EXP_RT.duelCooldown > 0 ? `СПРИНТ<br>${Math.ceil(EXP_RT.duelCooldown)}с` : 'СПРИНТ<br>ГОРОД';
  }

  let lastCityTick = 0;
  function stepCitySystems(dt, now) {
    if (window.__ND_UG_OPEN) {
      if (EXP_RT.fxCv) EXP_RT.fxCv.style.display = 'none';
      return;
    }
    ensureCityUi();
    const ND = window.ND;
    if (!ND || ND.RT?.mode !== 'city') {
      if (EXP_RT.fxCv) EXP_RT.fxCv.style.display = 'none';
      EXP_RT.stealthOff = false;
      document.getElementById('expCitySide')?.classList.add('hidden');
      return;
    }
    if (EXP_RT.duelCooldown > 0) EXP_RT.duelCooldown = Math.max(0, EXP_RT.duelCooldown - dt);

    const wList = getExp().WEATHER_TRAPS || [{ id: 'w_clear', name: 'Ясно' }];
    if (now > EXP_RT.weatherNextAt) { EXP_RT.weatherNextAt = now + 180000; EXP_RT.weatherIdx = Math.floor(Date.now() / 180000) % wList.length; }
    const wObj = wList[EXP_RT.weatherIdx % wList.length] || wList[0];

    const C = ND.RT.C;
    if (C && EXP_RT.stealthOff) {
      C.gasB = false; C.nit = false;
      if (typeof C.vx === 'number') { C.vx *= Math.exp(-3.5 * dt); C.vy *= Math.exp(-3.5 * dt); }
    }

    const cv = EXP_RT.fxCv, g = EXP_RT.fxCtx;
    const needFx = wObj.id === 'w_rain' || EXP_RT.stealthOff;
    if (cv) {
      if (!needFx) {
        if (cv.style.display !== 'none') cv.style.display = 'none';
      } else if (g) {
        if (cv.style.display !== 'block') cv.style.display = 'block';
        const rw = Math.round(window.innerWidth * 0.65), rh = Math.round(window.innerHeight * 0.65);
        if (cv.width !== rw || cv.height !== rh) { cv.width = rw; cv.height = rh; }
        g.clearRect(0, 0, rw, rh);
        if (wObj.id === 'w_rain') {
          g.strokeStyle = 'rgba(155,195,235,0.24)'; g.lineWidth = 1.2; g.beginPath();
          for (const r of EXP_RT.rainDrops) {
            r.y += dt * r.sp * 1.4; r.x -= dt * 0.15;
            if (r.y > 1) { r.y = -0.05; r.x = Math.random(); }
            if (r.x < 0) r.x += 1;
            g.moveTo(r.x * rw, r.y * rh); g.lineTo(r.x * rw - 3, r.y * rh + r.l);
          }
          g.stroke();
        }
        if (EXP_RT.stealthOff) { g.fillStyle = 'rgba(5,8,14,0.32)'; g.fillRect(0, 0, rw, rh); }
      }
    }

    if (now - lastCityTick > 350) { lastCityTick = now; renderCityUi(); }
  }

  let lastT = performance.now();
  function loop(now) {
    requestAnimationFrame(loop);
    if (document.hidden) { lastT = now; return; }
    const dt = Math.min((now - lastT) / 1000, 0.05);
    lastT = now;
    stepDragSystems(dt);
    stepCitySystems(dt, now);
  }

  function install() {
    const ND = window.ND;
    if (!ND) { setTimeout(install, 120); return; }
    if (ND._expCoreInstalled) return;
    ND._expCoreInstalled = true;

    injectStyles();

    const rp = document.getElementById('racePanel');
    if (rp) new MutationObserver(() => decorateRacePanel()).observe(rp, { childList: true });
    new MutationObserver(() => {
      fixDriftButtons();
      renderCityUi();
      ensureDriftCfgButton();
      const dm = getActiveDrivingMode();
      if (dm && !HUD_ED.active) setTimeout(() => applySavedHudLayout(dm), 90);
      if (!dm && HUD_ED.active) closeHudEditor(false);
    }).observe(document.body, { attributes: true, attributeFilter: ['class'] });

    addEventListener('keydown', e => {
      if ((e.code === 'KeyO' || e.code === 'ShiftRight') && !EXP_RT.obBlown && ND.RT?.R?.ph === 'go') EXP_RT.obHeld = true;
    });
    addEventListener('keyup', e => { if (e.code === 'KeyO' || e.code === 'ShiftRight') EXP_RT.obHeld = false; });
    // Защита педалей драга по конкретному pointerId — второй палец (шифт/N2O/BOOST) больше не "замораживает" ГАЗ!
    const ACTIVE_CTL_PTRS = new Map();
    const isGasBtnEl = el => {
      if (!el) return false;
      const id = (el.id || '').toLowerCase();
      const tx = (el.textContent || '').trim().toLowerCase();
      return id === 'gas' || id === 'bgas' || id === 'bg' || tx === 'газ' || el.classList.contains('gas');
    };
    const isBrkBtnEl = el => {
      if (!el) return false;
      const id = (el.id || '').toLowerCase();
      const tx = (el.textContent || '').trim().toLowerCase();
      return id === 'brk' || id === 'bbrk' || id === 'bb' || tx.includes('торм') || el.classList.contains('brk');
    };
    window._ndPatchDragGuard = rp => {
      if (!rp) return;
      rp.querySelectorAll('.ctl3 button').forEach(b => {
        if (b.dataset.ptrGuarded) return;
        b.dataset.ptrGuarded = '1';
        b.addEventListener('pointerdown', e => {
          ACTIVE_CTL_PTRS.set(e.pointerId, b);
        }, { capture: true, passive: true });
      });
    };

    const releaseSinglePointer = e => {
      const pid = e?.pointerId;
      if (pid == null || !ACTIVE_CTL_PTRS.has(pid)) return;
      const btn = ACTIVE_CTL_PTRS.get(pid);
      ACTIVE_CTL_PTRS.delete(pid);
      if (!btn) return;
      btn.classList.remove('pressed', 'on');
      const me = window.ND?.RT?.R?.me;
      // Проверяем, остался ли ещё какой-то палец именно на газе/тормозе
      let anyGas = false, anyBrk = false;
      ACTIVE_CTL_PTRS.forEach(el => {
        if (isGasBtnEl(el)) anyGas = true;
        if (isBrkBtnEl(el)) anyBrk = true;
      });
      if (me) {
        if (isGasBtnEl(btn) && !anyGas) me.gas = false;
        if (isBrkBtnEl(btn) && !anyBrk) { me.brk = false; me.brkOn = false; }
      }
      if (btn.id === 'btnOverboost') EXP_RT.obHeld = false;
    };

    const hardReleaseAllInputs = e => {
      if (e && e.type === 'touchend' && e.touches && e.touches.length > 0) return;
      ACTIVE_CTL_PTRS.clear();
      EXP_RT.obHeld = false;
      const rt = window.ND?.RT;
      if (rt) {
        if (rt.R?.me) { rt.R.me.gas = false; rt.R.me.brk = false; rt.R.me.brkOn = false; rt.R.me.nit = false; }
        if (rt.K) { rt.K.KeyW = false; rt.K.ArrowUp = false; rt.K.KeyS = false; rt.K.ArrowDown = false; rt.K.KeyA = false; rt.K.ArrowLeft = false; rt.K.KeyD = false; rt.K.ArrowRight = false; rt.K.Space = false; rt.K.KeyN = false; }
        if (rt.C) { rt.C.gasB = false; rt.C.brake = false; rt.C.lt = false; rt.C.rt = false; rt.C.drf = false; rt.C.nit = false; }
      }
      document.querySelectorAll('#racePanel button.pressed, #racePanel .b.pressed, .nd-arrow-btn.on').forEach(b => b.classList.remove('pressed', 'on'));
    };

    addEventListener('pointerup', releaseSinglePointer, { capture: true, passive: true });
    addEventListener('pointercancel', releaseSinglePointer, { capture: true, passive: true });
    addEventListener('blur', hardReleaseAllInputs);
    addEventListener('touchcancel', hardReleaseAllInputs, { passive: true });
    addEventListener('touchend', hardReleaseAllInputs, { passive: true });
    document.addEventListener('visibilitychange', () => { if (document.hidden) hardReleaseAllInputs(); });


  // ===== АВТООЧИСТКА БЕЛОГО ФОНА НА МИНИАТЮРАХ НОВЫХ АВТО (САЛОН / ГАРАЖ / ТОП) =====
  const CLEAN_THUMB_CACHE = new Map();
  const CLEAN_THUMB_PENDING = new Set();

  function makeTransparentThumb(src, cb) {
    if (CLEAN_THUMB_CACHE.has(src)) { cb(CLEAN_THUMB_CACHE.get(src)); return; }
    if (CLEAN_THUMB_PENDING.has(src)) return;
    CLEAN_THUMB_PENDING.add(src);
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = () => {
      try {
        const w = 320, h = Math.max(40, Math.round(w * im.naturalHeight / im.naturalWidth));
        const cn = document.createElement('canvas'); cn.width = w; cn.height = h;
        const x = cn.getContext('2d', { willReadFrequently: true });
        x.drawImage(im, 0, 0, w, h);
        const img = x.getImageData(0, 0, w, h), d = img.data, total = w * h;
        const vis = new Uint8Array(total), q = new Int32Array(total);
        let hd = 0, tl = 0;
        const isW = p4 => d[p4 + 3] < 12 || (Math.min(d[p4], d[p4 + 1], d[p4 + 2]) > 202 && (Math.max(d[p4], d[p4 + 1], d[p4 + 2]) - Math.min(d[p4], d[p4 + 1], d[p4 + 2])) < 38);
        const push = i => { if (i >= 0 && i < total && !vis[i] && isW(i * 4)) { vis[i] = 1; q[tl++] = i; } };
        const bfs = () => { while (hd < tl) { const i = q[hd++], cx = i % w, cy = (i - cx) / w; if (cx > 0) push(i - 1); if (cx < w - 1) push(i + 1); if (cy > 0) push(i - w); if (cy < h - 1) push(i + w); } };
        for (let i = 0; i < w; i++) { push(i); push((h - 1) * w + i); }
        for (let j = 0; j < h; j++) { push(j * w); push(j * w + w - 1); }
        bfs();
        let minX = w, maxX = 0, minY = h, maxY = 0;
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
          const idx = j * w + i;
          if (!vis[idx] && d[idx * 4 + 3] > 20) { if (i < minX) minX = i; if (i > maxX) maxX = i; if (j < minY) minY = j; if (j > maxY) maxY = j; }
        }
        if (maxX > minX && maxY > minY) {
          const bw = maxX - minX, bh = maxY - minY, y0 = minY + Math.floor(bh * 0.76);
          for (let j = y0; j <= maxY; j++) for (let i = minX; i <= maxX; i++) {
            if ((i >= minX + bw * 0.14 && i <= minX + bw * 0.28) || (i >= minX + bw * 0.72 && i <= minX + bw * 0.86)) continue;
            push(j * w + i);
          }
          bfs();
        }
        for (let i = 0; i < total; i++) if (vis[i]) d[i * 4 + 3] = 0;
        if (maxX > minX && maxY > minY) {
          for (let i = minX; i <= maxX; i++) {
            let bot = -1;
            for (let j = maxY; j >= Math.max(minY, maxY - 10); j--) if (d[(j * w + i) * 4 + 3] > 0) { bot = j; break; }
            if (bot < 0 || bot < maxY - 5) continue;
            let top = bot; while (top > minY && d[((top - 1) * w + i) * 4 + 3] > 0) top--;
            if (bot - top + 1 <= 8) for (let j = top; j <= bot; j++) d[(j * w + i) * 4 + 3] = 0;
          }
        }
        x.putImageData(img, 0, 0);
        const url = cn.toDataURL('image/png');
        CLEAN_THUMB_CACHE.set(src, url);
        CLEAN_THUMB_PENDING.delete(src);
        cb(url);
      } catch { CLEAN_THUMB_PENDING.delete(src); }
    };
    im.onerror = () => CLEAN_THUMB_PENDING.delete(src);
    im.src = src;
  }

  function cleanCustomCarThumbs() {
    document.querySelectorAll('img[src*="cars/custom/"]').forEach(img => {
      if (img.dataset.expClean) return;
      const origSrc = img.getAttribute('src');
      if (!origSrc || origSrc.startsWith('data:')) return;
      if (CLEAN_THUMB_CACHE.has(origSrc)) {
        img.dataset.expClean = '1';
        img.src = CLEAN_THUMB_CACHE.get(origSrc);
        img.style.background = 'transparent';
      } else {
        makeTransparentThumb(origSrc, url => {
          document.querySelectorAll(`img[src="${origSrc}"]`).forEach(el => {
            el.dataset.expClean = '1';
            el.src = url;
            el.style.background = 'transparent';
          });
        });
      }
    });
  }


  // =========================================================================
  // СТРАХОВКА 1v1 ДРАГА (ACK + АВТОЗАПУСК ВЫЗЫВАЮЩЕГО ИГРОКА ПРИ ПОЛУЧЕНИИ race_start)
  // =========================================================================
  let lastLiveRoomId = '';
  function bind1v1RaceWatchdog() {
    window.NDWsOn?.(msg => {
      if (!msg || msg.t !== 'race_start') return;
      // 1. Немедленно подтверждаем серверу получение race_start
      window.NDWsSend?.({ t: 'race_ack', roomId: msg.roomId });
      // 2. Закрываем наши оверлеи, чтобы они не мешали старту
      window.NDHub?.close?.();
      window.NDHub?.closeUnderground?.();

      if (msg.roomId && msg.roomId === lastLiveRoomId && window.ND?.RT?.mode === 'race') return;
      lastLiveRoomId = msg.roomId || String(Date.now());

      // 3. Через 260мс проверяем: запустил ли online.js гонку у отправителя вызова? Если нет — запускаем принудительно!
      setTimeout(() => {
        const ND = window.ND;
        if (!ND || ND.RT?.mode === 'race') return;
        try {
          if (ND.RT.mode === 'city') window.NDR?.exitCity?.();
          if (ND.RT.mode === 'drift') window.NDDrift?.exit?.();
          const cars = window.NDData?.CARS || [];
          const opp = msg.opp || {};
          const oppCar = Math.max(0, Math.min(Math.max(0, cars.length - 1), Number(opp.car) || 0));
          const safeDk = Math.max(0, Math.min(Math.max(0, (window.NDData?.DIST?.length || 8) - 1), Number(msg.dk) || 0));
          const ost = window.NDOnline?.state;
          if (ost) {
            ost.raceRoom = msg.roomId;
            ost.oppState = null;
          }
          ND.startRace(null, {
            online: true, live: true, roomId: msg.roomId, startAt: msg.startAt,
            name: opp.nick || 'СОПЕРНИК',
            car: oppCar, hp: Math.max(80, Number(opp.hp) || 200), w: Number(opp.w) || 1200,
            oppCol: opp.col || 0, oppExt: opp.ext || {}, oppPlate: opp.plate || null,
            oppClan: opp.clan || '', oppClanCol: opp.clanCol || '#465066', oppElo: opp.elo || 1000,
            dist: msg.dist === 804 ? 804 : 402, wet: msg.wet ? 1 : 0, dk: safeDk,
            wagerType: msg.wagerType || 'cash', wagerAmt: Number(msg.wagerAmt) || 0,
            prize: Number(msg.wagerAmt) || 0
          });
        } catch {}
      }, 260);
    });
  }

    bindHudEditorPointerCapture();
    bind1v1RaceWatchdog();
    ensureDriftCfgButton();
    const _sbClean = document.getElementById('sheetBody');
    let _sbTimer = 0;
    if (_sbClean) new MutationObserver(() => { if (_sbTimer) return; _sbTimer = setTimeout(() => { _sbTimer = 0; cleanCustomCarThumbs(); enforceBrowserOnlyCases(); }, 70); }).observe(_sbClean, { childList: true, subtree: true });
    cleanCustomCarThumbs();
    window.NDExpCore = {
      state: EXP_RT,
      startCityOperation,
      evalSurfaceMeta,
      isPurgeNow,
      openHudEditor,
      closeHudEditor,
      resetHudEditor,
      setActiveRival: rv => { EXP_RT.pendingRival = rv || null; },
      setActiveBoss: bs => { EXP_RT.pendingBoss = bs || null; },
      openSingleCase,
      setActiveGhost: gh => { EXP_RT.pendingGhost = gh || null; },
      getLastGhost: () => ({
        samples: EXP_RT.recSamples ? EXP_RT.recSamples.slice(0, 420) : [],
        finishT: EXP_RT.recFinishT || 0
      })
    };
    requestAnimationFrame(loop);
  }

  install();
})();
