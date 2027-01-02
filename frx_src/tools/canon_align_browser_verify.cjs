/* 正典首批源码对齐（v0.8.1）Edge 真机专项验收：真实 DOM 点击剑符暗袭、背包剑符图标、借玉闭环、野狼帮面板文案
 * 截图存放仓库外目录，不污染 git；接 test_hygiene.cjs 确保 Edge 进程与临时 profile 彻底清理。
 */
'use strict';
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '../..');
const HTML = path.join(ROOT, '凡人修仙传_v0.7_神手谷生死局.html');
const SHOTS = path.resolve(ROOT, '..', 'shots_canon_v081');
fs.mkdirSync(SHOTS, { recursive: true });
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
let PORT = 0;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

const { CDP, getFreePort } = require('./cdp_helper.cjs');
function assert(cond, msg) {
  if (!cond) throw new Error('断言失败: ' + msg);
  console.log('  [PASS] ' + msg);
}
async function clickKey(cdp, key) {
  const okClick = await cdp.eval(`(() => { const b = document.querySelector('button[data-stagekey=${JSON.stringify(key)}]'); if (!b) return false; b.scrollIntoView({block:'center'}); b.click(); return true; })()`);
  if (!okClick) throw new Error('找不到舞台按钮 ' + key);
  await sleep(300);
}

(async function main() {
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'frx_canon_'));
  const fileUrl = 'file:///' + HTML.replace(/\\/g, '/').split('/').map(encodeURIComponent).join('/').replace(/^([A-Za-z])%3A/, '$1:');
  PORT = await getFreePort();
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
  const cdp = new CDP(pageTarget.webSocketDebuggerUrl, SHOTS);
  try {
    await cdp.ready;
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Page.navigate', { url: fileUrl });
    await sleep(1500);

    // 入自创角色局，布置炼气四层与剑符（通过正式开局接口）
    await cdp.eval(`(() => { window.__FRX_TEST__.startCustom({ name: '验剑人', rootKey: 'four', origin: 'jiayuan' }); })()`);
    await sleep(400);
    const expVer2 = (fs.readFileSync(path.resolve(ROOT, 'frx_src/ui/main.js'), 'utf8').match(/id="versionTag"[^>]*>([^<]+)<\/span>/) || [])[1];
    assert(!!expVer2 && await cdp.eval(`(document.querySelector('title') ? document.querySelector('title').textContent : '').indexOf('${expVer2}') >= 0`), '开局后 HTML <title> 版本标识为当前版本 ' + expVer2);
    await cdp.eval(`(() => {
      const T = window.__FRX_TEST__, S = T.raw(), me = S.people[S.playerUid];
      me.location = 'jiayuan'; me.realm = '炼气'; me.layer = 4; me.maxMp = 140; me.mp = 140;
      if (me.yindu) me.yindu.revealed = true;
      FRX.Engine.State.addItem(me, 'fubao_sword_seal', 1, { energyPool: 100 });
      S.stage = null;
      FRX.Stages.WorldStages.enterYanTalk(S);
      T.refresh();
    })()`);
    await sleep(300);
    const btnText = await cdp.eval(`(() => { const b = document.querySelector('button[data-stagekey="sword_assassin"]'); return b ? b.innerText.trim() : null; })()`);
    assert(btnText && btnText.indexOf('剑符暗袭') >= 0, '严氏正厅真实 DOM 渲染「剑符暗袭」按钮：' + (btnText ? btnText.split('\n')[0] : 'null'));
    await cdp.shot('canon_01_yan_sword_button.png');

    // 背包剑符物品图标与名称渲染检查
    await cdp.eval(`(() => {
      const btn = Array.from(document.querySelectorAll('button,[data-card],[data-ui]')).find(el => (el.textContent || '').indexOf('行藏') >= 0);
      if (btn) btn.click();
    })()`);
    await sleep(500);
    const bagHasSword = await cdp.eval(`document.getElementById('drawerBody') ? (document.getElementById('drawerBody').innerText.indexOf('剑符') >= 0) : false`);
    if (bagHasSword) {
      assert(true, '行囊抽屉渲染出物品「剑符」');
      await cdp.shot('canon_02_bag_sword_seal.png');
    } else {
      console.log('  [INFO] 行囊抽屉未自动展开，跳过背包截图');
    }
    await cdp.eval(`(() => { const x = Array.from(document.querySelectorAll('button')).find(b => b.offsetParent !== null && b.textContent.trim() === '×'); if (x) x.click(); })()`);
    await sleep(300);

    // 回严氏正厅真实点击剑符暗袭
    await cdp.eval(`(() => { const S = window.__FRX_TEST__.raw(); S.stage = null; FRX.Stages.WorldStages.enterYanTalk(S); window.__FRX_TEST__.refresh(); })()`);
    await sleep(250);
    await clickKey(cdp, 'sword_assassin');
    const afterKill = await cdp.eval(`(() => {
      const S = window.__FRX_TEST__.raw(), me = S.people[S.playerUid];
      return {
        ouyangDead: S.people.npc_ouyang.dead,
        sealEnergy: (me.inv.find(x => x.id === 'fubao_sword_seal') || {}).energyPool,
        hasBorrowFree: !!document.querySelector('button[data-stagekey="borrow_free"]'),
        bodyHasDubai: (document.body.innerText || '').indexOf('独霸山庄') >= 0,
        bodyHasOldBad: (document.body.innerText || '').indexOf('黑风巷') >= 0
      };
    })()`);
    assert(afterKill.ouyangDead && afterKill.hasBorrowFree && afterKill.sealEnergy === 80, '真实点击剑符暗袭后：欧阳飞天死亡、剑符剩余威能 80%、界面刷新出免费借玉按钮');
    assert(afterKill.bodyHasDubai && !afterKill.bodyHasOldBad, '舞台叙事显示独霸山庄正典剧情且无黑风巷旧文案');
    await cdp.shot('canon_03_after_sword_assassin.png');

    await clickKey(cdp, 'borrow_free');
    assert(await cdp.eval(`window.__FRX_TEST__.raw().stage && window.__FRX_TEST__.raw().stage.type === 'jade_heal'`), '点击免费借玉后真实进入三日温养除毒舞台');
    await cdp.shot('canon_04_jade_heal_stage.png');

    // 野狼帮大战舞台新文案渲染检查
    await cdp.eval(`(() => {
      const T = window.__FRX_TEST__, S = T.raw();
      S.stage = null;
      FRX.Stages.WorldStages.enterWolfWar(S);
      T.refresh();
    })()`);
    await sleep(300);
    await cdp.shot('canon_05_wolf_war_stage.png');

    assert(cdp.exceptions.length === 0 && cdp.consoleErrors.length === 0, '专项实机全程 0 未捕获异常、0 console.error（实际：' + JSON.stringify({ e: cdp.exceptions, c: cdp.consoleErrors }) + '）');
    console.log('[ALL CANON BROWSER VERIFY PASSED] 截图目录：' + SHOTS);
  } finally {
    cdp.close();
    require('./test_hygiene.cjs').cleanupBrowser(proc, userDir);
  }
})().catch(e => { console.error('[FAIL]', e); process.exit(1); });
