/*
 * 专注习惯打卡 - 界面逻辑
 * 番茄钟计时 + 习惯打卡，数据存 localStorage，全部本地运行。
 */
(function () {
  'use strict';
  var Core = window.FocusCore;
  var STORAGE_KEY = 'focus-habit-cn:v1';
  var BASE_TITLE = '专注习惯打卡｜番茄钟计时·习惯追踪';

  // ---------- 数据层 ----------
  function defaultData() {
    return {
      settings: { focusMinutes: 25, breakMinutes: 5 },
      habits: [
        { id: 'h-example-1', name: '晨读', checkins: {} },
        { id: 'h-example-2', name: '运动', checkins: {} }
      ]
    };
  }

  function loadData() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultData();
      var data = JSON.parse(raw);
      if (!data || !Array.isArray(data.habits) || !data.settings) return defaultData();
      return data;
    } catch (e) {
      return defaultData();
    }
  }

  function saveData() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (e) { /* 存储不可用时静默降级，本次会话内仍可用 */ }
  }

  var data = loadData();

  // ---------- 番茄钟 ----------
  var phaseLabel = document.getElementById('phaseLabel');
  var roundLabel = document.getElementById('roundLabel');
  var clockEl = document.getElementById('clock');
  var progressBar = document.getElementById('progressBar');
  var toggleBtn = document.getElementById('toggleBtn');
  var resetBtn = document.getElementById('resetBtn');
  var focusInput = document.getElementById('focusMinutes');
  var breakInput = document.getElementById('breakMinutes');

  var timer = { phase: 'focus', round: 0, running: false };
  var remaining = Core.phaseSeconds('focus', data.settings.focusMinutes, data.settings.breakMinutes);
  var tickId = null;
  var endAt = 0;

  focusInput.value = data.settings.focusMinutes;
  breakInput.value = data.settings.breakMinutes;

  function phaseTotal() {
    return Core.phaseSeconds(timer.phase, data.settings.focusMinutes, data.settings.breakMinutes);
  }

  function renderTimer() {
    var isBreak = timer.phase === 'break';
    phaseLabel.textContent = isBreak ? '休息中' : '专注中';
    phaseLabel.className = 'phase-label' + (isBreak ? ' is-break' : '');
    roundLabel.textContent = '已完成 ' + timer.round + ' 轮';
    var text = Core.formatClock(remaining);
    clockEl.textContent = text;
    var total = phaseTotal();
    var pct = total > 0 ? Math.min(100, Math.max(0, (1 - remaining / total) * 100)) : 0;
    progressBar.style.width = pct + '%';
    progressBar.className = 'progress-bar' + (isBreak ? ' is-break' : '');
    toggleBtn.textContent = timer.running ? '暂停' : (remaining < total ? '继续' : '开始');
    document.title = timer.running || remaining < total
      ? text + ' · ' + (isBreak ? '休息' : '专注') + '｜' + BASE_TITLE
      : BASE_TITLE;
  }

  // 提示音：WebAudio 振荡器生成，不引用外部音频文件
  var audioCtx = null;
  function beep() {
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      [880, 880, 1320].forEach(function (freq, i) {
        var osc = audioCtx.createOscillator();
        var gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        var start = audioCtx.currentTime + i * 0.28;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.25, start + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.24);
        osc.connect(gain).connect(audioCtx.destination);
        osc.start(start);
        osc.stop(start + 0.26);
      });
    } catch (e) { /* 无音频环境时忽略 */ }
  }

  function stopTicking() {
    if (tickId !== null) {
      clearInterval(tickId);
      tickId = null;
    }
  }

  function onPhaseComplete() {
    stopTicking();
    beep();
    timer = Core.pomodoroTransition(timer, 'complete');
    remaining = phaseTotal();
    renderTimer();
  }

  function startTicking() {
    stopTicking();
    endAt = Date.now() + remaining * 1000;
    tickId = setInterval(function () {
      remaining = Math.max(0, Math.round((endAt - Date.now()) / 1000));
      if (remaining <= 0) {
        onPhaseComplete();
        return;
      }
      renderTimer();
    }, 250);
  }

  toggleBtn.addEventListener('click', function () {
    timer = Core.pomodoroTransition(timer, 'toggle');
    if (timer.running) {
      startTicking();
    } else {
      stopTicking();
    }
    renderTimer();
  });

  resetBtn.addEventListener('click', function () {
    stopTicking();
    timer = Core.pomodoroTransition(timer, 'reset');
    remaining = phaseTotal();
    renderTimer();
  });

  function onSettingsChange() {
    var focus = Math.min(180, Math.max(1, Math.floor(Number(focusInput.value) || 25)));
    var rest = Math.min(180, Math.max(1, Math.floor(Number(breakInput.value) || 5)));
    data.settings.focusMinutes = focus;
    data.settings.breakMinutes = rest;
    focusInput.value = focus;
    breakInput.value = rest;
    saveData();
    if (!timer.running) {
      remaining = phaseTotal();
      renderTimer();
    }
  }
  focusInput.addEventListener('change', onSettingsChange);
  breakInput.addEventListener('change', onSettingsChange);

  // ---------- 习惯打卡 ----------
  var todayLabel = document.getElementById('todayLabel');
  var habitList = document.getElementById('habitList');
  var emptyHint = document.getElementById('emptyHint');
  var addForm = document.getElementById('addForm');
  var habitNameInput = document.getElementById('habitName');

  function renderHabits() {
    var today = new Date();
    var todayKey = Core.dateKey(today);
    todayLabel.textContent = todayKey + ' 周' + '日一二三四五六'[today.getDay()];
    habitList.innerHTML = '';
    emptyHint.hidden = data.habits.length > 0;

    data.habits.forEach(function (habit) {
      var doneToday = !!habit.checkins[todayKey];
      var streak = Core.streakDays(habit.checkins, today);

      var li = document.createElement('li');
      li.className = 'habit-item';

      var main = document.createElement('div');
      main.className = 'habit-main';

      var checkBtn = document.createElement('button');
      checkBtn.type = 'button';
      checkBtn.className = 'habit-check' + (doneToday ? ' done' : '');
      checkBtn.textContent = doneToday ? '✓' : '';
      checkBtn.title = doneToday ? '取消今日打卡' : '今日打卡';
      checkBtn.setAttribute('aria-label', checkBtn.title + '：' + habit.name);
      checkBtn.addEventListener('click', function () {
        var key = Core.dateKey(new Date());
        if (habit.checkins[key]) {
          delete habit.checkins[key];
        } else {
          habit.checkins[key] = true;
        }
        saveData();
        renderHabits();
      });

      var nameEl = document.createElement('span');
      nameEl.className = 'habit-name' + (doneToday ? ' done' : '');
      nameEl.textContent = habit.name;

      var streakEl = document.createElement('span');
      streakEl.className = 'streak';
      streakEl.textContent = streak > 0 ? '连续 ' + streak + ' 天' : '尚未开始';

      var deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'delete-btn';
      deleteBtn.textContent = '×';
      deleteBtn.title = '删除习惯';
      deleteBtn.setAttribute('aria-label', '删除习惯：' + habit.name);
      deleteBtn.addEventListener('click', function () {
        if (!window.confirm('确定删除习惯「' + habit.name + '」吗？打卡记录会一并删除。')) return;
        data.habits = data.habits.filter(function (h) { return h.id !== habit.id; });
        saveData();
        renderHabits();
      });

      main.appendChild(checkBtn);
      main.appendChild(nameEl);
      main.appendChild(streakEl);
      main.appendChild(deleteBtn);
      li.appendChild(main);

      var weekRow = document.createElement('div');
      weekRow.className = 'week-row';
      Core.weekView(habit.checkins, today).forEach(function (day) {
        var cell = document.createElement('div');
        cell.className = 'day-cell' + (day.done ? ' done' : '') + (day.isToday ? ' is-today' : '');
        cell.title = day.key + (day.done ? ' 已打卡' : ' 未打卡');
        var num = document.createElement('span');
        num.className = 'day-num';
        num.textContent = day.done ? '✓' : String(day.day);
        var label = document.createElement('span');
        label.textContent = day.label;
        cell.appendChild(num);
        cell.appendChild(label);
        weekRow.appendChild(cell);
      });
      li.appendChild(weekRow);

      habitList.appendChild(li);
    });
  }

  addForm.addEventListener('submit', function (event) {
    event.preventDefault();
    var name = habitNameInput.value.trim();
    if (!name) return;
    data.habits.push({
      id: 'h-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8),
      name: name,
      checkins: {}
    });
    habitNameInput.value = '';
    saveData();
    renderHabits();
  });

  // 跨天时自动刷新今日视图（页面开着过午夜也能正确切换）
  var lastDayKey = Core.dateKey(new Date());
  setInterval(function () {
    var key = Core.dateKey(new Date());
    if (key !== lastDayKey) {
      lastDayKey = key;
      renderHabits();
    }
  }, 30000);

  renderTimer();
  renderHabits();
})();
