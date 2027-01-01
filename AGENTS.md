# AGENTS.md · 仓库维护铁则（供 AI 与维护者统一遵守）

## 1. 仓库定位与唯一权威源
- 远端仓库：**`dats4wong/fanren-shenshougu-game`**（**Public 公开仓库**；2026-12-30 经仓库所有者拍板由 Private 转为 Public，便于外部 AI 直接在线对照源码与正典，非商业同人作品，见 `NOTICE.md`）。
- **唯一源码与正典来源**：所有游戏代码修改、打包与设定文档更新都在本仓库内进行。**禁止**在 `Doubao/chats/...` 会话目录外层再另建一套散落的 `frx_src/` 重复源码长期并行修改。
- 本地维护时，每台电脑最多保留**一个干净的 git clone**（本仓库），以及根目录/仓库内一份最新打包产物 `凡人修仙传_v0.7_神手谷生死局.html`。
- **当前正式冻结基线（2026-12-30 第一次复盘收口）**：版本 **v0.8.0**，Git tag **`v0.8.0`**（该 tag 为四线规则代码冻结锚点，打定后不再移动；tag 后的收口提交仅同步正典决议记录、仓库说明与打包网页 `<title>` 版本号，不改动四线规则逻辑）；正式可玩成品以最新 `main` 打包 HTML 与线上固定试玩页 `app_17mxgtp6kgr`（`https://xcn8z1a6ritc.doubao.link/app/app_17mxgtp6kgr`）为准。v0.8.0 四线规则已冻结，后续新功能/新剧情须按 `docs/laws/项目长期协作总控与变更治理原则_v1.0.md` 先方案拍板再开发，从最新 `main` 分支继续演进且不得回退第 23、24 章铁则与 `adversarial_probe.cjs` 门禁。
- **文件名与版本号约定**：单文件成品文件名固定为 `凡人修仙传_v0.7_神手谷生死局.html`（不改名以兼容测试脚本与发布幂等路径）；**版本号唯一来源为 `frx_src/ui/main.js` 顶栏 `#versionTag`**，`build.mjs` 打包时自动同步写入 HTML `<title>`，发布后须与最新 Git 版本 tag 一致（历史冻结锚点 tag `v0.8.0`、`v0.9.5` 等永不移动）。

## 2. 在线读取正典（减少跨电脑本地堆积）
仓库提供零第三方依赖脚本 `scripts/fetch_repo_docs.mjs`（自动用本机 `git credential fill` 凭据调 GitHub API；支持自动回退代理）：
- 列全部文档：`node scripts/fetch_repo_docs.mjs --list`
- 在线查看正文（不落盘、不留副本）：`node scripts/fetch_repo_docs.mjs --cat docs/README.md`
- 临时拉到本地批量搜索：`node scripts/fetch_repo_docs.mjs --pull-docs` → 用完执行 `--clean` 删除临时副本。
> 说明：仓库公开后外部 AI 也可直接通过公开网页或 `raw.githubusercontent.com` 匿名读取源码与文档；本地跨机维护仍统一走 `git pull` / `git push`，不要靠拷目录散落源码。

## 3. 设定正典同步规则（铁则 / 故事线）
详见 `docs/README.md`，核心三条：
1. **持续维护区只放正典**：`docs/laws/`（世界铁则）、`docs/story/`（故事线/编年史/NPC，含 `data/` 结构化种子 JSON）、`docs/systems/`（已拍板核心系统定稿）。
2. **不入库的内容**：UI 设计说明与对比报告、Skill 机检/批次报告、实测评测中间草稿（`_report_part*.md`）、截图目录（`shots*/`）、浏览器临时 profile（`frx_*`、`_tmp_*`）、一次性补丁脚本（`tools/_*.cjs`）。
3. **同 commit 对齐**：改动铁则或故事线时，必须 `docs` 设定文档 + `frx_src/` 代码 + 运行 `node frx_src/tools/build.mjs` 重新打包出的 HTML **放在同一个 commit** 推送到 `main`。
4. `docs/archive/`（含 `prototypes/` 原型 zip）为冻结备查区，不原地改历史正文，冲突一律以 `docs/laws/` 现行定稿为准。

## 4. 构建与回归验证
```bash
node frx_src/tools/build.mjs              # 前置 ui_smoke + 打包单文件 HTML 到仓库根目录
node frx_src/tools/sim_test.cjs           # 数值与逻辑千次人生压测（纯 Node）
node frx_src/tools/browser_verify.cjs     # 桌面全流程实机回归
node frx_src/tools/mobile_verify.cjs      # 手机端自适应专项
node frx_src/tools/drawer_a11y_verify.cjs # 抽屉可读性与翻页遮挡专项
```

## 5. 浏览器测试卫生纪律（防 40GB 垃圾复发）
- 所有启动无头 Edge 的测试脚本，**必须在 spawn 后立即调用** `require('./test_hygiene.cjs').registerBrowserCleanup(proc, userDir)`。
- 该兜底在 `process.on('exit')` 同步执行 `taskkill /T /F` 清理整棵浏览器进程树，并删除系统 Temp 下对应的临时 profile 目录，杜绝孤儿 Edge 进程和几十 GB 缓存堆积。
- 测试截图默认输出到被 `.gitignore` 忽略的 `shots*/` 目录，跑完截图验收后即可本地清理。

## 6. 原始立绘与道具素材说明
- `portraits_anim/`、`portraits/`、`props/` 原始高清素材**不入库**（合计约 128 MB；游戏已内嵌 WebP 数据于 `portraitData.js` 与 `propData.js`，打包与运行均不依赖原图目录）。
- 原始素材归档位置（DESKTOP 主机非系统盘）：`D:\fanren_archive\assets\`。若需重跑 `tools/gen_webp_assets*.py`、`make_alpha_portraits.py` 等素材脚本，先从该归档目录取回对应素材目录放到仓库同级目录，用完即清理。

## 7. 推送网络提示
- 本机 git 凭据已缓存（账号 dats4wong）。若 push 网络超时，按机器情况指定代理（如 `git -c http.proxy=http://127.0.0.1:7890 push origin main`）；直连畅通的机器不要强加代理。
- 若 `git push` 直连与代理均超时（如本机 7890 代理节点断流），可通过 GitHub Git Data API 用直连（`ProxyHandler({})` 绕过失效代理）上传本地 HEAD 改动文件的 blob/tree/commit，使远端 commit sha 与本地 HEAD 字节级一致，再在确认远端 `main` 等于其父提交时快进更新 `refs/heads/main`；推后用 API `GET /git/ref/heads/main` 核实远端 sha 并 `git update-ref refs/remotes/origin/main <sha>` 对齐本地缓存，绝不盲目 `--force`。
- 任何提交、日志、脚本中都不得写入 token、私人凭据或无关私人路径。
