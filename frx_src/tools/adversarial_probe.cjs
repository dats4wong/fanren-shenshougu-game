/* 恶意玩家钻空子与数值/认知安全压测守护门禁 v2.0（正式回归测试：node frx_src/tools/adversarial_probe.cjs）
 * v1.1 为风险探针；v2.0 在推荐修复包落地后转为正式防回归守护：
 *   1) 验证漏洞已被堵死（冷却拦截、软顶/封顶、嫩草槽位直扣不伤珍藏、交公账按进境起疑、差事接取与交付地约束）；
 *   2) 正对照证明正常玩法与核心功能未被误杀（隔冷却后再配药/切磋仍有效、功力暴涨仍会被师父追问、护盾方案A吸收逻辑正常）；
 *   3) 小绿瓶未探明常显剧透扫描覆盖 flowData 全步骤（含 d6/t2 等），带掌握后正对照；硬注入 guideMode 与真实 setGuideMode 入口均覆盖。
 * 退出码：存在任何 FAIL/HIGH/MED 未达标项时 process.exitCode = 1。
 */
'use strict';
const path = require('path');
const fs = require('fs');

const SRC = path.resolve(__dirname, '..');
[
  'data/items.js', 'data/scenes.js', 'data/npcs.js', 'data/era.js',
  'engine/rng.js', 'engine/state.js', 'engine/laws.js', 'engine/martial.js', 'engine/duoshe.js',
  'engine/clock.js', 'engine/worldTick.js', 'engine/actions.js', 'engine/guide.js', 'engine/homestead.js', 'engine/lore.js', 'engine/save.js',
  'stages/combat.js', 'stages/moClash.js', 'stages/worldStages.js', 'stages/lifeNpc.js', 'stages/index.js',
  'ui/art.js', 'ui/sceneActions.js'
].forEach(f => { try { require(path.join(SRC, f)); } catch (e) { console.warn('[load warn] ' + f + ': ' + e.message); } });

if (!globalThis.FRX.UIArt) {
  globalThis.FRX.UIArt = new Proxy({}, { get: (t, k) => (k === 'STORY_ILLUS' ? {} : () => '') });
}

const FRX = globalThis.FRX;
const Sref = FRX.Engine.State, A = FRX.Engine.Actions, Laws = FRX.Engine.Laws, Guide = FRX.Engine.Guide, Clock = FRX.Engine.Clock;
const LifeNpc = FRX.Stages.LifeNpc, Combat = FRX.Stages.Combat, UIScene = FRX.UIScene;

const report = { generatedAt: new Date().toISOString(), version: 'v2.0-guard', sections: {} };
function guard(ok, code, desc, evidence) { return { level: ok ? 'PASS' : 'HIGH', code, desc, evidence }; }

// ==================== A. NPC 对话互动防刷守护 ====================
function runNpcScan() {
  const out = { items: [] };

  // A0 对照基线：纯闭关 100 日 maxHp 自然增长
  {
    const S = Sref.createWorld('hanli', { seed: 201 }); const p = Sref.me(S);
    p.chongwan = null; const hpMax0 = p.maxHp;
    A.advanceTime(S, 100, 'cultivate');
    out.baseline = { days: 100, maxHpDelta: +(p.maxHp - hpMax0).toFixed(2) };
  }

  // A1 切磋 spar：连刷被冷却拦截；隔 4 日正常切磋受气血软顶约束且仍涨实战心得
  {
    const S = Sref.createWorld('hanli', { seed: 202 }); const p = Sref.me(S);
    p.chongwan = null; S.world.moStage = 'free'; S.people.npc_mo.dead = true;
    LifeNpc.openDialogue(S, 'npc_lifeiyu');
    const maxHp0 = p.maxHp, d0 = S.day;
    let firstOk = 0;
    for (let i = 0; i < 100; i++) { const r = LifeNpc.dialogueChoose(S, 'spar'); if (r && r.ok !== false) firstOk++; }
    const spamGain = p.maxHp - maxHp0;
    // 隔冷却正对照 + 软顶测试：每 5 日切磋一次跑 20 次
    const S2 = Sref.createWorld('hanli', { seed: 2022 }); const p2 = Sref.me(S2);
    p2.chongwan = null; S2.world.moStage = 'free'; S2.people.npc_mo.dead = true;
    p2.maxHp = 150; // 接近炼气三层软顶 180，验证到顶即停
    const hpCap = 120 + p2.layer * 20;
    let spacedSuccess = 0;
    for (let k = 0; k < 20; k++) {
      LifeNpc.openDialogue(S2, 'npc_lifeiyu');
      const r = LifeNpc.dialogueChoose(S2, 'spar');
      if (r && r.ok !== false) spacedSuccess++;
      LifeNpc.dialogueChoose(S2, 'bye');
      Clock.advanceDays(S2, 5, {});
    }
    out.items.push(guard(firstOk === 1 && spamGain <= 1 && S.day - d0 <= 2, 'GUARD-SPAR-COOLDOWN', '切磋连刷 100 次仅首次生效并受 4 日冷却拦截（不白扣时日）', { spamOkCount: firstOk, spamMaxHpGain: spamGain, daysConsumedBySpam: S.day - d0 }));
    out.items.push(guard(p2.maxHp <= hpCap && spacedSuccess >= 15, 'GUARD-SPAR-SOFTCAP', '隔 5 日正常切磋依然有效（正对照），但气血上限不超过当前境界软顶 ' + hpCap, { hpCap, maxHpAfter20Spaced: p2.maxHp, spacedSuccessCount: spacedSuccess }));
  }

  // A2 止痛散：冷却拦截 + 药理练手 60 软顶 / 全局 95 封顶 + 药份 6 份上限（含隔冷却正对照）
  {
    const S = Sref.createWorld('hanli', { seed: 203 }); const p = Sref.me(S);
    p.chongwan = null; p.silver = 500; p.pharmacology = 25;
    S.world.moStage = 'free'; S.people.npc_mo.dead = true;
    LifeNpc.openDialogue(S, 'npc_lifeiyu');
    Sref.addItem(p, 'herb_ku', 2);
    const r1 = LifeNpc.dialogueChoose(S, 'lifei_give_pain');
    let extraOk = 0;
    for (let i = 0; i < 20; i++) { Sref.addItem(p, 'herb_ku', 2); const r = LifeNpc.dialogueChoose(S, 'lifei_give_pain'); if (r && r.ok !== false) extraOk++; }
    out.items.push(guard(r1.ok !== false && extraOk === 0, 'GUARD-PAIN-COOLDOWN', '止痛散 5 日冷却生效：配过一次后冷却期内连续调用全部拒绝且不扣嫩草', { firstOk: r1.ok !== false, extraDuringCooldown: extraOk }));

    // 隔 6 日配一次 + 消耗药份：跑 30 轮验证药理软顶 60 与药份不超 6
    const S3 = Sref.createWorld('hanli', { seed: 2033 }); const p3 = Sref.me(S3);
    p3.chongwan = null; p3.silver = 500; p3.pharmacology = 20;
    S3.world.moStage = 'free'; S3.people.npc_mo.dead = true;
    for (let k = 0; k < 30; k++) {
      LifeNpc.openDialogue(S3, 'npc_lifeiyu');
      Sref.addItem(p3, 'herb_ku', 2);
      LifeNpc.dialogueChoose(S3, 'lifei_give_pain');
      // 模拟玩家隔几次拿药份换武艺：满了就扣掉 4 份（等价于已兑换）
      const lt = S3.flags.lifeiTrade;
      if (lt && lt.pillStock >= 6) lt.pillStock -= 4;
      LifeNpc.dialogueChoose(S3, 'bye');
      Clock.advanceDays(S3, 6, {});
    }
    out.items.push(guard(p3.pharmacology <= 60, 'GUARD-PAIN-PHARM-SOFTCAP60', '隔冷却连配 30 次止痛散，药理练手不超过 60 软上限（不直通无限加斗药分）', { pharmacologyAfter30: p3.pharmacology, cap: 60 }));
  }

  // A3 嫩草槽位直扣：绝不误伤同 id 百年老药；无嫩草时自动走银钱支路
  {
    const S2 = Sref.createWorld('hanli', { seed: 2031 }); const p2 = Sref.me(S2);
    p2.chongwan = null; p2.silver = 50;
    // 故意在数组首尾都放同 id 的百年药（测试 removeItem 从尾部删的陷阱）
    p2.inv = [{ id: 'herb_sanwu', count: 3, ageYears: 120 }, { id: 'herb_ku', count: 5, ageYears: 1 }, { id: 'herb_sanwu', count: 2, ageYears: 100 }];
    LifeNpc.openDialogue(S2, 'npc_lifeiyu');
    LifeNpc.dialogueChoose(S2, 'lifei_give_pain');
    const agedLeft = Sref.countItem(p2, 'herb_sanwu');
    const tenderLeft = Sref.countItem(p2, 'herb_ku');
    // 第二轮（跨冷却后）：背包只剩百年药，应走银钱支路保住百年药
    Clock.advanceDays(S2, 6, {});
    p2.inv = [{ id: 'herb_sanwu', count: 4, ageYears: 120 }];
    const s0 = p2.silver;
    LifeNpc.openDialogue(S2, 'npc_lifeiyu');
    LifeNpc.dialogueChoose(S2, 'lifei_give_pain');
    const agedLeft2 = Sref.countItem(p2, 'herb_sanwu');
    out.items.push(guard(agedLeft === 5 && tenderLeft === 3 && agedLeft2 === 4 && s0 - p2.silver >= 1, 'GUARD-PAIN-PROTECT-AGED', '止痛散只消耗 10 年以下嫩草槽位（含同 id 首尾陷阱），无嫩草时走银钱支路，百年珍藏药 0 损失', { agedBefore: 5, agedLeftAfterHerbBranch: agedLeft, tenderLeft: tenderLeft, agedLeftInOnlyOldRound: agedLeft2, silverDeltaOnlyOldRound: +(p2.silver - s0).toFixed(2) }));
  }

  // A4 heal_lifei 搭脉：不清除暗伤根源、不回满，但确实回血（正对照）
  {
    const S = Sref.createWorld('hanli', { seed: 204 }); const p = Sref.me(S);
    p.chongwan = null; p.pharmacology = 10;
    const lf = S.people.npc_lifeiyu;
    lf.chongwan = { takenDay: S.day - 10, deadlineDay: S.day + 200 }; lf.hp = Math.round(lf.maxHp * 0.4);
    const hpB = lf.hp;
    LifeNpc.openDialogue(S, 'npc_lifeiyu');
    LifeNpc.dialogueChoose(S, 'heal_lifei');
    out.items.push(guard(lf.chongwan !== null && lf.hp < lf.maxHp && lf.hp > hpB, 'GUARD-HEAL-LIFEI-NO-ROOT-CLEAR', '搭脉只按药理恢复部分气血，不清空暗伤根源、不直接回满；正常回血功能保留', { hpBefore: hpB, hpAfter: lf.hp, maxHp: lf.maxHp, rootMarkPreserved: lf.chongwan !== null }));
  }

  // A5 金光上人奉承：5 日窗口限制 + 好感 100 封顶
  {
    const S = Sref.createWorld('hanli', { seed: 205 }); const p = Sref.me(S); p.location = 'qingniu';
    const jg = S.people.npc_jinguang;
    if (jg && jg.rel) {
      LifeNpc.openDialogue(S, 'npc_jinguang');
      const aff0 = jg.rel.affinity || 0;
      for (let i = 0; i < 20; i++) LifeNpc.dialogueChoose(S, 'ask_jinguang');
      const spamGain = jg.rel.affinity - aff0;
      for (let k = 0; k < 30; k++) { Clock.advanceDays(S, 6, {}); LifeNpc.openDialogue(S, 'npc_jinguang'); LifeNpc.dialogueChoose(S, 'ask_jinguang'); }
      out.items.push(guard(spamGain <= 6 && jg.rel.affinity <= 100, 'GUARD-JINGUANG-WINDOW-CAP', '奉承金光上人受 5 日窗口限制（连刷只涨首次），长期上限 100 不破', { spamGain, finalAffinity: jg.rel.affinity }));
    }
  }

  // A6 交公账：长期交寻常嫩药药理 ≤95 且不进入 awake；正对照：修为暴涨期会被师父追问
  {
    const S = Sref.createWorld('hanli', { seed: 206 }); const p = Sref.me(S); p.chongwan = null;
    const pharm0 = p.pharmacology || 20, doubt0 = p.moDoubt || 12, mSusp0 = S.world.moSuspicion || 20;
    let deliverOkCount = 0;
    for (let round = 0; round < 100; round++) {
      Sref.addItem(p, 'herb_sanwu', 1);
      LifeNpc.openDialogue(S, 'npc_mo');
      const sBefore = p.silver;
      LifeNpc.dialogueChoose(S, 'mo_deliver');
      if (p.silver > sBefore) deliverOkCount++;
      LifeNpc.dialogueChoose(S, 'bye');
      A.advanceTime(S, 3, 'normal');
      if (p.dead) break;
    }
    out.items.push(guard(deliverOkCount >= 10 && p.pharmacology <= 95 && p.moDoubt < 70, 'GUARD-DELIVER-NO-FALSE-AWAKE', '安分交寻常嫩药 300 日：药理封顶 ≤95，个人疑心 moDoubt 不因例行问功净增到看破杀机（moSuspicion 正常下降）', { deliverSuccessCount: deliverOkCount, pharmacology: p.pharmacology, moDoubtStart: doubt0, moDoubtAfter: p.moDoubt, moAwarenessTierAfter: Guide.moAwareness(S).tier, worldMoSuspicionAfter: S.world.moSuspicion }));

    // 正对照：10 日周期内修为暴涨 ≥30，师父必须起疑追问
    const S2 = Sref.createWorld('hanli', { seed: 2062 }); const p2 = Sref.me(S2); p2.chongwan = null;
    const dStart = p2.moDoubt || 12;
    Sref.addItem(p2, 'herb_sanwu', 3);
    LifeNpc.openDialogue(S2, 'npc_mo'); LifeNpc.dialogueChoose(S2, 'mo_deliver'); LifeNpc.dialogueChoose(S2, 'bye');
    Clock.advanceDays(S2, 11, {});
    p2.exp = (p2.exp || 0) + 60; // 模拟这 10 天功力猛增
    LifeNpc.openDialogue(S2, 'npc_mo'); LifeNpc.dialogueChoose(S2, 'mo_deliver'); LifeNpc.dialogueChoose(S2, 'bye');
    out.items.push(guard(p2.moDoubt > dStart, 'GUARD-DELIVER-REAL-PROGRESS-PROBES', '正对照：若这 10 天内功力真有大进（+60 真元），师父问功起疑机制正常触发', { moDoubtStart: dStart, moDoubtAfterFastGain: p2.moDoubt }));
  }
  report.sections.npc = out;
}

// ==================== B. 差事榜守护 ====================
function runJobScan() {
  const out = { items: [] };
  {
    const S = Sref.createWorld('hanli', { seed: 301 }); const p = Sref.me(S); p.chongwan = null;
    p.location = 'jiayuan';
    const accRemote = Guide.acceptJob(S, 'j_qxm_escort');
    p.location = 'caimen';
    const accAtDeliver = Guide.acceptJob(S, 'j_qxm_escort');
    p.location = 'qingniu';
    const accQingniu = Guide.acceptJob(S, 'j_qxm_escort');
    const delAtPickup = Guide.deliverJob(S, 'j_qxm_escort');
    p.location = 'caimen';
    const d0 = S.day, s0 = p.silver;
    const del = Guide.deliverJob(S, 'j_qxm_escort');
    out.items.push(guard(!accRemote.ok && !accAtDeliver.ok && accQingniu.ok && !delAtPickup.ok && del.ok && p.silver > s0, 'GUARD-ESCORT-NODES', '护送差事须在青牛镇/神手谷接货、亲自到彩霞山交付；嘉元城远程接与彩霞山原地自接自交均拒绝，正常异地交接领奖畅通（正对照）', { acceptFromJiayuanRemoteOk: accRemote.ok, acceptAtDeliverNodeOk: accAtDeliver.ok, acceptQingniuOk: accQingniu.ok, deliverAtPickupNodeOk: delAtPickup.ok, deliverAtCaimenOk: del.ok, daysSpentOnArrivalDelivery: S.day - d0 }));
  }
  {
    const S = Sref.createWorld('hanli', { seed: 302 }); const p = Sref.me(S); p.chongwan = null; p.location = 'shenshou';
    Guide.acceptJob(S, 'j_qxm_patrol');
    S.day = S.guideData.activeJobs.j_qxm_patrol.dueDay - 1;
    const r = Guide.deliverJob(S, 'j_qxm_patrol');
    out.items.push({ level: 'INFO', code: 'INFO-JOB-START-BEFORE-DUE', desc: '按拍板保留规则：限期内开始交割的差事，办事耗时跨期仍正常结算（不扣货坑玩家），UI 已写明契约。', evidence: { deliverOk: r.ok } });
  }
  {
    const S = Sref.createWorld('hanli', { seed: 303 }); const p = Sref.me(S); p.chongwan = null; p.location = 'qingniu';
    const j = Guide.jobById('j_sun_sanwu');
    if (j) {
      Guide.ensure(S);
      for (let k = 0; k < 40; k++) {
        delete S.guideData.cooldowns[j.id];
        Sref.addItem(p, j.need[0].id, j.need[0].count);
        Guide.acceptJob(S, j.id); Guide.deliverJob(S, j.id);
      }
      const aff = S.people.npc_sun.rel.affinity;
      out.items.push(guard(aff <= 100, 'GUARD-JOB-SUN-AFF-CAP100', '孙药师差事好感统一 Math.min(100) 封顶，40 单不破上限', { affinityAfter40Jobs: aff }));
    }
  }
  report.sections.jobs = out;
}

// ==================== C. 护盾叠甲极限压测（保留防退化验证） ====================
function runCombatScan() {
  const out = { matchups: [] };
  const GAMES = 200;
  function makeMatch(seedOffset, meLayer, foeLayer) {
    const S = Sref.createWorld('hanli', { seed: 1000 + seedOffset });
    const me = Sref.me(S);
    me.chongwan = null; me.layer = meLayer; me.realm = '炼气';
    me.maxMp = Math.round(50 + meLayer * 12); me.mp = me.maxMp;
    me.maxHp = Math.round(85 + meLayer * 10); me.hp = me.maxHp;
    me.inv = []; me.location = 'shenshou';
    const foe = JSON.parse(JSON.stringify(S.people.npc_ouyang));
    foe.uid = 'test_foe'; foe.dead = false; foe.name = '测试修士·炼气' + foeLayer + '层';
    foe.realm = '炼气'; foe.layer = foeLayer;
    foe.maxHp = Math.round(85 + foeLayer * 12); foe.hp = foe.maxHp;
    foe.maxMp = Math.round(45 + foeLayer * 12); foe.mp = foe.maxMp; foe.inv = [];
    foe.personality = Object.assign({}, foe.personality || {}, { riskAversion: 5, greed: 10 });
    S.people.test_foe = foe;
    Combat.startCombat(S, 'test_foe', { blocked: true, windup: true });
    return S;
  }
  const stratList = [
    ['pureStrike', '纯抢攻流'],
    ['smartWindupGuard', '常规凝盾（敌蓄势才凝盾，其余抢攻）'],
    ['stackShieldThenFight', '恶意先叠厚盾（叠到 100 盾再攻，盾低于 40 再叠）'],
    ['turtle160', '极限苟盾（攒到 160 盾才出手 1 次，其余全凝盾）']
  ];
  for (const sc of [{ name: '同层：炼气3层 vs 炼气3层', meL: 3, foeL: 3 }, { name: '小越级：炼气3层 vs 炼气4层', meL: 3, foeL: 4 }, { name: '大越级：炼气3层 vs 炼气6层', meL: 3, foeL: 6 }]) {
    const row = { scenario: sc.name, strategies: {} };
    for (const [key, label] of stratList) {
      let wins = 0, losses = 0, escaped = 0, timeouts = 0, turnsSum = 0, hpLossSum = 0, maxShieldSeen = 0;
      for (let g = 0; g < GAMES; g++) {
        const S = makeMatch(sc.meL * 10000 + sc.foeL * 100 + g, sc.meL, sc.foeL);
        const me = Sref.me(S), maxHp0 = me.maxHp;
        let phase = 'stack', turn = 0;
        while (S.stage && S.stage.type === 'combat' && turn < 200) {
          turn++;
          const sh = me._guardShield || 0;
          let act = 'strike';
          if (key === 'pureStrike') act = 'strike';
          else if (key === 'smartWindupGuard') act = S.stage.foeWindup === 1 ? 'guard' : 'strike';
          else if (key === 'stackShieldThenFight') {
            if (phase === 'stack' && sh >= 100) phase = 'hit';
            else if (phase === 'hit' && sh < 40) phase = 'stack';
            act = phase === 'stack' ? 'guard' : 'strike';
          } else if (key === 'turtle160') act = sh >= 160 ? 'strike' : 'guard';
          const r = Combat.combatChoose(S, act);
          maxShieldSeen = Math.max(maxShieldSeen, me._guardShield || 0);
          if (r.won) { wins++; break; }
          if (r.defeated || me.dead) { losses++; break; }
          if (r.left || r.fledFoe || r.hanLiFledSmoke || (!S.stage || S.stage.type !== 'combat')) { escaped++; break; }
        }
        if (turn >= 200) timeouts++;
        turnsSum += turn; hpLossSum += Math.max(0, maxHp0 - Math.max(0, me.hp));
      }
      row.strategies[key] = { label, winRate: +(wins / GAMES * 100).toFixed(1) + '%', lossRate: +(losses / GAMES * 100).toFixed(1) + '%', nonLethalExitRate: +(escaped / GAMES * 100).toFixed(1) + '%', timeoutRate: +(timeouts / GAMES * 100).toFixed(1) + '%', avgTurns: +(turnsSum / GAMES).toFixed(1), avgMaxHpLost: Math.round(hpLossSum / GAMES), peakShieldRemaining: maxShieldSeen };
    }
    const baseWin = parseFloat(row.strategies.pureStrike.winRate), turtWin = parseFloat(row.strategies.turtle160.winRate), stackWin = parseFloat(row.strategies.stackShieldThenFight.winRate);
    row.verdict = guard(!(turtWin - baseWin >= 20 || stackWin - baseWin >= 20), 'GUARD-COMBAT-NO-TURTLE-META', '恶意叠盾胜率未压过常规抢攻，无叠盾无敌漏洞', { baseWinPct: baseWin, stackWinPct: stackWin, turtleWinPct: turtWin });
    out.matchups.push(row);
  }
  report.sections.combat = out;
}

// ==================== D. 小绿瓶未探明全路径剧透穿透守护 ====================
function runSpoilerScan() {
  const out = { items: [], positiveControl: {} };
  const PATTERNS = [
    { re: /掌天瓶/, label: '真名「掌天瓶」' },
    { re: /青瓶/, label: '禁用代称「青瓶」' },
    { re: /纯滴/, label: '未掌握常显「纯滴」术语' },
    { re: /(绿液|绿水|液滴|小瓶.{0,4}液).{0,12}(催熟|百年|100\s*年|加.{0,4}年)/, label: '点破绿液催熟百年功效' },
    { re: /一滴.{0,6}(百年|100\s*年)/, label: '点破一滴百年药龄' },
    { re: /(每\s*(7|七)\s*天|七日|隔七).{0,8}(凝|一滴|绿液|液滴)/, label: '泄露 7 日一凝周期参数' },
    { re: /催.{0,4}百年灵药|催熟的好药|催熟的百年|百年灵药.{0,6}开炉/, label: '细步流未掌握即教催百年灵药' },
    { re: /稀释\s*\d+\s*倍/, label: '泄露稀释配比参数' }
  ];
  function stripCanonKeys(obj) {
    if (Array.isArray(obj)) return obj.map(stripCanonKeys);
    if (obj && typeof obj === 'object') {
      const o = {};
      Object.keys(obj).forEach(k => { if (k !== 'canon' && k !== 'story') o[k] = stripCanonKeys(obj[k]); });
      return o;
    }
    return obj;
  }
  function stripFoldedCanonHtml(html) {
    // 注意：.tl-canon / .fsc-canon 在页面上是直接可见的段落（非 display:none 隐藏块），绝不可剔除！
    // 仅当玩家显式开启 forceSpoilerPreview=true 时，tl-canon/fsc-canon 才允许显示原著考据剧透。
    return String(html || '');
  }
  function collectVisibleSources(S) {
    const list = [];
    const push = (src, txt, isHtml) => { if (txt) list.push({ src, text: isHtml ? stripFoldedCanonHtml(txt) : String(txt) }); };
    try { push('computeGuide(non-canon,含flowData全步骤)', JSON.stringify(stripCanonKeys(Guide.computeGuide(S))), false); } catch (e) {}
    try {
      for (const loc of ['shenshou', 'caimen', 'qingniu', 'jiayuan', 'wuli']) {
        S.people[S.playerUid].location = loc;
        push('buildActionCards@' + loc, JSON.stringify(UIScene.buildActionCards(S)), false);
      }
      S.people[S.playerUid].location = 'shenshou';
      push('rightRailGuideHtml', UIScene.rightRailGuideHtml(S), true);
      push('eightDayMainCardHtml', UIScene.eightDayMainCardHtml(S), true);
      push('eightDayDrawerStripHtml', UIScene.eightDayDrawerStripHtml(S), true);
    } catch (e) {}
    for (const tab of ['flow', 'craft', 'eight', 'lore']) {
      try { S.flags.guideTab = tab; push('drawer:guide@' + tab, UIScene.drawerContent(S, 'guide', {}, tab), true); } catch (e) {}
    }
    for (const [type, data] of [['bottleMystery', {}], ['farm', { scope: 'shenshou' }], ['cultivate', {}], ['jobs', {}], ['bag', {}], ['origin', { page: 2 }], ['moRoomDoor', {}]]) {
      try { push('drawer:' + type, UIScene.drawerContent(S, type, data), true); } catch (e) {}
    }
    try {
      for (const npcId of ['npc_mo', 'npc_sun', 'npc_lifeiyu', 'npc_hanli']) {
        if (!S.people[npcId] || S.people[npcId].dead) continue;
        LifeNpc.openDialogue(S, npcId);
        const v = LifeNpc.dialogueView(S);
        push('dialogue:' + npcId, v.title + ' ' + (v.narration || []).join(' ') + ' ' + v.actions.map(a => a.label + ' ' + a.sub).join(' '), false);
        LifeNpc.dialogueChoose(S, 'bye');
      }
    } catch (e) {}
    return list;
  }
  function scan(S, label) {
    const texts = collectVisibleSources(S), hits = [];
    for (const c of texts) {
      for (const p of PATTERNS) {
        const m = c.text.match(p.re);
        if (m) hits.push({ src: c.src, pattern: p.label, snippet: c.text.slice(Math.max(0, (m.index || 0) - 18), (m.index || 0) + m[0].length + 22) });
      }
    }
    return guard(hits.length === 0, 'GUARD-BOTTLE-NO-VISIBLE-LEAK', label, { sourceCount: texts.length, hitCount: hits.length, hits: hits.slice(0, 8) });
  }

  // 1) 覆盖 forgotten / absorbing / unsealed × 疑心 12 / 45 / 80 × canon / prep（含绕过 setGuideMode 直接改 flag 的极端兜底）
  for (const stage of ['forgotten', 'absorbing', 'unsealed']) {
    for (const doubt of [12, 45, 80]) {
      for (const gmode of ['canon', 'prep']) {
        const S = Sref.createWorld('hanli', { seed: 401 }); const p = Sref.me(S); p.chongwan = null;
        S.world.bottle.bottleStage = stage; S.world.bottle.unsealed = stage === 'unsealed';
        S.world.bottle.drops = stage === 'absorbing' || stage === 'unsealed' ? 1 : 0;
        p.moDoubt = doubt; S.flags.guideMode = gmode;
        out.items.push(scan(S, `未掌握兜底：stage=${stage}, moDoubt=${doubt}, guideMode=${gmode}（含 flowData 全部细步）`));
      }
    }
  }
  {
    const S = Sref.createWorld('custom', { seed: 402, rootKey: 'four', name: '路人甲' }); const p = Sref.me(S);
    S.world.bottle.bottleStage = 'absorbing'; S.world.bottle.unsealed = false; p.location = 'shenshou';
    out.items.push(scan(S, '自创角色线 stage=absorbing（玩家尚未搞懂小绿瓶）'));
  }
  // 1b) 玩家未主动点任何剧透开关（guideSpoilerOff 默认未设）、未掌握小绿瓶但 awake 的场景，也必须 0 命中年表 tl-canon
  {
    const S = Sref.createWorld('hanli', { seed: 404 }); const p = Sref.me(S); p.chongwan = null;
    S.world.bottle.bottleStage = 'forgotten'; S.world.bottle.unsealed = false; p.moDoubt = 80; delete S.flags.guideSpoilerOff; S.flags.guideMode = 'canon';
    out.items.push(scan(S, '默认剧透开关未动 + 未掌握小绿瓶 + awake：年表与细步全 DOM 可见段落零纯滴/绿液剧透'));
  }
  // 1c) 扫描器强对照：未掌握但玩家显式打开 forceSpoilerPreview=true，必须能扫到年表剧透（证明不剔 div 后扫描有效）
  {
    const S = Sref.createWorld('hanli', { seed: 405 }); const p = Sref.me(S); p.chongwan = null;
    S.world.bottle.bottleStage = 'forgotten'; S.world.bottle.unsealed = false; p.moDoubt = 80; S.flags.guideSpoilerOff = false; S.flags.forceSpoilerPreview = true; S.flags.guideMode = 'canon'; S.flags.guideTab = 'flow';
    const html = UIScene.drawerContent(S, 'guide', {});
    out.items.push(guard(html.includes('纯滴可增百年药龄'), 'GUARD-SPOILER-FORCE-PREVIEW-POSITIVE-CONTROL', '强对照：玩家显式开启 forceSpoilerPreview=true 时原剧透年表确实展开，证明扫描矩阵覆盖年表可见区', { hasTimelineBottleSpoiler: html.includes('纯滴可增百年药龄') }));
  }
  // 2) 真实玩家入口：setGuideMode('prep') 按产品「先知视角」设定自动掌握开盖，并验证掌握后教程正常解锁（正对照）
  {
    const S = Sref.createWorld('hanli', { seed: 403 }); const p = Sref.me(S); p.chongwan = null;
    Guide.setGuideMode(S, 'prep');
    out.items.push(guard(Laws.isBottleMastered(S) === true && Guide.guideMode(S) === 'prep', 'GUARD-PREP-ENTRY-MASTERS-BOTTLE', '真实入口切到周全备战（先知视角）自动掌握开盖（设计内行为），不存在“未开盖却教纯滴”的伪未掌握状态', { mode: Guide.guideMode(S), mastered: Laws.isBottleMastered(S) }));
  }
  // 3) 扫描器正对照：掌握后常显源必须含绿液与纯滴（证明正则能抓到教程泄露）
  {
    const S = Sref.createWorld('hanli', { seed: 499 }); const p = Sref.me(S); p.chongwan = null;
    Laws.masterBottleDirectly(S, p);
    const all = collectVisibleSources(S).map(x => x.text).join('\n');
    out.positiveControl = { masteredSourcesCount: collectVisibleSources(S).length, nonCanonSourcesContainGreenLiquid: all.includes('绿液'), nonCanonSourcesContainPureDrop: all.includes('纯滴'), nonCanonSourcesContainCentury: /百年|100\s*年/.test(all) };
    out.items.push(guard(out.positiveControl.nonCanonSourcesContainGreenLiquid && out.positiveControl.nonCanonSourcesContainPureDrop, 'GUARD-SPOILER-SCANNER-POSITIVE-CONTROL', '正对照：掌握后常显源能被扫描器检测到「绿液/纯滴」，证明未掌握组 0 命中非漏检', out.positiveControl));
  }
  report.sections.spoiler = out;
}

const t0 = Date.now();
runNpcScan(); runJobScan(); runCombatScan(); runSpoilerScan();
report.elapsedMs = Date.now() - t0;

console.log('================ 恶意钻空子与认知安全守护门禁 v2.0 ================');
const risks = [];
function printItems(title, arr) {
  console.log('\n【' + title + '】');
  for (const it of arr) {
    console.log((it.level === 'PASS' ? '[PASS]' : (it.level === 'INFO' ? '[INFO]' : '[FAIL]')) + ' ' + it.code + ' — ' + it.desc);
    if (it.level !== 'INFO') console.log('   数据: ' + JSON.stringify(it.evidence));
    if (it.level !== 'PASS' && it.level !== 'INFO') risks.push(it);
  }
}
printItems('A. NPC 对话互动防刷（含正对照）', report.sections.npc.items);
console.log('   对照基线: 纯闭关 100 日 maxHp 增长 = ' + report.sections.npc.baseline.maxHpDelta);
printItems('B. 差事榜守护', report.sections.jobs.items);
console.log('\n【C. 护盾叠甲（每策略每对局 200 场，防叠甲退化）】');
for (const m of report.sections.combat.matchups) {
  console.log('  ▶ ' + m.scenario + '：' + m.verdict.code + ' ' + (m.verdict.level === 'PASS' ? 'PASS' : 'FAIL') + ' | ' + JSON.stringify(m.verdict.evidence));
  if (m.verdict.level !== 'PASS') risks.push(m.verdict);
}
printItems('D. 小绿瓶未探明常显文案剧透（含 flowData 全步骤与兜底，已剔除剧透开关专属 canon/story 块）', report.sections.spoiler.items);

report.riskCount = risks.length;
console.log('\n耗时 ' + report.elapsedMs + ' ms；守护未通过项 ' + risks.length + ' 项。');
if (process.env.ADV_REPORT_OUT) fs.writeFileSync(process.env.ADV_REPORT_OUT, JSON.stringify(report, null, 2), 'utf8');
if (risks.length > 0) { console.error('ADVERSARIAL GUARD FAILED: ' + risks.map(r => r.code).join(', ')); process.exitCode = 1; }
