/* 后台世界自走器：韩立 NPC 的 LifeArc（按准备度账本推演）、编年史 ERA_BEATS、真实传闻 */
(function (root) {
  'use strict';
  const FRX = root.FRX = root.FRX || {};
  FRX.Engine = FRX.Engine || {};
  const Sref = () => FRX.Engine.State;
  const Laws = () => FRX.Engine.Laws;
  const rng = () => FRX.Engine.rng;

  function moAlive(S) { return S.people.npc_mo && !S.people.npc_mo.dead; }
  function hanLiNpc(S) { return S.people.npc_hanli; }
  function pushLore(S, entry) { S.loreLog.unshift(entry); if (S.loreLog.length > 220) S.loreLog.length = 220; }

  // 韩立 NPC 后台自主生活：凝液种田炼丹、藏拙修炼（玩家不选他时他自己也在过真实日子！）
  function tickHanLiLife(S, isBulk) {
    const hl = hanLiNpc(S);
    if (!hl || hl.dead) return;
    // 若韩立肉身已被夺舍（灵魂变成墨居仁），行为模式完全不同：不再种田凝液，而是潜伏练邪功
    if (hl.soulOwnerName === '墨居仁') {
      if (S.day % 30 === 0) { hl.mp = hl.maxMp; hl.spiritSense += 0.05; }
      return;
    }

    // 若玩家就是韩立（非自定义），这里由玩家自己操控，不替玩家自动种田修炼
    // 自创世界或非玩家操控韩立时：韩立作为独立 NPC 会在入谷第 4 年余自己翻出小瓶试出催药秘密（原著 14 岁试药）
    const bNpc = S.world.bottle;
    if (Laws().hasBottle(S, hl) && bNpc.bottleStage === 'forgotten' && S.day >= 4.9 * 365 && (S.playerUid !== hl.uid || S.flags.autopilotHanLi)) {
      Laws().masterBottleDirectly(S, hl, '韩立自行摸索出了小瓶的催药秘密');
    }
    if (S.playerUid === hl.uid && !S.flags.autopilotHanLi) return;

    // 1) 他用自己的瓶子种田（若瓶子被别人抢走或偷走，他的凝液立刻归零！）
    const hasB = Laws().hasBottle(S, hl);
    if (hasB && S.day % 16 === 0) {
      const b = S.world.bottle;
      if (b.drops >= 1) {
        // 滴在自带的私有暗田（逻辑药田账目：直接给韩立家底产出高年份三乌草，计入真实药效转换）
        b.drops -= 1;
        hl._privateHerbAge = (hl._privateHerbAge || 5) + 100; // 催肥的一批草药
      }
    }
    if (hl.layer < 11 && S.day % 40 === 0 && (hl._privateHerbAge || 0) >= 20) {
      // 用 20 年积压药龄折算炼一炉丹（他自己的手艺，不用玩家配方弹窗）
      hl._privateHerbAge -= 20;
      if (rng().chance(S, 0.8)) Sref().addItem(hl, 'pill_huanglong', 2);
    }

    // 2) 韩立日常修炼（有丹吃药冲层，四层墙对他有丹突破）
    if (hl.realm === '炼气' && hl.layer < 13) {
      const envQi = (FRX.Data.Nodes[hl.location] && FRX.Data.Nodes[hl.location].qi) || 0.6;
      // 对齐 P2 官方年历（16六层/18九层/21十一层/25筑基）的 NPC 自走工程参数（不硬写层数，全程走真实吐纳/服丹/冲关账本）：
      // ① 丹毒自律：丹渣 <28 且距上次服丹 >=30 日才服黄龙/金髓，避免 0.16/日衰减下丹渣顶满 100 拖慢修炼与冲关；
      // ② 11 层起黄龙/金髓过 maxLayer 失效，停炼黄龙丹，改耗私域高年份灵药药龄炼化灵力助 11～12 层圆满 13 层（不开新丹方、不印物品）；
      // ③ 18 岁入黄枫谷后按仙门灵地灵气浓度 1.7 结算；当层真元盈满即冲关不空攒跨层真元，消除经验囤积连跳。
      const ageNow = Sref().ageOf(hl, S.day);
      const effEnvQi = ageNow >= 18 ? 1.7 : envQi;
      let canEat = false;
      if (hl.layer <= 10 && (hl.danZha || 0) < 28 && (S.day - (hl._hlPillDay || -999)) >= 30) {
        const pId = Sref().countItem(hl, 'pill_huanglong') > 0 ? 'pill_huanglong' : (Sref().countItem(hl, 'pill_jinsui') > 0 ? 'pill_jinsui' : null);
        if (pId) { const tp = Laws().takePill(S, hl, pId); if (tp && tp.gain) { canEat = true; hl._hlPillDay = S.day; } }
      }
      const cultMult = ageNow < 18 ? (hl.layer <= 6 ? 0.42 : 0.85) : (ageNow >= 21 && hl.layer >= 11 ? 1.65 : 1.25);
      const curNeedDaily = Laws().LAYER_EXP[hl.layer] || 500;
      hl.exp = Math.min(curNeedDaily, hl.exp + Laws().dailyCultivateExp(S, hl, effEnvQi, canEat) * cultMult);
      if (hl.layer >= 11 && hl.layer < 13 && hasB && S.day % 20 === 0 && (hl._privateHerbAge || 0) >= 20) {
        hl._privateHerbAge -= 20;
        const curNeedHerb = Laws().LAYER_EXP[hl.layer] || 2560;
        hl.exp = Math.min(curNeedHerb, hl.exp + 140);
      }
      // 韩立自己知道藏拙：升了层 knownLayer 保持在玩家/墨大夫探查时的层数
      const need = Laws().LAYER_EXP[hl.layer] || 500;
      if (hl.exp >= need && !hl.inSeclusionForced && !(hl.canonDropGuardUntil > S.day)) {
        // 用与玩家相同的冲关判定但成功率高一点（准备充分），冲关后真实层数涨，knownLayer 藏拙
        const before = hl.layer;
        // 原著借丹冲四层：冲三层关当日未服丹且囊中备有黄龙/金髓时，先服一粒借药力
        if (hl.layer === 3 && hl._lastExpPillDay !== S.day) {
          const bp = Sref().countItem(hl, 'pill_huanglong') > 0 ? 'pill_huanglong' : (Sref().countItem(hl, 'pill_jinsui') > 0 ? 'pill_jinsui' : null);
          if (bp) Laws().takePill(S, hl, bp);
        }
        Laws().tryBreakthrough(S, hl, effEnvQi);
        if (hl.layer > before) hl.knownLayer = Math.max(3, Math.min(hl.layer - 1, hl.layer - 1)); // 对外只露低层
        // 玩家若是韩立本人但没开 autopilot 不会走这里
        if (hl.layer >= 4) hl.hasHiddenLayer = true;
      }
    }

    // 3) 韩立与墨大夫的师徒生死链（NPC 视角自主推进，不依赖玩家在场！）
    if (S.mode === 'hanli' && S.playerUid === hl.uid && !S.flags.autopilotHanLi) return;
    const age = Sref().ageOf(hl, S.day);
    const w = S.world;

    // 韩立 NPC 未服虫丸且约 15.35 岁时：若墨大夫活着且未被玩家杀，墨大夫把虫丸赐给韩立
    if (!hl.chongwan && !hl.yindu && !w.hanliNpcChongwanDone && age >= 15.35 && moAlive(S) && hl.location === 'shenshou') {
      w.hanliNpcChongwanDone = true;
      w.hanliNpcChongwanDay = S.day;
      hl.chongwan = { takenDay: S.day, deadlineDay: S.day + 365 };
      // 若玩家当时人就在神手谷，写一个“你在谷里看见那一幕”的私信入识海
      if (S.people[S.playerUid] && S.people[S.playerUid].location === 'shenshou') {
        FRX.Engine.Clock.pushWorldRumor(S, 'shenshou', '今日午后墨大夫把韩师弟独自叫进了后屋，半个时辰后韩师弟出来时脸色有些发白，手里紧紧攥着一个空瓷瓶。', true);
      }
      pushLore(S, { day: S.day, yearLabel: Sref().formatDay(S.day), uid: 'npc_hanli', text: '（后台）韩立服下了墨大夫赐下的“保身丹丸”（实为虫丸）。' });
    }

    // 韩立服虫丸后约第 295~320 天：讨解药并引发夺舍
    if (hl.chongwan && (S.day - hl.chongwan.takenDay) >= 305 && moAlive(S)) {
      // 讨解药：有第四层功力为质（韩立此时大概率四层）或实力强逼
      if (hl.layer >= 4) {
        hl.chongwan = null;
        hl.yindu = { startDay: S.day, deadlineDay: S.day + 730, revealed: false };
        w.hanliNpcAntidoteDay = S.day;
        // 夺舍在服解药后约 150~210 天内发动
        w.hanliNpcDuoDay = S.day + 165 + Math.floor(rng().rand(S) * 30);
        pushLore(S, { day: S.day, yearLabel: Sref().formatDay(S.day), uid: 'npc_hanli', text: '（后台）韩立展露四层功力为质，从墨大夫处讨得解药服下，虫毒消解，暗染阴毒。' });
      } else if ((S.day - hl.chongwan.takenDay) >= 345) {
        // 无四层功力，死线逼近冒险强抢或被杀
        runHanLiDuoSheResolution(S, true);
      }
    }

    // 若玩家是韩立本人且服了解药但没触发夺舍，且墨大夫活着，由玩家自己的夺舍戏台处理（moClash），这里不重复处理

    // 韩立夺舍后台到期执行（非玩家操控的韩立）
    if (w.hanliNpcDuoDay && S.day >= w.hanliNpcDuoDay && S.playerUid !== 'npc_hanli' && moAlive(S) && !hl.dead) {
      w.hanliNpcDuoDay = null;
      runHanLiDuoSheResolution(S, false);
    }

    // 韩立 NPC 知阴毒后自行去嘉元城解阴毒（约 120~180 天后启程）
    if (hl.yindu && hl.yindu.revealed && !hl.dead && S.day - (hl.yindu.revealDay || S.day) >= 120 && S.day % 5 === 0) {
      if (S.people.npc_ouyang && !S.people.npc_ouyang.dead) {
        // 与欧阳飞天搏杀准备度账本推演
        const prep = 20 + hl.layer * 8 + (Sref().countItem(hl, 'item_feijian') > 0 ? 15 : 0) + (Sref().countItem(hl, 'fubao_sword_seal') > 0 ? 25 : 0) + (Sref().countItem(hl, 'poison_wutou') > 0 ? 10 : 0) + 18;
        if (rng().chance(S, Math.min(0.94, prep / 100))) {
          killOuyang(S, Sref().countItem(hl, 'fubao_sword_seal') > 0 ? '在独霸山庄赏月时被一位年轻神医以剑符灰芒枭首' : '在独霸山庄被一位姓韩的年轻神医刺死');
          S.world.ouyangDefeated = true;
          S.people.npc_yanshi.inv = S.people.npc_yanshi.inv.filter(x => x.id !== 'item_warm_jade');
          hl.yindu = null; // 彻底化解！
          Sref().addLifeLog(S, hl.uid, '韩立远赴嘉元城，入独霸山庄除去怒狮欧阳飞天之患，借得严氏陪嫁暖阳宝玉贴身温养三日，除尽骨髓阴毒。');
          FRX.Engine.Clock.pushWorldRumor(S, 'jiayuan', '听说了么？独霸山庄那个练霸王甲、号称怒狮的欧阳飞天被人宰了！出手的是个看着斯斯文文的年轻神医，如今嘉元城墨府把他奉为上宾呢！', true);
        }
      } else {
        hl.yindu = null;
      }
    }

    // 韩立 NPC 若拿到引魂钟与曲魂或法术知识（夺舍后）
    // 他 17 岁后开始在外游历历练，但位置在镜州一带游荡（玩家可在舆图上碰到他）
  }

  function killOuyang(S, how) {
    const oy = S.people.npc_ouyang;
    if (oy && !oy.dead) FRX.Engine.Clock.killPerson(S, oy, how || '重伤不治');
    S.world.ouyangDefeated = true;
  }

  function runHanLiDuoSheResolution(S, forcedEarly) {
    const hl = S.people.npc_hanli;
    if (!hl || hl.dead || !moAlive(S)) return;
    const meUid = S.playerUid;
    // 若玩家是韩立本人且正在自己玩，不替玩家结算（须在 simulateSoulWar 前拦截，避免空烧主随机序列）
    if (meUid === 'npc_hanli' && S.mode === 'hanli') return;
    // 后台推演同样调用与玩家完全一样的 simulateSoulWar 引擎（零双标！）
    const arena = FRX.Engine.Duoshe.simulateSoulWar(S, 'npc_hanli');
    const mo = S.people.npc_mo;

    if (arena.winnerUid === 'npc_hanli') {
      // 韩立反杀墨大夫：肉身死亡，余子童残魂被灭
      FRX.Engine.Clock.killPerson(S, mo, '夺舍反噬，元神被韩立吞灭，肉身僵毙', 'npc_hanli');
      S.world.moStage = 'duoshe_done';
      S.world.duosheVictorText = '韩立活了下来';
      hl.chongwan = null;
      if (hl.yindu) { hl.yindu.revealed = true; hl.yindu.revealDay = S.day; } // 拆遗书知真相
      // 得墨大夫遗物：银票、药理札记、引魂钟与铁奴曲魂线索、仙家常识
      hl.knowsXianxia = true;
      hl.silver += Math.round(mo.silver * 0.7);
      mo.silver = Math.round(mo.silver * 0.3);
      Sref().addItem(hl, 'book_mo_notes', 1);
      Sref().addItem(hl, 'pill_huanglong', 6);
      // 墨彩环/严氏线索与曲魂（铁奴护主）
      Sref().addItem(hl, 'token_mo_letter', 1);
      // 铁奴曲魂认主归属记录
      hl.hasQuHun = true;
      Sref().addLifeLog(S, hl.uid, '（后台）夺舍之夜后，墨大夫对外宣称“闭关坐化”，神手谷换成了韩医师做主。他开始翻看一堆修真残篇与丹方。');
      FRX.Engine.Clock.pushWorldRumor(S, 'shenshou', '神手谷的墨神医昨夜仙去了！后事都是谷里那个姓韩的年轻徒弟一手操办的，啧啧，那后生临危不乱，真不简单……', true);
    } else {
      // 韩立败北：躯体被墨居仁或余子童夺占！
      const winner = arena.winnerUid === 'yuzi' ? '余子童' : '墨居仁';
      S.world.moStage = 'duoshe_done';
      S.world.duosheVictorText = winner + '占据了韩立的肉身';
      // 韩立人格神魂消散（属于韩立的灵魂死亡；肉体 uid 仍叫 npc_hanli 但灵魂已换！）
      hl.chongwan = null; hl.yindu = null;
      hl.soulOwnerName = winner; // 极重要：以后他不再凝小瓶，性格行事完全换人！
      hl.knownLayer = hl.layer;
      // 凶手夺舍后找韩立记忆：小瓶若埋土中他有 35% 概率从记忆碎片里摸出位置
      if (S.world.bottle.ownerUid === 'npc_hanli' && S.world.bottle.spot !== 'on_person' && rng().chance(S, 0.35)) {
        S.world.bottle.spot = 'on_person'; // 被从土里翻出来拿在手里
      }
      if (winner === '墨居仁') { mo.dead = true; mo.deathDay = S.day; } // 旧肉身亡
      FRX.Engine.Clock.pushWorldRumor(S, 'shenshou', '怪事了……神手谷的韩小子大病一场后像是换了个人，看人的眼神冷得很，连以前常走动的厉师兄都不大理了。', true);
      pushLore(S, { day: S.day, yearLabel: Sref().formatDay(S.day), uid: 'npc_hanli', text: '（后台）夺舍之局终了，韩立神魂溃灭，其躯体被' + winner + '占据。' });
    }
  }

  // 墨大夫对玩家（玩家自创造访或玩家韩立互动）与野狼帮大战后台结果
  function tickEraBeats(S) {
    const beats = FRX.Data.ERA_BEATS;
    beats.forEach(b => {
      if (b.once && S.world.eraFired[b.id]) return;
      if (!b.once) {
        const cnt = S.world.eraCounts[b.id] || 0;
        const maxF = b.maxFire || 99;
        if (cnt >= maxF) return;
        const lastDay = S.world.eraLastDay && S.world.eraLastDay[b.id];
        const baseT = b.trigger;
        // 非一次性按上次触发间隔判定
        if (lastDay != null) {
          if (S.day - lastDay < (b.interval || 365)) return;
        } else if (!baseT(S)) return;
      } else if (!b.trigger(S)) return;

      S.world.eraFired[b.id] = true;
      S.world.eraCounts[b.id] = (S.world.eraCounts[b.id] || 0) + 1;
      S.world.eraLastDay = S.world.eraLastDay || {};
      S.world.eraLastDay[b.id] = S.day;

      // 地区状态账本真实变化
      if (b.region && S.world.regionState[b.region]) {
        const rs = S.world.regionState[b.region];
        if (b.warDelta) rs.warLevel = Math.min(4, (rs.warLevel || 0) + b.warDelta);
        if (b.warLevelSet != null) rs.warLevel = b.warLevelSet;
        if (b.priceMult) {
          rs.priceMult = b.priceMult;
          // 全国大势（region: 'yueguo'）物价修正同步作用于所有实际地图节点所属地区，修复 5 节点商店吃不到涨价 bug
          if (b.region === 'yueguo') {
            Object.keys(S.world.regionState).forEach(rk => { S.world.regionState[rk].priceMult = b.priceMult; });
          }
        }
        if (b.factionChange) rs.faction = b.factionChange;
      }
      // 传闻按玩家所在地域距离投递（韩立若在北凉，越国旧地的事有延迟才听说）
      FRX.Engine.Clock.pushWorldRumor(S, 'yueguo', b.textWorld, true);
      if (S.worldRumors[0]) S.worldRumors[0].mainBeat = b.id;
      b.rumors.forEach((r, idx) => {
        FRX.Engine.Clock.pushWorldRumor(S, 'yueguo_far', r.text, r.truth);
        if (idx === 0 && S.worldRumors[0]) S.worldRumors[0].linkedBeat = b.id;
      });
      pushLore(S, { day: S.day, yearLabel: Sref().formatDay(S.day), uid: 'world', text: '【时代变迁】' + b.textWorld });
    });
  }

  // 野狼帮大战窗口触发（结构性地方大势，删掉韩立也照打！）
  function tickWolfWarTrigger(S, report) {
    const ww = S.world.wolfWar;
    if (ww.state === 'unstarted' && S.day >= 2900) { // 韩立约 17.95 岁，18 岁大战窗口
      ww.state = 'erupted';
      ww.startedDay = S.day;
      S.world.regionState.qixuan.warLevel = 3;
      FRX.Engine.Clock.pushWorldRumor(S, 'caimen', '急报！野狼帮三千帮众昨夜攻破彩霞山外围三道寨门，黑压压直扑七玄门总坛！有人说阵前站着一个脚踩金光的道人，仙家法术凡人刀枪根本近不了身！', true);
      if (S.worldRumors[0]) S.worldRumors[0].priority = true;
      if (meNearbyForWar(S)) { S.playerRumors.unshift({ id: S.worldRumors[0] ? S.worldRumors[0].id : 'w_' + S.day, day: S.day, text: '急报！野狼帮三千帮众昨夜攻破彩霞山外围寨门！阵前有人脚踏金光，刀枪不入——七玄门危在旦夕！', truthKnown: false, place: '彩霞山', nodeId: 'caimen' }); if (S.playerRumors.length > 80) S.playerRumors.length = 80; }
      // 若玩家就在交战地，标记可进入情境舞台
      const me = S.people[S.playerUid];
      if (me && !me.dead && (me.location === 'caimen' || me.location === 'shenshou')) {
        if (report) report.wolfWarNow = true;
      }
      // 若玩家不在场，大战按参与势力真实推演并立即推进 6 天战局
      if (!me || (me.location !== 'caimen' && me.location !== 'shenshou' && me.location !== 'qingniu')) {
        resolveRemoteWolfWar(S);
      }
    }
    // 若大战爆发后玩家一直不去管，30 天后战火也会自行分出胜负
    if (ww.state === 'erupted' && ww.startedDay && S.day - ww.startedDay >= 30) {
      resolveRemoteWolfWar(S);
    }
  }

  function resolveRemoteWolfWar(S) {
    const ww = S.world.wolfWar;
    if (ww.state === 'resolved') return;
    ww.state = 'resolved'; ww.resolvedDay = S.day; ww.winner = 'qixuan';
    S.world.regionState.qixuan.warLevel = 1;
    S.world.regionState.qixuan.faction = '七玄门（惨胜，门中伤亡惨重）';
    // 金光上人被击杀与令牌归属：若韩立活着且未离镜州且未被玩家夺过令，韩立参与截杀有较高把握（准备度账本），否则金光上人死在乱战或被人拾遗
    const hl = S.people.npc_hanli;
    const me = S.people[S.playerUid];
    const playerOwnsToken = S.world.shenxianLing.ownerId === me.uid;
    if (!playerOwnsToken && hl && !hl.dead && hl.soulOwnerName === '韩立' && rng().chance(S, 0.86)) {
      FRX.Engine.Clock.killPerson(S, S.people.npc_jinguang, '野狼帮攻山战中死于韩立的暗算与符火');
      S.world.shenxianLing.ownerId = 'npc_hanli';
      S.world.shenxianLing.holderNote = '韩立夺得金光上人遗物';
      ww.jinguangFate = '被韩立斩杀';
      ww.hanliRole = 'killed_jinguang';
      // 飞剑与符宝流转给韩立（若存在其账本）
      const jg = S.people.npc_jinguang;
      jg.inv = jg.inv.filter(x => {
        if (x.id === 'item_feijian' || x.id === 'fubao_jingguangzhuan' || x.id === 'fubao_sword_seal' || x.id === 'talisman_huodan') {
          Sref().addItem(hl, x.id, x.count || 1, x.energyPool != null ? { energyPool: x.energyPool } : undefined); return false;
        }
        return true;
      });
      Sref().addLifeLog(S, hl.uid, '野狼帮攻山一役，你趁着乱局杀掉（并以驱物手段夺符）了那个叫金光上人的修士，从他处得了一块刻着“升仙”二字的木牌，还有那张画着灰色小剑的剑符。');
    } else if (!playerOwnsToken) {
      // 令牌不在玩家手里而韩立又拿不到：金光上人死于乱军，令牌遗落现场或流散江湖
      S.world.shenxianLing.ownerId = 'field:caimen';
      S.world.shenxianLing.holderNote = '彩霞山战后废墟的某处尸骸旁（可前往后山废墟搜寻）';
      if (!S.people.npc_jinguang.dead) FRX.Engine.Clock.killPerson(S, S.people.npc_jinguang, '野狼帮攻山战中死于乱军');
      ww.jinguangFate = '战死于乱军';
    } else {
      ww.jinguangFate = '被你（或他人）提前取走了升仙令，但其人仍卷入此战';
      if (rng().chance(S, 0.45)) {
        if (!S.people.npc_jinguang.dead) FRX.Engine.Clock.killPerson(S, S.people.npc_jinguang, '虽无升仙令在身，仍在攻山战中重伤殒命');
        ww.jinguangFate = '虽无升仙令在身，仍在攻山战中重伤殒命';
      }
    }
    FRX.Engine.Clock.pushWorldRumor(S, 'qingniu', '彩霞山那一仗打得天昏地暗，七玄门惨是惨胜，死伤遍地！听说野狼帮请来的那个会发金光的仙人也折在山上，被雷火劈得尸骨无存！', true);
    pushLore(S, { day: S.day, yearLabel: Sref().formatDay(S.day), uid: 'world', text: '【野狼帮大战落幕】七玄门惨胜守住彩霞山，江湖格局重划；金光上人' + ww.jinguangFate + '。' });
  }

  function tickDaily(S, report) {
    if (FRX.Engine.Intent && FRX.Engine.Intent.tickDaily) FRX.Engine.Intent.tickDaily(S);
    if (FRX.Engine.Intent && FRX.Engine.Intent.tickMonthly && Math.floor(S.day / 30) !== Math.floor((S.day - 1) / 30)) FRX.Engine.Intent.tickMonthly(S);
    tickEraBeats(S);
    tickWolfWarTrigger(S, report);
    tickHanLiLife(S, false); // 与玩家在世时完全一致的后台推进，跨世快进绝不缩水
    if (FRX.Engine.CanonTrack && FRX.Engine.CanonTrack.tickDaily) FRX.Engine.CanonTrack.tickDaily(S); // v0.9.2 正典来源链后台守恒推进
    // 其它重要 NPC 寿终处理（孙药师等自然老死留下遗产与墓碑）
    if (S.day % 10 === 0) {
      ['npc_sun'].forEach(id => {
        const p = S.people[id];
        if (p && !p.dead && Sref().ageOf(p, S.day) > p.lifespanYears && rng().chance(S, 0.03)) {
          FRX.Engine.Clock.killPerson(S, p, '年迈体衰，于回春堂后院安详离世');
          // 手批札记流入遗物，放在回春堂可凭交情或买下（不凭空消失）
          p.droppedNotesAtShop = true;
          FRX.Engine.Clock.pushWorldRumor(S, 'qingniu', '唉，回春堂的孙老药师前天夜里走了，坐了一辈子堂，救过的人从街头排到街尾。出殡那天他那个当军官的儿子总算赶回来披麻戴孝了。', true);
        }
      });
    }
  }

  function meNearbyForWar(S) {
    const m = S.people[S.playerUid];
    return m && !m.dead && (m.location === 'caimen' || m.location === 'shenshou' || m.location === 'qingniu');
  }

  FRX.Engine.WorldTick = { tickDaily, killOuyang, resolveRemoteWolfWar, runHanLiDuoSheResolution };
})(typeof globalThis !== 'undefined' ? globalThis : this);
