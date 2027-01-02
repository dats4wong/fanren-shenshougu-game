/* 任务指引与差事系统（纯逻辑层，无 DOM 依赖）
 * 设计原则：
 * 1. 韩立正传指引 = 「原著求生手册」：讲清路人玩家“韩立原著到底做了什么才活下来”，按真实账本自动打勾，绝不强制任务链、不锁死偏航选择。
 * 2. 宗门/坊市差事 = 由宗门与商户发布的真实可接取委托，是银钱、经营与情报系统的补充；有期限、有交付地点、有冷却。
 * 3. 全部状态存放于 S.guideData 纯 JSON，随既有存档自然保存；旧档无此字段自动初始化。
 */
(function (root) {
  'use strict';
  const FRX = root.FRX = root.FRX || {};
  FRX.Engine = FRX.Engine || {};
  const Sref = () => FRX.Engine.State;
  const Actions = () => FRX.Engine.Actions;

  function ensure(S) {
    if (!S.guideData) {
      S.guideData = { flags: { pureDrops: 0, harvests: 0, maxAge: 0, refines: 0 }, activeJobs: {}, cooldowns: {}, doneCounts: {} };
    }
    const g = S.guideData;
    if (!g.flags) g.flags = { pureDrops: 0, harvests: 0, maxAge: 0, refines: 0 };
    ['pureDrops', 'harvests', 'refines', 'waters', 'cultDays', 'deliveries', 'moVisits'].forEach(k => { if (g.flags[k] == null) g.flags[k] = 0; });
    if (!g.activeJobs) g.activeJobs = {};
    if (!g.cooldowns) g.cooldowns = {};
    if (!g.doneCounts) g.doneCounts = {};
    if (!g.startDay) g.startDay = S.day;
    return g;
  }

  // 供 Actions 在成功执行种田/纯滴/炼丹/修炼/交账后回调，防止玩家“用完即吃”导致里程碑漏记
  function note(S, type, value) {
    const g = ensure(S);
    if (type === 'pureDrop') g.flags.pureDrops += 1;
    if (type === 'harvest') { g.flags.harvests += 1; g.flags.maxAge = Math.max(g.flags.maxAge || 0, Number(value || 0)); }
    if (type === 'refine') g.flags.refines += 1;
    if (type === 'water') g.flags.waters += 1;
    if (type === 'cultDays') g.flags.cultDays += (Number(value) || 0);
    if (type === 'deliver') g.flags.deliveries += 1;
    if (type === 'moVisit') g.flags.moVisits += 1;
  }

  function spoilerOn(S) { return !(S.flags && S.flags.guideSpoilerOff); }
  function toggleSpoiler(S) {
    S.flags = S.flags || {};
    S.flags.guideSpoilerOff = !S.flags.guideSpoilerOff;
    return spoilerOn(S);
  }

  function cnt(p, id) { return Sref().countItem(p, id); }
  function me(S) { return S.people[S.playerUid]; }

  // ==================== 原著韩立求生全脉络（十章年表） ====================
  const HANLI_TIMELINE = [
    {
      age: '10 岁 · 入七玄门', title: '寒门药童入神手谷',
      canon: '三叔带韩立进七玄门测骨，被神手谷主墨居仁挑中收为弟子，传《长春功》。外人看来是福缘，实际上墨居仁看中的是他“有灵根的年轻肉身”——他寿元将尽，想夺舍续命。',
      why: '活下来先靠“藏”：在墨眼皮底下收敛锋芒、做好药童本分，不让对方太早把你当成失控的威胁。',
      scope: '开局背景（越历六十年前后已发生）'
    },
    {
      age: '14 岁 · 试出小绿瓶之秘', title: '小绿瓶催药之始',
      canon: '韩立十岁入神手谷去寻张铁的路上踢落叶拾得小绿瓶，吸星月光点第八日开盖得一滴绿液后被琐事搁置四年；十四岁心魔后重翻皮袋寻出小瓶，经灰毛兔试毒、药田泼液一夜催长与兔肉验毒，终于证实绿液催熟草木之能（纯滴可增百年药龄，离瓶一刻钟即散，不可直饮活物）。',
      why: '这是韩立翻身的根本底牌！他是四灵根（伪灵根），吸纳灵气驳杂缓慢，若无灵药丹药辅助，光靠打坐一辈子也难摸到炼气四层。小绿瓶等于给了他一座随身的百年药园。',
      scope: '开局已持有（绿液只能浇草木，对活人是剧毒）'
    },
    {
      age: '14.5 岁 · 本局开局', title: '种田炼丹冲四层',
      canon: '越历六十四年秋，韩立已炼气三层。墨居仁咳血渐重、眼神越来越不对劲。韩立一边继续种田除草伪装老实，一边用绿液催熟三乌草、黄龙草炼黄龙丹/金髓丸，把长春功往炼气四层推。',
      why: '炼气四层是墨居仁愿意耐心谈判的“最低门槛”，更是夺舍反杀时的神魂与身体本钱。',
      scope: '本片可玩 · 指引第一卷'
    },
    {
      age: '15 岁前后 · 茶局虫丸', title: '吞下虫丸争一年',
      canon: '墨居仁在后屋摆茶局摊牌，逼韩立服下「尸虫丸」——一年内不给解药便虫破脏腑而死。',
      why: '韩立当时若当场撕破脸硬拼，肉身战力未必斗得过老江湖墨居仁。他的活法是“先服软吞下虫丸”换时间，然后拼命催药炼丹冲四层，用四层功力当吊住墨胃口的筹码。',
      scope: '本片可玩 · 指引第二卷'
    },
    {
      age: '虫丸死线临近', title: '后屋摊牌讨解药',
      canon: '死线逼近时，韩立不再装三层，而是在后屋亮出炼气四层功力——向墨居仁证明：杀了他容易，但用四层肉身夺舍更能成、也更难得。墨果然忌惮又惊喜，交出银瓶解药。',
      why: '记住原著套路：“展露四层换解药”是取药的关键选项。但墨居仁生性多疑狠毒，解药并非白给。',
      scope: '本片可玩 · 指引第二卷末'
    },
    {
      age: '16 岁前后 · 夺舍之夜', title: '识海魂战反杀',
      canon: '墨居仁元神出窍闯入韩立识海欲强夺肉身，谁知韩立识海里还牵出另一个寄居的残魂——散修余子童。三人混战，韩立凭借凝练神魂、心智坚忍与丹药后援，先灭墨居仁主元神，再制住余子童残魂。',
      why: '魂战手诀（经千次压测验证的高胜率打法）：平时多「凝识为剑」主攻墨主元神；隔几回合用一次「示弱诱敌」再接攻击（下一轮威力翻倍）；余子童残魂现身时点「挑拨互咬」让他们先内耗；自方魂力跌破三成立刻「引动丹药」吃养精丹/金髓丸回魂（魂力+13）！进魂战前身上备至少 2~3 粒养精丹，静养几日让“神清”回满。',
      scope: '本片可玩 · 指引第三卷'
    },
    {
      age: '夺舍之后', title: '绝笔信拆出阴毒',
      canon: '反杀夺舍后，韩立翻检墨居仁枕下与床底，得私印与一封写给嘉元城严氏的绝笔家书。拆开细读才惊觉：刚才服下的解药里被混了阴寒剧毒，七百三十日后寒毒攻心必死，唯有墨府暖阳宝玉可解！',
      why: '很多路人玩家的死局就出在这里：以为赢了夺舍就万事大吉，把信塞包里不拆，安静种两年田直接毒发。所以活下来后第一时间搜屋、第一时间拆信！',
      scope: '本片可玩 · 指引第四卷前半'
    },
    {
      age: '南下嘉元城', title: '墨府借暖阳宝玉',
      canon: '韩立带着墨居仁的信物南下嘉元城求见严夫人。独霸山庄庄主「怒狮」欧阳飞天（纯凡人武道宗师、横练霸王甲，派第七弟子吴剑鸣渗透墨府）逼迫墨府。原著韩立潜入独霸山庄数日，趁其独自赏月祭剑符枭首，提首级换暖阳宝玉温养拔毒。游戏内亦保留人情除贼借玉或付押金租玉双路。',
      why: '两条稳路任选：①不想赌命就掏 150 两押金租玉（三日温养后还玉退 100 两，净花 50 两，搜墨的遗物后银钱绰绰有余）；②想走快意侠义路就替严氏除掉怒狮欧阳飞天——他是凡人武道宗师（240 血、霸王甲极耐拳脚刀剑），若有剑符（原著韩立即凭此剑）可在严氏面板直接选「剑符暗袭」一剑破之，否则备足符箓法器或借曲魂协同再动手，否则付押金更稳。',
      scope: '本片可玩 · 指引第四卷后半'
    },
    {
      age: '约 18 岁 · 越历六十八年前后', title: '野狼帮大战夺升仙令',
      canon: '野狼帮举兵攻打七玄门总坛彩霞山，掀起血雨腥风。散修金光上人（炼气三层，金丝红袍三尺侏儒，黑匣中祭画灰小剑的「剑符」化作灰芒飞剑，另持一枚古令「升仙令」）受贾天龙重金礼聘卷入局中。原著韩立以驱物术隔空夺其剑符、火弹术焚杀金光上人，并夺得升仙令。',
      why: '原著韩立从来不是逢硬茬就莽上去：他等的是局势大乱时的空隙与后手。升仙令可请七玄门直接呈报越国七大仙门（掩月宗、黄枫谷、灵兽山、清虚门、化刀坞、天阙堡、巨剑门）验令引荐，免去升仙大会搏杀。',
      scope: '本片可玩 · 指引第五卷（世界时钟自走，不等任何人）'
    },
    {
      age: '后续原著脉络', title: '入七派与血色试炼',
      canon: '凭升仙令（或升仙大会）拜入越国七派之一后，韩立从低阶外门弟子做起，经营药园炼丹。血色禁地古禁往常五年一衰开启五日、仅限炼气修士进入，本届闭禁后七派封门恢复灵气六十年；韩立须在炼气期抓紧这最后一届入禁采药换取筑基丹，约在 25 岁冲击筑基。',
      why: '拜入七派后的宗门名籍、百药园灵田、地肺之火、坊市易宝、谷外风波、血色禁地五天生死试炼、筑基后的灵眼之泉洞府与私田布阵、天星宗秘店残阵与五年之约、千竹教傀儡夺舍局及古书页传承，现已开放亲身体验；更往后的燕家与越京风云留待下一卷展开，世界时钟仍会照常推演各人命运。',
      scope: '本片可玩 · 第二至三卷表层'
    }
  ];

  // 当前韩立对应年表第几章（0 起算，仅用于年表“当前位置”高亮）
  function currentTimelineIndex(S, p) {
    if (!p.isHanLi) return -1;
    if (S.people.npc_mo.dead) {
      if (p.yindu) return p.yindu.revealed ? 7 : 6;
      return 8;
    }
    if (S.world.moStage === 'antidote_taken' || S.world._playerTookAntidoteDay) return 5;
    if (p.chongwan) {
      const left = p.chongwan.deadlineDay - S.day;
      return left <= 85 ? 4 : 3;
    }
    return 2;
  }

  // ==================== 角色认知铁律：韩立对师父的「察觉度」（moDoubt） ====================
  function moDoubtOf(S) {
    const p = me(S);
    if (p.moDoubt == null) p.moDoubt = p.uid === 'npc_hanli' ? 12 : 0;
    return p.moDoubt;
  }
  function moAwareness(S) {
    const p = me(S), m = S.people.npc_mo;
    const d = moDoubtOf(S);
    const stage = S.world.moStage || 'observing';
    const moGone = !!(m && m.dead) || !!p.chongwan || stage !== 'observing';
    if (moGone || d >= 70) return { tier: 'awake', value: d, label: '已撞破生死真相' };
    if (d >= 35) return { tier: 'doubt', value: d, label: '心头疑云暗涌（察觉度 ' + Math.round(d) + '/70）' };
    return { tier: 'trust', value: d, label: '视墨为恩师 · 尚无杀心认知（察觉度 ' + Math.round(d) + '/70）' };
  }

  function bottleDailyStepInfo(S, f) {
    const p = me(S);
    const b = S.world.bottle;
    const st = FRX.Engine.Laws.bottleStageOf(b);
    const base = { done: false, act: 'open_bottle', btn: '拿出小瓶细究' };
    if (st === 'mastered') {
      const dropsNow = b.drops || 0;
      const hlReady = !!(FRX.Engine.Laws.checkRecipeMaterials && FRX.Engine.Laws.checkRecipeMaterials(p, 'pill_huanglong').ok);
      const pureUsed = (f.pureDrops || 0) >= 1;
      if (hlReady && (f.refines || 0) < 1) {
        return Object.assign(base, {
          title: '三乌草与黄龙草都备齐了！去药庐开炉炼第一炉黄龙丹',
          desc: '一炉黄龙丹要「三乌草×2（≥3年）＋黄龙草×2（≥3年）」，你包里的料已经凑齐！现在去药庐修炼面板「丹炉炼药」点「开炉炼一炉」（初次开炉逢百年灵药必成丹），炼好后在下方「丹药服用」服丹冲四层。',
          where: '药庐修炼面板 → 丹炉炼药「开炉炼一炉」→ 丹药服用「服一粒」→ 冲击下一层',
          cost: '开炉耗时 2 日；服增元丹涨真元很快',
          done: (f.refines || 0) >= 1,
          act: 'open_cultivate', btn: '去药庐开炉炼丹 ›', card: 'cultivate',
          canon: '原著里韩立把催熟的好药留给自己炼丹，只拿年份浅的应付公账——这才是真正的底牌。',
          safeCanon: '丹药留在自己手里最要紧，千万别随便示人。'
        });
      }
      if (pureUsed && !hlReady && dropsNow < 1) {
        return Object.assign(base, {
          title: '绿液用完了，两味主料还没凑齐：先静修等瓶中凝露',
          desc: '一炉黄龙丹需要三乌草和黄龙草两种草各 2 株（≥3年）。瓶中绿液已经见底（每 7 个晴夜才凝 1 滴），与其在药田干等，不如回药庐静修几日——既涨真元，又等绿液凝出来再催剩下那味草。',
          where: '药庐修炼面板 → 点朱砂主按钮「静修七日」（纯苦修明账；黄龙丹可留到最后冲关再用）',
          cost: '静修推进时日等绿液凝结；药田顶部集料板会实时标出还缺哪一味',
          done: false,
          act: 'open_cultivate', btn: '去药庐静修等凝露 ›', card: 'cultivate',
          canon: '',
          safeCanon: '绿液凝出后回药田点「集料板」标出的缺料药畦即可，别把绿液点在苦莲花上（苦莲花是金髓丸料，不是黄龙丹主料）。'
        });
      }
      return Object.assign(base, {
        title: pureUsed ? '按「三乌草＋黄龙草」两味主料补齐缺口，再去开炉' : '用纯滴绿液分别催百年三乌草与黄龙草（各一畦即够炼丹）',
        desc: '炼一炉黄龙丹要三乌草×2（≥3年）和黄龙草×2（≥3年）。一滴绿液浇一畦能收 3 株百年药，但只出这一种草——所以两种草都得有百年货！去药田看顶部「集料进度板」，优先把绿液点给还没备齐的那味草（别点在苦莲花上），收齐两种草就去开炉。',
        where: '百草园药田 → 顶部集料进度板指路 → 缺哪味点那畦「纯滴绿液」→ 收获成熟药',
        cost: '每滴绿液 +100 年药龄；每 7 个晴夜凝 1 滴绿液，最多存 3 滴',
        done: (f.pureDrops || 0) >= 1 && (f.refines || 0) >= 1,
        act: 'open_farm', btn: '去药田按集料板催药 ›', card: 'farm',
        canon: '小绿瓶纯滴可增百年药龄且可叠加，绿液对活物剧毒不可直饮。',
        safeCanon: '原著中韩立 14 岁试出小绿瓶催药之能后，靠催药炼丹补灵根之劣，并将此秘深藏心底。'
      });
    }
    if (st === 'forgotten') {
      return Object.assign(base, {
        title: '闲下来时，把贴身暗袋里那只小绿瓶翻出来细看看',
        desc: '你暗袋里还压着一只十岁刚入谷那年从落叶堆里踢出来的青幽幽小瓶——瓶盖拧不开、石头砸不烂，后来就忘了。这两天心头安稳，不如趁晴夜把它放到屋外空旷无遮的地方摆一摆，看它到底是个什么物件。',
        where: '背包「小绿瓶」专属卡、或药田顶部小瓶栏 → 点「拿出小瓶细究」→ 选「今夜放到屋外空地摆着试试」',
        cost: '花 1 日夜里观察（期间照常种田修炼两不耽误）',
        canon: '原著韩立十岁去寻张铁路踢落叶捡到小绿瓶，开篇四年间并未参透其奥秘。',
        safeCanon: '原著中韩立十岁捡到小瓶，四年后十四岁才重新翻出来琢磨用途。器物有灵，得讲究法门而不是蛮力。'
      });
    }
    if (st === 'absorbing') {
      const cd = Math.min(7, (b.chargeDays || 0)).toFixed(1);
      return Object.assign(base, {
        title: '小瓶夜夜吸星光 · 静候金文开盖（已蓄 ' + cd + ' / 7 日光华）',
        desc: '那夜屋外光丝入瓶的景象让你心里直打鼓。瓶身花纹发亮是在攒力气——晴天夜里放屋外吸得最快，雨天乌云能遮去大半光华。你只管白天照常种田修炼，过几日它自会给你答案。',
        where: '打开「小绿瓶」抽屉可看精确蓄露格数，或点「静候一昼夜」/ 药庐「静修七日」推进日子',
        cost: '需攒满约 7 个晴夜的光华，阴雨夜推进极慢',
        canon: '原著设定：小瓶吸收光点时放在屋外广阔处效果最好，门窗紧闭或阴雨浓云时吸收受阻。',
        safeCanon: '原著设定：小瓶吸收光点时若关在屋里门窗紧闭会吸得很差，放在屋外广阔处效果最好；阴雨无月时难以凝聚精华。'
      });
    }
    if (st === 'unsealed') {
      return Object.assign(base, {
        title: '瓶盖开了！瓶底那一滴碧绿的液体，到底是什么来头？',
        desc: (b.drops || 0) >= 1 ? '瓶面浮现金色古字符后瓶盖自开，瓶底躺着黄豆大的一滴绿水。你才不敢自己喝！不如去谷外厨房花三钱银子买两只灰毛兔回来，掺清水喂给它们，先探一探这东西是补是毒——或者保守些，先泼在院角草苗根上看看。' : '瓶中绿液暂时用尽了。瓶盖已开，把它放在院里夜间会自动吸光重新凝露（七日一滴），去修炼或干几天农活，过几日再来看。',
        where: '「小绿瓶」抽屉 → 选试药方式（推荐「掺水喂兔」亲历原著名场面，也能选温和泼草法）',
        cost: '用掉 1 滴绿液与少许碎银，耗 1 日试验',
        canon: '原著第 23 章《试药兔》：韩立去大厨房买灰毛兔喂稀释绿液，兔子皮胀如瓜惨死，残水泼到药田草药上。',
        safeCanon: '原著第 23 章《试药兔》：韩立正是不敢拿自己试药，才花钱去大厨房买灰毛兔来做试验的。'
      });
    }
    return Object.assign(base, {
      title: '去药田看那几株沾了碧水的草苗长成了什么样',
      desc: (b.spillGrown || S.day >= (b.spillDay || 0)) ? '昨天泼过绿水的药苗一夜之间从两三年小苗蹿成了十几年份的老药！先别急着往嘴里塞——谨慎起见，再抓两只新兔子，用这草熬成壮骨汤喂它们两天，看看药性有没有变异再说！' : '残水刚泼下去还没动静，今晚早些歇息，明天一早就去药田看草苗的变化。',
      where: '「小绿瓶」抽屉 → 点「采下这畦催生药喂兔观察两日」→ 亲眼确认安全后正式掌握',
      cost: '再花少许碎银买兔，静候两日观察',
      canon: '原著第 25 章《插柳成》：一两年草药泼了稀释残液一夜长成十几年药性，韩立再以催生草药喂兔验证无毒。',
      safeCanon: '原著第 25 章《插柳成》：绿液残水泼到一两年草药上，一夜变成十几年药性；韩立狂喜后第一件事仍是买兔子试药性是否变异。'
    });
  }

  // 未看破杀机前的「弟子日常 / 暗涌初察」生涯卷（只讲韩立当下知道的事，不剧透未来生死）
  function hanLiDailyGuide(S) {
    const p = me(S), f = ensure(S).flags;
    const tier = moAwareness(S).tier;
    const bottleDrops = (S.world.bottle && S.world.bottle.ownerUid === p.uid) ? (S.world.bottle.drops || 0) : 0;
    const bottleMastered = FRX.Engine.Laws.isBottleMastered(S);
    const bInfo = bottleDailyStepInfo(S, f);
    if (tier === 'doubt') {
      return {
        key: 'daily_doubt', hanTier: tier, volLabel: '暗流微澜', tone: 'urgen',
        title: '心头疑云 · 不露声色的求证',
        tagline: '师父待你的好是真的，可那些说不通的细节也越来越扎眼。在看清真相之前，别把心里那点疑心摆在脸上。',
        warn: '疑心不是证据：贸然顶撞或逃跑只会打草惊蛇。眼下最稳的做法，是一边把功课和药田做得让人挑不出错，一边多留几只耳朵、几张防身底牌。',
        warnUrgent: false,
        lore: '这些日子你照常浇水、收药、打坐，给师父交公账时也恭恭敬敬。可师父接过药篓时看你的眼神、厉飞雨酒后那句欲言又止的话、阿桑说半夜瞧见的白头发老头……像针尖一样，偶尔在夜深人静时扎你一下。师父给你的衣食功法恩情都是真的，可你自己的命，也只有这一条。',
        progress: (bottleMastered ? '小绿瓶绿液 ' + bottleDrops + '/3 滴' : '小绿瓶尚未摸透用途（瓶中玄机探索中）') + ' · 长春功 ' + (p.layer || 0) + ' 层 · 真元 ' + Math.round(p.exp || 0),
        steps: [
          { text: '照常去后屋请安交药账，借搭话和把脉多看看师父的气色与问话', done: f.deliveries >= 1, act: 'talk_mo' },
          { text: '找药童阿桑塞糖问怪事，或去山下找厉飞雨听他酒后一句劝', done: !!(S.flags.clueSang && S.flags.clueLifei), act: 'nearby_people' },
          { text: '去青牛镇回春堂请教孙药师药理，学一手辨药炼药的真本事', done: !!S.flags.askedSunTaught, act: 'shop_pharmacy' },
          { text: '给自己悄悄攒点防身家底（丹药≥4粒，或备好暗器毒粉）', done: (cnt(p, 'pill_huanglong') + cnt(p, 'pill_jinsui') + cnt(p, 'pill_yangjing')) >= 4 || cnt(p, 'wpn_feizhen') >= 2 || cnt(p, 'poison_wutou') >= 1, act: 'open_cultivate' }
        ],
        tip: '【玩家注·非角色认知】细步流已为你把「求证—暗备—防身」拆成可逐条达成的具体去处。若某一日你真正撞破师父的心意（或坐上那张茶桌），指引会自动翻进生死求生长卷。',
        buttons: [
          { label: '去后屋请安交账', act: 'talk_mo' },
          { label: '去青牛镇药铺请教', act: 'shop_pharmacy', primary: true }
        ]
      };
    }
    return {
      key: 'daily', hanTier: tier, volLabel: '第一卷', tone: 'calm',
      title: '晨昏有度 · 神手谷弟子本分',
      tagline: '从五里沟走出来的农家娃，成了七玄门后谷的医童弟子。把药田种好、把长春功练扎实，就是师父眼中的好徒弟。',
      warn: bottleMastered
        ? '日常小账：小绿瓶现存绿液 ' + bottleDrops + '/3 滴（满 3 滴便不再凝，用了才长）。浇水不费银钱；催熟的好药材自己留着炼丹，交公账只交寻常年份的——怀璧其罪，莫叫旁人看出蹊跷。'
        : '日常小账：师父立过规矩，口诀每精进一层每月月钱翻倍，所以练真元既为修行也为饭碗。药田浇水不要钱，收公账药交给师父能得赏银。你暗袋里那只小绿瓶还没摸透，闲来值得好好琢磨。',
      warnUrgent: false,
      lore: '你乳名叫二愣子，老家在镜州五里沟。十岁那年三叔把乡里几个孩子引荐进七玄门，别的孩子身手都比你灵巧，你却在选拔里落了后——正当要被退回外门杂役时，神手谷的墨大夫偏偏看中了你，破格收你做了亲传弟子。这四年半，墨师父教你识字、辨百草、传你一套名为《长春功》的养生内功；虽说你资质平平、进境不算快，师父也从没短过你衣食药材。眼瞅着你虚岁快十五了，师父待你越发和气，你也该把百草园的公账和自身功课拾掇得妥妥帖帖，莫辜负老人家的心血。',
      progress: '当前《长春功》：炼气' + (['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二', '十三'][p.layer] || p.layer) + '层 · 真元 ' + Math.round(p.exp || 0) + '/460 · 袖中银钱 ' + (p.silver || 0).toFixed(1) + ' 两',
      steps: [
        { text: '去百草园给药田浇两遍水、看看苗子成色（点「百草园药田」）', done: f.waters >= 2 || f.harvests >= 1, act: 'open_farm' },
        { text: '去药庐打坐七日，体味「静修七日」给真元带来的进境', done: f.cultDays >= 7, act: 'open_cultivate' },
        { text: '收药后去后屋给师父呈交一株公账药材（换赏银与师父夸奖）', done: f.deliveries >= 1, act: 'talk_mo' },
        { text: '请师父搭一次脉，听听他亲授的行气口诀（12 日一次）', done: (S.flags.moLastTeachDay || 0) > 0, act: 'talk_mo' },
        { text: bInfo.title, done: bInfo.done, act: bInfo.act },
      ],
      tip: '【玩家注·非角色认知】第一次点开每个功能时，面板顶部都会弹一张「功能引入卡」讲清它是什么、三步怎么点、投入能换回什么。之后随时可到「手册 → 生计手艺百科」重看。',
      buttons: [
        { label: '去药田打理药苗', act: 'open_farm', primary: true },
        { label: '去药庐打坐练功', act: 'open_cultivate' }
      ]
    };
  }

  // ==================== 韩立正传五卷实时指引 ====================
  function hanLiGuide(S) {
    const p = me(S), f = ensure(S).flags, spoiler = spoilerOn(S);
    const moDead = !!(S.people.npc_mo && S.people.npc_mo.dead);
    const stage = S.world.moStage;
    const yangPills = cnt(p, 'pill_yangjing') + cnt(p, 'pill_jinsui');

    // 第 2 卷：身中虫丸尚未服解药
    if (p.chongwan && stage !== 'antidote_taken') {
      const left = Math.max(0, Math.round(p.chongwan.deadlineDay - S.day));
      const steps = [
        { text: '将长春功冲上炼气四层（当前 ' + p.layer + ' 层）——四层是你跟墨谈判的最大本钱', done: p.layer >= 4 },
        { text: '备好至少 2 粒回魂丹药（养精丹/金髓丸，现有 ' + yangPills + ' 粒），为不久后的夺舍做准备', done: yangPills >= 2 },
        { text: '在虫丸死线 ≤85 天窗口内，去神手谷后屋主动摊牌讨解药（剩 ' + left + ' 天）', done: left <= 85 }
      ];
      return {
        key: 'worm', volLabel: '第二卷', title: '虫丸枷锁 · 以四层换生机',
        lore: '墨居仁拿尸虫丸锁你的生死，逼你一年之内就范。但他是想夺舍你，不是想杀你——你越能修到四层，他越舍不得你这具躯壳，也越愿意把解药交出来。',
        steps,
        tip: spoiler
          ? '原著活路：别怕服软，趁还有时间用绿液催百年灵药炼丹冲四层。虫丸剩 ≤85 天就能主动推门摊牌，点「展露四层换解药」；若拖到剩 ≤72 天还躲着，墨会派人把你抓去后屋，静修赶路都躲不开。'
          : '提示：硬拖过死线必死。集中精力求药前把修为抬到四层，留意后屋门前的摊牌时机。',
        warn: '虫丸死线剩余 ' + left + ' 天' + (left <= 30 ? '（已极度危急！）' : ''),
        buttons: [
          { label: '回药庐炼丹/冲四层', act: 'open_cultivate', primary: true },
          { label: p.location === 'shenshou' ? '去后屋门前看摊牌' : '去舆图回神手谷', act: p.location === 'shenshou' ? 'open_mo_door' : 'go_shenshou' }
        ]
      };
    }

    // 第 3 卷：已服解药，等夺舍夜（且墨未死）
    if (stage === 'antidote_taken' && !moDead) {
      const duoLeft = S.world.playerDuoDay ? Math.max(0, Math.round(S.world.playerDuoDay - S.day)) : null;
      const steps = [
        { text: '备足魂战丹药：包里至少 2 粒养精丹/金髓丸（现有 ' + yangPills + ' 粒）——魂战里能直接回魂力', done: yangPills >= 2 },
        { text: '保持灵台清明：神清值回到 80 以上（当前 ' + Math.round(p.shenClarity || 0) + '，静修/睡觉可恢复）', done: (p.shenClarity || 0) >= 80 },
        { text: '做好心理准备，迎接墨居仁的元神夺舍之战（预计数日内动手）', done: false }
      ];
      return {
        key: 'duoshe', volLabel: '第三卷', title: '山雨欲来 · 识海夺舍劫',
        lore: '解药解了虫丸，却把你彻底推到了案板上。墨居仁看你肉身的眼神越来越烫——他要动手夺舍了。而且他体内还藏着另一个人的残魂，到时候想坐收渔利。',
        steps,
        tip: spoiler
          ? '魂战必胜口诀：平时狂点「凝识为剑」打墨主元神；隔几回合点一次「示弱诱敌」再接连猛攻（下一轮伤害约翻倍）；余子童残魂冒出来后多点「挑拨墨居仁与余子童互咬」；你的魂力低于三成立刻点「以念力引动体内丹药」吃养精丹（+13 魂力）！别全程死守，越守越被动。'
          : '提示：夺舍是神魂之战。包里有回气血丹药，战时优先保持自身魂力在三成以上，并学会用“挑拨”化解暗处第二道威胁。',
        warn: duoLeft != null ? '距墨动手约 ' + duoLeft + ' 天' : '夺舍已近',
        buttons: [
          { label: '开炉炼养精丹/买药', act: 'open_cultivate', primary: true },
          { label: '打开行藏看丹药', act: 'open_bag' }
        ]
      };
    }

    // 第 4 卷：墨已死且体内还有未清除的阴毒（无论拆没拆信都进此卷，引导拆信！）
    if (moDead && p.yindu) {
      const revealed = !!p.yindu.revealed;
      const left = Math.max(0, Math.round(p.yindu.deadlineDay - S.day));
      const hasLetter = cnt(p, 'token_mo_letter') > 0;
      const y = S.world.yan || {};
      const inJY = p.location === 'jiayuan';
      const steps = [
        { text: '搜检墨居仁后屋遗物，拿到他的随身私印与绝笔家书', done: hasLetter || revealed },
        { text: '拆开那封家书细读，确认解药里暗藏的玄机' + (revealed && left > 0 ? '（阴毒剩余 ' + left + ' 天发作）' : ''), done: revealed },
        { text: '启程南下抵达嘉元城（打开「山河舆图」选嘉元城）', done: inJY },
        { text: '求见墨府严氏借「暖阳宝玉」温养三日拔除阴毒', done: !p.yindu }
      ];
      const btns = [];
      if (hasLetter && !revealed) btns.push({ label: '立刻拆开墨的家书', act: 'read_letter', primary: true });
      if (!hasLetter && !revealed) btns.push({ label: p.location === 'shenshou' ? '去翻检后屋遗物' : '去舆图回神手谷翻遗物', act: p.location === 'shenshou' ? 'open_mo_after' : 'go_shenshou', primary: true });
      btns.push({ label: inJY ? '去墨府正厅求见严氏' : '在舆图上南下嘉元城', act: inJY ? 'yan_hall' : 'go_jiayuan', primary: !btns.some(b => b.primary) });
      if (p.silver < 150 && !y.ouyangDead) btns.push({ label: '差事榜凑押金盘缠（银 ' + p.silver.toFixed(0) + '/150两）', act: 'open_jobs' });
      else btns.push({ label: '回后屋/青牛镇补充盘缠丹药', act: p.silver >= 150 ? 'go_qingniu' : 'open_mo_after' });
      return {
        key: 'yin', volLabel: '第四卷', title: revealed ? '阴毒暗伏 · 南下借玉' : '劫后余疑 · 拆开那封信',
        lore: revealed
          ? '墨居仁这老狐狸临死还在解药里藏了后手：阴寒慢毒发作之日便是死期。如今唯一能救你的是远在嘉元城墨府严氏手中的嫁妆——暖阳宝玉。'
          : '反杀墨居仁只是第一关！这老狐狸一辈子用毒算计人，他最后递给你的那颗解药真有那么干净？原著里的韩立，是在拆开他留下的绝笔家书后才发现真相的……',
        steps,
        tip: '见到严氏后两条稳路任选：① 最省心不赌命——付 150 两押金立借据用玉（三日温养后还玉退你 100 两，实际只花 50 两）。搜墨居仁后屋遗物可拿他约 380 两私房银，若还没拿就回神手谷后屋翻检床底暗格，或接差事凑钱；② 快意原著路——替她除掉独霸山庄的怒狮欧阳飞天换免费借玉。他是横练霸王甲的凡人武道宗师（240 血），若有剑符可在严氏面板用「剑符暗袭」直接暗袭，否则请备足符箓、善用曲魂助战或先提修为。',
        warn: revealed ? '阴毒发作倒计时：' + left + ' 天' : '信件与阴毒未明（越早查明白越安全）',
        buttons: btns.slice(0, 3)
      };
    }

    // 第 5 卷：墨已死、无未解阴毒（拔毒完成 或 提前杀墨从未中阴毒）
    if (moDead) {
      const ww = S.world.wolfWar || { state: 'unstarted' };
      const toWar = Math.max(0, 2900 - S.day);
      const hasLing = S.world.shenxianLing.ownerId === p.uid;
      const steps = [
        { text: '修为再上一层楼：长春功炼气五层以上（当前 ' + p.layer + ' 层）', done: p.layer >= 5 },
        { text: '关注彩霞山大战：野狼帮进攻七玄门（' + (ww.state === 'erupted' ? '正在激战！' : ww.state === 'resolved' ? '大战已落幕' : '约 ' + Math.round(toWar) + ' 天后起战') + '）', done: ww.state === 'resolved' || (ww.state === 'erupted' && p.location === 'caimen') },
        { text: '取得古令「升仙令」（大战乱局中关联金光上人）', done: hasLing },
        { text: '持升仙令赴七玄门议事正殿请马副门主通传仙门（达成「仙缘初叩」）', done: !!S.flags.shenxianOffered }
      ];
      const btns = [
        { label: '去彩霞山看局势', act: 'go_caimen', primary: true },
        { label: '回正殿献升仙令', act: 'open_hall' }
      ];
      return {
        key: 'free', volLabel: '第五卷', title: '天高任鸟 · 野狼帮与升仙令',
        lore: '最凶险的三道鬼门关你已经迈过去了！往后原著韩立将第一次真正走进仙门视野——契机就在彩霞山那场大战，与那块能让越国七大仙门为你破例引荐的古木升仙令。',
        steps,
        tip: spoiler
          ? '升仙令在散修金光上人（炼气三层，揣着一张能化作灰芒飞剑的「剑符」符宝）手里。别轻视那张灰色小剑符箓（剑符远比凡铁凌厉），留意世界时钟推进到越历 68 年前后的野狼帮大战，在大混战里寻机或战后捡漏。拿到令后去彩霞山「议事正殿」献给马副门主即可请仙使验令，也可以留在人间继续种田闯江湖！'
          : '提示：时代事件按自己的日历到来。想搏仙缘就留意彩霞山的风云与古令归属；想自由种田也无人强迫你。',
        warn: ww.state === 'erupted' ? '彩霞山大战正在进行！' : null,
        buttons: btns
      };
    }

    // 第 1 卷（默认）：墨活着、无虫丸、未服解药 —— 种田炼丹冲四层
    const hasCrop = S.plots.some(pl => pl.herbId && pl.where === 'shenshou');
    const bMastered = !!(FRX.Engine.Laws && FRX.Engine.Laws.isBottleMastered && FRX.Engine.Laws.isBottleMastered(S));
    const steps = [
      { text: '在百草园药畦下种（三乌草或黄龙草）', done: hasCrop || (f.harvests || 0) > 0 },
      bMastered
        ? { text: '用小绿瓶凝出的绿液「纯滴」催熟灵药', done: (f.pureDrops || 0) > 0 }
        : { text: '细究小绿瓶的奥秘，亲手试出瓶中绿水有何用处（点顶栏小绿瓶印记）', done: bMastered },
      { text: '收获催熟后的高药龄药材（收过 ' + (f.harvests || 0) + ' 次）', done: (f.harvests || 0) > 0 },
      { text: '回药庐开炉炼一炉丹药（黄龙丹/金髓丸/养精丹）', done: (f.refines || 0) > 0 || cnt(p, 'pill_huanglong') > 0 },
      { text: '服下丹药静修并冲关，达到炼气四层（当前 ' + p.layer + ' 层）', done: p.layer >= 4 }
    ];
    const age = S.day / 365 + 10;
    const btns = [
      { label: bMastered ? '去百草园种药催熟' : '去百草园种药照看', act: 'open_farm', primary: true },
      { label: '回药庐炼丹修炼', act: 'open_cultivate' }
    ];
    if (p.layer >= 4 && age >= 14.3) {
      btns.push({ label: '去后屋试探墨（茶局）', act: 'open_mo_door' });
    } else {
      btns.push({ label: '打开差事榜挣盘缠', act: 'open_jobs' });
    }
    return {
      key: 'till', volLabel: '第一卷', title: bMastered ? '潜龙在田 · 催药炼丹冲四层' : '潜龙在田 · 稳田探瓶蓄根基',
      lore: bMastered ? '师父最近总给你送丹药、问你修为，眼神却冷得吓人。你练这《长春功》四五年才摸到三层门槛，越往后进境越慢，若只靠苦熬，很难在师父动手前再冲上第四层——幸好你袖中暗袋里那只小绿瓶已经摸出催药之能，是你暗中积攒灵药的底牌。' : '师父最近总给你送丹药、问你修为，眼神却冷得吓人。你练这《长春功》四五年才摸到三层门槛，越往后进境越慢——袖中暗袋里四年前捡到的那只小绿瓶总有些说不出的古怪，或许该抽时间拿出来亲手试一试它的门道。',
      steps,
      tip: !bMastered
        ? (spoiler ? '手把手先稳根基、再探瓶秘：① 点右下「去百草园种药照看」→ 空畦点「下种」种三乌草/黄龙草，把种田交差稳住；② 点顶栏小绿瓶印记，在晴夜把小瓶摆到屋外空地观察吸光异象，再亲手试验瓶里出现的东西对草木有何作用（没摸清前切勿往嘴里送）；③ 待亲手探明小绿瓶用途后，这里才会给出绿液催药与炼丹冲四层的具体配比指引。注意控制师父起疑度，别在攒够实力前掀桌。 【玩家注·非角色认知】原著韩立此时其实是四灵根（伪灵根），吸灵慢是天生资质所致；小绿瓶的妙处须由你亲手试验得出。' : '提示：种田炼丹是把修为扎实往上推的基本功；那只四年没打开的小绿瓶到底有什么用，点顶栏小绿瓶印记亲手做几个试验便见分晓。目标：摸清小绿瓶，稳步提升修为。')
        : (spoiler
          ? '手把手教你开局第一步：① 点右下「去百草园种药催熟」→ 空畦点「下种」种三乌草/黄龙草；② 小绿瓶绿液约 7 天一滴，瓶里有绿液时点「纯滴绿液(+100年)」，药材药龄立刻暴涨一百年！③ 点「收获药材」拿到百年老药；④ 点「回药庐炼丹修炼」→「开炉炼一炉」黄龙丹/金髓丸；⑤ 在下方点「服一粒」吃下丹药，再点「静修一月」或「冲击下一层」突破。到四层后，15 岁茶局或主动进后屋都会触发虫丸摊牌。 【玩家注·非角色认知】原著韩立此时其实是四灵根（伪灵根），吸灵慢是天生资质所致，不是你操作错了；灵根具体名目要等日后入仙门测灵时才会揭晓。'
          : '提示：小绿瓶凝出的绿液能加快草木生长，用它催出的药材炼丹是冲关的关键。目标：在墨出手前冲上第四层。'),
      warn: bMastered && (f.pureDrops || 0) === 0 ? '小绿瓶当前存液 ' + (S.world.bottle ? S.world.bottle.drops : 0) + '/3 滴（每 7 天凝 1 滴）' : (!bMastered ? '小绿瓶用途尚未亲手探明（切勿把不明绿液随意入口）' : null),
      buttons: btns
    };
  }

  // ==================== 自创角色 / 投胎新角色 凡人起步指引 ====================
  function customGuide(S) {
    const p = me(S), spoiler = spoilerOn(S);
    // S1 太南小会 / 黄枫谷专属右栏指引卡
    if (p.sectId === 'huangfeng') {
      return {
        key: 's1_sect', volLabel: '仙门岁月', title: '黄枫谷立足 · 丹药、灵田与名分',
        lore: '越国七派之一黄枫谷已收下你的名籍。仙门不比江湖省心：内门外门按灵根排资论辈，月例虽薄却能让你不用再为一粒丹药在江湖上拼命。百药园的灵田与岳麓殿的地肺之火就是你安身立命的本钱。',
        steps: [
          { text: '去执事殿领月例、认下差事，把宗门贡献与告示栏看熟（贡献满 10 可折灵石）', done: (p.sectMerit || 0) >= 10 },
          { text: '在百药园照管两垄灵田种灵草，向马园主交公药攒好感换灵籽', done: p.sectDuty === 'baiyao' && (p.inv || []).some(x => String(x.id).indexOf('herb_') === 0) },
          { text: '修为与灵药有余裕时，去岳麓殿租地肺之火炼黄龙丹/金髓丸助冲关（当前 ' + (p.realm || '炼气') + ' ' + p.layer + ' 层）', done: p.layer >= 6 || (p._difuFireCharges || 0) > 0 }
        ],
        tip: '坊市万宝楼还有一块镇楼金光砖符宝只换两株千年灵药；谷外归途山林的风云要到特定时日才会涌起，平时扎实提升修为才是正道。',
        buttons: [
          { label: '打开执事殿差事', act: 'open_sect_life', primary: true },
          { label: '去百药园种田', act: 'open_baiyao' },
          { label: '去岳麓殿租地火', act: 'open_yuelu' }
        ]
      };
    }
    if (p.location === 'taiNan') {
      const ms1t = FRX.Engine.CanonTrack.S1.ensureS1(S);
      const hasLingT = S.world.shenxianLing && S.world.shenxianLing.ownerId === p.uid;
      return {
        key: 's1_tainan', volLabel: '太南小会', title: '岚州散修盛会 · 灵石、耳目与仙门门路',
        lore: '太南小会是越国五年一届的散修大集，谷内镇场前辈严禁私斗，茶肆里却能听到外面听不见的仙门门道。想入七派，要么握有升仙令走引荐，要么修为够硬去挤外围擂台名额。',
        steps: [
          { text: '去茶肆听万小山讲灵根之说，或寻苦桑大师学点制符门道（小会买符更便宜）', done: ms1t.rootLoreLearned || ms1t.kusangLearned },
          { text: '在坊市把白银换成灵石置办符箓飞剑（杂物摊那块不起眼的旧灰布，不妨多留意两眼）', done: (p.spiritStone || 0) >= 3 },
          { text: '探明升仙门路：' + (hasLingT ? '你手握升仙令，可直接走引荐测灵入派！' : '无令散修需炼气三层以上去试外围资格擂台，或另寻引荐机缘'), done: !!S.flags.shenxianClearedForAscend || ms1t.fairQualified }
        ],
        tip: '青纹拉人合伙去邻山「看便宜货」给的小甜头虽香，但小会外头没有镇场规矩护着你——兜里若揣着值钱的灵物，警惕那些过分热情的笑脸。',
        buttons: [
          { label: '去溪畔茶肆交游', act: 'open_taiNan_tea', primary: true },
          { label: '逛灵石坊市', act: 'open_taiNan' },
          { label: '看升仙门路榜文', act: 'open_taiNan_fair' }
        ]
      };
    }

    const Laws = FRX.Engine.Laws;
    const rkNow = Laws ? Laws.rootKnowledgeOf(p) : 'untested';
    const isRootless = rkNow === 'rootless'; // 铁律：只看角色是否亲自实证过，绝不偷看底层 rootKey 剧透
    if (p.layer < 1) {
      if (!isRootless) {
        const hasTried = (p.senseQiTries || 0) > 0 || rkNow === 'sensed';
        const steps = [
          { text: '先攒下第一笔试药盘缠：手头有 32 两以上白银（当前 ' + p.silver.toFixed(1) + ' 两）', done: p.silver >= 32 },
          { text: '求证自己有无仙缘：去青牛镇买「引气散」服下试灵（一服立知成败）', done: p.layer >= 1 },
          { text: hasTried ? '你已隐约摸到一丝气机——继续感气或服丹引气入体' : '若囊中羞涩：打开修炼页点「吐纳感气」零成本自证气机（慢，需耐心）', done: rkNow === 'aptitude' || rkNow === 'sensed' || p.layer >= 1 }
        ];
        return {
          key: 'custom_mortal', volLabel: '求证仙缘', title: '根骨未验 · 仙缘是真是假？',
          lore: '江湖七玄门这类门派只测筋骨不测灵根，凡人想知道自己是几灵根，非入仙门测灵不可。但在那之前，你至少可以先弄清一件事：自己到底能不能引气修仙？' + (p.rootRumor ? '乡野传闻：' + p.rootRumor : ''),
          steps,
          tip: spoiler
            ? '实操路线（试药自验）：青牛镇回春堂「引气散」约 32 两，买后服下——有灵根者当场引气入体成炼气一层（面板显示「已证仙缘·灵根未辨」）；无灵根者药力留不住，当场确认凡胎之身（不会盲目白花钱后还糊涂）。钱不够可去彩霞山正殿干杂役（3 天 12 两）、开差事榜接委托，或在修炼抽屉免费「吐纳感气」（无灵根连试 3 次也会死心确认）。'
            : '提示：不必开局就认命。先挣 32 两去药铺买引气散试灵，或在修炼页不花钱试「吐纳感气」；等你确知有仙缘或确知是凡胎后，路才会真正清晰。',
          buttons: [
            { label: p.location === 'qingniu' ? '打开回春堂药铺' : '去舆图往青牛镇', act: p.location === 'qingniu' ? 'shop_pharmacy' : 'go_qingniu', primary: true },
            { label: '打开修炼试「吐纳感气」', act: 'open_cultivate' }
          ]
        };
      }
      const steps = [
        { text: '仙缘求证已毕：试灵确认灵气过脉不留，是凡胎之身', done: true },
        { text: '走凡人活路：习武强身、药田经营、跑商置产或结善缘（活着就有翻盘点）', done: p.silver >= 60 || p.hasInnerForce },
        { text: '留意世间仙缘流转（你不修仙，不代表你不能参与这盘棋）', done: S.playerRumors.length >= 3 || S.flags.gotAnyLing }
      ];
      return {
        key: 'custom_rootless', volLabel: '凡胎入世', title: '无灵根凡胎 · 人间立命',
        lore: '你亲自试过引气，药性过脉而不留——这一世你的根骨里确实没有仙缘，天道仙门对你关上了门。但人界不只有修仙一条路：药田、买卖、武学、家族与江湖秘辛，都能让你活得有分量（若日后遇上仙门测灵法器，仍有一次复核执念的机会）。',
        steps,
        tip: spoiler
          ? '无灵根也能活得精彩：① 用医术/药理或差事榜在七玄门和青牛镇攒地位银钱；② 留意升仙令与仙门人物的动向，用凡人的情报与布局换庇护；③ 若最终寿终或身死，世界时钟不回滚，下一世随机投胎还有机会换个灵根重开仙缘。'
          : '提示：凡人的路在经营、医术、武学与人心。先把手里的本钱滚大，或结交有本事的人，留待来世再战仙缘。',
        buttons: [
          { label: '看差事榜挣盘缠', act: 'open_jobs', primary: true },
          { label: '去舆图看天下大势', act: 'open_map' }
        ]
      };
    }
    // 已是炼气修士
    const hasLing = S.world.shenxianLing.ownerId === p.uid;
    const steps = [
      { text: '稳步提升炼气修为（当前炼气 ' + p.layer + ' 层，冲击下一层）', done: p.layer >= 3 },
      { text: '在茶棚或正殿听过仙门与升仙令风声', done: !!p.knowsXianxia || S.playerRumors.length >= 2 },
      { text: '寻找仙缘凭证：升仙令引荐或自行闯荡越国七派', done: hasLing || !!S.flags.shenxianOffered }
    ];
    return {
      key: 'custom_qi', volLabel: '炼气初行', title: '踏上仙途 · 仙缘何在',
      lore: '你已引气入体，但在这个人吃人的世界里，没有师门背景的炼气低层散修比凡人更像蝼蚁。功法、丹药、灵石、消息，一样都不能少。' + (rkNow !== 'measured' ? '（注：你虽知自己能修仙，但灵根具体属几等仍未明，拜入仙门测灵后才会正式揭晓。）' : ''),
      steps,
      tip: spoiler
        ? '越国修仙由七大仙门把持（掩月宗、黄枫谷、灵兽山、清虚门、化刀坞、天阙堡、巨剑门）。想正大光明进门，最快的捷径是「升仙令」——约越历 68 年前后彩霞山野狼帮大战前后会浮出水面，或者从其他修士手中流转。持有升仙令去彩霞山议事正殿找马副门主即可引荐。'
        : '提示：多去听茶棚风声，留意“升仙令”与仙门引荐传闻；丹药与符箓远比莽撞斗法值钱。',
      buttons: [
        { label: '回静室修炼炼丹', act: 'open_cultivate', primary: true },
        { label: '看差事榜/寻仙缘', act: 'open_jobs' }
      ]
    };
  }

  // 已过期委托惰性清理（不改变历史账本）
  function pruneExpiredJobs(S) {
    const g = ensure(S);
    Object.keys(g.activeJobs).forEach(cid => {
      if (S.day > g.activeJobs[cid].dueDay) delete g.activeJobs[cid];
    });
  }

  // 韩立入黄枫谷后的仙门阶段总指引：与细步流同一数据源，按真实进度推进且已完成步锁存不倒退
  function buildHanSectBundle(S, prep) {
    const p = me(S);
    const CT = FRX.Engine.CanonTrack || {};
    const s1 = CT.S1 && CT.S1.ensureS1 ? CT.S1.ensureS1(S) : {};
    const s2 = CT.S2 && CT.S2.ensureS2 ? CT.S2.ensureS2(S) : {};
    const s3 = CT.S3 && CT.S3.ensure ? CT.S3.ensure(S) : {};
    const s4 = CT.S4 && CT.S4.ensure ? CT.S4.ensure(S) : {};
    const S2C = CT.S2 || {}, S4C = CT.S4 || {};
    const tBloodOpen = S2C.T_BLOOD_OPEN || 4005;
    const tBloodClose = S2C.T_BLOOD_CLOSE || (tBloodOpen + 1800);
    const tE035 = S4C.T_E035 || Math.round(19 * 365);
    const tE036 = S4C.T_E036 || (tE035 + 45 * 365);
    const tE037 = S4C.T_E037 || (tE036 + 60 * 365);
    const info = (CT.S3 && CT.S3.caveInfo) ? CT.S3.caveInfo(S) : {};
    const Z = FRX.Engine.State;
    const cntI = (id) => (Z && Z.countItem ? Z.countItem(p, id) : cnt(p, id));
    const lawE = FRX.Engine.Laws;
    const probTxt = (n) => (lawE && lawE.zhujiChanceEstimate ? Math.round(lawE.zhujiChanceEstimate(p, n) * 100) : 0) + '%';
    const daysToBlood = Math.max(0, Math.round(tBloodOpen - S.day));
    const daysToBloodTxt = daysToBlood > 45 ? ('距本届开禁还有约 ' + Math.round(daysToBlood / 30) + ' 个月') : (daysToBlood > 0 ? ('距本届开禁只剩约 ' + daysToBlood + ' 天') : '本届开禁窗口已到');

    const latch = S.flags.hanSectStepsDone || (S.flags.hanSectStepsDone = {});
    const stipendFresh = s1.lastStipendDay != null && s1.lastStipendDay > -99 && (S.day - s1.lastStipendDay < 25);
    const caveDone = !!(info.opened && info.isMine);
    const arrayDone = !!(info.arrayPlaced || s3.arrayReturned || cntI('array_wuxing_v2') > 0);
    const dayanDone = !!(p.dayanJue && p.dayanJue.intro);
    const zhujiN = cntI('pill_zhuji');

    const steps = [
      mkStep({
        id: 'hf1', title: '执事殿认门：领一次本月月例，摸清贡献规矩',
        where: '仙门生涯 · 执事殿差事与告示 → 领月例 / 宗门轮值',
        desc: '领本月月例得灵石与贡献，或做一旬轮值差事攒贡献。贡献能折兑灵石、租用岳麓殿地火，关键时候还是血色禁地替补报名的硬通货。仙门第一课先把安身钱粮认下来。',
        cost: '领月例耗 1 日（30 天一回）；轮值差事耗 3 日得贡献',
        safeCanon: '原著韩立初入黄枫谷也是被低微月例和杂务拴住手脚，在规矩缝里给自己抠修行资源。',
        done: stipendFresh || (p.sectMerit || 0) >= 10, act: 'open_sect_life', btn: '打开执事殿领月例'
      }),
      mkStep({
        id: 'hf2', title: '安顿一门修仙生计：灵田、炼丹或宗门差事任选一路',
        where: '百药园灵田 / 岳麓殿地火 / 执事殿贡献折兑',
        desc: '不必死磕一条路：领百药园药徒差事照看灵田换灵草与贡献，或用贡献折灵石买灵草去岳麓殿炼丹。把手里的灵石、贡献转成丹药与真元，为冲层攒本钱。',
        cost: '种田与炼丹按各自面板计时；灵石不够先做宗门轮值', safeCanon: '仙门弟子的资源从来不是白给的，每一分月例与贡献都要算计着花。',
        done: p.sectDuty === 'baiyao' || p.layer >= 8 || p.realm === '筑基', act: 'open_baiyao', btn: '去百药园看灵田'
      }),
      mkStep({
        id: 'hf3', title: '炼丹冲层与备符：吃透丹力失效线，赶在十层前把丹用足',
        where: '岳麓殿租地火炼丹 / 于坤指点画符 / 修炼服丹面板',
        desc: '两条省钱铁律：① 岳麓殿地肺之火成丹率更高；② 黄龙丹、金髓丸连服有耐受递减，炼气第 9 层起药力降到约三成半，第 11 层起彻底失效只留丹渣——所以冲层丹药要用在前 10 层！丹毒超 60 只是药效略打折扣、冲关略降，并不伤经脉。抽空到执事殿于坤处备一批火弹符防身。',
        cost: '炼丹一炉耗 2 日；于坤指点制符耗 3 灵石、1 日',
        safeCanon: '韩立四灵根资质平庸，靠的就是把有限丹力精准砸在有效的层数里，绝不盲目蛮干。',
        done: p.layer >= 10 || p.realm === '筑基', act: 'open_yuelu', btn: '去岳麓殿炼丹'
      }),
      mkStep({
        id: 'hf4', title: '谷外机缘与万宝楼底牌：量力而行，不恋险地',
        where: '黄枫谷周边归途山林（量力而行）/ 万宝楼易宝',
        desc: '筑基前在山泽间闯荡容易撞见惹不起的存在：见好就收，摸不透的山林少钻；不如在万宝楼淘一两件关键底牌（天雷子、铁精、保命符箓），把主力时间留给冲炼气十层。',
        cost: '山路往返与淘宝有真实时日开销；遇强敌宁走勿恋战',
        safeCanon: '原著里韩立能在历次险局活下来，靠的从来不只是能打，而是懂得什么时候转身就走。',
        done: !!(s1.e025WatchDone || s1.luKillerUid) || p.layer >= 10 || p.realm === '筑基' || S.day >= tBloodOpen,
        act: 'open_wanbao', btn: '去万宝楼淘底牌'
      }),
      mkStep({
        id: 'hf5', title: '血色禁地试炼与主药筹划（封门前最后一届 · 只准炼气入）',
        where: '仙门生涯 →「血色禁地」页签（报名、规则、入禁与清点）',
        desc: daysToBloodTxt + '。古禁虽五年衰弱五日，但本届五日期满闭禁后，七派将封门恢复灵气六十年——错过本届便一生无缘！门内正额须炼气十层（低于十层可花贡献争替补，但有被人顶替风险）；筑基后永不可入。禁地内采筑基主药，出禁可交差领大功换赐丹，或冒险裹藏私留自炼。' + (zhujiN > 0 ? ('你背包已有筑基丹 ' + zhujiN + ' 粒，可权衡直接冲关还是再囤主药。') : ''),
        cost: '入禁为五天生死战；服丹冲筑基须看清综合成算',
        safeCanon: '原著里韩立正是炼气期闯血色禁地九死一生换来主药，才攒下冲击筑基的底气。',
        canon: '原著考据（约第 167～172 章）：血色禁地古禁往常五年一衰开启五日，本届闭禁后七派封门恢复灵气六十年——对炼气期寿元与境界窗口而言错过本届便等于一生无缘，故必须盯紧本届窗口。',
        done: !!s2.exited || p.realm === '筑基' || !!s2.meritPillRedeemed || S.day >= tBloodClose,
        act: 's2_blood_open', btn: '打开血色禁地卷宗'
      }),
      mkStep({
        id: 'hf5b', title: '备足筑基丹闭死关：看准成算再服丹冲筑基',
        where: '岳麓殿自炼筑基丹 / 师门大功兑赐丹 → 修炼面板服丹确认',
        desc: '四灵根资质若不借筑基丹硬冲，成算极低；按你当前状态服 1 粒筑基丹预估成算约 ' + probTxt(1) + '，连服 3 粒约 ' + probTxt(3) + '，炼气圆满（13 层）攒足 8 粒连服可达约 ' + probTxt(8) + '。正式服丹确认页会亮出你当次的实际综合成功率（含丹毒与体质修正），算清成算再闭死关。',
        cost: '筑基丹自炼须集齐三味主药；闭关冲境耗时与成算在确认页明牌',
        safeCanon: '原著韩立正是多次积攒筑基丹、连服冲关，才在四灵根劣势下硬闯过筑基门。',
        done: p.realm === '筑基', act: 'open_yuelu', btn: '去岳麓殿炼筑基丹'
      }),
      mkStep({
        id: 'hf6', title: '灵眼之泉洞府开辟与私田布阵（筑基根基）',
        where: '仙门生涯 · 灵眼之泉洞府 → 开辟洞府 / 布设大阵 / 开辟灵田',
        desc: '筑基后第一桩大事是置一处灵气充沛的落脚洞府：走师门孝敬路子领泉地帖，或自购泉眼。入洞府后打开「洞府大阵」布设护洞阵具——阵具收在背包里只是死物，人站在洞府地界点布阵才真正生效，护住你的私田与身家。',
        cost: '师门孝敬需合适药龄的灵草；自购泉地与阵具花灵石',
        safeCanon: '原著韩立筑基后正是靠灵眼洞府与颠倒五行阵护住灵田，才有了安稳催药修行的家底。',
        done: caveDone, act: 's3_cave_open', btn: '打开灵眼洞府'
      }),
      mkStep({
        id: 'hf7', title: '天星宗秘店残阵与齐云霄五年之约（颠倒五行阵）',
        where: '仙门生涯 →「天星宗与秘店」页签（秘店残阵 / 炼器长街）',
        desc: '游历天星宗地界时，秘店里有一套残缺的「颠倒五行阵」可求。若灵石不足，炼器师齐云霄与你有灵草之约——立下五年之约交足年份合用的灵草，托他出手改良补全阵法。换得的阵具记得带回灵眼洞府布设，光放背包不生效。',
        cost: '灵石或高年份灵草（若已掌握催药之法，可用足年灵草慢慢积攒）',
        safeCanon: '原著里韩立正是靠高年份灵草与炼器师齐云霄结缘，一步步把残缺阵法补齐改良。',
        done: arrayDone, act: 's3_tianxing_open', btn: '去天星宗探秘店'
      }),
      mkStep({
        id: 'hf7b', title: '千竹教傀儡局与《大衍决》：反杀后二十日内必搜暗袋',
        where: '天星宗 → 外街傀儡匠茶摊（千竹教风声 / 傀儡出战配置）',
        desc: '天星宗茶摊传出「传授傀儡秘法」的风声时，若应邀赴局：先在炼器长街备好「定神符」护住识海，交手选城外开阔处避开迷魂阵，控好出战傀儡数量。最要紧一条：若将设局者反杀，二十日内必须回天星宗搜其贴身玄铁暗袋取出《大衍决》玉简——拖过二十日玉简磨灭，永世再不可得！',
        cost: '定神符与傀儡出动灵石；反杀得手后 20 日为玉简硬死线',
        safeCanon: '原著里这场夺舍邪局反被韩立看破，他由此得的《大衍决》成了日后分神御傀的根基。',
        done: dayanDone, act: 's3_tianxing_open', btn: '去查千竹教傀儡风声'
      })
    ];
    if (S.day >= tE035 - 45 * 365 || p.location === 'yanling' || s4.bloodSacrifice || s4.playerBloodDone) {
      if (s4.bloodSacrifice) {
        steps.push(mkStep({
          id: 'hf8', title: '燕家血祭已起：突围保命第一，恩怨留待活着再算',
          where: '仙门生涯 →「燕家血祭与突围」页签（若在秘境按生死抉择脱身）',
          desc: '燕家倒戈与血祭已经爆发，此刻别贪恋坊市残局。按你所在位置尽快决断：已在秘境中的按正面对抗、智取或遁走抉择求生；尚在外围的速离是非之地。脱身之后留意灵矿方向的后续风云。',
          cost: '突围有气血与灵石损耗风险；保命优先于财货', safeCanon: '原著燕家血祭是韩立筑基初期最险的一劫之一，能全身而退便已胜过无数同道。',
          done: !!(s4.playerBloodDone || s4.playerEscapedBlood), act: 'open_sect_tab_s4war', btn: '打开血祭突围页'
        }));
      } else {
        steps.push(mkStep({
          id: 'hf8', title: '燕翎堡夺宝大会：赴会观礼、演武切磋与坊市淘宝',
          where: '仙门生涯 →「燕翎堡」页签 / 山河舆图前往燕翎堡',
          desc: '燕家堡夺宝大会临近，各派年轻修士齐聚。若动身赴会，可在演武坪量力切磋、在坊市淘换所需，同时多留个心眼——世家盛会人多眼杂，行事留三分底牌。',
          cost: '路途须花时日；演武切磋与购物量力而行', safeCanon: '修仙界的盛筵从来不只是喝酒看戏，台面下各怀心思。',
          done: p.location === 'yanling' || !!s4.duelDone || S.day >= tE036,
          act: 'open_sect_tab_yanling', btn: '打开燕翎堡页'
        }));
      }
    }
    if (s4.playerBloodDone && S.day < tE037 + 30) {
      steps.push(mkStep({
        id: 'hf9', title: '灵矿风波与古修士遗泽：灾后越国的暗流去处',
        where: '仙门生涯 →「燕家血祭与突围」页签 / 山河舆图',
        desc: '血祭脱身之后，越国各派势力重新洗牌。灵矿一线的争夺与矿底深处古修士洞府遗泽将随年月渐次展开，量力而行参与或旁观，保住修为稳步精进才是根本。',
        cost: '涉险夺宝量力而行，切勿在重伤未愈时硬闯', safeCanon: '韩立一路行来，懂得乱世里『不把所有筹码押进别人设的局』的道理。',
        done: S.day >= tE037 + 30, act: 'open_sect_tab_s4war', btn: '查看灵矿与战后动向'
      }));
    }

    steps.forEach(s => { if (s.done) latch[s.id] = true; s.done = !!latch[s.id]; });
    let curIdx = steps.findIndex(s => !s.done);
    const allDone = curIdx < 0;
    const doneCount = steps.filter(s => s.done).length;
    const cur = allDone
      ? { id: 'flow_wrapup', title: '仙门根基已立 · 洞府经营与行路自选', where: '灵眼洞府灵田 / 岳麓殿炼丹 / 天星宗坊市 / 山河舆图', desc: '当前仙门细步已逐一办妥。往后的路顺着你的道走：打理洞府私田炼丹、参研功法与《大衍决》、按年岁与正史风声择机远行。', cost: '修行时日自由分配', safeCanon: '仙道漫长，攒底牌、算清代价再落子，永远是立身之本。', done: false, act: 'open_sect_life', btn: '回执事殿看门中近况' }
      : steps[curIdx];

    // 全局紧急提示：玉简 20 日死线与血禁开禁窗口（任何界面右栏均可见）
    let warn = '', warnUrgent = false;
    if (s3.linKilled && s3.linDeathDay != null && !s3.dayanLost && cntI('book_dayan') === 0) {
      const lNpc = S.people && S.people.npc_lin_shaozhu;
      const onNpc = !!(lNpc && Z && Z.countItem && Z.countItem(lNpc, 'book_dayan') > 0);
      const onGrave = Array.isArray(S.graves) && S.graves.some(g => g && g.personUid === 'npc_lin_shaozhu' && (g.buriedItems || []).some(x => x && x.id === 'book_dayan'));
      const used = S.day - s3.linDeathDay;
      if ((onNpc || onGrave) && used <= 20) {
        const left20 = Math.max(0, 20 - used);
        warn = '紧急死线：《大衍决》玉简还留在林少主贴身玄铁暗袋里（仅剩约 ' + left20 + ' 日）！须在天星宗地界打开「天星宗与秘店」页签搜取暗袋，拖过二十日玉简将永久磨灭。';
        warnUrgent = true;
      }
    }
    if (!warn && !s2.exited && p.realm === '炼气' && daysToBlood <= 45 && S.day < tBloodClose) {
      warn = '血色禁地开禁在即（' + daysToBloodTxt + '）：炼气十层可保门内正额，贡献不足时报名须抢正额或提前备好贡献——本届闭禁后将封门六十年。';
    }

    const volLabel = p.realm === '筑基' ? '仙门深造 · 洞府与风云卷' : (s2.exited || S.day >= tBloodClose ? '筑基冲关 · 仙门中坚卷' : '仙门初修 · 黄枫谷卷');
    const title = p.realm === '筑基' ? '仙门道途 · 洞府、傀儡与越国风云' : '黄枫谷道途 · 从安身到筑基';
    const lore = p.realm === '筑基'
      ? '已筑基入仙门中坚之列：立足洞府灵田与护洞阵法攒家底，结交炼器与制符同道，同时留意各派风云——福缘与杀机往往同来。'
      : '入了仙门才知道规矩既护人也困人：月例微薄、灵草难求，四灵根想闯过筑基关，只能在丹力期限、符箓底牌与血色禁地门票之间步步精打细算。';
    const main = {
      key: 'sect_hf', volLabel, title, lore, warn, warnUrgent,
      tip: cur.cost ? ('眼下一步提醒：' + cur.cost) : '按部就班走稳每一步。',
      steps: steps.map(s => ({ text: s.title, done: s.done })),
      buttons: [
        { label: cur.btn || '按当前细步前往', act: cur.act || 'open_sect_life' },
        { label: '打开仙门初修六课', act: 'open_guide_course' }
      ]
    };
    const targetCard = cur.btn ? (cur.title + ' · ' + cur.btn) : cur.title;
    const flowData = {
      mode: prep ? 'prep' : 'canon', label: main.volLabel, subtitle: '黄枫谷仙门细步（已完成步永久打勾，不会倒退）',
      steps, curIdx, allDone, doneCount, totalCount: steps.length,
      deadlineNote: daysToBloodTxt + '；林少主暗袋玉简死线为反杀后二十日', curStep: cur, targetCard, targetNav: cur.btn || '前往处理',
      sideSteps: steps.filter(s => !s.done && s.id !== cur.id).slice(0, 2).map(s => ({ title: s.title, short: s.title.split('：')[0].slice(0, 10), sub: s.where || s.btn, act: s.act, btn: s.btn }))
    };
    return { main, flowData };
  }

  // 汇总当前模式的指引数据（供右栏卡片与抽屉共用）
  function computeGuide(S) {
    ensure(S);
    pruneExpiredJobs(S);
    const p = me(S);
    const isHan = !!(S.mode === 'hanli' && p.isHanLi && !p.dead);
    const mode = guideMode(S);
    let main, flowOverride = null;
    if (isHan && p.sectId === 'huangfeng') {
      const b = buildHanSectBundle(S, mode === 'prep');
      main = b.main;
      main.hanTier = moAwareness(S).tier;
      flowOverride = b.flowData;
    } else if (isHan && !p.sectId && p.location === 'taiNan' && !p.yindu && !(p.chongwan && S.world.moStage !== 'antidote_taken')) {
      // 韩立在太南小会期间尚未入谷：细步与右栏切到太南坊市、茶肆、献令分舵，不再退回彩霞山野狼帮
      main = customGuide(S);
      main.hanTier = moAwareness(S).tier;
      flowOverride = buildCustomFlow(S, main, mode === 'prep');
    } else if (isHan) {
      const tier = moAwareness(S).tier;
      if (mode === 'prep') {
        main = hanLiGuide(S); // 周全备战探索 = 先知视角（明牌剧透原著走向）
        main.hanTier = tier;
      } else {
        main = tier === 'awake' ? hanLiGuide(S) : hanLiDailyGuide(S);
        main.hanTier = tier;
      }
    } else {
      main = customGuide(S);
      main.hanTier = 'none';
    }
    main.isHanMode = isHan;
    main.timelineIndex = isHan ? currentTimelineIndex(S, p) : -1;
    const mustSteps = main.steps || [];
    main.doneCount = mustSteps.filter(s => s.done).length;
    main.totalCount = mustSteps.length;
    const bottleOk = !!(FRX.Engine.Laws && FRX.Engine.Laws.isBottleMastered(S));
    const forcePreview = !!(S.flags && S.flags.forceSpoilerPreview);
    main.timeline = (bottleOk || forcePreview) ? HANLI_TIMELINE : HANLI_TIMELINE.map((t, i) => {
      // 角色认知铁则：未亲手掌握小绿瓶前，年表第 2、3 条不提前点破「绿液/纯滴/百年药园」，只呈现角色已知往事
      if (i === 1) return { age: '10 岁 · 拾得小绿瓶', title: '皮袋底的旧物', canon: '十岁那年去寻张铁的路上，你踢开落叶捡到一只刻着叶纹的青色细颈小瓶。瓶盖砸不开，只在某夜见过星光往瓶身聚，后来忙于练功就把它塞在平安符皮袋里忘了四年。', why: '凡是不解的稀奇物件先收好了别声张——至于它到底有什么用处，留着以后慢慢琢磨。', scope: '开局已持有 · 用途尚待亲手探明' };
      if (i === 2) return Object.assign({}, t, { canon: '越历六十四年秋，韩立已炼气三层。墨居仁咳血渐重、眼神越来越不对劲。韩立一边继续种田除草伪装老实，一边种药炼丹攒家底、把长春功往炼气四层推。' });
      return t;
    });
    // canon 且未看破杀机时，角色视角主动保护后事剧透（玩家显式勾选强制预览除外）
    main.protectSpoiler = !!(isHan && mode === 'canon' && main.hanTier !== 'awake' && !(S.flags && S.flags.forceSpoilerPreview));
    main.spoilerOn = spoilerOn(S) && !main.protectSpoiler;
    main.activeJobCount = Object.keys(S.guideData.activeJobs).length;
    main.mode = mode;
    main.flowData = flowOverride || buildFlowData(S, main, mode === 'prep');
    main.featureState = featureState(S);
    return main;
  }

  // ==================== 双模式分步动作流（原著细步线 vs 周全备战探索） ====================
  function guideMode(S) { return (S.flags && S.flags.guideMode === 'prep') ? 'prep' : 'canon'; }
  function setGuideMode(S, m) {
    S.flags = S.flags || {};
    S.flags.guideMode = m === 'prep' ? 'prep' : 'canon';
    // 周全备战为「先知视角」：玩家主动选择开上帝视角时，直接掌握小绿瓶底细与用法，跳过摸索
    if (S.flags.guideMode === 'prep' && S.world && S.world.bottle && FRX.Engine.Laws.hasBottle(S, me(S)) && !FRX.Engine.Laws.isBottleMastered(S)) {
      FRX.Engine.Laws.masterBottleDirectly(S, me(S), '【周全备战·先知视角】你直接想起了小绿瓶底细与催药用法，开盖即用。');
    }
    return S.flags.guideMode;
  }

  function mkStep(o) {
    return Object.assign({ id: '', title: '', where: '', desc: '', cost: '', canon: '', safeCanon: '', done: false, act: '', btn: '前往', card: '', nav: '', isGate: false, prepOnly: false, prepNote: '', param: '' }, o);
  }

  function buildFlowData(S, main, prep) {
    if (!main.isHanMode) return buildCustomFlow(S, main, prep);
    const p = me(S), f = ensure(S).flags;
    const mode = prep ? 'prep' : 'canon';
    const k = main.key;
    const yang = cnt(p, 'pill_yangjing') + cnt(p, 'pill_jinsui');
    const huang = cnt(p, 'pill_huanglong');
    const talisman = cnt(p, 'talisman_huodan') + cnt(p, 'talisman_yufeng');
    const bMastered = !!(FRX.Engine.Laws && FRX.Engine.Laws.isBottleMastered && FRX.Engine.Laws.isBottleMastered(S));
    let steps = [], label = '', subtitle = '', deadlineNote = '';

    if (k === 'daily') {
      label = '第一卷 · 晨昏有度：先学会当一个神手谷弟子';
      deadlineNote = '不抢不赶的日子，也是学问：师父的参茶总有端出来的一天，在那之前先把药田、功法和手里的家底摸熟。';
      steps = [
        mkStep({
          id: 'd1', title: '去百草园认认四畦药苗，浇两瓢水做一遍田活',
          where: '神手谷场景 → 中栏主卡「打理百草园药畦」→ 百草园药田面板',
          desc: '一畦药苗下方有「浇水（水分+35）」按钮，先给水分低或看着干涸的那几畦浇两遍水。顺便看看四畦里种的是三乌草还是黄龙草、剩多少天成熟。',
          cost: '浇水不花一两银子，也不费时日；只有施肥才扣银钱（新手肥少施，肥料过浓会烧根黄叶！）',
          safeCanon: '原著韩立在神手谷的前几年，天天在百草园翻土浇水、伺候药草。墨居仁挑中他，最开始看的也是他老实本分、耐得住性子。',
          done: (f.waters || 0) >= 2 || (f.harvests || 0) >= 1,
          act: 'open_farm', btn: '去药田浇水看苗', card: 'farm', nav: ''
        }),
        mkStep({
          id: 'd2', title: '去药庐静室坐下来，认真打坐七日《长春功》',
          where: '神手谷场景 → 中栏主卡「闭关修炼与炼丹」→ 药庐修炼面板',
          desc: '在「吐纳闭关」的丹药下拉框先选「纯苦修（不自动服丹）」点一次「静修七日」看纯靠自身苦修涨多少真元；下次再切成「自动辅以黄龙丹」对比——你会亲身体会到原著里「丹药就是修仙者的命根子」是什么意思！',
          cost: '纯苦修耗时七日，涨的真元有限，胜在不花钱也不积丹毒；闭关时世界照样过七天。',
          safeCanon: '原著韩立的《长春功》就是在这间药庐里、伴着药香一天天坐出来的。他入门时身骨并不出众，进境慢，便比别人多坐一倍工夫。',
          done: (f.cultDays || 0) >= 7,
          act: 'open_cultivate', btn: '去药庐打坐修炼', card: 'cultivate', nav: ''
        }),
        mkStep(Object.assign({ id: 'd3', card: 'moHouse' }, (() => {
          const bagHerbs = p.inv.filter(it => it.id && it.id.indexOf('herb_') === 0).reduce((s, it) => s + (it.count || 1), 0);
          if (bagHerbs === 0) {
            return {
              title: '药篓还空着：先收 1 株药材，再去后屋交公账',
              where: '百草园药田 → 任意一畦点【收获】→ 底部「去后屋交公账 ›」接力条',
              desc: '交公账要随身带着药材。你的药篓现在还是空的（嫩苗也能交公账换赏钱！）：先点下方按钮去百草园，在种着草的畦上点【收获药材/收嫩苗交账】收 1 株，收好后底部会出现绿色接力按钮，点一下就带你去见师父。',
              cost: '收药浇水不费时日；真正交公账呈给师父才耗 1 日。空手去交只是白跑（现已改为不扣时日，但会白折返一趟）。',
              safeCanon: '原著韩立把神手谷的药草收成交给墨居仁，自己悄悄留一部分催熟的——师徒间「公账」与「私藏」的规矩从他此时就门儿清。',
              done: (f.deliveries || 0) >= 1,
              act: 'open_farm', btn: '先去药田收药 ›', card: 'farm', nav: ''
            };
          }
          return {
            title: `药篓里已有 ${bagHerbs} 株药材，去后屋给师父交公账请安`,
            where: '后屋戏台对话 → 选「把近日收好的药材挑出一株，呈给师父交百草园公账」',
            desc: '药材已在包里！现在去后屋找墨大夫，选第一项「交百草园公账」——你会得到约 6 两赏银、师父的放心（交公账小冷却后系统会自动挑年份低的一株交差）。',
            cost: '办成一次交公账耗 1 日；系统会自动替你挑年份最低的一株交差，百年好药留在包里。',
            safeCanon: '百草园是墨居仁的药园。原著里韩立每年把收成的药材交上去、把出挑的留下来自己琢磨，师徒之间这套规矩走得极熟。',
            done: (f.deliveries || 0) >= 1,
            act: 'talk_mo', btn: '去后屋请安交公账', card: 'moHouse', nav: ''
          };
        })())),
        mkStep({
          id: 'd4', title: '再请师父替你搭次脉，领一份师父的「口传心授」',
          where: '后屋戏台对话 → 选「恭请师父搭脉考校功课」',
          desc: '师徒情分不只靠种田。请墨大夫把脉，他会掰碎了给你讲行气口诀（每 12 日可领一次精进口诀，每隔 24 日还会赏你丹药或碎银零花）。试着留意他教你的好处和你功力进境时他的表情。',
          cost: '耗 1 日；12 日内重复请脉师父会让你回去先坐稳根基。',
          safeCanon: '原著墨居仁前期在韩立身上倾注了不少心血——传功、喂药、解答医理，表面上师徒情深，足叫人挑不出半分错处。',
          done: (S.flags.moLastTeachDay || 0) > 0,
          act: 'talk_mo', btn: '请师父把脉授功', card: 'moHouse', nav: ''
        }),
        mkStep(Object.assign({ id: 'd5', card: 'bottle' }, bottleDailyStepInfo(S, f))),
        mkStep({
          id: 'd6', title: bMastered ? '留好药开一炉丹，把真元冲上去叩一叩四层关口' : '留够 3 年以上的自种药材开一炉丹，把真元往四层推一推',
          where: bMastered ? '百草园催两株百年灵药 → 药庐「丹炉炼药」开炉 → 「丹药服用」服丹 → 上方冲四层' : '百草园种到药龄 ≥3 年收药 → 药庐「丹炉炼药」开炉 → 「丹药服用」服丹 → 上方冲四层',
          desc: bMastered ? '只交公账是给别人做事，把催熟的好药留给自己炼丹才是攒自己的本钱！凑齐配方所需的 2 株达标药草点「开炉炼一炉」（一炉 2 日，附送丹渣肥）。再到「丹药服用」服几粒炼好的丹药，等「冲击下一层」按钮亮起时，把《长春功》推上第四层。' : '只交公账是给别人做事，留够年份的药材给自己炼丹才是攒本钱！黄龙丹方只需三乌草、黄龙草各 2 株（≥3 年药龄），勤浇水在药田种上数月就能收够。开炉炼出黄龙丹后到「丹药服用」服丹，真元攒够时点「冲击下一层」。',
          cost: '开炉一炉耗 2 日；连服同种丹会有耐受递减，丹毒超 60 会让药效约减两成、冲关略降，但不会伤经脉；冲击四层有失败率，多备两粒丹药垫底更稳。',
          safeCanon: '原著韩立冲击炼气四层时，心里想的还只是这内功越练越神妙，浑不知这道门槛之外，师父已经给他备下了另一杯「热茶」。',
          canon: '原著铁律：炼气四层正是墨居仁夺舍所需的最低门槛。你冲上四层的那一刻，后屋茶局便在向你招手了。',
          done: p.layer >= 4,
          act: 'open_cultivate', btn: '去炼丹服丹冲四层', card: 'cultivate', nav: ''
        })
      ];
      steps.push(buildDailyNextStep(S, p, 'trust'));
    } else if (k === 'daily_doubt') {
      label = '暗流微澜 · 心里有了疙瘩，脸上还得笑着';
      deadlineNote = '疑心期最忌打草惊蛇：该尽的弟子礼数照常尽到，该查的事私下慢慢查。';
      steps = [
        mkStep({
          id: 'm1', title: '照常请安交账，不露异样地听听师父怎么问功',
          where: '后屋戏台 → 交公账药材 / 恭请师父搭脉（两项都能留意细节）',
          desc: '装作什么都不知，照常给师父交一株普通药材、请他替你把脉。交完看看师父是不是又顺口打听你的《长春功》进境，把脉时是不是比平日多看了你几眼。',
          cost: '请安一次耗 1 日；交公账有 3 日冷却。',
          safeCanon: '韩立心性里最要紧的一条便是「不动声色」：越是心里发毛，面上越老实恭敬，绝不给对手露出自己已察觉的破绽。',
          done: (f.deliveries || 0) >= 1,
          act: 'talk_mo', btn: '去后屋照常请安', card: 'moHouse', nav: ''
        }),
        mkStep({
          id: 'm2', title: '找药童阿桑塞糖问怪事，再去找厉飞雨听他酒后一句劝',
          where: '神手谷场景「左近人物 / 结识乡邻」→ 阿桑、厉飞雨登门对话',
          desc: '小孩没有心机，酒后的江湖人藏不住话。分别跟他们聊聊家常，或用选项里的「塞糖问怪事」，听听旁人眼里的墨神医是个什么模样。阿桑跟着你认的字多了，或许也会把他平日不敢大声说的话写在纸里给你看（教字隔 20 日一回，慢慢教就是）。厉飞雨在彩门外门——门内那场风波就在这段日子前后，若赶上他有难处，肯搭把手就是过命的交情，别等日子翻篇了再后悔。',
          cost: '每次登门叙话耗 1 日。',
          safeCanon: '厉飞雨是韩立在七玄门里除师父外最亲近的朋友。许多连韩立自己都不曾往深处想的事，往往是旁观者一句话点醒的。',
          done: !!(S.flags.clueSang && S.flags.clueLifei),
          act: 'nearby_people', btn: '去登门找人聊聊', card: 'nearbyPeople', nav: ''
        }),
        mkStep({
          id: 'm3', title: '下山一趟去回春堂，找孙药师请教辨药与炼药',
          where: '神手谷中栏/舆图 → 青牛镇回春堂药铺 → 拜访孙药师（或人生地不熟先去「药庐」）',
          desc: '除了后屋那几间屋子，你也该多走出去看看外头的天地。去孙药师那请教养药辨药性——选「请教栽种习性」既长农事也长药理（前两次每回药理 +3），识药药理高了，日后炼丹成丹率和用药底气都跟着涨，学看人药症也少不了它。药篓里若有多余的三乌草或黄龙草，也可折价卖给回春堂攒实售资历（满 5 株），往后他才肯让你试炮炙的手艺。',
          cost: '往返青牛镇要耗几日路费与脚程（带足碎银，买点种子药引不空手）。',
          safeCanon: '原著韩立能从墨居仁手心里挣出一线生机，靠的从来不是运气，而是早早磨出来的医理药理与谨慎。',
          done: !!S.flags.askedSunTaught,
          act: 'go_pharmacy', btn: '去青牛镇药铺请教', card: 'shop', nav: ''
        }),
        mkStep({
          id: 'm4', title: '悄悄给自己攒四粒以上丹药（或备下暗器毒粉）',
          where: '药庐炼丹服用 → 丹药与物资留在自己行囊中',
          desc: '师父赏的丹药收好，' + (bMastered ? '小绿瓶催出的药也炼成丹收好。' : '田里种到年份的药材也炼成丹收好。') + '背包里养精丹、金髓丸、黄龙丹加起来满 4 粒（或铁莲子、乌头粉备足），心里有粮遇事不慌。',
          cost: '炼丹需药草原料（' + (bMastered ? '优先自催，' : '优先用自种足年药材，') + '不必全拿银钱去药铺买）；丹药别一次全吞——连服有耐受递减，丹毒超 60 只是药效打折不伤经脉，留意炼气 11 层后基础丹彻底失效。',
          safeCanon: '韩立一生都将「底牌藏在袖中」奉为金科玉律——没有人只靠别人心善就能在修仙路上活下来。',
          done: (cnt(p, 'pill_huanglong') + cnt(p, 'pill_jinsui') + cnt(p, 'pill_yangjing')) >= 4 || cnt(p, 'wpn_feizhen') >= 2 || cnt(p, 'poison_wutou') >= 1,
          act: 'open_cultivate', btn: '去炼药备防身家底', card: 'cultivate', nav: ''
        }),
        mkStep({
          id: 'm5', title: '把自身修为再往上推一推，冲击炼气四层',
          where: '药庐修炼面板 → 服丹后点「冲击下一层」',
          desc: '不管师父心里藏着什么，自己身上的功力是实打实的。真元攒够后把长春功推上四层，真有一日要正面应对什么局面，四层与三层的底气截然不同。',
          cost: '冲关有成败概率，若真元未满 85% 硬冲极易伤经脉；建议服丹补足再冲。',
          safeCanon: '四层是原著里一道无声的分水岭。你自己或许会察觉师父盼你上四层盼得有多急。',
          canon: '冲四层即触发后屋「请茶」条件（满 14.3 岁后且四层，或满 15 岁自动强召）。进茶局前务必先打开剧透或细步确认自己备好了！',
          done: p.layer >= 4,
          act: 'open_cultivate', btn: '去修炼冲击四层', card: 'cultivate', nav: ''
        })
      ];
      steps.push(buildDailyNextStep(S, p, 'doubt'));
    } else if (k === 'till') {
      label = bMastered ? '第一卷 · 识瓶催药，借丹冲四' : '第一卷 · 探瓶辨性，种田开炉攒底气';
      const daysTo15 = Math.max(0, Math.round((15 - (10 + S.day / 365)) * 365));
      deadlineNote = '墨的耐心倒计时：距满 15 岁茶局强召约剩 ' + daysTo15 + ' 天（你若在神手谷或彩霞山，满 15 岁他会派人来请茶）。';
      steps = [
        mkStep({
          id: 't1', title: '去百草园认一认你的四畦药田',
          where: '中栏行动卡「打理百草园药畦」→ 百草园药田面板',
          desc: '先下种几粒三乌草或黄龙草种子，浇一次水。种田是你在墨眼皮底下最好的伪装，也是炼丹药材的本钱。' + (prep ? '（进阶：看一眼各畦配肥习性，有把握少烧根、多出药性。）' : ''),
          cost: '种子可在回春堂买，或先用手头余种', canon: '原著韩立在神手谷就是靠老实种药取得墨居仁信任，暗中摸索小绿瓶的脾气。',
          done: S.day - ensure(S).startDay >= 1 || (f.harvests || 0) > 0 || (f.pureDrops || 0) > 0 || p.location !== 'shenshou',
          act: 'open_farm', btn: '打开百草园药田', card: 'farm', nav: ''
        })
      ];
      if (bMastered) {
        steps.push(
          mkStep({
            id: 't2', title: '用小绿瓶凝出的绿液「纯滴」一株药草',
            where: '百草园药田面板 → 有药草的田畦 → 「纯滴催熟」',
            desc: '选一瓶绿液浇在单株灵药上（只滴 1 滴起步）。一滴纯绿液约能凭空加上百年药龄，这是别人求都求不来的逆天造化。',
            cost: '绿液每 7 天凝 1 滴；纯滴 1 株耗时很短', canon: '小绿瓶七日一凝绿液，稀释浇草木效果温和，纯滴百年灵药效率极高；切记绿液对活人是剧毒，绝不能入口！',
            done: (f.pureDrops || 0) > 0 || p.layer >= 4, act: 'open_farm', btn: '去药田滴绿液', card: 'farm', nav: ''
          }),
          mkStep({
            id: 't3', title: '收获第一批催熟的百年灵药',
            where: '百草园药田面板 → 药龄已够的田畦 → 「收获」',
            desc: '把纯滴催熟到百年以上的三乌草或黄龙草收进背包。普通药农种几十年都种不出一株，你一次纯滴就有大把百年主料。',
            cost: '收获后田畦会空出，记得补种下一茬', canon: '百年三乌草、黄龙草是炼制黄龙丹与金髓丸的核心主药。',
            done: (f.harvests || 0) > 0 || p.layer >= 4,
            act: 'open_farm', btn: '去收获灵药', card: 'farm', nav: ''
          }),
          mkStep({
            id: 't4', title: '回药庐开炉，炼一炉黄龙丹或金髓丸',
            where: '中栏行动卡「回药庐打坐修炼 / 炼丹」→ 炼丹区',
            desc: '选「黄龙丹」（炼气低层冲关主力）或「金髓丸」（肉身气血与真元兼补），投入刚收的百年灵药开炉。炼丹会消耗日子，记得看炉边火候提示。',
            cost: '每炉耗数日至十余日；主药各需百年灵材', canon: '四灵根吸纳灵气太慢，原著韩立就是靠小瓶灵药无限磕药，硬生生把资质劣势砸平。',
            done: (f.refines || 0) > 0 || (S.day - ensure(S).startDay >= 12 && (huang + yang) >= 4) || p.layer >= 4, act: 'open_cultivate', btn: '回药庐开炉炼丹', card: 'cultivate', nav: ''
          })
        );
      } else {
        // 未亲手探明小绿瓶：严格按角色认知指路试瓶与 3 年足龄自种药开炉，绝不透露纯滴/百年参数，也与顶部「未探明」提示自洽
        steps.push(
          mkStep(Object.assign({}, bottleDailyStepInfo(S, f), { id: 't2', card: 'bottle' })),
          mkStep({
            id: 't3', title: '种够丹方要的 3 年以上三乌草与黄龙草（各备 2 株以上）',
            where: '百草园药田面板 → 分别种下三乌草与黄龙草 → 浇水护田 → 药龄 ≥3 年后收获',
            desc: '不用指望什么灵丹妙药，老老实实种田也能开炉！一炉黄龙丹只需三乌草×2（≥3 年药龄）与黄龙草×2（≥3 年药龄）。把两样草分开种，平时勤浇水，等年份到了再收。',
            cost: '种子几钱银一包；生长需数月时光，等待期间可照常静修或做杂活并行',
            safeCanon: '原著韩立早年也是一边种药一边摸索药性，并不是只靠一味外物。',
            done: !!(FRX.Engine.Laws.checkRecipeMaterials && FRX.Engine.Laws.checkRecipeMaterials(p, 'pill_huanglong').ok) || (f.harvests || 0) >= 4 || p.layer >= 4,
            act: 'open_farm', btn: '去药田种药收料', card: 'farm', nav: ''
          }),
          mkStep({
            id: 't4', title: '回药庐开炉，用自种足年药材炼一炉黄龙丹',
            where: '中栏行动卡「回药庐打坐修炼 / 炼丹」→ 炼丹区 → 选黄龙丹「开炉炼一炉」',
            desc: '把种够 3 年以上药龄的三乌草与黄龙草各备齐 2 株，去药庐丹炉开炉炼丹。药龄越足成丹品质越好，不必非等百年灵药。炼好后到「丹药服用」服丹攒真元。',
            cost: '开炉一炉耗 2 日；服丹留意丹毒（超 60 歇两日）', safeCanon: '丹药自己炼、自己吃，底牌才攥在自己手里。',
            done: (f.refines || 0) > 0 || p.layer >= 4, act: 'open_cultivate', btn: '回药庐开炉炼丹', card: 'cultivate', nav: ''
          })
        );
      }
      if (prep) {
        steps.push(mkStep({
          id: 't4p', title: '【周全备战】把灵药与丹药底子垫厚一倍再冲关',
          where: bMastered ? '药田继续纯滴 + 药庐连开几炉' : '药田多种几茬足年药 + 药庐连开几炉',
          desc: '别只炼一炉够用就停：多囤几炉黄龙丹、金髓丸，确保突破四层后还剩下一批余粮给后面的大劫留底。',
          cost: bMastered ? '多用 2~3 滴绿液与数十日药田经营' : '备好足量种子与数十日药田经营', canon: '超前准备思路：原著韩立资源刚够勉强冲四，你有上帝视角，可以把余粮备成双倍安全垫。',
          done: (huang + yang) >= (prep ? 10 : 6) || p.layer >= 4, act: 'open_cultivate', btn: '继续囤丹备粮', card: 'cultivate', nav: ''
        }));
        steps.push(mkStep({
          id: 't4m', title: '【周全备战】旁支学艺：拜厉飞雨学一手近身保命功夫',
          where: '左栏「武艺 · 拳脚刀剑」或右栏旁支「找厉飞雨 ›」→ 武艺外功面板 / 止痛散换药份人情',
          desc: '法力与符箓终有用尽的一瞬。原著韩立在七玄门时正是靠厉飞雨换得《缠丝手》《罗烟步》《眨眼剑法》等真功夫傍身——备战期学几门武艺不占主线死线，却能在贴身搏命时多几条活路。',
          cost: '学外门拳脚约 4 两银；厉飞雨线用自炼止痛散换药份人情，深交后还能偷出剑谱',
          done: !!(p.martial && p.martial.skills && Object.keys(p.martial.skills).length > 0), act: 'open_martial', btn: '去练武艺 ›', card: 'martial', nav: 'open_martial', prepOnly: true
        }));
      }
      steps.push(
        mkStep({
          id: 't5', title: '服丹吐纳，把修为推上炼气四层',
          where: '药庐修炼面板 → 勾选「自动服丹闭关」→ 静修 / 服丹',
          desc: '在修炼面板里服用黄龙丹/金髓丸配合吐纳，把真元推到炼气四层。四层是墨居仁愿意坐下来认真跟你谈判的门槛，更是夺舍魂战的本钱。',
          cost: '约需数十日至数月苦修，注意留出茶局前的时间', canon: '原著韩立在虫丸死线逼近时亮出炼气四层，墨大夫忌惮之下才真的拿出银瓶解药。',
          done: p.layer >= 4, act: 'open_cultivate', btn: '去服丹冲四层', card: 'cultivate', nav: ''
        }),
        mkStep({
          id: 't6', title: prep ? '【周全备战】冲击炼气五层并备好魂战丹药' : '茶局来了别慌：恭顺服下虫丸，争一年活命',
          where: prep ? '药庐修炼 + 青牛镇回春堂' : '神手谷中栏「墨大夫后屋」→ 门卡「师父相请」参茶卡（或直接推门）',
          desc: prep
            ? '原著韩立只有三层多就进了茶局；你可以趁死线未到先冲上五层，并去青牛镇回春堂买 4~5 粒「养精丹」揣在身上——日后识海魂战时能用来恢复魂力！'
            : '不必在谷里干等满十五岁才派人来请——你现在就能回后屋推门面对茶局。若觉得底牌还薄，先用下方「顺手也能做」学几手武艺、备足符箓丹药再推门，进去前还有行前确认卡给你把关。',
          cost: prep ? '冲击五层约再需数月 + 养精丹数粒' : '服虫丸后虫丸死线 365 天',
          canon: prep ? '原著名场面韩立服药时不过炼气三层、四层的门槛险之又险；更早到四层甚至五层，墨居仁会更加投鼠忌器。' : '原著韩立明知虫丸歹毒，仍选择先服下保命——忍一时不是怂，是把生死赌局拉长成自己有准备的局。',
          done: prep ? (p.layer >= 5 && yang >= 4) : false, act: prep ? 'open_cultivate' : 'open_mo_door', btn: prep ? '去冲五层备魂丹' : '去后屋推门赴约 ›', card: prep ? 'cultivate' : 'moHouse', nav: ''
        })
      );
    } else if (k === 'worm') {
      label = '第二卷 · 虫丸枷锁，四层换命';
      const left = Math.max(0, Math.round(p.chongwan.deadlineDay - S.day));
      deadlineNote = '尸虫丸死线：还剩 ' + left + ' 天！死线前 85 天墨居仁就会着手解药与夺舍安排。';
      steps = [
        mkStep({
          id: 'w1', title: '稳住心神，继续种田炼丹攒冲关丹药',
          where: '百草园药田 + 药庐炼丹',
          desc: '中了虫丸不代表立刻死，你反而有了一年时间拼命。用绿液不断催百年灵药，炼出足量的黄龙丹和金髓丸。',
          cost: '持续占用你的农事与打坐时间', canon: '这一年是墨居仁给的期限，也是韩立暗中磨剑的唯一窗口。',
          done: (huang + yang) >= (prep ? 12 : 6), act: 'open_farm', btn: '去药田催药', card: 'farm', nav: ''
        }),
        mkStep({
          id: 'w2', title: '把长春功冲上炼气四层（谈判的底气）',
          where: '药庐修炼面板 → 服丹冲关',
          desc: '当前你的长春功是 ' + p.layer + ' 层。必须到四层，去后屋摊牌时才有让墨大夫又惊又喜的筹码。',
          cost: '真元不足时去青牛镇回春堂补引气散/养精丹', canon: '四层是韩立判断「墨想要这具肉身就舍不得轻易毁掉」的底气线。',
          done: p.layer >= 4, act: 'open_cultivate', btn: '闭关冲四层', card: 'cultivate', nav: ''
        })
      ];
      if (prep) {
        steps.push(mkStep({
          id: 'w2p', title: '【周全备战】压箱底的魂战补给先备齐',
          where: '青牛镇回春堂（在舆图上启程去青牛镇）',
          desc: '趁虫丸还没到死线，去回春堂把「养精丹」「金髓丸」备到至少 5 粒。夺舍是在你识海里打魂战，蓝量（魂力）就是命。',
          cost: '养精丹单价约十余两银；差事榜跑腿可凑盘缠', canon: '魂战时引动丹药可快速恢复魂力，多一粒丹药就多一分反杀余子童的把握。',
          done: yang >= 5 && p.silver >= 0, act: 'shop_pharmacy', btn: '去回春堂备魂丹', card: '', nav: ''
        }));
      }
      steps.push(
        mkStep({
          id: 'w3', title: '等死线进 85 天窗口，后屋摊牌「展露四层」',
          where: '神手谷中栏「墨大夫后屋」→ 点红色「当面摊牌求药」',
          desc: (left > 85 ? '死线还剩 ' + left + ' 天，未到 85 天摊牌窗口，去要解药只会被挡回。这段空档点下方旁支学武艺、备丹药、听风声换底牌。' : '现在就在摊牌窗口内！') + '窗口到了就进去选【展露真实功力】亮出炼气四层换解药。墨想要你这具四层肉身，多半会交解药。',
          cost: '这步是剧情关口（点确认卡后再进入）；换得银瓶解药后会当场服下，开启约百日夺舍倒计时', canon: '原著韩立正是亮出四层让墨舍不得毁掉肉身，才拿到了那颗带隐情的解药。',
          done: S.world._playerTookAntidoteDay > 0, act: 'open_mo_door', btn: left > 85 ? '回谷等窗口·做旁支' : '去后屋摊牌求药 ›', card: 'moHouse', nav: '', isGate: true
        }),
        mkStep({
          id: 'w4', title: '服下解药后静养调息，备足丹药迎夺舍',
          where: '顶栏「过 1 日」静养或回药庐静修备丹',
          desc: '后屋摊牌换得银瓶解药后会当场服下解毒。墨居仁还需约百日（95~125 天）布置夺舍大阵——趁这段喘息期静养恢复神清、把养精丹备足。',
          cost: '服解药后进入约百日（95~125 天）夺舍倒计时，顶栏「过 1 日」即可静养推进', canon: '解药能解虫毒，但墨居仁不会白救你——他真正的杀招在夺舍之夜。备足养精丹、把状态调满再去过日！',
          done: S.world._playerTookAntidoteDay > 0, act: 'open_cultivate', btn: '去药庐调息备丹', card: 'cultivate', nav: ''
        })
      );
    } else if (k === 'duoshe') {
      label = '第三卷 · 山雨欲来，识海夺舍劫';
      const duoLeft = S.world.playerDuoDay ? Math.max(0, Math.round(S.world.playerDuoDay - S.day)) : -1;
      deadlineNote = duoLeft >= 0 ? '夺舍大限预计：约 ' + duoLeft + ' 天后（需待在神手谷或彩霞山范围内才会触发墨居仁夜袭）。' : '已解虫丸，随时留意墨居仁夜访夺舍。';
      steps = [
        mkStep({
          id: 'd1', title: '盘点魂战口粮：备足养精丹 / 金髓丸',
          where: '行囊查看数量；不够去青牛镇回春堂买',
          desc: '魂战里的「引动丹药」能瞬间拉回魂力。建议身上至少 ' + (prep ? 5 : 3) + ' 粒养精丹或金髓丸（当前 ' + yang + ' 粒）。',
          cost: '回春堂购买需银两，不够可接差事榜跑差', canon: '夺舍战场不在拳脚而在神魂，能补充神魂之力的丹药就是你的第二条命。',
          done: yang >= (prep ? 5 : 3), act: 'open_bag', btn: '打开行藏盘点丹药', card: '', nav: 'open_bag'
        }),
        mkStep({
          id: 'd2', title: '静养把「神清」养到 ' + (prep ? '95' : '85') + ' 以上',
          where: '顶栏「过 1 日」或药庐静修',
          desc: '神清（精神饱满度）影响识海魂战起手状态。当前神清约 ' + Math.round(p.shenClarity || 0) + '，若萎靡就先睡几天好觉，但别睡过头错过死线。',
          cost: '每静养一日推进一日时钟', canon: '以逸待劳：墨居仁肉身衰败神魂枯朽，你年轻力壮休息好了胜算更大。',
          done: (p.shenClarity || 0) >= (prep ? 95 : 85), act: 'open_cultivate', btn: '去静室打坐养精', card: 'cultivate', nav: ''
        })
      ];
      if (prep) {
        steps.push(mkStep({
          id: 'd2p', title: '【周全备战】把肉身修为再垫一层，并摸一次底牌',
          where: '药庐修炼 + 行藏查看',
          desc: '肉身真气越浑厚，识海主场越稳。若还有余丹就再冲一冲层数；同时看清自己手里有哪些法器符箓，夺舍之后行走江湖全靠它们防身。',
          cost: '自由安排，不要误了夺舍窗口', canon: '原著韩立胜后从墨居仁屋里翻出了法器、符箓和典籍，这些都是他后续在江湖立足的家底。',
          done: p.layer >= 4, act: 'open_cultivate', btn: '继续夯实真元', card: 'cultivate', nav: ''
        }));
      }
      steps.push(mkStep({
        id: 'd3', title: '迎接识海魂战：凝剑主攻、示弱翻倍、挑拨互咬',
        where: '墨夜袭夺舍自动进入魂战戏台（或顶栏过日推进）',
        desc: '进魂战记住四句话：①平时「凝识为剑」打主元神；②隔几回合用「示弱诱敌」再接攻击（威力翻倍）；③余子童残魂冒头就「挑拨互咬」；④自己魂力跌破三成立刻「引动丹药」！',
        cost: '魂战败北即肉身被夺、走入死亡结算', canon: '原著这一战韩立先灭墨居仁主元神，再制住寄居识海的余子童残魂，完成第一次逆天改命。',
        done: S.people.npc_mo.dead, act: 'open_cultivate', btn: '查看状态，静候夜变', card: 'cultivate', nav: ''
      }));
    } else if (k === 'yin') {
      const yinLeft = p.yindu ? Math.max(0, Math.round(p.yindu.deadlineDay - S.day)) : -1;
      const revealed = !!(p.yindu && p.yindu.revealed);
      label = '第四卷 · 拆信识阴毒，南下借宝玉';
      deadlineNote = revealed ? ('阴毒寒发大限：还剩 ' + yinLeft + ' 天！赶路会花真实天数，算好往返时间。') : '身体已暗藏杀机：速翻后屋拿信，拆开真相！';
      steps = [
        mkStep({
          id: 'y1', title: '搜检墨后屋：拿银钱、私印与绝笔信',
          where: '神手谷中栏「墨大夫后屋」→ 翻找遗物抽屉',
          desc: '墨居仁虽然狠毒，但攒下的私房银、私印、玉盒和那封写给嘉元城严氏的绝笔信都在屋里。先全部拿齐（得银钱约数百两，解你南下盘缠之急）。',
          cost: '在神手谷内操作，不耗长途路费', canon: '那封绝笔信既是墨府的敲门砖，也是提醒你「解药有暗毒」的救命警钟。',
          done: S.flags.moLootDone || cnt(p, 'token_mo_letter') > 0 || revealed,
          act: 'open_mo_after', btn: '去翻检墨后屋遗物', card: 'moHouse', nav: ''
        }),
        mkStep({
          id: 'y2', title: '立刻拆开绝笔信读（千万别塞包里不管）',
          where: '行囊抽屉信件卡「拆开阅读」/ 或上面的直达按钮',
          desc: '读完信你会惊觉：之前喝下的解药里混了阴寒剧毒，七百三十日后寒毒攻心！唯有墨府的「暖阳宝玉」能拔毒。拆信后右侧面板才会正式挂上阴毒倒计时。',
          cost: '当场拆读不花天数，但拆后每一天都在倒计时', canon: '韩立拆信后才知道墨居仁到死都留了一手——修仙界没有白拿的好处。',
          done: revealed, act: 'read_letter', btn: '立刻拆开读这封信', card: '', nav: 'open_bag'
        })
      ];
      if (prep) {
        steps.push(mkStep({
          id: 'y2p', title: '【周全备战】南下前备齐护身符箓、毒粉与盘缠押金',
          where: '青牛镇铁匠暗器铺（铁莲子/乌头毒粉/火弹符）+ 药庐',
          desc: '从墨屋里搜出的银两先别乱花，留足 150 两「租玉押金」保命；多余的钱去铁匠暗器铺买精钢短刃、透骨铁莲子、乌头毒粉，路上与嘉元城斗法都能救命。',
          cost: '留足 150 两押金后，余钱置办行头', canon: '原著韩立南下时身上虽有几件墨居仁遗物，但他未正面硬撼，而是潜入独霸山庄摸清欧阳飞天习性，以剑符趁其赏月不备一举枭首——仙家符宝对凡人武道宗师正是降维打击。',
          done: p.silver >= 150 && (cnt(p, 'wpn_dutie') + cnt(p, 'poison_wutou') + cnt(p, 'wpn_feizhen') >= 2 || talisman >= 2),
          act: 'open_shop_smith', btn: '去置办防身行头', card: '', nav: ''
        }));
      }
      steps.push(
        mkStep({
          id: 'y3', title: '摊开山河舆图，启程南下嘉元城',
          where: '舆图节点「嘉元城」→ 选择稳妥赶路方式',
          desc: '点下面按钮在舆图上标定嘉元城，再点「出发」赶路。途中会经过真实山路天数（留意阴毒剩余 ' + (yinLeft >= 0 ? yinLeft : '—') + ' 天，别在路上拖到毒发）。',
          cost: '路费数两至数十两银 + 赶路十余日至数十日', canon: '原著韩立安葬/处理完神手谷首尾后便南下嘉元城，寻墨府借宝玉解毒。',
          done: p.location === 'jiayuan', act: 'go_jiayuan', btn: '在舆图标定嘉元城', card: 'open_map', nav: ''
        }),
        mkStep({
          id: 'y4', title: '进墨府正厅见严氏：走「稳妥借玉」或「除贼人情」',
          where: '嘉元城中栏「【墨府正门】求见严氏夫人」',
          desc: prep
            ? '周全备战建议：优先走「付 150 两押金租玉」这条免战路线（三日温养后还玉退 100 两，净花 50 两），不伤筋动骨。若你执意正面杀欧阳飞天，请先备好符箓法器或剑符！'
            : '两条活路任选：①手上有 150 两银就直接「付押金借暖阳宝玉」最稳（净花 50 两）；②想省押金又有实力，可帮严氏杀欧阳飞天换免费借玉。',
          cost: '借玉押金 150 两（可退 100 两）/ 剑符暗袭或持符截杀最稳', canon: '欧阳飞天是无真元的凡人武道宗师（怒狮、霸王甲），原著韩立正是靠剑符趁其赏月将其一剑斩杀，并非靠邪修对轰。',
          done: p.yindu === null || !p.yindu, act: 'yan_hall', btn: '前往墨府见严氏', card: 'yanHall', nav: '', isGate: true
        })
      );
    } else {
      // free 第五卷
      const hasLing = S.world.shenxianLing && S.world.shenxianLing.ownerId === p.uid;
      const warDays = Math.max(0, Math.round(2900 - S.day));
      label = '第五卷 · 乱世夺令，拜入仙门';
      deadlineNote = S.world.wolfWar.state === 'unstarted'
        ? '正史大势：野狼帮攻山约在越历 67 年腊月前后（预计还需约 ' + warDays + ' 天）。世界时钟自走，不因你未准备好而停下。'
        : (S.world.wolfWar.state === 'erupted' ? '正史大势：野狼帮正在攻打七玄门！爆发后 30 天内可入山参战夺令，逾期大战自行分出胜负。' : '正史大势：野狼帮大战已落幕，留意升仙令下落与后续仙缘。');
      steps = [
        mkStep({
          id: 'f1', title: p.realm === '筑基' ? '已筑基入仙途：择路安身或闯荡越国' : '阴毒既除，把修为扎实推到炼气五层',
          where: p.realm === '筑基' ? '仙门生涯 / 天星宗坊市 / 灵眼洞府' : '药庐修炼面板 / 彩霞山客房静修',
          desc: p.realm === '筑基' ? ('你已踏足筑基境界（当前筑基 ' + p.layer + ' 层），不必再练气五层从头说起。若要拜入黄枫谷可留意升仙令门路，若做散修可去天星宗坊市置办傀儡与洞府。') : ('接下来要闯的是野狼帮与修仙者混战的局面，炼气五层打底才不容易被乱兵和低阶散修随手收拾（当前 ' + p.layer + ' 层）。'),
          cost: '需数炉丹药与数月苦修', canon: '原著韩立此时已是炼气多层修士，凭法器和符箓才能在江湖大战里捡漏而不丧命。',
          done: p.layer >= 5 || p.realm === '筑基', act: p.realm === '筑基' ? 'open_sect_life' : 'open_cultivate', btn: p.realm === '筑基' ? '打开仙门生涯面板' : '继续修炼提层', card: 'cultivate', nav: ''
        })
      ];
      if (prep) {
        steps.push(mkStep({
          id: 'f1p', title: '【周全备战】备足火弹符与防身法器再接近大战',
          where: '坊市 / 铁匠铺 / 墨居仁遗物清点',
          desc: '金光上人黑匣里那张剑符祭出后是灰芒小剑（能空中折转、削断手臂），硬吃一记极疼。进乱局前务必带足火弹符（建议 6 张以上）与符箓盾/短刃，能用符箓解决绝不近身肉搏。',
          cost: '符箓与暗器银钱开销数十两', canon: '原著韩立能胜金光上人，靠的是算计、隐忍与抓住破绽，而不是跟符宝硬碰硬。',
          done: talisman >= 6, act: 'open_bag', btn: '盘点行藏符箓', card: '', nav: 'open_bag'
        }));
      }
      steps.push(
        mkStep({
          id: 'f2', title: '去彩霞山结交门人，盯住野狼帮动向',
          where: '舆图去彩霞山 → 演武场找厉飞雨 / 议事正殿马副门主',
          desc: '彩霞山是七玄门总坛，也是原著大战的风暴眼。常来听门内风声、与厉飞雨照面，野狼帮一有动作你第一时间知道。',
          cost: '赶路需数日与少量盘缠', canon: '原著韩立在七玄门人脉（厉飞雨等）让他最早收到战局消息，并在大战中占据主动。',
          done: p.location === 'caimen' || S.playerRumors.length >= 4, act: 'go_caimen', btn: '去彩霞山看看', card: '', nav: ''
        }),
        mkStep({
          id: 'f3', title: '野狼帮大战爆发时：浑水摸鱼夺「升仙令」',
          where: '大战爆发后彩霞山/神手谷顶部「踏入大战战场」卡 → 战场抉择',
          desc: '大战进入混战阶段后，留意战场里关于「金光上人」和「古令」的际遇选项。剑符若入你手（击杀金光上人后耐下性子搜暗袋），后续嘉元城线大有神威。别一上来去跟大股兵马硬拼，盯着持令的散修下手；若与金光上人交手，优先点「掷出火弹符」等符箓压制，切勿连回合只观察不出手。' + (hasLing ? '（你已夺得升仙令！）' : ''),
          cost: '战场抉择凶险，战前丹药符箓越足越稳', canon: '原著韩立正是在七玄门与野狼帮大战的乱局中，斩杀了怀璧其罪的金光上人，意外得升仙令。',
          done: hasLing, act: 'go_caimen', btn: '去彩霞山一带查看', card: '', nav: ''
        }),
        mkStep({
          id: 'f4', title: '持升仙令去议事正殿：请七玄门通传仙门使者',
          where: '彩霞山「议事正殿见马副门主」→ 献上/出示升仙令',
          desc: '升仙令能免去升仙大会搏杀！到议事正殿点「献上/出示升仙令」，七玄门会快马通传，约 75 天后有仙门使者来接引验灵。',
          cost: '剧情关口（将推进 75 天，迎来仙门测灵与结卷）', canon: '凭升仙令引荐拜入七派之一，正是原著韩立脱离凡人江湖、正式踏入黄枫谷的起点（也是他在仙门测灵时才正式得知自己是四属性伪灵根）。',
          done: !!S.flags.shenxianOffered, act: 'open_hall', btn: '去议事正殿献令', card: 'hall', nav: '', isGate: true
        })
      );
    }

    steps.forEach(s => { if (s.title && s.title.indexOf('【周全备战】') === 0) s.prepOnly = true; });
    const curIdx = steps.findIndex(s => !s.done);
    const allDoneNow = curIdx === -1 && steps.length > 0;
    const realCur = allDoneNow ? -1 : (curIdx === -1 ? Math.max(0, steps.length - 1) : curIdx);
    const cur = allDoneNow ? wrapupCurStep(S, mode === 'prep' ? 'prep' : 'han') : (steps[realCur] || null);
    return {
      mode, label, subtitle, steps,
      curIdx: realCur,
      allDone: curIdx === -1,
      doneCount: steps.filter(s => s.done).length,
      totalCount: steps.length,
      deadlineNote,
      curStep: cur,
      targetCard: cur ? (cur.card || '') : '',
      targetNav: cur ? (cur.nav || inferNavFromAct(cur.act)) : '',
      sideSteps: pickSideSteps(S, cur)
    };
  }

  function buildDailyNextStep(S, p, tier) {
    const inMoFlow = !!(p.chongwan || (S.world && S.world.moStage && S.world.moStage !== 'observing'));
    return mkStep({
      id: 'd_next',
      title: tier === 'trust'
        ? '功课已至四层往上：师父近日总念叨你，回谷去后屋请安坐坐'
        : '四层已成、底牌渐厚：回后屋探一探师父的近态',
      where: p.location === 'shenshou'
        ? '中栏「墨大夫后屋」卡 → 后屋门卡「师父相请」（或门卡主按钮「入内请安照面」）'
        : '顶栏「山河舆图」→ 选中神手谷赶路回谷 → 中栏「墨大夫后屋」',
      desc: tier === 'trust'
        ? '你已到炼气第 ' + (p.layer || 1) + ' 层，药童这两日总在后屋温茶念叨你的进境。回谷推门进后屋，若门口摆出参茶相请卡就点进去（行前先出核对卡，不急着喝）。'
        : '修为已到第 ' + (p.layer || 1) + ' 层，后屋那杯茶迟早要同坐。可推门看看参茶卡；想先攒丹学武再赴约，点下方旁支随时去。',
      canon: '原著中韩立在炼气四层左右被墨大夫正式召入后屋赐下固本灵丹与虫丸之约，这是神手谷师徒摊牌的正史节点。',
      safeCanon: '师父对你的修炼进境格外上心，后屋常留着一盏热茶等你过去请安。',
      btn: '去后屋看看 ›', act: 'open_mo_door', card: 'moHouse', done: inMoFlow
    });
  }

  function inferNavFromAct(act) {
    const m = { open_bag: 'open_bag', open_jobs: 'open_jobs', open_guide: 'open_guide', open_martial: 'open_martial', open_journal_rumor: 'open_journal' };
    return m[act] || '';
  }

  function pickSideSteps(S, cur) {
    const p = S.people[S.playerUid];
    if (!p) return [];
    const out = [];
    const skills = (p.martial && p.martial.skills) ? p.martial.skills : {};
    const knowN = Object.keys(skills).length;
    const knowsInnerSchool = !!(skills.chansi || skills.kuangmang || skills.luoyan || skills.zhangyan || skills.luoyanbu);
    if (knowN === 0) {
      out.push({ title: '学门凡人武艺傍身', sub: '几两银学费就能入门，法力耗尽时贴身保命', act: 'open_martial', btn: '学武艺 ›', short: '学武艺' });
    } else if (!knowsInnerSchool) {
      out.push({ title: '找厉飞雨换七绝堂功夫', sub: '配止痛散换药份人情，求《缠丝手》《狂蟒劲》', act: 'open_lifei', btn: '找厉飞雨 ›', short: '找厉飞雨' });
    }
    const rN = (S.playerRumors || []).length;
    if (rN < 4) {
      out.push({ title: (p.location === 'shenshou' || p.location === 'caimen') ? '在谷中找同门打听风声' : '找街坊客商打听风声', sub: '耗 1 日记入《听闻录》，不派单不标真假', act: 'gossip_local', btn: '听风声 ›', short: '听风声' });
    } else {
      out.push({ title: '翻开《听闻录》辨风声', sub: '已攒 ' + rN + ' 条风声，批注真假或标上淡墨点', act: 'open_journal_rumor', btn: '翻识海 ›', short: '翻识海' });
    }
    if (cur && (cur.act === 'open_mo_door' || cur.id === 'w3' || cur.id === 'd_next')) {
      out.push({ title: '趁空档苦修或炼药备底牌', sub: '丹毒不高就闭关冲真元，或去行囊清点符箓丹药', act: 'open_cultivate', btn: '去修炼 ›', short: '去修炼' });
    } else {
      out.push({ title: '查生计百科与细分玩法', sub: '小绿瓶、炼丹、武艺、买卖各有什么收益一看便知', act: 'open_guide', btn: '翻手册 ›', short: '翻手册' });
    }
    return out.slice(0, 3);
  }

  function wrapupCurStep(S, kind) {
    const offered = !!(S.flags && S.flags.shenxianOffered);
    return {
      id: '_wrapup_' + (kind || 'han'), idx: 0, done: true, prepOnly: false, isGate: false,
      title: offered ? '献令已毕：仙门使者将至，可修炼静候' : '本卷细步已全部办妥：接下来随你安排',
      desc: offered
        ? '升仙令与书信已托七玄门送出，使者约两月半内登门。你可以点顶栏「过 1 日」或「静修一月」修炼等待，也可以自由闯荡这片天地——旁支学武、听风声、炼丹随时可玩。'
        : '当前这一卷的细步指引已经尽数打勾。你可以点顶栏「过 1 日 / 静修一月」推进世界时钟等待新的际遇，或点下方旁支学武、打听风声、炼丹修炼，也可以打开分步手册切换「原著细步线 / 周全备战探索」看看别的走法。',
      where: '顶栏时光沙漏 / 左栏核心事务', btn: '去静室修炼 ›', act: 'open_cultivate', card: 'cultivate', nav: '', cost: '', canon: ''
    };
  }

  // 自创角色与随机投胎角色的专属分步动作流（同样拆到具体去哪点）
  function buildCustomFlow(S, main, prep) {
    const p = me(S), rk = p.rootKnowledge || 'untested';
    let steps = [], label = '', deadlineNote = '';
    const wrapReturn = (labelStr, note) => {
      const curIdx = steps.findIndex(s => !s.done);
      const allDoneNow = curIdx === -1 && steps.length > 0;
      const realCur = allDoneNow ? -1 : (curIdx === -1 ? Math.max(0, steps.length - 1) : curIdx);
      const cur = allDoneNow ? wrapupCurStep(S, 'custom') : (steps[realCur] || null);
      return { mode: prep ? 'prep' : 'canon', label: labelStr, subtitle: '', steps, curIdx: realCur, allDone: curIdx === -1, doneCount: steps.filter(s => s.done).length, totalCount: steps.length, deadlineNote: note || '', curStep: cur, targetCard: cur ? (cur.card || '') : '', targetNav: cur ? (cur.nav || inferNavFromAct(cur.act)) : '', sideSteps: pickSideSteps(S, cur) };
    };
    // S1 黄枫谷 / 太南小会细步流
    if (p.sectId === 'huangfeng') {
      const s1hf = FRX.Engine.CanonTrack.S1.ensureS1(S);
      label = '黄枫谷立足 · 仙门修行日常';
      steps = [
        mkStep({ id: 'hf1', title: '领本月月例与差事份例：执事殿认门', where: '黄枫谷「执事殿差事与告示」抽屉', desc: '每月一回的月例灵石与贡献是宗门弟子的底线口粮。顺手看看告示栏与《听闻录》里的宗门风声。', cost: '领月例耗 1 日；贡献满 10 可折 1 灵石', canon: '仙门养弟子靠份例与差事相绑，贡献点贯穿门内日常。', done: (s1hf.lastStipendDay !== -99 && S.day - s1hf.lastStipendDay < 25), act: 'open_sect_life', btn: '打开执事殿差事', card: '', nav: '' }),
        mkStep({ id: 'hf2', title: '照管百药园两垄灵田：自产灵草攒炼丹本钱', where: '黄枫谷「百药园灵田」抽屉 / 场景「百药园」热点', desc: '分派给你的两垄灵田可种清灵草等灵草，向马园主交公药还能换贡献与好感。灵籽去万宝楼买或找马园主讨。', cost: '种田不花银钱，灵籽 2 灵石/包', canon: '原著韩立入黄枫谷后管理百药园药园，得地利种植灵草。', done: p.sectDuty === 'baiyao', act: 'open_baiyao', btn: '打开百药园灵田', card: '', nav: '' }),
        mkStep({ id: 'hf3', title: '备符法与丹药稳步冲修为（当前 ' + (p.realm === '筑基' ? ('筑基' + (String(p.subStage || '').indexOf('中期') >= 0 ? '中期' : String(p.subStage || '').indexOf('后期') >= 0 ? '后期' : '初期')) : ((p.realm || '炼气') + ' ' + p.layer + ' 层')) + '）', where: '修炼抽屉 + 岳麓殿地肺之火 + 万宝楼灵石货架', desc: '去万宝楼买火弹符和飞剑防身，有余力去岳麓殿租地肺之火炼黄龙丹/金髓丸（地火成丹率 +12%）。', cost: '地火室 4 灵石或 8 贡献租 3 炉火候；炼丹每炉耗 2 日', canon: '岳麓殿地肺之火是黄枫谷著名炼丹地利。', done: p.layer >= 8 || p.realm === '筑基', act: 'open_yuelu', btn: '去岳麓殿炼丹', card: '', nav: '' }),
        mkStep({ id: 'hf4', title: '择机查探谷外归途山林与万宝楼机缘', where: '黄枫谷「万宝楼易宝」与「谷外归途山林」页签', desc: '万宝楼那块金光砖符宝只换两株千年灵药；至于谷外林道上的风波，等修为到了炼气十一层再去探不迟。', cost: '量力而行，切忌越级送命', canon: '机缘与危机往往同在一处，实力够了才是自己的。', done: !!(s1hf.e025WatchDone || s1hf.luKillerUid), act: 'open_sect_life', btn: '查看黄枫谷事务', card: '', nav: '' }),
        mkStep({ id: 'hf5', title: '血色禁地试炼与筑基丹筹划（封门前最后一届 · 只准炼气入）', where: '黄枫谷「血色禁地」页签（页首页签栏可切换）', desc: '本届古禁开五日，越历七十年岁末前后开禁：炼气弟子可报名入禁采三味主药（正额须炼气十层，不足十层走贡献替补有被顶风险）。注意：古禁虽五年一衰，本届闭禁后七派封门恢复灵气六十年——错过本届便一生无缘！活着出来可在执事殿换赐丹，或拿主药去岳麓殿私下开炉自炼。', cost: '入禁分门内正额、贡献替补与散修灵石引荐三路；禁地内真死按世间生死规则延续', canon: '原著第173至218章：韩立于本届入血色禁地，五日出禁后凭主药与自炼得丹，于二十五岁连服冲关筑基；本届闭禁后封门六十年。', done: !!(FRX.Engine.CanonTrack.S2 && (FRX.Engine.CanonTrack.S2.ensureS2(S).exited || p.realm === '筑基' || FRX.Engine.CanonTrack.S2.ensureS2(S).meritPillRedeemed || S.day >= FRX.Engine.CanonTrack.S2.T_BLOOD_CLOSE)), act: 's2_blood_open', btn: '打开血色禁地门路', card: '', nav: '' }),
        mkStep({ id: 'hf6', title: '灵眼之泉洞府开辟与私田布阵（筑基根基）', where: '黄枫谷「灵眼之泉洞府」页签 + 洞府灵田田籍', desc: '筑基后可向李化元师门献药会谈领后脉灵眼泉地帖（散修或别派筑基可去天星宗城外花灵石购地开辟）。洞府里有专属灵泉闭关、两三畦私人灵田与护洞大阵阵基——种上紫桂花老桩、以绿液催千年，是换取天下重宝的本钱。护阵须人在洞府地界布设才生效，收在背包只是箱具。', cost: '开辟耗 7 日；扩建耗灵石与铁精；阵具布在洞府阵基才生效', canon: '原著第219至223章：韩立拜李化元为师，受赐太岳后脉灵眼之泉开辟洞府。', done: !!(FRX.Engine.CanonTrack.S3 && FRX.Engine.CanonTrack.S3.caveInfo(S).opened && FRX.Engine.CanonTrack.S3.caveInfo(S).isMine), act: 's3_cave_open', btn: '打开灵眼之泉洞府', card: '', nav: '' }),
        mkStep({ id: 'hf7', title: '元武国天星宗秘店残阵与五年之约、傀儡传承与金页', where: '舆图远行「天星宗坊市」→「天星宗与秘店」页签', desc: '越历七十五年前后元武国坊市秘店出一套世间唯一的残缺颠倒五行阵（一千年紫桂花或灵石可换，可种紫桂老桩以绿液催熟）。与齐氏齐云霄立五年之约可改良圆满；往后还有千竹教林少主傀儡夺舍局（反杀后须二十日内回天星宗搜玄铁暗袋取《大衍决》玉简，逾期磨灭永失！）、雷万鹤培元古方与李化元藏室金页等你取舍。', cost: '远行跨州耗日（筑基御器乘风更快）；五年之约真实按世界时钟走完五年方可取回；暗袋死线二十日', canon: '原著第219至244章：残阵换自秘店、五年之约托齐云霄改阵，千竹教夺舍反杀得大衍决，后得培元古方与金银书页三转重元功。', done: !!((FRX.Engine.CanonTrack.S3.ensure(S).arrayReturned || cnt(p, 'array_wuxing_v2') > 0) && p.dayanJue && p.dayanJue.intro), act: 's3_tianxing_open', btn: '查看天星宗秘店与五年之约', card: '', nav: '' })
      ];
      // 已完成细步锁存：月例等 25 天时效到期后不再倒退回首步
      const hfLatch = S.flags.customHfStepsDone || (S.flags.customHfStepsDone = {});
      steps.forEach(st => { if (st.done) hfLatch[st.id] = true; st.done = !!hfLatch[st.id]; });
      return wrapReturn(label, '宗门生活以月例、灵田、炼丹为主轴，正史事件随世界时钟自走；血色禁地本届闭禁后封门六十年。');
    }
    if (p.location === 'taiNan') {
      const ms1f = FRX.Engine.CanonTrack.S1.ensureS1(S);
      label = '太南小会 · 仙缘门路';
      steps = [
        mkStep({ id: 'tn1', title: '茶肆交游：听灵根之说、学符道常识', where: '太南小会「溪畔茶肆交游」页签', desc: '找万小山问清灵根常识，或找热心肠的苦桑大师求教制符——懂行后在坊市买符都能少花冤枉钱。', cost: '1～2 日，约 1 块灵石或几两碎银', canon: '原著第 127 章《灵根之说》与第 138 章《制符之道》皆出自太南小会茶肆交游。', done: ms1f.rootLoreLearned || ms1f.kusangLearned, act: 'open_taiNan_tea', btn: '去溪畔茶肆', card: '', nav: '' }),
        mkStep({ id: 'tn2', title: '灵石坊市置办防身行头（备些灵石傍身）', where: '太南小会「坊市灵石摊位」页签', desc: '小会交易多用灵石而非白银。可用药材折价或银楼换几块灵石，买几张火弹符或一柄飞剑法器防身。', cost: '按灵石实价交易，明码标价', canon: '太南小会散修以灵石为本位结算。', done: (p.spiritStone || 0) >= 3 || cnt(p, 'item_feijian') > 0, act: 'open_taiNan', btn: '逛灵石坊市', card: '', nav: '' }),
        mkStep({ id: 'tn3', title: '打通入黄枫谷门路：持令引荐或无令搏擂台', where: '太南小会「升仙大会门路」页签', desc: '有升仙令直接亮令走引荐；无令散修炼气三层以上可交 2 灵石押费搏外围资格试（耗 7 日）。合格后点「拜入黄枫谷 · 入谷续玩」。', cost: '引荐不耗盘缠；外围资格试 2 灵石+7 日', canon: '升仙令为越国仙门通用引荐凭证，无令者入派极难。', done: p.sectId === 'huangfeng', act: 'open_taiNan_fair', btn: '看升仙门路', card: '', nav: '', isGate: p.sectId !== 'huangfeng' })
      ];
      return wrapReturn(label, '太南小会是入仙门前的散修集散地，换灵石、长见识、找门路都在这里。');
    }

    if (rk !== 'aptitude' && p.layer < 1) {
      label = rk === 'rootless' ? '凡胎入世 · 以凡人身份经营一世' : '红尘问仙 · 求证自己能否修仙';
      steps = [
        mkStep({ id: 'c1', title: '先摸清盘缠：看腰包银钱与背包家当', where: '左栏「行藏 · 背包」/ 顶栏右上银钱数', desc: '凡俗世界一钱逼死英雄汉。先看看身上有多少银两、有什么可卖或可换的家当。', cost: '随时可查', canon: '这个世界修仙资源昂贵，凡人有灵根却买不起引气散的大有人在。', done: (S.flags && S.flags.viewedBagAt != null) || S.day - ensure(S).startDay >= 1, act: 'open_bag', btn: '打开行藏背包', card: '', nav: 'open_bag' }),
        mkStep({ id: 'c2', title: '分文不花：去修炼面板试「吐纳感气」', where: '中栏「闭门练功 · 冲关引气」→ 凡人「吐纳感气」区', desc: '静坐七日感受天地灵气。有灵根者三次之内多半会有气机感应；若三次全无感应且无灵根，你会被实证为「无灵根凡胎」——这也是一种踏实活法的开始。', cost: '每次耗时 7 日，不花银钱（零风险）', canon: '凡人不知道灵根名目，但能不能引动灵气入体，自己打坐一试便知七八分。', done: rk !== 'untested', act: 'open_cultivate', btn: '去试吐纳感气（免费）', card: 'cultivate', nav: '' }),
        mkStep({ id: 'c2b', title: '入世摸清生计门路：去镇上茶棚听风声，看看差事榜', where: '青牛镇「悦来茶棚泡壶茶」+ 左栏/中栏「差事榜」', desc: '初次入世别闷头乱撞：花几钱碎银在茶棚听人唠嗑江湖和本地门道，再翻一翻差事榜看送药、跑腿活计给多少赏钱。手里活络了，才攒得起步入仙路的盘缠。', cost: '喝茶听风声约 2 钱银；往返青牛镇需几日脚程（已在本地则当日即到）', canon: '凡人世界消息就是钱，仙缘机缘也常在市井流言里露出端倪。', done: S.playerRumors.length >= 1 || p.silver >= 36, act: 'open_jobs', btn: '先去差事榜找活干', card: '', nav: '' })
      ];
      if (rk === 'rootless') {
        steps.push(
          mkStep({ id: 'c3r', title: '接受凡胎身份：凭劳作、差事或江湖手艺立足', where: '左栏「差事榜」/ 中栏药田与商铺', desc: '没有灵根照样能活出精彩！接护院、跑腿、送药等差事赚银钱，或老老实实种田置产，不必在一棵仙树上吊死。', cost: '差事有时限要求，看好交付地点再接', canon: '人界亿万凡人终生无仙缘，把凡人日子过好、把家底留给后人也是一种传承。', done: S.playerRumors.length >= 1 || p.silver >= 30, act: 'open_jobs', btn: '去差事榜找活干', card: '', nav: 'open_jobs' }),
          mkStep({ id: 'c4r', title: '置办一身硬功夫行头，或给后世埋个后手', where: '青牛镇铁匠暗器铺 / 后山藏玉盒与朱笔私标', desc: '在铁匠铺买精钢短刃、铁莲子护身；若怀里有放不下的宝贝，可在后山或村口埋进白玉盒、画下只有你自己懂的朱笔私标。', cost: '行头几两至数十两银；白玉盒可在铁匠铺买', canon: '虽然今生无仙缘，但你留下的物件和私标或许能被后世某位有缘人（甚至你的下一世凭玩家记忆）找到。', done: cnt(p, 'wpn_duanren') > 0 || (S.privateMarks || []).length > 0, act: 'open_shop_smith', btn: '去铁匠铺置办行头', card: '', nav: '' })
        );
        return wrapReturn(label, '凡胎一世同样可过：娶妻生子、结交豪杰、积攒家业皆为正果。');
      }
      steps.push(
        mkStep({ id: 'c3', title: '若感气未通：攒约 32 两银买引气散正式引气入体', where: '青牛镇「回春堂孙药师」→ 购买引气散 → 背包/药庐服用', desc: '吐纳感气只是模糊感应，引气散才是引气入体的正途丹药！攒够银钱去青牛镇回春堂买一粒服下（标价 32 两，受当地物价小幅浮动；引气散药性燥烈，失败会伤经脉，需先养好身体再服）。', cost: '引气散标价约 32 两银（不够就接差事赚银，或卖手中药材）', canon: '原著韩立早年亦靠丹药与机缘巧合踏入仙门；散修求一颗引气散难如登天。', done: p.layer >= 1 || p.rootKnowledge === 'aptitude', act: 'shop_pharmacy', btn: '去青牛镇回春堂看看', card: 'shop_pharmacy', nav: '' }),
        mkStep({ id: 'c4', title: `引气入体已成：把修为推到炼气${prep ? '三' : '二'}层（当前炼气${p.layer}层）`, where: '中栏修炼面板 → 上方「仙法吐纳与丹炉」→ 点朱砂主按钮【静修七日】', desc: `当前真元积累 ${Math.round(p.exp)}，升炼气二层约需 ${Math.round(FRX.Engine.Laws.LAYER_EXP[1] || 110)} 点。打开修炼面板直接点上方朱砂色主按钮【静修七日】稳步涨真元！囊中只有养精丹是疗伤用的（不涨真元），银钱够 32 两也可去回春堂买黄龙丹辅助冲关。`, cost: '修炼推进数日；下方「丹炉炼药」需先有达标年份的药草，缺料时不用硬炼', canon: '灵根名目是仙门测灵术才能看出的信息，散修通常只知道自己能不能引气入体。', done: p.layer >= (prep ? 3 : 2), act: 'open_cultivate', btn: '去修炼面板静修冲关', card: 'cultivate', nav: '' })
      );
      return wrapReturn(label, '灵根未测不锁修行：先用丹药与感气验证仙缘，名目待入仙门再辨。');
    }
    label = '炼气散修 · 积攒家底叩仙门';
    const gotLingQ3 = !!S.flags.shenxianOffered || (S.world.shenxianLing && S.world.shenxianLing.ownerId === p.uid);
    steps = [
      mkStep({ id: 'q1', title: `稳步提升炼气修为至${prep ? 4 : 3}层（当前 ${p.layer} 层）`, where: '修炼面板上方【静修七日/一月】+ 青牛镇回春堂补给丹药', desc: `目标炼气 ${prep ? 4 : 3} 层，当前炼气 ${p.layer} 层（真元 ${Math.round(p.exp)} 点）。点修炼面板上方朱砂主按钮【静修】即可稳定涨修为；想更快就在下拉框开启「自动辅以黄龙丹」（可去回春堂买丹或自己炼丹，涨真元的是增元丹，不是疗伤用的养精丹）。`, cost: '纯苦修不耗丹药但较慢；辅以丹药提速快但需备丹', canon: '散修没有宗门供奉，一分一毫都要靠自己拿命或劳力去换。', done: p.layer >= (prep ? 4 : 3), act: 'open_cultivate', btn: '去修炼面板提升修为', card: 'cultivate', nav: '' }),
      mkStep({ id: 'q2', title: '去茶棚听江湖风声，打听「升仙令」', where: '青牛镇「悦来茶棚泡壶茶听风声」', desc: '花小钱买江湖消息，了解越国七大仙门、升仙大会与「升仙令」传闻，知道什么样的仙缘值得赌。', cost: '一壶茶几钱到一两银', canon: '越国七派（掩月宗、黄枫谷等）之外，升仙令是免升仙大会引荐的捷径。', done: p.knowsXianxia || S.playerRumors.length >= 3, act: 'open_tea_listen', btn: '去茶棚听风声', card: 'teaListen', nav: '' }),
      gotLingQ3
        ? mkStep({ id: 'q3', title: '升仙令仙缘已到手：备好盘缠赴正殿引荐', where: '彩霞山「议事正殿」方向', desc: '升仙令已与你结缘（或已走献令门路），下一步可赴彩霞山议事正殿献令引荐，争取仙门测灵资格。', cost: '随时可去正殿查看', canon: '原著韩立以升仙令得入黄枫谷，省去升仙大会血拼。', done: true, act: 'open_hall', btn: '去议事正殿看引荐门路', card: 'hall', nav: '' })
        : (p.location !== 'caimen'
          ? mkStep({ id: 'q3', title: '筹谋升仙令门路：先去彩霞山方向落脚', where: '山河舆图 → 彩霞山方向探查落脚', desc: '约越历 68 年前后彩霞山野狼帮大战前后会牵出升仙令争夺。先赶到彩霞山一带落脚打探，摸清当地差事与七玄门外围门路——正史世界时钟自走，机会未到前先把落脚点站稳。', cost: '长途赶路花天数与盘缠', canon: '原著韩立夺升仙令后入黄枫谷，自创角色亦可走这条捷径，或等大战自走找机缘。', done: false, act: 'go_caimen', btn: '去彩霞山方向探查', card: '', nav: '' })
          : mkStep({ id: 'q3', title: '立足彩霞山攒盘缠，盯住野狼帮与升仙令风声', where: '彩霞山「差事榜」接活攒本钱（边过日边等正史变局）', desc: '你已身在彩霞山。野狼帮攻山大战随世界时钟自走（约在越历 67 年腊月前后，正史倒计时可在本卷顶部查看），反复赶路刷不出升仙令。趁变局未至，先在差事榜接活赚银囤丹，或点顶栏「静修一月 / 闭关三月」过日蓄势；一旦山下爆发大战，在 30 天内点主界面「看一眼战局」参战夺令（拖过 30 天大战自行落幕，升仙令多半落入他人之手）。夺令切记保命：金光上人的剑符灰芒（形似飞剑）凌厉异常，硬拼极易遭绝杀！战前宜备几张火弹符；开战后先观察金光底细，交手优先点「掷出火弹符」或把底细透给韩立借势夹击，气血过半立刻点「沿后山小道撤出战场」——命在才有仙缘。', cost: '差事需按期交付；盘缠与修为都是日后献令的本钱', canon: '原著韩立夺升仙令后入黄枫谷；散修无门无派，拼的是耐心、家底与时机。', done: false, act: 'open_jobs', btn: '去差事榜接活攒本钱', card: '', nav: '' })),
      mkStep({ id: 'q4', title: '仙缘到手后：赴七玄门议事正殿引荐测灵', where: '彩霞山「议事正殿见马副门主」', desc: '持升仙令或门内引荐在正殿献令，约 75 天后仙门使者前来测灵接引——届时你才会正式知道自己的灵根品相！', cost: '剧情关口（推进 75 天迎来使者）', canon: '仙门测灵碑前，灵根有几色、成色如何才会真正水落石出。', done: !!S.flags.shenxianOffered, act: 'open_hall', btn: '去议事正殿看引荐门路', card: 'hall', nav: '', isGate: true })
    ];
    return wrapReturn(label, '散修入仙门两条路：拼升仙令引荐，或靠实打实修为等升仙大会。');
  }

  // ==================== 软解锁折叠（绝不硬锁：未解锁项收进折叠组，随时可手动展开使用） ====================
  function featureState(S) {
    const f = ensure(S).flags;
    const days = Math.max(0, S.day - (ensure(S).startDay || S.day));
    const jobsOpen = (f.harvests || 0) >= 1 || (f.refines || 0) >= 1 || days >= 10;
    const wildOpen = (f.refines || 0) >= 1 || (f.harvests || 0) >= 2 || days >= 25;
    const journalOpen = jobsOpen || days >= 5 || S.playerRumors.length >= 3;
    return {
      groups: {
        jobs: { open: jobsOpen, label: '差事榜', hint: jobsOpen ? '差事榜已开启' : '收获首株药材或开谷满 10 天后自然开启（现在也能点开提前接活）' },
        wild: { open: wildOpen, label: '后山与私标', hint: wildOpen ? '后山采药已开启' : '首次炼丹或开谷满 25 天后自然开启（现在也能点开提前去）' },
        journal: { open: journalOpen, label: '江湖手札', hint: journalOpen ? '手札已开启' : '收到风声或开谷满 5 天后自然开启（现在可点开看）' }
      }
    };
  }

  // ==================== 剧情关口行前确认卡数据 ====================
  function gateInfo(S, kind, key) {
    const p = me(S), prep = guideMode(S) === 'prep';
    const yang = cnt(p, 'pill_yangjing') + cnt(p, 'pill_jinsui');
    const doneTip = (ok) => ({ ok });
    const wrap = (obj) => Object.assign({ badge: '剧情关口', confirmLabel: '我已做好准备，继续', prepTip: '', canonTip: '' }, obj);
    if (kind === 'fact') {
      if (key === 'enterMoWorm') {
        if (moAwareness(S).tier !== 'awake' && !spoilerOn(S) && !(S.flags && S.flags.forceSpoilerPreview)) {
          return wrap({
            confirmLabel: '整备妥当，进屋去见师父',
            title: '墨大夫遣人来请 · 这杯茶喝不喝？',
            will: '这是一处剧情关口：进屋后师父会正式向你提一件事，局面由你当场抉择，进屋前你还有最后一次折返准备的机会。世界时钟不会停下等你。',
            recommends: [
              { text: '肉身长春功已达炼气四层（当前 ' + p.layer + ' 层）', ok: p.layer >= 4 },
              { text: '随身备有几粒补元丹药以防万一（当前 ' + yang + ' 粒）', ok: yang >= 3 },
              { text: '今日气血状态尚佳（气血 ' + Math.round(p.hp) + '/' + Math.round(p.maxHp || 100) + '）', ok: (p.hp || 100) > (p.maxHp || 100) * 0.8 }
            ],
            canonTip: '未知深浅时，把状态养到最好再赴约总是稳妥的。想看原著此刻到底会发生什么，可在手册开启「剧透直说」。',
            prepTip: '周全备战视角：此局乃原著生死分界，莫要赤手空拳贸然推门。'
          });
        }
        return wrap({
          title: '推门入后屋 · 直面墨居仁的「虫丸茶局」',
          will: '一旦进屋坐下，墨大夫就会摊牌逼你服下「尸虫丸」。你可以选择恭顺服下（换 365 天活命窗口）、找借口推迟或当场翻脸——但注意满 15 岁这事迟早要来。',
          recommends: [
            { text: '已了解茶局可选「恭顺服下虫丸」换一年缓冲', ok: true },
            { text: '肉身长春功已达炼气四层（当前 ' + p.layer + ' 层）', ok: p.layer >= 4 },
            { text: '随身携带养精丹/金髓丸 ≥ 3 粒（当前 ' + yang + ' 粒）', ok: yang >= 3 },
            { text: prep ? '周全备战线建议：已冲到五层或已备好 5 粒魂丹' : '已有百年灵药或余丹，服虫丸后能马上冲四层', ok: p.inv.some(x => (x.id === 'herb_sanwu' || x.id === 'herb_huanglong') && (x.ageYears || 0) >= 60) || p.layer >= 4 }
          ],
          canonTip: '原著活路：当场撕破脸极易被墨与铁奴联手拿下；先服虫丸、暗中炼药冲四层才是活棋。',
          prepTip: '周全备战：哪怕还没四层也可以先服下虫丸拖时间，别急着用命验证墨的刀快不快。'
        });
      }
      if (key === 'enterMoAntidote') {
        return wrap({
          title: '后屋摊牌 · 讨解药与夺舍开端',
          will: '推门进去将与墨居仁正式摊牌讨解药。选择「亮出四层功力」可大幅提升他交出真解药的概率；服下银瓶解药后，夺舍之夜的大限倒计时就会启动！',
          recommends: [
            { text: '长春功已达炼气四层（当前 ' + p.layer + ' 层）', ok: p.layer >= 4 },
            { text: '身上养精丹/金髓丸备足（当前 ' + yang + ' 粒，建议 3~5 粒）', ok: yang >= (prep ? 5 : 3) },
            { text: '虫丸剩余天数充足（剩 ' + (p.chongwan ? Math.round(p.chongwan.deadlineDay - S.day) : 0) + ' 天，建议窗口期 85 天内摊牌）', ok: p.chongwan && (p.chongwan.deadlineDay - S.day) <= 85 }
          ],
          canonTip: '进去后优先选【展露真实功力】亮出炼气四层换解药；若你只有三层，可以先退出来继续催药修炼。',
          prepTip: '记住：后屋亮四层即可换得银瓶解药并当场服下；服下后墨居仁约百日（95~125 天）后才夜袭夺舍，服解药后静养恢复神清、备足养精丹即可！'
        });
      }
      if (key === 'nightSnoopMo') {
        return wrap({
          title: '夜潜后屋搜寻 · 高收益也是高危赌局',
          will: '趁墨不在摸进后屋翻找银瓶和密信。若他没发现你能白捡宝贝；但若运气不好被他当场撞破，会直接被逼入虫丸茶局！',
          recommends: [
            { text: '知道被当场抓包会直接进入虫丸摊牌', ok: true },
            { text: '已做好哪怕今晚就进茶局的心理准备', ok: true }
          ],
          canonTip: '偷搜只是旁门捷径，老老实实种田炼丹才是稳路。',
          prepTip: '如果还没准备好面对虫丸茶局，建议点「返回准备」，别拿命赌运气。'
        });
      }
      if (key === 'offerShenxianLing') {
        return wrap({
          title: '献上升仙令 · 叩开越国仙门之门',
          will: '出示升仙令后，马副门主会立刻派人向越国仙门通传。时间将推进 75 天，随后仙门使者登门验令测灵——你将迎来本切片的重要结局分岔（可拜入仙门，也可留在人间）。',
          recommends: [
            { text: '升仙令确实在你身上（' + ((S.world.shenxianLing && S.world.shenxianLing.ownerId === p.uid) ? '已核实' : '请核对') + '）', ok: !!(S.world.shenxianLing && S.world.shenxianLing.ownerId === p.uid) },
            { text: '身上的阴毒/旧伤不会在这 75 天内要了你的命（当前' + (p.yindu ? '仍有阴毒，剩余 ' + Math.max(0, Math.round(p.yindu.deadlineDay - S.day)) + ' 天' : '无未解阴毒') + '）', ok: !(p.yindu && p.yindu.deadlineDay - S.day < 78) }
          ],
          canonTip: '这是正史主线的大圆满节点之一：先确认阴毒与性命无忧再交令最稳妥。',
          prepTip: '交令前记得把想办完的凡尘心愿先办完——指针一推就是 75 天。'
        });
      }
    }
    if (kind === 'card') {
      if (key === 'ambush_ouyang') {
        return wrap({
          title: '独霸山庄截杀 · 硬撼怒狮欧阳飞天',
          will: '点击后将直接进入与欧阳飞天（凡人武道宗师、横练霸王甲，240 气血）的生死斗法！他没有修仙真元，但横练气血浑厚极耐打，符箓法器远胜拳脚刀剑。斗法不是切磋，输了真的会死。',
          recommends: [
            { text: '修为已达炼气四层（当前 ' + p.layer + ' 层）', ok: p.layer >= 4 },
            { text: '随身丹药（养精丹/黄龙丹/金髓丸）≥ 4 粒', ok: (yang + cnt(p, 'pill_huanglong')) >= 4 },
            { text: '备有乌头毒粉/铁莲子/火弹符等外物助力', ok: (cnt(p, 'poison_wutou') + cnt(p, 'wpn_feizhen') + cnt(p, 'talisman_huodan')) >= 2 }
          ],
          canonTip: '其实不去打这架也能解毒！去墨府找严氏「付 150 两押金租玉」只需净花 50 两就能拔阴毒，完全不用拼命。',
          prepTip: '周全备战首选：押金借玉免战！除非你准备充足、就想用这一战磨剑，否则别拿命换省下来的 50 两。'
        });
      }
      if (key === 'enter_war') {
        return wrap({
          title: '踏入彩霞山血战 · 野狼帮大战修罗场',
          will: '直接进入数千人混战的战场舞台，每一步都可能遭遇兵刃、弓弩与低阶修仙者的无差别杀戮。可建功夺宝，也可能埋骨荒野。',
          recommends: [
            { text: '修为炼气五层以上（当前 ' + p.layer + ' 层）', ok: p.layer >= 5 },
            { text: '随身疗伤丹药充足', ok: (yang + cnt(p, 'pill_huanglong')) >= 4 }
          ],
          canonTip: '大战里别硬冲前锋，活下来并盯紧「金光上人 / 古令」线索才是正事。',
          prepTip: '觉得现在去还太早？点「返回准备」先修炼囤丹，大战的时钟会按它自己的节奏推进。'
        });
      }
      if (key === 'yanHall') {
        return wrap({
          title: '登门墨府 · 与严氏夫人的博弈',
          will: '进入墨府正厅对话，严夫人会提出助你除欧阳或讨论暖阳宝玉之事。如果你身上没有阴毒且只是想拜访，也可选择礼貌告辞离开。',
          recommends: [
            { text: '已拆开墨的绝笔信并知晓暖阳宝玉之事', ok: !!(p.yindu && p.yindu.revealed) },
            { text: '身上备有 150 两租玉押金（当前 ' + Math.round(p.silver) + ' 两）', ok: p.silver >= 150 },
            { text: '有墨居仁的私印/信物证明身份', ok: cnt(p, 'token_mo_letter') > 0 || !!S.flags.readMoLetter }
          ],
          canonTip: '不是非得替墨府卖命才能借到玉——押金和墨的信物同样能敲开严氏的门。',
          prepTip: '进去后优先看「付押金借玉」相关选项，最省心省力。'
        });
      }
    }
    return null;
  }

  // ==================== 宗门与坊市差事池 ====================
  const JOBS = [
    {
      id: 'j_sun_sanwu', source: '坊市 · 青牛镇回春堂', issuer: '孙药师',
      title: '孙药师的三乌草急单', node: 'qingniu', nodeName: '青牛镇回春堂',
      desc: '入夏湿气重，回春堂三乌草库存见底。孙药师贴出收条：谁家能送四株上好的三乌草来，药钱比市价厚给一成半。',
      need: [{ id: 'herb_sanwu', count: 4 }], rewardSilver: 17, cooldown: 20, limitDays: 60,
      rewardText: '赏银 17 两（市价外溢价）+ 孙药师一分薄面', rumorBonus: false
    },
    {
      id: 'j_sun_huanglong', source: '坊市 · 青牛镇回春堂', issuer: '孙药师',
      title: '黄龙草配药订单', node: 'qingniu', nodeName: '青牛镇回春堂',
      desc: '镇上几家员外府订了健脾的黄龙膏，点名要四株根茎饱满的黄龙草。种药人家手头宽裕就能接。',
      need: [{ id: 'herb_huanglong', count: 4 }], rewardSilver: 19, cooldown: 20, limitDays: 60,
      rewardText: '赏银 19 两', rumorBonus: false
    },
    {
      id: 'j_sun_ku', source: '坊市 · 青牛镇回春堂', issuer: '回春堂学徒',
      title: '清心苦莲花配伍单', node: 'qingniu', nodeName: '青牛镇回春堂',
      desc: '药庐试新膏方缺三株苦莲花清火，正四处收药。愿意种苦莲的人家能赚一笔现钱。',
      need: [{ id: 'herb_ku', count: 3 }], rewardSilver: 15, cooldown: 18, limitDays: 60,
      rewardText: '赏银 15 两', rumorBonus: false
    },
    {
      id: 'j_pill_jinsui', source: '坊市 · 越州药商坐摊', issuer: '行商钱掌柜',
      title: '成丹收购：金髓丸两枚', node: 'qingniu', nodeName: '青牛镇药市',
      desc: '外地行商路过青牛镇，愿出高价收两枚成色的好金髓丸带去州府转卖。自家炼丹出手艺溢价的好路子。',
      need: [{ id: 'pill_jinsui', count: 2 }], rewardSilver: 68, cooldown: 35, limitDays: 90,
      rewardText: '赏银 68 两（成丹手艺溢价）', rumorBonus: false
    },
    {
      id: 'j_qxm_patrol', source: '宗门 · 七玄门杂役房', issuer: '外院执事',
      title: '门内差事：药圃值守与除草', node: 'shenshou', nodeName: '神手谷外院',
      desc: '七玄门外院征调人手清理神手谷外围药圃杂草虫害、轮值看护。做事老实勤恳三日便能结钱粮。',
      actionDays: 3, need: [], rewardSilver: 14, cooldown: 10, limitDays: 45,
      rewardText: '耗 3 日值守，结 14 两门内钱粮', rumorBonus: false
    },
    {
      id: 'j_qxm_escort', source: '宗门 · 七玄门军需房', issuer: '军需管事',
      title: '门内差事：护送药材到彩霞山', node: 'qingniu', nodeName: '彩霞山议事正殿外院', deliverNode: 'caimen',
      acceptNodes: ['qingniu', 'shenshou'],
      desc: '军需房在青牛镇采买栈（及神手谷外院发药处）备了一批伤药急需送往彩霞山总坛药房。须亲自到青牛镇或神手谷外院接下单子押运上路，赶抵彩霞山交接即可领脚钱。',
      deliverOnly: true, need: [], rewardSilver: 22, cooldown: 14, limitDays: 40,
      rewardText: '在青牛镇或神手谷接货，送抵彩霞山交货领脚钱 22 两', rumorBonus: true
    },
    {
      id: 'j_qingniu_letter', source: '市井 · 青牛镇镖行代寄', issuer: '镖行账房',
      title: '捎一封平安家信到五里沟', node: 'wuli', nodeName: '五里沟村口',
      desc: '七玄门脚下药材行有个伙计托镖行捎信回五里沟老家报平安。跑一趟乡道腿费照付，顺道还能在村口听点家常。',
      deliverOnly: true, acceptNodes: ['qingniu', 'shenshou', 'caimen'], need: [], rewardSilver: 12, cooldown: 25, limitDays: 60,
      rewardText: '送到五里沟结 12 两脚钱，顺带捎回 1 条乡间风声', rumorBonus: true
    },
    {
      id: 'j_tea_intel', source: '情报 · 悦来茶棚耳报神', issuer: '茶棚跑堂',
      title: '茶客棋局：凑齐新鲜江湖见闻', node: 'qingniu', nodeName: '青牛镇悦来茶棚',
      desc: '茶棚几个闲坐客商想听越国仙门和墨府的最新见闻。你花两文茶水功夫把各方消息凑一凑讲给他们听，打赏少不了，你自己也能顺藤摸瓜多收几条风声。',
      actionDays: 1, silverCost: 1, need: [], rewardSilver: 8, cooldown: 12, limitDays: 30,
      rewardText: '花 1 两茶水钱耗 1 日，得 8 两打赏与 2 条真假掺半的江湖风声进《听闻录》', rumorBonus: true, intelOnly: true
    },
    // ==================== 常来主顾 · 信誉专单（需对应主顾信任达标方可见可接） ====================
    {
      id: 'j_trust_sun_hl', source: '熟客专单 · 青牛镇回春堂', issuer: '孙药师', key: 'sun', trustMin: 4,
      title: '孙药师留给老熟客的厚利单', node: 'qingniu', nodeName: '青牛镇回春堂', acceptNodes: ['qingniu', 'shenshou'],
      desc: '孙药师知道你会种药，把留给外人的普通收条换成了一张老主顾才给看的私单：六株饱满的黄龙草，他比市价多掏几成银子收，专供城里那几户出手阔绰的老主顾。',
      need: [{ id: 'herb_huanglong', count: 6 }], rewardSilver: 33, cooldown: 22, limitDays: 60,
      rewardText: '赏银 33 两（老熟客厚利单）', rumorBonus: false
    },
    {
      id: 'j_trust_sun_pill', source: '熟客专单 · 青牛镇回春堂', issuer: '孙药师', key: 'sun', trustMin: 10,
      title: '孙药师指名托你炼的金髓丸', node: 'qingniu', nodeName: '青牛镇回春堂', acceptNodes: ['qingniu', 'shenshou'],
      desc: '见你炼丹的手艺越来越稳，孙药师索性把药铺里最要紧的一桩体面差事托付给你：三枚成色上佳的金髓丸，他要拿去孝敬城里一位老东家，出价自然比过路行商厚道得多。',
      need: [{ id: 'pill_jinsui', count: 3 }], rewardSilver: 118, cooldown: 30, limitDays: 90,
      rewardText: '赏银 118 两（老主顾指定手艺溢价）', rumorBonus: false
    },
    {
      id: 'j_trust_qxm_inner', source: '熟客专单 · 七玄门外院', issuer: '外院执事', key: 'qxm', trustMin: 4,
      title: '外院执事内推的药库清账肥差', node: 'shenshou', nodeName: '神手谷外院', acceptNodes: ['shenshou'],
      desc: '外院执事看你好几年账记得清爽、做事不偷奸耍滑，把清点钱粮药材、誊写账目的内院轻巧活留给你。不晒太阳不扛大包，安安静静坐两日便结算丰厚工钱。',
      actionDays: 2, need: [], rewardSilver: 24, cooldown: 12, limitDays: 45,
      rewardText: '原地耗 2 日清账，结 24 两工钱（内推厚给）', rumorBonus: false
    },
    {
      id: 'j_trust_bang_silver', source: '熟客专单 · 青牛镇镖行', issuer: '陈账房', key: 'bang', trustMin: 4,
      title: '镖行陈账房托押的私银短镖', node: 'caimen', deliverNode: 'caimen', nodeName: '彩霞山镖行分号', acceptNodes: ['qingniu', 'shenshou'],
      deliverOnly: true, need: [], rewardSilver: 25, cooldown: 18, limitDays: 40,
      desc: '陈账房信得过你的人品脚力，把一个相熟客商托带的密封私银小匣交给你随信押去彩霞山分号。不用你贴一分本钱，人到分号交验火漆印便领二十两五钱的丰厚脚钱。'.replace('二十两五钱', '二十五两'),
      rewardText: '送抵彩霞山分号领脚钱 25 两 + 顺道收一条风声', rumorBonus: true
    }
  ];

  function jobById(cid) { return JOBS.find(j => j.id === cid) || null; }
  function hasNeedItems(p, j) {
    return (j.need || []).every(n => cnt(p, n.id) >= n.count);
  }
  function canDeliverAtNode(S, j) {
    const p = me(S);
    const nodeOk = p.location === (j.deliverNode || j.node);
    if (!nodeOk) return { ok: false, msg: '需本人前往「' + j.nodeName + '」当面交付此差事（当前所在：' + ((FRX.Data.Nodes[p.location] || {}).name || '') + '）。' };
    if (S.day > S.guideData.activeJobs[j.id].dueDay) return { ok: false, msg: '这份委托已过了约定交付期限，主家已另请他人。' };
    if (!hasNeedItems(p, j)) {
      const miss = j.need.filter(n => cnt(p, n.id) < n.count).map(n => FRX.Data.Items[n.id].name + '缺 ' + (n.count - cnt(p, n.id)) + ' 份').join('、');
      return { ok: false, msg: '差事要的货还没备齐：' + miss + '。' };
    }
    return { ok: true };
  }

  function jobBoardView(S) {
    ensure(S);
    pruneExpiredJobs(S);
    const p = me(S), g = S.guideData;
    return JOBS.filter(j => !FRX.Engine.Homestead || FRX.Engine.Homestead.jobTrustUnlocked(S, j)).map(j => {
      const act = g.activeJobs[j.id];
      let status = 'open', statusText = '可接取', cdLeft = 0;
      if (act) {
        status = 'active';
        const chk = canDeliverAtNode(S, j);
        statusText = chk.ok ? '已可交付！' : '已接取 · 剩 ' + Math.max(0, Math.round(act.dueDay - S.day)) + ' 天期限';
      } else if ((g.cooldowns[j.id] || 0) > S.day) {
        status = 'cooldown'; cdLeft = Math.ceil(g.cooldowns[j.id] - S.day); statusText = '刚交过一批 · ' + cdLeft + ' 天后有新单';
      }
      const needText = j.need.length ? j.need.map(n => FRX.Data.Items[n.id].name + ' ×' + n.count + '（身上 ' + cnt(p, n.id) + '）').join('、') : (j.actionDays ? '原地做事耗 ' + j.actionDays + ' 日' : '跑一趟送达即可');
      const deliverHere = !act || canDeliverAtNode(S, j).ok || p.location === (j.deliverNode || j.node);
      const acceptHere = !j.acceptNodes || j.acceptNodes.includes(p.location);
      if (status === 'open' && !acceptHere) {
        const placeNames = (j.acceptNodes || []).map(n => (FRX.Data.Nodes[n] || {}).name || n).join('或');
        statusText = '需到' + placeNames + '接取';
      }
      return Object.assign({}, j, { status, statusText, cdLeft, needText, hasGoods: hasNeedItems(p, j), deliverHere, acceptHere, activeInfo: act || null });
    });
  }

  function acceptJob(S, cid) {
    ensure(S);
    pruneExpiredJobs(S);
    const p = me(S), j = jobById(cid), g = S.guideData;
    if (!j) return { ok: false, msg: '没有这份差事。' };
    if (p.dead) return { ok: false, msg: '人已不在，接不了差事。' };
    if (FRX.Engine.Homestead && !FRX.Engine.Homestead.jobTrustUnlocked(S, j)) return { ok: false, msg: '这份熟客专单暂未向你开放——先多替这位主家办几趟差事，把生意信誉处厚了再来问。' };
    if (g.activeJobs[cid]) return { ok: false, msg: '这份差事你已经接在手上了，先办完交货吧。' };
    if ((g.cooldowns[cid] || 0) > S.day) return { ok: false, msg: '主家这批单子才刚结清，过几日再来问。' };
    if (j.acceptNodes && !j.acceptNodes.includes(p.location)) {
      return { ok: false, msg: '这单差事要去「' + j.acceptNodes.map(n => FRX.Data.Nodes[n].name).join('、') + '」的发布处当面接取。' };
    }
    g.activeJobs[cid] = { acceptedDay: S.day, dueDay: S.day + j.limitDays };
    Sref().addLifeLog(S, p.uid, '接下了' + j.source + '的差事：「' + j.title + '」，约定 ' + j.limitDays + ' 日内到' + j.nodeName + '交付。');
    return { ok: true, msg: '已接下差事「' + j.title + '」！记得在 ' + j.limitDays + ' 天内到「' + j.nodeName + '」交付（随时可在指引/差事榜查看进度）。' };
  }

  function deliverJob(S, cid) {
    ensure(S);
    const p = me(S), j = jobById(cid), g = S.guideData;
    if (!j) return { ok: false, msg: '没有这份差事。' };
    if (!g.activeJobs[cid]) return { ok: false, msg: '你还没有接取这份差事（先在差事榜点击接取）。' };
    const chk = canDeliverAtNode(S, j);
    if (!chk.ok) return chk;
    // 前置扣钱或扣货（原子性：校验全部通过后再统一扣除）
    if (j.silverCost && p.silver < j.silverCost) return { ok: false, msg: '身上连 ' + j.silverCost + ' 两茶水钱都不够，先挣点盘缠再来。' };
    if (j.silverCost) p.silver = +(p.silver - j.silverCost).toFixed(1);
    (j.need || []).forEach(n => Sref().removeItem(p, n.id, n.count));
    if (j.actionDays) {
      FRX.Engine.Clock.advanceDays(S, j.actionDays, {});
      if (p.dead) { delete g.activeJobs[cid]; return { ok: true, msg: '差事途中出了变故……' }; }
    }
    const hmRes = FRX.Engine.Homestead ? FRX.Engine.Homestead.onJobDelivered(S, j, j.rewardSilver) : { bonusSilver: 0, msgExtra: '' };
    const totalGain = +(j.rewardSilver + (hmRes.bonusSilver || 0)).toFixed(1);
    p.silver = +(p.silver + totalGain).toFixed(1);
    delete g.activeJobs[cid];
    g.cooldowns[cid] = S.day + j.cooldown;
    g.doneCounts[cid] = (g.doneCounts[cid] || 0) + 1;

    if (j.id === 'j_sun_sanwu' || j.id === 'j_sun_huanglong') {
      const sun = S.people.npc_sun;
      if (sun && sun.rel) sun.rel.affinity = Math.min(100, (sun.rel.affinity || 0) + 3);
    }
    let extraMsg = '';
    if (j.rumorBonus && Actions()) {
      const pool = [
        { text: '茶棚行商说：野狼帮近几个月在南部各县招兵买马、囤积粮草，只怕迟早要和七玄门见真章。', truth: true },
        { text: '跑堂的小道消息：越国修仙门派共七家，若有古传「升仙令」，比去升仙大会拿命搏名额体面得多。', truth: true },
        { text: '卖菜大娘神秘兮兮地说：神手谷后山的石头缝里夜里会长黄金，谁捡到谁就发大财。', truth: false },
        { text: '过路货郎嘀咕：嘉元城墨府最近门外生得很，严夫人悬赏找能人异士对付一个叫欧阳飞天的厉害角色。', truth: true },
        { text: '走方郎中吹嘘：他自己配的壮骨散吃了能三天连破三个炼气境界，分文不要就能传给有缘人。', truth: false },
        { text: '老茶客抿着嘴说：修仙者杀人夺宝不必非亲自动手，借刀杀人和借势才是聪明人。', truth: true }
      ];
      const picks = [];
      const used = {};
      const want = j.intelOnly ? 2 : 1;
      let guard = 0;
      while (picks.length < want && guard++ < 30) {
        const idx = Math.floor(FRX.Engine.rng.rand(S) * pool.length);
        if (used[idx]) continue;
        used[idx] = true; picks.push(pool[idx]);
      }
      picks.forEach(item => Actions().pushRumorToPlayer(S, item.text, item.truth, '差事耳报'));
      extraMsg = j.intelOnly
        ? '你借机多方攀谈，顺道把 ' + picks.length + ' 条江湖风声记进了《听闻录》（真假需自己斟酌）。'
        : '顺道还收下了 1 条风声（已记入《听闻录》）。';
    }
    const msg = '「' + j.title + '」顺利交割！到手赏银 ' + totalGain + ' 两（净得 ' + (totalGain - (j.silverCost || 0)).toFixed(1) + ' 两）。' + extraMsg + (hmRes.msgExtra || '');
    Sref().addLifeLog(S, p.uid, '办完了「' + j.title + '」差事，领了 ' + totalGain + ' 两赏钱。');
    return { ok: true, msg };
  }

  function dropJob(S, cid) {
    ensure(S);
    if (!S.guideData.activeJobs[cid]) return { ok: false, msg: '你手上没有这份差事。' };
    delete S.guideData.activeJobs[cid];
    S.guideData.cooldowns[cid] = S.day + 5;
    return { ok: true, msg: '你向主家赔了句不是，推掉了这份差事（五日后再接）。' };
  }

  // ==================== 功能引入卡与「生计手艺百科」纯数据 ====================
  // 每个功能讲清四件事：是什么 → 三步怎么点 → 投入产出收益账 → 新手最容易白吃亏的坑
  const FEATURE_GUIDES = {
    farm: {
      key: 'farm', title: '百草园药田 · 你赖以为生的手艺', icon: '田',
      sub: '为什么种药？种出来交给谁？我自己又能落下什么？',
      what: '这是墨大夫交给你打理的口粮田，也是你在这个世界的第一份产业。田里长出药材后，你有两条出路：交公账换赏银与师父放心，或者留给自己炼丹换真元修为。',
      steps: [
        '点开药田后，先看每畦上面的「水分」与「药龄」：水分低就点「浇水（水分+35）」，浇水不要钱。',
        '苗子长到成熟期（如三乌草一年、黄龙草一年半）后，点这一畦的「收获」把药材收进背包。',
        '想快人一步：在选中某一畦灵药后，用「纯滴绿液」催出百年药龄，再去药庐把百年药炼成丹。'
      ],
      ledger: '投进去的是浇水工夫（0 两银）和偶尔几滴小绿瓶绿液 → 交 1 株寻常药材给墨大夫得 6 两赏钱与药理经验；2 株百年灵药开一炉丹可得数粒黄龙丹/金髓丸（服一粒真元暴涨几十上百点）。',
      pitfall: '不要动不动撒肥（尤其丹渣肥连施 3 次容易烧根枯苗）；也别把催出来的百年好药全交公账或贱卖，留给炼丹才最值！',
      act: 'open_farm', actLabel: '前往百草园药田'
    },
    cultivate: {
      key: 'cultivate', title: '药庐静修与炼丹 · 把本事长在自己身上', icon: '功',
      sub: '打坐怎么涨修为？丹药有什么用？炼丹又该备什么？',
      what: '在这里你可以闭目打坐吐纳提升《长春功》修为（真元），也可以开丹炉把灵草炼成丹药，攒够真元后冲击功法下一层。',
      steps: [
        '顶部看「真元修为积累」：炼气三层升四层满额约需 460 点（按钮到 85% 即约 391 点可尝试冲关）。',
        '想纯苦修就点「静修七日」（0 花费，慢慢涨真元）；想快就服丹后在「闭关自动服用丹药」选丹，或点「丹药服用」直接服。',
        '炼丹需配方上的灵药各 2 株且达到年份门槛，点「开炉炼一炉」耗 2 日得丹药（并附赠肥田的丹渣肥）。'
      ],
      ledger: '纯打坐：7 日换少量真元（0 银钱、0 丹毒）｜炼丹+服丹：药材原料换大量真元（服一颗黄龙丹初期能涨好几十点真元），真元满后冲关成功升一层、寿元也随之增长。',
      pitfall: '丹药不能当饭吃——连服同一种丹会产生「耐受度」（药效越来越低）：炼气第 9 层起药效降到约三成半，第 11 层起黄龙丹、金髓丸这类低阶丹彻底失效、吃了只留丹渣！丹毒超 60 会让药效再打约八折、冲关率略降，但不直接伤经脉。四灵根想冲高层，务必在丹药还有效的层数把丹力用足。',
      canonNote: '原著里韩立四灵根资质差，最早也是靠小绿瓶催灵草炼丹硬堆真元，但药力抗性与丹毒始终限制着他——所以他在血色禁地前拼命冲层，越是接近十层越不敢浪费一颗丹。',
      act: 'open_cultivate', actLabel: '前往药庐修炼炼丹'
    },
    moVisit: {
      key: 'moVisit', title: '师徒相处之道 · 请安、交账与把脉搏', icon: '师',
      sub: '墨大夫既是你的恩师，也是神手谷的规矩本身',
      what: '进门请安陪师父说话、把药田收成交公账、求师父把脉搏授口诀——这些是神手谷弟子的日常本分，也是你与墨居仁维系师徒关系的正道。',
      steps: [
        '手头有药材时点「把近日收好的药材挑出一株，呈给师父交百草园公账」：系统自动替你挑包里年份最低的一株交上去。',
        '隔 12 日左右点「恭请师父搭脉考校功课」：师父会给你讲解行气口诀（涨真元还不加丹毒），心情好时赏你丹药或碎银。',
        '平时也可点「跟他聊聊家常」（涨师徒好感、花 1 日），离开时选「告辞」返回，不另耗时间。'
      ],
      ledger: '交一株寻常药（3 日冷却）→ 6 两赏钱 + 药理熟练 +2 + 师父放心（疑心降）；请师父搭脉（12 日冷却）→ 白得 26 点纯净真元（无丹毒）+ 好感 +6，24 日周期再得黄龙丹 1 粒或碎银 4 两。',
      pitfall: '若是把五六十年的老药王呈上去，师父赏你 14 两的同时也会眼红心热、多盘问两句——好药尽量自己偷偷炼了吃；而你若是三天两头往外跑不露面，师父也会纳闷。',
      act: 'talk_mo', actLabel: '去后屋给师父请安'
    },
    shop: {
      key: 'shop', title: '青牛镇商铺 · 银钱换资源，灵药换盘缠', icon: '商',
      sub: '药铺买种子丹药，铁匠铺买暗器保命，杂货行补日用',
      what: '青牛镇是神手谷山脚下的凡俗市镇。回春堂孙药师柜上能买药材种子、丹药和试灵的「引气散」；铁匠暗器铺能买短刃、铁莲子和乌头粉等防身物件。',
      steps: [
        '在神手谷场景点「去青牛镇」或通过舆图赶路到青牛镇（跨地域要耗几天脚程，留足盘缠）。',
        '进药铺点「买下」添置需要的种子、丹药或引气散；想倒腾药材赚钱就在下半栏卖背包里的存货。',
        '买种子后回到药田「补种下种」——手里有种子、田里有空畦，才能把聚宝盆转起来。'
      ],
      ledger: '花银钱买种子/丹药（贵，但救急）→ 种子种进田里能反复收成；卖给药铺多余药材可快速回笼银钱（百斤粮不如一两银，百年灵药千金难求）。',
      pitfall: '赶路是有时间成本的！别为了买一包种子在神手谷和青牛镇之间来回空跑——出门前先在药田看一眼哪几畦快收了、缺什么种子，一趟办齐。',
      act: 'shop_pharmacy', actLabel: '前往回春堂药铺'
    },
    jobs: {
      key: 'jobs', title: '差事榜 · 用跑腿与手艺挣江湖盘缠', icon: '差',
      sub: '尤其适合你身无分文、或想走出神手谷见世面的时候',
      what: '宗门外院、坊市药商和茶棚商户会张贴委托（送药、采药、护院、跑腿等）。你接下活计后在限期内把要求的货物送到指定地点，就能领赏银或顺手听来江湖风声。',
      steps: [
        '先看差事卡上的「要求」（缺什么物品/要多少银钱）、「交付地点」与「限期天数」再点接取。',
        '接了之后按指引去筹备货物或赶去交付地点（有的就在本地，有的要跑邻镇）。',
        '货到齐且人在交付点时，点「交付领赏」当场结算；来不及可以主动「放弃」以免误了名声。'
      ],
      ledger: '投入跑腿脚程与一两日工夫、或采几味普通草药 → 换十几到几十两赏银、门中人情与江湖信息。对自创出身穷苦的弟子来说，这是最稳的第一桶金。',
      pitfall: '宁缺毋滥，别一口气接七八张远单——每张差事都在现实世界时钟里倒计时，超期未交不但领不到钱，还白白搭上筹备的时间。',
      act: 'open_jobs', actLabel: '去差事榜看看活计'
    },
    martial: {
      key: 'martial', title: '武艺外功 · 拳脚刀剑与轻功身法', icon: '武',
      sub: '修仙法术之外的第二条命：为什么低阶修士也要练凡人武艺？',
      what: '在「修炼」面板顶部切到「武艺外功」页签，可以学武、演练招式、精进轻功身法。《长春功》前三层的真元不能当内家真气运劲外放，而低阶修仙者肉身仍是凡胎——学几门好拳脚与轻功，哪怕法力耗尽、符箓用光，照样能贴身搏命！',
      steps: [
        '还没会武艺？在「求学门路」花 4 两银学「外门拳脚」、花 6 两银学横练硬功「象甲功」（涨气血上限与减伤）。',
        '已会的武艺点「当日演武」（耗 1 日与体力）涨熟练度升级；体力靠每天睡觉自然恢复，耗尽后去「过 1 日」休息即可。',
        '想求更高深的功夫？去找厉飞雨替他配止痛散缓解练功剧痛，用止痛散药份人情换他私授七绝堂《狂蟒劲》《缠丝手》，深交后还能求他偷出《眨眼剑法》与《罗烟步》剑谱！'
      ],
      ledger: '投入：草药或几两银学费、每日体力 → 收获：近身物理伤害、暴击率（眨眼剑法）、近战闪避率与逃跑率（罗烟步）、气血与抗打击（象甲功）。炼气五层后「过目不忘」习武经验翻倍！',
      pitfall: '狂蟒劲离了内家真气使不出发力（威力减半），它的位置留给内家武人最合适；《眨眼剑法》正好相反——忌讳内家真气、偏爱五感过人，莫把两类功夫逻辑弄混。',
      act: 'open_martial', actLabel: '前往武艺外功面板'
    },
    intel: {
      key: 'intel', title: '情报识海与《听闻录》 · 听风辨路', icon: '闻',
      sub: '江湖上的风言风语不会自己长着标签：识海替你收着，真假由你自己断',
      what: '听见的风声会存进「识海 · 听闻录」（右上角「识海」小印或左栏常驻入口）。系统绝不说哪句是真是假，也不会因为听了消息就给你派任务；你看着不顺耳就标「疑」或「假」，觉得靠谱就去舆图看一眼。',
      steps: [
        '在神手谷或山门里想听消息？点旁支「在谷中找同门打听风声」（耗 1 日）或打开《听闻录》点「就地找人聊聊」，药童阿桑、送药脚夫会跟你说谷里谷外的动静。',
        '每条风声都标了信源（谁说的、隔了几道手、这人品性爱不爱吹牛）。同一件事若从不同人嘴里听到好几回，比只听一个大嘴巴吹靠谱得多。',
        '觉得某条风声指的地方值得跑一趟？点该条下方的「在舆图标一笔」，山河舆图上就会多一颗淡墨色小圆点（只是你的私人记号，不是精确坐标），想撤随时点「抹掉墨点」。'
      ],
      ledger: '投入：每次就地打听耗 1 日（茶棚喝茶另花二十文）→ 收获：升仙令、墨府动向、七玄门与野狼帮摩擦、仙苗选拔等线索，自己决定要不要花脚力去核实。',
      pitfall: '《听闻录》里的风声有真有假，标了「信」也不会自动变成正确答案；过期旧闻只会标「已是旧闻」，不会反过来扣你属性。',
      act: 'open_journal_rumor', actLabel: '打开识海《听闻录》'
    },
    bottle: {
      key: 'bottle', title: '随身小绿瓶 · 瓶中玄机探索', icon: '瓶',
      sub: '那只四年前捡来、一直打不开的小绿瓶，到底藏着什么秘密？',
      what: '这是你十岁入谷时捡到的神秘小绿瓶。它的秘密不会写在脸上，需要你在「小绿瓶」抽屉里一步步亲手观察与试验。',
      steps: ['在背包或药田顶部点「拿出小瓶细究」，先试试把它在晴夜放到屋外空地观察。', '按提示一步步验证瓶子里出现的东西是什么、能不能用。', '探明用途后，这里会记录完整的用法心得与铁律。'],
      ledger: '探索阶段投入的只有几两碎银、几天工夫与好奇心；一旦探明天地造物的秘密，它对你往后的修行与活命价值无可估量。',
      pitfall: '未知之物别贸然往自己嘴里送，也别随便跟外人（包括师父）提起你有一只奇怪的瓶子。',
      act: 'open_bottle', actLabel: '去细究小绿瓶'
    },
    bag: {
      key: 'bag', title: '行藏背包 · 你的身家性命都在这袖子里', icon: '囊',
      sub: '丹药在这里吃、书卷在这里读、银票信物在这里验',
      what: '背包按「丹药、药材种子、兵刃毒物、法器符箓、信物书卷」分类存放你捡到、分到、买到的所有东西。战斗中用的药和平时吃的丹都在背包操作。',
      steps: [
        '想服药增修为：切到「丹药」页签，找到黄龙丹/金髓丸点服用按钮（在药庐修炼面板也能服）。',
        '拿到师父的医书、丹方残卷或神秘信件：切到「信物书卷」细读——有些线索直接藏在字里行间。',
        '平时多看一眼底部/顶栏的银钱数，出门去镇上前确保盘缠够，别空手求人。'
      ],
      ledger: '翻看背包不耗时、零成本 → 能随时掌握自己有几张底牌（丹药、武器、毒药、信物），避免临到关头才发现东西早吃光了或放忘了。',
      pitfall: '杂丹劣药或来路不明的古怪药丸（比如气味辛腥刺鼻的）别乱往嘴里塞——这世界里很多药吃错了不是拉肚子那么简单。',
      act: 'open_bag', actLabel: '打开我的背包'
    },
    people: {
      key: 'people', title: '登门照面 · 每个人都有自己的故事与消息', icon: '友',
      sub: '墨大夫、厉飞雨、阿桑、孙药师……他们不是站着不动的木桩',
      what: '「左近人物」列出此刻与你同在一地、可以去登门拜访的人。每个人有自己的性情、日程与心里话：跟他们聊家常、帮小忙，能换来情报、好感、门路或提携。',
      steps: [
        '打开「左近人物」，点一位你想拜访的人进入对话（戏台会演出你们见面的场景）。',
        '挑灰色或朱砂描边的对话选项回应：上面会标清这次选择大概要花多久、大概得到什么。',
        '聊完点「告辞」（或等他说完）返回地图——对话中的日常选择会过一日，世界也在同步往前走。'
      ],
      ledger: '花 1 日登门叙话 → 比如厉飞雨能跟你掏心窝子，阿桑知道谷里稀奇古怪的传闻，孙药师能教你辨药种田（药理性与农事经验实打实提升），墨大夫给你传功赏药。',
      pitfall: '求人办事看交情：好感太低时别人会跟你打官腔。请人帮忙、套问隐私前先投其所好或帮着跑两趟腿；至于哪种关心是真的、哪种是另有所图，得靠你自己分辨。',
      act: 'nearby_people', actLabel: '去看看左近有哪些熟人'
    },
    sect_overview: {
      key: 'sect_overview', title: '执事殿差事与同门交游 · 仙门安身第一课', icon: '职',
      sub: '月例、轮值贡献、告示风声，以及画符同门于坤',
      what: '这里是黄枫谷弟子的钱粮与门规中枢：领每回月例、接轮值差事赚贡献、用贡献折兑灵石，也能看到叶老者的配额风波等门内人情账。页内下方还有擅长画符的同门于坤可结交论道。',
      steps: [
        '先点「领本月月例」（30 天一回，1 日办完）或轮值差事攒贡献，把每月进账固定下来。',
        '灵石紧时看看「贡献折兑」把贡献换成灵石，灵石宽裕则留着贡献报名血色禁地替补或租地火。',
        '往下翻到「同门交游 · 于坤」：点「与于坤论道叙话」涨交情听内情，点「在于坤指点下成批制符」亲手画一批火弹符与金刚符（3 灵石、1 日）。'
      ],
      ledger: '月例每次 1～2 灵石 + 2～5 贡献（30 日一回）｜轮值 3 日换贡献 +4｜于坤制符 3 灵石换火弹符 3～4 张 + 金刚符 2 张（背包有金竺笔时火弹符额外 +1）。',
      pitfall: '贡献别全换成灵石花光——血色禁地低于十层想走贡献替补时，没贡献连递补资格都摸不着。',
      canonNote: '原著里韩立入黄枫谷后最先悟透的就是「门内份例养不肥人，贡献与人情才是门内的硬通货」；他和于坤、宋蒙等同门往来，既换来画符指点，也换来宗门内外的关键消息。',
      act: 'open_sect_life', actLabel: '打开执事殿差事'
    },
    sect_yuelu: {
      key: 'sect_yuelu', title: '岳麓殿地火炼丹 · 把丹力用在刀刃上', icon: '丹',
      sub: '租地火成丹率更高、自炼筑基丹与丹力失效期限',
      what: '岳麓殿有地肺之火可租：租来火候炼丹，成丹率比凡火高出一截；也是你日后私下自炼筑基丹（集齐三味主药）的正经场所。',
      steps: [
        '先看自己是否够贡献或灵石租用地火室（4 灵石或 8 贡献可租三炉火候），再开炉选丹方炼制。',
        '炼出的黄龙丹、金髓丸在「药庐修炼 / 丹药服用」服下涨真元，或在筑基丹足够时走服丹闭死关。',
        '自炼筑基丹前，先去「血色禁地」或背包确认三味主药凑齐，开炉前看清成丹提示。'
      ],
      ledger: '地火室 4 灵石或 8 贡献租三炉 → 炼丹成丹率 +12%、每炉 2 日｜一炉黄龙丹耗三乌草×2 与黄龙草×2（炼气期）换一批真元丹。',
      pitfall: '炼丹别只盯地火折扣不看丹力期限：连服有耐受，第 9 层起黄龙丹药力降到约三成半，第 11 层起彻底失效！丹毒超 60 只是药效约减两成、冲关略降，不伤经脉。',
      canonNote: '原著里韩立正是看明白了「低阶丹药越往后越不顶用」，才在炼气中期拼命炼丹冲层，把省下来的年月换成去血色禁地搏命的本钱。',
      act: 'open_yuelu', actLabel: '打开岳麓殿地火炼丹'
    },
    sect_baiyao: {
      key: 'sect_baiyao', title: '百药园灵田 · 仙门里的第一亩私产', icon: '田',
      sub: '当药徒领田、交园例换贡献，留足自炼药',
      what: '成为黄枫谷药徒后分到百药园灵田。在这里种灵草、交园例给马园主换贡献与好感，多余的成熟灵草自己留下开炉炼丹。',
      steps: [
        '若还没当药徒，先在执事殿或此处申请入百药园当差，领取你的灵田与种子。',
        '种下灵草后按时浇水护田，成熟后收割；注意马园主的园例期限，交公只挑普通年份药。',
        '把留下的足年好药带去岳麓殿炼丹——自种自炼比去坊市买成品丹省一大截灵石。'
      ],
      ledger: '灵籽约 2 灵石一包 → 种到药龄成熟，一株交公换贡献好感，余下的炼丹（省去买成丹的灵石溢价）。',
      pitfall: '园例交不齐会扣贡献或惹马园主不快；但也别把超年份好药全傻乎乎交公——那是你自己的丹本。',
      canonNote: '原著里百药园是韩立仙门生涯的福地：既让他在炼丹上有了稳定灵草来源，也让他避开门内争斗、安心种田冲层。',
      act: 'open_baiyao', actLabel: '打开百药园灵田'
    },
    sect_wanbao: {
      key: 'sect_wanbao', title: '万宝楼易宝 · 黄枫谷里的灵石与底牌买卖', icon: '宝',
      sub: '法器符箓、金光砖符宝、灵籽与行市',
      what: '黄枫谷内的修士商铺：货架上卖火弹符、护身法器、灵草灵籽等硬货，柜台深处还有以物易物的重宝单子。',
      steps: [
        '先逛灵石货架看现价，缺防身符就买火弹符、金刚符之类的即战力。',
        '有富余灵石或想求重宝时看下方换宝单：比如「金光砖」符宝需拿两株千年灵药来换，没凑齐前别惦记。',
        '想出货换灵石可在收购区出售你种多了或炼多了的存货，先看回收折价再点卖。'
      ],
      ledger: '一炉自炼丹的药本（自种田只需种子与工夫）→ 在坊市买现成丹要付出灵石溢价；把好灵草留给自己炼丹、次药卖出，账最划算。',
      pitfall: '坊市货架不是慈善柜：低买高卖靠眼力，别在缺钱时把以后炼筑基丹的底牌当掉。',
      canonNote: '原著里韩立早期在坊市换宝极谨慎——好货从不一次亮完，防的就是「财露白」三个字。',
      act: 'open_wanbao', actLabel: '打开万宝楼易宝'
    },
    sect_wild: {
      key: 'sect_wild', title: '谷外归途山林 · 机缘与杀机同路', icon: '山',
      sub: '低阶历练、山泽搜药与越级风险红线',
      what: '黄枫谷外的山林荒道：能采到野生灵草、遇上散修或小股妖兽，也可能撞见你眼下根本惹不起的门内风波。',
      steps: [
        '出发前先看自己修为：炼气五、六层时来这里要以采药、探听为主，别见人就动手。',
        '备好至少数张火弹符与回气丹药再进林子；看地形描述有异动就先绕开。',
        '若是为特定风波而来（如留意到某位同门神色不对、身上戾气重），掂量完实力再决定跟不跟。'
      ],
      ledger: '一趟山路往返耗数日到数十日（御器更快但须境界与法器）｜采得野生灵草可省药本，赌错对手则可能重伤丢命。',
      pitfall: '不是每个「同门」都能叫师兄——炼气期撞见心狠手辣的老鸟或跨阶杀局，多停一息都可能送命。打不过就跑，背包里的东西没人抢得走命值钱。',
      canonNote: '原著里韩立在这条路上吃过大苦头也见过人心险恶——他后来行事越发谨慎，正是因为明白「好奇心和贪念是低阶修士最快的死法」。',
      act: 'open_sect_wild', actLabel: '打开谷外归途山林'
    },
    sect_blood: {
      key: 'sect_blood', title: '血色禁地 · 一生一次的封门前生死场', icon: '禁',
      sub: '三路名额、正额十层门槛、闭禁后封门六十年',
      what: '上古禁地五年衰弱五日，各派炼气修士入内采筑基主药。但本届五日期满闭禁之后，七派将联手封门恢复灵气六十年——也就是说，这是你此生唯一一次入禁机会（下次开禁时你早已超龄）。',
      steps: [
        '先看自己是否报名：炼气十层以上可直接走门内正额；不足十层可花贡献争替补，但有被人顶下的风险；散修可花灵石买引荐。',
        '入禁前备齐保命符箓、丹药与解药——禁地里同门未必比妖兽仁慈，夺药劫杀是常态。',
        '出禁时采得的主药可全交门内换大功兑筑基丹，也可用特定裹藏手法冒险私留一部分去岳麓殿自炼。'
      ],
      ledger: '入禁采齐三味主药并活着出禁 → 换得炼制数粒筑基丹的本钱｜炼气 13 层连服 8 粒筑基丹成算约六成七，单服 1 粒只有一成上下。',
      pitfall: '三条红线记死：① 只准炼气入，筑基后想进也进不去；② 本届错过封门六十年，别想着「等下一届」；③ 出禁私留主药有被查抄的风险，交差与私藏要算清自己的风险承受力。',
      canonNote: '原著里韩立本不是爱逞英雄的人，可四灵根让他别无选择——不进禁地就一辈子卡在炼气期，于是他硬生生在五天的死人堆里杀出一条筑基路来。（禁地深层奇遇随亲历揭晓，此处不提前剧透。）',
      act: 's2_blood_open', actLabel: '打开血色禁地卷宗'
    },
    sect_tianxing: {
      key: 'sect_tianxing', title: '天星宗坊市与秘店 · 炼器、傀儡与残阵的大码头', icon: '器',
      sub: '秘店残阵、炼器长街货架、林少主傀儡局与二十日玉简死线',
      what: '元武国天星宗地界的大坊市：秘店里拍卖珍稀古物（含残缺的颠倒五行阵），炼器长街货架卖傀儡兽、定神符、铁精等硬货；外街茶摊还牵着千竹教傀儡传承的一桩风波。',
      steps: [
        '在「秘店」关注残缺颠倒五行阵：灵石够可直接出手（或千年灵草换），灵石不够可看「炼器长街」齐氏铺子的五年之约改阵路。',
        '去炼器长街备战斗货：买「傀儡兽」可作护卫与出战臂助（每只出战耗 2 灵石、磨损耐久）；准备闯傀儡局前务必买至少 1 张「定神符」护住神识不被摄魂。',
        '若已了结林少主一战且拿到了《大衍决》玉简：回到上方「参研分神御傀法门」花 8 日参悟入门，即可提高驱傀上限、温习增神识。'
      ],
      ledger: '傀儡兽 18 灵石一只、定神符 9 灵石一张、铁精按块卖｜驱傀出战每具耗灵石 2 块并折耐久｜未学《大衍决》前精细驱傀上限仅 1 具，学后随神识提升（神识 44 可同驭 3 具）。',
      pitfall: '千竹教局最狠的一坑在「反杀之后」：设局者死后玉简缝在贴身玄铁暗袋里，二十日之内必须回天星宗搜出，拖过二十日玉简永久磨灭！别把战利品只当成明面那个腰包。',
      canonNote: '原著里韩立破千竹教夺舍局后，因没在二十日内取回暗袋玉简就会永远错过《大衍决》——这一劫教会他：杀人夺宝若不搜净、不辨货，等于白拼命。',
      act: 's3_tianxing_open', actLabel: '打开天星宗与秘店'
    },
    sect_estate: {
      key: 'sect_estate', title: '灵眼之泉洞府与阵法 · 你的修行根据地', icon: '府',
      sub: '洞府开辟、灵眼闭关、私田催药与护洞大阵',
      what: '筑基修士的私人洞府：灵眼泉眼供你灵气充沛地闭关冲关，私田可种灵草（如紫桂老桩）自用或换重宝，洞府阵基用来布设护洞大阵。',
      steps: [
        '尚未开府时选开辟路子：宗门弟子可走师门孝敬路子领泉地帖，或自购泉地；开辟需耗 7 日。',
        '开府后在「洞府大阵」区布设你背包里已有的阵具（如残缺的颠倒五行阵）——人必须在洞府地界操作，光把阵旗收在背包里毫无防护效果。',
        '开辟洞府私田种灵草、在灵眼修炼室闭关；若想补齐改良大阵，去天星宗「齐氏五年之约」办事。'
      ],
      ledger: '开辟耗 7 日 + 地帖（或灵石购地）｜灵眼闭关灵气远胜寻常静室，冲筑基中期瓶颈事半功倍｜紫桂老桩种下后逐年长药龄，千年可换重宝。',
      pitfall: '「护洞大阵」是守家护田的防御工事，不是野外随手扔出去困敌杀人的法宝——斗法时别指望背包里没布的阵旗救场；野外遇到迷魂阵靠的是识破阵门走位绕开。',
      canonNote: '原著里韩立的阵法启蒙与成长分两条线：一条是洞府护阵与秘店残阵（用灵草换齐云霄改阵），另一条是对困阵、迷阵的眼力——光买阵旗不懂布在何处，照样护不住家。',
      act: 's3_cave_open', actLabel: '打开灵眼之泉洞府'
    },
    sect_yanling: {
      key: 'sect_yanling', title: '燕翎堡夺宝大会 · 越国世家的盛筵', icon: '燕',
      sub: '赴会同行、演武切磋、坊市淘宝与人心暗流',
      what: '燕家堡举办的夺宝大会，七派与各方散修云集。这里能看人斗法、上台切磋、在坊市淘换物件，也是观察越国修仙界人情冷暖的大窗口。',
      steps: [
        '赴会前先确认日子：距离开筵尚早时可赶路或静候，别在半路把盘缠和时日耗空。',
        '到堡后可去演武坪量力挑战或观礼，赢了有名声与彩头，输了也伤身，掂量实力上台。',
        '逛堡内坊市时把好钢用在刀刃上；盛会期间若察觉各处风声不对，优先保住退路。'
      ],
      ledger: '赴会路途按舆图耗时｜演武比试一生只能取一次头彩｜坊市交易随市价浮动，别为一时意气哄抬价格。',
      pitfall: '大世家办盛会，台面越光鲜，越别随便押宝站队；不认识的酒肉朋友递来的「机缘」，多半标好了你看不见的价码。',
      canonNote: '原著里的这一课：燕家堡夺宝大会看似世家风光、各派云集，台面下却藏着不可明言的杀机。韩立在这里学到的第一条生存术是「盛筵越热闹，越要留一分清醒」——别把所有底牌在擂台上抖干净，也别在陌生地界贪杯滞留。（后续变故亲历后再细说，不提前剧透。）',
      act: 'open_sect_tab_yanling', actLabel: '打开燕翎堡夺宝大会'
    },
    sect_s4war: {
      key: 'sect_s4war', title: '燕家变局、血祭突围与灵矿风波 · 乱世保命帖', icon: '乱',
      sub: '大乱当前先活命、恩怨清算与战后去向',
      what: '当燕家堡局势骤变、血祭或周边冲突爆发时，这里汇总你在乱局中的处境、脱身路径与后续灵矿相关动向。',
      steps: [
        '先看当前横幅与自身状态：人是否在险地之内、伤势几何、随行同盟还剩谁，再决定动手、智取还是立刻遁走。',
        '抉择按钮写明了耗时与凶险等级：重伤或法力枯竭时优先选稳妥脱身路线，别为一件战利品硬拼到底。',
        '脱身后按指引休整、盘点得失，再关注灵矿方向是否值得出手——仙途长着，留得青山在。'
      ],
      ledger: '突围可能付出灵符、丹药、气血甚至受伤的代价 → 换回的是修士最值钱的东西：一条命和继续修行的年月。',
      pitfall: '越是在「大好机缘就在眼前」的关口，越要问自己一句「凭什么轮到我」——乱局里贪心多半比穷更致命。',
      canonNote: '原著燕家血祭一段，把「修仙界的师门情分与世家盟约原来可以一夜翻脸」血淋淋摆在韩立面前。他之所以能走到最后，正是因为每一次都不把性命寄托在别人的承诺上。',
      act: 'open_sect_tab_s4war', actLabel: '打开变局与灵矿页'
    }
  };

  // ==================== 前情提要小册文案（按开局身份区分） ====================
  const ORIGIN_PAGES = {
hanli: [
      {
        era: '越历六十年前后 · 十岁离家（原著第 1~2 章）',
        title: '十岁离乡，皮袋底的小绿瓶',
        paras: [
          '你小名「二愣子」，生在越国建州青牛镇郊外五里沟最穷的一户农家，上面有两个哥哥、一个姐姐。十岁这年，在七玄门产业酒楼当差、刚成为外门弟子的三叔回乡——七玄门五年一次招内门弟子，三叔刚有了推举七至十二岁孩童的资格，下个月便开试炼。爹娘舍不得，你却铁了心要去：家里实在太穷了，你想进大山里的门派站稳脚跟，多挣些银子捎回来，让爹娘兄妹不再挨饿。',
          '临上路那天，娘往你怀里塞了干粮和几枚铜钱，把一个亲手缝的青布平安符系在你颈上，反复叮嘱「跟着三叔，别逞强」。三叔拍着你瘦窄的肩膀说，七玄门在镜州、建州一带是响当当的武林大派，寻常人想进还进不来。你把平安符贴身收好——那是此后许多年里，你身上最暖的一件东西。'
        ],
        note: '原著考据：韩立小名二愣子，十岁由在七玄门产业当差的三叔引荐参选（招收七至十二岁），初衷是贫寒农家孩子想多挣银子补贴家里。'
      },
      {
        era: '十岁 · 炼骨崖试炼与墨大夫挑人（原著第 4~7 章）',
        title: '落选者的出路',
        paras: [
          '炼骨崖登山试炼，富家少年舞岩头一个登顶，还回头冷嘲热讽。你和一起应选的少年张铁拼了命往上爬，终究没能赶在正午前到顶。可你们咬牙死撑到山腰的模样被岳堂主看在眼里——岳堂主破例将你和张铁收为记名弟子，先留在门内跟几位教习习武打根基，半年后再考校：合格者入内门，不合格送去外门。',
          '张均、吴铭瑞两位师兄领你们下山时，迎面遇上了门内极受敬重的供奉墨大夫——老人六十余岁、高瘦焦黄、白发披肩，一路咳个不停，却连岳堂主都对他恭恭敬敬。墨大夫打量你们一番，开口道：「我现在人手不够，还缺一名炼药童子和一名采药弟子，这两人跟我走吧。」就这样，你和张铁一起被带进了七玄门最神秘的药庐山谷——神手谷。',
          '入谷第一晚，是张铁给你递来两个热馒头：「快吃点东西吧，吃完晚饭要去见墨老那。」你捧着热馒头心头一暖，脱口喊了他一声「张哥」。夜里墨大夫立规矩：他教你们采药、炼药和救人的医术，但「决不会教你们武功」，只授一套修身养性的无名口诀；半年后只考这套口诀，练不出名堂照样赶去外门。'
        ],
        note: '原著考据：二人并未落选直接跟墨走，而是先被岳堂主收为记名弟子，途中被墨大夫以「缺一名炼药童子、一名采药弟子」挑走；馒头之交与「教医药不教武功、半年只考口诀」皆出自原文。'
      },
      {
        era: '十岁至十四岁半 · 神手谷岁月（原著第 7~15 章）',
        title: '神手谷四年半：兄弟、月银与旧瓶',
        paras: [
          '你拼死练那套无名口诀，最初图的只是内门弟子的好待遇——能多领月银，托人捎回五里沟给爹娘改善日子。半年后你真在体内练出一丝微凉内息，被墨大夫大喜收为正式亲传弟子，还有一句话你记到了今天：「每把这口诀修炼提高一层，我就把每月该发给你的银子，再提高一倍。」同一屋檐下，张铁口诀却毫无反应，墨大夫看过他根骨后让他改修外门横练硬功《象甲功》，从此泡苦药汁、挨木棒淬骨，常对着你羡慕「你这功夫只要坐着念经就行」。',
          '一个心细沉默，一个憨厚肯吃苦，出身相近脾气相投，你们成了无话不说的好兄弟。可就在两年前（你约十二岁时），张铁刚练成《象甲功》第三层，忽然留下一封「要去江湖闯荡」的告辞信，人就没了踪影。满门轩然大波，多亏墨大夫出面求情，才没连累推荐他的三叔和家里人。你为此难过了好几天，心里隐隐觉得不太对，末了也只能安慰自己：兴许是张哥怕练第四层太苦，偷偷下山闯江湖去了吧……',
          '这四年半，墨大夫待你极好：独门花岗岩石室、汤药灵草几乎倾尽家底供你用，医术也手把手倾囊相授。只是近两年他咳嗽更重了，对你的口诀进境问得格外勤——你的无名口诀涨到第三层便像进了窄胡同，已年余少有长进，墨大夫念叨着外头珍稀药材被你用得所剩无几，正打算下山寻药。十岁那年你去寻张铁的路上踢开落叶，捡到一只刻着叶纹的青绿小瓶，敲砸都弄不开，后来一门心思闭关，把它塞进平安符皮袋底，一忘就是四年。'
        ],
        note: '原著考据：「每高一层月银翻倍」、张铁修《象甲功》后与韩立的情分、两年前留书失踪且墨大夫求情免连累三叔、口诀三层停滞与墨大夫欲下山寻药，均见原著第 8~15 章。张铁下落真相此刻角色不知，绝不提前揭破。'
      },
      {
        era: '越历六十四年秋 · 开局当下',
        title: '十四岁半：从八天摸熟神手谷开始',
        paras: [
          '十四岁半的你，长成了皮肤黝黑、沉默坚毅的少年。外人只当神手谷有个医术还行的韩医徒，你自己也把日子过得很收着：照看百草园的药苗、按时给师父交药账请安、在药庐蒲团上一坐就是大半天。师父待你有衣食授业之恩，你知恩；穷人家的孩子出门早，你也习惯凡事先摸摸自己的家底、给自己多留一分退路。',
          '山外也并非与世隔绝：彩霞山那边，刀法极俊、年轻弟子人人叫好的「厉师兄」厉飞雨名声正盛；门内与野狼帮的冲突一年紧过一年，连你练的那粒分十次当药引服过、认得气味的「抽髓丸」——江湖险恶，有时就藏在一颗补身药丸里。交朋友、识人心、攒盘缠，都是凡俗日子里练出来的本事。',
          '为了让第一次进神手谷的人不走懵，合上这本小册后，主界面会展开一卷《神手谷八日程》：头八天每天只带你亲手摸熟一块玩法——第一天盘家底（行藏），第二天跟师父种药（百草园药田），第三天为家里盘缠识差事榜与跑腿，第四天听演武声起学武心（武艺外功），第五天进药庐学静修炼丹，第六天看山河舆图跑青牛镇药铺，第七天去会左近熟人、翻识海《听闻录》辨风声，第八天夜深人静再把皮袋底那只小绿瓶拿出来瞧瞧。它只指路不锁路，随时可以跳过或收起。'
        ],
        note: '下一步：点「翻开今日的日子 ›」合上小册，在神手谷主界面上方找到「神手谷八日程」开始第一天体验。'
      }
    ],
    custom: [
      {
        era: '仙凡之别 · 你是谁', title: '这世道，凡人如草，仙人如松',
        paras: [
          '这里是你熟悉的越国土地，却又不是只靠刀枪拳头就能活命的人间。街面上传得更神乎其神的，是深山老林和远方仙城里那些「炼气士」「仙师」：他们能御剑乘风、呼风唤雨，一颗丹药便能让凡人脱胎换骨。',
          '这一世你生于普通人家里，手里没有多少现成银钱，背后也没有靠山宗门。你不知道仙缘离你有多远——乡野里只有老郎中念叨的几句闲话：人分万等，有人天生能感应天地间的灵气，有人穷极一生也摸不着半点气机。',
          '在这世道活下去有个最朴素的道理：仙路虽好，先得活着走到路口。衣食银钱、防身家伙、可靠的本地关系，永远比好高骛远的幻想管用。'
        ],
        note: '你的故事从眼前的小镇或山村开始，没有既定主角光环，每一步都要自己算账。'
      },
      {
        era: '仙凡之别 · 灵根与引气', title: '如何判断自己能不能修仙？（世界铁律）',
        paras: [
          '普通人并不能一上来就看见自己脑门上写着几等灵根——修仙门派也极少为无名散人白开测灵。你能亲手做的有两条：一是免费去「药庐/修炼」里闭目吐纳感气，每次试七日，若有灵根多半能感受到天地气机、甚至直接引气入体；若连试三次全无任何感应，便可实证自己是无灵根凡胎。二是有本钱后去青牛镇回春堂买一剂「引气散」（约 32 两）服下——这是直接能引动药力冲击经脉的药剂，灵根具备者服下多能一举引气入体，无灵根者服了也只是白受一番燥热。',
          '至于灵根到底分几属性、质量优劣（譬如单一灵根与多属性混杂灵根），非经专门测试不能确知。将来若是有幸通过宗门考核、或拜入仙门，登上仙门的「测灵碑」，方能真正揭晓你的灵根底细。',
          '就算测出凡胎也绝非绝路：这游戏世界里有万亩良田、有商路江湖、有武道暗器与医术传承，凡胎一世照样能经商积财、闯荡名头，甚至给下一世转世留些可追寻的物件与藏宝地。'
        ],
        note: '底层客观灵根与角色本人当下认知严格分离——你不会未卜先知地知道自己的灵根数。'
      },
      {
        era: '仙凡之别 · 头七日走法', title: '开局头七天怎么过，不白忙？',
        paras: [
          '第一件事先看腰包：点开背包和顶栏银钱数，盘一下你身上有几百文还是几两银子。第二件事去「修炼」面板点一次免费的「吐纳感气」，花七天给自己一个初步答案，不用一分钱。',
          '若还没攒够买引气散的银钱，就去「差事榜」接一两张本地能交差的小活，或帮田地里除草浇水、去药铺卖一点手头的普通药材换银钱。第三件事是去附近人家或商铺找人「登门照面」聊一次——本地人知道的门道，往往比你自己瞎摸半个月多得多。',
          '你每走一步，右侧「任务指引」都会给你指出当前最划算、最不容易走弯路的一手。打开顶栏「分步手册」，上面还有现成的「周全备战探索」以及「生计手艺百科」供你随时翻阅。'
        ],
        note: '好了，把这页合上——你的这一世现在才真正开始。'
      }
    ]
  };

  function getFeatureGuide(S, key) {
    const fg = FEATURE_GUIDES[key];
    if (!fg) return null;
    if (key === 'sect_yanling' && S && FRX.Engine.CanonTrack && FRX.Engine.CanonTrack.S4) {
      const s4y = FRX.Engine.CanonTrack.S4.ensure(S);
      if (s4y && s4y.bloodSacrifice) {
        return Object.assign({}, fg, {
          pitfall: '血祭与世家倒戈已经摆到明面上：此刻千万不要为了坊市里的便宜货或擂台彩头多留半步，走为上策。',
          canonNote: '原著里的这一课：燕家倒戈与血祭爆发时，低阶弟子与散修在结丹级布局面前如同草芥。韩立能从燕家堡走出来，靠的是事前留底牌、事中不贪财、事后不回头。'
        });
      }
    }
    if (key === 'farm' && S && S.world && S.world.bottle && !FRX.Engine.Laws.isBottleMastered(S)) {
      return Object.assign({}, fg, {
        steps: [
          fg.steps[0], fg.steps[1],
          '药田也种着一些你自己能支配的小块地：收了药材可以拿去药庐炼丹，也可以去镇上药铺卖钱补贴修炼。'
        ],
        ledger: '投进去的是浇水工夫（0 两银）与种子钱 → 交 1 株寻常药材给墨大夫得 6 两赏钱与药理经验；私留的药材攒够年份可自己开炉炼丹换真元。',
        pitfall: '不要动不动撒肥（尤其丹渣肥连施 3 次容易烧根枯苗）；交公账与自用卖钱之间，记得留够日后炼丹的药材本钱。'
      });
    }
    if (key === 'bottle' && S && S.world && FRX.Engine.Laws.isBottleMastered(S)) {
      return Object.assign({}, fg, {
        title: '小绿瓶 · 你已亲手摸透的五条铁律', sub: '七天一滴、纯滴百年、叠加千年、不可离瓶久存、怀璧其罪',
        what: '这只小绿瓶已开盖认主（你亲手试出了它的秘密）：晴夜放在屋外吸收光点七日后，瓶底凝出一滴翠绿碧液——滴在草木根部，可让凡草一夜暴涨百年药龄！',
        steps: [
          '纯滴最猛：在药田选一株有苗的畦点「纯滴绿液 (+100年)」，直接 +100 年药龄；兑水漫灌全田单株只能长一两年零头。',
          '叠加催千年：同一株隔几天再滴，药龄在百年上继续往上叠（百年→千年灵药可慢慢滴出来）。',
          '取用即滴：瓶内最多攒 3 滴，满则停凝，记得及时用掉。要用时先确认药畦已经种了苗。'
        ],
        ledger: '1 滴绿液 = 一株 100 年灵药（折市价几十上百两或炼数颗涨修为的丹药） → 而你付出的只是七天等待（种田打坐照常过，时间到了自然有）。',
        pitfall: '铁律三条别忘：① 绿液对活物是剧毒（掺水喂兔都暴毙，人喝一口非死即重伤，绝不能喝！）；② 倒出普通瓷瓶葫芦一刻钟就挥发干净（仅特殊黄铜小瓶能勉强封存一日），别想着囤液倒卖；③ 怀璧其罪——这事连师父也不能说，交公账永远只挑低年份公账药！'
      });
    }
    return fg;
  }


  // ==================== 神手谷八日程（前期全功能体验卷） ====================
  // 设计契约：
  // 1) 步序驱动（cur = 0..7），不死卡世界日历天——闭关/赶路多日也不会跳课或丢进度；
  // 2) 只指路不锁路：所有面板随时可自由打开，每天可略过、整套可收起或随时重开；
  // 3) 角色认知防剧透：全程以「弟子本分 + 未知不点破」视角叙述，不出现墨大夫杀机、张铁铁奴真相、绿液催熟用途；
  // 4) 每天设 0 前置可完成动作，同时玩家自行按正常玩法操作（浇水/苦修/学武/打开面板）也会自动判定打勾。
  const EIGHT_DAYS = [
    {
      idx: 0, dayLabel: '第一天', shortLabel: '盘家底', key: 'bag', seal: '安',
      title: '安心盘一遍自己的行藏',
      mood: '初入稳妥日常 · 先摸家底',
      hook: '穷人家的孩子进了山门，头一件事总是把贴身的东西摸一遍、心里过个数——家当不厚，更得心里有数。',
      where: '左侧导航「行藏 · 袖里乾坤」',
      what: '打开行藏看看：白银存在哪、丹药和草药怎么分类、信件与信物在哪一格。颈上娘缝的平安符皮袋也在最贴身的地方（袋底那只小绿瓶先不用动它，留到第八天）。',
      gain: '学会以后所有「兜里有什么、能不能服丹、卖不卖得起」都回来这格查。',
      canonRef: '原著锚点：韩立自幼家境贫寒、性格谨慎，凡事习惯先盘家底给自己留退路。',
      act: 'open_bag', drawers: ['bag']
    },
    {
      idx: 1, dayLabel: '第二天', shortLabel: '种药草', key: 'farm', seal: '田',
      title: '照师父吩咐照看百草园药田',
      mood: '晨露下地 · 学一门吃饭本分',
      hook: '一早后屋传话：墨大夫让你去把百草园的药苗照料好。神手谷弟子的本分，头一条就是种得出药、交得上公账。',
      where: '主界面场景卡「百草园 · 药田」',
      what: '看四畦药苗的药龄、水分和长势，亲手给苗畦浇一遍水（浇水不花时日）。顺便看清两件大事：交 1 株寻常药材给师父「交公账」能得 6 两赏银（约三日一轮）；但炼黄龙丹要的三年陈药，药铺买不到，必须自己种够年份。',
      gain: '跑通「浇水管苗 → 养年份 → 交账领赏银 / 留药炼丹」核心循环，不再把种田当摆设。',
      canonRef: '原著锚点：墨大夫在神手谷以种药炼药为本职，百草园药田是韩立安身立命的根本。',
      act: 'open_farm', drawers: ['farm']
    },
    {
      idx: 2, dayLabel: '第三天', shortLabel: '挣盘缠', key: 'jobs', seal: '银',
      title: '为家里盘缠去识差事榜与帮衬活',
      mood: '惦记五里沟 · 攒银钱的盼头',
      hook: '入七玄门图的就是多挣银钱补贴爹娘。墨大夫后屋常有杂活派给你；而路过外院差事榜，才发现门内委托和坊市订单也能赚盘缠。',
      where: '左侧导航「差事榜 · 委托」（顺路也可开后屋见墨大夫）',
      what: '去差事榜看看每张委托的「交付地、剩余期限、赏银、主顾信誉」——注意接了不去交过期就作废。也可去后屋找师父看看跑腿帮衬的小活（八日一批，不可连轴刷）。',
      gain: '分清「差事榜委托、墨大夫后屋帮衬、药田交公账」三条正当来钱路，知道赶路前先看盘缠够不够。',
      canonRef: '原著锚点：第 7 章韩立为内门高月银拼命练功；第 14 章墨大夫更以「每高一层月银翻倍」激励他。',
      act: 'open_jobs', drawers: ['jobs']
    },
    {
      idx: 3, dayLabel: '第四天', shortLabel: '学武艺', key: 'martial', seal: '武',
      title: '听见百锻堂刀枪声，起学武傍身的心',
      mood: '演武声起 · 一点少年的好胜',
      hook: '出谷办事路过演武场，刀枪相撞和师兄弟的叫好声一阵高过一阵。你从小就眼馋真刀真枪，可墨大夫早立过规矩「我决不会教你们武功」——无名口诀强身却打不了人，你心里悄悄动了学两门凡俗拳脚防身的念头。',
      where: '左侧导航「武艺 · 拳脚刀剑」（修炼面板 · 武艺页）',
      what: '看看外门拳脚、横练功夫和七绝堂武学分别找谁学。尤其记住一条原著里的门路：厉飞雨身负七绝堂绝学，你将来能用配止痛药散的人情，跟他换取《狂蟒劲》《缠丝手》《眨眼剑法》的路子。',
      gain: '看懂武艺与仙法的分工（法力未起前，拳脚刀剑是第二条命）以及厉飞雨武学线的入口。',
      canonRef: '原著锚点：第 10 章韩立眼馋兵器被墨大夫严禁学武；第 21、33 章止痛药散换七绝堂武学。',
      act: 'open_martial', drawers: ['cultivate'], tabRequire: 'martial'
    },
    {
      idx: 4, dayLabel: '第五天', shortLabel: '练口诀', key: 'cultivate', seal: '丹',
      title: '坐进药庐蒲团：静修与丹炉的门道',
      mood: '蒲团青烟 · 沉静打熬修为',
      hook: '墨大夫近来咳嗽勤了，每日都要问你的口诀进境。可第三层像进了窄胡同，干坐着长得慢——今天把吐纳、服丹和炼丹三件事一次看明白。',
      where: '主界面场景卡「药庐修炼」（仙法吐纳与丹炉页）',
      what: '看真元修为冲层条、纯苦修与丹药助修的区别（丹药快但积丹毒）、下方丹炉配方需要的药材年份。亲手在蒲团苦修一日试试真元跳动，也可去后屋请师父搭脉指点。',
      gain: '明白真元怎么涨、丹毒为什么涨、药材年份为什么是炼丹的死门槛。',
      canonRef: '原著锚点：第 15 章口诀三层瓶颈、墨大夫珍稀药材将尽而更催进度。',
      act: 'open_cultivate', drawers: ['cultivate'], tabForbid: 'martial'
    },
    {
      idx: 5, dayLabel: '第六天', shortLabel: '看舆图跑铺', key: 'mapshop', seal: '行',
      title: '摊开山河舆图，去青牛镇认药铺',
      mood: '推门见天地 · 脚程与盘缠',
      hook: '总闷在谷里，买种子、卖药材、捎家书都不方便。药田的种子和山外的行情，都得往青牛镇跑——今天把舆图和药铺买卖一次认熟。',
      where: '顶部「山河舆图」+ 青牛镇「回春堂药铺」',
      what: '在舆图上点青牛镇看距离、天数和路费；步行去一趟青牛镇，走进回春堂柜台看看种子和药材怎么买卖。药铺只卖一年生鲜货，卖回铺子按药龄五成回收——同年同区买来再卖回只会亏钱。',
      gain: '看懂舆图脚钱路程、出门盘缠规划，以及药铺买卖的实在账（三年陈药仍须自己种）。',
      canonRef: '原著锚点：韩立早年买种子、采买杂物多去青牛镇市井与回春堂（孙药师线）。',
      act: 'seven_map_qn', drawers: ['shop']
    },
    {
      idx: 6, dayLabel: '第七天', shortLabel: '会人听风', key: 'people', seal: '友',
      title: '会一会左近的人，开识海辨江湖风声',
      mood: '兄弟情分 · 耳目渐开',
      hook: '人活一世，两个好兄弟最难忘：张哥四年前那顿热馒头的情分还在，可两年前他留书说去江湖闯，到现在杳无音信，你偶尔会惦记他在外头吃没吃饱。眼下在山门里，同门厉飞雨这条汉子值得你深交；谷里扫地的药童阿桑、外院巡山师兄嘴里，也都藏着七玄门与野狼帮的活消息。',
      where: '左近人物抽屉 + 左侧「识海 · 听闻录」',
      what: '打开左近人物找厉飞雨说说话（他练功内伤和剧痛缠身，你给他配止痛药散能结下大人情、换药份学武）。再翻开识海《听闻录》：江湖消息有真有假，给一条风声标个「信 / 疑 / 假」批注，或点「在舆图落淡墨点」记方位（只标记不派单）。',
      gain: '跑通「登门结交 → 人情换药/换线索 → 风声批注与舆图私注」的人际情报链。',
      canonRef: '原著锚点：张铁馒头与留书之交（第 6、13、15 章）；厉飞雨以止痛药相交、交情换武学（第 20~21、33 章）。',
      act: 'nearby_people', drawers: ['nearbyPeople', 'journal']
    },
    {
      idx: 7, dayLabel: '第八天', shortLabel: '夜观旧瓶', key: 'bottle', seal: '瓶',
      title: '吹灯之前，把皮袋底的小绿瓶再翻出来',
      mood: '万籁俱静 · 四年旧物生微光',
      hook: '八天下来，谷里谷外的门道你都亲手摸过一遍了。夜里吹灯前，手指又摸到平安符皮袋最深处——那只四年前落叶堆里捡来、石杵都砸不开的小绿瓶，安安静静躺了四年。如今你读过师父不少杂书，总觉得天底下不该有只这样好看的空瓶。',
      where: '行藏里的小绿瓶专属卡「拿出来细究」',
      what: '打开小绿瓶探奇，今夜月色清朗，把瓶子摆到屋后无遮无挡的院子里，你自己搬个凳子远远守一宿。看它到底会不会起变化（后面能试出什么，全凭你自己一步步探，不提前给答案）。',
      gain: '亲手推开小绿瓶探索的第一步；八日程结业后，自然接上日常修炼、种田与后续求生指引。',
      canonRef: '原著锚点：第 11~14 章小瓶室内光丝微弱、搬至屋外无遮处才聚成光团之秘（角色未知用途）。',
      act: 'open_bottle', drawers: ['bottleMystery']
    }
  ];

  function ensureEightDay(S) {
    S.flags = S.flags || {};
    if (!S.flags.sevenDay || typeof S.flags.sevenDay !== 'object') {
      const isHan = S.mode === 'hanli' || !!(S.playerUid && S.people && S.people[S.playerUid] && S.people[S.playerUid].isHanLi);
      S.flags.sevenDay = { active: isHan, cur: 0, done: {}, skipped: {}, marks: {}, snaps: {}, finished: false };
    }
    const st = S.flags.sevenDay;
    st.done = st.done || {}; st.skipped = st.skipped || {}; st.marks = st.marks || {}; st.snaps = st.snaps || {};
    if (st.cur == null || st.cur < 0 || st.cur > 7) st.cur = 0;
    // 进入某一天的第一次计算时记录基线快照（只记一次，保证后续增量可判定）
    if (!st.snaps[st.cur]) {
      const p = S.people[S.playerUid];
      const moistureSum = (S.plots || []).reduce((s, pl) => s + (pl.moisture || 0), 0);
      st.snaps[st.cur] = {
        moistureSum,
        exp: p ? (p.exp || 0) : 0,
        know: (FRX.Engine.Martial && p) ? FRX.Engine.Martial.knowCount(p) : 0
      };
    }
    return st;
  }

  function eightDayOnVisit(S, drawerType) {
    if (!S || S.mode !== 'hanli') return;
    const st = ensureEightDay(S);
    st.marks['visited_' + drawerType] = true;
    const p = S.people[S.playerUid];
    if (drawerType === 'shop' && p && p.location === 'qingniu') st.marks.visited_shop = true;
  }

  function eightDayIsDoneNow(S, st, i) {
    const m = st.marks, snap = st.snaps[i] || null;
    const p = S.people[S.playerUid];
    if (st.done[i]) return true;
    switch (i) {
      case 0: return !!m.visited_bag;
      case 1: {
        const ms = (S.plots || []).reduce((s, pl) => s + (pl.moisture || 0), 0);
        return !!(m.sevenFarmCare || (snap && ms > (snap.moistureSum || 0) + 1));
      }
      case 2: return !!(m.visited_jobs || m.sevenJobScout || m.visited_moStage);
      case 3: {
        const know = (FRX.Engine.Martial && p) ? FRX.Engine.Martial.knowCount(p) : 0;
        return !!(m.sevenMartialWatch || (snap && know > (snap.know || 0)));
      }
      case 4: return !!((snap && p && (p.exp || 0) > (snap.exp || 0) + 0.3));      case 5: return !!(m.visited_shop || m.sevenMarketLedger);
      case 6: return !!(m.visited_nearbyPeople || m.visited_journal);
      case 7: return FRX.Engine.Laws.bottleStageOf(S.world.bottle) !== 'forgotten';
    }
    return false;
  }

  function computeEightDay(S) {
    if (!S) return { state: null, days: [], active: false, cur: 0, doneCount: 0, finished: true, available: false };
    const available = (S.mode === 'hanli');
    const st = ensureEightDay(S);
    // 幂等补写已完成标记（只写本模块自有 done 字典，不影响任何数值）
    for (let i = 0; i < 8; i++) {
      if (!st.done[i] && eightDayIsDoneNow(S, st, i)) st.done[i] = true;
    }
    const curDef = EIGHT_DAYS[st.cur];
    const days = EIGHT_DAYS.map((d, i) => ({
      ...d,
      done: !!st.done[i],
      skipped: !!st.skipped[i] && !st.done[i],
      current: i === st.cur && st.active && !st.finished
    }));
    const doneCount = days.filter(d => d.done).length;
    return {
      available, state: st, days, cur: st.cur, curDef: days[st.cur] || days[0],
      active: !!(st.active && available && !st.finished),
      finished: !!st.finished,
      doneCount
    };
  }

  function eightDayIsForDrawer(S, drawerType) {
    const info = computeEightDay(S);
    if (!info.active) return null;
    const d = info.curDef;
    if (!d || d.drawers.indexOf(drawerType) < 0) return null;
    if (d.key === 'martial' && S.flags.cultivateTab === 'martial') return info;
    if (d.key === 'martial') return null;
    if (d.key === 'cultivate' && S.flags.cultivateTab === 'martial') return null;
    if (d.key === 'mapshop' && (drawerType !== 'shop' || S.people[S.playerUid].location !== 'qingniu')) return null;
    return info;
  }

  function eightDayOpenTargetCmd(S, idx) {
    const p = S.people[S.playerUid];
    switch (idx) {
      case 0: return { openDrawer: { type: 'bag', data: {} } };
      case 1: return { openDrawer: { type: 'farm', data: { scope: p.location === 'wuli' ? 'wuli' : 'shenshou' } } };
      case 2: return { openDrawer: { type: 'jobs', data: {} } };
      case 3: S.flags.cultivateTab = 'martial'; return { openDrawer: { type: 'cultivate', data: {} } };
      case 4: S.flags.cultivateTab = 'xiuxian'; return { openDrawer: { type: 'cultivate', data: {} } };
      case 5: return { goNode: 'qingniu', openMapTab: true };
      case 6: return { openDrawer: { type: 'nearbyPeople', data: {} } };
      case 7: return { openDrawer: { type: 'bottleMystery', data: {} } };
    }
    return { closeDrawer: true };
  }

  // 引擎动作：只返回 UI 指令与消息，由 UI 层执行打开/关窗/切 Tab（推进时钟统一用正式 Actions.advanceTime）
  function eightDayDo(S, code, idxParam) {
    const st = ensureEightDay(S);
    const p = S.people[S.playerUid];
    const A = FRX.Engine.Actions;
    switch (code) {
      case 'open_cur':
        return Object.assign({ ok: true }, eightDayOpenTargetCmd(S, st.cur));
      case 'open_day': {
        const n = Number(idxParam);
        if (!(n >= 0 && n < 8)) return { ok: false, msg: '没有这一天。' };
        if (st.finished) { st.finished = false; st.active = true; }
        else st.active = true;
        st.cur = n;
        return Object.assign({ ok: true, silent: true }, eightDayOpenTargetCmd(S, n));
      }
      case 'next': {
        if (st.cur >= 7) {
          st.finished = true; st.active = false;
          return { ok: true, msg: '八日程圆满走完！谷里谷外的门道你已经亲手摸了一遍，往后的路按你自己的主意走。', closeDrawer: true };
        }
        st.cur += 1;
        return Object.assign({ ok: true }, eightDayOpenTargetCmd(S, st.cur));
      }
      case 'skip': {
        st.skipped[st.cur] = true;
        return eightDayDo(S, 'next');
      }
      case 'dismiss':
        st.active = false;
        return { ok: true, msg: '已收起八日程横卷，不影响自由游玩——随时可在「求生指引 → 八日程」重开。', closeDrawer: false };
      case 'restart':
        S.flags.sevenDay = { active: true, cur: 0, done: {}, skipped: {}, marks: {}, snaps: {}, finished: false };
        return Object.assign({ ok: true, msg: '已从头展开八日程。第一天：盘一盘你的行藏家底。' }, eightDayOpenTargetCmd(S, 0));
      case 'manual': {
        S.flags.guideTab = 'eight';
        return { ok: true, openDrawer: { type: 'guide', data: {} } };
      }
      case 'farm_water': {
        const idx = (S.plots || []).findIndex(pl => pl.where === 'shenshou' && pl.herbId && !pl.wilt);
        const useIdx = idx >= 0 ? idx : 0;
        const r = A.water(S, useIdx);
        st.marks.sevenFarmCare = true;
        eightDayIsDoneNow(S, st, 1); st.done[1] = true;
        return { ok: true, advance: false, msg: r && r.msg ? r.msg + '（今日百草园本分已体验 ✓）' : '你替苗畦松土浇透了水，今日药田本分已体验。' };
      }
      case 'martial_watch':
        st.marks.sevenMartialWatch = true; st.done[3] = true;
        return { ok: true, msg: '你在演武场边蹲了半晌，把教习打的那套外门把式步架记在了心里：下盘要稳、出拳走腰，不靠仙家真气也能伤人。今日学武的念头算是落了地。' };
      case 'martial_learn': {
        const r = FRX.Engine.Martial.marketLearn(S, p, 'basic_fist');
        if (r && r.ok) { st.marks.sevenMartialWatch = true; st.done[3] = true; }
        return { ok: !!(r && r.ok), advance: !!(r && r.ok), msg: (r && r.msg) || '求学未果。' };
      }
      case 'cult_one': {
        const r = A.cultivate(S, 1, '');
        return { ok: !!(r && r.ok !== false), advance: true, msg: (r && r.msg ? r.msg : '你在蒲团上静心苦修了一日，真元略有增长。') + '（今日药庐静修已体验 ✓）' };
      }
      case 'map_qn':
        st.marks.sevenMapSeen = true;
        return { ok: true, openMapTab: true, selectNode: 'qingniu', closeDrawer: true };
      case 'travel_qn': {
        const calc = FRX.Data.calcTravel(p.location, 'qingniu', 'walk');
        const r = A.travelTo(S, 'qingniu', 'walk');
        if (r && r.ok) st.marks.sevenMapSeen = true;
        const out = { ok: !!(r && r.ok), advance: !!(r && r.ok), msg: (r && r.msg) || '已启程。' };
        if (r && r.ok && p.location === 'qingniu' && st.cur === 5) {
          // 抵达青牛镇立刻领进药铺柜台
          return Object.assign(out, { openDrawer: { type: 'shop', data: { shopId: 'pharmacy' } } });
        }
        return out;
      }
      case 'shop_open': {
        if (p.location !== 'qingniu') return { ok: false, msg: '得亲自到青牛镇才进得回春堂的门——先在舆图启程过来，或点旁边的「翻旧行情账」。' };
        st.marks.visited_shop = true; st.marks.visited_shop = true; st.done[5] = true;
        return { ok: true, openDrawer: { type: 'shop', data: { shopId: 'pharmacy' } } };
      }
      case 'market_ledger':
        st.marks.sevenMapSeen = true; st.marks.sevenMarketLedger = true; st.done[5] = true;
        return { ok: true, msg: '你翻开从前镇上带回的旧货价单，把门道记明白了：药铺只卖一年鲜货（2 株一份），回收按药龄市价五成给；三年陈丹药自己种才稳。今天不想赶路，这笔账也算认全了。' };
      case 'open_journal_rumor':
        st.marks.visited_journal = true; st.done[6] = true;
        return { ok: true, openDrawer: { type: 'journal', data: { tab: 'rumor' } } };
      case 'bottle_observe': {
        const r = FRX.Engine.Laws.startBottleObserve(S, p);
        if (r && r.ok) st.done[7] = true;
        const info = computeEightDay(S);
        if (info.doneCount >= 8) { st.finished = true; st.active = false; }
        return { ok: !!(r && r.ok), advance: !!(r && r.ok), msg: (r && r.msg) || '你重新端详了那只小绿瓶。', openDrawer: { type: 'bottleMystery', data: {} } };
      }
    }
    return { ok: false, msg: '未识别的日程指令。' };
  }

  // 每次 UI 调用动作前后同步一次 done 标记（不弹消息、幂等）
  function syncEightDone(S) {
    const ed = computeEightDay(S);
    const st = ed.state;
    if (!st) return ed;
    if (st.cur >= 7 && st.done[7] && Object.keys(st.done).length >= 7) {
      const allCoreDone = [0,1,2,3,4,5,6].every(i => st.done[i]);
      if (allCoreDone && !st.finished) { st.finished = true; st.active = false; }
    }
    return computeEightDay(S);
  }

  // ==================== 仙门初修六课（入黄枫谷后接手八日程的动手教学） ====================
  // 设计铁则：只教「怎么玩、原著里为什么重要、坑在哪」，不锁主线进度、不送超正典数值；
  // 每课都有「亲手做正式接口」与「当场看懂这笔账」双通道完成，绝不因缺灵石/人在外地而卡死玩家。
  const SECT_COURSE = [
    {
      key: 'stipend', idx: 0, dayLabel: '第一课', seal: '安身', shortLabel: '月例与贡献',
      title: '认门领例：执事殿月例与贡献这笔账', mood: '初入门墙',
      hook: '进了仙门玉册，第一件事不是急着闭关——先弄明白自己每个月能从门里领到几粒米、几文钱，以及「贡献」到底能换什么。',
      what: '去「执事殿差事与告示」亲手领一次本月月例（或做一旬轮值差事赚贡献）。顺手看看贡献折灵石、告示栏风声，以及页底的同门于坤。',
      gain: '学会宗门安身基本盘：月例 30 日一回给灵石与贡献；贡献能折灵石、租地火，也是血色禁地替补报名的硬资格。',
      canonRef: '原著黄枫谷入门日常：弟子靠月例与宗门杂务维持修炼资粮',
      where: '仙门生涯 →「执事殿差事与告示」页签', drawers: ['sectLife'],
      openType: 'sectLife', openData: { tab: 'overview' }, actLabel: '打开执事殿领月例',
      quickCode: 'course_stipend', quickLabel: '亲手领一次本月月例（人在黄枫谷）', quickCost: '耗 1 日，得月例灵石与贡献',
      altCode: 'course_stipend_read', altLabel: '本月领过了或人在外地？先摊开月例账认下（不耗时）'
    },
    {
      key: 'difu', idx: 1, dayLabel: '第二课', seal: '炼丹', shortLabel: '地火与丹力',
      title: '地火开炉：炼丹省在哪，丹药又限在哪', mood: '药香扑鼻',
      hook: '四灵根吐纳慢得像老牛爬坡，丹药是你的加速器。可炼丹要花本钱、吃丹有期限——不懂这两笔账的人，往往在炼气十一层对着一堆废丹渣哭。',
      what: '去「岳麓殿地肺之火」租地火炼丹（成丹率比凡火高 12%），或当场把「连服耐受、丹毒与第 11 层失效线」这笔账亲手算明白。',
      gain: '彻底记住三件事：地火租来更划算；连服同种丹会递减，9 层起药效降至约三成半、11 层起黄龙丹/金髓丸彻底失效；丹毒超 60 只让药效略降不伤经脉。',
      canonRef: '原著丹道常识：四灵根修士更要精打细算丹药投入的有效期',
      where: '仙门生涯 →「岳麓殿地肺之火」页签', drawers: ['sectLife', 'cultivate'],
      openType: 'sectLife', openData: { tab: 'yuelu' }, actLabel: '去岳麓殿看地火炼丹',
      quickCode: 'course_difu_read', quickLabel: '摊开我的丹力有效期账，亲手算一遍（不耗时）', quickCost: '当场报出你当前层数的丹药效率与失效提醒'
    },
    {
      key: 'talisman', idx: 2, dayLabel: '第三课', seal: '制符', shortLabel: '于坤制符',
      title: '画符防身：于坤笔下的火弹符与护身符', mood: '笔走朱砂',
      hook: '坊市成品符买一张少一张灵石，会自己画符的人才能源源不绝地攒底牌。执事殿里有个叫于坤的同门，一手火弹符画得极稳。',
      what: '人在黄枫谷时，到执事殿页内「于坤」处让他指点你制一批符（3 灵石、1 日，得火弹符 3 张与金刚符 2 张，有金竺笔多送 1 张火弹符）。',
      gain: '亲手体验制符开销与产出，分清「苦桑大师教的是识符行情、于坤教的是实际画符」，并知道金竺笔等符笔宝贝值在哪。',
      canonRef: '原著符箓之道：符纸朱砂是低阶修士最实在的第二条命',
      where: '仙门生涯 →「执事殿差事与告示」页底「同门交游 · 于坤」', drawers: ['sectLife', 'bag'],
      openType: 'sectLife', openData: { tab: 'overview' }, actLabel: '去于坤处看画符',
      quickCode: 'course_draw_talisman', quickLabel: '在于坤指点下亲手画一批符（耗灵石 3 块、1 日）', quickCost: '得火弹符×3、金刚符×2，耗 3 灵石与 1 日',
      altCode: 'course_talisman_read', altLabel: '灵石不够？先看画符用料与防身账（不耗时）'
    },
    {
      key: 'blood', idx: 3, dayLabel: '第四课', seal: '禁门', shortLabel: '血禁门票',
      title: '生死场门票：血色禁地规则与筑基成算', mood: '山雨欲来',
      hook: '炼气期想筑基，多数人得去血色禁地采主药。可那里最要命的不是妖兽，而是你压根没搞懂门票规则，眼睁睁错过一生一次的窗口。',
      what: '打开「血色禁地」页签看清正额（炼气十层）、贡献替补与散修引荐三路名额，然后亲手摊开一次「门票与筑基成算总账」。',
      gain: '记死四条：① 古禁虽五年衰弱，本届闭禁后封门恢复灵气六十年，此生仅此一窗；② 正额须炼气十层，筑基后不可再入；③ 四灵根单服 1 粒筑基丹成算极低，连服多粒才是活路；④ 服丹确认页会亮明综合成功率。',
      canonRef: '原著第 167～172 章：血色禁地五年一衰，本届闭禁后封门六十年',
      where: '仙门生涯 →「血色禁地」页签', drawers: ['sectLife'],
      openType: 'sectLife', openData: { tab: 'blood' }, actLabel: '打开血色禁地卷宗',
      quickCode: 'course_blood_ledger', quickLabel: '核对我的血禁门票与筑基成算账（不耗时）', quickCost: '按你当前层数、贡献与已有筑基丹实时算账'
    },
    {
      key: 'forge', idx: 4, dayLabel: '第五课', seal: '傀儡', shortLabel: '炼器与傀儡',
      title: '炼器长街认货：傀儡兽、定神符与灵材', mood: '金铁铮鸣',
      hook: '这一课先说实话：炼气期你也并不是拿起锤子自己炼法器的炼器师。但会买傀儡、会配定神符、会找炼器师修东西，比多背一把剑管用得多。',
      what: '去天星宗「炼器长街货架」亲手认一遍五样货：傀儡兽（可守洞可出战）、定神符（防摄魂迷识）、铁精（修傀儡扩洞府）、紫桂花老桩（种私田催千年）与火弹符；或直接买一只傀儡兽。',
      gain: '弄懂「傀儡与炼器」在你手上的玩法：傀儡是买与修的战力（每只出战耗 2 灵石并磨耐久），未修《大衍决》精细驱傀只够 1 具；定神符在千竹教夺舍局能救命；齐氏铺子五年之约可改阵。',
      canonRef: '原著韩立的傀儡与炼器路：多数靠坊市购置与结交齐云霄，非本人铁匠',
      where: '仙门生涯 →「天星宗与秘店」页签（炼器长街）', drawers: ['sectLife'],
      openType: 'sectLife', openData: { tab: 'tianxing' }, actLabel: '去天星宗炼器长街看货',
      quickCode: 'course_forge_scout', quickLabel: '在炼器长街亲手认一遍这五样货（不花灵石）', quickCost: '逐样报出用途、价钱与实战坑点'
    },
    {
      key: 'array', idx: 5, dayLabel: '第六课', seal: '护洞', shortLabel: '洞府与护阵',
      title: '阵法落子：灵眼洞府与护洞大阵的铁律', mood: '阵纹流转',
      hook: '很多人买了阵旗塞进包里，真遇袭时才发现阵一点没亮——阵法不是护身符，塞进背包里它只是一箱木头和铜旗。',
      what: '打开「灵眼之泉洞府」看阵基布设：筑基开府后，人站在洞府地界点「布设大阵护洞」，阵具才真正生效；炼气期也可先把洞府与阵法账读懂。',
      gain: '分清阵法两条路：① 护洞大阵（护田护家，须开洞府 + 人在洞府 + 布设阵具，背包里不生效）；② 野外困阵迷阵（如迷魂阵，靠识破阵门与开阔地走位避开，不是随手布阵杀人的法宝）。同时知道灵眼泉闭关与私田种药的甜头。',
      canonRef: '原著阵法脉络：护洞颠倒五行阵与野外迷阵各走各路，不可混为一谈',
      where: '仙门生涯 →「灵眼之泉洞府」页签（洞府大阵）', drawers: ['sectLife'],
      openType: 'sectLife', openData: { tab: 'estate' }, actLabel: '打开灵眼洞府看阵基',
      quickCode: 'course_array_lesson', quickLabel: '亲手排一遍护洞与迷阵的布法对照表（不耗时）', quickCost: '把阵法生效条件与用途彻底讲透'
    }
  ];

  function sectCourseEnsure(S) {
    S.flags = S.flags || {};
    const st = S.flags.sectCourse || (S.flags.sectCourse = { active: true, cur: 0, done: {}, skipped: {}, marks: {}, snaps: {}, finished: false, expandMain: false, endBannerClosed: false });
    st.done = st.done || {}; st.skipped = st.skipped || {}; st.marks = st.marks || {}; st.snaps = st.snaps || {};
    return st;
  }

  function sectCourseOnVisit(S, drawerType, data) {
    if (!S || !S.flags || !S.flags.sectCourse) return;
    const st = S.flags.sectCourse;
    const tab = (data && data.tab) || (drawerType === 'sectLife' ? 'overview' : '');
    st.marks['visited_' + drawerType + (tab ? '_' + tab : '')] = true;
  }

  function sectCourseLessonDoneNow(S, st, i, s1, s2, s3, info) {
    const p = me(S), m = st.marks, sn = st.snaps[i];
    const talSum = cnt(p, 'talisman_huodan') + cnt(p, 'talisman_jingang');
    const pupN = (p.inv || []).filter(x => x && x.id === 'puppet_beast').reduce((a, b) => a + (b.count || 1), 0);
    switch (i) {
      case 0: return !!(m.courseStipend || (s1.lastStipendDay > -99 && S.day - s1.lastStipendDay < 25) || (sn && s1.lastStipendDay !== sn.stipendDay) || (sn && (p.sectMerit || 0) > sn.merit));
      case 1: return !!(m.courseDifuRead || m.difuRented || (p._difuFireCharges || 0) > 0);
      case 2: return !!(m.courseTalismanMade || (sn && talSum > sn.tal));
      case 3: return !!(m.courseBloodDone || s2.regType || s2.exited);
      case 4: return !!(m.courseForgeDone || (sn && pupN > sn.pup));
      case 5: return !!((info && info.arrayPlaced) || m.courseArrayDone);
      default: return false;
    }
  }

  function computeSectCourse(S) {
    if (!S) return { state: null, lessons: [], active: false, cur: 0, doneCount: 0, finished: true, available: false };
    const p = me(S);
    const available = !!(p && !p.dead && p.sectId === 'huangfeng');
    if (!available) return { state: null, lessons: [], active: false, cur: 0, doneCount: 0, finished: true, available: false };
    const st = sectCourseEnsure(S);
    const CT = FRX.Engine.CanonTrack || {};
    const s1 = CT.S1 && CT.S1.ensureS1 ? CT.S1.ensureS1(S) : {};
    const s2 = CT.S2 && CT.S2.ensureS2 ? CT.S2.ensureS2(S) : {};
    const s3 = CT.S3 && CT.S3.ensure ? CT.S3.ensure(S) : {};
    const info = CT.S3 && CT.S3.caveInfo ? CT.S3.caveInfo(S) : null;
    if (!st.snaps[st.cur]) {
      st.snaps[st.cur] = { stipendDay: s1.lastStipendDay, merit: p.sectMerit || 0, tal: cnt(p, 'talisman_huodan') + cnt(p, 'talisman_jingang'), pup: (p.inv || []).filter(x => x && x.id === 'puppet_beast').reduce((a, b) => a + (b.count || 1), 0) };
    }
    for (let i = 0; i < 6; i++) {
      if (!st.snaps[i]) st.snaps[i] = { stipendDay: s1.lastStipendDay, merit: p.sectMerit || 0, tal: cnt(p, 'talisman_huodan') + cnt(p, 'talisman_jingang'), pup: (p.inv || []).filter(x => x && x.id === 'puppet_beast').reduce((a, b) => a + (b.count || 1), 0) };
      if (!st.done[i] && sectCourseLessonDoneNow(S, st, i, s1, s2, s3, info)) st.done[i] = true;
    }
    const lessons = SECT_COURSE.map((d, i) => Object.assign({}, d, {
      done: !!st.done[i], skipped: !!st.skipped[i] && !st.done[i], current: i === st.cur && st.active && !st.finished
    }));
    const doneCount = lessons.filter(l => l.done).length;
    if (doneCount >= 6 && !st.finished) { st.finished = true; st.active = false; }
    return { available, state: st, lessons, cur: st.cur, curDef: lessons[st.cur] || lessons[0], active: !!(st.active && !st.finished), finished: !!st.finished, doneCount, totalCount: 6 };
  }

  function sectCourseDo(S, code, idxParam) {
    const p = me(S);
    if (!p || p.sectId !== 'huangfeng') return { ok: false, msg: '须拜入黄枫谷成为在册弟子后，才开启仙门初修六课。' };
    const st = sectCourseEnsure(S);
    const CT = FRX.Engine.CanonTrack || {};
    if (code === 'toggle_expand') { st.expandMain = !st.expandMain; return { ok: true }; }
    if (code === 'close_end_banner') { st.endBannerClosed = true; return { ok: true }; }
    if (code === 'dismiss') { st.active = false; return { ok: true, msg: '已收起仙门初修课横卷；可随时到「分步手册 · 仙门初修六课」继续或重开。' }; }
    if (code === 'manual') { S.flags.guideTab = 'course'; return { ok: true, openDrawer: { type: 'guide', data: {} } }; }
    if (code === 'restart') {
      st.active = true; st.finished = false; st.endBannerClosed = false; st.cur = 0;
      st.done = {}; st.skipped = {}; st.marks = {}; st.snaps = {};
      return { ok: true, msg: '已重新摊开《仙门初修六课》，从第一课重新走一遍（只重排课业进度，不改动你的修为与财物）。' };
    }
    if (code === 'next') {
      let nx = -1;
      for (let i = st.cur + 1; i < 6; i++) { if (!st.done[i]) { nx = i; break; } }
      st.cur = nx >= 0 ? nx : Math.min(5, (st.cur || 0) + 1);
      return { ok: true };
    }
    if (code === 'skip') { st.skipped[st.cur] = true; st.cur = Math.min(5, (st.cur || 0) + 1); return { ok: true, msg: '这一课先跳过（不抹掉原标记，日后可随时回来补做）。' }; }
    if (code === 'open_day' && idxParam !== undefined && idxParam !== '') {
      const idx = Math.max(0, Math.min(5, Number(idxParam) || 0));
      st.cur = idx; st.active = true; st.finished = st.finished && false;
      const d = SECT_COURSE[idx];
      return { ok: true, openDrawer: { type: d.openType, data: Object.assign({}, d.openData) } };
    }
    if (code === 'open_cur') {
      const d = SECT_COURSE[st.cur] || SECT_COURSE[0];
      return { ok: true, openDrawer: { type: d.openType, data: Object.assign({}, d.openData) } };
    }
    const curIdx = st.cur;
    if (code === 'course_stipend') {
      if (p.location !== 'huangfeng') return { ok: false, msg: '须人在黄枫谷山门才能领月例——可先点「去执事殿」打开面板，或点下方「先摊开月例账认下」完成本课。' };
      const r = CT.S1.sectDutyAction(S, 'stipend');
      if (!r.ok) {
        if ((r.msg || '').indexOf('已经领过') >= 0) { st.marks.courseStipend = true; st.done[0] = true; computeSectCourse(S); return { ok: true, msg: r.msg + '（本课「认月例」视同你已亲手办妥）' }; }
        return { ok: false, msg: r.msg };
      }
      if (FRX.Engine.Clock && FRX.Engine.Clock.advanceDays) FRX.Engine.Clock.advanceDays(S, r.days || 1, {});
      st.marks.courseStipend = true; st.done[0] = true;
      computeSectCourse(S);
      return { ok: true, advance: true, msg: r.msg + ' 第一课已勾上！点「细览 ▾」或「去下一课」接着学地火炼丹。' };
    }
    if (code === 'course_draw_talisman') {
      if (p.location !== 'huangfeng') return { ok: false, msg: '于坤师兄弟在黄枫谷当值，须身在山门方可制符。可点主按钮回执事殿查看位置，或用下方「先看画符用料账」先学门道。' };
      const r = CT.S3.yuKunInteract(S, 'talisman');
      if (!r.ok) return { ok: false, msg: r.msg };
      if (FRX.Engine.Clock && FRX.Engine.Clock.advanceDays) FRX.Engine.Clock.advanceDays(S, r.days || 1, {});
      if (CT.S3.afterTimePass) { try { CT.S3.afterTimePass(S); } catch (e) {} }
      st.marks.courseTalismanMade = true; st.done[2] = true;
      computeSectCourse(S);
      return { ok: true, advance: true, msg: r.msg + ' 第三课制符实操完成！' };
    }
    // 纯认知/算账类亲手动作（0 耗时、不改任何资源数值，只记录课程标记并给出针对性讲账）
    let msg = '';
    if (code === 'course_stipend_read') {
      const s1 = CT.S1.ensureS1(S);
      st.marks.courseStipend = true; st.done[0] = true;
      msg = '你已把执事殿的月例规矩记在心里：每 30 日可领一回月例灵石与贡献；贡献既能 10 点折 1 灵石应急，也能留着报名血色禁地替补或租岳麓殿地火。眼下你身上宗门贡献为 ' + (p.sectMerit || 0) + ' 点，' + (s1.lastStipendDay > -99 ? ('上次领月例是在第 ' + (Math.max(0, Math.round((S.day - s1.lastStipendDay))) ) + ' 天前。') : '自入谷还没领过月例，回山第一件事就该去领。');
    } else if (code === 'course_difu_read') {
      st.marks.courseDifuRead = true; st.done[1] = true;
      const lv = p.realm === '筑基' ? '筑基期（低阶黄龙丹早已彻底失效，须换培元等对应境界丹方）' : (p.layer >= 11 ? ('当前炼气 ' + p.layer + ' 层：黄龙丹与金髓丸对你已彻底失效（0 真元只涨丹毒），赶紧停吃换门道！') : (p.layer >= 9 ? ('当前炼气 ' + p.layer + ' 层：黄龙丹等基础丹药力只剩约三成半，吃 3 颗才顶得上从前 1 颗，不如留着换材料或趁早冲过 10 层门槛！') : ('当前炼气 ' + p.layer + ' 层：正是吃黄龙丹涨修为最划算的窗口（连服有耐受递减，但尚未撞 9 层三成半与 11 层失效线）')));
      msg = '丹力账算给你看——' + lv + '。再记两条：丹毒超 60 只会让药效再打约八折、冲关率略降，不会伤你经脉；岳麓殿租用地火炼丹成丹率 +12%，炼一炉耗 2 日。';
    } else if (code === 'course_talisman_read') {
      st.marks.courseTalismanMade = true; st.done[2] = true;
      msg = '画符账先记下（本课按「识符」勾过，日后有闲钱随时去于坤处亲手画）：在执事殿于坤处制一批符需符纸朱砂灵石 3 块、耗时 1 日，稳产火弹符 3 张与金刚符 2 张；若日后得「金竺笔」这类上好符笔，火弹符每批再多 1 张。于坤教的是亲手走笔成符，而当初苦桑大师教的是识符辨价行情——两门本事凑齐才算真懂符道。';
    } else if (code === 'course_blood_ledger') {
      const S2C = CT.S2 || {};
      const winTxt = S2C.windowInfo ? S2C.windowInfo(S).label : '详见血色禁地页签窗口栏';
      const s2st = CT.S2 ? CT.S2.ensureS2(S) : {};
      const daysLeft = S2C.T_BLOOD_CLOSE ? Math.max(0, Math.round(S2C.T_BLOOD_CLOSE - S.day)) : 0;
      st.marks.courseBloodDone = true; st.done[3] = true;
      msg = '血禁门票账摊开——① 窗口现状：' + winTxt + (daysLeft > 0 ? ('（距闭禁大限约 ' + Math.round(daysLeft / 30) + ' 个月）') : '') + '。② 你的门槛：当前' + (p.realm || '炼气') + ' ' + p.layer + ' 层，门内正额须炼气十层，你现在宗门贡献 ' + (p.sectMerit || 0) + ' 点；若不足十层走替补须拼贡献，且可能被更高贡献者顶下。③ 铁死线：本届闭禁后七派封门恢复灵气六十年，炼气修士一生只有这一回机会（筑基后不可入）。④ 成算：按你当前状态服 1 粒筑基丹预估约 ' + Math.round((FRX.Engine.Laws.zhujiChanceEstimate(p, 1) || 0.08) * 100) + '%，正式服丹确认页会给出当次明牌成算。';
    } else if (code === 'course_forge_scout') {
      st.marks.courseForgeDone = true; st.done[4] = true;
      msg = '炼器长街五样硬货你已逐样认过：① 傀儡兽（18 灵石）——买回去可当战力或守洞，设置出战后每驱一具耗 2 灵石并磨耐久，未修《大衍决》前精细驱傀上限仅 1 具；② 定神符（9 灵石）——遇摄魂迷识邪术时自动护住识海，赴傀儡局必备；③ 铁精——修补傀儡磨损、扩建洞府的金属灵材；④ 紫桂花老桩——种下私田慢慢催千年，是换残缺颠倒五行阵的敲门砖；⑤ 火弹符——低阶最通用的远程杀伤符。再记一条：炼器长街主要是「买与修、结交炼器师（齐氏五年之约改阵）」，不是你亲手抡锤锻剑。';
    } else if (code === 'course_array_lesson') {
      st.marks.courseArrayDone = true; st.done[5] = true;
      const info = CT.S3 && CT.S3.caveInfo ? CT.S3.caveInfo(S) : {};
      msg = '阵法对照表已亲手排完——一、护洞大阵（如颠倒五行阵）：属防御工事，护的是洞府灵田与身家。生效三条件缺一不可：已开辟灵眼洞府、阵具已在背包、你人站在洞府地界点「布设大阵护洞」。只把阵旗收在背包里，等于把门锁挂在墙上，一点不防贼！（你眼下洞府：' + (info.opened ? (info.arrayPlaced ? '已开辟且护洞大阵已在运转' : '已开辟但尚未布设护洞大阵，去洞府页点布阵即可') : '尚未开辟，需筑基后办理开辟') + '）。二、野外困阵迷阵（如废庄迷魂阵）：是别人布好来困你的死地，应对之道是提前识破阵门方位、约战选城外松林开阔处或符箓硬破阵眼，而不是你在野外随手摆阵杀人。';
    } else {
      return { ok: false, msg: '未识别的仙门课业指令。' };
    }
    computeSectCourse(S);
    return { ok: true, advance: false, msg };
  }

  FRX.Engine.Guide = {
    ensure, note, spoilerOn, toggleSpoiler, moAwareness, moDoubtOf, FEATURE_GUIDES, getFeatureGuide, bottleDailyStepInfo, ORIGIN_PAGES,
    computeGuide, HANLI_TIMELINE, JOBS, jobBoardView, acceptJob, deliverJob, dropJob, jobById,
    guideMode, setGuideMode, featureState, gateInfo,
    EIGHT_DAYS, ensureEightDay, computeEightDay, eightDayOnVisit, eightDayIsForDrawer, eightDayDo, syncEightDone,
    SECT_COURSE, computeSectCourse, sectCourseDo, sectCourseOnVisit
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
