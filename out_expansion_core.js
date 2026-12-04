// v29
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
      .exp-race-hud{display:flex;flex-direction:column;gap:4px;padding:5px 8px;border-radius:8px;background:#0d1018;border:1px solid #262e42;margin-bottom:4px}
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
        display:flex;align-items:center;gap:9px;padding:7px 9px;border-radius:9px;
        background:rgba(14,18,28,.95);border:1px solid #303a52;margin-bottom:5px;
        transition:opacity .35s ease,transform .35s ease
      }
      .exp-rival-pre.fade{opacity:0;transform:translateY(-6px);pointer-events:none}
      .exp-rival-av{
        width:36px;height:36px;border-radius:10px;background:#1c2436;border:1.5px solid #d99a38;
        display:flex;align-items:center;justify-content:center;font-size:18px;flex-shrink:0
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

      /* Анимация одиночного открытия кейса (строго по одному, без x5) */
      .exp-case-box{
        padding:10px;border-radius:11px;background:#131824;border:1px solid #2a344c;
        display:flex;flex-direction:column;gap:8px;margin-bottom:10px
      }
      .exp-case-row{
        display:flex;align-items:center;justify-content:space-between;gap:8px;
        padding:8px 9px;border-radius:9px;background:#181f2e;border:1px solid #252f44
      }
      .exp-case-btn{
        min-height:44px;padding:0 12px;border-radius:9px;border:1px solid #d99a38;
        background:#2e2314;color:#fde68a;font-family:"JetBrains Mono",monospace;
        font-size:10px;font-weight:800;cursor:pointer;flex-shrink:0
      }
      .exp-case-btn:disabled{opacity:.42;cursor:not-allowed}
      .exp-case-ov{
        position:fixed;inset:0;z-index:148;background:rgba(7,9,15,.92);backdrop-filter:blur(7px);
        display:flex;align-items:center;justify-content:center;padding:14px
      }
      .exp-case-ov.hidden{display:none!important}
      .exp-case-modal{
        width:100%;max-width:430px;border-radius:14px;background:#111622;
        border:1.5px solid #303a52;padding:14px;display:flex;flex-direction:column;gap:12px;
        box-shadow:0 16px 42px rgba(0,0,0,.78)
      }
      .exp-case-vp{
        position:relative;width:100%;height:112px;border-radius:10px;overflow:hidden;
        background:#090c14;border:1.5px solid #252e42
      }
      .exp-case-track{
        display:flex;align-items:center;gap:8px;height:100%;padding:0 10px;
        will-change:transform
      }
      .exp-case-item{
        width:92px;height:88px;flex-shrink:0;border-radius:9px;padding:6px;box-sizing:border-box;
        background:#161c2a;border:1.5px solid #2c354c;display:flex;flex-direction:column;
        align-items:center;justify-content:center;text-align:center;gap:4px
      }
      .exp-case-item .ic{font-size:24px;line-height:1}
      .exp-case-item .nm{font-size:9px;font-weight:700;color:#eef2fa;line-height:1.15;overflow:hidden}
      .exp-case-item .tp{font-size:8px;font-family:"JetBrains Mono",monospace;color:#9aa5ba}
      .exp-case-ptr{
        position:absolute;left:50%;top:0;bottom:0;width:3px;transform:translateX(-50%);
        background:linear-gradient(180deg,#f5d896,#d99a38,#f5d896);
        box-shadow:0 0 12px rgba(217,154,56,.8);pointer-events:none
      }
      .exp-case-res{
        padding:12px;border-radius:10px;background:#161d2c;border:1.5px solid #d99a38;
        text-align:center;display:flex;flex-direction:column;align-items:center;gap:6px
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
          avatar: '👑',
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
      : { name: nm || 'Соперник', avatar: '🏁', style: 'precision', styleLabel: 'Уличный темп', pre: 'Покажи всё, на что способна твоя тачка!', win: 'Хороший заезд, зачёт!', lose: 'В следующий раз повезёт больше.' };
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
        avatar: '🎬',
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
      if (isPrologue) {
        EXP_RT.aiPace = 0.86;
        EXP_RT.aiReactSec = 0.28;
        EXP_RT.aiObMax = 0;
        EXP_RT.aiErrAt = [0.38, 0.70];
      } else if (picked.tierCode === 'elite') {
        EXP_RT.aiPace = 1.018 + Math.random() * 0.032;
        EXP_RT.aiReactSec = 0.055 + Math.random() * 0.055;
        EXP_RT.aiObMax = picked.boss?.mechanic === 'overboost_burst' ? 2 : 1;
        EXP_RT.aiErrAt = (picked.boss?.mechanic === 'cold_precision' || EXP_RT.aiStyle === 'precision')
          ? []
          : (Math.random() < 0.25 ? [0.58] : []);
      } else if (picked.tierCode === 'pro') {
        EXP_RT.aiPace = 0.985 + Math.random() * 0.032;
        EXP_RT.aiReactSec = 0.10 + Math.random() * 0.07;
        EXP_RT.aiObMax = 1;
        EXP_RT.aiErrAt = EXP_RT.aiStyle === 'precision'
          ? (Math.random() < 0.35 ? [0.64] : [])
          : (Math.random() < 0.65 ? [0.46] : []);
      } else {
        EXP_RT.aiPace = 0.945 + Math.random() * 0.035;
        EXP_RT.aiReactSec = 0.17 + Math.random() * 0.10;
        EXP_RT.aiObMax = 1;
        EXP_RT.aiErrAt = [0.34 + Math.random() * 0.12, 0.68 + Math.random() * 0.10];
      }

      if (EXP_RT.aiStyle === 'launch') EXP_RT.aiReactSec *= 0.72;
      else if (EXP_RT.aiStyle === 'topend') EXP_RT.aiReactSec *= 1.15;
    }

    EXP_RT.tele = {
      reactTime: null, t60ft: 0, t100: 0, t200: 0, trapKmh: 0, peakKmh: 0,
      slipSec: 0, shifts: [], meta: evalSurfaceMeta(R.dk, ND.S.cur), obBlown: false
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
        if (tele.meta.mult > 1) me.v += (tele.meta.mult - 1) * 11 * dt;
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
          styleMul = progAi < 0.38 ? 1.12 : (progAi > 0.74 ? 0.93 : 1.0);
        } else if (EXP_RT.aiStyle === 'topend' || bossMech === 'long_804_king') {
          styleMul = progAi < 0.28 ? 0.94 : (progAi > 0.50 ? 1.11 : 1.03);
        } else {
          styleMul = 1.02; // precision: ровный плотный темп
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
          ND.say(`⚡ ${rName.toUpperCase()} ВКЛЮЧИЛ ОВЕРБУСТ!`, 1.1);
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
            // Награда за идеальный шифт (на Перевале усилена)
            me.v += EXP_RT.activeBoss?.mechanic === 'cold_precision' ? 1.85 : 1.3;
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
      window.NDHub?.onRaceFinishCheck?.();
      window.NDStory?.onRaceFinishCheck?.();
    }

    updateLiveDragHud(R, tele);
  }

  function updateLiveDragHud(R, tele) {
    const hud = document.getElementById('expRaceHud');
    if (!hud || R.ph === 'finish') return;
    const kmh = Math.round(Math.max(0, (R.me?.v || 0) * 3.6));
    const gapM = R.ta ? 0 : ((R.me?.x || 0) - (R.ai?.x || 0));
    const gapStr = R.ta ? `${R.D}м` : `${gapM >= 0 ? '+' : ''}${gapM.toFixed(1)}м`;
    const t100Str = tele.t100 ? tele.t100.toFixed(2) + 'с' : '—';
    const heatPct = Math.round(Math.min(100, EXP_RT.obHeat * 100));
    const barCol = EXP_RT.obBlown ? '#666' : (heatPct >= 80 ? '#e03e4a' : (heatPct >= 45 ? '#ebb434' : '#4aa3f0'));

    hud.innerHTML = `
      <div class="exp-stat-strip">
        <span><b>${kmh}</b> км/ч</span>
        <span>0-100: <b>${t100Str}</b></span>
        <span style="color:${gapM >= 0 ? '#6ee0a0' : '#ff6b78'}"><b>${gapStr}</b></span>
        <span style="color:${EXP_RT.aiObActive ? '#ff5268' : '#d99a38'}">${EXP_RT.aiObActive ? 'ИИ BOOST!' : EXP_RT.aiTier}</span>
      </div>
      <div class="exp-ob-row">
        <span class="mono" style="font-size:9px;color:${EXP_RT.obBlown ? '#e05252' : '#cfd6e4'}">${EXP_RT.obBlown ? 'ТУРБИНА ПРОБИТА' : 'ОВЕРБУСТ ' + heatPct + '%'}</span>
        <div class="exp-ob-track"><div style="width:${heatPct}%;background:${barCol}"></div></div>
      </div>`;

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
          <div class="exp-rival-av">${rv.avatar || '🏁'}</div>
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
        <div class="exp-rival-av">${rv.avatar || '🏁'}</div>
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
      <div class="row"><b style="font-size:10px;color:#e8ecf4">ТЕЛЕМЕТРИЯ</b><span class="badge mono">${tele.meta.match ? 'МЕТА ✓' : tele.meta.surface.toUpperCase()}</span></div>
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
  }

  // =========================================================================
  // ОДИНОЧНОЕ АНИМИРОВАННОЕ ОТКРЫТИЕ КЕЙСОВ (БЕЗ ОТКРЫТИЯ 5 КЕЙСОВ СРАЗУ)
  // =========================================================================
  const CASE_META = [
    { id: 0, name: 'Уличный кейс',   price: 15000,  col: '#4a8fd6', cashBase: 14000, carChance: 0.10, maxCarPr: 180000 },
    { id: 1, name: 'Кейс Порта',     price: 55000,  col: '#d99a38', cashBase: 52000, carChance: 0.14, maxCarPr: 750000 },
    { id: 2, name: 'Про-кейс Элиты', price: 180000, col: '#b83242', cashBase: 175000, carChance: 0.18, maxCarPr: 3500000 }
  ];
  let caseSpinning = false;

  function rollSingleCaseItem(caseIdx) {
    const ND = window.ND;
    const cm = CASE_META[caseIdx] || CASE_META[0];
    const cars = window.NDData?.CARS || [];
    const r = Math.random();

    if (r < cm.carChance && cars.length) {
      const pool = cars
        .map((c, idx) => ({ c, idx }))
        .filter(x => x.c && !x.c.isSpeedKing && (x.c.pr || 0) <= cm.maxCarPr && (x.c.pr || 0) >= cm.price * 0.6);
      const pick = pool.length ? pool[Math.floor(Math.random() * pool.length)] : { c: cars[0], idx: 0 };
      return {
        kind: 'car', carIdx: pick.idx,
        ic: '🏎️', name: pick.c.n, tag: 'МАШИНА', col: '#d99a38',
        compCash: Math.round((pick.c.pr || cm.price) * 0.65)
      };
    }

    if (r < cm.carChance + 0.44) {
      const partNames = [
        { u: 0, n: 'Кованые поршни' },
        { u: 1, n: 'Турбокит Stage+' },
        { u: 2, n: 'Драг-слики Pro' },
        { u: 4, n: 'Баллон N2O Race' },
        { u: 6, n: 'Сцепление Kevlar' },
        { u: 7, n: 'Винтовая подвеска' }
      ];
      const p = partNames[Math.floor(Math.random() * partNames.length)];
      const tier = Math.min(3, caseIdx + (Math.random() < 0.35 ? 1 : 0));
      const tierCol = ['#6ee0a0', '#4a8fd6', '#d99a38', '#e05252'][tier] || '#4a8fd6';
      return {
        kind: 'part', u: p.u, tier,
        ic: '⚙️', name: p.n, tag: 'ДЕТАЛЬ T' + (tier + 1), col: tierCol,
        sell: Math.round(cm.cashBase * (0.45 + tier * 0.22))
      };
    }

    const mult = r > 0.92 ? 2.4 : (r > 0.72 ? 1.35 : 0.75);
    const amt = Math.round(cm.cashBase * mult);
    return {
      kind: 'cash', amt,
      ic: '💵', name: ND?.fmt$ ? ND.fmt$(amt, true) : ('$' + amt),
      tag: mult >= 2 ? 'КУШ!' : 'КЭШ', col: mult >= 2 ? '#6ee0a0' : '#8cc4ff'
    };
  }

  function grantCaseItem(item) {
    const ND = window.ND; if (!ND || !item) return '';
    const S = ND.S;
    if (item.kind === 'car') {
      if (S.o[item.carIdx]) {
        S.cash += item.compCash;
        ND.save();
        return `Уже есть в гараже — компенсация +${ND.fmt$(item.compCash, true)}`;
      }
      S.o[item.carIdx] = 1;
      ND.save();
      return 'Автомобиль добавлен в гараж твоего дома!';
    }
    if (item.kind === 'part') {
      if (!Array.isArray(S.inv)) S.inv = [];
      S.inv.push({ kind: 'part', id: Date.now() + Math.floor(Math.random() * 999), u: item.u, tier: item.tier, name: item.name, sell: item.sell });
      ND.save();
      return 'Деталь отправлена на склад мастерской.';
    }
    S.cash += item.amt || 0;
    ND.save();
    return 'Деньги зачислены на баланс.';
  }

  function openSingleCase(caseIdx, buyWithCash = false) {
    if (caseSpinning) return;
    const ND = window.ND; if (!ND) return;
    const cm = CASE_META[caseIdx] || CASE_META[0];
    if (!Array.isArray(ND.S.cases)) ND.S.cases = [0, 0, 0];

    if (buyWithCash) {
      if (ND.S.cash < cm.price) { ND.say('НЕ ХВАТАЕТ ДЕНЕГ НА КЕЙС', 1.4); return; }
      ND.S.cash -= cm.price;
    } else {
      if ((ND.S.cases[caseIdx] || 0) < 1) { ND.say('НЕТ КЕЙСОВ ЭТОГО ТИПА', 1.4); return; }
      ND.S.cases[caseIdx]--;
    }
    ND.save();

    caseSpinning = true;
    const winIdx = 26;
    const totalCards = 34;
    const items = [];
    for (let i = 0; i < totalCards; i++) items.push(rollSingleCaseItem(caseIdx));
    const winner = items[winIdx];

    let ov = document.getElementById('expCaseAnimOv');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'expCaseAnimOv';
      ov.className = 'exp-case-ov';
      document.body.appendChild(ov);
    }
    ov.classList.remove('hidden');
    ov.innerHTML = `
      <div class="exp-case-modal">
        <div class="row"><b style="font-size:13px;color:#f5d896">📦 ${cm.name}</b><span class="mono" style="font-size:10px;color:#9aa5ba">ОТКРЫТИЕ ×1</span></div>
        <div class="exp-case-vp" id="expCaseVp">
          <div class="exp-case-track" id="expCaseTrack">
            ${items.map(it => `<div class="exp-case-item" style="border-color:${it.col}">
              <div class="ic">${it.ic}</div>
              <div class="nm">${it.name}</div>
              <div class="tp" style="color:${it.col}">${it.tag}</div>
            </div>`).join('')}
          </div>
          <div class="exp-case-ptr"></div>
        </div>
        <div id="expCaseFoot" class="mono" style="text-align:center;font-size:10.5px;color:#aeb7cc">Крутим барабан...</div>
      </div>`;

    const vp = document.getElementById('expCaseVp');
    const track = document.getElementById('expCaseTrack');
    const foot = document.getElementById('expCaseFoot');
    const cardStep = 100; // 92px + 8px gap
    const vpCenter = (vp?.clientWidth || 340) * 0.5;
    const jitter = (Math.random() - 0.5) * 34;
    const targetX = -(10 + winIdx * cardStep + 46 - vpCenter + jitter);
    const dur = 3350;
    const t0 = performance.now();
    let lastTickCard = -1;

    function anim(now) {
      const p = Math.min(1, (now - t0) / dur);
      const ease = 1 - Math.pow(1 - p, 3.4);
      const curX = targetX * ease;
      if (track) track.style.transform = `translate3d(${curX.toFixed(1)}px, 0, 0)`;

      const curCard = Math.floor((vpCenter - curX - 10) / cardStep);
      if (curCard !== lastTickCard && p < 0.99) {
        lastTickCard = curCard;
        window.NDAudio?.beep?.(380 + (curCard % 4) * 35, 0.025, 'triangle', 0.035);
      }

      if (p < 1) { requestAnimationFrame(anim); return; }

      const subMsg = grantCaseItem(winner);
      window.NDAudio?.beep?.(880, 0.16, 'triangle', 0.09);
      if (foot) {
        foot.innerHTML = `
          <div class="exp-case-res" style="border-color:${winner.col}">
            <div style="font-size:32px">${winner.ic}</div>
            <b style="font-size:14px;color:#fff">${winner.name}</b>
            <div style="font-size:10.5px;color:${winner.col}">${winner.tag} · ${subMsg}</div>
            <button class="exp-case-btn" id="expCaseTake" style="width:100%;margin-top:4px;border-color:#3fb977;background:#1b3b2c;color:#c2f7dc">ЗАБРАТЬ ✓</button>
          </div>`;
        document.getElementById('expCaseTake').onclick = () => {
          caseSpinning = false;
          ov.classList.add('hidden');
          ND.ui?.();
          decorateSingleCasesSheet();
        };
      }
    }
    requestAnimationFrame(anim);
  }

  function decorateSingleCasesSheet() {
    const ND = window.ND, sb = document.getElementById('sheetBody');
    if (!ND || !sb) return;

    // 1. Удаляем любые кнопки массового открытия сразу 5 кейсов (требование №7)
    sb.querySelectorAll('button').forEach(b => {
      const txt = (b.textContent || '').toLowerCase();
      if (/(×|x|х)\s*5|открыть\s*5|5\s*кейс/.test(txt)) {
        b.style.display = 'none';
      }
    });

    // 2. В разделе кейсов/магазина добавляем блок одиночного анимированного открытия
    const sh = ND.RT?.sheet || '';
    if ((sh === 'shop' || sh === 'cases' || sh === 'containers') && !document.getElementById('expSingleCaseBox')) {
      const counts = ND.S.cases || [0, 0, 0];
      const box = document.createElement('div');
      box.id = 'expSingleCaseBox';
      box.className = 'exp-case-box';
      box.innerHTML = `
        <div class="row"><b style="font-size:11px;color:#f5d896">📦 КЕЙСЫ · ОТКРЫТИЕ ПО ОДНОМУ</b><span class="mono" style="font-size:9px;color:#8c97ae">АНИМАЦИЯ ×1</span></div>
        ${CASE_META.map(cm => {
          const cnt = counts[cm.id] || 0;
          return `<div class="exp-case-row">
            <div>
              <b style="font-size:11px;color:${cm.col}">${cm.name}</b>
              <div class="mono" style="font-size:9.5px;color:#9aa5ba">В наличии: ${cnt} шт. · Купить: ${ND.fmt$(cm.price, true)}</div>
            </div>
            <button class="exp-case-btn" data-scase="${cm.id}" data-sbuy="${cnt > 0 ? '0' : '1'}" ${cnt > 0 || ND.S.cash >= cm.price ? '' : 'disabled'}>
              ${cnt > 0 ? 'Открыть ×1' : ND.fmt$(cm.price, true)}
            </button>
          </div>`;
        }).join('')}`;
      box.addEventListener('click', e => {
        const b = e.target.closest('[data-scase]');
        if (!b || b.disabled) return;
        openSingleCase(Number(b.dataset.scase), b.dataset.sbuy === '1');
      });
      sb.insertBefore(box, sb.firstChild);
    }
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
        <button id="expBtnHudEd" class="cfg" data-ca="huded">⚙<br>КНОПКИ</button>`;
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
      b.textContent = '⚙ КНОПКИ';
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
          <button class="eb ok" data-hed="done">ГОТОВО ✓</button>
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
    window.ND?.say?.('ТЯНИ ЛЮБУЮ КНОПКУ ПАЛЬЦЕМ И ЖМИ ГОТОВО ✓', 1.8);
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
    if (showToast) window.ND?.say?.('РАСКЛАДКА КНОПОК СОХРАНЕНА ✓', 1.5);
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
    if (EXP_RT.fxCv) EXP_RT.fxCv.style.display = 'block';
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
    if (cv && g) {
      const rw = window.innerWidth, rh = window.innerHeight;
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
    addEventListener('blur', () => { EXP_RT.obHeld = false; });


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
    if (_sbClean) new MutationObserver(() => { cleanCustomCarThumbs(); decorateSingleCasesSheet(); }).observe(_sbClean, { childList: true, subtree: true });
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
