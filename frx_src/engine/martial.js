/* 凡人武学系统（《凡人修仙传》原著武艺层：拳脚、象甲功、七绝堂狂蟒劲/缠丝手/眨眼剑法/罗烟步）
 * 核心铁律：
 * 1. 武学与修仙真元分账：练武耗体力、涨招式熟练，不涨修仙真元（长春功前三层真元不可当内家真气运劲外放）；
 * 2. 《眨眼剑法》忌精纯内家真气、须五感过人，是借光线错觉与破绽的刺杀剑技；凡人内家武者真气反成负累；
 * 3. 《罗烟步》配套身法耗体力换极速腾挪闪避，荆棘林挂铁铃苦修可速成，养精丹治外伤神效；
 * 4. 炼气五层《长春功》心神澄澈后自然「过目不忘」，习武背书速度翻倍。
 */
(function (root) {
  'use strict';
  const FRX = root.FRX = root.FRX || {};
  FRX.Engine = FRX.Engine || {};
  const Sref = () => FRX.Engine.State;
  const rng = () => FRX.Engine.rng;
  const Clock = () => FRX.Engine.Clock;

  const LV_NAMES = ['未入门', '初窥门径', '略有小成', '融会贯通', '炉火纯青', '出神入化'];

  const MARTIAL_DEFS = {
    basic_fist: {
      key: 'basic_fist', name: '外门拳脚把式', tag: '江湖基本功', maxLv: 5,
      desc: '七玄门外门杂役、各州府武馆最普遍的一套拳脚架子，下盘扎实、出手有章法。不借内力，凭的是气血与苦练。',
      effect: '近身拳脚伤害每重 +3.5',
      source: '七玄门外门教习、青牛镇或越京武馆（学费 4 两银）'
    },
    xiangjia: {
      key: 'xiangjia', name: '象甲功', tag: '七玄门横练硬功', maxLv: 5,
      desc: '七玄门炼骨崖流传的外门横练功夫，纯熬筋骨皮膜，练至深处皮糙肉厚、寻常刀棍难伤。张铁当年修的便是这门。',
      effect: '气血上限每重 +8，物理挨打减伤每重 +3.5%',
      source: '七玄门炼骨崖外门教习（求教学费 6 两银；仅强身，不能引气入体）'
    },
    kuangmang: {
      key: 'kuangmang', name: '狂蟒劲', tag: '七绝堂阳刚劲', maxLv: 5,
      desc: '七绝堂刚猛一路的内家劲力，发力如蟒翻身、重若崩锤。厉飞雨便长于这一路。只是劲力霸道，若体内没有能配合运劲的内家真气，只能使出个七分形似。',
      effect: '近战伤害每重 +5.5（无内家真气配合时运劲生涩，仅 +2.8）',
      source: '厉飞雨私授（止痛散交情换取，在厉飞雨对话中求学）'
    },
    chansi: {
      key: 'chansi', name: '缠丝手', tag: '七绝堂柔劲擒拿', maxLv: 5,
      desc: '小巧轻柔的指腕擒拿手法，讲究听劲、缠丝、卸力，不苛求刚猛内力。韩立与它相性格外投缘，入手极快。',
      effect: '近战伤害每重 +3.2，近战交手时概率缠腕卸力（护体减伤），修炼经验额外 +30%',
      source: '厉飞雨私授（止痛散交情换取，在厉飞雨对话中求学）'
    },
    zhaoyan: {
      key: 'zhaoyan', name: '眨眼剑法', tag: '七绝堂刺杀剑技', maxLv: 5,
      desc: '百余年前七玄门一位被废真气的长老所创。全套七十四路，每一招都拆成上百种分式，借地势草木、光线明暗给人制造视觉错觉，一剑出便直取破绽。放在七绝堂角落百年无人练成。',
      effect: '近战杀伤每重 +5.5，暴击（破绽一击）率每重 +6%',
      source: '厉飞雨从七绝堂冒险偷出原剑谱（需先学过七绝堂功夫并深交）'
    },
    luoyan: {
      key: 'luoyan', name: '罗烟步', tag: '烟雾轻功身法', maxLv: 5,
      desc: '眨眼剑法配套的小范围腾挪秘技。身形如青烟在刀锋与枝叶间无声换位，极难被摸清去向；只是极耗体力、极磨皮肉。',
      effect: '受近战攻击时闪避率每重 +5.5%，遁走成功率每重 +3%',
      source: '参悟眨眼剑谱所附身法总纲入门；赴后山「荆棘林挂铁铃苦修」飞速精进'
    }
  };

  function ensureMartial(p) {
    if (!p.martial || typeof p.martial !== 'object') p.martial = { stamina: 100, maxStamina: 100, skills: {} };
    if (p.martial.stamina == null) p.martial.stamina = 100;
    if (!p.martial.maxStamina) p.martial.maxStamina = 100;
    if (!p.martial.skills) p.martial.skills = {};
    return p.martial;
  }

  function skillLv(p, key) {
    const m = p.martial && p.martial.skills && p.martial.skills[key];
    return m ? (m.lv || 0) : 0;
  }

  function expNeed(lv) { return lv * 60; }

  function knowCount(p) {
    ensureMartial(p);
    return Object.keys(p.martial.skills).filter(k => (p.martial.skills[k].lv || 0) > 0).length;
  }

  function grantSkill(S, p, key, logPrefix) {
    const def = MARTIAL_DEFS[key];
    if (!def) return { ok: false, msg: '世上没有这门武学。' };
    ensureMartial(p);
    const cur = p.martial.skills[key];
    if (cur && cur.lv > 0) return { ok: false, already: true, msg: '你已经会『' + def.name + '』了，平日里多加演练自会精进。' };
    p.martial.skills[key] = { lv: 1, exp: 0 };
    if (key === 'xiangjia') { p.maxHp = (p.maxHp || 100) + 8; p.hp = Math.min(p.maxHp, (p.hp || 100) + 8); }
    const msg = (logPrefix || '习得新武艺') + '：你正式学会了《' + def.name + '》（初窥门径）！';
    if (Sref().addLifeLog) Sref().addLifeLog(S, p.uid, msg);
    return { ok: true, msg };
  }

  // 每日睡息恢复体力（由 clock.stepOneDay 调用）
  function dailyRecover(S) {
    Object.values(S.people || {}).forEach(p => {
      if (!p || p.dead || !p.martial) return;
      p.martial.stamina = Math.min(p.martial.maxStamina || 100, (p.martial.stamina || 0) + 26);
    });
  }

  function photogenicActive(p) { return p && (p.realm === '筑基' || (p.realm === '炼气' && (p.layer || 0) >= 5)); }

  function gainExp(p, key, base) {
    const sk = p.martial.skills[key];
    if (!sk) return 0;
    const def = MARTIAL_DEFS[key];
    let amt = base;
    if (key === 'chansi') amt *= 1.3; // 韩立与缠丝手相性极佳（对其他玩家亦是一门巧劲亲和功）
    if (photogenicActive(p)) amt *= 2.0; // 炼气五层过目不忘
    const beforeLv = sk.lv;
    sk.exp += Math.round(amt);
    while (sk.lv < def.maxLv && sk.exp >= expNeed(sk.lv)) {
      sk.exp -= expNeed(sk.lv);
      sk.lv += 1;
      if (key === 'xiangjia') { p.maxHp = (p.maxHp || 100) + 8; p.hp = Math.min(p.maxHp, (p.hp || 100) + 8); }
    }
    if (sk.lv >= def.maxLv) sk.exp = 0;
    return sk.lv - beforeLv;
  }

  function practiceMartial(S, p, key) {
    ensureMartial(p);
    const sk = p.martial.skills[key];
    const def = MARTIAL_DEFS[key];
    if (!sk || !def) return { ok: false, msg: '你还没学会这门武艺，无从练起。' };
    if (sk.lv >= def.maxLv) return { ok: false, msg: '《' + def.name + '》已被你练至『出神入化』的化境，日常保持手感即可。' };
    if (p.martial.stamina < 12) return { ok: false, msg: '你眼下体力透支、手脚发软（剩 ' + Math.round(p.martial.stamina) + ' 点），硬练易伤筋动骨。去睡上一两日或点顶栏「过 1 日」缓过来再练。' };
    p.martial.stamina = Math.max(0, p.martial.stamina - 30);
    Clock().advanceDays(S, 1, {});
    if (p.dead) return { ok: false, msg: '修炼途中你遭遇不测。' };
    const up = gainExp(p, key, 25);
    const msg = '你寻了块清净空地演练《' + def.name + '》一整天，汗流浃背（熟练 +' + (photogenicActive(p) ? 50 : (key === 'chansi' ? 33 : 25)) + '）' + (up > 0 ? '——功夫豁然开朗，晋入『' + LV_NAMES[p.martial.skills[key].lv] + '』！' : '，招式比昨日又顺熟了一分。');
    Sref().addLifeLog(S, p.uid, msg);
    return { ok: true, msg, up };
  }

  // 原著第 43 章：后山荆棘林挂铁铃苦修罗烟步，养精丹止血去疤
  function thornTrain(S, p) {
    ensureMartial(p);
    if (skillLv(p, 'luoyan') <= 0) return { ok: false, msg: '你还没学过罗烟步的身法总纲，进荆棘林只会白挨一身刺。' };
    if (p.martial.skills.luoyan.lv >= MARTIAL_DEFS.luoyan.maxLv) return { ok: false, msg: '你的罗烟步已臻化境，穿林过叶身不动铃，无需再受这份皮肉之苦。' };
    if (p.martial.stamina < 15) return { ok: false, msg: '体力见底，进荆棘林只怕下不来，先休息一两日蓄足精神。' };
    p.martial.stamina = Math.max(0, p.martial.stamina - 35);
    const hasHeal = Sref().countItem(p, 'pill_yangjing') > 0;
    let msg;
    if (hasHeal) {
      Sref().removeItem(p, 'pill_yangjing', 1);
      Clock().advanceDays(S, 1, {});
      if (p.dead) return { ok: false, msg: '你死在了荒山野岭。' };
      const up = gainExp(p, 'luoyan', 56);
      msg = '你在后山沟底的荆棘林里挂满铁铃，手脚并用地钻进尖刺密网中穿行腾挪。纵使衣袍被勾成布条、脸颊手臂划出血道子，回来服下一粒【养精丹】——不到半日便止血结痂，翌日连疤印都淡得看不见了！（罗烟步经验大涨 56' + (up > 0 ? '，境界突破至「' + LV_NAMES[p.martial.skills.luoyan.lv] + '」' : '') + '，耗养精丹 1 粒）';
    } else {
      Clock().advanceDays(S, 1, {});
      if (p.dead) return { ok: false, msg: '你死在了荒山野岭。' };
      const hurt = rng().int(S, 8, 15);
      p.hp = Math.max(15, p.hp - hurt);
      const up = gainExp(p, 'luoyan', 42);
      msg = '你在后山荆棘林挂满铁铃苦练罗烟步，被硬刺刮得衣衫褴褛、浑身血痕（气血 -' + hurt + '）。没有养精丹疗伤，伤口火辣辣地疼，但脚下腾挪确实快了一截（罗烟步经验 +42' + (up > 0 ? '，晋入「' + LV_NAMES[p.martial.skills.luoyan.lv] + '」' : '') + '）。若备上养精丹，既能免伤又能放开手脚苦练。';
    }
    Sref().addLifeLog(S, p.uid, msg);
    return { ok: true, msg };
  }

  function marketLearn(S, p, key) {
    const cost = key === 'xiangjia' ? 6 : 4;
    if ((p.silver || 0) < cost) return { ok: false, msg: '学费要 ' + cost + ' 两银，你袖里银子不够。先去交公账领赏银或接差事攒些钱。' };
    if (skillLv(p, key) > 0) return { ok: false, msg: '这门功夫你已经入门了，去已学列表里演武精进即可。' };
    p.silver = +(p.silver - cost).toFixed(2);
    Clock().advanceDays(S, 1, {});
    if (p.dead) return { ok: false, msg: '求学途中出了意外。' };
    const r = grantSkill(S, p, key, '花 ' + cost + ' 两银拜师');
    return r;
  }

  function zhaoyanEligible(p) {
    const senses = (p.spiritSense || 10) + (p.layer || 0) * 3;
    if (senses < 18) return { ok: false, reason: '剑谱要求五感远超常人（当前心神五感估值 ' + senses + '/18），你目力耳力还跟不上剑谱里繁复的光影变化。' };
    if (p.hasInnerForce && p.realm === '凡人') return { ok: false, reason: '你体内已练有精纯的内家真气——这剑法的古奥运劲最忌真气旺盛，真气一冲剑招便变形露破绽（原著铁律）。你的路在别的刚猛外功。' };
    return { ok: true };
  }

  function combatBonuses(p) {
    ensureMartial(p);
    const bf = skillLv(p, 'basic_fist'), km = skillLv(p, 'kuangmang'), cs = skillLv(p, 'chansi'), zy = skillLv(p, 'zhaoyan'), ly = skillLv(p, 'luoyan'), xa = skillLv(p, 'xiangjia');
    const kmScale = p.hasInnerForce ? 1.0 : 0.5;
    return {
      meleeDmg: bf * 3.5 + km * 5.5 * kmScale + cs * 3.2 + zy * 5.5,
      critRate: Math.min(0.32, zy * 0.06),
      dodgeRate: Math.min(0.28, ly * 0.055) * (p.martial.stamina >= 18 ? 1 : 0.5),
      chansiLv: cs,
      meleeDr: Math.min(0.18, xa * 0.035),
      escapeBonus: ly * 0.03
    };
  }

  function summaryLine(p) {
    ensureMartial(p);
    const n = knowCount(p);
    if (!n) return '武艺：未入门（仅会些农家粗把式） · 体力 ' + Math.round(p.martial.stamina);
    let bestK = null, bestLv = -1;
    Object.entries(p.martial.skills).forEach(([k, v]) => { if (v.lv > bestLv) { bestLv = v.lv; bestK = k; } });
    const top = MARTIAL_DEFS[bestK] ? (MARTIAL_DEFS[bestK].name + '·' + LV_NAMES[bestLv]) : '';
    return '武艺：' + n + ' 门在身 · 最高「' + top + '」 · 体力 ' + Math.round(p.martial.stamina);
  }

  FRX.Engine.Martial = {
    MARTIAL_DEFS, LV_NAMES, ensureMartial, skillLv, expNeed, knowCount, grantSkill, dailyRecover,
    photogenicActive, gainExp, practiceMartial, thornTrain, marketLearn, zhaoyanEligible, combatBonuses, summaryLine
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
