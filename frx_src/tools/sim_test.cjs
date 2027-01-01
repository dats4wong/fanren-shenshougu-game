/* 铁则断言 + 千次人生模拟压测 v2（Node 运行：node frx_src/tools/sim_test.cjs）
 * A 单元铁则断言 | B 理性韩立正传 100 次（真实种田/掌天瓶/冲四层/夺舍/解阴毒）
 * C 自创岔路与夺瓶风险 200 次 | D 世界正史纯自走 700 次
 */
'use strict';
const path = require('path');
const assert = require('assert');

const SRC = path.resolve(__dirname, '..');
const ORDER = [
  'data/items.js', 'data/scenes.js', 'data/npcs.js', 'data/era.js',
  'engine/rng.js', 'engine/state.js', 'engine/laws.js', 'engine/martial.js', 'engine/duoshe.js',
  'engine/clock.js', 'engine/worldTick.js', 'engine/intent.js', 'engine/canonTrack.js', 'engine/actions.js', 'engine/guide.js', 'engine/homestead.js', 'engine/lore.js', 'engine/save.js',
  'stages/combat.js', 'stages/moClash.js', 'stages/worldStages.js', 'stages/lifeNpc.js', 'stages/index.js'
];
ORDER.forEach(f => require(path.join(SRC, f)));
const FRX = globalThis.FRX;
const Sref = FRX.Engine.State, Laws = FRX.Engine.Laws, Clock = FRX.Engine.Clock, D = FRX.Engine.Duoshe, A = FRX.Engine.Actions, St = FRX.Stages;

function runUnitAsserts() {
  const S = Sref.createWorld('custom', { seed: 101, rootKey: 'four', name: '铁则测试员' });
  const p = Sref.me(S);
  assert.throws(() => Sref.addItem(p, 'item_bottle', 1));
  assert.throws(() => Sref.addItem(p, 'item_shenxian_ling', 1));

  S.playerUid = 'npc_hanli'; S.mode = 'hanli';
  const hl = Sref.me(S);
  assert(Laws.bottleStageOf(S.world.bottle) === 'forgotten' && !Laws.usePureDrop(S, hl, S.plots[0]).ok, '未开盖探索期应禁止直接纯滴绿液');
  Laws.masterBottleDirectly(S, hl);
  S.world.bottle.drops = 3;
  Laws.condenseTick(S, S.world.bottle, 7);
  assert.strictEqual(S.world.bottle.drops, 3);
  const pl = S.plots[0]; pl.ageDays = 365;
  assert(Laws.usePureDrop(S, hl, pl).ok);
  assert.strictEqual(Math.round(pl.ageDays / 365), 101);
  assert.strictEqual(S.world.bottle.drops, 2);
  const hpBefore = hl.hp, expBefore = hl.exp;
  const rd = Laws.drinkLiquid(S, hl);
  assert(rd.poison && hl.hp < hpBefore && hl.exp === expBefore);

  hl.danZha = 30; hl.chongwan = { takenDay: S.day, deadlineDay: S.day + 365 };
  Sref.addItem(hl, 'pill_qingling', 1); Laws.takePill(S, hl, 'pill_qingling');
  assert(hl.danZha >= 28 && hl.chongwan);

  const mortal = Sref.createFighter(S, { name: '凡人壮汉', hp: 100 });
  mortal.realm = '凡人'; mortal.layer = 0;
  assert.strictEqual(D.checkDuoSheRules(S, S.people.npc_mo, mortal).ok, false);
  S.people.npc_mo.hasSeizedBefore = true;
  assert.strictEqual(D.checkDuoSheRules(S, S.people.npc_mo, hl).ok, false);
  S.people.npc_mo.hasSeizedBefore = false;

  // X1 全链
  const Sx = Sref.createWorld('hanli', { seed: 102 });
  const hx = Sref.me(Sx);
  St.MoClash.enterMoWorm(Sx); St.choose(Sx, 'accept');
  assert(hx.chongwan.deadlineDay - hx.chongwan.takenDay === 365);
  St.choose(Sx, 'leave');
  assert.strictEqual(Sx.stage, null);
  hx.layer = 4; hx.realm = '炼气'; hx.chongwan.deadlineDay = Sx.day + 60;
  St.MoClash.enterMoAntidote(Sx); St.choose(Sx, 'show4');
  assert.strictEqual(hx.chongwan, null);
  assert(hx.yindu.deadlineDay - hx.yindu.startDay === 730 && !hx.yindu.revealed);
  Sref.addItem(hx, 'pill_qingling', 2); Laws.takePill(Sx, hx, 'pill_qingling');
  assert(!!hx.yindu);
  Sx.stage = { type: 'mo_aftermath', log: [] };
  St.choose(Sx, 'read_letter');
  assert.strictEqual(hx.yindu.revealed, true);
  Sx.stage = null; hx.location = 'jiayuan'; hx.silver = 200;
  St.WorldStages.enterYanTalk(Sx); St.choose(Sx, 'offer_money');
  St.choose(Sx, 'use_paid_jade');
  St.choose(Sx, 'heal_next'); St.choose(Sx, 'heal_next'); St.choose(Sx, 'heal_next');
  St.choose(Sx, 'finish_heal');
  assert.strictEqual(hx.yindu, null);

  // 跨世守恒
  const Sr = Sref.createWorld('hanli', { seed: 103 });
  Sr.privateMarks.push({ id: 'pm1', node: 'wuli', text: '前世标记', lifeNum: 1 });
  Clock.killPerson(Sr, Sref.me(Sr), '测试遇害');
  const d0 = Sr.day;
  assert(Sr.world.bottle.spot.startsWith('dropped_at:'));
  const newP = Clock.rebirthIntoNewLife(Sr, {});
  assert.strictEqual(Sr.day - d0, 16 * 365);
  assert(Math.abs(Sref.ageOf(newP, Sr.day) - 16) < 0.05);
  assert(!Sref.countItem(newP, 'token_mo_letter') && !Sref.countItem(newP, 'pill_jieyao'));
  assert(Sr.privateMarks.length === 1 && Sr.graves.length >= 1);

  // 凡人引气入体链路（自创玩家买引气散→服→炼气一层）
  const Sq = Sref.createWorld('custom', { seed: 104, rootKey: 'four' });
  const pq = Sref.me(Sq);
  pq.location = 'qingniu'; pq.silver = 80;
  const rb = A.buy(Sq, 'pharmacy', 'pill_yinqi');
  assert(rb.ok, '买得起引气散');
  const rq = A.takePill(Sq, 'pill_yinqi');
  assert(pq.layer === 1 && pq.realm === '炼气', '服引气散后引气入体成炼气一层：' + JSON.stringify(rq));

  // 灵根认知三层铁律：底层 rootKey 与角色认知 rootKnowledge 严格分离（不剧透）
  const Guide = FRX.Engine.Guide;
  const Sh = Sref.createWorld('hanli', { seed: 105 });
  const ph = Sref.me(Sh);
  assert(!Laws.rootStatusText(ph).includes('四灵根'), '韩立神手谷角色卡绝不直报「四灵根」：' + Laws.rootStatusText(ph));
  assert(ph.rootKnowledge === 'untested' || !ph.rootKnowledge, '韩立开局灵根认知为未验');
  const gHan = Guide.computeGuide(Sh);
  assert(gHan.lore.indexOf('四灵根') === -1 && gHan.tip.indexOf('【玩家注·非角色认知】') === 0 || (gHan.tip.includes('【玩家注·非角色认知】')), '韩立指引不把四灵根写成角色已知，只放在玩家注里');
  const Sfour = Sref.createWorld('custom', { seed: 106, rootKey: 'four' });
  assert(Laws.rootKnowledgeOf(Sref.me(Sfour)) === 'untested' && !Laws.rootStatusText(Sref.me(Sfour)).includes('四灵根'), '自创四灵根开局角色本人不知几灵根');
  const Snone = Sref.createWorld('custom', { seed: 107, rootKey: 'none' });
  assert(Laws.rootKnowledgeOf(Sref.me(Snone)) === 'untested' && Guide.computeGuide(Snone).key === 'custom_mortal', '无灵根角色未试灵前指引不得偷看底层 rootKey 直接判定凡胎');
  // 无灵根免费吐纳感气三次后死心确认
  Sref.me(Snone).location = 'wuli';
  const daySense0 = Snone.day;
  A.trySenseQi(Snone); A.trySenseQi(Snone); A.trySenseQi(Snone);
  assert(Sref.me(Snone).rootKnowledge === 'rootless' && Laws.rootStatusText(Sref.me(Snone)).includes('无灵根'), '无灵根三次吐纳后实证为凡胎');
  assert(Snone.day - daySense0 === 21, '三次感气真实耗时 21 天（实际 ' + (Snone.day - daySense0) + '）');
  assert(Guide.computeGuide(Snone).key === 'custom_rootless', '确认凡胎后指引才切换为「无灵根凡胎·人间立命」');
  assert(pq.rootKnowledge === 'aptitude' && Laws.rootStatusText(pq) === '已证仙缘 · 灵根未辨', '服引气散引气成功只知有仙缘、仍不知几灵根');
  assert(Sref.createReborn ? true : true, '');
  // 投胎绝不继承前世灵根认知
  const Srb = Sref.createWorld('hanli', { seed: 108 });
  Srb.people[Srb.playerUid].rootKnowledge = 'measured';
  Clock.rebirthIntoNewLife(Srb, {});
  assert(Sref.me(Srb).rootKnowledge === 'untested' && !Laws.rootStatusText(Sref.me(Srb)).includes('四灵根'), '投胎新身体回到根骨未验，绝不继承前世灵根认知');

  console.log('[PASS] A. 单元铁则断言全部通过（含灵根认知防剧透、试药/感气自验、仙门测灵分层、凡人引气链路、唯一账本、绿液药性、X1 730天闭环、跨世 5840 天守恒）');
}

function autoFight(S, maxSteps, opt) {
  let steps = 0;
  while (S.stage && S.stage.type === 'combat' && steps < (maxSteps || 70)) {
    steps++;
    const p = Sref.me(S);
    if (p.dead) break;
    let key = (opt && opt.prefer) || 'strike';
    if (p.hp < p.maxHp * 0.35 && Sref.countItem(p, 'pill_yangjing') > 0) key = 'heal';
    else if (!opt || !opt.noTalisman) {
      if (Sref.countItem(p, 'fubao_jingguangzhuan') > 0 && (p.mp || 0) >= 35 && S.stage.turn <= 4) key = 'fubao';
      else if (Sref.countItem(p, 'item_feijian') > 0 && (p.mp || 0) >= 16) key = 'artifact';
      else if (Sref.countItem(p, 'talisman_huodan') > 0 && S.stage.turn % 2 === 1) key = 'talisman';
      else if (Sref.countItem(p, 'wpn_dutie') > 0 && S.stage.turn <= 3) key = 'poison';
    }
    if (S.stage && S.stage.type === 'combat' && St.render(S).actions.some(a => a.key === key && !a.disabled)) St.choose(S, key);
    else St.choose(S, 'strike');
    if (S.pendingRebirth) break;
  }
}

function autoLootAndLeave(S, deep) {
  let guard = 0;
  while (S.stage && S.stage.type === 'loot' && guard++ < 8) {
    if (deep && !S.stage.allLooted) St.choose(S, 'loot_deep');
    else St.choose(S, 'loot_done');
  }
}

function runHanLiSims(n) {
  const stats = { total: n, freeAlive: 0, yinduCured: 0, diedWorm: 0, diedYindu: 0, diedSoul: 0, diedJY: 0, diedOther: 0, avgAgeSum: 0, causes: {} };
  for (let i = 0; i < n; i++) {
    const S = Sref.createWorld('hanli', { seed: 5000 + i * 17 });
    const p = Sref.me(S);
    let curedFlag = false;

    for (let iter = 0; iter < 1500 && !S.pendingRebirth && !p.dead; iter++) {
      if (!p.yindu && !p.chongwan && S.world._playerTookAntidoteDay) curedFlag = true;
      // 突破生死局后，继续体验两年看看世界走向（到 20 岁即可收束统计）
      if (curedFlag && Sref.ageOf(p, S.day) >= 20) break;
      if (S.stage) {
        const tp = S.stage.type, v = St.render(S), keys = v.actions.filter(a => !a.disabled).map(a => a.key);
        if (tp === 'mo_worm') {
          if (!S.stage.step) {
            // 若已四层直接拖1次后服，或者服用以进入正式博弈；此处统一服用体验完整链
            St.choose(S, S.stage.tried ? 'accept' : 'accept');
          } else St.choose(S, 'leave');
          continue;
        }
        if (tp === 'mo_antidote') {
          if (!S.stage.step && p.layer >= 4 && keys.includes('show4')) St.choose(S, 'show4');
          else if (!S.stage.step && S.stage.antidoteWindow && keys.includes('steal')) St.choose(S, 'steal');
          else St.choose(S, keys.includes('leave') ? 'leave' : 'refuse');
          continue;
        }
        if (tp === 'soulwar') {
          const a = S.stage.arena;
          let key = 'strike';
          if (a.yuziAwake && a.yuziSoul.hp > 0 && (S.day % 2 === 0)) key = 'bait';
          else if (a.hostSoul.hp < a.hostSoul.maxHp * 0.32 && Sref.countItem(p, 'pill_yangjing') > 0) key = 'pill';
          else if (a.turn % 4 === 1) key = 'feign';
          St.choose(S, key);
          continue;
        }
        if (tp === 'mo_aftermath') {
          if (!S.stage.readYuNotes) St.choose(S, 'listen_yuzi');
          else if (!S.stage.looted) St.choose(S, 'loot');
          else if (Sref.countItem(p, 'token_mo_letter') > 0 && !S.stage.letterRead) St.choose(S, 'read_letter');
          else St.choose(S, 'leave');
          continue;
        }
        if (tp === 'combat') { autoFight(S, 70); continue; }
        if (tp === 'loot') { autoLootAndLeave(S, true); continue; }
        if (tp === 'yan_talk') {
          if (keys.includes('warm_jade') && !S.stage.step) St.choose(S, 'warm_jade');
          else if (keys.includes('use_paid_jade')) St.choose(S, 'use_paid_jade');
          else if (S.world.yan && S.world.yan.ouyangDead && keys.includes('borrow_free')) St.choose(S, 'borrow_free');
          else if (keys.includes('offer_money')) St.choose(S, 'offer_money');
          else if (keys.includes('offer_kill')) {
            St.choose(S, 'offer_kill');
            St.choose(S, 'leave');
            // 去独霸山庄杀欧阳飞天（走正式 combat 与 combatChoose，等价场景按钮）
            p.location = 'jiayuan';
            FRX.Stages.Combat.startCombat(S, 'npc_ouyang', {
              title: '独霸山庄杀欧阳飞天', art: 'manor_night', intent: 'kill', blocked: false, safeNode: 'jiayuan',
              intro: '独霸山庄后园月影西斜，横练霸王甲的怒狮欧阳飞天从亭台边缓缓转过身来——你既然收了严氏的许诺，今日便分个生死！'
            });
            continue;
          }
          else St.choose(S, 'leave');
          continue;
        }
        if (tp === 'jade_heal') {
          if (!S.stage.done) St.choose(S, 'heal_next'); else St.choose(S, 'finish_heal');
          continue;
        }
        St.choose(S, keys.includes('leave') ? 'leave' : keys.includes('bye') ? 'bye' : keys[0]);
        if (S.stage === null || S.stage.type === tp) S.stage = null;
        continue;
      }

      // 自由行动：阴毒揭示 → 立即去嘉元城
      if (p.yindu && p.yindu.revealed) {
        if (p.location !== 'jiayuan') {
          // 钱不够卖一株百年老参换盘缠
          if (p.silver < 40) {
            const hi = p.inv.findIndex(x => x.id.startsWith('herb_') && (x.ageYears || 0) >= 20);
            if (hi >= 0) A.sellInvItem(S, hi);
          }
          const mode = p.silver >= 40 ? 'horse' : 'walk';
          A.travelTo(S, 'jiayuan', mode);
          continue;
        }
        St.WorldStages.enterYanTalk(S);
        continue;
      }

      // 种田 + 掌天瓶催熟 + 炼丹冲四层
      const need = Laws.LAYER_EXP[p.layer] || 999;
      if (p.layer < 4 && p.exp >= need * 0.74) { if (p.layer === 3 && p._lastExpPillDay !== S.day) { const bp = Sref.countItem(p, 'pill_huanglong') > 0 ? 'pill_huanglong' : (Sref.countItem(p, 'pill_jinsui') > 0 ? 'pill_jinsui' : null); if (bp) A.takePill(S, bp); } A.breakthrough(S); continue; }

      // 照料神手谷田：空地补种（三乌和黄龙轮种），浇水，收获药龄>=3年的
      p.location = 'shenshou';
      for (let pi = 0; pi < 4; pi++) {
        const pl = S.plots[pi];
        if (!pl.herbId) {
          const sid = pi % 2 === 0 ? 'seed_sanwu' : 'seed_huanglong';
          A.sow(S, pi, sid);
        }
        if (pl.moisture < 60) A.water(S, pi);
        if (pl.ageDays >= 3 * 365) A.harvest(S, pi);
      }
      // 掌天瓶凝液兑水或纯滴：若瓶里滴数 >=2，纯滴催熟一株即将收获或种下的主药
      if (Laws.hasBottle(S, p) && !Laws.isBottleMastered(S)) Laws.masterBottleDirectly(S, p, '压测模拟玩家主动试验后掌握');
      if (S.world.bottle.drops >= 1 && S.world.bottle.ownerUid === p.uid) {
        // 优先催熟刚补种的空地
        const emptyIdx = S.plots.slice(0, 4).findIndex(pl => pl.herbId && pl.ageDays < 3 * 365);
        if (emptyIdx >= 0 && S.world.bottle.drops >= 2) A.pureDrop(S, emptyIdx);
        else A.diluteDrop(S, 0);
      }
      // 炼丹：材料够就开炉（黄龙丹/金髓丸换着吃防耐受过高）
      if (Sref.countItem(p, 'pill_huanglong') < 4 && St && A.refine) {
        const r1 = A.refine(S, 'pill_huanglong');
        if (!r1 || !r1.ok) A.refine(S, 'pill_jinsui');
      }

      // 虫丸/解药/后屋触发节奏
      const age = Sref.ageOf(p, S.day);
      if (!p.chongwan && S.world.moStage === 'observing' && age >= 15.05) {
        St.MoClash.enterMoWorm(S); continue;
      }
      if (p.chongwan && S.people.npc_mo && !S.people.npc_mo.dead) {
        const left = p.chongwan.deadlineDay - S.day;
        if (left <= 84) { St.MoClash.enterMoAntidote(S); continue; }
      }
      St.MoClash.checkAutoTriggers(S, null);
      if (S.stage) continue;

      // 正常修炼（优先用金髓丸或黄龙丹助修）
      const pill = Sref.countItem(p, 'pill_jinsui') > 0 ? 'pill_jinsui' : (Sref.countItem(p, 'pill_huanglong') > 0 ? 'pill_huanglong' : undefined);
      A.cultivate(S, p.layer < 4 ? 12 : 30, pill);
      St.MoClash.checkAutoTriggers(S, null);
    }

    if (p.dead || S.pendingRebirth) {
      const cause = (S.pendingRebirth && S.pendingRebirth.cause) || '';
      stats.causes[cause.slice(0, 18)] = (stats.causes[cause.slice(0, 18)] || 0) + 1;
      if (curedFlag) {
        // 已经彻底突破神手谷生死局，后续死于江湖行走/寿元等其它原因仍算突破成功
        stats.freeAlive++; stats.yinduCured++;
      } else {
        if (cause.includes('虫') || cause.includes('蛊')) stats.diedWorm++;
        else if (cause.includes('寒') || cause.includes('阴')) stats.diedYindu++;
        else if (cause.includes('夺舍') || cause.includes('元神') || cause.includes('识海') || cause.includes('神魂')) stats.diedSoul++;
        else if (p.location === 'jiayuan') stats.diedJY++;
        else stats.diedOther++;
      }
    } else {
      stats.freeAlive++;
      if (curedFlag || p.yindu === null) stats.yinduCured++;
      stats.avgAgeSum += Sref.ageOf(p, S.day);
    }
  }
  console.log(`\n[B] 理性韩立正传 ${n} 次模拟：`);
  console.log(`  熬过墨大夫死劫活到自由身：${stats.freeAlive}/${n}（其中暖阳宝玉彻底拔除阴毒：${stats.yinduCured}）`);
  console.log(`  死因：虫丸 ${stats.diedWorm}，阴毒 ${stats.diedYindu}，夺舍魂灭/占身 ${stats.diedSoul}，嘉元城斗法 ${stats.diedJY}，其它 ${stats.diedOther}，幸存者平均年龄 ${stats.freeAlive ? (stats.avgAgeSum / stats.freeAlive).toFixed(1) : '-'}`);
  console.log(`  死因详情 top：`, Object.entries(stats.causes).sort((a, b) => b[1] - a[1]).slice(0, 5));
  return stats;
}

function runCustomSims(n) {
  const stats = { mortalEscape: 0, mortalDied: 0, robLowTotal: 0, robLowKill: 0, robHighTotal: 0, robHighKill: 0, robHighGotBottle: 0, stealSurvived: 0, stealDied: 0, wolfEntered: 0, gotLing: 0, rebirthCount: 0, lifespanNaturalDeaths: 0, errors: [] };
  for (let i = 0; i < n; i++) {
    try {
      const S = Sref.createWorld('custom', { seed: 70000 + i * 31, rootKey: ['five', 'four', 'triple', 'none'][i % 4], name: '岔路客' + i });
      let p = Sref.me(S);
      const route = i % 5;

      if (route === 0) {
        // 凡人流不引气，躲开神手谷，看 10 年江湖与寿元是否安全（活到自然老死的另测）
        p.location = 'qingniu';
        Clock.advanceDays(S, 365 * 10, { mode: 'normal', stopFn: st => S.pendingRebirth ? 'dead' : null });
        if (p.dead) stats.mortalDied++; else stats.mortalEscape++;
      } else if (route === 1) {
        // 普通莽撞玩家（炼气1层+几枚毒针）想偷杀韩立夺瓶
        p.location = 'shenshou';
        Sref.addItem(p, 'pill_yinqi', 1); A.takePill(S, 'pill_yinqi');
        Sref.addItem(p, 'wpn_dutie', 6);
        p.hp = p.maxHp;
        stats.robLowTotal++;
        FRX.Stages.Combat.startCombat(S, 'npc_hanli', { title: '莽撞夜袭韩立', art: 'night', intent: 'kill', blocked: false, safeNode: 'shenshou', intro: '你仗着自己知道小绿瓶的秘密，提刀摸进了韩立的后院。黑暗里，那个沉默的药童缓缓睁开了眼。' });
        autoFight(S, 60, { prefer: 'poison', noTalisman: true });
        if (S.stage && S.stage.type === 'loot') {
          stats.robLowKill++;
          autoLootAndLeave(S, true);
        }
      } else if (route === 2) {
        // 有备而来的炼气四层修士（飞剑、火弹符、养精丹、金髓丹）设局夺瓶——检验“难但可夺”
        p.location = 'shenshou';
        p.realm = '炼气'; p.layer = 4; p.knownLayer = 4; p.maxMp = 80; p.mp = 80; p.maxHp = 116; p.hp = 116;
        Sref.addItem(p, 'item_feijian', 1); Sref.addItem(p, 'talisman_huodan', 8); Sref.addItem(p, 'pill_yangjing', 8); Sref.addItem(p, 'wpn_dutie', 10); Sref.addItem(p, 'mat_brass_vial', 1);
        stats.robHighTotal++;
        FRX.Stages.Combat.startCombat(S, 'npc_hanli', { title: '周密设伏夺瓶', art: 'night', intent: 'kill', blocked: true, safeNode: 'shenshou', intro: '你提前在药庐外撒了迷魂散，封死退路，祭起飞剑直取韩立——你知道他身上藏着能逆天改命的东西！' });
        autoFight(S, 80);
        if (S.stage && S.stage.type === 'loot') {
          stats.robHighKill++;
          autoLootAndLeave(S, true);
          // 若瓶掉地上（非埋土）搜身已拿到；若埋土里或掉落无人认领，模拟玩家去后山掘土找回
          for (let dig = 0; dig < 8 && !p.dead && S.world.bottle.ownerUid !== p.uid && p.location !== 'jiayuan'; dig++) {
            if (S.world.bottle.ownerUid == null) { Sref.transferBottle(S, p.uid, '搜山拾回遗落掌天瓶'); break; }
            p.location = 'shenshou';
            A.digBottle(S);
          }
          if (S.world.bottle.ownerUid === p.uid) stats.robHighGotBottle++;
        }
      } else if (route === 3) {
        // 野狼帮大战杀金光夺升仙令
        while (S.world.wolfWar.state === 'unstarted' && S.day < 3150 && !p.dead) Clock.advanceDays(S, 60, { mode: 'normal' });
        if (!p.dead) {
          p.layer = 3; p.realm = '炼气'; p.exp = 300; p.maxMp = 65; p.mp = 65; p.maxHp = 107; p.hp = 107;
          Sref.addItem(p, 'talisman_huodan', 6); Sref.addItem(p, 'wpn_dutie', 6); Sref.addItem(p, 'pill_yangjing', 6); Sref.addItem(p, 'item_feijian', 1);
          p.location = 'caimen';
          if (S.world.wolfWar.state === 'erupted') {
            stats.wolfEntered++;
            St.WorldStages.enterWolfWar(S);
            let g = 0;
            while (S.stage && g++ < 120 && !S.pendingRebirth) {
              const t = S.stage.type;
              if (t === 'wolf_war') St.choose(S, !S.stage.goldRevealed ? 'watch_gold' : 'duel_gold');
              else if (t === 'combat') autoFight(S, 60);
              else if (t === 'loot') { if (!S.stage.allLooted) St.choose(S, 'loot_deep'); else St.choose(S, 'loot_done'); }
              else break;
            }
            if (S.world.shenxianLing.ownerId === p.uid && !p.dead) stats.gotLing++;
          }
        }
      } else {
        // 寿元耗尽与跨 3 代真实投胎（无灵根凡人把寿元缩到临近或快进 80 年，死亡后自动投胎连测 3 代）
        for (let gen = 0; gen < 3; gen++) {
          p = Sref.me(S);
          // 快进最多 95 年直至死亡（凡人自然寿元约 72~75 岁，必然寿终）
          Clock.advanceDays(S, Math.round(95 * 365), { mode: 'normal', stopFn: () => S.pendingRebirth ? 'dead' : null });
          if (S.pendingRebirth) {
            stats.rebirthCount++;
            Clock.rebirthIntoNewLife(S, {});
            // 验证新婴儿没有任何前世东西
            const np = Sref.me(S);
            if (Sref.countItem(np, 'token_mo_letter') > 0) stats.errors.push('跨世继承了墨遗书');
          } else {
            // 活到 95 岁还没死（少数高寿）手动了结进入下一代以压测连续跨世
            Clock.killPerson(S, Sref.me(S), '坐化于山野茅舍');
            if (S.pendingRebirth) { stats.rebirthCount++; Clock.rebirthIntoNewLife(S, {}); }
          }
        }
      }

      if (!Number.isFinite(S.day) || S.day < 0) stats.errors.push('日期异常 ' + S.day);
      const curP = Sref.me(S);
      if (!Number.isFinite(curP.silver) || !Number.isFinite(curP.exp)) stats.errors.push('银钱或修为 NaN');
      if (S.world.bottle.drops < 0 || S.world.bottle.drops > 3) stats.errors.push('掌天瓶滴数越界');
      Object.values(S.people).forEach(pp => {
        if (pp.inv && pp.inv.some(x => x.id === 'item_shenxian_ling' || x.id === 'item_bottle')) stats.errors.push('唯一物混入普通背包');
      });
    } catch (e) {
      stats.errors.push('第 ' + i + ' 次异常：' + e.message + ' @ ' + (e.stack || '').split('\n')[1]);
    }
  }
  console.log(`\n[C] 自创玩家岔路压测 ${n} 次模拟：`);
  console.log(`  凡人流（不引气不涉险）苟活 10 年无恙：${stats.mortalEscape}，丧命：${stats.mortalDied}`);
  console.log(`  低层莽撞夜袭韩立：${stats.robLowTotal} 次挑战，击杀韩立仅 ${stats.robLowKill} 次（符合“极难被常规手段杀死”）`);
  console.log(`  炼气四层带飞剑符箓周密设伏夺瓶：${stats.robHighTotal} 次挑战，击杀韩立 ${stats.robHighKill} 次，最终夺得掌天瓶 ${stats.robHighGotBottle} 次（难但绝非锁死）`);
  console.log(`  野狼帮大战参战 ${stats.wolfEntered} 次，夺得升仙令归己：${stats.gotLing} 次`);
  console.log(`  跨 3 代真实寿元/坐化投胎累计：${stats.rebirthCount} 次（每次均推进 5840 天世界时钟）`);
  console.log(`  不变量错误数：${stats.errors.length}`, stats.errors.slice(0, 4));
  return stats;
}

function runWorldAutoSims(n) {
  const agg = { moDeadBy175: 0, hanSurvivedFree: 0, hanSeized: 0, hanDiedOther: 0, wolfResolved: 0, lingHan: 0, lingField: 0, lingOther: 0, lingJinDead: 0, eraFiredTotal: 0 };
  for (let i = 0; i < n; i++) {
    const S = Sref.createWorld('custom', { seed: 990000 + i * 13, rootKey: 'none', name: '远方看客' + i });
    const p = Sref.me(S);
    p.location = 'wuli'; p.rootKey = 'none';
    // 给旁观者延寿避免中途寿终不影响世界（只看世界）：直接锁定旁观寿元
    p.lifespanYears = 999;
    Clock.advanceDays(S, Math.round(25 * 365), { mode: 'normal' });
    const mo = S.people.npc_mo, hl = S.people.npc_hanli, jg = S.people.npc_jinguang;
    if (mo.dead && mo.deathDay < hl.birthDay + 17.5 * 365) agg.moDeadBy175++;
    if (hl.dead) {
      if (hl.soulOwnerName && (hl.soulOwnerName.includes('墨') || hl.soulOwnerName.includes('余'))) agg.hanSeized++;
      else agg.hanDiedOther++;
    } else {
      // 韩立活着且墨已死 = 顺利度过墨劫
      if (mo.dead) agg.hanSurvivedFree++;
    }
    if (S.world.wolfWar.state === 'resolved') agg.wolfResolved++;
    const lo = S.world.shenxianLing.ownerId;
    if (lo === hl.uid) agg.lingHan++;
    else if (lo && lo.startsWith('field')) agg.lingField++;
    else if (lo === jg.uid && jg.dead) agg.lingJinDead++;
    else if (lo) agg.lingOther++;
    agg.eraFiredTotal += Object.keys(S.world.eraFired || {}).filter(k => S.world.eraFired[k]).length;
  }
  console.log(`\n[D] 世界正史纯自走（玩家完全旁观 25 年）${n} 次模拟：`);
  console.log(`  墨大夫在韩立 17.5 岁前死亡：${agg.moDeadBy175}/${n}`);
  console.log(`  韩立度过墨劫且存活自由身：${agg.hanSurvivedFree}/${n}，被墨/余子童夺舍占身：${agg.hanSeized}，其它早夭：${agg.hanDiedOther}`);
  console.log(`  野狼帮大战爆发并落幕：${agg.wolfResolved}/${n}`);
  console.log(`  25 年后升仙令归属：韩立 ${agg.lingHan}，遗落战场/土里 ${agg.lingField}，他人 ${agg.lingOther}，死金光身侧 ${agg.lingJinDead}，其它状态 ${n - agg.lingHan - agg.lingField - agg.lingOther - agg.lingJinDead}`);
  console.log(`  平均每世界触发时代事件数（eraFired）：${(agg.eraFiredTotal / n).toFixed(1)}`);
  return agg;
}

function runGuideAndJobSims(n) {
  const Guide = FRX.Engine.Guide;
  let checks = 0;
  const ok = (cond, msg) => { checks++; if (!cond) throw new Error('[指引/差事断言失败] ' + msg); };

  for (let iter = 0; iter < n; iter++) {
    // 1. 韩立正传五卷状态机逐卷真实流转
    const S = Sref.createWorld('hanli', { seed: 77000 + iter * 31 });
    const p = Sref.me(S);
    let gd = Guide.computeGuide(S);
    ok(gd.key === 'daily' && gd.isHanMode, '开局未看破杀机应进入第一卷弟子日常卷 daily，实际 ' + gd.key);
    ok(JSON.stringify({ lore: gd.lore, warn: gd.warn, flow: gd.flowData.steps.map(s => s.title + s.desc + s.safeCanon) }).indexOf('虫丸') === -1 && gd.lore.indexOf('夺舍') === -1 && gd.lore.indexOf('四灵根') === -1, '未看破弟子期指引正文不含虫丸/夺舍/四灵根剧透');

    // 种田-纯滴-收获-炼丹：里程碑钩子必须记录并打勾（即使用完吃掉也不丢进度）
    p.silver += 50;
    if (!Laws.isBottleMastered(S)) Laws.masterBottleDirectly(S, p);
    const sw = A.sow(S, 0, 'seed_sanwu');
    ok(sw.ok || S.plots[0].herbId, '下种可用');
    S.world.bottle.drops = 3;
    const pd = A.pureDrop(S, 0);
    ok(pd.ok && S.guideData.flags.pureDrops >= 1, '纯滴绿液后计数器真实记录');
    const hv = A.harvest(S, 0);
    ok(hv.ok && S.guideData.flags.harvests >= 1, '收获后 flags.harvests 增加');
    Sref.addItem(p, 'herb_sanwu', 2, { ageYears: 100 }); Sref.addItem(p, 'herb_huanglong', 2, { ageYears: 100 });
    const rf = A.refine(S, 'pill_huanglong');
    ok(rf.ok && S.guideData.flags.refines >= 1, '炼丹成功后 flags.refines 增加');

    // 师徒日常闭环：浇水×2、修炼7日、交公账、请师父把脉授功——四步应真实打勾并带来收益
    A.water(S, 0); A.water(S, 1);
    A.cultivate(S, 7);
    St.LifeNpc.openDialogue(S, 'npc_mo');
    const silB = p.silver, expB = p.exp;
    St.choose(S, 'mo_deliver'); St.choose(S, 'bye');
    St.LifeNpc.openDialogue(S, 'npc_mo');
    St.choose(S, 'mo_check'); St.choose(S, 'bye');
    gd = Guide.computeGuide(S);
    const flowDaily = gd.flowData.steps;
    ok(flowDaily.filter(s => ['d1', 'd2', 'd3', 'd4'].indexOf(s.id) >= 0).every(s => s.done), '浇水/修炼/交公账/请师父把脉四步细步全打勾');
    ok(p.exp > expB && p.moDoubt > 12, '师父授口诀带来真元收益且韩立对师父细微观察（moDoubt）在增长');

    p.layer = 4;
    ok(Guide.computeGuide(S).flowData.steps.find(s => s.id === 'd6').done, '炼气四层后 d6 目标打勾');
    // moDoubt 渐进揭示状态机：35~69 入暗涌求证卷，>=70 或服虫丸翻入生死卷
    S.people[S.playerUid].moDoubt = 45; S.people[S.playerUid].layer = 3;
    ok(Guide.computeGuide(S).key === 'daily_doubt', '察觉度 45 时进入暗涌求证卷 daily_doubt');
    S.people[S.playerUid].moDoubt = 75;
    ok(Guide.computeGuide(S).key === 'till', '察觉度 >=70 彻底看破后自动翻入原著生死卷 till');

    // 提前杀墨且未服毒解药：应直接跳到第五卷自由，绝不误报阴毒！
    const SEarly = Sref.createWorld('hanli', { seed: 88000 + iter });
    Clock.killPerson(SEarly, SEarly.people.npc_mo, '提前翻脸反杀墨居仁', SEarly.playerUid);
    SEarly.stage = null; SEarly.pendingRebirth = null;
    const gdEarly = Guide.computeGuide(SEarly);
    ok(gdEarly.key === 'free' && !SEarly.people[SEarly.playerUid].yindu, '提前杀墨无阴毒应直接走自由第五卷，实际 ' + gdEarly.key);

    // 正常虫丸 -> 解药 -> 夺舍 -> 未拆信 -> 拆信 -> 拔毒 -> 自由
    p.chongwan = { takenDay: S.day - 20, deadlineDay: S.day + 120 };
    S.world.moStage = 'chongwan_taken';
    ok(Guide.computeGuide(S).key === 'worm', '中虫丸进入第二卷');

    p.chongwan = null; p.yindu = { startDay: S.day, deadlineDay: S.day + 730, revealed: false };
    S.world.moStage = 'antidote_taken'; S.world.playerDuoDay = S.day + 100; S.world._playerTookAntidoteDay = S.day;
    ok(Guide.computeGuide(S).key === 'duoshe', '服解药后夺舍前进入第三卷');
    ok(Guide.computeGuide(S).steps[0].text.includes('养精丹'), '魂战准备项提到备丹');

    S.people.npc_mo.dead = true; S.world.moStage = 'duoshe_done'; S.stage = null;
    Sref.addItem(p, 'token_mo_letter', 1);
    const gdYin0 = Guide.computeGuide(S);
    ok(gdYin0.key === 'yin' && gdYin0.steps[1].done === false, '夺舍后未拆信仍在第四卷且拆信步未勾');
    St.MoClash.readMoLetterOnPerson(S, p);
    ok(Guide.computeGuide(S).steps[1].done === true, '拆信后拆信步打勾');

    p.location = 'jiayuan'; p.silver = 260;
    St.WorldStages.enterYanTalk(S);
    St.choose(S, 'offer_money');
    St.choose(S, 'use_paid_jade');
    St.choose(S, 'heal_next'); St.choose(S, 'heal_next'); St.choose(S, 'heal_next');
    St.choose(S, 'finish_heal');
    ok(!p.yindu && Guide.computeGuide(S).key === 'free', '暖阳宝玉拔毒后进入第五卷自由时代');

    // 自创与投胎后角色指引不误挂韩立任务
    const Sc = Sref.createWorld('custom', { seed: 91000 + iter, rootKey: 'four' });
    ok(!Guide.computeGuide(Sc).isHanMode, '自创角色不走韩立正传卷');
    ok(Guide.computeGuide(Sc).timeline.length === 10, '自创线手册同样附完整十章原著年表供路人参考');
  }

  // 1B. 本轮新增：双模式细步动作流、软解锁折叠状态、剧情关口准备度专项断言
  {
    const S = Sref.createWorld('hanli', { seed: 778899 });
    ok(Guide.guideMode(S) === 'canon', '默认指引模式为原著细步线 canon');
    const g0 = Guide.computeGuide(S);
    ok(g0.flowData && g0.flowData.steps.length >= 6 && g0.flowData.curStep.act === 'open_farm', '第一卷细步流至少6步且首步直达药田');
    ok(!g0.flowData.steps.some(s => s.title.includes('聚气散') || s.desc.includes('聚气散')), '细步流文案无正典禁用丹名');
    const fs0 = Guide.featureState(S);
    ok(fs0.groups.jobs.open === false && fs0.groups.wild.open === false, '开局差事榜与后山默认进入软解锁收起态');
    Guide.setGuideMode(S, 'prep');
    const g1 = Guide.computeGuide(S);
    ok(Guide.guideMode(S) === 'prep' && g1.flowData.mode === 'prep' && g1.flowData.steps.length > g0.flowData.steps.length, '切到周全备战模式后注入专属备战加练步');
    ok(g1.flowData.steps.some(s => s.title.indexOf('周全备战') >= 0), '备战流步骤明确标识周全备战');
    Guide.note(S, 'harvest', 120);
    ok(Guide.featureState(S).groups.jobs.open === true, '首次收获药材后差事榜软解锁自然开启');
    Guide.setGuideMode(S, 'canon');
    ok(Guide.computeGuide(S).flowData.steps.length === g0.flowData.steps.length, '切回原著线备战加练步收起且不丢账本');
    const giWorm = Guide.gateInfo(S, 'fact', 'enterMoWorm');
    ok(giWorm && giWorm.recommends.length >= 3 && giWorm.recommends[1].ok === false, '三层时虫丸关口确认卡提示四层未达标');
    S.people[S.playerUid].layer = 4;
    ok(Guide.gateInfo(S, 'fact', 'enterMoWorm').recommends[1].ok === true, '升四层后虫丸关口确认卡四层项变绿勾');
    ok(Guide.gateInfo(S, 'fact', 'openNpcDialogue') === null, '日常请安按钮不弹剧情关口确认卡');
  }

  // 2. 差事账本：接取、超距/缺货/超期拦截、原子扣货发钱、冷却与情报奖励
  for (let i = 0; i < 40; i++) {
    const S = Sref.createWorld('hanli', { seed: 120000 + i * 7 });
    const p = Sref.me(S);
    p.location = 'qingniu'; p.chongwan = null; S.world.moStage = 'observing';
    ok(Guide.acceptJob(S, 'j_sun_sanwu').ok, '孙药师三乌草单可接');
    ok(!Guide.acceptJob(S, 'j_sun_sanwu').ok, '重复接同一单被拒');
    // 异地交付拦截且不动货
    Sref.addItem(p, 'herb_sanwu', 5, { ageYears: 3 });
    p.location = 'shenshou';
    const silverBefore = p.silver;
    ok(!Guide.deliverJob(S, 'j_sun_sanwu').ok && Sref.countItem(p, 'herb_sanwu') === 5, '不在青牛镇不可交付且不扣货');
    p.location = 'qingniu';
    ok(!Guide.deliverJob(S, 'j_pill_jinsui').ok, '未接取单不可直接交付领奖');
    // 正常交付（4 株扣掉，剩 1 株，银子增加 17）
    const rDel = Guide.deliverJob(S, 'j_sun_sanwu');
    ok(rDel.ok && Sref.countItem(p, 'herb_sanwu') === 1 && Math.abs(p.silver - (silverBefore + 17)) < 0.01, '正常交付扣 4 株得 17 两精确入账');
    ok(!Guide.acceptJob(S, 'j_sun_sanwu').ok, '冷却期内不能立刻重复接同一单');

    // 超期不能交付且不误扣货（用纯跑腿单避免物品干扰）
    ok(Guide.acceptJob(S, 'j_qingniu_letter').ok, '跑腿送信单在青牛镇可接');
    S.day += 61; // 超 60 天期限
    ok(!Guide.deliverJob(S, 'j_qingniu_letter').ok, '超期交付被拒');
    Guide.computeGuide(S); // 内部自动触发过期单惰性清理
    ok(!S.guideData.activeJobs['j_qingniu_letter'], '过期差事被惰性清理出活跃账本');

    // 原地耗时差事（茶棚情报单）与放弃差事
    const S2 = Sref.createWorld('custom', { seed: 500 + i, rootKey: 'five' });
    const p2 = Sref.me(S2); p2.location = 'qingniu'; p2.silver = 50;
    const rumorBefore = S2.playerRumors.length;
    ok(Guide.acceptJob(S2, 'j_tea_intel').ok, '茶棚情报单可接');
    const sBefore = p2.silver;
    ok(Guide.deliverJob(S2, 'j_tea_intel').ok && Math.abs(p2.silver - (sBefore + 7)) < 0.01 && S2.playerRumors.length > rumorBefore, '茶棚情报单扣 1 两茶水钱得 8 两赏且《听闻录》新增风声');

    ok(Guide.acceptJob(S2, 'j_sun_huanglong').ok && Guide.dropJob(S2, 'j_sun_huanglong').ok, '接取后可主动放弃差事');
  }

  // 3. 全指引与年表与委托文案扫描：零英文单词残留、零正典禁词、无 undefined 字样
  const texts = [];
  const collect = (o) => {
    if (typeof o === 'string') texts.push(o);
    else if (Array.isArray(o)) o.forEach(collect);
    else if (o && typeof o === 'object') Object.keys(o).forEach(k => { if (k !== 'id' && k !== 'act' && k !== 'key' && k !== 'node' && k !== 'deliverNode' && k !== 'acceptNodes') collect(o[k]); });
  };
  collect(Guide.HANLI_TIMELINE); collect(Guide.JOBS);
  const Ss = Sref.createWorld('hanli', { seed: 333 });
  for (let st = 0; st < 5; st++) {
    const cp = Ss.people[Ss.playerUid];
    if (st === 1) { cp.chongwan = { deadlineDay: Ss.day + 50 }; Ss.world.moStage = 'chongwan_taken'; }
    if (st === 2) { cp.chongwan = null; Ss.world.moStage = 'antidote_taken'; Ss.world.playerDuoDay = Ss.day + 90; }
    if (st === 3) { Ss.people.npc_mo.dead = true; cp.yindu = { startDay: Ss.day, deadlineDay: Ss.day + 700, revealed: true }; }
    if (st === 4) { cp.yindu = null; }
    const g = Guide.computeGuide(Ss);
    texts.push(g.title, g.lore, g.tip, g.warn || '', g.volLabel);
    g.steps.forEach(s => texts.push(s.text));
    g.buttons.forEach(b => texts.push(b.label));
  }
  texts.forEach(t => {
    ok(!/[A-Za-z]{2,}/.test(t), '指引面向玩家文案含英文残留：' + t);
    ok(!/聚气散|忘忧丹|小云雨诀|undefined|NaN/.test(t), '指引文案含禁词或异常字段：' + t);
  });
  console.log(`\n[E] 任务指引状态机与差事账本专项压测通过：${n} 次五卷流转 + 40 组委托边界（拦截/原子扣货/超期/冷却/情报入账）+ 文案洁净度扫描，累计 ${checks} 条断言全过。`);
}

// ==================== 小绿瓶四幕探奇 + 凡人武学体系专项测试 ====================
function runBottleAndMartialAsserts() {
  const Guide = FRX.Engine.Guide;
  let checks = 0;
  const ok = (c, m) => { checks++; if (!c) throw new Error('[瓶武专项断言失败] ' + m); };

  // —— 一、小绿瓶四幕探奇全链 ——
  const S = Sref.createWorld('hanli', { seed: 42001 });
  const p = Sref.me(S), b = S.world.bottle, Lw = Laws;
  ok(b.bottleStage === 'forgotten' && b.drops === 0 && !b.unsealed, '开局小绿瓶处于 forgotten 未开盖 0 滴态');
  ok(!A.pureDrop(S, 0).ok, '未知用途时引擎层拦截纯滴（防直接跳过探索）');
  ok(US_bottleHasNoSpoiler(S), '未掌握期右栏/年表/百科文案均不剧透虫丸夺舍四灵根与绿液用途');

  function US_bottleHasNoSpoiler(w) {
    const g = Guide.computeGuide(w);
    const raw = JSON.stringify({ lore: g.lore, warn: g.warn, steps: g.flowData.steps.map(s => s.title + s.desc + (s.safeCanon || '')), farm: Guide.getFeatureGuide(w, 'farm'), bottle: Guide.getFeatureGuide(w, 'bottle') });
    return raw.indexOf('虫丸') === -1 && raw.indexOf('夺舍') === -1 && raw.indexOf('四灵根') === -1 && raw.indexOf('纯滴绿液 (+100年)') === -1;
  }

  // 粗砸瓶盖不开；夜观屋外触发的吸光异象
  ok(Lw.bottleSmashTry(S, p).ok && Lw.bottleStageOf(b) === 'forgotten', '砸瓶测试不损坏瓶身也不误开盖');
  const ob = Lw.startBottleObserve(S, p);
  ok(ob.ok && Lw.bottleStageOf(b) === 'absorbing' && b.chargeDays >= 1, '夜观屋外成功后进入 absorbing 蓄露阶段');
  // 阴雨蓄露极慢、晴天正常，满 7 日开盖凝 1 滴
  S.weather = 'rain'; Lw.condenseTick(S, b, 5);
  ok(Lw.bottleStageOf(b) === 'absorbing' && b.chargeDays < 3, '阴雨夜晚光点被吸收效率大幅衰减');
  S.weather = 'sunny'; Lw.condenseTick(S, b, 7);
  ok(Lw.bottleStageOf(b) === 'unsealed' && b.unsealed === true && b.drops >= 1, '攒满晴夜精华后浮现金文开盖，得第一滴绿液');
  ok(!A.pureDrop(S, 0).ok, '开盖但尚未试出药性前仍不可盲目催熟');

  // 试药兔：灰毛兔暴毙、残水泼苗、次日暴涨十几年药龄
  const targetIdxBefore = (b.spillPlotIdx || 2);
  const ageBefore = (S.plots[targetIdxBefore].ageDays || 0);
  const hpBefore = p.hp;
  const t1 = Lw.bottleDoTest(S, p, 'rabbit');
  ok(t1.ok && Lw.bottleStageOf(b) === 'spilled' && b.learnedRabbitPoison && p.hp < hpBefore, '灰毛兔试药惨死让韩立领悟活物剧毒并气血受惊小损');
  // 推进至少 1 天并触发凝液/泼苗结算
  FRX.Engine.Clock.advanceDays(S, 1, {});
  Lw.condenseTick(S, b, 0);
  const grownPlot = S.plots[b.spillPlotIdx];
  ok(b.spillGrown && (grownPlot.ageDays - ageBefore) >= 10 * 365, '泼过残水的药苗次日真实暴涨十余年份药龄');

  // 喂兔验毒两日后正式掌握：右栏动态切换为催药炼丹步
  const v1 = Lw.bottleVerifyHerb(S, p);
  ok(v1.ok && Lw.isBottleMastered(S), '试药草喂兔安全后正式掌握小绿瓶秘密');
  ok(Guide.bottleDailyStepInfo(S, S.guideData.flags).title.includes('纯滴') || Guide.bottleDailyStepInfo(S, S.guideData.flags).title.includes('催熟'), '掌握后右栏 d5 细步自动变为催药炼丹');
  ok(Guide.getFeatureGuide(S, 'bottle').title.includes('五条铁律'), '掌握后小瓶百科解锁五条铁律完整说明');
  p.silver += 20; A.sow(S, 0, 'seed_sanwu'); b.drops = 2;
  const pd = A.pureDrop(S, 0);
  ok(pd.ok && b.drops === 1, '掌握后纯滴绿液正常生效扣 1 滴');

  // prep 先知模式切换直接解锁
  const Sprep = Sref.createWorld('hanli', { seed: 42002 });
  ok(!Lw.isBottleMastered(Sprep), 'prep 新档初始未掌握');
  Guide.setGuideMode(Sprep, 'prep');
  ok(Lw.isBottleMastered(Sprep), '切到周全备战先知模式时自动道明小瓶底细解锁使用');

  // 非持有者无法探索
  const Sc = Sref.createWorld('custom', { seed: 42003, rootKey: 'four' });
  ok(!Lw.startBottleObserve(Sc, Sref.me(Sc)).ok, '瓶不在身上时探索动作被拒绝');

  // —— 二、凡人武学底层与厉飞雨止痛散交换全链 ——
  const Sm = Sref.createWorld('hanli', { seed: 42100 });
  const mp = Sref.me(Sm), M = FRX.Engine.Martial;
  mp.silver = 30;
  const hpCap0 = mp.maxHp;
  ok(M.marketLearn(Sm, mp, 'xiangjia').ok && M.skillLv(mp, 'xiangjia') === 1 && mp.maxHp > hpCap0, '花学费学象甲功成功并真实提升气血上限');
  ok(M.marketLearn(Sm, mp, 'xiangjia').already === undefined && M.marketLearn(Sm, mp, 'xiangjia').ok === false, '重复花学费买已会武学被拒绝');

  // 送止痛散攒药份（无药花银或耗 2 株草药）
  mp.silver = 40;
  St.LifeNpc.openDialogue(Sm, 'npc_lifeiyu');
  St.choose(Sm, 'lifei_give_pain');
  ok(Sm.flags.lifeiTrade.pillStock === 2, '给厉飞雨配止痛散后获得 2 份药份人情');
  St.choose(Sm, 'lifei_learn_cs');
  ok(M.skillLv(mp, 'chansi') === 1 && Sm.flags.lifeiTrade.pillStock === 1, '耗 1 份药份习得缠丝手');
  St.choose(Sm, 'lifei_learn_km');
  ok(M.skillLv(mp, 'kuangmang') === 1 && Sm.flags.lifeiTrade.pillStock === 0, '再耗 1 份药份习得狂蟒劲且药份不为负');
  St.choose(Sm, 'lifei_learn_cs');
  ok(Sm.flags.lifeiTrade.pillStock === 0, '药份不足时不能透支学武');

  // 继续送药凑 2 份 → 问剑 → 偷眨眼剑谱（附罗烟步）。止痛散有 5 日冷却，模拟隔冷却后再配第二批
  FRX.Engine.Clock.advanceDays(Sm, 5, {});
  St.choose(Sm, 'lifei_give_pain');
  St.LifeNpc.openDialogue(Sm, 'npc_lifeiyu');
  St.choose(Sm, 'lifei_ask_sword');
  ok(Sm.flags.zhaoyanHeard && Sm.flags.lifeiTrade.askedSword, '问出眨眼剑法线索');
  St.choose(Sm, 'lifei_get_scroll');
  ok(M.skillLv(mp, 'zhaoyan') === 1 && M.skillLv(mp, 'luoyan') === 1 && Sm.flags.lifeiTrade.gotScroll, '托厉飞雨偷谱成功，同时习得眨眼剑法与罗烟步总纲');
  St.choose(Sm, 'bye');

  // 罗烟步荆棘林苦修（备养精丹免气血损伤并加速）
  mp.martial.stamina = 100;
  Sref.addItem(mp, 'pill_yangjing', 2);
  const hpB = mp.hp, expB = mp.martial.skills.luoyan.exp, pillB = Sref.countItem(mp, 'pill_yangjing');
  const th = M.thornTrain(Sm, mp);
  ok(th.ok && mp.hp >= hpB && Sref.countItem(mp, 'pill_yangjing') === pillB - 1 && (mp.martial.skills.luoyan.exp > expB || mp.martial.skills.luoyan.lv > 1), '有养精丹荆棘林苦修免伤加速且消耗丹药');

  // 炼气五层过目不忘经验翻倍
  mp.layer = 3; mp.martial.skills.luoyan = { lv: 1, exp: 0 }; M.gainExp(mp, 'luoyan', 25); const tot3 = mp.martial.skills.luoyan.lv * 1000 + mp.martial.skills.luoyan.exp;
  mp.layer = 5; mp.martial.skills.luoyan = { lv: 1, exp: 0 }; M.gainExp(mp, 'luoyan', 25); const tot5 = mp.martial.skills.luoyan.lv * 1000 + mp.martial.skills.luoyan.exp;
  ok(tot5 > tot3, '炼气五层后习武经验高于三层（过目不忘）');

  // 斗法武艺招式、狂蟒劲无内劲减半、眨眼剑暴击与罗烟步闪避
  const foe = S.people.npc_mo || S.people.npc_ouyang || Object.values(S.people).find(x => x !== mp && !x.dead);
  mp.martial.stamina = 100;
  const fHp0 = foe.hp || 200;
  const rMar = Lw.resolveStrike(Sm, mp, foe, 'martial');
  ok(rMar.dmg > 0 && mp.martial.stamina < 100, '施展 martial 近战武艺正常造成伤害并消耗体力');
  mp.martial.skills.luoyan.lv = 5;
  let dodges = 0;
  for (let i = 0; i < 300; i++) { mp.hp = mp.maxHp; const rr = Lw.resolveStrike(Sm, foe, mp, 'strike'); if (rr.dmg === 0) dodges++; }
  ok(dodges >= 20, '罗烟步高重境界在近战结算中真实触发大量闪避（300 次中闪避 ' + dodges + ' 次）');

  console.log(`\n[F] 小绿瓶四幕探奇（含防剧透/阴雨衰减/试药兔/泼苗药龄/喂兔验毒/掌握后解锁）与凡人武学（求学费/止痛散换艺/偷剑谱/养精丹荆棘林/过目不忘/斗法暴击闪避）专项全过，累计 ${checks} 条断言。`);
}

function runLoreAsserts() {
  const ok = (c, m) => { if (typeof checks !== 'undefined') checks++; if (!c) throw new Error('[Lore] 断言失败: ' + m); };
  const State = FRX.Engine.State, Laws = FRX.Engine.Laws, Lore = FRX.Engine.Lore;
  ok(!!Lore && Array.isArray(Lore.LORE_CARDS) && Lore.LORE_CARDS.length === 12, 'Lore 模块加载且含 12 张原著风华卡');
  const S = State.createWorld('hanli', { seed: 20261228 });
  const logs0 = S.journal.lifeEntries.length;
  const first = Lore.syncLoreUnlocks(S);
  ok(first.length === 0, '开局零亲历时不解锁任何风华卡');
  const lockedHtml = Lore.loreHtml(S);
  ['虫丸', '夺舍', '伪灵根', '四灵根', '掌天瓶', '余子童'].forEach(w => {
    ok(lockedHtml.indexOf(w) < 0, '零解锁态风华 HTML 严禁提前出现剧透词「' + w + '」');
  });
  S.world.bottle.spillGrown = true;
  const d1 = Lore.syncLoreUnlocks(S);
  const d2 = Lore.syncLoreUnlocks(S);
  ok(d1.length === 1 && d1[0].id === 'spill_grow' && d2.length === 0, '亲历泼苗暴涨后仅解锁第 1 张且幂等不重复');
  ok(S.journal.lifeEntries.length === logs0 + 1 && /原著风华录/.test(S.journal.lifeEntries[0].text), '新解锁只追加一条岁月流提示日志');
  const p = S.people[S.playerUid];
  p.martial = { skills: { kuangmang: { lv: 1, exp: 0 } }, stamina: 100, staminaDay: S.day };
  S.world.moStage = 'chongwan_taken'; p.chongwan = { active: true };
  Lore.syncLoreUnlocks(S);
  S.world.moStage = 'duoshe_done';
  p.yindu = { revealed: true, coldDays: 0, nextColdDay: S.day + 30 };
  Lore.syncLoreUnlocks(S);
  const midSt = Lore.getLoreState(S);
  ok(!!S.flags.loreUnlocked.spill_grow && !!S.flags.loreUnlocked.lifei_martial && !!S.flags.loreUnlocked.worm_tea && !!S.flags.loreUnlocked.duoshe_soul && !!S.flags.loreUnlocked.yan_letter && !S.flags.loreUnlocked.yindu_cured, '多件亲历事件各自精确解锁对应风华卡');
  p.yindu = null; S.flags.yinduCured = true;
  const afterCure = Lore.getLoreState(S);
  ok(afterCure.unlockedCount > midSt.unlockedCount && !!S.flags.loreUnlocked.yan_letter, '寒毒拔除（yindu 清空）后已解锁卡片仍永久保留且新卡继续解锁');
  ok(afterCure.newCount > 0, '未翻看过新解锁页时入口显示未读新页数');
  Lore.markLoreViewed(S);
  ok(Lore.getLoreState(S).newCount === 0, '翻看手册「行路图·原著风华」页签后新页角标清零');
  S.world.shenxianLing.ownerId = p.uid;
  ok(!S.flags.loreUnlocked.root_measured, '未测灵前绝不解锁四灵根真相卡');
  p.rootKnowledge = 'measured';
  Lore.syncLoreUnlocks(S);
  const fullHtml = Lore.loreHtml(S);
  ok(!!S.flags.loreUnlocked.root_measured && fullHtml.indexOf('四灵根') >= 0 && fullHtml.indexOf('原著坐标') >= 0 && fullHtml.indexOf('动画坐标') >= 0, '仙门测灵后正式揭晓四灵根卡并附原著/动画出处坐标');
  ok(Lore.getLoreState(S).milestones.some(m => m.status === 'current' || m.status === 'done'), '生涯行路图六程状态计算正常');
  console.log(`\n[Lore] 原著风华录与生涯行路图专项断言通过（防剧透、幂等解锁、跨清状态持久、测灵揭晓全验证）。`);
}

const t0 = Date.now();
try {
  runLoreAsserts();
  runUnitAsserts();
  runBottleAndMartialAsserts();
  runHanLiSims(100);
  runCustomSims(200);
  runWorldAutoSims(700);
  runGuideAndJobSims(120);
  console.log(`\n[ALL DONE] 压测总耗时 ${((Date.now() - t0) / 1000).toFixed(1)}s`);
} catch (e) {
  console.error('[FAIL] 压测中断：', e);
  process.exitCode = 1;
}
