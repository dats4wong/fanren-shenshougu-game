/* v0.9.0 中层月度意图引擎 + 底层六件套 + 筑基/真法宝权限专项验收
 * 运行：node frx_src/tools/world_midlayer_zhuji_verify.cjs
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
  'stages/combat.js', 'stages/moClash.js', 'stages/worldStages.js', 'stages/lifeNpc.js', 'stages/index.js'
];

const store = new Map();
const sandbox = {
  console, setTimeout, clearTimeout, Math, JSON, Date, Number, String, Array, Object, Boolean, RegExp, Error, Promise, Map, Set, parseInt, parseFloat, isNaN,
  localStorage: { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k), clear: () => store.clear() },
  document: { getElementById() { return null; }, createElement() { return { style: {}, appendChild() {} }; }, addEventListener() {}, body: { appendChild() {} }, documentElement: { style: {} } },
  navigator: {}, alert() {}
};
sandbox.window = sandbox; sandbox.globalThis = sandbox;
vm.createContext(sandbox);
for (const rel of JS_ORDER) vm.runInContext(fs.readFileSync(path.join(SRC, rel), 'utf8'), sandbox, { filename: rel });

const FRX = sandbox.FRX;
const Sref = FRX.Engine.State, Laws = FRX.Engine.Laws, Clock = FRX.Engine.Clock, Intent = FRX.Engine.Intent, Actions = FRX.Engine.Actions, Save = FRX.Engine.Save;
let passCount = 0;
function ok(cond, msg) {
  if (!cond) { console.error('[FAIL] ' + msg); process.exit(1); }
  passCount++;
}
function newGame(seed) {
  return Sref.createWorld('custom', { name: '意图验收员', rootKey: 'four', originNode: 'qingniu', seed: seed || 90901 });
}
const DAY0 = Math.round(4.5 * 365); // 开局韩立 14.5 岁

// ==================== A. 物品与货架铁律 ====================
const DZ = FRX.Data.Items.pill_zhuji;
ok(DZ && DZ.cat === 'pill' && DZ.pillType === 'zhuji' && DZ.unsellable && DZ.noShop, 'A1 筑基丹已入库且为不可卖、不上货架属性');
ok(!Actions.shopStock('pharmacy').includes('pill_zhuji') && !Actions.shopStock('smith').includes('pill_zhuji') && !Actions.shopStock('grocery').includes('pill_zhuji'), 'A2 三家普通商号货架绝不挂牌筑基丹');
ok(Object.keys(FRX.Data.Recipes).length === 3, 'A3 筑基丹不开放常规炼丹方（Recipes 仍为原 3 张）');
ok(FRX.Data.Items.fabao_lvhuangjian && FRX.Data.Items.fabao_lvhuangjian.cat === 'fabao', 'A4 新增绿煌剑为普通真法宝 cat=fabao');
ok(FRX.Data.Items.item_feijian.itemTier === 'faqi', 'A5 精钢飞剑显式标注 itemTier=faqi 法器品阶');

// ==================== B. 旧档 hydrate 兼容与幂等 ====================
(function () {
  const S0 = newGame(12345);
  const me0 = S0.people[S0.playerUid];
  me0.silver = 123.4;
  const raw = JSON.parse(JSON.stringify(S0));
  // 模拟 v0.8.1 旧档：剥掉所有 v0.9.0 新字段
  Object.values(raw.people).forEach(p => {
    delete p.lifeLedger; delete p.cognition; delete p.locationTimeline; delete p.travel;
    delete p.intents; delete p.intentCooldowns; delete p.zhujiLedger; delete p.chouSui; delete p.aliases;
    if (p.rel) delete p.rel.grudge;
  });
  delete raw.lifeIndex; delete raw.world.intentSeq; delete raw.world.marketMonthly;
  const parsed = Save.parseSaveText(JSON.stringify(raw));
  ok(parsed.ok === true, 'B1 旧结构 JSON 经 Save.parseSaveText 正常读入不崩');
  const meN = parsed.S.people[parsed.S.playerUid];
  ok(meN.silver === 123.4 && Array.isArray(meN.lifeLedger) && meN.rel.grudge === 0 && meN.zhujiLedger && Array.isArray(meN.intents), 'B2 hydrateState 补齐新字段且原银钱/进度未丢');
  ok(parsed.S.lifeIndex && typeof parsed.S.lifeIndex === 'object' && Array.isArray(parsed.S.lifeIndex), 'B3 lifeIndex 已归一为数组');
  const once = JSON.stringify(Sref.hydrateState(parsed.S));
  const twice = JSON.stringify(Sref.hydrateState(parsed.S));
  ok(once === twice, 'B4 hydrateState 幂等：重复执行字段完全一致无叠加');
  // 模拟 localStorage Save.load 通道
  store.set(Save.KEYS[0], JSON.stringify({ meta: { day: raw.day }, data: raw }));
  const lr = Save.load(1);
  ok(lr.ok === true && lr.S.people[lr.S.playerUid].zhujiLedger, 'B5 Save.load(slot) 通道同样完成新字段归一');
})();

// ==================== C. Person 六件套 ====================
(function () {
  const S = newGame();
  const lf = S.people.npc_lifeiyu;
  ok(lf.rel.debt === 0 && lf.rel.grudge === 0 && lf.rel.trust === 0, 'C1 复用 p.rel 四轴（好感/信任/亏欠/怨恨），不另造好感字段');
  ok(lf.fear && lf.bottomLine && lf.functionSlot && lf.uniqueCore && Array.isArray(lf.aliases), 'C2 动机恐惧、底线、社会职能、不可替代性六件套特质已落地');
  ok(Array.isArray(lf.lifeLedger) && lf.cognition && Array.isArray(lf.locationTimeline) && lf.travel === null, 'C3 人生事件流、秘密认知账与空间时间线字段已就位');
  for (let i = 0; i < 95; i++) Sref.addLifeLedger(S, lf, { tag: '测试', text: '记录' + i, mirror: false });
  ok(lf.lifeLedger.length === 80 && lf.lifeLedger.every(x => x.kind === 'pre_363'), 'C4 个人人生事件流环形上限 80 条且预写隔离标签位');
  const rkB = lf.rootKnowledge, bottleStageB = S.world.bottle.bottleStage;
  Sref.learnSecret(lf, 'test_secret_key', 'npc_mo', S, 0.8);
  ok(lf.cognition.test_secret_key.confidence === 0.8 && lf.rootKnowledge === rkB && S.world.bottle.bottleStage === bottleStageB, 'C5 秘密认知账只写本人 cognition，不穿透 rootKnowledge 或 bottleStage');
})();

// ==================== D. 意图状态机与硬护栏 ====================
(function () {
  const S = newGame();
  const lf = S.people.npc_lifeiyu;
  lf.location = 'qingniu'; // 就地买，不走行程
  lf.silver = 1; // 低于 3.5 两药费
  S.flags.lifeiLastPainDay = null;
  const it = Intent.makeIntent(S, lf, 'seek_painkiller', { targetNode: 'qingniu', budgetCap: 10, minCost: 3.5 });
  Intent.pushIntent(lf, it);
  ok(it.state === 'active' && it.expireMonths === 3 && it.maxRetries === 2 && it.terminateOn.includes('target_dead'), 'D1 状态机 active 生命周期字段与 3 个月过期/2 次重试护栏就位');
  Intent.tryExecuteIntent(S, lf, it); // 第 1 次失败（预算被钳为净钱50%也不够）
  ok(it.state === 'active' && it.retries === 1, 'D2 第 1 次失败进入降预算重试（retries=1 不立即永久死亡）');
  Intent.tryExecuteIntent(S, lf, it); // 第 2 次失败 -> 终止
  ok(it.state === 'failed' && it.retries === 2 && lf.intents.length === 0, 'D3 max_retries=2 后强制终止并移出活跃意图队列');
  const cdDays = (lf.intentCooldowns.seek_painkiller || 0) - S.day;
  ok(cdDays >= 90 && cdDays <= 180, 'D4 普通求购失败冷却落入 3～6 个月区间（实际 ' + cdDays + ' 天）');
  // 过期终止
  const it2 = Intent.makeIntent(S, lf, 'buy_pill', { targetNode: 'qingniu', budgetCap: 5 });
  Intent.pushIntent(lf, it2);
  S.day += 30 * 3;
  const chkExp = Intent.checkTerminate(S, lf, it2);
  ok(chkExp.end === true && chkExp.reason === 'expired', 'D5 超过 3 个月未推进触发 terminate_on: expired');
  // 目标死亡终止
  const it3 = Intent.makeIntent(S, lf, 'faction_guard', { targetId: 'npc_ouyang' });
  Intent.pushIntent(lf, it3);
  Clock.killPerson(S, S.people.npc_ouyang, '测试身故');
  ok(Intent.checkTerminate(S, lf, it3).reason === 'target_dead', 'D6 目标死亡触发 terminate_on: target_dead');
})();

// ==================== E. 真实行程移动（不瞬移） ====================
(function () {
  const S = newGame();
  const lf = S.people.npc_lifeiyu;
  lf.location = 'caimen'; lf.silver = 40; S.flags.lifeiLastPainDay = null;
  const it = Intent.makeIntent(S, lf, 'seek_painkiller', { targetNode: 'qingniu', budgetCap: 20, minCost: 3.5 });
  Intent.pushIntent(lf, it);
  Intent.tryExecuteIntent(S, lf, it);
  ok(lf.travel && lf.location === 'caimen', 'E1 厉飞雨去青牛镇买药先发起行程，当前位置未瞬移');
  const remain = lf.travel.arriveDay - S.day;
  ok(remain === FRX.Data.findPath('caimen', 'qingniu').walkDays && remain >= 1, 'E2 行程耗时严格等于地图 Link 步行天数（' + remain + ' 天）');
  Clock.advanceDays(S, remain - 1, {});
  ok(lf.location === 'caimen' && lf.travel !== null, 'E3 路程未走完前原地位置不变、在途不可被当成已到店');
  Clock.advanceDays(S, 1, {});
  ok(lf.location === 'qingniu' && lf.travel === null, 'E4 到达日地点真实更新为青牛镇');
  ok(S.flags.lifeiLastPainDay === S.day && lf.silver < 40, 'E5 到店当日自动买止痛散，扣真银钱并刷新与玩家配药共用的 lifeiLastPainDay');
  Clock.advanceDays(S, 1, {});
  ok(lf.travel && lf.travel.to === 'caimen', 'E6 抓完药后自动发起返程回七玄门（caimen）');
  Clock.advanceDays(S, FRX.Data.findPath('qingniu', 'caimen').walkDays + 1, {});
  ok(lf.location === 'caimen' && !lf.travel, 'E7 按真实步行天数回到彩霞山，完成往返闭环');
  ok(lf.locationTimeline.length >= 4, 'E8 出发与抵达均记录在个人 locationTimeline 时间线上');

  // 玩家近期送药抑制外出求药
  const S2 = newGame(777);
  const lf2 = S2.people.npc_lifeiyu;
  lf2.silver = 100; S2.flags.lifeiLastPainDay = S2.day - 3;
  Intent.tickMonthly(S2);
  ok(!lf2.travel && !lf2.intents.some(x => x.type === 'seek_painkiller'), 'E9 35 天内玩家刚给过止痛散时，月度结算不发起外出求药');
})();

// ==================== F. 8 年挂机不再全员零变化 ====================
(function () {
  const S = newGame(8888);
  const me = S.people[S.playerUid];
  me.location = 'wuli'; me.lifespanYears = 300; // 玩家苟在乡野旁观，不与墨劫纠缠
  const watchIds = ['npc_lifeiyu', 'npc_mafu', 'npc_sun', 'npc_yanshi', 'npc_ouyang'];
  const before = {};
  watchIds.forEach(id => { const p = S.people[id]; before[id] = { silver: p.silver, loc: p.location }; });
  Clock.advanceDays(S, 2900, {});
  let changedCount = 0;
  watchIds.forEach(id => { const p = S.people[id]; if (p.location !== before[id].loc || Math.abs(p.silver - before[id].silver) > 0.01) changedCount++; });
  ok(changedCount >= 4, 'F1 快进 8 年（2900 天）后 5 位非保护具名 NPC 中至少 4 人位置或银钱发生真实变化（实际 ' + changedCount + '/5）');
  const lf = S.people.npc_lifeiyu;
  ok(!lf.dead && Sref.ageOf(lf, S.day) < 40 && lf.lifespanYears >= 42, 'F2 厉飞雨在正史 8 年窗口内存活且折寿下限保护不低于 42 岁');
  ok(lf.lifeLedger.length >= 5 && lf.locationTimeline.length >= 4, 'F3 厉飞雨 8 年积累个人人生事件与真实行程记录');
  const ma = S.people.npc_mafu, sun = S.people.npc_sun;
  ok(ma.lifeLedger.length > 0 && sun.lifeLedger.length > 0, 'F4 马副门主与孙药师也各自产生月度账本人生事件');
  ok(S.world.wolfWar.state === 'resolved', 'F5 野狼帮大战在后台正常爆发落幕，不受意图引擎干扰');
})();

// ==================== G. 两个确定性 bug 修复 ====================
(function () {
  const S = newGame(123);
  S.people[S.playerUid].location = 'wuli'; S.people[S.playerUid].lifespanYears = 200; S.people[S.playerUid].originSafe = true;
  Clock.advanceDays(S, 14 * 365 - S.day - 5, {});
  ok(!S.world.eraFired.era_heisha_undercurrent, 'G1 黑煞教暗流在修复后阈值（day=14*365）前 5 天不触发');
  Clock.advanceDays(S, 10, {});
  ok(S.day >= 14 * 365 && !!S.world.eraFired.era_heisha_undercurrent, 'G2 时间越过 14*365 阈值后黑煞教暗流正常触发（韩立约 24 岁）');
  // yueguo 全国物价作用域
  const S2 = newGame(321);
  S2.people[S2.playerUid].location = 'wuli'; S2.people[S2.playerUid].lifespanYears = 200;
  Clock.advanceDays(S2, 20 * 365 - S2.day, {});
  ok(S2.world.eraFired.era_zhengmo_war === true, 'G3 魔道入侵大势在 19*365 正常触发且 21.3*365 北迁降价前仍为战时通胀');
  ok(['jingzhou', 'qixuan', 'jiayuan'].every(r => S2.world.regionState[r].priceMult === 2.2), 'G4 魔道入侵 priceMult=2.2 同步写入 jingzhou/qixuan/jiayuan 所有地图地区');
  const me2 = S2.people[S2.playerUid]; me2.location = 'qingniu'; me2.silver = 10000;
  const priceBefore = Actions.buyPriceFor(FRX.Data.Items.pill_yangjing) * S2.world.regionState.jiayuan.priceMult;
  const buyR = Actions.buy(S2, 'pharmacy', 'pill_yangjing');
  ok(buyR.ok && Math.abs((10000 - me2.silver) - (+priceBefore.toFixed(2))) < 0.05, 'G5 玩家商店实际扣款已吃到全国大势涨价倍率');
})();

// ==================== H. 商号收购硬上限 ====================
(function () {
  const S = newGame(555);
  const me = S.people[S.playerUid]; me.location = 'qingniu';
  for (let k = 0; k < 6; k++) Sref.addItem(me, 'herb_sanwu', 1, { ageYears: 50 });
  const baseVal = Actions.sellValueFor(S, { id: 'herb_sanwu', ageYears: 50, count: 1 });
  let overSeen = 0, overAmount = 0, normalAmount = 0;
  for (let i = 0; i < 6; i++) {
    const idx = me.inv.findIndex(x => x.id === 'herb_sanwu' && x.ageYears === 50);
    const r = Actions.sellInvItem(S, idx);
    if (r.msg.indexOf('收购配额已满') >= 0) overSeen++;
  }
  ok(overSeen === 2, 'H1 同一药铺同月卖 6 株 50 年灵药时前 4 株正价、超配额 2 株压价');
  // 找一下压价幅度验证（银钱差额）
  const S2 = newGame(556), m2 = S2.people[S2.playerUid]; m2.location = 'qingniu';
  for (let k = 0; k < 6; k++) Sref.addItem(m2, 'herb_sanwu', 1, { ageYears: 50 });
  let totalGot = 0;
  for (let i = 0; i < 6; i++) {
    const b0 = m2.silver;
    Actions.sellInvItem(S2, m2.inv.findIndex(x => x.id === 'herb_sanwu'));
    totalGot += +(m2.silver - b0).toFixed(2);
  }
  const expected = +(baseVal * 4 + (baseVal * 0.6) * 2).toFixed(2);
  ok(Math.abs(totalGot - expected) < 0.15, 'H2 超配额压价幅度为 60%（实收 ' + totalGot + ' vs 预期 ' + expected + '）');
  // 普通低年份药价不受影响
  const sB = m2.silver;
  Sref.addItem(m2, 'herb_sanwu', 1, { ageYears: 3 });
  Actions.sellInvItem(S2, m2.inv.findIndex(x => x.id === 'herb_sanwu' && x.ageYears === 3));
  ok(Math.abs((m2.silver - sB) - Actions.sellValueFor(S2, { id: 'herb_sanwu', ageYears: 3, count: 1 })) < 0.001, 'H3 普通年份药材卖价公式完全未受配额影响');

  // H4 外部复审阻断回归：addItem 公开接口直接生成 count>1 药龄堆叠时，一次出售也必须按实际株数分段计价与扣配额
  const S3 = newGame(557), m3 = S3.people[S3.playerUid]; m3.location = 'qingniu';
  Sref.addItem(m3, 'herb_sanwu', 6, { ageYears: 50 });
  ok(m3.inv.filter(x => x.id === 'herb_sanwu').length === 1 && m3.inv.find(x => x.id === 'herb_sanwu').count === 6, 'H4a 公开 addItem 构造 6 株 50 年药龄单条堆叠前置成立');
  const u50 = Actions.sellValueFor(S3, { id: 'herb_sanwu', ageYears: 50, count: 1 });
  const expStack = +(u50 * 4 + +(u50 * 0.6).toFixed(1) * 2).toFixed(2);
  const sb3 = m3.silver;
  const rStack = Actions.sellInvItem(S3, m3.inv.findIndex(x => x.id === 'herb_sanwu' && x.ageYears === 50));
  ok(Math.abs((m3.silver - sb3) - expStack) < 0.05 && Sref.countItem(m3, 'herb_sanwu') === 0, 'H4b 6 株堆叠一次出售：前 4 株正价、后 2 株 60% 折价，绝不被当成 1 株正价吞配额（实收 ' + (m3.silver - sb3).toFixed(2) + ' / 预期 ' + expStack + '）');
  ok(m3._highAgeSales === 6 && rStack.msg.indexOf('6 株') >= 0, 'H4c 堆叠出售怀璧其罪计数按实际 6 株累加且提示明账透明');

  // H5 200 年以上档堆叠 3 株一次出售：季度正价配额仅 1 株，后 2 株按 50% 折价，且月/季台账同步记 3 株
  const S4 = newGame(558), m4 = S4.people[S4.playerUid]; m4.location = 'qingniu';
  Sref.addItem(m4, 'herb_sanwu', 3, { ageYears: 220 });
  const u200 = Actions.sellValueFor(S4, { id: 'herb_sanwu', ageYears: 220, count: 1 });
  const exp200 = +(u200 + +(u200 * 0.5).toFixed(1) * 2).toFixed(2);
  const sb4 = m4.silver;
  Actions.sellInvItem(S4, m4.inv.findIndex(x => x.id === 'herb_sanwu'));
  const mmKeys = Object.keys(S4.world.marketMonthly);
  const mRec = mmKeys.filter(k => k[0] === 'm').map(k => S4.world.marketMonthly[k].nodes.qingniu).find(Boolean);
  const qRec = mmKeys.filter(k => k[0] === 'q').map(k => S4.world.marketMonthly[k].nodes.qingniu).find(Boolean);
  ok(Math.abs((m4.silver - sb4) - exp200) < 0.05, 'H5a 3 株 220 年灵药堆叠一次出售：第 1 株正价、后 2 株 50% 折价（实收 ' + (m4.silver - sb4).toFixed(2) + ' / 预期 ' + exp200 + '）');
  ok(mRec && mRec.count40 === 1 && qRec && qRec.count200 === 1, 'H5b 季度正价配额仅被 1 株占用（季度配额台账计 1），超额折价株不重复占用正价配额');
})();

// ==================== I. 筑基丹批次与筑基突破 ====================
(function () {
  const S = newGame(909);
  const me = S.people[S.playerUid];
  me.realm = '炼气'; me.layer = 13; me.subStage = '圆满'; me.exp = 4000; me.danZha = 10;
  Sref.grantZhujiPill(S, me, 2, 'loot_lu');
  Sref.grantZhujiPill(S, me, 3, 'sect_grant');
  Sref.grantZhujiPill(S, me, 3, 'self_refined');
  Sref.grantZhujiPill(S, me, 2, 'unknown_4th');
  ok(Sref.countItem(me, 'pill_zhuji') === 10, 'I1 grantZhujiPill 四批次入账共 10 粒');
  // 普通 takePill 拦截且不扣丹
  const rPill = Laws.takePill(S, me, 'pill_zhuji');
  ok(!rPill.ok && rPill.redirect === 'zhuji' && Sref.countItem(me, 'pill_zhuji') === 10, 'I2 takePill 拒绝囫囵吞服筑基丹且扣丹发生在拦截之后不丢丹');
  // 层数不够拒绝
  const S9 = newGame(901), m9 = S9.people[S9.playerUid];
  m9.realm = '炼气'; m9.layer = 9;
  Sref.grantZhujiPill(S9, m9, 2, 'sect_grant');
  const r9 = Laws.attemptZhuji(S9, m9, 2);
  ok(!r9.ok && m9.layer === 9 && Sref.countItem(m9, 'pill_zhuji') === 2, 'I3 炼气 9 层未达门槛拒绝冲关、不扣丹');
  // 概率预估函数精确口径
  const pEst = Laws.zhujiChanceEstimate(me, 8);
  ok(Math.abs(pEst - 0.669) < 1e-6, 'I4 四灵根 13 层连服 8 粒成功率公式精确为 66.9%（前3颗16.4%+第4~8颗直加4%+药力冲壁42.5%+圆满4%，实际 ' + pEst + '）');
  // 连服边际递减：3 颗 vs 6 颗概率提升远小于 1→3 颗
  const p1 = Laws.zhujiChanceEstimate(me, 1), p3 = Laws.zhujiChanceEstimate(me, 3), p6 = Laws.zhujiChanceEstimate(me, 6);
  const pureOne = Laws.zhujiChanceEstimate({ rootKey: 'four', layer: 11, danZha: 0 }, 1), p2 = Laws.zhujiChanceEstimate(me, 2); ok(Math.abs(pureOne - 0.08) < 1e-6 && (p2 - p1) < pureOne && (p3 - p2) < (p2 - p1), 'I5 单颗纯丹基准 ' + (pureOne*100).toFixed(1) + '% 落在 7%～9% 区间，前 3 颗边际收益严格递减（+8% → +' + ((p2-p1)*100).toFixed(2) + '% → +' + ((p3-p2)*100).toFixed(2) + '%）');
  // 执行一次 8 粒冲关，检验耗时 90 天与批次扣减顺序
  const dayB = S.day;
  const r8 = Laws.attemptZhuji(S, me, 8);
  ok(r8.ok === true && S.day - dayB === 90, 'I6 attemptZhuji 闭关消耗 90 天世界时钟');
  const z = me.zhujiLedger;
  ok(z.loot_lu.used === 2 && z.loot_lu.got === 2 && z.sect_grant.used === 3 && z.self_refined.used === 3 && z['unknown_4th'].used === 0 && Sref.countItem(me, 'pill_zhuji') === 2, 'I7 按 loot_lu→sect_grant→self_refined→unknown_4th 顺序扣 8 粒，剩余待核批次 2 粒原样结余');
  ok(['loot_lu', 'sect_grant', 'self_refined', 'unknown_4th'].every(b => (z[b].got - z[b].used) >= 0), 'I8 批次账本 got-used 与库存守恒');
  if (r8.success) {
    ok(me.realm === '筑基' && me.layer === 0 && me.subStage === '初期' && me.lifespanYears >= 240, 'I9 筑基成功样本 realm=筑基、layer=0（无14魔法数）、subStage=初期、寿元>=240');
  } else {
    ok(!me.dead && me.layer >= 10 && me.realm === '炼气', 'I10 本次失败样本未爆体死亡且层数未跌破 10');
  }

  // 2000 次离线分布与失败分档压测
  let succ = 0, fail = 0, deadOnFail = 0, below10 = 0, magic14 = 0, interruptedInDist = 0;
  for (let i = 0; i < 2000; i++) {
    const St = newGame(20000 + i), mp = St.people[St.playerUid];
    mp.realm = '炼气'; mp.layer = 13; mp.subStage = '圆满'; mp.exp = 4000; mp.danZha = 5;
    Sref.grantZhujiPill(St, mp, 8, 'sect_grant');
    const rr = Laws.attemptZhuji(St, mp, 8);
    if (rr.interrupted) interruptedInDist++;
    if (rr.success) {
      succ++;
      if (mp.realm !== '筑基' || mp.layer !== 0 || mp.subStage !== '初期' || mp.lifespanYears < 240) magic14++;
    } else {
      fail++;
      if (mp.dead || rr.dead) deadOnFail++;
      if (mp.realm === '炼气' && mp.layer < 10) below10++;
    }
  }
  const rate = succ / 2000;
  ok(rate >= 0.61 && rate <= 0.71, 'I11 2000 次四灵根 13 层连服 8 粒分布成功率 ' + (rate * 100).toFixed(2) + '% 落在 61%～71% 区间');
  ok(magic14 === 0 && deadOnFail === 0 && below10 === 0 && interruptedInDist === 0, 'I12 2000 次安全静室压测：0 意外中断、成功境界 0 魔法数、失败 0 爆体、0 跌破炼气 10 层（成功 ' + succ + ' / 失败 ' + fail + '）');
  // 补充矩阵精确断言：不同灵根基准、丹毒阈值、失败熟悉上限与 85% 封顶
  const pZha70 = Laws.zhujiChanceEstimate({ rootKey: 'four', layer: 11, danZha: 70 }, 1);
  const pZha71 = Laws.zhujiChanceEstimate({ rootKey: 'four', layer: 11, danZha: 71 }, 1);
  ok(Math.abs(pZha70 - pZha71 - 0.06) < 1e-6, 'I14 丹毒阈值精确：danZha=70 不罚、71 起扣 6 个百分点');
  const f0 = Laws.zhujiChanceEstimate({ rootKey: 'four', layer: 11, danZha: 0, zhujiLedger: { fails: 0 } }, 1);
  const f2 = Laws.zhujiChanceEstimate({ rootKey: 'four', layer: 11, danZha: 0, zhujiLedger: { fails: 2 } }, 1);
  const f9 = Laws.zhujiChanceEstimate({ rootKey: 'four', layer: 11, danZha: 0, zhujiLedger: { fails: 9 } }, 1);
  ok(Math.abs(f2 - f0 - 0.04) < 1e-6 && Math.abs(f9 - f0 - 0.06) < 1e-6, 'I15 失败熟悉度每次 +2% 且 9 次也严格封顶 +6%');
  ok(Math.abs(Laws.zhujiChanceEstimate({ rootKey: 'five', layer: 11, danZha: 0 }, 1) - 0.05) < 1e-6 && Math.abs(Laws.zhujiChanceEstimate({ rootKey: 'tian', layer: 13, danZha: 0 }, 8) - 0.85) < 1e-6, 'I16 灵根分档（五灵根 5% 等）与 85% 综合封顶生效');

  // 韩立无丹不自动筑基
  const Sh = newGame(4321), hl = Sh.people.npc_hanli;
  hl.layer = 13; hl.exp = 9999; hl.yindu = null; hl.chongwan = null;
  Sh.playerUid = 'life_other';
  FRX.Engine.WorldTick.tickDaily(Sh, {});
  ok(hl.realm === '炼气' && Sref.countItem(hl, 'pill_zhuji') === 0, 'I13 韩立后台无筑基丹不凭空自动筑基（守 P2 不喂奇遇铁则）');
})();

// ==================== J. 真法宝封存权限方案 A ====================
(function () {
  const S = newGame(666);
  const me = S.people[S.playerUid];
  Sref.addItem(me, 'fabao_lvhuangjian', 1);
  me.realm = '炼气'; me.layer = 11;
  ['battle', 'refine', 'equip', 'use'].forEach(m => {
    const r = Laws.canUseItem(S, me, 'fabao_lvhuangjian', m);
    if (!( !r.ok && r.code === 'sealed_until_jiedan' && r.msg.indexOf('只可封存') >= 0 )) ok(false, 'J 拦截失败 ' + m);
  });
  ok(true, 'J1 炼气期对绿煌剑 battle/refine/equip/use 全被拦截并提示只可封存');
  ok(Laws.canUseItem(S, me, 'fabao_lvhuangjian', 'seal').ok === true, 'J2 炼气期封存绿煌剑允许');
  me.realm = '筑基'; me.layer = 0; me.subStage = '初期';
  const uR = Actions.useInvItem(S, me.inv.findIndex(x => x.id === 'fabao_lvhuangjian'));
  ok(!uR.ok && uR.code === 'sealed_until_jiedan' && uR.msg.indexOf('筑基期尚无炼化法宝之能') >= 0, 'J3 筑基测试号通过行囊使用接口尝试炼化被拒并提示原典口径');
  // 战斗舞台内拦截
  S.stage = { type: 'combat', realFoeUid: 'npc_ouyang', foeSnap: { name: '欧阳飞天', hp: 240, maxHp: 240, realm: '凡人' }, log: [], deadUid: null };
  const cR = FRX.Stages.Combat.combatChoose(S, 'fabao:fabao_lvhuangjian');
  ok(cR.ok === false && cR.code === 'sealed_until_jiedan', 'J4 斗法舞台强喂 fabao 出招指令被后端硬拦截（不占回合不扣真元）');
  S.stage = null;
  ok(Laws.canUseItem(S, me, 'fubao_sword_seal', 'battle').ok && Laws.canUseItem(S, me, 'item_feijian', 'battle').ok, 'J5 剑符（fubao）与法器（faqi）不受真法宝封存禁令误伤');
  me.realm = '结丹';
  ok(Laws.canUseItem(S, me, 'fabao_lvhuangjian', 'refine').ok === true, 'J6 结丹后绿煌剑炼化权限放行');
})();

// ==================== K. 通用信物与遗产守恒 ====================
(function () {
  const S = newGame(111);
  let threw = false;
  try { Sref.addItem(S.people[S.playerUid], 'item_shenxian_ling', 1); } catch (e) { threw = true; }
  ok(threw, 'K1 升仙令直接 addItem 仍抛错防复制');
  Sref.transferL1Item(S, 'item_shenxian_ling', 'npc_hanli', '测试转移');
  ok(S.world.shenxianLing.ownerId === 'npc_hanli', 'K2 通用 transferL1Item 与 world.shenxianLing.ownerId 指针保持同步');

  // 构造一个非玩家后台寿终死亡的 NPC（非孙药师以免与 S 冲突，直接用 newGame 的 npc_sun 但在快死前测试）
  const Sp = newGame(112);
  const sun = Sp.people.npc_sun;
  const bottleBefore = JSON.stringify(Sp.world.bottle);
  Clock.killPerson(Sp, sun, '年迈寿终');
  sun.inv.push({ id: 'item_feijian', count: 1 });
  const sr = Sref.settleCorpseRemains(Sp, sun, { ignoreActiveLoot: true });
  const grave = Sp.graves.find(g => g.personUid === sun.uid);
  ok(sr.ok && grave && grave.buriedItems.some(x => x.id === 'item_feijian') && Sref.countItem(sun, 'item_feijian') === 0, 'K3 非搜身死亡普通遗物归入墓碑 buriedItems 且原背包移除不复制');
  ok(Sref.countItem(sun, 'book_sun_notes') === 1, 'K4 孙药师手批《炮炙札记》保留原获取渠道不被埋入墓碑');
  ok(JSON.stringify(Sp.world.bottle) === bottleBefore, 'K5 遗产结算绝不触碰小绿瓶账本');
})();

// ==================== L. 外部复审阻断回归：筑基闭关非死亡剧情中断 ====================
(function () {
  const Si = newGame(7771), pi = Si.people[Si.playerUid];
  const mi = Si.people.npc_mo;
  ok(mi && !mi.dead, 'L0a 前置墨大夫在世可触发命运钩子');
  pi.location = 'shenshou'; pi.realm = '炼气'; pi.layer = 13; pi.subStage = '圆满'; pi.exp = 4000; pi.danZha = 10; pi.hp = pi.maxHp;
  pi.chongwan = { deadlineDay: Si.day + 60 }; Si.world.moStage = 'chongwan_taken'; Si.world.moAntidoteDeferUntil = 0;
  Sref.grantZhujiPill(Si, pi, 8, 'sect_grant');
  const day0 = Si.day, zhaBefore = pi.danZha;
  const rInt = Laws.attemptZhuji(Si, pi, 8);
  ok(rInt.ok === false && rInt.interrupted === true && !rInt.dead, 'L1a 闭关第 1 天触发墨大夫摊牌舞台（非死亡中断），attemptZhuji 返回 interrupted 而非提前掷骰');
  ok(Si.day - day0 === rInt.daysPassed && rInt.daysPassed < 90, 'L1b 时钟只推进了实际经过的 ' + rInt.daysPassed + ' 天（<90 天），未空跑满三月');
  ok(pi.realm === '炼气' && pi.layer === 13 && !pi.dead, 'L1c 中断后绝不变筑基、不掉层、不爆体');
  ok(pi.zhujiLedger.fails === 0 && pi.zhujiLedger.attempts === 1 && pi.danZha <= zhaBefore, 'L1d 中断不记冲关失败熟悉度、不叠失败反震丹毒（attempts 如实记开炉 1 次）');
  ok(Sref.countItem(pi, 'pill_zhuji') === 0 && pi.zhujiLedger.sect_grant.got - pi.zhujiLedger.sect_grant.used === 0, 'L1e 已服下 8 粒筑基丹药力散逸不白嫖返还，批次扣减恒等式保持');
  ok(!!Si.stage, 'L1f 墨大夫摊牌剧情舞台 S.stage 正常保留建立，未被筑基结算覆盖');

  // L2 紧接上述未了结舞台，二次发起冲关被前置拦截（防 stage 期间 checkPlayerFateHook 空窗导致 90 天白跑）
  Sref.grantZhujiPill(Si, pi, 5, 'sect_grant');
  const dayBefore2 = Si.day;
  const rStage = Laws.attemptZhuji(Si, pi, 5);
  ok(!rStage.ok && !rStage.interrupted && Si.day === dayBefore2 && Sref.countItem(pi, 'pill_zhuji') === 5, 'L2 S.stage 未了结时引擎层前置拒绝冲关：0 耗时、0 扣丹、不依赖 UI 遮挡');

  // L3 stopFn 自定义中断同样被拦截（引擎通用防中断边界）
  const Si3 = newGame(7773), pi3 = Si3.people[Si3.playerUid];
  pi3.location = 'wuli'; pi3.realm = '炼气'; pi3.layer = 11; pi3.danZha = 5;
  Sref.grantZhujiPill(Si3, pi3, 3, 'sect_grant');
  const origAdv = Clock.advanceDays;
  Clock.advanceDays = (S, n, opts) => {
    const target = S.day + 12;
    return origAdv(S, n, Object.assign({}, opts, { stopFn: (S2) => (S2.day >= target ? '临时断路测试中断' : null) }));
  };
  try {
    const rStop = Laws.attemptZhuji(Si3, pi3, 3);
    ok(rStop.interrupted === true && rStop.daysPassed === 12 && pi3.realm === '炼气' && pi3.layer === 11, 'L3 advanceDays 被 stopFn 在第 12 天打断时同样中止冲关不掷骰、不改境界');
  } finally {
    Clock.advanceDays = origAdv;
  }
})();

console.log(`[OK] v0.9.1 中层意图、六件套、筑基与真法宝权限专项验收全部通过，共 ${passCount} 项断言。`);
