#!/usr/bin/env node
/* 正典底表三锁级短码与引擎内嵌精简表生成器（S0 v0.9.10）
 * 数据源唯一：docs/story/data/去乱星海前_S01-S04_世界事件与人物道具正典底表_v1.json（46 段 events_E001_to_E046）
 * 输出：frx_src/engine/canonTrack.js 内 CANON_EVENTS_GENERATED_BEGIN/END 标记之间的精简常量表（46 段）。
 * 用法：
 *   node gen_canon_events.cjs            # 依据 JSON 重写 canonTrack.js 内嵌表（不重排 JSON 其它字节）
 *   node gen_canon_events.cjs --sync-json # 同时把三短码字段按行最小插入回 JSON（首次落地/修订映射时用）
 *   node gen_canon_events.cjs --check    # 只校验 JSON 短码与内嵌表均无漂移（build.mjs 前置门禁）
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const JSON_REL = path.join('docs', 'story', 'data', '去乱星海前_S01-S04_世界事件与人物道具正典底表_v1.json');
const CT_REL = path.join('frx_src', 'engine', 'canonTrack.js');
const BEGIN_MARK = '// CANON_EVENTS_GENERATED_BEGIN';
const END_MARK = '// CANON_EVENTS_GENERATED_END';
const SHORT_RULE = '三短码字段供引擎与内嵌表机器直读：world_lock_code（T0=纯大势锁段；normal=大势照常自走、本段非独立T0剧变锁段）、regional_lock_code（bg=背景常态无特殊区域锁窗；T1=区域事件窗/制度壳/撤离开放窗口，结果跑准备度账本）、personal_lock_code（全46段恒为 T2=个人际遇可改）。由原长句机械映射，长句保留原文不改。';

function computeCodes(ev) {
  const w = String(ev.world_event_lock_class || '');
  const r = String(ev.regional_event_lock_class || '');
  const p = String(ev.personal_track_lock_class || '');
  let worldLock = null, regionalLock = null, personalLock = null;
  if (w === 'T0' || w.indexOf('T0（') === 0) worldLock = 'T0';
  else if (w.indexOf('非独立 T0 剧变锁段') >= 0) worldLock = 'normal';
  else throw new Error('未识别的 world_event_lock_class [' + ev.id + ']: ' + w);
  if (r.indexOf('背景常态') >= 0) regionalLock = 'bg';
  else if (r.indexOf('T1') === 0) regionalLock = 'T1';
  else throw new Error('未识别的 regional_event_lock_class [' + ev.id + ']: ' + r);
  if (p.indexOf('T2') === 0) personalLock = 'T2';
  else throw new Error('未识别的 personal_track_lock_class [' + ev.id + ']: ' + p);
  return { world_lock_code: worldLock, regional_lock_code: regionalLock, personal_lock_code: personalLock };
}

function buildTable(j) {
  const evs = j.events_E001_to_E046;
  if (!Array.isArray(evs) || evs.length !== 46) throw new Error('正典底表 events_E001_to_E046 必须为 46 段，实得 ' + (evs && evs.length));
  return evs.map((ev, i) => {
    const c = computeCodes(ev);
    if (ev.world_lock_code !== c.world_lock_code || ev.regional_lock_code !== c.regional_lock_code || ev.personal_lock_code !== c.personal_lock_code) {
      throw new Error('JSON 内短码字段缺失或与长句不一致 [' + ev.id + ']（请先运行 --sync-json）');
    }
    const expId = 'E-' + String(i + 1).padStart(3, '0');
    if (ev.id !== expId) throw new Error('事件 ID 顺序断裂：第 ' + (i + 1) + ' 项为 ' + ev.id + '，应为 ' + expId);
    return { id: ev.id, startCh: ev.start_ch, endCh: ev.end_ch, ageLabel: ev.age_label_canon, region: ev.region, worldLock: c.world_lock_code, regionalLock: c.regional_lock_code, personalLock: c.personal_lock_code };
  });
}

function renderBlock(table, eol) {
  const lines = table.map(x => '    ' + JSON.stringify(x) + ',');
  lines[lines.length - 1] = lines[lines.length - 1].slice(0, -1);
  return [
    '  ' + BEGIN_MARK + '（由 frx_src/tools/gen_canon_events.cjs 从正典底表 JSON 自动生成，勿手改；build.mjs 前置 --check 防漂移）',
    '  const CANON_EVENTS = [',
    ...lines,
    '  ];',
    '  ' + END_MARK
  ].join(eol);
}

function replaceBlockInText(src, block, label) {
  const eol = src.includes('\r\n') ? '\r\n' : '\n';
  const re = new RegExp('  ' + BEGIN_MARK.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[\\s\\S]*?' + END_MARK.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!re.test(src)) throw new Error(label + ' 未找到 CANON_EVENTS 标记对');
  const m = re.exec(src)[0];
  return { next: src.replace(re, block), changed: m !== block };
}

function syncJsonLines(rawJson, evs) {
  const eol = rawJson.includes('\r\n') ? '\r\n' : '\n';
  let out = rawJson, cursor = 0, metaDone = false;
  out = out.replace(/^(\s*)"personal_track_lock_class": (".*")/gm, (m, indent, valJson) => {
    const ev = evs[cursor++];
    const c = computeCodes(ev);
    return indent + '"personal_track_lock_class": ' + valJson + ',' + eol +
      indent + '"world_lock_code": ' + JSON.stringify(c.world_lock_code) + ',' + eol +
      indent + '"regional_lock_code": ' + JSON.stringify(c.regional_lock_code) + ',' + eol +
      indent + '"personal_lock_code": ' + JSON.stringify(c.personal_lock_code);
  });
  out = out.replace(/^(\s*)"lock_fields_rule": .*$/m, (m, indent) => {
    metaDone = true;
    return indent + '"lock_code_short_rule": ' + JSON.stringify(SHORT_RULE) + ',' + eol + m;
  });
  JSON.parse(out);
  if (cursor !== 46) throw new Error('personal_track_lock_class 行数应为 46，实得 ' + cursor);
  if (!metaDone) throw new Error('未找到 meta.lock_fields_rule 行');
  return out;
}

(function main() {
  const args = process.argv.slice(2);
  const checkOnly = args.includes('--check');
  const syncJson = args.includes('--sync-json');
  const jsonPath = path.join(ROOT, JSON_REL);
  const ctPath = path.join(ROOT, CT_REL);
  let rawJson = fs.readFileSync(jsonPath, 'utf8');
  let j = JSON.parse(rawJson);

  if (syncJson && !checkOnly) {
    rawJson = syncJsonLines(rawJson, j.events_E001_to_E046);
    fs.writeFileSync(jsonPath, rawJson, 'utf8');
    j = JSON.parse(rawJson);
    console.log('[gen_canon_events] 已把三短码字段按行最小写回 JSON（其余排版与原文不动）');
  }

  const table = buildTable(j);
  const ctRaw = fs.readFileSync(ctPath, 'utf8');
  const eol = ctRaw.includes('\r\n') ? '\r\n' : '\n';
  const { next, changed } = replaceBlockInText(ctRaw, renderBlock(table, eol), 'canonTrack.js');
  if (checkOnly) {
    if (changed) { console.error('[gen_canon_events] --check 失败：canonTrack.js 内嵌 CANON_EVENTS 与正典底表 JSON 不同步，请运行 node frx_src/tools/gen_canon_events.cjs'); process.exit(1); }
    console.log('[gen_canon_events] --check 通过：CANON_EVENTS 46 段与正典底表一致');
    return;
  }
  if (changed) { fs.writeFileSync(ctPath, next, 'utf8'); console.log('[gen_canon_events] 已重写 canonTrack.js 内嵌 CANON_EVENTS（46 段）'); }
  else console.log('[gen_canon_events] canonTrack.js 内嵌 CANON_EVENTS 已是最新（46 段）');
})();
