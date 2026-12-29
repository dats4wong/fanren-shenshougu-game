'use strict';
/* 凡人版借鉴三件套真机专项验收：名刺卡、破境仪式卡（五层过目不忘）、手机眼下奔头条 */
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn, execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '../..');
const HTML = path.join(ROOT, '凡人修仙传_v0.7_神手谷生死局.html');
const SHOTS = path.join(ROOT, 'shots_stage');
fs.mkdirSync(SHOTS, { recursive: true });
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9376;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

class CDP {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl); this.id = 0; this.pending = new Map();
    this.exceptions = []; this.consoleErrors = [];
    this.ready = new Promise((res, rej) => { this.ws.addEventListener('open', res); this.ws.addEventListener('error', rej); });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString('utf8'));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id); this.pending.delete(msg.id);
        msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        this.exceptions.push((msg.params.exceptionDetails.exception && msg.params.exceptionDetails.exception.description) || msg.params.exceptionDetails.text);
      } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        this.consoleErrors.push((msg.params.args || []).map(a => a.value || a.description || '').join(' '));
      }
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
  async shot(name) {
    await sleep(220);
    const r = await this.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(SHOTS, name), Buffer.from(r.data, 'base64'));
    console.log('  [PNG] ' + name);
  }
  close() { try { this.ws.close(); } catch (_) {} }
}
let passN = 0;
function assert(cond, msg) { if (!cond) throw new Error('断言失败: ' + msg); passN++; console.log('  [PASS] ' + msg); }
function cleanText(t) {
  return !/[A-Za-z]{2,}/.test(t) && !/聚气散|忘忧丹|小云雨诀|undefined|NaN/.test(t);
}
async function clickEl(cdp, expr, label) {
  if (/^[.#]/.test(expr.trim())) expr = 'document.querySelector(' + JSON.stringify(expr.trim()) + ')';
  const ok = await cdp.eval(`(() => { const e = (${expr}); if (!e) return false; const r = e.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight) e.scrollIntoView({ block: 'center', behavior: 'instant' }); e.click(); return true; })()`);
  if (!ok) throw new Error('找不到可点元素：' + label);
  await sleep(260);
  console.log('  [点击] ' + label);
}

async function main() {
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), '_tmp_stage_'));
  const fileUrl = 'file:///' + HTML.replace(/\\/g, '/').split('/').map(encodeURIComponent).join('/').replace(/^([A-Za-z])%3A/, '$1:');
  const proc = spawn(EDGE, ['--headless=new', '--disable-gpu', '--no-sandbox', '--remote-debugging-port=' + PORT, '--user-data-dir=' + userDir, '--window-size=1440,900', 'about:blank'], { stdio: 'ignore' });
  require('./test_hygiene.cjs').registerBrowserCleanup(proc, userDir);
  let cdp = null;
  try {
    let target = null;
    for (let i = 0; i < 40; i++) {
      await sleep(300);
      try { const ts = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); target = ts && ts.find(t => t.type === 'page'); if (target) break; } catch (_) {}
    }
    cdp = new CDP(target.webSocketDebuggerUrl);
    await cdp.ready; await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Page.navigate', { url: fileUrl });
    await sleep(1400);

    await clickEl(cdp, `document.querySelector('[data-ui="start_hanli"]')`, '入韩立身');
    await clickEl(cdp, `document.querySelector('[data-ui="close_drawer"]')`, '关前情册');

    // 桌面不显示手机眼下奔头条
    const mfbDesk = await cdp.eval(`(() => { const e = document.querySelector('.m-focus-bar'); return e ? getComputedStyle(e).display : 'none'; })()`);
    assert(mfbDesk === 'none', '桌面端保持原样，不显示手机浓缩「眼下」条（display=' + mfbDesk + '）');

    // 1. 厉飞雨对话名刺卡（桌面）
    await cdp.eval(`(() => { FRX.Stages.LifeNpc.openDialogue(window.__FRX_TEST__.raw(), 'npc_lifeiyu'); window.__FRX_TEST__.refresh(); })()`);
    await sleep(200);
    let mc = await cdp.eval(`(() => { const e = document.querySelector('.npc-mingci-card'); return e ? { txt: e.innerText, h: e.getBoundingClientRect().height } : null; })()`);
    assert(mc && mc.txt.includes('厉飞雨') && mc.txt.includes('初识') && mc.txt.includes('交情') || (mc && mc.txt.includes('厉飞雨') && mc.txt.includes('初识')), '厉飞雨戏台显示人物名刺卡（高 ' + Math.round(mc ? mc.h : 0) + 'px）');
    assert(cleanText(mc.txt) && !/夺舍|四灵根/.test(mc.txt), '名刺卡文案洁净且符合前期认知（无剧透/无英文/无 NaN）');
    await cdp.shot('s01_desktop_lifei_mingci.png');

    // 好感变化后称谓变化
    await cdp.eval(`(() => { const S = window.__FRX_TEST__.raw(); S.people.npc_lifeiyu.rel.affinity = 32; window.__FRX_TEST__.refresh(); })()`);
    const mcRel2 = await cdp.eval(`document.querySelector('.npc-mingci-card .nmc-rel').innerText`);
    assert(mcRel2.includes('交情渐深'), '好感提升后名刺关系称谓同步变化为「' + mcRel2 + '」');

    // 2. 墨大夫名刺卡：低疑云不剧透 vs 高疑云提示眼神异样但仍不提违禁词
    await cdp.eval(`(() => { const S = window.__FRX_TEST__.raw(); S.stage = null; FRX.Stages.LifeNpc.openDialogue(S, 'npc_mo'); window.__FRX_TEST__.refresh(); })()`);
    const moMc1 = await cdp.eval(`document.querySelector('.npc-mingci-card').innerText`);
    assert(moMc1.includes('授业师父') && cleanText(moMc1) && !/虫丸|夺舍/.test(moMc1), '墨大夫名刺卡（未起疑）温和无剧透');
    await cdp.eval(`(() => { const S = window.__FRX_TEST__.raw(); S.people[S.playerUid].moDoubt = 42; window.__FRX_TEST__.refresh(); })()`);
    const moMc2 = await cdp.eval(`document.querySelector('.npc-mingci-card').innerText`);
    assert(moMc2.includes('疑云') && cleanText(moMc2) && !/虫丸|夺舍/.test(moMc2), '起疑后墨大夫名刺卡转为「存着疑云」但绝不点破虫丸夺舍');
    await cdp.shot('s02_desktop_mo_doubt_mingci.png');

    // 3. 在修炼抽屉内突破到炼气五层：抽屉开着不弹大卡，关闭抽屉后弹出
    await cdp.eval(`(() => { const S = window.__FRX_TEST__.raw(); S.stage = null; window.__FRX_TEST__.refresh(); })()`);
    await clickEl(cdp, `document.querySelector('.action-grid [data-card="cultivate"]')`, '打开修炼抽屉');
    await cdp.eval(`(() => { const S = window.__FRX_TEST__.raw(); const p = S.people[S.playerUid]; p.exp = 0; p.layer = 5; p.knownLayer = 4; window.__FRX_TEST__.refresh(); })()`);
    await sleep(150);
    assert(await cdp.eval(`!window.__FRX_TEST__.ui().modal`), '抽屉开着时不在修炼面板上压屏弹大卡');
    await clickEl(cdp, `#drawerLayer [data-ui="close_drawer"]`, '关闭修炼抽屉');
    await sleep(180);
    const btCard = await cdp.eval(`(() => { const b = document.getElementById('modalBody'); return b ? b.innerText : ''; })()`);
    assert(btCard.includes('炼气五层') && btCard.includes('过目不忘') && btCard.includes('经验翻倍'), '关闭抽屉回场景后弹出「炼气五层 · 过目不忘」破境仪式卡');
    assert(cleanText(btCard) && !/虫丸|夺舍|四灵根/.test(btCard), '破境卡文案洁净且无任何前期剧透');
    await cdp.shot('s03_desktop_l5_breakthrough_card.png');

    // 点主按钮直达武艺面板并验证翻倍激活
    await clickEl(cdp, `#modalBody [data-btact="martial"]`, '破境卡「去练武艺试试翻倍悟性」');
    const mtState = await cdp.eval(`(() => { const S = window.__FRX_TEST__.raw(); const u = window.__FRX_TEST__.ui(); return { drawer: u.drawer, tab: S.flags.cultivateTab, txt: document.getElementById('drawerLayer').innerText.includes('过目不忘已激活'), modalClosed: !u.modal }; })()`);
    assert(mtState.drawer === 'cultivate' && mtState.tab === 'martial' && mtState.txt && mtState.modalClosed, '一键直达「武艺外功」页签且面板显示「过目不忘已激活」');
    await cdp.shot('s04_desktop_martial_activated.png');

    // 关闭抽屉回到此地，再触发一次五层破境测「找厉飞雨」跳转（通过读档或重设快照直接测 lifei 按钮存在性）
    await cdp.eval(`(() => { const S = window.__FRX_TEST__.raw(); S.people[S.playerUid].layer = 4; window.__FRX_TEST__.refresh(); })()`);
    await clickEl(cdp, `document.querySelector('.action-grid [data-card="cultivate"]')`, '再次打开修炼抽屉');
    await cdp.eval(`(() => { const S = window.__FRX_TEST__.raw(); S.people[S.playerUid].layer = 5; S.people[S.playerUid].knownLayer = 4; window.__FRX_TEST__.refresh(); })()`);
    await clickEl(cdp, `#drawerLayer [data-ui="close_drawer"]`, '关闭修炼抽屉触发破境');
    await sleep(180);
    await clickEl(cdp, `#modalBody [data-btact="lifei"]`, '破境卡「去会一会厉飞雨」');
    const stType = await cdp.eval(`(() => { const S = window.__FRX_TEST__.raw(); return S.stage ? S.stage.type + ':' + S.stage.npcUid : ''; })()`);
    assert(stType === 'dialogue:npc_lifeiyu', '破境卡「找厉飞雨」一键直达厉飞雨对话戏台');

    // 4. 切手机视图验证：眼下奔头条、手机名刺卡、手机破境卡
    await cdp.eval(`(() => { const S = window.__FRX_TEST__.raw(); S.stage = null; S.people[S.playerUid].moDoubt = 0; window.__FRX_TEST__.refresh(); })()`);
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await sleep(300);
    await clickEl(cdp, "document.querySelector('#mobileTabbar [data-mtab=stage]')", '手机底部Tab切回此地');
    const mfb = await cdp.eval(`(() => { const e = document.querySelector('.m-focus-bar'); if (!e) return null; const r = e.getBoundingClientRect(); return { disp: getComputedStyle(e).display, txt: e.innerText, h: r.height }; })()`);
    assert(mfb && mfb.disp === 'flex' && mfb.h > 20 && mfb.txt.includes('眼下') && mfb.txt.includes('去办'), '手机端「此地」出现眼下奔头条（高 ' + Math.round(mfb ? mfb.h : 0) + 'px）');
    await cdp.shot('s05_mobile_focus_bar.png');
    await clickEl(cdp, `document.querySelector('.m-focus-bar .mfb-btn')`, '手机眼下奔头条「去办 ›」');
    const mfbOpen = await cdp.eval(`window.__FRX_TEST__.ui().drawer`);
    assert(!!mfbOpen, '手机点「去办」直接打开对应抽屉（' + mfbOpen + '）');
    await clickEl(cdp, `#drawerLayer [data-ui="close_drawer"]`, '关闭抽屉');

    // 手机戏台名刺不挤掉选项按钮
    await cdp.eval(`(() => { FRX.Stages.LifeNpc.openDialogue(window.__FRX_TEST__.raw(), 'npc_lifeiyu'); window.__FRX_TEST__.refresh(); })()`);
    await sleep(250);
    const mTh = await cdp.eval(`(() => { const mc = document.querySelector('.npc-mingci-card'); const b = document.querySelector('.theatre-actions .tbtn'); return { mcH: mc ? mc.getBoundingClientRect().height : 0, bTop: b ? b.getBoundingClientRect().top : 9999, vh: innerHeight, sw: document.documentElement.scrollWidth }; })()`);
    assert(mTh.mcH > 0 && mTh.mcH <= 135 && mTh.bTop < mTh.vh - 60 && mTh.sw <= 390, '手机戏台名刺紧凑（高' + Math.round(mTh.mcH) + 'px），首屏选项按钮依然可见（top=' + Math.round(mTh.bTop) + '/' + mTh.vh + '）且无横向溢出');
    await cdp.shot('s06_mobile_lifei_mingci.png');

    // 手机破境卡显示与「我自己安排」关闭
    await cdp.eval(`(() => { const S = window.__FRX_TEST__.raw(); S.stage = null; S.people[S.playerUid].layer = 4; window.__FRX_TEST__.refresh(); })()`);
    await clickEl(cdp, `document.querySelector('.action-grid [data-card="cultivate"]')`, '手机打开修炼抽屉');
    await cdp.eval(`(() => { const S = window.__FRX_TEST__.raw(); S.people[S.playerUid].layer = 5; S.people[S.playerUid].knownLayer = 4; window.__FRX_TEST__.refresh(); })()`);
    await clickEl(cdp, `#drawerLayer [data-ui="close_drawer"]`, '手机关闭修炼抽屉');
    await sleep(200);
    const mBt = await cdp.eval(`(() => { const m = document.querySelector('#modalLayer > div > div'); if (!m) return null; const r = m.getBoundingClientRect(); const go = document.querySelector('#modalBody .bt-go-btn'); const gr = go.getBoundingClientRect(); return { w: r.width, h: r.height, bTop: gr.top, bBottom: gr.bottom, vh: innerHeight }; })()`);
    assert(mBt && mBt.w <= 390 && mBt.bBottom < mBt.vh - 20, '手机破境卡完整适配屏幕且首按钮可见（弹窗宽' + Math.round(mBt ? mBt.w : 0) + ' 高' + Math.round(mBt ? mBt.h : 0) + '）');
    await cdp.shot('s07_mobile_l5_breakthrough.png');
    await clickEl(cdp, `#modalBody [data-ui="bt_moment_close"]`, '手机点「先记在心上，我自己安排」');
    assert(await cdp.eval(`!window.__FRX_TEST__.ui().modal`), '关闭破境卡后主界面正常且无残留');

    assert(cdp.exceptions.length === 0, '全程 0 未捕获异常（' + cdp.exceptions.slice(0, 2).join(';') + '）');
    assert(cdp.consoleErrors.length === 0, '全程 0 console.error');
    console.log(`\n=== 凡人版借鉴三件套专项验收全过（${passN} 项断言），截图目录：${SHOTS} ===`);
  } catch (e) {
    console.error('STAGE VERIFY FAILED:', e && e.stack || e);
    process.exitCode = 1;
  } finally {
    if (cdp) cdp.close();
    try { execFileSync('C:\\Windows\\System32\\taskkill.exe', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' }); } catch (_) {}
    try { fs.rmSync(userDir, { recursive: true, force: true }); } catch (_) {}
  }
}
main();
