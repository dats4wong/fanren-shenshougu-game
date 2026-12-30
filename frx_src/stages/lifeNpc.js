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
      // 韩立、厉飞雨、金光等不在特定固定位置标签上时按 location 判定（韩立生活范围：神手谷/七玄门一带）
      let nloc = n.location || 'shenshou';
      if (uid === 'npc_hanli' && (nloc === 'shenshou' || nloc === 'caimen')) {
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
      title = f.name; sub = f.role; portrait = null; opening = f.open || '“来啦？坐。这几天附近风言风语不少，你有什么话想问，咱们边喝茶边说。”';
    }

    const st = { type: 'dialogue', title: title + ' · 登门照面', art: opts.art || sceneArtForNode(p.location), npcUid: target ? target.uid : null, folkId: target ? null : uid, portraitKey: portrait, sub, log: Array.isArray(opening) ? opening.slice() : [opening], extra: {}, costNote: '' };
    S.stage = st;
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
        const md = me.moDoubt || 0;
        return [
          '墨大夫坐在廊下的竹椅上晒着太阳，手边一只紫砂药壶冒着袅袅热气。他抬眼看见你，灰败的老脸上先挤出几分笑意——你十岁进谷，是他亲手把你从外门杂役里挑出来的，教你认字、传你医术与《长春功》，这四年半的衣食恩情，你都记在心里。',
          aff >= 30
            ? '“来了？药田那边可还顺当？”他拍了拍身旁的石凳，示意你坐近些，“人老了，别的都不操心，就惦记你们几个的药性和功法有没有长进。来，跟为师说说这几日的功课。”'
            : '“嗯，知道来后屋看为师，算你有心。”他把紫砂药壶往你那边推了推，“坐罢。药田里的草苗和身上的功法，哪一样都不能荒了——为师这都是为你好。”'
        ].concat(md >= 35 ? ['只是他笑得越和气，你不知怎么，越想起那天半夜路过他窗下时，他压低了声音念的那半句没头没尾的话……你摇了摇头，把这荒唐念头压了下去。'] : [])
          .concat((S.flags.moLastDeliverDay != null && S.day - S.flags.moLastDeliverDay <= 12 && S.day - (S.flags.moLastDeliverDay || -99) >= 0)
            ? ['“前日你交上来的那几味药材，成色倒比往年齐整。”他像是忽然记起，用壶盖轻轻点了点桌面，“园子里的土，你近来都是怎么伺候的？……罢了，年轻人有自己的巧法子，为师不问，只别累坏了身子。”']
            : []);
      }
      case 'npc_hanli':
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
    let total = slots.reduce((s, it) => s + (it.count || 1), 0);
    if (total < need) return false;
    let rem = need;
    for (const it of slots) {
      if (rem <= 0) break;
      const take = Math.min(it.count || 1, rem);
      it.count = (it.count || 1) - take;
      rem -= take;
      if (it.count <= 0) { const idx = me.inv.indexOf(it); if (idx >= 0) me.inv.splice(idx, 1); }
    }
    return true;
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
      // 因人而异的个性化交换，而不是三键服务模板！
      if (n.uid === 'npc_lifeiyu') {
        if (invHas('pill_jinsui')) acts.push({ key: 'give_jinsui', label: '取出两粒【金髓丸】递给他：“我看你近来气血亏空，这药补身子最猛。”', sub: '金髓丸对武人是大补！厉飞雨承你大情（消耗 2 粒）' });
        const spLeft = Math.max(0, 4 - (S.day - (S.flags.lifeiLastSparDay != null ? S.flags.lifeiLastSparDay : -99)));
        const hpSoftCap = 120 + (me.layer || 0) * 20;
        acts.push({ key: 'spar', disabled: spLeft > 0, label: spLeft > 0 ? `刚与厉飞雨切磋完，正在养伤（还需静候 ${spLeft} 日）` : '跟他讨教几招近身搏击与刀法（每 4 日可切磋一回）', sub: spLeft > 0 ? `切磋留下的筋骨伤还没养利索，剩 ${spLeft} 日再切磋——可先打坐修炼或打理药田` : ('彼此切磋锤炼实战身手：4 日一回（当前气血上限 ' + me.maxHp + '，切磋锤炼软顶 ' + hpSoftCap + '，超顶后只涨实战心得；好感每 10 日首次切磋 +3）') });
        if (S.people.npc_lifeiyu.chongwan || n.hp < n.maxHp * 0.75) acts.push({ key: 'heal_lifei', label: '主动替他搭脉推拿调理气血', sub: '缓其猛药暗伤之症而非立断病根：恢复部分气血，不回满、不清除药毒根源（抽髓暗伤需长久温养）' });
        // 原著第 33~35 章：止痛散换七绝堂武艺与《眨眼剑法》偷谱
        const lt = S.flags.lifeiTrade || { pillStock: 0 };
        const mLv = (k) => (FRX.Engine.Martial ? FRX.Engine.Martial.skillLv(me, k) : 0);
        const painLeft = Math.max(0, 5 - (S.day - (S.flags.lifeiLastPainDay != null ? S.flags.lifeiLastPainDay : -99)));
        const tenderCnt = tenderHerbSlots(me).reduce((s, it) => s + (it.count || 1), 0);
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
      } else if (n.uid === 'npc_sun') {
        const agLeft = Math.max(0, 30 - (S.day - (S.flags.sunAgriLastDay != null ? S.flags.sunAgriLastDay : -99)));
        const agCapNote = (me.agriSkill || 20) >= 70 ? '他的理论心得你已尽数吃透（农事已达请教上限 70），再往深里精须靠自己在药田亲手收获磨炼' : '隔 30 日请教一回得长者真传（求学问道前期精进快，农事最高可请教至 70，之后靠下田收获至 100）';
        acts.push({ key: 'ask_agri', disabled: agLeft > 0, label: agLeft > 0 ? `孙药师本月该讲的农事已倾囊相授（还需静候 ${agLeft} 日）` : '向他请教常见药草的栽种习性，请他指点配肥', sub: agLeft > 0 ? `本月心得已学完，需再过 ${agLeft} 日整理消化——可先回药田亲手栽种收获练手` : agCapNote });
        acts.push({ key: 'buy_seed_here', disabled: (me.silver || 0) < 2.5, label: '在他柜台订两包常用普通草种（送一包青根种子）', sub: (me.silver || 0) >= 2.5 ? '花 2.5 两银子，治凡病与练手炼丹都够用' : '需 2.5 两银钱，你现有 ' + ((me.silver || 0).toFixed(1)) + ' 两，还差一点才够买种' });
        if (invHas('herb_sanwu') || invHas('herb_huanglong')) acts.push({ key: 'sell_herb_sun', label: '把手里的一把药材折价卖给回春堂', sub: '按品相与药龄结算，省去跑去药铺柜台的时间' });
      } else if (n.uid === 'npc_hanli') {
        if (invHas('pill_bigu')) acts.push({ key: 'give_bigu', label: '递给他一包辟谷丹：“看你总熬夜侍弄药田，垫垫肚子。”', sub: '修仙者也吃凡间辟谷丸？这小人情让他对你卸下一点防备（消耗 1 粒）' });
        acts.push({ key: 'probe_han', label: '话里话外试探他《长春功》练到了第几层', sub: '韩立嘴极严，想套出他的真实底牌几乎不可能，还可能惹他起疑' });
        if (me.layer >= 2) acts.push({ key: 'spar_han', label: '邀他过两招印证修炼心得', sub: '看他敢不敢接招——或者他有没有别的防身本事' });
      } else if (n.uid === 'npc_mo') {
        const herbCount = me.inv.filter(it => it.id && it.id.indexOf('herb_') === 0).reduce((s, it) => s + (it.count || 1), 0);
        const dLeft = Math.max(0, (S.flags.moLastDeliverDay != null ? S.flags.moLastDeliverDay : -99) + 3 - S.day);
        const pLeft = Math.max(0, (S.flags.moLastTeachDay != null ? S.flags.moLastTeachDay : -99) + 12 - S.day);
        if (me.uid === 'npc_hanli') {
          acts.push({ key: 'mo_deliver', disabled: dLeft > 0 || herbCount === 0, label: `把近日收好的药材挑出一株，呈给师父交百草园公账（药篓存药 ${herbCount} 株）`, sub: dLeft > 0 ? `每 3 日收下一批 · 还需静候 ${dLeft} 日再呈` : (herbCount === 0 ? '药篓空空无药可交 · 可先点下方「顺路去百草园」收一茬药草' : '交寻常药材换 6 两赏钱与师父放心（优先挑年份低的交，好药留着自己用）') });
          acts.push({ key: 'mo_check', disabled: pLeft > 0, label: pLeft > 0 ? `恭请师父搭脉考校功课（还需静候 ${pLeft} 日）` : '恭请师父搭脉考校功课，求他老人家指点行气诀窍', sub: '师父授徒不要钱：指点口诀得内息精进（隔 12 日可再请），遇他心情好还赏丹药零花' });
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
        acts.push({ key: 'sang_rumor', label: '塞给阿桑一颗糖，问他最近墨大夫或后山有什么动静', sub: '小孩嘴快，知道的密事未必少（韩立线听后可留意蹊跷处）' });
      } else {
        acts.push({ key: 'buy_seed_here', disabled: (me.silver || 0) < 2.5, label: '买两包普通草种备着（花 2.5 两）', sub: (me.silver || 0) >= 2.5 ? '种田养家总是用得上的' : '需 2.5 两银钱，现有 ' + ((me.silver || 0).toFixed(1)) + ' 两不够买种' });
      }
    }
    acts.push({ key: 'bye', label: '拱手告辞：“改日再来看你。”', sub: '转身离开回到日常（告辞离开不推进时日）' });

    return {
      title: st.title, art: st.art, npcUid: n ? n.uid : null, portraitKey: st.portraitKey,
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
    const herbBefore = me.inv.filter(it => it.id && it.id.indexOf('herb_') === 0).reduce((s, it) => s + (it.count || 1), 0);
    const dLeftBefore = Math.max(0, (S.flags.moLastDeliverDay != null ? S.flags.moLastDeliverDay : -99) + 3 - S.day);
    const pLeftBefore = Math.max(0, (S.flags.moLastTeachDay != null ? S.flags.moLastTeachDay : -99) + 12 - S.day);
    const isHanMo = key && st.npcUid === 'npc_mo' && me.uid === 'npc_hanli';
    const noTime = (key === 'mo_deliver' && isHanMo && (herbBefore === 0 || dLeftBefore > 0))
      || (key === 'mo_check' && isHanMo && pLeftBefore > 0);
    const r = dialogueChooseInner(S, key);
    if (noTime || (r && r.noTime)) {
      st.costNote = '此番情形未办成实事，没有耗去时日';
      st.log = st.log.filter(x => typeof x !== 'string' || x.indexOf('（登门叙话耗去一日') !== 0);
    } else {
      const days = (r && r.daysCost) ? r.daysCost : 1;
      Clock().advanceDays(S, days, {});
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
            npc_jinguang: '金光上人一提起七派就口沫横飞：“哼，当年要不是小爷不肯给那些仙门长老当狗，早就进了黄枫谷修仙了！我这金光砖符宝，可是……咳咳，总之，一般凡铁近不了我的身！”'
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
            folk_tong: '药童阿桑嚼着草根含含糊糊地说：“墨爷爷最近可凶啦！老是在后屋关着门不出来，还叫我们半夜去山神庙取黑乎乎的草根……韩立哥哥好像也很怕他。”'
          };
          st.log.push(folkLines[fid] || '你跟他有一搭没一搭聊了半晌庄稼和年景。');
        }
        return { ok: true };
      }
      case 'give_jinsui':
        if (Sref().removeItem(me, 'pill_jinsui', 2)) {
          n.rel.affinity = Math.min(100, (n.rel.affinity || 0) + 22);
          n.rel.trust = Math.min(100, (n.rel.trust || 0) + 12);
          n.hp = n.maxHp; n._jinGain = true;
          st.log.push('厉飞雨接过那两颗色泽温润的丹丸，先是一愣，闻了闻顿时倒吸一口凉气：“好霸道的药力！兄弟，这……这怎么好意思！”他当场服下一粒，脸上血色肉眼可见地红润起来。他重重拍着你的肩膀：“从今往后，七玄门里谁跟你过不去，先问问我厉飞雨手里的刀！”');
          return { ok: true };
        }
        st.log.push('你摸遍袖口也没凑出两粒金髓丸，只得讪讪作罢。'); return { ok: true };
      case 'spar': {
        const spLeft = Math.max(0, 4 - (S.day - (S.flags.lifeiLastSparDay != null ? S.flags.lifeiLastSparDay : -99)));
        if (spLeft > 0) {
          st.log.push('厉飞雨按着你肩头笑骂：“前几日才拆完招，筋骨伤还没养好就找上门？磨刀也得分磨石歇一歇！隔 ' + spLeft + ' 日再来。”（切磋冷却中，未耗去时日。）');
          return { ok: false, noTime: true };
        }
        S.flags.lifeiLastSparDay = S.day;
        const hurt = rng().int(S, 8, 22);
        me.hp = Math.max(15, me.hp - hurt);
        const hpCap = 120 + (me.layer || 0) * 20;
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
      case 'sell_herb_sun':
        for (let i = me.inv.length - 1; i >= 0; i--) {
          if (me.inv[i].id.startsWith('herb_')) {
            const res = FRX.Engine.Actions.sellInvItem(S, i);
            st.log.push(res.msg); break;
          }
        }
        return { ok: true };
      case 'give_bigu':
        if (Sref().removeItem(me, 'pill_bigu', 1)) {
          n.rel.trust = Math.min(100, n.rel.trust + 8); n.rel.affinity = Math.min(100, n.rel.affinity + 8);
          st.log.push('韩立接过那粒温热的辟谷丹看了看，指尖微微收紧，低声说了句：“谢了。”他没有多话，但你走后他把它小心收进了贴身的袋子里。');
          return { ok: true };
        }
        st.log.push('你翻了翻口袋发现辟谷丹已经吃完了，只好作罢。'); return { ok: true };
      case 'probe_han':
        n.rel.trust = Math.max(0, n.rel.trust - 3);
        st.log.push('韩立眼睛都没抬，手上松土的动作稳得很：“跟你差不多，刚摸到三层门槛，进境慢得很，让兄台见笑了。”——他嘴上说得云淡风轻，可你总觉得他说得太滑溜，反而滴水不漏。');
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
        const herbs = me.inv.filter(it => it.id && it.id.indexOf('herb_') === 0 && (it.count || 1) > 0).sort((a, b) => (a.ageYears || 1) - (b.ageYears || 1));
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
              st.log.push('你正要退下，墨大夫只多问了一句田里墒情与夜里睡得可好，见你日日守着药畦、神色本分，便笑着摆摆手：“行了，回去罢，功要练，觉也要睡足。”（修为进境平缓，师父未见异样，本次未涨起疑）');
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
        if (me.silver < 0.2) { st.log.push('茶钱不够，茶博士给你倒了碗白开水：白嫖的话本可不兴听啊。'); return { ok: true }; }
        st.log.push('茶博士一拍醒木开讲：“话说越国仙门七大宗，黄枫谷里剑修多如狗，掩月宗内女仙美如画……”台上讲得热闹，台下几个佩刀汉子低声议论的却是南边黑煞教的邪性传闻。这些真真假假的话，你都默默收进了《听闻录》。');
        S.people[me.uid] && FRX.Engine.Actions.pushRumorToPlayer(S, '茶博士讲古：越国七大宗门各有镇派绝学，散修想进仙门难于登天；黑煞教近来在越国各地暗中招兵买马。', false, '青牛镇茶棚');
        return { ok: true };
      case 'smith_tips':
        me.agriSkill = me.agriSkill || 0;
        st.log.push('钱铁匠拿起一把铁莲子示范：手腕抖力要脆，不能抡臂。又指了指你随身带的毒粉：“好家伙，你还懂这个？咱们走江湖的记住一句话——先下手为强，能不拼命就不拼命。”');
        return { ok: true };
      case 'sang_rumor':
        st.log.push('阿桑接过糖飞快塞进嘴里，压低声音凑到你耳边：“我跟你说个秘密，你可别说是我说的——前天半夜我起夜，看见墨爷爷屋里坐了个白头发的老头，可等我揉揉眼再看，那屋里又只有墨爷爷一个人影！吓得我尿裤子了快！还有啊，墨爷爷最近总在屋里烧黄纸，还拿小刀刮那种黑乎乎的草根……韩立哥哥，你在后屋练功的时候可小心些。”');
        if (me.uid === 'npc_hanli' && !S.flags.clueSang) {
          S.flags.clueSang = true;
          me.moDoubt = Math.min(100, (me.moDoubt == null ? 12 : me.moDoubt) + 16);
          st.log.push('（白头发的老头？后屋除了铁奴和阿桑，从没有外客留宿……墨大夫烧黄纸做什么？你把这件事悄悄压进心底，一个激灵回过神来：师父身上，似乎藏着许多你不知道的事。「起疑」+16，可自行去手册查看细步指引的变化。）');
        }
        return { ok: true };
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
