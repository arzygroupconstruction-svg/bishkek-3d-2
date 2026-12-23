# Названия объектов шрифтом Bank Gothic → контуры в names.js (сам шрифт платный, на сайт его не кладём).
# Запуск после нового объекта: python3 bake-names.py (нужен пакет fonttools), затем python3 stamp.py
import json, os, re
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
folder = os.path.expanduser('~/Library/Fonts/')
latin, russian = TTFont(folder + 'BankGothicCMdBT-Medium.otf'), TTFont(folder + 'Bank_Gothic_Medium(RUS BY LYAJKA)_0.ttf')
names = re.findall(r'"id": \d+, "name": "([^"]+)"', open('objects.js').read())
out = {}
for name in names:
    font = latin if name.isascii() else russian
    cmap, glyphs, k = font.getBestCmap(), font.getGlyphSet(), 1000 / font['head'].unitsPerEm
    x, d = 0, ''
    for ch in name:
        glyph = glyphs[cmap[ord(ch)]]; pen = SVGPathPen(glyphs, ntos=lambda v: str(round(v)))
        glyph.draw(TransformPen(pen, (k, 0, 0, -k, x, 0))); d += pen.getCommands(); x += glyph.width * k
    out[name] = [round(x), d]
open('names.js', 'w').write('const NAMES = ' + json.dumps(out, ensure_ascii=False, indent=0) + ';\n')
print(len(out), 'названий')
