(() => {
  'use strict';

  // ===== 6 КАТЕГОРИЙ · 44 НАКЛЕЙКИ =====
  const CATS = [
    ['logo', 'БРЕНДЫ'],
    ['racing', 'ГОНКИ'],
    ['jdm', 'JDM'],
    ['street', 'УЛИЦА'],
    ['flame', 'ГРАФИКА'],
    ['icon', 'СИМВОЛЫ']
  ];

  const ITEMS = [
    { id: 'st_apex',    cat: 'logo',   name: 'APEX',        pr: 900,  col: '#e8ecf4' },
    { id: 'st_turbo',   cat: 'logo',   name: 'TURBO',       pr: 1100, col: '#d99a38' },
    { id: 'st_nitro',   cat: 'logo',   name: 'N2O PRO',     pr: 1200, col: '#4692cc' },
    { id: 'st_night',   cat: 'logo',   name: 'NIGHT',       pr: 1000, col: '#b83242' },
    { id: 'st_bremb',   cat: 'logo',   name: 'BREMBO-X',    pr: 1400, col: '#c93446' },
    { id: 'st_boost',   cat: 'logo',   name: 'BOOST 2.5B',  pr: 1500, col: '#e8ba4a' },
    { id: 'st_forge',   cat: 'logo',   name: 'FORGED',      pr: 1300, col: '#cfd6e0' },
    { id: 'st_stage',   cat: 'logo',   name: 'STAGE 3',     pr: 1600, col: '#3fb977' },

    { id: 'st_num01',   cat: 'racing', name: 'НОМЕР 01',    pr: 800,  col: '#e8ecf4' },
    { id: 'st_num77',   cat: 'racing', name: 'НОМЕР 77',    pr: 1000, col: '#d99a38' },
    { id: 'st_num99',   cat: 'racing', name: 'НОМЕР 99',    pr: 1100, col: '#c93446' },
    { id: 'st_num666',  cat: 'racing', name: 'НОМЕР 666',   pr: 1800, col: '#b83242' },
    { id: 'st_stripe',  cat: 'racing', name: 'ПОЛОСЫ',      pr: 1200, col: '#b83242' },
    { id: 'st_check',   cat: 'racing', name: 'ШАШКИ',       pr: 1300, col: '#e8ecf4' },
    { id: 'st_arrow',   cat: 'racing', name: 'БУКСИР ▸',    pr: 900,  col: '#e05252' },
    { id: 'st_gtcup',   cat: 'racing', name: 'GT CUP',      pr: 1600, col: '#e8ba4a' },

    { id: 'st_kanji',   cat: 'jdm',    name: 'СКОРОСТЬ 速', pr: 1400, col: '#e8ecf4' },
    { id: 'st_kdrift',  cat: 'jdm',    name: 'ДРИФТ 漂',    pr: 1500, col: '#d99a38' },
    { id: 'st_kghost',  cat: 'jdm',    name: 'ПРИЗРАК 鬼',  pr: 1700, col: '#b83242' },
    { id: 'st_sun',     cat: 'jdm',    name: 'СОЛНЦЕ',      pr: 1600, col: '#b83242' },
    { id: 'st_sakura',  cat: 'jdm',    name: 'САКУРА',      pr: 1550, col: '#e682c0' },
    { id: 'st_touge',   cat: 'jdm',    name: 'TOUGE',       pr: 1300, col: '#d99a38' },
    { id: 'st_wakaba',  cat: 'jdm',    name: 'WAKABA',      pr: 1200, col: '#3fb977' },
    { id: 'st_oni',     cat: 'jdm',    name: 'МАСКА ONI',   pr: 2200, col: '#c93446' },

    { id: 'st_bpan',    cat: 'street', name: 'STANCE',      pr: 1100, col: '#e8ecf4' },
    { id: 'st_vfts',    cat: 'street', name: 'VFTS RALLY',  pr: 1500, col: '#d99a38' },
    { id: 'st_oper',    cat: 'street', name: 'STREET 777',  pr: 1600, col: '#e8ecf4' },
    { id: 'st_drift',   cat: 'street', name: 'БОКОМ',       pr: 1250, col: '#c93446' },
    { id: 'st_low',     cat: 'street', name: 'LOW & SLOW',  pr: 1300, col: '#52a5e0' },
    { id: 'st_outlaw',  cat: 'street', name: 'OUTLAW',      pr: 1700, col: '#b83242' },
    { id: 'st_no_cop',  cat: 'street', name: 'NO LIMITS',   pr: 1450, col: '#e8ba4a' },

    { id: 'st_flame',   cat: 'flame',  name: 'ПЛАМЯ',       pr: 1700, col: '#d96b2b' },
    { id: 'st_bolt',    cat: 'flame',  name: 'МОЛНИЯ',      pr: 1450, col: '#d99a38' },
    { id: 'st_claw',    cat: 'flame',  name: 'КОГТИ',       pr: 1850, col: '#b83242' },
    { id: 'st_tribal',  cat: 'flame',  name: 'ТРАЙБЛ',      pr: 1900, col: '#e8ecf4' },
    { id: 'st_wing',    cat: 'flame',  name: 'КРЫЛО',       pr: 1750, col: '#e8ba4a' },
    { id: 'st_splat',   cat: 'flame',  name: 'БРЫЗГИ',      pr: 1500, col: '#52a5e0' },
    { id: 'st_hex',     cat: 'flame',  name: 'СОТЫ',        pr: 1600, col: '#8c6cf0' },

    { id: 'st_star',    cat: 'icon',   name: 'ЗВЕЗДА',      pr: 1100, col: '#e8ecf4' },
    { id: 'st_crown',   cat: 'icon',   name: 'КОРОНА',      pr: 2400, col: '#e8ba4a' },
    { id: 'st_skull',   cat: 'icon',   name: 'ЧЕРЕП',       pr: 2100, col: '#e8ecf4' },
    { id: 'st_spade',   cat: 'icon',   name: 'ПИКА ТУЗ',    pr: 1800, col: '#12151e' },
    { id: 'st_heart',   cat: 'icon',   name: 'РАЗБИТОЕ',    pr: 1400, col: '#c93446' },
    { id: 'st_target',  cat: 'icon',   name: 'ПРИЦЕЛ',      pr: 1500, col: '#3fb977' }
  ];

  const BY_ID = {};
  ITEMS.forEach(it => { BY_ID[it.id] = it; });

  // ===== 16 ПОЛНОКУЗОВНЫХ ВИНИЛОВ (В Т.Ч. ФИРМЕННЫЙ ПОД КАЖДУЮ МАШИНУ) =====
  const VINYLS = [
    { id: 'none',            name: 'Без винила',        pr: 0,     c1: '#e8ecf4', c2: '#b83242', desc: 'Чистый заводской окрас кузова.' },
    { id: 'vn_sig',          name: 'Фирменный (модель)', pr: 9500,  c1: '#e8ba4a', c2: '#b83242', desc: 'Уникальная гоночная ливрея, подобранная под эту модель авто.' },
    { id: 'vn_mstripe',      name: 'Триколор Спорт',    pr: 6800,  c1: '#52a5e0', c2: '#c93446', desc: 'Три диагональные спортивные полосы через крыло и борт.' },
    { id: 'vn_jdm_drift',    name: 'Токио Дрифт',       pr: 8500,  c1: '#e8ecf4', c2: '#c93446', desc: 'Острые японские клинья и дрифт-полосы вдоль кузова.' },
    { id: 'vn_two_tone',     name: 'Двухцветный Сплит', pr: 7200,  c1: '#141824', c2: '#d99a38', desc: 'Контрастный верх/низ кузова с тонким металлическим кантом.' },
    { id: 'vn_camo_urb',     name: 'Камуфляж Город',    pr: 9200,  c1: '#2a3245', c2: '#b83242', desc: 'Геометрический осколочный камуфляж в три оттенка.' },
    { id: 'vn_camo_win',     name: 'Камуфляж Зима',     pr: 9200,  c1: '#dce8f5', c2: '#4692cc', desc: 'Арктические белые и ледяные осколки по кузову.' },
    { id: 'vn_rally',        name: 'Ралли Группа B',    pr: 8800,  c1: '#e8ecf4', c2: '#d99a38', desc: 'Классические раллийные полосы, стартовый щиток и шашки.' },
    { id: 'vn_flame_full',   name: 'Огненный Фронт',    pr: 11000, c1: '#ff962e', c2: '#c93446', desc: 'Длинные языки пламени от переднего бампера до задней арки.' },
    { id: 'vn_lightning',    name: 'Шторм Молния',      pr: 10500, c1: '#7ad4ff', c2: '#e8ecf4', desc: 'Рваные электрические разряды по всей длине борта.' },
    { id: 'vn_carbon_split', name: 'Карбон Аэро',       pr: 14500, c1: '#1b202b', c2: '#d99a38', desc: 'Карбоновая передняя часть с диагональной границей и кантом.' },
    { id: 'vn_sakura_wrap',  name: 'Ночная Сакура',     pr: 12000, c1: '#f09ad0', c2: '#b83242', desc: 'Японская ветка сакуры, лепестки и закатное солнце на борту.' },
    { id: 'vn_tiger',        name: 'Хищный Тигр',       pr: 11500, c1: '#12151e', c2: '#e8ba4a', desc: 'Агрессивные рваные полосы по всему кузову.' },
    { id: 'vn_cyber',        name: 'Кибер-Контур',      pr: 13500, c1: '#4da6ff', c2: '#8c6cf0', desc: 'Техно-схема, геометрические линии и нижний акцент.' },
    { id: 'vn_gold_lux',     name: 'Золотой Пинстрайп', pr: 18000, c1: '#f5d061', c2: '#b88318', desc: 'Премиальные золотые линии, узоры и строгие канты.' },
    { id: 'vn_check_pro',    name: 'Финишный Флаг',     pr: 8200,  c1: '#eef2fa', c2: '#141822', desc: 'Динамичная волна гоночных шашек от середины к корме.' }
  ];

  const VINYL_BY_ID = {};
  VINYLS.forEach(v => { VINYL_BY_ID[v.id] = v; });

  function getCarSignatureMeta(carIdx) {
    const CARS = window.NDData?.CARS || [];
    const c = CARS[carIdx] || { n: 'Car', cls: 'C', t: 'c' };
    const n = c.n || '';
    if (/Lara|Oka/i.test(n)) {
      return { style: 'vfts', tag: 'VFTS', num: String(10 + (carIdx * 7) % 89), def1: '#e8ecf4', def2: '#c93446' };
    }
    if (/Nissei|Toyoda|Hondo|Mazdo|Subaro|Mitsubi|Datsin|Lexor/i.test(n)) {
      return { style: 'jdm_pro', tag: 'SPEED', num: String(11 + (carIdx * 13) % 88), def1: '#e8ba4a', def2: '#c93446' };
    }
    if (/Bayern|Mercedez|Audy|Porsha|Volkswagon|Mini|Astonn/i.test(n)) {
      return { style: 'euro_dtm', tag: 'GT', num: String(1 + (carIdx * 5) % 95), def1: '#52a5e0', def2: '#b83242' };
    }
    if (c.t === 'm' || /Chevrolette|Dodgey|Fordd|Pontiak|Plymuth/i.test(n)) {
      return { style: 'muscle', tag: 'V8', num: String(40 + (carIdx * 3) % 55), def1: '#e8ecf4', def2: '#d99a38' };
    }
    return { style: 'hyper', tag: 'PRO', num: String(70 + (carIdx * 9) % 29), def1: '#d99a38', def2: '#c93446' };
  }

  function drawVector(ctx, id, col, sz) {
    ctx.save();
    ctx.fillStyle = col || '#e8ecf4';
    ctx.strokeStyle = col || '#e8ecf4';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const wordMap = {
      st_apex: 'APEX', st_turbo: 'TURBO', st_nitro: 'N2O', st_night: 'NIGHT',
      st_touge: 'TOUGE', st_bremb: 'BREMBO', st_boost: '2.5 BAR', st_forge: 'FORGED',
      st_stage: 'STAGE 3', st_gtcup: 'GT CUP', st_bpan: 'STANCE', st_vfts: 'VFTS',
      st_oper: '777', st_drift: 'БОКОМ', st_low: 'LOW', st_outlaw: 'OUTLAW', st_no_cop: 'NO COPS'
    };

    if (wordMap[id]) {
      const txt = wordMap[id];
      const fSize = Math.round(sz * (txt.length > 5 ? 0.30 : 0.40));
      ctx.font = `italic 800 ${fSize}px "Inter",sans-serif`;
      ctx.fillText(txt, 0, -sz * 0.04);
      ctx.fillRect(-sz * 0.46, sz * 0.22, sz * 0.92, Math.max(2, sz * 0.06));
    } else if (id === 'st_num01' || id === 'st_num77' || id === 'st_num99' || id === 'st_num666') {
      const nTxt = { st_num01: '01', st_num77: '77', st_num99: '99', st_num666: '666' }[id];
      ctx.lineWidth = Math.max(2, sz * 0.07);
      ctx.beginPath(); ctx.arc(0, 0, sz * 0.43, 0, Math.PI * 2); ctx.stroke();
      ctx.font = `800 ${Math.round(sz * (nTxt.length > 2 ? 0.32 : 0.42))}px "JetBrains Mono",monospace`;
      ctx.fillText(nTxt, 0, sz * 0.03);
    } else if (id === 'st_stripe') {
      ctx.beginPath();
      ctx.moveTo(-sz * 0.55, sz * 0.16); ctx.lineTo(sz * 0.55, -sz * 0.26);
      ctx.lineTo(sz * 0.55, -sz * 0.08); ctx.lineTo(-sz * 0.55, sz * 0.34);
      ctx.closePath(); ctx.fill();
      ctx.globalAlpha *= 0.6;
      ctx.beginPath();
      ctx.moveTo(-sz * 0.55, -sz * 0.05); ctx.lineTo(sz * 0.55, -sz * 0.44);
      ctx.lineTo(sz * 0.55, -sz * 0.34); ctx.lineTo(-sz * 0.55, sz * 0.05);
      ctx.closePath(); ctx.fill();
    } else if (id === 'st_check') {
      const s = sz * 0.16;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) if ((r + c) & 1) ctx.fillRect((c - 3) * s, (r - 1.5) * s, s, s);
    } else if (id === 'st_arrow') {
      ctx.beginPath();
      ctx.moveTo(-sz * 0.44, -sz * 0.14); ctx.lineTo(sz * 0.08, -sz * 0.14); ctx.lineTo(sz * 0.08, -sz * 0.34);
      ctx.lineTo(sz * 0.46, 0); ctx.lineTo(sz * 0.08, sz * 0.34); ctx.lineTo(sz * 0.08, sz * 0.14);
      ctx.lineTo(-sz * 0.44, sz * 0.14); ctx.closePath(); ctx.fill();
    } else if (id === 'st_kanji' || id === 'st_kdrift' || id === 'st_kghost') {
      const ch = { st_kanji: '速', st_kdrift: '漂', st_kghost: '鬼' }[id];
      ctx.font = `800 ${Math.round(sz * 0.58)}px sans-serif`;
      ctx.fillText(ch, 0, 2);
    } else if (id === 'st_sun') {
      ctx.beginPath(); ctx.arc(0, 0, sz * 0.22, 0, Math.PI * 2); ctx.fill();
      for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * sz * 0.24, Math.sin(a) * sz * 0.24);
        ctx.lineTo(Math.cos(a - 0.14) * sz * 0.48, Math.sin(a - 0.14) * sz * 0.48);
        ctx.lineTo(Math.cos(a + 0.14) * sz * 0.48, Math.sin(a + 0.14) * sz * 0.48);
        ctx.closePath(); ctx.fill();
      }
    } else if (id === 'st_sakura') {
      for (let k = 0; k < 5; k++) {
        const a = k * Math.PI * 2 / 5 - Math.PI / 2;
        ctx.beginPath();
        ctx.ellipse(Math.cos(a) * sz * 0.22, Math.sin(a) * sz * 0.22, sz * 0.18, sz * 0.11, a, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (id === 'st_wakaba') {
      ctx.fillStyle = '#3fb977';
      ctx.beginPath(); ctx.moveTo(0, -sz * 0.35); ctx.lineTo(-sz * 0.32, -sz * 0.1); ctx.lineTo(-sz * 0.32, sz * 0.22); ctx.lineTo(0, sz * 0.42); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e8ba4a';
      ctx.beginPath(); ctx.moveTo(0, -sz * 0.35); ctx.lineTo(sz * 0.32, -sz * 0.1); ctx.lineTo(sz * 0.32, sz * 0.22); ctx.lineTo(0, sz * 0.42); ctx.closePath(); ctx.fill();
    } else if (id === 'st_oni') {
      ctx.beginPath(); ctx.arc(0, sz * 0.05, sz * 0.32, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-sz * 0.28, -sz * 0.16); ctx.lineTo(-sz * 0.38, -sz * 0.46); ctx.lineTo(-sz * 0.10, -sz * 0.24);
      ctx.moveTo(sz * 0.28, -sz * 0.16); ctx.lineTo(sz * 0.38, -sz * 0.46); ctx.lineTo(sz * 0.10, -sz * 0.24);
      ctx.fill();
      ctx.fillStyle = '#111520';
      ctx.beginPath(); ctx.ellipse(-sz * 0.12, 0, sz * 0.08, sz * 0.04, 0.2, 0, Math.PI * 2); ctx.ellipse(sz * 0.12, 0, sz * 0.08, sz * 0.04, -0.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(-sz * 0.16, sz * 0.16, sz * 0.32, sz * 0.07);
    } else if (id === 'st_flame') {
      ctx.beginPath();
      ctx.moveTo(-sz * 0.5, sz * 0.12);
      ctx.quadraticCurveTo(-sz * 0.1, -sz * 0.35, sz * 0.5, -sz * 0.05);
      ctx.quadraticCurveTo(sz * 0.05, 0, sz * 0.35, sz * 0.26);
      ctx.quadraticCurveTo(-sz * 0.1, sz * 0.08, -sz * 0.5, sz * 0.28);
      ctx.closePath(); ctx.fill();
    } else if (id === 'st_bolt') {
      ctx.beginPath();
      ctx.moveTo(sz * 0.12, -sz * 0.46); ctx.lineTo(-sz * 0.26, sz * 0.04);
      ctx.lineTo(sz * 0.02, sz * 0.04); ctx.lineTo(-sz * 0.12, sz * 0.46);
      ctx.lineTo(sz * 0.28, -sz * 0.06); ctx.lineTo(0, -sz * 0.06);
      ctx.closePath(); ctx.fill();
    } else if (id === 'st_claw') {
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath();
        ctx.moveTo(-sz * 0.38 + k * sz * 0.16, -sz * 0.36);
        ctx.quadraticCurveTo(k * sz * 0.18, 0, sz * 0.26 + k * sz * 0.14, sz * 0.38);
        ctx.lineTo(sz * 0.18 + k * sz * 0.14, sz * 0.38);
        ctx.quadraticCurveTo(-sz * 0.04 + k * sz * 0.18, 0, -sz * 0.44 + k * sz * 0.16, -sz * 0.36);
        ctx.closePath(); ctx.fill();
      }
    } else if (id === 'st_tribal') {
      ctx.beginPath();
      ctx.moveTo(-sz * 0.5, 0); ctx.quadraticCurveTo(-sz * 0.1, -sz * 0.42, sz * 0.5, -sz * 0.14);
      ctx.quadraticCurveTo(sz * 0.08, -sz * 0.12, sz * 0.22, sz * 0.18);
      ctx.quadraticCurveTo(-sz * 0.15, 0, -sz * 0.5, 0); ctx.fill();
    } else if (id === 'st_wing') {
      for (let k = 0; k < 4; k++) {
        const y = -sz * 0.24 + k * sz * 0.14, w = sz * (0.48 - k * 0.08);
        ctx.beginPath(); ctx.moveTo(-sz * 0.42, sz * 0.16); ctx.lineTo(w, y); ctx.lineTo(w - sz * 0.1, y + sz * 0.09); ctx.closePath(); ctx.fill();
      }
    } else if (id === 'st_splat') {
      ctx.beginPath(); ctx.arc(0, 0, sz * 0.22, 0, Math.PI * 2); ctx.fill();
      for (let k = 0; k < 7; k++) {
        const a = k * 0.92, d = sz * (0.26 + (k % 3) * 0.09);
        ctx.beginPath(); ctx.arc(Math.cos(a) * d, Math.sin(a) * d, sz * (0.06 + (k % 2) * 0.04), 0, Math.PI * 2); ctx.fill();
      }
    } else if (id === 'st_hex') {
      ctx.lineWidth = Math.max(1.8, sz * 0.06);
      const drawH = (cx, cy, r) => {
        ctx.beginPath();
        for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; ctx[k ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
        ctx.closePath(); ctx.stroke();
      };
      drawH(0, 0, sz * 0.22); drawH(-sz * 0.24, -sz * 0.14, sz * 0.16); drawH(sz * 0.24, sz * 0.14, sz * 0.16);
    } else if (id === 'st_crown') {
      ctx.beginPath();
      ctx.moveTo(-sz * 0.38, sz * 0.26); ctx.lineTo(-sz * 0.42, -sz * 0.20); ctx.lineTo(-sz * 0.16, sz * 0.02);
      ctx.lineTo(0, -sz * 0.34); ctx.lineTo(sz * 0.16, sz * 0.02); ctx.lineTo(sz * 0.42, -sz * 0.20);
      ctx.lineTo(sz * 0.38, sz * 0.26); ctx.closePath(); ctx.fill();
    } else if (id === 'st_skull') {
      ctx.beginPath(); ctx.arc(0, -sz * 0.08, sz * 0.30, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(-sz * 0.18, sz * 0.14, sz * 0.36, sz * 0.18);
      ctx.fillStyle = '#10141f';
      ctx.beginPath(); ctx.arc(-sz * 0.11, -sz * 0.08, sz * 0.08, 0, Math.PI * 2); ctx.arc(sz * 0.11, -sz * 0.08, sz * 0.08, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(-sz * 0.03, sz * 0.04, sz * 0.06, sz * 0.08);
    } else if (id === 'st_spade') {
      ctx.beginPath();
      ctx.moveTo(0, -sz * 0.42); ctx.quadraticCurveTo(sz * 0.45, sz * 0.02, sz * 0.16, sz * 0.24);
      ctx.lineTo(sz * 0.06, sz * 0.16); ctx.lineTo(sz * 0.14, sz * 0.40); ctx.lineTo(-sz * 0.14, sz * 0.40);
      ctx.lineTo(-sz * 0.06, sz * 0.16); ctx.lineTo(-sz * 0.16, sz * 0.24); ctx.quadraticCurveTo(-sz * 0.45, sz * 0.02, 0, -sz * 0.42);
      ctx.fill();
    } else if (id === 'st_heart') {
      ctx.beginPath();
      ctx.moveTo(0, sz * 0.36); ctx.bezierCurveTo(-sz * 0.50, sz * 0.02, -sz * 0.46, -sz * 0.40, 0, -sz * 0.14);
      ctx.bezierCurveTo(sz * 0.46, -sz * 0.40, sz * 0.50, sz * 0.02, 0, sz * 0.36); ctx.fill();
      ctx.strokeStyle = '#111520'; ctx.lineWidth = Math.max(2, sz * 0.07);
      ctx.beginPath(); ctx.moveTo(0, -sz * 0.16); ctx.lineTo(-sz * 0.07, 0); ctx.lineTo(sz * 0.06, sz * 0.12); ctx.lineTo(-sz * 0.03, sz * 0.30); ctx.stroke();
    } else if (id === 'st_target') {
      ctx.lineWidth = Math.max(2, sz * 0.06);
      ctx.beginPath(); ctx.arc(0, 0, sz * 0.34, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, sz * 0.14, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-sz * 0.45, 0); ctx.lineTo(sz * 0.45, 0); ctx.moveTo(0, -sz * 0.45); ctx.lineTo(0, sz * 0.45); ctx.stroke();
    } else {
      ctx.beginPath();
      for (let k = 0; k < 5; k++) {
        const a1 = -Math.PI / 2 + k * Math.PI * 2 / 5, a2 = a1 + Math.PI / 5;
        ctx[k ? 'lineTo' : 'moveTo'](Math.cos(a1) * sz * 0.45, Math.sin(a1) * sz * 0.45);
        ctx.lineTo(Math.cos(a2) * sz * 0.2, Math.sin(a2) * sz * 0.2);
      }
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  // ===== РЕНДЕР ПОЛНОКУЗОВНОГО ВИНИЛА В КООРДИНАТАХ МАШИНЫ M =====
  function renderVinyl(ctx, M, vinylObj, carIdx = 0) {
    if (!vinylObj || !vinylObj.id || vinylObj.id === 'none' || !M) return;
    const id = vinylObj.id;
    const base = VINYL_BY_ID[id] || VINYLS[1];
    const sig = getCarSignatureMeta(carIdx);
    const c1 = vinylObj.c1 || (id === 'vn_sig' ? sig.def1 : base.c1);
    const c2 = vinylObj.c2 || (id === 'vn_sig' ? sig.def2 : base.c2);
    const { minX, minY, bw, bh } = M;
    const x = f => minX + bw * f;
    const y = f => minY + bh * f;

    ctx.save();
    ctx.globalAlpha = vinylObj.op ?? 0.92;

    if (id === 'vn_sig') {
      if (sig.style === 'vfts') {
        ctx.fillStyle = c1;
        ctx.fillRect(x(0.02), y(0.46), bw * 0.96, bh * 0.16);
        ctx.fillStyle = c2;
        ctx.fillRect(x(0.02), y(0.62), bw * 0.96, bh * 0.08);
        ctx.beginPath();
        ctx.moveTo(x(0.14), y(0.32)); ctx.lineTo(x(0.34), y(0.32)); ctx.lineTo(x(0.24), y(0.84)); ctx.lineTo(x(0.04), y(0.84));
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(x(0.50), y(0.57), bh * 0.14, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#12151e'; ctx.font = `800 ${Math.round(bh * 0.14)}px "JetBrains Mono",monospace`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(sig.num, x(0.50), y(0.58));
      } else if (sig.style === 'jdm_pro') {
        ctx.fillStyle = c2;
        ctx.beginPath();
        ctx.moveTo(x(0.02), y(0.68)); ctx.lineTo(x(0.66), y(0.36)); ctx.lineTo(x(0.84), y(0.36)); ctx.lineTo(x(0.24), y(0.86)); ctx.lineTo(x(0.02), y(0.86));
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = c1;
        ctx.beginPath();
        ctx.moveTo(x(0.28), y(0.86)); ctx.lineTo(x(0.88), y(0.38)); ctx.lineTo(x(0.96), y(0.44)); ctx.lineTo(x(0.42), y(0.86));
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.font = `800 ${Math.round(bh * 0.24)}px sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('速', x(0.47), y(0.58));
      } else if (sig.style === 'euro_dtm') {
        [c1, '#e8ecf4', c2].forEach((col, k) => {
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.moveTo(x(0.44 + k * 0.08), y(0.88));
          ctx.lineTo(x(0.68 + k * 0.08), y(0.26));
          ctx.lineTo(x(0.75 + k * 0.08), y(0.26));
          ctx.lineTo(x(0.51 + k * 0.08), y(0.88));
          ctx.closePath(); ctx.fill();
        });
        ctx.fillStyle = '#12151e';
        ctx.fillRect(x(0.36), y(0.48), bw * 0.14, bh * 0.22);
        ctx.fillStyle = '#fff'; ctx.font = `800 ${Math.round(bh * 0.14)}px "JetBrains Mono",monospace`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(sig.num, x(0.43), y(0.59));
      } else if (sig.style === 'muscle') {
        ctx.fillStyle = c1;
        ctx.fillRect(x(0.06), y(0.50), bw * 0.88, bh * 0.12);
        ctx.fillStyle = c2;
        ctx.fillRect(x(0.06), y(0.45), bw * 0.88, bh * 0.04);
        ctx.fillRect(x(0.06), y(0.64), bw * 0.88, bh * 0.04);
        ctx.fillStyle = c1;
        ctx.beginPath();
        ctx.moveTo(x(0.08), y(0.28)); ctx.lineTo(x(0.20), y(0.28)); ctx.lineTo(x(0.14), y(0.82)); ctx.lineTo(x(0.04), y(0.82));
        ctx.closePath(); ctx.fill();
      } else {
        ctx.fillStyle = '#151924';
        ctx.beginPath();
        ctx.moveTo(x(0.54), y(0.20)); ctx.lineTo(x(1.0), y(0.20)); ctx.lineTo(x(1.0), y(0.90)); ctx.lineTo(x(0.40), y(0.90));
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = c1; ctx.lineWidth = Math.max(3, bh * 0.045);
        ctx.beginPath(); ctx.moveTo(x(0.54), y(0.20)); ctx.lineTo(x(0.40), y(0.90)); ctx.stroke();
        ctx.fillStyle = c2;
        ctx.beginPath();
        ctx.moveTo(x(0.04), y(0.68)); ctx.lineTo(x(0.46), y(0.56)); ctx.lineTo(x(0.42), y(0.68)); ctx.lineTo(x(0.04), y(0.76));
        ctx.closePath(); ctx.fill();
      }
    } else if (id === 'vn_mstripe') {
      [c1, '#eef2fa', c2].forEach((col, k) => {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(x(0.16 + k * 0.10), y(0.90));
        ctx.lineTo(x(0.54 + k * 0.10), y(0.20));
        ctx.lineTo(x(0.63 + k * 0.10), y(0.20));
        ctx.lineTo(x(0.25 + k * 0.10), y(0.90));
        ctx.closePath(); ctx.fill();
      });
    } else if (id === 'vn_jdm_drift') {
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.moveTo(x(0.02), y(0.58)); ctx.lineTo(x(0.54), y(0.48)); ctx.lineTo(x(0.46), y(0.60)); ctx.lineTo(x(0.96), y(0.46));
      ctx.lineTo(x(0.96), y(0.62)); ctx.lineTo(x(0.40), y(0.76)); ctx.lineTo(x(0.48), y(0.64)); ctx.lineTo(x(0.02), y(0.74));
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = c2;
      ctx.beginPath();
      ctx.moveTo(x(0.12), y(0.74)); ctx.lineTo(x(0.86), y(0.62)); ctx.lineTo(x(0.82), y(0.74)); ctx.lineTo(x(0.08), y(0.84));
      ctx.closePath(); ctx.fill();
    } else if (id === 'vn_two_tone') {
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.moveTo(x(0), y(0.54)); ctx.lineTo(x(1), y(0.46)); ctx.lineTo(x(1), y(1)); ctx.lineTo(x(0), y(1));
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = c2; ctx.lineWidth = Math.max(3, bh * 0.045);
      ctx.beginPath(); ctx.moveTo(x(0), y(0.54)); ctx.lineTo(x(1), y(0.46)); ctx.stroke();
    } else if (id === 'vn_camo_urb' || id === 'vn_camo_win') {
      const pal = id === 'vn_camo_win' ? [c1, '#9ab8d6', c2, '#1e2838'] : [c1, '#121620', c2, '#4a556b'];
      for (let k = 0; k < 28; k++) {
        const seed = k * 19.3 + 7.1;
        const h1 = Math.sin(seed * 12.7) * 43758.5; const r1 = h1 - Math.floor(h1);
        const h2 = Math.sin(seed * 27.3) * 43758.5; const r2 = h2 - Math.floor(h2);
        const cx = x(r1), cy = y(0.24 + r2 * 0.68);
        const rx = bw * (0.06 + (k % 4) * 0.028), ry = bh * (0.10 + (k % 3) * 0.06);
        ctx.fillStyle = pal[k % pal.length];
        ctx.beginPath();
        ctx.moveTo(cx - rx, cy - ry * 0.4); ctx.lineTo(cx + rx * 0.6, cy - ry);
        ctx.lineTo(cx + rx, cy + ry * 0.5); ctx.lineTo(cx - rx * 0.5, cy + ry);
        ctx.closePath(); ctx.fill();
      }
    } else if (id === 'vn_rally') {
      ctx.fillStyle = c1; ctx.fillRect(x(0), y(0.50), bw, bh * 0.16);
      ctx.fillStyle = c2; ctx.fillRect(x(0), y(0.44), bw, bh * 0.06); ctx.fillRect(x(0), y(0.66), bw, bh * 0.06);
      const sq = bh * 0.07;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) if ((r + c) & 1) {
        ctx.fillStyle = '#12151e'; ctx.fillRect(x(0.06) + c * sq, y(0.47) + r * sq, sq, sq);
      }
      ctx.fillStyle = '#fff'; ctx.fillRect(x(0.43), y(0.44), bw * 0.14, bh * 0.28);
      ctx.fillStyle = '#111'; ctx.font = `800 ${Math.round(bh * 0.16)}px "JetBrains Mono",monospace`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('77', x(0.50), y(0.59));
    } else if (id === 'vn_flame_full') {
      const grad = ctx.createLinearGradient(x(0.95), y(0.5), x(0.10), y(0.5));
      grad.addColorStop(0, c1); grad.addColorStop(1, c2);
      ctx.fillStyle = grad;
      for (let k = 0; k < 4; k++) {
        const y0 = y(0.38 + k * 0.12), len = bw * (0.78 - k * 0.09);
        ctx.beginPath();
        ctx.moveTo(x(1.0), y0);
        ctx.quadraticCurveTo(x(1.0) - len * 0.55, y0 - bh * 0.08, x(1.0) - len, y0 + bh * 0.03);
        ctx.quadraticCurveTo(x(1.0) - len * 0.45, y0 + bh * 0.11, x(1.0), y0 + bh * 0.11);
        ctx.closePath(); ctx.fill();
      }
    } else if (id === 'vn_lightning') {
      ctx.strokeStyle = c1; ctx.lineWidth = Math.max(5, bh * 0.075); ctx.lineJoin = 'miter';
      ctx.beginPath();
      ctx.moveTo(x(0.04), y(0.72)); ctx.lineTo(x(0.28), y(0.50)); ctx.lineTo(x(0.38), y(0.66));
      ctx.lineTo(x(0.64), y(0.44)); ctx.lineTo(x(0.74), y(0.60)); ctx.lineTo(x(0.96), y(0.46));
      ctx.stroke();
      ctx.strokeStyle = c2; ctx.lineWidth = Math.max(2, bh * 0.025);
      ctx.stroke();
    } else if (id === 'vn_carbon_split') {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(x(0.42), y(0)); ctx.lineTo(x(1), y(0)); ctx.lineTo(x(1), y(1)); ctx.lineTo(x(0.26), y(1));
      ctx.closePath(); ctx.clip();
      ctx.fillStyle = c1; ctx.fillRect(x(0.25), y(0), bw * 0.76, bh);
      ctx.fillStyle = 'rgba(255,255,255,.10)';
      const stp = Math.max(5, Math.round(bh * 0.045));
      for (let py = y(0); py < y(1); py += stp) for (let px = x(0.25); px < x(1); px += stp * 2) {
        ctx.fillRect(px + ((Math.round(py / stp) & 1) ? stp : 0), py, stp, stp * 0.55);
      }
      ctx.restore();
      ctx.strokeStyle = c2; ctx.lineWidth = Math.max(3, bh * 0.045);
      ctx.beginPath(); ctx.moveTo(x(0.42), y(0)); ctx.lineTo(x(0.26), y(1)); ctx.stroke();
    } else if (id === 'vn_sakura_wrap') {
      ctx.fillStyle = c2;
      ctx.beginPath(); ctx.arc(x(0.72), y(0.60), bh * 0.22, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#1a1218'; ctx.lineWidth = Math.max(3, bh * 0.04);
      ctx.beginPath(); ctx.moveTo(x(0.05), y(0.76)); ctx.quadraticCurveTo(x(0.45), y(0.46), x(0.88), y(0.56)); ctx.stroke();
      ctx.fillStyle = c1;
      for (let k = 0; k < 14; k++) {
        const px = x(0.10 + k * 0.06), py = y(0.50 + Math.sin(k * 1.4) * 0.16);
        ctx.beginPath(); ctx.ellipse(px, py, bh * 0.055, bh * 0.032, k * 0.7, 0, Math.PI * 2); ctx.fill();
      }
    } else if (id === 'vn_tiger') {
      ctx.fillStyle = c1;
      for (let k = 0; k < 9; k++) {
        const bx = x(0.08 + k * 0.10);
        ctx.beginPath();
        ctx.moveTo(bx, y(0.22)); ctx.lineTo(bx + bw * 0.04, y(0.22));
        ctx.lineTo(bx - bw * 0.02, y(0.58)); ctx.lineTo(bx + bw * 0.03, y(0.88));
        ctx.lineTo(bx - bw * 0.02, y(0.88)); ctx.lineTo(bx - bw * 0.06, y(0.56));
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = c2; ctx.fillRect(x(0.02), y(0.74), bw * 0.96, bh * 0.05);
    } else if (id === 'vn_cyber') {
      ctx.strokeStyle = c1; ctx.lineWidth = Math.max(2, bh * 0.03);
      ctx.beginPath();
      ctx.moveTo(x(0.04), y(0.56)); ctx.lineTo(x(0.32), y(0.56)); ctx.lineTo(x(0.42), y(0.44)); ctx.lineTo(x(0.78), y(0.44)); ctx.lineTo(x(0.94), y(0.58));
      ctx.moveTo(x(0.08), y(0.70)); ctx.lineTo(x(0.52), y(0.70)); ctx.lineTo(x(0.62), y(0.58)); ctx.lineTo(x(0.92), y(0.58));
      ctx.stroke();
      ctx.fillStyle = c2;
      [[0.32, 0.56], [0.42, 0.44], [0.78, 0.44], [0.52, 0.70], [0.62, 0.58]].forEach(([fx, fy]) => {
        ctx.beginPath(); ctx.arc(x(fx), y(fy), bh * 0.035, 0, Math.PI * 2); ctx.fill();
      });
    } else if (id === 'vn_gold_lux') {
      ctx.strokeStyle = c1; ctx.lineWidth = Math.max(2.5, bh * 0.032);
      ctx.beginPath(); ctx.moveTo(x(0.04), y(0.52)); ctx.lineTo(x(0.96), y(0.50)); ctx.stroke();
      ctx.strokeStyle = c2; ctx.lineWidth = Math.max(1.5, bh * 0.018);
      ctx.beginPath(); ctx.moveTo(x(0.06), y(0.57)); ctx.lineTo(x(0.94), y(0.55)); ctx.stroke();
      ctx.fillStyle = c1;
      for (let k = 0; k < 5; k++) {
        const dx = x(0.24 + k * 0.13), dy = y(0.66), r = bh * 0.05;
        ctx.beginPath(); ctx.moveTo(dx, dy - r); ctx.lineTo(dx + r * 1.4, dy); ctx.lineTo(dx, dy + r); ctx.lineTo(dx - r * 1.4, dy); ctx.closePath(); ctx.fill();
      }
    } else if (id === 'vn_check_pro') {
      const sq = bh * 0.095;
      for (let col = 0; col < 10; col++) {
        for (let row = 0; row < 4; row++) {
          const px = x(0.04) + col * sq * 1.05;
          const py = y(0.42) + row * sq + Math.sin(col * 0.7) * bh * 0.05;
          ctx.fillStyle = (col + row) & 1 ? c1 : c2;
          ctx.fillRect(px, py, sq, sq);
        }
      }
    }

    ctx.restore();
  }

  const PREV = {};
  function previewDataUrl(id) {
    if (PREV[id]) return PREV[id];
    const it = BY_ID[id] || ITEMS[0];
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d');
    x.translate(32, 32);
    drawVector(x, it.id, it.col, 50);
    try { PREV[id] = c.toDataURL('image/png'); } catch { PREV[id] = ''; }
    return PREV[id];
  }

  const VPREV = {};
  function vinylPreviewDataUrl(vinylId, carIdx = 0, c1, c2) {
    const key = vinylId + '_' + (vinylId === 'vn_sig' ? carIdx : 0) + '_' + (c1 || '') + '_' + (c2 || '');
    if (VPREV[key]) return VPREV[key];
    const c = document.createElement('canvas'); c.width = 112; c.height = 54;
    const x = c.getContext('2d');
    x.fillStyle = '#181e2c'; x.fillRect(0, 0, 112, 54);
    const fakeM = { minX: 6, minY: 4, bw: 100, bh: 46 };
    renderVinyl(x, fakeM, { id: vinylId, c1, c2, op: 1 }, carIdx);
    try { VPREV[key] = c.toDataURL('image/png'); } catch { VPREV[key] = ''; }
    return VPREV[key];
  }

  function renderLayers(ctx, M, stickers) {
    if (!Array.isArray(stickers) || !stickers.length || !M) return;
    stickers.forEach(ly => {
      const px = M.minX + (ly.x ?? 0.5) * M.bw;
      const py = M.minY + (ly.y ?? 0.55) * M.bh;
      const sz = M.bh * 0.42 * (ly.sc || 1);
      ctx.save();
      ctx.globalAlpha = ly.op ?? 0.95;
      ctx.translate(px, py);
      ctx.rotate(((ly.rot || 0) * Math.PI) / 180);
      ctx.scale(ly.fx ? -1 : 1, ly.fy ? -1 : 1);
      drawVector(ctx, ly.id, ly.col || '#e8ecf4', sz);
      ctx.restore();
    });
  }

  window.NDStickers = {
    CATS, ITEMS, BY_ID, previewDataUrl, renderLayers,
    VINYLS, VINYL_BY_ID, getCarSignatureMeta, renderVinyl, vinylPreviewDataUrl
  };
})();
