/* 世界状态与人物账本构造、物品与两本账本（资源归属/地区状态）操作辅助 */
(function (root) {
  'use strict';
  const FRX = root.FRX = root.FRX || {};
  FRX.Engine = FRX.Engine || {};
  const D = () => FRX.Data;

  function uidGen(S, prefix) {
    S.uidCounter = (S.uidCounter || 1) + 1;
    return (prefix || 'u') + '_' + S.uidCounter;
  }

  function makePersonFromTemplate(S, t) {
    const p = {
      uid: t.uid, name: t.name, role: t.role || '修士', isHanLi: !!t.isHanLi, isMo: !!t.isMo,
      isLifei: !!t.isLifei, isJinguang: !!t.isJinguang, isYanshi: !!t.isYanshi, isOuyang: !!t.isOuyang,
      rootKey: t.rootKey || 'none', rootLabel: t.rootLabel || '无灵根', rootKnowledge: 'untested', faction: t.faction || '无',
      location: t.location || 'shenshou', birthDay: Math.round(S.day - t.startAgeYears * 365),
      lifespanYears: t.lifespanYears || 72, realm: t.realm || '凡人', layer: t.layer || 0, subStage: t.subStage || '',
      exp: 0, maxMp: t.maxMp || 0, mp: t.mp || 0, maxHp: t.maxHp || 100, hp: t.hp || 100,
      shenClarity: 100, spiritSense: t.spiritSense || 10, soulPower: t.soulPower || (t.layer ? 20 + t.layer * 6 : 12),
      silver: t.silver || 0, spiritStone: t.spiritStone || 0, danZha: 0,
      tolerance: {}, alchSkill: t.alchSkill || 15, pharmacology: t.pharmacology || 20,
      inv: JSON.parse(JSON.stringify(t.inv || [])), lifeCount: 1, generation: 1,
      personality: Object.assign({ riskAversion: 60, greed: 50, pride: 50, loyalty: 50 }, t.personality || {}),
      desire: t.desire || '', attachment: t.attachment || '', secret: t.secret || '', portrait: t.portrait || 'hanli',
      robe: t.robe || 'grey', knowsXianxia: !!t.knowsXianxia, bioTrace: t.bioTrace || '',
      rel: { affinity: 0, trust: 0, debt: 0, grudge: 0 },
      chongwan: null, yindu: null, hasHiddenLayer: false, knownLayer: t.layer || 0, // knownLayer 是外人眼里看到的层数（藏拙）
      martial: { stamina: 100, maxStamina: 100, skills: {} },
      dead: false, deathDay: null, deathCause: '', soulOwnerName: t.name, // 若墨大夫夺舍成功，soulOwnerName 变为墨居仁
      imprintsLeft: [], notesRead: {}
    };
    return p;
  }

  function createWorld(mode, opts) {
    opts = opts || {};
    // 开局锚点：韩立 14.5 岁（越历 0 年 = 韩立 10 岁，day=0 为其 10 岁生日）
    const startDay = Math.round(4.5 * 365); // 1642 天
    const seed = opts.seed || 20261228;
    const S = {
      version: '0.7-sgs-1.0',
      saveKeyPrefix: 'frx_v07_sgs_save_',
      day: startDay, rngState: seed >>> 0, uidCounter: 1, lifeNum: 1,
      mode: mode === 'hanli' ? 'hanli' : 'custom',
      playerUid: 'npc_hanli',
      people: {}, graves: [], stashes: [], privateMarks: [], worldRumors: [], loreLog: [],
      world: {
        bottle: { exists: true, ownerUid: 'npc_hanli', drops: 0, progressDays: 0, unsealed: false, bottleStage: 'forgotten', chargeDays: 0, spillDay: 0, spillPlotIdx: 2, spot: 'outer_pack', provenance: [{ ownerUid: 'npc_hanli', day: startDay - 1640 }] },
        shenxianLing: { ownerId: 'npc_jinguang', holderNote: '金光上人的贴身锦囊' },
        brassLiquid: { count: 0, expiryDay: -1, ownerUid: null }, // 倒入黄铜瓶的绿液 24h 保鲜
        regionState: {
          jingzhou: { name: '镜州地界', faction: '七玄门与世俗官府并立', warLevel: 0, priceMult: 1.0 },
          qixuan: { name: '彩霞山一带', faction: '七玄门', warLevel: 0, priceMult: 1.0, sectPrestige: 100 },
          yueguo: { name: '越国腹地', faction: '越国七派', warLevel: 0, priceMult: 1.0 },
          yuejing: { name: '越京方向', faction: '越国皇室', warLevel: 0, hiddenThreat: 1 },
          jiayuan: { name: '嘉元城一带', faction: '世俗官府与豪族', warLevel: 0, priceMult: 1.0 }
        },
        eraFired: {}, eraCounts: {}, rumorSeq: 1,
        moSuspicion: 24, // 墨大夫对当前神手谷接班人的疑心（0~100）
        moStage: 'observing', // observing -> chongwan_offered -> chongwan_taken -> antidote_window -> antidote_taken -> duoshe_ready -> duoshe_done / mo_dead_early
        wolfWar: { state: 'unstarted', startedDay: null, resolvedDay: null, winner: null, jinguangFate: null, hanliRole: null },
        yanshiDeal: 'none', // none -> accepted_task -> jade_given -> betrayed
        ouyangDefeated: false, duosheVictorText: ''
      },
      // 当前玩家的药田（神手谷百草园四畦 + 五里沟村后两畦薄田）
      plots: [
        { id: 'plot_0', name: '药园·甲畦', where: 'shenshou', kind: 'spirit', herbId: 'herb_sanwu', ageDays: 1080, moisture: 62, nutrient: 68, zhaBias: 0, zhaStreak: 0, wilt: false },
        { id: 'plot_1', name: '药园·乙畦', where: 'shenshou', kind: 'spirit', herbId: 'herb_huanglong', ageDays: 960, moisture: 55, nutrient: 72, zhaBias: 0, zhaStreak: 0, wilt: false },
        { id: 'plot_2', name: '药园·丙畦', where: 'shenshou', kind: 'spirit', herbId: 'herb_ku', ageDays: 800, moisture: 50, nutrient: 65, zhaBias: 0, zhaStreak: 0, wilt: false },
        { id: 'plot_3', name: '药园·丁畦（空）', where: 'shenshou', kind: 'spirit', herbId: null, ageDays: 0, moisture: 58, nutrient: 70, zhaBias: 0, zhaStreak: 0, wilt: false },
        { id: 'plot_4', name: '五里沟薄田·东', where: 'wuli', kind: 'mortal', herbId: 'herb_sanwu', ageDays: 60, moisture: 48, nutrient: 42, zhaBias: 0, zhaStreak: 0, wilt: false },
        { id: 'plot_5', name: '五里沟薄田·西（空）', where: 'wuli', kind: 'mortal', herbId: null, ageDays: 0, moisture: 50, nutrient: 40, zhaBias: 0, zhaStreak: 0, wilt: false }
      ],
      playerFarmPlots: [0, 1, 2, 3], // 玩家在神手谷药田的可用权（自定义玩家需取得墨大夫或门内许可才可大种，先默认可帮工打理）
      flags: { customFarmPermit: true, readMoLetter: false, autoSavedHint: false, endgameSeen: false, testerClicks: 0 },
      journal: { lifeEntries: [], metaLives: [], promises: [] },
      playerRumors: [], pendingStage: null, pendingRebirth: null, pendingLevelUps: []
    };

    D().NPC_TEMPLATES.forEach(t => {
      S.people[t.uid] = makePersonFromTemplate(S, t);
    });
    // 把升仙令放到金光上人账本里作标识（实体追踪只在 world.shenxianLing.ownerId，确保全局唯一）
    S.people.npc_jinguang.inv = S.people.npc_jinguang.inv.filter(i => i.id !== 'item_shenxian_ling');

    if (mode === 'hanli') {
      S.playerUid = 'npc_hanli';
      const me = S.people.npc_hanli;
      me.faction = '七玄门 · 神手谷';
      S.world.bottle.ownerUid = 'npc_hanli';
      me.moDoubt = 12;
      addLifeLog(S, me.uid, '越历六十四年秋，你在神手谷百草园翻了今年第二遍土。拜入七玄门四年半，识得百种草药，可《长春功》卡在三层的门槛上像一堵墙。好在墨大夫从不嫌你笨，前两日还留你吃了碗热腾腾的桂花甜汤，说孩子家长身体最要紧。');
    } else {
      // 自创人生：随机投胎镜州出身，灵根可指定或随机，韩立作为独立 NPC 在神手谷后台生活
      const cfg = createCustomCharacter(S, opts);
      S.playerUid = cfg.uid;
      addLifeLog(S, cfg.uid, '越历六十四年秋，你年满十五岁。山间日子清苦，可你心里藏着从戏文和梦境外听来的话——这世上的仙家，是真的有。');
    }
    return hydrateState(S);
  }

  // 民间模糊「根骨传闻」：乡野道听途说，不是测灵结论（无灵根也有 25% 被江湖相士哄骗的几率，不作真凭实据）
  function rootRumorFor(S, rk) {
    const r = FRX.Engine.rng.rand(S);
    if (rk === 'none') {
      return r < 0.25
        ? '小时候一个游方相士拉着你说「骨相清奇、气海不凡，将来必遇贵人」，哄得你爹娘掏了三十文喜钱——民间这种话，作得数作不得数只有天知道。'
        : '村里老人只说你自小能吃能睡、是干力气活的好苗子，从没听谁提过你跟仙家有什么缘分。';
    }
    if (rk === 'five') return '镇上郎中给你瞧过病，随口提过一句「这孩子经络旺是旺，就是气路杂」，长辈只当是说小儿体壮，没人往修仙上想。';
    if (rk === 'four') return '幼时有走方郎中夸你手稳心细、眼神定，是个学医的苗子——但也仅此而已，没人告诉过你灵根分几等。';
    return '长辈常说你自小手脚轻健、学东西比邻家孩子快半拍，夸你是「难得的根骨」——可乡间吉利话，当不得仙门验灵的真凭实据。';
  }

  function createCustomCharacter(S, opts) {
    opts = opts || {};
    const uid = uidGen(S, 'life');
    const pool = [
      { key: 'none', label: '无灵根（凡胎）', w: 0.16 },
      { key: 'five', label: '五灵根（驳杂）', w: 0.24 },
      { key: 'four', label: '四灵根（伪灵根）', w: 0.36 },
      { key: 'triple', label: '三灵根（真灵根）', w: 0.19 },
      { key: 'double', label: '双灵根（良才）', w: 0.05 }
    ];
    let rk = opts.rootKey;
    if (!rk) {
      const r = FRX.Engine.rng.rand(S);
      let acc = 0;
      for (const it of pool) { acc += it.w; if (r <= acc) { rk = it.key; break; } }
      rk = rk || 'four';
    }
    const lblMap = { none: '无灵根（凡胎）', five: '五灵根（极难）', four: '四灵根（伪灵根）', triple: '三灵根', double: '双灵根', tian: '天灵根' };
    const names = ['陈默', '林青', '周衍', '沈砚', '许乘风', '陆沉舟', '温去病', '方知远'];
    const nm = opts.name || names[Math.floor(FRX.Engine.rng.rand(S) * names.length)];
    const hasRoot = rk !== 'none';
    const originNode = opts.originNode || 'qingniu';
    const p = {
      uid, name: nm, role: '镜州凡俗出身的少年', isHanLi: false, isMo: false,
      rootKey: rk, rootLabel: lblMap[rk] || '四灵根', rootKnowledge: 'untested', rootRumor: rootRumorFor(S, rk), faction: '无门无派', location: originNode,
      birthDay: Math.round(S.day - 15 * 365), lifespanYears: 70, realm: '凡人', layer: 0, subStage: '',
      exp: 0, maxMp: 0, mp: 0, maxHp: 96, hp: 96, shenClarity: 100, spiritSense: 12, soulPower: 14,
      silver: 18, spiritStone: 0, danZha: 0, tolerance: {}, alchSkill: 10, pharmacology: 25,
      inv: [ { id: 'seed_sanwu', count: 5 }, { id: 'pill_yangjing', count: 2 }, { id: 'wpn_duanren', count: 1 } ],
      lifeCount: 1, generation: 1,
      personality: { riskAversion: 65, greed: 45, pride: 60, loyalty: 60 },
      desire: '打破凡胎命格，摸一摸仙家门槛', attachment: '镜州老家一间小药摊', secret: '心里隐约知道这个世界未来的大势与仙缘方向',
      portrait: 'custom', robe: hasRoot ? 'green' : 'brown', knowsXianxia: true, // 玩家现实认知优势
      rel: { affinity: 0, trust: 0, debt: 0, grudge: 0 },
      chongwan: null, yindu: null, hasHiddenLayer: false, knownLayer: 0,
      dead: false, deathDay: null, deathCause: '', soulOwnerName: nm, imprintsLeft: [], notesRead: {}, bioTrace: ''
    };
    S.people[uid] = p;
    ensurePersonFields(p);
    return p;
  }

  function ageOf(p, day) { return (day - p.birthDay) / 365; }
  function me(S) { return S.people[S.playerUid]; }

  // 物品操作（灵石银钱为双钱包，特殊令牌与小瓶走唯一实体字段不进普通背包数组）
  function addItem(p, id, count, extra) {
    count = count == null ? 1 : count;
    const itemsDef = FRX.Data.Items;
    if (id === 'item_shenxian_ling') throw new Error('升仙令必须通过 setShenxianOwner 唯一账本流转');
    if (id === 'item_bottle') throw new Error('小绿瓶必须通过 world.bottle.ownerUid 唯一实体流转');
    const stackable = itemsDef[id] && itemsDef[id].cat !== 'book' && itemsDef[id].cat !== 'fabao';
    if (stackable && id === 'pill_zhuji') {
      const b = (extra && extra.batch) || 'sect_grant';
      const found = p.inv.find(x => x.id === id && (x.batch || 'sect_grant') === b);
      if (found) { found.count += count; ensurePersonFields(p); syncZhujiBagLedger(p); return; }
      p.inv.push({ id, count, batch: b });
      ensurePersonFields(p); syncZhujiBagLedger(p); return;
    }
    if (stackable && !extra) {
      const found = p.inv.find(x => x.id === id && !x.ageYears);
      if (found) { found.count += count; return; }
    }
    const obj = Object.assign({ id, count }, extra || {});
    p.inv.push(obj);
  }
  function countItem(p, id) { return Math.max(0, (p.inv || []).reduce((s, x) => s + (x.id === id ? Math.max(0, x.count == null ? 1 : x.count) : 0), 0)); }
  function removeItem(p, id, count) {
    count = count == null ? 1 : count;
    let left = count;
    for (let i = p.inv.length - 1; i >= 0 && left > 0; i--) {
      const it = p.inv[i];
      if (it.id !== id) continue;
      const c = it.count == null ? 1 : it.count;
      if (c <= 0) { p.inv.splice(i, 1); continue; }
      if (c <= left) { left -= c; p.inv.splice(i, 1); } else { it.count = c - left; left = 0; }
    }
    return left === 0;
  }

  // 唯一升仙令归属变更：old -> new 单点迁移，永不产生第二枚
  function setShenxianOwner(S, newOwnerId, note) {
    S.world.shenxianLing.ownerId = newOwnerId;
    S.world.shenxianLing.holderNote = note || '';
  }

  function transferBottle(S, newOwnerUid, reason) {
    if (!S.world.bottle.exists) return;
    const old = S.world.bottle.ownerUid;
    S.world.bottle.ownerUid = newOwnerUid;
    S.world.bottle.spot = newOwnerUid ? 'on_person' : 'buried_soil';
    if (old !== newOwnerUid) {
      const prov = S.world.bottle.provenance;
      prov.push({ ownerUid: newOwnerUid, day: S.day, reason: reason || '流转' });
      if (prov.length > 120) prov.splice(0, prov.length - 120);
    }
  }

  function addLifeLog(S, uid, text) {
    const p = S.people[uid];
    const ageStr = p ? ageOf(p, S.day).toFixed(1) + '岁' : '';
    const entry = { day: S.day, ageStr, text };
    if (p && p.uid === S.playerUid) S.journal.lifeEntries.unshift(entry);
    S.loreLog.unshift(Object.assign({ uid, yearLabel: formatDay(S.day) }, entry));
    if (S.loreLog.length > 220) S.loreLog.length = 220;
    if (S.journal.lifeEntries.length > 200) S.journal.lifeEntries.length = 200;
  }

  function yearNumOfDay(day) {
    // 越国王朝纪元：偏移 +21900 天（60 年），使韩立 14.5 岁开局为越历 64 年，与角色年龄彻底脱钩
    return Math.floor((day + 21900) / 365);
  }
  function formatDay(day) {
    const shifted = Math.max(0, day + 21900);
    const y = Math.floor(shifted / 365);
    const rem = shifted % 365;
    const m = Math.min(12, Math.floor(rem / 30.4) + 1);
    return '越历' + Math.max(1, y) + '年' + m + '月';
  }

  function createFighter(S, opts) {
    opts = opts || {};
    const uid = opts.uid || uidGen(S, 'fighter');
    const p = {
      uid, name: opts.name || '无名刀客', isPlayer: false, isFighterTemp: true,
      layer: opts.layer || 0, realm: opts.layer ? '炼气' : '凡人', subStage: '', knownLayer: opts.layer || 0,
      hp: opts.hp || (opts.layer ? 95 : 95), maxHp: opts.hp || (opts.layer ? 95 : 95),
      mp: opts.mp || 0, maxMp: opts.mp || 0,
      spiritSense: opts.spiritSense || 12, shenClarity: 70,
      lifespanYears: opts.lifespanYears || 70, birthDay: Math.max(-50000, S.day - (opts.age || 32) * 365),
      silver: opts.silver != null ? opts.silver : 12,
      spiritStone: opts.spiritStone || 0,
      rootKey: 'five', inv: opts.inv || [{ id: 'pill_bigu', count: 1 }, { id: 'wpn_duanren', count: 1 }],
      location: opts.location || me(S).location,
      personality: Object.assign({ riskAversion: 50, greed: 65, pride: 60, loyalty: 40 }, opts.personality || {}),
      rel: { affinity: 0, trust: 0, resentment: 0 }, chongwan: null, yindu: null,
      dead: false, deathDay: null, causeOfDeath: null,
      lifeTags: opts.lifeTags || ['江湖过客'], portrait: opts.portrait || 'mafu', robe: opts.robe || '#5c4a3a',
      ambitions: opts.ambitions || '多挣一笔棺材本，活过今年的刀口。'
    };
    S.people[uid] = p;
    ensurePersonFields(p);
    return p;
  }


  // ==================== v0.9.0 Person 六件套账本与筑基批次（纯字段幂等，绝不消耗 rng 主序列） ====================
  const ZHUJI_BATCH_ORDER = ['loot_lu', 'sect_grant', 'self_refined', 'unknown_4th'];
  function emptyZhujiLedger() {
    const o = { attempts: 0, fails: 0 };
    ZHUJI_BATCH_ORDER.forEach(b => { o[b] = { got: 0, used: 0 }; });
    return o;
  }
  function ensureZhujiLedger(p) {
    if (!p.zhujiLedger || typeof p.zhujiLedger !== 'object') p.zhujiLedger = emptyZhujiLedger();
    ZHUJI_BATCH_ORDER.forEach(b => {
      if (!p.zhujiLedger[b]) p.zhujiLedger[b] = { got: 0, used: 0 };
    });
    if (p.zhujiLedger.attempts == null) p.zhujiLedger.attempts = 0;
    if (p.zhujiLedger.fails == null) p.zhujiLedger.fails = 0;
    return p.zhujiLedger;
  }
  function ensurePersonFields(p) {
    if (!p || typeof p !== 'object') return p;
    if (!p.rel || typeof p.rel !== 'object') p.rel = { affinity: 0, trust: 0, debt: 0, grudge: 0 };
    ['affinity', 'trust', 'debt', 'grudge'].forEach(k => { if (p.rel[k] == null) p.rel[k] = 0; });
    if (p.rel.resentment != null && !p._resentMerged) {
      if (!p.rel.grudge) p.rel.grudge = p.rel.resentment;
      p._resentMerged = true;
    }
    const tr = (FRX.Data.NPC_TRAITS && FRX.Data.NPC_TRAITS[p.uid]) || null;
    if (tr) {
      if (!p.aliases) p.aliases = tr.aliases.slice();
      if (p.fear == null) p.fear = tr.fear;
      if (p.bottomLine == null) p.bottomLine = tr.bottomLine;
      if (p.functionSlot == null) p.functionSlot = tr.functionSlot;
      if (p.uniqueCore == null) p.uniqueCore = tr.uniqueCore;
    }
    if (!Array.isArray(p.aliases)) p.aliases = [];
    if (p.fear == null) p.fear = '';
    if (p.bottomLine == null) p.bottomLine = '';
    if (p.functionSlot == null) p.functionSlot = p.role || '';
    if (p.uniqueCore == null) p.uniqueCore = '';
    if (!Array.isArray(p.lifeLedger)) p.lifeLedger = [];
    if (!p.cognition || typeof p.cognition !== 'object') p.cognition = {};
    if (!Array.isArray(p.locationTimeline)) p.locationTimeline = [];
    if (p.travel === undefined) p.travel = null;
    if (!Array.isArray(p.intents)) p.intents = [];
    if (!p.intentCooldowns || typeof p.intentCooldowns !== 'object') p.intentCooldowns = {};
    ensureZhujiLedger(p);
    if (p.chouSui === undefined && p.uid === 'npc_lifeiyu') {
      p.chouSui = { active: true, pain: 22, unrelievedMonths: 0 };
    }
    return p;
  }

  // 死者冷账归档：死亡满 30 天且遗产已结算的非当前角色，压缩流水行程保留关键大事（不删实体、不耗 rng）
  const ROUTINE_LEDGER_TAGS = { '日常': 1, '抵达': 1, '远行': 1, '月度行程': 1, '药铺进料': 1, '门内补给': 1, '购置丹药': 1, '山庄扩张': 1, '墨府守业': 1, '墨府暂安': 1, '求购作罢': 1, '碰壁改道': 1 };
  function archiveColdDead(S) {
    if (!S || !S.people) return 0;
    let n = 0;
    const st = S.stage || {};
    Object.keys(S.people).forEach(uid => {
      const p = S.people[uid];
      if (!p || !p.dead || p._coldArchived || p.deathDay == null || S.day - p.deathDay < 30) return;
      if (!p._remainsSettled || uid === S.playerUid) return;
      if ((S.pendingRebirth && S.pendingRebirth.deadUid === uid) || st.deadUid === uid || st.npcUid === uid) return;
      const list = Array.isArray(p.lifeLedger) ? p.lifeLedger : [];
      const loc = Array.isArray(p.locationTimeline) ? p.locationTimeline : [];
      if (list.length > 14 || loc.length > 4) {
        const key = list.filter(e => !ROUTINE_LEDGER_TAGS[e.tag]).slice(0, 12);
        const chosen = key.slice();
        for (let i = 0; i < list.length && chosen.length < 14; i++) {
          if (chosen.indexOf(list[i]) < 0) chosen.push(list[i]);
        }
        chosen.sort((a, b) => (b.day || 0) - (a.day || 0));
        const places = [];
        loc.forEach(x => {
          const nm = (FRX.Data.Nodes && FRX.Data.Nodes[x.place] || {}).name || x.place;
          if (nm && places.indexOf(nm) < 0 && places.length < 4) places.push(nm);
        });
        p.lifeLedger = chosen;
        p.locationTimeline = loc.slice(0, 4);
        p.lifeArchiveNote = '生前共录生平账 ' + list.length + ' 条、行踪 ' + loc.length + ' 段，此处留其要事 ' + chosen.length + ' 则' + (places.length ? '，足迹涉及' + places.join('、') : '') + '。';
      }
      p._coldArchived = true;
      n++;
    });
    return n;
  }

  function hydrateState(S) {
    if (!S || typeof S !== 'object') return S;
    if (S.people && typeof S.people === 'object') {
      Object.keys(S.people).forEach(k => ensurePersonFields(S.people[k]));
    }
    if (!S.world || typeof S.world !== 'object') S.world = {};
    if (!S.journal || typeof S.journal !== 'object') S.journal = {};
    if (!Array.isArray(S.journal.lifeEntries)) S.journal.lifeEntries = [];
    if (!Array.isArray(S.journal.metaLives)) S.journal.metaLives = [];
    if (!S.flags || typeof S.flags !== 'object') S.flags = {};
    if (S.world.intentSeq == null) S.world.intentSeq = 1;
    if (!S.world.marketMonthly || typeof S.world.marketMonthly !== 'object') S.world.marketMonthly = {};
    if (S.lifeIndex !== undefined) delete S.lifeIndex; // 清理旧版只写不读的冗余 lifeIndex 数组
    if (S.world && S.world.shopTill !== undefined) delete S.world.shopTill; // 清理旧版无读者自维护的商号流水影子账
    if (!Array.isArray(S.graves)) S.graves = [];
    if (FRX.Engine.CanonTrack && FRX.Engine.CanonTrack.ensureCanonWorld) FRX.Engine.CanonTrack.ensureCanonWorld(S);
    return S;
  }

  function addLifeLedger(S, p, entry) {
    if (!p) return;
    ensurePersonFields(p);
    const e = entry || {};
    const rec = {
      day: S.day,
      age: Math.round(ageOf(p, S.day) * 10) / 10,
      kind: e.kind || 'pre_363',
      tag: e.tag || '日常',
      text: String(e.text || '')
    };
    p.lifeLedger.unshift(rec);
    if (p.lifeLedger.length > 80) p.lifeLedger.length = 80;
    if (e.mirror !== false && FRX.Engine.State && FRX.Engine.State.addLifeLog) {
      FRX.Engine.State.addLifeLog(S, p.uid, (e.tag ? '【' + e.tag + '】' : '') + rec.text);
    }
  }

  function learnSecret(p, key, sourceUid, S, confidence) {
    ensurePersonFields(p);
    const c = p.cognition[key];
    if (c && c.learnedDay <= S.day && !c.forgotten) return;
    p.cognition[key] = { learnedDay: S.day, sourceUid: sourceUid || null, confidence: confidence == null ? 0.7 : confidence, forgotten: false };
  }

  // 通用唯一信物归属接口：内部复用 setShenxianOwner，保持 world.shenxianLing.ownerId 唯一真相源
  function transferL1Item(S, itemId, toOwnerId, note) {
    if (itemId === 'item_shenxian_ling') return setShenxianOwner(S, toOwnerId, note);
    return { ok: false, msg: '未登记的 L1 唯一信物：' + itemId };
  }

  // 背包内各批次筑基丹真实数量对齐账本（got = used + 背包现存，恒等守恒不印钞）
  function syncZhujiBagLedger(p) {
    const z = ensureZhujiLedger(p);
    ZHUJI_BATCH_ORDER.forEach(b => { z[b].got = z[b].used; });
    (p.inv || []).forEach(it => {
      if (it.id !== 'pill_zhuji') return;
      const b = ZHUJI_BATCH_ORDER.indexOf(it.batch) >= 0 ? it.batch : 'sect_grant';
      z[b].got += (it.count || 0);
    });
    return z;
  }

  function grantZhujiPill(S, p, count, batch) {
    ensurePersonFields(p);
    const b = ZHUJI_BATCH_ORDER.indexOf(batch) >= 0 ? batch : 'sect_grant';
    const n = Math.max(0, Math.floor(count || 0));
    if (!n) return { ok: false, msg: '粒数无效' };
    const ex = p.inv.find(x => x.id === 'pill_zhuji' && (ZHUJI_BATCH_ORDER.indexOf(x.batch) >= 0 ? x.batch : 'sect_grant') === b);
    if (ex) ex.count = (ex.count || 0) + n;
    else p.inv.push({ id: 'pill_zhuji', count: n, batch: b });
    syncZhujiBagLedger(p);
    return { ok: true, msg: '入账筑基丹 ' + n + ' 粒（批次：' + b + '）' };
  }

  // 按批次顺序扣除筑基丹：loot_lu → sect_grant → self_refined → unknown_4th，并同步背包实物
  function consumeZhujiBatch(p, count) {
    const z = ensureZhujiLedger(p);
    const n = Math.max(0, Math.floor(count || 0));
    if (countItem(p, 'pill_zhuji') < n) return { ok: false, msg: '背包筑基丹不足' };
    let rem = n;
    const usedBatches = {};
    for (const b of ZHUJI_BATCH_ORDER) {
      if (rem <= 0) break;
      let left = rem;
      const stacks = p.inv.filter(x => x.id === 'pill_zhuji' && (ZHUJI_BATCH_ORDER.indexOf(x.batch) >= 0 ? x.batch : 'sect_grant') === b);
      for (const st of stacks) {
        if (left <= 0) break;
        const take = Math.min(st.count || 0, left);
        st.count -= take; left -= take; rem -= take;
        if (take > 0) usedBatches[b] = (usedBatches[b] || 0) + take;
      }
    }
    p.inv = p.inv.filter(x => !(x.id === 'pill_zhuji' && (x.count || 0) <= 0));
    Object.keys(usedBatches).forEach(b => { z[b].used += usedBatches[b]; });
    syncZhujiBagLedger(p);
    return { ok: true, usedBatches };
  }

  // 非搜身时点遗物结算：将死者未被搜走的普通遗物归入墓碑 buriedItems，绝不碰小绿瓶与升仙令指针（除非已是归属目标）
  function settleCorpseRemains(S, deadP, opts) {
    if (!deadP || deadP._remainsSettled) return { ok: false, msg: '已结算或无此人' };
    opts = opts || {};
    if (!opts.ignoreActiveLoot && S.stage && (S.stage.deadUid === deadP.uid) && S.stage.type === 'combat') return { ok: false, msg: '搜身尚未结束' };
    const grave = (S.graves || []).find(g => g.id === deadP.graveId || g.personUid === deadP.uid);
    let moved = 0;
    const remainSilver = Number(deadP.silver || 0);
    if (remainSilver > 0) {
      const dropSilver = +(remainSilver * 0.3).toFixed(2);
      deadP.silver = +(remainSilver - dropSilver).toFixed(2);
      if (grave) { grave.silverLeft = +(grave.silverLeft || 0) + dropSilver; }
    }
    if (Array.isArray(deadP.inv) && deadP.inv.length) {
      const keep = [];
      deadP.inv.forEach(it => {
        if (it.id === 'item_shenxian_ling' || it.id === 'item_bottle' || it.id === 'book_sun_notes') { keep.push(it); return; }
        if (grave) grave.buriedItems.push(Object.assign({}, it));
        moved++;
      });
      deadP.inv = keep;
    }
    deadP._remainsSettled = true;
    return { ok: true, moved };
  }

  // NPC 韩立离谷后的公开行踪（不改 hl.location 内部挂载点，只供玩家可见的在场名单、对话拦截与故人去向读取）
  // 对齐 P2 官方年历：越历 8 年（S.day = 8*365，韩立 18 岁）离开七玄门入黄枫谷
  function hanLiWhereabouts(S) {
    const hl = S.people && S.people.npc_hanli;
    if (!hl || hl.dead || S.playerUid === 'npc_hanli') return { away: false, publicText: '' };
    if (S.day < 8 * 365) return { away: false, publicText: '' };
    const publicText = S.day < 11 * 365
      ? '已离神手谷赴越国仙门，据传闻拜入了黄枫谷'
      : (S.day < 21 * 365 ? '在越国仙门潜心修行，多年未曾踏足镜州' : '早已离开镜州故土二十余载，只余故人偶尔提起');
    return { away: true, publicText };
  }

  FRX.Engine.State = {
    createWorld, makePersonFromTemplate, createCustomCharacter, rootRumorFor, uidGen, createFighter,
    ageOf, me, addItem, countItem, removeItem, setShenxianOwner, transferBottle, addLifeLog, formatDay, yearNumOfDay,
    ensurePersonFields, hydrateState, archiveColdDead, addLifeLedger, learnSecret, transferL1Item,
    ZHUJI_BATCH_ORDER, ensureZhujiLedger, grantZhujiPill, consumeZhujiBatch, syncZhujiBagLedger, settleCorpseRemains, hanLiWhereabouts
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
