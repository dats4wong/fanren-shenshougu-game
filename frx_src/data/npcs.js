/* 核心与本地 NPC 模板库（每人三件套 desire/attachment/secret + 性格向量 + 真实家底账本） */
(function (root) {
  'use strict';
  const FRX = root.FRX = root.FRX || {};
  FRX.Data = FRX.Data || {};

  // 统一 Person 基础骨架字段：uid, name, isPlayerCharacter, isHanLiCanon, lingGen, rootKey, realm, layer, subStage,
  // hp, maxHp, mp, maxMp, silver, spiritStone, shenClarity, ageDays(或 age + birthDay), lifespanYears, inv(物品数组{id,count,ageYears}), location(nodeId)
  FRX.Data.NPC_TEMPLATES = [
    {
      uid: 'npc_hanli', name: '韩立', role: '神手谷医徒', isHanLi: true,
      rootKey: 'four', rootLabel: '四灵根（伪灵根）', faction: '七玄门 · 神手谷', location: 'shenshou',
      startAgeYears: 14.5, lifespanYears: 119, realm: '炼气', layer: 3, subStage: '初期',
      hp: 92, maxHp: 92, mp: 62, maxMp: 62, shenClarity: 100, spiritSense: 34,
      silver: 6.5, spiritStone: 2,
      inv: [ { id: 'pill_huanglong', count: 3 }, { id: 'pill_yangjing', count: 3 }, { id: 'seed_sanwu', count: 8 }, { id: 'seed_huanglong', count: 6 }, { id: 'poison_mihun', count: 2 }, { id: 'wpn_dutie', count: 3 } ],
      personality: { riskAversion: 98, greed: 40, pride: 55, loyalty: 65 },
      desire: '把《长春功》练出名堂，在暗藏凶险的神手谷里把命攥在自己手里',
      attachment: '五里沟那间漏雨的茅屋和爹娘粗糙的手',
      secret: '后山药园深处藏着一只小绿瓶（后埋土下遮布），以及他真正修到了第几层',
      portrait: 'hanli', robe: 'grey', knowsXianxia: false,
      bioTrace: '出生在五里沟一个普通农家，十岁经三叔引荐入七玄门，因体质被墨大夫挑进神手谷当医徒。'
    },
    {
      uid: 'npc_mo', name: '墨居仁', role: '神手谷主 · 人称墨大夫', isMo: true,
      rootKey: 'none', rootLabel: '世俗武学兼粗浅邪术', faction: '七玄门 · 神手谷', location: 'shenshou',
      startAgeYears: 58.2, lifespanYears: 60.05, realm: '凡人', layer: 0, subStage: '',
      hp: 165, maxHp: 165, mp: 30, maxMp: 30, shenClarity: 100, spiritSense: 28, soulPower: 43,
      silver: 380, spiritStone: 14,
      inv: [ { id: 'pill_jieyao', count: 1, special: 'mo_evilsilver' }, { id: 'pill_yangjing', count: 8 }, { id: 'poison_wutou', count: 5 }, { id: 'poison_mihun', count: 4 } ],
      personality: { riskAversion: 65, greed: 88, pride: 70, loyalty: 15 },
      desire: '在肉身枯朽前夺舍一具年轻有灵根的躯壳，延续他的仙缘梦',
      attachment: '远在嘉元城的墨府与几个女儿（嘴上不提，遗书却字字放不下）',
      secret: '识海内寄居着残魂余子童，一直在骗他也在互相利用；银瓶解药里掺了阳寿断绝的阴毒',
      portrait: 'mo', robe: 'dark', knowsXianxia: true,
      bioTrace: '早年是威震一方的神医兼武学奇才，后遭人暗算身中奇毒修为尽毁、寿元折损，遁入七玄门神手谷隐居，收养了铁奴（失神魂武仆）。'
    },
    {
      uid: 'npc_lifeiyu', name: '厉飞雨', role: '七玄门外门精锐', isLifei: true,
      rootKey: 'none', rootLabel: '未修仙 · 江湖武人', faction: '七玄门', location: 'caimen',
      startAgeYears: 17.5, lifespanYears: 62, realm: '凡人', layer: 0, subStage: '',
      hp: 138, maxHp: 138, mp: 0, maxMp: 0, shenClarity: 100, spiritSense: 12,
      silver: 42, spiritStone: 0,
      inv: [ { id: 'wpn_duanren', count: 1 }, { id: 'poison_mihun', count: 1 } ],
      personality: { riskAversion: 35, greed: 30, pride: 88, loyalty: 82 },
      desire: '压住抽髓丸的反噬，在七玄门里堂堂正正挣出一份功名',
      attachment: '门中他亏欠过的一位红颜与同生共死的兄弟',
      secret: '半年前为通过内门选拔偷服了禁药抽髓丸，如今每到阴雨冷天骨头缝像针扎一样疼，十年内恐寿元大折',
      portrait: 'lifei', robe: 'qixuan', knowsXianxia: false,
      bioTrace: '贫苦出身，凭一股狠劲在七玄门外门杀出名声，腰牌刻着“厉”字。'
    },
    {
      uid: 'npc_mafu', name: '马副门主', role: '七玄门副门主', faction: '七玄门', location: 'caimen',
      rootKey: 'none', rootLabel: '江湖武人', startAgeYears: 51, lifespanYears: 72,
      realm: '凡人', layer: 0, hp: 175, maxHp: 175, mp: 0, maxMp: 0, shenClarity: 100, spiritSense: 14,
      silver: 900, spiritStone: 0,
      inv: [ { id: 'wpn_duanren', count: 2 } ],
      personality: { riskAversion: 60, greed: 65, pride: 75, loyalty: 50 },
      desire: '借山门与野狼帮之争，压过门内李长老一脉',
      attachment: '他在门内经营二十多年的玄阴指一脉亲信',
      secret: '正派人前温文尔雅，袖中藏玄阴指寒毒，与山下几个豪绅有暗账往来',
      portrait: 'mafu', robe: 'dark', knowsXianxia: false
    },
    {
      uid: 'npc_sun', name: '孙药师', role: '青牛镇回春堂坐馆药师', faction: '世俗市井', location: 'qingniu',
      rootKey: 'none', rootLabel: '凡人', startAgeYears: 68, lifespanYears: 76.5,
      realm: '凡人', layer: 0, hp: 88, maxHp: 88, mp: 0, maxMp: 0, shenClarity: 100, spiritSense: 8,
      silver: 185, spiritStone: 3,
      inv: [ { id: 'book_sun_notes', count: 1 }, { id: 'pill_yangjing', count: 10 } ],
      personality: { riskAversion: 80, greed: 35, pride: 50, loyalty: 78 },
      desire: '把一辈子炮炙草药的心得留成一本真正能传世的手札',
      attachment: '十年前投了军、只寄回过两封家书独子',
      secret: '年轻时曾在彩霞后山采到过一株真正的百年三乌草，卖给了个腰挂木牌的古怪道人，换来第一桶金',
      portrait: 'sun', robe: 'brown', knowsXianxia: false,
      bioTrace: '在青牛镇回春堂坐馆四十载，镇上谁家娃娃发烧、谁家婆娘产后失调，都找他看过。'
    },
    {
      uid: 'npc_jinguang', name: '金光上人', role: '流落江湖的野修士', isJinguang: true,
      rootKey: 'triple', rootLabel: '三灵根（中人之资）', faction: '无门无派（受野狼帮重金礼聘）', location: 'qingniu',
      startAgeYears: 44, lifespanYears: 121, realm: '炼气', layer: 3, subStage: '后期',
      hp: 96, maxHp: 96, mp: 74, maxMp: 74, shenClarity: 100, spiritSense: 24, soulPower: 30,
      silver: 260, spiritStone: 18,
      inv: [ { id: 'fubao_sword_seal', count: 1, energyPool: 100 }, { id: 'talisman_huodan', count: 3 }, { id: 'talisman_jingang', count: 2 }, { id: 'pill_huanglong', count: 2 } ],
      personality: { riskAversion: 42, greed: 90, pride: 85, loyalty: 20 },
      desire: '仗着仙家手段在凡人地界受万人跪拜、捞足黄金灵石',
      attachment: '黑匣里那张画灰色小剑的剑符，和一拍护体的金光符罩',
      secret: '三尺侏儒，好金子如命；修炼多年止步炼气三层，靠黑匣剑符化作灰芒飞剑与护体金光在凡间作威作福。若遇法力远胜己者以驱物术隔空抹去灵力，剑符便会当场易主',
      portrait: 'jinguang', robe: 'goldrobe', knowsXianxia: true, hasShenxianLing: true,
      bioTrace: '对外自称秦叶岭叶家弟子，实为收重金替江湖帮派卖命的散修；受贾天龙三千至八千两黄金礼聘上彩霞山对付七玄门，性命关头又拿叶家名头求饶。'
    },
    {
      uid: 'npc_yanshi', name: '严氏', role: '嘉元城墨府主母', isYanshi: true,
      rootKey: 'none', rootLabel: '凡人', faction: '嘉元城墨府', location: 'jiayuan',
      startAgeYears: 36, lifespanYears: 75, realm: '凡人', layer: 0, hp: 78, maxHp: 78, mp: 0, maxMp: 0, shenClarity: 100, spiritSense: 10,
      silver: 2400, spiritStone: 0,
      inv: [ { id: 'item_warm_jade', count: 1 } ],
      personality: { riskAversion: 70, greed: 45, pride: 80, loyalty: 68 },
      desire: '守住墨府这份家业和几个女儿，不让墨大夫留下的烂摊子害了全家',
      attachment: '女儿墨彩环与压在她陪嫁箱底的暖阳宝玉',
      secret: '其实早已察觉到丈夫“外出访友”多年音信全无背后有鬼，对任何拿墨大夫信物上门的陌生人既盼又疑',
      portrait: 'yanshi', robe: 'maroon', knowsXianxia: false
    },
    {
      uid: 'npc_ouyang', name: '欧阳飞天', role: '独霸山庄庄主', isOuyang: true,
      rootKey: 'none', rootLabel: '凡人（横练霸王甲）', faction: '独霸山庄', location: 'jiayuan',
      startAgeYears: 43, lifespanYears: 94, realm: '凡人', layer: 0, subStage: '', hp: 240, maxHp: 240, mp: 0, maxMp: 0, shenClarity: 100, spiritSense: 18, soulPower: 16,
      silver: 860, spiritStone: 0,
      inv: [ { id: 'pill_yangjing', count: 3 } ],
      personality: { riskAversion: 25, greed: 72, pride: 88, loyalty: 20 },
      desire: '以独霸山庄为根基称雄越国南方武林，逼迫墨府与惊蛟会就范，扩张地下霸业',
      attachment: '独霸山庄基业与他那身刀枪不入的“霸王甲”横练硬功',
      secret: '纯凡人、体内无半分真元，外号“怒狮”，霸王甲刀枪难伤，第七弟子吴剑鸣安插在墨府；他不知仙家符宝厉害，见符箓灰芒来袭只当寻常暗器不闪不避',
      portrait: 'ouyang', robe: 'purple', knowsXianxia: false
    }
  ];

  // 本地生活型小 NPC（用来填充场景活人感与三件套对话，可攀谈、买卖、留痕）
  // Person 六件套中的稳定人格与身份特质（由 State.ensurePersonFields 幂等注入所有新老档具名 NPC）
  FRX.Data.NPC_TRAITS = {
    npc_hanli: { aliases: ['韩师弟', '韩神医'], functionSlot: '神手谷医徒与潜在的小瓶之主', uniqueCore: '韩立本人与小绿瓶秘密', fear: '秘密暴露引来仙家追杀、身边亲人受牵连', bottomLine: '绝不主动暴露小绿瓶与真实修为底牌' },
    npc_mo: { aliases: ['墨大夫', '墨神医'], functionSlot: '神手谷之主与夺舍谋局者', uniqueCore: '识海残魂余子童的秘密与墨府亲女', fear: '肉身阳寿先尽、夺舍反噬魂飞魄散', bottomLine: '绝不在未备足把握前提前撕破师徒脸皮' },
    npc_lifeiyu: { aliases: ['厉师兄', '厉公子'], functionSlot: '七玄门外门精锐与武道尖子', uniqueCore: '偷服抽髓丸的秘密与同生共死的兄弟情', fear: '抽髓丸秘密暴露被门规处置、骨痛废掉武功', bottomLine: '绝不拿兄弟性命去换自己苟活' },
    npc_mafu: { aliases: ['马副门主'], functionSlot: '七玄门副门主与玄阴指一脉首领', uniqueCore: '玄阴指寒毒传承与门内派系班底', fear: '门内失势被李长老一脉清算', bottomLine: '绝不在野狼帮未除尽时公开火并本门嫡系' },
    npc_sun: { aliases: ['孙老药师', '孙先生'], functionSlot: '青牛镇回春堂坐馆药师', uniqueCore: '炮炙手札心血与投军十年的独子', fear: '一生医术心得失传、独子战死异乡', bottomLine: '不拿假药劣药糊弄镇上病人' },
    npc_jinguang: { aliases: ['金光仙长', '秦叶岭叶家仙人'], functionSlot: '受重金礼聘的散修供奉', uniqueCore: '黑匣剑符与护体金光符的底牌', fear: '底牌灵力被更高明的修士隔空抹去', bottomLine: '绝不为凡人帮派卖命到赔上自己仙路性命' },
    npc_yanshi: { aliases: ['严夫人', '墨府主母'], functionSlot: '嘉元城墨府主事之人', uniqueCore: '女儿墨彩环与陪嫁暖阳宝玉', fear: '独霸山庄与魔道仇家吞并墨府、女儿遭祸', bottomLine: '绝不拿女儿安危和命根嫁妆去赌陌路人的许诺' },
    npc_ouyang: { aliases: ['欧阳庄主', '怒狮欧阳飞天'], functionSlot: '独霸山庄之主与越南武林霸主', uniqueCore: '横练霸王甲与吴剑鸣这枚暗棋', fear: '横练罩门被破、霸主基业一朝崩塌', bottomLine: '绝不对墨府余孽真正低头称臣' }
  };

  FRX.Data.LOCAL_FOLK = {
    qingniu: [
      { id: 'folk_liu', name: '茶博士老柳', role: '悦来茶棚掌柜兼说书人', age: 62, desire: '多听几段江湖秘闻好给茶客下酒', secret: '其实是把真消息卖给过路仙人的眼线', relationText: '一张嘴皮子把镜州半城消息都搅在他嘴里' },
      { id: 'folk_qian', name: '钱铁匠', role: '铁匠铺掌锤', age: 44, desire: '攒钱送小儿子去七玄门学武', secret: '前夜偷偷替一个蒙面人打了一批透骨袖箭', relationText: '胳膊比常人大腿粗，话少，手艺极扎实' }
    ],
    shenshou: [
      { id: 'folk_tong', name: '药童阿桑', role: '神手谷扫地杂役', age: 11, desire: '盼着韩立哥哥教他识两个字', secret: '半夜起夜时瞧见后屋窗户亮过一回古怪的光', relationText: '山里猎户家送来的娃儿，胆小，干活极勤快' }
    ],
    caimen: [
      { id: 'folk_chen', name: '陈师兄', role: '七玄门巡山武师', age: 29, desire: '在年终大比里排进前二十', secret: '欠了镇南赌坊十几两银子', relationText: '为人豪爽，巡山时最爱拉人说野狼帮最近的动静' }
    ]
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
