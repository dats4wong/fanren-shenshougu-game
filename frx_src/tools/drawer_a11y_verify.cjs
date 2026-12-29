/* Skill 二次梳理验收：前情册翻页可达性（elementFromPoint 命中 + 真实鼠标坐标点击连续翻页）+ 小字对比度令牌收口 */
'use strict';
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '../..');
const HTML = path.join(ROOT, '凡人修仙传_v0.7_神手谷生死局.html');
const SHOTS = path.join(ROOT, 'shots_skill_fix');
fs.mkdirSync(SHOTS, { recursive: true });
const EDGE = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';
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
    await sleep(320);
    const r = await this.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(SHOTS, name), Buffer.from(r.data, 'base64'));
    console.log('  [PNG] ' + name);
  }
  async mouseClickAt(x, y) {
    await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await this.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await this.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  }
  close() { try { this.ws.close(); } catch (_) {} }
}

// 浏览器端对比度工具：解析 solid 与 linear-gradient 背景，避免把深底白字误报为低对比
const CONTRAST_FN = `
window.__contrastOf = function(el) {
  function parseColor(s) {
    if (!s) return null;
    const m = s.match(/rgba?\\(([^)]+)\\)/);
    if (!m) return null;
    const p = m[1].split(',').map(x => parseFloat(x));
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  }
  function gradStops(s) {
    if (!s || s.indexOf('linear-gradient') < 0) return [];
    const m = s.match(/linear-gradient\\([^,]+,([\\s\\S]+)\\)/);
    if (!m) return [];
    return (m[1].match(/rgba?\\([^)]+\\)/g) || []).map(parseColor).filter(c => c && c.a > 0.5);
  }
  function lum(c) {
    const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  }
  const fg = parseColor(getComputedStyle(el).color) || { r: 0, g: 0, b: 0 };
  let node = el, bgs = [];
  while (node && node !== document.documentElement) {
    const cs = getComputedStyle(node);
    const g = gradStops(cs.backgroundImage);
    if (g.length) { bgs = g; break; }
    const bc = parseColor(cs.backgroundColor);
    if (bc && bc.a > 0.85) { bgs = [bc]; break; }
    node = node.parentElement;
  }
  if (!bgs.length) bgs = [{ r: 246, g: 240, b: 226 }];
  const l1 = lum(fg);
  const ratios = bgs.map(b => { const l2 = lum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); });
  return Math.min.apply(null, ratios);
};
`;

const PROBE_BTN = (sel) => `(() => {
  const b = document.querySelector(${JSON.stringify(sel)});
  if (!b) return { exists: false };
  const r = b.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const hit = document.elementFromPoint(cx, cy);
  return {
    exists: true, w: r.width, h: r.height, top: Math.round(r.top), bottom: Math.round(r.bottom),
    cx, cy, vh: window.innerHeight, vw: window.innerWidth,
    inViewport: r.top >= 0 && r.bottom <= window.innerHeight && r.left >= 0 && r.right <= window.innerWidth,
    hitSelf: !!(hit && (b === hit || b.contains(hit))),
    hitDesc: hit ? (hit.tagName + '.' + String(hit.className).slice(0, 60)) : 'null',
    text: b.innerText.trim()
  };
})()`;

let passN = 0, failN = 0;
function check(cond, msg, extra) {
  if (cond) { passN++; console.log('  [OK] ' + msg); }
  else { failN++; console.log('  [FAIL] ' + msg + (extra !== undefined ? ' :: ' + JSON.stringify(extra) : '')); }
}

async function runViewport(browserPort, label, width, height, mobile) {
  console.log('=== 视口 ' + label + ' (' + width + 'x' + height + ') ===');
  const userDir = path.join(os.tmpdir(), 'frx_a11y_' + label + '_' + Date.now());
  const proc = spawn(EDGE, [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--no-first-run',
    '--remote-debugging-port=' + browserPort, '--user-data-dir=' + userDir,
    '--window-size=' + width + ',' + height, 'about:blank'
  ], { stdio: 'ignore' });
  require('./test_hygiene.cjs').registerBrowserCleanup(proc, userDir);
  let wsUrl = null;
  for (let i = 0; i < 60; i++) {
    try {
      const list = await new Promise((res, rej) => {
        require('http').get('http://127.0.0.1:' + browserPort + '/json/list', r => {
          let d = ''; r.on('data', c => d += c); r.on('end', () => res(JSON.parse(d)));
        }).on('error', rej);
      });
      const pg = list.find(t => t.type === 'page');
      if (pg) { wsUrl = pg.webSocketDebuggerUrl; break; }
    } catch (_) {}
    await sleep(250);
  }
  const cdp = new CDP(wsUrl);
  await cdp.ready;
  try {
    await cdp.send('Runtime.enable');
    await cdp.send('Page.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: mobile });
    await cdp.send('Page.navigate', { url: 'file:///' + HTML.replace(/\\/g, '/') });
    await sleep(1500);
    await cdp.eval(CONTRAST_FN);

    // 1. 开局 P1 小字对比度（自创卡内 .oc-ledger 不存在，先看韩立卡 .oc-ledger 与自创卡 .of-note）
    const prologueContrast = await cdp.eval(`(() => {
      const out = {};
      const pick = (sel) => { const el = document.querySelector(sel); if (el && el.getBoundingClientRect().width > 0) out[sel] = { ratio: +window.__contrastOf(el).toFixed(2), fs: getComputedStyle(el).fontSize }; };
      pick('.hanli-card .oc-ledger span');
      pick('.origin-card .of-note');
      pick('.saves-fold .sf-right');
      return out;
    })()`);
    for (const [k, v] of Object.entries(prologueContrast)) {
      check(v.ratio >= 4.5, label + ' 开局小字对比度 ' + k + ' ratio=' + v.ratio + ' fs=' + v.fs, v);
    }

    // 2. 真点「入韩立身」进入前情册（不 scrollIntoView，模拟真实屏幕位置点击）
    const startPos = await cdp.eval(PROBE_BTN('[data-ui="start_hanli"]'));
    check(startPos.exists && startPos.inViewport && startPos.hitSelf, label + ' 入韩立身按钮首屏可见且命中自身', startPos);
    await cdp.mouseClickAt(startPos.cx, startPos.cy);
    await sleep(650);
    await cdp.eval(CONTRAST_FN);

    // 3. 前情册阅读态断言：底部药田接力条隐藏；翻页按钮无需滚动即可见且 elementFromPoint 命中自身
    const relayInfo = await cdp.eval(`(() => {
      const r = document.querySelector('.drawer-relay-host');
      const inner = document.querySelector('.drawer-relay');
      return { hostDisplay: r ? getComputedStyle(r).display : 'none', hasInner: !!(inner && inner.getBoundingClientRect().height > 0) };
    })()`);
    check(relayInfo.hostDisplay === 'none' && !relayInfo.hasInner, label + ' 前情册阅读态底部细步接力浮条已隐藏', relayInfo);

    const bodyFit = await cdp.eval(`(() => {
      const b = document.getElementById('drawerBody');
      const p = document.getElementById('drawerPanel');
      if (!b || !p) return null;
      const br = b.getBoundingClientRect(), pr = p.getBoundingClientRect();
      return { bodyTop: Math.round(br.top), bodyBottom: Math.round(br.bottom), panelBottom: Math.round(pr.bottom), vh: window.innerHeight, minH: getComputedStyle(b).minHeight };
    })()`);
    check(bodyFit && bodyFit.bodyBottom <= bodyFit.panelBottom + 1 && bodyFit.bodyBottom <= bodyFit.vh + 1, label + ' 抽屉滚动区高度收敛在面板内', bodyFit);

    const totalPages = 4;
    for (let pg = 1; pg <= totalPages; pg++) {
      const pageInfo = await cdp.eval(`(() => {
        const r = document.querySelector('.origin-book .ob-ribbon span:last-child');
        return r ? r.innerText.trim() : '';
      })()`);
      check(pageInfo.indexOf(pg + ' / ' + totalPages) >= 0, label + ' 当前位于第 ' + pg + ' 页 (' + pageInfo + ')');
      if (pg === 1) await cdp.shot('origin_' + label + '_p1.png');

      const sel = pg < totalPages ? '[data-fact="originNext"]' : '[data-fact="originClose"]';
      const info = await cdp.eval(PROBE_BTN(sel));
      check(info.exists && info.inViewport, label + ' 第' + pg + '页翻页/开卷按钮在视口内(无需滚动)', info);
      check(info.hitSelf, label + ' 第' + pg + '页按钮 elementFromPoint 命中自身(' + info.hitDesc + ')', info);
      check(info.h >= 38, label + ' 第' + pg + '页按钮触控高度充足(' + info.h + 'px)');

      // 真实鼠标坐标点击（绝不调用 b.click() 或 scrollIntoView）
      await cdp.mouseClickAt(info.cx, info.cy);
      await sleep(420);
      if (pg === 3) await cdp.shot('origin_' + label + '_before_last_close.png');
    }
    const afterClose = await cdp.eval(`(() => {
      const p = document.getElementById('drawerPanel');
      const open = !!(p && p.getBoundingClientRect().height > 0);
      return { drawerOpen: open, started: !!(window.__FRX_TEST__ && window.__FRX_TEST__.raw && window.__FRX_TEST__.raw().started !== false) };
    })()`);
    check(!afterClose.drawerOpen, label + ' 第4页真点「翻开今日的日子」成功合上小册回主界面', afterClose);

    // 4. 合上小册后主界面指引接手 + 行囊抽屉接力条仍在且不与滚动区重叠
    const bagCheck = await cdp.eval(`(() => {
      window.__FRX_TEST__.drawer('bag', { tab: 'all' });
      window.__FRX_TEST__.refresh();
      const b = document.getElementById('drawerBody');
      const r = document.querySelector('.drawer-relay');
      const br = b.getBoundingClientRect(), rr = r ? r.getBoundingClientRect() : null;
      return { hasRelay: !!(r && rr.height > 0), bodyBottom: Math.round(br.bottom), relayTop: rr ? Math.round(rr.top) : null, noOverlap: !rr || br.bottom <= rr.top + 1 };
    })()`);
    check(bagCheck.hasRelay && bagCheck.noOverlap, label + ' 非阅读态(行囊)接力条正常显示且不与正文滚动区重叠', bagCheck);
    await cdp.shot('bag_relay_' + label + '.png');
    await cdp.eval(`document.querySelectorAll('.drawer-close').forEach(b => b.click()); window.__FRX_TEST__.refresh();`);
    await sleep(250);

    // 5. 主界面小字对比度（手机 Tab 副标、软解锁小注）
    const mainContrast = await cdp.eval(`(() => {
      const out = {};
      const pick = (sel) => { const el = document.querySelector(sel); if (el && el.getBoundingClientRect().width > 0) out[sel] = { ratio: +window.__contrastOf(el).toFixed(2), fs: getComputedStyle(el).fontSize }; };
      pick('.mobile-tabbar .m-tab-btn small');
      pick('.fold-cards summary span');
      return out;
    })()`);
    for (const [k, v] of Object.entries(mainContrast)) {
      check(v.ratio >= 4.5, label + ' 主界面小字对比度 ' + k + ' ratio=' + v.ratio + ' fs=' + v.fs, v);
    }

    check(cdp.exceptions.length === 0, label + ' 运行期间 0 JS 异常', cdp.exceptions);
    check(cdp.consoleErrors.length === 0, label + ' 运行期间 0 console.error', cdp.consoleErrors);
  } finally {
    cdp.close();
    try { proc.kill(); } catch (_) {}
    try { require('child_process').execSync('taskkill /PID ' + proc.pid + ' /T /F', { stdio: 'ignore' }); } catch (_) {}
  }
}

(async () => {
  await runViewport(18241, 'm375x667', 375, 667, true);
  await runViewport(18242, 'm390x844', 390, 844, true);
  await runViewport(18243, 'd1440x900', 1440, 900, false);
  console.log('\n========== 汇总：PASS ' + passN + ' / FAIL ' + failN + ' ==========');
  process.exit(failN ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
