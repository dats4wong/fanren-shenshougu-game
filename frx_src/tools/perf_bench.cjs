/* 单文件性能基准：首屏启动耗时、主界面 60 次重绘+强制排版耗时、药田抽屉连续开关耗时 */
'use strict';
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn } = require('child_process');
const HTML = path.resolve(__dirname, '../../凡人修仙传_v0.7_神手谷生死局.html');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = Number(process.env.PERF_PORT || 9361);
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'frx_perf_'));
  const fileUrl = 'file:///' + HTML.replace(/\\/g, '/').split('/').map(encodeURIComponent).join('/').replace(/^([A-Za-z])%3A/, '$1:');
  const proc = spawn(EDGE, ['--headless=new', '--disable-gpu', '--no-sandbox', '--remote-debugging-port=' + PORT, '--user-data-dir=' + userDir, '--window-size=1440,900', 'about:blank'], { stdio: 'ignore' });
  require('./test_hygiene.cjs').registerBrowserCleanup(proc, userDir);
  let target = null;
  try {
    for (let i = 0; i < 40; i++) {
      await sleep(300);
      try {
        const ts = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();
        target = ts && ts.find(t => t.type === 'page');
        if (target) break;
      } catch (_) {}
    }
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise(r => ws.addEventListener('open', r));
    let id = 0; const pend = new Map();
    ws.addEventListener('message', ev => {
      const m = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString('utf8'));
      if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); }
    });
    const send = (method, params = {}) => new Promise(res => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
    const ev = async expr => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); return r.result && r.result.value; };
    await send('Page.enable');

    const t0 = Date.now();
    await send('Page.navigate', { url: fileUrl });
    let ready = false;
    for (let i = 0; i < 100; i++) {
      await sleep(50);
      ready = await ev('!!(window.__FRX_TEST__ && document.querySelector(".origin-card"))');
      if (ready) break;
    }
    const pageLoadMs = Date.now() - t0;

    const stats = await ev(`(async () => {
      const T = window.__FRX_TEST__;
      T.startHanLi();
      T.uiCmd('close_drawer');
      T.raw().stage = null;
      T.refresh();
      // 预热一轮
      for (let i = 0; i < 5; i++) { T.refresh(); void document.body.offsetHeight; }
      const t1 = performance.now();
      for (let i = 0; i < 60; i++) { T.refresh(); void document.body.offsetHeight; }
      const render60Ms = performance.now() - t1;

      const t2 = performance.now();
      for (let i = 0; i < 20; i++) {
        T.drawer('farm', {});
        void document.getElementById('drawerBody').offsetHeight;
        T.uiCmd('close_drawer');
        void document.body.offsetHeight;
      }
      const farmToggle20Ms = performance.now() - t2;
      return { render60Ms: Math.round(render60Ms * 10) / 10, farmToggle20Ms: Math.round(farmToggle20Ms * 10) / 10 };
    })()`);
    const fileKB = Math.round(fs.statSync(HTML).size / 1024 * 10) / 10;
    const result = { fileKB, pageLoadMs, ...stats, renderAvgMs: Math.round(stats.render60Ms / 60 * 100) / 100 };
    console.log(JSON.stringify(result, null, 2));
    const outArg = process.argv[2];
    if (outArg) fs.writeFileSync(outArg, JSON.stringify(result, null, 2), 'utf8');
    ws.close();
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    try { proc.kill(); } catch (_) {}
  }
})();
