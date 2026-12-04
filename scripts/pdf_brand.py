"""The AprovaAí wordmark (frontend/public/aprova-ai-logo.svg) and palette, for reportlab PDFs.

A copy of backend/services/learning/app/learning/brand.py for the local scripts, which run outside that service.
"""

import re

from reportlab.lib import colors

# palette of the web app (frontend/src/app/globals.css)
NAVY = colors.HexColor("#0C2B51")
TEXT = colors.HexColor("#20343C")
MUTED = colors.HexColor("#5B6B72")
LINE = colors.HexColor("#DCE5E8")
TEAL = colors.HexColor("#075A76")
TEAL_SOFT = colors.HexColor("#E8F3F6")
TEAL_SOFT_2 = colors.HexColor("#D2E7EE")
SURFACE = colors.HexColor("#F6F8F9")

LOGO_WIDTH, LOGO_HEIGHT = 185.46, 43.67
# one path per glyph, in the SVG's own coordinates, keyed by the labels of the source file
LOGO_PATHS = {
    "r": "m 71.5,18.47 c 1.16,-3.88 -0.34,-6.26 -4.96,-5.72 -2.1,0.35 -2.94,0.79 -4.29,2.4 -0.31,-0.85 -0.7,-1.57 -1.57,-1.96 -0.98,-0.43 -3,-0.41 -3.98,0 -0.5,0.21 -1.19,0.69 -1.41,1.21 -0.24,0.57 -0.31,1.27 -0.35,1.88 -0.14,2.24 -0.24,17.21 0.23,18.28 0.31,0.71 0.86,1.28 1.6,1.55 1.13,0.41 3.37,0.38 4.46,-0.12 0.74,-0.34 1.28,-0.96 1.55,-1.72 1.16,-3.28 -1.47,-11.38 2.38,-13.2 2.36,-1.12 3.87,0.69 6,-1.9 0.27,-0.43 0.29,-0.54 0.36,-0.69 z",
    "o": "m 82.17,12.63 c -4.28,0.16 -8.48,2.23 -10.66,6.03 -0.11,0.17 -0.19,0.36 -0.28,0.53 -2.12,4.78 -1.88,9.64 1.63,13.76 5.26,5.05 13.44,4.99 18.63,-0.07 4.38,-4.26 4.42,-12.98 -0.1,-17.07 -2.51,-2.28 -5.89,-3.31 -9.21,-3.19 z m -3.26,6.24 c 0.17,0 0.34,0.03 0.51,0.07 1.04,0.24 8.36,4.31 8.73,5.02 0.18,0.34 0.25,0.79 0.13,1.16 -0.35,1.05 -2.66,2 -3.65,2.53 -1.91,1.01 -7.22,5.12 -7.02,0.52 0.12,-2.72 -0.21,-5.56 0.11,-8.26 0.05,-0.45 0.85,-0.87 1.19,-1.03 z",
    "A_1": "m 16.55,2.55 c -0.39,0.02 -0.76,0.07 -1.12,0.15 -3.53,0.73 -4.57,4.26 -5.82,7.1 l -2.82,6.45 -3.87,8.9 c -0.96,2.21 -2.96,6.28 -2.93,8.6 0.03,2.05 4.02,3.63 5.89,3.03 2.47,-0.8 3.39,-4.47 4.21,-6.61 l 10.61,0.43 c 0.89,3.82 1.02,7.44 6.32,6.17 0.93,-0.22 2.02,-0.72 2.52,-1.57 0.09,-0.16 0.18,-0.32 0.26,-0.49 0.02,-1.44 0.07,-2.81 -0.02,-4.26 C 28.12,22.41 25.36,14.16 23.31,6.23 22.58,3.45 19.26,2.38 16.55,2.55 Z m -0.21,11.67 0.29,0.1 c 0.43,0.36 2.13,7.65 2.45,8.91 -1.15,-0.01 -2.29,-0.05 -3.43,-0.11 l -2.9,-0.09 c 0.83,-2.18 2.6,-6.84 3.59,-8.81 z",
    "A_2": "m 154.95,2.4 c -0.32,-0.01 -0.66,0.01 -1.02,0.03 -3.04,0.17 -4.69,1.44 -5.62,4.35 -2.5,7.87 -5.31,15.8 -7.64,23.71 -0.23,1.68 -0.34,2.38 -0.35,4.06 0.8,2.35 4.53,2.9 6.51,1.91 1.76,-0.88 2.35,-4.13 2.87,-5.93 3.49,-0.05 7.01,-0.22 10.5,-0.3 0.51,1.5 0.96,2.97 1.59,4.42 1.14,2.72 3.76,2.79 6.09,1.58 2.12,-1.1 2.86,-2.43 2.16,-4.68 -0.52,-1.68 -1.16,-3.33 -1.77,-4.97 -1.12,-3.02 -2.26,-6.04 -3.41,-9.06 l -2.77,-7.3 c -1.53,-4.03 -2.33,-7.73 -7.15,-7.81 z m -0.52,11.82 c 0.07,0.02 0.09,0.02 0.15,0.05 0.54,0.26 2.82,7.66 3.21,8.8 l -2.77,0.03 c -1.08,0.06 -2.22,0.06 -3.31,0.07 0.61,-2.12 1.94,-7.16 2.71,-8.96 z",
    "p": "m 43.84,12.83 c -1.21,-0.04 -2.4,0.13 -3.44,0.58 -1.02,0.44 -1.69,1.13 -2.41,1.93 -0.79,-2.8 -3.94,-2.89 -6.3,-2 -0.87,0.33 -1.33,1.12 -1.61,1.96 -0.35,1.82 0.15,14.72 -0.26,15.14 l -0.04,0 c 0.09,1.45 0.04,2.81 0.02,4.26 l 0.15,0.1 c 0.13,1.58 -0.11,4.74 0.12,6.06 1.07,4.07 7.78,3.44 8.31,-0.11 0.23,-1.55 0.08,-4.7 0.07,-6.36 1.51,1.63 3.05,2.12 5.24,2.03 2.95,-0.15 5.72,-1.46 7.69,-3.63 4.55,-5.02 4.21,-14.59 -1.9,-18.28 -1.56,-0.94 -3.64,-1.6 -5.65,-1.67 z m -1.43,7.72 c 4.69,0.06 5.09,6.95 0.54,8.28 -1.88,0.13 -3.43,-0.77 -4.01,-2.6 -0.38,-1.23 -0.24,-2.57 0.37,-3.7 0.63,-1.14 1.42,-1.61 2.63,-1.96 0.16,-0.01 0.32,-0.02 0.47,-0.02 z",
    "a": "m 136.43,12.65 c -0.89,0.01 -1.78,0.15 -2.45,0.43 -0.81,0.33 -1.11,1.03 -1.42,1.77 -4.02,-4.35 -12.04,-1.18 -14.36,3.53 -0.38,0.81 -0.7,1.63 -0.97,2.24 -2.06,5.57 0.48,13.14 6.48,15.17 3.36,1.14 6.35,0.99 8.86,-1.78 0.7,3.34 6.2,3.15 7.12,0.46 0,0 0.4,-0.61 0.88,-5.67 0.01,-2.46 0.36,-12.75 -0.28,-14.39 -0.25,-0.65 -0.76,-1.08 -1.4,-1.35 -0.67,-0.28 -1.55,-0.41 -2.44,-0.41 z m -8.19,7.72 c 4.71,0.03 5.64,6.35 1.17,8.13 -4.9,0.84 -6.11,-6.48 -1.64,-8.12 0.16,-0.01 0.32,-0.02 0.47,-0.02 z",
    "v": "m 105.74,26.4 c 1.37,-2.87 2.66,-6.92 3.89,-9.96 1.53,-3.77 3,-4.3 6.87,-2.96 2.65,0.92 2.34,2.71 1.47,4.83 -0.33,0.69 -0.72,1.44 -0.97,2.15 -0.07,0.19 -0.14,0.37 -0.22,0.55 -1.27,2.75 -2.56,5.48 -3.89,8.2 -0.73,1.49 -2,4.21 -2.99,5.42 -0.59,0.73 -1.37,1.29 -2.26,1.61 -1.89,0.67 -5.37,0.44 -6.44,-1.44 -3.03,-5.32 -5.12,-11.34 -7.46,-16.97 -0.94,-2.27 -0.23,-3.89 2.22,-4.6 5.13,-1.48 5.56,1.22 6.96,5.09 1,2.67 1.94,5.36 2.83,8.07 z",
    "i_1": "m 174.07,14.12 c 1.52,-0.03 4.58,-0.14 4.77,1.98 0.48,5.28 0.08,10.74 0.21,16.05 0.06,2.53 -0.42,3.81 -3.12,4.38 -4.61,0.06 -5.3,-0.57 -5.24,-5.18 0.07,-4.87 -0.15,-9.89 0.1,-14.77 0.08,-1.63 1.85,-2.3 3.29,-2.47 z",
    "i_2": "m 178.53,2.98 c 0.09,-0.01 0.41,-0.02 0.48,-0.02 0.81,0.04 4.29,2.67 4.75,3.15 0.36,1.12 -0.98,2.09 -1.67,2.77 -2.25,2.2 -4.79,2.99 -7.65,4.13 -1.19,0.44 -3.37,1.71 -4.1,0.32 0.01,-1.5 6.1,-8.25 7.31,-9.85 0.14,-0.18 0.64,-0.41 0.87,-0.51 z",
    "i_3": "m 185.19,0 0.16,0.01 0.12,0.17 c -0.12,1.17 -0.78,3.8 -1.05,5.08 -0.64,-0.38 -1.71,-1.19 -2.35,-1.65 l -1.94,-1.42 c 1.31,-0.68 3.63,-1.58 5.06,-2.19 z",
}
TOKEN = re.compile(r"[MmCcSsLlHhVvZz]|-?(?:\d+\.?\d*|\.\d+)")


def logo_path(pdf, d, x, y, scale):
    """Turns one SVG path into a reportlab path; (x, y) is the logo's lower left, and SVG y grows down."""
    tokens = TOKEN.findall(d)
    path = pdf.beginPath()
    cx = cy = sx = sy = 0.0
    last_control = None
    command = ""
    index = 0

    def point(px, py):
        return x + px * scale, y + (LOGO_HEIGHT - py) * scale

    def numbers(count):
        nonlocal index
        values = [float(value) for value in tokens[index:index + count]]
        index += count
        return values

    while index < len(tokens):
        if tokens[index].isalpha():
            command = tokens[index]
            index += 1
            if command in "Zz":
                path.close()
                cx, cy = sx, sy
                last_control = None
                continue
        relative = command.islower()
        kind = command.upper()
        if kind == "M":
            px, py = numbers(2)
            cx, cy = (cx + px, cy + py) if relative else (px, py)
            sx, sy = cx, cy
            path.moveTo(*point(cx, cy))
            command = "l" if relative else "L"
            last_control = None
        elif kind in "LHV":
            if kind == "L":
                px, py = numbers(2)
                cx, cy = (cx + px, cy + py) if relative else (px, py)
            elif kind == "H":
                (px,) = numbers(1)
                cx = cx + px if relative else px
            else:
                (py,) = numbers(1)
                cy = cy + py if relative else py
            path.lineTo(*point(cx, cy))
            last_control = None
        else:
            if kind == "C":
                x1, y1, x2, y2, px, py = numbers(6)
                if relative:
                    x1, y1, x2, y2 = cx + x1, cy + y1, cx + x2, cy + y2
            else:
                x2, y2, px, py = numbers(4)
                if relative:
                    x2, y2 = cx + x2, cy + y2
                x1, y1 = (2 * cx - last_control[0], 2 * cy - last_control[1]) if last_control else (cx, cy)
            if relative:
                px, py = cx + px, cy + py
            path.curveTo(*point(x1, y1), *point(x2, y2), *point(px, py))
            last_control = (x2, y2)
            cx, cy = px, py
    return path


def draw_logo(pdf, x, y, height, color=NAVY, glyphs=None):
    """Draws the wordmark, or only the named glyphs, with its lower left at (x, y); returns the full logo's width."""
    scale = height / LOGO_HEIGHT
    pdf.saveState()
    pdf.setFillColor(color)
    for name, d in LOGO_PATHS.items():
        if glyphs is None or name in glyphs:
            pdf.drawPath(logo_path(pdf, d, x, y, scale), stroke=0, fill=1, fillMode=0)  # even-odd, so the counters of A, o, p and a stay open
    pdf.restoreState()
    return LOGO_WIDTH * scale
