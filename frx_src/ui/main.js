/* 山河岁月卷 · 界面主控（原生 JS，无框架运行时；事件统一委托；暴露 __FRX_TEST__ 只读状态与正式 action 转发） */
(function (root) {
  'use strict';
  const FRX = root.FRX = root.FRX || {};
  const E = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const G = {
    S: null, tab: 'scene', drawer: null, drawerData: {}, modal: null,
    selectedNode: null, travelMode: 'walk', bagTab: 'all', journalTab: 'rumor',
    verClicks: 0, lastVerClick: 0, rebirthIntro: null, ascendSummary: null,
    sideTab: 'stream', fontMode: 'sans'
  };
  try { G.fontMode = localStorage.getItem('frx_font_mode') === 'serif' ? 'serif' : 'sans'; } catch (_) {}
  FRX.UIState = G;

  function applyFontMode() {
    document.body.setAttribute('data-font', G.fontMode === 'serif' ? 'serif' : 'sans');
    try { localStorage.setItem('frx_font_mode', G.fontMode === 'serif' ? 'serif' : 'sans'); } catch (_) {}
  }

  // game-ux-designer「重新引导」：闭关≥30日给一行紧凑岁月账签（可关闭，不进长日志翻找）
  function retreatBriefHtml(S) {
    const rb = S.flags && S.flags.lastRetreatBrief;
    if (!rb || (S.day - rb.day) > 5) return '';
    const dryPlots = (S.plots || []).filter(pl => {
      if (!pl || !pl.herbId) return false;
      const w = pl.water != null ? pl.water : (pl.moisture != null ? pl.moisture : 100);
      return w < 45;
    }).length;
    return `<div class="retreat-brief" title="闭关账目一览（点 × 收起）">
      <span class="rb-tag">岁月一息 · ${rb.days}日</span>
      <span class="rb-txt">真元 <b>+${rb.expGain}</b>（吐纳 ${rb.tuNaGain}${rb.pillGain ? ' / 丹力 ' + rb.pillGain : ''}）${rb.pillsUsed ? ' · 耗丹 ' + rb.pillsUsed + '粒' : ''}${dryPlots ? ' · <i class="rb-warn">药田 ' + dryPlots + ' 畦偏干</i>' : ''}</span>
      <button type="button" class="rb-close" data-fact="dismissRetreatBrief" title="收起">×</button>
    </div>`;
  }

  // game-forge 手感分层：只给关键兑现节点加 0.36s 淡墨金晕（pointer-events:none 零命中干扰、零顿帧、尊重减少动态）
  window.__FRX_AURA__ = function (kind) {
    try {
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const drawerEl = document.getElementById('drawerBody');
      const isDrawerVisible = drawerEl && drawerEl.offsetParent && drawerEl.getBoundingClientRect().height > 20;
      const target = isDrawerVisible ? (drawerEl.parentElement || drawerEl) : document.querySelector('.scroll-painting');
      if (!target) return;
      const rect = target.getBoundingClientRect();
      const ring = document.createElement('div');
      ring.className = 'fx-aura-ring ' + (kind === 'refine' ? 'is-gold' : 'is-teal');
      ring.style.left = (rect.left + 8) + 'px';
      ring.style.top = (rect.top + 8) + 'px';
      ring.style.width = Math.max(40, rect.width - 16) + 'px';
      ring.style.height = Math.max(40, rect.height - 16) + 'px';
      document.body.appendChild(ring);
      setTimeout(() => { try { ring.remove(); } catch (_) {} }, 450);
    } catch (_) {}
  };

  function Sref() { return FRX.Engine.State; }
  function Clock() { return FRX.Engine.Clock; }
  function Actions() { return FRX.Engine.Actions; }
  function Stages() { return FRX.Stages; }
  function Laws() { return FRX.Engine.Laws; }
  function me() { return G.S.people[G.S.playerUid]; }

  // ==================== 提示与通用弹层 ====================
  function toast(msg) {
    if (!msg) return;
    const text = String(msg);
    let zone = document.getElementById('toastZone');
    if (!zone) { zone = document.createElement('div'); zone.id = 'toastZone'; zone.className = 'toast-zone'; document.body.appendChild(zone); }
    // 同文案合并：相同提示只保留一条并累加 ×N，重排计时器，避免连点叠罗汉糊满屏幕
    let kids = [];
    try {
      if (zone.querySelectorAll) kids = Array.prototype.slice.call(zone.querySelectorAll('.toast-msg'));
      else if (zone.children && typeof zone.children.length === 'number') kids = Array.prototype.slice.call(zone.children);
    } catch (e) {}
    const dup = kids.find(el => el && el._rawMsg === text);
    if (dup) {
      dup._count = (dup._count || 1) + 1;
      try { dup.innerHTML = `${E(text)} <span class="toast-x">×${dup._count}</span>`; } catch (e) { dup.textContent = text + ' ×' + dup._count; }
      if (dup.classList) { try { dup.classList.remove('toast-pop'); void dup.offsetWidth; dup.classList.add('toast-pop'); } catch (e) {} }
      clearTimeout(dup._timer);
      dup._timer = setTimeout(() => { if (dup.parentNode && dup.parentNode.removeChild) dup.parentNode.removeChild(dup); }, text.length > 48 ? 6800 : 4200);
      return;
    }
    try { while (zone.children && typeof zone.children.length === 'number' && zone.children.length >= 2 && zone.removeChild) { zone.removeChild(zone.children[0]); } } catch (e) {}
    const el = document.createElement('div');
    el.className = 'toast-msg';
    el._rawMsg = text;
    el._count = 1;
    el.textContent = text;
    zone.appendChild(el);
    el._timer = setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, text.length > 48 ? 6800 : 4200);
  }

  function openCustomModal(title, html, bindFn) {
    G.modal = { title, html, custom: true };
    renderModalLayer();
    if (bindFn) bindFn(document.getElementById('modalBody'), closeModal);
  }
  function closeModal() { G.modal = null; renderModalLayer(); }

  function queueBreakthroughMoment(fromL, toL) {
    const prevTo = G._btMoment ? G._btMoment.to : 0;
    G._btMoment = { from: toL >= prevTo ? fromL : (G._btMoment ? G._btMoment.from : fromL), to: Math.max(toL, prevTo) };
  }
  function tryShowBreakthroughModal() {
    if (!G._btMoment || !G.S || G.modal || G.drawer) return;
    const S = G.S;
    if (S.stage || S.pendingRebirth || G.rebirthIntro || G.ascendSummary) return;
    const p = me();
    if (!p || p.realm !== '炼气') { G._btMoment = null; return; }
    const m = G._btMoment;
    G._btMoment = null;
    openCustomModal('破境 · 炼气' + (Laws().LAYER_CN[m.to] || m.to) + '层', breakthroughMomentHtml(m.from, m.to));
  }
  function breakthroughMomentHtml(fromL, toL) {
    const p = me();
    const LCN = Laws().LAYER_CN;
    const toCN = LCN[toL] || toL;
    let bodyTxt = '丹田中的真元又凝实了一分，沿着经脉运转周天愈发顺畅。你缓缓吐出一口浊气，只觉得手脚筋骨里多了一分平日没有的底气。';
    if (toL === 2) bodyTxt = '原本只能勉强贴着经脉游走的一缕真元，如今终于成了一股能自己周转的小溪。气息比从前绵长，指尖发麻的疲惫感也散了大半。';
    else if (toL === 3) bodyTxt = '丹田气海日渐充盈，内息能顺着意念沉到指尖。下地弯腰伺候药苗半日，竟也不觉得腰酸背痛了。';
    else if (toL === 4) bodyTxt = '丹田内滞涩的真元终于淌成活水，自行搬运周天。你睁开眼时，窗外落叶的脉络、远处溪水的回响，都比往日清晰了几分。';
    else if (toL === 6) bodyTxt = '炼气中期的门坎被真元一举推平，气海深厚更胜从前。举手之间劲力收发由心，连呼吸声都变得轻细绵长。';
    const isHan = !!(p.isHanLi || p.uid === 'npc_hanli');
    const hideNote = (p.knownLayer && p.knownLayer < p.layer)
      ? '<div class="bt-hide-note">你不动声色收敛了气机——外人若此时探看，只当你还在炼气' + (LCN[p.knownLayer] || p.knownLayer) + '层上下，底牌仍藏在手里。</div>' : '';
    let traitHtml = '';
    let actionsHtml = '';
    if (toL >= 5) {
      if (toL === 5) {
        traitHtml = '<div class="bt-trait-box"><div class="bt-trait-head"><span class="bt-trait-seal">赋</span><b>心神觉醒 · 过目不忘</b></div>' +
          '<p>内息逆流归海，在灵台化开一线清光。你忽然发觉，前些日只翻过一遍的药书字句、看人使过一趟的拳脚招式，此刻闭眼回想，竟一笔一划、一招一式都清晰如刻！</p>' +
          '<div class="bt-trait-effect">已生效：往后习练所有武艺，修炼经验翻倍（' + (FRX.Engine.Martial && FRX.Engine.Martial.photogenicActive(p) ? '当前已激活' : '突破至五层及以上即激活') + '）</div></div>';
      } else {
        traitHtml = '<div class="bt-trait-box" style="padding:10px 14px;"><div class="bt-trait-head" style="font-size:13px;"><span class="bt-trait-seal">悟</span><b>过目不忘持续生效 · 武艺修炼经验翻倍</b></div>' +
          (toL === 10 ? '<p style="margin:5px 0 0;font-size:13px;">炼气十层已足：黄枫谷血色禁地的门内正额门槛正是炼气十层——你已站上门票线。注意基础丹药距十一层失效线只剩最后一层了。</p>' : (toL >= 13 ? '<p style="margin:5px 0 0;font-size:13px;">炼气十三层已臻圆满：黄龙丹等基础丹药早已失效，下一步该备足筑基丹、看准成算闭死关冲筑基。</p>' : (toL === 9 ? '<p style="margin:5px 0 0;font-size:13px;">踏入炼气后期：黄龙丹、金髓丸药力已降至约三成半，再往上到十一层更会彻底失效。</p>' : ''))) + '</div>';
      }
      const lifeiAlive = !!(S_peopleLifeiAlive());
      actionsHtml =
        '<button class="bt-go-btn is-main" data-ui="bt_moment_go" data-btact="martial"><b>去练武艺，亲手试试翻倍的悟性</b><span>打开「武艺外功」面板练拳脚身法 · 经验翻倍</span></button>' +
        (lifeiAlive ? '<button class="bt-go-btn" data-ui="bt_moment_go" data-btact="lifei"><b>去会一会厉飞雨，讨教刀法身法</b><span>切磋过招、帮忙配药，人情与真功夫一起涨</span></button>' : '') +
        '<button class="bt-go-btn" data-ui="bt_moment_go" data-btact="cultivate"><b>' + (toL < 13 ? ('回药庐继续吐纳，朝着第' + (LCN[toL + 1] || (toL + 1)) + '层走') : '回药庐静修养基，备足筑基丹冲筑基') + '</b><span>' + (toL < 13 ? '夯实真元冲下一层 · 丹药静修两不误' : '炼气圆满 · 服筑基丹闭死关') + '</span></button>';
    } else if (toL === 4) {
      traitHtml = '<div class="bt-next-tease">下一道关口 · 炼气五层：《长春功》第五层内息滋养心神，有望悟出「过目不忘」——到那时拆招式、记药方，会比常人快上一大截。</div>';
      actionsHtml =
        '<button class="bt-go-btn is-main" data-ui="bt_moment_go" data-btact="cultivate"><b>趁热打铁，继续冲第五层</b><span>打开修炼面板吐纳或炼丹服药 · 五层可悟过目不忘</span></button>' +
        '<button class="bt-go-btn" data-ui="bt_moment_go" data-btact="farm"><b>去百草园照料药畦，多攒药材</b><span>药材既是炼丹底气，也能换银钱与师门情分</span></button>';
    } else {
      actionsHtml =
        '<button class="bt-go-btn is-main" data-ui="bt_moment_go" data-btact="cultivate"><b>回药庐继续静修冲关</b><span>稳步积累真元，夯实下一层根基</span></button>' +
        '<button class="bt-go-btn" data-ui="bt_moment_go" data-btact="farm"><b>去药田料理日常</b><span>照看四畦灵草 · 修炼种田互为补益</span></button>';
    }
    return '<div class="bt-moment-card">' +
      '<div class="bt-moment-hero"><div class="bt-hero-art">' + FRX.UIArt.portraitSVG(p.isHanLi ? 'hanli' : 'custom', 'normal') + '</div>' +
      '<div class="bt-hero-txt"><div class="bt-kicker">' + (fromL && fromL < toL ? '炼气' + (LCN[fromL] || fromL) + '层 → 炼气' + toCN + '层' : '炼气' + toCN + '层') + '</div>' +
      '<div class="bt-big-title">炼气' + toCN + '层</div>' +
      '<div class="bt-sub-line">' + (toL === 5 ? '内息养心神 · 灵台初明' : (toL === 4 ? '气海化活水 · 耳目益聪' : (toL === 6 ? '踏入炼气中期 · 气海渐深' : '真元日厚 · 根基愈稳'))) + '</div></div></div>' +
      '<p class="bt-body-text">' + bodyTxt + '</p>' + traitHtml + hideNote +
      '<div class="bt-go-title">往后的路，你有这几步可以走：</div><div class="bt-go-list">' + actionsHtml + '</div>' +
      '<div class="bt-foot-row"><button class="btn-ghost" data-ui="bt_moment_close">先记在心上，我自己安排</button></div>' +
      '</div>';
  }
  function S_peopleLifeiAlive() {
    try { const n = G.S && G.S.people && G.S.people.npc_lifeiyu; return !!(n && !n.dead); } catch (_) { return false; }
  }

  // 对话戏台人物名刺卡：学「登场舞台感」，但坚守凡人观察视角（文字交情称谓，不做好感数值条，不剧透秘密）
  function npcMingciHtml(S, view) {
    if (!S || !S.stage || S.stage.type !== 'dialogue' || !view) return '';
    if (view.folkId) {
      // 民俗乡邻轻量名刺卡：只给姓名、身份、纯文字熟悉程度与神态描写，不引入好感数值、不碰 `npc_*` 分支
      const w2 = (S.flags && S.flags.w2) || {};
      let f = null;
      Object.keys(FRX.Data.LOCAL_FOLK || {}).some(k => { const hit = (FRX.Data.LOCAL_FOLK[k] || []).find(x => x.id === view.folkId); if (hit) { f = hit; return true; } return false; });
      const name = (String(view.title || '').split(' · ')[0]) || (f && f.name) || '乡邻';
      const whoLine = (f && f.role) || view.sub || '神手谷乡邻';
      const pk = view.portraitKey || view.folkId;
      const isTong = view.folkId === 'folk_tong' || view.folkId === 'folk_sang';
      const sLeft = Math.max(0, (w2.sangScaredUntil || 0) - S.day);
      let relTag = '乡里街坊 · 抬头不见低头见';
      let sketch = '他停下手里忙着的活计，抬眼打量了你一下，笑着朝旁边让了让。';
      if (isTong) {
        if (sLeft > 0) {
          relTag = '受了惊吓 · 这几日见你就绕着走';
          sketch = '远远瞧见你的衣角，他下意识抱紧了手里的扫帚，低着头想绕开，脚尖在地上磨蹭了半晌也没敢过来。';
        } else if ((w2.sangTeachCount || 0) >= 3) {
          relTag = '相熟亲近 · 肯挨着你写字说笑的孩子';
          sketch = '袖口沾着点干草屑，衣襟里还揣着半截炭条。见你过来，他眼睛一亮，主动把在地上画了一半的字往你身边挪了挪。';
        } else {
          relTag = '乡邻药童 · 在谷里跑腿扫院的孩子';
          sketch = '袖口沾着点干草药屑，手里还攥着半截没吃完的杂粮饼。看见你望过来，他眼睛一亮，又有点不好意思地搓了搓衣角。';
        }
      }
      return '<div class="npc-mingci-card">' +
        '<div class="nmc-thumb">' + FRX.UIArt.portraitSVG(pk, 'normal') + '</div>' +
        '<div class="nmc-body"><div class="nmc-top"><b>' + E(name) + '</b><span class="nmc-role">' + E(whoLine) + '</span></div>' +
        '<div class="nmc-rel">' + E(relTag) + '</div>' +
        '<div class="nmc-sketch">' + E(sketch) + '</div></div></div>';
    }
    if (!view.npcUid) return '';
    const n = S.people[view.npcUid];
    if (!n) return '';
    S.flags = S.flags || {}; S.flags.metNpcFirstDay = S.flags.metNpcFirstDay || {};
    if (S.flags.metNpcFirstDay[n.uid] == null) S.flags.metNpcFirstDay[n.uid] = S.day;
    const firstDay = S.flags.metNpcFirstDay[n.uid];
    const isNew = (S.day - firstDay) <= 5;
    const aff = (n.rel && n.rel.affinity) || 0;
    const p = me();
    const isMo = n.uid === 'npc_mo';
    const md = Math.max(p.moDoubt || 0, (S.flags && S.flags.moDoubt) || 0);
    let relTag = '初识 · 尚不算熟络';
    if (aff >= 50) relTag = '知交相契 · 遇事肯搭把手';
    else if (aff >= 25) relTag = '交情渐深 · 能坐下说几句心里话';
    else if (aff >= 10) relTag = '点头之交 · 彼此有个眼缘';

    let whoLine = n.role || view.sub || '';
    let sketch = '他见你过来，停了手里的活计，目光在你身上打量了一瞬，像是在掂量你今日登门的心意。';
    if (isMo) {
      const isDisc = !!(p.isHanLi || p.uid === 'npc_hanli');
      whoLine = isDisc ? '神手谷主 · 你的授业师父' : (n.role || '神手谷神医');
      if (isDisc) relTag = md >= 35 ? '师徒名分 · 你心里存着疑云' : (aff >= 25 ? '师徒情厚 · 四年半衣食教导' : '师徒名分 · 守礼谨遵教诲');
      if (isDisc && md >= 35) sketch = '廊下药烟缭绕，他仍是那副和和气气的笑脸，可你总觉得他今日的目光在药篓和你袖口之间多停了一瞬。';
      else if (aff >= 25) sketch = '紫砂药壶冒着热气，他一见你便放下手里的药账，拍了拍身旁的石凳叫你坐近些。';
      else sketch = '他坐在廊下竹椅里慢慢拨着茶沫，见你进来，抬眼淡淡点了点头。';
    } else if (n.uid === 'npc_lifeiyu') {
      sketch = '精悍短打干净利落，腰刀擦得雪亮。他跟你说话嗓门敞亮，只是歇脚时不经意揉一下腰侧。';
    } else if (n.uid === 'npc_sun') {
      sketch = '老花镜滑到鼻尖，药碾里苦参味正浓。他抬头呵呵一笑，顺手用蒲扇指了指旁边的木凳。';
    } else if (n.uid === 'npc_hanli') {
      whoLine = '神手谷弟子 · 深藏不露';
      sketch = '貌不惊人的黝黑少年，袖口扎得极紧。他看人的时候目光沉定，话不多，总像把半句话留在心里。';
    }
    const pk = n.portrait || view.portraitKey || n.uid.replace('npc_', '');
    return '<div class="npc-mingci-card' + (isNew ? ' is-new' : '') + '">' +
      '<div class="nmc-thumb">' + FRX.UIArt.portraitSVG(pk, view.npcPose || 'normal') + '</div>' +
      '<div class="nmc-body"><div class="nmc-top"><b>' + E(n.name) + '</b><span class="nmc-role">' + E(whoLine) + '</span>' +
      (isNew ? '<i class="nmc-new-seal">初识</i>' : '') + '</div>' +
      '<div class="nmc-rel">' + E(relTag) + '</div>' +
      '<div class="nmc-sketch">' + E(sketch) + '</div></div></div>';
  }

  // 手机「此地」眼下奔头条（桌面隐藏，复用右栏当前细步与直达行动卡）
  function mobileFocusBarHtml(S) {
    try {
      if (!FRX.Engine.Guide) return '';
      const gd = FRX.Engine.Guide.computeGuide(S);
      const fd = gd && gd.flowData;
      const cur = (fd && fd.curStep) || null;
      const tc = (fd && fd.targetCard) || (cur && cur.card) || '';
      if (!cur || !tc) return '';
      return '<div class="m-focus-bar"><span class="mfb-seal">眼下</span><span class="mfb-txt" title="' + E(cur.title) + '">' + E(cur.title) + '</span><button type="button" class="mfb-btn" data-card="' + E(tc) + '">去办 ›</button></div>';
    } catch (_) { return ''; }
  }
  function renderModalLayer() {
    const l = document.getElementById('modalLayer');
    if (!l) return;
    if (!G.modal) { if (l._lastModalHtml) { l.innerHTML = ''; l._lastModalHtml = ''; } return; }
    const html = `<div style="position:fixed;inset:0;background:rgba(28,25,20,0.5);z-index:65;display:flex;align-items:center;justify-content:center;padding:20px;">
      <div style="width:min(560px,94vw);max-height:88vh;background:#f3ecdc;border:1px solid rgba(83,71,52,0.5);border-radius:7px;box-shadow:0 22px 55px rgba(0,0,0,0.35);display:flex;flex-direction:column;">
        <div style="padding:15px 22px 11px;border-bottom:1px solid rgba(83,71,52,0.25);display:flex;justify-content:space-between;align-items:center;flex-shrink:0;">
          <b style="font-size:18px;letter-spacing:2px;">${E(G.modal.title)}</b>
          <button class="drawer-close" data-ui="close_modal">×</button>
        </div>
        <div id="modalBody" style="padding:18px 22px 20px;overflow-y:auto;flex:1 1 auto;min-height:0;">${G.modal.html || ''}</div>
      </div>
    </div>`;
    if (l._lastModalHtml !== html) { l.innerHTML = html; l._lastModalHtml = html; }
  }

  // 在每次推进时间后统一调用：检查夺舍夜袭/墨寿终/野狼帮提示，并若有战场急报反馈
  function afterAdvanceCommon() {
    const S = G.S;
    if (!S) return;
    Stages().MoClash.checkAutoTriggers(S, null);
  }

  function saveQuick(slot) {
    if (!G.S) return;
    const r = FRX.Engine.Save.save(G.S, slot || 1);
    toast(r.msg);
    if (G.drawer === 'save') refreshDrawer();
  }

  function downloadSaveFile(S, label) {
    const nowTs = Date.now();
    if (downloadSaveFile._lastAt && nowTs - downloadSaveFile._lastAt < 600) { toast('正在准备导出文件，请稍候一秒再点…'); return ''; }
    downloadSaveFile._lastAt = nowTs;
    const Save = FRX.Engine.Save;
    const meta = Save.buildMeta(S);
    const safeName = String(meta.name || '凡人').replace(/[\\/:*?"<>|]/g, '');
    const fname = '凡人修仙传存档_' + label + '_' + safeName + '_第' + meta.lifeNum + '世.json';
    const txt = Save.exportText(S);
    try {
      const blob = new Blob([txt], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = fname;
      document.body.appendChild(a); a.click();
      setTimeout(() => { if (a.parentNode) a.parentNode.removeChild(a); }, 1000); setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) {} }, 60000);
      toast('已导出存档文件：' + fname);
      return fname;
    } catch (e) { toast('导出文件失败：' + e.message); return ''; }
  }

  function confirmDeleteSlot(slot) {
    const Save = FRX.Engine.Save;
    const list = Save.listSlots();
    const info = list[(slot || 1) - 1];
    if (!info || info.empty) { toast('这一格卷匣本来就是空的。'); return; }
    openCustomModal('删除卷匣 ' + slot + ' 的存档', `
      <div style="font-size:14px;line-height:1.9;color:#3d372e;">
        确定要抹去这一卷人生记录吗？<br>
        <div style="margin:10px 0;padding:10px 14px;background:rgba(155,58,46,0.07);border:1px solid rgba(155,58,46,0.3);border-radius:5px;">
          <b>卷匣 ${slot} · ${E(info.name)}</b>（第 ${info.lifeNum} 世 · ${info.age} 岁）<br>
          <span style="font-size:12px;color:#7a7062;">存于 ${new Date(info.savedAt).toLocaleString('zh-CN')}</span>
        </div>
        删除后浏览器内的这一格卷匣会被清空、<b>无法恢复</b>；若此前导出过 .json 存档文件，外部文件不受影响。
      </div>
      <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:16px;">
        <button class="btn-ghost" data-ui="close_modal">再想想</button>
        <button class="btn-ink btn-zhu" id="delSlotConfirmBtn" style="padding:8px 18px;">确认删除此卷</button>
      </div>`, (rootEl, close) => {
      rootEl.querySelector('#delSlotConfirmBtn').onclick = () => {
        const r = Save.clear(slot);
        close();
        toast(r.ok ? '已删除第 ' + slot + ' 号卷匣的存档。' : '删除失败：浏览器本地存储不可用。');
        render();
        if (G.drawer === 'save') refreshDrawer();
      };
    });
  }

  function applyImportedState(S) {
    G.S = S;
    G.rebirthIntro = null; G.ascendSummary = null;
    closeModal(); closeDrawer();
    render();
  }

  function openSaveImportModal() {
    const Save = FRX.Engine.Save;
    const slots = Save.listSlots();
    const defSlot = (slots.find(x => x.empty) || slots[0]).slot;
    const slotOpts = [1, 2, 3].map(n => {
      const s = slots[n - 1];
      const label = '存入 ' + n + ' 号卷匣后载入' + (s.empty ? '（当前空匣）' : '（覆盖现有卷：' + s.name + '）');
      return `<option value="${n}"${n === defSlot ? ' selected' : ''}>${E(label)}</option>`;
    }).join('') + '<option value="0">仅载入游玩，不写入任何卷匣</option>';
    openCustomModal('导入外部存档', `
      <div style="font-size:13px;line-height:1.85;color:#4d463c;margin-bottom:12px;">支持两种格式：朋友发来的 <b>.json 存档文件</b>，或直接粘贴的<b>存档文本</b>（兼容新版导出格式与旧版纯人生文本）。</div>
      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
        <label class="btn-sm" style="cursor:pointer;padding:6px 12px;border:1px solid rgba(83,71,52,0.4);border-radius:4px;background:#fbf7ee;">选择 .json 存档文件<input type="file" id="impFileInput" accept=".json,.txt,application/json,text/plain" style="display:none;"></label>
        <span id="impFileName" style="font-size:12px;color:#6e6456;">未选择文件（也可直接粘贴下方文本）</span>
      </div>
      <textarea id="impTa" placeholder="把朋友发给你的存档文本完整粘贴到这里，或直接点上方按钮选择 .json 存档文件……" style="width:100%;height:140px;font-size:13px;line-height:1.5;box-sizing:border-box;padding:8px;"></textarea>
      <div style="display:flex;align-items:center;gap:8px;margin-top:12px;flex-wrap:wrap;">
        <label for="impSlotSel" style="font-size:13px;">导入方式：</label>
        <select id="impSlotSel" style="flex:1;min-width:220px;padding:6px 8px;font-size:13px;">${slotOpts}</select>
      </div>
      <div id="impErr" style="color:#b03024;font-size:12.5px;margin-top:10px;display:none;"></div>
      <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:14px;">
        <button class="btn-ghost" data-ui="close_modal">取消</button>
        <button class="btn-ink btn-dai" id="impOkBtn" style="padding:8px 18px;font-size:14px;">校验并载入这份人生</button>
      </div>`, (rootEl, close) => {
      const ta = rootEl.querySelector('#impTa');
      const fileInput = rootEl.querySelector('#impFileInput');
      const fileNameEl = rootEl.querySelector('#impFileName');
      const sel = rootEl.querySelector('#impSlotSel');
      const errEl = rootEl.querySelector('#impErr');
      const showErr = msg => { errEl.textContent = msg; errEl.style.display = msg ? 'block' : 'none'; };
      fileInput.onchange = () => {
        const f = fileInput.files && fileInput.files[0];
        if (!f) return;
        fileNameEl.textContent = '正在读取：' + f.name + '…';
        const reader = new FileReader();
        reader.onload = () => {
          ta.value = String(reader.result || '');
          fileNameEl.textContent = '已读取文件：' + f.name;
          showErr('');
          const parsed = Save.parseSaveText(ta.value);
          if (!parsed.ok) showErr('校验提示：' + parsed.msg);
        };
        reader.onerror = () => { fileNameEl.textContent = '文件读取失败'; showErr('浏览器读取文件失败，请重试或直接粘贴文本。'); };
        reader.readAsText(f, 'utf-8');
      };
      rootEl.querySelector('#impOkBtn').onclick = () => {
        const parsed = Save.parseSaveText(ta.value);
        if (!parsed.ok) { showErr('导入失败：' + parsed.msg); return; }
        const targetSlot = Number(sel.value || 0);
        if (targetSlot >= 1) {
          const sr = Save.save(parsed.S, targetSlot);
          if (!sr.ok) { showErr(sr.msg); return; }
          applyImportedState(parsed.S);
          toast('已导入并存入第 ' + targetSlot + ' 号卷匣，即刻续读这段人生！');
        } else {
          applyImportedState(parsed.S);
          toast('已载入导入的人生（未写入固定卷匣，刷新前可手动存入卷匣）。');
        }
      };
    });
  }

  // ==================== 开局页 ====================
  function renderPrologue() {
    const slots = FRX.Engine.Save.listSlots();
    const hasSave = slots.some(s => !s.empty);
    const saveCount = slots.filter(s => !s.empty).length;
    const saveHtml = slots.map(s => s.empty
      ? '<div class="save-empty-pill">第 ' + s.slot + ' 号卷匣 · 空</div>'
      : '<div class="save-filled-card">' +
          '<div class="sfc-info"><b>卷匣 ' + s.slot + ' · ' + E(s.name) + '</b><span>' + s.lifeNum + ' 世 · ' + s.age + ' 岁 · 存于 ' + new Date(s.savedAt).toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) + '</span></div>' +
          '<div class="sfc-btns"><button class="btn-ghost" data-ui="load_slot" data-slot="' + s.slot + '">续读此卷</button>' +
          '<button class="btn-ghost sfc-del" data-ui="del_slot" data-slot="' + s.slot + '" title="删除此卷匣存档">删</button></div>' +
        '</div>').join('') + '<div class="saves-import-row"><button class="btn-ghost" data-ui="import_save_menu">导入外部存档（文件 / 文本）</button></div>';

    // 卷首 v6：保留动画骨相韩立+定稿带盖小绿瓶大图，左栏去“资料卡”结构，改电影海报双墨签菜单
    const kvImg = (FRX.UIArt && FRX.UIArt.COVER_KV_IMG) ? FRX.UIArt.COVER_KV_IMG : '';

    return '<div class="prologue-wrap pv5 pv6">' +
      '<div class="pv5-hero" aria-hidden="true">' +
        (kvImg ? '<img class="pv5-hero-img" src="' + kvImg + '" alt="">' : '') +
        '<div class="pv5-hero-shade"></div>' +
      '</div>' +
      '<div class="pv5-main">' +
        '<div class="pv5-kicker">山河岁月卷 · 人界篇 · 卷一</div>' +
        '<h1 class="prologue-title">凡人修仙传</h1>' +
        '<div class="pv5-subline"><b>神手谷生死局</b><i></i><span>越国镜州 · 仙缘与死劫同在</span></div>' +
        '<div class="rookie-banner">一个普通人的修仙求生路</div>' +
        '<div class="origin-grid">' +
          '<section class="origin-card hanli-card">' +
            '<div class="mk-eyebrow">新手推荐 · 原著主角韩立</div>' +
            '<div class="oc-foot"><button type="button" class="btn-ink btn-zhu pv5-btn-main pv6-menu-main" data-ui="start_hanli"><span class="bm-label">入韩立身</span><span class="mk-dest">直接开始</span><span class="bm-arrow" aria-hidden="true">→</span></button></div>' +
            '<div class="oc-ledger"><span>跟他进神手谷当药童，在危机里活下去</span></div>' +
          '</section>' +
          '<section class="origin-card custom">' +
            '<button type="button" class="custom-toggle pv6-menu-toggle" data-ui="toggle_custom" aria-expanded="false" aria-controls="customMingPan">' +
              '<span class="ct-text"><b>自开命格</b><small>自定出身</small></span>' +
              '<span class="ct-act">展开<i class="ct-chev" aria-hidden="true"></i></span>' +
            '</button>' +
            '<div class="of-note">自选灵根与降生之地，从零闯江湖</div>' +
            '<div class="custom-panel" id="customMingPan">' +
              '<div class="fate-card-title"><b>命格帖</b><span>选好就能开始</span></div>' +
              '<div class="origin-form">' +
                '<label class="mp-name-row"><span>姓名</span><input id="customName" placeholder="留空随机取名" maxlength="8"><button type="button" class="mp-dice-btn" data-ui="roll_name" title="掷一枚乡土名">掷名</button></label>' +
              '</div>' +
              '<div class="mp-sec-label"><span>天命根骨</span><em>你帮他选 · 他开局不知情</em></div>' +
              '<input type="hidden" id="customRoot" value="">' +
              '<div class="mp-root-row" role="group" aria-label="天命根骨">' +
                '<button type="button" class="mp-chip is-sel" data-ui="pick_root" data-root="" aria-pressed="true"><b>随缘</b><small>测灵方晓</small></button>' +
                '<button type="button" class="mp-chip" data-ui="pick_root" data-root="five" aria-pressed="false"><b>五灵根</b><small>修炼最慢</small></button>' +
                '<button type="button" class="mp-chip" data-ui="pick_root" data-root="four" aria-pressed="false"><b>四灵根</b><small>伪灵根</small></button>' +
                '<button type="button" class="mp-chip" data-ui="pick_root" data-root="triple" aria-pressed="false"><b>三灵根</b><small>真灵根</small></button>' +
                '<button type="button" class="mp-chip" data-ui="pick_root" data-root="none" aria-pressed="false"><b>凡胎</b><small>无灵根</small></button>' +
              '</div>' +
              '<div class="mp-sec-label"><span>降生落点</span><em>选开局落脚的地方</em></div>' +
              '<input type="hidden" id="customOrigin" value="qingniu">' +
              '<div class="mp-origin-row" role="group" aria-label="降生落点">' +
                '<button type="button" class="mp-org-card is-sel" data-ui="pick_origin" data-origin="qingniu" aria-pressed="true"><b>青牛镇</b><small>市井药摊</small></button>' +
                '<button type="button" class="mp-org-card" data-ui="pick_origin" data-origin="wuli" aria-pressed="false"><b>五里沟</b><small>寒门农家</small></button>' +
                '<button type="button" class="mp-org-card" data-ui="pick_origin" data-origin="shenshou" aria-pressed="false"><b>神手谷</b><small>杂役药童</small></button>' +
              '</div>' +
              '<div class="mp-verdict" id="mpVerdict" aria-live="polite">' +
                '<p class="mv-root">随缘：开局不知灵根好坏，修炼引气后才试得出来。</p>' +
                '<p class="mv-org">青牛镇：镇上就有药铺和集市，好找活干、好卖药材。</p>' +
              '</div>' +
              '<div class="oc-foot"><button type="button" class="btn-ink btn-dai pv5-btn-custom" data-ui="start_custom">以此命格 · 投身此世</button></div>' +
            '</div>' +
          '</section>' +
        '</div>' +
        '<div class="pv5-foot">' +
          '<details class="prologue-saves saves-fold"' + (hasSave ? ' open' : '') + '>' +
            '<summary><span class="sf-left"><b>旧卷续读</b>' + (saveCount ? '<em class="sf-count">' + saveCount + ' 卷在册</em>' : '<em class="sf-hint">暂无旧卷</em>') + '</span><span class="sf-right" aria-hidden="true"><i class="sf-arrow"></i></span></summary>' +
            '<div class="saves-panel"><div class="save-pills">' + saveHtml + '</div></div>' +
          '</details>' +
        '</div>' +
      '</div>' +
      '<div class="pv5-copyright">凡人修仙传 · 同人单机沙盒</div>' +
    '</div>';
  }

  // ==================== 死亡《生平录》与投胎 ====================
  // 仙门测灵仪式（升仙令执事验令后当场以测灵法器勘验，第一次正式点亮具体灵根属性）
  function sectMeasureCardHtml(S, p) {
    const rk = p.rootKey;
    const scenes = {
      four: { colors: ['青', '赤', '黄', '白'], label: '四灵根（伪灵根）', judge: '青、赤、黄、白四道光柱先后亮起，看似颜色齐全，可光芒浑浊、粗细不一，四色灵纹彼此推挤，互不纯粹。执事仙师眼皮微抬，语气淡淡：“四灵根，伪灵根之属。五行驳杂、吸灵迟缓，若无大机缘与灵药堆彻，炼气三四层便是坎。罢了，升仙令乃祖师信物，记名外门，准你入谷。”', extra: '——直到今日，被测灵碑法光照彻周身，你才第一次确切知道自己灵根的名目。原来那些年苦修《长春功》总觉滞涩，根子在这里。' },
      five: { colors: ['青', '赤', '黄', '白', '玄'], label: '五灵根（驳杂）', judge: '五色光柱同时闪烁，像五根互相掐架的蜡烛，光晕比寻常单灵根暗上一大截。执事仙师摇了摇头：“五灵根，驳杂之气太重，引气都费劲，日后筑基更是千难万难。念你持令而来，收作外门弟子，能否出息全看你自己的命。”', extra: '测灵碑前哄笑声极低地散开。你攥紧了拳头——这就是你这一世的起手牌。' },
      triple: { colors: ['青', '白', '玄'], label: '三灵根（真灵根）', judge: '三道清亮的光柱笔直冲起半尺高，颜色纯粹分明。执事仙师素来平静的脸露出一丝笑意：“三灵根，真灵根之资！虽比不得双灵根、天灵根的妖孽，在门中也属可造之材。你不用去外门杂役处混日子了，随执事堂分派正经师承吧。”', extra: '围观的仙门弟子纷纷侧目——踏入仙门第一天，你竟靠着这块木令与自己根骨，拿了个中上开局。' },
      double: { colors: ['青', '白'], label: '双灵根（良才）', judge: '两道澄澈灵柱交相辉映，稳稳立在测灵盘上。执事仙师霍然起身，拈须的手都顿了一下：“双灵根？好！好根骨！不出三十年，门内必添一名筑基修士！你且随我来，我自亲自向掌门禀明，替你择一位有分量的师尊！”', extra: '方才还爱答不理的仙使立刻换了副笑脸。你忽然明白：在这方世界，灵根不只是修炼快慢，更是旁人如何待你的生死簿。' },
      tian: { colors: ['金'], label: '天灵根', judge: '一道纯粹到极致的金色光柱冲天而起，映得整座殿前殿亮如白昼！执事仙师手里的茶盏直接掉在了青砖上：“天、天灵根？！快、快封锁消息！你今日起便是掌门亲传序列！”', extra: '你站在光华中央，恍惚想起前世读过的书——原来真正的天选之子，连仙门长老都要为他失态。' },
      none: { colors: [], label: '无灵根（凡胎）', judge: '测灵盘上法光扫过你的身体，盘上星纹纹丝不动，连一丝微弱的光晕都凝不出来。殿前忽然安静得落针可闻。执事仙师皱起眉：“……咦？令是真的，可你这具躯壳，竟半分灵根都没有？”他掐诀又试了一遍，依旧死寂。“怪哉，持令者怎会是无灵根凡胎……罢，升仙令认令不认人，可仙门玉册不能收一个凡人修道。若你愿意，可在黄枫谷外门执事房挂个杂役名籍，修仙大道，休要指望了。”', extra: '你捧着升仙令换来的黄枫谷杂役木牌，心里五味杂陈——你终于确切知道了答案，只是这答案，不是你想要的那个。' }
    };
    const sc = scenes[rk] || scenes.four;
    const lights = sc.colors.length
      ? sc.colors.map((c, i) => `<span style="display:inline-block;padding:5px 12px;margin:3px;border-radius:20px;font-size:12.5px;font-weight:bold;color:#fff;background:${['#4f7d65','#b44b3e','#b98e35','#7b8088','#3a4f78','#d4a22e'][i] || '#4f7d65'};box-shadow:0 2px 8px rgba(0,0,0,0.14);">${c}色灵纹</span>`).join('')
      : '<span style="display:inline-block;padding:5px 14px;color:#8c8273;font-size:13px;border:1px dashed #b9ab8d;border-radius:20px;">测灵碑一片死寂 · 未起半分光纹</span>';
    return `<div style="background:rgba(255,252,245,0.92);border:1px solid rgba(47,79,79,0.35);border-left:5px solid #2f4f4f;border-radius:6px;padding:16px 20px;margin-bottom:20px;box-shadow:0 4px 16px rgba(47,79,79,0.06);">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
        <b style="font-size:16px;color:#2f4f4f;">【仙门测灵 · 测灵碑前】黄枫谷执事仙师当场勘验</b>
        <span style="font-size:12px;color:#8c8273;">灵根认知：未验 → 已测明</span>
      </div>
      <div style="margin:8px 0 12px;">${lights}</div>
      <div style="font-size:14.5px;line-height:1.95;color:#2b2926;">执事仙师报出的判词是：<b style="color:#a63a2b;font-size:16px;">「${E(sc.label)}」</b><br>${E(sc.judge)}</div>
      <div style="font-size:13px;color:#5b544a;line-height:1.8;margin-top:10px;padding-top:10px;border-top:1px dashed rgba(83,71,52,0.2);">${E(sc.extra)}</div>
      <div style="font-size:12.5px;color:#2f4f4f;margin-top:10px;">✓ 角色档案已正式写入灵根属性：左栏角色卡、修炼页与行囊页此后均显示「${E(sc.label)}」。</div>
    </div>`;
  }

  function renderRebirthPage(S) {
    const pr = S.pendingRebirth;
    const lines = (pr.chronicle || []).slice(0, 28).map(l => `<div class="bio-li"><b>${E(Sref().formatDay(l.day))}</b>${E(l.text)}</div>`).join('');
    return `<div class="rebirth-wrap">
      <div class="bioscroll">
        <div style="display:flex;justify-content:center;"><span class="seal-box" style="width:46px;height:46px;font-size:24px;">终</span></div>
        <h1>生 平 录</h1>
        <div class="bio-sub">${E(pr.name)} · 第 ${pr.lifeNum} 世 · 享年约 ${E(pr.ageText)} 岁 · 越历 ${Sref().yearNumOfDay(pr.deathDay)} 年</div>
        <div class="bio-cause"><b>死因：</b>${E(pr.cause)}<br><span style="font-size:13px;color:#6b5548;">你的魂魄已散，肉身归于尘土。但你埋进土里的东西不会凭空消失，你结下的善缘与恶仇也还在世上，历史的车轮更不会为谁停下。</span></div>
        <h4 style="margin:0 0 8px;font-size:15px;color:#2f4f4f;">此生留于世间的脚印</h4>
        <div class="bio-list">${lines || '<div class="bio-li">这一生平平而起，匆匆而去。</div>'}</div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
          <button class="btn-ghost" data-ui="back_to_prologue_from_death">合上此卷，回到择世页</button>
          <button class="btn-ink btn-zhu" data-ui="do_rebirth">随因果投胎 · 再入轮回（新世界推进 16 年）</button>
        </div>
      </div>
    </div>`;
  }

  function renderRebirthIntro(S) {
    const p = me();
    const originName = (FRX.Data.Nodes[p.location] || {}).name || p.location;
    const recentGraves = S.graves.filter(g => g.deathDay >= S.day - 16 * 365 - 120).slice(0, 6);
    const seenNews = new Set();
    const news = S.worldRumors.filter(r => { const k = (r.text || '').slice(0, 20); if (seenNews.has(k)) return false; seenNews.add(k); return true; }).slice(0, 5);
    return `<div class="rebirth-wrap" style="background:var(--paper);" >
      <div class="bioscroll" style="margin-top:8px;">
        <div style="display:flex;justify-content:center;"><span class="seal-box" style="width:46px;height:46px;font-size:24px;background:#2f4f4f;">生</span></div>
        <h1 style="font-size:34px;">十 六 年 后 · 再 入 红 尘</h1>
        <div class="bio-sub">世界不曾为你倒转一分一秒——你在摇篮里睁开眼的这十六年，人间照旧走着</div>
        <div class="item-row" style="display:block;padding:16px;">
          <div style="font-size:18px;margin-bottom:6px;"><b>${E(p.name)}</b> · 如今十六岁 · 出生地域：${E(originName)}</div>
          <div style="font-size:14px;color:#2f4f4f;margin-bottom:8px;">根骨状态：<b>未验灵根（仙缘未卜）</b><span style="font-size:12.5px;color:#7a6f60;margin-left:10px;">投胎换身，灵根重掷——前世灵根带不过来，这一世是几灵根连你自己也不知道</span></div>
          <div style="font-size:14px;color:#5b544a;line-height:1.85;"><b>乡野传闻（未必作准）：</b>${E(p.rootRumor || '村里没人提过你与仙家的缘分，只当你是个寻常农家孩子。')}<br>
          <span style="font-size:12.5px;color:#7a6f60;">想知道确切答案，去青牛镇服一剂引气散试药自验，或等仙门收徒时登测灵碑。</span></div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin:16px 0;">
          <div style="background:rgba(255,252,245,0.7);padding:12px 14px;border-radius:5px;border:1px solid rgba(83,71,52,0.2);">
            <b style="font-size:13.5px;color:#a63a2b;">这十六年间新立的墓碑</b>
            ${recentGraves.length ? recentGraves.map(g => `<div style="font-size:12.5px;margin-top:6px;color:#5b544a;">${E(g.name)}（${E(g.cause || '').slice(0, 18)}）</div>`).join('') : '<div style="font-size:12.5px;margin-top:6px;color:#7a6f60;">旧识大多尚在人间。</div>'}
          </div>
          <div style="background:rgba(255,252,245,0.7);padding:12px 14px;border-radius:5px;border:1px solid rgba(83,71,52,0.2);">
            <b style="font-size:13.5px;color:#2f4f4f;">近日人间风闻</b>
            ${news.map(r => `<div style="font-size:12.5px;margin-top:6px;color:#5b544a;">${E(r.text.slice(0, 32))}…</div>`).join('') || '<div style="font-size:12.5px;color:#7a6f60;">今年风调雨顺，无甚大事。</div>'}
          </div>
        </div>
        ${S.privateMarks.length ? `<div style="font-size:13px;color:#a63a2b;background:rgba(166,58,43,0.07);padding:10px 12px;border-radius:4px;margin-bottom:16px;">✎ 你的随身手札深处，静静躺着 <b>${S.privateMarks.length}</b> 枚前世用朱笔写下的私人标记——地图上只有你能看懂它们指向哪里。前世埋下的白玉盒也还埋在原处（是否朽坏，挖开才知道）。</div>` : ''}
        <div style="text-align:right;"><button class="btn-ink btn-dai" data-ui="finish_rebirth_intro">以 ${E(p.name)} 之身，踏入这一世</button></div>
      </div>
    </div>`;
  }

  // ==================== 主世界顶栏 ====================
  function crisisStripHtml(S) {
    const p = me();
    const items = [];
    const inStage = !!S.stage;
    if (p.chongwan) {
      const left = Math.max(0, p.chongwan.deadlineDay - S.day);
      items.push(`<span>腹内虫丸蛊毒发作倒计时：<b>${left} 天</b></span>`);
      if (!inStage && left <= 85 && p.location === 'shenshou') items.push(`<button data-ui="jump_stage_mo_antidote">去后屋与墨大夫摊牌</button>`);
    }
    if (p.yindu && p.yindu.revealed) {
      const left = Math.max(0, Math.round(p.yindu.deadlineDay - S.day));
      items.push(`<span>寒毒攻心大限：<b>${left} 天</b>（唯嘉元城墨府暖阳宝玉可解）</span>`);
      if (!inStage && p.location !== 'jiayuan') items.push(`<button data-ui="go_jiayuan_hint">摊开舆图去嘉元城</button>`);
    }
    if (!items.length) return '';
    return `<div class="crisis-strip">${items.join('')}</div>`;
  }

  // Phosphor regular 内联线性图标（MIT，单字重统一，零外链，替代 emoji 功能图标）
  const UI_ICONS = {
    hourglass: '<path d="M200,75.64V40a16,16,0,0,0-16-16H72A16,16,0,0,0,56,40V76a16.07,16.07,0,0,0,6.4,12.8L114.67,128,62.4,167.2A16.07,16.07,0,0,0,56,180v36a16,16,0,0,0,16,16H184a16,16,0,0,0,16-16V180.36a16.09,16.09,0,0,0-6.35-12.77L141.27,128l52.38-39.6A16.05,16.05,0,0,0,200,75.64ZM184,216H72V180l56-42,56,42.35Zm0-140.36L128,118,72,76V40H184Z"/>',
    speakerOn: '<path d="M155.51,24.81a8,8,0,0,0-8.42.88L77.25,80H32A16,16,0,0,0,16,96v64a16,16,0,0,0,16,16H77.25l69.84,54.31A8,8,0,0,0,160,224V32A8,8,0,0,0,155.51,24.81ZM32,96H72v64H32ZM144,207.64,88,164.09V91.91l56-43.55Zm54-106.08a40,40,0,0,1,0,52.88,8,8,0,0,1-12-10.58,24,24,0,0,0,0-31.72,8,8,0,0,1,12-10.58ZM248,128a79.9,79.9,0,0,1-20.37,53.34,8,8,0,0,1-11.92-10.67,64,64,0,0,0,0-85.33,8,8,0,1,1,11.92-10.67A79.83,79.83,0,0,1,248,128Z"/>',
    speakerOff: '<path d="M155.51,24.81a8,8,0,0,0-8.42.88L77.25,80H32A16,16,0,0,0,16,96v64a16,16,0,0,0,16,16H77.25l69.84,54.31A8,8,0,0,0,160,224V32A8,8,0,0,0,155.51,24.81ZM32,96H72v64H32ZM144,207.64,88,164.09V91.91l56-43.55Zm101.66-61.3a8,8,0,0,1-11.32,11.32L216,139.31l-18.34,18.35a8,8,0,0,1-11.32-11.32L204.69,128l-18.35-18.34a8,8,0,0,1,11.32-11.32L216,116.69l18.34-18.35a8,8,0,0,1,11.32,11.32L227.31,128Z"/>',
    textAa: '<path d="M87.24,52.59a8,8,0,0,0-14.48,0l-64,136a8,8,0,1,0,14.48,6.81L39.9,160h80.2l16.66,35.4a8,8,0,1,0,14.48-6.81ZM47.43,144,80,74.79,112.57,144ZM200,96c-12.76,0-22.73,3.47-29.63,10.32a8,8,0,0,0,11.26,11.36c3.8-3.77,10-5.68,18.37-5.68,13.23,0,24,9,24,20v3.22A42.76,42.76,0,0,0,200,128c-22.06,0-40,16.15-40,36s17.94,36,40,36a42.73,42.73,0,0,0,24-7.25,8,8,0,0,0,16-.75V132C240,112.15,222.06,96,200,96Zm0,88c-13.23,0-24-9-24-20s10.77-20,24-20,24,9,24,20S213.23,184,200,184Z"/>',
    coins: '<path d="M184,89.57V84c0-25.08-37.83-44-88-44S8,58.92,8,84v40c0,20.89,26.25,37.49,64,42.46V172c0,25.08,37.83,44,88,44s88-18.92,88-44V132C248,111.3,222.58,94.68,184,89.57ZM232,132c0,13.22-30.79,28-72,28-3.73,0-7.43-.13-11.08-.37C170.49,151.77,184,139,184,124V105.74C213.87,110.19,232,122.27,232,132ZM72,150.25V126.46A183.74,183.74,0,0,0,96,128a183.74,183.74,0,0,0,24-1.54v23.79A163,163,0,0,1,96,152,163,163,0,0,1,72,150.25Zm96-40.32V124c0,8.39-12.41,17.4-32,22.87V123.5C148.91,120.37,159.84,115.71,168,109.93ZM96,56c41.21,0,72,14.78,72,28s-30.79,28-72,28S24,97.22,24,84,54.79,56,96,56ZM24,124V109.93c8.16,5.78,19.09,10.44,32,13.57v23.37C36.41,141.4,24,132.39,24,124Zm64,48v-4.17c2.63.1,5.29.17,8,.17,3.88,0,7.67-.13,11.39-.35A121.92,121.92,0,0,0,120,171.41v23.46C100.41,189.4,88,180.39,88,172Zm48,26.25V174.4a179.48,179.48,0,0,0,24,1.6,183.74,183.74,0,0,0,24-1.54v23.79a165.45,165.45,0,0,1-48,0Zm64-3.38V171.5c12.91-3.13,23.84-7.79,32-13.57V172C232,180.39,219.59,189.4,200,194.87Z"/>'
  };
  function icSvg(key, size = 15) {
    return `<svg class="ui-ic" width="${size}" height="${size}" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true" focusable="false" style="vertical-align:-2px;display:inline-block;flex-shrink:0;">${UI_ICONS[key] || ''}</svg>`;
  }

  function topbarHtml(S) {
    const p = me();
    const hasB = S.world.bottle.ownerUid === p.uid;
    const bMast = Laws().isBottleMastered(S);
    const bottleTag = hasB ? (bMast
      ? `<button class="pill-ink gold bottle-tb-btn" style="cursor:pointer;" title="小绿瓶（已掌握用法）：绿液 ${S.world.bottle.drops}/3 滴，点击细究瓶中玄机" data-ui="open_bottle_mystery">${FRX.UIArt.propMiniImgHtml ? FRX.UIArt.propMiniImgHtml('bottle_plain', 'tb-bottle-ic') : ''}小绿瓶 · 余露 ${S.world.bottle.drops}/3</button>`
      : `<button class="pill-ink bottle-tb-btn bottle-mystery-glow" style="cursor:pointer;" title="小绿瓶：四年前拾来怎么都打不开的绿莹莹小瓶，随身带着总觉不寻常，点这里拿出来细究" data-ui="open_bottle_mystery">${FRX.UIArt.propMiniImgHtml ? FRX.UIArt.propMiniImgHtml('bottle_plain', 'tb-bottle-ic') : ''}小绿瓶 · 未解</button>`) : '';
    const lingTag = S.world.shenxianLing.ownerId === p.uid ? `<span class="pill-ink gold" title="越国七派仙门古令在你身上">${FRX.UIArt.propMiniImgHtml ? FRX.UIArt.propMiniImgHtml('shenxian_ling', 'pill-prop-ic') : ''}升仙令</span>` : '';
    const quhunTag = p.hasQuHun ? `<span class="pill-ink" title="引魂钟控制的铁奴曲魂随身护卫">曲魂</span>` : '';

    return `<header class="topbar">
      <div class="tb-left">
        <span class="seal-box" style="width:30px;height:30px;font-size:16px;">凡</span>
        <span class="tb-logo">山河岁月卷</span>
        <span class="tb-ver" id="versionTag" title="v0.10.1 指引与仙门教学修补：韩立入谷细步与仙门初修六课、十页签教学卡与正典误区文案修正（不含新正典底表变更）">v0.10.1</span>
      </div>
      <div class="tb-center">
        <div class="hourglass" id="hourglassBox" title="时光沙漏：所有岁月流逝统一走世界时钟">
          <span class="hg-ic" style="color:#a63a2b;display:inline-flex;align-items:center;">${icSvg('hourglass', 22)}</span>
          <div>
            <div class="hg-date">${E(Sref().formatDay(S.day))}</div>
            <div class="hg-age">今生第 ${S.lifeNum} 世 · ${Math.floor((S.day - p.birthDay) / 365 * 10) / 10} 岁</div>
          </div>
          <div class="hg-btns">
            <button class="hg-btn" data-ui="time_day" ${S.stage ? 'disabled' : ''}>过 1 日</button>
            <button class="hg-btn" data-ui="time_month" ${S.stage ? 'disabled' : ''}>静修一月</button>
            <button class="hg-btn" data-ui="time_season" ${S.stage ? 'disabled' : ''}>闭关三月</button>
          </div>
        </div>
        ${bottleTag}${lingTag}${quhunTag}<button class="pill-ink tb-rumor-seal ${hasUnreadRumors(S) ? 'has-new' : ''}" style="cursor:pointer;" title="情报识海 · 《听闻录》：听来的真假风声与线索都在这儿（不派任务、不标真假，亮一颗淡墨点表示有新风声）" data-ui="open_journal_rumor">识海${hasUnreadRumors(S) ? '<i class="rumor-ink-dot"></i>' : ''}</button>${(FRX.Engine.Homestead && FRX.Engine.Homestead.ensure(S).letters.some(l => l.delivered)) ? `<button class="pill-ink tb-rumor-seal ${FRX.Engine.Homestead.unreadCount(S) ? 'has-new' : ''}" style="cursor:pointer;" title="山下家里捎来的平安书信与贴心旧物（在信物匣子里永久保存）" data-ui="open_journal_family">家书${FRX.Engine.Homestead.unreadCount(S) ? '<i class="rumor-ink-dot"></i>' : ''}</button>` : ''}
      </div>
      <div class="tb-right">
        <button class="font-switch-btn" data-ui="toggle_sfx" title="开关古风轻音效（水滴、翻书、小瓶灵光、破境钟磬等合成轻音）">${icSvg((FRX.Sfx && FRX.Sfx.isEnabled()) ? 'speakerOn' : 'speakerOff', 14)}${(FRX.Sfx && FRX.Sfx.isEnabled()) ? '音 · 开' : '音 · 静'}</button>
        <button class="font-switch-btn" data-ui="toggle_font" title="切换正文字体：清爽黑体适合长文阅读，古风宋楷更有书卷味">${icSvg('textAa', 15)}${G.fontMode === 'serif' ? '字：宋楷' : '字：黑体'}</button>
        <span class="coin-pill" title="身上盘缠（只读信息，非按钮）">${icSvg('coins', 15)}<span>银 ${p.silver.toFixed(1)} 两${p.spiritStone ? ' · 灵石 ' + p.spiritStone : ''}</span></span>
        <button class="nav-seal-btn ${G.drawer === 'save' ? 'active' : ''}" data-ui="open_save">存读卷匣</button>
      </div>
    </header>`;
  }

  // ==================== 左栏：角色命牌 · 行藏事务导航 · 此地去处 ====================
  function navColHtml(S) {
    const p = me();
    const node = FRX.Data.Nodes[p.location];
    const sc = FRX.Data.Scenes[p.location] || { hotspots: [] };
    const hpPct = Math.max(0, Math.min(100, Math.round((p.hp || 0) / Math.max(1, p.maxHp || 100) * 100)));
    const scPct = Math.max(0, Math.min(100, Math.round(p.shenClarity == null ? 100 : p.shenClarity)));
    let expBarHtml = '';
    if (p.realm === '炼气' && p.layer >= 1 && p.layer < 13 && Laws().LAYER_EXP && Laws().LAYER_EXP[p.layer]) {
      const need = Laws().LAYER_EXP[p.layer];
      const curExp = Math.round(p.exp || 0);
      const pct = Math.max(0, Math.min(100, Math.round(curExp / need * 100)));
      const ready = curExp >= need * 0.85;
      expBarHtml = `<div class="rc-exp-row ${ready ? 'ready' : ''}" title="真元满额 ${Math.round(need)} 点；攒到约 85% 以上即可去修炼面板尝试冲击下一层">
        <div class="rc-exp-label"><span>真元修为 · 冲层</span><b>${curExp} / ${Math.round(need)}</b></div>
        <div class="rc-bar exp"><i style="width:${pct}%"></i></div>
        <div class="rc-exp-tip">${ready ? '✦ 真元已足，去「闭关修炼」冲击下一层！' : '攒到冲关线约还差 ' + Math.max(0, Math.ceil(need * 0.85 - curExp)) + ' 点 · 炼丹服药比纯苦修快得多'}</div>
      </div>`;
    } else if (p.realm === '筑基') {
      const mpPct = Math.max(0, Math.min(100, Math.round((p.mp || 0) / Math.max(1, p.maxMp || 1) * 100)));
      expBarHtml = `<div class="rc-exp-row" title="筑基修士灵力真元（液化法力）">
        <div class="rc-exp-label"><span>筑基真元 · 灵力</span><b>${Math.round(p.mp || 0)} / ${Math.round(p.maxMp || 0)}</b></div>
        <div class="rc-bar exp"><i style="width:${mpPct}%"></i></div>
        <div class="rc-exp-tip">已铸道基 · 真元温养与灵力回复可去「修炼」面板闭关或服丹增进</div>
      </div>`;
    } else if (p.realm === '凡人' || !p.layer) {
      expBarHtml = `<div class="rc-exp-row mortal"><div class="rc-exp-tip">尚未正式引气入体 · 去修炼面板可零成本「吐纳感气」</div></div>`;
    }
    const badges = [];
    if (S.world.bottle.ownerUid === p.uid) badges.push(Laws().isBottleMastered(S) ? `<button class="pill-ink gold" style="cursor:pointer;border:1px solid rgba(155,123,62,0.45);" data-ui="open_bottle_mystery" title="小绿瓶已掌握催药秘法：绿液 ${S.world.bottle.drops}/3 滴（点按查看）">${FRX.UIArt.propMiniImgHtml ? FRX.UIArt.propMiniImgHtml('bottle_plain', 'pill-prop-ic') : ''}小绿瓶 ${S.world.bottle.drops}/3</button>` : `<button class="pill-ink" style="cursor:pointer;background:rgba(91,150,114,0.14);border:1px solid rgba(67,120,88,0.4);color:#1f4d38;" data-ui="open_bottle_mystery" title="小绿瓶：四年前拾得，至今没摸透用途——点按拿出来细究">${FRX.UIArt.propMiniImgHtml ? FRX.UIArt.propMiniImgHtml('bottle_plain', 'pill-prop-ic') : ''}小绿瓶 · 点我细究</button>`);
    if (FRX.Engine.Martial && FRX.Engine.Martial.knowCount(p) > 0) badges.push(`<span class="pill-ink" title="${E(FRX.Engine.Martial.summaryLine(p))}">武艺 ${FRX.Engine.Martial.knowCount(p)} 门 · 体力 ${Math.round((p.martial || {}).stamina || 100)}</span>`);
    if (S.world.shenxianLing.ownerId === p.uid) badges.push(`<span class="pill-ink gold">${FRX.UIArt.propMiniImgHtml ? FRX.UIArt.propMiniImgHtml('shenxian_ling', 'pill-prop-ic') : ''}升仙令</span>`);
    if (p.hasQuHun) badges.push(`<span class="pill-ink">曲魂</span>`);
    const gd = FRX.Engine.Guide ? FRX.Engine.Guide.computeGuide(S) : null;
    const fs = gd ? gd.featureState : { groups: { jobs: { open: true }, journal: { open: true }, wild: { open: true } } };
    const targetNav = gd && gd.flowData ? gd.flowData.targetNav : '';
    const loreSt = (FRX.Engine.Lore && FRX.Engine.Lore.getLoreState) ? FRX.Engine.Lore.getLoreState(S) : { unlockedCount: 0, total: 12 };
    const canFarmHere = p.location === 'shenshou' || p.location === 'wuli';
    const targetCardNav = gd && gd.flowData ? (gd.flowData.targetCard || '') : '';
    const martialKnown = (p.martial && p.martial.skills) ? Object.keys(p.martial.skills).length : 0;
    // 一级核心高频入口：手册、修炼、药田、风华录、行藏行囊；武艺与识海（顶栏已有入口）收入更多事务（指引目标会自动提回一级）
    const navItems = [
      { ui: 'open_guide', icon: '卷', title: '求生手册 · 细步', sub: gd ? (gd.isHanMode ? gd.volLabel : '凡人起步指引') : '求生全脉络', drawer: 'guide', group: 'core' },
      { ui: 'nav_cultivate', cardKey: 'cultivate', icon: '丹', title: '修炼 · 吐纳炼丹', sub: '静室冲层 · 开炉炼药', drawer: 'cultivate', group: 'core' },
      { ui: 'nav_farm', cardKey: 'farm', icon: '田', title: '药田 · 百草农事', sub: canFarmHere ? '浇水配肥 · 收获灵药' : '人在外乡 · 回谷可料理', drawer: 'farm', group: 'core', disabled: !canFarmHere },
      { ui: 'open_lore_book', icon: '志', title: '行路图 · 原著风华', sub: '六程行路 · 名场面 ' + loreSt.unlockedCount + '/' + loreSt.total, drawer: 'guide', group: 'core' },
      { ui: 'open_bag', icon: '囊', title: '行藏 · 行囊', sub: '丹药法器 · 灵植信件', drawer: 'bag', group: 'core' },
      { ui: 'open_jobs', icon: '榜', title: '差事榜 · 委托', sub: (fs.groups.jobs && !fs.groups.jobs.open) ? '接活挣盘缠 · 首株灵药开启' : '宗门与坊市杂活 · 挣盘缠', drawer: 'jobs', group: 'jobs' },
      { ui: 'open_martial', icon: '武', title: '武艺 · 拳脚刀剑', sub: martialKnown ? ('已通 ' + martialKnown + ' 门武艺') : '凡人拳脚 · 近战护身', drawer: 'cultivate', group: 'fold' },
      { ui: 'open_journal', icon: '闻', title: '识海 · 听闻录', sub: (S.playerRumors || []).length ? ('已收 ' + S.playerRumors.length + ' 条风声') : '听风声辨真假', drawer: 'journal', dot: hasUnreadRumors(S), group: 'fold' }
    ];
    const renderNavBtn = (n) => {
      const isOn = n.ui === 'open_lore_book' ? (G.drawer === 'guide' && S.flags && S.flags.guideTab === 'lore')
        : (n.ui === 'open_guide' ? (G.drawer === 'guide' && !(S.flags && S.flags.guideTab === 'lore'))
          : n.cardKey === 'cultivate' ? (G.drawer === 'cultivate' && !(S.flags && S.flags.cultivateTab === 'martial'))
          : n.ui === 'open_martial' ? (G.drawer === 'cultivate' && !!(S.flags && S.flags.cultivateTab === 'martial'))
          : G.drawer === n.drawer);
      const isFocus = (targetNav && targetNav === n.ui) || (n.cardKey && targetCardNav === n.cardKey);
      const attrs = n.cardKey ? ('data-card="' + E(n.cardKey) + '" data-nav="' + E(n.ui) + '"') : ('data-ui="' + n.ui + '"');
      return `<button type="button" class="nav-menu-btn ${isOn ? 'active' : ''} ${isFocus ? 'nav-guide-focus' : ''}" ${attrs}${n.disabled ? ' disabled' : ''}>
      <span class="nmb-seal">${n.icon}</span>
      <span class="nmb-txt"><b>${E(n.title)}${n.dot ? '<i class="nmb-dot"></i>' : ''}${isFocus ? '<em class="nmb-now-tag">指引</em>' : ''}</b><small>${E(n.sub)}</small></span>
    </button>`;
    };
    const coreNav = navItems.filter(n => n.group === 'core' || targetNav === n.ui || (n.group === 'jobs' && fs.groups.jobs.open) || (n.group === 'journal' && fs.groups.journal.open));
    const foldedNav = navItems.filter(n => coreNav.indexOf(n) < 0);
    const navHtml = coreNav.map(renderNavBtn).join('') + (foldedNav.length ? `<details class="fold-nav">
      <summary><b class="fn-title">更多事务（已收起 ${foldedNav.length} 项）<i class="fn-caret">▾</i></b><span>可提前点开用</span></summary>
      <div style="display:flex;flex-direction:column;gap:6px;margin-top:6px;">${foldedNav.map(renderNavBtn).join('')}</div>
    </details>` : '');

    const spotsHtml = (sc.hotspots || []).map(h => `<button class="place-link" data-hot="${E(h.action)}" data-hotdata="${E(h.data || '')}" title="${E(h.hint || '')}">
      <span class="pl-name">${E(h.label)}</span><span class="pl-hint">${E(h.hint || '前往查看')}</span>
    </button>`).join('');

    const quickMapHtml = Object.values(FRX.Data.Nodes).map(n => `<button class="place-link map-link ${p.location === n.id ? 'is-here' : ''}" data-ui="map_jump_node" data-node="${n.id}">
      <span class="pl-name">${E(n.name)}</span><span class="pl-hint">${p.location === n.id ? '你正在此地' : '在舆图中查看路程与盘缠'}</span>
    </button>`).join('');

    return `<aside class="nav-col">
      <div class="role-card">
        <div class="rc-hero">
          <div class="rc-avatar">${FRX.UIArt.portraitSVG(p.isHanLi ? 'hanli' : 'custom', 'normal')}</div>
          <div class="rc-hero-txt">
            <div class="rc-top"><span class="rc-name">${E(p.name)}</span><span class="rc-realm">${E(Laws().realmLabel(p))}</span></div>
          </div>
        </div>
        <div class="rc-root-line"><span class="rc-root">${E(Laws().rootStatusText(p))}</span><span class="rc-loc-tag">${E(FRX.Data.Nodes && FRX.Data.Nodes[p.location] ? FRX.Data.Nodes[p.location].name : (p.location || ''))}</span></div>
        ${badges.length ? '<div class="rc-badges">' + badges.join('') + '</div>' : ''}
        <div class="rc-bars">
          <div class="rc-bar-row"><span>气血</span><div class="rc-bar hp"><i style="width:${hpPct}%"></i></div><em>${Math.round(p.hp)}/${Math.round(p.maxHp)}</em></div>
          <div class="rc-bar-row"><span>神清</span><div class="rc-bar sc"><i style="width:${scPct}%"></i></div><em>${scPct}</em></div>
        </div>
        ${expBarHtml}
        <div class="rc-substats">神识 ${Math.round(p.spiritSense || 0)} · 丹毒 ${Math.round(p.danZha || 0)}${p.realm === '炼气' && p.layer ? ' · ' + E(Laws().realmLabel(p)) : ''}</div>
        ${p.hasQuHun ? `<div class="rc-quhun-card" title="铁奴曲魂：以引魂钟驱使的失魂铁奴，力大无穷、不知痛楚"><div class="rc-qh-avatar">${FRX.UIArt.portraitSVG('quhun', 'normal')}</div><div><b>曲魂（铁奴）听命随行</b><p>高大沉默的武仆寸步不离。偶尔替他掸去肩上灰尘，总觉得他眉宇间有一丝说不出的熟悉……</p></div></div>` : ''}
      </div>
      <div class="nav-menu">${navHtml}</div>
      <div class="place-box">
        <div class="place-head">${G.tab === 'map' ? '舆图速览 · 越国山河' : '此地去处 · 点选直达'}</div>
        <div class="place-list">${G.tab === 'map' ? quickMapHtml : (spotsHtml || '<div class="life-empty" style="padding:8px 2px;">此地暂无特别去处。</div>')}</div>
      </div>
    </aside>`;
  }

  // ==================== 此地此景 ====================
  function sceneViewHtml(S) {
    const p = me();
    const node = FRX.Data.Nodes[p.location];
    const sc = FRX.Data.Scenes[p.location] || { title: node.name, art: node.kind === 'city' ? 'mansion' : node.kind, hotspots: [] };
    const artKind = p.location === 'jiayuan' ? 'mansion' : (sc.art || 'valley');
    const acts = FRX.UIScene.buildActionCards(S);
    const lastLog = S.journal.lifeEntries[0];

    const proses = {
      shenshou: (p.name === '韩立' || p.identity === 'hanli')
        ? ((p.moDoubt || 0) >= 35
            ? '谷中云雾湿衣，百草叶尖凝着晨露。溪水绕过青瓦药庐，后屋的烟囱依旧冒着细细的烟——只是如今你每次望见后屋的门窗，指尖都会下意识攥紧袖口。'
            : '谷中云雾湿衣，百草叶尖凝着晨露。溪水绕过青瓦药庐，远处后屋飘来师父熬药的清苦香气。这谷里的日子清苦是清苦，可师父给的饭是热的，教的口诀也是真的。')
        : '谷中云雾湿衣，百草叶尖凝着晨露。溪水绕过青瓦药庐，远处后屋的烟囱冒着细细的烟。七玄门神手谷百草园，四季药香不断。',
      qingniu: '青石板长街人来人往，药铺的苦香、铁匠铺的火星与茶棚里的醒木声混在一处。凡人过日子只求个温饱，可南来北往的流言里，藏着另一个世界的门缝。',
      caimen: S.world.wolfWar.state === 'erupted'
        ? '浓烟正从断魂坡方向滚滚升起，四处都是兵刃撞击和喊杀声，七玄门已经到了生死存亡的关口！'
        : '彩霞山主峰巍峨，演武场上弟子呼喝震天。门墙之外，野狼帮的探子在暗处来来往往；门墙之内，长老们的争斗也从没停过。',
      wuli: '茅檐低小，溪上青青草。穷山沟的黄昏总是来得很早，炊烟从各家土屋顶上升起，带着柴火与粟米粥的香气。',
      jiayuan: '越国南部第一大城，朱门酒肉与市井叫卖声交织。城心偏南那堵高高的白墙黛瓦，便是墨府——高墙之内，有你需要的东西，也有看不见的刀。',
      taiNan: '青溪绕谷，布棚连绵十里。灵石碰撞的脆响、丹药与铁锈混杂的气息、茶肆里压低了嗓门的密谈——在凡人眼里这里是妖仙鬼怪的聚集地，在你眼里却是仙途真正铺开的第一张市井百图。规矩护得住谷内太平，护不住山外夜路。',
      huangfeng: S.sectId === 'huangfeng'
        ? '太岳山脉群峰如碧浪奔涌，黄枫如火点缀云海。仙家宫阙藏在半山腰的云雾里，百药园的药香与执事殿的钟声交织成你今后的日常。站在这里再回头看，当年的神手谷已是千里之外的旧梦。'
        : '太岳山脉层峦叠嶂，黄枫林漫山遍野如赤霞铺地。护山大阵隐现云间，黄枫谷三字在越国修仙界重逾千斤——不知多少散修穷尽一生，只为够到这道山门的门槛。'
    };

    const kvUrl = (p.location === 'shenshou' && FRX.UIArt && FRX.UIArt.SCENE_KV_SHENSHOU) ? FRX.UIArt.SCENE_KV_SHENSHOU : '';
    const kvPos = { openFarm: [36, 80], openRoom: [47, 64], openMoHouse: [70, 25], openBackHill: [85, 65] };
    const hotspotsHtml = (sc.hotspots || []).map(h => {
      const pos = (kvUrl && kvPos[h.action]) ? kvPos[h.action] : [h.x, h.y];
      return `<button class="hotspot" style="left:${pos[0]}%;top:${pos[1]}%;" data-hot="${E(h.action)}" data-hotdata="${E(h.data || '')}">${E(h.label)}<span class="hs-tip">${E(h.hint || '')}</span></button>`;
    }).join('');

    return `
      <div class="view-tabs">
        <button class="vtab active" data-ui="tab_scene">此地此景</button>
        <button class="vtab" data-ui="tab_map">山河舆图</button>
        ${FRX.UIScene.offerAscendAvailable(S) ? `<button class="btn-sm zhu" style="margin-left:14px;padding:6px 12px;font-size:13px;" data-ui="ascend_choice">仙门测灵 · 入派或结卷</button>` : ''}
        <span class="loc-breadcrumb">身在 · ${E(node ? node.name : p.location)}</span>
      </div>
      <div class="scroll-painting ${kvUrl ? 'has-scene-kv' : ''} season-${(S.date && S.date.month) ? (Math.floor(((S.date.month - 1) % 12 + 12) % 12 / 3) + 1) : 2}">
        ${kvUrl ? '<img class="scene-kv-img" src="' + kvUrl + '" alt="神手谷晨雾">' : FRX.UIArt.sceneSVG(artKind)}
        <div class="painting-title">
          <div class="vtitle">${E(kvUrl ? sc.title.split(' · ')[0] : sc.title)}</div>
          <div class="vsub">${kvUrl ? '药庐百草' : E(node ? node.faction : '')}</div>
        </div>
        <div class="painting-meta">
          <span class="pill-ink">灵气浓度 ${node ? node.qi : 1.0}</span>
          ${S.world.wolfWar.state === 'erupted' ? '<span class="pill-ink warn">山下激战正酣</span>' : ''}
          ${S.flags.sawHanSecret ? '<span class="pill-ink warn">心中藏着一个秘密</span>' : ''}
        </div>
        <div class="stage-character">${FRX.UIArt.portraitSVG(p.isHanLi ? 'hanli' : 'custom', p.hp < p.maxHp * 0.35 ? 'hurt' : 'normal')}</div>
        <div class="character-name-tag">${E(p.name)} · ${E(Laws().realmLabel(p))}</div>
        ${hotspotsHtml}
        <div class="mist-band"></div>
      </div>
      <div class="scene-prose">
        <span>${E(proses[p.location] || node.desc || '')}</span>${p.location === 'shenshou' && (p.moDoubt || 0) < 35 ? '<span class="quote-inline">春有百花秋有月，夏有凉风冬有雪。</span>' : '<span class="quote-inline">天地不仁，以万物为刍狗。</span>'}
        ${retreatBriefHtml(S)}
      </div>
      ${mobileFocusBarHtml(S)}
      ${FRX.UIScene.eightDayMainCardHtml ? FRX.UIScene.eightDayMainCardHtml(S) : ''}
      ${FRX.UIScene.sectCourseMainCardHtml ? FRX.UIScene.sectCourseMainCardHtml(S) : ''}
      <div class="section-head"><h3>当下可做之事</h3><span>日常经营直接做 · 剧情关口会先弹行前确认卡</span></div>
      ${(() => {
        const gd2 = FRX.Engine.Guide ? FRX.Engine.Guide.computeGuide(S) : null;
        const fs2 = gd2 ? gd2.featureState : { groups: { wild: { open: true } } };
        const targetCard = gd2 && gd2.flowData ? gd2.flowData.targetCard : '';
        // 主显只放 4 张核心卡（当前指引目标卡优先置顶），其余收进「更多去处」折叠组，首屏永远清爽两排
        const priorityKeys = [];
        if (targetCard) priorityKeys.push(targetCard);
        ['farm', 'cultivate', 'moHouse', 'martial'].forEach(k => { if (priorityKeys.length < 4 && priorityKeys.indexOf(k) < 0) priorityKeys.push(k); });
        const mainActs = [];
        priorityKeys.forEach(k => {
          const found = acts.find(a => a.key === k);
          if (found && mainActs.length < 4) mainActs.push(found);
        });
        acts.forEach(a => { if (mainActs.length < 4 && mainActs.indexOf(a) < 0) mainActs.push(a); });
        const foldActs = acts.filter(a => mainActs.indexOf(a) < 0);
        const gateKeys = { ambush_ouyang: 1, enter_war: 1, yanHall: 1 };
        const renderAct = (a) => {
          const isGate = !!gateKeys[a.key] || /剧情关口/.test(a.title || '');
          const metaArr = (a.meta || []).slice(0, 2);
          if (a.danger && !metaArr.some(m => m.indexOf('凶险') >= 0)) metaArr.unshift('凶险');
          if (isGate && !metaArr.some(m => m.indexOf('关口') >= 0)) metaArr.push('剧情关口');
          const shownMeta = metaArr.slice(0, 3);
          const gateTagHtml = gateKeys[a.key] ? '<i class="gate-tag">剧情关口</i>' : '';
          return `<button type="button" class="act-card ${a.danger ? 'danger' : ''} ${a.special ? 'special' : ''} ${isGate ? 'is-gate' : ''} ${a.key === targetCard ? 'guide-focus' : ''}" data-card="${E(a.key)}">
          <div class="ac-title"><span>${gateTagHtml}${E(a.title)}</span>${a.key === targetCard ? '<span class="ac-badge guide-badge">指引这步</span>' : (a.badge ? `<span class="ac-badge">${E(a.badge)}</span>` : '')}</div>
          <div class="ac-sub" title="${E(a.sub || '')}">${E(a.sub)}</div>
          ${shownMeta.length ? '<div class="ac-meta">' + shownMeta.map(m => '<span>' + E(m) + '</span>').join('') + '</div>' : ''}
        </button>`;
        };
        return `<div class="action-grid">${mainActs.map(renderAct).join('')}</div>
        ${foldActs.length ? `<details class="fold-cards"><summary>更多去处（${foldActs.map(a => E(a.title.split(' · ')[0])).join('、')}）▾ <span>达成炼丹/种田小目标后开启，也可现在提前去</span></summary><div class="fold-grid" style="margin-top:8px;">${foldActs.map(renderAct).join('')}</div></details>` : ''}`;
      })()}
      ${lastLog ? `<div class="last-journal" title="${E(lastLog.text)}">【${E(Sref().formatDay(lastLog.day))}】${E(lastLog.text)}</div>` : ''}
    `;
  }

  // ==================== 山河舆图 ====================
  function mapViewHtml(S) {
    const p = me();
    const nodes = Object.values(FRX.Data.Nodes);
    // 连线折线路径点（略微弯曲的山路感）
    const edges = FRX.Data.Links.map(lk => {
      const a = FRX.Data.Nodes[lk.a], b = FRX.Data.Nodes[lk.b];
      const mx = (a.x + b.x) / 2 + (a.y - b.y) * 0.08, my = (a.y + b.y) / 2 - 18;
      return `<path d="M${a.x},${a.y} Q${mx},${my} ${b.x},${b.y}" stroke="#8f8168" stroke-width="2.2" stroke-dasharray="5 4" fill="none" opacity="0.7"/>`;
    }).join('');

    const sel = G.selectedNode && FRX.Data.Nodes[G.selectedNode] ? FRX.Data.Nodes[G.selectedNode] : null;
    const calc = sel ? FRX.Data.calcTravel(p.location, sel.id, G.travelMode) : null;
    const calcCart = sel ? FRX.Data.calcTravel(p.location, sel.id, 'cart') : null;
    const calcHorse = sel ? FRX.Data.calcTravel(p.location, sel.id, 'horse') : null;

    // 私人标记与玉盒点
    const markCounts = {};
    S.privateMarks.forEach(m => { markCounts[m.node] = (markCounts[m.node] || 0) + 1; });
    const stashCounts = {};
    S.stashes.filter(s => !s.opened).forEach(st => { stashCounts[st.node] = (stashCounts[st.node] || 0) + 1; });
    const rumorPinCounts = {};
    (S.playerRumors || []).forEach(r => { if (r.mapPinned) { const nid = r.pinnedNode || r.nodeId || 'qingniu'; rumorPinCounts[nid] = (rumorPinCounts[nid] || 0) + 1; } });

    const nodeSvg = nodes.map(n => {
      const here = p.location === n.id;
      const selFlag = sel && sel.id === n.id;
      const isWar = n.id === 'caimen' && S.world.wolfWar.state === 'erupted';
      const fill = here ? '#a63a2b' : (selFlag ? '#2f4f4f' : '#f7f1e3');
      const txtColor = here || selFlag ? '#f7f1e3' : '#2b2926';
      return `<g class="map-node" data-mapnode="${n.id}" transform="translate(${n.x},${n.y})">
        <circle class="node-ring" r="${here ? 26 : 20}" fill="${fill}" stroke="${isWar ? '#c93822' : '#6b5d45'}" stroke-width="${isWar ? 4 : 2.5}" style="${isWar ? 'filter:drop-shadow(0 0 12px rgba(220,60,30,0.8))' : ''}"/>
        <text y="6" text-anchor="middle" font-size="14" fill="${txtColor}" font-family="serif" font-weight="bold">${E(n.name.slice(0, 1))}</text>
        <rect x="-44" y="27" width="88" height="24" rx="3" fill="rgba(246,240,226,0.93)" stroke="rgba(83,71,52,0.35)"/>
        <text y="43" text-anchor="middle" font-size="13" fill="#2b2926" font-family="serif" font-weight="bold">${E(n.name)}</text>
        <text y="-29" text-anchor="middle" font-size="11" fill="#5b544a" font-family="sans-serif">${E((n.shortFaction || n.faction).slice(0, 10))}</text>
        ${markCounts[n.id] ? `<g transform="translate(18,-20)"><rect x="-5" y="-10" width="14" height="16" fill="#a63a2b"/><text x="2" y="2" font-size="10" text-anchor="middle" fill="#fff">${markCounts[n.id]}</text></g>` : ''}
        ${stashCounts[n.id] ? `<circle cx="28" cy="12" r="7" fill="#e8d59c" stroke="#9b7b3e" stroke-width="1.5"/>` : ''}
        ${rumorPinCounts[n.id] ? `<circle class="map-rumor-pin" cx="-25" cy="20" r="6" fill="#7c7668" stroke="#f7f1e3" stroke-width="1.6" opacity="0.88"><title>《听闻录》里你亲手标下的淡墨小点（私人记号，非精确坐标）</title></circle>` : ''}
      </g>`;
    }).join('');

    // 路线高亮
    let routePath = '';
    if (sel) {
      const fp = FRX.Data.findPath(p.location, sel.id);
      if (fp && fp.nodes.length > 1) {
        let d = '';
        for (let i = 0; i < fp.nodes.length - 1; i++) {
          const a = FRX.Data.Nodes[fp.nodes[i]], b = FRX.Data.Nodes[fp.nodes[i + 1]];
          d += `M${a.x},${a.y} L${b.x},${b.y} `;
        }
        routePath = `<path d="${d}" stroke="#a63a2b" stroke-width="4.5" fill="none" opacity="0.72"/>`;
      }
    }

    return `
      <div class="view-tabs">
        <button class="vtab" data-ui="tab_scene">此地此景</button>
        <button class="vtab active" data-ui="tab_map">山河舆图</button>
        <span class="loc-breadcrumb">山河辽阔，咫尺天涯——赶路必须花真实天数与盘缠</span>
      </div>
      ${FRX.UIScene.eightDayMainCardHtml ? FRX.UIScene.eightDayMainCardHtml(S) : ''}
      <div class="map-wrap">
        <svg class="map-svg" viewBox="0 0 1000 540" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="mapPaper" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#efe6d1"/><stop offset="0.55" stop-color="#e9dec6"/><stop offset="1" stop-color="#e3d6bc"/></linearGradient>
            <linearGradient id="mtFar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fa9a0" stop-opacity="0.42"/><stop offset="1" stop-color="#b8c8bd" stop-opacity="0.06"/></linearGradient>
            <linearGradient id="mtNear" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5f8177" stop-opacity="0.45"/><stop offset="1" stop-color="#9db4a8" stop-opacity="0.08"/></linearGradient>
          </defs>
          <rect width="1000" height="540" fill="url(#mapPaper)"/>
          <!-- 水墨青绿远峰叠嶂（浓淡两远层） -->
          <g fill="url(#mtFar)">
            <path d="M-10,170 L35,118 L68,140 L118,82 L152,122 L205,62 L258,126 L312,88 L368,138 L430,95 L486,132 L552,74 L616,126 L676,92 L738,136 L804,78 L868,122 L930,88 L1010,132 L1010,0 L-10,0Z"/>
            <path d="M-10,470 L42,422 L95,450 L162,396 L226,446 L296,418 L356,464 L442,432 L518,470 L604,420 L682,458 L766,404 L842,446 L918,398 L1010,436 L1010,540 L-10,540Z" opacity="0.7"/>
          </g>
          <g fill="url(#mtNear)">
            <path d="M-10,190 L48,152 L96,176 L158,128 L212,170 L278,146 L336,184 L402,156 L462,188 L462,232 Q300,200 120,218 L-10,222Z"/>
          </g>
          <!-- 越境大河：双线水墨水脉 -->
          <path d="M-20,238 Q140,272 290,336 T600,404 T1020,332" stroke="#9fb7ae" stroke-width="20" fill="none" opacity="0.28" stroke-linecap="round"/>
          <path d="M-20,238 Q140,272 290,336 T600,404 T1020,332" stroke="#f6f1e4" stroke-width="4" fill="none" opacity="0.72" stroke-linecap="round"/>
          <!-- 远域虚影（移至边角避让地名签） -->
          <text x="742" y="44" font-size="18" fill="#5f7d73" opacity="0.55" font-family="serif" letter-spacing="5">越国北境 · 仙门腹地</text>
          <text x="610" y="524" font-size="13" fill="#7d8f86" opacity="0.65" font-family="serif" letter-spacing="4">南部十万荒山 · 乱星海远隔</text>
          ${edges}
          ${routePath}
          ${nodeSvg}
          <!-- 朱笔私标图例 -->
          <g transform="translate(24,492)">
            <rect x="0" y="-12" width="14" height="16" fill="#a63a2b"/><text x="22" y="1" font-size="13" fill="#5b544a" font-family="serif">朱笔私标（仅你可见，跨世保留）</text>
            <circle cx="235" cy="-4" r="7" fill="#e8d59c" stroke="#9b7b3e"/><text x="250" y="1" font-size="13" fill="#5b544a" font-family="serif">未掘白玉盒</text>
          </g>
        </svg>
      </div>
      ${sel ? `<div class="travel-panel">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
          <div>
            <b style="font-size:19px;">${E(p.name)} 当前在「${E(FRX.Data.Nodes[p.location].name)}」 → 欲往「${E(sel.name)}」</b>
            <div style="font-size:13px;color:#5b544a;margin-top:5px;line-height:1.7;">${E(sel.desc)}</div>
          </div>
          <button class="btn-ghost" data-ui="close_map_sel" style="flex-shrink:0;white-space:nowrap;align-self:flex-start;">取消选点</button>
        </div>
        ${sel.id === p.location ? '<p style="color:#8c8273;font-size:13.5px;">你已在此地，无需赶路。</p>' : (() => {
          const w = FRX.Data.calcTravel(p.location, sel.id, 'walk');
          const c = FRX.Data.calcTravel(p.location, sel.id, 'cart');
          const h = FRX.Data.calcTravel(p.location, sel.id, 'horse');
          const mk = (m, o, title, sub) => `<button class="act-card ${G.travelMode === m ? 'special' : ''}" data-travelmode="${m}">
            <span class="ac-title">${title} · ${o.days} 天 / ${o.coin} 两</span><span class="ac-sub">${sub}</span></button>`;
          const longHaul = FRX.Data.routeHasLongHaul(w.path);
          const fl = longHaul ? FRX.Data.calcTravel(p.location, sel.id, 'fly') : null;
          const canFly = Laws().effCombatLayer(p) >= 1;
          return `<div class="travel-routes" style="${longHaul ? 'grid-template-columns:repeat(auto-fit,minmax(170px,1fr));' : ''}">
            ${mk('walk', w, '步行翻山', '最省盘缠，一路上日晒雨淋，耗时最长')}
            ${mk('cart', c, longHaul ? '商队结伴跨州' : '雇骡车官道', '稍快些，路上有车顶遮风挡雨，跨州商队结伴更安全')}
            ${mk('horse', h, '骑快马加鞭', '赶路快但食宿草料贵，长途可快马换乘')}
            ${longHaul ? (canFly ? mk('fly', fl, '御器乘风', '炼气修士催动法器凌空飞渡，朝发夕至且避开山路盗匪') : '<div class="act-card" style="opacity:.62;cursor:not-allowed;"><span class="ac-title">御器乘风 · 凡人不可用</span><span class="ac-sub">须引气入体炼气一层以上方能御器飞行，请先选择车马或步行跨州</span></div>') : ''}
          </div>
          <div style="margin-top:12px;display:flex;justify-content:space-between;align-items:center;">
            <span style="font-size:13px;color:#5b544a;">选定「${E(calc.label)}」：耗时 <b>${calc.days} 天</b>，路上盘缠约 <b>${calc.coin} 两</b>（你现有 ${p.silver.toFixed(1)} 两）${p.yindu && p.yindu.revealed ? '<b style="color:#a63a2b;margin-left:8px;">身负寒毒，请务必算清路上往返时日！</b>' : ''}</span>
            <button class="btn-ink btn-zhu" data-ui="start_travel" data-to="${sel.id}" style="padding:9px 20px;font-size:15px;">启程赶路（耗 ${calc.days} 日）</button>
          </div>`;
        })()}
      </div>` : `<div class="scene-prose map-empty-prose">在舆图上<b>点选一处地名</b>即可查看路程、盘缠与启程方式。地图上闪烁红光的地方是正在打仗的是非之地；旗角小朱标与金圆点是你前世或此生埋下的秘密。<br><span style="color:#7d7264;font-size:13px;">当前越国七大仙门格局：掩月宗、黄枫谷、灵兽山、清虚门、化刀坞、天阙堡、巨剑门——它们远在越国腹地，不是你今天走两天就能摸到的门槛。魔道六宗（魔焰门、天煞宗、合欢宗、御灵宗、鬼灵门、千幻宗）则在更远的远方虎视眈眈。</span></div>`}
    `;
  }

  // ==================== 情境戏台 ====================
  function theatreHtml(S) {
    const view = Stages().render(S);
    if (!view) { S.stage = null; return ''; }
    const playerKey = me().isHanLi ? 'hanli' : 'custom';
    const leftPose = view.playerPose || 'normal';
    const rightRaw = view.npcUid || view.folkId || view.portraitKey || null;
    const rightName = (view.npcUid && S.people[view.npcUid]) ? S.people[view.npcUid].name : (view.folkId ? (String(view.title || '').split(' · ')[0]) : '');
    const artMap = { mo_room: 'interior', battlefield: 'war', manor_night: 'night', war: 'war', valley: 'valley', manor_interior: 'manor_interior' };
    const bgArt = artMap[view.art] || view.art || 'valley';
    // 精绘场景底图优先（与药田/前情插画画风同源），不再叠扁平简笔画小屋
    const illus = (FRX.UIArt && FRX.UIArt.STORY_ILLUS) || {};
    const bgPhoto = (bgArt === 'valley' || bgArt === 'shenshou' || view.art === 'valley') ? (FRX.UIArt && FRX.UIArt.SCENE_KV_SHENSHOU)
      : (bgArt === 'interior' || bgArt === 'manor_interior') ? illus.bottle
      : bgArt === 'sect' ? illus.chosen
      : bgArt === 'village' ? illus.departure
      : bgArt === 'town' ? illus.town : '';

    const barsHtml = view.bars && view.bars.length ? `<div class="versus-bars">${view.bars.map(b => {
      const pct = Math.max(0, Math.min(100, (b.hp / (b.maxHp || 1)) * 100));
      const mpPct = b.maxMp > 0 ? Math.max(0, Math.min(100, (b.mp / b.maxMp) * 100)) : 0;
      const sh = b.shield || 0;
      const shPct = sh > 0 ? Math.max(6, Math.min(100, Math.round(sh / Math.max(1, b.maxHp * 0.5) * 100))) : 0;
      return `<div class="bar-row${b.soul ? ' soul-bar' : ''}">
        <div class="bar-label"><span>${E(b.label)}</span><span>${Math.round(b.hp)} / ${Math.round(b.maxHp)}</span></div>
        <div class="bar-track"><div class="bar-fill ${b.soul ? 'soul' : (b.isDays ? 'warn' : '')}" style="width:${pct}%"></div></div>
        ${b.maxMp > 0 ? `<div class="bar-track bar-mp-track" style="margin-top:3px;height:4px;"><div class="bar-fill mp" style="width:${mpPct}%"></div></div>` : ''}
        ${sh > 0 ? `<div class="bar-shield-row"><span class="bs-tag">护体盾</span><div class="bar-track shield-track"><div class="bar-fill shield" style="width:${shPct}%"></div></div><em>${sh}</em></div>` : ''}
      </div>`;
    }).join('')}</div>` : '';

    return `<div class="stage-theatre">
      <div style="display:flex;justify-content:space-between;align-items:center;padding:2px 2px 0;">
        <div style="display:flex;align-items:center;gap:10px;">
          <span class="seal-box" style="width:26px;height:26px;font-size:14px;">局</span>
          <b style="font-size:19px;letter-spacing:2px;">情境舞台 · ${E(view.title)}</b>
        </div>
        <span style="font-size:12px;color:#7a6f60;">局未终而岁不居——天地风云仍在场外流转</span>
      </div>
      <div class="theatre-visual ${bgPhoto ? 'has-photo-bg' : ''}">
        ${bgPhoto ? `<img class="theatre-bg-photo" src="${bgPhoto}" alt="" decoding="async">` : FRX.UIArt.sceneSVG(bgArt)}
        <div class="versus-figure left"><div class="fig-inner">${FRX.UIArt.portraitSVG(playerKey, leftPose)}</div><div class="versus-name-tag">${E(me().name)}</div></div>
        ${rightRaw ? `<div class="versus-figure right"><div class="fig-inner">${FRX.UIArt.portraitSVG(rightRaw, view.npcPose || 'normal')}</div>${rightName ? `<div class="versus-name-tag">${E(rightName)}</div>` : ''}</div>` : ''}
        ${barsHtml}
        <div class="mist-band"></div>
      </div>
      ${view.windup && view.windup.active ? `<div class="windup-banner" role="status">
        <div class="wb-head"><span class="wb-seal">势</span>强敌蓄势 · 下一击倾力杀招（对方气机正在汇聚收口）</div>
        <div class="wb-sub">若不下手干预，回合末将承受重击——可抢攻赌破绽打断、点【沉住气游走观察破绽】必定瓦解，或选【凝盾固守】叠盾硬接。</div>
      </div>` : ''}
      ${npcMingciHtml(S, view)}
      <div class="narration-box" id="narrBox">
        ${(Array.isArray(view.narration) ? view.narration : [String(view.narration || '')]).map(t => `<p class="narr-p">${E(Array.isArray(t) ? t.join('') : t)}</p>`).join('')}
        ${view.costNote ? `<div class="narr-cost-note">⏳ ${E(view.costNote)}</div>` : ''}
      </div>
      <div class="theatre-guide-hint">${(() => {
        try {
          const gd = FRX.Engine.Guide.computeGuide(S);
          const cur = gd && gd.flowData && gd.flowData.curStep;
          return cur ? `<span>当前心中挂念：${E(cur.title)}</span>` : '<span>随心应对当下的局面（你的每个选择都会留下痕迹）</span>';
        } catch (e) { return ''; }
      })()}</div>
      <div class="theatre-actions">
        ${(() => {
          // 仅对当前细步明确指向的墨对话动作做轻量「推荐」标记，不剥夺自由选项
          let recKey = '';
          try {
            if (S.stage && S.stage.type === 'dialogue' && S.stage.npcUid === 'npc_mo') {
              const _gd = FRX.Engine.Guide.computeGuide(S); const cur = _gd && _gd.flowData && _gd.flowData.curStep;
              const p = me();
              const herbs = p.inv.filter(it => it.id && it.id.indexOf('herb_') === 0).reduce((s, it) => s + (it.count || 1), 0);
              if (cur && cur.id === 'd3') recKey = herbs > 0 ? 'mo_deliver' : 'goto_farm';
              else if (cur && cur.id === 'd4') recKey = 'mo_check';
              if (!recKey && (view.actions || []).some(a => a.key === 'goto_farm')) recKey = '';
            }
          } catch (e) {}
          return (view.actions || []).map(a => `<button class="tbtn ${a.key === recKey ? 'tbtn-rec' : ''}" data-stagekey="${E(a.key)}" ${a.disabled ? 'disabled' : ''}>
          <span class="t-label">${a.key === recKey ? '<em class="t-rec-tag">指引推荐</em>' : ''}${E(a.label)}</span><span class="t-sub">${E(a.sub || '')}</span>
        </button>`).join('');
        })()}
      </div>
    </div>`;
  }

  // ==================== 右侧栏 ====================
  function sideColHtml(S) {
    const p = me();
    const hearts = [];
    if (p.chongwan) hearts.push({ text: `腹中的尸虫丸像一条冬眠的蛇。一旦满一年不服解药，虫子就会破腹而出。`, btn: p.location === 'shenshou' ? { label: '去后屋看看', ui: 'heart_mohouse' } : { label: '赶回神手谷', ui: 'heart_goshenshou' } });
    if (p.yindu && p.yindu.revealed) hearts.push({ text: `墨居仁解药里的阴毒在你丹田扎了根。还有约 ${Math.max(0, Math.round(p.yindu.deadlineDay - S.day))} 天发作。`, btn: { label: '去嘉元城墨府', ui: 'heart_jiayuan' } });
    if (S.world.moStage === 'antidote_taken' && S.world.playerDuoDay && S.world._playerTookAntidoteDay) hearts.push({ text: `墨大夫看你时的眼神热得吓人。他恨不得你天天待在他眼皮底下——你隐约觉得，自己得赶紧准备点什么了。`, btn: { label: '打磨防身手段', ui: 'open_bag' } });
    if (S.world.wolfWar.state === 'erupted') hearts.push({ text: '山下野狼帮正全力攻打七玄门，火光映红了半边夜空。', btn: (p.location === 'caimen' || p.location === 'shenshou') ? { label: '看一眼战局', ui: 'heart_war' } : { label: '前往彩霞山', ui: 'heart_gocaimen' } });
    if (S.world.shenxianLing.ownerId === p.uid) hearts.push({ text: '升仙令在你身上。持有这块牌子，你不必去升仙大会拿命换名额——但也会招来杀身之祸。', btn: { label: '去七玄门正殿', ui: 'heart_gocaimen' } });
    if (!hearts.length) hearts.push({ text: '眼下没有火烧眉毛的催命符。种田、习武、练丹或是下山去听听风声，日子由你自己打发。', btn: null });

    const lifeCap = (typeof window !== 'undefined' && window.innerWidth <= 860) ? 8 : 36;
    const lifeItems = S.journal.lifeEntries.slice(0, lifeCap).map(it => {
      const danger = /死|毒|杀|虫|阴|败|险/.test(it.text);
      return `<div class="life-item ${danger ? 'danger' : ''}"><div class="life-date">${E(Sref().formatDay(it.day))}</div><div class="life-text">${E(it.text)}</div></div>`;
    }).join('') + (lifeCap === 8 && S.journal.lifeEntries.length > 8 ? '<div class="life-more-wrap"><button type="button" class="life-more-btn" data-ui="open_life_log">查看全部岁月记录（共 ' + S.journal.lifeEntries.length + ' 条）→</button></div>' : '');

    const heartUrgent = hearts.length > 1 || /虫丸|阴毒|攻打|升仙令/.test(hearts[0].text);
    const heartsAllHtml = hearts.map((h, i) => `<div class="heart-card" style="margin:8px 10px 6px;">
      <div class="heart-head"><span>心 上 事 ${hearts.length > 1 ? (i + 1) : ''}</span><span style="color:var(--ink-soft);font-size:12px;">非强制 · 随处境而生</span></div>
      <div class="heart-body">${E(h.text)}</div>
      ${h.btn ? `<div class="heart-actions"><button class="heart-btn" data-ui="${E(h.btn.ui)}">${E(h.btn.label)} →</button></div>` : ''}
    </div>`).join('');

    return `<aside class="side-col">
      ${FRX.UIScene.rightRailGuideHtml(S)}
      <div class="side-bottom">
        <div class="side-tabs">
          <button class="side-tab ${G.sideTab === 'stream' ? 'active' : ''}" data-ui="side_tab_stream">岁月流</button>
          <button class="side-tab ${G.sideTab === 'heart' ? 'active' : ''}" data-ui="side_tab_heart">心上事${heartUrgent ? '<i class="side-dot"></i>' : ''}</button>
          <span class="side-tab-note">${G.sideTab === 'stream' ? '落在你身上的痕迹' : '当前最挂心的事'}</span>
        </div>
        ${G.sideTab === 'heart'
          ? `<div class="heart-scroll">${heartsAllHtml}</div>`
          : `<div class="life-stream">${lifeItems || '<div class="life-empty">日子才刚刚开始。去卷面上点一件事做做看。</div>'}</div>`}
      </div>
    </aside>`;
  }

  // ==================== 抽屉渲染 ====================
  const DRAWER_TITLES = {
    farm: '药田农事 · 草木有本心', cultivate: '静室修行 · 炼丹与吐纳', shop: '市井商铺 · 买卖有无',
    backHill: '后山老林 · 无人窥见处', stash: '深土藏玉 · 私标与荒冢', moRoomDoor: '神手谷后屋 · 墨大夫门前',
    moRoomAfter: '人去楼空 · 墨大夫遗物', hall: '七玄门议事正殿', nearbyPeople: '登门照面 · 左近人物',
    bag: '行藏 · 袖里乾坤', journal: '识海听闻录 · 手札手书', save: '存读卷匣 · 可进可退', test: '开发者测试抽屉（隐藏）',
    guide: '道途指引 · 求生与生计手册', jobs: '差事榜 · 宗门杂役与坊市委托',
    origin: '前情提要 · 你是谁，何以至此', bottleMystery: '小绿瓶 · 瓶中玄机',
    taiNan: '太南小会 · 灵石坊市与茶肆', sectLife: '黄枫谷 · 仙门生涯'
  };

  // 当前抽屉是否正好服务于当前细步；底部固定接力条把「右栏指引」实时接进抽屉里，不再让玩家在抽屉里盲转
  function targetDrawerForAct(act) {
    const m = {
      open_farm: 'farm', open_cultivate: 'cultivate', open_martial: 'cultivate', open_bag: 'bag',
      open_jobs: 'jobs', open_guide: 'guide', open_craft: 'guide', open_origin: 'origin',
      open_bottle: 'bottleMystery', shop_pharmacy: 'shop', go_pharmacy: 'shop', open_shop_smith: 'shop',
      open_mo_door: 'moRoomDoor', open_mo_after: 'moRoomAfter', nearby_people: 'nearbyPeople', open_hall: 'hall'
    };
    return m[act] || '';
  }

  function currentGuideStepInfo(S) {
    let gd = null, cur = null, flow = null;
    try {
      gd = FRX.Engine.Guide.computeGuide(S);
      flow = gd && gd.flowData ? gd.flowData : null;
      // 必须与右栏任务指引卡（flowData.curStep）严格同源，否则抽屉接力条会把玩家踢去另一套步骤
      cur = flow ? (flow.curStep || null) : (((gd && gd.steps) || []).find(s => !s.done) || null);
      if (flow && flow.allDone) cur = null;
    } catch (e) {}
    if (!cur || !gd) return { gd: gd, cur: null, title: '', label: '前往办理', tDrawer: '' };
    const rawLabel = cur.btn || '前往办理';
    return { gd, cur, title: cur.text || cur.title || '', label: rawLabel, tDrawer: targetDrawerForAct(cur.act) };
  }

  function drawerRelayHtml(S) {
    if (G.drawer === 'sectLife' && G.drawerData && (G.drawerData.tab === 'yanling' || G.drawerData.tab === 's4war')) return ''; // S4 外乡燕翎堡/血祭页签不挂黄枫谷差事接力
    const info = currentGuideStepInfo(S);
    if (!info.cur) {
      return `<div class="drawer-relay is-free"><div class="dr-left"><span class="dr-tag">本卷达成</span><b>本卷细步皆已达成，天地任君自在闯荡</b></div><button class="btn-ghost dr-btn" data-ui="close_drawer">合上此页看场景 ›</button></div>`;
    }
    const cur = info.cur, p = me(S);
    let tDrawer = info.tDrawer;
    if (tDrawer === 'shop' && p.location !== 'qingniu') tDrawer = '';
    if ((tDrawer === 'moRoomDoor' || tDrawer === 'moRoomAfter') && p.location !== 'shenshou') tDrawer = '';
    if (tDrawer === 'hall' && p.location !== 'caimen') tDrawer = '';
    const inTarget = !!(tDrawer && G.drawer === tDrawer);
    let rightBtns = '';
    if (inTarget) {
      rightBtns = `<button class="btn-sm" data-ui="relay_focus">亮一下该点哪</button>
        <button class="btn-sm dr-close-btn" data-ui="close_drawer">收工看场景 ›</button>`;
    } else {
      const shortLabel = info.label.length > 11 ? info.label.slice(0, 10) + '…' : info.label;
      rightBtns = `<button class="btn-sm zhu-solid dr-next-btn" data-ui="relay_act" data-act="${E(cur.act)}">前往：${E(shortLabel)} ›</button>`;
    }
    return `<div class="drawer-relay ${inTarget ? 'is-here' : 'has-next'}">
      <div class="dr-left"><span class="dr-tag">${inTarget ? '本页任务' : '细步指引'}</span><b title="${E(info.title)}">${E(info.title)}</b><span class="dr-inline-hint">${inTarget ? '（完成后自动打勾）' : '（可先去忙别的，或点此直达）'}</span></div>
      <div class="dr-btns">${rightBtns}</div>
    </div>`;
  }

  function rumorReadStamp(S) {
    const arr = (S && S.playerRumors) || [];
    return arr.length ? (arr[0].id + '#' + arr.length) : '';
  }
  function hasUnreadRumors(S) {
    if (!S || !S.playerRumors || !S.playerRumors.length) return false;
    return !S.flags || S.flags.seenRumorStamp !== rumorReadStamp(S);
  }
  function markRumorsRead() {
    if (!G.S) return;
    G.S.flags = G.S.flags || {};
    G.S.flags.seenRumorStamp = rumorReadStamp(G.S);
  }
  function openDrawer(type, data) {
    G.drawer = type; G.drawerData = data || {}; G._resetDrawerScroll = true;
    if (type === 'bag' && G.S) { G.S.flags = G.S.flags || {}; G.S.flags.viewedBagAt = G.S.day; }
    if (G.S && FRX.Engine.Guide && FRX.Engine.Guide.eightDayOnVisit) FRX.Engine.Guide.eightDayOnVisit(G.S, type);
    if (type === 'journal') {
      G.journalTab = (data && data.tab) || (data && data.keepTab ? (G.journalTab || 'rumor') : 'rumor');
      if (G.journalTab === 'rumor') markRumorsRead();
    }
    renderDrawer();
  }
  function closeDrawer() { G.drawer = null; G.drawerData = {}; const l = document.getElementById('drawerLayer'); if (l) { l.innerHTML = ''; l._drawerType = null; } try { setTimeout(() => { try { tryShowBreakthroughModal(); } catch (_) {} }, 30); } catch (_) {} }
  function refreshDrawer() { if (G.drawer) renderDrawer(); }

  function htmlNodeFrom(h) {
    const t = document.createElement('template');
    t.innerHTML = String(h || '').trim();
    return t.content.firstElementChild;
  }

  function setHtmlIfChanged(el, html) {
    if (!el || el._lastHtml === html) return false;
    el.innerHTML = html;
    el._lastHtml = html;
    return true;
  }

  function renderDrawer() {
    const layer = document.getElementById('drawerLayer');
    if (!layer) return;
    if (!G.drawer) { if (layer.firstChild) layer.innerHTML = ''; return; }
    const S = G.S;
    let bodyHtml = '', tabsHtml = '';

    if (G.drawer === 'bag') {
      const tabs = [['all', '全部'], ['pill', '丹药'], ['herb', '药材种子'], ['weapon', '兵刃毒物'], ['artifact', '法器符箓'], ['token', '信物书卷']];
      tabsHtml = tabs.map(t => `<button class="dtab ${G.bagTab === t[0] ? 'active' : ''}" data-bagtab="${t[0]}">${t[1]}</button>`).join('');
      bodyHtml = bagBodyHtml(S, G.bagTab);
    } else if (G.drawer === 'journal') {
      const famUnread = (FRX.Engine.Homestead ? FRX.Engine.Homestead.unreadCount(S) : 0);
      const tabs = [['rumor', '识海 · 《听闻录》'], ['log', '此生手记'], ['family', '家书旧物' + (famUnread ? '<span style="color:#a63a2b;font-size:12px;margin-left:2px;">●</span>' : '')], ['past', '前世与私标'], ['letters', '信物与承诺']];
      tabsHtml = tabs.map(t => `<button class="dtab ${G.journalTab === t[0] ? 'active' : ''}" data-journaltab="${t[0]}">${t[1]}</button>`).join('');
      bodyHtml = journalBodyHtml(S, G.journalTab);
    } else if (G.drawer === 'save') {
      bodyHtml = saveBodyHtml();
    } else if (G.drawer === 'test') {
      bodyHtml = testBodyHtml(S);
    } else {
      try { bodyHtml = FRX.UIScene.drawerContent(S, G.drawer, G.drawerData); } catch (err) { if (typeof console !== 'undefined') console.error('drawer render error', G.drawer, err); bodyHtml = '<div class="card" style="margin:14px;padding:16px"><div class="sec-title">此处面板一时未能铺开</div><p class="muted">刚才打开此面板时遇到意外卡顿，你的进度与小瓶未受影响。可点下方按钮重试，或关闭面板先去别处看看。</p><button class="btn zhu" data-ui="retry_drawer">重新打开此处 ›</button></div>'; }
    }

    // 1. 抽屉外壳（含 slideIn 入场动画的 panel 与遮罩）只在首次打开或切换抽屉类型时创建一次！
    const drawerTypeStr = String(G.drawer);
    let panel = layer.querySelector('.drawer-panel');
    const needShell = !panel || layer._drawerType !== drawerTypeStr || !layer.querySelector('#drawerBody');
    if (needShell) {
      layer.innerHTML = `<div class="drawer-mask" data-mask="1">
        <div class="drawer-panel ${G.drawer === 'test' ? 'test-drawer' : ''}" id="drawerPanel">
          <div class="drawer-head"><h3></h3><button class="drawer-close" data-ui="close_drawer" title="关闭">×</button></div>
          <div class="drawer-tabs" style="display:none;"></div>
          <div class="drawer-eight-host"></div><div class="drawer-body" id="drawerBody"></div>
          <div class="drawer-relay-host"></div>
        </div>
      </div>`;
      layer._drawerType = drawerTypeStr;
      const mask = layer.querySelector('[data-mask]');
      if (mask) mask.addEventListener('click', (ev) => { if (ev.target === mask) closeDrawer(); });
      panel = layer.querySelector('#drawerPanel');
      const tabHost = layer.querySelector('.drawer-tabs');
      if (tabHost) tabHost._html = '';
      const dbInit = layer.querySelector('#drawerBody');
      if (dbInit) { dbInit._lastHtml = '__init__'; dbInit.dataset.farmReady = ''; }
    }

    // 2. 标题、页签、底部接力条：仅内容真的变化时才写入对应小容器，外壳纹丝不动
    const h3 = layer.querySelector('.drawer-head h3');
    let titleStr = DRAWER_TITLES[G.drawer] || '行藏';
    if (G.drawer === 'sectLife' && G.drawerData) {
      if (G.drawerData.tab === 'tianxing') titleStr = '天星宗坊市 · 秘店与齐氏';
      else if (G.drawerData.tab === 'estate') titleStr = '灵眼之泉 · 洞府灵田';
      else if (G.drawerData.tab === 'yanling') titleStr = '燕翎堡 · 夺宝大会与故人';
      else if (G.drawerData.tab === 's4war') titleStr = '燕家秘境 · 血祭突围与灵矿';
    } else if (G.drawer === 'farm' && G.drawerData && G.drawerData.scope === 'cave') titleStr = '灵眼之泉 · 洞府灵田';
    if (h3 && h3.textContent !== titleStr) h3.textContent = titleStr;

    const tabHost = layer.querySelector('.drawer-tabs');
    if (tabHost && tabHost._html !== tabsHtml) {
      tabHost.innerHTML = tabsHtml;
      tabHost.style.display = tabsHtml ? '' : 'none';
      tabHost._html = tabsHtml;
    }

    const dbEl = document.getElementById('drawerBody');
    const forceFull = !!G._resetDrawerScroll || needShell;
    let patched = false;
    if (G.drawer === 'farm' && !(G.drawerData && G.drawerData.scope === 'baiyao') && dbEl && !forceFull && FRX.UIScene.patchFarmBody) {
      patched = FRX.UIScene.patchFarmBody(dbEl, S, G.drawerData || {});
    }
    if (!patched && dbEl) {
      setHtmlIfChanged(dbEl, bodyHtml);
      if (G.drawer === 'farm') {
        dbEl.dataset.farmReady = '1';
        dbEl.dataset.farmScope = String((G.drawerData && G.drawerData.scope) || 'shenshou');
        dbEl.dataset.farmSow = String((G.drawerData && G.drawerData.sowIdx) == null ? '' : (G.drawerData && G.drawerData.sowIdx));
        const hs = dbEl.querySelector('.farm-head-slot'), fs = dbEl.querySelector('.farm-foot-slot');
        if (hs) hs._html = hs.innerHTML;
        if (fs) fs._html = fs.innerHTML;
      } else {
        dbEl.dataset.farmReady = '';
      }
    }
    if (dbEl) { dbEl._topIntroHtml = null; }
    if (dbEl && G._resetDrawerScroll) dbEl.scrollTop = 0;
    if (G._resetDrawerScroll) G._resetDrawerScroll = false;

    // 底部接力条（原 drawerRelayHtml 自带 .drawer-relay 类）用常驻外层包裹更新，避免反复重建按钮
    const eightHost = layer.querySelector('.drawer-eight-host');
    if (eightHost) {
      const eHtml = (G.drawer !== 'origin' && FRX.UIScene.eightDayDrawerStripHtml) ? FRX.UIScene.eightDayDrawerStripHtml(S, G.drawer) : '';
      if (eightHost._lastHtml !== eHtml) { eightHost.innerHTML = eHtml; eightHost._lastHtml = eHtml; }
      eightHost.style.display = eHtml ? '' : 'none';
    }
    const relayWrap = layer.querySelector('.drawer-relay-host');
    if (panel) { panel.dataset.drawerKind = drawerTypeStr; panel.classList.add('ui-v2-panel'); }
    if (relayWrap) {
      // 前情册为沉浸阅读态：不叠加底部药田细步接力浮条，合上小册后由主界面指引接手
      const rHtml = G.drawer === 'origin' ? '' : drawerRelayHtml(S);
      if (relayWrap._lastHtml !== rHtml) { relayWrap.innerHTML = rHtml; relayWrap._lastHtml = rHtml; }
      relayWrap.style.display = rHtml ? '' : 'none';
    }

    if (FRX.UIScene && FRX.UIScene.syncFarmFxClocks) FRX.UIScene.syncFarmFxClocks();
  }

  function pillBatchText(S, p) {
    const z = (FRX.Engine.State && FRX.Engine.State.ensureZhujiLedger) ? FRX.Engine.State.ensureZhujiLedger(p) : null;
    if (!z) return '暂无批次记录';
    const names = { loot_lu: '陆师兄缴获', sect_grant: '宗门赐丹', self_refined: '自炼', unknown_4th: '来历未明' };
    return ['loot_lu', 'sect_grant', 'self_refined', 'unknown_4th'].map(b => `${names[b]}余${z[b].got - z[b].used}/耗${z[b].used}`).join(' · ');
  }
  function canUseTip(S, p, itemId) {
    const r = FRX.Engine.Laws.canUseItem(S, p, itemId, 'refine');
    return r.ok ? '你已结丹，可炼化入体。' : r.msg;
  }

  function bagBodyHtml(S, tab) {
    const p = me();
    const groups = {
      all: () => true,
      pill: it => FRX.Data.Items[it.id] && FRX.Data.Items[it.id].cat === 'pill',
      herb: it => FRX.Data.Items[it.id] && ['herb', 'seed'].includes(FRX.Data.Items[it.id].cat),
      weapon: it => FRX.Data.Items[it.id] && ['weapon', 'throw', 'poison'].includes(FRX.Data.Items[it.id].cat),
      artifact: it => FRX.Data.Items[it.id] && ['artifact', 'talisman', 'fubao', 'fabao', 'gubao'].includes(FRX.Data.Items[it.id].cat),
      token: it => FRX.Data.Items[it.id] && ['token', 'book', 'container', 'tool', 'note'].includes(FRX.Data.Items[it.id].cat) || it.id === 'token_mo_letter' || it.id === 'item_warm_jade'
    };
    const list = p.inv.map((it, i) => ({ it, i })).filter(x => (FRX.Data.Items[x.it.id] ? groups[tab](x.it) : false));
    const rows = list.map(({ it, i }) => {
      const def = FRX.Data.Items[it.id] || { name: it.id, desc: '' };
      let btns = '';
      if (it.id === 'pill_zhuji') btns += `<button class="btn-sm zhu" data-fact="goCultivateNow">去静室冲关</button>`;
      else if (def.cat === 'pill') btns += `<button class="btn-sm" data-baguse="${i}">服用</button>`;
      if (def.cat === 'fabao') {
        const isHigh = p.realm === '结丹' || p.realm === '元婴' || p.realm === '化神';
        btns += isHigh ? `<button class="btn-sm" data-baguse="${i}">尝试炼化</button>` : `<button class="btn-sm" disabled title="筑基期尚无炼化法宝之能，只可封存待结丹">封存待结丹</button>`;
      }
      if (def.cat === 'book') btns += `<button class="btn-sm" data-fact="readBook" data-bid="${it.id}">研读</button>`;
      if (it.id === 'token_mo_letter') btns += `<button class="btn-sm zhu" data-ui="read_letter_now">拆开细读</button>`;
      if (it.id === 'item_warm_jade' || p._holdWarmJade) btns += `<button class="btn-sm zhu" data-ui="return_jade_yan">归还严氏结善缘</button>`;
      const Art = FRX.UIArt || {};
      const iconHtml = Art.propIconHtml ? Art.propIconHtml(it.id, def.name, def.cat) : '';
      return `<div class="item-row"><div class="item-row-left">${iconHtml}<div><div class="ir-name">${E(FRX.Data.itemLabel(it.id, it))} ×${it.count || 1}</div><div class="ir-desc">${E(def.desc || '')}${it.id === 'pill_zhuji' ? '<br><span style="color:#2f4f4f;font-size:12px;">批次明细：' + E(pillBatchText(S, p)) + '</span>' : ''}${def.cat === 'fabao' ? '<br><span style="color:#8f2d24;font-size:12px;">法宝权限：' + E(canUseTip(S, p, it.id)) + '</span>' : ''}</div></div></div><div class="ir-btns">${btns}</div></div>`;
    }).join('');

    const rkNow = Laws().rootKnowledgeOf(p);
    const rootBonus = { tian: 3.2, double: 2.0, triple: 1.2, four: 0.5, five: 0.28, none: 0 }[p.rootKey] || 0.5;
    const rootEffTxt = rkNow === 'measured' ? ('吸灵转化系数 ' + rootBonus) : (rkNow === 'rootless' ? '凡胎留不住灵气' : '吸灵效率未经测灵未知');
    const bottleMasteredNow = Laws().isBottleMastered(S);
    return `
      ${S.world.bottle.ownerUid === p.uid ? `<div class="item-row bottle-bag-card">
        <div class="item-row-left">${FRX.UIArt && FRX.UIArt.bottleArtHtml ? `<div class="bag-bottle-art ${bottleMasteredNow ? 'is-awake' : ''}">${FRX.UIArt.bottleArtHtml(bottleMasteredNow)}</div>` : ''}<div><div class="ir-name" style="font-size:15px;color:#2c4d3b;">${bottleMasteredNow ? '小绿瓶（贴身珍藏的至宝）' : '小绿瓶（贴身带着，还没摸透用途）'} <span style="font-size:12px;color:#6e6253;font-weight:normal;">（贴身暗袋收存）</span></div>
          <div class="ir-desc" style="margin-top:4px;max-width:none;">${bottleMasteredNow ? '瓶内现存绿液 ' + S.world.bottle.drops + '/3 滴。纯滴灵草可增百年药龄、可叠加年份；不可直饮、不可随便示人。' : '十年前入谷路上踢落叶捡到的怪瓶子，绿莹莹刻着叶纹，瓶盖拧不开也砸不烂。后来被你在平安符皮袋里压了四年——如今要不要拿出来再琢磨琢磨？'}</div></div></div>
        <div class="ir-btns"><button class="btn-sm zhu" data-fact="openBottleMystery">${bottleMasteredNow ? '查看小瓶心得 ›' : '拿出来细究 ›'}</button></div>
      </div>` : ''}
      <div style="background:rgba(47,79,79,0.07);border:1px solid rgba(47,79,79,0.2);border-radius:5px;padding:12px 14px;margin-bottom:14px;font-size:13px;line-height:1.85;">
        <b>${E(p.name)}</b>（${E(Laws().rootStatusText(p))} · ${rootEffTxt}） · ${E(Laws().realmLabel(p))}<br>
        寿元上限约 ${Math.round(p.lifespanYears)} 岁 · 灵石 ${p.spiritStone || 0} 块 · 白银 ${p.silver.toFixed(1)} 两 · 丹渣肥 ${p.danzhaFertilizer || 0} 份${p.alchNotesBonus ? ' · 药理手批加成 +' + (p.alchNotesBonus * 100).toFixed(0) + '%' : ''}
      </div>
      ${(p.xianNotes && p.xianNotes.length) ? `<details style="margin-bottom:12px;padding:10px 12px;background:rgba(155,123,62,0.08);border-radius:5px;"><summary style="cursor:pointer;font-weight:bold;color:#6e531f;">【仙道识海】你已从余子童等处悟得的仙家常识（${p.xianNotes.length} 条）</summary><div style="margin-top:8px;font-size:13px;line-height:1.85;">${p.xianNotes.map(n => `<div>• ${E(n)}</div>`).join('')}</div></details>` : ''}
      ${rows || '<div style="color:#8c8273;font-size:13.5px;padding:14px;">这一格袋子里空荡荡的。</div>'}
      <h4 style="margin-top:18px;color:#2f4f4f;">秘密心愿与随身信物状态</h4>
      <div style="font-size:13px;line-height:1.85;color:#5b544a;">
        <div>· 小绿瓶：${S.world.bottle.ownerUid === p.uid ? '在你身上（贴身暗袋）' : (S.world.bottle.ownerUid && S.people[S.world.bottle.ownerUid] ? '不在你手里——你听闻它在 ' + E(S.people[S.world.bottle.ownerUid].name) + ' 身上' : '下落不明（可能埋在土下或遗落野外）')}</div>
        <div>· 升仙令：${S.world.shenxianLing.ownerId === p.uid ? '在你身上' : (S.people[S.world.shenxianLing.ownerId] ? '目前流转在「' + E(S.people[S.world.shenxianLing.ownerId].name) + '」手中' : '持有人已不在人间，需去其遗物处翻找')}</div>
        ${S.world.shenxianLing.handedToSect ? '<div>· 你已把升仙令交由七玄门呈递仙门验明正身。</div>' : ''}
      </div>`;
  }

  function journalBodyHtml(S, tab) {
    const p = me();
    if (tab === 'family') {
      return FRX.Engine.Homestead ? FRX.Engine.Homestead.familyLettersHtml(S) : '<p>家书功能加载中。</p>';
    }
    if (tab === 'log') {
      return S.journal.lifeEntries.map(it => `<div class="life-item"><div class="life-date">${E(Sref().formatDay(it.day))}</div><div class="life-text">${E(it.text)}</div></div>`).join('');
    }
    if (tab === 'rumor') {
      return `<div style="font-size:13px;color:#5b544a;line-height:1.85;margin-bottom:12px;background:rgba(47,79,79,0.07);padding:10px 12px;border-radius:5px;">
        这里是你的<b>情报识海 · 《听闻录》</b>。听来的话<b>不标真假、不派任务、不催你去</b>——每条只把「谁说的、隔了几道手」摆给你看。你自己批注「信 / 疑 / 假」，想去核实就在舆图上标一颗淡墨小点，随时能抹掉。</div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
          <button class="btn-ink btn-sm" data-ui="journal_gossip">就地找人闲聊打听（耗 1 日）›</button>
          <button class="btn-ghost btn-sm" data-ui="journal_goto_tea">${p.location === 'qingniu' ? '去悦来茶棚泡壶茶听风声' : '动身去青牛镇茶棚听风声'} ›</button>
        </div>
        ${S.playerRumors.length ? S.playerRumors.map(r => {
          const vMap = { believe: '【我信】', doubt: '【存疑】', false: '【不信】' };
          const srcLine = r.source ? ('信源：' + r.source + (r.sourceTag ? ' · ' + r.sourceTag : '')) : ('来源：' + (r.place || '市井闲谈') + ' · 转述而来');
          return `<div class="item-row" style="align-items:flex-start;"><div>
            <div class="ir-name" style="font-weight:normal;font-size:14px;line-height:1.75;color:#2b2926;">${r.userVerdict ? `<span style="color:#a63a2b;font-size:12px;margin-right:4px;">${vMap[r.userVerdict]}</span>` : ''}${E(r.text)}</div>
            <div class="ir-desc" style="color:#3d5752;">${E(srcLine)}</div>
            <div class="ir-desc">记于 ${E(Sref().formatDay(r.day))} · 闻于${E(r.place || '市井闲谈')}${(S.day - r.day) > 120 ? ' · 已是旧闻' : ''}</div>
          </div><div class="ir-btns" style="display:flex;flex-direction:column;gap:4px;align-items:flex-end;">
            <div style="display:flex;gap:4px;">
              <button class="btn-sm" data-rumverdict="believe" data-rid="${E(r.id)}">信</button>
              <button class="btn-sm" data-rumverdict="doubt" data-rid="${E(r.id)}">疑</button>
              <button class="btn-sm" data-rumverdict="false" data-rid="${E(r.id)}">假</button>
            </div>
            <button class="btn-sm ${r.mapPinned ? '' : 'btn-dai'}" data-rumpin="${E(r.id)}">${r.mapPinned ? '抹掉舆图淡墨点' : '在舆图标一笔'}</button>
          </div></div>`;
        }).join('') : '<div style="color:#8c8273;padding:10px;background:rgba(0,0,0,0.03);border-radius:4px;">《听闻录》还是空的。点上方「就地找人闲聊打听」就能在本处（比如神手谷找药童阿桑）花一天工夫收一两条风声，或者去青牛镇茶棚喝茶听书。</div>'}
        ${(p.xianNotes && p.xianNotes.length) ? `<h4 style="color:#2f4f4f;margin-top:20px;">修士常识札记（已确认真实的底层规则）</h4>${p.xianNotes.map(n => `<div class="life-item"><div class="life-text">${E(n)}</div></div>`).join('')}` : ''}`;
    }
    if (tab === 'past') {
      return `<h4 style="color:#2f4f4f;margin-top:0;">历代轮回生平簿</h4>
        ${(S.journal.metaLives || []).map(m => `<div class="item-row"><div><div class="ir-name">第 ${m.lifeNum} 世 · ${E(m.name)}（享年 ${E(m.ageText)} 岁）</div><div class="ir-desc">卒于越历第 ${Sref().yearNumOfDay(m.deathDay)} 年 · ${E(m.cause)}</div></div></div>`).join('') || '<p style="color:#8c8273;font-size:13px;">这是你的第一世。</p>'}
        <h4 style="color:#2f4f4f;margin-top:18px;">你的朱笔私人标记（全地图一览）</h4>
        ${S.privateMarks.map(m => `<div class="item-row"><div><div class="ir-name">【${E((FRX.Data.Nodes[m.node] || {}).name)}】</div><div class="ir-desc">${E(m.text)}（第 ${m.lifeNum} 世留）</div></div></div>`).join('') || '<p style="color:#8c8273;font-size:13px;">暂无。你可以在村口老槐树或后山写下私标。</p>'}
        <h4 style="color:#2f4f4f;margin-top:18px;">埋在地下的白玉盒</h4>
        ${S.stashes.map(st => `<div class="item-row"><div><div class="ir-name">${st.opened ? '（已挖开）' : '（未动）'} ${E((FRX.Data.Nodes[st.node] || {}).name)} · ${E(st.byName)}埋</div><div class="ir-desc">${E(st.note)} · 已埋 ${((S.day - st.buriedDay) / 365).toFixed(1)} 年</div></div></div>`).join('') || '<p style="color:#8c8273;font-size:13px;">还没有埋过东西。</p>'}
        <h4 style="color:#2f4f4f;margin-top:18px;">世间荒冢</h4>
        ${S.graves.slice(0, 20).map(g => `<div class="life-item"><div class="life-text">${E(g.name)} 之墓（${E((FRX.Data.Nodes[g.node] || {}).name || g.node)}）—— ${E((g.cause || '').slice(0, 36))}</div></div>`).join('') || '<p style="color:#8c8273;font-size:13px;">最近世道上还算太平，没有新坟立起。</p>'}`;
    }
    if (tab === 'letters') {
      const letter = Sref().countItem(p, 'token_mo_letter') > 0;
      const promises = p.promises || [];
      return `${letter ? `<div class="item-row"><div><div class="ir-name">墨居仁未寄出的绝笔信</div><div class="ir-desc">信封上墨迹苍劲，收信人写着“嘉元城墨府严氏亲启”</div></div><button class="btn-sm zhu" data-ui="read_letter_now">拆开读信</button></div>` : '<p style="color:#8c8273;font-size:13px;">你手上没有未拆的密信。</p>'}
        ${S.flags.readMoLetter ? `<button class="btn-ghost" style="margin-bottom:12px;" data-ui="read_letter_now">重读墨居仁家书内容</button>` : ''}
        <h4 style="color:#2f4f4f;margin-top:12px;">江湖承诺与心誓（说了话是要兑现的）</h4>
        ${promises.length ? promises.map(x => `<div class="item-row"><div><div class="ir-name" style="font-size:14px;font-weight:normal;">${x.done ? '【已践诺】' : '【未了】'}${E(x.text)}</div><div class="ir-desc">立誓于 ${E(Sref().formatDay(x.day))}</div></div></div>`).join('') : '<p style="color:#8c8273;font-size:13px;">你还没有正式应下过什么承诺。</p>'}`;
    }
    return '';
  }

  function saveBodyHtml() {
    const slots = FRX.Engine.Save.listSlots();
    return `<div style="font-size:13px;color:#5b544a;line-height:1.85;margin-bottom:14px;">三个独立卷匣只存在你自己这台电脑的浏览器里。非空卷匣支持单独导出 .json 文件备份或删除；把文件发给朋友，对方不用开局就能在主菜单或本页直接导入续玩。</div>
      ${slots.map(s => `<div class="item-row save-slot-row" style="padding:14px;">
        <div>
          <div class="ir-name" style="font-size:16px;">卷匣 ${s.slot} · ${s.empty ? '空卷' : E(s.name) + '（第 ' + s.lifeNum + ' 世）'}${s.idbMissingBody ? '<span style="color:#a63a2b;font-size:12px;margin-left:6px;">正文缺失</span>' : ''}</div>
          <div class="ir-desc">${s.empty ? '尚未存入人生' : (s.idbMissingBody ? `<span style="color:#a63a2b;">索引尚在，但浏览器深层存储中的正文已读不到，无法读取或导出；可覆盖存入新档或删除清理。</span>` : `${s.age} 岁 · 存于 ${new Date(s.savedAt).toLocaleString('zh-CN')}`)}</div>
        </div>
        <div class="ir-btns" style="flex-wrap:wrap;justify-content:flex-end;">
          ${G.S ? `<button class="btn-sm ${s.empty ? 'zhu' : ''}" data-saveact="save" data-slot="${s.slot}">存入此匣</button>` : ''}
          ${!s.empty && !s.idbMissingBody ? `<button class="btn-sm" data-saveact="load" data-slot="${s.slot}">读档</button>` : ''}
          ${!s.empty && !s.idbMissingBody ? `<button class="btn-sm" data-saveact="export_slot" data-slot="${s.slot}">导出</button>` : ''}
          ${!s.empty ? `<button class="btn-sm" data-saveact="delete" data-slot="${s.slot}" style="color:#9b3a2e;border-color:rgba(155,58,46,0.35);">删除</button>` : ''}
        </div>
      </div>`).join('')}
      <div class="test-box" style="margin-top:16px;">
        <h5>带走你的江湖（导出 .json 文件备份，或跨电脑 / 发给朋友续玩）</h5>
        <div class="test-btns" style="flex-wrap:wrap;">
          ${G.S ? `<button class="btn-sm zhu" data-saveact="export_file">下载当前人生文件 (.json)</button>` : ''}
          ${G.S ? `<button class="btn-sm" data-saveact="export">复制当前存档文本</button>` : ''}
          <button class="btn-sm" data-saveact="import">导入存档（文件 / 文本）</button>
        </div>
      </div>`;
  }

  function testBodyHtml(S) {
    const p = me();
    const snap = JSON.stringify({ day: S.day, mode: S.mode, playerUid: S.playerUid, name: p.name, loc: p.location, layer: p.layer, exp: Math.round(p.exp), hp: Math.round(p.hp), silver: +p.silver.toFixed(1), root: p.rootKey, chongwan: p.chongwan, yindu: p.yindu, bottleOwner: S.world.bottle.ownerUid, drops: S.world.bottle.drops, lingOwner: S.world.shenxianLing.ownerId, moAlive: !S.people.npc_mo.dead, moStage: S.world.moStage, wolfWar: S.world.wolfWar.state, stageType: S.stage ? S.stage.type : null, lifeNum: S.lifeNum }, null, 1);
    return `
      <div class="test-box"><h5>仅调用正式 Actions / Stages 接口（绝不直改核心账本）</h5>
        <div class="test-btns">
          <button class="btn-sm" data-testact="go_shenshou">去神手谷</button>
          <button class="btn-sm" data-testact="go_qingniu">去青牛镇</button>
          <button class="btn-sm" data-testact="go_caimen">去彩霞山</button>
          <button class="btn-sm" data-testact="go_jiayuan">去嘉元城</button>
          <button class="btn-sm" data-testact="give_silver">给银钱 200 两(经商买卖)</button>
          <button class="btn-sm" data-testact="give_pills">给丹药与药材种子</button>
          <button class="btn-sm" data-testact="open_mo_worm">触发墨大夫后屋茶局</button>
          <button class="btn-sm" data-testact="open_wolf_war">开启并进入野狼帮大战</button>
          <button class="btn-sm" data-testact="open_yan">进嘉元城墨府正厅</button>
          <button class="btn-sm" data-testact="advance_90">打坐修炼 90 天</button>
          <button class="btn-sm" data-testact="advance_1y">闭关一年</button>
          <button class="btn-sm zhu" data-testact="kill_player">测试死亡与投胎流程</button>
        </div>
      </div>
      <div class="test-box"><h5>当前状态快照（只读）</h5><pre>${E(snap)}</pre></div>`;
  }

  // ==================== 主渲染入口 ====================
  // ==================== 移动端自适应外壳（<=860px 生效，桌面零影响） ====================
  function isMobileViewport() {
    try { return window.matchMedia('(max-width: 860px)').matches; } catch (_) { return window.innerWidth <= 860; }
  }
  function applyMobileTabUI() {
    const app = document.getElementById('app');
    const bar = document.getElementById('mobileTabbar');
    const t = G.mTab || 'stage';
    if (app) app.setAttribute('data-mview', t);
    if (bar) bar.querySelectorAll('[data-mtab]').forEach(b => { b.classList.toggle('active', b.getAttribute('data-mtab') === t); });
  }
  function syncMobileShell() {
    const app = document.getElementById('app');
    if (!app) return;
    const isMainShell = app.classList.contains('app-shell') && !!app.querySelector(':scope > .workspace');
    const S = G.S;
    let bar = document.getElementById('mobileTabbar');
    if (!isMainShell) {
      if (typeof app.removeAttribute === 'function') app.removeAttribute('data-mview');
      if (bar) bar.remove();
      return;
    }
    if (!G.mTab || ['stage','guide','nav'].indexOf(G.mTab) < 0) G.mTab = 'stage';
    if (S && S.stage) {
      app.setAttribute('data-mview', 'stage');
      if (bar) bar.remove();
    } else {
      if (!bar) {
        bar = document.createElement('nav');
        bar.id = 'mobileTabbar';
        bar.className = 'mobile-tabbar';
        bar.innerHTML = '<button type="button" class="m-tab-btn" data-mtab="stage"><b>此地</b><small>场景与行动</small></button>' +
          '<button type="button" class="m-tab-btn" data-mtab="guide"><b>指引</b><small>细步·记录·心事</small></button>' +
          '<button type="button" class="m-tab-btn" data-mtab="nav"><b>事务</b><small>角色·菜单<span class="m-unread-wrap" style="display:none"> · <i class="m-tab-dot"></i></span></small></button>' +
          '<button type="button" class="m-tab-btn" data-mtab="bag"><b>行囊</b><small>背包·吃药</small></button>';
        app.appendChild(bar);
        bar.addEventListener('click', (ev) => {
          const btn = ev.target.closest('[data-mtab]');
          if (!btn) return;
          const t = btn.getAttribute('data-mtab');
          if (t === 'bag') { openDrawer('bag'); render(); return; }
          G.mTab = t;
          applyMobileTabUI();
        });
      }
      applyMobileTabUI();
      const uw = bar.querySelector('.m-unread-wrap');
      if (uw) uw.style.display = hasUnreadRumors(S) ? 'inline' : 'none';
    }
    if (!G._mGlobalBound) {
      G._mGlobalBound = true;
      window.addEventListener('resize', () => { syncMobileShell(); });
      document.addEventListener('click', (ev) => {
        if (!isMobileViewport()) return;
        const el = ev.target && ev.target.closest ? ev.target.closest('[data-hot],[data-stagekey],[data-card]') : null;
        if (el && G.S && !G.S.stage) { G.mTab = 'stage'; applyMobileTabUI(); }
      });
    }
  }
  function render() {
    // S4 战斗/拾取落幕回到主界面时幂等同步领域账本（不推钟、无未完成战局时零副作用）
    try { const _w = FRX.Engine && FRX.Engine.State && FRX.Engine.State.raw ? FRX.Engine.State.raw() : null; if (_w && FRX.Engine.CanonTrack && FRX.Engine.CanonTrack.S4) FRX.Engine.CanonTrack.S4.sync(_w); } catch (e) {}
    const app = document.getElementById('app');
    if (!G.S) { app.className = 'pv5-stage paper-bg'; app.innerHTML = renderPrologue(); renderModalLayer(); syncMobileShell(); return; }
    const S = G.S;
    // 戏台沉浸守卫：一旦进入任何戏台，自动收起并清空所有抽屉，避免抽屉遮罩盖住戏台选项按钮
    if (S.stage && G.drawer) { G.drawer = null; G.drawerData = {}; const dlEl = document.getElementById('drawerLayer'); if (dlEl) dlEl.innerHTML = ''; }
    if (S.stage && G._lastStageObj !== S.stage) { G.mTab = 'stage'; G._lastStageObj = S.stage; const tz = document.getElementById('toastZone'); if (tz) tz.innerHTML = ''; } else if (!S.stage && G._lastStageObj) { G._lastStageObj = null; }
    if (G.rebirthIntro) { app.className = 'paper-bg'; app.innerHTML = renderRebirthIntro(S); renderModalLayer(); syncMobileShell(); return; }
    if (S.pendingRebirth) { app.className = ''; app.innerHTML = renderRebirthPage(S); renderModalLayer(); syncMobileShell(); return; }
    if (G.ascendSummary) {
      app.className = 'paper-bg';
      const mp = me();
      const rootlessLine = mp.rootKey === 'none'
        ? '<b>你改不了灵根的天命，却改了命数本身。</b>尽管测出凡胎只能入外门杂役籍，你终究是踩着这块升仙令走出了镜州的山沟，站到了仙门的门槛上。'
        : '<b>你改了自己的命。</b>灵根或优或劣已在今日水落石出，从今往后，你的名字已写进了越国七大仙门的门籍。';
      app.innerHTML = `<div class="rebirth-wrap" style="background:var(--paper);"><div class="bioscroll" style="max-width:820px;">
        <div style="display:flex;justify-content:center;"><span class="seal-box" style="width:48px;height:48px;font-size:24px;background:#2f4f4f;">仙</span></div>
        <h1>仙缘初叩</h1>
        <div class="bio-sub">第一圈《神手谷生死局》圆满结卷 · ${E(mp.name)} · ${E(Sref().formatDay(S.day))}</div>
        ${sectMeasureCardHtml(S, mp)}
        <div style="margin:4px 0 18px;padding:13px 15px;border:1px solid #cbbd9d;border-radius:10px;background:#faf6eb;">
          <div style="font-size:13.5px;color:#3d362c;line-height:1.75;margin-bottom:10px;">仙缘初叩已毕——你可<b>正式拜入黄枫谷</b>入谷续玩（宗门名籍、月例差事、百药园灵田、地肺之火与谷外风波全面开放，世界时钟照常自走）；也可将本卷定格为圆满结局，或暂不拜入继续闯荡。</div>
          <div style="display:flex;flex-direction:column;gap:9px;">
            <button class="btn-ink btn-zhu" data-ui="s1_join_sect" style="padding:12px 20px;font-size:16px;">正式拜入黄枫谷 · 入谷续玩</button>
            <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;">
              <button class="btn-ghost" data-ui="stay_mortal_world" style="font-size:13px;">暂不拜入 · 留在人间沙盒</button>
              <div style="display:flex;flex-wrap:wrap;gap:8px;">
                <button class="btn-ghost" data-ui="restart_prologue" style="font-size:13px;">再开一局</button>
                <button class="btn-ink btn-dai" data-ui="finish_ascend_end" style="font-size:13px;">定格圆满结局（登舟入山）</button>
              </div>
            </div>
          </div>
        </div>
        <div style="font-size:14.5px;line-height:1.9;color:#2b2926;margin-bottom:18px;">
          黄枫谷的青色飞舟穿过层层云海，镜州与彩霞山在脚下缩成一片模糊的青影。你摸了摸袖中剩下的几粒丹药，想起神手谷的药田、青牛镇的茶香，还有那些没有说出口的话。<br>
          ${rootlessLine}<br>
          仙使收起测灵法器，淡淡提了一句：“三五年后，升仙大会与血色试炼的规矩，门中自会教你。仙路漫漫，好自为之。”
        </div>
      </div></div>`;
      renderModalLayer(); syncMobileShell(); return;
    }

    app.className = 'app-shell paper-bg in-world ui-v2';
    let centerHtml = '';
    if (S.stage) centerHtml = theatreHtml(S);
    else centerHtml = G.tab === 'map' ? mapViewHtml(S) : sceneViewHtml(S);

    applyFontMode();
    const topHtml = topbarHtml(S), crisisHtml = crisisStripHtml(S);
    const navHtml = S.stage ? '' : navColHtml(S), sideHtml = S.stage ? '' : sideColHtml(S);
    const reuseMain = app.getAttribute('data-shell-mode') === 'main' && !!app.querySelector('#stageCol') && !!app.querySelector('.workspace');
    if (!reuseMain) {
      app.innerHTML = `${topHtml}${crisisHtml}<div class="workspace">${navHtml}<main class="stage-col" id="stageCol">${centerHtml}</main>${sideHtml}</div>`;
      app.setAttribute('data-shell-mode', 'main');
      G._shellHtml = { top: topHtml, crisis: crisisHtml, nav: navHtml, center: centerHtml, side: sideHtml };
    } else {
      const prevH = G._shellHtml || {};
      const _keepEl = (sel) => app.querySelector(sel) || {};
      const scrollKeep = {
        st: (document.getElementById('stageCol') || {}).scrollTop || 0,
        nv: _keepEl(':scope > .workspace > aside.nav-col').scrollTop || 0,
        sd: _keepEl(':scope > .workspace > aside.side-col').scrollTop || 0
      };
      const stageCol = document.getElementById('stageCol');
      if (stageCol && centerHtml !== prevH.center) { stageCol.innerHTML = centerHtml; }
      const ws = app.querySelector('.workspace');
      const swapChild = (oldEl, html, insertFn) => {
        const nn = html ? htmlNodeFrom(html) : null;
        if (oldEl) {
          if (nn) oldEl.parentNode.replaceChild(nn, oldEl);
          else oldEl.remove();
          return nn;
        } else if (nn && ws) {
          insertFn(nn);
          return nn;
        }
        return null;
      };
      if (topHtml !== prevH.top) {
        const oldTop = app.querySelector(':scope > .topbar');
        const newTop = htmlNodeFrom(topHtml);
        if (oldTop && newTop) oldTop.parentNode.replaceChild(newTop, oldTop);
        else if (newTop) app.insertBefore(newTop, app.firstChild);
      }
      if (crisisHtml !== prevH.crisis) {
        const oldCr = app.querySelector(':scope > .crisis-strip');
        const newCr = crisisHtml ? htmlNodeFrom(crisisHtml) : null;
        if (oldCr && newCr) oldCr.parentNode.replaceChild(newCr, oldCr);
        else if (oldCr) oldCr.remove();
        else if (newCr) { const topEl = app.querySelector(':scope > .topbar'); if (topEl && topEl.nextSibling) app.insertBefore(newCr, topEl.nextSibling); else app.insertBefore(newCr, ws); }
      }
      if (navHtml !== prevH.nav) swapChild(app.querySelector(':scope > .workspace > aside.nav-col'), navHtml, (nn) => ws.insertBefore(nn, stageCol));
      if (sideHtml !== prevH.side) swapChild(app.querySelector(':scope > .workspace > aside.side-col'), sideHtml, (nn) => ws.appendChild(nn));
      G._shellHtml = { top: topHtml, crisis: crisisHtml, nav: navHtml, center: centerHtml, side: sideHtml };
      const _sk1 = document.getElementById('stageCol'); if (_sk1) _sk1.scrollTop = scrollKeep.st;
      const _sk2 = app.querySelector(':scope > .workspace > aside.nav-col'); if (_sk2) _sk2.scrollTop = scrollKeep.nv;
      const _sk3 = app.querySelector(':scope > .workspace > aside.side-col'); if (_sk3) _sk3.scrollTop = scrollKeep.sd;
    }
    const nb = document.getElementById('narrBox');
    if (nb) nb.scrollTop = nb.scrollHeight;
    renderDrawer();
    renderModalLayer();
    syncMobileShell();
    // 数值与破境即时反馈：真元增长在左栏修为条飘起金色数字，破境弹出非阻塞印章横幅与钟磬声
    try {
      const mp = me();
      const prev = G._statSnap;
      const now = { exp: Math.round(mp.exp || 0), layer: mp.layer || 0, realm: mp.realm };
      G._statSnap = now;
      if (prev && !G._suppressStatFx) {
        const dExp = now.exp - prev.exp;
        if (dExp >= 1) spawnFloatText('+' + dExp + ' 真元', '.rc-exp-row');
        if (now.layer > prev.layer && now.realm === prev.realm) {
          if (now.realm === '炼气') { queueBreakthroughMoment(prev.layer, now.layer); }
          else { spawnBreakthroughBanner(Laws().realmLabel(mp)); }
          if (FRX.Sfx) FRX.Sfx.play('breakthrough');
        }
      }
      G._suppressStatFx = false;
      try { tryShowBreakthroughModal(); } catch (e) {}
    } catch (e) {}
  }

  function spawnFloatText(txt, anchorSelector) {
    const anchor = document.querySelector(anchorSelector);
    const fl = document.createElement('div');
    fl.className = 'fx-float-text';
    fl.textContent = txt;
    if (anchor) {
      const r = anchor.getBoundingClientRect();
      fl.style.left = (r.left + r.width * 0.5 - 34) + 'px';
      fl.style.top = (r.top - 8) + 'px';
    } else { fl.style.left = '50%'; fl.style.top = '90px'; }
    document.body.appendChild(fl);
    setTimeout(() => { if (fl.parentNode) fl.parentNode.removeChild(fl); }, 1800);
  }

  function spawnBreakthroughBanner(title) {
    const b = document.createElement('div');
    b.className = 'breakthrough-banner';
    b.innerHTML = `<div class="btb-seal">破境</div><div class="btb-txt"><b>洗髓易经 · 再上一层</b><span>当前境界：${E(title)}</span></div>`;
    document.body.appendChild(b);
    setTimeout(() => { if (b.parentNode) b.parentNode.removeChild(b); }, 3400);
  }

  // ==================== 统一刷新上下文对象 ====================
  const ctx = {
    toast,
    refresh: render,
    openDrawer: (type, data) => { openDrawer(type, data); },
    closeDrawer,
    refreshDrawer,
    drawerData: G.drawerData,
    switchTab: (t) => { G.tab = t; closeDrawer(); render(); },
    goNode: (nodeId) => { G.tab = 'map'; G.selectedNode = nodeId; closeDrawer(); render(); },
    openCustomModal: (title, html, bindFn) => { openCustomModal(title, html, bindFn); },
    afterAdvance: afterAdvanceCommon
  };
  Object.defineProperty(ctx, 'drawerData', { get: () => G.drawerData, set: (v) => { G.drawerData = v; } });

  // 执行统一抉择（舞台内按钮）
  function doStageChoose(key) {
    const S = G.S;
    if (!S || !S.stage) return;
    const beforeType = S.stage.type;
    const res = Stages().choose(S, key);
    if (res && res.gotoFarm) {
      render();
      openDrawer('farm', { scope: 'shenshou' });
      toast('已到百草园：挑一畦点【收获】收几株药材，收好后底部接力条会送你去后屋交公账。');
      return;
    }
    if (res && res.msg) toast(res.msg);
    if (S.stage) {
      // 如果刚杀了欧阳飞天，同步墨府承诺状态
      if (S.stage.type === 'combat' || beforeType === 'combat') {
        if (S.people.npc_ouyang && S.people.npc_ouyang.dead) {
          const p = me();
          (p.promises || []).forEach(pr => { if (pr.text.includes('欧阳飞天')) pr.done = true; });
        }
      }
    }
    // 死亡或舞台刚关闭时跑一遍后台触发
    if (!S.stage) afterAdvanceCommon();
    render();
  }

  // ==================== 全局事件委托 ====================
  function playUiSoundForTarget(t) {
    if (!FRX.Sfx || !t || !t.closest) return;
    const fEl = t.closest('[data-fact]');
    const f = fEl ? fEl.getAttribute('data-fact') : '';
    const uEl = t.closest('[data-ui]');
    const u = uEl ? uEl.getAttribute('data-ui') : '';
    if (f === 'waterPlot' || f === 'flushPlot') return FRX.Sfx.play('water');
    if (f === 'pureDrop' || f === 'diluteDrop' || f === 'sowSeed') return FRX.Sfx.play('grow');
    if (f === 'refine' || f === 'takePill' || f === 'cultDays' || f === 'bottleGoCult7' || f === 'quickAutoPill') return FRX.Sfx.play('pill');
    if (f && (f.indexOf('bottle') === 0 || f.indexOf('Bottle') >= 0 || f === 'bottleNextStage' || f === 'bottleObserve')) return FRX.Sfx.play('bottle');
    if (u === 'open_bottle_mystery') return FRX.Sfx.play('bottle');
    if (f === 'buyItem' || f === 'sellItem' || f === 'mo_deliver') return FRX.Sfx.play('coin');
    if (u === 'close_drawer' || u === 'close_modal') return FRX.Sfx.play('page');
    if (u === 'retry_drawer' || u === 'close_modal') return FRX.Sfx.play('page');
    if (t.closest('.tbtn')) return FRX.Sfx.play('seal');
    if (f || u) return FRX.Sfx.play('click');
  }

  document.addEventListener('change', (ev) => {
    const t = ev.target;
    if (t && t.id === 'sel_cult_pill' && G.S) {
      G.S.flags = G.S.flags || {};
      G.S.flags.cultPillChoice = t.value || '';
      const note = document.getElementById('cultPreviewNote');
      if (note) {
        if (t.value) {
          const opt = t.options[t.selectedIndex];
          note.textContent = `已开启「${opt ? opt.textContent.split('（')[0] : '丹药'}助修」：闭关期间每 12 日自动服 1 粒丹药提速（真元明账在每次结算时逐项报清，囊中没有丹药时自动转为纯苦修不扣时日）。`;
        } else {
          const pd = parseFloat(note.getAttribute('data-pure-daily') || '1');
          note.textContent = `已切为「纯苦修」：不耗任何丹药，7 日约得真元 +${Math.round(pd * 7)}（苦修慢磨是常态，想快就切丹药助修或炼丹服丹）。`;
        }
      }
    }
  });

  document.addEventListener('click', (ev) => {
    const t = ev.target;
    const disBtn = t && t.closest ? t.closest('button') : null;
    if (disBtn && disBtn.disabled) return;
    playUiSoundForTarget(t);

    // 1. 版本号点击 3 次开测试抽屉
    if (t && t.id === 'versionTag') {
      const now = Date.now();
      G.verClicks = (now - G.lastVerClick < 900) ? G.verClicks + 1 : 1;
      G.lastVerClick = now;
      if (G.verClicks >= 3) { G.verClicks = 0; openDrawer('test'); }
      return;
    }

    // 2. 舆图节点点击
    const mapNode = t.closest ? t.closest('[data-mapnode]') : null;
    if (mapNode && G.S && !G.S.stage) {
      G.selectedNode = mapNode.getAttribute('data-mapnode');
      render(); return;
    }
    // 赶路方式选择
    const tm = t.closest ? t.closest('[data-travelmode]') : null;
    if (tm) { G.travelMode = tm.getAttribute('data-travelmode'); render(); return; }

    // 3. 场景热点
    const hot = t.closest ? t.closest('[data-hot]') : null;
    if (hot && G.S) {
      FRX.UIScene.hotspotClick(G.S, hot.getAttribute('data-hot'), hot.getAttribute('data-hotdata'), ctx);
      return;
    }
    // 底部卡片动作（剧情关口先弹行前确认卡）
    const card = t.closest ? t.closest('[data-card]') : null;
    if (card && G.S) {
      const ckey = card.getAttribute('data-card');
      if (tryGateConfirm({ kind: 'card', key: ckey })) return;
      FRX.UIScene.runCardAction(G.S, ckey, ctx);
      afterAdvanceCommon();
      render(); return;
    }
    // 舞台抉择
    const sk = t.closest ? t.closest('[data-stagekey]') : null;
    if (sk) { doStageChoose(sk.getAttribute('data-stagekey')); return; }

    // 抽屉页签
    const bt = t.closest ? t.closest('[data-bagtab]') : null;
    if (bt) { G.bagTab = bt.getAttribute('data-bagtab'); renderDrawer(); return; }
    const jt = t.closest ? t.closest('[data-journaltab]') : null;
    if (jt) { G.journalTab = jt.getAttribute('data-journaltab'); if (G.journalTab === 'rumor') markRumorsRead(); renderDrawer(); return; }

    // 行囊使用物品
    const bu = t.closest ? t.closest('[data-baguse]') : null;
    if (bu && G.S) {
      const idx = Number(bu.getAttribute('data-baguse'));
      const r = Actions().useInvItem(G.S, idx);
      toast(r.msg);
      afterAdvanceCommon();
      render(); return;
    }
    // 舆图淡墨私注点（《听闻录》手动标一笔 / 抹掉）
    const rp = t.closest ? t.closest('[data-rumpin]') : null;
    if (rp && G.S) {
      const rid = rp.getAttribute('data-rumpin');
      const rr = G.S.playerRumors.find(x => String(x.id) === String(rid));
      if (rr) {
        rr.mapPinned = !rr.mapPinned;
        rr.pinnedNode = rr.nodeId || (FRX.Data.Nodes[rr.place] ? rr.place : (rr.place && rr.place.indexOf('神手谷') >= 0 ? 'shenshou' : rr.place && rr.place.indexOf('青牛') >= 0 ? 'qingniu' : rr.place && rr.place.indexOf('彩霞') >= 0 ? 'caimen' : ((Sref().me(G.S) || {}).location || 'shenshou')));
        toast(rr.mapPinned ? '已在山河舆图的相应方位落了一颗淡墨小点（切到「山河舆图」可见）。' : '已抹掉这条风声上的淡墨私注。');
      }
      renderDrawer(); render(); return;
    }
    // 传闻批注（情报或真或假，玩家自己做标记）
    const rv = t.closest ? t.closest('[data-rumverdict]') : null;
    if (rv && G.S) {
      const rid = rv.getAttribute('data-rid');
      const rr = G.S.playerRumors.find(x => String(x.id) === String(rid));
      if (rr) rr.userVerdict = rv.getAttribute('data-rumverdict');
      renderDrawer(); return;
    }
    // 存读档按钮
    const sa = t.closest ? t.closest('[data-saveact]') : null;
    if (sa) {
      const act = sa.getAttribute('data-saveact');
      const slot = Number(sa.getAttribute('data-slot') || 1);
      if (act === 'save') { if (G.S) saveQuick(slot); }
      if (act === 'load') {
        FRX.Engine.Save.loadAsync(slot).then(r => {
          if (r.ok) { const prevS = G.S; try { G.S = r.S; G.rebirthIntro = null; G.ascendSummary = null; closeDrawer(); render(); toast('已读入第 ' + slot + ' 号卷匣。'); } catch (e) { G.S = prevS; closeDrawer(); render(); toast('该卷匣数据异常，已保留当前进度：' + e.message); } }
          else toast(r.msg);
        });
      }
      if (act === 'delete') { confirmDeleteSlot(slot); }
      if (act === 'export_file') { if (G.S) downloadSaveFile(G.S, '当前'); }
      if (act === 'export_slot') {
        FRX.Engine.Save.loadAsync(slot).then(r => {
          if (r.ok) downloadSaveFile(r.S, slot + '号卷匣'); else toast(r.msg);
        });
      }
      if (act === 'export') {
        if (!G.S) return;
        const txt = FRX.Engine.Save.exportText(G.S);
        const done = () => openCustomModal('存档文本已生成（全选复制发给朋友即可）', `<textarea id="expTa" style="width:100%;height:200px;font-size:13px;">${E(txt)}</textarea>`);
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(() => toast('存档文本已复制到剪贴板，直接粘贴发给朋友即可！')).catch(done);
        else done();
      }
      if (act === 'import') { openSaveImportModal(); }
      return;
    }

    // 抽屉正式 data-fact 转发（不可逆剧情关口先弹行前确认卡）
    const df = t.closest ? t.closest('[data-fact]') : null;
    if (df && G.S) {
      const fact = df.getAttribute('data-fact');
      const ds = {};
      if (df.dataset) Object.keys(df.dataset).forEach(k => { ds[k] = df.dataset[k]; });
      if (tryGateConfirm({ kind: 'fact', key: fact, dataset: ds })) return;
      FRX.UIScene.handleDrawerFact(G.S, fact, df, ctx);
      afterAdvanceCommon();
      render(); return;
    }

    // 测试抽屉指令
    const ta = t.closest ? t.closest('[data-testact]') : null;
    if (ta && G.S) { runTestAction(ta.getAttribute('data-testact')); return; }

    // 4. data-ui 通用命令
    const ub = t.closest ? t.closest('[data-ui]') : null;
    if (!ub) return;
    handleUICommand(ub.getAttribute('data-ui'), ub);
  });

  // 剧情关口行前确认：不阻止沙盒自由，先把代价与准备清单摆到玩家眼前
  function tryGateConfirm(req) {
    if (!G.S || G.S.stage) return false;
    const token = req.kind + ':' + req.key;
    if (G.S.flags && G.S.flags.bypassGateOnce === token) { delete G.S.flags.bypassGateOnce; return false; }
    const info = FRX.Engine.Guide.gateInfo(G.S, req.kind, req.key);
    if (!info) return false;
    G.pendingGate = Object.assign({}, req, { token });
    const okCount = info.recommends.filter(r => r.ok).length;
    const html = `<div class="gate-modal">
      <div class="gm-intro">${E(info.will)}</div>
      <div class="gm-check-head">行前准备核对 <span>已就绪 ${okCount}/${info.recommends.length} 项（不达标也能去，后果自负）</span></div>
      <div class="gm-check-list">
        ${info.recommends.map(r => `<div class="gm-check-item ${r.ok ? 'ok' : 'lack'}"><span class="gci-ico">${r.ok ? '✓' : '!'}</span><span>${E(r.text)}</span></div>`).join('')}
      </div>
      <div class="gm-tip canon"><b>稳妥活路：</b>${E(info.canonTip)}</div>
      <div class="gm-tip prep"><b>周全备战参考：</b>${E(info.prepTip)}</div>
      <div class="gm-foot">
        <button class="btn-ink btn-dai" data-ui="close_modal">返回准备</button>
        <button class="btn-ghost" data-ui="gate_open_guide">翻分步手册</button>
        <button class="btn-ink gm-danger-btn" data-ui="gate_proceed">${E(info.confirmLabel || '我已做好准备，继续')}</button>
      </div>
    </div>`;
    openCustomModal('朱砂关口 · 行前确认', html);
    return true;
  }

  function SfSetMartialTab() { if (G.S) { G.S.flags = G.S.flags || {}; G.S.flags.cultivateTab = 'martial'; } }
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function' && !window.__frxLifeResizeBound) {
    window.__frxLifeResizeBound = true;
    let _wasMob = window.innerWidth <= 860;
    let _rzTimer = null;
    window.addEventListener('resize', () => {
      const isMob = window.innerWidth <= 860;
      if (isMob !== _wasMob) { _wasMob = isMob; clearTimeout(_rzTimer); _rzTimer = setTimeout(() => { try { render(); } catch (_) {} }, 100); }
    });
  }
  function handleUICommand(cmd, ub) {
    if (cmd === 'retry_drawer') { if (G.drawer) { G._resetDrawerScroll = true; openDrawer(G.drawer, G.drawerData); } return; }
    if (cmd === 'close_modal') { closeModal(); return; }
    if (cmd === 'bt_moment_close') { closeModal(); return; }
    if (cmd === 'bt_moment_go') {
      const btAct = ub ? ub.getAttribute('data-btact') : 'cultivate';
      closeModal();
      const S = G.S; if (!S) return;
      S.flags = S.flags || {};
      if (btAct === 'martial') { S.flags.cultivateTab = 'martial'; openDrawer('cultivate', {}); render(); return; }
      if (btAct === 'lifei') { S.flags.cultivateTab = 'martial'; FRX.Stages.LifeNpc.openDialogue(S, 'npc_lifeiyu'); render(); return; }
      if (btAct === 'farm') { openDrawer('farm', {}); render(); return; }
      S.flags.cultivateTab = 'xiuxian'; openDrawer('cultivate', {}); render();
    }
    if (cmd === 'gate_open_guide') { closeModal(); openDrawer('guide', {}); return; }
    if (cmd === 'gate_proceed') {
      const req = G.pendingGate;
      G.pendingGate = null;
      closeModal();
      if (!req || !G.S) return;
      const curScene = G.tab;
      const fakeDs = req.dataset || {};
      const fakeEl = { dataset: fakeDs, getAttribute(k) { if (k === 'data-fact') return req.key; return null; } };
      G.S.flags = G.S.flags || {};
      G.S.flags.bypassGateOnce = req.token;
      try {
        if (req.kind === 'fact') FRX.UIScene.handleDrawerFact(G.S, req.key, fakeEl, ctx);
        else FRX.UIScene.runCardAction(G.S, req.key, ctx);
      } finally {
        if (G.S && G.S.flags) delete G.S.flags.bypassGateOnce;
      }
      afterAdvanceCommon();
      render();
      return;
    }
    if (cmd === 'close_drawer') { closeDrawer(); return; }
    if (cmd === 'open_bottle_mystery') { openDrawer('bottleMystery', {}); return; }
    if (cmd === 'toggle_custom') {
      // 只切换 DOM 展开态，不整页重绘，避免丢失用户已输入的命格表单
      const card = document.querySelector('.origin-card.custom');
      if (!card) return;
      const open = !card.classList.contains('is-open');
      card.classList.toggle('is-open', open);
      if (ub) ub.setAttribute('aria-expanded', open ? 'true' : 'false');
      const act = ub ? ub.querySelector('.ct-act') : null;
      if (act) act.innerHTML = (open ? '收起' : '展开') + '<i class="ct-chev" aria-hidden="true"></i>';
      return;
    }
    if (cmd === 'roll_name') {
      const pool = ['张石头', '陈阿禾', '林小树', '周铁生', '柳冬青', '王栓柱', '李谷雨', '赵阿荞', '孙守田', '何青禾'];
      const inp = document.getElementById('customName');
      if (inp) { const cur = inp.value.trim(); let next = cur; for (let i = 0; i < 6 && next === cur; i++) next = pool[Math.floor(Math.random() * pool.length)]; inp.value = next; inp.focus(); }
      return;
    }
    if (cmd === 'pick_root') {
      const key = ub.getAttribute('data-root') || '';
      const tips = {
        '': '随缘：开局不知灵根好坏，修炼引气后才试得出来。',
        'five': '五灵根：资质最慢，但五行俱全、后劲足，要熬得住。',
        'four': '四灵根：资质平平、修行偏慢，靠心细和肯熬找机会。',
        'triple': '三灵根：修炼比普通人顺畅，开局更有优势，但江湖一样危险。',
        'none': '凡胎：无法修仙，可靠种田、经商、习武攒家业，给下一世留家底。'
      };
      const hid = document.getElementById('customRoot');
      if (hid) hid.value = key;
      const panel = document.getElementById('customMingPan');
      if (panel) panel.querySelectorAll('[data-ui="pick_root"]').forEach(b => { const on = b.getAttribute('data-root') === key; b.classList.toggle('is-sel', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      const rt = document.querySelector('#mpVerdict .mv-root');
      if (rt) rt.textContent = tips[key] || tips[''];
      return;
    }
    if (cmd === 'pick_origin') {
      const key = ub.getAttribute('data-origin') || 'qingniu';
      const tips = {
        'qingniu': '青牛镇：镇上就有药铺和集市，好找活干、好卖药材。',
        'wuli': '五里沟：韩立老家，开销小，适合种田练武稳稳起步。',
        'shenshou': '神手谷：直接进药园当杂役，离药田近，但离墨大夫也近。'
      };
      const hid = document.getElementById('customOrigin');
      if (hid) hid.value = key;
      const panel = document.getElementById('customMingPan');
      if (panel) panel.querySelectorAll('[data-ui="pick_origin"]').forEach(b => { const on = b.getAttribute('data-origin') === key; b.classList.toggle('is-sel', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      const ot = document.querySelector('#mpVerdict .mv-org');
      if (ot) ot.textContent = tips[key] || tips.qingniu;
      return;
    }
    if (cmd === 'start_hanli') {
      G.S = Sref().createWorld('hanli', { seed: (Date.now() % 2147483647) >>> 0 });
      G.tab = 'scene'; G.rebirthIntro = null; G.ascendSummary = null;
      const p = me();
      Sref().addLifeLog(G.S, p.uid, '越历六十四年秋，你在神手谷当医徒已是第五个年头。皮袋底还压着那只四年前捡来、一直没打开的小绿瓶；后屋的墨师父今日精神不错，一早吩咐人传话，叫你空了过去坐坐。');
      render(); openDrawer('origin', { page: 0 }); return;
    }
    if (cmd === 'start_custom') {
      const nameEl = document.getElementById('customName');
      const rootEl = document.getElementById('customRoot');
      const orgEl = document.getElementById('customOrigin');
      const rk = rootEl && rootEl.value ? rootEl.value : undefined;
      G.S = Sref().createWorld('custom', { seed: (Date.now() % 2147483647) >>> 0, name: nameEl && nameEl.value.trim() ? nameEl.value.trim() : undefined, rootKey: rk, originNode: orgEl ? orgEl.value : 'qingniu' });
      G.tab = 'scene'; G.rebirthIntro = null;
      const p = me();
      Sref().addLifeLog(G.S, p.uid, '这一世你叫 ' + p.name + '，落在' + ((FRX.Data.Nodes[p.location] || {}).name || '镜州') + '。乡野间有些关于你根骨的只言片语，是真是假谁也说不准——是几等灵根、还是凡胎一个，得等你服引气散试过药性、或进仙门登上测灵碑才知道。');
      toast('欢迎来到凡人世界。你现在是' + p.name + '，根骨未验——可攒银买引气散试灵，或先免费吐纳感气。');
      render(); openDrawer('origin', { page: 0 }); return;
    }
    if (cmd === 'del_slot') {
      confirmDeleteSlot(Number(ub.getAttribute('data-slot') || 1));
      return;
    }
    if (cmd === 'import_save_menu') { openSaveImportModal(); return; }
    if (cmd === 'load_slot') {
      const slot = Number(ub.getAttribute('data-slot'));
      FRX.Engine.Save.loadAsync(slot).then(r => {
        if (r.ok) { const prevS = G.S; try { G.S = r.S; G.rebirthIntro = null; render(); } catch (e) { G.S = prevS; render(); toast('该卷匣数据异常，已保留当前进度：' + e.message); } }
        else toast(r.msg);
      });
      return;
    }
    if (cmd === 'back_to_prologue_from_death' || cmd === 'restart_prologue') {
      G.S = null; G.drawer = null; closeDrawer(); render(); return;
    }
    if (cmd === 'do_rebirth') {
      if (!G.S) return;
      Clock().rebirthIntoNewLife(G.S, {});
      G.rebirthIntro = true; G.drawer = null; closeDrawer();
      render(); return;
    }
    if (cmd === 'finish_rebirth_intro') { G.rebirthIntro = false; render(); return; }

    // 时光沙漏
    if (cmd === 'time_day' || cmd === 'time_month' || cmd === 'time_season') {
      const S = G.S;
      const days = cmd === 'time_day' ? 1 : (cmd === 'time_month' ? 30 : 90);
      const mode = days === 1 ? 'normal' : 'cultivate';
      if (mode === 'cultivate') {
        const pid = (S.flags && S.flags.cultPillChoice) ? S.flags.cultPillChoice : '';
        const r = Actions().cultivate(S, days, pid);
        if (r && r.msg) toast(r.msg);
      } else {
        const r = Actions().advanceTime(S, 1, 'normal');
        if (r.stoppedBy && r.stoppedBy !== '角色已死亡') toast(r.stoppedBy);
        else {
          const b = S.world.bottle;
          const bInfo = (b.ownerUid === S.playerUid && !Laws().isBottleMastered(S)) ? ` · 皮袋里的小绿瓶似乎有一分不易察觉的微凉` : '';
          toast(`日子走到了 ${Sref().formatDay(S.day)}（+1 日）· 修为真元 ${Math.round(me().exp || 0)} 点${bInfo}`);
        }
      }
      afterAdvanceCommon();
      render();
      const hg = document.getElementById('hourglassBox');
      if (hg) { hg.classList.remove('hg-flash'); void hg.offsetWidth; hg.classList.add('hg-flash'); setTimeout(() => hg.classList.remove('hg-flash'), 900); }
      if (FRX.Sfx) FRX.Sfx.play(mode === 'cultivate' ? 'pill' : 'page');
      return;
    }

    if (cmd === 'toggle_sfx') { if (FRX.Sfx) { FRX.Sfx.toggle(); toast(FRX.Sfx.isEnabled() ? '轻音效已开启（水滴、翻书、小瓶灵光、破境钟磬）' : '已切至静音模式'); } render(); return; }
    if (cmd === 'relay_act') {
      const act = ub ? ub.getAttribute('data-act') : '';
      closeDrawer();
      if (act && FRX.UIScene.guideAction) FRX.UIScene.guideAction(G.S, act, '', ctx);
      render();
      return;
    }
    if (cmd === 'relay_focus') {
      // 在当前抽屉内找到该细步最相关的操作按钮并滚动到它眼前 + 金光脉冲提示
      const sel = document.getElementById('drawerBody');
      if (sel) {
        let btn = null;
        const curAct = (currentGuideStepInfo(G.S).cur || {}).act || '';
        if (G.drawer === 'farm') {
          btn = sel.querySelector('.recipe-target-board [data-rec="1"]') || sel.querySelector('[data-fact="waterPlot"]:not(:disabled)') || sel.querySelector('[data-fact="harvestPlot"]:not(:disabled)');
        } else if (G.drawer === 'cultivate') {
          btn = sel.querySelector('.cult-main-btn:not(:disabled)') || sel.querySelector('[data-fact="refine"]') || sel.querySelector('[data-fact="trySenseQi"]:not(:disabled)');
        } else if (G.drawer === 'bag') {
          btn = sel.querySelector('[data-baguse]') || sel.querySelector('[data-fact]');
        } else {
          btn = sel.querySelector('.recipe-target-board .zhu, .btn-sm.zhu-solid, .btn-ink.btn-zhu, .btn-sm.zhu, [data-fact]:not(:disabled)');
        }
        if (btn) {
          btn.scrollIntoView({ behavior: 'smooth', block: 'center' });
          btn.classList.remove('relay-pulse'); void btn.offsetWidth; btn.classList.add('relay-pulse');
          setTimeout(() => btn.classList.remove('relay-pulse'), 2200);
          if (FRX.Sfx) FRX.Sfx.play('seal');
        } else {
          toast('本页可先读上方说明卡，或关闭抽屉回主场景看右栏细步指引。');
        }
      }
      return;
    }

    // tab 切换
    if (cmd === 'tab_scene') { G.tab = 'scene'; render(); return; }
    if (cmd === 'tab_map') { G.tab = 'map'; render(); return; }
    if (cmd === 'close_map_sel') { G.selectedNode = null; render(); return; }
    if (cmd === 'start_travel') {
      const toId = ub.getAttribute('data-to');
      const r = Actions().travelTo(G.S, toId, G.travelMode);
      toast(r.msg);
      G.selectedNode = null; G.tab = 'scene';
      afterAdvanceCommon();
      render(); return;
    }

    // 行藏 / 手札 / 存档
    if (cmd === 'open_bag') { openDrawer('bag'); return; }
    if (cmd === 'open_journal') { openDrawer('journal'); render(); return; }
    if (cmd === 'open_life_log') { openDrawer('journal', { tab: 'log' }); render(); return; }
    if (cmd === 'open_journal_family') { openDrawer('journal', { tab: 'family' }); render(); return; }
    if (cmd === 'open_journal_rumor') { openDrawer('journal', { tab: 'rumor' }); render(); return; }
    if (cmd === 'open_martial') { SfSetMartialTab(); FRX.UIScene.guideAction(G.S, 'open_martial', '', ctx); render(); return; }
    if (cmd === 'journal_gossip') {
      const gr = Actions().gossipLocal(G.S);
      G.journalTab = 'rumor';
      markRumorsRead();
      toast(gr.msg);
      afterAdvanceCommon();
      openDrawer('journal', { tab: 'rumor' });
      render();
      return;
    }
    if (cmd === 'journal_goto_tea') {
      closeDrawer();
      FRX.UIScene.guideAction(G.S, 'open_tea_listen', '', ctx);
      render();
      return;
    }
    if (cmd === 'open_save') { openDrawer('save'); return; }
    if (cmd === 'open_guide') { openDrawer('guide'); return; }
    if (cmd === 'open_lore_book') {
      G.S.flags = G.S.flags || {};
      G.S.flags.guideTab = 'lore';
      if (FRX.Engine.Lore && FRX.Engine.Lore.markLoreViewed) FRX.Engine.Lore.markLoreViewed(G.S);
      openDrawer('guide', { tab: 'lore' }); render(); return;
    }
    if (cmd === 'open_jobs') { openDrawer('jobs'); return; }
    if (cmd === 'toggle_font') {
      G.fontMode = G.fontMode === 'serif' ? 'sans' : 'serif';
      applyFontMode(); render(); return;
    }
    if (cmd === 'side_tab_stream') { G.sideTab = 'stream'; render(); return; }
    if (cmd === 'side_tab_heart') { G.sideTab = 'heart'; render(); return; }
    if (cmd === 'map_jump_node') {
      G.tab = 'map'; G.selectedNode = ub ? ub.getAttribute('data-node') : null; closeDrawer(); render(); return;
    }
    if (cmd === 'guide_act') {
      const act = ub ? ub.getAttribute('data-act') : 'open_guide';
      FRX.UIScene.guideAction(G.S, act, '', ctx);
      afterAdvanceCommon();
      render();
      return;
    }

    // 拆墨大夫遗书（随处可拆，不需特定舞台）
    if (cmd === 'read_letter_now') {
      const r = Stages().MoClash.readMoLetterOnPerson(G.S, me());
      if (!r.ok) { toast(r.msg); return; }
      openCustomModal('墨居仁绝笔家书', `<div style="white-space:pre-wrap;font-size:14.5px;line-height:1.95;color:#2b2926;background:rgba(255,252,245,0.7);padding:12px;border-radius:4px;">${E(r.letterText)}</div>
        <div style="margin-top:12px;font-size:14px;color:#a63a2b;line-height:1.85;font-weight:bold;">${E(r.note)}</div>
        <div style="margin-top:8px;font-size:13.5px;color:#5b544a;line-height:1.8;">${E(r.extraInfo)}</div>
        <div style="text-align:right;margin-top:14px;"><button class="btn-ink" data-ui="close_modal" style="padding:7px 18px;font-size:14px;">把信仔细收进怀里</button></div>`);
      render(); return;
    }

    // 归还暖阳宝玉结善缘（若偷了宝玉解完毒想洗白）
    if (cmd === 'return_jade_yan') {
      const S = G.S, p = me();
      Sref().removeItem(p, 'item_warm_jade', 1);
      p._holdWarmJade = false;
      Sref().addItem(S.people.npc_yanshi, 'item_warm_jade', 1);
      if (S.world.yan) { S.world.yan.grudge = false; S.world.yan.trust += 20; }
      toast('你将那块温润的暖阳宝玉重新包好，托人悄悄送回了墨府严氏妆匣，附了一张字条：“物归原主，救命之情记下，冒犯之罪求恕。”严氏摸着失而复得的宝玉沉默良久，终究没有再追究。');
      render(); return;
    }

    // 右栏心上事快捷跳转
    if (cmd === 'heart_mohouse') { openDrawer('moRoomDoor'); return; }
    if (cmd === 'heart_goshenshou' || cmd === 'heart_gocaimen') { G.tab = 'map'; G.selectedNode = cmd === 'heart_goshenshou' ? 'shenshou' : 'caimen'; render(); return; }
    if (cmd === 'heart_jiayuan' || cmd === 'go_jiayuan_hint') { G.tab = 'map'; G.selectedNode = 'jiayuan'; render(); return; }
    if (cmd === 'heart_war') {
      if (G.S.world.wolfWar.state === 'erupted' && !G.S.stage) { Stages().WorldStages.enterWolfWar(G.S); render(); }
      return;
    }
    if (cmd === 'jump_stage_mo_antidote') { closeDrawer(); Stages().MoClash.enterMoAntidote(G.S); render(); return; }

    // 升仙令结卷
    if (cmd === 'ascend_choice') {
      const S = G.S, p = me();
      if (Laws().rootKnowledgeOf(p) !== 'measured') {
        p.rootKnowledge = 'measured';
        S.flags.ascendMeasuredDay = S.day;
        Sref().addLifeLog(S, p.uid, '仙门测灵：黄枫谷执事仙师以测灵法器为你正式勘验灵根，报出「' + (Laws().TRUE_ROOT_LABEL[p.rootKey] || '') + '」。至此，你终于确切知道自己灵根的名目与优劣。');
      }
      G.ascendSummary = true; render(); return;
    }
    if (cmd === 's1_join_sect') {
      const S = G.S;
      const holdsTok = !!(S.world.shenxianLing && S.world.shenxianLing.ownerId === S.people[S.playerUid].uid);
      const r = FRX.Engine.CanonTrack.S1.joinSect(S, { channel: holdsTok ? 'token' : 'ascend' });
      toast(r.msg || '');
      if (r && r.ok) { G.ascendSummary = false; G.drawer = 'sectLife'; G.drawerData = { tab: 'overview' }; }
      render(); return;
    }
    if (cmd === 'stay_mortal_world') { G.ascendSummary = false; toast('你选择暂留在人间——测灵结果已记入你的档案，仙缘之门也随时为你开着。'); render(); return; }
    if (cmd === 'finish_ascend_end') {
      toast('「仙缘初叩」已达成！你的人物将在仙门玉册上继续修行。现在返回择世页。');
      G.ascendSummary = false; G.S = null; render(); return;
    }
  }

  function runTestAction(act) {
    const S = G.S, p = me();
    switch (act) {
      case 'go_shenshou': p.location = 'shenshou'; toast('已移至神手谷（测试移动）'); break;
      case 'go_qingniu': p.location = 'qingniu'; toast('已移至青牛镇（测试移动）'); break;
      case 'go_caimen': p.location = 'caimen'; toast('已移至彩霞山（测试移动）'); break;
      case 'go_jiayuan': p.location = 'jiayuan'; toast('已移至嘉元城（测试移动）'); break;
      case 'give_silver': p.silver = +(p.silver + 200).toFixed(1); toast('给予 200 两白银（测试发放）'); break;
      case 'give_pills':
        Sref().addItem(p, 'pill_huanglong', 20); Sref().addItem(p, 'pill_jinsui', 10); Sref().addItem(p, 'pill_yangjing', 10); Sref().addItem(p, 'seed_sanwu', 10); Sref().addItem(p, 'seed_huanglong', 10);
        Sref().addItem(p, 'wpn_dutie', 10); Sref().addItem(p, 'talisman_huodan', 5); Sref().addItem(p, 'item_feijian', 1);
        toast('已按行藏正式账本发放测试丹药、符箓与飞剑'); break;
      case 'open_mo_worm': closeDrawer(); Stages().MoClash.enterMoWorm(S); break;
      case 'open_wolf_war':
        S.world.wolfWar.state = 'erupted'; if (!S.world.wolfWar.startedDay) S.world.wolfWar.startedDay = S.day;
        p.location = 'caimen'; closeDrawer(); Stages().WorldStages.enterWolfWar(S); break;
      case 'open_yan': p.location = 'jiayuan'; closeDrawer(); Stages().WorldStages.enterYanTalk(S); break;
      case 'advance_90': Actions().cultivate(S, 90, undefined); afterAdvanceCommon(); toast('已打坐修炼 90 天'); break;
      case 'advance_1y': Actions().cultivate(S, 365, undefined); afterAdvanceCommon(); toast('已闭关修行一年'); break;
      case 'kill_player': S.stage = null; Clock().killPerson(S, p, '测试匕首自裁（验证生死录与跨世机制）'); break;
    }
    closeDrawer(); render();
  }

  // 暴露给自动化 CDP 脚本的只读快照与正式 action 转发
  root.__FRX_TEST__ = {
    state: () => G.S ? JSON.parse(JSON.stringify(G.S)) : null,
    raw: () => G.S,
    ui: () => ({ tab: G.tab, drawer: G.drawer, hasStage: !!(G.S && G.S.stage), rebirth: !!(G.S && G.S.pendingRebirth), prologue: !G.S }),
    startHanLi: () => handleUICommand('start_hanli'),
    startCustom: (opts) => {
      G.S = Sref().createWorld('custom', Object.assign({ seed: 8888 }, opts || {}));
      render();
    },
    // 所有转发只调正式模块，不改私字段
    advance: (days, mode) => { const r = Actions().advanceTime(G.S, days, mode || 'cultivate'); afterAdvanceCommon(); render(); return r; },
    stageChoose: (key) => { doStageChoose(key); return Stages().render(G.S); },
    refresh: () => { render(); },
    stageRender: () => Stages().render(G.S),
    card: (key) => { FRX.UIScene.runCardAction(G.S, key, ctx); afterAdvanceCommon(); render(); },
    drawer: (t, d) => { openDrawer(t, d); },
    uiCmd: (cmd) => handleUICommand(cmd),
    actions: () => FRX.Engine.Actions,
    Stages: () => FRX.Stages
  };

  if (typeof document !== 'undefined' && document.getElementById('app')) {
    render();
    // 启动预热 IndexedDB 溢出卷匣缓存；若预热完成时玩家已打开存档抽屉则轻量刷新列表
    if (FRX.Engine.Save && FRX.Engine.Save.init) {
      FRX.Engine.Save.init().then(ok => { if (ok && G.drawer === 'save') refreshDrawer(); }).catch(() => {});
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);

