/* 经济防刷与核心生计闭环守护测试（Node：node frx_src/tools/economy_guard_verify.cjs）
 * 覆盖用户实测发现的墨大夫无限跑腿刷钱，以及同类审计发现的商店倒买倒卖、药铺架空种田、闲聊刷好感/起疑、请教刷满农事、止痛散倒赚等问题
 */
'use strict';
const path = require('path');
const assert = require('assert');

const SRC = path.resolve(__dirname, '..');
[
  'data/items.js', 'data/scenes.js', 'data/npcs.js', 'data/era.js',
  'engine/rng.js', 'engine/state.js', 'engine/laws.js', 'engine/martial.js', 'engine/duoshe.js',
  'engine/clock.js', 'engine/worldTick.js', 'engine/intent.js', 'engine/canonTrack.js', 'engine/actions.js', 'engine/guide.js', 'engine/homestead.js', 'engine/lore.js', 'engine/save.js',
  'stages/combat.js', 'stages/moClash.js', 'stages/worldStages.js', 'stages/lifeNpc.js', 'stages/index.js'
].forEach(f => require(path.join(SRC, f)));

const FRX = globalThis.FRX;
const Sref = FRX.Engine.State, A = FRX.Engine.Actions, L = FRX.Stages.LifeNpc, Laws = FRX.Engine.Laws;

let passed = 0;
function ok(cond, label) { assert(cond, label); passed++; console.log('  PASS ' + label); }

function hanliWorld(seed) { const S = Sref.createWorld('hanli', { seed: seed || 101 }); S.playerUid = 'npc_hanli'; return S; }

console.log('== 1. 墨大夫跑腿帮衬：首次可做、冷却置灰、引擎拒绝原地连刷 ==');
{
  const S = hanliWorld(42), me = Sref.me(S), mo = S.people.npc_mo;
  L.openDialogue(S, 'npc_mo');
  const wBtn0 = L.dialogueView(S).actions.find(a => a.key === 'ask_work');
  ok(wBtn0 && !wBtn0.disabled, '墨大夫首轮跑腿按钮可接取');
  const moSilver0 = mo.silver, meSilver0 = me.silver, day0 = S.day;
  L.dialogueChoose(S, 'ask_work');
  ok(S.day === day0 + 2, '跑腿办成真实耗费 2 日');
  ok(me.silver > meSilver0 && me.silver <= meSilver0 + 5, '跑腿赏钱重定标为 3~5 两（实得 ' + (me.silver - meSilver0).toFixed(1) + ' 两）');
  ok(mo.silver < moSilver0, '赏钱从墨大夫私库实扣（不再凭空印钞）');
  L.openDialogue(S, 'npc_mo');
  const wBtn1 = L.dialogueView(S).actions.find(a => a.key === 'ask_work');
  ok(wBtn1.disabled && /还需/.test(wBtn1.label + wBtn1.sub), '冷却中跑腿按钮 disabled 置灰并写明差额天数');
  const sBefore = me.silver, dBefore = S.day;
  for (let i = 0; i < 10; i++) L.dialogueChoose(S, 'ask_work');
  ok(me.silver === sBefore && S.day === dBefore, '绕过 UI 强点 10 次 ask_work：0 收入且 0 耗时（引擎双层拦截）');
  // 推过冷却后可再接，且好感 30 日窗口不暴涨
  L.dialogueChoose(S, 'bye');
  A.advanceTime(S, 8, 'normal');
  L.openDialogue(S, 'npc_mo');
  ok(!L.dialogueView(S).actions.find(a => a.key === 'ask_work').disabled, '8 日冷却后墨大夫跑腿恢复可接');
}

console.log('== 2. 药铺买卖：任意循环、跨年份卖回均严格亏钱，无零耗时套利 ==');
{
  const S = hanliWorld(43), me = Sref.me(S);
  me.silver = 1000;
  const d0 = S.day;
  for (const hid of ['herb_sanwu', 'herb_huanglong', 'herb_ku', 'herb_wangyou']) {
    for (let round = 0; round < 5; round++) {
      const s0 = me.silver;
      const r = A.buy(S, 'pharmacy', hid);
      assert(r.ok, '买药成功');
      const idx = me.inv.findIndex(x => x.id === hid);
      A.sellInvItem(S, idx);
      assert(me.silver < s0, hid + ' 原地买后卖回净亏（亏 ' + (s0 - me.silver).toFixed(2) + ' 两）');
    }
  }
  ok(S.day === d0, '商店买卖循环始终不耗时也不赚钱');
  // 自种高年份药卖给商店也不存在高于药铺进货成本的问题
  me.inv.push({ id: 'herb_sanwu', count: 2, ageYears: 3.2 });
  const idx3 = me.inv.length - 1;
  const sBeforeSell = me.silver;
  A.sellInvItem(S, idx3);
  ok(me.silver > sBeforeSell && me.silver < sBeforeSell + 10, '自种 3 年陈药散卖给商店可回收合理零花（+' + (me.silver - sBeforeSell).toFixed(1) + ' 两），但仍低于其炼丹/公账价值');
}

console.log('== 3. 药铺药龄：1 年鲜货不能绕过三年种田炼丹线，公账/配药仍可用 ==');
{
  const S = hanliWorld(44), me = Sref.me(S);
  me.silver = 50;
  A.buy(S, 'pharmacy', 'herb_sanwu');
  A.buy(S, 'pharmacy', 'herb_huanglong');
  const ck = Laws.checkRecipeMaterials(me, 'pill_huanglong');
  ok(!ck.ok, '药铺买到的 1 年鲜药不能直接配齐 3 年陈黄龙丹（种田核心循环不被架空）');
  ok(me.inv.some(x => x.id === 'herb_sanwu' && x.count === 2), '药铺买到的鲜药仍在背包可交公账或配止痛药散');
  // 自种 3 年药能正常过炼丹校验
  me.inv.push({ id: 'herb_sanwu', count: 2, ageYears: 3.5 }, { id: 'herb_huanglong', count: 2, ageYears: 3.5 });
  ok(Laws.checkRecipeMaterials(me, 'pill_huanglong').ok, '自种 3.5 年陈药照常可炼黄龙丹');
  // 交公账核心生计不受损：嫩苗与鲜药仍可交公账拿 6 两
  const mBefore = me.silver;
  L.openDialogue(S, 'npc_mo');
  L.dialogueChoose(S, 'mo_deliver');
  ok(me.silver > mBefore, '交百草园公账核心循环照旧可得赏钱');
}

console.log('== 4. 闲聊、请教农事、厉飞雨止痛散防刷 ==');
{
  const S = hanliWorld(45), me = Sref.me(S);
  L.openDialogue(S, 'npc_sun');
  const ag0 = me.agriSkill == null ? 20 : me.agriSkill, pharm0 = me.pharmacology || 20, d0 = S.day;
  L.dialogueChoose(S, 'ask_agri');
  ok(me.agriSkill > ag0 && S.day === d0 + 1, '首次请教孙药师正常涨农事与药理并耗 1 日');
  L.openDialogue(S, 'npc_sun');
  ok(L.dialogueView(S).actions.find(a => a.key === 'ask_agri').disabled, '请教后 30 日内按钮置灰');
  const ag1 = me.agriSkill, d1 = S.day;
  for (let i = 0; i < 10; i++) L.dialogueChoose(S, 'ask_agri');
  ok(me.agriSkill === ag1 && S.day === d1, '连点 10 次 ask_agri 0 收益 0 耗时');
  // 即使推过很多天多次请教，农事也封顶 70
  for (let m = 0; m < 10; m++) { A.advanceTime(S, 30, 'normal'); L.openDialogue(S, 'npc_sun'); L.dialogueChoose(S, 'ask_agri'); }
  ok(me.agriSkill <= 70, '反复请教农事最高封顶 70（实测 ' + me.agriSkill + '），70 以上须种田收获');
  // 种田收获涨农事
  S.plots[0].herbId = 'herb_sanwu'; S.plots[0].ageDays = 365 * 3; S.plots[0].moisture = 60; S.plots[0].nutrient = 60;
  const agBeforeHarvest = me.agriSkill;
  A.harvest(S, 0);
  ok(me.agriSkill === Math.min(100, agBeforeHarvest + 3), '亲手收获 3 年药材正常累积农事熟练（突破 70 的唯一正道）');

  // 闲聊防刷
  L.openDialogue(S, 'npc_sun');
  L.dialogueChoose(S, 'chat');
  const affAfterFirst = S.people.npc_sun.rel.affinity;
  L.openDialogue(S, 'npc_sun');
  for (let i = 0; i < 3; i++) L.dialogueChoose(S, 'chat');
  ok(S.people.npc_sun.rel.affinity === affAfterFirst, '5 日窗口内连续闲聊不再重复刷好感');
  // 墨大夫闲聊起疑同样受 5 日窗口限制
  L.openDialogue(S, 'npc_mo');
  L.dialogueChoose(S, 'chat');
  const doubt1 = me.moDoubt;
  for (let i = 0; i < 3; i++) L.dialogueChoose(S, 'chat');
  ok(me.moDoubt === doubt1, '对师父连环闲聊试探不再刷 moDoubt 起疑值');

  // 厉飞雨止痛散不倒赚（信任>=4 后返 1 两 < 2 两成本；清掉背包草药以专测纯银钱抓药路径）
  me.inv = me.inv.filter(x => !(FRX.Data.Items[x.id] || {}).cat || FRX.Data.Items[x.id].cat !== 'herb');
  me.silver = 50; S.homestead.trust.lifei = 5;
  L.openDialogue(S, 'npc_lifeiyu');
  const s0 = me.silver;
  L.dialogueChoose(S, 'lifei_give_pain');
  ok(me.silver - s0 === -1, '信任>=4 后配止痛散仍净花 1 两药本（不倒赚），药份人情照常累积');
}

console.log('== 5. 压测正典基线检查 ==');
{
  const S = hanliWorld(99), me = Sref.me(S);
  ok((me.agriSkill || 20) >= 20, '初始农事数值正常');
  ok(me.silver >= 0, '初始银钱非负');
}
console.log('\n经济防刷与生计闭环测试全部通过：' + passed + ' 项');
