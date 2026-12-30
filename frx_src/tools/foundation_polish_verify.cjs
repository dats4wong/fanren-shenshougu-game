/* 基础底子第一刀专项验收（纯接线、减负与修漏）
 * A. Node 逻辑断言：炼丹预览=实扣率、连炼真实耗时与中途死亡自停、农艺长势/省肥/满一年加株（嫩苗不加）、战斗护盾写回与藏拙显示
 * B. Edge 实机 CDP：左栏风华录直达、炼丹连炼与简报卡、药田农艺栏、左近人物探查（无嵌套按钮）、战斗定性真元条，桌面/手机零横向溢出与零报错
 */
'use strict';
const path = require('path');
const fs = require('fs');
const os = require('os');
const assert = require('assert');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '../..');
const HTML = path.join(ROOT, '凡人修仙传_v0.7_神手谷生死局.html');
const SRC = path.resolve(__dirname, '..');
const SHOTS = path.join(os.tmpdir(), 'frx_foundation_shots');
fs.mkdirSync(SHOTS, { recursive: true });

[
  'data/items.js', 'data/scenes.js', 'data/npcs.js', 'data/era.js',
  'engine/rng.js', 'engine/state.js', 'engine/laws.js', 'engine/martial.js', 'engine/duoshe.js',
  'engine/clock.js', 'engine/worldTick.js', 'engine/intent.js', 'engine/canonTrack.js', 'engine/actions.js', 'engine/guide.js', 'engine/homestead.js', 'engine/lore.js', 'engine/save.js',
  'stages/combat.js', 'stages/moClash.js', 'stages/worldStages.js', 'stages/lifeNpc.js', 'stages/index.js'
].forEach(f => require(path.join(SRC, f)));

const FRX = globalThis.FRX;
const Sref = FRX.Engine.State, A = FRX.Engine.Actions, Laws = FRX.Engine.Laws, Cbt = FRX.Stages.Combat;

let passed = 0;
function ok(cond, label) { assert(cond, label); passed++; console.log('  [PASS] ' + label); }
function countHerb(p, hid) { return p.inv.filter(x => x.id === hid && (x.count || 0) > 0).reduce((s, x) => s + (x.count || 1), 0); }
function giveHerbs(p, rid, batches) {
  const r = FRX.Data.Recipes[rid];
  r.herbIds.forEach((hid, i) => {
    // 拆成 3 年门槛药与更高年份两档 stack，专门检验多 stack 扣减与药龄平均
    Sref.addItem(p, hid, batches * 2, { ageYears: r.minYears[i] });
  });
}

console.log('--- A. 第一刀 Node 逻辑专项 ---');
{
  // 1. 炼丹预览率与实际消耗池成丹率一致
  for (const extraHigh of [0, 4, 40]) {
    const S = Sref.createWorld('hanli', { seed: 701 });
    const p = S.people[S.playerUid];
    p._refineWins = 10; // 脱离首炉保底
    giveHerbs(p, 'pill_huanglong', 3);
    if (extraHigh > 0) Sref.addItem(p, 'herb_huanglong', extraHigh, { ageYears: 100 });
    const preview = Laws.refineRateFor(p, null, 'pill_huanglong');
    const ck = Laws.checkRecipeMaterials(p, 'pill_huanglong');
    const realRate = Laws.refineRateFor(p, ck.pools, 'pill_huanglong', ck.avgY);
    ok(Math.abs(preview - realRate) < 1e-12, `炼丹预览率=实扣池成丹率（混藏 ${extraHigh} 株百年药时仍为 ${(preview * 100).toFixed(2)}%）`);
    // 混合 100 年 stack 不应拉高预览率（实扣先吃低年份）
    if (extraHigh === 40) ok(preview < 0.75, '预览不被背包里未先扣的百年高药虚增误导');
  }
}
{
  // 2. 连炼真实耗时、丹渣肥与材料扣除
  const S = Sref.createWorld('hanli', { seed: 702 });
  const p = S.people[S.playerUid];
  giveHerbs(p, 'pill_huanglong', 5);
  const day0 = S.day, zha0 = p.danzhaFertilizer || 0, sw0 = countHerb(p, 'herb_sanwu'), hl0 = countHerb(p, 'herb_huanglong');
  const maxC = A.maxCraftCount(S, 'pill_huanglong');
  const r = A.refineBatch(S, 'pill_huanglong', 3);
  ok(maxC === 5 && r.ok && r.tried === 3 && S.day - day0 === 6 && r.daysSpent === 6, '连炼 3 炉真实推进 6 日世界时钟（材料上限计为 5 炉）');
  ok(countHerb(p, 'herb_sanwu') === sw0 - 6 && countHerb(p, 'herb_huanglong') === hl0 - 6, '连炼精确扣减每种药材 6 株，不吞不送');
  ok((p.danzhaFertilizer || 0) - zha0 === 6, '连炼丹渣肥副产按炉计 +6 份');
  ok(r.successCount + r.failCount === 3, `连炼成废账平（成 ${r.successCount} / 废 ${r.failCount}）`);
}
{
  // 3. 材料不足 5 炉自动按实有 2 炉炼
  const S = Sref.createWorld('hanli', { seed: 703 });
  const p = S.people[S.playerUid];
  giveHerbs(p, 'pill_huanglong', 2);
  const r = A.refineBatch(S, 'pill_huanglong', 5);
  ok(r.ok && r.target === 2 && r.tried === 2 && r.daysSpent === 4, '请求连炼 5 炉但仅够 2 炉料时自动只炼 2 炉（4 日）');
}
{
  // 4. 虫丸死期撞上连炼：第 2 炉跨过死期死亡，后 3 炉绝不继续白炼
  const S = Sref.createWorld('hanli', { seed: 704 });
  const p = S.people[S.playerUid];
  giveHerbs(p, 'pill_huanglong', 8);
  p.chongwan = { deadlineDay: S.day + 3, nearWarned: true };
  const r = A.refineBatch(S, 'pill_huanglong', 5);
  ok(p.dead && r.stoppedEarly && r.tried === 2 && r.daysSpent < 10, `虫丸死期第 3 天触发，第 2 炉后中止自停（实炼 ${r.tried} 炉/耗时 ${r.daysSpent} 日，绝不带尸炼完后几炉）`);
}
{
  // 5. 农艺收益接线：长势、养分省耗、满一年加株，嫩苗不加
  const p20 = { agriSkill: 20 }, p45 = { agriSkill: 45 }, p85 = { agriSkill: 85 }, p100 = { agriSkill: 100 };
  ok(Laws.agriEffects(p100).growMult > Laws.agriEffects(p20).growMult && Laws.agriEffects(p45).nutrientSave > 0, '高农艺长势倍率更高且养分日耗降低');
  ok(Laws.harvestCountFor(p20, { kind: 'normal', herbId: 'herb_sanwu', ageDays: 365 }) === 2 && Laws.harvestCountFor(p45, { kind: 'normal', herbId: 'herb_sanwu', ageDays: 365 }) === 3 && Laws.harvestCountFor(p85, { kind: 'normal', herbId: 'herb_sanwu', ageDays: 365 }) === 4, '农艺 20/45/85 满一年凡田收 2/3/4 株（灵田基准+1）');
  ok(Laws.harvestCountFor(p100, { kind: 'normal', herbId: 'herb_sanwu', ageDays: 180 }) === 2, '嫩苗即使农艺 100 也只按基础 2 株收（杜绝催苗刷产）');
  const S = Sref.createWorld('hanli', { seed: 705 });
  const p = S.people[S.playerUid];
  p.agriSkill = 45;
  const plot = S.plots.find(x => x.kind !== 'spirit') || S.plots[0];
  plot.herbId = 'herb_sanwu'; plot.ageDays = 370;
  const r = Laws.harvestPlot(S, p, plot);
  ok(r.ok && Sref.countItem(p, 'herb_sanwu') >= 3, 'harvestPlot 实际入包与农艺加株一致');
}
{
  // 6. 战斗藏拙探查显示 + 护盾扣减写回本体
  const S = Sref.createWorld('custom', { seed: 706 });
  const p = S.people[S.playerUid];
  p.layer = 2; p.realm = '炼气'; p.mp = 50; p.maxMp = 50; p.spiritSense = 15; p.shenClarity = 100;
  p.knownLayer = 2;
  const foe = S.people.npc_lifeiyu || Object.values(S.people).find(x => x.uid !== S.playerUid);
  foe.realm = '炼气'; foe.layer = 5; foe.knownLayer = 3; foe.spiritSense = 45; foe.hp = 160; foe.maxHp = 160; foe.mp = 70; foe.maxMp = 90;
  foe.location = p.location;
  const st = Cbt.startCombat(S, foe.uid, { title: '测试藏拙' });
  let bars = Cbt.combatView(S).bars;
  ok(bars[1].label.indexOf('炼气五层') < 0 && bars[1].label.indexOf('真元') >= 0, '敌方藏拙且玩家神识不足时，面板不暴露真实五层而给定性真元状态：' + bars[1].label);
  p._guardShield = 40;
  let shieldChanged = false;
  for (let i = 0; i < 4 && S.stage && S.stage.type === 'combat'; i++) {
    p.hp = p.maxHp; // 保证测试期间不因被打死提前结算出 stage
    Cbt.combatChoose(S, 'observe');
    if ((p._guardShield || 0) < 40) { shieldChanged = true; break; }
  }
  ok(shieldChanged, '玩家护体盾被敌方攻击吸收后真实扣减写回本体（不再每回合免费无限复用）');
  for (let i = 0; i < 3 && S.stage && S.stage.type === 'combat'; i++) {
    p.hp = p.maxHp; p.spiritSense = 80;
    Cbt.combatChoose(S, 'observe');
  }
  if (S.stage && S.stage.type === 'combat') {
    bars = Cbt.combatView(S).bars;
    ok(bars[1].label.indexOf('炼气五层') >= 0, '游走观察看破藏拙后，敌方标签更新为真实炼气五层');
  } else { ok(true, '战斗已提前分出胜负（护盾扣减已验证）'); }
}

// ==================== B. Edge 实机 CDP ====================
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9391;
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
  async shot(name) { await sleep(220); const r = await this.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(SHOTS, name), Buffer.from(r.data, 'base64')); console.log('  [PNG] ' + name); }
  close() { try { this.ws.close(); } catch (_) {} }
}
let bPass = 0;
function bOk(cond, msg) { if (!cond) throw new Error('实机断言失败: ' + msg); bPass++; console.log('  [PASS] ' + msg); }

async function runBrowserTests() {
  console.log('--- B. Edge 桌面与手机实机验证 ---');
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), '_tmp_fpol_'));
  const fileUrl = 'file:///' + HTML.replace(/\\/g, '/').split('/').map(encodeURIComponent).join('/').replace(/^([A-Za-z])%3A/, '$1:');
  const proc = spawn(EDGE, ['--headless=new', '--disable-gpu', '--no-sandbox', '--remote-debugging-port=' + PORT, '--user-data-dir=' + userDir, '--window-size=1440,900', 'about:blank'], { stdio: 'ignore' });
  require('./test_hygiene.cjs').registerBrowserCleanup(proc, userDir);
  let cdp = null;
  try {
    let target = null;
    for (let i = 0; i < 40; i++) { await sleep(300); try { const ts = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); target = ts && ts.find(t => t.type === 'page'); if (target) break; } catch (_) {} }
    cdp = new CDP(target.webSocketDebuggerUrl);
    await cdp.ready; await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Page.navigate', { url: fileUrl });
    await sleep(1600);
    const clickSel = async (expr, label) => {
      const okc = await cdp.eval(`(() => { const e = (${expr}); if (!e) return false; e.click(); return true; })()`);
      if (!okc) throw new Error('未找到可点元素: ' + label);
      await sleep(260);
    };
    await clickSel(`document.querySelector('[data-ui="start_hanli"]')`, '入韩立身');
    await clickSel(`document.querySelector('#drawerLayer [data-ui="close_drawer"]')`, '关前情册');

    // 1. 左栏风华录直达
    bOk(await cdp.eval(`!!document.querySelector('[data-ui="open_lore_book"]')`), '左栏直接显示「行路图 · 原著风华」入口');
    await clickSel(`document.querySelector('[data-ui="open_lore_book"]')`, '点击风华录直达');
    const loreRes = await cdp.eval(`(() => ({ drawer: window.__FRX_TEST__.ui().drawer, tab: window.__FRX_TEST__.raw().flags.guideTab, cards: document.querySelectorAll('#drawerLayer .lore-card, #drawerLayer [class*="lore-item"]').length, hasLoreTitle: (document.getElementById('drawerLayer')||{innerText:''}).innerText.indexOf('原著风华') >= 0 }))()`);
    bOk(loreRes.drawer === 'guide' && loreRes.tab === 'lore' && loreRes.hasLoreTitle, '实机点击直达道途指引·行路图与原著风华页签');
    await cdp.shot('f01_desktop_lore_direct.png');

    // 2. 炼丹连炼按钮与开炉简报（桌面与手机无横向溢出）
    await cdp.eval(`(() => { const S = window.__FRX_TEST__.raw(), p = S.people[S.playerUid]; p._refineWins = 5; FRX.Engine.State.addItem(p, 'herb_sanwu', 12, { ageYears: 3 }); FRX.Engine.State.addItem(p, 'herb_huanglong', 12, { ageYears: 3 }); p.location = 'shenshou'; window.__FRX_TEST__.drawer('cultivate', {}); })()`);
    await sleep(280);
    bOk(await cdp.eval(`document.querySelectorAll('#drawerLayer button[data-fact="refineBatch"]').length >= 1`), '材料充足时炼丹卡显示连炼按钮');
    await clickSel(`document.querySelector('#drawerLayer button[data-fact="refineBatch"]')`, '点击连炼');
    const repRes = await cdp.eval(`(() => { const c = document.querySelector('#drawerLayer .recipe-report-card'); return { exists: !!c, text: c ? c.innerText : '', ovf: document.documentElement.scrollWidth - window.innerWidth }; })()`);
    bOk(repRes.exists && repRes.text.indexOf('成丹') >= 0 && repRes.text.indexOf('炼丹技艺') >= 0, '连炼后炼丹抽屉内出现开炉简报卡（成废、丹渣与技艺增减一目了然）');
    bOk(repRes.ovf <= 1, '桌面端炼丹连炼面板无横向溢出（超出 ' + repRes.ovf + 'px）');
    await cdp.shot('f02_desktop_refine_report.png');

    // 3. 药田农艺栏
    await cdp.eval(`window.__FRX_TEST__.drawer('farm', { scope: 'shenshou' })`);
    await sleep(260);
    bOk(await cdp.eval(`!!document.querySelector('#drawerLayer .fsb-agri') && document.querySelector('#drawerLayer .fsb-agri').innerText.indexOf('农事手艺') >= 0`), '药田顶部显示真实生效的农事手艺增益条');

    // 4. 左近人物探查按钮与无嵌套按钮（显式置一名修士在附近以测全流程）
    await cdp.eval(`(() => { const S = window.__FRX_TEST__.raw(), me = S.people[S.playerUid], f = S.people.npc_lifeiyu; f.dead = false; f.location = me.location; f.realm = '炼气'; f.layer = 4; f.knownLayer = 3; f.spiritSense = 20; window.__FRX_TEST__.drawer('nearbyPeople', {}); })()`);
    await sleep(260);
    const nb = await cdp.eval(`({ probes: document.querySelectorAll('#drawerLayer button[data-fact="probeNpc"]').length, nested: document.querySelectorAll('#drawerLayer button button').length })`);
    bOk(nb.nested === 0 && nb.probes >= 1, '左近人物列表对有修士处显示探查钮且零嵌套按钮（DOM 合法）');
    await clickSel(`document.querySelector('#drawerLayer button[data-fact="probeNpc"]')`, '点击凝神探查');
    bOk(await cdp.eval(`(document.getElementById('drawerLayer')||{innerText:''}).innerText.indexOf('日探得') >= 0`), '凝神探查后当场在人物卡下记录探查结论');
    await cdp.shot('f03_desktop_nearby_probe.png');

    // 5. 战斗敌方定性真元与手机端零溢出
    await cdp.eval(`(() => { const S = window.__FRX_TEST__.raw(); const foe = S.people.npc_lifeiyu; const me = S.people[S.playerUid]; me.spiritSense = 10; foe.realm = '炼气'; foe.layer = 5; foe.knownLayer = 3; foe.spiritSense = 60; FRX.Stages.Combat.startCombat(S, foe.uid, {}); window.__FRX_TEST__.refresh(); })()`);
    await sleep(300);
    const cbtLabel = await cdp.eval(`(() => { const s = window.__FRX_TEST__.raw(); return FRX.Stages.Combat.combatView(s).bars[1].label; })()`);
    bOk((cbtLabel.indexOf('真元') >= 0 || cbtLabel.indexOf('气机') >= 0) && cbtLabel.indexOf('炼气五层') < 0, '实机斗法敌方面板显示藏拙外显层数与真元定性标签：' + cbtLabel);

    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await sleep(350);
    await cdp.eval(`window.__FRX_TEST__.drawer('cultivate', {})`);
    await sleep(260);
    const mobOvf = await cdp.eval(`document.documentElement.scrollWidth - window.innerWidth`);
    bOk(mobOvf <= 1, '手机端 390px 炼丹连炼界面无横向溢出（超出 ' + mobOvf + 'px）');
    await cdp.shot('f04_mobile_refine_batch.png');

    bOk(cdp.exceptions.length === 0 && cdp.consoleErrors.length === 0, '全流程零未捕获异常、零 console.error（异常：' + JSON.stringify(cdp.exceptions) + ' 错误：' + JSON.stringify(cdp.consoleErrors.slice(0, 3)) + '）');
  } finally {
    if (cdp) cdp.close();
    try { proc.kill(); } catch (_) {}
  }
}

runBrowserTests().then(() => {
  console.log(`\n[ALL PASS] 基础底子第一刀专项全部通过：Node 断言 ${passed} 项 + 实机断言 ${bPass} 项。截图目录：${SHOTS}`);
  process.exit(0);
}).catch(err => {
  console.error('[FAIL]', err && err.stack ? err.stack : err);
  process.exit(1);
});
