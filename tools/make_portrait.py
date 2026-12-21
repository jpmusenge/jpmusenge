"""Turn a photo into portrait.txt (114 columns of ASCII art) for render.mjs.
Usage: pip install opencv-python numpy
       python tools/make_portrait.py
Edit the boxes below if you swap in a different photo (all in original-photo pixels)."""
import cv2, numpy as np

SRC    = 'assets/portrait-source.jpg'
PERSON = (280, 1030, 830, 2304)   # x0, y0, x1, y1: loose box around you, for background removal
CROP   = (262, 1020, 848, 1825)   # x0, y0, x1, y1: the part shown on the card (head to waist)
FACE   = (475, 1050, 650, 1300)   # x0, y0, x1, y1: face, gets extra contrast
RAMP   = " .'`^,:;-~+=*xoaX#%&@"  # must match RAMP in render.mjs

img = cv2.imread(SRC); H, W = img.shape[:2]
s = 4; small = cv2.resize(img, (W // s, H // s)); m = np.zeros(small.shape[:2], np.uint8)
px0, py0, px1, py1 = PERSON
cv2.grabCut(small, m, (px0 // s, py0 // s, (px1 - px0) // s, (py1 - py0) // s),
            np.zeros((1, 65)), np.zeros((1, 65)), 8, cv2.GC_INIT_WITH_RECT)
fg = np.where((m == 1) | (m == 3), 255, 0).astype(np.uint8)
fg = cv2.resize(cv2.morphologyEx(fg, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)), (W, H))

x0, y0, x1, y1 = CROP
cols, cw, ch = 114, 3.14, 6.56
rows = int(round((y1 - y0) / (x1 - x0) * cols * cw / ch))
gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
g = cv2.createCLAHE(2.0, (4, 4)).apply(cv2.resize(gray[y0:y1, x0:x1], (cols * 4, rows * 4), interpolation=cv2.INTER_AREA))
M4 = cv2.resize(fg[y0:y1, x0:x1], (cols * 4, rows * 4)) / 255.

a, b = np.percentile(g[M4 > 0.5], 5), np.percentile(g[M4 > 0.5], 99)
tone = np.clip((g - a) / (b - a), 0, 1) ** 1.3
sx, sy = cols * 4 / (x1 - x0), rows * 4 / (y1 - y0)
fx0, fy0, fx1, fy1 = int((FACE[0] - x0) * sx), int((FACE[1] - y0) * sy), int((FACE[2] - x0) * sx), int((FACE[3] - y0) * sy)
f = g[fy0:fy1, fx0:fx1].astype(float); fa, fb = np.percentile(f, 3), np.percentile(f, 99.5)
tone[fy0:fy1, fx0:fx1] = np.maximum(tone[fy0:fy1, fx0:fx1], np.clip((f - fa) / (fb - fa), 0, 1) ** 1.1 * 0.95)

sketch = cv2.divide(g, 255 - cv2.GaussianBlur(255 - g, (0, 0), 5), scale=256) / 255.
T = cv2.resize(tone, (cols, rows), interpolation=cv2.INTER_AREA)
E = cv2.resize(np.clip((1 - sketch) * 1.2, 0, 1), (cols, rows), interpolation=cv2.INTER_AREA)
M = cv2.resize(M4, (cols, rows), interpolation=cv2.INTER_AREA)
d = np.clip(T * 0.85 + E, 0, 1) * M
d = np.where((M > 0.5) & (d < 0.1), 0.1, d)

lines = [''.join(RAMP[min(len(RAMP) - 1, int(v * len(RAMP)))] for v in r).rstrip() for r in d]
open('portrait.txt', 'w').write('\n'.join(lines) + '\n')
print(f'Wrote portrait.txt ({cols}x{rows})')
