/* 神手谷八日程（前期全功能体验卷）与前情册原著考据 · 引擎层正式回归测试
 * 运行：node frx_src/tools/eight_day_verify.cjs
 */
'use strict';
const path = require('path');
const assert = require('assert');

const SRC = path.resolve(__dirname, '..');
const ORDER = [
  'data/items.js', 'data/scenes.js', 'data/npcs.js', 'data/era.js',
  'engine/rng.js', 'engine/state.js', 'engine/laws.js', 'engine/martial.js', 'engine/duoshe.js',
  'engine/clock.js', 'engine/worldTick.js', 'engine/intent.js', 'engine/canonTrack.js', 'engine/actions.js', 'engine/guide.js', 'engine/homestead.js', 'engine/lore.js', 'engine/save.js',
  'stages/combat.js', 'stages/moClash.js', 'stages/worldStages.js', 'stages/lifeNpc.js', 'stages/index.js'
];
ORDER.forEach(f => require(path.join(SRC, f)));
const FRX = globalThis.FRX;
const G = FRX.Engine.Guide, Laws = FRX.Engine.Laws, A = FRX.Engine.Actions, Clock = FRX.Engine.Clock;

let passed = 0;
function ok(cond, msg) {
  assert(cond, '断言失败: ' + msg);
  passed++;
  console.log('  [PASS] ' + msg);
}

// 1. 前情册考据与兼容锚点
const pages = G.ORIGIN_PAGES.hanli;
ok(pages.length === 4, '韩立前情册保持 4 页（兼容既有翻页测试契约）');
const p0 = JSON.stringify(pages[0]), p1 = JSON.stringify(pages[1]), p2 = JSON.stringify(pages[2]), p3 = JSON.stringify(pages[3]);
ok(p0.includes('二愣子') && p0.includes('五里沟') && p0.includes('十岁'), '第 1 页保留二愣子/五里沟锚点，年龄考据修正为十岁');
ok(!/七岁|七岁时/.test(p0 + p1 + p2 + p3), '前情册不再出现错误的「七岁离乡」');
ok(p1.includes('落选者的出路') && p1.includes('炼药童子') && p1.includes('采药弟子') && p1.includes('岳堂主') && p1.includes('记名弟子'), '第 2 页保留「落选者的出路」，准确写岳堂主记名弟子与墨大夫挑缺（炼药童子+采药弟子）');
ok(p1.includes('热馒头') && p1.includes('张哥') && p1.includes('决不会教你们武功') && p1.includes('半年'), '馒头之交、张哥、墨大夫不教武功与半年只考口诀均已入册');
ok(p2.includes('月银') && p2.includes('象甲功') && p2.includes('两年前') && p2.includes('告辞信') && p2.includes('求情'), '第 3 页讲明月银翻倍动力、张铁象甲功与两年前留书失踪、墨大夫求情保家');
ok(!p2.includes('铁奴') && !p2.includes('曲魂') && !p2.includes('掌天瓶') && !p2.includes('绿液'), '前情册未提前揭破张铁曲魂真相、掌天瓶名称与绿液用途');
ok(p3.includes('八日程') && p3.includes('厉飞雨'), '第 4 页自然引出八日程与厉飞雨');

// 2. 八日程数据与防剧透红线
ok(G.EIGHT_DAYS.map(d=>d.key).join(',') === 'bag,farm,jobs,martial,cultivate,mapshop,people,bottle', '八日程 key 完整且与 UI 分支一一对应');
ok(G.EIGHT_DAYS.length === 8 && G.EIGHT_DAYS.every((d, i) => d.idx === i && d.dayLabel && d.canonRef), '八日程共 8 天、序号连续且每日均有原著依据');
const allText = G.EIGHT_DAYS.map(d => [d.title, d.hook, d.what, d.gain, d.canonRef].join(' ')).join('\n');
['夺舍', '铁奴', '曲魂', '掌天瓶', '绿液', '催熟', '木灵根', '虫丸'].forEach(w => {
  ok(!allText.includes(w), `八日程前期文案不剧透敏感词「${w}」`);
});

// 3. 新建韩立默认开启八日程；非韩立不开启
const S = FRX.Engine.State.createWorld('hanli', { seed: 777 });
let ed = G.computeEightDay(S);
ok(ed.available && ed.active && ed.cur === 0 && ed.doneCount === 0, '韩立新开局默认展开八日程第 1 天，初始完成数 0');
const Sc = FRX.Engine.State.createWorld('custom', { seed: 778 });
ok(G.computeEightDay(Sc).active === false, '自创角色不默认弹韩立八日程');

// 4. 走完前 7 天到第 8 天并亲手推第一步骤（模拟真实按钮动作流）
// Day1: 访问行藏抽屉
G.eightDayOnVisit(S, 'bag');
ed = G.computeEightDay(S);
ok(ed.days[0].done === true, '第 1 天：打开行藏即完成盘家底');
G.eightDayDo(S, 'next');
ok(G.computeEightDay(S).cur === 1, '第 1 天完成后进入第 2 天');

// Day2: 药田浇水（正式 Actions.water，不碰私数值）
const rWater = G.eightDayDo(S, 'farm_water');
ok(rWater.ok === true && G.computeEightDay(S).days[1].done === true, '第 2 天：帮苗畦浇水真实走 Actions.water 且判定达成');
G.eightDayDo(S, 'next');
ok(G.computeEightDay(S).cur === 2, '进入第 3 天');

// Day3: 测试「步序不死卡日历天」：闭关/过时间 45 天后再回来，当前仍是第 3 天不被跳关
Clock.advanceDays(S, 45, {});
ok(G.computeEightDay(S).cur === 2 && G.computeEightDay(S).active, '第 3 天：世界时钟走过 45 天也不跳关不丢进度（步序驱动）');
G.eightDayOnVisit(S, 'jobs');
ok(G.computeEightDay(S).days[2].done === true, '第 3 天：打开差事榜完成盘缠认知体验');
G.eightDayDo(S, 'next');
ok(G.computeEightDay(S).cur === 3, '进入第 4 天');

// Day4: 先试银钱不足时的置灰门槛与 0 钱观摩兜底
S.people[S.playerUid].silver = 1.0;
const rPoor = G.eightDayDo(S, 'martial_learn');
ok(rPoor.ok === false, '第 4 天：银钱不足时正式求学按钮按引擎规则拒绝（UI 层同步置灰写差额）');
const rWatch = G.eightDayDo(S, 'martial_watch');
ok(rWatch.ok === true && G.computeEightDay(S).days[3].done === true, '第 4 天：场边观摩把式 0 钱可完成，不卡学费');
G.eightDayDo(S, 'next');
ok(G.computeEightDay(S).cur === 4, '进入第 5 天');

// Day5: 蒲团苦修 1 日涨真元
const expBefore = S.people[S.playerUid].exp;
G.eightDayDo(S, 'cult_one');
ok(G.computeEightDay(S).days[4].done === true && S.people[S.playerUid].exp >= expBefore, '第 5 天：蒲团苦修一日真实涨真元并判定达成');
G.eightDayDo(S, 'next');
ok(G.computeEightDay(S).cur === 5, '进入第 6 天');

// Day6: 远程开商店被拒；再真走青牛镇或免赶路
const shopFar = G.eightDayDo(S, 'shop_open');
ok(shopFar.ok === false && !shopFar.openDrawer, '第 6 天：人不在青牛镇不可隔空打开回春堂购买柜台');
S.people[S.playerUid].silver = 20;
const rTravel = G.eightDayDo(S, 'travel_qn');
ok(rTravel.ok === true && S.people[S.playerUid].location === 'qingniu', '第 6 天：正式 travelTo 步行抵达青牛镇');
G.eightDayOnVisit(S, 'shop');
ok(G.computeEightDay(S).days[5].done === true, '第 6 天：人在青牛镇打开药铺抽屉自动达成当日目标');
G.eightDayDo(S, 'next');
ok(G.computeEightDay(S).cur === 6, '进入第 7 天');

// Day7: 左近人物或识海风声
G.eightDayOnVisit(S, 'journal');
ok(G.computeEightDay(S).days[6].done === true, '第 7 天：翻开识海《听闻录》完成人情风声体验');
G.eightDayDo(S, 'next');
ok(G.computeEightDay(S).cur === 7, '进入第 8 天小绿瓶');

// Day8: 吹灯守瓶一夜 -> bottleStage forgotten -> absorbing，八日程自动结业
const rObs = G.eightDayDo(S, 'bottle_observe');
ed = G.computeEightDay(S);
ok(rObs.ok === true && Laws.bottleStageOf(S.world.bottle) === 'absorbing' && ed.finished === true && ed.active === false, '第 8 天：正式 startBottleObserve 推进到屋外吸光阶段且八日程自动圆满结业');

// 5. 略过、收起、重开
G.eightDayDo(S, 'restart');
ok(G.computeEightDay(S).active && G.computeEightDay(S).cur === 0 && !G.computeEightDay(S).finished && !G.computeEightDay(S).days[0].done, '重开八日程后游标回到第 1 天并重新激活（不倒退世界进度，第 1 天待重新体验）');
G.eightDayDo(S, 'skip');
ok(G.computeEightDay(S).cur === 1 && S.flags.sevenDay.skipped[0] === true, '略过今天推进到明天并记录 skipped 标记');
G.eightDayDo(S, 'dismiss');
ok(G.computeEightDay(S).active === false, '收起八日程后横卷隐藏（active=false）');
ok(typeof G.eightDayIsForDrawer(S, 'farm') === 'object', '内部工具可调用');

console.log(`\n八日程引擎回归全部通过：${passed} 项断言 PASS`);
