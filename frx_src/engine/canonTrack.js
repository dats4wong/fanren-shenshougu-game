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
    S2.daily(S); // S2 血色禁地玩家侧每日同步（纯状态转换，绝不自行推进世界时钟）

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
      if (s1.kusangLearned) return { ok: true, msg: '苦桑大师笑呵呵合掌：“孩子，制符的规矩贫僧都跟你讲过啦。笔墨调匀、心稳手稳，符灵自成。拿小会买符时记得报贫僧名号，摊主给你便宜些。”' };
      const cost = Sref().countItem(p, 'item_jinzhibi') > 0 ? 0 : 1;
      if ((p.spiritStone || 0) < cost) return { ok: false, msg: '请苦桑大师指点制符需奉 1 块灵石束脩（若随身带着一支金竺笔，大师见你用功心诚可免束脩）。' };
      if (cost > 0) p.spiritStone = +(p.spiritStone - cost).toFixed(2);
      s1.kusangLearned = true;
      p.pharmacology = Math.min(95, (p.pharmacology || 20) + 5);
      Sref().addLifeLedger(S, p, {
        tag: '苦桑授符道',
        text: '菩露山苦桑大师是个婆婆妈妈的热心肠，见你诚心求教，拉着你在茶肆角落讲了半日低阶符箓门径：符纸品阶、灵砂浓淡、一笔断则灵力散的要害。他还叮嘱如今符箓市场假符多，初阶火弹符市价也就一两块灵石，漫天要价或是把残次品当重符卖的十有八九坑人。（药理心得增长，太南坊市购符享熟客价。）'
      });
      return { ok: true, days: 1, msg: (cost ? '你奉上 1 块灵石束脩，' : '你取出金竺笔请大师指点笔法，大师欣然免了束脩，') + '苦桑大师从《制符之道》讲到符纹断笔的忌讳，又提醒你初阶火弹符市价不过一两块灵石、别被奸商拿中阶金刚符的话术唬住。你在小会买符从此享受熟客折让。' };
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
    if (S.day < T_BLOOD_OPEN) return { open: false, label: '距本届血色禁地开禁尚有一段时日（约越历第十一年开禁）。门中弟子正抓紧最后时日苦修、积攒符箓法器。' };
    return { open: true, label: '本届古禁衰弱期已至：七派结丹长老在指定山口合力破禁，开启为期五天的入禁窗口。五日期满古禁重闭，下一次开启便是六十年之后！' };
  }

  function holdsReturn(S) {
    const s2 = ensureS2(S);
    return !!(s2.inTrial && !s2.exited);
  }

  function _s2Ledger(S, p, tag, text) {
    try { if (Sref().addLifeLedger) Sref().addLifeLedger(S, p, { tag, text }); } catch (e) {}
    try { if (Sref().addLifeLog) Sref().addLifeLog(S, p.uid, text); } catch (e2) {}
  }

  function _spendS2Hours(s2, h) {
    const beforeW = Math.floor((120 - Math.max(0, s2.hoursLeft)) / 24);
    s2.hoursLeft = Math.max(0, Math.round(s2.hoursLeft - h));
    const afterW = Math.floor((120 - s2.hoursLeft) / 24);
    return Math.max(0, afterW - beforeW);
  }

  function _cleanupS2Temps(S) {
    if (S.stage) return;
    const keepDeadLootUids = {};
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
    CANON_EVENTS, S1, S2,
    ensureCanonWorld, tickDaily, settleLuShixiong, startNpcZhujiRetreat, resolveE044, resolveE046,
    T_E025, T_RETURN, T_ZHUJI_MIN, T_E044, T_E046
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
