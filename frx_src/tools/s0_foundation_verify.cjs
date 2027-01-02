/* v0.9.10 S0 正典年历与真随机地基专项门禁（纯 Node，无浏览器依赖）
 * 运行：node frx_src/tools/s0_foundation_verify.cjs
 * 覆盖：canonTrack 真随机防退化/防 SL、E-046 未筑基精确跌 2 层公式、E-044 胜败双分支实物守恒、
 *       分批自炼 90 天间隔与储备守恒、NPC 自走 13 层圆满冲关门槛、韩立离谷行踪与玩家在场/对话/后山动作一致、
 *       正典底表三短码与内嵌 CANON_EVENTS 防漂移、30 种子纯后台自走官方年历统计门禁。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const SRC = path.resolve(__dirname, '..');
global.window = global;
const ENGINE_ORDER = [
  'data/items.js', 'data/scenes.js', 'data/npcs.js', 'data/era.js',
  'engine/rng.js', 'engine/state.js', 'engine/laws.js', 'engine/martial.js', 'engine/duoshe.js',
  'engine/clock.js', 'engine/worldTick.js', 'engine/intent.js', 'engine/canonTrack.js', 'engine/actions.js', 'engine/guide.js', 'engine/homestead.js', 'engine/lore.js', 'engine/save.js',
  'stages/combat.js', 'stages/moClash.js', 'stages/worldStages.js', 'stages/lifeNpc.js', 'stages/index.js',
  'ui/art.js', 'ui/portraitData.js', 'ui/propData.js', 'ui/sceneArtData.js', 'ui/storyArtData.js', 'ui/panelArtData.js', 'ui/sceneActions.js'
];
ENGINE_ORDER.forEach(f => {
  const p = path.join(SRC, f);
  if (fs.existsSync(p)) require(p);
});

const FRX = globalThis.FRX;
const Sref = FRX.Engine.State, Clock = FRX.Engine.Clock, Laws = FRX.Engine.Laws, CT = FRX.Engine.CanonTrack, CTns = CT;
const LifeNpc = FRX.Stages.LifeNpc;

let passed = 0;
function check(name, fn) { fn(); passed++; console.log('  PASS', name); }
function newGame(seed) { return Sref.createWorld('custom', { name: 'S0门禁员', rootKey: 'four', originNode: 'jiayuan', seed: seed || 12345 }); }
function runToDay(S, targetDay) {
  let guard = 0;
  while (S.day < targetDay && guard++ < 20000) {
    const before = S.day;
    const rep = Clock.advanceDays(S, Math.min(30, targetDay - S.day), { mode: 'sim_canon' });
    if ((rep && rep.stoppedBy) || S.day === before) {
      S.stage = null;
      if (S.day === before) { S.day += 1; FRX.Engine.WorldTick.tickDaily(S, {}); }
    }
    const me = S.people[S.playerUid];
    if (me && me.dead) { me.dead = false; me.hp = me.maxHp || 100; S.pendingRebirth = null; }
  }
  assert(S.day >= targetDay, '世界时钟推进未达标 day=' + S.day + ' target=' + targetDay);
}
function makeCtx() {
  const toasts = [];
  return { toasts, toast(m) { toasts.push(String(m)); }, refresh() {}, refreshDrawer() {}, openDrawer() {}, closeDrawer() {}, afterAdvance() {}, openCustomModal() {}, drawerData: {} };
}

// 1. 真随机核验：自炼 p=0.85 在 60 炉中既有成丹也有废炉，且消耗并持久化 rngState、读档不 SL 刷
check('S0-1 canonTrack 自炼走真实 rng.chance（p=0.85 出现真实废炉与成丹分布），rngState 推进且读档不 SL 刷', () => {
  const S = newGame(77001), hl = S.people.npc_hanli, c = CT.ensureCanonWorld(S);
  const me = S.people[S.playerUid];
  me.location = 'jiayuan';
  S.day = CT.T_RETURN + 40; // 低于 T_ZHUJI_MIN 且远离 E-025/E-044 初始窗口干扰（已过的步骤手动锁完成位）
  c.steps.e025 = true; c.steps.bloodReturn = true; c.steps.e044 = true; c.steps.e046 = true;
  hl.realm = '炼气'; hl.layer = 5; // 不触发 13 层闭关
  hl.inSeclusionForced = false;
  let madeBatches = 0, wasteBatches = 0;
  for (let i = 0; i < 60; i++) {
    c.zhujiHerbReserve = 200;
    c.lastRefineDay = S.day - 90; // 满足 90 天间隔立即开一炉
    hl.canonRetreat = null;
    const beforeGot = hl.zhujiLedger.self_refined.got;
    const beforeRng = S.rngState;
    CT.tickDaily(S);
    assert(S.rngState !== beforeRng, '第 ' + (i + 1) + ' 炉掷骰必须消耗主 rngState（旧假随机不推进 rngState）');
    if (hl.zhujiLedger.self_refined.got > beforeGot) madeBatches++; else wasteBatches++;
    S.day += 91; // 逐炉推进且控制在窗口前
  }
  assert(wasteBatches > 0 && madeBatches > 0, '60 炉须同时出现成丹与废炉（成=' + madeBatches + ' 废=' + wasteBatches + '），证明非 p>=0.5 全成开关');
  assert(madeBatches >= 35 && madeBatches <= 58, '成炉数应符合 p=0.85 二项分布合理区间（实测成 ' + madeBatches + ' 炉）');

  // 防 SL：同状态 JSON 深拷贝恢复后，两次独立读取掷骰序列与后续步完全一致
  const snap = JSON.stringify(S);
  const runOne = (st) => { st.world.canonTrack.zhujiHerbReserve = 200; st.world.canonTrack.lastRefineDay = st.day - 90; CT.tickDaily(st); return { got: st.people.npc_hanli.zhujiLedger.self_refined.got, rng: st.rngState }; };
  const rA = runOne(JSON.parse(snap)), rB = runOne(JSON.parse(snap));
  assert.deepStrictEqual(rA, rB, '同一存档读档两次掷骰结果必须严格一致（rngState 随档保存，不读 Math.random）');
});

// 2. E-046 未筑基精确跌境公式：11→9、2→1、1→1，筑基期→炼气三层；账本干净不点破张铁
check('S0-2 E-046 未筑基跌境按真实层数 -2（11→9、2→1、1→1），筑基仍回炼气三层，玩家账本干净', () => {
  const cases = [
    { realm: '炼气', layer: 11, wantRealm: '炼气', wantLayer: 9 },
    { realm: '炼气', layer: 2, wantRealm: '炼气', wantLayer: 1 },
    { realm: '炼气', layer: 1, wantRealm: '炼气', wantLayer: 1 },
    { realm: '筑基', layer: 2, wantRealm: '炼气', wantLayer: 3 }
  ];
  for (const [i, cs] of cases.entries()) {
    const S = newGame(88000 + i), hl = S.people.npc_hanli;
    S.day = CT.T_E046 + 5;
    hl.realm = cs.realm; hl.layer = cs.layer; hl.inSeclusionForced = false; hl.canonRetreat = null;
    const r = CT.resolveE046(S);
    assert(r && r.ok !== false, 'E-046 正常结算成功（分支 ' + JSON.stringify(cs) + '）');
    assert.strictEqual(hl.realm, cs.wantRealm, cs.realm + cs.layer + ' 跌境后境界应为 ' + cs.wantRealm);
    assert.strictEqual(hl.layer, cs.wantLayer, cs.realm + cs.layer + ' 跌境后层数应为 ' + cs.wantLayer);
    const lastText = hl.lifeLedger.map(x => x.text).join('\n');
    assert(!/待核|本局按|精确原句|非正史/.test(lastText), '玩家可见人生账本不得残留校对批注或工程腔：' + lastText.slice(-240));
    assert(!/张铁/.test(lastText), '玩家可见人生账本绝不出现张铁（防点破曲魂身份）');
  }
});

// 3. E-044 胜/未胜两分支在固定种子集中都真实出现且各自守恒（不点破张铁、不双份印剑）
check('S0-3 E-044 真随机胜/未胜双分支均可达且绿煌剑/曲壳实物守恒', () => {
  let won = null, notWon = null;
  for (let seed = 91001; seed < 91100 && (!won || !notWon); seed++) {
    const S = newGame(seed);
    const hl = S.people.npc_hanli;
    S.day = CT.T_E044;
    hl.realm = '炼气'; hl.layer = 10; hl.exp = 0; hl.shenClarity = 100;
    hl.hasQuHun = true;
    const r = CT.resolveE044(S); // 不传 opts.won，走真实 rndChance
    const branch = r && r.branch;
    const holders = Object.keys(S.people).filter(k => FRX.Engine.State.countItem(S.people[k], 'fabao_lvhuangjian') > 0);
    if (branch === 'recovered_and_won' && !won) won = { S, holders, branch };
    if (branch === 'escaped_without_win' && !notWon) notWon = { S, holders, branch };
  }
  assert(won && notWon, '真随机下 100 种子扫描内必须同时出现胜局与未胜局（旧假随机 p>=0.5 恒成/恒败开关）');
  assert.strictEqual(won.S.people.npc_hanli.hasQuHun, true, '胜局夺回曲壳');
  assert.strictEqual(won.S.world.canonTrack.lvhuangjian.ownerPersonUid, 'npc_hanli', '胜局绿煌剑唯一实物归韩立');
  assert(won.holders.length <= 1, '全场持有绿煌剑实物的个人不得超过 1 人');
  assert.strictEqual(notWon.S.people.npc_hanli.hasQuHun, false, '未胜局曲壳随敌退走，韩立不凭空持有');
  assert(!notWon.S.world.canonTrack.lvhuangjian.ownerPersonUid, '未胜局绿煌剑不归韩立名下（不入个人 owner）');
});

// 4. 分批自炼 90 天间隔与储备守恒（不再 30 天清仓）
check('S0-4 血禁归来后分批自炼间隔 >=90 天，每炉耗 20 储备，批次账与背包实物守恒', () => {
  const S = newGame(96001), hl = S.people.npc_hanli, c = CT.ensureCanonWorld(S);
  S.day = CT.T_RETURN + 50;
  c.steps.e025 = true; c.steps.bloodReturn = true; c.steps.e044 = true;
  hl.realm = '炼气'; hl.layer = 10; // 防自动冲筑基干扰
  c.zhujiHerbReserve = 120; c.lastRefineDay = S.day;
  for (let d = 0; d < 89; d++) { S.day += 1; CT.tickDaily(S); }
  assert.strictEqual(c.zhujiHerbReserve, 120, '90 天间隔未满前不得开第 2 炉（旧 30 天间隔早已清仓多炉）');
  S.day += 1; CT.tickDaily(S); // 第 90 天
  assert.strictEqual(c.zhujiHerbReserve, 100, '第 90 天准时开 1 炉并实扣 20 储备');
  for (let d = 0; d < 89; d++) { S.day += 1; CT.tickDaily(S); }
  assert.strictEqual(c.zhujiHerbReserve, 100, '第 2 个间隔未满 90 天前不得再炼');
  S.day += 1; CT.tickDaily(S);
  assert.strictEqual(c.zhujiHerbReserve, 80, '第 2 炉准时开炼再扣 20');
  const bagN = Sref.countItem(hl, 'pill_zhuji');
  const z = hl.zhujiLedger;
  const ledgerRemain = ['loot_lu', 'sect_grant', 'self_refined', 'unknown_4th'].reduce((s, b) => s + (z[b].got - z[b].used), 0);
  assert.strictEqual(bagN, ledgerRemain, '筑基丹背包实物总数与批次账余额严格相等');
});

// 5. NPC 自走冲筑基须 13 层圆满，手动韩立不被后台代打
check('S0-5 后台自走冲筑基门槛 13 层圆满（12 层拒发且不扣丹），手动韩立不受后台代打', () => {
  const S = newGame(97001), hl = S.people.npc_hanli;
  hl.realm = '炼气'; hl.layer = 12;
  Sref.grantZhujiPill(S, hl, 12, 'self_refined');
  assert.strictEqual(CT.startNpcZhujiRetreat(S, hl), null, '12 层不得发起 8 粒冲筑基闭关');
  assert.strictEqual(Sref.countItem(hl, 'pill_zhuji'), 12, '门槛拒绝时不得扣丹');
  hl.layer = 13;
  const r = CT.startNpcZhujiRetreat(S, hl);
  assert(r && r.pillCount === 8 && typeof r.prob === 'number', '13 层圆满且备 8 粒可发起闭关');
  assert.strictEqual(Sref.countItem(hl, 'pill_zhuji'), 4, '发起时按批次实扣 8 粒');
  const S2 = newGame(97002);
  S2.playerUid = 'npc_hanli';
  const hl2 = S2.people.npc_hanli;
  hl2.realm = '炼气'; hl2.layer = 13;
  Sref.grantZhujiPill(S2, hl2, 12, 'self_refined');
  assert.strictEqual(CT.startNpcZhujiRetreat(S2, hl2), null, '玩家本人操控韩立时后台闭关函数不代打');
});

// 6. 离谷行踪：名单/对话/后山按钮/动作守卫一致，且不误伤离谷前与玩家本人韩立
check('S0-6 韩立 18 岁离谷后不再常驻神手谷（名单/对话/后山按钮一致且动作扑空不推钟不扣物），玩家本人韩立除外', () => {
  const S = newGame(98001), p = Sref.me(S);
  p.location = 'shenshou';
  S.day = 8 * 365 - 1;
  assert.strictEqual(Sref.hanLiWhereabouts(S).away, false, '离谷前韩立在谷');
  assert(LifeNpc.availableNpcsAt(S, 'shenshou').some(n => n.uid === 'npc_hanli'), '离谷前在场名单含韩立');
  const beforeHtml = FRX.UIScene.drawerContent(S, 'backHill', {});
  assert(beforeHtml.includes('data-fact="stealHan"'), '离谷前后山抽屉有盗药按钮');
  LifeNpc.openDialogue(S, 'npc_hanli');
  assert(S.stage && S.stage.type === 'life_dialogue' || (S.stage && S.stage.npcUid === 'npc_hanli'), '离谷前可正常与韩立对话');
  S.stage = null;

  S.day = 8 * 365 + 20;
  const w = Sref.hanLiWhereabouts(S);
  assert.strictEqual(w.away, true, '越历 8 年（韩立 18 岁）后标记已离谷');
  assert(!LifeNpc.availableNpcsAt(S, 'shenshou').some(n => n.uid === 'npc_hanli'), '离谷后神手谷在场名单无韩立');
  assert(!LifeNpc.availableNpcsAt(S, 'caimen').some(n => n.uid === 'npc_hanli'), '离谷后彩门在场名单无韩立');
  const rTalk = LifeNpc.openDialogue(S, 'npc_hanli');
  assert(rTalk && rTalk.ok === false && !S.stage, '离谷后对话被拦截且不开启对话舞台');
  const html = FRX.UIScene.drawerContent(S, 'backHill', {});
  assert(!html.includes('data-fact="scoutHan"') && !html.includes('data-fact="stealHan"') && !html.includes('data-fact="robHan"'), '离谷后后山抽屉隐藏三个针对韩立的按钮');
  assert(html.includes('故人去向 · 韩立'), '后山抽屉给出故人去向说明');
  const npHtml = FRX.UIScene.drawerContent(S, 'nearbyPeople', {});
  assert(npHtml.includes('故人去向 · 韩立') && !npHtml.includes('data-uid="npc_hanli"'), '附近人物抽屉不列韩立但显示故人去向');

  for (const fact of ['scoutHan', 'stealHan', 'robHan']) {
    const d0 = S.day, herb0 = Sref.countItem(p, 'herb_huanglong');
    const ctx = makeCtx();
    FRX.UIScene.handleDrawerFact(S, fact, { dataset: {} }, ctx);
    assert.strictEqual(S.day, d0, fact + ' 扑空拦截不得白推世界日期');
    assert.strictEqual(Sref.countItem(p, 'herb_huanglong'), herb0, fact + ' 扑空不得扣药或发药');
    assert(!S.stage, fact + ' 扑空不得隔空进入与韩立的战斗');
    assert(ctx.toasts.some(t => t.includes('早已不在神手谷')), fact + ' 应给出故人已离谷提示');
  }

  // 玩家本人即韩立时永不把本人判为 away
  const SH = newGame(98002); SH.playerUid = 'npc_hanli'; SH.day = 12 * 365;
  assert.strictEqual(Sref.hanLiWhereabouts(SH).away, false, '玩家本人操控韩立时不误判本人离谷');
});

// 7. 正典短码与 CANON_EVENTS 一致性 + 生成器 --check
check('S0-7 CANON_EVENTS 内嵌 46 段与正典底表 JSON 逐条一致，三短码分布精确（4 T0 / 14 T1 / 32 bg）', () => {
  const j = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs', 'story', 'data', '去乱星海前_S01-S04_世界事件与人物道具正典底表_v1.json'), 'utf8'));
  const evs = j.events_E001_to_E046;
  assert(Array.isArray(CT.CANON_EVENTS) && CT.CANON_EVENTS.length === 46, 'CANON_EVENTS 必须内嵌 46 段');
  CT.CANON_EVENTS.forEach((e, i) => {
    const src = evs[i];
    assert.strictEqual(e.id, 'E-' + String(i + 1).padStart(3, '0'));
    assert.strictEqual(e.startCh, src.start_ch);
    assert.strictEqual(e.endCh, src.end_ch);
    assert.strictEqual(e.ageLabel, src.age_label_canon);
    assert.strictEqual(e.region, src.region);
    assert.strictEqual(e.worldLock, src.world_lock_code);
    assert.strictEqual(e.regionalLock, src.regional_lock_code);
    assert.strictEqual(e.personalLock, src.personal_lock_code);
  });
  const cnt = (fn) => CT.CANON_EVENTS.filter(fn).length;
  assert.strictEqual(cnt(e => e.worldLock === 'T0'), 4, 'worldLock=T0 应为 4 段');
  assert.strictEqual(cnt(e => e.worldLock === 'normal'), 42, 'worldLock=normal 应为 42 段');
  assert.strictEqual(cnt(e => e.regionalLock === 'T1'), 14, 'regionalLock=T1 应为 14 段');
  assert.strictEqual(cnt(e => e.regionalLock === 'bg'), 32, 'regionalLock=bg 应为 32 段');
  assert.strictEqual(cnt(e => e.personalLock === 'T2'), 46, 'personalLock=T2 应为全部 46 段');
  execFileSync(process.execPath, [path.join(SRC, 'tools', 'gen_canon_events.cjs'), '--check'], { stdio: 'pipe' });
});

// 8. 30 种子纯后台自走官方年历统计门禁（对齐 P2：16 六层/18 九层/21 十一层/25 筑基，全程走真实账本）
check('S0-8 30 种子纯后台自走对齐官方年历：墨劫存活高、16/18/21 岁层数中位达标、25 岁 13 层与筑基率高', () => {
  const seeds = 30, targetDays = { 16: 6 * 365, 18: 8 * 365, 21: 11 * 365, 25: 15 * 365 };
  const layersAt = { 16: [], 18: [], 21: [], 25: [] };
  let moSurvive = 0, l13By25 = 0, zjByE046 = 0, e046After = [];
  for (let i = 0; i < seeds; i++) {
    const S = newGame(42001 + i);
    const hl = S.people.npc_hanli;
    const run = (t) => {
      let guard = 0;
      while (S.day < t && guard++ < 20000) {
        const before = S.day;
        const rep = Clock.advanceDays(S, Math.min(30, t - S.day), { mode: 'sim_canon' });
        if ((rep && rep.stoppedBy) || S.day === before) {
          S.stage = null;
          if (S.day === before) { S.day += 1; FRX.Engine.WorldTick.tickDaily(S, {}); }
        }
        const me = S.people[S.playerUid];
        if (me && me.dead) { me.dead = false; me.hp = me.maxHp || 100; S.pendingRebirth = null; }
      }
    };
    run(targetDays[16]); layersAt[16].push(hl.dead ? 0 : hl.layer);
    run(targetDays[18]); layersAt[18].push(hl.layer);
    run(targetDays[21]); layersAt[21].push(hl.layer);
    run(targetDays[25]); layersAt[25].push(hl.layer);
    if (hl.layer >= 13) l13By25++;
    run(CT.T_E046 - 1);
    if (!hl.dead && hl.realm === '筑基') zjByE046++;
    run(CT.T_E046 + 50);
    if (!hl.dead) e046After.push(hl.layer);
    const soulGone = typeof Sref.isSoulGone === 'function' ? Sref.isSoulGone(hl) : false;
    if (!hl.dead && !soulGone) moSurvive++;
  }
  const median = (arr) => { const a = arr.slice().sort((x, y) => x - y); return a[Math.floor(a.length / 2)]; };
  const med = { 16: median(layersAt[16]), 18: median(layersAt[18]), 21: median(layersAt[21]), 25: median(layersAt[25]) };
  console.log('     [30种子实测] 16/18/21/25岁层数中位 = ' + med[16] + '/' + med[18] + '/' + med[21] + '/' + med[25] +
    '；25岁13层圆满 ' + l13By25 + '/' + seeds + '；E-046前筑基 ' + zjByE046 + '/' + seeds + '；E-046后层数分布 ' + JSON.stringify(e046After.reduce((m, v) => { m[v] = (m[v] || 0) + 1; return m; }, {})));
  assert(moSurvive >= 28, '墨劫存活率应 >=28/30（实测 ' + moSurvive + '/30）');
  assert(med[16] >= 5 && med[16] <= 7, '16 岁层数中位应对齐官方六层附近（实测 ' + med[16] + '）');
  assert(med[18] >= 8 && med[18] <= 9, '18 岁层数中位应对齐官方九层附近（实测 ' + med[18] + '）');
  assert(med[21] >= 10 && med[21] <= 12, '21 岁层数中位应在 10～12 层（实测 ' + med[21] + '）');
  assert(l13By25 >= Math.ceil(seeds * 0.85), '25 岁达 13 层圆满比例应 >=85%（实测 ' + l13By25 + '/' + seeds + '）');
  assert(zjByE046 >= Math.ceil(seeds * 0.8), 'E-046 前筑基功成比例应 >=80%（实测 ' + zjByE046 + '/' + seeds + '）');
});

console.log('s0_foundation_verify 全部通过：' + passed + ' 组断言全绿。');
