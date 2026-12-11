"""Сборка самодостаточных страниц адвент-календаря.

Берёт src/page.html, подставляет src/style.css вместо /*STYLE*/ и содержимое модулей
вместо /*SCRIPTS*/ (порядок: lang-<ru|en>.js, assets.js, space.js, alien.js, sky.js,
station.js, main.js, ship.js, deathstar.js; flyby.js после space.js). {{htmlLang}}, {{pageTitle}}, {{noscript}} берутся из lang-файла.
Пишет mockup/advent-ru.html и mockup/advent-en.html. Рядом с ними лежат music.m4a и porthole.mp4.

Пока src/page.html нет, ничего в mockup/ не перезаписывается.
"""
import os
import re
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ROOT, "src")
MOCKUP = os.path.join(ROOT, "mockup")

MODULES = ["assets.js", "space.js", "flyby.js", "alien.js", "sky.js", "station.js", "main.js", "ship.js", "deathstar.js"]
LANGS = ["ru", "en"]


def read(path):
    with open(path, encoding="utf-8") as f:
        return f.read()


def warn(msg):
    print("ПРЕДУПРЕЖДЕНИЕ: " + msg, file=sys.stderr)


def lang_value(text, key, path):
    m = re.search(key + r"\s*:\s*'([^']*)'", text)
    if not m:
        raise SystemExit("В %s не найдено значение %s" % (path, key))
    return m.group(1)


def module_text(name):
    path = os.path.join(SRC, name)
    if not os.path.isfile(path):
        warn("нет файла модуля %s, вставлено пустое" % name)
        return ""
    return read(path)


def build_one(lang, page, style):
    lang_path = os.path.join(SRC, "lang-%s.js" % lang)
    if not os.path.isfile(lang_path):
        warn("нет файла %s, страница %s не собрана" % (lang_path, lang))
        return None
    lang_text = read(lang_path)
    html = page
    html = html.replace("{{htmlLang}}", lang_value(lang_text, "htmlLang", lang_path))
    html = html.replace("{{pageTitle}}", lang_value(lang_text, "pageTitle", lang_path))
    html = html.replace("{{noscript}}", lang_value(lang_text, "noscript", lang_path))
    scripts = [lang_text] + [module_text(name) for name in MODULES]
    html = html.replace("/*STYLE*/", style, 1)
    html = html.replace("/*SCRIPTS*/", "\n".join(scripts), 1)
    return html


def main():
    page_path = os.path.join(SRC, "page.html")
    if not os.path.isfile(page_path):
        print("src/page.html ещё нет: mockup/ не перезаписан")
        return 0
    page = read(page_path)
    style_path = os.path.join(SRC, "style.css")
    if not os.path.isfile(style_path):
        warn("нет src/style.css, стили пустые")
        style = ""
    else:
        style = read(style_path)
    os.makedirs(MOCKUP, exist_ok=True)
    for lang in LANGS:
        html = build_one(lang, page, style)
        if html is None:
            continue
        out = os.path.join(MOCKUP, "advent-%s.html" % lang)
        with open(out, "w", encoding="utf-8", newline="\n") as f:
            f.write(html)
        print("записано %s (%d байт)" % (out, len(html.encode("utf-8"))))
    return 0


if __name__ == "__main__":
    sys.exit(main())
