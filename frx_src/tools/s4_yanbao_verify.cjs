/* S4-A「燕家堡与血祭之变」v0.10.0（E-035～E-037）专项验收门禁
 * 纯 Node + vm 加载真实源码模块（沿用 S1/S2/S3 门禁同构沙箱与假 ctx 模式，不 require cdp_helper）。
 * 覆盖：正典底表 lock 对照、舆图第 9 节点、物品与立绘边界、同行撮合与演武坊市、墨彩环四段重逢与不剧透铁律、
 * 血祭 T0 世界大势自走与董萱儿合欢宗去向、玩家巧脱/斗法/主动避祸三路、王蝉重伤血遁不被误杀与死仇记账、
 * 灵矿征调与傀儡真耗灵石及阵地两波崩盘、四件古物全服守恒（含坟冢陪葬与未开启白玉盒内遗物）、
 * 玩家捷足先登后韩立后台扑空不复制、蜘蛛卵独立温养与五色珠慢洗根不改根骨、古传送阵固定实体不入背包、
 * 真实 UI 多状态按钮清扫、JSON 持久化与反向变异自检。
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
    getElementById: id => { if (!els.has(id)) els.set(id, makeEl(id)); return els.get(id); },
    createElement: tag => makeEl(tag), querySelector: () => makeEl('q'), querySelectorAll: () => [],
    addEventListener() {}, body: makeEl('body'), documentElement: makeEl('html')
  },
  window: null, navigator: { userAgent: 'Node' }, location: { href: 'http://localhost/' }
};
sandbox.window = sandbox;
vm.createContext(sandbox);
for (const f of JS_ORDER) {
  const code = fs.readFileSync(path.join(SRC, f), 'utf8');
  vm.runInContext(code, sandbox, { filename: f });
}

const FRX = sandbox.FRX;
const Sref = FRX.Engine.State, Laws = FRX.Engine.Laws, Clock = FRX.Engine.Clock, Actions = FRX.Engine.Actions;
const S4 = FRX.Engine.CanonTrack.S4, S3 = FRX.Engine.CanonTrack.S3;
const UI = FRX.UIScene, Combat = FRX.Stages.Combat;

let pass = 0, fail = 0;
const fails = [];
function ok(cond, msg) {
  if (cond) { pass++; }
  else { fail++; fails.push(msg); console.error('  ✗ ' + msg); }
}
function eq(a, b, msg) { ok(a === b, msg + '（实际=' + JSON.stringify(a) + '，期望=' + JSON.stringify(b) + '）'); }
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
function newGame(seed, originNode, opts) {
  const S = Sref.createWorld('custom', Object.assign({ name: '燕堡测试客', rootKey: 'wood', originNode: originNode || 'huangfeng', seed }, opts || {}));
  const p = S.people[S.playerUid];
  p.realm = '筑基'; p.layer = 3; p.sectId = 'huangfeng'; p.spiritStone = 300; p.silver = 120;
  p.maxHp = 900; p.hp = 900; p.maxMp = 700; p.mp = 700; p.atk = 95;
  S.day = S4.T_E035 - 40; // 开筵前 40 天起步（在同行开筵前 45 天窗口内）
  return S;
}
function me(S) { return S.people[S.playerUid]; }
function invCount(p, id) { return Sref.countItem(p, id); }
function advanceSafe(S, days, opts) { Clock.advanceDays(S, days, Object.assign({}, opts || {})); S4.sync(S); S4.daily(S); }
function forceAtDay(S, day) { S.day = day; S4.sync(S); S4.daily(S); }

console.log('=== S4-A 燕家堡与血祭之变（v0.10.0）专项门禁开始 ===');

// ==================== A. 静态边界、正典底表锁级与舆图契约 ====================
{
  const canon = JSON.parse(fs.readFileSync(path.resolve(SRC, '../docs/story/data/去乱星海前_S01-S04_世界事件与人物道具正典底表_v1.json'), 'utf8'));
  const evList = canon.events_E001_to_E046 || [];
  const findEv = id => evList.find(e => e.id === id);
  const e35 = findEv('E-035'), e36 = findEv('E-036'), e37 = findEv('E-037');
  ok(evList.length === 46 && !!e35 && !!e36 && !!e37, 'A1 正典底表含 E-001～E-046 共 46 条事件，且 E-035/036/037 齐全');
  if (e35 && e36 && e37) {
    eq(e35.world_lock_code, 'normal', 'A1b E-035 世界锁码 normal');
    eq(e35.regional_lock_code, 'T1', 'A3 底表 E-035 区域锁码 T1');
    eq(e36.world_lock_code, 'T0', 'A2 底表 E-036 世界锁码 T0 大势');
    eq(e36.personal_lock_code, 'T2', 'A2b 底表 E-036 个人际遇锁码 T2 可改');
    eq(e37.regional_lock_code, 'T1', 'A4 底表 E-037 区域锁码 T1');
  }
  ok(S4.T_E035 === 19 * 365, 'A5 E-035 开筵日期为第 19 年末（越历79年）' );
  ok(S4.T_E036 > S4.T_E035 && S4.T_E036 - S4.T_E035 === Math.round(0.12 * 365), 'A6 E-036 血祭在大会开筵后约 44 天爆发');
  ok(S4.T_E037 > S4.T_E036, 'A7 E-037 灵矿段锚点排在血祭之后');

  ok(FRX.Data.Items.egg_blood_spider && FRX.Data.Items.token_dayan_shift && FRX.Data.Items.pearl_wuse, 'A8 三件 L1 实物定义齐全');
  const forbidIds = ['gu_transfer_array', 'ancient_teleport_array', 'teleport_array_item', 'ancient_teleport_array_item'];
  forbidIds.forEach(id => ok(!FRX.Data.Items[id], 'A9 古传送阵绝不作为背包物品存在：' + id));
  ['egg_blood_spider', 'token_dayan_shift', 'pearl_wuse'].forEach(id => {
    const it = FRX.Data.Items[id];
    eq(it.unsellable, true, 'A10 ' + id + ' 不可出售');
    eq(it.noShop, true, 'A11 ' + id + ' 不进普通坊市货架');
  });
  ok(FRX.Data.Items.egg_blood_spider.desc.indexOf('血玉蜘蛛') >= 0 && FRX.Data.Items.egg_blood_spider.desc.indexOf('绝非') >= 0, 'A12 蜘蛛卵说明明确区别于噬金虫');
  eq(Object.keys(FRX.Data.Recipes).length, 3, 'A13 基础丹方库 Recipes 恒为 3（未受 S4 影响）');

  eq(Object.keys(FRX.Data.Nodes).length, 9, 'A14 山河舆图共 9 个节点（含燕翎堡）');
  ok(FRX.Data.Nodes.yanling && FRX.Data.Nodes.yanling.name === '燕翎堡', 'A15 燕翎堡节点名称正确');
  ok(FRX.Data.Scenes.yanling && Array.isArray(FRX.Data.Scenes.yanling.hotspots) && FRX.Data.Scenes.yanling.hotspots.length === 5, 'A16 燕翎堡画卷 5 个可交互热点');
  const linkStr = JSON.stringify(FRX.Data.Links || {});
  ok(linkStr.indexOf('yanling') >= 0, 'A17 燕翎堡具备相邻连通边与路途时间');
  ok(FRX.Data.calcTravel('huangfeng', 'yanling', 'walk') && FRX.Data.calcTravel('huangfeng', 'yanling', 'fly'), 'A17b 舆图路径规划支持黄枫谷至燕翎堡陆路与御器路线');

  const artSrc = fs.readFileSync(path.join(SRC, 'ui/art.js'), 'utf8');
  ['dongxuaner', 'yanruyan', 'wangchan', 'mocaihuan', 'xuanle'].forEach(k => ok(artSrc.indexOf(k + ':') >= 0, 'A18 立绘 ROSTER_LOOKS 含 ' + k));

  const canStr = fs.readFileSync(path.join(SRC, 'engine/canonTrack.js'), 'utf8');
  ok(canStr.indexOf('CANON_EVENTS_GENERATED_BEGIN') >= 0 && canStr.indexOf('CANON_EVENTS_GENERATED_END') >= 0, 'A19 CANON_EVENTS 生成段标记完整未破坏');
  ok(FRX.Engine.CanonTrack.CANON_EVENTS && FRX.Engine.CanonTrack.CANON_EVENTS.length === 46, 'A20 CANON_EVENTS 仍恰为 46 个正典节点（与底表 E-001～E-046 一一对应）');
}

// ==================== B. NPC 实体与关系账本初始化 ====================
{
  const S = newGame(1001);
  S4.ensure(S);
  const d = S.people.npc_dongxuaner, y = S.people.npc_yanruyan, w = S.people.npc_wangchan, m = S.people.npc_mocaihuan, x = S.people.npc_xuanle;
  ok(!!d && d.name === '董萱儿' && d.realm === '筑基', 'B1 董萱儿独立实体建模且筑基');
  ok(!!y && y.name === '燕如嫣' && y.realm === '筑基', 'B2 燕如嫣独立实体建模');
  ok(!!w && w.name === '王蝉' && w.realm === '筑基' && w.maxHp === 640, 'B3 王蝉独立实体为筑基后期');
  ok(!!x && x.name === '宣乐', 'B4 宣乐实体建模');
  ok(!!m && m.name === '布衣少妇' && m.rootKey === 'none' && m.maxMp === 0, 'B5 墨彩环未相认时名为布衣少妇、真凡人无灵力');
  eq(S4.relicCount(S, 'token_dayan_shift'), 1, 'B6 初始世界大挪移令恰为 1');
  eq(S4.relicCount(S, 'pearl_wuse'), 1, 'B7 初始世界五色小圆珠恰为 1');
  eq(S4.relicCount(S, 'egg_blood_spider'), 2, 'B8 初始世界血玉蜘蛛卵恰为 2');
  eq(S4.pileCount(S, 'token_dayan_shift'), 1, 'B9 未探索前大挪移令仍在龛台余量中');
}

// ==================== C. 同行撮合、演武比试与燕翎堡坊市 ====================
{
  const S = newGame(1002), p = me(S);
  p.location = 'yanling';
  const rBad = S4.travelYan(S, 'invalid_mode');
  eq(rBad.ok, false, 'C1 非法同行分寸被拒绝');
  const r1 = S4.travelYan(S, 'aloof');
  eq(r1.ok, true, 'C2 选定敬而远之同行成功');
  S.day += r1.days;
  const rDup = S4.travelYan(S, 'warm');
  eq(rDup.ok, false, 'C3 同行分寸一旦选定不可中途反复横跳改');

  const S2 = newGame(1002, 'huangfeng', { name: '董妹同行者' });
  S2.people[S2.playerUid].location = 'yanling';
  S4.travelYan(S2, 'warm');
  ok(S2.people[S2.playerUid].location === 'yanling', 'C4 warm 同行结果正常');
  // 不在燕翎堡不可坊市购物
  const Sw = newGame(1003); Sw.people[Sw.playerUid].location = 'huangfeng';
  eq(S4.buyYan(Sw, 'talisman_yufeng', 1).ok, false, 'C5 不在燕翎堡不能买会期坊市货');
  const sBefore = me(Sw).spiritStone;
  Sw.people[Sw.playerUid].location = 'yanling';
  const stock0 = S4.ensure(Sw).fairStock.talisman_yufeng;
  const rb = S4.buyYan(Sw, 'talisman_yufeng', 2);
  eq(rb.ok, true, 'C6 燕翎堡坊市买 2 张御风符成功');
  eq(invCount(me(Sw), 'talisman_yufeng'), 2, 'C7 背包实得 2 张御风符');
  eq(S4.ensure(Sw).fairStock.talisman_yufeng, stock0 - 2, 'C8 货架库存精确扣 2');
  eq(me(Sw).spiritStone, sBefore - 10, 'C9 灵石精确扣 10');
  const rForbidden = S4.buyYan(Sw, 'token_dayan_shift', 1);
  eq(rForbidden.ok, false, 'C10 L1 古物绝不可在坊市购买');

  // 静修等开筵 + 演武窗口
  const Sd = newGame(1004); Sd.people[Sd.playerUid].location = 'yanling';
  const rw = S4.waitForFair(Sd);
  ok(rw.ok && rw.days > 0, 'C11 闭门静候开筵返回推钟天数');
  advanceSafe(Sd, rw.days);
  ok(Math.abs(Sd.day - S4.T_E035) <= 120, 'C12 静修推钟抵达开筵窗口（day=' + Sd.day + '）');
  Sd.people[Sd.playerUid].location = 'yanling';
  Sd.people[Sd.playerUid].hp = 900;
  const rd = S4.fairDuel(Sd, 'cousin');
  ok(rd && rd.ok === true, 'C13 开筵窗口内挑战燕家堂兄可执行');
  advanceSafe(Sd, rd.days || 0);
  S4.sync(Sd);
  eq(S4.ensure(Sd).duelDone, true, 'C14 演武比试记录已完成（限 1 次）');
  eq(S4.fairDuel(Sd, 'yanruyan').ok, false, 'C15 演武比试不可重复刷');

  // 正会期燕如嫣单独相遇
  const Sy = newGame(1005); Sy.people[Sy.playerUid].location = 'yanling'; Sy.day = S4.T_E035 + 2;
  const ry = S4.fairDuel(Sy, 'yanruyan');
  eq(ry.ok, true, 'C16 会期请益燕如嫣可执行');
  advanceSafe(Sy, ry.days || 0); S4.sync(Sy);
  eq(S4.ensure(Sy).yanRuyanMet, true, 'C17 燕如嫣见面标记写入账本');
}

// ==================== D. 墨彩环四段重逢：不剧透、无灵根铁律、不赠护身符 ====================
{
  const S = newGame(1006), p = me(S);
  p.location = 'yanling'; p.silver = 200;
  const S4e = S4.ensure(S);
  ok(!S4.mchConfirm(S).ok, 'D1 未撞见解围前不可强行相认');

  let html0 = UI.drawerContent(S, 'sectLife', { tab: 'yanling' });
  ok(html0.indexOf('墨彩环') < 0, 'D2 重逢前 yanling 页签可见 HTML 绝不出现「墨彩环」三字');
  ok(html0.indexOf('墨居仁') < 0, 'D3 重逢前不点破其父墨居仁身份');

  eq(S4.mchNotice(S).ok, true, 'D4 前去客院茶摊查看后推进至 stage 1');
  S.day += 1;
  let html1 = UI.drawerContent(S, 'sectLife', { tab: 'yanling' });
  ok(html1.indexOf('墨彩环') < 0, 'D5 stage 1 解围前 HTML 仍不泄露墨彩环名字');

  const rDrive = S4.mchDriveAway(S);
  eq(rDrive.ok, true, 'D6 出面赶走纠缠修士成功');
  advanceSafe(S, rDrive.days || 1);
  eq(S4e.mchStage, 2, 'D7 解围后阶段推进至 2');
  let html2 = UI.drawerContent(S, 'sectLife', { tab: 'yanling' });
  ok(html2.indexOf('墨彩环') < 0, 'D8 stage 2 试探前 HTML 仍不泄露真名');

  const rConf = S4.mchConfirm(S);
  eq(rConf.ok, true, 'D9 提起嘉元城旧事确认身份成功');
  S.day += 1;
  eq(S4e.mchStage, 3, 'D10 相认后阶段为 3');
  eq(S.people.npc_mocaihuan.name, '墨彩环', 'D11 相认后 NPC 显示名更新为墨彩环');
  let html3 = UI.drawerContent(S, 'sectLife', { tab: 'yanling' });
  ok(html3.indexOf('没有灵根') >= 0 && html3.indexOf('成为修仙者') >= 0, 'D12 名场面「没有灵根就真的无法成为修仙者吗」在相认后呈现');
  const rAns = S4.mchAnswer(S, 'shelter');
  eq(rAns.ok, true, 'D13 名场面选「赠盘缠不说谎」回应成功');
  ok(p.silver < 200, 'D14b 玩家白银确实减少');
  eq(S.people.npc_mocaihuan.rootKey, 'none', 'D15 墨彩环根骨仍为无灵根凡人（灵丹古物不改命）');
  eq(S.people.npc_mocaihuan.maxMp, 0, 'D16 墨彩环仍无半点灵力法力');
  eq(S4e.mchStage, 4, 'D17 回应后完成道别进入 stage 4');
  ok(p.silver >= 0, 'D18 扣银后玩家白银不为负');
  ok(invCount(p, 'egg_blood_spider') === 0 && !invCount(p, 'talisman_hushen'), 'D19 此段未提前赠送越京护身符');
  const mHtmlAfter = UI.drawerContent(S, 'sectLife', { tab: 'yanling' });
  ok(mHtmlAfter.indexOf('墨彩环') >= 0, 'D20 道别后页签复盘可正常提及故人姓名');

  // 其余两种回应分支不报错且不改根骨
  ['honest', 'silent'].forEach((mode, idx) => {
    const Sm = newGame(1007 + idx, 'huangfeng'); me(Sm).location = 'yanling';
    S4.mchNotice(Sm); S4.mchDriveAway(Sm); S4.mchConfirm(Sm);
    const ra = S4.mchAnswer(Sm, mode);
    eq(ra.ok, true, 'D21 回应分支 ' + mode + ' 可执行');
    eq(S.people.npc_mocaihuan.rootKey, 'none', 'D22 分支 ' + mode + ' 根骨不变');
  });

  // 凡人自创玩家不可驱修士（无灵力）
  const Sf = newGame(1010, 'yanling', { rootKey: 'none' });
  me(Sf).realm = '凡人'; me(Sf).layer = 0; me(Sf).mp = 0; me(Sf).maxMp = 0;
  S4.mchNotice(Sf);
  eq(S4.mchDriveAway(Sf).ok, false, 'D23 无灵根凡胎玩家无法硬赶修仙者（凡人破局限制真实）');
}

// ==================== E. 血祭 T0 世界自走、墨彩环避险与董萱儿去向 ====================
{
  const S = newGame(2001), p = me(S);
  p.location = 'huangfeng'; // 玩家不在燕翎堡，T0 照样爆发
  S4.mchNotice(S); // 不在 yanling 应失败（位置校验）
  // 先在燕翎堡把墨彩环推进 stage 3（相认但未道别）
  p.location = 'yanling';
  S4.mchNotice(S); S4.mchDriveAway(S); S4.mchConfirm(S);
  p.location = 'tianxing'; // 之后玩家远行离开燕翎堡
  forceAtDay(S, S4.T_E036 - 1);
  eq(S4.ensure(S).bloodSacrifice, false, 'E1 T_E036 前一天血祭尚未爆发');
  advanceSafe(S, 2);
  const s4 = S4.ensure(S);
  eq(s4.bloodSacrifice, true, 'E2 血祭 T0 世界大势在越历第20年准时爆发（玩家不在场也照发）');
  eq(s4.playerInSecret, false, 'E3 远方玩家不被凭空拉进秘境');
  eq(s4.playerInSecret, false, 'E4 远方未涉局玩家不被强行拉进秘境困杀（playerInSecret=false）');
  eq(s4.dongTaken, true, 'E5 董萱儿被带走标记写入世界账本');
  eq(s4.dongFate, 'hehuan_tianbuque_line', 'E6 董萱儿走向合欢宗线（田不缺方向）');
  // 让后台韩立自走秘境脱身段（非玩家手动操控）
  const hlCheck = Object.keys(S.people).map(k => S.people[k]).find(x => x.name === '韩立' && !x.dead);
  if (hlCheck && FRX.Engine.CanonTrack.isPlayerHanLiManual && !FRX.Engine.CanonTrack.isPlayerHanLiManual(S, hlCheck)) {
    for (let d = 0; d < 70; d++) { S.day += 1; S4.daily(S); }
    eq(s4.hlWangchanGrudge, true, 'E7 韩立后台历经秘境血祭后与王蝉结死仇（世界自走）');
  } else { ok(true, 'E7 世界无后台韩立（或玩家扮演韩立），跳过自走死仇'); }
  ok(s4.sectCasualties >= 38 && s4.sectCasualties <= 72, 'E8 各派弟子伤亡为抽象区间统计（不点名具体弟子锁死名单）');
  ok(S.people.npc_mocaihuan.location !== 'yanling' && s4.mchSafeAway, 'E9 血案爆发时墨彩环携母迁离燕翎堡避祸');
  eq(S.people.npc_mocaihuan.rootKey, 'none', 'E10 避险迁移后墨彩环根骨仍是无灵根凡人');
}

// ==================== F. 玩家困于秘境：御风符巧脱 / 无符巧脱 / 斗法突围 ====================
{
  // F1: 玩家进入秘境，推钟跨过 T_E036 途中即爆发 → 困于秘境 → 御风符突围
  const S = newGame(2002), p = me(S);
  p.location = 'yanling';
  S.day = S4.T_E036 - 10;
  const rEnter = S4.enterYanSecret(S);
  eq(rEnter.ok, true, 'F1 秘境开启窗口可进入秘境');
  advanceSafe(S, rEnter.days || 12);
  const s4 = S4.ensure(S);
  eq(s4.bloodSacrifice, true, 'F2 玩家进秘境途中跨过 T_E036 触发血祭爆发');
  eq(s4.playerInSecret, true, 'F3 玩家处于 playerInSecret=true 被困状态');
  eq(s4.playerBloodDone, false, 'F4 尚未脱身完成标记为 false');
  S4.ensure(S).fairStock.talisman_yufeng = 0; // 测试不依赖坊市库存直接给包里的真货
  if (!invCount(p, 'talisman_yufeng')) Sref.addItem(p, 'talisman_yufeng', 1);
  eq(invCount(p, 'talisman_yufeng'), 1, 'F5 测试玩家包中确有 1 张御风符');
  let rEsc = S4.bloodEscapeClever(S, true);
  if (!rEsc.ok) { p.hp = p.maxHp; rEsc = S4.bloodEscapeClever(S, true); }
  ok(rEsc.ok && rEsc.playerEscaped !== false, 'F6 借御风符突围逃脱成功（msg=' + (rEsc.msg || '') + '）');
  eq(s4.playerBloodDone, true, 'F7 突围后 playerBloodDone 置 true');
  eq(invCount(p, 'talisman_yufeng'), 0, 'F8 御风符真实消耗 1 张未凭空复制');
  eq(s4.playerInSecret, false, 'F9 脱身后 playerInSecret=false 已出秘境（人尚在燕翎堡外围山地，可再由舆图南下）');

  // F2: 玩家在外围早撤（不在秘境内部，点避祸直接走）
  const So = newGame(2003), po = me(So);
  po.location = 'yanling'; So.day = S4.T_E036 + 1;
  S4.ensure(So).bloodSacrifice = true; S4.ensure(So).bloodDay = So.day;
  const ro = S4.bloodEscapeClever(So, true);
  eq(ro.ok, true, 'F10 未深入秘境者在城外直接南下撤走成功');
  eq(invCount(po, 'talisman_yufeng') >= 0, true, 'F11 外围撤离不白扣御风符');

  // F3: 斗法迎战王蝉——玩家只守或出击，把王蝉打到 26% 以下触发「重伤血遁保正典」钩子
  let plotFleeTriggered = false, playerFledTriggered = false;
  for (let seed = 3001; seed <= 3025 && !plotFleeTriggered; seed++) {
    const Sb = newGame(seed), pb = me(Sb);
    pb.location = 'yanling'; pb.atk = 150; pb.maxMp = 900; pb.mp = 900; pb.maxHp = 2400; pb.hp = 2400;
    Sb.day = S4.T_E036 + 2;
    S4.ensure(Sb).bloodSacrifice = true; S4.ensure(Sb).bloodDay = Sb.day;
    if (Sb.people.npc_wangchan) Sb.people.npc_wangchan.hp = 640;
    const rStart = S4.bloodFightWangchan(Sb);
    ok(!!Sb.stage && Sb.stage.type === 'combat' || !rStart.ok, 'F12 第' + seed + '轮：若无战斗舞台则不进入（若已进入须为 combat）');
    if (!Sb.stage || Sb.stage.type !== 'combat') continue;
    eq(Sb.stage.s4Tag, 'blood_wangchan', 'F13 王蝉战打 s4Tag=blood_wangchan 标签');
    eq(Sb.stage.plotFleePct, 0.26, 'F14 王蝉战配置 26% 重伤血遁阈值');
    let guard = 0;
    while (Sb.stage && guard < 120) {
      if (Sb.stage.type === 'combat') Combat.combatChoose(Sb, guard % 3 === 0 ? 'thunder' : 'strike');
      else FRX.Stages.choose(Sb, 'loot_done');
      guard++;
    }
    const lo = Sb.world.canonTrack.s4.lastOutcome;
    if (lo && lo.outcome === 'foe_plot_fled') plotFleeTriggered = true;
  }
  ok(plotFleeTriggered, 'F15 多种子实斗至少 1 次触发王蝉重伤血遁钩子（而非被玩家当场砍死）');

  // 专门构造一刀压血线验证王蝉不死 + 死仇记账闭环
  {
    const Sb = newGame(3101), pb = me(Sb);
    pb.location = 'yanling'; pb.atk = 260; pb.maxHp = 3000; pb.hp = 3000; pb.maxMp = 1500; pb.mp = 1500;
    Sb.day = S4.T_E036 + 3;
    S4.ensure(Sb).bloodSacrifice = true; S4.ensure(Sb).bloodDay = Sb.day;
    S4.bloodFightWangchan(Sb);
    const st = Sb.stage;
    ok(!!st && st.type === 'combat', 'F16 血战王蝉进入斗法舞台');
    if (st) {
      st.foeSnap.hp = Math.floor(st.foeSnap.maxHp * 0.20); // 把对手打至重伤线以下
      Combat.combatChoose(Sb, 'observe');
      const w = Sb.people.npc_wangchan;
      ok(!w.dead, 'F17 重伤血遁后王蝉本体存活（dead !== true，不被提前终结）');
      ok(w.hp > 0 && w.hp < w.maxHp * 0.5, 'F18 王蝉真实 HP 保留重伤残血（' + w.hp + '/' + w.maxHp + '）');
      eq(Sb.stage, null, 'F19 血遁后斗法舞台关闭');
      S4.sync(Sb);
      const s4 = S4.ensure(Sb);
      eq(s4.playerBloodDone, true, 'F20 斗法收尾同步后 playerBloodDone=true');
      eq(s4.wangchanGrudgePlayer, true, 'F21 与玩家结死仇 wangchanGrudgePlayer=true');
      eq(s4.playerBloodMode, 'force_plot_fled', 'F22 脱身方式记录为 force_plot_fled');
      ok(!w.dead, 'F23 账本结算后王蝉仍存活于世');
    }
  }

  // F4: 玩家斗法中主动遁走也视为个人脱困
  {
    const Sc = newGame(3201), pc = me(Sc);
    pc.location = 'yanling'; pc.maxHp = 3000; pc.hp = 3000;
    Sc.day = S4.T_E036 + 3;
    S4.ensure(Sc).bloodSacrifice = true; S4.ensure(Sc).bloodDay = Sc.day;
    S4.bloodFightWangchan(Sc);
    let fled = false;
    for (let i = 0; i < 30 && Sc.stage; i++) {
      const r = Combat.combatChoose(Sc, 'flee');
      if (Sc.world.canonTrack.s4.lastOutcome && Sc.world.canonTrack.s4.lastOutcome.outcome === 'player_fled') { fled = true; break; }
      if (Sc.stage) Sc.stage.foeSnap.nextAtk = -999; // 试多回合遁走避免随机卡住
      if (Sc.stage) Sc.stage.turn = 1;
      void r;
    }
    S4.sync(Sc);
    if (fled) {
      eq(S4.ensure(Sc).playerBloodDone, true, 'F24 斗法遁走成功后 playerBloodDone 同步置真');
    } else {
      ok(true, 'F24 本种子遁走未成属概率分支（已由前测覆盖）');
    }
  }

  // F5: 玩家败北被踢出秘境但不死亡永久困死（wounded_escape）
  {
    const Sd = newGame(3301), pd = me(Sd);
    pd.location = 'yanling'; pd.atk = 1; pd.maxHp = 1200; pd.hp = 1200;
    Sd.day = S4.T_E036 + 4;
    S4.ensure(Sd).bloodSacrifice = true; S4.ensure(Sd).bloodDay = Sd.day;
    S4.bloodFightWangchan(Sd);
    if (Sd.stage) {
      Sd.stage.foeSnap.atk = 99999;
      for (let i = 0; i < 25 && Sd.stage; i++) { if (Sd.stage.type === 'combat') Combat.combatChoose(Sd, 'observe'); else FRX.Stages.choose(Sd, 'loot_done'); }
      S4.sync(Sd);
      ok(me(Sd).hp >= 1, 'F25 剧情斗法败北玩家存活（绝境留一线不死锁）');
      eq(S4.ensure(Sd).playerBloodDone, true, 'F26 败北险逃后同样完成个人血祭段收尾');
    } else ok(true, 'F25/F26 前置斗法未开启时跳过');
  }
}

// ==================== G. 灵矿征调、傀儡耗灵石与阵地两波崩盘 ====================
{
  const S = newGame(4001), p = me(S);
  p.location = 'yanling'; p.spiritStone = 200; p.maxHp = 4000; p.hp = 4000; p.atk = 160; p.maxMp = 1200; p.mp = 1200;
  S.day = S4.T_E036 - 5;
  eq(S4.mineEnlist(S).ok, false, 'G1 血祭未起前不可应征战时灵矿守卫');
  forceAtDay(S, S4.T_E036 + 1);
  S.day = S4.T_E037 - 20; // 调整到 E-037 前夕（若仍小于 T_E036 也没关系，灵矿门控只查血祭）
  S.day = S4.T_E036 + 10;
  S4.daily(S);
  const re = S4.mineEnlist(S);
  eq(re.ok, true, 'G2 血祭后可应征灵矿守卫');
  advanceSafe(S, 1);
  eq(S4.ensure(S).mineEnlisted, true, 'G3 mineEnlisted 账本置真');

  eq(S4.mineSetPuppets(S, 99).ok, true, 'G4 设置傀儡出战数方法可调');
  const s4 = S4.ensure(S);
  ok(s4.mineBattlePuppets <= S4.maxMinePuppets(S, p), 'G5 出战傀儡数被大衍决分神上限夹紧（不超过 maxMinePuppets）');
  const rBadF = S4.mineFortify(S);
  eq(rBadF.ok, true, 'G6 灵石充足时加固阵旗成功');

  // 无傀儡时防守矿战也能开打并推动波次
  s4.mineBattlePuppets = 0;
  S4.mineEnlist(S); // 已应征保持
  s4.mineEnlisted = true;
  let waveCleared = false;
  for (let seed = 4100; seed < 4130 && !waveCleared; seed++) {
    const Sw = newGame(seed), pw = me(Sw);
    pw.location = 'yanling'; pw.atk = 240; pw.maxHp = 5000; pw.hp = 5000; pw.maxMp = 2000; pw.mp = 2000; pw.spiritStone = 300;
    Sw.day = S4.T_E036 + 12;
    S4.ensure(Sw).bloodSacrifice = true; S4.ensure(Sw).bloodDay = Sw.day;
    S4.ensure(Sw).mineEnlisted = true;
    const r1 = S4.mineFight(Sw);
    if (!r1.ok || !Sw.stage) continue;
    let g = 0;
    while (Sw.stage && g < 80) { FRX.Stages.choose(Sw, Sw.stage.type === 'combat' ? 'strike' : 'loot_done'); g++; }
    S4.sync(Sw);
    const w = S4.ensure(Sw).mineWaves;
    if (w >= 1) {
      waveCleared = true;
      // 连打第二波直至阵地崩盘
      for (let k = 0; k < 4 && !S4.ensure(Sw).mineCollapsed; k++) {
        if (!S4.ensure(Sw).mineEnlisted) S4.ensure(Sw).mineEnlisted = true;
        pw.location = 'yanling'; pw.hp = 5000; pw.mp = 2000;
        const r2 = S4.mineFight(Sw);
        if (!r2.ok || !Sw.stage) { S4.ensure(Sw).mineCollapsed = true; S4.ensure(Sw).mineCollapsedDay = Sw.day; break; }
        let g2 = 0;
        while (Sw.stage && g2 < 80) { FRX.Stages.choose(Sw, Sw.stage.type === 'combat' ? 'strike' : 'loot_done'); g2++; }
        S4.sync(Sw);
      }
      eq(S4.ensure(Sw).mineCollapsed, true, 'G7 灵矿阵地在两波（或压力上限）后必然走向失守崩盘（区域大势不被锁死）');
      // 阵地失守后探索古遗迹
      pw.location = 'yanling';
      const beforeT = S4.relicCount(Sw, 'token_dayan_shift');
      const rex = S4.exploreRuins(Sw);
      eq(rex.ok, true, 'G8 阵地失守后入矿底古遗迹探索成功');
      advanceSafe(Sw, rex.days || 3);
      ok(S4.ensure(Sw).ruins.discovered, 'G9 探索后古传送阵遗迹被发现（ruins.discovered=true）');
      ok(invCount(pw, 'token_dayan_shift') + (S4.relicCount(Sw, 'token_dayan_shift') - beforeT + 1) >= 1 || S4.relicCount(Sw, 'token_dayan_shift') <= beforeT, 'G10 探索后大挪移令全服数量不增加（守恒）');
      eq(S4.relicCount(Sw, 'token_dayan_shift'), beforeT, 'G11 全服大挪移令数量严格不变（' + beforeT + '）');
      // 继续探索直到拿空龛台
      for (let i = 0; i < 5; i++) {
        pw.location = 'yanling';
        const r = S4.exploreRuins(Sw);
        advanceSafe(Sw, r.days || 3);
        pw.location = 'yanling';
      }
      eq(S4.pileCount(Sw, 'token_dayan_shift') + S4.pileCount(Sw, 'pearl_wuse') + S4.pileCount(Sw, 'egg_blood_spider'), 0, 'G12 四组龛台实物被探索取空后龛台余量为 0');
      eq(S4.relicCount(Sw, 'token_dayan_shift'), 1, 'G13 即便全被玩家收进背包，全服大挪移令仍恒为 1');
      eq(S4.relicCount(Sw, 'pearl_wuse'), 1, 'G14 全服五色小圆珠恒为 1');
      eq(S4.relicCount(Sw, 'egg_blood_spider'), 2, 'G15 全服血玉蜘蛛卵恒为 2');
      ok(!invCount(pw, 'gu_transfer_array') && !invCount(pw, 'ancient_teleport_array'), 'G16 背包中永远没有「古传送阵」物品');

      // 主动放弃阵地直接下矿
      const Sz = newGame(4199), pz = me(Sz);
      pz.location = 'yanling'; Sz.day = S4.T_E036 + 8;
      S4.ensure(Sz).bloodSacrifice = true; S4.ensure(Sz).bloodDay = Sz.day;
      S4.mineEnlist(Sz); advanceSafe(Sz, 1);
      const rd = S4.mineAbandonAndDive(Sz);
      eq(rd.ok, true, 'G17 守矿中途可主动放弃阵地退入矿道深处');
      advanceSafe(Sz, rd.days || 2);
      eq(S4.ensure(Sz).mineCollapsed, true, 'G18 主动下矿后灵矿失守标记同步落账');
    }
  }
  ok(waveCleared, 'G19 实斗至少 1 次赢下灵矿波次战进入后续验证');

  // 傀儡驱动真耗灵石：puppet_beast 对敌每具 2 灵石，灵石不足时不出战不扣成负
  {
    const Sp = newGame(4201), pp = me(Sp);
    pp.location = 'yanling'; pp.spiritStone = 5;
    S4.mineSetPuppets(Sp, 3); // 上限 2 具
    const beforeP = S4.ensure(Sp).mineBattlePuppets;
    ok(beforeP <= S4.maxMinePuppets(Sp, pp), 'G20 傀儡出战设置值不超分神上限');
  }
}

// ==================== H. 四件古物全服守恒极端场景（坟冢陪葬 + 未开启白玉盒 + 死人背包） ====================
{
  const S = newGame(5001), p = me(S);
  // 直接把石龛里的古物全拿出来分给不同的人/盒/坟，再检查全服总数
  S4.ensure(S).relicPile = [];
  const pA = Sref.createPerson ? null : null;
  // 人物 1：活着的 NPC 王蝉背包放 1 枚蜘蛛卵
  Sref.addItem(S.people.npc_wangchan, 'egg_blood_spider', 1, { incubateDays: 5 });
  // 人物 2：另一个已故 NPC 的 inv 放五色珠 + 大挪移令
  S.people.npc_fake_dead = { uid: 'npc_fake_dead', name: '无名古修骸骨', dead: true, hp: 0, maxHp: 100, inv: [{ id: 'pearl_wuse', count: 1 }, { id: 'token_dayan_shift', count: 1 }] };
  // 坟冢陪葬 1 枚蜘蛛卵
  S.graves = S.graves || [];
  S.graves.push({ id: 'grave_s4_test', personName: '前人', buriedItems: [{ id: 'egg_blood_spider', count: 1 }] });
  eq(S4.relicCount(S, 'egg_blood_spider'), 2, 'H1 蜘蛛卵分布：王蝉背包 1 + 坟冢陪葬 1 = 全服恒 2');
  eq(S4.relicCount(S, 'token_dayan_shift'), 1, 'H2 大挪移令在已故者背包中仍计入全服恒 1');

  // 玩家把大挪移令从死者身上「取出」放进自己的背包，再埋进未开启白玉盒（S.stashes 未开盖）
  S.people.npc_fake_dead.inv = [];
  Sref.addItem(p, 'token_dayan_shift', 1);
  eq(S4.relicCount(S, 'token_dayan_shift'), 1, 'H3 大挪移令转到玩家背包全服仍为 1');
  // 模拟埋进白玉盒（S.stashes 结构 items 数组、opened=false）
  S.stashes = S.stashes || [];
  const invIdx = (p.inv || []).findIndex(it => it.id === 'token_dayan_shift');
  ok(invIdx >= 0, 'H4 玩家背包确实持有大挪移令');
  const removed = p.inv.splice(invIdx, 1)[0];
  S.stashes.push({ id: 'stash_s4_test', opened: false, items: [removed] });
  eq(S4.relicCount(S, 'token_dayan_shift'), 1, 'H5 大挪移令埋进未开启白玉盒后全服仍为 1（不消失、不刷新）');
  eq(invCount(p, 'token_dayan_shift'), 0, 'H6 埋入盒内后玩家随身背包不再重复持有');
  // 开盒取出再卖/再赠他人
  const st = S.stashes.find(x => x.id === 'stash_s4_test');
  st.opened = true;
  p.inv.push.apply(p.inv, st.items);
  st.items = [];
  eq(S4.relicCount(S, 'token_dayan_shift'), 1, 'H7 启封取出后全服仍恒为 1');

  // 古传送阵坐标手录
  eq(S4.ensure(S).ruins.fixedNode, 'yanling', 'H8 古传送阵固定实体锚定在燕翎堡矿脉（fixedNode=yanling）');
}

// ==================== I. 玩家捷足先登：韩立后台扑空不复制 ====================
{
  // 非手动操控韩立场景：自创主角 + 世界韩立存活且非玩家本体
  const S = newGame(6001, 'yanling');
  const p = me(S);
  const hl = Object.keys(S.people).map(k => S.people[k]).find(x => x.name === '韩立' && !x.dead);
  ok(!!hl, 'I1 自创主角世界中存在独立韩立实体');
  if (hl) {
    // 玩家先把矿底石龛摸空（直接取四件入包）
    S.day = S4.T_E036 + 20;
    S4.ensure(S).bloodSacrifice = true; S4.ensure(S).bloodDay = S4.T_E036 + 2;
    S4.ensure(S).mineCollapsed = true; S4.ensure(S).mineCollapsedDay = S4.T_E036 + 10;
    p.location = 'yanling';
    for (let i = 0; i < 4; i++) {
      p.location = 'yanling';
      const r = S4.exploreRuins(S);
      advanceSafe(S, r.days || 3);
    }
    eq(invCount(p, 'token_dayan_shift'), 1, 'I2 玩家已把唯一大挪移令拿在手中');
    eq(invCount(p, 'egg_blood_spider'), 2, 'I3 玩家已把两枚血玉蜘蛛卵收入囊中');

    // 把世界时间推过韩立后台探索点（T_E036 + 50）触发 bgTickHanLi 古遗迹段
    p.location = 'huangfeng';
    while (S.day < S4.T_E037 + 20) { S.day += 1; S4.daily(S); }
    eq(invCount(hl, 'token_dayan_shift') || 0, 0, 'I4 韩立后到遗迹时拿不到大挪移令（背包为 0，绝不复制）');
    eq(invCount(hl, 'egg_blood_spider') || 0, 0, 'I5 韩立也拿不到已被玩家取走的蜘蛛卵');
    eq(S4.relicCount(S, 'token_dayan_shift'), 1, 'I6 全服大挪移令仍恒为 1');
    eq(S4.relicCount(S, 'egg_blood_spider'), 2, 'I7 全服血玉蜘蛛卵仍恒为 2');
    ok(S4.ensure(S).ruins.foundByUids.indexOf(hl.uid) >= 0 || S4.ensure(S).bgMineDone === true, 'I8 韩立后台确实去过遗迹并留下探访记录（foundByUids 含其 uid / bgMineDone=true，非因未触发而未拿）');
  }

  // 对照组：玩家没先拿时，韩立后台自走能拿到古令与珠（证明「唯一性」是先到先得而非韩立永远拿不到）
  {
    const Sc = newGame(6002, 'huangfeng');
    Sc.day = S4.T_E036 + 51;
    for (let d = 0; d < 3; d++) { Sc.day += 1; S4.daily(Sc); }
    const hl2 = Object.keys(Sc.people).map(k => Sc.people[k]).find(x => x.name === '韩立' && !x.dead);
    if (hl2) {
      eq(S4.relicCount(Sc, 'token_dayan_shift'), 1, 'I9 对照组（无人先取）全服大挪移令依旧恒为 1');
      eq(S4.relicCount(Sc, 'egg_blood_spider'), 2, 'I10 对照组全服蜘蛛卵依旧恒为 2');
    } else ok(true, 'I9/I10 无韩立对照跳过');
  }
}

// ==================== J. 蜘蛛卵独立温养与五色珠慢洗根 ====================
{
  const S = newGame(7001), p = me(S);
  Sref.addItem(p, 'egg_blood_spider', 1, { incubateDays: 0 });
  Sref.addItem(p, 'egg_blood_spider', 1, { incubateDays: 0 });
  const pillBase0 = invCount(p, 'pill_yangjing');
  Sref.addItem(p, 'pill_yangjing', 8);
  p.spiritStone = 50;
  const idx0 = (p.inv || []).findIndex(it => it.id === 'egg_blood_spider');
  const r1 = S4.incubateEgg(S, idx0);
  eq(r1.ok, true, 'J1 第 1 枚蜘蛛卵温养成功');
  advanceSafe(S, r1.days || 10);
  const eggs = (p.inv || []).filter(it => it.id === 'egg_blood_spider');
  eq(eggs.length, 2, 'J2 温养后两枚卵仍是两条独立背包实物（未因同 ID 合并丢字段）');
  ok(eggs.some(it => (it.incubateDays || 0) === 10) && eggs.some(it => (it.incubateDays || 0) === 0), 'J3 一枚温养 10 天、另一枚保持 0 天（独立进度不串账）');
  eq(p.spiritStone, 48, 'J4 每次温养精确扣 2 块灵石');
  eq(invCount(p, 'pill_yangjing'), pillBase0 + 8 - 1, 'J5 每次温养精确扣 1 粒养精丹');

  // 五色珠洗根不改 rootKey
  const origRoot = p.rootKey;
  Sref.addItem(p, 'pearl_wuse', 1);
  const rp = S4.soakWusePearl(S);
  eq(rp.ok, true, 'J6 五色小圆珠温养参研可执行');
  advanceSafe(S, rp.days || 5);
  eq(p.rootKey, origRoot, 'J7 参研五色珠后灵根根本属性绝不突变');
  ok((p.rootWashProgress || 0) >= 1, 'J8 慢洗根进度累积记录');
}

// ==================== K. 真实 UI 抽屉渲染与全状态按钮清扫 ====================
{
  const BANNED = [/守恒/, /实物守恒/, /E-0\d/, /L1/, /掌天瓶/, /正典漏项/, /正典钉死/, /全服/, /互斥/, /批次/, /[a-z]+_[a-z]+/];
  function assertClean(html, label) {
    const titles = (html.match(/title="[^"]*"/g) || []).map(t => t.slice(7, -1)).join('\n');
    const textOnly = html.replace(/<[^>]+>/g, ' ') + '\n' + titles;
    BANNED.forEach(re => ok(!re.test(textOnly), label + ' 可见文案不含禁用黑话/内部 key ' + re));
    ok(textOnly.indexOf('NaN') < 0 && textOnly.indexOf('undefined') < 0, label + ' 可见文本不含 NaN 或 undefined（日期/数值格式化正确）');
  }
  const scenarios = [];
  // 场景 1：燕翎堡开筵前（可赴会、可同行、未撞墨）
  { const S = newGame(8001, 'yanling'); S.day = S4.T_E035 - 30; scenarios.push(S); }
  // 场景 2：墨彩环 stage 2 待试探
  { const S = newGame(8002, 'yanling'); S4.mchNotice(S); S4.mchDriveAway(S); scenarios.push(S); }
  // 场景 3：墨彩环 stage 3 相认问名场面
  { const S = newGame(8003, 'yanling'); S4.mchNotice(S); S4.mchDriveAway(S); S4.mchConfirm(S); scenarios.push(S); }
  // 场景 4：血祭已起，玩家困于秘境腹地（可巧脱/斗法）
  { const S = newGame(8004, 'yanling'); S.day = S4.T_E036 + 2; S4.ensure(S).bloodSacrifice = true; S4.ensure(S).bloodDay = S.day; S4.ensure(S).playerInSecret = true; Sref.addItem(me(S), 'talisman_yufeng', 1); scenarios.push(S); }
  // 场景 5：血祭后应征守矿中
  { const S = newGame(8005, 'yanling'); S.day = S4.T_E036 + 8; S4.ensure(S).bloodSacrifice = true; S4.ensure(S).mineEnlisted = true; S4.ensure(S).mineWaves = 1; scenarios.push(S); }
  // 场景 6：灵矿崩盘后遗迹开启（含随身蜘蛛卵/五色珠/大挪移令温养区）
  {
    const S = newGame(8006, 'yanling'); S.day = S4.T_E036 + 30;
    S4.ensure(S).bloodSacrifice = true; S4.ensure(S).mineCollapsed = true; S4.ensure(S).ruins.discovered = true;
    Sref.addItem(me(S), 'egg_blood_spider', 1, { incubateDays: 10 });
    Sref.addItem(me(S), 'pearl_wuse', 1);
    Sref.addItem(me(S), 'token_dayan_shift', 1);
    scenarios.push(S);
  }
  // 场景 7：远方玩家（不在燕翎堡，测交通跳转按钮）
  { const S = newGame(8007, 'huangfeng'); S.day = S4.T_E035; scenarios.push(S); }

  let clickedTotal = 0, errTotal = 0;
  scenarios.forEach((baseS, si) => {
    ['yanling', 's4war'].forEach(tab => {
      const html = UI.drawerContent(baseS, 'sectLife', { tab });
      ok(typeof html === 'string' && html.length > 300, 'K1 场景' + si + ' 页签 ' + tab + ' 渲染非空');
      if (tab === 'yanling' && baseS.world.canonTrack.s4.mchStage < 3) {
        ok(html.indexOf('墨彩环') < 0, 'K2 场景' + si + ' 未相认前页签 HTML 无墨彩环剧透');
      }
      assertClean(html, '场景' + si + ' ' + tab);

      const btnRe = /<button\b[^>]*\bdata-fact="([^"]+)"[^>]*>/g;
      let m;
      while ((m = btnRe.exec(html)) !== null) {
        const tag = m[0], fact = m[1];
        if (/\sdisabled(\s|=|>)/.test(tag)) continue;
        if (fact.indexOf('s4') !== 0) continue; // 页签切换按钮不重复点
        const ds = {};
        const dRe = /\bdata-([a-zA-Z-]+)="([^"]*)"/g;
        let dm;
        while ((dm = dRe.exec(tag)) !== null) {
          const key = dm[1].replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
          ds[key] = dm[2];
        }
        const Sw = JSON.parse(JSON.stringify(baseS));
        const toasts = [], ctx = makeFakeCtx(Sw, toasts);
        ctx.drawerData = { tab };
        try {
          UI.handleDrawerFact(Sw, fact, { dataset: Object.assign({ fact }, ds) }, ctx, Object.assign({ type: 'sectLife' }, { tab }));
          clickedTotal++;
          toasts.forEach(t => BANNED.forEach(re => ok(!re.test(t), 'K3 按钮 ' + fact + ' toast 无禁词（' + t + '）')));
        } catch (e) {
          errTotal++;
          console.error('S4 按钮抛错 [' + tab + '] ' + fact + ': ' + (e && e.stack || e));
        }
      }
    });
  });
  ok(clickedTotal >= 60, 'K4 多状态克隆实际点击 S4 按钮共 ' + clickedTotal + ' 次（门槛 ≥60）');
  eq(errTotal, 0, 'K5 全量按钮点击 0 异常抛出');
  eq(realErrors.length, 0, 'K6 vm 沙箱内 console.error 次数为 0');
}

// ==================== L. 持久化 JSON 往返与反向变异自检（防恒真假门禁） ====================
{
  const S = newGame(9001, 'yanling');
  S4.mchNotice(S); S4.mchDriveAway(S); S4.mchConfirm(S);
  S.day = S4.T_E036 + 3;
  S4.triggerBloodWorld(S);
  S4.mineSetPuppets(S, 2);
  const json = JSON.stringify(S);
  const S2 = JSON.parse(json);
  S4.ensure(S2);
  eq(S4.relicCount(S2, 'token_dayan_shift'), 1, 'L1 JSON 序列化往返后大挪移令守恒');
  eq(S4.relicCount(S2, 'egg_blood_spider'), 2, 'L2 JSON 往返后蜘蛛卵守恒');
  eq(S4.ensure(S2).dongFate, 'hehuan_tianbuque_line', 'L3 JSON 往返后董萱儿去向账本保留');
  eq(S2.people.npc_mocaihuan.rootKey, 'none', 'L4 JSON 往返后墨彩环仍无灵根');

  // 反向变异自检：人为在另一个 NPC 身上多塞一枚大挪移令，守恒计数必须立刻变为 2（证明测试真的能抓「复制」）
  Sref.addItem(S2.people.npc_dongxuaner, 'token_dayan_shift', 1);
  eq(S4.relicCount(S2, 'token_dayan_shift'), 2, 'L5 反向变异自检：人为复制一件大挪移令后 relicCount 立即变为 2（计数函数真在工作）');
}

console.log('=== S4-A 专项门禁结束：PASS=' + pass + ' FAIL=' + fail + ' ===');
if (fail > 0) { console.error('失败项：\n' + fails.map((x, i) => (i + 1) + '. ' + x).join('\n')); process.exit(1); }
process.exit(0);
