const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const CARS_DIR = path.join(ROOT, 'cars');
const MOTO_DIR = path.join(CARS_DIR, 'moto');
const OUT_FILE = path.join(ROOT, 'cars_list.js');
const EXTS = new Set(['.webp', '.png', '.jpg', '.jpeg']);

function listImages(dir, relPrefix, isMoto) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter(f => EXTS.has(path.extname(f).toLowerCase()))
    .map(f => {
      const full = path.join(dir, f);
      if (!fs.statSync(full).isFile()) return null;
      const base = path.basename(f, path.extname(f));
      const m = base.match(/^car_(\d+)$/i);
      const isMotoName = isMoto || /(moto|bike|ducat|hayabusa|monkey|dirt|cross|kawasaki|yamaha)/i.test(base);
      return {
        src: `${relPrefix}/${f}`,
        file: f,
        base,
        num: m ? parseInt(m[1], 10) : 999999,
        bike: isMotoName
      };
    })
    .filter(Boolean);
}

const mainCars = listImages(CARS_DIR, 'cars', false);
const motoCars = listImages(MOTO_DIR, 'cars/moto', true);

// Сначала старые car_01..car_40 строго по порядку, затем все новые авто и в конце мотоциклы
const all = [...mainCars, ...motoCars].sort((a, b) => {
  if (a.num !== b.num) return a.num - b.num;
  if (a.bike !== b.bike) return a.bike ? 1 : -1;
  return a.file.localeCompare(b.file, undefined, { numeric: true });
});

const payload = all.map(x => ({ src: x.src, bike: x.bike, file: x.base }));
const content = `// Сгенерировано автоматически scan_cars.js (всего: ${payload.length})\nwindow.ND_CAR_FILES = ${JSON.stringify(payload, null, 2)};\n`;

fs.writeFileSync(OUT_FILE, content, 'utf8');
console.log(`Готово! Найдено техники: ${payload.length} (мотоциклов: ${payload.filter(x => x.bike).length})`);
