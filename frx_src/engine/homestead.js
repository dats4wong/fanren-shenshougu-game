(function (root) {
  'use strict';
  const FRX = (root.FRX = root.FRX || {});
  FRX.Engine = FRX.Engine || {};

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function me(S) { return S.people[S.playerUid]; }
  function Sref() { return FRX.Engine.State; }
  function addLog(S, text) { try { Sref().addLifeLog(S, S.playerUid, text); } catch (e) {} }

  // ==================== 基业路线常量（对齐正典定稿 v1.0） ====================
  const TIERS = [
    { tier: 1, name: '茅屋凡田', costSilver: 0, costStone: 0,
      desc: '墨大夫交给你的旧圃舍与四畦药田，一切靠双手操持，水土长速照旧。',
      perk: '基础种植 · 无额外加成', unlock: '' },
    { tier: 2, name: '修葺圃舍 · 垒土护苗', costSilver: 12, costStone: 0,
      desc: '翻修漏雨的偏棚与圃墙，垄上垒土护住地力。神手谷药田每日养分流失减少两成，偏棚也能安顿帮工杂役吃住。',
      perk: '养分日流失减两成 · 解锁雇杂役', unlock: '可雇药园杂役「小栓」包月代管' },
    { tier: 3, name: '引山泉入渠 · 活水浇园', costSilver: 26, costStone: 0,
      desc: '在后山凿一道细石渠把活山泉水引进药田，哪怕人离开一二十天，田里也比往日保水耐旱。',
      perk: '水分日流失再减两成半 · 药龄长速 +8%', unlock: '药田水土底子稳，远行短闭关不易枯' },
    { tier: 4, name: '布聚灵小阵 · 地脉养身', costSilver: 52, costStone: 0,
      desc: '请懂行的人在田埂四角埋下聚灵阵石，引微弱地脉灵气滋养根苗，药草长得比寻常田里精神得多。',
      perk: '药龄自然长速提升至 1.2 倍', unlock: '解锁购置「机关木傀」永久零月钱代管' },
    { tier: 5, name: '辟灵田小洞天 · 四时长春', costSilver: 100, costStone: 10,
      desc: '以灵石布阵、厚土叠壤，把神手谷药园辟成一方小天地。四时如春、灵雾自润，往后便是闭关数年，园中药草也长青不枯。',
      perk: '药龄长速提升至 1.38 倍 · 灵阵自养免人管', unlock: '水土自动托底，彻底解放双手' }
  ];

  const PATRONS = [
    { key: 'sun', name: '孙药师', role: '青牛镇回春堂 · 买卖主家',
      perks: { 1: '厚利黄龙草专单解锁 + 赏银加一成', 2: '三枚金髓丸高价托炼单解锁', 3: '赏银加一成 · 最信得过的供货人' } },
    { key: 'qxm', name: '外院执事', role: '七玄门外院 · 差事管事',
      perks: { 1: '药库清账轻省肥差解锁 + 赏钱加一成', 2: '差事赏钱加一成 · 执事处处照拂', 3: '赏钱加一成 · 外院有你一号老熟人' } },
    { key: 'bang', name: '陈账房', role: '青牛镇镖行 · 管账先生',
      perks: { 1: '私银短镖押运单解锁 + 赏钱加一成', 2: '押运赏钱加一成 · 账目往来极放心', 3: '赏钱加一成 · 镖行走亲带友只认你' } },
    { key: 'lifei', name: '厉飞雨', role: '同门挚友 · 私交情谊',
      perks: { 1: '他念你救命情谊，配止痛药时倒贴你三两药本', 2: '私交深厚 · 配药倒贴三两药本照给', 3: '私交过命 · 配药倒贴三两药本照给' } }
  ];

  function trustLevel(score) {
    if (score >= 20) return { idx: 3, name: '贴己老主顾', min: 20, nextAt: null };
    if (score >= 10) return { idx: 2, name: '信得过主顾', min: 10, nextAt: 20, nextName: '贴己老主顾' };
    if (score >= 4) return { idx: 1, name: '回头熟客', min: 4, nextAt: 10, nextName: '信得过主顾' };
    return { idx: 0, name: '初打交道', min: 0, nextAt: 4, nextName: '回头熟客' };
  }

  function ensure(S) {
    if (!S.homestead) {
      S.homestead = {
        baseTier: 1, showRoutes: false, originDay: S.day, ownerUid: S.playerUid,
        caretaker: { active: false, type: null, paidUntilDay: 0, startedDay: 0 },
        trust: { sun: 0, qxm: 0, bang: 0, lifei: 0 },
        letters: [], flags: {}, remitCount: 0, lastRemitDay: -999, letterSeq: 0,
        runStat: { water: 0, fert: 0, heal: 0, boyStopped: false }
      };
    }
    const h = S.homestead;
    if (typeof h.originDay !== 'number') h.originDay = S.day;
    if (!h.ownerUid) h.ownerUid = S.playerUid;
    if (h.ownerUid !== S.playerUid) {
      // 跨世投胎：新旧角色无身份/资产直接关联，家书爹娘、主顾信誉、代管契约与药园基业均不跨世继承
      h.ownerUid = S.playerUid; h.originDay = S.day; h.baseTier = 1; h.letters = [];
      h.flags = {}; h.remitCount = 0; h.lastRemitDay = -999;
      h.trust = { sun: 0, qxm: 0, bang: 0, lifei: 0 };
      h.caretaker = { active: false, type: null, paidUntilDay: 0, startedDay: 0 };
      h.runStat = { water: 0, fert: 0, heal: 0, boyStopped: false };
    }
    if (typeof h.baseTier !== 'number') h.baseTier = 1;
    if (typeof h.showRoutes !== 'boolean') h.showRoutes = false;
    if (!h.caretaker) h.caretaker = { active: false, type: null, paidUntilDay: 0, startedDay: 0 };
    if (!h.trust) h.trust = { sun: 0, qxm: 0, bang: 0, lifei: 0 };
    ['sun', 'qxm', 'bang', 'lifei'].forEach(k => { if (typeof h.trust[k] !== 'number') h.trust[k] = 0; });
    if (!Array.isArray(h.letters)) h.letters = [];
    if (!h.flags) h.flags = {};
    if (typeof h.remitCount !== 'number') h.remitCount = 0;
    if (typeof h.lastRemitDay !== 'number') h.lastRemitDay = -999;
    if (typeof h.letterSeq !== 'number') h.letterSeq = h.letters.length;
    if (!h.runStat) h.runStat = { water: 0, fert: 0, heal: 0, boyStopped: false };
    return h;
  }

  // ==================== 药田水土与长速倍率（第 1 阶恒为 1，零回归） ====================
  function nutrientLossMult(S, pl) {
    if (!pl || pl.where !== 'shenshou') return 1;
    return ensure(S).baseTier >= 2 ? 0.8 : 1;
  }
  function moistureLossMult(S, pl) {
    if (!pl || pl.where !== 'shenshou') return 1;
    return ensure(S).baseTier >= 3 ? 0.75 : 1;
  }
  function plotGrowMult(S, pl) {
    if (!pl || pl.where !== 'shenshou') return 1;
    const h = ensure(S);
    const base = [1, 1, 1.08, 1.2, 1.38][Math.min(4, Math.max(0, h.baseTier - 1))] || 1;
    const puppetMult = (h.baseTier < 5 && h.caretaker.active && h.caretaker.type === 'puppet') ? 1.02 : 1;
    return +(base * puppetMult).toFixed(4);
  }

  // ==================== 每日钩子（代管与家书） ====================
  function tendPlots(S, mode) {
    const h = ensure(S);
    let watered = 0, ferted = 0, healed = 0;
    S.plots.forEach(pl => {
      if (pl.where !== 'shenshou' || !pl.herbId) return;
      if (mode === 'array') {
        if (pl.moisture < 58) { pl.moisture = Math.max(pl.moisture, 64); watered++; }
        if (pl.nutrient < 52) { pl.nutrient = Math.max(pl.nutrient, 58); ferted++; }
      } else {
        if (pl.moisture < 52) { pl.moisture = 78; watered++; }
        if (pl.nutrient < 32) { pl.nutrient = 55; ferted++; }
        if (mode === 'puppet' && pl.wilt && healed < 1) { pl.wilt = false; healed++; }
      }
    });
    h.runStat.water += watered;
    h.runStat.fert += ferted;
    h.runStat.heal += healed;
  }

  function pushLetter(S, cfg) {
    const h = ensure(S);
    const existIdx = h.letters.findIndex(l => l.key === cfg.key);
    const item = Object.assign({
      id: 'fam_l_' + (cfg.key) + '_' + (++h.letterSeq),
      day: S.day, deliverDay: cfg.deliverDay || S.day,
      delivered: (cfg.deliverDay || S.day) <= S.day,
      read: false, warmClaimed: false, giftName: '', giftNote: ''
    }, cfg);
    if (existIdx >= 0) h.letters[existIdx] = item; else h.letters.unshift(item);
    return item;
  }

  function postDayTick(S, notes) {
    const h = ensure(S);
    const p = me(S);
    if (!p || p.dead) return;

    // 1. 杂役包月工钱到期：未续包自动停工回乡（不扣负钱）
    if (h.caretaker.active && h.caretaker.type === 'herbBoy' && S.day >= h.caretaker.paidUntilDay) {
      h.caretaker.active = false;
      h.runStat.boyStopped = true;
      const msg = '药园杂役小栓的三十日工钱今日期满，见你还没续包，便来辞行收拾包袱回乡帮农了（回神手谷药田后可随时再雇他）。';
      addLog(S, msg);
      if (notes) notes.push(msg);
    }

    // 2. 已到邮程的家书投递入匣
    let arrived = 0;
    h.letters.forEach(l => {
      if (!l.delivered && S.day >= l.deliverDay) {
        l.delivered = true; l.day = S.day; arrived++;
      }
    });
    if (arrived > 0) {
      addLog(S, '山下捎来家书了（' + arrived + ' 封新信已送到手边——点顶栏「家书」印章或手札「家书旧物」即可拆阅）。');
    }

    // 3. 第一封家书：进山半个多月后，家里托相熟采药人捎来布鞋与平安字条
    if (!h.flags.firstAutoDone && (S.day - h.originDay) >= 18) {
      h.flags.firstAutoDone = true;
      const isHan = !!(S.mode === 'hanli' || p.isHanLi);
      const body = isHan
        ? '立儿亲启：这封信是托村里认字的张先生代写的。听捎信的人说你在七玄门山上吃得着饭、有师父管着，爹娘心里就踏实了一半。山里比家里冷，给你捎去一双你娘熬了几夜新纳的千层底布鞋，鞋底纳得厚，走山路不硌脚；还有一包她腌的咸菜，你小时候最爱就着吃。家里的庄稼今年还过得去，你爹身子也硬朗，切莫把你的月钱往家里捎，自己在外把身子骨照看牢，吃饱穿暖最要紧。'
        : '孩儿亲启：自打你进山学本事，家里那扇木门你娘每天都要多看两眼。托进山的采药人给你捎一双新纳的布鞋和一包晒干的红枣，山上练功再累，鞋合脚、肚子暖，人就有劲。爹娘在家都好，家里几分薄田还种得过来，你在师门听师父话、跟师兄弟好好相处，逢年过节若得空，捎个平安口信回来就成。';
      pushLetter(S, {
        key: 'first', title: '山下捎来的千层底布鞋与平安字条', from: '家里爹娘（托相熟采药人捎带）',
        body, giftName: '娘纳的千层底布鞋',
        giftNote: '一针一线纳得极密实。你把鞋放在枕边看了许久，鞋底还带着家里灶屋特有的烟火气。'
      });
      addLog(S, '山下一同进山的相熟采药人捎来家里的一小包东西：一双娘亲手纳的新布鞋、一包咸菜，还有一封托人代写的平安字条（点顶栏「家书」印章拆阅）。');
    }

    // 4. 满一年后的岁月家书：酱菜缸与爹娘鬓边的白发
    if (!h.flags.year1AutoDone && (S.day - h.originDay) >= 360) {
      h.flags.year1AutoDone = true;
      const body = h.remitCount > 0
        ? '我的儿：转眼你离家学艺又快一年了。家里新翻盖的青砖瓦房今年冬天一点儿风也灌不进来，村里人都夸我家出了个孝顺又能干的后生。爹娘没什么大本事，就把院里酱菜缸又腌满了一坛，晒在屋檐下，只盼你哪天得空回来尝尝家里的味道。只是岁月不饶人，爹写字的手抖得厉害，你娘头上白头发也比去年多了好些。儿啊，在外莫太拼命，平安比什么都值钱。'
        : '我的儿：山上冷下来了吧？家里今年的收成都入了仓，娘腌了一坛酱菜放在屋檐下，说你最爱这个味儿，留着给你过年回来下饭。家里一切都好，就是你爹前些日子上山砍柴闪了腰，歇了几天已能下地，你别挂念，也别冒险赶回来耽误师门功课。爹娘老了，别的不图，就图你在外平平安安、身板结实。';
      pushLetter(S, {
        key: 'year1', title: '一年后家里捎来的酱菜与挂念', from: '家里爹娘',
        body, giftName: '屋檐下的酱菜坛',
        giftNote: '油纸封口解开，是熟悉的咸香。原来山下的一整年，在你埋头苦修的日子里也这样不紧不慢地流过去了。'
      });
      addLog(S, '家里又托人捎来一封书信，随信还有一坛你小时候爱吃的腌酱菜（顶栏「家书」印章可拆阅）。');
    }
  }

  function flushRunSummary(S, report) {
    if (!S.homestead) return;
    const h = ensure(S);
    const st = h.runStat;
    if (report && report.daysPassed >= 7 && (st.water > 0 || st.fert > 0 || st.heal > 0 || st.boyStopped)) {
      const h2 = ensure(S);
      const who = h2.baseTier >= 5 ? '小洞天灵阵' : (h2.caretaker.type === 'puppet' && (st.water > 0 || st.fert > 0) ? '机关木傀' : '杂役小栓');
      const parts = [];
      if (st.water > 0) parts.push('浇了 ' + st.water + ' 回水');
      if (st.fert > 0) parts.push('上了 ' + st.fert + ' 次草木灰肥');
      if (st.heal > 0) parts.push('翻土救回 ' + st.heal + ' 畦病弱药苗');
      let line = '';
      if (parts.length) line = '这 ' + report.daysPassed + ' 日静修，' + who + '替你' + parts.join('、') + '，神手谷药田水土周全';
      if (st.boyStopped) line += (line ? '；' : '') + '杂役小栓中途工钱期满回乡帮农了';
      if (line) {
        line += '。';
        report.notes.push(line);
        addLog(S, '静修出定，翻看药园账本：' + line);
      }
    }
    h.runStat = { water: 0, fert: 0, heal: 0, boyStopped: false };
  }

  // ==================== 基业升级与代管雇佣 ====================
  function nextTierCfg(S) {
    const t = ensure(S).baseTier;
    return t < 5 ? TIERS[t] : null; // TIERS 下标 t 即 tier=t+1 的配置
  }

  function upgradeInfo(S) {
    const h = ensure(S), p = me(S);
    const nx = nextTierCfg(S);
    if (!nx) return { can: false, maxed: true, reason: '神手谷基业五阶已臻圆满，四时长春无需再修。' };
    if (p.location !== 'shenshou') {
      return { can: false, reason: '需人在神手谷现场督工修葺（当前身处外地，可先回谷）' };
    }
    if (p.silver < nx.costSilver) {
      return { can: false, reason: '盘缠还差 ' + (nx.costSilver - p.silver).toFixed(1) + ' 两（去差事榜接单或卖药可攒）' };
    }
    const stone = p.spiritStone || 0;
    if (nx.costStone > 0 && stone < nx.costStone) {
      return { can: false, reason: '还差灵石 ' + (nx.costStone - stone) + ' 块（入修仙坊市交易或仙缘际遇可得）' };
    }
    return { can: true, reason: '当场结算工料，即刻动工' };
  }

  function doUpgrade(S) {
    const chk = upgradeInfo(S);
    if (!chk.can) return { ok: false, msg: chk.reason };
    const h = ensure(S), p = me(S), nx = nextTierCfg(S);
    p.silver = +(p.silver - nx.costSilver).toFixed(1);
    if (nx.costStone) p.spiritStone = (p.spiritStone || 0) - nx.costStone;
    h.baseTier = nx.tier;
    const msg = '你花 ' + nx.costSilver + ' 两银钱（' + (nx.costStone ? '另付灵石 ' + nx.costStone + ' 块，' : '') + '督工半月操持妥当），药园基业晋至第' + ['', '壹', '贰', '叁', '肆', '伍'][nx.tier] + '阶「' + nx.name + '」——' + nx.perk + '。';
    addLog(S, msg);
    return { ok: true, msg };
  }

  function hireInfo(S) {
    const h = ensure(S), p = me(S);
    const ct = h.caretaker;
    if (h.baseTier < 2) {
      return { can: false, activeBoy: false, btnText: '雇药园杂役代管（需先晋至第贰阶修葺圃舍）', reason: '旧茅屋没处给杂役落脚，先把圃舍修葺好（需银 12 两）' };
    }
    if (ct.active && ct.type === 'puppet') {
      return { can: false, activeBoy: false, isPuppet: true, btnText: '机关木傀长期值守中（无需月钱）', reason: '木傀日夜看护，无需再雇杂役' };
    }
    if (p.location !== 'shenshou') {
      return { can: false, activeBoy: false, btnText: '需人在神手谷出面雇人安顿', reason: '请人帮工得你本人回谷当面立字据、安顿铺盖' };
    }
    const left = ct.active ? Math.max(0, ct.paidUntilDay - S.day) : 0;
    if (p.silver < 4) {
      return { can: false, activeBoy: ct.active && ct.type === 'herbBoy', leftDays: left,
        btnText: '续包杂役一月（包月银 4 两，还差 ' + (4 - p.silver).toFixed(1) + ' 两）',
        reason: '包月工钱四两难凑，先接一两单差事挣足盘缠' };
    }
    const text = (ct.active && ct.type === 'herbBoy')
      ? '续包小栓一月（银 4 两，剩余 ' + left + ' 天顺延）'
      : (ct.type === 'herbBoy' ? '重新雇回小栓（包月银 4 两）' : '雇药园杂役代管（包月银 4 两）');
    return { can: true, activeBoy: ct.active && ct.type === 'herbBoy', leftDays: left, btnText: text, reason: '每日自动浇水保湿、上草木灰肥，但不替你收药或滴绿液' };
  }

  function doHireOrRenew(S) {
    const chk = hireInfo(S);
    if (!chk.can) return { ok: false, msg: chk.reason };
    const h = ensure(S), p = me(S);
    const prevEnd = (h.caretaker.type === 'herbBoy') ? h.caretaker.paidUntilDay : 0;
    p.silver = +(p.silver - 4).toFixed(1);
    h.caretaker = { active: true, type: 'herbBoy', paidUntilDay: Math.max(S.day, prevEnd) + 30, startedDay: h.caretaker.startedDay || S.day };
    const daysLeft = h.caretaker.paidUntilDay - S.day;
    const msg = '你预付了四两手头宽裕的包月工钱给杂役小栓，把神手谷四畦药田的日常浇水与草木灰肥托付给他（往后 ' + daysLeft + ' 日内水土有人照看，到期未续自会停手）。';
    addLog(S, msg);
    return { ok: true, msg };
  }

  function puppetInfo(S) {
    const h = ensure(S), p = me(S);
    if (h.caretaker.active && h.caretaker.type === 'puppet') {
      return { can: false, owned: true, btnText: '机关木傀已常年值守（永久无需月钱）', reason: '它正替你照料药田' };
    }
    if (h.baseTier < 4) {
      return { can: false, btnText: '购置机关木傀代管（需先晋至第肆阶聚灵小阵）', reason: '需第肆阶聚灵小阵地脉灵力方能使木傀长久运转' };
    }
    if (p.location !== 'shenshou') {
      return { can: false, btnText: '购置机关木傀（需人在神手谷安置）', reason: '木傀沉重，需在神手谷药田当场开箱驱动' };
    }
    if (p.silver < 35) {
      return { can: false, btnText: '购置机关木傀（银 35 两，还差 ' + (35 - p.silver).toFixed(1) + ' 两）', reason: '置办木傀本钱三十五六两，再攒一攒' };
    }
    return { can: true, btnText: '购置机关木傀永久代管（一次性银 35 两）', reason: '零月钱永久使用，自动补水补肥并微助药苗精养' };
  }

  function doBuyPuppet(S) {
    const chk = puppetInfo(S);
    if (!chk.can) return { ok: false, msg: chk.reason };
    const h = ensure(S), p = me(S);
    p.silver = +(p.silver - 35).toFixed(1);
    h.caretaker = { active: true, type: 'puppet', paidUntilDay: 99999999, startedDay: S.day };
    const msg = '你花三十五两置办下工匠世家以灵泉浸洗驱动的机关木傀，布置在神手谷药园角落。从此它不知疲倦地替你浇水补肥，往后闭关岁月再长，园中灵田也有它守着。';
    addLog(S, msg);
    return { ok: true, msg };
  }

  // ==================== 主顾信任与差事联动 ====================
  function trustStatus(S, key) {
    const pDef = PATRONS.find(x => x.key === key);
    if (!pDef) return null;
    const h = ensure(S);
    const score = h.trust[key] || 0;
    const lv = trustLevel(score);
    const toNext = lv.nextAt ? (lv.nextAt - score) + ' 次往来左右可晋「' + lv.nextName + '」' : '已达最高信誉，主顾拿你当自家人';
    return { def: pDef, score, lv, toNextText: toNext, perkText: pDef.perks[Math.max(1, lv.idx)] || pDef.perks[1] };
  }

  function addTrust(S, key, delta) {
    if (!PATRONS.some(p => p.key === key)) return 0;
    const h = ensure(S);
    const before = trustLevel(h.trust[key] || 0).idx;
    h.trust[key] = Math.max(0, (h.trust[key] || 0) + delta);
    const after = trustLevel(h.trust[key]).idx;
    return after > before ? after : 0;
  }

  function trustKeyForJob(j) {
    if (!j) return null;
    if (j.key || j.trustKey) return j.key || j.trustKey;
    if (j.id.indexOf('j_sun_') === 0) return 'sun';
    if (j.id.indexOf('j_qxm_') === 0) return 'qxm';
    if (j.id === 'j_qingniu_letter' || j.id.indexOf('j_trust_bang') === 0) return 'bang';
    return null;
  }

  function jobTrustUnlocked(S, j) {
    if (!j) return true;
    const gKey = j.key || j.trustKey;
    if (!gKey) return true;
    if (gKey === 'lifei') {
      const lf = S.people.npc_lifeiyu;
      if (lf && lf.dead) return false;
    }
    return (ensure(S).trust[gKey] || 0) >= (j.trustMin || 0);
  }

  function onJobDelivered(S, j, baseSilver) {
    const tKey = trustKeyForJob(j);
    if (!tKey) return { bonusSilver: 0, msgExtra: '' };
    const h = ensure(S);
    const beforeLv = trustLevel(h.trust[tKey] || 0).idx;
    h.trust[tKey] = (h.trust[tKey] || 0) + 2;
    const afterLv = trustLevel(h.trust[tKey]).idx;
    const pName = (PATRONS.find(x => x.key === tKey) || {}).name || '主家';
    const bonus = (h.trust[tKey] >= 4) ? Math.round(baseSilver * 0.1 * 10) / 10 : 0;
    let extra = '你与「' + pName + '」的生意信誉又厚了一分（主顾信任 +' + 2 + '，现为' + trustLevel(h.trust[tKey]).name + '）。';
    if (bonus > 0) extra = pName + '念你是常来往的老熟客，另添了 ' + bonus + ' 两谢仪。' + extra;
    if (afterLv > beforeLv) {
      const ts = trustStatus(S, tKey);
      extra += '恭喜！' + pName + '对你的信重晋了一档：「' + ts.lv.name + '」（' + ts.perkText + '）。';
    }
    return { bonusSilver: bonus, msgExtra: extra };
  }

  // ==================== 家书拆阅与寄钱修屋 ====================
  function unreadCount(S) {
    if (!S.homestead || !Array.isArray(S.homestead.letters)) return 0;
    return S.homestead.letters.filter(l => l.delivered && !l.read).length;
  }

  function readLetter(S, id) {
    const h = ensure(S), p = me(S);
    const l = h.letters.find(x => x.id === id);
    if (!l || !l.delivered) return { ok: false, msg: '这封信还没送到手上。' };
    const firstTime = !l.read;
    l.read = true;
    let msg = '你拆开了这封来自山下的信。';
    if (firstTime && !l.warmClaimed) {
      l.warmClaimed = true;
      const maxHp = p.maxHp || 100;
      p.hp = Math.min(maxHp, (p.hp || maxHp) + 15);
      msg = '你把家书从头到尾看了两遍，仔细叠好贴身收进衣襟。仙山再高、人心再险，想到山下还有两盏灯为你留着，心里就有了热乎气（气血微复 +15，暖意长存）。';
      addLog(S, '拆读了家里捎来的「' + l.title + '」，把信纸贴身收好，心里踏实了许多。');
    }
    return { ok: true, msg };
  }

  function remitInfo(S) {
    const h = ensure(S), p = me(S);
    const cost = 15;
    if ((S.day - h.originDay) < 18) return { can: false, btnText: '进山未久，等家里第一封平安信到了再捎钱也不迟', reason: '' };
    if (!['qingniu', 'shenshou', 'caimen'].includes(p.location)) {
      return { can: false, btnText: '托镖行捎钱需人在青牛镇、神手谷或彩霞山', reason: '身边没有熟悉的镖行，等回到这些地界再托人捎钱' };
    }
    const gap = 90 - (S.day - h.lastRemitDay);
    if (h.lastRemitDay > 0 && gap > 0) {
      return { can: false, btnText: '上次捎钱未久（约还需 ' + Math.ceil(gap) + ' 天可再捎，免得家里挂念你挨饿）', reason: '家里再三叮嘱先顾好自己，修屋是长线事，不必月月寄钱' };
    }
    if (p.silver < cost) {
      return { can: false, btnText: '给家里捎十五两修屋钱（盘缠差 ' + (cost - p.silver).toFixed(1) + ' 两）', reason: '自己的盘缠先要留足吃药练功的本钱，有余钱再孝敬父母' };
    }
    return { can: true, btnText: '托镖行给家里捎十五两修屋钱（银 15 两）', reason: '家里会拿这笔钱翻修漏雨旧屋、抓药补身子，十来天后有回信' };
  }

  function doRemitHome(S) {
    const chk = remitInfo(S);
    if (!chk.can) return { ok: false, msg: chk.reason || chk.btnText };
    const h = ensure(S), p = me(S);
    p.silver = +(p.silver - 15).toFixed(1);
    h.remitCount += 1;
    h.lastRemitDay = S.day;
    h.trust.bang = (h.trust.bang || 0) + 2;
    let body, giftName, giftNote;
    if (h.remitCount <= 1) {
      body = '我的儿：钱收到了！十五两雪花银，镖行的陈账房亲自点清送到家里的，村里人看了都稀奇，说咱家孩子在外有出息了。娘嘴上嗔你不懂事、乱花钱，转头就去请了瓦匠把西屋漏雨十几年的茅草全换成了新瓦，你爹多年天一冷就咳的老毛病，也请镇上郎中抓了药、熬了几副汤药服下，如今夜里睡得安稳多了。剩下的钱娘用红布包了三层压在箱底，说等你回来娶媳妇用。儿啊，下次可不许再寄这么多了，你在外修仙学艺费钱，自己留着花！';
      giftName = '娘缝的红布包角（回信里剪下的一小块）';
      giftNote = '信里附了一小块旧红布，针脚是娘的手艺。她让你知道，你寄回家的每一分钱，爹娘都宝贝着用在了正经处。';
    } else {
      body = '我的儿：你这回又托镖行捎了十五两回来，家里用这笔钱在院东边翻盖了两间结结实实的青砖瓦房！上梁那天你爹特意买了挂红鞭放了，请全村帮工的人吃了顿白面馒头。你爹把上梁剩下的半截红绸布留着，说等你哪年得空回来，亲手给你系在新屋门楣上。家里如今什么都不缺，就盼你平平安安、别熬坏了身子。';
      giftName = '新屋上梁的红绸布';
      giftNote = '红绸剪角叠得方方正正夹在信里。爹娘把新屋的好彩头，分了一半给你带在身边。';
    }
    pushLetter(S, {
      key: 'reply_' + h.remitCount + '_' + S.day,
      title: h.remitCount <= 1 ? '爹娘的回信：西屋换瓦与爹的咳疾' : '爹娘的回信：家里翻盖了两间青砖瓦房',
      from: '家里爹娘（托镖行陈账房回捎）',
      body, giftName, giftNote,
      deliverDay: S.day + 10
    });
    const msg = '你托镖行陈账房给家里捎去十五两修屋安家银（十日后应有回信，陈账房见你公道爽快，对你信誉也更添一分）。';
    addLog(S, msg + '爹娘在家一定欢喜坏了。');
    return { ok: true, msg };
  }

  // ==================== 视图渲染：药园基业卡 / 差事主顾栏 / 家书页 ====================
  function homesteadPanelHtml(S) {
    const h = ensure(S), p = me(S);
    const cur = TIERS[h.baseTier - 1] || TIERS[0];
    const up = upgradeInfo(S), hire = hireInfo(S), pup = puppetInfo(S);
    const rem = remitInfo(S);
    const unread = unreadCount(S);
    const cnNum = ['零', '壹', '贰', '叁', '肆', '伍'][h.baseTier];

    // 当前代管状态一行话
    let careStatus = '';
    if (h.baseTier >= 5) {
      careStatus = '<span style="color:#23533a;font-weight:700;">✦ 灵田小洞天灵阵自养中</span>：水土自动丰沛，药苗四时长春，无需雇人。';
    } else if (h.caretaker.active && h.caretaker.type === 'puppet') {
      careStatus = '<span style="color:#23533a;font-weight:700;">✦ 机关木傀常年值守中</span>：浇水、草木灰肥与精耕救苗全自动，永久免月钱。';
    } else if (h.caretaker.active && h.caretaker.type === 'herbBoy') {
      const left = Math.max(0, h.caretaker.paidUntilDay - S.day);
      careStatus = '<span style="color:#23533a;font-weight:700;">✦ 杂役小栓代管中（剩余工钱期 ' + left + ' 天）</span>：每日替你浇水保 50 水以上、补草木灰肥；到期未续包会自动停工回乡，绝不倒扣你的钱。';
    } else {
      careStatus = '<span style="color:#6e6253;">眼下靠你自己打理：手动浇水不花钱；想闭关一两个月不怕田荒，晋至第贰阶后可雇杂役代管。</span>';
    }

    let routeHtml = '';
    if (h.showRoutes) {
      routeHtml = '<div style="margin-top:10px;border-top:1px dashed #d6c8a6;padding-top:9px;display:flex;flex-direction:column;gap:7px;">' +
        TIERS.map(t => {
          const active = t.tier === h.baseTier, passed = t.tier < h.baseTier;
          const costTxt = t.costSilver ? (t.costSilver + ' 两银' + (t.costStone ? ' + 灵石 ' + t.costStone + ' 块' : '')) : '初始基业';
          return `<div style="padding:8px 10px;border-radius:5px;border:1px solid ${active ? '#b48a3e;background:#fbf4df;' : (passed ? '#c5d8c9;background:#f2f7f2;' : '#e4dac6;background:#fdfbf6;')}">
            <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:13px;font-weight:700;">
              <span style="color:${active ? '#8a5418' : '#2f3d38'};">第${['', '壹', '贰', '叁', '肆', '伍'][t.tier]}阶 · ${esc(t.name)}</span>
              <span style="font-size:12px;color:${passed ? '#4b7054' : (active ? '#a63a2b' : '#8a7c63')};font-weight:${active || passed ? '700' : '400'};">${active ? '当前所在' : (passed ? '已走过' : '晋级需 ' + costTxt)}</span>
            </div>
            <div style="font-size:12.5px;color:#554d40;line-height:1.7;margin-top:3px;">${esc(t.desc)}</div>
            <div style="font-size:12px;color:#2f5a52;margin-top:3px;font-weight:700;">得：${esc(t.perk)}${t.unlock ? ' ｜ ' + esc(t.unlock) : ''}</div>
          </div>`;
        }).join('') + '</div>';
    }

    const upBtn = up.maxed
      ? '<button class="btn-sm" disabled>五阶基业已臻圆满</button>'
      : `<button class="btn-sm ${up.can ? 'zhu' : ''}" ${up.can ? '' : 'disabled'} data-fact="hmUpgrade">${up.can ? '晋级第' + ['', '壹', '贰', '叁', '肆', '伍'][h.baseTier + 1] + '阶：' + esc(nextTierCfg(S).name) + '（银 ' + nextTierCfg(S).costSilver + ' 两' + (nextTierCfg(S).costStone ? ' + 灵石 ' + nextTierCfg(S).costStone + ' 块' : '') + '）' : esc(up.reason)}</button>`;

    return `<div class="hm-board" style="margin:10px 0 12px;padding:12px 14px;border-radius:7px;background:#faf6ec;border:1px solid #cfc0a0;">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
        <div style="font-size:14px;font-weight:700;color:#2f4f4f;">药园基业 · 第${cnNum}阶「${esc(cur.name)}」</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="btn-sm" data-fact="hmToggleRoutes">${h.showRoutes ? '收起进阶路线 ▴' : '看五档进阶路线 ▾'}</button>
          <button class="btn-sm ${unread ? 'zhu' : ''}" data-ui="open_journal_family">家书旧物${unread ? '（' + unread + ' 封未拆）' : ''}</button>
        </div>
      </div>
      <div style="font-size:12.5px;color:#6b5f4c;line-height:1.7;margin-top:4px;">${esc(cur.perk)}（仅作用于神手谷灵田；五里沟自留薄田照旧亲手种）</div>
      ${routeHtml}
      <div style="margin-top:9px;padding:8px 10px;background:#fffdf8;border-radius:5px;border:1px solid #e6dcc6;font-size:12.5px;line-height:1.75;color:#4b4235;">
        ${careStatus}
        <div style="display:flex;flex-wrap:wrap;gap:7px;margin-top:7px;">
          <button class="btn-sm ${hire.can ? 'zhu' : ''}" ${hire.can ? '' : 'disabled'} data-fact="hmHireBoy">${esc(hire.btnText)}</button>
          <button class="btn-sm ${pup.can ? 'zhu' : ''}" ${pup.can ? '' : 'disabled'} data-fact="hmBuyPuppet">${esc(pup.btnText)}</button>
        </div>
      </div>
      <div style="margin-top:9px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
        ${upBtn}
      </div>
      <div style="margin-top:9px;border-top:1px dashed #e0d4bc;padding-top:8px;">
        <button class="btn-sm ${rem.can ? '' : ''}" ${rem.can ? '' : 'disabled'} data-fact="famSendMoney" style="font-size:12px;">${esc(rem.btnText)}</button>
        ${rem.can ? `<span style="font-size:11.5px;color:#8b6e4a;margin-left:6px;">${esc(rem.reason)}</span>` : ''}
      </div>
    </div>`;
  }

  function patronBarHtml(S) {
    ensure(S);
    return `<div style="margin-bottom:12px;padding:11px 13px;border-radius:7px;background:#f6f2e9;border:1px solid #d8ccb2;">
      <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
        <b style="font-size:14px;color:#2f4f4f;">常来主顾 · 人情信誉</b>
        <span style="font-size:12px;color:#7a6e5b;">常打交道不欺斤两，信誉到「回头熟客」便有熟客红包与私下厚利单上门</span>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px;">
        ${PATRONS.map(pd => {
          const ts = trustStatus(S, pd.key);
          const lfDead = pd.key === 'lifei' && S.people.npc_lifeiyu && S.people.npc_lifeiyu.dead;
          if (lfDead) {
            return `<div style="background:#efece6;border-radius:5px;padding:8px 10px;border:1px solid #ddd6ca;opacity:0.75;">
              <div style="font-weight:700;font-size:13px;color:#5c554c;">${esc(pd.name)}</div>
              <div style="font-size:12px;color:#7a7268;margin-top:3px;">故人已逝，情义只存于心。</div>
            </div>`;
          }
          return `<div style="background:#fffdf8;border-radius:5px;padding:8px 10px;border:1px solid ${ts.lv.idx >= 1 ? '#b7cbb6' : '#e5dcc8'};">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
              <b style="font-size:13px;color:#2b3530;">${esc(pd.name)}</b>
              <span style="font-size:11.5px;padding:1px 7px;border-radius:3px;font-weight:700;${ts.lv.idx >= 1 ? 'background:#e3efe5;color:#275438;border:1px solid #a9cbb3;' : 'background:#efeae0;color:#7d715e;border:1px solid #ddd3bf;'}">${esc(ts.lv.name)}</span>
            </div>
            <div style="font-size:11.5px;color:#847766;margin-top:2px;">${esc(pd.role)}</div>
            <div style="font-size:12px;color:#2f5a52;line-height:1.55;margin-top:5px;">得：${esc(ts.perkText)}</div>
            <div style="font-size:11.5px;color:#8a7a62;margin-top:3px;">${esc(ts.toNextText)}</div>
          </div>`;
        }).join('')}
      </div>
    </div>`;
  }

  function familyLettersHtml(S) {
    const h = ensure(S);
    const rem = remitInfo(S);
    const delivered = h.letters.filter(l => l.delivered);
    const unread = unreadCount(S);
    const gifts = delivered.filter(l => l.read && l.giftName);
    const fmtDay = (d) => { try { return Sref().formatDay(d); } catch (e) { return '第 ' + d + ' 天'; } };

    return `<div style="background:rgba(168,108,45,0.06);border:1px solid #e4d4b4;border-radius:6px;padding:11px 13px;margin-bottom:12px;line-height:1.85;font-size:13px;color:#54493a;">
      <div style="font-weight:700;color:#7c4d1e;font-size:14px;margin-bottom:3px;">家书抵万金 · 山下有人替你留着灯</div>
      山里求仙问道讲寿元与生死，山下的爹娘却只惦记你鞋薄不薄、饭热不热。每一封家书只可拆出一次暖意（气血微复）；旧物会永远收在这个匣子里，陪你走过漫长岁月，绝不拿来变卖。
      <div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
        <button class="btn-sm ${rem.can ? 'zhu' : ''}" ${rem.can ? '' : 'disabled'} data-fact="famSendMoney">${esc(rem.btnText)}</button>
      </div>
      <div style="font-size:12px;color:#7e6f58;margin-top:4px;">${rem.can ? esc(rem.reason) : '托镖行陈账房捎钱最稳妥（信誉也会随押银往来增长）'}</div>
    </div>

    ${gifts.length ? `<div class="gd-section" style="margin-top:0;">
      <div class="gd-sec-title">收在匣底的家中旧物（${gifts.length}）</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:8px;margin-bottom:12px;">
        ${gifts.map(l => `<div style="padding:9px 11px;border:1px solid #d7c6a3;background:#fcf8ef;border-radius:5px;">
          <div style="font-size:12.5px;font-weight:700;color:#7c4d1e;">❖ ${esc(l.giftName)}</div>
          <div style="font-size:12px;color:#665a48;line-height:1.65;margin-top:3px;">${esc(l.giftNote)}</div>
        </div>`).join('')}
      </div>
    </div>` : ''}

    <div class="gd-sec-title">${delivered.length ? '家书往来（共 ' + delivered.length + ' 封' + (unread ? '，' + unread + ' 封未拆' : '，皆已读') + '）' : '家书往来'}</div>
    ${!delivered.length ? `<div class="card" style="padding:16px;line-height:1.85;font-size:13.5px;color:#6b5f4e;">
      眼下还没有收到家里的信。你进山满半个月后，家里自会托相熟的采药人捎来第一封平安字条；平日攒下余钱，也可以主动托镖行给家里捎钱修屋。
    </div>` : delivered.map(l => `
      <div class="card" style="margin-bottom:10px;padding:13px 15px;${!l.read ? 'border:1.5px solid #b84a38;background:#fffdf8;' : 'background:#fbf9f4;border:1px solid #e2d8c4;'}">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;">
          <div>
            <div style="font-size:14.5px;font-weight:700;color:${!l.read ? '#a63a2b' : '#2f4f4f'};">${!l.read ? '【未拆】' : ''}${esc(l.title)}</div>
            <div style="font-size:12px;color:#847665;margin-top:3px;">寄信人：${esc(l.from)} · 收信于 ${esc(fmtDay(l.day))}</div>
          </div>
          ${!l.read ? `<button class="btn-sm zhu" data-fact="famReadLetter" data-id="${esc(l.id)}">拆阅家书（领一份暖意）</button>` : `<span style="font-size:12px;color:#7e8c80;">已收进怀中妥帖保管</span>`}
        </div>
        ${l.read ? `<div style="margin-top:10px;padding:12px 14px;background:#fffef9;border:1px solid #ece2cc;border-radius:4px;font-size:14px;line-height:2;color:#3e352a;letter-spacing:0.4px;">
          ${esc(l.body)}
          ${l.giftName ? `<div style="margin-top:9px;padding-top:8px;border-top:1px dashed #e3d6bc;font-size:12.5px;color:#7c5a2e;line-height:1.7;">随信心意 · ${esc(l.giftName)}：${esc(l.giftNote)}</div>` : ''}
        </div>` : `<div style="margin-top:8px;font-size:12.5px;color:#8d7660;line-height:1.7;">牛皮纸信封封得严严实实，封口处按着家里熟悉的指印。点「拆阅家书」展开细读。</div>`}
      </div>`).join('')}`;
  }

  FRX.Engine.Homestead = {
    TIERS, PATRONS, ensure,
    nutrientLossMult, moistureLossMult, plotGrowMult,
    prePlotsDaily(S) {
      const h = ensure(S);
      if (h.baseTier >= 5) { tendPlots(S, 'array'); return; }
      if (h.caretaker.active && h.caretaker.type === 'puppet') { tendPlots(S, 'puppet'); return; }
      if (h.caretaker.active && h.caretaker.type === 'herbBoy' && S.day < h.caretaker.paidUntilDay) { tendPlots(S, 'boy'); }
    },
    postDayTick, flushRunSummary,
    nextTierCfg, upgradeInfo, doUpgrade, hireInfo, doHireOrRenew, puppetInfo, doBuyPuppet,
    trustStatus, trustLevel, addTrust, trustKeyForJob, jobTrustUnlocked, onJobDelivered,
    unreadCount, readLetter, remitInfo, doRemitHome,
    homesteadPanelHtml, patronBarHtml, familyLettersHtml
  };
})(typeof window !== 'undefined' ? window : globalThis);
