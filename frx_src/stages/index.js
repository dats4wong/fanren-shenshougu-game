/* 情境舞台统一入口：FRX.Stages.render(S) 返回视图模型，FRX.Stages.choose(S, key) 处理抉择 */
(function (root) {
  'use strict';
  const FRX = root.FRX = root.FRX || {};
  FRX.Stages = FRX.Stages || {};
  const Stages = FRX.Stages;

  function render(S) {
    const st = S.stage;
    if (!st) return null;
    switch (st.type) {
      case 'mo_worm': return Stages.MoClash.wormView(S);
      case 'mo_antidote': return Stages.MoClash.antidoteView(S);
      case 'soulwar': return Stages.MoClash.soulView(S);
      case 'mo_aftermath': return Stages.MoClash.afterView(S);
      case 'combat': return Stages.Combat.combatView(S);
      case 'loot': return Stages.Combat.lootView(S);
      case 'wolf_war': return Stages.WorldStages.wolfView(S);
      case 'yan_talk': return Stages.WorldStages.yanView(S);
      case 'jade_heal': return Stages.WorldStages.jadeView(S);
      case 'dialogue': return Stages.LifeNpc.dialogueView(S);
      default: return { title: st.title || '情境', art: st.art || 'valley', narration: st.log || ['你静观其变。'], actions: [{ key: '__leave_stage', label: '收拢心神离开此处', sub: '' }] };
    }
  }

  // 非战斗舞台兜底离场（未知舞台 __leave_stage 按钮专用）：委托各舞台原生离场结算，不裸抹舞台绕过搜尸/押金/墨宽限账
  function leaveStage(S) {
    const st = S.stage;
    if (!st) return { ok: true, done: true };
    switch (st.type) {
      case 'loot': return Stages.Combat.lootChoose(S, 'loot_done');
      case 'dialogue': return Stages.LifeNpc.dialogueChoose(S, 'bye');
      case 'jade_heal': return Stages.WorldStages.jadeHealChoose(S, 'leave');
      case 'yan_talk': return Stages.WorldStages.yanChoose(S, 'leave');
      case 'wolf_war': return Stages.WorldStages.wolfChoose(S, 'leave_war');
      case 'mo_worm': return Stages.MoClash.wormChoose(S, 'leave');
      case 'mo_antidote': return Stages.MoClash.antidoteChoose(S, st.step > 0 ? 'leave' : 'leave_defer');
      case 'mo_aftermath': return Stages.MoClash.afterChoose(S, 'leave');
      case 'combat':
      case 'soulwar':
        return { ok: false, msg: '斗法或识海夺舍正在紧要关头，不能凭空抽身离场（请用面板中的撤离或应对选项）。' };
      default:
        S.stage = null; return { ok: true, done: true };
    }
  }

  function choose(S, key) {
    const st = S.stage;
    if (!st) return { ok: false, msg: '当前不在特殊戏台中。' };
    if (key === '__leave_stage') return leaveStage(S);

    let res;
    switch (st.type) {
      case 'mo_worm': res = Stages.MoClash.wormChoose(S, key); break;
      case 'mo_antidote': res = Stages.MoClash.antidoteChoose(S, key); break;
      case 'soulwar': res = Stages.MoClash.soulChoose(S, key); break;
      case 'mo_aftermath': res = Stages.MoClash.afterChoose(S, key); break;
      case 'combat': res = Stages.Combat.combatChoose(S, key); break;
      case 'loot': res = Stages.Combat.lootChoose(S, key); break;
      case 'wolf_war': res = Stages.WorldStages.wolfChoose(S, key); break;
      case 'yan_talk': res = Stages.WorldStages.yanChoose(S, key); break;
      case 'jade_heal': res = Stages.WorldStages.jadeHealChoose(S, key); break;
      case 'dialogue': res = Stages.LifeNpc.dialogueChoose(S, key); break;
      default: S.stage = null; return { ok: true };
    }
    // 后台若世界产生了新棋局变动或死亡，交由调用方统一刷新与检查转生
    return res || { ok: true };
  }

  Stages.render = render;
  Stages.choose = choose;
})(typeof globalThis !== 'undefined' ? globalThis : this);
