/* 正典 v1.0.1 首批源码对齐专项验收（v0.8.1）
 * 覆盖总纲 24.9 第 5 条三项红线 + 24.11 落地规则：
 * 1) 剑符符宝归属金光上人（非金光砖、非精钢飞剑），金光砖正名万宝楼镇楼之宝；
 * 2) 欧阳飞天为独霸山庄凡人武道宗师（怒狮、横练霸王甲，无真元非邪修），剑符暗袭与正面斗法双路可用；
 * 3) 马副门主七玄门前缀防撞名；符宝威能耗尽自动销毁作废，战利品保留剩余符能。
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
  console, setTimeout, clearTimeout, setInterval, clearInterval, Math, JSON, Date, Number, String, Array, Object, Boolean, RegExp, Error, Promise, Map, Set, parseInt, parseFloat, isNaN,
  localStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k), clear: () => store.clear() },
  document: {
    getElementById(id) { if (!els.has(id)) els.set(id, makeEl(id)); return els.get(id); },
    createElement() { return makeEl(''); }, querySelector() { return null; }, querySelectorAll() { return []; },
    addEventListener() {}, removeEventListener() {}, body: makeEl('body'), documentElement: makeEl('html')
  },
  navigator: { clipboard: { writeText() { return Promise.resolve(); } } }, alert() {}
};
sandbox.window = sandbox; sandbox.globalThis = sandbox;
vm.createContext(sandbox);
for (const rel of JS_ORDER) vm.runInContext(fs.readFileSync(path.join(SRC, rel), 'utf8'), sandbox, { filename: rel });

const FRX = sandbox.FRX;
const Sref = FRX.Engine.State, Laws = FRX.Engine.Laws, Cbt = FRX.Stages.Combat, WS = FRX.Stages.WorldStages;
let passCount = 0;
function ok(cond, msg) {
  if (!cond) { console.error('[FAIL] ' + msg); process.exit(1); }
  passCount++;
  console.log('[PASS] ' + msg);
}

function newGame(seed) {
  const S = Sref.createWorld('custom', { name: '正典验收', rootKey: 'four', origin: 'jiayuan', seed: seed || 20261230 });
  if (S.people[S.playerUid]) S.people[S.playerUid].location = 'jiayuan';
  return S;
}

// 1. 符宝归属与物品定义
const S0 = newGame(1);
const goldNpc = S0.people.npc_jinguang;
ok(Sref.countItem(goldNpc, 'fubao_sword_seal') === 1, '金光上人初始背包持有剑符（fubao_sword_seal）');
ok(Sref.countItem(goldNpc, 'fubao_jingguangzhuan') === 0, '金光上人不再持有金光砖符宝');
ok(Sref.countItem(goldNpc, 'item_feijian') === 0, '金光上人不再持有粗劣精钢飞剑法器');
const sealDef = FRX.Data.Items.fubao_sword_seal;
ok(sealDef && sealDef.cat === 'fubao' && sealDef.name === '剑符' && sealDef.energyPool === 100, '剑符已定义为真正可激发的 fubao 符宝（名称「剑符」）');
const brickDef = FRX.Data.Items.fubao_jingguangzhuan;
ok(brickDef && brickDef.cat === 'fubao' && brickDef.priceLS >= 500 && brickDef.desc.indexOf('万宝楼') >= 0, '金光砖符宝正名万宝楼镇楼之宝，脱离低价贱卖标签');

// 2. 欧阳飞天凡人武道宗师账本
const oy = S0.people.npc_ouyang;
ok(oy.realm === '凡人' && oy.layer === 0 && oy.mp === 0 && oy.maxMp === 0 && oy.rootKey === 'none', '欧阳飞天修为为纯凡人（炼气0层、真元0、无灵根）');
ok(oy.role.indexOf('独霸山庄') >= 0 && oy.rootLabel.indexOf('霸王甲') >= 0 && oy.maxHp === 240, '欧阳飞天正名独霸山庄怒狮、横练霸王甲（气血 240）');
ok(Sref.countItem(oy, 'talisman_huodan') === 0 && Sref.countItem(oy, 'poison_wutou') === 0, '欧阳飞天背包不再携带火弹符与炼气毒粉');
const probe = Laws.probeCultivation(S0, S0.people[S0.playerUid], oy);
ok(probe.real === 0 && probe.shown === 0, '探查显示欧阳飞天为凡人无真元（低神识文案：' + probe.text + '）');
const probeHi = Laws.probeCultivation(S0, Object.assign({}, S0.people[S0.playerUid], { spiritSense: 40 }), oy);
ok(probeHi.real === 0 && probeHi.text.indexOf('无真元流转') >= 0, '高神识探查欧阳飞天明确指出「体内无真元流转」');

// 3. 马副门主防撞名
const mf = S0.people.npc_mafu;
ok(mf.role.indexOf('七玄门') >= 0, '马副门主 role 标注「七玄门副门主」');
const sceneSrc = fs.readFileSync(path.join(SRC, 'ui/sceneActions.js'), 'utf8');
ok(sceneSrc.indexOf('七玄门马副门主') >= 0, '议事正殿 UI 文案带「七玄门马副门主」前缀防撞名');

// 4. 旧错词全源码零残留（游戏业务 JS，不含工具测试脚本）
const bizDirs = ['data', 'engine', 'stages', 'ui'];
for (const d of bizDirs) {
  for (const f of fs.readdirSync(path.join(SRC, d))) {
    if (!f.endsWith('.js')) continue;
    const tx = fs.readFileSync(path.join(SRC, d, f), 'utf8');
    ok(tx.indexOf('黑风巷') === -1 && tx.indexOf('炼气四层邪修') === -1, d + '/' + f + ' 无「黑风巷/炼气四层邪修」旧设定残留');
  }
}

// 5. 剑符在通用斗法中可祭出、NPC 也会使用剑符、符能耗尽销毁
const S1 = newGame(2026);
const me1 = S1.people[S1.playerUid];
me1.layer = 4; me1.realm = '炼气'; me1.maxMp = 140; me1.mp = 140;
Sref.addItem(me1, 'fubao_sword_seal', 1, { energyPool: 100 });
const cv1 = Cbt.startCombat(S1, 'npc_jinguang', { title: '测试剑符斗法', intent: 'kill' });
const fbAct = Cbt.combatView(S1).actions.find(a => a.key === 'fubao');
ok(fbAct && fbAct.label === '祭出剑符！', '持剑符时斗法面板出现「祭出剑符！」按钮');
const rFirst = Laws.resolveStrike(S1, me1, cv1.foeSnap, 'fubao');
ok(rFirst.dmg > 0 && rFirst.text.indexOf('灰色小剑') >= 0, '剑符招式造成有效伤害且描述为灰色小剑符箓');
let destroyedSeen = false, guard = 0;
while (Sref.countItem(me1, 'fubao_sword_seal') > 0 && guard < 20) {
  guard++;
  me1.mp = Math.max(me1.mp, 60);
  const rr = Laws.resolveStrike(S1, me1, cv1.foeSnap, 'fubao');
  if (rr.destroyed) destroyedSeen = true;
}
ok(destroyedSeen && Sref.countItem(me1, 'fubao_sword_seal') === 0, '剑符威能扣尽后自动销毁作废并从背包移除（不可无限刷）');
ok(!Cbt.combatView(S1).actions.some(a => a.key === 'fubao'), '剑符销毁后斗法面板不再提供符宝按钮');
const npcMove = Laws.chooseNpcMove(S1, goldNpc, me1);
ok(!!npcMove, '持剑符的 NPC（金光上人）chooseNpcMove 正常决策不报错');

// 6. 剑符暗袭原著剧情分支（不点 offer_kill 承诺也能直接暗袭）
const S2 = newGame(777);
const me2 = S2.people[S2.playerUid];
me2.layer = 4; me2.realm = '炼气'; me2.mp = 120; me2.maxMp = 120;
Sref.addItem(me2, 'fubao_sword_seal', 1, { energyPool: 100 });
WS.enterYanTalk(S2);
const yvBefore = WS.yanView(S2);
ok(yvBefore.actions.some(a => a.key === 'sword_assassin'), '持剑符且炼气二层以上时，严氏面板出现「剑符暗袭」按钮');
const sealEntry = me2.inv.find(x => x.id === 'fubao_sword_seal');
const sealEnergyBefore = sealEntry.energyPool;
const dayBefore = S2.day;
const resAssassin = FRX.Stages.choose(S2, 'sword_assassin');
ok(resAssassin && resAssassin.ok && S2.people.npc_ouyang.dead, '通过统一舞台入口执行剑符暗袭后，欧阳飞天当场伏诛');
ok(sealEntry.energyPool === sealEnergyBefore - 20, '剑符暗袭正确扣除剑符 20% 威能');
ok(S2.day === dayBefore + 2, '剑符暗袭推进世界时钟 2 日（潜入刺探两日）');
const yvAfter = WS.yanView(S2);
ok(yvAfter.actions.some(a => a.key === 'borrow_free'), '剑符暗袭击杀后严氏立即开放「善缘履约」免费借玉按钮');
const resBorrow = FRX.Stages.choose(S2, 'borrow_free');
ok(resBorrow && resBorrow.ok && S2.stage && S2.stage.type === 'jade_heal', '借玉温养舞台正常发起（正典 E-012 解阴毒闭环未破坏）');

// 7. 无剑符低层玩家不显示剑符暗袭按钮，且剑符战利品保留剩余威能
const S3 = newGame(888);
WS.enterYanTalk(S3);
ok(!WS.yanView(S3).actions.some(a => a.key === 'sword_assassin'), '未持剑符时严氏面板不出现剑符暗袭按钮');
const S4 = newGame(999);
S4.world.shenxianLing.ownerId = 'npc_jinguang';
const goldDead = S4.people.npc_jinguang;
goldDead.dead = true;
const sealInInv = goldDead.inv.find(x => x.id === 'fubao_sword_seal');
sealInInv.energyPool = 58;
S4.stage = { type: 'loot', art: 'valley', title: '搜检', deadUid: 'npc_jinguang', log: [], intent: 'kill', killed: true };
const lootRes = Cbt.lootChoose(S4, 'loot_deep');
const sealMe4 = S4.people[S4.playerUid].inv.find(x => x.id === 'fubao_sword_seal');
ok(lootRes && lootRes.ok && sealMe4 && sealMe4.energyPool === 58, '深度搜身缴获剑符时保留剩余符能（58% 而非重置满池）');

// 8. 正史后台流转：韩立杀金光上人可继承剑符（不丢 key 物品）
const S5 = newGame(31415);
// 直接校验 worldTick 源码含 fubao_sword_seal 流转字段
const wtSrc = fs.readFileSync(path.join(SRC, 'engine/worldTick.js'), 'utf8');
ok(wtSrc.indexOf("x.id === 'fubao_sword_seal'") >= 0, '野狼帮大战后台结算包含剑符向韩立账本流转');

console.log('\n[OK] 正典首批源码对齐专项验收全部通过，共 ' + passCount + ' 项断言。');


