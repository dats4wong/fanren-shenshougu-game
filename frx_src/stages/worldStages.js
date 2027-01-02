/* 世界事件大舞台：野狼帮大战（金光上人 / 升仙令争夺）与 嘉元城墨府严氏暖阳宝玉终章 */
(function (root) {
  'use strict';
  const FRX = root.FRX = root.FRX || {};
  FRX.Stages = FRX.Stages || {};
  const Sref = () => FRX.Engine.State;
  const Laws = () => FRX.Engine.Laws;
  const Clock = () => FRX.Engine.Clock;
  const rng = () => FRX.Engine.rng;

  // ==================== 野狼帮大战 ====================
  function enterWolfWar(S) {
    const w = S.world.wolfWar;
    const me = S.people[S.playerUid];
    if (w.state !== 'erupted') return { ok: false, msg: '山下的喊杀声还没有连成一片。' };
    const hanAlive = !S.people.npc_hanli.dead;
    const lfyAlive = !!(S.people.npc_lifeiyu && !S.people.npc_lifeiyu.dead);
    const playerIsHan = S.playerUid === 'npc_hanli' && S.mode === 'hanli';
    S.stage = {
      type: 'wolf_war', art: 'war', title: '彩霞山血战 · 野狼帮攻山',
      round: 0, qixuanMorale: 42, wolfPush: 60, goldRevealed: false, goldFought: false,
      hanInvolved: hanAlive && !playerIsHan, merit: 0,
      log: [
        '彩霞山的山风今夜全成了血腥味。野狼帮数千帮众举着火把与云梯撞向七玄门山寨，喊杀声像潮水一样撞在崖壁上。山门内的铜锣敲得震天响，到处都是奔跑呼号的弟子与拖家带口往内山退的长老家属。',
        lfyAlive
          ? '厉飞雨提着一柄卷了刃的长刀浑身是血地从山门退回来，一看到你眼睛就亮了：“你可算来了！这帮疯子这是要灭七玄门的门！跟我去守住断魂坡！”——而山道更高处的林子里，你似乎瞥见了一抹与这战场格格不入的金光。'
          : '七玄门的弟子们举着刀枪结阵死战，长老们呼喝着退守内寨，刀光与火海映红了半边夜空——山道上却再也寻不见那个总提着卷刃长刀冲在前头的厉飞雨身影（他已不在人世）。而在更高处的林子里，你似乎瞥见了一抹与这战场格格不入的金光。'
      ]
    };
    return S.stage;
  }

  function wolfView(S) {
    const st = S.stage, me = S.people[S.playerUid];
    const gold = S.people.npc_jinguang;
    const w = S.world.wolfWar;
    const lfyAlive = !!(S.people.npc_lifeiyu && !S.people.npc_lifeiyu.dead);
    const acts = [
      { key: 'charge', label: lfyAlive ? '提刀跟着厉飞雨冲上断魂坡' : '提刀随七玄门守山弟子冲上断魂坡', sub: '血战野狼帮精锐，杀退他们一波攻势（有受伤风险，累积江湖声望与赏钱）' },
      { key: 'hunt_elite', label: '独走小路，截杀落单的野狼帮头目', sub: '凭你的暗器、毒粉或法器猎杀头目（收益高，需硬实力）' }
    ];
    if (!st.goldRevealed) {
      acts.push({ key: 'watch_gold', label: '避开正面人堆，悄悄靠近去观察那抹“金光”的来路', sub: '保住性命看门道：那个金光闪闪的人到底是何方神圣？' });
    } else if (!gold.dead) {
      const hanIn = st.hanInvolved ? '韩立也会在暗处同时出手，与你形成前后夹击' : '正面硬撼需掂量自己的斤两，他的符宝极耗法力';
      acts.push({ key: 'duel_gold', label: '【夺宝杀机】对金光上人下手！（夺他的黑匣剑符、古令与符箓）', sub: '他知道你看到了他的底细！' + hanIn });
      acts.push({ key: 'tell_han', label: '把金光上人的底细悄悄透给后山暗处的韩立', sub: '结一份善缘：告诉他对方法力耗得快，提示他防备黑匣剑符与金光符罩' });
    } else {
      acts.push({ key: 'after_war', label: '大战已然分出胜负，去断魂坡看最后的收局', sub: '看看战后七玄门与熟悉之人的下落' });
    }
    acts.push({ key: 'leave_war', label: '这浑水太深，趁夜沿着后山小道撤出战场', sub: '保命要紧，外面的事日后再说' });

    const bars = [
      { label: '七玄门守山士气', hp: Math.round(st.qixuanMorale), maxHp: 100, mp: 0, maxMp: 0 },
      { label: me.name + '气血', hp: Math.round(me.hp), maxHp: me.maxHp, mp: Math.round(me.mp), maxMp: me.maxMp }
    ];
    if (st.goldRevealed && !gold.dead) bars.push({ label: '金光上人（神秘修士）', hp: gold.hp, maxHp: gold.maxHp, mp: Math.round(gold.mp), maxMp: gold.maxMp });

    return {
      title: st.title, art: 'war', npcUid: (st.goldRevealed && !gold.dead) ? 'npc_jinguang' : (lfyAlive ? 'npc_lifeiyu' : null),
      npcPose: st.goldRevealed ? 'fight' : 'fight', playerPose: 'fight', bars, narration: st.log.slice(-6), actions: acts
    };
  }

  function wolfChoose(S, key) {
    const st = S.stage, me = S.people[S.playerUid];
    const w = S.world.wolfWar, gold = S.people.npc_jinguang;
    const lfyAlive = !!(S.people.npc_lifeiyu && !S.people.npc_lifeiyu.dead);

    if (key === 'leave_war') {
      Clock().advanceDays(S, 1, {});
      S.stage = null;
      Sref().addLifeLog(S, me.uid, '你没有卷进断魂坡的人肉磨盘，趁着后山夜色的掩护离开了彩霞山。山下火光烧红了半边天，能活着离开战场已是万幸。');
      return { ok: true, left: true };
    }

    st.round += 1;
    if (key === 'charge') {
      // 一场江湖武人战（简单抽样血量与杀敌结算，保真战损）
      const killNum = rng().int(S, 2, 8) + Laws().effCombatLayer(me);
      const hurt = rng().int(S, 12, 34);
      me.hp = Math.max(1, me.hp - hurt);
      st.qixuanMorale = Math.min(100, st.qixuanMorale + 9);
      st.wolfPush = Math.max(0, st.wolfPush - 10);
      st.merit += killNum * 2;
      me.silver = +(me.silver + killNum * 1.6).toFixed(1);
      Clock().advanceDays(S, 1, {});
      st.log.push(lfyAlive
        ? '断魂坡上砍刀卷刃了就换石头砸！你跟着厉飞雨带人连突三阵，亲手放倒了 ' + killNum + ' 个红了眼的狼帮汉子，自己也挨了一刀背，气血 '-hurt+' 点。山门弟兄们爆发出震天的怒吼，七玄门士气为之一振（战后七玄门论功分赏，你领到了约 ' + (killNum * 1.6).toFixed(1) + ' 两赏银）。'
        : '断魂坡上砍刀卷刃了就换石头砸！你随七玄门守山弟子结阵连突三阵，亲手放倒了 ' + killNum + ' 个红了眼的狼帮汉子，自己也挨了一刀背，气血 '-hurt+' 点。山门弟兄们爆发出震天的怒吼，七玄门士气为之一振（战后七玄门论功分赏，你领到了约 ' + (killNum * 1.6).toFixed(1) + ' 两赏银）。');
    } else if (key === 'hunt_elite') {
      // 用通用斗法打一员野狼帮堂主（无 uid，建临时用金光战斗测试？不建多余人：直接做概率与战力检定）
      const myPow = Laws().combatPowerBase(me) + (Sref().countItem(me, 'wpn_dutie') > 0 ? 12 : 0);
      const elitePow = 42 + rng().range(S, 0, 25);
      Clock().advanceDays(S, 1, {});
      if (myPow >= elitePow) {
        const gain = rng().int(S, 18, 38);
        me.silver = +(me.silver + gain).toFixed(1);
        st.qixuanMorale = Math.min(100, st.qixuanMorale + 6);
        st.merit += gain;
        st.log.push('你在乱军死角里堵住了一名腰挂银腰牌的狼帮堂主！一番短暂凶险的搏杀后，你的铁莲子精准打穿了他的膝弯与咽喉。你割下他的腰牌领功，又从他怀里摸出了 ' + gain + ' 两赃银——干净利落！');
      } else {
        me.hp = Math.max(5, me.hp - 26);
        st.log.push('那人竟是野狼帮出名的亡命头目，贴身短打凶悍得吓人！你肩头挨了一记重锤，堪堪用毒粉迷了他的眼才勉强脱身，气血大损。');
      }
    } else if (key === 'watch_gold') {
      st.goldRevealed = true;
      Clock().advanceDays(S, 1, {});
      st.log.push('你伏在山道乱石后看了半个时辰，冷汗一点点浸湿了后背——那个浑身罩在金灿灿光芒里的人根本不是什么横练金钟罩！他是在凭空丢出一道道黄色纸符、半空中浮着一柄巴掌大的小剑，甚至祭出了一块足足丈许宽的“金砖”影，把七玄门几位长老像砸核桃一样砸得筋断骨折！',
        '更让你心惊的是，那金光每亮一次，他本人的脸色就白一分——他发符的手法虽快，可体内法力像开了闸的水一样哗哗往外泄！这不是凡人武学，这和你体内那一丝《长春功》真元同源，却强横了百倍！');
      me.knowsXianxia = true;
    } else if (key === 'tell_han') {
      if (gold.dead) { st.log.push('那金光早已熄灭了，人已不在。'); }
      else {
        const han = S.people.npc_hanli;
        han.rel.trust = Math.min(100, han.rel.trust + 14);
        han.rel.affinity = Math.min(100, han.rel.affinity + 8);
        me.hanGoldTip = true;
        st.log.push('你在后山一处塌了半边的柴房后找到了正在调息的韩立。你没有直接扑上去，只隔着十步远把那句话说了：“他那些黄纸和金光板砖很费他自家的力气，你多耗他两轮，别硬接第一下。”',
          '韩立握着药锄的手微微一顿，抬起头深深看了你一眼。那是同类之间才懂的谨慎眼神。“……多谢。这份情，我记下了。”（韩立信任提升，夺宝时他会优先记你的好处。）');
        Clock().advanceDays(S, 1, {});
      }
    } else if (key === 'duel_gold') {
      // 与金光上人正面斗法：若韩立 NPC 在场（且非玩家本人）且与韩立信任过得去，韩立暗中夹击
      st.goldFought = true;
      let ally = null;
      if (st.hanInvolved && S.people.npc_hanli.rel.trust >= 40 && me.uid !== 'npc_hanli') {
        ally = 'npc_hanli';
        // 韩立夹击出力，但注意：战利品搜身规则由 loot 决定，若玩家是最后一刀或深度搜身拿全物；为避免韩立不公平分走战利品，设定盟友只是“牵制对方法力消耗”（把金光 mp 先打掉 40%）而不作为 allyUid 抢夺归属判定
        gold.mp = Math.max(0, gold.mp - 30);
      }
      S.stage = null;
      const extraIntro = (ally ? '你动手的同时，后山暗影里猛地飞出一蓬寒光针芒与火球——韩立果然守诺出手牵制！金光上人大惊失色，手忙脚乱召回那道灰芒剑符护住面门，一身法力瞬间乱了三成！' : '你不再掩饰身形，提着兵刃从暗处直扑那团金光！金光上人又惊又怒：“七玄门竟有筑基前辈在附近？不对……是你这个小娃娃？！”');
      FRX.Stages.Combat.startCombat(S, 'npc_jinguang', {
        title: '金光陨落 · 夺宝生死战', art: 'war', intent: 'kill', chaos: true, safeNode: 'qingniu',
        intro: extraIntro
      });
      // 标记若胜，确保升仙令/符宝随 deep loot 归玩家（韩立只牵制不抢战利品，原著韩立线则是玩家本人打）
      return { ok: true, combat: true };
    } else if (key === 'after_war') {
      S.stage = null;
      return { ok: true, done: true };
    }

    // 检查大战后台是否已落幕（resolveRemoteWolfWar 在 tickWorld 内满 30 天已结算）
    if (w.state === 'resolved' || (w.startedDay && S.day - w.startedDay >= 30)) {
      if (w.state !== 'resolved') FRX.Engine.WorldTick.resolveRemoteWolfWar(S);
      const endLog = [
        '第十几日后的清晨，山雨倾盆而下，把彩霞山的血污冲刷进泥泞里。野狼帮终究没能啃下七玄门最后的内寨，丢下漫山遍野的尸体和伤兵潮水般退了兵，帮主重伤、元气大伤，从此只能缩回南部舔舐伤口。',
        lfyAlive
          ? '厉飞雨拄着断刀坐在台阶上冲你咧嘴一笑，脸上全是血痂：“活着就好……活着就好。”而你在满地狼藉间收回了目光——那个曾经金光万丈的人，如今不管是死是活，都只属于这乱世里的一段旧闻了。'
          : '幸存的七玄门弟子互相搀扶着坐在台阶上，你扫过一张张满是血污的面孔，却寻不见那个总提着卷刃长刀的厉飞雨——他早已留在了此前的岁月里。而那个曾经金光万丈的人，如今不管是死是活，也都只属于这乱世里的一段旧闻了。'
      ];
      st.qixuanMorale = 80; st.wolfPush = 0;
      st.log = st.log.concat(endLog);
      return { ok: true, ended: true };
    }
    return { ok: true };
  }

  // 若玩家击杀金光上人后按普通 combat loot 深度搜身：处理升仙令不在普通 inv 的情况（已在 combat.lootChoose 处理：ownerId === deadP.uid 时转移给玩家）
  // 当金光上人被后台野狼帮大战或别人杀死时，worldTick 已做归属处理。

  // ==================== 嘉元城墨府严氏（解阴毒终章） ====================
  function ensureYan(S) {
    if (!S.world.yan) {
      S.world.yan = { trust: 10, hostility: 0, dealKill: false, dealLoan: false, loanDueDay: 0, borrowedFromNpc: false, ouyangDead: S.people.npc_ouyang.dead, grudge: false };
    }
    S.world.yan.ouyangDead = S.people.npc_ouyang.dead;
    return S.world.yan;
  }

  function enterYanTalk(S) {
    const y = ensureYan(S), me = S.people[S.playerUid];
    const known = !!(y.dealKill || y.dealLoan || y.ouyangDead);
    S.stage = {
      type: 'yan_talk', art: 'manor_interior', title: '嘉元城墨府 · 正厅见严氏',
      loanMode: false, toldTruth: known,
      log: ['墨府朱漆大门侧旁，门房先是斜眼打量你这个外乡客，直到听见“神手谷”“墨居仁”几个字，脸色才猛地变了。不多时，丫鬟引你穿过两重冷冷清清的花厅，在正厅见到了端坐主位的严夫人。']
    };
    refreshYanLog(S);
    return S.stage;
  }

  function refreshYanLog(S) {
    const st = S.stage, me = S.people[S.playerUid], y = ensureYan(S);
    const hasLetter = Sref().countItem(me, 'token_mo_letter') > 0;
    if (st.log.length === 1) {
      st.log.push('严氏一身深紫暗纹衣裙，领口袖口滚着细金线，发髻挽得一丝不乱，保养得宜的面容上却带着挥之不去的忧色。她捧着茶盏，目光锐利地扫过你的眉眼：“你说是从神手谷来的……我夫君，他如今怎么样了？”');
      if (hasLetter) st.log.push('（你怀里揣着墨居仁那封未寄出的绝笔信。这封信，或许能让眼前这个女人相信你绝非骗子；而信里写的另一件事，也是你唯一的生机。）');
    }
    if (y.ouyangDead && !y.ouyangLogShown) {
      y.ouyangLogShown = true;
      st.log.push('厅外忽然快步走进来一名管事，在严氏耳边低声急报了几句。严氏猛地抬头看向你，茶盏里的水溅了出来：“欧阳飞天……他真的死在外面了？！”');
    }
  }

  function yanView(S) {
    const st = S.stage, me = S.people[S.playerUid], y = ensureYan(S);
    const acts = [];
    const hasLetter = Sref().countItem(me, 'token_mo_letter') > 0;
    const hasYindu = !!me.yindu;

    if (!st.toldTruth) {
      if (hasLetter) acts.push({ key: 'show_letter', label: '取出墨居仁的绝笔信双手呈上：“严夫人，这是墨大夫留给您的家书。”', sub: '亮明遗物来历（注意：信里关于阴毒的段落你可能会觉得烫手）' });
      acts.push({ key: 'ask_jade_plain', label: '开门见山：我需要贵府的“暖阳宝玉”解我体内的阴寒奇毒', sub: '不看情面直接谈交易（对方未必肯信你或轻易借出命根嫁妆）' });
      if (!y.ouyangDead) {
        const fbSeal = me.inv.find(x => x.id === 'fubao_sword_seal' && (x.energyPool == null || x.energyPool > 20));
        acts.push({ key: 'offer_kill', label: '表明来意并主动请缨：我听闻独霸山庄的怒狮欧阳飞天逼府，我替你除掉他，换宝玉借我三日', sub: '他是凡人武道宗师、横练霸王甲刀枪难伤——你要正面破他的横练硬功吗？立下承诺后不可轻弃' });
        if (fbSeal && Laws().effCombatLayer(me) >= 2) acts.push({ key: 'sword_assassin', label: '【剑符暗袭】亮出那张灰色小剑符箓：我潜入山庄，趁他赏月祭剑符一剑破之！', sub: '原著破法：武道宗师不识符宝，误当暗器不避（耗 28 真元与剑符部分威能，符能若不足 20 则不显示）' });
      }
      if (!y.ouyangDead) acts.push({ key: 'offer_money', label: '不谈交情不谈命，直接谈钱：我愿意出重金押金租借宝玉三日', sub: '严氏开价 150 两白银押金（归还宝玉时退 100 两，收 50 两损耗供奉）——也可用神识试谈折抵' });
      acts.push({ key: 'try_steal', label: '谈不拢便拉下脸来：深夜摸进内宅库房强取暖阳宝玉', sub: '风险极高：惊动护院与墨府阴招，一旦失败就是生死大仇' });
      acts.push({ key: 'leave', label: '今日先不谈了，拱手告辞', sub: '离开墨府正厅，再去街上或青牛镇想别的法子' });
    } else {
      // 已亮明身份与阴毒（toldTruth 后进入合作窗口）
      if (y.ouyangDead && !y.loanPaidOff) {
        acts.push({ key: 'borrow_free', label: '【善缘履约】欧阳飞天已死，严氏感念你出手相助，主动借出暖阳宝玉', sub: '在墨府偏房安心温养三日，彻底拔除阴毒（代价：善缘与信义）' });
      } else if (y.dealLoan) {
        acts.push({ key: 'use_paid_jade', label: '【如约借玉】已付押金，随严氏去偏房用暖阳宝玉温养三日解厄', sub: '三日之后宝玉完好归还，严氏退你 100 两押金' });
      } else {
        if (!hasLetter || st.letterGiven) {
          acts.push({ key: 'offer_kill', label: '替墨府杀掉独霸山庄的怒狮欧阳飞天，换严氏借玉解毒的人情', sub: '欧阳飞天是凡人武道宗师（霸王甲护体、气血浑厚），可潜赴城外独霸山庄截杀（有曲魂相助更佳）' });
          const fbSeal2 = me.inv.find(x => x.id === 'fubao_sword_seal' && (x.energyPool == null || x.energyPool > 20));
          if (fbSeal2 && Laws().effCombatLayer(me) >= 2) acts.push({ key: 'sword_assassin', label: '【剑符暗袭】用怀里的剑符潜入山庄暗袭欧阳飞天', sub: '趁他园中独自赏月祭出灰芒剑符——他自恃霸王甲误当暗器不避（耗 28 真元与剑符部分威能）' });
          acts.push({ key: 'offer_money', label: '掏 150 两白银押金，直接付钱借玉三日（退 100 两）', sub: '不伤和气也不赌命的解决方式，前提是荷包够鼓' });
        }
        acts.push({ key: 'try_steal', label: '谈崩了便趁夜强闯内库夺玉！', sub: '与整个墨府为敌，后果自负' });
      }
      acts.push({ key: 'leave', label: '先行告辞回客栈/街上，过几日再来', sub: '留时间自己去赚钱、买符或找帮手' });
    }

    // 若宝玉已在玩家手上未温养（例如偷玉得手或刚拿到）在场景提供温养按钮
    if (me._holdWarmJade && !me._jadeHeating) {
      acts.unshift({ key: 'warm_jade', label: '【立即温养】取出暖阳宝玉贴身置于心口，闭关三日逼出寒毒', sub: '温养三日：阴毒全清（若宝玉为强取偷盗所得，严府那边自有后账要算）' });
    }

    const bars = [];
    if (me.yindu) {
      const left = Math.max(0, Math.round(me.yindu.deadlineDay - S.day));
      bars.push({ label: '阴毒死期倒计时（' + (me.yindu.revealed ? '已明真相' : '未知暗毒') + '）', hp: left, maxHp: 730, mp: 0, maxMp: 0, isDays: true });
    }
    return { title: st.title, art: 'manor_interior', npcUid: 'npc_yanshi', npcPose: y.grudge ? 'angry' : 'normal', playerPose: 'normal', narration: st.log.slice(-6), actions: acts, bars };
  }

  function yanChoose(S, key) {
    const st = S.stage, me = S.people[S.playerUid], y = ensureYan(S);
    const startYanCombat = () => {
      S.stage = null;
      FRX.Stages.Combat.startCombat(S, 'npc_ouyang', {
        title: '独霸山庄 · 截杀怒狮欧阳飞天', art: 'manor_night', intent: 'kill', blocked: false, chaos: !!me.hasQuHun, safeNode: 'jiayuan',
        intro: '月华如水洒在城外独霸山庄的后园空地上。一个身形魁梧如铁塔、浓眉环眼的壮年汉子正独自负手赏月，见你从暗影中现身，非但不惊，反而仰面发出一声狮吼般的狂笑：“好！墨府那些娘儿们终于舍得请个有点胆色的来了！老夫练的是霸王甲，刀枪不入，今日就拿你的骨头试试老夫的拳！”（他通体无半分真元流转，纯是凡人武道宗师——硬碰横练极耗气血，符箓法器方能破其横练。）',
      });
      if (me.hasQuHun && S.stage && S.stage.type === 'combat') {
        // 曲魂助战走既有 chaos 混战空隙（不胜时提高突围脱身权重），不再叠加虚假每按钮回血补丁
        S.stage.log.push('你取出黄铜小钟「引魂钟」，指节轻叩钟身「噹」的一响——曲魂闻声上前，魁梧如铁塔的身躯默然杀入战团替你牵制对手。这具不知痛楚的铁奴听命随行，纵然战局不利，混战中也能替你撕开一道脱身空隙！');
      }
    };

    switch (key) {
      case 'show_letter':
        S.stage.toldTruth = true; S.stage.letterGiven = true;
        y.trust += 35;
        st.log.push('严氏拆开那封熟悉的字迹，越看手抖得越厉害。看到末尾“吾妻”二字时，她的眼圈倏地红了，却死死咬着嘴唇没让眼泪掉下来——她是个当家作主的女人，越痛越冷静。',
          '她抬起头，声音轻而冷：“夫君他……是不是已经走了？还有，你若只是替他送信，为什么偏偏找上了暖阳宝玉？”你把墨居仁暗算后辈、服下解药反中阴毒的来龙去脉缓缓说了。严氏闭上眼睛沉默良久，长长叹了口气：“……他的狠毒与不甘，我比谁都清楚。只可惜，天不遂他愿。”');
        Clock().advanceDays(S, 1, {});
        return { ok: true };
      case 'ask_jade_plain':
        st.toldTruth = true;
        st.log.push('严氏听完你的话，指尖在杯沿上慢慢摩挲，眼神却冷淡下来：“暖阳宝玉是墨府最后的护命符，非亲非故，我只凭你一张嘴就要拿命根子借你？……小兄弟，咱们还是说点实在的罢。要么替我墨府除掉那个逼死人的欧阳飞天，要么拿真金白银来押。”');
        Clock().advanceDays(S, 1, {});
        return { ok: true };
      case 'offer_kill':
        st.toldTruth = true; y.dealKill = true;
        me.promises = me.promises || [];
        if (!me.promises.some(x => x.text.includes('欧阳飞天'))) {
          me.promises.push({ text: '受严氏所托，于嘉元城独霸山庄截杀怒狮欧阳飞天（横练武道宗师），换取暖阳宝玉三日的救命恩情。', day: S.day, kind: 'promise', done: false });
        }
        st.log.push('严氏凝视你半晌，从袖中取出一张画着城外独霸山庄格局的纸推过来：“那欧阳飞天是独霸山庄庄主，一身霸王甲横练刀枪不入，江湖人称怒狮。他派第七弟子吴剑鸣混到我墨府外头盯梢，自己倒夜夜爱在园子里独自赏月——反倒给了刺客可趁之机。只要你能宰了他，暖阳宝玉我立刻借你三日，我严氏说话从不赖账！”',
          '（你的江湖承诺已记入行囊手札：替严氏截杀欧阳飞天。你可回嘉元城场景点「潜赴独霸山庄寻欧阳飞天」动手；若身怀剑符与炼气真元，也可直接在此处选「剑符暗袭」！）');
        return { ok: true };
      case 'sword_assassin': {
        const meNow = me;
        const fbIt = meNow.inv.find(x => x.id === 'fubao_sword_seal' && (x.energyPool == null || x.energyPool > 20));
        if (y.ouyangDead || S.people.npc_ouyang.dead) return { ok: false, msg: '欧阳飞天已死，无需再动手。' };
        if (!fbIt || Laws().effCombatLayer(meNow) < 2) return { ok: false, msg: '你手中没有可用剑符，或修为尚浅（需炼气二层以上或已入筑基方能驱动符宝灵力）。' };
        fbIt.energyPool = (fbIt.energyPool == null ? 100 : fbIt.energyPool) - 20;
        meNow.mp = Math.max(0, (meNow.mp || 0) - 28);
        st.toldTruth = true; y.dealKill = true;
        Clock().advanceDays(S, 2, {});
        FRX.Engine.Clock.killPerson(S, S.people.npc_ouyang, '于独霸山庄后园赏月时自负霸王甲未避灰芒，被剑符一剑枭首', meNow.uid);
        y.ouyangDead = true; S.world.ouyangDefeated = true;
        (meNow.promises || []).forEach(pr => { if (pr.text.indexOf('欧阳飞天') >= 0) pr.done = true; });
        st.log.push(
          '你在独霸山庄附近伏了整整两日（时序耗两日），摸清了庄内换防。第三夜月华正盛，欧阳飞天果然独自一人负手立在后园荷塘边赏月，袍角微张、气定神闲。',
          '你屏息贴在屋脊暗处，指尖灵力悄然注入那张画着灰色小剑的符箓。灰光一闪，一道细如丝线的灰芒无声无息地滑过月光——欧阳飞天眼角余光瞥见那点灰光，嘴角甚至浮起一丝不屑：不过是江湖刺客的袖箭暗器，凭他霸王甲护体，偏头避去便罢！',
          '可他这一世横行江湖的经验，在修仙者的符宝面前害死了他。灰芒不是暗器——它快得连残影都未留下，只轻轻一绕，那颗硕大的头颅便与颈项分了家。横练数十年的霸王甲，连一丝阻滞都未能造成。',
          '（欧阳飞天已伏诛！独霸山庄群龙无首，严氏得知消息后对墨府外的威胁大为松解——你现在即可点下方「【善缘履约】」按钮免押金借出暖阳宝玉温养拔毒。' + (fbIt.energyPool <= 0 ? '你的剑符符箓最后一点光华散去，化作一捧符灰消散。' : '剑符威能消耗两成，当前剩余约 ' + Math.round(fbIt.energyPool) + '%。') + '）'
        );
        Sref().addLifeLog(S, meNow.uid, '受严氏之托潜入独霸山庄，以剑符暗袭斩杀号称怒狮的凡人武道宗师欧阳飞天，换得借暖阳宝玉温养拔毒之人情。');
        return { ok: true };
      }
      case 'offer_money':
        if (y.ouyangDead) {
          st.toldTruth = true;
          st.log.push('严氏摆了摆手：“独霸山庄那个恶客既已死在你手里，便是替我墨府上下报了血海深仇，哪还能收你的押金？宝玉只管拿去温养，只盼你往后念着今日这点善缘。”');
          return { ok: true };
        }
        if (me.silver < 150) {
          st.log.push('你硬着头皮报出 150 两押金，可严氏的目光落在你洗得发白的袖口上，只轻轻摇了摇头：“莫要消遣妾身。150 两现银拿来摆在桌上，我立字据借你；拿不出来，还是先回吧。”（你当前只有 ' + me.silver.toFixed(1) + ' 两）');
          return { ok: true };
        }
        me.silver = +(me.silver - 150).toFixed(2);
        st.toldTruth = true;
        y.dealLoan = true; y.loanDeposit = 150; y.loanPaidOff = false;
        st.log.push('你把 150 两雪花银实实在在码在了桌上。严氏眼睛一亮，当即拍板让丫鬟捧来契约文书立下字据：“爽快！押金收 150 两，借你三日；还玉之时，我退你 100 两，另 50 两权当宝玉温阳耗损的谢礼。随我来偏房罢。”');
        return { ok: true };
      case 'borrow_free':
        if (!y.ouyangDead) return { ok: false, msg: '欧阳飞天尚未伏诛，严氏心里那块石头没落地，不会轻易把命根子宝玉外借。' };
        S.stage = { type: 'jade_heal', art: 'manor_interior', title: '偏房温玉 · 拔除阴毒', dayStep: 0, paid: false, freeLoan: true, log: [
          '严氏没有食言。她从陪嫁妆匣最底层的锦盒里取出一块拳头大小、触手温润如玉、隐隐透着暖橘色光晕的古玉——只隔着半尺远，你便觉得丹田里那团盘踞已久的阴寒冰团剧烈地哆嗦了一下。',
          '丫鬟退了出去，房门轻轻掩上。你盘膝坐在暖玉蒲团上，将暖阳宝玉紧紧贴在膻中穴位置，五心朝天缓缓运转真元……'
        ] };
        return { ok: true };
      case 'use_paid_jade':
        if (!y.dealLoan) return { ok: false, msg: '你尚未付押金立借据，严氏不会把命根子宝玉交给你。' };
        // 进入三日温养除毒小舞台（用暖阳宝玉真身账本）
        S.stage = { type: 'jade_heal', art: 'manor_interior', title: '偏房温玉 · 拔除阴毒', dayStep: 0, paid: true, log: [
          '严氏没有食言。她从陪嫁妆匣最底层的锦盒里取出一块拳头大小、触手温润如玉、隐隐透着暖橘色光晕的古玉——只隔着半尺远，你便觉得丹田里那团盘踞已久的阴寒冰团剧烈地哆嗦了一下。',
          '丫鬟退了出去，房门轻轻掩上。你盘膝坐在暖玉蒲团上，将暖阳宝玉紧紧贴在膻中穴位置，五心朝天缓缓运转真元……'
        ] };
        return { ok: true };
      case 'warm_jade':
        S.stage = { type: 'jade_heal', art: 'manor_interior', title: '温玉逼毒 · 三日生死关', dayStep: 0, stolenJade: true, log: [
          '你寻了处僻静无人的客栈客房反锁门窗，把强夺（或尚未归还）到手的那块暖阳宝玉按在心口，咬牙引导真元将暖意一寸寸压入经脉——成败，就在这三日了！'
        ] };
        return { ok: true };
      case 'try_steal':
        {
          // 潜入检定：境界与神识
          const pSteal = Math.min(0.75, Math.max(0.1, 0.22 + Laws().effCombatLayer(me) * 0.1 + (me.shenClarity || 60) / 500));
          Clock().advanceDays(S, 1, {});
          if (rng().chance(S, pSteal)) {
            me._holdWarmJade = true;
            S.world.yanJadeHolder = me.uid; // 暖阳宝玉实物归属
            Sref().removeItem(S.people.npc_yanshi, 'item_warm_jade', 1);
            y.grudge = true;
            st.log.push('三更时分，你避开两名打瞌睡的家丁翻进了内宅小库，用一根铁丝挑开黄铜锁，终于从红绸锦盒里摸到了那块温热的古玉！',
              '可就在你翻窗而出的瞬间，院墙拐角突然亮起了一串灯笼！“有贼！抓住那个小贼——”严氏气急败坏的声音撕破了夜空！你仗着夜色一溜烟翻出了墨府后墙，怀里的暖阳宝玉沉甸甸的——趁现在严府护院还没追上来，立刻找间客房温养逼毒，或者先跑回神手谷老家！');
            return { ok: true, stoleJade: true };
          } else {
            y.grudge = true; y.hostility += 30;
            S.stage = null;
            const guard = Sref().createFighter(S, { name: '墨府护院教头王铁牛', hp: 125, silver: 6, inv: [{ id: 'wpn_duanren', count: 1 }], lifeTags: ['墨府护院总教头'], robe: '#3d4442' });
            guard.location = 'jiayuan';
            return FRX.Stages.Combat.startCombat(S, guard.uid, {
              title: '墨府库房外 · 护院围杀', art: 'manor_night', intent: 'capture', blocked: true, safeNode: 'jiayuan',
              intro: '你刚摸到内宅库房外，四周灯火倏然大亮！护院总教头王铁牛提着一柄厚背鬼头刀，带着四名精壮护院铁桶般围了上来。严氏披着外衫站在廊下，面色铁青：“给脸不要脸的东西！给我打断腿拿下！”'
            });
          }
        }
      case 'leave':
        S.stage = null;
        return { ok: true, left: true };
    }

    // 三日温养舞台
    if (st.type === 'jade_heal') {
      return jadeHealChoose(S, key);
    }
    return { ok: false, msg: '请选择一个具体抉择。' };
  }

  function jadeView(S) {
    const st = S.stage, me = S.people[S.playerUid];
    return {
      title: st.title, art: 'manor_interior', npcUid: 'npc_yanshi', npcPose: 'normal', playerPose: st.dayStep >= 2 ? 'normal' : 'hurt',
      narration: st.log.slice(-5),
      actions: st.done
        ? [{ key: 'finish_heal', label: '收敛真元起身，推开房门让阳光照进来', sub: '体内毒素尽去，天地都跟着清朗了许多' }]
        : [
            { key: 'heal_next', label: '继续静心温养一日（第 ' + (st.dayStep + 1) + ' / 3 天）', sub: '暖阳宝气和你的真元相互印证，阴寒之气正一丝丝被逼往指尖' },
            { key: 'leave', label: '半途收功，不再继续温养', sub: st.paid ? '扣下 150 两押金作毁约赔偿，阴毒未除，即刻离开' : '中途停止温养退出客房，体内寒毒隐患仍在' }
          ],
      bars: me.yindu ? [{ label: '阴毒残余（天数计）', hp: Math.max(0, Math.round(me.yindu.deadlineDay - S.day)), maxHp: 730, mp: 0, maxMp: 0, isDays: true }] : []
    };
  }

  function jadeHealChoose(S, key) {
    const st = S.stage, me = S.people[S.playerUid], y = ensureYan(S);
    if (key === 'heal_next' && !st.done) {
      st.dayStep += 1;
      Clock().advanceDays(S, 1, {});
      if (st.dayStep === 1) st.log.push('第一日：你觉得自己像是抱着一个小火炉，从胸口到指尖暖洋洋的。到后半夜，一股刺骨的寒气猛地从心脉里被逼出来，顺着你的指尖凝成十几滴墨绿色的腥臭汗珠，滴在青砖上滋滋作响！');
      else if (st.dayStep === 2) st.log.push('第二日：那股阴寒之气已经弱了大半，蜷缩在你丹田角落苟延残喘。你催动真元催得更急，热流一遍遍冲刷经脉，你额头冒汗却觉得手脚暖得发涨——离彻底除根只差最后一把火了。');
      else {
        st.done = true;
        const hadYindu = !!me.yindu;
        me.yindu = null;
        if (hadYindu) { S.flags = S.flags || {}; S.flags.yinduCured = true; }
        me.chongwan = null;
        me.hp = me.maxHp; me.mp = me.maxMp;
        st.log.push('第三日正午：暖阳宝玉忽然轻轻一颤，一股醇厚无比的纯阳暖流冲入你的丹田最深处！“噗”的一声，你张口吐出一团凝而不化的黑血，整个人如蒙大赦——压在命门上整整两年（或即将发作）的那道催命符，彻底散了！',
          hadYindu ? '你重获了寿元，这方天地第一次让你觉得阳光是如此珍贵。你低头看着掌心那块温润的宝玉，心里五味杂陈。' : '虽未中阴毒，但这三日至阳温养也让你的经脉气血凝练了不少。');
        Sref().addLifeLog(S, me.uid, '【生死解脱】借暖阳宝玉温养三日，至阳之气驱散体内至阴寒毒，性命之忧彻底解除！');
      }
      return { ok: true };
    }
    if (key === 'finish_heal' && !st.done) return { ok: false, msg: '阴毒尚未拔除，现在收功前功尽弃！（请继续温养到第三日）' };
    if (key === 'finish_heal' || key === 'leave') {
      if (st.paid && st.done) {
        me.silver = +(me.silver + 100).toFixed(2);
        S.world.yan.loanPaidOff = true; S.world.yan.dealLoan = false;
        st.log.push('你依约将宝玉完璧归赵，严氏爽快地推回给你 100 两银子：“钱货两清，小兄弟日后若路过嘉元城，墨府的大门随时为你开着。”（你净支出了 50 两供奉费，换回了一条命，值。）');
      } else if (st.paid && !st.done) {
        y.dealLoan = false; y.loanPaidOff = true; // 半途而废押金被扣作毁约赔偿
        st.log.push('你半途而废强行收功，寒毒未除。严氏按字据收回了宝玉，那 150 两押金因你毁约未能退回。');
      } else if (st.stolenJade || me._holdWarmJade) {
        // 玩家抉择是否还玉：默认留在玩家手里（可随身佩戴或归还严府换好感）——这里提供归还善缘选项由界面提示，先保留宝玉但消除严府直接仇恨需玩家去处理
        if (Sref().countItem(me, 'item_warm_jade') === 0) Sref().addItem(me, 'item_warm_jade', 1);
        me._holdWarmJade = false;
      }
      S.stage = null;
      return { ok: true, healed: true, done: true };
    }
    return { ok: false, msg: '继续温养或完成后离开。' };
  }

  FRX.Stages.WorldStages = {
    enterWolfWar, wolfView, wolfChoose,
    enterYanTalk, yanView, yanChoose, jadeView, jadeHealChoose, ensureYan
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
