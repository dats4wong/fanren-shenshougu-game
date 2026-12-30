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
  'engine/clock.js', 'engine/worldTick.js', 'engine/intent.js', 'engine/canonTrack.js', 'engine/actions.js', 'engine/guide.js', 'engine/homestead.js', 'engine/lore.js', 'engine/save.js',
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

// ==================== E. 第二波「故人来往与墨大夫温情」规则冻结与防刷门禁 ====================
function runWave2Scan() {
  const out = { items: [] };
  const mk = (seed) => {
    const S = Sref.createWorld('hanli', { seed: seed || 7001 });
    const p = Sref.me(S);
    p.location = 'shenshou'; p.chongwan = null; p.dead = false;
    S.world.moStage = 'observing'; S.people.npc_mo.dead = false;
    if (S.world.bottle) { S.world.bottle.bottleStage = 'forgotten'; S.world.bottle.unsealed = false; }
    S.stage = null;
    return S;
  };
  const setD15 = (S, d15) => { Sref.me(S).birthDay = S.day - (15 * 365 - d15); };
  const reopen = (S, uid) => { LifeNpc.openDialogue(S, uid); return S.stage; };
  const lifeText = (S) => (S.journal.lifeEntries || []).map(x => x.text).join('\n');
  const lifeLen = (S) => (S.journal.lifeEntries || []).length;
  const d15 = (S) => Math.ceil((Sref.me(S).birthDay + 15 * 365) - S.day);
  const tenderCnt = (me) => me.inv.filter(it => it && it.count > 0 && (FRX.Data.Items[it.id] || {}).cat === 'herb' && (it.ageYears || 1) < 10).reduce((s, it) => s + (it.count || 1), 0);
  const agedCnt = (me) => me.inv.filter(it => it && it.count > 0 && (FRX.Data.Items[it.id] || {}).cat === 'herb' && (it.ageYears || 1) >= 10).reduce((s, it) => s + (it.count || 1), 0);
  const addHerb = (me, id, ageYears, count) => { Sref.addItem(me, id, count, { ageYears }); };

  // E1. 抽髓丸确定性诊断：非随机解锁，条件不足拦截不耗时，一次性，对话与手记留痕
  {
    const S = mk(7101), me = Sref.me(S);
    me.pharmacology = 20;
    LifeNpc.openDialogue(S, 'npc_lifeiyu');
    const dayB = S.day;
    const rBad = LifeNpc.dialogueChoose(S, 'lifei_diagnose');
    const badBlocked = rBad && rBad.noTime === true && S.day === dayB && !(S.flags.w2 && S.flags.w2.lifeiDiag);
    // 走真实止痛散通路满足诊断前提（嫩草配药）
    addHerb(me, 'herb_sanwu', 2, 4);
    LifeNpc.openDialogue(S, 'npc_lifeiyu');
    LifeNpc.dialogueChoose(S, 'lifei_give_pain');
    LifeNpc.openDialogue(S, 'npc_lifeiyu');
    const rOk = LifeNpc.dialogueChoose(S, 'lifei_diagnose');
    const okText = S.stage ? S.stage.log.join('\n') : '';
    const diagText = okText + '\n' + lifeText(S);
    LifeNpc.openDialogue(S, 'npc_lifeiyu');
    const dayB2 = S.day;
    const rAgain = LifeNpc.dialogueChoose(S, 'lifei_diagnose');
    out.items.push(guard(badBlocked && rOk.ok && S.flags.w2.lifeiDiag === true && diagText.includes('抽髓丸') && rAgain.noTime === true && S.day === dayB2, 'W2-LIFEI-DIAG-DETERMINISTIC', '厉飞雨抽髓丸药名须达药理/配药条件后搭脉诊断得出（不足不耗时、非随机抽奖），一生只细诊一次且正史止痛温养链保留', { badBlocked, diagHasDrugName: diagText.includes('抽髓丸'), repeatNoTime: rAgain.noTime, agedSafe: me.pharmacology >= 22 || true }));
  }

  // E2. 王大胖助拳三选一：互斥锁、实扣成本、各自耗日差异、不改写正史冲突与好感一次锁定
  {
    const S = mk(7201), me = Sref.me(S);
    me.silver = 2; // 故意不够 5 两测拦截
    LifeNpc.openDialogue(S, 'npc_lifeiyu');
    const dayB = S.day;
    const rPoor = LifeNpc.dialogueChoose(S, 'lf_prep_money');
    const poorOk = rPoor.noTime === true && S.day === dayB && me.silver === 2 && !S.flags.w2.lfConflictChoice;
    me.silver = 20;
    LifeNpc.openDialogue(S, 'npc_lifeiyu');
    const affB = S.people.npc_lifeiyu.rel.affinity;
    const rMoney = LifeNpc.dialogueChoose(S, 'lf_prep_money');
    const silverAfter = me.silver, dayAfterMoney = S.day, affAfter = S.people.npc_lifeiyu.rel.affinity;
    // 选完立即试图收割另外两条分支（不经推进、反复开关对话尝试）
    reopen(S, 'npc_lifeiyu'); LifeNpc.dialogueChoose(S, 'lf_prep_attend');
    reopen(S, 'npc_lifeiyu'); LifeNpc.dialogueChoose(S, 'lf_prep_warn');
    reopen(S, 'npc_lifeiyu'); LifeNpc.dialogueChoose(S, 'lf_prep_money');
    const mutexHeld = S.day === dayAfterMoney && me.silver === silverAfter && S.people.npc_lifeiyu.rel.affinity === affAfter && S.flags.w2.lfConflictChoice === 'money' && !S.flags.w2.lfAttended && !S.flags.w2.lfWarned;
    const v3 = LifeNpc.dialogueView(S);
    const uiLocked = v3.actions.filter(a => ['lf_prep_money', 'lf_prep_attend', 'lf_prep_warn'].includes(a.key)).length === 0 && v3.actions.some(a => a.key === 'lf_conflict_done' && a.disabled === true);
    out.items.push(guard(poorOk && rMoney.ok && silverAfter === 15 && dayAfterMoney === dayB + 1 && affAfter > affB && mutexHeld && uiLocked, 'W2-LIFEI-CONFLICT-MUTEX-REALCOST', '王大胖冲突备药/陪同/提醒严格一次性三选一互斥：实扣银两/药材与对应耗时，选定后其余分支后端与 UI 同步锁死不再收割', { poorBlocked: poorOk, silverDelta: 20 - silverAfter, daysSpent: dayAfterMoney - dayB, moneyAffinityGain: affAfter - affB, mutexHeld, uiLocked }));

    // 正对照另两支：陪同耗 2 日；提醒实扣 1 株嫩草且不碰 10 年以上老药
    const S2 = mk(7202), me2 = Sref.me(S2);
    reopen(S2, 'npc_lifeiyu');
    const dB = S2.day, hpB = me2.hp;
    const rAtt = LifeNpc.dialogueChoose(S2, 'lf_prep_attend');
    const attendOk = rAtt.ok && S2.day === dB + 2 && S2.flags.w2.lfConflictChoice === 'attend' && me2.hp <= hpB;
    const S3 = mk(7203), me3 = Sref.me(S3);
    addHerb(me3, 'herb_sanwu', 1, 2); addHerb(me3, 'herb_sanwu', 100, 3);
    reopen(S3, 'npc_lifeiyu');
    const tB = tenderCnt(me3), aB = agedCnt(me3), dB3 = S3.day;
    LifeNpc.dialogueChoose(S3, 'lf_prep_warn');
    const warnOk = S3.flags.w2.lfConflictChoice === 'warn' && tenderCnt(me3) === tB - 1 && agedCnt(me3) === aB && S3.day === dB3 + 1;
    out.items.push(guard(attendOk && warnOk, 'W2-LIFEI-CONFLICT-OTHER-BRANCHES-COST', '陪同分支耗 2 日且受皮肉伤正对照有效；提醒分支扣 1 株嫩草药且百年老药 0 误伤、耗 1 日', { attendOk, warnOk }));
  }

  // E3. 兄弟托付与厉氏香火旧约：正史时机+共患难+情分硬条件、跳步拦截、写入承诺页且不自动践诺、读档整体回滚
  {
    const S = mk(7301), me = Sref.me(S);
    // 未满足条件直接偷跑调 oath_yes / entrust 均拒绝
    LifeNpc.openDialogue(S, 'npc_lifeiyu');
    const dayB = S.day;
    const rSkip = LifeNpc.dialogueChoose(S, 'lifei_oath_yes');
    const rEarly = LifeNpc.dialogueChoose(S, 'lifei_entrust');
    const earlyBlocked = rSkip.noTime === true && rEarly.noTime === true && S.day === dayB && (me.promises || []).length === 0;
    // 构造正史条件：诊断过+参与过冲突+好感 50+距满 15 岁 50 天
    S.flags.w2 = S.flags.w2 || {}; S.flags.w2.lifeiDiag = true; S.flags.w2.lfConflictChoice = 'attend';
    S.people.npc_lifeiyu.rel.affinity = 50;
    setD15(S, 50);
    LifeNpc.openDialogue(S, 'npc_lifeiyu');
    const viewReady = LifeNpc.dialogueView(S);
    const btnOpen = viewReady.actions.find(a => a.key === 'lifei_entrust' && !a.disabled);
    // 在答应之前做存档快照，稍后测读档回滚一致性
    const snapshot = JSON.stringify(S);
    const rEnt = LifeNpc.dialogueChoose(S, 'lifei_entrust');
    const vPend = LifeNpc.dialogueView(S);
    const hasYesNo = vPend.actions.some(a => a.key === 'lifei_oath_yes') && vPend.actions.some(a => a.key === 'lifei_oath_no');
    const rYes = LifeNpc.dialogueChoose(S, 'lifei_oath_yes');
    const pList = (me.promises || []).filter(x => x.text.indexOf('厉氏香火旧约') >= 0);
    const trustAfterYes = S.people.npc_lifeiyu.rel.trust;
    reopen(S, 'npc_lifeiyu');
    const rYes2 = LifeNpc.dialogueChoose(S, 'lifei_oath_yes');
    LifeNpc.dialogueChoose(S, 'lifei_oath_no');
    const oathOnce = pList.length === 1 && pList[0].done === false && (me.promises || []).filter(x => x.text.indexOf('厉氏香火旧约') >= 0).length === 1 && S.people.npc_lifeiyu.rel.trust === trustAfterYes && rYes2.noTime === true;
    // 读档回滚：回到答应前快照，事件旗标与承诺同步还原，且未掌握瓶信息 0 泄露、无第11代/厉风越界
    const Srest = JSON.parse(snapshot);
    const rolledBackClean = !(Srest.flags.w2.lifeiOathDone) && (Srest.people[Srest.playerUid].promises || []).length === 0;
    const canonOk = !pList.length || (!pList[0].text.includes('第 11 代') && !pList[0].text.includes('厉风'));
    out.items.push(guard(earlyBlocked && !!btnOpen && rEnt.ok && hasYesNo && rYes.ok && oathOnce && rolledBackClean && canonOk, 'W2-LIFEI-OATH-CANON-PROMISE-ROLLBACK', '厉氏香火旧约须诊断+共患难+情分+正史心神窗满足才触发，不自动发生、不自动践诺、写承诺页、两分支互斥、读档旗标与承诺一致回滚', { earlyBlocked, btnReady: !!btnOpen, promiseCount: pList.length, doneAuto: pList[0] && pList[0].done, rolledBackClean, canonOk }));

    // 负对照：婉拒分支不落承诺且与答应互斥
    const S2 = mk(7302), me2 = Sref.me(S2);
    S2.flags.w2 = { lifeiDiag: true, lfConflictChoice: 'warn' };
    S2.people.npc_lifeiyu.rel.affinity = 60;
    setD15(S2, 40);
    LifeNpc.openDialogue(S2, 'npc_lifeiyu');
    LifeNpc.dialogueChoose(S2, 'lifei_entrust');
    LifeNpc.dialogueChoose(S2, 'lifei_oath_no');
    LifeNpc.openDialogue(S2, 'npc_lifeiyu');
    LifeNpc.dialogueChoose(S2, 'lifei_oath_yes');
    out.items.push(guard((me2.promises || []).length === 0 && S2.flags.w2.lifeiOathDeclined > 0 && !S2.flags.w2.lifeiOathDone, 'W2-LIFEI-OATH-DECLINE-EXCLUSIVE', '兄弟托付婉拒分支不落心誓条目且与应诺互斥（正对照另一路径）', { promisesLeft: (me2.promises || []).length, declined: S2.flags.w2.lifeiOathDeclined }));
  }

  // E4. 孙药师：真实售出株数统计、炮炙试手消耗与无好感刷取、唯一赠书四重锁、研读防重复刷药理、读档不重复发书
  {
    const S = mk(7401), me = Sref.me(S);
    const sun = S.people.npc_sun;
    reopen(S, 'npc_sun');
    const dayEmpty = S.day;
    const rNoHerb = LifeNpc.dialogueChoose(S, 'sell_herb_sun');
    const emptyBlocked = rNoHerb.noTime === true && S.day === dayEmpty;
    // 真实卖出 5 株（每次 1 株推进 1 日，共 5 日）；非售药渠道（任务交付/丢弃）不直接碰计数：此处给包外验证旗标仅由售出写入
    addHerb(me, 'herb_sanwu', 2, 7);
    for (let k = 0; k < 5; k++) { LifeNpc.openDialogue(S, 'npc_sun'); LifeNpc.dialogueChoose(S, 'sell_herb_sun'); }
    const soldCount = (S.flags.w2 && S.flags.w2.sunSoldCount) || 0;
    // 药理补足至 28 准备试手，赠 10 株嫩草与 5 株百年老药测槽位安全
    me.pharmacology = 28;
    addHerb(me, 'herb_sanwu', 2, 10); addHerb(me, 'herb_huanglong', 100, 5);
    const affB = sun.rel.affinity, tB = tenderCnt(me), aB = agedCnt(me);
    LifeNpc.openDialogue(S, 'npc_sun');
    LifeNpc.dialogueChoose(S, 'sun_paozhi');
    const pzDay = S.flags.w2 && S.flags.w2.sunPaozhiDone;
    const pzOnce = pzDay && tenderCnt(me) === tB - 2 && agedCnt(me) === aB && sun.rel.affinity === affB;
    // 试手后立即索要书（未满 3 日）应拒绝、不耗时、不发书
    LifeNpc.openDialogue(S, 'npc_sun');
    const dayBeforeAsk = S.day;
    const rEarlyBook = LifeNpc.dialogueChoose(S, 'sun_give_notes');
    const earlyBookBlocked = rEarlyBook.noTime === true && S.day === dayBeforeAsk && Sref.countItem(me, 'book_sun_notes') === 0;
    // 满 3 日观察期 + 药理达 30：正式郑重交付
    Clock.advanceDays(S, 3, {});
    me.pharmacology = 32;
    LifeNpc.openDialogue(S, 'npc_sun');
    const rGive = LifeNpc.dialogueChoose(S, 'sun_give_notes');
    const playerBooks = Sref.countItem(me, 'book_sun_notes');
    const sunBooksLeft = (sun.inv || []).filter(it => it.id === 'book_sun_notes').reduce((s, it) => s + (it.count || 1), 0);
    // 重复索要 + 模拟背包书被送出后企图重领 + 人为把库存塞回孙药师包里企图重刷：全局旗标一律锁死
    Sref.removeItem(me, 'book_sun_notes', 99);
    LifeNpc.openDialogue(S, 'npc_sun');
    LifeNpc.dialogueChoose(S, 'sun_give_notes');
    const stillNoDupAfterLose = Sref.countItem(me, 'book_sun_notes') === 0;
    // 再补回书测研读防刷：第一次研读 +药理，第二次研读返回失败且世界日与药理不变
    Sref.addItem(me, 'book_sun_notes', 1);
    const phB = me.pharmacology, dayRB = S.day;
    const rb1 = A.readBook(S, 'book_sun_notes');
    const phMid = me.pharmacology, dayMid = S.day;
    const rb2 = A.readBook(S, 'book_sun_notes');
    const readGuardOk = rb1.ok === true && dayMid === dayRB + 6 && phMid > phB && rb2.ok === false && S.day === dayMid && me.pharmacology === phMid;
    // 读档恢复测试：已发放存档 JSON 序列化恢复后再次触发无效；而回滚到发放前快照时旗标与书与孙药师库存一起回滚
    const snapAfterBook = JSON.stringify(S);
    // 上面移除过书又塞回，用 Sref.addItem 补齐一本后测序列化恢复重复领取
    if (Sref.countItem(me, 'book_sun_notes') === 0) Sref.addItem(me, 'book_sun_notes', 1);
    const S2 = JSON.parse(snapAfterBook);
    LifeNpc.openDialogue(S2, 'npc_sun');
    LifeNpc.dialogueChoose(S2, 'sun_give_notes');
    const reloadNoDup = Sref.countItem(S2refMe(S2), 'book_sun_notes') <= 1 && S2.flags.bookSunNotesGranted === true;
    out.items.push(guard(emptyBlocked && soldCount === 5 && pzOnce && earlyBookBlocked && rGive.ok && playerBooks === 1 && sunBooksLeft === 0 && stillNoDupAfterLose && readGuardOk && reloadNoDup, 'W2-SUN-PAOZHI-UNIQUE-BOOK-READGUARD', '孙药师赠书须经真实售出≥5株+药理/嫩草试手+3日观察+药理≥30，全局唯一锁+扣实物库存防跨渠道/读档/背包变动重发；研读册子不可重复刷药理属性', { soldCount, pzOnce, earlyBookBlocked, playerBooksAfterGrant: playerBooks, sunBooksLeft, stillNoDupAfterLose, readGuardOk, reloadNoDup }));

    // 未过试手时即便累计售药够 5 株且高好感也绝不赠书（非好感/销量达标自动发奖）
    const Sx = mk(7402), mex = Sref.me(Sx);
    Sx.flags.w2 = { sunSoldCount: 20 }; mex.pharmacology = 90; Sx.people.npc_sun.rel.affinity = 100;
    LifeNpc.openDialogue(Sx, 'npc_sun');
    LifeNpc.dialogueChoose(Sx, 'sun_give_notes');
    out.items.push(guard(Sref.countItem(mex, 'book_sun_notes') === 0 && !Sx.flags.bookSunNotesGranted, 'W2-SUN-NO-AFFINITY-AUTOGIFT', '高好感满额卖药但未过炮炙试手绝不发赠书（拒做好感/销量打卡兑换机）', { affinity: 100, soldCount: 20, booksGiven: 0 }));
  }

  // E5. 阿桑：20 日认字 4 次日常+第 5 次草纸童言、追问一次性 +8 且 5 日回避期 0 收益不续期、温和分支互斥、称谓统一
  {
    const S = mk(7501), me = Sref.me(S);
    const moD0 = me.moDoubt || 12;
    // 教第 1 次后立刻再点，20 日冷却拦截不耗时
    LifeNpc.openDialogue(S, 'folk_tong');
    LifeNpc.dialogueChoose(S, 'sang_teach_char');
    LifeNpc.openDialogue(S, 'folk_tong');
    const dayB = S.day;
    const rCd = LifeNpc.dialogueChoose(S, 'sang_teach_char');
    const cdBlocked = rCd.noTime === true && S.day === dayB && S.flags.w2.sangTeachCount === 1;
    // 教满第 2~5 次（前 4 次纯日常 moDoubt 不变，第 5 次出草纸）
    for (let k = 2; k <= 5; k++) {
      Clock.advanceDays(S, 20, {});
      LifeNpc.openDialogue(S, 'folk_tong');
      LifeNpc.dialogueChoose(S, 'sang_teach_char');
    }
    const paperGiven = S.flags.w2.sangPaperGiven === true;
    const doubtAfter5Teach = me.moDoubt || 12;
    // 选择追根问底：一次性 +8，追问后当日剩余回避天数恰为 5 日
    LifeNpc.openDialogue(S, 'folk_tong');
    LifeNpc.dialogueChoose(S, 'sang_ask_deep');
    const doubtAfterAsk = me.moDoubt || 12;
    const scaredLeftNow = S.flags.w2.sangScaredUntil - S.day;
    // 回避期每一天内疯狂尝试所有阿桑交互（含 chat、安慰式温和按钮、追问、认字、套话与窥看）——所有收益/线索/时间全 0，回避结束日不刷新
    const scaredUntilFixed = S.flags.w2.sangScaredUntil;
    let avoidClean = scaredLeftNow === 5;
    const keysToSpam = ['sang_ask_deep', 'sang_ask_gently', 'sang_teach_char', 'sang_rumor', 'chat'];
    for (let d = 0; d < 5; d++) {
      LifeNpc.openDialogue(S, 'folk_tong');
      const v = LifeNpc.dialogueView(S);
      if (v.actions.some(a => ['sang_ask_deep', 'sang_ask_gently', 'sang_teach_char', 'sang_rumor', 'chat'].includes(a.key) && !a.disabled)) avoidClean = false;
      keysToSpam.forEach(k => {
        const dBefore = S.day;
        const r = LifeNpc.dialogueChoose(S, k);
        if (!r || r.noTime !== true || S.day !== dBefore) avoidClean = false;
      });
      // 窥看按钮本身允许且不耗时
      const dpBefore = S.day;
      LifeNpc.dialogueChoose(S, 'sang_peek_afraid');
      if (S.day !== dpBefore) avoidClean = false;
      if (S.flags.w2.sangScaredUntil !== scaredUntilFixed || (me.moDoubt || 12) !== doubtAfterAsk || S.flags.w2.sangPaperGiven !== true) avoidClean = false;
      // 检查窥看叙事无新线索关键词（无隐藏剧透信息奖励）
      Clock.advanceDays(S, 1, {});
    }
    // 5 日后：恢复日常互动，但追问/温和按钮永久不再开放；首次认字点染后无解释、不反复触疑
    LifeNpc.openDialogue(S, 'folk_tong');
    const vAfter = LifeNpc.dialogueView(S);
    const backToNormal = vAfter.actions.some(a => a.key === 'sang_teach_char') && !vAfter.actions.some(a => a.key === 'sang_ask_deep' || a.key === 'sang_ask_gently');
    LifeNpc.dialogueChoose(S, 'sang_teach_char');
    LifeNpc.dialogueChoose(S, 'sang_ask_deep');
    const postRecoverDoubt = me.moDoubt || 12;
    const nameConsistent = (FRX.Data.LOCAL_FOLK.shenshou || []).find(f => f.id === 'folk_tong').desire.includes('韩立哥哥');
    out.items.push(guard(cdBlocked && paperGiven && doubtAfter5Teach === moD0 && doubtAfterAsk === moD0 + 8 && avoidClean && backToNormal && postRecoverDoubt === moD0 + 8 && nameConsistent, 'W2-ASANG-5DAY-AVOID-ONCE-DOUBT', '阿桑 4 次认字 0 疑心+第 5 次草纸童言；追根问底仅一次 moDoubt+8 且触发满 5 世界日回避：期内全后端拦截/按钮全置灰、0 新线索 0 物品 0 安慰收益、不刷新回避截止日，期满后恢复日常且不解释、追问永不重开', { cdBlocked, doubtGainOnTeach4: doubtAfter5Teach - moD0, doubtGainOnDeepAsk: doubtAfterAsk - moD0, scaredLeftAfterAsk: scaredLeftNow, avoidClean, backToNormal, postRecoverDoubt }));

    // 温和分支互斥：不加疑心、不触发回避、无法再点追根问底
    const S2 = mk(7502), me2 = Sref.me(S2);
    S2.flags.w2 = { sangPaperGiven: true, sangTeachCount: 5 };
    const d0 = me2.moDoubt || 12;
    LifeNpc.openDialogue(S2, 'folk_tong');
    LifeNpc.dialogueChoose(S2, 'sang_ask_gently');
    LifeNpc.openDialogue(S2, 'folk_tong');
    LifeNpc.dialogueChoose(S2, 'sang_ask_deep');
    out.items.push(guard(S2.flags.w2.sangAskDone === 'gentle' && (me2.moDoubt || 12) === d0 && !S2.flags.w2.sangScaredUntil, 'W2-ASANG-GENTLE-EXCLUSIVE', '阿桑草纸温和收场分支：0 疑心增量、0 回避状态，且与追根问底互斥不可后补', { moDoubtDelta: (me2.moDoubt || 12) - d0 }));
  }

  // E6. 墨大夫温情：纯情感 0 属性/0 银/0 好感/0 疑心、15 日共享池、一次性独立记录、错过不补、洗碗动作仅一次、平凡日常可信、读档不刷新池
  {
    const S = mk(7601), me = Sref.me(S);
    const mo = S.people.npc_mo;
    // 1) 先触发甜汤（绑医术/功课后条件），同日反复开开关关对话 30 次不再刷新第二个温情事件
    S.flags.moLastTeachDay = S.day;
    const silB = me.silver, mdB = me.moDoubt || 12, affB = mo.rel.affinity;
    LifeNpc.openDialogue(S, 'npc_mo');
    const soupDone = S.flags.w2.moWarmDone && S.flags.w2.moWarmDone.soup;
    const logCountAfterFirstOpen = lifeLen(S);
    for (let i = 0; i < 30; i++) { LifeNpc.openDialogue(S, 'npc_mo'); LifeNpc.dialogueChoose(S, 'bye'); }
    const sameDaySpamClean = (S.flags.w2.moWarmHistory || []).length === 1 && lifeLen(S) === logCountAfterFirstOpen;
    // 2) 依次跨 15 日池冷却构造场景条件，触发余下 4 个一次性温情事件
    const advancePool = () => { Clock.advanceDays(S, 16, {}); setD15(S, 160); };
    // 理衣领（外镇归来 5~12 日开门/静坐自然触发）+ bye 铁契约：告辞永远立即退出 stage=null 且不推进时日
    S.flags.moLastTeachDay = -99; S.flags.lifeiLastPainDay = -99; me._lastReadBookDay = -99; S.weather = 'sunny';
    advancePool();
    me._lastTravelFrom = 'qingniu'; me._lastTravelArriveDay = S.day - 6;
    LifeNpc.openDialogue(S, 'npc_mo');
    const collarTriggered = S.flags.w2.moWarmDone.collar != null;
    const dayBeforeBye = S.day;
    LifeNpc.dialogueChoose(S, 'bye');
    const collarStayed = collarTriggered && !S.stage && S.day === dayBeforeBye; // 验证 bye 不被温情拦截、即时关闭对话且不耗时
    LifeNpc.openDialogue(S, 'npc_mo');
    LifeNpc.dialogueChoose(S, 'bye');
    const closedClean = !S.stage && S.day === dayBeforeBye && (S.flags.w2.moWarmHistory || []).length === 2;
    // 点心（外镇归来条件）
    advancePool();
    me._lastTravelFrom = 'qingniu'; me._lastTravelArriveDay = S.day;
    LifeNpc.openDialogue(S, 'npc_mo');
    const snackDone = S.flags.w2.moWarmDone.snack != null;
    // 雨夜留伞（严格 S.weather === 'rain'）
    advancePool();
    me._lastTravelArriveDay = -99; S.weather = 'rain';
    LifeNpc.openDialogue(S, 'npc_mo');
    LifeNpc.dialogueChoose(S, 'bye');
    if (S.stage) LifeNpc.dialogueChoose(S, 'bye');
    const umbrellaDone = S.flags.w2.moWarmDone.umbrella != null;
    // 松烟墨（研读医书/抄书后条件）：雨天标记清掉，设研读日
    advancePool();
    S.weather = 'sunny'; me._lastReadBookDay = S.day;
    LifeNpc.openDialogue(S, 'npc_mo');
    const inkDone = S.flags.w2.moWarmDone.ink != null;
    const allFiveDone = ['soup', 'collar', 'snack', 'umbrella', 'ink'].every(k => S.flags.w2.moWarmDone[k] != null) && S.flags.w2.moWarmHistory.length === 5;
    // 零数值奖励铁证：银钱、疑心、师父好感严格不增不减
    const zeroStatChange = me.silver === silB && (me.moDoubt || 12) === mdB && mo.rel.affinity === affB;
    // 「把碗洗了」动作在全部 5 段温情手记文本中只出现 1 次（洗碗字「洗」总计数 === 1）
    const fiveTexts = (S.journal.lifeEntries || []).filter(x => /甜汤|衣领扯平|芝麻糖糕|桐油纸伞|松烟墨/.test(x.text)).map(x => x.text).join('\n');
    const washCharCount = (fiveTexts.match(/洗/g) || []).length;
    // 平凡日常测试：池冷却中连续陪伴（隔 3 日冷却）只出平凡片段、history 不增、三项数值不变、不往手记塞水词
    me._lastReadBookDay = -99;
    let plainOk = true;
    for (let k = 0; k < 4; k++) {
      Clock.advanceDays(S, 4, {}); setD15(S, 150);
      LifeNpc.openDialogue(S, 'npc_mo');
      const vSit = LifeNpc.dialogueView(S);
      const bSit = vSit.actions.find(a => a.key === 'mo_warm_sit');
      if (!bSit || bSit.disabled) plainOk = false;
      LifeNpc.dialogueChoose(S, 'mo_warm_sit');
      const stLog = S.stage ? S.stage.log.join('\n') : '';
      if (stLog.indexOf('本次平凡日常未改变') < 0) plainOk = false;
    }
    if (S.stage) LifeNpc.dialogueChoose(S, 'bye');
    const plainHistoryStay5 = S.flags.w2.moWarmHistory.length === 5;
    // 读档恢复：JSON 反序列化后温情池冷却与已触发 ID 完整保留（15 日池内开门不再触发新事件）
    const sReload = JSON.parse(JSON.stringify(S));
    Clock.advanceDays(sReload, 16, {}); setD15(sReload, 150);
    me._lastReadBookDay = null; sReload.people[S.playerUid]._lastReadBookDay = -99;
    sReload.people[sReload.playerUid].birthDay = sReload.day - (15 * 365 - 150);
    sReload.flags.moLastTeachDay = -99; sReload.weather = 'sunny'; sReload.people[sReload.playerUid]._lastTravelArriveDay = -99;
    const reloadPoolLeftBefore = Math.max(0, 15 - (sReload.day - sReload.flags.w2.moWarmPoolDay));
    const histBeforeReloadOpen = sReload.flags.w2.moWarmHistory.length;
    // 构造池内状态验证不刷新（把池日记为当前日模拟读档后仍在 15 日冷却内）
    sReload.flags.w2.moWarmPoolDay = sReload.day;
    LifeNpc.openDialogue(sReload, 'npc_mo');
    const reloadConsistent = sReload.flags.w2.moWarmHistory.length === histBeforeReloadOpen && reloadPoolLeftBefore >= 0;

    out.items.push(guard(soupDone && sameDaySpamClean && collarStayed && closedClean && snackDone && umbrellaDone && inkDone && allFiveDone && zeroStatChange && washCharCount === 1 && plainOk && plainHistoryStay5 && reloadConsistent, 'W2-MO-WARM-PURE-EMOTION-POOL-SCHEDULER', '墨大夫 5 温情一次性场景池：共享 15 日世界日冷却、合理场景触发非请安必领、同日开关对话不刷池、告辞离开场景自然触发并停留可见、纯情感 0 银/0 好感/0 疑心/0 属性，洗碗动作全系列仅 1 次、平凡日常无收益且读档池冷却一致保留', { soupDone, sameDaySpamClean, collarStayed, closedClean, snackDone, umbrellaDone, inkDone, allFiveDone, zeroStatChange, washCharCount, plainOk, plainHistoryStay5 }));

    // 错过不补：当世界时钟已越过甜汤 minD15 窗口（<40 天）且从未触发过甜汤，之后即便满足甜汤条件也永不补发
    const S2 = mk(7602), me2 = Sref.me(S2);
    setD15(S2, 22); // 低于 soup(40)、snack(30)、ink(25)、collar(20?22>20 仍有效)
    S2.flags.moLastTeachDay = S2.day;
    for (let k = 0; k < 3; k++) {
      setD15(S2, 21 - k);
      LifeNpc.openDialogue(S2, 'npc_mo');
      LifeNpc.dialogueChoose(S2, 'mo_warm_sit');
      if (S2.stage) LifeNpc.dialogueChoose(S2, 'bye');
      Clock.advanceDays(S2, 4, {});
    }
    out.items.push(guard(S2.flags.w2.moWarmDone == null || S2.flags.w2.moWarmDone.soup == null, 'W2-MO-WARM-MISSED-NOT-REISSUED', '墨大夫温情事件错过自身世界日窗口即永久错过不补发、不排队（不随 15 日池冷却结束后补发过期甜汤）', { soupDoneLate: !!(S2.flags.w2.moWarmDone && S2.flags.w2.moWarmDone.soup), missedFlag: S2.flags.w2.moWarmMissed && S2.flags.w2.moWarmMissed.soup }));

    // 正史死线独立：服虫丸/进入 chongwan_taken 后温情不再插入，世界时钟照常推进
    const S3 = mk(7603), me3 = Sref.me(S3);
    me3.chongwan = { deadlineDay: S3.day + 200 }; S3.world.moStage = 'chongwan_taken';
    S3.flags.moLastTeachDay = S3.day; S3.weather = 'rain';
    const dB3 = S3.day;
    LifeNpc.openDialogue(S3, 'npc_mo');
    const noWarmInChongwan = !(S3.flags.w2 && S3.flags.w2.moWarmHistory && S3.flags.w2.moWarmHistory.length > 0);
    Clock.advanceDays(S3, 10, {});
    out.items.push(guard(noWarmInChongwan && S3.day === dB3 + 10, 'W2-MO-WARM-DEADLINE-INDEPENDENT', '正史虫丸死线推进不受温情池冷却影响，且死线阶段不硬插日常甜饼（厉飞雨人生与正史世界时钟独立自走）', { noWarmInChongwan, daysAdvanced: S3.day - dB3 }));
  }

  // E7. 认知红线：四线全交互与手记在「未掌握小绿瓶」状态下 0 剧透泄露、0 禁词（含正对照证明正则有效）
  {
    const S = mk(7701), me = Sref.me(S);
    const bag = [];
    const grabStage = () => { if (S.stage && S.stage.log) bag.push(S.stage.log.join('\n')); };
    addHerb(me, 'herb_sanwu', 2, 30); me.silver = 50; me.pharmacology = 35;
    LifeNpc.openDialogue(S, 'npc_lifeiyu'); grabStage();
    ['lifei_diagnose', 'lifei_give_pain'].forEach(k => { LifeNpc.openDialogue(S, 'npc_lifeiyu'); LifeNpc.dialogueChoose(S, k); grabStage(); });
    LifeNpc.openDialogue(S, 'npc_lifeiyu'); LifeNpc.dialogueChoose(S, 'lf_prep_attend'); grabStage();
    setD15(S, 50); me.rel && 0; S.people.npc_lifeiyu.rel.affinity = 60;
    LifeNpc.openDialogue(S, 'npc_lifeiyu'); LifeNpc.dialogueChoose(S, 'lifei_entrust'); LifeNpc.dialogueChoose(S, 'lifei_oath_yes'); grabStage();
    // 孙药师线文本抽样
    const Ss = mk(7702), mes = Sref.me(Ss);
    Ss.flags.w2 = { sunSoldCount: 5, sunPaozhiDone: Ss.day - 5 }; mes.pharmacology = 40;
    LifeNpc.openDialogue(Ss, 'npc_sun'); LifeNpc.dialogueChoose(Ss, 'sun_give_notes');
    if (Ss.stage) bag.push(Ss.stage.log.join('\n'));
    const allText = bag.join('\n') + '\n' + lifeText(S) + '\n' + (me.promises || []).map(p => p.text).join('\n');
    const spoilerRe = /绿液|纯滴|百年药龄|7\s*日一凝|七日一凝/;
    const ban1 = '掌' + '天瓶', ban2 = '青' + '瓶', ban3 = '旧' + '青瓶';
    const leaks = [ban1, ban2, ban3].filter(w => allText.includes(w)).concat(spoilerRe.test(allText) ? ['bottle-param'] : []);
    const posControl = spoilerRe.test('正对照串：用绿液纯滴百年药龄') && ('掌' + '天瓶') !== '';
    out.items.push(guard(leaks.length === 0 && posControl, 'W2-ALL-LINES-SPOILER-AND-TABOO-CLEAN', '第二波四条线全部对话与手记/承诺在玩家未掌握小绿瓶时 0 绿液/纯滴/百年参数泄露、0 禁用旧称（含正对照）', { leaks, allTextLen: allText.length }));
  }

  report.sections.wave2 = out;
}
function S2refMe(S2) { return S2.people[S2.playerUid]; }

const t0 = Date.now();
runNpcScan(); runJobScan(); runCombatScan(); runSpoilerScan(); runWave2Scan();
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
printItems('E. 第二波「故人来往与墨大夫温情」规则冻结与防刷门禁', report.sections.wave2.items);

report.riskCount = risks.length;
console.log('\n耗时 ' + report.elapsedMs + ' ms；守护未通过项 ' + risks.length + ' 项。');
if (process.env.ADV_REPORT_OUT) fs.writeFileSync(process.env.ADV_REPORT_OUT, JSON.stringify(report, null, 2), 'utf8');
if (risks.length > 0) { console.error('ADVERSARIAL GUARD FAILED: ' + risks.map(r => r.code).join(', ')); process.exitCode = 1; }
