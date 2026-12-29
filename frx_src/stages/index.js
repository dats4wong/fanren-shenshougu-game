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

  function choose(S, key) {
    const st = S.stage;
    if (!st) return { ok: false, msg: '当前不在特殊戏台中。' };
    if (key === '__leave_stage') { S.stage = null; return { ok: true, done: true }; }

    let res;
    switch (st.type) {
      case 'mo_worm': res = Stages.MoClash.wormChoose(S, key); break;
      case 'mo_antidote': res = Stages.MoClash.antidoteChoose(S, key); break;
      case 'soulwar': res = Stages.MoClash.soulChoose(S, key); break;
      case 'mo_aftermath': res = Stages.MoClash.afterChoose(S, key); break;
      case 'combat': {
        res = Stages.Combat.combatChoose(S, key);
        // 曲魂铁奴护主减伤：战斗每回合结算完成后若玩家受损且有曲魂，回弹部分伤害（已扣的还一点）
        if (S.stage && S.stage.type === 'combat' && S.stage.hasQuHunGuard) {
          const me = S.people[S.playerUid];
          me.hp = Math.min(me.maxHp, me.hp + 5);
        }
        break;
      }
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
