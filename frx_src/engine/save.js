/* 三槽独立存档（键名 frx_v07_sgs_save_1/2/3），与所有旧 HTML 完全隔离。
   常规卷匣同步落 localStorage（单次 stringify，签名不变）；超配额时自动溢出到 IndexedDB 大容量卷匣层，
   localStorage 仅留轻量索引 { meta, __idb:1 }，并提供异步读档 loadAsync(slot) 与启动预热 init()。 */
(function (root) {
  'use strict';
  const FRX = root.FRX = root.FRX || {};
  FRX.Engine = FRX.Engine || {};

  const PREFIX = 'frx_v07_sgs_save_';
  const KEYS = [1, 2, 3].map(i => PREFIX + i);
  const IDB_NAME = 'frx_v07_sgs_idb_v1';
  const IDB_STORE = 'saves';

  let idbDbP = null;
  let writeTail = Promise.resolve();
  let lastWriteOp = Promise.resolve();
  let initP = null;
  const idbCache = Object.create(null); // k -> { meta, text } 内存热缓存（写入或预热后放入，同步读立即可用）
  const idbKnown = Object.create(null); // k -> true 已知该槽有 IDB 记录
  let idbInitDone = false; // 首次深层存储预热是否已完成（防预热中途把正常大档误标正文缺失）

  function hasIDB() {
    return typeof indexedDB !== 'undefined' && indexedDB && typeof indexedDB.open === 'function';
  }

  function openDB() {
    if (!hasIDB()) return Promise.resolve(null);
    if (idbDbP) return idbDbP;
    idbDbP = new Promise((resolve, reject) => {
      try {
        const req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
        };
        req.onsuccess = () => {
          const db = req.result;
          db.onversionchange = () => { try { db.close(); } catch (_) {} };
          resolve(db);
        };
        req.onerror = () => reject(req.error || new Error('indexedDB.open 失败'));
        req.onblocked = () => {};
      } catch (e) { reject(e); }
    }).catch(err => { idbDbP = null; throw err; });
    return idbDbP;
  }

  function txExec(mode, fn) {
    return openDB().then(db => new Promise((resolve, reject) => {
      if (!db) { resolve(undefined); return; }
      try {
        const tx = db.transaction(IDB_STORE, mode);
        const store = tx.objectStore(IDB_STORE);
        const req = fn(store);
        let result;
        if (req) req.onsuccess = () => { result = req.result; };
        tx.oncomplete = () => resolve(result);
        tx.onerror = () => reject(tx.error || new Error('IndexedDB 事务失败'));
        tx.onabort = () => reject(tx.error || new Error('IndexedDB 事务中止'));
      } catch (e) { reject(e); }
    }));
  }

  function enqueueWrite(job) {
    lastWriteOp = writeTail.then(job);
    writeTail = lastWriteOp.catch(() => {});
    return lastWriteOp;
  }

  function flush() { return lastWriteOp.catch(() => {}); }

  function readLocalObj(k) {
    try {
      const raw = localStorage.getItem(k);
      if (!raw) return null;
      const obj = JSON.parse(raw);
      return { raw, obj: obj && typeof obj === 'object' ? obj : null };
    } catch (_) { return { raw: null, obj: null, corrupt: true }; }
  }

  function isFullLocal(rec) { return !!(rec && rec.obj && rec.obj.data); }

  // 决定同步路径应采用的完整序列化文本：本地完整档与 IDB 缓存档按来源优先级与 savedAt 时间戳比较
  function pickSyncText(k) {
    const rec = readLocalObj(k);
    if (isFullLocal(rec)) {
      const lsSavedAt = (rec.obj.meta && rec.obj.meta.savedAt) || 0;
      const cached = idbCache[k];
      if (cached && cached.meta && (cached.meta.savedAt || 0) > lsSavedAt) return cached.text;
      return rec.raw;
    }
    if (idbCache[k]) return idbCache[k].text;
    return rec && rec.raw && !rec.obj ? rec.raw : null; // 保留非空损坏原文以便返回原有报错文案
  }

  function parseRecordText(raw) {
    try {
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

  function save(S, slot) {
    const k = KEYS[(slot || 1) - 1];
    try {
      const meta = { savedAt: Date.now(), day: S.day, name: (S.people[S.playerUid] || {}).name, lifeNum: S.lifeNum, age: ((S.day - (S.people[S.playerUid] || { birthDay: 0 }).birthDay) / 365).toFixed(1) };
      const fullText = JSON.stringify({ meta, data: S });
      try {
        localStorage.setItem(k, fullText);
        // 普通通道写入成功后，若该槽曾有 IDB 溢出副本则异步清掉，避免旧副本干扰
        if (idbKnown[k] || idbCache[k]) {
          idbKnown[k] = false; delete idbCache[k];
          if (hasIDB()) enqueueWrite(() => txExec('readwrite', st => st.delete(k))).catch(() => {});
        }
        return { ok: true, msg: '已存入第 ' + (slot || 1) + ' 号卷匣。' };
      } catch (lsErr) {
        if (!hasIDB()) return { ok: false, msg: '存档失败（浏览器本地存储不可用）：' + lsErr.message };
        // 配额溢出：正文写入 IndexedDB，localStorage 只留几百字节的索引占位（写不进占位也不影响内存热缓存与时间戳比较）
        idbCache[k] = { meta, text: fullText };
        idbKnown[k] = true;
        try { localStorage.setItem(k, JSON.stringify({ meta, __idb: 1 })); }
        catch (_) {
          try { localStorage.removeItem(k); localStorage.setItem(k, JSON.stringify({ meta, __idb: 1 })); } catch (__) {}
        }
        const body = fullText;
        enqueueWrite(() => txExec('readwrite', st => st.put({ meta, text: body }, k))).catch(() => {});
        return { ok: true, usedIDB: true, msg: '已存入第 ' + (slot || 1) + ' 号卷匣（已启用大容量卷匣存储）。' };
      }
    } catch (e) {
      return { ok: false, msg: '存档失败（浏览器本地存储不可用）：' + e.message };
    }
  }

  function load(slot) {
    const k = KEYS[(slot || 1) - 1];
    const lsObj = readLocalObj(k);
    if (lsObj && lsObj.obj && lsObj.obj.__idb && !idbCache[k]) {
      if (idbInitDone) return { ok: false, idbMissingBody: true, msg: '卷匣索引尚在，但深层存储中的正文已读不到（可能被浏览器空间清理），无法恢复原档；可在此卷匣位置覆盖保存新档。' };
      return { ok: false, idbPlaceholder: true, needAsync: true, msg: '卷匣索引尚在，正文正从深层存储核对载入，请稍候再点读档。' };
    }
    const text = pickSyncText(k);
    if (text != null) return parseRecordText(text);
    if (idbKnown[k]) return { ok: false, needAsync: true, msg: '卷匣正在从深层存储载入，请稍候再试。' };
    return { ok: false, msg: '这一格卷匣是空的。' };
  }

  function loadAsync(slot) {
    const k = KEYS[(slot || 1) - 1];
    return txExec('readonly', st => st.get(k)).then(rec => {
      let idbItem = null;
      if (rec && typeof rec.text === 'string') {
        idbItem = { meta: rec.meta || {}, text: rec.text };
        idbCache[k] = idbItem; idbKnown[k] = true;
      } else if (idbCache[k]) {
        idbItem = idbCache[k];
      }
      const lsRec = readLocalObj(k);
      const candidates = [];
      if (isFullLocal(lsRec)) {
        const m = (lsRec.obj && lsRec.obj.meta) || {};
        candidates.push({ text: lsRec.raw, savedAt: m.savedAt || 0 });
      }
      if (idbItem) candidates.push({ text: idbItem.text, savedAt: (idbItem.meta && idbItem.meta.savedAt) || 0 });
      if (candidates.length) {
        candidates.sort((a, b) => b.savedAt - a.savedAt);
        return parseRecordText(candidates[0].text);
      }
      if (lsRec && lsRec.obj && lsRec.obj.__idb) return { ok: false, idbMissingBody: true, msg: '此卷匣的索引还在，但深层存储中的正文已读不到（可能被浏览器清理或当时未能写入完成），无法恢复原档；可在此卷匣位置覆盖保存新档。' };
      if (lsRec && lsRec.raw) return parseRecordText(lsRec.raw);
      return { ok: false, msg: '这一格卷匣是空的。' };
    }).catch(() => load(slot));
  }

  function listSlots() {
    return KEYS.map((k, idx) => {
      const rec = readLocalObj(k);
      const isPlaceholder = !!(rec && rec.obj && rec.obj.__idb);
      let lsMeta = isFullLocal(rec) ? ((rec.obj && rec.obj.meta) || {}) : null;
      if (!lsMeta && isPlaceholder && rec.obj.meta) lsMeta = rec.obj.meta;
      const idbMeta = idbCache[k] && idbCache[k].meta;
      const useIDB = !!idbMeta && (!lsMeta || (idbMeta.savedAt || 0) >= (lsMeta.savedAt || 0));
      const meta = useIDB ? idbMeta : lsMeta;
      if (!meta && idbKnown[k]) return { slot: idx + 1, empty: true };
      if (meta) {
        const out = Object.assign({ slot: idx + 1, empty: false }, meta);
        if (isPlaceholder && idbInitDone && !idbCache[k]) out.idbMissingBody = true;
        return out;
      }
      return { slot: idx + 1, empty: true };
    });
  }

  function clear(slot) {
    const k = KEYS[(slot || 1) - 1];
    idbKnown[k] = false; delete idbCache[k];
    if (hasIDB()) enqueueWrite(() => txExec('readwrite', st => st.delete(k))).catch(() => {});
    try { localStorage.removeItem(k); return { ok: true }; } catch (e) { return { ok: false }; }
  }

  // 启动预热：把 IndexedDB 里的溢出卷匣读入内存缓存，完成后同步 listSlots/load 即可直接命中
  function init() {
    if (initP) return initP;
    initP = (async () => {
      if (!hasIDB()) return false;
      try {
        for (const k of KEYS) {
          const rec = await txExec('readonly', st => st.get(k));
          if (rec && typeof rec.text === 'string') {
            idbCache[k] = { meta: rec.meta || {}, text: rec.text };
            idbKnown[k] = true;
          } else {
            idbKnown[k] = false;
          }
        }
        return true;
      } catch (_) { return false; }
    })();
    if (!idbInitDone && initP) initP.then(() => { idbInitDone = true; }, () => { idbInitDone = true; });
    return initP;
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

  FRX.Engine.Save = { save, load, loadAsync, listSlots, clear, validateState, parseSaveText, exportText, buildMeta, KEYS, init, flush };
})(typeof globalThis !== 'undefined' ? globalThis : this);
