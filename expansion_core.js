(() => {
  'use strict';

  const EXP_RT = {
    obHeld: false, obHeat: 0, obBlown: false, obWarnT: 0,
    bogT: 0, aiObActive: false, aiObDone: false, aiObLeft: 0, aiTier: 'УЛИЧНЫЙ', aiPace: 1.0,
    raceRef: null, tele: null, lastGear: 1,
    weatherIdx: 0, weatherNextAt: 0, stealthOff: false, duelCooldown: 0,
    fxCv: null, fxCtx: null, rainDrops: []
  };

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
      .exp-city-side{position:fixed;left:8px;top:292px;z-index:26;display:flex;flex-direction:column;gap:6px}
      .exp-city-side.hidden{display:none!important}
      .exp-city-side button{width:58px;padding:6px 3px;border-radius:10px;background:rgba(14,18,28,.92);border:1px solid #2c354c;color:#dbe2f0;font-family:"JetBrains Mono",monospace;font-size:8.2px;font-weight:700;cursor:pointer;text-align:center;line-height:1.15}
      .exp-city-side button.on{border-color:#d99a38;color:#ebb434;background:rgba(36,26,14,.94)}
      .exp-city-side button.crim{border-color:#9e2634;color:#ffb8bf;background:rgba(38,14,19,.94)}
      .exp-city-side button.ws{border-color:#e11d48;color:#fecdd3;background:rgba(36,12,20,.94)}
      .exp-city-side button.cfg{border-color:#475569;color:#cbd5e1;background:rgba(15,20,30,.92)}
      .exp-drift-cfg{position:fixed;left:8px;top:178px;z-index:28;padding:6px 8px;border-radius:9px;background:rgba(14,18,28,.92);border:1px solid #475569;color:#e2e8f0;font-family:"JetBrains Mono",monospace;font-size:9px;font-weight:700;cursor:pointer}
      .exp-drift-cfg.hidden{display:none!important}
      .exp-hud-ed-bar{position:fixed;left:8px;right:8px;top:52px;z-index:120;padding:8px 10px;border-radius:10px;background:rgba(10,14,22,.96);border:1.5px solid #f59e0b;box-shadow:0 8px 26px rgba(0,0,0,.78);display:flex;flex-direction:column;gap:6px}
      .exp-hud-ed-bar.hidden{display:none!important}
      .exp-hud-ed-row{display:flex;align-items:center;justify-content:space-between;gap:5px;flex-wrap:wrap}
      .exp-hud-ed-bar b{font-size:10px;color:#fde68a;font-family:"JetBrains Mono",monospace}
      .exp-hud-ed-bar .eb{padding:5px 8px;border-radius:6px;border:1px solid #334155;background:#1e293b;color:#f8fafc;font-family:"JetBrains Mono",monospace;font-size:9.5px;font-weight:700;cursor:pointer}
      .exp-hud-ed-bar .eb.ok{background:#15803d;border-color:#22c55e}
      .exp-hud-ed-bar .eb.rst{background:#7f1d1d;border-color:#ef4444}
      .exp-hud-editable{outline:2px dashed #f59e0b!important;outline-offset:2px;box-shadow:0 0 14px rgba(245,158,11,.45)!important;touch-action:none!important;user-select:none!important}
      .exp-hud-selected{outline:2.5px solid #38e89b!important;box-shadow:0 0 18px rgba(56,232,155,.7)!important}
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

  function resetRaceTracking(R) {
    const ND = window.ND;
    EXP_RT.raceRef = R;
    EXP_RT.obHeld = false;
    EXP_RT.obHeat = 0;
    EXP_RT.obBlown = false;
    EXP_RT.obWarnT = 0;
    EXP_RT.bogT = 0;
    EXP_RT.aiObActive = false;
    EXP_RT.aiObDone = false;
    EXP_RT.aiObLeft = 0;
    EXP_RT.lastGear = R.me?.gear || 1;

    // Определяем жёсткость ИИ соперника (чтобы драг перестал быть халявой!)
    const nm = String(R.nm || '');
    const isBoss = !!R.boss || /босс|трон|турнир|охот|гран-при/i.test(nm);
    const isPro = /сходк|война|эстафет|стрим|клан/i.test(nm) || (R.pr || 0) >= 40000;
    if (isBoss) {
      EXP_RT.aiTier = 'БОСС / ЭЛИТА';
      EXP_RT.aiPace = 1.055 + Math.random() * 0.035;
    } else if (isPro) {
      EXP_RT.aiTier = 'ПРОФИ';
      EXP_RT.aiPace = 1.015 + Math.random() * 0.035;
    } else {
      EXP_RT.aiTier = 'УЛИЧНЫЙ';
      EXP_RT.aiPace = 0.975 + Math.random() * 0.04;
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
        if (launchR > 0.91) {
          EXP_RT.bogT = Math.max(EXP_RT.bogT, 0.35);
          ND.say('ПЕРЕГАЗОВКА НА СТАРТЕ! БУКС!', 1.0);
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

      // 4. ЖЁСТКИЙ КОНКУРЕНТНЫЙ ИИ СОПЕРНИКА (НЕ ДАЁТ ПРОЕХАТЬ НА ХАЛЯВУ!)
      if (!R.ta && !R.live && !R.online && ai && ai.x < R.D) {
        // Базовая калибровка темпа ИИ по реальной энерговооружённости игрока (включая свапы и Phantom)
        const myPwr = (me.hp || 150) / Math.max(650, me.w || 1200);
        const aiPwr = (ai.hp || 150) / Math.max(650, ai.w || 1200);
        const pwrGap = Math.max(0, myPwr * EXP_RT.aiPace - aiPwr);
        const targetAccel = (11.5 + Math.min(42, myPwr * 34)) * EXP_RT.aiPace;

        // Уверенный старт и ровный разгон без провалов ИИ
        if (R.clock > 0.11) {
          const desiredV = Math.min(148, targetAccel * Math.pow(R.clock, 0.72) * (car?.isSpeedKing ? 1.18 : 1.0));
          if (ai.v < desiredV) {
            const catchRate = pwrGap > 0.05 ? 18 : 11;
            ai.v += Math.min(catchRate * dt, (desiredV - ai.v) * 2.6 * dt);
          }
        }

        // ИИ-Овербуст на 44–84% дистанции (давит тебя к финишу!)
        const progAi = ai.x / Math.max(100, R.D);
        if (!EXP_RT.aiObDone && progAi >= 0.44 && progAi <= 0.78) {
          EXP_RT.aiObActive = true;
          EXP_RT.aiObDone = true;
          EXP_RT.aiObLeft = EXP_RT.aiTier === 'БОСС / ЭЛИТА' ? 2.4 : 1.75;
          ND.say('! СОПЕРНИК ВКЛЮЧИЛ ОВЕРБУСТ!', 1.2);
        }
        if (EXP_RT.aiObActive && EXP_RT.aiObLeft > 0) {
          EXP_RT.aiObLeft -= dt;
          ai.v += (EXP_RT.aiTier === 'БОСС / ЭЛИТА' ? 11.5 : 8.2) * dt;
          ai.nit = true;
          if (Math.random() < 0.75) {
            ND.addPart(ai.x - 4.2, -33, -34, (Math.random() - 0.5) * 14, 0.15, '#ff4a5a', 4.6, 'dot', 0);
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
            // Награда за идеальный шифт
            me.v += 1.25;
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
    }

    updateLiveDragHud(R, tele);
  }

  function updateLiveDragHud(R, tele) {
    const hud = document.getElementById('expRaceHud');
    if (!hud || R.ph === 'finish') return;
    const kmh = Math.round(Math.max(0, (R.me?.v || 0) * 3.6));
    const remM = Math.max(0, Math.round(R.D - (R.me?.x || 0)));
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
  // КАСТОМИЗАЦИЯ КНОПОК УПРАВЛЕНИЯ (ГОРОД И ДРИФТ) — DRAG + РАЗМЕР + ПРОЗРАЧНОСТЬ
  // =========================================================================
  const HUD_KEY = 'nd_hud_layout_v1';
  const HUD_ED = { active: false, mode: '', selKey: '', els: new Map(), drag: null };

  function loadHudLayouts() {
    try { return JSON.parse(localStorage.getItem(HUD_KEY) || '{}'); } catch { return {}; }
  }
  function saveHudLayouts(obj) {
    try { localStorage.setItem(HUD_KEY, JSON.stringify(obj)); } catch {}
  }

  function getActiveDrivingMode() {
    if (document.body.classList.contains('city')) return 'city';
    if (document.body.classList.contains('drift')) return 'drift';
    return '';
  }

  function btnStableKey(el, idx) {
    if (el.id) return 'id_' + el.id;
    const txt = (el.textContent || '').replace(/\s+/g, '').slice(0, 12);
    return 'tx_' + (txt || idx);
  }

  function discoverControlButtons(mode) {
    const found = new Map();
    const skipIds = new Set(['dExit', 'dSnw', 'dRoom', 'expBtnHudEd', 'expDriftCfgBtn', 'hubFab', 'hubClose']);
    const knownIds = mode === 'city'
      ? ['bLt', 'bRt', 'bG', 'bB', 'bDr', 'bN', 'bSpot']
      : ['dLt', 'dRt', 'dL', 'dR', 'dGas', 'dG', 'dBrk', 'dB', 'dHb', 'dH', 'dDr', 'dN2o', 'dN'];

    knownIds.forEach(id => {
      const el = document.getElementById(id);
      if (el && el.offsetWidth > 16 && el.offsetHeight > 16) found.set(btnStableKey(el, 0), el);
    });

    // Универсальный поиск всех видимых кнопок управления в нижней половине экрана (работает и для дрифта с любыми ID!)
    const minY = window.innerHeight * 0.48;
    document.querySelectorAll('button').forEach((el, idx) => {
      if (skipIds.has(el.id)) return;
      if (el.closest('#expHudEdBar, #hubOverlay, #ugOverlay, #sheet, #nav, .top, .exp-city-side')) return;
      const st = getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden') return;
      const r = el.getBoundingClientRect();
      if (r.width < 28 || r.height < 24 || r.top < minY) return;
      const key = btnStableKey(el, idx);
      if (!found.has(key)) found.set(key, el);
    });
    return found;
  }

  function applySavedHudLayout(mode) {
    if (!mode) return;
    const all = loadHudLayouts();
    const map = all[mode];
    if (!map || !Object.keys(map).length) return;
    const btns = discoverControlButtons(mode);
    btns.forEach((el, key) => {
      const cfg = map[key];
      if (!cfg) return;
      if (!el.dataset.origStyleSaved) {
        el.dataset.origStyleSaved = '1';
        el.dataset.origStyle = el.getAttribute('style') || '';
      }
      el.style.position = 'fixed';
      el.style.left = Math.round(cfg.x * window.innerWidth) + 'px';
      el.style.top = Math.round(cfg.y * window.innerHeight) + 'px';
      el.style.right = 'auto';
      el.style.bottom = 'auto';
      el.style.margin = '0';
      el.style.transform = `scale(${cfg.sc || 1})`;
      el.style.transformOrigin = 'center center';
      el.style.opacity = String(cfg.op ?? 1);
      el.style.zIndex = '32';
    });
  }

  function ensureDriftCfgButton() {
    let b = document.getElementById('expDriftCfgBtn');
    if (!b) {
      b = document.createElement('button');
      b.id = 'expDriftCfgBtn';
      b.className = 'exp-drift-cfg hidden';
      b.textContent = '⚙ КНОПКИ';
      b.onclick = () => openHudEditor('drift');
      document.body.appendChild(b);
    }
    const inDrift = document.body.classList.contains('drift');
    b.classList.toggle('hidden', !inDrift || HUD_ED.active);
    if (inDrift && !HUD_ED.active) setTimeout(() => applySavedHudLayout('drift'), 120);
  }

  function ensureHudEdBar() {
    let bar = document.getElementById('expHudEdBar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'expHudEdBar';
      bar.className = 'exp-hud-ed-bar hidden';
      bar.innerHTML = `
        <div class="exp-hud-ed-row">
          <b id="expHudEdTitle">НАСТРОЙКА КНОПОК · ПЕРЕТАЩИ ПАЛЬЦЕМ</b>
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
    HUD_ED.active = true;
    HUD_ED.mode = m;
    HUD_ED.selKey = '';
    HUD_ED.els = discoverControlButtons(m);

    // Фиксируем текущие координаты всех кнопок в viewport, чтобы их можно было свободно тягать
    const all = loadHudLayouts();
    if (!all[m]) all[m] = {};
    HUD_ED.els.forEach((el, key) => {
      if (!el.dataset.origStyleSaved) {
        el.dataset.origStyleSaved = '1';
        el.dataset.origStyle = el.getAttribute('style') || '';
      }
      const r = el.getBoundingClientRect();
      if (!all[m][key]) {
        all[m][key] = { x: r.left / window.innerWidth, y: r.top / window.innerHeight, sc: 1, op: 1 };
      }
      el.style.position = 'fixed';
      el.style.left = Math.round(all[m][key].x * window.innerWidth) + 'px';
      el.style.top = Math.round(all[m][key].y * window.innerHeight) + 'px';
      el.style.right = 'auto';
      el.style.bottom = 'auto';
      el.style.margin = '0';
      el.style.width = Math.round(r.width) + 'px';
      el.style.height = Math.round(r.height) + 'px';
      el.style.transform = `scale(${all[m][key].sc || 1})`;
      el.style.transformOrigin = 'center center';
      el.style.opacity = String(all[m][key].op ?? 1);
      el.style.zIndex = '115';
      el.classList.add('exp-hud-editable');
    });
    saveHudLayouts(all);

    const bar = ensureHudEdBar();
    bar.classList.remove('hidden');
    document.getElementById('expHudEdTitle').textContent = `НАСТРОЙКА (${m === 'drift' ? 'ДРИФТ' : 'ГОРОД'}) · ТЯНИ КНОПКИ`;
    document.getElementById('expDriftCfgBtn')?.classList.add('hidden');
    window.ND?.say?.('ПЕРЕТАСКИВАЙ КНОПКИ КАК УДОБНО И ЖМИ ГОТОВО', 1.8);
  }

  function nudgeSelectedBtn(dSc, dOp) {
    if (!HUD_ED.active || !HUD_ED.selKey) {
      window.ND?.say?.('СНАЧАЛА НАЖМИ НА КНОПКУ, ЧТОБЫ ВЫБРАТЬ ЕЁ', 1.3);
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
    el.style.transform = `scale(${cfg.sc})`;
    el.style.opacity = String(cfg.op);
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
    HUD_ED.els.forEach(el => {
      el.classList.remove('exp-hud-editable', 'exp-hud-selected');
      el.style.zIndex = '32';
    });
    document.getElementById('expHudEdBar')?.classList.add('hidden');
    ensureDriftCfgButton();
    if (showToast) window.ND?.say?.('РАСКЛАДКА КНОПОК СОХРАНЕНА ✓', 1.5);
  }

  function bindHudEditorPointerCapture() {
    addEventListener('pointerdown', e => {
      if (!HUD_ED.active) return;
      if (e.target.closest('#expHudEdBar')) return;
      let hitKey = '', hitEl = null;
      HUD_ED.els.forEach((el, k) => {
        if (el === e.target || el.contains(e.target)) { hitKey = k; hitEl = el; }
      });
      if (!hitEl) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      HUD_ED.els.forEach(el => el.classList.remove('exp-hud-selected'));
      hitEl.classList.add('exp-hud-selected');
      HUD_ED.selKey = hitKey;
      const r = hitEl.getBoundingClientRect();
      HUD_ED.drag = {
        key: hitKey, el: hitEl, pid: e.pointerId,
        startX: e.clientX, startY: e.clientY,
        origL: parseFloat(hitEl.style.left) || r.left,
        origT: parseFloat(hitEl.style.top) || r.top
      };
    }, true);

    addEventListener('pointermove', e => {
      if (!HUD_ED.active || !HUD_ED.drag || e.pointerId !== HUD_ED.drag.pid) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const d = HUD_ED.drag;
      const nx = Math.max(4, Math.min(window.innerWidth - 44, d.origL + (e.clientX - d.startX)));
      const ny = Math.max(106, Math.min(window.innerHeight - 44, d.origT + (e.clientY - d.startY)));
      d.el.style.left = Math.round(nx) + 'px';
      d.el.style.top = Math.round(ny) + 'px';
    }, true);

    const endDrag = e => {
      if (!HUD_ED.active || !HUD_ED.drag || e.pointerId !== HUD_ED.drag.pid) return;
      e.stopImmediatePropagation();
      const d = HUD_ED.drag;
      const all = loadHudLayouts();
      if (!all[HUD_ED.mode]) all[HUD_ED.mode] = {};
      const prev = all[HUD_ED.mode][d.key] || { sc: 1, op: 1 };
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
    setInterval(cleanCustomCarThumbs, 600);
    cleanCustomCarThumbs();
    window.NDExpCore = { state: EXP_RT, startCityOperation, evalSurfaceMeta, isPurgeNow };
    requestAnimationFrame(loop);
  }

  install();
})();
