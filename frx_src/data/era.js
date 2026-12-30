/* 后台自走时代事件（ERA_BEATS）与真假传闻池：不派任务，按世界时钟触发并改写地区账本 */
(function (root) {
  'use strict';
  const FRX = root.FRX = root.FRX || {};
  FRX.Data = FRX.Data || {};

  // type: structural 结构性大势（必推） / pulse 周期节律；所有节点均不绑具名人物存活
  FRX.Data.ERA_BEATS = [
    {
      id: 'era_qixuan_tension', type: 'pulse', name: '镜州两道争锋渐紧',
      trigger: (S) => S.day >= 120,
      once: true, region: 'jingzhou', warDelta: 0,
      textWorld: '镜州地界近来商路不太平，七玄门与野狼帮在两州交界处连续吞并对方药田与炭窑，镇上镖局护镖费悄悄涨了价。',
      rumors: [
        { text: '“听说了么？野狼帮这次不知从哪儿请来一位仙风道骨的老爷，挥手就是一道金光，把七玄门的几个香主吓破了胆！”', truth: true },
        { text: '“我表舅在七玄门厨房当差，说门主根本不把野狼帮放眼里，三日内就要踏平他们总舵！”', truth: false }
      ]
    },
    {
      id: 'era_heisha_undercurrent', type: 'structural', name: '越京黑煞教暗流渐涌',
      trigger: (S) => S.day >= 14 * 365, // 韩立约 24 岁段：七派表面平稳期越京地下血祭网络方始暗中活动（修 10.8 岁误触发锚点）
      once: false, interval: 520, maxFire: 3, region: 'yuejing',
      textWorld: '遥远的越国京城方向传来几桩怪谈：一些在茶楼里谈论灵丹妙药的江湖术士忽然人间蒸发，城门口却贴出了“严访妖言惑众之徒”的皇榜。',
      rumors: [
        { text: '“走南线的商客说，越京贵人们最近迷上了一种能白日飞升的仙丹，半夜王府里常传出念经似的怪声。”', truth: true },
        { text: '“别信那个！我听说越京是要选秀女，跑掉的都是不愿进宫的逃婚女子，哪有什么妖怪！”', truth: false }
      ]
    },
    {
      id: 'era_xianmen_recruit', type: 'pulse', name: '越国仙门升仙传闻',
      trigger: (S) => S.day >= 640,
      once: true, region: 'jingzhou',
      textWorld: '有游方道士在太南一带开坛讲法，提到“升仙令”三字——据说那是古时七派祖师留给有缘人的仙门凭证，持令可径直拜入越国七派仙山，不必经升仙大会血拼。',
      rumors: [
        { text: '“仙家收徒看的不是什么刀枪棍棒，是娘胎里带的灵根！可有了古传升仙令，哪怕四灵根也能敲开仙门！”', truth: true },
        { text: '“我手里这块祖传玉佩就是升仙令，五十两银子便宜卖你，童叟无欺！”', truth: false }
      ]
    },
    {
      id: 'era_wolf_war_pre', type: 'structural', name: '野狼帮兵临彩霞山前哨',
      trigger: (S) => S.day >= 2730, // 韩立约 17.5 岁，大战前奏
      once: true, region: 'qixuan', warDelta: 1,
      textWorld: '彩霞山下连失两座哨卡，七玄门紧急召回外派弟子封山戒备。金风镇方向彻夜有马蹄声，难民开始往府城方向涌。',
      rumors: [
        { text: '“野狼帮帮主金狼已经放话，秋收前必破七玄门，那位金光仙长收了他八千两黄金和一座药山的孝敬！”', truth: true },
        { text: '“七玄门五位仙师已经下山摆了诛仙阵，野狼帮明天就得作鸟兽散，都散了吧！”', truth: false }
      ]
    },
    // 远期结构性大势：即便玩家闭关苟活几十年，时代也会真实翻覆
    {
      id: 'era_zhengmo_war', type: 'structural', name: '魔道六宗入侵越国（正魔大战爆发）',
      trigger: (S) => S.day >= 19 * 365, // 韩立约 29 岁段
      once: true, region: 'yueguo', warLevelSet: 4, priceMult: 2.2,
      textWorld: '【天下剧变】魔焰门、天煞宗、合欢宗、御灵宗、鬼灵门、千幻宗六宗大军分路攻入越国！七派连失三处灵矿，各城坊市药材与灵石价格一夜暴涨。',
      rumors: [
        { text: '“北边已经打成一锅粥了！七派到处强征炼气弟子守矿，去十个能回来三个就算命大！”', truth: true },
        { text: '“怕什么，掩月宗的仙姑们已经施下仙法冻住了魔道十万大军，咱们这儿马上就能太平。”', truth: false }
      ]
    },
    {
      id: 'era_liupai_beiqian', type: 'structural', name: '灵兽山倒戈 · 六派北迁入九国盟',
      trigger: (S) => S.day >= 21.3 * 365, // 韩立约 31 岁前后
      once: true, region: 'yueguo', factionChange: '鬼灵门等魔道势力', priceMult: 1.65,
      textWorld: '【越国易主】灵兽山临阵倒戈投向魔道，七派联军防线一夜崩塌！除灵兽山外六派放弃千年基业，率残部北迁北凉投奔九国盟。越国旧地城头换上了鬼灵门等魔道大旗。',
      rumors: [
        { text: '“黄枫谷、掩月宗都撤去北凉了！留在越国的老人说，如今没有魔道发的路引，连灵药都不能私卖。”', truth: true },
        { text: '“听说是七派主动把越国福地让给了魔道高人，自己修仙去了，根本没打败仗！”', truth: false }
      ]
    }
  ];
})(typeof globalThis !== 'undefined' ? globalThis : this);
