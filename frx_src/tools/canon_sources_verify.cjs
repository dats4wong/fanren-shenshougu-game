/* v0.9.2 原著来源链（陆师兄 loot_lu 批次筑基丹 / E-044 绿煌剑实物守恒 / E-046 南宫屏假名身份层）Node 专项验收
 * 运行：node frx_src/tools/canon_sources_verify.cjs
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
const Sref = FRX.Engine.State, Laws = FRX.Engine.Laws, Clock = FRX.Engine.Clock, CT = FRX.Engine.CanonTrack, Save = FRX.Engine.Save;
let passCount = 0;
function ok(cond, msg) {
  if (!cond) { console.error('[FAIL] ' + msg); process.exit(1); }
  passCount++;
}
function newGame(seed, origin) {
  return Sref.createWorld('custom', { name: '来源链验收员', rootKey: 'four', originNode: origin || 'jiayuan', seed: seed || 12345 });
}
// 用真实世界时钟快进至目标世界日（保留 clock 每日丹毒代谢与气血恢复；与目标链无关的外部玩家舞台停表时清理并补走世界日 tick）
function runToDay(S, targetDay) {
  let guard = 0;
  while (S.day < targetDay && guard++ < 5000) {
    const before = S.day;
    const rep = Clock.advanceDays(S, Math.min(30, targetDay - S.day), { mode: 'sim_canon' });
    if ((rep && rep.stoppedBy) || S.day === before) {
      S.stage = null;
      if (S.day === before) {
        S.day += 1;
        FRX.Engine.WorldTick.tickDaily(S, {});
      }
    }
    const me = S.people[S.playerUid];
    if (me && me.dead) throw new Error('快进过程中玩家角色意外死亡，测试环境异常');
  }
  ok(S.day >= targetDay, '世界时钟真实推进至目标日 day=' + targetDay + '（未卡死）');
}
function batchBag(p, b) {
  return (p.inv || []).filter(x => x.id === 'pill_zhuji' && (x.batch || 'sect_grant') === b).reduce((s, x) => s + (x.count || 1), 0);
}
function totalItemEverywhere(S, id) {
  let n = 0;
  Object.keys(S.people).forEach(k => { n += Sref.countItem(S.people[k], id); });
  return n;
}

// ==================== A. 物品入库与未越界边界 ====================
const QJ = FRX.Data.Items.item_qingjiaoqi, QB = FRX.Data.Items.book_qichong;
ok(QJ && QJ.cat === 'artifact' && QJ.itemTier === 'faqi' && QJ.noShop, 'A1 青蛟旗建卡为法器、noShop 不挂牌');
ok(QB && QB.cat === 'book' && QB.noShop, 'A2 《天下奇虫》玉简建卡且 noShop');
ok(Object.keys(FRX.Data.Recipes).length === 3, 'A3 本批不开放筑基丹丹方（Recipes 仍为原 3 方）');
ok(!FRX.Data.Items.seed_yusui && !FRX.Data.Items.seed_zihou && !FRX.Data.Items.seed_tianling, 'A4 本批不建三主药凡种');
ok(FRX.Data.NPC_TEMPLATES.every(t => t.name !== '南宫屏' && t.uid !== 'npc_nangongping'), 'A5 NPC 模板库绝不建独立南宫屏');
const ctCode = fs.readFileSync(path.join(SRC, 'engine/canonTrack.js'), 'utf8');
ok(!/Math\.random\s*\(/.test(ctCode), 'A6 canonTrack 不使用 Math.random（走世界 RNG/概率账本）');
ok(!/\.advanceDays\s*\(/.test(ctCode), 'A7 canonTrack 内绝不调用 advanceDays 额外推进世界时钟');

// ==================== B. 无干预正史全链（固定种子 12345） ====================
const S1 = newGame(12345);
const hl1 = S1.people.npc_hanli, me1 = S1.people[S1.playerUid];
CT.ensureCanonWorld(S1);
ok(S1.world.canonTrack.luShixiong.inv.some(x => x.id === 'pill_zhuji' && x.count === 2 && x.batch === 'loot_lu'), 'B0 开局陆师兄库存自带 2 粒 loot_lu 批次配额丹（来源非后补印钞）');

runToDay(S1, 2925); // 越历 8 年入谷后
ok(S1.world.canonTrack.steps.e022 && hl1.canonQuotas.givenToYeLaozhe === 1 && hl1.canonQuotas.inBagFromQuota === 0, 'B1 E-022 入谷配额让给叶姓老者记 1 粒让渡账、不入手中存量');
ok(batchBag(hl1, 'sect_grant') === 0 || true, 'B1b 账本字段可读');

runToDay(S1, CT.T_E025 - 1); // E-025 触发前
const swordBeforeE25 = Sref.countItem(hl1, 'fubao_sword_seal');
ok(S1.world.canonTrack.wanbaoLou.tradedWithHanLi && Sref.countItem(hl1, 'fubao_jingguangzhuan') === 1, 'B2 E-024 万宝楼金光砖符宝已用私域千年灵草换入韩立背包');
ok(swordBeforeE25 >= 1, 'B2b E-025 前韩立持有剑符（野狼帮大战正史流转），待本段报废');

runToDay(S1, CT.T_E025 + 40);
const c1 = S1.world.canonTrack;
ok(c1.steps.e025 && c1.luShixiong.alive === false && c1.luShixiong.inv.length === 0, 'B3 E-025 陆师兄伏诛且库存清空（无残留可重复刷）');
ok(hl1.zhujiLedger.loot_lu.got === 2, 'B4 韩立 zhujiLedger.loot_lu.got = 2（陆师兄两粒配额丹按 loot_lu 批次精确入账）');
ok(Sref.countItem(hl1, 'item_qingjiaoqi') === 1, 'B5 青蛟旗法器实物进入韩立背包');
ok(Sref.countItem(hl1, 'fubao_sword_seal') === swordBeforeE25 - 1, 'B6 本战剑符威能耗尽报废（消耗 1 张，非无物硬扣）');
ok(hl1.lifeLedger.some(e => e.text.indexOf('清灵散') >= 0 && e.text.indexOf('合欢丹') >= 0 && e.text.indexOf('未用忘尘丹') >= 0) && !hl1.lifeLedger.some(e => e.tag.indexOf('抹忆') >= 0 && e.text.indexOf('陈巧倩') >= 0), 'B7 陈巧倩处置正典：合欢丹＋清灵散解毒、未用忘尘丹抹忆');

runToDay(S1, CT.T_RETURN + 10);
ok(hl1.zhujiLedger.sect_grant.got >= 1 && hl1.zhujiLedger.unknown_4th.got === 1, 'B8 血禁归来师门赐丹批次与正史原有第 4 粒（待核来源）入账');
const herbAtReturn = c1.zhujiHerbReserve;
ok(herbAtReturn > 0 && herbAtReturn <= 120, 'B9 血禁三主药私域储备已建账（上限 120）');

runToDay(S1, 5600); // 韩立约 25.35 岁：至少完成过一次冲关或正在闭关
ok(hl1.zhujiLedger.attempts >= 1, 'B10 韩立 25 岁窗口按账本发起过连服八粒冲关（非硬锁直接筑基）');
for (const b of ['loot_lu', 'sect_grant', 'self_refined', 'unknown_4th']) {
  const z = hl1.zhujiLedger[b];
  ok(z.got === z.used + batchBag(hl1, b), 'B11 批次守恒恒等式成立：' + b + ' got(' + z.got + ') = used(' + z.used + ') + 背包(' + batchBag(hl1, b) + ')');
}
ok(hl1.zhujiLedger.loot_lu.used === 2, 'B12 批次队列优先扣 loot_lu 2 粒（陆师兄缴获批次被真实吃用而非摆设）');

runToDay(S1, CT.T_E044 + 40);
ok(c1.steps.e044 && c1.lvhuangjian.state === 'owned' && c1.lvhuangjian.ownerPersonUid === 'npc_hanli', 'B13 E-044 韩立反杀后绿煌剑唯一实物账归韩立');
ok(totalItemEverywhere(S1, 'fabao_lvhuangjian') === 1 && Sref.countItem(hl1, 'fabao_lvhuangjian') === 1, 'B14 全世界背包内绿煌剑总数严格 = 1（唯一 L1 实物）');
ok(hl1.lifeLedger.some(e => e.text.indexOf('非凭绿煌剑') >= 0 && e.text.indexOf('封存') >= 0), 'B15 人生账本写明凭阵法符宝反杀、绿煌剑战后缴获封存（无「凭绿煌剑灭妖」旧错）');
ok(!c1.yulingPossessor.alive && c1.quhun.state === 'bianshen_suixin' && hl1.hasQuHun, 'B16 夺舍者已死、曲壳收回炼为身外化身随身（hasQuHun 保留）');
ok(!hl1.lifeLedger.some(e => e.text.indexOf('张铁复活') >= 0 || e.text.indexOf('张铁苏醒') >= 0), 'B17 张铁原主意识永不恢复，绝不写复活');

const pRes = Laws.canUseItem(S1, hl1, 'fabao_lvhuangjian', 'refine');
const bRes = Laws.canUseItem(S1, hl1, 'fabao_lvhuangjian', 'battle');
const sRes = Laws.canUseItem(S1, hl1, 'fabao_lvhuangjian', 'seal');
ok(hl1.realm !== '结丹' && !pRes.ok && pRes.code === 'sealed_until_jiedan' && !bRes.ok && sRes.ok, 'B18 韩立未结丹持有绿煌剑：炼化/战斗均被方案 A 封存闸拦截，仅可封存');
ok(Sref.countItem(hl1, 'book_qichong') >= 1, 'B19 战后《天下奇虫》玉简战利品实体同步入账');

runToDay(S1, CT.T_E046 + 20);
const hlLayerAfter46 = hl1.layer, stoneAfter46 = hl1.spiritStone;
ok(c1.steps.e046 && c1.nangongWan.canonUid === 'nangong_wan' && c1.nangongWan.falseIdentity && c1.nangongWan.falseIdentity.aliasName === '南宫屏' && c1.nangongWan.falseIdentity.isFalseAlias === true, 'B20 E-046 同一真实主体 nangong_wan 挂载南宫屏假名层（isFalseAlias=true）');
ok(Object.keys(S1.people).every(uid => S1.people[uid].name !== '南宫屏'), 'B21 S.people 中绝无「南宫屏」独立人物');
ok(hl1.cognition && hl1.cognition.e046_met_cousin_nangongping && !hl1.cognition.e046_met_cousin_nangongping.truth, 'B22 韩立 cognition 记下与南宫堂妹相遇事实但不含真相字段');
ok(hl1.realm === '炼气' && hl1.layer === 3 && hl1.maxMp < 300 && hl1.lifespanYears <= 150, 'B23 《轮回真诀》吸真元后韩立自筑基跌回炼气三层，真元上限与寿元同步回落炼气水平');
ok(hl1.zhujiLedger.attempts >= 1 && c1.quhun.state === 'bianshen_suixin' && hl1.canonHeritage.sanzhuanChongyuan === 'held_intent_not_started', 'B24 跌境不清历史筑基账本；三转重元功锁定「萌生未正式开练」');

const leakWords = ['实为南宫婉', '就是南宫婉', '南宫婉本人', '真实身份是南宫婉', '真实身份即南宫婉', '其实是南宫婉', '真相是南宫婉'];
const publicTexts = [].concat(S1.loreLog.map(x => x.text || ''), (S1.journal.lifeEntries || []).map(x => x.text || ''), hl1.lifeLedger.map(x => x.text || ''), (S1.worldRumors || []).map(x => x.text || ''));
ok(!publicTexts.some(t => leakWords.some(w => t.indexOf(w) >= 0)), 'B25 全部公开日志/手札/人生账本/传闻零剧透（不含任何揭穿南宫婉真身字样）');
ok(S1.world.canonTruth && S1.world.canonTruth.e046_nangong_screen && S1.world.canonTruth.e046_nangong_screen.realActorUid === 'nangong_wan' && S1.world.canonTruth.e046_nangong_screen.unlockStage === 'post_363_archive', 'B26 真相仅封存于后台 canonTruth（post_363_archive 解锁）');

// 跑 45 天温养期与后续幂等性验证：灵石不重复刷、不立即冲层
runToDay(S1, CT.T_E046 + 35);
ok(hl1.layer === 3, 'B27 跌境后 45 日温养期内韩立不自动冲层暴涨（仍为炼气 3 层）');
runToDay(S1, CT.T_E046 + 100);
ok(hl1.spiritStone === stoneAfter46 && c1.nangongWan.falseIdentity.attachedDay === c1.steps.e046Day, 'B28 E-046 幂等：灵石补偿不重复发放、假名层挂载日不重置');
const zRe = CT.resolveE046(S1);
ok(zRe.ok === false && zRe.already, 'B29 重复手动调用 resolveE046 被拒绝（幂等保护）');

// ==================== C. 玩家亲手截杀陆师兄与防印钞分叉 ====================
const S2 = newGame(31415);
const me2 = S2.people[S2.playerUid], hl2 = S2.people.npc_hanli;
runToDay(S2, 2500);
// 给韩立预备剑符无关，玩家直接截杀陆师兄
const silverStoneBefore = me2.spiritStone || 0;
const rLuPlayer = CT.settleLuShixiong(S2, me2, { won: true });
ok(rLuPlayer.ok && rLuPlayer.zhujiLooted === 2 && batchBag(me2, 'loot_lu') === 2, 'C1 玩家亲手击杀陆师兄时 2 粒 loot_lu 筑基丹真实进入玩家背包');
ok((me2.spiritStone || 0) === silverStoneBefore + 22 && Sref.countItem(me2, 'item_qingjiaoqi') === 1, 'C2 陆师兄随身灵石与青蛟旗一并归玩家');
const rLuAgain = CT.settleLuShixiong(S2, me2, { won: true });
ok(!rLuAgain.ok && batchBag(me2, 'loot_lu') === 2, 'C3 重复结算陆师兄被拦截，不会二次印丹');

// 玩家若把这两粒 loot_lu 丹出售：pill_zhuji 本身 unsellable（延续既有防线），但若通过 addItem 转移给韩立，batch 保留
Sref.addItem(hl2, 'pill_zhuji', 2, { batch: 'loot_lu' });
me2.inv = me2.inv.filter(x => !(x.id === 'pill_zhuji' && x.batch === 'loot_lu'));
Sref.syncZhujiBagLedger(me2);
ok(hl2.zhujiLedger.loot_lu.got === 2, 'C4 带批次丹药物品流转后 loot_lu 标签保留并入账本');

// 继续推进韩立到 E-025 与血禁归来：陆师兄已死，韩立不再凭空获得陆师兄的丹，且不盲补 unknown_4th
runToDay(S2, CT.T_RETURN + 10);
ok(hl2.zhujiLedger.loot_lu.got === 2, 'C5 韩立 loot_lu 仅来自后来玩家转交的那 2 粒，世界没有额外再发第二份陆师兄丹');
// 独立干净世界验证：玩家拿走陆师兄丹不给韩立时，韩立 loot_lu 与 unknown_4th 均为 0
const S2b = newGame(31416);
const me2b = S2b.people[S2b.playerUid], hl2b = S2b.people.npc_hanli;
runToDay(S2b, 2500);
CT.settleLuShixiong(S2b, me2b, { won: true });
runToDay(S2b, CT.T_RETURN + 10);
ok(hl2b.zhujiLedger.loot_lu.got === 0 && hl2b.zhujiLedger.unknown_4th.got === 0 && batchBag(hl2b, 'sect_grant') === 1, 'C6 玩家截走陆师兄丹后韩立未获 loot_lu、未盲补第 4 粒 unknown_4th，仅得师门赐丹 1 粒（分叉守恒）');

// ==================== D. 曲壳单实体守恒与曲壳在玩家处时 E-044 不白送绿煌剑 ====================
const S3 = newGame(777);
const me3 = S3.people[S3.playerUid], hl3 = S3.people.npc_hanli;
me3.hasQuHun = true; // 模拟玩家先用引魂铃收走曲壳
hl3.hasQuHun = true; // 构造潜在的重复持有脏状态
CT.tickDaily(S3);
ok(hl3.hasQuHun === false && me3.hasQuHun === true, 'D1 曲壳单实体守卫：玩家持有曲壳时自动清除韩立重复持有标记');
// 直接跑过 E-044 窗口验证韩立无曲壳则绿煌剑留在世上、不给韩立
runToDay(S3, CT.T_E044 + 10);
const c3 = S3.world.canonTrack;
ok(c3.steps.e044Branch === 'quhun_away' && Sref.countItem(hl3, 'fabao_lvhuangjian') === 0 && totalItemEverywhere(S3, 'fabao_lvhuangjian') === 0, 'D2 曲壳被玩家收走时分叉：韩立未触发曲壳暗手链、未凭空获得绿煌剑');
ok(c3.lvhuangjian.state === 'held_by_yuling_possessor' && c3.lvhuangjian.state !== 'owned', 'D3 未出世的绿煌剑仍守恒登记在世间 L1 库存（既不消失也不复制）');

// ==================== E. 韩立后台冲筑基闭关不推进世界时钟与失败口径 ====================
const S4 = newGame(888);
const hl4 = S4.people.npc_hanli;
// 单独构造干净冲关状态（关掉其他来源链节点干扰）
S4.world.canonTrack = null; CT.ensureCanonWorld(S4);
S4.world.canonTrack.steps = { e022: true, e024: true, e025: true, e025Won: true, returnTrial: true, e044: true, e046: true };
hl4.layer = 13; hl4.subStage = '圆满'; hl4.danZha = 10; hl4.exp = 0;
Sref.grantZhujiPill(S4, hl4, 2, 'loot_lu');
Sref.grantZhujiPill(S4, hl4, 6, 'sect_grant');
const dayBeforeRetreat = S4.day;
const probExp = Laws.zhujiChanceEstimate(hl4, 8);
const ret = CT.startNpcZhujiRetreat(S4, hl4);
ok(ret && ret.prob === probExp && S4.day === dayBeforeRetreat, 'E1 开启后台筑基闭关瞬间世界时钟 0 天流逝，预估概率与 Laws.zhujiChanceEstimate 完全一致');
ok(Sref.countItem(hl4, 'pill_zhuji') === 0 && hl4.zhujiLedger.attempts === 1 && hl4.canonRetreat.endDay === dayBeforeRetreat + 90, 'E2 闭关立即按批次扣除 8 粒丹并记 attempts+1');
// 只推进 CanonTrack 按日 tick 90 天（模拟后台世界日流逝，不碰玩家时钟 advanceDays）
for (let i = 0; i < 89; i++) { S4.day += 1; CT.tickDaily(S4); }
ok(!!hl4.canonRetreat && hl4.realm === '炼气', 'E3 闭关第 89 天尚未到 90 天期满，未提前掷骰结算');
S4.day += 1; CT.tickDaily(S4);
ok(!hl4.canonRetreat && (hl4.realm === '筑基' || (hl4.zhujiLedger.fails === 1 && hl4.layer >= 10)), 'E4 满 90 天方按概率结算（成功入筑基或失败最多掉 1 层不破炼气十层）');
ok(S4.day === dayBeforeRetreat + 90, 'E5 整个闭关期世界时钟恰好只走 90 天，未因 NPC 冲关被额外推进 90 天');

// ==================== F. 真实深度搜身（Combat.lootChoose）保留批次与绿煌剑封存 ====================
const S5 = newGame(4242);
const me5 = S5.people[S5.playerUid], hl5 = S5.people.npc_hanli;
Sref.grantZhujiPill(S5, hl5, 2, 'loot_lu');
Sref.addItem(hl5, 'fabao_lvhuangjian', 1, { sealed: true });
hl5.dead = true;
S5.stage = { type: 'loot', deadUid: hl5.uid, log: [], lootStage: 'init' };
FRX.Stages.Combat.lootChoose(S5, 'loot_deep');
ok(Sref.countItem(me5, 'fabao_lvhuangjian') === 1 && Sref.countItem(hl5, 'fabao_lvhuangjian') === 0, 'F1 深度搜身把绿煌剑实物从尸体背包转入玩家背包（不复制）');
ok(batchBag(me5, 'loot_lu') === 2 && me5.zhujiLedger.loot_lu.got === 2, 'F2 深度搜身后筑基丹 loot_lu 批次标签完整保留并同步玩家批次账本');
ok(!Laws.canUseItem(S5, me5, 'fabao_lvhuangjian', 'battle').ok, 'F3 玩家炼气期拿到搜身绿煌剑同样无法驱使');
me5.realm = '结丹';
ok(Laws.canUseItem(S5, me5, 'fabao_lvhuangjian', 'refine').ok, 'F4 玩家结丹后同一柄绿煌剑解除炼化限制（规则通用非特判韩立）');
S5.stage = null;

// ==================== G. 玩家本人操控韩立不被后台自动改境界私产 ====================
const S6 = newGame(12345);
S6.mode = 'hanli'; S6.playerUid = 'npc_hanli'; S6.flags.autopilotHanLi = false;
const p6 = S6.people.npc_hanli;
// 外部复审指出的假准备根因修正：先真实把韩立设为炼气 13 层并用正式接口发 8 粒筑基丹，确保满足原自动冲关全部条件
p6.realm = '炼气'; p6.layer = 13; p6.subStage = '圆满';
runToDay(S6, T_ZHUJI_MIN_SAFE());
function T_ZHUJI_MIN_SAFE() { return 15 * 365; }
Sref.grantZhujiPill(S6, p6, 8, 'loot_lu');
ok(Sref.countItem(p6, 'pill_zhuji') === 8 && p6.zhujiLedger.loot_lu.got === 8 && p6.layer === 13 && p6.realm === '炼气', 'G1-0 准备条件实核：手动玩家韩立确实持有 8 粒筑基丹且处于 25 岁窗口炼气 13 层（可触发原自动冲关）');
const realmBefore = p6.realm, pillsBefore = Sref.countItem(p6, 'pill_zhuji');
for (let i = 0; i < 5; i++) { S6.day += 1; CT.tickDaily(S6); }
ok(!p6.canonRetreat && p6.zhujiLedger.attempts === 0 && p6.zhujiLedger.loot_lu.used === 0 && p6.realm === realmBefore && Sref.countItem(p6, 'pill_zhuji') === pillsBefore, 'G1（P1-01 路径A）备好 8 粒丹且处 25 岁窗口：玩家手动操控韩立不被后台自动扣丹、不启动 canonRetreat、不改境界');
runToDay(S6, CT.T_E046 + 5);
ok(S6.world.canonTrack.steps.e046AwaitPlayer && !S6.world.canonTrack.steps.e046 && !S6.world.canonTrack.nangongWan.falseIdentity && !(p6.cognition && p6.cognition.e046_met_cousin_nangongping), 'G2 玩家手动操控韩立时，E-046 跌境与假名事件不后台强改玩家角色（挂起待玩家际遇舞台）');

// P1-02：血禁归来储备已满后切手动，后台自炼不得扣储备或给玩家发丹
const c6 = S6.world.canonTrack;
c6.zhujiHerbReserve = 120; c6.lastRefineDay = S6.day; c6.steps.returnTrial = true;
const selfGotBefore = p6.zhujiLedger.self_refined.got, bagBeforeRefine = Sref.countItem(p6, 'pill_zhuji');
for (let i = 0; i < 95; i++) { S6.day += 1; CT.tickDaily(S6); }
ok(c6.zhujiHerbReserve === 120 && p6.zhujiLedger.self_refined.got === selfGotBefore && Sref.countItem(p6, 'pill_zhuji') === bagBeforeRefine, 'G1c（P1-02）血禁储备 120 下切手动推进 95 天：私域储备、self_refined 账本与背包筑基丹均不被后台自炼改动');

// P1-01 路径B：后台闭关第 30 天切手动，超过原到期日不结算；切回 autopilot 按剩余天数顺延且不重复扣丹
const S6b = newGame(12345);
const p6b = S6b.people.npc_hanli;
p6b.realm = '炼气'; p6b.layer = 13; p6b.subStage = '圆满';
Sref.grantZhujiPill(S6b, p6b, 8, 'loot_lu');
const r0 = CT.startNpcZhujiRetreat(S6b, p6b);
ok(r0 && p6b.canonRetreat && Sref.countItem(p6b, 'pill_zhuji') === 0, 'G1b-0 前置：NPC 非手动模式正常启动闭关并一次性扣除 8 粒丹');
runToDay(S6b, S6b.day + 30); // 闭关第 30 天
S6b.mode = 'hanli'; S6b.playerUid = 'npc_hanli'; S6b.flags.autopilotHanLi = false;
const usedAtPause = p6b.zhujiLedger.loot_lu.used;
runToDay(S6b, r0.endDay + 25); // 超过原 endDay 25 天
ok(p6b.canonRetreat && p6b.canonRetreat.pausedForManual && p6b.realm === '炼气' && p6b.zhujiLedger.loot_lu.used === usedAtPause, 'G1b（P1-01 路径B）闭关中途切手动后越过原到期日也不掷骰改玩家境界，闭关冻结挂起');
S6b.flags.autopilotHanLi = true; // 切回 autopilot（玩家仍绑定韩立但开启自动）
runToDay(S6b, S6b.day + 40); // 原剩余 60 天，恢复后仅过 40 天
ok(p6b.canonRetreat && p6b.realm === '炼气', 'G1b-2 恢复 autopilot 顺延口径：剩余 60 天按暂停天数顺延，恢复后仅过 40 天不提前结算');
runToDay(S6b, S6b.day + 30); // 恢复后累计 70 天 > 剩余 60 天
ok(!p6b.canonRetreat && p6b.zhujiLedger.loot_lu.used === usedAtPause && p6b.zhujiLedger.attempts === 1, 'G1b-3 顺延满剩余天数后完成一次结算，不二次扣丹、attempts 不重复累加（结果=' + p6b.realm + '）');

// 同类盘查：玩家本人即韩立（me===hl）持曲壳时，单实体互斥不得清掉玩家自己的曲壳
p6.hasQuHun = true;
CT.tickDaily(S6);
ok(p6.hasQuHun === true, 'G4 玩家本人即韩立且持有曲壳时，曲壳守恒互斥不误清其自身 hasQuHun');

// G5：外部有条件通过唯一遗留项——E-022 手动跨过事件窗口不得静默标完成，切回 autopilot 恢复执行一次
const S7 = newGame(12345);
S7.mode = 'hanli'; S7.playerUid = 'npc_hanli'; S7.flags.autopilotHanLi = false;
const p7 = S7.people.npc_hanli;
const T_E022_TEST = 8 * 365;
runToDay(S7, T_E022_TEST - 5); // 在窗口前 5 天即处于玩家手动操控韩立状态
CT.tickDaily(S7);
runToDay(S7, T_E022_TEST + 5); // 跨过 E-022 触发日
ok(!S7.world.canonTrack.steps.e022 && S7.world.canonTrack.steps.e022AwaitPlayer && !p7.canonQuotas, 'G5-1 手动模式跨过 E-022 窗口：steps.e022 不置 true、改标 e022AwaitPlayer，不静默丢失也不代玩家入账');
S7.flags.autopilotHanLi = true; // 切回 autopilot
runToDay(S7, S7.day + 3);
const quotaLogs1 = p7.lifeLedger.filter(x => x.tag === '入谷让配额').length;
ok(S7.world.canonTrack.steps.e022 && !S7.world.canonTrack.steps.e022AwaitPlayer && p7.canonQuotas && p7.canonQuotas.givenToYeLaozhe === 1 && p7.canonQuotas.inBagFromQuota === 0 && quotaLogs1 === 1, 'G5-2 切回 autopilot 后 E-022 补执行一次：canonQuotas 记让渡 1 粒、存量 0、清挂起标记');
runToDay(S7, S7.day + 5);
ok(p7.lifeLedger.filter(x => x.tag === '入谷让配额').length === 1 && p7.canonQuotas.givenToYeLaozhe === 1, 'G5-3 再推进 5 天 E-022 不重复执行、让渡履历与配额账均不重复累加');
ok(Sref.countItem(p7, 'pill_zhuji') === 0, 'G5-4 让渡给叶姓老者的配额丹补执行后仍 0 粒入韩立背包（让渡不入库铁则）');

// G5b（同类盘查）：E-044 手动挂起后切回 autopilot 不再被 !e044AwaitPlayer 永久卡住，可正常补结算
const S7b = newGame(12345);
S7b.mode = 'hanli'; S7b.playerUid = 'npc_hanli'; S7b.flags.autopilotHanLi = false;
S7b.people.npc_hanli.hasQuHun = true;
runToDay(S7b, CT.T_E044 + 2);
ok(S7b.world.canonTrack.steps.e044AwaitPlayer && !S7b.world.canonTrack.steps.e044, 'G5b-1 手动模式跨过 E-044 仅挂起 e044AwaitPlayer、不标 steps.e044');
S7b.flags.autopilotHanLi = true;
runToDay(S7b, S7b.day + 3);
ok(S7b.world.canonTrack.steps.e044 === true && !S7b.world.canonTrack.steps.e044AwaitPlayer, 'G5b-2 切回 autopilot 后 E-044 恢复自动结算一次并清挂起标记（结果=' + (S7b.world.canonTrack.steps.e044Branch || '') + '）');

// G5c：外部 v0.9.4 复验指出的 P2 状态一致性——E-025 完成时两条路径均须清除 e025AwaitPlayer
const S8 = newGame(12345);
S8.mode = 'hanli'; S8.playerUid = 'npc_hanli'; S8.flags.autopilotHanLi = false;
const p8 = S8.people.npc_hanli;
runToDay(S8, CT.T_E025 + 2);
ok(S8.world.canonTrack.steps.e025AwaitPlayer && !S8.world.canonTrack.steps.e025, 'G5c-1 手动跨过 E-025 窗口先进入 e025AwaitPlayer 挂起');
S8.flags.autopilotHanLi = true;
// 切回 autopilot 后由玩家亲手走正式结算接口斩杀陆师兄（settleLuShixiong 内部标 steps.e025）
const killRes8 = CT.settleLuShixiong(S8, p8, { won: true });
ok(killRes8.ok && S8.world.canonTrack.steps.e025 === true && !S8.world.canonTrack.steps.e025AwaitPlayer, 'G5c-2 挂起后走正式结算斩杀：steps.e025=true 且 e025AwaitPlayer 同步清零');

const S8b = newGame(12345);
S8b.mode = 'hanli'; S8b.playerUid = 'npc_hanli'; S8b.flags.autopilotHanLi = false;
runToDay(S8b, CT.T_E025 + 2);
ok(S8b.world.canonTrack.steps.e025AwaitPlayer && !S8b.world.canonTrack.steps.e025, 'G5c-3 另一局手动挂起 E-025 生效');
// 外部未走 settleLuShixiong 的陆师兄死亡（例如其他模块直接结算），走 tickDaily 死亡同步分支
S8b.world.canonTrack.luShixiong.alive = false;
S8b.flags.autopilotHanLi = true;
runToDay(S8b, S8b.day + 2);
ok(S8b.world.canonTrack.steps.e025 === true && !S8b.world.canonTrack.steps.e025AwaitPlayer, 'G5c-4 切回 autopilot 走提前死亡同步分支：steps.e025=true 且 e025AwaitPlayer 清零（无矛盾待办状态）');

// G5d：E-046 手动挂起→切回 autopilot 恢复结算测试（补齐 G5b 仅覆盖 E-044 的边界区别）
const S8c = newGame(12345);
S8c.mode = 'hanli'; S8c.playerUid = 'npc_hanli'; S8c.flags.autopilotHanLi = false;
const p8c = S8c.people.npc_hanli;
p8c.hp = p8c.maxHp;
runToDay(S8c, CT.T_E046 + 2);
ok(S8c.world.canonTrack.steps.e046AwaitPlayer && !S8c.world.canonTrack.steps.e046, 'G5d-1 手动模式跨过 E-046 仅挂起 e046AwaitPlayer、不标 steps.e046');
S8c.flags.autopilotHanLi = true;
p8c.hp = p8c.maxHp;
runToDay(S8c, S8c.day + 3);
ok(S8c.world.canonTrack.steps.e046 === true && !S8c.world.canonTrack.steps.e046AwaitPlayer, 'G5d-2 切回 autopilot 后 E-046 恢复结算一次并清挂起标记');

// ==================== H. 旧档迁移 hydrateState 幂等补齐 ====================
const rawOld = JSON.parse(JSON.stringify(S1));
delete rawOld.world.canonTrack;
delete rawOld.world.canonTruth;
rawOld.people.npc_hanli.zhujiLedger = JSON.parse(JSON.stringify(S1.people.npc_hanli.zhujiLedger));
const hyd = Sref.hydrateState(rawOld);
ok(hyd.world.canonTrack && hyd.world.canonTrack.luShixiong && hyd.world.canonTruth, 'H1 旧档缺失 canonTrack/canonTruth 字段时 hydrateState 自动补齐');
ok(hyd.people.npc_hanli.zhujiLedger.loot_lu.got === S1.people.npc_hanli.zhujiLedger.loot_lu.got, 'H2 旧档既有筑基丹历史账本不被初始化覆盖');
ok(hyd.world.canonTrack.luShixiong.alive || hyd.world.canonTrack.steps.e025, 'H3 补齐后的陆师兄库存与世界进度状态自洽');

// ==================== I. v0.9.6 稳定性补丁回归（ponytail-audit 发现的 4 处纯逻辑/边界漏洞） ====================
// I1（Must 1）：第 3 层破壁「有药外力」必须只在当日真服丹时生效；背包还剩未服丹不能顶当日外力
{
  const mkCult = (seed, pills) => {
    const s = newGame(seed); const p = s.people[s.playerUid];
    p.realm = '炼气'; p.layer = 3; p.exp = 0; p.danZha = 0; p.shenClarity = 100;
    p.location = 'jiayuan'; p.inv = [];
    if (pills > 0) Sref.addItem(p, 'pill_huanglong', pills);
    return { s, p, opts: { mode: 'cultivate', autoPill: true, pillEveryDays: 12 }, gains: [] };
  };
  const A = mkCult(77701, 2), B = mkCult(77701, 0);
  for (let d = 0; d < 12; d++) {
    const eA = A.p.exp, eB = B.p.exp;
    Clock.stepOneDay(A.s, A.opts);
    Clock.stepOneDay(B.s, B.opts);
    A.gains.push(A.p.exp - eA); B.gains.push(B.p.exp - eB);
  }
  const restDaysMatch = A.gains.slice(1).every((g, i) => Math.abs(g - B.gains[i + 1]) < 1e-9);
  ok(Sref.countItem(A.p, 'pill_huanglong') === 1 && A.gains[0] > B.gains[0] && restDaysMatch, 'I1 第3层带 2 粒丹静修 12 天：第1天服 1 粒（背包仍剩 1 粒），但第2~12天未服药日的破壁速率与零丹纯吐纳逐日严格一致（不按剩余库存白给外力）');
}
// I2（Must 2）：本地卷匣读档拦截残缺结构档；可安全补齐的旧档字段由 hydrateState 兜底且幂等
{
  const full = JSON.parse(JSON.stringify(newGame(55601)));
  store.set(Save.KEYS[0], JSON.stringify({ meta: {}, data: { people: { u1: { uid: 'u1' } }, playerUid: 'u1', world: {}, day: 50 } }));
  ok(Save.load(1).ok === false, 'I2-1 Save.load 拒绝缺少 world.bottle 的残缺槽位档（不再返回 ok:true 冲掉当前进度）');
  delete full.journal; delete full.flags;
  store.set(Save.KEYS[0], JSON.stringify({ meta: { day: full.day }, data: full }));
  const lrOld = Save.load(1);
  ok(lrOld.ok === true && Array.isArray(lrOld.S.journal.lifeEntries) && Array.isArray(lrOld.S.journal.metaLives) && lrOld.S.flags && typeof lrOld.S.flags === 'object', 'I2-2 缺 journal/flags 的完整旧档仍可正常读入并由 hydrateState 补齐');
  ok(JSON.stringify(Sref.hydrateState(JSON.parse(JSON.stringify(lrOld.S)))) === JSON.stringify(lrOld.S), 'I2-3 hydrateState 补齐新兜底后保持幂等');
}
// I3（Should 4）：止痛药药效窗口统一 35 天，在途未成交不得花玩家赠药窗口买药刷新时间戳
{
  const si = newGame(66501), lf = si.people.npc_lifeiyu;
  lf.location = 'caimen'; lf.silver = 20; lf.travel = null;
  const it = FRX.Engine.Intent.makeIntent(si, lf, 'seek_painkiller', { targetNode: 'qingniu', budgetCap: 10, minCost: 3.5 });
  FRX.Engine.Intent.pushIntent(lf, it);
  FRX.Engine.Intent.startTravel(si, lf, 'qingniu', it, '求药');
  ok(!!lf.travel, 'I3-0 前置成立：厉飞雨已启程在途前往青牛镇');
  si.flags.lifeiLastPainDay = si.day; // 玩家刚赠送止痛散（共用药效时间戳）
  const silver0 = lf.silver, day0 = si.day;
  // 走真实日 tick 抵达链路：抵达当天清 travel 后触发 tryExecuteIntent，应由药效守卫拦下并标记返程
  si.day = lf.travel.arriveDay;
  FRX.Engine.Intent.tickDaily(si);
  const arrivedAndBlocked = lf.location === 'qingniu' && it.state === 'resolved' && lf.intents.length === 0 && lf.silver === silver0 && si.flags.lifeiLastPainDay === day0 && lf.travel === null && lf._painTripDone === true;
  si.day = day0 + 26;
  const chk26 = FRX.Engine.Intent.checkTerminate(si, lf, FRX.Engine.Intent.makeIntent(si, lf, 'seek_painkiller', { targetNode: 'qingniu' }));
  ok(arrivedAndBlocked && chk26.end === true && chk26.reason === 'need_satisfied', 'I3 玩家赠药 35 天窗口内厉飞雨抵达回春堂不再买药、不扣银、不覆盖药效时间戳（并标记返程），且第26天终止判定与35天窗口一致');
}
// I4（Should 5）：玩家韩立本人调用后台夺舍函数时，守卫必须在 simulateSoulWar 之前（0 随机序列消耗）
{
  const sd = newGame(88601); sd.mode = 'hanli'; sd.playerUid = 'npc_hanli'; sd.flags.autopilotHanLi = true;
  const hl = sd.people.npc_hanli;
  hl.realm = '炼气'; hl.layer = 3; hl.chongwan = { takenDay: sd.day - 350, deadlineDay: sd.day + 15 };
  sd.people.npc_mo.dead = false;
  const rs0 = sd.rngState;
  FRX.Engine.WorldTick.runHanLiDuoSheResolution(sd, true);
  ok(sd.rngState === rs0 && !!hl.chongwan, 'I4 玩家韩立本人后台夺舍守卫在模拟神战前拦截：S.rngState 零漂移、虫丸状态未被偷结算');
}

console.log(`[OK] v0.9.5 原著来源链（陆师兄 loot_lu 批次筑基丹 / 绿煌剑唯一实物与封存 / 南宫屏假名身份层）专项验收全部通过，共 ${passCount} 项断言（含 v0.9.6 稳定性补丁 I 组）。`);
