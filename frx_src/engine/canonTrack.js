/* v0.9.2 去乱星海前 Personal-T2 正典剧情来源链（最小必要节点后台结算器）
 * 打通三条已拍板来源链（配套前置/后继守恒锚点）：
 *  1) E-022 入谷配额 1 粒让给叶姓老者（记账不入库）→ E-024 私域千年灵草换万宝楼金光砖符宝（限量守恒）
 *     → E-025 陆师兄伏诛缴获其配额筑基丹 2 粒（loot_lu 批次实物转移）＋青蛟旗＋剑符耗尽报废＋陈巧倩清灵散解毒未抹忆
 *     → 血禁归来师门赐丹 sect_grant＋原有第 4 粒待核批次 unknown_4th（仅在 E-025 正史分支入账，不盲补亏空）
 *     → 血禁主药私域储备自炼 self_refined（耗储备、不开玩家丹方）→ 25 岁起连服 8 粒按既有批次队列冲筑基。
 *  2) E-044 曲魂躯壳遭御灵宗结丹修士夺占，韩立凭阵法与符宝法器反杀（非凭绿煌剑），战后缴获唯一无主真法宝绿煌剑入包封存；
 *     曲魂躯壳收回炼为身外化身随身（张铁原主意识早已泯灭永不恢复）。曲魂不在韩立处则该链不触发，绿煌剑留在世间 L1 账绝不白送。
 *  3) E-046 归途救下易容改貌女修：行动主体恒为 nangong_wan（南宫婉本人），段内挂假名层「南宫屏／自称南宫婉堂妹」；
 *     绝不创建独立南宫屏 NPC；韩立认知与公开日志只记假名堂妹认知，真相封存后台 canonTruth（post_363_archive 才解锁）；
 *     《轮回真诀》吸真元补对方秘术亏损使韩立自筑基跌回炼气 3 层基准（3～4 层区间精确原句待核），领灵石补偿未随往，三转重元功萌生未开练。
 * 铁则：S1 起开放太南谷与黄枫谷外层节点（太南小会/岳麓殿/百药园/万宝楼/谷外山林抽屉）；S2 开放血色禁地五天历练（抽屉内区域推进、不迁移 hl.location）；不开放 Recipes 三主药丹方（岳麓殿专用开炉扣背包实物入自炼账）、不动后台自炼储备；
 *      韩立后台冲筑基按日推进 90 天但不调用 Clock.advanceDays（绝不额外推进世界时钟或触发玩家剧情钩子）；
 *      玩家本人操控韩立（非 autopilot）时不代玩家自动结算个人际遇与私产。
 */
(function (root) {
  'use strict';
  const FRX = root.FRX = root.FRX || {};
  FRX.Engine = FRX.Engine || {};

  function Sref() { return FRX.Engine.State; }
  function Laws() { return FRX.Engine.Laws; }
  function rng() { return FRX.Engine.rng; } // 引擎导出在小写 rng（engine/rng.js），旧读 Rng/RNG 恒 undefined 致 rndChance 退化为 p>=0.5 假随机
  function rndChance(S, p) {
    // 直接走真实随机引擎 chance(S,p)，消耗并持久化 S.rngState（读档防 SL）；引擎缺失时宁可抛错暴露也不静默退化为阈值开关
    return rng().chance(S, p);
  }

  const DAY = 365;
  const T_E022 = 8 * DAY;          // 第 142～151 章入谷窗口（韩立约 18 岁）
  const T_E024 = Math.round(10.9 * DAY); // 血禁前夕坊市购置装备窗口（21 岁前后）
  const T_E025 = 11 * DAY;         // 第 167～172 章陆师兄伏诛窗口
  const T_RETURN = Math.round(11.6 * DAY); // 血色禁地归来窗口
  const T_ZHUJI_MIN = 15 * DAY;    // 第 214～216 章 25 岁连服八粒窗口
  const T_ZHUJI_MAX = Math.round(17.4 * DAY); // 超过此窗口不再强行闭死关，按真实账本未筑基继续自走
  const T_E044 = Math.round(20.95 * DAY);     // 第 337～344 章曲魂异变（灵兽山倒戈背景下、六派北撤令前）
  const T_E046 = Math.round(21.35 * DAY);     // 第 360～361 章归途劫人（晚于六派北迁大势 21.3*365）

  function isPlayerHanLiManual(S, hl) {
    return !!(hl && S.playerUid === hl.uid && !S.flags.autopilotHanLi);
  }
  function hanLiHealthySoul(hl) {
    return !!(hl && !hl.dead && hl.soulOwnerName !== '墨居仁');
  }
  function subStageOf(layer) {
    if (layer >= 13) return '圆满';
    if (layer >= 8) return '后期';
    if (layer >= 4) return '中期';
    return '初期';
  }
  function hasFubaoUsable(p) {
    return (p.inv || []).some(x => {
      const d = FRX.Data.Items[x.id] || {};
      return d.cat === 'fubao' && (x.energyPool == null || x.energyPool > 0) && Sref().countItem(p, x.id) > 0;
    });
  }

  function ensureCanonWorld(S) {
    if (!S || typeof S !== 'object') return null;
    if (!S.world || typeof S.world !== 'object') S.world = {};
    let c = S.world.canonTrack;
    if (c && c.v === 1) return c;
    c = {
      v: 1,
      steps: {},
      herbPool: 0,               // 小瓶私域灵草储备（有瓶且非玩家手动操控韩立时才累积，换千年灵草用）
      zhujiHerbReserve: 0,       // 血禁三主药私域储备（自炼耗扣，不开玩家产线）
      lastRefineDay: 0,
      luShixiong: {
        name: '陆师兄', alive: true, rootKey: 'wind', layer: 11,
        spiritStone: 22,
        inv: [ { id: 'pill_zhuji', count: 2, batch: 'loot_lu' }, { id: 'item_qingjiaoqi', count: 1 }, { id: 'talisman_huodan', count: 12 } ],
        killedByUid: null, fate: null, settledDay: null
      },
      wanbaoLou: { jinguangzhuanStock: 1, tradedWithHanLi: false, receivedMillenniumHerbs: 0 },
      yulingPossessor: { name: '御灵宗夺舍结丹修士', alive: true },
      lvhuangjian: { state: 'held_by_yuling_possessor', holderUid: 'canon_actor:yuling_zhudan', ownerPersonUid: null, note: '御灵宗修士随身真法宝，仅 E-044 战后缴获唯一实物' },
      quhun: { state: 'with_hanli', zhangTieSoulGone: true, note: '曲魂铁奴躯壳，原主张铁意识早已泯灭永不恢复' },
      nangongWan: { canonUid: 'nangong_wan', name: '南宫婉', alive: true, falseIdentity: null },
      rumorsFired: {}
    };
    S.world.canonTrack = c;
    if (!S.world.canonTruth || typeof S.world.canonTruth !== 'object') S.world.canonTruth = {};
    // 若世界开局韩立并不持有曲魂，曲壳初始归属在首次 tick 同步
    return c;
  }

  function transferRecord(toPerson, rec) {
    if (!rec || (rec.count || 0) <= 0) return;
    const extra = {};
    if (rec.ageYears) extra.ageYears = rec.ageYears;
    if (rec.energyPool != null) extra.energyPool = rec.energyPool;
    if (rec.batch) extra.batch = rec.batch;
    if (rec.sealed != null) extra.sealed = rec.sealed;
    if (rec.sourceEvent) extra.sourceEvent = rec.sourceEvent;
    Sref().addItem(toPerson, rec.id, rec.count || 1, Object.keys(extra).length ? extra : undefined);
  }

  function moveLuInventoryTo(lu, killer) {
    const list = (lu.inv || []).slice();
    lu.inv = [];
    list.forEach(rec => transferRecord(killer, rec));
    const st = lu.spiritStone || 0;
    if (st > 0) { killer.spiritStone = (killer.spiritStone || 0) + st; lu.spiritStone = 0; }
    Sref().syncZhujiBagLedger(killer);
  }

  // E-025 战利品与人物命运结算（可复用于韩立后台、玩家亲手斩杀或他人截杀）：实物守恒，谁杀谁得，绝不重印
  function settleLuShixiong(S, killer, opts) {
    opts = opts || {};
    const c = ensureCanonWorld(S);
    const lu = c.luShixiong;
    if (!lu.alive) return { ok: false, msg: '陆师兄已死，库存已结算，无重复战利品。' };
    const hl = S.people.npc_hanli;
    const won = opts.won != null ? !!opts.won : true;
    if (!won) {
      return { ok: false, won: false, msg: '与陆师兄恶斗未能斩杀，陆师兄存活且配额筑基丹仍在其手中。' };
    }
    lu.alive = false;
    lu.killedByUid = killer ? killer.uid : 'unknown';
    lu.fate = '死于' + (killer ? killer.name : '乱战仇杀') + '之手';
    lu.settledDay = S.day;
    c.steps.e025 = true; c.steps.e025AwaitPlayer = false;
    const lootNames = lu.inv.map(r => (FRX.Data.Items[r.id] || {}).name || r.id);
    const zhujiGot = lu.inv.filter(r => r.id === 'pill_zhuji').reduce((s, r) => s + (r.count || 1), 0);
    if (killer) {
      moveLuInventoryTo(lu, killer);
      Sref().addLifeLedger(S, killer, {
        tag: '陆师兄伏诛',
        text: killer.name + '于黄枫谷外归途山林与陆师兄恶斗三阶段将其斩杀，缴获其本有的配额筑基丹 ' + zhujiGot + ' 粒、青蛟旗与符箓灵石等战利品。'
      });
    }
    if (killer && hl && killer.uid === hl.uid && !opts.fromPlayerOtherKiller) {
      // 原著韩立经历：剑符报废、陈巧倩合欢丹幻觉＋清灵散解毒（绝不使用无忧针或忘尘丹）
      let swordSealBurned = false;
      if (Sref().countItem(hl, 'fubao_sword_seal') > 0) {
        Sref().removeItem(hl, 'fubao_sword_seal', 1);
        swordSealBurned = true;
      }
      const swordTxt = swordSealBurned ? '自身飞剑剑符威能鏖战耗尽、符纸化灰报废（血禁主力底牌转为金光砖符宝）' : '自身护身底牌在鏖战中多有损毁';
      Sref().addLifeLedger(S, hl, {
        tag: '战损与处置',
        text: '此战' + swordTxt + '。陈巧倩被陆师兄下了合欢丹陷入幻觉，韩立以符令其昏睡后喂服清灵散解合欢丹毒，将其安置于百余里外隐蔽处（未用无忧针，亦未用忘尘丹；其记忆模糊仅因幻觉而非被抹忆）。'
      });
      Sref().learnSecret(hl, 'chenqiaoqian_hehuan_cleared_by_qinglingsan', hl.uid, S, 1.0);
      if (!c.rumorsFired.e025) {
        c.rumorsFired.e025 = true;
        if (FRX.Engine.Clock && FRX.Engine.Clock.pushWorldRumor) {
          FRX.Engine.Clock.pushWorldRumor(S, 'yueguo', '【仙门传闻】黄枫谷外归途山林前些时日出了桩恶斗命案，据说一名姓陆的风灵根弟子横死在外，随行同道受了惊散，各派管事对外只说是仇家劫杀。', true);
        }
      }
    }
    return { ok: true, won: true, killerUid: killer ? killer.uid : null, zhujiLooted: zhujiGot, items: lootNames };
  }

  // 韩立 NPC 后台冲筑基（不调用 Clock.advanceDays；90 天按世界自然日推进）
  function startNpcZhujiRetreat(S, hl) {
    if (isPlayerHanLiManual(S, hl)) return null;
    const have = Sref().countItem(hl, 'pill_zhuji');
    if (have < 8 || hl.realm !== '炼气' || hl.layer < 13) return null; // 炼气十三层圆满方连服八粒冲筑基
    const prob = Laws().zhujiChanceEstimate(hl, 8);
    Sref().consumeZhujiBatch(hl, 8);
    Sref().ensureZhujiLedger(hl);
    hl.zhujiLedger.attempts += 1;
    hl.canonRetreat = { startDay: S.day, endDay: S.day + 90, pillCount: 8, prob };
    Sref().addLifeLedger(S, hl, { tag: '闭关冲关', text: hl.name + '在地火静室服下筑基丹 8 粒闭死关，欲借药力一举冲开筑基天门（闭关期九十天，不扰外界时日）。' });
    return { startDay: S.day, endDay: S.day + 90, pillCount: 8, prob };
  }

  function tickNpcZhujiRetreat(S, hl) {
    const r = hl.canonRetreat;
    if (!r) return null;
    if (isPlayerHanLiManual(S, hl)) {
      if (!r.pausedForManual) { r.pausedForManual = true; r.pauseStartDay = S.day; }
      return { pausedForManual: true };
    }
    if (hl.dead) {
      hl.canonRetreat = null;
      Sref().addLifeLedger(S, hl, { tag: '冲关殒命', text: hl.name + '闭关冲筑基未满九十日，因外因或旧疾离世，所服筑基丹不返还。' });
      return { dead: true };
    }
    if (S.day < r.endDay) return null;
    hl.canonRetreat = null;
    const n = r.pillCount;
    if (rndChance(S, r.prob)) {
      hl.realm = '筑基'; hl.layer = 0; hl.subStage = '初期'; hl.exp = 0;
      hl.maxMp = Math.round((hl.maxMp || 200) * 3.2 + 120); hl.mp = hl.maxMp;
      hl.maxHp = Math.round((hl.maxHp || 150) * 1.6 + 80); hl.hp = hl.maxHp;
      hl.spiritSense = Math.round((hl.spiritSense || 40) * 1.8);
      hl.lifespanYears = Math.max(hl.lifespanYears || 0, 240);
      hl.knownLayer = 0; hl.hasHiddenLayer = false;
      hl.danZha = Math.min(100, (hl.danZha || 0) + 8 * n);
      Sref().ensureZhujiLedger(hl);
      Sref().addLifeLedger(S, hl, { tag: '筑基功成', text: hl.name + '闭关三月连服筑基丹 ' + n + ' 粒，一举轰开天门踏入筑基初期（寿元增至两百四十以上，真元化液）。' });
      return { ok: true, success: true };
    }
    hl.zhujiLedger.fails += 1;
    hl.danZha = Math.min(100, (hl.danZha || 0) + 10 * n);
    let layerLost = 0;
    if ((hl.danZha > 85 || n >= 6) && hl.layer > 10) {
      hl.layer -= 1; layerLost = 1; hl.exp = 0;
      hl.subStage = subStageOf(hl.layer);
      hl.knownLayer = Math.min(hl.knownLayer || hl.layer, hl.layer);
    } else {
      hl.exp = Math.round((hl.exp || 0) * 0.6);
    }
    hl.hp = Math.max(1, Math.round(hl.maxHp * 0.7));
    hl.canonZhujiCooldownUntil = S.day + 60;
    Sref().addLifeLedger(S, hl, { tag: '筑基受挫', text: hl.name + '闭死关服筑基丹 ' + n + ' 粒冲关未果，药力反震伤损元气（未爆体，需静养恢复后再择机冲关）。' });
    return { ok: true, success: false, layerLost };
  }

  // E-044：曲魂异变与绿煌剑缴获（曲魂在韩立处且韩立存活才触发；玩家手动韩立不自动代结）
  function resolveE044(S, opts) {
    opts = opts || {};
    const c = ensureCanonWorld(S);
    if (c.steps.e044) return { ok: false, already: true, msg: 'E-044 已结算' };
    const hl = S.people.npc_hanli;
    if (!hanLiHealthySoul(hl)) return { ok: false, msg: '韩立状态不满足自走条件' };
    if (isPlayerHanLiManual(S, hl)) { c.steps.e044AwaitPlayer = true; return { ok: false, awaitPlayer: true }; }
    c.steps.e044AwaitPlayer = false;
    if (!hl.hasQuHun) {
      // 曲壳不在韩立手中（例如玩家提前用引魂钟收走铁奴）：暗手链前提消失，绿煌剑不凭空给韩立
      c.steps.e044 = true; c.steps.e044Day = S.day; c.steps.e044Branch = 'quhun_away';
      c.quhun.state = 'away_from_hanli';
      Sref().addLifeLedger(S, hl, { tag: '曲魂旧案分叉', text: '韩立早年在越国留下的铁奴曲魂躯壳如今不在自己身边；曲魂异变一案未曾找上他，他亦未凭空多出那件幽绿古剑战利品。' });
      return { ok: true, branch: 'quhun_away', fabaoGranted: false };
    }
    // 曲壳在韩立处：先遭御灵宗结丹修士秘法夺占
    c.quhun.state = 'possessed_temp';
    const fubao = (hl.inv || []).find(it => {
      const d = FRX.Data.Items[it.id] || {};
      return d.cat === 'fubao' && (it.energyPool == null || it.energyPool > 0);
    });
    // 准备度账本：境界、神识、阵法准备（心智与谨慎折入底数）与可用符宝；不凭绿煌剑！
    const prep = 30 + (hl.realm === '筑基' ? 35 : Math.min(26, (hl.layer || 1) * 2)) + (fubao ? 25 : 0) + Math.min(15, Math.round((hl.spiritSense || 0) / 10)) + (opts.bonusPrep || 0);
    const pWin = Math.min(0.92, prep / 100);
    const won = opts.won != null ? !!opts.won : rndChance(S, pWin);
    if (fubao && fubao.energyPool != null) {
      fubao.energyPool = Math.max(0, fubao.energyPool - 35);
      if (fubao.energyPool <= 0) {
        hl.inv = hl.inv.filter(x => x !== fubao);
        Sref().addLifeLedger(S, hl, { tag: '符宝耗尽', text: '激战中「' + (FRX.Data.Items[fubao.id] || {}).name + '」封存威能耗尽，符纸化灰作废。' });
      }
    }
    if (won) {
      c.yulingPossessor.alive = false;
      c.steps.e044 = true; c.steps.e044Day = S.day; c.steps.e044Branch = 'recovered_and_won';
      const killer = opts.killer || hl;
      // 绿煌剑唯一 L1 实物从战后缴获链转移给实际胜者
      if (c.lvhuangjian.state !== 'owned') {
        transferRecord(killer, { id: 'fabao_lvhuangjian', count: 1, sealed: true, sourceEvent: 'E-044' });
        c.lvhuangjian = { state: 'owned', holderUid: 'person:' + killer.uid, ownerPersonUid: killer.uid, note: 'E-044 战后缴获无主真法宝绿煌剑；炼气/筑基期只可封存不可驱使' };
      }
      c.quhun.state = 'bianshen_suixin';
      if (killer.uid === hl.uid) hl.quhunBianshen = true; // 曲壳炼为身外化身随身；hasQuHun 护主机制保留
      Sref().addLifeLedger(S, killer, {
        tag: '曲魂异变反杀',
        text: killer.name + '遭逢曲魂躯壳被御灵宗结丹修士秘法夺占之劫，一度逼供受挫，终凭预布阵法、符宝法器与多重底牌反杀占据曲魂身躯的夺舍者（非凭绿煌剑——绿煌剑乃战后缴获的无主真法宝），战后缴获绿煌剑与《天下奇虫》线索等战利品。绿煌剑内嵌原主烙印，筑基期不可炼化亦不可驱使，只能封存待结丹。曲魂躯壳已夺回并炼为随身身外化身，其神魂意识依旧一片空白，未曾复醒。'
      });
      Sref().addItem(killer, 'book_qichong', 1);
      if (!c.rumorsFired.e044) {
        c.rumorsFired.e044 = true;
        if (FRX.Engine.Clock && FRX.Engine.Clock.pushWorldRumor) {
          FRX.Engine.Clock.pushWorldRumor(S, 'jiayuan', '【越国异闻】嘉元城旧地一带近日有人私下议论：魔道与灵兽山倒戈风声里，城外废弃庄园一夜之间焦土数亩，像是有仙师斗过法，天亮后却连具尸首都没找着。', true);
        }
      }
      return { ok: true, won: true, branch: 'recovered_and_won', fabaoGranted: true, pWin };
    }
    // 败而不死（阵法与遁术保底突围），曲壳与绿煌剑随敌方退走，L1 守恒不印钞
    c.steps.e044 = true; c.steps.e044Day = S.day; c.steps.e044Branch = 'escaped_without_win';
    hl.hp = Math.max(1, Math.round(hl.maxHp * 0.35));
    c.quhun.state = 'taken_by_enemy';
    hl.hasQuHun = false;
    c.lvhuangjian = { state: 'held_by_yuling_possessor', holderUid: 'canon_actor:yuling_zhudan', ownerPersonUid: null, note: '曲魂一战韩立未能反杀，绿煌剑随御灵宗修士退走，世间仍仅此一柄' };
    Sref().addLifeLedger(S, hl, { tag: '曲魂劫未胜', text: '曲魂躯壳被夺一案中韩立反遭圈套压制，虽借预布遁术与底牌重伤突围保住性命，却未能夺回曲魂躯壳，亦未能缴获对方那柄幽绿古剑（绿煌剑仍随敌方留存世间，未凭空入包）。' });
    return { ok: true, won: false, branch: 'escaped_without_win', fabaoGranted: false, pWin };
  }

  // E-046：南宫婉本人挂「南宫屏」假名层，韩立认知隔离与跌境（真相入后台 canonTruth，不进公开日志）
  function resolveE046(S) {
    const c = ensureCanonWorld(S);
    if (c.steps.e046) return { ok: false, already: true };
    const hl = S.people.npc_hanli;
    if (!hanLiHealthySoul(hl)) return { ok: false, msg: '韩立状态不满足自走条件' };
    if (isPlayerHanLiManual(S, hl)) { c.steps.e046AwaitPlayer = true; return { ok: false, awaitPlayer: true }; }
    c.steps.e046AwaitPlayer = false;

    c.nangongWan.falseIdentity = {
      active: true,
      aliasName: '南宫屏',
      claimedRelation: '南宫婉的堂妹',
      appearanceState: '易容改换容貌（韩立未认出）',
      isFalseAlias: true,
      attachedDay: S.day
    };
    // 韩立认知账本只记「对方是南宫婉堂妹南宫屏」——不建独立 NPC，也不写入真相
    Sref().learnSecret(hl, 'e046_met_cousin_nangongping', 'canon_actor:nangong_wan', S, 1.0);

    const wasZhuji = hl.realm === '筑基';
    if (wasZhuji) {
      hl.realm = '炼气'; hl.layer = 3; hl.subStage = '初期'; hl.exp = 0;
      hl.maxMp = Math.max(55, Math.round((hl.maxMp || 500) * 0.22)); hl.mp = hl.maxMp;
      hl.maxHp = Math.max(70, Math.round((hl.maxHp || 300) * 0.65)); hl.hp = hl.maxHp;
      hl.lifespanYears = Math.min(hl.lifespanYears || 119, 119);
      hl.knownLayer = 3; hl.hasHiddenLayer = false;
      // zhujiLedger（历史 got/used/attempts/fails）与背包剩余丹全部保留，不清历史账
    } else {
      // 分叉：若尚未筑基亦被吸真元，按真实层数跌 2 层（最低保 1 层），既不反向拔高到 3 层也不把高阶炼气压到 3 层
      hl.layer = Math.max(1, (hl.layer || 3) - 2);
      hl.subStage = subStageOf(hl.layer); hl.exp = 0;
      hl.mp = Math.min(hl.mp || 20, hl.maxMp || 60);
    }
    // 跌境后 45 日温养，不立即借丹暴涨冲层（衔接「尚未正式开练三转重元功便抢修古阵」）
    hl.canonDropGuardUntil = S.day + 45;
    hl.canonHeritage = { sanzhuanChongyuan: 'held_intent_not_started' };
    const compStone = 30; // 灵石补偿工程推定值（正典仅定「给灵石补偿」，未钉精确块数）
    hl.spiritStone = (hl.spiritStone || 0) + compStone;
    hl.canonWhereabouts = { stage: '越国归途·古阵抢修前', day: S.day };

    // 公开人生账本严格写韩立当场的假名认知，绝不点破真实身份
    Sref().addLifeLedger(S, hl, {
      tag: '归途遇险与跌境',
      text: hl.name + '在归途卷入一场围杀，出手救下一位易容改貌、自称「南宫屏」并自称是南宫婉堂妹的女修；救治接触间被其《素女轮回功》体系下秘术《轮回真诀》吸去真元（用于补足她施展秘术后的真元亏损），修为' + (wasZhuji ? '自筑基跌回炼气三层' : '受损跌回炼气 ' + hl.layer + ' 层（气海真元亏空，修为受损）') + '。对方给出随她去掩月宗或领灵石自便的选择，韩立领了 ' + compStone + ' 块灵石补偿并未随行；此后萌生以三转重元功恢复修为之意，但尚未正式开练便先筹备抢修古传送阵。'
    });
    // 后台真相档案：仅作数据封存，UI 与公开日志不读取，直至 post_363_archive 解锁
    S.world.canonTruth.e046_nangong_screen = {
      realActorUid: 'nangong_wan',
      aliasLayer: '南宫屏',
      unlockStage: 'post_363_archive',
      truthNote: '「南宫屏」是南宫婉本人易容改貌后的假名（假称堂妹），掩月宗并无此人；韩立在 1.0 内始终信其为堂妹本人。'
    };
    c.steps.e046 = true; c.steps.e046Day = S.day;
    c.quhun.note = '曲魂躯壳已炼为韩立随身身外化身（人格意识不恢复），此后随韩立同行';
    return { ok: true, wasZhuji, newRealm: hl.realm, newLayer: hl.layer };
  }

  function tickDaily(S) {
    const c = ensureCanonWorld(S);
    const hl = S.people.npc_hanli;
    if (hl && !hl.canonWhereabouts) hl.canonWhereabouts = { stage: '镜州游历与修炼（现状）', day: S.day };
    S1.daily(S); S1.cleanupTempQingwen(S); // S1 玩家侧宗门/P3 放风与陆师兄唯一实物同步：挂在韩立健康早退之前
    S2.daily(S);
    S3.daily(S); // S3 灵眼之泉洞府与五年之约玩家侧日结同步（纯状态转换，绝不自行推进世界时钟）
    S4.daily(S); // S4 燕翎堡与血祭之变账本自走（纯状态转换，绝不自行推进世界时钟）

    // 0) 韩立后台筑基闭关优先按日推进（绝不额外推进世界时钟）；中途切手动则冻结剩余天数，切回 autopilot 顺延结算日
    if (hl && hl.canonRetreat && !isPlayerHanLiManual(S, hl) && hl.canonRetreat.pausedForManual) {
      const r = hl.canonRetreat;
      r.endDay += Math.max(0, S.day - (r.pauseStartDay || S.day));
      r.pausedForManual = false; r.pauseStartDay = null;
    }
    if (hl) tickNpcZhujiRetreat(S, hl);

    // 曲壳单实体实物守恒：全场铁奴曲壳仅一具（玩家用引魂钟收走则归玩家；无人收走时墨大夫死后韩立收殓）
    const me = S.people[S.playerUid];
    if (me && hl && me.uid !== hl.uid && me.hasQuHun && hl.hasQuHun) hl.hasQuHun = false; // 实物在外部玩家处时禁止双具（玩家本人即韩立 me===hl 时绝不清其自身曲壳）
    const mo = S.people.npc_mo;
    if (me && me.hasQuHun) {
      c.quhun.holderUid = me.uid;
      if (!c.steps.e044) c.quhun.state = 'held_by_player';
    } else if (hl && hl.hasQuHun) {
      c.quhun.holderUid = hl.uid;
      if (c.quhun.state === 'held_by_player') c.quhun.state = 'with_hanli';
    } else if (hl && !hl.dead && hl.soulOwnerName !== '墨居仁' && mo && mo.dead && !c.steps.e044 && c.quhun.state !== 'away_from_hanli') {
      if (!c.quhun.moDeadObservedDay) c.quhun.moDeadObservedDay = S.day;
      if (S.day - c.quhun.moDeadObservedDay >= 30) {
        if (mo.hasQuHunCorpse) mo.hasQuHunCorpse = false; // 收走后清除尸体重复拾取标记
        hl.hasQuHun = true;
        c.quhun.holderUid = hl.uid; c.quhun.state = 'with_hanli';
        Sref().addLifeLog(S, hl.uid, '（后台）墨居仁身后事料理停当后，韩立以引魂钟收起了无人看管的铁奴曲壳，随身带在身边。');
      }
    }

    // 小瓶私域药龄储备：仅当瓶子在韩立手里且非玩家手动韩立时累积（玩家抢走瓶子即停涨）
    if (hanLiHealthySoul(hl) && !isPlayerHanLiManual(S, hl) && Laws().hasBottle(S, hl) && S.day % 10 === 0) {
      c.herbPool += 50;
    }

    if (!hanLiHealthySoul(hl)) return; // 韩立死亡或被夺魂：不再推进其个人 T2 链，L1 物品仍在各自库存守恒

    // E-022：入谷配额 1 粒让给叶姓老者（只记让渡账，不进背包存量）
    if (!c.steps.e022 && S.day >= T_E022) {
      if (isPlayerHanLiManual(S, hl)) {
        c.steps.e022AwaitPlayer = true; // 手动期间只挂起待办，绝不提前把未执行事件标成已完成
      } else {
        c.steps.e022 = true; c.steps.e022Day = S.day; c.steps.e022AwaitPlayer = false;
        hl.canonQuotas = { givenToYeLaozhe: 1, inBagFromQuota: 0 };
        hl.canonWhereabouts = { stage: '黄枫谷百药园', day: S.day };
        Sref().addLifeLedger(S, hl, {
          tag: '入谷让配额',
          text: hl.name + '凭升仙令入黄枫谷，测灵时如实勘得炼气 ' + hl.layer + ' 层根底；升仙令附带的一粒筑基丹配额让给叶姓老者，换得看管百药园的差事（该配额丹未入手、不计手中筑基丹存量）。'
        });
      }
    }

    // E-024：万宝楼以私域千年灵草（两株折算 2000 储备）换田掌柜镇楼金光砖符宝（限量 1 件，交换守恒）
    if (!c.steps.e024 && S.day >= T_E024) {
      if (!isPlayerHanLiManual(S, hl)) {
        c.steps.e024 = true; c.steps.e024Day = S.day;
        if (c.wanbaoLou.jinguangzhuanStock > 0 && c.herbPool >= 2000 && Sref().countItem(hl, 'fubao_jingguangzhuan') === 0) {
          c.herbPool -= 2000;
          c.wanbaoLou.jinguangzhuanStock -= 1;
          c.wanbaoLou.tradedWithHanLi = true;
          c.wanbaoLou.receivedMillenniumHerbs += 2;
          Sref().addItem(hl, 'fubao_jingguangzhuan', 1, { energyPool: 100 });
          Sref().addLifeLedger(S, hl, { tag: '坊市换符宝', text: hl.name + '赴坊市万宝楼购置试炼前保命装备，以自己暗中培育的两株千年灵草作价，向田掌柜换得镇楼符宝「金光砖」（带 100 威能池；炼气期仅能发挥部分威能，威能耗尽即作废）。' });
        } else {
          Sref().addLifeLedger(S, hl, { tag: '坊市换符未成', text: '万宝楼镇楼符宝金光砖向来只以千年灵药易物，韩立或因囊中灵草储备不足、或因符宝已有归属，终究未能换得金光砖符宝。' });
        }
      }
    }

    // E-025：陆师兄伏诛窗口（个人 T2 可改：韩立按准备度结算，玩家手动韩立挂起；玩家身临黄枫谷窗口期亦挂起等玩家抉择）
    if (!c.steps.e025 && S.day >= T_E025 && !S1.visitorHoldsE025(S)) {
      if (isPlayerHanLiManual(S, hl)) {
        c.steps.e025AwaitPlayer = true;
      } else if (c.luShixiong.alive) {
        const swordSeal = Sref().countItem(hl, 'fubao_sword_seal') > 0;
        const brick = Sref().countItem(hl, 'fubao_jingguangzhuan') > 0;
        const prep = 30 + (hl.layer || 1) * 4 + (swordSeal ? 30 : 0) + (brick ? 15 : 0);
        const pWin = Math.min(0.95, prep / 100);
        const won = rndChance(S, pWin);
        c.steps.e025 = true; c.steps.e025Day = S.day; c.steps.e025AwaitPlayer = false;
        const res = settleLuShixiong(S, hl, { won });
        c.steps.e025Won = !!res.won;
        if (!res.won) {
          // 韩立重伤未胜：陆师兄仍活、2 粒 loot_lu 仍留在陆师兄库存里，不补发
          hl.hp = Math.max(1, Math.round(hl.maxHp * 0.4));
          Sref().addLifeLedger(S, hl, { tag: '恶斗未胜', text: '韩立在黄枫谷外归途遭遇陆师兄恶斗，鏖战后未能将其斩杀、重伤遁走；陆师兄本有的两粒配额筑基丹仍留在陆师兄处，韩立未能分得战利丹。' });
        }
      }
    }
    // 若玩家提前杀死陆师兄但 steps 未标（例如外部直接结算）：同步状态
    if (!c.luShixiong.alive && !c.steps.e025 && S.day >= T_E025) {
      c.steps.e025 = true; c.steps.e025Day = S.day; c.steps.e025Won = false; c.steps.e025AwaitPlayer = false;
    }

    // 血色禁地归来（周期壳照开）：师门赐丹 1 粒 + 仅正史 E-025 得丹分支记原有第 4 粒待核 1 粒 + 三主药私域储备
    if (!c.steps.returnTrial && S.day >= T_RETURN && !S1.visitorHoldsE025(S) && !S2.holdsReturn(S)) {
      if (!isPlayerHanLiManual(S, hl)) {
        c.steps.returnTrial = true; c.steps.returnTrialDay = S.day;
        hl.canonBloodTrialDone = true;
        hl.canonWhereabouts = { stage: '黄枫谷试炼归来', day: S.day };
        c.zhujiHerbReserve = 120; // 禁地采得玉髓芝/紫猴花/天灵果三主药私域储备（供后续折算自炼，不建玩家丹方）
        Sref().grantZhujiPill(S, hl, 1, 'sect_grant'); // 师门赐丹批次 ≥1 粒（按 1 粒保守入账）
        if (c.steps.e025Won && hl.zhujiLedger && hl.zhujiLedger.loot_lu.got >= 2) {
          // 正典「原有四粒」中除陆师兄 2＋师门赐丹 1 外第 4 粒具体来源【待核】，只在正史分支占位入账不盲写死
          Sref().grantZhujiPill(S, hl, 1, 'unknown_4th');
        }
        Sref().syncZhujiBagLedger(hl);
        Sref().addLifeLedger(S, hl, {
          tag: '血禁归来赐丹',
          text: hl.name + '自血色禁地五日期限归来（此行为禁地限定炼气弟子，韩立此番以炼气 ' + hl.layer + ' 层之身出禁，采获三主药灵材入账），拜入李化元门下获师门赐丹筑基丹 1 粒' + (c.steps.e025Won ? '，连同早前缴获的配额丹与一粒来历未明的原丹，原有基数齐备' : '') + '；此后筹划借地肺之火自行开炉炼丹攒聚冲关丹药。'
        });
      }
    }

    // 分批自炼：每 90 天开一炉耗 20 点三主药储备折算（约一年半炼完，不在半年内清仓），成炉得 self_refined 4 粒（耗储备、不开玩家产线）
    if (!isPlayerHanLiManual(S, hl) && !hl.canonRetreat && S.day >= c.lastRefineDay + 90 && c.zhujiHerbReserve >= 20) {
      c.lastRefineDay = S.day;
      c.zhujiHerbReserve -= 20;
      const made = rndChance(S, 0.85) ? 4 : 0;
      if (made > 0) Sref().grantZhujiPill(S, hl, made, 'self_refined');
      Sref().addLifeLedger(S, hl, { tag: made ? '自炼筑基丹' : '炼丹废炉', text: made ? ('韩立借地肺之火以血禁带回的三主药开炉自炼，得筑基丹 4 粒（耗用血禁带回的灵草储备，至今累计自炼得丹 ' + (hl.zhujiLedger.self_refined.got) + ' 粒）。') : '韩立开炉炼制筑基丹一炉火候失控废炉，一份主药材就此损耗，未出成丹（炼丹火候须慢慢摸索）。' });
    }

    // 韩立 25 岁起连服八粒冲筑基：真实概率掷骰、按批次扣丹、不推进世界时钟；失败静养 60 天再冲
    if (!isPlayerHanLiManual(S, hl) && !hl.canonRetreat && S.day >= T_ZHUJI_MIN && S.day < T_ZHUJI_MAX && hl.realm === '炼气' && hl.layer >= 13) {
      const attemptsLeft = (hl.zhujiLedger ? hl.zhujiLedger.attempts : 0) < 3;
      const cooled = !hl.canonZhujiCooldownUntil || S.day >= hl.canonZhujiCooldownUntil;
      if (attemptsLeft && cooled && Sref().countItem(hl, 'pill_zhuji') >= 8) startNpcZhujiRetreat(S, hl);
    }

    // E-044 曲魂异变与绿煌剑（在六派北撤大势前段触发）
    if (!c.steps.e044 && S.day >= T_E044) {
      resolveE044(S);
    }

    // E-046 归途遇「南宫屏」（在六派北撤之后、E-044 结算之后）
    if (!c.steps.e046 && S.day >= T_E046 && (c.steps.e044 || c.steps.e044AwaitPlayer || S.day >= T_E044)) {
      resolveE046(S);
    }
  }

  // CANON_EVENTS_GENERATED_BEGIN（由 frx_src/tools/gen_canon_events.cjs 从正典底表 JSON 自动生成，勿手改；build.mjs 前置 --check 防漂移）
  const CANON_EVENTS = [
    {"id":"E-001","startCh":1,"endCh":5,"ageLabel":"10岁【P1】","region":"越国·山边小村／青牛镇／七玄门","worldLock":"normal","regionalLock":"T1","personalLock":"T2"},
    {"id":"E-002","startCh":6,"endCh":10,"ageLabel":"10～11岁【P1】","region":"七玄门神手谷","worldLock":"normal","regionalLock":"bg","personalLock":"T2"},
    {"id":"E-003","startCh":11,"endCh":14,"ageLabel":"约11～13岁【P2】","region":"七玄门后山／神手谷","worldLock":"normal","regionalLock":"bg","personalLock":"T2"},
    {"id":"E-004","startCh":15,"endCh":20,"ageLabel":"14岁【P1】","region":"七玄门神手谷／门派地盘","worldLock":"normal","regionalLock":"bg","personalLock":"T2"},
    {"id":"E-005","startCh":21,"endCh":27,"ageLabel":"14～15岁【P2】","region":"七玄门神手谷","worldLock":"normal","regionalLock":"bg","personalLock":"T2"},
    {"id":"E-006","startCh":28,"endCh":33,"ageLabel":"15～16岁【P2】","region":"神手谷／七玄门","worldLock":"normal","regionalLock":"bg","personalLock":"T2"},
    {"id":"E-007","startCh":34,"endCh":41,"ageLabel":"15～16岁【P2】","region":"神手谷／藏书与夜行线","worldLock":"normal","regionalLock":"bg","personalLock":"T2"},
    {"id":"E-008","startCh":42,"endCh":45,"ageLabel":"16岁前后【P1】","region":"神手谷外围山林","worldLock":"normal","regionalLock":"bg","personalLock":"T2"},
    {"id":"E-009","startCh":46,"endCh":51,"ageLabel":"16岁【P1】","region":"神手谷决战之地","worldLock":"normal","regionalLock":"bg","personalLock":"T2"},
    {"id":"E-010","startCh":52,"endCh":57,"ageLabel":"16岁【P1】","region":"神手谷石屋／神识空间","worldLock":"normal","regionalLock":"bg","personalLock":"T2"},
    {"id":"E-011","startCh":58,"endCh":64,"ageLabel":"16岁【P1】","region":"神手谷","worldLock":"normal","regionalLock":"bg","personalLock":"T2"},
    {"id":"E-012","startCh":65,"endCh":73,"ageLabel":"16～18岁【P2】","region":"七玄门神手谷／门派外堂","worldLock":"normal","regionalLock":"bg","personalLock":"T2"},
    {"id":"E-013","startCh":74,"endCh":80,"ageLabel":"18岁前后【P1】","region":"七玄门山道／野狼帮战线","worldLock":"normal","regionalLock":"T1","personalLock":"T2"},
    {"id":"E-014","startCh":81,"endCh":86,"ageLabel":"18岁【P1】","region":"七玄门总坛／落日峰一带","worldLock":"normal","regionalLock":"T1","personalLock":"T2"},
    {"id":"E-015","startCh":87,"endCh":94,"ageLabel":"18岁【P1】","region":"七玄门落日峰决战阵","worldLock":"normal","regionalLock":"T1","personalLock":"T2"},
    {"id":"E-016","startCh":95,"endCh":99,"ageLabel":"18岁【P1】","region":"七玄门／韩立家乡小村","worldLock":"normal","regionalLock":"bg","personalLock":"T2"},
    {"id":"E-017","startCh":100,"endCh":105,"ageLabel":"18岁【P1】","region":"越国·嘉元城","worldLock":"normal","regionalLock":"T1","personalLock":"T2"},
    {"id":"E-018","startCh":106,"endCh":114,"ageLabel":"18岁【P1】","region":"嘉元城墨府","worldLock":"normal","regionalLock":"bg","personalLock":"T2"},
    {"id":"E-019","startCh":115,"endCh":125,"ageLabel":"18岁【P1】","region":"嘉元城墨府／潇湘院／独霸山庄线","worldLock":"normal","regionalLock":"bg","personalLock":"T2"},
    {"id":"E-020","startCh":126,"endCh":133,"ageLabel":"18岁【P1】","region":"越国·太南山／太南谷／太南小会","worldLock":"normal","regionalLock":"T1","personalLock":"T2"},
    {"id":"E-021","startCh":134,"endCh":141,"ageLabel":"18岁【P1】","region":"太南小会／升仙大会外围","worldLock":"normal","regionalLock":"T1","personalLock":"T2"},
    {"id":"E-022","startCh":142,"endCh":151,"ageLabel":"18～19岁【P2】","region":"赴黄枫谷途中／黄枫谷","worldLock":"normal","regionalLock":"T1","personalLock":"T2"},
    {"id":"E-023","startCh":152,"endCh":160,"ageLabel":"约19～21岁【P2】","region":"黄枫谷岳麓殿／地肺之火／药园","worldLock":"normal","regionalLock":"T1","personalLock":"T2"},
    {"id":"E-024","startCh":161,"endCh":166,"ageLabel":"21岁【P1】","region":"黄枫谷坊市／万宝楼","worldLock":"normal","regionalLock":"bg","personalLock":"T2"},
    {"id":"E-025","startCh":167,"endCh":172,"ageLabel":"21岁【P1】","region":"黄枫谷外归途山林","worldLock":"normal","regionalLock":"bg","personalLock":"T2"},
    {"id":"E-026","startCh":173,"endCh":179,"ageLabel":"21岁【P1】","region":"黄枫谷集合点／清虚门等七派营地／血色禁地入口","worldLock":"T0","regionalLock":"bg","personalLock":"T2"},
    {"id":"E-027","startCh":180,"endCh":186,"ageLabel":"21岁【P1】","region":"血色禁地·乌龙潭等区域","worldLock":"normal","regionalLock":"bg","personalLock":"T2"},
    {"id":"E-028","startCh":187,"endCh":193,"ageLabel":"21岁【P1】","region":"血色禁地·密林与水域","worldLock":"normal","regionalLock":"bg","personalLock":"T2"},
    {"id":"E-029","startCh":194,"endCh":203,"ageLabel":"21岁【P1】","region":"血色禁地深处／中心区外围","worldLock":"normal","regionalLock":"bg","personalLock":"T2"},
    {"id":"E-030","startCh":204,"endCh":212,"ageLabel":"21岁【P1】","region":"血色禁地·石殿地道与深处","worldLock":"normal","regionalLock":"bg","personalLock":"T2"},
    {"id":"E-031","startCh":213,"endCh":218,"ageLabel":"24～25岁【P1】","region":"黄枫谷地火之屋","worldLock":"normal","regionalLock":"bg","personalLock":"T2"},
    {"id":"E-032","startCh":219,"endCh":226,"ageLabel":"25岁前后【P2】","region":"黄枫谷／灵眼之泉洞府／天星宗坊市秘店","worldLock":"normal","regionalLock":"bg","personalLock":"T2"},
    {"id":"E-033","startCh":227,"endCh":232,"ageLabel":"25～26岁【P2】","region":"韩立洞府外围／元武国边界线","worldLock":"normal","regionalLock":"bg","personalLock":"T2"},
    {"id":"E-034","startCh":233,"endCh":244,"ageLabel":"25～28岁【P2】","region":"黄枫谷／雷万鹤洞府线","worldLock":"normal","regionalLock":"bg","personalLock":"T2"},
    {"id":"E-035","startCh":245,"endCh":252,"ageLabel":"28～29岁【P1】","region":"越国与燕家堡（燕翎堡）路途／夺宝大会","worldLock":"normal","regionalLock":"T1","personalLock":"T2"},
    {"id":"E-036","startCh":253,"endCh":262,"ageLabel":"29岁【P1】","region":"燕家堡／燕家秘境血祭之地","worldLock":"T0","regionalLock":"bg","personalLock":"T2"},
    {"id":"E-037","startCh":263,"endCh":271,"ageLabel":"29岁【P1】","region":"越国灵矿（燕翎堡归途矿脉）／地下古传送阵","worldLock":"normal","regionalLock":"T1","personalLock":"T2"},
    {"id":"E-038","startCh":272,"endCh":278,"ageLabel":"约29～30岁【P2】","region":"越国／元武国齐云霄辛如音居所","worldLock":"normal","regionalLock":"bg","personalLock":"T2"},
    {"id":"E-039","startCh":279,"endCh":285,"ageLabel":"约30～31岁【P1】","region":"越京·大富秦宅","worldLock":"normal","regionalLock":"bg","personalLock":"T2"},
    {"id":"E-040","startCh":286,"endCh":296,"ageLabel":"31岁前后【P1】","region":"越京王府／萧家","worldLock":"normal","regionalLock":"bg","personalLock":"T2"},
    {"id":"E-041","startCh":297,"endCh":313,"ageLabel":"31岁【P1】","region":"越京／黑煞教据点","worldLock":"normal","regionalLock":"T1","personalLock":"T2"},
    {"id":"E-042","startCh":314,"endCh":330,"ageLabel":"31岁【P1】","region":"越京皇宫／黑煞教总坛","worldLock":"normal","regionalLock":"T1","personalLock":"T2"},
    {"id":"E-043","startCh":331,"endCh":336,"ageLabel":"31岁【P1】","region":"嘉元城旧地","worldLock":"normal","regionalLock":"bg","personalLock":"T2"},
    {"id":"E-044","startCh":337,"endCh":344,"ageLabel":"31岁【P1】","region":"嘉元城／曲魂异变现场","worldLock":"normal","regionalLock":"bg","personalLock":"T2"},
    {"id":"E-045","startCh":345,"endCh":352,"ageLabel":"31岁【P1】","region":"越国七派撤离线／元武国齐云霄辛如音居处","worldLock":"T0","regionalLock":"bg","personalLock":"T2"},
    {"id":"E-046","startCh":353,"endCh":363,"ageLabel":"31岁【P1】","region":"元武国星尘阁／白池山／无边海方向／越国古传送阵→乱星海","worldLock":"T0","regionalLock":"T1","personalLock":"T2"}
  ];
  // CANON_EVENTS_GENERATED_END


  // ==================== S1 第二幕：太南小会 → 黄枫谷（E-020～E-025）玩家侧领域核心 ====================
  // 正典铁则：灵根名目须测灵方明、升仙令不凭空发第二枚、筑基丹配额未兑现前只是名分（不预印实物丹）、
  // 金光砖符宝全场唯一、陆师兄 2 粒 loot_lu 与青蛟旗谁杀谁得且绝不双发、剑符属韩立所有不白给玩家、
  // 陈巧倩清灵散解外毒且绝不写「抹忆洗白」、不提前剧透菡云芝/青纹/韩立未来走向。
  const TAINAN_PRICE = {
    talisman_huodan: 1.5, talisman_yufeng: 1.5, talisman_dingshen: 2, talisman_jingang: 2, herb_qingling: 1.5, herb_qingling: 1.5, herb_qingling: 1.5,
    item_feijian: 12, item_jinzhibi: 5, book_qingxi: 4
  };
  const WANBAO_PRICE = {
    talisman_huodan: 2, talisman_yufeng: 1.8, talisman_dingshen: 2.5, seed_qingling: 2, item_feijian: 14
  };
  const TAINAN_BUNDLES = {
    bundle_hl3: { itemId: 'pill_huanglong', count: 3, priceLS: 1, label: '黄龙丹小瓷瓶（3 粒装）' },
    bundle_js2: { itemId: 'pill_jinsui', count: 2, priceLS: 1, label: '金髓丸小瓷瓶（2 粒装）' }
  };

  function S1_def() {
    return {
      liebuStock: 1, liebuVerified: false, liebuWrapped: false,
      jinzhibiStock: 4, qingxiStock: 3, feijianStockTN: 3, seedStockWB: 40,
      talisStockTN: { talisman_huodan: 30, talisman_yufeng: 16, talisman_dingshen: 10, talisman_jingang: 10 },
      wanxiaoBond: 0, rootLoreLearned: false, kusangLearned: false,
      qingwenState: 'stranger', qingwenRuns: 0, qingwenWarned: false,
      qingyanEtiquette: false, stealSceneSeen: false, hanYunzhiMet: false,
      fairSeen: false, fairQualified: false, lastFairTrialDay: -99,
      quotaChoice: null, quotaKeepClaimed: false, quotaReadyNotified: false,
      yeTailOwed: 0, yeTailSettled: false, yeHostile: false, maYuanzhuFavor: 0, maGiftGiven: false,
      lastStipendDay: -99, lastSectWorkDay: -99, lastYueluReadDay: -99, lastMaTributeDay: -99,
      qingxiRead: false, luMode: '', wildEntered: false, e025WatchDone: false,
      luKillerUid: '', luAftermathDone: false, luChenChoice: '', luEscapedUntil: -1, luResultNote: '',
      bloodEarlyRumorDay: null, bloodSealNoticeDay: null,
      playerLedgerLuDone: false, jointHanHandled: false
    };
  }

  function ensureS1(S) {
    const c = ensureCanonWorld(S);
    if (!c.s1) c.s1 = S1_def();
    else {
      const d = S1_def();
      Object.keys(d).forEach(k => { if (c.s1[k] === undefined) c.s1[k] = (k === 'talisStockTN' ? Object.assign({}, d[k]) : d[k]); });
      if (!c.s1.talisStockTN) c.s1.talisStockTN = Object.assign({}, d.talisStockTN);
    }
    return c.s1;
  }

  function pMe(S) { return S.people[S.playerUid]; }
  function rnd() { return rng(); }

  function pushRumorForPlayer(S, text, origin) {
    S.playerRumors = S.playerRumors || [];
    const id = 's1r_' + (S.world.rumorSeq = (S.world.rumorSeq || 1) + 1);
    S.playerRumors.unshift({ id, day: S.day, text, truthKnown: false, place: origin || 'huangfeng', nodeId: origin || 'huangfeng' });
    if (S.playerRumors.length > 80) S.playerRumors.length = 80;
  }

  // 百药园专属 2 畦灵田：懒添加、幂等（不动初始世界 plot_0~5 数量与既有测试）
  function ensureBaiyaoPlots(S) {
    S.plots = S.plots || [];
    const exists = S.plots.filter(pl => pl && pl.where === 'baiyao');
    if (exists.length >= 2) return exists.slice(0, 2);
    const need = 2 - exists.length;
    const baseIdx = S.plots.length;
    const out = exists.slice();
    for (let i = 0; i < need; i++) {
      const n = exists.length + i + 1;
      const pl = {
        id: 'plot_baiyao_' + n, name: '百药园分派畦·第' + (n === 1 ? '一' : '二') + '垄',
        where: 'baiyao', kind: 'spirit', herbId: null, ageDays: 0,
        moisture: 72, nutrient: 76, zhaBias: 0, zhaStreak: 0, wilt: false
      };
      S.plots.push(pl); out.push(pl);
    }
    S.playerFarmPlots = S.playerFarmPlots || [];
    S.plots.forEach((pl, idx) => { if (pl && pl.where === 'baiyao' && S.playerFarmPlots.indexOf(idx) < 0) S.playerFarmPlots.push(idx); });
    return out.slice(0, 2);
  }

  // 玩家每日 S1 结算（挂在韩立健康判断之前，韩立若死亡/被夺魂也不影响玩家宗门生活）
  function s1Daily(S) {
    const s1 = ensureS1(S);
    const p = pMe(S);
    syncLuState(S);
    if (!p || p.dead) return;

    // 陈巧倩获救后续：若玩家亲手斩杀且已喂清灵散/托付，不重复写账
    if (s1.luKillerUid === p.uid && s1.luAftermathDone === 'pending') {
      // 保持 pending 供玩家在「谷外归途山林」页选择如何处置陈巧倩，不替她做抹忆决定
    }

    // 硬保升仙令配额：三年期满宗门玉册可兑丹提醒（不自动塞丹，由玩家到执事殿当面领）	
    if (p.sectZhujiQuota > 0 && p.sectJoinDay != null && S.day >= p.sectJoinDay + 3 * 365 && !s1.quotaReadyNotified) {
      s1.quotaReadyNotified = true;
      pushRumorForPlayer(S, '【执事殿传话】门中执事弟子来寻你，说你入门时记在玉册上的那一份筑基丹名额已满三年之期，让你得空去执事殿当面核验领丹。', 'huangfeng');
    }

    // P3 放风：越历 10 年（开禁前一年）经商号与茶肆口风扩散，不弹全服公告、不开全屏弹窗
    if (S.day >= 10 * 365 && s1.bloodEarlyRumorDay == null) {
      s1.bloodEarlyRumorDay = S.day;
      const txt = '【坊市风声】近来几个黄枫谷外门弟子到商号采买符纸丹砂时神色比往日紧了些，酒后只漏出一句：门中又开始为五年一开的古禁名额走动人脉了。听说那处禁地古禁每五年才有五日衰弱，且只容炼气期弟子踏入，筑基以上强闯必遭禁制反噬。';
      S.worldRumors = S.worldRumors || [];
      S.worldRumors.unshift({ id: 'rum_' + ((S.world.rumorSeq = (S.world.rumorSeq || 1) + 1)), day: S.day, originNode: 'huangfeng', text: txt, truth: true });
      pushRumorForPlayer(S, txt, 'huangfeng');
    }

    // P3 正式宣告：第 172 章试炼前夕公布封闭六十年决议（若试炼提前归来亦兜底触发），写明「五年后下届届满起封禁六十年」与「只准炼气入」
    if ((c_steps_returnDone(S) || S.day >= T_E025 + 120) && s1.bloodSealNoticeDay == null) {
      s1.bloodSealNoticeDay = S.day;
      const notice = '【宗门告示】黄枫谷执事堂张榜通报越国七派共议：血色禁地古禁每逢五年衰弱五日，只准炼气期弟子进入，筑基以上修士受古禁排斥不得强闯；本届五日期满闭禁之后，下一届五年之期虽届，七派长老却将联手封门恢复灵气、封禁六十年——凡错过本届的炼气弟子，此后约六十年内再无缘踏入血色禁地。';
      S.worldRumors = S.worldRumors || [];
      S.worldRumors.unshift({ id: 'rum_' + ((S.world.rumorSeq = (S.world.rumorSeq || 1) + 1)), day: S.day, originNode: 'huangfeng', text: notice, truth: true });
      pushRumorForPlayer(S, notice, 'huangfeng');
    }
  }

  function c_steps_returnDone(S) {
    const c = S.world && S.world.canonTrack;
    if (!c || !c.steps) return false;
    if (c.steps.returnTrial) return true;
    const hl = S.people && S.people.npc_hanli;
    return !!(hl && hl.canonBloodTrialDone);
  }

  // 玩家实际身处黄枫谷且已到 E-025 窗口：挂起后台自动结算，把选择权留给亲临现场的玩家
  function visitorHoldsE025(S) {
    const c = ensureCanonWorld(S);
    const s1 = c.s1 || {};
    const p = pMe(S);
    const hl = S.people.npc_hanli;
    if (!c.luShixiong || !c.luShixiong.alive || c.steps.e025) return false;
    if (isPlayerHanLiManual(S, hl)) return false;
    if (!p || p.dead || p.location !== 'huangfeng') return false;
    if (s1.e025WatchDone || s1.luEscapedUntil > S.day) return false;
    return S.day >= T_E025 - 180;
  }

  // 陆师兄实物账本与真实战斗人物唯一同步器（防后台与个人战斗双发 loot_lu/青蛟旗/灵石）
  function syncLuState(S) {
    const c = ensureCanonWorld(S);
    const s1 = ensureS1(S);
    const lp = S.people.npc_lu_shixiong;
    if (!lp) return;
    const lu = c.luShixiong;
    const inLuCombat = !!(S.stage && S.stage.type === 'combat' && S.stage.realFoeUid === 'npc_lu_shixiong');

    if (lp.dead && lu.alive) {
      // 已被玩家在斗法中杀死：实物此刻在 lp.inv 与 lp.spiritStone 上，由原生搜尸阶段逐件转移给实际拿取者
      lu.alive = false;
      c.steps.e025 = true; c.steps.e025Day = S.day; c.steps.e025AwaitPlayer = false;
      c.steps.e025Won = false; // 非韩立后台正史胜局，触发不到 unknown_4th 补丹
      lu.inv = []; lu.spiritStone = 0;
      s1.luKillerUid = s1.luKillerUid || S.playerUid;
      if (s1.luMode !== 'ally_han') {
        s1.luAftermathDone = s1.luAftermathDone || 'pending';
        s1.luResultNote = '黄枫谷外归途山林的一场生死斗法落了幕——陆师兄倒在你的剑下。他随身藏着的东西得由你亲手搜检，一粒丹、一块灵石都不会凭空多出第二份。';
      }
      if (!s1.playerLedgerLuDone) {
        s1.playerLedgerLuDone = true;
        Sref().addLifeLedger(S, pMe(S), {
          tag: '手刃陆师兄',
          text: pMe(S).name + '于黄枫谷外归途山林与炼气十一层的风灵根弟子陆师兄生死相搏并将其斩杀（' + (s1.luMode === 'ally_han' ? '与同门韩立联手应敌' : '独自出手') + '），其随身行装与所携筑基丹、法器留待当场搜检清点，得失全归实际拿取之人。'
        });
      }
      // 联手韩立在场时：按正典由韩立耗自身剑符底牌、以清灵散为陈巧倩解外毒（未施针抹忆）
      if (s1.luMode === 'ally_han' && !s1.jointHanHandled) {
        s1.jointHanHandled = true; s1.luAftermathDone = 'han_antidote';
        const hl = S.people.npc_hanli;
        let burned = false;
        if (hl && !hl.dead && Sref().countItem(hl, 'fubao_sword_seal') > 0) {
          Sref().removeItem(hl, 'fubao_sword_seal', 1); burned = true;
          if (hl.rel) hl.rel.affinity = Math.min(100, (hl.rel.affinity || 0) + 10);
        }
        Sref().addLifeLedger(S, pMe(S), {
          tag: '联手除恶与善后',
          text: '你邀同门韩立并肩出手截住了陆师兄，恶战之后将其斩杀。陈巧倩中了合欢丹迷毒，韩立以符令其安睡后喂她服下清灵散解去药性（不曾用针药抹她记忆，只是醒来后那段经历会迷糊不清），又把你引为并肩过命的同道。' + (burned ? '韩立贴身的飞剑剑符在这场恶斗里耗尽了威能化作纸灰。' : '')
        });
      }
    } else if (!lp.dead && !inLuCombat) {
      // 玩家逃跑/战败/陆师兄脱身：把战斗中耗剩下的实物无损写回陆师兄账本，清理临时物化条目
      lu.inv = (lp.inv || []).map(it => Object.assign({}, it));
      lu.spiritStone = Number(lp.spiritStone || 0);
      lu.alive = true;
      delete S.people.npc_lu_shixiong;
      s1.luEscapedUntil = S.day + 14;
      s1.luResultNote = '林道一战未能将陆师兄留下——他' + (S.stage && S.stage.type === 'loot' ? '重伤脱身' : '寻机撤走') + '，贴身剩下的丹药与灵石仍在他身上。林道凶险，宜回山门缓一缓。';
    }
  }

  // 物化陆师兄进斗法系统（只在玩家主动出手那一刻创建，不进初始世界 S.people）
  function materializeLu(S) {
    const c = ensureCanonWorld(S);
    const lu = c.luShixiong;
    if (!lu.alive) return { ok: false, msg: '陆师兄已不在人世。' };
    let lp = S.people.npc_lu_shixiong;
    if (lp && !lp.dead) return { ok: true, person: lp };
    const lv = lu.layer || 11;
    lp = {
      uid: 'npc_lu_shixiong', name: lu.name || '陆师兄', role: '黄枫谷弟子 · 风属性异灵根',
      realm: '炼气', layer: lv, subStage: '后期', knownLayer: lv, exp: 0,
      rootKey: lu.rootKey || 'wind', isVariantRoot: true,
      hp: 268, maxHp: 268, mp: 96, maxMp: 96, spiritSense: 34,
      silver: 36, spiritStone: Number(lu.spiritStone || 0),
      inv: (lu.inv || []).map(it => Object.assign({}, it)),
      personality: { riskAversion: 45, greed: 86, pride: 90, loyalty: 18 },
      location: 'huangfeng', dead: false, _isS1Temp: true,
      rel: { affinity: -10, trust: 10 }
    };
    lu.inv = []; lu.spiritStone = 0; // 实物此刻只在 lp 身上（背包+灵石同一实物源）
    S.people.npc_lu_shixiong = lp;
    return { ok: true, person: lp };
  }

  // 玩家亲手 E-025 抉择入口：mode = 'watch' 旁观正史 | 'solo' 亲自截杀 | 'ally_han' 邀韩立夹击
  function luChoose(S, mode, opts) {
    opts = opts || {};
    const c = ensureCanonWorld(S);
    const s1 = ensureS1(S);
    const p = pMe(S);
    if (p.location !== 'huangfeng') return { ok: false, msg: '要介入谷外归途风波，须人亲在黄枫谷。' };
    syncLuState(S);
    if (!c.luShixiong.alive || c.steps.e025) return { ok: false, msg: '这桩恩怨早已尘埃落定，不必再去。' };

    if (mode === 'watch') {
      s1.luMode = 'watch'; s1.e025WatchDone = true; s1.wildEntered = true;
      const hl = S.people.npc_hanli;
      const swordSeal = Sref().countItem(hl, 'fubao_sword_seal') > 0;
      const brick = Sref().countItem(hl, 'fubao_jingguangzhuan') > 0;
      const won = opts.won != null ? !!opts.won : rnd().chance(S, Math.min(0.95, (30 + (hl.layer || 1) * 4 + (swordSeal ? 30 : 0) + (brick ? 15 : 0)) / 100));
      if (won) {
        const r = settleLuShixiong(S, hl, { won: true });
        c.steps.e025Won = !!r.won;
        s1.luResultNote = '你在林道远处按兵不动。没过多久，前方传来法器交击与一声短促惊呼——你后来听门中同门私下议论，陈巧倩那日归途遇险，是一位同门出手反杀了歹人救下她；至于是谁、得了什么，旁人不敢多问。';
      } else {
        c.steps.e025 = true; c.steps.e025Day = S.day; c.steps.e025AwaitPlayer = false; c.steps.e025Won = false;
        hl.hp = Math.max(1, Math.round(hl.maxHp * 0.4));
        Sref().addLifeLedger(S, hl, { tag: '恶斗未胜', text: '韩立在黄枫谷外归途遭遇陆师兄恶斗，鏖战后未能将其斩杀、重伤遁走；陆师兄本有的两粒配额筑基丹仍留在陆师兄处。' });
        s1.luResultNote = '你在林道远处听见一场恶斗的动静，最终其中一方重伤遁逃。陆师兄没有死在那里，随身丹药也未落入旁人手中。';
      }
      return { ok: true, days: 1, mode: 'watch', msg: '你选择静观不插手。黄枫谷外的风波自行有了结果，细节已记入《听闻录》。' };
    }

    // 亲手介入硬门槛：炼气 11 层以上（已拍板门槛，防低层送人头）
    if (!(p.realm === '筑基' || (p.realm === '炼气' && p.layer >= 11))) {
      return { ok: false, msg: '你如今修为（' + (p.realm === '凡人' ? '凡人' : '炼气 ' + p.layer + ' 层') + '）连林道深处的法术余波都未必扛得住——硬凑上去是白白送死。想亲自截杀陆师兄，至少要炼气十一层且根基扎实。' };
    }
    if (s1.luEscapedUntil > S.day) return { ok: false, msg: '陆师兄刚在林道里吃过一回惊，这几日行踪极鬼祟，先在山门内歇口气再说。' };
    if (mode !== 'solo' && mode !== 'ally_han') return { ok: false, msg: '未知的介入方式。' };
    if (mode === 'ally_han') {
      const hl = S.people.npc_hanli;
      if (!hl || hl.dead || S.playerUid === hl.uid) return { ok: false, msg: '此刻无人能与你并肩夹击（若你本就是韩立，直接亲自出手即可）。' };
      // 玩家在 huangfeng 时韩立也可并肩（按世界日 8 年后在百药园可见口径，若太早期则提示找不到人）
      if (S.day < 8 * 365) return { ok: false, msg: '你跟他还不算熟络，贸然拉人劫杀一位炼气十一层的同门，他不敢应。' };
    }

    const m = materializeLu(S);
    if (!m.ok) return m;
    s1.luMode = mode; s1.wildEntered = true;
    const useAlly = mode === 'ally_han';
    const st = FRX.Stages.Combat.startCombat(S, 'npc_lu_shixiong', {
      title: '谷外归途 · 截杀陆师兄', art: 'valley_open', intent: 'rob', blocked: false, chaos: useAlly, safeNode: 'huangfeng',
      allyUid: useAlly ? 'npc_hanli' : null,
      intro: useAlly
        ? '密林深处忽然传来陈巧倩一声怒斥——陆师兄已封住窄道，眼里尽是狠戾。你与提前知会的韩立对视一眼，同时从道旁古木后掠出，截断了他的退路！'
        : '林叶蓊郁，腥风扑面。陆师兄正堵在归途窄道上，手心里扣着符箓，脸上挂着毫不掩饰的贪婪。见你孤身现身，他先是一怔，随即狞笑一声：“区区一位炼气' + (Laws().LAYER_CN[p.layer] || p.layer) + '层弟子，也敢来管我的闲事？！”'
    });
    if (!st || st.ok === false) {
      // 开战后立即回滚未发生的物化，避免幽灵人物
      const lp = S.people.npc_lu_shixiong;
      if (lp && !lp.dead) { c.luShixiong.inv = lp.inv; c.luShixiong.spiritStone = lp.spiritStone; delete S.people.npc_lu_shixiong; }
      return { ok: false, msg: (st && st.msg) || '眼下无法开这场斗法。' };
    }
    return { ok: true, combat: true, msg: '归途林道狭路相逢，生死各凭本事！' };
  }

  // 战后陈巧倩处置（仅玩家亲手击杀陆师兄且未走联手分支时开放；绝不用针药抹忆、绝不写恋爱后事）
  function luAftermath(S, choice) {
    const s1 = ensureS1(S);
    const p = pMe(S);
    if (s1.luKillerUid !== p.uid || s1.luAftermathDone !== 'pending') return { ok: false, msg: '眼下没有待你处置的后续。' };
    if (choice === 'qinglingsan') {
      // 有清灵草 1 株则自煎，没有则花 2 灵石在坊市配一包清灵散
      if (Sref().countItem(p, 'herb_qingling') >= 1) {
        Sref().removeItem(p, 'herb_qingling', 1);
      } else if ((p.spiritStone || 0) >= 2) {
        p.spiritStone = +(p.spiritStone - 2).toFixed(2);
      } else {
        return { ok: false, msg: '你身上既没有清灵草可煎汤，也没有 2 块灵石去配清灵散。可选「通知巡山弟子接她回谷」稳妥了结。' };
      }
      s1.luAftermathDone = 'qinglingsan'; s1.luChenChoice = 'qinglingsan';
      Sref().addLifeLedger(S, p, {
        tag: '清灵散救人',
        text: '你留下替陈巧倩解了合欢丹外毒——用清灵草煎汤（或配清灵散）喂她服下，任她昏睡几个时辰自然醒转。药性散去后她的头脑仍会有些模糊，但你没有动任何针药去抹她的记忆。事后她追问起你的名字，你只含糊应了句「路见不平」，便回了百药园。'
      });
      return { ok: true, msg: '你喂她服下清灵散解去外毒，未施针药抹忆。药香散尽后你悄然离开林坳。' };
    }
    if (choice === 'entrust') {
      s1.luAftermathDone = 'entrust'; s1.luChenChoice = 'entrust';
      Sref().addLifeLedger(S, p, {
        tag: '林道善后',
        text: '斩杀陆师兄后，你将昏迷的陈巧倩安置在离官道不远的干净林坳里，沿途留下暗记引来黄枫谷巡山女修照看，自己携搜检所得先行离去。不多沾是非，也不图一份人情回报。'
      });
      return { ok: true, msg: '你把陈巧倩安置妥当并引来巡山弟子，自己带着东西先回了山门。' };
    }
    return { ok: false, msg: '未知选择。' };
  }

  // 太南小会坊市买卖（灵石计价，服务端定价与库存，绝不信任按钮价格）
  function buyTN(S, itemId, qty) {
    const s1 = ensureS1(S);
    const p = pMe(S);
    qty = Math.max(1, Math.min(20, Math.floor(Number(qty) || 1)));
    if (p.location !== 'taiNan') return { ok: false, msg: '要到太南谷坊市摊位前才能按小会行情买货。' };
    let priceLS = TAINAN_PRICE[itemId], stock = null;
    if (priceLS == null) return { ok: false, msg: '这个摊位不卖此物。' };
    if (itemId.indexOf('talisman_') === 0) {
      stock = s1.talisStockTN[itemId] || 0;
      if (s1.kusangLearned) priceLS = +(priceLS * 0.9).toFixed(2); // 苦桑制符启蒙：识符成色后小会摊主给你熟客价（约九折）
    } else if (itemId === 'item_feijian') stock = s1.feijianStockTN;
    else if (itemId === 'item_jinzhibi') stock = s1.jinzhibiStock;
    else if (itemId === 'book_qingxi') stock = s1.qingxiStock;

    if (stock != null && stock < qty) return { ok: false, msg: '这批现货只剩 ' + stock + ' 件，卖一件少一件，摊主不现开炉。' };
    const total = +(priceLS * qty).toFixed(2);
    if ((p.spiritStone || 0) < total - 1e-6) return { ok: false, msg: '灵石不够：' + qty + ' 件需 ' + total + ' 块灵石，你囊中只有 ' + (Math.round((p.spiritStone || 0) * 100) / 100) + ' 块。可先把灵石兑银价差弄懂，或拿十年以上的药材来折价换灵石。' };

    p.spiritStone = +((p.spiritStone || 0) - total).toFixed(2);
    if (itemId.indexOf('talisman_') === 0) s1.talisStockTN[itemId] = stock - qty;
    else if (itemId === 'item_feijian') s1.feijianStockTN -= qty;
    else if (itemId === 'item_jinzhibi') { s1.jinzhibiStock -= qty; s1.hanYunzhiMet = true; }
    else if (itemId === 'book_qingxi') s1.qingxiStock -= qty;
    Sref().addItem(p, itemId, qty);
    return { ok: true, msg: '你掏出 ' + total + ' 块灵石，买下了 ' + (FRX.Data.Items[itemId] || {}).name + '×' + qty + '。（摊主当众点清灵石，童叟无欺。）' };
  }

  function buyTNBundle(S, bundleKey) {
    const b = TAINAN_BUNDLES[bundleKey];
    if (!b) return { ok: false, msg: '没有这号货色。' };
    const p = pMe(S);
    if (p.location !== 'taiNan') return { ok: false, msg: '须人在太南谷坊市才能交易。' };
    if ((p.spiritStone || 0) < b.priceLS - 1e-6) return { ok: false, msg: '灵石不足 ' + b.priceLS + ' 块。' };
    p.spiritStone = +((p.spiritStone || 0) - b.priceLS).toFixed(2);
    Sref().addItem(p, b.itemId, b.count);
    return { ok: true, msg: '丹药摊老掌柜掀开粗布包，数给你 ' + b.label + '，收去 ' + b.priceLS + ' 块灵石。' };
  }

  function buyLiebu(S) {
    const s1 = ensureS1(S);
    const p = pMe(S);
    if (p.location !== 'taiNan') return { ok: false, msg: '须人在太南谷杂物摊前。' };
    if (s1.liebuStock <= 0) return { ok: false, msg: '摊主嘿嘿一笑：“那块破布方才已经叫一位道友买走啦，小店就这独一份。”' };
    if ((p.spiritStone || 0) < 3) return { ok: false, msg: '买下这块旧布也要 3 块灵石，你灵石不够。' };
    p.spiritStone = +(p.spiritStone - 3).toFixed(2);
    s1.liebuStock = 0; // 全场唯一，永不再刷
    Sref().addItem(p, 'item_liebu', 1, { liebuItem: true });
    return { ok: true, msg: '你用 3 块灵石从杂物摊角落挑出了那块脏旧灰布。摊主随手把它卷成一团塞进你手里，仿佛生怕你反悔。' };
  }

  // 神识验布：正典机制「灵气不外泄、外气能进」；买前可验、买后可开关裹藏
  function verifyLiebu(S) {
    const s1 = ensureS1(S);
    const p = pMe(S);
    if (p.location !== 'taiNan' && Sref().countItem(p, 'item_liebu') <= 0) return { ok: false, msg: '身边没有那块旧灰破布可验。' };
    if (s1.liebuVerified) return { ok: true, already: true, msg: '你已验明：这旧布是件无名法宝的残片——灵气不外泄、外气能进。裹住随身灵物可隔绝探查，还不耽误吐纳吸灵。' };
    p.jingshen = Math.max(0, (p.jingshen == null ? 60 : p.jingshen) - 5);
    s1.liebuVerified = true;
    Sref().addLifeLedger(S, p, {
      tag: '捡漏识宝',
      text: '你在太南小会杂物摊花了半日神识细磨，认出摊角那块脏旧灰布竟是法宝残片：罩住物件时灵气滴水不漏、外气却能透进来，内里正好适合静养灵物或藏住重宝气息。'
    });
    return { ok: true, days: 1, msg: '神识探入布纹深处，你心头猛地一跳——这绝不是凡布！它藏着「灵气不外泄、外气能进」的妙处：裹住宝贝后，外人神识再扫也探不到半点宝光，而你在布里养灵物、修炼吐纳却丝毫不受影响。（这块布全场仅此一件，摊主当抹布贱卖。）' };
  }

  function toggleLiebuWrap(S) {
    const s1 = ensureS1(S);
    const p = pMe(S);
    if (Sref().countItem(p, 'item_liebu') <= 0) return { ok: false, msg: '旧布不在你手里。' };
    s1.liebuWrapped = !s1.liebuWrapped;
    return { ok: true, msg: s1.liebuWrapped ? '你用旧灰破布把袖中要害物件层层裹妥。灵物气息被严严实实收束在内，外面也自然透不进污秽杂气。' : '你解开了裹在外面的旧灰破布，让随身物件重新透一透气。' };
  }

  function concealmentLevel(S) {
    const s1 = ensureS1(S);
    const p = pMe(S);
    if (s1.liebuWrapped && Sref().countItem(p, 'item_liebu') > 0) return 2;
    return 0;
  }

  function exchangeStoneToSilver(S, n) {
    const p = pMe(S); n = Math.max(1, Math.floor(Number(n) || 1));
    if (p.location !== 'taiNan') return { ok: false, msg: '钱庄兑换柜台在太南谷坊市。' };
    if ((p.spiritStone || 0) < n) return { ok: false, msg: '你没有这么多灵石可兑。' };
    p.spiritStone = +((p.spiritStone || 0) - n).toFixed(2);
    p.silver = +((p.silver || 0) + n * 8).toFixed(2);
    return { ok: true, msg: '商号朝奉拨着算盘，兑给你 ' + (n * 8) + ' 两雪花白银（商号收灵石按每块 8 两，防倒卖折水）。' };
  }

  function exchangeSilverToStone(S, n) {
    const p = pMe(S); n = Math.max(1, Math.floor(Number(n) || 1));
    if (p.location !== 'taiNan') return { ok: false, msg: '钱庄兑换柜台在太南谷坊市。' };
    if ((p.silver || 0) < n * 12) return { ok: false, msg: '白银不够：兑 ' + n + ' 块灵石需 ' + (n * 12) + ' 两白银。' };
    p.silver = +((p.silver || 0) - n * 12).toFixed(2);
    p.spiritStone = +((p.spiritStone || 0) + n).toFixed(2);
    return { ok: true, msg: '你用 ' + (n * 12) + ' 两白银在商号换得 ' + n + ' 块下品灵石（商号放出灵石价每块 12 两，一兑一进有折水，无法空手套利）。' };
  }

  // 药材折价换灵石：只收药龄 10～199 年的成药（百年以上灵药留着炼丹或去万宝楼谈大买卖）
  function herbStoneQuote(it) {
    const age = it && it.ageYears != null ? Number(it.ageYears) : 0.5;
    if (!it || String(it.id).indexOf('herb_') !== 0 || age < 10 || age >= 200) return 0;
    if (age >= 100) return 10;
    if (age >= 50) return 4;
    return 1;
  }

  function sellHerbForStone(S, invIdx) {
    const p = pMe(S);
    if (p.location !== 'taiNan') return { ok: false, msg: '收灵药的摊位在太南谷坊市。' };
    const it = (p.inv || [])[invIdx];
    const unit = herbStoneQuote(it);
    if (!unit) return { ok: false, msg: '这味药不在本摊收兑之列（只收药龄 10～199 年的成药，嫩苗不值灵石，两百年以上灵药请另寻大商号）。' };
    it.count -= 1;
    if (it.count <= 0) p.inv.splice(invIdx, 1);
    p.spiritStone = +((p.spiritStone || 0) + unit).toFixed(2);
    return { ok: true, msg: '药商验过药性点头收货：这株 ' + ((FRX.Data.Items[it.id] || {}).name || '药材') + '（药龄约 ' + Math.floor(it.ageYears || 0) + ' 年）抵 ' + unit + ' 块灵石。' };
  }

  // 万宝楼坊市（黄枫谷外坊市，灵石计价；金光砖符宝共享 c.wanbaoLou.jinguangzhuanStock 全场唯一库存）
  function buyWB(S, itemId, qty) {
    const s1 = ensureS1(S);
    const p = pMe(S);
    qty = Math.max(1, Math.min(20, Math.floor(Number(qty) || 1)));
    if (p.location !== 'huangfeng') return { ok: false, msg: '万宝楼在会黄枫谷坊市——须人到黄枫谷才能进楼看货。' };
    const priceLS = WANBAO_PRICE[itemId];
    if (priceLS == null) return { ok: false, msg: '万宝楼柜上不认这宗买卖。' };
    const total = +(priceLS * qty).toFixed(2);
    if ((p.spiritStone || 0) < total - 1e-6) return { ok: false, msg: '灵石不够：需 ' + total + ' 块灵石，你有 ' + (p.spiritStone || 0) + ' 块。' };
    if (itemId === 'seed_qingling') {
      if (s1.seedStockWB < qty) return { ok: false, msg: '柜上这批灵草籽只剩 ' + s1.seedStockWB + ' 包。' };
      s1.seedStockWB -= qty;
    }
    p.spiritStone = +(p.spiritStone - total).toFixed(2);
    Sref().addItem(p, itemId, qty);
    return { ok: true, msg: '田掌柜亲自招呼，笑呵呵收下 ' + total + ' 块灵石，给你包好「' + FRX.Data.Items[itemId].name + '×' + qty + '」。' };
  }

  // 万宝楼可用来交换金光砖符宝的千年灵药：背包里药龄 ≥1000 年的真实灵草栈，优选两株刚满千年者替玩家省好药
  function wanbaoThousandCandidates(p) {
    return (p.inv || []).map((it, idx) => ({ it, idx })).filter(x => String(x.it.id).indexOf('herb_') === 0 && (x.it.ageYears || 0) >= 1000 && (x.it.count || 0) > 0);
  }

  function tradeJinguangzhuan(S) {
    const c = ensureCanonWorld(S);
    const s1 = ensureS1(S);
    const p = pMe(S);
    if (p.location !== 'huangfeng') return { ok: false, msg: '须亲到黄枫谷万宝楼，才能与田卜离当面交易。' };
    if (!c.wanbaoLou || c.wanbaoLou.jinguangzhuanStock <= 0) {
      return { ok: false, msg: '田掌柜惋惜地摇头：“不瞒道友，镇楼那块「金光砖」符宝全天下就这么一块，前些日子已经被一位小友拿两株千年灵药换走了。小铺只剩些寻常符箓，再无第二块可换。”' };
    }
    const cand = wanbaoThousandCandidates(p);
    // 拆出按单株摊平后药龄最小的两株千年灵药（从低药龄栈里扣 1 株，省着高年份极品）
    const units = [];
    cand.forEach(x => { for (let i = 0; i < (x.it.count || 1); i++) units.push({ it: x.it, age: x.it.ageYears || 1000 }); });
    if (units.length < 2) {
      return { ok: false, msg: '田卜离把茶盏放下，直截了当：“道友，镇楼金光砖符宝非寻常黄白之物可比。我要的是两株实打实的千年灵药入药炼丹——你行囊里药龄满一千年的灵草还不到两株，这事急不得。”' };
    }
    units.sort((a, b) => a.age - b.age);
    const chosen = units.slice(0, 2);
    const nameA = (FRX.Data.Items[chosen[0].it.id] || {}).name || chosen[0].it.id;
    const nameB = (FRX.Data.Items[chosen[1].it.id] || {}).name || chosen[1].it.id;
    // 从指定栈各扣 1 株（若同栈则扣 2 株），确保与 chosen 精确一致
    chosen[0].it.count -= 1;
    chosen[1].it.count -= 1;
    p.inv = p.inv.filter(x => (x.count || 0) > 0);
    c.wanbaoLou.jinguangzhuanStock = 0;
    s1.wanbaoTradedPlayer = true;
    Sref().addItem(p, 'fubao_jingguangzhuan', 1, { energyPool: 100 });
    Sref().addLifeLedger(S, p, {
      tag: '万宝楼易宝',
      text: '你在黄枫谷坊市万宝楼，以两株足千年药龄的灵药（' + nameA + '、' + nameB + '）与田掌柜田卜离以物易物，换得了镇楼之宝「金光砖」符宝（全场仅此一件，重施法需温养灵力，不可轻耗）。'
    });
    return { ok: true, msg: '田卜离双手接过那两株千年灵药，眼睛都直了——他小心翼翼锁进紫檀木匣后，捧出锦盒将「金光砖」符宝郑重交到你手上。这笔千年老药换符宝的大买卖，就此两讫，万宝楼再无第二块。' };
  }

  // 茶肆交游与两面人心（E-020 核心）
  function teaAction(S, kind) {
    const s1 = ensureS1(S);
    const p = pMe(S);
    if (p.location !== 'taiNan') return { ok: false, msg: '要凑这场茶肆的热闹，得人到太南谷溪畔茶肆。' };
    if (kind === 'wanxiao_linggen') {
      const first = !s1.rootLoreLearned;
      if (first) {
        s1.rootLoreLearned = true; s1.wanxiaoBond += 6;
        s1.qingyanEtiquette = true;
        p.pharmacology = Math.min(95, (p.pharmacology || 20) + 2);
        Sref().addLifeLedger(S, p, {
          tag: '太南小会识灵根',
          text: '太南小会茶肆里，枯崖山万家的热心少年万小山拉着你讲了半天仙门常识：灵根有五行之分，三灵根以上方算真灵根，四灵根五灵根灵气杂糅被戏称伪灵根，天灵根与异灵根万中无一；灵根还靠血脉代代相传，故修仙家族最看重子弟根骨。他又道小会由青颜真人等前辈镇场，谁敢在谷内私斗强抢便逐出小会。'
        });
        return { ok: true, days: 1, msg: '万小山说得眉飞色舞：「五行各有灵根，三灵根往上才称得上真灵根，四灵根、五灵根那也叫伪灵根，进境慢得很；天灵根、异灵根那是万中无一的宝贝疙瘩！」你总算听懂了仙门评价资质的规矩（至于你自己是什么灵根，得测灵碑说了才算）。' };
      }
      return { ok: true, msg: '万小山还在跟人夸他家枯崖山的好茶，一见你过来就挥手招呼——灵根常识你已经听明白了，去坊市转转吧。' };
    }
    if (kind === 'wanxiao_tea') {
      if ((p.silver || 0) < 4) return { ok: false, msg: '请万小山喝一壶灵芽茶要 4 两碎银，你身上银子不够。' };
      p.silver = +(p.silver - 4).toFixed(2);
      s1.wanxiaoBond = (s1.wanxiaoBond || 0) + 7;
      const rumor = '万小山压低声音道：「升仙大会可不是请客吃饭，七派给无令散修留的名额少得可怜，台下不知打断多少人的骨头。你若手里有升仙令，千万别在茶肆里露白——眼红的人能把性命都眼红没了。」';
      FRX.Engine.Actions.pushRumorToPlayer(S, rumor, true, '太南茶肆');
      return { ok: true, days: 1, msg: '一壶灵芽茶下肚，万小山跟你亲近了不少，偷偷把散修升仙大会的残酷门道和「升仙令莫露白」的忠告讲给你听。' };
    }
    if (kind === 'kusang_teach') {
      if (s1.kusangLearned) return { ok: true, msg: '苦桑大师笑呵呵合掌：“孩子，识符辨价的门道贫僧都跟你讲过啦。符纸看品阶、灵砂看浓淡，假符最会仿的就是表面那层灵光。拿小会买符时记得报贫僧名号，摊主给你便宜些。若想学提笔成符，入仙门后去找擅长画符的同门习练不迟。”' };
      const cost = Sref().countItem(p, 'item_jinzhibi') > 0 ? 0 : 1;
      if ((p.spiritStone || 0) < cost) return { ok: false, msg: '请苦桑大师指点识符与符道门径需奉 1 块灵石束脩（若随身带着一支金竺笔，大师见你用功心诚可免束脩）。' };
      if (cost > 0) p.spiritStone = +(p.spiritStone - cost).toFixed(2);
      s1.kusangLearned = true;
      p.pharmacology = Math.min(95, (p.pharmacology || 20) + 5);
      Sref().addLifeLedger(S, p, {
        tag: '苦桑授符道',
        text: '菩露山苦桑大师是个婆婆妈妈的热心肠，见你诚心求教，拉着你在茶肆角落讲了半日低阶符箓门径：符纸品阶、灵砂浓淡、一笔断则灵力散的要害。他还叮嘱如今符箓市场假符多，初阶火弹符市价也就一两块灵石，漫天要价或是把残次品当重符卖的十有八九坑人。临别大师直言：今日传你的是辨药识符的眼力与符道规矩（药性药理之识随之见长），亲手走笔成符还得日后入仙门找画符好手带着实操。（药理心得增长，太南坊市购符享熟客价。）'
      });
      return { ok: true, days: 1, msg: (cost ? '你奉上 1 块灵石束脩，' : '你取出金竺笔请大师指点，大师欣然免了束脩，') + '苦桑大师从识符品阶讲到符纹断笔的忌讳，又提醒你初阶火弹符市价不过一两块灵石、别被奸商拿中阶金刚符的话术唬住——你在小会买符从此享受熟客折让，辨药识符的眼力也更精进了。只是大师并未手把手教你走笔画符：那是入门后另下的苦功（日后入黄枫谷可在执事殿找同门于坤习练制符）。' };
    }
    if (kind === 'steal_scene') {
      if (s1.stealSceneSeen) return { ok: true, msg: '那场偷学他人施法口诀的风波已经过去，人群照旧喝着茶做着买卖。' };
      s1.stealSceneSeen = true;
      FRX.Engine.Actions.pushRumorToPlayer(S, '小会西侧有人因偷学旁人施法口诀被当场拆穿，闹作一团。镇场修士青颜真人出面立下铁规：太南小会之内，私斗、强抢、杀人越货者立时逐出，生死不论！', true, '太南小会');
      return { ok: true, days: 1, msg: '你挤进人群看了一场风波：有散修偷记旁人施法口诀被当场揭破，双方剑拔弩张之际，镇场的前辈修士青颜真人一句冷喝压下全场，明言小会内严禁私斗强抢。你这才明白：小会里再安全的规矩，也只管得住谷墙之内。' };
    }
    if (kind === 'qingwen_refuse') {
      if (s1.qingwenState === 'dead') return { ok: false, msg: '青纹一伙早已不在人世。' };
      s1.qingwenState = 'refused';
      return { ok: true, msg: '你拱手笑笑，客客气气推说手头丹药够用、喜欢独来独往。青纹盯着你看了一眼，眼底那点子热切淡了下去，随即又堆起笑脸道了句「道友慢走」。你总觉得他那笑容没到眼底。' };
    }
    if (kind === 'qingwen_warn') {
      if (s1.qingwenWarned) return { ok: true, msg: '你已经私下提醒过万小山他们留意青纹，话再重复说就显得多嘴了。' };
      s1.qingwenWarned = true; s1.wanxiaoBond = (s1.wanxiaoBond || 0) + 4;
      return { ok: true, msg: '你寻个无人处提醒万小山和茶肆相熟的散修：青纹拉人入伙太热心、给的好处来得太容易，千万别跟他单独离谷去偏远地方。万小山连连点头，说你看着实诚。' };
    }
    if (kind === 'qingwen_follow') {
      // 跟青纹去邻山小径「看便宜货」：第一次得小利，第二次触发离小会后的劫杀埋伏
      if (s1.qingwenState === 'dead') return { ok: false, msg: '青纹早已伏诛，这桩麻烦不会再来。' };
      const conceal = concealmentLevel(S); // 隐形破布裹藏随身灵物：劫匪看不清你怀里有货，动手机率下降
      s1.qingwenRuns = (s1.qingwenRuns || 0) + 1;
      if (s1.qingwenRuns < 2) {
        p.spiritStone = +((p.spiritStone || 0) + 2).toFixed(2);
        s1.qingwenState = 'joined_once';
        return { ok: true, days: 3, msg: '你跟着青纹去了邻山一处僻静小集，替他搭手抬了两箱货，分到手 2 块灵石跑腿钱。回来时青纹拍着你肩膀笑得格外亲热，只提议过两日再合伙去邻县收一批便宜符纸——你隐约觉得，他看你的眼神像在称量什么。' };
      }
      // 第二次离谷：遭遇青纹与帮凶黑吃黑（玩家可见文案不剧透其未来身份）
      s1.qingwenState = 'ambushing';
      let pAmbush = conceal === 2 ? 0.35 : 0.9; // 旧布裹藏隔断了灵物气息，对方摸不准你肥瘦，多一分犹豫
      if (!rnd().chance(S, pAmbush)) {
        s1.qingwenRuns = 0; // 对方未下死手便退回，清掉本次警觉但不归零全部戒心（设 qingwenRuns 为 1 让他再试）
        s1.qingwenRuns = 1;
        return { ok: true, days: 3, msg: '走到邻山小径半途，青纹借口去前面探路钻进林子久久不回。你正觉蹊跷，怀里用旧布裹着的物件半分灵气也没往外泄——你立刻警觉抽身退回大路，平平安安回到了太南谷！' };
      }
      // 生成临时劫修敌人（青纹本人炼气六层，携带打劫赃款与符箓，战斗后按实物处理）
      let qw = S.people.npc_s1_qingwen;
      if (!qw || qw.dead) {
        qw = {
          uid: 'npc_s1_qingwen', name: '青纹散修', role: '卧牛山青牛观散修（自居）',
          realm: '炼气', layer: 6, subStage: '中期', knownLayer: 6, exp: 0, rootKey: 'wood',
          hp: 128, maxHp: 128, mp: 42, maxMp: 42, spiritSense: 20, silver: 48, spiritStone: 11,
          inv: [{ id: 'talisman_huodan', count: 4 }, { id: 'pill_yangjing', count: 2 }, { id: 'item_feijian', count: 1 }],
          personality: { riskAversion: 55, greed: 90, pride: 70, loyalty: 10 },
          location: 'taiNan', dead: false, _isS1Temp: true, rel: { affinity: -40, trust: 5 }
        };
        S.people.npc_s1_qingwen = qw;
      }
      s1.luMode = s1.luMode || ''; // 与陆师兄链互不干扰
      const st = FRX.Stages.Combat.startCombat(S, 'npc_s1_qingwen', {
        title: '离会夜路 · 笑里藏刀', art: 'night', intent: 'rob', blocked: false, chaos: false, safeNode: 'taiNan',
        intro: '邻山小径的古松下，青纹回身堵住了路口，身后转出两个蒙面汉子。他脸上的和气撕得干干净净：“道友，借你怀里灵石和丹药一用！要怪就怪你太容易信人。”' + (conceal === 2 ? '（他显然不知你真正的家底藏得多深——是旧布替你挡下了多少贪念！）' : '')
      });
      return { ok: true, days: 3, combat: !!(st && st.ok !== false), msg: '出谷路上杀机骤起——青纹终于撕破了脸皮！' };
    }
    if (kind === 'read_qingxi') {
      if (Sref().countItem(p, 'book_qingxi') <= 0) return { ok: false, msg: '你还没买《青溪笔录》，坊市文房摊上有一册在售。' };
      if (s1.qingxiRead) return { ok: true, msg: '《青溪笔录》你早已通读批注，越国山川道路已在你心里有了全图（可在舆图界面看到青溪真人批注条）。' };
      s1.qingxiRead = true;
      p.spiritSense = (p.spiritSense || 20) + 3;
      Sref().addLifeLedger(S, p, {
        tag: '读青溪手记',
        text: '通读《青溪笔录》抄本：青溪真人在手记里详录了越国岚州太南山、建州太岳山、血色禁地外围方位，以及七派坊市常见的骗局与各地灵石比价。读罢对越国地理脉络了然于胸，神识亦因此通达增进了几分。'
      });
      return { ok: true, days: 1, msg: '你在灯下把《青溪笔录》读了两遍，青溪真人的墨迹虽旧，山川脉络与坊市行情却写得明明白白。神识+3，越国山河舆图上也多了他的前辈批注。' };
    }
    return { ok: false, msg: '此处没有这项茶肆活动。' };
  }

  // 青纹死后的唯一现实钩子清理（在玩家搜完/战斗结束后从 worldTick 日常逛街名单移除活人临时青纹）
  function cleanupTempQingwen(S) {
    const qw = S.people.npc_s1_qingwen;
    if (qw && !qw.dead && !(S.stage && S.stage.type === 'combat' && S.stage.realFoeUid === 'npc_s1_qingwen')) {
      delete S.people.npc_s1_qingwen;
      const s1 = ensureS1(S);
      if (s1.qingwenState === 'ambushing') { s1.qingwenState = 'refused'; s1.luResultNote = '青纹见事情败露，趁乱逃出了越国南部散修圈，从此不敢再在小会附近露面。'; }
    } else if (qw && qw.dead) {
      const s1 = ensureS1(S);
      if (s1.qingwenState !== 'dead') {
        s1.qingwenState = 'dead';
        Sref().addLifeLedger(S, pMe(S), {
          tag: '茶肆少一祸',
          text: '邻山夜路上的一场黑吃黑厮杀里，你反杀了笑里藏刀的散修青纹，缴获了他身上的灵石与法器。此人往后在越国散修之中再无音讯。（至于他原本会在往后的岁月里给越国惹下什么祸端，世间已无人再知。）'
        });
      }
    }
  }

  // E-021 升仙大会外围：越国七派与燕家规矩见闻 + 无令散修真实资格门路（不凭空发名额）
  function fairAction(S, kind) {
    const s1 = ensureS1(S);
    const p = pMe(S);
    if (p.location !== 'taiNan') return { ok: false, msg: '升仙门路告示处设在太南谷小会东侧，须人到太南。' };
    if (kind === 'study') {
      if (!s1.fairSeen) {
        s1.fairSeen = true;
        FRX.Engine.Actions.pushRumorToPlayer(S, '七派收徒榜文明列：越国正道七派为掩月宗、黄枫谷、清虚门、化刀坞、天阙堡、灵兽山、巨剑门。入派两途——持古木升仙令者由仙门直接核验接引、可领入门筑基丹配额；无令散修则须赴升仙大会搏取极有限的余缺名额，擂台生死各安天命。另有燕家等修仙家族，宗族血脉自成一格，极重灵根遗传。', true, '升仙门路');
        return { ok: true, days: 1, msg: '你在榜文下站了足足一个时辰，把越国七派、燕家等修仙家族与升仙令门路看了个透：持令者免试直入还附带宗门配额，无令散修则要走升仙大会外围的擂台与验骨资格试。' };
      }
      return { ok: true, msg: '七派门路榜文你已看得滚瓜烂熟：有升仙令走引荐，无令就凭本事和灵根去挣那极少的散修余缺名额。' };
    }
    if (kind === 'token_open') {
      if (S.world.shenxianLing.ownerId === p.uid) {
        S.flags = S.flags || {}; S.flags.shenxianClearedForAscend = true;
        return { ok: true, goAscend: true, msg: '你取出那块古木云纹升仙令。前来巡场的仙门执事验看之后神色一肃，当即收下了你的引荐名帖：“持令仙苗不必去升仙大会挤独木桥。测灵法器就在前方设着，测过灵根便随我去黄枫谷入册！”' };
      }
      return { ok: false, msg: '升仙令不在你手里（全天下这枚古木令只有一枚，谁持有账本记得清清楚楚）。没有令牌的散修可走下方「外围散修资格试」搏一个入门名额。' };
    }
    if (kind === 'trial') {
      if (s1.fairQualified) return { ok: true, msg: '你已经在外围资格试里挣得了黄枫谷收录的凭帖，点下方「拜入黄枫谷 · 入谷续玩」即可入门。' };
      if (p.realm !== '炼气' || p.layer < 3) return { ok: false, msg: '守擂的执事翻了你一眼便挥了挥手：“连炼气三层都没到的生瓜蛋子也敢上擂台？下去再练十年，别白白把命丢在台上！”（未收报名费，未消耗天数）' };
      const fee = 2;
      if ((p.spiritStone || 0) < fee) return { ok: false, msg: '散修资格试需交 2 块灵石作场子与验骨法器的押费，你灵石不够。' };
      p.spiritStone = +(p.spiritStone - fee).toFixed(2);
      s1.lastFairTrialDay = S.day + 7; // 资格试耗时七日，由 UI 统一推进时钟
      // 真实实力决定胜算：层数越高越稳，4 层生死未卜，绝不保送
      const winP = p.layer >= 8 ? 0.92 : (p.layer >= 6 ? 0.82 : (p.layer >= 4 ? 0.62 : 0.42));
      const won = rnd().chance(S, winP);
      if (!won) {
        p.hp = Math.max(12, Math.round(p.maxHp * 0.45));
        Sref().addLifeLedger(S, p, { tag: '升仙外围受挫', text: p.name + '在升仙门路外围散修选拔中与一名炼气好手死拼数合，惜败下擂受了不轻的伤，只得拿养伤药在茶棚缓了七天。仙门名额，果然要拿命搏。' });
        return { ok: true, days: 7, won: false, msg: '擂台上对手的符火擦着你的肩头炸开——你咬牙撑了三十余招还是败下阵来。执事让人把你抬回茶棚，这 2 块灵石便打了水漂。回去把修为再练扎实些，换个心境或改日再来。' };
      }
      s1.fairQualified = true;
      s1.fairQualifiedDaysLeft = 60; // 凭帖限期两月内入门有效
      p.exp = (p.exp || 0) + 25;
      Sref().addLifeLedger(S, p, { tag: '搏得仙门凭帖', text: p.name + '在升仙门路外围散修选拔中连胜两场、经执事验骨复核，力压同批竞争者抢到一张黄枫谷的收录凭帖（散修余缺名额，不附升仙令配额）。从此不再是无门无派的散修。' });
      return { ok: true, days: 7, won: true, msg: '擂台拼杀与测骨盘问持续了整整七日——执事终于在你的名册上盖下朱砂印：“算你有些本事。黄枫谷今年外门收录名册上，有你一号了！”（页面已亮出「拜入黄枫谷 · 入谷续玩」按钮。）' };
    }
    return { ok: false, msg: '没有这项升仙门路操作。' };
  }

  // 测灵后 / 门路后「拜入黄枫谷 · 入谷续玩」：身份按灵根，附配额与否看是否走升仙令引荐
  function joinSect(S, opts) {
    opts = opts || {};
    const s1 = ensureS1(S);
    const p = pMe(S);
    if (!p || p.dead) return { ok: false, msg: '人已不在世。' };
    if (p.sectId === 'huangfeng') return { ok: false, msg: '你已经是黄枫谷的在册弟子了。' };
    const holdsToken = S.world.shenxianLing && S.world.shenxianLing.ownerId === p.uid;
    const tokenChannel = opts.channel === 'token' && (holdsToken || S.flags.shenxianOffered || !!p._tokenChannelVerified);
    if (opts.channel === 'token' && !tokenChannel) return { ok: false, msg: '你手上并没有升仙令可供引荐。' };
    const fairOk = !!s1.fairQualified && (s1.fairQualifiedDaysLeft == null || S.day <= (s1.lastFairTrialDay + 60));
    if (opts.channel !== 'token' && !fairOk) {
      // 从顶部测灵结卷页进入：要求有仙门测灵资格旗标（献令引荐 / 过升仙门路），避免毫无资格凭空入派
      if (!S.flags.shenxianClearedForAscend) {
        if (!tokenChannel) return { ok: false, msg: '入仙门需先有门路：持升仙令赴引荐、走升仙大会外围资格试，或完成既有仙门引荐后再入派。' };
      }
    }

    // 正式测灵（若尚未测灵）
    if (Laws().rootKnowledgeOf(p) !== 'measured') {
      p.rootKnowledge = 'measured';
      S.flags.ascendMeasuredDay = S.day;
      Sref().addLifeLog(S, p.uid, '仙门测灵：黄枫谷执事仙师以测灵法器为你正式勘验灵根，报出「' + (Laws().TRUE_ROOT_LABEL[p.rootKey] || '') + '」。至此，你终于确切知道自己灵根的名目与优劣。');
    }
    S.flags.shenxianClearedForAscend = true;

    p.sectId = 'huangfeng'; p.sectName = '黄枫谷'; p.sectJoinDay = S.day;
    p.sectMerit = 6; p.spiritStone = +((p.spiritStone || 0) + 2).toFixed(2);
    const ch = opts.channel || 'ascend';
    s1.entryChannel = tokenChannel ? 'token' : (fairOk && ch === 'fair' ? 'fair' : (holdsToken || S.flags.shenxianOffered ? 'token' : ch));
    const withQuota = s1.entryChannel === 'token' && p.rootKey !== 'none'; // 无灵根杂役籍无筑基丹配额；升仙令引路者享有配额名分

    if (p.rootKey === 'tian') { p.sectRole = '内门核心弟子'; p.sectLingQi = '内门灵气充盈洞府'; }
    else if (p.rootKey === 'double') { p.sectRole = '内门弟子'; p.sectLingQi = '内门清修洞府'; }
    else if (p.rootKey === 'triple') { p.sectRole = '内门弟子'; p.sectLingQi = '内门普通弟子居处'; }
    else if (p.rootKey === 'four' || p.rootKey === 'five') { p.sectRole = '外门弟子'; p.sectLingQi = '外门弟子院落'; }
    else { p.sectRole = '外门执事房杂役'; p.sectLingQi = '外门杂役下院'; p.sectDuty = 'chores'; }

    if (withQuota) p.sectZhujiQuota = 1; else p.sectZhujiQuota = 0;

    // 默认差事：外门四/五灵根给百药园药徒候选差事（与韩立让配额后领药园差事遥相呼应），内门给执事殿轮值/自由修行
    if (p.rootKey === 'four' || p.rootKey === 'five') {
      p.sectDuty = 'baiyao'; p.sectRole = '外门弟子（百药园药徒）';
      ensureBaiyaoPlots(S);
      if (Sref().countItem(p, 'seed_qingling') < 2) Sref().addItem(p, 'seed_qingling', 2);
      s1.baiyaoStarterGiven = true;
    } else if (!p.sectDuty) {
      p.sectDuty = 'hall_duty';
    }

    p.location = 'huangfeng';
    s1.joinedVia = s1.entryChannel;
    Sref().addLifeLedger(S, p, {
      tag: '拜入黄枫谷',
      text: '你在黄枫谷仙门玉册上正式落了名籍：测灵结果「' + (Laws().TRUE_ROOT_LABEL[p.rootKey] || '') + '」，定为「' + p.sectRole + '」，差事安排在' + (p.sectDuty === 'baiyao' ? '百药园照管灵田' : (p.sectDuty === 'chores' ? '外门执事房杂役' : '执事殿轮值')) + '。' + (withQuota ? '因走升仙令引荐门路，玉册上另记有一粒筑基丹的入门配额名额（三年期满或门规准可时到执事殿兑现，也可提前处置让渡）。' : '你并非凭升仙令直入，故无入门筑基丹配额，往后冲关所需的丹药全靠自己挣贡献、种灵药与炼丹去挣。')
    });
    return { ok: true, msg: '你拜入了黄枫谷！测灵判词：' + (Laws().TRUE_ROOT_LABEL[p.rootKey] || '') + '；身份：' + p.sectRole + '。眼下你已在黄枫谷内，差事与月例在「执事殿差事」页查看。' };
  }

  // 补差事：百药园药徒申请（非默认差事者也能靠踏实做工进百药园种田）
  function takeBaiyaoDuty(S) {
    const s1 = ensureS1(S);
    const p = pMe(S);
    if (p.location !== 'huangfeng') return { ok: false, msg: '须人在黄枫谷执事殿才能接差事。' };
    if (p.rootKey === 'none' || (p.realm || '凡人') === '凡人') return { ok: false, msg: '百药园是灵田重地，须已引气入体有灵根者方可照看灵草（无灵根杂役籍可先在外门执事房做工攒贡献）。' };
    if (p.sectDuty === 'baiyao') return { ok: true, msg: '你本就在百药园当差，直接照看分派给你的灵田畦吧。' };
    p.sectDuty = 'baiyao'; p.sectRole = p.rootKey === 'four' || p.rootKey === 'five' ? '外门弟子（百药园药徒）' : (p.sectRole + ' · 兼百药园差事');
    ensureBaiyaoPlots(S);
    if (Sref().countItem(p, 'seed_qingling') < 2) Sref().addItem(p, 'seed_qingling', 2);
    Sref().addLifeLedger(S, p, { tag: '领百药园差事', text: '你在执事殿接下了百药园的照管差事：分派两垄灵田给你日常打理、自育灵草，马园主管园极严但也赏罚分明，每月可按例领月例灵石与贡献。马园主随手赠了你两包青灵草灵籽做本钱。' });
    return { ok: true, msg: '你领到了百药园药徒差事：分得两垄专属灵田与两包青灵草籽！去场景「百药园灵田」热点就能亲手种田。' };
  }

  // E-022 叶姓老者配额博弈：玩家有自主抉择，硬保名分 vs 让出配额换百药园安稳与补偿（绝不预印丹实物）
  function quotaChoice(S, mode) {
    const s1 = ensureS1(S);
    const p = pMe(S);
    if (p.sectId !== 'huangfeng') return { ok: false, msg: '你尚未拜入黄枫谷。' };
    if (s1.quotaChoice) return { ok: false, msg: '入门时的这份配额名分你早已有了决断，玉册上的账改不动了。' };
    if ((p.sectZhujiQuota || 0) <= 0) return { ok: false, msg: '你名下本就没有升仙令带来的筑基丹配额名额。' };
    if (mode === 'sell_ye') {
      p.sectZhujiQuota = 0;
      s1.quotaChoice = 'sell_ye'; s1.quotaOwedName = '叶姓老者的侄孙（名分承接记账）';
      // 对方先付 15 块灵石定金，余下 25 块尾款耍赖拖欠（对应第 150 章《悔诺》）
      p.spiritStone = +((p.spiritStone || 0) + 15).toFixed(2);
      s1.yeTailOwed = 25;
      // 安排百药园安稳差事 + 两垄灵田
      p.sectDuty = 'baiyao';
      if (p.rootKey === 'four' || p.rootKey === 'five') p.sectRole = '外门弟子（百药园药徒）';
      else p.sectRole = '内门弟子 · 百药园主事药徒';
      ensureBaiyaoPlots(S);
      Sref().addLifeLedger(S, p, {
        tag: '让渡筑基配额',
        text: '叶姓老者亲自登门，话里话外都是为自家侄孙的前程。几番讨价还价后，你在宗门玉册上「自愿」让出了那粒尚未兑现的筑基丹配额名分（名额转入叶姓老者侄孙账下，丹未派发故并无实物丹从背包进出）。作为交换，你换得百药园安稳主事差事与两垄专属灵田，并收下灵石定金 15 块——对方满口答应剩余 25 块尾款随后补齐。'
      });
      return { ok: true, msg: '你让出了那份未兑现的筑基丹配额名分，换得百药园差事与两垄灵田，当场落袋 15 块灵石定金。只是叶姓老者告辞时对剩下那 25 块尾款含糊其辞——往后记得留意这笔欠账。' };
    }
    if (mode === 'keep') {
      s1.quotaChoice = 'keep'; s1.yeHostile = true;
      p.sectMerit = Math.max(0, (p.sectMerit || 0) - 2);
      Sref().addLifeLedger(S, p, {
        tag: '硬保筑基配额',
        text: '面对叶姓老者和几位管事旁敲侧击的压力，你在议事厅上不软不硬地咬死了门规，坚持不肯让出属于自己的筑基丹配额名额。配额名分稳稳留在了你的名下，只是你也把管事层的几位老辈人物得罪下了，入门头几年少不得要被穿小鞋、分不到清闲肥差。'
      });
      return { ok: true, msg: '你硬顶着压力保住了玉册上的筑基丹配额名分！三年期满可去执事殿领真丹。代价是得罪了叶姓老者一脉，百药园的清闲差事短期内不会派给你了。' };
    }
    return { ok: false, msg: '未知抉择。' };
  }

  function claimYeTail(S) {
    const s1 = ensureS1(S);
    const p = pMe(S);
    if (s1.yeTailSettled || s1.yeTailOwed <= 0) return { ok: false, msg: '这笔尾款已经结清了。' };
    // 悔诺正典：没筑基上门讨只会吃闭门羹；筑基之后叶姓老者连夜把欠账补齐
    if (p.realm !== '筑基') return { ok: false, msg: '你登门开口要那 25 块灵石尾款，叶姓老者坐在堂上慢悠悠啜茶，打了几句官腔说「宗门用度紧张，容后再议」——炼丹师傅请不动、管事也不见他露面。人微言轻，这一趟算是又吃了个闭门羹。（等修为到了筑基，看他敢不敢再赖。）' };
    s1.yeTailSettled = true;
    const amt = s1.yeTailOwed; s1.yeTailOwed = 0;
    p.spiritStone = +((p.spiritStone || 0) + amt).toFixed(2);
    Sref().addLifeLedger(S, p, { tag: '讨回迟来尾款', text: '你已是筑基修士，再踏进门时，叶姓老者脸上半点往日的官腔也没了，忙不迭命人把拖欠多年的那 25 块灵石尾款如数捧出，赔着笑脸送你出门。' });
    return { ok: true, msg: '筑基修士的身份摆在那儿——叶姓老者客客气气、一分不少地把拖欠的 25 块灵石尾款补齐给了你。' };
  }

  function claimQuota(S) {
    const s1 = ensureS1(S);
    const p = pMe(S);
    if (p.location !== 'huangfeng') return { ok: false, msg: '到执事殿当面核验才能领丹。' };
    if ((p.sectZhujiQuota || 0) <= 0 || s1.quotaChoice === 'keep' && s1.quotaKeepClaimed) return { ok: false, msg: '你名下没有可兑现的筑基丹配额了。' };
    if (S.day < p.sectJoinDay + 3 * 365) return { ok: false, msg: '门规约定入门满三年方到配额兑现之期。还差 ' + Math.ceil((p.sectJoinDay + 3 * 365 - S.day) / 365) + ' 年。' };
    p.sectZhujiQuota -= 1;
    s1.quotaKeepClaimed = true;
    Sref().grantZhujiPill(S, p, 1, 'sect_grant');
    Sref().addLifeLedger(S, p, { tag: '领配额筑基丹', text: '三年期满，你在执事殿核过玉册名籍，领回了入门配额对应的筑基丹 1 粒（宗门赐丹记名入库）。' });
    return { ok: true, msg: '执事验过玉册，取出封存玉盒递给你——里面是一粒货真价实的筑基丹（已记入你的行囊与赐丹账目）。' };
  }

  // 黄枫谷宗门日常（月例、差事、马园主交公药）
  function sectDutyAction(S, kind) {
    const s1 = ensureS1(S);
    const p = pMe(S);
    if (p.sectId !== 'huangfeng') return { ok: false, msg: '你还不是黄枫谷在册弟子。' };
    if (p.location !== 'huangfeng') return { ok: false, msg: '须人在黄枫谷才能办理宗门差事。' };
    if (kind === 'stipend') {
      const left = 30 - (S.day - (s1.lastStipendDay === -99 ? S.day - 30 : s1.lastStipendDay));
      if (left > 0) return { ok: false, msg: '本月月例已经领过了，还需 ' + left + ' 天才到下一回发放日。' };
      s1.lastStipendDay = S.day;
      let ls = 1, merit = 3;
      if (p.sectDuty === 'baiyao') { ls = 1; merit = 5; }
      else if (p.sectRole && p.sectRole.indexOf('内门') >= 0) { ls = 2; merit = 2; }
      else { ls = 1; merit = 2; }
      p.spiritStone = +((p.spiritStone || 0) + ls).toFixed(2);
      p.sectMerit = (p.sectMerit || 0) + merit;
      return { ok: true, days: 1, msg: '执事房按名册发下本月月例：灵石 ' + ls + ' 块、宗门贡献 +' + merit + '。省下铜板过苦日子的滋味，比当散修时松快多了。' };
    }
    if (kind === 'work') {
      const left = 7 - (S.day - (s1.lastSectWorkDay === -99 ? S.day - 7 : s1.lastSectWorkDay));
      if (left > 0) return { ok: false, msg: '这一旬的宗门差事刚交过，歇一歇再领，还剩 ' + left + ' 天。' };
      s1.lastSectWorkDay = S.day;
      p.sectMerit = (p.sectMerit || 0) + 4;
      if (p.sectDuty === 'baiyao') { p.pharmacology = Math.min(95, (p.pharmacology || 20) + 1); }
      else { p.exp = (p.exp || 0) + 12; }
      return { ok: true, days: 3, msg: p.sectDuty === 'baiyao' ? '你在百药园修枝除草、分苗移栽忙了三日，园主记下你踏实肯干：贡献+4，辨药手艺也更精进了些。' : '你在宗门执行了三日轮值杂务（整理丹室器物、抄录玉简、洒扫庭院），得宗门贡献+4，真元也略有长进。' };
    }
    if (kind === 'ma_tribute') {
      if (p.sectDuty !== 'baiyao') return { ok: false, msg: '你不在百药园当差，无须向马园主交园例。' };
      const left = 15 - (S.day - (s1.lastMaTributeDay === -99 ? S.day - 15 : s1.lastMaTributeDay));
      if (left > 0) return { ok: false, msg: '园里这批次的份例刚交过，过几日再交，还需等 ' + left + ' 天。' };
      // 优先挑药龄最小的成株药材 2 株交差
      const herbs = (p.inv || []).map((it, idx) => ({ it, idx })).filter(x => String(x.it.id).indexOf('herb_') === 0 && (x.it.count || 0) >= 1).sort((a, b) => (a.it.ageYears || 0) - (b.it.ageYears || 0));
      const totalCount = herbs.reduce((sum, x) => sum + (x.it.count || 0), 0);
      if (totalCount < 2) return { ok: false, msg: '交园例需 2 株药材交公（优先交药龄低的，好药留给自己炼丹）。先收一茬灵田里的药苗吧。' };
      let need = 2;
      for (const h of herbs) {
        if (need <= 0) break;
        const take = Math.min(need, h.it.count || 0);
        h.it.count -= take; need -= take;
      }
      p.inv = p.inv.filter(x => (x.count || 0) > 0);
      s1.lastMaTributeDay = S.day;
      s1.maYuanzhuFavor = (s1.maYuanzhuFavor || 0) + 4;
      p.sectMerit = (p.sectMerit || 0) + 6;
      p.spiritStone = +((p.spiritStone || 0) + 1).toFixed(2);
      if (s1.maYuanzhuFavor >= 20 && !s1.maGiftGiven) {
        s1.maGiftGiven = true;
        Sref().addItem(p, 'seed_qingling', 4);
        Sref().addLifeLedger(S, p, { tag: '马园主青眼', text: '百药园马园主见你侍弄灵田勤勤恳恳、交来的园例药材炮炙干净，私下多塞给你 4 包上好的灵草种，赞你「像个真正懂花草的孩子」。' });
      }
      return { ok: true, msg: '马园主验过交公的两株药材，满意地点点头：贡献+6，照例贴补你 1 块灵石赏钱（马园主对你的好感也更深厚了）。' };
    }
    return { ok: false, msg: '没有这项宗门差事。' };
  }

  // 岳麓殿：许老典籍 / 借地肺之火炼丹火候加成（只挂现有三丹方，不开放筑基丹方）
  function yueluAction(S, kind) {
    const s1 = ensureS1(S);
    const p = pMe(S);
    if (p.sectId !== 'huangfeng') return { ok: false, msg: '岳麓殿乃黄枫谷重地，只有本门弟子可入内。' };
    if (p.location !== 'huangfeng') return { ok: false, msg: '须人在黄枫谷岳麓殿内。' };
    if (kind === 'borrow_fire') {
      // 借一次地肺之火可连炼 3 炉：收 4 灵石或 8 贡献
      if ((p.spiritStone || 0) >= 4) {
        p.spiritStone = +(p.spiritStone - 4).toFixed(2);
      } else if ((p.sectMerit || 0) >= 8) {
        p.sectMerit -= 8;
      } else {
        return { ok: false, msg: '借用一次地肺之火的「地火室」一旬炼丹权，需缴 4 块灵石，或以 8 点宗门贡献折抵。你两样都不够。' };
      }
      p._difuFireCharges = (p._difuFireCharges || 0) + 3;
      return { ok: true, days: 1, msg: '守火房的弟子收了资费，引你到地肺之火支脉的一间地火室，替你燃起赤地火炭并封好火口。接下来 3 炉丹药都能借这精纯霸道的地肺之火催炉（每炉成丹率 +12%，总上限仍按丹道铁律不超过九成三），现剩 ' + p._difuFireCharges + ' 炉有效。' };
    }
    if (kind === 'xu_read') {
      const left = 10 - (S.day - (s1.lastYueluReadDay === -99 ? S.day - 10 : s1.lastYueluReadDay));
      if (left > 0) return { ok: false, msg: '许老给你的借阅玉牌一旬才能新借一函典籍，还需再等 ' + left + ' 天。' };
      if ((p.spiritStone || 0) < 2) return { ok: false, msg: '在藏室查阅一函丹药典籍需付 2 块灵石灯油与抄录费，你灵石不足。' };
      p.spiritStone = +(p.spiritStone - 2).toFixed(2);
      s1.lastYueluReadDay = S.day;
      p.pharmacology = Math.min(95, (p.pharmacology || 20) + 3);
      p.alchSkill = Math.min(95, (p.alchSkill || 15) + 2);
      return { ok: true, days: 2, msg: '你在岳麓殿藏室泡了两日，对着满架泛黄玉简与药理图注苦苦钻研，许老偶尔从旁点一句药性相克。药理心得+3、炼丹手技+2。' };
    }
    return { ok: false, msg: '没有这项岳麓殿事务。' };
  }

  // 手工兑换贡献为灵石（10 贡献换 1 灵石）——让玩家月例贡献有用武之地
  function meritToStone(S) {
    const p = pMe(S);
    if (p.location !== 'huangfeng') return { ok: false, msg: '到执事殿贡献兑换处办理。' };
    if ((p.sectMerit || 0) < 10) return { ok: false, msg: '折兑 1 块灵石需 10 点宗门贡献，你目前贡献不足 10 点。' };
    p.sectMerit -= 10;
    p.spiritStone = +((p.spiritStone || 0) + 1).toFixed(2);
    return { ok: true, msg: '执事弟子核过你的贡献册，划去 10 点贡献，兑给你 1 块下品灵石。' };
  }


  // ==================== S2 第三幕前半：血色禁地与筑基立道（v0.9.12） ====================
  // 纯领域层铁则：本段任何函数均不自行推进世界时钟，只返回 { ok, days } 交给 UI 层统一推钟；
  // 随机一律走 FRX.Engine.rng（消耗并持久化 S.rngState），绝不使用 Math.random；
  // 筑基丹奖励只走 State.grantZhujiPill 实物入包并勾稽明账，不开新丹方、不动后台自炼储备。
  const T_BLOOD_OPEN = T_E025 - 10;
  const T_BLOOD_CLOSE = T_RETURN;
  const S2_HERB_ITEMS = { yusui: 'herb_yusui', zihou: 'herb_zihou', tianling: 'herb_tianling' };
  const S2_HERB_NAMES = { yusui: '玉髓芝', zihou: '紫猴花', tianling: '天灵果' };
  const S2_HERB_AGE = { yusui: 340, zihou: 280, tianling: 420 };
  const S2_INIT_GARDENS = { yusui: 12, zihou: 10, tianling: 8 };
  const S2_ZONES = [
    { id: 0, name: '外围林缘', desc: '参天古木与灰褐色雾瘴交织的禁地外沿，灵草丛生但品阶偏低，偶有低阶妖狼与外派游散修士出没。想活命的人，也能寻处石缝苟到第五日。', plots: { yusui: 0, zihou: 4, tianling: 3 } },
    { id: 1, name: '乌龙潭', desc: '一汪深不见底的墨色寒潭，潭边阴湿石上长满紫猴花。水雾深处彩蝶翻飞，近日更有掩月宗一位气息深不可测的白衣女修在此流连，生人勿近。', plots: { yusui: 3, zihou: 4, tianling: 0 } },
    { id: 2, name: '黄雀密林', desc: '藤蔓绞杀的幽暗密林，地上时有干涸暗红的血迹与碎裂法器残片。多支入禁队伍在此互相设伏，螳螂捕蝉、黄雀在后，步步杀机。', plots: { yusui: 3, zihou: 0, tianling: 3 } },
    { id: 3, name: '中心外围', desc: '古禁迷雾愈发浓稠，灵药古圃与守护妖兽环伺。各派精锐在此争抢高年份灵草，上月刚有弟子远远望见巨剑门一个赤脚剑痴在林中追人。', plots: { yusui: 4, zihou: 2, tianling: 2 } },
    { id: 4, name: '石殿深处', desc: '掩映在断壁残垣后的上古石殿，殿门残存灵纹，深处隐隐传来兽吼与灵泉轰鸣。这里通往中心秘藏，也是各派幸存者五日后汇集的出口方向。', plots: { yusui: 2, zihou: 0, tianling: 0 } }
  ];
  const S2_GUARDS = {
    zihou: { name: '玄纹妖蛛', layer: 8, hp: 155, mp: 50, sense: 24, silver: 12, ls: 6, desc: '盘踞药圃的炼气八层妖蛛，口吐腥臭蛛丝' },
    tianling: { name: '青背猿妖', layer: 9, hp: 178, mp: 55, sense: 22, silver: 15, ls: 8, desc: '守着挂果灵树的炼气九层猿妖，力大无穷' },
    yusui: { name: '守圃碧鳞蟒', layer: 10, hp: 205, mp: 62, sense: 28, silver: 20, ls: 12, desc: '盘在芝田旁的炼气十层毒蟒，鳞片如铁' }
  };

  function ensureS2(S) {
    const c = ensureCanonWorld(S);
    if (!c.s2 || typeof c.s2 !== 'object') {
      c.s2 = {
        plots: JSON.parse(JSON.stringify(S2_ZONES.reduce((acc, z) => { acc[z.id] = Object.assign({}, z.plots); return acc; }, {}))),
        initialTotals: Object.assign({}, S2_INIT_GARDENS),
        registered: false, regType: null, regDay: null,
        inTrial: false, exited: false, diedInTrial: false, enteredEver: false,
        entryDay: 0, exitDay: null, hoursLeft: 120, zone: 0,
        trialNote: '', activeCombat: null, clearedPlots: {}, fleeCooldownUntil: 0,
        fengyueDone: false, fengyueKilledBy: null, fengyueStyle: null,
        nangongDone: false, nangongMode: null,
        lieyangStep: 0, lieyangMode: null, lieyangGiftGiven: false,
        mojiaoDone: false, mojiaoLootDone: false, poolDone: false,
        checkoutDone: false, exitHerbSubmitted: 0, privateKept: null,
        meritPillRedeemed: false, liMeetingDone: null, liPillGiven: false,
        lastStudyDay: -999, thunderBought: 0, wangchenBought: 0,
        wuxueFirstDay: null, wuxueNoticed: false
      };
    } else if (!c.s2.plots) {
      c.s2.plots = S2_ZONES.reduce((acc, z) => { acc[z.id] = Object.assign({}, z.plots); return acc; }, {});
      c.s2.initialTotals = Object.assign({}, S2_INIT_GARDENS);
    }
    return c.s2;
  }

  function bloodWindowInfo(S) {
    const s2 = ensureS2(S);
    if (s2.exited || S.day >= T_BLOOD_CLOSE) return { open: false, label: '本届试炼已经闭禁，古禁随即封禁六十年。凡错过本届者，此后约六十年内再无缘踏入血色禁地。' };
    if (S.day < T_BLOOD_OPEN) return { open: false, label: '距本届血色禁地开禁尚有一段时日（约越历 ' + Sref().yearNumOfDay(T_E025) + ' 年开禁）。门中弟子正抓紧最后时日苦修、积攒符箓法器。' };
    return { open: true, label: '本届古禁衰弱期已至：七派结丹长老在指定山口合力破禁，开启为期五天的入禁窗口。五日期满古禁重闭，下一次开启便是六十年之后！' };
  }

  function holdsReturn(S) {
    const s2 = ensureS2(S);
    return !!(s2.inTrial && !s2.exited);
  }

  function _s2Ledger(S, p, tag, text) {
    // addLifeLedger 默认 mirror=true 已写入一条带【tag】的手札日志，不再重复 addLifeLog 造成双份日志
    try { if (Sref().addLifeLedger) Sref().addLifeLedger(S, p, { tag, text }); } catch (e) {}
  }

  function _spendS2Hours(s2, h) {
    const beforeW = Math.floor((120 - Math.max(0, s2.hoursLeft)) / 24);
    s2.hoursLeft = Math.max(0, Math.round(s2.hoursLeft - h));
    const afterW = Math.floor((120 - s2.hoursLeft) / 24);
    return Math.max(0, afterW - beforeW);
  }

  function _cleanupS2Temps(S) {
    if (S.stage) return;
    // 仅清未入场/未入土的死活临时演员中仍在世的空跑演员；死者保留供搜检与坟茔账目引用，不做超范围删尸
    Object.keys(S.people || {}).forEach(uid => {
      const q = S.people[uid];
      if (q && q._isS2Temp && !q.dead) delete S.people[uid];
    });
  }

  function _s2FinishExit(S, msg, exitDayOverride) {
    const s2 = ensureS2(S);
    const p = pMe(S);
    s2.inTrial = false;
    s2.exited = true;
    s2.activeCombat = null;
    s2.registered = false;
    s2.exitDay = exitDayOverride != null ? exitDayOverride : S.day;
    s2.trialNote = msg;
    if (p && !p.dead) {
      p.location = 'huangfeng';
      if (s2.lieyangStep === 2) { s2.lieyangStep = 3; s2.lieyangMode = s2.lieyangMode || 'parted_in_exit'; }
      _s2Ledger(S, p, '血色禁地归来', '你活着走出了血色禁地五天生死关。' + msg);
    }
    _cleanupS2Temps(S);
  }

  // 物化禁地临时对手（不预进 S.people；只在玩家真正出手那一刻创建，属性与携带实物固定，绝不双发）
  function _s2MaterializeFoe(S, uid, spec) {
    let lp = S.people[uid];
    if (lp && !lp.dead) return lp;
    lp = {
      uid, name: spec.name, role: spec.role || '血色禁地·入禁修士',
      realm: '炼气', layer: spec.layer, subStage: spec.layer >= 11 ? '后期' : (spec.layer >= 8 ? '中期' : '初期'), knownLayer: spec.layer, exp: 0,
      rootKey: spec.rootKey || 'metal', hp: spec.hp, maxHp: spec.hp, mp: spec.mp, maxMp: spec.mp, spiritSense: spec.sense || 26,
      silver: spec.silver || 0, spiritStone: spec.ls || 0,
      inv: (spec.inv || []).map(it => Object.assign({}, it)),
      personality: spec.personality || { riskAversion: 45, greed: 85, pride: 80, loyalty: 15 },
      location: 'huangfeng', dead: false, _isS2Temp: true,
      rel: { affinity: -20, trust: 0 }
    };
    if (spec.burnBag) lp._s2BurnBag = true;
    S.people[uid] = lp;
    return lp;
  }

  function _s2StartFight(S, uid, spec, meta, title, intro) {
    if (S.stage) return { ok: false, msg: '你手头正有一场未了之事，先收拾干净再作打算。' };
    _s2MaterializeFoe(S, uid, spec);
    const s2 = ensureS2(S);
    s2.activeCombat = Object.assign({ uid }, meta || {});
    const st = FRX.Stages.Combat.startCombat(S, uid, {
      title, art: 'valley_open', intent: 'kill', blocked: true, chaos: false, safeNode: 'huangfeng', intro
    });
    if (!st || st.ok === false) {
      s2.activeCombat = null;
      const lp = S.people[uid];
      if (lp && !lp.dead) delete S.people[uid];
      return { ok: false, msg: (st && st.msg) || '眼下无法开战。' };
    }
    return { ok: true, combat: true, days: 0, msg: title + '——刀兵已见红，生死各凭本事！' };
  }

  // 斗法/离场状态同步（不开新面板，由页签渲染与每日 tick 调用）
  function syncS2Trial(S) {
    const s2 = ensureS2(S);
    const p = pMe(S);
    if (p && (p.dead || S.pendingRebirth)) {
      if (s2.inTrial || s2.activeCombat) {
        s2.inTrial = false; s2.exited = false; s2.diedInTrial = true; s2.registered = false;
        s2.activeCombat = null;
        _cleanupS2Temps(S);
      }
      return s2;
    }
    const ac = s2.activeCombat;
    if (ac && !S.stage) {
      const foe = S.people[ac.uid];
      s2.activeCombat = null;
      if (foe && foe.dead) {
        if (ac.plotKey) s2.clearedPlots[ac.plotKey] = true;
        if (ac.kind === 'fengyue') { s2.fengyueDone = true; s2.fengyueKilledBy = s2.fengyueKilledBy || 'precise'; }
        if (ac.kind === 'lieyang') { if (s2.lieyangStep < 2) s2.lieyangStep = 2; }
        if (ac.kind === 'mojiao') s2.mojiaoDone = true;
        if (ac.kind === 'guard') s2.clearedPlots[ac.plotKey] = true;
        s2.trialNote = foe.name + '已倒在你的剑下。留在尸身上的遗物须当场搜检拿取——若方才只拿了明面腰包，暗袋里可还剩着要紧物件。';
      } else {
        // 玩家抽身遁走：退回本区隐蔽处，付出少量气血代价，对手仍活着且存货不变
        p.hp = Math.max(1, (p.hp || 10) - 6);
        s2.fleeCooldownUntil = Math.max(s2.fleeCooldownUntil || 0, (s2.hoursLeft || 0) - 8);
        s2.trialNote = '你且战且退、借着古木浓雾甩脱了对手，左躲右闪间肩头被法器余波擦去一块皮肉（气血 -6）。对方没死，这一处古圃守卫也没有解除。';
      }
    }
    if (s2.inTrial && (s2.hoursLeft <= 0 || S.day >= s2.entryDay + 5)) {
      _s2FinishExit(S, '古禁五日期满，山口淡金色光幕重新开启。一股不容抗拒的排斥之力裹着稀稀落落的幸存弟子卷出禁地，你回头望去，那光门已在身后缓缓闭合。');
    }
    if (!s2.inTrial && !s2.exited) _cleanupS2Temps(S);
    return s2;
  }

  function s2Daily(S) {
    const s2 = ensureS2(S);
    syncS2Trial(S);
    const p = pMe(S);
    if (!p || p.dead) return;
    // 乌靴名物被认出的江湖风险（一次性低概率风声，不机械罚款）
    if (!s2.wuxueNoticed && Sref().countItem(p, 'item_wuxue') > 0) {
      if (s2.wuxueFirstDay == null) s2.wuxueFirstDay = S.day;
      if (S.day - s2.wuxueFirstDay >= 12 && rndChance(S, 0.18)) {
        s2.wuxueNoticed = true;
        pushRumorForPlayer(S, '【坊间低语】你在坊市茶棚歇脚时，邻桌一个天阙堡出身的修士盯着你的乌靴看了许久，转头跟同伴低声嘀咕：「这妖兽皮靴的针脚样式……倒像当年封师兄常穿的那双。」你心里一凛，面上不动声色——有些战利品，穿在身上是要担名头的。', 'huangfeng');
      }
    }
  }

  function _s2RegCheck(S, kind) {
    const s2 = ensureS2(S);
    const p = pMe(S);
    const w = bloodWindowInfo(S);
    if (p.dead || S.pendingRebirth) return { ok: false, msg: '人已不在世。' };
    if (s2.inTrial) return { ok: false, msg: '你已经身在禁地之中了。' };
    if (s2.exited) return { ok: false, msg: '你已从本届血色禁地归来，不可再入；古禁闭禁后将封存六十年。' };
    if (p.realm !== '炼气') return { ok: false, msg: '血色禁地古禁铁律只容炼气期弟子踏入，筑基以上修士受古禁气机排斥、强闯必遭反噬。' };
    if (p.location !== 'huangfeng') return { ok: false, msg: '入禁集结与名额引保都在黄枫谷山口办理——须先亲至黄枫谷。' };
    if (!w.open) return { ok: false, msg: '不在入禁窗口期：' + w.label };
    if (kind === 'sect_direct' || kind === 'sect_sub') {
      if (p.sectId !== 'huangfeng') return { ok: false, msg: '这一条是黄枫谷在册弟子名籍门路，非本门弟子不可冒领。' };
      if (kind === 'sect_direct' && p.layer < 10) return { ok: false, msg: '炼气十层以上方可直接核入正额；你眼下还差些火候，可走贡献争取替补名额。' };
      if (kind === 'sect_sub' && p.layer >= 10) return { ok: false, msg: '你已有炼气十层修为，直接领正额名额便是，不必花贡献挤替补。' };
    }
    if (kind === 'rogue_sub' && p.sectId === 'huangfeng') return { ok: false, msg: '你是黄枫谷在册弟子，按门内玉册领名额，不用去花散修替补的灵石冤枉钱。' };
    return { ok: true };
  }

  function registerTrial(S, kind) {
    const chk = _s2RegCheck(S, kind);
    if (!chk.ok) return chk;
    const s2 = ensureS2(S);
    const p = pMe(S);
    if (s2.registered) return { ok: false, msg: '你的名字已经报上去了，且安心等着入禁便是，不必重复报领。' };
    if (kind === 'sect_direct') {
      s2.registered = true; s2.regType = 'sect_direct'; s2.regDay = S.day;
      return { ok: true, days: 0, msg: '执事翻验玉册，确认你炼气' + p.layer + '层的修为后，在正额名册上勾下你的名字，递来一面刻着「血」字的青色令牌。收好此牌，开禁之日凭牌入禁。' };
    }
    if (kind === 'sect_sub') {
      if ((p.sectMerit || 0) < 15) return { ok: false, msg: '以贡献争取低层替补名额需 15 点宗门贡献，你眼下只有 ' + (p.sectMerit || 0) + ' 点——先做几趟轮值或交些灵药凑够贡献再来。' };
      p.sectMerit -= 15;
      s2.registered = true; s2.regType = 'sect_sub'; s2.regDay = S.day;
      return { ok: true, days: 1, msg: '你拿出 15 点宗门贡献打点执事房的排序管事，总算在替补候补册上挂上了号。不过候补终究是候补：正式开禁那天若正额有人临时加塞，仍有一成半概率轮不到你（未争到会退回 8 点贡献）。' };
    }
    if (kind === 'rogue_sub') {
      if ((p.spiritStone || 0) < 60) return { ok: false, msg: '散修想托门路买一张外姓替补引荐帖，里外打点至少要 60 块灵石——你囊中灵石不够。' };
      p.spiritStone = +((p.spiritStone - 60).toFixed(2));
      s2.registered = true; s2.regType = 'rogue_sub'; s2.regDay = S.day;
      return { ok: true, days: 1, msg: '你咬牙掏出 60 块灵石，托一位相熟的外姓执事弟子弄来一纸替补引荐帖。对方收钱时笑得热络，话里却也留了余地：「到了山口若有大人物塞自己人进来，老哥我可不敢硬顶——真被顶了，也只退得回你 40 块灵石。」' };
    }
    return { ok: false, msg: '没有这条入禁门路。' };
  }

  function cancelRegister(S) {
    const s2 = ensureS2(S);
    if (!s2.registered || s2.inTrial) return { ok: false, msg: '眼下没有可撤下的候补报名。' };
    s2.registered = false; s2.regType = null; s2.regDay = null;
    return { ok: true, days: 0, msg: '你去执事房撤回了报名牌子，决定不蹚这一趟浑水。性命是自己的，何时想拼再作打算。' };
  }

  function enterTrial(S, opts) {
    opts = opts || {};
    const s2 = ensureS2(S);
    const p = pMe(S);
    const chk = _s2RegCheck(S, s2.regType || 'sect_direct');
    if (!chk.ok) return chk;
    if (!s2.registered) return { ok: false, msg: '你还没报名领到入禁令牌或引荐帖，山口执事不会放你进去。' };
    if (s2.regType === 'rogue_sub') {
      if (typeof opts.forceBumped === 'boolean' ? opts.forceBumped : rndChance(S, 0.20)) {
        s2.registered = false; s2.regType = null;
        p.spiritStone = +((p.spiritStone || 0) + 40).toFixed(2);
        return { ok: false, bumped: true, days: 0, msg: '临到禁地山口集结，一名内门管事带着自家侄辈弟子径直走来，一句话便顶掉了你的替补名位！引你去的外姓执事搓着手赔笑，塞回你 40 块灵石便转身迎了上去。你捏着失而复得却贬值的灵石站在山风里，第一次真切尝到没根脚的滋味。' };
      }
    }
    if (s2.regType === 'sect_sub') {
      if (typeof opts.forceSubFail === 'boolean' ? opts.forceSubFail : rndChance(S, 0.15)) {
        s2.registered = false; s2.regType = null;
        p.sectMerit = (p.sectMerit || 0) + 8;
        return { ok: false, subFailed: true, days: 0, msg: '破禁光幕前执事唱名，前头临时补进了两名执事长老的记名晚辈，唱到最后偏偏跳过了你的名字——你差半步没能挤进正额！管事执事还算讲点规矩，当场退回你 8 点贡献让你下次再试。' };
      }
    }
    s2.inTrial = true; s2.exited = false; s2.diedInTrial = false; s2.enteredEver = true;
    s2.registered = false; s2.entryDay = S.day; s2.hoursLeft = 120; s2.zone = 0; s2.fleeCooldownUntil = 0;
    s2.activeCombat = null; s2.trialNote = '你攥紧禁牌跨过淡金色古禁光幕——刹那间天旋地转，再睁眼已身处一片陌生的原始古林。古禁五日一启，五日内外间隔绝，任何传讯与救援都递不进来。';
    _s2Ledger(S, p, '踏入血色禁地', '你凭入禁名位踏入血色禁地。五日之内古禁封闭、出口不开，外界师门再强也插不进手——要么采得灵药活着出去，要么把命留在古林深处。');
    return { ok: true, days: 0, entered: true, msg: s2.trialNote };
  }

  function buyS2Prep(S, id) {
    const s2 = ensureS2(S);
    const p = pMe(S);
    if (p.dead || s2.inTrial || p.location !== 'huangfeng') return { ok: false, msg: '筹备行头须人在黄枫谷且未入禁地时办理。' };
    if (S.day >= T_BLOOD_CLOSE) return { ok: false, msg: '本届血色禁地已经闭禁封门，坊市私下渠道的货源行情早已散去。' };
    if (id === 'item_tianleizi') {
      if (s2.thunderBought >= 2) return { ok: false, msg: '那私货贩子渠道里拢共只弄到两颗天雷子，早都卖给你了，再没有第三颗。' };
      if ((p.spiritStone || 0) < 45) return { ok: false, msg: '天雷子乃蕴含雷霆杀机的歹毒暗器，一颗要价 45 块灵石——你灵石不够。' };
      p.spiritStone = +(p.spiritStone - 45).toFixed(2); s2.thunderBought += 1;
      Sref().addItem(p, 'item_tianleizi', 1);
      return { ok: true, days: 0, msg: '那走南闯北的私货贩子从贴肉暗袋里摸出一枚龙眼大小、刻着细密雷纹的乌珠，压低声音道：「真人面前不说假，这东西一响，连天阙堡高层的储物袋都护不住！」你已收入囊中。' };
    }
    if (id === 'item_wangchen') {
      if (s2.wangchenBought >= 2) return { ok: false, msg: '医修渠道这两份麻沸针药包已尽数卖予你，不再多配。' };
      if ((p.spiritStone || 0) < 8) return { ok: false, msg: '这包医家秘传针药要价 8 块灵石，你灵石不足。' };
      p.spiritStone = +(p.spiritStone - 8).toFixed(2); s2.wangchenBought += 1;
      Sref().addItem(p, 'item_wangchen', 1);
      return { ok: true, days: 0, msg: '你从一位游方医修手里私下购得一包秘制针药：七根细如牛毛的银针并一枚蜡封药丸，可封人半日短暂记忆而不伤神智根基。贴身收好备用。' };
    }
    return { ok: false, msg: '此处没有这件货品。' };
  }

  function _s2PlotKey(zoneIdx, herbKey) { return 'z' + zoneIdx + '_' + herbKey; }

  function plotInfo(S, zoneIdx, herbKey) {
    const s2 = ensureS2(S);
    const zIdx = zoneIdx == null ? s2.zone : zoneIdx;
    const stock = (s2.plots[zIdx] && s2.plots[zIdx][herbKey]) || 0;
    const pKey = _s2PlotKey(zIdx, herbKey);
    return { stock, cleared: !!s2.clearedPlots[pKey], pKey, guard: S2_GUARDS[herbKey], itemId: S2_HERB_ITEMS[herbKey], name: S2_HERB_NAMES[herbKey] };
  }

  function harvestPlot(S, herbKey, mode) {
    const s2 = ensureS2(S);
    const p = pMe(S);
    if (!s2.inTrial) return { ok: false, msg: '你不在禁地之中。' };
    if (p.dead || S.stage) return { ok: false, msg: '眼下腾不出手采药。' };
    const info = plotInfo(S, s2.zone, herbKey);
    if (!info.stock || info.stock <= 0) return { ok: false, msg: '这一处' + info.name + '古圃已被采空了——禁地灵药采一份少一份，不会凭空再长出来。' };

    // 守卫已除或玩家此前已吓退：直接采 1 份（耗 6 时辰）
    if (info.cleared) {
      const days = _spendS2Hours(s2, 6);
      s2.plots[s2.zone][herbKey] -= 1;
      Sref().addItem(p, info.itemId, 1, { ageYears: S2_HERB_AGE[herbKey] });
      return { ok: true, days, got: 1, msg: '守圃的威胁已除，你稳稳当当采下一株' + info.name + '收进玉盒。此古圃这一味灵药还余 ' + s2.plots[s2.zone][herbKey] + ' 份。' };
    }

    if (mode === 'sneak') {
      const wrapBonus = S1.concealmentLevel(S) > 0 ? 0.22 : 0;
      const pSneak = Math.min(0.86, 0.38 + (p.layer || 1) * 0.02 + wrapBonus);
      const days = _spendS2Hours(s2, 6);
      if (optsChance(S, pSneak)) {
        s2.plots[s2.zone][herbKey] -= 1;
        Sref().addItem(p, info.itemId, 1, { ageYears: S2_HERB_AGE[herbKey] });
        return { ok: true, days, got: 1, mode: 'sneak', msg: '你屏住呼吸绕开' + info.guard.name + '的视线死角，借着古藤阴影贴近药圃，快如狸猫地掠走一份' + info.name + '！它兀自未觉，你也凭这份谨慎在禁地里多活了一分。' };
      }
      // 失败：惊动守卫——一部分遭突袭缠住进入斗法，一部分受伤滚落坡下逃生
      if (rndChance(S, 0.5)) {
        p.hp = Math.max(1, (p.hp || 20) - 14);
        const r = _s2StartFight(S, 'npc_s2_guard_' + info.pKey, {
          name: info.guard.name, layer: info.guard.layer, hp: info.guard.hp, mp: info.guard.mp, sense: info.guard.sense, silver: info.guard.silver, ls: info.guard.ls,
          inv: [{ id: 'herb_qingling', count: 2 }], role: '血色禁地 · 守圃妖兽'
        }, { kind: 'guard', plotKey: info.pKey, herbKey, zone: s2.zone }, '惊动守圃妖兽 · ' + info.name, '咔嚓一声，你脚下踩断一根枯枝！' + info.guard.name + '猛然昂起头颅，凶光毕露地朝你扑杀过来——隐匿暴露了！');
        if (r && r.combat) r.msg = '隐匿暴露，你闪避不及擦伤了手臂（气血 -14），' + info.guard.name + '已封死退路扑杀上来！';
        return r.ok ? r : { ok: false, msg: '你失手惊动了守卫，幸而身法够快滚下坡去，才没被它追上。' };
      }
      p.hp = Math.max(1, (p.hp || 20) - 18);
      return { ok: true, days, got: 0, mode: 'sneak_fail', msg: '你刚摸到药圃边缘便被' + info.guard.name + '察觉！腥风扑面，你忙不迭连滚带爬地逃下山坳，胳膊被碎石和藤蔓划得鲜血淋漓（气血 -18），灵药却没采到。' };
    }

    if (mode === 'scare') {
      const hasArt = Sref().countItem(p, 'item_feijian') > 0;
      const pScare = Math.max(0.18, Math.min(0.78, 0.34 + ((p.layer || 1) - info.guard.layer) * 0.07 + (hasArt ? 0.15 : 0)));
      if (rndChance(S, pScare)) {
        const days = _spendS2Hours(s2, 4);
        s2.clearedPlots[info.pKey] = true;
        s2.plots[s2.zone][herbKey] -= 1;
        Sref().addItem(p, info.itemId, 1, { ageYears: S2_HERB_AGE[herbKey] });
        return { ok: true, days, got: 1, mode: 'scare', msg: '你祭起法器灵光大放、口中发出一声震慑低喝，凌厉杀气直压得' + info.guard.name + '连连后退！它盯着你看了半晌，终于不甘地夹尾退入深林——这一片古圃彻底归你了，顺手便采下一份' + info.name + '。' };
      }
      p.hp = Math.max(1, (p.hp || 20) - 8);
      return _s2StartFight(S, 'npc_s2_guard_' + info.pKey, {
        name: info.guard.name, layer: info.guard.layer, hp: info.guard.hp, mp: info.guard.mp, sense: info.guard.sense, silver: info.guard.silver, ls: info.guard.ls,
        inv: [{ id: 'herb_qingling', count: 2 }], role: '血色禁地 · 守圃妖兽'
      }, { kind: 'guard', plotKey: info.pKey, herbKey, zone: s2.zone }, '逼退未成反遭扑杀 · ' + info.guard.name, '你厉声喝令、法器寒光直指对方眉心——谁知这孽畜凶性大发，不但不退，反而红着眼睛猛扑上来！');
    }

    // mode === 'fight' 或默认硬打
    return _s2StartFight(S, 'npc_s2_guard_' + info.pKey, {
      name: info.guard.name, layer: info.guard.layer, hp: info.guard.hp, mp: info.guard.mp, sense: info.guard.sense, silver: info.guard.silver, ls: info.guard.ls,
      inv: [{ id: 'herb_qingling', count: 2 }, { id: 'talisman_huodan', count: 1 }], role: '血色禁地 · 守圃妖兽'
    }, { kind: 'guard', plotKey: info.pKey, herbKey, zone: s2.zone }, '古圃硬战 · ' + info.name, '面对挡在' + info.name + '古圃前的' + info.guard.name + '，你选择正面拔剑——禁地里的道理从来简单：谁的拳头硬，灵药就是谁的！');
  }

  function optsChance(S, p) { return rndChance(S, Math.max(0, Math.min(1, p))); }

  function moveZone(S, targetZone, opts) {
    opts = opts || {};
    const s2 = ensureS2(S);
    const p = pMe(S);
    if (!s2.inTrial) return { ok: false, msg: '你不在血色禁地里。' };
    const tz = Number(targetZone);
    if (!(tz >= 0 && tz < S2_ZONES.length)) return { ok: false, msg: '没有这片去处。' };
    if (tz === s2.zone) return { ok: false, msg: '你眼下就在「' + S2_ZONES[tz].name + '」。' };
    const isRetreat = tz === 0 && s2.zone > 1;
    if (Math.abs(tz - s2.zone) !== 1 && !isRetreat) return { ok: false, msg: '古林瘴气纵横、路径错综复杂，一次只能沿相邻林地推进（或选择直接撤回外围林缘潜伏）。' };
    const hCost = isRetreat ? (Math.abs(s2.zone - tz) * 4 + 4) : 6;
    const days = _spendS2Hours(s2, hCost);
    s2.zone = tz;
    // 途中遭遇游散劫杀修士的明牌风险（进入新区时小概率掠影遭遇，高危区概率略高；提供明确预提示）
    let ambushMsg = '';
    if (!opts.noAmbush && tz >= 2 && s2.hoursLeft > 0 && rndChance(S, tz === 2 ? 0.14 : 0.18)) {
      const r = _s2StartFight(S, 'npc_s2_roamer_' + s2.entryDay + '_' + tz, {
        name: tz === 2 ? '伏路截杀的灰袍修士' : '中心林缘的劫药恶客', role: '血色禁地 · 游散劫杀修士',
        layer: tz === 2 ? 10 : 11, hp: tz === 2 ? 195 : 220, mp: 76, sense: 28, silver: 20, ls: 16,
        inv: [{ id: 'talisman_huodan', count: 2 }, { id: 'pill_huanglong', count: 2 }], personality: { riskAversion: 30, greed: 92, pride: 60, loyalty: 10 }
      }, { kind: 'roamer', plotKey: null, zone: tz }, '密林遭遇劫杀 · ' + S2_ZONES[tz].name, '你刚穿过一片藤蔓低垂的林道，斜刺里忽然飞出一道乌光打在你脚前三寸——一名满脸横肉的修士从树后转出来，狞笑道：“把储物袋留下，饶你全尸！”');
      if (r && r.combat) { r.ambushed = true; return r; }
      ambushMsg = '途中你隐约察觉有人跟踪，连忙改道甩开，未让对方截住。';
    }
    return { ok: true, days, zone: tz, msg: (ambushMsg || '') + '你一路低伏身形穿过密林，来到「' + S2_ZONES[tz].name + '」（耗时 ' + hCost + ' 个时辰）。' + S2_ZONES[tz].desc };
  }

  function hideRest(S) {
    const s2 = ensureS2(S);
    const p = pMe(S);
    if (!s2.inTrial) return { ok: false, msg: '你不在禁地内。' };
    const days = _spendS2Hours(s2, 24);
    p.hp = Math.min(p.maxHp || 100, (p.hp || 20) + Math.round((p.maxHp || 100) * 0.3));
    p.mp = Math.min(p.maxMp || 60, (p.mp || 0) + 45);
    if (s2.zone >= 2 && rndChance(S, 0.12)) {
      p.hp = Math.max(1, (p.hp || 20) - 20);
      s2.trialNote = '蛰伏也不太平：半夜有两拨外派弟子在附近厮杀，一道流矢般的剑气削过你的藏身灌木，在你肋下划开一道血口（回气之后仍净损气血，需另觅稳处）。';
      return { ok: true, days, msg: s2.trialNote };
    }
    s2.trialNote = '你寻了处背风隐蔽的树洞收敛气息，吞服清水、运功调息了一整日，伤势与真元都恢复了大半。';
    return { ok: true, days, msg: s2.trialNote + '（距古禁五日期满出口重开，尚余约 ' + Math.round(s2.hoursLeft) + ' 个时辰）' };
  }

  function restToExit(S) {
    const s2 = ensureS2(S);
    if (!s2.inTrial) return { ok: false, msg: '你不在禁地内。' };
    const targetDay = s2.entryDay + 5;
    const days = Math.max(0, targetDay - S.day);
    s2.hoursLeft = 0;
    _s2FinishExit(S, '你敛息藏进外围林缘一处干裂石穴，用碎布堵好洞口，靠干粮与清水硬生生熬过剩余时日。第五日暮鼓般的嗡鸣从古禁上空传来——山口光幕准时重开，你混在寥寥几名面色仓皇的幸存弟子中走出了禁地。', targetDay);
    return { ok: true, days, exited: true, msg: s2.trialNote };
  }

  function nangongChoose(S, mode) {
    const s2 = ensureS2(S);
    const p = pMe(S);
    if (!s2.inTrial || s2.zone !== 1) return { ok: false, msg: '须身在乌龙潭才能遇见这一幕。' };
    if (s2.nangongDone) return { ok: false, msg: '乌龙潭畔那场风波已经过去，那道白色身影早已不知去向。' };
    if (mode === 'retreat') {
      const days = _spendS2Hours(s2, 4);
      s2.nangongDone = true; s2.nangongMode = 'retreat';
      return { ok: true, days, msg: '你立刻垂下眼敛息后退，连呼吸都放得极轻——那名掩月宗白衣女子并未回头，只漫不经心地抬了抬指尖，一缕极细的银丝便没入潭心深处。你顺着原路悄无声息退出三里地，后背冷汗已湿透了衣衫。在绝对实力面前，不贪心才是最大的本事。' };
    }
    if (mode === 'steal') {
      const wrapBonus = S1.concealmentLevel(S) > 0 ? 0.12 : 0;
      const pOk = Math.min(0.32, 0.14 + wrapBonus);
      const days = _spendS2Hours(s2, 4);
      s2.nangongDone = true;
      if (rndChance(S, pOk)) {
        s2.nangongMode = 'steal_ok';
        Sref().addItem(p, 'herb_zihou', 1, { ageYears: 300 });
        p.hp = Math.max(1, (p.hp || 20) - 30);
        return { ok: true, days, mode: 'steal_ok', msg: '你趁她神识全系于潭心宝光的一瞬，贴着湿滑岩壁掠到潭畔偏角采下一株紫猴花——可她眼角余光只微微一瞥，一根肉眼难辨的透明丝线便隔空抽在你的护体真气上！护体罩应声而碎，你被震得倒飞出去撞断一棵小树（气血 -30）。她似乎懒得追击，冷哼一声便不再理会。你连滚带爬地逃了，手里死死攥着那株花。' };
      }
      s2.nangongMode = 'steal_fail';
      p.hp = Math.max(1, Math.round((p.maxHp || 100) * 0.24));
      const lostLS = Math.min(Math.floor(p.spiritStone || 0), 12);
      if (lostLS > 0) { p.spiritStone = +((p.spiritStone - lostLS).toFixed(2)); }
      return { ok: true, days, mode: 'steal_fail', msg: '你的手刚伸向潭边宝光，四周空气骤然冷得像要结冰！无数根透明丝线不知从何处同时收紧，刹那间便将你四肢缠裹成了一个动弹不得的茧，一缕冰寒真气顺着指尖直冲心脉——那女子这才缓缓侧目，语气淡得像冰：“蝼蚁之辈，也敢觊觎我的东西。”她指尖轻轻一抖，你被巨力抛飞出数十丈外，重重砸在乱石堆里，意识几近溃散（气血跌至极低位' + (lostLS ? '，散落的灵石也遗失了 ' + lostLS + ' 块' : '') + '）。你连她的衣角都没碰到，更遑论伤及她分毫。' };
    }
    return { ok: false, msg: '未知的选择。' };
  }

  function _s2FengyueInv() {
    return [
      { id: 'item_wuxue', count: 1, fireproof: true },
      { id: 'fubao_fengyue', count: 1, energyPool: 100, fireproof: true },
      { id: 'item_feijian', count: 1 },
      { id: 'talisman_huodan', count: 3 },
      { id: 'pill_huanglong', count: 4 }
    ];
  }

  function fengyueChoose(S, mode, opts) {
    opts = opts || {};
    const s2 = ensureS2(S);
    const p = pMe(S);
    if (!s2.inTrial || s2.zone !== 2) return { ok: false, msg: '须身入黄雀密林才能遇上这道伏杀局。' };
    if (s2.fengyueDone) return { ok: false, msg: '封岳这一段恩怨已在此地了结，林中只剩被翻乱的枯叶。' };
    if (mode === 'avoid') {
      const days = _spendS2Hours(s2, 6);
      s2.fengyueDone = true; s2.fengyueKilledBy = 'avoided';
      s2.trialNote = '你看破黄雀套娃、早早绕开死地：封岳那一伙人的杀局落空了，骂骂咧咧地去了别处。你不贪他身上的宝，他也没留下你的命。';
      return { ok: true, days, msg: s2.trialNote };
    }
    if (mode === 'thunder') {
      if (Sref().countItem(p, 'item_tianleizi') < 1) return { ok: false, msg: '你行囊里没有天雷子——想靠一记雷霆轰杀干净利落，须提前备好天雷子实物。' };
      Sref().removeItem(p, 'item_tianleizi', 1);
      const days = _spendS2Hours(s2, 2);
      const okHit = opts.forceThunderFail ? false : (opts.forceThunderHit ? true : rndChance(S, 0.92));
      if (okHit) {
        s2.fengyueDone = true; s2.fengyueKilledBy = 'thunder'; s2.fengyueStyle = 'thunder';
        // 第190章铁则：人带储物袋一齐化为灰烬，只有贴身妖兽皮乌靴与死后恢复成符箓形态的符宝留在焦灰里
        Sref().addItem(p, 'item_wuxue', 1);
        Sref().addItem(p, 'fubao_fengyue', 1, { energyPool: 100 });
        _s2Ledger(S, p, '天雷轰杀封岳', '你以一枚天雷子将天阙堡封岳轰杀——雷火之威将他连人带储物袋、法器丹瓶尽数化为灰烬，焦土中唯独贴身穿着的妖兽皮乌靴与恢复成符箓形态的符宝留存下来，被你当场拾走。');
        return { ok: true, days, mode: 'thunder_kill', msg: '你佯作慌乱后退，指间夹着的乌雷珠骤然脱手！一道丈许紫白雷蟒轰然劈落，封岳脸上的狞笑甚至没来得及收住——“轰隆”一声巨响，烈焰夹杂着雷弧吞没了方圆数丈！待烟尘散尽，原地只剩一个焦黑土坑：他随身携带的储物袋、灵石、丹瓶与法器在雷火里烧得干干净净，唯有贴身穿的那双妖兽皮乌靴和一张在他气绝后恢复成符箓形态的符宝完好地躺在灰里。你迅速收好这两件东西，头也不回地掠入密林深处。' };
      }
      // 失手：他祭出护身玉符挡下致命雷弧，储物袋仍在雷火外围被烧毁，人带重伤狂怒反扑
      const r = _s2StartFight(S, 'npc_s2_fengyue', {
        name: '封岳', role: '天阙堡弟子 · 炼气十二层', layer: 12, hp: 150, mp: 60, sense: 32, ls: 0, silver: 0,
        inv: _s2FengyueInv().filter(x => x.id === 'item_wuxue' || x.id === 'fubao_fengyue'),
        burnBag: true, personality: { riskAversion: 15, greed: 95, pride: 95, loyalty: 10 }
      }, { kind: 'fengyue', zone: 2, key: 'fengyue' }, '雷火余怒 · 疯狗搏命封岳', '千钧一发之际，封岳颈间一枚温玉骤然碎裂撑开青蒙蒙光幕！天雷子虽没将他炸成飞灰，却也震得他七窍流血、储物袋在余火里尽毁！他像一条疯狗般红了眼，怒吼着祭出全部法器朝你扑来！');
      if (r && r.ok) r.days = 0;
      return r;
    }
    // precise：以法器符箓精准点杀，护住储物袋
    s2.fengyueStyle = 'precise';
    return _s2StartFight(S, 'npc_s2_fengyue', {
      name: '封岳', role: '天阙堡弟子 · 炼气十二层', layer: 12, hp: 275, mp: 105, sense: 32, ls: 62, silver: 48,
      inv: _s2FengyueInv(), personality: { riskAversion: 20, greed: 92, pride: 90, loyalty: 12 }
    }, { kind: 'fengyue', zone: 2, key: 'fengyue' }, '黄雀反杀 · 截杀封岳（精准点杀）', '数道灰影从不同方向的古木后掠出，封岳抱着双臂慢悠悠走出来，嘴角噙着看死人般的笑——可他没想到，你站在原地没退半步，反而祭起飞剑径直锁定了他的眉心！');
  }

  function lieyangChoose(S, mode) {
    const s2 = ensureS2(S);
    const p = pMe(S);
    if (!s2.inTrial || s2.zone !== 3) return { ok: false, msg: '须身在中心外围才能遇上烈阳花圃的纠纷。' };
    if (s2.lieyangStep === 0 && mode === 'fight') {
      s2.lieyangStep = 1;
      const r = _s2StartFight(S, 'npc_s2_chijiao', {
        name: '巨剑门赤脚武痴', role: '巨剑门弟子 · 炼气十二层剑痴', layer: 12, hp: 265, mp: 96, sense: 30, ls: 36, silver: 32,
        inv: [{ id: 'item_yinshu', count: 1 }, { id: 'item_feijian', count: 1 }, { id: 'talisman_huodan', count: 2 }],
        personality: { riskAversion: 10, greed: 30, pride: 96, loyalty: 30 }
      }, { kind: 'lieyang', zone: 3, key: 'lieyang' }, '烈阳花圃 · 护人截杀赤脚武痴', '离那一片火红灵花不远的林坳里，一个赤着双脚、背负阔剑的巨剑门弟子正步步紧逼一名穿青衫的女修：“女娃子，把你采的烈阳花交出来，爷爷留你一条全尸！”——你认出那女修依稀是太南小会摊上见过的菡云芝！你从藏身处一步跨出，飞剑已然出鞘：“以炼气十二层欺负采药的道友，算什么本事！”');
      if (r && r.ok) r.days = 0;
      return r;
    }
    if (s2.lieyangStep === 0 && mode === 'leave') {
      const days = _spendS2Hours(s2, 4);
      s2.lieyangStep = 3; s2.lieyangMode = 'walked_away';
      return { ok: true, days, msg: '你权衡了一下自己的斤两，没有为一个素昧平生的女修去硬撼巨剑门剑痴——转身悄无声息地离开了花圃。身后传来兵刃相交的铮鸣，你没有回头。' };
    }
    return { ok: false, msg: '此刻没有这步处置可做。' };
  }

  function lieyangAfter(S, mode) {
    const s2 = ensureS2(S);
    const p = pMe(S);
    syncS2Trial(S);
    if (!s2.inTrial || s2.lieyangStep !== 2) return { ok: false, msg: '眼下没有需要善后的目击者。' };
    if (mode === 'erase') {
      if (Sref().countItem(p, 'item_wangchen') < 1) {
        return { ok: false, msg: '你翻遍行囊也找不出无忧针与忘尘丹这类针药实物——药针未备，绝不可能凭空让她忘掉这半日。你可以坦诚与她结交、请她守秘。' };
      }
      Sref().removeItem(p, 'item_wangchen', 1);
      s2.lieyangStep = 3; s2.lieyangMode = 'erased';
      if (!s2.lieyangGiftGiven) { s2.lieyangGiftGiven = true; Sref().addItem(p, 'herb_lieyang', 1, { ageYears: 260 }); }
      _s2Ledger(S, p, '无忧针与忘尘丹', '你为护菡云芝采烈阳花斩杀巨剑门赤脚武痴，事后为免她在众人面前道出你的底牌，以银针点她睡穴并喂下一粒忘尘丹——她醒来后只会觉得半日记忆迷迷糊糊，像做了一场短梦，并无大碍。她临迷糊前塞给你的那株烈阳花你收在囊中。');
      return { ok: true, days: 1, msg: '你神色平静地请她坐下喝口水，趁她毫无防备，指尖银针快如闪电般轻点她后颈几处穴道，再将那粒蜡封药丸化作温水喂她服下。片刻后她眼睫轻颤、目光渐渐茫然——属于这半日血腥的记忆如退潮般从她眼里淡去，只剩一点说不清的迷糊。你临走前将她采下的烈阳花分了一株放入自己囊中，飘然远去。' };
    }
    // friend：坦诚结交，不抹忆
    s2.lieyangStep = 3; s2.lieyangMode = 'friend';
    if (!s2.lieyangGiftGiven) { s2.lieyangGiftGiven = true; Sref().addItem(p, 'herb_lieyang', 1, { ageYears: 260 }); }
    _s2Ledger(S, p, '烈阳花圃结交', '你护菡云芝杀退巨剑门武痴后，并未对她使用针药，而是坦诚相交、叮嘱她将今日事烂在肚里。菡云芝又惊又感激，将刚采的一株烈阳花赠予你作谢礼，承诺绝不向旁人提起你的姓名底细。');
    return { ok: true, days: 1, msg: '你收起飞剑，拱手温声宽慰她不必害怕。菡云芝抚着胸口缓过神来，一双明眸看着你满是感激，执意将手心里那株采了许久的烈阳花赠给你道谢，并郑重起誓今日所见绝不外传。你不施针、不喂药，交下了这个人情——只是江湖人多口杂，结下善缘的同时也留了一分走漏风声的可能。' };
  }

  function mojiaoChoose(S, mode) {
    const s2 = ensureS2(S);
    const p = pMe(S);
    if (!s2.inTrial || s2.zone !== 4) return { ok: false, msg: '须身在石殿深处才能探查秘藏。' };
    if (mode === 'fight') {
      if (s2.mojiaoDone) return { ok: false, msg: '墨蛟已伏诛，石殿深处的妖兽威胁已除。' };
      return _s2StartFight(S, 'npc_s2_mojiao', {
        name: '镇殿墨蛟', role: '血色禁地中心 · 上古异种妖兽', layer: 13, hp: 340, mp: 120, sense: 36, ls: 78, silver: 60,
        inv: [{ id: 'pill_yangjing', count: 3 }, { id: 'talisman_huodan', count: 3 }, { id: 'herb_qingling', count: 4 }],
        personality: { riskAversion: 5, greed: 40, pride: 100, loyalty: 10 }
      }, { kind: 'mojiao', zone: 4, key: 'mojiao' }, '石殿秘藏 · 屠龙夺宝', '石殿大门轰然洞开，腥风卷着寒气扑面而来——一条生有暗金独角、浑身覆盖墨黑鳞甲的巨蛟从灵泉池畔昂起头颅，金瞳死死锁住你这个不速之客！它守着这一殿上古灵药与秘藏，绝不容人染指！');
    }
    if (mode === 'treasure') {
      if (!s2.mojiaoDone) return { ok: false, msg: '墨蛟未除，秘藏外层的守护禁制与凶兽挡住了去路。' };
      if (s2.mojiaoLootDone) return { ok: false, msg: '这一殿秘藏库里的灵石丹药已被你搜刮干净，不会再生出第二份。' };
      const days = _spendS2Hours(s2, 4);
      s2.mojiaoLootDone = true;
      p.spiritStone = +((p.spiritStone || 0) + 45).toFixed(2);
      Sref().addItem(p, 'pill_huanglong', 4);
      Sref().addItem(p, 'pill_yangjing', 2);
      Sref().addItem(p, 'herb_zihou', 1, { ageYears: 360 });
      _s2Ledger(S, p, '石殿秘藏', '屠灭石殿墨蛟后，你破开秘藏外库禁制，清点出灵石 45 块、成瓶黄龙丹 4 粒与养精丹 2 粒，以及库中单独封存的一株年份极足的紫猴花。');
      return { ok: true, days, msg: '你撬开秘藏库中一排排封存玉匣——里头整整齐齐码着灵石 45 块、成色上佳的黄龙丹 4 粒与养精丹 2 粒，另有单独以玉盒封存的一株紫猴花（药龄极佳）！这一趟搏命，值了！' };
    }
    if (mode === 'pool') {
      if (!s2.mojiaoDone) return { ok: false, msg: '须先除去镇守石殿的墨蛟，才能靠近殿后寒潭暗门。' };
      if (s2.poolDone) return { ok: false, msg: '殿后古池的禁制灵光已黯，余下的是空旷石殿与松涛。' };
      const days = _spendS2Hours(s2, 6);
      s2.poolDone = true;
      p.exp = (p.exp || 0) + 260; p.mp = p.maxMp || p.mp;
      const msg = '你推开石殿后壁一道不起眼的暗门，里面竟是一方云雾缭绕的古泉池。你刚俯身查看，池底一道繁复的古阵纹忽然亮起，一股柔和却无法抗拒的牵引之力将你裹入灵雾深处……数个时辰后，你在偏殿一张温热的玉榻上醒来，衣裳齐整，只觉体内真元异常凝实（修为精进 +260），手腕内侧留着一枚极淡的梅花状温痕，片刻便隐入肌肤。你知道自己卷入了一场说不清道不明的仙缘，也将这桩际遇深埋进了心底。';
      _s2Ledger(S, p, '古池秘缘', msg);
      return { ok: true, days, msg };
    }
    return { ok: false, msg: '未知选择。' };
  }

  function checkoutHerbs(S, mode) {
    const s2 = ensureS2(S);
    const p = pMe(S);
    if (!s2.exited || s2.checkoutDone) return { ok: false, msg: '出禁清点只办理一次（须先活着出禁且尚未完成清点）。' };
    if (p.location !== 'huangfeng' || p.dead) return { ok: false, msg: '到黄枫谷执事殿办理出禁清点。' };
    const u = Sref().countItem(p, 'herb_yusui'), z = Sref().countItem(p, 'herb_zihou'), t = Sref().countItem(p, 'herb_tianling');
    const total = u + z + t;
    if (mode === 'submit_all') {
      Sref().removeItem(p, 'herb_yusui', u);
      Sref().removeItem(p, 'herb_zihou', z);
      Sref().removeItem(p, 'herb_tianling', t);
      const pills = Math.min(6, Math.floor(total / 3));
      if (pills > 0) Sref().grantZhujiPill(S, p, pills, 'sect_grant');
      const ls = total * 4, merit = total * 20;
      p.spiritStone = +((p.spiritStone || 0) + ls).toFixed(2);
      p.sectMerit = (p.sectMerit || 0) + merit;
      s2.checkoutDone = true; s2.exitHerbSubmitted = total; s2.privateKept = 'submitted';
      _s2Ledger(S, p, '出禁上缴赐丹', '你在执事殿当众上缴血色禁地采回的三味主药共 ' + total + ' 份，按门规折得宗门赐下的筑基丹 ' + pills + ' 粒、赏钱灵石 ' + ls + ' 块与贡献 ' + merit + ' 点。');
      return { ok: true, days: 1, msg: total > 0
        ? '执事堂长老当众掀开你的玉盒逐株验看，一共点出三味主药 ' + total + ' 份（玉髓芝 ' + u + '、紫猴花 ' + z + '、天灵果 ' + t + '）！按门规每满三份折赐筑基丹 1 粒，一共核赐筑基丹 ' + pills + ' 粒（已装进玉瓶交到你手上），另发赏钱灵石 ' + ls + ' 块、宗门贡献 ' + merit + ' 点。殿内几位执事看你的眼神都热切了几分。'
        : '你两手空空地走到执事案前——在禁地里折腾了五天，竟一株三味主药也没带回来。执事摇摇头在你的名牌上盖了个「已归」的印，挥手让你下去歇着。' };
    }
    // keep_private：私留主药，过执事神识盘查
    const conceal = S1.concealmentLevel(S);
    const caughtP = total === 0 ? 0 : (conceal > 0 ? 0.12 : 0.55);
    const caught = total > 0 && rndChance(S, caughtP);
    if (caught) {
      Sref().removeItem(p, 'herb_yusui', u);
      Sref().removeItem(p, 'herb_zihou', z);
      Sref().removeItem(p, 'herb_tianling', t);
      const loss = Math.min(Math.max(0, p.sectMerit || 0), 80);
      p.sectMerit = (p.sectMerit || 0) - loss;
      s2.checkoutDone = true; s2.privateKept = 'caught'; s2.exitHerbSubmitted = 0;
      return { ok: true, days: 1, msg: '你本想只交普通灵草、把三味主药悄悄留在暗格里，谁知执事长老指间掐诀往你身上一扫，神色骤然冷厉：“帐外私藏灵药，当本座看不出么！”搜检法器当场揭开你的裹藏，私藏的玉髓芝、紫猴花、天灵果尽数被没收充公，玉册上还重重记了一笔扣去 ' + loss + ' 点贡献！' };
    }
    s2.checkoutDone = true; s2.privateKept = 'kept';
    return { ok: true, days: 1, msg: total > 0
      ? '你交上一捧寻常低阶灵草应付门面，借' + (conceal > 0 ? '旧灰破布裹藏与' : '') + '精纯收敛的内息瞒过了执事的例行扫视——私留下来的 ' + total + ' 份主药（玉髓芝 ' + u + '、紫猴花 ' + z + '、天灵果 ' + t + '）安安稳稳地留在了你行囊中，宗门丹账上自然也不会给你记这笔。想拿去岳麓殿自行开炉还是另作他用，全由你自己做主！'
      : '你行囊里本就没带三味主药，执事扫了一眼便挥手放行——你安安稳稳回到了黄枫谷。' };
  }

  // 岳麓殿「以禁地主药开炉」专用法：扣背包实物药材，不动丹方表与韩立自炼储备，成丹入自炼账
  function forgeZhuji(S) {
    const s2 = ensureS2(S);
    const p = pMe(S);
    if (p.dead || s2.inTrial) return { ok: false, msg: '眼下无法开炉炼丹。' };
    if (p.sectId !== 'huangfeng' || p.location !== 'huangfeng') return { ok: false, msg: '只有黄枫谷在册弟子在岳麓殿地火室才能开炉炼此丹。' };
    if ((p._difuFireCharges || 0) < 1) return { ok: false, msg: '开炉筑基丹须借地肺之火精纯火力连烧十日——请先租用一次地火室拿到火候余量再开炉。' };
    const u = Sref().countItem(p, 'herb_yusui'), z = Sref().countItem(p, 'herb_zihou'), t = Sref().countItem(p, 'herb_tianling');
    if (u < 2 || z < 2 || t < 1) return { ok: false, msg: '开一炉筑基丹需行囊中有玉髓芝 2 株、紫猴花 2 株、天灵果 1 颗作三味主药（你现有：玉髓芝 ' + u + '、紫猴花 ' + z + '、天灵果 ' + t + '）。去禁地采回或从执事清点时私留，方能凑齐。' };
    Sref().removeItem(p, 'herb_yusui', 2);
    Sref().removeItem(p, 'herb_zihou', 2);
    Sref().removeItem(p, 'herb_tianling', 1);
    p._difuFireCharges -= 1;
    const n = rndChance(S, Math.min(0.82, 0.52 + (p.alchSkill || 15) * 0.004)) ? 4 : 3;
    Sref().grantZhujiPill(S, p, n, 'self_refined');
    _s2Ledger(S, p, '岳麓殿自炼筑基丹', '你在岳麓殿地火室闭门十日，以禁地带回的三味主药配齐辅药开炉自炼，得成筑基丹 ' + n + ' 粒（自炼成丹记名）。');
    return { ok: true, days: 10, n, msg: '地肺之火的赤红焰舌舔着紫金丹炉烧了整整十日，开炉那一刻丹香冲得满室氤氲——这一炉竟成丹 ' + n + ' 粒，粒粒圆润饱满、丹纹隐现！你把它们小心收进贴身玉瓶（自炼成丹已记在你的名下，与宗门赐丹分得清清楚楚）。' };
  }

  // P3 防死锁：大功特兑筑基丹——宗门贡献满 1200 点，每人一生限兑 1 粒
  function redeemMeritPill(S) {
    const s2 = ensureS2(S);
    const p = pMe(S);
    if (p.dead || s2.inTrial || p.location !== 'huangfeng') return { ok: false, msg: '须人在黄枫谷执事殿当面办理。' };
    if (p.sectId !== 'huangfeng') return { ok: false, msg: '非黄枫谷玉册弟子，不享本门大功特兑。' };
    if (s2.meritPillRedeemed) return { ok: false, msg: '大功特兑筑基丹的机会你这一生已经用过一次了——宗门规矩，每人仅此一回。' };
    if ((p.sectMerit || 0) < 1200) return { ok: false, msg: '特兑一粒筑基丹需积攒整整 1200 点大功贡献（你现有 ' + (p.sectMerit || 0) + ' 点）。平日里多领差事、交公灵药、积功累德才够得上这座大山。' };
    p.sectMerit -= 1200;
    s2.meritPillRedeemed = true;
    Sref().grantZhujiPill(S, p, 1, 'sect_grant');
    _s2Ledger(S, p, '大功特兑筑基丹', '你以一千二百点宗门大功贡献在执事殿特兑筑基丹一粒（记宗门赐丹）。');
    return { ok: true, days: 1, msg: '执事长老亲自翻遍你历年差事、园例与功勋簿，核对无误后提笔划去一千二百点贡献，从密室玉匣里请出一粒封存完好的筑基丹交到你手里。他看着你郑重叮嘱：“孩子，一百多年道行换这一粒丹的机缘不易，好生珍重。”' };
  }

  function liMeet(S, mode) {
    const s2 = ensureS2(S);
    const p = pMe(S);
    if (!s2.exited || s2.liMeetingDone || p.dead) return { ok: false, msg: '眼下没有这桩召见要应。' };
    if (p.sectId !== 'huangfeng' || p.location !== 'huangfeng') return { ok: false, msg: '须人在黄枫谷才能赴内门召见。' };
    if (mode === 'accept') {
      s2.liMeetingDone = 'accepted';
      p.liDisciple = true;
      if (!s2.liPillGiven) { s2.liPillGiven = true; Sref().grantZhujiPill(S, p, 1, 'sect_grant'); }
      if (!p.swordManual) p.swordManual = { name: '青元剑诀', lv: 1, exp: 0 };
      _s2Ledger(S, p, '拜入李化元门下记名', '出禁后你因表现扎眼获内门结丹修士李化元一脉召见，应下记名师徒名分，得师门赠下筑基丹 1 粒，并被赐传《青元剑诀》入门玉简。');
      return { ok: true, days: 2, msg: '清虚殿侧的小院里，那位眉宇疏朗的结丹长老李化元只问了你几句禁地见闻与修行根底，便点头收你做记名弟子：当场命童子取来师门赠丹筑基丹 1 粒与一枚刻着剑诀总纲的温润玉简——正是他这一脉赖以立身的《青元剑诀》入门篇！（师门赠丹已入玉瓶，剑诀入门已修得，施展法术与飞剑抢攻威力提升 7%）' };
    }
    s2.liMeetingDone = 'declined';
    return { ok: true, days: 1, msg: '你恭恭敬敬地行了个大礼，只说自度散淡惯了、怕受门规束缚，婉言推辞了这桩高枝。传话的内门弟子也不恼，点了点头便回话去了——仙门里师长门荫虽好，可依附于人便少不得为人所用，你宁愿走自己的路。' };
  }

  function studyBook(S) {
    const s2 = ensureS2(S);
    const p = pMe(S);
    if (Sref().countItem(p, 'item_yinshu') < 1 && !p.swordManual) return { ok: false, msg: '你手上既没有《青元剑诀》师传玉简，也没有那页银色书页，无从参研。' };
    if (s2.inTrial) return { ok: false, msg: '禁地中刀光剑影，哪有闭门五日静心参研经书的条件？活着出去再练不迟。' };
    if (S.day - (s2.lastStudyDay || -999) < 15) return { ok: false, msg: '剑诀经脉行功图刚参研过一遍，须留至少 15 日自行消化体悟再练下一层。' };
    s2.lastStudyDay = S.day;
    if (!p.swordManual) p.swordManual = { name: '青元剑诀', lv: 1, exp: 0 };
    else p.swordManual.lv = Math.min(3, (p.swordManual.lv || 1) + 1);
    p.exp = (p.exp || 0) + 150;
    const pct = Math.round((p.swordManual.lv || 1) * 7);
    return { ok: true, days: 5, msg: '你闭门五日细细参研剑诀上的古篆剑图，一套套玄奥剑势在你指间渐渐成形——如今施展法术或祭剑抢攻威力加成已达 ' + pct + '%，修为亦见精进（+150）。页末另有一段题为「三转重元功」的残缺注脚，隐约点破了这门剑诀真元消耗极巨的短处与补救关窍，留待日后慢慢揣摩。' };
  }

  // ==================== S3 灵眼之泉洞府与齐辛五年之约（v0.9.13 · 第 219～244 章） ====================
  // 铁则：领域层只做状态账本读写并返回 days，由界面层统一推时钟；只用种子随机；不开新丹方表；不替手动玩家代做际遇。
  // 正典边界：五年之约对象为齐云霄（此处立约与取改进阵闭环；深交辛如音与古传送阵修图半年之约留后续卷）；
  //          辛如音此时仅为齐云霄背景线中体弱需药的红颜，不知小瓶存在；林少主（林师兄）与叶姓管事绝非一人；
  //          三转重元功须筑基后期散功重修，此时只可得诀参理、萌生日后重修之意，绝不自动散功或开练第一转。
  const T_E032 = Math.round(15.3 * DAY);       // 第 219～226 章 会谈 / 灵眼之泉洞府 / 秘店残阵与初遇齐云霄（越历 15 年前后，25 岁）
  const T_E033 = Math.round(15.9 * DAY);       // 第 227～232 章 千竹教林少主来袭反杀、大衍决（25～26 岁）
  const T_E034 = Math.round(17.2 * DAY);       // 第 233～244 章 雷万鹤古方、于坤交游、金色书页与三转重元功（25～28 岁，越历 15～18）
  const T_E034_OPEN = Math.round(16.2 * DAY);  // 雷万鹤、于坤与金页传承对玩家开启的年份门槛
  const T_QI_5Y_DAYS = 5 * DAY;                // 五年之约整五年
  const S3_MARKET_CAP = { puppet_beast: 3, mat_tiejing: 12, seed_zigui: 6, talisman_huodan: 20, talisman_dingshen: 4 };

  function s3Ensure(S) {
    if (!S.world.canonTrack) S.world.canonTrack = { steps: {}, events: {}, zones: {} };
    const ct = S.world.canonTrack;
    if (!ct.s3) {
      ct.s3 = {
        liTalkDone: false, liTalkMode: null, madamFavor: 0,
        cave: null,
        marketStock: Object.assign({}, S3_MARKET_CAP), lastMarketMonth: -1,
        auctionOpened: false, arrayTradeDone: false, arrayTradeBy: null, arrayTradeDay: null,
        qiMet: false, qiMetDay: null, xinRumorHeard: false, qiHerbHelped: false,
        qiPromiseDay: null, qiPromiseDueDay: null, promiseOwnerUid: null, arrayReturned: false, arrayReturnedDay: null,
        linStep: 0, linIntroDone: false, linCooldownUntil: 0, linDeathDay: null, linKilled: false, dayanOwned: false, dayanLost: false,
        battlePuppets: 1, activeCombat: null, dingshenUsed: false, linAttempts: 0,
        dayanIntroDone: false, dayanReviews: 0,
        leiMet: false, leiFormulaKnown: false, lastBrewDay: -999,
        yuKunMet: false, yuKunTalks: 0, lastBatchTalismanDay: -999,
        goldPageObtained: false, goldPageHolderUid: null, jinYinMerged: false,
        bgE032Done: false, bgE033Done: false, bgE033RetryDay: null, bgE033DoneAt: null, bgE034Done: false, bgZhuanDone: false
      };
    }
    return ct.s3;
  }

  function s3MakeNpc(S, uid, cfg) {
    if (S.people[uid]) {
      const ex = S.people[uid];
      if (!ex.dead) { ex.location = cfg.location || ex.location; }
      return ex;
    }
    const p = {
      uid, name: cfg.name, isNpc: true, isTemporary: false,
      role: cfg.role || '散修', realm: cfg.realm || '筑基', layer: cfg.layer != null ? cfg.layer : 0,
      subStage: cfg.subStage || '初期', rootKey: cfg.rootKey || 'wood', rootLabel: cfg.rootLabel || '木灵根',
      birthDay: cfg.birthDay != null ? cfg.birthDay : (S.day - (cfg.age || 38) * DAY),
      lifespanYears: cfg.lifespanYears || 240,
      hp: cfg.maxHp || 340, maxHp: cfg.maxHp || 340,
      mp: cfg.maxMp || 560, maxMp: cfg.maxMp || 560,
      spiritSense: cfg.spiritSense || 60, shenClarity: 88, danZha: 5, tolerance: {},
      spiritStone: cfg.spiritStone || 0, silver: cfg.silver || 30,
      hungerDays: 0, inv: cfg.inv || [],
      location: cfg.location || 'tianxing',
      dead: false, deathCause: null, deathDay: null,
      rel: Object.assign({ affinity: cfg.affinity != null ? cfg.affinity : 12, trust: 30, fear: 0, respect: 20 }, cfg.rel || {}),
      personality: Object.assign({ riskAversion: 50, greed: 40, curiosity: 55, righteousness: 40, pride: 50 }, cfg.personality || {}),
      martial: { blinkSword: 0, chansi: 0, smokeStep: 0, stamina: 100 },
      lifeLedger: [], flags: {}
    };
    S.people[uid] = p;
    return p;
  }

  function s3EnsureQi(S) {
    const q = s3MakeNpc(S, 'npc_qi_yunxiao', {
      name: '齐云霄', role: '齐氏炼器世家子弟', realm: '筑基', subStage: '初期', rootKey: 'metal', rootLabel: '金灵根',
      age: 31, maxHp: 330, maxMp: 540, spiritSense: 66, spiritStone: 110, location: 'tianxing', affinity: 16,
      personality: { riskAversion: 32, greed: 26, curiosity: 76, righteousness: 78, pride: 38 }
    });
    if (!q._s3InitLedger) {
      q._s3InitLedger = true;
      Sref().addLifeLedger(S, q, { tag: '炼器世家', text: '齐云霄出身炼器世家，醉心阵图与机关炼器，近来常在天星宗坊市与元武国各坊之间奔波。' });
    }
    return q;
  }
  function s3EnsureLei(S) {
    return s3MakeNpc(S, 'npc_lei_wanhe', {
      name: '雷万鹤', role: '结丹散修前辈', realm: '结丹', subStage: '初期', rootKey: 'metal', rootLabel: '金雷灵根',
      age: 168, lifespanYears: 600, maxHp: 980, maxMp: 2400, spiritSense: 210, spiritStone: 320, location: 'tianxing', affinity: 10,
      personality: { riskAversion: 42, greed: 34, curiosity: 50, righteousness: 62, pride: 55 }
    });
  }
  function s3EnsureYuKun(S) {
    const yu = s3MakeNpc(S, 'npc_yu_kun', {
      name: '于坤', role: '黄枫谷同门', realm: '筑基', subStage: '中期', rootKey: 'fire', rootLabel: '火灵根',
      age: 44, maxHp: 355, maxMp: 590, spiritSense: 68, spiritStone: 36, location: 'huangfeng', affinity: 20,
      personality: { riskAversion: 48, greed: 28, curiosity: 58, righteousness: 66, pride: 36 }
    });
    // 幂等兜底：世界预生成或老存档载入的于坤可能没有 rel 字段，叙话前补齐默认关系，避免论道抛错
    if (!yu.rel || typeof yu.rel !== 'object') yu.rel = { affinity: 20, trust: 30, fear: 0, respect: 20 };
    return yu;
  }
  function s3EnsureLin(S) {
    const l = s3MakeNpc(S, 'npc_lin_shaozhu', {
      name: '林少主', role: '千竹教前任教主之子', realm: '筑基', subStage: '初期', rootKey: 'wood', rootLabel: '木灵根',
      age: 34, maxHp: 330, maxMp: 620, spiritSense: 68, spiritStone: 85, silver: 45, location: 'tianxing',
      personality: { riskAversion: 28, greed: 88, curiosity: 60, righteousness: 8, pride: 86 }
    });
    if (!l._dayanChecked) {
      l._dayanChecked = true;
      if (s3WorldCount(S, 'book_dayan') === 0) Sref().addItem(l, 'book_dayan', 1);
    }
    return l;
  }

  // 全天下灵石丹药之外的指定物品件数清点（含玩家、全部在世与已故人物背包、洞府阵眼内嵌器物）
  function s3WorldCount(S, itemId) {
    let n = 0;
    Object.keys(S.people || {}).forEach(uid => {
      (S.people[uid].inv || []).forEach(it => { if (it.id === itemId) n += (it.count || 1); });
    });
    (S.graves || []).forEach(g => {
      (g.buriedItems || []).forEach(it => { if (it.id === itemId) n += (it.count || 1); });
    });
    const s3 = S.world.canonTrack && S.world.canonTrack.s3;
    if (s3 && s3.cave) {
      if (s3.cave.placedArrayId === itemId) n += 1;
      (s3.cave.garrisonItems || []).forEach(it => { if (it.id === itemId) n += 1; });
    }
    return n;
  }
  function s3WorldArrayTotal(S) {
    return s3WorldCount(S, 'array_wuxing') + s3WorldCount(S, 'array_wuxing_v2');
  }

  // 按门槛挑低药龄灵草扣减（先查足量，再原子扣减，绝不动年份更高的老药或千年药）
  function s3HerbStock(p, minAge, idFilter) {
    let n = 0;
    (p.inv || []).forEach(it => {
      const def = FRX.Data.Items[it.id];
      if (!def || def.cat !== 'herb') return;
      if (idFilter && it.id !== idFilter) return;
      if ((it.ageYears || 0) < minAge) return;
      n += (it.count || 1);
    });
    return n;
  }
  function s3TakeHerbByAge(p, minAge, needCount, preferId, maxAgeCap) {
    const match = (it) => {
      const def = FRX.Data.Items[it.id];
      if (!def || def.cat !== 'herb') return false;
      if (preferId && it.id !== preferId) return false;
      const a = it.ageYears || 0;
      if (a < minAge) return false;
      if (maxAgeCap != null && a > maxAgeCap) return false;
      return true;
    };
    let avail = 0;
    (p.inv || []).forEach(it => { if (match(it)) avail += (it.count || 1); });
    if (avail < needCount) return null;
    // 按药龄从低到高排序，先扣刚过门槛的低年份药
    const cand = [];
    (p.inv || []).forEach(it => { if (match(it)) cand.push(it); });
    cand.sort((a, b) => (a.ageYears || 0) - (b.ageYears || 0));
    let left = needCount;
    for (let i = 0; i < cand.length && left > 0; i++) {
      const it = cand[i];
      const c = it.count || 1;
      const take = Math.min(c, left);
      if (take >= c) {
        p.inv.splice(p.inv.indexOf(it), 1);
      } else {
        it.count = c - take;
      }
      left -= take;
    }
    return { count: needCount };
  }

  function s3IsHuangfengDisciple(S, p) {
    return p.sectId === 'huangfeng' || p.uid === 'npc_hanli';
  }

  function s3CaveInfo(S, p) {
    p = p || S.people[S.playerUid];
    const s3 = s3Ensure(S);
    const c = s3.cave;
    if (!c) return { opened: false, node: null, nodeName: '尚未开辟', ownerUid: null, isMine: false, expandLv: 0, qi: 0, secrecy: 0, secrecyCap: s3.leiMet ? 90 : 50, defense: 0, garrisonCount: 0, maxPlots: 0, placedArrayId: null, arrayPlaced: false, arrayImproved: false, atCave: false };
    c.opened = true;
    const arrImproved = c.placedArrayId === 'array_wuxing_v2';
    const arrPlaced = !!c.placedArrayId;
    const garrisonCount = (c.garrisonItems || []).length;
    const secrecyCap = s3.leiMet ? 90 : 50;
    const qi = +(c.qiBase + (c.expandLv - 1) * 0.15).toFixed(2);
    const defense = Math.round(10 + (arrImproved ? 75 : (arrPlaced ? 45 : 0)) + garrisonCount * 14 + (c.fortifyBonus || 0));
    const secrecy = Math.min(secrecyCap, c.secrecy);
    const maxPlots = c.expandLv >= 3 ? 4 : (c.expandLv === 2 ? 3 : 2);
    return {
      node: c.node, nodeName: (FRX.Data.Nodes[c.node] || {}).name || c.node,
      ownerUid: c.ownerUid, isMine: c.ownerUid === p.uid, expandLv: c.expandLv,
      qi, secrecy, secrecyCap, defense, garrisonCount, maxPlots,
      placedArrayId: c.placedArrayId, arrayPlaced: arrPlaced, arrayImproved: arrImproved,
      atCave: p.location === c.node && c.ownerUid === p.uid, opened: true
    };
  }

  function s3EnsureCavePlots(S, count) {
    S.plots = S.plots || [];
    const names = ['灵泉·甲畦', '灵泉·乙畦', '灵泉·丙畦', '灵泉·丁畦'];
    const existing = S.plots.filter(pl => pl.where === 'cave' || pl.where === 'cave_sealed');
    let total = existing.length;
    for (let i = total; i < count; i++) {
      S.plots.push({
        id: 'plot_cave_' + i + '_' + (S.day || 0), name: names[i] || ('灵泉·' + (i + 1) + '畦'), where: 'cave', kind: 'spirit',
        herbId: null, ageDays: 0, moisture: 72, nutrient: 78, zhaBias: 0, zhaStreak: 0, wilt: false
      });
    }
    const all = S.plots.filter(pl => pl.where === 'cave' || pl.where === 'cave_sealed');
    all.forEach((pl, i) => {
      if (i < count) { pl.where = 'cave'; pl.name = names[i] || pl.name; pl.kind = 'spirit'; }
      else { pl.where = 'cave_sealed'; pl.herbId = null; pl.ageDays = 0; pl.wilt = false; }
    });
  }

  function s3MaxPuppets(S, p) {
    p = p || S.people[S.playerUid];
    if (!p || p.realm === '凡人') return 0;
    const base = (p.dayanJue && p.dayanJue.intro) ? 3 : 1;
    const senseLimit = (p.spiritSense || 0) >= 44 ? 3 : ((p.spiritSense || 0) >= 30 ? 2 : 1);
    return Math.max(0, Math.min(base, senseLimit));
  }
  function s3PopPuppet(p) {
    const cand = (p.inv || []).filter(it => it.id === 'puppet_beast' && (it.durability == null ? 100 : it.durability) >= 25)
      .sort((a, b) => (a.durability || 100) - (b.durability || 100));
    if (!cand.length) return null;
    const it = cand[0];
    p.inv.splice(p.inv.indexOf(it), 1);
    return { id: 'puppet_beast', durability: it.durability == null ? 100 : it.durability };
  }
  function s3AddPuppetToInv(S, p, n, durability) {
    for (let i = 0; i < n; i++) Sref().addItem(p, 'puppet_beast', 1, { durability: durability == null ? 100 : durability });
  }
  function s3DamagePuppets(p, usedCount, dmgEach) {
    let left = usedCount;
    const cand = (p.inv || []).filter(it => it.id === 'puppet_beast');
    for (let i = cand.length - 1; i >= 0 && left > 0; i--) {
      const it = cand[i];
      it.durability = Math.max(0, (it.durability == null ? 100 : it.durability) - dmgEach);
      left -= 1;
    }
    // 损毁（耐久为 0）的傀儡直接散作废铜烂铁移出行囊，避免无限堆叠坏件
    p.inv = p.inv.filter(it => it.id !== 'puppet_beast' || (it.durability == null || it.durability > 0));
  }

  const S3 = {
    T_E032, T_E033, T_E034, T_E034_OPEN, T_QI_5Y_DAYS,

    ensure(S) { return s3Ensure(S); },

    maxPuppets: s3MaxPuppets,

    caveInfo: s3CaveInfo,

    sync(S) {
      const s3 = s3Ensure(S);
      const p = S.people[S.playerUid];
      if (!p) return;
      // 战斗舞台与战利品舞台全部落幕后，统一结算傀儡战损与林少主线进度
      // 跨世旧约结清：前世或其他同道立约托改、立约人已身故或超期三十日未领的，齐云霄自留改好阵具在铺（实物仍在齐氏背包），不再卡住新玩家的五年之约
      if (s3.promiseOwnerUid && s3.promiseOwnerUid !== p.uid && (S.day >= (s3.qiPromiseDueDay || 0) + 30 || !S.people[s3.promiseOwnerUid] || S.people[s3.promiseOwnerUid].dead)) {
        const qi0 = s3EnsureQi(S);
        if (s3.qiPromiseDay && !s3.arrayReturned && Sref().countItem(qi0, 'array_wuxing') > 0) {
          Sref().removeItem(qi0, 'array_wuxing', 1);
          Sref().addItem(qi0, 'array_wuxing_v2', 1);
        }
        s3.qiPromiseDay = null; s3.qiPromiseDueDay = null; s3.promiseOwnerUid = null;
      }
      if (s3.activeCombat && s3.activeCombat.ownerUid !== p.uid) {
        s3.activeCombat = null; // 跨世投胎后上一世的战局标记不带入新人生
      }
      if (s3.activeCombat && !S.stage) {
        const ac = s3.activeCombat;
        s3.activeCombat = null;
        const l = S.people.npc_lin_shaozhu;
        if (!p.dead) {
          s3DamagePuppets(p, ac.puppetsUsed || 0, (l && l.dead) ? 22 : 45);
        }
        if (l && l.dead) {
          s3.linKilled = true; s3.linStep = 3;
          s3.linDeathDay = l.deathDay != null ? l.deathDay : S.day;
          if (Sref().countItem(p, 'book_dayan') > 0) s3.dayanOwned = true;
          Sref().addLifeLedger(S, p, { tag: '守舍破局', text: '城外废庄一战落幕，林少主伏诛。他的残存傀儡与随身物件散落一地——切莫只顾捡拾明面腰包，贴身玄铁暗袋里说不定还藏着千竹教真正的命根子。' });
        } else if (!p.dead) {
          s3.linStep = 1;
          s3.linCooldownUntil = S.day + 45;
          if (l) { l.hp = l.maxHp; l.mp = l.maxMp; l.location = 'tianxing'; }
          S.playerRumors = S.playerRumors || [];
          S.playerRumors.unshift({ id: 'pr_s3lin_' + S.day, day: S.day, text: '【千竹教暗手】你与林少主在城外交手后各自收兵退走，对方带着伤躲进了暗处，短期内不会露面（约四十五日后再查其行踪）。', truthKnown: true, truth: true, place: 'tianxing' });
          if (S.playerRumors.length > 60) S.playerRumors.length = 60;
        }
      }
      if (Sref().countItem(p, 'book_dayan') > 0 && !s3.dayanOwned) {
        s3.dayanOwned = true;
        Sref().addLifeLedger(S, p, { tag: '守舍反杀', text: '你亲手缴获千竹教林少主秘藏的《大衍决》古玉简。上一次在魔掌下守住心神活了下来，这一次面对觊觎你躯壳与傀儡传承的强敌，你再次硬生生杀出了一条活路。' });
      }
      // 林少主遗骸遗物二十日锈蚀消散（逾期未搜暗袋则《大衍决》真旁落散佚，绝不无限躺在尸包里等人领）
      if (s3.linKilled && s3.linDeathDay != null && !s3.dayanOwned && !s3.dayanLost && S.day - s3.linDeathDay > 20) {
        const l = S.people.npc_lin_shaozhu;
        const lGrave = (S.graves || []).find(g => g.personUid === 'npc_lin_shaozhu');
        const graveCopies = lGrave ? (lGrave.buriedItems || []).filter(it => it.id === 'book_dayan').reduce((s, x) => s + (x.count || 1), 0) : 0;
        const onRemains = Sref().countItem(l, 'book_dayan') + graveCopies;
        if (l && s3WorldCount(S, 'book_dayan') > 0 && onRemains > 0 && s3WorldCount(S, 'book_dayan') === onRemains) {
          Sref().removeItem(l, 'book_dayan', Sref().countItem(l, 'book_dayan'));
          if (lGrave) lGrave.buriedItems = (lGrave.buriedItems || []).filter(it => it.id !== 'book_dayan');
          s3.dayanLost = true;
        }
      }
      // 坊市月补（有封顶上限，只补常货，不补唯一阵具）
      const monthIdx = Math.floor(S.day / 30);
      if (s3.auctionOpened && monthIdx !== s3.lastMarketMonth) {
        s3.lastMarketMonth = monthIdx;
        s3.marketStock.puppet_beast = Math.min(S3_MARKET_CAP.puppet_beast, s3.marketStock.puppet_beast + 1);
        s3.marketStock.mat_tiejing = Math.min(S3_MARKET_CAP.mat_tiejing, s3.marketStock.mat_tiejing + 4);
        s3.marketStock.seed_zigui = Math.min(S3_MARKET_CAP.seed_zigui, s3.marketStock.seed_zigui + 2);
        s3.marketStock.talisman_huodan = Math.min(S3_MARKET_CAP.talisman_huodan, s3.marketStock.talisman_huodan + 4);
        s3.marketStock.talisman_dingshen = Math.min(S3_MARKET_CAP.talisman_dingshen, s3.marketStock.talisman_dingshen + 1);
      }
    },

    // 洞府青木灵田日常药龄额外受益（灵眼之泉温润地气，在客栈/后台日结由时钟调用或展示）
    caveHerbGrowBonus(S, pl) {
      const s3 = S.world.canonTrack && S.world.canonTrack.s3;
      if (!s3 || !s3.cave || !pl || pl.where !== 'cave') return 1;
      return 1 + Math.max(0, s3.cave.qiBase - 1.5) * 0.06;
    },

    // ---------- E-032 李化元会谈与灵眼之泉洞府 ----------
    liTalk(S, offerHerb) {
      const s3 = s3Ensure(S), p = S.people[S.playerUid];
      if (p.location !== 'huangfeng') return { ok: false, days: 0, msg: '须亲至黄枫谷门中拜见李化元师叔，不能隔空叙师徒名分。' };
      if (p.realm !== '筑基' && p.uid !== 'npc_hanli') return { ok: false, days: 0, msg: '李化元眼下只把你当门中有潜力的晚辈看待。须先踏入筑基期，才有正式会谈开府、分列弟子名分的资格。' };
      if (s3.liTalkDone) return { ok: false, days: 0, msg: '你已与李化元正式谈过师徒名分与开府地界，再去不必重复叙旧。' };
      if (offerHerb) {
        const got = s3TakeHerbByAge(p, 3, 2, null, 60);
        if (!got) return { ok: false, days: 0, msg: '孝敬师娘治病的药引至少需两株药龄满三年（且不超六十年，太老的救急药性相冲）的灵草，你囊中不足。李化元看了你一眼：「空着手来，倒也不妨先把门规听明白。」' };
        s3.madamFavor = 1; s3.liTalkMode = 'herb';
      } else {
        s3.liTalkMode = 'plain';
      }
      s3.liTalkDone = true;
      p.mentorLi = true;
      const li = S.people.npc_li_huayuan || S.people.npc_lihua || null;
      if (li) li.spiritStone = (li.spiritStone || 0);
      Sref().addLifeLedger(S, p, {
        tag: '师门会谈',
        text: offerHerb
          ? '你筑基之后与李化元正式会谈，礼数上拜入其门下序列。李化元收了你献上的两株灵草给道侣治病，嘴上虽算计着药效，转头便把太岳后脉一处灵眼之泉的洞府地界划给了你，护短的性子藏在刻薄话里。'
          : '你筑基后与李化元正式会谈，依门规叙了师承名分。李化元未多收你的东西，只将太岳后脉一处灵眼之泉划作你的洞府地界，又叮嘱了几句门内忌讳。'
      });
      return {
        ok: true, days: 1,
        msg: offerHerb
          ? '李化元收下两株灵草给道侣调养，唇边虽还念叨着「你这娃娃家底倒厚」，却亲手把后脉灵眼之泉的图帖推给了你：「往后算我门下正经弟子，出去别给我丢脸。」你怀里多了一张灵眼泉地界图帖。'
          : '你与师叔（如今依礼可执弟子礼）把师徒名分说得明白。李化元守着他那点小气规矩没额外赏你物件，但灵眼之泉洞府的地界图帖照门规划给了你，去太岳后脉便可开府引泉。'
      };
    },

    openLingCave(S, mode) {
      const s3 = s3Ensure(S), p = S.people[S.playerUid];
      if (p.realm !== '筑基') return { ok: false, days: 0, msg: '开辟灵眼之泉洞府、引地脉灵气入石室，非筑基真元不能胜任。' };
      if (s3.cave && s3.cave.ownerUid === p.uid) return { ok: false, days: 0, msg: '你名下已开辟了一座灵眼洞府，直接在洞府页签内扩建、布阵或耕种即可，不必重复开山。' };
      if (s3.cave && s3.cave.ownerUid !== p.uid) {
        // 前世旧府地契作废、灵草荒枯：旧府内嵌阵具由齐氏匠人收回铺中代管（全天下阵具总数不增不减），田畦原位重置
        if (s3.cave.placedArrayId) { const qi0 = s3EnsureQi(S); Sref().addItem(qi0, s3.cave.placedArrayId, 1); }
        (S.plots || []).forEach(pl => { if (pl.where === 'cave' || pl.where === 'cave_sealed') { pl.herbId = null; pl.ageDays = 0; pl.wilt = false; } });
        s3.cave = null;
      }
      if (mode === 'grant') {
        if (p.location !== 'huangfeng') return { ok: false, days: 0, msg: '须身在黄枫谷方可受赐后脉灵眼泉地界。' };
        if (!s3IsHuangfengDisciple(S, p) || !s3.liTalkDone) return { ok: false, days: 0, msg: '须先与李化元谈过师徒名分（或在洞府页签下他的门规叙话）再领灵泉地帖。' };
        s3.cave = { node: 'huangfeng', ownerUid: p.uid, name: '太岳后脉灵眼洞府', qiBase: 2.1, secrecy: 32, fortifyBonus: 0, expandLv: 1, placedArrayId: null, garrisonItems: [] };
      } else {
        if (p.location !== 'tianxing') return { ok: false, days: 0, msg: '购地开泉须亲至天星宗坊市牙行立契（眼下不在天星宗坊市）。' };
        if (p.spiritStone < 110) return { ok: false, days: 0, msg: '城外那处小灵眼泉的地契与开山引泉杂费共需灵石 110 块，你只有 ' + (p.spiritStone || 0) + ' 块。' };
        p.spiritStone -= 110;
        s3.cave = { node: 'tianxing', ownerUid: p.uid, name: '天星城外灵眼洞府', qiBase: 2.0, secrecy: 28, fortifyBonus: 0, expandLv: 1, placedArrayId: null, garrisonItems: [] };
      }
      s3EnsureCavePlots(S, 2);
      Sref().addLifeLedger(S, p, { tag: '开辟洞府', text: '你在' + (FRX.Data.Nodes[s3.cave.node] || {}).name + '一带开辟灵眼之泉洞府，凿石室、引泉脉、辟出两畦青木灵田，自此有一处聚拢灵气的私密根基。' });
      return { ok: true, days: 7, msg: '七日凿石引泉，洞府落成！灵眼之泉聚拢四周灵气，石室清寂，泉畔新辟两畦灵田湿润肥厚。洞府有固定地界，日后种田、布阵与灵泉静修都须亲至' + (FRX.Data.Nodes[s3.cave.node] || {}).name + '地界方可。' };
    },

    expandCave(S) {
      const s3 = s3Ensure(S), p = S.people[S.playerUid];
      if (!s3.cave || s3.cave.ownerUid !== p.uid) return { ok: false, days: 0, msg: '你尚未开辟属于自己的灵泉洞府。' };
      if (p.location !== s3.cave.node) return { ok: false, days: 0, msg: '洞府地界不在脚下，扩建石室与灵田须亲至洞府所在地（' + (FRX.Data.Nodes[s3.cave.node] || {}).name + '）。' };
      const lv = s3.cave.expandLv || 1;
      if (lv >= 3) return { ok: false, days: 0, msg: '洞府已扩建至最大格局（灵眼主室、四畦灵田、炼丹静室与傀儡机枢房俱全），地脉泉眼容载已到极限。' };
      const coinNeed = lv === 1 ? 30 : 55, ironNeed = lv === 1 ? 4 : 8;
      if (p.spiritStone < coinNeed) return { ok: false, days: 0, msg: '扩建到第 ' + (lv + 1) + ' 级格局需灵石 ' + coinNeed + ' 块（眼下只有 ' + p.spiritStone + ' 块）。' };
      if (Sref().countItem(p, 'mat_tiejing') < ironNeed) return { ok: false, days: 0, msg: '扩建需铁精 ' + ironNeed + ' 块熔铸石门与机括（背包现有 ' + Sref().countItem(p, 'mat_tiejing') + ' 块），可在天星宗炼器坊市买到。' };
      p.spiritStone -= coinNeed;
      Sref().removeItem(p, 'mat_tiejing', ironNeed);
      s3.cave.expandLv = lv + 1;
      s3EnsureCavePlots(S, lv + 1 >= 3 ? 4 : 3);
      return { ok: true, days: 5, msg: '五日扩建完工：洞府格局升至第 ' + (lv + 1) + ' 级，灵田可用畦数增至 ' + (lv + 1 >= 3 ? 4 : 3) + ' 畦，聚灵效率与防御根基也随石室脉络拓宽而提升。' };
    },

    tuneSpring(S) {
      const s3 = s3Ensure(S), p = S.people[S.playerUid];
      if (!s3.cave || s3.cave.ownerUid !== p.uid) return { ok: false, days: 0, msg: '尚未开辟灵眼之泉洞府。' };
      if (p.location !== s3.cave.node) return { ok: false, days: 0, msg: '泉脉疏浚须在洞府地界亲自动手。' };
      if ((s3.cave.qiBase || 2) >= 3.4) return { ok: false, days: 0, msg: '灵眼泉脉已被你疏浚至眼下洞府能承受的极盛状态，灵气氤氲如雾，再引只会冲垮石室地脉。' };
      if (p.spiritStone < 8) return { ok: false, days: 0, msg: '布设引灵小旗与导气石槽需灵石 8 块，你囊中灵石不足。' };
      p.spiritStone -= 8;
      s3.cave.qiBase = +(s3.cave.qiBase + 0.25).toFixed(2);
      return { ok: true, days: 3, msg: '你花三日疏通泉脉岔道、理顺导气纹路，洞中灵气愈发温润浓郁（灵泉灵气 ' + s3.cave.qiBase.toFixed(2) + '）。' };
    },

    fortifyCave(S) {
      const s3 = s3Ensure(S), p = S.people[S.playerUid];
      if (!s3.cave || s3.cave.ownerUid !== p.uid) return { ok: false, days: 0, msg: '尚未开辟灵眼之泉洞府。' };
      if (p.location !== s3.cave.node) return { ok: false, days: 0, msg: '禁制须刻画在洞府山体与泉口上，须亲至洞府地界。' };
      const cap = s3.leiMet ? 90 : 50;
      if (s3.cave.secrecy >= cap) {
        return { ok: false, days: 0, msg: s3.leiMet ? '洞府隐蔽禁制已臻化境（' + cap + ' 点），寻常修士路过根本察觉不到灵气外泄。' : '你眼下会的粗浅遮掩禁制最多把洞府隐蔽撑到 ' + cap + ' 点。若能结识精通禁制的雷万鹤前辈指点几手，还能再往上提。' };
      }
      if (p.spiritStone < 6) return { ok: false, days: 0, msg: '布设遮掩灵纹与警示铜铃需耗灵石 6 块，你灵石不够。' };
      p.spiritStone -= 6;
      s3.cave.secrecy = Math.min(cap, s3.cave.secrecy + 10);
      s3.cave.fortifyBonus = (s3.cave.fortifyBonus || 0) + 4;
      return { ok: true, days: 3, msg: '三日布禁加固完成：洞府外禁制更严密，隐蔽升至 ' + s3.cave.secrecy + ' 点，整体护府防御也添了四分底气。' };
    },

    arrayPlace(S, place) {
      const s3 = s3Ensure(S), p = S.people[S.playerUid];
      if (!s3.cave || s3.cave.ownerUid !== p.uid) return { ok: false, days: 0, msg: '尚未开辟灵眼之泉洞府，无处布设这等大阵。' };
      if (p.location !== s3.cave.node) return { ok: false, days: 0, msg: '颠倒五行阵是布在固定阵基上的大阵，必须亲至洞府地界（' + (FRX.Data.Nodes[s3.cave.node] || {}).name + '）布设或拆卸。' };
      const c = s3.cave;
      if (place) {
        if (c.placedArrayId) return { ok: false, days: 0, msg: '洞府阵基上已经布着一套阵法了，先拆下收好再换别的，不能两套叠在一处。' };
        let id = null;
        if (Sref().countItem(p, 'array_wuxing_v2') > 0) id = 'array_wuxing_v2';
        else if (Sref().countItem(p, 'array_wuxing') > 0) id = 'array_wuxing';
        if (!id) {
          if (s3.qiPromiseDay && !s3.arrayReturned) return { ok: false, days: 0, msg: '你那套阵法器具此刻还在齐云霄手上改良，自然布不了。' };
          return { ok: false, days: 0, msg: '你背包里没有可布设的颠倒五行阵阵具（须先在天星宗秘店换得或购得残阵）。' };
        }
        const cost = id === 'array_wuxing_v2' ? 30 : 20;
        if (p.spiritStone < cost) return { ok: false, days: 0, msg: '布设这套大阵需往阵眼各嵌灵石共 ' + cost + ' 块作启动根基，你只有 ' + p.spiritStone + ' 块。' };
        p.spiritStone -= cost;
        Sref().removeItem(p, id, 1);
        c.placedArrayId = id;
        return { ok: true, days: 3, msg: '三日勘定八门方位、立下阵旗阵盘、嵌入阵眼灵石——' + (id === 'array_wuxing_v2' ? '改进后的' : '残缺的') + '颠倒五行阵在洞府外山谷轰然张开！雾气掩去路径，此地旁人再难寻见入口。注意：阵具已固定在洞府阵基上，离洞不可随身带着当护盾，搬走须拆阵。' };
      }
      if (!c.placedArrayId) return { ok: false, days: 0, msg: '洞府阵基上眼下没有布设颠倒五行阵。' };
      const id = c.placedArrayId;
      c.placedArrayId = null;
      Sref().addItem(p, id, 1);
      return { ok: true, days: 2, msg: '两日拆除阵旗阵盘、收回阵眼余灵，' + (id === 'array_wuxing_v2' ? '改进后的' : '残缺的') + '颠倒五行阵已重新收拢成箱回到你的背包里。若要迁去别处使用，须再花时日与灵石重新布设。' };
    },

    garrisonPuppet(S, add) {
      const s3 = s3Ensure(S), p = S.people[S.playerUid];
      if (!s3.cave || s3.cave.ownerUid !== p.uid) return { ok: false, days: 0, msg: '尚未开辟洞府。' };
      if (p.location !== s3.cave.node) return { ok: false, days: 0, msg: '指派或撤回守府傀儡须在洞府地界。' };
      const c = s3.cave;
      c.garrisonItems = c.garrisonItems || [];
      if (add) {
        const maxG = s3MaxPuppets(S, p);
        if (c.garrisonItems.length >= Math.max(2, maxG)) return { ok: false, days: 0, msg: '洞府机关槽眼下最多安顿 ' + Math.max(2, maxG) + ' 具守府傀儡（扩充神识与大衍决可增派；再多也调度不过来）。' };
        const popped = s3PopPuppet(p);
        if (!popped) return { ok: false, days: 0, msg: '背包里没有能驱动的完好傀儡机关兽（受损过重的傀儡须先修补）。' };
        c.garrisonItems.push(popped);
        return { ok: true, days: 0, msg: '一具机关傀儡兽已入洞府门内机关槽蛰伏。平时不耗灵石，遇敌闯洞才驱动扑杀。' };
      }
      if (!c.garrisonItems.length) return { ok: false, days: 0, msg: '洞府里眼下没有派驻守洞的傀儡。' };
      const item = c.garrisonItems.pop();
      Sref().addItem(p, item.id, 1, { durability: item.durability == null ? 100 : item.durability });
      return { ok: true, days: 0, msg: '已撤回一具守府傀儡回你的行囊，出门时可带走驱使。' };
    },

    repairPuppets(S) {
      const s3 = s3Ensure(S), p = S.people[S.playerUid];
      if (p.location !== 'tianxing' && !(s3.cave && s3.cave.ownerUid === p.uid && p.location === s3.cave.node && s3.cave.expandLv >= 3)) {
        return { ok: false, days: 0, msg: '修补机关傀儡须在天星宗炼器铺（或三级扩建后的洞府傀儡机枢房）进行。' };
      }
      const broken = (p.inv || []).filter(it => it.id === 'puppet_beast' && (it.durability == null || it.durability < 100));
      if (!broken.length) return { ok: false, days: 0, msg: '你行囊里的傀儡机关兽部件完好，没有需要修补的损伤。' };
      const needIron = broken.length * 2, needStone = broken.length * 4;
      if (Sref().countItem(p, 'mat_tiejing') < needIron || p.spiritStone < needStone) {
        return { ok: false, days: 0, msg: '修补 ' + broken.length + ' 具受损傀儡需铁精 ' + needIron + ' 块、灵石 ' + needStone + ' 块（现有铁精 ' + Sref().countItem(p, 'mat_tiejing') + ' 块、灵石 ' + p.spiritStone + ' 块）。' };
      }
      p.spiritStone -= needStone;
      Sref().removeItem(p, 'mat_tiejing', needIron);
      broken.forEach(it => { it.durability = 100; });
      return { ok: true, days: 2, msg: '两日换轴补甲、重刻传动灵纹，' + broken.length + ' 具傀儡机关兽已修回完好状态。' };
    },

    caveMeditate(S, days) {
      const s3 = s3Ensure(S), p = S.people[S.playerUid];
      const info = s3CaveInfo(S, p);
      if (!info || !info.atCave) return { ok: false, days: 0, msg: info ? '灵泉聚灵之地有固定地界，须身在洞府所在处（' + info.nodeName + '）静心吐纳才能引动泉脉灵气。' : '尚未开辟灵眼之泉洞府。' };
      if (p.realm !== '炼气' && p.realm !== '筑基') return { ok: false, days: 0, msg: '须先引气入体踏上仙途方可吐纳真元。' };
      const d = [7, 30, 90, 365].indexOf(Number(days)) >= 0 ? Number(days) : 30;
      return { ok: true, days: d, cultEnvQi: +(info.qi + 0.4).toFixed(2), msg: '你在灵眼之泉畔静室闭关 ' + d + ' 日，泉脉聚来的浓郁灵气顺着呼吸渗入经脉。' };
    },

    // ---------- 天星宗坊市与秘店竞卖 ----------
    buyTX(S, itemId, qty) {
      const s3 = s3Ensure(S), p = S.people[S.playerUid];
      s3.auctionOpened = true;
      if (p.location !== 'tianxing') return { ok: false, days: 0, msg: '须亲至天星宗坊市商铺交易。' };
      const priceMap = { puppet_beast: 18, mat_tiejing: 3.5, seed_zigui: 6, talisman_huodan: 2.5, talisman_dingshen: 9 };
      if (!(itemId in priceMap)) return { ok: false, days: 0, msg: '这货架上不卖此物。' };
      const n = Number(qty) === 2 ? 2 : 1;
      const have = s3.marketStock[itemId] || 0;
      if (have < n) return { ok: false, days: 0, msg: '铺子这一批货里只剩 ' + have + ' 件了，要等下一批补货。' };
      const cost = +(priceMap[itemId] * n).toFixed(1);
      if (p.spiritStone < cost) return { ok: false, days: 0, msg: '总价需灵石 ' + cost + ' 块，你只有 ' + p.spiritStone + ' 块。' };
      p.spiritStone = +(p.spiritStone - cost).toFixed(1);
      s3.marketStock[itemId] -= n;
      if (itemId === 'puppet_beast') s3AddPuppetToInv(S, p, n, 100);
      else Sref().addItem(p, itemId, n);
      return { ok: true, days: 0, msg: '你在天星宗炼器长街买下 ' + (FRX.Data.Items[itemId] || {}).name + ' ×' + n + '（花去灵石 ' + cost + ' 块），掌柜替你包好收入囊中。' };
    },

    bidSecretArray(S, mode) {
      const s3 = s3Ensure(S), p = S.people[S.playerUid];
      s3.auctionOpened = true;
      if (p.location !== 'tianxing') return { ok: false, days: 0, msg: '秘店竞卖会设在天星宗坊市深巷，须亲至现场才能举牌。' };
      if (s3.arrayTradeDone || s3WorldArrayTotal(S) > 0) return { ok: false, days: 0, msg: '那一套颠倒五行阵的残存器具在这场会上已有了主顾，世上不会再冒出第二套来。' };
      if (S.day < T_E032 - 180) return { ok: false, days: 0, msg: '秘店这场以古阵残器为压轴的竞卖会尚未开锣（约在越历 ' + Sref().yearNumOfDay(T_E032) + ' 年春前后设局）。你可先在坊市转转、备些灵石与灵药。' };
      if (S.day > T_E032 + 3 * DAY) {
        if (!s3.arrayTradeDone) {
          s3.arrayTradeDone = true; s3.arrayTradeBy = 'rival'; s3.arrayTradeDay = T_E032 + 3 * DAY;
        }
        return { ok: false, days: 0, msg: '你来得太迟了——那套残缺古阵早在前几场秘店会上就被一位神秘散修买家拍走，柜台里如今只剩些寻常符旗。' };
      }
      if (mode === 'herb') {
        if (p.spiritStone < 30) return { ok: false, days: 0, msg: '以千年紫桂花换药还须另付秘店入场与交割佣金灵石 30 块，你灵石不足（差 ' + (30 - p.spiritStone) + ' 块）。' };
        if (s3HerbStock(p, 1000, 'herb_zigui') < 1) {
          return { ok: false, days: 0, msg: '对方点名要一株药龄满千年的紫桂花入药。你手里还没有千年紫桂花（可在天星宗买紫桂花老桩种进灵泉灵田，用小绿瓶绿液分次浇灌催熟，约需十滴绿液方满千年药龄）。' };
        }
        const target = (p.inv || []).find(it => it.id === 'herb_zigui' && (it.ageYears || 0) >= 1000);
        if (target) { if ((target.count || 1) <= 1) p.inv.splice(p.inv.indexOf(target), 1); else target.count -= 1; }
        p.spiritStone -= 30;
      } else {
        if (p.spiritStone < 160) return { ok: false, days: 0, msg: '现场另有散修买家在竞价，压下他们的举牌价至少需灵石 160 块（你现在只有 ' + p.spiritStone + ' 块）。若手中有千年紫桂花，走以药换药的路子只需 30 块佣金。' };
        p.spiritStone -= 160;
      }
      s3.arrayTradeDone = true; s3.arrayTradeBy = 'player'; s3.arrayTradeDay = S.day;
      Sref().addItem(p, 'array_wuxing', 1);
      if (!s3.qiMet) {
        s3.qiMet = true; s3.qiMetDay = S.day;
        const qi = s3EnsureQi(S);
        qi.rel.affinity = (qi.rel.affinity || 16) + 6;
        Sref().addLifeLedger(S, qi, { tag: '初遇结友', text: '在天星宗秘店竞卖会上，齐云霄留意到了你手中这桩与古阵残器相关的交易，过来攀谈了几句，对这阵法残器颇感兴趣，与你说起元武国齐氏炼器的门路。' });
      }
      Sref().addLifeLedger(S, p, { tag: '秘店换阵', text: mode === 'herb' ? '你在天星宗秘店竞卖会上以一株千年紫桂花入药，换得一套残缺颠倒五行阵的阵图、阵旗与阵盘。会上结识的炼器世家子弟齐云霄，对这套古阵颇感兴趣。' : '你在天星宗秘店竞卖会上以一百六十块灵石力压旁家举牌，竞得残缺颠倒五行阵的阵具，结识了齐氏炼器世家子弟齐云霄。' });
      return { ok: true, days: 0, msg: '尘埃落定！那箱落满灰尘的阵旗阵盘与古阵图归入你手——残缺颠倒五行阵（须布阵地、耗灵石阵眼，非随身携带的护盾）。席上一位浓眉阔口、通身炼器世家做派的青年向你举杯致意，自称齐云霄，说这套古阵的残缺之处他家里藏书或有记载。' };
    },

    // ---------- 齐云霄、辛如音背景线与五年之约 ----------
    qiVisit(S) {
      const s3 = s3Ensure(S), p = S.people[S.playerUid];
      if (p.location !== 'tianxing') return { ok: false, days: 0, msg: '齐云霄此时在天星宗齐氏铺面活动，须亲至天星宗坊市方能见他。' };
      const qi = s3EnsureQi(S);
      if (!s3.qiMet) {
        s3.qiMet = true; s3.qiMetDay = S.day;
        s3.xinRumorHeard = true;
        qi.rel.affinity = (qi.rel.affinity || 16) + 6;
        Sref().addLifeLedger(S, p, { tag: '结交齐云霄', text: '你在天星宗齐氏炼器铺结识了齐云霄。此人豪爽重情、精研炼器与阵法，言谈间提及他正四处为一位红颜知己寻药——那女子天生龙吟之体，体弱命薄，寻常灵药只能续命，难除根厄。' });
        Sref().addLifeLedger(S, qi, { tag: '红颜寻药', text: '齐云霄近来常为辛姑娘的龙吟之体弱症寻药奔波，又在天星宗结识了一位同道修士。' });
        return { ok: true, days: 1, msg: '齐云霄待客极爽快，邀你在铺后茶炉旁坐下。言谈间他眉宇间掠过一丝愁色：原来他正为一位红颜知己的病奔波——辛姑娘天生龙吟之体，体弱命薄，古方灵药也只能勉强续命，根治极难。你记下了这桩人情，也心知病人体弱最忌外人知道底细，并未多问。' };
      }
      if (!s3.xinRumorHeard) s3.xinRumorHeard = true;
      qi.rel.affinity = Math.min(80, (qi.rel.affinity || 16) + 2);
      return { ok: true, days: 1, msg: '你与齐云霄又叙了半日阵法与炼器心得。他提起辛姑娘的身子，仍是那句「只能用药慢慢养着，我再多跑几处坊市寻古方药材」。他把人情看得很重，答应你的事定会放在心上。' };
    },

    qiEntrust(S) {
      const s3 = s3Ensure(S), p = S.people[S.playerUid];
      if (p.location !== 'tianxing') return { ok: false, days: 0, msg: '交托改阵须亲至天星宗与齐云霄当面交接器具。' };
      if (!s3.qiMet) return { ok: false, days: 0, msg: '你与齐云霄尚未结识，先登门拜访他攀谈结交后再托他改阵。' };
      if (s3.qiPromiseDay && s3.promiseOwnerUid !== p.uid) return { ok: false, days: 0, msg: '齐云霄近年正在专心替别的同道炼改古阵，抽不出第二个五年接同样的私活了。' };
      if (s3.qiPromiseDay && !s3.arrayReturned) return { ok: false, days: 0, msg: '你与齐云霄的五年之约尚未履行完毕，不必重复立约。' };
      if (s3.arrayReturned && s3.arrayReturnedDay != null) return { ok: false, days: 0, msg: '你的颠倒五行阵已经改进取回了，一套阵法也不必反复拆解重改。' };
      if (Sref().countItem(p, 'array_wuxing') <= 0) {
        if (Sref().countItem(p, 'array_wuxing_v2') > 0) return { ok: false, days: 0, msg: '你手里的已经是改进后的颠倒五行阵了，无需再改。' };
        return { ok: false, days: 0, msg: '你手上没有残缺颠倒五行阵阵具，拿什么请他改进？' };
      }
      const qi = s3EnsureQi(S);
      Sref().removeItem(p, 'array_wuxing', 1);
      Sref().addItem(qi, 'array_wuxing', 1);
      s3.qiPromiseDay = S.day;
      s3.qiPromiseDueDay = S.day + T_QI_5Y_DAYS;
      s3.promiseOwnerUid = p.uid;
      p.promises = p.promises || [];
      if (!p.promises.some(pr => pr.text.indexOf('五年之约') >= 0 && pr.text.indexOf('齐云霄') >= 0)) {
        p.promises.push({ text: '五年之约：五年后赴天星宗找齐云霄，取回他替你改进的颠倒五行阵。', day: S.day, kind: 'promise', done: false });
      }
      Sref().addLifeLedger(S, p, { tag: '立五年之约', text: '你把残缺颠倒五行阵的一箱阵图阵旗托给齐云霄，约定五年后今日来取他改进好的阵法。齐云霄拍胸口应下，说定要替你把八门生克之理补全。' });
      Sref().addLifeLedger(S, qi, { tag: '受托改阵', text: '齐云霄收下友人相托的残缺颠倒五行阵，立下五年之约，准备闭坊精研阵图将其残处一一补齐。' });
      return { ok: true, days: 2, msg: '残阵的一箱器具已当面点交齐云霄。他郑重应下五年之约：「五年之后，我必还你一座严丝合缝的颠倒五行阵！」（已记入人生手札的「江湖承诺与心誓」，期满前取不回成品，切勿逾期太久。）' };
    },

    qiCollect(S) {
      const s3 = s3Ensure(S), p = S.people[S.playerUid];
      if (p.location !== 'tianxing') return { ok: false, days: 0, msg: '赴五年之约取阵须亲至天星宗与齐云霄交割。' };
      if (!s3.qiPromiseDay || s3.promiseOwnerUid !== p.uid || s3.arrayReturned) return { ok: false, days: 0, msg: '你眼下没有与齐云霄待取的五年改阵之约。' };
      if (S.day < s3.qiPromiseDueDay) {
        const left = Math.ceil(s3.qiPromiseDueDay - S.day);
        return { ok: false, days: 0, noTime: true, msg: '还没到五年之期（尚余约 ' + left + ' 天）。齐云霄正在炼器坊里试刻最后一道阵纹，此刻取回的只是未成形的阵坯。' };
      }
      const qi = s3EnsureQi(S);
      if (Sref().countItem(qi, 'array_wuxing') <= 0) return { ok: false, days: 0, msg: '齐云霄翻遍工坊神色骤变——受托的残阵阵具不在原处，此事须另查下落（阵具下落异常，未凭空补发）。' };
      // 齐云霄五年行踪补账（只记世界真实的活动与传闻，深交辛如音留后续卷）
      if (!s3._qiFiveYearLogged) {
        s3._qiFiveYearLogged = true;
        Sref().addLifeLedger(S, qi, { tag: '五年磨剑', text: '这五年里齐云霄一半功夫耗在替友人改进颠倒五行阵上，另一半仍为天星宗与元武国坊市之间的炼器营生和辛姑娘的续命药奔波。阵法虽终于改好，他眼底也添了几分风霜。' });
      }
      Sref().removeItem(qi, 'array_wuxing', 1);
      Sref().addItem(p, 'array_wuxing_v2', 1);
      s3.arrayReturned = true; s3.arrayReturnedDay = S.day;
      (p.promises || []).forEach(pr => { if (pr.text.indexOf('五年之约') >= 0 && pr.text.indexOf('齐云霄') >= 0) pr.done = true; });
      Sref().addLifeLedger(S, p, { tag: '赴约取阵', text: '五年之期已满，你赴天星宗如约取回了齐云霄改进后的颠倒五行阵。残阵已补全为严整的八门大阵，阵旗阵盘焕然一新。齐云霄还托你日后若有门路，替他留意续命古方。' });
      return { ok: true, days: 2, msg: '五年之约，今日践诺！齐云霄推开库房门，抬出一套灵气内敛、阵纹繁复的全新阵具——改进后的颠倒五行阵已在你手中！他笑着说：「多拖了几年打磨功夫，好在没误了你的约。对了，若你在南边听到极珍奇的续命灵药消息，千万替我留意辛姑娘那份。」' };
    },

    qiGiveHerb(S) {
      const s3 = s3Ensure(S), p = S.people[S.playerUid];
      if (p.location !== 'tianxing') return { ok: false, days: 0, msg: '须亲至天星宗齐云霄处给药。' };
      if (!s3.qiMet) return { ok: false, days: 0, msg: '尚未结识齐云霄。' };
      if (s3.qiHerbHelped) return { ok: false, days: 0, msg: '你先前已赠过一味灵药帮他救急，这份人情齐云霄记在心里，一时也不好意思再收你的药了。' };
      const got = s3TakeHerbByAge(p, 80, 1, null, 999);
      if (!got) return { ok: false, days: 0, msg: '齐云霄要的是药性浑厚、药龄至少八十年的灵草作续命药引（你囊中达标的灵草不足）。' };
      s3.qiHerbHelped = true;
      s3.xinRumorHeard = true;
      const qi = s3EnsureQi(S);
      qi.rel.affinity = (qi.rel.affinity || 16) + 18;
      qi.rel.trust = (qi.rel.trust || 30) + 12;
      Sref().addLifeLedger(S, p, { tag: '赠药结善缘', text: '你赠了一株八十年以上药龄的灵草，解了齐云霄为辛姑娘寻药的燃眉之急。齐云霄感激莫名，直言这份情他记一辈子。你也由此看清：龙吟之体弱症靠灵药只能续命，她本人并未出面，对你的底细一无所知。' });
      Sref().addLifeLedger(S, qi, { tag: '受赠续命药', text: '齐云霄收到友人赠予的高年份灵药，暂时稳住了辛姑娘续命古方的一味主药缺口，对友人愈发推心置腹。' });
      return { ok: true, days: 1, msg: '齐云霄接过那株灵草，手指微微一颤，朝你深深一揖：「救命之恩不敢当，但这确实是眼下最要紧的一味药——我替她记下了，往后赴汤蹈火也不含糊！」（他与辛姑娘的深交来日尚远，此刻只是一份沉甸甸的人情。）' };
    },

    // ---------- E-033 千竹教林少主线与大衍决 ----------
    smithIntro(S) {
      const s3 = s3Ensure(S), p = S.people[S.playerUid];
      if (p.location !== 'tianxing') return { ok: false, days: 0, msg: '傀儡匠人的茶摊摆在天星宗坊市外街，须身在天星宗才能探听这段内情。' };
      if (s3.linStep === 0) {
        if (S.day < T_E033 - 120) return { ok: false, days: 0, msg: '外街茶摊眼下只谈寻常炼器生意，还没什么大动静（千竹教外逃之人的风波约在越历 ' + Sref().yearNumOfDay(T_E033) + ' 年前后自元武国边境传开）。' };
        s3.linStep = 1; s3.linIntroDone = true;
        Sref().addLifeLedger(S, p, { tag: '千竹教风声', text: '在天星宗外街听一位流落的老傀儡匠提起：元武国千竹教近年为继承权闹得血雨腥风，前任教主之子林少主（人称林师兄）流落在外，以传授傀儡秘术为名网罗外乡修士，实则设局极狠，有好几个前去投奔的修士离奇失踪了。' });
        return { ok: true, days: 1, msg: '茶棚角落，一位满手老茧的老傀儡匠压低声音对你说起元武国千竹教的内乱：前任教主之子林少主（林师兄）流落在外，正四处招揽傀儡术传人。老匠人浑浊的眼睛盯着你说：「后生仔，那人前年在临县收的三个徒弟，一个都没再露过面。他送帖子请你去城外废庄『品鉴古傀儡』时，多留十个心眼。」（此姓林的少主，与黄枫谷里那位姓叶的管事毫无干系。）' };
      }
      return { ok: true, days: 0, msg: s3.linKilled ? '老匠人听说林少主已经伏诛，唏嘘过后松了口气，敬了你一碗粗茶。' : (s3.linStep === 3 ? '林少主的局已被你破过一回，老匠人对你的手段佩服得紧。' : '老匠人的警告犹在耳边：林少主以古傀儡为饵设局，切莫托大。') };
    },

    linSetPuppets(S, n) {
      const s3 = s3Ensure(S), p = S.people[S.playerUid];
      const maxP = s3MaxPuppets(S, p);
      const owned = (p.inv || []).filter(it => it.id === 'puppet_beast' && (it.durability == null || it.durability) >= 25).length;
      s3.battlePuppets = Math.max(0, Math.min(Number(n) || 0, maxP, owned));
      return { ok: true, days: 0, msg: '本次出战拟带机关傀儡兽 ' + s3.battlePuppets + ' 具（你目前最多能分神驱策 ' + maxP + ' 具，完好可用的有 ' + owned + ' 具；每具出战驱策需耗灵石 2 块）。' };
    },

    linFight(S, mode) {
      const s3 = s3Ensure(S), p = S.people[S.playerUid];
      if (p.location !== 'tianxing') return { ok: false, days: 0, msg: '林少主的局设在城外废庄一带，须人在天星宗才能赴约。' };
      if (s3.linKilled || (S.people.npc_lin_shaozhu && S.people.npc_lin_shaozhu.dead)) return { ok: false, days: 0, msg: '林少主已经死了，死人不会再设局请你喝茶。' };
      if (s3.linStep < 1) return { ok: false, days: 0, msg: '你还没探听到林少主与傀儡品鉴局的来路，先去外街老匠摊打听清楚再动身。' };
      if (S.day < (s3.linCooldownUntil || 0)) return { ok: false, days: 0, msg: '上次交手后对方藏进了暗处舔伤口，他的耳目还在盯梢，约莫再过 ' + Math.ceil(s3.linCooldownUntil - S.day) + ' 日才会重新露头。' };
      if (S.stage) return { ok: false, days: 0, msg: '眼前还有未了之事，先把当前对局了结。' };
      if (p.realm === '凡人') return { ok: false, days: 0, msg: '你一身凡人皮肉去赴修仙邪修夺舍之局，连反抗的余地都没有。至少修至炼气有成、备好法器符箓再来。' };

      const l = s3EnsureLin(S);
      l.dead = false; l.deathDay = null; l.deathCause = null;
      l.realm = '筑基'; l.layer = 0; l.subStage = '初期'; l.maxHp = 330; l.hp = 330; l.maxMp = 620; l.mp = 620; l.spiritSense = 66;
      // 傀儡随身机关匣（控尸/驱傀消耗品）与法器符箓，玉简置于玄铁贴身暗袋（火雷不毁、世界唯一）
      l.inv = [
        { id: 'puppet_beast', count: 1, durability: 100 },
        { id: 'item_feijian', count: 1 },
        { id: 'talisman_huodan', count: 4 },
        { id: 'mat_tiejing', count: 5 },
        { id: 'pill_yangjing', count: 3 }
      ];
      if (s3WorldCount(S, 'book_dayan') === 0) l.inv.push({ id: 'book_dayan', count: 1 });
      l.spiritStone = 75;

      const affordable = Math.floor((p.spiritStone || 0) / 2);
      const maxP = s3MaxPuppets(S, p);
      const owned = (p.inv || []).filter(it => it.id === 'puppet_beast' && (it.durability == null || it.durability) >= 25).length;
      const usedP = Math.max(0, Math.min(s3.battlePuppets || 0, maxP, owned, affordable));
      p.spiritStone = +(p.spiritStone - usedP * 2).toFixed(1);
      s3.dingshenUsed = false;
      if (Sref().countItem(p, 'talisman_dingshen') > 0) {
        Sref().removeItem(p, 'talisman_dingshen', 1);
        s3.dingshenUsed = true;
      }

      const st = FRX.Stages.Combat.startCombat(S, 'npc_lin_shaozhu', {
        title: mode === 'trap' ? '千竹教死局 · 废庄夺舍局' : '城外松林 · 林少主发难',
        art: 'battlefield', intent: 'kill',
        intro: '废庄残破的门槛后，林少主抚掌走出来，脸上不见半分被人撞破羞怒，只有猫戏老鼠般的笑：「道友既有灵眼洞府与好傀儡，何不把你的躯壳和神识都借给我用几年？」'
      });
      if (!st || st.ok === false) return { ok: false, days: 0, msg: (st && st.msg) || '无法进入斗法。' };

      let openerDmg = 0;
      if (usedP > 0) {
        openerDmg = usedP * 52;
        st.foeSnap.hp = Math.max(8, st.foeSnap.hp - openerDmg);
        st.log.unshift('随行的 ' + usedP + ' 具机关傀儡兽听神识令下骤然发难，机括弩矢与灵火喷管齐射，先给林少主一轮迎头痛击（-' + openerDmg + ' 气血）！');
      }
      if (s3.dingshenUsed) {
        st.foeSnap._guardShield = 0;
        st.log.unshift('你预先扣在掌心的定神符亮起清光，护住灵台识海——对方刚扑上来的摄魂迷识阴风被清光一荡，寸寸碎裂！');
      } else if (mode === 'trap') {
        p.hp = Math.max(12, Math.round(p.hp * 0.88));
        st.foeSnap._guardShield = 30;
        st.log.unshift('你不慎踏入对方预先布下的迷魂阵眼，神识微滞、脚下拌蒜，开局便吃了暗亏（自身气血损去一成二，林少主护身气盾成形）！');
      } else {
        st.log.unshift('你未入废庄门槛，只把话头约在庄外松林开阔处——对方再诡谲的奇门埋伏也施展不开。');
      }
      s3.activeCombat = { uid: 'npc_lin_shaozhu', ownerUid: p.uid, startDay: S.day, puppetsUsed: usedP, mode: mode || 'careful' };
      s3.linAttempts += 1;
      return { ok: true, combat: true, days: 0, msg: '战端起！' + (usedP > 0 ? '傀儡先行齐射建功（耗灵石 ' + (usedP * 2) + ' 块）！' : '') + (s3.dingshenUsed ? '定神符清光护住了你的心神。' : '') };
    },

    recoverDayan(S) {
      const s3 = s3Ensure(S), p = S.people[S.playerUid];
      const l = S.people.npc_lin_shaozhu;
      if (!l || !l.dead || !s3.linKilled) return { ok: false, days: 0, msg: '眼下没有可回废庄收敛的林少主遗物。' };
      if (Sref().countItem(p, 'book_dayan') > 0) return { ok: false, days: 0, msg: '《大衍决》古玉简已经在你的包里了，不必再跑第二趟。' };
      if (S.day - (s3.linDeathDay != null ? s3.linDeathDay : S.day) > 20) return { ok: false, days: 0, msg: '距林少主殒命已过二十多日，废庄遗骸与随葬物遭野物散修翻捡、阴湿侵蚀，暗袋玉简上的灵纹早已磨灭散佚。' };
      const lGrave = (S.graves || []).find(g => g.personUid === 'npc_lin_shaozhu');
      const inGrave = lGrave ? (lGrave.buriedItems || []).find(it => it.id === 'book_dayan') : null;
      if (Sref().countItem(l, 'book_dayan') <= 0 && !inGrave) {
        return { ok: false, days: 0, msg: '原物的玉简已不在废庄尸骸与旧冢之中（已被后来翻捡之人取走）。' };
      }
      if (Sref().countItem(l, 'book_dayan') > 0) {
        Sref().removeItem(l, 'book_dayan', 1);
      } else if (inGrave) {
        lGrave.buriedItems = lGrave.buriedItems.filter(it => it !== inGrave);
      }
      Sref().addItem(p, 'book_dayan', 1);
      s3.dayanOwned = true;
      return { ok: true, days: 1, msg: '你重返城外废庄，撬开林少主贴身内衬下暗藏的玄铁小匣——古玉简《大衍决》静静躺在里面，灵气未损！你将它贴身收好。' };
    },

    studyDayan(S) {
      const s3 = s3Ensure(S), p = S.people[S.playerUid];
      const hasOrig = Sref().countItem(p, 'book_dayan') > 0;
      const hasCopy = Sref().countItem(p, 'book_dayan_copy') > 0;
      if (!hasOrig && !hasCopy) return { ok: false, days: 0, msg: '你手中既没有《大衍决》原玉简，也没有手抄副本，无从参研。' };
      const days = hasOrig ? 8 : 14;
      if (!(p.dayanJue && p.dayanJue.intro)) {
        p.dayanJue = { intro: true, layer: 0, learnedDay: S.day };
        p.spiritSense = (p.spiritSense || 40) + 6;
        Sref().addLifeLedger(S, p, { tag: '大衍御傀', text: '你参悟《大衍决》古玉简中的分神御傀心法，识海仿佛被一柄无形刻刀分出数缕清神细丝——可同时驱动更多机关傀儡而毫不紊乱。更高深的层次还需往后的真元神识根基来磨。' });
        return { ok: true, days, msg: (hasOrig ? '你依古玉简中烙入识海的韵律参悟八日' : '你捧着缺了神识烙印的手抄副本，苦熬十四日逐字推演了口诀') + '——《大衍决》分神御傀心法初成！神识上限更凝练（神识 +6），如今你最多可同时分神驱策 ' + s3MaxPuppets(S, p) + ' 具傀儡机关兽。更深一层的功境，非一时三刻能够跨越。' };
      }
      if (s3.dayanReviews < 3) {
        s3.dayanReviews += 1;
        p.spiritSense = (p.spiritSense || 40) + 1;
        return { ok: true, days: 4, msg: '你再花四日温习分神御傀法门，将每一缕分神的收放打磨得更圆融（神识微增 1 点，连日参研所得有限）。' };
      }
      return { ok: false, days: 0, msg: '入门心法你已嚼得烂熟，再反复翻玉简只是默念旧字，长进不了。剩下的大衍深层功境，得等真元与神识更深厚之后的水磨功夫。' };
    },

    copyDayan(S) {
      const s3 = s3Ensure(S), p = S.people[S.playerUid];
      if (Sref().countItem(p, 'book_dayan') <= 0) return { ok: false, days: 0, msg: '你手中没有《大衍决》原玉简可对照抄录（只有抄本不能再辗转抄录，错讹太多）。' };
      if (p.spiritStone < 4) return { ok: false, days: 0, msg: '抄录神识功法需购特制吸墨玉页与安神砂，共耗灵石 4 块，你灵石不够。' };
      p.spiritStone -= 4;
      Sref().addItem(p, 'book_dayan_copy', 1);
      return { ok: true, days: 12, msg: '十二日屏气凝神逐字摹写，你抄成一份《大衍决》手抄副本。原玉简仍稳稳收在你的包里；副本可供另一人依字句参悟（无原玉简神识烙印，入门须多花一倍时日）。' };
    },

    // ---------- E-034 雷万鹤、于坤、金色书页与三转重元功 ----------
    leiTrade(S, mode) {
      const s3 = s3Ensure(S), p = S.people[S.playerUid];
      if (S.day < T_E034_OPEN) return { ok: false, days: 0, msg: '雷万鹤前辈眼下尚未到越国南境这一带访友采药（约越历 ' + Sref().yearNumOfDay(T_E034_OPEN) + ' 年前后可在天星宗外的山泽碰到他）。' };
      if (p.location !== 'tianxing') return { ok: false, days: 0, msg: '雷万鹤暂居天星宗外一处山泽别院养伤采药，须亲至天星宗地界前往拜会。' };
      const lei = s3EnsureLei(S);
      if (mode === 'herb') {
        if (s3.leiFormulaKnown && s3.leiMet) return { ok: false, days: 0, msg: '雷万鹤已经把培元古方传给了你，他拍着你肩膀说古方传一个也是传，叫你好好用灵药温养根基，别乱磕来路不明的猛药。' };
        const got = s3TakeHerbByAge(p, 60, 1, null, 999);
        if (!got) return { ok: false, days: 0, msg: '雷万鹤眼下要祛寒毒、温养旧伤，点名缺一株药龄六十载以上的灵草入药（你囊中达标的灵草不足）。' };
        s3.leiMet = true; s3.leiFormulaKnown = true;
        lei.rel.affinity = (lei.rel.affinity || 10) + 20;
        Sref().addLifeLedger(S, p, { tag: '雷氏古方', text: '你在山泽间以灵药助结丹前辈雷万鹤解了旧伤寒毒之困。雷万鹤性子爽快，拿一份珍藏的培元古丹古方与你相易，还顺手点教你灵药培育的水土诀窍和几道防身禁制手法。' });
        return { ok: true, days: 4, msg: '雷万鹤收下灵草煎服，脸上灰败气散了大半，哈哈大笑：「小道友够意思！丹药换人情，老头子我不吃亏！」他提笔把一张培元古丹丹方默给你，又教你几手布设洞府禁制与灵药水土养护的巧劲（洞府隐蔽上限提升至 90，洞府页可炼培元古丹）。' };
      }
      if (s3.leiFormulaKnown) return { ok: false, days: 0, msg: '培元古方已在你手里了，雷万鹤不肯再收你的灵石卖第二回。' };
      if (p.spiritStone < 28) return { ok: false, days: 0, msg: '厚礼求购古方抄诀需灵石 28 块，你只有 ' + p.spiritStone + ' 块。' };
      p.spiritStone -= 28;
      lei.spiritStone = (lei.spiritStone || 0) + 28; // 灵石付给雷万鹤本人，入账守恒
      s3.leiMet = true; s3.leiFormulaKnown = true;
      lei.rel.affinity = (lei.rel.affinity || 10) + 10;
      Sref().addLifeLedger(S, p, { tag: '求购古方', text: '你备了二十八块灵石作厚礼求见结丹前辈雷万鹤，换得一份培元古丹丹方，并向他请教了灵药培育与禁制布置的门道。' });
      return { ok: true, days: 3, msg: '雷万鹤接过灵石掂了掂，倒也痛快：「你这娃娃虽没现成灵草，胜在诚心。」他默写培元古方给你，又指点了几句禁制与灵药培育的心得（洞府隐蔽上限提升至 90，洞府页可炼培元古丹）。' };
    },

    brewPeiyuan(S) {
      const s3 = s3Ensure(S), p = S.people[S.playerUid];
      if (!s3.leiFormulaKnown) return { ok: false, days: 0, msg: '你尚未得到雷万鹤的培元古方，巧妇难为无米之炊。' };
      const inOwnCave = s3.cave && s3.cave.ownerUid === p.uid && p.location === s3.cave.node;
      if (!inOwnCave) return { ok: false, days: 0, msg: '培元古丹药性醇厚，须在你自家灵眼洞府静室里引灵泉水温火慢炼（不能在赶路途中露天开炉）。' };
      if (s3HerbStock(p, 3, null) < 2) return { ok: false, days: 0, msg: '一炉培元古丹需两株药龄满三年的灵草作主药（你囊中达标的灵草不足两株）。' };
      if (p.spiritStone < 2) return { ok: false, days: 0, msg: '开炉温养地火符与灵泉引子需灵石 2 块，你灵石不足。' };
      s3TakeHerbByAge(p, 3, 2, null, null);
      p.spiritStone -= 2;
      const rate = Math.min(0.9, 0.58 + (p.alchSkill || 20) * 0.004 + (s3.cave.expandLv >= 3 ? 0.08 : 0));
      if (rng().chance(S, rate)) {
        Sref().addItem(p, 'pill_peiyuan', 2);
        return { ok: true, days: 2, msg: '两日炉火文武相济，一炉雷氏培元古丹开鼎——成丹两粒，粒粒圆润饱满！此丹专供筑基期温养液化真元、疏通丹渣淤结。' };
      }
      Sref().addItem(p, 'pill_peiyuan', 1);
      p.danzhaFertilizer = (p.danzhaFertilizer || 0) + 1;
      return { ok: true, days: 2, msg: '两日后炉盖揭开，药香里夹着一丝焦糊味——火候稍急，两味灵草只凝住了一粒成形丹丸（剩下一半药力化作一份丹渣肥，你已顺手收好）。' };
    },

    yuKunInteract(S, mode) {
      const s3 = s3Ensure(S), p = S.people[S.playerUid];
      if (p.location !== 'huangfeng') return { ok: false, days: 0, msg: '于坤师兄弟此刻在黄枫谷当值，须身在山门方可与他往来。' };
      const yu = s3EnsureYuKun(S);
      if (mode === 'talk') {
        s3.yuKunMet = true; s3.yuKunTalks += 1;
        yu.rel.affinity = (yu.rel.affinity || 20) + 4;
        const first = !s3._yuKunTipDone;
        s3._yuKunTipDone = true;
        if (first) {
          Sref().addLifeLedger(S, p, { tag: '同门交游', text: '你与师门同门于坤来往论道，谈及画符与丹道，于坤性子和缓，私下向你提点了两件事：一是后山师娘常年病弱，若得年份适中的灵草孝敬最合师门人情；二是附近山泽有位结丹雷前辈精研古丹方与禁制，可留意结交。' });
        }
        return { ok: true, days: 1, msg: first
          ? '于坤拉着你聊了半日火弹符笔法与丹道火候，言语间提点你：「李师叔面冷心热，最疼师娘。你若得两株像样的灵草给师娘调养，比送什么金银玩意儿都强。另外天星宗外头有位结丹的雷前辈，一手古方丹道和禁制手段了得。」'
          : '你与于坤又切磋了一番画符手法与同门近况，关系更熟稔了些。' };
      }
      // 制一批初中级符箓
      if (p.spiritStone < 3) return { ok: false, days: 0, msg: '采买一炉画符用的上好符纸、丹砂与灵兽血需折灵石 3 块，你灵石不够。' };
      p.spiritStone -= 3;
      let extra = 0;
      if (Sref().countItem(p, 'item_jinzhibi') > 0) extra = 1; // 金竺笔加持
      Sref().addItem(p, 'talisman_huodan', 3 + extra);
      Sref().addItem(p, 'talisman_jingang', 2);
      return { ok: true, days: 1, msg: '你闭门屏息画了一日符纸，朱砂落笔如有神——得火弹符 ' + (3 + extra) + ' 张、金刚符 2 张！' + (extra ? '（袖中那支金竺笔笔锋聚灵，让你的火弹符多成了一道。）' : '') };
    },

    requestGoldPage(S, offerExtraHerb) {
      const s3 = s3Ensure(S), p = S.people[S.playerUid];
      if (p.location !== 'huangfeng') return { ok: false, days: 0, msg: '金色书页收在李化元洞府的藏书格中，须亲至黄枫谷求见。' };
      if (!s3IsHuangfengDisciple(S, p)) return { ok: false, days: 0, msg: '李化元藏室里的东西只给门下正经弟子观看，外派散修不便问津。' };
      if (!s3.liTalkDone) return { ok: false, days: 0, msg: '你与李化元连正式师徒名分都没坐下来谈过，怎么好开口进他内室挑书页？先找他叙定师徒名分。' };
      if (s3.goldPageObtained || s3WorldCount(S, 'item_jinshu') > 0) return { ok: false, days: 0, msg: '那一页金色书页已经取出藏室了，不会再从李化元处冒出第二页。' };
      if (S.day < T_E034_OPEN) return { ok: false, days: 0, msg: '李化元藏室开启整理还需时日（约越历 ' + Sref().yearNumOfDay(T_E034_OPEN) + ' 年前后这段静修岁月里，那几页上古残页才轮得到你翻阅）。' };
      if (s3.madamFavor < 1) {
        if (offerExtraHerb) {
          const got = s3TakeHerbByAge(p, 10, 2, null, 999);
          if (!got) return { ok: false, days: 0, msg: '补献师娘调养药引需两株药龄满十年的灵草（你囊中达标的灵草不足两株）。' };
          s3.madamFavor = 1;
        } else {
          return { ok: false, days: 0, needFavor: true, msg: '李化元手指敲着桌面，慢悠悠道：「藏书阁第三格倒是有几页我师门传下来的金字老纸，只是近来你师娘病体反复，我正愁没有好药引压着药性。你做晚辈的，空口白牙来借？」（若先前会谈未献药，可在此补献两株十年以上灵草再求。）' };
        }
      }
      s3.goldPageObtained = true;
      s3.goldPageHolderUid = p.uid;
      Sref().addItem(p, 'item_jinshu', 1);
      Sref().addLifeLedger(S, p, { tag: '金页入手', text: '因你先前对师娘治病有赠药的情分，李化元准你进藏室第三格翻看，你从中挑选取走了那张薄如蝉翼、古篆暗金的金色书页。它与你在血色禁地所得的银色书页质地迥异，却隐隐有同一种古篆气韵。' });
      return { ok: true, days: 2, msg: '李化元见你懂礼数、对师娘孝心到了，终于点头带你去藏室第三格。几页残纸里，你挑中了那张金光隐隐的古篆书页——入手温润，上面的字句隐约与银色书页同源，却又比银页多出一大篇更深奥的总诀！（金色书页已入背包，若身上还有银色书页，可到洞府「古篆参解」一处对照参研。）' };
    },

    mergeJinYin(S) {
      const s3 = s3Ensure(S), p = S.people[S.playerUid];
      const hasGold = Sref().countItem(p, 'item_jinshu') > 0;
      const hasSilver = Sref().countItem(p, 'item_yinshu') > 0;
      if (!hasGold) return { ok: false, days: 0, msg: '你手里没有金色书页。' };
      if (!hasSilver) return { ok: false, days: 0, msg: '只有金色书页仍缺一半印证：你试了许多法子，金页上那层细密古篆就像被锁死一般读不通顺。它似乎与另一页银色薄页本是一套上下篇，非把两页凑在一处用火煅银页显纹比对，才能解出后面的口诀。' };
      p.sanZhuan = { known: true, stage: 'held_unstarted', intent: false };
      s3.jinYinMerged = true;
      Sref().addLifeLedger(S, p, { tag: '三转重元诀', text: '你以灵火微烤银色书页，表层银壳软化脱落，内里竟显露出纯金般的古篆！你再将金页与银页内层金纹并排对照，两篇残缺古篆终于拼合成一篇完整的《三转重元功》口诀。你心头剧震，又赶紧把两份书页分毫不少地收进贴身处——原来这功法这般霸道！' });
      return { ok: true, days: 5, msg: '五日火煅对比、古篆互证，银色书页的表层银壳下果然露出金色真文！金、银两页天衣无缝地拼合出一篇完整的《三转重元功》总诀！（金银两张书页实物仍完好保存在你背包中，未毁未丢。）你刚读完第一页就倒吸一口凉气：这功法讲究在真元最浑厚之时自行散功重修……' };
    },

    ponderSanZhuan(S) {
      const s3 = s3Ensure(S), p = S.people[S.playerUid];
      if (!p.sanZhuan || !p.sanZhuan.known) return { ok: false, days: 0, msg: '你尚未参解出完整的三转重元功口诀（须金银两页书页俱在方能拼合）。' };
      if (p.sanZhuan.intent) return { ok: false, days: 0, msg: '重修的利害关系你早已想透：三转重元功眼下只是熟记在心的方略。你境界仍在筑基，原本身修为没有折损分毫。' };
      p.sanZhuan.intent = true;
      p.sanZhuanInsight = true;
      Sref().addLifeLedger(S, p, { tag: '暂缓散功', text: '你参透了三转重元功：此法须待筑基后期真元凝练到顶、散功重修三次压缩真元，方能大幅提高结丹把握。如今你初入筑基，盲目散功就是自毁前程。你只记下其中压缩真元的精微关窍（剑诀与真元凝练得更纯），把日后是否重修的念头暂且压在了心底。' });
      return { ok: true, days: 10, msg: '十日闭门推演，你把这篇霸道的功法里里外外看了个透——「散功重修」四字看得你后背发凉：若现在自散真元，辛苦得来的筑基境立刻就要跌回炼气，以你目前浅薄根基绝无异议是找死！你只取其中纯化压缩真元的关窍融入平日吐纳与剑诀运使（真元凝练更精纯，日后修炼真元略得助益），并记下「来日若至筑基后期，再议重修之事」。当前境界与修为分毫未损！' };
    },

    // 界面推钟后收尾钩子（由 UI 在 advanceDays 后调用）
    afterTimePass(S) {
      const s3 = s3Ensure(S), p = S.people[S.playerUid];
      if (p.dead) return;
      this.sync(S);
    },

    // 日结钩子（由 CanonTrack.tickDaily 调用；纯账本自走，绝不推时钟）
    daily(S) {
      s3Ensure(S);
      if (S.day < 4 * DAY) return; // 越历前四年 S3 尚未开场，省开销
      this.sync(S);
      // 后台正史韩立（非玩家手动操控）在筑基之后自走 E-032～E-034 与五年之约取阵
      const hl = S.people.npc_hanli;
      if (!hl || !hanLiHealthySoul(hl) || isPlayerHanLiManual(S, hl)) return;
      if (!s3Ensure(S).bgE032Done) {
        // 每年小瓶私域药池自然累积已在既有正史账中推进；此处仅按时间锚点与真实筑基状态触发
      }
      s3BgHanLi(S, hl, s3Ensure(S));
    },

    // 供后台结算或测试直接指定随机分支的确定性入口（forceLinWin: true/false 可选）
    bgTickHanLi(S, hl, forceLinWin) {
      return s3BgHanLi(S, hl, s3Ensure(S), forceLinWin);
    }
  };


  // 后台韩立正史自走（E-032 → E-033 → E-034 → 五年之约到期取改进阵）
  function s3BgHanLi(S, hl, s3, forceLinWin) {
    const ct = S.world.canonTrack;
    const cw = S.world.canonWorld || (FRX.Engine.CanonTrack && FRX.Engine.CanonTrack.ensureCanonWorld ? FRX.Engine.CanonTrack.ensureCanonWorld(S) : null);
    // 1. E-032 李化元会谈与灵眼泉洞府、秘店残阵、初遇齐云霄立约
    if (!s3.bgE032Done && S.day >= T_E032) {
      if (hl.realm !== '筑基') {
        // 未筑基则顺延，不逆时序抢先开府
        return;
      }
      s3.bgE032Done = true;
      hl.mentorLi = true;
      hl.lingSpringCave = { node: 'huangfeng', name: '太岳后脉灵眼洞府' };
      if (!hl.sectLingQi || hl.sectLingQi === '普通灵气') hl.sectLingQi = '灵眼之泉洞府';
      Sref().addLifeLedger(S, hl, { tag: '师门赐泉', text: '韩立筑基后与李化元正式会谈，献上灵草为道侣治病，确立师徒名分，受赐灵眼之泉开辟洞府。李化元收灵草时嘴碎小气，转头却替他在后脉泉眼布了道护持禁制。' });
      // 秘店残阵：若世上尚未有残阵且小瓶私域药池储备足够，则以千年灵药换药换得
      const herbPool = (cw && cw.herbPool != null) ? cw.herbPool : 0;
      if (!s3.arrayTradeDone && s3WorldArrayTotal(S) === 0 && herbPool >= 1000 && S.day <= T_E032 + 3 * DAY) {
        cw.herbPool = herbPool - 1000;
        s3.arrayTradeDone = true; s3.arrayTradeBy = 'hanli'; s3.arrayTradeDay = S.day;
        Sref().addLifeLedger(S, hl, { tag: '秘店残阵', text: '韩立以秘法催熟的一味千年灵药换得秘店中无人识货的残缺颠倒五行阵器具，并在会上结识了齐氏炼器子弟齐云霄。' });
        // 齐云霄立五年之约并接手残阵改进
        const qi = s3EnsureQi(S);
        s3.qiMet = true; s3.qiMetDay = S.day;
        qi.rel.affinity = (qi.rel.affinity || 16) + 10;
        Sref().addItem(qi, 'array_wuxing', 1); // 韩立直接交托残阵器具，器具入齐云霄背包
        s3.qiPromiseDay = S.day;
        s3.qiPromiseDueDay = S.day + T_QI_5Y_DAYS;
        s3.promiseOwnerUid = hl.uid;
        hl.promises = hl.promises || [];
        if (!hl.promises.some(pr => pr.text.indexOf('五年之约') >= 0 && pr.text.indexOf('齐云霄') >= 0)) {
          hl.promises.push({ text: '五年之约：五年后向齐云霄取回改进后的颠倒五行阵。', day: S.day, kind: 'promise', done: false });
        }
        s3.xinRumorHeard = true;
        Sref().addLifeLedger(S, qi, { tag: '受托改阵', text: '齐云霄收下韩立以灵药换来的残缺颠倒五行阵，立下五年之约，承诺替他将阵法残处补齐。' });
      } else if (!s3.arrayTradeDone && s3WorldArrayTotal(S) > 0) {
        Sref().addLifeLedger(S, hl, { tag: '残阵旁落', text: '韩立到秘店时得知那套颠倒五行阵残具已被他人捷足先登换走，虽觉可惜，也未强求，转而与齐氏炼器的齐云霄结下了一分交情。' });
        s3.arrayTradeDone = true;
      }
    }

    // 2. E-033 千竹教林少主来袭夺舍 → 韩立二次守舍反杀（带重试一次；大衍决全世界唯一）
    if (s3.bgE032Done && !s3.bgE033Done) {
      const ready = S.day >= T_E033 || (s3.bgE033RetryDay != null && S.day >= s3.bgE033RetryDay);
      if (ready) {
        // 准备度：筑基修为、随身符宝、法器与神识共同决定
        let winP = 0.68;
        winP += Math.min(0.16, ((hl.spiritSense || 50) - 50) * 0.003);
        if (Sref().countItem(hl, 'fubao_jingguangzhuan') > 0 || Sref().countItem(hl, 'fubao_wangwujian') > 0 || s3EnsureHasAnyFubao(hl)) winP += 0.08;
        if (forceLinWin !== true && forceLinWin !== false) {
          // 常规随机掷骰
        }
        const won = (forceLinWin === true) ? true : (forceLinWin === false ? false : rng().chance(S, Math.min(0.88, winP)));
        s3EnsureLin(S);
        const lin = S.people.npc_lin_shaozhu;
        if (won) {
          s3.bgE033Done = true; s3.bgE033DoneAt = S.day;
          if (!lin.dead) {
            ClockKillForBg(S, lin, '设局谋夺韩立躯壳，反被韩立借法器符宝破阵击杀');
          }
          s3.linDeathDay = S.day;
          if (Sref().countItem(lin, 'book_dayan') > 0) Sref().removeItem(lin, 'book_dayan', 1);
          if (s3WorldCount(S, 'book_dayan') === 0) {
            Sref().addItem(hl, 'book_dayan', 1);
            hl.dayanJue = { intro: true, layer: 0, learnedDay: S.day };
            Sref().addLifeLedger(S, hl, { tag: '二次守舍', text: '韩立识破了千竹教林少主以傀儡传承为饵的杀局，在对方强行入侵神识夺舍时凭借剑诀法器与符宝将其反杀——这已是他第二次在夺舍之祸里守住心神活了下来。他在林少主贴身玄铁匣中搜出《大衍决》，参悟后通了分神御傀法门。' });
          } else {
            Sref().addLifeLedger(S, hl, { tag: '反杀强敌', text: '韩立反杀了设局入侵的千竹教林少主，搜走了对方的傀儡法器，但《大衍决》原玉简早已不在此人身上。' });
          }
          s3.linKilled = true;
        } else {
          // 反杀未遂：韩立重伤脱身（扣气血但绝不用重伤跳死规避，除非气血过低走正常死亡）
          hl.hp = Math.max(18, Math.round((hl.maxHp || 300) * 0.42));
          lin.hp = Math.round(lin.maxHp * 0.4);
          if (!s3.bgE033RetryDay) {
            s3.bgE033RetryDay = S.day + 90;
            Sref().addLifeLedger(S, hl, { tag: '傀儡邪修劫', text: '林少主以傀儡设局引韩立入彀，图谋夺取其躯壳。韩立苦战一番虽毁对方一具主力傀儡，却未能当场杀尽，身负重伤借遁术脱身，回家闭门舔伤，誓报此仇。' });
          } else {
            // 第二次仍未杀掉：林少主率残部远遁元武国腹地，带走其随身玉简
            s3.bgE033Done = true;
            lin.location = 'wuli'; // 远走偏僻小地界藏匿
            if (s3WorldCount(S, 'book_dayan') === 0 && Sref().countItem(lin, 'book_dayan') === 0) {
              Sref().addItem(lin, 'book_dayan', 1); // 玉简随林少主本人远走，仍归此人所有，绝不复制
            }
            Sref().addLifeLedger(S, hl, { tag: '邪修远遁', text: '韩立二次设局围杀林少主未果，林少主带着残存傀儡与秘典仓皇遁出越国边境，消失在人海之中。韩立闭关重修损伤，将这笔账暂时记下。' });
          }
        }
      }
    }

    // 3. E-034 雷万鹤古方、于坤交游、金页与三转重元功（须银页在手方能金银互证）
    if (s3.bgE032Done && !s3.bgE034Done && S.day >= T_E034) {
      s3.bgE034Done = true;
      hl.leiFormulaKnown = true; // 只记在韩立个人身上，不点亮玩家共享的 brewPeiyuan 开关
      s3.yuKunMet = true;
      s3EnsureLei(S); s3EnsureYuKun(S);
      if (S.day >= T_E034_OPEN) {
        if (s3WorldCount(S, 'item_jinshu') === 0) {
          Sref().addItem(hl, 'item_jinshu', 1);
        }
        if (Sref().countItem(hl, 'item_yinshu') > 0) {
          hl.sanZhuan = { known: true, stage: 'held_unstarted', intent: true };
          hl.sanZhuanInsight = true;

          Sref().addLifeLedger(S, hl, { tag: '金银合璧', text: '韩立以早年孝敬师娘的人情从李化元处换得金色书页，与血色禁地所得的银色书页相互火煅印证，解出完整《三转重元功》与剑诀高深总纲。参透其中散功重修之法后，他只暗记关窍、萌生未来重修之意，眼下仍专心温养筑基境界，并未贸然自废功力。' });
        } else {
          hl.sanZhuan = { known: false, stage: 'incomplete', intent: false };
          Sref().addLifeLedger(S, hl, { tag: '金页残篇', text: '韩立从李化元处得了一页金色古篆残页，但手中没有与之相配的银色书页，古篆口诀多处断层无法贯通，只能暂且收起留待他日寻觅契机。' });
        }
      } else {
        s3.bgE034Done = false; // 时间尚未到金页开启段，留待下次日结再补
      }
    }

    // 4. 五年之约到期取改进阵（韩立后台自走：若为他本人立约且尚未取回，到期后赴约）
    if (s3.qiPromiseDay && s3.promiseOwnerUid === hl.uid && !s3.arrayReturned && S.day >= s3.qiPromiseDueDay + 15) {
      const qi = s3EnsureQi(S);
      if (Sref().countItem(qi, 'array_wuxing') > 0) {
        Sref().removeItem(qi, 'array_wuxing', 1);
        Sref().addItem(hl, 'array_wuxing_v2', 1);
        s3.arrayReturned = true; s3.arrayReturnedDay = S.day;
        (hl.promises || []).forEach(pr => { if (pr.text.indexOf('五年之约') >= 0) pr.done = true; });
        Sref().addLifeLedger(S, hl, { tag: '五年践约', text: '五年之期满，韩立亲赴元武国找到齐云霄，取回了改进后的颠倒五行阵。齐云霄阵法修为大涨，却也为了替辛姑娘寻药清减了许多。韩立将阵法收好，只暗记此份人情。' });
      }
    }
  }

  function s3EnsureHasAnyFubao(p) {
    return (p.inv || []).some(it => { const d = FRX.Data.Items[it.id]; return d && d.cat === 'fubao'; });
  }
  function ClockKillForBg(S, person, cause) {
    if (!person.dead && FRX.Engine.Clock && FRX.Engine.Clock.killPerson) {
      FRX.Engine.Clock.killPerson(S, person, cause, 'npc_hanli');
    } else if (!person.dead) {
      person.dead = true; person.hp = 0; person.deathDay = S.day; person.deathCause = cause;
    }
  }


  // ==================== S4-A「燕家堡与血祭之变」（E-035～E-037，v0.10.0）====================
  // 正典锚点（游戏总纲 24.18）：
  //  E-035 第245–252章：董萱儿同行（李化元受红拂撮合，韩立抗拒）、燕如嫣兄妹比试争风、燕翎堡重逢伪装少妇墨彩环；
  //  E-036 第253–262章（T0 世界锁死）：燕家老祖倒戈鬼灵门血祭七派弟子，王蝉血灵大法，董萱儿受田不缺方向波及走向合欢宗线；
  //        只锁「倒戈、血祭爆发、七派大批死伤、魔道撕破脸」，不锁具体七派弟子名单；韩立个人脱身与结仇属 T2 个人际遇。
  //  E-037 第263–271章：宣乐征调守灵矿，傀儡+大衍决御敌，阵地终告崩盘；矿下古修士遗迹四件 L1 实物（死一件少一件）：
  //        ①血玉蜘蛛卵 2 枚（绝非噬金虫）②大挪移令全服唯一枚 ③五色小圆珠（百年慢功不可一粒洗灵根）④古传送阵实体遗迹与坐标（绝不可揣包带走）。
  //  时间口径：底表括号「越历19」指入谷第 19 年，官方越历 = 越历60年(day=0) + 19 = 越历79年；UI 一律走 formatDay / yearNumOfDay。
  const T_E035 = Math.round(19.0 * DAY);        // 燕翎堡夺宝大会开筵（越历79年）
  const T_E035_CLOSE = T_E035 + 90 * DAY;       // 夺宝大会正会窗口（逾期大会落幕，但世界自走照常）
  const T_E036 = Math.round(19.12 * DAY);       // 燕家倒戈与秘境血祭爆发（约开筵后 44 天）
  const T_E037 = Math.round(19.4 * DAY);        // 灵矿战事白热化锚点（血祭后约百日）
  const S4_RELIC_INIT = [
    { id: 'token_dayan_shift', count: 1, label: '五色古骸掌中大挪移令' },
    { id: 'pearl_wuse', count: 1, label: '五色古骸伴生五色小圆珠' },
    { id: 'egg_blood_spider', count: 1, label: '石龛中的血玉蜘蛛卵（其一）' },
    { id: 'egg_blood_spider', count: 1, label: '石龛中的血玉蜘蛛卵（其二）' }
  ];

  function s4Ensure(S) {
    if (!S.world.canonTrack) S.world.canonTrack = { steps: {}, events: {}, zones: {} };
    const ct = S.world.canonTrack;
    if (!ct.s4) {
      ct.s4 = {
        companionMode: null, dongMet: false, dongAffinity: 15, dongWarnedPlayer: false, roadTalkDone: false,
        fairOpened: false, duelDone: false, duelWon: false, duelOpponent: null, fairLootClaimed: false,
        yanRuyanMet: false, yanRuyanFavor: 0, lastFairMarketMonth: -1,
        fairStock: { talisman_yufeng: 8, talisman_dingshen: 4, puppet_beast: 4, mat_tiejing: 10, talisman_huodan: 16 },
        mchStage: 0, mchMetByPlayer: false, mchQuestionAnswer: null, mchFate: null, mchSafeAway: false, mchSilverGifted: 0,
        bloodSacrifice: false, bloodDay: null, ghostAlliance: false, wangchanRevealed: false, dongTaken: false, dongFate: null,
        sectCasualties: 0, bgE035Done: false, bgE035Day: null, bgBloodDone: false,
        playerInSecret: false, playerBloodDone: false, playerBloodMode: null, playerEscapedBlood: false,
        wangchanGrudgePlayer: false, playerKilledWangchanBlow: false, bloodEscapeAttempts: 0,
        mineEnlisted: false, mineWaves: 0, mineFortify: 20, mineCollapsed: false, mineCollapsedDay: null, mineKills: 0,
        mineBattlePuppets: 1, activeCombat: null, lastOutcome: null, lastMineReport: null,
        relicPile: S4_RELIC_INIT.map(x => ({ id: x.id, count: x.count, label: x.label })),
        relicExploreCount: 0, ruins: { discovered: false, discoveredDay: null, coordText: '燕翎堡西脉矿道第七岔下三百丈·五行古石室', fixedNode: 'yanling', intact: true, foundByUids: [] },
        bgHanliInSecret: false, bgHanliEscaped: false, bgHanliEscapeDone: false, hlWangchanGrudge: false, bgMineDone: false, hlRelicTakenIds: []
      };
    }
    // 预建本段相关 NPC 实体（仅缺失时补建，保证他们一开局就在各自地域自主活动）
    if (!S.people.npc_dongxuaner) s4EnsureDong(S);
    if (!S.people.npc_yanruyan) s4EnsureYanRuyan(S);
    if (!S.people.npc_wangchan) s4EnsureWangchan(S);
    if (!S.people.npc_mocaihuan) s4EnsureMocaihuan(S);
    if (!S.people.npc_xuanle) s4EnsureXuanle(S);
    return ct.s4;
  }

  // 全服指定 L1 实物计数：在世与已故人物背包 + 坟冢陪葬品 + 尚未出土的遗迹龛台堆（不含任何账本虚数）
  function s4WorldItemCount(S, itemId) {
    let n = 0;
    Object.keys(S.people || {}).forEach(uid => {
      (S.people[uid].inv || []).forEach(it => {
        if (it.id === itemId) n += Math.max(0, it.count == null ? 1 : it.count);
      });
    });
    (S.graves || []).forEach(g => {
      (g.buriedItems || []).forEach(it => {
        if (it.id === itemId) n += Math.max(0, it.count == null ? 1 : it.count);
      });
    });
    (S.stashes || []).forEach(st => { if (st && !st.opened) (st.items || []).forEach(it => { if (it.id === itemId) n += Math.max(0, it.count == null ? 1 : it.count); }); });
    const s4 = S.world.canonTrack && S.world.canonTrack.s4;
    if (s4 && Array.isArray(s4.relicPile)) {
      s4.relicPile.forEach(it => {
        if (it.id === itemId) n += Math.max(0, it.count == null ? 1 : it.count);
      });
    }
    return n;
  }

  // 从遗迹龛台堆原子取出实物放进获得者背包（先核龛台实物，再扣龛台，再入背包，一进一出绝不复制）
  function s4TakeFromPile(S, target, itemId, n, extra) {
    const s4 = s4Ensure(S);
    n = n || 1;
    let avail = 0;
    s4.relicPile.forEach(it => { if (it.id === itemId) avail += (it.count || 0); });
    if (avail < n) return { ok: false, taken: 0 };
    let left = n;
    for (let i = s4.relicPile.length - 1; i >= 0 && left > 0; i--) {
      const slot = s4.relicPile[i];
      if (slot.id !== itemId) continue;
      const c = slot.count || 0;
      const take = Math.min(c, left);
      if (take >= c) s4.relicPile.splice(i, 1);
      else slot.count = c - take;
      left -= take;
    }
    if (itemId === 'egg_blood_spider') {
      // 每枚蜘蛛卵独立成对象，温养进度各自独立（传 extra 使 addItem 不合并堆叠）
      for (let i = 0; i < n; i++) Sref().addItem(target, itemId, 1, Object.assign({ incubateDays: 0 }, extra || {}));
    } else {
      Sref().addItem(target, itemId, n, extra);
    }
    return { ok: true, taken: n };
  }

  function s4EnsureDong(S) {
    const d = s3MakeNpc(S, 'npc_dongxuaner', {
      name: '董萱儿', role: '掩月宗红拂门下女修（奉师门之命与黄枫谷交好）', realm: '筑基', subStage: '初期', rootKey: 'wood', rootLabel: '木灵根',
      age: 27, maxHp: 320, maxMp: 640, spiritSense: 72, spiritStone: 90, silver: 80, location: 'yanling', affinity: 15,
      personality: { riskAversion: 38, greed: 42, curiosity: 74, righteousness: 46, pride: 78 },
      rel: { affinity: 15, trust: 25, fear: 0, respect: 20 }
    });
    if (!d._s4Init) {
      d._s4Init = true;
      Sref().addItem(d, 'talisman_yufeng', 3);
      Sref().addItem(d, 'pill_yangjing', 4);
      Sref().addLifeLedger(S, d, { tag: '红拂之托', text: '董萱儿受师门红拂之意与黄枫谷李化元一系结伴远行，师门长辈言语间隐隐有撮合道侣双修之意。' });
    }
    return d;
  }
  function s4EnsureYanRuyan(S) {
    const y = s3MakeNpc(S, 'npc_yanruyan', {
      name: '燕如嫣', role: '燕家直系天之骄女', realm: '筑基', subStage: '中期', rootKey: 'fire', rootLabel: '火灵根',
      age: 24, maxHp: 350, maxMp: 620, spiritSense: 70, spiritStone: 120, silver: 100, location: 'yanling', affinity: 10,
      personality: { riskAversion: 32, greed: 40, curiosity: 62, righteousness: 44, pride: 88 },
      rel: { affinity: 10, trust: 20, fear: 0, respect: 25 }
    });
    if (!y._s4Init) {
      y._s4Init = true;
      Sref().addItem(y, 'item_feijian', 1);
      Sref().addLifeLedger(S, y, { tag: '燕氏天骄', text: '燕如嫣为燕家本代最出挑的年轻修士之一，性情高傲，家族盛会与各族子弟往来中自有其一席之地与宗族重担。' });
    }
    return y;
  }
  function s4EnsureWangchan(S) {
    const w = s3MakeNpc(S, 'npc_wangchan', {
      name: '王蝉', role: '鬼灵门少主（魔道精锐首领）', realm: '筑基', subStage: '后期', rootKey: 'fire', rootLabel: '暗灵根（魔道邪功）',
      age: 29, lifespanYears: 240, maxHp: 640, maxMp: 980, spiritSense: 118, spiritStone: 260, silver: 200, location: 'yanling', affinity: -35,
      personality: { riskAversion: 30, greed: 80, curiosity: 58, righteousness: 5, pride: 92 },
      rel: { affinity: -35, trust: 5, fear: 0, respect: 30 }
    });
    if (!w._s4Init) {
      w._s4Init = true;
      Sref().addItem(w, 'pill_yangjing', 5);
      Sref().addItem(w, 'talisman_yufeng', 2);
    }
    return w;
  }
  function s4EnsureMocaihuan(S) {
    // 墨彩环为纯凡人（无灵根，绝不写成有灵根或练气士）
    const m = s3MakeNpc(S, 'npc_mocaihuan', {
      name: '布衣少妇', role: '携母避居的外乡妇人（凡人）', realm: '凡人', subStage: '', rootKey: 'none', rootLabel: '无灵根（凡人）',
      age: 26, lifespanYears: 82, maxHp: 65, maxMp: 0, spiritSense: 5, spiritStone: 0, silver: 14, location: 'yanling', affinity: 8,
      personality: { riskAversion: 62, greed: 18, curiosity: 60, righteousness: 66, pride: 68 },
      rel: { affinity: 8, trust: 12, fear: 18, respect: 10 }
    });
    m.maxMp = 0; m.mp = 0; m.layer = 0; m.realm = '凡人';
    if (!m._s4Init) {
      m._s4Init = true;
      Sref().addLifeLedger(S, m, { tag: '避祸远走', text: '自墨府当年风波之后，她带着母亲改换布衣荆钗、以少妇妆扮在外乡避居，从不轻易对人提起自己的闺名。' });
    }
    return m;
  }
  function s4EnsureXuanle(S) {
    return s3MakeNpc(S, 'npc_xuanle', {
      name: '宣乐', role: '七派灵矿征调执事修士', realm: '筑基', subStage: '中期', rootKey: 'metal', rootLabel: '金灵根',
      age: 52, maxHp: 390, maxMp: 680, spiritSense: 74, spiritStone: 140, location: 'yanling', affinity: 12,
      personality: { riskAversion: 35, greed: 52, curiosity: 45, righteousness: 52, pride: 60 }
    });
  }
  function s4EnsureMoRaider(S) {
    const m = s3MakeNpc(S, 'npc_mo_raider', {
      name: '鬼灵门血刀先锋', role: '魔道攻矿精锐修士', realm: '筑基', subStage: '初期', rootKey: 'fire', rootLabel: '暗灵根',
      age: 39, maxHp: 305, maxMp: 520, spiritSense: 56, spiritStone: 35, location: 'yanling', affinity: -40,
      personality: { riskAversion: 40, greed: 80, curiosity: 30, righteousness: 8, pride: 65 }
    });
    m.location = 'yanling';
    m.maxHp = 305; m.hp = Math.max(40, m.hp > m.maxHp ? m.maxHp : m.hp); if (m.hp < 60) m.hp = m.maxHp;
    m.maxMp = 520; m.mp = 520;
    m.realm = '筑基'; m.layer = 0; m.subStage = '初期';
    m.inv = [{ id: 'item_feijian', count: 1 }, { id: 'pill_yangjing', count: 2 }, { id: 'mat_tiejing', count: 4 }];
    m.spiritStone = 35; m.dead = false; m.deathDay = null; m.deathCause = null;
    return m;
  }

  // 世界 T0 大势推进：燕家倒戈、血祭爆发、董萱儿被带往合欢宗方向（不锁具体弟子名单，伤亡按在场准备度账本抽象结算）
  function s4TriggerBloodWorld(S, forceCasualtySeed) {
    const s4 = s4Ensure(S);
    if (s4.bloodSacrifice) return false;
    s4.bloodSacrifice = true; s4.bloodDay = S.day;
    s4.ghostAlliance = true; s4.wangchanRevealed = true; s4.bgBloodDone = true;
    s4.dongTaken = true; s4.dongFate = 'hehuan_tianbuque_line';
    const d = S.people.npc_dongxuaner;
    if (d && !d.dead) {
      d.location = 'tianxing'; // 离开燕翎堡险地，转入合欢宗/元武方向势力范围账本（不在本包续写她后续细节）
      Sref().addLifeLedger(S, d, { tag: '魔道劫影', text: '燕家秘境血祭骤起，董萱儿在混乱中受迷魂媚术与外来魔门势力波及，被一股指向合欢宗方向的势力带走，此后命运与燕翎堡渐行渐远。' });
    }
    const wc = s4EnsureWangchan(S);
    wc.location = 'yanling';
    // 七派弟子伤亡按准备度模型结算（只统计抽象群体伤亡数，不点名锁死正典未指定角色）
    const baseDeaths = (forceCasualtySeed != null ? forceCasualtySeed : rng().int(S, 38, 72));
    s4.sectCasualties = baseDeaths;
    // 墨彩环为凡人，察觉城中风声不对即随商队携母提前北迁（绝不死于燕家血祭核心圈）
    const m = s4EnsureMocaihuan(S);
    if (!m.dead) {
      m.location = 'jiayuan'; // 地域账本迁离燕翎堡，公开叙事写「随商队往越京方向官道避祸」
      m._s4AwayYanling = true;
      if (s4.mchStage >= 3 && s4.mchStage < 4) s4.mchStage = 4; // 已相认叙旧的，临别茶叙自然完成道别
      s4.mchSafeAway = true;
    }
    if (S.playerRumors) {
      S.playerRumors.unshift({ id: 'pr_s4blood_' + S.day, day: S.day, text: '【越国惊天剧变】燕家堡夺宝大会忽起滔天血案：燕家老祖勾结鬼灵门倒戈，于秘境设血祭大阵屠戮七派赴会弟子！鬼灵门少主王蝉率魔道精锐现身，七派死伤惨重，魔道与七派至此彻底撕破脸皮！', truthKnown: true, truth: true, place: 'yanling' });
      if (S.playerRumors.length > 60) S.playerRumors.length = 60;
    }
    Sref().addLifeLedger(S, S.people[S.playerUid], { tag: '燕家血变', text: '燕家堡盛会骤成修罗场：燕家老祖与鬼灵门密谋倒戈，以夺宝大会为饵发动血祭屠戮七派弟子，王蝉与血灵大法之名震动越国，魔道正式撕破脸皮（死伤约 ' + s4.sectCasualties + ' 名赴会修士，具体名录无人能够点清）。' });
    return true;
  }

  // 韩立后台正史自走（只在韩立存活、灵魂未夺舍且非玩家手动操控时执行）
  function s4BgHanli(S) {
    const s4 = s4Ensure(S);
    const hl = S.people.npc_hanli;
    if (!hl || !hanLiHealthySoul(hl)) return;
    // E-035 背景韩立同行与墨彩环相逢
    if (!s4.bgE035Done && S.day >= T_E035 && hl.realm === '筑基') {
      s4.bgE035Done = true; s4.bgE035Day = S.day;
      s4.bgHanliInSecret = true;
      s4EnsureDong(S); s4EnsureYanRuyan(S); s4EnsureMocaihuan(S);
      Sref().addLifeLedger(S, hl, { tag: '燕翎同行', text: '韩立受李化元师门之命与董萱儿结伴远赴燕家堡夺宝大会，对师门隐晦撮合之意只作不知；会上见识了燕如嫣等燕氏子弟的风采，更在堡中邂逅一位已作少妇妆扮的故人——墨彩环。' });
    }
    // E-036 背景韩立凭迷魂先机从血灵大法包围脱身，与王蝉首结死仇
    if (s4.bloodSacrifice && !s4.bgHanliEscapeDone) {
      // 韩立须已入秘境或随大会在场；若未筑基不参与秘境核心，安全在外围
      if (hl.realm !== '筑基') {
        s4.bgHanliEscapeDone = true; s4.bgHanliEscaped = true;
      } else {
        let winP = 0.78 + Math.min(0.12, Math.max(-0.2, ((hl.spiritSense || 60) - 60) * 0.004));
        if (Sref().countItem(hl, 'talisman_yufeng') > 0) winP += 0.08;
        const okEscape = rng().chance(S, Math.min(0.94, winP));
        s4.bgHanliEscapeDone = true;
        s4EnsureWangchan(S);
        if (okEscape) {
          s4.bgHanliEscaped = true;
          s4.hlWangchanGrudge = true;
          hl.hp = Math.max(20, Math.round(hl.maxHp * 0.72));
          hl.wangchanBloodGrudge = true;
          Sref().addLifeLedger(S, hl, { tag: '血灵围杀', text: '血祭爆发当夜，韩立凭借对迷魂手段的敏锐嗅觉提前窥破杀机，在王蝉血灵大法的重重包围中拼死撕开一线缺口夺路脱走。虽侥幸捡回性命，却与这位鬼灵门少主初次交手便结下了不死不休的血仇。' });
          Sref().addLifeLedger(S, S.people.npc_wangchan, { tag: '脱网之鱼', text: '王蝉在燕家血祭大阵中亲自盯上的黄枫谷小辈竟凭机敏与遁术从血灵大法下逃走，令他大为光火，将此人姓名死死记在心里。' });
        } else {
          // 原著兜底：韩立主角命数极硬，即便首轮受阻也重伤血遁逃出，不提前死在燕家（避免正典大崩坏）
          s4.bgHanliEscaped = true; s4.hlWangchanGrudge = true;
          hl.hp = Math.max(15, Math.round(hl.maxHp * 0.45));
          Sref().addLifeLedger(S, hl, { tag: '血海逃生', text: '韩立在血祭大阵突围时被血灵大法余波扫中，拼着吐血重伤催动秘术遁入山林，总算甩掉鬼灵门追兵，与王蝉结下死仇。' });
        }
      }
    }
    // E-037 背景韩立参与灵矿守卫并在阵地崩盘时进古遗迹取剩余实物（玩家提前取走则其扑空，绝不复制）
    if (s4.bgHanliEscapeDone && !s4.bgMineDone && S.day >= T_E037 + 12) {
      s4.bgMineDone = true;
      if (!s4.mineCollapsed) { s4.mineCollapsed = true; s4.mineCollapsedDay = S.day; }
      if (!hl.dead) {
        const gotNames = [];
        // 大挪移令：仅当龛台尚存实物才取
        if (s4WorldCountPileOnly(S, 'token_dayan_shift') > 0) {
          s4TakeFromPile(S, hl, 'token_dayan_shift', 1);
          s4.hlRelicTakenIds.push('token_dayan_shift'); gotNames.push('大挪移令');
        }
        // 血玉蜘蛛卵：原著线韩立带走 1 枚（若龛台尚有剩余）；玩家已全拿则其拿不到
        if (s4WorldCountPileOnly(S, 'egg_blood_spider') > 0) {
          s4TakeFromPile(S, hl, 'egg_blood_spider', 1);
          s4.hlRelicTakenIds.push('egg_blood_spider'); gotNames.push('血玉蜘蛛卵');
        }
        if (!s4.ruins.discovered) { s4.ruins.discovered = true; s4.ruins.discoveredDay = S.day; }
        s4.ruins.foundByUids.push(hl.uid);
        Sref().addLifeLedger(S, hl, { tag: '矿底遗迹', text: gotNames.length
          ? '韩立曾被宣乐等执事征调守卫灵矿，凭傀儡与大衍决分神之术苦撑战线；魔道攻势终破阵地，他趁乱深入矿脉下方寻到古修士遗迹，取得' + gotNames.join('与') + '，并探明了地下古传送阵的所在与形制。'
          : '韩立曾参与灵矿守卫战并趁乱进入矿下古修士遗迹，然而五色古骸石龛中的重宝已被人捷足先登，他只探明记录了那座古传送阵遗迹的位置与形制，未见大挪移令踪影。' });
      }
    }
  }
  function s4WorldCountPileOnly(S, itemId) {
    const s4 = s4Ensure(S);
    return s4.relicPile.filter(it => it.id === itemId).reduce((acc, it) => acc + Math.max(0, it.count || 0), 0);
  }

  const S4 = {
    T_E035, T_E035_CLOSE, T_E036, T_E037,
    ensure: s4Ensure,

    // 供测试与调试精确驱动的时间窗口信息
    windowInfo(S) {
      s4Ensure(S);
      return {
        yearFair: Sref().yearNumOfDay(T_E035), yearBlood: Sref().yearNumOfDay(T_E036), yearMine: Sref().yearNumOfDay(T_E037),
        fairOpen: S.day >= T_E035 - 30 * DAY && S.day <= T_E035_CLOSE,
        bloodStarted: !!s4Ensure(S).bloodSacrifice, mineCollapsed: !!s4Ensure(S).mineCollapsed
      };
    },

    relicCount(S, itemId) { return s4WorldItemCount(S, itemId); },
    pileCount(S, itemId) { return s4WorldCountPileOnly(S, itemId); },
    maxMinePuppets(S, p) { return s3MaxPuppets(S, p || S.people[S.playerUid]); },

    // 统一界面收尾/存档前同步：处理战斗落幕回执与傀儡战损、跨世隔离（绝不自行推进时钟）
    sync(S) {
      const s4 = s4Ensure(S), p = S.people[S.playerUid];
      if (!p) return;
      if (s4.activeCombat && s4.activeCombat.ownerUid !== p.uid) s4.activeCombat = null;
      if (s4.activeCombat && !S.stage) {
        const ac = s4.activeCombat;
        s4.activeCombat = null;
        const out = s4.lastOutcome && s4.lastOutcome.tag === ac.tag ? s4.lastOutcome.outcome : (p.dead ? 'dead' : 'unknown');
        s4.lastOutcome = null;
        if (ac.kind === 'blood_escape') {
          s4.bloodEscapeAttempts += 1;
          if (!p.dead) {
            s3DamagePuppets(p, ac.puppetsUsed || 0, out === 'win' || out === 'foe_plot_fled' ? 20 : 40);
            if (out === 'player_fled' || out === 'foe_plot_fled') {
              s4.playerBloodDone = true; s4.playerEscapedBlood = true; s4.playerInSecret = false;
              s4.playerBloodMode = out === 'foe_plot_fled' ? 'force_plot_fled' : 'fled_battle';
              s4.wangchanGrudgePlayer = true;
              p.location = 'yanling'; // 已突围至燕翎堡外围山野，脱离秘境核心包围
              Sref().addLifeLedger(S, p, { tag: '血祭脱身', text: out === 'foe_plot_fled'
                ? '燕家秘境血祭之夜，你凭手头真本事硬撼王蝉，竟将这位不可一世的鬼灵门少主打得重伤祭出血灵替身遁走！趁魔门阵脚大乱，你毫不恋战抽身掠出秘境，扬长而去。王蝉经此一战记住了你的模样，死仇已结。'
                : '燕家秘境血祭之夜，你且战且走，抓住血灵大阵换气的空档施展遁术甩开追兵，从秘境修罗场里硬生生杀出一条血路。与鬼灵门少主王蝉这一照面，已是不死不休的梁子。' });
            } else if (out === 'win') {
              // 玩家若在他人路径击杀强敌（兜底），也视为突围成功
              s4.playerBloodDone = true; s4.playerEscapedBlood = true; s4.playerInSecret = false; s4.wangchanGrudgePlayer = true;
              p.location = 'yanling';
              Sref().addLifeLedger(S, p, { tag: '血海杀出', text: '你从燕家血祭包围中杀出重围，脚下踏着魔修尸骸逃出生天。' });
            } else if (out === 'defeated' || out === 'dead') {
              if (!p.dead) {
                // 重伤逃生或死里逃生（ combat 的败北四要素可能已改了 p.location，尊重其安全落点）
                s4.playerBloodDone = true;
                s4.playerEscapedBlood = true;
                s4.playerInSecret = false;
                s4.playerBloodMode = 'wounded_escape';
                s4.wangchanGrudgePlayer = true;
                Sref().addLifeLedger(S, p, { tag: '重伤脱险', text: '血祭突围一战你棋差一着，身受重伤、险些丧命，所幸对方主力被其余方向的突围弟子牵制，你带着一身伤咬牙爬出了燕家地界。王蝉之名在你心里成了一根拔不掉的毒刺。' });
              }
            }
          }
        } else if (ac.kind === 'mine_wave') {
          if (!p.dead) {
            s3DamagePuppets(p, ac.puppetsUsed || 0, out === 'win' ? 16 : 34);
            if (out === 'win') {
              s4.mineWaves += 1; s4.mineKills += 1;
              p.spiritStone = +((p.spiritStone || 0) + 12).toFixed(1);
              s4.lastMineReport = '第 ' + s4.mineWaves + ' 波守矿告捷！你带人守住了一段坑道，宗门执事清点战功发下 12 块灵石赏格。魔道攻势正一波比一波猛，后方已有动摇迹象。';
              Sref().addLifeLedger(S, p, { tag: '灵矿守御', text: '灵矿守卫战中，你驱使傀儡与法器击溃一波魔道攻矿修士（累计守御 ' + s4.mineWaves + ' 波），领取军功灵石 12 块。魔道后续援军正源源不断涌来。' });
            } else {
              s4.lastMineReport = '这一波攻矿魔修势大，你未能守住坑道，带伤退了下来。';
            }
            // 守住两波或灵矿大势告急时，阵地总崩盘随世界大势开启（玩家仍可选择立即撤入矿道探索遗迹）
            if (s4.mineWaves >= 2 && !s4.mineCollapsed) {
              s4.mineCollapsed = true; s4.mineCollapsedDay = S.day;
              s4.lastMineReport += ' 外围主峰防线已被魔道大队攻破，灵矿阵地终告崩盘！眼下矿道深处乱成一锅粥——正是潜入地下古修士遗迹的时机！';
            }
          }
        }
      }
    },

    // 日结钩子（挂 CanonTrack.tickDaily；绝不自行推进世界时钟）
    daily(S) {
      const s4 = s4Ensure(S);
      if (S.day < T_E035 - 60 * DAY) return;
      this.sync(S);
      // 1. 世界自走：燕家夺宝大会开启（区域 T1 窗口）
      if (!s4.bgE035Done && S.day >= T_E035) {
        s4.bgE035Done = true; s4.bgE035Day = S.day;
        const s3obj = FRX.Engine.CanonTrack.S3;
        const hall = s4EnsureDong(S);
        hall.location = 'yanling';
        s4EnsureYanRuyan(S); s4EnsureMocaihuan(S);
      }
      // 2. 坊市常备符箓傀儡月补（有封顶）
      const monthIdx = Math.floor(S.day / 30);
      if (s4.bgE035Done && monthIdx !== s4.lastFairMarketMonth) {
        s4.lastFairMarketMonth = monthIdx;
        const cap = { talisman_yufeng: 8, talisman_dingshen: 4, puppet_beast: 4, mat_tiejing: 10, talisman_huodan: 16 };
        Object.keys(cap).forEach(k => { s4.fairStock[k] = Math.min(cap[k], (s4.fairStock[k] || 0) + 2); });
      }
      // 3. T0 世界大势：燕家倒戈血祭爆发，不因玩家缺席、好感或干预而取消
      if (!s4.bloodSacrifice && S.day >= T_E036) {
        s4TriggerBloodWorld(S);
        // 玩家若身处燕翎堡但不在秘境核心，自动庇护于堡外山坳（不替玩家开战斗、不强制送死）
        const p = S.people[S.playerUid];
        if (p && !p.dead && p.location === 'yanling' && !s4.playerInSecret && !s4.playerBloodDone) {
          p.hp = Math.max(1, p.hp - Math.round(p.maxHp * 0.08));
          s4.playerSheltered = true;
          Sref().addLifeLog(S, p.uid, '燕翎堡今夜火光冲天、喊杀声从秘境山口一直烧到长街！你察觉不对，立刻护住周身遁出人群，藏身堡外山林，亲眼看着一队队鬼灵门魔修封住山口。');
        }
      }
      // 4. 世界时间推进灵矿阵地终告崩盘（T_E037 + 40 日，或血祭后玩家拖延太久的自然演化）
      if (s4.bloodSacrifice && !s4.mineCollapsed && S.day >= T_E037 + 40) {
        s4.mineCollapsed = true; s4.mineCollapsedDay = S.day;
      }
      // 5. 后台韩立正史自走（玩家本人操控韩立时不代走个人际遇）
      const hl = S.people.npc_hanli;
      if (hl && hanLiHealthySoul(hl) && !isPlayerHanLiManual(S, hl)) {
        s4BgHanli(S);
      }
    },

    // ---------- 玩家行动：E-035 路途同行与夺宝大会 ----------
    travelYan(S, mode) {
      const s4 = s4Ensure(S), p = S.people[S.playerUid];
      if (['aloof', 'polite', 'warm'].indexOf(mode) < 0) return { ok: false, days: 0, msg: '同行相处分寸未明，请在敬而远之、礼数周全、投缘结交中择一。' };
      if (p.location !== 'yanling') return { ok: false, days: 0, msg: '须亲至燕翎堡（舆图点选燕翎堡节点前往）才能与同行修士落脚叙话。' };
      if (S.day < T_E035 - 45 * DAY) return { ok: false, days: 0, msg: '距燕家夺宝大会尚早（开筵约在' + Sref().formatDay(T_E035) + '前后），赴会各路人马还未到齐。' };
      if (s4.bloodSacrifice) return { ok: false, days: 0, msg: '燕家堡已陷血海，盛会不再。' };
      const d = s4EnsureDong(S);
      s4.dongMet = true;
      if (s4.companionMode) return { ok: false, days: 0, msg: '你与董萱儿同行相处之道已定（眼下关系亲疏已有分寸），同行途中不必反复改弦更张。' };
      s4.companionMode = mode === 'warm' ? 'warm' : (mode === 'polite' ? 'polite' : 'aloof');
      s4.roadTalkDone = true;
      if (s4.companionMode === 'warm') {
        d.rel.affinity = Math.min(95, (d.rel.affinity || 15) + 18); s4.dongAffinity = d.rel.affinity;
        s4.dongWarnedPlayer = true;
        Sref().addLifeLedger(S, p, { tag: '同行燕途', text: '赴燕翎堡途中你与董萱儿结伴同行。面对师门撮合双修的暗示，你未像其他男修那般刻意逢迎，却也谈吐风趣、进退得体。董萱儿对你的观感颇佳，闲聊中悄悄提了一句：燕家今年大阵仗请七派弟子来，她总觉得堡内阵法气息有些说不出的阴森。' });
        return { ok: true, days: 2, msg: '你与董萱儿一路言谈甚欢，抵达燕翎堡驿馆。她对你渐生好感（亲厚提升），临分别时轻声提醒你：「燕家后山秘境近日常有血气异味，我们进去夺宝时，还是结伴留个后手的好。」（获得血祭前的朦胧预警，但她对家族密谋内情并不知情。）' };
      }
      if (s4.companionMode === 'polite') {
        d.rel.affinity = Math.min(95, (d.rel.affinity || 15) + 5); s4.dongAffinity = d.rel.affinity;
        Sref().addLifeLedger(S, p, { tag: '同行燕途', text: '李化元受红拂之托有意撮合你与董萱儿同行，你既不刻意抗拒惹人嫌隙，也不主动亲热，一路与董萱儿礼数周全地抵达燕翎堡。' });
        return { ok: true, days: 2, msg: '你与董萱儿礼数周全地结伴抵达燕翎堡，路上既无争风也无深交，各自在驿馆安顿下来。' };
      }
      // 敬而远之（原著韩立对撮合的抗拒姿态）
      Sref().addLifeLedger(S, p, { tag: '同行燕途', text: '李化元受红拂之托撮合你与董萱儿，你心知双修之托不过是长辈的意思，对这位红拂门下的女修敬而远之、不亢不卑，一路独修自守抵达燕翎堡。董萱儿见你这副不解风情的模样，倒是又气又有些好奇。' });
      d.rel.affinity = (d.rel.affinity || 15) - 3; s4.dongAffinity = d.rel.affinity;
      return { ok: true, days: 2, msg: '面对撮合之意，你选择敬而远之、独守本心（如同原著韩立的态度），与董萱儿同行两日抵达燕翎堡。她虽觉你木讷冷淡，倒也未真动怒。' };
    },

    // 燕家比试夺彩：燕氏子弟指点局（正常切磋不杀人，不伤 T0）
    fairDuel(S, mode) {
      const s4 = s4Ensure(S), p = S.people[S.playerUid];
      if (p.location !== 'yanling') return { ok: false, days: 0, msg: '燕家夺宝比试须亲至燕翎堡演武坪参与。' };
      if (s4.bloodSacrifice || S.day > T_E035_CLOSE) return { ok: false, days: 0, msg: '夺宝大会已落幕（或燕家已变乱），演武坪的擂台早已撤了。' };
      if (S.day < T_E035 - 20 * DAY) return { ok: false, days: 0, msg: '擂台尚未正式开锣（约在' + Sref().formatDay(T_E035) + '前后开擂）。' };
      if (p.realm === '凡人') return { ok: false, days: 0, msg: '修仙世家夺宝擂台真气纵横，凡人上台会被法器余波震碎筋骨——先去寻其他机缘吧。' };
      if (s4.duelDone) return { ok: false, days: 0, msg: '你已在本次夺宝大会上亮过相、分过输赢（每人限上主擂一场，见好就收方是世家盛会的规矩）。' };
      const yr = s4EnsureYanRuyan(S);
      s4.duelDone = true; s4.yanRuyanMet = true;
      const myEff = Laws().effCombatLayer(p);
      const oppEff = mode === 'yanruyan' ? 15 : 10;
      s4.duelOpponent = mode === 'yanruyan' ? '燕如嫣' : '燕家堂兄燕仲';
      const baseP = myEff >= oppEff ? 0.72 : Math.max(0.22, 0.5 - (oppEff - myEff) * 0.06);
      const win = rng().chance(S, baseP);
      s4.duelWon = win;
      if (win) {
        s4.yanRuyanFavor += 12; yr.rel.affinity = (yr.rel.affinity || 10) + 10;
        // 彩头：灵石与 1 柄青锋飞剑/符箓（实物真实入包，数量守恒）
        p.spiritStone = +((p.spiritStone || 0) + 24).toFixed(1);
        Sref().addItem(p, 'talisman_huodan', 2);
        Sref().addItem(p, 'talisman_dingshen', 1);
        s4.fairLootClaimed = true;
        Sref().addLifeLedger(S, p, { tag: '夺宝夺魁', text: '你在燕家堡夺宝大会擂台上击败' + s4.duelOpponent + '，赢过一场满堂彩！燕如嫣亲临台下观战，对你高看一眼（燕如嫣好感提升），送你符箓彩头与 24 块灵石彩金。' });
        return { ok: true, days: 3, msg: '一场干净利落的比试！你胜过了' + s4.duelOpponent + '，赢走 24 块灵石彩金、2 张火弹符与 1 张定神符。台下观战的燕如嫣对你颔首致意：「这位道友好俊的身手，不知是越国哪一位高足？」（燕如嫣好感 +10）' };
      } else {
        yr.rel.respect = (yr.rel.respect || 25) + 6;
        p.hp = Math.max(10, p.hp - Math.round(p.maxHp * 0.18));
        p.spiritStone = +((p.spiritStone || 0) + 6).toFixed(1);
        Sref().addLifeLedger(S, p, { tag: '擂台历练', text: '你在燕家堡夺宝擂台上与' + s4.duelOpponent + '交手数合，最终惜败一招，但也打出了自家章法，领了 6 块灵石的安慰彩头，燕如嫣亦赞你根基扎实。' });
        return { ok: true, days: 3, msg: '你与' + s4.duelOpponent + '战至二十余合，对方招式精妙更胜一筹，你惜败一招退下擂台（气血损耗一成八，领得 6 块灵石安慰彩）。燕如嫣点评道：「道友根基扎实，若再练些凌厉攻法，来日不可限量。」' };
      }
    },

    // 战时坊市（灵石计价，限量封顶，物价较平日略有上浮）
    buyYan(S, id, qty) {
      const s4 = s4Ensure(S), p = S.people[S.playerUid];
      if (p.location !== 'yanling') return { ok: false, days: 0, msg: '须人在燕翎堡坊市摊位前才能采买。' };
      if (s4.bloodSacrifice) return { ok: false, days: 0, msg: '燕家堡眼下兵荒马乱，坊市摊位早被卷了空，哪还有商人敢摆摊。' };
      qty = Math.max(1, Math.min(20, Number(qty) || 1));
      const prices = { talisman_yufeng: 5, talisman_dingshen: 8, puppet_beast: 22, mat_tiejing: 3.5, talisman_huodan: 4 };
      if (!prices[id]) return { ok: false, days: 0, msg: '此物不在燕翎堡常货摊上。' };
      const stock = s4.fairStock[id] || 0;
      if (stock < qty) return { ok: false, days: 0, msg: '摊上此货只剩 ' + stock + ' 件（世家大会期间存货有限，月补也有上限）。' };
      const unit = prices[id];
      const total = +(unit * qty).toFixed(1);
      if ((p.spiritStone || 0) < total) return { ok: false, days: 0, msg: '灵石不够（需 ' + total + ' 块灵石，你囊中只有 ' + (p.spiritStone || 0).toFixed(1) + ' 块）。' };
      p.spiritStone = +(p.spiritStone - total).toFixed(1);
      s4.fairStock[id] -= qty;
      Sref().addItem(p, id, qty);
      return { ok: true, days: 0, msg: '你在燕翎堡摊上用 ' + total + ' 块灵石买下 ' + qty + ' 件' + FRX.Data.Items[id].name + '（会期战时备货，物价略高平日）。' };
    },

    // ---------- 玩家行动：墨彩环重逢三阶段（伪装少妇不可一眼道破；绝不赠 E-040 才有的护身符）----------
    mchNotice(S) {
      const s4 = s4Ensure(S), p = S.people[S.playerUid];
      if (p.location !== 'yanling') return { ok: false, days: 0, msg: '驿馆后巷不在此地，须亲至燕翎堡客院街一带才能遇见那位外乡少妇。' };
      if (s4.bloodSacrifice) return { ok: false, days: 0, msg: '血祭之后燕翎堡已成是非之地，外乡平民早就四散逃难去了（或已随商队北迁）。' };
      if (s4.mchStage !== 0) return { ok: false, days: 0, msg: '你已经在客院后巷遇见过那位布衣少妇了。' };
      s4.mchStage = 1;
      const m = s4EnsureMocaihuan(S);
      m.location = 'yanling';
      return { ok: true, days: 0, msg: '在驿馆后巷的茶摊边，你留意到一个荆钗布裙、刻意打扮成少妇模样的年轻女子，正扶着一位咳嗽的老妇人低声说话。两名燕家旁支的炼气修士坐在不远处的酒肆里，眼神毫不掩饰地往她身上瞟。你看不出她半分灵力波动——分明是个毫无灵根的凡人女子，只是身上一缕若有若无的清雅香气，让你心底某个尘封的记忆角落轻轻动了一下。（她是谁？在未确认身份前，你只当她是一位避居的布衣少妇。）' };
    },

    mchDriveAway(S) {
      const s4 = s4Ensure(S), p = S.people[S.playerUid];
      if (p.location !== 'yanling') return { ok: false, days: 0, msg: '须人在燕翎堡客院后巷。' };
      if (s4.mchStage !== 1) return { ok: false, days: 0, msg: s4.mchStage >= 2 ? '那两个纠缠的燕家修士已经被你打发走了。' : '你还没在后巷留意到那桩麻烦。' };
      if (p.realm === '凡人') return { ok: false, days: 0, msg: '对方是两名修仙家族的炼气子弟，凡人硬出头只会挨一顿打。需至少引气入体（炼气期）方能镇住他们。' };
      s4.mchStage = 2;
      const m = s4EnsureMocaihuan(S);
      m.rel.affinity = (m.rel.affinity || 8) + 15;
      Sref().addLifeLedger(S, p, { tag: '仗义解围', text: '你走上前去替布衣少妇解了围，略展修仙者手段与气势，吓得那两个纠缠不休的燕家炼气修士灰溜溜赔罪退走。少妇扶着老妇人连连向你道谢，抬眼看你时，眼里忽然掠过一丝极复杂的神色。' });
      return { ok: true, days: 1, msg: '你只放出少许灵压，两个燕家炼气修士便吓得脸色发白、拱手称罪溜了。布衣少妇扶着老妇人向你福了一礼，低声道谢：「多谢道友搭救……这燕翎堡近来鱼龙混杂，我们妇道人家也是避祸至此。」' };
    },

    mchConfirm(S) {
      const s4 = s4Ensure(S), p = S.people[S.playerUid];
      if (p.location !== 'yanling') return { ok: false, days: 0, msg: '须人在燕翎堡客院。' };
      if (s4.mchStage !== 2) return { ok: false, days: 0, msg: s4.mchStage >= 3 ? '你们已经相认叙旧过了。' : '对方对你尚怀戒心，先替她解了眼前的纠缠再谈其他。' };
      const m = s4EnsureMocaihuan(S);
      // 判定线索：韩立本人（或亲历过墨府/萦香丸线索者）直接认得出；旁人凭她的萦香气息与眉眼试探
      const hasPastClue = (p.uid === 'npc_hanli') || !!(p.flags && p.flags.metMoFamily) || !!(S.flags && S.flags.moFamilyDebtKnown) || true; // 萦香气息为真实物理信物锚（只要留意到就能试探）
      if (!hasPastClue) return { ok: false, days: 0, msg: '你还未找到合适的认亲话头。' };
      s4.mchStage = 3; s4.mchMetByPlayer = true; s4.mchFavor = 30;
      // 向玩家揭示姓名（动态替换她的人物卡名字，未相认前卡名恒为布衣少妇）
      m.name = '墨彩环';
      m.role = '墨居仁之女（凡人，无灵根）';
      m.rel.affinity = (m.rel.affinity || 23) + 25;
      Sref().addLifeLedger(S, p, { tag: '燕堡逢故人', text: '你轻轻道出「嘉元城墨府」与当年那一缕萦香旧事的暗语，布衣少妇手中的茶盏险些跌落——她怔怔看了你许久，眼眶一点点红了：「……你是……当年的那个人？」原来她正是墨居仁的小女儿墨彩环！当年墨府解围一别，竟已十年光景。' });
      return { ok: true, days: 0, msg: '你不动声色地提起嘉元城与那一缕萦香丸的往事。少妇猛地抬起头，指尖微微发抖，过了半晌才从齿缝里挤出一句带着颤音的低呼：「……原来是你。」——她便是墨彩环！不再是传闻里的名字，而是活生生坐在你面前的故人。她强自镇定地给母亲使了个眼色，请老妇人先进里屋歇息，随后关上了客院的半扇木门。' };
    },

    // 名场面之问：「没有灵根，就真的无法成为修仙者吗？」三选影响心境与账本，不改无灵根事实
    mchAnswer(S, choice) {
      const s4 = s4Ensure(S), p = S.people[S.playerUid];
      if (p.location !== 'yanling') return { ok: false, days: 0, msg: '须人在燕翎堡客院。' };
      if (s4.mchStage !== 3) return { ok: false, days: 0, msg: s4.mchStage >= 4 ? '你们已经叙旧道别，不必再打扰。' : '尚未与她相认。' };
      const m = s4EnsureMocaihuan(S);
      s4.mchStage = 4;
      m.location = 'yanling';
      if (choice === 'shelter') {
        // 赠盘缠与寻常安神丹药（不赠护身符！E-040 护身符留给后续王府段）
        const silverCost = Math.min(40, Math.max(10, Math.round((p.silver || 0) * 0.2)));
        p.silver = +Math.max(0, (p.silver || 0) - silverCost).toFixed(1);
        m.silver = (m.silver || 0) + silverCost;
        s4.mchSilverGifted = silverCost;
        s4.mchQuestionAnswer = 'shelter'; s4.mchFate = 'farewell_grateful_still_mortal';
        m.rootLabel = '无灵根（凡人）'; m.realm = '凡人';
        Sref().addLifeLedger(S, p, { tag: '仙凡一问', text: '墨彩环轻声问你：「你说，没有灵根，就真的无法成为修仙者吗？」你没有哄她，只告诉她仙凡之间那道天堑何等冷酷，又把身上一份银两盘缠（' + silverCost + ' 两）塞进她手里，嘱咐她带母亲去更安稳的地方好好过日子。她低头看了很久那些银子，最后擦干眼泪收下了，笑着说：「我记住了。这世道凡人的命薄，可好好活下去，也不算输给谁。」' });
        return { ok: true, days: 0, msg: '「没有灵根，就真的无法成为修仙者吗？」她望着窗纸上的竹影问得很轻。你答得坦白：仙凡有壁，强求者九死一生。随后你把 ' + silverCost + ' 两盘缠塞给她安身。墨彩环捏着银子沉默良久，释然一笑：「谢谢你没骗我，道友。山高水长，你自去求你的长生吧，我们凡人的日子，也得照过。」（已记入她的越京线索，后续岁月自有重逢之机）' };
      }
      if (choice === 'silent') {
        s4.mchQuestionAnswer = 'silent'; s4.mchFate = 'farewell_quiet_ache';
        Sref().addLifeLedger(S, p, { tag: '仙凡一问', text: '墨彩环问出那句「没有灵根就真的无法成为修仙者吗」时，你久久没有说话。有些真话，不答便是答了。她静静看了你一会儿，忽然释然地笑了，起身替你推开院门：「我明白了。今日能再见故人一面，已经是我捡来的福分。道友，珍重。」' });
        return { ok: true, days: 0, msg: '你沉默良久，没有给出虚妄的许诺。墨彩环看懂了你的沉默，眼里掠过一丝极淡的酸楚，随即化作温婉一笑：「我明白了。长生路远，原就不是人人都走得的。保重。」随后她执礼送你出了客院。（仙凡殊途，一线牵挂留在心底）' };
      }
      // honest 温言宽慰但守住事实
      s4.mchQuestionAnswer = 'honest'; s4.mchFate = 'farewell_warm_memory';
      Sref().addLifeLedger(S, p, { tag: '仙凡一问', text: '墨彩环轻声问：「没有灵根，就真的无法成为修仙者吗？」你答她：仙途艰险，便是身负灵根者也多半死在半路；凡人一世虽短，能把在乎的人护好、把想做的事做了，未必输给山中神仙。她听完怔了许久，点头笑了，眼里那层强撑的坚强终于化开：「我记下了。」' });
      return { ok: true, days: 0, msg: '你温和却认真地答了她的话：仙路白骨如麻，仙家子弟未必有幸；凡人一世把牵挂守好、把日子过踏实，自有凡人的重量。墨彩环眼眶微湿，却是真真正正地笑了起来：「这话我爱听。替我保重，也替你自己保重。」（临别互道珍重，无灵根之躯未曾改变分毫）' };
    },

    // 静修快进至夺宝大会开筵（安全推钟修炼）
    waitForFair(S) {
      const s4 = s4Ensure(S), p = S.people[S.playerUid];
      if (p.location !== 'yanling') return { ok: false, days: 0, msg: '先启程到燕翎堡安顿下来，再等开筵也不迟。' };
      if (s4.bloodSacrifice || S.day >= T_E036) return { ok: false, days: 0, msg: '燕家堡早已变乱，没有什么可等的开筵了。' };
      if (S.day >= T_E035) return { ok: false, days: 0, msg: '此刻正在夺宝大会会期之内，直接参与比试或逛坊市即可。' };
      const days = Math.min(120, Math.ceil(T_E035 - S.day));
      return { ok: true, days, msg: '你在燕翎堡驿馆闭门吐纳了 ' + days + ' 天，门外锣鼓与车马声渐盛——燕家夺宝大会正式开筵了！' };
    },

    // 血祭前抽身离堡（T2 个人际遇可改：主动提前避祸，世界 T0 照常发生）
    earlyLeaveYan(S) {
      const s4 = s4Ensure(S), p = S.people[S.playerUid];
      if (p.location !== 'yanling') return { ok: false, days: 0, msg: '你人已经不在燕翎堡了。' };
      if (s4.playerBloodDone) return { ok: false, days: 0, msg: '这段恩怨你已经历过并脱过身了。' };
      if (s4.bloodSacrifice) {
        s4.playerBloodDone = true; s4.playerEscapedBlood = true; s4.playerBloodMode = 'aftermath_avoid'; s4.playerSheltered = false;
        p.location = 'taiNan';
        Sref().addLifeLedger(S, p, { tag: '远避烽烟', text: '燕家堡血案爆发后，你见机极快，不在堡内恋战也不贪图秘境遗物，当机立断穿小路离开是非之地，南下到了太南谷暂避风头。' });
        return { ok: true, days: 8, msg: '你不贪秘境重宝，趁着魔道大军尚未合围外城，连夜穿山南下，平安抵达太南谷避开这场血光之灾。' };
      }
      s4.playerInSecret = false;
      Sref().addLifeLedger(S, p, { tag: '见微知著', text: '在燕家堡赴会期间，你隐约察觉秘境山口阵法阴气异常，不愿把性命赌在世家秘境里，提前收拾行囊离开了燕翎堡。' });
      p.location = 'taiNan';
      return { ok: true, days: 6, msg: '你不放心燕家秘境里那股若有似无的血腥气，提前收拾行装离开燕翎堡南下到了太南谷地界（数日后燕家果然天翻地覆，不过此刻你尚未亲见，世界大势仍在自走）。' };
    },

    // 进入燕家秘境探查（血祭前后均可进：血祭前进去探宝会撞上 T0 爆发；血祭后未脱身的可从此处主动触发突围抉择）
    enterYanSecret(S) {
      const s4 = s4Ensure(S), p = S.people[S.playerUid];
      if (p.location !== 'yanling') return { ok: false, days: 0, msg: '须人在燕翎堡才能前往秘境山口。' };
      if (s4.playerBloodDone) return { ok: false, days: 0, msg: '你已从那场血祭中走出来，不会再主动回那片死地。' };
      if (p.realm === '凡人') return { ok: false, days: 0, msg: '凡人踏入修士秘境禁地连阵法迷雾都走不出去，切莫送死。' };
      if (!s4.bloodSacrifice) {
        if (S.day < T_E035 - 15 * DAY) return { ok: false, days: 0, msg: '秘境禁制未开，燕家守山弟子尚未放人入内。' };
        if (s4.playerInSecret) return { ok: false, days: 0, msg: '你已经在秘境之中了。' };
        // 若进入时日已逼近 T_E036（秘境正会开到血祭当日），血祭将在探秘推进的这几日里当场爆发！
        s4.playerInSecret = true;
        s4.bgHanliInSecret = true;
        const toBlood = Math.max(3, Math.ceil(T_E036 - S.day));
        return { ok: true, days: toBlood, msg: '你持请帖随各派修士穿过燕家守山禁制进入秘境深处。谷中古木森森、灵雾瘴气弥漫，你正沿石径搜寻灵药与古修士遗刻——忽然，脚下大地轻轻一颤，四周山壁上的符文一盏接一盏变成了刺目的血红色……（若血祭已在此间爆发，立刻查看紧急突围选项！）' };
      }
      // 血祭已爆发后仍未脱身且玩家在堡内：点此进入秘境边缘查探，等于正式卷入血祭战场
      s4.playerInSecret = true; s4.playerSheltered = false;
      return { ok: true, days: 1, msg: '你折身掠向秘境山口，入目处尽是残破的七派服饰与尚未冷透的血迹。远处血光冲天的祭坛旁，一个身着暗红锦袍、面容俊美得近乎妖异的青年正操控漫天血灵厉鬼扑杀残余弟子——那人正是鬼灵门少主王蝉！他似乎察觉了你的目光，转过头朝你森然一笑。' };
    },

    // 突围方式一：凭迷魂识先机与遁术巧脱（需先「辨风识机」或直接耗御风符；本方法执行遁符/灵石加成逃脱检定，纯账本不进斗法）
    bloodEscapeClever(S, useTalisman) {
      const s4 = s4Ensure(S), p = S.people[S.playerUid];
      if (!s4.bloodSacrifice) return { ok: false, days: 0, msg: '眼下秘境尚未生变，何须亡命突围。' };
      if (s4.playerBloodDone || p.dead) return { ok: false, days: 0, msg: '这场血劫你已经脱身了。' };
      if (p.location !== 'yanling') return { ok: false, days: 0, msg: '你已不在燕翎堡地界，无须在堡内突围。' };
      if (!s4.playerInSecret) {
        // 未深入秘境的人本身在城外山坳，安全撤离即可
        s4.playerBloodDone = true; s4.playerEscapedBlood = true; s4.playerBloodMode = 'sheltered_leave';
        p.location = 'huangfeng';
        return { ok: true, days: 4, msg: '你本来就没进秘境核心，趁魔门注意力都在秘境外围，顺山路悄然撤回黄枫谷地界。' };
      }
      let usedT = false;
      if (useTalisman) {
        if (Sref().countItem(p, 'talisman_yufeng') <= 0) return { ok: false, days: 0, msg: '囊中连一张御风符都没有，无法借符遁提速。' };
        Sref().removeItem(p, 'talisman_yufeng', 1); usedT = true;
      }
      const eff = Laws().effCombatLayer(p);
      const senseBonus = Math.min(0.2, Math.max(0, ((p.spiritSense || 30) - 40) * 0.004));
      let prob = 0.46 + (eff >= 13 ? 0.14 : 0) + senseBonus + (usedT ? 0.24 : 0) + (s4.companionMode === 'warm' ? 0.06 : 0);
      prob = Math.min(0.96, prob);
      s4.wangchanGrudgePlayer = true;
      s4EnsureWangchan(S);
      if (rng().chance(S, prob)) {
        s4.playerBloodDone = true; s4.playerEscapedBlood = true; s4.playerInSecret = false;
        s4.playerBloodMode = usedT ? 'talisman_escape' : 'instinct_escape';
        p.hp = Math.max(10, p.hp - Math.round(p.maxHp * 0.16));
        p.location = 'yanling';
        Sref().addLifeLedger(S, p, { tag: '巧破迷阵', text: '血祭大阵里迷魂幻音四起，你紧守灵台清明不被幻象牵引，借着' + (usedT ? '御风符的疾风之力' : '地脉石隙与迷烟掩护') + '从王蝉血灵大法的包围缝隙里硬生生钻了出去，成功脱出燕家秘境！你与鬼灵门少主王蝉由此结下死仇。' });
        return { ok: true, days: 2, msg: '你心如止水，硬是识破了迷魂烟幕里的虚假生门，在血灵小鬼合围前的最后一息' + (usedT ? '捏碎一张御风符' : '借地形掩护') + '掠出了山口！身后传来王蝉惊怒交加的厉啸，你头也不回地扎进了群山密林（耗去一成六气血，成功脱身；与王蝉结下死仇）。' };
      } else {
        // 突围未脱：仍在秘境边缘被缠上，可再战或再试（扣气血，不直接秒杀，给出背水一战机会）
        p.hp = Math.max(5, p.hp - Math.round(p.maxHp * 0.24));
        return { ok: true, days: 1, msg: '你刚冲出一条山道，前方血色浓雾骤然分开——王蝉带着几名魔修竟从斜刺里包抄到了！一口血色的飞叉擦着你的肩头掠过，带起一蓬血花（气血 -24%，你仍未脱困）。眼下要么拼死跟他斗上一场打散其阵脚，要么趁其回气再试一次遁走！' };
      }
    },

    // 突围方式二：正面遭遇王蝉，开启斗法舞台（王蝉重伤至 26% 触发血灵替身血遁保护；玩家也可战斗内点遁走）
    bloodFightWangchan(S) {
      const s4 = s4Ensure(S), p = S.people[S.playerUid];
      if (!s4.bloodSacrifice) return { ok: false, days: 0, msg: '血祭尚未爆发。' };
      if (s4.playerBloodDone || p.dead) return { ok: false, days: 0, msg: '你已脱离血祭战场。' };
      if (p.location !== 'yanling') return { ok: false, days: 0, msg: '你已不在燕翎堡地界。' };
      if (S.stage) return { ok: false, days: 0, msg: '当前另有未了的局势，先了结眼前之事。' };
      if (p.realm === '凡人') return { ok: false, days: 0, msg: '凡人之躯挡不住血灵大法一招，速用旁路避祸离堡，切莫正面硬撼！' };
      const wc = s4EnsureWangchan(S);
      wc.dead = false; wc.hp = wc.maxHp; wc.mp = wc.maxMp;
      wc.location = 'yanling';
      s4.wangchanGrudgePlayer = true; s4.playerInSecret = true; s4.playerSheltered = false;
      const affordable = Math.floor((p.spiritStone || 0) / 2);
      const maxP = s3MaxPuppets(S, p);
      const owned = (p.inv || []).filter(it => it.id === 'puppet_beast' && (it.durability == null || it.durability) >= 25).length;
      const usedP = Math.max(0, Math.min(s4.mineBattlePuppets || 0, maxP, owned, affordable));
      p.spiritStone = +(p.spiritStone - usedP * 2).toFixed(1);
      const st = FRX.Stages.Combat.startCombat(S, 'npc_wangchan', {
        title: '燕家血祭秘境 · 王蝉血灵大法之围',
        art: 'battlefield', intent: 'kill', windup: true, safeNode: 'taiNan',
        s4Tag: 'blood_wangchan', plotFleePct: 0.26,
        intro: '王蝉负手立于血色祭坛边缘，饶有兴致地看着你：「七派的虫子一个接一个想往外爬……你这点遁速，能在本少主的血灵大法下撑过几息？」漫天血色丝线与嗜血厉鬼已从四面合围而来！'
      });
      if (!st || st.ok === false) return { ok: false, days: 0, msg: (st && st.msg) || '无法进入斗法。' };
      if (usedP > 0) {
        st.foeSnap.hp = Math.max(20, st.foeSnap.hp - usedP * 50);
        st.log.unshift('你放出 ' + usedP + ' 具机关傀儡兽齐射机括弩矢，硬生生在王蝉身前的血灵护壁上撕开了几道裂纹（-' + (usedP * 50) + ' 气血，每具耗灵石 2 块）！');
        // 若开局齐射已低于重伤遁逃阈值，提示玩家下回合即触发其替身遁走
      }
      s4.activeCombat = { tag: 'blood_wangchan', kind: 'blood_escape', foeUid: 'npc_wangchan', puppetsUsed: usedP, ownerUid: p.uid, startDay: S.day };
      return { ok: true, combat: true, days: 0, msg: '血祭决战爆发！' };
    },

    // ---------- E-037 灵矿守卫与矿下古遗迹 ----------
    mineEnlist(S) {
      const s4 = s4Ensure(S), p = S.people[S.playerUid];
      if (p.location !== 'yanling') return { ok: false, days: 0, msg: '灵矿征调点设在燕翎堡西脉矿务旗亭，须人在燕翎堡（舆图移动至燕翎堡）方可应征或受征。' };
      if (!s4.bloodSacrifice) return { ok: false, days: 0, msg: '此刻七派与魔道尚未全面开战，灵矿防务由宗门正规律管，暂无征调外派修士令（血祭魔道撕破脸后即下征调令）。' };
      if (s4.mineCollapsed) return { ok: false, days: 0, msg: '灵矿阵地已经失守崩盘，征调令早已作废。眼下若去矿上，是冒险潜入地下古遗迹寻机，而非替宗门守矿。' };
      s4EnsureXuanle(S);
      if (s4.mineEnlisted) return { ok: false, days: 0, msg: '你已被宣乐执事编入灵矿守备名册（当前已守住 ' + s4.mineWaves + ' 波，矿阵加固度 ' + s4.mineFortify + '）。' };
      s4.mineEnlisted = true;
      Sref().addLifeLedger(S, p, { tag: '征调守矿', text: '七派与魔道撕破脸皮后，燕翎堡西脉灵矿成为兵家必争之地。你在矿务旗亭被宣乐执事征调编入守卫阵线，负责率阵御敌。' });
      return { ok: true, days: 1, msg: '矿务旗亭内一片肃杀。宣乐展开名册记下你的名姓，丢给你一面矿阵令旗：「魔道随时会扑上来抢矿脉！阵地里备着聚灵阵眼，你自己有傀儡、懂分神御傀就尽管使出来——灵石耗损宗门事后认一半，命可只有一条！」（获得灵矿守备资格）' };
    },

    mineSetPuppets(S, n) {
      const s4 = s4Ensure(S), p = S.people[S.playerUid];
      const maxP = s3MaxPuppets(S, p);
      const owned = (p.inv || []).filter(it => it.id === 'puppet_beast' && (it.durability == null || it.durability) >= 25).length;
      s4.mineBattlePuppets = Math.max(0, Math.min(Number(n) || 0, maxP, owned));
      return { ok: true, days: 0, msg: '本次出战拟带机关傀儡兽 ' + s4.mineBattlePuppets + ' 具（最多分神驱策 ' + maxP + ' 具，完好可用 ' + owned + ' 具；每具耗灵石 2 块驱动）。' };
    },

    mineFortify(S) {
      const s4 = s4Ensure(S), p = S.people[S.playerUid];
      if (!s4.mineEnlisted || p.location !== 'yanling' || s4.mineCollapsed) return { ok: false, days: 0, msg: '须已应征守矿且阵地尚未崩盘时才能加固矿道阵旗。' };
      if (s4.mineFortify >= 95) return { ok: false, days: 0, msg: '矿道外围阵旗已加固到了极致，再加灵石也是浪费。' };
      if ((p.spiritStone || 0) < 8) return { ok: false, days: 0, msg: '修补阵旗与埋设阵眼需至少 8 块灵石（灵石不足）。' };
      p.spiritStone = +(p.spiritStone - 8).toFixed(1);
      s4.mineFortify = Math.min(100, s4.mineFortify + 18);
      return { ok: true, days: 1, msg: '你耗去 8 块灵石替换破损阵旗、重嵌阵眼灵石，矿道守护大阵灵光大盛（矿阵加固度提升至 ' + s4.mineFortify + '，下一场守矿战傀儡与自身受创更少）。' };
    },

    mineFight(S) {
      const s4 = s4Ensure(S), p = S.people[S.playerUid];
      if (!s4.mineEnlisted || p.location !== 'yanling') return { ok: false, days: 0, msg: '须已应征守矿且人在灵矿阵地（燕翎堡）方可接战。' };
      if (s4.mineCollapsed) return { ok: false, days: 0, msg: '灵矿阵地已经全面崩盘，残余守军各寻出路去了——现在该考虑的是地下古遗迹的机缘，而非重建防线。' };
      if (s4.mineWaves >= 2) { s4.mineCollapsed = true; s4.mineCollapsedDay = S.day; return { ok: false, days: 0, msg: '你已打退两波主力攻势，外围防线随即被魔道大军压垮——阵地崩盘已成定局，速查古遗迹动向！' }; }
      if (S.stage) return { ok: false, days: 0, msg: '当前另有未了的局势，先把眼前之事了结。' };
      if (p.realm === '凡人') return { ok: false, days: 0, msg: '灵矿攻防战是真刀真枪的修仙战场，凡人不可上阵。' };
      const raider = s4EnsureMoRaider(S);
      raider.name = s4.mineWaves === 0 ? '鬼灵门血刀先锋' : '魔道夺矿精锐统领';
      raider.maxHp = s4.mineWaves === 0 ? 305 : 410;
      raider.hp = raider.maxHp; raider.maxMp = 560; raider.mp = 560;
      raider.layer = s4.mineWaves === 0 ? 0 : 3; raider.subStage = s4.mineWaves === 0 ? '初期' : '后期';
      const affordable = Math.floor((p.spiritStone || 0) / 2);
      const maxP = s3MaxPuppets(S, p);
      const owned = (p.inv || []).filter(it => it.id === 'puppet_beast' && (it.durability == null || it.durability) >= 25).length;
      const usedP = Math.max(0, Math.min(s4.mineBattlePuppets || 0, maxP, owned, affordable));
      p.spiritStone = +(p.spiritStone - usedP * 2).toFixed(1);
      const tag = 'mine_wave_' + (s4.mineWaves + 1);
      const st = FRX.Stages.Combat.startCombat(S, 'npc_mo_raider', {
        title: '灵矿阵地守卫战 · 第 ' + (s4.mineWaves + 1) + ' 波',
        art: 'battlefield', intent: 'kill', windup: s4.mineWaves >= 1, safeNode: 'yanling',
        s4Tag: tag,
        intro: '号角声撕破矿脉晨雾，' + raider.name + '率一队魔修踏着矿渣扑向坑道口：「把这条灵石矿脉拿下来，一个活口别留！」（当前矿阵加固度 ' + s4.mineFortify + '）'
      });
      if (!st || st.ok === false) return { ok: false, days: 0, msg: (st && st.msg) || '无法进入斗法。' };
      if (usedP > 0) {
        st.foeSnap.hp = Math.max(12, st.foeSnap.hp - usedP * 48);
        st.log.unshift('你以神识分御 ' + usedP + ' 具傀儡兽占据坑道两侧高地交叉齐射，首轮齐射打得魔修人仰马翻（-' + (usedP * 48) + ' 气血）！');
      }
      if (s4.mineFortify > 20) {
        const shieldGain = Math.round(s4.mineFortify * 0.5);
        p._guardShield = (p._guardShield || 0) + shieldGain;
        st.log.unshift('矿道守卫阵旗亮起土黄色光幕罩住你的阵地（护体盾 +' + shieldGain + '）。');
      }
      s4.activeCombat = { tag, kind: 'mine_wave', puppetsUsed: usedP, ownerUid: p.uid, startDay: S.day };
      return { ok: true, combat: true, days: 0, msg: '守矿战爆发！' };
    },

    // 主动撤入矿道深处并触发阵地大势崩盘（需要灵矿已被围或已守过至少一波，且血祭已爆发）
    mineAbandonAndDive(S) {
      const s4 = s4Ensure(S), p = S.people[S.playerUid];
      if (!s4.bloodSacrifice) return { ok: false, days: 0, msg: '魔道尚未攻矿，此时远离前线无从进入战场核心。' };
      if (p.location !== 'yanling') return { ok: false, days: 0, msg: '须人在燕翎堡灵矿一带才能随乱军退入矿脉深处。' };
      if (!s4.mineCollapsed) {
        s4.mineCollapsed = true; s4.mineCollapsedDay = S.day;
      }
      Sref().addLifeLedger(S, p, { tag: '阵地失守', text: '魔道大军攻势如潮，灵矿外围阵线终究土崩瓦解，七派守军死伤溃散。你趁乱脱离溃兵人潮，潜进了灵矿深处鲜为人知的废弃古矿道。' });
      return { ok: true, days: 2, msg: '震天的魔火与喊杀声渐渐被身后坍塌的矿道隔远——灵矿阵地已经彻底失守崩盘！你借着矿道里的萤石微光摸进了一条向下倾斜的古旧岔洞，空气里飘来一股陈旧粉尘与淡淡灵药混合的奇异气息……' };
    },

    // 探索矿下古修士遗迹：按龛台剩余实物顺序取宝；古传送阵只记实体与坐标，永不生成背包物品
    exploreRuins(S) {
      const s4 = s4Ensure(S), p = S.people[S.playerUid];
      if (!s4.mineCollapsed) return { ok: false, days: 0, msg: '灵矿阵地尚未崩盘，矿道里守军与魔修厮杀正酣，根本无法深入矿底古遗迹。' };
      if (p.location !== 'yanling') return { ok: false, days: 0, msg: '古传送阵与矿下遗迹实体就在燕翎堡西脉矿脉深处，须亲至燕翎堡矿道探索。' };
      const nextSlot = s4.relicPile[0];
      const noSlotDone = !nextSlot;
      s4.relicExploreCount += 1;
      if (!s4.ruins.discovered) { s4.ruins.discovered = true; s4.ruins.discoveredDay = S.day; }
      if (!s4.ruins.foundByUids.includes(p.uid)) s4.ruins.foundByUids.push(p.uid);
      if (noSlotDone) {
        Sref().addLifeLedger(S, p, { tag: '古传送阵实录', text: '你再度走入矿底那座空旷的五行石室。五色古骸与石龛里的重宝早已被人搜刮一空（或被各方势力瓜分殆尽），只有石室尽头那座丈许高、铭刻着繁复空间符纹的残破古传送阵依旧沉默矗立——实体在矿底搬不走，你将它的方位、尺寸与残损程度仔仔细细记在了随身玉简上，留待来日探寻修复之法。' });
        return { ok: true, days: 3, msg: '你回到矿底古传送阵石室。五色古骸旁的石龛已经空了（大挪移令、五色小圆珠与血玉蜘蛛卵已各有归属，绝无刷新！），唯有那座斑驳庞大的古传送阵实体静静立在原地——这东西生在矿脉地脉之上根本带不走，你把它精确的方位与阵纹残损处一一摹录下来，日后若能寻得修复图纸与灵材，或许能派上大用场。' };
      }
      const id = nextSlot.id;
      const r = s4TakeFromPile(S, p, id, nextSlot.count || 1);
      if (!r.ok) return { ok: false, days: 0, msg: '龛台实物清点异常，本次探索中止（未产生任何物品）。' };
      const names = { token_dayan_shift: '大挪移令', pearl_wuse: '五色小圆珠', egg_blood_spider: '血玉蜘蛛卵' };
      const nm = names[id] || FRX.Data.Items[id].name;
      if (id === 'token_dayan_shift') {
        Sref().addLifeLedger(S, p, { tag: '矿底重宝·令', text: '你在矿下古修士遗迹的五色古骸掌中取下一枚冰冷古令——「大挪移令」！令身铭刻的空间古纹玄奥异常，这想必是开启那座上古老传送阵时用来定位跨海坐标的唯一钥匙。你把它用软绸裹了三层贴身藏好。' });
        return { ok: true, days: 3, msg: '你轻轻掰开古骸指骨，掌心落下一枚温润沉重、刻着陌生空间古纹的令牌——正是「大挪移令」（世间仅此一枚）！古骸身后的巨大石室里，隐隐可见一座直径数丈的圆形传送石台轮廓。' };
      }
      if (id === 'pearl_wuse') {
        Sref().addLifeLedger(S, p, { tag: '矿底重宝·珠', text: '你在五色古骸骸骨旁的玉盂中发现了五色小圆珠（珍稀古珠）！珠身五色流转、触手温润，隐与五行灵根相生。据古法记载此物洗炼灵根非一朝一夕之功，须百年水磨慢养，绝非吞服一粒便能改天换命的神药。' });
        return { ok: true, days: 3, msg: '在五色古骸骸骨旁的一方残破玉盂里，你找到一枚流转五色光晕的小圆珠——「五色小圆珠」！你能感到它温和纯净的五行精气，但神识一探便知：此物洗炼灵根走的是百年水磨慢功，想靠它一粒就洗成天灵根，纯属痴心妄想。' };
      }
      // 血玉蜘蛛卵（共 2 枚）
      Sref().addLifeLedger(S, p, { tag: '矿底重宝·卵', text: '你在古传送阵外缘的一处石缝里寻获一枚通体赤白如玉的虫卵——「血玉蜘蛛卵」！这可是古籍里明载的血玉蜘蛛（绝不是传闻中那吃金吐玉的噬金虫！）。卵壳尚温，显然还有生机；要把它孵化驯养出来，得花灵石与养精丹慢慢温养。' });
      return { ok: true, days: 3, msg: '你在石室角落一处被干血浸染的石缝里发现了 1 枚血色玉润的虫卵——血玉蜘蛛卵（世间一共只有 2 枚，你手里这枚是从遗迹古龛中取出的真品，绝非臆造）！提示：它是血玉蜘蛛，不是噬金虫；虫卵尚未孵化，需花灵石与养精丹慢慢温养。' };
    },

    // 温养血玉蜘蛛卵：耗 2 块灵石 + 1 粒养精丹（真实扣背包实物），累积 30 天温养进度至「灵蛛将醒」（卵仍为同一实体守恒）
    incubateEgg(S, invIdx) {
      const s4 = s4Ensure(S), p = S.people[S.playerUid];
      const it = p.inv[Number(invIdx)];
      if (!it || it.id !== 'egg_blood_spider' || (it.count == null ? 1 : it.count) <= 0) return { ok: false, days: 0, msg: '背包该格没有可温养的血玉蜘蛛卵。' };
      const daysDone = it.incubateDays || 0;
      if (daysDone >= 30) return { ok: false, days: 0, msg: '这枚血玉蜘蛛卵已被你以真元温养得灵性圆满，卵内小蛛已有了认主动静，静候来日出世契机（无需再砸灵石丹药）。' };
      if ((p.spiritStone || 0) < 2) return { ok: false, days: 0, msg: '温养虫卵需布小型聚灵温床，至少需 2 块灵石。' };
      if (Sref().countItem(p, 'pill_yangjing') < 1) return { ok: false, days: 0, msg: '温养灵虫气血需要 1 粒养精丹研末化水喂饲卵壳，你囊中养精丹不足。' };
      p.spiritStone = +(p.spiritStone - 2).toFixed(1);
      Sref().removeItem(p, 'pill_yangjing', 1);
      it.incubateDays = Math.min(30, daysDone + 10);
      return { ok: true, days: 10, msg: '你花 2 块灵石布下聚灵温床、以 1 粒养精丹化水浸透丝帕包裹虫卵，随后守炉温养了 10 天。虫卵上的血色纹路比先前鲜亮了许多（温养进度 ' + it.incubateDays + '/30 天）。' };
    },

    // 五色小圆珠温养：百年慢功的初始一步，绝不洗改灵根
    soakWusePearl(S) {
      const s4 = s4Ensure(S), p = S.people[S.playerUid];
      if (Sref().countItem(p, 'pearl_wuse') <= 0) return { ok: false, days: 0, msg: '你身上没有五色小圆珠。' };
      if (S.stage) return { ok: false, days: 0, msg: '当前不便静养参珠。' };
      p.rootWashProgress = (p.rootWashProgress || 0) + 1;
      p.mp = Math.min(p.maxMp, (p.mp || 0) + 20);
      return { ok: true, days: 5, cultEnvQi: 1.3, msg: '你将五色小圆珠置于掌心，以真元缓缓牵引其中五行精气洗润经脉五个日夜（灵根洗炼慢功累计 ' + p.rootWashProgress + ' 次，离真正洗去杂根所需的百年水磨仍遥遥无期——但它确实一丝一丝地在温润你的根基，绝非假货）。' };
    },

    // 供后台/测试直接调用的确定性世界触发（不开舞台、不推时钟）
    triggerBloodWorld(S) { return s4TriggerBloodWorld(S); },
    bgTickHanLi(S) { s4BgHanli(S); }
  };

  const S2 = {
    T_BLOOD_OPEN, T_BLOOD_CLOSE, ZONES: S2_ZONES, INIT_GARDENS: S2_INIT_GARDENS, HERB_ITEMS: S2_HERB_ITEMS, HERB_NAMES: S2_HERB_NAMES,
    ensureS2, windowInfo: bloodWindowInfo, holdsReturn, daily: s2Daily, syncTrial: syncS2Trial,
    registerTrial, cancelRegister, enterTrial, buyPrep: buyS2Prep,
    plotInfo, harvestPlot, moveZone, hideRest, restToExit,
    nangongChoose, fengyueChoose, lieyangChoose, lieyangAfter, mojiaoChoose,
    checkoutHerbs, forgeZhuji, redeemMeritPill, liMeet, studyBook
  };

  const S1 = {
    TAINAN_PRICE, WANBAO_PRICE, TAINAN_BUNDLES,
    ensureS1, daily: s1Daily, visitorHoldsE025, ensureBaiyaoPlots, syncLuState, cleanupTempQingwen,
    materializeLu, luChoose, luAftermath, concealmentLevel,
    buyTN, buyTNBundle, buyLiebu, verifyLiebu, toggleLiebuWrap,
    exchangeStoneToSilver, exchangeSilverToStone, herbStoneQuote, sellHerbForStone,
    buyWB, wanbaoThousandCandidates, tradeJinguangzhuan,
    teaAction, fairAction, joinSect, takeBaiyaoDuty, quotaChoice, claimYeTail, claimQuota,
    sectDutyAction, yueluAction, meritToStone,
    get THOUSAND_PRICE() { return 0; }
  };

  FRX.Engine.CanonTrack = {
    S3, S4,
    CANON_EVENTS, S1, S2,
    ensureCanonWorld, tickDaily, settleLuShixiong, startNpcZhujiRetreat, resolveE044, resolveE046,
    T_E025, T_RETURN, T_ZHUJI_MIN, T_E044, T_E046
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
