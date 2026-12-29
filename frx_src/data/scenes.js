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
      id: 'jiayuan', name: '嘉元城 · 墨府', sub: '越国南部大城 · 单点终章场景', x: 865, y: 455, qi: 0.58,
      faction: '世俗豪商与墨府', region: 'jiayuan', kind: 'city',
      desc: '越国南部繁华大城，车水马龙。城内墨府高墙深院，主母严氏持家极严——城中近日正传有邪道高手逼迫墨府交出秘物。'
    }
  };

  // 节点间连通边：walkDays 为普通步行天数（快马 muleFactor 折算且耗银两）
  const LINKS = [
    { a: 'wuli', b: 'qingniu', walkDays: 2 },
    { a: 'qingniu', b: 'caimen', walkDays: 4 },
    { a: 'caimen', b: 'shenshou', walkDays: 1 },
    { a: 'qingniu', b: 'jiayuan', walkDays: 24 },
    { a: 'wuli', b: 'caimen', walkDays: 5 }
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

  FRX.Data.Nodes = NODES;
  FRX.Data.Links = LINKS;
  FRX.Data.findPath = findPath;
  FRX.Data.Scenes = SCENES;

  // 山河舆图传送不可用，真实赶路按路径天数推进 advanceDays；骑马快行费银且缩短时间
  FRX.Data.calcTravel = function (fromId, toId, mode) {
    const p = findPath(fromId, toId);
    if (!p) return null;
    let factor = 1, coinPerDay = 0.15, label = '步行翻山';
    if (mode === 'cart') { factor = 0.68; coinPerDay = 0.65; label = '雇骡车官道'; }
    if (mode === 'horse') { factor = 0.4; coinPerDay = 1.2; label = '骑快马加鞭'; }
    const days = Math.max(1, Math.ceil(p.walkDays * factor));
    return { path: p.nodes, baseDays: p.walkDays, days, coin: +(days * coinPerDay).toFixed(1), label };
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
