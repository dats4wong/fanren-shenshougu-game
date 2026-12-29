/* 手机端自适应实机验收：iPhone 390x844 与安卓 360x780 触屏模拟，全流程真点按钮 */
'use strict';
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '../..');
const HTML = path.join(ROOT, '凡人修仙传_v0.7_神手谷生死局.html');
const SHOTS = path.join(ROOT, 'shots_mobile');
fs.mkdirSync(SHOTS, { recursive: true });
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9372;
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
        this.consoleErrors.push((msg.params.args || []).map(a => a.value || a.description || '').join(' '));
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
    await sleep(260);
    const r = await this.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(SHOTS, name), Buffer.from(r.data, 'base64'));
    console.log('  [PNG] ' + name);
  }
  close() { try { this.ws.close(); } catch (_) {} }
}

let passN = 0;
function assert(cond, msg) {
  if (!cond) throw new Error('断言失败: ' + msg);
  passN++;
  console.log('  [PASS] ' + msg);
}

async function clickEval(cdp, expr, label) {
  const info = await cdp.eval(`(() => {
    const el = (${expr});
    if (!el) return { ok: false };
    const rr = el.getBoundingClientRect();
    if (rr.top < 8 || rr.bottom > window.innerHeight - 8) el.scrollIntoView({ block: 'center', behavior: 'instant' });
    el.click();
    return { ok: true, text: (el.innerText || '').trim().replace(/\\s+/g, ' ').slice(0, 45) };
  })()`);
  if (!info.ok) throw new Error('找不到元素 [' + label + ']');
  await sleep(280);
  console.log('  [点击] ' + label + ' -> ' + info.text);
  return info;
}

async function noHoriz(cdp, label) {
  const r = await cdp.eval(`({ sw: document.documentElement.scrollWidth, bw: document.body.scrollWidth, vw: window.innerWidth })`);
  assert(r.sw <= r.vw + 1 && r.bw <= r.vw + 1, label + ' 无横向溢出（scrollWidth=' + r.sw + ' ≤ vw=' + r.vw + '）');
}

async function closeDrawerIfOpen(cdp) {
  const has = await cdp.eval(`!!document.querySelector('[data-ui="close_drawer"], .drawer-close')`);
  if (has) {
    await clickEval(cdp, `document.querySelector('.drawer-close[data-ui="close_drawer"], [data-ui="close_drawer"], .drawer-close')`, '关闭抽屉/小册');
  }
  await cdp.eval(`(() => { const l = document.getElementById('drawerLayer'); if (l && l.innerHTML && !document.querySelector('.drawer-panel')) l.innerHTML = ''; })()`);
}

async function main() {
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), '_tmp_mob_'));
  const fileUrl = 'file:///' + HTML.replace(/\\/g, '/').split('/').map(encodeURIComponent).join('/').replace(/^([A-Za-z])%3A/, '$1:');
  const proc = spawn(EDGE, ['--headless=new', '--disable-gpu', '--no-sandbox', '--remote-debugging-port=' + PORT, '--user-data-dir=' + userDir, '--window-size=390,844', 'about:blank'], { stdio: 'ignore' });
  require('./test_hygiene.cjs').registerBrowserCleanup(proc, userDir);
  let cdp = null;
  try {
    let pageTarget = null;
    for (let i = 0; i < 40; i++) {
      await sleep(300);
      try {
        const ts = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
        pageTarget = ts && ts.find(t => t.type === 'page');
        if (pageTarget) break;
      } catch (_) {}
    }
    if (!pageTarget) throw new Error('Edge CDP 未就绪');
    cdp = new CDP(pageTarget.webSocketDebuggerUrl);
    await cdp.ready;
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await cdp.send('Page.navigate', { url: fileUrl });
    await sleep(1600);

    // 1. 选角页
    await noHoriz(cdp, '选角页');
    const pro = await cdp.eval(`(() => {
      const cards = Array.from(document.querySelectorAll('.origin-card'));
      const btn = document.querySelector('[data-ui="start_hanli"]');
      const r = btn.getBoundingClientRect();
      return { n: cards.length, top1: cards[0].getBoundingClientRect().top, top2: cards[1].getBoundingClientRect().top, bw: r.width, bh: r.height };
    })()`);
    assert(pro.top2 > pro.top1 + 100 && pro.bw >= 300 && pro.bh >= 44, `选角双路线纵向单列排布（按钮宽${Math.round(pro.bw)} 高${Math.round(pro.bh)}）`);
    await cdp.shot('m01_prologue.png');

    // 2. 入韩立身 -> 前情册全屏
    await clickEval(cdp, `document.querySelector('[data-ui="start_hanli"]')`, '入韩立身处');
    const dr = await cdp.eval(`(() => {
      const p = document.querySelector('.drawer-panel');
      if (!p) return null;
      const r = p.getBoundingClientRect();
      const cb = document.querySelector('.drawer-close');
      const cr = cb ? cb.getBoundingClientRect() : { w: 0, h: 0, right: 0 };
      return { w: r.width, h: r.height, vh: window.innerHeight, closeW: cr.width || cr.w, closeH: cr.height || cr.h, closeRight: cr.right };
    })()`);
    assert(dr && dr.w === 390 && Math.abs(dr.h - dr.vh) < 2, `前情册抽屉手机全屏化（宽${dr && dr.w}/390 高${dr && Math.round(dr.h)}/${dr && dr.vh}）`);
    assert(dr.closeW >= 38 && dr.closeH >= 38, `抽屉关闭按钮放大至触控尺寸（${dr.closeW}×${dr.closeH}）`);
    await cdp.shot('m02_origin_drawer.png');
    await closeDrawerIfOpen(cdp);

    // 3. 主界面 此地 Tab
    let st = await cdp.eval(`(() => {
      const bar = document.getElementById('mobileTabbar');
      const app = document.getElementById('app');
      const disp = (s) => { const e = document.querySelector(s); return e ? getComputedStyle(e).display : 'missing'; };
      const br = bar ? bar.getBoundingClientRect() : { bottom: 0, height: 0 };
      return {
        mv: app.getAttribute('data-mview'),
        barDisp: bar ? getComputedStyle(bar).display : 'none', barBottom: br.bottom, vh: window.innerHeight,
        navD: disp('.nav-col'), sideD: disp('.side-col'), stageD: disp('.stage-col'),
        topH: document.querySelector('.topbar').getBoundingClientRect().height
      };
    })()`);
    assert(st.mv === 'stage' && st.barDisp === 'flex' && Math.abs(st.barBottom - st.vh) < 2, `手机底部 Tab 栏贴底显示且默认「此地」视图（底边${st.barBottom}/${st.vh}）`);
    assert(st.navD === 'none' && st.sideD === 'none' && st.stageD !== 'none' && st.stageD !== 'missing', '单栏模式：只显示中栏，左右栏隐藏');
    assert(st.topH <= 125, `顶栏紧凑化（实测高 ${Math.round(st.topH)}px）`);
    await noHoriz(cdp, '主界面此地');
    await cdp.shot('m03_main_stage.png');

    // 4. 切「指引」Tab（上下自然滚动）与切回保持滚动位置
    await clickEval(cdp, `document.querySelector('#mobileTabbar [data-mtab="guide"]')`, '底部Tab「指引」');
    const g = await cdp.eval(`(() => {
      const s = document.querySelector('.side-col');
      return { mv: document.getElementById('app').getAttribute('data-mview'), d: getComputedStyle(s).display, sh: s.scrollHeight, ch: s.clientHeight, ov: getComputedStyle(s).overflowY };
    })()`);
    assert(g.mv === 'guide' && g.d !== 'none' && g.ov === 'auto' && g.sh >= g.ch, `「指引」页整栏自然滚动（scrollH=${g.sh} / clientH=${g.ch}）`);
    await cdp.shot('m04_guide_tab.png');

    // 切回此地并检查滚动位置记忆
    await clickEval(cdp, `document.querySelector('#mobileTabbar [data-mtab="stage"]')`, '从指引切回「此地」');
    const beforeInfo = await cdp.eval(`(() => { const e = document.querySelector('.stage-col'); window.__stageElRef = e; const cs = getComputedStyle(e); const max = e.scrollHeight - e.clientHeight; e.scrollTop = Math.min(100, max); return { id: e.id, oy: cs.overflowY, ch: e.clientHeight, sh: e.scrollHeight, setNow: e.scrollTop }; })()`);
    await sleep(80);
    const stSet = await cdp.eval(`document.querySelector('.stage-col').scrollTop`);
    await clickEval(cdp, `document.querySelector('#mobileTabbar [data-mtab="nav"]')`, '底部Tab「事务」');
    await clickEval(cdp, `document.querySelector('#mobileTabbar [data-mtab="stage"]')`, '切回底部Tab「此地」');
    const stInfo = await cdp.eval(`(() => { const e = document.querySelector('.stage-col'); return { top: e.scrollTop, sh: e.scrollHeight, ch: e.clientHeight, sameNode: e === window.__stageElRef }; })()`);
    const sTop = stInfo.top;
    assert(stInfo.sh > stInfo.ch && stSet > 40 && Math.abs(sTop - stSet) < 8, `手指上滑可滚动中栏且切 Tab 后位置无损保留（滑后=${stSet}，切回=${sTop}）`);
    await cdp.eval(`(() => { document.querySelector('.stage-col').scrollTop = 0; })()`);

    // 5. 事务 Tab + 识海抽屉就地打听
    await clickEval(cdp, `document.querySelector('#mobileTabbar [data-mtab="nav"]')`, '底部Tab「事务」');
    await cdp.shot('m05_nav_tab.png');
    await clickEval(cdp, `document.querySelector('.nav-col [data-ui="open_journal"]')`, '左栏「识海·听闻录」');
    await clickEval(cdp, `document.querySelector('[data-ui="journal_gossip"]')`, '《听闻录》就地闲聊打听');
    await noHoriz(cdp, '识海抽屉');
    await cdp.shot('m06_rumor_drawer.png');
    await closeDrawerIfOpen(cdp);
    const backTab = await cdp.eval(`document.getElementById('app').getAttribute('data-mview')`);
    assert(backTab === 'nav', '关掉识海抽屉后回到原「事务」菜单 Tab');

    // 6. 底部「行囊」快捷打开背包抽屉
    await clickEval(cdp, `document.querySelector('#mobileTabbar [data-mtab="bag"]')`, '底部Tab「行囊」');
    const bagOpen = await cdp.eval(`window.__FRX_TEST__.ui().drawer`);
    assert(bagOpen === 'bag', '底部行囊键直接打开背包抽屉');
    await cdp.shot('m07_bag_drawer.png');
    await closeDrawerIfOpen(cdp);

    // 7. 药田抽屉浇水实测
    await clickEval(cdp, `document.querySelector('#mobileTabbar [data-mtab="stage"]')`, '回「此地」点药田');
    await clickEval(cdp, `Array.from(document.querySelectorAll('.action-grid [data-card]')).find(b => b.getAttribute('data-card') === 'farm' || b.innerText.indexOf('百草园') >= 0)`, '中栏百草园行动卡');
    assert(await cdp.eval(`window.__FRX_TEST__.ui().drawer`) === 'farm', '药田抽屉成功打开');
    await noHoriz(cdp, '药田抽屉');
    await cdp.shot('m08_farm_drawer.png');
    const waterBtnExists = await cdp.eval(`!!Array.from(document.querySelectorAll('.drawer-body button')).find(b => b.innerText.trim() === '浇水' && !b.disabled)`);
    assert(waterBtnExists, '手机药田面板存在可点的浇水按钮');
    await clickEval(cdp, `Array.from(document.querySelectorAll('.drawer-body button')).find(b => b.innerText.trim() === '浇水' && !b.disabled)`, '真点一次浇水');
    await cdp.shot('m09_farm_watered.png');
    await closeDrawerIfOpen(cdp);

    // 8. 修炼抽屉页签横滑
    await clickEval(cdp, `document.querySelector('.action-grid [data-card="cultivate"]')`, '中栏修炼行动卡');
    const tabInfo = await cdp.eval(`(() => {
      const t = document.querySelector('.drawer-tabs');
      if (!t) return null;
      const st = getComputedStyle(t);
      return { fw: st.flexWrap, ov: st.overflowX };
    })()`);
    assert(tabInfo && tabInfo.fw === 'nowrap' && tabInfo.ov === 'auto', '修炼抽屉页签单行横向滑动不换行');
    await clickEval(cdp, `document.querySelector('.drawer-panel [data-tab="martial"]')`, '切「武艺外功」页签');
    await cdp.shot('m10_cultivate_martial.png');
    await closeDrawerIfOpen(cdp);

    // 9. 戏台手机适配：底部 Tab 自动隐藏、选项首屏可见、退出后 Tab 恢复
    await cdp.eval(`(() => { const S = window.__FRX_TEST__.raw(); FRX.Stages.LifeNpc.openDialogue(S, 'npc_lifeiyu'); window.__FRX_TEST__.refresh(); })()`);
    await sleep(350);
    const th = await cdp.eval(`(() => {
      const S = window.__FRX_TEST__.raw();
      const btns = Array.from(document.querySelectorAll('.theatre-actions .tbtn'));
      const r0 = btns[0] ? btns[0].getBoundingClientRect() : { top: 9999, bottom: 9999, width: 0 };
      return { stage: !!(S && S.stage), bar: !!document.getElementById('mobileTabbar'), btnTop: r0.top, btnBottom: r0.bottom, btnW: r0.width, vh: window.innerHeight, tVis: (() => { const v = document.querySelector('.theatre-visual'); return v ? v.getBoundingClientRect().height : 0; })() };
    })()`);
    assert(th.stage && !th.bar, '进入戏台自动隐藏底部 Tab 栏保持沉浸');
    assert(th.btnTop < th.vh - 40 && th.btnW >= 300, `戏台首屏即可见并点到选项按钮（首钮 top=${Math.round(th.btnTop)} bottom=${Math.round(th.btnBottom)}/${th.vh}，宽${Math.round(th.btnW)}）`);
    assert(th.tVis <= 175, `戏台立绘框压缩至合适高度（${Math.round(th.tVis)}px）`);
    await cdp.shot('m11_theatre_mobile.png');
    await clickEval(cdp, `document.querySelector('.theatre-actions .tbtn[data-stagekey="leave"]') || document.querySelector('.theatre-actions .tbtn:last-child')`, '戏台退出选项');
    // 若离开后进下级舞台则点 leave 直到退出
    for (let k = 0; k < 5; k++) {
      if (!(await cdp.eval(`!!(window.__FRX_TEST__.raw() && window.__FRX_TEST__.raw().stage)`))) break;
      const hasLeave = await cdp.eval(`(() => { const b = document.querySelector('.theatre-actions .tbtn[data-stagekey="leave"]'); if (b) { b.click(); return true; } return false; })()`);
      await sleep(250);
      if (!hasLeave) break;
    }
    assert(await cdp.eval(`!window.__FRX_TEST__.raw().stage && !!document.getElementById('mobileTabbar')`), '退出戏台后底部 Tab 栏自动恢复');

    // 10. 山河舆图手机视图
    await clickEval(cdp, `document.querySelector('[data-ui="tab_map"]')`, '切到山河舆图');
    await noHoriz(cdp, '山河舆图页');
    await cdp.shot('m12_map_mobile.png');
    await clickEval(cdp, `document.querySelector('[data-ui="tab_scene"]')`, '切回此地此景');

    // 11. 小屏安卓 360x780 复测
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 360, height: 780, deviceScaleFactor: 2, mobile: true });
    await sleep(300);
    await noHoriz(cdp, '360×780 主界面');
    await cdp.shot('m13_360_main.png');
    await clickEval(cdp, `Array.from(document.querySelectorAll('.action-grid [data-card]')).find(b => b.getAttribute('data-card') === 'farm' || b.innerText.indexOf('百草园') >= 0)`, '360宽打开药田');
    await noHoriz(cdp, '360×780 药田抽屉');
    await cdp.shot('m14_360_farm.png');
    await closeDrawerIfOpen(cdp);
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });

    // 12. 自创角色线（含起名输入框 16px 防 iOS 缩放）
    await cdp.eval(`(() => { const S = window.__FRX_TEST__.raw(); S.stage = null; window.__FRX_TEST__.uiCmd('restart_prologue'); })()`);
    await sleep(300);
    await clickEval(cdp, `document.querySelector('[data-ui="toggle_custom"]')`, '展开自创命格面板');
    await sleep(200);
    await clickEval(cdp, `document.querySelector('[data-ui="start_custom"]')`, '自创角色开局');
    const hasInput = await cdp.eval(`!!document.querySelector('input[type="text"], input:not([type])')`);
    if (hasInput) {
      const fsize = await cdp.eval(`getComputedStyle(document.querySelector('input[type="text"], input:not([type])')).fontSize`);
      assert(parseFloat(fsize) >= 16, `自创起名输入框字号 ≥16px 防 iOS 聚焦放大（${fsize}）`);
      await cdp.eval(`(() => { const inp = document.querySelector('input[type="text"], input:not([type])'); inp.value = '林小凡'; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); })()`);
      await cdp.shot('m15_custom_input.png');
      await clickEval(cdp, `document.querySelector('#modalLayer button[data-ui="confirm_custom_start"], #modalLayer .btn-zhu, #modalLayer button:not(.drawer-close)')`, '确认自创开局');
    }
    await sleep(300);
    await closeDrawerIfOpen(cdp);
    await clickEval(cdp, `document.querySelector('#mobileTabbar [data-mtab="stage"]')`, '自创线切回此地');
    const cM = await cdp.eval(`({ mv: document.getElementById('app').getAttribute('data-mview'), hasBar: !!document.getElementById('mobileTabbar') })`);
    assert(cM.hasBar && cM.mv === 'stage', '自创角色线同样拥有手机底部 Tab 导航');
    await noHoriz(cdp, '自创角色主界面');
    await cdp.shot('m16_custom_main.png');

    assert(cdp.exceptions.length === 0, `手机端全程 0 未捕获异常（实际 ${cdp.exceptions.length}：${cdp.exceptions.slice(0,2).join(';')}）`);
    assert(cdp.consoleErrors.length === 0, `手机端全程 0 console.error（实际 ${cdp.consoleErrors.length}）`);
    console.log(`\n=== 手机端自适应专项验收全部通过（${passN} 项断言）===`);
    console.log('截图目录：' + SHOTS);
  } catch (err) {
    console.error('MOBILE VERIFY FAILED:', err && err.stack || err);
    process.exitCode = 1;
  } finally {
    if (cdp) cdp.close();
    try { execSyncSafe('taskkill', ['/PID', String(proc.pid), '/T', '/F']); } catch (_) {}
    try { fs.rmSync(userDir, { recursive: true, force: true }); } catch (_) {}
  }
}
function execSyncSafe(cmd, args) {
  const { execFileSync } = require('child_process');
  try { return execFileSync(cmd, args, { stdio: 'ignore' }); } catch (_) { return null; }
}

main();
