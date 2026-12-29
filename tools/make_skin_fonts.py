"""Shrinks skins/*/letters.ttf to a small letters.woff2 with Latin letters only. Needs fonttools and brotli.
A font whose licence reserves its name must get another one, since this changes it: "Foyer" and the skin's name."""
import glob, io, os
from fontTools import subset
from fontTools.ttLib import TTFont
for p in glob.glob('skins/*/letters.ttf'):
    f = TTFont(io.BytesIO(open(p, 'rb').read())); o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['*']
    if 'fvar' in f and any(a.axisTag in ('XROT', 'YROT') for a in f['fvar'].axes):
        from fontTools.varLib.instancer import instantiateVariableFont
        f = instantiateVariableFont(f, {a.axisTag: a.defaultValue for a in f['fvar'].axes})
    s = subset.Subsetter(o); s.populate(unicodes=[*range(0x20, 0x250), *range(0x2010, 0x2030), 0x20ac, 0x2122]); s.subset(f)
    lic = os.path.join(os.path.dirname(p), 'font-licence.txt')
    if os.path.exists(lic) and 'with Reserved Font Name' in open(lic, encoding='utf-8').read():
        old, new = f['name'].getDebugName(1), 'Foyer ' + os.path.basename(os.path.dirname(p)).title()
        for r in f['name'].names:
            if r.nameID in (1, 3, 4, 6, 16, 18, 21): r.string = r.toUnicode().replace(old, new).replace(' ' if r.nameID == 6 else '\0', '')
    subset.save_font(f, p[:-3] + 'woff2', o); f.close(); os.remove(p); print(p, os.path.getsize(p[:-3] + 'woff2'))
