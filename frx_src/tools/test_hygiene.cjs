'use strict';
/* 浏览器测试卫生兜底：Node 进程退出时（含异常退出）精准杀掉本测试 user-data-dir 关联的全部 Edge 进程并删除临时目录 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

function sleepSync(ms) {
  try {
    const sab = new SharedArrayBuffer(4);
    Atomics.wait(new Int32Array(sab), 0, 0, ms);
  } catch (_) {}
}

function isSafeTestUserDir(userDir) {
  if (!userDir || typeof userDir !== 'string') return false;
  const tmp = path.resolve(os.tmpdir()).toLowerCase();
  const u = path.resolve(userDir);
  return u.toLowerCase().startsWith(tmp + path.sep) && /^(frx_|_tmp_)/i.test(path.basename(u));
}

function cleanupBrowser(proc, userDir) {
  if (!isSafeTestUserDir(userDir)) return;
  const u = path.resolve(userDir);
  // 1. 杀 spawn 的进程树（若 launcher 尚在）
  if (proc && proc.pid) {
    try {
      execFileSync('C:\\Windows\\System32\\taskkill.exe', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore', timeout: 8000 });
    } catch (_) {}
  }
  // 2. 杀所有 --user-data-dir 指向该目录的真实 Edge 进程（launcher 提前退出时兜底）
  const escU = u.replace(/'/g, "''");
  const ps = "$u='" + escU + "'; $ps=Get-CimInstance Win32_Process -Filter \"Name='msedge.exe'\" -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($u) }; foreach($p in $ps){ try{ (Get-Process -Id $p.ProcessId -ErrorAction Stop).Kill() }catch{} }";
  try {
    execFileSync('C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', ps], { stdio: 'ignore', timeout: 20000 });
  } catch (_) {}
  // 3. 等待句柄释放并重试删除临时 profile 目录
  for (let i = 0; i < 12; i++) {
    try { fs.rmSync(u, { recursive: true, force: true, maxRetries: 2 }); } catch (_) {}
    if (!fs.existsSync(u)) break;
    sleepSync(300);
  }
}

function registerBrowserCleanup(proc, userDir) {
  let done = false;
  const run = () => { if (!done) { done = true; cleanupBrowser(proc, userDir); } };
  process.once('exit', run);
  process.once('SIGINT', () => { run(); process.exit(130); });
  process.once('SIGTERM', () => { run(); process.exit(143); });
  return run;
}

module.exports = { cleanupBrowser, registerBrowserCleanup };
