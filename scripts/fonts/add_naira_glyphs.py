"""Adds the naira sign, s-dot-below and S-dot-below to our copies of Hanken Grotesk.

The upstream font (3.013) has none of the three, so phones and browsers drew them in another font.
Each is built from Hanken's own shapes: the naira is its N with two bars, and the s letters take the
dot from its e-dot-below. Names, metrics and every existing glyph stay as they are.

Run on fresh upstream files (pip install fonttools skia-pathops):
    python scripts/fonts/add_naira_glyphs.py in.ttf out.ttf
"""

import sys

from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont
from fontTools.ttLib.removeOverlaps import removeOverlaps

NAIRA, S_DOT, CAP_S_DOT = "uni20A6", "uni1E63", "uni1E62"
# Bar thickness by OS/2 weight: a little under the N's stems, so the counters stay open.
BAR = {400: 54, 500: 62, 600: 70}
GAP = 76
SIDE = 12
# Extra room after the bars, so the sign does not touch the first digit.
AFTER = 16


def centre(glyph):
    return (glyph.xMin + glyph.xMax) / 2


def add_dot(font, base, name, model, model_base):
    """`base` with the dot below, set the way `model` (e or E with a dot) sets it."""
    glyf = font["glyf"]
    dot = next(c for c in glyf[model].components if c.glyphName != model_base)
    from_centre = dot.x - centre(glyf[model_base])
    pen = TTGlyphPen(font.getGlyphSet())
    pen.addComponent(base, (1, 0, 0, 1, 0, 0))
    pen.addComponent(dot.glyphName, (1, 0, 0, 1, round(centre(glyf[base]) + from_centre), dot.y))
    glyf[name] = pen.glyph()
    font["hmtx"][name] = font["hmtx"][base]


def add_naira(font):
    glyf, hmtx = font["glyf"], font["hmtx"]
    n, width = glyf["N"], hmtx["N"][0]
    bar = BAR[font["OS/2"].usWeightClass]
    middle = n.yMax / 2
    pen = TTGlyphPen(font.getGlyphSet())
    font.getGlyphSet()["N"].draw(pen)
    for low in (middle - GAP / 2 - bar, middle + GAP / 2):
        low, high = round(low), round(low + bar)
        pen.moveTo((SIDE, low))
        pen.lineTo((SIDE, high))
        pen.lineTo((width - SIDE, high))
        pen.lineTo((width - SIDE, low))
        pen.closePath()
    glyf[NAIRA] = pen.glyph()
    hmtx[NAIRA] = (width + AFTER, SIDE)
    removeOverlaps(font, [NAIRA])


def copy_layout_classes(font, new, like):
    """Kerning and glyph classes for `new` follow `like`."""
    gdef = font["GDEF"].table.GlyphClassDef.classDefs
    gdef[new] = gdef.get(like, 1)
    for lookup in font["GPOS"].table.LookupList.Lookup:
        for sub in lookup.SubTable:
            sub = getattr(sub, "ExtSubTable", sub)
            if type(sub).__name__ != "PairPos" or sub.Format != 2:
                continue
            for classes in (sub.ClassDef1.classDefs, sub.ClassDef2.classDefs):
                if like in classes:
                    classes[new] = classes[like]
            if like in sub.Coverage.glyphs:
                sub.Coverage.glyphs.append(new)
                sub.Coverage.glyphs.sort(key=font.getGlyphID)


def main(source, target):
    font = TTFont(source)
    cmap = font.getBestCmap()
    if 0x20A6 in cmap:
        sys.exit(f"{source} already has the naira sign")
    add_naira(font)
    add_dot(font, "s", S_DOT, cmap[0x1EB9], "e")
    add_dot(font, "S", CAP_S_DOT, cmap[0x1EB8], "E")
    copy_layout_classes(font, S_DOT, "s")
    copy_layout_classes(font, CAP_S_DOT, "S")
    for table in font["cmap"].tables:
        if table.isUnicode():
            table.cmap.update({0x20A6: NAIRA, 0x1E63: S_DOT, 0x1E62: CAP_S_DOT})
    for record in font["name"].names:
        if record.nameID == 5:
            record.string = f"{record}; Bookhushly: naira, s and S with dot below"
    font.save(target)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
