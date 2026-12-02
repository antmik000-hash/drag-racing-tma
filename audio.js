(() => {
  'use strict';

  // Индивидуальные акустические профили для каждого типа двигателя
  const ENGINE_PROFILES = {
    i4:     { base: 24, top: 155, w1: 'sawtooth', w2: 'triangle', h2: 2.0,  h3: 0.5,  lope: 7.5,  cutoff: 680,  drive: 18, rasp: 0.25 },
    boxer:  { base: 21, top: 138, w1: 'sawtooth', w2: 'sawtooth', h2: 1.48, h3: 0.5,  lope: 11.0, cutoff: 520,  drive: 24, rasp: 0.35 },
    rotary: { base: 34, top: 245, w1: 'sawtooth', w2: 'square',   h2: 2.01, h3: 3.0,  lope: 15.0, cutoff: 1150, drive: 20, rasp: 0.48 },
    i5:     { base: 25, top: 172, w1: 'sawtooth', w2: 'triangle', h2: 2.5,  h3: 1.25, lope: 8.5,  cutoff: 820,  drive: 22, rasp: 0.36 },
    i6:     { base: 28, top: 185, w1: 'sawtooth', w2: 'triangle', h2: 1.5,  h3: 3.0,  lope: 5.2,  cutoff: 920,  drive: 16, rasp: 0.32 },
    v6:     { base: 26, top: 168, w1: 'sawtooth', w2: 'sawtooth', h2: 1.5,  h3: 0.75, lope: 6.5,  cutoff: 780,  drive: 20, rasp: 0.30 },
    v8:     { base: 18, top: 126, w1: 'sawtooth', w2: 'square',   h2: 0.5,  h3: 1.5,  lope: 12.5, cutoff: 480,  drive: 30, rasp: 0.40 },
    v10:    { base: 33, top: 235, w1: 'sawtooth', w2: 'triangle', h2: 2.5,  h3: 1.25, lope: 6.0,  cutoff: 1380, drive: 18, rasp: 0.45 },
    v12:    { base: 38, top: 270, w1: 'sawtooth', w2: 'triangle', h2: 1.5,  h3: 3.0,  lope: 4.5,  cutoff: 1550, drive: 15, rasp: 0.42 },
    w16:    { base: 22, top: 176, w1: 'sawtooth', w2: 'square',   h2: 2.0,  h3: 0.5,  lope: 6.0,  cutoff: 980,  drive: 26, rasp: 0.38 }
  };

  let ctx = null, master = null, noiseBuf = null;
  let o1 = null, o2 = null, o3 = null, g1 = null, g2 = null, g3 = null;
  let lfo = null, lfoGain = null, shaper = null, engFilter = null, engOut = null;
  let turboOsc = null, turboGain = null, turboFilter = null;
  let tireSrc = null, tireFilter = null, tireGain = null;
  let n2oSrc = null, n2oFilter = null, n2oGain = null;

  let curType = 'i4';
  let enabled = true;
  let volume = 0.65;
  let lastBoost = 0;

  function makeCurve(amount) {
    const n = 256, curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = ((3 + amount) * x * 20 * (Math.PI / 180)) / (Math.PI + amount * Math.abs(x));
    }
    return curve;
  }

  function buildNoise(c) {
    const len = c.sampleRate * 2;
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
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
      master = ctx.createGain();
      master.gain.value = enabled ? volume : 0;
      master.connect(ctx.destination);
      noiseBuf = buildNoise(ctx);

      // Основной тракт двигателя: 3 гармоники + дисторшн + резонансный фильтр выхлопа
      o1 = ctx.createOscillator(); o2 = ctx.createOscillator(); o3 = ctx.createOscillator();
      g1 = ctx.createGain(); g2 = ctx.createGain(); g3 = ctx.createGain();
      g1.gain.value = 0.55; g2.gain.value = 0.30; g3.gain.value = 0.22;

      shaper = ctx.createWaveShaper();
      shaper.curve = makeCurve(18);
      shaper.oversample = '2x';

      engFilter = ctx.createBiquadFilter();
      engFilter.type = 'lowpass';
      engFilter.frequency.value = 600;
      engFilter.Q.value = 2.4;

      engOut = ctx.createGain();
      engOut.gain.value = 0;

      // Лёгкая пульсация холостого хода (cam lope)
      lfo = ctx.createOscillator();
      lfo.frequency.value = 8;
      lfoGain = ctx.createGain();
      lfoGain.gain.value = 0;
      lfo.connect(lfoGain);
      lfoGain.connect(engOut.gain);

      o1.connect(g1); o2.connect(g2); o3.connect(g3);
      g1.connect(shaper); g2.connect(shaper); g3.connect(shaper);
      shaper.connect(engFilter);
      engFilter.connect(engOut);
      engOut.connect(master);

      o1.start(); o2.start(); o3.start(); lfo.start();

      // Свист турбины
      turboOsc = ctx.createOscillator();
      turboOsc.type = 'sine';
      turboOsc.frequency.value = 1800;
      turboFilter = ctx.createBiquadFilter();
      turboFilter.type = 'bandpass';
      turboFilter.frequency.value = 2800;
      turboFilter.Q.value = 4.5;
      turboGain = ctx.createGain();
      turboGain.gain.value = 0;
      turboOsc.connect(turboFilter);
      turboFilter.connect(turboGain);
      turboGain.connect(master);
      turboOsc.start();

      // Визг шин / дрифт
      tireSrc = ctx.createBufferSource();
      tireSrc.buffer = noiseBuf;
      tireSrc.loop = true;
      tireFilter = ctx.createBiquadFilter();
      tireFilter.type = 'bandpass';
      tireFilter.frequency.value = 1150;
      tireFilter.Q.value = 7.5;
      tireGain = ctx.createGain();
      tireGain.gain.value = 0;
      tireSrc.connect(tireFilter);
      tireFilter.connect(tireGain);
      tireGain.connect(master);
      tireSrc.start();

      // Реактивное шипение N2O
      n2oSrc = ctx.createBufferSource();
      n2oSrc.buffer = noiseBuf;
      n2oSrc.loop = true;
      n2oFilter = ctx.createBiquadFilter();
      n2oFilter.type = 'highpass';
      n2oFilter.frequency.value = 2200;
      n2oGain = ctx.createGain();
      n2oGain.gain.value = 0;
      n2oSrc.connect(n2oFilter);
      n2oFilter.connect(n2oGain);
      n2oGain.connect(master);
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
    shaper.curve = makeCurve(p.drive);
    lfo.frequency.setTargetAtTime(p.lope, ctx.currentTime, 0.05);
  }

  // Главный апдейт звука двигателя, турбины, шин и N2O на каждом кадре
  function updateEngine(opts) {
    if (!ctx || !engOut) return;
    const t = ctx.currentTime;
    if (!opts || !opts.on || !enabled) {
      engOut.gain.setTargetAtTime(0, t, 0.06);
      lfoGain.gain.setTargetAtTime(0, t, 0.05);
      turboGain.gain.setTargetAtTime(0, t, 0.05);
      tireGain.gain.setTargetAtTime(0, t, 0.06);
      n2oGain.gain.setTargetAtTime(0, t, 0.05);
      return;
    }
    if (opts.type && opts.type !== curType) setEngineType(opts.type);
    const p = ENGINE_PROFILES[curType];
    const maxRpm = opts.maxRpm || 7800;
    const rpm = Math.max(850, Math.min(maxRpm * 1.05, opts.rpm || 1000));
    const norm = Math.max(0, Math.min(1.05, (rpm - 850) / (maxRpm - 850)));
    const load = opts.throttle ? 1 : 0.35;

    const f1 = p.base + Math.pow(norm, 1.08) * (p.top - p.base);
    o1.frequency.setTargetAtTime(f1, t, 0.025);
    o2.frequency.setTargetAtTime(f1 * p.h2, t, 0.025);
    o3.frequency.setTargetAtTime(f1 * p.h3, t, 0.025);

    const cut = p.cutoff * (0.42 + norm * 1.45 + load * 0.55);
    engFilter.frequency.setTargetAtTime(Math.min(5200, cut), t, 0.03);
    engFilter.Q.setTargetAtTime(1.6 + p.rasp * 3.5 * load, t, 0.04);

    const engLevel = (0.095 + norm * 0.065) * (0.68 + load * 0.35);
    engOut.gain.setTargetAtTime(engLevel, t, 0.035);
    // Лёгкая «дрожь» выхлопа на холостых
    lfoGain.gain.setTargetAtTime((1 - Math.min(1, norm * 2.4)) * 0.022, t, 0.05);

    // Турбина + автоматический сброс давления (блоу-офф)
    const hasTurbo = !!opts.hasTurbo;
    const boost = hasTurbo && opts.throttle ? Math.max(0, norm - 0.25) : 0;
    if (hasTurbo) {
      turboOsc.frequency.setTargetAtTime(1750 + boost * 3400, t, 0.04);
      turboFilter.frequency.setTargetAtTime(2100 + boost * 3200, t, 0.04);
      turboGain.gain.setTargetAtTime(boost * 0.045, t, 0.05);
      if (lastBoost > 0.35 && boost < 0.08) blowOff();
    } else {
      turboGain.gain.setTargetAtTime(0, t, 0.05);
    }
    lastBoost = boost;

    // Визг шин (зависит от угла заноса/пробуксовки и износа резины)
    const slip = Math.max(0, Math.min(1, opts.slip || 0));
    tireFilter.frequency.setTargetAtTime(980 + slip * 540 + (opts.wet ? -260 : 0), t, 0.04);
    tireGain.gain.setTargetAtTime(slip * (opts.wet ? 0.045 : 0.085), t, 0.04);

    // Закись азота
    n2oGain.gain.setTargetAtTime(opts.nit ? 0.085 : 0, t, 0.04);
  }

  // Блоу-офф турбины («пшш-ту-ту-ту»)
  function blowOff() {
    if (!ctx || !enabled || !noiseBuf) return;
    try {
      const t = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const flt = ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(3400, t);
      flt.frequency.exponentialRampToValueAtTime(1100, t + 0.26);
      flt.Q.value = 3.2;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.09, t);
      g.gain.setValueAtTime(0.025, t + 0.06);
      g.gain.setValueAtTime(0.075, t + 0.11);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      src.connect(flt); flt.connect(g); g.connect(master);
      src.start(t); src.stop(t + 0.3);
    } catch {}
  }

  // Прострел выхлопа на переключении / отсечке
  function backfire(strong = false) {
    if (!ctx || !enabled || !noiseBuf) return;
    try {
      const t = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(strong ? 900 : 620, t);
      flt.frequency.exponentialRampToValueAtTime(95, t + 0.16);
      const g = ctx.createGain();
      g.gain.setValueAtTime(strong ? 0.22 : 0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + (strong ? 0.19 : 0.13));
      src.connect(flt); flt.connect(g); g.connect(master);
      src.start(t); src.stop(t + 0.22);
    } catch {}
  }

  // Удар подвески на кочке/неровности трассы
  function bumpThump(intensity = 0.6) {
    if (!ctx || !enabled) return;
    try {
      const t = ctx.currentTime;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(95, t);
      o.frequency.exponentialRampToValueAtTime(32, t + 0.09);
      g.gain.setValueAtTime(0.14 * Math.min(1, intensity), t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
      o.connect(g); g.connect(master);
      o.start(t); o.stop(t + 0.11);
    } catch {}
  }

  // Переключение передачи (механический щелчок + отстрел + сброс турбины)
  function shift(perfect, hasTurbo) {
    if (!ctx || !enabled) return;
    beep(perfect ? 880 : 320, 0.055, 'triangle', 0.05);
    backfire(perfect);
    if (hasTurbo) blowOff();
  }

  function beep(freq, dur = 0.06, type = 'triangle', vol = 0.05) {
    if (!ctx || !enabled) return;
    try {
      const t = ctx.currentTime;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g); g.connect(master);
      o.start(t); o.stop(t + dur + 0.01);
    } catch {}
  }

  window.NDAudio = {
    init, setConfig, setEngineType, updateEngine,
    blowOff, backfire, bumpThump, shift, beep,
    PROFILES: ENGINE_PROFILES
  };
})();
