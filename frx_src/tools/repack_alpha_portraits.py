import os, base64
from PIL import Image
base = r'C:\Users\Administrator\Doubao\chats\2026-12-28\new-chat-1\frx_src'
pdir = os.path.join(base, 'assets', 'portraits')
keys = ['hanli', 'lifei', 'mo', 'custom', 'yanshi', 'ouyang', 'zhangtie', 'mafu', 'sun', 'jinguang', 'folk_kid', 'folk_adult']
lines = [
    "'use strict';",
    '/* Seedream 5.5 立绘按显示尺寸压缩的透明底 WebP 内嵌数据（300x400 q80，边缘泛洪去白底，融合水墨画卷），单文件离线零外链 */',
    'window.FRX = window.FRX || {};',
    'FRX.UIArt = FRX.UIArt || {};',
    'FRX.UIArt.PORTRAIT_IMGS = {'
]
tot = 0
for k in keys:
    im = Image.open(os.path.join(pdir, k + '_alpha.webp')).convert('RGBA')
    out = os.path.join(pdir, k + '_alpha.webp')
    im.save(out, 'WEBP', quality=78, method=6, alpha_quality=62)
    b = open(out, 'rb').read()
    tot += len(b)
    lines.append("  %s: 'data:image/webp;base64,%s'," % (k, base64.b64encode(b).decode()))
lines.append('};')
with open(os.path.join(base, 'ui', 'portraitData.js'), 'w', encoding='utf-8', newline='\n') as f:
    f.write('\n'.join(lines) + '\n')
print('alpha WebP 12 raw KB:', round(tot/1024, 1))
