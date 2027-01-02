/* 正式行动总线（Actions）：UI、隐藏测试抽屉与 Node 压测统一调用，绝不直接绕过改 S 核心账本 */
(function (root) {
  'use strict';
  const FRX = root.FRX = root.FRX || {};
  FRX.Engine = FRX.Engine || {};
  const Sref = () => FRX.Engine.State;
  const Laws = () => FRX.Engine.Laws;
  const Clock = () => FRX.Engine.Clock;
  const rng = () => FRX.Engine.rng;
  const Nodes = () => FRX.Data.Nodes;

  function A(name, fn) { return fn; }
  const api = {};

  api.player = function (S) { return S.people[S.playerUid]; };

  api.note = function (S, text) {
    Sref().addLifeLog(S, S.playerUid, text);
    return text;
  };

  api.pushRumorToPlayer = function (S, text, truth, place) {
    S.playerRumors.unshift({ id: 'pr_' + S.day + '_' + Math.floor(rng().rand(S) * 9999), day: S.day, text, truthKnown: false, truth: !!truth, place: place || S.player.location });
    if (S.playerRumors.length > 60) S.playerRumors.length = 60;
  };

  // 时间推进包装（供时光沙漏与闭关调用）
  api.advanceTime = function (S, days, mode, extraOpts) {
    if (S.pendingRebirth) return { ok: false, daysPassed: 0, msg: '请先完成投胎转世。' };
    if (S.stage) return { ok: false, daysPassed: 0, stoppedBy: '眼前之事尚未了结', msg: '你正身处一场未了的对局或交谈中，先处理完眼前之事再静心安排时日。' };
    const p = api.player(S);
    const opts = Object.assign({ mode: mode || 'normal', notes: [] }, extraOpts || {});
    // 虫丸死线不再用「剩 70 天原地打断静修」硬卡（会把 ≤70 天的玩家锁死在原地无法度日）；
    // 改由墨大夫每日命运钩子在正典窗口（剩 ≤72 天）主动召玩家去后屋摊牌讨解药。
    const rep = Clock().advanceDays(S, days, opts);
    // 岁月流只记真正落在身上的事：有实质中断原因或长段闭关才落笔，避免「日子一天天过去」刷屏
    if (rep.daysPassed > 0) {
      if (mode === 'cultivate' && FRX.Engine.Guide) FRX.Engine.Guide.note(S, 'cultDays', rep.daysPassed);
      const meaningfulStop = rep.stoppedBy && rep.stoppedBy !== '角色已死亡';
      if ((mode === 'cultivate' && rep.daysPassed >= 25) || meaningfulStop) {
        const head = mode === 'cultivate' ? '你闭了 ' + rep.daysPassed + ' 天的关，静心吐纳，真元有进。' : '时日流转，过了 ' + rep.daysPassed + ' 天。';
        const cleanStop = String(rep.stoppedBy || '').replace(/^——+/, '');
        api.note(S, head + (meaningfulStop ? '（' + cleanStop.replace(/——/g, '，') + '）' : ''));
      }
    }
    rep.ok = !p.dead;
    return rep;
  };

  // 修炼闭关（包一层舒服的默认参数）
  api.cultivate = function (S, days, pillId) {
    const p = api.player(S);
    if (p.realm === '凡人' && !p.hasInnerForce) {
      return { ok: false, msg: '你尚未引气入体，闭目枯坐也引不来天地灵气。先去药铺或铁匠铺接触仙缘线索、打听升仙之法，或让引气散助你。' };
    }
    // pillId === '' 表示玩家在界面显式勾选「纯苦修（不自动服丹）」；不传(undefined)保持兼容默认黄龙丹
    const explicitPure = (pillId === '');
    const effPillId = (!explicitPure && pillId) ? pillId : 'pill_huanglong';
    const expBefore = p.exp || 0;
    const optsObj = { mode: 'cultivate', pillId: effPillId, autoPill: !explicitPure, pillEveryDays: 12 };
    const rep = api.advanceTime(S, days, 'cultivate', optsObj);
    const expGain = Math.max(0, p.exp - expBefore);
    const pillGain = Math.round(rep.pillGain || 0);
    const tuNaGain = Math.max(0, Math.round(expGain) - pillGain);
    const pillsUsed = rep.pillCount || 0;
    const pillName = (FRX.Data.Items[effPillId] && FRX.Data.Items[effPillId].name) || '黄龙丹';
    const remainPills = Sref().countItem(p, effPillId);
    let ledgerNote = '';
    if (!explicitPure && pillsUsed > 0) {
      ledgerNote = `（本次真元 +${Math.round(expGain)}：纯吐纳 +${tuNaGain} + ${pillName}×${pillsUsed}药力 +${pillGain}；囊中余丹 ${remainPills} 粒）`;
    } else if (!explicitPure) {
      ledgerNote = `（本次真元 +${Math.round(expGain)} 全为纯吐纳：囊中${pillName}已用尽，无丹助修）`;
    } else {
      ledgerNote = `（纯苦修吐纳 +${Math.round(expGain)} 真元，未耗丹药；辅以丹药闭关可快数十倍）`;
    }
    return {
      ok: true, rep, expGain: Math.round(expGain), pillGain, tuNaGain, pillsUsed, remainPills, pillName, autoPill: !explicitPure,
      msg: '你在' + (Nodes()[p.location] ? Nodes()[p.location].name : '静室') + '潜心吐纳了 ' + rep.daysPassed + ' 天，修为现为「' + Laws().realmLabel(p) + '」（真元积累 ' + Math.round(p.exp) + '）。' + ledgerNote + (rep.stoppedBy && rep.stoppedBy !== '角色已死亡' ? rep.stoppedBy : '')
    };
  };

  // 零成本凡人吐纳感气（不耗银钱、耗时 7 天；穷人自证仙缘的保底路，无灵根三次枯坐实证死心）
  api.trySenseQi = function (S) {
    const p = api.player(S);
    if (!p || p.dead) return { ok: false, msg: '人已不在世。' };
    if (p.realm !== '凡人') return { ok: false, msg: '你已能引动真元，闭目吐纳自会增长修为，不必再摸索气机。' };
    const before = Laws().rootKnowledgeOf(p);
    if (before === 'rootless') return { ok: false, msg: '你先前服药或吐纳已确认凡胎留不住灵气，不必再白白枯坐——若不甘心，唯有去仙门测灵碑前再求一次法器印证。' };
    api.advanceTime(S, 7, 'normal');
    if (p.dead) return { ok: false, msg: '感气途中突发变故，你已不在世。' };
    p.senseQiTries = (p.senseQiTries || 0) + 1;
    if (p.rootKey === 'none') {
      if (p.senseQiTries >= 3) {
        p.rootKnowledge = 'rootless';
        const msg = '你闭眼苦坐了整整七日，依照粗浅口诀放开毛孔去抓那虚无缥缈的天地灵气——可丹田里像蒙着一层铁皮，任热气绕遍全身也存不住半分。三次枯坐，次次如此。你终于认清：自己八成是个无灵根的凡胎（可在「修炼」页另谋生路，或日后求仙门法器复核）。';
        api.note(S, msg);
        return { ok: false, confirmed: true, msg };
      }
      const msg = '你在静处盘膝坐了七日，只觉腰酸腿麻、心头烦躁，别说天地灵气，连一丝热流都没摸到（第 ' + p.senseQiTries + ' 次感气）。天地灵气本就缥缈难捉，一次摸不到不代表没有——若想快点验明正身，药铺那味「引气散」药性猛烈，服下立知分晓。';
      api.note(S, msg);
      return { ok: false, msg };
    }
    // 有灵根：概率与灵根品质挂钩
    const baseP = { double: 0.55, triple: 0.36, four: 0.24, five: 0.14 }[p.rootKey] || 0.2;
    const qi = (Nodes()[p.location] || {}).qi || 1;
    const rate = Math.min(0.72, baseP * (0.75 + qi * 0.25));
    if (FRX.Engine.rng.chance(S, rate)) {
      const r = Laws().enterQi(p);
      const msg = '第七日清晨，你于似睡非睡间忽觉鼻尖一凉，一缕极细的天地灵气顺着呼吸钻入经脉——你顺着那点凉意引它沉入小腹，丹田里轰然亮起一点微光！无丹无药，你单凭七日枯坐硬是摸到了引气入体的门槛！' + (p.isHanLi ? '' : '');
      api.note(S, msg);
      return { ok: true, msg: r.ok ? msg : r.msg };
    }
    if (p.rootKnowledge === 'untested' || p.rootKnowledge === 'sensed') p.rootKnowledge = 'sensed';
    const msg = '七日吐纳，你在腰背发酸时恍惚觉出一缕若有似无的暖意，像春蚕吐丝般刚冒头就散了——「刚才那一下，是真的气机，还是我的心浮气躁？」你隐约觉得自己与天地灵气并非全无缘分，却不敢打包票（灵根名目仍未明，可再试感气或直接服引气散求证）。';
    api.note(S, msg);
    return { ok: true, msg };
  };

  api.breakthrough = function (S) {
    const p = api.player(S);
    const res = Laws().tryBreakthrough(S, p, (Nodes()[p.location] || {}).qi || 1);
    if (res.msg) api.note(S, res.msg);
    // 冲关耗时数日并走统一时间（失败或成功均调理 5 天）
    Clock().advanceDays(S, 5, {});
    return res;
  };

  api.takePill = function (S, pillId) {
    const p = api.player(S);
    const res = Laws().takePill(S, p, pillId);
    if (res.msg) api.note(S, res.msg);
    // 服邪解药且是墨门配的（moStage 触发）时通知舞台逻辑
    if (pillId === 'pill_jieyao' && S.world.moStage === 'chongwan_taken' && FRX.Stages.MoClash) {
      FRX.Stages.MoClash.markPlayerAntidote(S);
    }
    return res;
  };

  // 赶路（山河舆图真实距离与盘缠）
  api.travelTo = function (S, toId, mode) {
    const p = api.player(S);
    if (S.pendingRebirth || p.dead) return { ok: false, msg: '人已不在世。' };
    if (S.world && S.world.canonTrack && S.world.canonTrack.s2 && S.world.canonTrack.s2.inTrial) return { ok: false, msg: '你正在血色禁地之中，古禁封门未开——五日期满之前谁也走不出这层光幕！' };
    if (!Nodes()[toId]) return { ok: false, msg: '舆图上没有这个地方。' };
    if (mode === 'fly' && Laws().effCombatLayer(p) < 1) return { ok: false, msg: '凡人没有真元可御使飞行法器，还是脚踏实地雇车骑马吧。' };
    if (p.location === toId) return { ok: false, msg: '你已经在这里了。' };
    const calc = FRX.Data.calcTravel(p.location, toId, mode || 'walk');
    if (!calc) return { ok: false, msg: '眼下这条路走不通。' };
    if (p.silver < calc.coin) {
      return { ok: false, msg: calc.label + '路上食宿脚钱至少需约 ' + calc.coin.toFixed(1) + ' 两白银，你囊中只有 ' + p.silver.toFixed(1) + ' 两。要么换条省钱的路，要么先在镇上赚一笔。' };
    }
    const fromName = Nodes()[p.location].name;
    p.silver = +(p.silver - calc.coin).toFixed(2);
    const oldLoc = p.location;
    // 每日推进赶路（遇到劫道小概率触发、抵达或战火截入由下方处理）
    const rep = api.advanceTime(S, calc.days, 'travel', {
      stopFn: (st) => {
        // 若途中正魔大战野狼帮爆发且路经七玄门附近（去神手谷或七玄门），停下提醒玩家自己决定是否入战场，不硬拽入戏
        if (st.world.wolfWar.state === 'erupted' && (toId === 'caimen' || toId === 'shenshou')) {
          return '你行至彩霞山山脚，前方突然杀声震天、黑烟滚滚——七玄门与野狼帮开打了！山路已被封死大半。';
        }
        // 若身负阴毒最后死线保护（赶路不主动送死，给玩家停在 7 天前改道）
        const cur = st.people[st.playerUid];
        if (cur.yindu && cur.yindu.revealed && cur.yindu.deadlineDay - st.day <= 6) {
          return '你体内寒毒忽然汹涌发作，眼前一黑险些栽倒在官道上——没剩下几天了，你必须立刻找地方化解！';
        }
        return null;
      }
    });
    if (!p.dead) {
      // 若 stopFn 中断在山脚，把人放到离目的地最近的上一个安全节点（caimen 山脚）
      if (rep.stoppedBy && toId === 'shenshou') p.location = 'caimen';
      else if (rep.stoppedBy && toId === 'caimen' && rep.daysPassed < calc.days) p.location = oldLoc === 'qingniu' ? 'qingniu' : p.location;
      else p.location = toId;
      if (p.location !== oldLoc) { p._lastTravelFrom = oldLoc; p._lastTravelArriveDay = S.day; }
      // 若玩家主动要去七玄门或神手谷且已到大门口附近，且大战正在激烈期（剩 30 天内），弹出是否进场的舞台由 UI 提示（这里不自动开）
    }
    const msg = '你以「' + calc.label + '」离开了' + fromName + '，在官道和山路上走了 ' + rep.daysPassed + ' 天（食宿盘缠花去 ' + calc.coin.toFixed(1) + ' 两），' + (p.location === toId ? '顺利抵达' + Nodes()[toId].name + '。' : (rep.stoppedBy || '停在半道。'));
    api.note(S, msg);
    // 路途偶遇：行商或散修搭话给一条风声
    if (!p.dead && rep.daysPassed >= 3 && rng().chance(S, 0.45)) {
      teaListenInternal(S, true);
    }
    return { ok: true, rep, msg };
  };

  // 茶棚听说书与风声（《听闻录》收录：不标真假，多条互证才可信）
  function teaListenInternal(S, isRoadside) {
    const pool = [];
    // 优先挑世界上还没被玩家听到的真传闻/假传闻
    const worldPool = S.worldRumors.filter(r => S.day - r.day < 900).slice(0, 20);
    worldPool.forEach(r => pool.push({ text: r.text, truth: r.truth }));
    // 补充市井常青真假风闻（有假有真，玩家不可直接看 truth）
    const folklore = [
      { text: '“你说那神手谷的韩医师？别看他年轻，一手针灸让邻镇瘫了三年的老员外都能拄拐了！”', truth: true },
      { text: '“七玄门后山夜里冒过青光，准是墨神医在炼什么仙丹，服了就能白日飞升！”', truth: false },
      { text: '“听越国来的药材贩子讲，最近北边各派的仙苗收得越来越严，连升仙大会今年都要提前了。”', truth: false },
      { text: '“嘉元城墨府最近风声鹤唳，被一个姓欧阳的狠人盯上了，严夫人正到处托关系找帮手呢！”', truth: true },
      { text: '“咱们镜州野狼帮最近招兵买马，听说帮主手上有一本上古传下来的仙家秘笈，江湖人挤破头都想拜进去。”', truth: false },
      { text: '“仙门收徒哪有那么简单？都说有个什么升仙令的牌子，拿着就能直通七派，也不知道是真是假……”', truth: true }
    ];
    folklore.forEach(f => pool.push(f));
    if (!pool.length) return '茶棚里今天只有几个脚夫在聊米价，没什么新鲜风声。';
    // 避开最近听过的句子，免得玩家连喝几壶茶全是同一句车轱辘话
    const recent = new Set((S.playerRumors || []).slice(0, 24).map(x => x.text));
    let fresh = pool.filter(x => !recent.has(x.text));
    if (!fresh.length) fresh = pool;
    const r1 = fresh[Math.floor(rng().rand(S) * fresh.length)];
    const srcPool = isRoadside ? ['赶路行商', '同路歇脚的脚夫', '茶寮说书人'] : ['茶棚戴斗笠的行商', '邻桌江湖客', '茶棚掌柜', '歇脚喝茶的镖师'];
    const tagPool = ['老走江湖 · 爱把话说满', '萍水相逢 · 听来的二手话', '口气热络 · 不知真假底细'];
    const si = Math.floor(rng().rand(S) * srcPool.length);
    pushPlayerRumor(S, r1.text, r1.truth, {
      source: srcPool[si], sourceTag: tagPool[si % tagPool.length],
      chain: isRoadside ? '路途搭话 · 当面听来' : '茶棚闲聊 · 听了个大概',
      nodeId: isRoadside ? 'qingniu' : api.player(S).location
    });
    return r1.text;
  }

  function guessRumorNode(text, fallback) {
    const t = String(text || '');
    if (/墨府|严氏|嘉元/.test(t)) return 'jiayuan';
    if (/野狼帮|彩霞山|七玄门|演武场|外门弟子|练武堂/.test(t)) return 'caimen';
    if (/神手谷|韩医师|墨神医|百草|厉飞雨/.test(t)) return 'shenshou';
    if (/青牛镇|茶棚|升仙令/.test(t)) return 'qingniu';
    return fallback || 'qingniu';
  }

  function pushPlayerRumor(S, text, truth, meta) {
    S.playerRumors = S.playerRumors || [];
    meta = meta || {};
    S.playerRumors.unshift({
      id: 'rum_p_' + S.day + '_' + Math.floor(rng().rand(S) * 99999) + '_' + Math.floor(rng().rand(S) * 999),
      day: S.day, text: text, truthKnown: false, truth: !!truth,
      place: meta.place || ((Nodes()[api.player(S).location] || {}).name || ''),
      source: meta.source || '街坊闲客', sourceTag: meta.sourceTag || '听来的话 · 未辨真假',
      chain: meta.chain || '转述而来 · 隔了一手', nodeId: meta.nodeId || guessRumorNode(text, api.player(S).location)
    });
    if (S.playerRumors.length > 80) S.playerRumors.length = 80;
  }

  // 神手谷 / 山门 / 市井就地找人闲聊打听：耗 1 日，只进《听闻录》亮未读淡墨点，不弹窗派单
  api.gossipLocal = function (S) {
    const p = api.player(S);
    const loc = p.location || 'shenshou';
    let sources = ['同路客商', '茶摊歇脚的散客', '巡山的外门师兄'];
    if (loc === 'shenshou') sources = ['外门药童阿桑', '来谷里送药的脚夫', '膳房帮忙烧火的老叔', '后屋帮忙碾药的小药童'];
    else if (loc === 'caimen') sources = ['巡山的外门师兄', '练武场杂役', '山门外的茶摊摊主'];
    else if (loc === 'qingniu') sources = ['药铺抓药的老主顾', '皮货铺掌柜', '南来北往的行商'];
    else if (loc === 'jiayuan') sources = ['街口卖浆水的婆子', '墨府门房外歇脚的轿夫', '酒楼跑堂伙计'];

    const worldPool = (S.worldRumors || []).filter(r => S.day - r.day < 900).slice(0, 16).map(r => ({ text: r.text, truth: r.truth }));
    const localFolklore = [
      { text: '“厉飞雨厉师兄练功是出了名的狠，听说前些日子又把自己练得浑身是伤，正托人四处找能止疼的药散呢。”', truth: true },
      { text: '“七玄门外门弟子若想出头，光靠拳脚可不够，得看门内几位长老赏识——彩霞山练武堂最近又加大了考校。”', truth: true },
      { text: '“神手谷那位墨神医医术通神，前阵子差人下山买药材出手阔绰得很，只是后屋寻常人可不敢随便靠近。”', truth: true },
      { text: '“听越国过来的药贩子说，仙门十年一次的升仙大会，手里有升仙令的人不用挤正门，直接就能去拜山。”', truth: true },
      { text: '“野狼帮跟七玄门在彩霞山一带暗地里较劲不是一天两天了，山脚下的商队最近都得多带几个护院才敢走夜路。”', truth: true },
      { text: '“听说有人亲眼见过神仙从天上飞过去，就在咱们镜州后山！你要信这个，人家还说那神仙收徒只看八字合不合呢。”', truth: false },
      { text: '“青牛镇药铺的坐堂先生说，有些滋补的丹药吃多了反而上火伤身，习武的人练完功泡个热水澡比猛吞补药强。”', truth: true },
      { text: '“嘉元城墨府最近总有大夫进进出出，说是府里夫人们身子不爽利，门口车马比往常多了好几倍。”', truth: true },
      { text: '“后山那片林子邪门得很，夜里进去的人十个有九个说听见了奇怪的兽叫，我看是他们自己心里有鬼！”', truth: false }
    ];
    const pool = worldPool.concat(localFolklore);
    const recent = new Set((S.playerRumors || []).slice(0, 26).map(x => x.text));
    let fresh = pool.filter(x => !recent.has(x.text));
    if (!fresh.length) fresh = pool;
    const picked = [];
    while (fresh.length && picked.length < 2) {
      const i = Math.floor(rng().rand(S) * fresh.length);
      picked.push(fresh[i]);
      fresh.splice(i, 1);
    }
    const src1 = sources[Math.floor(rng().rand(S) * sources.length)];
    let src2 = sources[Math.floor(rng().rand(S) * sources.length)];
    if (src2 === src1) src2 = sources[(sources.indexOf(src1) + 1) % sources.length];
    const tags = ['同门熟人 · 顺嘴闲聊', '混熟了才肯多说两句 · 仍是一家之言', '只说了自己看见的一截 · 其余是猜的', '转了两道嘴 · 到这儿不知走样没'];
    picked.forEach((it, idx) => {
      pushPlayerRumor(S, it.text, it.truth, {
        source: idx === 0 ? src1 : src2, sourceTag: tags[(S.day + idx) % tags.length],
        chain: '就地闲聊 · 耗了一日工夫',
        nodeId: guessRumorNode(it.text, loc)
      });
    });
    Clock().advanceDays(S, 1, {});
    const summary = picked.map(x => x.text).join(' ');
    api.note(S, '你在' + ((Nodes()[loc] || {}).name || '此地') + '找' + src1 + (src2 !== src1 ? '和' + src2 : '') + '闲扯了一整日。听来的话都记进了《听闻录》：' + summary);
    return { ok: true, texts: picked.map(x => x.text), msg: '你听来了 ' + picked.length + ' 条风声，已悄悄记入《听闻录》（右上角「识海」或左栏「识海 · 听闻录」可随时翻看批注，不急着信）。' };
  }

  api.teaListen = function (S) {
    const p = api.player(S);
    if (p.silver < 0.2) return { ok: false, msg: '你连一碗粗茶钱的二十文都掏不出，掌柜斜眼看你，没好意思赶人。' };
    p.silver = +(p.silver - 0.2).toFixed(2);
    const first = teaListenInternal(S, false);
    let second = '';
    if (rng().chance(S, 0.55)) second = teaListenInternal(S, false);
    Clock().advanceDays(S, 1, {});
    api.note(S, '你在茶棚泡了一壶大叶茶坐到日头偏西。邻桌江湖人唾沫横飞：' + first + (second ? ' 旁边一个戴斗笠的行商插了一句：' + second : ''));
    return { ok: true, first, second, msg: '你在茶棚听了半日闲谈，两条（或几条）真假难辨的风声已记入你的《听闻录》——可别全信。' };
  };

  // 药田接口
  function getPlot(S, plotIdx) {
    const i = Number(plotIdx);
    return S.plots[i];
  }
  api.sow = function (S, plotIdx, seedId) { return Laws().sowPlot(S, api.player(S), getPlot(S, plotIdx), seedId); };
  api.water = function (S, plotIdx) {
    const r = Laws().waterPlot(S, api.player(S), getPlot(S, plotIdx));
    if (r.ok && FRX.Engine.Guide) FRX.Engine.Guide.note(S, 'water', 1);
    return r;
  };
  api.fertilize = function (S, plotIdx, mode) { return Laws().fertilizePlot(S, api.player(S), getPlot(S, plotIdx), mode || 'manure'); };
  api.flush = function (S, plotIdx) { return Laws().flushPlot(S, api.player(S), getPlot(S, plotIdx)); };
  api.harvest = function (S, plotIdx) {
    const pl = getPlot(S, plotIdx);
    const ageBefore = pl && pl.herbId ? (pl.ageDays || 0) / 365 : 0;
    const r = Laws().harvestPlot(S, api.player(S), pl);
    if (r.ok) {
      api.note(S, r.msg);
      if (FRX.Engine.Guide) FRX.Engine.Guide.note(S, 'harvest', ageBefore);
    }
    return r;
  };
  api.pureDrop = function (S, plotIdx) {
    const r = Laws().usePureDrop(S, api.player(S), getPlot(S, plotIdx));
    if (r.ok) {
      api.note(S, r.msg);
      if (FRX.Engine.Guide) FRX.Engine.Guide.note(S, 'pureDrop', 1);
    }
    return r;
  };
  api.diluteDrop = function (S, plotIdx) {
    const r = Laws().useDiluted(S, api.player(S), getPlot(S, plotIdx));
    if (r.ok) api.note(S, r.msg);
    return r;
  };
  api.drinkLiquid = function (S) {
    const r = Laws().drinkLiquid(S, api.player(S));
    if (r.msg) api.note(S, r.msg);
    return r;
  };
  api.pourBrass = function (S) {
    const r = Laws().pourBrass(S, api.player(S));
    if (r.msg) api.note(S, r.msg);
    return r;
  };
  api.drinkBrass = function (S) {
    const b = S.world.brassLiquid;
    const p = api.player(S);
    if (!b || b.count <= 0 || S.day >= b.expiryDay || b.ownerUid !== p.uid) return { ok: false, msg: '黄铜瓶里没有尚存的绿液（以黄铜封液最多存一日，过期已散）。' };
    b.count = 0;
    p.hp = Math.max(1, Math.min(p.hp - 1, Math.round(p.maxHp * 0.08))); p.danZha = (p.danZha || 0) + 24; p.shenClarity = 5;
    const msg = '你把黄铜瓶里封存的绿液仰头灌下——对草木而言的无上生机，进了活人脏腑却是穿肠剧毒！你当场呕出一口黑血，痛得几乎昏厥过去。（对活物剧毒，只可浇草木！）';
    api.note(S, msg);
    return { ok: true, poison: true, msg };
  };

  // 炼丹（耗时 2 天走统一时钟）
  api.refine = function (S, recipeId) {
    const p = api.player(S);
    if (S.stage) return { ok: false, msg: '戏台未散场，此刻腾不出手静心开炉炼丹。' };
    const r = Laws().refinePill(S, p, recipeId);
    if (r.ok) {
      Clock().advanceDays(S, 2, {});
      api.note(S, r.msg);
      if (FRX.Engine.Guide) FRX.Engine.Guide.note(S, 'refine', recipeId);
    }
    return r;
  };

  // 批量连炼（每炉照旧真实走 2 天世界时钟、计技艺与丹渣肥；中途死亡、被换人、触发新戏台立即自停）
  api.maxCraftCount = function (S, recipeId) {
    const p = api.player(S);
    const rc = FRX.Data.Recipes[recipeId];
    if (!rc) return 0;
    let m = Infinity;
    rc.herbIds.forEach((hid, i) => {
      const minY = rc.minYears[i];
      const have = p.inv.filter(x => x.id === hid && (x.count || 0) > 0 && (x.ageYears || 0.1) >= minY).reduce((s, x) => s + (x.count || 1), 0);
      m = Math.min(m, Math.floor(have / 2));
    });
    return isFinite(m) ? m : 0;
  };

  api.refineBatch = function (S, recipeId, times) {
    const p = api.player(S);
    const rc = FRX.Data.Recipes[recipeId];
    if (!rc) return { ok: false, msg: '没有这张丹方。' };
    const maxC = api.maxCraftCount(S, recipeId);
    const want = Math.max(1, Math.min(10, Math.floor(Number(times) || 1)));
    if (maxC < 1) return { ok: false, msg: '达标药料不足一炉（每味需 2 株足年份药草），请先备齐药材。' };
    const target = Math.min(want, maxC);
    const day0 = S.day, zha0 = (p.danzhaFertilizer || 0), alch0 = (p.alchSkill || 15), hp0 = Math.round(p.hp);
    const stageBefore = S.stage, ownerBefore = S.playerUid;
    let tried = 0, succ = 0, fail = 0, pills = 0, stopped = false;
    for (let i = 0; i < target; i++) {
      if (p.dead || S.playerUid !== ownerBefore) { stopped = true; break; }
      const r = api.refine(S, recipeId);
      if (!r || !r.ok) { stopped = true; break; }
      tried++;
      if (r.success) { succ++; pills += (rc.count || 1); } else fail++;
      if (p.dead || S.playerUid !== ownerBefore || S.stage !== stageBefore) { stopped = true; break; }
    }
    const alch1 = (p.alchSkill || 15);
    const stopNote = stopped ? '——开炼途中忽有变故打断，炉火的后续几炉只得作罢！' : '';
    const msg = '连开 ' + tried + ' 炉「' + rc.name + '」（耗时 ' + (S.day - day0) + ' 日）：成丹 ' + succ + ' 炉共 ' + pills + ' 粒、废炉 ' + fail + ' 次；刮下丹渣肥 +' + ((p.danzhaFertilizer || 0) - zha0) + ' 份，炼丹技艺 ' + alch0 + ' → ' + alch1 + (Math.round(p.hp) < hp0 ? '，炉火溅伤令气血损了 ' + (hp0 - Math.round(p.hp)) + ' 点' : '') + '。' + stopNote;
    return {
      ok: true, target, tried, successCount: succ, failCount: fail, pillsGained: pills,
      zhaGained: (p.danzhaFertilizer || 0) - zha0, daysSpent: S.day - day0,
      alchBefore: alch0, alchAfter: alch1, stoppedEarly: stopped, msg
    };
  };

  // 读书精进
  api.readBook = function (S, itemId) {
    const p = api.player(S);
    if (Sref().countItem(p, itemId) <= 0) return { ok: false, msg: '你手上没有这本书。' };
    // 防刷铁则：已研读通透的手批册子再次翻阅只作温习，不重复耗 6 日、不重复叠加药理属性
    if (itemId === 'book_sun_notes' && (p.alchNotesBonus || 0) >= 0.08) return { ok: false, msg: '这本《炮炙札记》你已逐页吃透，再翻也难添新得（成丹心得已记牢，无须再耗六日）。' };
    if (itemId === 'book_mo_notes' && p.hasMoBook) return { ok: false, msg: '《青囊医方残卷》里的字句你早已烂熟于心，再读只是温习，不必再耗六日。' };
    if (itemId === 'book_dayan') {
      const s3 = FRX.Engine.CanonTrack && FRX.Engine.CanonTrack.S3;
      if (!s3) return { ok: false, msg: '玉简传承法门尚未整备妥当。' };
      const r = s3.studyDayan(S);
      if (r.ok && r.days > 0) Clock().advanceDays(S, r.days, {});
      return { ok: r.ok, msg: r.msg };
    }
    if (itemId === 'item_yinshu' || itemId === 'item_jinshu') {
      return { ok: false, msg: '这枚古篆薄页不是普通书册，不能翻两页便读懂：请到「岳麓殿地火静室」研读银色书页，或开辟灵眼洞府后到「古篆参解」处对照金银两页参研（此次翻看不耗六日）。' };
    }
    if (itemId !== 'book_sun_notes' && itemId !== 'book_mo_notes') {
      const hint = itemId === 'book_qingxi' ? '《青溪笔录》可在太南谷坊市手札处摊开对照舆图细看，无须按普通医方册研读。' : '这本册子眼下只能收着作凭证参考，从字里行间读不出能立刻长进的法门（未耗你六日光阴）。';
      return { ok: false, msg: hint };
    }
    Clock().advanceDays(S, 6, {});
    p._lastReadBookDay = S.day;
    if (itemId === 'book_sun_notes') {
      p.alchNotesBonus = 0.08; p.pharmacology = Math.min(95, (p.pharmacology || 20) + 10);
      api.note(S, '你花了六天把孙药师那本写满批注的《炮炙札记》翻烂了边角。那些前人用一炉炉废丹换来的火候口诀，让你少走三年弯路（药理至多 +10，炼丹成丹率永久 +8%，已吃透不可重复研读刷取）。');
      return { ok: true, msg: '研读孙药师手批《炮炙札记》完毕：药理至多 +10，炼丹成丹率永久 +8%。你把每一页边角的小字都记在了心里。' };
    }
    if (itemId === 'book_mo_notes') {
      p.hasMoBook = true; p.pharmacology = Math.min(95, (p.pharmacology || 20) + 8);
      api.note(S, '墨居仁留下的《青囊医方残卷》里夹杂着一些不属于凡间医术的丹道字眼——这老匹夫果然一直在偷偷试炼修仙者的丹药！（药理至多 +8，炼丹附加成）');
      return { ok: true, msg: '读罢《青囊医方残卷》，你对药理丹性理解更深了（药理至多 +8，炼丹附加成 +4%，不可重复研读刷取）。' };
    }
    return { ok: false, msg: '这本书现在读不出更多东西。' };
  };

  // 店铺买卖（真实银钱与灵石双钱包，单价受地区物价 priceMult 影响）
  const SHOPS = {
    pharmacy: ['seed_sanwu', 'seed_huanglong', 'seed_ku', 'seed_wangyou', 'herb_sanwu', 'herb_huanglong', 'pill_yangjing', 'pill_qingling', 'pill_yinqi', 'book_mo_notes'],
    smith: ['wpn_duanren', 'wpn_feizhen', 'wpn_dutie', 'poison_wutou', 'poison_mihun', 'mat_brass_vial', 'box_baiyu'],
    grocery: ['pill_bigu', 'mat_brass_vial']
  };
  api.shopStock = function (shopId) {
    return SHOPS[shopId] || SHOPS.pharmacy;
  };
  function itemBasePriceS(it) {
    if (it.priceS) return it.priceS;
    if (it.priceLS) return +(it.priceLS * 4.5).toFixed(1); // 小镇灰市灵石物品折算银钱溢价（无灵石用银钱买的代价）
    return 5;
  }
  // 公平市价基准（用于卖出估价）：1 年为基价，超出 1 年每多 1 年溢价 25%，上限 25 倍
  // 商店卖 1 年鲜货按市价的 1.15 倍、收 2 株；回收一律按同年份市价的 0.5 倍——同年同区卖回恒为买价 43.5%，杜绝原地倒买倒卖套利
  function marketValueS(it, ageYears) {
    const ay = ageYears == null ? 1 : Math.max(0, ageYears);
    return itemBasePriceS(it) * (1 + Math.min(25, Math.max(0, ay - 1) * 0.25));
  }
  api.marketValueS = marketValueS;
  api.buyPriceFor = function (it) {
    const isHerb = !!it && (it.cat === 'herb' || (it.id && it.id.indexOf('herb_') === 0));
    return itemBasePriceS(it) * (isHerb ? 2 : 1) * (isHerb ? 1.15 : 1.1);
  };
  api.sellValueFor = function (S, it) {
    const def = FRX.Data.Items[it.id];
    const p = api.player(S), node = Nodes()[p.location];
    const mult = (node && S.world.regionState[node.region]) ? S.world.regionState[node.region].priceMult : 1;
    const raw = marketValueS(def, it.ageYears != null ? it.ageYears : 1) * mult * (it.count == null ? 1 : it.count) * 0.5;
    return Math.max(0.1, +raw.toFixed(1));
  };
  api.buy = function (S, shopId, itemId) {
    const p = api.player(S), it = FRX.Data.Items[itemId];
    if (!it || it.unsellable) return { ok: false, msg: '此物非卖品。' };
    const node = Nodes()[p.location];
    const mult = (node && S.world.regionState[node.region]) ? S.world.regionState[node.region].priceMult : 1;
    const isHerb = itemId.indexOf('herb_') === 0;
    const price = +(api.buyPriceFor(it) * mult).toFixed(2);
    if (p.silver < price) return { ok: false, msg: '银钱不够：「' + it.name + '」眼下要 ' + price.toFixed(1) + ' 两，你身上只有 ' + p.silver.toFixed(1) + ' 两。' };
    p.silver = +(p.silver - price).toFixed(2);
    Sref().addItem(p, itemId, isHerb ? 2 : 1, isHerb ? { ageYears: 1 } : undefined);
    return { ok: true, msg: '你花 ' + price.toFixed(1) + ' 两银子买下了「' + it.name + '」' + (isHerb ? '两株（药铺一年生鲜药材：交公账或配药可用，炼三年以上陈丹药仍需自种田或另寻陈货）' : '') + '。' };
  };

  // 出售药材（按具体堆叠条目的索引与药龄结算）
  api.sellInvItem = function (S, invIndex) {
    const p = api.player(S);
    const it = p.inv[invIndex];
    if (!it) return { ok: false, msg: '物品不存在。' };
    if (it.count != null && it.count <= 0) { p.inv.splice(invIndex, 1); return { ok: false, msg: '这一格早已耗尽，没有可卖钱的实物（已替你收起空包装）。' }; }
    const def = FRX.Data.Items[it.id];
    if (!def) return { ok: false, msg: '物品来历不明，无法出售。' };
    if (def.unsellable) return { ok: false, msg: '「' + def.name + '」对你干系重大或牵连人情，不能随手卖掉。' };
    if (it.id === 'book_sun_notes') return { ok: false, msg: '这是故人留给你的一番心血手批，卖了于心何忍？' };
    let val = api.sellValueFor(S, it);
    let overNote = '';
    const soldQty = Math.max(1, Math.floor(it.count == null ? 1 : it.count));
    if (it.ageYears != null && it.ageYears >= 40 && FRX.Engine.Intent && FRX.Engine.Intent.quoteHighAgeSale) {
      // 防堆叠绕闸：按实际出售株数逐株判定配额并分段计价（配额内正价、超配额按比例折价），严禁整组只占 1 株配额
      const unitVal = api.sellValueFor(S, Object.assign({}, it, { count: 1 }));
      let sumVal = 0, overCnt = 0, firstNote = '';
      for (let k = 0; k < soldQty; k++) {
        const qt = FRX.Engine.Intent.quoteHighAgeSale(S, p.location, it.ageYears, unitVal);
        sumVal += qt.unitPrice;
        if (qt.capped) { overCnt++; if (!firstNote) firstNote = qt.note || ''; }
      }
      val = +(sumVal).toFixed(2);
      if (overCnt > 0) {
        overNote = (firstNote ? firstNote + ' ' : '') + (soldQty > 1
          ? '（本组共 ' + soldQty + ' 株：' + (soldQty - overCnt) + ' 株按配额内正价、' + overCnt + ' 株超本月/本季收购配额折价，合计实收 ' + val.toFixed(1) + ' 两）'
          : '（本月/本季商号高价老药收购配额已满，本株实收 ' + val.toFixed(1) + ' 两）');
      } else if (soldQty > 1) {
        overNote = '（本组共 ' + soldQty + ' 株高年份灵药均在当月配额内按正价收购，合计实收 ' + val.toFixed(1) + ' 两）';
      }
    }
    p.inv.splice(invIndex, 1);
    p.silver = +(p.silver + val).toFixed(2);
    if (it.ageYears && it.ageYears >= 40) {
      p._highAgeSales = (p._highAgeSales || 0) + soldQty;
      if (p._highAgeSales >= 2) {
        api.note(S, '你连番拿出高得离谱年份的药材，药铺掌柜看你的眼神变得又热又惧，暗地里已有人向门口几个闲汉使眼色。（怀璧其罪风险上升！）');
      }
    }
    return { ok: true, msg: '你将「' + def.name + '」卖给掌柜，换回 ' + val.toFixed(1) + ' 两白银。' + overNote };
  };

  // 埋玉盒与挖回（跨世死物封存）
  api.buryItemIntoBox = function (S, invIndex, burySpot) {
    const p = api.player(S);
    if (Sref().countItem(p, 'box_baiyu') <= 0) return { ok: false, msg: '需要一只白玉盒（去青牛镇铁匠暗器铺买一只）。' };
    const it = p.inv[invIndex];
    if (!it) return { ok: false, msg: '没有这件东西。' };
    if (it.count != null && it.count <= 0) return { ok: false, msg: '这一格已经空了，没有可封入玉盒的实物。' };
    const nodeId = burySpot || p.location;
    const pack = Object.assign({}, it);
    p.inv.splice(invIndex, 1);
    Sref().removeItem(p, 'box_baiyu', 1);
    const st = {
      id: Sref().uidGen(S, 'stash'), node: nodeId, buriedDay: S.day,
      items: [pack], byUid: p.uid, byName: p.name, opened: false,
      note: p.name + '亲手封进白玉盒埋下（内有' + FRX.Data.Items[it.id].name + '）'
    };
    S.stashes.push(st);
    // 自动为玩家插一枚朱笔私人标记（只有玩家看得见！）
    S.privateMarks.push({ id: st.id + '_mk', node: nodeId, text: '前世（' + p.name + '）在' + Nodes()[nodeId].name + '埋了一只白玉盒，里面是' + FRX.Data.Items[it.id].name + '。', lifeNum: S.lifeNum });
    api.note(S, '你在' + Nodes()[nodeId].name + '寻了处背阴隐蔽的土坡，把装着「' + FRX.Data.Items[it.id].name + '」的白玉盒深深埋进土里踩平。你悄悄在舆图手札上画了个只有自己懂的朱笔记号。');
    return { ok: true, msg: '已封盒深埋，并在舆图手札上留下了你的朱笔私人标记（下一世投胎回来，这个标记依然在你手里！）' };
  };

  api.digStash = function (S, stashId) {
    const p = api.player(S);
    const st = S.stashes.find(x => x.id === stashId);
    if (!st || st.opened) return { ok: false, msg: '这里没有可挖出的未动玉盒了。' };
    if (p.location !== st.node) return { ok: false, msg: '你人不在埋藏地点，得亲自赶到那里动手挖土。' };
    st.opened = true;
    const yearsBuried = Math.max(0, (S.day - st.buriedDay) / 365);
    Clock().advanceDays(S, 1, {});
    const msgs = [];
    st.items.forEach(it => {
      const def = FRX.Data.Items[it.id];
      if (it.ageYears) {
        // 丹草药性随百年衰减，凡材干燥腐烂部分
        const decay = Math.min(0.8, yearsBuried / 80);
        const remain = Math.max(0, 1 - decay);
        it.ageYears = +(it.ageYears * (0.4 + 0.6 * remain)).toFixed(1);
        if (remain <= 0.2 && (it.count == null ? 1 : it.count) > 0) msgs.push('「' + def.name + '」在土中封存年久，根茎早已朽烂成土');
        it.count = remain > 0.2 ? (it.count == null ? 1 : it.count) : 0;
      } else if (def.cat === 'pill') {
        // 丹药年份太久药性流失大半，但玉瓶丹底仍有残渣
        if (yearsBuried > 12 && rng().chance(S, Math.min(0.8, yearsBuried / 90))) {
          msgs.push('其中一瓶丹药开封后已经发霉变质，不能服用了（岁月不饶死物）');
          it.count = 0;
        }
      }
      const qty = it.count == null ? 1 : it.count;
      if (qty > 0) {
        Sref().addItem(p, it.id, qty, it.ageYears ? { ageYears: it.ageYears } : undefined);
        msgs.push('找回了「' + FRX.Data.Items[it.id].name + '」');
      }
    });
    api.note(S, '你凭着记忆里的记号刨开泥土，白玉盒上的封泥还在！撬开盒盖——' + (msgs.length ? msgs.join('；') + '。' : '盒子里的东西早已在岁月里朽坏了。'));
    return { ok: true, msg: msgs.length ? ('白玉盒开启：' + msgs.join('；')) : '盒子已朽，里面空空如也。' };
  };

  api.placePrivateMark = function (S, nodeId, text) {
    if (!text || !text.trim()) return { ok: false, msg: '总得写点什么，免得下一世自己看不懂。' };
    S.privateMarks.push({ id: Sref().uidGen(S, 'pmk'), node: nodeId || api.player(S).location, text: text.trim().slice(0, 80), lifeNum: S.lifeNum });
    return { ok: true, msg: '朱笔私标已写进你的随身手札——它会跨世保留，只有你自己看得到。' };
  };

  // 墓碑探访（NPC 生活痕迹与扫墓对话）
  api.visitGraves = function (S, nodeId) {
    const list = S.graves.filter(g => g.node === (nodeId || api.player(S).location));
    return { ok: true, graves: list };
  };

  // 行囊内直接服丹或研读等统一行藏操作
  api.useInvItem = function (S, invIndex) {
    const p = api.player(S);
    const it = p.inv[invIndex];
    if (!it) return { ok: false, msg: '物品不存在。' };
    const def = FRX.Data.Items[it.id];
    if (FRX.Engine.Laws && FRX.Engine.Laws.canUseItem) {
      const cu = FRX.Engine.Laws.canUseItem(S, p, it.id, 'use');
      if (!cu.ok) return { ok: false, code: cu.code, msg: cu.msg };
    }
    if (def.cat === 'pill') return api.takePill(S, it.id);
    if (def.cat === 'book') return api.readBook(S, it.id);
    return { ok: false, msg: '这个物件要在对应的场合使用（如种子在药田下种、暗器在斗法时打出）。' };
  };

  // 后山掘土寻瓶：韩立习惯把小绿瓶埋在神手谷土下，若他身死或遁走而瓶未随身，可在后山掘土寻回
  api.digBottle = function (S) {
    const p = api.player(S), b = S.world.bottle;
    if (p.location !== 'shenshou') return { ok: false, msg: '你不在神手谷，掘这里的土有什么用？得回神手谷后山药田一带找。' };
    if (b.ownerUid === p.uid) return { ok: false, msg: '小绿瓶就在你身上揣着呢。' };
    if (b.ownerUid && b.ownerUid !== 'npc_hanli' && S.people[b.ownerUid] && !S.people[b.ownerUid].dead) {
      return { ok: false, msg: '那只小绿瓶眼下在活人「' + S.people[b.ownerUid].name + '」身上，不在土里埋着。' };
    }
    if (b.ownerUid == null && b.spot && b.spot.indexOf('dropped_at:') === 0 && b.spot !== 'dropped_at:shenshou') {
      const dropNode = b.spot.slice('dropped_at:'.length);
      return { ok: false, msg: '小绿瓶掉落的地方不在神手谷后山，而是在「' + ((Nodes()[dropNode] || {}).name || dropNode) + '」一带，得赶去那里寻回。' };
    }
    const rep = api.advanceTime(S, 4, 'normal');
    if (!rep.ok || p.dead || S.pendingRebirth || S.stage) return { ok: false, msg: '搜寻途中突生变故或身体不支，掘土只得作罢。' };
    const clueBonus = S.flags.sawHanSecret || (S.world.deadDropBottle || S.world.duosheVictorText) ? 0.2 : 0;
    const pFind = 0.34 + clueBonus;
    if (FRX.Engine.rng.chance(S, pFind) || b.spot === 'buried_soil' && FRX.Engine.rng.chance(S, 0.2)) {
      b.spot = 'outer_pack';
      Sref().transferBottle(S, p.uid, '在神手谷后山翻掘新土与乱石坡掘出韩立深埋的小绿瓶');
      S.flags.dugBottle = true;
      api.note(S, '你在后山药田外围一处草根异常的背阴土坡下挖了半尺深，铁锹“当”地磕在了一块硬物上——拨开湿泥，一只温润的青色小瓶静静躺在油布包里！韩立把它藏得极深，可还是被你寻到了！');
      return { ok: true, found: true, msg: '掘地三尺，你终于在土坑里寻回了那只青绿叶片纹的小绿瓶！' };
    }
    b.spot = b.spot || 'buried_soil';
    api.note(S, '你在神手谷后山猫着腰挖了四天，翻出的全是碎石头和蚯蚓，连只完整的瓦罐都没见着——藏瓶的土坑埋得比你想象的还刁钻。');
    return { ok: true, found: false, msg: '你在后山挖了四天土，一无所获（每次耗时 4 天，可换个土坡再挖；若听过他埋瓶的风声会更容易找到）。' };
  };

  FRX.Engine.Actions = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
