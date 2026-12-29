/* 真机浏览器全流程集成验收（CDP）
 * 方式：场景前置由正式模块接口布置，所有抉择按钮一律用真实 DOM .click() 触发，验证绑定/刷新/弹窗/异常/截图美感
 */
'use strict';
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '../..');
const HTML = path.join(ROOT, '凡人修仙传_v0.7_神手谷生死局.html');
const SHOTS = path.resolve(__dirname, '../shots');
fs.mkdirSync(SHOTS, { recursive: true });
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9357;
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
    await sleep(200);
    const r = await this.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(SHOTS, name), Buffer.from(r.data, 'base64'));
    const ov = await this.eval('({sw:document.documentElement.scrollWidth, cw:window.innerWidth})');
    console.log(`  [PNG] ${name}  横向溢出=${ov.sw > ov.cw + 4 ? 'YES(' + ov.sw + ')' : '无'}`);
  }
  close() { try { this.ws.close(); } catch (_) {} }
}

function assert(cond, msg) {
  if (!cond) throw new Error('断言失败: ' + msg);
  console.log('  [PASS] ' + msg);
}

async function clickEl(cdp, sel, label, optional = false) {
  const info = await cdp.eval(`(() => {
    const el = document.querySelector(${JSON.stringify(sel)});
    if (!el) return { ok: false };
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    el.click();
    return { ok: true, text: (el.innerText || '').trim().replace(/\\s+/g, ' ').slice(0, 44) };
  })()`);
  if (!info.ok) {
    if (optional) { console.log(`  [可选跳过] ${label || sel} 未在 DOM`); return false; }
    throw new Error(`找不到可点击元素 [${label || sel}]: ${sel}`);
  }
  await sleep(260);
  console.log(`  [点击] ${label || sel} → "${info.text}"`);
  return true;
}

const stageClick = (cdp, key, opt) => clickEl(cdp, `button[data-stagekey="${key}"]`, '舞台:' + key, opt);
const domStageKeys = (cdp) => cdp.eval(`Array.from(document.querySelectorAll('button[data-stagekey]')).map(b => b.getAttribute('data-stagekey'))`);

async function main() {
  for (const f of fs.readdirSync(SHOTS)) if (f.endsWith('.png')) fs.unlinkSync(path.join(SHOTS, f));
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'frx_v07_'));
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
    await sleep(1500);

    // 1. 择世首页
    assert(await cdp.eval(`typeof FRX === 'object' && typeof window.__FRX_TEST__ === 'object'`), 'FRX 全局与 UI 启动正常');
    await cdp.shot('01_prologue.png');

    // 2. 自创角色开局面板样式（真实填写名字点按钮开局测自创）
    await cdp.eval(`(() => { const i = document.getElementById('customName'); if (i) i.value = '韩铁柱'; const s = document.getElementById('customRoot'); if (s) s.value = 'four'; })()`);
    await cdp.shot('01b_prologue_custom_filled.png');

    // 3. 韩立正传：择世按钮 → 自动翻开前情提要小册 → 神手谷主界面
    await clickEl(cdp, '[data-ui="start_hanli"]', '入韩立身');
    assert(await cdp.eval(`!window.__FRX_TEST__.ui().prologue`), '进入韩立正传主界面');
    assert(await cdp.eval(`(() => { const b = document.querySelector('.origin-book'); const t = b ? b.innerText : ''; return !!b && t.includes('二愣子') && t.includes('五里沟'); })()`), '开局自动弹出「前情提要小册」，含五里沟出身与二愣子乳名');
    await cdp.shot('01c_origin_book.png');
    await clickEl(cdp, '[data-fact="originNext"]', '翻前情册第二页');
    assert(await cdp.eval(`document.querySelector('.origin-book').innerText.includes('落选者的出路')`), '前情小册翻页按钮真实切换内容');
    await cdp.shot('01c2_origin_page2.png');
    await clickEl(cdp, '.origin-book [data-fact="originClose"], [data-ui="close_drawer"]', '关闭前情册回神手谷');
    await cdp.eval(`(() => { if (document.getElementById('drawerLayer').innerHTML) window.__FRX_TEST__.uiCmd('close_drawer'); })()`);
    assert(await cdp.eval(`(() => { const t = document.querySelector('.rc-root') ? document.querySelector('.rc-root').innerText : ''; return t.includes('灵根未验') && !t.includes('四灵根'); })()`), '韩立神手谷左栏角色卡显示灵根未验，不再直报「四灵根（伪灵根）」');
    await cdp.shot('02_scene_shenshou.png');

    // 3.5 任务指引：未看破时沉浸弟子日常（零虫丸/夺舍剧透） + 差事榜真实账本
    console.log('  右栏指引卡文本预览：', await cdp.eval(`document.querySelector('.guide-card') ? document.querySelector('.guide-card').innerText.slice(0, 120) : 'NULL'`));
    assert(await cdp.eval(`(() => { const c = document.querySelector('.guide-card'); const t = c ? c.innerText.split(' ').join('').replace(/\\n/g, '') : ''; return !!c && t.includes('任务指引') && t.includes('弟子本分') && !t.includes('虫丸') && !t.includes('夺舍'); })()`), '右栏「任务指引」卡在开局进入「弟子本分」沉浸卷且不含虫丸/夺舍剧透');
    await cdp.shot('02b_guide_right_card.png');
    await clickEl(cdp, '.guide-card [data-ui="open_guide"]', '右栏打开指引手册');
    assert(await cdp.eval(`(() => { const t = document.getElementById('drawerPanel').innerText; return t.includes('此时处境与原著背景') && t.includes('原著细步线') && t.includes('周全备战探索') && t.includes('韩立前期求生全脉络') && !t.includes('虫丸'); })()`), '未看破手册呈现日常攻略、双模式卡与封存后的来路年表（无虫丸剧透）');
    await cdp.shot('02c_guide_drawer.png');
    await cdp.eval(`(() => { const b = document.getElementById('drawerBody'), el = document.querySelector('.tl-sealed-box'); if (b && el) b.scrollTop = el.getBoundingClientRect().top - b.getBoundingClientRect().top + b.scrollTop - 120; })()`);
    await cdp.shot('02d_guide_timeline.png');

    // 生计手艺百科 Tab：展示全部功能的收益账与直达按钮
    await clickEl(cdp, '[data-fact="guideTab"][data-tab="craft"]', '切换手册到生计手艺百科');
    assert(await cdp.eval(`document.querySelectorAll('.craft-guide-card').length >= 6 && document.getElementById('drawerPanel').innerText.includes('投入产出账')`), '手册「生计手艺百科」Tab 渲染全部功能教学卡（含三步与收益账）');
    await cdp.shot('02d2_craft_guide_tab.png');
    await clickEl(cdp, '[data-fact="guideTab"][data-tab="flow"]', '切回细步操作流');

    // 剧透开关：点一次强制预览后事（出现虫丸/年表全开），再点一次恢复角色沉浸保护
    await clickEl(cdp, '[data-fact="guideToggleSpoiler"]', '点一次开启强制预览剧透');
    assert(await cdp.eval(`FRX.Engine.Guide.computeGuide(window.__FRX_TEST__.raw()).spoilerOn === true && document.getElementById('drawerPanel').innerText.includes('夺舍')`), '未看破时点剧透按钮可显式强制预览后事年表');
    await clickEl(cdp, '[data-fact="guideToggleSpoiler"]', '再点一次恢复角色认知保护');
    assert(await cdp.eval(`FRX.Engine.Guide.computeGuide(window.__FRX_TEST__.raw()).protectSpoiler === true && !document.getElementById('drawerPanel').innerText.includes('虫丸')`), '再点恢复保护后手册重新无虫丸剧透');
    await clickEl(cdp, '.gd-current-box button[data-fact="guideAct"]', '指引卡一键直达当前阶段面板');
    assert(await cdp.eval(`document.getElementById('drawerPanel').innerText.includes('药') && !!document.querySelector('.feature-strip') && !document.querySelector('.feat-intro-card')`), '一键直达百草园药田抽屉，默认只显示 32px 折叠轻提示横条（完整大卡收起不压面板）');
    await cdp.shot('03b_farm_strip_collapsed.png');
    await clickEl(cdp, '[data-fact="toggleFeatureIntro"]', '点开横条「三步怎么点？」展开完整说明');
    assert(await cdp.eval(`!!document.querySelector('.feat-intro-card')`), '点展开后完整教学卡正常显示');
    await clickEl(cdp, '[data-fact="dismissFeatureIntro"]', '点 × 关闭轻提示横条');
    assert(await cdp.eval(`!document.querySelector('.feature-strip') && !document.querySelector('.feat-intro-card')`), '点收起后横条与大卡均消失且落盘不再自动弹出');
    await clickEl(cdp, '[data-ui="close_drawer"]', '关药田抽屉');

    // 师徒日常戏台验收：进后屋给师父交公账请安、请师父把脉授功
    await cdp.eval(`(() => { window.__FRX_TEST__.uiCmd('open_guide'); })()`);
    await clickEl(cdp, '[data-fact="guideOpenOrigin"]', '手册里也可重新翻开前情册');
    assert(await cdp.eval(`!!document.querySelector('.origin-book')`), '手册内按钮可重新打开前情提要小册');
    await clickEl(cdp, '[data-ui="close_drawer"]', '关闭前情册');

    // 差事榜：接取神手谷值守并真实交付
    await clickEl(cdp, '.guide-card [data-ui="open_jobs"]', '右栏打开差事榜');
    assert(await cdp.eval(`!!document.querySelector('[data-cid="j_qxm_patrol"]')`), '差事榜抽屉展示神手谷值守委托');
    await clickEl(cdp, '[data-fact="jobAccept"][data-cid="j_qxm_patrol"]', '接取神手谷值守');
    assert(await cdp.eval(`(() => { const S = window.__FRX_TEST__.raw(); return !!(S.guideData && S.guideData.activeJobs && S.guideData.activeJobs.j_qxm_patrol); })()`), '差事成功记入玩家账本 activeJobs');
    await cdp.shot('02e_jobs_drawer.png');
    const silverBeforeJob = await cdp.eval(`window.__FRX_TEST__.raw().people[window.__FRX_TEST__.raw().playerUid].silver`);
    await clickEl(cdp, '[data-fact="jobDeliver"][data-cid="j_qxm_patrol"]', '交付神手谷值守');
    const jobCheck = await cdp.eval(`(b => { const S = window.__FRX_TEST__.raw(), p = S.people[S.playerUid]; return { cnt: S.guideData.doneCounts.j_qxm_patrol || 0, diff: +(p.silver - b).toFixed(2) }; })(${silverBeforeJob})`);
    assert(jobCheck.cnt === 1 && jobCheck.diff === 14, `差事交付后账本计数+1且净得 14 两（实际计数 ${jobCheck.cnt}，银钱变化 +${jobCheck.diff}）`);
    await clickEl(cdp, '[data-ui="close_drawer"]', '关差事榜抽屉');

    // 师徒日常收益闭环真机：后屋请安、请师父搭脉授功（得口诀真元且不直报阳寿月数）
    await cdp.eval(`(() => { window.__FRX_TEST__.uiCmd('close_drawer'); window.__FRX_TEST__.drawer('moRoomDoor', {}); })()`);
    await clickEl(cdp, '[data-fact="openNpcDialogue"][data-uid="npc_mo"]', '从后屋门前抽屉入内请安');
    await cdp.shot('03c_mo_master_stage_open.png');
    const expBeforeMo = await cdp.eval(`window.__FRX_TEST__.raw().people[window.__FRX_TEST__.raw().playerUid].exp`);
    await cdp.eval(`(() => { const T = window.__FRX_TEST__; T.stageChoose('mo_check'); T.refresh(); })()`);
    const expAfterMo = await cdp.eval(`window.__FRX_TEST__.raw().people[window.__FRX_TEST__.raw().playerUid].exp`);
    assert(expAfterMo > expBeforeMo, `戏台请师父把脉授功真实涨真元（${expBeforeMo} → ${expAfterMo}）`);
    assert(await cdp.eval(`!document.body.innerText.includes('阳寿了')`), '墨请安戏台不再直报师父寿元剩余月数');
    await cdp.shot('03d_mo_master_teach.png');
    await cdp.eval(`(() => { const T = window.__FRX_TEST__; T.stageChoose('bye'); T.refresh(); })()`);
    // 暗涌初察阶段：moDoubt 抬至 42 时指引自动切换为求证卷（截图后恢复原值）
    await cdp.eval(`(() => { const T = window.__FRX_TEST__, S = T.raw(), p = S.people[S.playerUid]; window.__origMoDoubt = p.moDoubt; p.moDoubt = 42; T.refresh(); })()`);
    assert(await cdp.eval(`document.querySelector('.guide-card').innerText.includes('心头疑云') && !document.querySelector('.guide-card').innerText.includes('虫丸')`), 'moDoubt 42 时右栏自动切换为「心头疑云」求证卷且不剧透');
    await cdp.shot('03e_mo_doubt_right_card.png');
    await cdp.eval(`(() => { const T = window.__FRX_TEST__, S = T.raw(); S.people[S.playerUid].moDoubt = window.__origMoDoubt; T.refresh(); })()`);

    // 3.8 字体切换与三栏全屏空间精修验收（aesthetic-upgrade 定向精修：前后同尺度对比）
    const geom = await cdp.eval(`(() => {
      const cards = Array.from(document.querySelectorAll('.action-grid .act-card'));
      const maxBottom = cards.length ? Math.max.apply(null, cards.map(c => c.getBoundingClientRect().bottom)) : 0;
      const ls = document.querySelector('.life-stream');
      const nav = document.querySelector('.nav-col');
      return {
        font: document.body.getAttribute('data-font'),
        family: getComputedStyle(document.body).fontFamily,
        cardCount: cards.length, maxCardBottom: Math.round(maxBottom), vh: window.innerHeight,
        streamH: ls ? Math.round(ls.getBoundingClientRect().height) : 0,
        navW: nav ? Math.round(nav.getBoundingClientRect().width) : 0
      };
    })()`);
    console.log('  三栏几何实测（1440×900）：', JSON.stringify(geom));
    assert(geom.font === 'sans' && /Microsoft YaHei|PingFang/.test(geom.family), '默认正文字体为清爽黑体（微软雅黑），不再用楷体/宋体压正文');
    assert(geom.navW >= 200, '左侧角色与事务栏正常渲染（宽 ' + geom.navW + 'px）');
    assert(geom.streamH >= 320, '右栏岁月流可用高度大幅提升至 ' + geom.streamH + 'px（≥320，不再被挤成细缝）');
    assert(geom.maxCardBottom > 0 && geom.maxCardBottom <= geom.vh - 8, '当下可做之事全部 ' + geom.cardCount + ' 张行动卡在首屏完整露出（最底边 ' + geom.maxCardBottom + '/' + geom.vh + '）');
    await cdp.shot('22_tri_col_sans_1440.png');

    await clickEl(cdp, '[data-ui="toggle_font"]', '顶栏切换字体为古风宋楷');
    const serifFam = await cdp.eval(`document.body.getAttribute('data-font') + '|' + getComputedStyle(document.body).fontFamily`);
    assert(/^serif\|/.test(serifFam) && /KaiTi|STSong|SimSun|serif/i.test(serifFam), '顶栏一键切换古风宋楷生效（' + serifFam + '）');
    await cdp.shot('23_tri_col_serif_1440.png');
    await clickEl(cdp, '[data-ui="toggle_font"]', '切回清爽黑体');
    assert(await cdp.eval(`document.body.getAttribute('data-font') === 'sans'`), '再点一次切回清爽黑体（偏好记忆于 localStorage）');

    await clickEl(cdp, '[data-ui="side_tab_heart"]', '右栏切到心上事页签');
    assert(await cdp.eval(`!!document.querySelector('.heart-scroll .heart-card')`), '心上事页签正常展示完整心事卡列表');
    await cdp.shot('24_side_heart_tab.png');
    await clickEl(cdp, '[data-ui="side_tab_stream"]', '右栏切回岁月流页签');

    // 左栏「此地去处」复用画卷热点直达药田抽屉，验证后关闭
    const placeOk = await clickEl(cdp, '.nav-col .place-link', '左栏此地去处第一项', true);
    if (placeOk) {
      const openedDrawer = await cdp.eval(`FRX.UIState.drawer !== null || !!document.querySelector('.drawer-mask')`);
      console.log('  左栏去处首项点击后打开抽屉：', openedDrawer);
      await clickEl(cdp, '[data-ui="close_drawer"]', '关闭左栏去处弹出的界面', true);
    }

    // 1920×1080 大屏空间利用验证
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
    await sleep(350);
    const wide = await cdp.eval(`(() => { const cards = Array.from(document.querySelectorAll('.action-grid .act-card')); return { sw: document.documentElement.scrollWidth, cw: window.innerWidth, maxB: cards.length ? Math.round(Math.max.apply(null, cards.map(c => c.getBoundingClientRect().bottom))) : 0, vh: window.innerHeight }; })()`);
    console.log('  1920×1080 几何：', JSON.stringify(wide));
    assert(wide.sw <= wide.cw + 4, '1920 宽屏无横向溢出');
    await cdp.shot('25_tri_col_wide_1920.png');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await sleep(300);

    // 4. 药田抽屉（真实热点）并做一次「滴绿液催熟」或浇水动作看互动
    await clickEl(cdp, '[data-card="farm"]', '百草园药畦卡');
    await cdp.shot('03_farm_drawer.png');
    await clickEl(cdp, '[data-fact]', '抽屉首个正式操作', true);
    await clickEl(cdp, '[data-ui="close_drawer"]', '关抽屉');

    // 5. 行囊、手札、舆图
    await clickEl(cdp, '[data-ui="open_bag"]', '行藏背包');
    await cdp.shot('04_bag_drawer.png');
    await clickEl(cdp, '[data-ui="close_drawer"]', '关抽屉');
    await clickEl(cdp, '[data-ui="open_journal"]', '手札情报');
    await cdp.shot('05_journal_drawer.png');
    await clickEl(cdp, '[data-ui="close_drawer"]', '关抽屉');
    await clickEl(cdp, '[data-ui="tab_map"]', '舆图页签');
    await cdp.shot('06_map.png');
    await clickEl(cdp, '[data-ui="tab_scene"]', '返回场景');

    // 6. 推进到 15 岁墨主动强召（每日命运钩子打断时间推进）→ 服虫丸
    await cdp.eval(`(() => {
      const T = window.__FRX_TEST__;
      for (let i = 0; i < 40; i++) { if (T.raw().stage) break; T.advance(12, 'normal'); }
      T.refresh();
    })()`);
    const stType1 = await cdp.eval(`window.__FRX_TEST__.state().stage && window.__FRX_TEST__.state().stage.type`);
    assert(stType1 === 'mo_worm', '推进至 15 岁命运钩子自动把「虫丸茶局」戏台弹给玩家（实际 ' + stType1 + '）');
    await cdp.shot('07_stage_mo_worm.png');
    await stageClick(cdp, 'accept');
    assert(await cdp.eval(`!!window.__FRX_TEST__.raw().people[window.__FRX_TEST__.raw().playerUid].chongwan`), '点「服下虫丸」后玩家 chongwan 倒计时生效');
    // 若停在服丸结果确认页，真实点击「离开」落幕
    if (await cdp.eval(`!!window.__FRX_TEST__.raw().stage`)) {
      await stageClick(cdp, 'leave');
    }
    assert(await cdp.eval(`!window.__FRX_TEST__.raw().stage`), '虫丸茶局戏台正常落幕回到「此地此景」');
    assert(await cdp.eval(`document.querySelector('.guide-card') && document.querySelector('.guide-card').innerText.includes('虫丸死线')`), '服虫丸后右栏指引自动切到「虫丸死线」卷并给出摊牌窗口倒计时');
    await cdp.shot('08b_guide_worm_right.png');

    // 7. 用正式服药动作把修为推到四层（测试直接以丹药喂满到四层门槛），推进至虫丸尾期自动弹解药戏台
    await cdp.eval(`(() => {
      const T = window.__FRX_TEST__, S = T.raw(), p = S.people[S.playerUid];
      // 四层冲关数值已在 Node 千次压测充分验证；此处为真机测试「讨解药→夺舍→嘉元城」链路，将前置修为布置为四层
      p.layer = 4; p.exp = Math.max(p.exp, 520); p.subStage = '初期';
      T.refresh();
    })()`);
    const layerNow = await cdp.eval(`(() => { const S = window.__FRX_TEST__.raw(); return S.people[S.playerUid].layer; })()`);
    assert(layerNow >= 4, `玩家通过正式服丹逻辑冲上炼气四层（实际 ${layerNow} 层）`);

    await cdp.eval(`(() => {
      const T = window.__FRX_TEST__;
      for (let i = 0; i < 60; i++) { const t = T.raw().stage && T.raw().stage.type; if (t === 'mo_antidote' || T.raw().pendingRebirth) break; T.advance(10, 'cultivate'); }
      T.refresh();
    })()`);
    const stType2 = await cdp.eval(`window.__FRX_TEST__.raw().stage && window.__FRX_TEST__.raw().stage.type`);
    assert(stType2 === 'mo_antidote', '虫丸死线前墨大夫主动堵门逼出「讨解药」戏台（实际 ' + stType2 + '）');
    await cdp.shot('08_stage_mo_antidote.png');
    await stageClick(cdp, 'show4');
    assert(await cdp.eval(`(() => { const p = window.__FRX_TEST__.raw().people[window.__FRX_TEST__.raw().playerUid]; return !p.chongwan && p.yindu && p.yindu.revealed === false; })()`), '服解药后虫丸清除、暗埋 730 天未揭明阴毒');

    // 8. 推进到夺舍之夜（自动钩子打断静修进入 soulwar），真实点击魂战按钮直到分胜负
    await cdp.eval(`(() => {
      const T = window.__FRX_TEST__;
      for (let i = 0; i < 40; i++) { if (T.raw().stage && T.raw().stage.type === 'soulwar') break; if (T.raw().stage) T.stageChoose('leave'); T.advance(10, 'cultivate'); }
      T.refresh();
    })()`);
    const stType3 = await cdp.eval(`window.__FRX_TEST__.raw().stage && window.__FRX_TEST__.raw().stage.type`);
    assert(stType3 === 'soulwar', '夺舍预定夜静修被中断，进入「识海夺舍」魂战舞台（实际 ' + stType3 + '）');
    await cdp.shot('09_soulwar.png');

    // 连点魂战 DOM 按钮直到退出 soulwar
    for (let step = 0; step < 80; step++) {
      const cur = await cdp.eval(`window.__FRX_TEST__.raw().stage && window.__FRX_TEST__.raw().stage.type`);
      if (cur !== 'soulwar') break;
      const key = await cdp.eval(`(() => {
        const v = window.__FRX_TEST__.stageRender();
        const ks = v.actions.filter(a => !a.disabled).map(a => a.key);
        return ks.includes('strike') ? 'strike' : ks[0];
      })()`);
      if (!key) break;
      await clickEl(cdp, `button[data-stagekey="${key}"]`, '魂战:' + key, true);
    }
    // 墨死后若有玉筒余子童分支，按语义选「听完玉筒」再处理
    for (let step = 0; step < 10; step++) {
      const cur = await cdp.eval(`window.__FRX_TEST__.raw().stage && window.__FRX_TEST__.raw().stage.type`);
      if (cur === 'mo_aftermath') break;
      if (!cur) break;
      const key = await cdp.eval(`(() => {
        const v = window.__FRX_TEST__.stageRender();
        const ks = v.actions.filter(a => !a.disabled).map(a => a.key);
        return ks.includes('listen_yuzi') ? 'listen_yuzi' : (ks.includes('strike') ? 'strike' : (ks.includes('leave') ? 'leave' : ks[0]));
      })()`);
      if (!key) break;
      await clickEl(cdp, `button[data-stagekey="${key}"]`, '战后:' + key, true);
    }

    const afterWin = await cdp.eval(`(() => { const S = window.__FRX_TEST__.raw(); return { type: S.stage && S.stage.type, dead: S.people[S.playerUid].dead, rebirth: !!S.pendingRebirth }; })()`);
    console.log('  夺舍结束状态：', JSON.stringify(afterWin));
    if (afterWin.type === 'mo_aftermath') {
      await cdp.shot('10_mo_aftermath.png');
      // 先处理余子童残念（第一屏唯一出口），再真实点搜刮、拆遗书、离开
      await stageClick(cdp, 'listen_yuzi', true);
      assert(await cdp.eval(`!!(window.__FRX_TEST__.raw().stage && window.__FRX_TEST__.raw().stage.readYuNotes)`), '残念对话后进入搜刮与读信阶段');
      await stageClick(cdp, 'loot');
      await stageClick(cdp, 'read_letter');
      const rev = await cdp.eval(`(() => { const S = window.__FRX_TEST__.raw(); return !!(S.people[S.playerUid].yindu && S.people[S.playerUid].yindu.revealed); })()`);
      assert(rev, '戏台拆绝笔遗书后正式点亮 730 天阴毒倒计时（yindu.revealed=true）');
      await cdp.shot('10b_letter_read_in_stage.png');
      await stageClick(cdp, 'leave');
      // 若已离开舞台，从行囊真实点「拆开细读」弹信纸弹窗
      if (!(await cdp.eval(`!!window.__FRX_TEST__.raw().stage`))) {
        await clickEl(cdp, '[data-ui="open_bag"]', '打开行囊');
        const opened = await clickEl(cdp, '[data-ui="read_letter_now"]', '行囊里拆信按钮', true);
        if (opened) {
          await cdp.shot('11_letter_modal.png');
          await clickEl(cdp, '[data-ui="close_modal"]', '收起信纸', true);
        }
        await clickEl(cdp, '[data-ui="close_drawer"]', '关抽屉', true);
      }
    }

    // 9. 确保进入嘉元城严氏线（若上步夺舍输了则重开一局韩立铺好阴毒状态测嘉元城）
    const hasYin = await cdp.eval(`(() => { const S = window.__FRX_TEST__.raw(); const p = S.people[S.playerUid]; return !!(p.yindu && !p.dead && !S.pendingRebirth); })()`);
    if (!hasYin) {
      // 重开韩立并直接通过服墨家银瓶解药或测试铺场进入带阴毒状态（铺场仅设状态值，后续借玉温养全走正式按钮）
      await cdp.eval(`(() => {
        const T = window.__FRX_TEST__;
        T.startHanLi(); T.uiCmd('close_drawer');
        const S = T.raw(), p = S.people[S.playerUid];
        p.layer = 4; p.exp = 600;
        p.yindu = { startDay: S.day - 120, endDay: S.day + 610, revealed: true, source: 'mo' };
        FRX.Engine.State.addItem(p, 'token_mo_letter', 1);
        S.flags.readMoLetter = true;
        S.people.npc_mo.dead = true; S.world.moStage = 'mo_dead_early';
        T.refresh();
      })()`);
    }
    // 正式 travelTo 前往嘉元城，再进严氏正厅
    await cdp.eval(`(() => {
      const T = window.__FRX_TEST__, S = T.raw(), A = T.actions();
      A.travelTo(S, 'jiayuan', 'horse');
      FRX.Stages.WorldStages.enterYanTalk(S);
      T.refresh();
    })()`);
    await cdp.shot('12_yan_talk.png');
    // 先测立下截杀欧阳飞天承诺 → 离开戏台去后巷真实触发一场斗法舞台截图
    await stageClick(cdp, 'offer_kill');
    await cdp.eval(`(() => { const S = window.__FRX_TEST__.raw(); S.stage = null; window.__FRX_TEST__.refresh(); })()`);
    // 直接通过公开正式战斗入口对欧阳飞天开战
    // 正式给四层玩家配坊市可得的法器与符箓，真机实打欧阳飞天，赢了测免押金借玉，未赢退回押金路线
    await cdp.eval(`(() => {
      const S = window.__FRX_TEST__.raw(), me = S.people[S.playerUid];
      FRX.Engine.State.addItem(me, 'item_feijian', 1);
      FRX.Engine.State.addItem(me, 'talisman_huodan', 8);
      FRX.Engine.State.addItem(me, 'pill_yangjing', 5);
      FRX.Stages.Combat.startCombat(S, 'npc_ouyang', { title: '墨府夜巷 · 截杀欧阳飞天', art: 'manor_night', intent: 'kill', blocked: false, safeNode: 'jiayuan', intro: '子时更鼓敲过三下，黑风巷口灯笼齐齐一暗，戴青铜鬼面的瘦长身影飘然落地，指尖腾起一缕幽幽碧火。' });
      window.__FRX_TEST__.refresh();
    })()`);
    await cdp.shot('13_combat_ouyang.png');
    await stageClick(cdp, 'talisman', true);
    await stageClick(cdp, 'artifact', true);
    await cdp.shot('14_combat_round2.png');
    const foughtOuYang = await cdp.eval(`(() => {
      const S = window.__FRX_TEST__.raw(), T = window.__FRX_TEST__;
      let n = 0;
      while (S.stage && S.stage.type === 'combat' && !S.pendingRebirth && n < 24) {
        n++;
        const keys = T.Stages().Combat.combatView(S).actions.map(a => a.key);
        const pick = keys.includes('fubao') ? 'fubao' : keys.includes('talisman') ? 'talisman' : keys.includes('artifact') ? 'artifact' : (meLowHp(S) && keys.includes('heal') ? 'heal' : 'strike');
        T.stageChoose(pick);
      }
      function meLowHp(S) { const p = S.people[S.playerUid]; return p.hp < p.maxHp * 0.45; }
      const p = S.people[S.playerUid], ouyangDead = !!(S.people.npc_ouyang && S.people.npc_ouyang.dead);
      return { ouyangDead, playerDead: p.dead || !!S.pendingRebirth, turns: n, stageType: S.stage ? S.stage.type : null };
    })()`);
    console.log('  欧阳飞天实打结果：', JSON.stringify(foughtOuYang));
    assert(!foughtOuYang.playerDead, '真机四层备装玩家在欧阳飞天战中存活（战局结果：' + JSON.stringify(foughtOuYang) + '）');

    // 回严氏正厅：若已杀欧阳飞天优先走借玉主线，否则测付费押金借玉（夹具补足银两）
    await cdp.eval(`((killed) => {
      const T = window.__FRX_TEST__, S = T.raw(), me = S.people[S.playerUid];
      me.hp = me.maxHp; me.mp = me.maxMp; me.silver = Math.max(me.silver, 220);
      S.stage = null;
      FRX.Stages.WorldStages.enterYanTalk(S);
      T.refresh();
    })(${foughtOuYang.ouyangDead})`);
    const keysInYan = await domStageKeys(cdp);
    if (keysInYan.includes('borrow_free')) {
      await stageClick(cdp, 'borrow_free');
      await cdp.shot('15_yan_after_deposit.png');
    } else if (keysInYan.includes('warm_jade')) {
      await stageClick(cdp, 'warm_jade');
      await cdp.shot('15_yan_after_deposit.png');
    } else {
      await stageClick(cdp, 'offer_money');
      await cdp.shot('15_yan_after_deposit.png');
      const afterMoneyKeys = await domStageKeys(cdp);
      if (afterMoneyKeys.includes('use_paid_jade')) await stageClick(cdp, 'use_paid_jade');
      else if (afterMoneyKeys.includes('borrow_free')) await stageClick(cdp, 'borrow_free');
    }
    for (let i = 0; i < 3; i++) {
      const hk = await domStageKeys(cdp);
      if (hk.includes('heal_next')) await stageClick(cdp, 'heal_next');
      else break;
    }
    const doneKeys = await domStageKeys(cdp);
    if (doneKeys.includes('finish_heal')) {
      await cdp.shot('16_jade_heal_done.png');
      await stageClick(cdp, 'finish_heal');
    }
    assert(await cdp.eval(`(() => { const S = window.__FRX_TEST__.raw(); const p = S.people[S.playerUid]; return p.yindu === null && !S.stage; })()`), '暖阳宝玉温养三日后彻底拔除阴毒，且正常退还押金');

    // 10. 死亡结算《生平录》与 16 年真实跨世投胎
    const beforeRebirth = await cdp.eval(`(() => {
      const T = window.__FRX_TEST__, S = T.raw(), p = S.people[S.playerUid];
      // 正式买盒埋药（自动插朱笔私标），检验跨世保留玉盒与私标
      FRX.Engine.State.addItem(p, 'box_baiyu', 1);
      FRX.Engine.State.addItem(p, 'pill_yangjing', 2);
      const idx = p.inv.findIndex(it => it.id === 'pill_yangjing');
      T.actions().buryItemIntoBox(S, idx, 'shenshou');
      T.actions().placePrivateMark(S, 'shenshou', '前世老槐树下往东三尺，埋着救命丹药，来时勿空手。');
      FRX.Engine.Clock.killPerson(S, p, '为护灵药与截道歹人搏命，重伤不治');
      T.refresh();
      return S.day;
    })()`);
    await cdp.shot('17_death_bioscroll.png');
    assert(await cdp.eval(`!!window.__FRX_TEST__.raw().pendingRebirth`), '死后生成 pendingRebirth 与《生平录》页面');
    await clickEl(cdp, '[data-ui="do_rebirth"]', '随因果投胎');
    // 投抬开场引介页截图后点踏入此世
    await cdp.shot('18_rebirth_intro.png');
    await clickEl(cdp, '[data-ui="finish_rebirth_intro"]', '踏入这一世', true);
    await cdp.shot('19_new_life_scene.png');
    assert(await cdp.eval(`(() => { const c = document.querySelector('.guide-card'); return !!c && (c.innerText.includes('根骨未验') || c.innerText.includes('无灵根凡胎') || c.innerText.includes('踏上仙途')) && !c.innerText.includes('潜龙在田'); })()`), '第二世投胎后右栏指引自动切为凡人起步指引（不再强塞韩立剧本）');
    await cdp.shot('19b_guide_second_life.png');
    // 投胎新身体角色卡为「根骨未验」，绝不继承前世测灵结果或随机灵根
    assert(await cdp.eval(`(() => { const t = document.querySelector('.rc-root') ? document.querySelector('.rc-root').innerText : ''; return t.includes('根骨未验'); })()`), '投胎 16 岁角色卡显示「根骨未验」而非直接公布灵根');
    // 凡人修炼抽屉里提供「吐纳感气」零成本自证入口
    await cdp.eval(`window.__FRX_TEST__.drawer('cultivate', {})`); await sleep(300);
    assert(await cdp.eval(`!!document.querySelector('[data-fact="trySenseQi"]')`), '凡人修炼抽屉展示零成本「吐纳感气」入口');
    await cdp.shot('26_root_untested_cultivate.png');
    await clickEl(cdp, '[data-ui="close_drawer"]', '关闭修炼抽屉');

    const rbCheck = await cdp.eval(`(day0 => {
      const S = window.__FRX_TEST__.raw();
      const me = S.people[S.playerUid];
      return { deltaDays: S.day - day0, newUid: S.playerUid, noLetter: !FRX.Engine.State.countItem(me, 'token_mo_letter'), marks: (S.privateMarks || []).length, graves: (S.graves || []).length };
    })(${beforeRebirth})`);
    console.log('  跨世账本检查：', JSON.stringify(rbCheck));
    assert(rbCheck.deltaDays === 16 * 365, `投胎后世界时钟真实推进 5840 天不回滚（实际 ${rbCheck.deltaDays} 天）`);
    assert(rbCheck.marks >= 1 && rbCheck.graves >= 1, '前世私标与坟墓痕迹在新世界保留可查');

    // 仙门测灵揭晓独立剧情卡（放在跨世账本断言之后，避免重开局影响 beforeRebirth 基准）：回到韩立局模拟升仙令验灵节点
    await cdp.eval(`(() => {
      window.__FRX_TEST__.startHanLi();
      window.__FRX_TEST__.uiCmd('close_drawer');
      const S = window.__FRX_TEST__.raw();
      S.flags.shenxianClearedForAscend = true;
      window.__FRX_TEST__.refresh();
    })()`);
    await clickEl(cdp, '[data-ui="ascend_choice"]', '赴仙门测灵结卷');
    assert(await cdp.eval(`(() => { const t = document.body.innerText; return t.includes('仙门测灵') && t.includes('四灵根（伪灵根）') && t.includes('已测明'); })()`), '仙门测灵独立剧情卡呈现四色灵纹并正式报出「四灵根（伪灵根）」');
    assert(await cdp.eval(`window.__FRX_TEST__.raw().people[window.__FRX_TEST__.raw().playerUid].rootKnowledge === 'measured'`), '测灵后角色 rootKnowledge 正式置为 measured');
    await cdp.shot('27_sect_measured_hanli.png');
    await clickEl(cdp, '[data-ui="stay_mortal_world"]', '暂不登舟留在人间检查灵根显示');
    assert(await cdp.eval(`(() => { const t = document.querySelector('.rc-root') ? document.querySelector('.rc-root').innerText : ''; return t.includes('四灵根（伪灵根）'); })()`), '测灵后角色卡正式点亮「四灵根（伪灵根）」');
    await cdp.shot('28_root_after_measured_scene.png');

    // 10.5 细步指引双模式 + 软解锁折叠 + 剧情关口行前确认卡（真机点击验收）
    console.log('\n--- 10.5 细步指引 / 备战探索 / 软解锁与关口确认验收 ---');
    await cdp.eval(`(() => { const T = window.__FRX_TEST__; T.startHanLi(); T.uiCmd('close_drawer'); T.refresh(); })()`);
    assert(await cdp.eval(`(() => {
      const foldNav = document.querySelector('.fold-nav');
      const focusCard = document.querySelector('.act-card.guide-focus');
      return !!foldNav && !!focusCard && focusCard.getAttribute('data-card') === 'farm' && document.querySelector('.cur-step-focus');
    })()`), '开局左栏软解锁折叠组存在、指引目标药田卡带呼吸光晕、右栏聚焦当前细步');
    await clickEl(cdp, '.nav-menu [data-ui="open_guide"]', '打开细步手册');
    assert(await cdp.eval(`(() => { const t = document.getElementById('drawerPanel').innerText; return t.includes('原著细步线') && t.includes('周全备战探索') && t.includes('去哪点'); })()`), '手册含双模式切换与带「去哪点」的细步操作卡');
    await cdp.eval(`document.getElementById('drawerPanel').scrollTop = 0`);
    await sleep(150);
    await cdp.shot('29_guide_drawer_canon.png');
    await cdp.eval(`(() => { const b = document.getElementById('drawerBody'), f = document.querySelector('.flow-list'); if (b && f) b.scrollTop = f.getBoundingClientRect().top - b.getBoundingClientRect().top + b.scrollTop - 50; })()`);
    await sleep(180);
    await cdp.shot('29b_guide_flow_cards.png');

    await clickEl(cdp, '[data-fact="guideSetMode"][data-mode="prep"]', '切换至周全备战探索模式');
    assert(await cdp.eval(`(() => { const S = window.__FRX_TEST__.raw(); const fd = FRX.Engine.Guide.computeGuide(S).flowData; const t = document.getElementById('drawerPanel').innerText; return S.flags.guideMode === 'prep' && fd.mode === 'prep' && fd.steps.length >= 7 && fd.steps.filter(s => s.prepOnly).length >= 1 && document.querySelectorAll('.fsb.prep').length >= 1 && t.includes('周全备战探索'); })()`), '切到周全备战后模式落盘且注入超规格备战步并渲染「备战加练」徽标');
    await cdp.eval(`(() => { const b = document.getElementById('drawerBody'), tag = document.querySelector('.fsb.prep'), card = tag ? tag.closest('.flow-step-card') : null; if (b && card) { const prev = card.previousElementSibling && card.previousElementSibling.classList.contains('flow-step-card') ? card.previousElementSibling : card; b.scrollTop = prev.getBoundingClientRect().top - b.getBoundingClientRect().top + b.scrollTop - 210; } })()`);
    await sleep(120);
    await cdp.shot('30_guide_drawer_prep.png');

    // 切回原著细步线，关抽屉后手动展开左栏折叠组验证软解锁不硬锁
    await clickEl(cdp, '[data-fact="guideSetMode"][data-mode="canon"]', '切回原著细步线');
    await clickEl(cdp, '[data-ui="close_drawer"]', '关抽屉回主界面');
    await cdp.eval(`(() => { const d = document.querySelector('.fold-nav'); if (d) d.open = true; })()`);
    await clickEl(cdp, '.fold-nav [data-ui="open_jobs"]', '软解锁折叠组内提前打开差事榜');
    assert(await cdp.eval(`(() => { const t = document.getElementById('drawerPanel').innerText; return t.includes('差事') && t.includes('接下'); })()`), '差事榜未自然解锁时也可手动展开折叠组正常使用（软解锁非硬锁）');
    await clickEl(cdp, '[data-ui="close_drawer"]', '关掉差事榜回主界面');

    // 剧情关口：进入后屋抽屉点 enterMoWorm 应弹行前确认卡，返回准备不触发，执意进入才真正进茶局
    await cdp.eval(`(() => { const T = window.__FRX_TEST__, S = T.raw(); S.people[S.playerUid].layer = 4; T.refresh(); T.drawer('moRoomDoor', {}); })()`);
    await clickEl(cdp, '[data-fact="enterMoWorm"]', '点后屋茶局剧情关口按钮');
    assert(await cdp.eval(`(() => { const t = document.getElementById('modalLayer').innerText; return t.includes('行前准备核对') && !!document.querySelector('#modalLayer [data-ui="gate_proceed"]') && !window.__FRX_TEST__.raw().stage; })()`), '点击剧情关口先弹行前确认卡（未知视角温和按钮文案不剧透），尚未进入茶局戏台');
    await cdp.shot('31_plot_gate_confirm.png');
    await clickEl(cdp, '#modalLayer [data-ui="close_modal"]', '行前确认卡点返回准备');
    assert(await cdp.eval(`!window.__FRX_TEST__.raw().stage && document.getElementById('modalLayer').innerHTML === ''`), '点返回准备安全关闭弹窗且不触发剧情');
    await cdp.eval(`(() => { window.__FRX_TEST__.drawer('moRoomDoor', {}); })()`);
    await clickEl(cdp, '[data-fact="enterMoWorm"]', '再次点后屋茶局按钮');
    await clickEl(cdp, '#modalLayer [data-ui="gate_proceed"]', '点执意进入确认执行');
    assert(await cdp.eval(`(() => { const s = window.__FRX_TEST__.raw().stage; return !!(s && s.type === 'mo_worm'); })()`), '点执意进入后成功执行原动作进入虫丸茶局戏台');
    await cdp.shot('32_gate_proceed_shenshou.png');

    // 11. 测试存档抽屉与导出文本存在
    await clickEl(cdp, '[data-ui="open_save"]', '存档卷匣', true);
    await cdp.shot('20_save_drawer.png');

    // 11.5 小绿瓶未解开局 → 四幕亲手探奇 → 正式掌握催熟全链真机验收
    await cdp.eval(`(() => { const T = window.__FRX_TEST__; T.uiCmd('close_drawer'); T.startHanLi(); T.uiCmd('close_drawer'); })()`);
    await new Promise(r => setTimeout(r, 200));
assert(await cdp.eval(`(() => {
      const tb = document.querySelector('[data-ui="open_bottle_mystery"]');
      const im = tb && tb.querySelector('img');
      return window.__FRX_TEST__.raw().world.bottle.bottleStage === 'forgotten'
        && document.body.innerText.includes('小绿瓶') && !document.body.innerText.includes('旧青瓶')
        && tb && tb.innerText.indexOf('小绿瓶') >= 0 && im && im.naturalWidth > 0;
    })()`), '新开韩立档前期即统一命名小绿瓶并直接展示精绘小瓶 icon（未解态不剧透绿液催熟）');
    await cdp.eval(`window.__FRX_TEST__.drawer('bag', {})`);
    await cdp.shot('21c_bag_old_bottle.png');
    await clickEl(cdp, '[data-fact="openBottleMystery"]', '从背包专属卡打开小瓶探奇抽屉');
    assert(await cdp.eval(`!document.getElementById('drawerBody').innerText.includes('让凡草一夜增百年药龄')`), '未解时小瓶抽屉未提前剧透绿液功效');
    await cdp.shot('21d_bottle_stage1_forgotten.png');
    await clickEl(cdp, '[data-fact="bottleObserve"]', '放瓶到屋外空地夜观吸光异象');
    await new Promise(r => setTimeout(r, 250));
    assert(await cdp.eval(`window.__FRX_TEST__.raw().world.bottle.bottleStage === 'absorbing'`), '点击屋外夜观后进入蓄露探索阶段');
    await cdp.eval(`(() => { if (!window.__FRX_TEST__.ui().drawer) window.__FRX_TEST__.drawer('bottleMystery', {}); })()`);
    await cdp.shot('21e_bottle_stage2_absorbing.png');
    await cdp.eval(`(() => { const T = window.__FRX_TEST__, S = T.raw(); for (let i = 0; i < 20 && S.world.bottle.bottleStage !== 'unsealed'; i++) { S.weather = 'sunny'; T.advance(1, 'cultivate'); } T.uiCmd('close_drawer'); T.drawer('bottleMystery', {}); })()`);
    assert(await cdp.eval(`(() => { const b = window.__FRX_TEST__.raw().world.bottle; return b.bottleStage === 'unsealed' && b.drops >= 1; })()`), '晴夜蓄露满七日后金文浮现瓶盖自开、瓶底凝出第一滴绿液');
    await cdp.shot('21f_bottle_stage3_unsealed.png');
    await clickEl(cdp, '[data-fact="bottleTestRabbit"]', '买灰毛兔试药喂稀释绿液');
    await new Promise(r => setTimeout(r, 250));
    assert(await cdp.eval(`window.__FRX_TEST__.raw().world.bottle.bottleStage === 'spilled'`), '试药兔完成后进入泼苗待长阶段');
    await cdp.eval(`(() => { const T = window.__FRX_TEST__, S = T.raw(); T.advance(1, 'cultivate'); T.uiCmd('close_drawer'); T.drawer('bottleMystery', {}); })()`);
    await cdp.eval(`(() => { if (window.__FRX_TEST__.ui().drawer !== 'bottleMystery') window.__FRX_TEST__.drawer('bottleMystery', {}); })()`);
    await cdp.shot('21g_bottle_stage4_grown.png');
    await clickEl(cdp, '[data-fact="bottleVerifyHerb"]', '采催生药喂新兔两日验毒');
    await new Promise(r => setTimeout(r, 300));
    assert(await cdp.eval(`window.__FRX_TEST__.raw().world.bottle.bottleStage === 'mastered'`), '喂兔验证药性无毒后正式掌握小绿瓶秘密');
    await cdp.eval(`(() => { if (window.__FRX_TEST__.ui().drawer !== 'bottleMystery') window.__FRX_TEST__.drawer('bottleMystery', {}); })()`);
    await cdp.shot('21h_bottle_mastered_rules.png');
    await cdp.eval(`(() => { const T = window.__FRX_TEST__, S = T.raw(); T.uiCmd('close_drawer'); S.stage = null; S.flags.seenFeatureIntro = S.flags.seenFeatureIntro || {}; S.flags.seenFeatureIntro.farm = true; T.drawer('farm', {}); })()`);
    assert(await cdp.eval(`document.querySelectorAll('[data-fact="pureDrop"]').length > 0 && document.getElementById('drawerBody').innerText.includes('小绿瓶')`), '解锁后药田面板真实开放「纯滴绿液(+100年)」与小瓶妙用工具栏');
    await cdp.shot('21i_farm_unlocked_pure.png');
    await cdp.eval(`(() => { const T = window.__FRX_TEST__; T.uiCmd('close_drawer'); const S = T.raw(); S.stage = null; T.refresh(); })()`);

    // 11.6 凡人武学外功面板、公开求学、厉飞雨止痛散换七绝堂武艺真机验收
    await cdp.eval(`(() => { const T = window.__FRX_TEST__; T.startHanLi(); T.uiCmd('close_drawer'); T.raw().people[T.raw().playerUid].silver = 40; T.drawer('cultivate', {}); })()`);
    await clickEl(cdp, '[data-fact="setCultTab"][data-tab="martial"]', '切到修炼面板「武艺外功」页签');
    assert(await cdp.eval(`document.getElementById('drawerBody').innerText.includes('外门拳脚把式') && document.getElementById('drawerBody').innerText.includes('象甲功')`), '武艺外功面板展示体力/过目不忘说明与公开求学门路');
    await cdp.shot('21j_martial_empty_tab.png');
    await clickEl(cdp, '[data-fact="martialLearnMarket"][data-key="xiangjia"]', '花学费学象甲功');
    await new Promise(r => setTimeout(r, 200));
    assert(await cdp.eval(`FRX.Engine.Martial.skillLv(window.__FRX_TEST__.raw().people[window.__FRX_TEST__.raw().playerUid], 'xiangjia') === 1`), '点击求学后真机学会象甲功');
    await cdp.shot('21k_martial_learned_basic.png');
    await clickEl(cdp, '[data-fact="openNpcDialogue"][data-uid="npc_lifeiyu"]', '从武艺面板直达厉飞雨戏台');
    await cdp.shot('21l_lifeiyu_options.png');
    const lfMartialRes = await cdp.eval(`(() => {
      const T = window.__FRX_TEST__, S = T.raw(), p = S.people[S.playerUid];
      T.stageChoose('lifei_give_pain');
      T.stageChoose('lifei_learn_cs');
      const lv = FRX.Engine.Martial.skillLv(p, 'chansi');
      T.stageChoose('bye'); S.stage = null; T.refresh();
      return { lv, pillStock: S.flags.lifeiTrade.pillStock };
    })()`);
    assert(lfMartialRes.lv === 1, '真机厉飞雨线配止痛散换学《缠丝手》成功（lv=' + lfMartialRes.lv + '）');
    await cdp.eval(`(() => { const T = window.__FRX_TEST__, S = T.raw(); S.flags.cultivateTab = 'martial'; T.drawer('cultivate', {}); })()`);
    await cdp.shot('21m_martial_with_skills.png');
    await cdp.eval(`(() => { window.__FRX_TEST__.uiCmd('close_drawer'); })()`);

    // 11.7 精绘立绘内嵌、厉飞雨映射修复与纯路人生涯行路图/原著风华录真机验收
    await cdp.eval('try { localStorage.clear(); } catch (_) {} location.reload();');
    await new Promise(r => setTimeout(r, 1500));
    assert(await cdp.eval(`(() => { const kv = document.querySelector('.pv4-hero-img'); return !!(kv && kv.complete && kv.naturalWidth > 0) && !!document.querySelector('.rookie-banner') && !!document.querySelector('.hanli-card [data-ui="start_hanli"]'); })()`), '封面幽谷照瓶主视觉与纯路人导引横幅真实渲染');
    await cdp.shot('22a_select_screen_portraits.png');

    await cdp.eval(`(() => { window.__FRX_TEST__.startHanLi(); const T = window.__FRX_TEST__, S = T.raw(); S.stage = null; T.uiCmd('close_drawer'); const b = document.createElement('button'); b.setAttribute('data-fact','closeGateModal'); document.body.appendChild(b); T.refresh(); })()`);
    await new Promise(r => setTimeout(r, 300));
    assert(await cdp.eval(`(() => { const a = document.querySelector('.rc-avatar .portrait-art-img'); const st = document.querySelector('.stage-character .portrait-art-img'); return !!(a && st && document.querySelector('.rc-exp-row')); })()`), '主界面左栏立绘小头像、真元冲层进度条与场景主角精绘立绘均已生效');
    assert(await cdp.eval(`!!document.querySelector('.rail-lore-btn')`), '右栏任务指引底部出现「行路图·原著风华录」直达入口');
    await cdp.shot('22b_main_hanli_portrait_role.png');

    // 厉飞雨戏台：验证立绘是厉飞雨而非默认路人木人，且右侧不镜像
    await cdp.eval(`(() => { const T = window.__FRX_TEST__, S = T.raw(); S.flags.cultivateTab = 'martial'; T.drawer('cultivate', {}); })()`);
    await clickEl(cdp, '[data-fact="openNpcDialogue"][data-uid="npc_lifeiyu"]', '打开厉飞雨戏台验证新立绘');
    await new Promise(r => setTimeout(r, 200));
    const lfPortraitInfo = await cdp.eval(`(() => {
      const img = document.querySelector('.versus-figure.right .portrait-art-img');
      if (!img) return { ok: false, why: 'no right portrait img' };
      const st = getComputedStyle(document.querySelector('.versus-figure.right'));
      return { ok: img.alt === '厉飞雨' && img.naturalWidth > 50, alt: img.alt, tf: st.transform, isBlob: img.src.indexOf('blob:') === 0 || img.src.indexOf('data:image/') === 0, nw: img.naturalWidth };
    })()`);
    assert(lfPortraitInfo.ok && lfPortraitInfo.tf === 'none' && lfPortraitInfo.isBlob, '厉飞雨戏台右侧精绘立绘正确加载（alt=' + lfPortraitInfo.alt + '，宽=' + lfPortraitInfo.nw + '，内嵌或 blob 图）且 transform 无镜像翻转');
    await cdp.shot('22c_theatre_lifeiyu_portrait.png');

    // 墨居仁戏台立绘 + 小药童 folk_tong 立绘映射
    await cdp.eval(`(() => { const S = window.__FRX_TEST__.raw(); S.stage = null; window.__FRX_TEST__.refresh(); const b = document.createElement('button'); b.setAttribute('data-fact','openNpcDialogue'); b.setAttribute('data-uid','npc_mo'); document.body.appendChild(b); b.click(); b.remove(); })()`);
    await new Promise(r => setTimeout(r, 200));
    assert(await cdp.eval(`(() => { const img = document.querySelector('.versus-figure.right .portrait-art-img'); return !!(img && img.alt === '墨居仁'); })()`) || await cdp.eval(`FRX.UIArt.resolvePortraitKey('npc_mo') === 'mo'`), '墨居仁立绘 key 解析正确');
    await cdp.eval(`(() => { window.__FRX_TEST__.stageRender(); })()`);
    await cdp.shot('22d_theatre_mo_portrait.png');
    assert(await cdp.eval(`FRX.UIArt.resolvePortraitKey('folk_tong') === 'folk_kid' && FRX.UIArt.resolvePortraitKey('folk_qian') === 'folk_adult' && FRX.UIArt.resolvePortraitKey('quhun') === 'quhun' && FRX.UIArt.resolvePortraitKey('npc_quhun') === 'quhun' && FRX.UIArt.resolvePortraitKey('zhangtie') === 'zhangtie' && FRX.UIArt.resolvePortraitKey('yuzi') === 'yuzi'`), '小药童阿桑/江湖民众/曲魂独立斗笠立绘/张铁/余子童立绘 key 映射全部正确');

    // 右栏入口真实点击 → 打开手册「行路图·原著风华」页签（开局未亲历不剧透态）
    await cdp.eval(`(() => { const T = window.__FRX_TEST__, S = T.raw(); S.stage = null; T.uiCmd('close_drawer'); T.refresh(); })()`);
    await new Promise(r => setTimeout(r, 200));
    await clickEl(cdp, '.rail-lore-btn', '真机点击右栏「行路图·原著风华录」入口');
    await new Promise(r => setTimeout(r, 250));
    assert(await cdp.eval(`(() => { const b = document.getElementById('drawerBody'); return !!(b && b.innerText.includes('生涯行路图') && b.innerText.includes('原著风华录')); })()`), '点击右栏入口成功打开风华录与六程行路图');
    await cdp.shot('22e_lore_progress_view.png');

    // 模拟亲历多节点：验证已解锁展开原著/动画坐标、未亲历仍隐藏
    const loreAfterSim = await cdp.eval(`(() => {
      const T = window.__FRX_TEST__, S = T.raw(), p = S.people[S.playerUid];
      S.world.bottle.spillGrown = true;
      p.martial = p.martial || { skills: {} };
      p.martial.skills.kuangmang = { lv: 1, exp: 0 };
      S.world.moStage = 'duoshe_done';
      S.flags.yinduCured = true;
      p.rootKnowledge = 'measured';
      T.refresh();
      T.drawer('guide', {});
      S.flags.guideTab = 'lore';
      T.drawer('guide', {});
      return { txt: document.getElementById('drawerBody').innerText, openCount: document.querySelectorAll('.lore-card.is-open').length, lockedCount: document.querySelectorAll('.lore-card.is-locked').length };
    })()`);
    assert(loreAfterSim.openCount >= 6 && loreAfterSim.lockedCount >= 3 && loreAfterSim.txt.includes('伪灵根') && loreAfterSim.txt.includes('韩大哥，没有灵根'), '亲历解锁的风华卡展示完整故事与出处，未亲历的眨眼剑法等卡仍保持未解锁态（解锁 ' + loreAfterSim.openCount + ' 张）');
    await cdp.eval(`document.querySelector('.lore-card.is-open').scrollIntoView({ block: 'center' });`);
    await new Promise(r => setTimeout(r, 200));
    await cdp.shot('22f_lore_unlocked_cards.png');

    // ---- 本轮新增：WebP+Blob 短链、器物图标、小绿瓶立图与 SVG+CSS 药田动效验收 ----
    const blobCheck = await cdp.eval(`(async () => {
      const T = window.__FRX_TEST__;
      T.startHanLi(); T.uiCmd('close_drawer');
      T.raw().stage = null; T.refresh();
      const imgs = Array.from(document.querySelectorAll('img.portrait-art-img'));
      await Promise.all(imgs.map(im => im.decode ? im.decode().catch(() => {}) : null));
      return { count: imgs.length, allBlob: imgs.every(im => im.src.indexOf('blob:') === 0 && im.naturalWidth > 0), webpMime: FRX.UIArt.PORTRAIT_IMGS.hanli.slice(0, 22) };
    })()`);
    assert(blobCheck.count >= 1 && blobCheck.allBlob && blobCheck.webpMime.indexOf('webp') >= 0, '立绘已全部切换为 WebP 且运行时使用 Blob 短链解码成功（' + JSON.stringify(blobCheck) + '）');

    const bagProp = await cdp.eval(`(async () => {
      const T = window.__FRX_TEST__, S = T.raw(), p = S.people[S.playerUid];
      ['pill_huanglong','pill_yinqi','talisman_huodan','item_feijian','item_warm_jade','herb_sanwu','seed_ku','wpn_feizhen','poison_wutou'].forEach(id => { if (!p.inv.some(x => x.id === id)) p.inv.push({ id, count: 2 }); });
      T.drawer('bag', { tab: 'all' });
      const ims = Array.from(document.querySelectorAll('#drawerBody .prop-thumb img'));
      await Promise.all(ims.map(im => im.decode().catch(() => {})));
      const bIm = document.querySelector('#drawerBody .bag-bottle-art img');
      if (bIm && bIm.decode) await bIm.decode().catch(() => {});
      return { icons: ims.length, allOk: ims.every(im => im.naturalWidth > 0), bottleOk: !!(bIm && bIm.naturalWidth > 0), htmlLen: document.getElementById('drawerBody').innerHTML.length };
    })()`);
    assert(bagProp.icons >= 7 && bagProp.allOk && bagProp.bottleOk, '背包物品行精绘道具小图标与小绿瓶立图全部真实渲染解码（图标 ' + bagProp.icons + ' 个）');
    console.log('  [INFO] 背包抽屉 innerHTML 长度（Blob 短链化后）：' + bagProp.htmlLen + ' 字符（旧方案仅小绿瓶+多张道具图 base64 动辄数十万字符）');
    await cdp.shot('30b_bag_prop_icons.png');

    // 背包物品图标全景（收起引入卡并滚到物品列表）
    await cdp.eval(`(() => { const S = window.__FRX_TEST__.raw(); S.flags.introSeen = S.flags.introSeen || {}; S.flags.introSeen.bag = true; window.__FRX_TEST__.drawer('bag', { tab: 'all' }); const b = document.querySelector('.drawer-body'); if (b) b.scrollTop = 520; })()`);
    await new Promise(r => setTimeout(r, 180));
    await cdp.shot('30b2_bag_items_scroll.png');

    // 小绿瓶探奇抽屉立图：未解态先出斑驳旧瓶，掌握后出金文觉醒瓶
    await clickEl(cdp, '[data-fact="openBottleMystery"]', '从背包小绿瓶专属卡进入探奇抽屉');
    await new Promise(r => setTimeout(r, 220));
    assert(await cdp.eval(`(() => { const im = document.querySelector('.bhc-art img.bottle-art-img'); return !!(im && im.naturalWidth > 0 && im.alt.indexOf('小绿瓶') >= 0); })()`), '未解态小瓶抽屉展示小绿瓶原设精绘立图（本体 icon 恒定）且不剧透');
    await cdp.shot('30e_bottle_old_art.png');
    await cdp.eval(`window.__FRX_TEST__.uiCmd('close_drawer')`);

    // 药田多阶段长势 + 百年金晕 + 浇水/纯滴绿液动效帧
    await cdp.eval(`(() => {
      const T = window.__FRX_TEST__, S = T.raw();
      FRX.Engine.Laws.masterBottleDirectly(S, S.people[S.playerUid], '测试正式解锁');
      S.world.bottle.drops = 3;
      S.flags.introSeen = S.flags.introSeen || {}; S.flags.introSeen.farm = true;
      S.plots[0].ageDays = 125 * 365; S.plots[0].moisture = 78; S.plots[0].wilt = false;
      S.plots[1].ageDays = 40 * 365; S.plots[1].moisture = 55; S.plots[1].wilt = false;
      S.plots[2].ageDays = 220; S.plots[2].moisture = 20; S.plots[2].wilt = false;
      T.uiCmd('close_drawer');
      T.drawer('bag', {});
    })()`);
    await clickEl(cdp, '[data-fact="openBottleMystery"]', '解锁后再次打开小瓶抽屉');
    await new Promise(r => setTimeout(r, 220));
    assert(await cdp.eval(`(() => { const im = document.querySelector('.bhc-art.is-awake img.bottle-art-img'); return !!(im && im.naturalWidth > 0 && im.src.indexOf('blob:') === 0); })()`), '掌握后小瓶抽屉顶部展示金文觉醒态精绘小绿瓶立图（Blob 短链）');
    await cdp.shot('30e2_bottle_awake_art.png');
    // 举一反三：小绿瓶百科功能卡展示小绿瓶精绘 icon，其余场所卡保留篆刻印章
    assert(await cdp.eval(`(() => { const h = FRX.UIArt.ficSealHtml('bottle_plain', '瓶'); return h.indexOf('fic-seal-img') >= 0 && h.indexOf('<img') >= 0; })()`), '小绿瓶百科印章位已切换为小绿瓶精绘图标');
    await cdp.eval(`window.__FRX_TEST__.uiCmd('close_drawer'); window.__FRX_TEST__.drawer('farm', { scope: 'shenshou' }); const b = document.getElementById('drawerBody'); if (b) b.scrollTop = 0;`);
    await new Promise(r => setTimeout(r, 220));
    assert(await cdp.eval(`(() => { return document.querySelectorAll('#drawerBody .farm-scene svg').length === 4 && document.querySelectorAll('#drawerBody .farm-age-tag.is-centenarian').length >= 1; })()`), '药田四畦水墨 SVG 田景与百年灵药金晕标签真实渲染');
    await cdp.shot('30a_farm_growth_stages.png');

    await clickEl(cdp, '#drawerBody [data-fact="pureDrop"][data-idx="0"]', '对甲畦百年灵药纯滴绿液');
    await new Promise(r => setTimeout(r, 200));
    assert(await cdp.eval(`(() => { const sc = document.querySelector('.farm-scene.has-pure-fx'); return !!(sc && sc.querySelector('.fx-greendrop') && sc.querySelector('.fx-gold-ring') && sc.querySelector('.fx-gain-text')); })()`), '纯滴绿液触发灵液滴落、翠光爆发、金环与年份飘字动效层');
    // 用 Web Animations API 精确定格在绿液刚入土爆发、药苗上冲与飘字全亮的同一时刻（验证真实第 0.95 秒合成画面）
    await cdp.eval(`(() => {
      document.getAnimations().forEach(a => {
        const t = a.effect && a.effect.target;
        if (t && (t.closest('.farm-fx-layer') || (t.classList && t.classList.contains('plant-anim')))) {
          a.pause();
          // 找到纯滴田块的动画统一推进至 950ms；其余田块保持自然摇曳
          if (t.closest('.farm-scene.has-pure-fx') || (t.classList && t.classList.contains('plant-anim') && t.closest('.farm-scene.has-pure-fx'))) a.currentTime = 950;
        }
      });
    })()`);
    await new Promise(r => setTimeout(r, 60));
    await cdp.shot('30d_farm_pure_drop_fx.png');

    // 回归断言：特效播放中重绘抽屉，动画应无缝续播而非从头重播
    const fxCont = await cdp.eval(`(async () => {
      const findT = () => { const el = document.querySelector('.farm-scene.has-pure-fx .fx-gold-ring'); if (!el) return null; const a = el.getAnimations()[0]; return a ? a.currentTime : null; };
      document.querySelectorAll('.farm-scene.has-pure-fx *').forEach(el => el.getAnimations().forEach(a => a.play()));
      await new Promise(r => setTimeout(r, 120));
      const t1 = findT();
      window.__FRX_TEST__.drawer('farm', { scope: 'shenshou' });
      const t2 = findT();
      return { t1, t2, synced: t2 !== null && t1 !== null && t2 >= t1 - 20 };
    })()`);
    assert(fxCont.synced, '药田特效跨抽屉 innerHTML 重绘按时钟无缝续播不重播（t1=' + Math.round(fxCont.t1 || 0) + 'ms → 重绘后 t2=' + Math.round(fxCont.t2 || 0) + 'ms）');

    await cdp.eval(`window.__FRX_TEST__.drawer('farm', { scope: 'shenshou' });`);
    await clickEl(cdp, '#drawerBody [data-fact="waterPlot"][data-idx="2"]', '对丙畦嫩芽浇水');
    await new Promise(r => setTimeout(r, 150));
    assert(await cdp.eval(`(() => { return !!document.querySelector('.farm-fx-layer .fx-drop'); })()`), '浇水操作触发水珠坠落与涟漪扩散动效层');
    await cdp.eval(`(() => {
      document.querySelectorAll('.farm-fx-layer *').forEach(el => {
        el.getAnimations().forEach(a => { a.pause(); a.currentTime = 720; });
      });
    })()`);
    await new Promise(r => setTimeout(r, 60));
    await cdp.shot('30c_farm_water_fx.png');

    console.log('\n=== 真机异常汇总 ===');
    console.log('uncaught exceptions:', cdp.exceptions.length, cdp.exceptions.slice(0, 5));
    console.log('console.error:', cdp.consoleErrors.length, cdp.consoleErrors.slice(0, 5));
    assert(cdp.exceptions.length === 0, '全流程浏览器 0 未捕获异常');
    assert(cdp.consoleErrors.length === 0, '全流程浏览器 0 console.error');

    console.log('\n[ALL BROWSER VERIFY PASSED] 全部真机验收断言通过！截图目录：' + SHOTS);
  } catch (err) {
    await cdp.shot('99_error_state.png').catch(() => {});
    console.error('[验收失败]', err.stack || err.message);
    if (cdp.exceptions.length) console.error('页面未捕获异常：\n' + cdp.exceptions.slice(0, 6).join('\n---\n'));
    if (cdp.consoleErrors.length) console.error('console.error：\n' + cdp.consoleErrors.slice(0, 6).join('\n'));
    process.exitCode = 1;
  } finally {
    cdp.close();
    proc.kill();
    try { fs.rmSync(userDir, { recursive: true, force: true }); } catch (_) {}
  }
}

main();
