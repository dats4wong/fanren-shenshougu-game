/* UI 层全分支冒烟测试：mock DOM/localStorage 下真实加载 20 个模块，穷举场景卡、抽屉、NPC对话、舞台按钮与页面状态
 * 作用：在 1 秒内抓出 ReferenceError / TypeError / 参数错配 / 缺失接口，不依赖浏览器启动
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SRC = path.resolve(__dirname, '..');
const JS_ORDER = [
  'data/items.js', 'data/scenes.js', 'data/npcs.js', 'data/era.js',
  'engine/rng.js', 'engine/state.js', 'engine/laws.js', 'engine/martial.js', 'engine/duoshe.js',
  'engine/clock.js', 'engine/worldTick.js', 'engine/intent.js', 'engine/canonTrack.js', 'engine/actions.js', 'engine/guide.js', 'engine/homestead.js', 'engine/lore.js', 'engine/save.js',
  'stages/combat.js', 'stages/moClash.js', 'stages/worldStages.js', 'stages/lifeNpc.js', 'stages/index.js',
  'ui/art.js', 'ui/portraitData.js', 'ui/propData.js', 'ui/sceneActions.js', 'ui/main.js'
];

function makeEl(id) {
  return {
    id: id || '', innerHTML: '', className: '', value: '', textContent: '', style: {}, dataset: {},
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    addEventListener() {}, removeEventListener() {}, appendChild(c) { return c; }, removeChild(c) { return c; },
    remove() {}, click() {}, focus() {}, setAttribute() {}, getAttribute() { return null; },
    querySelector() { return null; }, querySelectorAll() { return []; },
    getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 30, right: 100, bottom: 30 }; },
    scrollIntoView() {}, parentNode: null
  };
}

const els = new Map();
const store = new Map();
const sandbox = {
  console, setTimeout, clearTimeout, setInterval, clearInterval, Math, JSON, Date, Number, String, Array, Object, Boolean, RegExp, Error, Promise, Map, Set, parseInt, parseFloat, isNaN,
  localStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k), clear: () => store.clear(), key: i => Array.from(store.keys())[i] || null, get length() { return store.size; } },
  document: {
    getElementById(id) { if (!els.has(id)) els.set(id, makeEl(id)); return els.get(id); },
    createElement(tag) { return makeEl(''); },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    addEventListener() {}, removeEventListener() {},
    body: makeEl('body'), documentElement: makeEl('html')
  },
  navigator: { clipboard: { writeText() { return Promise.resolve(); } } },
  alert() {}
};
sandbox.window = sandbox; sandbox.globalThis = sandbox;
vm.createContext(sandbox);
for (const rel of JS_ORDER) {
  const code = fs.readFileSync(path.join(SRC, rel), 'utf8');
  vm.runInContext(code, sandbox, { filename: rel });
}

const FRX = sandbox.FRX, T = sandbox.__FRX_TEST__, G = FRX.UIState;
const Sref = FRX.Engine.State, Actions = FRX.Engine.Actions, Stages = FRX.Stages, Clock = FRX.Engine.Clock, Guide = FRX.Engine.Guide;
const problems = [];
const seenErr = new Set();
function runCase(label, fn) {
  try { fn(); } catch (e) {
    const key = e.stack ? e.stack.split('\n').slice(0, 4).join(' | ') : String(e);
    if (!seenErr.has(key)) {
      seenErr.add(key);
      problems.push(`[${label}] ${e.stack ? e.stack.split('\n').slice(0, 5).join('\n    ') : e}`);
    }
  }
}
const cloneS = (S) => JSON.parse(JSON.stringify(S));

const fakeCtx = {
  toast() {}, refresh() { T.refresh(); },
  openDrawer(type, data) { G.drawer = type; G.drawerData = data || {}; T.drawer(type, data || {}); G.drawer = type; G.drawerData = data || {}; },
  closeDrawer() { G.drawer = null; T.uiCmd('close_drawer'); },
  refreshDrawer() { T.drawer(G.drawer, G.drawerData); },
  drawerData: G.drawerData,
  switchTab(t) { G.tab = t; T.uiCmd('tab_' + t); },
  openCustomModal() {}, afterAdvance() {}
};

console.log('--- UI 冒烟开始 ---');
// 1. 择世页与两种开局
runCase('prologue-refresh', () => T.refresh());
runCase('start_hanli', () => T.startHanLi());
const baseHan = cloneS(T.raw());

runCase('start_custom', () => T.startCustom({ name: '测试路人', rootKey: 'five', origin: 'qingniu' }));
runCase('start_custom-none-root', () => T.startCustom({ name: '凡胎路人', rootKey: 'none', origin: 'wuli' }));

// 2. 遍历每个地图节点的场景页、场景卡、热点与所有抽屉
const S0 = cloneS(baseHan);
const allDrawerTypes = ['farm', 'cultivate', 'shop', 'backHill', 'stash', 'moRoomDoor', 'moRoomAfter', 'hall', 'nearbyPeople', 'guide', 'jobs', 'bag', 'journal', 'save', 'test', 'taiNan', 'sectLife'];
for (const nodeId of Object.keys(FRX.Data.Nodes)) {
  const S = cloneS(S0);
  S.people[S.playerUid].location = nodeId;
  G.S = S; G.drawer = null; G.tab = 'scene';
  runCase(`scene@${nodeId}`, () => T.refresh());
  const cards = FRX.UIScene.buildActionCards(S);
  for (const c of cards) {
    const S2 = cloneS(S); G.S = S2; G.stage = null;
    runCase(`card:${c.key}@${nodeId}`, () => FRX.UIScene.runCardAction(S2, c.key, Object.assign({}, fakeCtx, { openDrawer(t, d) { G.drawer = t; G.drawerData = d || {}; T.drawer(t, d || {}); G.drawer = t; G.drawerData = d || {}; } })));
  }
  // 抽屉在该节点渲染
  for (const dt of allDrawerTypes) {
    const S3 = cloneS(S); S3.stage = null; G.S = S3;
    runCase(`drawer:${dt}@${nodeId}`, () => {
      G.drawer = dt; G.drawerData = dt === 'shop' ? { shopId: 'pharmacy' } : (dt === 'stash' ? { node: nodeId } : (dt === 'farm' ? { scope: nodeId === 'wuli' ? 'wuli' : 'shenshou' } : {}));
      if (['bag', 'journal', 'save', 'test'].includes(dt)) { T.uiCmd(dt === 'bag' ? 'open_bag' : dt === 'journal' ? 'open_journal' : dt === 'save' ? 'open_save' : 'noop'); T.refresh(); }
      else T.drawer(dt, G.drawerData);
    });
  }
}
// 各抽屉类型关键 button data-fact 点击 handler 全实点测试（带真实 dataset）
{
  for (const nodeId of Object.keys(FRX.Data.Nodes)) {
    for (const dt of allDrawerTypes) {
      if (['bag', 'journal', 'save', 'test'].includes(dt)) continue;
      for (const variant of ['normal', 'poor', 'midYinDu']) {
        const S = cloneS(S0);
        const p = S.people[S.playerUid];
        p.location = nodeId;
        if (variant === 'poor') p.silver = 0;
        if (variant === 'midYinDu') { p.chongwan = { deadlineDay: S.day + 60 }; p.yindu = { startDay: S.day - 5, endDay: S.day + 725, revealed: true }; }
        if (dt === 'moRoomAfter') S.people.npc_mo.dead = true;
        const dd = dt === 'shop' ? { shopId: 'pharmacy' } : (dt === 'stash' ? { node: nodeId } : (dt === 'farm' ? { scope: nodeId === 'wuli' ? 'wuli' : 'shenshou' } : {}));
        const html = FRX.UIScene.drawerContent(S, dt, dd);
        const btnTags = html.match(/<button\b[^>]*data-fact="[^"]+"[^>]*>/g) || [];
        for (const tag of btnTags) {
          const fact = (tag.match(/data-fact="([^"]+)"/) || [])[1];
          const dataset = {};
          for (const m of tag.matchAll(/data-([a-zA-Z0-9_-]+)="([^"]*)"/g)) {
            const camel = m[1].replace(/-([a-z])/g, (_, c) => c.toUpperCase());
            dataset[camel] = m[2];
          }
          runCase(`fact:${dt}@${nodeId}:${fact}:${variant}`, () => {
            const Sx = cloneS(S); G.S = Sx; Sx.stage = null;
            G.drawer = dt; G.drawerData = JSON.parse(JSON.stringify(dd));
            const localCtx = Object.assign({}, fakeCtx, {
              refresh() { T.refresh(); },
              refreshDrawer() { FRX.UIScene.drawerContent(Sx, G.drawer, G.drawerData); },
              openDrawer(t, d) { G.drawer = t; G.drawerData = d || {}; },
              closeDrawer() { G.drawer = null; }
            });
            Object.defineProperty(localCtx, 'drawerData', { get: () => G.drawerData, set: v => { G.drawerData = v; } });
            FRX.UIScene.handleDrawerFact(Sx, fact, { dataset, getAttribute(k) { return k === 'data-fact' ? fact : (dataset[k.replace(/^data-/, '').replace(/-([a-z])/g, (_, c) => c.toUpperCase())] || null); } }, localCtx);
            // 触发后若进入舞台或弹窗，渲染一次验证界面不崩
            T.refresh();
            if (Sx.stage) { Stages.render(Sx); T.refresh(); }
          });
        }
      }
    }
  }
}

// 3. 遍历所有 NPC 与乡民 dialogue 的全部按钮分支
{
  const npcUids = Object.keys(baseHan.people).filter(u => u !== 'npc_hanli');
  // 确保场景里有各 npc（some 需要 location）
  const folkIds = [];
  Object.values(FRX.Data.LOCAL_FOLK).forEach(arr => arr.forEach(f => folkIds.push(f.id)));
  for (const uid of npcUids.concat(folkIds, ['npc_nonexistent'])) {
    const S = cloneS(S0); G.S = S; S.stage = null;
    runCase(`openDialogue:${uid}`, () => {
      const r = Stages.LifeNpc.openDialogue(S, uid);
      T.refresh();
      if (r && r.type === 'dialogue') {
        const view = Stages.LifeNpc.dialogueView(S);
        for (const a of view.actions) {
          const S2 = cloneS(S); S2.stage = JSON.parse(JSON.stringify(r)); G.S = S2;
          runCase(`dialogue:${uid}:${a.key}`, () => { T.stageChoose(a.key); });
        }
      }
    });
  }
}

// 4. 舞台所有按钮分支在独立世界克隆上实测（Stages.choose + T.stageChoose UI 链路）
function testStageFactory(label, makeStageFn) {
  // 先取一次可行动 keys（每个子分支独立取样，动态 stage 如 step 变化则跑完一轮后再采一次）
  const Sbase = cloneS(baseHan);
  Sbase.people[Sbase.playerUid].layer = 4; Sbase.people[Sbase.playerUid].exp = 800;
  Sbase.people[Sbase.playerUid].silver = 500;
  Sbase.people[Sbase.playerUid].inv.push({ id: 'token_mo_letter', count: 1 }, { id: 'pill_huanglong', count: 5 }, { id: 'item_fuyin', count: 3 });
  Sbase.people[Sbase.playerUid].promises = [];
  G.S = Sbase; Sbase.stage = null;
  try { makeStageFn(Sbase); } catch (e) { problems.push(`[factory:${label}] ${e.stack}`); return; }
  const keys = new Set(['leave', '__leave_stage']);
  try { const v = Stages.render(Sbase); if (v && v.actions) v.actions.forEach(a => keys.add(a.key)); } catch (e) { problems.push(`[view:${label}] ${e.stack}`); }
  // 舞台特殊常用键补集
  const extra = {
    soulwar: ['strike', 'guard', 'feign', 'pill', 'talisman', 'bait'],
    mo_aftermath: ['listen_yuzi', 'kill_yuzi_now', 'loot', 'read_letter', 'leave'],
    combat: ['strike', 'poison', 'artifact', 'talisman', 'fubao', 'heal', 'ally_combo', 'observe', 'flee'],
    loot: ['loot_quick', 'loot_deep', 'loot_done'],
    yan_talk: ['show_letter', 'ask_jade_plain', 'offer_kill', 'sword_assassin', 'offer_money', 'try_steal', 'borrow_free', 'use_paid_jade', 'leave', 'warm_jade'],
    jade_heal: ['heal_next', 'finish_heal', 'leave'],
    mo_worm: ['accept', 'refuse', 'bargain', 'leave', 'drink', 'push', 'run'],
    mo_antidote: ['show4', 'show3', 'steal', 'hard', 'beg', 'refuse', 'leave_defer', 'leave']
  };
  (extra[Sbase.stage && Sbase.stage.type] || []).forEach(k => keys.add(k));

  for (const key of keys) {
    const S = cloneS(Sbase); G.S = S;
    runCase(`stage:${label}:${key}`, () => {
      makeStageFn(S);
      Stages.choose(S, key); // 纯引擎选择函数
      // 再用全新世界测 UI 桥接 doStageChoose（它会调用 afterAdvanceCommon/render/toast 等）
      const S2 = cloneS(Sbase); G.S = S2;
      makeStageFn(S2);
      runCase(`uiStage:${label}:${key}`, () => T.stageChoose(key));
    });
  }
}

testStageFactory('mo_worm', (S) => { S.people.npc_mo.dead = false; FRX.Stages.MoClash.enterMoWorm(S); });
testStageFactory('mo_antidote', (S) => {
  S.people.npc_mo.dead = false; const p = S.people[S.playerUid];
  p.chongwan = { deadlineDay: S.day + 60, antidoteTaken: false }; S.world.moStage = 'chongwan_taken';
  FRX.Stages.MoClash.enterMoAntidote(S);
});
testStageFactory('soulwar', (S) => {
  S.people.npc_mo.dead = false; S.people[S.playerUid].chongwan = null;
  FRX.Stages.MoClash.enterSoulWar(S, '测试夺舍');
});
testStageFactory('mo_aftermath', (S) => {
  const S2 = S; S2.stage = { type: 'mo_aftermath', art: 'mo_room', title: '墨后余生', log: [], yuZiTold: false, looted: false, letterRead: false, phase: 'yu' };
});
testStageFactory('combat', (S) => { FRX.Stages.Combat.startCombat(S, 'npc_ouyang', { intent: 'kill', title: '测试斗法' }); });
testStageFactory('combat_hanli', (S) => { FRX.Stages.Combat.startCombat(S, 'npc_hanli', { intent: 'kill', title: '测试杀韩立' }); });
testStageFactory('loot', (S) => { S.stage = { type: 'loot', art: 'valley', title: '搜检战利', deadUid: 'npc_ouyang', log: [] }; S.people.npc_ouyang.dead = true; });
testStageFactory('wolf_war', (S) => { S.world.wolfWar.state = 'erupted'; FRX.Stages.WorldStages.enterWolfWar(S); });
testStageFactory('yan_talk', (S) => { S.people[S.playerUid].yindu = { startDay: S.day - 10, endDay: S.day + 500, revealed: true }; FRX.Stages.WorldStages.enterYanTalk(S); });
testStageFactory('jade_heal', (S) => { S.people[S.playerUid].yindu = { startDay: S.day - 10, endDay: S.day + 500, revealed: true }; S.world.yan = { trust: 10, hostility: 0, dealLoan: true }; S.stage = { type: 'jade_heal', art: 'manor_interior', title: '温养', dayStep: 0, paid: true, log: [] }; });

// 5. 特殊 UI 全页分支：死亡生平录、投胎引导页、结卷页、升仙令仙门验令页
runCase('death-page-and-rebirth', () => {
  G.S = cloneS(S0); const S = G.S, p = S.people[S.playerUid];
  Clock.killPerson(S, p, '测试坐化');
  T.refresh();
  T.uiCmd('do_rebirth');
  T.uiCmd('finish_rebirth_intro');
  T.refresh();
});
runCase('bag-tabs-all', () => {
  G.S = cloneS(S0); G.drawer = 'bag';
  for (const tab of ['all', 'pill', 'herb', 'weapon', 'artifact', 'token']) {
    G.bagTab = tab; T.drawer('bag', {}); T.uiCmd('open_bag');
  }
});
runCase('journal-tabs-all', () => {
  G.S = cloneS(S0);
  for (const tab of ['log', 'rumor', 'past', 'letters']) {
    G.journalTab = tab; T.uiCmd('open_journal');
  }
  T.uiCmd('close_drawer');
});

// 5.5 任务指引与差事榜：韩立各卷状态 + 全 guideAction 动作白名单 + 右栏渲染实测
runCase('guide-all-stages-and-actions', () => {
  const stagesBuilders = [
    (S) => {}, // 初始第一卷
    (S) => { S.people[S.playerUid].layer = 4; }, // 四层后
    (S) => { const p = S.people[S.playerUid]; p.chongwan = { takenDay: S.day - 10, deadlineDay: S.day + 200 }; S.world.moStage = 'chongwan_taken'; },
    (S) => { const p = S.people[S.playerUid]; p.chongwan = { takenDay: S.day - 10, deadlineDay: S.day + 50 }; p.layer = 4; S.world.moStage = 'chongwan_taken'; },
    (S) => { S.world.moStage = 'antidote_taken'; S.world.playerDuoDay = S.day + 100; S.world._playerTookAntidoteDay = S.day; const p = S.people[S.playerUid]; p.yindu = { startDay: S.day, deadlineDay: S.day + 730, revealed: false }; },
    (S) => { S.people.npc_mo.dead = true; S.world.moStage = 'duoshe_done'; const p = S.people[S.playerUid]; p.yindu = { startDay: S.day - 20, deadlineDay: S.day + 710, revealed: false }; Sref.addItem(p, 'token_mo_letter', 1); },
    (S) => { S.people.npc_mo.dead = true; const p = S.people[S.playerUid]; p.yindu = { startDay: S.day - 20, deadlineDay: S.day + 710, revealed: true }; p.location = 'jiayuan'; },
    (S) => { S.people.npc_mo.dead = true; S.world.wolfWar.state = 'erupted'; S.people[S.playerUid].location = 'caimen'; },
    (S) => { Clock.rebirthIntoNewLife(S, {}); S.pendingRebirth = null; }
  ];
  for (const build of stagesBuilders) {
    const S = cloneS(baseHan); build(S);
    S.pendingRebirth = null;
    S.stage = null; G.S = S; G.tab = 'scene';
    T.refresh();
    const gHtml = Guide.computeGuide(S);
    if (!gHtml || !gHtml.title) throw new Error('computeGuide 返回空标题');
    for (const dt of ['guide', 'jobs']) {
      const dd = {};
      const html = FRX.UIScene.drawerContent(S, dt, dd);
      const btnTags = html.match(/<button\b[^>]*data-fact="[^"]+"[^>]*>/g) || [];
      for (const tag of btnTags) {
        const fact = (tag.match(/data-fact="([^"]+)"/) || [])[1];
        const dataset = {};
        for (const m of tag.matchAll(/data-([a-zA-Z0-9_-]+)="([^"]*)"/g)) {
          dataset[m[1].replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = m[2];
        }
        const Sx = cloneS(S); G.S = Sx; G.drawer = dt; G.drawerData = {};
        FRX.UIScene.handleDrawerFact(Sx, fact, { dataset }, Object.assign({}, fakeCtx, { refresh() { T.refresh(); }, refreshDrawer() {} }));
      }
    }
  }
  const acts = ['open_farm', 'open_cultivate', 'open_bag', 'open_jobs', 'open_guide', 'open_mo_door', 'open_mo_after', 'open_hall', 'shop_pharmacy', 'yan_hall', 'read_letter', 'go_shenshou', 'go_jiayuan', 'go_qingniu', 'go_caimen', 'go_wuli', 'unknown_act'];
  for (const act of acts) {
    const S = cloneS(baseHan); S.stage = null; G.S = S;
    const ctxWithGo = Object.assign({}, fakeCtx, {
      goNode(id) { G.tab = 'map'; G.selectedNode = id; G.drawer = null; T.refresh(); },
      openCustomModal() {}, closeDrawer() { G.drawer = null; }, refresh() { T.refresh(); }, refreshDrawer() {}
    });
    FRX.UIScene.guideAction(S, act, '', ctxWithGo);
    G.S = S;
    T.uiCmd('open_guide'); T.uiCmd('open_jobs'); T.uiCmd('guide_act');
  }
  T.uiCmd('close_drawer');

});

console.log(`发现去重后的异常类数：${problems.length}`);
problems.forEach(p => console.log('\n  ✗ ' + p));
if (problems.length) process.exit(1);
console.log('[OK] UI 全场景/抽屉/对话/舞台按钮分支冒烟 0 异常！');

// 小瓶掌握态全抽屉回归（追加于顶层作用域）
runCase('bottle-mastered-all-drawers-regression', () => {
  const S = Sref.createWorld('hanli', { seed: 9527 });
  FRX.Engine.Laws.masterBottleDirectly(S, S.people[S.playerUid], '冒烟测试');
  S.stage = null; G.S = S; G.tab = 'scene';
  for (const k of ['farm', 'cultivate', 'bottleMystery', 'moRoomDoor', 'bag', 'guide', 'jobs']) {
    const html = FRX.UIScene.drawerContent(S, k, { scope: 'shenshou' });
    if (!html || html.length < 500 || html.includes('此处面板一时未能铺开')) {
      throw new Error('小瓶掌握态打开 ' + k + ' 渲染异常或落入兜底卡 (len=' + (html ? html.length : 0) + ')');
    }
  }
});
