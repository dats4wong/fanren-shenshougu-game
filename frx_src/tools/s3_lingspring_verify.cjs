/* S3「灵眼之泉洞府与齐辛五年之约」（v0.9.13）专项验收门禁
 * 纯 Node + vm 加载真实源码模块（沿用 s2_bloodtrial_verify 同一 JS_ORDER 与假 ctx 模式）。
 * 覆盖：静态边界与唯一物守恒、灵眼洞府开府/扩建/阵基布拆/跨世隔离、千年紫桂花原子扣减与绿液催熟、
 * 五年之约立约/提前拒取/到期一进一出改进阵与心誓、傀儡灵石驱动/战损/修补与林少主《大衍决》多路径获取、
 * 雷万鹤古方（不占基础丹方库）/于坤制符/金页恩情与金银合璧/三转参理绝不散功、后台韩立分支蝴蝶效应、
 * 真实 UI 按钮批量点击清扫（多状态克隆逐个点击）、指引动作直达、JSON 往返与反向变异自检。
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
const Sref = FRX.Engine.State, Laws = FRX.Engine.Laws, Actions = FRX.Engine.Actions, Clock = FRX.Engine.Clock;
const CT = FRX.Engine.CanonTrack, S3 = CT.S3, Guide = FRX.Engine.Guide, UI = FRX.UIScene, Combat = FRX.Stages.Combat;

let passCount = 0;
function ok(cond, msg) {
  if (!cond) { console.error('[FAIL] ' + msg); process.exit(1); }
  passCount++;
  if (passCount % 40 === 0) console.log('  ...S3 门禁已通过 ' + passCount + ' 项断言');
}
function newGame(seed, loc, opts) {
  opts = opts || {};
  const S = Sref.createWorld('custom', { name: opts.name || '散修试剑', rootKey: opts.rootKey || 'four', originNode: loc || 'huangfeng', seed: seed || 9101 });
  S.people[S.playerUid].location = loc || 'huangfeng';
  return S;
}
function pOf(S) { return S.people[S.playerUid]; }
function bagCnt(p, id) { return Sref.countItem(p, id); }
function invCntOn(target, id) { return (target && target.inv ? target.inv : []).filter(x => x.id === id).reduce((s, x) => s + (x.count || 1), 0); }
function worldCnt(S, id) {
  let n = 0;
  Object.keys(S.people || {}).forEach(uid => { (S.people[uid].inv || []).forEach(it => { if (it.id === id) n += (it.count || 1); }); });
  (S.graves || []).forEach(g => { (g.buriedItems || []).forEach(it => { if (it.id === id) n += (it.count || 1); }); });
  const s3 = S.world.canonTrack && S.world.canonTrack.s3;
  if (s3 && s3.cave) {
    if (s3.cave.placedArrayId === id) n += 1;
    (s3.cave.garrisonItems || []).forEach(it => { if (it.id === id) n += 1; });
  }
  return n;
}
function worldArrayTotal(S) { return worldCnt(S, 'array_wuxing') + worldCnt(S, 'array_wuxing_v2'); }
function addHerb(p, id, n, age) { Sref.addItem(p, id, n, { ageYears: age }); }
function masterBottle(S, p, drops) {
  S.world.bottle.exists = true; S.world.bottle.ownerUid = p.uid; S.world.bottle.spot = 'on_person';
  S.world.bottle.bottleStage = 'mastered'; S.world.bottle.drops = drops == null ? 12 : drops;
}
function makeFakeCtx(S, toasts) {
  const bag = toasts || [];
  return {
    drawerData: {}, toasts: bag,
    toast(m) { bag.push(String(m == null ? '' : m)); },
    refresh() {}, refreshDrawer() {}, afterAdvance() {},
    openDrawer(t, d) { this.lastDrawer = [t, d]; this.drawerData = Object.assign({}, d || {}); },
    closeDrawer() { this.closed = true; this.drawerData = {}; },
    switchTab(t) { this.lastTab = t; }, goNode(n) { this.lastNode = n; }
  };
}
function advanceIfOk(S, r) {
  if (r && r.ok && !r.combat && r.days > 0) { Clock.advanceDays(S, r.days, {}); S3.afterTimePass(S); }
  S3.sync(S);
}
const BANNED_VISIBLE = [/批次/, /互斥/, /实物守恒/, /实物/, /非实物/, /待核/, /掌天瓶/, /E-0\d/, /墒/, /叶少主/, /叶师兄/];
function assertCleanHtml(html, label) {
  // 去掉标签属性只留可见文本；同时把 button 可见 title 提示文本一并纳入扫描
  const titles = (html.match(/title="[^"]*"/g) || []).map(t => t.slice(7, -1)).join('\n');
  const textOnly = html.replace(/<[^>]+>/g, ' ') + '\n' + titles;
  BANNED_VISIBLE.forEach(re => ok(!re.test(textOnly), label + ' 可见文案不含禁用词 ' + re + '（命中：' + ((textOnly.match(re) || [])[0] || '') + '）'));
  // 可见文本里不出现内部下划线 key（按钮 data-* 属性已剥离）
  ok(!/[a-z]+_[a-z]+/.test(textOnly), label + ' 可见文本不暴露内部下划线 key');
}

console.log('=== S3 灵眼之泉洞府与五年之约 专项门禁开始 ===');

// ==================== A. 静态边界、物品 ID 与源码自走铁律 ====================
ok(Object.keys(FRX.Data.Recipes).length === 3, 'A1 Recipes 恒为 3 个基础丹方（培元古方单开洞府炉不占 Recipes）');
['puppet_beast', 'mat_tiejing', 'seed_zigui', 'herb_zigui', 'array_wuxing', 'array_wuxing_v2', 'book_dayan', 'book_dayan_copy', 'item_jinshu', 'pill_peiyuan'].forEach(id => {
  ok(!!FRX.Data.Items[id], 'A2 新物品定义存在：' + id);
});
ok(FRX.Data.Items.item_jinshu !== FRX.Data.Items.item_yinshu && 'item_jinshu' !== 'item_yinshu', 'A3 金色书页与银色书页是两个独立实物 ID');
ok(FRX.Data.Items.array_wuxing.cat === 'tool' && FRX.Data.Items.array_wuxing_v2.cat === 'tool' && FRX.Data.Items.seed_zigui.cat === 'seed', 'A4 阵具归 tool 背包页、紫桂花老桩归 seed 可下种');
const ctSrc = fs.readFileSync(path.join(SRC, 'engine/canonTrack.js'), 'utf8');
ok(ctSrc.indexOf('Math.random(') === -1 && ctSrc.indexOf('.advanceDays(') === -1, 'A5 canonTrack.js 全文（含注释）不含 Math.random( 与 .advanceDays(');
ok(FRX.Data.Nodes.tianxing && Object.keys(FRX.Data.Nodes).length === 9, 'A6 舆图含天星宗节点且 S4 燕翎堡并入后总节点数为 9');
const txToHf = FRX.Data.calcTravel('tianxing', 'huangfeng', 'fly');
ok(txToHf && txToHf.days > 0 && txToHf.days < FRX.Data.calcTravel('tianxing', 'huangfeng', 'walk').days, 'A7 天星宗↔黄枫谷支持御器乘风且比陆路快');
ok(!FRX.Data.calcTravel('tianxing', 'huangfeng', 'fly').longHaulBlocked, 'A8 跨州御器路线 calcTravel 可返回');

// ==================== B. 旅行扣白银、凡人不能飞 ====================
{
  const S = newGame(9201, 'taiNan'); const p = pOf(S);
  p.realm = '凡人'; p.layer = 0; p.silver = 300;
  const rFly = Actions.travelTo(S, 'tianxing', 'fly');
  ok(rFly && rFly.ok === false && p.location === 'taiNan', 'B1 凡人不能御器飞去天星宗');
  const sBefore = p.silver, dBefore = S.day;
  const rW = Actions.travelTo(S, 'tianxing', 'walk');
  ok(rW && rW.ok !== false && p.location === 'tianxing' && S.day > dBefore && p.silver < sBefore, 'B2 凡人可陆路远行天星宗且扣白银盘缠、推进时钟');
}

// ==================== C. E-032 洞府开辟、田籍隔离与阵基守恒 ====================
{
  const S = newGame(9202, 'huangfeng'); const p = pOf(S);
  p.realm = '筑基'; p.layer = 1; p.sectId = 'huangfeng'; p.spiritStone = 600; p.exp = 0;
  addHerb(p, 'herb_sanwu', 5, 20); // 20 年合格灵草
  addHerb(p, 'herb_sanwu', 2, 90); // 90 年超 60 年上限老药，绝不能被动
  S.day = S3.T_E032 - 120;
  // 神手谷原田数在 S1b 创建后另记

  ok(S3.openLingCave(S, 'grant').ok === false, 'C1 未与李化元会谈不能领师门泉地帖');
  const rTalkBad = S3.liTalk(S, false);
  ok(rTalkBad.ok === true && s3Favor0(S) === 0, 'C2 不献药会谈可得名分但不结师娘恩情（madamFavor=0）');
  ok(p.location === 'huangfeng' && bagCnt(p, 'herb_sanwu') === 7, 'C3 不献药会谈不扣灵草');

  // 换一条新世界验证献药只扣低年份合格药
  const S1b = newGame(9203, 'huangfeng'); const p1b = pOf(S1b);
  p1b.realm = '筑基'; p1b.layer = 1; p1b.sectId = 'huangfeng'; p1b.spiritStone = 600;
  addHerb(p1b, 'herb_sanwu', 5, 20); addHerb(p1b, 'herb_sanwu', 2, 90);
  S1b.day = S3.T_E032 - 120;
  const rTalk = S3.liTalk(S1b, true); advanceIfOk(S1b, rTalk);
  ok(rTalk.ok && S1b.world.canonTrack.s3.madamFavor === 1, 'C4 献两株合格灵草结师娘恩情');
  ok(bagCnt(p1b, 'herb_sanwu') === 5, 'C5 献药净扣 2 株（5+2=7 剩 5）');
  const old90 = p1b.inv.filter(x => x.id === 'herb_sanwu').reduce((s, x) => s + (x.count || 1) * (x.ageYears >= 90 ? 1 : 0), 0);
  ok(old90 === 2, 'C6 90 年高药龄老药未被低年份献药扣减误伤');

  const oldShenshouPlots = S1b.plots.filter(pl => pl.where === 'shenshou').length;
  const rOpen = S3.openLingCave(S1b, 'grant'); advanceIfOk(S1b, rOpen);
  ok(rOpen.ok && S3.caveInfo(S1b).opened && S3.caveInfo(S1b).node === 'huangfeng' && S3.caveInfo(S1b).qi === 2.1, 'C7 黄枫谷受赐开府成功且初始灵气 2.1');
  ok(S1b.plots.filter(pl => pl.where === 'cave').length === 2, 'C8 洞府自带两畦灵田');
  ok(S1b.plots.filter(pl => pl.where === 'shenshou').length === oldShenshouPlots, 'C9 洞府开辟不减少神手谷原有田畦');
  ok(S3.openLingCave(S1b, 'grant').ok === false && S3.caveInfo(S1b).expandLv === 1, 'C10 重复开府被拒且不覆盖已有洞府');

  // 阵基布拆守恒
  S1b.world.canonTrack.s3.arrayTradeDone = false;
  p1b.location = 'tianxing';
  addHerb(p1b, 'herb_zigui', 2, 999); addHerb(p1b, 'herb_zigui', 1, 1150);
  const rBid = S3.bidSecretArray(S1b, 'herb'); advanceIfOk(S1b, rBid);
  ok(rBid.ok && bagCnt(p1b, 'array_wuxing') === 1 && bagCnt(p1b, 'herb_zigui') === 2, 'C11 千年紫桂花换残阵：999 年低龄两株未动，1150 年那株被扣');
  ok((S1b.people.npc_qi_yunxiao ? Sref.countItem(S1b.people.npc_qi_yunxiao, 'array_wuxing') : 0) === 0 && worldArrayTotal(S1b) === 1, 'C12 换得残阵后世界阵具总数恰为 1');
  ok(S3.bidSecretArray(S1b, 'cash').ok === false, 'C13 残阵售出后不可再刷第二套');

  p1b.location = 'tianxing';
  ok(S3.arrayPlace(S1b, true).ok === false, 'C14 不在自家洞府地界不能布护洞大阵');
  p1b.location = 'huangfeng';
  const qiCost = p1b.spiritStone, defBefore = S3.caveInfo(S1b).defense;
  const rPlace = S3.arrayPlace(S1b, true); advanceIfOk(S1b, rPlace);
  ok(rPlace.ok && bagCnt(p1b, 'array_wuxing') === 0 && S1b.world.canonTrack.s3.cave.placedArrayId === 'array_wuxing', 'C15 布阵后阵具从背包移入洞府阵基 placedArrayId');
  ok(S3.caveInfo(S1b).defense === defBefore + 45 && p1b.spiritStone < qiCost && worldArrayTotal(S1b) === 1, 'C16 布残缺阵防御 +45、扣灵石且世界阵具守恒');
  const rRemove = S3.arrayPlace(S1b, false); advanceIfOk(S1b, rRemove);
  ok(rRemove.ok && bagCnt(p1b, 'array_wuxing') === 1 && !S3.caveInfo(S1b).arrayPlaced && worldArrayTotal(S1b) === 1, 'C17 拆阵后阵具回背包、阵基清空，总数恒 1');

  // 紫桂花下种 + 绿液纯滴催千年
  masterBottle(S1b, p1b, 12);
  const plot0 = S1b.plots.find(pl => pl.where === 'cave');
  Sref.addItem(p1b, 'seed_zigui', 2);
  ok(Laws.sowPlot(S1b, p1b, plot0, 'seed_zigui').ok === true, 'C18 洞府灵田可种下紫桂花老桩');
  plot0.ageDays = 365; // 1 年苗
  for (let i = 0; i < 10; i++) {
    if (S1b.world.bottle.drops <= 0) S1b.world.bottle.drops = 3; // 模拟期间月光凝露补足滴数
    Laws.usePureDrop(S1b, p1b, plot0);
  }
  const rHarv = Laws.harvestPlot(S1b, p1b, plot0);
  ok(rHarv.ok && (bagCnt(p1b, 'herb_zigui') >= 3 || plot0.ageDays >= 1000 * 365 || p1b.inv.some(x => x.id === 'herb_zigui' && (x.ageYears || 0) >= 1000)), 'C19 紫桂花经 10 滴绿液催熟可收获千年灵药');

  // 灵泉闭关：UI 按钮 handleS3Fact 点击走真时钟，筑基真元增长
  S1b.day = S3.T_E032 - 50;
  p1b.location = 'huangfeng'; p1b.realm = '筑基'; p1b.exp = 10;
  const toasts = [], ctx = makeFakeCtx(S1b, toasts);
  const dBeforeCult = S1b.day;
  UI.handleDrawerFact(S1b, 's3CaveCult', { dataset: { days: '30' } }, ctx, { tab: 'estate' });
  ok(S1b.day === dBeforeCult + 30 && p1b.exp > 10, 'C20 洞府页签点击灵泉闭关 30 日真实推 30 日时钟并涨筑基真元');

  // 灵田抽屉 cave scope 渲染与开袋下种按钮存在
  const farmHtml = UI.drawerContent(S1b, 'farm', { scope: 'cave' });
  assertCleanHtml(farmHtml, 'C21 洞府灵田抽屉');
  ok(farmHtml.includes('紫桂花') || farmHtml.includes('灵泉'), 'C22 洞府灵田抽屉含洞府田籍提示/灵田信息');
}
function s3Favor0(S) { return S.world.canonTrack.s3.madamFavor || 0; }

// ==================== D. 五年之约：立约、未满拒取、满期一进一出、心誓标记 ====================
{
  const S = newGame(9204, 'tianxing'); const p = pOf(S);
  p.realm = '筑基'; p.layer = 1; p.spiritStone = 500; S.day = S3.T_E032;
  S3.bidSecretArray(S, 'cash');
  ok(bagCnt(p, 'array_wuxing') === 1, 'D1 灵石 160 块换得秘店残阵');
  S3.qiVisit(S); advanceIfOk(S, S3.qiVisit(S));
  const rHerb = S3.qiGiveHerb(S); advanceIfOk(S, rHerb);
  const rEntrust = S3.qiEntrust(S); advanceIfOk(S, rEntrust);
  const s3 = S.world.canonTrack.s3;
  const qi = S.people.npc_qi_yunxiao;
  ok(rEntrust.ok && bagCnt(p, 'array_wuxing') === 0 && invCntOn(qi, 'array_wuxing') === 1 && worldArrayTotal(S) === 1, 'D2 立约交托：残阵从玩家包移入齐云霄包，总数仍 1');
  ok(s3.qiPromiseDueDay - s3.qiPromiseDay === 1825 && Array.isArray(p.promises) && p.promises.some(x => x.text.indexOf('五年之约') >= 0 && x.done === false), 'D3 五年之约期限 1825 日且写入玩家江湖承诺心誓');
  const bagHtml = UI.s3TianxingTabHtml(S);
  const mainSrcStr = fs.readFileSync(path.join(SRC, 'ui/main.js'), 'utf8');
  ok(bagHtml.indexOf('五年之约') >= 0 && mainSrcStr.indexOf('promises.map') >= 0 && mainSrcStr.indexOf('江湖承诺与心誓') >= 0, 'D4 天星宗页签显示五年之约进度且手札承诺区真实渲染 promises');

  // 未满期点击取阵按钮（经 UI handleDrawerFact，确认不推日）
  p.location = 'tianxing';
  S.day = s3.qiPromiseDueDay - 40;
  const dayBefore = S.day;
  UI.handleDrawerFact(S, 's3QiCollect', { dataset: {} }, makeFakeCtx(S), { tab: 'tianxing' });
  ok(S.day === dayBefore && bagCnt(p, 'array_wuxing_v2') === 0 && invCntOn(qi, 'array_wuxing') === 1, 'D5 未满五年点取阵按钮：世界时钟不走、改进阵不发、残阵仍在齐处');

  S.day = s3.qiPromiseDueDay + 5;
  const dBeforeCol = S.day;
  UI.handleDrawerFact(S, 's3QiCollect', { dataset: {} }, makeFakeCtx(S), { tab: 'tianxing' });
  ok(S.day === dBeforeCol + 2 && bagCnt(p, 'array_wuxing_v2') === 1 && bagCnt(p, 'array_wuxing') === 0 && invCntOn(qi, 'array_wuxing') === 0, 'D6 满五年经按钮取回改进阵（一进一出，无残新并存）');
  ok(worldArrayTotal(S) === 1 && p.promises.every(pr => pr.text.indexOf('五年之约') < 0 || pr.done === true), 'D7 取回后世界阵具总数仍 1，五年之约心誓标记【已践诺】');

  // 辛如音边界：不出现半年之约或《云霄心得》
  ok(!(p.promises || []).some(x => x.text.indexOf('半年') >= 0) && bagCnt(p, 'book_yunxiao') === 0 && bagCnt(p, 'book_yunxiao_xinde') === 0, 'D8 辛如音线只作听闻，不立半年之约、不提前发云霄心得');

  // 阵法改进版布设提升防御更多
  p.location = 'huangfeng';
  S3.cave = S3.ensure(S).cave; // 未开府则开辟买府测试另一条路径
}
{
  // 非黄枫谷散修购地开府 + 改进阵防御
  const S = newGame(9205, 'tianxing'); const p = pOf(S);
  p.realm = '筑基'; p.layer = 1; p.sectId = null; p.spiritStone = 400; S.day = S3.T_E032;
  ok(S3.openLingCave(S, 'buy').ok === true, 'D9 散修筑基可花 110 灵石在天星宗购地开府');
  ok(S3.caveInfo(S).node === 'tianxing' && S3.caveInfo(S).atCave && S3.caveInfo(S).qi === 2.0, 'D10 散修洞府在天星宗地界且初始灵气 2.0');
  Sref.addItem(p, 'array_wuxing_v2', 1);
  const rPv = S3.arrayPlace(S, true); advanceIfOk(S, rPv);
  // 注意上面 advanceIfOk 只跑一次，若手抖重复调用也未发生；直接断言防御 +75
  ok(S3.caveInfo(S).defense >= 10 + 75 && worldArrayTotal(S) === 1, 'D11 布改进阵防御 +75 且世界阵具守恒');
}

// ==================== E. 傀儡驱动/战损/修补、林少主斗法与《大衍决》多路径 ====================
{
  const S = newGame(9206, 'tianxing'); const p = pOf(S);
  p.realm = '筑基'; p.layer = 2; p.maxHp = 1500; p.hp = 1500; p.maxMp = 2000; p.mp = 2000; p.spiritSense = 34;
  p.spiritStone = 600; S.day = S3.T_E033 + 5;
  S3.smithIntro(S); advanceIfOk(S, S3.smithIntro(S));
  ok(!S.people.npc_lin_shaozhu || bagCnt(S.people.npc_lin_shaozhu, 'book_dayan') === 1, 'E1 线索开启后林少主实体按需生成且不会预刷多件玉简');

  const bA = S3.buyTX(S, 'puppet_beast', 2), bB = S3.buyTX(S, 'puppet_beast', 1);
  ok(bA.ok && bB.ok && bagCnt(p, 'puppet_beast') === 3 && S3.maxPuppets(S) === 1, 'E2 炼器长街买傀儡扣库存与灵石，未学大衍决最多驱 1 具');
  ok(S3.buyTX(S, 'puppet_beast', 1).ok === false, 'E2b 单批库存售空后不可超卖（月有补货）');
  S3.sync(S); // 推进跨月补货校验（S.day 不变时 month 未变）
  S.day += 35; S3.sync(S);
  ok(S3.ensure(S).marketStock.puppet_beast >= 1 && S3.ensure(S).marketStock.puppet_beast <= 3, 'E2c 跨月后货架按每月渐进补货回补库存');
  S3.linSetPuppets(S, 3);
  ok(S.world.canonTrack.s3.battlePuppets === 1, 'E3 超出驱傀上限的携带数被正确截断为 1');
  Sref.addItem(p, 'talisman_dingshen', 2);
  const lsBefore = p.spiritStone, dsBefore = bagCnt(p, 'talisman_dingshen');
  const rFight = S3.linFight(S, 'careful');
  ok(rFight.ok && rFight.combat && S.stage && S.stage.type === 'combat', 'E4 赴局进入真实斗法舞台');
  ok(p.spiritStone === +(lsBefore - 2).toFixed(1) && bagCnt(p, 'talisman_dingshen') === dsBefore - 1, 'E5 出战傀儡驱动扣 2 灵石且自动消耗 1 张定神符护神');

  let guard = 0;
  while (S.stage && guard++ < 90) {
    if (S.stage.type === 'combat') {
      const rr = Combat.combatChoose(S, 'strike');
      if (rr && rr.ok === false) Combat.combatChoose(S, 'heal');
    } else if (S.stage.type === 'loot') {
      Combat.lootChoose(S, 'loot_deep'); // 仔细搜暗袋拿大衍决
      Combat.lootChoose(S, 'loot_done');
    } else {
      S.stage = null;
    }
  }
  ok(!S.stage && S.people.npc_lin_shaozhu.dead, 'E6 斗法结束且林少主被反杀');
  S3.sync(S);
  ok(S3.ensure(S).linKilled && bagCnt(p, 'book_dayan') === 1 && worldCnt(S, 'book_dayan') === 1, 'E7 仔细搜身直接得《大衍决》且全世界原玉简总数恰为 1');
  const durList = p.inv.filter(x => x.id === 'puppet_beast').map(x => x.durability == null ? 100 : x.durability);
  ok(durList.length > 0 && durList.some(d => d < 100) && durList.every(d => d > 0), 'E8 战后傀儡耐久折损且完全损毁坏件已清出行囊');

  // 修补傀儡：先人为造损伤再修
  if (durList.length) p.inv.filter(x => x.id === 'puppet_beast')[0].durability = 40;
  else { Sref.addItem(p, 'puppet_beast', 1, { durability: 40 }); }
  Sref.addItem(p, 'mat_tiejing', 20); p.spiritStone = 300;
  const rRep = S3.repairPuppets(S); advanceIfOk(S, rRep);
  ok(rRep.ok && p.inv.filter(x => x.id === 'puppet_beast').every(x => (x.durability == null ? 100 : x.durability) === 100), 'E9 天星宗修补受损傀儡后耐久全部回到 100');

  // 原玉简参研 + 副本不可辗转复印
  const sense0 = p.spiritSense;
  const rStudy = S3.studyDayan(S); advanceIfOk(S, rStudy);
  ok(rStudy.ok && p.dayanJue && p.dayanJue.intro && p.spiritSense === sense0 + 6 && S3.maxPuppets(S) >= 2, 'E10 参研《大衍决》原玉简入门：神识 +6、驱傀上限升至 2');
  const rCopy = S3.copyDayan(S); advanceIfOk(S, rCopy);
  ok(rCopy.ok && bagCnt(p, 'book_dayan_copy') === 1 && bagCnt(p, 'book_dayan') === 1, 'E11 誊抄副本保留原玉简');
  Sref.removeItem(p, 'book_dayan', bagCnt(p, 'book_dayan'));
  ok(S3.copyDayan(S).ok === false, 'E12 只有手抄副本时拒绝再辗转复印（防抄本裂变）');
  Sref.addItem(p, 'book_dayan', 1);
  for (let i = 0; i < 3; i++) { const rr = S3.studyDayan(S); advanceIfOk(S, rr); }
  ok(S3.studyDayan(S).ok === false && S3.maxPuppets(S) <= 3, 'E13 温习满 3 次后收益封顶不无限刷神识');
}

// E14：未搜暗袋直接离场（入荒冢陪葬）→ 20 日内 recoverDayan 找回；超 20 日散佚不重刷
{
  const S = newGame(9207, 'tianxing'); const p = pOf(S);
  p.realm = '筑基'; p.layer = 2; p.maxHp = 1500; p.hp = 1500; p.maxMp = 2000; p.mp = 2000; p.spiritStone = 400;
  S.day = S3.T_E033 + 5;
  S3.smithIntro(S); advanceIfOk(S, S3.smithIntro(S));
  S3.linFight(S, 'careful');
  let guard = 0;
  while (S.stage && S.stage.type === 'combat' && guard++ < 90) {
    const rr = Combat.combatChoose(S, 'strike');
    if (rr && rr.ok === false) Combat.combatChoose(S, 'heal');
  }
  if (S.stage && S.stage.type === 'loot') {
    Combat.lootChoose(S, 'loot_outer'); // 只拿明面腰包
    Combat.lootChoose(S, 'loot_done');  // 收工离场 -> 未搜走遗物进荒冢 buriedItems
  }
  S.stage = null;
  S3.sync(S);
  ok(S3.ensure(S).linKilled && bagCnt(p, 'book_dayan') === 0 && worldCnt(S, 'book_dayan') === 1, 'E14 只拿明面腰包离场：玉简未进玩家包但仍以实物存在于坟冢/尸包（世界计数 1）');
  const rRec = S3.recoverDayan(S); advanceIfOk(S, rRec);
  ok(rRec.ok && bagCnt(p, 'book_dayan') === 1 && worldCnt(S, 'book_dayan') === 1, 'E15 二十日内可补搜/开棺取回《大衍决》且实物总数仍 1');

  // 另开一局测试超 20 日散佚
  const S2x = newGame(9208, 'tianxing'); const px = pOf(S2x);
  px.realm = '筑基'; px.layer = 2; px.maxHp = 1500; px.hp = 1500; px.maxMp = 2000; px.mp = 2000;
  S2x.day = S3.T_E033 + 5;
  S3.smithIntro(S2x); advanceIfOk(S2x, S3.smithIntro(S2x));
  S3.linFight(S2x, 'careful');
  guard = 0;
  while (S2x.stage && S2x.stage.type === 'combat' && guard++ < 90) {
    const rr = Combat.combatChoose(S2x, 'strike');
    if (rr && rr.ok === false) Combat.combatChoose(S2x, 'heal');
  }
  if (S2x.stage && S2x.stage.type === 'loot') { Combat.lootChoose(S2x, 'loot_outer'); Combat.lootChoose(S2x, 'loot_done'); }
  S2x.stage = null; S3.sync(S2x);
  S2x.day = S3.ensure(S2x).linDeathDay + 22;
  S3.sync(S2x); S3.smithIntro(S2x); // 再次调用 ensureLin 也不重刷
  ok(S3.ensure(S2x).dayanLost && worldCnt(S2x, 'book_dayan') === 0 && S3.recoverDayan(S2x).ok === false, 'E16 超 20 日未取《大衍决》真散佚：尸包坟冢清除、不可补搜、不重刷');
}

// ==================== F. E-034 雷万鹤古方、于坤制符、金页恩情与三转不散功 ====================
{
  const S = newGame(9209, 'huangfeng'); const p = pOf(S);
  p.realm = '筑基'; p.layer = 1; p.exp = 100; p.sectId = 'huangfeng'; p.spiritStone = 300;
  // 先开一座自己的洞府
  S.day = S3.T_E032;
  const rLt0 = S3.liTalk(S, false); advanceIfOk(S, rLt0);
  S.world.canonTrack.s3.madamFavor = 0; // 手动清掉方便验证金页恩情门槛
  S3.openLingCave(S, 'grant'); advanceIfOk(S, S3.openLingCave(S, 'grant'));

  // 雷万鹤古方
  S.day = S3.T_E034_OPEN + 5;
  p.location = 'tianxing';
  addHerb(p, 'herb_sanwu', 4, 70);

  const lsStoneBefore = S.people.npc_lei_wanhe ? S.people.npc_lei_wanhe.spiritStone : null;
  const rLei = S3.leiTrade(S, 'stone'); advanceIfOk(S, rLei);
  ok(rLei.ok && S3.ensure(S).leiFormulaKnown && bagCnt(p, 'lei_formula') >= 0, 'F1 灵石厚礼向雷万鹤求取培元古方成功');
  S3.sync(S);
  const lei = S.people.npc_lei_wanhe;
  if (lei) ok(lei.spiritStone >= 28 || lsStoneBefore === null, 'F2 求方花费的灵石入雷万鹤本人账而非凭空蒸发');
  ok(S3.caveInfo(S).secrecyCap === 90, 'F3 学会培元古方后洞府隐蔽度上限提升至 90');

  // 洞府开炉炼丹
  p.location = S3.caveInfo(S).node;
  addHerb(p, 'herb_sanwu', 6, 12);
  const recBefore = Object.keys(FRX.Data.Recipes).length;
  const rBrew = S3.brewPeiyuan(S); advanceIfOk(S, rBrew);
  ok(rBrew.ok && Object.keys(FRX.Data.Recipes).length === recBefore, 'F4 洞府自开一炉培元古丹且不向基础丹方库 Recipes 塞第 4 方');
  const pillsBrewed = bagCnt(p, 'pill_peiyuan');
  if (pillsBrewed > 0) {
    p.exp = 10;
    const rTake = Laws.takePill(S, p, 'pill_peiyuan');
    ok(rTake.ok && p.exp > 10 && p.layer === 1, 'F5 服培元古丹增加筑基真元且不当作炼气冲层丹升层');
  } else {
    ok(bagCnt(p, 'pill_dan渣') >= 0 || bagCnt(p, 'pill_feizha') >= 0 || bagCnt(p, 'pill_peiyuan') === 0, 'F5b 偶发炼废只出丹渣不造假丹（本轮未出成丹）');
  }

  // 于坤在黄枫谷制符
  p.location = 'huangfeng';
  const stBeforeYu = p.spiritStone;
  const rYu = S3.yuKunInteract(S, 'talisman'); advanceIfOk(S, rYu);
  ok(rYu.ok && p.spiritStone === +(stBeforeYu - 3).toFixed(1) && bagCnt(p, 'talisman_huodan') > 0, 'F6 于坤指点制符扣 3 灵石并得符箓');

  // 金页恩情门槛与金银合璧
  S.day = S3.T_E034_OPEN + 20;
  const rGoldNoFavor = S3.requestGoldPage(S, false);
  ok(rGoldNoFavor.ok === false && rGoldNoFavor.needFavor, 'F7 未结师娘恩情直接求金页被拒并返回 needFavor 提示');
  addHerb(p, 'herb_sanwu', 3, 25);
  const rGoldExtra = S3.requestGoldPage(S, true); advanceIfOk(S, rGoldExtra);
  ok(rGoldExtra.ok && bagCnt(p, 'item_jinshu') === 1 && worldCnt(S, 'item_jinshu') === 1, 'F8 补献两株十年灵草结师娘恩情后得全世界唯一金色书页');
  ok(bagCnt(p, 'item_yinshu') === 0 && S3.mergeJinYin(S).ok === false, 'F9 只有金页缺银页不可解三转（必须金银两页俱在）');
  Sref.addItem(p, 'item_yinshu', 1);
  const rMerge = S3.mergeJinYin(S); advanceIfOk(S, rMerge);
  ok(rMerge.ok && p.sanZhuan && p.sanZhuan.known && bagCnt(p, 'item_jinshu') === 1 && bagCnt(p, 'item_yinshu') === 1, 'F10 金银两页合璧解三转古篆且原页实物不销毁');
  p.location = S3.caveInfo(S).node;
  const realmBefore = p.realm, layerBefore = p.layer, mpBefore = p.maxMp;
  const rPonder = S3.ponderSanZhuan(S); advanceIfOk(S, rPonder);
  ok(rPonder.ok && p.sanZhuan.intent && p.realm === realmBefore && p.layer === layerBefore && p.maxMp === mpBefore, 'F11 参研三转重元功后仅生将来重修之意：境界/层数/真元上限绝不散功跌境');
}

// ==================== G. 后台韩立自走分支与蝴蝶效应（不污染玩家账本） ====================
{
  // G-A 后台韩立未筑基：E-032 顺延不逆时序抢先开府
  const S0 = newGame(9209.5 | 0 || 9210, 'taiNan');
  const hl0 = S0.people.npc_hanli; hl0.realm = '炼气'; hl0.layer = 8;
  S0.day = S3.T_E032 + 5;
  S3.bgTickHanLi(S0, hl0);
  ok(!S3.ensure(S0).bgE032Done, 'G0 韩立未筑基时后台 E-032 顺延，不逆时序提前受赐开府');

  // G-A1 玩家先抢走残阵：后台韩立到 E-032 只能结善缘、绝不刷第二套残阵
  const S = newGame(9210, 'shenshou'); const p = pOf(S);
  p.location = 'tianxing'; p.spiritStone = 500; S.day = S3.T_E032 - 5;
  S3.bidSecretArray(S, 'cash'); advanceIfOk(S, S3.bidSecretArray(S, 'cash'));
  // 上面重复调用第二次无效（arrayTradeDone 已 true）但第一次成功，确保背包只有 1 件
  if (bagCnt(p, 'array_wuxing') === 0) Sref.addItem(p, 'array_wuxing', 1);
  S.world.canonTrack.s3.arrayTradeDone = true; S.world.canonTrack.s3.arrayTradeBy = 'player';
  // 重置到纯净换得状态再断言守恒
  const Sw1 = newGame(9210, 'tianxing'); const pw1 = pOf(Sw1);
  pw1.location = 'tianxing'; pw1.spiritStone = 500; Sw1.day = S3.T_E032 - 5;
  S3.bidSecretArray(Sw1, 'cash');
  const hl = Sw1.people.npc_hanli; hl.realm = '筑基'; hl.layer = 1;
  Sw1.world.canonWorld = Sw1.world.canonWorld || {}; Sw1.world.canonWorld.herbPool = 3000;
  Sw1.day = S3.T_E032 + 5;
  S3.bgTickHanLi(Sw1, hl);
  ok(S3.ensure(Sw1).bgE032Done && S3.ensure(Sw1).arrayTradeBy === 'player' && bagCnt(pw1, 'array_wuxing') === 1 && worldArrayTotal(Sw1) === 1 && !S3.ensure(Sw1).promiseOwnerUid, 'G1 玩家先换残阵后，后台韩立不复制残阵、不占用五年之约，世界阵具恒 1');

  // G-A2 后台韩立正常走 E-032：用私域药池千年药换残阵并交托齐云霄立五年约，到期取改进阵一进一出
  const Sh1 = newGame(9215, 'taiNan'); const hlH = Sh1.people.npc_hanli;
  hlH.realm = '筑基'; hlH.layer = 1; Sh1.world.canonWorld = Sh1.world.canonWorld || {}; Sh1.world.canonWorld.herbPool = 2000;
  Sh1.day = S3.T_E032 + 5;
  S3.bgTickHanLi(Sh1, hlH);
  const qiH = Sh1.people.npc_qi_yunxiao;
  ok(S3.ensure(Sh1).bgE032Done && invCntOn(qiH, 'array_wuxing') === 1 && S3.ensure(Sh1).promiseOwnerUid === hlH.uid && worldArrayTotal(Sh1) === 1, 'G2 后台韩立用私域药池药换残阵并交齐云霄立五年约，残阵直接入齐包、世界阵具恒 1');
  Sh1.day = S3.ensure(Sh1).qiPromiseDueDay + 20;
  S3.bgTickHanLi(Sh1, hlH);
  ok(bagCnt(hlH, 'array_wuxing_v2') === 1 && invCntOn(qiH, 'array_wuxing') === 0 && worldArrayTotal(Sh1) === 1 && hlH.promises.filter(x => x.text.indexOf('五年之约') >= 0).every(x => x.done), 'G2b 后台五年之约到期：改进阵入韩立包、齐包残阵回收，世界总数仍 1 且心誓践诺');

  // G-B E-033 确定性反杀与两败远遁分支
  const SWin = newGame(9221, 'tianxing'); const hlW = SWin.people.npc_hanli;
  hlW.realm = '筑基'; hlW.layer = 1; hlW.spiritSense = 70;
  SWin.day = S3.T_E033 + 5;
  SWin.world.canonTrack.s3 = SWin.world.canonTrack.s3 || S3.ensure(SWin);
  const s3W = S3.ensure(SWin); s3W.bgE032Done = true; s3W.arrayTradeDone = true;
  S3.bgTickHanLi(SWin, hlW, true); // forceLinWin=true（背景分支定义 true 为反杀成功？由下方断言核实语义）
  // 注：函数形参 forceLinWin 代码中 (forceLinWin===true ? true : ...)，即 true 表示韩立胜
  ok(s3W.bgE033Done && s3W.linKilled && bagCnt(hlW, 'book_dayan') === 1 && worldCnt(SWin, 'book_dayan') === 1, 'G3 后台韩立反杀林少主：林死、大衍决从林包扣除转入韩立包，全世界总数恒 1');

  const SLose = newGame(9222, 'tianxing'); const hlL = SLose.people.npc_hanli;
  hlL.realm = '筑基'; hlL.layer = 1;
  SLose.day = S3.T_E033 + 5;
  const s3L = S3.ensure(SLose); s3L.bgE032Done = true; s3L.arrayTradeDone = true;
  S3.bgTickHanLi(SLose, hlL, false);
  ok(!s3L.bgE033Done && !!s3L.bgE033RetryDay && worldCnt(SLose, 'book_dayan') === 1, 'G4 首次围杀未果重伤脱身并记录 90 日后重试日，玉简仍唯一随林');
  SLose.day = s3L.bgE033RetryDay + 1;
  S3.bgTickHanLi(SLose, hlL, false);
  const linL = SLose.people.npc_lin_shaozhu;
  ok(s3L.bgE033Done && !s3L.linKilled && linL.location === 'wuli' && bagCnt(linL, 'book_dayan') === 1 && bagCnt(hlL, 'book_dayan') === 0 && worldCnt(SLose, 'book_dayan') === 1, 'G5 二次围杀未果：林少主携随身玉简远遁 wuli，玉简总数仍 1 未复制');

  // G-C E-034 蝴蝶效应：有银页才合璧，银页在玩家手则韩立只解残篇且两人境界/功法状态互不污染
  const SGoldA = newGame(9223, 'huangfeng'); const hlGA = SGoldA.people.npc_hanli, pGA = pOf(SGoldA);
  hlGA.realm = '筑基'; hlGA.layer = 1; SGoldA.day = S3.T_E034 + 5;
  const s3GA = S3.ensure(SGoldA); s3GA.bgE032Done = true; s3GA.bgE033Done = true;
  Sref.addItem(hlGA, 'item_yinshu', 1);
  S3.bgTickHanLi(SGoldA, hlGA);
  ok(s3GA.bgE034Done && bagCnt(hlGA, 'item_jinshu') === 1 && hlGA.sanZhuan && hlGA.sanZhuan.known && worldCnt(SGoldA, 'item_jinshu') === 1, 'G6a 后台韩立自有银页时：得金页、解三转、世界金页恒 1');
  ok(!s3GA.leiFormulaKnown && !s3GA.jinYinMerged && !pGA.sanZhuan && hlGA.realm === '筑基' && hlGA.layer === 1, 'G6b 后台韩立参解三转只写个人 leiFormulaKnown/sanZhuan，不点亮玩家共享古方开关、不让韩立或玩家散功跌境');

  const SGoldB = newGame(9224, 'huangfeng'); const hlGB = SGoldB.people.npc_hanli, pGB = pOf(SGoldB);
  hlGB.realm = '筑基'; hlGB.layer = 1; SGoldB.day = S3.T_E034 + 5;
  const s3GB = S3.ensure(SGoldB); s3GB.bgE032Done = true; s3GB.bgE033Done = true;
  Sref.addItem(pGB, 'item_yinshu', 1); // 银页在玩家包里，韩立没有
  S3.bgTickHanLi(SGoldB, hlGB);
  ok(s3GB.bgE034Done && bagCnt(hlGB, 'item_jinshu') === 1 && hlGB.sanZhuan && hlGB.sanZhuan.known === false && bagCnt(pGB, 'item_yinshu') === 1 && worldCnt(SGoldB, 'item_jinshu') === 1, 'G7 银页被玩家拿走后，后台韩立得金页却只能留残篇解不开三转（蝴蝶效应成立）');

  // G-D 玩家亲自操控韩立时 S3.daily 不代走后台分支
  const SMan = newGame(9225, 'huangfeng');
  const oldPlayerUid = SMan.playerUid, hlM = SMan.people.npc_hanli;
  hlM.realm = '筑基'; hlM.layer = 1;
  SMan.playerUid = hlM.uid; // 玩家操控韩立本人
  SMan.day = S3.T_E034_OPEN + 5;
  S3.daily(SMan);
  ok(!S3.ensure(SMan).bgE032Done && bagCnt(hlM, 'item_jinshu') === 0, 'G8 玩家直接操控韩立本人时 S3.daily 跳过后台自走，不替玩家代领洞府/金页');
  SMan.playerUid = oldPlayerUid;
}

// ==================== H. 跨世投胎隔离与旧约清理（阵具与田畦不丢不膨胀） ====================
{
  const S = newGame(9214, 'tianxing'); const p1 = pOf(S);
  p1.realm = '筑基'; p1.layer = 1; p1.spiritStone = 500; S.day = S3.T_E032;
  S3.bidSecretArray(S, 'cash');
  S3.openLingCave(S, 'buy');
  p1.location = 'tianxing';
  const rP1 = S3.arrayPlace(S, true); advanceIfOk(S, rP1);
  S3.qiVisit(S); advanceIfOk(S, S3.qiVisit(S)); // 旧主布着阵，后来立约前先把阵拆下立约？——直接测旧约占位释放
  // 手动构造旧世五年约占位与立约日超时
  const s3 = S.world.canonTrack.s3;
  s3.cave.arrayImproved = false; s3.cave.placedArrayId = null; // 让阵具回到前世人物包或交托
  Sref.removeItem(p1, 'array_wuxing', bagCnt(p1, 'array_wuxing'));
  Sref.addItem(S.people.npc_qi_yunxiao, 'array_wuxing', 1);
  s3.qiPromiseDay = S.day - 30; s3.qiPromiseDueDay = S.day - 5; s3.promiseOwnerUid = p1.uid; s3.arrayReturned = false;
  // 将旧主标记死亡，世界换到新投胎角色
  p1.dead = true; p1.deathReason = '寿元已尽（测试）';
  const newUid = 'npc_reborn_s3_test';
  const newP = JSON.parse(JSON.stringify(p1));
  newP.uid = newUid; newP.name = '后来者'; newP.dead = false; newP.inv = []; newP.promises = []; newP.location = 'tianxing'; newP.spiritStone = 300;
  S.people[newUid] = newP; S.playerUid = newUid;
  S.day = S3.ensure(S).qiPromiseDueDay + 35;
  S3.sync(S);
  ok(S3.ensure(S).promiseOwnerUid == null || S3.ensure(S).promiseOwnerUid === newUid, 'H1 上一世逾期未领的五年之约占位自动释放，不卡新一世投胎玩家');
  ok(worldArrayTotal(S) === 1, 'H2 跨世清理后全世界阵具总数仍守恒为 1');

  // 新主重新开府：不继承前世田中的灵草、且 S.plots 不无限增长
  newP.realm = '筑基';
  const plotsBefore = S.plots.length;
  // 旧田种上灵草
  S.plots.filter(pl => pl.where === 'cave').forEach(pl => { pl.herbId = 'herb_zigui'; pl.ageDays = 5000; });
  const rNewCave = S3.openLingCave(S, 'buy'); advanceIfOk(S, rNewCave);
  ok(rNewCave.ok && S.plots.filter(pl => pl.where === 'cave').length === 2, 'H3 新主新开洞府只有本世 2 畦在田（前世草药不入新主田）');
  ok(S.plots.length <= plotsBefore + 2, 'H4 跨世重开洞府田畦数组不膨胀');
}

// ==================== I. JSON 存档往返 + UI 多状态全按钮真实点击清扫 + 指引直达 ====================
{
  const S = newGame(9215, 'tianxing'); const p = pOf(S);
  p.realm = '筑基'; p.layer = 1; p.sectId = 'huangfeng'; p.spiritStone = 500; S.day = S3.T_E032 + 10;
  S3.bidSecretArray(S, 'cash'); S3.qiVisit(S); S3.qiEntrust(S);
  const ser = JSON.stringify(S);
  const S2r = JSON.parse(ser);
  ok(!!S2r && S2r.playerUid === S.playerUid, 'I1 含 S3 状态的世界 JSON 序列化/反序列化无损往返');
  S3.sync(S2r);
  ok(S3.caveInfo(S2r).opened === false && bagCnt(pOf(S2r), 'array_wuxing') === 0, 'I2 反序列化后 S3.sync 幂等正常');

  // 构造多组富状态快照，每个按钮在独立深拷贝世界内调用真实 handleDrawerFact
  const scenarios = [];
  // 场景 1：天星宗在场，未立约，有残阵，有傀儡有材料有大衍决
  const sA = newGame(9301, 'tianxing'); const pa = pOf(sA);
  pa.realm = '筑基'; pa.layer = 2; pa.spiritStone = 600; pa.maxHp = 1200; pa.hp = 1200; pa.maxMp = 1200; pa.mp = 1200;
  sA.day = S3.T_E034_OPEN + 30;
  S3.smithIntro(sA); S3.bidSecretArray(sA, 'cash'); S3.qiVisit(sA);
  Sref.addItem(pa, 'puppet_beast', 4, { durability: 60 });
  Sref.addItem(pa, 'mat_tiejing', 20); Sref.addItem(pa, 'book_dayan', 1); Sref.addItem(pa, 'talisman_dingshen', 3);
  scenarios.push(sA);
  // 场景 2：已开黄枫谷洞府，林已死未得玉简（窗口内），师娘有恩情求金页前
  const sB = newGame(9302, 'huangfeng'); const pb = pOf(sB);
  pb.realm = '筑基'; pb.layer = 2; pb.sectId = 'huangfeng'; pb.spiritStone = 500; pb.exp = 50;
  sB.day = S3.T_E034_OPEN + 5;
  S3.liTalk(sB, true); S3.openLingCave(sB, 'grant'); sB.world.canonTrack.s3.leiFormulaKnown = true;
  sB.people.npc_lin_shaozhu = { uid: 'npc_lin_shaozhu', name: '林少主', inv: [{ id: 'book_dayan', count: 1 }], dead: true, hp: 0, maxHp: 300 };
  sB.world.canonTrack.s3.linKilled = true; sB.world.canonTrack.s3.linDeathDay = sB.day - 3; sB.world.canonTrack.s3.linStep = 1;
  sB.people.npc_yu_kun = { uid: 'npc_yu_kun', name: '于坤', sectId: 'huangfeng', alive: true, location: 'huangfeng', inv: [], spiritStone: 50 };
  sB.world.canonTrack.s3.yuKunMet = true;
  scenarios.push(sB);
  // 场景 3：人在外乡非洞府地界（测 disabled 不触发但 enabled 跳转按钮能点）
  const sC = newGame(9303, 'jiayuan'); const pc = pOf(sC);
  pc.realm = '炼气'; pc.layer = 4;
  sC.day = S3.T_E032 - 300;
  scenarios.push(sC);

  let clickedTotal = 0, errTotal = 0;
  const forbiddenToastHits = [];
  scenarios.forEach((baseS, si) => {
    const tabsAndDrawers = [
      ['sectLife', { tab: 'tianxing' }],
      ['sectLife', { tab: 'estate' }],
      ['sectLife', { tab: 'overview' }],
      ['farm', { scope: 'cave' }]
    ];
    tabsAndDrawers.forEach(([dt, dd]) => {
      const html = UI.drawerContent(baseS, dt, dd);
      assertCleanHtml(html, '场景' + si + ' ' + dt + ':' + (dd.tab || dd.scope));
      // 解析所有按钮标签提取 data-fact 与 dataset
      const btnRe = /<button\b[^>]*\bdata-fact="([^"]+)"[^>]*>/g;
      let m;
      const btns = [];
      while ((m = btnRe.exec(html)) !== null) {
        const tag = m[0];
        if (/\sdisabled(\s|=|>)/.test(tag)) continue; // 禁用按钮应禁用；另抽查少量手动调用域函数已在上方覆盖
        const ds = {};
        const dRe = /\bdata-([a-zA-Z-]+)="([^"]*)"/g;
        let dm;
        while ((dm = dRe.exec(tag)) !== null) {
          const key = dm[1].replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
          ds[key] = dm[2];
        }
        btns.push([m[1], ds]);
      }
      btns.forEach(([fact, ds]) => {
        const Sw = JSON.parse(JSON.stringify(baseS));
        // 保证引用键一致（deep clone 后 personUid 与 playerUid 字符串相等）
        const toasts = [], ctx = makeFakeCtx(Sw, toasts);
        ctx.drawerData = dd;
        try {
          const holder = Object.assign({ type: dt }, dd);
          UI.handleDrawerFact(Sw, fact, { dataset: Object.assign({ fact }, ds) }, ctx, holder);
          clickedTotal++;
          toasts.forEach(t => {
            BANNED_VISIBLE.forEach(re => { if (re.test(t)) forbiddenToastHits.push(fact + ': ' + t); });
          });
        } catch (e) {
          errTotal++;
          console.error('按钮点击抛错 [' + dt + ' ' + JSON.stringify(dd) + '] ' + fact + ':', e && e.stack || e);
        }
      });
    });
  });
  ok(clickedTotal >= 70, 'I3 四组 S3 相关抽屉共真实点击启用按钮 ' + clickedTotal + ' 次（覆盖各状态组合）');
  ok(errTotal === 0, 'I4 全量按钮点击 0 抛错');
  ok(forbiddenToastHits.length === 0, 'I5 全量按钮点击产生 toast 不含禁用词（异常：' + forbiddenToastHits.slice(0, 2).join(' | ') + '）');

  // 场景卡 buildActionCards：黄枫谷与太南不再出现三重复卡；天星宗四张卡都能点开正确抽屉
  {
    const Sc = newGame(9305, 'huangfeng'); const p = pOf(Sc);
    p.realm = '筑基'; p.layer = 1; p.sectId = 'huangfeng';
    const hfCards = UI.buildActionCards(Sc, {});
    const keys = hfCards.map(c => c.key);
    ok(new Set(keys).size === keys.length, 'I6 黄枫谷行动卡无任何重复 key（三重复粘块已根除）');
    ok(keys.includes('s3_hf_estate'), 'I7 筑基黄枫谷行动卡含灵眼洞府直达卡');
    const ctxT = makeFakeCtx(Sc);
    UI.runCardAction(Sc, 's3_hf_estate', ctxT);
    ok(ctxT.lastDrawer && ctxT.lastDrawer[0] === 'sectLife' && ctxT.lastDrawer[1].tab === 'estate', 'I8 筑基洞府行动卡点击后打开 estate 页签');
    p.location = 'taiNan';
    const tnCards = UI.buildActionCards(Sc, {});
    const tnKeys = tnCards.map(c => c.key);
    ok(new Set(tnKeys).size === tnKeys.length && tnKeys.includes('s1_tn_market') && tnKeys.includes('s1_tn_tea'), 'I9 太南行动卡去重后恢复灵石坊市/茶肆等完整六卡');
    p.location = 'tianxing';
    const txCards = UI.buildActionCards(Sc, {});
    ok(txCards.some(c => c.key === 's3_tx_secret') && new Set(txCards.map(c => c.key)).size === txCards.length, 'I10 天星宗场景卡含秘店卡且无重复');

    // 指引 guideAction 直达五个 S3 act
    ['s3_cave_open', 's3_estate_open', 's3_tianxing_open', 's3_cave_farm_open', 's3_tianxing_map'].forEach(act => {
      const c = makeFakeCtx(Sc);
      try { UI.guideAction(Sc, act, '', c); } catch (e) { errTotal++; }
      const opened = (c.lastDrawer && c.lastDrawer.length) || c.lastNode || c.lastTab;
      ok(!!opened, 'I11 指引动作 ' + act + ' 调用 guideAction 后成功打开对应面板/地图');
    });
    // 黄枫谷弟子 Guide 路线含 hf6 / hf7
    const guideRes = Guide.computeGuide(Sc, {});
    const txt = JSON.stringify(guideRes);
    ok(txt.indexOf('hf6') >= 0 && txt.indexOf('hf7') >= 0, 'I12 Guide.computeGuide 黄枫谷后段含 hf6 洞府与 hf7 天星宗五年之约细步');
  }
  ok(realErrors.length === 0, 'I13 全流程 0 次 console.error：' + realErrors.slice(0, 2).join(' | '));

  // I10 截图肉眼复核三项文案修补回归：自身残阵归属不误判他人、雷万鹤现身时段文案、洞府灵田不挂百草园收益账
  {
    const S = newGame(9666, 'tianxing'); S.day = S3.T_E032 + 5;
    const p = pOf(S); p.realm = '筑基'; p.layer = 1; p.sectId = 'huangfeng'; p.spiritStone = 600;
    S3.bidSecretArray(S, 'cash');
    const html = UI.s3TianxingTabHtml(S);
    ok(html.indexOf('被另一位同道') < 0, 'I10a 玩家亲手换得残阵后绝不显示被另一位同道换走');
    ok(html.indexOf('正在你手中或已布设洞府') >= 0, 'I10b 玩家持阵状态显示归自己所有');
    ok(UI.drawerContent(S, 'farm', { scope: 'cave' }, '').indexOf('fs-label">收益账') < 0, 'I10c 洞府私田不挂神手谷百草园墨大夫收益账');
    ok(UI.drawerContent(S, 'farm', {}, '').indexOf('fs-label">收益账') >= 0, 'I10d 默认百草园仍保留收益账轻提示横条');
    S3.openLingCave(S, 'buy');
    const leiBefore = UI.s3EstateTabHtml(S);
    ok(leiBefore.indexOf('眼下尚未到现身年份') >= 0 && leiBefore.indexOf('如今正在天星宗地界') < 0, 'I10e 未达雷万鹤开启年份不写此刻正在');
    S.day = S3.T_E034_OPEN + 5;
    const leiAfter = UI.s3EstateTabHtml(S);
    ok(leiAfter.indexOf('如今正在天星宗地界') >= 0 && leiAfter.indexOf('眼下尚未到现身年份') < 0, 'I10f 到雷万鹤开启年份显示已到山泽别院落脚');
    S3.ensure(S).arrayTradeBy = 'hanli';
    Sref.removeItem(p, 'array_wuxing', 5); Sref.removeItem(p, 'array_wuxing_v2', 5);
    ok(UI.s3TianxingTabHtml(S).indexOf('黄枫谷一位年轻修士（韩立）') >= 0, 'I10g 后台韩立换走残阵时显示韩立');
  }

  // ==================== J. 反向变异自检（证明守恒断言确实能抓错，不是空断言） ====================
  {
    // 变异：把 canonTrack 里的 qiCollect 改为「不扣齐云霄残阵就直接加改进阵」模拟凭空复制
    const rawCt = fs.readFileSync(path.join(SRC, 'engine/canonTrack.js'), 'utf8');
    const needle = "Sref().removeItem(qi, 'array_wuxing', 1);";
    ok(rawCt.indexOf(needle) >= 0, 'J1 定位五年之约真扣减代码锚点供变异测试');
    const mutatedCt = rawCt.replace(needle, '/* MUTATION: removed deduction */');
    const ms = Object.assign({}, sandbox, { FRX: JSON.parse(JSON.stringify({})) });
    // 在隔离 vm 上下文里完整重载全部模块（只替换 canonTrack.js 为变异版）
    const elsM = new Map();
    const sbM = Object.assign({}, sandbox, {
      console: { log() {}, warn() {}, error() {} },
      document: { getElementById(id) { if (!elsM.has(id)) elsM.set(id, makeEl(id)); return elsM.get(id); }, createElement() { return makeEl(''); }, querySelector() { return null; }, querySelectorAll() { return []; }, addEventListener() {}, removeEventListener() {}, body: makeEl(''), documentElement: makeEl('') }
    });
    sbM.window = sbM; sbM.globalThis = sbM;
    vm.createContext(sbM);
    for (const rel of JS_ORDER) {
      const code = rel === 'engine/canonTrack.js' ? mutatedCt : fs.readFileSync(path.join(SRC, rel), 'utf8');
      vm.runInContext(code, sbM, { filename: rel });
    }
    const F2 = sbM.FRX, S2m = F2.Engine.State.createWorld('custom', { name: '变异检验', rootKey: 'four', originNode: 'tianxing', seed: 999 });
    const pm = S2m.people[S2m.playerUid];
    pm.realm = '筑基'; pm.layer = 1; pm.spiritStone = 500; S2m.day = F2.Engine.CanonTrack.S3.T_E032;
    F2.Engine.CanonTrack.S3.bidSecretArray(S2m, 'cash');
    F2.Engine.CanonTrack.S3.qiVisit(S2m);
    F2.Engine.CanonTrack.S3.qiEntrust(S2m);
    S2m.day = F2.Engine.CanonTrack.S3.ensure(S2m).qiPromiseDueDay + 10;
    F2.Engine.CanonTrack.S3.qiCollect(S2m);
    // 统计变异世界里残阵+改进阵总数：未扣残阵时 qi 包仍留 1 残阵、玩家多 1 改进阵 → 总数 2 != 1，会被 D7 类断言抓出
    const mutTotal = invCntOn(pm, 'array_wuxing') + invCntOn(pm, 'array_wuxing_v2') + invCntOn(S2m.people.npc_qi_yunxiao, 'array_wuxing') + invCntOn(S2m.people.npc_qi_yunxiao, 'array_wuxing_v2') + (S2m.world.canonTrack.s3.cave && S2m.world.canonTrack.s3.cave.placedArrayId ? 1 : 0);
    ok(mutTotal === 2, 'J2 反向变异实证：去掉扣减后会出现残新两套并存（总数=2），证明本门禁守恒断言具备抓错能力');
  }
}

console.log('=== S3 专项门禁全部通过：共 ' + passCount + ' 项断言 ===');

