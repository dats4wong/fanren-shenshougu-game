/* v0.9.5 原著来源链打通（loot_lu 实物批次 / 绿煌剑 L1 唯一封存 / 南宫屏假名层防剧透）Edge 实机专项
 * 读取打包 HTML 实机渲染与点击；截图输出仓库外 ../shots_v092 不入库；test_hygiene 清理浏览器。
 */
'use strict';
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '../..');
const HTML = path.join(ROOT, '凡人修仙传_v0.7_神手谷生死局.html');
const SHOTS = path.resolve(ROOT, '..', 'shots_v092');
fs.mkdirSync(SHOTS, { recursive: true });
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9395;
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
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'frx_v092_'));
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
    await sleep(1800);

    const expVer = (fs.readFileSync(path.resolve(ROOT, 'frx_src/ui/main.js'), 'utf8').match(/id="versionTag"[^>]*>([^<]+)<\/span>/) || [])[1];
    const verOk = await cdp.eval(`(document.querySelector('title') ? document.querySelector('title').textContent : '').indexOf('${expVer}') >= 0`);
    assert(verOk, '打包页面 <title> 版本标识与顶栏一致（' + expVer + '）');

    // 后台世界自走确定性推进三链（非手动韩立局）
    const chainRes = await cdp.eval(`(() => {
      window.__FRX_TEST__.startCustom({ name: '越前散修', rootKey: 'four', originNode: 'jiayuan', seed: 12345 });
      const S = window.__FRX_TEST__.raw(), CT = FRX.Engine.CanonTrack, Clock = FRX.Engine.Clock;
      const runToDay = (targetDay) => {
        let guard = 0;
        while (S.day < targetDay && guard++ < 5000) {
          const before = S.day;
          const rep = Clock.advanceDays(S, Math.min(30, targetDay - S.day), { mode: 'sim_canon' });
          if ((rep && rep.stoppedBy) || S.day === before) {
            S.stage = null;
            if (S.day === before) { S.day += 1; FRX.Engine.WorldTick.tickDaily(S, {}); }
          }
        }
      };
      const hl = S.people.npc_hanli;
      runToDay(CT.T_E025 + 40);
      const luGot = hl.zhujiLedger.loot_lu.got;
      const luBagAt25 = (hl.inv.find(x => x.id === 'pill_zhuji' && x.batch === 'loot_lu') || {}).count || 0;
      runToDay(CT.T_E044 + 5);
      runToDay(CT.T_E046 + 50);
      const c = S.world.canonTrack;
      return {
        luGot, lootLuInBag: (hl.inv.find(x => x.id === 'pill_zhuji' && x.batch === 'loot_lu') || {}).count || 0,
        swordInHl: true, swordUsed: (S.world.canonTrack.lvhuangjian || {}).holder || null, swordItem: null, luBagAt25,
        steps: c.steps, fn: c.nangongWan.falseIdentity,
        truth: S.world.canonTruth && S.world.canonTruth.e046_nangong_screen ? S.world.canonTruth.e046_nangong_screen.unlockStage : null,
        hlLayer: hl.layer, hlRealm: hl.realm,
        hlLife: hl.lifeLedger.slice(0, 6).map(x => x.text)
      };
    })()`);
    assert(chainRes.luGot === 2 && chainRes.luBagAt25 === 2, '实机后台结算 E-025：loot_lu 批次筑基丹 2 粒按批次实入韩立背包（非合并计数）');
    assert(chainRes.steps.e044 === true, '实机后台自走 E-044 完整结算（绿煌剑状态持有者记录=' + chainRes.swordUsed + '）');
    assert(chainRes.steps.e046 === true && chainRes.fn && chainRes.fn.aliasName === '南宫屏' && chainRes.fn.claimedRelation.indexOf('堂妹') >= 0 && chainRes.truth === 'post_363_archive', '实机后台结算 E-046：假名「南宫屏」挂堂妹层，真相封存于 post_363_archive（韩立现炼气 ' + chainRes.hlLayer + ' 层）');
    const allLife = await cdp.eval(`window.__FRX_TEST__.raw().people.npc_hanli.lifeLedger.map(x => x.text).join(String.fromCharCode(10))`);
    const screenLines = allLife.split(String.fromCharCode(10)).filter(x => x.indexOf('南宫屏') >= 0);
    assert(screenLines.length > 0 && !/实为|本人就是|化名南宫屏|假扮/.test(screenLines.join(' ')), '韩立个人生平日志只记「南宫婉堂妹南宫屏」表层认知，无同人真相泄露');

    // 把真实链路产出转给玩家，验证玩家可见修炼抽屉与行囊表现
    await cdp.eval(`(() => {
      const S = window.__FRX_TEST__.raw(), St = FRX.Engine.State, me = S.people[S.playerUid], hl = S.people.npc_hanli;
      me.realm = '炼气'; me.layer = 13; me.subStage = '圆满'; me.danZha = 0;
      const z = hl.inv.find(x => x.id === 'pill_zhuji' && x.batch === 'loot_lu');
      if (z) { hl.inv = hl.inv.filter(x => x !== z); St.addItem(me, 'pill_zhuji', 2, { batch: 'loot_lu' }); }
      St.addItem(me, 'fabao_lvhuangjian', 1, { quiet: true });
      const mySw = me.inv.find(x => x.id === 'fabao_lvhuangjian'); if (mySw) { mySw.sealed = true; mySw.sourceEvent = 'E-044'; }
      St.grantZhujiPill(S, me, 2, 'sect_grant');
      St.grantZhujiPill(S, me, 4, 'unknown_4th');
      hl.realm = S.people.npc_hanli.realm; // 保持后台真实境界
      S.flags.cultivateTab = 'xiuxian';
      window.__FRX_TEST__.refresh();
      const b = document.querySelector('.nav-col [data-card="cultivate"]') || Array.from(document.querySelectorAll('button')).find(x => x.textContent.indexOf('修炼') >= 0 && x.closest('.nav-col'));
      if (b) b.click();
    })()`);
    await sleep(600);
    const zhujiUi = await cdp.eval(`(() => {
      const box = document.querySelector('[data-testid="zhujiBox"]');
      if (!box) return { found: false };
      box.scrollIntoView({ block: 'center' });
      return { found: true, text: box.innerText };
    })()`);
    assert(zhujiUi.found && zhujiUi.text.indexOf('陆师兄缴获') >= 0 && zhujiUi.text.indexOf('正典待核第4粒') >= 0, '修炼抽屉筑基明账展示「陆师兄缴获」批次与「正典待核第4粒」来源标注');
    await cdp.shot('v092_01_zhuji_loot_lu_batches.png');

    await cdp.eval(`(() => {
      const b = document.querySelector('.nav-col [data-card="bag"]') || document.querySelector('[data-ui="open_bag"]') || Array.from(document.querySelectorAll('button')).find(x => x.textContent.indexOf('行囊') >= 0 && x.closest('.nav-col'));
      if (b) b.click();
    })()`);
    await sleep(600);
    await cdp.eval(`(() => {
      const all = Array.from(document.querySelectorAll('#drawerBody button'));
      const tab = all.find(b => b.offsetParent !== null && (b.textContent.trim() === '法宝器物' || b.textContent.trim() === '法宝' || b.textContent.trim().indexOf('全部') === 0));
      if (tab) tab.click();
    })()`);
    await sleep(300);
    const bagUi = await cdp.eval(`(() => {
      const body = document.getElementById('drawerBody');
      const rows = Array.from(body.querySelectorAll('.item-row'));
      const fRow = rows.find(r => r.innerText.indexOf('绿煌剑') >= 0);
      let btnDisabled = false, btnTxt = '';
      if (fRow) {
        fRow.scrollIntoView({ block: 'center' });
        const b = Array.from(fRow.querySelectorAll('button')).find(x => x.textContent.indexOf('封存待结丹') >= 0);
        if (b) { btnDisabled = b.disabled; btnTxt = b.textContent.trim(); }
      }
      const zRow = rows.find(r => { const nm = r.querySelector('.ir-name'); return nm && nm.textContent.indexOf('筑基丹') >= 0; }); return { fFound: !!fRow, btnDisabled, btnTxt, txt: fRow ? fRow.innerText : '', zName: zRow ? zRow.querySelector('.ir-name').textContent.trim() : '' };
    })()`);
    assert(bagUi.fFound && bagUi.btnDisabled && bagUi.txt.indexOf('筑基期尚无炼化法宝之能') >= 0, '行囊绿煌剑实物展示「封存待结丹」灰钮与原典权限拦截（非商店货、不可驱使）');
    assert(bagUi.zName.indexOf('筑基丹') >= 0 && bagUi.zName.indexOf('undefined') < 0, '行囊筑基丹行品名完整显示「筑基丹」（无空白/undefined 标题）实际=' + bagUi.zName);
    await cdp.shot('v092_02_bag_lvhuangjian_sealed.png');

    // 玩家可见日志/手札不泄露南宫屏真相
    await cdp.eval(`(() => {
      window.__FRX_TEST__.refresh();
      const b = document.querySelector('[data-ui="open_journal_rumor"]') || document.querySelector('[data-ui="open_journal"]');
      if (b) b.click();
    })()`);
    await sleep(500);
    const journalCheck = await cdp.eval(`(() => {
      const d = document.getElementById('drawerBody');
      const txt = (d ? d.innerText : '') + '\\n' + document.body.innerText;
      return { hasDrawer: !!d, leak: txt.indexOf('南宫婉本人') >= 0 || txt.indexOf('实为南宫婉') >= 0 || txt.indexOf('化名南宫屏') >= 0 || txt.indexOf('堂妹身份是假') >= 0, sample: txt.slice(0, 180) };
    })()`);
    assert(journalCheck.hasDrawer && !journalCheck.leak, '玩家手札/听闻录界面全文 0 泄露「南宫屏实为南宫婉本人」真相');
    await cdp.shot('v092_03_journal_no_truth_spoiler.png');

    // 手机端 390×844 筑基抽屉与法宝行囊无横向溢出
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await sleep(1200);
    await cdp.eval(`(() => {
      const b = document.querySelector('.nav-col [data-card="cultivate"]') || Array.from(document.querySelectorAll('button')).find(x => x.textContent.indexOf('修炼') >= 0 && x.closest('.nav-col'));
      if (b) b.click();
      const box = document.querySelector('[data-testid="zhujiBox"]');
      if (box) box.scrollIntoView({ block: 'center' });
    })()`);
    await sleep(500);
    await cdp.shot('v092_04_mobile_zhuji_390.png');

    assert(cdp.exceptions.length === 0 && cdp.consoleErrors.length === 0, 'v0.9.5 实机全程 0 未捕获异常、0 console.error（' + JSON.stringify({ e: cdp.exceptions, c: cdp.consoleErrors }) + '）');
    console.log(`\n[ALL CANON SOURCES UI VERIFY PASSED] 共 ${passCount} 项实机断言通过，截图目录：${SHOTS}`);
  } finally {
    cdp.close();
    require('./test_hygiene.cjs').cleanupBrowser(proc, userDir);
    setTimeout(() => process.exit(0), 200);
  }
})().catch(e => { console.error(e && e.stack || e); process.exit(1); });
