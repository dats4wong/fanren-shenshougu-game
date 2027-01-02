/* 通用斗法舞台与 F8 败北四要素判定（玩家与 NPC 共用 resolveStrike 与 chooseNpcMove） */
(function (root) {
  'use strict';
  const FRX = root.FRX = root.FRX || {};
  FRX.Stages = FRX.Stages || {};
  const Sref = () => FRX.Engine.State;
  const Laws = () => FRX.Engine.Laws;
  const Clock = () => FRX.Engine.Clock;
  const rng = () => FRX.Engine.rng;

  // F8 败北四要素：敌方意图 × 力量差 × 现场封锁 × 现场空隙
  function resolveDefeat(S, loser, winner, ctx) {
    ctx = ctx || {};
    const intent = ctx.intent || (winner && winner.personality.greed > 70 ? 'rob' : 'kill');
    const lLayer = Laws().effCombatLayer(loser), wLayer = Laws().effCombatLayer(winner);
    const realmGap = Math.max(0, wLayer - lLayer);
    const blockade = ctx.blocked ? 0.8 : 0.2; // 密室禁制封锁高
    const gapChance = ctx.chaos ? 0.75 : 0.2; // 混战或外援空隙

    // 计算四档权重
    let killW = (intent === 'kill' ? 45 : intent === 'capture' ? 8 : intent === 'rob' ? 16 : 3) + realmGap * 12 + blockade * 20;
    let capW = (intent === 'capture' ? 60 : intent === 'rob' ? 14 : 5) + blockade * 25;
    let fleeW = (intent === 'rob' ? 38 : 16) + gapChance * 32 - blockade * 15 - realmGap * 5;
    let mercyW = (intent === 'duel' ? 60 : intent === 'rob' ? 32 : 12);
    killW = Math.max(2, killW); capW = Math.max(0, capW); fleeW = Math.max(4, fleeW); mercyW = Math.max(1, mercyW);
    const sum = killW + capW + fleeW + mercyW;
    const r = rng().rand(S) * sum;

    let tier, text;
    if (r < killW) {
      tier = 'execute';
      text = (winner ? winner.name : '对手') + '眼里闪过一丝决绝——他不能留你这个活口！最后一击毫不留情地落下……（败北判定：灭口意图高、退无可退，神魂俱灭）';
      Clock().killPerson(S, loser, (winner ? winner.name + '下杀手：' : '') + (ctx.cause || '斗法落败遭绝杀'), winner ? winner.uid : null);
    } else if (r < killW + capW) {
      tier = 'captured';
      const days = rng().int(S, 22, 45);
      const takenSilver = loser.silver; loser.silver = 0;
      loser.hp = Math.round(loser.maxHp * 0.3);
      Clock().advanceDays(S, days, {});
      if (loser.dead) {
        text = '你被擒去服苦役，可伤病与劳役交加之下没能熬过这 ' + days + ' 天，至死都没能走出矿洞……（被俘后重伤不治）';
      } else {
        // 苦役后趁夜雨逃脱
        loser.location = loser.location === 'jiayuan' ? 'jiayuan' : 'qingniu';
        loser.silver = 0.8; // 逃犯身上翻出的几枚铜钱
        text = '你没有当场被杀——' + (winner ? winner.name + '打算把你留下挖矿服苦役、榨干最后一点用处' : '你被来人擒住成了苦力') + '。暗无天日的矿洞里挨了 ' + days + ' 天的鞭子与粗食，随身 ' + takenSilver.toFixed(1) + ' 两银子早被搜刮一空。昨夜一场暴雨冲塌了半段土墙，你咬着牙从尸堆里爬出来，逃回了' + (FRX.Data.Nodes[loser.location] || {}).name + '……（重伤被俘后逃生）';
      }
    } else if (r < killW + capW + fleeW) {
      tier = 'flee_wounded';
      const robbed = +(loser.silver * 0.85).toFixed(1);
      loser.silver = +(loser.silver - robbed).toFixed(2);
      // 重伤跌层风险（炼气 3 层以上真元重创）
      let layerDropText = '';
      if (loser.realm === '炼气' && loser.layer >= 2 && rng().chance(S, 0.45)) {
        loser.layer -= 1; loser.maxMp = 24 + loser.layer * 13; layerDropText = '真元逆乱，修为硬生生跌回了炼气' + Laws().LAYER_CN[loser.layer] + '层！';
      }
      loser.hp = Math.max(6, Math.round(loser.maxHp * 0.16));
      // 流落最近安全处（回青牛镇或五里沟养伤）
      loser.location = ctx.safeNode || 'qingniu';
      Clock().advanceDays(S, 20, {});
      if (loser.dead) {
        text = '你拼死借血遁逃入乱葬岗，可途中剧毒发作或死线已至，没能撑过这二十天，在逃亡途中咽下了最后一口气……（重伤逃遁后不治）';
        Sref().addLifeLog(S, loser.uid, text);
        return { tier, text };
      }
      loser.hp = Math.round(loser.maxHp * 0.5);
      text = '眼看对方杀招已到头顶，你猛地咬破舌尖喷出一口精血，借血遁之力不顾一切地滚下山坡、扎进乱葬岗的泥水里！追兵骂骂咧咧搜了半晌被你提前撒的迷烟挡住——你丢下了约 ' + robbed.toFixed(1) + ' 两银子，' + layerDropText + '拖着半条命爬回' + FRX.Data.Nodes[loser.location].name + '躺了二十天，总算没死透。（重伤逃生）';
    } else {
      tier = 'mercy';
      const fee = Math.min(loser.silver, Math.max(10, loser.silver * 0.5));
      loser.silver = +(loser.silver - fee).toFixed(2);
      loser.hp = Math.max(10, Math.round(loser.maxHp * 0.4));
      loser.location = ctx.safeNode || loser.location || 'qingniu';
      Clock().advanceDays(S, 12, {});
      if (loser.dead) {
        text = '你丢银跪地求饶，可对方离去后你伤势过重又未能及时服药，十二天里没能熬过去……（破财求饶后伤重不治）';
        Sref().addLifeLog(S, loser.uid, text);
        return { tier, text };
      }
      text = '你丢掉兵刃跪地服软，把腰间大半银钱（' + fee.toFixed(1) + ' 两）双手奉上。对方掂了掂钱袋，冷哼一声收剑入鞘：“滚吧，下次招子放亮点！”你在原地躺了十二天，勉强养好了能走动的气力。（破财免灾）';
    }
    Sref().addLifeLog(S, loser.uid, text);
    return { tier, text };
  }

  function makeEnemySnap(p) {
    return {
      uid: p.uid, name: p.name, hp: p.hp, maxHp: p.maxHp, mp: p.mp || 0, maxMp: p.maxMp || 0,
      layer: p.layer || 0, realm: p.realm || '凡人', spiritSense: p.spiritSense || 10,
      personality: p.personality, portrait: p.portrait, robe: p.robe, inv: p.inv
    };
  }

  // 开启一场斗法舞台（stage 存在 S.stage 中可随存档保存）
  function markS4Outcome(S, outcome) {
    const st = S.stage;
    if (!st || !st.s4Tag || !S.world) return;
    if (!S.world.canonTrack) S.world.canonTrack = { steps: {}, events: {}, zones: {} };
    if (S.world.canonTrack.s4) S.world.canonTrack.s4.lastOutcome = { tag: st.s4Tag, outcome, day: S.day };
  }
  function tryPlotFlee(S, st, foe) {
    if (!st || !st.plotFleePct || !foe || foe.hp > foe.maxHp * st.plotFleePct) return false;
    const realFoe = S.people[st.realFoeUid];
    const me = S.people[S.playerUid];
    if (realFoe) {
      realFoe.hp = Math.max(15, Math.round(realFoe.maxHp * 0.26));
      realFoe.inv = foe.inv.filter(x => ((x.count == null ? 1 : x.count)) > 0);
    }
    markS4Outcome(S, 'foe_plot_fled');
    st.finished = true;
    S.stage = null;
    if (me && Sref()) Sref().addLifeLog(S, me.uid, '对手重伤之下悍然自碎精血，借一门诡异遁术化作血光冲天而去——你虽重创其肉身，却未能留下此獠性命。');
    return true;
  }

  function startCombat(S, enemyUid, opts) {
    opts = opts || {};
    const foe = S.people[enemyUid];
    const me = S.people[S.playerUid];
    if (!foe || foe.dead) return { ok: false, msg: '对手已不在人世。' };
    if (me.dead) return { ok: false, msg: '你已不在人世。' };

    // 将敌人临时战斗属性拷贝到 stage 上下文（结束时写回真实人物账本，死亡则立碑）
    const f = JSON.parse(JSON.stringify(foe));
    const st = {
      type: 'combat', art: opts.art || (me.location === 'jiayuan' ? 'manor_night' : 'battlefield'),
      title: opts.title || ('生死斗法 · ' + foe.name),
      foeSnap: f, realFoeUid: enemyUid, turn: 1,
      intent: opts.intent || (foe.personality.greed > 75 ? 'rob' : 'kill'),
      blocked: !!opts.blocked, chaos: !!opts.chaos, safeNode: opts.safeNode || 'qingniu',
      s4Tag: opts.s4Tag || null, plotFleePct: opts.plotFleePct || 0,
      allyUid: opts.allyUid || null, // 并肩作战的盟友（如韩立）
      observeCount: 0, foeShaken: 0,
      windupEnabled: opts.windup != null ? !!opts.windup : (enemyUid === 'npc_mo' || enemyUid === 'npc_ouyang'),
      foeWindup: 0, windupCount: 0, _bracedHeavy: false, _foeReel: false,
      log: opts.intro ? [opts.intro] : [('狭路相逢，' + foe.name + '的眼神在你腰间的物件上扫了一圈，缓缓亮出了兵器。')],
      finished: false, outcomeText: '',
      foeLayerShown: (() => { try { const pr = Laws().probeCultivation(S, me, foe); return pr.shown; } catch (e) { return foe.knownLayer != null ? foe.knownLayer : (foe.layer || 0); } })()
    };
    // 韩立作为非玩家对手时的求生本能：不轻易随身暴露小绿瓶（85% 提前深埋神手谷土中）
    if (foe.isHanLi && S.playerUid !== 'npc_hanli' && !S.world.bottle.foundByPlayer) {
      st.hanLiCunning = true;
      const b = S.world.bottle;
      if (b.exists && b.ownerUid === 'npc_hanli' && (b.spot === 'outer_pack' || b.spot === 'on_person') && rng().chance(S, 0.85)) {
        b.spot = 'buried_soil'; // 埋藏在神手谷土中，身上搜不到
        st.bottleBuriedHere = true;
      }
    }
    S.stage = st;
    return st;
  }

  function combatView(S) {
    const st = S.stage;
    const me = S.people[S.playerUid];
    const foe = st.foeSnap;
    const ally = st.allyUid ? S.people[st.allyUid] : null;
    const cnt = (id) => Sref().countItem(me, id);
    const shownLayerNum = st.foeLayerShown != null ? st.foeLayerShown : (foe.layer || 0);
    const foeRealmLabel = foe.realm === '炼气'
      ? ('炼气' + (Laws().LAYER_CN[shownLayerNum] || shownLayerNum) + '层' + (shownLayerNum < (foe.layer || 0) ? ' · 深浅未明' : ''))
      : Laws().realmLabel(foe);
    const mpRatio = foe.maxMp > 0 ? Math.max(0, foe.mp) / foe.maxMp : 0;
    const mpLabel = foe.maxMp <= 0 ? (foe.realm === '炼气' ? '气机极微' : '无真元') : (mpRatio >= 0.72 ? '真元充盈' : (mpRatio >= 0.42 ? '真元尚足' : (mpRatio >= 0.18 ? '消耗过半' : '真元将竭')));
    const isWindup = st.foeWindup === 1;
    const fbItem = FRX.Engine.Laws.findFubao(me);
    const actions = [
      { key: 'strike', label: (me.layer >= 2 || me.realm === '筑基') ? '施展法术/功法抢攻' : '挥动兵刃近身抢攻', sub: isWindup ? '【抢攻打断】趁其气机汇聚未稳全力猛攻，伤害越高越容易打断他的杀招' : (me.realm === '筑基' ? '耗少量液化真元催发青元剑芒（约14点）' : (me.layer >= 2 ? '消耗少量真元激发火弹术' : '凭武技与短兵贴身相搏')) },
      { key: 'martial', label: '近身搏杀 · 施展所学武艺', sub: isWindup ? '【贴身破势】刀剑拳脚贴身抢攻，武艺路数利于打断对方蓄势' : '耗体力不耗真元：刀剑拳脚直取破绽，若练过眨眼剑法/缠丝手/罗烟步各有奇效' },
      { key: 'poison', label: '暗器毒粉招呼', sub: '耗背包里的透骨针/袖箭或毒粉，可迷眼阻敌' },
      isWindup
        ? { key: 'guard', label: '【凝盾固守】硬接这一记杀招！', sub: '护体盾再叠 +24、真元 +12、心神回稳，并大幅卸去此番蓄势重击的威力' }
        : { key: 'guard', label: '收势凝盾 · 气沉丹田', sub: '本回合不抢攻：真元 +12、心神稍定，身前凝聚 24 点护体盾（可挡后续伤害）' }
    ];
    if (cnt('item_feijian') > 0) actions.push({ key: 'artifact', label: '祭起飞剑法器斩敌', sub: '耗真元与神识，威力强横' });
    if (cnt('talisman_huodan') > 0) actions.push({ key: 'talisman', label: '掷出火弹符', sub: '消耗 1 张火弹符，符火瞬发（剩 ' + cnt('talisman_huodan') + ' 张）' });
    if (cnt('item_tianleizi') > 0) actions.push({ key: 'thunder', label: '掷出天雷子（毁灭杀招！毁袋风险）', sub: '消耗 1 颗天雷子轰出紫白雷火，重创乃至瞬杀对手；若将它当场炸死，储物袋连同寻常法器丹瓶都会烧为灰烬（剩 ' + cnt('item_tianleizi') + ' 颗）' });
    if (fbItem) actions.push({ key: 'fubao', label: '祭出' + FRX.Data.Items[fbItem.id].name + '！', sub: '耗约 36 真元与心神激发符宝威能（炼气仅能发挥十之一二；当前符宝威能余 ' + Math.max(0, Math.round(fbItem.energyPool == null ? 100 : fbItem.energyPool)) + '%，耗尽即化作飞灰）' });
    if (cnt('pill_yangjing') > 0) actions.push({ key: 'heal', label: '吞服养精丹疗伤', sub: '恢复气血（剩 ' + cnt('pill_yangjing') + ' 粒）' });
    if (ally && !ally.dead) actions.push({ key: 'ally_combo', label: '与' + ally.name + '打声招呼夹击', sub: '吸引火力让他绕后下狠手（联手有默契也有风险）' });
    actions.push({ key: 'observe', label: '沉住气游走观察破绽', sub: isWindup ? '【游走破招】看准其气机运转空门欺身一扰，必定瓦解此番蓄势（另获破绽加成）' : '小亏换大胜：识破对方符宝与招式空档' });
    actions.push({ key: 'flee', label: '留得青山在，抽身遁走', sub: st.blocked ? '此处地形狭窄退路被堵，逃跑极难！' : '凭脚力与遁符脱离战圈' });
    if (isWindup) {
      // 蓄势应对窗：第一层战术主键收敛为「凝盾固守 / 游走破招 / 法术抢攻 / 武艺破势」2×2，不让玩家滚动找破招键
      const orderMap = { guard: 0, observe: 1, strike: 2, martial: 3 };
      const pri = actions.filter(a => orderMap[a.key] !== undefined).sort((a, b) => orderMap[a.key] - orderMap[b.key]);
      const rest = actions.filter(a => orderMap[a.key] === undefined);
      actions.length = 0;
      actions.push(...pri, ...rest);
    }

    const bars = [
      { label: me.name + ' · ' + Laws().realmLabel(me), hp: Math.round(me.hp), maxHp: me.maxHp, mp: Math.round(me.mp), maxMp: me.maxMp, shield: Math.round((me._guardShield || 0) + (me._jinShield || 0)) },
      { label: foe.name + '（' + (foe.realm === '凡人' ? '江湖武人' : foeRealmLabel) + '）· ' + mpLabel, hp: Math.round(foe.hp), maxHp: foe.maxHp, mp: Math.round(foe.mp || 0), maxMp: foe.maxMp || 0, shield: Math.round(foe._guardShield || 0) }
    ];
    if (ally && !ally.dead) bars.push({ label: ally.name + '（并肩）', hp: Math.round(ally.hp), maxHp: ally.maxHp, mp: Math.round(ally.mp || 0), maxMp: ally.maxMp || 0 });

    return {
      title: st.title, art: st.art, npcUid: foe.uid, playerPose: me.hp < me.maxHp * 0.4 ? 'hurt' : 'fight',
      npcPose: foe.hp < foe.maxHp * 0.35 ? 'hurt' : 'fight', bars, actions,
      windup: isWindup ? { active: true, foeName: foe.name } : null,
      narration: st.log.slice(-7)
    };
  }

  function combatChoose(S, key) {
    const st = S.stage;
    if (!st || st.type !== 'combat') return { ok: false, msg: '不在斗法中。' };
    const me = S.people[S.playerUid];
    const realFoe = S.people[st.realFoeUid];
    const foe = st.foeSnap;
    const logs = st.log;
    let skipPlayerStrike = false;
    let playerAttacked = false, playerHitDmg = 0;
    st._windupBroken = false; st._bracedHeavy = false;

    // 对手死亡或战斗已结束保护
    if (foe.hp <= 0) { if (tryPlotFlee(S, st, foe)) return { ok: true, plotFled: true }; finishCombat(S, 'win'); return { ok: true }; }

    // 玩家动作（真法宝非结丹强行催动拦截；乌头毒粉迷目跳过一次出手）
    let meStunned = false;
    if ((me._stunnedTurns || 0) > 0) {
      me._stunnedTurns -= 1; meStunned = true; skipPlayerStrike = true;
      logs.push('你被乌头毒粉呛得双目刺痛难睁，这一回合没能递出招式，只得先抹一把脸调匀气息！');
    }
    if (meStunned) {
      // 毒烟迷目，本回合跳过出手
    } else if (key === 'fabao' || key.indexOf('fabao:') === 0) {
      const fid = key.indexOf('fabao:') === 0 ? key.slice(6) : ((me.inv.find(x => (FRX.Data.Items[x.id] || {}).cat === 'fabao') || {}).id);
      const cu = Laws().canUseItem(S, me, fid || 'fabao_lvhuangjian', 'battle');
      if (!cu.ok) { logs.push(cu.msg); return { ok: false, msg: cu.msg, code: cu.code }; }
      logs.push('你试图催动法宝，却发现体内真元根本无法降伏它的器灵威压。');
      return { ok: false, msg: '法宝催动未成。' };
    } else if (key === 'flee') {
      const pFlee = Laws().escapeChance(S, me, foe, { terrain: 'valley_open', blocked: st.blocked });
      if (Sref().countItem(me, 'talisman_yufeng') > 0) Sref().removeItem(me, 'talisman_yufeng', 1);
      if (rng().chance(S, pFlee)) {
        me.mp = Math.max(0, me.mp - 10);
        Clock().advanceDays(S, 1, {});
        markS4Outcome(S, 'player_fled');
        S.stage = null;
        if (!me.dead && !S.pendingRebirth) {
          logs.push('你虚晃一招猛地转身，借着林深草密不顾一切地奔逃，身后咒骂声渐渐远了——总算甩掉了对方！');
          apiNote(S, me, '你从与' + foe.name + '的厮杀中拼死突围逃了回来，心有余悸。');
        }
        return { ok: true, left: true };
      } else {
        logs.push('你转身欲逃，可对方早防着你这一手，一道劲风擦着你肩膀砸进土里，把你的去路死死封住！');
        me.hp = Math.max(1, me.hp - 8);
      }
      skipPlayerStrike = true;
    } else if (key === 'observe') {
      st.observeCount += 1;
      st.foeShaken = (st.foeShaken || 0) + 0.3;
      me.shenClarity = Math.max(20, me.shenClarity - 5);
      let probeExtra = '';
      if (foe.realm === '炼气') {
        const effMe = Object.assign({}, me, { spiritSense: (me.spiritSense || 10) + 8 });
        const pr = Laws().probeCultivation(S, effMe, foe);
        if (pr.shown !== st.foeLayerShown && pr.shown > 0) {
          st.foeLayerShown = pr.shown;
          probeExtra = '借着游走贴近细辨他的灵力波动，你终于看穿了这层收敛气机的伪装——他真实修为竟在炼气' + (Laws().LAYER_CN[pr.shown] || pr.shown) + '层！';
        } else {
          const mr = foe.maxMp > 0 ? foe.mp / foe.maxMp : 0;
          const mTxt = foe.maxMp <= 0 ? '体内并无修仙真元流转' : (mr >= 0.72 ? '丹田真元仍很充盈' : (mr >= 0.42 ? '丹田真元尚有余力' : (mr >= 0.18 ? '丹田真元已耗过半' : '丹田真元已近枯竭')));
          probeExtra = '你又留神掂量了一番他的气机深浅：' + mTxt + '。';
        }
      }
      logs.push('你没有急着出手，脚下踩着奇步绕着对方游走，眼睛死死盯着他手势和灵力波动——你看出了门道：' + foe.name + '每次催动那压箱底的狠招后，左肩都会微微一沉、旧力已尽新力未生！（接下来两击得手率与伤害提升）' + probeExtra);
    } else if (key === 'guard') {
      const gr = Laws().resolveStrike(S, me, me, 'guard');
      logs.push(gr.text + '（护体盾 +24，当前护体 ' + Math.round((me._guardShield || 0) + (me._jinShield || 0)) + ' 点）');
      if (st.foeWindup === 1) {
        st._bracedHeavy = true;
        logs.push('你将真元尽数沉入护体屏障，身形沉如铁铸——任他雷霆万钧，先稳稳接下这一击再说！');
      }
    } else if (key === 'heal') {
      const r = FRX.Engine.Laws.takePill(S, me, 'pill_yangjing');
      logs.push(r.msg);
      skipPlayerStrike = true; // 服药耗时给对方半招机会（下面敌方照样行动一次）
    } else if (key === 'ally_combo') {
      const ally = S.people[st.allyUid];
      if (!ally || ally.dead) { logs.push('你的盟友已经不在身旁了！'); skipPlayerStrike = true; }
      else {
        // 玩家正面牵制，盟友下死手
        const r1 = Laws().resolveStrike(S, me, foe, 'strike');
        logs.push('你正面吸引注意：' + r1.text + '（对方受创 ' + r1.dmg + '）');
        const r2 = Laws().resolveStrike(S, ally, foe, ally.realm === '炼气' ? 'poison' : 'strike');
        logs.push(ally.name + '心领神会，借着你的掩护从斜刺里猛然杀出：' + r2.text + '（受创 ' + r2.dmg + '）');
        playerAttacked = true; playerHitDmg += (r1.dmg || 0) + (r2.dmg || 0);
      }
    } else if (key === 'thunder' && Sref().countItem(me, 'item_tianleizi') > 0) {
      Sref().removeItem(me, 'item_tianleizi', 1);
      const tDmg = Math.round(210 * (0.9 + rng().rand(S) * 0.2));
      foe.hp = Math.max(0, foe.hp - tDmg);
      if (foe.hp <= 0) st._killedByThunder = true;
      playerAttacked = true; playerHitDmg += tDmg;
      logs.push('你咬破封蜡，将天雷子狠狠掷向对方立足之处——“轰！”紫白雷火冲天而起，热浪掀得四周碎石飞滚！（天雷毁灭巨力造成 ' + tDmg + ' 点伤害' + (foe.hp <= 0 ? '，对方在雷火中瞬间气绝、随身储物袋亦被烈焰吞没' : '') + '！）');
    } else {
      let mv = key;
      if (key === 'artifact' && Sref().countItem(me, 'item_feijian') === 0) mv = 'strike';
      if (key === 'fubao' && !FRX.Engine.Laws.findFubao(me)) mv = 'strike';
      const r = Laws().resolveStrike(S, me, foe, mv);
      const rawDmg = r.dmg || 0;
      if (mv !== 'guard') { playerAttacked = true; playerHitDmg += rawDmg; }
      if (st.observeCount > 0) {
        const extra = Math.round(r.dmg * 0.35 * st.observeCount);
        r.dmg += extra; foe.hp = Math.max(0, foe.hp - extra);
        st.observeCount = 0;
        logs.push('你看准了对方旧力将尽的空档，这一招狠辣地钉了进去！' + r.text + '（合计造成 ' + r.dmg + ' 伤害，破绽加成命中！）');
      } else {
        logs.push(r.text + '（对方气血 -' + r.dmg + '）');
      }
      // 韩立求生本能 1：战前暗手警觉，首击避要害并撒迷目药粉
      if (st.hanLiCunning && st.turn === 1 && !st._alertUsed && rawDmg > 0) {
        st._alertUsed = true;
        const saved = Math.min(foe.maxHp - foe.hp, Math.round(r.dmg * 0.45));
        foe.hp += saved;
        const sting = Math.min(me.hp - 1, 7);
        me.hp -= sting;
        logs.push('韩立在你出手的一刹那瞳孔骤缩，脚下像踩了泥鳅般斜错半步，硬生生从杀招边缘滑开！他顺势扬手撒出一蓬辛辣呛鼻的石灰药粉——你被迷得眼前一酸，暗叫不好（他的伤势比你预想轻得多，你被药粉呛伤了气血 -' + sting + '）！');
      }
    }

    if (foe.hp <= 0) { if (tryPlotFlee(S, st, foe)) return { ok: true, plotFled: true }; finishCombat(S, 'win'); return { ok: true, won: true }; }

    // 蓄势前摇 · 玩家破招窗口结算（打断或游走瓦解后，敌方本回合陷入招式反噬的迟滞）
    if (st.foeWindup === 1) {
      if (key === 'observe') {
        st.foeWindup = 0; st._foeReel = true;
        logs.push('你脚下步法不乱，欺近他气机周转必经的空门轻轻一拂——他苦心积蓄的灵力顿时岔了脉！（游走破招成功：此番蓄势被彻底瓦解，对方接下来一招生涩无力）');
      } else if (playerAttacked) {
        const ratio = Math.max(0, playerHitDmg) / Math.max(1, foe.maxHp);
        const bonus = (key === 'artifact' ? 0.22 : 0) + (key === 'fubao' ? 0.35 : 0) + (key === 'martial' ? 0.1 : 0);
        const pBreak = Math.max(0.25, Math.min(0.88, 0.3 + ratio * 1.6 + bonus));
        if (rng().chance(S, pBreak)) {
          st.foeWindup = 0; st._foeReel = true;
          logs.push('就在他旧力将尽、新力未生的刹那，你这一手狠辣地砸进了他的气机节点！（抢攻打断成功！对方闷哼一声连退半步，蓄到一半的杀招硬生生散了架）');
        } else {
          logs.push('对方牙关紧咬，硬生生受了你这一记，脚下虽退手中灵力却半点不散——他憋着的那记狠招还是聚成了！');
        }
      }
    }

    // 韩立求生本能 2：血量跌破 55% 首次触发迷烟遁（极高概率借机脱离战场，绝不死战到底）
    if (st.hanLiCunning && !st._smokeUsed && foe.hp < foe.maxHp * 0.55) {
      st._smokeUsed = true;
      const pEsc = Math.min(0.86, Laws().escapeChance(S, foe, me, { terrain: 'valley_open', blocked: !!st.blocked }) + 0.26);
      if (rng().chance(S, pEsc)) {
        realFoe.hp = Math.max(8, foe.hp);
        realFoe.inv = foe.inv.filter(x => ((x.count == null ? 1 : x.count)) > 0);
        logs.push('韩立忽然将一颗黑泥丸往地上一砸，“嘭”地炸开浓得化不开的辛辣黑烟！你挥袖驱散烟雾再睁眼时，原地只剩一个他脱下的破布外袍和几枚假饵铜钱，那瘦削身影早已像狸猫一样窜进深山没了踪影——他根本就没打算跟你拼命！');
        apiNote(S, me, '你与韩立交手一场，他见势不妙撒出迷烟果断遁走，你连他的背影都没追上。');
        S.stage = null;
        return { ok: true, hanLiFledSmoke: true };
      } else {
        logs.push('韩立捏碎了迷烟泥丸，黑烟滚滚遮住了山道——他试图借机抽身，但退路被你先前的布置逼得窄了，只得咬牙回身再斗！（下回合他将全力脱逃）');
      }
    }

    // 盟友回合
    const ally = st.allyUid ? S.people[st.allyUid] : null;
    if (ally && !ally.dead) {
      const am = Laws().chooseNpcMove(S, ally, foe);
      if (am.kind === 'heal') { Laws().takePill(S, ally, 'pill_yangjing'); logs.push(am.text); }
      else if (am.kind === 'flee') { logs.push(ally.name + '见势不妙且战且退，脱离了正面交锋！'); st.allyUid = null; }
      else {
        const mv = am.kind === 'flee' ? 'strike' : am.kind;
        const ar = Laws().resolveStrike(S, ally, foe, mv === 'heal' ? 'strike' : mv);
        logs.push(ally.name + '出手助阵：' + ar.text + '（造成 ' + ar.dmg + ' 伤害）');
        if (foe.hp <= 0) { if (tryPlotFlee(S, st, foe)) return { ok: true, plotFled: true }; finishCombat(S, 'win'); return { ok: true, won: true }; }
      }
    }

    // 敌方回合（用同一个 chooseNpcMove 与 resolveStrike！）
    // 把 foe.hp 的临时变化与 me 互相结算：写临时代理对象让 resolveStrike 扣 foe.hp
    const foeProxy = Object.assign({}, foe, { inv: foe.inv });
    const isHeavyRelease = st.foeWindup === 1;
    const foeStunned = (foe._stunnedTurns || 0) > 0;
    if (foeStunned) foe._stunnedTurns -= 1;
    const em = foeStunned ? { kind: 'stunned' } : (isHeavyRelease ? { kind: 'strike' } : Laws().chooseNpcMove(S, foeProxy, me));
    if (em.kind === 'stunned') {
      if (st.foeWindup === 1) st.foeWindup = 0;
      logs.push(foe.name + '被乌头毒粉迷得睁不开眼，这一回合没能出手！');
    } else if (em.kind === 'heal' && Sref().countItem(foe, 'pill_yangjing') > 0) {
      // 从 foe.inv 找药（仅计有实物的堆，扣空即移除，绝不扣成负数吃空药）
      const hi = foe.inv.findIndex(x => x.id === 'pill_yangjing' && (x.count == null ? 1 : x.count) > 0);
      if (hi >= 0) { Sref().removeItem(foe, 'pill_yangjing', 1); foe.hp = Math.min(foe.maxHp, foe.hp + 34); logs.push(em.text); }
    } else if (em.kind === 'flee') {
      const ef = Laws().escapeChance(S, foe, me, { terrain: 'valley_open', blocked: !!st.blocked });
      if (Sref().countItem(foe, 'talisman_yufeng') > 0) Sref().removeItem(foe, 'talisman_yufeng', 1);
      if (rng().chance(S, ef)) {
        logs.push(foe.isHanLi ? '韩立低喝一声“风紧”，根本不跟你缠斗，扬手撒出一把毒砂挡住视线转身疾掠——他逃得干净利落！' : foe.name + '大叫一声“留得青山在！”，猛地撒出毒烟转身狂奔——他逃了！');
        st.escapedFoe = true;
        finishCombat(S, 'foe_fled');
        return { ok: true, fledFoe: true };
      } else {
        logs.push(foe.name + '想抽身逃跑，却被地形绊了一下没能走脱，只得回身再战！');
      }
    } else {
      // 用 resolveStrike 作用到临时目标副本后映射伤害回真实玩家，保证规则唯一
      const meProxy = Object.assign({}, me);
      const hpBeforeProxy = meProxy.hp;
      const mr = Laws().resolveStrike(S, foeProxy, meProxy, em.kind === 'heal' ? 'strike' : em.kind);
      const baseHpLoss = Math.max(0, hpBeforeProxy - meProxy.hp);
      let totalHpLoss = baseHpLoss, totalAbsorbed = mr.absorbed || 0;
      if (isHeavyRelease && baseHpLoss > 0) {
        const rawBonus = Math.round(baseHpLoss * (st._bracedHeavy ? 0.1 : 0.65));
        let extra = rawBonus;
        const gAbs = Math.min(extra, meProxy._guardShield || 0); extra -= gAbs; meProxy._guardShield = (meProxy._guardShield || 0) - gAbs;
        const jAbs = Math.min(extra, Math.round((meProxy._jinShield || 0) * 0.6)); extra -= jAbs; meProxy._jinShield = Math.max(0, (meProxy._jinShield || 0) - Math.ceil(jAbs / 0.6));
        totalAbsorbed += (rawBonus - extra);
        totalHpLoss += extra;
        mr.text += st._bracedHeavy ? '（你凝盾固守，硬是将这记杀招的狂澜后劲托住了大半！）' : '（杀招倾尽全力，灵力如狂澜决堤般轰然砸落！）';
      } else if (st._foeReel && baseHpLoss > 0) {
        const target = Math.max(1, Math.round(baseHpLoss * 0.5));
        totalHpLoss = target;
        mr.text += '（对方招式刚被破去，这一招回气不及、攻势虚浮，威力大减）';
      }
      me.hp = Math.max(0, me.hp - totalHpLoss);
      foe.mp = Math.max(0, foeProxy.mp || 0);
      foe._guardShield = foeProxy._guardShield || 0;
      me._guardShield = meProxy._guardShield || 0;
      me._jinShield = meProxy._jinShield || 0;
      me._poisoned = meProxy._poisoned || 0;
      me._stunnedTurns = meProxy._stunnedTurns || 0;
      logs.push(mr.text + '（' + (totalHpLoss > 0 ? '你受到 ' + totalHpLoss + ' 伤害' : '你毫发无伤') + (totalAbsorbed > 0 ? '，护体盾替你吸去 ' + totalAbsorbed + ' 点' : '') + '）');
      if (isHeavyRelease && !foeStunned) st.foeWindup = 0;
    }

    // 毒伤结算（敌我同规则）
    if (foe._poisoned && foe._poisoned > 0 && foe.hp > 0) {
      foe.hp = Math.max(0, foe.hp - 5); foe._poisoned -= 3;
      logs.push('对方体内毒性发作，脸色微微发青（毒伤 -5）。');
      if (foe.hp <= 0) { if (tryPlotFlee(S, st, foe)) return { ok: true, plotFled: true }; finishCombat(S, 'win'); return { ok: true, won: true }; }
    }
    if (me._poisoned && me._poisoned > 0 && me.hp > 0) {
      me.hp = Math.max(0, me.hp - 5); me._poisoned -= 3;
      logs.push('你体内毒性发作，四肢一阵发冷（毒伤 -5）。');
    }

    // 回合末蓄势前摇：非刚释放重击、非刚被破招（破招后留 1 回合喘息）的奇数回合，敌方有余力则转入蓄势（下回合初亮出前摇提示）
    const wasReel = !!st._foeReel;
    st._bracedHeavy = false; st._foeReel = false;
    if (st.windupEnabled && !isHeavyRelease && !wasReel && foe.hp > 0 && me.hp > 0 && foe.hp > foe.maxHp * 0.3 && st.foeWindup === 0 && st.turn % 2 === 1) {
      const mpEnough = foe.maxMp > 0 ? (foe.mp || 0) >= 10 : true;
      if (mpEnough) {
        if (foe.maxMp > 0) foe.mp = Math.max(0, (foe.mp || 0) - 6);
        st.foeWindup = 1; st.windupCount = (st.windupCount || 0) + 1;
        logs.push('【强敌蓄势】' + foe.name + '忽然收住攻势、桩步下沉，周身灵力与气血疯狂向掌心与兵刃汇聚——下一击必是倾力杀招！（下回合可抢攻打断、游走破招瓦解，或凝盾固守硬接）');
      }
    }

    if (tryPlotFlee(S, st, foe)) return { ok: true, plotFled: true };
    st.turn += 1;
    // 斗法消耗微观回合时间，世界日历冻结（护栏 8：打半刻钟外面的日子不跳）
    if (me.hp <= 0) {
      return handlePlayerDown(S);
    }
    return { ok: true };
  }

  function apiNote(S, me, text) {
    Sref().addLifeLog(S, me.uid, text);
  }

  function handlePlayerDown(S) {
    const st = S.stage;
    const me = S.people[S.playerUid];
    // 血量为 0 时进入败北四要素（或差一口气凭最后挣扎恢复一丝站立，在封闭绝杀下就是死）
    const foeSnap = st.foeSnap;
    const proxyWinner = S.people[st.realFoeUid] || foeSnap;
    st.finished = true;
    const res = resolveDefeat(S, me, proxyWinner, { intent: st.intent, blocked: st.blocked, chaos: st.chaos || (st.allyUid != null), safeNode: st.safeNode });
    markS4Outcome(S, 'defeated');
    S.stage = null;
    return { ok: true, defeated: true, tier: res.tier, msg: res.text };
  }

  function finishCombat(S, result) {
    if (result === 'win') markS4Outcome(S, 'win'); else if (result === 'foe_fled') markS4Outcome(S, 'foe_fled');
    const st = S.stage;
    const me = S.people[S.playerUid];
    const realFoe = S.people[st.realFoeUid];
    const foe = st.foeSnap;
    const logs = st.log;

    if (result === 'foe_fled') {
      realFoe.hp = Math.max(8, foe.hp);
      realFoe.inv = foe.inv.filter(x => ((x.count == null ? 1 : x.count)) > 0);
      S.stage = null;
      return;
    }
    // 玩家胜：敌人濒死或气绝（对敌意图杀则死）
    realFoe.hp = 0;
    // 同步敌人消耗掉的符箓丹药（绝不白嫖他消耗的东西）
    realFoe.inv = foe.inv.filter(x => ((x.count == null ? 1 : x.count)) > 0);
    const intentKill = st.intent === 'kill' || st.intent === 'rob' || st.allowLootKill;
    if (intentKill) {
      Clock().killPerson(S, realFoe, '败于你手，殒命当场', me.uid);
    } else {
      realFoe.hp = 5; realFoe._defeatedByPlayer = true;
    }

    if (st._killedByThunder) realFoe._s2BurnBag = true;
    if (realFoe._s2BurnBag && !realFoe._s2BurnApplied) {
      realFoe._s2BurnApplied = true;
      realFoe.silver = 0; realFoe.spiritStone = 0;
      realFoe.inv = (realFoe.inv || []).filter(x => x.fireproof || x.id === 'item_wuxue');
    }
    // 生成战利品抉择舞台（三层搜身：明面腰包 → 储物袋 → 贴身内衬暗袋）
    S.stage = {
      type: 'loot', art: st.art, title: '尘埃落定 · ' + realFoe.name + '的遗物',
      deadUid: realFoe.uid, foeName: realFoe.name, searchedDeep: false,
      intent: st.intent, killed: realFoe.dead,
      log: intentKill
        ? [realFoe.name + '直挺挺地倒在尘土里，呼吸断绝。四周忽然安静得能听见风声，你握着兵刃的手还在微微发抖——这是你亲手做下的生死因果。']
        : [realFoe.name + '重伤倒地爬不起来，恶狠狠地瞪着你。你缴了他的兵器，往后的恩怨，就看你今日怎么选了。']
    };
    apiNote(S, me, (intentKill ? '你击杀了' : '你击败了') + realFoe.name + '。' + (realFoe.isJinguang ? '彩霞山大战中那个不可一世的金光上人，终于倒在了你的手下。' : ''));
  }

  function lootView(S) {
    const st = S.stage;
    const deadP = S.people[st.deadUid];
    const me = S.people[S.playerUid];
    const acts = [];
    if (st.quickDone || st.lootStage === 'partial_left') {
      acts.push({ key: 'loot_done', label: '不翻了，揣好银钱立刻离开此地', sub: '放弃暗袋里的东西（升仙令、暗宝等将遗落现场）' });
      acts.push({ key: 'loot_deep', label: '脚步一顿，折回去仔细搜暗袋（多耗一日）', sub: '贴身暗袋里可能缝着升仙令或重宝，回头再翻可把它们搜出来' });
    } else if (!st.searchedDeep) {
      acts.push({ key: 'loot_outer', label: '只抓明面腰包立刻离开（不搜暗袋）', sub: '马上脱身只拿现银；贴身暗袋里的令牌与重宝会留在尸身上' });
      acts.push({ key: 'loot_deep', label: '耐下性子仔细搜身（连内衬暗袋都拆开）', sub: '耗一天工夫，能找出对方贴身藏起的令牌、小瓶与底牌宝贝' });
    } else {
      acts.push({ key: 'loot_done', label: '收好所有缴获，离开此地', sub: '遗物已尽数点清' });
    }
    if (S.people[st.deadUid] && S.people[st.deadUid].hasQuHunCorpse && !me.hasQuHun && !st.tookQuHun) {
      acts.push({ key: 'take_quhun', label: '以引魂钟收服铁奴曲魂', sub: '失魂的铁奴武仆躯壳，敲钟滴血认主后听命随行' });
    }
    return { title: st.title, art: st.art, npcUid: null, npcPose: 'dead', narration: st.log.slice(-5), actions: acts };
  }

  function lootChoose(S, key) {
    const st = S.stage;
    const me = S.people[S.playerUid];
    const deadP = S.people[st.deadUid];
    if (key === 'loot_outer') {
      // 只拿银子与部分明面丹药，主家小瓶与升仙令若藏于贴身暗袋则留在尸体上（后续可能被人捡走）
      const silverGot = deadP.silver || 0;
      me.silver = +(me.silver + silverGot).toFixed(1);
      deadP.silver = 0;
      st.log.push('你抓起对方腰间的钱袋掂了掂，里面约有 ' + silverGot.toFixed(1) + ' 两银子。远处似乎传来了脚步声，你不敢久留，先把明面上的银钱收了——他衣襟内侧鼓鼓囊囊，似乎还缝着暗袋，但你已经没有时间细翻了。');
      // 特殊实体：若小瓶在他身上 outer_pack，留落现场；升仙令仍在 deadP 遗物上（不在你手里）
      Clock().advanceDays(S, 1, {});
      if (me.dead || S.pendingRebirth) { S.stage = null; return { ok: false, died: true, msg: '你在搜检途中毒伤或旧疾发作倒下，没能离开……' }; }
      st.searchedDeep = false;
      st.lootStage = 'partial_left';
      st.log.push('（漏检了贴身暗袋：「升仙令」或贴身暗藏的宝物还留在对方尸身上。）');
      st.quickDone = true;
      // 结果舞台更新为可收尾或返回再仔细搜一次（人还在现场可以回头搜，但会耗时）
      S.stage = st;
      return { ok: true, partial: true };
    }
    if (key === 'loot_deep') {
      st.searchedDeep = true; st.quickDone = false; st.lootStage = 'deep_done';
      Clock().advanceDays(S, 1, {});
      if (me.dead || S.pendingRebirth) { S.stage = null; return { ok: false, died: true, msg: '你在搜检途中毒伤或旧疾发作倒下，没能离开……' }; }
      // 转移全部银两、丹药、武器与特殊令牌
      me.silver = +(me.silver + (deadP.silver || 0)).toFixed(2);
      deadP.silver = 0;
      // 贴身灵石袋（修仙者随身携带的下品灵石，只归仔细搜身者；不重复生成，死者原额扣减）
      const lootLS = +(Number(deadP.spiritStone || 0)).toFixed(2);
      const lootNamesExtra = [];
      if (lootLS > 0) { me.spiritStone = +((me.spiritStone || 0) + lootLS).toFixed(2); deadP.spiritStone = 0; lootNamesExtra.push('灵石 ' + lootLS + ' 块'); }
      const names = [];
      const copiedInv = deadP.inv.slice();
      deadP.inv = [];
      copiedInv.forEach(it => {
        if (((it.count == null ? 1 : it.count)) <= 0) return;
        const extraMeta = {};
        if (it.ageYears) extraMeta.ageYears = it.ageYears;
        if (it.energyPool != null) extraMeta.energyPool = it.energyPool;
        if (it.batch) extraMeta.batch = it.batch;
        if (it.sealed != null) extraMeta.sealed = it.sealed;
        if (it.durability != null) extraMeta.durability = it.durability;
        Sref().addItem(me, it.id, (it.count == null ? 1 : it.count), Object.keys(extraMeta).length ? extraMeta : undefined);
        names.push(FRX.Data.Items[it.id] ? FRX.Data.Items[it.id].name + '×' + ((it.count == null ? 1 : it.count)) : it.id);
      });
      // 升仙令实体唯一转移
      if (S.world.shenxianLing.ownerId === deadP.uid || (deadP.isJinguang && S.world.shenxianLing.ownerId === 'field:caimen')) {
        // 仅当令牌还在他身上（没被玩家先拿走）才转移
        if (S.world.shenxianLing.ownerId === deadP.uid) {
          Sref().setShenxianOwner(S, me.uid, '你从' + deadP.name + '贴身内衬暗袋里搜得');
          names.push('升仙令（古木令牌）');
        }
      }
      // 小瓶若因主人死亡掉落在原地，彻底搜身连带搜走其暗囊
      if (S.world.deadDropBottle && S.world.deadDropBottle.uid === deadP.uid && S.world.bottle.ownerUid == null) {
        Sref().transferBottle(S, me.uid, '杀人后搜得小绿瓶');
        names.push('那只不起眼的小绿瓶！');
        S.world.deadDropBottle = null;
      }
      if (deadP.isHanLi && S.world.bottle.spot === 'buried_soil' && S.world.bottle.ownerUid !== me.uid) {
        st.log.push('你把他的靴底夹层、腰带暗缝都翻了个遍——没有那只传闻里的小瓶！他出门拼命，竟根本没把命根子带在身上。（小绿瓶多半还埋在神手谷药田后山的土坑里，去后山「掘土寻瓶」能把它挖出来）');
      }
      st.log.push('你耐着性子将他衣袍夹层与贴身暗袋一一拆开——果然，真正要紧的东西都缝在最里层！你搜到了：' + (names.concat(lootNamesExtra).length ? names.concat(lootNamesExtra).join('、') : '除先前翻出的银钱外别无长物') + '。');
      st.allLooted = true;
      return { ok: true };
    }
    if (key === 'take_quhun') {
      if (!deadP || !deadP.hasQuHunCorpse || me.hasQuHun || st.tookQuHun) return { ok: false, msg: '此处已无可收的曲魂。' };
      me.hasQuHun = true;
      deadP.hasQuHunCorpse = false;
      st.tookQuHun = true;
      st.log.push('你从墨大夫遗物里找出那只黄铜小钟「引魂钟」，依遗书所载用器物轻敲钟身「噹」的一响——呆立一旁的曲魂闻声浑身一震，跌撞着伏倒在你面前。你依遗书所述以自身鲜血涂抹其面，血珠缓缓渗入脸皮，他木然睁眼站起，目光里只剩纯粹的驯服。从今往后，这具没有神智的铁奴躯壳只凭你的口令行事。（收服铁奴曲魂！）');
      Sref().addLifeLog(S, me.uid, '以引魂钟与滴血口诀收服了失神魂的铁奴曲魂，从此身边多了一尊力大无穷、不知痛楚、唯命是从的沉默炼尸护卫。');
      return { ok: true };
    }
    if (key === 'loot_done') {
      // S4 守矿/血祭斗法：拾取落幕清空舞台时立即同步账本（幂等，仅在存在 S4 未完成战局时生效）
      try { if (Sref().canonTrack && FRX.Engine && FRX.Engine.CanonTrack && FRX.Engine.CanonTrack.S4) FRX.Engine.CanonTrack.S4.sync(S); } catch (e) {}
      if (deadP && Sref().settleCorpseRemains) Sref().settleCorpseRemains(S, deadP, { ignoreActiveLoot: true });
      S.stage = null;
      try { if (FRX.Engine && FRX.Engine.CanonTrack && FRX.Engine.CanonTrack.S4) FRX.Engine.CanonTrack.S4.sync(S); } catch (e) {}
      Sref().addLifeLog(S, me.uid, '你整理了一下衣襟，把搜来的物件贴身收好，快步离开了是非之地。');
      return { ok: true, done: true };
    }
    return { ok: false, msg: '没有这项操作。' };
  }

  FRX.Stages.Combat = { startCombat, combatView, combatChoose, lootView, lootChoose, resolveDefeat, handlePlayerDown };
})(typeof globalThis !== 'undefined' ? globalThis : this);
