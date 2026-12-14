/*
 * 专注习惯打卡 - 核心逻辑（纯函数）
 * 浏览器与 Node 双可用：浏览器挂到 window.FocusCore，Node 走 module.exports。
 * 无任何外部依赖。
 */
(function (global) {
  'use strict';

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  // 日期键：本地日期 YYYY-MM-DD（按本地时区取年月日，避免 UTC 跨天偏差）
  function dateKey(date) {
    var d = date instanceof Date ? date : new Date(date);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  // 解析日期键为本地 Date（中午12点，避免夏令时边界问题）
  function parseDateKey(key) {
    var parts = String(key).split('-');
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), 12, 0, 0, 0);
  }

  function addDays(date, n) {
    var d = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12, 0, 0, 0);
    d.setDate(d.getDate() + n);
    return d;
  }

  // 最近 days 天的日期键数组，从旧到新，最后一项为 today
  function recentDayKeys(today, days) {
    var count = days || 7;
    var base = today instanceof Date ? today : parseDateKey(today);
    var keys = [];
    for (var i = count - 1; i >= 0; i--) {
      keys.push(dateKey(addDays(base, -i)));
    }
    return keys;
  }

  /*
   * 连续天数：checkins 为日期键数组或 { 'YYYY-MM-DD': true } 对象。
   * 规则：今天已打卡则从今天往前数；今天未打卡但昨天已打卡，
   * 连续天数仍保留（还没断），从昨天往前数；昨天也没打则为 0。
   */
  function streakDays(checkins, today) {
    var set = {};
    if (Array.isArray(checkins)) {
      checkins.forEach(function (k) { set[k] = true; });
    } else if (checkins && typeof checkins === 'object') {
      Object.keys(checkins).forEach(function (k) { if (checkins[k]) set[k] = true; });
    }
    var base = today instanceof Date ? today : parseDateKey(today || dateKey(new Date()));
    var cursor;
    if (set[dateKey(base)]) {
      cursor = base;
    } else if (set[dateKey(addDays(base, -1))]) {
      cursor = addDays(base, -1);
    } else {
      return 0;
    }
    var count = 0;
    while (set[dateKey(cursor)]) {
      count++;
      cursor = addDays(cursor, -1);
    }
    return count;
  }

  // 周视图数据：最近7天，每项 { key, label(周几), day(日号), done, isToday }
  var WEEK_LABELS = ['日', '一', '二', '三', '四', '五', '六'];
  function weekView(checkins, today) {
    var set = {};
    if (Array.isArray(checkins)) {
      checkins.forEach(function (k) { set[k] = true; });
    } else if (checkins && typeof checkins === 'object') {
      Object.keys(checkins).forEach(function (k) { if (checkins[k]) set[k] = true; });
    }
    var base = today instanceof Date ? today : parseDateKey(today || dateKey(new Date()));
    var todayKey = dateKey(base);
    return recentDayKeys(base, 7).map(function (key) {
      var d = parseDateKey(key);
      return {
        key: key,
        label: '周' + WEEK_LABELS[d.getDay()],
        day: d.getDate(),
        done: !!set[key],
        isToday: key === todayKey
      };
    });
  }

  // 秒数格式化为 mm:ss（超过60分钟显示 h:mm:ss）
  function formatClock(totalSeconds) {
    var s = Math.max(0, Math.floor(totalSeconds));
    var h = Math.floor(s / 3600);
    var m = Math.floor((s % 3600) / 60);
    var sec = s % 60;
    if (h > 0) return h + ':' + pad2(m) + ':' + pad2(sec);
    return pad2(m) + ':' + pad2(sec);
  }

  /*
   * 番茄钟状态流转（纯函数）：
   * state: { phase: 'focus'|'break', round: 已完成专注轮数, running: bool }
   * 事件 'complete'：专注完成 -> 进入休息，round+1；休息完成 -> 回到专注。
   * 事件 'reset'：回到初始。事件 'toggle'：切换 running。
   */
  function pomodoroTransition(state, event) {
    var next = { phase: state.phase, round: state.round, running: state.running };
    if (event === 'complete') {
      if (state.phase === 'focus') {
        next.phase = 'break';
        next.round = state.round + 1;
      } else {
        next.phase = 'focus';
      }
      next.running = false;
    } else if (event === 'toggle') {
      next.running = !state.running;
    } else if (event === 'reset') {
      next = { phase: 'focus', round: 0, running: false };
    }
    return next;
  }

  // 某阶段总秒数（分钟入参做边界钳制：1~180）
  function phaseSeconds(phase, focusMinutes, breakMinutes) {
    var minutes = phase === 'break' ? breakMinutes : focusMinutes;
    minutes = Number(minutes);
    if (!isFinite(minutes)) minutes = phase === 'break' ? 5 : 25;
    minutes = Math.min(180, Math.max(1, Math.floor(minutes)));
    return minutes * 60;
  }

  var api = {
    pad2: pad2,
    dateKey: dateKey,
    parseDateKey: parseDateKey,
    addDays: addDays,
    recentDayKeys: recentDayKeys,
    streakDays: streakDays,
    weekView: weekView,
    formatClock: formatClock,
    pomodoroTransition: pomodoroTransition,
    phaseSeconds: phaseSeconds
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  global.FocusCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
