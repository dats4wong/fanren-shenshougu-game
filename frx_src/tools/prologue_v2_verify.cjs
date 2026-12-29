const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9386;
const HTML = path.resolve(__dirname, '..', '..', '凡人修仙传_v0.7_神手谷生死局.html');
const SHOTS = path.resolve(__dirname, '..', '..', 'shots_prologue_v5');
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
    await this.eval("(() => { const z = document.getElementById('toastZone'); if (z) z.innerHTML = ''; window.scrollTo(0, 0); return true; })()");
    await sleep(180);
    const r = await this.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(SHOTS, name), Buffer.from(r.data, 'base64'));
    console.log('  [PNG] ' + name);
  }
  close() { try { this.ws.close(); } catch (_) {} }
}
let pass = 0;
function ok(cond, msg) { if (!cond) throw new Error('实机断言失败: ' + msg); pass++; console.log('  [PASS] ' + msg); }

// 二次自检几何测量表达式（对应 design-master 一致性 / game-forge CDP 验收模板）
const measureExpr = `(() => {
  const r = (el) => { const b = el.getBoundingClientRect(); return { left:+b.left.toFixed(1), right:+b.right.toFixed(1), top:+b.top.toFixed(1), bottom:+b.bottom.toFixed(1), w:+b.width.toFixed(1), h:+b.height.toFixed(1) }; };
  const btn1 = document.querySelector('[data-ui="start_hanli"]');
  const toggle = document.querySelector('[data-ui="toggle_custom"]');
  const main = document.querySelector('.pv5-main');
  const fold = document.querySelector('.saves-fold');
  const kv = document.querySelector('.pv5-hero-img');
  const hero = document.querySelector('.pv5-hero');
  const mr = r(main);
  const b1 = r(btn1), tg = r(toggle), fr = r(fold);
  const ir = r(kv), hr = r(hero);
  const nw = kv.naturalWidth || 1920, nh = kv.naturalHeight || 1080;
  const scale = Math.max(ir.w / nw, ir.h / nh);
  const sw = nw * scale, sh = nh * scale;
  const opx = window.innerWidth <= 860 ? 0.62 : 0.12;
  const offX = (ir.w - sw) * opx;
  const bottleLeftScreen = ir.left + (0.305 * sw) + offX;
  const bottleRightScreen = ir.left + (0.37 * sw) + offX;
  const customOpen = document.querySelector('.origin-card.custom').classList.contains('is-open');
  let formRightMax = null;
  if (customOpen) {
    const els = ['#customName', '#customRoot', '#customOrigin', '[data-ui="start_custom"]'].map(s => r(document.querySelector(s)));
    formRightMax = Math.max.apply(null, els.map(e => e.right));
  }
  return {
    sw: document.documentElement.scrollWidth, vw: window.innerWidth, vh: window.innerHeight,
    main: mr, b1, tg, fold: fr,
    centerOffsetY: +(((mr.top + mr.bottom) / 2) - window.innerHeight / 2).toFixed(1),
    gridRightDiff: +Math.max(Math.abs(b1.right - tg.right), Math.abs(b1.right - fr.right), Math.abs(tg.right - fr.right)).toFixed(1),
    gridLeftDiff: +Math.max(Math.abs(b1.left - tg.left), Math.abs(b1.left - fr.left), Math.abs(tg.left - fr.left)).toFixed(1),
    bottleLeftScreen: +bottleLeftScreen.toFixed(1), bottleRightScreen: +bottleRightScreen.toFixed(1),
    gapToBottle: +(bottleLeftScreen - mr.right).toFixed(1),
    kvLoaded: !!(kv && kv.complete && kv.naturalWidth > 0),
    kvW: Math.round(hr.w),
    oldPortraits: document.querySelectorAll('.oc-portrait, .pv4-hero-glow, .pv4-title-seal, .ct-seal, .sf-seal, .oc-tags').length,
    panelClosedByDefault: !document.querySelector('.origin-card.custom').classList.contains('is-open'),
    hasBanner: !!document.querySelector('.rookie-banner'),
    customOpen, formRightMax, formRightDiff: customOpen ? +(formRightMax - b1.right).toFixed(1) : 0,
    customBtn: r(document.querySelector('[data-ui="start_custom"]')),
    formControlsFit: customOpen ? ['#customName', '#customRoot', '#customOrigin'].every(s => { const c = r(document.querySelector(s)); return c.left >= mr.left - 0.5 && c.right <= mr.right + 0.5 && c.right > c.left + 120; }) : true
  };
})()`;

(async () => {
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), '_tmp_pv5_'));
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

    const deskSizes = [
      { w: 1920, h: 1080, tag: '1920x1080' },
      { w: 1440, h: 900, tag: '1440x900' },
      { w: 1366, h: 768, tag: '1366x768' },
      { w: 1280, h: 720, tag: '1280x720' }
    ];
    for (const sz of deskSizes) {
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: sz.w, height: sz.h, deviceScaleFactor: 1, mobile: false });
      await sleep(380);
      const d = await cdp.eval(measureExpr);
      ok(d.sw <= d.vw + 1, sz.tag + ' 无横向溢出');
      ok(d.kvLoaded && d.kvW === sz.w, sz.tag + ' 主视觉整幅铺满加载正常');
      ok(d.oldPortraits === 0 && d.hasBanner && d.panelClosedByDefault, sz.tag + ' 无贴纸印章/旧立绘残留，命格面板默认收起');
      ok(Math.abs(d.centerOffsetY) <= 12 && d.main.top >= 24, sz.tag + ' 左栏整体自适应垂直居中（中心偏移 ' + d.centerOffsetY + 'px，顶部留白 ' + Math.round(d.main.top) + 'px）');
      ok(d.gridRightDiff <= 1.5 && d.gridLeftDiff <= 1.5, sz.tag + ' 主按钮/自创入口/存档行左右栅格严对齐（误差 ' + d.gridRightDiff + '/' + d.gridLeftDiff + 'px）');
      ok(d.gapToBottle >= 8, sz.tag + ' 左栏完全不遮挡小绿瓶（栏右缘距瓶左缘净距 ' + d.gapToBottle + 'px）');
      ok(d.b1.bottom <= sz.h && d.tg.bottom <= sz.h && d.b1.h >= 44, sz.tag + ' 主按钮与自创入口首屏可见且高度达标（主按钮底 ' + Math.round(d.b1.bottom) + '）');
      await cdp.shot('v5_' + sz.tag + '_default.png');
    }

    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await sleep(300);
    await cdp.eval(`document.querySelector('[data-ui="toggle_custom"]').click()`);
    await sleep(340);
    const dOpen = await cdp.eval(measureExpr);
    ok(dOpen.customOpen, '点击命签入口后左侧原地展开命格表单');
    ok(dOpen.formControlsFit && Math.abs(dOpen.formRightDiff) <= 1.5, '展开态姓名/灵根/落点输入框与提交按钮右边界与主按钮严对齐（偏差 ' + dOpen.formRightDiff + 'px）');
    ok(Math.abs(dOpen.centerOffsetY) <= 12 && dOpen.customBtn.bottom <= 900 && dOpen.main.top >= 24, '展开态整列仍垂直居中且一屏完整显示（中心偏移 ' + dOpen.centerOffsetY + 'px，提交按钮底 ' + Math.round(dOpen.customBtn.bottom) + '）');
    ok(dOpen.gapToBottle >= 8, '展开态左栏依然不遮挡小绿瓶（净距 ' + dOpen.gapToBottle + 'px）');
    await cdp.eval(`(() => { document.getElementById('customName').value = '韩铁柱'; document.getElementById('customRoot').value = 'four'; document.getElementById('customOrigin').value = 'wuli'; document.querySelector('[data-ui="toggle_custom"]').click(); document.querySelector('[data-ui="toggle_custom"]').click(); return true; })()`);
    ok(await cdp.eval(`document.getElementById('customName').value === '韩铁柱'`), '收起再展开命格面板输入值不丢失（非重绘切换）');
    await cdp.shot('v5_1440x900_custom_open.png');
    await cdp.eval(`document.querySelector('[data-ui="start_custom"]').click()`);
    await sleep(600);
    const customStart = await cdp.eval(`(() => { const S = window.__FRX_TEST__.raw(); return S ? { name: S.people[S.playerUid].name, root: S.people[S.playerUid].rootKey } : null; })()`);
    ok(customStart && customStart.name === '韩铁柱' && customStart.root === 'four', '桌面自创表单真实生效（姓名韩铁柱、四灵根预设进入世界）');

    await cdp.eval(`window.__FRX_TEST__.uiCmd('restart_prologue')`);
    await sleep(500);
    ok(await cdp.eval(`!!document.querySelector('[data-ui="start_hanli"]')`), 'restart_prologue 正常回到新卷首');

    for (const msz of [{ w: 390, h: 844, tag: '390x844' }, { w: 375, h: 667, tag: '375x667' }]) {
      await cdp.eval(`(() => { if (!document.querySelector('.pv5-main')) window.__FRX_TEST__.uiCmd('restart_prologue'); return true; })()`);
      await sleep(400);
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: msz.w, height: msz.h, deviceScaleFactor: 2, mobile: true });
      await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      await sleep(420);
      const m = await cdp.eval(measureExpr);
      ok(m.sw <= m.vw + 1, '手机 ' + msz.tag + ' 无横向溢出');
      ok(m.b1.top >= 0 && m.b1.bottom <= msz.h, '手机 ' + msz.tag + ' 首屏完整看到「入韩立身」按钮（top=' + Math.round(m.b1.top) + ', bottom=' + Math.round(m.b1.bottom) + '）');
      ok(m.b1.w >= 300 && m.b1.h >= 44, '手机 ' + msz.tag + ' 主按钮宽 ' + Math.round(m.b1.w) + ' ≥ 300、高 ' + Math.round(m.b1.h) + ' ≥ 44');
      ok(m.gridRightDiff <= 1.5, '手机 ' + msz.tag + ' 按钮/入口/存档左右栅格对齐（误差 ' + m.gridRightDiff + 'px）');
      await cdp.shot('v5_mobile_' + msz.tag + '.png');
      if (msz.w === 390) {
        await cdp.eval(`document.querySelector('[data-ui="toggle_custom"]').click()`);
        await sleep(340);
        const mOpen = await cdp.eval(measureExpr);
        ok(mOpen.formControlsFit, '手机展开态表单控件在左栏栅格内不溢出');
        await cdp.eval(`document.querySelector('.origin-card.custom').scrollIntoView({ block: 'center', behavior: 'instant' })`);
        await sleep(220);
        await cdp.shot('v5_mobile_390x844_custom_open.png');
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
      }
    }

    ok(cdp.exceptions.length === 0, '全流程 0 JS 异常（' + JSON.stringify(cdp.exceptions) + '）');
    ok(cdp.consoleErrors.length === 0, '全流程 0 console.error');
    console.log('\n✔ 开局卷首 v5 二次自检专项验收全部通过，共 ' + pass + ' 项断言。');
  } finally {
    if (cdp) cdp.close();
    try { spawn('C:\\Windows\\System32\\taskkill.exe', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' }); } catch (_) {}
    setTimeout(() => { try { fs.rmSync(userDir, { recursive: true, force: true }); } catch (_) {} process.exit(0); }, 500);
  }
})().catch(e => { console.error(e); process.exit(1); });
