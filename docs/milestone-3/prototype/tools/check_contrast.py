"""WCAG 2.2 contrast check for the colour pairs the mockups actually use.

Run: python3 docs/milestone-3/prototype/tools/check_contrast.py
Normal text needs 4.5:1; large text (24 px, or 18.66 px bold) and icons/UI parts need 3:1.
Translucent colours are blended over their real background first.
"""

def hex_rgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))

def blend(fg, alpha, bg):
    return tuple(round(f * alpha + b * (1 - alpha)) for f, b in zip(fg, bg))

def lum(rgb):
    def ch(c):
        c = c / 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = (ch(c) for c in rgb)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b

def ratio(a, b):
    la, lb = sorted((lum(a), lum(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)

T = {k: hex_rgb(v) for k, v in {
    'ink': '#151C3F', 'ink2': '#3D4466', 'ink3': '#646A89', 'indigo': '#2E3FA3', 'indigoWash': '#ECEEFA',
    'paper': '#F5F6FA', 'surface': '#FFFFFF', 'line': '#DCDFEA', 'lineSoft': '#E9EBF2', 'lineStrong': '#80869F', 'marigoldStrong': '#B8800B', 'marigold': '#F3B62D',
    'marigoldWash': '#FDF3D8', 'madder': '#B23A2E', 'madderWash': '#F8E7E4', 'leaf': '#18754E', 'leafWash': '#E3F2EA',
    'overlayText': '#F2F3F8', 'overlayMuted': '#A9AFCB', 'marigoldText': '#7A5600', 'white': '#FFFFFF',
    'callBg': '#1C2130', 'bandText': '#C9CDE3', 'privOk': '#8FE0BA', 'privMaybe': '#F6CB68', 'kind': '#B9C0F2',
    'noteText': '#F4D990', 'pointText': '#DADDEB', 'shieldText': '#25553F',
}.items()}

overlay_bg = blend(T['ink'], 0.94, T['callBg'])          # overlay panel over the dark call
priv_ok_bg = blend(hex_rgb('#6FD3A4'), 0.12, overlay_bg)
priv_maybe_bg = blend(T['marigold'], 0.14, overlay_bg)
kind_bg = blend(hex_rgb('#7888E6'), 0.18, overlay_bg)
note_bg = blend(T['marigold'], 0.10, overlay_bg)
cue_bg = blend(T['marigold'], 0.55, overlay_bg)

PAIRS = [
    # (description, foreground, background, minimum)
    ('Body text on paper', T['ink'], T['paper'], 4.5),
    ('Secondary text on paper', T['ink2'], T['paper'], 4.5),
    ('Muted text on paper (13 px captions)', T['ink3'], T['paper'], 4.5),
    ('Muted text on white panels', T['ink3'], T['surface'], 4.5),
    ('Link and text button, indigo on white', T['indigo'], T['surface'], 4.5),
    ('Indigo on paper', T['indigo'], T['paper'], 4.5),
    ('White on indigo button', T['white'], T['indigo'], 4.5),
    ('Selected nav, indigo on indigo wash', T['indigo'], T['indigoWash'], 4.5),
    ('Leaf tag text on leaf wash', T['leaf'], T['leafWash'], 4.5),
    ('Leaf text on white', T['leaf'], T['surface'], 4.5),
    ('Madder tag text on madder wash', T['madder'], T['madderWash'], 4.5),
    ('Madder button text on white', T['madder'], T['surface'], 4.5),
    ('Marigold tag text on marigold wash', T['marigoldText'], T['marigoldWash'], 4.5),
    ('Shield panel text on leaf wash', T['shieldText'], T['leafWash'], 4.5),
    ('Control border on white: inputs, quiet buttons, switches (UI part)', T['lineStrong'], T['surface'], 3.0),
    ('Control border on paper (UI part)', T['lineStrong'], T['paper'], 3.0),
    ('Panel border on white (decorative, not required)', T['line'], T['surface'], 1.0),
    ('Text on ink panels (band, next interview)', T['bandText'], T['ink'], 4.5),
    ('Overlay text on overlay', T['overlayText'], overlay_bg, 4.5),
    ('Overlay muted text on overlay', T['overlayMuted'], overlay_bg, 4.5),
    ('Overlay points text on overlay', T['pointText'], overlay_bg, 4.5),
    ('"Hidden" badge text', T['privOk'], priv_ok_bg, 4.5),
    ('"May be visible" badge text', T['privMaybe'], priv_maybe_bg, 4.5),
    ('Question type label', T['kind'], kind_bg, 4.5),
    ('Mac warning text', T['noteText'], note_bg, 4.5),
    ('Cue highlight: white text on marigold', T['white'], cue_bg, 4.5),
    ('Progress bar indigo on line-soft (UI part)', T['indigo'], T['lineSoft'], 3.0),
    ('Current-step mark on paper, marigold strong (UI part)', T['marigoldStrong'], T['paper'], 3.0),
    ('Marigold progress dots on ink (UI part)', T['marigold'], T['ink'], 3.0),
]

if __name__ == '__main__':
    fails = 0
    for name, fg, bg, need in PAIRS:
        r = ratio(fg, bg)
        ok = r >= need
        fails += not ok
        print(f"{'PASS' if ok else 'FAIL'}  {r:5.2f}:1  (needs {need}:1)  {name}")
    print(f"\n{len(PAIRS) - fails} of {len(PAIRS)} pairs pass.")
