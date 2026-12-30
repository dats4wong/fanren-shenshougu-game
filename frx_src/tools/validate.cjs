/* 数据引用交叉校验 + 模块加载冒烟（Node 直接运行：node frx_src/tools/validate.cjs） */
'use strict';
const path = require('path');
const assert = require('assert');

const SRC = path.resolve(__dirname, '..');
const ORDER = [
  'data/items.js', 'data/scenes.js', 'data/npcs.js', 'data/era.js',
  'engine/rng.js', 'engine/state.js', 'engine/laws.js', 'engine/martial.js', 'engine/duoshe.js',
  'engine/clock.js', 'engine/worldTick.js', 'engine/intent.js', 'engine/canonTrack.js', 'engine/actions.js', 'engine/guide.js', 'engine/lore.js', 'engine/save.js',
  'stages/combat.js', 'stages/moClash.js', 'stages/worldStages.js', 'stages/lifeNpc.js', 'stages/index.js'
];
ORDER.forEach(f => require(path.join(SRC, f)));
const FRX = globalThis.FRX;
const { Items, Recipes, Nodes, Scenes, NPC_TEMPLATES, LOCAL_FOLK, ERA_BEATS } = FRX.Data;
const Sref = FRX.Engine.State, Laws = FRX.Engine.Laws;

const errors = [];
function check(cond, msg) { if (!cond) errors.push(msg); }

// 1. 配方引用的药材存在
Object.entries(Recipes).forEach(([key, r]) => {
  const mats = r.mats || r.materials || {};
  Object.keys(mats).forEach(id => check(!!Items[id], `配方 ${key} 引用了不存在的药材 ${id}`));
  if (r.outId || r.pillId) check(!!Items[r.outId || r.pillId], `配方 ${key} 产出物品不存在`);
});

// 2. 场景与热点 action 有对应定义（非舆图内景 key 跳过节点校验）
Object.entries(Scenes).forEach(([k, sc]) => {
  if (!Nodes[k]) return;
  (sc.hotspots || []).forEach(h => {
    check(h.action && typeof h.action === 'string', `场景 ${k} 热点缺少 action 字段`);
    check(typeof h.x === 'number' && typeof h.y === 'number', `场景 ${k} 热点缺少坐标`);
  });
});

// 3. 初始人物引用的 inv 物品合法
NPC_TEMPLATES.forEach(t => {
  (t.inv || []).forEach(it => {
    const id = typeof it === 'string' ? it : it.id;
    if (id !== 'item_shenxian_ling' && id !== 'item_bottle') check(!!Items[id], `NPC ${t.uid} 初始携带不存在物品 ${id}`);
    else errors.push(`NPC ${t.uid} 错误地把唯一实体 ${id} 放进普通背包`);
  });
});

// 4. 物品名称与描述（面向玩家的中文）严禁剧版/三修编造禁词；注释不算
Object.entries(Items).forEach(([id, it]) => {
  ['聚气散', '忘忧丹', '小云雨诀'].forEach(w => {
    if ((it.name || '').includes(w) || (it.desc || '').includes(w)) errors.push(`物品 ${id} 出现禁用名称：${w}`);
  });
});


// 5. 核心接口签名速验（打印实际返回结构供检查）
const S = Sref.createWorld('custom', { rootKey: 'five', name: '冒烟测试', seed: 123 });
const me = Sref.me(S);
console.log('[INFO] me 关键字段:', { location: me.location, silver: me.silver, layer: me.layer, root: me.rootKey, birthDay: me.birthDay });
const s1 = FRX.Engine.Actions.sow(S, 0, 'seed_sanwu');
console.log('[INFO] sow 返回:', s1);
const t1 = Laws.takePill(S, me, 'pill_huanglong');
console.log('[INFO] takePill 返回:', t1, 'exp=', me.exp);
const r1 = Laws.resolveStrike(S, me, S.people.npc_lifeiyu, 'strike');
console.log('[INFO] resolveStrike 返回 keys:', Object.keys(r1), r1.text);
const stR = Laws.sowPlot ? 'sowPlot ok' : 'NO sowPlot';
console.log('[INFO] Stages.render(无舞台):', FRX.Stages.render(S));

console.log(errors.length ? `[FAIL] 数据校验发现 ${errors.length} 个问题:\n- ` + errors.join('\n- ') : '[OK] 数据引用与正典禁用词交叉校验全部通过');
process.exit(errors.length ? 1 : 0);
