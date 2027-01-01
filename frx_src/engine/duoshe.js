/* F3 元神夺舍识海三方博弈引擎（第 58~59 章三铁则 + 余子童渔翁心理；玩家与后台 NPC 共用） */
(function (root) {
  'use strict';
  const FRX = root.FRX = root.FRX || {};
  FRX.Engine = FRX.Engine || {};
  const Sref = () => FRX.Engine.State;
  const rng = () => FRX.Engine.rng;

  // 夺舍三铁则准入校验
  function checkDuoSheRules(S, attacker, host) {
    if (attacker.hasSeizedBefore) return { ok: false, msg: '夺舍铁则第一则：一人一生只能夺舍一次，施展过夺舍的元神已损根基，再施必遭反噬。' };
    if (host.realm === '凡人') return { ok: false, msg: '夺舍铁则第二则：不可对无灵力护体、未入仙道的凡人夺舍——凡躯神魂脆弱且无经脉灵力可借，强行入体会双双俱灭。' };
    // 境界比较：墨大夫练有邪法且神魂存留，判定境界若严格低于目标会受限；原著他以余子童秘法强行施为，但会因等级差压制受创
    return { ok: true, penalty: (attacker.layer || 0) < (host.layer || 0) ? 0.82 : 1 };
  }

  function createSoulArena(S, host) {
    const mo = S.people.npc_mo;
    const hostSoulMax = Math.round(24 + (host.layer || 1) * 9 + (host.spiritSense || 25) * 0.42 + (host.shenClarity || 80) * 0.1);
    // 墨居仁神魂在 58 岁枯朽身体与余子童秘法消耗下已经衰败，且每回合随死期逼近而流逝
    const moSoulMax = 40 + Math.floor(rng().rand(S) * 18); // 38~57 浮动：墨若临时服秘药强提元神则更难缠
    const rules = checkDuoSheRules(S, mo, host);
    const penalty = (rules.ok && rules.penalty) ? rules.penalty : 1;
    return {
      turn: 1,
      hostUid: host.uid,
      penalty,
      feignBuff: false,
      talismanShield: 0,
      yuziAwake: false,
      yuziRevealed: false,
      finished: false,
      winnerUid: null,
      hostSoul: { key: 'host', name: host.name, hp: hostSoulMax, maxHp: hostSoulMax, atk: 11 + (host.layer || 1) * 2.2, guard: 0 },
      moSoul: { key: 'mo', name: '墨居仁', hp: moSoulMax, maxHp: moSoulMax, atk: +(14.5 * penalty).toFixed(2), decay: 2.1, rage: false },
      yuziSoul: { key: 'yuzi', name: '余子童残魂', hp: 23, maxHp: 23, atk: 10.5, hidden: true }
    };
  }

  function aliveSouls(arena) {
    const arr = [arena.hostSoul, arena.moSoul];
    if (arena.yuziAwake) arr.push(arena.yuziSoul);
    return arr.filter(s => s.hp > 0);
  }

  // 执行一回合识海博弈：playerAction 作用于玩家（或后台 NPC 策略），返回 { logs:[], done, outcome }
  function soulRound(S, arena, playerAction) {
    if (arena.finished) return { logs: [], done: true, outcome: arena.winnerUid };
    const logs = [];
    const h = arena.hostSoul, m = arena.moSoul, y = arena.yuziSoul;

    // 余子童第三回合或墨元神重创时苏醒
    if (!arena.yuziAwake && (arena.turn >= 3 || m.hp <= m.maxHp * 0.42)) {
      arena.yuziAwake = true; arena.yuziRevealed = true; y.hidden = false;
      logs.push({ type: 'warn', text: '就在你与那苍老的元神缠斗之际，墨居仁识海深处一道你从未察觉的阴冷气息忽然暴起——一缕灰白色的残魂浮在半空，发出夜枭般的尖笑：“墨兄，你我不如一起做件好事，把这具好皮囊让给小弟如何？”' });
    }

    // 1) 主角（宿主）行动
    const oldH = h.hp;
    if (playerAction === 'guard') {
      h.guard = 0.58; h.hp = Math.min(h.maxHp, h.hp + 5.5);
      logs.push({ text: '你守住灵台玄关，心神抱元守一，将逸散的神魂重新聚拢（魂力微升，本轮受伤大减）。' });
    } else if (playerAction === 'feign') {
      arena.feignBuff = true; h.guard = 0.42;
      logs.push({ text: '你故意放缓神识流转，露出一道“力竭”的破绽，暗中却把全部神识凝成一根无形的针。' });
    } else if (playerAction === 'pill') {
      const host = S.people[arena.hostUid];
      if (Sref().countItem(host, 'pill_yangjing') > 0 || Sref().countItem(host, 'pill_jinsui') > 0) {
        const pid = Sref().countItem(host, 'pill_yangjing') > 0 ? 'pill_yangjing' : 'pill_jinsui';
        Sref().removeItem(host, pid, 1);
        h.hp = Math.min(h.maxHp, h.hp + 13); h.guard = 0.35;
        logs.push({ text: '你以念力引动体内一枚' + FRX.Data.Items[pid].name + '，精纯药力化作暖流涌入识海，魂体瞬间凝实几分（魂力+13）！' });
      } else {
        h.guard = 0.3; h.hp = Math.min(h.maxHp, h.hp + 2);
        logs.push({ text: '你想引丹药救急，可胃里空空如也——身上早没有可用的丹药了！只得勉强提气苦守。' });
      }
    } else if (playerAction === 'talisman') {
      const host = S.people[arena.hostUid];
      if (Sref().countItem(host, 'talisman_dingshen') > 0) {
        Sref().removeItem(host, 'talisman_dingshen', 1);
        arena.talismanShield = 2;
        h.hp = Math.min(h.maxHp, h.hp + 9);
        logs.push({ text: '识海之外，你袖中的定神符无火自燃！一股清凉之意直透眉心，将侵扰心神的邪念尽数挡在体外（魂力+9，两轮心神澄澈）。' });
      } else {
        h.guard = 0.4; h.hp = Math.min(h.maxHp, h.hp + 3);
        logs.push({ text: '你摸向袖口却未摸到定神符，只得强自凝神守住心神。' });
      }
    } else if (playerAction === 'bait' && arena.yuziAwake && y.hp > 0) {
      // 挑拨离间：引墨与余互斗
      const taunt = rng().chance(S, 0.78);
      logs.push({ text: taunt ? '你忽然收手后撤半步，冷笑道：“墨居仁，你当真以为他在帮你？他要夺的也是这具身子！”' : '你试图挑拨二人，那苍老元神却厉声道：“小子，挑拨离间省省吧！先吃了你再说！”' });
      if (taunt) {
        const mTakes = rng().chance(S, 0.6);
        if (mTakes) { m.guard = 0.2; }
        h.guard = 0.25;
        arena._taunted = true;
      } else {
        h.guard = 0.15;
        h.hp = Math.max(1, h.hp - 6);
      }
    } else {
      // strike 主动神识攻击：优先打墨，若玩家选了后续再单独调整（统一攻击当前最主动来犯者）
      let mult = arena.feignBuff ? 1.95 : 1.0;
      arena.feignBuff = false;
      const target = (arena.yuziAwake && y.hp > 0 && m.hp <= 2) ? y : m;
      const dmg = (h.atk * (0.92 + rng().rand(S) * 0.25)) * mult * (target.guard ? (1 - target.guard) : 1);
      target.hp = Math.max(0, target.hp - dmg);
      if (target.hp <= 0) {
        logs.push({ text: '你凝聚神魂全力一绞，' + target.name + '发出一声凄厉的嘶嚎，魂体寸寸崩裂，被你的神识吞没大半！（你感到一股庞杂的记忆洪流涌入识海，头脑微微发涨）' });
      } else {
        logs.push({ text: mult > 1.5 ? '你隐忍多时的神识利剑骤然刺出，正中那苍老元神的核心！墨居仁的元神剧烈一颤，形体都淡了几分！（重创）' : '你迎头撞上那股扑来的灰白雾气，两股神识在识海深处轰然相撞，火花般的刺痛在灵魂深处炸开！' });
      }
    }
    h.guard = h.guard || 0.08;

    // 2) 余子童残魂行动（若已苏醒且存活）：遵循渔翁心理——挑最弱、最想坐收渔利
    if (arena.yuziAwake && y.hp > 0) {
      const target = (m.hp > 0 && (m.hp < h.hp * 0.9 || arena._taunted && rng().chance(S, 0.55))) ? m : h;
      const dmg = y.atk * (0.88 + rng().rand(S) * 0.3) * (target.guard ? (1 - target.guard) : 1) * (arena.talismanShield > 0 && target === h ? 0.25 : 1);
      target.hp = Math.max(0, target.hp - dmg);
      if (target === m) {
        logs.push({ text: '那灰白残魂竟不去咬你，反而一口狠狠撕在墨居仁的元神上！“你……你这叛徒！”墨居仁惊怒交加，不得不分出神识去防身后的恶狼！' });
      } else {
        logs.push({ text: '余子童残魂化作一缕阴风绕到你识海后方，趁你与墨居仁相持时阴恻恻地刺了一记冷针！' });
      }
    }

    // 3) 墨居仁主元神行动（若未被打散）
    if (m.hp > 0) {
      const low = m.hp < m.maxHp * 0.3;
      if (low && !m.rage && rng().chance(S, 0.5)) m.rage = true;
      // 若余子童刚咬得他很痛或本轮被挑拨激怒且重伤，墨有更高概率回身反击余子童
      if (arena.yuziAwake && y.hp > 0 && ((arena._taunted && m.hp < 20) || rng().chance(S, 0.22))) {
        const dmg = m.atk * 1.05 * (0.9 + rng().rand(S) * 0.2);
        y.hp = Math.max(0, y.hp - dmg);
        logs.push({ text: '墨居仁怒极攻心，掉转枪口朝余子童残魂狠狠轰去：“丧家之犬，也敢算计老夫！”' + (y.hp <= 0 ? '余子童的残魂在这记重击下彻底溃散！' : '') });
      } else {
        const atkVal = m.atk * (m.rage ? 1.28 : 1.0) * (0.9 + rng().rand(S) * 0.24);
        const dmg = atkVal * (h.guard ? (1 - h.guard) : 1) * (arena.talismanShield > 0 ? 0.45 : 1);
        h.hp = Math.max(0, h.hp - dmg);
        logs.push({ text: m.rage ? '墨居仁眼见肉身枯朽将死，彻底发了狠，整张元神面孔涨成暗红色，不顾一切地朝你神魂深处猛撞过来！' : '一股阴冷黏腻的意念强行挤入你的神魂边缘，试图侵蚀你的意识——是夺舍！你死死守住最后一丝清明！' });
      }
      // 肉身枯朽寿尽衰减
      m.hp = Math.max(0, m.hp - m.decay);
      if (m.hp > 0 && m.hp < 4) { m.hp = 0; logs.push({ text: '墨居仁的元神因肉身亡故、魂力枯竭，在本能挣扎后轰然散作漫天灰雾……' }); }
    }
    arena._taunted = false;

    arena.talismanShield = Math.max(0, arena.talismanShield - 1);
    arena.turn += 1;
    if (h.hp <= 0) h.hp = 0;

    // 判定终局：宿主存活且墨死则先进入“墨亡”检查余子童
    if (m.hp <= 0 && h.hp > 0) {
      if (arena.yuziAwake && y.hp > 0) {
        // 还有第三方在场，战斗继续（玩家下一轮可继续操作）
        arena._moDead = true;
      } else {
        arena.finished = true; arena.winnerUid = arena.hostUid;
      }
    }
    if (arena.yuziAwake && y.hp <= 0 && m.hp <= 0 && h.hp > 0) {
      arena.finished = true; arena.winnerUid = arena.hostUid;
    }
    if (h.hp <= 0) {
      arena.finished = true;
      // 宿主魂灭：墨与余若都还活着，他们继续争（背景推演），但若余已死则墨得肉身
      arena.winnerUid = (m.hp > 0) ? 'npc_mo' : (y.hp > 0 ? 'yuzi' : null);
    }

    return { logs, done: arena.finished, outcome: arena.winnerUid, moDead: arena._moDead };
  }

  // 后台自动策略（用于无人旁观的韩立 LifeArc）：依据真实魂力与背包丹药决策，无剧情偏袒
  function autoSoulPolicy(arena) {
    const h = arena.hostSoul, m = arena.moSoul;
    if (h.hp < h.maxHp * 0.38) return (h.hp < h.maxHp * 0.28) ? 'pill' : 'guard';
    if (arena.turn === 1 && arena.hostUid === 'npc_hanli') return 'guard'; // 韩立天生谨慎先试对方深浅
    if (m.hp < h.atk * 1.5 && m.hp > 0) return 'strike';
    if (!arena.feignBuff && m.hp > m.maxHp * 0.55 && h.hp > h.maxHp * 0.72 && arena.turn % 3 === 2) return 'feign';
    return 'strike';
  }

  function simulateSoulWar(S, hostUid) {
    const host = S.people[hostUid];
    const arena = createSoulArena(S, host);
    let guard = 0;
    while (!arena.finished && guard < 40) {
      guard++;
      const act = autoSoulPolicy(arena);
      soulRound(S, arena, act);
    }
    return arena;
  }

  FRX.Engine.Duoshe = { checkDuoSheRules, createSoulArena, soulRound, autoSoulPolicy, simulateSoulWar };
})(typeof globalThis !== 'undefined' ? globalThis : this);
