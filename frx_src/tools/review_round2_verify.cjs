/* v0.7.3 第二轮外部评审 P1/P2 精修 + 掌天瓶真名规避铁则 正式验收
 * 运行：node frx_src/tools/review_round2_verify.cjs
 */
'use strict';
const path = require('path');
const fs = require('fs');
const os = require('os');
const assert = require('assert');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '../..');
const SRC = path.resolve(__dirname, '..');
const HTML = path.join(ROOT, '凡人修仙传_v0.7_神手谷生死局.html');
const SHOTS = process.env.ROUND2_SHOTS_DIR || path.join(os.tmpdir(), 'frx_round2_shots');
fs.mkdirSync(SHOTS, { recursive: true });

[
  'data/items.js', 'data/scenes.js', 'data/npcs.js', 'data/era.js',
  'engine/rng.js', 'engine/state.js', 'engine/laws.js', 'engine/martial.js', 'engine/duoshe.js',
  'engine/clock.js', 'engine/worldTick.js', 'engine/intent.js', 'engine/canonTrack.js', 'engine/actions.js', 'engine/guide.js', 'engine/homestead.js', 'engine/lore.js', 'engine/save.js',
  'stages/combat.js', 'stages/moClash.js', 'stages/worldStages.js', 'stages/lifeNpc.js', 'stages/index.js'
].forEach(f => require(path.join(SRC, f)));

const FRX = globalThis.FRX;
const Laws = FRX.Engine.Laws, Guide = FRX.Engine.Guide, Lore = FRX.Engine.Lore, StRef = FRX.Engine.State;

let passed = 0;
function ok(cond, msg) { if (!cond) throw new Error('Node 断言失败: ' + msg); passed++; console.log('  [PASS] ' + msg); }

// ==================== A. Node 静态源码与规则逻辑验证 ====================
console.log('--- A. 掌天瓶真名全盘规避 & 认知穿透 & 护盾方案 A 验证 ---');

function walkJs(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === 'tools' || ent.name === 'node_modules' || ent.name.startsWith('shots')) continue;
    const fp = path.join(dir, ent.name);
    if (ent.isDirectory()) walkJs(fp, out);
    else if (ent.isFile() && ent.name.endsWith('.js')) out.push(fp);
  }
  return out;
}
const jsFiles = walkJs(SRC);
const ztHits = [];
const qpHits = [];
for (const fp of jsFiles) {
  const rel = path.relative(SRC, fp).replace(/\\/g, '/');
  fs.readFileSync(fp, 'utf8').split(/\r?\n/).forEach((line, idx) => {
    if (line.includes('掌天瓶')) ztHits.push(`${rel}:${idx + 1}:${line.trim()}`);
    if (line.includes('青瓶')) qpHits.push(`${rel}:${idx + 1}:${line.trim()}`);
  });
}
ok(ztHits.length === 1 && ztHits[0].startsWith('engine/lore.js:') && ztHits[0].includes("story: '现在可以告诉你这件宝贝在原作里的名字了"),
  '全运行源码「掌天瓶」字面仅保留唯一 1 处：风华录小绿瓶探索彩蛋 story 正文（实际命中 ' + ztHits.length + ' 处：' + JSON.stringify(ztHits.map(s => s.split(':').slice(0, 2).join(':'))) + '）');
ok(qpHits.length === 0, '运行源码「青瓶」旧称/代称清零（统一小绿瓶，实际残留 ' + qpHits.length + ' 处：' + qpHits.slice(0, 3).join(' | ') + '）');
assert(!fs.readFileSync(path.join(SRC, 'ui/sceneActions.js'), 'utf8').includes("t.canon.split('。')[0]"));
ok(true, '考据折叠不再截取 canon 首句泄剧透（timelineNodeHtml 折叠串已改固定提示）');

// 未掌握小绿瓶但已看破师父杀机（awake）或明牌备战：不得泄露绿液规律/存液/纯滴参数
{
  const S = StRef.createWorld('hanli', { seed: 4021 });
  S.world.bottle.bottleStage = 'forgotten'; // 完全未探明
  S.world.bottle.drops = 2;
  S.flags = S.flags || {}; S.flags.guideMode = 'canon'; // 非明牌模式
  S.people[S.playerUid].moDoubt = 80; S.world.moDoubt = 80; // 撞破师父杀机 tier=awake -> 走 hanLiGuide 但未掌握小绿瓶
  const g = Guide.computeGuide(S);
  const plain = JSON.stringify({ key: g.key, title: g.title, lore: g.lore, tip: g.tip, warn: g.warn, steps: g.steps, buttons: g.buttons });
  ok(g.hanTier === 'awake' && !plain.includes('掌天瓶') && plain.includes('小绿瓶'), '未掌握小绿瓶但已看破杀机(awake)时：卷首指引只称「小绿瓶」且绝不出现真名（key=' + g.key + '）');
  ok(!plain.includes('存液') && !plain.includes('每 7 天凝') && !plain.includes('纯滴绿液(+100年)') && !plain.includes('加快草木生长'),
    '非明牌未掌握时指引不泄露存液、7日凝液、纯滴参数及绿液催药效果（warn=' + JSON.stringify(g.warn) + '）');

  S.world.bottle.bottleStage = 'mastered';
  const g2 = Guide.computeGuide(S);
  const plain2 = JSON.stringify({ lore: g2.lore, tip: g2.tip, warn: g2.warn, steps: g2.steps });
  ok(!plain2.includes('掌天瓶') && (plain2.includes('小绿瓶') && (plain2.includes('存液') || plain2.includes('绿液'))),
    '亲手掌握小绿瓶后指引正常给出小绿瓶绿液催药与存液提示（仍只称小绿瓶）');

  // 未解锁风华录时不含掌天瓶
  const S0 = StRef.createWorld('hanli', { seed: 4022 });
  ok(!Lore.loreHtml(S0).includes('掌天瓶') && !Lore.loreHtml(S0).includes('虫丸'), '零解锁态风华录页面不含「掌天瓶」真名');
}

// 护盾方案 A：盾够厚可全额挡成 0 伤害；吸收量精确统计
{
  const S = StRef.createWorld('hanli', { seed: 9001 });
  const p = S.people[S.playerUid];
  const foe = JSON.parse(JSON.stringify(p));
  p.layer = 3; foe.layer = 1; // 拉低对手或提高盾量，直接给超大盾隔离变量
  p._guardShield = 500;
  p._jinShield = 0;
  const hp0 = p.hp;
  const r = Laws.resolveStrike(S, foe, p, 'strike');
  ok(r.dmg === 0 && p.hp === hp0 && r.absorbed > 0 && p._guardShield === 500 - r.absorbed,
    '方案 A：盾量充足时全额挡下攻击造成 0 伤害（掉血 ' + (hp0 - p.hp) + '，吸收 ' + r.absorbed + '，剩余盾 ' + p._guardShield + '）');

  p.hp = p.maxHp; p._guardShield = 24;
  const hp1 = p.hp, sh1 = p._guardShield;
  const r2 = Laws.resolveStrike(S, foe, p, 'strike');
  ok(r2.absorbed <= sh1 && Math.abs((r2.absorbed + (hp1 - p.hp)) - Math.min(sh1, r2.dmg + r2.absorbed)) <= 2 || (r2.absorbed > 0 && (r2.absorbed + (hp1 - p.hp) >= sh1)),
    '部分吸收时吸收量与扣血量各自精确入账（吸收 ' + r2.absorbed + ' + 掉血 ' + (hp1 - p.hp) + '，剩余盾 ' + p._guardShield + '）');
}

// ==================== B. Edge 实机 UI/UX 验收 ====================
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9418;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
class CDP {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl); this.id = 0; this.pending = new Map(); this.exceptions = []; this.consoleErrors = [];
    this.ready = new Promise((res, rej) => { this.ws.addEventListener('open', res); this.ws.addEventListener('error', rej); });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString('utf8'));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id); this.pending.delete(msg.id);
        msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
      } else if (msg.method === 'Runtime.exceptionThrown') this.exceptions.push(msg.params.exceptionDetails.text);
      else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') this.consoleErrors.push(msg.params.args.map(a => a.value || '').join(' ').slice(0, 200));
    });
  }
  send(method, params = {}) {
    const id = ++this.id; this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      setTimeout(() => { if (this.pending.has(id)) { this.pending.delete(id); reject(new Error('timeout ' + method)); } }, 25000);
    });
  }
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error('页面执行异常: ' + (r.exceptionDetails.exception ? r.exceptionDetails.exception.description : JSON.stringify(r.exceptionDetails)));
    return r.result.value;
  }
  async shot(name) { await sleep(240); const r = await this.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(SHOTS, name), Buffer.from(r.data, 'base64')); console.log('  [PNG] ' + name); }
  close() { try { this.ws.close(); } catch (_) {} }
}
let bPass = 0;
function bOk(cond, msg) { if (!cond) throw new Error('实机断言失败: ' + msg); bPass++; console.log('  [PASS] ' + msg); }

async function runBrowserTests() {
  console.log('--- B. Edge 桌面 1440×900 与手机 390×844 实机验收 ---');
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), '_tmp_r2_'));
  const fileUrl = 'file:///' + HTML.replace(/\\/g, '/').split('/').map(encodeURIComponent).join('/').replace(/^([A-Za-z])%3A/, '$1:');
  const proc = spawn(EDGE, ['--headless=new', '--disable-gpu', '--no-sandbox', '--remote-debugging-port=' + PORT, '--user-data-dir=' + userDir, '--window-size=1440,900', 'about:blank'], { stdio: 'ignore' });
  require('./test_hygiene.cjs').registerBrowserCleanup(proc, userDir);
  let cdp = null;
  try {
    let target = null;
    for (let i = 0; i < 40; i++) { await sleep(300); try { const ts = await (await fetch('http://127.0.0.1:' + PORT + '/json')).json(); target = ts && ts.find(t => t.type === 'page'); if (target) break; } catch (_) {} }
    cdp = new CDP(target.webSocketDebuggerUrl);
    await cdp.ready; await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Page.navigate', { url: fileUrl });
    await sleep(2200);

    await cdp.eval(`window.__FRX_TEST__.startHanLi()`);
    await sleep(700);
    await cdp.eval(`document.querySelectorAll('#drawerLayer .drawer-close, #drawerLayer [data-ui="close_drawer"]').forEach(b => b.click()); document.querySelectorAll('#modalLayer [data-ui="close_modal"]').forEach(b => b.click()); Array.from(document.querySelectorAll('#modalLayer button')).filter(b => /先记在心上|我自己安排|收起|合上书|返回|×/.test(b.textContent)).forEach(b => b.click());`);
    await sleep(400);

    // P1-01 普通指引卡古铜金 + 复合危险卡朱砂 & 徽章古铜金
    const cInfo = await cdp.eval(`(() => {
      const cards = Array.from(document.querySelectorAll('.action-grid .act-card'));
      const gf = document.querySelector('.action-grid .act-card.guide-focus');
      const res = { count: cards.length, gfLeft: null, gfDanger: false, gfGate: false, badgeBg: null };
      if (gf) {
        res.gfLeft = getComputedStyle(gf).borderLeftColor;
        res.gfDanger = gf.classList.contains('danger');
        res.gfGate = gf.classList.contains('is-gate');
        const b = gf.querySelector('.guide-badge');
        if (b) res.badgeBg = getComputedStyle(b).backgroundColor;
      }
      return res;
    })()`);
    if (cInfo.gfLeft && !cInfo.gfDanger && !cInfo.gfGate) {
      bOk(cInfo.gfLeft === 'rgb(155, 123, 62)', 'P1-01 普通指引目标卡左边线为古铜金 rgb(155,123,62)（实测 ' + cInfo.gfLeft + '），不再与朱砂混色');
    } else {
      bOk(cInfo.gfLeft === 'rgb(166, 58, 43)', 'P1-01 危险/剧情关口指引卡保留朱砂警示左边线（实测 ' + cInfo.gfLeft + '）');
    }
    if (cInfo.badgeBg) bOk(cInfo.badgeBg === 'rgb(239, 227, 194)', 'P1-01 「指引这步」徽章独立古铜金浅底（实测 ' + cInfo.badgeBg + '）');

    // P1-02 卡片 title 与展开态
    const subInfo = await cdp.eval(`(() => {
      const cards = Array.from(document.querySelectorAll('.action-grid .act-card'));
      const subs = cards.map(c => c.querySelector('.ac-sub'));
      const allTitle = subs.every(s => s && s.getAttribute('title') && s.getAttribute('title').length > 0);
      const riskCards = cards.filter(c => c.classList.contains('danger') || c.classList.contains('special') || c.classList.contains('is-gate'));
      const riskNoClamp = riskCards.every(c => { const s = c.querySelector('.ac-sub'); return getComputedStyle(s).webkitLineClamp === 'none' || getComputedStyle(s).webkitLineClamp === 'initial'; });
      const probe = cards[0] && cards[0].cloneNode(true);
      let probeClampOk = false;
      if (probe) { probe.classList.add('danger'); probe.style.cssText = 'position:fixed;left:-9999px;top:0;'; document.body.appendChild(probe); probeClampOk = getComputedStyle(probe.querySelector('.ac-sub')).webkitLineClamp === 'none'; probe.remove(); }
      const maxBottom = Math.max.apply(null, cards.map(c => c.getBoundingClientRect().bottom));
      return { allTitle, riskCount: riskCards.length, riskNoClamp, probeClampOk, maxBottom: Math.round(maxBottom), vh: innerHeight };
    })()`);
    bOk(subInfo.allTitle, 'P1-02 全部首屏行动卡 .ac-sub 带 title 全文悬浮提示');
    bOk(subInfo.riskNoClamp && subInfo.probeClampOk, 'P1-02 凶险/特殊/剧情关口卡取消 2 行截断（实机样式探针验证 line-clamp=none，当前首屏风险卡数=' + subInfo.riskCount + '）');
    bOk(subInfo.maxBottom <= subInfo.vh - 8, '桌面首屏行动卡展开后仍完整落在首屏内（最底边 ' + subInfo.maxBottom + ' ≤ ' + (subInfo.vh - 8) + '）');

    // P2-03 / P2-04 命牌所在地同行短签与原著入口字号
    const p2Info = await cdp.eval(`(() => {
      const rt = document.querySelector('.rc-root'), lt = document.querySelector('.rc-loc-tag'), lb = document.querySelector('.rail-lore-btn');
      if (!rt || !lt) return { ok: false };
      return { ok: Math.abs(rt.getBoundingClientRect().top - lt.getBoundingClientRect().top) < 4, locText: lt.textContent, fs: lb ? parseFloat(getComputedStyle(lb).fontSize) : 0 };
    })()`);
    bOk(p2Info.ok && p2Info.locText.length > 0, 'P2-03 命牌灵根行同行内嵌所在地短签（' + p2Info.locText + '），不新增数值行');
    bOk(p2Info.fs >= 12, 'P2-04 左下原著风华入口字号提升至 ≥12px（实测 ' + p2Info.fs + 'px）');
    bOk(await cdp.eval(`document.documentElement.scrollWidth <= innerWidth + 1`), '桌面 1440px 零横向溢出');
    bOk(await cdp.eval(`Array.from(document.querySelectorAll('#modalLayer .drawer-modal, #modalLayer > div')).every(el => el.offsetParent === null)`), '桌面截图前无弹窗遮挡');
    await cdp.shot('r2_01_desktop_main.png');

    // 切手机 390×844 测热点与岁月流
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await sleep(350);
    await cdp.eval(`(() => {
      const S = window.__FRX_TEST__.raw();
      for (let i = 0; i < 24; i++) S.journal.lifeEntries.unshift({ day: S.day + i, text: '第 ' + (i + 1) + ' 条测试岁月记录：晨起吐纳，照看药畦。' });
      window.FRX.UIState.sideTab = 'stream';
      window.__FRX_TEST__.refresh();
      return true;
    })()`);
    await sleep(350);

    const hotInfo = await cdp.eval(`(() => {
      const hs = Array.from(document.querySelectorAll('.scroll-painting .hotspot')).filter(el => el.offsetParent !== null);
      const rects = hs.map(el => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, r: r.right, b: r.bottom, label: el.textContent.trim() }; });
      const overlapPairs = [];
      for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
        const ix = Math.min(rects[i].r, rects[j].r) - Math.max(rects[i].x, rects[j].x);
        const iy = Math.min(rects[i].b, rects[j].b) - Math.max(rects[i].y, rects[j].y);
        if (ix > 0.5 && iy > 0.5) overlapPairs.push(rects[i].label + '×' + rects[j].label + '(' + Math.round(ix) + 'x' + Math.round(iy) + ')');
      }
      const allClickable = hs.every(el => {
        const r = el.getBoundingClientRect();
        const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return top && (top === el || el.contains(top));
      });
      return { count: hs.length, minH: rects.length ? Math.min.apply(null, rects.map(r => r.h)) : 0, overlapPairs, allClickable, rects: rects.map(r => r.label + '@' + Math.round(r.h)) };
    })()`);
    bOk(hotInfo.count >= 3 && hotInfo.minH >= 39.5, 'P1-03 手机画卷热点实测渲染高度均 ≥40px（当前最小 ' + hotInfo.minH + 'px，热点数 ' + hotInfo.count + '）');
    bOk(hotInfo.overlapPairs.length === 0, 'P1-03 手机画卷可见热点两两矩形零重叠（冲突：' + JSON.stringify(hotInfo.overlapPairs) + '；位置：' + hotInfo.rects.join('、') + '）');
    bOk(hotInfo.allClickable, 'P1-03 手机画卷每个热点中心 elementFromPoint 均可直接命中（无遮挡立绘或上层拦截）');
    await cdp.shot('r2_02_mobile_hotspots.png');

    const lifeInfo = await cdp.eval(`(() => {
      const items = document.querySelectorAll('.life-stream .life-item').length;
      const btn = document.querySelector('.life-stream [data-ui="open_life_log"]');
      const total = window.__FRX_TEST__.raw().journal.lifeEntries.length;
      if (btn) btn.click();
      return { items, hasBtn: !!btn, total };
    })()`);
    await sleep(400);
    bOk(lifeInfo.items === 8 && lifeInfo.hasBtn, 'P1-04 手机岁月流仅渲染前 8 条（总记录 ' + lifeInfo.total + ' 条）并显示「查看全部」按钮');
    const drawerCheck = await cdp.eval(`(() => {
      const p = document.querySelector('#drawerLayer .drawer-panel');
      const body = document.getElementById('drawerBody');
      const vis = p && p.offsetParent !== null;
      const tab = window.FRX.UIState.journalTab;
      const txt = body ? body.innerText : '';
      return { vis, tab, hasRecords: txt.indexOf('第 1 条测试岁月记录') >= 0 };
    })()`);
    bOk(drawerCheck.vis && drawerCheck.tab === 'log' && drawerCheck.hasRecords, 'P1-04 真点「查看全部岁月记录」直达此生手记（journalTab=log）并展示完整记录（非风声页）');
    await cdp.shot('r2_03_mobile_life_log_drawer.png');
    await cdp.eval(`document.querySelectorAll('#drawerLayer .drawer-close, #drawerLayer [data-ui="close_drawer"]').forEach(b => b.click()); document.querySelectorAll('#modalLayer [data-ui="close_modal"]').forEach(b => b.click());`);
    await sleep(300);
    bOk(await cdp.eval(`document.documentElement.scrollWidth <= innerWidth + 1`), '手机 390px 零横向溢出');
    bOk(cdp.exceptions.length === 0 && cdp.consoleErrors.length === 0, '全程零未捕获 JS 异常、零 console.error（' + JSON.stringify(cdp.exceptions) + '）');
  } finally {
    if (cdp) cdp.close();
    try { proc.kill(); } catch (_) {}
  }
}

runBrowserTests().then(() => {
  console.log(`\n[ALL PASS] v0.7.3 第二轮精修验收全部通过：Node 逻辑断言 ${passed} 项 + 实机断言 ${bPass} 项。截图目录：${SHOTS}`);
  process.exit(0);
}).catch(err => {
  console.error('[FAIL]', err && err.stack ? err.stack : err);
  process.exit(1);
});
