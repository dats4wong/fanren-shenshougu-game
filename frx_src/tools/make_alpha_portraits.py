import os
from collections import deque
from PIL import Image, ImageFilter

base = r'C:\Users\Administrator\Doubao\chats\2026-12-28\new-chat-1\frx_src'
pdir = os.path.join(base, 'assets', 'portraits')
keys = ['hanli', 'lifei', 'mo', 'custom', 'yanshi', 'ouyang', 'zhangtie', 'mafu', 'sun', 'jinguang', 'folk_kid', 'folk_adult']

def is_bg_px(r, g, b):
    mn = min(r, g, b); mx = max(r, g, b)
    # 宣纸白/浅米灰背景：明度高、饱和度低
    return mn >= 196 and (mx - mn) <= 28

for k in keys:
    src = os.path.join(pdir, k + '.webp')
    dst = os.path.join(pdir, k + '_alpha.webp')
    im = Image.open(src).convert('RGBA')
    w, h = im.size
    px = im.load()
    visited = bytearray(w * h)
    q = deque()
    # 从四条边的所有合格背景像素播种
    seeds = []
    for x in range(w):
        for y in (0, 1, 2, h - 3, h - 2, h - 1):
            r, g, b, a = px[x, y]
            if is_bg_px(r, g, b): seeds.append((x, y))
    for y in range(h):
        for x in (0, 1, 2, w - 3, w - 2, w - 1):
            r, g, b, a = px[x, y]
            if is_bg_px(r, g, b): seeds.append((x, y))
    for sx, sy in seeds:
        idx = sy * w + sx
        if not visited[idx]:
            visited[idx] = 1
            q.append((sx, sy))
    bg_mask = Image.new('L', (w, h), 255)
    mp = bg_mask.load()
    for (x, y) in seeds:
        mp[x, y] = 0
    while q:
        x, y = q.popleft()
        for nx, ny in ((x-1,y),(x+1,y),(x,y-1),(x,y+1)):
            if 0 <= nx < w and 0 <= ny < h:
                i2 = ny * w + nx
                if not visited[i2]:
                    r, g, b, a = px[nx, ny]
                    if is_bg_px(r, g, b):
                        visited[i2] = 1
                        mp[nx, ny] = 0
                        q.append((nx, ny))
    # 对 0(背景) / 255(人物) 掩码做一次 2px 高斯羽化柔化发丝边缘
    bg_soft = bg_mask.filter(ImageFilter.GaussianBlur(radius=1.4))
    bp = bg_soft.load()
    out = im.copy()
    op = out.load()
    transparent_cnt = 0
    for y in range(h):
        for x in range(w):
            r, g, b, a = op[x, y]
            alpha = bp[x, y]
            if alpha < 250:
                op[x, y] = (r, g, b, alpha)
            if alpha < 40:
                transparent_cnt += 1
    out.save(dst, 'WEBP', quality=80, method=6, exact=True)
    pct = transparent_cnt * 100.0 / (w * h)
    print('%s: transparent=%.1f%%, orig=%.1fKB -> alpha=%.1fKB' % (k, pct, os.path.getsize(src)/1024, os.path.getsize(dst)/1024))
