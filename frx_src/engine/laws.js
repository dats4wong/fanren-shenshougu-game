/* F1~F4 原著根本法则纯函数实现（玩家与 NPC 零双标共用） */
(function (root) {
  'use strict';
  const FRX = root.FRX = root.FRX || {};
  FRX.Engine = FRX.Engine || {};
  const Sref = () => FRX.Engine.State;
  const rng = () => FRX.Engine.rng;

  // F1 灵根吸灵转化系数
  const ROOT_COEFF = { tian: 3.2, double: 2.0, triple: 1.2, four: 0.5, five: 0.28, none: 0 };
  // 炼气 1~13 层各层晋层所需修为
  const LAYER_EXP = [0, 110, 190, 460, 500, 540, 720, 920, 1180, 1520, 1980, 2560, 3300, 4200]; // 4→5 真元由 380 修至 500：消除低层倒挂，保留五层「过目不忘」关口分量
  const LAYER_CN = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二', '十三'];

  function realmLabel(p) {
    if (p.realm === '凡人') return p.hasInnerForce ? '凡人（内家武者）' : '凡人（未引气）';
    if (p.realm === '炼气') return '炼气' + (LAYER_CN[p.layer] || p.layer) + '层';
    return p.realm + (p.subStage || '');
  }

  function lifespanForLayer(layer) {
    if (layer <= 0) return 72;
    // 炼气统一寿元区间 115~125 岁，随层数微浮
    return Math.min(124, 114 + layer);
  }

  // ==================== 灵根认知层（世界铁则 rootKey 不变，角色知道多少取决于经历） ====================
  // rootKnowledge: 'untested'(根骨未验) | 'sensed'(气机微感) | 'aptitude'(已知可引气修仙但不知几灵根) | 'rootless'(药性/吐纳实证凡胎无灵根) | 'measured'(仙门测灵法器确知属性)
  const TRUE_ROOT_LABEL = { tian: '天灵根', double: '双灵根（良才）', triple: '三灵根（真灵根）', four: '四灵根（伪灵根）', five: '五灵根（驳杂）', none: '无灵根（凡胎）' };

  function rootKnowledgeOf(p) {
    if (!p) return 'untested';
    if (!p.rootKnowledge) {
      // 旧档兼容：已踏入炼气但未正式测灵者，只知其能修仙、不知几灵根
      p.rootKnowledge = p.realm && p.realm !== '凡人' ? (p.isHanLi ? 'untested' : 'aptitude') : 'untested';
    }
    return p.rootKnowledge;
  }

  function rootStatusText(p) {
    const k = rootKnowledgeOf(p);
    if (k === 'measured') return TRUE_ROOT_LABEL[p.rootKey] || p.rootLabel || '灵根已测';
    if (k === 'rootless') return '无灵根凡胎（试灵实证）';
    if (k === 'aptitude') return '已证仙缘 · 灵根未辨';
    if (k === 'sensed') return '气机微感 · 根骨未辨';
    // untested
    if (p && p.isHanLi && p.realm === '炼气') return '灵根未验 · 练长春功内息';
    return '根骨未验（仙缘未卜）';
  }

  function enterQi(p) {
    if (p.rootKey === 'none') {
      p.rootKnowledge = 'rootless';
      return { ok: false, msg: '药力入腹后在经脉里横冲直撞了一圈，却像水泼在沙地上般点滴留不住——你反复运转心法仍引不来半丝灵气。药性试灵的结果很明白：你这具身体留不住天地灵气，是个无灵根的凡胎。' };
    }
    if (p.realm !== '凡人') return { ok: false, msg: '你已引气入体，无需重来。' };
    p.realm = '炼气'; p.layer = 1; p.subStage = '初期'; p.exp = 0;
    p.maxMp = 32; p.mp = 32;
    p.lifespanYears = Math.max(p.lifespanYears, lifespanForLayer(1));
    p.knownLayer = 1;
    if (rootKnowledgeOf(p) !== 'measured') p.rootKnowledge = 'aptitude';
    return { ok: true, msg: '一股微弱的天地灵气顺着鼻尖沉入丹田，你第一次“看”见了识海里的微光——引气入体成功！你确知自己身具仙缘、能够修行，只是这灵根具体分几等，未经仙门测灵法器勘验，你自己也说不准。' };
  }

  function dailyCultivateExp(S, p, envQi, hasPillBoost) {
    const rc = ROOT_COEFF[p.rootKey] || 0;
    if (rc <= 0 || p.realm === '凡人') return 0;
    let rate = 4.6 * rc * (envQi || 1);
    if (p.layer === 3) rate *= hasPillBoost ? 0.85 : 0.32; // 四层墙：无丹药外力极难破壁
    if (p.layer >= 9) rate *= 0.85;
    if (p.danZha > 70) rate *= 0.72;
    rate *= (0.7 + 0.3 * (p.shenClarity / 100));
    return rate;
  }

  // 服丹药理（F2 三律：境界递减、累积抗药、药渣与外毒分离）
  function takePill(S, p, pillId) {
    const D = FRX.Data.Items[pillId];
    if (!D || D.cat !== 'pill') return { ok: false, msg: '这不是能服用的丹药。' };
    if (Sref().countItem(p, pillId) <= 0) return { ok: false, msg: '你的身上没有' + D.name + '了。' };
    if (D.pillType === 'zhuji') return { ok: false, redirect: 'zhuji', msg: '筑基丹是夺天地造化的冲关重药，不可当寻常补药囫囵吞服！须在静室闭关三月徐徐化开药力叩击天门（请去「修炼·吐纳炼丹」面板下方的筑基冲关处）。' };
    Sref().removeItem(p, pillId, 1);
    if (D.pillType === 'detox_outer') {
      p.outerPoison = 0;
      p.hp = Math.min(p.maxHp, p.hp + 3);
      return { ok: true, msg: '服下清灵散，体内郁气一清——但它只解外毒。你经脉里淤积的丹渣、虫蛊与那看不见的阴毒，半分也没动。' };
    }
    if (D.pillType === 'evil_antidote') {
      p.chongwan = null; // 虫丸消解（哪怕原来没虫丸也无益）
      p.yindu = { startDay: S.day, deadlineDay: S.day + 730, revealed: false };
      p.shenClarity = Math.max(10, p.shenClarity - 8);
      return { ok: true, evil: true, msg: '药丸入腹，起初是针扎般的剧痛，一炷香后忽然尽数退去——你甚至觉得四肢百骸从未这样轻灵过。（后来你才知道，这一刹那的轻松是有代价的。）' };
    }
    if (D.pillType === 'heal') {
      p.hp = Math.min(p.maxHp, p.hp + D.heal);
      p.danZha += (D.toxic || 4) * 0.5;
      return { ok: true, msg: '服下' + D.name + '，一股暖流散开，气血回升（+' + D.heal + '）。' };
    }
    if (D.pillType === 'food') {
      p.hungerDays = 0; p.danZha += 0.5;
      return { ok: true, msg: '嚼碎一粒辟谷丹，腹中的饥饿感顿时消了。' };
    }
    if (D.pillType === 'peiyuan') {
      const prevT = p.tolerance[pillId] || 0;
      p.tolerance[pillId] = Math.min(0.8, prevT + 0.07);
      if (p.realm !== '筑基') {
        p.danZha = (p.danZha || 0) + 10;
        return { ok: true, gain: 0, msg: '你尚未踏入筑基境，丹田气旋承不住这般醇厚的液化药力——半成药力散在经脉里只换来几分暖意，丹渣反倒添了十余分（此丹为筑基期古方温养丹）。' };
      }
      const gain = 290 * Math.max(0.2, 1 - prevT);
      p.exp = (p.exp || 0) + gain;
      p.danZha = Math.max(0, (p.danZha || 0) - 7) + (D.toxic || 4) * 0.4;
      p.mp = Math.min(p.maxMp, (p.mp || 0) + 120);
      return { ok: true, gain, msg: '你服下雷氏培元古丹，醇厚药力如春泉化开，把筑基液化真元温养得更圆融（真元 +' + Math.round(gain) + '，淤积的丹渣疏通减了 7 分）。' };
    }
    if (D.pillType === 'exp') {
      if (p.realm === '凡人') {
        // 凡人误服黄龙丹等暴殄物：低灵根难纳，强行冲脉受伤；引气散可试引气
        if (pillId === 'pill_yinqi') {
          const r = enterQi(p);
          p.danZha += D.toxic * 0.6;
          return { ok: r.ok, msg: r.msg };
        }
        if (p.rootKey === 'none') {
          p.hp = Math.max(8, p.hp - 26); p.danZha += 10; p.rootKnowledge = 'rootless';
          return { ok: false, msg: '凡体强吞灵丹，狂暴药力在空荡的经脉里冲撞无处可归！你吐出一口淤血，亲身体会到灵气过脉而不留——你大抵是没有灵根的凡胎之身。' };
        }
        const r = enterQi(p);
        const gain = D.baseExp * 0.55;
        p.exp += gain;
        p.danZha += D.toxic;
        return { ok: r.ok, msg: r.msg + '残余药力化作精元（修为 +' + Math.round(gain) + '）。' };
      }
      if (p.realm === '炼气' && p.layer >= (D.maxLayer || 10) + 1) {
        p.danZha += (D.toxic || 5) * 0.4;
        return { ok: false, msg: '药力刚化开便像泥牛入海——你的修为已高，' + D.name + '这类低阶灵丹对你已彻底失效，白白化开还只留下一点丹渣。往后冲关得另寻更高品阶的丹药或灵材了。' };
      }
      const prev = p.tolerance[pillId] || 0;
      const newTol = Math.min(0.92, prev + (prev >= 0.45 ? 0.05 : 0.08)); // 连服后下次耐受递增
      p.tolerance[pillId] = newTol;
      const layerMult = p.layer >= 9 ? 0.35 : (p.layer === 8 ? 0.75 : 1.0);
      const zhaMult = p.danZha > 60 ? 0.82 : 1.0;
      const eff = Math.max(0.12, (1 - prev)) * layerMult * zhaMult;
      const gain = D.baseExp * eff;
      p.exp += gain;
      p.danZha += D.toxic;
      p.mp = Math.min(p.maxMp, p.mp + 16);
      p._lastExpPillDay = S.day;
      return { ok: true, gain: gain, msg: '你吞下' + D.name + '，药力缓缓渗入丹田（修为 +' + Math.round(gain) + '，本次药效发挥 ' + Math.round(eff * 100) + '%，丹毒负担 +' + D.toxic + '）。' + (prev >= 0.32 ? '此丹你已连服多次，药力大不如前了，不妨换一种丹药交替服用。' : '') };
    }
    return { ok: false, msg: '服了下去，未见异样。' };
  }

  // 日常尝试冲关（exp 达标且闭关冲关时调用）
  function tryBreakthrough(S, p, envQi) {
    if (p.realm !== '炼气') return { ok: false, msg: '你尚未引气入体。' };
    if (p.layer >= 13) return { ok: false, msg: '炼气十三层已至圆满，须筑基丹方可叩开筑基天门。' };
    const need = LAYER_EXP[p.layer] || 500;
    if (p.exp < need * 0.72) return { ok: false, msg: '真元积累尚浅（' + Math.round(p.exp) + '/' + need + '），强行冲关只会徒伤经脉。' };
    let baseP = 0.72 - (p.layer * 0.03);
    if (p.layer === 3) {
      // 四层壁垒：仅当日真服增元丹借药力（与 clock.js atePillToday 同源，当日已服仍看耐受），未服丹无外力；连败水磨可磨松关隘
      const pillHelp = p._lastExpPillDay !== S.day ? 0 : ((p.tolerance.pill_huanglong || 0) < 0.35 || (p.tolerance.pill_jinsui || 0) < 0.35 ? 0.24 : 0.08);
      const rootHelp = (ROOT_COEFF[p.rootKey] || 0.5) * 0.2;
      baseP = 0.34 + pillHelp + rootHelp + Math.min(0.28, (p._btFails || 0) * 0.08);
    }
    baseP -= (p.danZha > 60 ? 0.12 : 0) + (p.shenClarity < 20 ? 0.25 : 0);
    baseP = Math.max(0.08, Math.min(0.95, baseP));
    p.exp = Math.max(0, p.exp - need * (p.layer === 3 ? 0.18 : 0.30));
    p.shenClarity = Math.max(0, p.shenClarity - 12);
    if (rng().chance(S, baseP)) {
      p._btFails = 0;
      p.layer += 1; p.knownLayer = Math.max(p.knownLayer, Math.min(p.layer, p.layer - 1)); // 默认藏拙一层（外人默认旧层，除非玩家主动公开）
      p.maxMp = Math.round(24 + p.layer * 13); p.mp = p.maxMp;
      p.maxHp = Math.round(80 + p.layer * 9); p.hp = Math.min(p.maxHp, p.hp + 15);
      p.lifespanYears = Math.max(p.lifespanYears, lifespanForLayer(p.layer));
      p.soulPower = 20 + p.layer * 8;
      return { ok: true, msg: '丹田内真元忽然一沉，随后百川归海般暴涨——你一举冲上了炼气' + (LAYER_CN[p.layer] || p.layer) + '层！（外人见你气机仍以为你在' + (LAYER_CN[p.knownLayer] || p.knownLayer) + '层）' };
    } else {
      p._btFails = (p._btFails || 0) + 1;
      p.danZha += 4; p.hp = Math.max(12, p.hp - 10);
      return { ok: false, msg: '真元撞上关隘又被弹了回来，胸口一阵发闷。好在真元未散殆尽，而且你分明感觉到这层关隘已被磨松了一分——静坐调息后再试，把握更大（下次冲关成功率提升）。' };
    }
  }

  // F2 小绿瓶绿液物理律
  function hasBottle(S, p) { return S.world.bottle.exists && S.world.bottle.ownerUid === p.uid; }

  function condenseTick(S, bottle, days) {
    if (!bottle || !bottle.exists) return;
    // 未开盖探索态：仅在「夜夜吸光」阶段按晴夜进度蓄露，满七日光华浮现金文自行开盖
    if (bottle.bottleStage === 'absorbing' && bottle.spot !== 'buried_soil') {
      const w = S.weather || 'sunny';
      const rate = w === 'sunny' ? 1 : (w === 'cloud' ? 0.7 : 0.15);
      bottle.chargeDays = (bottle.chargeDays || 0) + days * rate;
      if (bottle.chargeDays >= 7) {
        bottle.unsealed = true;
        bottle.bottleStage = 'unsealed';
        bottle.drops = Math.max(bottle.drops || 0, 1);
        bottle.progressDays = 0;
        if (S.playerUid && bottle.ownerUid === S.playerUid && Sref().addLifeLog) {
          Sref().addLifeLog(S, S.playerUid, '连放了七八个晴夜，今夜小瓶吸足光点后忽然停了！瓶面墨绿花纹爆出耀目绿光，几个金黄古字符凌空一现便缩成瓶身凸起的金纹——你鬼使神差伸手一碰，四年前纹丝不动的瓶盖竟「啵」地轻响一声开了！瓶底躺着一滴黄豆大、把瓶壁映得碧绿的液体。');
        }
      }
      return;
    }
    if (!bottle.unsealed) return; // 瓶盖未开，外界看不见也取不出绿液
    // 泼洒试验残液次日长开：一夜暴涨十余年份药龄
    if (bottle.bottleStage === 'spilled' && bottle.spillPending && S.day >= bottle.spillDay) {
      const pl = (S.plots || [])[bottle.spillPlotIdx] || S.plots[0];
      if (pl) {
        if (!pl.herbId) { pl.herbId = 'herb_sanwu'; pl.ageDays = 2 * 365; }
        pl.ageDays += 15 * 365;
        pl.moisture = Math.min(100, (pl.moisture || 50) + 20);
      }
      bottle.spillPending = false;
      bottle.spillGrown = true;
    }
    if (bottle.drops >= 3) {
      bottle.progressDays = Math.min(bottle.progressDays || 0, 0);
      return;
    }
    // 阴雨与深埋遮布略微延缓凝液（7 天基础，阴雨顺延）
    const weatherFactor = (S.weather === 'rain') ? 0.45 : 1.0;
    const hideFactor = bottle.spot === 'buried_soil' ? 0.92 : 1.0;
    bottle.progressDays = (bottle.progressDays || 0) + days * weatherFactor * hideFactor;
    while (bottle.progressDays >= 7 && bottle.drops < 3) {
      bottle.progressDays -= 7;
      bottle.drops += 1;
    }
    if (bottle.drops >= 3) bottle.progressDays = 0;
  }

  // ==================== 小绿瓶探奇四幕（开局未知用途 → 亲手试验掌握） ====================
  function bottleStageOf(b) { return (b && b.bottleStage) || (b && b.unsealed === false ? 'forgotten' : 'mastered'); }

  function startBottleObserve(S, p) {
    const b = S.world.bottle;
    if (!hasBottle(S, p)) return { ok: false, msg: '小绿瓶不在你手里。' };
    if (bottleStageOf(b) !== 'forgotten') return { ok: false, msg: '你已经看过它夜里吸光的异象了。' };
    FRX.Engine.Clock.advanceDays(S, 1, {});
    if (p.dead) return { ok: false, msg: '夜里你遭遇了意外。' };
    if (bottleStageOf(b) !== 'forgotten') return { ok: true, msg: '这一夜已有异象发生，瓶子起了新变化。' };
    b.bottleStage = 'absorbing'; b.chargeDays = 1; b.progressDays = 0;
    const msg = '入夜后你把小绿瓶放到药庐屋后空旷无遮的院子里。约摸半夜，异象骤起：无数细如蚕丝的白色光点从四面八方的夜空里飞来，像飞蛾扑火般尽数钻进瓶身，瓶面那几枚叶片花纹亮得像浸在月光里！你屏住呼吸守到天快亮，光丝才渐渐散去。瓶盖虽然还紧，但你手心冒汗——这绝非凡间物件！';
    if (Sref().addLifeLog) Sref().addLifeLog(S, p.uid, msg);
    return { ok: true, msg };
  }

  function bottleSmashTry(S, p) {
    if (!hasBottle(S, p)) return { ok: false, msg: '小绿瓶不在你手里。' };
    return { ok: true, msg: '你找出捣药的小石杵，找了块厚布垫着狠狠砸了两下——「铛、铛」两声脆响，震得你虎口发麻。掀开布一看，瓶身连个白印子都没有，瓶盖依旧咬得死紧。你揉着虎口哭笑不得：能引星光入体的宝贝，哪是蛮力能对付的。' };
  }

  function ensureSpillTargetPlot(S) {
    let idx = (S.plots || []).findIndex(pl => pl.where === 'shenshou' && pl.herbId);
    if (idx < 0) {
      idx = 2;
      S.plots[idx].herbId = 'herb_sanwu';
      S.plots[idx].ageDays = 2 * 365;
    } else if ((S.plots[idx].ageDays || 0) / 365 > 20) {
      // 优先挑最年轻的一畦做试苗，免得一下把百年好药催得失真
      S.plots.filter(x => x.where === 'shenshou' && x.herbId).forEach(x => { if (x.ageDays < S.plots[idx].ageDays) idx = S.plots.indexOf(x); });
    }
    return idx;
  }

  function bottleDoTest(S, p, mode) {
    const b = S.world.bottle;
    if (!hasBottle(S, p)) return { ok: false, msg: '小绿瓶不在你手里。' };
    if (bottleStageOf(b) !== 'unsealed') return { ok: false, msg: '当前还不是做这个试验的时候。' };
    if ((b.drops || 0) < 1) return { ok: false, msg: '瓶里那滴绿液已经用掉了。瓶盖既开，它夜里会自行吸光重凝（约七日一滴），去修炼或做几天田活，过几日再来看吧。' };
    b.drops -= 1;
    b.spillPlotIdx = ensureSpillTargetPlot(S);
    b.spillPending = true; b.spillGrown = false;
    FRX.Engine.Clock.advanceDays(S, 1, {});
    if (p.dead) return { ok: false, msg: '试验途中你遭遇了意外。' };
    b.spillDay = S.day + 1;
    b.bottleStage = 'spilled';
    p.silver = Math.max(0, +((p.silver || 0) - 0.3).toFixed(2));
    let msg;
    if (mode === 'rabbit') {
      b.rabbitTestDone = true; b.learnedRabbitPoison = true;
      p.hp = Math.max(20, (p.hp || 100) - 6);
      msg = '你花三钱碎银去谷外大厨房买了两只活蹦乱跳的灰毛兔，回来拴在院里日头下晒得口渴，才把瓶底那滴绿液倒进大白瓷碗、兑满清水——豆大的绿液一入水便化开，把整碗水染得碧绿生凉。渴极的兔子抢着喝了几口。不到一炷香工夫，两只兔子突然疯了似的蹦跳嘶叫，皮毛下鼓起鸡蛋大的肉疙瘩，身子像吹气般胀成圆滚滚的大瓜……顷刻间便没了声息！你端着碗站在原地，后背的冷汗一层接一层往外冒（气血 -6）。缓过神来收拾碗盏时，手一抖，碗里剩下的小半碗碧绿残水泼洒在了旁边一畦寻常药苗的根下——反正只是三钱银子的野草，死就死了罢。你决定先睡一觉，明早再去瞧。';
    } else {
      msg = '你没舍得先拿活物开刀，也没敢往嘴里送，只把那滴碧绿的液体兑了小半碗清水，尽数泼在药田一畦最普通不过的草苗根下，又把空碗刷了三遍才敢收起来。做完这些你心里七上八下：也不知这水浇下去，是把草浇死，还是能养出什么别的名堂。你决定明日一早就去药田查看。';
    }
    if (Sref().addLifeLog) Sref().addLifeLog(S, p.uid, msg);
    return { ok: true, msg, mode };
  }

  function bottleVerifyHerb(S, p) {
    const b = S.world.bottle;
    if (!hasBottle(S, p)) return { ok: false, msg: '小绿瓶不在你手里。' };
    if (bottleStageOf(b) !== 'spilled') return { ok: false, msg: '眼下还没有催长出来的试药草可验。' };
    // 兜底结算确保药水苗已长出
    if (b.spillPending) { b.spillDay = Math.min(b.spillDay || S.day, S.day); condenseTick(S, b, 0); }
    if (!b.spillGrown) return { ok: false, msg: '药苗还没看出变化，明早再来药田看看（可先点过 1 日或做一遍田活）。' };
    p.silver = Math.max(0, +((p.silver || 0) - 0.3).toFixed(2));
    FRX.Engine.Clock.advanceDays(S, 2, {});
    if (p.dead) return { ok: false, msg: '观察试药期间你遭遇了不测。' };
    b.bottleStage = 'mastered';
    b.bottleMasteredDay = S.day;
    b.drops = Math.max(b.drops || 0, 1); // 试药期间小瓶又在晴夜凝了一滴，掌握当下即可亲手试纯滴
    const msg = '你早起一进药田就闻见浓得化不开的药香——昨天泼了残水的那畦草苗，一夜之间竟从两三年的小苗蹿成了十几年份的老药！叶色转深、药纹厚实，你揉了三遍眼睛才敢信，激动得差点在田埂上翻跟头。可你只笑了一瞬便冷静下来：兔子喝绿水惨死的惨状还历历在目，这长出来的药谁敢保证没毒？你又去厨房抓了两只灰毛兔，把这畦药采下配成培筋壮骨汤，掺在兔食里一天三顿喂了整整两日——两只兔子不光没病没灾，反而毛色油亮、比先前更壮实了！你蹲在兔笼前长长吐出一口浊气：这瓶里的绿水，是能让凡草变灵药的逆天宝贝！你当即在心底立誓：此事烂在肚里，绝不对任何人吐露半个字——包括对你恩重如山的师父。';
    if (Sref().addLifeLog) Sref().addLifeLog(S, p.uid, msg);
    return { ok: true, msg };
  }

  function masterBottleDirectly(S, p, reason) {
    const b = S.world.bottle;
    b.unsealed = true;
    b.bottleStage = 'mastered';
    if ((b.drops || 0) < 1) b.drops = 1;
    b.spillPending = false;
    return { ok: true, msg: reason || '你已完全知晓这只小瓶的用法。' };
  }

  function isBottleMastered(S) { return bottleStageOf(S.world.bottle) === 'mastered'; }

  function usePureDrop(S, p, plot) {
    if (!hasBottle(S, p)) return { ok: false, msg: '小绿瓶不在你手里。' };
    if (!isBottleMastered(S)) return { ok: false, msg: '你连这瓶里绿水是毒是药都还没摸清，怎么敢往师父的药畦里乱倒？先在「小绿瓶 · 瓶中玄机」里做试验把它的用途探明白。' };
    if (!plot || !plot.herbId) return { ok: false, msg: '这片药畦还空着，先下种才能浇绿液。' };
    if (S.world.brassLiquid && S.world.brassLiquid.count > 0 && S.day < S.world.brassLiquid.expiryDay && S.world.brassLiquid.ownerUid === p.uid) {
      // 优先用黄铜瓶里存着的液
      S.world.brassLiquid.count = 0;
    } else {
      if (S.world.bottle.drops <= 0) return { ok: false, msg: '瓶中还差些月华尚未凝成绿液，不能凭空变出。' };
      S.world.bottle.drops -= 1;
    }
    plot.ageDays += 100 * 365;
    plot.moisture = Math.min(100, plot.moisture + 18);
    plot.wilt = false;
    plot.zhaBias = Math.max(0, plot.zhaBias - 20);
    return { ok: true, msg: '一滴碧莹莹的液体落进泥土，几乎在刹那渗得无影无踪！不过一顿饭工夫，畦里的' + FRX.Data.Items[plot.herbId].name + '疯长拔节、叶片由浅绿转作深沉的墨碧，叶面药纹肉眼可见地加厚——这一滴，凭空给它添了足足一百年药龄！' };
  }

  function useDiluted(S, p, targetPlot) {
    if (!hasBottle(S, p)) return { ok: false, msg: '小绿瓶不在你手里。' };
    if (!isBottleMastered(S)) return { ok: false, msg: '还没探明绿液用途，不能随便拿药园试验。' };
    if (S.world.bottle.drops <= 0) return { ok: false, msg: '瓶中没有现成绿液。' };
    S.world.bottle.drops -= 1;
    const gains = [];
    S.plots.forEach(pl => {
      if (!pl.herbId || pl.kind !== targetPlot.kind || (pl.where || 'shenshou') !== (targetPlot.where || 'shenshou')) return;
      const add = pl.id === targetPlot.id ? 2 * 365 : 1.2 * 365;
      pl.ageDays += add;
      gains.push(pl.name + '（+' + Math.round(add / 365 * 10) / 10 + '年）');
    });
    return { ok: true, msg: '你将一滴绿液兑进满满一桶清水里漫灌药园——生机被摊薄了百倍，但胜在雨露均沾：' + gains.join('、') + '。' };
  }

  function drinkLiquid(S, p) {
    if (!hasBottle(S, p)) return { ok: false, msg: '小绿瓶不在你手里。' };
    if (S.world.bottle.drops <= 0) return { ok: false, msg: '瓶中尚无一滴凝液。' };
    S.world.bottle.drops -= 1;
    p.hp = Math.max(1, Math.min(p.hp - 1, Math.round(p.maxHp * 0.08)));
    p.danZha += 24; p.shenClarity = 5;
    return { ok: true, poison: true, msg: '你仰头喝下那滴绿液——瞬息之间，腹中像吞下了一块烧红的烙铁又炸开万根冰针！你疼得蜷缩在地吐血不止，身体拼命排斥这股恐怖生机……原来此物对活物是见血封喉的剧毒，只可浇草木！（气血濒临崩溃）' };
  }

  function pourBrass(S, p) {
    if (!hasBottle(S, p)) return { ok: false, msg: '小绿瓶不在你手里。' };
    if (!isBottleMastered(S)) return { ok: false, msg: '还没探明绿液用途，先别倒腾进别的瓶子。' };
    if (Sref().countItem(p, 'mat_brass_vial') <= 0) return { ok: false, msg: '你身上没有黄铜瓶。' };
    if (S.world.bottle.drops <= 0) return { ok: false, msg: '瓶中没有现成绿液。' };
    S.world.bottle.drops -= 1;
    S.world.brassLiquid = { count: 1, expiryDay: S.day + 1, ownerUid: p.uid };
    return { ok: true, msg: '你将一滴绿液倒进黄铜小瓶密封——以黄铜之性，这股生机能在这瓶里封存一整日（次日即散，不可当货物长久囤积）。' };
  }

  // 田块水土与丹渣肥
  function sowPlot(S, p, plot, seedId) {
    const seed = FRX.Data.Items[seedId];
    if (!seed || seed.cat !== 'seed') return { ok: false, msg: '这不是药种。' };
    if (plot.herbId) return { ok: false, msg: '这片田已种着作物，先收获或清理。' };
    if (Sref().countItem(p, seedId) <= 0) return { ok: false, msg: '你身上没有这种药籽。' };
    if (seed.isSpirit) {
      if (plot.kind !== 'spirit') return { ok: false, msg: '青灵草是灵草，种在毫无灵气的凡田只会当夜枯死（凡田只宜种普通凡材）。' };
      if (p.realm === '凡人') return { ok: false, msg: '你尚未引气入体，没有灵力引水土之气，种不活灵草苗。' };
    }
    Sref().removeItem(p, seedId, 1);
    plot.herbId = seed.herbId;
    plot.ageDays = 10;
    plot.wilt = false;
    return { ok: true, msg: '你把' + seed.name + '细细撒进垄沟，覆上一层薄土。' };
  }

  function waterPlot(S, p, plot) {
    plot.moisture = Math.min(100, plot.moisture + 35);
    return { ok: true, msg: plot.name + '浇透了水，湿润的泥土泛着潮光。' };
  }

  function fertilizePlot(S, p, plot, mode) {
    if (mode === 'zha') {
      if ((p.danzhaFertilizer || 0) <= 0) return { ok: false, msg: '你手边没有炼丹剩下的丹渣肥（先去药庐炼丹攒副产）。' };
      p.danzhaFertilizer -= 1;
      plot.nutrient = Math.min(100, plot.nutrient + 15);
      plot.zhaBias += 12;
      plot.zhaStreak = (plot.zhaStreak || 0) + 1;
      if (plot.zhaStreak >= 3 || plot.zhaBias >= 44) {
        plot.wilt = true;
        plot.ageDays = Math.max(5, plot.ageDays * 0.72);
        return { ok: true, burnt: true, msg: '丹渣撒下去第二天，药叶边缘竟然泛起一片焦黄！养分过浓、杂质偏性太重，烧根了！快停手用清水冲田休耕一阵吧。' };
      }
      return { ok: true, msg: '撒下一份丹渣肥，土色立刻油黑发亮（养分+15，偏性+' + plot.zhaBias + '）。注意：连续施三次以上极易烧根。' };
    }
    // 普通草木灰农家肥（耗 0.3 两银）
    if (p.silver < 0.3) return { ok: false, msg: '囊中羞涩，连买草木灰的几十文钱都不够。' };
    p.silver = +(p.silver - 0.3).toFixed(2);
    plot.nutrient = Math.min(100, plot.nutrient + 14);
    plot.zhaBias = Math.max(0, plot.zhaBias - 5);
    return { ok: true, msg: '铺了一层晒干的草木灰与厩肥，土力缓步回升。' };
  }

  function flushPlot(S, p, plot) {
    plot.zhaBias = Math.max(0, plot.zhaBias - 24);
    plot.zhaStreak = 0;
    plot.moisture = 90;
    plot.wilt = false;
    return { ok: true, msg: '引来山泉水漫灌洗田，冲走了积在土里的丹渣杂质，病恹恹的药苗缓过一口气。' };
  }

  // 农事修为实际收益：长势加快（水土好时吃满）、养分日耗降低、满一年熟药整收加株（嫩苗不加株，防催苗刷产）
  function agriEffects(p) {
    const ag = Math.max(0, Math.min(100, p && p.agriSkill != null ? p.agriSkill : 20));
    return {
      ag: Math.round(ag),
      growMult: Math.max(0.92, Math.min(1.2, 1 + (ag - 20) * 0.0025)),
      nutrientSave: Math.max(0, Math.min(0.16, (ag - 20) * 0.002)),
      yieldBonus: ag >= 80 ? 2 : (ag >= 40 ? 1 : 0)
    };
  }

  function harvestCountFor(p, plot) {
    if (!plot || !plot.herbId) return 0;
    const base = plot.kind === 'spirit' ? 3 : 2;
    const ageY = (plot.ageDays || 0) / 365;
    return base + (ageY >= 1 ? agriEffects(p).yieldBonus : 0);
  }

  function harvestPlot(S, p, plot) {
    if (!plot.herbId) return { ok: false, msg: '这块田还没有可收的药材。' };
    const herbId = plot.herbId;
    const ageYears = Math.max(0.1, Math.round((plot.ageDays / 365) * 10) / 10);
    const baseCount = plot.kind === 'spirit' ? 3 : 2;
    const totalCount = harvestCountFor(p, plot);
    const agExtra = totalCount - baseCount;
    // 收整株带药龄记录（满一年才享农艺加株）
    Sref().addItem(p, herbId, totalCount, { ageYears });
    // 亲手侍弄并收获成熟药材才长真农事本领（嫩苗练手不长经验，杜绝小绿液连催嫩苗刷熟练）
    if (ageYears >= 1) p.agriSkill = Math.min(100, (p.agriSkill == null ? 20 : p.agriSkill) + (ageYears >= 3 ? 3 : 2));
    const name = FRX.Data.Items[herbId].name;
    plot.herbId = null; plot.ageDays = 0;
    return { ok: true, msg: '你细心挖下 ' + totalCount + ' 株' + name + '（药龄约 ' + ageYears.toFixed(1) + ' 年），抖去浮土收入竹篓。' + (agExtra > 0 ? '（农事手艺纯熟，起收不伤根，比常法多保全了 ' + agExtra + ' 株完整根茎）' : '') };
  }

  // 炼丹台（2 日炼一炉，副产丹渣肥；研读手批札记降炸炉率）
  function checkRecipeMaterials(p, recipeId) {
    const rc = FRX.Data.Recipes[recipeId];
    const picked = [];
    for (let k = 0; k < rc.herbIds.length; k++) {
      const hid = rc.herbIds[k], minY = rc.minYears[k];
      const candidates = p.inv.filter(x => x.id === hid && (x.count == null ? 1 : x.count) > 0 && (x.ageYears || 0.1) >= minY)
        .sort((a, b) => (a.ageYears || 0) - (b.ageYears || 0));
      const totalHave = candidates.reduce((s, x) => s + (x.count == null ? 1 : x.count), 0);
      if (totalHave < 2) return { ok: false, msg: '缺满足年份的药材：' + FRX.Data.Items[hid].name + '（至少 ' + minY + ' 年药龄）需足 2 株，囊中达标仅 ' + totalHave + ' 株。去药田种好或用绿液催熟！' };
      // 消耗 2 份（从高份数同档或低年份依次扣）
      picked.push(candidates);
    }
    return { ok: true, recipe: rc, pools: picked, avgY: computeNextBatchAvgY(p, recipeId) };
  }

  // 与实际扣料顺序完全一致：每种按药龄从低到高模拟取满 2 株，加权求平均药龄；不足 2 株的部分按最低门槛年补足
  function computeNextBatchAvgY(p, recipeId) {
    const rc = FRX.Data.Recipes[recipeId];
    if (!rc) return 0;
    let sumAvg = 0;
    rc.herbIds.forEach((hid, i) => {
      const minY = rc.minYears[i];
      const cand = (p.inv || []).filter(x => x.id === hid && (x.count == null ? 1 : x.count) > 0 && (x.ageYears || 0.1) >= minY)
        .sort((a, b) => (a.ageYears || 0) - (b.ageYears || 0));
      let need = 2, gotY = 0;
      for (const it of cand) {
        if (need <= 0) break;
        const take = Math.min(need, it.count == null ? 1 : it.count);
        gotY += (it.ageYears || minY) * take;
        need -= take;
      }
      if (need > 0) gotY += minY * need;
      sumAvg += Math.min(40, (gotY / 2) / 3);
    });
    return sumAvg / rc.herbIds.length;
  }

  function refineRateFor(p, pools, recipeId, avgYOverride) {
    let avgY = 0;
    if (typeof avgYOverride === 'number') {
      avgY = avgYOverride;
    } else {
      avgY = computeNextBatchAvgY(p, recipeId);
    }
    const bonus = (p.alchNotesBonus || 0) + (p.hasMoBook ? 0.04 : 0) + ((p._difuFireCharges || 0) > 0 ? 0.12 : 0);
    return Math.max(0.12, Math.min(0.93, 0.42 + (p.alchSkill || 15) * 0.0055 + bonus + avgY * 0.004));
  }
  function refinePill(S, p, recipeId) {
    const ck = checkRecipeMaterials(p, recipeId);
    if (!ck.ok) return ck;
    // 扣材料（支持 stacks 扣减）
    ck.pools.forEach(pool => {
      let need = 2;
      for (const it of pool) {
        if (need <= 0) break;
        const take = Math.min(need, it.count == null ? 1 : it.count);
        it.count = (it.count == null ? 1 : it.count) - take; need -= take;
      }
    });
    p.inv = p.inv.filter(x => (x.count == null ? 1 : x.count) > 0);
    const rate = refineRateFor(p, ck.pools, recipeId, ck.avgY);
    if ((p._difuFireCharges || 0) > 0) p._difuFireCharges -= 1; // 地肺之火只借 3 炉火候，开一炉耗一次（批量炼丹自然逐炉扣）
    const firstWin = !(p._refineWins > 0);
    p.danzhaFertilizer = (p.danzhaFertilizer || 0) + 2; // 炼丹副产 2 份丹渣肥
    if (firstWin || rng().chance(S, rate)) {
      p._refineWins = (p._refineWins || 0) + 1;
      Sref().addItem(p, recipeId, ck.recipe.count);
      p.alchSkill = Math.min(95, (p.alchSkill || 15) + 4);
      p.pharmacology = Math.min(95, (p.pharmacology || 20) + 2);
      return { ok: true, success: true, rate, msg: '炉火由赤转青，炉盖轻鸣后散去白烟——开炉一股药香扑来！你炼成了 ' + ck.recipe.count + ' 粒「' + ck.recipe.name + '」。（成丹率 ' + Math.round(rate * 100) + (firstWin ? '%，初次开炉又逢百年灵药药性十足，成丹格外顺遂' : '') + '；炉底刮下两份丹渣肥，可肥田，连施三次慎防烧苗。）' };
    } else {
      p.hp = Math.max(10, p.hp - 9);
      p.alchSkill = Math.min(95, (p.alchSkill || 15) + 2);
      return { ok: true, success: false, rate, msg: '炉内一声闷响，药香瞬间变成刺鼻焦糊味——这一炉废了！炸飞的火星燎了你的手背（气血-9）。好在炉底还剩两份焦黑丹渣（成丹率 ' + Math.round(rate * 100) + '%，多练或得药书心得可提高）。' };
    }
  }

  // 神识与藏拙探查（F3 天眼与敛气）
  function probeCultivation(S, viewer, target) {
    const isZhuJi = target.realm === '筑基';
    const real = isZhuJi ? effCombatLayer(target) : (target.layer || 0);
    const shown = target.knownLayer != null ? target.knownLayer : real;
    if (target.realm === '凡人') return { shown: 0, real: 0, text: viewer.spiritSense > 25 ? '此人气血浑厚，是个练家子，但体内无真元流转。' : '凡人一个，瞧不出别的门道。' };
    // 主动以神识试探：对方清朗度/神识压制
    const seeReal = viewer.spiritSense > (target.spiritSense + 14) || (viewer.isHanLi && target.spiritSense < viewer.spiritSense - 10);
    const zjStageTxt = '筑基' + (String(target.subStage || '').indexOf('中期') >= 0 ? '中期' : (String(target.subStage || '').indexOf('后期') >= 0 ? '后期' : '初期'));
    const shownTxt = isZhuJi && shown === real ? zjStageTxt : (shown > 0 && shown <= 13 && LAYER_CN[shown] ? '炼气' + LAYER_CN[shown] + '层' : (isZhuJi ? zjStageTxt : '气机极浅（疑似未开灵台）'));
    const realTxt = isZhuJi ? zjStageTxt : (real > 0 && LAYER_CN[real] ? '炼气' + LAYER_CN[real] + '层' : '凡人');
    return { shown: seeReal ? real : shown, real, seeThrough: seeReal, text: seeReal ? '你凝神以神识一扫，竟看穿了他的敛气伪装——他真实修为在' + realTxt + '！' : '你悄然探去，只觉他周身真元流转止于' + shownTxt + '。' };
  }

  // 符宝检索：取背包中第一件 cat==='fubao' 且威能未耗尽的符宝（剑符/金光砖通用）
  function findFubao(p) {
    if (!p || !p.inv) return null;
    return p.inv.find(x => {
      const d = FRX.Data.Items[x.id];
      return d && d.cat === 'fubao' && (x.energyPool == null || x.energyPool > 0);
    }) || null;
  }

  // F4 唯一交锋函数：玩家与 NPC、前台与后台全部走这里（零双标）
  function effCombatLayer(p) {
    if (!p) return 0;
    if (p.realm === '炼气') return p.layer || 0;
    if (p.realm === '筑基') {
      const st = String(p.subStage || '');
      return st.indexOf('中期') >= 0 ? 15 : (st.indexOf('后期') >= 0 ? 17 : 13);
    }
    if (p.realm === '结丹' || p.realm === '元婴' || p.realm === '化神') return 22;
    return 0;
  }
  function combatPowerBase(p) {
    const layerPart = (p.realm === '炼气' ? p.layer * 23 + (p.mp || 0) * 0.22 : (p.realm === '筑基' ? effCombatLayer(p) * 26 + (p.mp || 0) * 0.16 : 0));
    const bodyPart = (p.maxHp || 100) * 0.22;
    let wpn = (p._equipAtk || 0);
    if (p.inv) {
      p.inv.forEach(it => { const d = FRX.Data.Items[it.id]; if (d && d.cat === 'weapon' && d.atkBonus && (it.count || 1) > 0) wpn = Math.max(wpn, d.atkBonus); });
    }
    return layerPart + bodyPart + wpn + ((p.spiritSense || 10) - 15) * 0.5;
  }

  function resolveStrike(S, att, def, move) {
    move = move || 'strike';
    const out = { move, dmg: 0, absorbed: 0, mpUsed: 0, text: '', special: null, destroyed: null };
    const jitter = 0.88 + rng().rand(S) * 0.24;
    const attLayer = effCombatLayer(att);
    const defLayer = effCombatLayer(def);

    if (move === 'guard') {
      att.mp = Math.min(att.maxMp, (att.mp || 0) + 12);
      att.shenClarity = Math.min(100, (att.shenClarity || 100) + 8);
      att._guardShield = (att._guardShield || 0) + 24;
      out.text = att.name + '收势回护，气沉丹田，真元与心神略微回稳。';
      return out;
    }
    if (move === 'martial') {
      const mb = FRX.Engine.Martial ? FRX.Engine.Martial.combatBonuses(att) : { meleeDmg: 0, critRate: 0, chansiLv: 0 };
      const hasStamina = !att.martial || (att.martial.stamina || 0) >= 15;
      if (att.martial) att.martial.stamina = Math.max(0, (att.martial.stamina || 0) - 15);
      const base = (22 + mb.meleeDmg) * (hasStamina ? 1 : 0.6);
      out.dmg = Math.round(base * jitter);
      if (mb.critRate > 0 && rng().chance(S, mb.critRate)) {
        out.dmg = Math.round(out.dmg * 1.8);
        out.text = att.name + '脚下一错欺近身前，借着光影角度递出刁钻一击——眨眼剑法的剑路专刺视线死角，正中对方破绽！';
      } else {
        out.text = att.name + (hasStamina ? '弃了繁复法术，施展开贴身武艺（拳脚刀剑并用）直取对方要害！' : '强撑着疲乏身子抢上近战，手脚已有些发沉（体力不济伤害打折）！');
      }
      if (mb.chansiLv > 0 && rng().chance(S, Math.min(0.55, mb.chansiLv * 0.13))) {
        att._guardShield = (att._guardShield || 0) + 14;
        out.text += ' 招尾你手腕一翻使出缠丝手，一带一卸将对方反扑的劲道卸去三分（护体 +14）！';
      }
    } else if (move === 'fubao' && findFubao(att)) {
      const fb = findFubao(att);
      const fbDef = FRX.Data.Items[fb.id] || { name: '符宝', power: 152 };
      const isGoldBrick = fb.id === 'fubao_jingguangzhuan';
      const costMp = Math.min(att.mp || 0, 36);
      att.mp = Math.max(0, (att.mp || 0) - costMp);
      att.shenClarity = Math.max(5, (att.shenClarity || 100) - 18);
      // 炼气修士只能激发符宝十分之一二威能，若真元不足威力再打折（金光砖公式数值保持不变）
      const mpScale = att.realm === '筑基' ? 1.45 : (costMp >= 30 ? 1 : 0.6);
      const fBase = isGoldBrick ? 158 : (fbDef.power || 152);
      out.dmg = Math.round(fBase * 0.16 * mpScale * jitter + attLayer * 6);
      out.special = 'fubao';
      fb.energyPool = (fb.energyPool == null ? 100 : fb.energyPool) - 14;
      out.text = isGoldBrick
        ? att.name + '咬破指尖往金光砖符宝上一抹，半空里骤然爆开一团刺目金霞！一块丈许金砖虚影轰然砸落（消耗大量真元，符宝威能又耗一分）！'
        : att.name + '并指一点、将灵力渡入剑符——符纸灰光大盛，一柄尺许灰色小剑破空而出，如灵蛇折转寒光流射直取要害（外人看去宛如飞剑，威能耗损一分）！';
      if (fb.energyPool <= 0) {
        const idx = att.inv.indexOf(fb);
        if (idx >= 0) att.inv.splice(idx, 1);
        out.destroyed = fbDef.name;
        out.text += ' 符纸上最后一点流光散去，整张符箓寸寸碎裂化作飞灰——这件符宝的威能已彻底耗尽作废！';
      }
    } else if (move === 'talisman' && Sref().countItem(att, 'talisman_huodan') > 0) {
      if ((att.mp || 0) >= 8) { att.mp -= 8; out.mpUsed = 8; } else { out.mpUsed = 0; }
      Sref().removeItem(att, 'talisman_huodan', 1);
      out.dmg = Math.round(44 * jitter + attLayer * 4);
      out.text = att.name + '抖手掷出一张赤红符纸，符纸化作一团圆头赤火呼啸扑向对方！';
    } else if (move === 'artifact' && Sref().countItem(att, 'item_feijian') > 0) {
      const cost = Math.min(att.mp || 0, 14);
      att.mp -= cost; out.mpUsed = cost;
      out.dmg = att.realm === '炼气' ? Math.round((44 + attLayer * 5) * jitter) : Math.round((50 + attLayer * 6) * jitter);
      out.text = att.name + '并指一引，腰间飞剑“锵”然出鞘化作一道流光直取要害！';
    } else if (move === 'poison') {
      if (Sref().countItem(att, 'wpn_dutie') > 0) {
        Sref().removeItem(att, 'wpn_dutie', 1);
        out.dmg = Math.round(28 * jitter);
        def._poisoned = (def._poisoned || 0) + 9;
        out.text = att.name + '袖中寒光一闪，三支喂毒袖箭破空攒射！即便未中要害，溅起的毒烟也让人真气一滞。';
      } else if (Sref().countItem(att, 'poison_wutou') > 0) {
        Sref().removeItem(att, 'poison_wutou', 1);
        out.dmg = Math.round(18 * jitter);
        def._poisoned = (def._poisoned || 0) + 14;
        def._stunnedTurns = 1;
        out.text = att.name + '迎风撒出一把乌头毒粉，辛辣白烟直呛对方面门，迷得对方睁不开眼！';
      } else {
        out.dmg = Math.round(8 * jitter);
        out.text = att.name + '想掏暗器毒粉，摸遍腰袋却发现没带在身上！只能胡乱打出一掌。';
      }
    } else {
      // 普通法术或武技：炼气二层以上火弹术；筑基期以雄厚液化真元施展青元剑光/真火诀
      if (att.realm === '炼气' && att.layer >= 2 && (att.mp || 0) >= 7) {
        att.mp -= 7; out.mpUsed = 7;
        out.dmg = Math.round((18 + att.layer * 8.5) * jitter);
        out.text = att.name + '掐诀念咒，掌心喷出一道尺许长的赤红火蛇直噬过去！';
      } else if (att.realm === '筑基' && (att.mp || 0) >= 14) {
        att.mp -= 14; out.mpUsed = 14;
        out.dmg = Math.round((30 + attLayer * 7.2) * jitter);
        out.text = att.name + '并指一引，丹田液化真元化作数道清冷青芒破空激射，直取对方周身要害！';
      } else {
        const pwr = (att.realm === '炼气' ? 14 + att.layer * 6 : (att.isOuyang ? 34 : (att.isMo ? 30 : 22)));
        const mb = FRX.Engine.Martial ? FRX.Engine.Martial.combatBonuses(att) : { meleeDmg: 0 };
        out.dmg = Math.round((pwr + mb.meleeDmg * 0.85) * jitter);
        out.text = att.name + (att.realm === '炼气' ? '法力不济，只得欺身近前挥拳猛击' + (mb.meleeDmg > 0 ? '（凭武艺底子出手又狠又稳）' : '') + '！' : '揉身抢进，拳掌夹风狠狠砸向对方要害！');
      }
    }

    // 罗烟步近战闪避（耗体力，法力远程符宝难凭身法躲开）
    if ((move === 'strike' || move === 'martial') && def.martial && FRX.Engine.Martial) {
      const drb = FRX.Engine.Martial.combatBonuses(def);
      if (drb.dodgeRate > 0 && rng().chance(S, drb.dodgeRate)) {
        def.martial.stamina = Math.max(0, (def.martial.stamina || 0) - 10);
        out.dmg = 0;
        out.text = def.name + '足尖轻点、脚下步法如青烟斜掠——罗烟步！你的攻势擦着对方衣角扑了个空！';
        return out;
      }
    }

    // 《青元剑诀》入门剑术加成：只在修得剑诀后生效，不影响未修者任何伤害公式
    if (att.swordManual && (att.swordManual.lv || 0) > 0 && out.dmg > 0 && (move === 'strike' || move === 'artifact' || move === 'martial')) {
      out.dmg = Math.round(out.dmg * (1 + 0.07 * Math.min(3, att.swordManual.lv)));
    }

    // 防御减免：护体法力、守御盾、金刚符、境界差压制
    if (def._guardShield && out.dmg > 0) {
      const absorb = Math.min(out.dmg, def._guardShield);
      out.dmg -= absorb; def._guardShield -= absorb; out.absorbed += absorb;
    }
    if (def._jinShield && out.dmg > 0) {
      const absorb = Math.min(out.dmg, def._jinShield * 0.6);
      out.dmg -= absorb; def._jinShield -= absorb; out.absorbed += absorb;
    }
    const realmGap = defLayer - attLayer;
    if (realmGap >= 1 && out.special !== 'fubao' && move !== 'talisman') out.dmg = Math.round(out.dmg * Math.max(0.55, 1 - realmGap * 0.14));
    if (out.dmg > 0 && (move === 'strike' || move === 'martial') && def.martial && FRX.Engine.Martial) {
      const mDr = FRX.Engine.Martial.combatBonuses(def).meleeDr;
      if (mDr > 0) out.dmg = Math.max(1, out.dmg - Math.round(out.dmg * mDr));
    }
    if (out.dmg > 0) out.dmg = Math.max(1, out.dmg);
    def.hp = Math.max(0, def.hp - out.dmg);
    return out;
  }

  // 求生逃跑概率纯计算（F4 遁速、封锁与退路；御风符 +0.35 的耗符由实际逃跑执行处扣减）
  function escapeChance(S, runner, chaser, ctx) {
    ctx = ctx || {};
    let c = 0.46 + (effCombatLayer(runner) - effCombatLayer(chaser)) * 0.06 + (runner.spiritSense - chaser.spiritSense) * 0.003;
    if (ctx.terrain === 'valley_open') c += 0.14;
    if (ctx.blocked) c -= 0.28;
    if (FRX.Engine.Martial) c += FRX.Engine.Martial.combatBonuses(runner).escapeBonus;
    if (Sref().countItem(runner, 'talisman_yufeng') > 0) c += 0.35;
    if (Sref().countItem(runner, 'item_wuxue') > 0) c += 0.12; // 封岳乌靴：灌注真元足下生风
    return Math.max(0.06, Math.min(0.96, c));
  }

  // NPC 求生 AI（F4 通用权重，非固定剧情演戏）
  function chooseNpcMove(S, npc, foe) {
    const hpRatio = npc.hp / npc.maxHp;
    const mpRatio = npc.maxMp ? npc.mp / npc.maxMp : 1;
    // 受伤嗑药
    if (hpRatio < 0.45 && Sref().countItem(npc, 'pill_yangjing') > 0) {
      return { kind: 'heal', text: npc.name + '见势不妙，迅速吞下一粒养精丹护住伤势！' };
    }
    // 求生阈值：风险厌恶高者低血量或真元枯竭优先逃（韩立 riskAversion 98 尤甚）
    const fleeThreshold = npc.isHanLi ? 0.62 : (0.34 + npc.personality.riskAversion * 0.0025);
    if ((hpRatio < fleeThreshold || (mpRatio < 0.16 && npc.maxMp > 0)) && rng().chance(S, (npc.personality.riskAversion / 100) * 0.9)) {
      return { kind: 'flee' };
    }
    if (findFubao(npc) && (npc.mp || 0) >= 36 && rng().chance(S, 0.55)) return { kind: 'fubao' };
    if ((npc.personality.riskAversion < 50 || rng().chance(S, 0.35)) && (Sref().countItem(npc, 'poison_wutou') > 0 || Sref().countItem(npc, 'wpn_dutie') > 0)) return { kind: 'poison' };
    if (Sref().countItem(npc, 'talisman_huodan') > 0 && rng().chance(S, 0.3)) return { kind: 'talisman' };
    if (Sref().countItem(npc, 'item_feijian') > 0 && (npc.mp || 0) >= 14) return { kind: 'artifact' };
    return { kind: 'strike' };
  }


  // ==================== v0.9.0 真法宝封存权限闸（方案 A）与筑基冲关闭环 ====================
  function canUseItem(S, p, itemId, mode) {
    mode = mode || 'use';
    const def = FRX.Data.Items[itemId];
    if (!def) return { ok: false, code: 'missing_item', msg: '查无此物。' };
    // 真法宝（cat === 'fabao'）：结丹期之前不可炼化入体、不可外部驱使，只可封存；古宝与符宝不受此禁
    if (def.cat === 'fabao') {
      const highEnough = p && (p.realm === '结丹' || p.realm === '元婴' || p.realm === '化神');
      if (!highEnough && (mode === 'battle' || mode === 'refine' || mode === 'equip' || mode === 'use' || mode === 'strike')) {
        return {
          ok: false,
          code: 'sealed_until_jiedan',
          msg: '筑基期尚无炼化法宝之能，只可封存待结丹——「' + def.name + '」内嵌结丹修士神识烙印，炼气、筑基修士不可炼化入体，亦不可强行外驭，只能收入储物袋封存。'
        };
      }
      if (!highEnough && mode === 'seal') return { ok: true, code: 'sealed', msg: '已将真法宝封存收好，待结丹后炼化。' };
      return { ok: true, code: 'allowed', msg: '' };
    }
    return { ok: true, code: 'allowed', msg: '' };
  }

  const ZHUJI_BASE_PILL = { four: 0.08, triple: 0.25, double: 0.40, tian: 0.55, five: 0.05 };
  const ZHUJI_BARE_PILL = { four: 0.02, triple: 0.06, double: 0.12, tian: 0.20, five: 0.01 };

  // 筑基成功率预估（UI 预览与 attemptZhuji 结算共用同一纯函数，所见即所得）
  function zhujiChanceEstimate(p, pillCount) {
    const n = Math.max(0, Math.min(8, Math.floor(pillCount || 0)));
    const rk = (p && p.rootKey) || 'four';
    if (n === 0) return ZHUJI_BARE_PILL[rk] != null ? ZHUJI_BARE_PILL[rk] : 0.02;
    const base1 = ZHUJI_BASE_PILL[rk] != null ? ZHUJI_BASE_PILL[rk] : 0.08;
    // 前 3 颗连服概率边际递减（第2颗+65%系数、第3颗+40%系数）；第 4～8 颗单颗直接概率提升趋微（每颗仅 +0.8%）
    let mult = 1;
    if (n >= 2) mult += 0.65;
    if (n >= 3) mult += 0.40;
    const extraDirect = n >= 4 ? (n - 3) * 0.008 : 0;
    // 第 4～8 颗药力破壁积累（韩立四灵根连服 8 粒正史路径调和）：13 层圆满每颗 +8.5% 破壁权重，未满 13 层减半
    const surgePer = p && p.layer >= 13 ? 0.085 : 0.0425;
    const surge = n >= 4 ? (n - 3) * surgePer : 0;
    const perfectBonus = (p && p.layer >= 13) ? 0.04 : 0;
    const zhaPenalty = (p && (p.danZha || 0) > 70) ? 0.06 : 0;
    const familiarBonus = Math.min(0.06, ((p && p.zhujiLedger && p.zhujiLedger.fails) || 0) * 0.02);
    return Math.max(0.01, Math.min(0.85, +(base1 * mult + extraDirect + surge + perfectBonus - zhaPenalty + familiarBonus).toFixed(4)));
  }

  function layerSubStage(layer) {
    if (layer >= 13) return '圆满';
    if (layer >= 11) return '后期';
    if (layer >= 8) return '后期';
    if (layer >= 4) return '中期';
    return '初期';
  }

  // 筑基丹闭关冲关：耗 90 天时钟、按批次扣丹；失败不无理由爆体，最多掉 1 层且不跌破炼气 10 层
  function attemptZhuji(S, p, pillCount) {
    if (!S || !p) return { ok: false, msg: '人物或世界数据缺失。' };
    const n = Math.max(1, Math.min(8, Math.floor(pillCount || 1)));
    if (p.realm !== '炼气') return { ok: false, msg: p.realm === '筑基' ? '你已筑基功成，无需再服筑基丹冲关。' : '尚未引气入体，谈何筑基。' };
    if (p.layer < 10) return { ok: false, msg: '炼气后期（十层起）真元方堪一用——你当前炼气 ' + p.layer + ' 层，强服筑基丹只会白白浪费灵丹冲伤经脉。' };
    if (Sref().countItem(p, 'pill_zhuji') < n) return { ok: false, msg: '背包里的筑基丹不足 ' + n + ' 粒。' };
    if (p.travel) return { ok: false, msg: '你正在赶路途中，须寻一处安稳静室落脚方能闭死关冲击筑基。' };
    if (S.stage) return { ok: false, msg: '眼前尚有未了结的对局或急事，先处理完当前事件再闭门冲击筑基（未扣丹、未耗时）。' };
    if ((p.hp || 0) < (p.maxHp || 100) * 0.5) return { ok: false, msg: '伤势过重、气血两亏，先静养调理至五成气血以上再冲关。' };

    const prob = zhujiChanceEstimate(p, n);
    const usedRes = Sref().consumeZhujiBatch(p, n);
    Sref().ensureZhujiLedger(p);
    p.zhujiLedger.attempts += 1;

    const Clock = FRX.Engine.Clock;
    const rep = Clock && Clock.advanceDays ? Clock.advanceDays(S, 90, { mode: 'zhuji' }) : { daysPassed: 90, stoppedBy: null };
    const passed = rep ? rep.daysPassed : 90;
    if (p.dead) return { ok: false, dead: true, daysPassed: passed, pillCount: n, msg: '闭关冲关第 ' + passed + ' 天，你因旧疾、毒蛊或寿元耗尽离世，未竟的筑基之梦随命而绝（已服丹药不返还）。' };
    // 非死亡中断（墨大夫命运钩子剧情舞台、stopFn 等）或未满 90 天：严禁提前掷骰结算筑基
    if (!rep || rep.stoppedBy || passed < 90) {
      const stopTxt = (rep && rep.stoppedBy) || '未满九十日';
      Sref().addLifeLedger(S, p, { tag: '冲关中断', text: p.name + '服筑基丹 ' + n + ' 粒闭死关冲击筑基，第 ' + passed + ' 天因外因打断未能贯通周天，药力散逸但未遭反震折损根基。' });
      return { ok: false, interrupted: true, daysPassed: passed, stoppedBy: stopTxt, pillCount: n, msg: '闭关冲关至第 ' + passed + ' 天被外因打断（' + stopTxt + '）！周天药力未贯通冲壁便被迫收功——未至反震伤根基之地（境界层数不变、不记失败熟悉度、不额外叠冲关反震丹毒），但已服下的 ' + n + ' 粒筑基丹药力已散无法收回。先处理眼前急事，事后再择吉日冲关。' };
    }

    if (rng().chance(S, prob)) {
      p.realm = '筑基'; p.layer = 0; p.subStage = '初期'; p.exp = 0;
      p.maxMp = Math.round((p.maxMp || 200) * 3.2 + 120); p.mp = p.maxMp;
      p.maxHp = Math.round((p.maxHp || 150) * 1.6 + 80); p.hp = p.maxHp;
      p.spiritSense = Math.round((p.spiritSense || 40) * 1.8);
      p.lifespanYears = Math.max(p.lifespanYears || 0, 240);
      p.knownLayer = 0; p.hasHiddenLayer = false;
      p.danZha = Math.min(100, (p.danZha || 0) + 8 * n);
      Sref().addLifeLedger(S, p, { tag: '筑基功成', text: p.name + '闭关三月连服筑基丹 ' + n + ' 粒，一举轰开天门踏入筑基初期（寿元大增，真元液化）。' });
      return { ok: true, success: true, prob, pillCount: n, days: 90, msg: '三月闭死关，' + n + ' 粒筑基丹的药力如惊涛拍岸——丹田真元终于液化成溪！你一举冲破筑基天门，踏入【筑基初期】！寿元大涨、神识倍增，体内丹毒亦随暴涨的药力有所淤积。' };
    }

    p.zhujiLedger.fails += 1;
    p.danZha = Math.min(100, (p.danZha || 0) + 10 * n);
    const severe = p.danZha > 85 || n >= 6;
    let layerLost = 0;
    if (severe && p.layer > 10) {
      p.layer -= 1; layerLost = 1; p.exp = 0;
      p.subStage = layerSubStage(p.layer);
      p.knownLayer = Math.min(p.knownLayer || p.layer, p.layer);
    } else {
      p.exp = Math.round((p.exp || 0) * 0.6);
    }
    p.hp = Math.max(1, Math.round(p.maxHp * 0.7));
    const familiar = Math.min(6, p.zhujiLedger.fails * 2);
    Sref().addLifeLedger(S, p, { tag: '筑基受挫', text: p.name + '闭关服筑基丹 ' + n + ' 粒冲击筑基未果，药力反震伤损元气（丹毒与修为受损）。' });
    return {
      ok: true, success: false, prob, pillCount: n, days: 90, layerLost,
      msg: '药力冲击天门三月，终究差了最后一线火候！丹力反震让你经脉剧痛、元气大伤（休养至七成气血' + (layerLost ? '，修为折损跌落 1 层，退回炼气 ' + p.layer + ' 层' : '，本层修为有所折损但未掉层') + '，未至爆体亡命之地。）服药次数已记入账本，熟悉关隘后下次再冲把握微增（当前关隘熟悉 +' + familiar + '%）。'
    };
  }

  FRX.Engine.Laws = {
    ROOT_COEFF, TRUE_ROOT_LABEL, rootKnowledgeOf, rootStatusText, LAYER_EXP, LAYER_CN, realmLabel, lifespanForLayer, enterQi, dailyCultivateExp, refineRateFor,
    takePill, tryBreakthrough, checkRecipeMaterials, hasBottle, condenseTick, usePureDrop, useDiluted, drinkLiquid, pourBrass,
    bottleStageOf, startBottleObserve, bottleSmashTry, bottleDoTest, bottleVerifyHerb, masterBottleDirectly, isBottleMastered,
    sowPlot, waterPlot, fertilizePlot, flushPlot, harvestPlot, harvestCountFor, agriEffects, refinePill, probeCultivation,
    combatPowerBase, resolveStrike, escapeChance, chooseNpcMove, findFubao, effCombatLayer,
    canUseItem, zhujiChanceEstimate, attemptZhuji
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
