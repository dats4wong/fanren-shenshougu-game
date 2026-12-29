#!/usr/bin/env node
/* 在线读取 Private 仓库正典文档（免本地长期囤多份副本、绕过 Private 裸 raw 404）
 * 用法：
 *   node scripts/fetch_repo_docs.mjs --list                 列出 docs/ 下全部正典与归档文件
 *   node scripts/fetch_repo_docs.mjs --cat <仓库相对路径>    直接把某份文档正文打印到终端（不落盘）
 *   node scripts/fetch_repo_docs.mjs --pull-docs            把 docs/ 拉到系统临时目录供批量检索
 *   node scripts/fetch_repo_docs.mjs --clean                删除 --pull-docs 拉取的临时目录
 * 凭据来源：本机 git credential fill（自动读取已登录的 GitHub 凭据，绝不打印 token）；亦支持环境变量 GITHUB_TOKEN。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const OWNER = 'dats4wong';
const REPO_NAME = 'fanren-shenshougu-game';
const BRANCH = 'main';
const API_BASE = 'https://api.github.com/repos/' + OWNER + '/' + REPO_NAME;
const TMP_DOCS = path.join(os.tmpdir(), 'fanren_canon_docs');

function findGit() {
  const candidates = [
    process.env.FANREN_GIT_BIN,
    'git',
    'C:\\Program Files\\Git\\cmd\\git.exe',
    'C:\\Users\\NINGMEI\\Doubao\\tools\\mingit\\cmd\\git.exe'
  ].filter(Boolean);
  for (const c of candidates) {
    const r = spawnSync(c, ['--version'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    if (r.status === 0) return c;
  }
  throw new Error('未找到可用的 git 可执行文件，请设置环境变量 FANREN_GIT_BIN 指向 git.exe');
}

function getToken(gitBin) {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN;
  const r = spawnSync(gitBin, ['credential', 'fill'], {
    input: 'protocol=https\nhost=github.com\n\n',
    encoding: 'utf8',
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' }
  });
  const line = (r.stdout || '').split(/\r?\n/).find(l => l.startsWith('password='));
  if (!line) throw new Error('git credential fill 未取到 GitHub 凭据，请先在本机 git 登录一次或设置 GITHUB_TOKEN');
  return line.slice('password='.length).trim();
}

function findCurl() {
  const p = 'C:\\Windows\\System32\\curl.exe';
  return fs.existsSync(p) ? p : 'curl';
}

function httpGetRaw(curlBin, token, url, accept, proxy) {
  const args = ['-sS', '--fail-with-body', '--max-time', '35',
    '-H', 'Authorization: Bearer ' + token,
    '-H', 'Accept: ' + accept,
    '-H', 'X-GitHub-Api-Version: 2022-11-28',
    '-H', 'User-Agent: fanren-canon-fetcher'];
  if (proxy) args.push('-x', proxy);
  args.push(url);
  return spawnSync(curlBin, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

function makeGetter() {
  const gitBin = findGit();
  const curlBin = findCurl();
  const token = getToken(gitBin);
  let knownProxy = process.env.HTTPS_PROXY || process.env.https_proxy || null;
  return function get(url, accept) {
    let r = httpGetRaw(curlBin, token, url, accept, knownProxy);
    if (r.status !== 0 && !knownProxy) {
      // 直连失败时自动回退到本机常用代理端口 7890（无该代理的机器重试失败后保留原错误）
      const r2 = httpGetRaw(curlBin, token, url, accept, 'http://127.0.0.1:7890');
      if (r2.status === 0) { knownProxy = 'http://127.0.0.1:7890'; return r2.stdout; }
    }
    if (r.status !== 0) throw new Error('请求 GitHub API 失败（可能无权限或网络不通）：' + (r.stderr || r.stdout || '').slice(0, 300));
    return r.stdout;
  };
}

function encodePath(rel) {
  return rel.split('/').map(encodeURIComponent).join('/');
}

function listDir(get, relDir) {
  const url = API_BASE + '/contents/' + encodePath(relDir) + '?ref=' + BRANCH;
  const items = JSON.parse(get(url, 'application/vnd.github+json'));
  if (!Array.isArray(items)) throw new Error('路径不是目录：' + relDir);
  let out = [];
  for (const it of items) {
    if (it.type === 'dir') out = out.concat(listDir(get, relDir + '/' + it.name));
    else out.push({ path: it.path, size: it.size });
  }
  return out;
}

function assertUnderTemp(target) {
  const tmp = path.resolve(os.tmpdir());
  const t = path.resolve(target);
  if (!t.toLowerCase().startsWith((tmp + path.sep).toLowerCase())) throw new Error('拒绝操作临时目录以外的路径：' + t);
  return t;
}

const args = process.argv.slice(2);
const get = makeGetter();

if (args.includes('--list')) {
  const files = listDir(get, 'docs');
  for (const f of files) console.log(f.path + '\t' + f.size + ' B');
  console.log('共 ' + files.length + ' 个文件');
} else if (args.includes('--cat')) {
  const idx = args.indexOf('--cat');
  const rel = args[idx + 1];
  if (!rel) throw new Error('--cat 需要仓库相对路径，如 docs/README.md');
  process.stdout.write(get(API_BASE + '/contents/' + encodePath(rel) + '?ref=' + BRANCH, 'application/vnd.github.raw+json'));
} else if (args.includes('--pull-docs')) {
  const safeTmp = assertUnderTemp(TMP_DOCS);
  fs.rmSync(safeTmp, { recursive: true, force: true });
  const files = listDir(get, 'docs');
  for (const f of files) {
    const dest = path.join(safeTmp, f.path);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, get(API_BASE + '/contents/' + encodePath(f.path) + '?ref=' + BRANCH, 'application/vnd.github.raw+json'), 'utf8');
  }
  console.log('已将 ' + files.length + ' 个文件拉到临时目录：' + safeTmp + '\n（查阅完可执行 node scripts/fetch_repo_docs.mjs --clean 删除）');
} else if (args.includes('--clean')) {
  const safeTmp = assertUnderTemp(TMP_DOCS);
  fs.rmSync(safeTmp, { recursive: true, force: true });
  console.log('已清理临时目录：' + safeTmp);
} else {
  console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('*/')[0].replace('/**', ''));
}
