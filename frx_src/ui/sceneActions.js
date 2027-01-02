/* 自由处境下的热点行为、底部“当下可做之事”卡片与抽屉面板逻辑（纯前端桥接，核心变化全部走正式 Actions/Stages） */
(function (root) {
  'use strict';
  const FRX = root.FRX = root.FRX || {};
  FRX.UIScene = {};
  const Sref = () => FRX.Engine.State;
  const Laws = () => FRX.Engine.Laws;
  const Clock = () => FRX.Engine.Clock;
  const Actions = () => FRX.Engine.Actions;
  const Stages = () => FRX.Stages;

  function me(S) { return S.people[S.playerUid]; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  // ==================== 百草园轻量 SVG+CSS 药田动效模块 ====================
  // 特效只存在前端内存队列：操作成功后写入，抽屉重绘后自动播放，约 2 秒后仅清理特效层 DOM（不重绘整块面板）
  const FARM_FX = {};
  function syncFarmFxClocks() {
    try {
      if (typeof performance === 'undefined' || typeof document.getAnimations !== 'function') return;
      const now = performance.now();
      Object.keys(FARM_FX).forEach(key => {
        const f = FARM_FX[key];
        const box = document.querySelector(`.farm-scene[data-fx-key="${key}"]`);
        if (!f || !box) return;
        const elapsed = now - f.createdAt;
        box.querySelectorAll('.plant-anim').forEach(g => {
          // 仅对纯滴特效中的暴涨动画校时（摇摆动画不受干扰则无碍）
          if (box.classList.contains('has-pure-fx')) g.getAnimations().forEach(a => { a.currentTime = elapsed; });
        });
        box.querySelectorAll('.farm-fx-layer, .farm-fx-layer *').forEach(el => {
          el.getAnimations({ subtree: true }).forEach(a => { a.currentTime = elapsed; });
        });
      });
    } catch (_) {}
  }
  function triggerFarmFx(scope, idx, kind, label) {
    const key = scope + '_' + idx;
    const stamp = Date.now() + Math.random();
    FARM_FX[key] = { kind, label: label || '', stamp, createdAt: typeof performance !== 'undefined' ? performance.now() : Date.now() };
    setTimeout(() => {
      if (FARM_FX[key] && FARM_FX[key].stamp === stamp) {
        delete FARM_FX[key];
        try {
          document.querySelectorAll(`.farm-scene[data-fx-key="${key}"]`).forEach(box => {
            const layer = box.querySelector('.farm-fx-layer');
            if (layer) layer.remove();
            box.classList.remove('has-pure-fx');
          });
        } catch (_) {}
      }
    }, 2500);
  }
  FRX.UIScene.syncFarmFxClocks = syncFarmFxClocks;
  function soilTone(m) {
    const t = Math.max(0, Math.min(1, Number(m || 0) / 100));
    const a = [176, 152, 116], b = [96, 74, 54];
    const c = a.map((v, i) => Math.round(v + (b[i] - v) * t));
    return 'rgb(' + c.join(',') + ')';
  }
  function onePlant(x, s, st, leaf, tip, wilt, cls) {
    // 每株药分定位外层 g（translate/scale 固定）与动画内层 g（CSS transform 不冲突）
    let inner = '';
    if (wilt) {
      inner = `<path d="M0,0 Q-8,-12 -22,-16 Q-16,-4 0,0Z" fill="#b39a50"/><path d="M0,0 Q10,-14 24,-14 Q16,-3 0,0Z" fill="#a88e44"/><path d="M0,0 Q-2,-18 -12,-24" stroke="#9b7f3c" stroke-width="2.4" fill="none"/>`;
    } else if (st === 0) {
      inner = `<path d="M0,0 Q-10,-14 -16,-22 Q-4,-22 0,-7Z" fill="${leaf}"/><path d="M0,0 Q10,-14 16,-22 Q4,-22 0,-7Z" fill="${leaf}"/><ellipse cx="0" cy="-16" rx="3.6" ry="5" fill="${tip}" opacity="0.85"/>`;
    } else if (st === 1) {
      inner = `<path d="M0,0 Q-18,-14 -26,-32 Q-10,-26 0,-6Z" fill="${leaf}"/><path d="M0,0 Q18,-14 26,-32 Q10,-26 0,-6Z" fill="${leaf}"/><path d="M0,-2 Q-8,-24 -9,-40 Q2,-28 1,-4Z" fill="${tip}" opacity="0.9"/><path d="M0,-2 Q8,-24 11,-38 Q2,-28 1,-4Z" fill="${leaf}"/>`;
    } else {
      inner = `<path d="M0,0 Q-24,-16 -34,-38 Q-14,-30 -2,-8Z" fill="${leaf}"/><path d="M0,0 Q24,-16 34,-38 Q14,-30 2,-8Z" fill="${leaf}"/><path d="M0,-2 Q-15,-26 -19,-48 Q-3,-34 0,-8Z" fill="${leaf}"/><path d="M0,-2 Q15,-26 19,-48 Q3,-34 0,-8Z" fill="${leaf}"/><path d="M0,0 Q-3,-32 0,-56 Q4,-32 1,0Z" fill="${tip}" opacity="0.88"/>`
        + `<path d="M0,-22 Q-1,-54 0,-72" stroke="#557044" stroke-width="2.2" fill="none"/><circle cx="0" cy="-73" r="${st === 3 ? 5.5 : 4}" fill="${tip}"/>`
        + (st === 3 ? `<circle cx="-6" cy="-67" r="3.4" fill="${tip}"/><circle cx="6" cy="-67" r="3.4" fill="${tip}"/><path d="M-24,-26 Q-12,-32 -4,-20 M24,-26 Q12,-32 4,-20" stroke="#e8c55a" stroke-width="1.2" fill="none" opacity="0.85"/>` : '');
    }
    return `<g transform="translate(${x},104) scale(${s})"><g class="plant-anim ${cls}">${inner}</g></g>`;
  }
  function farmFxInnerHtml(activeFx) {
    let fxHtml = '';
    if (activeFx) {
      if (activeFx.kind === 'water' || activeFx.kind === 'flush') {
        const drops = [22, 36, 50, 64, 78].map((l, i) => `<span class="fx-drop" style="left:${l}%;animation-delay:${i * 0.05}s"></span>`).join('');
        const ripples = [0, 1, 2].map(i => `<span class="fx-ripple" style="animation-delay:${0.45 + i * 0.12}s"></span>`).join('');
        fxHtml = drops + ripples + `<div class="fx-gain-text is-water">${esc(activeFx.label || '水分充盈')}</div>`;
      } else if (activeFx.kind === 'pure' || activeFx.kind === 'dilute') {
        const motes = [[-34, '-30px'], [-18, '-46px'], [18, '-42px'], [34, '-26px'], [0, '-54px']].map((m, i) => `<span class="fx-particle" style="left:calc(50% + ${m[0]}px);animation-delay:${0.85 + i * 0.08}s;--dx:${m[1]}"></span>`).join('');
        fxHtml = `<span class="fx-greendrop"></span><span class="fx-green-burst"></span><span class="fx-gold-ring"></span>` + motes + `<div class="fx-gain-text">${esc(activeFx.label || '药力暴涨')}</div>`;
      } else {
        const motes = [[-26, '-24px'], [-12, '-12px'], [12, '12px'], [26, '26px'], [0, '-8px']].map((m, i) => `<span class="fx-particle" style="left:calc(50% + ${m[0]}px);background:${activeFx.kind === 'zha' ? '#d87b3c' : '#c9a24c'};animation-delay:${i * 0.06}s;--dx:${m[1]}"></span>`).join('');
        fxHtml = motes + `<div class="fx-gain-text" style="font-size:16px;color:#8b5e24;">${esc(activeFx.label || '')}</div>`;
      }
    }
    return fxHtml ? `<div class="farm-fx-layer">${fxHtml}</div>` : '';
  }
  function plotSceneSig(pl) {
    const ageY = pl.herbId ? pl.ageDays / 365 : 0;
    const st = !pl.herbId ? -1 : (ageY >= 100 ? 3 : (ageY >= 25 ? 2 : (ageY >= 1.5 ? 1 : 0)));
    return [pl.herbId || '', st, pl.wilt ? 1 : 0].join('|');
  }
  function syncFarmFxLayerOnly(sceneEl, fxKey) {
    if (!sceneEl) return;
    const fx = FARM_FX[fxKey] || null;
    const wantStamp = fx ? String(fx.stamp) : '';
    const curStamp = sceneEl.getAttribute('data-fx-stamp') || '';
    const isPure = !!(fx && (fx.kind === 'pure' || fx.kind === 'dilute'));
    if (isPure !== sceneEl.classList.contains('has-pure-fx')) sceneEl.classList.toggle('has-pure-fx', isPure);
    if (wantStamp !== curStamp) {
      const oldL = sceneEl.querySelector('.farm-fx-layer');
      if (oldL) oldL.remove();
      if (fx) sceneEl.insertAdjacentHTML('beforeend', farmFxInnerHtml(fx));
      sceneEl.setAttribute('data-fx-stamp', wantStamp);
    }
  }
  function plotSceneHtml(pl, idx, scope) {
    const fxKey = scope + '_' + idx;
    const activeFx = FARM_FX[fxKey] || null;
    const ageY = pl.herbId ? pl.ageDays / 365 : 0;
    const st = !pl.herbId ? -1 : (ageY >= 100 ? 3 : (ageY >= 25 ? 2 : (ageY >= 1.5 ? 1 : 0)));
    const wilt = !!pl.wilt;
    const tone = soilTone(pl.moisture);
    const palette = pl.herbId === 'herb_huanglong' ? ['#6b8a3a', '#d7a33c'] : (pl.herbId === 'herb_sanwu' ? ['#3d6e5a', '#7c5e91'] : (pl.herbId === 'herb_ku' ? ['#365d50', '#d7a9a2'] : ['#3c7b59', '#d4a443']));
    const leaf = palette[0], tip = palette[1];
    const pos = [[34, 0.8], [72, 0.92], [110, 1.1], [148, 0.92], [186, 0.8]];
    const plants = st >= 0 ? pos.map((p, i) => onePlant(p[0], p[1], st, leaf, tip, wilt, 'slow-' + (i % 3))).join('') : '';
    const isPureFx = activeFx && (activeFx.kind === 'pure' || activeFx.kind === 'dilute');
    const isCent = st === 3;
    const fxLayerHtml = farmFxInnerHtml(activeFx);
    return `<div class="farm-scene${isPureFx ? ' has-pure-fx' : ''}" data-fx-key="${fxKey}" data-fx-stamp="${activeFx ? activeFx.stamp : ''}">
      <svg viewBox="0 0 220 138" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="farmSky_${fxKey}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${pl.kind === 'spirit' ? '#e3efe9' : '#eef1e6'}"/><stop offset="100%" stop-color="${pl.kind === 'spirit' ? '#c8dcd0' : '#d3ddcb'}"/></linearGradient>
          <radialGradient id="farmGlow_${fxKey}"><stop offset="0%" stop-color="#f7d96b" stop-opacity="0.75"/><stop offset="100%" stop-color="#f7d96b" stop-opacity="0"/></radialGradient>
        </defs>
        <rect x="0" y="0" width="220" height="138" fill="url(#farmSky_${fxKey})"/>
        <path d="M0,72 Q28,38 64,60 T130,50 T220,64 L220,100 L0,100Z" fill="#7ea18d" opacity="0.34"/>
        <path d="M0,84 Q55,58 112,78 T220,74 L220,102 L0,102Z" fill="#4f7b67" opacity="0.32"/>
        <!-- 竹篱 -->
        <g stroke="#8a754d" stroke-width="1.4" opacity="0.62"><path d="M0,82 L220,80 M0,89 L220,87"/><path d="M18,76 L18,96 M56,75 L56,95 M96,74 L96,94 M136,75 L136,95 M176,74 L176,94 M210,74 L210,94"/></g>
        <!-- 田垄与泥土 -->
        <path class="soil-fill-path" d="M-10,96 Q110,84 230,96 L230,146 L-10,146Z" fill="${tone}"/>
        <path d="M0,112 Q110,103 220,112 M0,126 Q110,120 220,126" stroke="rgba(58,40,22,0.28)" stroke-width="2.2" fill="none"/>
        ${isCent && !wilt ? `<ellipse cx="110" cy="105" rx="82" ry="16" fill="url(#farmGlow_${fxKey})" class="farm-aura-glow"/><g class="farm-aura-ring" opacity="0.7"><circle cx="110" cy="68" r="44" fill="none" stroke="#d9ab3b" stroke-width="1.3" stroke-dasharray="5 5"/><circle cx="110" cy="68" r="36" fill="none" stroke="#e6c464" stroke-width="1" stroke-dasharray="2 6"/></g>` : ''}
        ${plants}
        ${pl.herbId && pl.moisture < 25 ? `<g transform="translate(196,22)"><rect x="-20" y="-10" width="40" height="17" rx="3" fill="#b54836"/><text x="0" y="2" text-anchor="middle" font-size="10" fill="#fff" font-family="sans-serif">缺水</text></g>` : ''}
      </svg>
      <div class="farm-age-tag ${isCent ? 'is-centenarian' : ''}">${pl.herbId ? (isCent ? '百年灵药 · ' + Math.floor(ageY) + '年' : '药龄 ' + (Math.round(ageY * 10) / 10) + ' 年') : '空畦待种'}</div>
      <div class="farm-moist-tag">${pl.kind === 'spirit' ? '灵田' : '凡田'} · 土润 ${Math.round(pl.moisture)}%</div>
      ${fxLayerHtml}
    </div>`;
  }

  // ==================== 热点点击处理 ====================
  // ctx 提供：toast(msg)、refresh()、openDrawer(type, data)、closeDrawer()
  function hotspotClick(S, action, data, ctx) {
    const p = me(S);
    switch (action) {
      case 'openFarm': ctx.openDrawer('farm', { scope: p.location === 'wuli' ? 'wuli' : 'shenshou' }); break;
      case 'openVillageFarm': ctx.openDrawer('farm', { scope: 'wuli' }); break;
      case 'openRoom': ctx.openDrawer('cultivate', {}); break;
      case 'openMoHouse': {
        const mo = S.people.npc_mo;
        if (mo.dead) {
          const hasUnread = Sref().countItem(p, 'token_mo_letter') === 0 && !S.world.moLootedByOther && S.world.moStage === 'mo_dead_early';
          if (hasUnread) {
            // 墨寿元尽死于后屋、遗物未搜
            ctx.openDrawer('moRoomAfter', {});
          } else {
            ctx.toast('墨大夫后屋早已搬空落了锁，檐下结满了蛛网。');
          }
          break;
        }
        // 墨活着：若到了虫丸或摊牌时机给醒目提醒
        ctx.openDrawer('moRoomDoor', {});
        break;
      }
      case 'openBackHill': ctx.openDrawer('backHill', {}); break;
      case 'openShop': ctx.openDrawer('shop', { shopId: data || 'pharmacy' }); break;
      case 'openTeaHouse': {
        const r = Actions().teaListen(S);
        ctx.toast(r.msg);
        // 顺带显示听到了哪句风声
        openHearingNote(S, r.first + (r.second ? '\n\n' + r.second : ''), ctx);
        break;
      }
      case 'openSquare': Stages().LifeNpc.openDialogue(S, 'npc_lifeiyu'); ctx.refresh(); break;
      case 'openHall': ctx.openDrawer('hall', {}); break;
      case 'openHomeVillage': villageHomeVisit(S, ctx); break;
      case 'openBurialTree': ctx.openDrawer('stash', { node: 'wuli' }); break;
      case 'openMoManorHall': Stages().WorldStages.enterYanTalk(S); ctx.refresh(); break;
      case 'openInn': innRestMenu(S, ctx); break;
      case 'openTravelFromHere': ctx.switchTab('map'); break;
      case 'openTaiNan': ctx.openDrawer('taiNan', { tab: (typeof data === 'string' && data) || 'market' }); break;
      case 'openSectLife': ctx.openDrawer('sectLife', { tab: (typeof data === 'string' && data) || 'overview' }); break;
      case 'openBaiyaoFarm': ctx.openDrawer('farm', { scope: 'baiyao' }); break;
      default: ctx.toast('此处眼下没有特别的动静，你可以看看下方能做的事。');
    }
  }

  function openHearingNote(S, txt, ctx) {
    ctx.openCustomModal('茶棚风闻 · 听来的话', `<div style="font-size:15px;line-height:2;padding:6px 0;white-space:pre-wrap;">${esc(txt)}</div><div style="font-size:12.5px;color:#7d7264;margin-top:10px;">江湖话真真假假，已记入「手札·听闻」中的《听闻录》，不信不猜，日后可自己慢慢印证。</div>`);
  }

  function villageHomeVisit(S, ctx) {
    const p = me(S);
    const isHan = S.mode === 'hanli' && p.isHanLi;
    Clock().advanceDays(S, 3, {});
    p.hp = p.maxHp; p.mp = p.maxMp;
    Sref().addItem(p, 'pill_bigu', 2);
    ctx.toast(isHan ? '你回五里沟住了三日，娘给你擀了手擀面，爹把攒了许久的鸡蛋煮给你吃。临走时塞了你两个布包，人间烟火最暖人心。' : '韩家老两口都是厚道庄稼人，见你面善留你在家里歇了三日，煮了热乎乎的菜粥招待你，临走硬塞给你两粒辟谷丸。');
    Sref().addLifeLog(S, p.uid, isHan ? '回了五里沟一趟，陪爹娘吃了三天家常饭。爹娘老了许多，送你到村口时娘一直在抹眼泪。' : '在五里沟韩家小院歇脚三日，韩父韩母待人真诚厚道。');
    ctx.refresh();
  }

  function innRestMenu(S, ctx) {
    ctx.openCustomModal('悦来客栈 · 歇脚打尖', `
      <p style="font-size:14.5px;line-height:1.85;">店小二热情招呼：“客官，上房一日一两二钱银子，包热水与早晚粗茶淡饭。您要歇几天？”</p>
      <div style="display:grid;gap:10px;margin-top:12px;">
        <button class="act-card" data-inn="3"><span class="ac-title">歇脚三日 · 花 1.5 两</span><span class="ac-sub">调养气血与真元回满，听大堂南来北往客商聊嘉元城消息</span></button>
        <button class="act-card" data-inn="15"><span class="ac-title">长住半月 · 花 6 两</span><span class="ac-sub">安心打坐潜修半月并打听独霸山庄与欧阳飞天动向</span></button>
      </div>`, (rootEl, close) => {
      rootEl.querySelectorAll('[data-inn]').forEach(b => b.onclick = () => {
        const d = Number(b.getAttribute('data-inn'));
        const cost = d === 3 ? 1.5 : 6;
        const p = me(S);
        if (p.silver < cost) { ctx.toast('囊中羞涩，连房钱都不够，掌柜只好看你一眼让你去檐下柴房对付。'); return; }
        p.silver = +(p.silver - cost).toFixed(1);
        Actions().advanceTime(S, d, 'cultivate', { autoPill: false });
        p.hp = p.maxHp; p.mp = p.maxMp;
        FRX.Engine.Actions.pushRumorToPlayer(S, '悦来客栈客商议论：“墨府那位严夫人这两天又请了好几拨江湖好汉，听说是为了对付独霸山庄那个号称怒狮的庄主欧阳飞天！那可是横练霸王甲的武道宗师，寻常刀剑根本砍不动，谁要是能帮墨府除掉这人，保准一辈子荣华富贵。”', true, '嘉元城');
        close();
        ctx.toast('你在客栈舒舒服服歇了几日，气血精力尽复，还从邻桌商队嘴里听来了墨府的新动静。');
        ctx.refresh();
      });
    });
  }

  // ==================== 底部「当下可做之事」动态卡片 ====================
  function buildActionCards(S) {
    const p = me(S);
    const loc = p.location;
    const cards = [];
    const add = (key, title, sub, opts) => cards.push(Object.assign({ key, title, sub }, opts || {}));

    // 灵田与主修行路径（优先放在前几位）
    if (loc === 'shenshou' || loc === 'wuli') {
      add('farm', loc === 'shenshou' ? '打理百草园药畦' : '耕种村后自留薄田', loc === 'shenshou' ? ('四畦药田浇水配肥、收获灵药交公账或留作炼丹' + (Laws().hasBottle(S, p) ? (Laws().isBottleMastered(S) ? '；小绿瓶绿液能催熟百年药龄' : '；小绿瓶的底细还没摸清') : '')) : '村后薄田浇水配肥，老老实实种庄稼补贴家用', { meta: ['四畦农事', '浇水配肥收药'] });
      add('cultivate', p.layer >= 1 ? '回药庐打坐修炼 / 炼丹' : '闭门练功 · 冲关引气', p.layer >= 1 ? '吐纳增长真元、开炉炼黄龙丹/金髓丸、研读札记' : '引气入体方能踏上仙路，修炼与服丹冲关都在这里', { meta: ['吐纳增真元', '炼丹产丹渣'] });
      add('backHill', '去后山老林探一探', loc === 'shenshou' ? ('采药、埋玉盒藏物' + (p.uid !== 'npc_hanli' ? '，或者去瞧瞧韩立药田里的秘密……' : '，布置自己的隐秘药园')) : '山野采药，也能把要紧物件埋进土里留给后世');
    }

    if (loc === 'shenshou') {
      add('martial', '习武强身 · 凡人拳脚刀剑', '学外门拳脚与象甲功护体，或找厉飞雨用止痛散换七绝堂功夫（前期就能练）', { meta: ['耗体力', '不耗真元'] });
      add('moHouse', p.uid === 'npc_hanli' ? '墨大夫后屋 · 给师父请安' : '墨大夫后屋 · 登门拜见', S.people.npc_mo.dead ? '后屋已经没了主人，可进去翻找墨大夫生前遗物与那封信' : (p.chongwan ? '你腹中还有他的虫毒未除！去摊牌求药或再探口风' : ((p.moDoubt || 0) >= 35 ? '照常去交账请安，也看看师父今日气色与问话如何' : '去给师父请安交账、请他搭脉授功——墨师父今日泡了参茶，等着弟子回去呢')), { danger: !!p.chongwan, meta: S.people.npc_mo.dead ? ['翻检遗物'] : (p.chongwan ? ['虫毒未解 · 凶险', '求药窗口'] : ['交账请安', '搭脉授功']) });
    }

    if (loc === 'qingniu') {
      add('shop_pharmacy', '去回春堂找孙药师', '买药草种子、养精丹与引气散，或把手中药材变现', { meta: ['药材丹药铺', '药材可变现'] });
      add('shop_smith', '铁匠暗器铺置办防身行头', '买精钢短刃、透骨铁莲子、乌头毒粉、白玉盒与黄铜瓶');
      add('teaListen', '悦来茶棚泡壶茶听风声', '收三条或真或假的江湖情报进《听闻录》，不花几个钱');
      add('npc_lifeiyu_visit', '出门看看能不能碰上熟人', '附近的乡邻药童各有故事，登门照面聊上几句');
    }

    if (loc === 'caimen') {
      add('wolfWar', '彩霞山局势 · 演武场与山门', S.world.wolfWar.state === 'erupted' ? '野狼帮正在攻山！厮杀声震天，前方已是血海一片——' : '拜访厉飞雨切磋武艺，或去议事正殿看看门内有什么风声', { danger: S.world.wolfWar.state === 'erupted' });
      add('hall', '去议事正殿见七玄门马副门主', S.world.shenxianLing.ownerId === p.uid ? '【升仙令在你手里！】持此古令可请七玄门呈报仙门求仙缘' : '领门内杂役赏钱，查探野狼帮与仙门传闻');
      add('cultivate', '寻一间清静客房静修', '借七玄门后山地脉灵气打坐吐纳、炼制丹药');
    }

    if (loc === 'jiayuan') {
      add('yanHall', '【墨府正门】求见严氏夫人', me(S).yindu ? '你身负至阴寒毒，暖阳宝玉是唯一的救命稻草！' : '墨府近日被欧阳飞天逼迫，传闻府中有一块极珍贵的暖阳宝玉', { danger: !!me(S).yindu, special: true });
      add('ambush_ouyang', '潜赴独霸山庄寻欧阳飞天', S.people.npc_ouyang.dead ? '怒狮欧阳飞天已经伏诛（墨府之围已解）' : '独霸山庄庄主、横练霸王甲的凡人武道宗师——杀他可换墨府重谢（霸王甲极耐刀剑，备好符箓法器或先与严氏谋定再来，凶险）', { danger: !S.people.npc_ouyang.dead });
      add('inn', '城外悦来客栈歇脚打听', '花些银钱住店养伤回气，从商队口中套嘉元城与墨府的情报');
    }

    if (loc === 'wuli') {
      add('home_visit', '去韩家小院看望爹娘 / 乡邻', '吃顿热乎农家饭，修整气血，感受凡间岁月的安稳');
      add('stash', '村口老槐树下埋宝 / 私标', '查看前世留下的白玉盒、朱笔私标，或给未来留个后手');
    }

    if (loc === 'taiNan') {
      add('s1_tn_market', '逛太南小会灵石坊市', '火弹符、飞剑法器、丹药瓷瓶与旧货破布——灵石说话；也能把药材折价换灵石、与银楼兑银', { special: true, meta: ['灵石交易', '小会行情'] });
      add('s1_tn_tea', '去溪畔茶肆喝茶交游', '万小山灵根之说、苦桑大师制符课、偷技风波与热心过头的青纹……人心的两面都在茶里泡着', { meta: ['灵根常识', '两面人心'] });
      add('s1_tn_fair', '探听升仙大会与入派门路', '越国七派收录榜文、升仙令引荐门路，或无令散修去搏外围资格擂台', { meta: ['七派门路', '入派选择'] });
      add('cultivate', '在太南山麓僻静处修炼吐纳', '吐纳增长真元，或开炉炼制黄龙丹、金髓丸积攒灵丹', { meta: ['吐纳增真元', '炼丹'] });
    }

    if (loc === 'huangfeng') {
      add('s1_hf_overview', '执事殿差事与宗门告示栏', '核对弟子名籍、领取月例灵石、交差攒贡献，读宗门告示与坊间风声', { special: true, meta: ['仙门名籍', '月例差事'] });
      add('s1_baiyao_farm', '去百药园照管灵田', '在百药园种灵草、向马园主交公药换贡献与好感（马园主非七玄门马副门主）', { meta: ['百药园', '灵草种植'] });
      add('s1_hf_yuelu', '岳麓殿借地肺之火炼丹', '翻查许老藏室典籍，租精纯地火催炉炼丹（每炉成丹率+12%）', { meta: ['地肺之火', '许老典籍'] });
      add('s1_hf_wanbao', '逛万宝楼 · 看镇楼金光砖', '灵石货架买灵籽符箓飞剑；也可筹备两株千年灵药与田卜离换镇楼金光砖符宝（仅此一件）', { meta: ['田卜离', '金光砖符宝'] });
      add('s1_hf_wild', '查谷外归途山林风声', '密林深处近来不太平——若修为已至炼气十一层，可在那里做出不同的抉择', { danger: true, meta: ['林道风声', '量力而行'] });
      add('cultivate', '回洞府或静室吐纳修炼', '借黄枫谷灵气打坐冲关、开炉炼丹', { meta: ['吐纳增真元', '丹炉炼药'] });
    }

    if (loc === 'tianxing') {
      add('s3_tx_secret', '天星宗炼器长街与深巷秘店', '买机关傀儡兽、铁精与紫桂花老桩；深巷秘店有一套无人识货的残阵在等有缘人', { special: true, meta: ['傀儡灵材', '秘店残阵'] });
      add('s3_tx_qi', '齐氏炼器铺面 · 拜访齐云霄', '结识天星宗齐氏炼器子弟，立五年之约托付残阵改良，听他提起辛姑娘的病', { meta: ['齐云霄', '五年之约'] });
      add('s3_tx_lin', '外街傀儡匠茶摊 · 千竹教风声', '满手老茧的老傀儡匠知道内乱的秘密；林少主的夺舍局也在暗中张开', { danger: true, meta: ['千竹教傀儡', '大衍决线索'] });
      add('cultivate', '在元武国坊市会馆静室修炼', '炼气或筑基吐纳真元、温养法力', { meta: ['筑基真元', '吐纳温养'] });
    }
    if (loc === 'huangfeng' && p.realm === '筑基') {
      cards.splice(Math.min(2, cards.length), 0, { key: 's3_hf_estate', title: '灵眼之泉洞府 · 田亩布阵与古方', sub: '开辟或经营你的筑基根基：灵泉闭关、私田种药催千年紫桂、布颠倒五行阵与参解古篆', meta: ['灵泉闭关', '洞府灵田'] });
    }

    // 全局紧急特殊行动（不论在哪都顶到最前）
    if (S.world.wolfWar.state === 'erupted' && (loc === 'caimen' || loc === 'shenshou')) {
      cards.unshift({ key: 'enter_war', title: '【彩霞山血战】踏入野狼帮大战战场！', sub: '数千人厮杀的修罗场已经展开——你可以建功、夺宝，也可能把命留在断魂坡。', danger: true, badge: '正在激战' });
    }
    if (me(S)._holdWarmJade) {
      cards.unshift({ key: 'use_stolen_jade', title: '【怀里有暖阳宝玉】立刻温养三日解厄', sub: '趁严府还没追兵赶上来，马上用宝玉拔毒！', special: true });
    }
    // 就近登门照面对话卡入口（如神手谷遇到韩立、嘉元城遇到人物）
    const nearby = Stages().LifeNpc.availableNpcsAt(S, loc).filter(x => x.person && x.uid !== 'npc_mo' && x.uid !== 'npc_yanshi');
    if (nearby.length && loc !== 'qingniu') {
      const pick = nearby.find(x => x.uid === 'npc_hanli' && loc === 'shenshou') || nearby[0];
      add('npc:' + pick.uid, '登门照面：与' + pick.name + '说说话', '他就在左近，去打个招呼聊聊近况（花一日光阴）');
    }

    // 通用收尾：看舆图走路与行藏
    add('open_map', '摊开「山河舆图」启程赶路', '去看其它城池山谷：每一里山路都要花真实天数与盘缠', { meta: ['按里程耗日', '需付盘缠'] });
    return cards.slice(0, 6);
  }

  // 处理底部卡片动作（返回 true 表示已处理并刷新）
  function runCardAction(S, key, ctx) {
    const p = me(S);
    switch (key) {
      case 'farm': ctx.openDrawer('farm', { scope: p.location === 'wuli' ? 'wuli' : 'shenshou' }); return;
      case 'cultivate': S.flags = S.flags || {}; S.flags.cultivateTab = 'xiuxian'; ctx.openDrawer('cultivate', {}); return;
      case 'martial': S.flags = S.flags || {}; S.flags.cultivateTab = 'martial'; ctx.openDrawer('cultivate', {}); return;
      case 'backHill': ctx.openDrawer('backHill', {}); return;
      case 'stash': ctx.openDrawer('stash', { node: p.location }); return;
      case 'moHouse':
        if (!S.people.npc_mo.dead) { ctx.openDrawer('moRoomDoor', {}); }
        else ctx.openDrawer('moRoomAfter', {});
        return;
      case 'shop_pharmacy': ctx.openDrawer('shop', { shopId: 'pharmacy' }); return;
      case 'shop_smith': ctx.openDrawer('shop', { shopId: 'smith' }); return;
      case 'teaListen': {
        const r = Actions().teaListen(S);
        ctx.toast(r.msg); ctx.refresh(); openHearingNote(S, r.first + (r.second ? '\n\n' + r.second : ''), ctx);
        return;
      }
      case 'npc_lifeiyu_visit': {
        // 青牛镇遇见孙药师或路人，直接列出可登门照面人物抽屉
        ctx.openDrawer('nearbyPeople', {});
        return;
      }
      case 'wolfWar':
        if (S.world.wolfWar.state === 'erupted') { Stages().WorldStages.enterWolfWar(S); ctx.refresh(); }
        else { Stages().LifeNpc.openDialogue(S, S.people.npc_lifeiyu.dead ? 'npc_mafu' : 'npc_lifeiyu'); ctx.refresh(); }
        return;
      case 'enter_war': Stages().WorldStages.enterWolfWar(S); ctx.refresh(); return;
      case 'hall': ctx.openDrawer('hall', {}); return;
      case 'yanHall': Stages().WorldStages.enterYanTalk(S); ctx.refresh(); return;
      case 'ambush_ouyang':
        if (S.people.npc_ouyang.dead) { ctx.toast('欧阳飞天已经死了，独霸山庄那边再没人能逼迫墨府。'); return; }
        FRX.Stages.Combat.startCombat(S, 'npc_ouyang', {
          title: '独霸山庄潜入 · 硬撼怒狮欧阳飞天', art: 'manor_night', intent: 'kill', chaos: !!p.hasQuHun, safeNode: 'jiayuan',
          intro: '独霸山庄后园的月光被高墙筛成碎影。你刚翻过屋脊伏下身，院中便炸开一声洪钟般的暴喝：“何方鼠辈，敢闯老夫的独霸山庄！”魁梧如铁塔的欧阳飞天大步踏碎庭前青砖，双掌青筋暴起——霸王甲横练已运至极致，寻常刀剑砍上去只怕也要卷刃！'
        });
        ctx.refresh();
        return;
      case 'use_stolen_jade':
        Stages().WorldStages.yanChoose(S, 'warm_jade'); ctx.refresh(); return;
      case 'home_visit': villageHomeVisit(S, ctx); return;
      case 'inn': innRestMenu(S, ctx); return;
      case 's1_tn_market': ctx.openDrawer('taiNan', { tab: 'market' }); return;
      case 's1_tn_tea': ctx.openDrawer('taiNan', { tab: 'tea' }); return;
      case 's1_tn_fair': ctx.openDrawer('taiNan', { tab: 'fair' }); return;
      case 's1_hf_overview': ctx.openDrawer('sectLife', { tab: 'overview' }); return;
      case 's1_baiyao_farm': ctx.openDrawer('farm', { scope: 'baiyao' }); return;
      case 's1_hf_yuelu': ctx.openDrawer('sectLife', { tab: 'yuelu' }); return;
      case 's1_hf_wanbao': ctx.openDrawer('sectLife', { tab: 'wanbao' }); return;
      case 's1_hf_wild': ctx.openDrawer('sectLife', { tab: 'wild' }); return;
      case 's3_tx_secret': ctx.openDrawer('sectLife', { tab: 'tianxing' }); return;
      case 's3_tx_qi': ctx.openDrawer('sectLife', { tab: 'tianxing' }); return;
      case 's3_tx_lin': ctx.openDrawer('sectLife', { tab: 'tianxing' }); return;
      case 's3_hf_estate': ctx.openDrawer('sectLife', { tab: 'estate' }); return;
      case 'open_map': ctx.switchTab('map'); return;
      default:
        if (key.indexOf('npc:') === 0) { Stages().LifeNpc.openDialogue(S, key.slice(4)); ctx.refresh(); }
    }
  }

  // ==================== 抽屉 HTML 渲染器 ====================
  FRX.UIScene.buildActionCards = buildActionCards;
  FRX.UIScene.runCardAction = runCardAction;
  FRX.UIScene.hotspotClick = hotspotClick;
  FRX.UIScene.esc = esc;

  // 各抽屉 HTML 生成（按钮统一带 data-fact 交由 main.js 事件委托处理）
  function farmParts(S, data) {
    const E = esc;
    const p = me(S);

    const scope = data.scope || 'shenshou';
    const plots = S.plots.map((pl, idx) => ({ pl, idx })).filter(x => x.pl.where === scope);
    const seeds = p.inv.filter(it => (FRX.Data.Items[it.id] || {}).cat === 'seed');
    const bottle = S.world.bottle;
    const hasB = Laws().hasBottle(S, p);
    const hasBrassTool = Sref().countItem(p, 'mat_brass_vial') > 0;
    const brass = S.world.brassLiquid && S.world.brassLiquid.count > 0 && S.day < S.world.brassLiquid.expiryDay && S.world.brassLiquid.ownerUid === p.uid;

    const bMastered = Laws().isBottleMastered(S);
    const bStageLabels = { forgotten: '瓶盖死紧打不开 · 用途不明', absorbing: '正在夜夜吸星光蓄露 · 尚未开盖', unsealed: '瓶已开盖 · 一滴绿水药性未明', spilled: '试药残水泼苗 · 等一夜长开验毒' };
    const bottleBanner = (hasB && !bMastered)
      ? `<div class="bottle-banner-card bottle-strip">
          <span class="bbs-ic">${FRX.UIArt && FRX.UIArt.bottleIconHtml ? FRX.UIArt.bottleIconHtml(Laws().bottleStageOf(bottle) !== 'forgotten' && Laws().bottleStageOf(bottle) !== 'absorbing', 'farm-bottle-ic') : ''}</span>
          <div class="bbs-txt"><b>小绿瓶 · ${E(bStageLabels[Laws().bottleStageOf(bottle)] || '来历不明')}</b><span>捡来多年未启的小瓶，未摸清脾气前不拿公田和性命乱试。</span></div>
          <button class="btn-sm zhu" data-fact="openBottleMystery">拿出细究 ›</button>
        </div>` : '';
    const ab = (FRX.Engine.Laws && FRX.Engine.Laws.agriEffects) ? FRX.Engine.Laws.agriEffects(p) : { ag: 20, growMult: 1, nutrientSave: 0, yieldBonus: 0 };
    const headInfo = `<div class="farm-soil-bar">
      <span class="fsb-main"><b>水土</b>：水分+养分</span>
      <span class="fsb-agri" style="font-size:12px;color:#3d5a47;margin:0 6px;" title="农艺靠亲手种满一年并收获来增长（满 1 年 +2，满 3 年 +3）；嫩苗不加收也不长经验">农事手艺 <b>${ab.ag}</b>/100 · 长势 <b>${Math.round((ab.growMult - 1) * 100)}%</b>${(ab.growMult - 1) >= 0 ? '+' : ''} · 养分日耗省 ${Math.round(ab.nutrientSave * 100)}% · 满一年熟药每畦多收 +${ab.yieldBonus} 株</span>
      ${hasB && bMastered ? `<span class="fsb-drop">绿液 <b>${bottle.drops}</b>/3 滴</span>${brass ? ' · <b style="color:#9b7b3e;">黄铜瓶存1滴</b>' : ''}` : ''}
      <details class="fsb-fold"><summary>水土与丹肥细则 ▾</summary><div class="fsb-detail">每畦看<b>水分</b>与<b>养分</b>，丹渣肥猛但积偏性易烧苗（冲水洗田可救）。灵草只宜灵田，凡田种灵草必枯。丹渣肥养分+15但偏性+12，连施三四次极易烧苗，用「冲水洗田」洗土救苗。<b>农事手艺</b>靠种满 1 年以上并亲手收获磨炼（孙药师请教最多教到 70）：长势更快、肥力流失更省；满一年收药时农艺≥40 多保全 1 株完整根茎、≥80 多保全 2 株（凡田基础 2 株、灵田 3 株；嫩苗仍按基础株数收，不算手艺加成）。</div></details>
    </div>` + (() => {
      const curStepForFarm = (() => { try { const _gd = Guide().computeGuide(S); return (_gd && _gd.flowData && _gd.flowData.curStep) || null; } catch (e) { return null; } })();
      if (curStepForFarm && curStepForFarm.id === 'd3') {
        return `<div class="step-tip-banner"><b>眼下这一步怎么做：</b>在下方任意种着草药的畦（不用管年份够不够 3 年，嫩苗也能交公账！）点【收获炼丹药材 / 收嫩苗交公账】收进药篓 → 然后点页面最底部的<b>「去后屋交公账 ›」</b>接力按钮，一口气见师父交差。</div>`;
      }
      if (curStepForFarm && curStepForFarm.id === 'd1') {
        return `<div class="step-tip-banner"><b>眼下这一步怎么做：</b>给任意一畦点两下【浇水】（不花银也不耗时日）。浇满 2 次后底部接力条就会亮起下一步【去修炼 ›】！</div>`;
      }
      return '';
    })() + (() => {
      if (!bMastered || scope !== 'shenshou' || p.layer >= 4) return '';
      const c3 = (hid) => p.inv.filter(x => x.id === hid && x.count > 0 && (x.ageYears || 0.1) >= 3).reduce((s, x) => s + (x.count || 1), 0);
      const swH = c3('herb_sanwu'), hlH = c3('herb_huanglong');
      const readyNow = FRX.Engine.Laws.checkRecipeMaterials(p, 'pill_huanglong').ok;
      const brassAv = S.world.brassLiquid && S.world.brassLiquid.count > 0 && S.day < S.world.brassLiquid.expiryDay;
      const dropsAv = (bottle.drops || 0) + (brassAv ? 1 : 0);
      const needHid = swH < 2 ? 'herb_sanwu' : (hlH < 2 ? 'herb_huanglong' : null);
      const needName = needHid === 'herb_sanwu' ? '三乌草' : '黄龙草';
      const tag = (label, have) => `<span style="display:inline-block;margin:3px 10px 3px 0;padding:3px 9px;border-radius:4px;font-size:12.5px;font-weight:700;${have >= 2 ? 'background:#e5efe7;color:#275438;border:1px solid #9dc3a8;' : 'background:#fbecea;color:#9c2f22;border:1px solid #e3b0a8;'}">${have >= 2 ? '✓ ' : '○ '}${label}（≥3年）：${have}/2 株</span>`;
      let advice = '';
      if (readyNow) {
        advice = `<div style="margin-top:6px;color:#23533a;font-weight:700;">两味主料已备齐！直接开炉炼第一炉黄龙丹（首炉逢百年灵药必成丹，服后可冲四层）。</div>
        <div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap;"><button class="btn-sm zhu-solid" data-fact="goCultivateNow">去药庐开炉炼丹 ›</button></div>`;
      } else if (dropsAv > 0 && needHid) {
        advice = `<div style="margin-top:6px;color:#5c4a2e;line-height:1.75;">瓶中可用绿液 <b>${dropsAv}</b> 滴。现在最该补的是<b style="color:#a63a2b;">「${needName}」</b>：请在下方种着<b>${needName}</b>的药畦点红框【纯滴绿液】（添足百年药龄后，每畦收成足够配齐丹料），再点【收获炼丹药材】。别把绿液点在苦莲花上。</div>`;
      } else {
        advice = `<div style="margin-top:6px;color:#5c4a2e;line-height:1.75;">瓶中绿液暂时 0 滴（每 7 个晴夜才凝 1 滴）。可以先把水份浇足，或去药庐静修几日等绿液凝出来，再来点「${needName}」那一畦。</div>
        <div style="margin-top:8px;"><button class="btn-sm zhu" data-fact="goCultivateNow">先去药庐静修等凝露 ›</button></div>`;
      }
      window.__frxFarmNeedHid = needHid;
      return `<div class="recipe-target-board" style="margin:10px 0 14px;padding:12px 14px;border-radius:7px;background:#faf6ec;border:1px solid #c9b88f;">
        <div style="font-size:14px;font-weight:700;color:#2f4f4f;margin-bottom:5px;">炼第一炉黄龙丹 · 集料进度板 <span style="font-weight:400;font-size:12px;color:#6e6253;">（一炉要两种草各 2 株，滴一畦只出一种）</span></div>
        <div>${tag('三乌草', swH)}${tag('黄龙草', hlH)}</div>
        ${advice}
      </div>`;
    })();

    const plotCards = plots.map(({ pl, idx }) => {
      const herb = pl.herbId ? FRX.Data.Items[pl.herbId] : null;
      const ageY = Math.round(pl.ageDays / 365 * 10) / 10;
      return `<div class="plot-card" data-plot-idx="${idx}" data-plot-sig="${plotSceneSig(pl)}">
        <h5>${E(pl.name)} <span class="badge-stat ${pl.wilt ? 'warn' : ''}">${pl.wilt ? '病蔫烧根' : (pl.kind === 'spirit' ? '灵田' : '凡田')}</span></h5>
        <div class="pc-body">
          <div class="pc-art">${plotSceneHtml(pl, idx, scope)}</div>
          <div class="pc-info">
            <div class="plot-age-line" style="font-size:13.5px;color:#2f4f4f;font-weight:bold;">${herb ? E(herb.name) + ' · 约 ' + ageY + ' 年药龄' : '空畦 · 尚未下种'}</div>
            <div class="plot-bars">
              <div><span class="moist-label">水分 ${Math.round(pl.moisture)}%</span><div class="mini-track"><div class="mini-fill moist-fill" style="width:${Math.min(100, pl.moisture)}%"></div></div></div>
              <div><span class="nutri-label">养分 ${Math.round(pl.nutrient)}% · 丹渣偏性 ${Math.round(pl.zhaBias || 0)}</span><div class="mini-track"><div class="mini-fill nutri-fill" style="width:${Math.min(100, pl.nutrient)}%;background:#9b7b3e;"></div></div></div>
            </div>
            <div class="plot-ops">
              <button class="btn-sm water-btn" data-fact="waterPlot" data-idx="${idx}">浇水</button>
              <button class="btn-sm" data-fact="fertNormal" data-idx="${idx}">普通粪肥</button>
              <button class="btn-sm" data-fact="fertZha" data-idx="${idx}">撒丹渣肥</button>
              <button class="btn-sm" data-fact="flushPlot" data-idx="${idx}">冲水洗田</button>
              ${hasB && bMastered && pl.herbId ? `<button class="btn-sm ${(p.layer < 4 && scope === 'shenshou' && window.__frxFarmNeedHid === pl.herbId && (bottle.drops || 0) > 0) ? 'zhu plot-pure-rec' : ''}" data-fact="pureDrop" data-idx="${idx}" data-rec="${(p.layer < 4 && scope === 'shenshou' && window.__frxFarmNeedHid === pl.herbId && (bottle.drops || 0) > 0) ? '1' : '0'}">${(p.layer < 4 && scope === 'shenshou' && window.__frxFarmNeedHid === pl.herbId && (bottle.drops || 0) > 0) ? '★ ' : ''}纯滴绿液(+100年)</button>` : ''}
              ${pl.herbId ? `<button class="btn-sm ${ageY >= 3 ? 'zhu harvest-btn' : 'harvest-btn'}" data-fact="harvestPlot" data-idx="${idx}" title="${ageY >= 3 ? '药龄达3年，既可炼丹也可交公账' : '嫩苗未到3年炼丹线，但可收去交公账换赏银'}">${ageY >= 3 ? (scope === 'cave' ? '收获入篓炼丹' : '收获炼丹药材') : (scope === 'cave' ? '收嫩苗入篓' : '收嫩苗交公账')}</button>` : `<button class="btn-sm harvest-btn" data-fact="openSowPicker" data-idx="${idx}">下种 ▾</button>`}
            </div>
          </div>
        </div>
        ${data.sowIdx === idx ? `<div style="margin-top:8px;border-top:1px dashed #cbbda3;padding-top:8px;display:flex;flex-wrap:wrap;gap:5px;">
          ${seeds.length ? seeds.map(sd => `<button class="btn-sm zhu" data-fact="sowSeed" data-idx="${idx}" data-seed="${sd.id}">${E(FRX.Data.Items[sd.id].name)}×${sd.count}</button>`).join('') : ('<span style="font-size:12px;color:#8c8273;">' + (scope === 'baiyao' ? '身上没有灵草籽，去万宝楼买几包青灵草籽吧' : (scope === 'cave' ? '身上没有药种——去天星宗炼器长街买「紫桂花老桩」，或用千年灵草换丹时顺带置办' : '身上没有药种，去回春堂买几包吧')) + '</span>')}
        </div>` : ''}
      </div>`;
    }).join('');

    const extraBar = (bMastered ? `<div class="plot-card" style="margin-top:12px;">
      <b style="font-size:14px;">小绿瓶与黄铜瓶 · 细妙用</b>
      <div class="plot-ops" style="margin-top:8px;">
        ${hasB ? `<button class="btn-sm" data-fact="diluteDrop" data-idx="${plots[0] ? plots[0].idx : 0}">绿液兑水漫灌（全园普浇+1~2年）</button>` : ''}
        ${hasB && hasBrassTool ? `<button class="btn-sm" data-fact="pourBrass">倒一滴进黄铜瓶（存一日）</button>` : ''}
        ${brass ? `<button class="btn-sm" data-fact="waterPlotBrassTip">黄铜液请直接浇田（用纯滴自动先耗黄铜液）</button>` : ''}
        ${hasB ? `<button class="btn-sm" data-fact="drinkLiquid">莽撞直饮一滴绿液……（已知剧毒，切莫尝试）</button>` : ''}
      </div>
    </div>` : '');
    const hmFoot = (scope !== 'baiyao' && scope !== 'cave' && FRX.Engine.Homestead) ? FRX.Engine.Homestead.homesteadPanelHtml(S) : '';
    return { scope, headHtml: headInfo, cardsHtml: plotCards, footHtml: bottleBanner + hmFoot + extraBar, plotList: plots };
    
  }


  // 药田局部补丁：只更新变化的水分/养分/墒情数字/泥土色与触发畦的特效层，绝不重建抽屉或 SVG 植株节点
  function patchFarmBody(bodyEl, S, data) {
    try {
      if (!bodyEl) return false;
      data = data || {};
      const sowStr = String(data.sowIdx == null ? '' : data.sowIdx);
      if (bodyEl.dataset.farmReady !== '1') return false;
      if (bodyEl.dataset.farmScope !== String(data.scope || 'shenshou') || bodyEl.dataset.farmSow !== sowStr) return false;
      const gridEl = bodyEl.querySelector('.farm-grid');
      if (!gridEl) return false;
      const fp = farmParts(S, data);
      const cardsNow = gridEl.querySelectorAll(':scope > .plot-card[data-plot-idx]');
      if (cardsNow.length !== fp.plotList.length) return false;

      // 顶部新功能教学横条/展开大卡：走独立缓存比对（点「三步怎么点」/「×」时正确展开收起，不动下方田景）
      const wantIntro = topIntroHtml(S, 'farm');
      const curIntro = bodyEl.querySelector(':scope > .intro-top-wrap');
      if (bodyEl._topIntroHtml !== wantIntro || (!!curIntro !== !!wantIntro)) {
        if (curIntro) curIntro.remove();
        if (wantIntro) bodyEl.insertAdjacentHTML('afterbegin', wantIntro);
        bodyEl._topIntroHtml = wantIntro;
      }

      // 顶部水土条/集料板：内容变了才局部替换内部 HTML，并保留水土细则展开状态
      const headSlot = bodyEl.querySelector('.farm-head-slot');
      if (headSlot && headSlot._html !== fp.headHtml) {
        const fold = headSlot.querySelector('.fsb-fold');
        const wasOpen = !!(fold && fold.open);
        headSlot.innerHTML = fp.headHtml;
        headSlot._html = fp.headHtml;
        const nf = headSlot.querySelector('.fsb-fold');
        if (nf && wasOpen) nf.open = true;
      }
      const footSlot = bodyEl.querySelector('.farm-foot-slot');
      if (footSlot && footSlot._html !== fp.footHtml) {
        footSlot.innerHTML = fp.footHtml;
        footSlot._html = fp.footHtml;
      }

      // 用离屏临时容器生成新卡模板用于比对，不触碰页面上的真实卡片动画节点
      const tmp = document.createElement('div');
      tmp.innerHTML = fp.cardsHtml;
      const tmpCards = tmp.querySelectorAll('.plot-card[data-plot-idx]');

      fp.plotList.forEach(({ pl, idx }) => {
        const oc = gridEl.querySelector(`.plot-card[data-plot-idx="${idx}"]`);
        const nc = Array.from(tmpCards).find(c => c.getAttribute('data-plot-idx') === String(idx));
        if (!oc || !nc) return;
        const newSig = plotSceneSig(pl);
        const sceneEl = oc.querySelector('.farm-scene');
        if (!sceneEl) return;

        if (oc.getAttribute('data-plot-sig') !== newSig) {
          // 形态跨档/播种/收获等：仅替换这一畦的 .farm-scene，其余畦完全不动
          const wrap = document.createElement('div');
          wrap.innerHTML = nc.querySelector('.farm-scene').outerHTML;
          sceneEl.parentNode.replaceChild(wrap.firstChild, sceneEl);
          oc.setAttribute('data-plot-sig', newSig);
        } else {
          // 纯属性变化（浇水/施肥/洗田等）：只改泥土色、墒情角标与两条数值条，SVG 与植物摇摆动画 100% 不中断
          const soil = oc.querySelector('.soil-fill-path');
          const newSoil = soilTone(pl.moisture);
          if (soil && soil.getAttribute('fill') !== newSoil) soil.setAttribute('fill', newSoil);
          const newMt = nc.querySelector('.farm-moist-tag');
          const mt = oc.querySelector('.farm-moist-tag');
          if (mt && newMt && mt.textContent !== newMt.textContent) mt.textContent = newMt.textContent;
          const ml = oc.querySelector('.moist-label'), nml = nc.querySelector('.moist-label');
          if (ml && nml && ml.textContent !== nml.textContent) ml.textContent = nml.textContent;
          const mf = oc.querySelector('.moist-fill'), nmf = nc.querySelector('.moist-fill');
          if (mf && nmf && mf.style.width !== nmf.style.width) mf.style.width = nmf.style.width;
          const nl = oc.querySelector('.nutri-label'), nnl = nc.querySelector('.nutri-label');
          if (nl && nnl && nl.textContent !== nnl.textContent) nl.textContent = nnl.textContent;
          const nf2 = oc.querySelector('.nutri-fill'), nnf2 = nc.querySelector('.nutri-fill');
          if (nf2 && nnf2 && nf2.style.width !== nnf2.style.width) nf2.style.width = nnf2.style.width;
          syncFarmFxLayerOnly(oc.querySelector('.farm-scene'), (data.scope || 'shenshou') + '_' + idx);
        }
        const ageA = oc.querySelector('.plot-age-line'), ageB = nc.querySelector('.plot-age-line');
        if (ageA && ageB && ageA.innerHTML !== ageB.innerHTML) ageA.innerHTML = ageB.innerHTML;
        const h5a = oc.querySelector('h5'), h5b = nc.querySelector('h5');
        if (h5a && h5b && h5a.innerHTML !== h5b.innerHTML) h5a.innerHTML = h5b.innerHTML;
        const opsA = oc.querySelector('.plot-ops'), opsB = nc.querySelector('.plot-ops');
        if (opsA && opsB && opsA.innerHTML !== opsB.innerHTML) opsA.innerHTML = opsB.innerHTML;
      });
      return true;
    } catch (e) {
      return false;
    }
  }

  // ==================== S1 第二幕抽屉：太南小会 & 黄枫谷宗门生涯（只复用现有底部抽屉与页签） ====================
  function s1TabBarHtml(type, active) {
    const tabs = type === 'taiNan'
      ? [['market', '坊市灵石摊位'], ['tea', '溪畔茶肆交游'], ['fair', '升仙大会门路']]
      : [['overview', '执事殿差事与告示'], ['yuelu', '岳麓殿与地肺之火'], ['baiyao', '百药园药事'], ['wanbao', '万宝楼易宝'], ['wild', '谷外归途山林'], ['blood', '血色禁地'], ['tianxing', '天星宗与秘店'], ['estate', '灵眼之泉洞府'], ['yanling', '燕翎堡夺宝'], ['s4war', '血祭与灵矿']];
    return `<div class="cult-dtab-bar" style="margin-bottom:8px;"><div class="cult-dtabs" style="flex-wrap:wrap;gap:4px 10px;">${tabs.map(t => `<button class="dtab ${active === t[0] ? 'active' : ''}" data-fact="s1Tab" data-dt="${type}" data-tab="${t[0]}">${t[1]}</button>`).join('')}</div></div>`;
  }

  function taiNanDrawerHtml(S, tab) {
    const p = me(S);
    const E = esc;
    const s1 = FRX.Engine.CanonTrack.S1.ensureS1(S);
    const P = FRX.Engine.CanonTrack.S1.TAINAN_PRICE;
    const B = FRX.Engine.CanonTrack.S1.TAINAN_BUNDLES;
    const stone = Math.round((p.spiritStone || 0) * 100) / 100;
    const here = p.location === 'taiNan';
    const notHere = here ? '' : '<div class="pill-tag-lack" style="display:inline-block;margin-bottom:10px;">你人不在太南谷，只能翻看小会图册——真正买卖与交游须亲至太南谷。</div>';
    const head = `<div class="card" style="margin-bottom:12px;padding:12px 14px;background:#f5efe2;border:1px solid #d5c7a7;">
      <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;font-size:14px;">
        <b style="color:#2f4f4f;">太南谷 · 太南小会（每五年一届的越国散修盛会）</b>
        <span>囊中灵石：<b style="color:#8b5a1b;">${stone}</b> 块 · 白银 ${Number(p.silver || 0).toFixed(1)} 两</span>
      </div>
      <p style="margin:6px 0 0;font-size:13px;line-height:1.75;color:#4d463c;">岚州广贵城外四十里，溪流环抱的山谷中搭满青布棚子。小会由镇场修士前辈立规，谷内明面上严禁私斗强抢；但一出小会山口，路怎么走便各凭造化了。</p>
      ${s1.liebuWrapped ? '<div style="margin-top:6px;font-size:12.5px;color:#2f5d50;">◈ 旧灰破布裹藏中：随身灵物气息被严密收束，不易惹来宵小窥探，也不妨碍内息吐纳。</div>' : ''}
    </div>`;

    let body = '';
    if (tab === 'market') {
      const priceRow = (id, name, sub, stockTxt, attr) => {
        const pr = s1.kusangLearned && String(id).indexOf('talisman_') === 0 ? +(P[id] * 0.9).toFixed(2) : P[id];
        return `<div class="card" style="padding:11px 12px;margin-bottom:8px;border:1px solid #ddd2b8;background:#fffdf7;">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;">
            <div style="flex:1;min-width:180px;"><b style="font-size:14px;">${name}</b> <span style="font-size:12px;color:#8b5a1b;">${pr} 块灵石</span>
              <div style="font-size:12.5px;color:#665e52;margin-top:4px;line-height:1.6;">${sub}</div>
              <div style="font-size:11.5px;color:#8c8273;margin-top:3px;">${stockTxt}${s1.kusangLearned && String(id).indexOf('talisman_') === 0 ? ' · 苦桑大师熟客价已减两成虚头' : ''}</div>
            </div>
            <div>${attr}</div>
          </div>
        </div>`;
      };
      body += `<div class="sec-title" style="margin:4px 0 8px;">符箓与法器摊 · 明码标灵石</div>`;
      body += priceRow('talisman_huodan', '火弹符（低阶）', '注入真元激发赤红火弹，散修护身攻伐最实惠的符箓。', `摊存量 ${s1.talisStockTN.talisman_huodan}`, `<button class="btn-sm zhu" data-fact="s1BuyTN" data-id="talisman_huodan" data-qty="1">买 1 张</button>`);
      body += priceRow('talisman_yufeng', '御风符', '贴在腿上疾行时身轻如燕，赶路逃命两相宜。', `摊存量 ${s1.talisStockTN.talisman_yufeng}`, `<button class="btn-sm" data-fact="s1BuyTN" data-id="talisman_yufeng" data-qty="1">买 1 张</button>`);
      body += priceRow('talisman_dingshen', '定神符', '镇慑低阶妖物或扰乱对手心神的冷门符箓。', `摊存量 ${s1.talisStockTN.talisman_dingshen}`, `<button class="btn-sm" data-fact="s1BuyTN" data-id="talisman_dingshen" data-qty="1">买 1 张</button>`);
      body += priceRow('talisman_jingang', '金刚护身符（低阶护符）', '撑开护体金光罩住周身要害，适合炼气低层弟子防身。注：坊市也有传言一张可值九块灵石的中阶金刚重符，属大宗门精品，小会寻常摊罕见，此处只是普通低阶护符。', `摊存量 ${s1.talisStockTN.talisman_jingang}`, `<button class="btn-sm" data-fact="s1BuyTN" data-id="talisman_jingang" data-qty="1">买 1 张</button>`);
      body += priceRow('item_feijian', '青锋飞剑法器（下品）', '炼气修士催动真元便可隔空伤人的入门飞剑，轻巧锋利，御器飞行亦可用它代步。', `摊存量 ${s1.feijianStockTN} 柄（卖完不补）`, `<button class="btn-sm" data-fact="s1BuyTN" data-id="item_feijian" data-qty="1">买 1 柄</button>`);
      body += `<div class="sec-title" style="margin:12px 0 8px;">丹药组合装 · 杂七杂八旧货摊</div>`;
      body += `<div class="card" style="padding:11px 12px;margin-bottom:8px;border:1px solid #ddd2b8;"><b>黄龙丹小瓷瓶</b>（3 粒装） <span style="color:#8b5a1b;">1 块灵石</span> — 炼气期培元增真的常备丹药。<div style="margin-top:6px;"><button class="btn-sm" data-fact="s1BuyBundle" data-id="bundle_hl3">买 1 瓶（1 灵石）</button></div></div>`;
      body += `<div class="card" style="padding:11px 12px;margin-bottom:8px;border:1px solid #ddd2b8;"><b>金髓丸小瓷瓶</b>（2 粒装） <span style="color:#8b5a1b;">1 块灵石</span> — 力道更醇厚的补益丹药，散修攒灵石才舍得买。<div style="margin-top:6px;"><button class="btn-sm" data-fact="s1BuyBundle" data-id="bundle_js2">买 1 瓶（1 灵石）</button></div></div>`;

      body += `<div class="card" style="padding:12px 14px;margin:12px 0;border:1.5px solid ${s1.liebuStock > 0 ? '#b58b3a' : '#d8ccb2'};background:${s1.liebuStock > 0 ? '#fcf8ea' : '#f4f0e6'};">
        <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;align-items:center;">
          <b style="font-size:15px;color:#5c4517;">杂物摊角落里的一块旧灰破布 ${s1.liebuStock > 0 ? '（标价 3 块灵石 · 全场独一件）' : '（已被人买走）'}</b>
          ${s1.liebuStock > 0 ? '<button class="btn-sm zhu" data-fact="s1BuyLiebu">买下这块破布（3 灵石）</button>' : ''}
        </div>
        <p style="margin:7px 0 0;font-size:13px;line-height:1.8;color:#4d463c;">皱巴巴的灰布，沾着洗不掉的陈渍，边角磨出了毛。摊主嫌它占地方，随手塞在杂货堆里几乎白送。可你指尖抚过时，布面纹理里隐隐有一丝说不出的绵韧——要不要花半日工夫用神识细探一番？</p>
        <div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn-sm" data-fact="s1VerifyLiebu">${s1.liebuVerified ? '查看神识验布结果' : '花 1 日神识细验这块布（耗精神 5）'}</button>
          ${Sref().countItem(p, 'item_liebu') > 0 ? `<button class="btn-sm ${s1.liebuWrapped ? '' : 'zhu'}" data-fact="s1WrapLiebu">${s1.liebuWrapped ? '解开旧布裹藏' : '用旧布裹藏随身灵物'}</button>` : ''}
        </div>
      </div>`;

      body += `<div class="card" style="padding:12px 14px;margin-bottom:10px;border:1px solid #cfe0d5;background:#f4faf6;">
        <b style="font-size:14.5px;color:#2f4f4f;">青衫女修药摊 · 菡云芝</b>
        <p style="margin:6px 0;font-size:13px;line-height:1.75;color:#4d463c;">邻摊一个穿青衫的女修守着几篓干净药材，做生意温温柔柔、规规矩矩，别人讨价还价也不恼。她笔墨砚台用的都是正经货，见你盯着她那支金竺笔，只笑着说了句：“制符写字都顺手，道友若有兴趣便拿一支。”</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn-sm" data-fact="s1BuyTN" data-id="item_jinzhibi" data-qty="1">买金竺笔（${P.item_jinzhibi} 灵石，剩 ${s1.jinzhibiStock}）</button>
          <button class="btn-sm" data-fact="s1BuyTN" data-id="herb_qingling" data-qty="1">买清灵草成药（1.5 灵石/株）</button>
        </div>
      </div>`;

      body += `<div class="card" style="padding:12px 14px;border:1px solid #ddd2b8;">
        <div class="sec-title" style="margin-bottom:6px;">商号银楼 · 灵石白银互兑与药材折价</div>
        <p style="margin:0 0 8px;font-size:12.5px;color:#665e52;line-height:1.7;">商号规矩：收灵石兑银按 1 块兑 8 两；拿白银换灵石按 12 两换 1 块（一进一出有折水，不能倒卖赚差价）。收药材只收药龄 10～199 年的成药（10～49 年抵 1 灵石、50～99 年抵 4 灵石、100～199 年抵 10 灵石），两百年以上灵药请留作炼丹或去万宝楼谈大买卖。</p>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;">
          <button class="btn-sm" data-fact="s1StToAg" data-n="1">1 灵石 → 8 两银</button>
          <button class="btn-sm" data-fact="s1StToAg" data-n="5">5 灵石 → 40 两银</button>
          <button class="btn-sm" data-fact="s1AgToSt" data-n="1">12 两银 → 1 灵石</button>
          <button class="btn-sm" data-fact="s1AgToSt" data-n="5">60 两银 → 5 灵石</button>
        </div>
        ${(p.inv || []).filter(it => FRX.Engine.CanonTrack.S1.herbStoneQuote(it) > 0).length
          ? `<div style="display:flex;flex-direction:column;gap:5px;">${p.inv.map((it, idx) => {
              const q = FRX.Engine.CanonTrack.S1.herbStoneQuote(it);
              if (!q) return '';
              return `<div style="display:flex;justify-content:space-between;align-items:center;font-size:12.5px;gap:8px;flex-wrap:wrap;"><span>${E((FRX.Data.Items[it.id] || {}).name || it.id)}（药龄约 ${Math.floor(it.ageYears || 0)} 年 ×${it.count}）</span><button class="btn-sm" data-fact="s1SellHerb" data-idx="${idx}">卖 1 株换 ${q} 灵石</button></div>`;
            }).join('')}</div>`
          : '<div style="font-size:12px;color:#8c8273;">行囊里暂无 10 年以上可折价换灵石的药材（神手谷或百药园种出的药材会随岁月长年份）。</div>'}
      </div>`;
    } else if (tab === 'tea') {
      body += `<div class="card" style="padding:12px 14px;margin-bottom:10px;border:1px solid #d5c7a7;">
        <b style="color:#2f4f4f;">枯崖山万家的热心少年 · 万小山</b>
        <p style="margin:6px 0;font-size:13px;line-height:1.8;">自来熟的世家子弟，见人就爱攀谈，最得意的就是自己肚子里那些仙门掌故。${s1.rootLoreLearned ? '<span style="color:#2f5d50;">（已听他讲过灵根门道和青颜真人规矩）</span>' : ''} 与你的交情：${s1.wanxiaoBond || 0}</p>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="btn-sm ${s1.rootLoreLearned ? '' : 'zhu'}" data-fact="s1Tea" data-kind="wanxiao_linggen">${s1.rootLoreLearned ? '再聊两句灵根常识' : '听他讲「灵根之说」（1 日）'}</button>
          <button class="btn-sm" data-fact="s1Tea" data-kind="wanxiao_tea">请他喝灵芽茶（4 两银，1 日）</button>
        </div>
      </div>`;
      body += `<div class="card" style="padding:12px 14px;margin-bottom:10px;border:1px solid #d5c7a7;">
        <b style="color:#2f4f4f;">菩露山苦桑大师 · 《制符之道》</b>
        <p style="margin:6px 0;font-size:13px;line-height:1.8;">一位穿旧僧袍的外地散修僧人，心软得很，最喜欢提携刚入门的小辈。他讲符道不藏私，从符纸成色到一笔断则灵散讲得头头是道。${s1.kusangLearned ? '<span style="color:#2f5d50;">（已蒙大师启蒙：药理心得大涨，太南买符享熟客折让）</span>' : ''}</p>
        <div style="font-size:12px;color:#6e6253;margin-bottom:6px;">束脩 1 块灵石，耗时 1 日${Sref().countItem(p, 'item_jinzhibi') > 0 && !s1.kusangLearned ? '（你背着金竺笔，大师见你诚心用工会免束脩）' : ''}。</div>
        <button class="btn-sm ${s1.kusangLearned ? '' : 'zhu'}" data-fact="s1Tea" data-kind="kusang_teach">${s1.kusangLearned ? '向大师讨杯茶坐坐' : '请教识符门道与行市'}</button>
      </div>`;
      body += `<div class="card" style="padding:12px 14px;margin-bottom:10px;border:1px solid #d5c7a7;">
        <b style="color:#2f4f4f;">茶棚闲话 · 偷技风波与镇场规矩</b>
        <p style="margin:6px 0;font-size:13px;line-height:1.8;">小会虽大，人多嘴杂，昨日有人偷记旁人施法口诀闹上了台面。花一日挤在茶客堆里听个明白，也好知道这太南小会到底谁说了算。</p>
        <button class="btn-sm" data-fact="s1Tea" data-kind="steal_scene">${s1.stealSceneSeen ? '风波已过 · 茶客照旧' : '挤进人群看这场风波（1 日）'}</button>
      </div>`;
      body += `<div class="card" style="padding:12px 14px;margin-bottom:10px;border:1px solid ${s1.qingwenState === 'dead' ? '#c9c2b2' : '#d8bfa3'};background:${s1.qingwenState === 'dead' ? '#f2efe8' : '#fdf8ef'};">
        <b style="color:#5c3d1e;">自称卧牛山青牛观的散修 · 青纹</b>
        <p style="margin:6px 0;font-size:13px;line-height:1.8;">一个面白无须、见人就拱手作揖的中年散修，自称来自卧牛山青牛观。他待人极公正热心，逢人便说散修在外抱团才能活，三番五次托人递话，热络得很，一心想拉你「合伙去邻山收便宜货」。</p>
        ${s1.qingwenState === 'dead' ? '<div style="color:#7c7468;font-size:13px;">此人一伙早已伏诛，太南小会周边再无其踪影。</div>' : `
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="btn-sm" data-fact="s1Tea" data-kind="qingwen_refuse">婉言谢绝他的入伙邀请</button>
          <button class="btn-sm" data-fact="s1Tea" data-kind="qingwen_warn">私下提醒万小山等人防着他</button>
          <button class="btn-sm ${s1.qingwenState !== 'stranger' ? 'zhu' : ''}" data-fact="s1Tea" data-kind="qingwen_follow">贪图小利跟他去邻山看货（3 日 · 离小会远了）</button>
        </div>`}
      </div>`;
      body += `<div class="card" style="padding:12px 14px;border:1px solid #d5c7a7;">
        <b style="color:#2f4f4f;">文房书摊 · 《青溪笔录》旧抄本</b>
        <p style="margin:6px 0;font-size:13px;line-height:1.8;">越国青溪真人游历各处山川留下的手记，里面记满了太南山、建州太岳与周边坊市商路、七派地界方位的详细注脚。售价 4 块灵石（剩 ${s1.qingxiStock} 册）。</p>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="btn-sm" data-fact="s1BuyTN" data-id="book_qingxi" data-qty="1">购一册（4 灵石）</button>
          <button class="btn-sm ${s1.qingxiRead ? '' : 'zhu'}" data-fact="s1Tea" data-kind="read_qingxi">${s1.qingxiRead ? '已通读批注（舆图有青溪注记）' : '在摊边细读通晓地理（1 日）'}</button>
        </div>
      </div>`;
    } else if (tab === 'fair') {
      const holdsToken = S.world.shenxianLing && S.world.shenxianLing.ownerId === p.uid;
      const canJoinFair = s1.fairQualified && (s1.lastFairTrialDay == null || S.day <= s1.lastFairTrialDay + 60);
      body += `<div class="card" style="padding:13px 15px;margin-bottom:10px;border:1px solid #cbb88f;background:#fbf7ec;">
        <b style="font-size:15px;color:#2f4f4f;">小会东侧 · 越国仙门收录榜文</b>
        <p style="margin:7px 0;font-size:13px;line-height:1.85;">想进越国七派，路只有两条：一条是手里攥着仙门认账的古木升仙令，走引荐直入；另一条是托关系或凭本事去挤升仙大会的余缺名额——每年为那点名额死伤多少散修，榜文下从不细说。</p>
        <button class="btn-sm" style="white-space:nowrap;" data-fact="s1Fair" data-kind="study">${s1.fairSeen ? '重看七派与燕家门路榜文' : '研读榜文（1 日）'}</button>
      </div>`;
      if (p.sectId === 'huangfeng') {
        body += '<div class="card" style="padding:13px;color:#2f5d50;font-weight:700;">你已经是黄枫谷在册弟子，直接前往黄枫谷即可。</div>';
      } else {
        body += `<div class="card" style="padding:12px 14px;margin-bottom:10px;border:1px solid #d5c7a7;">
          <b>门路一 · 持升仙令仙门引荐</b>
          <p style="margin:6px 0;font-size:13px;line-height:1.75;color:#4d463c;">古木升仙令天下独一枚，谁持有在仙门玉册上都有迹可查。持令者免升仙大会血拼，直接接引到测灵碑前核验灵根，入门时还能享有一份宗门筑基丹配额名分。</p>
          <div style="font-size:12.5px;margin-bottom:7px;color:${holdsToken ? '#2f5d50' : '#8c8273'};">${holdsToken ? '◈ 你行囊里正放着那块古木升仙令。' : '（你手上没有升仙令）'}</div>
          <button class="btn-sm zhu" data-fact="s1Fair" data-kind="token_open">亮出升仙令 · 求仙门引荐测灵</button>
        </div>`;
        body += `<div class="card" style="padding:12px 14px;border:1px solid #d5c7a7;">
          <b>门路二 · 无令散修外围资格试</b>
          <p style="margin:6px 0;font-size:13px;line-height:1.75;color:#4d463c;">七派给无令散修留的名额极少，守擂的都是各派挑剩下的硬手。要求至少炼气三层、交 2 块灵石押费，上台搏杀加验骨复核共耗 7 日。修为越高胜算越大——三层散修上去十死九伤，四层五层也要半条命，修为扎实者方能稳稳拿下。</p>
          ${s1.fairQualified ? `<div style="margin-bottom:8px;color:#2f5d50;font-size:13px;font-weight:700;">✓ 你已夺得黄枫谷散修收录凭帖！（须于 ${60 - Math.max(0, S.day - (s1.lastFairTrialDay || S.day))} 日内入门）——入派属散修余缺名额，不附升仙令筑基丹配额。</div>` : ''}
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${s1.fairQualified
              ? '<button class="btn zhu" data-fact="s1JoinFair">拜入黄枫谷 · 入谷续玩</button>'
              : '<button class="btn-sm zhu" data-fact="s1Fair" data-kind="trial">报名外围散修资格试（2 灵石 · 7 日）</button>'}
          </div>
        </div>`;
      }
    }
    return notHere + head + s1TabBarHtml('taiNan', tab || 'market') + `<div class="s1-body">${body}</div>`;
  }

  function sectLifeDrawerHtml(S, tab) {
    const p = me(S);
    const E = esc;
    const CT = FRX.Engine.CanonTrack;
    const s1 = CT.S1.ensureS1(S);
    if (FRX.Engine.Guide && FRX.Engine.Guide.sectCourseOnVisit) FRX.Engine.Guide.sectCourseOnVisit(S, 'sectLife', { tab: tab || 'overview' });
    const stone = Math.round((p.spiritStone || 0) * 100) / 100;
    if (tab === 'wild' || tab === 'overview') CT.S1.syncLuState(S);
    if (tab === 'blood' && CT.S2) CT.S2.syncTrial(S);
    if ((tab === 'tianxing' || tab === 'estate') && CT.S3) CT.S3.sync(S);
    if ((tab === 'yanling' || tab === 's4war') && CT.S4) CT.S4.sync(S);
    const c = CT.ensureCanonWorld(S);
    const isSect = p.sectId === 'huangfeng';
    const here = p.location === 'huangfeng';

    const head = `<div class="card" style="margin-bottom:12px;padding:12px 14px;background:#eef4f1;border:1px solid #c6d8ce;">
      <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;font-size:14px;">
        <b style="color:#23423b;">越国七派之一 · 黄枫谷（建州太岳山脉）</b>
        <span>灵石 <b style="color:#8b5a1b;">${stone}</b> 块 · 宗门贡献 <b>${p.sectMerit || 0}</b> 点</span>
      </div>
      <div style="margin-top:6px;font-size:12.5px;color:#3d4a44;line-height:1.7;">
        ${isSect ? `名籍：黄枫谷<b>${E(p.sectRole || '弟子')}</b>（${E(p.sectLingQi || '弟子居处')}） · 差事：${p.sectDuty === 'baiyao' ? '百药园药徒' : (p.sectDuty === 'chores' ? '外门杂役' : '执事殿轮值')} · 名下筑基丹配额名分：<b>${p.sectZhujiQuota || 0}</b> 份` : '你目前尚未拜入黄枫谷玉册（以太南小会或测灵结卷页正式拜入后，这里便是你的仙门日常）。'}
      </div>
    </div>`;
    const warn = (!here ? '<div class="pill-tag-lack" style="display:inline-block;margin-bottom:10px;">此处为黄枫谷事务面板——要办理差事、租用地火或入林，须人在黄枫谷。</div>' : '');

    let body = '';
    if (tab === 'overview') {
      // 告示与风声栏（P3 提前一年放风、172 章正式封禁令在此显示）
      const notices = (S.playerRumors || []).filter(r => r.text && (r.text.indexOf('【宗门告示】') === 0 || r.text.indexOf('【坊市风声】') === 0 || r.text.indexOf('古禁') >= 0)).slice(0, 3);
      body += `<div class="card" style="padding:12px 14px;margin-bottom:12px;border:1px solid #d6c7a0;background:#fbf7ee;">
        <b style="color:#5c4517;">▣ 执事殿告示栏与坊间风声</b>
        ${notices.length ? notices.map(n => `<div style="margin-top:7px;font-size:12.5px;line-height:1.8;color:#3d362c;border-top:1px dashed #e0d5bd;padding-top:7px;">${E(n.text)}</div>`).join('') : '<p style="margin:6px 0 0;font-size:12.5px;color:#7a7062;">近日山门平静，榜文多是收缴月例与安排巡山的琐事。越国七派立派千年，门内规矩与秘辛，要慢慢才能摸清。</p>'}
      </div>`;

      body += `<div class="card" style="padding:12px 14px;margin-bottom:10px;border:1px solid #d5c7a7;">
        <b style="color:#2f4f4f;">月例、轮值与贡献折兑</b>
        <p style="margin:6px 0;font-size:12.5px;line-height:1.8;color:#4d463c;">月例每 30 天可领一次（药徒 1 灵石+5 贡献，内门弟子 2 灵石+2 贡献，普通外门 1 灵石+3 贡献）。做轮值杂务耗 3 日得 4 贡献；百药园当差者可向马园主交公药换贡献与赏钱。贡献满 10 点可折兑 1 块灵石。</p>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="btn-sm zhu" data-fact="s1Duty" data-kind="stipend">领取本月月例</button>
          <button class="btn-sm" data-fact="s1Duty" data-kind="work">做一旬宗门轮值（3 日）</button>
          <button class="btn-sm" data-fact="s1MeritToStone">10 贡献换 1 灵石</button>
        </div>
      </div>`;

      // E-022 叶姓老者配额盘剥两选
      if ((p.sectZhujiQuota || 0) > 0 && !s1.quotaChoice) {
        body += `<div class="card" style="padding:13px 14px;margin-bottom:12px;border:1.5px solid #b58b3a;background:#fcf7e8;">
          <b style="font-size:14.5px;color:#5c4517;">门中老人登门 · 一份未兑现的筑基丹配额</b>
          <p style="margin:7px 0;font-size:13px;line-height:1.85;color:#3d362c;">一位姓叶的管事长老提着礼盒上了门，绕了半天弯子，终于说到正题：他有个侄孙卡在炼气圆满多年，求你把玉册上那份还没兑现的筑基丹配额名额让出来。他许诺给你安排好百药园的清闲差事，再私下补你 40 块灵石——只是看他那笑眯眯的样子，这钱只怕不好全落袋。</p>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:8px;">
            <div style="padding:9px 10px;background:#fffdf7;border:1px solid #e3d5b2;border-radius:5px;">
              <b style="font-size:13px;">让配额 · 换百药园安稳</b>
              <p style="font-size:12px;color:#665e52;margin:4px 0 7px;line-height:1.6;">名额过到叶家玉册名下，你不必当场交出筑基丹；你换得百药园药徒差事、两垄专属灵田与 15 块定金，余 25 块欠账日后讨。</p>
              <button class="btn-sm zhu" data-fact="s1Quota" data-mode="sell_ye">应下这门交换</button>
            </div>
            <div style="padding:9px 10px;background:#fffdf7;border:1px solid #e3d5b2;border-radius:5px;">
              <b style="font-size:13px;">硬保配额 · 得罪叶姓老者</b>
              <p style="font-size:12px;color:#665e52;margin:4px 0 7px;line-height:1.6;">死咬门规留住配额名分，三年期满可去执事殿领 1 粒真筑基丹；代价是得罪门内老辈，短期分不到清闲肥差。</p>
              <button class="btn-sm" data-fact="s1Quota" data-mode="keep">婉拒相让，硬保配额</button>
            </div>
          </div>
        </div>`;
      }
      if (s1.yeTailOwed > 0 && !s1.yeTailSettled) {
        body += `<div class="card" style="padding:10px 12px;margin-bottom:10px;border:1px solid #e0c48c;"><b style="font-size:13.5px;">叶家尚欠你 ${s1.yeTailOwed} 块灵石尾款</b><div style="font-size:12px;color:#665e52;margin:4px 0 6px;">叶姓老者自从你让了配额后绝口不提尾款。修为上不去，讨账也没底气。</div><button class="btn-sm" data-fact="s1ClaimTail">登门讨要那笔尾款</button></div>`;
      }
      if ((p.sectZhujiQuota || 0) > 0 && !s1.quotaKeepClaimed && S.day >= (p.sectJoinDay || 0) + 3 * 365) {
        body += '<div style="margin-bottom:10px;"><button class="btn zhu" data-fact="s1ClaimQuota">到执事殿兑现三年之期筑基丹配额</button></div>';
      }

      body += `<div class="card" style="padding:12px 14px;margin-bottom:10px;border:1px solid #d5c7a7;">
        <b style="color:#2f4f4f;">黄枫谷各处去处与同门</b>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">
          <button class="btn-sm" data-fact="s1BaiyaoOpen">去百药园看灵田</button>
          <button class="btn-sm" data-fact="s1Tab" data-dt="sectLife" data-tab="yuelu">去岳麓殿借地肺之火</button>
          <button class="btn-sm" data-fact="s1Tab" data-dt="sectLife" data-tab="wanbao">逛坊市万宝楼</button>
          <button class="btn-sm" data-fact="s1Tab" data-dt="sectLife" data-tab="wild">查谷外归途山林消息</button>
          <button class="btn-sm zhu" data-fact="s1Tab" data-dt="sectLife" data-tab="blood">血色禁地名额与筑基丹门路</button>
          ${here ? '<button class="btn-sm" data-fact="s1TalkHan">在百药园附近寻同门韩立聊聊</button>' : ''}
        </div>
        <p style="margin:8px 0 0;font-size:12px;color:#7a7062;line-height:1.7;">门中人物剪影：吴风（火属性功法扎实的外门教习，好讲法术运用）；许老（岳麓殿藏室管事，严肃惜字如金）；慕容兄弟（门内如雷贯耳的雷属性异灵根双胞胎核心弟子，极受师长看重——与那越京城里的慕容衫并非一人，莫要混了）；陈巧倩（陈家出身的名门女弟子，性情外冷内热，最近总见她一身蓝衣出现在门内集会）。</p>
      </div>`;
      body += yuKunCardHtml(S);
    } else if (tab === 'yuelu') {
      const fireN = p._difuFireCharges || 0;
      const recipes = [['pill_huanglong', '黄龙丹'], ['pill_jinsui', '金髓丸'], ['pill_yangjing', '养精丹']];
      body += `<div class="card" style="padding:12px 14px;margin-bottom:10px;border:1px solid #d5c7a7;">
        <b style="color:#2f4f4f;">岳麓殿 · 许老藏室与地肺之火</b>
        <p style="margin:6px 0;font-size:12.5px;line-height:1.8;">岳麓殿地底接引了一条火脉支脉，乃是修仙界鼎鼎大名的<b>地肺之火</b>——火力精纯霸道、绵延不绝，拿来炼丹最去杂质、催药性。门中弟子缴灵石或贡献便可租用地火室。守殿的许老守着满殿典籍，舍得花灯油钱便能泡进去苦读。</p>
        <div style="font-size:13px;margin:6px 0;"><b>当前借得的地肺之火余量：${fireN} 炉</b>（有地火余量时开炉成丹率 +12%，每炼一炉自动扣 1 炉次数，最高仍封顶九成三）</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="btn-sm zhu" data-fact="s1Yuelu" data-kind="borrow_fire">租用地火室 3 炉火候（4 灵石或 8 贡献 · 1 日）</button>
          <button class="btn-sm" data-fact="s1Yuelu" data-kind="xu_read">在藏室跟许老查典研学（2 灵石 · 2 日）</button>
        </div>
      </div>`;
      body += `<div class="card" style="padding:12px 14px;border:1px solid #d5c7a7;">
        <b style="font-size:14px;">借地火开炉炼丹（丹方：黄龙丹 / 金髓丸 / 养精丹——本门不开筑基丹丹方）</b>
        <div style="margin-top:8px;display:flex;flex-direction:column;gap:8px;">
          ${recipes.map(([rid, name]) => {
            const r = FRX.Data.Recipes[rid];
            if (!r) return '';
            const rate = Laws().refineRateFor(p, null, rid);
            return `<div style="padding:9px 11px;border:1px solid #e4dac4;border-radius:5px;background:#fffdf8;">
              <div style="font-size:13px;"><b>${name}</b> · 预估成丹率 <b style="color:${fireN > 0 ? '#2f6d3f' : '#8b5a1b'};">${Math.round(rate * 100)}%</b>${fireN > 0 ? '（地火催炉中）' : ''} · 需药材 ${r.herbIds.map((hid, i) => `${E(FRX.Data.Items[hid].name)}×2（≥${r.minYears[i]}年）`).join('、')}</div>
              <div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap;">
                <button class="btn-sm zhu" data-fact="refine" data-rid="${rid}">开炉炼一炉</button>
                <button class="btn-sm" data-fact="refineBatch" data-rid="${rid}" data-times="3">连炼三炉</button>
              </div>
            </div>`;
          }).join('')}
        </div>
      </div>`;
      body += bloodForgeCardHtml(S);
    } else if (tab === 'baiyao') {
      body += `<div class="card" style="padding:13px 14px;margin-bottom:10px;border:1px solid #c6d8ce;background:#f4faf6;">
        <b style="color:#23423b;">黄枫谷百药园 · 园主马园主</b>
        <p style="margin:7px 0;font-size:13px;line-height:1.85;">百药园坐落在太岳山一条灵气稍胜外门的山坳里，药香终年不散。园主<b>马园主</b>（黄枫谷百药园园主，并非七玄门那位马副门主）是个沉默寡言、一双眼睛极毒的老药农，谁家的苗黄了一片叶子都逃不过他的眼。在百药园当差，不光能每月领灵石月例，还能分到属于自己的两垄灵田种灵草、攒炼丹本钱。</p>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button class="btn-sm zhu" data-fact="s1BaiyaoOpen">${p.sectDuty === 'baiyao' ? '进百药园照看我那两垄灵田' : '查看百药园田籍 / 应募药徒差事'}</button>
          <button class="btn-sm" data-fact="s1Duty" data-kind="ma_tribute">向马园主交公药（2 株药材 → 6 贡献+1 灵石）</button>
        </div>
        <div style="margin-top:8px;font-size:12px;color:#5b544a;">马园主对你的好感：${s1.maYuanzhuFavor || 0}（好感攒到 20 时他会主动多送你 4 包灵草种） · 常规园例约 15 天一交。</div>
      </div>`;
    } else if (tab === 'wanbao') {
      const hasJing = c.wanbaoLou && c.wanbaoLou.jinguangzhuanStock > 0;
      const units = CT.S1.wanbaoThousandCandidates(p).reduce((s, x) => s + (x.it.count || 0), 0);
      body += `<div class="card" style="padding:13px 14px;margin-bottom:10px;border:1.5px solid ${hasJing ? '#c39b45' : '#ccc2ae'};background:${hasJing ? '#fdf8e8' : '#f4f0e8'};">
        <b style="font-size:15px;color:#5c4517;">万宝楼镇楼之宝 · 「金光砖」符宝（全场仅此一件）</b>
        <p style="margin:7px 0;font-size:13px;line-height:1.85;">掌柜田卜离是个精瘦干练的中年商人，算盘打得极精，唯独提起镇楼那块金砖形状的符宝时语气格外郑重——符宝乃结丹修士法宝威能所封，虽只能施展有限次数，威力却远胜普通法器，危机时甚至能硬撼强敌。田掌柜说了，不换寻常银钱，只要<b>两株足一千年的灵药</b>炼丹入药。</p>
        ${hasJing
          ? `<div style="font-size:12.5px;color:#5b544a;margin-bottom:8px;">你行囊里药龄 ≥1000 年的灵草共有 <b>${units}</b> 株（交易会自动挑药龄刚过线、最普通的那两株扣除，替你省好药）→ ${units >= 2 ? '已够两株千年灵药，可与田卜离以物易物！' : '尚不足两株，去药田用灵液慢慢催熟再来不迟。'}</div><button class="btn zhu" data-fact="s1TradeJin" ${units >= 2 ? '' : 'disabled'}>以两株千年灵药换「金光砖」符宝</button>`
          : '<div style="font-size:13px;color:#7a6f60;font-weight:700;">镇楼金光砖已被有缘人换走。金砖符宝天下仅此一块，永不重刷。</div>'}
      </div>`;
      body += `<div class="card" style="padding:12px 14px;border:1px solid #d5c7a7;">
        <div class="sec-title" style="margin-bottom:8px;">万宝楼灵石货架（灵石结算）</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:8px;">
          ${[['seed_qingling', '青灵草灵籽（种灵草用）', FRX.Engine.CanonTrack.S1.WANBAO_PRICE.seed_qingling, `余 ${s1.seedStockWB} 包`], ['talisman_huodan', '火弹符', FRX.Engine.CanonTrack.S1.WANBAO_PRICE.talisman_huodan, '常备'], ['talisman_yufeng', '御风符', FRX.Engine.CanonTrack.S1.WANBAO_PRICE.talisman_yufeng, '常备'], ['talisman_dingshen', '定神符', FRX.Engine.CanonTrack.S1.WANBAO_PRICE.talisman_dingshen, '常备'], ['item_feijian', '青锋飞剑法器', FRX.Engine.CanonTrack.S1.WANBAO_PRICE.item_feijian, '精品']].map(([id, label, pr, st]) => `<div style="padding:9px;border:1px solid #e4dac4;border-radius:5px;background:#fffdf8;"><b style="font-size:13px;">${label}</b><div style="font-size:12px;color:#8b5a1b;margin:3px 0;">${pr} 灵石 · ${st}</div><button class="btn-sm" data-fact="s1BuyWB" data-id="${id}">买 1 份</button></div>`).join('')}
        </div>
      </div>`;
    } else if (tab === 'wild') {
      const luAlive = c.luShixiong && c.luShixiong.alive && !c.steps.e025;
      const inWindow = s1.wildEntered || S.day >= 24600; // 提示用（实际由 S1 引擎窗口校验）
      const canFight = p.realm === '筑基' || (p.realm === '炼气' && p.layer >= 11);
      const hl = S.people.npc_hanli;
      const canAlly = canFight && hl && !hl.dead && p.uid !== hl.uid && S.day >= 8 * 365 && luAlive;
      body += `<div class="card" style="padding:12px 14px;margin-bottom:10px;border:1px solid #cbb59b;background:#fbf5ea;">
        <b style="color:#5c3517;">谷外归途 · 太岳西麓密林官道</b>
        <p style="margin:7px 0;font-size:13px;line-height:1.85;">出了黄枫谷护山大阵往西，便是绵延数十里的古木荒林。常有门中弟子结伴去附近坊市或赴同门之约，最近几趟商队回来却神色古怪，说山林深处近日常有争风吃醋与私下劫掠的影子。你心底记着，那位风异灵根天骄陆师兄每次与同门外出，眼底总藏着些让人不舒服的贪婪。</p>
        ${s1.luResultNote ? `<div style="margin:8px 0;padding:8px 10px;background:#fffdf7;border-left:3px solid #8b6f3a;font-size:13px;line-height:1.8;">${E(s1.luResultNote)}</div>` : ''}
      </div>`;

      if (s1.luKillerUid === p.uid && s1.luAftermathDone === 'pending') {
        body += `<div class="card" style="padding:12px 14px;margin-bottom:10px;border:1.5px solid #9b6a4b;background:#fdf6ef;">
          <b style="color:#6b3b1a;">林道残局 · 陈巧倩中了迷毒尚未醒转</b>
          <p style="margin:7px 0;font-size:13px;line-height:1.8;">陆师兄虽已伏诛、你身上的缴获也按真凭实据归了你，可被他暗算的陈巧倩还昏迷在林坳里，脸上烧得通红——那是合欢丹一类的邪药药性。怎么办，全在你一念之间。</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn-sm zhu" data-fact="s1LuAftermath" data-mode="qinglingsan">用清灵草煎汤/配清灵散喂她解外毒（不施针抹忆）</button>
            <button class="btn-sm" data-fact="s1LuAftermath" data-mode="entrust">安置在干净林坳，引来巡山弟子照看她</button>
          </div>
        </div>`;
      }

      if (luAlive) {
        body += `<div class="card" style="padding:12px 14px;border:1px solid #d5c7a7;">
          <b>这片山林眼下藏着一场尚未揭盖的因果</b>
          <p style="margin:6px 0;font-size:12.5px;line-height:1.8;">离那场归途风波真正爆发的时日越近，林间血气越重。陆师兄身具风异灵根、炼气十一层、法器符箓齐全，是内门天骄，放眼黄枫谷低阶弟子中几乎没有敌手。</p>
          <div style="font-size:12.5px;margin:8px 0;color:${canFight ? '#2f5d50' : '#a63a2b'};">你的当前实力：${p.realm === '凡人' ? '凡人未入仙道' : (p.realm === '筑基' ? '筑基修士' : E(p.realm) + ' ' + p.layer + ' 层')} — ${canFight ? '已具亲自截杀之资（可独战，亦可择机邀人联手夹击）' : '硬凑上去是白白送死！门槛须炼气十一层（或已入筑基）方能亲自出手截杀。'}</div>
          <div style="display:flex;gap:7px;flex-wrap:wrap;">
            <button class="btn-sm" data-fact="s1LuMode" data-mode="watch">静观不插手 · 让正史自行演变（1 日）</button>
            ${canFight ? `<button class="btn-sm zhu" data-fact="s1LuMode" data-mode="solo">独自出手截杀陆师兄（生死斗 · 所搜即所得）</button>` : '<button class="btn-sm" disabled title="须炼气十一层以上">独自截杀（未达炼气 11 层门槛）</button>'}
            ${canAlly ? '<button class="btn-sm" data-fact="s1LuMode" data-mode="ally_han">与韩立联手夹击陆师兄（风险较低）</button>' : ''}
          </div>
          <div style="margin-top:8px;font-size:12px;color:#6e6253;line-height:1.7;">若选择亲自截杀：陆师兄身上的两粒筑基丹、青蛟旗与随身灵石符箓，届时全收在他一人身上，只有你赢了并仔细搜身才会归你；若战不过他逃跑或重伤，他会带走剩余家当，绝不凭空多印第二份。若你只是远远看着，一切按黄枫谷原本命数运转。</div>
        </div>`;
      } else {
        body += '<div class="card" style="padding:12px;font-size:13px;color:#5b544a;">陆师兄的这段恩怨已在此世了结，归途山林重归平静。山风吹过密林，日子还要照常往前过。</div>';
      }
    } else if (tab === 'blood') {
      body += bloodTrialTabHtml(S);
    }
    if (tab === 'tianxing') return s3TianxingHeadHtml(S) + s1TabBarHtml('sectLife', 'tianxing') + `<div class="s1-body">${s3TianxingTabHtml(S)}</div>`;
    if (tab === 'estate') return s3EstateHeadHtml(S) + s1TabBarHtml('sectLife', 'estate') + `<div class="s1-body">${s3EstateTabHtml(S)}</div>`;
    if (tab === 'yanling') return s4YanlingHeadHtml(S) + s1TabBarHtml('sectLife', 'yanling') + `<div class="s1-body">${s4YanlingTabHtml(S)}</div>`;
    if (tab === 's4war') return s4WarHeadHtml(S) + s1TabBarHtml('sectLife', 's4war') + `<div class="s1-body">${s4WarTabHtml(S)}</div>`;
    if (tab === 'overview' || !tab) body += s3OverviewStripHtml(S);
    return warn + head + s1TabBarHtml('sectLife', tab || 'overview') + `<div class="s1-body">${body}</div>`;
  }

  function drawerContentRaw(S, type, data, activeTab) {
    data = data || {};
    const p = me(S);
    const E = esc;

    if (type === 'taiNan') return taiNanDrawerHtml(S, data.tab || activeTab || 'market');
    if (type === 'sectLife') return sectLifeDrawerHtml(S, data.tab || activeTab || 'overview');

    if (type === 'farm') {
      const fp = farmParts(S, data || {});
      const isBY = data.scope === 'baiyao';
      const isCave = data.scope === 'cave';
      const bannerUrl = (FRX.UIArt && FRX.UIArt.PANEL_ART && FRX.UIArt.PANEL_ART.farm) || (FRX.UIArt && FRX.UIArt.SCENE_KV_SHENSHOU) || '';
      const farmBanner = bannerUrl ? `<div class="p-banner farm-banner" style="background-image:url('${bannerUrl}')"><div class="pb-shade"></div><div class="pb-txt"><span class="pb-kicker">${isBY ? '黄枫谷 · 百药园灵田' : (isCave ? '灵眼之泉 · 私人洞府灵田' : '神手谷 · 百草园药圃')}</span><b>${isBY ? '灵苗承露，园事在心' : (isCave ? '泉雾润灵苗，药龄自己攒' : '晨露润四畦，锄草见药香')}</b></div><span class="pb-foot">${isBY ? '园例15天一交 · 灵草3年可收炼丹 · 向马园主交公药得贡献' : (isCave ? '收成尽归自己 · 种「紫桂花老桩」后用绿液纯滴可催千年灵药' : '点药畦「浇水」不花时日 · 药龄三年可炼丹交账')}</span></div>` : `<div class="card" style="margin:8px 0;padding:10px 14px;font-size:13px;color:#5a4c34;">${isBY ? '黄枫谷 · 百药园灵田 ｜ 灵苗承露，园事在心（园例15天一交，向马园主交公药得贡献）' : (isCave ? '灵眼之泉 · 私人洞府灵田 ｜ 收成尽归自己，紫桂花老桩可用绿液催千年' : '神手谷 · 百草园药圃 ｜ 晨露润四畦，锄草见药香')}</div>`;
      const byEmpty = (isBY && !fp.plotList.length) ? `<div class="card" style="margin:10px 0 14px;padding:14px 16px;border:1px solid #c9b88f;background:#faf6ec;"><div class="sec-title">百药园分派灵田尚未拨到你名下</div><p style="font-size:13px;line-height:1.8;color:#4a443c;margin:6px 0 10px;">百药园由黄枫谷<b>马园主</b>执掌（黄枫谷灵植园园主，与七玄门马副门主不是同一人）。应下百药园药徒差事后，可分得两垄专属灵田、领灵草种，日常照看灵草、交公药换月例与贡献。</p><button class="btn zhu" data-fact="s1BaiyaoApply">应募百药园药徒差事 · 领田籍</button></div>` : '';
      const s3c = (FRX.Engine.CanonTrack.S3 && FRX.Engine.CanonTrack.S3.caveInfo(S)) || { opened: false };
      const caveEmpty = (isCave && (!s3c.opened || !s3c.isMine)) ? `<div class="card" style="margin:10px 0 14px;padding:14px 16px;border:1px solid #c9b88f;background:#faf6ec;"><div class="sec-title">洞府灵田须先开辟灵眼之泉洞府</div><p style="font-size:13px;line-height:1.8;color:#4a443c;margin:6px 0 10px;">黄枫谷筑基弟子可向李化元师门献药会谈领后脉泉地帖，散修也可去天星宗城外购地引泉开辟。洞府落成自带两畦灵田，只归你一人所有。</p><button class="btn zhu" data-fact="s3OpenCaveTab">去开辟 / 查看洞府</button></div>` : '';
      const caveTip = (isCave && s3c.opened && s3c.isMine) ? `<div class="card" style="margin:0 0 10px;padding:10px 14px;border:1px solid #b9d3c8;background:#f2f9f5;font-size:12.5px;line-height:1.8;color:#24463c;">灵泉地脉滋润药苗：田中药草每日自然增长年限比寻常田垄更快。想换秘店或万宝楼的「千年灵药」门槛？在此种下<b>紫桂花老桩</b>，掌握小绿瓶脾气后点「纯滴绿液」（一滴添百年药龄）浇灌十滴，再收获即得足千年药龄的灵花！${s3c.atCave ? '' : ' <span style="color:#a63a2b;">（浇水收药可远程查看，但灵泉闭关与布阵扩建须身回洞府地界）</span>'}</div><div style="margin-bottom:8px;"><button class="btn-sm" data-fact="s3OpenCaveTab">返回洞府总览 ›</button></div>` : '';
      return caveEmpty + (isCave && caveEmpty ? '' : caveTip) + `<div class="farm-head-slot">${(isBY && !fp.plotList.length) || (isCave && caveEmpty) ? '' : fp.headHtml}</div>${(isBY && !fp.plotList.length) || (isCave && caveEmpty) ? '' : farmBanner}<div class="farm-grid">${fp.cardsHtml}</div><div class="farm-foot-slot">${fp.footHtml}</div>`;
    }

    if (type === 'cultivate') {
      const ct = (S.flags && S.flags.cultivateTab) || 'xiuxian';
      const ctBar = `<div class="cult-dtab-bar">
        <div class="cult-dtabs">
          <button class="dtab ${ct === 'xiuxian' ? 'active' : ''}" data-fact="setCultTab" data-tab="xiuxian">仙法吐纳与丹炉</button>
          <button class="dtab ${ct === 'martial' ? 'active' : ''}" data-fact="setCultTab" data-tab="martial">武艺外功 · 拳脚身法</button>
        </div>
        <button class="btn-ghost cult-help-btn" title="查看当前页功能说明卡" data-fact="showFeatureIntro" data-key="${ct === 'martial' ? 'martial' : 'cultivate'}">本页说明</button>
      </div>`;
      if (ct === 'martial') return ctBar + martialPanelHtml(S);
      const expNeed = p.realm === '筑基' ? 6800 : (Laws().LAYER_EXP[p.layer] || 0); // 筑基初期温养展示刻度【工程默认，非冲关消耗】
      const qi = (FRX.Data.Nodes[p.location] || {}).qi || 1;
      const pillsInBag = p.inv.filter(it => (FRX.Data.Items[it.id] || {}).cat === 'pill');
      const bannerUrl = (FRX.UIArt && FRX.UIArt.PANEL_ART && FRX.UIArt.PANEL_ART.cultivate) || (FRX.UIArt && FRX.UIArt.SCENE_KV_SHENSHOU) || '';
      const cultBanner = bannerUrl ? `<div class="p-banner cult-banner" style="background-image:url('${bannerUrl}')"><div class="pb-shade"></div><div class="pb-txt"><span class="pb-kicker">药庐静室 · 吐纳丹炉</span><b>一炉沉烟定，周天自流转</b></div><span class="pb-foot">静坐闭关耗时日 · 服丹提速需防丹毒</span></div>` : '';
      const expPct = expNeed > 0 ? Math.max(0, Math.min(100, Math.round((p.exp || 0) / expNeed * 100))) : 0;
      return ctBar + cultBanner + `<div class="item-row realm-stage-card">
        <div class="rsc-main">
          <span class="rsc-kicker">当前修行境界</span>
          <div class="ir-name">${E(Laws().realmLabel(p))} <em class="rsc-root">灵根：${E(Laws().rootStatusText(p))}</em></div>
          <div class="rsc-expbar"><div class="rsc-expfill" style="width:${expPct}%"></div><span>真元修为 ${Math.round(p.exp)} / ${Math.round(expNeed)}（${expPct}%）</span></div>
          <div class="ir-desc">${p.realm === '筑基' ? `筑基真元化液温养 <b>${Math.round(p.exp)}</b> / 初期稳固参考刻度 ${Math.round(expNeed)} 点（外显：${E(Laws().realmLabel(p))}）` : `真元修为积累 <b>${Math.round(p.exp)}</b> / 下一层约需 ${Math.round(expNeed)} 点（藏拙示人：${p.layer > 0 ? '炼气' + Laws().LAYER_CN[p.knownLayer] + '层' : '凡人'}）`}。当前地处灵气浓度约 ${qi}，丹田丹毒淤积 ${Math.round(p.danZha || 0)}。</div>
        </div>
        <div class="ir-btns">
          <button class="btn-sm zhu rsc-btn" data-fact="breakthrough" ${p.realm === '炼气' && p.exp >= expNeed * 0.85 ? '' : 'disabled'}>${p.realm === '筑基' ? '已入筑基初期' : '冲击下一层'}</button>
          ${p.realm === '炼气' && p.layer === 3 ? `<div style="font-size:12px;color:#6b5d4f;line-height:1.6;">${p._lastExpPillDay === S.day ? '今日已服增元丹，药力正助冲击四层' : '四层墙：今日未服增元丹，纯靠真元硬冲较难（服一粒黄龙丹/金髓丸当日可借药力）'}</div>` : ''}
        </div>
      </div>

      <h4 style="margin:14px 0 8px;font-size:15px;color:#2f4f4f;">${p.realm === '凡人' ? '凡人引气摸索（未服丹自证气机）' : '吐纳闭关（丹药自动辅助可勾选）'}</h4>
      ${p.realm === '凡人' ? `
      <div style="margin-bottom:10px;font-size:13px;line-height:1.85;color:#5b544a;padding:10px 12px;background:rgba(47,79,79,0.05);border-radius:5px;">
        你尚未引气入体，盲目苦修难见成效。除了买「引气散」一服定音外，也可<b>零成本吐纳感气</b>：无灵根者连试三次会确知凡胎；有灵根者能摸到气机乃至直接引气入体，但极费时日、看根骨缘分。
      </div>
      <div class="test-btns" style="gap:8px;">
        <button class="btn-sm zhu-solid" data-fact="trySenseQi">闭目吐纳感气（耗时 7 日 · 不耗银钱）</button>
      </div>` : (() => {
        const curChoice = (S.flags && S.flags.cultPillChoice != null) ? S.flags.cultPillChoice : '';
        const expPills = pillsInBag.filter(x => FRX.Data.Items[x.id] && FRX.Data.Items[x.id].pillType === 'exp');
        if (curChoice !== '' && Sref().countItem(p, curChoice) <= 0) S.flags.cultPillChoice = '';
        const effChoice = S.flags.cultPillChoice || '';
        const pureDaily = Math.max(0.1, Laws().dailyCultivateExp(S, p, qi, false));
        const boostDaily = Math.max(0.1, Laws().dailyCultivateExp(S, p, qi, effChoice !== ''));
        const selPillObj = expPills.find(x => x.id === effChoice);
        const selPillDef = selPillObj ? FRX.Data.Items[effChoice] : null;
        const estPills7 = effChoice ? Math.min(selPillObj ? selPillObj.count : 0, Math.floor(7 / 12) + 1) : 0;
        const estPillGain1 = selPillDef && selPillDef.baseExp ? Math.round(selPillDef.baseExp * Math.max(0.12, 1 - (p.tolerance[effChoice] || 0))) : 0;
        const remExp = Math.max(0, expNeed - (p.exp || 0));
        const etaPureDays = Math.ceil(remExp / pureDaily);
        const noPillTail = expPills.length === 0 ? (p.realm !== '炼气' ? '你身上暂无增元丹药。当前以静修温养真元、化去丹毒为主（筑基期专属丹方与后续进阶将在后续阶段开放）。' : '你身上暂无增元丹药，纯苦修虽慢但扎实；按此纯苦修速度，距冲击下一层预计还需约 ' + etaPureDays + ' 日，日后得丹药或入门传功可提速。') : '';
        const prev7Text = effChoice && selPillObj
          ? `选「${E(selPillDef.name)}助修」：7 日约得真元 +${Math.round(boostDaily * 7 + estPillGain1 * estPills7)}（含约服 ${estPills7} 粒丹 +${estPillGain1 * estPills7}，纯吐纳 +${Math.round(boostDaily * 7)}）——比纯苦修快得多！`
          : (expPills.length === 0
            ? `当前为「纯苦修」：7 日约得真元 +${Math.round(pureDaily * 7)}（不耗丹药）。${noPillTail}`
            : `当前为「纯苦修」：7 日约得真元 +${Math.round(pureDaily * 7)}（不耗丹药）。按纯苦修速度距下一层预计约 ${etaPureDays} 日；切换黄龙丹助修可大幅缩短。`);
        return `<div class="cult-mode-box">
        <div style="font-size:13px;color:#4a4237;font-weight:bold;margin-bottom:6px;">闭关辅助方式（选择后顶栏静修与本面板通用，账目全透明）：</div>
        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
          <select id="sel_cult_pill" style="padding:6px 10px;border-radius:4px;border:1px solid #b9ab8d;background:#faf5ea;font-size:13px;max-width:100%;">
            <option value="" ${effChoice === '' ? 'selected' : ''}>纯苦修 · 不自动服丹（慢但不耗底牌丹药）</option>
            ${expPills.map(x => `<option value="${x.id}" ${effChoice === x.id ? 'selected' : ''}>自动辅以${E(FRX.Data.Items[x.id].name)}（每12日服1粒 · 余 ${x.count} 粒 · 大幅提速）</option>`).join('')}
          </select>
          ${effChoice === '' && Sref().countItem(p, 'pill_huanglong') > 0 ? `<button class="btn-sm" data-fact="quickAutoPill">一键开启黄龙丹助修（余 ${Sref().countItem(p, 'pill_huanglong')} 粒）</button>` : ''}
        </div>
        <div class="cult-preview-note" id="cultPreviewNote" data-pure-daily="${pureDaily.toFixed(2)}" data-boost-daily="${boostDaily.toFixed(2)}">${prev7Text}</div>
        <div class="test-btns" style="gap:8px;margin-top:8px;align-items:center;">
          <button class="btn-sm zhu-solid cult-main-btn" data-fact="cultDays" data-days="7" title="点这里最省心：直接闭关七日稳步增长真元">静修七日（推荐）</button>
          <button class="btn-ghost" data-fact="cultDays" data-days="30" title="闭关 30 日">静修一月</button>
          <button class="btn-ghost" data-fact="cultDays" data-days="90" title="闭关 90 日">闭关三月</button>
          <button class="btn-ghost" data-fact="cultDays" data-days="180" title="闭关 180 日">闭关半年</button>
          <button class="btn-ghost" data-fact="cultDays" data-days="365" title="闭关 365 日">闭关一年</button>
        </div>
      </div>`;
      })()}

      ${(() => {
        if (p.realm !== '炼气' && p.realm !== '筑基') return '';
        if (p.realm === '炼气' && p.layer < 10) return '';
        const z = Sref().ensureZhujiLedger(p);
        const have = Sref().countItem(p, 'pill_zhuji');
        const bNames = { loot_lu: '陆师兄缴获', sect_grant: '宗门/师门赐丹', self_refined: '自行炼制', unknown_4th: '来历未明' };
        const line = ['loot_lu', 'sect_grant', 'self_refined', 'unknown_4th'].map(b => bNames[b] + '：余 ' + (z[b].got - z[b].used) + ' / 耗 ' + z[b].used).join(' · ');
        const boxOpen = '<div class="zhuji-stage-box" data-testid="zhujiBox" style="margin:16px 0;padding:12px 14px;border-radius:6px;background:rgba(166,58,43,0.05);border:1px solid rgba(166,58,43,0.22);font-size:13px;line-height:1.8;color:#4a4237;">';
        if (p.realm === '筑基') {
          return boxOpen + `<b style="color:#2f4f4f;">✦ 筑基冲关 · 已踏入【${E(Laws().realmLabel(p))}】</b><div>累计冲关 ${z.attempts} 次 · 批次总账：${E(line)}。</div></div>`;
        }
        const pend = S.flags && S.flags.zhujiConfirmPending;
        if (pend && have >= pend.count) {
          const probNow = Math.round(Laws().zhujiChanceEstimate(p, pend.count) * 1000) / 10;
          return boxOpen + `<b style="color:#a63a2b;">确认闭死关冲击筑基？</b>
            <div style="margin:6px 0;">即将服下 <b>${pend.count}</b> 粒筑基丹（按批次顺序扣减），静室闭关 <b>90 天</b>化开药力。综合预估成功率约 <b>${probNow}%</b>。若失败：元气大伤、丹毒上升，最多折损 1 层修为（不跌破炼气十层、不爆体亡命）。</div>
            <div class="test-btns" style="gap:8px;margin-top:6px;">
              <button class="btn-sm zhu-solid" data-fact="zhujiConfirm">确认服药，闭关三月（耗 ${pend.count} 粒）</button>
              <button class="btn-ghost" data-fact="zhujiCancel">再想想，先不冲动</button>
            </div></div>`;
        }
        const maxSel = Math.min(8, have);
        const defCnt = have === 0 ? 1 : (p.rootKey === 'four' ? Math.min(8, have) : Math.min(2, have));
        const opts = [];
        for (let n = 1; n <= maxSel; n++) opts.push(`<option value="${n}" ${n === defCnt ? 'selected' : ''}>服 ${n} 粒（预估成功率约 ${Math.round(Laws().zhujiChanceEstimate(p, n) * 1000) / 10}%）</option>`);
        const body = have > 0
          ? `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:6px;">
               <select id="sel_zhuji_count" style="padding:6px 10px;border-radius:4px;border:1px solid #b9ab8d;background:#faf5ea;font-size:13px;">${opts.join('')}</select>
               <button class="btn-sm zhu-solid" data-fact="zhujiAttempt">闭关三月冲击筑基（耗 ${defCnt} 粒起选）</button>
             </div>`
          : `<div style="margin-top:6px;"><button class="btn-sm" disabled>闭关三月冲击筑基（缺筑基丹）</button><div style="font-size:12.5px;color:#6e6253;margin-top:4px;">静室已备，只欠筑基丹（此类丹药坊市商号绝不挂牌，须宗门赐下或夺天地造化而得）。</div></div>`;
        return boxOpen + `<b style="color:#a63a2b;">炼气后期 · 筑基冲关</b> <span style="font-size:12px;color:#6e6253;">当前持丹 ${have} 粒 · 四层墙后真正仙凡之关</span>
          <div style="margin-top:4px;font-size:12px;color:#5b544a;">批次明账：${E(line)}</div>${body}</div>`;
      })()}

      <h4 style="margin:18px 0 8px;font-size:15px;color:#2f4f4f;">丹炉炼药（每炉耗时两日走真实时序 · 成丹技艺+4 / 废炉+2 · 附产丹渣肥 2 份）</h4>
      <div style="font-size:12.5px;color:#5b544a;margin:-2px 0 10px;">当前炼丹技艺 <b style="color:#2f4f4f;">${Math.round(p.alchSkill || 15)}</b> / 95 · 药理 ${Math.round(p.pharmacology || 20)} · 药书加成 ${Math.round(((p.alchNotesBonus || 0) + (p.hasMoBook ? 0.04 : 0)) * 100)}%<span style="margin-left:6px;color:#7a6f60;">（成丹率预览已按本次实扣药龄计算，所见即所得；连炼每炉同样各耗两日，遇变故自停）</span></div>
      ${S.flags && S.flags.refineReport ? `<div class="recipe-report-card" style="margin-bottom:12px;padding:11px 13px;border-radius:6px;background:rgba(47,79,79,0.07);border:1px solid rgba(47,79,79,0.25);font-size:13px;line-height:1.8;color:#2b2926;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px;"><b style="color:#2f4f4f;">开炉简报</b><button class="btn-ghost" style="padding:2px 8px;font-size:12px;" data-fact="clearRefineReport">收起</button></div>
        <div>${E(S.flags.refineReport)}</div>
      </div>` : ''}
      <div class="recipe-grid">${Object.entries(FRX.Data.Recipes).map(([rid, r]) => {
        const lacks = r.herbIds.map((hid, i) => {
          const have = p.inv.filter(x => x.id === hid && x.count > 0 && (x.ageYears || 0.1) >= r.minYears[i]).reduce((s, x) => s + (x.count || 1), 0);
          return have >= 2 ? null : { hid, name: FRX.Data.Items[hid].name, minY: r.minYears[i], have };
        }).filter(Boolean);
        const ready = lacks.length === 0;
        const maxC = Actions().maxCraftCount ? Actions().maxCraftCount(S, rid) : 1;
        const batchBtns = (maxC >= 2 ? `<button class="btn-sm" data-fact="refineBatch" data-rid="${rid}" data-times="${maxC >= 5 ? 5 : (maxC >= 3 ? 3 : 2)}" title="连续开炼，每炉各耗两日，遇变故自停">连炼 ${maxC >= 5 ? 5 : (maxC >= 3 ? 3 : 2)} 炉（${(maxC >= 5 ? 5 : (maxC >= 3 ? 3 : 2)) * 2} 日）</button>` : '') +
          (maxC >= 5 ? `<button class="btn-sm zhu" data-fact="refineBatch" data-rid="${rid}" data-times="3" title="连续开炼 3 炉共 6 日">连炼 3 炉</button>` : '');
        const ratePct = Math.round((FRX.Engine.Laws.refineRateFor ? FRX.Engine.Laws.refineRateFor(p, null, rid) : 0.6) * 100);
        const matChips = r.herbIds.map((hid, i) => {
          const minY = r.minYears[i];
          const have = p.inv.filter(x => x.id === hid && x.count > 0 && (x.ageYears || 0.1) >= minY).reduce((s, x) => s + (x.count || 1), 0);
          const ok = have >= 2;
          return `<span class="mat-chip ${ok ? 'ok' : 'lack'}">${ok ? '✓' : '○'} ${E(FRX.Data.Items[hid].name)} <b>${Math.min(have, 99)}/2</b><em>药龄≥${minY}年</em></span>`;
        }).join('');
        return `<div class="item-row recipe-card ${ready ? 'recipe-ready' : ''}">
          <div class="recipe-main">
            <div class="ir-name">${E(r.name)} ×${r.count}<span class="rate-badge">成丹率 ${ratePct}%${!(p._refineWins > 0) && ready ? ' · 首炉保底' : ''}</span>${ready ? '<span class="pill-tag-ok">材料已齐</span>' : '<span class="pill-tag-lack">尚缺药材</span>'}</div>
            <div class="mat-chip-row">${matChips}</div>
            ${r.desc ? `<div class="ir-desc recipe-desc-sub">${E(r.desc)}</div>` : ''}</div>
          <div class="ir-btns">
            ${ready ? `<button class="btn-sm zhu" data-fact="refine" data-rid="${rid}">开炉炼一炉</button>${batchBtns}` : `<button class="btn-sm" data-fact="goHerbSource" data-hid="${lacks[0].hid}">去备齐药草 ›</button>`}
          </div>
        </div>`;
      }).join('')}</div>

      <h4 style="margin:18px 0 8px;font-size:15px;color:#2f4f4f;">丹药服用与书卷研读</h4>
      ${pillsInBag.length ? pillsInBag.slice().sort((a, b) => {
        const ta = (FRX.Data.Items[a.id] || {}).pillType === 'exp' ? 0 : 1;
        const tb = (FRX.Data.Items[b.id] || {}).pillType === 'exp' ? 0 : 1;
        return ta - tb;
      }).map(it => `<div class="item-row"><div><div class="ir-name">${E(FRX.Data.Items[it.id].name)} ×${it.count}${FRX.Data.Items[it.id].pillType === 'heal' ? ' <span class="pill-tag-lack">疗伤用 · 只补气血不涨真元</span>' : (FRX.Data.Items[it.id].pillType === 'exp' ? ' <span class="pill-tag-ok">增元丹 · 提升真元</span>' : '')}</div><div class="ir-desc">${E(FRX.Data.Items[it.id].desc)}</div></div><div class="ir-btns"><button class="btn-sm" data-fact="takePill" data-pid="${it.id}">服一粒</button></div></div>`).join('') : '<div style="font-size:13px;color:#6e6253;margin-bottom:10px;">囊中目前没有丹药。</div>'}
      ${['book_sun_notes', 'book_mo_notes'].filter(id => Sref().countItem(p, id) > 0).map(id => { const readDone = (id === 'book_sun_notes' && (p.alchNotesBonus || 0) >= 0.08) || (id === 'book_mo_notes' && p.hasMoBook); return `<div class="item-row"><div><div class="ir-name">${E(FRX.Data.Items[id].name)}</div><div class="ir-desc">${readDone ? '已逐页吃透记牢，再读只是温习，不会重复增添药理属性' : '花六天静心研读，永久提升药理与成丹心得（仅初次研读生效）'}</div></div><div class="ir-btns"><button class="btn-sm" data-fact="readBook" data-bid="${id}" ${readDone ? 'disabled' : ''}>${readDone ? '已研读通透' : '静心研读'}</button></div></div>`; }).join('')}
      `;
    }

    if (type === 'shop') {
      const shopId = data.shopId || 'pharmacy';
      const names = { pharmacy: '回春堂药铺 · ' + (S.people.npc_sun && S.people.npc_sun.dead ? '伙计看店（孙药师已故）' : '孙药师柜台'), smith: '铁匠暗器铺 · 钱铁匠的炉子', grocery: '杂货米行 · 百货俱全' };
      const stock = Actions().shopStock(shopId);
      const node = FRX.Data.Nodes[p.location];
      const mult = (node && S.world.regionState[node.region]) ? S.world.regionState[node.region].priceMult : 1;
      const buyRows = stock.map(id => {
        const it = FRX.Data.Items[id];
        if (!it) return '';
        const price = Actions().buyPriceFor(it) * mult;
        const isHerb = id.indexOf('herb_') === 0;
        const subDesc = isHerb ? E(it.desc) + '<br><span style="color:#5b6b62;font-size:12px;">每份 2 株 · 一年生鲜药材：适合交公账、配药散；炼黄龙丹需≥3年陈药，须自己在药田种足年份</span>' : E(it.desc);
        return `<div class="item-row"><div><div class="ir-name">${E(it.name)}${isHerb ? ' ×2株' : ''} <span style="color:#a63a2b;font-size:13px;">${price.toFixed(1)} 两</span></div><div class="ir-desc">${subDesc}</div></div><div class="ir-btns"><button class="btn-sm zhu" data-fact="buyItem" data-sid="${shopId}" data-iid="${id}" ${p.silver < price ? 'disabled' : ''}>${p.silver < price ? '银钱不足' : '买下'}</button></div></div>`;
      }).join('');
      const sellRows = p.inv.map((it, i) => {
        const def = FRX.Data.Items[it.id];
        if (!def || def.unsellable || it.id === 'book_sun_notes') return '';
        if (it.count != null && it.count <= 0) return '';
        const val = Actions().sellValueFor(S, it);
        return `<div class="item-row"><div><div class="ir-name">${E(FRX.Data.itemLabel(it.id, it))} ×${it.count == null ? 1 : it.count}</div><div class="ir-desc">折给掌柜约可换 ${val.toFixed(1)} 两白银（按药龄市价五成收货）</div></div><div class="ir-btns"><button class="btn-sm" data-fact="sellIdx" data-idx="${i}">卖出整堆</button></div></div>`;
      }).join('');
      return `<div style="margin-bottom:8px;font-size:13.5px;color:#5b544a;">${E(names[shopId])} · 地区物价浮动 ${(mult * 100).toFixed(0)}% · 你现有白银 <b style="color:#a63a2b;">${p.silver.toFixed(1)}</b> 两</div>
        ${shopId === 'pharmacy' && !(S.people.npc_sun && S.people.npc_sun.dead) ? `<div style="margin-bottom:10px;"><button class="btn-ghost" data-fact="openNpcDialogue" data-uid="npc_sun">先跟柜台后的孙药师说说话</button></div>` : ''}
        ${(shopId === 'pharmacy') ? (() => {
          const sun = S.people.npc_sun;
          const bIdx = sun && sun.dead && Array.isArray(sun.inv) ? sun.inv.findIndex(it => it.id === 'book_sun_notes' && (it.count == null ? 1 : it.count) > 0) : -1;
          if (bIdx < 0 || Sref().countItem(p, 'book_sun_notes') > 0 || (p.alchNotesBonus || 0) >= 0.08) return '';
          const aff = (sun.rel && sun.rel.affinity) || 0;
          const canFavor = aff >= 40 || (p.pharmacology || 20) >= 30;
          return `<div class="card" style="margin:0 0 14px;padding:12px 14px;border:1px solid #b8a67c;background:#fbf7ec;">
            <div class="sec-title" style="font-size:14px;">故人遗物 · 孙药师手批《炮炙札记》</div>
            <p style="margin:6px 0;font-size:12.5px;line-height:1.8;color:#5b544a;">孙药师已经不在了。回春堂伙计整理他生前用的矮柜时，翻出了这本蓝布包着的旧册子——老人没能亲手交托出去，里面密密麻麻的小楷批注还清晰如昨。这册子不是铺中卖的货，全天下仅此一本。</p>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button class="btn-sm zhu" data-fact="sunLegacyNotes" data-mode="favor" ${canFavor ? '' : 'disabled'}>${canFavor ? '念往日药园情分，请铺中奉还遗稿' : '情分与药理资历尚浅，不能凭情求取'}</button>
              <button class="btn-sm" data-fact="sunLegacyNotes" data-mode="silver" ${(p.silver || 0) >= 20 ? '' : 'disabled'}>添一份谢仪银 20 两，将遗稿赎回归档</button>
            </div>
          </div>`;
        })() : ''}
        <h4 style="color:#2f4f4f;">柜上现货</h4>${buyRows}
        <h4 style="color:#2f4f4f;margin-top:20px;">你囊中的货（点卖出）</h4>${sellRows || '<div style="color:#8c8273;font-size:13px;">可卖的东西不多。</div>'}`;
    }

    if (type === 'backHill') {
      const isHan = p.uid === 'npc_hanli';
      const hanW = Sref().hanLiWhereabouts(S);
      const hereStashes = S.stashes.filter(st => st.node === p.location && !st.opened);
      return `<div style="font-size:14px;line-height:1.9;color:#5b544a;margin-bottom:12px;">后山古木参天、落叶没膝，是七玄门后山最僻静的去处。这里没有门规约束，只有你的胆子与手脚。</div>
        <div class="test-btns" style="flex-direction:column;align-items:stretch;gap:10px;">
          <button class="act-card" data-fact="forage"><span class="ac-title">入林采药寻山参（耗五日）</span><span class="ac-sub">采些寻常药材与山珍，或卖给药铺换盘缠，或留着炼丹</span></button>
          <button class="act-card" data-fact="openDrawerStash"><span class="ac-title">寻个背阴土坡埋白玉盒</span><span class="ac-sub">把不能随身带去下一世的东西封进白玉盒埋在此地（会在舆图留朱笔私标）</span></button>
          ${hereStashes.length ? `<button class="act-card special" data-fact="openDrawerStash"><span class="ac-title">挖掘此地埋着的玉盒（共 ${hereStashes.length} 只）</span><span class="ac-sub">土下埋着${hereStashes.map(s => E(s.byName + '于' + (Math.round((S.day - s.buriedDay) / 365) + '年前')) + '埋的盒子').join('；')}</span></button>` : ''}
          ${!isHan && !S.people.npc_hanli.dead && !hanW.away ? `
            <button class="act-card" data-fact="scoutHan"><span class="ac-title">【暗中观察】蹲守韩立那几亩古怪药田（耗三日）</span><span class="ac-sub">那少年种的药为什么长得那么快？或许你能亲眼撞见他藏着什么秘密……</span></button>
            <button class="act-card danger" data-fact="stealHan"><span class="ac-title">【摸黑偷药】潜入他的秘密药圃盗挖百年药草</span><span class="ac-sub">一旦得手就是几十年甚至百年老药！但若被韩立撞见……他绝不会善罢甘休</span></button>
            <button class="act-card danger" data-fact="robHan"><span class="ac-title">【谋财害命】趁夜色对韩立下杀手，图谋他的身家宝物</span><span class="ac-sub">若传闻为真，他身上那件逆天之物足以让任何修士疯狂——但他极难杀，反杀风险极高！</span></button>
          ` : ''}
          ${!isHan && hanW.away && !S.people.npc_hanli.dead ? `<div class="item-row" style="display:block;font-size:13px;color:#5b544a;"><b>故人去向 · 韩立</b>：那几亩他当年侍弄过的药田已交还门中。他${E(hanW.publicText)}，后山旧圃如今再无当日的身影。</div>` : ''}
          ${!isHan && S.world.bottle.ownerUid !== p.uid && (S.world.bottle.spot === 'buried_soil' || S.people.npc_hanli.dead || !S.people.npc_hanli) ? `<button class="act-card special" data-fact="digBottle"><span class="ac-title">【掘土寻瓶】在后山药田与乱石坡翻土寻找埋藏的瓶子（耗四日）</span><span class="ac-sub">韩立为人极苟，从不把最要紧的东西随身带。若他死了或跑了，小瓶多半还在土里！</span></button>` : ''}
          ${isHan && S.world.bottle.ownerUid !== p.uid ? `<button class="act-card special" data-fact="findBottle"><span class="ac-title">循着记忆去乱石坡寻找当年拾得的小绿瓶</span><span class="ac-sub">小绿瓶现在不在你身上，你若不去找，它迟早会落到别人手里！</span></button>` : ''}
        </div>`;
    }

    if (type === 'stash') {
      const node = data.node || p.location;
      const stashes = S.stashes.filter(x => x.node === node && !x.opened);
      const marks = S.privateMarks.filter(x => x.node === node);
      return `<div style="font-size:13.5px;color:#5b544a;line-height:1.85;margin-bottom:12px;">你人在<b>${E((FRX.Data.Nodes[node] || {}).name)}</b>。埋在土里的白玉盒只有手上有<b>白玉盒（铁匠铺 16 两一只）</b>才能封新物；挖旧盒不限位置只要人站在这里。</div>
        ${stashes.length ? stashes.map(st => `<div class="item-row"><div><div class="ir-name">白玉盒 · ${E(st.byName)}埋于${st.buriedDay}天（距今 ${((S.day - st.buriedDay) / 365).toFixed(1)} 年）</div><div class="ir-desc">${E(st.note)}</div></div><button class="btn-sm zhu" data-fact="digStash" data-sid="${st.id}">动手挖回</button></div>`).join('') : `<div style="font-size:13px;color:#7a7064;margin-bottom:8px;">此处眼下没有尚未挖出的白玉盒（已挖过的土坑不再重复列出）。</div>`}
        <div class="item-row" style="border-style:dashed;">
          <div><div class="ir-name">封一只新的白玉盒埋在此处</div><div class="ir-desc">从身上挑一件物品封进白玉盒（先自动耗 1 只白玉盒道具），并自动在舆图留下朱笔私标</div></div>
          <button class="btn-sm" data-fact="openBuryPicker">挑选物品埋入</button>
        </div>
        ${data.buryMode ? p.inv.filter(it => FRX.Data.Items[it.id] && !FRX.Data.Items[it.id].unsellable && !(it.count != null && it.count <= 0)).map((it) => { const realIdx = p.inv.indexOf(it); return `<div class="item-row"><div><div class="ir-name">${E(FRX.Data.itemLabel(it.id, it))} ×${it.count == null ? 1 : it.count}</div></div><button class="btn-sm zhu" data-fact="buryIdx" data-idx="${realIdx}" data-node="${node}">把这一份封存埋入</button></div>`; }).join('') : ''}
        <h4 style="color:#2f4f4f;margin-top:18px;">此地朱笔私标（只有你看得见，跨世保留）</h4>
        ${marks.length ? marks.map(mk => `<div class="life-item"><div class="life-text">✎ ${E(mk.text)} <span style="font-size:11px;color:#a63a2b;">（第 ${mk.lifeNum} 世留下）</span></div></div>`).join('') : '<div style="font-size:13px;color:#8c8273;">此地还没有你的朱笔记号。</div>'}
        <div style="margin-top:10px;display:flex;gap:8px;"><input id="pm_text" placeholder="写一句给下一世自己的提示……" style="flex:1;padding:7px 10px;border:1px solid #b9ab8d;border-radius:4px;background:#faf5ea;font-family:inherit;"/><button class="btn-sm zhu" data-fact="addPrivateMark" data-node="${node}">写下私标</button></div>
        <h4 style="color:#2f4f4f;margin-top:18px;">附近荒冢碑林</h4>
        ${S.graves.filter(g => g.node === node).length ? S.graves.filter(g => g.node === node).slice(0, 30).map(g => { const dp = S.people[g.personUid]; const led = dp && Array.isArray(dp.lifeLedger) ? dp.lifeLedger.slice(0, 12) : []; return `<div class="item-row" style="display:block;"><div><div class="ir-name">墓碑 · ${E(g.name)}</div><div class="ir-desc">卒于越历第 ${FRX.Engine.State.yearNumOfDay(g.deathDay)} 年（约 ${Math.round(g.ageText || 0)} 岁）。死因：${E(g.cause || '世事无常')}</div><details class="gd-ledger-fold" style="margin-top:4px;font-size:12px;"><summary style="cursor:pointer;color:#6b5a46;">展开生前大事年表</summary><div style="margin-top:4px;padding-left:6px;line-height:1.6;color:#5b544a;">${dp && dp.lifeArchiveNote ? `<div style="margin-bottom:3px;">${E(dp.lifeArchiveNote)}</div>` : ''}${led.length ? led.map(e => `<div>第 ${E(e.day)} 日 · ${E(e.text)}</div>`).join('') : `<div>${E(g.epitaph || '墓碑无名，旧踪已散入山野尘烟。')}</div>`}</div></details></div></div>`; }).join('') : '<div style="font-size:13px;color:#8c8273;">后山义冢方向很安静，还没有你认识的人葬在这里。</div>'}
      `;
    }

    if (type === 'moRoomDoor') {
      const mo = S.people.npc_mo;
      const age = (S.day - p.birthDay) / 365;
      // 正典 X1：真实四层且满 14.3 岁即可进后屋面对墨的试探；或满 15 岁墨主动召见
      const leftWorm = p.chongwan ? (p.chongwan.deadlineDay - S.day) : null;
      const canAntidote = p.chongwan && leftWorm <= 85;
      const moTg = (S.mode === 'hanli' || (S.flags && S.flags.moDisciple)); const canWormOffer = moTg && S.world.moStage !== 'chongwan_taken' && S.world.moStage !== 'antidote_taken' && S.world.moStage !== 'duoshe_done' && !p.chongwan && (p.layer >= 4 && age >= 14.3 || age >= 15.0) && (!S.world.moWormDeferUntil || S.day >= S.world.moWormDeferUntil);
      const moAwareHere = !S.people.npc_mo.dead && !p.chongwan && FRX.Engine.Guide && FRX.Engine.Guide.moAwareness(S).tier !== 'awake';
      return `<div style="font-size:14.5px;line-height:1.95;margin-bottom:14px;">后屋门前种着两株半死不活的药兰，廊下弥漫着一股浓得化不开的药味。<br>
        ${p.chongwan ? `<b style="color:#a63a2b;">你体内那颗「尸虫丸」死线还剩 ${leftWorm} 天！</b>每到夜深人静，小腹深处总会传来一丝细微的蠕动感。` : (moTg && moAwareHere ? '墨师父就住在这扇门后——亲手把你从外门挑出来、教你识字传你医术的内功恩师。你今日收了田里的药材，正好该进去给师父请个安、让他瞧瞧你的功课。' : (moTg ? '墨居仁就靠坐在这扇门后——你的授业师父，神手谷里一言九鼎的掌权人。' : '墨居仁就靠坐在这扇门后——七玄门有名的神医、神手谷之主。你与他并无师徒名分，只是谷中普通弟子，进去拜访需自量力。'))}
      </div>
      <div style="display:grid;gap:10px;">
        ${canAntidote ? `<button class="act-card danger" data-fact="enterMoAntidote"><span class="ac-title"><i class="gate-tag">剧情关口</i>【虫丸只剩 ${leftWorm} 天】推门进去，与墨大夫当面摊牌求药</span><span class="ac-sub">徐福已备好解药，只看你能拿出什么让他不得不给的筹码</span></button>` : ''}
        ${canWormOffer ? (moAwareHere
          ? `<button class="act-card" data-fact="enterMoWorm" style="border-color:rgba(155,123,62,.6);"><span class="ac-title"><i class="gate-tag warn">师父相请</i>药童来传话：“师父一早上煮了参茶，请你去后屋坐坐”</span><span class="ac-sub">师父难得主动请你喝茶，盛情难却——进屋后局势由你当场应对（点击会先弹出行前确认，可先看清楚再进）</span></button>`
          : `<button class="act-card danger" data-fact="enterMoWorm"><span class="ac-title"><i class="gate-tag">剧情关口</i>【时辰已到】师父遣药童来传话：“墨老请你后屋说话”</span><span class="ac-sub">茶已经沏好了，他手里那只白瓷瓶究竟是什么，你心里隐隐发寒——进去面对这场师徒局</span></button>`) : ''}
        <button class="act-card" data-fact="openNpcDialogue" data-uid="npc_mo"><span class="ac-title">${p.uid === 'npc_hanli' ? '入内给师父请安照面（交药账 · 请把脉授功 · 聊家常）' : '以晚辈/求医之礼入内请安照面（日常）'}</span><span class="ac-sub">${p.uid === 'npc_hanli' ? '与师父相处不触发摊牌：交一株普通药材得赏银、隔 12 日请他把脉得口诀真元，离开点「告辞」' : '听听墨神医说些什么（登门叙话按所选选项耗时）'}</span></button>
        <button class="act-card" data-fact="nightSnoopMo"><span class="ac-title"><i class="gate-tag warn">冒险</i>趁他外出采药或午睡，悄悄摸进后屋搜寻秘密</span><span class="ac-sub">${moAwareHere ? '（你此刻对师父尚无确凿疑心，贸然翻屋后果极重——若非有十分的把握别轻易造次）' : '说不定能找到他的药方、银瓶或来往密信——但被抓现行便是不死不休'}</span></button>
      </div>`;
    }

    if (type === 'moRoomAfter') {
      return `<div style="font-size:14.5px;line-height:1.9;margin-bottom:12px;">墨大夫身故后的后屋门窗半掩，屋里还残留着浓重的苦药与霉味。几件旧家具蒙着薄尘，床底似乎有砖块松动的痕迹。</div>
      <div class="test-btns" style="flex-direction:column;align-items:stretch;">
        ${S.world.moLootedByOther ? '<div style="font-size:13.5px;color:#7a7064;padding:10px 12px;border:1px dashed rgba(83,71,52,0.35);border-radius:6px;">床底暗格已被翻空，只剩些朽木屑和灰土，没什么可再搜的了。</div>' : '<button class="act-card" data-fact="searchDeadMo"><span class="ac-title">翻检后屋床底暗格与墨居仁遗物</span><span class="ac-sub">找出他的私印、银钱、《青囊医方残卷》与那封未寄出的家书（解开阴毒谜团的关键线索）</span></button>'}
      </div>`;
    }

    if (type === 'hall') {
      const hasLing = S.world.shenxianLing.ownerId === p.uid;
      return `<div style="font-size:14px;line-height:1.9;margin-bottom:12px;">议事正殿内香烟袅袅，七玄门马副门主高坐太师椅上。两边肃立着几名带刀长老，神色凝重——山下的野狼帮最近动作越来越大。</div>
        ${hasLing ? `<div class="act-card special" style="margin-bottom:10px;"><div class="ac-title">你怀里的升仙令正在发烫</div><div class="ac-sub">此令是越国七大仙门共同认下的引荐古令！若将此令呈给七玄门上层核实上报，仙门使者自会派人来接引你脱离凡尘武门、踏上真正的修仙大道。</div></div>
        <button class="act-card special" data-fact="offerShenxianLing"><span class="ac-title"><i class="gate-tag">剧情关口</i>【献上/出示升仙令】请七玄门马副门主紧急通传仙门使者验令</span><span class="ac-sub">一旦验明正身，七派仙缘之门将为你打开（第一圈圆满结局之一，也可继续留下游历）</span></button>` : ''}
        <div style="display:grid;gap:10px;">
          ${(() => { const hLeft = Math.max(0, 12 - (S.day - (S.flags.hallChoreLast != null ? S.flags.hallChoreLast : -99))); return `<button class="act-card" data-fact="hallChore" ${hLeft > 0 ? 'disabled' : ''}><span class="ac-title">${hLeft > 0 ? '门内这批杂役已做完（还需 ' + hLeft + ' 日派新活）' : '应一门内跑腿杂役，挣些门内钱粮（耗三日）'}</span><span class="ac-sub">${hLeft > 0 ? '门内杂活有定数，不可连日包揽——可先照看药田或去差事榜接委托' : '扛粮扫院三日换 9 两辛苦钱（每 12 日一轮大活，不耽误正经修行）'}</span></button>`; })()}
          <button class="act-card" data-fact="hallAskWar"><span class="ac-title">向门中执事打听野狼帮与江湖仙门传闻</span><span class="ac-sub">收取风声进《听闻录》</span></button>
        </div>`;
    }

    if (type === 'nearbyPeople') {
      const list = Stages().LifeNpc.availableNpcsAt(S, p.location);
      const hanW = Sref().hanLiWhereabouts(S);
      return `<div style="font-size:13.5px;color:#5b544a;margin-bottom:12px;">看看此刻谁就在这左近，登门去打个照面吧（每次登门照面花一天时间）。对修行中人可先不花时日、以神识远探其气机深浅（藏拙与否一观便知）。</div>
        ${hanW.away && (p.location === 'shenshou' || p.location === 'caimen') && !S.people.npc_hanli.dead ? `<div class="item-row" style="display:block;font-size:13px;color:#5b544a;margin-bottom:10px;"><b>故人去向 · 韩立</b>：他${E(hanW.publicText)}，此处已寻不见他的人影。</div>` : ''}
        ${list.length ? list.map(n => {
          const uid = n.folk ? n.folk.id : n.uid;
          const note = (!n.folk && S.flags && S.flags.probeNotes && S.flags.probeNotes[uid]) ? S.flags.probeNotes[uid] : null;
          const np = n.person || n;
          const canProbe = !n.folk && (np.realm === '炼气' || np.realm === '筑基' || (np.layer || 0) > 0);
          return `<div style="margin-bottom:8px;"><button class="act-card full-w" style="margin-bottom:0;width:100%;" data-fact="openNpcDialogue" data-uid="${uid}"><span class="ac-title">${E(n.name)} <span style="font-size:12px;font-weight:normal;color:#7a6f60;">${E(n.sub)}</span></span><span class="ac-sub">${n.folk ? '市井营生乡邻，手里有各式各样的消息' : '与你说得上话，心里装着各自的人生账本'}</span></button>${canProbe ? `<div style="display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin-top:5px;padding-left:4px;"><button class="btn-ghost" style="padding:3px 10px;font-size:12px;" data-fact="probeNpc" data-uid="${uid}" title="以神识探查其修为虚实，不花天数，耗 4 点神清">凝神探查气机（耗4神清）</button>${note ? `<span style="font-size:12px;color:#3d5a47;">${E(note.text)} <em style="font-style:normal;color:#8c8273;">（第 ${note.day} 日探得）</em></span>` : ''}</div>` : ''}</div>`;
        }).join('') : '<p style="color:#8c8273;">附近一时没碰上熟人，去茶棚坐坐罢。</p>'}`;
    }

    if (type === 'bottleMystery') return bottleMysteryHtml(S);
    if (type === 'guide') return guideDrawerHtml(S);
    if (type === 'origin') return originBookHtml(S, data);
    if (type === 'jobs') return jobsDrawerHtml(S);

    return '<p>暂无可显示内容。</p>';
  }

  // 各面板与「生计手艺百科」key 的映射；未收起过的功能首次打开时自动在面板顶部附一张引入教学卡
  const DRAWER_FEATURE_MAP = { farm: 'farm', cultivate: 'cultivate', shop: 'shop', moRoomDoor: 'moVisit', nearbyPeople: 'people', jobs: 'jobs' };
  function featureIntroHtml(S, fkey) {
    const fg = Guide().getFeatureGuide ? Guide().getFeatureGuide(S, fkey) : Guide().FEATURE_GUIDES[fkey];
    if (!fg) return '';
    const E = esc;
    return `<div class="feat-intro-card">
      <div class="fic-head">
        ${FRX.UIArt && FRX.UIArt.ficSealHtml && fkey === 'bottle' ? FRX.UIArt.ficSealHtml('bottle_plain', fg.icon) : `<span class="fic-seal">${E(fg.icon)}</span>`}
        <div class="fic-titles"><b>${E(fg.title)}</b><span>${E(fg.sub)}</span></div>
        <span class="fic-new-tag">新手引入 · 功能说明</span>
      </div>
      <div class="fic-what">${E(fg.what)}</div>
      <div class="fic-cols">
        <div class="fic-box"><b>三步怎么点</b><ol>${fg.steps.map(st => `<li>${E(st)}</li>`).join('')}</ol></div>
        <div class="fic-box ledger"><b>投入产出账</b><p>${E(fg.ledger)}</p></div>
      </div>
      <div class="fic-pitfall"><b>新手最容易吃亏的地方：</b>${E(fg.pitfall)}</div>
      ${fg.canonNote ? `<div class="fic-pitfall" style="background:#f8f3e4;border-color:#d6c393;color:#4b3b18;"><b>原著里的这一课：</b>${E(fg.canonNote)}</div>` : ''}
      <div class="fic-foot">
        <span class="fic-hint">此卡只出现这一次，收起后想重看可随时去「分步手册 → 生计手艺百科」。</span>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn-ghost" data-fact="dismissFeatureIntro" data-key="${E(fkey)}">明白了，收起这张说明</button>
        </div>
      </div>
    </div>`;
  }
  FRX.UIScene.featureIntroHtml = featureIntroHtml;
  const SECT_LIFE_FEATURE_MAP = {
    overview: 'sect_overview', yuelu: 'sect_yuelu', baiyao: 'sect_baiyao', wanbao: 'sect_wanbao', wild: 'sect_wild',
    blood: 'sect_blood', tianxing: 'sect_tianxing', estate: 'sect_estate', yanling: 'sect_yanling', s4war: 'sect_s4war'
  };
  function topIntroHtml(S, type, data) {
    const E = function(s){return String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");};
    const fkey = type === 'sectLife'
      ? SECT_LIFE_FEATURE_MAP[(data && data.tab) || 'overview']
      : ((type === 'cultivate' && S.flags && S.flags.cultivateTab === 'martial') ? 'martial' : DRAWER_FEATURE_MAP[type]);
    if (fkey && S.flags && !(S.flags.seenFeatureIntro && S.flags.seenFeatureIntro[fkey])) {
      const fgObj = Guide() && Guide().getFeatureGuide ? Guide().getFeatureGuide(S, fkey) : (Guide() && Guide().FEATURE_GUIDES ? Guide().FEATURE_GUIDES[fkey] : null);
      const oneLine = fgObj && fgObj.ledger ? String(fgObj.ledger).split('。')[0].slice(0, 52) : (fgObj ? fgObj.sub : '先亲手点一下核心按钮试试，规则会随操作明白');
      S.flags._introExpanded = S.flags._introExpanded || {};
      const expanded = !!S.flags._introExpanded[fkey];
      const bar = `<div class="feature-strip ${expanded ? 'open' : ''}">
        <span class="fs-label">收益账</span>
        <span class="fs-text">${E(oneLine)}…</span>
        <button type="button" class="btn-ghost fs-toggle" data-fact="toggleFeatureIntro" data-key="${E(fkey)}">${expanded ? '收起说明' : '三步怎么点？'}</button>
        <button type="button" class="fs-close" title="收起这条提示" aria-label="知道了，收起提示" data-fact="dismissFeatureIntro" data-key="${E(fkey)}">×</button>
      </div>`;
      const full = expanded ? featureIntroHtml(S, fkey) : '';
      return `<div class="intro-top-wrap">${bar}${full}</div>`;
    }
    return '';
  }
  FRX.UIScene.drawerContent = function (S, type, data, activeTab) {
    return (type === 'farm' && data && data.scope === 'cave' ? '' : topIntroHtml(S, type, data)) + drawerContentRaw(S, type, data, activeTab);
  };

  // ==================== 任务指引与差事榜（韩立原著求生手册 + 宗门坊市委托） ====================
  const Guide = () => FRX.Engine.Guide;

  function goMapNode(ctx, nodeId) {
    if (typeof ctx.goNode === 'function') { ctx.goNode(nodeId); return; }
    if (ctx.switchTab) ctx.switchTab('map');
  }

  // 指引卡与指引抽屉的“一键直达”动作执行器（全部走正式 UI 抽屉/舆图/舞台接口，绝不改私字段）
  function timelineNodeHtml(t, i, showCanon, E, isCur) {
    isCur = isCur || t._isCur;
    return `<div class="tl-node ${isCur ? 'is-current' : ''}">
      <div class="tl-dot">${i + 1}</div>
      <div class="tl-body">
        <div class="tl-age">${E(t.age)} ${isCur ? '<span class="tl-cur-badge">你当前在这里</span>' : ''} <span class="tl-scope">${E(t.scope)}</span></div>
        <div class="tl-title">${E(t.title)}</div>
        <div class="tl-canon">${E(showCanon ? t.canon : '原著细节与后续走向已按角色当下认知折叠（点上方「剧透直说」开关可展开考据原文）。')}</div>
        <div class="tl-why"><b>活下来/破局的关键：</b>${E(t.why)}</div>
      </div>
    </div>`;
  }

  function originBookHtml(S, data) {
    data = data || {};
    const E = esc;
    const isHan = !!(S.mode === 'hanli' || me(S).isHanLi);
    const pages = isHan ? Guide().ORIGIN_PAGES.hanli : Guide().ORIGIN_PAGES.custom;
    const page = Math.max(0, Math.min(pages.length - 1, Number(data.page || 0)));
    const cur = pages[page];
    const illusMap = (FRX.UIArt && FRX.UIArt.STORY_ILLUS) || {};
    const hanImgs = [illusMap.departure, illusMap.chosen, illusMap.bottle, (FRX.UIArt && FRX.UIArt.SCENE_KV_SHENSHOU)];
    const hanCaps = [
      '绣像一 · 五里沟辞亲：娘缝平安符，三叔村口相候',
      '绣像二 · 炼骨崖外：记名弟子下山遇墨老，同门共入神手谷',
      '绣像三 · 药庐灯下：口诀月银翻一番，小绿瓶蒙尘四年',
      '今日起居之处 · 神手谷晨景（合册即入此间）'
    ];
    const cusImgs = [illusMap.mortal, illusMap.breath, illusMap.town];
    const cusCaps = [
      '世道百态 · 山脚官道行路凡人，遥望云海仙山',
      '灵根自证 · 蒲团吐纳感气：根骨在气机不在脸',
      '立足谋生 · 青牛镇药摊街市：先攒银再谈仙缘'
    ];
    const illusUrl = (isHan ? hanImgs[page] : cusImgs[page]) || '';
    const illusCap = isHan ? (hanCaps[page] || '') : (cusCaps[page] || '');
    const illusHtml = illusUrl ? `<figure class="ob-illus"><div class="ob-illus-frame"><img class="ob-illus-img" src="${illusUrl}" alt="${E(illusCap)}"><span class="ob-illus-seal">${isHan ? '绣像' : '插图'}</span></div><figcaption class="ob-illus-cap">${E(illusCap)}</figcaption></figure>` : '';
    return `<div class="origin-book">
      <div class="ob-ribbon"><span>${isHan ? '韩立正传 · 神手谷纪事' : '自创生涯 · 仙凡纪事'}</span><span>第 ${page + 1} / ${pages.length} 页</span></div>
      <div class="ob-era">${E(cur.era)}</div>
      <h2 class="ob-title">${E(cur.title)}</h2>
      ${illusHtml}
      <div class="ob-paras">${cur.paras.map(p => `<p>${E(p)}</p>`).join('')}</div>
      <div class="ob-note">${E(cur.note)}</div>
      <div class="ob-foot">
        <button class="btn-ghost" data-fact="originPrev" ${page <= 0 ? 'disabled' : ''}>‹ 上一页</button>
        ${page < pages.length - 1
          ? `<button class="btn-ink btn-zhu" data-fact="originNext">翻下一页 ›</button>`
          : `<button class="btn-ink btn-zhu" data-fact="originClose">翻开今日的日子 ›</button>`}
      </div>
    </div>`;
  }
  FRX.UIScene.originBookHtml = originBookHtml;

  function pushBottleNote(S, text) {
    S.bottleNotes = (S.bottleNotes || []).concat([{ day: S.day, text }]).slice(-10);
  }

  function bottleMysteryHtml(S) {
    const E = esc, b = S.world.bottle, st = Laws().bottleStageOf(b);
    const has = Laws().hasBottle(S, me(S));
    if (!has) return '<div class="card"><h4>那只青色小瓶不在你身上</h4><p style="line-height:1.85;">林间的墨绿细颈瓶早已易主，若想找回它，得先弄清它的下落。</p></div>';
    const meta = {
      forgotten: { seal: '瓶', tag: '阶段之一 · 初识小绿瓶（不知用途）', title: '小绿瓶：四年前捡来，到今天也没打开过' },
      absorbing: { seal: '光', tag: '阶段之二 · 小绿瓶夜夜吞星（蓄露待开）', title: '小绿瓶摆在屋外，星光真的在往瓶里钻' },
      unsealed: { seal: '液', tag: '阶段之三 · 金文开盖（一滴绿水不知药性）', title: '小绿瓶的盖子自己开了，瓶里只有一滴翠得发凉的绿水' },
      spilled: { seal: '苗', tag: '阶段之四 · 小绿瓶泼液之苗（一夜暴涨）', title: '小绿瓶泼出的碧水让药苗疯长了——可药能不能吃？' },
      mastered: { seal: '瓶', tag: '已成底牌 · 你亲手试出的小瓶铁律', title: '小绿瓶：你的随身百年药园（此秘绝不外传）' }
    }[st];

    let storyHtml = '', actionHtml = '';
    if (st === 'forgotten') {
      storyHtml = `<p>时光退回四年前的那个秋日。你才十岁，刚进神手谷没几个月，奉命去寻同来的伙伴张铁。穿过药园后头的小路时，你一脚踢开厚厚的落叶，脚尖碰到一个硬邦邦的东西，弯腰扒开枯叶一看——是只半个巴掌长、沉甸甸的细颈小瓶，绿莹莹的，瓶身上刻着几片叶子的花纹，像是上好的老玉却又带着股说不出的冰凉。</p>
        <p>那几天你稀奇得不得了。拿麻绳勒、拿石杵砸，瓶子连个白印子都没留下；有一夜你把它忘在屋外窗根下，半夜起夜时远远瞧见它周身围满了细小的白丝丝亮光，正当你想凑近看清楚，它又把瓶盖咬得死紧。没过几天，墨师父把你叫进药庐，说你口诀快入门了，从今往后要专心冲第一层，冲上去一层，每月赏你的银子就翻一倍。你一门心思扑在修炼上，早把这只「砸不开的空瓶子」塞进了脖子上娘缝的平安符皮袋最深处，一压就是四年。</p>
        <p style="color:#7a2d22;font-weight:bold;">今日重翻出来，瓶盖依旧纹丝不动。但现在的你已不是四年前那个懵懂村童了——你读过师父藏书的那些杂闻野志，心里头隐隐觉得：天底下不该有只好看又打不破的空瓶子。</p>`;
      actionHtml = `<div class="bottle-choice-row">
          <button class="act-card special full-w" data-fact="bottleObserve"><span class="ac-title">今夜天色清朗 · 把小绿瓶摆到屋外空旷无遮的院子里试试（耗 1 日）</span><span class="ac-sub">你四年前好像见过它在屋外发光。门窗紧闭可能挡住什么，干脆把它摆在院子里，你自己也搬个凳子远远守着看</span></button>
          <button class="act-card full-w" data-fact="bottleSmash"><span class="ac-title">再使一回蛮力 · 回屋拿捣药石杵狠狠砸两下试试</span><span class="ac-sub">不花时间，过过手瘾——不过直觉告诉你，砸过一次不开的东西，再砸多半也悬</span></button>
        </div>`;
    } else if (st === 'absorbing') {
      const cd = b.chargeDays || 0, pct = Math.min(100, Math.round(cd / 7 * 100));
      const wTxt = S.weather === 'rain' ? '今夜窗外雨声淅沥、乌云遮月——瓶身懒洋洋的，几乎吸不到什么光丝（凝露极慢）。' : (S.weather === 'cloud' ? '今夜云翳半掩星光，白色光丝细了许多，瓶身吸得慢吞吞的。' : '今夜满天星斗无云，光丝比头一回还要密，争先恐后地往瓶身叶纹里钻！');
      storyHtml = `<p>那夜的奇景把你震得半宿没合眼：无数细如蚕丝的白色光点从四面八方的夜空里飘过来，像成百上千只扑火的飞萤，安安静静地钻进那只小瓶的瓶身里。瓶面上的墨绿叶片纹路一明一灭，像是谁在黑暗里轻轻呼吸。</p>
        <p>可天亮之后，瓶子又变回一块冰凉的绿石头，瓶盖还是打不开。你想起杂书里说天地灵物讲究「聚气成形、积精满盈」，光靠吸一晚上星光怕是填不满它的胃口——<strong>非得在晴朗无云的夜里摆到屋外让它吸个够，连着积满七日精华，里头才可能有变化。</strong></p>
        <p style="font-weight:bold;color:#2f5d50;">【当前天象 · 蓄露进度 ${cd.toFixed(1)} / 7 日光华】${wTxt}</p>
        <div class="bar" style="margin:8px 0;"><div class="fill" style="width:${pct}%;background:linear-gradient(90deg,#3c7a5e,#8fd0a8);"></div></div>
        <p style="font-size:12.5px;color:#6e6253;">提示：你不用在这儿干坐着——白天照常去药田浇水、后屋请安、药庐打坐（静修七日也能顺带等它蓄满），只要晴夜够多，第八日前后自见分晓。</p>`;
      actionHtml = `<div class="bottle-choice-row">
          <button class="act-card special full-w" data-fact="bottleWait1"><span class="ac-title">把它摆在院里过夜，自己回屋静心等一宿（推进 1 日）</span><span class="ac-sub">让瓶子继续吸一夜光点；若明日天晴进度就再涨一格，攒满 7 格立见异象</span></button>
          <button class="act-card full-w" data-fact="bottleGoCult7"><span class="ac-title">不枯等了 · 回药庐静修七日顺带给它蓄光（推进 7 日）</span><span class="ac-sub">白天黑夜的时间一并流过，若遇晴天小瓶同步蓄露——一举两得</span></button>
        </div>`;
    } else if (st === 'unsealed') {
      storyHtml = `<p>就在连放了七八夜之后，小瓶变了！瓶面叶状花纹猛地绽开一层浓翠的绿光，几个弯弯曲曲、你从来没见过的<strong>金黄色古字符</strong>竟从瓶身上浮起来，在半空里滴溜溜转了一圈便「唰」地缩回瓶中，留下几个摸得着摸得着的金色凸纹。你心头狂跳，伸出两根手指试着碰了碰瓶盖——</p>
        <p>「啵。」一声轻得几乎听不见的脆响，四年前砸都砸不开的瓶盖，居然就这么轻飘飘地开了！</p>
        <p>你屏住呼吸把瓶口凑到眼前一瞧，里头一滴只有黄豆大小、把内壁都映成碧色的液体正安安静静地躺在瓶底。费了好几天功夫、又是星光又是金字的，你还有点哭笑不得地嘀咕了句「就这么一滴水？」——可很快你就笑不出来了：<strong>这水到底是什么？能治百病，还是见血封喉的毒药？</strong></p>
        <p style="color:#7a2d22;font-weight:bold;">你现在身上只有这一点绿液（瓶内现存 ${b.drops || 0} 滴）。借你一百个胆子也不敢往自己嘴里灌——怎么用最稳妥的法子试出它的药性？</p>`;
      if ((b.drops || 0) >= 1) {
        actionHtml = `<div class="bottle-choice-row">
          <button class="act-card special full-w" data-fact="bottleTestRabbit"><span class="ac-title">【试药兔】去谷外大厨房花三钱银买两只灰毛兔，兑清水喂它们喝（耗 1 日）</span><span class="ac-sub">原著韩立的法子：人不喝、动物先试！买两只活兔子拴院里，把这一滴绿液兑进一大碗清水看看会出什么事（花 0.3 两银）</span></button>
          <button class="act-card full-w" data-fact="bottleTestHerb"><span class="ac-title">【温和法】不忍杀生也不拿人冒险 · 直接把绿水兑水泼在草苗根上（耗 1 日）</span><span class="ac-sub">不喂活物，只泼院角药苗看它长不长——少看一眼活物中毒的过程，但也能一步步试出真相（花 0.3 两银）</span></button>
        </div>`;
      } else {
        actionHtml = `<div class="bottle-choice-row"><button class="act-card special full-w" data-fact="bottleGoCult7"><span class="ac-title">瓶里绿液已经空了 · 静修七日让它自行吸光重凝（耗 7 日）</span><span class="ac-sub">瓶盖既开，它日后每 7 个晴夜都会重新凝一滴绿液（最多攒 3 滴）</span></button></div>`;
      }
      actionHtml += `<p style="font-size:12px;color:#8c8273;margin-top:8px;">铁律提醒：你还没弄清它的来历之前，「药田」里的催熟按钮不会开放；宁可多买两只兔子试两天，也别拿命去赌。</p>`;
    } else if (st === 'spilled') {
      const grown = b.spillGrown || S.day >= (b.spillDay || 0);
      const rabbitPart = b.learnedRabbitPoison
        ? `<p>刚才那两只灰毛兔在你眼前胀破惨死的模样，到现在还在你脑子里打转——<strong>那绿水就算兑了清水喂活物喝，也跟穿肠毒药没有两样！</strong>你坐在屋里把《汤头歌诀》翻了十几页都压不住心慌。昨晚临睡前你还在心里犯嘀咕：碗底泼进药田的那点残水，该不会把好好的苗子也毒烂了吧？</p>`
        : `<p>你把剩下的清水残液泼进药苗根下，心里一直七上八下：那绿东西看着邪门得很，浇到土里到底是让草枯死，还是能养出什么新花样？</p>`;
      if (!grown) {
        storyHtml = rabbitPart + `<p>残水昨天才泼下去，这会儿药田看着还跟平常一样。心急吃不了热豆腐，先回屋歇一晚——明天一早去药田看动静！</p>`;
        actionHtml = `<button class="act-card special full-w" data-fact="bottleCheckSpill"><span class="ac-title">回屋睡一宿，明早去药田查看泼过水的苗畦（推进 1 日）</span><span class="ac-sub">明日清晨自有分晓</span></button>`;
      } else {
        const pl = S.plots[b.spillPlotIdx] || S.plots[0], age = Math.round((pl.ageDays || 0) / 365);
        storyHtml = rabbitPart + `<p>第二天一早，你离药田还有老远，就闻到一股<strong>浓得化不开的药香</strong>！钻进药畦一看，你当场呆住了：昨天沾了残水的那片草苗，一夜之间竟从两三年的小苗蹿成了十几年份的老药（这畦现有药龄约 ${age} 年），叶子由绿转紫黑、茎秆粗了一圈，沉甸甸地泛着油光！</p>
          <p>你揉了三遍眼睛，狠狠掐了自己大腿一把——疼！紧接着一阵狂喜直冲脑门，什么沉稳什么礼数全忘了，你仰天大笑两声，竟在田埂上连着翻了两个跟头，像个捡到天大便宜的四海孩子！</p>
          <p style="font-weight:bold;color:#2f5d50;">笑过之后，你蹲在地头慢慢冷静下来：狂喜归狂喜，可这长出来的药里有没有被怪水带出什么害人的「变异」？昨天兔子的惨状还摆在眼前，谁敢保证这药人吃了不出事？</p>`;
        actionHtml = `<button class="act-card special full-w" data-fact="bottleVerifyHerb"><span class="ac-title">【谨慎至极】采下这畦催生药配成壮骨汤，喂新买的两只灰毛兔观察两日</span><span class="ac-sub">花 0.3 两银再去厨房买两只活兔，把这畦长出来的药熬汤掺进兔食，连续喂两日看它们死活与壮弱——若安然无恙，你才算真正摸透了这瓶子的宝贝用处</span></button>`;
      }
    } else {
      const g = Guide().getFeatureGuide(S, 'bottle');
      storyHtml = `<p>两天喂下来，那两只吃了催生草药汤的小灰兔不光没病没灾，反而皮毛油光水滑、后腿蹬得比原来更有劲！你蹲在兔笼前看了足足一炷香，才长长吐出一口气，把悬在嗓子眼的那颗心彻底放回了肚子里。</p>
        <p><strong>成了！</strong>瓶子里的绿水，是把岁月往里灌的神物——寻常凡草沾上一滴原液，就能凭空多出百年灵药的底子！更妙的是，别人求一棵百年老药要熬几辈子、拿命去险地抢，而你只要种田、练功、等瓶子凝水，就能源源不断地把灵药攥在自己手里。</p>
        <p style="color:#7a2d22;font-weight:bold;">你把小瓶擦得干干净净，重新塞回贴身的平安符皮袋最里层。你心里跟明镜似的：有了这东西，自己就有了别人做梦都想不到的底气；可同时，这也是绝对不能让第二个人知道的天大秘密——哪怕是每天疼你、教你的师父，也绝不能透露半个字。怀璧其罪，宝夺人灭！</p>`;
      actionHtml = `<div class="feat-intro-card" style="margin:4px 0 12px;">
          <div class="fic-head"><span class="fic-seal">律</span><div class="fic-titles"><b>${E(g.title)}</b><span>${E(g.sub)}</span></div></div>
          <div class="fic-box" style="margin-top:10px;"><b>三步把灵药变成你的本事</b><ol>${g.steps.map(st => `<li>${E(st)}</li>`).join('')}</ol></div>
          <div class="fic-pitfall" style="margin-top:8px;"><b>护命铁律：</b>${E(g.pitfall)}</div>
        </div>
        <div style="text-align:right;"><button class="btn-ink" data-fact="guideAct" data-act="open_farm">这就去药田催出一株百年灵药 ›</button></div>`;
    }

    const notesHtml = (S.bottleNotes && S.bottleNotes.length)
      ? `<div class="bottle-notes-box"><div class="bnt-head">瓶中试验手札（你一路摸索过来的印记）</div>${S.bottleNotes.map((n, i) => `<div class="bnt-item"><span class="bnt-no">记 ${i + 1}</span><p>${E(n.text.length > 170 ? n.text.slice(0, 170) + '……' : n.text)}</p></div>`).join('')}</div>`
      : '';
    return `<div class="bottle-wrap">
      <div class="ob-era" style="color:#3c6b52;">${E(meta.tag)}</div>
      <div class="bottle-hero-card">
        <div class="bhc-art ${st === 'mastered' || st === 'unsealed' || st === 'spilled' ? 'is-awake' : (st === 'absorbing' ? 'is-absorbing' : '')}">
          ${FRX.UIArt && FRX.UIArt.bottleArtHtml ? FRX.UIArt.bottleArtHtml(st !== 'forgotten' && st !== 'absorbing') : `<div class="bhc-icon">${meta.seal}</div>`}
          ${st === 'absorbing' ? `<div class="bottle-star-field"><i></i><i></i><i></i><i></i><i></i></div>` : ''}
        </div>
        <div class="bhc-main"><h3 style="margin:0 0 4px;font-size:19px;">${E(meta.title)}</h3>
          <div style="font-size:12.5px;color:#6e6253;">${st === 'unsealed' || st === 'spilled' || st === 'mastered' ? '瓶盖已启 · 古金文隐现 · 内蕴灵液' : '瓶身古纹浮雕 · 竹节小盖 · 细颈收口 · 沉手冰凉'} ${st === 'unsealed' || st === 'spilled' || st === 'mastered' ? ('· 瓶内绿液 <b>' + (b.drops || 0) + '</b>/3 滴') : ''}</div>
        </div>
      </div>
      <div class="bottle-story-box">${storyHtml}</div>
      ${actionHtml}
      ${notesHtml}
      ${!Laws().isBottleMastered(S) && S.flags && S.flags.guideMode === 'prep' ? `<div style="margin-top:16px;padding-top:10px;border-top:1px dashed #d8cbb4;text-align:right;"><button class="btn-ghost" data-fact="bottlePrepSkip">【周全备战·先知视角】不想看摸索过程，直接道明瓶秘开盖使用 ›</button></div>` : ''}
    </div>`;
  }
  FRX.UIScene.bottleMysteryHtml = bottleMysteryHtml;
  FRX.UIScene.patchFarmBody = patchFarmBody;

  function martialPanelHtml(S) {
    const E = esc, p = me(S), M = FRX.Engine.Martial;
    M.ensureMartial(p);
    const sk = p.martial.skills || {};
    const st = Math.round(p.martial.stamina || 0);
    const lt = S.flags.lifeiTrade || { pillStock: 0 };
    const bar = `<div class="bar" style="height:7px;background:#e8decb;border-radius:4px;overflow:hidden;"><div class="fill" style="height:100%;background:linear-gradient(90deg,#8a5a2b,#c9964b);"></div></div>`;

    const knownKeys = Object.keys(M.MARTIAL_DEFS).filter(k => (sk[k] && sk[k].lv > 0));
    const knownHtml = knownKeys.length ? knownKeys.map(k => {
      const def = M.MARTIAL_DEFS[k], item = sk[k], need = M.expNeed(item.lv);
      const isMax = item.lv >= def.maxLv;
      const pct = isMax ? 100 : Math.min(100, Math.round(item.exp / need * 100));
      const extraBtn = k === 'luoyan' && !isMax ? `<button class="btn-ink" data-fact="martialThorn" ${st < 15 ? 'disabled' : ''}>${st < 15 ? '赴后山荆棘林苦修（体力见底 · 先歇息蓄力）' : '赴后山荆棘林挂铃苦修（1 日·体力35·刮伤或耗养精丹免伤）'}</button>` : '';
      return `<div class="card" style="margin-bottom:10px;">
        <div style="display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:6px;">
          <b style="font-size:15.5px;color:#2f4f4f;">《${E(def.name)}》 <span style="font-size:12px;font-weight:normal;color:#8a6d3b;">${E(def.tag)}</span></b>
          <span style="font-size:12.5px;font-weight:bold;color:#8f3b2d;">第 ${item.lv} 重 · ${E(M.LV_NAMES[item.lv])}</span>
        </div>
        <div class="bar" style="margin:7px 0 4px;height:6px;background:#ece3d1;border-radius:4px;overflow:hidden;"><div class="fill" style="width:${pct}%;height:100%;background:linear-gradient(90deg,#8a5a2b,#c9964b);"></div></div>
        <div style="font-size:11.5px;color:#8c8273;margin-bottom:6px;">${isMax ? '已臻化境（圆满）' : ('熟练 ' + item.exp + ' / ' + need)} · 实战效用：${E(def.effect)}</div>
        <div style="font-size:12.5px;line-height:1.65;color:#4d4439;">${E(def.desc)}</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:9px;">
          ${!isMax ? `<button class="btn-ink" data-fact="martialPractice" data-key="${k}" ${st < 12 ? 'disabled' : ''}>${st < 12 ? '当日演武修习（体力见底 · 需先歇息）' : '当日演武修习（耗 1 日 · 体力 30）'}</button>` : ''}
          ${extraBtn}
        </div>
      </div>`;
    }).join('') : `<div class="gd-banner" style="margin-bottom:12px;"><b>你目前还没正经学过一门武术。</b><br/>别小看拳脚功夫：你《长春功》才三层，真元拿出去与人放法术对战刚起步，真到了近身搏命的时候，谁的拳脚快、刀剑准、脚步灵，谁就能多活一口气。先去下方「江湖与七玄门公开求学门路」拜个师父，或去厉飞雨那儿走止疼药的人情线。</div>`;

    const marketBtn = (k, cost, desc) => {
      const learned = M.skillLv(p, k) > 0;
      return `<div class="act-card full-w" style="display:block;margin-bottom:8px;">
        <div class="ac-title">${E(M.MARTIAL_DEFS[k].name)} <span style="font-size:12px;color:#8a6d3b;">学费 ${cost} 两银 · 耗时 1 日</span></div>
        <div class="ac-sub" style="margin:4px 0;">${E(desc)}</div>
        <div style="text-align:right;">${learned ? '<span style="font-size:12px;color:#3c6b52;font-weight:bold;">已入门（在上方列表中演练精进）</span>' : `<button class="btn-ink" data-fact="martialLearnMarket" data-key="${k}" ${(p.silver || 0) < cost ? 'disabled' : ''}>${(p.silver || 0) < cost ? '学费 ' + cost + ' 两 · 银钱不足' : '付学费拜师学艺（' + cost + ' 两）'}</button>`}</div>
      </div>`;
    };

    const hasKm = M.skillLv(p, 'kuangmang') > 0, hasCs = M.skillLv(p, 'chansi') > 0, hasZy = M.skillLv(p, 'zhaoyan') > 0;
    const lfProgressTxt = hasZy
      ? '你已拿到并练上了七绝堂秘传《眨眼剑法》与配套《罗烟步》！想再进一步，就用上方「荆棘林挂铁铃苦修」把罗烟步磨至大成。'
      : `你在厉飞雨身上已攒下的止痛散药份人情：<b>${lt.pillStock || 0} 份</b>。路线：先给他配止痛散（草药 2 株或 2 两银）→ 用 1 份药份换他私授《狂蟒劲》或《缠丝手》（你已学：${hasKm ? '狂蟒劲✓ ' : ''}${hasCs ? '缠丝手✓' : (!hasKm ? '尚未私授' : '')}）→ 问过七绝堂不用内力的怪剑法后，攒够 2 份药份请他冒险带出《眨眼剑法》剑谱。`;

    return `<div class="martial-wrap">
      <div class="gd-banner" style="margin-bottom:12px;">
        <b>拳脚刀剑与仙法是两条路，都得给你保命。</b><br/>
        练武<strong>不增加《长春功》真元、也不积丹毒</strong>，靠的是气血体力与招式纯熟。到了真拼命的时候——比如法力见底、符箓发光前的那一瞬——贴身武艺与轻功身法往往比等法术冷却更管用。<br/>
        <span style="font-size:12.5px;">当前体力：<b>${st} / ${p.martial.maxStamina || 100}</b>（每日自然睡息恢复 26 点，不够可点顶栏「过 1 日」歇息）。</span>
        ${M.photogenicActive(p) ? '<div style="margin-top:6px;color:#2f6b4f;font-weight:bold;font-size:13px;">✦ 《长春功》五层特质 · 过目不忘已激活：你心智澄澈、招式在脑中回放分毫不差，所有武艺修炼经验翻倍！</div>' : '<div style="margin-top:6px;color:#8a6d3b;font-size:12px;">前闻：《长春功》若练至第五层，内息滋养心神可达「过目不忘」——到时候你背剑谱、拆招式会比常人快上一倍。</div>'}
      </div>
      <div class="gd-sec-title">一、你已练在身上的武艺</div>
      ${knownHtml}
      <div class="gd-sec-title" style="margin-top:16px;">二、江湖与七玄门公开求学门路</div>
      ${marketBtn('basic_fist', 4, '外门教习或镇上武馆都能教的入门拳脚，下盘稳、出手狠，近战杀伤稳步增长。')}
      ${marketBtn('xiangjia', 6, '七玄门炼骨崖横练硬功，纯熬筋骨皮膜——涨气血上限、挨刀减伤。注意：这是外家硬功，练得再深也不能引气入体修仙（当年张铁修的就是它）。')}
      <div class="gd-sec-title" style="margin-top:16px;">三、厉飞雨与七绝堂秘传武艺（原著韩立学武之路）</div>
      <div class="act-card full-w" style="display:block;margin-bottom:8px;background:#fbf8f1;border-color:#d9c39a;">
        <div class="ac-title">止痛散交情线 · 秘密山潭换真传</div>
        <div class="ac-sub" style="margin:5px 0;line-height:1.7;">${lfProgressTxt}</div>
        <div style="font-size:12px;color:#6e6253;line-height:1.6;margin-bottom:8px;">《狂蟒劲》刚猛却极吃内家真气运劲（你现在真元非内家真气，练了威力减半）；<b>《缠丝手》</b>重技巧巧劲你极有天赋；<b>《眨眼剑法》</b>是百年没人练成的刺杀剑技——最忌身怀内家真气，偏合你《长春功》清灵内息！</div>
        <div style="text-align:right;"><button class="btn-ink" data-fact="openNpcDialogue" data-uid="npc_lifeiyu">现在就去登门找厉飞雨 ›</button></div>
      </div>
    </div>`;
  }
  FRX.UIScene.martialPanelHtml = martialPanelHtml;

  function guideAction(S, act, param, ctx) {
    const p = me(S);
    switch (act) {
      case 'open_lifei':
        ctx.closeDrawer && ctx.closeDrawer();
        Stages().LifeNpc.openDialogue(S, 'npc_lifeiyu');
        ctx.refresh && ctx.refresh();
        break;
      case 'gossip_local': {
        ctx.closeDrawer && ctx.closeDrawer();
        const gr = Actions().gossipLocal(S);
        ctx.toast && ctx.toast(gr.msg);
        if (ctx.afterAdvance) ctx.afterAdvance();
        ctx.refresh && ctx.refresh();
        break;
      }
      case 'open_journal_rumor':
        ctx.openDrawer('journal', { tab: 'rumor' });
        break;
      case 'open_farm': ctx.openDrawer('farm', { scope: p.location === 'wuli' ? 'wuli' : 'shenshou' }); break;
      case 'open_taiNan': ctx.openDrawer('taiNan', { tab: 'market' }); break;
      case 'open_taiNan_tea': ctx.openDrawer('taiNan', { tab: 'tea' }); break;
      case 'open_taiNan_fair': ctx.openDrawer('taiNan', { tab: 'fair' }); break;
      case 'open_sect_life': ctx.openDrawer('sectLife', { tab: 'overview' }); break;
      case 's2_blood_open': ctx.openDrawer('sectLife', { tab: 'blood' }); break;
      case 's3_cave_open':
      case 's3_estate_open': ctx.openDrawer('sectLife', { tab: 'estate' }); break;
      case 's3_tianxing_open': ctx.openDrawer('sectLife', { tab: 'tianxing' }); break;
      case 's3_cave_farm_open': ctx.openDrawer('farm', { scope: 'cave' }); break;
      case 's3_tianxing_map': goMapNode(ctx, 'tianxing'); break;
      case 'open_yuelu': ctx.openDrawer('sectLife', { tab: 'yuelu' }); break;
      case 'open_wanbao': ctx.openDrawer('sectLife', { tab: 'wanbao' }); break;
      case 'open_baiyao': ctx.openDrawer('farm', { scope: 'baiyao' }); break;
      case 'go_tainan_map': goMapNode(ctx, 'taiNan'); break;
      case 'go_huangfeng_map': goMapNode(ctx, 'huangfeng'); break;
      case 'open_cultivate': S.flags = S.flags || {}; S.flags.cultivateTab = 'xiuxian'; ctx.openDrawer('cultivate', {}); break;
      case 'open_bag': ctx.openDrawer('bag', {}); break;
      case 'open_jobs': ctx.openDrawer('jobs', {}); break;
      case 'open_guide': ctx.openDrawer('guide', {}); break;
      case 'talk_mo': {
        const m = S.people.npc_mo;
        if (!m || m.dead || m.soulGone) { ctx.toast('墨大夫已不在人世，后屋早已人去楼空。'); break; }
        ctx.closeDrawer && ctx.closeDrawer();
        if (p.location !== 'shenshou') { goMapNode(ctx, 'shenshou'); ctx.toast('要见墨大夫得先回神手谷——已在舆图为你标好去处。'); }
        else { Stages().LifeNpc.openDialogue(S, 'npc_mo'); ctx.refresh && ctx.refresh(); }
        break;
      }
      case 'nearby_people': ctx.openDrawer('nearbyPeople', {}); break;
      case 'open_craft': S.flags = S.flags || {}; S.flags.guideTab = 'craft'; ctx.openDrawer('guide', {}); break;
      case 'open_origin': ctx.openDrawer('origin', { page: 0 }); break;
      case 'open_bottle': ctx.openDrawer('bottleMystery', {}); break;
      case 'open_martial': S.flags = S.flags || {}; S.flags.cultivateTab = 'martial'; ctx.openDrawer('cultivate', {}); break;
      case 'open_mo_door':
        if (p.location === 'shenshou') ctx.openDrawer('moRoomDoor', {});
        else { goMapNode(ctx, 'shenshou'); ctx.toast('已为你摊开舆图定位「神手谷」——点节点选赶路方式即可回去（墨的茶局只等活人回谷，但死线不会等人）。'); }
        break;
      case 'open_mo_after':
        if (p.location === 'shenshou') ctx.openDrawer('moRoomAfter', {});
        else { goMapNode(ctx, 'shenshou'); ctx.toast('先在舆图上赶回神手谷，才能翻检墨大夫的后屋遗物。'); }
        break;
      case 'open_map': goMapNode(ctx, p.location); break;
      case 'open_hall':
        if (p.location === 'caimen') ctx.openDrawer('hall', {});
        else { goMapNode(ctx, 'caimen'); ctx.toast('先在舆图上启程去「彩霞山」，议事正殿就在山顶总坛。'); }
        break;
      case 'shop_pharmacy':
      case 'go_pharmacy':
        if (p.location === 'qingniu') ctx.openDrawer('shop', { shopId: 'pharmacy' });
        else { goMapNode(ctx, 'qingniu'); ctx.toast('去回春堂买药得亲自跑一趟青牛镇，已在舆图上为你标好。'); }
        break;
      case 'open_shop_smith':
        if (p.location === 'qingniu') ctx.openDrawer('shop', { shopId: 'smith' });
        else { goMapNode(ctx, 'qingniu'); ctx.toast('铁匠暗器铺在青牛镇，已在舆图上为你标好——点节点选赶路方式启程。'); }
        break;
      case 'open_tea_listen':
        if (p.location === 'qingniu') {
          const r = Actions().teaListen(S);
          ctx.toast(r.msg); ctx.closeDrawer && ctx.closeDrawer();
          openHearingNote(S, r.first + (r.second ? '\n\n' + r.second : ''), ctx);
        } else { goMapNode(ctx, 'qingniu'); ctx.toast('茶棚在青牛镇，已在舆图标好——赶过去就能喝茶听风声。'); }
        break;
      case 'yan_hall':
        if (p.location === 'jiayuan' && !S.stage) { Stages().WorldStages.enterYanTalk(S); ctx.closeDrawer && ctx.closeDrawer(); ctx.refresh(); }
        else goMapNode(ctx, 'jiayuan');
        break;
      case 'read_letter': {
        const r = Stages().MoClash.readMoLetterOnPerson(S, me(S));
        if (!r.ok) { ctx.toast(r.msg); return; }
        ctx.openCustomModal('墨居仁绝笔家书', `<div style="white-space:pre-wrap;font-size:14.5px;line-height:1.95;color:#2b2926;background:rgba(255,252,245,0.7);padding:12px;border-radius:4px;">${esc(r.letterText)}</div>
          <div style="margin-top:12px;font-size:14px;color:#a63a2b;line-height:1.85;font-weight:bold;">${esc(r.note)}</div>
          <div style="margin-top:8px;font-size:13.5px;color:#5b544a;line-height:1.8;">${esc(r.extraInfo)}</div>
          <div style="text-align:right;margin-top:14px;"><button class="btn-ink" data-ui="close_modal" style="padding:7px 18px;font-size:14px;">把信仔细收进怀里</button></div>`);
        ctx.refresh && ctx.refresh();
        break;
      }
      case 'go_shenshou': goMapNode(ctx, 'shenshou'); break;
      case 'go_jiayuan': goMapNode(ctx, 'jiayuan'); break;
      case 'go_qingniu': goMapNode(ctx, 'qingniu'); break;
      case 'go_caimen': goMapNode(ctx, 'caimen'); break;
      case 'go_wuli': goMapNode(ctx, 'wuli'); break;
      case 'open_sect_wild':
        ctx.openDrawer('sectLife', { tab: 'wild' }); break;
      case 'open_sect_tab_yanling':
        ctx.openDrawer('sectLife', { tab: 'yanling' }); break;
      case 'open_sect_tab_s4war':
        ctx.openDrawer('sectLife', { tab: 's4war' }); break;
      case 'open_guide_course':
        S.flags.guideTab = 'course'; ctx.openDrawer('guide', {}); break;
      default: {
        let whereTip = '';
        try { const cg = Guide().computeGuide(S); const cs = cg && cg.flowData && cg.flowData.curStep; if (cs && cs.where) whereTip = '按指引去：' + cs.where; } catch (e) {}
        ctx.toast(whereTip || '这一步可在上方说明中查看具体做法，也可点「分步手册」查看详情。');
      }
    }
  }
  FRX.UIScene.guideAction = guideAction;

  // ==================== 神手谷八日程 UI 渲染 ====================
  function eightDayMainCardHtml(S) {
    const Gd = Guide();
    if (!Gd || !Gd.computeEightDay) return '';
    const ed = Gd.computeEightDay(S);
    if (!ed.available) return '';
    // 拜入黄枫谷后由《仙门初修六课》接棒主界面引导；神手谷八日程仍可在分步手册「神手谷八日程」页签回看
    const edP = S.people && S.people[S.playerUid];
    if (edP && edP.sectId === 'huangfeng') return '';
    const E = esc;
    if (ed.finished) {
      if (ed.state && ed.state.endBannerClosed) return '';
      return `<div class="eight-day-card is-finished">
        <div class="edc-fin-row">
          <span class="edc-seal seal-green">历</span>
          <div class="edc-fin-txt"><b>《神手谷八日程》已圆满走完</b><span>八块核心玩法都亲手摸过一遍了，接下来安心过神手谷的日常日子。</span></div>
          <div class="edc-fin-btns">
            <button class="btn-ink btn-dai" data-fact="guideAct" data-act="open_guide">接着看日常细步 ›</button>
            <button class="btn-ghost" data-fact="sevenRestart">再走一遍</button>
            <button class="btn-ghost edc-quiet" data-fact="sevenDo" data-code="close_end_banner">知道了 ×</button>
          </div>
        </div>
      </div>`;
    }
    if (!ed.active) return '';
    const cur = ed.days[ed.cur];
    const p = me(S);
    const expand = !!(ed.state && ed.state.expandMain);
    const nextShort = cur.idx < 7 ? ed.days[cur.idx + 1].shortLabel : '';

    // 主按钮（紧凑态与展开态共用同一主行动 code，保证稳定可点）
    let primaryBtn = '';
    if (cur.done) {
      primaryBtn = `<button class="btn-ink btn-zhu edc-main-btn" data-fact="sevenNext">${cur.idx < 7 ? '明日：' + E(nextShort) + ' ›' : '圆满收卷 ›'}</button>`;
    } else if (cur.key === 'mapshop') {
      primaryBtn = `<button class="btn-ink btn-zhu edc-main-btn" data-fact="sevenDo" data-code="map_qn">摊开舆图看青牛镇 ›</button>`;
    } else {
      const labels = { farm: '去药田 ›', martial: '去武艺页 ›', cultivate: '去药庐修炼 ›', bottle: '翻小绿瓶 ›' };
      primaryBtn = `<button class="btn-ink btn-zhu edc-main-btn" data-fact="sevenDo" data-code="open_cur">${E(labels[cur.key] || ('去' + cur.shortLabel + ' ›'))}</button>`;
    }

    const compactDots = ed.days.map(d => `<span class="edc-dot ${d.done ? 'is-done' : (d.current ? 'is-cur' : '')}" title="${E(d.dayLabel)}：${E(d.shortLabel)}${d.done ? '（已达成）' : ''}">${d.done ? '✓' : (d.idx + 1)}</span>`).join('');

    const compactHtml = `<div class="edc-compact-row">
        <span class="edc-seal">${E(cur.seal)}</span>
        <div class="edc-c-main">
          <div class="edc-c-title"><b>八日程 ${cur.idx + 1}/8 · ${E(cur.dayLabel)}：${E(cur.shortLabel)}</b><span class="edc-c-status">${cur.done ? '<i class="ok">今日已达成 ✓</i>' : '已完成 ' + ed.doneCount + '/8'}</span></div>
          <div class="edc-c-sub">${cur.done ? ('已掌握「' + E(cur.shortLabel) + '」，点右侧按钮接着体验下一项。') : ('去哪点：' + E(cur.where))}</div>
        </div>
        <div class="edc-dots" aria-label="八日程进度">${compactDots}</div>
        <div class="edc-c-btns">
          ${primaryBtn}
          <button class="btn-ghost edc-sm-btn" data-fact="sevenDo" data-code="toggle_expand" aria-expanded="false">细览 ▾</button>
          <button class="btn-ghost edc-sm-btn edc-more-btn" data-fact="sevenManual">总表</button>
          <button class="btn-ghost edc-sm-btn edc-quiet edc-more-btn" data-fact="sevenDo" data-code="dismiss" title="收起后可在手册「八日程」随时再打开">收起</button>
        </div>
      </div>`;

    if (!expand) return `<div class="eight-day-card is-compact" data-ui-hook="eight-day-card">${compactHtml}</div>`;

    const pillsHtml = ed.days.map((d, i) => {
      const cls = d.done ? 'is-done' : (d.current ? 'is-cur' : '');
      return `<button class="edc-pill ${cls}" data-fact="sevenOpenDay" data-idx="${i}" title="第 ${i+1} 天：${E(d.title)}（点按可直接跳到这一天）">
        <span class="edcp-top">${d.done ? '✓' : E(d.dayLabel.replace('第','').replace('天',''))}</span>
        <b>${E(d.shortLabel)}</b>
      </button>`;
    }).join('');

    let actionsHtml = '';
    if (cur.done) {
      actionsHtml = `<div class="edc-act-row"><span class="edc-done-tag">今日体验已达成 ✓</span>${primaryBtn}</div>`;
    } else if (cur.key === 'mapshop') {
      const calc = FRX.Data.calcTravel(p.location, 'qingniu', 'walk') || { days: 2, coin: 1 };
      const lack = +(Math.max(0, calc.coin - (p.silver || 0))).toFixed(1);
      const coinTxt = calc.coin > 0 ? calc.coin.toFixed(1) + ' 两' : '不耗脚钱';
      actionsHtml = `<div class="edc-act-row wrap">
          ${p.location === 'qingniu'
            ? `<button class="btn-ink btn-zhu" data-fact="sevenDo" data-code="shop_open">进回春堂药铺柜台 ›</button>`
            : (lack > 0
              ? `<button class="btn-sm edc-dis" disabled title="盘缠不够，可先去差事榜挣钱或用右侧旧行情账">步行去青牛镇（盘缠还差 ${lack} 两）</button>`
              : `<button class="btn-ink btn-zhu" data-fact="sevenDo" data-code="travel_qn">步行去青牛镇（约 ${calc.days} 日 · 路费 ${coinTxt}）</button>`)}
          <button class="btn-ghost" data-fact="sevenDo" data-code="market_ledger" title="不想花路费赶路？先翻镇上带回的旧行情账也能完成今天">免赶路：翻旧行情账</button>
        </div>`;
    } else {
      actionsHtml = `<div class="edc-act-row wrap">
          ${primaryBtn}
          ${cur.key === 'martial' ? `<button class="btn-ghost" data-fact="sevenDo" data-code="martial_watch">先在场边观摩把式（0 钱）</button>` : ''}
        </div>`;
    }

    return `<div class="eight-day-card" data-ui-hook="eight-day-card">
      <div class="edc-expanded-head">
        <span class="edc-head-note">神手谷八日程 · 只指路不锁路 · 已完成 ${ed.doneCount}/8</span>
        <div class="edc-head-btns">
          <button class="btn-ghost edc-sm-btn" data-fact="sevenDo" data-code="toggle_expand" aria-expanded="true">收起细览 ▴</button>
          <button class="btn-ghost edc-sm-btn" data-fact="sevenManual">八天总表</button>
          ${!cur.done ? `<button class="btn-ghost edc-sm-btn" data-fact="sevenDo" data-code="skip" title="今天先跳过，直接进入下一天的主题">略过今天</button>` : ''}
          <button class="btn-ghost edc-sm-btn edc-quiet" data-fact="sevenDo" data-code="dismiss" title="收起后可在「求生指引 → 八日程」随时再打开">收起 ×</button>
        </div>
      </div>
      <div class="edc-pills">${pillsHtml}</div>
      <div class="edc-body">
        <div class="edc-main">
          <span class="edc-mood">${E(cur.dayLabel)} · ${E(cur.mood)}</span>
          <h4 class="edc-title">${E(cur.title)}</h4>
          <p class="edc-hook">${E(cur.hook)}</p>
          <div class="edc-canon"><b>原著依据</b>${E(cur.canonRef.replace(/^原著锚点：/, ''))}</div>
        </div>
        <div class="edc-side">
          <div class="edc-how-line"><b>去哪点</b><span>${E(cur.where)}</span></div>
          <details class="edc-details" open>
            <summary>今天具体体验什么与收益账 ▾</summary>
            <p><strong>做什么：</strong>${E(cur.what)}</p>
            <p><strong>明白的事：</strong>${E(cur.gain)}</p>
          </details>
          ${actionsHtml}
        </div>
      </div>
    </div>`;
  }

  function eightDayDrawerStripHtml(S, drawerType) {
    const Gd = Guide();
    if (!Gd || !Gd.eightDayIsForDrawer) return '';
    const ed = Gd.eightDayIsForDrawer(S, drawerType);
    if (!ed) return '';
    const E = esc, cur = ed.curDef, p = me(S);
    let midHtml = '', rightHtml = '';
    const nextLabel = cur.idx < 7 ? '明日：' + ed.days[cur.idx + 1].shortLabel + ' ›' : '圆满收卷 ›';
    const nextBtn = `<button class="btn-ink btn-zhu ed8-btn" data-fact="sevenNext">${E(nextLabel)}</button>`;

    if (cur.done) {
      const tips = {
        bag: '家底已看清：银钱、丹药、药材与信件分类都在这了。',
        farm: '药田本分已做到：水分涨上来了，记得药龄到 3 年才好炼丹。',
        jobs: '差事榜已认清：想接长短期活看「期限」与「交付地」，别接了忘了交。',
        martial: '武艺门路已入门：往后积药散人情找厉飞雨换七绝堂真功夫。',
        cultivate: '真元已涨了一截：上方进度条就是每次苦修与服药攒下的底。',
        mapshop: '回春堂柜台已认全：一年鲜货交账配药，三年陈药靠自己种。',
        people: '左近的人与识海风声已开：可顺手跟厉飞雨聊两句，或给风声标个批注。',
        bottle: '小绿瓶的秘密被你推开了一线——往后夜里多让它见星光。'
      };
      midHtml = `<b class="ed8-ok">✓ ${E(cur.dayLabel)}已达成</b><span class="ed8-hint">${E(tips[cur.key] || '今日体验已完成。')}</span>`;
      rightHtml = nextBtn;
    } else {
      midHtml = `<b>${E(cur.dayLabel)} · ${E(cur.shortLabel)}</b><span class="ed8-hint">${E(cur.gain)}</span>`;
      if (cur.key === 'farm') rightHtml = `<button class="btn-sm zhu" data-fact="sevenDo" data-code="farm_water">帮苗畦浇次水（0 耗时）</button>`;
      else if (cur.key === 'martial') {
        const lack = Math.max(0, +(4 - (p.silver || 0)).toFixed(1));
        rightHtml = `${lack > 0 ? `<button class="btn-sm ed8-dis" disabled>学费差 ${lack} 两</button>` : `<button class="btn-sm zhu" data-fact="sevenDo" data-code="martial_learn">花 4 两拜学外门拳脚（1 日）</button>`}<button class="btn-sm" data-fact="sevenDo" data-code="martial_watch">场边观摩（0 钱）</button>`;
      } else if (cur.key === 'cultivate') rightHtml = `<button class="btn-sm zhu" data-fact="sevenDo" data-code="cult_one">在蒲团苦修一日</button>`;
      else if (cur.key === 'mapshop') rightHtml = `<button class="btn-sm zhu" data-fact="sevenDo" data-code="shop_open">进回春堂柜台</button>`;
      else if (cur.key === 'people') rightHtml = `<button class="btn-sm" data-fact="sevenDo" data-code="open_journal_rumor">也翻翻识海风声 ›</button>`;
      else if (cur.key === 'bottle') rightHtml = `<button class="btn-sm zhu" data-fact="sevenDo" data-code="bottle_observe">摆到院中守一宿（1 日）</button>`;
    }

    return `<div class="eight-drawer-strip ${cur.done ? 'is-done' : ''}" data-eight-day="${cur.idx + 1}">
      <span class="ed8-tag">八日程 ${cur.idx + 1}/8</span>
      <div class="ed8-mid">${midHtml}</div>
      <div class="ed8-btns">${rightHtml}${!cur.done ? `<button class="btn-ghost ed8-skip" data-fact="sevenDo" data-code="skip" title="略过今天，明天再体验别的新功能">略过</button>` : ''}</div>
    </div>`;
  }

  function eightDayManualHtml(S) {
    const E = esc, ed = Guide().computeEightDay(S);
    const cards = ed.days.map((d, i) => `<div class="flow-step-card ${d.done ? 'is-done' : ''} ${d.current ? 'is-cur' : ''}">
      <div class="fsc-rail"><span class="fsc-num ${d.done ? 'ok' : (d.current ? 'now' : '')}">${d.done ? '✓' : (i + 1)}</span>${i < 7 ? '<span class="fsc-line"></span>' : ''}</div>
      <div class="fsc-body">
        <div class="fsc-head"><b class="fsc-title">${E(d.dayLabel)} · ${E(d.title)}</b><div class="fsc-badges">${d.done ? '<span class="fsb done">已亲手体验</span>' : (d.skipped ? '<span class="fsb todo">已略过</span>' : (d.current ? '<span class="fsb cur">今天正在这步</span>' : '<span class="fsb todo">待体验</span>'))}</div></div>
        <div class="fsc-where">去哪点：${E(d.where)}</div>
        <div class="fsc-desc">${E(d.hook)}</div>
        <div style="font-size:13px;color:#3d4944;line-height:1.8;margin-top:6px;">${E(d.what)}</div>
        <div class="fsc-cost">弄明白的收益：${E(d.gain)}</div>
        <div class="fsc-canon">原著依据：${E(d.canonRef.replace(/^原著锚点：/, ''))}</div>
        <div class="fsc-actions">
          <button class="btn-ink ${d.current ? '' : 'btn-dai'}" data-fact="sevenOpenDay" data-idx="${i}">${d.done ? '再去看看「' + E(d.shortLabel) + '」 ›' : '去第 ' + (i + 1) + ' 天：' + E(d.shortLabel) + ' ›'}</button>
        </div>
      </div>
    </div>`).join('');

    return `<div class="gd-banner">
      <div style="font-size:13.5px;line-height:1.85;">这是专门给新手排的一套<strong>前期全功能体验</strong>：合上书页后的头八天，每天只带你亲手摸熟一块玩法——从摸家底、种药草，到挣盘缠、学武艺、打坐炼丹、跑市镇认铺子，再到会兄弟、听风声、翻旧瓶。<b>步序推进不占死日历，只指路不锁路</b>；中途闭关多日也不会跳课。</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">
        <button class="btn-ink btn-zhu" data-fact="${ed.active ? 'sevenDo' : 'sevenRestart'}" data-code="${ed.active ? 'open_cur' : ''}">${ed.active ? '继续第 ' + (ed.cur + 1) + ' 天：' + E(ed.curDef.shortLabel) + ' ›' : '从头开始八日程 ›'}</button>
        ${ed.active ? `<button class="btn-ghost" data-fact="sevenRestart">从头再走一遍</button><button class="btn-ghost" data-fact="sevenDo" data-code="dismiss">收起主界面八日程卡</button>` : `<button class="btn-ghost" data-fact="sevenDo" data-code="reopen_active">展开主界面八日程卡</button>`}
      </div>
    </div>
    <div class="gd-sec-title">神手谷八日程 · 全八天一览（点任意一天直接跳转体验）</div>
    <div class="flow-list">${cards}</div>`;
  }

  function runEightDayCmd(S, cmd, ctx) {
    if (!cmd) return;
    if (cmd.advance && ctx.afterAdvance) ctx.afterAdvance();
    if (cmd.msg) ctx.toast(cmd.msg);
    if (cmd.openMapTab || cmd.selectNode || cmd.goNode) {
      ctx.closeDrawer && ctx.closeDrawer();
      ctx.goNode(cmd.selectNode || cmd.goNode || 'qingniu');
      ctx.refresh && ctx.refresh();
      return;
    }
    if (cmd.openDrawer) {
      ctx.openDrawer(cmd.openDrawer.type, cmd.openDrawer.data || {});
      ctx.refresh && ctx.refresh();
      return;
    }
    if (cmd.closeDrawer) { ctx.closeDrawer && ctx.closeDrawer(); }
    ctx.refresh && ctx.refresh();
    ctx.refreshDrawer && ctx.refreshDrawer();
  }

  // ==================== 仙门初修六课 UI 渲染与交互 ====================
  function sectCourseMainCardHtml(S) {
    const Gd = Guide();
    if (!Gd || !Gd.computeSectCourse) return '';
    const c = Gd.computeSectCourse(S);
    if (!c.available) return '';
    // 与神手谷八日程主卡按阶段互斥：本课仅限已入黄枫谷弟子，此时八日程主卡已退场（手册内仍可查阅）
    const E = esc, st = c.state || {};
    if (c.finished) {
      if (st.endBannerClosed) return '';
      return `<div class="eight-day-card sect-course-card is-finished" data-ui-hook="sect-course-card">
        <div class="edc-fin-row">
          <span class="edc-seal seal-green">仙</span>
          <div class="edc-fin-txt"><b>《仙门初修六课》已圆满修毕</b><span>月例、炼丹、制符、血禁门票、炼器傀儡与护洞阵法都已摸过门路，往后安心按你的道走。</span></div>
          <div class="edc-fin-btns">
            <button class="btn-ink btn-dai" data-fact="guideAct" data-act="open_guide_course">翻仙门六课手册 ›</button>
            <button class="btn-ghost" data-fact="courseRestart">再走一遍</button>
            <button class="btn-ghost edc-quiet" data-fact="courseDo" data-code="close_end_banner">知道了</button>
          </div>
        </div>
      </div>`;
    }
    if (!c.active) return '';
    const cur = c.curDef || c.lessons[0];
    const nextL = c.lessons[cur.idx + 1];
    const expand = !!st.expandMain;
    let primaryBtn = '';
    if (cur.done) {
      primaryBtn = `<button class="btn-ink btn-zhu edc-main-btn" data-fact="courseNext">${nextL ? ('下一课：' + E(nextL.shortLabel) + ' ›') : '圆满收卷 ›'}</button>`;
    } else {
      primaryBtn = `<button class="btn-ink btn-zhu edc-main-btn" data-fact="courseDo" data-code="open_cur">${E(cur.actLabel || ('去' + cur.shortLabel + ' ›'))}</button>`;
    }
    const dots = c.lessons.map(d => `<span class="edc-dot ${d.done ? 'is-done' : (d.current ? 'is-cur' : '')}" title="${E(d.dayLabel)}：${E(d.shortLabel)}">${d.done ? '✓' : (d.idx + 1)}</span>`).join('');
    const quickCompact = (!cur.done && cur.quickCode)
      ? `<button class="btn-ghost edc-sm-btn" data-fact="courseDo" data-code="${E(cur.quickCode)}">${cur.key === 'stipend' || cur.key === 'talisman' ? '亲手做' : '动手学'}</button>` : '';
    const compactHtml = `<div class="edc-compact-row">
        <span class="edc-seal">${E(cur.seal)}</span>
        <div class="edc-c-main">
          <div class="edc-c-title"><b>仙门初修六课 ${cur.idx + 1}/6 · ${E(cur.shortLabel)}</b><span class="edc-c-status">${cur.done ? '<i class="ok">本课已达成 ✓</i>' : ('已完成 ' + c.doneCount + '/6')}</span></div>
          <div class="edc-c-sub">${cur.done ? ('「' + E(cur.shortLabel) + '」门道已通，点右侧接着学下一课。') : (E(cur.title) + '——' + E(cur.where))}</div>
        </div>
        ${expand ? '' : `<div class="edc-dots" aria-label="仙门六课进度">${dots}</div>`}
        <div class="edc-c-btns">
          ${primaryBtn}
          ${quickCompact}
          <button class="btn-ghost edc-sm-btn" data-fact="courseDo" data-code="toggle_expand" aria-expanded="${expand ? 'true' : 'false'}">${expand ? '收起 ▴' : '细览 ▾'}</button>
          <button class="btn-ghost edc-sm-btn edc-more-btn" data-fact="courseManual">手册</button>
          <button class="btn-ghost edc-sm-btn edc-quiet edc-more-btn" data-fact="courseDismiss" title="收起后可在手册「仙门初修六课」随时找回">收起</button>
        </div>
      </div>`;
    if (!expand) return `<div class="eight-day-card sect-course-card is-compact" data-ui-hook="sect-course-card">${compactHtml}</div>`;
    const pills = c.lessons.map(d => `<button class="edc-pill ${d.done ? 'is-done' : (d.current ? 'is-cur' : '')}" data-fact="courseOpenDay" data-idx="${d.idx}" title="${E(d.dayLabel)}：${E(d.title)}">
        <span class="edcp-top">${d.done ? '✓' : (d.idx + 1)}</span><b>${E(d.shortLabel)}</b>
      </button>`).join('');
    return `<div class="eight-day-card sect-course-card" data-ui-hook="sect-course-card">
      ${compactHtml}
      <div class="edc-pills">${pills}</div>
      <div class="edc-body">
        <div class="edc-hook">${E(cur.hook)}</div>
        <div class="edc-kv"><b>这一课做什么：</b>${E(cur.what)}</div>
        <div class="edc-kv"><b>练成后你能：</b>${E(cur.gain)}</div>
        <div class="edc-kv"><b>原著门道：</b>${E(cur.canonRef)}</div>
        <div class="edc-kv"><b>去哪点：</b>${E(cur.where)}</div>
        ${!cur.done && cur.quickCode ? `<div class="edc-actions" style="margin-top:8px;">
          <button class="btn-ink btn-dai" data-fact="courseDo" data-code="${E(cur.quickCode)}">${E(cur.quickLabel)} ›</button>
          ${cur.altCode ? `<button class="btn-ghost edc-sm-btn" data-fact="courseDo" data-code="${E(cur.altCode)}">${E(cur.altLabel)}</button>` : ''}
          <div style="font-size:12px;color:#7a6a52;margin-top:5px;">${E(cur.quickCost || '')}｜亲手点上面主按钮去面板实操会自动打勾；不方便实操时也可点此当场把账算清过关，绝不卡进度。</div>
        </div>` : ''}
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">
          <button class="btn-ghost edc-sm-btn" data-fact="courseSkip">先跳过这一课</button>
          <button class="btn-ghost edc-sm-btn" data-fact="courseRestart">从头再学</button>
        </div>
      </div>
    </div>`;
  }
  FRX.UIScene.sectCourseMainCardHtml = sectCourseMainCardHtml;

  function sectCourseManualHtml(S) {
    const Gd = Guide();
    const c = Gd.computeSectCourse(S);
    const E = esc;
    if (!c.available) return `<div class="gd-banner"><div style="font-size:13.5px;line-height:1.85;">《仙门初修六课》是专为<b>已拜入黄枫谷玉册的在册弟子</b>准备的动手引导课：领月例、租地火炼丹、跟于坤学画符、算血色禁地门票、认炼器傀儡货、布护洞阵法。等你在「太南小会」或各派收徒门路正式拜入黄枫谷后，这六课会自动为你展开。</div></div>`;
    const st = c.state || {};
    const listHtml = c.lessons.map(d => {
      return `<div class="flow-step-card ${d.done ? 'is-done' : ''} ${d.current ? 'is-cur' : ''}">
        <div class="fsc-rail"><span class="fsc-num ${d.done ? 'ok' : (d.current ? 'now' : '')}">${d.done ? '✓' : (d.idx + 1)}</span>${d.idx < 5 ? '<span class="fsc-line"></span>' : ''}</div>
        <div class="fsc-body">
          <div class="fsc-head"><b class="fsc-title">${E(d.dayLabel)} · ${E(d.title)}</b><div class="fsc-badges"><span class="fsb ${d.done ? 'done' : (d.current ? 'cur' : 'todo')}">${d.done ? '已达成' : (d.skipped ? '已跳过（可补）' : (d.current ? '当前课业' : '未修'))}</span></div></div>
          <div class="fsc-where">去哪点：${E(d.where)}</div>
          <div class="fsc-desc">${E(d.what)}</div>
          <div class="fsc-cost">练成收获：${E(d.gain)}</div>
          <div class="fsc-canon">原著依据：${E(d.canonRef)}</div>
          <div class="fsc-actions" style="flex-wrap:wrap;">
            <button class="btn-ink ${d.current && !d.done ? '' : 'btn-dai'}" data-fact="courseOpenDay" data-idx="${d.idx}">去这一课对应面板 ›</button>
            ${!d.done && d.quickCode ? `<button class="btn-dai btn-ghost" data-fact="courseDo" data-code="${E(d.quickCode)}">${E(d.quickLabel)}</button>` : ''}
            ${!d.done && d.altCode ? `<button class="btn-ghost edc-sm-btn" data-fact="courseDo" data-code="${E(d.altCode)}">${E(d.altLabel)}</button>` : ''}
            ${!d.done && d.current ? `<button class="btn-ghost edc-sm-btn" data-fact="courseNext">去下一课 ›</button>` : ''}
          </div>
        </div>
      </div>`;
    }).join('');
    return `<div class="gd-banner"><div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;align-items:center;">
      <div style="font-size:13.5px;line-height:1.85;">仙门六课对标神手谷「八日程」：每课都是<b>一条原著知识点 + 一次亲手操作（或算账认知）</b>。已完成的课业永久打勾；不方便当场做的也可用课内算账按钮先过关，绝不卡你的修行节奏。当前完成 <b>${c.doneCount}/6</b>。</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn-ink btn-dai" data-fact="courseRestart">从头再学一遍</button>
        ${!c.active && !c.finished ? `<button class="btn-ink" data-fact="courseDo" data-code="reopen_active">重新挂到主界面 ›</button>` : ''}
      </div></div></div>${listHtml}`;
  }

  function handleCourseFact(S, fact, el, ctx) {
    const Gd = Guide();
    if (!Gd || !Gd.sectCourseDo) return;
    const ds = (el && el.dataset) || {};
    let code = ds.code || '';
    if (fact === 'courseNext') code = 'next';
    else if (fact === 'courseSkip') code = 'skip';
    else if (fact === 'courseDismiss') code = 'dismiss';
    else if (fact === 'courseRestart') code = 'restart';
    else if (fact === 'courseManual') code = 'manual';
    else if (fact === 'courseOpenDay') {
      const r0 = Gd.sectCourseDo(S, 'open_day', Number(ds.idx));
      runEightDayCmd(S, r0, ctx); return;
    }
    if (code === 'reopen_active') {
      const st = S.flags && S.flags.sectCourse;
      if (st) { st.active = true; if (st.finished) { st.finished = false; st.done = {}; st.skipped = {}; st.cur = 0; } }
      if (ctx.refresh) ctx.refresh(); if (ctx.refreshDrawer) ctx.refreshDrawer(); return;
    }
    const r = Gd.sectCourseDo(S, code, ds.idx);
    if (r && r.ok === false && code.indexOf('course_') === 0) {
      if (ctx.toast) ctx.toast(r.msg || '眼下办不成此事。');
      if (ctx.refresh) ctx.refresh();
      if (ctx.refreshDrawer) ctx.refreshDrawer();
      return;
    }
    runEightDayCmd(S, r, ctx);
  }

  function handleSevenFact(S, fact, el, ctx) {
    const Gd = Guide();
    if (!Gd || !Gd.eightDayDo) return;
    let code = el.dataset.code || '';
    if (fact === 'sevenOpenTarget') code = 'open_cur';
    else if (fact === 'sevenNext') code = 'next';
    else if (fact === 'sevenSkip') code = 'skip';
    else if (fact === 'sevenDismiss') code = 'dismiss';
    else if (fact === 'sevenRestart') code = 'restart';
    else if (fact === 'sevenManual') code = 'manual';
    else if (fact === 'sevenOpenDay') {
      const r = Gd.eightDayDo(S, 'open_day', Number(el.dataset.idx));
      runEightDayCmd(S, r, ctx); return;
    } else if (fact === 'sevenDo') {
      if (code === 'toggle_expand') {
        const st = Gd.ensureEightDay(S);
        st.expandMain = !st.expandMain;
        ctx.refresh && ctx.refresh(); return;
      }
      if (code === 'close_end_banner') {
        const st = Gd.ensureEightDay(S);
        st.endBannerClosed = true;
        ctx.refresh && ctx.refresh(); ctx.refreshDrawer && ctx.refreshDrawer(); return;
      }
      if (code === 'reopen_active') {
        const st = Gd.ensureEightDay(S);
        st.active = true; st.finished = false; if (st.cur >= 7) st.cur = 0;
        ctx.refresh && ctx.refresh(); ctx.refreshDrawer && ctx.refreshDrawer(); return;
      }
    }
    const r = Gd.eightDayDo(S, code);
    if (code === 'farm_water' && typeof document !== 'undefined' && document.querySelector('.eight-drawer-strip')) {
      if (r.msg) ctx.toast(r.msg);
      if (r.advance && ctx.afterAdvance) ctx.afterAdvance();
      ctx.refresh && ctx.refresh();
      ctx.refreshDrawer && ctx.refreshDrawer();
      return;
    }
    runEightDayCmd(S, r, ctx);
  }
  FRX.UIScene.eightDayMainCardHtml = eightDayMainCardHtml;
  FRX.UIScene.eightDayDrawerStripHtml = eightDayDrawerStripHtml;

  function stepListHtml(steps, E) {
    return steps.map(s => `<div class="gd-step ${s.done ? 'is-done' : ''}">
      <span class="gd-check">${s.done ? '✓' : '○'}</span><span class="gd-txt">${E(s.text)}</span>
    </div>`).join('');
  }

  // game-forge 文案五级归类：非紧急日常小账收纳为折叠账签；紧急警示与小瓶实时绿液滴数照常常驻
  function guideWarnHtml(gd, E) {
    if (!gd.warn) return '';
    if (gd.warnUrgent || String(gd.warn).indexOf('日常小账：') !== 0) {
      return `<div class="guide-warn">${E(gd.warn)}</div>`;
    }
    const m = String(gd.warn).match(/小绿瓶现存绿液\s*(\d+)\/3\s*滴/);
    if (m) {
      return `<div class="gd-drop-chip" title="绿液满3滴即不再凝结，催熟时按需取用">小绿瓶绿液 <b>${m[1]}</b>/3 滴</div>` +
        `<details class="gd-ledger-fold"><summary>种药留丹与藏拙规矩 ▾</summary><div class="glf-body">${E(gd.warn)}</div></details>`;
    }
    return `<details class="gd-ledger-fold"><summary>ⓘ 师父的月钱规矩与种药账</summary><div class="glf-body">${E(gd.warn)}</div></details>`;
  }

  function auraFx(kind) {
    try { if (typeof window !== 'undefined' && window.__FRX_AURA__) window.__FRX_AURA__(kind); } catch (_) {}
  }

  // 右栏常驻「任务指引」卡（聚焦当前这一步：去哪点、做什么、为什么）
  function rightRailGuideHtml(S) {
    const E = esc;
    const gd = Guide().computeGuide(S);
    const fd = gd.flowData || { steps: [], curStep: null, doneCount: gd.doneCount, totalCount: gd.totalCount };
    const cur = fd.curStep;
    const modeTag = gd.mode === 'prep' ? '周全备战' : '原著细步';
    const loreSt = FRX.Engine.Lore ? FRX.Engine.Lore.getLoreState(S) : null;
    const loreBarHtml = loreSt ? `<button class="rail-lore-btn" data-fact="openLoreBook" title="看你现在走到第几程、解锁原著与动画背后的名场面故事">
      <span class="rlb-left"><i class="rlb-seal">卷</i>行路图 · 原著风华录</span>
      <span class="rlb-right">${loreSt.newCount ? '<em class="rlb-new">新 ' + loreSt.newCount + '</em>' : ''}${loreSt.unlockedCount}/${loreSt.total} ›</span>
    </button>` : '';
    return `<div class="guide-card">
      <div class="guide-head"><span>任 务 指 引 <i class="mode-mini-pill">${modeTag}</i></span><button class="guide-mini-link" data-ui="open_guide">分步手册 ▾</button></div>
      <div class="guide-sub-tag">${gd.isHanMode ? '韩立正传 · ' + E(gd.volLabel) : E(gd.volLabel) + ' · 自由求生'}（软指引不强制）</div>
      <div class="guide-card-title" style="margin:3px 0 4px;">${E(gd.title)}</div>
      <div class="guide-prog-row"><span>细步达成 ${fd.doneCount}/${fd.totalCount} 项</span><span class="guide-bar"><i style="width:${Math.round(fd.doneCount / Math.max(1, fd.totalCount) * 100)}%"></i></span></div>
      ${cur ? `<div class="cur-step-focus">
        <div class="csf-title">${(cur.act === 'open_bottle' || cur.title.indexOf('小绿瓶') >= 0) && FRX.UIArt && FRX.UIArt.propMiniImgHtml ? FRX.UIArt.propMiniImgHtml('bottle_plain', 'csf-prop-ic') : '' }${E(cur.title)}</div>
        ${cur.where ? `<div class="csf-where">去哪点：${E(cur.where.split('→')[0])}</div>` : ''}
        <div class="csf-desc">${E(cur.desc.length > 118 ? cur.desc.slice(0, 118) + '……（点分步手册看全文）' : cur.desc)}</div>
      </div>` : ''}
      ${guideWarnHtml(gd, E)}
      <div class="guide-btn-row">
        ${cur ? `<button class="heart-btn zhu-solid" data-ui="guide_act" data-act="${E(cur.act)}">${(cur.act === 'open_bottle' && FRX.UIArt && FRX.UIArt.propMiniImgHtml) ? FRX.UIArt.propMiniImgHtml('bottle_plain', 'btn-inline-ic') : '' }${E(cur.btn)}</button>` : ''}
        <button class="heart-btn" data-ui="open_jobs">差事榜${gd.activeJobCount ? '(' + gd.activeJobCount + ')' : ''}</button>
      </div>
      ${(fd.sideSteps && fd.sideSteps.length) ? `<div class="gd-side-compact" title="顺手也能做的旁支小事（不卡主线进度）"><span class="gdc-label">旁支顺手做</span><span class="gdc-btns">${fd.sideSteps.map(st => `<button type="button" data-ui="guide_act" data-act="${E(st.act)}" title="${E(st.title)}：${E(st.sub)}">${E(st.short || st.title)} ›</button>`).join('')}</span></div>` : ''}      ${loreBarHtml}
    </div>`;
  }
  FRX.UIScene.rightRailGuideHtml = rightRailGuideHtml;

  function guideDrawerHtml(S) {
    const E = esc, gd = Guide().computeGuide(S), p = me(S), fd = gd.flowData;
    const activeJobs = Object.keys(S.guideData.activeJobs).map(cid => ({ j: Guide().jobById(cid), info: S.guideData.activeJobs[cid] })).filter(x => x.j);
    const cur = fd.curStep;

    const jobsHtml = activeJobs.length ? `<div class="gd-section">
      <div class="gd-sec-title">你手上已接的差事（${activeJobs.length} 份 · 按期交付，过期作废）</div>
      ${activeJobs.map(({ j, info }) => {
        const daysLeft = Math.max(0, Math.round(info.dueDay - S.day));
        const locOk = p.location === (j.deliverNode || j.node);
        return `<div class="item-row">
          <div><div class="ir-name">${E(j.title)} <span style="font-size:12px;color:#7d7264;">（${E(j.source)}）</span></div>
          <div class="ir-desc">交付点：${E(j.nodeName)}${locOk ? '（你已在此地！）' : '（需亲自前往）'} · 剩 ${daysLeft} 天期限 · 赏银 ${j.rewardSilver} 两</div></div>
          <div class="ir-btns">
            ${locOk ? `<button class="btn-sm zhu" data-fact="jobDeliver" data-cid="${j.id}">当场交付领赏</button>` : `<button class="btn-sm" data-fact="jobGoto" data-cid="${j.id}">去舆图前往交付点</button>`}
          </div>
        </div>`;
      }).join('')}
    </div>` : '';

    const tlHtml = (() => {
      if (gd.protectSpoiler) {
        const cleanPast = [
          { age: '10 岁 · 入七玄门', title: '落选后遇墨大夫进神手谷', canon: '三叔引荐你入七玄门参选，炼骨崖登山你未在正午前登顶却苦撑到底，被岳堂主破例收为记名弟子；下山路上遇缺药童的墨大夫，你与同是记名的张铁被他一同要回神手谷做炼药童子与采药弟子，学采药炼药医术与《长春功》口诀。', why: '安分守己、勤勉做事，把药田种好、把功课练扎实，就是师父眼里最争气的徒弟。', scope: '开局前已发生', _isCur: false },
          { age: '10 岁 · 拾得小绿瓶', title: '皮袋底的旧物', canon: '十岁那年去寻张铁的路上，你踢开落叶捡到一只刻着叶纹的青色细颈小瓶。瓶盖砸不开，只在某夜见过星光往瓶身聚，后来忙于练功就把它塞在平安符皮袋里忘了四年。', why: '凡是不解的稀奇物件先收好了别声张——至于它到底有什么用处，留着以后慢慢琢磨。', scope: '开局前已发生', _isCur: false },
          { age: '14.5 岁 · 本局开局', title: '种田炼药 · 把日子过稳当', canon: '越历六十四年秋，你在神手谷修习《长春功》到第三层。师父待你温和，近日来常问你功课，百草园的收成也要你多多上心。', why: '先把手头的三件事做顺：浇水收药、打坐练功、交账请安领师父授业。', scope: '你当下所在', _isCur: true }
        ];
        const shown = cleanPast.map((t, i) => timelineNodeHtml(t, i, true, E, i === 2)).join('');
        return shown + `<div class="tl-sealed-box">《韩立前期求生全脉络》后续诸卷年表已按角色认知封存。<br>后面的路留给将来的你亲自去走；若想以全知视角超前布局，可切上方「周全备战探索」，或点剧透开关「强制预览」。 </div>`;
      }
      return gd.timeline.map((t, i) => timelineNodeHtml(t, i, gd.spoilerOn, E, gd.timelineIndex === i)).join('');
    })();

    const loreSt = FRX.Engine.Lore ? FRX.Engine.Lore.getLoreState(S) : null;
    const curTabVal = S.flags && S.flags.guideTab;
    const isSectMem = !!(me(S) && me(S).sectId === 'huangfeng');
    const tab = (curTabVal === 'craft' || curTabVal === 'lore' || curTabVal === 'eight' || (curTabVal === 'course' && isSectMem)) ? curTabVal : 'flow';
    const modeTag = gd.mode === 'prep' ? '周全备战（先知）' : '原著细步';
    const awarenessLabel = gd.isHanMode ? (Guide().moAwareness(S).label) : '';

    const tabBarHtml = `<div class="guide-tabs-row">
      <button class="guide-tab-btn ${tab === 'eight' ? 'is-on' : ''}" data-fact="guideTab" data-tab="eight">八日程 · 全功能体验</button>
      ${isSectMem ? `<button class="guide-tab-btn ${tab === 'course' ? 'is-on' : ''}" data-fact="guideTab" data-tab="course">仙门初修六课</button>` : ''}
      <button class="guide-tab-btn ${tab === 'flow' ? 'is-on' : ''}" data-fact="guideTab" data-tab="flow">细步操作流</button>
      <button class="guide-tab-btn ${tab === 'craft' ? 'is-on' : ''}" data-fact="guideTab" data-tab="craft">生计手艺百科</button>
      <button class="guide-tab-btn ${tab === 'lore' ? 'is-on' : ''}" data-fact="guideTab" data-tab="lore">行路图 · 原著风华${loreSt && loreSt.newCount ? '（新' + loreSt.newCount + '）' : ''}</button>
      <button class="guide-tab-origin" data-fact="guideOpenOrigin">卷首前情提要小册 ›</button>
    </div>`;

    if (tab === 'eight') { return tabBarHtml + eightDayManualHtml(S); }
    if (tab === 'course') { return tabBarHtml + sectCourseManualHtml(S); }

    if (tab === 'lore' && FRX.Engine.Lore) {
      FRX.Engine.Lore.markLoreViewed(S);
      return `${tabBarHtml}${FRX.Engine.Lore.loreHtml(S, E)}`;
    }

    if (tab === 'craft') {
      const fgList = Object.values(Guide().FEATURE_GUIDES).map(rawFg => Guide().getFeatureGuide ? (Guide().getFeatureGuide(S, rawFg.key) || rawFg) : rawFg).map(fg => {
        const seen = S.flags && S.flags.seenFeatureIntro && S.flags.seenFeatureIntro[fg.key];
        return `<div class="craft-guide-card">
          <div class="cgc-head">${FRX.UIArt && FRX.UIArt.ficSealHtml && fg.key === 'bottle' ? FRX.UIArt.ficSealHtml('bottle_plain', fg.icon) : `<span class="fic-seal">${E(fg.icon)}</span>`}<div><b>${E(fg.title)}</b><div class="cgc-sub">${E(fg.sub)}</div></div><span class="cgc-state">${seen ? '已学过引入' : '可随时查阅'}</span></div>
          <div class="cgc-what">${E(fg.what)}</div>
          <div class="fic-cols">
            <div class="fic-box"><b>三步怎么点</b><ol>${fg.steps.map(st => `<li>${E(st)}</li>`).join('')}</ol></div>
            <div class="fic-box ledger"><b>投入产出账</b><p>${E(fg.ledger)}</p></div>
          </div>
          <div class="fic-pitfall"><b>避坑提醒：</b>${E(fg.pitfall)}</div>
          ${fg.canonNote ? `<div class="fic-pitfall" style="background:#f8f3e4;border-color:#d6c393;color:#4b3b18;"><b>原著里的这一课：</b>${E(fg.canonNote)}</div>` : ''}
          <div style="margin-top:10px;text-align:right;"><button class="btn-ink" data-fact="guideAct" data-act="${E(fg.act)}">带我去：${E(fg.actLabel)} ›</button></div>
        </div>`;
      }).join('');
      return `${tabBarHtml}
        <div class="gd-banner"><div style="font-size:13.5px;line-height:1.85;">写给第一次接触这类游戏的朋友：每个系统不是孤零零的按钮，而是一门<strong>养活自己的手艺</strong>。下面把它的用途、点法、收益账和易亏点一条条说明白，你不必为「点了这个有啥用」发愁。</div></div>
        <div class="craft-list">${fgList}</div>`;
    }
    const flowHtml = fd.steps.map((s, i) => {
      const isCur = !fd.allDone && i === fd.curIdx;
      const canonLine = gd.spoilerOn ? (s.safeCanon ? (s.safeCanon + ' ' + (s.canon || '')) : s.canon) : (s.safeCanon ? s.safeCanon : '原著剧透细节已折叠（点顶部「剧透直说」开关即可展开本步原著依据）。');
      const badge = s.done ? '<span class="fsb done">已完成</span>' : (isCur ? '<span class="fsb cur">当前该做这步</span>' : '<span class="fsb todo">待办</span>');
      return `<div class="flow-step-card ${s.done ? 'is-done' : ''} ${isCur ? 'is-cur' : ''}">
        <div class="fsc-rail"><span class="fsc-num ${s.done ? 'ok' : (isCur ? 'now' : '')}">${s.done ? '✓' : (i + 1)}</span>${i < fd.steps.length - 1 ? '<span class="fsc-line"></span>' : ''}</div>
        <div class="fsc-body">
          <div class="fsc-head"><b class="fsc-title">${E(s.title)}</b><div class="fsc-badges">${s.prepOnly ? '<span class="fsb prep">备战加练</span>' : ''}${s.isGate ? '<span class="fsb gate">剧情关口</span>' : ''}${badge}</div></div>
          <div class="fsc-where">去哪点：${E(s.where)}</div>
          <div class="fsc-desc">${E(s.desc)}</div>
          ${s.cost ? `<div class="fsc-cost">代价/耗时：${E(s.cost)}</div>` : ''}
          <div class="fsc-canon">${E(canonLine)}</div>
          <div class="fsc-actions">
            <button class="btn-ink ${isCur ? '' : 'btn-dai'}" data-fact="guideAct" data-act="${E(s.act)}">${E(s.btn)}</button>
            ${isCur && cur ? '<span style="font-size:12px;color:#8a6d3b;">▲ 当前界面上的「' + E(s.card === 'farm' ? '药田' : s.card === 'cultivate' ? '药庐修炼' : '目标') + '」类入口已为你亮起描金光晕</span>' : ''}
          </div>
        </div>
      </div>`;
    }).join('');

    return `${tabBarHtml}<div class="gd-banner">
      <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;align-items:center;">
        <div style="font-size:13.5px;line-height:1.7;">这里把这一世的路拆成<b>一步一个动作</b>：每一步都告诉你去哪点、花什么代价、做完会怎样。打勾按你的真实状态自动判定——<b>只指路、不锁路</b>。</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn-ghost" data-fact="guideToggleSpoiler">${gd.spoilerOn ? '剧透直说：开（点我改为保护未知）' : (gd.protectSpoiler ? '沉浸保护中：点此强制预览原著剧透' : '剧透直说：关（点我展开原著细节）')}</button>
          <button class="btn-ghost" data-fact="guideOpenJobs">打开差事榜看委托</button>
        </div>
      </div>
    </div>

    <div class="gd-sec-title" style="margin-top:4px;">一、先选你这一世的走法（随时可切，互不影响进度）</div>
    <div class="mode-pick-row">
      <button class="mode-pick-card ${gd.mode === 'canon' ? 'is-active' : ''}" data-fact="guideSetMode" data-mode="canon">
        <div class="mpc-head">${gd.mode === 'canon' ? '● ' : '○ '}原著细步线 <span class="mpc-tag">${gd.hanTier === 'awake' ? '生死求生 · 贴近原著' : (gd.hanTier === 'doubt' ? '暗流初察 · 角色视角' : '沉浸弟子日常 · 未知不剧透')}</span></div>
        <div class="mpc-desc">${gd.hanTier === 'awake' ? '生死簿已经摊开：按原著韩立摸索出的活路一步步走——虫丸、四层、解药、魂战，每一步只教你怎样先活下来。' : (gd.hanTier === 'doubt' ? '心里有了些说不通的疙瘩。教你一边不露破绽地尽弟子本分，一边悄悄查证与攒防身底牌，不提前揭开谜底。' : '贴着你眼前能看见的人和事走：先学种田、请安、师父授功与小绿瓶的用处，像真的在神手谷过了一段日子。后事不提前剧透。')}</div>
      </button>
      <button class="mode-pick-card prep ${gd.mode === 'prep' ? 'is-active' : ''}" data-fact="guideSetMode" data-mode="prep">
        <div class="mpc-head">${gd.mode === 'prep' ? '● ' : '○ '}周全备战探索 <span class="mpc-tag">先知视角 · 含原著剧透</span></div>
        <div class="mpc-desc">摊开原著底牌的超前准备玩法：你会立刻知道未来茶局与生死劫的全部细节，并学到比原著更早冲层、囤药、备后手的活法。<b>世界时钟照常走，死线绝不等你。</b></div>
      </button>
    </div>

    <div class="gd-current-box" style="margin-top:14px;">
      <div class="gd-cur-tag">${gd.isHanMode ? '韩立正传 · ' + E(gd.volLabel) : E(gd.volLabel) + ' · 当前指引'} <span class="gd-pct">${E(fd.label)} · 细步 ${fd.doneCount}/${fd.totalCount}</span></div>
      ${awarenessLabel ? `<div class="awareness-line">${E(awarenessLabel)}</div>` : ''}
      <h4 class="gd-cur-title">${cur ? E(cur.title) : '本段指引目标已全部达成'}</h4>
      <div class="gd-lore-box"><b>此时处境与原著背景：</b>${E(gd.lore)}</div>
      ${fd.deadlineNote ? `<div class="gd-deadline-note">${E(fd.deadlineNote)}</div>` : ''}
      ${gd.warn ? `<div class="guide-warn" style="margin:8px 0;">${E(gd.warn)}</div>` : ''}
      ${cur ? `<div class="gd-cur-now"><b>现在这一步怎么做：</b>${E(cur.desc)}${cur.where ? `<div class="fsc-where" style="margin-top:6px;">去哪点：${E(cur.where)}</div>` : ''}</div>` : ''}
      <div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:14px;">
        ${cur ? `<button class="btn-ink" data-fact="guideAct" data-act="${E(cur.act)}">${E(cur.btn)}</button>` : ''}
        ${gd.buttons.map(b => `<button class="btn-ink btn-dai" data-fact="guideAct" data-act="${E(b.act)}">${E(b.label)}</button>`).join('')}
      </div>
    </div>

    <div class="gd-section">
      <div class="gd-sec-title">二、当前段落 · 一步一步操作流（点右边按钮直达对应面板）</div>
      <div class="flow-list">${flowHtml}</div>
      <div class="gd-side-manual-box">
        <div class="gd-sm-title">旁支两条线 · 凡人武艺与情报识海（前期就能做，不卡主线打勾）</div>
        <p>凡人武艺不是「以后的玩法」：原著韩立在七玄门时就靠厉飞雨这条线学《缠丝手》《罗烟步》《眨眼剑法》傍身。法力没起来前，拳脚刀剑就是你贴身保命的第二条命；炼气五层后习武经验还会翻倍。</p>
        <div class="gd-sm-btns">
          <button class="btn-ink btn-dai" data-fact="guideAct" data-act="open_martial">去练武艺 ›</button>
          <button class="btn-ink btn-dai" data-fact="guideAct" data-act="open_lifei">直接找厉飞雨 ›</button>
          <button class="btn-ink btn-dai" data-fact="guideAct" data-act="gossip_local">就地打听风声 ›</button>
          <button class="btn-ink btn-dai" data-fact="guideAct" data-act="open_journal_rumor">翻开识海《听闻录》 ›</button>
        </div>
      </div>
      <details class="fold-overview"><summary>本卷旧版目标速览与原著总纲（点击展开查看）</summary>
        <div class="guide-steps big" style="margin-top:10px;">${stepListHtml(gd.steps, E)}</div>
        <div class="gd-tip-box" style="margin-top:10px;">${E(gd.tip)}</div>
      </details>
    </div>

    ${jobsHtml}

    <div class="gd-section">
      <div class="gd-sec-title">韩立前期求生全脉络（原著年表十章宏观导览 · ${gd.isHanMode ? '金色光点是你当前所在位置' : '原著正史参考，你作为自创角色自由生活'})</div>
      <div class="tl-wrap">${tlHtml}</div>
    </div>`;
  }

  function jobsDrawerHtml(S) {
    const E = esc;
    const board = Guide().jobBoardView(S);
    const activeList = board.filter(x => x.status === 'active');
    const openList = board.filter(x => x.status !== 'active');

    const cardHtml = (item) => {
      let btnArea = '';
      if (item.status === 'open') {
        const accNames = (item.acceptNodes || []).map(n => (FRX.Data.Nodes[n] || {}).name || n).join('、');
        btnArea = item.acceptHere === false ? `<button class="btn-sm" disabled title="此单须到 ${E(accNames)} 接货接取">需到${E(accNames)}接取</button>` : `<button class="btn-sm zhu" data-fact="jobAccept" data-cid="${item.id}">接下这份差事</button>`;
      } else if (item.status === 'active') {
        btnArea = `<div style="display:flex;flex-direction:column;gap:6px;align-items:flex-end;flex-shrink:0;">
          <button class="btn-sm ${item.hasGoods && item.deliverHere ? 'zhu' : ''}" style="white-space:nowrap;" data-fact="jobDeliver" data-cid="${item.id}">${item.hasGoods && item.deliverHere ? '交付领赏' : '核对交付'}</button>
          <div style="display:flex;gap:5px;">
            ${!item.deliverHere ? `<button class="btn-sm" data-fact="jobGoto" data-cid="${item.id}">去舆图</button>` : ''}
            <button class="btn-sm" data-fact="jobDrop" data-cid="${item.id}">放弃</button>
          </div>
        </div>`;
      } else if (item.status === 'cooldown') {
        btnArea = `<button class="btn-sm" disabled title="${E(item.statusText)}">还需 ${item.cdLeft} 天出新单</button>`;
      } else {
        btnArea = `<span style="font-size:12px;color:#8c8273;">${E(item.statusText)}</span>`;
      }
      return `<div class="job-card ${item.status === 'active' ? 'is-active' : ''}">
        <div class="job-top"><span class="job-src">${E(item.source)}</span><span class="job-status st-${item.status}">${E(item.statusText)}</span></div>
        <div class="job-title">${E(item.title)}${item.key ? '<span style="font-size:11px;color:#8a5418;background:#f6ead0;border:1px solid #d8b778;border-radius:3px;padding:1px 6px;margin-left:6px;vertical-align:middle;">熟客专单</span>' : ''}</div>
        ${(FRX.Engine.Homestead && FRX.Engine.Homestead.trustKeyForJob(item) && (S.homestead && S.homestead.trust[FRX.Engine.Homestead.trustKeyForJob(item)] || 0) >= 4) ? '<div style="font-size:12px;color:#8a6a24;margin-top:3px;">老熟客加一成红包：这单预计到手 ' + (Math.round(item.rewardSilver * 1.1 * 10) / 10) + ' 两赏银</div>' : ''}
        <div class="job-desc">${E(item.desc)}</div>
        <div class="job-meta">要求：${E(item.needText)}<br>报酬：${E(item.rewardText)}<br>约定限期：接取后 ${item.limitDays} 天内（限期内开始交割即可，办事耗时计入执行） · 交付地点：${E(item.nodeName)}${item.acceptNodes ? '<br>接取处：' + E(item.acceptNodes.map(n => (FRX.Data.Nodes[n] || {}).name || n).join('、')) : ''}</div>
        <div class="job-foot"><span style="font-size:12px;color:#7d7264;">${item.status === 'active' ? (item.deliverHere ? (item.hasGoods ? '货物已齐，就在本地，可直接交货！' : '人在本地，但交货的物品还没凑齐（点按钮可查看缺什么）。') : '货主在等你，需亲自赶到交付点。') : ''}</span>${btnArea}</div>
      </div>`;
    };

    return `<div class="gd-banner" style="margin-bottom:14px;">
      <div style="font-size:13.5px;line-height:1.8;">这里的差事由<b>宗门外院、坊市药商与茶棚商户</b>发布，是挣盘缠、换情报与熟悉人情的路子——<b>接与不接全随你</b>。接了就要在限期内亲自去约定的交付点交货，超期主家会另请他人。</div>
    </div>
    ${FRX.Engine.Homestead ? FRX.Engine.Homestead.patronBarHtml(S) : ''}
    ${activeList.length ? `<div class="gd-section" style="margin-top:0;"><div class="gd-sec-title">已接在手（${activeList.length}）</div><div class="job-grid">${activeList.map(cardHtml).join('')}</div></div>` : ''}
    <div class="gd-section" style="${activeList.length ? '' : 'margin-top:0;'}"><div class="gd-sec-title">挂单榜（共 ${openList.length} 单）</div>
    <div class="job-grid">${openList.map(cardHtml).join('')}</div></div>`;
  }

  FRX.UIScene.handleDrawerFact = function (S, fact, el, ctx, dataHolder) {
    if (fact && fact.indexOf('seven') === 0) { handleSevenFact(S, fact, el, ctx); return; }
    if (fact && fact.indexOf('course') === 0) { handleCourseFact(S, fact, el, ctx); return; }
    if (fact === 's1Tab') {
      const curD = ctx.drawerData || {};
      const dt = (el && el.dataset && el.dataset.dt) || (curD.tab === 'market' || curD.tab === 'tea' || curD.tab === 'fair' ? 'taiNan' : 'sectLife');
      const nd = Object.assign({}, curD, { tab: (el && el.dataset && el.dataset.tab) || curD.tab || 'overview' });
      if (ctx.drawerData) ctx.drawerData.tab = nd.tab;
      if (ctx.openDrawer) ctx.openDrawer(dt, nd);
      if (ctx.refreshDrawer) ctx.refreshDrawer();
      return;
    }
    if (fact && fact.indexOf('s1') === 0) { handleS1Fact(S, fact, el, ctx); return; }
    if (fact && fact.indexOf('s2') === 0) { handleS2Fact(S, fact, el, ctx); return; }
    if (fact && fact.indexOf('s3') === 0) { handleS3Fact(S, fact, el, ctx); return; }
    if (fact && fact.indexOf('s4') === 0) { handleS4Fact(S, fact, el, ctx); return; }
    dataHolder = dataHolder || {};
    const p = me(S);
    const refreshDrawer = () => ctx.refreshDrawer();

    // 药园基业、代管雇佣与家书旧物
    if (fact === 'hmUpgrade') { const r = FRX.Engine.Homestead.doUpgrade(S); ctx.toast(r.msg); ctx.afterAdvance && ctx.afterAdvance(); ctx.refresh(); refreshDrawer(); return; }
    if (fact === 'hmHireBoy') { const r = FRX.Engine.Homestead.doHireOrRenew(S); ctx.toast(r.msg); ctx.refresh(); refreshDrawer(); return; }
    if (fact === 'hmBuyPuppet') { const r = FRX.Engine.Homestead.doBuyPuppet(S); ctx.toast(r.msg); ctx.refresh(); refreshDrawer(); return; }
    if (fact === 'hmToggleRoutes') { const h = FRX.Engine.Homestead.ensure(S); h.showRoutes = !h.showRoutes; refreshDrawer(); return; }
    if (fact === 'famReadLetter') { const r = FRX.Engine.Homestead.readLetter(S, el.dataset.id); ctx.toast(r.msg); ctx.refresh(); refreshDrawer(); return; }
    if (fact === 'famSendMoney') { const r = FRX.Engine.Homestead.doRemitHome(S); ctx.toast(r.msg); ctx.refresh(); refreshDrawer(); return; }

    // 任务指引与差事榜
    if (fact === 'guideTab') { S.flags = S.flags || {}; S.flags.guideTab = (el.dataset.tab === 'craft' || el.dataset.tab === 'lore' || el.dataset.tab === 'eight' || el.dataset.tab === 'course') ? el.dataset.tab : 'flow'; refreshDrawer(); return; }
    if (fact === 'openLoreBook') { S.flags = S.flags || {}; S.flags.guideTab = 'lore'; ctx.openDrawer('guide', {}); return; }
    if (fact === 'guideOpenOrigin') { ctx.openDrawer('origin', { page: 0 }); return; }
    if (fact === 'originNext' || fact === 'originPrev') {
      const dd = ctx.drawerData || dataHolder;
      const curPage = Number(dd.page || 0);
      dd.page = Math.max(0, curPage + (fact === 'originNext' ? 1 : -1));
      refreshDrawer();
      return;
    }
    if (fact === 'originClose') { ctx.closeDrawer(); if (Guide().computeEightDay && Guide().computeEightDay(S).active) { ctx.toast('《神手谷八日程》已展开：第一天，先摸摸自己的行藏家底 ›'); } ctx.refresh && ctx.refresh(); return; }
    if (fact === 'toggleFeatureIntro') {
      S.flags = S.flags || {}; S.flags._introExpanded = S.flags._introExpanded || {};
      const tk = el.dataset.key || 'cultivate';
      S.flags._introExpanded[tk] = !S.flags._introExpanded[tk];
      refreshDrawer(); return;
    }
    if (fact === 'dismissFeatureIntro') {
      S.flags = S.flags || {};
      S.flags.seenFeatureIntro = S.flags.seenFeatureIntro || {};
      if (el.dataset.key) S.flags.seenFeatureIntro[el.dataset.key] = true;
      refreshDrawer();
      ctx.refresh && ctx.refresh();
      return;
    }
    if (fact === 'guideAct') {
      guideAction(S, el.dataset.act, el.dataset.param || '', ctx);
      ctx.refresh && ctx.refresh();
      return;
    }
    if (fact === 'guideToggleSpoiler') {
      const gd = Guide().computeGuide(S);
      S.flags = S.flags || {};
      if (gd.spoilerOn) { S.flags.guideSpoilerOff = true; S.flags.forceSpoilerPreview = false; }
      else { S.flags.guideSpoilerOff = false; S.flags.forceSpoilerPreview = true; }
      refreshDrawer(); ctx.refresh && ctx.refresh(); return;
    }
    if (fact === 'guideSetMode') { Guide().setGuideMode(S, el.dataset.mode); refreshDrawer(); ctx.refresh && ctx.refresh(); return; }
    if (fact === 'guideOpenJobs') { ctx.openDrawer('jobs', {}); return; }
    if (fact === 'jobAccept') { const r = Guide().acceptJob(S, el.dataset.cid); ctx.toast(r.msg); ctx.refresh(); return; }
    if (fact === 'jobDeliver') { const r = Guide().deliverJob(S, el.dataset.cid); ctx.toast(r.msg); ctx.afterAdvance && ctx.afterAdvance(); ctx.refresh(); return; }
    if (fact === 'jobDrop') { const r = Guide().dropJob(S, el.dataset.cid); ctx.toast(r.msg); ctx.refresh(); return; }
    if (fact === 'jobGoto') {
      const j = Guide().jobById(el.dataset.cid);
      if (j) goMapNode(ctx, j.deliverNode || j.node);
      ctx.closeDrawer && ctx.closeDrawer();
      ctx.refresh && ctx.refresh();
      return;
    }

    // 小绿瓶探奇与凡人武学
    if (fact === 'openBottleMystery') { ctx.openDrawer('bottleMystery', {}); return; }
    if (fact === 'setCultTab') {
      S.flags = S.flags || {}; S.flags.cultivateTab = el.dataset.tab || 'xiuxian';
      S.flags.seenFeatureIntro = S.flags.seenFeatureIntro || {}; S.flags.seenFeatureIntro.cultivate = true; S.flags.seenFeatureIntro.martial = true;
      refreshDrawer(); return;
    }
    if (fact === 'showFeatureIntro') {
      S.flags = S.flags || {}; S.flags.seenFeatureIntro = S.flags.seenFeatureIntro || {}; S.flags.seenFeatureIntro[el.dataset.key || 'cultivate'] = false;
      refreshDrawer(); return;
    }
    if (fact === 'bottleObserve' || fact === 'bottleSmash' || fact === 'bottleTestRabbit' || fact === 'bottleTestHerb' || fact === 'bottleVerifyHerb') {
      const p = me(S), Lw = Laws();
      let r;
      if (fact === 'bottleObserve') r = Lw.startBottleObserve(S, p);
      else if (fact === 'bottleSmash') r = Lw.bottleSmashTry(S, p);
      else if (fact === 'bottleTestRabbit') r = Lw.bottleDoTest(S, p, 'rabbit');
      else if (fact === 'bottleTestHerb') r = Lw.bottleDoTest(S, p, 'herb');
      else r = Lw.bottleVerifyHerb(S, p);
      if (r && r.msg) pushBottleNote(S, r.msg);
      ctx.afterAdvance && ctx.afterAdvance(); ctx.refresh();
      return;
    }
    if (fact === 'bottleWait1' || fact === 'bottleCheckSpill') {
      const r = Actions().advanceTime(S, 1, '静候小绿瓶异变');
      pushBottleNote(S, r.msg || '时间又过去了一天。');
      ctx.afterAdvance && ctx.afterAdvance(); ctx.refresh();
      return;
    }
    if (fact === 'bottleGoCult7') {
      const pid = (S.flags && S.flags.cultPillChoice) ? S.flags.cultPillChoice : '';
      const r = Actions().cultivate(S, 7, pid);
      pushBottleNote(S, '静修七日练气养息，小瓶在你身旁窗外自行吸聚夜光。' + (r && r.msg ? r.msg : ''));
      ctx.toast(r.msg);
      ctx.afterAdvance && ctx.afterAdvance(); ctx.refresh();
      return;
    }
    if (fact === 'bottlePrepSkip') {
      Laws().masterBottleDirectly(S, me(S), '【先知视角】开瓶即用');
      pushBottleNote(S, '凭借先知记忆，你直接绕过了数月的摸索，当场开瓶掌握了绿液催药之秘。');
      ctx.toast('已按先知视角开启小绿瓶全部用法');
      ctx.refresh();
      return;
    }
    if (fact === 'martialPractice') {
      const r = FRX.Engine.Martial.practiceMartial(S, me(S), el.dataset.key);
      ctx.toast(r.msg); ctx.afterAdvance && ctx.afterAdvance(); ctx.refresh();
      return;
    }
    if (fact === 'martialThorn') {
      const r = FRX.Engine.Martial.thornTrain(S, me(S));
      ctx.toast(r.msg.length > 90 ? r.msg.slice(0, 88) + '…' : r.msg); ctx.afterAdvance && ctx.afterAdvance(); ctx.refresh();
      return;
    }
    if (fact === 'martialLearnMarket') {
      const r = FRX.Engine.Martial.marketLearn(S, me(S), el.dataset.key);
      ctx.toast(r.msg); ctx.afterAdvance && ctx.afterAdvance(); ctx.refresh();
      return;
    }

    // 农业类
    if (fact === 'jumpToIntro') { const c = document.querySelector('#drawerBody .feat-intro-card'); if (c && c.scrollIntoView) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    const farmScopeOf = idx => (S.plots[idx] && S.plots[idx].where) || (ctx.drawerData && ctx.drawerData.scope) || 'shenshou';
    const doFarmFx = (idx, kind, run) => {
      const pl = S.plots[idx];
      const age0 = pl ? pl.ageDays : 0;
      const r = run();
      const msg = (r && r.msg) || String(r || '');
      if (pl && r && r.ok) {
        let lbl = '';
        const gainY = Math.round((pl.ageDays - age0) / 365 * 10) / 10;
        if (kind === 'pure') lbl = gainY > 0 ? ('+' + gainY + ' 年药龄') : '绿液入土';
        else if (kind === 'water') lbl = '水分充盈';
        else if (kind === 'flush') lbl = '清泉洗田';
        else if (kind === 'fert') lbl = '养分渐增';
        else if (kind === 'zha') lbl = '肥力猛 · 偏性积';
        else if (kind === 'sow') lbl = '新种入土';
        triggerFarmFx(farmScopeOf(idx), idx, kind, lbl);
      }
      ctx.toast(msg); ctx.refresh();
      return;
    };
    if (fact === 'openSowPicker') { ctx.drawerData.sowIdx = Number(el.dataset.idx); refreshDrawer(); return; }
    if (fact === 'sowSeed') { ctx.drawerData.sowIdx = null; doFarmFx(Number(el.dataset.idx), 'sow', () => Actions().sow(S, Number(el.dataset.idx), el.dataset.seed)); return; }
    if (fact === 'waterPlot') { doFarmFx(Number(el.dataset.idx), 'water', () => Actions().water(S, Number(el.dataset.idx))); return; }
    if (fact === 'fertNormal') { doFarmFx(Number(el.dataset.idx), 'fert', () => Actions().fertilize(S, Number(el.dataset.idx), 'manure')); return; }
    if (fact === 'fertZha') { doFarmFx(Number(el.dataset.idx), 'zha', () => Actions().fertilize(S, Number(el.dataset.idx), 'zha')); return; }
    if (fact === 'flushPlot') { doFarmFx(Number(el.dataset.idx), 'flush', () => Actions().flush(S, Number(el.dataset.idx))); return; }
    if (fact === 'pureDrop') { doFarmFx(Number(el.dataset.idx), 'pure', () => Actions().pureDrop(S, Number(el.dataset.idx))); return; }
    if (fact === 'diluteDrop') {
      const before = S.plots.map(pl => pl.ageDays);
      const r = Actions().diluteDrop(S, Number(el.dataset.idx));
      S.plots.forEach((pl, i) => { if (pl.where === farmScopeOf(Number(el.dataset.idx)) && pl.herbId && pl.ageDays > before[i]) triggerFarmFx(pl.where, i, 'dilute', '+' + (Math.round((pl.ageDays - before[i]) / 36.5) / 10) + ' 年'); });
      ctx.toast(r.msg); ctx.refresh(); return;
    }
    if (fact === 'pourBrass') { ctx.toast(Actions().pourBrass(S).msg); ctx.refresh(); return; }
    if (fact === 'drinkLiquid') { ctx.toast(Actions().drinkLiquid(S).msg); ctx.refresh(); return; }
    if (fact === 'waterPlotBrassTip') { ctx.toast('把黄铜瓶里的那滴绿液倒进土里即可——点任意种着药的畦「纯滴绿液」，会优先用黄铜瓶里的这滴！'); return; }
    if (fact === 'harvestPlot') {
      const idx = Number(el.dataset.idx), sc = farmScopeOf(idx);
      const r = Actions().harvest(S, idx);
      if (r && r.ok) triggerFarmFx(sc, idx, 'harvest', '药材入囊');
      ctx.toast(r.msg); ctx.refresh(); return;
    }

    // 修炼炼丹
    if (fact === 'trySenseQi') { const r = Actions().trySenseQi(S); ctx.toast(r.msg); ctx.afterAdvance && ctx.afterAdvance(); ctx.refresh(); return; }
    if (fact === 'breakthrough') { const r = Actions().breakthrough(S); ctx.toast(r.msg); ctx.refresh(); return; }
    if (fact === 'zhujiAttempt') {
      const sel = document.getElementById('sel_zhuji_count');
      const cnt = Math.max(1, Math.min(8, Number(sel ? sel.value : 1) || 1));
      S.flags = S.flags || {}; S.flags.zhujiConfirmPending = { count: cnt, createdDay: S.day };
      refreshDrawer(); return;
    }
    if (fact === 'zhujiCancel') {
      if (S.flags) S.flags.zhujiConfirmPending = null;
      refreshDrawer(); return;
    }
    if (fact === 'zhujiConfirm') {
      const pend = S.flags && S.flags.zhujiConfirmPending;
      const cnt = pend ? pend.count : 1;
      const r = FRX.Engine.Laws.attemptZhuji(S, me(S), cnt);
      S.flags.zhujiConfirmPending = null;
      ctx.toast(r.msg);
      if (r && (r.ok || r.interrupted || r.dead)) {
        ctx.afterAdvance && ctx.afterAdvance();
        if (r.ok) auraFx('retreat');
      }
      ctx.refresh();
      return;
    }
    if (fact === 'cultDays') {
      const sel = document.getElementById('sel_cult_pill');
      const pid = sel ? sel.value : (S.flags.cultPillChoice || '');
      S.flags = S.flags || {}; S.flags.cultPillChoice = pid;
      const daysN = Number(el.dataset.days);
      const r = Actions().cultivate(S, daysN, pid);
      if (r && r.ok && daysN >= 30) {
        const mp = me(S);
        S.flags.lastRetreatBrief = { day: S.day, days: daysN, expGain: Math.round(r.expGain || 0), tuNaGain: Math.round(r.tuNaGain || 0), pillGain: Math.round(r.pillGain || 0), pillsUsed: r.pillsUsed || 0, layer: mp ? mp.layer : 0 };
      }
      ctx.toast(r.msg);
      ctx.afterAdvance && ctx.afterAdvance();
      ctx.refresh();
      if (r && r.ok && (daysN >= 30 || (r.pillsUsed || 0) > 0)) auraFx('retreat');
      return;
    }
    if (fact === 'dismissRetreatBrief') { S.flags.lastRetreatBrief = null; ctx.refresh(); return; }
    if (fact === 'quickAutoPill') {
      S.flags = S.flags || {}; S.flags.cultPillChoice = 'pill_huanglong';
      ctx.toast('已开启「自动辅以黄龙丹」助修：每次闭关按设定自动服丹，真元明账会在结算中写明。');
      refreshDrawer(); return;
    }
    if (fact === 'goCultivateNow') {
      ctx.closeDrawer && ctx.closeDrawer();
      ctx.openDrawer('cultivate', { scope: 'shenshou' });
      ctx.toast('已为你转到药庐修炼面板：缺料时可先静修等绿液，料齐后直接点下方「丹炉炼药」的开炉按钮。');
      return;
    }
    if (fact === 'goHerbSource') {
      const herbName = el.dataset.hid && FRX.Data.Items[el.dataset.hid] ? FRX.Data.Items[el.dataset.hid].name : '药草';
      ctx.closeDrawer && ctx.closeDrawer();
      ctx.openDrawer('farm', { scope: 'shenshou' });
      ctx.toast(`炼丹缺的「${herbName}」可在百草园下种培育——掌握小瓶后用纯滴绿液点一下即可 +100 年药龄！还没种子就去青牛镇回春堂买种子或药材（点左栏「山河舆图」→ 青牛镇）。`);
      return;
    }
    if (fact === 'refine') { const r = Actions().refine(S, el.dataset.rid); ctx.toast(r.msg); if (r && r.ok && ctx.afterAdvance) ctx.afterAdvance(); ctx.refresh(); if (r && r.ok !== false) auraFx('refine'); return; }
    if (fact === 'refineBatch') {
      const r = Actions().refineBatch(S, el.dataset.rid, Number(el.dataset.times || 3));
      S.flags = S.flags || {};
      if (r && r.ok && r.tried > 0) {
        S.flags.refineReport = r.msg;
        ctx.toast('连开 ' + r.tried + ' 炉完毕：成丹 ' + r.successCount + ' 炉、废炉 ' + r.failCount + ' 次，耗时 ' + r.daysSpent + ' 日。');
        auraFx('refine');
        if (ctx.afterAdvance) ctx.afterAdvance();
      } else if (r && r.msg) {
        ctx.toast(r.msg);
      }
      ctx.refresh(); return;
    }
    if (fact === 'clearRefineReport') { if (S.flags) delete S.flags.refineReport; ctx.refresh(); return; }
    if (fact === 'probeNpc') {
      const p = me(S), target = S.people[el.dataset.uid];
      if (!target || target.dead) { ctx.toast('那人已不在眼前了。'); return; }
      if ((p.shenClarity == null ? 100 : p.shenClarity) < 10) { ctx.toast('神思疲惫，凝神不起来——先静心调息或歇一日恢复些神清再探查吧。'); return; }
      p.shenClarity = Math.max(0, (p.shenClarity || 0) - 4);
      const r = FRX.Engine.Laws.probeCultivation(S, p, target);
      S.flags = S.flags || {}; S.flags.probeNotes = S.flags.probeNotes || {};
      S.flags.probeNotes[target.uid] = { day: S.day, text: r.text };
      ctx.toast(r.text); ctx.refresh(); return;
    }
    if (fact === 'takePill') { ctx.toast(Actions().takePill(S, el.dataset.pid).msg); ctx.refresh(); return; }
    if (fact === 'readBook') { ctx.toast(Actions().readBook(S, el.dataset.bid).msg); ctx.refresh(); return; }

    // 店铺
    if (fact === 'buyItem') { ctx.toast(Actions().buy(S, el.dataset.sid, el.dataset.iid).msg); ctx.refresh(); return; }
    if (fact === 'sellIdx') { ctx.toast(Actions().sellInvItem(S, Number(el.dataset.idx)).msg); ctx.refresh(); return; }
    if (fact === 'sunLegacyNotes') {
      const p = me(S), sun = S.people.npc_sun;
      const idx = sun && sun.dead && Array.isArray(sun.inv) ? sun.inv.findIndex(it => it.id === 'book_sun_notes' && (it.count == null ? 1 : it.count) > 0) : -1;
      if (idx < 0 || Sref().countItem(p, 'book_sun_notes') > 0 || (p.alchNotesBonus || 0) >= 0.08) { ctx.toast('这本遗稿已不在此处，或你手中已经有一册了。'); ctx.refresh(); return; }
      const mode = el.dataset.mode || 'silver';
      if (mode === 'favor') {
        const aff = (sun.rel && sun.rel.affinity) || 0;
        if (aff < 40 && (p.pharmacology || 20) < 30) { ctx.toast('与你往日的情分或药理资历还差些火候，铺中不好做主奉还。'); return; }
      } else {
        if ((p.silver || 0) < 20) { ctx.toast('囊中银钱不足 20 两谢仪。'); return; }
        p.silver = +((p.silver || 0) - 20).toFixed(2);
      }
      // 实物原子转移：从死者库存移除 -> 入玩家包 -> 落与生前赠书同一全局唯一旗标，全服仍仅一册
      sun.inv[idx].count = (sun.inv[idx].count == null ? 1 : sun.inv[idx].count) - 1;
      if (sun.inv[idx].count <= 0) sun.inv.splice(idx, 1);
      Sref().addItem(p, 'book_sun_notes', 1);
      S.flags = S.flags || {}; S.flags.bookSunNotesGranted = true;
      const w2 = S.flags.w2 || (S.flags.w2 = {}); if (w2.sunNotesDone == null) w2.sunNotesDone = S.day;
      Sref().addLifeLog(S, p.uid, '孙药师离世后，我回到回春堂从铺中取回了老人未能亲手交出的手批《炮炙札记》——仅此一册，定当好好研读，不负故人一生心血。');
      ctx.toast('你郑重接过了蓝布包——孙药师手批《炮炙札记》已收进行囊（可在「修炼 → 丹药服用与书卷研读」处静心研读）。');
      ctx.refresh(); return;
    }

    // 后山与暗事
    if (fact === 'forage') {
      const repF = Actions().advanceTime(S, 5, 'normal');
      if (!repF.ok || p.dead || S.pendingRebirth || S.stage) { ctx.refresh(); return; }
      const picks = ['herb_sanwu', 'herb_ku', 'herb_huanglong', 'herb_wangyou'];
      const hid = picks[Math.floor(FRX.Engine.rng.rand(S) * picks.length)];
      Sref().addItem(p, hid, 3, { ageYears: +(3 + FRX.Engine.rng.rand(S) * 8).toFixed(1) });
      me(S).hp = Math.max(10, me(S).hp - 5);
      ctx.toast('你在山林里钻了五天，裤腿划破了好几道口子，总算采回三株约 3~11 年药龄的' + FRX.Data.Items[hid].name + '（擦伤气血微损）。');
      ctx.refresh(); return;
    }
    if (fact === 'openDrawerStash') { ctx.openDrawer('stash', { node: p.location }); return; }
    if (fact === 'scoutHan') {
      const hanW = Sref().hanLiWhereabouts(S);
      if (hanW.away) { ctx.toast('韩立早已不在神手谷——他' + hanW.publicText + '，你蹲守三日扑了个空。'); ctx.refresh(); return; }
      const repScout = Actions().advanceTime(S, 3, 'normal');
      if (!repScout.ok || p.dead || S.pendingRebirth || S.stage) { ctx.toast('蹲守途中突生变故，只得先行抽身。'); ctx.refresh(); return; }
      const han = S.people.npc_hanli;
      if (!han.dead && FRX.Engine.rng.chance(S, 0.48)) {
        S.flags.sawHanSecret = true;
        Actions().pushRumorToPlayer(S, '【亲眼所见 · 极度机密】三更时分，你伏在林子里亲眼看见韩立把一只不起眼的小绿瓶凑近药苗，滴下一滴碧光莹莹的水——不过半刻钟，那株草药竟疯长了老大一截！', true, '神手谷后山');
        ctx.toast('你在月光下看得眼珠子差点掉出来：韩立那少年从怀里掏出一只小绿瓶，一滴碧液落进土里，药苗竟疯了似的往上蹿！这个秘密，天下没几个人知道……（已记入你的《听闻录》）');
      } else {
        ctx.toast('你在后山蚊虫堆里蹲了三夜，只看到韩立老老实实浇水除草，没露半点异样。'); 
      }
      ctx.refresh(); return;
    }
    if (fact === 'stealHan') {
      const hanW = Sref().hanLiWhereabouts(S);
      if (hanW.away) { ctx.toast('韩立早已不在神手谷——他' + hanW.publicText + '，药圃已交还门中，无从盗挖。'); ctx.refresh(); return; }
      const han = S.people.npc_hanli;
      const repSteal = Actions().advanceTime(S, 1, 'normal');
      if (!repSteal.ok || p.dead || S.pendingRebirth || S.stage) { ctx.toast('偷药途中突生变故，你只得先抽身作罢。'); ctx.refresh(); return; }
      const caught = FRX.Engine.rng.chance(S, 0.58);
      Sref().addItem(p, 'herb_huanglong', 2, { ageYears: FRX.Engine.rng.int(S, 70, 115) });
      if (caught && !han.dead) {
        han.rel.trust = 0; han.rel.affinity = 0; han.rel.resentment = 100;
        S.stage = null;
        FRX.Stages.Combat.startCombat(S, han.uid, {
          title: '药田撞破 · 韩立的杀人灭口之心', art: 'night', intent: 'kill', chaos: false, safeNode: 'shenshou',
          intro: '你刚把两株肥硕的老参苗挖出土，背后忽然传来一个冰冷得没有起伏的声音：“……手脚倒是快。可惜，你不该动我的药。”韩立不知何时已无声无息站在三丈外的树下，指间一点寒光映着月色——他连问都懒得问你为什么来，出手便是奔着要命去的！'
        });
        ctx.toast('你被韩立当场抓了个正着！他看破了你的贼心，已经把你当成必须除掉的威胁！');
      } else {
        han.rel.trust = Math.max(0, han.rel.trust - 30);
        ctx.toast('你趁着月色摸进药圃偷挖了两株七八十年药龄的老药！天亮后韩立发现药田失窃脸色铁青，但他并不知道是你干的——暂时还没查到你头上，抓紧溜走或炼药吧！');
      }
      ctx.refresh(); return;
    }
    if (fact === 'robHan') {
      if (S.people.npc_hanli.dead) { ctx.toast('韩立已经死了。'); return; }
      const hanWAway = Sref().hanLiWhereabouts(S);
      if (hanWAway.away) { ctx.toast('韩立早已不在神手谷——他' + hanWAway.publicText + '，根本不在此处，无从下手。'); ctx.refresh(); return; }
      const han = S.people.npc_hanli;
      S.stage = null;
      FRX.Stages.Combat.startCombat(S, han.uid, {
        title: '暗夜截杀韩立 · 夺瓶杀机', art: 'night', intent: 'kill', chaos: false, safeNode: 'shenshou',
        intro: '你算准了他独自去后山浇药的时辰，在岔路口暴起发难！韩立瞳孔一缩，脚下却半步不乱，反手已经扣住了袖中暗囊——这少年早就在脑子里推演过无数次被人劫财灭口的局面了！（提示：韩立随身揣着保命的底牌与极强求生欲，想杀他搜走那只神秘小瓶，先掂量自己的斤两！）'
      });
      ctx.closeDrawer(); ctx.refresh(); return;
    }
    if (fact === 'digBottle') { const r = Actions().digBottle(S); ctx.toast(r.msg); ctx.refresh(); return; }
    if (fact === 'findBottle') {
      if (S.world.bottle.ownerUid === p.uid) { ctx.toast('小绿瓶就在你身上呢。'); refreshDrawer(); return; }
      const repFind = Actions().advanceTime(S, 2, 'normal');
      if (!repFind.ok || p.dead || S.pendingRebirth || S.stage) { ctx.toast('寻瓶途中突生变故，只得先行作罢。'); ctx.refresh(); return; }
      const bSpot = S.world.bottle.spot || '';
      if ((S.world.bottle.ownerUid == null || S.world.bottle.ownerUid === 'hidden:earth') && !(bSpot.indexOf('dropped_at:') === 0 && bSpot !== 'dropped_at:shenshou')) {
        ctx.toast('你扒开长满青苔的乱石，那只巴掌大、毫不起眼的青色小瓶正静静躺在泥坑里——小绿瓶又回到了你的手里！');
      } else {
        ctx.toast('你把乱石坡翻了个底朝天也没找到——小绿瓶已经有主人了（在' + (S.people[S.world.bottle.ownerUid] ? S.people[S.world.bottle.ownerUid].name : '他人') + '身上），想拿到它，就得找那活着的主人讨要了。');
      }
      ctx.refresh(); return;
    }

    // 埋物私标
    if (fact === 'digStash') { const r = Actions().digStash(S, el.dataset.sid); ctx.toast(r.msg); ctx.refresh(); return; }
    if (fact === 'openBuryPicker') { ctx.drawerData.buryMode = !ctx.drawerData.buryMode; refreshDrawer(); return; }
    if (fact === 'buryIdx') { const r = Actions().buryItemIntoBox(S, Number(el.dataset.idx), el.dataset.node); ctx.toast(r.msg); ctx.drawerData.buryMode = false; ctx.refresh(); return; }
    if (fact === 'addPrivateMark') {
      const inp = document.getElementById('pm_text');
      const r = Actions().placePrivateMark(S, el.dataset.node, inp ? inp.value : '');
      ctx.toast(r.msg); ctx.refresh(); return;
    }

    // 墨大夫后屋门与遗物的特殊逻辑
    if (fact === 'enterMoWorm') { ctx.closeDrawer(); Stages().MoClash.enterMoWorm(S); ctx.refresh(); return; }
    if (fact === 'enterMoAntidote') { ctx.closeDrawer(); Stages().MoClash.enterMoAntidote(S); ctx.refresh(); return; }
    if (fact === 'openNpcDialogue') { ctx.closeDrawer(); Stages().LifeNpc.openDialogue(S, el.dataset.uid); ctx.refresh(); return; }
    if (fact === 'nightSnoopMo') {
      const pSteal = 0.34 + me(S).layer * 0.08;
      if (FRX.Engine.rng.chance(S, pSteal)) {
        const m = S.people.npc_mo;
        const jy = Sref().removeItem(m, 'pill_jieyao', 1);
        if (jy) Sref().addItem(p, 'pill_jieyao', 1);
        const gotBook = !S.flags.snoopedBook && Sref().countItem(p, 'book_mo_notes') === 0;
        if (gotBook) { Sref().addItem(p, 'book_mo_notes', 1); S.flags.snoopedBook = true; }
        if (!S.flags.snoopedTal) { Sref().addItem(p, 'talisman_dingshen', 1); S.flags.snoopedTal = true; }
        ctx.toast(gotBook ? '你在他枕头夹层里摸到了一只银瓶（倒出一粒辛腥药丸——药力邪门，是否虫丸的解药还要你自己判断！）和一册医方残卷！趁还没人发现赶紧溜了出来。' : '你摸进他屋里，只在一本旧账册夹层里找到一只小银瓶（倒出一粒辛腥药丸），医方残卷此前已经到手，不再多拿。趁没人发现赶紧溜了出来。');
      } else {
        Stages().MoClash.enterMoWorm(S);
        if (S.stage && S.stage.log) S.stage.log.unshift('你刚摸到多宝架前，油灯“啪”地一声被人点亮！墨大夫披衣站在屏风后，一双鹰眼直勾勾钉在你身上：“深更半夜，你不在药田睡觉，跑老夫屋里找什么？……罢了，既然来了，就先把这杯茶喝了吧。”');
      }
      ctx.closeDrawer(); ctx.refresh(); return;
    }
    if (fact === 'searchDeadMo') {
      if (S.world.moLootedByOther) { ctx.toast('床底暗格早已翻空了，只剩些朽木屑和灰土。'); refreshDrawer(); return; }
      const m = S.people.npc_mo;
      const silverGain = Math.round(m.silver); p.silver = +(p.silver + silverGain).toFixed(1); m.silver = 0;
      m.inv.slice().forEach(it => {
        if ((it.count || 1) <= 0) return;
        const extraMeta = {};
        if (it.ageYears) extraMeta.ageYears = it.ageYears;
        if (it.energyPool != null) extraMeta.energyPool = it.energyPool;
        if (it.batch) extraMeta.batch = it.batch;
        if (it.sealed != null) extraMeta.sealed = it.sealed;
        Sref().addItem(p, it.id, it.count || 1, Object.keys(extraMeta).length ? extraMeta : undefined);
      });
      m.inv = [];
      if (Sref().countItem(p, 'token_mo_letter') === 0) Sref().addItem(p, 'token_mo_letter', 1);
      if (Sref().countItem(p, 'book_mo_notes') === 0) { Sref().addItem(p, 'book_mo_notes', 1); S.flags.snoopedBook = true; }
      if (!S.flags.moLootTal) { Sref().addItem(p, 'talisman_dingshen', 1); S.flags.moLootTal = true; }
      // 曲魂全场仅此一具：若韩立或其他修士已持魂印躯壳则不强抢（对应“玩家未持时韩立可于第30天领走”正典）
      const holderExists = Object.keys(S.people).some(uid => S.people[uid] && S.people[uid].hasQuHun);
      if (!holderExists) { p.hasQuHun = true; m.hasQuHunCorpse = false; }
      S.world.moLootedByOther = true;
      ctx.toast('你在床底暗格里翻出了 ' + silverGain + ' 两银子、墨居仁私印、医方残卷，以及一封写给嘉元城严氏的未寄家书！（已收入行藏，可在「功法术艺/书信」中拆开细读——快去行囊里拆开这封信！）');
      ctx.refresh(); return;
    }

    // 议事正殿
    if (fact === 'hallChore') {
      const hLeft = Math.max(0, 12 - (S.day - (S.flags.hallChoreLast != null ? S.flags.hallChoreLast : -99)));
      if (hLeft > 0) { ctx.toast('门内这批杂役刚做完，还需 ' + hLeft + ' 日才有新活派下来，可先照看药田或去差事榜。'); return; }
      Actions().advanceTime(S, 3, 'normal');
      S.flags.hallChoreLast = S.day;
      if (!p.dead) { p.silver = +(p.silver + 9).toFixed(1); ctx.toast('你在七玄门杂役房忙活了三天，扛了几十包米粮，领到了 9 两辛苦钱。'); }
      ctx.refresh(); return;
    }
    if (fact === 'hallAskWar') {
      FRX.Engine.Actions.pushRumorToPlayer(S, '七玄门执事说：野狼帮近来在南部招兵买马，背后似有大人物出钱出粮，迟早要对七玄门动手。', true, '七玄门');
      FRX.Engine.Actions.pushRumorToPlayer(S, '有老长老提起：“早年间听仙师说过，越国修仙门派共七家，若想拜进去，手里要有块雕云纹的古木升仙令，或者去升仙大会搏命。”', true, '七玄门');
      Clock().advanceDays(S, 1, {});
      ctx.toast('执事跟你说了不少门中机密与仙门掌故，真真假假已收进《听闻录》。');
      ctx.refresh(); return;
    }
    if (fact === 'offerShenxianLing') {
      // 仙门验令：需等待数月仙使前来（考验时间轴）
      if (S.flags.shenxianOffered) { ctx.toast('七玄门早已飞鸽传书上禀仙门，使者正在从越国腹地赶来，静心等待便是。'); return; }
      S.flags.shenxianOffered = true;
      S.world.shenxianLing.handedToSect = true;
      Actions().advanceTime(S, 75, 'normal');
      if (!p.dead) {
        S.flags.shenxianImmortalArrived = true;
        S.flags.shenxianClearedForAscend = true;
        ctx.toast('第七十五日的清晨，七玄门外忽然祥云缭绕、一柄青色巨剑破空而降！黄枫谷执事仙师踏剑而来，验过升仙令后点了点头：“令是真的。随本座去殿前测灵碑前验一验根骨，也好录入门籍。”（上方已亮起「赴仙门测灵 · 结卷」按钮！）');
      }
      ctx.refresh(); return;
    }
  };

  // ==================== S1 动作事实分发（价格与资格全部由 S1 领域层常量/账本复核） ====================
  function finishS1Result(S, r, ctx, opts) {
    opts = opts || {};
    try { FRX.Engine.CanonTrack.S1.syncLuState(S); } catch (e) {}
    if (r && r.ok && r.days > 0 && !r.combat) {
      try { FRX.Engine.Clock.advanceDays(S, r.days, {}); } catch (e) {}
      try { FRX.Engine.CanonTrack.S1.cleanupTempQingwen(S); } catch (e) {}
    }
    if (ctx.toast && r && r.msg) ctx.toast(r.msg);
    if (r && r.combat) {
      if (ctx.closeDrawer) ctx.closeDrawer();
    } else if (opts.openAfter && ctx.openDrawer) {
      ctx.openDrawer(opts.openAfter[0], opts.openAfter[1]);
    }
    if (ctx.refresh) ctx.refresh();
    if (!(r && r.combat) && !(opts.openAfter && ctx.openDrawer)) {
      if (ctx.refreshDrawer) ctx.refreshDrawer();
    }
  }

  function handleS1Fact(S, fact, el, ctx) {
    const S1 = FRX.Engine.CanonTrack.S1;
    const ds = (el && el.dataset) || {};
    const p = me(S);
    let r = null;
    switch (fact) {
      case 's1BuyTN': r = S1.buyTN(S, ds.id, Number(ds.qty || 1)); break;
      case 's1BuyBundle': r = S1.buyTNBundle(S, ds.id); break;
      case 's1BuyLiebu': r = S1.buyLiebu(S); break;
      case 's1VerifyLiebu': r = S1.verifyLiebu(S); break;
      case 's1WrapLiebu': r = S1.toggleLiebuWrap(S); break;
      case 's1StToAg': r = S1.exchangeStoneToSilver(S, Number(ds.n || 1)); break;
      case 's1AgToSt': r = S1.exchangeSilverToStone(S, Number(ds.n || 1)); break;
      case 's1SellHerb': r = S1.sellHerbForStone(S, Number(ds.idx)); break;
      case 's1BuyWB': r = S1.buyWB(S, ds.id, 1); break;
      case 's1TradeJin': r = S1.tradeJinguangzhuan(S); break;
      case 's1Tea':
        r = S1.teaAction(S, ds.kind);
        if (r && r.combat) r.days = 0; // 斗法阶段自行推日，不在战前多推 3 天
        break;
      case 's1Fair': r = S1.fairAction(S, ds.kind); break;
      case 's1JoinFair':
        r = S1.joinSect(S, { channel: 'fair' });
        finishS1Result(S, r, ctx, r && r.ok ? { openAfter: ['sectLife', { tab: 'overview' }] } : {});
        return;
      case 's1Quota': r = S1.quotaChoice(S, ds.mode); break;
      case 's1ClaimTail': r = S1.claimYeTail(S); break;
      case 's1ClaimQuota': r = S1.claimQuota(S); break;
      case 's1Duty': r = S1.sectDutyAction(S, ds.kind); break;
      case 's1MeritToStone': r = S1.meritToStone(S); break;
      case 's1Yuelu': r = S1.yueluAction(S, ds.kind); if (r && r.ok && ds.kind === 'borrow_fire' && S.flags && S.flags.sectCourse) S.flags.sectCourse.marks.difuRented = true; break;
      case 's1BaiyaoApply':
        r = S1.takeBaiyaoDuty(S);
        finishS1Result(S, r, ctx, r && r.ok ? { openAfter: ['farm', { scope: 'baiyao' }] } : {});
        return;
      case 's1BaiyaoOpen':
        if (ctx.openDrawer) ctx.openDrawer('farm', { scope: 'baiyao' });
        if (ctx.refreshDrawer) ctx.refreshDrawer();
        return;
      case 's1TalkHan':
        if (p.location !== 'huangfeng') { if (ctx.toast) ctx.toast('要到黄枫谷里才能寻见同门韩立。'); return; }
        try { Stages().LifeNpc.openDialogue(S, 'npc_hanli'); } catch (e) {}
        if (ctx.refresh) ctx.refresh();
        return;
      case 's1LuMode':
        r = S1.luChoose(S, ds.mode || 'watch');
        break;
      case 's1LuAftermath':
        r = S1.luAftermath(S, ds.mode);
        break;
      default:
        if (ctx.toast) ctx.toast('这处规矩眼下还没谱。');
        return;
    }
    finishS1Result(S, r, ctx);
    // 升仙令引荐成功后，关闭小会抽屉，让玩家直接点页面右上方已亮起的金印「仙门测灵 · 入派或结卷」按钮
    if (fact === 's1Fair' && ds.kind === 'token_open' && r && r.ok) {
      if (ctx.closeDrawer) ctx.closeDrawer();
      if (ctx.toast) ctx.toast('引荐已通！请点击右上方金印按钮「仙门测灵 · 入派或结卷」完成测灵并选择入谷。');
      if (ctx.refresh) ctx.refresh();
    }
  }

  // ==================== S2 血色禁地与筑基立道 UI（只复用 sectLife 底部抽屉页签与原生斗法舞台） ====================
  function s2BatchChineseCount(p) {
    const z = p.zhujiLedger || {};
    const pick = k => (z[k] && z[k].got != null ? z[k].got : 0) - (z[k] && z[k].used != null ? z[k].used : 0);
    return { sect: Math.max(0, pick('sect_grant')), self: Math.max(0, pick('self_refined')), loot: Math.max(0, pick('loot_lu')), bag: Sref().countItem(p, 'pill_zhuji') };
  }

  function bloodForgeCardHtml(S) {
    const p = me(S);
    const S2 = FRX.Engine.CanonTrack.S2;
    const u = Sref().countItem(p, 'herb_yusui'), z = Sref().countItem(p, 'herb_zihou'), t = Sref().countItem(p, 'herb_tianling');
    const fireN = p._difuFireCharges || 0;
    const ready = u >= 2 && z >= 2 && t >= 1 && fireN >= 1;
    return `<div class="card" style="padding:12px 14px;margin-top:12px;margin-bottom:10px;border:1.5px solid #b89b62;background:#fbf6e9;">
      <b style="font-size:14.5px;color:#5c4517;">以禁地主药开炉 · 自炼筑基丹（专用小炉秘法）</b>
      <p style="margin:6px 0;font-size:12.5px;line-height:1.8;color:#4d463c;">岳麓殿藏经深处另有一套不写入寻常公开丹方栏的私炉配法：以禁地采回的<b>玉髓芝 2 株、紫猴花 2 株、天灵果 1 颗</b>作三味主药配齐辅药，借精纯地肺之火连烧十日开炉，可成筑基丹 <b>3～4 粒</b>，记为「自炼成丹」。此法只耗你自己行囊里的实物药材，绝不会动宗门或他人库房半分储备。</p>
      <div style="font-size:12.5px;margin:6px 0;color:#3d362c;">你行囊现有：玉髓芝 <b>${u}</b>/2 · 紫猴花 <b>${z}</b>/2 · 天灵果 <b>${t}</b>/1 ｜ 地肺之火余量：<b>${fireN}</b> 炉</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button class="btn-sm zhu" data-fact="s2Forge">借地火开炉炼筑基丹（10 日 · 3～4 粒）</button>
        ${fireN < 1 ? '<button class="btn-sm" data-fact="s1Yuelu" data-kind="borrow_fire">先去上方租用地火室</button>' : ''}
      </div>
      <div style="margin-top:6px;font-size:12px;color:#6e6253;">${ready ? '主药与地火皆已齐备，可以开炉。' : '主药不足时，须先闯血色禁地采回并在出禁清点时把主药留在自己手里。冲筑基时请前往修炼面板的「筑基冲关」静室闭关。'}</div>
    </div>`;
  }

  function bloodTrialTabHtml(S) {
    const p = me(S);
    const E = esc;
    const CT = FRX.Engine.CanonTrack;
    const S2 = CT.S2;
    const s2 = S2.ensureS2(S);
    S2.syncTrial(S);
    const w = S2.windowInfo(S);
    const stone = Math.round((p.spiritStone || 0) * 100) / 100;
    const pillC = s2BatchChineseCount(p);
    const herbNow = k => Sref().countItem(p, S2.HERB_ITEMS[k]);
    const plotsLeftTotal = hk => Object.values(s2.plots).reduce((sum, o) => sum + (o[hk] || 0), 0);
    const isHere = p.location === 'huangfeng';
    const cName = { sect_direct: '门内正额名额', sect_sub: '门内贡献候补', rogue_sub: '散修外姓替补引荐' }[s2.regType] || '';

    let head = `<div class="card" style="margin-bottom:10px;padding:12px 14px;background:#fbf2ee;border:1px solid #dcc0b3;">
      <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;font-size:14px;">
        <b style="color:#6b2d1e;">血色禁地 · 封门前最后一届的古禁生死场</b>
        <span style="font-size:12.5px;">囊中灵石 <b style="color:#8b5a1b;">${stone}</b> 块 · 背包筑基丹共 <b>${pillC.bag}</b> 粒</span>
      </div>
      <p style="margin:5px 0 0;font-size:12.5px;line-height:1.7;color:#6b2d1e;"><b>只准炼气期修士踏入</b>（筑基强闯必遭古禁反噬） · 入禁后<b>五日内出口封闭</b> · <b>在里面死了就是真的死了</b></p>
      <p style="margin:5px 0 0;font-size:12.5px;line-height:1.75;color:#7a2c1e;background:#fdf6ef;border:1px solid #e3c6ad;border-radius:5px;padding:6px 9px;"><b>本届闭禁后封门六十年！</b>古禁虽每五年衰弱一次，但本届五日试炼结束后，七派将封禁古地恢复灵气六十年——错过本届者此后一生基本再无缘踏入。门内正额名额须炼气十层方稳（十层以下走贡献候补可能被顶）。</p>
      <div style="margin-top:4px;font-size:12px;color:#7a4b35;">三味主药古圃余量（采一份少一份、绝不刷新）：玉髓芝 <b>${plotsLeftTotal('yusui')}</b> · 紫猴花 <b>${plotsLeftTotal('zihou')}</b> · 天灵果 <b>${plotsLeftTotal('tianling')}</b> <span style="color:#9a8a7c;">（初始 12 / 10 / 8 份）</span></div>
      <details style="margin-top:4px;font-size:12px;color:#5d4c42;"><summary style="cursor:pointer;color:#8a5a3b;">查看禁地规矩详情</summary><p style="margin:4px 0 0;line-height:1.75;">越国七派共守的上古秘境，古禁每五年衰弱五日，但本届闭禁之后将封门六十年恢复灵气（详情见上方告示）。入禁后任何师长都救不了你；五日期满光幕重开，幸存者自会被送出。禁地里妖兽、劫杀同门与人心贪婪无处不在，世界时钟与人间规矩自会料理你的身后事，绝不会原地白送你一条命。</p></details>
    </div>`;

    if (s2.inTrial) {
      const dayNow = Math.min(5, Math.floor((120 - s2.hoursLeft) / 24) + 1);
      const z = S2.ZONES[s2.zone];
      const hpPct = Math.round((p.hp || 0) / (p.maxHp || 100) * 100);
      head += `<div class="card" style="margin-bottom:10px;padding:11px 13px;border:1.5px solid #9b4a36;background:#fff8f4;">
        <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;font-size:13.5px;">
          <b>禁地第 ${dayNow} 日 · 尚余约 ${Math.round(s2.hoursLeft)} 个时辰出口开启</b>
          <span>气血 <b style="color:${hpPct < 40 ? '#b3261e' : '#2f5d50'};">${Math.round(p.hp || 0)}/${p.maxHp || 100}</b> · 真元 ${Math.round(p.mp || 0)}/${p.maxMp || 60}</span>
        </div>
        ${hpPct < 40 ? '<div style="margin-top:6px;font-size:12.5px;color:#b3261e;font-weight:700;">【重伤警告】你气血已不足四成！继续硬拼极可能死在里面——建议立刻蛰伏回气，或撤回外围林缘苟到出口开启。</div>' : ''}
        ${s2.trialNote ? `<div style="margin-top:8px;padding:8px 10px;background:#fffdf9;border-left:3px solid #9b4a36;font-size:12.5px;line-height:1.8;">${E(s2.trialNote)}</div>` : ''}
        <style>.s2zgrid{display:flex;flex-wrap:wrap;gap:6px;}.s2zgrid button{flex:1 1 110px;min-width:0;white-space:nowrap;padding:5px 6px;font-size:12px;text-align:center;box-sizing:border-box;}@media(max-width:600px){.s2zgrid button{flex:1 1 calc(33.333% - 6px);max-width:calc(33.333% - 2px);padding:5px 2px;font-size:11.5px;}}</style>
        <div class="s2zgrid" style="margin-top:8px;">
          ${S2.ZONES.map((zn, i) => {
            const cur = i === s2.zone;
            const canWalk = !cur && (Math.abs(i - s2.zone) === 1 || (i === 0 && s2.zone > 1));
            return `<button class="btn-sm ${cur ? 'zhu' : ''}" data-fact="s2Move" data-zone="${i}" ${canWalk || cur ? '' : 'disabled'} title="${cur ? '当前所在区域' : canWalk ? '前往该区域' : '需经相邻区域前往，或直接撤回外围'}">${E(zn.name)}${cur ? '·当前' : ''}</button>`;
          }).join('')}
        </div>
        <div style="margin-top:5px;font-size:11.5px;color:#6e6253;">区域推进：相邻林地间穿行约耗 6 个时辰；从深处直接撤回外围潜伏耗时更长。进入第三区及更深地带，途中约有一到两成概率撞上劫杀的游散修士。</div>
      </div>`;

      // 各区域特殊遭遇
      if (s2.zone === 1 && !s2.nangongDone) {
        head += `<div class="card" style="margin-bottom:10px;padding:12px 14px;border:1.5px solid #8fa8b8;background:#f3f8fb;">
          <b style="color:#244b63;">乌龙潭深处 · 水雾里那一道白影</b>
          <p style="margin:6px 0;font-size:12.5px;line-height:1.8;">潭畔寒雾散开一线，露出一个白衣胜雪、容颜清绝的女子。她周身气息看似与你同在炼气范畴，却又深不见底——你是修仙的人，本能地感到一股令人膝盖发软的威压！她是掩月宗的前辈（南宫婉以秘法压制修为入禁取秘宝，绝非寻常炼气弟子能撼动），正专注望着潭心宝光。潭边偏角倒生着一株成色上佳的紫猴花。</p>
          <div style="font-size:12px;color:#8b3a2b;margin-bottom:6px;">风险提示：她抬一根手指就能让你重伤！亲近她、偷袭她、想杀她夺宝都是痴人说梦；唯一真正的选择是要不要冒死在她眼皮底下偷一点残羹。</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn-sm zhu" data-fact="s2Nangong" data-mode="retreat">屏息敛气、低头恭退（稳妥活命 · 4 时辰）</button>
            <button class="btn-sm" data-fact="s2Nangong" data-mode="steal">冒死偷采潭畔紫猴花（极险！基础仅约一成半机会得手且必挨一记惩戒，多半遭丝线法宝重创濒死）</button>
          </div>
        </div>`;
      }
      if (s2.zone === 2 && !s2.fengyueDone) {
        const hasThunder = Sref().countItem(p, 'item_tianleizi');
        head += `<div class="card" style="margin-bottom:10px;padding:12px 14px;border:1.5px solid #b58b3a;background:#fdf8ea;">
          <b style="color:#5c4517;">黄雀密林 · 封岳的伏杀套娃局</b>
          <p style="margin:6px 0;font-size:12.5px;line-height:1.8;">你在暗处看得真切：前头几名炼气弟子刚分完一包灵药，四周古木后便站出七八个身影——为首一个锦衣修士脚踏妖兽皮乌靴，手托一面符宝法器，正是近来凶名在外的天阙堡弟子<b>封岳</b>（炼气十二层）！他刚带人劫杀了别人，却不知另有一队人马也盯上了他的腰包。封岳这人生性狡诈狠戾，一身法器符箓犀利难缠。</p>
          <div style="padding:8px 10px;background:#fffdf8;border:1px dashed #cbb17d;font-size:12px;line-height:1.75;color:#5b4930;margin-bottom:8px;">
            <b>铁律：你怎么杀一个人，决定了他死后给你留下什么。</b><br/>
            · 若用<b>天雷子</b>这等毁灭雷火杀招：出手便分生死，可他腰间储物袋、灵石丹瓶法器全会在雷火里化为灰烬！最后只剩他贴身穿的不惧火乌靴，以及主人死后恢复成符箓形态的符宝。<br/>
            · 若用<b>飞剑符箓精准截杀</b>：他的储物袋、灵石法器完好可搜——只要你能赢，并且打赢后肯耐下性子仔细搜他的内衬暗袋！
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn-sm" data-fact="s2Fengyue" data-mode="avoid">黄雀不相争 · 远观后悄然绕路（零风险 · 6 时辰）</button>
            <button class="btn-sm zhu" data-fact="s2Fengyue" data-mode="precise">祭法器精准截杀封岳（开启生死斗法 · 保全他的储物袋）</button>
            ${hasThunder > 0 ? `<button class="btn-sm" data-fact="s2Fengyue" data-mode="thunder">掷天雷子轰杀（有 ${hasThunder} 颗 · 约九成二当场轰成灰，储物袋全毁只捡乌靴与符宝）</button>` : '<button class="btn-sm" disabled title="须提前备好天雷子实物">掷天雷子轰杀（行囊无天雷子·须入禁前私下购得）</button>'}
          </div>
        </div>`;
      }
      if (s2.zone === 3 && s2.lieyangStep === 0) {
        head += `<div class="card" style="margin-bottom:10px;padding:12px 14px;border:1.5px solid #9eb88f;background:#f7fbf3;">
          <b style="color:#35552a;">烈阳花圃 · 赤脚武痴逼人</b>
          <p style="margin:6px 0;font-size:12.5px;line-height:1.8;">一片火红如霞的烈阳花旁，一个光着脚、背着阔剑的巨剑门炼气十二层武痴正堵着一名青衫女修索要灵药——那女修正是太南小会卖你金竺笔的<b>菡云芝</b>！她花容失色地护着药篓连连后退，眼看对方就要动手硬抢。</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn-sm zhu" data-fact="s2Lieyang" data-mode="fight">挺身而出护住她，截杀武痴（炼气 12 层强敌 · 生死斗）</button>
            <button class="btn-sm" data-fact="s2Lieyang" data-mode="leave">实力不足多一事不如少一事 · 抽身离去</button>
          </div>
        </div>`;
      }
      if (s2.zone === 3 && s2.lieyangStep === 2) {
        const hasWc = Sref().countItem(p, 'item_wangchen');
        head += `<div class="card" style="margin-bottom:10px;padding:12px 14px;border:1.5px solid #b58b3a;background:#fffaf0;">
          <b style="color:#5c4517;">武痴已死 · 菡云芝眼睁睁看着你</b>
          <p style="margin:6px 0;font-size:12.5px;line-height:1.8;">赤脚武痴倒在了血泊里。他的随身行装里若有一页非同寻常的<b>银色书页</b>，只有你刚刚仔细搜检过他的遗物才会落入你的囊中。此刻菡云芝就站在几步外，又感激又敬畏地看着你——你杀巨剑门弟子、展露实力的底细，她全看在了眼里。放她走，还是让她忘掉这半日？</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn-sm zhu" data-fact="s2LieyangAfter" data-mode="friend">坦诚结交、请她守秘不抹忆（结下人情 · 她赠烈阳花 1 株，日后极小有走漏风声之险）</button>
            ${hasWc > 0
              ? '<button class="btn-sm" data-fact="s2LieyangAfter" data-mode="erase">施无忧针法并喂服忘尘丹（耗行囊中针药包 1 份 · 她只忘掉这半日 · 另得烈阳花 1 株）</button>'
              : '<button class="btn-sm" data-fact="s2LieyangAfter" data-mode="erase">尝试施针喂忘尘药（需行囊真实备有「无忧针与忘尘丹」——你眼下没有，点了也不会凭空变出来）</button>'}
          </div>
        </div>`;
      }
      if (s2.zone === 4) {
        head += `<div class="card" style="margin-bottom:10px;padding:12px 14px;border:1.5px solid #a9946a;background:#fbf8ef;">
          <b style="color:#54421f;">石殿秘藏 · 墨蛟镇守之地</b>
          <p style="margin:6px 0;font-size:12.5px;line-height:1.8;">石殿深处灵泉汩汩，殿门与库房里残留着上古禁制灵纹。传闻这一脉秘地藏有前古修士遗下的丹瓶灵石，只是殿门前盘着一条凶名赫赫的墨蛟（炼气十三层巅峰异种，极难对付）。</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${!s2.mojiaoDone ? '<button class="btn-sm zhu" data-fact="s2Mojiao" data-mode="fight">强攻镇殿墨蛟（生死斗 · 高危，胜后开启秘藏）</button>' : '<span style="font-size:12.5px;color:#2f5d50;">墨蛟已伏诛，秘藏外库向你敞开。</span>'}
            ${s2.mojiaoDone && !s2.mojiaoLootDone ? '<button class="btn-sm zhu" data-fact="s2Mojiao" data-mode="treasure">清点搬取秘藏灵石丹药（一次性 · 4 时辰）</button>' : ''}
            ${s2.mojiaoDone && !s2.poolDone ? '<button class="btn-sm" data-fact="s2Mojiao" data-mode="pool">探查殿后古泉禁制异动（未知仙缘 · 6 时辰 · 只此一回）</button>' : ''}
          </div>
        </div>`;
      }

      head += `<div class="card" style="margin-bottom:10px;padding:12px 14px;border:1px solid #d5c7a7;background:#fffdf8;">
        <b style="font-size:14px;">${E(z.name)} · 眼前光景</b>
        <p style="margin:5px 0 8px;font-size:12.5px;line-height:1.8;color:#4d463c;">${E(z.desc)}</p>
        ${['yusui', 'zihou', 'tianling'].map(hk => {
          const info = S2.plotInfo(S, s2.zone, hk);
          if (!info.stock && !info.cleared) return '';
          if (!info.stock && info.cleared) return `<div style="font-size:12px;color:#8c8273;margin:4px 0;">${info.name}古圃：已被你或旁人采空（余 0 份）。</div>`;
          const wrapB = CT.S1.concealmentLevel(S) > 0;
          const pSneak = Math.min(86, Math.round((0.38 + (p.layer || 1) * 0.02 + (wrapB ? 0.22 : 0)) * 100));
          const hasArt = Sref().countItem(p, 'item_feijian') > 0;
          const pScare = Math.max(18, Math.min(78, Math.round((0.34 + ((p.layer || 1) - info.guard.layer) * 0.07 + (hasArt ? 0.15 : 0)) * 100)));
          if (info.cleared) {
            return `<div style="padding:8px 10px;margin-bottom:6px;border:1px solid #cfe0d5;background:#f6fbf7;border-radius:5px;">
              <div style="font-size:13px;"><b>${info.name}古圃</b> · 余 <b>${info.stock}</b> 份 · 守卫已除，无人争抢</div>
              <button class="btn-sm zhu" style="margin-top:5px;" data-fact="s2Harvest" data-herb="${hk}" data-mode="direct">安心采一份（6 时辰）</button>
            </div>`;
          }
          return `<div style="padding:9px 10px;margin-bottom:6px;border:1px solid #e4d5c5;background:#fffaf5;border-radius:5px;">
            <div style="font-size:13px;"><b>${info.name}古圃</b> · 余 <b style="color:#8b5a1b;">${info.stock}</b> 份 · 有守卫：<b>${E(info.guard.name)}</b>（炼气 ${info.guard.layer} 层）</div>
            <div style="font-size:11.5px;color:#6e6253;margin:3px 0 6px;">${E(info.guard.desc)}——你可以硬打、吓退或偷采，三条路风险各不相同：</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button class="btn-sm" data-fact="s2Harvest" data-herb="${hk}" data-mode="fight">硬打守卫（生死斗 · 赢后古圃敞开采）</button>
              <button class="btn-sm" data-fact="s2Harvest" data-herb="${hk}" data-mode="scare">法器威慑逼退（约 ${pScare}% · 4 时辰 · 成则顺手得 1 份，败则激怒它带伤开打）</button>
              <button class="btn-sm" data-fact="s2Harvest" data-herb="${hk}" data-mode="sneak">隐匿潜采（约 ${pSneak}%${wrapB ? '·含破布加成' : ''} · 6 时辰 · 败则受伤或暴露开打）</button>
            </div>
          </div>`;
        }).join('')}
      </div>`;

      head += `<div class="card" style="margin-bottom:10px;padding:12px 14px;border:1px solid #c6d8ce;background:#f4faf6;">
        <b style="color:#23423b;">敛息蛰伏与苟活之道</b>
        <p style="margin:5px 0 8px;font-size:12px;color:#4d463c;line-height:1.75;">打不过就苟，不丢人。在外围林缘敛息藏好，安安稳稳熬过五日一样能活着出去（只是带走多少灵药全看你前面敢不敢伸手）。若行囊里备了养精丹等伤药，也可点左侧「行藏 · 背包」随时服药自救。</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn-sm" data-fact="s2HideRest">原地蛰伏 1 日回气（回血约三成、回真元；外围安稳，深处小概率被流斗波及）</button>
          <button class="btn-sm zhu" data-fact="s2RestExit">藏进外围石窟一直熬到第五日出口重开（立刻安全出禁）</button>
        </div>
      </div>`;
      return head;
    }

    // 非禁地中状态：报名、筹备、清点、大功与师门
    if (!isHere) head += `<div class="pill-tag-lack" style="display:inline-block;margin-bottom:8px;">此处为黄枫谷入禁报名与执事清点面板——办理报名、领牌入禁与出禁交接须人在黄枫谷。</div>`;

    if (w.open || (!s2.exited && !s2.inTrial)) {
      head += `<div class="card" style="margin-bottom:10px;padding:12px 14px;border:1px solid #d6c7a0;background:#fcf8ef;">
        <b style="color:#5c4517;">入禁报名与名额门路</b>
        <p style="margin:6px 0;font-size:12.5px;line-height:1.8;color:#4d463c;">${E(w.label)}</p>
        ${p.realm !== '炼气' ? `<div style="font-size:12.5px;color:#a63a2b;font-weight:700;margin:4px 0;">你的修为当前为「${E(p.realm)}${p.realm === '炼气' ? ' ' + p.layer + ' 层' : ''}」——古禁只放炼气期修士进入，其他境界一律在古禁排斥之列！</div>` : `<div style="font-size:12.5px;color:#2f5d50;margin:4px 0;">你的境界：炼气 ${p.layer} 层（符合古禁只容炼气期的门槛）。</div>`}
        ${s2.registered
          ? `<div style="margin-top:8px;padding:9px 11px;background:#fffdf8;border:1px solid #d9c69b;border-radius:5px;">
              <div style="font-size:13px;">已报名门路：<b>${E(cName)}</b> · 报名于 ${FRX.Engine.State.formatDay(s2.regDay)}</div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
                <button class="btn-sm zhu" data-fact="s2EnterNow">凭令/引荐帖踏入禁地（开启五日生死历练）</button>
                <button class="btn-sm" data-fact="s2CancelReg">撤回报名，本届不去了</button>
              </div>
            </div>`
          : `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(235px,1fr));gap:8px;margin-top:8px;">
              <div style="padding:10px;border:1px solid #e3d5b2;background:#fffdf8;border-radius:5px;">
                <b style="font-size:13px;">门路一 · 门内正额直领</b>
                <p style="font-size:12px;color:#665e52;margin:4px 0 7px;line-height:1.65;">黄枫谷在册弟子，修为达炼气十层以上，执事核过玉册免费直接给入禁令牌，无被顶包之险。</p>
                <button class="btn-sm zhu" data-fact="s2Reg" data-kind="sect_direct">报领本门正额令牌</button>
              </div>
              <div style="padding:10px;border:1px solid #e3d5b2;background:#fffdf8;border-radius:5px;">
                <b style="font-size:13px;">门路二 · 贡献争取替补</b>
                <p style="font-size:12px;color:#665e52;margin:4px 0 7px;line-height:1.65;">黄枫谷炼气十层以下弟子：花 15 点宗门贡献打点执事房争取替补名位。正式入禁集结时约有一成半概率被临时加塞挤掉（挤掉退回 8 点贡献）。</p>
                <button class="btn-sm" data-fact="s2Reg" data-kind="sect_sub">花 15 贡献争取替补</button>
              </div>
              <div style="padding:10px;border:1px solid #e3d5b2;background:#fffdf8;border-radius:5px;">
                <b style="font-size:13px;">门路三 · 散修灵石买引荐</b>
                <p style="font-size:12px;color:#665e52;margin:4px 0 7px;line-height:1.65;">非本门玉册散修：花 60 块灵石托外姓执事弟子弄引荐帖。入禁山口若遇有来头的人临时塞自己人，<b>约两成概率被顶掉名额，且只肯退你 40 块灵石</b>。</p>
                <button class="btn-sm" data-fact="s2Reg" data-kind="rogue_sub">花 60 灵石买外姓引荐帖</button>
              </div>
            </div>`}
      </div>`;

      if (w.open || S.day < FRX.Engine.CanonTrack.S2.T_BLOOD_CLOSE) {
        head += `<div class="card" style="margin-bottom:10px;padding:12px 14px;border:1px solid #cfc4ac;background:#f8f5ee;">
          <b style="color:#3f392f;">入禁前私下易货门路（筹备底牌，量力而行）</b>
          <p style="margin:5px 0;font-size:12px;color:#5b544a;line-height:1.7;">一些来路精明的行商和游方医修知道你要去闯禁地，私下备了点压箱底的东西。买不买随你，进了禁地可没人再卖给你。</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn-sm" data-fact="s2PrepBuy" data-id="item_tianleizi">私下购 1 颗天雷子（45 灵石 · 此渠道限购 2 颗，已购 ${s2.thunderBought}）</button>
            <button class="btn-sm" data-fact="s2PrepBuy" data-id="item_wangchen">私下购 1 份无忧针与忘尘丹（8 灵石 · 限购 2 份，已购 ${s2.wangchenBought}）</button>
          </div>
        </div>`;
      }
    }

    // 出禁清点卡
    if (s2.exited) {
      const u = herbNow('yusui'), z = herbNow('zihou'), t = herbNow('tianling');
      head += `<div class="card" style="margin-bottom:10px;padding:12px 14px;border:1.5px solid #b58b3a;background:#fcf8eb;">
        <b style="color:#5c4517;">执事殿出禁清点 · 活着回来的奖赏</b>
        <p style="margin:5px 0;font-size:12.5px;line-height:1.8;">禁地山口外搭起了黄枫谷的青色帐篷，执事长老坐镇清点弟子收获。你行囊里现在共有三味主药：<b>玉髓芝 ${u} 株、紫猴花 ${z} 株、天灵果 ${t} 颗（合计 ${u + z + t} 份）</b>。</p>
        ${!s2.checkoutDone
          ? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
              <button class="btn-sm zhu" data-fact="s2Checkout" data-mode="submit_all">全部据实上缴换宗门赐丹（每满 3 份主药赐筑基丹 1 粒·至多 6 粒；每份另赏灵石 4 块与贡献 20 点）</button>
              <button class="btn-sm" data-fact="s2Checkout" data-mode="keep_private">瞒报私留主药自用炼丹（当前被搜出概率 ${CT.S1.concealmentLevel(S) > 0 ? '约 12%·破布裹藏生效中' : '约 55%·尚未开启裹藏'}；搜出没收私藏主药并扣贡献）</button>
            ${Sref().countItem(p, 'item_liebu') > 0 ? `<button class="btn-sm" data-fact="s1WrapLiebu">${CT.S1.ensureS1(S).liebuWrapped ? '解开旧布裹藏' : '立即用旧灰破布裹藏随身物件（开启后私留被查率降至约 12%）'}</button>` : '<span style="font-size:12px;color:#8b3a2b;">（行囊中没有旧灰破布，无法借裹藏遮蔽）</span>'}
            </div>
            <p style="margin:8px 0 0;font-size:12px;color:#7a6f60;line-height:1.7;">上缴换丹最稳当、还能顺手攒贡献与名望；私留主药则是为了避开宗门抽成、拿去岳麓殿自己开炉炼整炉丹——但一旦被神识查出私藏，灵药全没还得倒扣贡献。旧灰破布裹藏在此处真能救命。</p>`
          : `<div style="margin-top:6px;padding:8px 10px;background:#fffdf8;border-left:3px solid #8b6f3a;font-size:12.5px;line-height:1.8;">${s2.privateKept === 'submitted' ? `已据实上缴主药 ${s2.exitHerbSubmitted} 份，宗门赐下的丹药、赏钱灵石与贡献均已入账。` : s2.privateKept === 'caught' ? '你试图私留主药被执事神识搜出，私藏灵药已全数没收，玉册上也被扣去了贡献。' : '你凭着遮掩手段把私留的主药完完整整带出了执事殿——它们还在你行囊中，可随时去岳麓殿「岳麓殿与地肺之火」页签开炉自炼筑基丹！'}</div>`}
      </div>`;

      // 李化元一脉召见
      if (!s2.liMeetingDone) {
        head += `<div class="card" style="margin-bottom:10px;padding:12px 14px;border:1.5px solid #8fa8b8;background:#f4f8fb;">
          <b style="color:#244b63;">内门结丹长老召见 · 李化元一脉递来橄榄枝</b>
          <p style="margin:6px 0;font-size:12.5px;line-height:1.8;">你从血色禁地活着出来、又完成了执事清点，消息传到内门——结丹长老李化元派身边执事弟子来请你去小院喝茶，言语间透出想收你做记名弟子的意思。拜入结丹门下背靠大树好乘凉，可也意味着从此打上这一脉的烙印。</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn-sm zhu" data-fact="s2LiMeet" data-mode="accept">应下记名师徒名分（得师门赠筑基丹 1 粒 + 习得《青元剑诀》入门）</button>
            <button class="btn-sm" data-fact="s2LiMeet" data-mode="decline">婉言谢过，不受师门拘束</button>
          </div>
        </div>`;
      } else {
        head += `<div style="margin-bottom:10px;font-size:12.5px;color:#5b544a;">${s2.liMeetingDone === 'accepted' ? '你已应下李化元一脉记名师徒名分，师门赠丹与剑诀均已收下。' : '你已婉拒李化元一脉的收徒美意，依旧做自在门人。'}</div>`;
      }
    }

    // 大功特兑（P3 防死锁）与剑诀参研（始终挂在页签底部，随时可查）
    head += `<div class="card" style="margin-bottom:10px;padding:12px 14px;border:1px solid #d5c7a7;background:#fffdf8;">
      <b style="color:#2f4f4f;">执事殿大功殊遇 · 贡献特兑筑基丹</b>
      <p style="margin:5px 0;font-size:12px;color:#4d463c;line-height:1.75;">门规铁面无私却也留着一线生机：弟子若能为宗门立下累世大功、攒满 <b>1200 点宗门贡献</b>，可特兑一粒筑基丹。<b>每人一生仅此一回</b>。眼下你的宗门贡献为 <b>${p.sectMerit || 0}</b> 点，状态：${s2.meritPillRedeemed ? '<b style="color:#7a6f60;">此生已兑换过，不可再兑</b>' : '尚未动用这次殊遇'}。</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn-sm ${(p.sectMerit || 0) >= 1200 && !s2.meritPillRedeemed ? 'zhu' : ''}" data-fact="s2MeritPill">以 1200 贡献特兑筑基丹 1 粒</button>
        ${(p.sectMerit || 0) < 1200 ? '<button class="btn-sm" data-fact="s1Tab" data-dt="sectLife" data-tab="overview">去执事殿做差事攒贡献</button>' : ''}
      </div>
    </div>`;

    if (s2.exited || pillC.bag > 0 || p.swordManual || Sref().countItem(p, 'item_yinshu') > 0) {
      const lv = p.swordManual ? (p.swordManual.lv || 1) : 0;
      const canStudy = Sref().countItem(p, 'item_yinshu') > 0 || lv > 0;
      head += `<div class="card" style="margin-bottom:10px;padding:12px 14px;border:1px solid #c8d4dc;background:#f7fafc;">
        <b style="color:#29465c;">《青元剑诀》传承与筑基冲刺</b>
        <p style="margin:5px 0;font-size:12px;color:#4d463c;line-height:1.8;">${lv > 0 ? `你已习得《青元剑诀》第 ${lv} 层剑势（法术与飞剑、武艺抢攻威力加成 <b>+${lv * 7}%</b>）。` : (Sref().countItem(p, 'item_yinshu') > 0 ? '你囊中那页<b>银色书页</b>记着《青元剑诀》与「三转重元功」的行功残图——参研它便能正式入门剑诀！' : '此脉剑诀传承可通过师门召见授玉简，或于禁地武痴身上寻得银色书页参悟。')}${lv >= 1 ? '<br/>剑诀之短在于真元耗散极巨、难以为继，配合剑诀附载的三转重元功残篇体会，可逐步摸索化解法门。' : ''}</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${canStudy ? `<button class="btn-sm" data-fact="s2StudyBook">${lv > 0 ? '闭门演练参研剑诀' : '参研银色书页入门剑诀'}（5 日 · 修为 +150 · 15 日一参）</button>` : ''}
          ${pillC.bag > 0 ? `<button class="btn-sm zhu" data-fact="s2OpenZhujiBox" style="margin-left:auto;">去修炼面板「筑基冲关」闭关冲筑基（现有筑基丹 ${pillC.bag} 粒：宗门赐丹 ${pillC.sect}、自炼成丹 ${pillC.self}、遗物所得 ${pillC.loot}）</button>` : ''}
        </div>
      </div>`;
    }

    return head;
  }

  function handleS2Fact(S, fact, el, ctx) {
    const S2 = FRX.Engine.CanonTrack.S2;
    const ds = (el && el.dataset) || {};
    let r = null;
    switch (fact) {
      case 's2Reg': r = S2.registerTrial(S, ds.kind); break;
      case 's2CancelReg': r = S2.cancelRegister(S); break;
      case 's2EnterNow': r = S2.enterTrial(S); break;
      case 's2PrepBuy': r = S2.buyPrep(S, ds.id); break;
      case 's2Move': r = S2.moveZone(S, Number(ds.zone)); break;
      case 's2Harvest': r = S2.harvestPlot(S, ds.herb, ds.mode); break;
      case 's2Nangong': r = S2.nangongChoose(S, ds.mode); break;
      case 's2Fengyue': r = S2.fengyueChoose(S, ds.mode); break;
      case 's2Lieyang': r = S2.lieyangChoose(S, ds.mode); break;
      case 's2LieyangAfter': r = S2.lieyangAfter(S, ds.mode); break;
      case 's2Mojiao': r = S2.mojiaoChoose(S, ds.mode); break;
      case 's2HideRest': r = S2.hideRest(S); break;
      case 's2RestExit': r = S2.restToExit(S); break;
      case 's2Checkout': r = S2.checkoutHerbs(S, ds.mode); break;
      case 's2Forge': r = S2.forgeZhuji(S); break;
      case 's2MeritPill': r = S2.redeemMeritPill(S); break;
      case 's2LiMeet': r = S2.liMeet(S, ds.mode); break;
      case 's2StudyBook': r = S2.studyBook(S); break;
      case 's2OpenZhujiBox': S.flags = S.flags || {}; S.flags.cultivateTab = 'xiuxian'; if (ctx.openDrawer) ctx.openDrawer('cultivate', {}); if (ctx.refreshDrawer) ctx.refreshDrawer(); return;
      default:
        if (ctx.toast) ctx.toast('这处规矩眼下还没谱。');
        return;
    }
    finishS1Result(S, r, ctx);
  }



  // ==================== S3 表层：天星宗秘店与齐辛五年之约 / 灵眼之泉洞府（E-032～E-034，第219～244章） ====================
  function s3HeadShellHtml(S, title, sub, rightHtml, bg) {
    const p = me(S);
    const stone = Math.round((p.spiritStone || 0) * 100) / 100;
    return `<div class="card" style="margin-bottom:10px;padding:12px 14px;background:${bg};border:1px solid #c6d8ce;">
      <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;font-size:14px;align-items:center;">
        <b style="color:#23423b;">${title}</b>
        <span style="font-size:12.5px;">灵石 <b style="color:#8b5a1b;">${stone}</b> 块${rightHtml ? ' · ' + rightHtml : ''}</span>
      </div>
      <div style="margin-top:6px;font-size:12.5px;color:#3d4a44;line-height:1.7;">${sub}</div>
    </div>`;
  }

  function s3OverviewStripHtml(S) {
    const p = me(S);
    const s3 = FRX.Engine.CanonTrack.S3.ensure(S);
    const info = FRX.Engine.CanonTrack.S3.caveInfo(S);
    const later = S.day >= FRX.Engine.CanonTrack.S3.T_E032 - 365 || p.realm === '筑基' || info.opened;
    const label = later ? '筑基之后去处 · 洞府与远行之约已开放' : '筑基之后去处 · 灵眼之泉与五年之约（越历' + FRX.Engine.State.yearNumOfDay(FRX.Engine.CanonTrack.S3.T_E032) + '年前后渐起）';
    return `<div class="card" style="padding:11px 14px;margin-top:12px;border:1px dashed #b8a87e;background:#fbf8f0;">
      <div style="font-size:13px;font-weight:700;color:#4a3f2a;">${label}</div>
      <div style="font-size:12px;color:#6b5e47;margin:4px 0 8px;line-height:1.7;">
        ${info.opened && info.isMine ? '你的灵眼洞府已开辟（' + esc(info.nodeName) + '），可随时回去闭关、种田或布设阵法。' : '筑基之后可向李化元师门领泉地帖或赴天星宗购地开府；元武国天星宗坊市的秘店残阵与齐云霄的「五年之约」，也在越历' + FRX.Engine.State.yearNumOfDay(FRX.Engine.CanonTrack.S3.T_E032) + '年前后开了局。'}
        ${s3.promiseOwnerUid === p.uid && !s3.arrayReturned ? ' <b style="color:#2f5d50;">你与齐云霄的五年之约正在进行中（见「手札手书 → 信物与承诺」中的「江湖承诺与心誓」）。</b>' : ''}
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button class="btn-sm" data-fact="s1Tab" data-dt="sectLife" data-tab="estate">打开灵眼之泉洞府 ›</button>
        <button class="btn-sm" data-fact="s1Tab" data-dt="sectLife" data-tab="tianxing">去天星宗坊市与秘店看看 ›</button>
      </div>
    </div>`;
  }

  function s3TianxingHeadHtml(S) {
    const p = me(S);
    const here = p.location === 'tianxing';
    return s3HeadShellHtml(S,
      '元武国 · 天星宗坊市（外州第一大炼器坊市）',
      (here ? '你正身处天星宗坊市长街，店铺货架、深巷秘会与齐氏铺面皆可当面走动。' : '<span style="color:#a63a2b;">此处是天星宗事务面板——货架购买、秘店举牌与赴约交割都须亲至天星宗坊市。</span><div style="margin-top:6px;"><button class="btn-sm zhu" data-fact="s3GoTravelTX">摊开舆图启程去天星宗 ›</button></div>'),
      '年份：' + FRX.Engine.State.formatDay(S.day),
      here ? '#edf5f0' : '#f7f2ea');
  }

  function s3EstateHeadHtml(S) {
    const p = me(S);
    const info = FRX.Engine.CanonTrack.S3.caveInfo(S);
    const sub = info.opened && info.isMine
      ? '洞府地界：' + esc(info.nodeName) + ' · 格局第 ' + info.expandLv + ' 级' + (info.atCave ? ' · <b style="color:#2f6d3f;">你正在自家洞府中</b>' : ' · <span style="color:#a63a2b;">你眼下不在自家洞府地界（布阵、闭关、扩建、派驻须回洞府所在处）</span>')
      : '尚未开辟洞府 · 筑基之后可选择受师门赐泉，或在天星宗城外自购灵眼泉地开辟私密根基';
    return s3HeadShellHtml(S, '灵眼之泉洞府 · 私田布阵与古篆参解', sub, '当前境界：' + esc(p.realm) + (p.realm === '筑基' ? ' ' + ['初期', '中期', '后期'][Math.max(0, Math.min(2, (p.layer || 1) - 1))] : ' ' + p.layer + ' 层'), '#eef5f2');
  }

  function s3TianxingTabHtml(S) {
    const E = esc, S3 = FRX.Engine.CanonTrack.S3;
    const s3 = S3.ensure(S), p = me(S);
    S3.sync(S);
    const here = p.location === 'tianxing';
    const stone = Math.round((p.spiritStone || 0) * 100) / 100;

    // 1. 炼器长街货架
    const goods = [
      ['puppet_beast', '机关傀儡兽', 18, '铜甲灵核驱动，既可为洞府守阵，也能随身分神驱使迎敌（完好度独立记录）'],
      ['mat_tiejing', '铁精（精炼灵材）', 3.5, '修补受损傀儡、扩建洞府石门与傀儡机枢房必用的灵材'],
      ['seed_zigui', '紫桂花老桩（灵树种）', 6, '紫桂花灵木老桩，栽入灵田后用绿液催至千年药龄，可换秘店与万宝楼重宝'],
      ['talisman_dingshen', '定神符', 9, '护住灵台神识——与千竹教傀儡邪修交手前备好一张，可抵对方摄魂迷识偷袭'],
      ['talisman_huodan', '火弹符', 2.5, '常用的中低阶火弹符箓，多备几张防身总不吃亏']
    ];
    const marketHtml = `<div class="card" style="padding:13px 14px;margin-bottom:12px;border:1px solid #d5c7a7;">
      <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;"><b style="font-size:14.5px;">炼器长街货架 · 灵石明码标价</b><span style="font-size:12px;color:#7a6f60;">月有补货 · 只卖常货不卖唯一古物</span></div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:8px;margin-top:10px;">
        ${goods.map(([id, label, pr, desc]) => {
          const stock = s3.marketStock[id] || 0;
          return `<div style="padding:10px 11px;border:1px solid #e4dac4;border-radius:6px;background:#fffdf8;">
            <div style="font-size:13px;font-weight:700;color:#3b3428;">${label}</div>
            <div style="font-size:12px;color:#8b5a1b;margin:3px 0;">单价 ${pr} 灵石 · 铺存 <b>${stock}</b></div>
            <div style="font-size:11.5px;color:#6e6253;line-height:1.6;margin-bottom:7px;">${desc}</div>
            <div style="display:flex;gap:5px;flex-wrap:wrap;">
              <button class="btn-sm ${stock >= 1 && stone >= pr && here ? 'zhu' : ''}" data-fact="s3BuyTX" data-id="${id}" data-qty="1" ${here ? '' : 'disabled title="须人在天星宗坊市"'}>买 1 份</button>
              <button class="btn-sm" data-fact="s3BuyTX" data-id="${id}" data-qty="2" ${here ? '' : 'disabled title="须人在天星宗坊市"'}>买 2 份</button>
            </div>
          </div>`;
        }).join('')}
      </div>
    </div>`;

    // 2. 深巷秘店竞卖会（残缺颠倒五行阵）
    let bidStatus = '';
    const arrHeldByMe = Sref().countItem(p, 'array_wuxing') > 0 || Sref().countItem(p, 'array_wuxing_v2') > 0 || !!(s3.cave && s3.cave.placedArrayId);
    const arrPromisedByMe = !!(s3.qiPromiseDay && s3.promiseOwnerUid === p.uid);
    if (arrHeldByMe || (arrPromisedByMe && !s3.arrayReturned)) {
      bidStatus = `<div style="font-size:13px;color:#2f6d3f;font-weight:700;">这套秘店残阵已经归你所有（${arrHeldByMe ? '正在你手中或已布设洞府' : '已交托齐云霄闭坊改良，满五年后可登门取回'}）。同一套阵法不必再换第二次。</div>`;
    } else if (s3.arrayTradeDone) {
      const byMeOnce = (s3.arrayTradeBy === 'player' || s3.arrayTradeBy === p.uid || s3.promiseOwnerUid === p.uid);
      bidStatus = `<div style="padding:10px 12px;border-radius:6px;background:#f4f0e8;border:1px solid #d9d0bd;color:#5b544a;font-size:13px;line-height:1.8;">
        ${byMeOnce ? '这套残缺颠倒五行阵早年曾由你亲手换得，如今已不再你囊中。' : `这套残缺颠倒五行阵已名花有主——据坊间传闻，是被<b>${(s3.arrayTradeBy === 'hanli' || s3.arrayTradeBy === 'npc_hanli') ? '黄枫谷一位年轻修士（韩立）' : '另一位同道'}</b>以千年灵药换走的。`}<b>天下秘店残阵只有这一箱，永不重刷。</b>你仍可结识齐云霄叙交情，只是手里没有残阵就不能托他改良。</div>`;
    } else {
      const qz = s3HerbCountClient(p, 1000, 'herb_zigui');
      const openWin = S.day >= S3.T_E032 - 180 && S.day <= S3.T_E032 + 3 * 365;
      bidStatus = `
        <p style="margin:7px 0;font-size:13px;line-height:1.8;color:#4a443c;">秘店后堂摆着一箱落满灰的「古阵图与成套阵旗阵盘」——店主当它是普通残次品，只有懂阵的行家看得出这是可困强敌的<b>颠倒五行阵</b>底胚（可惜阵眼与一角阵旗有残缺，须经炼器宗师亲手改良才能圆满）。这箱残具在世间<b>仅此一套</b>。若你不来换，正史中的韩立也会择机以药换走。</p>
        <div style="font-size:12.5px;margin:6px 0;color:${openWin ? '#2f5d50' : '#a63a2b'};">${openWin ? '深巷秘会眼下正开：残阵尚未售出，随时可以出手。' : '秘店掌柜去外地收货了，定期大拍在越历' + FRX.Engine.State.yearNumOfDay(FRX.Engine.CanonTrack.S3.T_E032) + '年前后（前后一年）开场，眼下尚未挂牌。'}</div>
        <div style="font-size:12.5px;color:#5b544a;margin-bottom:8px;">囊中灵石 <b>${stone}</b> 块 · 背包中足千年药龄的紫桂花 <b>${qz}</b> 株（普通灵草药龄不够千年不能作数）</div>
        <div style="display:flex;gap:7px;flex-wrap:wrap;">
          <button class="btn-sm zhu" data-fact="s3BidArray" data-mode="herb" ${here && openWin && qz >= 1 && stone >= 30 ? '' : 'disabled'}>以千年紫桂花 1 株 + 灵石 30 块换残阵</button>
          <button class="btn-sm" data-fact="s3BidArray" data-mode="cash" ${here && openWin && stone >= 160 ? '' : 'disabled'}>纯出灵石 160 块溢价换购</button>
        </div>`;
    }
    const bidHtml = `<div class="card" style="padding:13px 14px;margin-bottom:12px;border:1.5px solid #c39b45;background:#fdf9ec;">
      <b style="font-size:14.5px;color:#5c4517;">深巷秘店 · 唯一一套「残缺颠倒五行阵」</b>
      ${bidStatus}
    </div>`;

    // 3. 齐氏炼器铺面 · 五年之约
    const qi = S.people.npc_qi_yunxiao;
    let qiBody = '';
    if (!s3.qiMet) {
      qiBody = `<p style="margin:7px 0;font-size:13px;line-height:1.8;">齐氏是天星宗一带颇有名气的炼器世家，铺后炉火常年不熄。当家少掌柜<b>齐云霄</b>年约三十，修为炼气圆满却一手阵法炼器功夫极精，为人豪阔重义，只是近来眉间常锁着一层愁。</p>
        <button class="btn-sm zhu" data-fact="s3QiVisit" ${here ? '' : 'disabled'}>登门拜访齐云霄 · 结个交情（耗 1 日）</button>`;
    } else {
      const inPromise = s3.qiPromiseDay && s3.promiseOwnerUid === p.uid && !s3.arrayReturned;
      const leftDays = s3.qiPromiseDueDay ? Math.ceil(s3.qiPromiseDueDay - S.day) : 0;
      qiBody = `<p style="margin:6px 0;font-size:13px;line-height:1.8;color:#3d4a44;">齐云霄为人爽直，在炼器炉旁给你斟了杯灵茶。言谈间他吐露心事：他有一位姓辛的红颜知己身怀罕见的<b>「龙吟之体」</b>——资质极盛却福薄命短，若不寻到续命灵药或古方，恐怕熬不过而立之年。他这些年拼命开炉赚钱、四处求方，大半都是为了替辛姑娘续命。</p>
        <div style="font-size:11.5px;color:#7a6f60;margin-bottom:8px;">（你们之间谈及的辛姑娘只属齐氏交情线：她知道秘辛、通医理，但你与她尚无深交，也无须替她立什么远期药炉之约。）</div>`;
      if (inPromise) {
        const ready = S.day >= s3.qiPromiseDueDay;
        qiBody += `<div style="padding:10px 12px;border-radius:6px;background:${ready ? '#eaf5ee' : '#fbf6ea'};border:1px solid ${ready ? '#9ec9ae' : '#dfc896'};margin-bottom:8px;">
          <b style="color:${ready ? '#235a3a' : '#7a5518'};">五年之约已立 · ${ready ? '约期已满，改进阵已炼成！' : '尚余约 ' + leftDays + ' 日满五年之期'}</b>
          <div style="font-size:12px;color:#5b544a;margin:5px 0;">立约之日：${FRX.Engine.State.formatDay(s3.qiPromiseDay)} · 心誓已记入「手札手书 → 信物与承诺」的「江湖承诺与心誓」</div>
          <button class="btn ${ready ? 'zhu' : ''}" data-fact="s3QiCollect" ${here ? '' : 'disabled'}>${ready ? '赴齐氏铺面践约取阵（耗 2 日）' : '登门询问改阵进度（不足五年不可取成品）'}</button>
        </div>`;
      } else if (s3.arrayReturned && s3.arrayReturnedDay != null) {
        qiBody += `<div style="padding:9px 12px;border-radius:6px;background:#eaf5ee;border:1px solid #a7d1b7;font-size:12.5px;color:#235a3a;margin-bottom:8px;">【已践诺】你与齐云霄的五年之约已经了结，改进后的颠倒五行阵早已到手。齐氏铺面的人情一直还在。</div>`;
      } else {
        const hasRaw = Sref().countItem(p, 'array_wuxing') > 0;
        qiBody += `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;">
          ${hasRaw ? '<button class="btn zhu" data-fact="s3QiEntrust" ' + (here ? '' : 'disabled') + '>将残阵托付齐云霄改良 · 立五年之约（耗 2 日）</button>' : '<span style="font-size:12.5px;color:#7a5b2a;background:#faf3df;border:1px solid #e6d3a4;padding:7px 10px;border-radius:5px;">五年之约须以一套「残缺颠倒五行阵」作底托他改良（先去上方秘店换得残阵再来立约）</span>'}
          ${s3.qiHerbHelped ? '<span style="font-size:12px;color:#2f6d3f;padding:7px 4px;">✓ 你赠药帮过他寻药的燃眉之急，齐云霄记你这份人情</span>' : '<button class="btn-sm" data-fact="s3QiHerb" ' + (here ? '' : 'disabled') + '>赠 1 株八十年以上灵草解他的燃眉之急（耗 1 日）</button>'}
        </div>`;
      }
    }
    const qiHtml = `<div class="card" style="padding:13px 14px;margin-bottom:12px;border:1px solid #b9d2c7;background:#f7fbf9;">
      <b style="font-size:14.5px;color:#23423b;">齐氏炼器铺面 · 齐云霄与「五年之约」</b>
      ${qiBody}
    </div>`;

    // 4. 外街傀儡匠茶摊 · 千竹教风声（林少主与大衍决）
    let linHtmlInner = '';
    if (s3.linStep === 0) {
      const soon = S.day >= FRX.Engine.CanonTrack.S3.T_E033 - 120;
      linHtmlInner = `<p style="margin:6px 0;font-size:13px;line-height:1.8;">坊市西角旧茶摊上坐着位满手老茧的独臂傀儡匠，喝高了就念叨「千竹教内乱、前任教主留下的《大衍决》分神御傀秘典」。看茶摊眼色，那位元武国傀儡一脉的大少「林少主」（林师兄，并非什么叶姓散修）正带着灵石在暗中物色年轻修士的躯壳与傀儡。</p>
        <button class="btn-sm ${soon ? 'zhu' : ''}" data-fact="s3LinIntro" ${here ? '' : 'disabled'}>${soon ? '请老傀儡匠喝一壶灵茶，细问千竹教内情（耗 1 日）' : '与老傀儡匠攀谈千竹教渊源（耗 1 日 · 核心风声尚未到爆发期）'}</button>`;
    } else if (!s3.linKilled) {
      const cool = s3.linCooldownUntil && S.day < s3.linCooldownUntil;
      const maxP = S3.maxPuppets(S), owned = (p.inv || []).filter(it => it.id === 'puppet_beast' && (it.durability == null ? 100 : it.durability) >= 25).length;
      const useP = Math.min(s3.battlePuppets || 0, maxP);
      const dsCount = Sref().countItem(p, 'talisman_dingshen');
      linHtmlInner = `<p style="margin:6px 0;font-size:13px;line-height:1.8;">千竹教内情已经摸清：前任教主嫡子<b>林少主</b>（筑基初期，随身一具主力傀儡与傀儡兽群，最擅在交手中<b>强行侵入神识、行夺舍夺躯之实</b>，不是叶姓路人）借「传授傀儡秘法」之名广邀修士赴城外废庄。</p>
        <div style="font-size:12.5px;line-height:1.75;color:#4a443c;background:#fffdf8;border:1px solid #e4dac4;padding:8px 10px;border-radius:5px;margin:7px 0;">
          你的分神驱傀上限：<b>${maxP}</b> 具（${p.dayanJue && p.dayanJue.intro ? '已通《大衍决》分神御傀心法' : '未修《大衍决》前神识只够精细驱动 1 具'}，受神识 ${p.spiritSense || 0} 影响） · 背包可出战完好傀儡 <b>${owned}</b> 具<br>
          本次出战携带：<b style="color:#a63a2b;">${useP}</b> 具（每具驱动耗灵石 2 块，战后机关磨损折损耐久） · 定神符护神：<b>${dsCount > 0 ? '有 ' + dsCount + ' 张，赴局自动扣 1 张护住识海' : '无（遭遇摄魂迷识会吃暗亏）'}</b>
        </div>
        <div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:8px;align-items:center;">
          <span style="font-size:12px;color:#5b544a;">出战带傀儡：</span>
          ${[0, 1, 2, 3].map(n => `<button class="btn-sm ${n === useP ? 'zhu' : ''}" data-fact="s3LinSetPuppets" data-n="${n}">${n} 具${n > maxP ? '（超上限不可选）' : ''}</button>`).join('')}
          <button class="btn-sm" data-fact="s3RepairPuppets" data-back="tianxing" style="margin-left:4px;">修补受损傀儡（耗铁精灵石）</button>
        </div>
        ${cool ? `<div style="font-size:12.5px;color:#a63a2b;margin-bottom:6px;">刚交过手各自退走，林少主伤势未愈躲在暗处（尚余约 ${Math.ceil(s3.linCooldownUntil - S.day)} 日可再查其踪迹）。</div>` : `<div style="display:flex;gap:7px;flex-wrap:wrap;">
          <button class="btn zhu" data-fact="s3LinGo" data-mode="careful" ${here ? '' : 'disabled'}>约在城外松林开阔处赴局 · 稳扎稳打（生死斗）</button>
          <button class="btn-sm" data-fact="s3LinGo" data-mode="trap" ${here ? '' : 'disabled'}>直入废庄探其老巢 · 凶险自担（开局易陷迷魂阵）</button>
        </div>`}`;
    } else {
      const l = S.people.npc_lin_shaozhu;
      const left20 = Math.max(0, 20 - (S.day - (s3.linDeathDay || S.day)));
      const stillOnRemains = (l && Sref().countItem(l, 'book_dayan') > 0) || (S.graves || []).some(g => g.personUid === 'npc_lin_shaozhu' && (g.buriedItems || []).some(x => x.id === 'book_dayan'));
      linHtmlInner = `<div style="font-size:13px;color:#235a3a;font-weight:700;margin-bottom:6px;">城外一战已了 · 林少主伏诛（千竹教夺舍邪局告破）</div>`;
      if (!Sref().countItem(p, 'book_dayan') && s3.dayanLost) {
        linHtmlInner += `<p style="font-size:12.5px;color:#8a3a2b;line-height:1.8;">当年未能在二十日之内细搜玄铁暗袋，古玉简灵纹已随遗骸阴湿磨灭散佚于世间——这一世再无缘得《大衍决》原篇，不可重来。</p>`;
      } else if (!Sref().countItem(p, 'book_dayan') && stillOnRemains && S.day - (s3.linDeathDay || S.day) <= 20) {
        linHtmlInner += `<div style="padding:9px 11px;border:1px solid #d59a86;background:#fdf3ef;border-radius:6px;margin-bottom:8px;">
          <b style="font-size:13px;color:#9c2f22;">贴身玄铁暗袋还没搜净！（剩余约 ${left20} 日）</b>
          <p style="font-size:12px;color:#6b4a3d;margin:4px 0 7px;line-height:1.7;">林少主真正的命根子《大衍决》古玉简缝在贴身内衬夹层里。若方才只拿了明面腰包或匆忙离场，二十日之内赶回天星宗废庄还能取回；拖过二十日，玉简将彻底散佚。</p>
          <div style="display:flex;gap:7px;flex-wrap:wrap;">
            <button class="btn zhu" data-fact="s3RecoverDayan" ${here ? '' : 'disabled'}>立即重返废庄搜取《大衍决》（耗 1 日）</button>
            ${!here ? '<button class="btn" data-fact="guideAct" data-act="s3_tianxing_map">先摊舆图赶回天星宗地界 ›</button>' : ''}
          </div>
        </div>`;
      }
    }
    const linCard = `<div class="card" style="padding:13px 14px;margin-bottom:12px;border:1px solid ${s3.linKilled ? '#b7d5c4' : '#dfb5a8'};background:${s3.linKilled ? '#f5faf7' : '#fffaf7'};">
      <b style="font-size:14.5px;color:${s3.linKilled ? '#235a3a' : '#7a2e22'};">外街傀儡匠茶摊 · 千竹教与《大衍决》</b>
      <div style="margin-top:4px;">${linHtmlInner}</div>
    </div>`;

    // 5. 大衍决参研与副本誊抄（持有玉简或已入门才显示）
    let dayanCard = '';
    const hasOrig = Sref().countItem(p, 'book_dayan') > 0, hasCopy = Sref().countItem(p, 'book_dayan_copy') > 0;
    if (hasOrig || hasCopy || (p.dayanJue && p.dayanJue.intro)) {
      const reviews = s3.dayanReviews || 0;
      dayanCard = `<div class="card" style="padding:13px 14px;margin-bottom:6px;border:1px solid #c2ceda;background:#f7fafd;">
        <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;"><b style="font-size:14.5px;color:#243b53;">《大衍决》玉简 · 分神御傀参研</b><span style="font-size:12px;color:#4b6584;">当前神识 ${p.spiritSense || 0} · 可驱傀儡上限 ${S3.maxPuppets(S)} 具</span></div>
        <p style="font-size:12.5px;line-height:1.8;color:#4a5568;margin:6px 0;">原玉简内烙有前人神识行功韵律，首次参悟耗 8 日（手抄副本无烙印须苦推 14 日）；入门后温习最多再精磨 3 次（每次 4 日、神识 +1）。神识达到 44 即可同驭 3 具傀儡。抄一份副本耗灵石 4 块、12 日功夫——副本可留作传家或赠人，但<b>副本不能再拿来做母本复印</b>。</p>
        <div style="display:flex;gap:7px;flex-wrap:wrap;">
          <button class="btn-sm ${(hasOrig || hasCopy) ? 'zhu' : ''}" data-fact="s3StudyDayan">参研 / 温习分神御傀法门</button>
          ${hasOrig ? '<button class="btn-sm" data-fact="s3CopyDayan">誊抄一份《大衍决》副本（耗 4 灵石、12 日）</button>' : ''}
        </div>
      </div>`;
    }
    // 3.5 雷万鹤培元古方求取（雷万鹤人在天星宗外山泽，求方窗口放在天星宗页；求得后回洞府页开炉炼制）
    let leiTxCard = '';
    if (!s3.leiFormulaKnown) {
      const canLei = here && S.day >= S3.T_E034_OPEN;
      leiTxCard = `<div class="card" style="padding:13px 14px;margin-bottom:12px;border:1px solid #cfd8c9;background:#f8fbf6;">
        <b style="font-size:14px;color:#2f4f3e;">天星宗外山泽 · 雷万鹤古方求取（培元古丹方）</b>
        <p style="font-size:12.5px;line-height:1.8;color:#4a443c;margin:6px 0;">结丹修士<b>雷万鹤</b>在越历${FRX.Engine.State.yearNumOfDay(S3.T_E034_OPEN)}年春后会在天星宗外山泽一带云游采药（${S.day >= S3.T_E034_OPEN ? '如今已到现身年份' : '眼下尚未到现身年份，须静候时日'}）。他手里的「培元古丹」专补筑基期液化真元，换方需献一株六十年以上好灵草或厚备 28 灵石。求得古方后，回「灵眼之泉洞府」页签引灵泉水温火开炉炼制。</p>
        <div style="display:flex;gap:7px;flex-wrap:wrap;">
          <button class="btn-sm zhu" data-fact="s3LeiTrade" data-mode="herb" ${canLei ? '' : 'disabled'}>献 1 株六十年以上灵草求古方（耗 4 日）</button>
          <button class="btn-sm" data-fact="s3LeiTrade" data-mode="stone" ${canLei ? '' : 'disabled'}>厚备灵石 28 块求购古方（耗 3 日）</button>
          ${!here ? '<button class="btn-sm" data-fact="guideAct" data-act="s3_tianxing_map">摊舆图去天星宗地界 ›</button>' : ''}
        </div>
      </div>`;
    }

    return marketHtml + bidHtml + qiHtml + leiTxCard + linCard + dayanCard;
  }

  function s3HerbCountClient(p, minAge, idFilter) {
    let n = 0;
    (p.inv || []).forEach(it => {
      const def = FRX.Data.Items[it.id];
      if (!def || def.cat !== 'herb') return;
      if (idFilter && it.id !== idFilter) return;
      if ((it.ageYears || 0) >= minAge) n += (it.count || 1);
    });
    return n;
  }

  function s3EstateTabHtml(S) {
    const E = esc, S3 = FRX.Engine.CanonTrack.S3, s3 = S3.ensure(S), p = me(S);
    S3.sync(S);
    const info = S3.caveInfo(S);
    const isHF = p.sectId === 'huangfeng';

    if (!info.opened || !info.isMine) {
      return `<div class="card" style="padding:13px 14px;margin-bottom:12px;border:1px solid #c9b88f;background:#fbf8ef;">
        <b style="font-size:15px;color:#4a3b20;">第一条路：师门受赐（黄枫谷后脉灵眼泉）</b>
        <p style="font-size:13px;line-height:1.8;color:#4a443c;margin:7px 0;">原著韩立筑基后与李化元正式坐谈，孝敬两株灵草给师娘调养治病，定下师徒名分，受赐后脉一处灵眼之泉开辟洞府——顺带结下师娘治病的人情（日后求金页有大用）。</p>
        <div style="font-size:12.5px;color:#5b544a;margin-bottom:8px;">状态：${s3.liTalkDone ? '<b style="color:#2f6d3f;">已与李化元谈过师徒名分</b>' : '尚未正式会谈'} · 师娘救命恩情：<b>${s3.madamFavor >= 1 ? '已结下（师娘记你一份人情）' : '未结'}</b> · 当前位置：${E((FRX.Data.Nodes[p.location] || {}).name || p.location)}</div>
        <div style="display:flex;gap:7px;flex-wrap:wrap;">
          ${!s3.liTalkDone ? `<button class="btn-sm zhu" data-fact="s3LiTalk" data-offer="1" ${p.location === 'huangfeng' ? '' : 'disabled'}>携两株 3～60 年灵草孝敬师娘 · 会谈领名分（耗 2 日）</button>
          <button class="btn-sm" data-fact="s3LiTalk" data-offer="0" ${p.location === 'huangfeng' ? '' : 'disabled'}>不献药，只按门规叙师徒名分（耗 2 日）</button>` : ''}
          ${s3.liTalkDone && isHF ? `<button class="btn zhu" data-fact="s3OpenCave" data-mode="grant" ${p.location === 'huangfeng' && p.realm === '筑基' ? '' : 'disabled'}>受师门赐泉 · 在太岳后脉开府（须筑基，耗 7 日）</button>` : ''}
        </div>
      </div>
      <div class="card" style="padding:13px 14px;margin-bottom:12px;border:1px solid #c6d8ce;background:#f5faf8;">
        <b style="font-size:15px;color:#23423b;">第二条路：天星宗城外自购灵眼泉地（散修或别派筑基皆可）</b>
        <p style="font-size:13px;line-height:1.8;color:#4a443c;margin:7px 0;">天星宗牙行在元武国城郊挂牌出售一处小灵眼泉山场。价格灵石 <b>110 块</b>（另含开山引泉杂费），开辟后自带<b>两畦私人灵田</b>，初始灵气 2.0（后脉师门赐泉初始灵气 2.1）。</p>
        <button class="btn zhu" data-fact="s3OpenCave" data-mode="buy" ${p.location === 'tianxing' && p.realm === '筑基' ? '' : 'disabled'}>在天星宗购地开辟（须人在天星宗且已筑基，耗 7 日）</button>
        ${p.location !== 'tianxing' ? '<div style="margin-top:8px;"><button class="btn-sm" data-fact="s3GoTravelTX">摊开舆图去天星宗 ›</button></div>' : ''}
      </div>`;
    }

    const atCave = info.atCave;
    const c = s3.cave;
    const nextLvCost = c.expandLv === 1 ? '灵石 30 块 + 铁精 4 块' : (c.expandLv === 2 ? '灵石 55 块 + 铁精 8 块' : '已满级');
    const cavePlots = S.plots.map((pl, i) => ({ pl, i })).filter(x => x.pl.where === 'cave');
    const fieldSummary = cavePlots.map(({ pl }) => {
      const h = pl.herbId ? FRX.Data.Items[pl.herbId] : null;
      return `<span style="display:inline-block;margin:2px 8px 2px 0;padding:3px 9px;border-radius:4px;background:${h ? '#e8f3ec' : '#f0ece3'};font-size:12px;">${E(pl.name)}：${h ? E(h.name) + ' · 约 ' + (Math.floor((pl.ageDays || 0) / 36.5) / 10) + ' 年药龄' : '空畦待种'}</span>`;
    }).join('');

    const cultCard = `<div class="card" style="padding:13px 14px;margin-bottom:12px;border:1px solid #b9d2c7;background:#f7fbf9;">
      <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;"><b style="font-size:14.5px;color:#23423b;">灵泉静修与洞府田亩</b><span style="font-size:12.5px;color:#4a6256;">灵气浓度 <b>${info.qi}</b> · 隐蔽 <b>${info.secrecy}</b>/${info.secrecyCap} · 护府防御 <b>${info.defense}</b></span></div>
      <div style="font-size:12.5px;color:#4a443c;margin:7px 0;line-height:1.8;">筑基修士吐纳重在温养液化真元（非炼气期冲层丹药可替代），灵眼之泉聚来的灵气浓度远高于寻常客房，闭关涨真元更快。目前可扩充灵田至 <b>${info.maxPlots}</b> 畦（上限 4 畦）。</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;">
        <button class="btn-sm zhu" data-fact="s3CaveCult" data-days="7" ${atCave ? '' : 'disabled'}>灵泉闭关 7 日</button>
        <button class="btn-sm zhu" data-fact="s3CaveCult" data-days="30" ${atCave ? '' : 'disabled'}>灵泉闭关 1 月（30 日）</button>
        <button class="btn-sm" data-fact="s3CaveCult" data-days="90" ${atCave ? '' : 'disabled'}>闭关 3 月（90 日）</button>
        <button class="btn-sm" data-fact="s3CaveCult" data-days="365" ${atCave ? '' : 'disabled'}>闭关一年（365 日）</button>
      </div>
      <div style="margin-bottom:6px;">${fieldSummary}</div>
      <div style="display:flex;gap:7px;flex-wrap:wrap;margin-top:6px;">
        <button class="btn-sm zhu" data-fact="s3OpenCaveFarm">进洞府灵田下种 / 浇水 / 滴绿液 ›</button>
        ${info.expandLv < 3 ? `<button class="btn-sm" data-fact="s3CaveExpand" ${atCave ? '' : 'disabled'}>扩建洞府至第 ${c.expandLv + 1} 级（${nextLvCost}，耗 5 日）</button>` : '<span style="font-size:12px;color:#2f6d3f;">洞府格局已臻圆满（含炼丹静室与傀儡机枢房）</span>'}
        <button class="btn-sm" data-fact="s3CaveTune" ${atCave ? '' : 'disabled'}>疏浚泉脉提灵气（灵石 8 块，耗 3 日）</button>
        <button class="btn-sm" data-fact="s3CaveFortify" ${atCave ? '' : 'disabled'}>加固外围禁制提隐蔽（灵石 6 块，耗 3 日）</button>
      </div>
    </div>`;

    // 护洞阵法与傀儡
    const hasRaw = Sref().countItem(p, 'array_wuxing') > 0, hasV2 = Sref().countItem(p, 'array_wuxing_v2') > 0;
    const puppetBag = (p.inv || []).filter(it => it.id === 'puppet_beast' && (it.durability == null || it.durability >= 25)).length;
    const canFixHere = p.location === 'tianxing' || (atCave && c.expandLv >= 3);
    const arrayCard = `<div class="card" style="padding:13px 14px;margin-bottom:12px;border:1px solid #d5c7a7;">
      <b style="font-size:14.5px;">护洞阵法与守府傀儡</b>
      <p style="font-size:12.5px;line-height:1.8;color:#4a443c;margin:6px 0;">阵具须<b>布设在洞府阵基</b>才能激发八门迷雾与护山禁制（防御 +45 / 改进阵 +75），收在背包里只是几箱法器；搬家迁洞时也得花 2 日拆阵收起，不可瞬移搬走。</p>
      <div style="font-size:12.5px;margin:6px 0;color:#5b544a;">
        当前阵基状态：${info.arrayImproved ? '<b style="color:#2f6d3f;">已布设【改进后的颠倒五行阵】</b>' : (info.arrayPlaced ? '<b>已布设【残缺颠倒五行阵】</b>' : '尚未布设大阵')} · 背包持有：残阵 ${hasRaw ? '1' : '0'} 件、改进阵 ${hasV2 ? '1' : '0'} 件 · 派驻守府傀儡 <b>${info.garrisonCount}</b> 具 / 行囊可出战傀儡 ${puppetBag} 具
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button class="btn-sm zhu" data-fact="s3ArrayPlace" data-place="1" ${atCave && (hasRaw || hasV2) && !info.arrayPlaced ? '' : 'disabled'}>布设大阵护洞（耗阵眼灵石与 3 日）</button>
        <button class="btn-sm" data-fact="s3ArrayPlace" data-place="0" ${atCave && info.arrayPlaced ? '' : 'disabled'}>拆阵收起回背包（耗 2 日）</button>
        <button class="btn-sm" data-fact="s3Garrison" data-add="1" ${atCave && puppetBag > 0 ? '' : 'disabled'}>派 1 具傀儡守洞（不耗日常灵石）</button>
        <button class="btn-sm" data-fact="s3Garrison" data-add="0" ${atCave && info.garrisonCount > 0 ? '' : 'disabled'}>撤回 1 具守府傀儡</button>
        ${canFixHere ? '<button class="btn-sm" data-fact="s3RepairPuppets" data-back="estate">修补受损傀儡</button>' : ''}
      </div>
      <div style="font-size:11.5px;color:#7a6f60;margin-top:7px;">提示：千年灵药、大衍决副本与古方都能让洞府更富足；多备几具傀儡可去「天星宗与秘店」页签炼器长街。</div>
    </div>`;

    // 雷万鹤古方与于坤交游
    let leiInner = '';
    if (!s3.leiFormulaKnown) {
      leiInner = `<p style="font-size:12.5px;line-height:1.8;color:#4a443c;margin:6px 0;">${S.day >= S3.T_E034_OPEN ? '越历' + FRX.Engine.State.yearNumOfDay(S3.T_E034_OPEN) + '年春后，结丹修士<b>雷万鹤</b>在天星宗外一处山泽别院落脚采药（如今正在天星宗地界，可前往拜会）' : '越历' + FRX.Engine.State.yearNumOfDay(S3.T_E034_OPEN) + '年春后，结丹修士<b>雷万鹤</b>会在天星宗外山泽一带云游落脚（眼下尚未到现身年份，还须静候时日）'}。他手里有一张古丹方「培元古丹」——专补筑基期液化真元，远胜寻常养气丹药。雷万鹤脾气古怪，不要银钱，只认<b>一贴六十年以上的好灵草</b>（或厚礼灵石）。</p>
        <div style="display:flex;gap:7px;flex-wrap:wrap;">
          <button class="btn-sm zhu" data-fact="s3LeiTrade" data-mode="herb" ${p.location === 'tianxing' && S.day >= S3.T_E034_OPEN ? '' : 'disabled'}>献 1 株六十年以上灵草求古方（耗 4 日）</button>
          <button class="btn-sm" data-fact="s3LeiTrade" data-mode="stone" ${p.location === 'tianxing' && S.day >= S3.T_E034_OPEN ? '' : 'disabled'}>厚备灵石 28 块求购古方（耗 3 日）</button>
        </div>
        ${S.day < S3.T_E034_OPEN || p.location !== 'tianxing' ? '<div style="font-size:11.5px;color:#8a6a3a;margin-top:6px;">开启条件：越历' + FRX.Engine.State.yearNumOfDay(S3.T_E034_OPEN) + '年春之后且人在天星宗坊市（可先在洞府修炼或远行前往）。</div>' : ''}`;
    } else {
      const lsNow = Sref().countItem(p, 'pill_peiyuan');
      const herbs60 = s3HerbCountClient(p, 3, null);
      leiInner = `<p style="font-size:12.5px;line-height:1.8;color:#4a443c;margin:6px 0;">雷万鹤的培元古方已在你手（他给的方子分量苛刻，只在你自家洞府引灵泉水温火慢炼才压得住药性；这门独门古方单开一炉，不占岳麓殿三味基础丹方炉位）。</p>
        <div style="font-size:12px;color:#5b544a;margin-bottom:7px;">背包：培元古丹 <b>${lsNow}</b> 粒 · ≥3 年灵草约 ${herbs60} 株（一炉需 2 株 ≥3 年灵草 + 灵石 2 块）</div>
        <div style="display:flex;gap:7px;flex-wrap:wrap;">
          <button class="btn-sm zhu" data-fact="s3BrewPeiyuan" ${atCave ? '' : 'disabled'}>洞府开炉炼一炉培元古丹（耗 2 日）</button>
          ${lsNow > 0 ? `<button class="btn-sm" data-fact="s3TakePeiyuan">服 1 粒培元古丹温养真元</button>` : ''}
        </div>`;
    }
    // 于坤交游移至黄枫谷「执事殿差事与告示」页（见 yuKunCardHtml），本页专注灵眼洞府与古方金页

    // 金页与三转重元功
    const goldInBag = Sref().countItem(p, 'item_jinshu') > 0;
    const yinInBag = Sref().countItem(p, 'item_yinshu') > 0;
    const sz = p.sanZhuan || null;
    let goldInner = '';
    if (!s3.goldPageObtained && !goldInBag) {
      goldInner = `<p style="font-size:12.5px;line-height:1.8;color:#4a443c;margin:6px 0;">你想起早年在血色禁地接触过一页古篆银页残纸。李化元藏室第三格还锁着一张配套的<b>金色书页</b>——但李师伯极护内室，非正式师门名分与对师娘的救命恩情不肯轻易示人。金银两页以灵火煅合互证，才解得开上面那篇神妙的剑诀古篆。</p>
        <div style="font-size:12px;color:#5b544a;margin-bottom:7px;">条件核对：正式会谈名分 <b>${s3.liTalkDone ? '✓' : '✗'}</b> · 师娘治病恩情 <b>${s3.madamFavor >= 1 ? '✓（已结）' : '✗（未结，须献 2 株十年以上灵草补人情）'}</b> · 金页开启年份 <b>${S.day >= S3.T_E034_OPEN ? '✓ 已到' : '未至（越历' + FRX.Engine.State.yearNumOfDay(S3.T_E034_OPEN) + '年春后）'}</b></div>
        <div style="display:flex;gap:7px;flex-wrap:wrap;">
          ${s3.madamFavor < 1 && s3.liTalkDone ? `<button class="btn-sm zhu" data-fact="s3GoldPage" data-extra="1" ${p.location === 'huangfeng' && S.day >= S3.T_E034_OPEN ? '' : 'disabled'}>补献 2 株十年灵草结师娘人情并求金页（耗 2 日）</button>` : `<button class="btn zhu" data-fact="s3GoldPage" data-extra="0" ${p.location === 'huangfeng' && s3.liTalkDone && s3.madamFavor >= 1 && S.day >= S3.T_E034_OPEN ? '' : 'disabled'}>向李化元求入藏室取金色书页（耗 2 日）</button>`}
        </div>
        ${p.location !== 'huangfeng' ? '<div style="font-size:11.5px;color:#8a6a3a;margin-top:5px;">李化元藏室在黄枫谷，须回山门求见。</div>' : ''}`;
    } else if (!sz || !sz.known) {
      goldInner = `<p style="font-size:12.5px;line-height:1.8;color:#4a443c;margin:6px 0;">金色书页已归你所有。眼下背包中：金色书页 <b>${goldInBag ? '✓ 有' : '✗ 不在身上'}</b> · 银色书页 <b>${yinInBag ? '✓ 有' : '✗ 不在身上'}</b>（银页早年出自血色禁地古禁秘宝，若当年没拿到，须查清去向寻回）。</p>
        <button class="btn zhu" data-fact="s3MergeJinYin" ${goldInBag && yinInBag ? '' : 'disabled'}>以灵火煅银页、金银对照解古篆（须两页俱在背包，耗 5 日）</button>`;
    } else {
      goldInner = `<div style="font-size:13px;color:#235a3a;font-weight:700;margin-bottom:5px;">《三转重元功》古篆口诀已解明（功法已参透 · 尚未散功重修）</div>
        <p style="font-size:12.5px;line-height:1.8;color:#4a443c;margin:6px 0;">金银两页合璧后露出的古篆名篇正是<b>三转重元功</b>：散功重修、压缩真元以换结丹大道更近一步的霸道法门——但文中「先自散一身修为、重修三轮」的代价凶险万分。你如今好不容易才踏上筑基路，只把这门功诀牢牢记在心中（或日后到后期再图），眼下参研透它的利弊，<b>绝不会当场自废功力跌境</b>。</p>
        <div style="font-size:12.5px;color:${sz.intent ? '#2f5d50' : '#7a5518'};margin-bottom:7px;">当前状态：${sz.intent ? '已参透功法利害与关窍，暗存将来重修之意（真元温养效率微有增益）' : '口诀已明，尚未专门闭关推演其中凶险'}</div>
        ${sz.intent ? '' : `<button class="btn-sm zhu" data-fact="s3PonderSanZhuan" ${atCave ? '' : 'disabled'}>在灵泉静室推演十日益处与凶险（耗 10 日 · 不散功）</button>`}
        ${sz.intent && !atCave ? '<div style="font-size:11.5px;color:#5b544a;">（参研已完成，不限制地点；未参研前的闭关推演须回洞府静室。）</div>' : ''}`;
    }
    const goldCard = `<div class="card" style="padding:13px 14px;margin-bottom:12px;border:1px solid #cbbd93;background:#fdfaf1;">
      <b style="font-size:14.5px;color:#54421b;">藏室古篆 · 金色书页与「三转重元功」</b>
      ${goldInner}
    </div>`;

    const bottomBar = !atCave ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px;"><button class="btn-sm zhu" data-fact="s3GoToOwnCave">点我摊舆图回洞府地界 ›</button></div>` : '';
    return cultCard + arrayCard + `<div class="card" style="padding:13px 14px;margin-bottom:12px;border:1px solid #d5c7a7;">${leiInner}</div>` + goldCard + bottomBar;
  }

  function yuKunCardHtml(S) {
    const p = me(S);
    const yuHere = p.location === 'huangfeng';
    return `<div class="card" style="padding:13px 14px;margin-bottom:12px;border:1px solid #d5c7a7;background:#fcfaf4;">
      <b style="font-size:14px;color:#4a3f2a;">同门交游 · 于坤（黄枫谷画符好手）</b>
      <p style="font-size:12.5px;line-height:1.8;color:#5b544a;margin:5px 0;">于坤与李化元同脉相熟，最擅成批绘制火弹符。与他交好论道能听闻李师娘与李化元藏室书页的掌故；若你在黄枫谷山门，也可以请他教你走笔成批制符——苦桑大师在太南教你的识符行情，在这里才真正变成手上画得出的符箓。</p>
      ${yuHere ? `<div style="display:flex;gap:7px;flex-wrap:wrap;">
        <button class="btn-sm" data-fact="s3YuKun" data-mode="talk">与于坤论道叙话（耗 1 日）</button>
        <button class="btn-sm zhu" data-fact="s3YuKun" data-mode="talisman">在于坤指点下成批制符（耗灵石 3 块、1 日）</button>
      </div>` : `<div style="display:flex;gap:7px;flex-wrap:wrap;align-items:center;">
        <span style="font-size:12px;color:#8a6a3a;">于坤在黄枫谷山门，须人回黄枫谷才能相见（可领月例或制符）。</span>
        <button class="btn-sm zhu" data-fact="guideAct" data-act="go_huangfeng_map">摊舆图回程黄枫谷 ›</button>
      </div>`}
    </div>`;
  }

  function finishS3Result(S, r, ctx, reopenTab) {
    if (!r) return;
    if (r.combat) {
      if (ctx.closeDrawer) ctx.closeDrawer();
      if (ctx.refresh) ctx.refresh();
      return;
    }
    if (r.ok && r.days > 0) {
      const p0 = me(S);
      const expBefore = p0 ? (p0.exp || 0) : 0;
      if (r.cultEnvQi) Clock().advanceDays(S, r.days, { mode: 'cultivate', envQi: r.cultEnvQi, autoPill: false });
      else Clock().advanceDays(S, r.days, {});
      if (FRX.Engine.CanonTrack.S3.afterTimePass) FRX.Engine.CanonTrack.S3.afterTimePass(S);
      let extra = '';
      if (r.cultEnvQi) {
        const gain = Math.max(0, (me(S).exp || 0) - expBefore);
        extra = '（本次吐纳真元 +' + Math.round(gain) + '）';
      }
      if (ctx.toast) ctx.toast((r.msg || '已办妥。') + extra);
      if (ctx.afterAdvance) ctx.afterAdvance();
    } else if (ctx.toast) {
      ctx.toast(r.msg || '眼下办不成此事。');
    }
    if (reopenTab && ctx.openDrawer) ctx.openDrawer('sectLife', { tab: reopenTab });
    else if (ctx.refreshDrawer) ctx.refreshDrawer();
    if (ctx.refresh) ctx.refresh();
  }

  // ==================== S4-A「燕家堡与血祭之变」页签（v0.10.0，复用 sectLife 底部抽屉与原生卡片样式）====================
  function s4YanlingHeadHtml(S) {
    const p = me(S), E = esc, S4 = FRX.Engine.CanonTrack.S4;
    const s4 = S4.ensure(S);
    const here = p.location === 'yanling';
    const sub = here ? '你正身处燕翎堡 · 可亲身赴会、交游或前往客院' : '你人不在燕翎堡 · 此处为行藏图册与远方传闻（买卖与交游须亲至）';
    return `<div class="card" style="margin-bottom:12px;padding:12px 14px;background:${s4.bloodSacrifice ? '#fbeeea' : '#f5efe2'};border:1px solid ${s4.bloodSacrifice ? '#d9a399' : '#d5c7a7'};">
      <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;font-size:14px;">
        <b style="color:${s4.bloodSacrifice ? '#9c2f24' : '#2f4f4f'};">燕翎堡（燕家堡） · ${s4.bloodSacrifice ? '血案之后' : '夺宝大会与秘境之约'}</b>
        <span style="font-size:12.5px;color:#5d5344;">年份：${E(SrefDate(S.day))}</span>
      </div>
      <div style="margin-top:5px;font-size:12.5px;color:#5a5145;line-height:1.7;">${sub}<br/>囊中灵石：<b style="color:#8b5a1b;">${Number(p.spiritStone || 0).toFixed(1)}</b> 块 · 白银 ${Number(p.silver || 0).toFixed(1)} 两 · 境界 ${E(Laws().realmLabel(p))}</div>
    </div>`;
  }
  function SrefDate(dayNum) { return FRX.Engine.State.formatDay(Number(dayNum)); }

  function s4WarHeadHtml(S) {
    const p = me(S), E = esc, S4 = FRX.Engine.CanonTrack.S4;
    const s4 = S4.ensure(S);
    const topTxt = s4.bloodSacrifice
      ? `血祭爆发日：${E(FRX.Engine.State.formatDay(s4.bloodDay || S.day))} · 七派赴会修士死伤约 ${s4.sectCasualties} 人 · 魔道已撕破脸`
      : `秘境正会与暗涌锚点：${E(FRX.Engine.State.formatDay(FRX.Engine.CanonTrack.S4.T_E036))} 前后（越历${FRX.Engine.State.yearNumOfDay(FRX.Engine.CanonTrack.S4.T_E036)}年）`;
    return `<div class="card" style="margin-bottom:12px;padding:12px 14px;background:${s4.bloodSacrifice ? '#fbece8' : '#f5efe2'};border:1px solid ${s4.bloodSacrifice ? '#d4958a' : '#d5c7a7'};">
      <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;font-size:14px;">
        <b style="color:${s4.bloodSacrifice ? '#a3291d' : '#4b3d2b'};">${s4.bloodSacrifice ? '燕家倒戈 · 秘境血祭已起' : '燕家秘境与西脉灵矿 · 山雨欲来'}</b>
        <span style="font-size:12.5px;">年份：${E(SrefDate(S.day))}</span>
      </div>
      <div style="margin-top:6px;font-size:12.5px;line-height:1.7;color:#4d443a;">${topTxt}<br/>世界大势（倒戈与血祭）自走不改；你自身际遇、能否脱险与四宝归属则看你的准备与抉择。</div>
    </div>`;
  }

  function s4YanlingTabHtml(S) {
    const p = me(S), E = esc, S4 = FRX.Engine.CanonTrack.S4;
    const s4 = S4.ensure(S);
    const here = p.location === 'yanling';
    let html = '';

    // 1. 出行与位置引导
    if (!here) {
      html += `<div class="card" style="padding:12px 14px;margin-bottom:10px;border:1px solid #d5c7a7;">
        <b style="font-size:14px;">赴燕翎堡的路</b>
        <div style="font-size:12.5px;color:#5c5448;margin-top:4px;line-height:1.7;">燕翎堡位于越国腹地燕家领地，与黄枫谷、天星宗坊市、太南谷均有商道与御器航路相通。</div>
        <div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:6px;"><button class="btn-sm zhu" data-fact="s4GoTravelYan">摊开舆图前往燕翎堡 ›</button></div>
      </div>`;
    } else if (!s4.bloodSacrifice) {
      html += `<div class="card" style="padding:10px 13px;margin-bottom:10px;border:1px solid #d8ceb5;background:#fcfaf3;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;font-size:13px;">
          <span>身居燕翎堡，盛会安全期（距血祭变局尚有一段时日）——若察觉不妙可随时抽身。</span>
          <button class="btn-sm" data-fact="s4EarlyLeave">提前收拾行囊离堡避祸</button>
        </div>
      </div>`;
    }

    // 2. 同行与开筵卡
    const compLabel = { aloof: '敬而远之 · 独守本心', polite: '礼数周全 · 不远不近', warm: '投缘同行 · 言谈甚欢' }[s4.companionMode] || '尚未定下同行相处之道';
    html += `<div class="card" style="padding:12px 14px;margin-bottom:10px;border:1px solid #d5c7a7;background:#fffdf7;">
      <b style="font-size:14.5px;color:#3d3325;">一、路途同行与师门撮合</b>
      <p style="margin:6px 0 0;font-size:12.8px;line-height:1.75;color:#554d42;">李化元受掩月宗红拂之意，派你与红拂门下女修董萱儿同行赴会，言语间似有撮合双修之意。旁人梦寐以求的机缘，在你眼里却未必是福气。</p>
      <div style="margin-top:6px;font-size:12.5px;color:#6d4b2a;">当前同行分寸：<b>${E(compLabel)}</b>${s4.dongMet ? ' · 董萱儿亲厚 ' + s4.dongAffinity : ''}</div>
      ${!s4.bloodSacrifice ? `<div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:6px;">
        <button class="btn-sm ${!s4.companionMode ? 'zhu' : ''}" data-fact="s4CompMode" data-mode="aloof" ${s4.companionMode ? 'disabled' : ''}>敬而远之（原著韩立态度）</button>
        <button class="btn-sm" data-fact="s4CompMode" data-mode="polite" ${s4.companionMode ? 'disabled' : ''}>礼数周全应付</button>
        <button class="btn-sm" data-fact="s4CompMode" data-mode="warm" ${s4.companionMode ? 'disabled' : ''}>投缘结交·听她提醒</button>
      </div>
      ${S.day < S4.T_E035 ? `<div style="margin-top:10px;font-size:12.5px;color:#5c5142;">大会正会约于 <b>${E(SrefDate(S4.T_E035))}</b>（越历${S4.windowInfo(S).yearFair}年）开筵，你可在堡内静修等待。</div>
      <div style="margin-top:6px;"><button class="btn-sm" data-fact="s4WaitFair" ${here ? '' : 'disabled'}>闭门吐纳静候开筵 ›</button></div>` : `<div style="margin-top:8px;font-size:12.5px;color:#2f5d50;">✓ 正处燕家夺宝大会会期窗口（至 ${E(SrefDate(S4.T_E035_CLOSE))} 落幕）</div>`}` : '<div style="margin-top:8px;font-size:12.5px;color:#9c2f24;">燕家盛会已随血案成灰。</div>'}
    </div>`;

    // 3. 夺宝比试与战时坊市
    html += `<div class="card" style="padding:12px 14px;margin-bottom:10px;border:1px solid #d5c7a7;background:#fffdf7;">
      <b style="font-size:14.5px;color:#3d3325;">二、燕家夺宝演武坪与坊市</b>
      <div style="margin-top:6px;font-size:12.8px;color:#554d42;line-height:1.75;">
        ${s4.duelDone ? (s4.duelWon
          ? '✓ 你已在主擂击败 <b>' + E(s4.duelOpponent) + '</b> 夺魁，彩金与符箓已收入囊中。'
          : '你已同 <b>' + E(s4.duelOpponent) + '</b> 交手并惜败一招，领了安慰彩头，见好收手亦是分寸。')
        : '夺宝大会各派与家族子弟以武会友、争夺灵石法器彩头。上主擂限较技一场，点到为止不伤性命。'}
        ${s4.yanRuyanMet ? '<br/>燕氏天之骄女 <b>燕如嫣</b> 已与你照过面（好感 ' + s4.yanRuyanFavor + '）。' : ''}
      </div>
      ${!s4.duelDone && !s4.bloodSacrifice ? `<div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:6px;">
        <button class="btn-sm zhu" data-fact="s4FairDuel" data-mode="cousin" ${here ? '' : 'disabled'}>挑战燕家堂兄（难度稍逊）</button>
        <button class="btn-sm" data-fact="s4FairDuel" data-mode="yanruyan" ${here ? '' : 'disabled'}>请益燕如嫣（筑基中期劲敌）</button>
      </div>` : ''}
      ${!s4.bloodSacrifice ? `<div class="sec-title" style="margin:12px 0 6px;">会期坊市货架（灵石计价 · 存货有限）</div>` + [
        ['talisman_yufeng', '御风符', 5, '逃命突围贴腿提速的首选'],
        ['talisman_dingshen', '定神符', 8, '守住灵台心神，破迷魂摄心邪术'],
        ['puppet_beast', '机关傀儡兽', 22, '灵石驱动护主，受分神御傀上限约束'],
        ['mat_tiejing', '铁精', 3.5, '修补傀儡机关兽的常备灵材'],
        ['talisman_huodan', '火弹符', 4, '攻伐防身两相宜的低阶灵符']
      ].map(row => {
        const st = s4.fairStock[row[0]] || 0;
        return `<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;padding:7px 0;border-top:1px dashed #e3dac6;font-size:12.8px;">
          <div style="flex:1;min-width:170px;"><b>${row[1]}</b> <span style="color:#8b5a1b;">${row[2]} 灵石</span><div style="font-size:11.8px;color:#766c5d;margin-top:2px;">${row[3]} · 摊存 ${st}</div></div>
          <button class="btn-sm" data-fact="s4BuyYan" data-id="${row[0]}" ${st > 0 && here ? '' : 'disabled'}>买 1 件</button>
        </div>`;
      }).join('') : ''}
    </div>`;

    // 4. 墨彩环重逢卡（未相认前绝不显示真名）
    const m = S.people.npc_mocaihuan;
    const mShownName = s4.mchStage >= 3 ? '墨彩环' : '布衣少妇';
    let mchInner = '';
    if (s4.mchStage === 0) {
      mchInner = `<div style="font-size:12.8px;color:#554d42;line-height:1.75;">堡中驿馆后巷近日聚了不少避居的外乡人，茶摊边似乎有一位打扮略显别扭的年轻妇人，被几个燕家旁支子弟盯上了。</div>
        <div style="margin-top:8px;"><button class="btn-sm zhu" data-fact="s4MchNotice" ${here ? '' : 'disabled'}>去客院后巷茶摊看看 ›</button></div>`;
    } else if (s4.mchStage === 1) {
      mchInner = `<div style="font-size:12.8px;color:#4b4339;line-height:1.8;">后巷茶摊边坐着一位荆钗布裙的<b>少妇</b>（${mShownName}），正护着一位咳喘的老妇人。两名燕家炼气修士在旁言语轻佻、步步紧逼。<br/>
        <span style="color:#6d4b2a;">你以神识细细探查：她身上<strong>毫无半分灵力波动</strong>，分明是个无灵根的凡人；但那身气度绝非寻常村妇，一缕若有似无的熟悉香气让你心头微震……</span></div>
        <div style="margin-top:8px;"><button class="btn-sm zhu" data-fact="s4MchDrive" ${here ? '' : 'disabled'}>出面赶走那两个纠缠的燕家修士</button></div>`;
    } else if (s4.mchStage === 2) {
      mchInner = `<div style="font-size:12.8px;color:#4b4339;line-height:1.8;">那两个燕家修士已被你吓退。布衣少妇扶着母亲向你道谢，抬眸看你的一瞬，眼底掠过一丝惊疑与希冀交织的复杂神色。她袖中的手悄悄攥紧了帕子，像是在极力克制某种期待。</div>
        <div style="margin-top:8px;"><button class="btn-sm zhu" data-fact="s4MchConfirm" ${here ? '' : 'disabled'}>提起嘉元城墨府与一缕萦香旧事试探</button></div>`;
    } else if (s4.mchStage === 3) {
      mchInner = `<div style="padding:10px 12px;background:#f7f1e3;border-left:3px solid #8b5a2b;border-radius:4px;margin-bottom:8px;">
        <b style="font-size:14px;color:#5b3524;">故人重逢 · 墨彩环（墨居仁之女）</b>
        <div style="font-size:12.8px;color:#4a4036;margin-top:6px;line-height:1.8;">客院木门半掩，她低低道出自己十年避居的辛酸，忽然抬眼望着你，用极轻极轻的声音问出了那句话：</div>
        <div style="margin-top:8px;font-size:14.5px;font-family:serif;color:#8b2d20;font-weight:bold;">「你说，没有灵根，就真的无法成为修仙者吗？」</div>
      </div>
      <div style="display:flex;flex-direction:column;gap:7px;">
        <button class="btn-sm zhu" style="text-align:left;padding:8px 11px;" data-fact="s4MchAnswer" data-mode="shelter">不哄她也不冷落她：如实说仙凡天堑，再赠一份盘缠银两</button>
        <button class="btn-sm" style="text-align:left;padding:8px 11px;" data-fact="s4MchAnswer" data-mode="honest">温言宽慰：凡人一世守住牵挂，未必输给山中神仙</button>
        <button class="btn-sm" style="text-align:left;padding:8px 11px;" data-fact="s4MchAnswer" data-mode="silent">沉默良久不答（有些真话不答便是答了）</button>
      </div>`;
    } else {
      const fateTxt = { shelter: '你给了她真诚的回答与一份盘缠银两，她带着对凡人寿数的清醒释然与你道别。', honest: '你的温言开解让她放下了强撑的骄傲，带着暖意与你互道珍重。', silent: '你用沉默作答，她看懂了，笑着送你出了院门。' }[s4.mchQuestionAnswer] || '你们叙过旧后道别。';
      mchInner = `<div style="font-size:12.8px;color:#4b4339;line-height:1.8;">✓ <b>墨彩环</b>（仍为无灵根凡人，根骨从未改变）与你相认叙旧后已道别。<br/>${E(fateTxt)}<br/>
        <span style="color:#6b5d4b;">${s4.mchSafeAway ? '燕家血案一起，她机警地随商队携母迁往越京官道方向避祸，已平安脱离燕翎堡险地（此线索与越京后缘相扣）。' : '她仍带着母亲暂居堡内，若逢变局自会设法避祸。'}</span></div>`;
    }
    html += `<div class="card" style="padding:12px 14px;margin-bottom:10px;border:1px solid #d8c6a6;background:#fffdf7;">
      <b style="font-size:14.5px;color:#4f2f24;">三、客院故人 · 无名香囊之约（重逢暗线）</b>
      <div style="margin-top:6px;">${mchInner}</div>
    </div>`;

    // 5. 周边人物去向速览
    const dTxt = s4.dongTaken ? '燕家血祭中受迷魂媚术与魔门势力波及，被带往合欢宗方向（去向已记入世界传闻）' : '与你在燕翎堡一带活动，尚不知秘境将起的祸端';
    html += `<div class="card" style="padding:11px 13px;margin-bottom:8px;border:1px solid #ddd3be;background:#faf6ec;font-size:12.5px;line-height:1.8;color:#584f43;">
      <b>同行者与世家动向</b><br/>· 董萱儿：${E(dTxt)}<br/>· 燕家堡局势：${s4.bloodSacrifice ? '燕家老祖倒戈鬼灵门，血祭屠戮七派弟子，世家根基已随血案动摇。' : '燕家老祖一脉表面好客周全，秘境深处阵法符文偶有不易察觉的暗沉。'}
    </div>`;
    return html;
  }

  function s4WarTabHtml(S) {
    const p = me(S), E = esc, S4 = FRX.Engine.CanonTrack.S4;
    const s4 = S4.ensure(S);
    const here = p.location === 'yanling';
    const yfCnt = SrefCount(p, 'talisman_yufeng');
    let html = '';

    // 1. 血祭秘境：个人生死与突围
    html += `<div class="card" style="padding:12px 14px;margin-bottom:10px;border:1px solid ${s4.bloodSacrifice && !s4.playerBloodDone ? '#c95342' : '#d5c7a7'};background:${s4.bloodSacrifice && !s4.playerBloodDone ? '#fff4f0' : '#fffdf7'};">
      <b style="font-size:14.5px;color:#6e241b;">一、燕家秘境：生死突围</b>`;
    if (!s4.bloodSacrifice) {
      html += `<p style="margin:6px 0 0;font-size:12.8px;line-height:1.8;color:#52493e;">燕家秘境开禁在即，各派弟子满怀夺宝之念鱼贯而入。然而「秘境深处有古怪」的直觉若在你心头闪过，进与不进、进多深，全由你自己拿捏。</p>
        <div style="margin-top:6px;font-size:12.5px;color:#7a3b2b;">当前个人状态：${s4.playerInSecret ? '<b style="color:#a3291d;">你已深入秘境腹地，正在搜寻灵药遗刻</b>' : (s4.playerBloodDone ? '你已离开秘境是非圈' : '你尚未深入秘境核心')}</div>
        <div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:6px;">
          ${!s4.playerInSecret && !s4.playerBloodDone ? `<button class="btn-sm zhu" data-fact="s4EnterSecret" ${here ? '' : 'disabled'}>持帖进入秘境深处探查</button>` : ''}
          ${!s4.playerBloodDone ? `<button class="btn-sm" data-fact="s4EarlyLeave" ${here ? '' : 'disabled'}>不入秘境/立即离堡南下避祸</button>` : ''}
        </div>`;
    } else if (s4.playerBloodDone) {
      const modeTxt = {
        early_leave: '提前离堡避祸', aftermath_avoid: '血案后远走避祸', talisman_escape: '借御风符巧破迷阵脱身', instinct_escape: '凭迷魂识破与地脉掩护脱身',
        force_plot_fled: '硬撼王蝉、逼其血遁后扬长而去', fled_battle: '斗法中觅隙遁走脱困', wounded_escape: '重伤险死还生逃出包围', sheltered_leave: '置身外围未入核心、从容撤离'
      }[s4.playerBloodMode] || '已从血祭中脱身';
      html += `<p style="margin:6px 0 0;font-size:12.8px;line-height:1.8;color:#4b4339;">✓ 你已从那场血祭大劫中走出（方式：<b>${E(modeTxt)}</b>）。</p>
        <div style="margin-top:6px;font-size:12.8px;color:#7a2b1d;">鬼灵门少主王蝉对你的态度：${s4.wangchanGrudgePlayer ? '<b>不死不休的死仇（你已正面伤过或突围得罪了他）</b>' : '暂无直接照面恩怨（王蝉正忙着追杀其余猎物）'}<br/>王蝉生死：${S.people.npc_wangchan && S.people.npc_wangchan.dead ? '已亡（若为本界特殊因果）' : '在世（重伤亦靠替身血遁保住命根，魔道新锐祸害未除）'}</div>`;
    } else {
      // 血祭已起，玩家尚未了结算
      if (!s4.playerInSecret) {
        html += `<div style="margin-top:8px;font-size:13px;color:#8b2d1f;line-height:1.8;"><b>你眼下躲在燕翎堡城外山坳，未陷秘境包围圈！</b><br/>血案已成定局，最稳妥的选择是趁早离开是非之地；若你想折返秘境边缘查探亲人朋友下落，也可自择——但王蝉的视线绝不会温柔。</div>
          <div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:6px;">
            <button class="btn-sm zhu" data-fact="s4BloodClever" data-use-t="0">趁乱南下，彻底离开燕家是非圈</button>
            <button class="btn-sm" data-fact="s4EnterSecret" ${here ? '' : 'disabled'}>冒险折返秘境边缘查探</button>
          </div>`;
      } else {
        html += `<div style="margin-top:8px;padding:8px 10px;background:#f9dcd4;border-radius:4px;font-size:13px;color:#7c1d13;line-height:1.75;"><b>【正陷血灵大阵杀局】</b>四周全是鬼灵门厉鬼与血雾，王蝉的血灵大法正一寸寸压缩你的生路！（你囊中有御风符 <b>${yfCnt}</b> 张）</div>
          <div style="display:flex;flex-direction:column;gap:7px;margin-top:9px;">
            <button class="btn-sm zhu" style="text-align:left;padding:8px 11px;" data-fact="s4BloodClever" data-use-t="1">掐碎 1 张御风符 + 迷魂识先机突围（成功率最高，耗符）</button>
            <button class="btn-sm" style="text-align:left;padding:8px 11px;" data-fact="s4BloodClever" data-use-t="0">不耗御风符：纯凭神识识破迷阵与地形硬闯生门（赌判断）</button>
            <button class="btn-sm" style="text-align:left;padding:8px 11px;" data-fact="s4BloodFight" ${p.realm === '凡人' ? 'disabled' : ''}>正面迎战王蝉，斗法中重创他逼其血遁（进斗法舞台，可随时尝试遁走）</button>
          </div>
          <div style="margin-top:8px;display:flex;align-items:center;flex-wrap:wrap;gap:5px;font-size:12px;color:#5d5042;">
            随行出战傀儡数：
            ${[0, 1, 2, 3].map(n => `<button class="btn-sm" style="padding:3px 10px;min-width:44px;${(s4.mineBattlePuppets || 0) === n ? 'border-color:#a63a2b;color:#a63a2b;font-weight:bold;' : ''}" data-fact="s4MinePuppets" data-n="${n}">${n}</button>`).join('')}
            <span>（上限受大衍决与神识约束）</span>
          </div>`;
      }
    }
    html += `</div>`;

    // 2. 灵矿守卫征调（E-037）
    html += `<div class="card" style="padding:12px 14px;margin-bottom:10px;border:1px solid #d5c7a7;background:#fffdf7;">
      <b style="font-size:14.5px;color:#3d3325;">二、灵矿守卫征调与傀儡守阵</b>`;
    if (!s4.bloodSacrifice) {
      html += `<div style="margin-top:6px;font-size:12.8px;color:#5d5448;line-height:1.8;">西脉灵矿是越国七派重要的灵石来源。眼下世道看似太平，矿务旗亭只收正常矿役；待燕家血祭魔道撕破脸，七派紧急征调令就会下到燕翎堡（约 ${E(SrefDate(S4.T_E036))} 后）。</div>`;
    } else if (s4.mineCollapsed) {
      html += `<div style="margin-top:8px;font-size:12.8px;color:#8b2d1f;line-height:1.8;"><b>灵矿阵地已全面崩盘失守！</b>（${E(SrefDate(s4.mineCollapsedDay || S.day))}）外围矿道已落入魔道之手，残兵各自逃散。但兵荒马乱之下，矿脉最深处那座不为今人所知的古修士遗迹也露出了门户……</div>`;
    } else if (!s4.mineEnlisted) {
      html += `<div style="margin-top:6px;font-size:12.8px;color:#52493e;line-height:1.8;">魔道大军攻打灵矿，宣乐执事正在矿务旗亭征调修士充实防线。此去凶险，但战功灵石丰厚，且守至阵地变局之际，地下古遗迹的机缘也只在那一刻开启。</div>
        <div style="margin-top:8px;"><button class="btn-sm zhu" data-fact="s4MineEnlist" ${here ? '' : 'disabled'}>前往矿务旗亭应征守矿 ›</button></div>`;
    } else {
      const maxP = S4.maxMinePuppets(S, p);
      html += `<div style="margin-top:6px;font-size:12.8px;color:#4e453b;line-height:1.8;">已编入守备队（宣乐麾下） · 已守住波次：<b>${s4.mineWaves} / 2</b> · 矿道阵旗加固度：<b>${s4.mineFortify}</b><br/>提示：守住两波后外围防线仍会被魔道大军压垮崩盘（区域战线大势），但能多耗敌、多拿军功灵石并抢在众人前头退入古遗迹！</div>
        <div style="margin-top:8px;display:flex;align-items:center;flex-wrap:wrap;gap:5px;font-size:12px;color:#5d5042;">
          出战傀儡数：
          ${[0, 1, 2, 3].map(n => `<button class="btn-sm" style="padding:3px 10px;min-width:44px;${(s4.mineBattlePuppets || 0) === n ? 'border-color:#a63a2b;color:#a63a2b;font-weight:bold;' : ''}" data-fact="s4MinePuppets" data-n="${n}" ${n <= maxP ? '' : 'disabled'}>${n}</button>`).join('')}
          <span>（分神上限 ${maxP} 具）</span>
        </div>
        <div style="margin-top:9px;display:flex;flex-wrap:wrap;gap:6px;">
          <button class="btn-sm zhu" data-fact="s4MineFight" ${here ? '' : 'disabled'}>点齐傀儡出战迎击第 ${s4.mineWaves + 1} 波 ›</button>
          <button class="btn-sm" data-fact="s4MineFortify" ${here && (p.spiritStone || 0) >= 8 ? '' : 'disabled'}>花 8 灵石加固阵旗</button>
          <button class="btn-sm" data-fact="s4MineDive" ${here ? '' : 'disabled'}>大势不妙，退入矿脉深处</button>
        </div>`;
      if (s4.lastMineReport) html += `<div style="margin-top:8px;padding:7px 10px;background:#f2efe6;border-radius:4px;font-size:12px;color:#4d463a;line-height:1.65;">${E(s4.lastMineReport)}</div>`;
    }
    html += `</div>`;

    // 3. 矿下古遗迹与四件 L1 实物守恒明账
    const cntT = S4.relicCount(S, 'token_dayan_shift'), cntP = S4.relicCount(S, 'pearl_wuse'), cntE = S4.relicCount(S, 'egg_blood_spider');
    const leftSlots = (s4.relicPile || []).length;
    html += `<div class="card" style="padding:12px 14px;margin-bottom:10px;border:1px solid #cbb890;background:#fffdf7;">
      <b style="font-size:14.5px;color:#4d3518;">三、矿底古修士遗迹：上古遗藏与古传送阵</b>
      <div style="margin-top:8px;font-size:12.6px;line-height:1.95;color:#463d32;">
        · <b>大挪移令</b>：世间存世 <b style="color:#a63a2b;">${cntT}</b> / 1 枚（上古跨域传送定位信物）<br/>
        · <b>五色小圆珠</b>：世间存世 <b style="color:#a63a2b;">${cntP}</b> / 1 组（洗灵根百年慢功奇物，非一粒改命）<br/>
        · <b>血玉蜘蛛卵</b>：世间存世 <b style="color:#a63a2b;">${cntE}</b> / 2 枚（<b>血玉蜘蛛，绝非噬金虫！</b>温养孵化需灵石与丹药）<br/>
        · <b>古传送阵</b>：${s4.ruins.discovered ? '<b style="color:#2f5d50;">方位已勘明</b>（固定实体遗迹，在地脉石室上根本带不走，须图纸灵料修复后方可启用）' : '尚沉眠于矿脉深处，方位未明'}<br/>
        <span style="font-size:11.8px;color:#776a56;">古物各有其主，得失在天：这几件遗宝世上只有这一份，落进谁的口袋就是谁的造化，被人取走绝不会凭空再冒出一件。你若先一步取走那枚古令，后来人寻到石龛时便只能扑空。</span>
      </div>`;
    if (s4.mineCollapsed) {
      html += `<div style="margin-top:10px;padding-top:10px;border-top:1px dashed #d8cbb0;">
        <div style="font-size:12.5px;color:#5c4a33;">矿底石龛中尚未出土的古物份数：<b>${leftSlots}</b> 组（每探索一次寻获一组，耗 3 天；石龛拿空后仍可前去勘录古传送阵坐标）。</div>
        <div style="margin-top:8px;"><button class="btn-sm zhu" data-fact="s4ExploreRuins" ${here ? '' : 'disabled'}>${leftSlots > 0 ? '提灯潜入矿底古遗迹搜寻石龛 ›' : '重赴古传送阵石室复核坐标 ›'}</button></div>`;
      if (s4.ruins.discovered) {
        html += `<div style="margin-top:8px;padding:7px 10px;background:#f4f1e8;border-left:3px solid #7a6b47;font-size:12.3px;color:#4d463a;line-height:1.7;">古传送阵位置手记：${E(s4.ruins.coordText)}。实体完好度：${s4.ruins.intact ? '主体结构尚存、部分阵纹残损' : '残破'}。后续需真图纸、真灵料与巨额灵石方能修复（属后续半年之约与跨域卷宗，不在本段完结）。</div>`;
      }
      html += `</div>`;
    } else {
      html += `<div style="margin-top:8px;font-size:12px;color:#857860;">开启条件：灵矿阵地崩盘之后方可深入。可应征守矿后参战、退入矿道深处，或待世界大势推进至阵地失守时再来。</div>`;
    }
    html += `</div>`;

    // 4. 随身灵矿奇物温养
    const hasEggs = (p.inv || []).some((it, i) => it.id === 'egg_blood_spider' && (it.count == null ? 1 : it.count) > 0);
    const hasPearl = SrefCount(p, 'pearl_wuse') > 0;
    const hasToken = SrefCount(p, 'token_dayan_shift') > 0;
    if (hasEggs || hasPearl || hasToken) {
      html += `<div class="card" style="padding:12px 14px;margin-bottom:8px;border:1px solid #cbb890;background:#faf5e8;">
        <b style="font-size:14px;color:#4d3518;">随身珍藏温养与参研</b>`;
      if (hasToken) html += `<div style="margin-top:6px;font-size:12.5px;color:#5b3a1c;">◈ 你身上带着世间仅此一枚的 <b>大挪移令</b>（上古传送定位信物，雷火难毁）。</div>`;
      if (hasEggs) {
        p.inv.forEach((it, i) => {
          if (it.id !== 'egg_blood_spider' || (it.count == null ? 1 : it.count) <= 0) return;
          const d = it.incubateDays || 0;
          html += `<div style="margin-top:8px;font-size:12.6px;color:#4d3d2d;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
            <span>血玉蜘蛛卵温养：<b>${d} / 30</b> 天 ${d >= 30 ? '（灵性圆满，静待破壳契机）' : ''}</span>
            <button class="btn-sm" data-fact="s4IncubateEgg" data-idx="${i}" ${d < 30 ? '' : 'disabled'}>温养十日（耗 2 灵石 + 1 养精丹）</button>
          </div>`;
        });
      }
      if (hasPearl) html += `<div style="margin-top:8px;font-size:12.6px;color:#4d3d2d;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
        <span>五色小圆珠洗根慢功：已温养 <b>${p.rootWashProgress || 0}</b> 次（灵根永远真实，不瞬间改命）</span>
        <button class="btn-sm" data-fact="s4SoakPearl">温养参研五日 ›</button>
      </div>`;
      html += `</div>`;
    }
    return html;
  }

  function SrefCount(p, id) { return FRX.Engine.State.countItem(p, id); }

  function finishS4Result(S, r, ctx, reopenTab) {
    if (!r) return;
    const S4 = FRX.Engine.CanonTrack.S4;
    if (r.combat) {
      if (ctx.closeDrawer) ctx.closeDrawer();
      if (ctx.refresh) ctx.refresh();
      return;
    }
    if (r.ok && r.days > 0) {
      Clock().advanceDays(S, r.days, r.cultEnvQi ? { mode: 'cultivate', envQi: r.cultEnvQi, autoPill: false } : {});
      if (S4 && S4.sync) S4.sync(S);
      if (ctx.toast) ctx.toast(r.msg || '已办妥。');
      if (ctx.afterAdvance) ctx.afterAdvance();
    } else if (ctx.toast) {
      ctx.toast(r.msg || '眼下办不成此事。');
    }
    if (reopenTab && ctx.openDrawer) ctx.openDrawer('sectLife', { tab: reopenTab });
    else if (ctx.refreshDrawer) ctx.refreshDrawer();
    if (ctx.refresh) ctx.refresh();
  }

  function handleS4Fact(S, fact, el, ctx) {
    const S4 = FRX.Engine.CanonTrack.S4;
    if (!S4) return;
    const ds = (el && el.dataset) || {};
    if (fact === 's4GoTravelYan') {
      if (ctx.closeDrawer) ctx.closeDrawer();
      goMapNode(ctx, 'yanling');
      if (ctx.toast) ctx.toast('已在山河舆图上为你选定「燕翎堡」，点选即可择御器乘风或陆路前往。');
      if (ctx.refresh) ctx.refresh();
      return;
    }
    let r = null, tab = 'yanling';
    switch (fact) {
      case 's4CompMode': r = S4.travelYan(S, ds.mode || 'aloof'); tab = 'yanling'; break;
      case 's4FairDuel': r = S4.fairDuel(S, ds.mode || 'cousin'); tab = 'yanling'; break;
      case 's4BuyYan': r = S4.buyYan(S, ds.id || '', 1); tab = 'yanling'; break;
      case 's4MchNotice': r = S4.mchNotice(S); tab = 'yanling'; break;
      case 's4MchDrive': r = S4.mchDriveAway(S); tab = 'yanling'; break;
      case 's4MchConfirm': r = S4.mchConfirm(S); tab = 'yanling'; break;
      case 's4MchAnswer': r = S4.mchAnswer(S, ds.mode || 'honest'); tab = 'yanling'; break;
      case 's4WaitFair': r = S4.waitForFair(S); tab = 'yanling'; break;
      case 's4EarlyLeave': r = S4.earlyLeaveYan(S); tab = 's4war'; break;
      case 's4EnterSecret': r = S4.enterYanSecret(S); tab = 's4war'; break;
      case 's4BloodClever': r = S4.bloodEscapeClever(S, ds.useT === '1'); tab = 's4war'; break;
      case 's4BloodFight': r = S4.bloodFightWangchan(S); tab = 's4war'; break;
      case 's4MinePuppets': r = S4.mineSetPuppets(S, Number(ds.n || 0)); tab = ds.back || 's4war'; break;
      case 's4MineEnlist': r = S4.mineEnlist(S); tab = 's4war'; break;
      case 's4MineFortify': r = S4.mineFortify(S); tab = 's4war'; break;
      case 's4MineFight': r = S4.mineFight(S); tab = 's4war'; break;
      case 's4MineDive': r = S4.mineAbandonAndDive(S); tab = 's4war'; break;
      case 's4ExploreRuins': r = S4.exploreRuins(S); tab = 's4war'; break;
      case 's4IncubateEgg': r = S4.incubateEgg(S, Number(ds.idx)); tab = 's4war'; break;
      case 's4SoakPearl': r = S4.soakWusePearl(S); tab = 's4war'; break;
      default:
        if (ctx.toast) ctx.toast('此处规矩眼下尚未立好。');
        return;
    }
    finishS4Result(S, r, ctx, tab);
  }

  function handleS3Fact(S, fact, el, ctx) {
    const S3 = FRX.Engine.CanonTrack.S3;
    if (!S3) return;
    const ds = (el && el.dataset) || {};
    if (fact === 's3GoTravelTX') {
      if (ctx.closeDrawer) ctx.closeDrawer();
      if (ctx.switchTab) ctx.switchTab('map');
      if (ctx.toast) ctx.toast('已为你摊开山河舆图——点选「天星宗坊市」节点，即可选御器乘风（筑基可乘器疾行）或陆路跨州前往。');
      if (ctx.refresh) ctx.refresh();
      return;
    }
    if (fact === 's3GoToOwnCave') {
      const info = S3.caveInfo(S);
      const nodeId = info && info.node ? info.node : 'huangfeng';
      if (ctx.closeDrawer) ctx.closeDrawer();
      goMapNode(ctx, nodeId);
      if (ctx.toast) ctx.toast('已在舆图上为你标出洞府所在节点，点选节点即可择路返程。');
      return;
    }
    if (fact === 's3OpenCaveFarm' || fact === 's3OpenCaveTab') {
      if (fact === 's3OpenCaveFarm') { if (ctx.openDrawer) ctx.openDrawer('farm', { scope: 'cave' }); return; }
      if (ctx.openDrawer) ctx.openDrawer('sectLife', { tab: 'estate' });
      return;
    }
    let r = null, tab = 'tianxing';
    switch (fact) {
      case 's3BuyTX': r = S3.buyTX(S, ds.id || '', Number(ds.qty || 1)); tab = 'tianxing'; break;
      case 's3BidArray': r = S3.bidSecretArray(S, ds.mode || 'cash'); tab = 'tianxing'; break;
      case 's3QiVisit': r = S3.qiVisit(S); tab = 'tianxing'; break;
      case 's3QiEntrust': r = S3.qiEntrust(S); tab = 'tianxing'; break;
      case 's3QiCollect': r = S3.qiCollect(S); tab = 'tianxing'; break;
      case 's3QiHerb': r = S3.qiGiveHerb(S); tab = 'tianxing'; break;
      case 's3LinIntro': r = S3.smithIntro(S); tab = 'tianxing'; break;
      case 's3LinSetPuppets': r = S3.linSetPuppets(S, Number(ds.n || 0)); tab = 'tianxing'; break;
      case 's3LinGo': r = S3.linFight(S, ds.mode || 'careful'); tab = 'tianxing'; break;
      case 's3RecoverDayan': r = S3.recoverDayan(S); tab = 'tianxing'; break;
      case 's3StudyDayan': r = S3.studyDayan(S); tab = 'tianxing'; break;
      case 's3CopyDayan': r = S3.copyDayan(S); tab = 'tianxing'; break;
      case 's3LiTalk': r = S3.liTalk(S, ds.offer !== '0'); tab = 'estate'; break;
      case 's3OpenCave': r = S3.openLingCave(S, ds.mode || 'grant'); tab = 'estate'; break;
      case 's3CaveExpand': r = S3.expandCave(S); tab = 'estate'; break;
      case 's3CaveTune': r = S3.tuneSpring(S); tab = 'estate'; break;
      case 's3CaveFortify': r = S3.fortifyCave(S); tab = 'estate'; break;
      case 's3CaveCult': r = S3.caveMeditate(S, Number(ds.days || 30)); tab = 'estate'; break;
      case 's3ArrayPlace': r = S3.arrayPlace(S, ds.place !== '0'); tab = 'estate'; break;
      case 's3Garrison': r = S3.garrisonPuppet(S, ds.add !== '0'); tab = 'estate'; break;
      case 's3RepairPuppets': r = S3.repairPuppets(S); tab = ds.back === 'estate' ? 'estate' : 'tianxing'; break;
      case 's3LeiTrade': r = S3.leiTrade(S, ds.mode || 'herb'); tab = ((ctx.drawerData && ctx.drawerData.tab) === 'tianxing' ? 'tianxing' : 'estate'); break;
      case 's3BrewPeiyuan': r = S3.brewPeiyuan(S); tab = 'estate'; break;
      case 's3TakePeiyuan': {
        const tp = Laws().takePill(S, me(S), 'pill_peiyuan');
        finishS3Result(S, tp, ctx, 'estate');
        return;
      }
      case 's3YuKun': r = S3.yuKunInteract(S, ds.mode || 'talk'); tab = 'overview'; break;
      case 's3GoldPage': r = S3.requestGoldPage(S, ds.extra === '1'); tab = 'estate'; break;
      case 's3MergeJinYin': r = S3.mergeJinYin(S); tab = 'estate'; break;
      case 's3PonderSanZhuan': r = S3.ponderSanZhuan(S); tab = 'estate'; break;
      default:
        if (ctx.toast) ctx.toast('这处规矩眼下还没谱。');
        return;
    }
    finishS3Result(S, r, ctx, tab);
  }

  FRX.UIScene.offerAscendAvailable = function (S) {
    const mp = me(S);
    const holdsTok = !!(S.world.shenxianLing && S.world.shenxianLing.ownerId === mp.uid);
    return !!((S.flags.shenxianClearedForAscend || holdsTok) && !mp.dead && mp.sectId !== 'huangfeng');
  };
  FRX.UIScene.goMapNode = goMapNode;
  FRX.UIScene.s3TianxingTabHtml = s3TianxingTabHtml;
  FRX.UIScene.s3EstateTabHtml = s3EstateTabHtml;
  FRX.UIScene.s4YanlingTabHtml = s4YanlingTabHtml;
  FRX.UIScene.s4WarTabHtml = s4WarTabHtml;
})(typeof globalThis !== 'undefined' ? globalThis : this);
