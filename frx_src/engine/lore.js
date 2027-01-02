/* 生涯行路图 + 原著风华录（零凡人修仙传基础玩家的世界导览与收集系统）
 * 核心铁律：风华卡只在玩家「亲手亲历」对应剧情事件后才解锁并写盘；
 * 未解锁时只显示含蓄的环境暗示，绝不提前泄露虫丸、夺舍、伪灵根或墨府后事；
 * 卡内文案写给玩家而非角色，跨层说明「原著/动画里这段为什么值得看」。
 */
(function (root) {
  'use strict';
  const FRX = root.FRX = root.FRX || {};
  FRX.Engine = FRX.Engine || {};

  const Sref = () => FRX.Engine.State;
  const Laws = () => FRX.Engine.Laws;
  const Martial = () => FRX.Engine.Martial;

  // ---------- 12 张亲历解锁的原著/动画风华导览卡 ----------
  const LORE_CARDS = [
    {
      id: 'spill_grow', order: 1, icon: '苗',
      title: '一夜之间，长了十几年',
      sub: '药苗疯长与田埂上的两个跟头',
      lockHint: '百草园里的寻常草苗，似乎和皮袋里那只小绿瓶有着某种说不清的联系……',
      canonRef: '原著第 25 章《插柳成》',
      animeRef: '动画《凡人风起天南》（第一季）神手谷篇',
      story: '碗底残水泼在药苗根上，第二天药材直接蹿成了十几年的老药，满院都是浓得化不开的药香——原著里，14 岁的韩立当时就乐疯了，狠狠掐了自己一把确认不是做梦，然后在田埂上连着翻了好几个跟头。可你注意他接下来的动作：他没当场把这仙药炖了吃，而是先揪了一把去喂兔子，等兔子吃了两天活蹦乱跳，他才敢信。「高兴就翻跟头，吃完先喂兔」——原著韩立最迷人的地方就在这两件事同时发生在他身上：他不是一个天生没有感情的算盘精，他只是个捡到逆天机缘的穷人家孩子，只是比旁人更怕死、也更肯多留个心眼。',
      hook: '先去动画第一季里找一找这段，再回头看原著第 25 章的文字，少年心气一模一样。'
    },
    {
      id: 'bottle_law', order: 2, icon: '瓶',
      title: '把百年灵药种成白菜的本事',
      sub: '瓶中绿液：修仙界最大的底牌之一',
      lockHint: '一只打不开的瓶子，值不值得你用几只灰毛兔去慢慢试出答案？',
      canonRef: '原著第 11~14 章《瓶难开》《神秘液》、第 23 章《试药兔》、第 26 章《催药生》',
      animeRef: '动画《凡人风起天南》神手谷篇（绿液催药段落）',
      story: '现在可以告诉你这件宝贝在原作里的名字了——「掌天瓶」。在修仙界，天地灵药是按百年、千年计算年份的，多少修士为了几株药要打生打死；而韩立这只看起来不起眼的小绿瓶，每隔七天凝出一滴绿液，滴在草木上一夜就是百年药龄，还可以往上叠加到千年！这意味着别人几辈子求不来的天材地宝，他可以像种菜一样在药园里慢慢种。但它也有致命的限制：对活物剧毒、离开瓶身一刻钟就挥发，而且一旦泄露秘密，连神仙都保不住他。别人修仙靠天赋、靠宗门后台，他修仙靠种田。',
      hook: '这瓶子为什么能吸星光、瓶身上的金色古字是谁写的？它的真正来历要在小说后期才一层层揭开，非常震撼。'
    },
    {
      id: 'lifei_martial', order: 3, icon: '刀',
      title: '止痛药换来的过命交情',
      sub: '厉飞雨：这个名字以后大有来头',
      lockHint: '七玄门里有位用刀的少年好面子得很，可他每逢阴雨天总不自觉按着腰……',
      canonRef: '原著第 33~35 章（抽髓丸秘事与秘密交易）',
      animeRef: '动画《凡人风起天南》七玄门篇（韩立与厉飞雨对手戏）',
      story: '厉飞雨服用的「抽髓丸」，在七玄门是明令禁止的虎狼之药：能在半年内把功力催到巅峰，代价是剧痛缠身、寿元大折。他明知道会死，还是偷吞了下去——因为他出身贫苦，不拼这一把就一辈子都是外门杂役。韩立用止痛药替他续命，他用七绝堂武艺做交换，本来是一场谁都不亏的买卖，后来却处成了生死兄弟。更妙的是后来：等韩立进了修仙界，出门在外惹了麻烦、不想暴露真名时，他最爱随口报出的化名就是——「厉飞雨」。于是书粉圈里才有了那句广为流传的戏言：「杀人放火厉飞雨，万人敬仰韩天尊」。',
      hook: '想知道厉飞雨本人后来的结局？原著第一卷后半段会交代，而「韩立为什么总用他的名字」在第 50 章前后就开始初现端倪。'
    },
    {
      id: 'zhaoyan_sword', order: 4, icon: '剑',
      title: '不用内力的剑，像专为一个人留',
      sub: '被废内力长老留下的怪胎剑谱',
      lockHint: '厉飞雨话里话外提过：七绝堂角落里压着一本百年来没人练成的怪剑谱……',
      canonRef: '原著第 33~35 章（《眨眼剑法》与偷秘籍）',
      animeRef: '动画《凡人风起天南》神手谷备战与后屋决战段落（武打名场面）',
      story: '天下练剑的人都在拼内力深厚，可这本《眨眼剑法》偏偏立了条反天道的规矩：练剑者内力真气越精纯，剑招就越变形走样，反倒是一身清灵内息、感官比常人敏锐几倍的人，才能发挥它十成威力。写这本剑谱的，是七绝堂一位被废了内功的长老——一个内力全失的人，用上百种假动作和光影错觉，硬生生把剑练到了「眨一下眼就要人命」的地步。韩立的《长春功》前五层内息清淡、五感却被滋养得极灵，再加上练到五层后的「过目不忘」，这本满门武林没人能练的秘籍，偏偏成了他的囊中之物。',
      hook: '这套纯粹凡人武学的巅峰之作，后来帮韩立完成了几次越级险杀。建议在动画里看它的动作还原，极其利落。'
    },
    {
      id: 'worm_tea', order: 5, icon: '茶',
      title: '那杯温热的参茶',
      sub: '墨居仁：一个可恨又可悲的人',
      lockHint: '师父待你一向温和。只是他最近看你的眼神，偶尔像是在掂量一件别的物件……',
      canonRef: '原著第一卷《七玄门风云》· 后屋摊牌与尸虫丸之约章回',
      animeRef: '动画《凡人风起天南》墨居仁师徒摊牌篇',
      story: '墨居仁不是那种坏在脸上的反派。他早年在越国江湖上是有名的神医、武学奇才，后来遭人下毒毁掉修为，又中了折损寿元的暗伤，眼看就剩几年可活。他不甘心就这样老死，才冒险信了修仙者的邪术——而韩立恰好是他寻遍各地能找到的、唯一肯喝《长春功》这碗「药」的炉鼎。他教你识字、传你口诀、给你饭吃都是真的；他在茶里下尸虫丸、想拿你的命换他的命，也是真的。原著写师徒情最深的地方，就是把这两种真心放在一起，让你恨他不起来，又脊背发凉。',
      hook: '原著和动画里后屋摊牌那场戏，师徒两人一句句弦外之音的试探，比动画开打开枪前更冷。'
    },
    {
      id: 'duoshe_soul', order: 6, icon: '魂',
      title: '这具身体，只能有一个主人',
      sub: '夺舍：推开修仙世界大门的一道血缝',
      lockHint: '有些师徒之间的旧账，终究要算清。只是没人知道那场争斗真正发生在哪里。',
      canonRef: '原著第一卷《七玄门风云》· 夺舍决战与余子童残魂章回',
      animeRef: '动画《凡人风起天南》神手谷终局大战（第一季口碑最高的一战之一）',
      story: '直到这一刻，你才真正看见了这个世界背面的样子：原来所谓的「神医师父」根本不是凡人世界的人，他早年吸过修仙者的血、识海里还寄生着一个叫「余子童」的修仙者残魂；原来「修仙」两个字在凡人书里听着缥缈，落到具体处，就是强者可以把神识强行钻进弱者的脑子里，把对方的灵魂吃掉、霸占对方的年轻肉身！你能活下来，不只是靠韩立那股韧劲，还因为墨居仁自己被余子童骗了——那种修仙残魂之间互相算计、临死都想反咬一口的狠劲，是韩立后来「绝不轻信任何人」性格的真正来源。',
      hook: '强烈建议去看原著夺舍之战的原章：文字里那种脑子里面电闪雷鸣的压迫感，再对照动画用特效拍出来的画面，各有各的震撼。'
    },
    {
      id: 'yan_letter', order: 7, icon: '信',
      title: '狠辣求仙者，也是别人的丈夫',
      sub: '一封绝笔信，连起两座城市',
      lockHint: '从后屋搜出的遗物里，有一封收信人不是给你的信……',
      canonRef: '原著第一卷末至第二卷初 · 墨府来信与南下嘉元城章回',
      animeRef: '动画《凡人风起天南》嘉元城墨府篇',
      story: '那封压在墨居仁枕头底下的信，是写给嘉元城墨府主母严氏的。信里的墨居仁，不再是神手谷里让你心里发毛的那位阴沉师父，而是一个算到自己命数将尽、放不下妻儿安危的丈夫和父亲。墨府不是普通人家——它在嘉元城颇有势力与家产，也有仇家和暗中盯着墨家的狼。墨居仁早就算到自己可能回不来，留下这封信，托一个可以替他去送信的人给墨府留一条退路。于是他留给韩立的最后一笔遗产，不是灵丹妙药，而是一段带着责任与危险的因果。',
      hook: '去了嘉元城你会发现，豪门大宅里的人情、试探与利益交换，一点也不比修仙界简单。'
    },
    {
      id: 'yindu_cured', order: 8, icon: '玉',
      title: '“韩大哥，没有灵根，真的不能修仙吗？”',
      sub: '墨彩环：凡人修仙传最出圈的一问',
      lockHint: '嘉元城墨府的后宅里，住着一位不常出门、眼神却比谁都通透的姑娘……',
      canonRef: '原著第二卷《初入修仙界》· 嘉元城墨府辞行章回（后段故地重游呼应）',
      animeRef: '动画《凡人风起天南》墨府离别戏（全剧传播度极高的催泪名场面）',
      story: '借着暖阳宝玉把命救回来的这段经历，多半已经和墨府结下了深深的缘分。如果你还没在原著里认识「墨彩环」，那现在一定要认识一下——她是墨居仁的小女儿，没有灵根，不是修士，只是深宅大院里一个聪明又倔强的凡人姑娘。当年韩立帮她家解围、准备动身去追寻真正仙缘的时候，她轻声问了他一句：「韩大哥，没有灵根，真的不能修仙吗？」这句话把整本小说的书名问活了：仙凡之间隔着的到底是一堵什么墙？更让人意难平的是，在很久很久以后的篇章里，当韩立已经在修仙路上走出很远、容颜未改时，他会在故地再次遇见她……（后事留给书页，不在这里写破。）',
      hook: '如果这句话让你心里动了一下，去搜《凡人修仙传》墨彩环的名场面片段或直接看动画那一段——很多观众就是在那里彻底入坑的。'
    },
    {
      id: 'ouyang_dead', order: 9, icon: '符',
      title: '怒狮霸王甲，难挡一剑灰芒',
      sub: '独霸山庄与剑符：凡人武道之巅撞上仙家符宝',
      lockHint: '城外独霸山庄那个号称怒狮、练霸王甲的武道宗师，正等着你的符箓与剑光给个说法……',
      canonRef: '原著第二卷《初踏修仙路》第 123～126 章 · 嘉元城墨府交易、独霸山庄怒狮欧阳飞天与剑符初用',
      animeRef: '动画《凡人风起天南》墨府嘉元城篇与剑符斩敌段落',
      story: '独霸山庄庄主欧阳飞天，江湖人称“怒狮”，一身霸王甲横练硬功练到了凡人武道的顶峰——寻常刀枪砍上去连白印都难留，麾下第七弟子吴剑鸣还安插在墨府眼皮底下。这样一尊江湖杀神，在凡人眼里几乎就是不可战胜的魔神。可韩立怎么杀他的？潜入山庄摸清他夜夜独自赏月的习性，祭出那张画着灰色小剑的剑符。欧阳飞天自恃横练无敌，只把灰芒当作普通暗器连躲都没躲，下一瞬便身首异处。这就是「仙凡之别」最冷酷的真相：你苦修十年拳掌熬不过的一身横练筋骨，在修仙者一张符宝面前，比纸薄不了多少。',
      hook: '原著里韩立第一次拿法器跟真正的修仙者斗法，远比这场更险。想知道法器、符宝、法宝之间怎么分级？去看汇编里的道具设定或直接读太南谷篇章。'
    },
    {
      id: 'wolf_war', order: 10, icon: '火',
      title: '神仙下凡，还是催命阎王？',
      sub: '七玄门大战与野狼帮背后的「仙师」',
      lockHint: '彩霞山的平静不会一直持续。山下的野狼帮正在招兵买马，还重金请了个不一般的靠山……',
      canonRef: '原著第一卷《七玄门风云》终局 · 野狼帮攻山与金光上人斗法章回',
      animeRef: '动画《凡人风起天南》第一季收官大战：七玄门保卫战后山决战（动作与法术大场面）',
      story: '野狼帮倾巢攻打七玄门，背后站着一位受八千两黄金礼聘的「仙师」——金光上人。在七玄门弟子眼里，这位金丝红袍的三尺侏儒一拍黄符就有护体金光护体、黑匣一开便放出一道如臂使指、会拐弯断臂的灰芒「飞剑」，简直是神仙下凡，再勇武的堂主在他面前也像纸糊的一样。可你要是跳出凡人视角看：金光上人不过是个炼气三层的散修，靠一张画着灰色小剑的「剑符」符宝与金光符在江湖上装神弄鬼！原著韩立看穿了灰芒由驱物诀驱动，直接以驱物术隔空抹掉侏儒的灵力把剑符收进自己怀里——侏儒顿时失了最大底气，最后被他以火弹术烧成飞灰。而这张剑符，后来一路随韩立南下，在嘉元城独霸山庄立下了首功。',
      hook: '这是原著第一卷的收官大高潮，动画第一季的大决战也集中在这里。看完小说第一卷直接连看动画最后几集，体验极佳。'
    },
    {
      id: 'shenxian_ling', order: 11, icon: '令',
      title: '一块牌子，买断半条仙路',
      sub: '升仙令与越国七大仙门的门槛',
      lockHint: '修仙者之间流传着一种古令：有了它，不必去升仙大会里跟无数散修拿命抢名额……',
      canonRef: '原著第二卷《初入修仙界》· 太南谷升仙大会与升仙令章回',
      animeRef: '动画「太南小会 / 升仙大会」相关篇章（韩立正式入黄枫谷之前）',
      story: '这块不起眼的小木牌叫「升仙令」，在越国修仙散修眼里比黄金珍贵一万倍。越国修仙界由七大仙门把持——掩月宗、黄枫谷、灵兽山、清虚门、化刀坞、天阙堡、巨剑门，黄枫谷就是其中之一。普通散修想进仙门，得在升仙大会上跟成千上万的人拼名额、拼资历；而手里握着升仙令的人，凭祖师古令可以直接面呈仙门，省去杀得头破血流的抢夺名额环节。但记住一句话：宝贝越贵重，握着宝贝的人越危险。在修仙界，「杀人夺宝」四个字从来不是写在书里的形容词，是每一刻都在发生的日常。',
      hook: '去七玄门议事正殿呈递升仙令（或翻看差事/指引线索），等仙门执事仙师踏剑而来。原著「太南小会」那几章把散修集市的热闹与险恶写得像清明上河图。'
    },
    {
      id: 'root_measured', order: 12, icon: '灵',
      title: '测灵碑前：所谓「伪灵根」',
      sub: '四灵根：一手烂牌如何打到最后',
      lockHint: '你练功时总比别人慢半拍，这到底是功法的问题、药材的问题，还是身体天生缺了点什么？答案只有仙门测灵法器能给。',
      canonRef: '原著第一卷末至第二卷初 · 黄枫谷入门测灵章回（韩立灵根正式揭晓）',
      animeRef: '动画《凡人风起天南》黄枫谷入门测灵相关章回',
      story: '现在可以正式告诉你了——你（韩立）的灵根，是「四灵根」，在修仙宗门的评定里属于「伪灵根」。原来灵根不只是「有或没有」那么简单，它分五行属性与纯净度：天灵根万中无一，双灵根是各派长老抢破头的宝贝，三灵根是根正苗红的真灵根；而四灵根因为五行属性驳杂、吸进体内的灵气像五股方向不同的水流互相顶撞，修起来慢得磨人，所以宗门里给了个不好听的别名「伪灵根」。现在回头想想：神手谷里你苦修七日只涨一点真元、三层冲四层像撞墙一样难，全都有了根子上的解释！而《凡人修仙传》这本书之所以被无数人记了二十多年，恰恰是因为主角拿到的不是天才剧本——一个顶着「伪灵根」标签、在宗门里连资源都抢不过同门的凡人，硬是靠小瓶种田炼丹、一身凡人武艺底子、无数次险死还生的算计和「从不跟命赌气」的清醒，把一手公认的烂牌一路打到了仙道顶端。',
      hook: '本切片到这里已经为你揭开了修仙世界的门缝。后面黄枫谷药园、血色禁地试炼、魔道六宗入侵、乱星海……去读原著或追动画，你会明白为什么这本讲「凡人」的书能让人追上千章。'
    }
  ];

  // ---------- 生涯行路图：6 程篇章里程碑（全部当前世界内可达，不虚构地图节点） ----------
  const MILESTONES = [
    {
      id: 'ms_root', num: '一', seal: '根', title: '神手谷立足 · 药田与小绿瓶', sub: '种田吃饭、摸索旧瓶、学一门傍身武艺',
      desc: '你眼下最要紧的三件事：① 把四畦药田伺候好，交寻常药给师父换赏银，好药留着自己炼丹；② 闲下来把皮袋底的小绿瓶翻出来研究；③ 去修炼面板「武艺外功」花几两银子学门拳脚，或找厉飞雨换药练武。',
      howTo: '入口：中栏「打理百草园药畦」「闭关修炼与炼丹」、背包「小绿瓶」。',
      done: (S, p) => (FRX.Engine.Laws.isBottleMastered(S) || p.layer >= 4 || (p.moDoubt || 0) >= 35)
    },
    {
      id: 'ms_storm', num: '二', seal: '劫', title: '师徒暗流 · 谷中生死局', sub: '看似安稳的药园，藏着师父最大的秘密',
      desc: '当你修为往上走、师父看你的眼神越来越复杂时，不必慌，也别乱闯：继续暗中攒丹药、养精丹、符箓和碎银，去青牛镇打听旧闻，或向厉飞雨、小药童侧面试探。等事情真的撞破那一刻，你手里的每一分底牌都是命。处理完神手谷的事了结这段因果，前路就在山外。',
      howTo: '入口：右栏任务指引（随处境自动换卷）与「心上事」、后屋戏台与差事榜。',
      done: (S) => S.world.moStage === 'duoshe_done' || S.world.moStage === 'mo_dead_early' || !!(S.people.npc_mo && S.people.npc_mo.dead)
    },
    {
      id: 'ms_city', num: '三', seal: '府', title: '嘉元城墨府 · 豪门与独霸山庄', sub: '带着一封沉重的书信，进越国南部大城',
      desc: '了结神手谷之事后（尤其若身上被暗下寒毒），打开「山河舆图」南下嘉元城（若身中寒毒，路上别乱耽搁，提前备足回程余量）。去墨府见严氏，面对城外独霸山庄怒狮欧阳飞天的逼迫，你可以选择除敌换宝玉、或攒够银钱押金租借宝玉，化解身上的催命寒毒，也看清墨家后宅的另一段人情。',
      howTo: '入口：中栏顶部「山河舆图」→ 嘉元城·墨府；进城后去「嘉元城墨府」登门。',
      done: (S) => !!(S.flags.yinduCured || (S.world.yan && S.world.yan.ouyangDead && S.people[S.playerUid].yindu == null && S.flags.yinduCured))
    },
    {
      id: 'ms_war', num: '四', seal: '战', title: '山门风云 · 初见仙师手段', sub: '野狼帮攻山，凡人武夫第一次直面符箓飞剑',
      desc: '江湖从不因你忙于修炼而停摆。山下的野狼帮正在壮大，重金请来一位金丝红袍的侏儒修士「金光上人」。回彩霞山或神手谷看看风声，准备好火弹符、金髓丸、养精丹与兵刃毒物。在这场大战里，你会第一次真切体会什么叫「仙凡之别」，也有机会从野修士手里争得一块改变仙缘的牌子。',
      howTo: '入口：左栏去处「彩霞山 · 七玄门」、山河舆图观察山口红光（大战由世界时钟自走触发）。',
      done: (S) => S.world.wolfWar.state === 'erupted' || S.world.shenxianLing.ownerId === S.playerUid || !!(S.people.npc_jinguang && S.people.npc_jinguang.dead)
    },
    {
      id: 'ms_ling', num: '五', seal: '令', title: '升仙令 · 通往仙门的古信物', sub: '取得越国七大仙门认可的古令，呈递仙门',
      desc: '升仙令（一块篆刻古文的木牌）起初流转在散修金光上人手中，它在越国修仙界分量极重，能免去散修拿命抢名额的厮杀。拿到它之后，去彩霞山「七玄门议事正殿」将其呈递宗门上报仙门——从呈递那一刻起算，约 75 天后黄枫谷执事仙师会踏剑来到七玄门。注意这 75 天里世界不暂停，仇家与危险照样找你，先备好盘缠丹药与防身手段。',
      howTo: '入口：山河舆图去「彩霞山 · 七玄门」→ 左栏去处或场景卡「七玄门议事正殿」→ 呈递升仙令。',
      done: (S, p) => !!(S.flags.shenxianClearedForAscend || Laws().rootKnowledgeOf(p) === 'measured')
    },
    {
      id: 'ms_sect', num: '六', seal: '仙', title: '测灵碑前 · 黄枫谷仙缘择路', sub: '第一次确切知道自己灵根，叩开仙门大门',
      desc: '等仙门执事仙师降临（或顶部已亮起「仙门测灵 · 入派或结卷」按钮），点它前往殿前测灵碑：法器会第一次正式报出你灵根的名目与品阶——到那天你才彻底明白这些年修炼快慢的根由。测灵之后你可以当场结卷留存仙缘定格本卷，也可以正式拜入黄枫谷入谷续玩（百药园种田、岳麓殿炼丹、万宝楼易宝与宗门差事），还可以暂不登舟留在人间。',
      howTo: '入口：触发后场景画卷上方金印按钮「仙门测灵 · 入派或结卷」，或在太南谷「升仙门路告示处」走举荐/散修资格门路。',
      done: (S, p) => Laws().rootKnowledgeOf(p) === 'measured' || !!S.flags.ascendMeasuredDay
    }
  ];

  function ensureFlags(S) {
    S.flags = S.flags || {};
    if (!S.flags.loreUnlocked) S.flags.loreUnlocked = {};
    if (typeof S.flags.loreViewedCount !== 'number') S.flags.loreViewedCount = 0;
    return S.flags;
  }

  // 幂等同步：亲历即永久解锁并写盘，写入岁月流提醒；返回本次新解锁的卡数组
  function syncLoreUnlocks(S) {
    if (!S || !S.flags) { if (S) ensureFlags(S); else return []; }
    const f = ensureFlags(S);
    const newly = [];
    LORE_CARDS.forEach(card => {
      if (f.loreUnlocked[card.id]) return;
      let ok = false;
      try { ok = !!card.cond(S, S.people[S.playerUid]); } catch (e) { ok = false; }
      if (ok) {
        f.loreUnlocked[card.id] = S.day;
        newly.push(card);
      }
    });
    if (newly.length && S.journal && Array.isArray(S.journal.lifeEntries) && typeof Sref() !== 'undefined' && Sref().addLifeLog) {
      newly.forEach(c => {
        Sref().addLifeLog(S, S.playerUid, '【原著风华录】你亲历了一段值得记住的经历，解锁「' + c.title + '」背后的原著与动画故事（点右栏下方「行路图与风华」或手册「行路与风华」页签翻阅）。');
      });
    }
    return newly;
  }

  // 为卡片注入 cond（避免上面声明时写得太长不便读，这里直接挂载条件函数）
  const CONDS = {
    spill_grow: (S) => !!(S.world.bottle && S.world.bottle.spillGrown),
    bottle_law: (S) => !!(FRX.Engine.Laws && FRX.Engine.Laws.isBottleMastered(S)),
    lifei_martial: (S) => {
      const M = Martial();
      if (!M) return false;
      const p = S.people[S.playerUid];
      return M.skillLv(p, 'kuangmang') > 0 || M.skillLv(p, 'chansi') > 0;
    },
    zhaoyan_sword: (S) => !!(Martial() && Martial().skillLv(S.people[S.playerUid], 'zhaoyan') > 0),
    worm_tea: (S, p) => ['chongwan_taken', 'antidote_taken', 'duoshe_done', 'mo_dead_early'].includes(S.world.moStage) || !!p.chongwan,
    duoshe_soul: (S) => S.world.moStage === 'duoshe_done' || S.world.moStage === 'mo_dead_early',
    yan_letter: (S, p) => !!(p.yindu && p.yindu.revealed) || !!(S.journal.lifeEntries || []).some(e => /拆开.*绝笔信|墨迹未干透的绝笔信/.test(e.text)),
    yindu_cured: (S) => !!S.flags.yinduCured,
    ouyang_dead: (S) => !!((S.people.npc_ouyang && S.people.npc_ouyang.dead) || (S.world.yan && S.world.yan.ouyangDead)),
    wolf_war: (S) => S.world.wolfWar.state === 'erupted' || !!(S.people.npc_jinguang && S.people.npc_jinguang.dead),
    shenxian_ling: (S) => S.world.shenxianLing.ownerId === S.playerUid || !!S.flags.shenxianClearedForAscend,
    root_measured: (S, p) => Laws().rootKnowledgeOf(p) === 'measured' || p.rootKnowledge === 'measured' || !!S.flags.ascendMeasuredDay
  };
  LORE_CARDS.forEach(c => { c.cond = CONDS[c.id]; });

  function getLoreState(S) {
    syncLoreUnlocks(S);
    const f = ensureFlags(S);
    const cards = LORE_CARDS.map(c => ({
      id: c.id, order: c.order, icon: c.icon, title: c.title, sub: c.sub, lockHint: c.lockHint,
      canonRef: c.canonRef, animeRef: c.animeRef, story: c.story, hook: c.hook,
      unlocked: !!f.loreUnlocked[c.id], unlockedDay: f.loreUnlocked[c.id] || 0
    }));
    const unlockedCount = cards.filter(c => c.unlocked).length;
    const newCount = Math.max(0, unlockedCount - f.loreViewedCount);
    const rawMs = MILESTONES.map(m => ({ id: m.id, num: m.num, seal: m.seal, title: m.title, sub: m.sub, desc: m.desc, howTo: m.howTo, done: !!m.done(S, S.people[S.playerUid]) }));
    const firstUndoneIdx = rawMs.findIndex(m => !m.done);
    const milestones = rawMs.map((m, i) => Object.assign({}, m, {
      status: m.done ? 'done' : (i === firstUndoneIdx ? 'current' : 'ahead')
    }));
    const nextMs = milestones.find(m => !m.done);
    return { unlockedCount, total: cards.length, newCount, cards, milestones, nextMs };
  }

  function markLoreViewed(S) {
    const st = getLoreState(S);
    ensureFlags(S).loreViewedCount = st.unlockedCount;
    return st;
  }

  // 纯字符串模板渲染（Node 测试可直接断言）
  function loreHtml(S, escFn) {
    const E = escFn || (s => String(s == null ? '' : s));
    const st = getLoreState(S);
    const msHtml = st.milestones.map(m => {
      const stTag = m.status === 'done' ? '<span class="ms-badge done">✓ 已走过</span>' : (m.status === 'current' ? '<span class="ms-badge cur">◉ 你在此程</span>' : '<span class="ms-badge ahead">○ 前方路程</span>');
      return `<div class="ms-card st-${m.status}">
        <div class="ms-seal">${E(m.seal)}</div>
        <div class="ms-body">
          <div class="ms-head"><b>第${E(m.num)}程 · ${E(m.title)}</b>${stTag}</div>
          <div class="ms-sub">${E(m.sub)}</div>
          ${m.status !== 'ahead' ? `<p class="ms-desc">${E(m.desc)}</p>` : '<p class="ms-desc muted">这一程的风光暂时不必急着赶路——先把手头的事理顺，走到那里时自然会看得清。</p>'}
          ${m.status === 'current' ? `<div class="ms-how">${E(m.howTo)}</div>` : ''}
        </div>
      </div>`;
    }).join('');

    const cardsHtml = st.cards.map(c => {
      if (!c.unlocked) {
        return `<div class="lore-card is-locked">
          <div class="lc-head"><span class="lc-seal">${E(c.order)}</span><div><b>风华残卷 · 第 ${c.order} 页（未亲历）</b><div class="lc-sub">亲历对应事件后，这里会展开原著与动画背后的故事</div></div></div>
          <div class="lc-lock-hint">${E(c.lockHint)}</div>
        </div>`;
      }
      const dayTxt = Sref().formatDay ? Sref().formatDay(c.unlockedDay) : ('第 ' + c.unlockedDay + ' 日');
      return `<div class="lore-card is-open">
        <div class="lc-head">
          <span class="lc-seal gold">${E(c.icon)}</span>
          <div><b>${E(c.title)}</b><div class="lc-sub">${E(c.sub)}</div></div>
          <span class="lc-tag">✦ 亲历已收录</span>
        </div>
        <div class="lc-story">${E(c.story)}</div>
        <div class="lc-meta">
          <div><span>原著坐标</span>${E(c.canonRef)}</div>
          <div><span>动画坐标</span>${E(c.animeRef)}</div>
        </div>
        <div class="lc-hook"><b>接着去看 ›</b> ${E(c.hook)}</div>
        <div class="lc-day">收录于 ${E(dayTxt)} · 第 ${E(c.order)} / ${st.total} 页</div>
      </div>`;
    }).join('');

    return `<div class="lore-wrap">
      <div class="gd-banner">
        <b>给第一次玩《凡人修仙传》的朋友：这里是你的「人生行路图」和「原著导览册」。</b><br/>
        <span style="font-size:13px;">上面告诉你这一生现在走到第几程、下一程大概去哪；下面把原著与动画里最精彩、最让人意难平的故事做成 12 页「风华录」。<strong>只有你亲手经历到那一幕，那一页才会展开</strong>——不会剧透你没经历过的剧情，每页还会告诉你对应原著哪一章、动画哪一段。</span>
      </div>
      <div class="lore-sec-title"><b>一、生涯行路图（当前切片六程）</b><span>${E(st.nextMs ? '当前最该留心的：' + st.nextMs.title.split(' · ')[0] : '六程皆已走完，山河任你游！')}</span></div>
      <div class="ms-list">${msHtml}</div>
      <div class="lore-sec-title" style="margin-top:18px;"><b>二、原著风华录（亲历名场面收集）</b><span class="lore-count-pill">已收录 ${st.unlockedCount} / ${st.total} 页</span></div>
      <div class="lore-progress-bar"><i style="width:${Math.round(st.unlockedCount / st.total * 100)}%"></i></div>
      <div class="lore-list">${cardsHtml}</div>
    </div>`;
  }

  FRX.Engine.Lore = { LORE_CARDS, MILESTONES, syncLoreUnlocks, getLoreState, markLoreViewed, loreHtml };
})(typeof globalThis !== 'undefined' ? globalThis : this);
