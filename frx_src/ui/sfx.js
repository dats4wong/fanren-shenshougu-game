/* 轻量古风 Web Audio 程序化音效（零外部音频文件、零网络请求、零体积负担；仅作极轻正向反馈，不喧宾夺主） */
(function (root) {
  'use strict';
  const FRX = root.FRX = root.FRX || {};
  let ctx = null;
  let enabled = true;
  try { enabled = localStorage.getItem('frx_sfx_on') !== '0'; } catch (e) {}
  let lastPlayAt = {};

  function ensureCtx() {
    if (!enabled) return null;
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
      }
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    } catch (e) { return null; }
  }

  function tone(c, freqStart, freqEnd, dur, type, gainVal, delay) {
    const t0 = c.currentTime + (delay || 0);
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freqStart, t0);
    if (freqEnd && freqEnd !== freqStart) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gainVal || 0.04, t0 + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(c.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.03);
  }

  // 五声音阶：宫 C、商 D、角 E、徵 G、羽 A（C 宫调）
  const PENTA = [523.25, 587.33, 659.25, 783.99, 880.0];

  const Sfx = {
    isEnabled() { return enabled; },
    toggle() {
      enabled = !enabled;
      try { localStorage.setItem('frx_sfx_on', enabled ? '1' : '0'); } catch (e) {}
      if (enabled) Sfx.play('seal');
      return enabled;
    },
    play(kind) {
      if (!enabled) return;
      const now = Date.now();
      if (now - (lastPlayAt[kind] || 0) < 70) return; // 防连点爆音
      lastPlayAt[kind] = now;
      const c = ensureCtx();
      if (!c) return;
      try {
        switch (kind) {
          case 'water':
            tone(c, 1050, 420, 0.13, 'sine', 0.045, 0);
            tone(c, 1350, 680, 0.1, 'sine', 0.03, 0.06);
            break;
          case 'bottle': {
            // 古瓶灵光：五声上行泛音琶音
            [PENTA[0] * 1.5, PENTA[2], PENTA[3], PENTA[4] * 1.5].forEach((f, i) => tone(c, f, f * 1.002, 0.9 - i * 0.1, 'sine', 0.028, i * 0.11));
            break;
          }
          case 'pill':
            tone(c, 660, 990, 0.16, 'triangle', 0.035, 0);
            tone(c, 1046.5, 1046.5, 0.35, 'sine', 0.025, 0.1);
            break;
          case 'grow':
            [PENTA[0], PENTA[1], PENTA[2], PENTA[3], PENTA[4]].forEach((f, i) => tone(c, f, f, 0.4, 'triangle', 0.022, i * 0.055));
            break;
          case 'breakthrough': {
            // 破境钟磬：基频与泛音叠响，余韵悠长
            [261.63, 523.25, 783.99, 1046.5].forEach((f, i) => tone(c, f, f * 0.998, 2.1 - i * 0.25, 'sine', 0.045 - i * 0.007, i * 0.02));
            tone(c, 659.25, 659.25, 1.6, 'sine', 0.025, 0.35);
            break;
          }
          case 'page':
            tone(c, 380, 240, 0.06, 'triangle', 0.022, 0);
            break;
          case 'seal':
            tone(c, 180, 110, 0.16, 'sine', 0.055, 0);
            tone(c, 880, 880, 0.25, 'sine', 0.015, 0.03);
            break;
          case 'coin':
            tone(c, 1568, 1568, 0.22, 'sine', 0.028, 0);
            tone(c, 2093, 2093, 0.28, 'sine', 0.02, 0.05);
            break;
          case 'error':
            tone(c, 260, 190, 0.16, 'triangle', 0.03, 0);
            break;
          default:
            tone(c, 620, 520, 0.055, 'sine', 0.018, 0);
        }
      } catch (e) {}
    }
  };
  FRX.Sfx = Sfx;
})(typeof globalThis !== 'undefined' ? globalThis : this);
