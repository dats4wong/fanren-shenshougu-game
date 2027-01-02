/* 唯一世界时间函数 advanceDays(S, n, opts)、寿元伤病、死亡结算与随机投胎（F8 / 2.1 铁律）
   铁律：仅本模块可写 S.day；跨世快进与正常时间流逝调用同一个 stepOneDay（世界绝不缩水）。 */
(function (root) {
  'use strict';
  const FRX = root.FRX = root.FRX || {};
  FRX.Engine = FRX.Engine || {};
  const Sref = () => FRX.Engine.State;
  const Laws = () => FRX.Engine.Laws;
  const rng = () => FRX.Engine.rng;

  function tickPersonDaily(S, p) {
    if (p.dead) return;
    if (p.protectMinor) return; // 投胎转世后的婴幼儿时期由今生父母庇护抚养，不走江湖伤病衰老
    p.shenClarity = Math.min(100, p.shenClarity + 16);
    if (p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + (p.realm === '炼气' ? 2.2 : 1.5));
    if (p.mp < p.maxMp) p.mp = Math.min(p.maxMp, p.mp + (p.realm === '炼气' ? 5 : 0));
    if (p.danZha > 0) p.danZha = Math.max(0, p.danZha - 0.16);
    Object.keys(p.tolerance || {}).forEach(k => { p.tolerance[k] = Math.max(0.05, p.tolerance[k] - 0.00012); });
    if (p._poisoned && p._poisoned > 0) { p.hp = Math.max(1, p.hp - 2); p._poisoned -= 1.2; }
    const age = Sref().ageOf(p, S.day);
    if (age > p.lifespanYears) {
      p.hp -= 2.5;
      if (p.hp <= 0) { killPerson(S, p, '寿元耗尽，坐化于室'); return; }
    }
  }

  function tickPlotsDaily(S) {
    const ab = (FRX.Engine.Laws && FRX.Engine.Laws.agriEffects) ? FRX.Engine.Laws.agriEffects(S.people[S.playerUid]) : { growMult: 1, nutrientSave: 0 };
    S.plots.forEach(pl => {
      if (!pl.herbId) return;
      const hMo = FRX.Engine.Homestead ? FRX.Engine.Homestead.moistureLossMult(S, pl) : 1;
      pl.moisture = Math.max(0, pl.moisture - (pl.kind === 'spirit' ? 2.8 : 2.2) * hMo);
      const hNu = FRX.Engine.Homestead ? FRX.Engine.Homestead.nutrientLossMult(S, pl) : 1;
      pl.nutrient = Math.max(0, pl.nutrient - 0.38 * hNu * (1 - ab.nutrientSave));
      if (pl.zhaBias > 0) pl.zhaBias = Math.max(0, pl.zhaBias - 0.18);
      let growMult = 1;
      if (pl.moisture < 22 || pl.nutrient < 18) growMult = 0.15;
      else if (pl.moisture > 45 && pl.nutrient > 40) growMult = 1.25;
      const s3CaveB = (FRX.Engine.CanonTrack && FRX.Engine.CanonTrack.S3) ? FRX.Engine.CanonTrack.S3.caveHerbGrowBonus(S, pl) : 1;
      pl.ageDays += growMult * (FRX.Engine.Homestead ? FRX.Engine.Homestead.plotGrowMult(S, pl) : 1) * ab.growMult * s3CaveB;
      if (pl.moisture === 0 && rng().chance(S, 0.05)) pl.wilt = true;
    });
  }

  function checkCountdowns(S) {
    const p = S.people[S.playerUid];
    if (p.dead) return 'dead';
    if (p.chongwan) {
      const left = p.chongwan.deadlineDay - S.day;
      if (left <= 0) {
        killPerson(S, p, '尸虫丸潜伏期尽，虫蛊破腹噬心而死（未服解药）');
        return 'dead';
      }
      if (left <= 75 && !p.chongwan.nearWarned) {
        p.chongwan.nearWarned = true;
        Sref().addLifeLog(S, p.uid, '你小腹深处那团蛰伏的阴冷蛊气开始不安地蠕动——算算日子，虫丸的安全期最多只剩两个半月了！墨大夫那边催你去后屋“验功”的信，已经来了两封。');
      }
    }
    if (p.yindu) {
      const left = p.yindu.deadlineDay - S.day;
      if (p.yindu.revealed && left <= 60 && !p.yindu.frostWarned) {
        p.yindu.frostWarned = true;
        Sref().addLifeLog(S, p.uid, '这几日清晨运功，你指尖总会莫名结出一层薄霜，四肢真气流转滞涩——遗书里说，这是阴毒即将发作的“晨寒灵滞”之兆！最多只剩两个月了，嘉元城暖阳宝玉必须到手！');
      }
      if (left <= 0) {
        killPerson(S, p, '墨门阴毒期满发作，寒毒攻心，仙石难救');
        return 'dead';
      }
    }
    return null;
  }

  function killPerson(S, p, cause, killerUid) {
    if (p.dead) return;
    p.dead = true; p.deathDay = S.day; p.deathCause = cause;
    p.hp = 0; p.chongwan = null;
    const age = Sref().ageOf(p, S.day).toFixed(1);

    const bottle = S.world.bottle;
    if (bottle.exists && bottle.ownerUid === p.uid) {
      if (bottle.spot === 'on_person' || bottle.spot === 'outer_pack') {
        bottle.ownerUid = null;
        bottle.spot = 'dropped_at:' + p.location;
        S.world.deadDropBottle = { uid: p.uid, node: p.location, day: S.day };
      }
    }

    const grave = {
      id: Sref().uidGen(S, 'grave'), personUid: p.uid, name: p.name,
      deathDay: S.day, ageText: age, yearSpan: '生于越历' + Sref().yearNumOfDay(p.birthDay) + '年 — 卒于越历' + Sref().yearNumOfDay(S.day) + '年',
      node: p.location || 'shenshou', cause,
      epitaph: p.bioTrace ? p.bioTrace.slice(0, 50) + '……' : ('一生浮沉于镜州山水间，终年约 ' + Math.floor(age) + ' 岁。'),
      buriedItems: [], visitorsLog: []
    };
    S.graves.unshift(grave);
    p.graveId = grave.id;

    if (p.uid === S.playerUid) {
      S.pendingRebirth = {
        deadUid: p.uid, name: p.name, ageText: age, cause,
        deathDay: S.day, lifeNum: S.lifeNum,
        chronicle: S.journal.lifeEntries.slice(0, 40),
        isHanLiRun: !!p.isHanLi && S.mode === 'hanli'
      };
      S.journal.metaLives.unshift({ name: p.name, ageText: age, cause, deathDay: S.day, lifeNum: S.lifeNum });
      Sref().addLifeLog(S, p.uid, '【此生终结】' + cause + '。享年约 ' + age + ' 岁。世间的风依旧在吹，而你这一生的故事，成了旁人嘴里的传闻。');
    }
    if (p.isMo) {
      pushWorldRumor(S, 'shenshou', '神手谷那位深居简出的墨神医，好些天没露面了，听说谷里的药童子看见后屋抬出去一口黑漆棺材……', true);
    }
  }

  function pushWorldRumor(S, originNode, text, truth) {
    const id = 'rum_' + (S.world.rumorSeq++);
    S.worldRumors.unshift({ id, day: S.day, originNode, text, truth: !!truth });
    if (S.worldRumors.length > 80) S.worldRumors.length = 80;
    const p = S.people[S.playerUid];
    if (p && !p.dead) {
      const distOk = p.location === originNode || (originNode === 'shenshou' && p.location === 'caimen');
      if (distOk && rng().chance(S, 0.6)) {
        if (!S.playerRumors.some(r => r.id === id)) S.playerRumors.unshift({ id, day: S.day, text, truthKnown: false, place: originNode, nodeId: originNode });
        if (S.playerRumors.length > 80) S.playerRumors.length = 80;
      }
    }
  }

  // 单步世界日历推进一日（正常流逝与跨世快进 100% 共用同一逻辑！）
  function stepOneDay(S, opts) {
    S.day += 1;
    S.weather = rng().chance(S, 0.3) ? 'rain' : (rng().chance(S, 0.35) ? 'cloud' : 'sunny');
    const p = S.people[S.playerUid];

    if (opts && opts.mode === 'cultivate' && p && !p.dead && (p.realm === '炼气' || p.realm === '筑基')) {
      const envQi = opts.envQi || (FRX.Data.Nodes[p.location] && FRX.Data.Nodes[p.location].qi) || 0.65;
      const every = opts.pillEveryDays || 12;
      let atePillToday = false;
      if (p.realm === '炼气' && (opts.autoPill !== false) && p.layer <= 10 && (opts._dayCounter || (opts._dayCounter = 0), opts._dayCounter++ % every === 0) && p.layer < 11) {
        const tpRes = Laws().takePill(S, p, opts.pillId || 'pill_huanglong');
        if (tpRes && tpRes.gain) { atePillToday = true; opts._pillGain = (opts._pillGain || 0) + tpRes.gain; opts._pillCount = (opts._pillCount || 0) + 1; }
      }
      if (p.realm === '筑基') {
        // 筑基液化真元温养：不冲炼气层数、不自动吃炼气丹；灵泉静修吃 opts.envQi，三转压缩心得微增益
        p.exp = (p.exp || 0) + Laws().dailyCultivateExp(S, p, envQi, false) * 1.5 * (p.sanZhuanInsight ? 1.08 : 1);
      } else {
        p.exp += Laws().dailyCultivateExp(S, p, envQi, atePillToday);
      }
    }

    const b = S.world.bottle;
    if (b.exists) Laws().condenseTick(S, b, 1);

    if (S.world.brassLiquid && S.world.brassLiquid.count > 0 && S.day >= S.world.brassLiquid.expiryDay) {
      S.world.brassLiquid.count = 0;
      if (S.world.brassLiquid.ownerUid === S.playerUid && opts && opts.notes) opts.notes.push('你放在黄铜瓶里的那滴绿液过了整整一日，打开时只剩一点清水——生机已散尽了。');
    }

    if (FRX.Engine.Homestead && FRX.Engine.Homestead.prePlotsDaily) FRX.Engine.Homestead.prePlotsDaily(S);
    tickPlotsDaily(S);
    Object.values(S.people).forEach(person => tickPersonDaily(S, person));
    if (S.day % 30 === 0 && Sref().archiveColdDead) Sref().archiveColdDead(S); // 每 30 日归档满 30 天的冷死者流水账，控制 JSON 体积
    if (FRX.Engine.Martial) FRX.Engine.Martial.dailyRecover(S);
    if (FRX.Engine.WorldTick) FRX.Engine.WorldTick.tickDaily(S, opts);
    if (FRX.Engine.Homestead && FRX.Engine.Homestead.postDayTick) FRX.Engine.Homestead.postDayTick(S, opts && opts.notes);
  }

  function advanceDays(S, n, opts) {
    opts = opts || {};
    n = Math.max(1, Math.floor(n));
    const notes = [];
    const runOpts = Object.assign({}, opts, { notes });
    const report = { requested: n, daysPassed: 0, stoppedBy: null, notes, wolfWarNow: false };
    for (let i = 0; i < n; i++) {
      const p = S.people[S.playerUid];
      if (!p || p.dead) { report.stoppedBy = '角色已死亡'; break; }
      stepOneDay(S, runOpts);
      report.daysPassed += 1;
      if (S.world.wolfWar.state === 'erupted' && S.world.wolfWar.startedDay === S.day) report.wolfWarNow = true;

      if (p.dead || checkCountdowns(S) === 'dead') {
        report.stoppedBy = '你陨落了：' + (p.deathCause || '生死危机');
        break;
      }
      // 墨大夫夺舍/虫丸命运每日钩子（玩家相关死线绝不因静修/闭关/赶路而漏触发）
      if (FRX.Stages && FRX.Stages.MoClash && FRX.Stages.MoClash.checkPlayerFateHook) {
        if (FRX.Stages.MoClash.checkPlayerFateHook(S)) {
          report.stoppedBy = '后屋墨大夫遣人来寻——眼前之事容不得再拖';
          break;
        }
      }
      if (opts.stopFn) {
        const reason = opts.stopFn(S);
        if (reason) { report.stoppedBy = reason; break; }
      }
    }
    S.journal.lifeEntries = S.journal.lifeEntries.slice(0, 200);
    report.pillGain = runOpts._pillGain || 0;
    report.pillCount = runOpts._pillCount || 0;
    if (FRX.Engine.Homestead && FRX.Engine.Homestead.flushRunSummary) FRX.Engine.Homestead.flushRunSummary(S, report);
    return report;
  }

  function createRebornPerson(S, opts) {
    opts = opts || {};
    const uid = Sref().uidGen(S, 'reborn');
    const originPool = ['wuli', 'qingniu', 'caimen'];
    const origin = opts.originNode || originPool[Math.floor(rng().rand(S) * originPool.length)];
    const rolls = [
      { key: 'none', label: '无灵根（凡胎）', w: 0.18 },
      { key: 'five', label: '五灵根（极难）', w: 0.26 },
      { key: 'four', label: '四灵根（伪灵根）', w: 0.36 },
      { key: 'triple', label: '三灵根', w: 0.16 },
      { key: 'double', label: '双灵根', w: 0.04 }
    ];
    const r = rng().rand(S); let acc = 0, rk = 'four';
    for (const it of rolls) { acc += it.w; if (r <= acc) { rk = it.key; break; } }
    const lbl = { none: '无灵根（凡胎）', five: '五灵根（极难）', four: '四灵根', triple: '三灵根', double: '双灵根' }[rk];
    const surnames = ['李', '王', '张', '刘', '陈', '杨', '赵', '周', '吴'];
    const given = ['小满', '阿禾', '念祖', '青禾', '望北', '明远', '守拙', '阿砚'];
    const nm = surnames[Math.floor(rng().rand(S) * surnames.length)] + given[Math.floor(rng().rand(S) * given.length)];
    const p = {
      uid, name: nm, role: '投胎新生的婴儿', isHanLi: false, isMo: false,
      rootKey: rk, rootLabel: lbl, rootKnowledge: 'untested', rootRumor: Sref().rootRumorFor(S, rk), faction: '平民百姓', location: origin,
      birthDay: S.day, lifespanYears: (rk === 'none' ? 70 : 118),
      realm: '凡人', layer: 0, subStage: '', exp: 0, maxMp: 0, mp: 0,
      hp: 98, maxHp: 98, shenClarity: 100, spiritSense: 10, soulPower: 13,
      silver: 12, spiritStone: 0, danZha: 0, tolerance: {}, alchSkill: 8, pharmacology: 15,
      inv: [ { id: 'seed_sanwu', count: 3 } ], lifeCount: 1, generation: S.lifeNum,
      personality: { riskAversion: 60, greed: 40, pride: 50, loyalty: 60 },
      desire: '在村里老人讲起的仙家故事里，找出一条自己的路', attachment: '今世爹娘给的粗布棉袄',
      secret: '出生那日哭的声音极轻，接生婆说这孩子像是睡着了一般安静',
      portrait: 'custom', robe: 'brown', knowsXianxia: true, protectMinor: true,
      rel: { affinity: 0, trust: 0, debt: 0, grudge: 0 }, chongwan: null, yindu: null,
      hasHiddenLayer: false, knownLayer: 0, dead: false, soulOwnerName: nm, imprintsLeft: [], notesRead: {}
    };
    S.people[uid] = p;
    return p;
  }

  // 随机投胎：世界时钟不回滚，新角色从今生出生起真实长大 16 年后交还操控
  function rebirthIntoNewLife(S, opts) {
    opts = opts || {};
    S.pendingRebirth = null;
    S.stage = null;
    S.lifeNum += 1;
    const cfg = createRebornPerson(S, opts);
    S.playerUid = cfg.uid;
    S.mode = 'custom'; // 投胎后一律为独立新角色视角
    const totalDays = 16 * 365;
    for (let i = 0; i < totalDays; i++) stepOneDay(S, {});
    cfg.protectMinor = false;
    cfg.role = '镜州出身的青年';
    S.journal.lifeEntries = [];
    S.playerRumors = [];
    Sref().addLifeLog(S, cfg.uid, '十六年弹指一瞬。你出生在' + FRX.Data.Nodes[cfg.location].name + '山下的一户寻常人家，如今已经十六岁。镇上老人摇着蒲扇说起十六年前的江湖旧事，像在讲另一个朝代的故事——只有屏幕外的你还记得，那些旧事里，曾有你的前身。');
    return cfg;
  }

  FRX.Engine.Clock = { advanceDays, stepOneDay, killPerson, rebirthIntoNewLife, pushWorldRumor, tickPersonDaily };
})(typeof globalThis !== 'undefined' ? globalThis : this);
