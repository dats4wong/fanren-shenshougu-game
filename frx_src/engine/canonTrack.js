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
 * 铁则：不建黄枫谷/血禁新地图、不迁移 hl.location、不开商店与三主药丹方；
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

    // E-025：陆师兄伏诛窗口（个人 T2 可改：韩立按准备度结算，玩家手动韩立挂起）
    if (!c.steps.e025 && S.day >= T_E025) {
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
    if (!c.steps.returnTrial && S.day >= T_RETURN) {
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

  FRX.Engine.CanonTrack = {
    CANON_EVENTS,
    ensureCanonWorld, tickDaily, settleLuShixiong, startNpcZhujiRetreat, resolveE044, resolveE046,
    T_E025, T_RETURN, T_ZHUJI_MIN, T_E044, T_E046
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
