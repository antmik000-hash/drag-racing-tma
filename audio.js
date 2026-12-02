(() => {
  'use strict';

  // Реалистичные акустические профили двигателей (цилиндровый порядок, обертоны, резонансы выхлопа)
  const ENGINE_PROFILES = {
    i4:     { base: 26, top: 162, w1: 'sawtooth', w2: 'triangle', h2: 2.0,  h3: 0.5,  lope: 8.5,  boom: 145, rasp: 720,  drive: 22, intake: 0.28 },
    boxer:  { base: 22, top: 142, w1: 'sawtooth', w2: 'sawtooth', h2: 1.49, h3: 0.5,  lope: 12.5, boom: 120, rasp: 560,  drive: 28, intake: 0.32 },
    rotary: { base: 36, top: 262, w1: 'sawtooth', w2: 'square',   h2: 2.01, h3: 3.0,  lope: 16.0, boom: 220, rasp: 1350, drive: 24, intake: 0.36 },
    i5:     { base: 27, top: 178, w1: 'sawtooth', w2: 'triangle', h2: 2.5,  h3: 1.25, lope: 9.2,  boom: 165, rasp: 880,  drive: 25, intake: 0.34 },
    i6:     { base: 29, top: 192, w1: 'sawtooth', w2: 'triangle', h2: 1.5,  h3: 3.0,  lope: 5.5,  boom: 175, rasp: 980,  drive: 19, intake: 0.30 },
    v6:     { base: 26, top: 174, w1: 'sawtooth', w2: 'sawtooth', h2: 1.5,  h3: 0.75, lope: 7.0,  boom: 155, rasp: 820,  drive: 24, intake: 0.31 },
    v8:     { base: 18, top: 128, w1: 'sawtooth', w2: 'square',   h2: 0.5,  h3: 1.5,  lope: 13.5, boom: 105, rasp: 490,  drive: 34, intake: 0.35 },
    v10:    { base: 34, top: 248, w1: 'sawtooth', w2: 'triangle', h2: 2.5,  h3: 1.25, lope: 6.2,  boom: 205, rasp: 1480, drive: 20, intake: 0.38 },
    v12:    { base: 39, top: 282, w1: 'sawtooth', w2: 'triangle', h2: 1.5,  h3: 3.0,  lope: 4.8,  boom: 230, rasp: 1680, drive: 17, intake: 0.36 },
    w16:    { base: 23, top: 182, w1: 'sawtooth', w2: 'square',   h2: 2.0,  h3: 0.5,  lope: 6.5,  boom: 135, rasp: 1080, drive: 29, intake: 0.42 }
  };

  let ctx = null, master = null, comp = null, noiseBuf = null;
  let o1 = null, o2 = null, o3 = null, g1 = null, g2 = null, g3 = null;
  let lfo = null, lfoGain = null, shaper = null, boomFlt = null, raspFlt = null, engOut = null;
  let intakeSrc = null, intakeFlt = null, intakeGain = null;
  let whineOsc = null, whineGain = null;
  let turboOsc = null, turboFlt = null, turboGain = null;
  let tireSrc = null, tireFlt1 = null, tireFlt2 = null, tireGain = null;
  let n2oSrc = null, n2oFlt = null, n2oGain = null;

  let curType = 'i4', enabled = true, volume = 0.65, lastBoost = 0, lastScrape = 0;

  // Асимметричная «ламповая» кривая насыщения — убирает пластмассовый синт-призвук
  function makeWarmDrive(amount) {
    const n = 512, curve = new Float32Array(n);
    const k = amount * 1.4;
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      const asym = x >= 0 ? x * 1.12 : x * 0.92;
      curve[i] = Math.tanh(asym * (1.2 + k * 0.08));
    }
    return curve;
  }

  function buildNoise(c) {
    const len = c.sampleRate * 2;
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      // Смешиваем белый и розовый шум для естественного звучания воздуха и резины
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      d[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + w * 0.42)));
    }
    return buf;
  }

  function init() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      ctx = new AC();
      comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 6;
      comp.attack.value = 0.005;
      comp.release.value = 0.14;

      master = ctx.createGain();
      master.gain.value = enabled ? volume : 0;
      comp.connect(master);
      master.connect(ctx.destination);
      noiseBuf = buildNoise(ctx);

      // 1. Основной тракт двигателя: 3 гармоники -> насыщение -> 2-полосный резонанс выхлопа
      o1 = ctx.createOscillator(); o2 = ctx.createOscillator(); o3 = ctx.createOscillator();
      g1 = ctx.createGain(); g2 = ctx.createGain(); g3 = ctx.createGain();
      g1.gain.value = 0.56; g2.gain.value = 0.30; g3.gain.value = 0.24;

      shaper = ctx.createWaveShaper();
      shaper.curve = makeWarmDrive(22);
      shaper.oversample = '2x';

      boomFlt = ctx.createBiquadFilter();
      boomFlt.type = 'lowshelf';
      boomFlt.frequency.value = 160;
      boomFlt.gain.value = 7;

      raspFlt = ctx.createBiquadFilter();
      raspFlt.type = 'lowpass';
      raspFlt.frequency.value = 750;
      raspFlt.Q.value = 2.6;

      engOut = ctx.createGain();
      engOut.gain.value = 0;

      // Пульсация распредвала на холостых (cam lope)
      lfo = ctx.createOscillator();
      lfo.frequency.value = 9;
      lfoGain = ctx.createGain();
      lfoGain.gain.value = 0;
      lfo.connect(lfoGain);
      lfoGain.connect(engOut.gain);

      o1.connect(g1); o2.connect(g2); o3.connect(g3);
      g1.connect(shaper); g2.connect(shaper); g3.connect(shaper);
      shaper.connect(boomFlt);
      boomFlt.connect(raspFlt);
      raspFlt.connect(engOut);
      engOut.connect(comp);
      o1.start(); o2.start(); o3.start(); lfo.start();

      // 2. Шум впуска воздуха / дросселя (живой «вдох» двигателя при нажатии газа)
      intakeSrc = ctx.createBufferSource();
      intakeSrc.buffer = noiseBuf;
      intakeSrc.loop = true;
      intakeFlt = ctx.createBiquadFilter();
      intakeFlt.type = 'bandpass';
      intakeFlt.frequency.value = 460;
      intakeFlt.Q.value = 1.6;
      intakeGain = ctx.createGain();
      intakeGain.gain.value = 0;
      intakeSrc.connect(intakeFlt);
      intakeFlt.connect(intakeGain);
      intakeGain.connect(comp);
      intakeSrc.start();

      // 3. Лёгкий механический вой прямозубой КПП на скорости
      whineOsc = ctx.createOscillator();
      whineOsc.type = 'triangle';
      whineOsc.frequency.value = 600;
      whineGain = ctx.createGain();
      whineGain.gain.value = 0;
      whineOsc.connect(whineGain);
      whineGain.connect(comp);
      whineOsc.start();

      // 4. Свист турбины
      turboOsc = ctx.createOscillator();
      turboOsc.type = 'sine';
      turboOsc.frequency.value = 1900;
      turboFlt = ctx.createBiquadFilter();
      turboFlt.type = 'bandpass';
      turboFlt.frequency.value = 3000;
      turboFlt.Q.value = 5.0;
      turboGain = ctx.createGain();
      turboGain.gain.value = 0;
      turboOsc.connect(turboFlt);
      turboFlt.connect(turboGain);
      turboGain.connect(comp);
      turboOsc.start();

      // 5. Двойной реалистичный визг резины
      tireSrc = ctx.createBufferSource();
      tireSrc.buffer = noiseBuf;
      tireSrc.loop = true;
      tireFlt1 = ctx.createBiquadFilter();
      tireFlt1.type = 'bandpass';
      tireFlt1.frequency.value = 960;
      tireFlt1.Q.value = 10;
      tireFlt2 = ctx.createBiquadFilter();
      tireFlt2.type = 'peaking';
      tireFlt2.frequency.value = 1850;
      tireFlt2.gain.value = 8;
      tireGain = ctx.createGain();
      tireGain.gain.value = 0;
      tireSrc.connect(tireFlt1);
      tireFlt1.connect(tireFlt2);
      tireFlt2.connect(tireGain);
      tireGain.connect(comp);
      tireSrc.start();

      // 6. Закись азота N2O
      n2oSrc = ctx.createBufferSource();
      n2oSrc.buffer = noiseBuf;
      n2oSrc.loop = true;
      n2oFlt = ctx.createBiquadFilter();
      n2oFlt.type = 'highpass';
      n2oFlt.frequency.value = 2400;
      n2oGain = ctx.createGain();
      n2oGain.gain.value = 0;
      n2oSrc.connect(n2oFlt);
      n2oFlt.connect(n2oGain);
      n2oGain.connect(comp);
      n2oSrc.start();

      setEngineType(curType);
    } catch {
      ctx = null;
    }
  }

  function setConfig(sndOn, vol) {
    enabled = !!sndOn;
    volume = Math.max(0, Math.min(1, Number(vol ?? 0.65)));
    if (master && ctx) master.gain.setTargetAtTime(enabled ? volume : 0, ctx.currentTime, 0.04);
  }

  function setEngineType(type) {
    curType = ENGINE_PROFILES[type] ? type : 'i4';
    if (!ctx || !o1) return;
    const p = ENGINE_PROFILES[curType];
    o1.type = p.w1;
    o2.type = p.w2;
    o3.type = 'triangle';
    shaper.curve = makeWarmDrive(p.drive);
    boomFlt.frequency.setTargetAtTime(p.boom, ctx.currentTime, 0.05);
    lfo.frequency.setTargetAtTime(p.lope, ctx.currentTime, 0.05);
  }

  function updateEngine(opts) {
    if (!ctx || !engOut) return;
    const t = ctx.currentTime;
    if (!opts || !opts.on || !enabled) {
      engOut.gain.setTargetAtTime(0, t, 0.06);
      lfoGain.gain.setTargetAtTime(0, t, 0.05);
      intakeGain.gain.setTargetAtTime(0, t, 0.05);
      whineGain.gain.setTargetAtTime(0, t, 0.05);
      turboGain.gain.setTargetAtTime(0, t, 0.05);
      tireGain.gain.setTargetAtTime(0, t, 0.06);
      n2oGain.gain.setTargetAtTime(0, t, 0.05);
      return;
    }
    if (opts.type && opts.type !== curType) setEngineType(opts.type);
    const p = ENGINE_PROFILES[curType];
    const maxRpm = opts.maxRpm || 7800;
    const rpm = Math.max(850, Math.min(maxRpm * 1.06, opts.rpm || 1000));
    const norm = Math.max(0, Math.min(1.06, (rpm - 850) / (maxRpm - 850)));
    const load = opts.throttle ? 1 : 0.28;

    // Небольшая живая микро-модуляция частоты при отсечке
    const revCut = norm > 0.97 && opts.throttle ? ((Math.floor(t * 28) & 1) ? 0.94 : 1.02) : 1;
    const f1 = (p.base + Math.pow(norm, 1.1) * (p.top - p.base)) * revCut;
    o1.frequency.setTargetAtTime(f1, t, 0.022);
    o2.frequency.setTargetAtTime(f1 * p.h2, t, 0.022);
    o3.frequency.setTargetAtTime(f1 * p.h3, t, 0.022);

    const cut = p.rasp * (0.38 + norm * 1.65 + load * 0.65);
    raspFlt.frequency.setTargetAtTime(Math.min(5800, cut), t, 0.028);
    raspFlt.Q.setTargetAtTime(1.5 + load * 2.2 + norm * 1.4, t, 0.04);

    const engLevel = (0.11 + norm * 0.075) * (0.64 + load * 0.38);
    engOut.gain.setTargetAtTime(engLevel, t, 0.032);
    lfoGain.gain.setTargetAtTime((1 - Math.min(1, norm * 2.6)) * 0.028, t, 0.05);

    // Воздушный впуск двигателя
    intakeFlt.frequency.setTargetAtTime(280 + norm * 1350 + load * 320, t, 0.04);
    intakeGain.gain.setTargetAtTime(p.intake * (0.04 + norm * 0.14) * load, t, 0.04);

    // Вой КПП на высокой скорости
    const spd = Math.max(0, opts.speed || 0);
    whineOsc.frequency.setTargetAtTime(320 + spd * 11 + norm * 420, t, 0.04);
    whineGain.gain.setTargetAtTime(spd > 15 ? Math.min(0.022, (spd - 15) * 0.00028) : 0, t, 0.05);

    // Турбина + флаттер при сбросе газа
    const hasTurbo = !!opts.hasTurbo;
    const boost = hasTurbo && opts.throttle ? Math.max(0, norm - 0.24) : 0;
    if (hasTurbo) {
      turboOsc.frequency.setTargetAtTime(1800 + boost * 3700, t, 0.04);
      turboFlt.frequency.setTargetAtTime(2200 + boost * 3500, t, 0.04);
      turboGain.gain.setTargetAtTime(boost * 0.048, t, 0.05);
      if (lastBoost > 0.32 && boost < 0.08) blowOff();
    } else {
      turboGain.gain.setTargetAtTime(0, t, 0.05);
    }
    lastBoost = boost;

    // Визг шин (в воздухе тихо!)
    const slip = opts.airborne ? 0 : Math.max(0, Math.min(1, opts.slip || 0));
    tireFlt1.frequency.setTargetAtTime(880 + slip * 520 + (opts.wet ? -240 : 0), t, 0.035);
    tireGain.gain.setTargetAtTime(slip * (opts.wet ? 0.055 : 0.115), t, 0.035);

    // Скрежет обода при пробитом колесе
    if (opts.punctured && !opts.airborne && spd > 6 && t - lastScrape > 0.22) {
      lastScrape = t;
      rimScrape(Math.min(1, spd / 40));
    }

    // Закись азота
    n2oGain.gain.setTargetAtTime(opts.nit ? 0.095 : 0, t, 0.04);
  }

  // Реалистичный турбо-флаттер («ст-ту-ту-ту»)
  function blowOff() {
    if (!ctx || !enabled || !noiseBuf) return;
    try {
      const t = ctx.currentTime;
      const src = ctx.createBufferSource(); src.buffer = noiseBuf;
      const flt = ctx.createBiquadFilter(); flt.type = 'bandpass'; flt.Q.value = 5.2;
      flt.frequency.setValueAtTime(3600, t);
      flt.frequency.exponentialRampToValueAtTime(1250, t + 0.34);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.095, t);
      g.gain.setValueAtTime(0.02, t + 0.055);
      g.gain.setValueAtTime(0.085, t + 0.105);
      g.gain.setValueAtTime(0.018, t + 0.16);
      g.gain.setValueAtTime(0.06, t + 0.21);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      src.connect(flt); flt.connect(g); g.connect(comp);
      src.start(t); src.stop(t + 0.36);
    } catch {}
  }

  // Двойной прострел выхлопа
  function backfire(strong = false) {
    if (!ctx || !enabled || !noiseBuf) return;
    const pop = (delay, amp) => {
      try {
        const t = ctx.currentTime + delay;
        const src = ctx.createBufferSource(); src.buffer = noiseBuf;
        const flt = ctx.createBiquadFilter(); flt.type = 'lowpass';
        flt.frequency.setValueAtTime(strong ? 1050 : 680, t);
        flt.frequency.exponentialRampToValueAtTime(85, t + 0.16);
        const g = ctx.createGain();
        g.gain.setValueAtTime(amp, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
        src.connect(flt); flt.connect(g); g.connect(comp);
        src.start(t); src.stop(t + 0.2);
      } catch {}
    };
    pop(0, strong ? 0.28 : 0.16);
    if (strong) pop(0.075, 0.19);
  }

  // Взрыв / прокол покрышки!
  function blowout() {
    if (!ctx || !enabled || !noiseBuf) return;
    try {
      const t = ctx.currentTime;
      const src = ctx.createBufferSource(); src.buffer = noiseBuf;
      const flt = ctx.createBiquadFilter(); flt.type = 'lowpass';
      flt.frequency.setValueAtTime(1800, t);
      flt.frequency.exponentialRampToValueAtTime(120, t + 0.32);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.45, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      src.connect(flt); flt.connect(g); g.connect(comp);
      src.start(t); src.stop(t + 0.38);

      const o = ctx.createOscillator(), og = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(28, t + 0.22);
      og.gain.setValueAtTime(0.35, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      o.connect(og); og.connect(comp); o.start(t); o.stop(t + 0.26);
    } catch {}
  }

  function rimScrape(intensity = 0.5) {
    if (!ctx || !enabled || !noiseBuf) return;
    try {
      const t = ctx.currentTime;
      const src = ctx.createBufferSource(); src.buffer = noiseBuf;
      const flt = ctx.createBiquadFilter(); flt.type = 'bandpass'; flt.frequency.value = 2600; flt.Q.value = 6;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.08 * intensity, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      src.connect(flt); flt.connect(g); g.connect(comp);
      src.start(t); src.stop(t + 0.2);
    } catch {}
  }

  function bumpThump(intensity = 0.6) {
    if (!ctx || !enabled) return;
    try {
      const t = ctx.currentTime;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(102, t); o.frequency.exponentialRampToValueAtTime(30, t + 0.1);
      g.gain.setValueAtTime(0.18 * Math.min(1, intensity), t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      o.connect(g); g.connect(comp); o.start(t); o.stop(t + 0.13);
    } catch {}
  }

  function jumpLand(intensity = 0.8) {
    bumpThump(intensity * 1.4);
    rimScrape(intensity * 0.9);
  }

  function shift(perfect, hasTurbo) {
    if (!ctx || !enabled) return;
    beep(perfect ? 880 : 310, 0.055, 'triangle', 0.05);
    backfire(perfect);
    if (hasTurbo) blowOff();
  }

  function beep(freq, dur = 0.06, type = 'triangle', vol = 0.05) {
    if (!ctx || !enabled) return;
    try {
      const t = ctx.currentTime;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g); g.connect(comp); o.start(t); o.stop(t + dur + 0.01);
    } catch {}
  }

  window.NDAudio = {
    init, setConfig, setEngineType, updateEngine,
    blowOff, backfire, bumpThump, jumpLand, blowout, shift, beep,
    PROFILES: ENGINE_PROFILES
  };
})();
