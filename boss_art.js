(() => {
  'use strict';

  const CACHE = {};
  const HEAD_CACHE = {};

  function shiftHex(hex, amt) {
    let c = hex.replace('#', '');
    if (c.length === 3) c = c.split('').map(x => x + x).join('');
    const n = parseInt(c, 16);
    const r = Math.max(0, Math.min(255, ((n >> 16) & 255) + amt));
    const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
    const b = Math.max(0, Math.min(255, (n & 255) + amt));
    return `rgb(${r},${g},${b})`;
  }

  function makePalette(base) {
    return {
      dark: shiftHex(base, -48),
      mid: base,
      hi: shiftHex(base, 36),
      rim: shiftHex(base, 64)
    };
  }

  // Детерминированный стиль для каждого босса (от #30 Шурика в красном худи и кепке LADA до #1 Виктора в короне)
  function getLook(b) {
    if (b.rank === 30) {
      return {
        top: 'hoodie', topCol: '#b8322a', bot: 'ripped', botCol: '#4a5568',
        shoeCol: '#4d4138', hat: 'cap', hatCol: '#242936', hatTxt: 'LADA',
        hairCol: '#593320', skin: '#e2a984', pose: 'pockets', visor: false, beard: false, female: false
      };
    }
    if (b.rank === 99) { // Макс «Механик»
      return {
        top: 'vest', topCol: '#364154', bot: 'cargo', botCol: '#2c3340',
        shoeCol: '#3b322c', hat: 'cap', hatCol: '#8c2b2b', hatTxt: 'MAX',
        hairCol: '#3a2d28', skin: '#dba37d', pose: 'crossed', visor: false, beard: true, female: false
      };
    }
    if (b.rank === 1) { // #1 Виктор «Король»
      return {
        top: 'trench', topCol: '#1f2330', bot: 'slacks', botCol: '#171a24',
        shoeCol: '#222633', hat: 'crown', hatCol: '#e8ba4a', hatTxt: '',
        hairCol: '#262936', skin: '#dfb190', pose: 'crossed', visor: true, beard: true, female: false
      };
    }
    const i = b.idx || 0;
    const tops = ['hoodie', 'leather', 'racing', 'bomber', 'vest', 'trench'];
    const bots = ['ripped', 'cargo', 'track', 'slacks'];
    const hats = ['cap', 'beanie', 'none', 'bandana', 'helmet', 'none'];
    const poses = ['pockets', 'crossed', 'hip', 'helmet_hold'];
    const topCols = ['#a82c34', '#2b598a', '#354052', '#703d99', '#b87624', '#286b4c', '#262b38', '#8f304c'];
    const botCols = ['#3c4657', '#262b36', '#4a4e5c', '#2e3845', '#3d3632'];
    const shoeCols = ['#3a332e', '#d6dce6', '#7d242c', '#242833', '#9e7528'];

    return {
      top: tops[(i * 2 + (b.tier || 1)) % tops.length],
      topCol: b.outfit || topCols[i % topCols.length],
      bot: bots[(i + (b.distIdx || 0)) % bots.length],
      botCol: botCols[(i * 3) % botCols.length],
      shoeCol: shoeCols[(i * 2 + 1) % shoeCols.length],
      hat: b.female ? (i % 3 === 0 ? 'cap' : (i % 3 === 1 ? 'bandana' : 'none')) : hats[(i + b.tier) % hats.length],
      hatCol: ['#202533', '#8c2632', '#2b4f78', '#333b4d', '#5c3480'][i % 5],
      hatTxt: ['APEX', 'JDM', 'DRFT', 'GT', 'PRO'][i % 5],
      hairCol: b.hair || '#2a2220',
      skin: b.skin || '#dfa886',
      pose: poses[i % poses.length],
      visor: !!b.visor,
      beard: !!b.beard && !b.female,
      female: !!b.female
    };
  }

  // Автоматическая чёткая 1px тёмная обводка вокруг силуэта (даёт настоящий 16/32-bit пиксель-арт стиль)
  function addPixelOutline(c, outlineRGBA = [16, 18, 26, 255]) {
    const w = c.width, h = c.height;
    const x = c.getContext('2d');
    const src = x.getImageData(0, 0, w, h);
    const dst = x.createImageData(w, h);
    const sd = src.data, dd = dst.data;
    dd.set(sd);

    for (let y = 1; y < h - 1; y++) {
      for (let px = 1; px < w - 1; px++) {
        const idx = (y * w + px) * 4;
        if (sd[idx + 3] > 20) continue;
        const hasN =
          sd[((y - 1) * w + px) * 4 + 3] > 20 ||
          sd[((y + 1) * w + px) * 4 + 3] > 20 ||
          sd[(y * w + (px - 1)) * 4 + 3] > 20 ||
          sd[(y * w + (px + 1)) * 4 + 3] > 20;
        if (hasN) {
          dd[idx] = outlineRGBA[0];
          dd[idx + 1] = outlineRGBA[1];
          dd[idx + 2] = outlineRGBA[2];
          dd[idx + 3] = outlineRGBA[3];
        }
      }
    }
    x.putImageData(dst, 0, 0);
  }

  function renderFullBodyCanvas(b) {
    const W = 52, H = 88;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const x = c.getContext('2d');
    x.imageSmoothingEnabled = false;

    const L = getLook(b);
    const topP = makePalette(L.topCol);
    const botP = makePalette(L.botCol);
    const skP = makePalette(L.skin);
    const hrP = makePalette(L.hairCol);
    const shP = makePalette(L.shoeCol);
    const htP = makePalette(L.hatCol);

    const px = (xx, yy, ww, hh, col) => {
      x.fillStyle = col;
      x.fillRect(Math.round(xx), Math.round(yy), Math.round(ww), Math.round(hh));
    };

    const cx = 26;
    const torsoW = L.female ? 14 : 16;
    const tx0 = cx - (torsoW >> 1);

    // 1. Задние волосы (для девушек и длинных причёсок)
    if (L.female) {
      px(cx - 8, 12, 16, 18, hrP.dark);
      px(cx - 7, 13, 14, 15, hrP.mid);
      px(cx - 9, 17, 3, 12, hrP.dark);
      px(cx + 6, 17, 3, 12, hrP.dark);
    }

    // 2. ОБУВЬ И НОГИ (y: 50..83)
    // Левая и правая штанины с объёмными складками
    const legW = L.female ? 5 : 6;
    const lLegX = cx - legW - 1, rLegX = cx + 1;
    // Тень между ногами
    px(lLegX, 50, legW, 27, botP.mid);
    px(lLegX, 50, 2, 27, botP.hi);
    px(lLegX + legW - 2, 50, 2, 27, botP.dark);

    px(rLegX, 50, legW, 27, botP.mid);
    px(rLegX, 50, 2, 27, botP.hi);
    px(rLegX + legW - 2, 50, 2, 27, botP.dark);

    // Пояс / таз
    px(cx - legW - 1, 48, legW * 2 + 2, 5, botP.dark);
    px(cx - legW, 49, legW * 2, 2, '#1e222d'); // ремень
    px(cx - 1, 49, 3, 2, '#c9b37e'); // пряжка

    // Детали брюк: потёртости на джинсах / лампасы / карманы карго
    if (L.bot === 'ripped') {
      px(lLegX + 1, 61, 3, 2, skP.mid); // дырка на колене
      px(rLegX + 2, 65, 2, 2, skP.dark);
      px(lLegX + 2, 56, 2, 1, botP.hi);
      px(rLegX + 1, 59, 2, 1, botP.hi);
    } else if (L.bot === 'track') {
      px(lLegX, 51, 1, 25, '#e8ecf4');
      px(rLegX + legW - 1, 51, 1, 25, '#e8ecf4');
    } else if (L.bot === 'cargo') {
      px(lLegX - 1, 58, 2, 6, botP.dark);
      px(rLegX + legW - 1, 58, 2, 6, botP.dark);
    }
    // Складки у коленей и щиколоток
    px(lLegX + 1, 63, 4, 1, botP.dark);
    px(rLegX + 1, 63, 4, 1, botP.dark);
    px(lLegX + 1, 74, 4, 1, botP.dark);
    px(rLegX + 1, 74, 4, 1, botP.dark);

    // Кроссовки / ботинки (с подошвой и носком)
    px(lLegX - 2, 77, legW + 2, 5, shP.mid);
    px(lLegX - 2, 77, 3, 2, shP.hi);
    px(lLegX - 2, 81, legW + 2, 2, '#222630'); // подошва
    px(rLegX, 77, legW + 3, 5, shP.mid);
    px(rLegX + legW, 78, 3, 2, shP.hi);
    px(rLegX, 81, legW + 3, 2, '#222630');

    // 3. ТОРС И ОДЕЖДА (y: 26..50)
    px(tx0, 27, torsoW, 22, topP.mid);
    px(tx0, 27, 3, 22, topP.hi);
    px(tx0 + torsoW - 3, 27, 3, 22, topP.dark);
    // Нижняя резинка / подол
    px(tx0, 46, torsoW, 3, topP.dark);

    if (L.top === 'hoodie') {
      // Капюшон у шеи, молния/шнурки и карман-кенгуру (как у Шурика!)
      px(cx - 6, 25, 12, 4, topP.dark);
      px(cx - 5, 26, 10, 2, topP.hi);
      px(cx - 2, 29, 1, 7, '#d8dde8'); // левый шнурок
      px(cx + 2, 29, 1, 7, '#d8dde8'); // правый шнурок
      px(cx - 5, 39, 10, 6, topP.dark); // карман-кенгуру
      px(cx - 4, 40, 8, 4, topP.mid);
      px(cx - 5, 34, 3, 2, '#cfd6e0'); // нашивка
      px(cx + 3, 34, 3, 2, '#252c3b');
    } else if (L.top === 'leather' || L.top === 'trench') {
      // Кожанка / плащ с футболкой под низом и лацканами
      px(cx - 3, 28, 6, 19, '#1c202c');
      px(cx - 2, 29, 4, 17, '#cfd6e0');
      px(cx - 5, 28, 2, 6, topP.hi);
      px(cx + 3, 28, 2, 6, topP.hi);
      if (L.top === 'trench') {
        px(tx0 - 1, 48, 6, 13, topP.mid);
        px(tx0 + torsoW - 5, 48, 6, 13, topP.dark);
      }
    } else if (L.top === 'racing') {
      // Гоночный комбинезон с вертикальной полосой и лого
      px(cx - 2, 27, 4, 21, '#eef2fa');
      px(tx0 + 2, 33, torsoW - 4, 3, '#d99a38');
      px(cx - 4, 27, 8, 2, '#141820');
    } else if (L.top === 'vest') {
      // Жилет механика поверх футболки
      px(cx - 3, 28, 6, 19, '#cfd6e0');
      px(tx0 + 1, 35, 3, 4, topP.dark);
      px(tx0 + torsoW - 4, 35, 3, 4, topP.dark);
    } else {
      // Бомбер со светлой полосой на груди
      px(tx0 + 1, 32, torsoW - 2, 3, topP.hi);
      px(cx, 28, 1, 20, '#cfd6e0');
    }

    // 4. РУКИ И ПОЗА
    const lArmX = tx0 - 4, rArmX = tx0 + torsoW;
    if (L.pose === 'pockets') {
      // Руки в карманах (фирменная поза Шурика!)
      px(lArmX, 29, 4, 13, topP.mid); px(lArmX, 29, 2, 12, topP.hi);
      px(lArmX + 1, 41, 4, 6, topP.mid); px(lArmX + 4, 46, 3, 4, skP.mid); // кисть у кармана
      px(rArmX, 29, 4, 13, topP.dark); px(rArmX, 29, 2, 12, topP.mid);
      px(rArmX - 1, 41, 4, 6, topP.dark); px(rArmX - 3, 46, 3, 4, skP.mid);
    } else if (L.pose === 'crossed') {
      // Руки скрещены на груди
      px(lArmX, 29, 4, 11, topP.hi);
      px(rArmX, 29, 4, 11, topP.dark);
      px(tx0 - 2, 36, torsoW + 4, 5, topP.mid);
      px(tx0 - 1, 36, torsoW + 2, 2, topP.hi);
      px(tx0 + 2, 38, 3, 3, skP.mid);
      px(tx0 + torsoW - 5, 38, 3, 3, skP.dark);
    } else if (L.pose === 'hip') {
      // Одна рука на поясе, вторая свободно
      px(lArmX - 1, 29, 4, 9, topP.hi); px(lArmX - 2, 37, 4, 6, topP.mid); px(lArmX + 1, 43, 4, 4, skP.mid);
      px(rArmX, 29, 4, 16, topP.dark); px(rArmX, 45, 3, 4, skP.mid);
    } else {
      // Свободная стойка + шлем под мышкой
      px(lArmX, 29, 4, 16, topP.hi); px(lArmX, 45, 3, 4, skP.mid);
      px(rArmX, 29, 4, 14, topP.dark); px(rArmX, 43, 3, 4, skP.mid);
      // Гоночный шлем в руке
      px(rArmX + 1, 38, 8, 8, '#eef2fa');
      px(rArmX + 2, 40, 6, 3, '#1a2030');
    }

    // 5. ШЕЯ И ГОЛОВА (y: 9..27)
    px(cx - 2, 24, 5, 4, skP.dark);
    px(cx - 5, 13, 10, 12, skP.mid);
    px(cx - 5, 13, 3, 10, skP.hi);
    px(cx + 3, 14, 2, 10, skP.dark);
    // Уши
    px(cx - 6, 17, 1, 3, skP.mid);
    px(cx + 5, 17, 1, 3, skP.dark);

    // Лицо: брови, глаза, нос, ухмылка/борода
    if (L.visor) {
      px(cx - 5, 16, 10, 3, '#12151f');
      px(cx - 4, 16, 3, 1, '#5cb8ff');
      px(cx + 1, 16, 3, 1, '#5cb8ff');
    } else {
      px(cx - 4, 15, 3, 1, hrP.dark); px(cx + 1, 15, 3, 1, hrP.dark); // брови
      px(cx - 3, 17, 2, 2, '#141720'); px(cx + 2, 17, 2, 2, '#141720'); // глаза
      px(cx - 3, 17, 1, 1, '#fff'); px(cx + 2, 17, 1, 1, '#fff'); // блики
    }
    px(cx, 19, 1, 2, skP.dark); // нос
    if (L.beard) {
      px(cx - 4, 21, 9, 4, hrP.dark);
      px(cx - 2, 22, 5, 1, '#7a3f34');
    } else {
      px(cx - 2, 22, 5, 1, L.female ? '#a84452' : '#7a3f34'); // ухмылка
      px(cx - 3, 21, 1, 1, skP.dark); px(cx + 3, 21, 1, 1, skP.dark);
    }

    // 6. ПРИЧЁСКА И ГОЛОВНОЙ УБОР
    if (L.hat === 'cap') {
      // Растрёпанные пряди из-под кепки + сама кепка с козырьком
      px(cx - 7, 14, 2, 4, hrP.mid); px(cx + 5, 14, 2, 4, hrP.dark);
      px(cx - 6, 8, 12, 6, htP.mid); px(cx - 5, 8, 10, 2, htP.hi);
      px(cx - 5, 13, 14, 2, htP.dark); // козырёк вправо
      px(cx - 2, 10, 5, 2, '#dce2ec'); // эмблема на кепке
    } else if (L.hat === 'beanie') {
      px(cx - 6, 8, 12, 6, htP.mid);
      px(cx - 5, 7, 10, 2, htP.hi);
      px(cx - 6, 12, 12, 2, htP.dark);
    } else if (L.hat === 'helmet') {
      px(cx - 7, 8, 14, 15, '#e8ecf4');
      px(cx - 6, 9, 12, 3, '#fff');
      px(cx - 5, 14, 10, 5, '#161b29');
      px(cx - 4, 15, 4, 2, '#5cb8ff');
    } else if (L.hat === 'bandana') {
      px(cx - 6, 9, 12, 4, hrP.mid);
      px(cx - 6, 12, 12, 3, '#9e2634');
      px(cx + 6, 13, 3, 3, '#7d1c27');
    } else if (L.hat === 'crown') {
      px(cx - 6, 10, 12, 4, hrP.mid);
      px(cx - 5, 6, 10, 5, '#e8ba4a');
      px(cx - 4, 5, 2, 2, '#fff3c4'); px(cx - 1, 4, 2, 3, '#fff3c4'); px(cx + 2, 5, 2, 2, '#fff3c4');
      px(cx - 1, 8, 2, 2, '#b83242');
    } else {
      // Открытая причёска
      px(cx - 6, 9, 12, 5, hrP.mid);
      px(cx - 5, 8, 10, 2, hrP.hi);
      px(cx - 7, 11, 2, 5, hrP.dark); px(cx + 5, 11, 2, 5, hrP.dark);
      px(cx - 4, 13, 3, 2, hrP.mid); px(cx + 1, 13, 3, 2, hrP.dark);
    }

    // Финальная 1px пиксель-арт обводка
    addPixelOutline(c);
    return c;
  }

  function fullBodyDataUrl(b) {
    const key = 'fb_' + (b.id || b.rank);
    if (CACHE[key]) return CACHE[key];
    return (CACHE[key] = renderFullBodyCanvas(b).toDataURL());
  }

  function portraitDataUrl(b) {
    const key = 'hd_' + (b.id || b.rank);
    if (HEAD_CACHE[key]) return HEAD_CACHE[key];
    const fb = renderFullBodyCanvas(b);
    const hc = document.createElement('canvas');
    hc.width = 40; hc.height = 40;
    const x = hc.getContext('2d');
    x.imageSmoothingEnabled = false;
    x.fillStyle = '#141824';
    x.fillRect(0, 0, 40, 40);
    // Вырезаем верхнюю часть (голова + плечи)
    x.drawImage(fb, 6, 3, 40, 40, 0, 0, 40, 40);
    return (HEAD_CACHE[key] = hc.toDataURL());
  }

  window.NDBossArt = { fullBodyDataUrl, portraitDataUrl };
})();
