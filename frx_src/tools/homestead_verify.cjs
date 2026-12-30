'use strict';
/* 药园基业代管、常来主顾信任与家书旧物专项验收（正式可复跑）
 * 运行：node frx_src/tools/homestead_verify.cjs（需先执行 node frx_src/tools/build.mjs 产出最新 HTML）
 * A. Node 纯逻辑：未升级零回归对比、基业五档数值、杂役/木傀代管与停工、闭关总结、主顾信任与专单、家书旧物与剧透红线
 * B. Edge 实机 CDP：桌面与手机真实点击药田基业面板、代管雇佣、顶栏家书印章拆信、差事主顾栏，截图并校验零报错与零横向溢出
 */
const path = require('path');
const fs = require('fs');
const os = require('os');
const assert = require('assert');
const { spawn, execFileSync } = require('child_process');

const SRC = path.resolve(__dirname, '..');
const ROOT = path.resolve(SRC, '..');
const HTML = path.join(ROOT, '凡人修仙传_v0.7_神手谷生死局.html');
const SHOTS = path.join(ROOT, 'shots_homestead');
fs.mkdirSync(SHOTS, { recursive: true });

const ORDER = [
  'data/items.js', 'data/scenes.js', 'data/npcs.js', 'data/era.js',
  'engine/rng.js', 'engine/state.js', 'engine/laws.js', 'engine/martial.js', 'engine/duoshe.js',
  'engine/clock.js', 'engine/worldTick.js', 'engine/intent.js', 'engine/canonTrack.js', 'engine/actions.js', 'engine/guide.js', 'engine/homestead.js', 'engine/lore.js', 'engine/save.js',
  'stages/combat.js', 'stages/moClash.js', 'stages/worldStages.js', 'stages/lifeNpc.js', 'stages/index.js'
];
ORDER.forEach(f => require(path.join(SRC, f)));
const FRX = globalThis.FRX;
const Sref = FRX.Engine.State, Clock = FRX.Engine.Clock, Guide = FRX.Engine.Guide, H = FRX.Engine.Homestead;

let nodeAsserts = 0;
function ok(cond, msg) { assert(cond, msg); nodeAsserts++; console.log('  [PASS] ' + msg); }

// ==================== A. Node 纯逻辑测试 ====================
function runNodeLogicTests() {
  console.log('--- A. 基业/代管/主顾/家书 纯逻辑测试 ---');
  // A1. 未升级未代管时与原数值 100% 零回归（同种子对比临时关闭 Homestead 钩子的对照世界）
  const savedH = FRX.Engine.Homestead;
  FRX.Engine.Homestead = undefined;
  const ctrl = Sref.createWorld('hanli', { seed: 777 });
  Clock.advanceDays(ctrl, 30, {});
  FRX.Engine.Homestead = savedH;
  const exp = Sref.createWorld('hanli', { seed: 777 });
  Clock.advanceDays(exp, 30, {});
  assert.deepStrictEqual(JSON.stringify(exp.plots), JSON.stringify(ctrl.plots), '第 1 阶未代管 30 天药田水土药龄必须与原版分毫不差');
  nodeAsserts++;
  console.log('  [PASS] 第壹阶默认状态推进 30 天药田数据与未装模块原版 100% 一致（零回归铁证）');

  // A2. 基业第 2~5 阶升级、差额置灰文案与代管雇佣
  const S = Sref.createWorld('hanli', { seed: 42 });
  const p = Sref.me(S);
  // 关掉韩立死线干扰以聚焦家业测试：进入非死劫状态仅测试纯家园模块
  p.chongwan = null; S.world.moStage = 'free';
  S.day = 20;
  ok(H.upgradeInfo(S).can === false && H.upgradeInfo(S).reason.indexOf('盘缠还差') >= 0, '盘缠不足时基业升级不可执行并写明差额');
  H.upgradeInfo(S).reason; // 文案非空
  p.silver = 100;
  const rUp = H.doUpgrade(S);
  ok(rUp.ok && p.silver === 88 && H.ensure(S).baseTier === 2, '花 12 两成功晋至第贰阶修葺圃舍且精确扣账');
  ok(H.nutrientLossMult(S, S.plots[0]) === 0.8 && H.moistureLossMult(S, S.plots[0]) === 1, '第贰阶养分流失乘 0.8、水分流失仍为 1');
  ok(H.hireInfo(S).can === true, '第贰阶解锁杂役雇佣');

  p.location = 'qingniu';
  ok(H.hireInfo(S).can === false && H.hireInfo(S).btnText.indexOf('神手谷') >= 0, '人在外地时雇人按钮按规范禁用并提示需回神手谷');
  p.location = 'shenshou';
  const rHire = H.doHireOrRenew(S);
  ok(rHire.ok && p.silver === 84 && H.ensure(S).caretaker.paidUntilDay === S.day + 30, '包月 4 两雇佣杂役小栓 30 天');

  S.plots[0].moisture = 10; S.plots[0].nutrient = 15;
  const rep = Clock.advanceDays(S, 20, { mode: 'cultivate' });
  ok(S.plots[0].moisture >= 50 && S.plots[0].nutrient >= 40, '代管期间药田水分养分被自动照料维持优良');
  ok(rep.notes.some(n => n.indexOf('杂役小栓') >= 0 && n.indexOf('浇了') >= 0), '连续推进 20 天后报告 notes 中出现代管汇总小结');
  // 工钱到期未续自动停工且不扣负钱
  Clock.advanceDays(S, 12, {});
  ok(H.ensure(S).caretaker.active === false && p.silver >= 0, '杂役 30 日工钱期满后自动停工回乡，绝不倒扣成负银钱');

  // 第 3、4、5 阶进阶与木傀
  p.silver = 300; p.spiritStone = 15;
  H.doUpgrade(S); H.doUpgrade(S);
  ok(H.ensure(S).baseTier === 4 && Math.abs(H.plotGrowMult(S, S.plots[0]) - 1.2) < 0.001, '连升第叁、肆阶后药龄长速加成达 1.2 倍');
  ok(H.puppetInfo(S).can === true && H.doBuyPuppet(S).ok, '第肆阶可购置机关木傀永久代管');
  Clock.advanceDays(S, 40, {});
  ok(H.ensure(S).caretaker.active === true && H.ensure(S).caretaker.type === 'puppet', '木傀代管跨 40 天仍持续有效且无月钱扣费');
  H.doUpgrade(S);
  ok(H.ensure(S).baseTier === 5 && Math.abs(H.plotGrowMult(S, S.plots[0]) - 1.38) < 0.001, '第伍阶灵田小洞天药龄系数达 1.38');
  S.plots[0].moisture = 5; S.plots[0].nutrient = 4;
  Clock.advanceDays(S, 2, {});
  ok(S.plots[0].moisture >= 55 && S.plots[0].nutrient >= 50, '小洞天灵阵自养把缺水缺肥药田自动托底回丰沛线');

  // A3. 主顾信任与熟客专单解锁、熟客红包
  const J = Sref.createWorld('custom', { seed: 99, rootKey: 'four', name: '测试匠' });
  const jp = Sref.me(J);
  jp.location = 'qingniu'; jp.silver = 50;
  ok(!Guide.jobBoardView(J).some(x => x.id === 'j_trust_sun_hl'), '孙药师信任不足时熟客专单不在差事榜显示');
  ok(Guide.acceptJob(J, 'j_trust_sun_hl').ok === false, '未达门槛即使伪造调用 acceptJob 也被拦截');

  function doSunJob() {
    Sref.addItem(jp, 'herb_sanwu', 6);
    J.guideData.cooldowns['j_sun_sanwu'] = 0;
    const a = Guide.acceptJob(J, 'j_sun_sanwu');
    assert(a.ok, a.msg);
    const beforeSilver = jp.silver;
    const d = Guide.deliverJob(J, 'j_sun_sanwu');
    assert(d.ok, d.msg);
    return { gain: +(jp.silver - beforeSilver).toFixed(1), msg: d.msg };
  }
  doSunJob(); doSunJob(); // 2 + 2 = 4 点信任
  ok(H.trustStatus(J, 'sun').score === 4 && H.trustStatus(J, 'sun').lv.name === '回头熟客', '完成两单孙药师差事后信任晋「回头熟客」');
  ok(Guide.jobBoardView(J).some(x => x.id === 'j_trust_sun_hl') && !Guide.jobBoardView(J).some(x => x.id === 'j_trust_sun_pill'), '信誉一档解锁厚利黄龙草单，二档金髓丸单仍未出现');
  const r3 = doSunJob();
  ok(Math.abs(r3.gain - 18.7) < 0.01 && r3.msg.indexOf('老熟客') >= 0, '老熟客交付 17 两单自动加一成红包实得 18.7 两并写明谢仪');
  doSunJob(); doSunJob(); // 信任再 +4 达 12 点（>=10）
  ok(Guide.jobBoardView(J).some(x => x.id === 'j_trust_sun_pill'), '孙药师信任达 10 后解锁三枚金髓丸高价托炼单');

  // 陈账房与寄钱联动
  J.day = J.day; Clock.advanceDays(J, 20, {}); jp.location = 'qingniu'; jp.silver = 50;
  // 确保测试偏移满 18 天（originDay 为建档世界日）
  H.ensure(J).originDay = J.day - 25;
  const remBefore = jp.silver;
  ok(H.remitInfo(J).can === true, '满足时间与银钱条件时寄钱修屋按钮可用');
  H.doRemitHome(J);
  ok(Math.abs((remBefore - jp.silver) - 15) < 0.01 && J.homestead.trust.bang === 2, '寄 15 两回家精确扣账并使镖行陈账房信任 +2');
  ok(Guide.acceptJob(J, 'j_qingniu_letter').ok, '可接取原捎信差事');
  jp.location = 'wuli';
  Guide.deliverJob(J, 'j_qingniu_letter');
  ok(J.homestead.trust.bang === 4 && Guide.jobBoardView(J).some(x => x.id === 'j_trust_bang_silver'), '再交一次捎信差事陈账房信任达 4，解锁私银短镖专单');

  // A4. 家书触发、邮程、暖意唯一性、旧物与防剧透红线
  Clock.advanceDays(J, 1, {}); // 触发一次正常日结投递首封家书
  ok(J.homestead.letters.some(l => l.key === 'first' && l.delivered), '第 18 天后已自动收到家里第一封平安家书');
  jp.hp = 30;
  const l0 = J.homestead.letters.find(l => l.key === 'first');
  const hp0 = jp.hp;
  const readRes = H.readLetter(J, l0.id);
  ok(readRes.ok && l0.read === true && jp.hp === hp0 + 15, '首次拆阅家书获得一次 +15 气血暖意');
  H.readLetter(J, l0.id);
  ok(jp.hp === hp0 + 15, '重复翻看已拆家书不重复刷气血');
  Clock.advanceDays(J, 10, {});
  const reply = J.homestead.letters.find(l => l.key.indexOf('reply_1_') === 0);
  ok(reply && reply.delivered === true && reply.body.indexOf('西屋') >= 0, '十天后收到爹娘关于换瓦治咳疾的回信');
  J.homestead.lastRemitDay = J.day - 100; jp.silver = 50; jp.location = 'qingniu';
  H.doRemitHome(J);
  Clock.advanceDays(J, 10, {});
  ok(J.homestead.letters.some(l => l.title.indexOf('青砖瓦房') >= 0 && l.body.indexOf('青砖瓦房') >= 0), '第二次寄钱后回信真实反映家里翻盖了青砖瓦房');

  const allFamilyText = J.homestead.letters.map(l => l.title + l.body + (l.giftName || '') + (l.giftNote || '')).join('');
  ok(!/虫丸|夺舍|小绿瓶|掌天瓶|四灵根|聚气散|忘忧丹|[A-Za-z]{2,}/.test(allFamilyText), '全部家书与旧物文案零剧透、零英文残留、零禁词');

  // 跨世不继承断言
  const K = Sref.createWorld('hanli', { seed: 55 });
  H.ensure(K).trust.sun = 8; K.homestead.letters.push({ id: 'x', key: 'x', delivered: true, read: false, body: 'x', title: 'x' });
  K.baseTier = 3;
  K.playerUid = Object.keys(K.people).find(uid => uid !== K.playerUid && !K.people[uid].dead);
  H.ensure(K);
  ok(K.homestead.baseTier === 1 && K.homestead.letters.length === 0 && K.homestead.trust.sun === 0, '跨世换身后基业/家书/主顾信誉全部归零重开，符合无资产身份继承铁则');

  // 旧档兼容：删掉 homestead 字段后 ensure 与渲染正常
  delete J.homestead;
  const htmlFarm = H.homesteadPanelHtml(J);
  const htmlLetter = H.familyLettersHtml(J);
  const htmlPatron = H.patronBarHtml(J);
  ok(H.ensure(J).baseTier === 1 && htmlFarm.indexOf('茅屋凡田') >= 0 && htmlLetter.indexOf('托镖行') >= 0 && htmlPatron.indexOf('孙药师') >= 0, '无 homestead 字段的旧存档自动初始化并正常渲染三个面板');
}

// ==================== B. Edge 实机 CDP 测试 ====================
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9378;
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
  async shot(name) { await sleep(200); await this.eval(`(() => { const z = document.getElementById('toastZone'); if (z) z.innerHTML = ''; return true; })()`); await sleep(80); const r = await this.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(SHOTS, name), Buffer.from(r.data, 'base64')); console.log('  [PNG] ' + name); }
  close() { try { this.ws.close(); } catch (_) {} }
}
let bPass = 0;
function bOk(cond, msg) { if (!cond) throw new Error('实机断言失败: ' + msg); bPass++; console.log('  [PASS] ' + msg); }

async function runBrowserTests() {
  console.log('--- B. Edge 桌面与手机实机点击测试 ---');
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), '_tmp_hm_'));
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
    await sleep(1500);
    const clickSel = async (expr, label) => {
      const okc = await cdp.eval(`(() => { const e = (${expr}); if (!e) return false; e.click(); return true; })()`);
      if (!okc) throw new Error('未找到可点元素: ' + label);
      await sleep(240);
    };

    await clickSel(`document.querySelector('[data-ui="start_hanli"]')`, '入韩立身');
    await clickSel(`document.querySelector('#drawerLayer [data-ui="close_drawer"]')`, '关前情册');

    // 打开药田抽屉，滚动到底部基业卡并展开路线
    await cdp.eval(`(() => { window.__FRX_TEST__.drawer('farm', {}); })()`);
    await sleep(300);
    const initFarm = await cdp.eval(`(() => {
      const board = document.querySelector('#drawerLayer .hm-board');
      const upBtn = board && board.querySelector('button[data-fact="hmUpgrade"]');
      const hireBtn = board && board.querySelector('button[data-fact="hmHireBoy"]');
      const body = document.querySelector('#drawerLayer .drawer-scroll, #drawerLayer .d-body, #drawerLayer [class*="body"]');
      if (board) board.scrollIntoView({ block: 'start' });
      return { hasBoard: !!board, upDis: upBtn && upBtn.disabled, upTxt: upBtn && upBtn.innerText, hireDis: hireBtn && hireBtn.disabled };
    })()`);
    bOk(initFarm.hasBoard && initFarm.upDis === true, '初始药田底部显示基业卡，未攒够银时升级按钮实色置灰');
    await clickSel(`document.querySelector('#drawerLayer button[data-fact="hmToggleRoutes"]')`, '展开五档路线');
    await cdp.eval(`document.querySelector('#drawerLayer .hm-board').scrollIntoView({ block: 'start' })`);
    await cdp.shot('h01_desktop_homestead_routes.png');

    // 给足银钱升第 2 阶 + 雇杂役
    const hireRes = await cdp.eval(`(() => {
      const S = window.__FRX_TEST__.raw(); const p = S.people[S.playerUid];
      p.silver = 40;
      window.__FRX_TEST__.drawer('farm', {});
      return { upCan: FRX.Engine.Homestead.upgradeInfo(S).can };
    })()`);
    await sleep(220);
    await clickSel(`document.querySelector('#drawerLayer button[data-fact="hmUpgrade"]')`, '升级第贰阶基业');
    await clickSel(`document.querySelector('#drawerLayer button[data-fact="hmHireBoy"]')`, '雇佣杂役小栓');
    const afterHire = await cdp.eval(`(() => { const S = window.__FRX_TEST__.raw(), h = S.homestead; return { tier: h.baseTier, ct: h.caretaker.type, active: h.caretaker.active, silver: S.people[S.playerUid].silver }; })()`);
    bOk(hireRes.upCan && afterHire.tier === 2 && afterHire.ct === 'herbBoy' && afterHire.active && Math.abs(afterHire.silver - 24) < 0.01, '实机点击升级第贰阶与雇杂役生效（40 - 12 - 4 = 24 两精确扣账）');

    // 推进触发首封家书 → 顶栏家书印章 → 拆信
    await cdp.eval(`(() => { window.__FRX_TEST__.raw(); const S = window.__FRX_TEST__.raw(); S.people[S.playerUid].chongwan = null; S.world.moStage = 'free'; FRX.Engine.Clock.advanceDays(S, 20, {}); window.__FRX_TEST__.refresh(); })()`);
    await sleep(250);
    await clickSel(`document.querySelector('button[data-ui="open_journal_family"]')`, '顶栏家书印章');
    await sleep(200);
    const letterView = await cdp.eval(`(() => {
      const b = document.querySelector('#drawerLayer button[data-fact="famReadLetter"]');
      return { hasUnreadBtn: !!b, txt: document.querySelector('#drawerLayer').innerText.slice(0, 400) };
    })()`);
    bOk(letterView.hasUnreadBtn && letterView.txt.indexOf('家书抵万金') >= 0, '顶栏家书印章一键打开手札「家书旧物」并展示未拆信');
    await clickSel(`document.querySelector('#drawerLayer button[data-fact="famReadLetter"]')`, '拆阅第一封家书');
    const readTxt = await cdp.eval(`document.querySelector('#drawerLayer').innerText`);
    bOk(readTxt.indexOf('千层底布鞋') >= 0 && readTxt.indexOf('收在匣底的家中旧物') >= 0, '拆信后展开爹娘亲笔代写信纸全文并收录布鞋旧物');
    await cdp.shot('h02_desktop_family_letter.png');

    // 差事主顾栏与熟客专单
    await cdp.eval(`(() => { const S = window.__FRX_TEST__.raw(); FRX.Engine.Homestead.ensure(S).trust.sun = 4; window.__FRX_TEST__.drawer('jobs', {}); })()`);
    await sleep(300);
    const jobTxt = await cdp.eval(`document.querySelector('#drawerLayer').innerText`);
    bOk(jobTxt.indexOf('常来主顾') >= 0 && jobTxt.indexOf('熟客专单') >= 0 && jobTxt.indexOf('回头熟客') >= 0, '差事榜展示四位常来主顾信誉卡并解锁熟客专单角标');
    await cdp.shot('h03_desktop_jobs_patrons.png');

    // 手机视口验收（390x844）
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await cdp.eval(`(() => { window.__FRX_TEST__.drawer('farm', {}); })()`);
    await sleep(350);
    await cdp.eval(`document.querySelector('#drawerLayer .hm-board').scrollIntoView({ block: 'start' })`);
    await sleep(150);
    await cdp.shot('h04_mobile_homestead.png');
    const overFarm = await cdp.eval(`document.documentElement.scrollWidth - window.innerWidth`);
    bOk(overFarm <= 1, '手机端药田基业卡无横向溢出（超出 ' + overFarm + 'px）');

    await cdp.eval(`(() => { window.__FRX_TEST__.uiCmd('open_journal_family'); })()`);
    await sleep(300);
    await cdp.shot('h05_mobile_family_letters.png');
    const overFam = await cdp.eval(`document.documentElement.scrollWidth - window.innerWidth`);
    bOk(overFam <= 1, '手机端家书旧物页无横向溢出（超出 ' + overFam + 'px）');

    bOk(cdp.exceptions.length === 0 && cdp.consoleErrors.length === 0, '全流程零未捕获异常、零 console.error（异常：' + JSON.stringify(cdp.exceptions.concat(cdp.consoleErrors).slice(0, 3)) + '）');
  } finally {
    if (cdp) cdp.close();
    try { execFileSync('C:\\Windows\\System32\\taskkill.exe', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' }); } catch (_) {}
    try { fs.rmSync(userDir, { recursive: true, force: true }); } catch (_) {}
  }
}

(async () => {
  runNodeLogicTests();
  await runBrowserTests();
  console.log(`\n[ALL PASS] 家业代管与主顾家书专项全部通过：Node 逻辑断言 ${nodeAsserts} 项 + 实机断言 ${bPass} 项。截图目录：${SHOTS}`);
})().catch(err => { console.error('[FAIL]', err); process.exit(1); });
