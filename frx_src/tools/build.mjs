/* 单文件打包器：把 frx_src 多模块内联合成为离线单 HTML（纯原生 JS，零外链零网络字体图片） */
'use strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirnameEarly = path.dirname(fileURLToPath(import.meta.url));
// 打包前置铁闸：正典内嵌短码表防漂移校验 + UI 全分支 mock 冒烟，任何 ReferenceError/TypeError 直接拒绝打包
execFileSync(process.execPath, [path.join(__dirnameEarly, 'gen_canon_events.cjs'), '--check'], { stdio: 'inherit' });
execFileSync(process.execPath, [path.join(__dirnameEarly, 'ui_smoke.cjs')], { stdio: 'inherit' });

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.resolve(__dirname, '..');
const OUT_DIR = path.resolve(SRC, '..');

const JS_ORDER = [
  'data/items.js', 'data/scenes.js', 'data/npcs.js', 'data/era.js',
  'engine/rng.js', 'engine/state.js', 'engine/laws.js', 'engine/martial.js', 'engine/duoshe.js',
  'engine/clock.js', 'engine/worldTick.js', 'engine/intent.js', 'engine/canonTrack.js', 'engine/actions.js', 'engine/guide.js', 'engine/homestead.js', 'engine/lore.js', 'engine/save.js',
  'stages/combat.js', 'stages/moClash.js', 'stages/worldStages.js', 'stages/lifeNpc.js', 'stages/index.js',
  'ui/art.js', 'ui/portraitData.js', 'ui/propData.js', 'ui/coverData.js', 'ui/sceneArtData.js', 'ui/storyArtData.js', 'ui/panelArtData.js', 'ui/sfx.js', 'ui/sceneActions.js', 'ui/main.js'
  // 模块顺序铁律：art.js（含 fastSrc/propIconHtml）→ portraitData.js / propData.js（纯数据）→ sceneActions.js → main.js
];

// 版本号唯一来源：ui/main.js 顶栏 #versionTag，HTML <title> 打包时自动同步，禁止两处各写一份
const verMatch = fs.readFileSync(path.join(SRC, 'ui/main.js'), 'utf8').match(/id="versionTag"[^>]*>([^<]+)<\/span>/);
if (!verMatch || !/^v\d+\.\d+\.\d+$/.test(verMatch[1].trim())) throw new Error('无法从 ui/main.js 顶栏 #versionTag 解析有效版本号');
const VERSION = verMatch[1].trim();

const css = fs.readFileSync(path.join(SRC, 'styles/main.css'), 'utf8');
const chunks = JS_ORDER.map(rel => {
  const code = fs.readFileSync(path.join(SRC, rel), 'utf8');
  // 安全护栏：内联 script 内绝不能出现未转义的字面闭合 script 标签
  if (/<\/script/i.test(code)) throw new Error(`模块 ${rel} 内包含 </script 字面量，会导致 HTML 提前闭合！`);
  return `/* ===== module: ${rel} ===== */\n${code}`;
});

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<title>凡人修仙传 ${VERSION} · 神手谷生死局 —— 山河岁月卷</title>
<style>
${css}
</style>
</head>
<body>
<div id="app" class="paper-bg"></div>
<div id="drawerLayer"></div>
<div id="modalLayer"></div>
<script>
(function(){
"use strict";
${chunks.join('\n\n')}
})();
</script>
</body>
</html>
`;

// 硬校验：内联后的完整脚本（含各模块 IIFE 作用域隔离）必须通过语法编译，避免浏览器一加载即黑屏
const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
new vm.Script(scriptMatch[1], { filename: 'inlined-frx.js' });

const outName = '凡人修仙传_v0.7_神手谷生死局.html';
const outPath = path.join(OUT_DIR, outName);
fs.writeFileSync(outPath, html, 'utf8');

// 二次校验：HTML 有且只有一个 script 标签开合
const openTags = (html.match(/<script\b/gi) || []).length;
const closeTags = (html.match(/<\/script>/gi) || []).length;
if (openTags !== 1 || closeTags !== 1) throw new Error(`script 标签数量异常：open=${openTags}, close=${closeTags}`);
const externalRefs = (html.match(/(src|href)\s*=\s*["']https?:/gi) || []);
if (externalRefs.length) throw new Error(`发现外部资源链接：${externalRefs.join(',')}`);

console.log(`[OK] 打包成功：${outPath}`);
console.log(`     大小：${(Buffer.byteLength(html, 'utf8') / 1024).toFixed(1)} KB，内联模块 ${JS_ORDER.length} 个，CSS 1 份，外部链接 0 个`);
