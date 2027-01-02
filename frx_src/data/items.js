/* 道具、丹药药理、丹方、符箓法器数据（严格对照汇编 F2 / 5.4 名称字典） */
(function (root) {
  'use strict';
  const FRX = root.FRX = root.FRX || {};
  FRX.Data = FRX.Data || {};

  const ITEMS = {
    // 种子
    seed_sanwu: { name: '三乌草籽', cat: 'seed', priceS: 0.8, desc: '凡材药种，耐寒，喜半阴湿润。可入药炼制黄龙丹。', herbId: 'herb_sanwu', isSpirit: false, growBaseYears: 3 },
    seed_huanglong: { name: '黄龙草种', cat: 'seed', priceS: 1.0, desc: '凡材药种，根茎赤黄，须厚土养分充足。', herbId: 'herb_huanglong', isSpirit: false, growBaseYears: 4 },
    seed_ku: { name: '苦莲花种', cat: 'seed', priceS: 1.2, desc: '凡材药种，气味清苦，喜干爽向阳。', herbId: 'herb_ku', isSpirit: false, growBaseYears: 3 },
    seed_wangyou: { name: '赤朱果核', cat: 'seed', priceS: 1.5, desc: '药果之核，果皮暗红，仁入药甘温。', herbId: 'herb_wangyou', isSpirit: false, growBaseYears: 5 },
    seed_qingling: { name: '青灵草灵籽', cat: 'seed', priceS: 6, priceLS: 2, desc: '低阶灵草种，须灵田水土且有灵力浇灌方能成活。', herbId: 'herb_qingling', isSpirit: true, growBaseYears: 5 },

    // 药材（收获时带 age 药龄字段，年份越久药力越厚）
    herb_sanwu: { name: '三乌草', cat: 'herb', priceS: 2.2, desc: '黄龙丹主辅药之一。年份足的三乌草药力浑厚。', tag: 'huanglong' },
    herb_huanglong: { name: '黄龙草', cat: 'herb', priceS: 2.6, desc: '黄龙丹主药之一，根茎断面金黄。', tag: 'huanglong' },
    herb_ku: { name: '苦莲花', cat: 'herb', priceS: 2.8, desc: '清苦去燥，炼制金髓丸的重要配伍。', tag: 'jinsui' },
    herb_wangyou: { name: '赤朱果', cat: 'herb', priceS: 3.2, desc: '果味甘醇，可中和丹火燥性，金髓丸与养精丹用材。', tag: 'jinsui' },
    herb_qingling: { name: '青灵草', cat: 'herb', priceS: 0, priceLS: 1.5, desc: '低阶灵草，含微弱天地灵气，引气后服之可助吐纳（非精纯丹药）。', isSpirit: true },

    // 丹药（严禁：聚气散/忘忧丹/小云雨诀；清灵散只解外毒）
    pill_huanglong: { name: '黄龙丹', cat: 'pill', priceS: 18, pillType: 'exp', baseExp: 115, toxic: 6, maxLayer: 10, desc: '基础炼气丹药。1~8层药力全效，9~10层递减，11层后彻底失效。长期服用生抗药性并淤积丹渣，清灵散解不了丹毒。' },
    pill_jinsui: { name: '金髓丸', cat: 'pill', priceS: 26, pillType: 'exp', baseExp: 145, toxic: 7, maxLayer: 10, desc: '温润培元的炼气丹药，与黄龙丹药性相近，效力略厚。11层后失效。' },
    pill_yangjing: { name: '养精丹', cat: 'pill', priceS: 14, pillType: 'heal', heal: 34, toxic: 4, desc: '疗伤回气血的丹药，服后伤势立缓。' },
    pill_bigu: { name: '辟谷丹', cat: 'pill', priceS: 4, pillType: 'food', toxic: 1, desc: '一粒可抵一月饭食，远行闭关必备（本切片按丹药服力计，日常食用扣一两银钱饭钱亦可）。' },
    pill_yinqi: { name: '引气散', cat: 'pill', priceS: 32, pillType: 'exp', baseExp: 80, toxic: 8, maxLayer: 2, desc: '助凡人引气入体的散剂，药性燥烈，仅对炼气一二层初引时有大助。' },
    pill_qingling: { name: '清灵散', cat: 'pill', priceS: 12, pillType: 'detox_outer', desc: '只解世俗外毒、蛇虫咬伤与迷药。对药渣丹毒、尸虫丸、阴毒一概无效！' },
    pill_jieyao: { name: '辛腥邪药丸', cat: 'pill', priceS: 0, pillType: 'evil_antidote', unsellable: true, desc: '自银瓶中倒出的暗褐药丸，气味辛腥刺鼻，隐隐泛着一股说不出的甜腥。绝非自炼可得。' },

    // 武器暗器与毒物
    wpn_duanren: { name: '精钢短刃', cat: 'weapon', priceS: 5, atkBonus: 8, desc: '百炼精钢匕首，贴身防身。' },
    wpn_feizhen: { name: '透骨铁莲子', cat: 'throw', priceS: 0.6, packSize: 10, atkBonus: 14, desc: '一囊十枚飞蝗铁莲子，机括齐发可破寻常护体硬功。' },
    wpn_dutie: { name: '喂毒袖箭', cat: 'throw', priceS: 1.8, packSize: 3, atkBonus: 22, poison: true, desc: '淬了乌头剧毒的三支袖箭，见伤口即入血。' },
    poison_wutou: { name: '乌头剧毒散', cat: 'poison', priceS: 3.5, desc: '剧毒砒霜与乌头混粉，可下在饮食茶水中，也可撒作毒烟。' },
    poison_mihun: { name: '迷魂软筋散', cat: 'poison', priceS: 4.5, desc: '无色无味的迷香药散，嗅之多者四肢酸软。' },

    // 修仙法器符箓（灵石计价）
    talisman_huodan: { name: '火弹符', cat: 'talisman', priceLS: 1.5, power: 38, mpCost: 8, desc: '低阶火弹符箓，激发后化赤火扑敌。炼气法力可催动。' },
    talisman_jingang: { name: '金刚符', cat: 'talisman', priceLS: 1.5, shield: 45, desc: '低阶护身符，激发一层淡金护膜抵挡兵刃法术。' },
    talisman_yufeng: { name: '御风符', cat: 'talisman', priceLS: 1.2, escapeBonus: 35, desc: '贴于腿上身轻如燕，极利赶路遁逃。' },
    talisman_dingshen: { name: '定神符', cat: 'talisman', priceLS: 3, soulShield: 18, desc: '镇心定神的灵符，于识海迷乱时护住一点灵台清明。' },
    item_feijian: { name: '精钢飞剑（下品法器）', cat: 'artifact', itemTier: 'faqi', priceLS: 9, atkBonus: 42, mpCost: 14, focusCost: 1.0, desc: '修仙者所用下品飞剑法器，需灵力与神识驱物方能离手伤人。' },
    item_qingjiaoqi: { name: '青蛟旗（法器）', cat: 'artifact', itemTier: 'faqi', priceLS: 55, atkBonus: 76, mpCost: 24, focusCost: 1.2, noShop: true, desc: '陆师兄随身旗形法器，旗面绣青蛟，祭出可化青蛟虚影缠斗困敌。原著第170章前后韩立斩杀陆师兄后缴获，坊市商号不挂牌出售。' },
    book_qichong: { name: '《天下奇虫》玉简', cat: 'book', priceS: 0, noShop: true, desc: '记载天下奇虫图鉴与培育线索的玉简，内有噬金虫相关记载。原著 E-044 韩立反杀御灵宗夺舍结丹修士后缴获的战利品（实物流转不凭空复制）。' },
    pill_zhuji: { name: '筑基丹', cat: 'pill', pillType: 'zhuji', priceLS: 0, unsellable: true, noShop: true, maxLayer: 13, desc: '以玉髓芝、紫猴花、天灵果三味主药配辅药炼成的夺天地造化之丹，坊市商号明面绝不挂牌出售。须在静室闭关中化开药力冲击筑基天门，连服边际递减；炼气后期方可尝试。' },
    fabao_lvhuangjian: { name: '绿煌剑（真法宝）', cat: 'fabao', itemTier: 'fabao', priceLS: 5000, power: 460, mpCost: 90, focusCost: 1.0, noShop: true, sealedUntilJiedan: true, desc: '剑身流转幽绿寒芒的上古修仙者法宝残器，内嵌原主神识烙印，绝非炼气、筑基修士所能驱使。结丹之前无可炼化入体，只可收入储物袋封存待结丹。' },
    item_jinzhibi: { name: '金竺笔', cat: 'tool', priceS: 48, priceLS: 5, noShop: true, desc: '金竺竹笔杆，笔毫极细而聚气，绘低阶符箓时走笔稳当。随身带着它参研符道，也更容易看出符纸成色与真伪。' },
    item_liebu: { name: '旧灰破布', cat: 'tool', priceS: 24, priceLS: 3, noShop: true, desc: '太南小会杂物摊上近乎白送的脏旧灰布。质地极轻极薄，隐约透出一丝极淡的古拙宝气——铺开来裹住随身物件时，似乎能把灵气收得干干净净，外面的探查却挡不住里面的气。' },
    book_qingxi: { name: '《青溪笔录》', cat: 'book', priceS: 36, priceLS: 4, noShop: true, desc: '越国前辈散修青溪真人游历各州留下的手记抄本，记有越国山川地理、七派山门方位、坊市行情与古禁传闻。买后可随时翻阅，在舆图与手札上留下地理批注。' },
    fubao_jingguangzhuan: { name: '金光砖符宝', cat: 'fubao', priceLS: 800, power: 150, mpCost: 42, energyPool: 100, focusCost: 1.0, desc: '万宝楼（田掌柜）镇楼符宝，符纸绘金色长砖，封存结丹修士法宝威能。原著韩立以两株千年灵草（千年黄精芝等）换得；炼气期无法神凝炼法仅能发挥十之一二威能，威能耗尽即作废，绝非寻常坊市贱卖之物。' },
    fubao_sword_seal: { name: '剑符', cat: 'fubao', priceLS: 0, power: 320, mpCost: 36, energyPool: 100, focusCost: 1.0, desc: '一张画着灰色小剑的奇特符箓，封存剑器威能。原为金光上人黑匣中祭出的灰芒杀招，凡人误认作飞剑；原著韩立以驱物术隔空抹去原主灵力夺得此符（第91-92章），后凭它斩杀怒狮欧阳飞天。炼气期仅能激发十之一二威能，威能耗尽符纸即化灰作废。' },

    // 特殊载体与信物
    // S2 血色禁地与筑基立道实物（三主药为灵材植株而非凡种；封岳战利品与银色书页均真实唯一流转，商城不挂牌）
    herb_yusui: { name: '玉髓芝', cat: 'herb', priceS: 0, priceLS: 32, isSpirit: true, noShop: true, desc: '血色禁地古圃特有的三百年以上芝草，芝盖温润如玉髓，乃炼制筑基丹不可或缺的主药之一。外界凡田极难培育。' },
    herb_zihou: { name: '紫猴花', cat: 'herb', priceS: 0, priceLS: 26, isSpirit: true, noShop: true, desc: '喜阴湿环境、花瓣呈紫猴仰头之态的奇花，生于血色禁地水泽阴僻处，是炼制筑基丹的三味主药之一。' },
    herb_tianling: { name: '天灵果', cat: 'herb', priceS: 0, priceLS: 24, isSpirit: true, noShop: true, desc: '灵木自然挂果十数年方得一熟的珍稀灵果，果香清甜沁人心脾，为筑基丹三味主药中最后一味。' },
    herb_lieyang: { name: '烈阳花', cat: 'herb', priceS: 0, priceLS: 18, isSpirit: true, noShop: true, desc: '花瓣赤红如燃炭、只向阳处开花的火属性灵草。菡云芝冒死深入血色禁地要采的便是此花。' },
    item_wuxue: { name: '封岳乌靴', cat: 'tool', priceLS: 45, noShop: true, fireproof: true, fameTag: ['天阙堡·封岳之物', '越国坊市小有名气'], desc: '封岳贴身穿着的一双妖兽皮乌靴，不惧雷火与寻常火焰，灌注真元后足下生风、遁速与脱身把握大增（逃亡几率+12%）。只是此物样式为天阙堡少数人熟知，穿着在外有被人认出的风险。' },
    fubao_fengyue: { name: '封岳残符宝', cat: 'fubao', priceLS: 260, power: 188, mpCost: 36, energyPool: 100, focusCost: 1.0, noShop: true, fireproof: true, desc: '原主人封岳气绝后，失去灵力维系而恢复成符箓形态的符宝。符面绘有暗金剑影，封存着结丹修士的一缕法宝威能；主人已死无法重新祭炼认主，只能靠符内残存威能耗一分少一分地使用，耗尽即化飞灰。' },
    item_yinshu: { name: '银色书页', cat: 'book', priceS: 0, priceLS: 0, unsellable: true, noShop: true, desc: '一页薄如蝉翼、非金非玉泛着淡淡银辉的书页，上面用古篆刻着《青元剑诀》与《三转重元功》的残缺行功图谱。原著韩立击杀巨剑门武痴后所得的奇宝（世间仅此一页，不可复制）。' },
    item_wangchen: { name: '无忧针与忘尘丹', cat: 'tool', priceS: 0, priceLS: 8, noShop: true, desc: '游方医修秘配的银针与蜡封药丸，以特定手法施针后喂服药丸，可让人暂忘半日内发生的事而不伤神智根本。坊市明面货架不售，只有行囊里真实备有此物才能对目击者使用。' },
    item_tianleizi: { name: '天雷子', cat: 'tool', priceS: 0, priceLS: 45, noShop: true, desc: '封印一丝雷霆之力的乌沉雷珠，封蜡一破掷出便轰然炸开紫白雷火，杀伤力极其恐怖（斗法中可直接掷出毁灭一击）。惟雷火过于狂暴，被它炸死之人储物袋连同丹瓶法器往往一同化为灰烬，只余不惧火的贴身硬物。' },
    mat_brass_vial: { name: '黄铜小瓶', cat: 'tool', priceS: 12, desc: '密封性极佳的黄铜瓶。可盛放小绿瓶中取出的液滴，延缓其自然挥发至一日（寻常瓷瓶玉瓶一刻钟即散）。' },
    box_baiyu: { name: '白玉盒', cat: 'container', priceS: 16, desc: '温润紧密的白玉匣子，内衬防潮绒布。将物品收入其中埋入土下，可隔世封存（丹药随岁月流失药性，铁器或锈，纸质或朽）。' },
    book_mo_notes: { name: '墨门《青囊医方残卷》', cat: 'book', priceS: 8, desc: '墨大夫收录的医方心得，内有二十余种凡药配伍。闲暇研读可精进药理。' },
    book_sun_notes: { name: '孙药师手批《炮炙札记》', cat: 'book', priceS: 0, unsellable: true, traceItem: true, desc: '边角写满小楷批注的旧册子：“丙申秋试此法，火急三分废两炉，改温火慢煨方成，徒儿切记……”研读后成丹率提升 8%，亦可传予后人。' },
    token_mo_letter: { name: '墨大夫随身私印与亲笔信', cat: 'token', priceS: 0, desc: '墨居仁生前所用的铜私印与一封早年手书，笔迹可证。拿去嘉元城墨府，严氏认得的。' },
    item_warm_jade: { name: '暖阳宝玉', cat: 'treasure', priceS: 0, unsellable: true, desc: '一块鸽卵大小、触手温热如暖阳初照的羊脂古玉。严氏命根嫁妆，相传唯此至阳宝玉可化尽墨门阴毒。' },
  // ---- v0.9.13 灵眼之泉洞府与齐辛五年之约（E-032～E-034）实物 ----
  puppet_beast: { name: '机关傀儡兽', cat: 'tool', priceLS: 18, desc: '天星宗炼器铺出品的兽形机关傀儡，以灵石驱动（出战每具耗灵石 2 块），受分神御傀上限约束。受损后需铁精与灵石修补；未学《大衍决》时最多稳定驱策 1 具。' },
  mat_tiejing: { name: '铁精', cat: 'tool', priceLS: 3.5, desc: '百炼精铁凝出的铁精锭，机关傀儡修补、洞府石室扩建与护府禁制固基都离不开它。' },
  seed_zigui: { name: '紫桂花老桩', cat: 'seed', priceLS: 6, herbId: 'herb_zigui', isSpirit: true, growBaseYears: 30, desc: '结灵紫桂花的数十年老桩苗，须栽在灵田之中。药龄随岁月增长；若以小绿瓶绿液浇灌，催满千年药龄后可作秘店换药重礼。' },
  herb_zigui: { name: '紫桂花', cat: 'herb', priceS: 0, priceLS: 9, isSpirit: true, noShop: true, desc: '紫花成串、异香凝而不散的灵药，药性醇厚温和，是炼制高阶灵丹与古方的上选佐药。满千年药龄者更是罕见难求。' },
  array_wuxing: { name: '残缺颠倒五行阵', cat: 'tool', priceS: 0, priceLS: 0, unsellable: true, noShop: true, fireproof: true, desc: '残缺的上古五行大阵阵图、阵旗与阵盘一箱。绝非随身携带的护身符：须在固定洞府地界花灵石布阵眼，八门生克尚缺一角。元武国齐云霄或可补其残缺。' },
  array_wuxing_v2: { name: '改进后的颠倒五行阵', cat: 'tool', priceS: 0, priceLS: 0, unsellable: true, noShop: true, fireproof: true, desc: '经齐云霄五年精研补齐生克残缺的颠倒五行大阵。仍属布地型阵法：布在洞府可大幅提升护府防御与藏形之能，搬迁须拆阵重布。' },
  book_dayan: { name: '《大衍决》古玉简', cat: 'book', priceS: 0, priceLS: 0, unsellable: true, noShop: true, fireproof: true, desc: '千竹教分神御傀核心功法《大衍决》的古玉简，烙有原著传承神识韵律。世间仅此一枚（贴身玄铁匣封存，雷火难毁）。研读可练成分神御傀法门。' },
  egg_blood_spider: { name: '血玉蜘蛛卵', cat: 'tool', priceS: 0, priceLS: 0, unsellable: true, noShop: true, fireproof: true, desc: '灵矿古遗迹深处伴生的血玉蜘蛛卵（须仔细辨别：此虫是血玉蜘蛛，绝非传说中的噬金虫）。世间仅得 2 枚，珍惜非常，坊市寻常货架绝无此物。需灵石与养精丹温养孵育，灵蛛认主更需慢功。' },
  token_dayan_shift: { name: '大挪移令', cat: 'tool', priceS: 0, priceLS: 0, unsellable: true, noShop: true, fireproof: true, desc: '灵矿古修士遗迹五色古骸手中紧握的斑驳古令，世间仅此一枚。上古跨海域大传送所必需的定位信物，不可出售或仿制。' },
  pearl_wuse: { name: '五色小圆珠', cat: 'tool', priceS: 0, priceLS: 0, unsellable: true, noShop: true, fireproof: true, desc: '五色古骸骸骨旁伴生的五色小圆珠。此乃洗炼灵根的百年水磨慢功奇物，须以真元长年累月温养，绝不可吞服一粒便洗成天灵根。' },
  book_dayan_copy: { name: '《大衍决》手抄副本', cat: 'book', priceLS: 40, noShop: true, fireproof: true, desc: '依原玉简逐字摹写的手抄副本（不含原玉简的神识烙印，参悟入门须多花一倍时日）。抄本不能再辗转复印。' },
  item_jinshu: { name: '金色书页', cat: 'book', priceS: 0, priceLS: 0, unsellable: true, noShop: true, fireproof: true, desc: '一页金光隐隐的古篆薄页，出自李化元藏室，与血色禁地的银色书页本是一套上下篇。非金非玉，世间仅此一页。' },
  pill_peiyuan: { name: '培元古丹', cat: 'pill', pillType: 'peiyuan', priceLS: 0, priceS: 0, unsellable: true, noShop: true, toxic: 4, desc: '雷万鹤所授非传于坊市的古方炼成，专为筑基修士温养液化真元、疏通丹渣淤结。炼气小辈服用恐难消受猛力。' },
  };

  // 丹方（配比与最低年份门槛，黄紫天三主药本圈禁售凡田无种）


  const RECIPES = {
    pill_huanglong: {
      name: '黄龙丹', herbIds: ['herb_sanwu', 'herb_huanglong'], minYears: [3, 3], count: 2,
      auxText: '辅配一味清心苦莲花叶尖（自动取一株药龄≥1年苦莲花或药渣替）',
      desc: '三乌草与黄龙草合炼，年份越足成丹越纯、越少丹渣。'
    },
    pill_jinsui: {
      name: '金髓丸', herbIds: ['herb_ku', 'herb_wangyou'], minYears: [3, 4], count: 2,
      auxText: '辅以微量三乌草粉调和',
      desc: '苦莲花与赤朱果配伍，温养经脉，药力温和。'
    },
    pill_yangjing: {
      name: '养精丹', herbIds: ['herb_sanwu', 'herb_wangyou'], minYears: [1, 2], count: 2,
      auxText: '普通凡草佐使即可',
      desc: '凡间上等伤药，亦可调理修士气血暗伤。'
    }
  };

  FRX.Data.Items = ITEMS;
  FRX.Data.Recipes = RECIPES;
  FRX.Data.itemLabel = function (id, entry) {
    const it = ITEMS[id];
    if (!it) return String(id);
    if (id.startsWith('herb_') && entry && typeof entry.ageYears === 'number') {
      return it.name + '（' + Math.floor(entry.ageYears) + '年药龄）';
    }
    if (id === 'puppet_beast' && entry && typeof entry.durability === 'number') {
      return it.name + '（完好度 ' + Math.round(entry.durability) + '%）';
    }
    return it.name;
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
