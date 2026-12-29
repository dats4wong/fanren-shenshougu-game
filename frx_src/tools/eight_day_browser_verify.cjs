/* 神手谷八日程 · 实机浏览器全流程验收（CDP 真实 DOM .click()，非模拟点击函数）
 * 运行：node frx_src/tools/eight_day_browser_verify.cjs
 */
'use strict';
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '../..');
const HTML = path.join(ROOT, '凡人修仙传_v0.7_神手谷生死局.html');
const SHOTS = path.resolve(__dirname, '../../shots_eight_day');
fs.mkdirSync(SHOTS, { recursive: true });
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9462;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

class CDP {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0; this.pending = new Map();
    this.exceptions = [];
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
    await sleep(220);
    const r = await this.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(SHOTS, name), Buffer.from(r.data, 'base64'));
  }
  close() { try { this.ws.close(); } catch (_) {} }
}

let passed = 0;
function assert(cond, msg) {
  if (!cond) throw new Error('断言失败: ' + msg);
  passed++;
  console.log('  [PASS] ' + msg);
}

async function clickEl(cdp, sel, label, optional = false) {
  const info = await cdp.eval(`(() => {
    const el = document.querySelector(${JSON.stringify(sel)});
    if (!el) return { ok: false };
    if (el.disabled) return { ok: false, disabled: true };
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    el.click();
    return { ok: true, text: (el.innerText || '').trim().replace(/\\s+/g, ' ').slice(0, 44) };
  })()`);
  if (!info.ok) {
    if (optional) { console.log('  [可选跳过] ' + (label || sel)); return false; }
    throw new Error('找不到或不可点击: [' + label + '] ' + sel + (info.disabled ? ' (disabled)' : ''));
  }
  await sleep(300);
  console.log('  [点击] ' + (label || sel) + ' -> ' + info.text);
  return true;
}

async function main() {
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'frx_8d_'));
  const fileUrl = 'file:///' + HTML.replace(/\\/g, '/').split('/').map(encodeURIComponent).join('/').replace(/^([A-Za-z])%3A/, '$1:');
  const proc = spawn(EDGE, ['--headless=new', '--disable-gpu', '--no-sandbox', '--remote-debugging-port=' + PORT, '--user-data-dir=' + userDir, '--window-size=1440,900', 'about:blank'], { stdio: 'ignore' });
  require('./test_hygiene.cjs').registerBrowserCleanup(proc, userDir);

  let cdp = null;
  try {
    let target = null;
    for (let i = 0; i < 60; i++) {
      try {
        const res = await fetch('http://127.0.0.1:' + PORT + '/json/list');
        const list = await res.json();
        target = list.find(t => t.type === 'page');
        if (target) break;
      } catch (_) {}
      await sleep(250);
    }
    cdp = new CDP(target.webSocketDebuggerUrl);
    await cdp.ready;
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Page.navigate', { url: fileUrl });
    await sleep(1600);

    // 开局与前情册考据
    await clickEl(cdp, '[data-ui="start_hanli"]', '进入韩立正传');
    const p1Text = await cdp.eval(`document.querySelector('.origin-book') ? document.querySelector('.origin-book').innerText : ''`);
    assert(p1Text.includes('十岁') && p1Text.includes('二愣子') && !p1Text.includes('七岁'), '前情册第 1 页实机显示十岁离乡且无七岁错字');
    await clickEl(cdp, '[data-fact="originNext"]', '前情册第 2 页');
    const p2Text = await cdp.eval(`document.querySelector('.origin-book').innerText`);
    assert(p2Text.includes('落选者的出路') && p2Text.includes('热馒头') && p2Text.includes('炼药童子'), '前情册第 2 页显示张铁热馒头与墨大夫挑缺原文细节');
    await cdp.shot('eight_01_origin_p2_desktop.png');
    await clickEl(cdp, '[data-fact="originNext"]', '前情册第 3 页');
    await cdp.shot('eight_02_origin_p3_zhangtie.png');
    await clickEl(cdp, '[data-fact="originNext"]', '前情册第 4 页');
    await cdp.shot('eight_03_origin_p4_intro8.png');
    await clickEl(cdp, '.origin-book [data-fact="originClose"]', '合上前情册');

    // 主界面八日程横卷
    assert(await cdp.eval(`!!document.querySelector('.eight-day-card') && document.querySelector('.eight-day-card').innerText.includes('第一天')`), '合上小册后主界面出现八日程横卷且当前为第一天');
    await cdp.shot('eight_04_main_day1_desktop.png');
    await clickEl(cdp, '.eight-day-card [data-code="toggle_expand"]', '展开主界面八日程细览');
    assert(await cdp.eval(`!document.querySelector('.eight-day-card.is-compact') && document.querySelector('.eight-day-card').innerText.includes('安心盘一遍自己的行藏')`), '主界面横签点「细览」可展开完整八天日签链与考据详情');
    await cdp.shot('eight_04b_main_day1_expanded.png');
    await clickEl(cdp, '.eight-day-card [data-code="toggle_expand"]', '收回细览保持紧凑');
    assert(await cdp.eval(`!!document.querySelector('.eight-day-card.is-compact')`), '收回细览后恢复紧凑横签');

    // 第 1 天：主卡按钮打开行藏
    await clickEl(cdp, '.eight-day-card [data-fact="sevenDo"][data-code="open_cur"]', '第 1 天：现在去盘家底');
    assert(await cdp.eval(`!!document.querySelector('.eight-drawer-strip.is-done') && document.getElementById('drawerBody').innerText.length > 0`), '第 1 天：打开行藏抽屉自动完成并在抽屉顶部亮出已达成勾');
    await cdp.shot('eight_05_day1_bag_done.png');

    // 串联到第 2 天：抽屉内点「明日：种药草」直达药田
    await clickEl(cdp, '.eight-drawer-strip [data-fact="sevenNext"]', '抽屉小条：明日去种药草');
    assert(await cdp.eval(`!!document.querySelector('.eight-drawer-strip') && document.querySelector('.eight-drawer-strip').dataset.eightDay === '2' && !document.querySelector('.eight-drawer-strip').classList.contains('is-done')`), '第 2 天：无缝直达药田抽屉，顶部显示未完成的第 2 天体验小条');
    await cdp.shot('eight_06_day2_farm_todo.png');
    await clickEl(cdp, '.eight-drawer-strip [data-code="farm_water"]', '第 2 天：帮苗畦浇水');
    const farmCheck = await cdp.eval(`(() => {
      const strip = document.querySelector('.eight-drawer-strip');
      const body = document.getElementById('drawerBody');
      const relay = document.querySelector('.drawer-relay');
      const b = body.getBoundingClientRect(), r = relay ? relay.getBoundingClientRect() : null;
      return { done: strip.classList.contains('is-done'), txt: strip.innerText, bodyBottom: b.bottom, relayTop: r ? r.top : 99999 };
    })()`);
    assert(farmCheck.done && farmCheck.txt.includes('第二天已达成'), '第 2 天：浇水后抽屉小条实时变绿勾（无需重开抽屉）');
    assert(farmCheck.bodyBottom <= farmCheck.relayTop + 1, `第 2 天：药田正文 bottom(${Math.round(farmCheck.bodyBottom)}) 不压底部浮条 relayTop(${Math.round(farmCheck.relayTop)})`);
    await cdp.shot('eight_07_day2_farm_done.png');

    // 第 3 天：差事榜
    await clickEl(cdp, '.eight-drawer-strip [data-fact="sevenNext"]', '去第 3 天差事榜');
    assert(await cdp.eval(`document.querySelector('.eight-drawer-strip') && document.querySelector('.eight-drawer-strip').dataset.eightDay === '3' && document.querySelector('.eight-drawer-strip').classList.contains('is-done')`), '第 3 天：直达差事榜抽屉并自动识别「了解差事榜」达成');
    await cdp.shot('eight_08_day3_jobs.png');

    // 第 4 天：武艺外功
    await clickEl(cdp, '.eight-drawer-strip [data-fact="sevenNext"]', '去第 4 天武艺');
    assert(await cdp.eval(`document.querySelector('.eight-drawer-strip') && document.querySelector('.eight-drawer-strip').dataset.eightDay === '4' && document.getElementById('drawerBody').innerText.includes('外门拳脚')`), '第 4 天：自动切到修炼抽屉的武艺页并显示第 4 天小条');
    await cdp.shot('eight_09_day4_martial.png');
    // 用场边观摩或 4 两求学均可
    const learned = await clickEl(cdp, '.eight-drawer-strip [data-code="martial_learn"]', '花 4 两学外门拳脚', true);
    if (!learned) await clickEl(cdp, '.eight-drawer-strip [data-code="martial_watch"]', '场边观摩把式');
    assert(await cdp.eval(`document.querySelector('.eight-drawer-strip').classList.contains('is-done')`), '第 4 天：学武或观摩后小条判定达成');

    // 第 5 天：仙法静修
    await clickEl(cdp, '.eight-drawer-strip [data-fact="sevenNext"]', '去第 5 天静修炼丹');
    assert(await cdp.eval(`document.querySelector('.eight-drawer-strip') && document.querySelector('.eight-drawer-strip').dataset.eightDay === '5' && document.getElementById('drawerBody').innerText.includes('丹炉')`), '第 5 天：自动切回仙法页并展示丹炉内容');
    await clickEl(cdp, '.eight-drawer-strip [data-code="cult_one"]', '第 5 天：在蒲团苦修一日');
    assert(await cdp.eval(`document.querySelector('.eight-drawer-strip').classList.contains('is-done')`), '第 5 天：苦修一日后小条判定达成');
    await cdp.shot('eight_10_day5_cult_done.png');

    // 第 6 天：切到舆图青牛镇 -> 免赶路账或真跑一趟
    await clickEl(cdp, '.eight-drawer-strip [data-fact="sevenNext"]', '去第 6 天山河舆图');
    assert(await cdp.eval(`!document.querySelector('.eight-drawer-strip') && document.querySelector('.eight-day-card').innerText.includes('第六天')`), '第 6 天：自动收起抽屉并摊开山河舆图选中青牛镇');
    await clickEl(cdp, '.eight-day-card [data-code="toggle_expand"]', '展开八日程第 6 天细览');
    const canWalk = await cdp.eval(`(() => { const b = document.querySelector('.eight-day-card [data-code="travel_qn"]'); return !!(b && !b.disabled); })()`);
    if (canWalk) {
      await clickEl(cdp, '.eight-day-card [data-code="travel_qn"]', '步行去青牛镇');
      assert(await cdp.eval(`!!document.querySelector('.eight-drawer-strip') && document.querySelector('.eight-drawer-strip').classList.contains('is-done') && document.getElementById('drawerBody').innerText.includes('回春堂')`), '第 6 天：步行到青牛镇自动领进药铺柜台并判定达成');
      await cdp.shot('eight_11_day6_shop_in_town.png');
    } else {
      assert(await cdp.eval(`(() => { const b = document.querySelector('.eight-day-card button[disabled]'); return !!(b && b.innerText.includes('盘缠还差')); })()`), '第 6 天：路费不足时赶路按钮实色置灰并写明差额');
      await clickEl(cdp, '.eight-day-card [data-code="market_ledger"]', '免赶路翻旧行情账');
    }

    // 第 7 天：左近人物 / 识海风声
    const onDrawer = await cdp.eval(`!!document.querySelector('.eight-drawer-strip [data-fact="sevenNext"]')`);
    if (onDrawer) await clickEl(cdp, '.eight-drawer-strip [data-fact="sevenNext"]', '抽屉小条去第 7 天');
    else await clickEl(cdp, '.eight-day-card [data-fact="sevenDo"][data-code="open_cur"]', '主卡去第 7 天左近人物');
    assert(await cdp.eval(`document.querySelector('.eight-drawer-strip') && document.querySelector('.eight-drawer-strip').dataset.eightDay === '7' && document.querySelector('.eight-drawer-strip').classList.contains('is-done')`), '第 7 天：打开左近人物即达成并提示可去识海看风声');
    await cdp.shot('eight_12_day7_people.png');

    // 第 8 天：小绿瓶探奇
    await clickEl(cdp, '.eight-drawer-strip [data-fact="sevenNext"]', '抽屉小条去第 8 天小绿瓶');
    assert(await cdp.eval(`document.querySelector('.eight-drawer-strip') && document.querySelector('.eight-drawer-strip').dataset.eightDay === '8'`), '第 8 天：打开小绿瓶探奇抽屉出现第 8 天观察任务');
    await cdp.shot('eight_13_day8_bottle_todo.png');
    await clickEl(cdp, '.eight-drawer-strip [data-code="bottle_observe"]', '今夜摆到院中守一宿');
    await clickEl(cdp, '.drawer-close', '关闭抽屉回主界面');
    assert(await cdp.eval(`!!document.querySelector('.eight-day-card.is-finished') && document.querySelector('.eight-day-card.is-finished').innerText.includes('已圆满走完')`), '第 8 天完成后主界面出现八日程结业小横幅');
    await cdp.shot('eight_14_finished_desktop.png');

    // 手册第 4 个 Tab：八日程总表
    await clickEl(cdp, '.nav-menu-btn[data-ui="open_guide"]', '打开左侧手册');
    await clickEl(cdp, '[data-fact="guideTab"][data-tab="eight"]', '切换手册八日程 Tab');
    assert(await cdp.eval(`document.getElementById('drawerBody').innerText.includes('全八天一览') && document.querySelectorAll('#drawerBody .flow-step-card').length === 8`), '手册新增「八日程」Tab 实机渲染全八天卡并可随时重开');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await sleep(600);
    await cdp.shot('eight_15_manual_eight_tab.png');
    await clickEl(cdp, '.drawer-close', '关闭手册');

    // 手机端 390×844 新开局测试
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await sleep(400);
    await cdp.eval(`(() => { window.location.reload(); })()`);
    await sleep(1800);
    await clickEl(cdp, '[data-ui="start_hanli"]', '手机端重新进入韩立');
    await clickEl(cdp, '.drawer-close', '手机合上前情册');
    await cdp.eval(`window.scrollTo(0, 0)`);
    await sleep(250);
    const mInfo = await cdp.eval(`(() => {
      const c = document.querySelector('.eight-day-card');
      const r = c.getBoundingClientRect();
      return { sw: document.documentElement.scrollWidth, vw: window.innerWidth, cardW: r.width, cardH: r.height };
    })()`);
    assert(mInfo.sw <= mInfo.vw + 2, `手机 390px 下无横向滚动溢出 (sw=${mInfo.sw}, vw=${mInfo.vw})`);
    assert(mInfo.cardH >= 80 && mInfo.cardH < 260, `手机端八日程紧凑横签高度适中不挤爆首屏 (cardH=${Math.round(mInfo.cardH)}px)`);
    await cdp.shot('eight_16_mobile_day1_390.png');

    await clickEl(cdp, '.eight-day-card [data-fact="sevenDo"][data-code="open_cur"]', '手机端第 1 天去行藏');
    await clickEl(cdp, '.eight-drawer-strip [data-fact="sevenNext"]', '手机端去第 2 天药田');
    await cdp.shot('eight_17_mobile_farm_strip_390.png');

    assert(cdp.exceptions.length === 0, '全程 0 未捕获 JS 异常（如有：' + cdp.exceptions.slice(0, 2).join(' | ') + '）');
    console.log(`\n八日程实机浏览器全流程验收全部通过：${passed} 项断言 PASS，截图目录 ${SHOTS}`);
  } finally {
    if (cdp) cdp.close();
    try { proc.kill(); } catch (_) {}
  }
}

main().catch(e => { console.error(e && e.stack || e); process.exit(1); });
