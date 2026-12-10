"""Готовит картинки для src/assets.js: Sky из поп-апа Чёрной пятницы и вырезки глюкофонов.

Запуск: python v3/make_assets.py  (из папки проекта)
Пишет: src/assets.js (window.ASSETS, картинки как data-URL webp с прозрачностью)
       v3/вырезки.png (контрольный лист вырезок на тёмном фоне)
"""
import base64
import io
import os

from PIL import Image, ImageChops, ImageDraw, ImageFilter

PROJECT = "F:/Vibecoding/Kosmosky/Адвент-календарь"
SKY_DIR = "F:/Vibecoding/Kosmosky/Черная Пятница/popup/src"
ORN_DIR = "F:/Vibecoding/Kosmosky/Карточки товаров/Титаниум"

SKY_WIDTH = 360
ORN_SIZE = 200
WHITE_THRESHOLD = 235  # пиксель светлее этого считается фоном

SKY_PARTS = ["saucer", "body", "armL", "armR"]
ORN_FILES = [
    ("nw15", "НВ15.jpg", "New Wave 15"),
    ("sh10", "Шелтон 10.jpg", "Shelton 10"),
    ("shmini", "Шелтон Мини.jpg", "Shelton Mini"),
    ("sh15", "Шелтон 15.jpg", "Shelton 15"),
]


def to_data_url(img, fmt="WEBP"):
    buf = io.BytesIO()
    if fmt == "WEBP":
        img.save(buf, "WEBP", lossless=False, quality=92, method=6)
        mime = "image/webp"
    else:
        img.save(buf, fmt)
        mime = "image/png"
    return "data:%s;base64,%s" % (mime, base64.b64encode(buf.getvalue()).decode("ascii"))


def load_rgba(path):
    img = Image.open(path)
    img.load()
    return img.convert("RGBA")


def sky_part(path):
    img = load_rgba(path)
    w, h = img.size
    new_h = round(h * SKY_WIDTH / w)
    img = img.resize((SKY_WIDTH, new_h), Image.LANCZOS)
    return img


def find_instrument_circle(img):
    """Находит центр и радиус инструмента по не-белым пикселям."""
    gray = img.convert("L").point(lambda p: 255 if p < WHITE_THRESHOLD else 0)
    bbox = gray.getbbox()
    if bbox is None:
        raise RuntimeError("не нашёл инструмент: фон весь белый")
    x0, y0, x1, y1 = bbox
    cx = (x0 + x1) / 2.0
    cy = (y0 + y1) / 2.0
    r = min(x1 - x0, y1 - y0) / 2.0
    return cx, cy, r, bbox


def cut_instrument(path):
    img = load_rgba(path).convert("RGB")
    cx, cy, r, bbox = find_instrument_circle(img)
    # срезаем белую кайму и тень по краю: маска чуть меньше найденного круга
    inner = r * 0.975
    side = int(round(2 * r))
    left = int(round(cx - r))
    top = int(round(cy - r))
    crop = img.crop((left, top, left + side, top + side))
    mask = Image.new("L", (side * 4, side * 4), 0)
    d = ImageDraw.Draw(mask)
    c4 = side * 2
    rr = inner * 4
    d.ellipse((c4 - rr, c4 - rr, c4 + rr, c4 + rr), fill=255)
    mask = mask.resize((side, side), Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.0))
    out = crop.convert("RGBA")
    out.putalpha(mask)
    out = out.resize((ORN_SIZE, ORN_SIZE), Image.LANCZOS)
    return out, (round(cx), round(cy), round(r), bbox)


WOODY_PHOTO = os.path.expanduser("~/Pictures/New Wave 10/woody.jpg")  # вид сбоку, белый фон
WOODY_WIDTH = 240


def cut_woody(path):
    """Вырезает Woody drum (вид сбоку): фон и серая тень отсекаются заливкой от краёв."""
    img = load_rgba(path).convert("RGB")
    img.thumbnail((1024, 1024), Image.LANCZOS)
    w, h = img.size
    r, g, b = img.split()
    hi = ImageChops.lighter(ImageChops.lighter(r, g), b)
    lo = ImageChops.darker(ImageChops.darker(r, g), b)
    chroma = ImageChops.subtract(hi, lo)
    # предмет: насыщенный (дерево, латунь) или тёмный (лак); серая тень и фон нет
    solid = ImageChops.lighter(chroma.point(lambda p: 255 if p > 45 else 0),
                               hi.point(lambda p: 255 if p < 80 else 0))
    solid = solid.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5))
    # дыры внутри силуэта (блики на лаке) закрываются: фоном считается только то, что связано с краем
    pad = Image.new("L", (w + 2, h + 2), 0)
    pad.paste(solid, (1, 1))
    ImageDraw.floodfill(pad, (0, 0), 128)
    mask = pad.point(lambda p: 0 if p == 128 else 255).crop((1, 1, w + 1, h + 1))
    mask = mask.filter(ImageFilter.MinFilter(9)).filter(ImageFilter.MaxFilter(9))  # тонкие хвосты тени
    mask = mask.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
    out = img.convert("RGBA")
    out.putalpha(mask)
    box = mask.point(lambda p: 255 if p > 128 else 0).getbbox()
    out = out.crop(box)
    return out.resize((WOODY_WIDTH, round(out.size[1] * WOODY_WIDTH / out.size[0])), Image.LANCZOS)


def main():
    os.makedirs(os.path.join(PROJECT, "src"), exist_ok=True)

    sky = {}
    for part in SKY_PARTS:
        src = os.path.join(SKY_DIR, part + ".webp")
        img = sky_part(src)
        sky[part] = to_data_url(img)
        print("sky", part, img.size)

    orn = {}
    sheet = Image.new("RGBA", (ORN_SIZE * 4 + 60 + WOODY_WIDTH, ORN_SIZE + 40), (8, 12, 30, 255))
    for i, (oid, fname, name) in enumerate(ORN_FILES):
        src = os.path.join(ORN_DIR, fname)
        cut, info = cut_instrument(src)
        print("orn", oid, "centre/radius/bbox", info)
        orn[oid] = (to_data_url(cut), name)
        sheet.alpha_composite(cut, (10 + i * (ORN_SIZE + 10), 20))
    woody = cut_woody(WOODY_PHOTO)
    print("orn woody", woody.size)
    orn["woody"] = (to_data_url(woody), "Woody drum")
    sheet.alpha_composite(woody, (50 + 4 * ORN_SIZE, (ORN_SIZE + 40 - woody.size[1]) // 2))
    sheet.convert("RGB").save(os.path.join(PROJECT, "v3", "вырезки.png"))

    lines = ["window.ASSETS = {", "  orn: {"]
    for oid in [f[0] for f in ORN_FILES] + ["woody"]:
        data, name = orn[oid]
        lines.append("    %s: { src: '%s', name: '%s' }," % (oid, data, name))
    lines.append("  },")
    lines.append("  sky: {")
    for part in SKY_PARTS:
        lines.append("    %s: '%s'," % (part, sky[part]))
    lines.append("  }")
    lines.append("};")
    out_path = os.path.join(PROJECT, "src", "assets.js")
    with open(out_path, "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(lines) + "\n")
    print("written", out_path, os.path.getsize(out_path), "bytes")


if __name__ == "__main__":
    main()
