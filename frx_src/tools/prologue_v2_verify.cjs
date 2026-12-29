const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9386;
const HTML = path.resolve(__dirname, '..', '..', '凡人修仙传_v0.7_神手谷生死局.html');
const SHOTS = path.resolve(__dirname, '..', '..', 'shots_prologue_v2');
fs.mkdirSync(SHOTS, { recursive: true });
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
  async shot(name) {
    await this.eval("(() => { const z = document.getElementById('toastZone'); if (z) z.innerHTML = ''; return true; })()");
    await sleep(180);
    const r = await this.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(SHOTS, name), Buffer.from(r.data, 'base64'));
    console.log('  [PNG] ' + name);
  }
  close() { try { this.ws.close(); } catch (_) {} }
}
let pass = 0;
function ok(cond, msg) { if (!cond) throw new Error('实机断言失败: ' + msg); pass++; console.log('  [PASS] ' + msg); }

(async () => {
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), '_tmp_pv2_'));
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
    await sleep(1800);

    const layoutExpr = `(() => {
      const btn1 = document.querySelector('[data-ui="start_hanli"]');
      const toggle = document.querySelector('[data-ui="toggle_custom"]');
      const r1 = btn1.getBoundingClientRect(), rt = toggle.getBoundingClientRect();
      const kv = document.querySelector('.pv4-hero-img');
      return {
        sw: document.documentElement.scrollWidth, vw: window.innerWidth, vh: window.innerHeight,
        b1: { top: Math.round(r1.top), bottom: Math.round(r1.bottom), w: Math.round(r1.width), h: Math.round(r1.height) },
        tg: { top: Math.round(rt.top), bottom: Math.round(rt.bottom), w: Math.round(rt.width), h: Math.round(rt.height) },
        kvLoaded: !!(kv && kv.complete && kv.naturalWidth > 0),
        kvW: Math.round(document.querySelector('.pv4-hero').getBoundingClientRect().width),
        oldPortraits: document.querySelectorAll('.oc-portrait').length,
        panelClosedByDefault: !document.querySelector('.origin-card.custom').classList.contains('is-open'),
        hasBanner: !!document.querySelector('.rookie-banner')
      };
    })()`;

    const d1440 = await cdp.eval(layoutExpr);
    ok(d1440.sw <= d1440.vw + 1, '桌面 1440×900 无横向溢出');
    ok(!d1440.hasJargon, '首屏已去除「第一圈垂直切片」「localStorage」工程字样');
    ok(d1440.kvLoaded && d1440.kvW === 1440, '幽谷照瓶电影主视觉整幅加载正常（宽 ' + d1440.kvW + 'px）');
    ok(d1440.oldPortraits === 0 && d1440.hasBanner && d1440.panelClosedByDefault, '封面去除旧立绘拼贴，保留路人导引且命格面板默认收起（不抢首屏）');
    ok(d1440.b1.top >= 0 && d1440.b1.bottom <= 900, '1440×900 主路径「入韩立身」完整在首屏内（底边 ' + d1440.b1.bottom + '）');
    ok(d1440.tg.bottom <= 900 && d1440.tg.h >= 44, '自创命签入口首屏可见且触控高度达标（底边 ' + d1440.tg.bottom + '）');
    await cdp.shot('pv2_01_desktop_1440.png');

    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });
    await sleep(350);
    const d1366 = await cdp.eval(layoutExpr);
    ok(d1366.b1.bottom <= 768 && d1366.b1.bottom > 0 && d1366.tg.bottom <= 768, '1366×768 韩立主按钮与自创入口均完整在首屏内（底边 ' + d1366.b1.bottom + '/' + d1366.tg.bottom + '）');
    await cdp.shot('pv2_02_desktop_1366.png');

    // 桌面自创：原地展开 → 填写 → 收起再展开（验证不重绘丢值）→ 真实开局
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await sleep(250);
    await cdp.eval(`document.querySelector('[data-ui="toggle_custom"]').click()`);
    await sleep(320);
    ok(await cdp.eval(`document.querySelector('#customName').getBoundingClientRect().height > 0 && document.querySelector('.origin-card.custom').classList.contains('is-open')`), '点击命签入口后左侧原地展开命格表单');
    await cdp.eval(`(() => { document.getElementById('customName').value = '韩铁柱'; document.getElementById('customRoot').value = 'four'; document.getElementById('customOrigin').value = 'wuli'; document.querySelector('[data-ui="toggle_custom"]').click(); document.querySelector('[data-ui="toggle_custom"]').click(); return document.getElementById('customName').value; })()`);
    ok(await cdp.eval(`document.getElementById('customName').value === '韩铁柱'`), '收起再展开命格面板输入值不丢失（非重绘切换）');
    await cdp.eval(`document.querySelector('#customName').scrollIntoView({ block: 'center', behavior: 'instant' })`);
    await sleep(200);
    await cdp.shot('pv2_03_desktop_custom_filled.png');
    await cdp.eval(`document.querySelector('[data-ui="start_custom"]').click()`);
    await sleep(600);
    const customStart = await cdp.eval(`(() => { const S = window.__FRX_TEST__.raw(); return S ? { name: S.people[S.playerUid].name, root: S.people[S.playerUid].rootKey } : null; })()`);
    ok(customStart && customStart.name === '韩铁柱' && customStart.root === 'four', '桌面自创表单真实生效（姓名韩铁柱、四灵根预设进入世界）');

    // 返回开局页
    await cdp.eval(`window.__FRX_TEST__.uiCmd('restart_prologue')`);
    await sleep(500);
    ok(await cdp.eval(`!!document.querySelector('[data-ui="start_hanli"]')`), 'restart_prologue 正常回到新卷首');

    // 手机 390×844 测试
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await sleep(450);
    const m390 = await cdp.eval(layoutExpr);
    ok(m390.sw <= m390.vw + 1, '手机 390×844 无横向溢出');
    ok(m390.b1.top >= 0 && m390.b1.bottom <= 844, '手机首屏完整看到并点到「入韩立身」按钮（top=' + m390.b1.top + ', bottom=' + m390.b1.bottom + ' / 844）');
    ok(m390.b1.w >= 300 && m390.b1.h >= 44, '手机韩立主按钮宽度 ' + m390.b1.w + ' ≥ 300、高度 ' + m390.b1.h + ' ≥ 44（兼容移动端回归）');
    await cdp.shot('pv2_04_mobile_first_screen.png');

    await cdp.eval(`document.querySelector('[data-ui="toggle_custom"]').click()`);
    await sleep(320);
    await cdp.eval(`document.querySelector('.origin-card.custom').scrollIntoView({ block: 'center', behavior: 'instant' })`);
    await sleep(250);
    await cdp.shot('pv2_05_mobile_custom_card.png');

    await cdp.eval(`(() => { document.getElementById('customName').value = '石头'; document.getElementById('customRoot').value = ''; document.getElementById('customOrigin').value = 'qingniu'; document.querySelector('[data-ui="start_custom"]').click(); return true; })()`);
    await sleep(650);
    const mCustom = await cdp.eval(`(() => { const S = window.__FRX_TEST__.raw(); return S ? S.people[S.playerUid].name : null; })()`);
    ok(mCustom === '石头', '手机自创表单真实点按开局成功（角色：' + mCustom + '）');

    await cdp.eval(`window.__FRX_TEST__.uiCmd('restart_prologue')`);
    await sleep(450);
    await cdp.eval(`document.querySelector('[data-ui="start_hanli"]').click()`);
    await sleep(600);
    const mHanli = await cdp.eval(`(() => { const S = window.__FRX_TEST__.raw(); return S && S.people[S.playerUid].isHanLi === true; })()`);
    ok(mHanli, '手机入韩立身真实点按进入正传');
    await cdp.shot('pv2_06_mobile_hanli_prologue_drawer.png');

    ok(cdp.exceptions.length === 0, '全流程 0 JS 异常（' + JSON.stringify(cdp.exceptions) + '）');
    ok(cdp.consoleErrors.length === 0, '全流程 0 console.error');
    console.log('\n✔ 开局卷首 v2 实机专项验收全部通过，共 ' + pass + ' 项断言。');
  } finally {
    if (cdp) cdp.close();
    try { spawn('C:\\Windows\\System32\\taskkill.exe', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' }); } catch (_) {}
    setTimeout(() => { try { fs.rmSync(userDir, { recursive: true, force: true }); } catch (_) {} process.exit(0); }, 500);
  }
})().catch(e => { console.error(e); process.exit(1); });
