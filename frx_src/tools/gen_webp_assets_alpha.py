import os, io, base64, urllib.request
from PIL import Image

base = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
out_dir = os.path.join(base, 'props')
webp_dir = os.path.join(base, 'frx_src', 'assets', 'props')

url = 'https://aka.doubaocdn.com/s/z4TF5riFHC'
awake_webp = os.path.join(webp_dir, 'bottle_awake.webp')
if not os.path.exists(awake_webp):
    data = urllib.request.urlopen(url, timeout=60).read()
    with open(os.path.join(out_dir, 'bottle_awake_小绿瓶金文觉醒.png'), 'wb') as f:
        f.write(data)
    im = Image.open(io.BytesIO(data)).convert('RGB')
    w, h = im.size
    s = min(w, h)
    im = im.crop(((w - s) // 2, (h - s) // 2, (w + s) // 2, (h + s) // 2)).resize((192, 192), Image.LANCZOS)
    im.save(awake_webp, 'WEBP', quality=80, method=6)

pdir = os.path.join(base, 'frx_src', 'assets', 'portraits')
keys = ['hanli', 'lifei', 'mo', 'custom', 'yanshi', 'ouyang', 'zhangtie', 'mafu', 'sun', 'jinguang', 'folk_kid', 'folk_adult']
lines = [
    "'use strict';",
    '/* Seedream 5.5 立绘按显示尺寸压缩的 WebP 内嵌数据（300x400 q80），单文件离线零外链 */',
    'window.FRX = window.FRX || {};',
    'FRX.UIArt = FRX.UIArt || {};',
    'FRX.UIArt.PORTRAIT_IMGS = {'
]
tot_p = 0
for k in keys:
    b = open(os.path.join(pdir, k + '_alpha.webp'), 'rb').read()
    tot_p += len(b)
    lines.append("  %s: 'data:image/webp;base64,%s'," % (k, base64.b64encode(b).decode()))
lines.append('};')
with open(os.path.join(base, 'frx_src', 'ui', 'portraitData.js'), 'w', encoding='utf-8', newline='\n') as f:
    f.write('\n'.join(lines) + '\n')
print('portraitData.js 12 WebP raw KB: %.1f' % (tot_p / 1024))

pkeys = ['bottle_plain', 'bottle_awake', 'pill_gold', 'pill_green', 'worm_pill', 'herb_ling', 'seed_pack', 'warm_jade', 'shenxian_ling', 'talisman', 'fubao_gold', 'sword', 'letter']
prop_lines = [
    "'use strict';",
    '/* Seedream 5.5 器物图鉴内嵌小图（192x192 WebP）与物品分类映射，单张约 3~6KB */',
    'window.FRX = window.FRX || {};',
    'FRX.UIArt = FRX.UIArt || {};',
    'FRX.UIArt.PROP_IMGS = {'
]
tot_pr = 0
for k in pkeys:
    b = open(os.path.join(webp_dir, k + '_alpha.webp'), 'rb').read()
    tot_pr += len(b)
    prop_lines.append("  %s: 'data:image/webp;base64,%s'," % (k, base64.b64encode(b).decode()))
prop_lines.append('};')
prop_lines.append("""
FRX.UIArt.resolvePropKey = function (itemId, name, cat) {
  const id = String(itemId || ''), nm = String(name || ''), c = String(cat || '');
  if (id === 'item_warm_jade' || nm.indexOf('暖阳宝玉') >= 0) return 'warm_jade';
  if (id.indexOf('shenxian') >= 0 || nm.indexOf('升仙令') >= 0) return 'shenxian_ling';
  if (id === 'pill_jieyao' || nm.indexOf('虫丸') >= 0) return 'worm_pill';
  if (id === 'box_baiyu') return 'worm_pill';
  if (c === 'pill') return nm.indexOf('散') >= 0 ? 'pill_green' : 'pill_gold';
  if (c === 'poison') return 'pill_green';
  if (c === 'seed') return 'seed_pack';
  if (c === 'herb') return 'herb_ling';
  if (c === 'talisman') return 'talisman';
  if (c === 'fubao' || nm.indexOf('符宝') >= 0) return 'fubao_gold';
  if (c === 'artifact' || c === 'weapon' || nm.indexOf('飞剑') >= 0) return 'sword';
  if (c === 'note' || c === 'book' || c === 'token') return 'letter';
  return null;
};
""")
with open(os.path.join(base, 'frx_src', 'ui', 'propData.js'), 'w', encoding='utf-8', newline='\n') as f:
    f.write('\n'.join(prop_lines) + '\n')
print('propData.js 13 WebP raw KB: %.1f' % (tot_pr / 1024))

