import os
import re
import json
import numpy as np
from PIL import Image
from collections import deque

ROOT = os.path.dirname(os.path.abspath(__file__))
CARS_DIR = os.path.join(ROOT, "cars")
OUT_JS = os.path.join(ROOT, "cars_list.js")
EXTS = {".jpg", ".jpeg", ".png", ".webp"}
MOTO_RE = re.compile(r"(moto|bike|ducat|hayabusa|monkey|dirt|cross|kawasaki|yamaha|1796232442812|1796232451195|1796232456017|1796232457280)", re.I)


def is_bg_pixel(r, g, b, a):
    if a < 20:
        return True
    mx = max(r, g, b)
    mn = min(r, g, b)
    return r > 225 and g > 225 and b > 225 and (mx - mn) < 30


def remove_ground_line(arr):
    """Удаляет тонкую горизонтальную чёрную линию под колёсами."""
    h, w, _ = arr.shape
    alpha = arr[:, :, 3]
    rgb = arr[:, :, :3].astype(np.int16)
    dark = (rgb[:, :, 0] < 65) & (rgb[:, :, 1] < 65) & (rgb[:, :, 2] < 65) & (alpha > 100)

    for y in range(int(h * 0.65), h):
        row_dark = dark[y]
        if np.sum(row_dark) > w * 0.52:
            for yy in range(max(0, y - 2), min(h, y + 3)):
                for x in range(w):
                    if dark[yy, x]:
                        if yy >= 6 and arr[yy - 6, x, 3] == 0:
                            arr[yy, x, 3] = 0
                        elif yy >= 6 and np.all(arr[yy - 6, x, :3] > 215):
                            arr[yy, x, 3] = 0
    return arr


def clean_white_bg(img: Image.Image) -> Image.Image:
    rgba = img.convert("RGBA")
    arr = np.array(rgba, dtype=np.uint8)
    h, w, _ = arr.shape

    corners = [arr[2, 2], arr[2, w - 3], arr[h - 3, 2], arr[h - 3, w - 3]]
    has_white = any(is_bg_pixel(*c) for c in corners)
    if not has_white:
        return rgba

    arr = remove_ground_line(arr)

    r = arr[:, :, 0].astype(np.int16)
    g = arr[:, :, 1].astype(np.int16)
    b = arr[:, :, 2].astype(np.int16)
    a = arr[:, :, 3]
    mx = np.maximum(np.maximum(r, g), b)
    mn = np.minimum(np.minimum(r, g), b)
    light = (a < 20) | ((r > 222) & (g > 222) & (b > 222) & ((mx - mn) < 32))

    visited = np.zeros((h, w), dtype=bool)
    q = deque()

    def seed(y, x):
        if 0 <= y < h and 0 <= x < w and not visited[y, x] and light[y, x]:
            visited[y, x] = True
            q.append((y, x))

    for x in range(w):
        seed(0, x)
        seed(h - 1, x)
    for y in range(h):
        seed(y, 0)
        seed(y, w - 1)

    for y in range(int(h * 0.72), h):
        for x in range(int(w * 0.35), int(w * 0.65), 4):
            seed(y, x)

    while q:
        cy, cx = q.popleft()
        arr[cy, cx, 3] = 0
        if cx > 0 and not visited[cy, cx - 1] and light[cy, cx - 1]:
            visited[cy, cx - 1] = True
            q.append((cy, cx - 1))
        if cx + 1 < w and not visited[cy, cx + 1] and light[cy, cx + 1]:
            visited[cy, cx + 1] = True
            q.append((cy, cx + 1))
        if cy > 0 and not visited[cy - 1, cx] and light[cy - 1, cx]:
            visited[cy - 1, cx] = True
            q.append((cy - 1, cx))
        if cy + 1 < h and not visited[cy + 1, cx] and light[cy + 1, cx]:
            visited[cy + 1, cx] = True
            q.append((cy + 1, cx))

    alpha = arr[:, :, 3]
    transparent = alpha == 0
    near_trans = np.zeros((h, w), dtype=bool)
    near_trans[1:, :] |= transparent[:-1, :]
    near_trans[:-1, :] |= transparent[1:, :]
    near_trans[:, 1:] |= transparent[:, :-1]
    near_trans[:, :-1] |= transparent[:, 1:]

    halo = near_trans & (alpha > 0) & (r > 195) & (g > 195) & (b > 195) & ((mx - mn) < 35)
    arr[halo, 3] = 0

    return Image.fromarray(arr, "RGBA")


def should_flip_right(img: Image.Image) -> bool:
    arr = np.array(img)
    alpha = arr[:, :, 3] > 120
    h, w = alpha.shape
    if w < 20 or h < 20:
        return False

    top_y = np.full(w, h, dtype=np.float32)
    for x in range(w):
        ys = np.where(alpha[:, x])[0]
        if len(ys):
            top_y[x] = ys[0]

    left_slice = top_y[int(w * 0.06):int(w * 0.30)]
    right_slice = top_y[int(w * 0.70):int(w * 0.94)]
    left_valid = left_slice[left_slice < h]
    right_valid = right_slice[right_slice < h]
    if len(left_valid) == 0 or len(right_valid) == 0:
        return False

    return float(np.mean(left_valid)) > float(np.mean(right_valid)) + h * 0.03


def process_folder(folder, rel_prefix):
    if not os.path.exists(folder):
        return []

    results = []
    for fname in sorted(os.listdir(folder)):
        full = os.path.join(folder, fname)
        if not os.path.isfile(full):
            continue
        base, ext = os.path.splitext(fname)
        ext_l = ext.lower()
        if ext_l not in EXTS or MOTO_RE.search(base):
            continue

        is_old_stock = base.lower().startswith("car_") and ext_l == ".webp"
        out_name = base + ".webp"
        out_path = os.path.join(folder, out_name)

        if not is_old_stock and ext_l in {".jpg", ".jpeg", ".png"}:
            try:
                im = Image.open(full)
                im = clean_white_bg(im)
                bbox = im.getbbox()
                if bbox:
                    im = im.crop(bbox)
                if should_flip_right(im):
                    im = im.transpose(Image.FLIP_LEFT_RIGHT)
                if im.width > 900:
                    nh = int(im.height * (900 / im.width))
                    im = im.resize((900, nh), Image.LANCZOS)
                im.save(out_path, "WEBP", quality=92, method=6)
                if full != out_path:
                    os.remove(full)
                print(f"Обработано: {fname} -> {out_name}")
            except Exception as e:
                print(f"Ошибка {fname}: {e}")
                out_name = fname

        num = 999999
        if base.lower().startswith("car_"):
            try:
                num = int(base.split("_")[1])
            except Exception:
                pass

        results.append({
            "src": f"{rel_prefix}/{out_name}",
            "bike": False,
            "file": base,
            "num": num
        })
    return results


def main():
    cars = process_folder(CARS_DIR, "cars")
    all_items = sorted(cars, key=lambda x: (x["num"], x["file"]))
    payload = [{"src": x["src"], "bike": False, "file": x["file"]} for x in all_items]
    with open(OUT_JS, "w", encoding="utf-8") as f:
        f.write(f"// Auto-generated by process_cars.py ({len(payload)} cars)\n")
        f.write("window.ND_CAR_FILES = " + json.dumps(payload, ensure_ascii=False, indent=2) + ";\n")
    print(f"Готово! Всего автомобилей: {len(payload)}")


if __name__ == "__main__":
    main()
