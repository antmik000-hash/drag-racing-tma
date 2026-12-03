const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const CARS_DIR = path.join(ROOT, 'cars');
const OUT_FILE = path.join(ROOT, 'cars_list.js');
const EXTS = new Set(['.webp', '.png', '.jpg', '.jpeg']);
const MOTO_RE = /(moto|bike|ducat|hayabusa|monkey|dirt|cross|kawasaki|yamaha|1796232442812|1796232451195|1796232456017|1796232457280)/i;

function listCarImages(dir, relPrefix) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter(f => EXTS.has(path.extname(f).toLowerCase()))
    .map(f => {
      const full = path.join(dir, f);
      if (!fs.statSync(full).isFile()) return null;
      const base = path.basename(f, path.extname(f));
      if (MOTO_RE.test(base)) return null;
      const m = base.match(/^car_(\d+)$/i);
      return {
        src: `${relPrefix}/${f}`,
        file: f,
        base,
        num: m ? parseInt(m[1], 10) : 999999
      };
    })
    .filter(Boolean);
}

const all = listCarImages(CARS_DIR, 'cars').sort((a, b) => {
  if (a.num !== b.num) return a.num - b.num;
  return a.file.localeCompare(b.file, undefined, { numeric: true });
});

const payload = all.map(x => ({ src: x.src, bike: false, file: x.base }));
const content = `// Сгенерировано автоматически scan_cars.js (авто: ${payload.length})\nwindow.ND_CAR_FILES = ${JSON.stringify(payload, null, 2)};\n`;

fs.writeFileSync(OUT_FILE, content, 'utf8');
console.log(`Готово! Найдено автомобилей: ${payload.length}`);
