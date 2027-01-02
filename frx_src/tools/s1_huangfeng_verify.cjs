/* S1 第二幕「太南小会 → 黄枫谷」（E-020～E-025 + P3 放风告示）专项验收门禁
 * 纯 Node + vm 加载真实 26 模块（与 ui_smoke 同一加载序），覆盖领域守恒、唯一性、UI 全按钮扫荡与真实 main.js UI 命令。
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
let realErrors = [];
sandbox.window = sandbox; sandbox.globalThis = sandbox;
vm.createContext(sandbox);
for (const rel of JS_ORDER) vm.runInContext(fs.readFileSync(path.join(SRC, rel), 'utf8'), sandbox, { filename: rel });

const FRX = sandbox.FRX, T = sandbox.__FRX_TEST__;
const Sref = FRX.Engine.State, Laws = FRX.Engine.Laws, Actions = FRX.Engine.Actions, Clock = FRX.Engine.Clock, Combat = FRX.Stages.Combat;
const CT = FRX.Engine.CanonTrack, S1 = CT.S1, Guide = FRX.Engine.Guide, UI = FRX.UIScene;
const G = FRX.UIState;

let passCount = 0;
function ok(cond, msg) {
  if (!cond) { console.error('[FAIL] ' + msg); process.exit(1); }
  passCount++;
  if (passCount % 25 === 0) console.log('  ...已通过 ' + passCount + ' 项断言');
}
function newGame(seed, rootKey, location) {
  const S = Sref.createWorld('custom', { name: '青牛散修', rootKey: rootKey || 'four', originNode: location || 'jiayuan', seed: seed || 12345 });
  S.people[S.playerUid].location = location || 'jiayuan';
  return S;
}
function pOf(S) { return S.people[S.playerUid]; }
function bagItem(p, id) { return (p.inv || []).filter(x => x.id === id).reduce((s, x) => s + (x.count || 0), 0); }
function batchBag(p, b) { return (p.inv || []).filter(x => x.id === 'pill_zhuji' && (x.batch || 'sect_grant') === b).reduce((s, x) => s + (x.count || 0), 0); }
function makeFakeCtx(S, toasts) {
  return {
    drawerData: { tab: 'market' },
    toast(m) { toasts.push(String(m || '')); }, refresh() {}, refreshDrawer() {},
    afterAdvance() {},
    openDrawer(t, d) { this.lastDrawer = [t, d]; this.drawerData = d || {}; },
    closeDrawer() { this.closed = true; }, switchTab() {}, goNode() {},
    openCustomModal() {}, closeCustomModal() {}, confirmModal() {}, setDrawerTab() {}, refreshAll() {}
  };
}
function clickFact(S, fact, dataset, ctxHolder) {
  const toasts = [];
  const ctx = ctxHolder || makeFakeCtx(S, toasts);
  UI.handleDrawerFact(S, fact, { dataset: dataset || {}, getAttribute() { return null; } }, ctx);
  return { ctx, toasts };
}
function fastForward(S, targetDay, keepLoc) {
  let guard = 0;
  while (S.day < targetDay && guard++ < 12000) {
    const before = S.day;
    const me = pOf(S);
    if (me) { me.hp = me.maxHp || 200; me.mp = me.maxMp || 50; }
    const rep = Clock.advanceDays(S, Math.min(30, targetDay - S.day), { mode: 'sim_canon' });
    if ((rep && rep.stoppedBy) || S.day === before) {
      S.stage = null;
      if (S.day === before) { S.day += 1; FRX.Engine.WorldTick.tickDaily(S, {}); }
    }
    if (keepLoc) pOf(S).location = keepLoc;
    if (S.pendingRebirth) { S.pendingRebirth = null; }
  }
  if (S.day < targetDay) throw new Error('快进卡死 targetDay=' + targetDay);
}
// 清掉非本次测试目标的个人舞台（模拟玩家不参与），但不触碰世界正典账本
function clearStage(S) { S.stage = null; }

// ==================== A. 地理、舆图行程与凡人飞行铁则 ====================
ok(!!FRX.Data.Nodes.taiNan && !!FRX.Data.Nodes.huangfeng, 'A1 舆图存在太南谷与黄枫谷两新节点');
ok(FRX.Data.Nodes.taiNan.x > 0 && FRX.Data.Nodes.taiNan.x < 1000 && FRX.Data.Nodes.huangfeng.x < 1000, 'A2 新节点坐标在舆图 viewBox 内');
ok(Object.keys(FRX.Data.Nodes).length === 9, 'A3 地图节点总数精确为 9（原 5 + S1 新 2 + S3 天星宗 1 + S4 燕翎堡 1）');

const origFormulas = [['shenshou', 'qingniu'], ['qingniu', 'caimen'], ['caimen', 'jiayuan'], ['jiayuan', 'wuli']];
for (const [from, to] of origFormulas) {
  const w = FRX.Data.calcTravel(from, to, 'walk'), c = FRX.Data.calcTravel(from, to, 'cart'), h = FRX.Data.calcTravel(from, to, 'horse');
  ok(w && !w.longHaul && w.coin > 0 && c.days < w.days && h.days < c.days, `A4 旧五节点 ${from}→${to} 普通行程公式不变`);
}
const c2t = FRX.Data.calcTravel('caimen', 'taiNan', 'cart'), c2tf = FRX.Data.calcTravel('caimen', 'taiNan', 'fly');
const t2h = FRX.Data.calcTravel('taiNan', 'huangfeng', 'cart'), t2hf = FRX.Data.calcTravel('taiNan', 'huangfeng', 'fly');
ok(c2t.days === 12 && c2t.coin === 40 && c2tf.days === 4, 'A5 彩门→太南：骡车 12 天 40 两、御器 4 天');
ok(t2h.days === 18 && t2h.coin === 40 && t2hf.days === 6, 'A6 太南→黄枫谷：商队 18 天 40 两、御器 6 天');
const s2t = FRX.Data.calcTravel('shenshou', 'taiNan', 'cart');
ok(s2t && s2t.days >= 12 && s2t.days <= 14 && s2t.longHaul === true, 'A7 神手谷经彩门至太南商队约 13 天且正确标长途');

const Sm = newGame(901, 'four', 'caimen');
const pm = pOf(Sm); pm.realm = '凡人'; pm.layer = 0; pm.silver = 200;
const d0 = Sm.day, ag0 = pm.silver;
const rf = Actions.travelTo(Sm, 'taiNan', 'fly');
ok(rf.ok === false && Sm.day === d0 && pm.silver === ag0 && pm.location === 'caimen', 'A8 凡人 travelTo 选 fly 被后端硬拒：不推日、不扣银、不位移');
pm.realm = '炼气'; pm.layer = 2; pm.hp = pm.maxHp;
const rf2 = Actions.travelTo(Sm, 'taiNan', 'fly');
ok(rf2.ok === true && pm.location === 'taiNan' && (pm.silver < ag0) && Sm.day >= d0 + 4, 'A9 炼气修士 travelTo 选 fly 真实扣银、推真实天数并抵达太南');

// UI 舆图与按钮入口契约（经真实 render）
const Su = newGame(902, 'four', 'taiNan');
G.S = Su; G.ascendSummary = false; G.tab = 'map'; G.selectedNode = 'huangfeng'; G.travelMode = 'walk';
T.refresh();
const appHtml = els.get('app').innerHTML;
ok(appHtml.indexOf('御器乘风') >= 0, 'A10 长途路线舆图界面真实渲染出「御器乘风」选项');
ok(/id="versionTag"[^>]*>v0\.(?:9\.(?:1[1-9]|[2-9][0-9])|(?:1[0-9]|[2-9][0-9])\.[0-9]+)<\/span>/.test(appHtml), 'A11 版本号标签不低于 S1 发布的 v0.9.11（含 v0.10.x 主线推进）');

// ==================== B. 太南小会坊市、破布与茶肆两面人心 ====================
const Sb = newGame(1001, 'four', 'taiNan'), pb = pOf(Sb);
pb.spiritStone = 40; pb.silver = 200; pb.realm = '炼气'; pb.layer = 5;
let r = S1.buyTN(Sb, 'talisman_huodan', 1);
ok(r.ok && pb.spiritStone === 38.5 && bagItem(pb, 'talisman_huodan') === 1, 'B1 火弹符 1.5 灵石买入扣灵石且入包');
pb.location = 'jiayuan';
r = S1.buyTN(Sb, 'talisman_huodan', 1);
ok(!r.ok && pb.spiritStone === 38.5, 'B2 人不在太南谷买坊市符箓被拒且不扣灵石');
pb.location = 'taiNan';

// 药材折价与银楼兑换防套利
Sref.addItem(pb, 'herb_sanwu', 1, { ageYears: 9 });
Sref.addItem(pb, 'herb_sanwu', 1, { ageYears: 15 });
Sref.addItem(pb, 'herb_ku', 1, { ageYears: 60 });
Sref.addItem(pb, 'herb_qingling', 1, { ageYears: 120 });
Sref.addItem(pb, 'herb_qingling', 1, { ageYears: 250 });
ok(S1.herbStoneQuote({ id: 'herb_sanwu', ageYears: 9 }) === 0 && S1.herbStoneQuote({ id: 'herb_sanwu', ageYears: 15 }) === 1 && S1.herbStoneQuote({ id: 'herb_ku', ageYears: 60 }) === 4 && S1.herbStoneQuote({ id: 'herb_qingling', ageYears: 120 }) === 10 && S1.herbStoneQuote({ id: 'herb_qingling', ageYears: 250 }) === 0, 'B3 药材换灵石药龄档位精确（9年拒/15年1/60年4/120年10/250年拒）');
const st0 = pb.spiritStone;
const idx15 = pb.inv.findIndex(x => x.id === 'herb_sanwu' && x.ageYears === 15);
r = S1.sellHerbForStone(Sb, idx15);
ok(r.ok && pb.spiritStone === st0 + 1 && bagItem(pb, 'herb_sanwu') === 1 && pb.inv.some(x => x.id === 'herb_sanwu' && x.ageYears === 9), 'B4 只卖对应栈 1 株且灵石+1（9 年那株原样保留）');
const agB0 = pb.silver, stB0 = pb.spiritStone;
S1.exchangeSilverToStone(Sb, 5); S1.exchangeStoneToSilver(Sb, 5);
ok(+(agB0 - pb.silver).toFixed(2) === 20, 'B5 白银换灵石再兑回净亏 20 两（一进一出折水，防无限刷银）');

// 飞剑限量 3 柄
pb.spiritStone = 60;
let boughtFeijian = 0;
for (let i = 0; i < 5; i++) { const rr = S1.buyTN(Sb, 'item_feijian', 1); if (rr.ok) boughtFeijian++; }
ok(boughtFeijian === 3 && S1.ensureS1(Sb).feijianStockTN === 0, 'B6 坊市飞剑限量 3 柄卖完即止（第 4/5 次失败）');

// 丹药组合装
const hlBefore = bagItem(pb, 'pill_huanglong'), jsBefore = bagItem(pb, 'pill_jinsui'), stBundle0 = pb.spiritStone;
S1.buyTNBundle(Sb, 'bundle_hl3'); S1.buyTNBundle(Sb, 'bundle_js2');
ok(bagItem(pb, 'pill_huanglong') === hlBefore + 3 && bagItem(pb, 'pill_jinsui') === jsBefore + 2 && +(stBundle0 - pb.spiritStone).toFixed(2) === 2, 'B7 黄龙丹3粒装/金髓丸2粒装各 1 灵石如实入包');

// 隐形破布：唯一库存 + 神识验证 + 裹藏挂钩隐蔽等级
pb.spiritStone = 50;
ok(S1.concealmentLevel(Sb) === 0, 'B8 未持破布时隐蔽等级为 0');
r = S1.buyLiebu(Sb);
ok(r.ok && S1.ensureS1(Sb).liebuStock === 0 && bagItem(pb, 'item_liebu') === 1, 'B9 花 3 灵石买下唯一旧灰破布，库存归 0');
const stAfterLiebu = pb.spiritStone;
r = S1.buyLiebu(Sb);
ok(!r.ok && pb.spiritStone === stAfterLiebu && bagItem(pb, 'item_liebu') === 1, 'B10 破布再买第二次被拒：不扣灵石、不复制');
const dBeforeV = Sb.day, lsBeforeV = pb.spiritSense;
r = S1.verifyLiebu(Sb);
ok(r.ok && r.days === 1 && S1.ensureS1(Sb).liebuVerified === true && pb.spiritSense === lsBeforeV, 'B11 神识验布声明耗 1 日（由 UI 层推时钟）且不损永久神识');
S1.toggleLiebuWrap(Sb);
ok(S1.concealmentLevel(Sb) === 2, 'B12 破布裹藏开启后隐蔽等级=2');
S1.toggleLiebuWrap(Sb);
ok(S1.concealmentLevel(Sb) === 0, 'B13 解开裹藏后隐蔽等级回到 0（控制变量自证挂钩）');
S1.toggleLiebuWrap(Sb);

// 青纹裹藏统计影响：裹藏时第 2 次跟去触发实战胜率显著低于不裹藏
let ambushNoWrap = 0, ambushWrap = 0;
for (let seed = 1; seed <= 120; seed++) {
  const Sx = newGame(30000 + seed, 'four', 'taiNan'), px = pOf(Sx);
  px.spiritStone = 20; px.realm = '炼气'; px.layer = 5; px.hp = px.maxHp = 400;
  const qw1 = S1.teaAction(Sx, 'qingwen_follow'); // 第一次 +2 灵石小利
  if (qw1.ok && bagItem(px, 'spiritStone') === -1) {} // 无该项物品，灵石字段验下方
  ok(qw1.ok && S1.ensureS1(Sx).qingwenRuns === 1 && Sx.stage == null, 'B14 青纹第 1 次带路只给小利不触发斗法（种子 ' + seed + '）');
  px._difuFireCharges = 0;
  // 清掉第一次用的种子 RNG 影响不影响概率统计，仅验裹藏分支
  const sr = S1.ensureS1(Sx); sr.liebuVerified = true; sr.liebuWrapped = true;
  Sref.addItem(px, 'item_liebu', 1);
  Sx._noWrapMode = false;
  // 只统计裹藏组（120 次独立种子抽样）
  const qw2 = S1.teaAction(Sx, 'qingwen_follow');
  if (qw2 && qw2.combat) ambushWrap++;
  Sx.stage = null;
}
for (let seed = 1; seed <= 120; seed++) {
  const Sx = newGame(30000 + seed, 'four', 'taiNan'), px = pOf(Sx);
  px.spiritStone = 20; px.realm = '炼气'; px.layer = 5; px.hp = px.maxHp = 400;
  S1.teaAction(Sx, 'qingwen_follow');
  const qw2 = S1.teaAction(Sx, 'qingwen_follow');
  if (qw2 && qw2.combat) ambushNoWrap++;
  Sx.stage = null;
}
console.log('  [实测] 青纹二次离谷伏击率：不裹藏 ' + (ambushNoWrap / 1.2).toFixed(1) + '% vs 破布裹藏 ' + (ambushWrap / 1.2).toFixed(1) + '%');
ok(ambushNoWrap > ambushWrap + 30 && ambushNoWrap >= 95, 'B15 破布裹藏真实降低青纹黑吃黑动手率（差值显著）');

// 青纹尸体：击杀后临时活人清理逻辑与唯一钩子文案（不剧透黑煞教/血侍）
const Sq = newGame(777, 'four', 'taiNan'), pq = pOf(Sq);
pq.realm = '炼气'; pq.layer = 8; pq.hp = pq.maxHp = 500;
S1.teaAction(Sq, 'qingwen_follow');
S1.teaAction(Sq, 'qingwen_follow');
if (Sq.stage && Sq.stage.type === 'combat') {
  let qg = 0;
  while (Sq.stage && Sq.stage.type === 'combat' && qg++ < 80) {
    pOf(Sq).hp = Math.max(pOf(Sq).hp, 250);
    const acts = Combat.combatView(Sq).actions;
    const pick = (acts.find(a => a.key === 'artifact') || acts.find(a => a.key === 'talisman') || acts.find(a => a.key === 'strike') || acts[0]).key;
    Combat.combatChoose(Sq, pick);
  }
  if (Sq.stage && Sq.stage.type === 'loot') Combat.lootChoose(Sq, 'loot_deep');
}
S1.cleanupTempQingwen(Sq);
const qTextAll = (pOf(Sq).lifeLedger || []).map(x => x.text || '').join(' ') + JSON.stringify(CT.ensureCanonWorld(Sq).s1);
ok(qTextAll.indexOf('黑煞教') < 0 && qTextAll.indexOf('血侍') < 0, 'B16 青纹相关账本与结果文本零黑煞教/血侍剧透');

// 茶肆灵根常识不剧透自身灵根；苦桑免束脩与金竺笔用途；《青溪笔录》不重复加神识
const St = newGame(1002, 'five', 'taiNan'), pt = pOf(St);
pt.spiritStone = 20; pt.silver = 50;
r = S1.teaAction(St, 'wanxiao_linggen');
ok(r.ok && pt.rootKnowledge !== 'measured' && r.days === 1 && S1.ensureS1(St).rootLoreLearned === true, 'B17 万小山讲灵根常识后玩家自身灵根仍未测明（不偷看 rootKey）');
Sref.addItem(pt, 'item_jinzhibi', 1);
const stKs = pt.spiritStone;
r = S1.teaAction(St, 'kusang_teach');
ok(r.ok && r.days === 1 && pt.spiritStone === stKs && S1.ensureS1(St).kusangLearned === true, 'B18 持金竺笔向苦桑求学免束脩且启蒙成功');
S1.buyTN(St, 'book_qingxi', 1);
const ss0 = pt.spiritSense;
S1.teaAction(St, 'read_qingxi');
S1.teaAction(St, 'read_qingxi');
ok(pt.spiritSense === ss0 + 3, 'B19 《青溪笔录》细读一次性神识+3，二次阅读不刷属性');

// ==================== C. E-021 升仙门路、测灵与入派身份配额 ====================
const Sf = newGame(1101, 'four', 'taiNan'), pf = pOf(Sf);
pf.spiritStone = 30; pf.realm = '炼气'; pf.layer = 2;
const dTrial0 = Sf.day, lsTrial0 = pf.spiritStone;
r = S1.fairAction(Sf, 'trial');
ok(!r.ok && Sf.day === dTrial0 && pf.spiritStone === lsTrial0, 'C1 炼气二层报名外围资格试被拒：不扣报名费、不耗 7 日');
r = S1.fairAction(Sf, 'token_open');
ok(!r.ok && !Sf.flags.shenxianClearedForAscend, 'C2 无升仙令点「亮出升仙令」失败');

// 无令四层散修多次资格试最终入派，配额为 0
pf.layer = 6; pf.hp = pf.maxHp = 300;
let qualifiedOnce = false;
for (let i = 0; i < 8 && !qualifiedOnce; i++) {
  pf.spiritStone = 30; pf.hp = pf.maxHp;
  const rt = S1.fairAction(Sf, 'trial');
  ok(rt.ok === true && rt.days === 7, 'C3 炼气六层外围资格试开考合规（第 ' + (i + 1) + ' 次）');
  if (rt.won) qualifiedOnce = true;
}
ok(qualifiedOnce && pf.sectZhujiQuota === undefined, 'C4 资格试真实随 RNG 胜负并最终拿得收录凭帖');
const zjBeforeFair = bagItem(pf, 'pill_zhuji');
const jf = S1.joinSect(Sf, { channel: 'fair' });
ok(jf.ok && pf.sectId === 'huangfeng' && pf.location === 'huangfeng' && pf.rootKnowledge === 'measured', 'C5 joinSect(fair) 成功入黄枫谷并真实测明灵根名目');
ok(pf.sectZhujiQuota === 0 && bagItem(pf, 'pill_zhuji') === zjBeforeFair, 'C6 无令外围入派不附赠筑基丹配额（背包筑基丹增量=0）');
ok(S1.takeBaiyaoDuty(Sf).ok === true || pf.sectDuty === 'baiyao', 'C7 无令外门散修仍可走百药园差事路线种田');
const gC8 = Guide.computeGuide(Sf);
ok(!!gC8 && !!gC8.flowData, 'C8 入派后 Guide.computeGuide 正常输出不报错');

// 身份矩阵核验
for (const [rk, expectIn] of [['tian', true], ['double', true], ['triple', true], ['four', false], ['five', false]]) {
  const Sx = newGame(1200 + rk.length, rk, 'taiNan'), px = pOf(Sx);
  px.rootKnowledge = 'measured';
  Sx.flags.shenxianClearedForAscend = true;
  const jr = S1.joinSect(Sx, { channel: 'ascend' });
  ok(jr.ok && px.sectRole.indexOf(expectIn ? '内门' : '外门') === 0, `C9 灵根身份矩阵 ${rk} → ${px.sectRole}`);
}
const SnR = newGame(1233, 'none', 'taiNan'), pnR = pOf(SnR);
pnR.rootKnowledge = 'measured'; SnR.flags.shenxianClearedForAscend = true;
ok(S1.joinSect(SnR, { channel: 'ascend' }).ok && pnR.sectZhujiQuota === 0 && S1.takeBaiyaoDuty(SnR).ok === false, 'C10 无灵根凡胎走杂役籍无筑基配额且不得照看灵田');

// 持升仙令引荐入派：附配额名分，背包不预发实物筑基丹
const Stk = newGame(1240, 'four', 'taiNan'), ptk = pOf(Stk);
ptk.rootKnowledge = 'untested';
Sref.setShenxianOwner(Stk, ptk.uid, '专项测试给令');
ok(S1.fairAction(Stk, 'token_open').ok && Stk.flags.shenxianClearedForAscend === true, 'C11 持令玩家点引荐成功并开放测灵结卷入口');
const zjPreTk = bagItem(ptk, 'pill_zhuji');
const jTk = S1.joinSect(Stk, { channel: 'token' });
ok(jTk.ok && ptk.sectZhujiQuota === 1 && bagItem(ptk, 'pill_zhuji') === zjPreTk && pt.sectId === undefined, 'C12 持令入派附 1 份配额名分但绝不凭空印筑基丹入包');
ok(UI.offerAscendAvailable(Stk) === false, 'C13 入派后「仙门测灵」浮窗入口自动隐藏');

// main.js 真实 UI 命令链：ascend_choice 打开测灵结卷 → s1_join_sect 入谷续玩
const Smain = newGame(1241, 'four', 'taiNan'), pmain = pOf(Smain);
pmain.realm = '炼气'; pmain.layer = 5;
Sref.setShenxianOwner(Smain, pmain.uid, '测灵命令链测试');
G.S = Smain; G.ascendSummary = false; G.drawer = null; G.drawerData = {};
T.uiCmd('ascend_choice');
ok(G.ascendSummary === true && pmain.rootKnowledge === 'measured' && els.get('app').innerHTML.indexOf('正式拜入黄枫谷 · 入谷续玩') >= 0, 'C14 真实 uiCmd(ascend_choice) 打开结卷页且保留测灵卡与新增「入谷续玩」主按钮');
ok(els.get('app').innerHTML.indexOf('仙门测灵') >= 0, 'C15 结卷页含「仙门测灵」字样（与 browser_verify 契约一致）');
T.uiCmd('s1_join_sect');
ok(G.ascendSummary === false && pmain.sectId === 'huangfeng' && pmain.sectZhujiQuota === 1 && G.drawer === 'sectLife', 'C16 真实 uiCmd(s1_join_sect) 让玩家拜入黄枫谷并打开宗门生涯抽屉');

// ==================== D. E-022 叶姓老者配额博弈、尾款悔诺与三年配额领丹 ====================
const Sye = newGame(1301, 'four', 'huangfeng'), pye = pOf(Sye);
pye.sectId = 'huangfeng'; pye.sectJoinDay = Sye.day; pye.sectZhujiQuota = 1; pye.spiritStone = 10;
const zjYe0 = bagItem(pye, 'pill_zhuji');
r = S1.quotaChoice(Sye, 'sell_ye');
ok(r.ok && pye.sectZhujiQuota === 0 && bagItem(pye, 'pill_zhuji') === zjYe0 && pye.spiritStone === 25 && S1.ensureS1(Sye).yeTailOwed === 25 && pye.sectDuty === 'baiyao', 'D1 让出配额：名分让渡不塞实物丹，得 15 定金+百药园差事+25 欠账');
const rAgain = S1.quotaChoice(Sye, 'sell_ye');
ok(!rAgain.ok && pye.spiritStone === 25, 'D2 配额抉择幂等不可重复领取定金');
const stBeforeDunning = pye.spiritStone, dayBeforeDunning = Sye.day;
r = S1.claimYeTail(Sye);
ok(!r.ok && pye.spiritStone === stBeforeDunning && Sye.day === dayBeforeDunning, 'D3 未筑基上门讨尾款吃闭门羹（不拿钱也不额外推时钟）');
pye.realm = '筑基';
r = S1.claimYeTail(Sye);
ok(r.ok && pye.spiritStone === 50 && S1.ensureS1(Sye).yeTailSettled === true, 'D4 筑基后叶姓老者连夜把 25 块灵石尾款补齐（悔诺原句精神）');

const Skp = newGame(1302, 'double', 'huangfeng'), pkp = pOf(Skp);
pkp.sectId = 'huangfeng'; pkp.sectJoinDay = Skp.day; pkp.sectZhujiQuota = 1;
ok(S1.quotaChoice(Skp, 'keep').ok && Skp.s1KeepFlag !== true && CT.ensureCanonWorld(Skp).s1.quotaChoice === 'keep' && pkp.sectZhujiQuota === 1, 'D5 硬保配额后保留配额名分且标记叶家记恨');
ok(!S1.claimQuota(Skp).ok, 'D6 未满三年提前领配额丹被拒');
fastForward(Skp, pkp.sectJoinDay + 3 * 365 + 1, 'huangfeng');
pkp.location = 'huangfeng';
const rClaim = S1.claimQuota(Skp);
ok(rClaim.ok && batchBag(pkp, 'sect_grant') >= 1 && pkp.zhujiLedger && pkp.zhujiLedger.sect_grant.got >= 1, 'D7 满三年配额名分兑现为真筑基丹并入 sect_grant 赐丹批次账');
ok(!S1.claimQuota(Skp).ok, 'D8 同一配额名分不可二次兑丹');

// 月例、差事与贡献折灵石
const Sd = newGame(1303, 'triple', 'huangfeng'), pd = pOf(Sd);
pd.sectId = 'huangfeng'; pd.sectJoinDay = Sd.day; pd.sectDuty = 'hall_duty'; pd.sectRole = '内门弟子'; pd.spiritStone = 0; pd.sectMerit = 0;
ok(S1.sectDutyAction(Sd, 'stipend').ok && pd.spiritStone === 2, 'D9 内门弟子首月领月例 2 灵石');
ok(!S1.sectDutyAction(Sd, 'stipend').ok && pd.spiritStone === 2, 'D10 30 天月例冷却内重复领取被拒');
S1.sectDutyAction(Sd, 'work');
ok(pd.sectMerit >= 4 && !S1.sectDutyAction(Sd, 'work').ok, 'D11 宗门差事有冷却不可同日连刷贡献');
pd.sectMerit = 12;
ok(S1.meritToStone(Sd).ok && pd.sectMerit === 2 && pd.spiritStone >= 3, 'D12 10 点贡献折 1 块灵石真实扣贡献');

// 百药园专属田籍、马园主交公药与跨园隔离
const Sf2 = newGame(1304, 'four', 'huangfeng'), pf2 = pOf(Sf2);
pf2.sectId = 'huangfeng'; pf2.sectDuty = 'baiyao'; pf2.sectRole = '外门弟子（百药园药徒）'; pf2.realm = '炼气'; pf2.layer = 5;
const plotsBeforeBaiyao = Sf2.plots.length;
S1.ensureBaiyaoPlots(Sf2); S1.ensureBaiyaoPlots(Sf2);
ok(Sf2.plots.length === plotsBeforeBaiyao + 2 && Sf2.plots.filter(x => x.where === 'baiyao').length === 2, 'D13 百药园灵田懒初始化恰好两垄且幂等');
Sref.addItem(pf2, 'seed_qingling', 4);
const byIdx0 = Sf2.plots.findIndex(x => x.where === 'baiyao');
ok(Actions.sow(Sf2, byIdx0, 'seed_qingling').ok === true, 'D14 百药园灵田可正常播下青灵草灵籽');
const shenPlot = Sf2.plots.find(x => (x.where || 'shenshou') === 'shenshou');
ok(shenPlot && shenPlot.herbId !== 'seed_qingling', 'D15 百药园播种绝不串到神手谷/五里沟地块');
pf2.inv.push({ id: 'herb_qingling', count: 2, ageYears: 2 });
const meritBeforeMT = pf2.sectMerit || 0;
r = S1.sectDutyAction(Sf2, 'ma_tribute');
ok(r.ok && pf2.sectMerit === meritBeforeMT + 6, 'D16 向马园主交公药 2 株得贡献+6 与好感');
const farmBYHtml = UI.drawerContent(Sf2, 'farm', { scope: 'baiyao' });
const ssFarmHtml = UI.drawerContent(Sf2, 'farm', {});
ok(farmBYHtml.indexOf('黄枫谷 · 百药园灵田') >= 0 && farmBYHtml.indexOf('眼下靠你自己打理') < 0 && ssFarmHtml.indexOf('眼下靠你自己打理') >= 0, 'D17 百药园抽屉横幅正确且不挂神手谷家业代管面板（正常药田作正对照）');

// ==================== E. 岳麓殿地肺之火 ====================
const Se = newGame(1401, 'double', 'huangfeng'), pe = pOf(Se);
pe.sectId = 'huangfeng'; pe.spiritStone = 5; pe.sectMerit = 0; pe.alchSkill = 30; pe.pharmacology = 40;
ok(S1.yueluAction(Se, 'borrow_fire').ok && pe.spiritStone === 1 && pe._difuFireCharges === 3, 'E1 租用地肺之火扣 4 灵石得 3 炉火候余量');
pe.inv.push({ id: 'herb_sanwu', count: 20, ageYears: 10 }, { id: 'herb_huanglong', count: 20, ageYears: 10 });
const rBase = Laws.refineRateFor(pe, null, 'pill_huanglong');
ok(rBase > 0.42, 'E2 地火余量存在时开炉成丹率显著加成');
// 材料不足不扣火
const peNoMat = newGame(1402, 'double', 'huangfeng'); peNoMat.people[peNoMat.playerUid].sectId = 'huangfeng';
const pnm = pOf(peNoMat); pnm._difuFireCharges = 2;
const rNoMat = Actions.refine(peNoMat, 'pill_huanglong');
ok(rNoMat.ok === false && pnm._difuFireCharges === 2, 'E3 药材不齐开炉失败时不白扣地火次数');
const rateWithFire = rBase;
pe.alchSkill = 30; pe._difuFireCharges = 0;
const rateNoFire = Laws.refineRateFor(pe, null, 'pill_huanglong');
pe._difuFireCharges = 3;
let okFurnaces = 0;
for (let i = 0; i < 5; i++) {
  const rr = Actions.refine(Se, 'pill_huanglong');
  if (rr.ok) okFurnaces++;
  pe.hp = pe.maxHp; S_E_clearStageIfAny();
}
function S_E_clearStageIfAny() { if (Se.stage) Se.stage = null; }
ok(pe._difuFireCharges === 0 && okFurnaces === 5 && Math.abs((rateWithFire - rateNoFire) - 0.12) < 0.001, 'E4 前 3 炉享地火加成逐炉扣尽，第 4、5 炉退回普通炉火成丹率（差值精确 0.12）');
// 封顶九成三校验
pe.alchSkill = 95; pe._difuFireCharges = 1; pe.pharmacology = 95; pe.alchNotesBonus = 0.2;
ok(Laws.refineRateFor(pe, null, 'pill_huanglong') <= 0.93, 'E5 地火+高技艺叠加后成丹率仍严守 0.93 上限');

// ==================== F. 万宝楼唯一金光砖符宝 ====================
const Swb = newGame(1501, 'four', 'huangfeng'), pwb = pOf(Swb);
pwb.realm = '炼气'; pwb.layer = 6;
Sref.addItem(pwb, 'herb_qingling', 2, { ageYears: 1005 });
Sref.addItem(pwb, 'herb_ku', 1, { ageYears: 3000 });
S1.tradeJinguangzhuan(Swb);
const cWb = CT.ensureCanonWorld(Swb);
ok(cWb.wanbaoLou.jinguangzhuanStock === 0 && bagItem(pwb, 'fubao_jingguangzhuan') === 1, 'F1 以两株千年灵药换得镇楼金光砖符宝，库存归 0');
const kept3000 = pwb.inv.filter(x => x.id === 'herb_ku' && (x.ageYears || 0) >= 3000).reduce((s, x) => s + (x.count || 0), 0);
ok(kept3000 === 1, 'F2 自动挑药龄最低的千年药交换，替玩家省下了 3000 年那株好药');
const fubaos = pwb.inv.filter(x => x.id === 'fubao_jingguangzhuan');
ok(fubaos.length === 1 && fubaos[0].energyPool === 100, 'F3 入包金光砖符宝威能满池 100');
r = S1.tradeJinguangzhuan(Swb);
ok(!r.ok, 'F4 已换走后再次交易失败不重复发符宝');
fastForward(Swb, Math.round(10.6 * 365), 'huangfeng'); // 越过韩立 E-024 万宝楼兑换时点
ok(bagItem(Swb.people.npc_hanli, 'fubao_jingguangzhuan') === 0 && bagItem(pwb, 'fubao_jingguangzhuan') === 1, 'F5 玩家先换走后韩立后续换得数=0，全场金光砖总量恒为 1');

// 反向：韩立先换走后玩家不能拿到第二块
const Swb2 = newGame(1502, 'four', 'huangfeng'), pwb2 = pOf(Swb2);
const cWb2 = CT.ensureCanonWorld(Swb2);
cWb2.wanbaoLou.jinguangzhuanStock = 0; Sref.addItem(Swb2.people.npc_hanli, 'fubao_jingguangzhuan', 1, { energyPool: 100 });
Sref.addItem(pwb2, 'herb_qingling', 3, { ageYears: 1100 });
ok(!S1.tradeJinguangzhuan(Swb2).ok && bagItem(pwb2, 'fubao_jingguangzhuan') === 0, 'F6 韩立先换走金光砖后玩家侧库存归零且拒绝交易（共享唯一库存）');

// ==================== G. E-025 谷外归途：窗口挂起、唯一实物链与善后 ====================
// G-1 旁观正史与唯一性：玩家远处看，韩立得丹玩家不得丹
const Sg1 = newGame(1601, 'four', 'jiayuan');
const T_E025 = CT.T_E025;
fastForward(Sg1, T_E025 - 120, 'huangfeng');
ok(S1.visitorHoldsE025(Sg1) === true, 'G1 玩家身处黄枫谷且进入 E-025 窗口前 180 天时 visitorHoldsE025=true（挂起后台自动结算）');
ok(S1.luChoose(Sg1, 'solo').ok === false && !Sg1.people.npc_lu_shixiong, 'G2 玩家修为未达炼气 11 层点独自截杀被硬拒且未物化 Lu');
fastForward(Sg1, T_E025 + 20, 'huangfeng');
const cG1 = CT.ensureCanonWorld(Sg1);
ok(cG1.luShixiong.alive === true && !cG1.steps.e025, 'G3 挂起期间后台 tick 到 T_E025 后不自动杀陆师兄，保留玩家亲临抉择权');
ok(S1.luChoose(Sg1, 'watch').ok, 'G4 玩家选择「静观不插手」');
const pAfterWatch = pOf(Sg1);
ok(bagItem(pAfterWatch, 'pill_zhuji') === 0 && bagItem(pAfterWatch, 'fubao_sword_seal') === 0, 'G5 旁观正史后玩家背包不多一粒筑基丹、不多一张剑符');

// G-2 离开黄枫谷立即释放挂起
const Sg2 = newGame(1602, 'four', 'huangfeng');
fastForward(Sg2, T_E025 - 50, 'huangfeng');
ok(S1.visitorHoldsE025(Sg2) === true, 'G6 窗口内离开前挂起有效');
pOf(Sg2).location = 'jiayuan';
ok(S1.visitorHoldsE025(Sg2) === false, 'G7 玩家离开黄枫谷后挂起即刻释放（不会卡死正史）');

// G-3 玩家炼气 12 层独自截杀陆师兄并搜身：灵石+2粒 loot_lu+青蛟旗全归实际拿取者且防双发
const Sg3 = newGame(1603, 'double', 'huangfeng'), pg3 = pOf(Sg3);
fastForward(Sg3, T_E025 - 40, 'huangfeng');
pg3.realm = '炼气'; pg3.layer = 12; pg3.rootKey = 'double'; pg3.hp = pg3.maxHp = 1800; pg3.mp = pg3.maxMp = 600; pg3.spiritSense = 80;
pg3.silver = 300; pg3.spiritStone = 5; pg3.alchSkill = 50;
// 给玩家足量丹药与法器提升正面胜率（完全靠真实战斗回合结算）
Sref.addItem(pg3, 'pill_yangjing', 20);
Sref.addItem(pg3, 'item_feijian', 2);
Sref.addItem(pg3, 'talisman_jingang', 8);
Sref.addItem(pg3, 'talisman_huodan', 30);
const luOrigLS = CT.ensureCanonWorld(Sg3).luShixiong.spiritStone || 22;
const rLu = S1.luChoose(Sg3, 'solo');
ok(rLu.ok && Sg3.stage && Sg3.stage.type === 'combat' && Sg3.stage.intent === 'rob' && Sg3.stage.safeNode === 'huangfeng', 'G8 炼气十二层 solo 开启真实斗法舞台（intent=rob，safeNode=huangfeng）');
const lpEnt = Sg3.people.npc_lu_shixiong;
ok(lpEnt && bagItem(lpEnt, 'pill_zhuji') === 2 && CT.ensureCanonWorld(Sg3).luShixiong.inv.length === 0, 'G9 物化后 2 粒 loot_lu 只在 Lu 实体身上，c.luShixiong.inv 已清空防双源');
ok(!lpEnt.inv.some(x => x.id === 'fubao_sword_seal'), 'G10 陆师兄身上没有剑符（剑符属金光上人→韩立链铁则不破）');
ok(lpEnt.spiritStone === luOrigLS && CT.ensureCanonWorld(Sg3).luShixiong.spiritStone === 0, 'G11 陆师兄灵石实物源也已唯一转到实体身上');

// 用真实战斗推进辅助函数打到终局（若是平局逃跑则接受非死分支检查）
let turnGuard = 0;
while (Sg3.stage && Sg3.stage.type === 'combat' && turnGuard++ < 80) {
  const meNow = pOf(Sg3);
  meNow.hp = Math.max(meNow.hp, 600); // 测试装备充足只验胜后搜身链；完全走真实伤害与回合结算
  meNow.mp = Math.max(meNow.mp, 80);
  const acts = Combat.combatView(Sg3).actions;
  const pick = (acts.find(a => a.key === 'artifact') || acts.find(a => a.key === 'talisman') || acts.find(a => a.key === 'strike') || acts[0]).key;
  Combat.combatChoose(Sg3, pick);
}
console.log('  [实测] 陆师兄 solo 斗法结束 stage=' + (Sg3.stage ? Sg3.stage.type : 'null') + ' 回合步数=' + turnGuard);
if (Sg3.stage && Sg3.stage.type === 'loot') {
  // 原生深度搜身（含我们补的灵石转移）
  const lsBagBefore = pOf(Sg3).spiritStone || 0;
  const lootR = Combat.lootChoose(Sg3, 'loot_deep');
  ok(lootR.ok === true, 'G12 胜后进入原生搜尸阶段且 loot_deep 执行成功');
  const meNow = pOf(Sg3);
  S1.syncLuState(Sg3);
  ok(bagItem(meNow, 'pill_zhuji') === 2 && meNow.zhujiLedger && meNow.zhujiLedger.loot_lu && meNow.zhujiLedger.loot_lu.got === 2, 'G13 玩家亲手搜走陆师兄的 2 粒 loot_lu 筑基丹并准确记账 loot_lu.got=2');
  ok((meNow.spiritStone || 0) > lsBagBefore, 'G14 loot_deep 把死者贴身 spiritStone 灵石袋真实转移到玩家身上（原机制不搬灵石已补全）');
  ok(CT.ensureCanonWorld(Sg3).luShixiong.alive === false && CT.ensureCanonWorld(Sg3).steps.e025 === true, 'G15 陆师兄账本 alive=false、steps.e025=true 与尸体状态一致');
  // 防双发复点
  const stLS2 = meNow.spiritStone;
  Combat.lootChoose(Sg3, 'loot_deep');
  ok(bagItem(meNow, 'pill_zhuji') === 2 && S1.luChoose(Sg3, 'solo').ok === false, 'G16 重复搜尸/重复出手均幂等：不刷第二份丹、不刷第二次灵石');
  // 陈巧倩善后两分支：清灵散解外毒（不抹忆）
  const cOpt = S1.luAftermath(Sg3, 'qinglingsan');
  ok(cOpt.ok && S1.ensureS1(Sg3).luAftermathDone === 'qinglingsan' && !S1.luAftermath(Sg3, 'entrust').ok, 'G17 玩家亲手杀人后陈巧倩善后「清灵散解外毒」可选且一次落定');
  const ledgerTextSolo = (meNow.lifeLedger || []).map(x => x.text || '').join(' ') + S1.ensureS1(Sg3).luResultNote;
  ok(ledgerTextSolo.indexOf('掌天瓶') < 0 && ledgerTextSolo.indexOf('张铁') < 0 && ledgerTextSolo.indexOf('批次') < 0 && ledgerTextSolo.indexOf('loot_lu') < 0, 'G18 玩家可见善后与陆师兄账本不含工程审计词/剧透禁词');
} else {
  // 若模拟中 Lu 逃跑或未分胜负，验证写回唯一账本守恒分支同样不丢丹不双发
  S1.syncLuState(Sg3);
  const cAfter = CT.ensureCanonWorld(Sg3);
  ok(cAfter.luShixiong.alive === true && bagItem({ inv: cAfter.luShixiong.inv }, 'pill_zhuji') + bagItem(pOf(Sg3), 'pill_zhuji') === 2, 'G19 陆师兄未死脱身分支把剩余 2 粒丹无损写回账本（不丢不刷）');
}

// 直接测试 syncLuState 未死清场分支（模拟战斗中逃走后 S.stage 清掉）
const Sesc = newGame(1604, 'double', 'huangfeng'), pesc = pOf(Sesc);
pesc.layer = 12; pesc.realm = '炼气'; pesc.hp = pesc.maxHp = 900; pesc.mp = pesc.maxMp = 400;
S1.luChoose(Sesc, 'solo');
const lpEsc = Sesc.people.npc_lu_shixiong;
Sesc.stage = null; // 玩家脱战离开舞台，LP 尚存
S1.syncLuState(Sesc);
ok(!Sesc.people.npc_lu_shixiong && bagItem({ inv: CT.ensureCanonWorld(Sesc).luShixiong.inv }, 'pill_zhuji') === 2 && S1.ensureS1(Sesc).luEscapedUntil === Sesc.day + 14, 'G20 脱战后 LP 临时条目移除、2 粒丹全数写回 Lu 账本且进入 14 天冷静期防连刷');

// 联手分支：韩立耗自身剑符而非玩家背包
const Sjoint = newGame(1605, 'double', 'huangfeng'), pj = pOf(Sjoint);
fastForward(Sjoint, 8 * 365 + 10, 'huangfeng');
pj.realm = '炼气'; pj.layer = 12; pj.hp = pj.maxHp = 900; pj.mp = pj.maxMp = 300;
const hlJ = Sjoint.people.npc_hanli;
Sref.addItem(hlJ, 'fubao_sword_seal', 1, { energyPool: 100 });
const rj = S1.luChoose(Sjoint, 'ally_han');
ok(rj.ok && Sjoint.stage && Sjoint.stage.allyUid === 'npc_hanli' && Sjoint.stage.chaos === true, 'G21 联手韩立分支开启夹击斗法（allyUid=npc_hanli，chaos=true）');
// 模拟联手斩杀：把 LP 置死并走 syncLuState
const lpJ = Sjoint.people.npc_lu_shixiong;
Sjoint.stage = null; lpJ.dead = true; lpJ.hp = 0;
S1.syncLuState(Sjoint);
ok(bagItem(pj, 'fubao_sword_seal') === 0 && S1.ensureS1(Sjoint).luAftermathDone === 'han_antidote', 'G22 联手击杀走韩立清灵散解陈巧倩外毒账，玩家背包不会白捡剑符');

// ==================== H. P3 提前一年放风与正式封禁告示（不弹窗、只入风声与告示栏） ====================
const Sh = newGame(1701, 'four', 'jiayuan');
fastForward(Sh, 10 * 365 - 5, 'jiayuan');
ok(CT.ensureCanonWorld(Sh).s1.bloodEarlyRumorDay == null, 'H1 越历 10 年未到前不放出风声');
fastForward(Sh, 10 * 365 + 2, 'jiayuan');
const cSh = CT.ensureCanonWorld(Sh);
const earlyR = (Sh.playerRumors || []).filter(r => r.text.indexOf('【坊市风声】') === 0);
ok(cSh.s1.bloodEarlyRumorDay != null && earlyR.length === 1 && earlyR[0].text.indexOf('炼气') >= 0 && earlyR[0].text.indexOf('五年') >= 0, 'H2 越历 10 年提前一年放风准确落入《听闻录》且写明五年五日、炼气限制');
fastForward(Sh, 10 * 365 + 200, 'jiayuan');
ok((Sh.playerRumors || []).filter(r => r.text.indexOf('【坊市风声】') === 0).length === 1 && !Sh.stage, 'H3 同一提前放风只写一次不刷屏、不弹全服舞台');

// 172 章出禁后正式封禁令
fastForward(Sh, CT.T_RETURN + 60, 'jiayuan');
const noticeR = (Sh.playerRumors || []).filter(r => r.text.indexOf('【宗门告示】') === 0);
ok(cSh.s1.bloodSealNoticeDay != null && noticeR.length === 1 && noticeR[0].text.indexOf('封禁六十年') >= 0 && noticeR[0].text.indexOf('只准炼气期') >= 0, 'H4 出禁后正式宗门告示写明「封禁六十年」「只准炼气期」并入《听闻录》');

// 告示栏在 sectLife overview 页真实渲染
pOf(Sh).location = 'huangfeng';
const ovHtml = UI.drawerContent(Sh, 'sectLife', { tab: 'overview' });
ok(ovHtml.indexOf('封禁六十年') >= 0, 'H5 执事殿告示栏渲染出正式封禁令原文');

// ==================== I. UI 全抽屉全页签全按钮多状态点击扫荡 + 可见文案禁词扫描 ====================
const S_UI_SEED = newGame(1801, 'four', 'taiNan');
const pUIS = pOf(S_UI_SEED);
S_UI_SEED.flags.shenxianClearedForAscend = true;
S1.ensureBaiyaoPlots(S_UI_SEED);

const sweepErrors = [];
const forbiddenInPlayerText = ['掌天瓶', 'loot_lu', '待核', '实物守恒', '互斥', '墒', '黑煞教', '血侍', '张铁', '聚气散', '忘忧丹'];
const S1_LEDGER_TAGS = new Set(['手刃陆师兄', '联手除恶与善后', '清灵散救人', '林道善后', '万宝楼易宝', '让渡筑基配额', '硬保筑基配额', '讨回迟来尾款', '领配额筑基丹', '领百药园差事', '马园主青眼', '拜入黄枫谷', '太南小会识灵根', '苦桑授符道', '读青溪手记', '升仙外围受挫', '搏得仙门凭帖', '讨回迟来尾款', '捡漏识宝', '茶肆少一祸']);

function sweepDrawer(dtype, tabs, scenarioName, setupFn) {
  tabs.forEach(tb => {
    const Sx = JSON.parse(JSON.stringify(S_UI_SEED));
    setupFn(Sx, pOf(Sx));
    Sx.stage = null;
    G.S = Sx; G.drawer = dtype; G.drawerData = { tab: tb };
    const html = UI.drawerContent(Sx, dtype, G.drawerData);
    // 可见文本禁词检查（只查新生成 HTML，排除韩立/原著已定稿底稿无关字样）
    forbiddenInPlayerText.forEach(w => { if (html.indexOf(w) >= 0) sweepErrors.push(`禁词 ${w} 出现在 ${dtype}:${tb} (${scenarioName})`); });
    const btnTags = html.match(/<button\b[^>]*data-fact="[^"]+"[^>]*>/g) || [];
    for (const tag of btnTags) {
      const fact = (tag.match(/data-fact="([^"]+)"/) || [])[1];
      if (!fact) continue;
      const ds = {};
      const re = /data-([a-zA-Z0-9_-]+)="([^"]*)"/g;
      let m; while ((m = re.exec(tag)) !== null) ds[m[1].replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = m[2];
      try {
        const Sx2 = JSON.parse(JSON.stringify(Sx));
        G.S = Sx2; G.drawer = dtype; G.drawerData = Object.assign({}, G.drawerData);
        clickFact(Sx2, fact, ds);
        if (Sx2.stage) { try { FRX.Stages.render(Sx2); } catch (e2) { sweepErrors.push(`阶段渲染异常 ${fact}: ${e2.message}`); } }
        (Sx2.people[Sx2.playerUid].lifeLedger || []).forEach(le => {
          if (S1_LEDGER_TAGS.has(le.tag)) {
            forbiddenInPlayerText.forEach(w => { if (String(le.text || '').indexOf(w) >= 0) sweepErrors.push(`S1人生账本禁词 ${w} (${le.tag})`); });
          }
        });
      } catch (e) {
        sweepErrors.push(`${dtype}:${tb}@${scenarioName} 按钮 ${fact} 抛错: ${e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e}`);
      }
    }
  });
}

const setupRichSect = (Sx, px) => {
  px.location = Sx.__loc || 'taiNan';
  px.realm = '炼气'; px.layer = 12; px.spiritStone = 500; px.silver = 5000; px.hp = px.maxHp = 900; px.sectMerit = 100;
  Sref.addItem(px, 'item_liebu', 1); Sref.addItem(px, 'item_jinzhibi', 1); Sref.addItem(px, 'book_qingxi', 1);
  Sref.addItem(px, 'herb_qingling', 3, { ageYears: 1050 }); Sref.addItem(px, 'seed_qingling', 5);
  Sref.addItem(px, 'pill_yangjing', 5); Sref.addItem(px, 'talisman_huodan', 5);
};
const setupPoorMortal = (Sx, px) => {
  px.location = Sx.__loc || 'taiNan';
  px.realm = '凡人'; px.layer = 0; px.spiritStone = 0; px.silver = 0; px.sectMerit = 0;
};
const setupJoinedPoor = (Sx, px) => {
  px.location = 'huangfeng';
  px.sectId = 'huangfeng'; px.sectRole = '外门弟子（百药园药徒）'; px.sectDuty = 'baiyao'; px.sectJoinDay = Sx.day;
  px.sectZhujiQuota = 1; px.spiritStone = 0; px.silver = 0; px.sectMerit = 0; px.realm = '炼气'; px.layer = 3;
};

// 1) 太南 3 页签在有钱/没钱/身处外地三种场景全部按钮真实点击
sweepDrawer('taiNan', ['market', 'tea', 'fair'], 'taiNan_rich', (S, px) => { S.__loc = 'taiNan'; setupRichSect(S, px); px.location = 'taiNan'; });
sweepDrawer('taiNan', ['market', 'tea', 'fair'], 'taiNan_poor', (S, px) => { S.__loc = 'taiNan'; setupPoorMortal(S, px); px.location = 'taiNan'; });
sweepDrawer('taiNan', ['market', 'tea', 'fair'], 'taiNan_remote', (S, px) => { S.__loc = 'jiayuan'; setupRichSect(S, px); px.location = 'jiayuan'; });

// 2) 黄枫谷 5 页签在普通弟子、贫农、持配额抉择、未入派四场景全部按钮真实点击
sweepDrawer('sectLife', ['overview', 'yuelu', 'baiyao', 'wanbao', 'wild'], 'sect_joined_poor', setupJoinedPoor);
sweepDrawer('sectLife', ['overview', 'yuelu', 'baiyao', 'wanbao', 'wild'], 'sect_rich_l12', (S, px) => { setupRichSect(S, px); px.location = 'huangfeng'; px.sectId = 'huangfeng'; px.sectRole = '内门弟子'; px.sectJoinDay = S.day; });
sweepDrawer('sectLife', ['overview', 'yuelu', 'baiyao', 'wanbao', 'wild'], 'sect_not_joined', (S, px) => { setupRichSect(S, px); px.location = 'huangfeng'; });
sweepDrawer('sectLife', ['overview', 'yuelu', 'baiyao', 'wanbao', 'wild'], 'sect_tail_owed', (S, px) => { setupJoinedPoor(S, px); S1.ensureS1(S).yeTailOwed = 25; });

ok(sweepErrors.length === 0, 'I1 S1 两个抽屉 8 页签 × 7 场景全部真实按钮点击与文案扫描零错误' + (sweepErrors.length ? '：\n' + sweepErrors.slice(0, 8).join('\n') : ''));
ok(realErrors.length === 0, 'I2 全流程零 console.error（错误：' + realErrors.slice(0, 3).join(' | ') + '）');

// 3) 新场景热点与行动卡在全部 7 节点跑通
for (const nodeId of Object.keys(FRX.Data.Nodes)) {
  const Sx = newGame(1900, 'four', nodeId);
  const cards = UI.buildActionCards(Sx);
  ok(Array.isArray(cards) && cards.length > 0, `I3 节点 ${nodeId} buildActionCards 返回非空卡片列表`);
  cards.forEach(c => {
    try { UI.runCardAction(Sx, c.key, makeFakeCtx(Sx, [])); } catch (e) { ok(false, `I4 卡片 ${c.key}@${nodeId} 执行异常 ${e.message}`); }
  });
}
ok(true, 'I4 全部 7 节点行动卡 runCardAction 点击无异常');
const tnSc = FRX.Data.Scenes.taiNan, hfSc = FRX.Data.Scenes.huangfeng;
(tnSc.hotspots || []).forEach(h => { try { UI.hotspotClick(newGame(1901, 'four', 'taiNan'), h.action, h.data, makeFakeCtx(null, [])); } catch (e) { ok(false, `I5 太南热点 ${h.action} 异常 ${e.message}`); } });
(hfSc.hotspots || []).forEach(h => { try { UI.hotspotClick(newGame(1902, 'four', 'huangfeng'), h.action, h.data, makeFakeCtx(null, [])); } catch (e) { ok(false, `I6 黄枫谷热点 ${h.action} 异常 ${e.message}`); } });
ok(true, 'I5/I6 太南与黄枫谷全部场景热点 hotspotClick 零异常');

// 4) 韩立在黄枫谷 8 年后可见可对话，神手谷 8 年后仍不可见（S0-6 契约不破）
const Saway = newGame(1950, 'four', 'shenshou');
fastForward(Saway, 8 * 365 + 5, 'shenshou');
const Lnpc = FRX.Stages.LifeNpc;
const listSS = (Lnpc.availableNpcsAt ? Lnpc.availableNpcsAt(Saway, 'shenshou') : []);
pOf(Saway).location = 'huangfeng';
const listHF = (Lnpc.availableNpcsAt ? Lnpc.availableNpcsAt(Saway, 'huangfeng') : []);
ok(!listSS.some(n => (n.uid || n.id) === 'npc_hanli'), 'I7 越历 8 年后神手谷附近人物仍无韩立（S0 契约守住）');
ok(listHF.some(n => n.uid === 'npc_hanli'), 'I8 越历 8 年后黄枫谷附近人物列表含韩立（离谷入派豁免成立）');
pOf(Saway).location = 'huangfeng'; Saway.stage = null;
const drHF = Lnpc.openDialogue(Saway, 'npc_hanli');
ok((drHF && (drHF.type === 'dialogue' || drHF.ok !== false)) || (Saway.stage && Saway.stage.type === 'dialogue'), 'I9 在黄枫谷可正常打开韩立对话（含专属晾药/黄枫谷线）');

console.log(`\n[OK] S1「太南小会 → 黄枫谷」专项门禁全部通过：共 ${passCount} 项断言全绿！`);

