/* S2「血色禁地与筑基立道」（v0.9.12）专项验收门禁
 * 纯 Node + vm 加载真实模块（沿用 s1_huangfeng_verify 同一 JS_ORDER 与假 ctx）。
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
const els = new Map(), store = new Map();
const realErrors = [];
const sandbox = {
  console: { log() {}, warn() {}, error: (...a) => { realErrors.push(a.join(' ')); } },
  setTimeout, clearTimeout, setInterval, clearInterval, Math, JSON, Date, Number, String, Array, Object, Boolean, RegExp, Error, Promise, Map, Set, parseInt, parseFloat, isNaN,
  localStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k), clear: () => store.clear(), key: i => Array.from(store.keys())[i] || null, get length() { return store.size; } },
  document: {
    getElementById(id) { if (!els.has(id)) els.set(id, makeEl(id)); return els.get(id); },
    createElement() { return makeEl(''); },
    querySelector() { return null; }, querySelectorAll() { return []; },
    addEventListener() {}, removeEventListener() {},
    body: makeEl('body'), documentElement: makeEl('html')
  },
  navigator: { clipboard: { writeText() { return Promise.resolve(); } } },
  alert() {}
};
sandbox.window = sandbox; sandbox.globalThis = sandbox;
vm.createContext(sandbox);
for (const rel of JS_ORDER) vm.runInContext(fs.readFileSync(path.join(SRC, rel), 'utf8'), sandbox, { filename: rel });

const FRX = sandbox.FRX;
const Sref = FRX.Engine.State, Laws = FRX.Engine.Laws, Actions = FRX.Engine.Actions, Clock = FRX.Engine.Clock, Combat = FRX.Stages.Combat;
const CT = FRX.Engine.CanonTrack, S2 = CT.S2, Guide = FRX.Engine.Guide, UI = FRX.UIScene;
const G = FRX.UIState;

let passCount = 0;
function ok(cond, msg) {
  if (!cond) { console.error('[FAIL] ' + msg); process.exit(1); }
  passCount++;
  if (passCount % 25 === 0) console.log('  ...已通过 ' + passCount + ' 项断言');
}
function newGame(seed, rootKey, location) {
  const S = Sref.createWorld('custom', { name: '试剑散人', rootKey: rootKey || 'four', originNode: location || 'jiayuan', seed: seed || 7001 });
  S.people[S.playerUid].location = location || 'jiayuan';
  return S;
}
function pOf(S) { return S.people[S.playerUid]; }
function bagItem(p, id) { return (p.inv || []).filter(x => x.id === id).reduce((s, x) => s + (x.count || 0), 0); }
function batchBag(p, b) { return (p.inv || []).filter(x => x.id === 'pill_zhuji' && (x.batch || 'sect_grant') === b).reduce((s, x) => s + (x.count || 0), 0); }
function makeFakeCtx(S, toasts) {
  const bag = toasts || [];
  return {
    drawerData: { tab: 'blood' }, toasts: bag,
    toast(m) { bag.push(String(m || '')); }, refresh() {}, refreshDrawer() {},
    afterAdvance() {},
    openDrawer(t, d) { this.lastDrawer = [t, d]; this.drawerData = d || {}; },
    closeDrawer() { this.closed = true; }, switchTab() {}, goNode() {},
    openCustomModal() {}, closeCustomModal() {}, confirmModal() {}, setDrawerTab() {}, refreshAll() {}
  };
}
function clickFact(S, fact, dataset, ctxHolder) {
  const toasts = [];
  const ctx = ctxHolder || makeFakeCtx(S, toasts);
  const el = { dataset: Object.assign({}, dataset || {}), getAttribute(k) { return this.dataset[k] != null ? this.dataset[k] : null; } };
  UI.handleDrawerFact(S, fact, el, ctx);
  return { ctx, toasts };
}
function mkHero(S, layer, stone) {
  const p = pOf(S);
  p.location = 'huangfeng'; p.realm = '炼气'; p.layer = layer || 12;
  p.maxHp = 620; p.hp = 620; p.maxMp = 180; p.mp = 180;
  p.spiritStone = stone == null ? 300 : stone; p.sectMerit = 60;
  p.sectId = 'huangfeng'; p.sectRole = '外门弟子';
  S.flags = S.flags || {}; S.flags.shenxianClearedForAscend = true;
  Sref.addItem(p, 'item_feijian', 1);
  return p;
}
function atOpenWindow(S) { S.day = CT.S2.T_BLOOD_OPEN + 30; return S; }
function enterClean(seed, zone) {
  const S = atOpenWindow(newGame(seed, 'four', 'huangfeng'));
  mkHero(S, 11, 260);
  S2.registerTrial(S, 'sect_direct');
  const r = S2.enterTrial(S, { forceSubFail: false, forceBumped: false });
  if (!r.ok) throw new Error('测试前置入禁失败: ' + r.msg);
  if (zone) S2.ensureS2(S).zone = zone;
  return S;
}
function autoFinishCombatAndLoot(S, preferThunder) {
  for (let i = 0; i < 150; i++) {
    const st = S.stage;
    if (!st) { S2.syncTrial(S); return; }
    if (st.type === 'combat') {
      const p = pOf(S);
      if (p.dead) { S2.syncTrial(S); return; }
      Combat.combatChoose(S, preferThunder && bagItem(p, 'item_tianleizi') > 0 ? 'thunder' : 'strike');
    } else if (st.type === 'loot') {
      if (!st.searchedDeep) Combat.lootChoose(S, 'loot_deep');
      else Combat.lootChoose(S, 'loot_done');
    } else { break; }
  }
  S2.syncTrial(S);
}

// ==================== A. 原著与炼气硬门槛、封禁六十年铁律 ====================
ok(Object.keys(FRX.Data.Recipes).length === 3, 'A1 公开丹方栏恒为 3 张（不开筑基丹方）');
ok(!FRX.Data.Items.seed_yusui && !FRX.Data.Items.seed_zihou && !FRX.Data.Items.seed_tianling, 'A2 三主药无种子物品');
['herb_yusui', 'herb_zihou', 'herb_tianling'].forEach(id => {
  const it = FRX.Data.Items[id];
  ok(it && it.cat !== 'seed' && it.name.indexOf('聚气散') === -1 && it.desc.indexOf('聚气散') === -1 && it.desc.indexOf('忘忧丹') === -1, `A3 ${id} 主药物品存在、非种子且无禁用词`);
});
const canonSrc = fs.readFileSync(path.join(SRC, 'engine/canonTrack.js'), 'utf8');
ok(canonSrc.indexOf('Math.random(') === -1 && canonSrc.indexOf('.advanceDays(') === -1, 'A4 canonTrack.js 领域层无 Math.random 与直接推钟');

{
  const S = atOpenWindow(newGame(7101, 'four', 'huangfeng'));
  const p = mkHero(S, 13);
  p.realm = '筑基'; p.layer = 1;
  ok(!S2.registerTrial(S, 'sect_direct').ok, 'A5 筑基修士报名正额硬拒');
  ok(!S2.registerTrial(S, 'sect_sub').ok && !S2.registerTrial(S, 'rogue_sub').ok, 'A6 筑基修士三条报名门路全部硬拒');
  ok(!S2.enterTrial(S).ok, 'A7 筑基修士直接入禁硬拒');
  p.realm = '凡人'; p.layer = 0;
  ok(!S2.registerTrial(S, 'sect_direct').ok, 'A8 凡人凡胎不在炼气范围内同样拒入');

  const S2b = newGame(7102, 'four', 'huangfeng');
  mkHero(S2b, 11);
  S2b.day = CT.S2.T_BLOOD_OPEN - 5;
  ok(!S2.windowInfo(S2b).open && !S2.registerTrial(S2b, 'sect_direct').ok, 'A9 未到开禁窗口不得报名');
  S2b.day = CT.S2.T_BLOOD_CLOSE + 1;
  ok(!S2.windowInfo(S2b).open && !S2.registerTrial(S2b, 'sect_direct').ok && !S2.enterTrial(S2b).ok, 'A10 本届闭禁后不可再入本届');
  const wi = S2.windowInfo(S2b);
  ok(wi.label.indexOf('封禁六十年') >= 0 && wi.label.indexOf('下届仍可') === -1 && wi.label.indexOf('五年后可再') === -1, 'A11 闭禁后提示封门六十年，不误导成五年后再进');
  S2b.day = CT.S2.T_BLOOD_OPEN + 10; pOf(S2b).location = 'jiayuan';
  ok(!S2.registerTrial(S2b, 'sect_direct').ok, 'A12 人不在黄枫谷不能跨地图报名');
}

// ==================== B. 名额与替补博弈 ====================
{
  const S = atOpenWindow(newGame(7201, 'four', 'huangfeng'));
  const p = mkHero(S, 10, 100); p.sectMerit = 20;
  const r1 = S2.registerTrial(S, 'sect_direct');
  ok(r1.ok && S2.ensureS2(S).registered && p.spiritStone === 100 && p.sectMerit === 20, 'B1 炼气十层本门正额免费直领，不扣钱不扣贡献');
  ok(!S2.registerTrial(S, 'sect_direct').ok, 'B2 已报名不可重复报名');
  ok(S2.cancelRegister(S).ok && !S2.ensureS2(S).registered, 'B3 撤回报名清空状态');
  ok(!S2.enterTrial(S).ok, 'B4 撤回后无资格直接入禁');
  ok(!S2.registerTrial(S, 'sect_sub').ok, 'B5 炼气十层不可冒充低层贡献候补');
  p.layer = 7;
  const rs = S2.registerTrial(S, 'sect_sub');
  ok(rs.ok && p.sectMerit === 5 && S2.ensureS2(S).regType === 'sect_sub', 'B6 炼气七层扣 15 贡献报名替补（20→5）');
  S2.cancelRegister(S);
  p.sectMerit = 10;
  ok(!S2.registerTrial(S, 'sect_sub').ok && p.sectMerit === 10, 'B7 贡献不足 15 报名候补被拒且不扣贡献');
  ok(!S2.registerTrial(S, 'rogue_sub').ok, 'B8 本门弟子不能买散修外姓引荐');

  const Sb = atOpenWindow(newGame(7210, 'four', 'huangfeng'));
  const pb = mkHero(Sb, 7, 50); pb.sectMerit = 30;
  S2.registerTrial(Sb, 'sect_sub');
  const rbf = S2.enterTrial(Sb, { forceSubFail: true });
  ok(!rbf.ok && pOf(Sb).sectMerit === 23 && !S2.ensureS2(Sb).inTrial, 'B9 候补挤不上退回 8 贡献（30-15+8=23）且未入禁');

  const Sc = atOpenWindow(newGame(7211, 'four', 'huangfeng'));
  const pc = mkHero(Sc, 7, 50); pc.sectMerit = 30;
  S2.registerTrial(Sc, 'sect_sub');
  const rc = S2.enterTrial(Sc, { forceSubFail: false });
  ok(rc.ok && S2.ensureS2(Sc).inTrial && pc.sectMerit === 15, 'B10 候补挤进正额：成功入禁且不退贡献（净扣 15）');

  const Sr = atOpenWindow(newGame(7212, 'four', 'huangfeng'));
  const pr = mkHero(Sr, 11, 100); pr.sectId = '';
  ok(S2.registerTrial(Sr, 'rogue_sub').ok && pr.spiritStone === 40, 'B11 散修买引荐扣 60 灵石（100→40）');
  const rb = S2.enterTrial(Sr, { forceBumped: true });
  ok(!rb.ok && rb.bumped && !S2.ensureS2(Sr).inTrial && pr.spiritStone === 80, 'B12 散修被顶包：未入禁且退回 40（实亏 20 灵石，40→80）');

  const Sr2 = atOpenWindow(newGame(7213, 'four', 'huangfeng'));
  const pr2 = mkHero(Sr2, 11, 100); pr2.sectId = '';
  S2.registerTrial(Sr2, 'rogue_sub');
  const rb2 = S2.enterTrial(Sr2, { forceBumped: false });
  ok(rb2.ok && S2.ensureS2(Sr2).inTrial && pr2.spiritStone === 40, 'B13 散修未被顶包：成功入禁且不退灵石');

  let bumpedN = 0, gotInN = 0, badRefund = 0;
  for (let i = 0; i < 120; i++) {
    const Ss = atOpenWindow(newGame(90000 + i * 37, 'four', 'huangfeng'));
    const ps = mkHero(Ss, 11, 100); ps.sectId = '';
    S2.registerTrial(Ss, 'rogue_sub');
    const rr = S2.enterTrial(Ss);
    if (rr.bumped) { bumpedN++; if (ps.spiritStone !== 80) badRefund++; }
    else if (rr.ok) { gotInN++; if (ps.spiritStone !== 40) badRefund++; }
  }
  ok(badRefund === 0 && bumpedN >= 10 && bumpedN <= 48 && gotInN + bumpedN === 120, `B14 散修被顶概率实测约两成（120 样本顶包 ${bumpedN} 次）且每次退款精确`);

  const Sd = enterClean(7214, 0);
  S2.restToExit(Sd);
  ok(!S2.registerTrial(Sd, 'sect_direct').ok && !S2.enterTrial(Sd).ok, 'B15 同一届已出禁者不可重复报名/重复入禁刷灵药');
}

// ==================== C. 韩立后台自走时序挂起与 G1/G1c 保护 ====================
{
  const S0 = newGame(7301, 'five', 'jiayuan');
  while (S0.day < CT.T_RETURN + 20) { S0.day += 1; CT.tickDaily(S0); }
  ok(S0.world.canonTrack.steps.returnTrial === true, 'C0 基准对照：无禁地挂起时韩立后台在官方窗口自动归来出禁');

  const S = newGame(7302, 'four', 'huangfeng');
  mkHero(S, 11, 100);
  CT.S1.ensureS1(S).e025WatchDone = true; // 隔离 S1 E-025 旁观挂起，专门验证 S2 的禁地挂起
  S.day = CT.T_BLOOD_CLOSE - 2;
  S2.registerTrial(S, 'sect_direct');
  S2.enterTrial(S, { forceBumped: false, forceSubFail: false });
  ok(S2.holdsReturn(S) === true, 'C1 玩家尚在禁地未出，holdsReturn 为真');
  S.day = CT.T_RETURN + 3;
  ok(!CT.S1.visitorHoldsE025(S) && S2.holdsReturn(S), 'C1b 确认当前世界不受 E-025 旁观挂起干扰，唯一生效的是禁地挂起');
  CT.tickDaily(S);
  ok(S.world.canonTrack.steps.returnTrial !== true, 'C2 玩家尚未出禁时跨过 T_RETURN，后台韩立归来被禁地挂起不误结算');
  S2.restToExit(S);
  ok(!S2.ensureS2(S).inTrial && S2.holdsReturn(S) === false, 'C3 玩家出禁后挂起立即释放');
  S.day = CT.T_RETURN + 10;
  CT.tickDaily(S);
  ok(S.world.canonTrack.steps.returnTrial === true, 'C4 释放挂起后后台韩立恢复正常自走出禁');

  const Sb = atOpenWindow(newGame(7303, 'four', 'huangfeng'));
  mkHero(Sb, 11, 100);
  S2.registerTrial(Sb, 'sect_direct');
  ok(S2.holdsReturn(Sb) === false, 'C5 仅报名未入禁不触发韩立挂起');

  const SM = newGame(7304, 'four', 'huangfeng');
  SM.mode = 'hanli'; SM.playerUid = 'npc_hanli'; SM.flags.autopilotHanLi = false;
  const pm = SM.people.npc_hanli;
  pm.location = 'huangfeng'; pm.realm = '炼气'; pm.layer = 13; pm.subStage = '圆满';
  SM.day = CT.T_ZHUJI_MIN - 5;
  Sref.grantZhujiPill(SM, pm, 8, 'loot_lu');
  SM.world.canonTrack.zhujiHerbReserve = 120;
  SM.world.canonTrack.steps.returnTrial = true;
  SM.world.canonTrack.lastRefineDay = SM.day;
  const pillsB = Sref.countItem(pm, 'pill_zhuji');
  for (let i = 0; i < 95; i++) { SM.day += 1; CT.tickDaily(SM); }
  ok(!pm.canonRetreat && pm.zhujiLedger.attempts === 0 && Sref.countItem(pm, 'pill_zhuji') === pillsB && pm.realm === '炼气', 'C6 G1 手动玩家韩立备好丹与储备，过窗口不被后台扣丹、闭关或改境界');
  ok(SM.world.canonTrack.zhujiHerbReserve === 120 && pm.zhujiLedger.self_refined.got === 0, 'C7 G1c 私域储备 120 与 self_refined 账本零漂移');
}

// ==================== D. 禁地五天时间、移动、古圃库存守恒与真死 ====================
{
  const S = enterClean(7401, 0);
  const s2 = S2.ensureS2(S), p = pOf(S);
  ok(s2.inTrial && s2.hoursLeft === 120 && p.location === 'huangfeng' && s2.enteredEver, 'D1 入禁设 120 时辰预算、世界位置锚定黄枫谷防崩');
  ok(S2.ZONES.length === 5 && S2.INIT_GARDENS.yusui === 12 && S2.INIT_GARDENS.zihou === 10 && S2.INIT_GARDENS.tianling === 8, 'D2 五大区域与古圃初始总库存常量定义正确');

  const tot = { yusui: 0, zihou: 0, tianling: 0 };
  for (let z = 0; z < 5; z++) ['yusui', 'zihou', 'tianling'].forEach(hk => { tot[hk] += S2.plotInfo(S, z, hk).stock; });
  ok(tot.yusui === 12 && tot.zihou === 10 && tot.tianling === 8, `D3 全禁地古圃初始库存实测 12/10/8（实得 ${JSON.stringify(tot)}）`);

  const tv = Actions.travelTo(S, 'taiNan', 'walk');
  ok(!tv.ok && p.location === 'huangfeng' && s2.inTrial, 'D4 禁地未出禁止跨地图赶路回城');

  const dayB = S.day;
  const rHide1 = S2.hideRest(S);
  ok(rHide1.ok && rHide1.days === 1 && s2.hoursLeft === 96 && S.day === dayB, 'D5 蛰伏 1 日纯领域返回 days=1 交 UI 推钟（领域本身不改 S.day）');
  Clock.advanceDays(S, rHide1.days, {});
  ok(S.day === dayB + 1 && s2.inTrial, 'D6 UI 推钟 1 天后世界日 +1 且第五日前仍在禁地');

  ok(!S2.moveZone(S, 2).ok, 'D7 不可跨区域跳级移动（0 区不能直接跳 2 区）');
  const hm = S2.moveZone(S, 1);
  ok(hm.ok && s2.zone === 1 && s2.hoursLeft === 90, 'D8 相邻区域移动成功且扣 6 时辰');

  let gotSneakScare = 0, mismatch = 0;
  for (let i = 0; i < 36; i++) {
    if (S.stage) { autoFinishCombatAndLoot(S, false); continue; }
    if (!S2.ensureS2(S).inTrial) break;
    const zCur = S2.ensureS2(S).zone;
    const hkPick = ['zihou', 'tianling', 'yusui'].find(hk => S2.plotInfo(S, zCur, hk).stock > 0);
    if (!hkPick) { if (zCur < 4) { S2.moveZone(S, zCur + 1); continue; } else break; }
    const info = S2.plotInfo(S, zCur, hkPick);
    const stockB = info.stock, bagB = bagItem(p, info.itemId);
    S2.harvestPlot(S, hkPick, i % 2 === 0 ? 'sneak' : 'scare');
    if (S.stage && S.stage.type === 'combat') continue;
    const dStock = stockB - S2.plotInfo(S, zCur, hkPick).stock;
    const dBag = bagItem(p, info.itemId) - bagB;
    if (dStock !== dBag || dStock < 0) mismatch++;
    gotSneakScare += dBag;
  }
  ok(mismatch === 0 && gotSneakScare > 0, `D9 多轮潜采/逼退累计真实采得灵药 ${gotSneakScare} 份，每次「库存减少量===背包增加量」严格守恒`);

  const S2c = enterClean(7402, 0);
  const s2c = S2.ensureS2(S2c), pc = pOf(S2c);
  const zihouPKey = S2.plotInfo(S2c, 0, 'zihou').pKey;
  s2c.clearedPlots[zihouPKey] = true;
  const plotC = s2c.plots[0];
  let bagB0 = bagItem(pc, 'herb_zihou'), guardIt = 0;
  while (plotC.zihou > 0 && guardIt++ < 20 && s2c.inTrial) {
    const r = S2.harvestPlot(S2c, 'zihou', 'direct');
    Clock.advanceDays(S2c, Math.max(0, r.days || 0), {});
  }
  const gotFromPlot = bagItem(pc, 'herb_zihou') - bagB0;
  ok(plotC.zihou === 0 && gotFromPlot === 4, `D10 守卫清除后外林缘紫猴花古圃（分配 4 份）采至归零，4 份全部入包（实得 ${gotFromPlot}）`);
  const bagAfterEmpty = bagItem(pc, 'herb_zihou');
  ok(!S2.harvestPlot(S2c, 'zihou', 'direct').ok && bagItem(pc, 'herb_zihou') === bagAfterEmpty, 'D11 采空后再点采药硬拒且背包不多半株药');
  s2c.hoursLeft = 90;
  CT.tickDaily(S2c); CT.tickDaily(S2c);
  ok(plotC.zihou === 0 && s2c.plots[0].zihou === 0, 'D12（s2 子对象引用不变，库存保持 0） 古圃采空后跨日 tick 绝不刷新、绝不凭空再长出来');

  const S3 = enterClean(7403, 0);
  ok(S2.ensureS2(S3).inTrial && !UI.drawerContent(S3, 'sectLife', { tab: 'blood' }).includes('直接回城'), 'D13 禁地中界面无「直接回城」提前出口按钮');
  const s23 = S2.ensureS2(S3);
  s23.hoursLeft = 4;
  S3.day = s23.entryDay + 4;
  S2.daily(S3);
  ok(s23.inTrial, 'D14 未满五日（尚余 4 时辰）不会被误送出禁地');
  S3.day = s23.entryDay + 5;
  S2.daily(S3);
  ok(!s23.inTrial && s23.exited && pOf(S3).location === 'huangfeng', 'D15 满五日出口重开后玩家自动被送出禁地且回到黄枫谷');

  const S4 = enterClean(7404, 0);
  const dayB4 = S4.day;
  const re = S2.restToExit(S4);
  ok(re.ok && re.days === 5 && S2.ensureS2(S4).exited && !S2.ensureS2(S4).inTrial, 'D16 restToExit 返回剩余 5 天并结清禁地状态');
  const beforeReDay = S4.day;
  clickFact(S4, 's2RestExit', {});
  ok(S2.ensureS2(S4).exited && !S2.ensureS2(S4).inTrial && S4.day === beforeReDay, 'D17 重复点击苟活出口按钮不会重复结算或二次推钟');
  ok(S4.day >= dayB4, 'D17b 苟活出口后世界时间只增不减');

  const Sd = enterClean(7405, 4);
  const pd = pOf(Sd);
  Clock.killPerson(Sd, pd, '血禁妖兽撕杀', 'npc_s2_mojiao');
  CT.tickDaily(Sd);
  const s2d = S2.ensureS2(Sd);
  ok(pd.dead === true && !s2d.inTrial && s2d.diedInTrial === true, 'D18 玩家死在禁地就是真死：领域同步只清理禁地标记，绝不原地满血复活');

  const Sp = atOpenWindow(newGame(7406, 'four', 'huangfeng'));
  const pp = mkHero(Sp, 11, 100);
  const stB = pp.spiritStone;
  ok(S2.buyPrep(Sp, 'item_tianleizi').ok && bagItem(pp, 'item_tianleizi') === 1 && pp.spiritStone === stB - 45, 'D19 私下购买天雷子扣 45 灵石且得 1 颗实物');
  ok(S2.buyPrep(Sp, 'item_tianleizi').ok && !S2.buyPrep(Sp, 'item_tianleizi').ok && bagItem(pp, 'item_tianleizi') === 2, 'D20 天雷子筹备渠道限购 2 颗，第 3 次硬拒');
  ok(S2.buyPrep(Sp, 'item_wangchen').ok && bagItem(pp, 'item_wangchen') === 1, 'D21 私下购买无忧针与忘尘丹得针药实物');
}

// ==================== E. 原生斗法入战→胜利→搜身链 ====================
{
  const S = enterClean(7501, 0);
  const p = mkHero(S, 13, 100); p.maxHp = 1500; p.hp = 1500; p.maxMp = 300; p.mp = 300;
  const s2 = S2.ensureS2(S);
  const beforeGuardStock = S2.plotInfo(S, 0, 'zihou').stock;
  const rf = S2.harvestPlot(S, 'zihou', 'fight');
  ok(rf.combat === true && S.stage && S.stage.type === 'combat', 'E1 硬打守卫开启原生斗法舞台');
  ok(S2.plotInfo(S, 0, 'zihou').stock === beforeGuardStock && !S2.plotInfo(S, 0, 'zihou').cleared, 'E2 仅开启斗法尚未打赢前不偷扣库存也不预置 cleared');
  autoFinishCombatAndLoot(S, false);
  ok(!S.stage && s2.clearedPlots[S2.plotInfo(S, 0, 'zihou').pKey] === true && S2.plotInfo(S, 0, 'zihou').cleared === true, 'E3 击杀守卫并收尾搜身后守卫标记已除');
  ok(S2.plotInfo(S, 0, 'zihou').stock === beforeGuardStock, 'E4 守卫伏诛本身不吞古圃灵药，古圃 stock 保持不变');
  const rAfter = S2.harvestPlot(S, 'zihou', 'direct');
  ok(rAfter.ok && rAfter.got === 1 && S2.plotInfo(S, 0, 'zihou').stock === beforeGuardStock - 1, 'E5 守卫已除后可直接安心采药且库存 -1');
}

// ==================== F. 封岳双路径、南宫婉、烈阳花针药、墨蛟 ====================
function mkFengyueReady(seed) {
  const S = enterClean(seed, 2);
  const p = mkHero(S, 13, 100); p.maxHp = 2500; p.hp = 2500; p.maxMp = 400; p.mp = 400;
  Sref.addItem(p, 'item_feijian', 2);
  return S;
}
{
  const S = mkFengyueReady(7601), p = pOf(S);
  const fjB = bagItem(p, 'item_feijian');
  const r = S2.fengyueChoose(S, 'precise');
  ok(r.combat === true && S.stage && S.stage.type === 'combat', 'F1 精准截杀封岳开启原生斗法');
  autoFinishCombatAndLoot(S, false);
  ok(S2.ensureS2(S).fengyueDone && S2.ensureS2(S).fengyueKilledBy === 'precise', 'F2 精准杀封岳成功且记录击杀方式为精准截杀');
  ok(bagItem(p, 'item_wuxue') === 1 && bagItem(p, 'fubao_fengyue') === 1, 'F3 精准杀并仔细搜身：乌靴 1 双与符宝 1 枚均落入囊中');
  ok(bagItem(p, 'item_feijian') >= fjB + 1, 'F4 精准杀保全储物袋：封岳袋内飞剑等财物未被焚毁');
  const bootB = bagItem(p, 'item_wuxue');
  ok(!S2.fengyueChoose(S, 'precise').ok && !S2.fengyueChoose(S, 'thunder').ok && bagItem(p, 'item_wuxue') === bootB, 'F5 封岳事件只可了结一次，绝不重复刷新或重复掉宝');

  const St = mkFengyueReady(7602), pt = pOf(St);
  Sref.addItem(pt, 'item_tianleizi', 1);
  const stoneB = pt.spiritStone, fjB2 = bagItem(pt, 'item_feijian'), hldB = bagItem(pt, 'pill_huanglong');
  const rt = S2.fengyueChoose(St, 'thunder', { forceThunderHit: true });
  ok(rt.ok && rt.mode === 'thunder_kill' && bagItem(pt, 'item_tianleizi') === 0, 'F6a 天雷子轰杀封岳成功且消耗 1 颗天雷子实物');
  ok(bagItem(pt, 'item_wuxue') === 1 && bagItem(pt, 'fubao_fengyue') === 1, 'F6b 天雷子轰杀后乌靴 1 双与符箓形态符宝 1 枚留存到手');
  ok(pt.spiritStone === stoneB && bagItem(pt, 'item_feijian') === fjB2 && bagItem(pt, 'pill_huanglong') === hldB, 'F6c 铁则验证：封岳储物袋灵石、飞剑法器、丹瓶随人化灰，未给玩家多掉一块灵石一件法器');
  ok(!St.stage, 'F6d 天雷子当场轰杀无需进入斗法舞台');

  const Sf = mkFengyueReady(7603), pf = pOf(Sf);
  Sref.addItem(pf, 'item_tianleizi', 1);
  const fjBf = bagItem(pf, 'item_feijian'), hldBf = bagItem(pf, 'pill_huanglong');
  const rf2 = S2.fengyueChoose(Sf, 'thunder', { forceThunderFail: true });
  ok(rf2 && rf2.combat === true && Sf.stage && Sf.stage.type === 'combat' && S2.ensureS2(Sf).inTrial, 'F7a 天雷子被护身玉符挡下时开启残血反扑斗法');
  autoFinishCombatAndLoot(Sf, false);
  ok(S2.ensureS2(Sf).fengyueDone && bagItem(pf, 'item_wuxue') === 1 && bagItem(pf, 'fubao_fengyue') === 1, 'F7b 残血反扑战后仍能取得乌靴与符宝');
  ok(bagItem(pf, 'item_feijian') === fjBf && bagItem(pf, 'pill_huanglong') === hldBf, 'F7c 天雷余火已毁储物袋：后续斗法取胜搜身也搜不出他的飞剑与黄龙丹');

  // F8 斗法中掷天雷子将敌炸死 → 通用 _s2BurnBag 过滤只留 fireproof 乌靴与符宝
  const Sg = mkFengyueReady(7604), pg = pOf(Sg);
  S2.fengyueChoose(Sg, 'precise');
  const foeG = Sg.people['npc_s2_fengyue'];
  ok(foeG && foeG.inv.some(x => x.id === 'item_feijian'), 'F8a 封岳本体物化时确实携带储物袋法器');
  foeG.hp = 10; Sg.stage.foeSnap.hp = 10; // 保证下一颗天雷子（189~231伤害）当场炸死触发 _killedByThunder
  const fjBg = bagItem(pg, 'item_feijian');
  Sref.addItem(pg, 'item_tianleizi', 1);
  Combat.combatChoose(Sg, 'thunder');
  ok(Sg.stage && Sg.stage.type === 'loot', 'F8b 斗法中掷天雷子当场轰杀后进入搜身舞台');
  Combat.lootChoose(Sg, 'loot_deep'); Combat.lootChoose(Sg, 'loot_done');
  S2.syncTrial(Sg);
  ok(bagItem(pg, 'item_wuxue') === 1 && bagItem(pg, 'fubao_fengyue') === 1, 'F8c 通用斗法天雷炸死后搜身同样只拿到乌靴与符宝');
  ok(bagItem(pg, 'item_feijian') === fjBg, 'F8d 通用斗法天雷炸死触发毁袋钩子：封岳袋内飞剑未落入玩家背包');

  // F9 乌靴逃脱加成与名物传闻标记
  const Sp = newGame(7605, 'four', 'huangfeng');
  const pesc = mkHero(Sp, 9, 50);
  const foeP = { layer: 12, realm: '炼气', spiritSense: pesc.spiritSense || 20 };
  const escNo = Laws.escapeChance(Sp, pesc, foeP);
  Sref.addItem(pesc, 'item_wuxue', 1);
  const escYes = Laws.escapeChance(Sp, pesc, foeP);
  ok(Math.round((escYes - escNo) * 100) === 12, `F9 乌靴遁速加成精确 +12%（差值 ${Math.round((escYes - escNo) * 100)}%）`);
  ok(FRX.Data.Items.item_wuxue.fireproof && FRX.Data.Items.fubao_fengyue.fireproof && FRX.Data.Items.item_wuxue.fameTag, 'F10 乌靴与符宝均具防火属性且乌靴带名物风声标签');

  // F11 南宫婉压制存在：不可杀不可刷，退则安，偷则大概率重创
  const Sn = enterClean(7606, 1);
  const htmlNg = UI.drawerContent(Sn, 'sectLife', { tab: 'blood' });
  ok(htmlNg.indexOf('屏息敛气') >= 0 && !htmlNg.includes('南宫婉') || htmlNg.includes('掩月宗'), 'F11a 乌龙潭遭遇卡正常渲染且强调屏息恭退');
  ok(htmlNg.indexOf('data-fact="s2Nangong"') >= 0 && !htmlNg.includes('s2Harvest" data-herb="nangong'), 'F11b 南宫婉绝无「攻击她/采她人」式击杀按钮');
  const rn = S2.nangongChoose(Sn, 'retreat');
  ok(rn.ok && S2.ensureS2(Sn).nangongDone && S2.ensureS2(Sn).nangongMode === 'retreat', 'F11c 南宫婉恭退路径安全脱身');
  ok(!S2.nangongChoose(Sn, 'steal').ok, 'F11d 恭退后不可再反复偷采刷药');

  let stealOk = 0, stealFail = 0, ngBad = 0;
  for (let i = 0; i < 50; i++) {
    const Ss = enterClean(80000 + i * 13, 1);
    const ps = pOf(Ss); ps.spiritStone = 30; ps.maxHp = 300; ps.hp = 300;
    const before = bagItem(ps, 'herb_zihou');
    const rr = S2.nangongChoose(Ss, 'steal');
    if (rr.mode === 'steal_ok') {
      stealOk++;
      if (bagItem(ps, 'herb_zihou') !== before + 1 || ps.hp !== 270) ngBad++;
    } else if (rr.mode === 'steal_fail') {
      stealFail++;
      if (bagItem(ps, 'herb_zihou') !== before || ps.hp !== 72 || ps.spiritStone < 18) ngBad++;
    } else ngBad++;
  }
  ok(ngBad === 0, 'F11e 南宫婉偷采每次结算精确：得手恰多 1 株紫猴花且气血 -30；失手不得药、气血跌至 24%、灵石丢失不超 12');
  ok(stealOk + stealFail === 50 && stealFail >= 32, `F11f 南宫婉偷采 50 次：仅 ${stealOk} 次得手、${stealFail} 次被重创抛飞，压制存在绝不可刷杀爆宝`);
}

// ==================== G. 烈阳花针药实物门、墨蛟秘藏一次性、筑基立道守恒链 ====================
function mkLieyangCleared(seed, giveWc) {
  const S = enterClean(seed, 3);
  const p = mkHero(S, 13, 100); p.maxHp = 2500; p.hp = 2500; p.maxMp = 400; p.mp = 400;
  const r = S2.lieyangChoose(S, 'fight');
  if (!r.combat) throw new Error('烈阳花开战失败');
  autoFinishCombatAndLoot(S, false);
  if (giveWc) Sref.addItem(p, 'item_wangchen', 1);
  return S;
}
{
  const S = mkLieyangCleared(7701, false), p = pOf(S), s2 = S2.ensureS2(S);
  ok(s2.lieyangStep === 2 && bagItem(p, 'item_yinshu') === 1, 'G1 斩杀赤脚武痴并仔细搜身后，状态进入待善后且唯一银色书页真实入包');
  const eNo = S2.lieyangAfter(S, 'erase');
  ok(!eNo.ok && s2.lieyangStep === 2 && bagItem(p, 'herb_lieyang') === 0, 'G2 行囊中无针药实物时点抹忆硬拒：不凭空抹忆、不结算善后');
  Sref.addItem(p, 'item_wangchen', 1);
  const eYes = S2.lieyangAfter(S, 'erase');
  ok(eYes.ok && s2.lieyangStep === 3 && s2.lieyangMode === 'erased' && bagItem(p, 'item_wangchen') === 0 && bagItem(p, 'herb_lieyang') === 1, 'G3 有针药实物时扣除 1 份针药、令其只忘半日并赠烈阳花 1 株');
  ok(!S2.lieyangAfter(S, 'erase').ok && bagItem(p, 'herb_lieyang') === 1 && bagItem(p, 'item_yinshu') === 1, 'G4 善后只可一次，不重复发烈阳花也不双发银色书页');

  const Sf = mkLieyangCleared(7702, false), pf = pOf(Sf), sf = S2.ensureS2(Sf);
  const rf = S2.lieyangAfter(Sf, 'friend');
  ok(rf.ok && sf.lieyangMode === 'friend' && bagItem(pf, 'herb_lieyang') === 1 && bagItem(pf, 'item_wangchen') === 0, 'G5 坦诚结交路线不耗针药且正常赠烈阳花');

  // 墨蛟秘藏与古池一次性
  const Sm = enterClean(7703, 4);
  const pm = mkHero(Sm, 13, 100); pm.maxHp = 2800; pm.hp = 2800; pm.maxMp = 400; pm.mp = 400;
  ok(S2.mojiaoChoose(Sm, 'treasure').ok === false, 'G6 墨蛟未伏诛时不可直接领秘藏');
  const rm = S2.mojiaoChoose(Sm, 'fight');
  ok(rm.combat === true, 'G7 墨蛟战开启原生斗法');
  autoFinishCombatAndLoot(Sm, false);
  const sm = S2.ensureS2(Sm);
  ok(sm.mojiaoDone === true, 'G8 墨蛟伏诛后标记 mojiaoDone');
  const lsB = pm.spiritStone, zihB = bagItem(pm, 'herb_zihou');
  ok(S2.mojiaoChoose(Sm, 'treasure').ok && pm.spiritStone === lsB + 45 && bagItem(pm, 'herb_zihou') === zihB + 1, 'G9 秘藏首次领取精确加 45 灵石与 1 株库藏紫猴花');
  ok(!S2.mojiaoChoose(Sm, 'treasure').ok && pm.spiritStone === lsB + 45, 'G10 秘藏不可重复领取');
  const expB = pm.exp || 0;
  ok(S2.mojiaoChoose(Sm, 'pool').ok && (pm.exp || 0) === expB + 260, 'G11 古池仙缘一次性增加修为经验 260');
  ok(!S2.mojiaoChoose(Sm, 'pool').ok && (pm.exp || 0) === expB + 260, 'G12 古池仙缘不可重复刷属性');

  // 出禁清点：上缴 sect_grant 守恒
  const Su = enterClean(7704, 0);
  const pu = pOf(Su);
  S2.restToExit(Su);
  Sref.addItem(pu, 'herb_yusui', 3); Sref.addItem(pu, 'herb_zihou', 2); Sref.addItem(pu, 'herb_tianling', 2);
  const lsU = pu.spiritStone, meritU = pu.sectMerit, sgB = batchBag(pu, 'sect_grant');
  const ru = S2.checkoutHerbs(Su, 'submit_all');
  ok(ru.ok && ru.msg.indexOf('sect_grant') === -1 && ru.msg.indexOf('批次') === -1, 'G13 上缴清点返回干净中文文案（不泄露内部批次 key 字样）');
  ok(bagItem(pu, 'herb_yusui') === 0 && bagItem(pu, 'herb_zihou') === 0 && bagItem(pu, 'herb_tianling') === 0, 'G14 上缴后背包三主药全部缴清');
  ok(batchBag(pu, 'sect_grant') === sgB + 2 && pu.spiritStone === lsU + 28 && pu.sectMerit === meritU + 140, `G15 7 份主药折赐 2 粒宗门赐丹并赏灵石 28 贡献 140（实得丹差 ${batchBag(pu, 'sect_grant') - sgB}）`);
  const zl = pu.zhujiLedger.sect_grant;
  ok(zl.got - zl.used === batchBag(pu, 'sect_grant'), 'G16 筑基丹账本守恒：sect_grant 净持有 === 背包该来源实物数');
  ok(!S2.checkoutHerbs(Su, 'submit_all').ok, 'G17 出禁清点只办一次不可重复领丹');

  // 上缴封顶 6 粒
  const Scap = enterClean(7705, 0);
  const pcap = pOf(Scap);
  S2.restToExit(Scap);
  Sref.addItem(pcap, 'herb_yusui', 10); Sref.addItem(pcap, 'herb_zihou', 10); Sref.addItem(pcap, 'herb_tianling', 10);
  const sgCapB = batchBag(pcap, 'sect_grant');
  S2.checkoutHerbs(Scap, 'submit_all');
  ok(batchBag(pcap, 'sect_grant') - sgCapB === 6, 'G18 30 份主药上缴最多折赐 6 粒封顶，防刷爆丹药通胀');

  // 私留盘查：无裹藏被搜出扣贡献没收 vs 有破布裹藏瞒过率高
  let caughtN = 0, keptN = 0, privateBad = 0;
  for (let i = 0; i < 40; i++) {
    const S1p = enterClean(9000 + i * 7, 0);
    const p1 = pOf(S1p); p1.sectMerit = 100;
    S2.restToExit(S1p);
    Sref.addItem(p1, 'herb_zihou', 2); Sref.addItem(p1, 'herb_tianling', 1);
    S2.checkoutHerbs(S1p, 'keep_private');
    const pk = S2.ensureS2(S1p).privateKept;
    if (pk === 'caught') { caughtN++; if (bagItem(p1, 'herb_zihou') !== 0 || p1.sectMerit !== 20) privateBad++; }
    else if (pk === 'kept') { keptN++; if (bagItem(p1, 'herb_zihou') !== 2 || p1.sectMerit !== 100) privateBad++; }
    else privateBad++;
  }
  ok(privateBad === 0 && caughtN > 0 && keptN > 0, `G19 无裹藏私留实测被查抄 ${caughtN} 次（没收全药扣至多80贡献）/瞒过 ${keptN} 次（全留包内贡献不变），边界严格自洽`);

  let wrapCaught = 0, wrapKept = 0;
  for (let i = 0; i < 50; i++) {
    const S2p = enterClean(19000 + i * 11, 0);
    const p2 = pOf(S2p);
    S2.restToExit(S2p);
    Sref.addItem(p2, 'herb_zihou', 2);
    Sref.addItem(p2, 'item_liebu', 1); CT.S1.ensureS1(S2p).liebuWrapped = true; // 已开启的旧灰破布裹藏
    const concealLv = FRX.Engine.CanonTrack.S1.concealmentLevel(S2p);
    if (concealLv <= 0) ok(false, 'G20 测试前置：item_liebu 应提供破布裹藏加成');
    S2.checkoutHerbs(S2p, 'keep_private');
    if (S2.ensureS2(S2p).privateKept === 'kept') wrapKept++; else wrapCaught++;
  }
  ok(wrapKept > wrapCaught * 4, `G21 有破布裹藏私留瞒过率显著占优（50 次瞒过 ${wrapKept}、被搜 ${wrapCaught}）`);

  // 岳麓殿专用自炼：不碰 Recipes 与 zhujiHerbReserve、守恒入账 self_refined
  const Sf2 = enterClean(7706, 0);
  const pf2 = pOf(Sf2);
  S2.restToExit(Sf2);
  Sf2.world.canonTrack.zhujiHerbReserve = 120;
  pf2.zhujiHerbReserve = 77; // 若存在角色级储备字段也一并监控
  Sref.addItem(pf2, 'herb_yusui', 2); Sref.addItem(pf2, 'herb_zihou', 2); Sref.addItem(pf2, 'herb_tianling', 1);
  pf2._difuFireCharges = 0;
  ok(!S2.forgeZhuji(Sf2).ok && bagItem(pf2, 'herb_yusui') === 2, 'G22 未租地火余量时不可开炉，药材原样不动');
  pf2._difuFireCharges = 1;
  const selfB = batchBag(pf2, 'self_refined');
  const rf3 = S2.forgeZhuji(Sf2);
  ok(rf3.ok && rf3.days === 10 && rf3.n >= 3 && rf3.n <= 4 && rf3.msg.indexOf('self_refined') === -1 && rf3.msg.indexOf('批次') === -1, `G23 专用自炼成功成丹 ${rf3.n} 粒并返回 days=10、文案干净`);
  ok(bagItem(pf2, 'herb_yusui') === 0 && bagItem(pf2, 'herb_zihou') === 0 && bagItem(pf2, 'herb_tianling') === 0 && pf2._difuFireCharges === 0, 'G24 开炉精确扣背包 2/2/1 主药与 1 次地火余量');
  ok(batchBag(pf2, 'self_refined') === selfB + rf3.n, 'G25 自炼筑基丹全部记入 self_refined 实物批次并落背包');
  ok(pf2.zhujiLedger.self_refined.got - pf2.zhujiLedger.self_refined.used === batchBag(pf2, 'self_refined'), 'G26 self_refined 账本与背包实物守恒');
  ok(Sf2.world.canonTrack.zhujiHerbReserve === 120 && pf2.zhujiHerbReserve === 77 && Object.keys(FRX.Data.Recipes).length === 3, 'G27 自炼全程不动后台韩立私域储备、不碰玩家储备、不改 Recipes=3');

  // UI 真实按钮点击 s2Forge 走 finishS1Result 推钟
  const Sui = atOpenWindow(newGame(7707, 'four', 'huangfeng'));
  const pui = mkHero(Sui, 11, 100);
  pui._difuFireCharges = 1;
  Sref.addItem(pui, 'herb_yusui', 2); Sref.addItem(pui, 'herb_zihou', 2); Sref.addItem(pui, 'herb_tianling', 1);
  const dayUiB = Sui.day, selfUiB = batchBag(pui, 'self_refined');
  const yueluHtml = UI.drawerContent(Sui, 'sectLife', { tab: 'yuelu' });
  ok(yueluHtml.includes('data-fact="s2Forge"') && yueluHtml.indexOf('批次') === -1 && yueluHtml.indexOf('self_refined') === -1, 'G28 岳麓殿页签挂载自炼专用卡且页面可见文案无工程词');
  clickFact(Sui, 's2Forge', { }, null);
  ok(batchBag(pui, 'self_refined') >= selfUiB + 3 && Sui.day >= dayUiB + 1 && Sui.day <= dayUiB + 10, `G29 真实点击 s2Forge 后成丹入账且世界时钟推进（推进 ${Sui.day - dayUiB} 天，受交互事件截停不后退）`);

  // 大功特兑 1200 限 1 粒
  const Smr = atOpenWindow(newGame(7708, 'four', 'huangfeng'));
  const pmr = mkHero(Smr, 11, 100); pmr.sectMerit = 1199;
  ok(!S2.redeemMeritPill(Smr).ok && pmr.sectMerit === 1199, 'G30 贡献 1199 差 1 点也不可特兑');
  pmr.sectMerit = 1200;
  const sgBmr = batchBag(pmr, 'sect_grant');
  const rmr = S2.redeemMeritPill(Smr);
  ok(rmr.ok && pmr.sectMerit === 0 && batchBag(pmr, 'sect_grant') === sgBmr + 1 && S2.ensureS2(Smr).meritPillRedeemed, 'G31 满 1200 贡献特兑成功扣至 0、得 1 粒宗门赐丹');
  pmr.sectMerit = 3000;
  ok(!S2.redeemMeritPill(Smr).ok && batchBag(pmr, 'sect_grant') === sgBmr + 1, 'G32 大功特兑每人一生限 1 粒，补足贡献也不可再兑');

  // 师门召见与青元剑诀
  const Sli = enterClean(7709, 0);
  const pli = pOf(Sli);
  S2.restToExit(Sli);
  const sgBli = batchBag(pli, 'sect_grant');
  const rli = S2.liMeet(Sli, 'accept');
  ok(rli.ok && pli.liDisciple && pli.swordManual && pli.swordManual.lv === 1 && batchBag(pli, 'sect_grant') === sgBli + 1, 'G33 应下李化元记名召见：得师门赠丹 1 粒（入 sect_grant）与剑诀入门');
  ok(!S2.liMeet(Sli, 'accept').ok && batchBag(pli, 'sect_grant') === sgBli + 1, 'G34 召见只可应一次不重复发丹');
  const Sli2 = enterClean(7710, 0);
  S2.restToExit(Sli2);
  const sgBli2 = batchBag(pOf(Sli2), 'sect_grant');
  S2.liMeet(Sli2, 'decline');
  ok(S2.ensureS2(Sli2).liMeetingDone === 'declined' && batchBag(pOf(Sli2), 'sect_grant') === sgBli2 && !pOf(Sli2).swordManual, 'G35 婉拒召见无赠丹无剑诀但干净落状态');

  // 剑诀伤害加成：同种子状态对比有/无 lv=2 剑诀的法术伤害
  const SA = atOpenWindow(newGame(88801, 'four', 'huangfeng'));
  mkHero(SA, 12, 100);
  const SB = JSON.parse(JSON.stringify(SA));
  pOf(SA).swordManual = { name: '青元剑诀', lv: 2, exp: 0 };
  const foeBase = JSON.parse(JSON.stringify(Object.values(SA.people).find(q => q.uid !== SA.playerUid)));
  let higherAll = 0, zeroDriftB = 0;
  for (let k = 0; k < 30; k++) {
    SA.rngState = 5000 + k * 97; SB.rngState = 5000 + k * 97;
    const pa = pOf(SA), pb = pOf(SB);
    pa.mp = pa.maxMp = 300; pb.mp = pb.maxMp = 300;
    const fa = JSON.parse(JSON.stringify(foeBase)), fb = JSON.parse(JSON.stringify(foeBase));
    fa.hp = fa.maxHp = 50000; fb.hp = fb.maxHp = 50000;
    const ra = Laws.resolveStrike(SA, pa, fa, 'artifact');
    SA.rngState = 5000 + k * 97;
    const rb = Laws.resolveStrike(SB, pb, fb, 'artifact');
    if (ra.dmg > rb.dmg) higherAll++;
    const SNo = JSON.parse(JSON.stringify(SB)), SNo2 = JSON.parse(JSON.stringify(SB));
    SNo.rngState = 777; SNo2.rngState = 777;
    pOf(SNo).mp = 300; pOf(SNo2).mp = 300;
    const fn1 = JSON.parse(JSON.stringify(foeBase)), fn2 = JSON.parse(JSON.stringify(foeBase));
    fn1.hp = fn1.maxHp = 50000; fn2.hp = fn2.maxHp = 50000;
    const dNo1 = Laws.resolveStrike(SNo, pOf(SNo), fn1, 'strike').dmg;
    const dNo2 = Laws.resolveStrike(SNo2, pOf(SNo2), fn2, 'strike').dmg;
    if (dNo1 === dNo2) zeroDriftB++;
  }
  ok(higherAll === 30 && zeroDriftB === 30, `G36 剑诀 lv2 同种子对比法术伤害 30 次全部提升（实升 ${higherAll}/30），未学者同种子零漂移（${zeroDriftB}/30）`);

  const Sst = atOpenWindow(newGame(7711, 'four', 'huangfeng'));
  const pst = mkHero(Sst, 11, 100);
  Sref.addItem(pst, 'item_yinshu', 1);
  const expStB = pst.exp || 0;
  const rst1 = S2.studyBook(Sst);
  ok(rst1.ok && rst1.days === 5 && pst.swordManual && pst.swordManual.lv === 1 && (pst.exp || 0) === expStB + 150, 'G37 银色书页参研入门剑诀：耗时 5 日、修为经验 +150');
  ok(!S2.studyBook(Sst).ok, 'G38 剑诀参研 15 日冷却内不可连点刷属性');
  Sst.day += 16;
  ok(S2.studyBook(Sst).ok && pst.swordManual.lv === 2, 'G39 冷却满 15 日后可继续参研至剑诀第 2 层');
}

// ==================== H. 全页签全按钮真实点击扫荡 + 可见文案卫生 + 指引/热点 ====================
const rawBadWords = ['掌天瓶', 'loot_lu', 'sect_grant', 'self_refined', 'unknown_4th', '批次', '互斥', '实物守恒', '非实物', '待核', '墒', 'E-02', 'E-03', 'E-0', 'herb_yusui', 'herb_zihou', 'fubao_'];
const visibleBadWords = rawBadWords.concat(['item_wuxue', 'item_tianleizi', 'item_wangchen', 'item_yinshu']);
const sweepErrors = [];

const bloodScenarios = [
  ['窗口外未报名', (S, p) => { S.day = 1200; mkHero(S, 8, 100); }],
  ['正额窗口可报名', (S, p) => { atOpenWindow(S); mkHero(S, 10, 200); }],
  ['贡献候补没钱', (S, p) => { atOpenWindow(S); mkHero(S, 7, 10); p.sectMerit = 3; }],
  ['散修有钱可买引荐', (S, p) => { atOpenWindow(S); mkHero(S, 11, 90); p.sectId = ''; }],
  ['已报名正额待入禁', (S, p) => { atOpenWindow(S); mkHero(S, 10, 100); S2.registerTrial(S, 'sect_direct'); }],
  ['已报名散修候补', (S, p) => { atOpenWindow(S); mkHero(S, 11, 100); p.sectId = ''; S2.registerTrial(S, 'rogue_sub'); }],
  ['筑基修士被拒', (S, p) => { atOpenWindow(S); mkHero(S, 12, 100); p.realm = '筑基'; p.layer = 1; }],
  ['闭禁封门六十年', (S, p) => { mkHero(S, 11, 100); S.day = CT.S2.T_BLOOD_CLOSE + 20; }],
  ['禁地内区0初探', (S, p) => { enterInto(S, p, 0); }],
  ['禁地内区1乌龙潭', (S, p) => { enterInto(S, p, 1); }],
  ['禁地内区2封岳未决有天雷', (S, p) => { enterInto(S, p, 2); Sref.addItem(p, 'item_tianleizi', 2); }],
  ['禁地内区3烈阳花未决', (S, p) => { enterInto(S, p, 3); }],
  ['禁地内区3待抹忆无针药', (S, p) => { enterInto(S, p, 3); S2.ensureS2(S).lieyangStep = 2; S2.ensureS2(S).lieyangStep = 2; p.inv = p.inv.filter(x => x.id !== 'item_wangchen'); }],
  ['禁地内区3待抹忆有针药', (S, p) => { enterInto(S, p, 3); S2.ensureS2(S).lieyangStep = 2; Sref.addItem(p, 'item_wangchen', 1); }],
  ['禁地内区4墨蛟未除', (S, p) => { enterInto(S, p, 4); }],
  ['禁地内区4墨蛟已伏诛', (S, p) => { enterInto(S, p, 4); S2.ensureS2(S).mojiaoDone = true; }],
  ['禁地内重伤濒危状态', (S, p) => { enterInto(S, p, 0); p.hp = 30; S2.ensureS2(S).trialNote = '测试简报：前一场恶斗之后你负了重伤。'; }],
  ['出禁待清点有主药无裹藏', (S, p) => { enterInto(S, p, 0); S2.restToExit(S); Sref.addItem(p, 'herb_yusui', 4); Sref.addItem(p, 'herb_tianling', 3); }],
  ['出禁待清点有主药有破布', (S, p) => { enterInto(S, p, 0); S2.restToExit(S); Sref.addItem(p, 'herb_zihou', 4); Sref.addItem(p, 'item_liebu', 1); CT.S1.ensureS1(S).liebuWrapped = true; }],
  ['出禁已上交且大功可兑', (S, p) => { enterInto(S, p, 0); S2.restToExit(S); p.sectMerit = 1500; S2.checkoutHerbs(S, 'submit_all'); }],
  ['出禁私留被抄', (S, p) => { enterInto(S, p, 0); S2.restToExit(S); S2.ensureS2(S).checkoutDone = true; S2.ensureS2(S).privateKept = 'caught'; }],
  ['出禁私留瞒过且已召见', (S, p) => { enterInto(S, p, 0); S2.restToExit(S); S2.ensureS2(S).checkoutDone = true; S2.ensureS2(S).privateKept = 'kept'; S2.ensureS2(S).liMeetingDone = 'accepted'; p.swordManual = { name: '青元剑诀', lv: 2, exp: 0 }; Sref.addItem(p, 'item_yinshu', 1); Sref.addItem(p, 'pill_zhuji', 2, { batch: 'sect_grant' }); Sref.syncZhujiBagLedger && Sref.syncZhujiBagLedger(p); }]
];

function enterInto(S, p, zone) {
  atOpenWindow(S); mkHero(S, 12, 300);
  S2.registerTrial(S, 'sect_direct');
  S2.enterTrial(S, { forceBumped: false, forceSubFail: false });
  S2.ensureS2(S).zone = zone;
}

bloodScenarios.forEach(([name, setupFn], idx) => {
  const baseS = newGame(60000 + idx * 31, 'four', 'huangfeng');
  setupFn(baseS, pOf(baseS));
  baseS.stage = null;
  G.S = baseS; G.drawer = 'sectLife'; G.drawerData = { tab: 'blood' };
  const html = UI.drawerContent(baseS, 'sectLife', { tab: 'blood' });
  const plainText = html.replace(/<[^>]+>/g, '');
  const engId = plainText.match(/[a-z]{3,}_[a-z_]{2,}/g);
  const textClean = rawBadWords.every(w => html.indexOf(w) < 0) && visibleBadWords.every(w => plainText.indexOf(w) < 0) && !engId;
  ok(html.length > 400 && plainText.length > 150, `H1-${idx + 1} 「${name}」blood 页签渲染非空且正文可读`);
  ok(textClean, `H1-${idx + 1} 「${name}」blood 页签 HTML、可见文本零禁词/内部 key/英文标识`);

  const btnTags = html.match(/<button\b[^>]*data-fact="[^"]+"[^>]*>/g) || [];
  const scenErrs = [];
  btnTags.forEach(tag => {
    const fact = (tag.match(/data-fact="([^"]+)"/) || [])[1];
    const ds = {};
    const re = /data-([a-zA-Z0-9_-]+)="([^"]*)"/g;
    let m; while ((m = re.exec(tag)) !== null) ds[m[1].replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = m[2];
    try {
      const Sx = JSON.parse(JSON.stringify(baseS));
      G.S = Sx; G.drawer = 'sectLife'; G.drawerData = { tab: 'blood' };
      const rClick = clickFact(Sx, fact, ds);
      rClick.toasts.forEach(tx => visibleBadWords.forEach(w => { if (tx.indexOf(w) >= 0) scenErrs.push(`按钮 ${fact} toast 含 ${w}`); }));
      if (Sx.stage) {
        try { FRX.Stages.render(Sx); } catch (e2) { scenErrs.push(`按钮 ${fact} 舞台渲染异常: ${e2.message}`); }
      }
      (pOf(Sx).lifeLedger || []).slice(-3).forEach(le => {
        rawBadWords.slice(0, 12).forEach(w => { if (String(le.text || '').indexOf(w) >= 0) scenErrs.push(`按钮 ${fact} 账本含 ${w}`); });
      });
    } catch (e) {
      scenErrs.push(`按钮 ${fact} 点击抛错: ${e.message}`);
    }
  });
  ok(scenErrs.length === 0, `H1-${idx + 1} 「${name}」全部 ${btnTags.length} 个按钮真实点击零异常、toast/账本/舞台干净` + (scenErrs.length ? '：' + scenErrs.slice(0, 3).join(' | ') : ''));
});

// yuelu 页签自炼按钮在五种药材/火候状态下真实点击
['无地火无药', '有地火无药', '有地火缺一味药', '有地火满配', '普通人外地'].forEach((label, i) => {
  const Sx = atOpenWindow(newGame(65000 + i * 19, 'four', 'huangfeng'));
  const px = mkHero(Sx, 12, 100);
  if (i >= 1) px._difuFireCharges = 2;
  if (i === 2) { Sref.addItem(px, 'herb_yusui', 2); Sref.addItem(px, 'herb_zihou', 1); }
  if (i === 3) { Sref.addItem(px, 'herb_yusui', 2); Sref.addItem(px, 'herb_zihou', 2); Sref.addItem(px, 'herb_tianling', 1); }
  if (i === 4) { px.location = 'jiayuan'; Sref.addItem(px, 'herb_yusui', 2); Sref.addItem(px, 'herb_zihou', 2); Sref.addItem(px, 'herb_tianling', 1); }
  Sx.stage = null; G.S = Sx; G.drawer = 'sectLife'; G.drawerData = { tab: 'yuelu' };
  const html = UI.drawerContent(Sx, 'sectLife', { tab: 'yuelu' });
  const plain = html.replace(/<[^>]+>/g, '');
  ok(html.includes('s2Forge') && rawBadWords.every(w => html.indexOf(w) < 0) && visibleBadWords.every(w => plain.indexOf(w) < 0), `H0 yuelu 页签场景「${label}」自炼卡渲染且无禁词`);
  const btnTags = html.match(/<button\b[^>]*data-fact="(?:s2Forge|s2StudyBook)"[^>]*>/g) || [];
  const errs = [];
  btnTags.forEach(tag => {
    const fact = (tag.match(/data-fact="([^"]+)"/) || [])[1];
    try { clickFact(Sx, fact, {}); if (Sx.stage) FRX.Stages.render(Sx); }
    catch (e) { errs.push(`${fact}: ${e.message}`); }
  });
  ok(errs.length === 0, `H0b yuelu 场景「${label}」自炼/参研按钮真实点击零异常` + (errs.length ? errs.join('|') : ''));
});
ok(sweepErrors.length === 0, 'H1 血色禁地 22 种状态全按钮与岳麓殿自炼按钮真实点击 + 可见文案/ toast /账本禁词与英文标识扫描零错误' + (sweepErrors.length ? '\n' + sweepErrors.slice(0, 10).join('\n') : ''));

// 页签栏含血色禁地且未新开独立 drawerType
const tabBarSample = UI.drawerContent(atOpenWindow(newGame(66001, 'four', 'huangfeng')), 'sectLife', { tab: 'overview' });
ok(tabBarSample.includes('data-tab="blood"') && tabBarSample.includes('血色禁地'), 'H2 sectLife 页签栏出现「血色禁地」页签（沿用 sectLife 底部抽屉）');
ok(FRX.Data.Scenes.huangfeng.hotspots.some(h => h.action === 'openSectLife' && h.data === 'blood'), 'H3 黄枫谷场景热点已挂血色禁地入口');

// 黄枫谷指引含 hf5 且 guideAction 有对应分支
const SgGuide = atOpenWindow(newGame(66002, 'four', 'huangfeng'));
mkHero(SgGuide, 11, 100);
pOf(SgGuide).sectId = 'huangfeng';
const gFlow = Guide.computeGuide(SgGuide).flowData || {};
const gSteps = gFlow.steps || [];
ok(gSteps.some(st => st.id === 'hf5' && st.act === 's2_blood_open' && st.title.indexOf('血色禁地') >= 0), 'H4 黄枫谷四艺修行指引含血色禁地步骤且 act 为 s2_blood_open');
const saSrc = fs.readFileSync(path.join(SRC, 'ui/sceneActions.js'), 'utf8');
ok(saSrc.includes("case 's2_blood_open':") && saSrc.includes("handleS2Fact(S, fact, el, ctx)"), 'H5 handleDrawerFact 与 guideAction 均具备 S2 分发实现');
const gSrc = fs.readFileSync(path.join(SRC, 'engine/guide.js'), 'utf8');
ok(gSrc.indexOf('禁地历练与远行留待后续卷章展开') === -1 && gSrc.includes('血色禁地五天生死试炼'), 'H6 指引年表末项已不再写「禁地历练留待后续」过时口径');

// 版本号与 <title> 一致性（与 build.mjs 规则同口径）
const mainSrc = fs.readFileSync(path.join(SRC, 'ui/main.js'), 'utf8');
const vTag = (mainSrc.match(/id="versionTag"[^>]*>([^<]+)<\/span>/) || [])[1];
const appHtml = fs.readFileSync(path.resolve(SRC, '..', '凡人修仙传_v0.7_神手谷生死局.html'), 'utf8');
const vMatch = String(vTag || '').match(/^v0\.(\d+)\.(\d+)$/);
ok(vMatch && (Number(vMatch[1]) > 9 || (Number(vMatch[1]) === 9 && Number(vMatch[2]) >= 12)) && appHtml.includes('>' + vTag + '</span>') && appHtml.includes('<title>凡人修仙传 ' + vTag + ' ·'), 'H7 #versionTag 与打包 HTML 版本号、<title> 一致且不低于 v0.9.12');
ok(realErrors.length === 0, 'H8 全流程零 console.error（错误：' + realErrors.slice(0, 3).join(' | ') + '）');

// ==================== I. 边界临界与守恒加测 ====================
// I1 时间窗精确临界（年/日）
const iW0 = S2.windowInfo(Object.assign(newGame(71001, 'four', 'huangfeng'), { day: S2.T_BLOOD_OPEN - 1 }));
const iW1 = S2.windowInfo(Object.assign(newGame(71002, 'four', 'huangfeng'), { day: S2.T_BLOOD_OPEN }));
const iW2 = S2.windowInfo(Object.assign(newGame(71003, 'four', 'huangfeng'), { day: S2.T_BLOOD_CLOSE - 1 }));
const iW3 = S2.windowInfo(Object.assign(newGame(71004, 'four', 'huangfeng'), { day: S2.T_BLOOD_CLOSE }));
ok(!iW0.open, 'I1a 开启前一日禁地尚未开放');
ok(iW1.open, 'I1b 开启当日起禁地正式开放');
ok(iW2.open, 'I1c 闭禁前一日仍在可入窗口内');
ok(!iW3.open && iW3.label.indexOf('封禁六十年') >= 0, 'I1d 到达闭禁日即刻封门并明示封禁六十年');

// I2 剑诀参研 15 日冷却精确边界与层数封顶 3
const iSb = atOpenWindow(newGame(71005, 'four', 'huangfeng')); const ipSb = mkHero(iSb, 11, 50);
Sref.addItem(ipSb, 'item_yinshu', 1); iSb.day = 1000;
const sb1 = S2.studyBook(iSb); ok(sb1.ok && ipSb.swordManual.lv === 1, 'I2a 首次参研银色书页习得青元剑诀一层');
iSb.day = 1014; ok(!S2.studyBook(iSb).ok, 'I2b 间隔仅 14 日参研被拒（须满 15 日消化）');
iSb.day = 1015; const sb3 = S2.studyBook(iSb); ok(sb3.ok && ipSb.swordManual.lv === 2, 'I2c 满 15 日可参研第二层');
iSb.day = 1030; S2.studyBook(iSb); iSb.day = 1045; S2.studyBook(iSb); ok(ipSb.swordManual.lv === 3, 'I2d 剑诀参研最高封顶三层');

// I3 已除守卫古圃直接采药：时辰扣减跨日与采空保护
const iHp = newGame(71006, 'four', 'huangfeng'); const ipHp = mkHero(iHp, 12, 100); enterInto(iHp, ipHp, 1);
S2.ensureS2(iHp).zone = 1;
const piZ = S2.plotInfo(iHp, 1, 'zihou');
S2.ensureS2(iHp).clearedPlots[piZ.pKey] = true;
const zStock0 = piZ.stock, hLeft0 = S2.ensureS2(iHp).hoursLeft;
let daySum = 0;
for (let k = 0; k < zStock0; k++) { const r = S2.harvestPlot(iHp, 'zihou', 'direct'); if (r.ok) daySum += (r.days || 0); }
ok(S2.plotInfo(iHp, 1, 'zihou').stock === 0, 'I3a 紫猴花古圃库存逐株递减直至采空');
ok(!S2.harvestPlot(iHp, 'zihou', 'direct').ok, 'I3b 采空后的古圃拒绝再采且不产虚空灵药');
ok(S2.ensureS2(iHp).hoursLeft === hLeft0 - 6 * zStock0, 'I3c 每次直接采药精确消耗 6 时辰');
ok(daySum === Math.floor(6 * zStock0 / 24), 'I3d 跨整二十四时辰按界精确返回推进天数');
ok(bagItem(ipHp, 'herb_zihou') === zStock0, 'I3e 入包紫猴花数量与采出份数完全一致');

// I4 十炉自炼筑基丹守恒连测（每炉扣 2玉髓芝+2紫猴花+1天灵果+1地火，产 3～4 粒入自炼账）
const iFg = atOpenWindow(newGame(71007, 'four', 'huangfeng')); const ipFg = mkHero(iFg, 12, 100);
ipFg._difuFireCharges = 10;
for (let k = 1; k <= 10; k++) {
  Sref.addItem(ipFg, 'herb_yusui', 2); Sref.addItem(ipFg, 'herb_zihou', 2); Sref.addItem(ipFg, 'herb_tianling', 1);
  const b4 = batchBag(ipFg, 'self_refined');
  const rf = S2.forgeZhuji(iFg);
  const b5 = batchBag(ipFg, 'self_refined');
  ok(rf.ok && rf.days === 10 && (rf.n === 3 || rf.n === 4) && (b5 - b4) === rf.n && bagItem(ipFg, 'herb_yusui') === 0 && bagItem(ipFg, 'herb_zihou') === 0 && bagItem(ipFg, 'herb_tianling') === 0, `I4-${k} 第 ${k} 炉自炼产出 ${rf.n} 粒、扣药扣火精确且只入自炼丹账`);
}
ok(ipFg._difuFireCharges === 0, 'I4 十炉连炼后地火次数耗尽为 0（不多扣不少扣）');

// I5 禁地中途存档读档往返后状态完整
const iSv = newGame(71008, 'four', 'huangfeng'); const ipSv = mkHero(iSv, 11, 100); enterInto(iSv, ipSv, 2);
S2.ensureS2(iSv).hoursLeft = 73;
const iRestored = JSON.parse(JSON.stringify(iSv));
ok(S2.ensureS2(iRestored).inTrial === true && S2.ensureS2(iRestored).zone === 2 && S2.ensureS2(iRestored).hoursLeft === 73, 'I5a 禁地内世界状态 JSON 存读往返保留在禁状态/所在区/剩余时辰');
ok(S2.holdsReturn(iRestored) === true, 'I5b 读档后韩立 T_RETURN 挂起保护继续生效');

// I6 领域层纯净度静态检查（不读真随机、不自行推进世界时钟）
const ctSrc = fs.readFileSync(path.join(SRC, 'engine/canonTrack.js'), 'utf8');
const s2Block = ctSrc.slice(ctSrc.indexOf('const S2_T_BLOOD_OPEN') >= 0 ? ctSrc.indexOf('const S2_T_BLOOD_OPEN') : ctSrc.indexOf('T_BLOOD_OPEN ='), ctSrc.indexOf('const S2 = {'));
ok(s2Block.length > 10000, 'I6a 成功截取 S2 领域层源码块');
ok(s2Block.indexOf('Math.random(') === -1, 'I6b S2 领域层不使用 Math.random（统一走世界种子随机）');
ok(s2Block.indexOf('.advanceDays(') === -1, 'I6c S2 领域层不直接推进世界时钟（时辰经 days 交外层结算）');

// I7 本批新物品静态规格校验（全部商店禁售、无禁药名）
['item_tianleizi', 'item_wangchen', 'item_wuxue', 'item_yinshu', 'fubao_fengyue', 'herb_yusui', 'herb_zihou', 'herb_tianling', 'herb_lieyang'].forEach(id => {
  const it = FRX.Data.Items[id];
  ok(it && it.noShop === true && !/聚气散|忘忧丹|小云雨诀/.test(it.name + (it.desc || '')), `I7 物品 ${id} 存在、禁止商店上架且无禁药名`);
});

console.log(`\n[OK] S2「血色禁地与筑基立道」专项门禁全部通过：共 ${passCount} 项断言全绿！`);


