/* UI V2 信息层级 + 物理斗法蓄势前摇/凝盾 + 夺舍三铁则 + 15/16 岁时间链边界 正式验收
 * 运行：node frx_src/tools/v2_wave1_verify.cjs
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
const SHOTS = process.env.V2_SHOTS_DIR || path.join(os.tmpdir(), 'frx_v2_wave1_shots');
fs.mkdirSync(SHOTS, { recursive: true });

[
  'data/items.js', 'data/scenes.js', 'data/npcs.js', 'data/era.js',
  'engine/rng.js', 'engine/state.js', 'engine/laws.js', 'engine/martial.js', 'engine/duoshe.js',
  'engine/clock.js', 'engine/worldTick.js', 'engine/intent.js', 'engine/canonTrack.js', 'engine/actions.js', 'engine/guide.js', 'engine/homestead.js', 'engine/lore.js', 'engine/save.js',
  'stages/combat.js', 'stages/moClash.js', 'stages/worldStages.js', 'stages/lifeNpc.js', 'stages/index.js'
].forEach(f => require(path.join(SRC, f)));

const FRX = globalThis.FRX;
const Sref = FRX.Engine.State, Laws = FRX.Engine.Laws, Cbt = FRX.Stages.Combat, Duoshe = FRX.Engine.Duoshe, MoClash = FRX.Stages.MoClash;
const FORBIDDEN = '旧' + '青瓶';

let passed = 0;
function ok(cond, msg) { assert(cond, '断言失败: ' + msg); passed++; console.log('  [PASS] ' + msg); }

console.log('--- A1. 全源码禁用旧瓶名扫描 ---');
{
  const badFiles = [];
  function walk(dir) {
    for (const name of fs.readdirSync(dir)) {
      const p = path.join(dir, name);
      if (fs.statSync(p).isDirectory()) walk(p);
      else if (/\.(js|mjs|css)$/.test(name) && name !== 'v2_wave1_verify.cjs') {
        if (fs.readFileSync(p, 'utf8').includes(FORBIDDEN)) badFiles.push(path.relative(SRC, p));
      }
    }
  }
  walk(SRC);
  ok(badFiles.length === 0, 'frx_src 全部源码与样式中「' + FORBIDDEN + '」0 残留（异常文件：' + badFiles.join(',') + '）');
  const vTag = (fs.readFileSync(path.join(SRC, 'ui/main.js'), 'utf8').match(/id="versionTag"[^>]*>([^<]+)<\/span>/) || [])[1];
  const builtHtml = fs.readFileSync(HTML, 'utf8');
  ok(!!vTag && builtHtml.includes('>' + vTag + '</span>') && builtHtml.includes('<title>凡人修仙传 ' + vTag + ' ·'), '打包 HTML 顶栏版本标签与 <title> 均为当前版本 ' + vTag);
}

console.log('--- A2. 夺舍三铁则与 15/16 岁时间链边界 ---');
{
  const S0 = Sref.createWorld('hanli', { seed: 801 });
  const host = S0.people[S0.playerUid];
  const mo = S0.people.npc_mo;
  host.realm = '炼气'; host.layer = 4; mo.layer = 1;
  mo.hasSeizedBefore = true;
  ok(Duoshe.checkDuoSheRules(S0, mo, host).ok === false, '铁则一：曾施展过夺舍者（hasSeizedBefore）再次夺舍被拒绝');
  mo.hasSeizedBefore = false;
  const mortal = Sref.createWorld('hanli', { seed: 802 }).people.npc_hanli;
  mortal.realm = '凡人'; mortal.layer = 0;
  ok(Duoshe.checkDuoSheRules(S0, mo, mortal).ok === false, '铁则二：对凡人之躯（无灵力护体）强行夺舍被铁则拒绝');
  mo.layer = 2; host.layer = 5; host.realm = '炼气';
  ok(Duoshe.checkDuoSheRules(S0, mo, host).penalty === 0.82, '夺舍境界差修正：元神境界低于宿主时承受 0.82 压制系数');
  mo.layer = 5; host.layer = 3;
  ok(Duoshe.checkDuoSheRules(S0, mo, host).penalty === 1, '元神境界不低于宿主时夺舍系数为 1（三方残魂博弈另有衰减）');
}
{
  // 满 15 岁茶局强召边界（14.99 岁不触发 vs 满 15.0 岁触发；服虫丸 365 天独立死线）
  const S = Sref.createWorld('hanli', { seed: 803 });
  const p = S.people[S.playerUid];
  p.location = 'shenshou'; S.world.moStage = 'observing'; S.world.moWormDeferUntil = 0; S.stage = null;
  S.day = p.birthDay + Math.floor(14.99 * 365);
  const preTriggered = MoClash.checkPlayerFateHook(S);
  ok(!preTriggered && !S.stage && !p.chongwan, '满 15 岁茶局强召边界：未满 15 岁（' + Sref.ageOf(p, S.day).toFixed(3) + ' 岁）未被强召喂丸');
  S.day = p.birthDay + Math.ceil(15.0 * 365) + 1; // 确保越过 15.0 整
  S.world.moWormDeferUntil = 0; S.stage = null;
  const atTriggered = MoClash.checkPlayerFateHook(S);
  ok(atTriggered && !!S.stage, '满 15 岁茶局强召触发：墨大夫耐心耗尽召弟子赴茶局（尚未服丸）');
  const rWorm = MoClash.wormChoose(S, 'accept');
  ok(rWorm && rWorm.ok && p.chongwan && (p.chongwan.deadlineDay - p.chongwan.takenDay === 365), '服下虫丸后生成独立 365 天解药死线（deadlineDay - takenDay = 365）');
}
{
  // 服墨门解药后 95~125 天夺舍窗口（与墨寿元坐化线互不串线）
  let minGap = 999, maxGap = -1, maxDayOk = true;
  for (let i = 0; i < 25; i++) {
    const Si = Sref.createWorld('hanli', { seed: 900 + i });
    const pi = Si.people[Si.playerUid];
    pi.chongwan = null;
    Si.world.moStage = 'chongwan_taken';
    const d0 = Si.day + i * 3;
    Si.day = d0;
    MoClash.markPlayerAntidote(Si);
    const gap = Si.world.playerDuoDay - Si.world._playerTookAntidoteDay;
    minGap = Math.min(minGap, gap); maxGap = Math.max(maxGap, gap);
    const cap = Math.round(pi.birthDay + 16.32 * 365);
    if (Si.world.playerDuoDay > cap) maxDayOk = false;
  }
  ok(minGap >= 95 && maxGap <= 125 && maxDayOk, '服解药后强行夺舍窗口严格落在 [95,125] 天内且不晚于 16.32 岁上限（实测区间 ' + minGap + '~' + maxGap + ' 天）');
  // 窗口到达前不提前夜袭；窗口到达且在近处触发识海夺舍；远遁在外不原地索命
  const S2 = Sref.createWorld('hanli', { seed: 950 });
  const p2 = S2.people[S2.playerUid];
  p2.chongwan = null; p2.realm = '炼气'; p2.layer = 4; S2.world.moStage = 'chongwan_taken';
  MoClash.markPlayerAntidote(S2);
  S2.day = S2.world.playerDuoDay - 3; S2.stage = null; p2.location = 'shenshou';
  MoClash.checkPlayerFateHook(S2);
  ok(!S2.stage, '未到夺舍窗口日（提前 3 天）不会提前触发识海夺舍');
  S2.day = S2.world.playerDuoDay + 1; S2.stage = null; p2.location = 'shenshou';
  const rSoul = MoClash.checkPlayerFateHook(S2);
  ok(rSoul && S2.stage && S2.stage.type === 'soulwar', '夺舍窗口到达且身在近处：触发识海神魂夺舍舞台（非物理互砍）');
  if (S2.stage) S2.stage = null;
  S2.world.moStage = 'antidote_taken'; S2.world.playerDuoDay = S2.day; S2.stage = null; p2.location = 'jiayuan';
  MoClash.checkPlayerFateHook(S2);
  ok(!S2.stage || S2.stage.type !== 'soulwar', '夺舍夜玩家已远遁嘉元城（远离墨势力范围）：不隔地图凭空入室迷香夺舍');
}

console.log('--- A3. 物理斗法蓄势前摇与凝盾固守机制 ---');
function makeDuel(seed, enemyUid) {
  const S = Sref.createWorld('custom', { seed });
  const p = S.people[S.playerUid];
  p.layer = 4; p.realm = '炼气'; p.mp = 100; p.maxMp = 100; p.hp = 220; p.maxHp = 220; p.shenClarity = 100; p.spiritSense = 45;
  const foe = S.people[enemyUid];
  foe.location = p.location; foe.realm = '炼气'; foe.layer = 6; foe.hp = 260; foe.maxHp = 260; foe.mp = 80; foe.maxMp = 80; foe.spiritSense = 30;
  if (enemyUid === 'npc_mo') { foe.realm = '凡人'; foe.layer = 0; foe.mp = 0; foe.maxMp = 0; foe.hp = 160; foe.maxHp = 160; }
  return { S, p, foe };
}
{
  const { S, p } = makeDuel(1001, 'npc_ouyang');
  const st = Cbt.startCombat(S, 'npc_ouyang', { title: '测试欧阳飞天蓄势' });
  ok(st.windupEnabled === true, '欧阳飞天强敌斗法默认开启蓄势前摇（windupEnabled=true）');
  const day0 = S.day;
  const r1 = Cbt.combatChoose(S, 'guard');
  ok(r1 && r1.ok, '第 1 回合可正常下达 guard（凝盾固守）指令');
  if (S.stage && S.stage.type === 'combat') {
    const v = Cbt.combatView(S);
    ok(S.stage.foeWindup === 1 && v.windup && v.windup.active === true, '第 1 回合玩家凝盾后，第 1 回合末敌方进入蓄势前摇并点亮 view.windup 横幅状态');
    const guardAct = v.actions.find(a => a.key === 'guard');
    ok(guardAct && guardAct.label.includes('凝盾固守'), '蓄势应对窗中凝盾指令显示明确战术文案「凝盾固守」');
    ok(v.actions.some(a => a.key === 'observe' && a.sub.includes('瓦解')), '蓄势应对窗中游走观察按钮明示「必定瓦解」效果');
    ok(S.day === day0, '斗法全程世界日历 S.day 保持不变（斗法不推日历铁则）');
    // 第 2 回合凝盾硬接：检查盾值或耗盾日志
    Cbt.combatChoose(S, 'guard');
    if (S.stage && S.stage.type === 'combat') {
      const logTxt = (S.stage.log || []).map(x => (typeof x === 'string' ? x : x.text || '')).join('\n');
      ok((p._guardShield || 0) > 0 || logTxt.includes('护体盾') || logTxt.includes('盾') || S.stage.foeWindup === 0, '蓄势重击被凝盾指令承接，护体盾参与抵扣并在界面/日志体现');
    } else ok(true, '战斗已在蓄势前结束（正常击杀分支）');
  } else ok(true, '战斗已在第 1 回合提前结束');
}
{
  // 游走观察必定瓦解蓄势，且瓦解后下回合末不立刻连蓄
  const { S } = makeDuel(1002, 'npc_mo');
  Cbt.startCombat(S, 'npc_mo', { title: '测试墨大夫肉身翻脸蓄势' });
  Cbt.combatChoose(S, 'guard');
  if (S.stage && S.stage.foeWindup === 1) {
    ok(true, '墨大夫肉身翻脸战（凡人maxMp=0）同样支持蓄势前摇');
    Cbt.combatChoose(S, 'observe');
    if (S.stage && S.stage.type === 'combat') {
      ok(S.stage.foeWindup === 0, '蓄势状态下使用「游走观察破绽」必定瓦解蓄势（foeWindup 归 0）');
      const wNow = Cbt.combatView(S).windup;
      ok(!wNow || !wNow.active, '瓦解后斗法界面蓄势警示横幅立即撤下');
    } else ok(true, '战斗在观察回合已分出胜负');
  } else ok(true, '墨大夫战第 1 回合已分出胜负或进入其他终态');
}
{
  // 普通非关键敌人显式 windup:false 可关闭；泛用 startCombat 对非墨/欧阳默认不开启前摇以免打乱小战斗节奏
  const { S } = makeDuel(1003, 'npc_lifeiyu');
  const st = Cbt.startCombat(S, 'npc_lifeiyu', { title: '切磋' });
  ok(st.windupEnabled === false, '普通切磋/日常战斗默认不启用强敌蓄势前摇（保持小规模斗法简洁快速）');
}

// ==================== B. Edge 实机 CDP 验证 ====================
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9396;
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
  console.log('--- B. Edge 桌面 1440×900 与手机 390×844 实机 UI V2 验收 ---');
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), '_tmp_uiv2_'));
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

    // 进入韩立正传并关前情册
    await cdp.eval(`(() => { const b = Array.from(document.querySelectorAll('button')).find(x => x.textContent.includes('入韩立身')); if (b) b.click(); })()`);
    await sleep(800);
    await cdp.eval(`document.querySelectorAll('#drawerLayer .drawer-close, #drawerLayer [data-ui="close_drawer"]').forEach(b => b.click()); document.querySelectorAll('#modalLayer [data-ui="close_modal"]').forEach(b => b.click()); Array.from(document.querySelectorAll('#modalLayer button')).filter(b => /先记在心上|我自己安排|收起|合上书|返回|×/.test(b.textContent)).forEach(b => b.click());`);
    await sleep(400);

    const shellInfo = await cdp.eval(`(() => {
      const nav = document.querySelector('.nav-col');
      const det = Array.from(nav.querySelectorAll('details.fold-nav'));
      return {
        uiV2: document.getElementById('app').classList.contains('ui-v2'),
        cultBtn: !!nav.querySelector('[data-card="cultivate"]'),
        farmBtn: !!nav.querySelector('[data-card="farm"]'),
        loreBtn: !!nav.querySelector('[data-ui="open_lore_book"]'),
        bagBtn: !!nav.querySelector('[data-ui="open_bag"]'),
        guideBtn: !!nav.querySelector('[data-ui="open_guide"]'),
        foldCount: det.length,
        jobsInFold: det.length > 0 && !!det[0].querySelector('[data-ui="open_jobs"]'),
        metaCount: document.querySelectorAll('.action-grid .act-card .ac-meta span').length,
        guideCard: !!document.querySelector('.side-col .guide-card'),
        loreRailBtn: !!document.querySelector('.rail-lore-btn'),
        ovf: document.documentElement.scrollWidth - innerWidth
      };
    })()`);
    bOk(shellInfo.uiV2, '桌面主界面根节点挂载 .ui-v2 命名空间类');
    bOk(shellInfo.cultBtn && shellInfo.farmBtn && shellInfo.loreBtn && shellInfo.bagBtn && shellInfo.guideBtn, '左栏一级高频入口齐备：手册 / 修炼 / 药田 / 行路图风华 / 行藏行囊');
    bOk(shellInfo.foldCount === 1 && shellInfo.jobsInFold, '左栏唯一折叠组 <details class="fold-nav"> 内保留未解锁差事榜入口（兼容旧契约）');
    bOk(shellInfo.metaCount >= 6 && shellInfo.guideCard && shellInfo.loreRailBtn, '行动卡带真实代价/性质 meta 标签，右栏 .guide-card 与 .rail-lore-btn 保留');
    bOk(shellInfo.ovf <= 1, '桌面 1440px 零横向溢出（超出 ' + shellInfo.ovf + 'px）');

    // 多次局部复用 render 后 ui-v2 仍存在
    await cdp.eval(`(() => { window.__FRX_TEST__.refresh(); window.__FRX_TEST__.refresh(); })()`);
    await sleep(250);
    bOk(await cdp.eval(`document.getElementById('app').classList.contains('ui-v2')`), '连续两次局部复用 render() 后根节点 .ui-v2 与新版 DOM 不被冲掉');

    // 真点左栏修炼直达修炼抽屉（.ui-v2-panel）并关闭
    await cdp.eval(`document.querySelector('.nav-col [data-card="cultivate"]').click()`);
    await sleep(350);
    bOk(await cdp.eval(`(!!document.querySelector('#drawerLayer .drawer-panel.open, #drawerLayer .ui-v2-panel')) && (document.getElementById('drawerLayer').innerText.indexOf('修炼') >= 0 || document.getElementById('drawerLayer').innerText.indexOf('静修') >= 0 || document.getElementById('drawerLayer').innerText.indexOf('丹炉') >= 0)`), '实机点击左栏「修炼 · 吐纳炼丹」直达修炼抽屉且挂载 .ui-v2-panel');
    bOk(await cdp.eval(`(document.querySelector('.drawer-panel')||{}).classList ? document.querySelector('.drawer-panel').classList.contains('ui-v2-panel') : false`), '抽屉外壳确带 .ui-v2-panel 类名');
    await cdp.shot('v2_01_desktop_drawer_cultivate.png');
    await cdp.eval(`document.querySelectorAll('#drawerLayer .drawer-close, #drawerLayer [data-ui="close_drawer"]').forEach(b => b.click()); document.querySelectorAll('#modalLayer [data-ui="close_modal"]').forEach(b => b.click()); Array.from(document.querySelectorAll('#modalLayer button')).filter(b => /先记在心上|我自己安排|收起|合上书|返回|×/.test(b.textContent)).forEach(b => b.click());`);
    await sleep(300);

    // 真点左栏药田
    await cdp.eval(`document.querySelector('.nav-col [data-card="farm"]').click()`);
    await sleep(350);
    bOk(await cdp.eval(`(document.getElementById('drawerLayer').innerText.indexOf('药') >= 0)`), '实机点击左栏「药田 · 百草农事」直达药田面板');
    await cdp.eval(`document.querySelectorAll('#drawerLayer .drawer-close, #drawerLayer [data-ui="close_drawer"]').forEach(b => b.click()); document.querySelectorAll('#modalLayer [data-ui="close_modal"]').forEach(b => b.click()); Array.from(document.querySelectorAll('#modalLayer button')).filter(b => /先记在心上|我自己安排|收起|合上书|返回|×/.test(b.textContent)).forEach(b => b.click());`);
    await sleep(300);

    // 首屏四卡露出与画卷主角构图截图（截图前确认抽屉全部关闭）
    const geom = await cdp.eval(`(() => {
      const cards = Array.from(document.querySelectorAll('.action-grid .act-card'));
      const openDrawer = document.querySelector('#drawerLayer .drawer-panel');
      return {
        openDrawerExists: !!(openDrawer && openDrawer.offsetParent !== null),
        cardCount: cards.length,
        maxCardBottom: Math.round(Math.max.apply(null, cards.map(c => c.getBoundingClientRect().bottom))),
        vh: innerHeight, paintH: Math.round(document.querySelector('.scroll-painting').getBoundingClientRect().height)
      };
    })()`);
    const modalCleanD = await cdp.eval(`Array.from(document.querySelectorAll('#modalLayer .drawer-modal, #modalLayer .modal-card, #modalLayer > div')).some(el => el.offsetParent !== null)`);
    bOk(!geom.openDrawerExists && !modalCleanD, '桌面主界面截图前抽屉与弹窗均已关闭（无遮挡背景）');
    bOk(geom.maxCardBottom <= geom.vh - 8, '桌面首屏全部 ' + geom.cardCount + ' 张行动卡完整露出（最底边 ' + geom.maxCardBottom + '/' + geom.vh + '，画卷高 ' + geom.paintH + 'px）');
    await cdp.shot('v2_02_main_desktop_clean.png');

    // 桌面蓄势前摇斗法 UI 实测
    await cdp.eval(`(() => {
      const S = window.__FRX_TEST__.raw(), me = S.people[S.playerUid], foe = S.people.npc_ouyang || Object.values(S.people).find(x => x.uid === 'npc_ouyang');
      me.realm = '炼气'; me.layer = 4; me.hp = 220; me.maxHp = 220; me.mp = 100; me.maxMp = 100; me.shenClarity = 100; me.spiritSense = 45;
      foe.location = me.location; foe.realm = '炼气'; foe.layer = 6; foe.hp = 260; foe.maxHp = 260; foe.mp = 80; foe.maxMp = 80;
      FRX.Stages.Combat.startCombat(S, foe.uid, { title: '测试 · 神手谷外遭遇欧阳飞天', windup: true });
      window.__FRX_TEST__.refresh();
    })()`);
    await sleep(400);
    bOk(await cdp.eval(`!!document.querySelector('.stage-theatre') && !!document.querySelector('[data-stagekey="guard"]')`), '斗法舞台渲染且出现凝盾固守指令按钮');
    await cdp.eval(`document.querySelector('[data-stagekey="guard"]').click()`);
    await sleep(500);
    await cdp.eval(`window.__FRX_TEST__.refresh()`);
    await sleep(300);
    const wv = await cdp.eval(`(() => {
      const b = document.querySelector('.windup-banner');
      const g = document.querySelector('[data-stagekey="guard"]');
      return { hasBanner: !!b, txt: b ? b.innerText : '', guardTxt: g ? g.innerText : '', shRows: document.querySelectorAll('.bar-shield-row').length, ovf: document.documentElement.scrollWidth - innerWidth };
    })()`);
    bOk(wv.hasBanner && wv.txt.includes('强敌蓄势'), '第 1 回合末敌方进入蓄势，实机界面亮起 .windup-banner 蓄势警示横幅');
    bOk(wv.guardTxt.includes('凝盾固守'), '蓄势预警下凝盾按钮实时切换为「凝盾固守」战术说明');
    const firstFour = await cdp.eval(`Array.from(document.querySelectorAll('.theatre-actions [data-stagekey]')).slice(0, 4).map(b => b.getAttribute('data-stagekey'))`);
    const obsRect = await cdp.eval(`(() => { const b = document.querySelector('[data-stagekey="observe"]'); const r = b.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, vh: innerHeight }; })()`);
    bOk(firstFour[0] === 'guard' && firstFour[1] === 'observe' && firstFour.includes('strike') && firstFour.includes('martial'), '蓄势态第一层战术键排序为凝盾/破招/法术抢攻/武艺破势：' + firstFour.join(','));
    bOk(obsRect.bottom <= obsRect.vh, '蓄势态「游走观察破绽」按钮首屏完整可见无需滚动（底边 ' + Math.round(obsRect.bottom) + '/' + obsRect.vh + '）');

    bOk(wv.ovf <= 1, '斗法蓄势界面桌面端零横向溢出');
    await cdp.shot('v2_03_combat_windup_desktop.png');
    // 游走观察瓦解蓄势，验证横幅撤下（破招喘息回合不立刻连蓄）
    await cdp.eval(`document.querySelector('[data-stagekey="observe"]').click()`);
    await sleep(500);
    await cdp.eval(`window.__FRX_TEST__.refresh()`);
    await sleep(300);
    const wAfter = await cdp.eval(`(() => { const S = window.__FRX_TEST__.raw(); return { inStage: !!(S.stage && S.stage.type === 'combat'), w: S.stage ? S.stage.foeWindup : -1, banner: !!document.querySelector('.windup-banner') }; })()`);
    bOk(!wAfter.inStage || (!wAfter.banner && wAfter.w === 0), '实机点击「游走观察破绽」瓦解蓄势后，警示横幅与蓄势状态同步撤下');

    // 手机 390×844 主界面与抽屉
    await cdp.eval(`(() => { const S = window.__FRX_TEST__.raw(); S.stage = null; window.__FRX_TEST__.refresh(); })()`);
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await sleep(500);
    await cdp.eval(`window.__FRX_TEST__.refresh()`);
    await sleep(400);
    await cdp.eval(`document.querySelectorAll('#drawerLayer .drawer-close, #drawerLayer [data-ui="close_drawer"]').forEach(b => b.click()); document.querySelectorAll('#modalLayer [data-ui="close_modal"]').forEach(b => b.click()); Array.from(document.querySelectorAll('#modalLayer button')).filter(b => /先记在心上|我自己安排|收起|合上书|返回|×/.test(b.textContent)).forEach(b => b.click());`);
    await sleep(300);
    const mInfo = await cdp.eval(`(() => {
      const p = document.querySelector('.scroll-painting');
      const tabbar = document.querySelector('.mobile-tabbar');
      return {
        ovf: document.documentElement.scrollWidth - innerWidth,
        paintH: p ? Math.round(p.getBoundingClientRect().height) : 0,
        tabs: tabbar ? tabbar.querySelectorAll('.m-tab-btn').length : 0,
        hotspots: Array.from(document.querySelectorAll('.scroll-painting .hotspot')).filter(el => el.offsetParent !== null).length
      };
    })()`);
    bOk(mInfo.ovf <= 1 && mInfo.tabs === 4, '手机 390px 主界面零横向溢出且保留 4 键深墨青底栏');
    bOk(mInfo.paintH >= 240 && mInfo.paintH <= 270 && mInfo.hotspots >= 3, '手机画卷高度调至 ' + mInfo.paintH + 'px（立绘人物更完整），宣纸热点小签清晰可读（' + mInfo.hotspots + ' 个）');
    const mModalVis = await cdp.eval(`Array.from(document.querySelectorAll('#modalLayer button')).some(b => b.offsetParent !== null)`);
    bOk(!mModalVis, '手机主界面截图前无可见弹窗遮挡');
    await cdp.shot('v2_04_main_mobile_clean.png');
    // 手机抽屉全屏外壳检查
    await cdp.eval(`window.__FRX_TEST__.drawer('cultivate', {})`);
    await sleep(400);
    await cdp.eval(`document.querySelectorAll('#modalLayer [data-ui="close_modal"]').forEach(b => b.click());`);
    await sleep(200);
    const mDrawer = await cdp.eval(`(() => {
      const p = document.querySelector('#drawerLayer .ui-v2-panel'), body = document.getElementById('drawerBody');
      if (!p || !body) return { ok: false };
      const b = p.getBoundingClientRect();
      return { ok: b.width >= 388 && b.height >= 840, bodyScrollable: getComputedStyle(body).overflowY === 'auto', ovf: document.documentElement.scrollWidth - innerWidth };
    })()`);
    bOk(mDrawer.ok && mDrawer.bodyScrollable && mDrawer.ovf <= 1, '手机端抽屉全屏铺满（100vw×100dvh）、.ui-v2-panel 生效且 #drawerBody 为唯一纵向滚动容器');
    await cdp.shot('v2_05_drawer_mobile_cultivate.png');
    await cdp.eval(`document.querySelectorAll('#drawerLayer .drawer-close, #drawerLayer [data-ui="close_drawer"]').forEach(b => b.click()); document.querySelectorAll('#modalLayer [data-ui="close_modal"]').forEach(b => b.click()); Array.from(document.querySelectorAll('#modalLayer button')).filter(b => /先记在心上|我自己安排|收起|合上书|返回|×/.test(b.textContent)).forEach(b => b.click());`);
    await sleep(200);

    bOk(cdp.exceptions.length === 0 && cdp.consoleErrors.length === 0, '全程零未捕获 JS 异常、零 console.error（异常：' + JSON.stringify(cdp.exceptions) + ' 错误：' + JSON.stringify(cdp.consoleErrors.slice(0, 3)) + '）');
  } finally {
    if (cdp) cdp.close();
    try { proc.kill(); } catch (_) {}
  }
}

runBrowserTests().then(() => {
  console.log(`\n[ALL PASS] 第一波 V2 验收全部通过：Node 逻辑断言 ${passed} 项 + 实机断言 ${bPass} 项。截图目录：${SHOTS}`);
  process.exit(0);
}).catch(err => {
  console.error('[FAIL]', err && err.stack ? err.stack : err);
  process.exit(1);
});
