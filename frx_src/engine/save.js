/* 三槽独立存档（键名 frx_v07_sgs_save_1/2/3），与所有旧 HTML 完全隔离 */
(function (root) {
  'use strict';
  const FRX = root.FRX = root.FRX || {};
  FRX.Engine = FRX.Engine || {};

  const PREFIX = 'frx_v07_sgs_save_';
  const KEYS = [1, 2, 3].map(i => PREFIX + i);

  function save(S, slot) {
    const k = KEYS[(slot || 1) - 1];
    try {
      const copy = JSON.parse(JSON.stringify(S));
      localStorage.setItem(k, JSON.stringify({ meta: { savedAt: Date.now(), day: S.day, name: (S.people[S.playerUid] || {}).name, lifeNum: S.lifeNum, age: ((S.day - (S.people[S.playerUid] || { birthDay: 0 }).birthDay) / 365).toFixed(1) }, data: copy }));
      return { ok: true, msg: '已存入第 ' + (slot || 1) + ' 号卷匣。' };
    } catch (e) {
      return { ok: false, msg: '存档失败（浏览器本地存储不可用）：' + e.message };
    }
  }

  function load(slot) {
    const k = KEYS[(slot || 1) - 1];
    try {
      const raw = localStorage.getItem(k);
      if (!raw) return { ok: false, msg: '这一格卷匣是空的。' };
      const obj = JSON.parse(raw);
      if (!obj || !obj.data) return { ok: false, msg: '卷匣内容格式不对，未读取。' };
      const v = validateState(obj.data);
      if (!v.ok) return { ok: false, msg: '卷匣已损坏或不完整，未读取：' + v.msg };
      const S = (FRX.Engine.State && FRX.Engine.State.hydrateState) ? FRX.Engine.State.hydrateState(obj.data) : obj.data;
      return { ok: true, S, meta: obj.meta };
    } catch (e) {
      return { ok: false, msg: '读档失败：' + e.message };
    }
  }

  function listSlots() {
    return KEYS.map((k, idx) => {
      try {
        const raw = localStorage.getItem(k);
        if (!raw) return { slot: idx + 1, empty: true };
        const obj = JSON.parse(raw);
        return Object.assign({ slot: idx + 1, empty: false }, obj.meta);
      } catch (e) { return { slot: idx + 1, empty: true }; }
    });
  }

  function clear(slot) {
    try { localStorage.removeItem(KEYS[(slot || 1) - 1]); return { ok: true }; } catch (e) { return { ok: false }; }
  }

  // 校验人生数据核心结构，防止坏档导入后读不到主角而崩溃
  function validateState(S) {
    if (!S || typeof S !== 'object' || Array.isArray(S)) return { ok: false, msg: '内容不是有效的存档对象。' };
    if (!S.people || typeof S.people !== 'object') return { ok: false, msg: '缺少人物账本（people），不是本游戏的存档。' };
    if (!S.playerUid || !S.people[S.playerUid]) return { ok: false, msg: '找不到主角人物数据（playerUid 对不上），存档可能已损坏。' };
    if (!S.world || typeof S.world !== 'object') return { ok: false, msg: '缺少世界时钟数据（world），存档不完整。' };
    if (!S.world.bottle || typeof S.world.bottle !== 'object') return { ok: false, msg: '缺少小绿瓶世界账（world.bottle），存档不完整。' };
    if (!S.world.shenxianLing || typeof S.world.shenxianLing !== 'object') return { ok: false, msg: '缺少升仙令流转账（world.shenxianLing），存档不完整。' };
    if (typeof S.day !== 'number' || !isFinite(S.day)) return { ok: false, msg: '存档日期数据异常。' };
    return { ok: true };
  }

  // 兼容三种格式：裸人生 S、卷匣包装 {meta,data}、导出文件 {format,meta,data}
  function parseSaveText(text) {
    if (!text || !String(text).trim()) return { ok: false, msg: '请先选择存档文件，或粘贴存档文本。' };
    let obj;
    try { obj = JSON.parse(String(text).trim()); }
    catch (e) { return { ok: false, msg: '不是有效的 JSON 文本，请确认复制完整或选择了正确的 .json 存档文件。' }; }
    const S = (obj && obj.data && typeof obj.data === 'object') ? obj.data : obj;
    const v = validateState(S);
    if (!v.ok) return v;
    const clean = JSON.parse(JSON.stringify(S));
    const hydrated = (FRX.Engine.State && FRX.Engine.State.hydrateState) ? FRX.Engine.State.hydrateState(clean) : clean;
    return { ok: true, S: hydrated, meta: (obj && obj.meta) || null };
  }

  function buildMeta(S) {
    const p = (S.people && S.people[S.playerUid]) || {};
    const age = ((S.day - (p.birthDay || 0)) / 365).toFixed(1);
    return { savedAt: Date.now(), day: S.day, name: p.name || '无名氏', lifeNum: S.lifeNum || 1, age };
  }

  function exportText(S) {
    const v = validateState(S);
    if (!v.ok) throw new Error(v.msg);
    return JSON.stringify({ format: 'frx_v07_sgs_save', version: 1, meta: buildMeta(S), data: S }, null, 1);
  }

  FRX.Engine.Save = { save, load, listSlots, clear, validateState, parseSaveText, exportText, buildMeta, KEYS };
})(typeof globalThis !== 'undefined' ? globalThis : this);
