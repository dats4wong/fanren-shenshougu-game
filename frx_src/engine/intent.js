/* 中层第 2 层：通用月度意图引擎（v0.9.0）——状态机护栏、预算上限、失败冷却、重试上限、真实行程移动。
   铁律：引擎内部所有随机判断一律走独立确定性散列 detHash，绝不调用 FRX.Engine.rng 消耗主世界随机序列，
        从而保证 700 次纯旁观正史基线与 B 组 100 次理性韩立基线的随机序列零漂移。 */
(function (root) {
  'use strict';
  const FRX = root.FRX = root.FRX || {};
  FRX.Engine = FRX.Engine || {};
  const Sref = () => FRX.Engine.State;

  const INTENT_DEFAULTS = {
    budgetNetRatio: 0.50,          // 求购预算上限：当月可支配净资产的 50%
    hoardNetRatio: 0.30,           // 囤货类预算上限：30%
    expireMonths: 3,               // 默认 3 个月未推进自动放弃
    maxRetries: 2,                 // 同一意图失败最多重试 2 次即强制终止改道
    normalCooldownMonths: [3, 6],  // 普通求购失败冷却 3~6 个月
    painLastDoseSuppressDays: 35,  // 35 天内服过止痛散（含玩家赠送）不外出求药
    painAttackThreshold: 50,       // 骨痛达到此阈值触发强烈求药意图
    chouSuiLifespanBase: 62,       // 厉飞雨基础寿元上限
    chouSuiLifespanFloor: 42,      // 折寿下限保护：前 21 年正史窗口内绝不无故早夭
    chouSuiLifespanDropPerMonths: 6, // 每累计半年未止痛折寿 1 岁上限
    marketMonthLimitAge40: 4,      // 40~199 年灵药每店每月正价收购上限 4 株
    marketQuarterLimitAge200: 1,   // ≥200 年灵药每店每季度正价收购上限 1 株
    marketOverRatio40: 0.6,        // 超配额压价至原回收估价 60%
    marketOverRatio200: 0.5,       // ≥200 年超配额压价至 50%
    travelEnabled: true,
    painEnabled: true
  };

  // 8 人试验田池：全部建六件套账本；其中韩立/墨居仁/金光上人因墨劫夺舍与野狼帮主线因果保护只建账不跑自主交易移动
  const EXPERIMENT_POOL = ['npc_hanli', 'npc_mo', 'npc_lifeiyu', 'npc_mafu', 'npc_sun', 'npc_jinguang', 'npc_yanshi', 'npc_ouyang'];
  const DECISION_UIDS = ['npc_lifeiyu', 'npc_mafu', 'npc_sun', 'npc_yanshi', 'npc_ouyang'];

  function detHash(str) {
    let h = 2166136261 >>> 0;
    const s = String(str);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0) / 4294967296;
  }

  function monthIndex(S) { return Math.floor((S.day || 0) / 30); }

  function ensureShopTill(S) {
    S.world.shopTill = S.world.shopTill || { pharmacy_qingniu: { revenue: 0, spent: 0 }, general: { revenue: 0, spent: 0 } };
    return S.world.shopTill;
  }

  function startTravel(S, p, toNode, intent, note) {
    if (!INTENT_DEFAULTS.travelEnabled || p.travel || p.dead || p.location === toNode) return false;
    const fp = FRX.Data.findPath ? FRX.Data.findPath(p.location, toNode) : { walkDays: 4 };
    const days = Math.max(1, (fp && fp.walkDays) || 4);
    p.travel = { from: p.location, to: toNode, departDay: S.day, arriveDay: S.day + days, purpose: intent ? intent.intentId : 'errand', note: note || '' };
    p.locationTimeline.unshift({ day: S.day, place: p.location, note: '启程前往' + nodeName(toNode) + '（预计 ' + days + ' 日）：' + (note || '') });
    if (p.locationTimeline.length > 60) p.locationTimeline.length = 60;
    Sref().addLifeLedger(S, p, { tag: '远行', text: p.name + '动身离开原处，前往' + nodeName(toNode) + '（约需 ' + days + ' 天）：' + (note || '办事'), mirror: false });
    return true;
  }

  function nodeName(id) { return (FRX.Data.Nodes && FRX.Data.Nodes[id] && FRX.Data.Nodes[id].name) || id || '外处'; }

  function makeIntent(S, p, type, extra) {
    const seq = (S.world.intentSeq = (S.world.intentSeq || 1) + 1);
    return Object.assign({
      intentId: 'int_' + seq + '_' + monthIndex(S),
      type,
      state: 'proposed',
      targetId: null,
      targetNode: null,
      qty: 1,
      budgetCap: 0,
      minCost: 0,
      spent: 0,
      createdDay: S.day,
      createdMonth: monthIndex(S),
      expireMonths: INTENT_DEFAULTS.expireMonths,
      retries: 0,
      maxRetries: INTENT_DEFAULTS.maxRetries,
      cooldownUntilDay: 0,
      terminateOn: ['self_dead', 'target_dead', 'out_of_region', 'need_satisfied', 'budget_below_min', 'expired'],
      lastProgressDay: S.day,
      note: ''
    }, extra || {});
  }

  function pushIntent(p, it) {
    it.state = 'active';
    p.intents.push(it);
    if (p.intents.length > 4) p.intents = p.intents.slice(-4); // 只保留最近活跃意图，旧历史在 lifeLedger 中
    return it;
  }

  function endIntent(S, p, it, state, reason, cooldownMonths) {
    if (it.state === 'resolved' || it.state === 'failed' || it.state === 'aborted') return;
    it.state = state;
    it.endDay = S.day;
    it.endReason = reason || '';
    if (cooldownMonths != null && cooldownMonths > 0) {
      it.cooldownUntilDay = S.day + Math.round(cooldownMonths * 30);
      p.intentCooldowns[it.type] = it.cooldownUntilDay;
    }
    // 移出活跃数组，只留账本痕迹
    const idx = p.intents.indexOf(it);
    if (idx >= 0) p.intents.splice(idx, 1);
  }

  function applyFail(S, p, it, reason) {
    it.retries = (it.retries || 0) + 1;
    it.lastProgressDay = S.day;
    if (it.retries >= (it.maxRetries || 2)) {
      const [a, b] = INTENT_DEFAULTS.normalCooldownMonths;
      const cool = a + Math.floor(detHash(p.uid + ':cool:' + S.day + ':' + it.type + ':' + it.retries) * (b - a + 1));
      Sref().addLifeLedger(S, p, { tag: '求购作罢', text: p.name + '接连碰壁（' + reason + '），已尽力试过 ' + it.retries + ' 次，只得先按下心思，过几个月再作打算。', mirror: false });
      endIntent(S, p, it, 'failed', reason, cool);
      return 'failed';
    }
    // 第一次失败：降规格改道重试一次（如预算减半降目标或本地改买便宜替代品）
    it.budgetCap = Math.max(it.minCost || 0, +(it.budgetCap * 0.7).toFixed(2));
    it.qty = 1;
    Sref().addLifeLedger(S, p, { tag: '碰壁改道', text: p.name + '第一回没能办妥（' + reason + '），不甘心就此罢手，准备压低花销再试一回。', mirror: false });
    return 'retry';
  }

  // 商号月度收购台账与配额价格（供玩家 sellInvItem 调用）
  function marketLedger(S) {
    S.world.marketMonthly = S.world.marketMonthly || {};
    const mk = 'm' + monthIndex(S), qk = 'q' + Math.floor(S.day / 90);
    if (!S.world.marketMonthly[mk]) S.world.marketMonthly[mk] = { nodes: {} };
    if (!S.world.marketMonthly[qk]) S.world.marketMonthly[qk] = { nodes: {} };
    // 只保留近 6 个月与近 4 个季度键，防长期存档膨胀
    Object.keys(S.world.marketMonthly).forEach(k => {
      const num = Number(k.slice(1));
      if (k[0] === 'm' && num < monthIndex(S) - 5) delete S.world.marketMonthly[k];
      if (k[0] === 'q' && num < Math.floor(S.day / 90) - 3) delete S.world.marketMonthly[k];
    });
    const mNodes = S.world.marketMonthly[mk].nodes, qNodes = S.world.marketMonthly[qk].nodes;
    if (!mNodes) S.world.marketMonthly[mk].nodes = {};
    return { mk, qk, mStore: S.world.marketMonthly[mk], qStore: S.world.marketMonthly[qk] };
  }

  function quoteHighAgeSale(S, nodeId, ageYears, baseVal) {
    const ay = Number(ageYears || 0);
    if (ay < 40) return { unitPrice: baseVal, capped: false, tier: 'normal' };
    const { mStore, qStore } = marketLedger(S);
    mStore.nodes[nodeId] = mStore.nodes[nodeId] || { count40: 0 };
    qStore.nodes[nodeId] = qStore.nodes[nodeId] || { count200: 0 };
    const mn = mStore.nodes[nodeId], qn = qStore.nodes[nodeId];
    if (ay >= 200) {
      if (qn.count200 >= INTENT_DEFAULTS.marketQuarterLimitAge200) {
        return { unitPrice: +(baseVal * INTENT_DEFAULTS.marketOverRatio200).toFixed(1), capped: true, tier: 'over200', note: '掌柜苦笑道：“这种两百年往上的老药一县几年难见一回，小店库房刚收进一株压满了资金，再多只敢按半价冒险收着了。”' };
      }
      qn.count200 += 1; mn.count40 += 1;
      return { unitPrice: baseVal, capped: false, tier: 'q200' };
    }
    if (mn.count40 >= INTENT_DEFAULTS.marketMonthLimitAge40) {
      return { unitPrice: +(baseVal * INTENT_DEFAULTS.marketOverRatio40).toFixed(1), capped: true, tier: 'over40', note: '掌柜搓着手面露难色：“这月份店里陈药已囤得太多，手头活钱周转不开，这几株老药只能折价六成交你了。”' };
    }
    mn.count40 += 1;
    return { unitPrice: baseVal, capped: false, tier: 'm40' };
  }

  // 检查意图终止条件（对应 terminate_on）
  function checkTerminate(S, p, it) {
    if (p.dead) return { end: true, state: 'aborted', reason: 'self_dead' };
    if (it.targetId && S.people[it.targetId] && S.people[it.targetId].dead) return { end: true, state: 'aborted', reason: 'target_dead' };
    if (it.targetNode && !FRX.Data.Nodes[it.targetNode]) return { end: true, state: 'aborted', reason: 'out_of_region' };
    const mAge = monthIndex(S) - it.createdMonth;
    if (it.type === 'seek_painkiller') {
      const lastDose = S.flags.lifeiLastPainDay;
      if (lastDose != null && (S.day - lastDose) <= INTENT_DEFAULTS.painLastDoseSuppressDays) return { end: true, state: 'resolved', reason: 'need_satisfied' };
    }
    if (mAge >= (it.expireMonths || 3)) return { end: true, state: 'aborted', reason: 'expired' };
    return { end: false };
  }

  // 在原地（或刚到达目的地）尝试执行意图交易
  function tryExecuteIntent(S, p, it) {
    if (!it || it.state !== 'active' || p.dead || p.travel) return false;
    const Ss = Sref();
    if (it.type === 'seek_painkiller') {
      const lastDose = S.flags.lifeiLastPainDay;
      if (lastDose != null && (S.day - lastDose) <= INTENT_DEFAULTS.painLastDoseSuppressDays) {
        if (p.travel && p.travel.purpose === it.intentId) p.travel = null; // 未抵达即无需继续赶路（位置未变）
        else if (!p.travel && p.location === it.targetNode) p._painTripDone = true;
        endIntent(S, p, it, 'resolved', 'need_satisfied');
        return true;
      }
      if (p.location !== it.targetNode) {
        if (startTravel(S, p, it.targetNode, it, '去回春堂自购止痛草药压骨痛')) { it.lastProgressDay = S.day; return true; }
      }
      const price = 3.5;
      const budget = Math.min(it.budgetCap, +(Math.max(0, p.silver) * INTENT_DEFAULTS.budgetNetRatio).toFixed(2));
      if (budget < price || p.silver < price) {
        applyFail(S, p, it, '囊中羞涩凑不够抓药银钱（需 ' + price + ' 两）');
        return true;
      }
      // 成交：厉飞雨扣钱，孙药师在青牛镇回春堂且活着则银钱归孙药师（商号钱柜同步记流水）
      p.silver = +(p.silver - price).toFixed(2);
      it.spent = +(it.spent + price).toFixed(2);
      const sun = S.people.npc_sun;
      if (sun && !sun.dead) sun.silver = +(sun.silver + price).toFixed(2);
      const till = ensureShopTill(S); till.general.revenue = +(till.general.revenue + price).toFixed(2);
      S.flags.lifeiLastPainDay = S.day; // 与玩家配止痛药散共用同一药效时间戳！
      p.chouSui.pain = Math.max(5, (p.chouSui.pain || 40) - 45);
      p.chouSui.unrelievedMonths = Math.max(0, (p.chouSui.unrelievedMonths || 0) - 2);
      p.hp = Math.min(p.maxHp, p.hp + 10);
      Sref().addLifeLedger(S, p, { tag: '止痛得缓', text: '厉飞雨亲自赶到回春堂，花 ' + price + ' 两银子抓了一服压抽髓丸反噬的止痛草药煎服，骨头缝里的针扎痛感总算压了下去。' });
      p._painTripDone = true; // 打标返程回七玄门
      endIntent(S, p, it, 'resolved', 'bought_painkiller');
      return true;
    }

    if (it.type === 'buy_pill') {
      // 原地药铺买 1 粒养精丹（伤患用药，只用真实银钱）
      const unit = +(6.6 * ((S.world.regionState[(FRX.Data.Nodes[p.location] || {}).region] || {}).priceMult || 1)).toFixed(2);
      if (p.silver < unit) { applyFail(S, p, it, '银钱不足买丹'); return true; }
      p.silver = +(p.silver - unit).toFixed(2);
      it.spent = +(it.spent + unit).toFixed(2);
      Ss.addItem(p, 'pill_yangjing', 1);
      const till = ensureShopTill(S); till.general.revenue = +(till.general.revenue + unit).toFixed(2);
      // 若非战斗重伤纯为备丹，买下后收存；若已伤重则直接服
      if (p.hp < p.maxHp * 0.8 && Ss.countItem(p, 'pill_yangjing') > 0) { FRX.Engine.Laws.takePill(S, p, 'pill_yangjing'); }
      Sref().addLifeLedger(S, p, { tag: '购置丹药', text: p.name + '按囊中预算花了 ' + unit.toFixed(1) + ' 两银子购入一粒养精丹备伤。', mirror: false });
      endIntent(S, p, it, 'resolved', 'bought_pill');
      return true;
    }

    if (it.type === 'trade_herb') {
      // 孙药师在青牛镇本地补货：预算内拨一笔药款入药材库存账（p.stockHerbs 为实物药材包），钱进商号流水
      const price = 6.0;
      const budget = Math.min(it.budgetCap, +(p.silver * INTENT_DEFAULTS.hoardNetRatio).toFixed(2));
      if (budget < price || p.silver < price) { applyFail(S, p, it, '手头周转银钱不够进药材包'); return true; }
      p.silver = +(p.silver - price).toFixed(2);
      p.stockHerbs = +((p.stockHerbs || 0) + 12).toFixed(1); // 12 斤常用药材实物入库账
      it.spent = +(it.spent + price).toFixed(2);
      const till = ensureShopTill(S); till.pharmacy_qingniu.revenue = +(till.pharmacy_qingniu.revenue + price).toFixed(2);
      Sref().addLifeLedger(S, p, { tag: '药铺进料', text: '孙药师盘点药柜，从乡下药农手里收了 12 斤常用药材（花去 ' + price.toFixed(1) + ' 两，账面药材余 ' + p.stockHerbs + ' 斤）。', mirror: false });
      endIntent(S, p, it, 'resolved', 'restocked');
      return true;
    }

    if (it.type === 'faction_guard') {
      // 严氏守业 vs 欧阳扩张（均在嘉元城本地活动，不移动、不杀人、不改对玩家的好感）
      const rs = S.world.regionState.jiayuan = S.world.regionState.jiayuan || {};
      if (p.uid === 'npc_ouyang') {
        if (S.world.ouyangDefeated) { endIntent(S, p, it, 'aborted', 'need_satisfied'); return true; }
        const prev = rs.tension || 35;
        rs.tension = Math.min(100, +(prev + 5).toFixed(1));
        if (it.targetId === 'npc_yanshi') p.rel.grudge = Math.min(100, (p.rel.grudge || 0) + 2);
        // 扩府库日常开销（商路打点）
        const cost = 8;
        if (p.silver >= cost) p.silver = +(p.silver - cost).toFixed(2);
        it.spent = +(it.spent + cost).toFixed(2);
        Sref().addLifeLedger(S, p, { tag: '山庄扩张', text: '欧阳飞天拨出银钱打点越南北部武林与郡县关系，向墨府与惊蛟会施压（嘉元城暗流紧张度升至 ' + rs.tension + '）。', mirror: false });
      } else {
        // 严氏守业：欧阳已死则戒备转平稳
        if (S.world.ouyangDefeated || (S.people.npc_ouyang && S.people.npc_ouyang.dead)) {
          rs.tension = Math.max(0, +(((rs.tension || 30) - 8)).toFixed(1));
          Sref().addLifeLedger(S, p, { tag: '墨府暂安', text: '独霸山庄垮了之后，严氏遣散了两名重金外聘的江湖护卫，墨府上下的弦总算松了几分。', mirror: false });
          endIntent(S, p, it, 'resolved', 'threat_removed');
          return true;
        }
        const prev = rs.tension || 35;
        rs.tension = Math.max(0, Math.min(100, +(prev - 2).toFixed(1)));
        if (it.targetId === 'npc_ouyang') {
          p.rel.grudge = Math.min(100, (p.rel.grudge || 0) + 3);
          it.targetId = 'npc_ouyang';
        }
        const cost = 12;
        if (p.silver >= cost) {
          p.silver = +(p.silver - cost).toFixed(2); it.spent = +(it.spent + cost).toFixed(2);
          Sref().addLifeLedger(S, p, { tag: '墨府守业', text: '严氏拨出 ' + cost + ' 两银子加固墨府护院人手、清点陪嫁账册，防独霸山庄趁火打劫（家中存银 ' + p.silver.toFixed(0) + ' 两）。', mirror: false });
        } else {
          applyFail(S, p, it, '府库现银吃紧'); return true;
        }
      }
      it.lastProgressDay = S.day;
      it.progressCount = (it.progressCount || 0) + 1;
      // 持续戒备型意图：执行一次即完成本轮月度动作并进入下月再评估，保持状态机简洁闭环
      endIntent(S, p, it, 'resolved', 'monthly_guard_done');
      return true;
    }
    return false;
  }

  // 每日行程推进与无人收尸兜底（由 worldTick.tickDaily 调用）
  function tickDaily(S) {
    if (!S.people) return;
    // 0) 厉飞雨求药完毕后自行返程回彩霞山七玄门
    const lfHome = S.people.npc_lifeiyu;
    if (lfHome && !lfHome.dead && lfHome._painTripDone && !lfHome.travel && lfHome.location === 'qingniu') {
      lfHome._painTripDone = false;
      startTravel(S, lfHome, 'caimen', null, '抓好了止痛草药，启程回七玄门');
    }
    // 1) 行程在途每日结算
    Object.keys(S.people).forEach(uid => {
      const p = S.people[uid];
      if (!p || p.dead || !p.travel) return;
      if (S.day >= p.travel.arriveDay) {
        const tr = p.travel;
        p.location = tr.to;
        p.travel = null;
        p.locationTimeline.unshift({ day: S.day, place: tr.to, note: '抵达' + nodeName(tr.to) + '（走了 ' + Math.max(1, S.day - tr.departDay) + ' 天）' });
        if (p.locationTimeline.length > 60) p.locationTimeline.length = 60;
        Sref().addLifeLedger(S, p, { tag: '抵达', text: p.name + '抵达' + nodeName(tr.to) + '，稍事安顿后继续办自己的事。', mirror: false });
        const activeIt = (p.intents || []).find(it => it.intentId === tr.purpose && it.state === 'active');
        if (activeIt) tryExecuteIntent(S, p, activeIt);
      }
    });
    // 2) 非玩家死后满 15 天且不在玩家搜身舞台上的，做通用遗产归属结算（绝不碰小绿瓶与活人正在搜身的对象）
    if (S.day % 15 === 0) {
      Object.keys(S.people).forEach(uid => {
        const p = S.people[uid];
        if (!p || !p.dead || p._remainsSettled || p.uid === S.playerUid) return;
        if (p.deathDay != null && S.day - p.deathDay >= 15) Sref().settleCorpseRemains(S, p);
      });
    }
  }

  // 月度决策（只在世界 30 天月跨点跑一次）
  function tickMonthly(S) {
    if (!S.people) return;
    ensureShopTill(S);
    // 商号营收台账按月滚动防止无限键
    const till = S.world.shopTill;
    if (till.general && till.general.revenue > 5000) till.general.revenue = 5000;

    for (const uid of EXPERIMENT_POOL) {
      const p = S.people[uid];
      if (!p || p.dead) continue;
      Sref().ensurePersonFields(p);
      // 墨大夫夺舍态或韩立主线因果保护：只补认知账，不跑自主消费/移动
      if (p.soulOwnerName === '墨居仁' || !DECISION_UIDS.includes(uid)) continue;

      // 清理已触发终止条件的活跃意图
      (p.intents || []).slice().forEach(it => {
        const chk = checkTerminate(S, p, it);
        if (chk.end) endIntent(S, p, it, chk.state, chk.reason);
      });
      const hasActive = (p.intents || []).some(it => it.state === 'active');
      if (hasActive) continue;

      // 1) 厉飞雨：抽髓丸骨痛与折寿账本 + 求止痛药意图（玩家 35 天内送过止痛散则压制需求）
      if (uid === 'npc_lifeiyu' && INTENT_DEFAULTS.painEnabled) {
        const lastDose = S.flags.lifeiLastPainDay;
        const dosedRecently = lastDose != null && (S.day - lastDose) <= INTENT_DEFAULTS.painLastDoseSuppressDays;
        if (!dosedRecently) {
          p.chouSui.pain = Math.min(100, (p.chouSui.pain || 22) + 16);
          p.chouSui.unrelievedMonths = (p.chouSui.unrelievedMonths || 0) + 1;
          const baseLife = INTENT_DEFAULTS.chouSuiLifespanBase - Math.floor(p.chouSui.unrelievedMonths / INTENT_DEFAULTS.chouSuiLifespanDropPerMonths);
          p.lifespanYears = Math.max(INTENT_DEFAULTS.chouSuiLifespanFloor, baseLife);
          // 硬扛期间骨痛发作损气血，但守住下限 1 绝不单月痛死
          if (p.chouSui.pain >= 60) p.hp = Math.max(20, p.hp - 6);
        } else {
          p.chouSui.pain = Math.max(5, (p.chouSui.pain || 22) - 12);
        }
        const inCd = (p.intentCooldowns.seek_painkiller || 0) > S.day;
        if (!dosedRecently && p.chouSui.pain >= INTENT_DEFAULTS.painAttackThreshold && !inCd) {
          // 优先就近去青牛镇回春堂（彩霞山或青牛镇出发）
          const dest = (p.location === 'qingniu') ? 'qingniu' : 'qingniu';
          const netWorth = Math.max(0, p.silver || 0);
          const it = makeIntent(S, p, 'seek_painkiller', {
            targetNode: dest, qty: 1, budgetCap: +(netWorth * INTENT_DEFAULTS.budgetNetRatio).toFixed(2), minCost: 3.5,
            note: '骨痛难忍，自寻止痛草药（不动用珍藏老药，不借外债）'
          });
          pushIntent(p, it);
          tryExecuteIntent(S, p, it);
          continue;
        }
      }

      // 2) 孙药师：药铺药材库存月度补货意图
      if (uid === 'npc_sun' && S.day % 60 === 0) {
        if ((p.intentCooldowns.trade_herb || 0) <= S.day) {
          const it = makeIntent(S, p, 'trade_herb', { budgetCap: +(p.silver * INTENT_DEFAULTS.hoardNetRatio).toFixed(2), minCost: 6, note: '补充回春堂常用药材柜' });
          pushIntent(p, it);
          tryExecuteIntent(S, p, it);
          continue;
        }
      }

      // 3) 严氏与欧阳：嘉元城势力守业/扩张戒备（不致命、不移动）
      if ((uid === 'npc_yanshi' || uid === 'npc_ouyang') && S.day % 60 === 0) {
        if ((p.intentCooldowns.faction_guard || 0) <= S.day) {
          const isYan = uid === 'npc_yanshi';
          const targetId = isYan ? 'npc_ouyang' : 'npc_yanshi';
          const tgt = S.people[targetId];
          if (isYan || (tgt && !tgt.dead)) {
            const it = makeIntent(S, p, 'faction_guard', { targetId: isYan && tgt && tgt.dead ? null : targetId, budgetCap: +(p.silver * INTENT_DEFAULTS.budgetNetRatio).toFixed(2), minCost: isYan ? 12 : 8, note: isYan ? '守住墨府家业的戒备盘算' : '独霸山庄扩张施压的月度图谋' });
            pushIntent(p, it);
            tryExecuteIntent(S, p, it);
            continue;
          }
        }
      }

      // 4) 马副门主：门内军备/暗器小额采购（本地买，不移动）
      if (uid === 'npc_mafu' && S.day % 90 === 0) {
        if ((p.intentCooldowns.buy_pill || 0) <= S.day && (p.stockSupplies || 0) < 30) {
          const it = makeIntent(S, p, 'buy_pill', { budgetCap: +(p.silver * INTENT_DEFAULTS.budgetNetRatio).toFixed(2), minCost: 6, note: '为门下亲信添置跌打丹药' });
          pushIntent(p, it);
          // 马副门主采购丹药专走消耗自己银钱入库存账（不直接吃）
          const unit = 6.6;
          if (p.silver >= unit && it.budgetCap >= unit) {
            p.silver = +(p.silver - unit).toFixed(2); p.stockSupplies = (p.stockSupplies || 0) + 1;
            it.spent = unit;
            Sref().addLifeLedger(S, p, { tag: '门内补给', text: '马副门主从私账里拨了 ' + unit + ' 两银子给手下亲信添置疗伤丹药，笼络人心。', mirror: false });
            endIntent(S, p, it, 'resolved', 'bought_supplies');
          } else {
            applyFail(S, p, it, '私账周转不灵');
          }
        }
      }
    }
  }

  FRX.Engine.Intent = {
    INTENT_DEFAULTS, EXPERIMENT_POOL, DECISION_UIDS,
    tickDaily, tickMonthly, quoteHighAgeSale, makeIntent, pushIntent, endIntent, checkTerminate, tryExecuteIntent, startTravel
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
