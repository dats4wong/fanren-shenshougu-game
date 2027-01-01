/* v0.9.7 地基加固与规则接线专项回归门禁（纯 Node，无浏览器依赖）
 * 运行：node frx_src/tools/foundation_guard_verify.cjs
 * 覆盖：御风符纯计算与耗符收口、毒/眩晕归属与回合消费、推钟死亡守卫、曲壳/遗物单实体与防重复、
 *       夺舍 0.82 反噬与嘲讽窗口、掘/寻瓶落点校验、送礼 5 日冷却、loreLog/playerRumors 截断、
 *       provenance 截断、Save 单序列化、SVG 确定性 id、弹窗 innerHTML 缓存、传闻图钉不崩。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const SRC = path.resolve(__dirname, '..');
const ENGINE_ORDER = [
  'data/items.js', 'data/scenes.js', 'data/npcs.js', 'data/era.js',
  'engine/rng.js', 'engine/state.js', 'engine/laws.js', 'engine/martial.js', 'engine/duoshe.js',
  'engine/clock.js', 'engine/worldTick.js', 'engine/intent.js', 'engine/canonTrack.js', 'engine/actions.js', 'engine/guide.js', 'engine/homestead.js', 'engine/lore.js', 'engine/save.js',
  'stages/combat.js', 'stages/moClash.js', 'stages/worldStages.js', 'stages/lifeNpc.js', 'stages/index.js'
];

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log('  PASS', name);
}

// ---------- 一、纯引擎层测试（globalThis.FRX） ----------
ENGINE_ORDER.forEach(f => require(path.join(SRC, f)));
const FRX = globalThis.FRX;
const Sref = FRX.Engine.State, Laws = FRX.Engine.Laws, Clock = FRX.Engine.Clock,
  Martial = FRX.Engine.Martial, D = FRX.Engine.Duoshe, A = FRX.Engine.Actions, St = FRX.Stages;

function newW(seed) { return Sref.createWorld('custom', { seed: seed || 101, name: '门禁测试' }); }

check('escapeChance 改为纯计算，不再顺手扣御风符', () => {
  const S = newW(1), p = Sref.me(S), foe = S.people.npc_lifeiyu;
  Sref.addItem(p, 'talisman_yufeng', 3);
  const withTal = Laws.escapeChance(S, p, foe, {});
  for (let i = 0; i < 5; i++) Laws.escapeChance(S, p, foe, {});
  assert.strictEqual(Sref.countItem(p, 'talisman_yufeng'), 3, 'escapeChance 内部不得扣道具');
  Sref.removeItem(p, 'talisman_yufeng', 3);
  assert(Laws.escapeChance(S, p, foe, {}) < withTal, '有御风符时逃跑概率应 +0.35');
});

check('主动逃跑才扣御风符；韩立迷烟遁不再误扣玩家御风符', () => {
  // 玩家逃跑：进战即扣 1 枚（不论逃跑是否成功，且只扣 1）
  const S = newW(2), p = Sref.me(S);
  p.location = 'qingniu';
  Sref.addItem(p, 'talisman_yufeng', 2);
  St.Combat.startCombat(S, 'npc_jinguang', { title: '试逃', intent: 'rob', blocked: false, safeNode: 'qingniu', intro: '试' });
  assert(S.stage && S.stage.type === 'combat');
  St.choose(S, 'flee');
  assert.strictEqual(Sref.countItem(S.people[S.playerUid], 'talisman_yufeng'), 1, '主动逃跑一次应恰好消耗 1 张御风符');

  // 韩立迷烟遁：玩家背包里的御风符不得被扣
  const S2 = newW(3), p2 = Sref.me(S2);
  p2.location = 'shenshou';
  Sref.addItem(p2, 'talisman_yufeng', 3);
  St.Combat.startCombat(S2, 'npc_hanli', { title: '截韩', intent: 'kill', blocked: true, safeNode: 'shenshou', intro: '试' });
  assert(S2.stage && S2.stage.type === 'combat');
  S2.stage.foeSnap.hp = Math.floor(S2.stage.foeSnap.maxHp * 0.4);
  S2.stage.hanLiCunning = true; S2.stage._smokeUsed = false;
  for (let i = 0; i < 20 && S2.stage && S2.stage.type === 'combat' && !S2.stage._smokeUsed; i++) St.choose(S2, 'guard');
  assert.strictEqual(Sref.countItem(Sref.me(S2), 'talisman_yufeng'), 3, '韩立迷烟遁不得扣玩家的御风符');
});

check('斗法毒层与眩晕写入权威玩家状态并消费回合；敌方眩晕同样跳招', () => {
  const S = newW(4), p = Sref.me(S);
  p.location = 'qingniu'; p.hp = 220; p.maxHp = 220;
  St.Combat.startCombat(S, 'npc_jinguang', { title: '毒战', intent: 'kill', blocked: true, safeNode: 'qingniu', intro: '试' });
  const st = S.stage;
  st.foeSnap.inv.push({ id: 'poison_wutou', count: 30 });
  const origChoose = Laws.chooseNpcMove;
  Laws.chooseNpcMove = function () { return { kind: 'poison' }; };
  try {
    const r1 = St.Combat.combatChoose ? St.Combat.combatChoose(S, 'guard') : St.choose(S, 'guard');
    assert.strictEqual(r1.ok, true);
    assert(p._poisoned > 0, '敌方毒粉扣血/毒层须写回真实玩家实体');
    assert(p.hp < p.maxHp, '敌方攻击与毒伤应扣真实玩家气血');
    assert((p._stunnedTurns || 0) >= 1, '乌头毒粉的迷目状态须写回真实玩家');

    const foeHpBefore = st.foeSnap.hp;
    const meHpBefore = p.hp;
    const r2 = St.choose(S, 'strike');
    assert.strictEqual(r2.ok, true);
    assert(st.log.some(t => String(t).indexOf('乌头毒粉呛得双目刺痛难睁') >= 0), '玩家被迷目时回合日志须明确写出跳招原因');
    assert.strictEqual(st.foeSnap.hp, foeHpBefore, '玩家被迷目回合不得对敌方造成伤害');

    // 敌方眩晕：消耗 _stunnedTurns 且不调用 chooseNpcMove
    const st2 = S.stage;
    if (st2 && st2.type === 'combat') {
      st2.foeSnap._stunnedTurns = 1;
      p._stunnedTurns = 0; p._poisoned = 0;
      let choseCalled = 0;
      Laws.chooseNpcMove = function () { choseCalled++; return { kind: 'strike' }; };
      const hpB = p.hp;
      St.choose(S, 'guard');
      assert.strictEqual(choseCalled, 0, '敌方被迷目时不得照常抽招式');
      assert.strictEqual(st2.foeSnap._stunnedTurns, 0, '敌方 _stunnedTurns 用后须扣减');
      assert(st2.log.some(t => String(t).indexOf('被乌头毒粉迷得睁不开眼') >= 0));
      assert(p.hp >= hpB - 5, '敌方迷目跳招回合玩家最多只吃毒伤');
    }
  } finally {
    Laws.chooseNpcMove = origChoose;
  }
});

check('pushWorldRumor 补齐 nodeId 且 playerRumors 上限 80；provenance 截断最近 120 条', () => {
  const S = newW(5);
  for (let i = 0; i < 120; i++) Clock.pushWorldRumor(S, 'shenshou', '风声' + i + '，铁证如山，绝无虚假，亲眼所见，非捕风捉影。');
  assert(S.playerRumors.length <= 80, 'playerRumors 不得超过 80 条');
  if (S.playerRumors[0]) assert(S.playerRumors[0].nodeId === 'shenshou', 'pushWorldRumor 写入玩家传闻必须带 nodeId');
  for (let i = 0; i < 150; i++) Sref.transferBottle(S, i % 2 ? 'npc_hanli' : S.playerUid, '压力流转' + i);
  assert.strictEqual(S.world.bottle.provenance.length, 120, '小瓶流转账须保留最近 120 条，不无限膨胀');
});

check('跨世投胎清理 S.stage 残留', () => {
  const S = newW(6), p = Sref.me(S);
  p.dead = true; S.pendingRebirth = { day: S.day, reason: '测试' };
  S.stage = { type: 'combat', log: [], foeSnap: {} };
  Clock.rebirthIntoNewLife(S, { name: '下辈子' });
  assert.strictEqual(S.stage, null, '投胎新世界时旧戏台对象必须清空');
  assert.strictEqual(S.pendingRebirth, null);
});

check('resolveDefeat 推钟期间死亡不再起死回生改位置回血', () => {
  const origAdv = Clock.advanceDays;
  try {
    const seen = new Set();
    for (let k = 0; k < 90; k++) {
      const Sx = newW(100 + k), lx = Sref.me(Sx);
      lx.hp = 1; lx.maxHp = 100; lx.silver = 30;
      Clock.advanceDays = function (st, days) { st.day += (days || 1); const me = st.people[st.playerUid]; me.dead = true; me.hp = 0; };
      const out = FRX.Stages.Combat.resolveDefeat(Sx, lx, Sx.people.npc_jinguang, { intent: ['capture', 'rob', 'duel'][k % 3], safeNode: 'jiayuan' });
      seen.add(out.tier);
      assert.strictEqual(lx.dead, true);
      if (out.tier !== 'execute') {
        assert.strictEqual(lx.hp, 0, '非即死档推钟中途死亡后不得回血，tier=' + out.tier);
        assert(out.text.indexOf('不治') >= 0, '非即死档推钟中途死亡应给出不治文案，实际：' + out.text);
      }
    }
    assert.deepStrictEqual(Array.from(seen).sort(), ['captured', 'execute', 'flee_wounded', 'mercy'], '测试样本须覆盖全部四个败北档位');
  } finally {
    Clock.advanceDays = origAdv;
  }
});

check('Save.save 单次序列化直接落 S，不再先深拷贝再序列化', () => {
  const store = new Map();
  global.localStorage = { getItem: k => store.get(k) || null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
  const S = newW(8);
  const origStr = JSON.stringify;
  let strCalls = 0;
  JSON.stringify = function (...args) { strCalls++; return origStr.apply(JSON, args); };
  try {
    const r = FRX.Engine.Save.save(S, 1);
    assert.strictEqual(r.ok, true);
    assert.strictEqual(strCalls, 1, '单次 save 只应调用 1 次 JSON.stringify，实际 ' + strCalls);
    const parsed = origStr ? JSON.parse(store.get('frx_v07_sgs_save_1')) : null;
    assert(parsed && parsed.data && parsed.data.day === S.day);
    assert.strictEqual(FRX.Engine.Save.load(1).ok, true, '存盘后读档与 hydrate 正常');
  } finally {
    JSON.stringify = origStr;
    delete global.localStorage;
  }
});

check('duoshe 夺舍规则 0.82 系数接入 moSoul.atk；_taunted 当轮必清不跨回合泄漏', () => {
  const S = newW(9), host = Sref.me(S);
  host.realm = '炼气'; host.layer = 4; S.people.npc_mo.layer = 3;
  const arena = D.createSoulArena(S, host);
  assert.strictEqual(arena.penalty, 0.82);
  assert(Math.abs(arena.moSoul.atk - +(14.5 * 0.82).toFixed(2)) < 1e-6, '墨元神攻击须按夺舍规则系数结算，实际 ' + arena.moSoul.atk);
  arena.yuziAwake = false; arena.turn = 1; arena._taunted = true;
  D.soulRound(S, arena, 'guard');
  assert.strictEqual(arena._taunted, false, '_taunted 一轮结算结束必须清零，即便余子童尚未苏醒');
});

check('thornTrain 有药分支推钟死亡后不结发苦修奖励', () => {
  const S = newW(10), p = Sref.me(S);
  p.martial = p.martial || { stamina: 100, skills: {} };
  p.martial.stamina = 100;
  p.martial.skills.luoyan = { lv: 1, exp: 0 };
  Sref.addItem(p, 'pill_yangjing', 1);
  const origAdv = Clock.advanceDays;
  Clock.advanceDays = function (st, days) { st.day += (days || 1); st.people[st.playerUid].dead = true; st.people[st.playerUid].hp = 0; };
  try {
    const expBefore = JSON.stringify(p.martial.skills.luoyan);
    const r = Martial.thornTrain(S, p);
    assert.strictEqual(r.ok, false);
    assert.strictEqual(JSON.stringify(p.martial.skills.luoyan), expBefore, '死人不得获得罗烟步经验');
  } finally { Clock.advanceDays = origAdv; }
});

check('送礼 5 日冷却与不足丹药免耗时；韩立辟谷丹同理', () => {
  const S = newW(11), p = Sref.me(S);
  p.location = 'shenshou';
  Sref.addItem(p, 'pill_jinsui', 4);
  St.LifeNpc.openDialogue(S, 'npc_lifeiyu');
  assert(S.stage && S.stage.type === 'dialogue', '打开厉飞雨对话失败');
  const aff0 = S.people.npc_lifeiyu.rel.affinity || 0;
  const r1 = St.LifeNpc.dialogueChoose(S, 'give_jinsui');
  assert.strictEqual(r1.ok, true);
  assert.strictEqual(Sref.countItem(p, 'pill_jinsui'), 2);
  const dayAfter1 = S.day;
  const aff1 = S.people.npc_lifeiyu.rel.affinity || 0;
  assert(aff1 > aff0);
  const r2 = St.LifeNpc.dialogueChoose(S, 'give_jinsui');
  assert.strictEqual(r2.ok, false);
  assert.strictEqual(r2.noTime, true, '冷却期再送礼必须标记 noTime 免扣叙话时日');
  assert.strictEqual(S.day, dayAfter1, '冷却期再送礼不得推进世界时钟');
  assert.strictEqual(Sref.countItem(p, 'pill_jinsui'), 2, '冷却期不得扣丹');
  assert.strictEqual(S.people.npc_lifeiyu.rel.affinity || 0, aff1, '冷却期好感不得无限刷');

  // 不足 2 粒时也不得扣时日
  const Sb = newW(12), pb = Sref.me(Sb);
  pb.location = 'shenshou';
  Sref.addItem(pb, 'pill_jinsui', 1);
  St.LifeNpc.openDialogue(Sb, 'npc_lifeiyu');
  const db0 = Sb.day;
  const rb = St.LifeNpc.dialogueChoose(Sb, 'give_jinsui');
  assert.strictEqual(rb.ok, false);
  assert.strictEqual(Sb.day, db0, '凑不齐 2 粒金髓丸不得白扣一天');
  assert.strictEqual(Sref.countItem(pb, 'pill_jinsui'), 1);

  // 韩立辟谷丹冷却
  const Sc = newW(13), pc = Sref.me(Sc);
  pc.location = 'shenshou';
  Sref.addItem(pc, 'pill_bigu', 3);
  St.LifeNpc.openDialogue(Sc, 'npc_hanli');
  const rc1 = St.LifeNpc.dialogueChoose(Sc, 'give_bigu');
  assert.strictEqual(rc1.ok, true);
  const dc1 = Sc.day;
  const rc2 = St.LifeNpc.dialogueChoose(Sc, 'give_bigu');
  assert.strictEqual(rc2.ok, false);
  assert.strictEqual(Sc.day, dc1, '辟谷丹 5 日冷却内重复送不推进日期');
  assert.strictEqual(Sref.countItem(pc, 'pill_bigu'), 2);
});

check('worldTick 长跑后 loreLog 不超过 220；金光上人若死必走 killPerson 有 deathDay', () => {
  const S = newW(14);
  // 强制玩家远离彩霞山且韩立已死、升仙令在别处，让野狼帮战后分支走乱军分支
  S.people.npc_hanli.dead = true;
  S.world.shenxianLing.ownerId = S.people.npc_wang ? S.people.npc_wang.uid : 'npc_lifeiyu';
  S.world.wolfWar.state = 'erupted'; S.world.wolfWar.startedDay = S.day - 31;
  Sref.me(S).location = 'wuli';
  Clock.advanceDays(S, 60, {});
  if (S.people.npc_jinguang.dead) {
    assert(typeof S.people.npc_jinguang.deathDay === 'number', '金光上人若死亡必须有 deathDay（说明走了 killPerson 完整死亡账本）');
  }
  Clock.advanceDays(S, 900, {});
  assert(S.loreLog.length <= 220, 'worldTick 全部 loreLog 写入均须走 220 条截断，当前长度 ' + S.loreLog.length);
  assert(S.playerRumors.length <= 80, 'playerRumors 须保持 <=80 条，当前长度 ' + S.playerRumors.length);
});

// ---------- 二、UI 沙盒层测试（sceneActions / art / main） ----------
function makeEl(id) {
  let _html = '';
  return {
    id: id || '', _writes: 0,
    get innerHTML() { return _html; },
    set innerHTML(v) { _html = String(v); this._writes++; },
    className: '', value: '', textContent: '', style: {}, dataset: {},
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    addEventListener() {}, removeEventListener() {}, appendChild(c) { return c; }, removeChild(c) { return c; },
    remove() {}, click() {}, focus() {}, setAttribute() {}, getAttribute() { return null; },
    querySelector() { return null; }, querySelectorAll() { return []; },
    getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 30, right: 100, bottom: 30 }; },
    scrollIntoView() {}, parentNode: null
  };
}

const els = new Map();
const store2 = new Map();
const sandbox = {
  console, setTimeout, clearTimeout, setInterval, clearInterval, Date, JSON, Number, String, Array, Object, Boolean, RegExp, Error, Promise, Map, Set, parseInt, parseFloat, isNaN,
  Math: Object.create(Math),
  localStorage: { getItem: k => store2.get(k) || null, setItem: (k, v) => store2.set(k, String(v)), removeItem: k => store2.delete(k), clear: () => store2.clear(), key: i => Array.from(store2.keys())[i] || null, get length() { return store2.size; } },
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
const UI_ORDER = ENGINE_ORDER.concat(['ui/art.js', 'ui/portraitData.js', 'ui/propData.js', 'ui/sceneActions.js', 'ui/main.js']);
UI_ORDER.forEach(rel => vm.runInContext(fs.readFileSync(path.join(SRC, rel), 'utf8'), sandbox, { filename: rel }));

const UFRX = sandbox.FRX, T = sandbox.__FRX_TEST__, US = UFRX.Engine.State, UActions = UFRX.Engine.Actions;
const UCombat = UFRX.Stages.Combat;
function uNewW(seed) { return US.createWorld('custom', { seed: seed || 201, name: 'UI测试' }); }
function makeCtx() {
  return { toast() {}, refresh() {}, refreshDrawer() {}, openDrawer() {}, closeDrawer() {}, afterAdvance() {}, openCustomModal() {}, drawerData: {} };
}

check('UI: sceneSVG / portraitSVG 渐变 id 确定性输出，连续两次字符串严格相等', () => {
  const a1 = UFRX.UIArt.sceneSVG('valley'), a2 = UFRX.UIArt.sceneSVG('valley');
  assert.strictEqual(a1, a2, '同参数 sceneSVG 两次输出必须完全一致（不再随机生成渐变 id）');
  const p1 = UFRX.UIArt.portraitSVG('npc_mo', 'normal'), p2 = UFRX.UIArt.portraitSVG('npc_mo', 'normal');
  assert.strictEqual(p1, p2, '同参数 portraitSVG 两次输出必须完全一致');
});

check('UI: 弹窗开启期间重复 render 不重写 innerHTML（保按钮绑定且省重建）', () => {
  T.startCustom({ seed: 77 });
  const G = UFRX.UIState;
  G.modal = { title: '缓存测试', html: '<div id="innerX">正文</div>' };
  T.refresh();
  const ml = sandbox.document.getElementById('modalLayer');
  const writes1 = ml._writes;
  assert(ml.innerHTML.indexOf('缓存测试') >= 0);
  for (let i = 0; i < 5; i++) T.refresh();
  assert.strictEqual(ml._writes, writes1, '5 次相同 modal 重渲染不得重写 innerHTML（实际多写了 ' + (ml._writes - writes1) + ' 次）');
  G.modal.html = '<div>更新后的正文</div>';
  T.refresh();
  assert.strictEqual(ml._writes, writes1 + 1, 'modal 内容变化时正常更新一次 innerHTML');
  G.modal = null;
  T.refresh();
  assert.strictEqual(ml.innerHTML, '');
  // 回归：closeModal 关闭后再打开完全相同内容的弹窗，必须重新写入 DOM（缓存不得拦截）
  G.modal = { title: '缓存测试', html: '<div id="innerX">正文</div>' };
  T.refresh();
  T.uiCmd('close_modal');
  assert.strictEqual(ml.innerHTML, '', 'close_modal 命令后 modalLayer 必须清空');
  G.modal = { title: '缓存测试', html: '<div id="innerX">正文</div>' };
  T.refresh();
  assert(ml.innerHTML.indexOf('缓存测试') >= 0, '关闭后重开相同弹窗必须正常显示');
});

check('UI: searchDeadMo 幂等、书信/残卷不重复发、保留 extraMeta、曲壳单实体', () => {
  const S = uNewW(21), p = US.me(S);
  S.people.npc_mo.dead = true; S.people.npc_mo.silver = 40;
  S.people.npc_mo.inv = [{ id: 'herb_huanglong', count: 1, ageYears: 88, energyPool: 12, batch: 'b1' }];
  p.hasQuHun = false; S.people.npc_hanli.hasQuHun = false;
  const silverBefore = p.silver;
  FRX_RunDrawer(S, 'searchDeadMo');
  FRX_RunDrawer(S, 'searchDeadMo');
  assert(Math.abs(p.silver - (silverBefore + 40)) < 1e-6, '重复点搜尸不得二次发银子');
  assert.strictEqual(US.countItem(p, 'token_mo_letter'), 1);
  assert.strictEqual(US.countItem(p, 'book_mo_notes'), 1);
  assert.strictEqual(p.hasQuHun, true);
  const herb = p.inv.find(it => it.id === 'herb_huanglong');
  assert(herb && herb.ageYears === 88 && herb.energyPool === 12, '遗物转移须保留 ageYears/energyPool 等实例元数据');

  // 韩立已持曲壳时，搜尸不得给玩家变出第二具
  const S2 = uNewW(22), p2 = US.me(S2);
  S2.people.npc_mo.dead = true; S2.people.npc_hanli.hasQuHun = true; p2.hasQuHun = false;
  FRX_RunDrawer(S2, 'searchDeadMo');
  assert(!p2.hasQuHun, '已有其他实体持有曲壳时不得再发一具给玩家');
  const holders = Object.keys(S2.people).filter(uid => S2.people[uid].hasQuHun);
  assert.strictEqual(holders.length, 1, '全场 hasQuHun 持有实体数必须为 1');
});

function FRX_RunDrawer(S, fact) {
  UFRX.UIScene.handleDrawerFact(S, fact, { dataset: {} }, makeCtx());
}

check('UI: mo_aftermath 的 loot 防重复收匣且不凭空发曲魂', () => {
  const S = uNewW(23), p = US.me(S);
  S.people.npc_mo.dead = true; S.people.npc_mo.hasQuHunCorpse = false;
  S.stage = { type: 'mo_aftermath', log: [], looted: false };
  const s0 = p.silver;
  UFRX.Stages.MoClash.afterChoose(S, 'loot');
  const s1 = p.silver;
  assert(s1 > s0, '首次收匣应得银子');
  const r2 = UFRX.Stages.MoClash.afterChoose(S, 'loot');
  assert.strictEqual(r2.ok, false, '二次收匣必须被拒');
  assert.strictEqual(p.silver, s1, '二次收匣不得二次发银子');
  assert.strictEqual(US.countItem(p, 'token_mo_letter'), 1);
  assert.strictEqual(!!p.hasQuHun, false, '墨尸身无曲壳标记且玩家原本无壳时不凭空发曲魂');
});

check('UI: digBottle 落点守卫 + findBottle/stealHan 推钟死亡守卫', () => {
  const S = uNewW(24), p = US.me(S);
  p.location = 'shenshou';
  S.world.bottle.ownerUid = null; S.world.bottle.spot = 'dropped_at:qingniu';
  const day0 = S.day;
  const rDig = UFRX.Engine.Actions.digBottle(S);
  assert.strictEqual(rDig.ok, false);
  assert.strictEqual(S.day, day0, '瓶子掉在别的节点时掘神手谷土坑不得白推 4 天');
  assert(rDig.msg.indexOf('青牛') >= 0, '应提示玩家去实际掉落点寻找');

  // findBottle：瓶掉在青牛镇时寻瓶也不应隔空到手
  p.location = 'shenshou';
  FRX_RunDrawer(S, 'findBottle');
  assert(S.world.bottle.ownerUid !== p.uid, '掉落在别处的瓶子不得在神手谷原地捡到');

  // stealHan 推钟途中死亡：不得拿药
  const S2 = uNewW(25), p2 = US.me(S2);
  p2.location = 'shenshou';
  const origAdv2 = UActions.advanceTime;
  UActions.advanceTime = function (st, days) { st.day += (days || 1); st.people[st.playerUid].dead = true; st.people[st.playerUid].hp = 0; st.pendingRebirth = { day: st.day }; return { ok: true }; };
  try {
    FRX_RunDrawer(S2, 'stealHan');
    assert.strictEqual(US.countItem(p2, 'herb_huanglong'), 0, 'stealHan 推钟中途死亡不得继续塞药');
  } finally { UActions.advanceTime = origAdv2; }

  // findBottle 推钟中途死亡：瓶不得转给死人
  const S3 = uNewW(26), p3 = US.me(S3);
  p3.location = 'shenshou';
  S3.world.bottle.ownerUid = null; S3.world.bottle.spot = 'buried_soil';
  UActions.advanceTime = function (st, days) { st.day += (days || 1); st.people[st.playerUid].dead = true; st.people[st.playerUid].hp = 0; st.pendingRebirth = { day: st.day }; return { ok: true }; };
  try {
    FRX_RunDrawer(S3, 'findBottle');
    assert.strictEqual(S3.world.bottle.ownerUid, null, 'findBottle 推钟中途死亡后不得把瓶挂到死人名下');
  } finally { UActions.advanceTime = origAdv2; }
});

check('UI: main.js 不再引用不存在的 G.S.player，地图连线渲染无死 BFS', () => {
  const mainSrc = fs.readFileSync(path.join(SRC, 'ui/main.js'), 'utf8');
  assert.strictEqual(mainSrc.indexOf('G.S.player.location'), -1, 'main.js 不得再引用不存在的 G.S.player.location');
  assert.strictEqual(mainSrc.indexOf('const onPath = G.selectedNode && FRX.Data.findPath(p.location, G.selectedNode) &&'), -1, '地图连线死 onPath BFS 必须删除');
  // 图钉点击：用带 place 非节点名的传闻与真实点击委托验证不抛 TypeError（ui_smoke 全量覆盖）
});

console.log('\nfoundation_guard_verify 全部通过：' + passed + ' 组断言全绿。');
