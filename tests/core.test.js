'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Core = require('../core.js');

test('日期键：本地日期格式与补零', () => {
  assert.equal(Core.dateKey(new Date(2026, 0, 5)), '2026-01-05');
  assert.equal(Core.dateKey(new Date(2026, 11, 31)), '2026-12-31');
});

test('日期键：跨月与跨年加天', () => {
  assert.equal(Core.dateKey(Core.addDays(Core.parseDateKey('2026-01-31'), 1)), '2026-02-01');
  assert.equal(Core.dateKey(Core.addDays(Core.parseDateKey('2026-12-31'), 1)), '2027-01-01');
  assert.equal(Core.dateKey(Core.addDays(Core.parseDateKey('2026-03-01'), -1)), '2026-02-28');
  // 闰年
  assert.equal(Core.dateKey(Core.addDays(Core.parseDateKey('2028-02-28'), 1)), '2028-02-29');
});

test('连续天数：今天已打卡往前连数', () => {
  const checkins = { '2026-06-10': true, '2026-06-11': true, '2026-06-12': true };
  assert.equal(Core.streakDays(checkins, Core.parseDateKey('2026-06-12')), 3);
});

test('连续天数：今日未打卡但昨日已打卡，不断签', () => {
  const checkins = { '2026-06-10': true, '2026-06-11': true };
  assert.equal(Core.streakDays(checkins, Core.parseDateKey('2026-06-12')), 2);
});

test('连续天数：断签后归零', () => {
  const checkins = { '2026-06-08': true, '2026-06-09': true };
  assert.equal(Core.streakDays(checkins, Core.parseDateKey('2026-06-12')), 0);
  assert.equal(Core.streakDays({}, Core.parseDateKey('2026-06-12')), 0);
});

test('连续天数：中间缺一天只数最近一段，支持数组入参', () => {
  const checkins = ['2026-06-09', '2026-06-11', '2026-06-12'];
  assert.equal(Core.streakDays(checkins, Core.parseDateKey('2026-06-12')), 2);
});

test('周视图：最近7天顺序、今日标记与打卡状态', () => {
  const view = Core.weekView({ '2026-06-12': true, '2026-06-10': true }, Core.parseDateKey('2026-06-12'));
  assert.equal(view.length, 7);
  assert.equal(view[0].key, '2026-06-06');
  assert.equal(view[6].key, '2026-06-12');
  assert.equal(view[6].isToday, true);
  assert.equal(view[6].done, true);
  assert.equal(view[4].done, true);
  assert.equal(view[5].done, false);
  assert.match(view[6].label, /^周[日一二三四五六]$/);
});

test('周视图：跨月生成正确', () => {
  const keys = Core.recentDayKeys(Core.parseDateKey('2026-03-02'), 7);
  assert.deepEqual(keys, [
    '2026-02-24', '2026-02-25', '2026-02-26', '2026-02-27',
    '2026-02-28', '2026-03-01', '2026-03-02'
  ]);
});

test('时间格式化：mm:ss 与小时进位', () => {
  assert.equal(Core.formatClock(0), '00:00');
  assert.equal(Core.formatClock(65), '01:05');
  assert.equal(Core.formatClock(25 * 60), '25:00');
  assert.equal(Core.formatClock(3661), '1:01:01');
  assert.equal(Core.formatClock(-5), '00:00');
});

test('番茄钟状态流转：专注完成进休息并计轮，休息完成回专注', () => {
  let s = { phase: 'focus', round: 0, running: true };
  s = Core.pomodoroTransition(s, 'complete');
  assert.deepEqual(s, { phase: 'break', round: 1, running: false });
  s = Core.pomodoroTransition(s, 'complete');
  assert.deepEqual(s, { phase: 'focus', round: 1, running: false });
});

test('番茄钟状态流转：暂停切换与重置', () => {
  let s = { phase: 'break', round: 3, running: false };
  s = Core.pomodoroTransition(s, 'toggle');
  assert.equal(s.running, true);
  s = Core.pomodoroTransition(s, 'reset');
  assert.deepEqual(s, { phase: 'focus', round: 0, running: false });
});

test('阶段秒数：默认与边界钳制', () => {
  assert.equal(Core.phaseSeconds('focus', 25, 5), 1500);
  assert.equal(Core.phaseSeconds('break', 25, 5), 300);
  assert.equal(Core.phaseSeconds('focus', 0, 5), 60);
  assert.equal(Core.phaseSeconds('focus', 999, 5), 180 * 60);
  assert.equal(Core.phaseSeconds('break', 25, 'abc'), 300);
});
