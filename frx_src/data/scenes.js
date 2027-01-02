/* 山河舆图节点、路程距离、场景画卷与可点热点（F6 距离交通铁则） */
(function (root) {
  'use strict';
  const FRX = root.FRX = root.FRX || {};
  FRX.Data = FRX.Data || {};

  // 位置节点：坐标用于山河舆图 SVG 落点（0~1000 × 0~620 画布）
  const NODES = {
    wuli: {
      id: 'wuli', name: '五里沟', sub: '韩家村 · 凡人乡土', x: 175, y: 425, qi: 0.55,
      faction: '世俗村落', region: 'jingzhou', kind: 'village',
      desc: '四面环山的穷山村，茅檐低小，溪水清浅。三叔当年就是从这里把你（或韩立）引荐出山。'
    },
    qingniu: {
      id: 'qingniu', name: '青牛镇', sub: '镜州凡市 · 药铺茶棚', x: 355, y: 355, qi: 0.62,
      faction: '世俗集镇', region: 'jingzhou', kind: 'town',
      desc: '离彩霞山四十里外的热闹集镇，药材行、铁匠铺、米行与茶棚俱全。南来北往的脚夫商客在这里歇脚，也是风声最杂的地方。'
    },
    caimen: {
      id: 'caimen', name: '彩霞山 · 七玄门', sub: '镜州武林魁首', x: 555, y: 215, qi: 0.92,
      faction: '七玄门', region: 'qixuan', kind: 'sect',
      desc: '镜州正道大派七玄门总坛所在，飞檐斗拱沿山势层叠而上。山下可闻演武呼喝，山上自有一番门规森严。'
    },
    shenshou: {
      id: 'shenshou', name: '神手谷', sub: '七玄门后山 · 百草幽深', x: 650, y: 118, qi: 1.15,
      faction: '七玄门（墨大夫神手谷）', region: 'qixuan', kind: 'valley',
      desc: '彩霞后山一处云雾缭绕的幽谷，谷内开辟百草园，药香四溢。谷深处一座青瓦后屋，是墨大夫独居之地。'
    },
    jiayuan: {
      id: 'jiayuan', name: '嘉元城 · 墨府', sub: '岚州大城 · 墨府与深宅', x: 865, y: 455, qi: 0.58,
      faction: '世俗豪商与墨府', region: 'jiayuan', kind: 'city',
      desc: '越国南部繁华大城，车水马龙。城内墨府高墙深院，主母严氏持家极严——城中近日正传有邪道高手逼迫墨府交出秘物。'
    },
    taiNan: {
      id: 'taiNan', name: '太南谷', sub: '岚州广贵城外四十里 · 太南小会', x: 730, y: 382, qi: 1.18,
      faction: '散修小会集市（青颜真人镇场）', shortFaction: '太南小会集市', region: 'lanzhou', kind: 'town',
      desc: '太南山腹中的隐秘山谷，每逢仙缘小会便聚集了数百名越国散修与中小修仙家族子弟。地摊沿溪谷铺开，灵石叮当作响，茶肆里各路人马交换着灵根、升仙令与门派收徒的真假消息。'
    },
    huangfeng: {
      id: 'huangfeng', name: '黄枫谷', sub: '建州西部太岳山脉 · 越国七派', x: 878, y: 146, qi: 1.38,
      faction: '黄枫谷', region: 'jianzhou', kind: 'sect',
      desc: '建州太岳山脉深处的仙家福地，牌楼高耸入云，山腰殿阁错落。谷内岳麓殿藏典籍丹方、地肺之火常年不熄，百药园梯田灵药成片；谷外坊市万宝楼与归途山林亦人来人往。'
    },
    tianxing: {
      id: 'tianxing', name: '天星宗坊市', sub: '元武国南境 · 炼器傀儡与秘店', x: 235, y: 96, qi: 1.35,
      faction: '天星宗仙门治下坊城', shortFaction: '天星宗坊市', region: 'yuanwu', kind: 'town',
      desc: '元武国南境依附天星宗而生的繁华仙坊，炼器作坊与机关傀儡铺子沿街林立，古方符箓、奇虫灵材一应俱全；深巷秘店时不时有罕见古物竞卖。'
    },
    yanling: {
      id: 'yanling', name: '燕翎堡', sub: '燕家堡 · 夺宝大会与秘境山门', x: 468, y: 76, qi: 1.28,
      faction: '越国燕氏家族领地', shortFaction: '燕家堡', region: 'jianzhou', kind: 'sect',
      desc: '越国修仙世家燕家的祖地基业。每逢家族夺宝大会与秘境开禁，各方宗门与家族修士云集，飞檐长廊张灯结彩；然而盛会繁华之下，堡主一脉与域外魔道的暗流正悄然交汇。'
    }
  };

  // 节点间连通边：walkDays 为普通步行天数（快马 muleFactor 折算且耗银两）
  const LINKS = [
    { a: 'wuli', b: 'qingniu', walkDays: 2 },
    { a: 'qingniu', b: 'caimen', walkDays: 4 },
    { a: 'caimen', b: 'shenshou', walkDays: 1 },
    { a: 'qingniu', b: 'jiayuan', walkDays: 24 },
    { a: 'wuli', b: 'caimen', walkDays: 5 },
    // 跨州商道：镜州—岚州商队单程约 12 天、盘缠约 40 两；岚州境内嘉元城往太南约 4 天；举荐队伍太南赴建州黄枫谷约 18 天
    { a: 'caimen', b: 'taiNan', walkDays: 12, longHaul: true, cartDays: 12, cartCoin: 40, walkCoin: 24, flyDays: 4, flyCoin: 3 },
    { a: 'taiNan', b: 'huangfeng', walkDays: 18, longHaul: true, cartDays: 18, cartCoin: 40, walkCoin: 32, flyDays: 6, flyCoin: 3 },
    { a: 'jiayuan', b: 'taiNan', walkDays: 4, cartDays: 4, cartCoin: 12 },
    { a: 'huangfeng', b: 'tianxing', walkDays: 26, longHaul: true, cartDays: 26, cartCoin: 45, walkCoin: 30, flyDays: 7, flyCoin: 4 },
    { a: 'taiNan', b: 'tianxing', walkDays: 22, longHaul: true, cartDays: 22, cartCoin: 40, walkCoin: 26, flyDays: 6, flyCoin: 3 },
    { a: 'tianxing', b: 'yanling', walkDays: 14, longHaul: true, cartDays: 14, cartCoin: 28, walkCoin: 18, flyDays: 4, flyCoin: 3 },
    { a: 'huangfeng', b: 'yanling', walkDays: 16, longHaul: true, cartDays: 16, cartCoin: 32, walkCoin: 20, flyDays: 5, flyCoin: 3 },
    { a: 'taiNan', b: 'yanling', walkDays: 15, longHaul: true, cartDays: 15, cartCoin: 28, walkCoin: 18, flyDays: 4, flyCoin: 3 }
  ];

  function findPath(fromId, toId) {
    if (fromId === toId) return { nodes: [fromId], walkDays: 0 };
    const queue = [[fromId]];
    const visited = new Set([fromId]);
    while (queue.length) {
      const path = queue.shift();
      const last = path[path.length - 1];
      for (const lk of LINKS) {
        let nxt = null;
        if (lk.a === last) nxt = lk.b;
        else if (lk.b === last) nxt = lk.a;
        if (!nxt || visited.has(nxt)) continue;
        const np = path.concat(nxt);
        if (nxt === toId) {
          let walkDays = 0;
          for (let i = 0; i < np.length - 1; i++) {
            const l = LINKS.find(x => (x.a === np[i] && x.b === np[i + 1]) || (x.b === np[i] && x.a === np[i + 1]));
            walkDays += l.walkDays;
          }
          return { nodes: np, walkDays };
        }
        visited.add(nxt);
        queue.push(np);
      }
    }
    return null;
  }

  // 场景画卷配置：每个场景的 SVG 画风主题与画面上可点击的热点（热点位置为画卷百分比 0~100）
  const SCENES = {
    shenshou: {
      title: '神手谷 · 药庐与百草园', art: 'valley',
      hotspots: [
        { id: 'hs_plot', label: '百草园药畦', x: 39, y: 78, action: 'openFarm', hint: '四畦药田 · 浇水配肥与绿液浇灌' },
        { id: 'hs_room', label: '药庐茅屋', x: 44, y: 48, action: 'openRoom', hint: '静坐修炼 · 炼丹 · 拆读札记与埋物暗格' },
        { id: 'hs_mo', label: '墨大夫后屋', x: 76, y: 40, action: 'openMoHouse', hint: '墨大夫居处 · 拜访请安或夜探' },
        { id: 'hs_hill', label: '后山老林', x: 86, y: 73, action: 'openBackHill', hint: '采药挖土 · 藏物秘境 · 林间动静' }
      ]
    },
    caimen: {
      title: '彩霞山 · 七玄门山门', art: 'sect',
      hotspots: [
        { id: 'ct_sq', label: '演武广场', x: 38, y: 74, action: 'openSquare', hint: '厉飞雨与七玄门弟子 · 门派声望' },
        { id: 'ct_hall', label: '议事正殿', x: 54, y: 38, action: 'openHall', hint: '马副门主 · 门内差事与赏赐' },
        { id: 'ct_gate', label: '山门牌坊', x: 78, y: 70, action: 'openTravelFromHere', hint: '下山赶路（打开山河舆图）' }
      ]
    },
    qingniu: {
      title: '青牛镇 · 长街市井', art: 'town',
      hotspots: [
        { id: 'qn_med', label: '回春堂药铺', x: 38, y: 76, action: 'openShop', data: 'pharmacy', hint: '孙药师坐馆 · 买药材种子丹方，出售药材' },
        { id: 'qn_wpn', label: '铁匠暗器铺', x: 47, y: 62, action: 'openShop', data: 'smith', hint: '短刃、袖箭、毒药、白玉盒、黄铜瓶' },
        { id: 'qn_tea', label: '悦来茶棚', x: 72, y: 60, action: 'openTeaHouse', hint: '听说书与江湖风声 · 收录《听闻录》情报' },
        { id: 'qn_shop', label: '杂货米行', x: 87, y: 43, action: 'openShop', data: 'grocery', hint: '辟谷干粮与灵石兑换（小额银钱换碎灵石）' }
      ]
    },
    wuli: {
      title: '五里沟 · 韩家茅檐', art: 'village',
      hotspots: [
        { id: 'wl_home', label: '韩家小院', x: 38, y: 74, action: 'openHomeVillage', hint: '韩父韩母 · 探亲休整与家常饭' },
        { id: 'wl_field', label: '村后自留地', x: 68, y: 68, action: 'openVillageFarm', hint: '两块薄凡田 · 只能种普通凡材药草' },
        { id: 'wl_hill', label: '村口老槐树', x: 82, y: 36, action: 'openBurialTree', hint: '树下深土 · 埋玉盒藏物与查看朱笔私标' }
      ]
    },
    taiNan: {
      title: '太南小会 · 溪谷坊市与茶肆', art: 'town',
      hotspots: [
        { id: 'tn_market', label: '太南坊市摊街', x: 38, y: 74, action: 'openTaiNan', data: 'market', hint: '灵石计价 · 符箓法器 · 鉴宝防骗与灵药换灵石' },
        { id: 'tn_tea', label: '溪畔茶肆散修席', x: 64, y: 58, action: 'openTaiNan', data: 'tea', hint: '万小山讲灵根之说 · 苦桑大师制符 · 青纹两面人心' },
        { id: 'tn_fair', label: '升仙门路告示处', x: 52, y: 34, action: 'openTaiNan', data: 'fair', hint: '越国七派与燕家收徒规矩 · 升仙令与散修门路' },
        { id: 'tn_road', label: '谷口商道', x: 86, y: 78, action: 'openTravelFromHere', hint: '打开山河舆图远行' }
      ]
    },
    huangfeng: {
      title: '黄枫谷 · 太岳仙门胜境', art: 'sect',
      hotspots: [
        { id: 'hf_sect', label: '执事殿 · 差事与月例', x: 46, y: 36, action: 'openSectLife', data: 'overview', hint: '宗门身份名籍 · 差事月例 · 入门配额处置 · 封禁告示' },
        { id: 'hf_farm', label: '百药园灵田', x: 32, y: 74, action: 'openBaiyaoFarm', hint: '百药园药徒灵田 · 种田收药与交园例' },
        { id: 'hf_yuelu', label: '岳麓殿与地肺之火', x: 62, y: 54, action: 'openSectLife', data: 'yuelu', hint: '许老藏室典籍 · 借地肺之火炼丹加火候' },
        { id: 'hf_wanbao', label: '谷外坊市万宝楼', x: 80, y: 72, action: 'openSectLife', data: 'wanbao', hint: '灵石货架 · 田卜离镇楼金光砖唯一以物易物' },
        { id: 'hf_wild', label: '谷外归途山林', x: 88, y: 40, action: 'openSectLife', data: 'wild', hint: '山林道径 · 归途风波（量力而行）' },
        { id: 'hf_blood', label: '血色禁地 · 试炼与兑丹', x: 18, y: 26, action: 'openSectLife', data: 'blood', hint: '五年一届入禁名额 · 五天禁地古圃采药 · 出禁清点与筑基丹门路' },
        { id: 'hf_road', label: '山门传送驿道', x: 12, y: 84, action: 'openTravelFromHere', hint: '打开山河舆图远行' }
      ]
    },
    jiayuan: {
      title: '嘉元城 · 墨府高墙', art: 'mansion',
      hotspots: [
        { id: 'jy_hall', label: '墨府正厅', x: 48, y: 46, action: 'openMoManorHall', hint: '主母严氏 · 求借暖阳宝玉的唯一门路' },
        { id: 'jy_inn', label: '城外悦来客栈', x: 39, y: 78, action: 'openInn', hint: '住店歇脚 · 打听嘉元城与欧阳飞天消息' },
        { id: 'jy_road', label: '长街官道', x: 79, y: 72, action: 'openTravelFromHere', hint: '离开嘉元城（打开山河舆图）' }
      ]
    },
    // 墨大夫后屋情境舞台用室内画卷
    mo_room: { title: '神手谷后屋 · 烛影药香', art: 'interior', hotspots: [] },
    battlefield: { title: '彩霞山山门 · 战火纷飞', art: 'war', hotspots: [] },
    manor_night: { title: '墨府后园 · 刀光夜影', art: 'night', hotspots: [] }
  };

  SCENES.tianxing = {
    title: '天星宗坊市 · 炼器长街与秘店', art: 'town',
    desc: '元武国南境依附天星宗而生的坊市大城，炼器作坊与傀儡铺子林立。城西深巷里时有不挂牌的秘店开竞卖会，城中齐氏炼器世家也在此经营铺面。',
    hotspots: [
      { id: 'tx_street', label: '炼器长街与机关兽铺', x: 24, y: 34, action: 'openSectLife', data: 'tianxing', hint: '傀儡机关兽 · 铁精 · 紫桂花老桩 · 符箓' },
      { id: 'tx_secret', label: '深巷秘店竞卖门廊', x: 58, y: 28, action: 'openSectLife', data: 'tianxing', hint: '古阵残器竞卖会 · 以药换药或灵石竞得' },
      { id: 'tx_qi', label: '齐氏炼器铺面', x: 80, y: 52, action: 'openSectLife', data: 'tianxing', hint: '结识齐云霄 · 五年改阵之约 · 千竹教风声' },
      { id: 'tx_cave_dir', label: '城外灵眼山场', x: 34, y: 74, action: 'openSectLife', data: 'estate', hint: '散修筑基后购地开辟灵泉洞府的去处' },
      { id: 'tx_road', label: '城外御器与驿道高台', x: 88, y: 84, action: 'openTravelFromHere', hint: '御器乘风或陆路跨州远行' }
    ]
  };
  SCENES.yanling = {
    title: '燕翎堡 · 盛会灯影与暗涌', art: 'town',
    desc: '燕家堡临山而建，白玉长街两侧旗幡招展。夺宝大会的擂台就设在中央演武坪，北面云雾深处是燕家世代看守的秘境山门；往西官道则通往越国腹地的灵矿脉。',
    hotspots: [
      { id: 'yl_arena', label: '夺宝大会演武坪', x: 42, y: 38, action: 'openSectLife', data: 'yanling', hint: '燕氏兄妹 · 法器彩头比试 · 战时灵材' },
      { id: 'yl_court', label: '驿馆茶肆与客院', x: 76, y: 30, action: 'openSectLife', data: 'yanling', hint: '同行女修 · 市井避居之人 · 小道消息' },
      { id: 'yl_secret', label: '燕家秘境方向山口', x: 22, y: 70, action: 'openSectLife', data: 's4war', hint: '秘境入口 · 越历79年前后风云突变' },
      { id: 'yl_mine', label: '西去灵矿矿务旗亭', x: 64, y: 76, action: 'openSectLife', data: 's4war', hint: '灵矿守卫征调 · 傀儡守阵与地下古遗迹' },
      { id: 'yl_road', label: '燕翎堡御器与官道台', x: 88, y: 62, action: 'openTravelFromHere', hint: '御器乘风或陆路离开燕翎堡' }
    ]
  };
  if (SCENES.huangfeng && !SCENES.huangfeng.hotspots.some(h => h.id === 'hf_cave')) {
    SCENES.huangfeng.hotspots.push({ id: 'hf_cave', label: '后脉灵眼之泉洞府', x: 21, y: 56, action: 'openSectLife', data: 'estate', hint: '灵眼泉开辟洞府 · 灵泉药田 · 护府阵法与金页参研' });
  }

  FRX.Data.Nodes = NODES;
  FRX.Data.Links = LINKS;
  FRX.Data.findPath = findPath;
  FRX.Data.Scenes = SCENES;

  // 山河舆图传送不可用，真实赶路按路径天数推进 advanceDays；骑马快行费银且缩短时间
  function edgeBetween(x, y) {
    return LINKS.find(l => (l.a === x && l.b === y) || (l.b === x && l.a === y));
  }
  function routeHasLongHaul(nodes) {
    if (!nodes || nodes.length < 2) return false;
    for (let i = 0; i < nodes.length - 1; i++) {
      const lk = edgeBetween(nodes[i], nodes[i + 1]);
      if (lk && (lk.flyDays || lk.longHaul)) return true;
    }
    return false;
  }
  FRX.Data.routeHasLongHaul = routeHasLongHaul;
  FRX.Data.calcTravel = function (fromId, toId, mode) {
    const p = findPath(fromId, toId);
    if (!p) return null;
    let factor = 1, coinPerDay = 0.15, label = '步行翻山';
    if (mode === 'cart') { factor = 0.68; coinPerDay = 0.65; label = '雇骡车官道'; }
    if (mode === 'horse') { factor = 0.4; coinPerDay = 1.2; label = '骑快马加鞭'; }
    if (mode === 'fly') { factor = 0.33; coinPerDay = 0.2; label = '御器乘风疾行'; }
    // 跨州长途边（或含跨州边的连续行程）：商队/赶路有约定俗成的单程日数与包干盘缠，御器飞行按修士脚力折算
    if (p.walkDays > 0 && routeHasLongHaul(p.nodes)) {
      let days, coin;
      if (mode === 'fly') {
        days = p.nodes.slice(0, -1).reduce((acc, nid, i) => {
          const lk = edgeBetween(nid, p.nodes[i + 1]);
          return acc + (lk.flyDays ? lk.flyDays : Math.max(1, Math.ceil(lk.walkDays * 0.33)));
        }, 0);
        days = Math.max(1, days);
        coin = +(days * 0.5 + 1).toFixed(1);
        label = '御器乘风疾行';
      } else if (mode === 'cart') {
        days = p.nodes.slice(0, -1).reduce((acc, nid, i) => {
          const lk = edgeBetween(nid, p.nodes[i + 1]);
          return acc + (lk.cartDays || Math.max(1, Math.ceil(lk.walkDays * 0.68)));
        }, 0);
        coin = p.nodes.slice(0, -1).reduce((acc, nid, i) => {
          const lk = edgeBetween(nid, p.nodes[i + 1]);
          return acc + (lk.cartCoin != null ? lk.cartCoin : Math.max(1, Math.ceil(lk.walkDays * 0.65)));
        }, 0);
        label = '商队结伴跨州（车行包干）';
      } else if (mode === 'horse') {
        days = Math.max(2, Math.ceil(p.walkDays * 0.45));
        coin = +(days * 1.8 + 4).toFixed(1);
        label = '骑快马跨州加鞭';
      } else {
        days = p.walkDays;
        coin = p.nodes.slice(0, -1).reduce((acc, nid, i) => {
          const lk = edgeBetween(nid, p.nodes[i + 1]);
          return acc + (lk.walkCoin != null ? lk.walkCoin : +(lk.walkDays * 0.15).toFixed(1));
        }, 0);
        coin = +coin.toFixed(1);
        label = '步行跨州赶路';
      }
      return { path: p.nodes, baseDays: p.walkDays, days, coin, label, longHaul: true };
    }
    const days = Math.max(1, Math.ceil(p.walkDays * factor));
    return { path: p.nodes, baseDays: p.walkDays, days, coin: +(days * coinPerDay).toFixed(1), label };
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
