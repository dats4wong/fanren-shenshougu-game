/* 墨大夫生死博弈全链舞台（X1：虫丸 365 → 讨解药 85 天窗口 → 阴毒 730 暗埋 → 三方夺舍 → 遗书 → 暖阳宝玉） */
(function (root) {
  'use strict';
  const FRX = root.FRX = root.FRX || {};
  FRX.Stages = FRX.Stages || {};
  const Sref = () => FRX.Engine.State;
  const Laws = () => FRX.Engine.Laws;
  const Clock = () => FRX.Engine.Clock;
  const D = () => FRX.Engine.Duoshe;
  const rng = () => FRX.Engine.rng;

  function mo(S) { return S.people.npc_mo; }
  function isMeMoMasterAlive(S) { return mo(S) && !mo(S).dead; }

  // 墨大夫夺舍准入（第 58/59 章铁则；墨居仁为邪法秘术借用余子童所传夺舍法门）
  function enterMoWorm(S) {
    const me = S.people[S.playerUid];
    if (S.stage) return S.stage;
    S.stage = {
      type: 'mo_worm', art: 'mo_room', title: '后屋茶局 · 墨大夫的“恩典”', step: 0,
      log: [
        '后屋里燃着一炉安神香，烟线笔直地往上冒。墨大夫难得没有摆师父架子，亲手替你斟了一杯热茶推到你面前。他那双布满褐斑的手很稳，眼神却像深潭一样看不出底。',
        '“你在谷里也有几年了，老实、勤快，老夫看在眼里。”他慢条斯理从袖中摸出一只白瓷小瓶，拔开塞子倒出一粒暗红色的圆润药丸，药香里混着一丝极淡的腥甜，“你这具身子骨太薄，内功卡在炼气' + Laws().LAYER_CN[me.layer] + '层也苦了你。这颗是我用秘方调了几年的固本灵丹，服下它能助你气血大旺。来，当着我的面吃了，莫要辜负为师一片心意。”'
      ]
    };
    return S.stage;
  }

  function enterMoAntidote(S) {
    const me = S.people[S.playerUid];
    if (S.stage) return S.stage;
    const left = me.chongwan ? (me.chongwan.deadlineDay - S.day) : 0;
    S.stage = {
      type: 'mo_antidote', art: 'mo_room', title: '后屋摊牌 · 解药与功力', step: 0,
      log: [
        '屋门在身后“吱呀”一声合上。墨大夫没有像往常那样让你坐，他背对着窗站在阴影里，只剩半边脸被烛光照亮。',
        '“差不多了罢。”他忽然开口，声音沙哑得像是砂纸磨过木头，“你自己身子里的东西，这两天闹得更厉害了吧？……解药，老夫这儿有一粒。不过，咱们师徒明人不说暗话——你的《长春功》，现在到底练到了第几层？”'
      ],
      leftDays: left
    };
    return S.stage;
  }

  // 进入夺舍识海舞台
  function enterSoulWar(S, modeReason) {
    const me = S.people[S.playerUid];
    const rules = D().checkDuoSheRules(S, mo(S), me);
    if (!rules.ok) return { ok: false, msg: rules.msg };
    const arena = D().createSoulArena(S, me);
    // 若因高境界差（墨低于目标层数）的秘法反噬在此表现：墨魂上限因功法邪门受限，而韩立四灵根但神识天生强
    S.world.moStage = 'duoshe_doing';
    S.stage = {
      type: 'soulwar', art: 'mo_room', title: '夺舍之劫 · 方寸识海生死斗', arena,
      reason: modeReason || '',
      log: modeReason ? [modeReason] : [],
      extraQueue: null, // 墨死后若有残魂未完则继续处理
      phase: 'duoshe'
    };
    S.stage.log = S.stage.log.concat([
      '后屋的门无声合死，门窗缝隙里渗出墨黑色的雾气——铁奴面无表情地守在外间，双目空空。',
      '“好孩子，把身子借给为师罢！为师在这世上多活一日，总比你那点微末道行活得久！”墨大夫脸上的皱纹像干裂的泥壳一样簌簌抖动，他双手结出一个古怪的印诀，一股阴冷到极点的意念猛地撞向你的眉心！',
      '天旋地转，你仿佛被人拖进了一片无边无际的灰雾之海。这里是你的识海——退一步，便是万劫不复！'
    ]);
    return S.stage;
  }

  // 后台检查：玩家自由行动推进日期后，墨大夫夺舍日自动触发；若玩家逃跑在外墨自然寿终
  function checkAutoTriggers(S, report) {
    const p = S.people[S.playerUid];
    if (p.dead || S.pendingRebirth) return;
    if (S.stage) return; // 已在舞台内不叠加

    // 韩立正传/玩家中毒路线
    if (p.chongwan && S.world.moStage === 'chongwan_taken' && isMeMoMasterAlive(S)) {
      // 死线前 85 天内，玩家若身处神手谷/彩霞山，墨大夫主动召见（设置提醒 flag，不硬抢控制权；若死线前 7 天玩家还在神手谷/七玄门，墨亲自带铁奴上门锁死退路！）
      const left = p.chongwan.deadlineDay - S.day;
      if (left <= 7 && (p.location === 'shenshou' || p.location === 'caimen')) {
        enterMoAntidote(S);
        S.stage.log.unshift('你以为还能再拖一拖，可这天夜里药庐的门被人一脚踹开——墨大夫拄着杖站在门口，脸色灰败得可怕，身后那具铁塔似的铁奴堵死了唯一的门：“徒儿，跟为师走一趟罢，咱们师徒俩把话挑明。”');
        return;
      }
    }

    // 服解药后夺舍日
    if (S.world.moStage === 'antidote_taken' && S.world.playerDuoDay && isMeMoMasterAlive(S) && S.playerUid !== 'npc_hanli_canon_npc_only') {
      // 仅在玩家有 chongwan 已解（即玩家本人服了解药，而不是韩立 NPC 的后台）时触发
      const playerTookAntidote = S.world._playerTookAntidoteDay && S.world._playerTookAntidoteDay > 0;
      if (playerTookAntidote && S.day >= S.world.playerDuoDay) {
        if (p.location === 'shenshou' || p.location === 'caimen') {
          enterSoulWar(S, '你在屋里盘腿调息，忽然闻到一股极浓的甜腥迷香——眼皮一沉，丹田里的真元竟像被人冻住了一般不听使唤！门外传来墨大夫苍老的低笑：“时辰到了，徒儿……把识海打开罢。”');
        } else {
          // 玩家远遁在外：墨大夫派人到过几次扑空，身体彻底油尽灯枯！
          S.world.playerDuoDay = null;
        }
      }
    }

    // 墨大夫寿元死线（若玩家没中虫丸、没吃解药，一直苟着或跑路）：中毒肉身寿命耗尽
    const endDay = Math.round(mo(S).birthDay + mo(S).lifespanYears * 365);
    if (isMeMoMasterAlive(S) && S.day >= endDay && S.world.moStage !== 'duoshe_done') {
      // 若此时玩家有虫丸未解且墨大夫没死？墨寿元死线就是他自己大限，他死之前会在最后 20 天强行出手（已在上面触发），仍活着说明玩家不在他手心里
      Clock().killPerson(S, mo(S), '奇毒旧伤发作、寿元彻底耗尽，没能找到夺舍的时机，在神手谷后屋坐化');
      S.world.moStage = 'mo_dead_early';
      if (p.location === 'shenshou' || p.location === 'caimen' || p.location === 'qingniu') {
        FRX.Engine.Clock.pushWorldRumor(S, 'shenshou', '墨神医昨夜没了！听说他大限到了身体早被旧毒掏空，临走前一直在念叨什么名字……后屋的东西现在都在他徒弟手里收拾着。', true);
      }
    }
  }

  // 标记玩家服用了墨门解药
  function markPlayerAntidote(S) {
    S.world.moStage = 'antidote_taken';
    S.world._playerTookAntidoteDay = S.day;
    // 墨寿元仅剩数月，服解药后约 95~125 天完成布置强行夺舍（落在 16 岁年历点，且早于自身大限）
    const targetDay = S.day + 95 + Math.floor(rng().rand(S) * 31);
    const maxDay = Math.round(S.people.npc_hanli.birthDay + 16.32 * 365);
    S.world.playerDuoDay = Math.min(targetDay, maxDay);
  }

  // 时钟每日命运钩子（挂入 Clock.advanceDays）：无论静修、闭关还是赶路，墨大夫的杀局都会按自身动机主动找上门来
  function checkPlayerFateHook(S) {
    const p = S.people[S.playerUid], m = mo(S);
    if (!p || p.dead || S.pendingRebirth || S.stage) return false;
    if (!m || m.dead) return false;
    if (S.world.moStage === 'duoshe_done' || S.world.moStage === 'duoshe_doing') return false;

    const nearMo = ['shenshou', 'caimen', 'qingniu'].includes(p.location);
    const age = Sref().ageOf(p, S.day);
    const endDay = Math.round(m.birthDay + m.lifespanYears * 365);

    // 1) 服解药后的夺舍之夜（最高优先）
    if (S.world.moStage === 'antidote_taken' && S.world._playerTookAntidoteDay && S.world.playerDuoDay) {
      if (S.day >= S.world.playerDuoDay) {
        if (nearMo) {
          const r = enterSoulWar(S, '你在屋里盘腿调息，忽然闻到一股极浓的甜腥迷香——眼皮一沉，丹田里的真元竟像被人冻住了一般不听使唤！门外传来墨大夫苍老的低笑：“时辰到了，徒儿……把识海打开罢。”');
          if (r && r.ok === false) {
            // 夺舍铁则反噬（如宿主仍是凡人），墨施秘法当场自溃
            S.world.moStage = 'mo_dead_early';
            Clock().killPerson(S, m, '强行施展夺舍秘法却撞上宿主铁则反噬，元神溃散，七窍流血而死', p.uid);
            return false;
          }
          return true;
        } else if (S.day >= endDay - 12) {
          S.world.playerDuoDay = null; // 远遁在外错过夺舍窗，墨扑空后大限将至
        }
      }
    }

    // 2) 墨寿元彻底耗尽坐化（前提：不在夺舍进行中）
    if (S.day >= endDay) {
      Clock().killPerson(S, m, '奇毒旧伤发作、寿元彻底耗尽，夺舍未果，在神手谷后屋坐化');
      S.world.moStage = 'mo_dead_early';
      if (nearMo) {
        Clock().pushWorldRumor(S, 'shenshou', '墨神医昨夜没了！后屋紧闭着门窗，听说他临走前还在纸上写了好些字，床底砖缝里好像塞着什么匣子……', true);
      }
      return false;
    }

    // 3) 虫丸死线进入正典窗口（剩 ≤72 天），墨大夫主动召你去后屋摊牌讨解药（暂退后留合理准备冷却，死线逼近则不再放人）
    if (p.chongwan && S.world.moStage === 'chongwan_taken') {
      const left = p.chongwan.deadlineDay - S.day;
      const deferDay = S.world.moAntidoteDeferUntil || 0;
      if ((left <= 72 && S.day >= deferDay && nearMo) || left <= 16 && nearMo) {
        enterMoAntidote(S);
        S.stage.log.unshift('你还没走出院门，后屋的门先开了——墨大夫拄着杖站在廊下，脸色灰败得像一张揉皱的纸，身后铁塔般的铁奴默不作声地堵住了退路：“徒儿，时候到了。咱们师徒，把话挑明罢。”');
        return true;
      }
      return false;
    }

    // 4) 满 15 岁墨失去耐心强召喂虫丸（仅当玩家尚未中虫丸，且过了上次推迟冷却）
    if ((S.mode === 'hanli' || (S.flags && S.flags.moDisciple)) && !p.chongwan && S.world.moStage === 'observing' && age >= 15.0 && S.day > (S.world.moWormDeferUntil || 0) && (p.location === 'shenshou' || p.location === 'caimen')) {
      enterMoWorm(S);
      S.stage.log.unshift('后屋的童子一早就在院外候着了，一见你便躬身道：“韩师兄，师父一早上煮了参茶，说有好些日子没见你了，请你过去坐坐。”后屋那扇黑漆门半掩着，像一张等人自投的口。');
      return true;
    }
    return false;
  }

  function wormView(S) {
    const st = S.stage, me = S.people[S.playerUid];
    if (st.step === 0) {
      return {
        title: st.title, art: 'mo_room', npcUid: 'npc_mo', npcPose: 'smile', playerPose: 'normal',
        narration: st.log.slice(-6),
        actions: [
          { key: 'accept', label: '恭顺谢过师父，仰头把这粒丹药吞下去', sub: '对方眼神太沉，先稳住他再图后计（服后需留意身体变化）' }
        ].concat(st.noDelay ? [] : [{ key: 'delay', label: '叩谢师恩，但说今日刚服了伤药，药性相冲求宽限十日', sub: '争取十天准备时间；若师父疑心重，可能当场翻脸' }]).concat([
          { key: 'kill', label: '趁他俯身倒茶的一瞬，将袖中毒粉与铁莲子全招呼过去！', sub: '撕破脸皮生死一搏：墨大夫武学与毒机关极狠，风险极大' }
        ])
      };
    }
    return {
      title: st.title, art: 'mo_room', npcUid: 'npc_mo', npcPose: st.moDead ? 'dead' : 'normal', playerPose: 'normal',
      narration: st.log.slice(-6),
      actions: [{ key: 'leave', label: '收拢心神，退出后屋回到神手谷', sub: '回到当前处境画卷，自行安排接下来的日子' }]
    };
  }

  function wormChoose(S, key) {
    const st = S.stage, me = S.people[S.playerUid], m = mo(S);
    if (st.step === 0 && key === 'leave') {
      st.step = 1;
      st.log.push('你低声道了句“师父，弟子谷里还有几畦药苗等着浇水”，微微躬身便退了出来。身后茶盏盖子轻轻磕了一声，墨大夫没有拦你——但他盯着门槛的目光沉了沉。');
      return { ok: true };
    }
    if (st.step > 0) {
      if (key === 'leave') {
        S.stage = null;
        // 若没服虫丸就离开，墨给你一小段宽限，但年龄越逼近 15.4 岁他越急、冷却越短
        if (!me.chongwan && S.world.moStage === 'observing') {
          const ageNow = Sref().ageOf(me, S.day);
          S.world.moWormDeferUntil = S.day + (ageNow >= 15.3 ? 8 : 28);
        }
        return { ok: true, done: true };
      }
      return { ok: false };
    }
    if (key === 'accept') {
      me.chongwan = { takenDay: S.day, deadlineDay: S.day + 365 };
      S.world.moStage = 'chongwan_taken';
      S.world.moSuspicion = Math.max(10, S.world.moSuspicion - 30);
      m.rel.affinity += 10;
      Clock().advanceDays(S, 1, {});
      st.step = 1;
      st.log.push(
        '你低头双手接过那粒暗红药丸，一闭眼放进嘴里，和着唾沫咽了下去。药丸入腹先是微微发烫，随后化作一股说不清的凉气沉进了小腹深处，再没半点动静。',
        '墨大夫紧紧盯着你的脸色，见你神态如常，那张紧绷的老脸终于松弛下来，笑出了满脸褶子：“好，好！药效要慢慢化，你回去安心歇着罢。”——你不知道的是，他袖口里藏着的手心已经全是冷汗。'
      );
      Sref().addLifeLog(S, me.uid, '墨大夫赐下一粒来历不明的暗红药丸，你权衡之下当众吞下。体内似多了一丝若有若无的阴冷蛰伏感。');
      return { ok: true, tookWorm: true };
    }
    if (key === 'delay') {
      const passChance = 0.72 - (S.world.moSuspicion * 0.004);
      Clock().advanceDays(S, 1, {});
      if (rng().chance(S, passChance)) {
        S.world.moWormDeferUntil = S.day + 10;
        st.step = 1;
        st.log.push('墨大夫捏着茶杯的手顿了一下。他盯了你足足五个呼吸，才慢悠悠把瓷瓶收回袖中：“也罢……药性的确讲究个时辰。十日，老夫给你十日——十日之后，自己过来后屋，莫要让为师亲自去请你。”');
        Sref().addLifeLog(S, me.uid, '你以药性相冲为由向墨大夫求了十日宽限。他准了，但把话咬得很死。');
        return { ok: true, deferred: true };
      } else {
        st.log.push('墨大夫脸上的笑意一点点收了干净，茶杯重重磕在桌上：“怎么？为师给你的东西，你还敢挑三拣四！”——他暗中踢了一下桌脚，外间铁奴沉重的脚步声立刻逼近了门边！');
        st.step = 0; // 不给再拖，只能服或战
        st.noDelay = true; // UI 可根据此字段隐去 delay（见 wormView 处理）
        return wormChoose(S, 'defer_fail');
      }
    }
    if (key === 'defer_fail') {
      // 翻脸失败直接进斗法或重逼，这里保持舞台可点（由 UI 传 kill/accept）
      st.step = 0;
      return { ok: true };
    }
    if (key === 'kill') {
      // 先发制人一波
      const first = Laws().resolveStrike(S, me, m, 'poison');
      const log = '你眼中寒光一闪，袖口铁莲子与毒粉齐射！' + first.text;
      S.stage = null;
      const cb = FRX.Stages.Combat.startCombat(S, 'npc_mo', {
        title: '神手谷后屋 · 师徒生死破脸', art: 'mo_room', intent: 'kill', blocked: true, safeNode: 'qingniu',
        intro: log + '墨大夫暴怒之下反手打翻烛台，从床底抽出一对淬毒双钩，招招狠辣直取你要害！'
      });
      // 后屋封闭，但若杀了他有银瓶解药（未服虫丸者不可乱吃）
      return { ok: true, startedCombat: true, stage: cb };
    }
    return { ok: false, msg: '无效的抉择。' };
  }

  function antidoteView(S) {
    const st = S.stage, me = S.people[S.playerUid];
    const left = me.chongwan ? (me.chongwan.deadlineDay - S.day) : 0;
    if (st.step === 0) {
      const acts = [];
      if (me.layer >= 4) {
        acts.push({ key: 'show4', label: '【展露真实功力】不再藏拙，把炼气四层的真元显给他看', sub: '你已冲上第四层！以此为质当场换取解药——但也会让他对你更加渴望' });
      } else {
        acts.push({ key: 'show4_locked', label: '【功力不足】你如今真实只有炼气' + Laws().LAYER_CN[me.layer] + '层', sub: '你还没冲上第四层，拿不出他肯换解药的筹码', disabled: true });
      }
      acts.push({ key: 'steal', label: '假意低头认怂，趁他不备用乌头毒粉拼死一搏、夺取解药', sub: '以你的药理与暗器正面谋算一个将死的老怪物，凶险万分' });
      acts.push({ key: 'refuse', label: '咬死自己如今只有炼气' + Laws().LAYER_CN[me.layer] + '层，求他宽限再信你一回', sub: '若他寿元只剩最后一段，极可能不再讲理、直接对你出手！' });
      if (left > 18) acts.push({ key: 'leave_defer', label: '拱手暂退：“这药丸的来路弟子还没辨明，容我回房再斟酌几日。”', sub: '回神手谷继续准备（墨只给你 18 天宽限，之后他绝不会再放人）' });
      return { title: st.title, art: 'mo_room', npcUid: 'npc_mo', npcPose: 'angry', playerPose: 'normal', narration: st.log.slice(-5).concat(['（体内尸虫丸距离彻底爆发还剩约 ' + left + ' 天。清灵散对此物无效！）']), actions: acts };
    }
    return {
      title: st.title, art: 'mo_room', npcUid: 'npc_mo', npcPose: st.moDead ? 'dead' : 'normal', playerPose: 'normal',
      narration: st.log.slice(-5),
      actions: [{ key: 'leave', label: '离开这间令人窒息的后屋', sub: '把命暂时留住了，但心头总像压着一层看不见的阴云' }]
    };
  }

  function antidoteChoose(S, key) {
    const st = S.stage, me = S.people[S.playerUid], m = mo(S);
    if (st.step > 0) { if (key === 'leave') { S.stage = null; return { ok: true, done: true }; } return { ok: false }; }

    if (key === 'show4' && me.layer >= 4) {
      Sref().removeItem(m, 'pill_jieyao', 1); // 从墨大夫真实库存扣掉那一粒解药（不可复制！）
      Sref().addItem(me, 'pill_jieyao', 1);
      // 当场服下解药：虫丸消融，暗埋阴毒 730 天
      Laws().takePill(S, me, 'pill_jieyao');
      markPlayerAntidote(S);
      me.knownLayer = 4; // 既然给他看了四层，他就知道你是四层
      Clock().advanceDays(S, 1, {});
      st.step = 1;
      st.log.push(
        '你缓缓吐出一口浊气，不再压抑丹田——炼气四层圆满的真元波动一浪接一浪地散出来！墨大夫的瞳孔骤然缩成了针尖，嘴唇哆嗦了两下，下一刻竟笑得浑身发抖：“四层……居然已经是第四层了！好徒儿，好资质！为师果然没看错人！”',
        '他转身从床底一只锁死的铁匣里捧出那只巴掌大的银瓶，倒出一粒暗褐药丸递给你。你心头虽疑，可体内蛊气翻涌容不得你耽搁，接过吞下——刹那间，肚中一绞痛随即消散得无影无踪！',
        '墨大夫收了银瓶，眼里的热切几乎要烧出来，却只温和地拍拍你的肩：“回去罢，这些日子好生养着，莫再熬夜操劳。为师……过些日子再来看你。”'
      );
      Sref().addLifeLog(S, me.uid, '以炼气四层功力为质，你从墨大夫手中讨得并服下了解药，虫丸之毒已解。');
      return { ok: true, tookAntidote: true };
    }
    if (key === 'leave_defer') {
      const leftNow = me.chongwan ? (me.chongwan.deadlineDay - S.day) : 0;
      if (leftNow <= 18) return { ok: false, msg: '墨大夫冷笑一声站了起来：“这次，你哪儿也别想去。”' };
      S.stage = null;
      S.world.moAntidoteDeferUntil = S.day + 18;
      Clock().advanceDays(S, 2, {});
      Sref().addLifeLog(S, me.uid, '你寻了个由头从后屋暂退出来，墨大夫阴沉着脸准了你几日宽限——但你心里清楚，他留给你的时间最多只剩十来天了。');
      return { ok: true, done: true };
    }
    if (key === 'refuse') {
      const left = me.chongwan ? (me.chongwan.deadlineDay - S.day) : 0;
      // 墨大夫大限将近（距寿元死线不足 60 天）或虫丸将爆发时失去耐心强行夺舍
      const moEnd = Math.round(m.birthDay + m.lifespanYears * 365);
      if ((moEnd - S.day <= 45) || left <= 25) {
        st.step = 1; S.stage = null;
        return enterSoulWar(S, '“哼，老夫给你脸，你不要脸！”墨大夫突然暴起，五指成爪扣向你的天灵盖，一股腥甜的黑雾瞬间弥漫了整个屋子，“既然你不肯自己交出来，为师就亲自动手拿了！”');
      } else {
        Clock().advanceDays(S, 1, {});
        st.log.push('墨大夫眯起眼睛打量你许久，似乎想从你的毛孔里看出真假。最终他摆了摆手：“老夫再给你一点时间。不过丑话说在前头，你的命现在是捏在师父手里的，莫要自误。”——他还愿意等，是因为他还想养肥再杀。');
        st.step = 1;
        return { ok: true, delayed: true };
      }
    }
    if (key === 'steal') {
      // 正面暗算准备度：玩家药理与神识 vs 墨的警惕
      const myScore = (me.pharmacology || 20) + me.layer * 9 + (Sref().countItem(me, 'poison_wutou') > 0 ? 20 : 5) + 25;
      const moScore = 62 + (S.world.moSuspicion * 0.3);
      Sref().removeItem(me, 'poison_wutou', 1);
      if (rng().chance(S, Math.min(0.85, Math.max(0.12, myScore / (myScore + moScore))))) {
        // 暗算成功！墨大夫重伤倒地，掉银瓶
        Sref().removeItem(m, 'pill_jieyao', 1);
        Sref().addItem(me, 'pill_jieyao', 2);
        m.hp = 12;
        st.log.push('你假意扑通一声跪下磕头，袖口却滑出一包无色无味的迷魂毒散猛地朝他面门扬去！墨大夫做梦也想不到你这灵根驳杂的弟子敢对师父下毒，吸进大半，顿时眼神涣散栽倒在桌边，嘴角溢出血沫！');
        st.log.push('你在他怀里搜出了那只银瓶（倒出来还剩两颗邪药丸）——你体内虫毒未解，你现在就可以把药丸服下解虫毒（但须知这药透着古怪邪性，当然此刻也顾不上那么多了）。');
        st.step = 1; st.stolePills = true;
        Sref().addLifeLog(S, me.uid, '你用乌头毒散暗算了墨大夫，抢下了两只解药。');
        return { ok: true, stole: true };
      } else {
        st.log.push('你的手刚摸到袖中药包，墨大夫像背后长了眼睛似的冷笑一声，袖中一支乌黑铁针先发而至擦过你的手腕——你半边手臂瞬间麻了！他一把扣住你的脉门：“好啊，翅膀硬了，敢跟为师耍阴的！”');
        S.stage = null;
        FRX.Stages.Combat.startCombat(S, 'npc_mo', { title: '后屋翻脸 · 墨大夫夺命钩', art: 'mo_room', intent: 'kill', blocked: true, safeNode: 'qingniu', intro: '墨大夫铁了心要拿你炼功，再不留半分师徒情面，双钩带着腥风当头劈落！' });
        return { ok: true, combatStarted: true };
      }
    }
    return { ok: false, msg: '请选择可用行动。' };
  }

  // 识海夺舍舞台 view/choose
  function soulView(S) {
    const st = S.stage, a = st.arena, me = S.people[S.playerUid];
    const bars = [
      { label: '你的元神（' + me.name + '）', hp: Math.round(a.hostSoul.hp), maxHp: a.hostSoul.maxHp, mp: 0, maxMp: 0, soul: true }
    ];
    if (a.moSoul.hp > 0) bars.push({ label: '墨居仁主元神（吞噬之意极盛）', hp: Math.round(a.moSoul.hp), maxHp: a.moSoul.maxHp, mp: 0, maxMp: 0, soul: true, danger: true });
    if (a.yuziAwake && a.yuziSoul.hp > 0) bars.push({ label: '余子童残魂（伺机渔翁得利！）', hp: Math.round(a.yuziSoul.hp), maxHp: a.yuziSoul.maxHp, mp: 0, maxMp: 0, soul: true, color: 'purple' });

    const hasPill = Sref().countItem(me, 'pill_yangjing') + Sref().countItem(me, 'pill_jinsui') > 0;
    const hasTal = Sref().countItem(me, 'talisman_dingshen') > 0;
    const actions = [
      { key: 'strike', label: '凝识为剑，全力反刺回去！', sub: a.moSoul.hp <= 0 ? '清除场上残余魂体' : '主动进攻墨居仁主元神；若刚用示弱，威力暴涨' },
      { key: 'guard', label: '抱元守一，死守灵台玄关', sub: '本轮受到的神魂伤害大幅降低，魂力微幅回升' },
      { key: 'feign', label: '示弱诱敌，暗蓄致命一击', sub: '假装力竭诱他大意，下一轮攻击威力提升约一倍！' }
    ];
    if (hasPill) actions.push({ key: 'pill', label: '以念力引动体内丹药恢复魂力', sub: '消耗背包一粒养精丹或金髓丸（魂力 +13，每战有限）' });
    if (hasTal) actions.push({ key: 'talisman', label: '激发袖中定神符镇住心神', sub: '消耗一张定神符（魂力 +9，两轮抵抗邪念侵蚀）' });
    if (a.yuziAwake && a.yuziSoul.hp > 0) actions.push({ key: 'bait', label: '挑拨墨居仁与余子童互咬！', sub: '点破余子童也想夺舍的祸心，让他们先自相残杀' });

    return { title: st.title, art: 'mo_room', npcUid: 'npc_mo', npcPose: a.moSoul.hp < 14 ? 'hurt' : 'angry', playerPose: a.hostSoul.hp < a.hostSoul.maxHp * 0.35 ? 'hurt' : 'fight', bars, narration: st.log.slice(-6), actions, soulMode: true };
  }

  function soulChoose(S, key) {
    const st = S.stage, me = S.people[S.playerUid];
    if (st.type !== 'soulwar') return { ok: false };
    const r = D().soulRound(S, st.arena, key);
    r.logs.forEach(l => st.log.push(l.text));
    if (!st.arena.finished) return { ok: true, arena: st.arena };

    // 夺舍结束结算
    const winner = st.arena.winnerUid;
    if (winner === me.uid) {
      // 玩家存活：墨居仁与余子童皆灭（若余子童在 arena 已死则一并灭；若显示还活着但 arena 已 finished 说明一并处理）
      const m = mo(S);
      if (!m.dead) {
        Clock().killPerson(S, m, '夺舍反噬，元神被宿主反杀吞灭，肉身僵毙于神手谷后屋', me.uid);
      }
      m.hasQuHunCorpse = true; // 标记现场还有失神魂铁奴曲魂可收
      // 玩家获得墨大夫神魂记忆碎片中的仙家常识线索（不完全，需余子童补全）
      S.world.moStage = 'duoshe_done';
      S.world.duosheVictorText = '你活了下来';
      S.stage = {
        type: 'mo_aftermath', art: 'mo_room', title: '劫后余烬 · 后屋里的秘密', step: 0,
        readYuNotes: false, tookQuHun: false, looted: false,
        log: [
          '灰雾散尽，你猛地睁开眼！窗外的天色已经泛起了蟹壳青——你在识海里跟那些恶鬼搏杀了仿佛一辈子，现实里却只过去了半夜。',
          '榻上的墨大夫双目圆睁，脸上的表情永远停在了临死前的惊恐与不甘，身体早已冷透了。你大口喘着粗气，后背的冷汗把衣衫浸透——你赢了，你真的从夺舍之劫里活了下来！'
        ]
      };
      Sref().addLifeLog(S, me.uid, '神手谷后屋，墨居仁夺舍未成反被你灭杀元神，一命呜呼。铁奴曲魂失神魂呆立门外。');
      return { ok: true, survivedDuo: true };
    } else {
      // 玩家神魂溃灭：角色死亡，躯体被墨居仁或余子童夺占！
      const victorName = winner === 'npc_mo' ? '墨居仁' : (winner === 'yuzi' ? '余子童' : '无名邪魂');
      const myUid = me.uid;
      Clock().killPerson(S, me, '识海夺舍落败，神魂被' + victorName + '吞噬抹灭，肉身易主', winner === 'npc_mo' ? 'npc_mo' : null);
      // 肉身若被墨居仁夺得，他不会再死在自己的墓碑下（保持世界账本真实：原宿主角色已死，墨居仁继续用新身体活）
      S.stage = null;
      S.world.duosheVictorText = victorName + '占了你的肉身';
      return { ok: true, diedInSoul: true, msg: '识海里的最后一点光熄灭了。你最后的意识里，听见对方带着狂喜与疲惫的低笑：“这具年轻的身子……总算又是我的了。”（神魂俱灭，只余躯壳被他人占据。世界依然继续运转，你的下一世即将开启。）' };
    }
  }

  function afterView(S) {
    const st = S.stage, me = S.people[S.playerUid];
    const acts = [];
    if (!st.readYuNotes) {
      acts.push({ key: 'listen_yuzi', label: '【灵台余音】还有一缕极淡的残念在求饶，听他把话说完再灭掉他', sub: '听取一个老修士临死前吐露的修仙界常识与夺舍铁则（而后斩草除根）' });
      acts.push({ key: 'kill_yuzi_now', label: '不给任何机会，直接用刚凝实的神识碾灭那缕残念', sub: '绝不给毒蛇第二次咬人的机会（但会错过他口中藏着的仙家秘辛）' });
    } else {
      if (!st.looted) acts.push({ key: 'loot', label: '仔细翻检墨大夫的床底暗格与枕下遗物', sub: '这老狐狸藏了一辈子的家底、私印与那封家书都在此处' });
      if (Sref().countItem(me, 'token_mo_letter') > 0) acts.push({ key: 'read_letter', label: st.letterRead ? '再读一遍那封未寄出的绝笔家书' : '拆开墨大夫枕下那封墨迹未干透的绝笔信', sub: '信是写给嘉元城墨府严氏的——看完你也许会明白很多事' });
      if (st.looted) acts.push({ key: 'leave', label: '处理好一切，离开神手谷这方天地', sub: '可以回神手谷日常修炼种地，也可以去山河舆图上启程赶往嘉元城或青牛镇' });
    }
    return { title: st.title, art: 'mo_room', npcUid: 'npc_mo', npcPose: 'dead', playerPose: 'normal', narration: st.log.slice(-6), actions: acts };
  }

  function afterChoose(S, key) {
    const st = S.stage, me = S.people[S.playerUid];
    if (key === 'listen_yuzi') {
      st.readYuNotes = true;
      me.knowsXianxia = true;
      me.xianNotes = me.xianNotes || [];
      const notes = [
        '【灵根常识】灵根分天灵根、双/三灵根（真灵根）与四/五灵根（伪灵根）。四灵根吸灵驳杂，若无丹药外力极易困死炼气三四层。',
        '【夺舍三铁则】一、一人一生只能夺舍一次；二、不可对凡人夺舍（凡躯无灵力经脉承受不住夺舍反噬）；三、唯有境界高者方能夺舍境界低者，否则必遭反噬。',
        '【越国七派】越国修仙界由七大仙门把持：掩月宗、黄枫谷、灵兽山、清虚门、化刀坞、天阙堡、巨剑门。除此之外多是小家族与无根散修。',
        '【升仙令与升仙大会】散修入七派有两条正路：一是五年/定期升仙大会血拼名额，二是持古传「升仙令」径直拜山引荐——持令者可省去一番生死搏杀！',
        '【灵石与符宝】修仙界以灵石为本位货币，分低中高阶。结丹修士可将法宝威能封入「符宝」，低阶修士虽能激发，但只能发挥十之一二威能且极耗真元。'
      ];
      me.xianNotes = me.xianNotes.concat(notes);
      st.log.push(
        '那缕灰白残念颤抖着化成一个瘦小老者虚影，连声告饶：“小友手下留情！我余子童（原是落魄散修，死后元神寄附墨居仁体内）给你指条明路——这些仙家常识，没有师承的野修士一辈子也摸不着！”',
        '你冷冷看着他，没有松手，也没有催命，只把那魂体残存的意识按住让他把知道的说出来。半个时辰后，灵根分野、七派名字、升仙令与夺舍铁则……一条条闻所未闻的信息刻进了你的脑子里。',
        '老者说完眼巴巴看着你。你垂下眼帘：“你方才若有机会，也会杀我。”神识微动，最后一缕残魂在你的识海里彻底化成了虚无。'
      );
      Sref().addLifeLog(S, me.uid, '余子童残魂在溃灭前吐露了大量仙界基础常识（灵根、夺舍三铁则、越国七派、升仙令与符宝知识），随后被你彻底灭杀。');
      return { ok: true };
    }
    if (key === 'kill_yuzi_now') {
      st.readYuNotes = true;
      st.log.push('你心底寒彻，没有半分犹豫——神识化作磨盘狠狠碾下，那缕刚冒头的残魂连一声惨叫都没来得及发出就灰飞烟灭。只是关于这方天地之外修仙界的种种规矩，你还得靠自己一点点去撞、去听。');
      return { ok: true };
    }
    if (key === 'loot') {
      if (st.looted || S.world.moLootedByOther) { st.looted = true; return { ok: false, msg: '墨大夫的床底暗格与遗物已经收走了。' }; }
      st.looted = true;
      S.world.moLootedByOther = true;
      const m = mo(S);
      const silverGain = Math.round(m.silver);
      me.silver = +(me.silver + silverGain).toFixed(1);
      m.silver = 0;
      const invNames = [];
      m.inv.slice().forEach(it => {
        if (((it.count == null ? 1 : it.count)) <= 0) return;
        // 留下的黑解药/其它药全部转移（保留能量池、批次与封存等实例属性）
        const extraMeta = {};
        if (it.ageYears) extraMeta.ageYears = it.ageYears;
        if (it.energyPool != null) extraMeta.energyPool = it.energyPool;
        if (it.batch) extraMeta.batch = it.batch;
        if (it.sealed != null) extraMeta.sealed = it.sealed;
        Sref().addItem(me, it.id, (it.count == null ? 1 : it.count), Object.keys(extraMeta).length ? extraMeta : undefined);
        invNames.push(FRX.Data.Items[it.id] ? FRX.Data.Items[it.id].name + '×' + ((it.count == null ? 1 : it.count)) : it.id);
      });
      m.inv = [];
      if (!Sref().countItem(me, 'token_mo_letter')) Sref().addItem(me, 'token_mo_letter', 1);
      if (!Sref().countItem(me, 'book_mo_notes')) Sref().addItem(me, 'book_mo_notes', 1);
      if (!S.flags.moLootTal) { Sref().addItem(me, 'talisman_dingshen', 1); S.flags.moLootTal = true; }
      // 小瓶若还在原处与墨无关；曲魂依现场尸身标记单实体领走并清尸身标记
      let quhunTakenNow = false;
      if (!st.tookQuHun) {
        if (m.hasQuHunCorpse && !me.hasQuHun) { me.hasQuHun = true; quhunTakenNow = true; }
        if (m.hasQuHunCorpse) m.hasQuHunCorpse = false;
        st.tookQuHun = true;
      }
      st.log.push(
        '你翻开他床底那块松动的青砖，下面藏着一只木匣：里面是约 ' + silverGain + ' 两压箱底的银票与碎银，还有几瓶丹药、药散' + (invNames.length ? '（' + invNames.join('、') + '）' : '') + '，以及他的私印、一册《青囊医方残卷》和一封封了口的亲笔信。',
        quhunTakenNow
          ? '门外那具叫“曲魂”（铁奴）的高大武仆因为失去了神魂主人，正呆呆地站在廊下像一截木桩——凭着墨大夫遗书与手札里记下的法子，你取出黄铜小钟「引魂钟」轻叩钟身，待他闻声失神伏倒，再以自身鲜血涂面认主。曲魂木然睁眼站起，顺从地跟在了你身后。'
          : (me.hasQuHun ? '那具叫“曲魂”（铁奴）的武仆躯壳本就老老实实跟在你身后，方才也替你守着院门，没人能趁乱摸进暗格。' : '门外空荡荡的——那具叫“曲魂”的铁奴武仆躯壳此刻并不在原地。')
      );
      return { ok: true };
    }
    if (key === 'read_letter') {
      st.letterRead = true;
      S.flags.readMoLetter = true;
      let yinduMsg = '';
      if (me.yindu && !me.yindu.revealed) {
        me.yindu.revealed = true;
        me.yindu.revealDay = S.day;
        const left = Math.round(me.yindu.deadlineDay - S.day);
        yinduMsg = '读完这封信，你浑身的血像是瞬间凉了半截！你颤抖着伸出自己的指尖——指甲缝里不知何时已透出一丝极淡的青黑。你赶紧以真元内视心脉，果然在丹田深处发现了一缕如同跗骨之蛆的阴寒气息——原来虫毒解药的轻松是假的！从服下那粒解药那天算起，你只剩两年寿数！而如今，阳寿余额只剩约 ' + left + ' 天！';
        Sref().addLifeLog(S, me.uid, '【遗书惊雷】墨居仁绝笔信揭破阴毒之秘：解药中暗藏至阴寒毒，服药后 730 天发作，唯嘉元城墨府严氏手中「暖阳宝玉」可解！剩余约 ' + left + ' 天！');
      } else {
        yinduMsg = '信中反复提到那桩阴毒手段与暖阳宝玉的下落（你并未被此毒入体，只当作了解了一桩骇人听闻的秘辛）。';
      }
      st.log.push(
        '【墨居仁绝笔家书（节选）】“……吾妻严氏：若见此信，吾恐已不在人世。当年余子童授吾夺舍续命之法，吾为活命不得不试。那具躯壳若是灵根幼苗更佳，为防夺舍失手后对方追索，吾在那解药中暗掺了一丝至阴寒毒——此毒非药石可解，发作之时，唯吾当年自极北寒地偶得、后留作汝嫁妆之「暖阳宝玉」可化解。宝玉至阳温和，贴身温养三日，阴毒自散。……吾自知罪孽深重，只是凡人不甘死耳。若有一日那少年真拿着此信去墨府，望汝念他饶过墨府上下，莫要结怨……”',
        yinduMsg,
        (S.people.npc_ouyang && !S.people.npc_ouyang.dead
          ? '信的末尾还提了一句让你心头微动的地名：越国南部嘉元城墨府，如今正被独霸山庄的庄主、外号怒狮的欧阳飞天逼迫纠缠。你想拿到严氏视若命根的那块嫁妆宝玉，怕绝不会像伸手讨一碗水那样容易。'
          : '信的末尾还提了一句让你心头微动的地名：越国南部嘉元城墨府——严氏把那块暖阳宝玉视作命根嫁妆，即便没了欧阳飞天的威胁，想借来贴身温养三日，也得拿出足够的诚意。')
      );
      return { ok: true, revealedYindu: !!(me.yindu && me.yindu.revealed) };
    }
    if (key === 'leave') { S.stage = null; return { ok: true, done: true }; }
    return { ok: false, msg: '当前状态不可用。' };
  }

  function readMoLetterOnPerson(S, p) {
    p = p || S.people[S.playerUid];
    if (Sref().countItem(p, 'token_mo_letter') <= 0) return { ok: false, msg: '你身上没有那封墨居仁的绝笔信。' };
    S.flags.readMoLetter = true;
    let yinduMsg = '';
    if (p.yindu && !p.yindu.revealed) {
      p.yindu.revealed = true;
      p.yindu.revealDay = S.day;
      const left = Math.round(p.yindu.deadlineDay - S.day);
      yinduMsg = '【阴毒真相大白】你颤抖着内视心脉——丹田深处果然有一缕如跗骨之蛆的阴寒气息！从服下那粒解药算起，你阳寿只剩 730 天，而此刻剩余只剩约 ' + left + ' 天！';
      Sref().addLifeLog(S, p.uid, '【遗书惊雷】拆开墨居仁绝笔信得知阴毒之秘：解药中暗藏至阴寒毒，服药后 730 天发作，唯嘉元城墨府严氏手中「暖阳宝玉」可解！剩余约 ' + left + ' 天！');
    } else if (p.yindu && p.yindu.revealed) {
      const left = Math.max(0, Math.round(p.yindu.deadlineDay - S.day));
      yinduMsg = '【阴毒仍在体内】信中的话你已反复咀嚼——你丹田里的至阴寒毒并未消散，距离发作只剩约 ' + left + ' 天！唯有去嘉元城墨府借严氏手中的「暖阳宝玉」贴身温养三日，才能彻底拔除这桩催命符。';
    } else {
      yinduMsg = '信中反复提及这桩阴毒与暖阳宝玉的下落（你身上并未中此阴毒，记下这桩秘辛以备不时之需）。';
    }
    const oyAlive = S.people.npc_ouyang && !S.people.npc_ouyang.dead;
    return {
      ok: true,
      letterText: '【墨居仁绝笔家书（致嘉元城严氏）】\n“……吾妻严氏：若见此信，吾恐已不在人世。当年余子童授吾夺舍续命之法，吾为活命不得不试。那具躯壳若是灵根幼苗更佳。为防夺舍失手后对方追索，吾在那解药中暗掺了一丝至阴寒毒——此毒非药石可解，发作之时，唯吾当年自极北寒地偶得、后留作汝嫁妆之「暖阳宝玉」可化解。宝玉至阳温和，贴身温养三日，阴毒自散。……吾自知罪孽深重，只是凡人不甘死耳。若有一日那少年真拿着此信去墨府，望汝念他饶过墨府上下，莫要结怨……”',
      note: yinduMsg,
      extraInfo: oyAlive
        ? '信末另提：越国南部嘉元城墨府如今正被独霸山庄的怒狮欧阳飞天逼迫。严氏持家有道、极重信义，但暖阳宝玉是她的命根嫁妆。'
        : '信末另提：越国南部嘉元城墨府地处越国南部繁华商埠，严氏持家有道、极重信义，但暖阳宝玉是她的命根嫁妆。（如今欧阳飞天已不在人世，墨府少了一桩大祸。）'
    };
  }

  FRX.Stages.MoClash = {
    readMoLetterOnPerson, checkPlayerFateHook,
    enterMoWorm, enterMoAntidote, enterSoulWar, checkAutoTriggers, markPlayerAntidote,
    wormView, wormChoose, antidoteView, antidoteChoose, soulView, soulChoose, afterView, afterChoose
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
