/* 可种子化随机数引擎（存档持久化 S.rngState，保证玩家与 NPC 共用同一随机序列） */
(function (root) {
  'use strict';
  const FRX = root.FRX = root.FRX || {};
  FRX.Engine = FRX.Engine || {};

  // mulberry32 步进：直接修改 S.rngState 并返回 [0,1)
  function rand(S) {
    let t = (S.rngState = (S.rngState + 0x6D2B79F5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function range(S, min, max) { return min + rand(S) * (max - min); }
  function int(S, min, max) { return Math.floor(range(S, min, max + 1)); }
  function chance(S, p01) { return rand(S) < p01; }
  function pick(S, arr) { return arr[Math.floor(rand(S) * arr.length)]; }
  function shuffle(S, arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand(S) * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  FRX.Engine.rng = { rand, range, int, chance, pick, shuffle };
})(typeof globalThis !== 'undefined' ? globalThis : this);
