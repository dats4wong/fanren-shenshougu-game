/* v0.9.0 筑基冲关与真法宝封存 Edge 实机点击专项验收
 * 截图输出到仓库外 ../shots_v090，不入库；接 test_hygiene.cjs 清理 Edge 与临时 profile。
 */
'use strict';
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '../..');
const HTML = path.join(ROOT, '凡人修仙传_v0.7_神手谷生死局.html');
const SHOTS = path.resolve(ROOT, '..', 'shots_v090');
fs.mkdirSync(SHOTS, { recursive: true });
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9388;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

class CDP {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0; this.pending = new Map();
    this.exceptions = []; this.consoleErrors = [];
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve);
      this.ws.addEventListener('error', reject);
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString('utf8'));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        this.exceptions.push((msg.params.exceptionDetails.exception && msg.params.exceptionDetails.exception.description) || msg.params.exceptionDetails.text);
      } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        this.consoleErrors.push(msg.params.args.map(a => a.value || a.description).join(' '));
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      setTimeout(() => { if (this.pending.has(id)) { this.pending.delete(id); reject(new Error('CDP timeout: ' + method)); } }, 30000);
    });
  }
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error('页面执行异常: ' + (r.exceptionDetails.exception ? r.exceptionDetails.exception.description : JSON.stringify(r.exceptionDetails)));
    return r.result.value;
  }
  async shot(name) {
    await sleep(300);
    const r = await this.send('Page.captureScreenshot', { format: 'png' });
    const fp = path.join(SHOTS, name);
    fs.writeFileSync(fp, Buffer.from(r.data, 'base64'));
    const ov = await this.eval('({sw:document.documentElement.scrollWidth, cw:window.innerWidth})');
    if (ov.sw > ov.cw + 4) throw new Error(name + ' 出现横向溢出: ' + JSON.stringify(ov));
    console.log('  [PNG] ' + fp + ' 横向溢出=无');
  }
  close() { try { this.ws.close(); } catch (_) {} }
}
let passCount = 0;
function assert(cond, msg) {
  if (!cond) throw new Error('断言失败: ' + msg);
  passCount++;
  console.log('  [PASS] ' + msg);
}

(async function main() {
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'frx_v090_'));
  const fileUrl = 'file:///' + HTML.replace(/\\/g, '/').split('/').map(encodeURIComponent).join('/').replace(/^([A-Za-z])%3A/, '$1:');
  const proc = spawn(EDGE, ['--headless=new', '--disable-gpu', '--no-sandbox', '--remote-debugging-port=' + PORT, '--user-data-dir=' + userDir, '--window-size=1440,900', 'about:blank'], { stdio: 'ignore' });
  require('./test_hygiene.cjs').registerBrowserCleanup(proc, userDir);
  let pageTarget = null;
  for (let i = 0; i < 40; i++) {
    await sleep(300);
    try {
      const ts = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
      pageTarget = ts && ts.find(t => t.type === 'page');
      if (pageTarget) break;
    } catch (_) {}
  }
  if (!pageTarget) { proc.kill(); throw new Error('Edge CDP 未就绪'); }
  const cdp = new CDP(pageTarget.webSocketDebuggerUrl);
  try {
    await cdp.ready;
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Page.navigate', { url: fileUrl });
    await sleep(1500);

    // 1) 入自创四灵根局，炼气 10 层但无筑基丹
    await cdp.eval(`(() => {
      window.__FRX_TEST__.startCustom({ name: '筑基试炼人', rootKey: 'four', origin: 'shenshou' });
      const S = window.__FRX_TEST__.raw(), me = S.people[S.playerUid];
      me.realm = '炼气'; me.layer = 10; me.subStage = '后期'; me.location = 'shenshou';
      S.flags.cultivateTab = 'xiuxian';
      window.__FRX_TEST__.refresh();
    })()`);
    await sleep(300);
    await cdp.eval(`(() => { const b = document.querySelector('.nav-col [data-card="cultivate"]') || Array.from(document.querySelectorAll('button')).find(x => x.textContent.indexOf('修炼') >= 0 && x.closest('.nav-col')); if (b) b.click(); })()`);
    await sleep(500);
    const st1 = await cdp.eval(`(() => {
      const box = document.querySelector('[data-testid="zhujiBox"]');
      if (!box) return { box: false };
      box.scrollIntoView({ block: 'center' });
      const btn = box.querySelector('button');
      const bg = btn ? getComputedStyle(btn).backgroundColor : ''; return { box: true, disabled: !!(btn && btn.disabled), bg, text: box.innerText };
    })()`);
    assert(st1.box && st1.text.indexOf('炼气后期 · 筑基冲关') >= 0, '炼气 10 层修炼抽屉显示筑基冲关区块');
    assert(st1.disabled && st1.bg === 'rgb(235, 231, 223)' && st1.text.indexOf('只欠筑基丹') >= 0 && st1.text.indexOf('绝不挂牌') >= 0, '无筑基丹时冲关按钮为清晰灰底（' + st1.bg + '）不可点并写明坊市不挂牌原因');
    await sleep(200);
    await cdp.shot('v090_01_zhuji_no_pill_disabled.png');

    // 2) 注入三批+待核批次共 8 粒，查看下拉概率与批次明账
    await cdp.eval(`(() => {
      const S = window.__FRX_TEST__.raw(), me = S.people[S.playerUid];
      me.layer = 13; me.subStage = '圆满'; me.danZha = 0;
      FRX.Engine.State.grantZhujiPill(S, me, 2, 'loot_lu');
      FRX.Engine.State.grantZhujiPill(S, me, 2, 'sect_grant');
      FRX.Engine.State.grantZhujiPill(S, me, 4, 'unknown_4th');
      window.__FRX_TEST__.refresh();
      const box = document.querySelector('[data-testid="zhujiBox"]');
      if (box) box.scrollIntoView({ block: 'center' });
    })()`);
    await sleep(350);
    const st2 = await cdp.eval(`(() => {
      const box = document.querySelector('[data-testid="zhujiBox"]');
      const sel = box.querySelector('#sel_zhuji_count');
      const selectedOpt = sel ? sel.options[sel.selectedIndex].textContent : '';
      return { txt: box.innerText, optCount: sel ? sel.options.length : 0, selectedOpt, selVal: sel ? sel.value : null };
    })()`);
    assert(st2.optCount === 8 && st2.selVal === '8' && st2.selectedOpt.indexOf('66.9%') >= 0, '有丹时显示 1～8 粒下拉选择且默认推荐 8 粒（概率预览 66.9%）');
    assert(st2.txt.indexOf('陆师兄缴获') >= 0 && st2.txt.indexOf('宗门/师门赐丹') >= 0 && st2.txt.indexOf('正典待核第4粒') >= 0, '修炼抽屉展示四批次明账且第 4 粒来源标注「正典待核」');
    await cdp.shot('v090_02_zhuji_batches_preview.png');

    // 3) 点「闭关三月冲击筑基」→ 出内联二次确认 → 先取消验证不扣丹
    await cdp.eval(`document.querySelector('button[data-fact="zhujiAttempt"]').click()`);
    await sleep(350);
    const st3 = await cdp.eval(`(() => {
      const box = document.querySelector('[data-testid="zhujiBox"]');
      if (box) box.scrollIntoView({ block: 'center' });
      return { hasConfirm: !!box.querySelector('button[data-fact="zhujiConfirm"]'), txt: box.innerText, day: window.__FRX_TEST__.raw().day };
    })()`);
    assert(st3.hasConfirm && st3.txt.indexOf('确认闭死关冲击筑基？') >= 0 && st3.txt.indexOf('90 天') >= 0 && st3.txt.indexOf('不爆体') >= 0, '点击后展开二次确认卡（明示耗丹数、90 天与失败不爆体规则）');
    await cdp.shot('v090_03_zhuji_confirm_panel.png');

    await cdp.eval(`document.querySelector('button[data-fact="zhujiCancel"]').click()`);
    await sleep(300);
    const afterCancel = await cdp.eval(`(() => { const S = window.__FRX_TEST__.raw(), me = S.people[S.playerUid]; return { pills: FRX.Engine.State.countItem(me, 'pill_zhuji'), attempts: FRX.Engine.State.ensureZhujiLedger(me).attempts, confirmGone: !document.querySelector('button[data-fact="zhujiConfirm"]') }; })()`);
    assert(afterCancel.pills === 8 && afterCancel.attempts === 0 && afterCancel.confirmGone, '二次确认点「再想想」取消：0 扣丹、0 冲关次数、返回选择界面');

    // 4) 再发起并确认冲关，检验时钟 +90 天与结果面板
    await cdp.eval(`(() => { const sel = document.getElementById('sel_zhuji_count'); if (sel) sel.value = '8'; document.querySelector('button[data-fact="zhujiAttempt"]').click(); })()`);
    await sleep(300);
    const dayB = await cdp.eval(`window.__FRX_TEST__.raw().day`);
    await cdp.eval(`(() => { const b = document.querySelector('button[data-fact="zhujiConfirm"]'); if (b) { b.scrollIntoView({block:'center'}); b.click(); } })()`);
    await sleep(700);
    const afterConfirm = await cdp.eval(`(() => {
      const S = window.__FRX_TEST__.raw(), me = S.people[S.playerUid];
      const z = FRX.Engine.State.ensureZhujiLedger(me);
      const box = document.querySelector('[data-testid="zhujiBox"]');
      if (box) box.scrollIntoView({ block: 'center' });
      return { day: S.day, dead: me.dead, layer: me.layer, realm: me.realm, life: me.lifespanYears, z, boxTxt: box ? box.innerText : '' };
    })()`);
    assert(afterConfirm.day - dayB === 90 || afterConfirm.dead, '确认后时钟推进 90 天（实际 ' + (afterConfirm.day - dayB) + ' 天，death=' + afterConfirm.dead + '）');
    assert(!afterConfirm.dead, '炼气 13 层冲关在安全位置未自然死亡');
    assert(afterConfirm.z.attempts === 1 && afterConfirm.z.loot_lu.used === 2, '冲关账本 attempts=1 且按批次 loot_lu 先扣 2 粒');
    if (afterConfirm.realm === '筑基') {
      assert(afterConfirm.layer === 0 && afterConfirm.life >= 240 && afterConfirm.boxTxt.indexOf('已踏入') >= 0, '实机筑基成功：realm=筑基、layer=0、寿元>=240、UI 显示已踏入筑基');
    } else {
      assert(afterConfirm.realm === '炼气' && afterConfirm.layer >= 10, '实机冲关未成功样本：停留在炼气 ' + afterConfirm.layer + ' 层（>=10 保底未爆体）');
    }
    if (afterConfirm.realm === '筑基') assert(afterConfirm.boxTxt && (await cdp.eval(`!document.getElementById('drawerBody').innerText.includes('藏拙示人：凡人') && !document.getElementById('drawerBody').innerText.includes('约需 0 点')`)), '筑基后顶部境界卡正确显示筑基初期，不再误显「藏拙示人：凡人 / 约需 0 点」');
    await sleep(3600);
    await cdp.shot('v090_04_after_zhuji_result.png');

    // 5) 行囊：绿煌剑封存禁用 + 筑基丹「去静室冲关」跳转
    await cdp.eval(`(() => {
      const S = window.__FRX_TEST__.raw(), me = S.people[S.playerUid];
      S.stage = null; S.flags.zhujiConfirmPending = null;
      me.realm = '炼气'; me.layer = 12; me.subStage = '后期'; me.location = 'qingniu';
      FRX.Engine.State.grantZhujiPill(S, me, 1, 'unknown_4th');
      if (FRX.Engine.State.countItem(me, 'fabao_lvhuangjian') === 0) FRX.Engine.State.addItem(me, 'fabao_lvhuangjian', 1);
      window.__FRX_TEST__.refresh();
      const btn = Array.from(document.querySelectorAll('button')).find(el => el.textContent.indexOf('行藏') >= 0 && el.closest('.nav-col'));
      if (btn) btn.click();
    })()`);
    await sleep(500);
    // 行囊若有法宝分组筛选，点含「法宝」或「全部」的筛选项确保绿煌剑显示
    await cdp.eval(`(() => {
      const all = Array.from(document.querySelectorAll('#drawerBody button'));
      const tab = all.find(b => b.offsetParent !== null && (b.textContent.trim() === '法宝器物' || b.textContent.trim() === '法宝' || b.textContent.trim().indexOf('全部') === 0));
      if (tab) tab.click();
    })()`);
    await sleep(300);
    const bagSt = await cdp.eval(`(() => {
      const body = document.getElementById('drawerBody');
      const rows = Array.from(body.querySelectorAll('.item-row'));
      const fRow = rows.find(r => r.innerText.indexOf('绿煌剑') >= 0);
      const zRow = rows.find(r => { const nm = r.querySelector('.ir-name'); return nm && nm.textContent.indexOf('筑基丹') >= 0; });
      let sealedBtn = null, tip = '';
      if (fRow) {
        sealedBtn = Array.from(fRow.querySelectorAll('button')).find(b => b.textContent.trim() === '封存待结丹');
        fRow.scrollIntoView({ block: 'start' });
        tip = fRow.innerText;
      }
      return {
        fFound: !!fRow, zFound: !!zRow,
        disabled: sealedBtn ? !!sealedBtn.disabled : false,
        title: sealedBtn ? (sealedBtn.getAttribute('title') || '') : '',
        tip, zTxt: zRow ? zRow.innerText : '',
        hasGo: !!(zRow && zRow.querySelector('button[data-fact="goCultivateNow"]'))
      };
    })()`);
    assert(bagSt.fFound && bagSt.disabled && bagSt.tip.indexOf('筑基期尚无炼化法宝之能，只可封存') >= 0, '行囊绿煌剑显示 disabled「封存待结丹」按钮与原典权限提示');
    assert(bagSt.zFound && bagSt.hasGo && bagSt.zTxt.indexOf('待核第4粒') >= 0, '行囊筑基丹显示批次账（含待核第4粒）与「去静室冲关」入口');
    await sleep(600);
    await cdp.shot('v090_05_bag_fabao_sealed_and_zhuji.png');

    await cdp.eval(`document.querySelector('button[data-fact="goCultivateNow"]').click()`);
    await sleep(450);
    const jumped = await cdp.eval(`!!document.querySelector('[data-testid="zhujiBox"]') && document.getElementById('drawerBody').innerText.indexOf('丹炉炼药') >= 0`);
    assert(jumped, '点击行囊「去静室冲关」真实跳转回修炼抽屉并定位筑基区块');

    // 6) 手机端 390×844 检验筑基区块与行囊无横向溢出
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await sleep(3600);
    await cdp.eval(`(() => {
      const box = document.querySelector('[data-testid="zhujiBox"]');
      if (box) box.scrollIntoView({ block: 'center' });
    })()`);
    await sleep(200);
    await cdp.shot('v090_06_mobile_zhuji_390.png');

    assert(cdp.exceptions.length === 0 && cdp.consoleErrors.length === 0, '实机专项全程 0 未捕获异常、0 console.error（' + JSON.stringify({ e: cdp.exceptions, c: cdp.consoleErrors }) + '）');
    console.log(`\n[ALL ZHUJI INTENT UI VERIFY PASSED] 共 ${passCount} 项实机断言通过，截图目录：${SHOTS}`);
  } finally {
    cdp.close();
    require('./test_hygiene.cjs').cleanupBrowser(proc, userDir);
    setTimeout(() => process.exit(0), 200);
  }
})().catch(e => { console.error(e && e.stack || e); process.exit(1); });
