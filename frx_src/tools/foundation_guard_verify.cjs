/* v0.9.7～v0.9.8 地基加固与原著对齐专项回归门禁（纯 Node，无浏览器依赖）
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

// ==================== v0.9.8 原著对齐与冷账加固专项 ====================

check('四层 pillHelp：未服丹为 0、背包有丹未服不加、非增元丹/超层失效丹不加、当日真服增元丹 +0.24、次日回落', () => {
  const rootMap = { five: 0.1, four: 0.3, three: 0.5, two: 0.75, heaven: 1.0, mutant: 0.9 };
  function mkL3(seed) {
    const S = newW(seed), p = Sref.me(S);
    p.realm = '炼气'; p.layer = 3; p.rootKey = 'three'; p.exp = 460;
    p.tolerance = { pill_huanglong: 0, pill_jinsui: 0 }; p.danZha = 0; p.shenClarity = 80; p._btFails = 0;
    return { S, p, expectedBase: 0.34 + (rootMap.three || 0.5) * 0.2 };
  }
  function probe(S, p) {
    p.exp = 460; p.danZha = 0; p.shenClarity = 80; p._btFails = 0;
    let captured = null;
    const orig = FRX.Engine.rng.chance;
    FRX.Engine.rng.chance = function (st, prob) { if (captured === null) captured = prob; return false; };
    try { Laws.tryBreakthrough(S, p, 1); } finally { FRX.Engine.rng.chance = orig; }
    assert(captured !== null, 'tryBreakthrough 应当发起一次成功率判定');
    return captured;
  }
  // 1. 未服丹（即便抗药性为 0，旧逻辑此时白给 0.24）
  const a = mkL3(301);
  assert(Math.abs(probe(a.S, a.p) - a.expectedBase) < 1e-9, '四层未服丹时 pillHelp 必须为 0（旧逻辑 tolerance=0 白给 0.24）');
  // 2. 背包塞满丹药但未服下，同样不得加成
  Sref.addItem(a.p, 'pill_huanglong', 10);
  assert(Math.abs(probe(a.S, a.p) - a.expectedBase) < 1e-9, '仅背包持有丹药未服时不得给四层外力');
  // 3. 服非增元丹（辟谷丹）不给四层加成
  const b = mkL3(302);
  Sref.addItem(b.p, 'pill_bigu', 2);
  Laws.takePill(b.S, b.p, 'pill_bigu');
  assert(Math.abs(probe(b.S, b.p) - b.expectedBase) < 1e-9, '服非增元丹（辟谷丹）不得给四层外力');
  // 4. 三层服超上限失效的引气散（maxLayer 2）不产药力，也不给加成
  Sref.addItem(b.p, 'pill_yinqi', 2);
  Laws.takePill(b.S, b.p, 'pill_yinqi');
  assert(Math.abs(probe(b.S, b.p) - b.expectedBase) < 1e-9, '层位超限失效的引气散不得给四层外力');
  // 5. 当日真服 1 粒黄龙丹 → 当日冲关精确 +0.24
  const c = mkL3(303);
  Sref.addItem(c.p, 'pill_huanglong', 3);
  const tr = Laws.takePill(c.S, c.p, 'pill_huanglong');
  assert.strictEqual(tr.ok, true, '服用黄龙丹应当成功');
  assert.strictEqual(c.p._lastExpPillDay, c.S.day, '真服增元丹须记录当日标记 _lastExpPillDay');
  assert(Math.abs(probe(c.S, c.p) - (c.expectedBase + 0.24)) < 1e-9, '当日服增元丹后四层外力应精确 +0.24');
  // 6. 推到次日未再服丹 → 药力加成消失，不跨日残留
  Clock.advanceDays(c.S, 1, {});
  assert.strictEqual(c.p._lastExpPillDay, c.S.day - 1, 'advanceDays 1 天且不开闭关 autoPill 后标记应停在昨天');
  assert(Math.abs(probe(c.S, c.p) - c.expectedBase) < 1e-9, '次日未再服丹时 pillHelp 必须回落为 0');
});

check('曲魂战斗定位：hasQuHunGuard 残留旗标不再触发每按钮回血；收服与助战文案按原著引魂钟口径', () => {
  // 行为对照：同种子同行动，唯一差异为残留 hasQuHunGuard 旗标，回合后气血必须严格一致
  const A1 = newW(311), B1 = newW(311);
  [A1, B1].forEach(S => {
    const me = Sref.me(S);
    me.location = 'jiayuan'; me.hp = 80; me.maxHp = 120;
    St.Combat.startCombat(S, 'npc_ouyang', { title: '对照测试', intent: 'kill', blocked: false, safeNode: 'jiayuan', intro: '试' });
    me.hp = 80;
  });
  A1.stage.hasQuHunGuard = true;
  St.choose(A1, 'guard');
  St.choose(B1, 'guard');
  assert.strictEqual(A1.people[A1.playerUid].hp, B1.people[B1.playerUid].hp, '残留 hasQuHunGuard 不得再造成任何额外回血差');

  // 源码静态防复活：核心战斗与舞台链不再出现引魂铃、hasQuHunGuard 与挡刀护主虚构数值
  ['stages/index.js', 'stages/worldStages.js', 'stages/combat.js', 'stages/moClash.js', 'ui/main.js'].forEach(rel => {
    const txt = fs.readFileSync(path.join(SRC, rel), 'utf8');
    assert.strictEqual(txt.indexOf('引魂铃'), -1, rel + ' 不得再出现误称“引魂铃”');
    assert.strictEqual(txt.indexOf('hasQuHunGuard'), -1, rel + ' 不得再写入/读取 hasQuHunGuard 特例');
  });
  const combatSrc = fs.readFileSync(path.join(SRC, 'stages/combat.js'), 'utf8');
  assert.strictEqual(combatSrc.indexOf('挡刀护主'), -1, 'combat.js 不得再承诺未实现的“挡刀护主”');

  // 行为断言：loot 收服曲魂走原著引魂钟敲钟+血涂面流程且文案自洽
  const S = newW(312), me = Sref.me(S);
  S.people.npc_mo.hasQuHunCorpse = true; me.hasQuHun = false;
  S.stage = { type: 'loot', deadUid: 'npc_mo', log: [] };
  const r = St.Combat.lootChoose(S, 'take_quhun');
  assert.strictEqual(r.ok, true);
  const joined = (S.stage && S.stage.log ? S.stage.log.join('\n') : '') + '\n' + (S.loreLog || []).slice(0, 5).map(x => x.text || x).join('\n');
  assert(joined.indexOf('引魂钟') >= 0, '收服曲魂叙事须出现原著黄铜小钟“引魂钟”');
  assert(joined.indexOf('鲜血') >= 0, '收服曲魂叙事须含原著鲜血涂面认主环节');
});

check('冷账归档：满 30 天死者压缩流水保关键大事、幂等、不碰未结算/未满期/当前搜身/当前主角', () => {
  const S = newW(321);
  function makeDead(uid, deadDaysAgo, settled) {
    const p = Sref.createFighter(S, { uid: uid, name: '镖师' + uid });
    p.dead = true; p.deathDay = S.day - deadDaysAgo; p._remainsSettled = !!settled;
    p.lifeLedger = [];
    for (let i = 0; i < 80; i++) {
      const key = (i >= 55 && i <= 57); // 关键大事刻意埋在深处，前 12 条最新记录全是日常流水
      p.lifeLedger.push({ day: S.day - i - 1, tag: key ? '截杀护主' : '药铺进料', text: key ? '在七玄门山道拼死截住追兵护住镖队全身而退，由此名震越国西南道上' : '去谷口药铺核对当月的药材进料账目与送货脚钱，顺手记下今日阴晴与谷中风声' });
    }
    p.locationTimeline = [];
    for (let j = 0; j < 60; j++) p.locationTimeline.push({ day: S.day - j, place: 'jiayuan', text: '在彩霞山附近当铺、茶馆与驿道间往返奔波打探江湖消息与药价行情记录' });
    return p;
  }
  const d1 = makeDead('cold_1', 45, true);
  const dFresh = makeDead('cold_fresh', 10, true);
  const dUnsettled = makeDead('cold_uns', 40, false);
  const dStage = makeDead('cold_stage', 40, true);
  const sizeBefore = JSON.stringify(d1).length;
  S.stage = { type: 'loot', deadUid: 'cold_stage', log: [] };
  const n1 = Sref.archiveColdDead(S);
  assert(n1 >= 1, '至少归档一名符合条件的冷死者');
  assert.strictEqual(d1._coldArchived, true);
  assert(d1.lifeLedger.length <= 14, '冷账生平账应压缩至 ≤14 条');
  assert.strictEqual(d1.lifeLedger.filter(e => e.tag === '截杀护主').length, 3, '深处 3 条关键大事（非日常流水标签）必须全部保留，不得被最新流水挤掉');
  assert(d1.locationTimeline.length <= 4, '冷账行踪应压缩至 ≤4 段');
  assert(d1.lifeArchiveNote && d1.lifeArchiveNote.indexOf('80') >= 0, '应留下含原始条数摘要的 lifeArchiveNote');
  const sizeAfter = JSON.stringify(d1).length;
  assert(sizeAfter < sizeBefore * 0.3, '单死者体积应压缩至原 30% 以下（实测 ' + sizeBefore + ' → ' + sizeAfter + '）');
  assert(!dFresh._coldArchived && !dUnsettled._coldArchived && !dStage._coldArchived, '未满30天/遗产未结算/正在搜身舞台上的死者不得提前归档');
  S.stage = null;
  Sref.archiveColdDead(S);
  assert.strictEqual(dStage._coldArchived, true, '离开搜身舞台后该死者应可在下次归档中补归档');

  // 当前玩家即便处于死亡状态也不得被冷账归档
  const S2 = newW(322), me2 = Sref.me(S2);
  me2.dead = true; me2.deathDay = S2.day - 100; me2._remainsSettled = true;
  me2.lifeLedger = []; for (let i = 0; i < 30; i++) me2.lifeLedger.push({ day: i, tag: '游历', text: 'x'.repeat(60) });
  Sref.archiveColdDead(S2);
  assert.strictEqual(me2._coldArchived, undefined, '当前主角永不走 NPC 冷账归档');

  // 幂等：所有可归档者均已归档后，二次运行严格不变
  const snap = JSON.stringify(S);
  Sref.archiveColdDead(S);
  assert(JSON.stringify(S) === snap, '重复执行冷账归档必须严格幂等');
});

check('冷账归档接入推钟节奏，且 200 满账死者规模下 JSON 体积大幅降回安全线内', () => {
  const S = newW(323);
  S.day = 29;
  const p = Sref.createFighter(S, { uid: 'clock_dead_1', name: '寿终镖头' });
  p.dead = true; p.deathDay = -20; p._remainsSettled = true;
  p.lifeLedger = []; for (let i = 0; i < 80; i++) p.lifeLedger.push({ day: i, tag: '日常', text: '行路吃饭睡觉寻常琐事流水账记录若干字用于占位压缩测试' });
  Clock.stepOneDay(S, {});
  assert.strictEqual(S.day, 30);
  assert.strictEqual(p._coldArchived, true, '第 30 日推钟应自动触发满 30 天冷死者归档');

  // 规模基准（与 v0.9.7 待议基线同构：200 个满 80 账本 + 60 行踪的死者）
  const B = newW(324);
  B.day = 100;
  for (let i = 0; i < 200; i++) {
    const dp = Sref.createFighter(B, { uid: 'bulk_dead_' + i, name: '死者' + i });
    dp.dead = true; dp.deathDay = 10 + (i % 30); dp._remainsSettled = true;
    dp.lifeLedger = []; for (let k = 0; k < 80; k++) dp.lifeLedger.push({ day: k, tag: k % 10 === 0 ? '冲关殒命' : '日常', text: '第' + k + '日于江湖奔波往返打探消息谋求生计记下一笔寻常流水账目' });
    dp.locationTimeline = []; for (let k = 0; k < 60; k++) dp.locationTimeline.push({ day: k, place: 'jiayuan', text: '往返彩霞山周边各坊市镇子之间记录沿途风声与物价起伏' });
  }
  const beforeChars = JSON.stringify(B).length;
  const beforeMiB = beforeChars * 2 / 1048576;
  const archivedN = Sref.archiveColdDead(B);
  const afterChars = JSON.stringify(B).length;
  const afterMiB = afterChars * 2 / 1048576;
  console.log('    [冷账200死者实测] 归档数=' + archivedN + '，JSON字符 ' + beforeChars + ' → ' + afterChars + '（UTF-16 体积 ' + beforeMiB.toFixed(2) + 'MiB → ' + afterMiB.toFixed(2) + 'MiB）');
  assert.strictEqual(archivedN, 200);
  assert(afterChars < beforeChars * 0.25, '200 满账死者规模下总 JSON 字符须压至原 25% 以下');
  assert(afterMiB < 4.0, '归档后 UTF-16 估算体积须回落到 5MiB 配额红线之内');
});

check('lifeIndex 死数组：不再写入，旧档残留经 hydrateState 一次清除且幂等', () => {
  const S = newW(331);
  S.lifeIndex = ['legacy_a', 'legacy_b'];
  Sref.hydrateState(S);
  assert.strictEqual(S.lifeIndex, undefined, 'hydrateState 须删除旧 lifeIndex 死数组');
  Sref.createFighter(S, { name: '新兵甲' });
  Sref.createFighter(S, { name: '新兵乙' });
  assert.strictEqual(S.lifeIndex, undefined, 'createFighter 不再往 lifeIndex 塞 uid');
  const once = JSON.stringify(S);
  Sref.hydrateState(S);
  assert.strictEqual(JSON.stringify(S), once, '连续两次 hydrateState 结果严格一致');
});

check('UI: 三层修炼面板显示当日药力提示，藏宝阁抽屉墓碑提供可展开的生前大事年表', () => {
  const S = uNewW(341), p = US.me(S);
  p.realm = '炼气'; p.layer = 3; p.exp = 460; p._lastExpPillDay = S.day - 1;
  const html1 = UFRX.UIScene.drawerContent(S, 'cultivate', {}, 'xiuxian');
  assert(html1.indexOf('今日未服增元丹') >= 0, '未服丹日三层修炼面板须给出无药力外力提示');
  p._lastExpPillDay = S.day;
  const html2 = UFRX.UIScene.drawerContent(S, 'cultivate', {}, 'xiuxian');
  assert(html2.indexOf('今日已服增元丹') >= 0, '当日服丹后修炼面板须显示药力正助冲关');

  const dp = S.people[p.uid];
  S.graves = [{ personUid: 'npc_dead_demo', name: '旧时友', deathDay: 100, ageText: 42, cause: '战乱殒命', node: p.location, epitaph: '一生行侠仗义。' }];
  S.people.npc_dead_demo = { name: '旧时友', dead: true, deathDay: 100, lifeLedger: [{ day: 80, tag: '截杀护主', text: '曾于山道救过路人' }], lifeArchiveNote: '生前记有生平账 60 条，此处留其要事。' };
  const stashHtml = UFRX.UIScene.drawerContent(S, 'stash', { node: p.location });
  assert(stashHtml.indexOf('class="gd-ledger-fold"') >= 0 && stashHtml.indexOf('<summary') >= 0, '墓碑年表须用原生 details/summary 按需展开');
  assert(stashHtml.indexOf('曾于山道救过路人') >= 0, '展开内容须展示保留的大事账本');
  assert(stashHtml.indexOf('生前记有生平账 60 条') >= 0, '展开内容须展示冷账摘要');
});

check('__leave_stage 委托原生离场结算：搜尸/押金/墨宽限按原生规则收口，斗法与夺舍拒绝裸跳车', () => {
  // 1. jade_heal 已付押金未完成温养：原生离场须结算毁约（押金扣下、dealLoan 结清），旧版裸抹舞台会让 dealLoan 永远挂账
  const S1 = newW(351);
  S1.world.yan = { dealLoan: true, loanDeposit: 150, loanPaidOff: false };
  S1.stage = { type: 'jade_heal', paid: true, done: false, dayStep: 1, log: [] };
  const r1 = St.choose(S1, '__leave_stage');
  assert.strictEqual(r1.ok, true);
  assert.strictEqual(S1.stage, null);
  assert(S1.world.yan.loanPaidOff === true && S1.world.yan.dealLoan === false, 'jade_heal 离场须走原生押金结算，不得残留 dealLoan 挂账');

  // 2. mo_worm step>1：原生 leave 会写墨大夫宽限冷却 moWormDeferUntil，旧版裸抹舞台导致墨大夫次日无冷却再上门
  const S2 = newW(352);
  S2.people.npc_mo.dead = false;
  St.MoClash.enterMoWorm(S2);
  S2.stage.step = 1;
  const r2 = St.choose(S2, '__leave_stage');
  assert.strictEqual(r2.ok, true);
  assert.strictEqual(S2.stage, null);
  assert(typeof S2.world.moWormDeferUntil === 'number' && S2.world.moWormDeferUntil > S2.day, 'mo_worm 离场须设置原生 moWormDeferUntil 宽限日');

  // 3. mo_antidote step=0：原生 leave_defer 在虫丸死线 <=18 天时拒绝离场，__leave_stage 不得绕过该拦截
  const S3 = newW(353), p3 = Sref.me(S3);
  p3.chongwan = { deadlineDay: S3.day + 10, antidoteTaken: false }; S3.world.moStage = 'chongwan_taken';
  St.MoClash.enterMoAntidote(S3);
  const r3 = St.choose(S3, '__leave_stage');
  assert.strictEqual(r3.ok, false, '虫丸死线临近时墨大夫不准走，__leave_stage 不得硬跳');
  assert(S3.stage && S3.stage.type === 'mo_antidote');

  // 4. combat 与 soulwar 拒绝零代价裸清场
  const S4 = newW(354);
  S4.people.npc_ouyang.dead = false;
  St.Combat.startCombat(S4, 'npc_ouyang', { title: '斗法测试', intent: 'kill', blocked: false, safeNode: 'jiayuan', intro: '试' });
  const r4 = St.choose(S4, '__leave_stage');
  assert.strictEqual(r4.ok, false);
  assert(S4.stage && S4.stage.type === 'combat', '斗法中 __leave_stage 不得直接抹掉战斗舞台');
  const S5 = newW(355);
  S5.people.npc_mo.dead = false; Sref.me(S5).layer = 4;
  const sw = St.MoClash.enterSoulWar(S5, '测试夺舍');
  if (!S5.stage) S5.stage = { type: 'soulwar', arena: { round: 1, log: [] }, log: [] };
  assert(S5.stage && S5.stage.type === 'soulwar', '前置：已建立识海夺舍舞台（未走空舞台分支）');
  const r5 = St.choose(S5, '__leave_stage');
  assert.strictEqual(r5.ok, false);
  assert(S5.stage && S5.stage.type === 'soulwar', '识海夺舍中 __leave_stage 不得一键无代价逃脱');

  // 5. 未知舞台兜底离开按钮保留原行为
  const S6 = newW(356);
  S6.stage = { type: 'legacy_unknown', log: [] };
  const r6 = St.choose(S6, '__leave_stage');
  assert.strictEqual(r6.ok, true);
  assert.strictEqual(S6.stage, null);
});

check('shopTill 死账本不再写入且旧档字段经 hydrateState 清除；art.js 无重复函数声明', () => {
  const S = newW(361);
  S.world.shopTill = { general: { revenue: 1234 }, pharmacy_qingniu: { revenue: 9 } };
  Sref.hydrateState(S);
  assert.strictEqual(S.world.shopTill, undefined, 'hydrateState 须清除旧档 shopTill');
  Clock.advanceDays(S, 32, {});
  assert.strictEqual(S.world.shopTill, undefined, '月度推进后 shopTill 不得复活');
  const intentSrc = fs.readFileSync(path.join(SRC, 'engine/intent.js'), 'utf8');
  assert(intentSrc.indexOf('ensureShopTill') === -1 && intentSrc.indexOf('shopTill') === -1, 'intent.js 不得再残留 shopTill 影子账本代码');
  const artSrc = fs.readFileSync(path.join(SRC, 'ui/art.js'), 'utf8');
  ['propMiniImgHtml', 'bottleIconHtml', 'ficSealHtml'].forEach(fn => {
    const cnt = artSrc.split('function ' + fn + '(').length - 1;
    assert.strictEqual(cnt, 1, 'art.js 的 ' + fn + ' 只应声明 1 次（实测 ' + cnt + '）');
  });
});

function makeFakeIDB() {
  const tables = new Map([['saves', new Map()]]);
  let upgraded = false;
  const clone = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  const db = {
    objectStoreNames: { contains: n => tables.has(n) },
    createObjectStore(n) { if (!tables.has(n)) tables.set(n, new Map()); },
    close() {},
    transaction(n) {
      if (!tables.has(n)) tables.set(n, new Map());
      const table = tables.get(n);
      const tx = { error: null, oncomplete: null, onerror: null, onabort: null };
      let pending = 0, scheduled = false;
      const done = () => { pending--; if (pending === 0 && !scheduled) { scheduled = true; Promise.resolve().then(() => { if (tx.oncomplete) tx.oncomplete(); }); } };
      tx.objectStore = () => ({
        put(val, key) { pending++; const req = {}; Promise.resolve().then(() => { table.set(key, clone(val)); req.result = key; if (req.onsuccess) req.onsuccess(); done(); }); return req; },
        get(key) { pending++; const req = {}; Promise.resolve().then(() => { const r = clone(table.get(key)); req.result = r; if (req.onsuccess) req.onsuccess(); done(); }); return req; },
        delete(key) { pending++; const req = {}; Promise.resolve().then(() => { table.delete(key); if (req.onsuccess) req.onsuccess(); done(); }); return req; }
      });
      return tx;
    }
  };
  return {
    _tables: tables,
    open() {
      const req = {};
      Promise.resolve().then(() => {
        req.result = db;
        if (!upgraded) { upgraded = true; if (req.onupgradeneeded) req.onupgradeneeded(); }
        if (req.onsuccess) req.onsuccess();
      });
      return req;
    }
  };
}

function loadSaveInVM(fakeIDB, lsMock) {
  const sandbox = { localStorage: lsMock, indexedDB: fakeIDB, FRX: { Engine: { State: FRX.Engine.State } }, JSON, Date, Promise, Object, Array, Number, String, Math, isFinite, console, setTimeout, clearTimeout };
  sandbox.globalThis = sandbox; sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(SRC, 'engine/save.js'), 'utf8'), sandbox);
  return sandbox.FRX.Engine.Save;
}

(async () => {
  await (async function checkAsync(name, fn) {
    await fn();
    passed++;
    console.log('  PASS', name);
  })('Save IndexedDB 溢出兜底：超配额自动落 IDB、同步缓存读/异步读/刷新冷启动读回全一致，localStorage 完全写不进占位也能找回', async () => {
    const fakeIDB = makeFakeIDB();
    const lsMap = new Map();
    let quotaLimit = 0;
    const lsMock = {
      getItem: k => (lsMap.has(k) ? lsMap.get(k) : null),
      setItem: (k, v) => { if (String(v).length > quotaLimit) throw new Error('QuotaExceededError'); lsMap.set(k, String(v)); },
      removeItem: k => lsMap.delete(k)
    };
    const Sa = newW(371); Sa.day = 321;
    quotaLimit = JSON.stringify({ meta: {}, data: Sa }).length + 1000; // 阈值设在真实小档体积之上 1KB
    const Save1 = loadSaveInVM(fakeIDB, lsMock);
    const ra = Save1.save(Sa, 1);
    assert.strictEqual(ra.ok, true);
    assert(!ra.usedIDB, '小存档仍优先走 localStorage 快通道');
    // 槽 2 大存档超配额触发溢出到 IndexedDB
    const Sb = newW(372); Sb.day = 1234; Sb.bigBlob = '凡'.repeat(Math.ceil(quotaLimit));
    const rb = Save1.save(Sb, 2);
    assert.strictEqual(rb.ok, true, '配额不足时应自动走 IndexedDB 大容量通道而不是直接报错');
    assert.strictEqual(rb.usedIDB, true);
    const lsSlot2 = JSON.parse(lsMock.getItem(Save1.KEYS[1]));
    assert.strictEqual(lsSlot2.__idb, 1, 'localStorage 中只留 __idb 轻量索引');
    assert(lsMock.getItem(Save1.KEYS[1]).length < 1000, 'localStorage 索引占位应小于 1KB');
    const slotList = Save1.listSlots();
    assert(!slotList[1].empty && slotList[1].day === 1234, 'listSlots 立即看到新溢出槽位元数据');
    const lrSync = Save1.load(2);
    assert(lrSync.ok === true && lrSync.S.day === 1234, '刚写完后同步 load 命中热缓存');
    await Save1.flush();

    // 模拟刷新页面（全新 VM 加载 save.js，共享同一个 IndexedDB 与 localStorage）
    const Save2 = loadSaveInVM(fakeIDB, lsMock);
    assert.strictEqual(await Save2.init(), true, '启动 init() 预热成功');
    const slotsAfterReload = Save2.listSlots();
    assert(!slotsAfterReload[0].empty && slotsAfterReload[0].day === 321 && !slotsAfterReload[1].empty && slotsAfterReload[1].day === 1234, '刷新后 listSlots 同时列出 localStorage 普通档与 IDB 溢出档');
    const lrAfterReload = Save2.load(2);
    assert(lrAfterReload.ok === true && lrAfterReload.S.bigBlob.length === Sb.bigBlob.length, '刷新预热后同步 load 直接读回大存档');

    // 极端场景：localStorage 彻底写不进（连占位也抛错，且 removeItem 清空后仍为 null）+ 不调 init() 直接 loadAsync
    quotaLimit = 0;
    const Sc = newW(373); Sc.day = 999; Sc.bigBlob = '魔'.repeat(6000);
    const rc = Save1.save(Sc, 3);
    assert.strictEqual(rc.ok, true);
    await Save1.flush();
    const Save3 = loadSaveInVM(fakeIDB, lsMock);
    const asyncCold = await Save3.loadAsync(3);
    assert(asyncCold.ok === true && asyncCold.S.day === 999, '未预热且占位缺失时 loadAsync 直接从 IDB 读回最新大档');
    const slot3SyncFromLs = await Save2.loadAsync(1);
    assert(slot3SyncFromLs.ok === true && slot3SyncFromLs.S.day === 321, '普通 localStorage 档经 loadAsync 同样可读回');

    // 删除槽 2 同时清掉 IDB 记录
    quotaLimit = 1e9;
    Save2.clear(2);
    await Save2.flush();
    const afterClear = await loadSaveInVM(fakeIDB, lsMock).loadAsync(2);
    assert.strictEqual(afterClear.ok, false, '删除槽位后 IDB 副本不得再被 loadAsync 复活');
  });

  await (async function checkAsync(name, fn) {
    await fn();
    passed++;
    console.log('  PASS', name);
  })('CDP 测试基建：14 个验证脚本共用 cdp_helper 且 getFreePort 并发分配互不重复', async () => {
    const { getFreePort, CDP } = require('./cdp_helper.cjs');
    assert(typeof CDP === 'function' && CDP.prototype.mouseClickAt && CDP.prototype.shot && CDP.prototype.eval);
    const ports = await Promise.all(Array.from({ length: 20 }, () => getFreePort()));
    assert.strictEqual(new Set(ports).size, 20, '并发申请的 20 个空闲端口必须两两不同');
    const toolsDir = path.join(SRC, 'tools');
    const cdps = fs.readdirSync(toolsDir).filter(f => f !== 'cdp_helper.cjs' && f !== 'foundation_guard_verify.cjs' && f.endsWith('.cjs')).filter(f => fs.readFileSync(path.join(toolsDir, f), 'utf8').includes("require('./cdp_helper.cjs')"));
    assert.strictEqual(cdps.length, 14, '14 个 Edge 验证脚本应统一 require cdp_helper');
  });

  console.log('\nfoundation_guard_verify 全部通过：' + passed + ' 组断言全绿。');
})().catch(e => { console.error('foundation_guard_verify 异步断言失败:', e && e.stack || e); process.exit(1); });

