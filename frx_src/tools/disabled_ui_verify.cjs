'use strict';
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn, execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '../..');
const HTML = path.join(ROOT, '凡人修仙传_v0.7_神手谷生死局.html');
const SHOTS = path.join(ROOT, 'shots_stage');
fs.mkdirSync(SHOTS, { recursive: true });
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9377;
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
      else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') this.consoleErrors.push('err');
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
  async shot(name) { await sleep(200); const r = await this.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(SHOTS, name), Buffer.from(r.data, 'base64')); console.log('  [PNG] ' + name); }
  close() { try { this.ws.close(); } catch (_) {} }
}
let passN = 0;
function assert(cond, msg) { if (!cond) throw new Error('断言失败: ' + msg); passN++; console.log('  [PASS] ' + msg); }

async function main() {
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), '_tmp_dis_'));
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
    await sleep(1400);

    const clickSel = async (expr, label) => {
      const ok = await cdp.eval(`(() => { const e = (${expr}); if (!e) return false; e.click(); return true; })()`);
      if (!ok) throw new Error('未找到元素: ' + label);
      await sleep(220);
    };
    await clickSel(`document.querySelector('[data-ui="start_hanli"]')`, '入韩立身');
    await clickSel(`document.querySelector('#drawerLayer [data-ui="close_drawer"]')`, '关前情册');

    // 墨大夫对话：同时制造交公账冷却(3天)、搭脉冷却(12天)，并保证药篓有药
    await cdp.eval(`(() => {
      const S = window.__FRX_TEST__.raw(); const p = S.people[S.playerUid];
      S.flags.moLastDeliverDay = S.day - 1; // 剩 2 天
      S.flags.moLastTeachDay = S.day - 2; // 剩 10 天
      FRX.Engine.State.addItem ? null : null;
      p.inv = (p.inv || []).filter(it => it.id.indexOf('herb_') !== 0);
      p.inv.push({ id: 'herb_sanwu', count: 4 });
      FRX.Stages.LifeNpc.openDialogue(S, 'npc_mo');
      window.__FRX_TEST__.refresh();
    })()`);
    await sleep(200);

    let st1 = await cdp.eval(`(() => {
      const bD = document.querySelector('button[data-stagekey="mo_deliver"]');
      const bC = document.querySelector('button[data-stagekey="mo_check"]');
      const r1 = bD.getBoundingClientRect();
      const cs = getComputedStyle(bD);
      return { dDis: bD.disabled, cDis: bC.disabled, dTxt: bD.innerText, cTxt: bC.innerText, op: cs.opacity, bg: cs.backgroundColor, cLogLen: window.__FRX_TEST__.raw().stage.log.length, day: window.__FRX_TEST__.raw().day, bTop: r1.top };
    })()`);
    assert(st1.dDis && st1.dTxt.includes('还需静候 2 日再呈'), '交公账冷却剩 2 日：按钮置灰不可点且直接写明还需静候 2 日');
    assert(st1.cDis && st1.cTxt.includes('还需静候 10 日'), '请师父搭脉冷却剩 10 日：按钮置灰不可点且标题直接写明静候天数');
    assert(Number(st1.op) === 1 && st1.bg !== 'rgba(0, 0, 0, 0)', '置灰按钮为清晰实色灰卡（opacity=' + st1.op + '，背景 ' + st1.bg + '）');

    // 真点置灰按钮：验证完全无反应（天数不变、对话记录不塞拒绝废话）
    await cdp.eval(`(() => { document.querySelector('button[data-stagekey="mo_check"]').click(); document.querySelector('button[data-stagekey="mo_deliver"]').click(); })()`);
    await sleep(180);
    let st2 = await cdp.eval(`({ day: window.__FRX_TEST__.raw().day, len: window.__FRX_TEST__.raw().stage.log.length })`);
    assert(st2.day === st1.day && st2.len === st1.cLogLen, '真点置灰的搭脉/交账按钮后无任何触发（不白弹拒绝废话、不扣时日）');
    await cdp.shot('d01_desktop_mo_cooldown_disabled.png');

    // 冷却期满后自动恢复可点
    await cdp.eval(`(() => { const S = window.__FRX_TEST__.raw(); S.flags.moLastTeachDay = S.day - 12; S.flags.moLastDeliverDay = S.day - 3; window.__FRX_TEST__.refresh(); })()`);
    let st3 = await cdp.eval(`({ dDis: document.querySelector('button[data-stagekey="mo_deliver"]').disabled, cDis: document.querySelector('button[data-stagekey="mo_check"]').disabled })`);
    assert(!st3.dDis && !st3.cDis, '冷却期一过，交公账与搭脉按钮立即恢复亮色可点');

    // 药篓空空：交账置灰，但「顺路去百草园」指路按钮仍可点
    await cdp.eval(`(() => { const S = window.__FRX_TEST__.raw(); const p = S.people[S.playerUid]; p.inv = p.inv.filter(it => it.id.indexOf('herb_') !== 0); window.__FRX_TEST__.refresh(); })()`);
    const emptyH = await cdp.eval(`({ dDis: document.querySelector('button[data-stagekey="mo_deliver"]').disabled, farmOk: !!document.querySelector('button[data-stagekey="goto_farm"]:not(:disabled)') })`);
    assert(emptyH.dDis && emptyH.farmOk, '药篓空空时交账置灰，而「去百草园收药」指路按钮依然可点（死路变活路）');

    // 差事榜冷却卡显示置灰按钮
    await cdp.eval(`(() => { const S = window.__FRX_TEST__.raw(); S.stage = null; S.guideData.cooldowns = S.guideData.cooldowns || {}; const first = FRX.Engine.Guide.jobBoardView(S)[0]; if (first) S.guideData.cooldowns[first.id] = S.day + 6; window.__FRX_TEST__.ui().openDrawer ? null : null; window.__FRX_TEST__.drawer('jobs', {}); })()`);
    await sleep(220);
    const jobBtn = await cdp.eval(`(() => { const b = document.querySelector('#drawerLayer button[disabled][data-cid], #drawerLayer .job-card button.btn-sm[disabled]'); return b ? { txt: b.innerText, dis: b.disabled } : null; })()`);
    assert(jobBtn && jobBtn.dis && jobBtn.txt.includes('还需'), '差事榜冷却卡右下对齐显示置灰按钮「' + (jobBtn && jobBtn.txt) + '」，不再只剩一行散字');
    await clickSel(`document.querySelector('#drawerLayer [data-ui="close_drawer"]')`, '关差事榜');

    // 商店银钱不足置灰
    await cdp.eval(`(() => { const S = window.__FRX_TEST__.raw(); S.people[S.playerUid].silver = 0; window.__FRX_TEST__.drawer('shop', { shopId: 'pharmacy' }); window.__FRX_TEST__.refresh(); })()`);
    await sleep(220);
    const buyBtn = await cdp.eval(`(() => { const b = document.querySelector('#drawerLayer button[data-fact="buyItem"]'); return b ? { dis: b.disabled, txt: b.innerText } : null; })()`);
    assert(buyBtn && buyBtn.dis && buyBtn.txt === '银钱不足', '商店银钱不足时「买下」变灰显「银钱不足」');
    await clickSel(`document.querySelector('#drawerLayer [data-ui="close_drawer"]')`, '关商店');

    // 手机端墨大夫置灰界面截图目检
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await cdp.eval(`(() => { const S = window.__FRX_TEST__.raw(); S.people[S.playerUid].silver = 6.5; S.flags.moLastTeachDay = S.day; S.flags.moLastDeliverDay = S.day; FRX.Stages.LifeNpc.openDialogue(S, 'npc_mo'); window.__FRX_TEST__.refresh(); })()`);
    await sleep(250);
    const mOk = await cdp.eval(`(() => { const b = document.querySelector('button[data-stagekey="mo_check"]'); return b && b.disabled && b.getBoundingClientRect().width <= 390; })()`);
    assert(mOk, '手机端墨大夫冷却置灰按钮宽度正常不溢出');
    await cdp.shot('d02_mobile_mo_disabled.png');

    assert(cdp.exceptions.length === 0, '全程 0 未捕获异常');
    assert(cdp.consoleErrors.length === 0, '全程 0 console.error');
    console.log(`\n=== 置灰不可点专项验收全过（${passN} 项断言） ===`);
  } catch (e) {
    console.error('DISABLE VERIFY FAILED:', e && e.stack || e);
    process.exitCode = 1;
  } finally {
    if (cdp) cdp.close();
    try { execFileSync('C:\\Windows\\System32\\taskkill.exe', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' }); } catch (_) {}
    try { fs.rmSync(userDir, { recursive: true, force: true }); } catch (_) {}
  }
}
main();
