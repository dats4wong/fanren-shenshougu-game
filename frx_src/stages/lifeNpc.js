/* 登门照面对话卡、故人拜访与民间/仙缘际遇（拒绝通讯录好感条，一切落在具体处境与交换） */
(function (root) {
  'use strict';
  const FRX = root.FRX = root.FRX || {};
  FRX.Stages = FRX.Stages || {};
  const Sref = () => FRX.Engine.State;
  const Laws = () => FRX.Engine.Laws;
  const Clock = () => FRX.Engine.Clock;
  const Actions = () => FRX.Engine.Actions;
  const rng = () => FRX.Engine.rng;

  // 按地区与地点给出当前可“登门照面”的人物列表
  function availableNpcsAt(S, nodeId) {
    const p = S.people[S.playerUid];
    const list = [];
    const folkHere = (FRX.Data.LOCAL_FOLK && FRX.Data.LOCAL_FOLK[nodeId]) || [];
    folkHere.forEach(f => list.push({ uid: f.id, name: f.name, sub: f.role, folk: f, portrait: 'npc_default' }));

    Object.keys(S.people).forEach(uid => {
      const n = S.people[uid];
      if (n.dead || uid === S.playerUid) return;
      if (uid === 'npc_hanli' && FRX.Engine.State.hanLiWhereabouts(S).away && nodeId !== 'huangfeng') return; // 韩立离谷入黄枫谷后不再常驻神手谷/彩霞山，但在黄枫谷可见
      // 韩立、厉飞雨、金光等不在特定固定位置标签上时按 location 判定（韩立生活范围：神手谷/七玄门一带）
      let nloc = (uid === 'npc_hanli' && nodeId === 'huangfeng' && FRX.Engine.State.hanLiWhereabouts(S).away) ? 'huangfeng' : (n.location || 'shenshou');
      if (uid === 'npc_hanli' && nodeId !== 'huangfeng' && (nloc === 'shenshou' || nloc === 'caimen')) {
        if (nodeId === 'shenshou' || (nodeId === 'caimen' && n.inCaiMiao)) nloc = nodeId;
      }
      if (uid === 'npc_mo') nloc = 'shenshou'; // 墨大夫主要坐镇神手谷后屋
      if (uid === 'npc_yanshi' || uid === 'npc_ouyang') nloc = uid === 'npc_ouyang' ? 'jiayuan' : 'jiayuan';
      if (nloc === nodeId && uid !== 'npc_yanshi' && uid !== 'npc_ouyang') {
        list.push({ uid, name: n.name, sub: n.role || n.realm, person: n });
      }
    });
    return list;
  }

  // 打开与某人的照面卡（存在 S.stage 里，可随存档恢复）
  function openDialogue(S, uid, opts) {
    opts = opts || {};
    const p = S.people[S.playerUid];
    const target = S.people[uid];
    if (target && uid === 'npc_hanli' && p.uid !== 'npc_hanli' && FRX.Engine.State.hanLiWhereabouts(S).away && p.location !== 'huangfeng') {
      return { ok: false, msg: '你逢人打听了一圈也没寻到韩立——他' + FRX.Engine.State.hanLiWhereabouts(S).publicText + '。' };
    }
    let title, sub, portrait, opening;

    if (target) {
      title = target.name;
      sub = target.role || (target.realm === '炼气' ? '炼气' + Laws().LAYER_CN[target.layer] + '层' : '凡人');
      portrait = target.portrait || target.uid.replace('npc_', '');
      opening = openingFor(S, target);
    } else {
      // 民俗乡邻模板（不以 uid 存进 S.people，互动效果落到关系表 S.folkRel）
      let f = null;
      Object.keys(FRX.Data.LOCAL_FOLK || {}).forEach(k => { const hit = (FRX.Data.LOCAL_FOLK[k] || []).find(x => x.id === uid); if (hit) f = hit; });
      if (!f) return { ok: false, msg: '这人不在这里。' };
      title = f.name; sub = f.role; portrait = (FRX.UIArt && FRX.UIArt.resolvePortraitKey) ? (FRX.UIArt.resolvePortraitKey(uid) || null) : null; opening = f.open || '“来啦？坐。这几天附近风言风语不少，你有什么话想问，咱们边喝茶边说。”';
    }

    const st = { type: 'dialogue', title: title + ' · 登门照面', art: opts.art || sceneArtForNode(p.location), npcUid: target ? target.uid : null, folkId: target ? null : uid, portraitKey: portrait, sub, log: Array.isArray(opening) ? opening.slice() : [opening], extra: {}, costNote: '' };
    S.stage = st;
    if (target && uid === 'npc_mo' && p.uid === 'npc_hanli') {
      const w = tryMoWarmTrigger(S, 'open');
      if (w) st.log.push(w.text);
    }
    return st;
  }

  function sceneArtForNode(nodeId) {
    const map = { wuli: 'village', qingniu: 'town', caimen: 'sect', shenshou: 'valley', jiayuan: 'mansion' };
    return map[nodeId] || 'valley';
  }

  function openingFor(S, n) {
    const me = S.people[S.playerUid];
    const aff = n.rel ? n.rel.affinity : 0;
    switch (n.uid) {
      case 'npc_mo': {
        const isDisciple = me.uid === 'npc_hanli';
        if (!isDisciple) {
          return [
            '墨大夫坐在廊下的竹椅上晒着太阳，手边一只紫砂药壶冒着袅袅热气。他抬眼打量了你一下，目光疏离而精明，带着江湖神医惯有的审视。',
            '“看病抓药去外院柜上递帖子。”他用茶盖拨了拨浮沫，“若是七玄门的弟兄得了疑难杂症，报上名号，老夫自会斟酌。”'
          ];
        }
        if (me.chongwan) {
          return [
            '墨大夫照旧坐在廊下的竹椅里，紫砂壶口冒着袅袅白气。他抬眼看见你，灰败的脸上还是挤出几分笑，只是那笑意停在眼角，目光在你脸色与小腹之间来回看了两遍，像是在心里掂量什么。',
            '“自那日饮了参茶、服下那粒药，身子骨可觉出什么异样？”他问得不紧不慢，手指在壶盖上慢慢摩挲，“《长春功》如今练到了哪一层，气血可还顺畅？别嫌为师问得细——你的根基扎实一分，将来要用它的时候，才多一分底气。”'
          ];
        }
        return [
          '墨大夫坐在廊下的竹椅上晒着太阳，手边一只紫砂药壶冒着袅袅热气。他抬眼看见你，灰败的老脸上先挤出几分笑意——你十岁进谷，是他亲手把你从外门杂役里挑出来的，教你认字、传你医术与《长春功》，这四年半的衣食恩情，你都记在心里。',
          aff >= 30
            ? '“来了？药田那边可还顺当？”他拍了拍身旁的石凳，示意你坐近些，“人老了，别的都不操心，就惦记你们几个的药性和功法有没有长进。来，跟为师说说这几日的功课。”'
            : '“嗯，知道来后屋看为师，算你有心。”他把紫砂药壶往你那边推了推，“坐罢。药田里的草苗和身上的功法，哪一样都不能荒了——为师这都是为你好。”'
        ].concat((S.flags.moLastDeliverDay != null && S.day - S.flags.moLastDeliverDay <= 12 && S.day - (S.flags.moLastDeliverDay || -99) >= 0)
            ? ['“前日你交上来的那几味药材，成色倒比往年齐整。”他像是忽然记起，用壶盖轻轻点了点桌面，“园子里的土，你近来都是怎么伺候的？……罢了，年轻人有自己的巧法子，为师不问，只别累坏了身子。”']
            : []);
      }
      case 'npc_hanli':
        if (me.location === 'huangfeng') {
          return [
            '百药园梯田间的木架药棚下，韩立正把一束刚收的灵草摊在竹席上晾着。听见脚步声，他直起身拍拍手上的泥土，神色温和里带着惯常的小心。',
            '“师兄也来园子里看药？”他语气平淡客气，“园里的灵药不比山下凡草，水分跟肥都得按畦算着来——急不得。”'
          ];
        }
        return [
          me.uid === 'npc_hanli' ? '镜子般的山泉映出你自己的脸——稚嫩，却藏着一股超出年龄的沉定。如今的你，每一步都在走出属于自己的命数。' : '山坡的药畦边，那个肤色黝黑、貌不惊人的少年正弯着腰用小铲松土。听见你的脚步声，他立刻直起身，把手里一样东西不动声色地拢进了袖口。',
          '“是你啊。”韩立看了你一眼，声音平淡，“今天风大，怎么想着到后山这边来了？”（他戒备心很重，话不多，但你递过来的草药或粮食，他从不白拿。）'
        ];
      case 'npc_lifeiyu':
        return [
          '厉飞雨一身精悍短打，腰挎雁翎刀，正靠着兵器架拿布擦刀。见你过来，他咧嘴露出一口白牙，笑里带着几分江湖人特有的豪爽与戒备。',
          (n.rel.affinity >= 20
            ? '他冲你抬了抬下巴，熟稔一笑：“上回跟你聊的那几招，我回去又琢磨出点新门道！今天想跟我过两招，还是手头紧找哥哥喝一杯？”'
            : '他冲你抬了抬下巴，爽朗一笑：“你就是墨神医收的韩师弟吧？年纪轻轻手脚倒稳当。这谷里闷得慌，往后有闲了来找我练两趟拳脚，省得憋出一身书呆气！”') + '（厉飞雨痴迷武道，近来为了精进功力暗服虎狼猛药，气血隐隐有些亏空，但他极好面子不肯明说。）'
        ];
      case 'npc_sun':
        return [
          '回春堂里弥漫着浓重的苦参和陈皮的苦香。孙药师戴着老花镜正在药碾前碾药，看你进来，扶了扶眼镜呵呵一笑：“来了？坐。这年头肯踏踏实实学点草木药性、不整天想着一步登天的年轻人可不多了。”'
        ];
      case 'npc_jinguang':
        return [
          '金光上人眼皮耷拉着，瞧人时总带着三分倨傲。他身上的绸袍洗得鲜亮，腰间却鼓鼓囊囊挂着几只暗袋——没人知道这位自称“修仙者”的落魄客，背地里藏着什么身家。'
        ];
      default:
        return [n.name + '正在忙手头的活计，抬头见是你，停下手里的活计打了个招呼：“来了？”'];
    }
  }

  // 嫩草药槽位（药龄 <10 年或无年份记录）：按药龄从低到高排序，直接定位槽位扣除，杜绝误伤同 id 的百年珍藏老药
  function tenderHerbSlots(me) {
    return me.inv.filter(it => it && it.count > 0 && (FRX.Data.Items[it.id] || {}).cat === 'herb' && (it.ageYears || 1) < 10)
      .slice().sort((a, b) => (a.ageYears || 1) - (b.ageYears || 1));
  }
  function consumeTenderHerbs(me, need) {
    const slots = tenderHerbSlots(me);
    let total = slots.reduce((s, it) => s + ((it.count == null ? 1 : it.count)), 0);
    if (total < need) return false;
    let rem = need;
    for (const it of slots) {
      if (rem <= 0) break;
      const take = Math.min((it.count == null ? 1 : it.count), rem);
      it.count = ((it.count == null ? 1 : it.count)) - take;
      rem -= take;
      if (it.count <= 0) { const idx = me.inv.indexOf(it); if (idx >= 0) me.inv.splice(idx, 1); }
    }
    return true;
  }

  // ===== 第二波「故人来往与墨大夫温情」统一底座（全部旗标存 S.flags.w2，随存档序列化与读档整体回滚） =====
  function w2f(S) { S.flags = S.flags || {}; return S.flags.w2 || (S.flags.w2 = {}); }
  function daysUntil15(S, me) { return Math.ceil((me.birthDay + 15 * 365) - S.day); }
  // 茶局前正史窗：韩立未服虫丸、墨大夫在世且未入夺舍/死亡等后续正史状态；死线与正史事件绝不受互动冷却影响
  function preTeaWindow(S, me) {
    if (!me || me.dead || me.chongwan) return false;
    const mo = S.people.npc_mo;
    if (!mo || mo.dead) return false;
    const ms = S.world.moStage || 'observing';
    if (ms !== 'observing' && ms !== 'free') return false;
    return daysUntil15(S, me) > 0;
  }
  function w2LifeLogOnlyOnce(S, flagKey, text) {
    const w2 = w2f(S);
    if (!w2[flagKey]) { w2[flagKey] = true; Sref().addLifeLog(S, S.playerUid, text); }
  }

  // 墨大夫温情事件池：5 个一次性场景事件（纯情感手记，0 属性/0 好感/0 银钱/0 疑心变化），共享 15 日池冷却；
  // 只在合理场景条件与正史窗口内调度，错过自身窗口阈值即永久标记错过，不补发、不排队、不每 15 日定时领糖。
  const MO_WARM_DEFS = [
    {
      id: 'soup', minD15: 40, modes: ['open', 'sit'],
      check: (S, me) => ((S.flags.moLastTeachDay != null && S.flags.moLastTeachDay >= 0 && S.day - S.flags.moLastTeachDay <= 6) || (S.flags.lifeiLastPainDay != null && S.day - S.flags.lifeiLastPainDay <= 6)),
      text: '见你刚在功课和药材上耗了心神，墨大夫朝灶间努了努嘴：“小炉上给你温着碗甜汤，自己盛了趁热喝，去去胃里的凉气。”你捧着粗陶碗慢慢喝完，暖意顺着脾胃散开。末了正当你要收碗，他像是嫌你手脚磨蹭，顺手接过空碗拿去水缸边洗了——随后只拿布擦了擦手，便回头淡淡吩咐：“歇口气，回头把《药性赋》再默一遍，字别写得跟鸡爪刨过似的。”'
    },
    {
      id: 'collar', minD15: 20, modes: ['open', 'sit'],
      check: (S, me) => S.weather !== 'rain' && !!(me._lastTravelFrom && me._lastTravelFrom !== 'shenshou' && S.day - (me._lastTravelArriveDay || -99) > 4 && S.day - (me._lastTravelArriveDay || -99) <= 12),
      text: '你进门请了安，坐下没说几句，墨大夫放下手里的药斗，忽然朝你招了招手：“衣裳领子都翻进去半边了，自己也不知道。”他起身过来伸手把你领口扯平，又拍了拍你肩头沾着的一点干草屑：“下回出门办事前，对着水盆照照。外头风硬，办不完的事别赶在一两天里，早去早回，晚上回来吃饭。”他说得极自然，像叮嘱过许多年一样。'
    },
    {
      id: 'snack', minD15: 30, modes: ['open', 'sit'],
      check: (S, me) => !!(me._lastTravelFrom && me._lastTravelFrom !== 'shenshou' && S.day - (me._lastTravelArriveDay || -99) <= 4),
      text: '看你刚从外头赶路回来，鞋面上还沾着山道的黄泥，墨大夫慢悠悠从桌下竹篮里揭起一块蓝布，露出两包油纸裹着的芝麻糖糕：“顺路买的，还是你小时候贪嘴的那家老铺子。吃一块压压山风，省得吹得胃里泛酸水。……油纸收干净些，别招蚂蚁。”'
    },
    {
      id: 'umbrella', minD15: 10, modes: ['open', 'sit'],
      check: (S) => S.weather === 'rain',
      text: '外头天色沉得厉害，冷雨敲得屋檐连成一片水帘。见你站在门口抖了抖袖上的水汽，墨大夫从门背后抽出一把桐油纸伞递过来，伞柄被摩挲得油亮：“拿着。回头出门办事也好、回屋歇着也好，别淋透了——淋透了回来，又得在我这儿喝三天苦药。”他自己反正日夜守着后屋炉子半步不外跑，只朝你摆了摆手：“到了屋就把湿衣裳换下来，别仗着年轻气血旺硬扛。”'
    },
    {
      id: 'ink', minD15: 25, modes: ['open', 'sit'],
      check: (S, me) => (me._lastReadBookDay != null && S.day - me._lastReadBookDay <= 6),
      text: '看见你随手放在桌上的几页誊抄笔记，墨大夫拿起来对着窗光眯眼看了看，嘴里哼了一声：“笔画是记住了，字还是太飘，日后开药方分量写不清是要误事的。”说着他从木匣底层摸出一块裹着棉纸的旧松烟墨，连着一沓裁得整整齐齐的毛边纸推到你手边：“我年轻时练字用的老墨，胶性沉，磨出来黑亮。拿回去慢慢磨着写，省着点，好墨也经不住毛手毛脚糟蹋。”'
    }
  ];
  function moWarmPoolLeft(S) { const w2 = w2f(S); return Math.max(0, 15 - (S.day - (w2.moWarmPoolDay != null ? w2.moWarmPoolDay : -99))); }
  function sweepMoWarmMissed(S, me) {
    const w2 = w2f(S);
    w2.moWarmMissed = w2.moWarmMissed || {};
    const d15 = daysUntil15(S, me);
    MO_WARM_DEFS.forEach(d => {
      if (!w2.moWarmDone || w2.moWarmDone[d.id] == null) {
        if (!w2.moWarmMissed[d.id] && d15 < d.minD15) w2.moWarmMissed[d.id] = S.day;
      }
    });
  }
  function tryMoWarmTrigger(S, mode) {
    const me = S.people[S.playerUid];
    if (!me || me.uid !== 'npc_hanli' || S.people.npc_mo.dead) return null;
    if (!preTeaWindow(S, me) || me.location !== 'shenshou' || daysUntil15(S, me) < 10) return null;
    sweepMoWarmMissed(S, me);
    if (moWarmPoolLeft(S) > 0) return null; // 共享 15 日池冷却中：不触发，不强行补发
    const w2 = w2f(S);
    w2.moWarmDone = w2.moWarmDone || {}; w2.moWarmMissed = w2.moWarmMissed || {};
    const def = MO_WARM_DEFS.find(d => d.modes.indexOf(mode) >= 0 && w2.moWarmDone[d.id] == null && !w2.moWarmMissed[d.id] && d.check(S, me));
    if (!def) return null;
    w2.moWarmDone[def.id] = S.day;
    w2.moWarmLast = { id: def.id, day: S.day };
    w2.moWarmPoolDay = S.day;
    w2.moWarmHistory = (w2.moWarmHistory || []).concat([{ id: def.id, day: S.day }]);
    Sref().addLifeLog(S, me.uid, def.text);
    return { id: def.id, text: def.text };
  }

  // 孙药师折价售药选槽：只认三乌草/黄龙草，并按单株实际售价挑最便宜的一槽（药龄越低越优先），绝不误卖其他药材或高年份药引
  function pickSunSellIndex(S, me) {
    let bestIdx = -1, bestVal = Infinity, bestAge = Infinity;
    (me.inv || []).forEach((it, idx) => {
      if (!it || (it.id !== 'herb_sanwu' && it.id !== 'herb_huanglong') || ((it.count == null ? 1 : it.count)) <= 0) return;
      let val = 0;
      try { val = Actions().sellValueFor(S, Object.assign({}, it, { count: 1 })); } catch (_) { val = (it.ageYears || 1) * 0.1; }
      const age = it.ageYears != null ? it.ageYears : 1;
      if (val < bestVal || (Math.abs(val - bestVal) < 1e-6 && age < bestAge)) { bestIdx = idx; bestVal = val; bestAge = age; }
    });
    return bestIdx;
  }

  function dialogueView(S) {
    const st = S.stage, me = S.people[S.playerUid];
    const n = st.npcUid ? S.people[st.npcUid] : null;
    const fid = st.folkId;
    const acts = [];

    // 通用：交谈听风声（不送礼也有活人味对话；5 日内初次深谈增进情谊，反复寒暄只谈消息不刷好感）
    const chatLeft = Math.max(0, 5 - (S.day - ((S.flags.chatLastDay || {})[n ? n.uid : fid] != null ? S.flags.chatLastDay[n ? n.uid : fid] : -99)));
    acts.push({ key: 'chat', label: '坐下陪他聊几句家常，听他说说最近遇到的事', sub: chatLeft > 0 ? '家常叙旧听风声（这几日已深谈过，情谊需日常往来，暂不加好感）' : '了解他的近况与苦衷：5 日内初次深谈可增进好感，也能听到有用的风声' });

    if (n) {
      const invHas = (id) => Sref().countItem(me, id) > 0;
      const giftLeft = (k) => Math.max(0, 5 - (S.day - ((S.flags.giftLastDay || {})[k] != null ? S.flags.giftLastDay[k] : -99)));
      // 因人而异的个性化交换，而不是三键服务模板！
      if (n.uid === 'npc_lifeiyu') {
        if (invHas('pill_jinsui')) {
          const jLeft = giftLeft('jinsui');
          acts.push({ key: 'give_jinsui', disabled: jLeft > 0 || Sref().countItem(me, 'pill_jinsui') < 2, label: jLeft > 0 ? `金髓丸刚送过一回（还需静候 ${jLeft} 日）` : '取出两粒【金髓丸】递给他：“我看你近来气血亏空，这药补身子最猛。”', sub: jLeft > 0 ? '大丹药力过补，5 日内不宜连送（可先陪他切磋或深谈）' : (Sref().countItem(me, 'pill_jinsui') < 2 ? '囊中不足 2 粒金髓丸，凑不齐一份礼' : '金髓丸对武人是大补！厉飞雨承你大情（消耗 2 粒，5 日一送）') });
        }
        const spLeft = Math.max(0, 4 - (S.day - (S.flags.lifeiLastSparDay != null ? S.flags.lifeiLastSparDay : -99)));
        const hpSoftCap = 120 + Laws().effCombatLayer(me) * 20;
        acts.push({ key: 'spar', disabled: spLeft > 0, label: spLeft > 0 ? `刚与厉飞雨切磋完，正在养伤（还需静候 ${spLeft} 日）` : '跟他讨教几招近身搏击与刀法（每 4 日可切磋一回）', sub: spLeft > 0 ? `切磋留下的筋骨伤还没养利索，剩 ${spLeft} 日再切磋——可先打坐修炼或打理药田` : ('彼此切磋锤炼实战身手：4 日一回（当前气血上限 ' + me.maxHp + '，切磋锤炼软顶 ' + hpSoftCap + '，超顶后只涨实战心得；好感每 10 日首次切磋 +3）') });
        if (S.people.npc_lifeiyu.chongwan || n.hp < n.maxHp * 0.75) acts.push({ key: 'heal_lifei', label: '主动替他搭脉推拿调理气血', sub: '缓其猛药暗伤之症而非立断病根：恢复部分气血，不回满、不清除药毒根源（抽髓暗伤需长久温养）' });
        // 原著第 15~22 章（四年后/抽髓丸/止痛药/心魔生，E-004~E-005）：止痛药散换七绝堂武艺与《眨眼剑法》偷谱；门内大冲突在第 65~73 章 E-012 区间另按正史推进
        const lt = S.flags.lifeiTrade || { pillStock: 0 };
        const mLv = (k) => (FRX.Engine.Martial ? FRX.Engine.Martial.skillLv(me, k) : 0);
        const painLeft = Math.max(0, 5 - (S.day - (S.flags.lifeiLastPainDay != null ? S.flags.lifeiLastPainDay : -99)));
        const tenderCnt = tenderHerbSlots(me).reduce((s, it) => s + ((it.count == null ? 1 : it.count)), 0);
        const stockNow = lt.pillStock || 0;
        const pillFull = stockNow >= 6;
        const canHerbBranch = tenderCnt >= 2;
        const canSilverBranch = (me.silver || 0) >= 2;
        const canPain = painLeft <= 0 && !pillFull && (canHerbBranch || canSilverBranch);
        let painSub = '';
        if (painLeft > 0) painSub = `配好的止痛散药力尚在发挥，厉飞雨让哥哥缓几日再配——还需静候 ${painLeft} 日（可先拿现有药份换武艺或去别处忙）`;
        else if (pillFull) painSub = `配好的药份人情已攒满 6 份（放在手里久了也搁置，先拿药份请他授武消减一些再配，现存 ${stockNow}/6 份）`;
        else if (canHerbBranch) painSub = `只用 10 年以下嫩草药（现有 ${tenderCnt} 株，绝不动 10 年以上珍藏灵药），药理练手最高至 60 · 每次得 2 份药份，最多攒 6 份（现存 ${stockNow} 份）`;
        else if (canSilverBranch) painSub = `药篓 10 年以下嫩草药不足 2 株（仅存 ${tenderCnt} 株），不动用珍藏老药，改花 2 两银抓药 · 现存药份 ${stockNow}/6 份`;
        else painSub = `嫩草药（10 年以下）只有 ${tenderCnt} 株不足 2 株，银钱也不够 2 两抓药（现有 ${((me.silver || 0).toFixed(1))} 两）——珍藏老药留着自己用，先攒嫩草或攒银`;
        acts.push({ key: 'lifei_give_pain', disabled: !canPain, label: painLeft > 0 ? `止痛散刚送过一回（还需静候 ${painLeft} 日再配）` : (pillFull ? `药份人情已攒满 6 份（先请他授武消耗药份）` : '替他配止痛药散压一压练功剧痛（耗 2 株 10 年以下嫩草药，或无嫩草时花 2 两银抓药）'), sub: painSub });
        if ((lt.pillStock || 0) >= 1) {
          if (mLv('kuangmang') === 0) acts.push({ key: 'lifei_learn_km', label: '拿药份作谢，请他私授七绝堂《狂蟒劲》', sub: '耗 1 份药份人情 · 刚猛内劲，极吃内家真气配合（在未寻到合适内功时练了威力打折）' });
          if (mLv('chansi') === 0) acts.push({ key: 'lifei_learn_cs', label: '拿药份作谢，请他私授七绝堂《缠丝手》', sub: '耗 1 份药份人情 · 小巧柔劲擒拿，不苛求刚猛内力，讲究指腕巧劲' });
        }
        if ((mLv('kuangmang') > 0 || mLv('chansi') > 0) && !lt.askedSword && !lt.gotScroll) {
          acts.push({ key: 'lifei_ask_sword', label: '趁机问他：“七绝堂里有没有不用内力真气、单凭招式就能克敌制胜的武学？”', sub: '寻常内家拳离了真气使不出劲，你心里隐隐想寻一门不靠内力的搏命本事' });
        }
        if (lt.askedSword && !lt.gotScroll) {
          const elig = FRX.Engine.Martial ? FRX.Engine.Martial.zhaoyanEligible(me) : { ok: true };
          const canScroll = elig.ok && (lt.pillStock || 0) >= 2;
          acts.push({ key: 'lifei_get_scroll', disabled: !canScroll, label: '郑重托付他从七绝堂悄悄把《眨眼剑法》剑谱带出来（需 2 份止痛散药份作谢）', sub: !elig.ok ? ('你的条件受限：' + elig.reason) : (canScroll ? ('现存药份 ' + (lt.pillStock || 0) + '/2 份 · 借你默记数日后他再放回原地，冒些门规风险') : ('药份还不够（现存 ' + (lt.pillStock || 0) + '/2 份）——再替他配 ' + (2 - (lt.pillStock || 0)) + ' 次止痛药散凑齐药份')) });
        }
        // 第二波 · 厉飞雨专属：确定性诊断抽髓丸（非随机知识奖励）+ 王大胖助拳一次性互斥参与 + 正史时机限定兄弟托付
        if (me.uid === 'npc_hanli') {
          const w2 = w2f(S);
          const d15 = daysUntil15(S, me);
          if (!w2.lifeiDiag) {
            const canDiag = (me.pharmacology || 20) >= 22 || (lt.painCount || 0) >= 1;
            acts.push({ key: 'lifei_diagnose', disabled: !canDiag, label: canDiag ? '替他细搭一回脉：“师兄，你这病不像是单纯练武累的，让我好好瞧瞧。”' : '想替他细搭脉查查气血亏空的根底（还差些药理火候）', sub: canDiag ? '凭望闻问切与脉象细辨药石之症：需药理 ≥22 或已替他配过至少一回止痛散（当前药理 ' + (me.pharmacology || 20) + '，配药 ' + (lt.painCount || 0) + ' 次）' : '他现在只当你是好意推拿，不肯细说——需药理 ≥22（现有 ' + (me.pharmacology || 20) + '）或先替他配过一回止痛散再细诊。药理不够可去青牛镇回春堂找孙药师「请教栽种习性」精进（前两次每回 +3）' });
          } else {
            acts.push({ key: 'lifei_diag_done', disabled: true, label: '已替他确诊过药石之症（止痛散只可缓痛，断不了烈药伤根的亏空）', sub: '抽髓丸透支精血的病根需长久温养——继续替他配止痛药散或推拿可缓一时，不可重复刷诊断情分' });
          }
          // 王大胖助拳：一次性正史风波，3 种主要参与方式严格互斥，只选一种
          if (!w2.lfConflictChoice && !w2.lfConflictMissed && preTeaWindow(S, me) && d15 >= 60) {
            const cfMoneyOk = (me.silver || 0) >= 5;
            const tenderC = tenderHerbSlots(me).reduce((s, it) => s + ((it.count == null ? 1 : it.count)), 0);
            acts.push({ key: 'lf_prep_money', disabled: !cfMoneyOk, label: cfMoneyOk ? '【助拳·备药】掏 5 两银子替他备足上好金疮药与跌打酒' : '【助拳·备药】想替他买金疮药，银钱还差一截（需 5 两，现有 ' + ((me.silver || 0).toFixed(1)) + ' 两）', sub: '三种相助方式只能择一，选定一种后其余不再开启：实扣 5 两银、耗 1 日；江湖风波照样发生，但他受伤后能立刻用上伤药' });
            acts.push({ key: 'lf_prep_attend', disabled: false, label: '【助拳·陪同】亲自到场陪他走一趟、在旁边替他压阵帮腔', sub: '耗 2 日，难免沾上些推搡皮外伤；情分增长更明显，但你只能在乱局里护他几分周全，改不了门内正史风波走向' });
            acts.push({ key: 'lf_prep_warn', disabled: tenderC < 1, label: tenderC >= 1 ? '【助拳·提醒】提前点醒他留个心眼，送他 1 株嫩草药备着以防万一' : '【助拳·提醒】想提前送他草药防备，但嫩草药不足 1 株', sub: '三选一：耗 1 日 + 实扣 1 株 10 年以下嫩草药（现有 ' + tenderC + ' 株），提前叮嘱他自己小心；那场冲突仍会发生' });
          } else if (w2.lfConflictChoice) {
            const names = { money: '出钱备伤药', attend: '到场陪同压阵', warn: '提前提醒送药' };
            acts.push({ key: 'lf_conflict_done', disabled: true, label: '门内那场风波已过去：你已以「' + (names[w2.lfConflictChoice] || '') + '」相助厉飞雨', sub: '一次性正史事件只选一种主要参与方式，其他方式不会再开启，也不可回头叠加奖励；正史冲突结果照旧推进' });
          } else if (!w2.lfConflictMissed) {
            w2.lfConflictMissed = S.day;
          }
          // 兄弟托付与厉氏香火旧约：需共历患难+情分够深+正史心神动荡窗口，不自动发生
          if (!w2.lifeiOathDone && !w2.lifeiOathDeclined) {
            const entrustReady = !!(w2.lifeiDiag && w2.lfConflictChoice && (n.rel.affinity || 0) >= 40 && d15 >= 12 && d15 <= 85 && preTeaWindow(S, me));
            if (!st.extra.lifeiEntrustPending) {
              acts.push({ key: 'lifei_entrust', disabled: !entrustReady, label: entrustReady ? '厉飞雨屏退左右，像是有一句压在心底很久的话要托付给你（郑重听他说）' : '问他近来心里可有什么放不下的事', sub: entrustReady ? '到了他愿意把身后牵挂说出口的关头——听不听、应不应，全在你自己' : (w2.lfConflictMissed ? '当年门内那场风波，你们没能赶上一起搭手共患难——有些掏心掏肺的重话，终究差了一场过命的交情（此生不再补开这桩托付，不妨碍你们照常相交）。' : '他挠头一笑说男子汉大丈夫哪有那么多愁绪，还不到掏心掏肺说重话的关口（需已确诊他的药症、共历过门内风波、好感 ≥40，且时机在你将满十五岁前的两三个月里）') });
            } else {
              acts.push({ key: 'lifei_oath_yes', label: '郑重应下这桩香火旧约：“若有那一日，你家里的香火挂念，我替你担一份。”', sub: '将「厉氏香火旧约」郑重写进【信物与承诺】心誓（此生未了之约，由你自己往后择机了却，不自动完成）' });
              acts.push({ key: 'lifei_oath_no', label: '摇头坦言：“咱们如今都命途难测，我不能拿一句空誓哄你。”', sub: '不落口头空誓，把兄弟情分坦然说开——此后再问起也不会更改这个答复（与应下旧约互斥）' });
            }
          }
        }
      } else if (n.uid === 'npc_sun') {
        const agLeft = Math.max(0, 30 - (S.day - (S.flags.sunAgriLastDay != null ? S.flags.sunAgriLastDay : -99)));
        const pharmNow = me.pharmacology || 20;
        const agCapNote = (me.agriSkill || 20) >= 70
          ? '他的农事理论你已尽数吃透（农事达请教上限 70）；再请教则专给你细抠炮制火候：药理 +2（当前药理 ' + pharmNow + '）'
          : '隔 30 日请教一回：农事 +8（前两次，之后 +3），同时药理 +3（之后 +2）。当前药理 ' + pharmNow + '（炮炙试手需药理 ≥25）';
        acts.push({ key: 'ask_agri', disabled: agLeft > 0, label: agLeft > 0 ? `孙药师本月该讲的农事已倾囊相授（还需静候 ${agLeft} 日）` : '向他请教常见药草的栽种习性，请他指点配肥', sub: agLeft > 0 ? `本月心得已学完，需再过 ${agLeft} 日整理消化——可先回药田亲手栽种收获练手（下次请教亦可涨药理，当前药理 ${pharmNow}）` : agCapNote });
        acts.push({ key: 'buy_seed_here', disabled: (me.silver || 0) < 2.5, label: '在他柜台订两包常用普通草种（送一包青根种子）', sub: (me.silver || 0) >= 2.5 ? '花 2.5 两银子，治凡病与练手炼丹都够用' : '需 2.5 两银钱，你现有 ' + ((me.silver || 0).toFixed(1)) + ' 两，还差一点才够买种' });
        {
          const sunIdx = pickSunSellIndex(S, me), soldSun = w2f(S).sunSoldCount || 0;
          const canSellSun = sunIdx >= 0;
          const pickIt = canSellSun ? me.inv[sunIdx] : null;
          acts.push({
            key: 'sell_herb_sun', disabled: !canSellSun,
            label: canSellSun ? '挑出一株药材折价卖给回春堂（每次实结 1 株，已售 ' + soldSun + '/5 株）' : '挑药材折价卖给回春堂（药篓暂无三乌草或黄龙草，已售 ' + soldSun + '/5 株）',
            sub: canSellSun
              ? '本次将卖：「' + ((FRX.Data.Items[pickIt.id] || {}).name || pickIt.id) + '」（药龄 ' + (pickIt.ageYears != null ? pickIt.ageYears : 1) + ' 年，约值 ' + Actions().sellValueFor(S, Object.assign({}, pickIt, { count: 1 })).toFixed(1) + ' 两）。自动优先挑药龄与价钱较低的嫩草，不动你的高年份好药；实售满 5 株是炮炙试手资历'
              : '药篓里没有三乌草或黄龙草可折价卖给回春堂（炮炙资历需实售满 5 株，当前 ' + soldSun + '/5 株）。可先打理百草园药田收获，或配药之余留几株再来'
          });
        }
        // 第二波 · 孙药师：严格限定认药辨药 / 炮炙火候 / 药铺闲谈；唯一赠书须有郑重学有所成的过程，非好感或刷销量自动弹出
        {
          const w2 = w2f(S);
          const sold = w2.sunSoldCount || 0;
          const pharm = me.pharmacology || 20;
          const tenderC = tenderHerbSlots(me).reduce((s, it) => s + ((it.count == null ? 1 : it.count)), 0);
          if (!w2.sunPaozhiDone) {
            const canPz = sold >= 5 && pharm >= 25 && tenderC >= 2;
            let pzWhy = '已在你当面炮制时考校过火候：需累计向回春堂真实售出药材满 5 株（现有 ' + sold + ' 株）、药理 ≥25（现有 ' + pharm + '，不够可先向他请教栽种习性）并备 2 株 10 年以下嫩草药试手（现有 ' + tenderC + ' 株）';
            if (sold >= 5 && pharm >= 25 && tenderC < 2) pzWhy = '药理与卖药资历都够了，但试手需耗 2 株 10 年以下嫩草药，你目前只有 ' + tenderC + ' 株——先回谷种几株嫩草再来';
            acts.push({ key: 'sun_paozhi', disabled: !canPz, label: canPz ? '讨一副碾槽与药铫，请孙药师当面考校你的炮炙火候（耗 2 株嫩草药）' : '想请孙药师当面指点炮炙火候（资历或药材尚不足）', sub: '真正看你是否学有所成的一关（不加好感数值）：' + (canPz ? '消耗 2 株嫩草药、耗 1 日，孙药师会细看你切晒与文武火收膏的手上功夫' : pzWhy) });
          } else if (!(S.flags.bookSunNotesGranted || w2.sunNotesDone || Sref().countItem(me, 'book_sun_notes') > 0 || (me.alchNotesBonus || 0) >= 0.08)) {
            const sincePz = S.day - (w2.sunPaozhiDone || 0);
            const canNotes = sincePz >= 3 && pharm >= 30;
            acts.push({ key: 'sun_give_notes', disabled: !canNotes, label: canNotes ? '与孙药师说说话：他这几日见你抓药切晒的手稳了许多，似有要紧物事要交托' : '陪孙药师理一理药柜，聊聊往后精研医道的打算（火候尚欠些沉淀）', sub: canNotes ? '这是他对你手艺的郑重认可——接过老人手批心血的分量，不在于好感条，而在于日子功夫' : ('需炮炙试手已合格、药理达 30（现有 ' + pharm + '），且试手后再经他冷眼观察满 3 日（当前已满 ' + sincePz + '/3 日）——不急于求成，也不靠好感刷取') });
          } else {
            acts.push({ key: 'sun_notes_done', disabled: true, label: '孙药师手批《炮炙札记》已承他相赠（仅此一册，心意已领）', sub: '老人把手艺交给真心治学的人——册子可在修炼面板的药典研读处静心研读' });
          }
        }
      } else if (n.uid === 'npc_hanli') {
        if (invHas('pill_bigu')) {
        const bLeft = giftLeft('bigu');
        acts.push({ key: 'give_bigu', disabled: bLeft > 0, label: bLeft > 0 ? `辟谷丹刚送过一回（还需静候 ${bLeft} 日）` : '递给他一包辟谷丹：“看你总熬夜侍弄药田，垫垫肚子。”', sub: bLeft > 0 ? '同一丹药 5 日内送一次即可，人情贵在长久往来' : '修仙者也吃凡间辟谷丸？这小人情让他对你卸下一点防备（消耗 1 粒，5 日一送）' });
      }
        acts.push({ key: 'probe_han', label: '话里话外试探他《长春功》练到了第几层', sub: '韩立嘴极严，想套出他的真实底牌几乎不可能，还可能惹他起疑' });
        if (Laws().effCombatLayer(me) >= 2) acts.push({ key: 'spar_han', label: '邀他过两招印证修炼心得', sub: '看他敢不敢接招——或者他有没有别的防身本事' });
      } else if (n.uid === 'npc_mo') {
        const herbCount = me.inv.filter(it => it.id && it.id.indexOf('herb_') === 0).reduce((s, it) => s + ((it.count == null ? 1 : it.count)), 0);
        const dLeft = Math.max(0, (S.flags.moLastDeliverDay != null ? S.flags.moLastDeliverDay : -99) + 3 - S.day);
        const pLeft = Math.max(0, (S.flags.moLastTeachDay != null ? S.flags.moLastTeachDay : -99) + 12 - S.day);
        if (me.uid === 'npc_hanli') {
          acts.push({ key: 'mo_deliver', disabled: dLeft > 0 || herbCount === 0, label: `把近日收好的药材挑出一株，呈给师父交百草园公账（药篓存药 ${herbCount} 株）`, sub: dLeft > 0 ? `每 3 日收下一批 · 还需静候 ${dLeft} 日再呈` : (herbCount === 0 ? '药篓空空无药可交 · 可先点下方「顺路去百草园」收一茬药草' : '交寻常药材换 6 两赏钱与师父放心（优先挑年份低的交，好药留着自己用）') });
          acts.push({ key: 'mo_check', disabled: pLeft > 0, label: pLeft > 0 ? `恭请师父搭脉考校功课（还需静候 ${pLeft} 日）` : '恭请师父搭脉考校功课，求他老人家指点行气诀窍', sub: '师父授徒不要钱：指点口诀得内息精进（隔 12 日可再请），遇他心情好还赏丹药零花' });
          // 第二波 · 墨大夫温情：纯情感手记，不挂在考校/好感数值链上；世界日 3 日静坐冷却防刷，共享 15 日温情池随缘调度
          if (preTeaWindow(S, me) && daysUntil15(S, me) >= 10) {
            const w2 = w2f(S);
            const sitLeft = Math.max(0, 3 - (S.day - (w2.moWarmSitDay != null ? w2.moWarmSitDay : -99)));
            acts.push({ key: 'mo_warm_sit', disabled: sitLeft > 0, label: sitLeft > 0 ? `前日刚在廊下陪师父坐过，让他歇一歇（还需静候 ${sitLeft} 日）` : '不谈功法功课，留下来陪师父在廊下坐坐（只叙家常，不图好处）', sub: sitLeft > 0 ? `师徒日日黏在一处反倒生腻，隔 3 日再陪他闲坐（还差 ${sitLeft} 日）` : '不增好感、银钱、修为或疑心：师父忙时你便坐着看他碾药看医书，平平常常过一下午；撞上恰好时节与心意，才偶有一段值得记进手记的温情' });
          }
          if (herbCount === 0 || dLeft > 0) {
            acts.push({ key: 'goto_farm', label: '顺路去百草园打理药田、收几株药材 ›', sub: '结束本次拜会（不耗时日），直接打开百草园面板浇水或收获' });
          }
        } else {
          acts.push({ key: 'mo_check', disabled: (me.silver || 0) < 2, label: '递上 2 两诊金，请墨神医替自己把把脉看看根骨经络', sub: (me.silver || 0) >= 2 ? '外人求神医问诊需付诊金 2 两（非本门弟子不传功法口诀）' : '需 2 两诊金，你现有 ' + ((me.silver || 0).toFixed(1)) + ' 两，银钱不够' });
        }
      } else if (n.uid === 'npc_jinguang') {
        const jgLeft = Math.max(0, 5 - (S.day - (S.flags.jgLastChatDay != null ? S.flags.jgLastChatDay : -99)));
        acts.push({ key: 'ask_jinguang', disabled: jgLeft > 0, label: jgLeft > 0 ? `前日刚奉承过，他正腻歪着呢（还需静候 ${jgLeft} 日）` : '假装仰慕仙法，奉承他几句并套问七派仙门的事', sub: jgLeft > 0 ? `同一套吹捧说多了惹人烦，隔 5 日再登门——还差 ${jgLeft} 日` : '金光上人好面子，三两句吹捧让他飘飘然（5 日内初次进言增进好感）' });
      }
      // 各主顾手头零工（每 8 日一轮份额，耗 2 日实打实出力；冷却置灰写明差额与替代活路）
      const wKey = n.uid;
      const wLeft = Math.max(0, 8 - (S.day - ((S.flags.npcWorkLast || {})[wKey] != null ? S.flags.npcWorkLast[wKey] : -99)));
      let wLabel = '问他最近有没有什么跑腿或出力的事需要人帮衬', wSubOk = '替他做 2 日实事挣 4~6 两辛苦钱（从主顾账上实付，每 8 日可帮一回）';
      if (n.uid === 'npc_mo') {
        wLabel = '问师父后屋晒药场有没有翻晒炮制药材的杂活要人搭把手';
        wSubOk = '师父后屋粗重活计，实打实忙活 2 日，师父从柜上支 3~5 两辛苦钱（每 8 日一回）';
      } else if (n.uid === 'npc_sun') {
        wLabel = '问孙药师回春堂里有没有分拣药材、送药包的活计可帮衬';
        wSubOk = '替回春堂做 2 日杂工，掌柜按柜上规矩给 4~6 两工钱（每 8 日一回）';
      } else if (n.uid === 'npc_lifeiyu') {
        wLabel = '问厉飞雨外院押送采买干粮器械的差事缺不缺人搭把手';
        wSubOk = '跟他走一趟体力活，耗 2 日挣 4~6 两辛苦钱（每 8 日一回）';
      }
      acts.push({ key: 'ask_work', disabled: wLeft > 0, label: wLeft > 0 ? `手头这批杂活刚做完（还需 ${wLeft} 日才有新活）` : wLabel, sub: wLeft > 0 ? `主顾的杂活有定数，不可连轴包揽——可先照看药田交公账，或去差事榜接正经委托` : wSubOk });
    } else {
      // 民俗乡邻各有自己的生意和分寸
      if (fid === 'folk_liu') {
        acts.push({ key: 'tea_listen_stage', disabled: (me.silver || 0) < 0.2, label: '要一壶粗茶听茶博士说书讲古（2 钱银）', sub: (me.silver || 0) >= 0.2 ? '从说书段子和南来北往的客人嘴里淘换情报' : '茶钱需 0.2 两（2 钱银），你现有 ' + ((me.silver || 0).toFixed(1)) + ' 两，凑不够茶钱' });
      } else if (fid === 'folk_qian') {
        acts.push({ key: 'smith_tips', label: '请教防身兵刃与暗器的门道（铁莲子 vs 透骨针）', sub: '老匠人一眼能看出你手上的功夫底子' });
      } else if (fid === 'folk_sang' || fid === 'folk_tong') {
        const w2 = w2f(S);
        const teachLeft = Math.max(0, 20 - (S.day - (w2.sangTeachDay != null ? w2.sangTeachDay : -99)));
        const rumorLeft = Math.max(0, 5 - (S.day - (w2.sangRumorDay != null ? w2.sangRumorDay : -99)));
        acts.push({ key: 'sang_teach_char', disabled: teachLeft > 0, label: teachLeft > 0 ? `刚教过阿桑写字，他正拿树枝在地上反复描（还需静候 ${teachLeft} 日）` : (w2.sangTeachCount ? `捡根树枝在地上，再教阿桑认两个字（已教过 ${w2.sangTeachCount} 回，20 日一回）` : '捡根树枝在地上，教阿桑认两个字——先教他写自己的名字（20 日一回）'), sub: teachLeft > 0 ? `教孩子认字要慢慢来，等他把前两个字画熟了再教（还差 ${teachLeft} 日）` : '20 日一回的耐心陪伴：看他一笔一画把字写端正。日子久了，孩子心里搁着的小事，或许也愿意慢慢写给你看' });
        acts.push({ key: 'sang_rumor', disabled: rumorLeft > 0, label: rumorLeft > 0 ? `这几日刚跟阿桑聊过，他见你又吃起糖来（还需静候 ${rumorLeft} 日）` : '塞给阿桑一颗糖，问他今天在谷里玩得可还开心', sub: rumorLeft > 0 ? `小孩子的嘴藏不住话，可同一件事说多了就那些——隔 5 日再逗他说笑（还差 ${rumorLeft} 日）` : '听 11 岁孩子说说扫院子的鸡毛蒜事；他若撞见过什么害怕的东西，头一回说给你听时才会放在心上' });
        if (w2.sangPaperGiven && !w2.sangAskDone) {
          acts.push({ key: 'sang_ask_deep', label: '蹲下来看着他的眼睛，轻声追问：“那天夜里，你还听见或看见别的什么了吗？”', sub: '追根问底（一次性抉择）：或许能让你心头疑影更深一分，但他毕竟只是个孩子，逼问太紧会吓坏他、躲你几日——与温和收场二选一' });
          acts.push({ key: 'sang_ask_gently', label: '摸摸他的头把草纸折好还他：“写得很好，以后想写的时候再写给哥哥看。”', sub: '温和收场（与追根问底二选一，选定不可改）：不拿 11 岁孩子当探路的耳目，护住他这点安稳童年，不加疑心' });
        }
      } else {
        acts.push({ key: 'buy_seed_here', disabled: (me.silver || 0) < 2.5, label: '买两包普通草种备着（花 2.5 两）', sub: (me.silver || 0) >= 2.5 ? '种田养家总是用得上的' : '需 2.5 两银钱，现有 ' + ((me.silver || 0).toFixed(1)) + ' 两不够买种' });
      }
    }
    acts.push({ key: 'bye', label: '拱手告辞：“改日再来看你。”', sub: '转身离开回到日常（告辞离开不推进时日）' });
    // 阿桑一次性害怕回避期：只保留远处看一眼与告辞，不给情报/好感/物品/安慰奖励，也绝不刷新回避结束日
    if (fid === 'folk_sang' || fid === 'folk_tong') {
      const sLeft = Math.max(0, (w2f(S).sangScaredUntil || 0) - S.day);
      if (sLeft > 0) {
        acts.length = 0;
        acts.push({ key: 'sang_peek_afraid', label: '远远看一眼阿桑，不靠近也不叫他', sub: '那日追问把他吓坏了。只在远处看一眼就走（不推进时日、不加好感、不添疑心、不给线索）' });
        acts.push({ key: 'sang_scared_hint', disabled: true, label: `阿桑见着你就绕着走（回避中，还需 ${sLeft} 日才肯再跟你亲近）`, sub: '孩子受了惊得慢慢缓——回避只随游戏世界时间消退；这 5 日里他不会说新话、不会出隐藏选项，也不会给你任何物品' });
        acts.push({ key: 'bye', label: '别去惊扰他，转身离开（不推进时日）', sub: '让他自己缓一缓，过几日再来看他' });
      }
    }

    return {
      title: st.title, art: st.art, npcUid: n ? n.uid : null, folkId: st.folkId || null, portraitKey: st.portraitKey,
      npcName: st.title.split(' · ')[0], npcPose: st.anger ? 'angry' : 'normal', playerPose: 'normal',
      narration: st.log.slice(-6), actions: acts, costNote: st.costNote || ''
    };
  }

  // 外层包装：只让「真正办成了事」的登门互动耗时 1 日；告辞、空篓交公账、冷却期重复交账/搭脉均不白扣玩家时日
  function dialogueChoose(S, key) {
    const st = S.stage, me = S.people[S.playerUid];
    if (!st || st.type !== 'dialogue') return { ok: false, msg: '此刻不在登门叙话中。' };
    if (key === 'goto_farm') {
      S.stage = null;
      return { ok: true, gotoFarm: true };
    }
    if (key === 'bye') {
      st.costNote = '';
      return dialogueChooseInner(S, key);
    }
    const herbBefore = me.inv.filter(it => it.id && it.id.indexOf('herb_') === 0).reduce((s, it) => s + ((it.count == null ? 1 : it.count)), 0);
    const dLeftBefore = Math.max(0, (S.flags.moLastDeliverDay != null ? S.flags.moLastDeliverDay : -99) + 3 - S.day);
    const pLeftBefore = Math.max(0, (S.flags.moLastTeachDay != null ? S.flags.moLastTeachDay : -99) + 12 - S.day);
    const isHanMo = key && st.npcUid === 'npc_mo' && me.uid === 'npc_hanli';
    const noTime = (key === 'mo_deliver' && isHanMo && (herbBefore === 0 || dLeftBefore > 0))
      || (key === 'mo_check' && isHanMo && pLeftBefore > 0);
    const r = dialogueChooseInner(S, key);
    if ((r && r.noExtraTime) || noTime || (r && r.noTime)) {
      if (r && r.noExtraTime) st.costNote = r.costNote || '一席话说得投契，不再另计耗去的时日';
      else if (key === 'sang_peek_afraid') st.costNote = '只在远处看了一眼便收回目光，没有上前惊扰他，也没有耗去时日';
      else st.costNote = '此番情形未办成实事，没有耗去时日';
      st.log = st.log.filter(x => typeof x !== 'string' || x.indexOf('（登门叙话耗去一日') !== 0);
    } else {
      const days = (r && r.daysCost) ? r.daysCost : 1;
      Clock().advanceDays(S, days, {});
      if (me.dead || S.pendingRebirth || S.stage !== st) return r;
      st.log = st.log.filter(x => typeof x !== 'string' || x.indexOf('（登门叙话耗去一日') !== 0);
      st.costNote = `本次登门叙话已过 ${days} 日（现值 ${Sref().formatDay(S.day)}）`;
    }
    return r;
  }

  function dialogueChooseInner(S, key) {
    const st = S.stage, me = S.people[S.playerUid];
    const n = st.npcUid ? S.people[st.npcUid] : null;
    const fid = st.folkId;
    const note = (t) => Sref().addLifeLog(S, me.uid, t);
    // 耗时注记由外层写入 st.costNote 独立展示，不混入叙事段落
    if (key === 'bye') { S.stage = null; return { ok: true, done: true }; }
    if (key !== 'bye' && n && n.uid === 'npc_mo' && me.uid === 'npc_hanli' && FRX.Engine.Guide) FRX.Engine.Guide.note(S, 'moVisit', 1);

    switch (key) {
      case 'chat': {
        if (fid === 'folk_sang' || fid === 'folk_tong') {
          const sl = Math.max(0, (w2f(S).sangScaredUntil || 0) - S.day);
          if (sl > 0) {
            st.log.push('阿桑远远看见你走近，抱着扫帚悄悄躲到了墙垛后头，不肯过来搭话。（他还没从那天的惊吓里缓过来，还需 ' + sl + ' 日；未耗去时日。）');
            return { ok: false, noTime: true };
          }
        }
        S.flags.chatLastDay = S.flags.chatLastDay || {};
        const chatKey = n ? n.uid : fid;
        const deepChat = (S.day - (S.flags.chatLastDay[chatKey] != null ? S.flags.chatLastDay[chatKey] : -99)) >= 5;
        if (deepChat) S.flags.chatLastDay[chatKey] = S.day;
        if (n && deepChat) {
          n.rel.affinity = Math.min(100, (n.rel.affinity || 0) + 2);
          const lines = {
            npc_lifeiyu: '厉飞雨喝了两口闷茶，叹了口气才跟你说实话：“不瞒你说，七玄门这几年越来越难混。野狼帮那边抢了我们好几处山头，门里长老一个个各怀鬼胎……我要是有朝一日能把内力练到后天巅峰，谁还敢看七玄门的脸色？”',
            npc_hanli: '韩立的话很少，大多是你在说，他在听。末了，他看了一眼药田，随口说了一句：“这儿的土，比山下的肥，但雨水太勤也容易烂根。……你身子骨弱，练功别贪快。”（他的提醒平淡，却恰好说到点子上）',
            npc_sun: '孙药师摇头感慨：“前阵子邻镇瘟病，不知哪个缺德的游医用虎狼之药治人，害死了七八口。这药啊，差一年药龄、差一钱配伍，就是救人与杀人的分别。你记住，草木有偏性，不可乱尝！”' + (me.uid === 'npc_hanli' ? '（他说到「养人还是伤根，全看下药的人图什么」一句时，你心里莫名浮起师父案头那张从不让你细看的丹方——「起疑」似乎在心底又冒了个尖。）' : ''),
            npc_mo: (me.moDoubt || 0) >= 35 ? '墨大夫半阖着眼讲他年轻时走南闯北采药的旧事，紫砂茶盖在指间拨得极慢。讲到深山里一味终究没采到的奇药时，茶盖忽然停了一停——他抬起眼皮看了你一眼，又很快垂下，只淡淡一笑：“若当年那味药早些到手，为师如今这副身子，兴许又是一种光景了。”' : '墨大夫半阖着眼跟你讲他年轻时走南闯北采药的事，讲得极细，连哪道山梁背阴、哪条溪涧有草药都记得清楚。讲到深山里一味终究没采到的奇药时，他抚了抚茶盏边缘，语气里多了几分怅然：“好药材跟好徒弟一样，都得讲个缘分。”说罢拍了拍你的肩，让你安心在谷里做事。',
            npc_jinguang: '金光上人一提起七派就口沫横飞：“哼，当年要不是小爷不肯给那些仙门长老当狗，早就进了黄枫谷修仙了！我这黑匣里的剑符灰芒一出，可是……咳咳，总之，一般凡铁近不了我的金光罩！”'
          };
          st.log.push(lines[n.uid] || (n.name + '跟你说起了他最近的烦心事：米价涨了、东家脸色不好、或是山头上下不知道憋着什么风。听完你对他多了几分了解。'));
          if (n.uid === 'npc_mo' && me.uid === 'npc_hanli') {
            if (deepChat) {
              me.moDoubt = Math.min(100, (me.moDoubt == null ? 12 : me.moDoubt) + 3);
              st.log.push('（陪师父说话间，他又问起了你夜里睡觉可踏实、《长春功》近来气走哪一经。你句句恭敬地答了，心底深处却有一丝极淡的疑惑——师父为什么比你自己还上心你功力的分毫变化？「起疑」微增。）');
            } else {
              st.log.push('（这几日师徒间该说的家常都说过一遭了，师父笑眯眯地应着，并未再多问功法细处。日子要慢慢过，情谊和试探都急不来——此次好感与起疑未增。）');
            }
          } else if (n && !deepChat) {
            st.log.push('（都是这几日说过的话头，他笑着应了几声。交情要落在长久的实帮互助上——此次好感未增。）');
          }
          if (n.uid === 'npc_lifeiyu' && me.uid === 'npc_hanli' && !S.flags.clueLifei) {
            S.flags.clueLifei = true;
            me.moDoubt = Math.min(100, (me.moDoubt == null ? 12 : me.moDoubt) + 16);
            st.log.push('厉飞雨喝高了些，忽然压低声拉住你：“韩兄弟，有句话哥哥不知当讲不当讲……前阵子门里有个执事喝多了说，墨神医这两年的病邪乎得很，配药时念叨什么「换一副好根骨才压得住」。他待你那是真没话说，哥哥绝无挑拨之意——只是你年纪轻轻，自个儿多长个心眼，总没错。”（你心头一凛，「起疑」大增：+16）');
          }
        } else {
          const folkLines = {
            folk_liu: '茶博士老柳甩着毛巾笑道：“现在这世道，山下的凡人不安生，山上的仙爷们也蠢蠢欲动。昨儿个还有过路的客官说，越国东边的修士跟魔道那边剑拔弩张，吓得凡人商队都不敢往北边走了！”',
            folk_qian: '钱铁匠拿钳子敲着铁砧：“暗器这东西，一寸短一寸险。透骨针破衣甲好使，铁莲子胜在撒出去一大片；不过遇上真正刀枪不入的仙家法器，凡铁暗器也就是听个响。”',
            folk_tong: '药童阿桑嚼着草根含含糊糊地说：“墨爷爷最近老在后屋关门熬药，那药味苦得呛鼻子……韩立哥哥，你认得的字多，啥时候再教教我才好？”'
          };
          st.log.push(folkLines[fid] || '你跟他有一搭没一搭聊了半晌庄稼和年景。');
        }
        return { ok: true };
      }
      case 'give_jinsui': {
        S.flags.giftLastDay = S.flags.giftLastDay || {};
        const gLeft = Math.max(0, 5 - (S.day - (S.flags.giftLastDay.jinsui != null ? S.flags.giftLastDay.jinsui : -99)));
        if (gLeft > 0) {
          st.log.push('厉飞雨摆手笑道：“上回那两颗金髓丸药劲还没化干净，再这么猛补身子要受不了啦！”隔 ' + gLeft + ' 日再送。（送礼冷却中，未耗去时日。）');
          return { ok: false, noTime: true };
        }
        if (Sref().countItem(me, 'pill_jinsui') >= 2 && Sref().removeItem(me, 'pill_jinsui', 2)) {
          S.flags.giftLastDay.jinsui = S.day;
          n.rel.affinity = Math.min(100, (n.rel.affinity || 0) + 22);
          n.rel.trust = Math.min(100, (n.rel.trust || 0) + 12);
          n.hp = n.maxHp; n._jinGain = true;
          st.log.push('厉飞雨接过那两颗色泽温润的丹丸，先是一愣，闻了闻顿时倒吸一口凉气：“好霸道的药力！兄弟，这……这怎么好意思！”他当场服下一粒，脸上血色肉眼可见地红润起来。他重重拍着你的肩膀：“从今往后，七玄门里谁跟你过不去，先问问我厉飞雨手里的刀！”');
          return { ok: true };
        }
        st.log.push('你摸遍袖口也没凑出两粒金髓丸，只得讪讪作罢。'); return { ok: false, noTime: true };
      }
      case 'spar': {
        const spLeft = Math.max(0, 4 - (S.day - (S.flags.lifeiLastSparDay != null ? S.flags.lifeiLastSparDay : -99)));
        if (spLeft > 0) {
          st.log.push('厉飞雨按着你肩头笑骂：“前几日才拆完招，筋骨伤还没养好就找上门？磨刀也得分磨石歇一歇！隔 ' + spLeft + ' 日再来。”（切磋冷却中，未耗去时日。）');
          return { ok: false, noTime: true };
        }
        S.flags.lifeiLastSparDay = S.day;
        const hurt = rng().int(S, 8, 22);
        me.hp = Math.max(15, me.hp - hurt);
        const hpCap = 120 + Laws().effCombatLayer(me) * 20;
        const canGrowHp = me.maxHp < hpCap;
        if (canGrowHp) { me.maxHp += 1; me.combatExp = (me.combatExp || 0) + 5; } else { me.combatExp = (me.combatExp || 0) + 2; }
        let affTxt = '';
        if (S.day - (S.flags.lifeiSparAffDay != null ? S.flags.lifeiSparAffDay : -99) >= 10) { S.flags.lifeiSparAffDay = S.day; n.rel.affinity = Math.min(100, (n.rel.affinity || 0) + 3); affTxt = '厉飞雨很欣赏你这股不服输的劲头，好感 +3。'; }
        st.log.push('你们在后院拉开架势拆了近百招。厉飞雨的刀法又狠又刁，你刚开始只有挨揍的份，后面渐渐学会了在步法间寻找他的死角。虽然被刀背抽得青一块紫一块（气血 -' + hurt + '），但下盘和出手狠辣稳了不少（实战经验 +' + (canGrowHp ? 5 : 2) + (canGrowHp ? '、气血上限 +1' : '；当前境界切磋锤炼已达软顶，气血上限不再靠挨打磨加，突破境界才是根本') + '；4 日后可再切磋）。' + affTxt);
        return { ok: true };
      }
      case 'heal_lifei': {
        const healAmt = 15 + Math.round((me.pharmacology || 20) * 0.5);
        const beforeHp = n.hp || 0;
        n.hp = Math.min(n.maxHp, beforeHp + healAmt);
        st.log.push('你让厉飞雨坐定，用学到的药理推拿穴位给他疏理气机。厉飞雨闷哼一声吐出浊气，脸上青白之气散了几分，苦笑道：“舒服多了……只是那虎狼猛药伤的是根基，靠一副推拿汤药断不了根，得慢慢养。”（气血恢复 +' + (n.hp - beforeHp) + '，药毒/暗伤根源未除）');
        return { ok: true };
      }
      case 'lifei_give_pain': {
        const lt = S.flags.lifeiTrade || (S.flags.lifeiTrade = { pillStock: 0, askedSword: false, gotScroll: false });
        const painLeft = Math.max(0, 5 - (S.day - (S.flags.lifeiLastPainDay != null ? S.flags.lifeiLastPainDay : -99)));
        if (painLeft > 0) {
          st.log.push('厉飞雨摆摆手笑道：“上一包止痛散还没喝完呢，药力得慢慢化。隔 5 日再给我送罢——你这手艺我记在心里了。”（止痛散冷却中，还需 ' + painLeft + ' 日，未耗去时日。）');
          return { ok: false, noTime: true };
        }
        if ((lt.pillStock || 0) >= 6) {
          st.log.push('厉飞雨挠头看着你手里药包：“兄弟，你给的药份攒着还没用完呢，再多也放不住！先拿去换我教你两手功夫，回头再配不迟。”（药份已达 6 份上限，未耗去时日。）');
          return { ok: false, noTime: true };
        }
        let usedBranch = '';
        let pharmGain = 0;
        const pharmBefore = me.pharmacology || 20;
        if (consumeTenderHerbs(me, 2)) {
          usedBranch = '嫩草药';
          if (pharmBefore < 60) { me.pharmacology = Math.min(60, pharmBefore + 2); pharmGain = +(me.pharmacology - pharmBefore).toFixed(2); }
        } else if ((me.silver || 0) >= 2) {
          me.silver = +(me.silver - 2).toFixed(2);
          usedBranch = '银钱抓药';
        } else {
          st.log.push('你翻了翻药篓，10 年以下的嫩草药凑不出 2 株（珍藏高年份灵药不能拿来磨粉糟蹋），袖袋也掏不出 2 两抓药钱，只得笑笑：“下回备齐了再给你送来。”厉飞雨拍你肩膀：“自家兄弟，先紧着你的日子过。”（未耗去时日。）');
          return { ok: false, noTime: true };
        }
        S.flags.lifeiLastPainDay = S.day;
        lt.painCount = (lt.painCount || 0) + 1;
        lt.pillStock = Math.min(6, (lt.pillStock || 0) + 2);
        n.rel.affinity = Math.min(100, (n.rel.affinity || 0) + (lt.painCount <= 2 ? 15 : 6));
        n.rel.trust = Math.min(100, (n.rel.trust || 0) + (lt.painCount <= 3 ? 8 : 3));
        n.hp = Math.min(n.maxHp, (n.hp || 80) + 30);
        st.log.push('你按药理把药材细细捣筛成末，用纸包得严严实实递过去：“厉师兄，你这不像单纯气血虚，倒像是服了虎狼药在硬撑。这包止痛固本的药粉，温水化开睡前喝，能少受许多罪。”厉飞雨眼神一闪，接过纸包的手紧了紧——当晚服下后，折磨了他大半年的刀绞剧痛果真平了下去。第二天他红着眼眶来寻你：“兄弟，大恩不言谢！七绝堂里学来的几手真功夫，以后咱们私下多亲近！”（止痛散药份人情 +2，现存 ' + lt.pillStock + '/6 份 · 5 日冷却已开始' + (usedBranch === '嫩草药' ? '；药理 +2 练手（当前 ' + me.pharmacology + (pharmGain === 0 ? '，粗浅止痛散配伍已达练手上限 60，再高需炼丹或手批精研' : '') + '）' : '；嫩草不足走银钱抓药') + (lt.painCount > 2 ? '；熟稔后情分细水长流，好感增幅放缓' : '') + '）');
        if (FRX.Engine.Homestead) {
          FRX.Engine.Homestead.addTrust(S, 'lifei', 2);
          if ((S.homestead.trust.lifei || 0) >= 4) { me.silver = +((me.silver || 0) + 1).toFixed(1); st.log.push('厉飞雨过意不去，硬把一两碎银塞进你袖袋里贴补药本：“自家兄弟也不能让你老往里倒贴钱！”（贴补一两茶水钱，不抵你抓药的本钱）'); }
        }
        return { ok: true };
      }
      case 'lifei_learn_km': {
        const lt = S.flags.lifeiTrade || { pillStock: 0 };
        if ((lt.pillStock || 0) < 1) { st.log.push('药份人情不够了，得再替他配一回止痛散。'); return { ok: true }; }
        lt.pillStock -= 1;
        const r = FRX.Engine.Martial.grantSkill(S, me, 'kuangmang', '厉飞雨私下授艺');
        if (!r.ok) { lt.pillStock += 1; st.log.push(r.msg); return { ok: true }; }
        st.log.push('避开外门巡山弟子，你们在老槐树后的隐蔽山潭边过招。厉飞雨脱去上衣，演练起一套刚猛无俦的拳劲：“看好了！这一式叫狂蟒摆尾，力从腰起，劲走脊骨！”他练得虎虎生风，可轮到你出手，力道总差一截。厉飞雨皱眉挠头：“怪了，你招式记得分毫不差，怎么发不出内力？……罢了，你多练熟架子也有防身之用！”（你心知是《长春功》前三层真元非内家真气，无法运劲，只好暗中一笑。）');
        return { ok: true };
      }
      case 'lifei_learn_cs': {
        const lt = S.flags.lifeiTrade || { pillStock: 0 };
        if ((lt.pillStock || 0) < 1) { st.log.push('药份人情不够了，得再替他配一回止痛散。'); return { ok: true }; }
        lt.pillStock -= 1;
        const r = FRX.Engine.Martial.grantSkill(S, me, 'chansi', '厉飞雨私下授艺');
        if (!r.ok) { lt.pillStock += 1; st.log.push(r.msg); return { ok: true }; }
        st.log.push('在山潭边，厉飞雨手把手教你一套小巧的擒拿缠手：“刚猛劲你走不通，试试这套缠丝手——不拼蛮力，专扣脉门、借力卸劲！”谁知你只看了两遍，双手一翻一绕便学得像模像样，反手一扣竟把厉飞雨的腕子带得一麻！厉飞雨瞪圆了眼直吸凉气：“神了……这套缠丝手简直像天生为你打造的！我从学到现在两个月也没你这么顺溜！”（你对缠丝手相性极佳，修习经验额外 +30%）');
        return { ok: true };
      }
      case 'lifei_ask_sword': {
        const lt = S.flags.lifeiTrade || (S.flags.lifeiTrade = { pillStock: 0, askedSword: false, gotScroll: false });
        lt.askedSword = true; S.flags.zhaoyanHeard = true;
        st.log.push('厉飞雨擦着汗想了半天，忽然一拍脑门：“要说不用真气也能使的，七绝堂角落里还真压箱底放着一门怪剑法——《眨眼剑法》！名字怪吧？据说是百年前一位被废了真气的长老，把各派剑招揉碎了自创出来的，共七十四路，后来靠遗嘱硬塞进七绝堂当绝学。可上百年了，别说普通人，连立它的那位长老自己都没练完就过世了！”你听到「不用真气」四个字，心头猛地一跳（新线索：可继续托付厉飞雨将剑谱带出七绝堂）。');
        return { ok: true };
      }
      case 'lifei_get_scroll': {
        const lt = S.flags.lifeiTrade || { pillStock: 0 };
        const elig = FRX.Engine.Martial.zhaoyanEligible(me);
        if (!elig.ok) { st.log.push('厉飞雨听完直摇头：“你这身子骨条件，练这怪剑怕是要吃亏，咱不学它成不成？”（' + elig.reason + '）'); return { ok: true }; }
        if ((lt.pillStock || 0) < 2) { st.log.push('厉飞雨挠头：“老弟，偷出整箱剑谱可比偷一张两页纸扎眼多了，万一被七绝堂总管逮住我得脱层皮。你再多帮我配两回止痛药，我心里有底了就帮你干这票！”（还需 ' + (2 - (lt.pillStock || 0)) + ' 份药份人情）'); return { ok: true }; }
        lt.pillStock -= 2; lt.gotScroll = true;
        FRX.Engine.Martial.grantSkill(S, me, 'zhaoyan', '七绝堂秘传剑谱');
        FRX.Engine.Martial.grantSkill(S, me, 'luoyan', '剑谱附身法总纲');
        note('厉飞雨从七绝堂偷带出了《眨眼剑法》厚剑谱与所附《罗烟步》总纲！你闭门默记抄录，誓要参透这门百年无人练成的绝艺。');
        st.log.push('十几日后一个午后，你们在老槐树洞下的小水潭碰头。厉飞雨神秘兮兮从背后解下一个特大包裹往你怀里一扔——沉得你手腕往下一坠，硬邦邦像块磨刀石！“就知道你要！我费老大劲从七绝堂库房角落翻出来的，全在这儿了。”他挤眉弄眼，忽然撑不住躺在草地上笑得直打滚。你解开死结，见里头是厚厚十几本手抄剑谱，最上面还搁着一册薄薄的《罗烟步》身法总纲。你随手翻开一页剑谱，只见同一招竟拆解出上百种不同地势、不同光影下的刺法，旁注苛刻地写着「忌身怀精纯内力，须耳目五感过人」。你心底豁然开朗：别人练不成，恰恰是因为内家真气与这剑式相冲——而你的《长春功》根本不走内家真气这条路！（习得《眨眼剑法》与《罗烟步》入门！去「修炼 → 武艺外功」演练提升，后山荆棘林可苦修罗烟步）');
        return { ok: true };
      }
      case 'ask_agri': {
        const agLeft = Math.max(0, 30 - (S.day - (S.flags.sunAgriLastDay != null ? S.flags.sunAgriLastDay : -99)));
        if (agLeft > 0) {
          st.log.push('孙药师摆摆手笑道：“上个月才给你掰扯了整一本配肥经，饭得一口口吃、手艺得在田里一遍遍练。回去先下田亲手伺候几茬苗，过些日子再来问新的疑惑。”（本月已请教过，未耗时日）');
          return { ok: false, noTime: true };
        }
        S.flags.sunAgriLastDay = S.day;
        S.flags.sunAgriCount = (S.flags.sunAgriCount || 0) + 1;
        S.flags.askedSunTaught = true;
        const beforeAgri = me.agriSkill == null ? 20 : me.agriSkill;
        const agGain = S.flags.sunAgriCount <= 2 ? 8 : 3;
        me.agriSkill = beforeAgri < 70 ? Math.min(70, beforeAgri + agGain) : beforeAgri;
        me.pharmacology = Math.min(95, (me.pharmacology || 20) + (S.flags.sunAgriCount <= 2 ? 3 : 2));
        if (me.agriSkill > beforeAgri) {
          st.log.push('孙药师捻着胡须给你掰扯：灵田种菜与凡田最大的不同在“气”——木灵之气一浓，害虫不来，但肥下重了根反而受不了。下种先松土浇水，施肥宁少勿多，一旦叶子发黄打蔫赶紧灌水冲肥。你听得连连点头，记了满满两页笔记（农事培育提升至 ' + me.agriSkill + '、药理提升；长者领进门，修行在个人）。');
        } else {
          st.log.push('孙药师这次只跟你细抠了几味陈药的炮制火候（药理微升），农事门道他只说一句：“我书上能教的早掏给你了（农事达请教上限 70）。往后 70 分往上的真本事，得靠你自己在那几亩田里亲手种出来、收上来！”');
        }
        return { ok: true };
      }
      case 'buy_seed_here':
        if (me.silver < 2.5) { st.log.push('你摸了摸瘪瘪的钱袋，差了那么几十文，只能不好意思地冲掌柜笑笑：“下次，下次一定。”'); return { ok: true }; }
        me.silver = +(me.silver - 2.5).toFixed(2);
        Sref().addItem(me, 'seed_sanwu', 2); Sref().addItem(me, 'seed_huanglong', 1);
        st.log.push('你花 2.5 两买了三包普通药材种子（三乌草种×2、黄龙草种×1），封在油纸包里塞进怀里。'); return { ok: true };
      case 'sell_herb_sun': {
        const pickIdx = pickSunSellIndex(S, me);
        if (pickIdx < 0) { st.log.push('你翻了翻药篓，没有可供回春堂折价收购的三乌草或黄龙草。孙药师笑着给你倒了杯茶：“去山下转转，别空着手在柜上磨蹭。”（未耗去时日。）'); return { ok: false, noTime: true }; }
        // 防「次数与株数混淆」、防误卖背包末尾其他药材：只拆选定的最优三乌草/黄龙草槽位 1 株成交
        const slot = me.inv[pickIdx];
        let sellIdx = pickIdx;
        if (((slot.count == null ? 1 : slot.count)) > 1) {
          slot.count = ((slot.count == null ? 1 : slot.count)) - 1;
          me.inv.push(Object.assign({}, slot, { count: 1 }));
          sellIdx = me.inv.length - 1;
        }
        const res = FRX.Engine.Actions.sellInvItem(S, sellIdx);
        st.log.push(res.msg);
        if (res && res.ok) {
          const w2 = w2f(S);
          w2.sunSoldCount = (w2.sunSoldCount || 0) + 1;
          w2.sunLastSellDay = S.day;
          st.log.push('（累计向回春堂真实售出药材 ' + w2.sunSoldCount + ' / 5 株——满 5 株并过炮炙试手后，孙药师才会谈更郑重的事）');
        } else {
          return { ok: false, noTime: true };
        }
        return { ok: true };
      }
      case 'give_bigu': {
        S.flags.giftLastDay = S.flags.giftLastDay || {};
        const gLeft = Math.max(0, 5 - (S.day - (S.flags.giftLastDay.bigu != null ? S.flags.giftLastDay.bigu : -99)));
        if (gLeft > 0) {
          st.log.push('韩立轻声道：“辟谷丸药效温和，但我这几日腹中还胀着，隔几日再吃罢。”隔 ' + gLeft + ' 日再送。（送礼冷却中，未耗去时日。）');
          return { ok: false, noTime: true };
        }
        if (Sref().removeItem(me, 'pill_bigu', 1)) {
          S.flags.giftLastDay.bigu = S.day;
          n.rel.trust = Math.min(100, n.rel.trust + 8); n.rel.affinity = Math.min(100, n.rel.affinity + 8);
          st.log.push('韩立接过那粒温热的辟谷丹看了看，指尖微微收紧，低声说了句：“谢了。”他没有多话，但你走后他把它小心收进了贴身的袋子里。');
          return { ok: true };
        }
        st.log.push('你翻了翻口袋发现辟谷丹已经吃完了，只好作罢。'); return { ok: false, noTime: true };
      }
      case 'probe_han':
        n.rel.trust = Math.max(0, n.rel.trust - 3);
        st.log.push(me.location === 'huangfeng'
          ? '韩立弯着腰继续给药苗松土，头也没抬：“我这点微末道行，在谷里垫底的份，哪比得上师兄操心劳碌。”——他答得谦逊滑溜，连自己炼气几层都不肯透个实底。'
          : '韩立眼睛都没抬，手上松土的动作稳得很：“跟你差不多，刚摸到三层门槛，进境慢得很，让兄台见笑了。”——他嘴上说得云淡风轻，可你总觉得他说得太滑溜，反而滴水不漏。');
        return { ok: true };
      case 'spar_han':
        st.log.push('韩立放下小铲，摆开一个四平八稳的架势——你在动手的一刹那，忽然注意到他的袖口极轻地动了一下，像是扣住了什么东西。你们见招拆招走了十几手，他略胜一筹便立刻停手抱拳：“承让。”分寸拿捏得让人挑不出毛病。');
        me.combatExp = (me.combatExp || 0) + 3;
        return { ok: true };
      case 'mo_deliver': {
        if (me.uid !== 'npc_hanli') return { ok: true };
        S.flags = S.flags || {};
        const cdLeft = (S.flags.moLastDeliverDay || -99) + 3 - S.day;
        if (cdLeft > 0) {
          st.log.push('墨大夫摆了摆手：“上回你交来的药材还没炮制完呢，三日之内不必再送。把心思多放些在练功上。”（交公账冷却中，剩 ' + cdLeft + ' 日。）');
          return { ok: true };
        }
        const herbs = me.inv.filter(it => it.id && it.id.indexOf('herb_') === 0 && ((it.count == null ? 1 : it.count)) > 0).sort((a, b) => (a.ageYears || 1) - (b.ageYears || 1));
        if (!herbs.length) {
          st.log.push('你摸了摸药篓，里面空空如也——最近一茬药材还没收呢。墨大夫抬了抬眼皮：“空着两手来请安，为师可不兴这套虚礼。去田里收了药再来交账。”');
          return { ok: true };
        }
        const chosen = herbs[0], ay = chosen.ageYears || 1;
        Sref().removeItem(me, chosen.id, 1);
        S.flags.moLastDeliverDay = S.day;
        FRX.Engine.Guide.note(S, 'deliver', 1);
        me.moDoubt = me.moDoubt == null ? 12 : me.moDoubt;
        if (ay >= 50) {
          const pay = Math.min(Math.round(n.silver), 14);
          n.silver -= pay; me.silver = +(me.silver + pay).toFixed(2);
          S.world.moSuspicion = Math.min(100, (S.world.moSuspicion || 20) + 5);
          n.rel.affinity = Math.min(100, (n.rel.affinity || 0) + 8);
          me.moDoubt = Math.min(100, me.moDoubt + 4);
          st.log.push('你把那株约 ' + ay + ' 年药龄的' + (FRX.Data.Items[chosen.id] || {}).name + '小心呈上。墨大夫原本懒散搭在扶手上的手一下收紧了，他拿起药材对着窗光翻来覆去看了两遍，浑浊的眼睛里爆出一团精光：“好！好成色！这样的老药，竟能在咱们谷里种出来……”他赏了你 ' + pay + ' 两银子，又笑着问你平日除了浇水还用了什么法子。你含糊说是水土好。他呵呵笑了两声，没再追问，可那道目光在你笑答时沉了一瞬。（赏银 +' + pay + ' 两；师父很欣喜，但「财不露白」的古训让你心里微微一紧——起疑 +4）');
        } else {
          const pay = Math.min(Math.round(n.silver), 6);
          n.silver -= pay; me.silver = +(me.silver + pay).toFixed(2);
          S.world.moSuspicion = Math.max(0, (S.world.moSuspicion || 20) - 4);
          n.rel.affinity = Math.min(100, (n.rel.affinity || 0) + 5);
          const pharmB4 = me.pharmacology || 20;
          me.pharmacology = Math.min(95, pharmB4 + 2);
          st.log.push('你双手把那株' + (FRX.Data.Items[chosen.id] || {}).name + '奉上，顺带说了说近日四畦药苗的水土成色。墨大夫拈须点头：“根土侍弄得还算干净，没白教你辨认药性。这 ' + pay + ' 两赏钱拿去，缺什么药引子自己添置。”（赏银 +' + pay + ' 两，药理熟练 +' + (me.pharmacology - pharmB4) + (me.pharmacology - pharmB4 === 0 ? '（已达药理上限 95）' : '') + '，师父对你的放心增加）');
          if (S.flags.moProbeBaseExp == null) { S.flags.moProbeBaseExp = me.exp || 0; S.flags.moProbeBaseLayer = me.layer || 0; }
          if (S.day - (S.flags.moLastProbeDoubtDay || -99) >= 10) {
            const gainedExp = (me.exp || 0) - (S.flags.moProbeBaseExp || 0);
            const lvUp = (me.layer || 0) > (S.flags.moProbeBaseLayer || 0);
            S.flags.moLastProbeDoubtDay = S.day;
            S.flags.moProbeBaseExp = me.exp || 0; S.flags.moProbeBaseLayer = me.layer || 0;
            if (lvUp || gainedExp >= 30) {
              me.moDoubt = Math.min(100, me.moDoubt + 8);
              st.log.push('你把赏银收进怀里正要退下，墨大夫像是随口一问：“对了，最近那《长春功》，气感可还顺？为师瞧你近来气息比上回沉实了些……”你心头一凛，答说略有长进，他摩挲茶盖的手停了停，眼里掠过一丝精光，随即又温声笑道：“有长进是好事，说明我没白教你——只是千万别贪快，师父盼着你能早日出息。”（功力进境被他看在眼里，「起疑」+8）');
            } else {
              st.log.push('你正要退下，墨大夫只多问了一句田里药苗长势与夜里睡得可好，见你日日守着药畦、神色本分，便笑着摆摆手：“行了，回去罢，功要练，觉也要睡足。”（修为进境平缓，师父未见异样，本次未涨起疑）');
            }
          }
        }
        return { ok: true };
      }
      case 'mo_check': {
        if (me.uid !== 'npc_hanli') {
          if (me.silver < 2) { st.log.push('墨大夫扫了一眼你的空袖管：“连二两诊金都凑不齐，也学人求医问道？”你只得讪讪退开。'); return { ok: true }; }
          me.silver = +(me.silver - 2).toFixed(2); n.silver += 2;
          st.log.push('墨大夫三根手指搭上你的手腕，闭眼片刻便收了回来：“气血还算旺，就是经络里没什么仙缘灵根的痕迹，是个吃江湖饭的身板。开两副补气血的方子，回去安分过日子罢。”（花去 2 两诊金。外人不传功法口诀。）');
          return { ok: true };
        }
        S.flags = S.flags || {};
        const pulseLine = (me.danZha || 0) > 50
          ? '他把脉时眉头微微一皱：“你近来是不是连服了几炉燥药？脉里火毒淤着，回去停药两日喝些清茶疏散疏散。”'
          : '他的三根枯瘦手指搭在你腕门上，冰凉而稳，眯着眼细品了半晌你的气息流转。';
        const cdLeft = (S.flags.moLastTeachDay || -99) + 12 - S.day;
        if (cdLeft > 0) {
          me.moDoubt = Math.min(100, (me.moDoubt == null ? 12 : me.moDoubt) + 2);
          st.log.push(pulseLine + '他收回手淡淡道：“上回传你的那几句行气口诀还没坐化透，贪多嚼不烂。回去把根基坐稳了再来，莫贪快。”（指点冷却中，还需约 ' + cdLeft + ' 日。你注意到他搭完脉后并没有立刻松手，而是盯着你的指尖看了片刻——起疑 +2）');
          return { ok: true };
        }
        S.flags.moLastTeachDay = S.day;
        let gainTxt = '';
        if ((me.layer || 0) > 0) {
          me.exp = (me.exp || 0) + 26;
          gainTxt = '他一句一句把一段晦涩的行气口诀掰碎了讲给你听，讲到精微处还伸指隔空点在你背心几处穴位上，帮你把滞涩的气息推顺。末了，一股暖流自尾闾升起，你丹田内息比往常凝实了不少（真元修为 +26，且未添半分丹毒！）。';
        }
        let giftTxt = '';
        if (S.day - (S.flags.moLastGiftDay || -99) >= 24) {
          S.flags.moLastGiftDay = S.day;
          if (rng().rand(S) < 0.6) {
            Sref().addItem(me, 'pill_huanglong', 1);
            giftTxt = '说完话，他又从袖里摸出一只青釉小瓷瓶递给你：“这是我用谷里老药配的黄龙丹，药性温和，最合你眼下冲关的火候。拿回去，兑着静修服下。”（获赠：黄龙丹 ×1）';
          } else {
            me.silver = +(me.silver + 4).toFixed(1); n.silver = Math.max(0, n.silver - 4);
            giftTxt = '临走时他叫住你，摸出四块碎银塞进你手心：“山高日子清苦，拿这几两银子去买双厚实的布鞋，下山赶集也方便。”（获赠零花银 +4 两）';
          }
        }
        n.rel.affinity = Math.min(100, (n.rel.affinity || 0) + 6);
        me.moDoubt = Math.min(100, (me.moDoubt == null ? 12 : me.moDoubt) + 4);
        st.log.push(
          pulseLine + '他笑了笑，眼角皱纹里透出的慈爱几乎让你放下所有戒心。',
          gainTxt + (giftTxt ? giftTxt : '他欣慰地拍拍你的肩：“好好练，你是有造化的。只是《长春功》进境到了哪一层，第一时间要来回禀为师，明白么？”'),
          '（临出廊下，你不经意回头，正撞上他还停在你背影上的目光——那双浑浊老眼里翻涌着的复杂东西，像极了一个老农在估算自家田里快熟的庄稼。你心头微微一突，那股说不上来的异样感又深了一分。「起疑」+4）'
        );
        // 体验衔接：刚搭完脉正是「耗了心神」的当下，立即按既有 15 日池规则检查温情（不改冷却/门槛/权重，0 额外耗时）
        const warmAfterCheck = tryMoWarmTrigger(S, 'open');
        if (warmAfterCheck) st.log.push(warmAfterCheck.text);
        return { ok: true };
      }
      case 'ask_jinguang': {
        const jgLeft = Math.max(0, 5 - (S.day - (S.flags.jgLastChatDay != null ? S.flags.jgLastChatDay : -99)));
        if (jgLeft > 0) { st.log.push('金光上人打了个哈欠摆摆手：“行了行了，前日那几句好听话老夫还记着呢，有话过几日再来对老夫说。”（隔 5 日方可再次有效叙话，还差 ' + jgLeft + ' 日，未耗去时日。）'); return { ok: false, noTime: true }; }
        S.flags.jgLastChatDay = S.day;
        n.rel.affinity = Math.min(100, (n.rel.affinity || 0) + 6);
        st.log.push('金光上人被你捧得捻须微笑：“算你有点眼力！仙家手段深不可测，不是我这种入门修士能全看透的——不过嘛，要是手里有张符箓、一件像样点的法器，寻常十个壮汉也近不了身。你以后若有造化去越国升仙大会，自然明白什么叫天外有天。”');
        return { ok: true };
      }
      case 'tea_listen_stage':
        if (me.silver < 0.2) { st.log.push('茶钱不够，茶博士给你倒了碗白开水：想白听的话本可不兴讲啊。'); return { ok: true }; }
        st.log.push('茶博士一拍醒木开讲：“话说越国仙门七大宗，黄枫谷里剑修多如狗，掩月宗内女仙美如画……”台上讲得热闹，台下几个佩刀汉子低声议论的却是南边黑煞教的邪性传闻。这些真真假假的话，你都默默收进了《听闻录》。');
        S.people[me.uid] && FRX.Engine.Actions.pushRumorToPlayer(S, '茶博士讲古：越国七大宗门各有镇派绝学，散修想进仙门难于登天；黑煞教近来在越国各地暗中招兵买马。', false, '青牛镇茶棚');
        return { ok: true };
      case 'smith_tips':
        me.agriSkill = me.agriSkill || 0;
        st.log.push('钱铁匠拿起一把铁莲子示范：手腕抖力要脆，不能抡臂。又指了指你随身带的毒粉：“好家伙，你还懂这个？咱们走江湖的记住一句话——先下手为强，能不拼命就不拼命。”');
        return { ok: true };
      case 'sang_rumor': {
        const w2 = w2f(S);
        const sLeft = Math.max(0, (w2.sangScaredUntil || 0) - S.day);
        if (sLeft > 0) { st.log.push('阿桑躲得远远的不肯接你的糖，看你走近就摇着头往后退。（回避中，还需 ' + sLeft + ' 日，未耗去时日。）'); return { ok: false, noTime: true }; }
        const rLeft = Math.max(0, 5 - (S.day - (w2.sangRumorDay != null ? w2.sangRumorDay : -99)));
        if (rLeft > 0) { st.log.push('阿桑舔着嘴唇上还沾着的糖渣笑道：“前儿才跟你说了半宿话呢，今儿谷里除了扫落叶啥新鲜事也没有！”（隔 5 日再聊，还需 ' + rLeft + ' 日，未耗去时日。）'); return { ok: false, noTime: true }; }
        w2.sangRumorDay = S.day;
        if (!S.flags.clueSang && me.uid === 'npc_hanli') {
          st.log.push('阿桑接过糖飞快塞进嘴里，嚼了两下忽然停了，压低声音凑到你耳边：“韩立哥哥，我跟你说个吓人的事，你可别跟别人讲……前半夜我起来撒尿，路过墨爷爷窗根底下，瞅见里头坐了个白头发老头！可我揉揉眼再看一眼，屋里就只剩墨爷爷一个人了……吓得我一连三晚没敢起夜。墨爷爷最近后屋门老关着，还不许我靠近扫走廊……”');
          S.flags.clueSang = true;
          me.moDoubt = Math.min(100, (me.moDoubt == null ? 12 : me.moDoubt) + 16);
          st.log.push('（白头发的老头？后屋除了铁奴和阿桑，从没有外客留宿……一个 11 岁孩子吓破了胆的原话，不像是编的。你把这件事悄悄压进心底——师父身上，似乎藏着许多你不知道的事。「起疑」+16。）');
          Sref().addLifeLog(S, me.uid, '阿桑吃糖时说漏嘴：前半夜起夜瞧见墨大夫屋里坐着个白头发老头，揉眼再看又没了人影。孩子吓得够呛，不像随口编排。');
        } else {
          st.log.push('阿桑含着糖含含糊糊地笑：“还能有啥新鲜事！就是昨儿扫地扫出只大蜈蚣，被我一鞋底拍死了！还有山下的货郎说集上糖葫芦涨价啦……韩立哥哥，你下回下山也给我带一串呗！”');
        }
        return { ok: true };
      }
      // ===== 第二波「故人来往与墨大夫温情」专属原子事件（先条件核验 -> 扣物扣银/耗时 -> 发奖励写手记 -> 写旗标） =====
      case 'lifei_diagnose': {
        const w2 = w2f(S), lt = w2.lifeiTrade || S.flags.lifeiTrade || { painCount: 0 };
        const ltCnt = (S.flags.lifeiTrade && S.flags.lifeiTrade.painCount) || 0;
        const canDiag = (me.pharmacology || 20) >= 22 || ltCnt >= 1;
        if (w2.lifeiDiag || me.uid !== 'npc_hanli' || !canDiag || !n) {
          st.log.push('厉飞雨笑着把袖子往下拉了拉遮住手腕：“我好得很，别总把我当病人。”（需药理 ≥22 或先替他配过至少一回止痛散，且诊断一生只细做一次，未耗去时日。）');
          return { ok: false, noTime: true };
        }
        w2.lifeiDiag = true; w2.lifeiDiagDay = S.day;
        n.rel.affinity = Math.min(100, (n.rel.affinity || 0) + 2);
        st.log.push('你不由分说拉过他手腕搭了三指，又翻看他的眼睑与指甲，问了半晌服药后几时发热、几时心口发空。厉飞雨起先还想打哈哈，听到你说出他半夜练功后脊骨如蚁噬、血气一冲头顶便眼前发黑，脸上的笑一点点收了。你沉吟片刻，缓缓吐出三个字：“……抽髓丸？”厉飞雨猛地抬头盯着你，半晌才苦笑着点头：“好家伙，连这名字都被你摸出来了……是从前托人从外面弄来的霸道药，吃下去内力涨得快，就是烧自己的底子。你配的止痛药散能压住那股刀绞的疼，这点就救了我的命。”（由搭脉辨症确定推断出「抽髓丸」，非随机解锁；一次性诊断完成，好感 +2，可继续为他配止痛药散温养缓症）');
        Sref().addLifeLog(S, me.uid, '搭脉辨症确诊厉飞雨所服霸道烈药为「抽髓丸」：以透支精血换取一时功力，止痛散只能缓痛不能断根，须慢慢温养。');
        return { ok: true, daysCost: 1 };
      }
      case 'lf_prep_money':
      case 'lf_prep_attend':
      case 'lf_prep_warn': {
        const w2 = w2f(S);
        if (me.uid !== 'npc_hanli' || !n || n.dead) { st.log.push('此刻你不便以这种方式插手厉飞雨的同门恩怨。（未耗去时日）'); return { ok: false, noTime: true }; }
        if (w2.lfConflictChoice) { st.log.push('门内那场风波你早已选定了一种相助方式，其余方式不会再重复开启——同一场患难，人情不许多头收割。（此事前因已定，不再另生枝节，未耗去时日）'); return { ok: false, noTime: true }; }
        if (!preTeaWindow(S, me) || daysUntil15(S, me) < 60) { st.log.push('如今时辰与局势已过，那场风波的时机不等人，你再想插手也插不进去了。（正史时间窗已过，未耗去时日）'); return { ok: false, noTime: true }; }
        const tenderC = tenderHerbSlots(me).reduce((s, it) => s + ((it.count == null ? 1 : it.count)), 0);
        if (key === 'lf_prep_money' && (me.silver || 0) < 5) { st.log.push('你数了数钱袋里的碎银还不够 5 两，买药的事一时办不下来，只得讪讪作罢。（成本不足未执行，未耗去时日）'); return { ok: false, noTime: true }; }
        if (key === 'lf_prep_warn' && tenderC < 1) { st.log.push('药篓里连一株 10 年以下的嫩草药都凑不出来，空口让他防身总显得单薄，只得作罢。（材料不足未执行，未耗去时日）'); return { ok: false, noTime: true }; }

        // 条件与成本全部核验通过：扣物扣银 -> 写效果 -> 写互斥旗标（时间交外层按 daysCost 推进）
        if (key === 'lf_prep_money') {
          me.silver = +(me.silver - 5).toFixed(2);
          w2.lfConflictChoice = 'money'; w2.lfPrepared = true; w2.lfConflictDay = S.day;
          n.rel.affinity = Math.min(100, (n.rel.affinity || 0) + 5); n.rel.trust = Math.min(100, (n.rel.trust || 0) + 3);
          st.log.push('你托下山采买的熟人在镇上最好的药铺买了两包上好的金疮药和一瓶跌打酒，悄悄塞给厉飞雨。他掂了掂分量笑骂你破费：“又不是什么刀山火海，门里几个刺头拌几句嘴罢了！”——可当外院那场积怨已久的冲突当真爆发、他胳膊上挨了一刀划开的口子时，那两瓶伤药正好派上了用场。他没跟你见外，涂完药只说了句：“还得是你心细。”（银钱 -5 两，好感 +5，一次性完成备药分支；正史冲突照常发生）');
          Sref().addLifeLog(S, me.uid, '门内风波前，花 5 两银替厉飞雨备了金疮药与跌打酒。冲突照旧爆发，伤药及时派上了用场。');
        } else if (key === 'lf_prep_attend') {
          const hurt = 12;
          me.hp = Math.max(10, me.hp - hurt);
          me.combatExp = (me.combatExp || 0) + 6;
          w2.lfConflictChoice = 'attend'; w2.lfAttended = true; w2.lfConflictDay = S.day;
          n.rel.affinity = Math.min(100, (n.rel.affinity || 0) + 8); n.rel.trust = Math.min(100, (n.rel.trust || 0) + 4);
          st.log.push('那两日你没回谷，直接跟在厉飞雨身边在外院与山道间走动。对方仗着人多嘴杂想给他下套时，你往他身边一站，冷眼把话头接了过去；真动起手来，你也替他挡开了一记从背后抡来的木棍，自己肋下青紫了一大块。风波到底还是按门里的规矩闹了开来，你没能让正史改道，却在他人心里落下了沉甸甸四个字——「过命交情」。厉飞雨揉着淤青咧嘴直乐：“行！往后谁再说你是个只会种地的书呆子，我第一个跟他急！”（气血 -' + hurt + '、实战心得 +6、好感 +8；耗 2 日完成陪同分支，正史冲突结果不变）');
          Sref().addLifeLog(S, me.uid, '王大胖那桩门内冲突里，亲自到场替厉飞雨压阵帮腔，替他挡了一记闷棍，落下了过命交情。');
          return { ok: true, daysCost: 2 };
        } else {
          consumeTenderHerbs(me, 1);
          w2.lfConflictChoice = 'warn'; w2.lfWarned = true; w2.lfConflictDay = S.day;
          n.rel.affinity = Math.min(100, (n.rel.affinity || 0) + 4); n.rel.trust = Math.min(100, (n.rel.trust || 0) + 2);
          st.log.push('你寻了个僻静处把话挑明，递给他一株处理干净的嫩草药，叮嘱他近来少跟人吃酒赌狠、身上备点止血散粉。厉飞雨起初笑你婆婆妈妈，后来冲突一来虽然还是照他火爆脾气闹了起来，但因提早听了你半句劝，关键时候护住了要害没吃暗亏。回头他特意拎了一壶劣酒来找你：“多亏你那一句提醒，不然非得躺着让人抬回去不可。”（消耗 10 年以下嫩草药 ×1，好感 +4，一次性完成提醒分支；正史冲突照常发生）');
          Sref().addLifeLog(S, me.uid, '提前提醒厉飞雨门内风波多留个心眼，并赠了 1 株嫩草药防身，他承这份细心。');
        }
        return { ok: true, daysCost: 1 };
      }
      case 'lifei_entrust': {
        const w2 = w2f(S);
        const d15 = daysUntil15(S, me);
        const ready = w2.lifeiDiag && w2.lfConflictChoice && (n.rel.affinity || 0) >= 40 && d15 >= 12 && d15 <= 85 && preTeaWindow(S, me);
        if (!w2.lifeiOathDone && !w2.lifeiOathDeclined && ready && n) {
          st.extra.lifeiEntrustPending = true;
          st.log.push('厉飞雨没带你去酒馆，而是拐到后山一处没人经过的干草坡上坐下，摸了半晌怀里的一枚旧铜扣。夕阳把他侧脸照得有些发暗：“韩兄弟，咱们认识这些日子，你没嫌我粗鄙，我也没拿你当外人。有件事我憋了好几年了……我这身子，这几年猛药吃得太凶，外头看着生龙活虎，里头其实像烧得太旺的炭——能烧到几时，我自己心里没底。”他顿了顿，难得没好意思看你眼睛：“我老家屋里，还有几张等着我寄钱回去吃饭、盼着我出息的嘴。我不求别的，也不敢指望谁能替我养老送终……只求你一句准话：万一哪天真有我起不来的那一日，你能不能逢年过节，替我往老家捎一句问候，让他们知道我还惦记着他们？”');
          st.log.push('（厉飞雨把一枚磨得发亮的旧铜扣轻轻放在你们中间的石头上——这是他身上唯一的念想。他没有把话说成买卖，也没有拿兄弟情分逼你立誓。应下还是坦言相告，你慢慢想清楚再开口。）');
          return { ok: true, daysCost: 1 };
        }
        st.log.push('厉飞雨哈哈一笑拍了拍你的肩：“男子汉大丈夫，哪来那么多放不下的愁事？快别说这些软话！”（眼下还不到他肯把最重的话说出口的时分，或这一页已经翻过；未耗去时日。）');
        return { ok: false, noTime: true };
      }
      case 'lifei_oath_yes':
      case 'lifei_oath_no': {
        const w2 = w2f(S);
        if (!w2 || w2.lifeiOathDone || w2.lifeiOathDeclined) { st.log.push('香火旧约之事你们已经当面把话说定，心意已明，不必再反反复复。（一次性抉择已锁定，未耗去时日）'); return { ok: false, noTime: true }; }
        if (!st.extra || !st.extra.lifeiEntrustPending) { st.log.push('他还没有把那句托付说出口，你自然也不必先接什么重诺。（未进入托付对话，未耗去时日）'); return { ok: false, noTime: true }; }
        st.extra.lifeiEntrustPending = false;
        if (key === 'lifei_oath_yes') {
          w2.lifeiOathDone = S.day;
          me.promises = me.promises || [];
          const oathText = '厉氏香火旧约：应厉飞雨之托，若他有不测，逢年过节替他家中留一份香火挂念、捎一句他没忘了家里的问候（随身信物：他留给你的那枚磨亮的旧铜扣）';
          if (!me.promises.some(x => x.text === oathText)) me.promises.push({ text: oathText, day: S.day, kind: 'promise', done: false });
          n.rel.trust = Math.min(100, (n.rel.trust || 0) + 15);
          st.log.push('你把那枚磨亮的旧铜扣收进掌心握紧，认真看着他点了点头：“你这句话，我应下了。只要我人还在，逢年过节，绝不短了你家里的挂念。”厉飞雨怔怔看了你两秒，忽然别过头去抹了一把脸，再转回来时又是那个咧嘴笑骂的糙汉子，只有眼圈是红的：“……好！有你这句话，我厉飞雨这辈子值了！”（已写入「信物与承诺」心誓：厉氏香火旧约，待他日世界时钟与正史走到相应关头由你亲手了却，不自动完成；信任 +15）');
          Sref().addLifeLog(S, me.uid, '郑重应下厉飞雨的「厉氏香火旧约」，收好他磨亮的旧铜扣。他在意的不只是家里几口人吃饭，是这世上还有人记得他活过一场。');
          return { ok: true, noExtraTime: true, costNote: '旧铜扣已贴身收好，香火旧约记入信物与承诺（当夜长谈不再另扣时日）' };
        } else {
          w2.lifeiOathDeclined = S.day;
          st.log.push('你沉默片刻，还是把那枚铜扣推回了他手心里，摇了摇头：“飞雨兄，不是我不念情分。咱们如今都是把脑袋拴在裤腰带上过活的人，我不知自己明天能不能睁眼，不能拿一句好听的空誓哄你安心。”厉飞雨捏着铜扣愣了半晌，忽然仰头大笑起来，笑声里先是苦涩，后来倒真有几分痛快：“哈哈……说得对！是我魔怔了，净想些没出息的！你说得对，先把眼下的日子过明白才是真的！”他把铜扣重新揣回胸口，拍着你的肩，眼神比先前更坦荡了。（坦诚相告未立空誓，不落心誓条目、不改信任好感数值；此页已由你亲手翻过，不会反复重问）');
          Sref().addLifeLog(S, me.uid, '厉飞雨酒后提起身后香火牵挂，我没有拿空誓哄他，直言各自命途难测。他愣过笑过，反而更坦然了。');
          return { ok: true, noExtraTime: true, costNote: '兄弟间把话说开了，未立空誓也不另耗时日' };
        }
      }
      case 'sun_paozhi': {
        const w2 = w2f(S);
        const sold = w2.sunSoldCount || 0, pharm = me.pharmacology || 20;
        const tenderC = tenderHerbSlots(me).reduce((s, it) => s + ((it.count == null ? 1 : it.count)), 0);
        if (w2.sunPaozhiDone || sold < 5 || pharm < 25 || tenderC < 2) {
          st.log.push('孙药师摆摆手笑道：“炮炙功夫得一步一个脚印，先把药材的来路看明白、药性认扎实了，再动我这杆老秤。”（需尚未通过试手、真实售出药材累计 ≥5 株、药理 ≥25，且备足 2 株 10 年以下嫩草药，未耗去时日。）');
          return { ok: false, noTime: true };
        }
        if (!consumeTenderHerbs(me, 2)) { st.log.push('你药篓里的嫩草药不够两株，试手只能改日再约。（未耗去时日）'); return { ok: false, noTime: true }; }
        w2.sunPaozhiDone = S.day;
        me.pharmacology = Math.min(70, (me.pharmacology || 20) + 2);
        st.log.push('回春堂后院里，你按当日所学的火候亲手切晒捣筛：文火去燥、武火收性，每一步都不敢抢急。孙药师背着手在旁边看了整整一个时辰，中途只皱过两次眉，末了伸手捻起你烘好的药末看了看断面色泽，才缓缓点头：“火头还偏急了一线，但知道收得住——比镇上那些只知道按方子抓药的掌柜强。你这些日子送来的药，药性我每一批都试过，是真用了心思伺候出来的。”（炮炙试手合格：药理 +2（现 ' + me.pharmacology + '），无好感数值奖励；老人还要再看你几日手底功夫，才肯谈更郑重的事）');
        Sref().addLifeLog(S, me.uid, '在回春堂当面过了孙药师的炮炙火候试手，老人说我懂得收火，是块踏实学医的料子。');
        return { ok: true, daysCost: 1 };
      }
      case 'sun_give_notes': {
        const w2 = w2f(S);
        const pharm = me.pharmacology || 20;
        const sincePz = w2.sunPaozhiDone ? (S.day - w2.sunPaozhiDone) : -1;
        const bookInNpcIdx = n && Array.isArray(n.inv) ? n.inv.findIndex(it => it.id === 'book_sun_notes' && ((it.count == null ? 1 : it.count)) > 0) : -1;
        // 全局唯一性四重校验：全局发放旗标 / 玩家背包已有 / 玩家已研读记录 / 孙药师库存确有实物，任一不符绝不发放
        const alreadyAnywhere = !!S.flags.bookSunNotesGranted || w2.sunNotesDone != null || Sref().countItem(me, 'book_sun_notes') > 0 || (me.alchNotesBonus || 0) >= 0.08 || bookInNpcIdx < 0;
        if (alreadyAnywhere || !w2.sunPaozhiDone || sincePz < 3 || pharm < 30 || me.uid !== S.playerUid) {
          st.log.push('孙药师扶了扶老花镜：“书是死物，手上的功夫才是活的。你先把炮炙的路子走正了、再踏踏实实做几天给我看。”（赠书条件未齐或《炮炙札记》已发出过，绝不重复发放；未耗去时日。）');
          return { ok: false, noTime: true };
        }
        // 原子发放：扣孙药师库存实物 1 本 -> 入玩家包 -> 落全局唯一旗标 -> 写手记与对话（绝不半完成）
        n.inv[bookInNpcIdx].count = (n.inv[bookInNpcIdx].count || 1) - 1;
        if (n.inv[bookInNpcIdx].count <= 0) n.inv.splice(bookInNpcIdx, 1);
        Sref().addItem(me, 'book_sun_notes', 1);
        S.flags.bookSunNotesGranted = true;
        w2.sunNotesDone = S.day;
        st.log.push('你正帮他码着药斗里的陈皮，孙药师忽然停了手，从柜台底下锁着的樟木箱里捧出一个蓝布包。布包一层层打开，里面是一本边角都起了毛、写满密密麻麻小楷批注的旧册子。“《炮炙札记》……”他用指腹摩挲着封面，眼神很静，“这不是铺子里卖的成书，是我这三十年，看废了多少炉药、治错过多少回病症，一笔一笔给自己记下的糊涂账和改过的心得。原先我本想让它跟着我进棺材的。”他把蓝布包郑重放进你两手心里，抬头看着你：“可你这些日子的药，我一批批验过；试手那天我也看了，你是真拿草木当命看的人。这本册子给你，不为讨好谁，只因为我信你往后会用得着它救人——拿回去好好读，别糟蹋了。”（获赠唯一手批册：孙药师手批《炮炙札记》×1，可在「修炼/药典研读」处花 6 日静心研读一次）');
        Sref().addLifeLog(S, me.uid, '孙药师在柜台后郑重把蓝布包着的《炮炙札记》交到我手上——那是他三十年废炉与试药攒下的心血，不是货架上买来的东西。');
        return { ok: true, daysCost: 1 };
      }
      case 'mo_warm_sit': {
        const w2 = w2f(S);
        const sitLeft = Math.max(0, 3 - (S.day - (w2.moWarmSitDay != null ? w2.moWarmSitDay : -99)));
        if (me.uid !== 'npc_hanli' || !n || n.dead || !preTeaWindow(S, me) || sitLeft > 0) {
          st.log.push('墨大夫这会儿正低头看着医案，头也没抬地嗯了一声：“坐罢。”可你总觉得他心思不在屋里，坐了片刻无话便起身告辞了。（或距上次陪伴未满 3 日，未耗去时日）');
          return { ok: false, noTime: true };
        }
        w2.moWarmSitDay = S.day;
        const warm = tryMoWarmTrigger(S, 'sit') || tryMoWarmTrigger(S, 'leave');
        if (warm) {
          st.log.push(warm.text);
          st.log.push('（这一段师徒相处的温情已记进你的此生手记——没有任何赏赐银钱或功法数值，只是往后的年月里想起来，心里还会暖一下。）');
          return { ok: true, daysCost: 1 };
        }
        const plains = [
          '墨大夫戴着老花镜坐在窗下翻一本发黄的医书，半晌翻一页。你没找话题，他也没开口，只有药罐子在炭炉上咕嘟咕嘟响。坐了一个多时辰，你看天色不早，起身替他添了两块炭便悄悄带门出去了。',
          '他蹲在药柜前一把一把地整理药材标签，嫌字写得看不清的便拿笔重写。你替他扶着高处的梯凳，两人有一搭没一搭说了句今年的雨水，其余时候都是柜子抽屉开合的木轴声。走的时候，他顺口说了句“慢点下台阶”。',
          '墨大夫靠在竹椅里闭目养神，手里转着两颗磨得光滑的核桃，咔哒咔哒地响。你在旁边石凳上坐下陪他歇了会儿，直到日影斜过窗棂才起身离开。他像是睡着了，又像是醒着，只在你推门时眼睫动了一下。',
          '后屋的晒药场上新收了几匾陈皮，他让你帮忙抬了一张桌子到廊下，自己坐下慢慢挑拣里面的碎梗。你们各忙各的，谁也没提功法，也没提山门外的事。平平常常一个下午就这么过去了。'
        ];
        w2.moWarmPlainCount = (w2.moWarmPlainCount || 0) + 1;
        st.log.push(plains[(w2.moWarmPlainCount - 1) % plains.length]);
        st.log.push('（师父只是忙他自己的事，你也只是安静陪着——本次平凡日常未改变好感、银钱、修为、属性或「起疑」，也未写入手记凑数。）');
        return { ok: true, daysCost: 1 };
      }
      case 'sang_teach_char': {
        const w2 = w2f(S);
        const sLeft = Math.max(0, (w2.sangScaredUntil || 0) - S.day);
        const tLeft = Math.max(0, 20 - (S.day - (w2.sangTeachDay != null ? w2.sangTeachDay : -99)));
        if (sLeft > 0 || tLeft > 0) {
          st.log.push(sLeft > 0 ? '阿桑还躲着你，见你要叫他便转身跑了，根本不敢过来认字。（回避中，未耗去时日。）' : '阿桑正蹲在地上描你上回教的那两个字，描得满脸都是土。你让他先把这个写利索了再来学新的。（还需 ' + tLeft + ' 日，未耗去时日。）');
          return { ok: false, noTime: true };
        }
        w2.sangTeachDay = S.day;
        w2.sangTeachCount = (w2.sangTeachCount || 0) + 1;
        const c = w2.sangTeachCount;
        const gotPaperThisTime = (c === 5 && !w2.sangPaperGiven);
        if (gotPaperThisTime) {
          w2.sangPaperGiven = true; w2.sangPaperDay = S.day;
          st.log.push('你在地上教他写完「回家」两个字，阿桑忽然想起什么，从怀里掏了半天掏出一张折了四折、皱巴巴的草纸，献宝似的递给你：“韩立哥哥，这是我自己昨晚在灶膛借火光描的！你看我写得好不好？”');
          st.log.push('草纸上一半是歪歪扭扭反复练坏了的「韩立哥哥」，另一半是他自己用炭条描的小字，笔画东倒西歪：\n「昨夜后屋的灯一直亮着，我起床时鸡都叫了。」\n「井台边有些黑灰，早上扫了好久也没扫干净。」');
          st.log.push('（他指着上面说那个「灯」字右边太黑是因为灶膛火光晃了一下，又笑嘻嘻问你哪个字写得最漂亮——他只是在记自己的事，根本不知道这些字凑在一起意味着什么。你把这张草纸还给了他，纸上的几句话却留在了你心里。）');
          Sref().addLifeLog(S, me.uid, '阿桑掏出他描字用的草纸给我看，上面孩子气地写着：昨夜后屋灯一直亮到鸡叫、井台边有早上扫了好久没扫干净的黑灰。他只是记事，我却看得心里发沉。');
        } else {
          const teachTexts = [
            '你捡了根顺手的细树枝，在晒药场边的软泥地上写下「桑」字。阿桑睁圆了眼睛蹲在你旁边：“这个是‘桑’？树上结桑果的那个桑？”他抢过树枝在旁边学着画了一个，横竖歪歪斜斜像三根劈柴，你自己忍不住笑，他也跟着嘿嘿傻乐，非让你拉着他的手把第一笔又描了一遍。',
            '这回你教他写「草」和「药」。阿桑一拍大腿：“原来苦参、紫菀前面那个草字头就是这么写的！我还当它们没有字呢！”他拿树枝在地上把这两个字写了十几遍，最后跑回屋抓了把干草回来摆在字旁边，对照着看了半天才满意。',
            '你蘸着水在青石板上教他写你的名字——「韩立哥哥」四个字。前三个他还写得有模有样，轮到「哥」字笔画太多，他画了三个圈气得直挠头：“这个字怎么跟个锅似的！”你手把手带他拆开笔画写，写完他把水渍上的手在裤子上蹭干净，咧嘴笑出一口小米牙。',
            '你教了他「平安」两个字。阿桑把这两个字抄在自己袖口里衬的布上，小声说：“我娘送我上山的时候就说，不求当大官发横财，平平安安就好。”他写完拿袖口蹭了蹭鼻子，抬起头冲你笑，眼睛亮得像溪水。'
          ];
          let txt = c <= 4 ? teachTexts[c - 1] : (['今儿教他写「吃饭」和「睡觉」两个词，他说这两个他最喜欢，不用人教也想天天做到。', '你又教他写「长大」两个字。阿桑歪着头问：“韩立哥哥，长大是不是就不用扫地了？”你说长大了也有长大的活计，他似懂非懂地点点头。', '阿桑拿炭条在废纸上默写你教过的字，写错一个就吐一下舌头自己划掉，写完一张仰着小脸等你夸他。'][(c - 5) % 3]);
          if (w2.sangAskDone === 'deep' && !w2.sangRecoveredOnce) {
            w2.sangRecoveredOnce = true;
            txt += '（他凑过来拉你的袖子，好像那天的惊吓从没发生过——小孩子的心像雨后的山泥，日头一晒表面就干了大半。他没有解释那几日为什么怕你，只是又肯挨着你认字了。）';
          }
          st.log.push(txt + '（阿桑掰着手指头数了数，这已经是你第 ' + c + ' 回坐下来教他认字了。）');
          Sref().addLifeLog(S, me.uid, '又在泥地上教阿桑认了几回字（第 ' + c + ' 回），小孩儿认得认真，笑得也干净。');
        }
        return { ok: true, daysCost: 1 };
      }
      case 'sang_peek_afraid': {
        st.log.push('你绕开几步，在廊柱后远远看了一眼：阿桑正拿着比他身量还高的扫帚，慢吞吞扫着晒药场边的落叶。他像是感觉到了什么，回头望了一眼——瞧见你的衣角，手微微一抖，抱起扫帚低着头从另一边小跑着躲开了。你没有追上去。');
        return { ok: true, noTime: true };
      }
      case 'sang_ask_deep':
      case 'sang_ask_gently': {
        const w2 = w2f(S);
        const sLeft = Math.max(0, (w2.sangScaredUntil || 0) - S.day);
        if (w2.sangAskDone || !w2.sangPaperGiven || sLeft > 0) {
          st.log.push(sLeft > 0 ? '阿桑还在躲着你，根本不肯过来听你说这些。（回避中，未耗去时日）' : '关于草纸那几句话该怎么接，你早已在那天做了选择。孩子已经放下了或已经怕过一回，不能再拿同一页纸翻来覆去地试探。（一次性抉择，未耗去时日）');
          return { ok: false, noTime: true };
        }
        if (key === 'sang_ask_deep') {
          w2.sangAskDone = 'deep';
          w2.sangScaredUntil = S.day + 6; // 含本次追问耗去的 1 日在内共 5 日：外层推进 1 日后，玩家视角剩余回避恰好为满 5 个世界日
          w2.asangScaredAfterQuestion = true;
          if (me.uid === 'npc_hanli') me.moDoubt = Math.min(100, (me.moDoubt == null ? 12 : me.moDoubt) + 8);
          st.log.push('你没接他嬉笑的话茬，蹲下身平视着他，声音压得很低：“阿桑，跟哥哥说实话。那天夜里鸡叫之前，你在后屋窗下除了灯还听见什么了？井台边的黑灰，是烧纸剩下的，还是倒出来的药渣？”阿桑脸上的笑一点点僵住了。你目光太紧，他下意识往后缩了两步，手指头死死绞着衣角，小脸白得没一点血色：“我、我不知道……就是起风，把门吹得响……我真没看见什么，韩立哥哥，你别问了，我怕……”他说着眼圈就红了，把草纸往怀里一塞，推了你一下便头也不回地跑出了院子。（「起疑」+' + (me.uid === 'npc_hanli' ? 8 : 0) + '，一次性触发；阿桑被吓着了，未来 5 个世界日会躲着你——这 5 日里反复找他也不会得到新线索、物品或额外疑心，也绝不会延长或缩短这段回避）');
          Sref().addLifeLog(S, me.uid, '拿着阿桑的草纸追问他那晚还听见看见了什么，把孩子吓坏了一头扎进院子跑了。我的「起疑」重了一分（+8），可看着他发抖的背影，心里并不痛快。');
        } else {
          w2.sangAskDone = 'gentle';
          st.log.push('你看着那几行歪歪扭扭的小字，伸手揉了揉阿桑的脑袋，把草纸细心折好放回他掌心：“写得很好，‘韩立哥哥’四个字比上回端正多了。往后再有什么想写下来的，慢慢写给哥哥看就行。”阿桑长长松了口气，嘿嘿笑着把草纸宝贝似的揣回怀里，拉着你的衣角非要你再看他写一遍「平安」。（你选择护住孩子的分寸：不加「起疑」、不索取额外情报；与追根问底互斥，此生锁定为温和收场）');
          Sref().addLifeLog(S, me.uid, '阿桑给我看他的草纸，我只夸了他字写得端正，没拿那几句童言去吓他追问。他只是个 11 岁的娃儿，该有个安稳的童年。');
        }
        return { ok: true, daysCost: 1 };
      }
      case 'ask_work': {
        S.flags.npcWorkLast = S.flags.npcWorkLast || {};
        const wKey = n ? n.uid : ('folk:' + fid);
        const wLeft = Math.max(0, 8 - (S.day - (S.flags.npcWorkLast[wKey] != null ? S.flags.npcWorkLast[wKey] : -99)));
        if (wLeft > 0) {
          st.log.push((n ? n.name : '对方') + '摊手笑道：“上回你帮的那批活还没出新的，哪有天天有杂活派给你的道理？过 ' + wLeft + ' 日再来看看吧。”（未耗时日）');
          return { ok: false, noTime: true };
        }
        S.flags.npcWorkLast[wKey] = S.day;
        let pay = n && n.uid === 'npc_mo' ? rng().int(S, 3, 5) : rng().int(S, 4, 6);
        let paidFromNpc = false;
        if (n && typeof n.silver === 'number') {
          pay = Math.min(Math.max(0, Math.floor(n.silver * 10) / 10), pay);
          n.silver = +(n.silver - pay).toFixed(2);
          paidFromNpc = true;
        }
        me.silver = +(me.silver + pay).toFixed(1);
        let affNote = '';
        if (n) {
          S.flags.workAffDay = S.flags.workAffDay || {};
          if ((S.day - (S.flags.workAffDay[wKey] != null ? S.flags.workAffDay[wKey] : -99)) >= 30) {
            S.flags.workAffDay[wKey] = S.day;
            n.rel.affinity = Math.min(100, n.rel.affinity + 2);
            affNote = '（他觉得你手脚勤快踏实，好感微增 +2）';
          }
        }
        const storyLine = (n && n.uid === 'npc_mo')
          ? `你在后屋晒药场忙活了两整天：清早把受潮的药匾翻了个遍，晌午蹲在碾药坊过筛分拣陈货，直到掌灯才歇下。墨大夫验了验成色还算满意，从柜上账房支了 ${pay} 两碎银给你作辛苦钱（师父柜上账银实支，绝不凭空变钱）。`
          : `你替${n ? n.name : '主家'}实打实忙活了两天：跑腿送货、搬运分拣、擦桌守灶，累得腰酸背痛，歇脚时对方按规矩结给你 ${pay} 两辛苦钱${paidFromNpc ? '（从对方私囊中实数支出）' : ''}。`;
        st.log.push(storyLine + affNote + '（此主顾 8 日内不再有同类零工份额）');
        return { ok: true, daysCost: 2 };
      }
    }
    return { ok: false, msg: '没有这一反应。' };
  }

  function moBirthEnd(S) { const m = S.people.npc_mo; return m.birthDay + m.lifespanYears * 365; }

  FRX.Stages.LifeNpc = { availableNpcsAt, openDialogue, dialogueView, dialogueChoose };
})(typeof globalThis !== 'undefined' ? globalThis : this);
