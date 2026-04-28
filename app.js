/* global loadData, saveData, loadDataByDate, loadHistory, getDefaultData, mergeDefaults, flushSave, loadAllData, saveHistoryEntry */

let appData = getDefaultData();
window.appData = appData;

const els = {
  weight: document.getElementById('weight'),
  height: document.getElementById('height'),
  age: document.getElementById('age'),
  gender: document.getElementById('gender'),
  activity: document.getElementById('activity'),
  goal: document.getElementById('goal'),
  sleep: document.getElementById('sleep'),
  calculateCaloriesBtn: document.getElementById('calculate-calories'),
  exerciseList: document.getElementById('exercise-list'),
  addExerciseBtn: document.getElementById('add-exercise'),
  cupsGrid: document.getElementById('cups-grid'),
  waterMl: document.getElementById('water-ml'),
  waterPercent: document.getElementById('water-percent'),
  waterProgress: document.getElementById('water-progress'),
  resetWaterBtn: document.getElementById('reset-water'),
  profileBmr: document.getElementById('profile-bmr'),
  profileTdee: document.getElementById('profile-tdee'),
  profileTarget: document.getElementById('profile-target'),
  profileSleep: document.getElementById('profile-sleep'),
  workoutVolume: document.getElementById('workout-volume'),
  statTargetCalories: document.getElementById('stat-target-calories'),
  statTdee: document.getElementById('stat-tdee'),
  statVolume: document.getElementById('stat-volume'),
  statWater: document.getElementById('stat-water'),
  statProtein: document.getElementById('stat-protein'),
  statSleep: document.getElementById('stat-sleep'),
  themeToggle: document.getElementById('theme-toggle'),
  macroTarget: document.getElementById('macro-target'),
  macroP: document.getElementById('macro-p'),
  macroC: document.getElementById('macro-c'),
  macroF: document.getElementById('macro-f'),
  macroPPct: document.getElementById('macro-p-pct'),
  macroCPct: document.getElementById('macro-c-pct'),
  macroFPct: document.getElementById('macro-f-pct'),
  macroPG: document.getElementById('macro-p-g'),
  macroCG: document.getElementById('macro-c-g'),
  macroFG: document.getElementById('macro-f-g'),
  calendarGrid: document.getElementById('calendar-grid'),
  calendarMonthLabel: document.getElementById('calendar-month-label'),
  prevMonthBtn: document.getElementById('prev-month'),
  nextMonthBtn: document.getElementById('next-month'),
};

const EXERCISE_PRESETS = [
  'Bench Press', 'Squat', 'Deadlift', 'Pull-up', 'Shoulder Press',
  'Bicep Curl', 'Tricep Pushdown', 'Leg Press', 'Lat Pulldown',
  'Romanian Deadlift', 'Incline Bench Press', 'Cable Row'
];

const TOTAL_CUPS = 10;
let macroRatios = { p: 30, c: 40, f: 30 };
let profileCalcTimeout = null;
let sleepTimeout = null;
let currentCalendarDate = new Date();

function getLocalDateString(date) {
  return date.getFullYear() + '-' +
    String(date.getMonth() + 1).padStart(2, '0') + '-' +
    String(date.getDate()).padStart(2, '0');
}

function updateDateDisplay() {
  let display = document.getElementById('selected-date-display');
  if (!display) {
    const header = document.querySelector('header');
    if (header) {
      display = document.createElement('span');
      display.id = 'selected-date-display';
      display.style.marginLeft = 'auto';
      display.style.marginRight = '12px';
      display.style.fontWeight = '600';
      display.style.fontSize = '0.95rem';
      display.style.opacity = '0.9';
      header.insertBefore(display, els.themeToggle);
    }
  }
  if (display) {
    const d = new Date(appData.date + 'T00:00:00');
    display.textContent = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }
}

async function init() {
  const allRemote = await loadAllData();
  allRemote.forEach(entry => {
    if (entry.data) {
      saveHistoryEntry({ ...entry.data, date: entry.date });
    }
  });

  const lastDate = localStorage.getItem("calcme_last_date");
  if (lastDate) {
    let remoteData = null;
    try {
      remoteData = await loadDataByDate(lastDate);
    } catch (e) {
      // ignore
    }
    if (remoteData) {
      appData = mergeDefaults(remoteData);
    } else {
      const history = loadHistory();
      const found = history.find(h => h.date === lastDate);
      if (found) {
        appData = mergeDefaults(found);
      } else {
        appData = getDefaultData();
      }
    }
    window.appData = appData;
    appData.date = lastDate;
    const [y, m, d] = lastDate.split('-').map(Number);
    currentCalendarDate = new Date(y, m - 1, d);
  } else {
    appData = await loadData();
  }
  window.appData = appData;
  populateInputs();
  renderExercises();
  renderCups();
  bindEvents();
  updateProfileResults();
  updateMacros();
  updateWorkoutResult();
  updateWaterDisplay();
  updateDashboard();
  initTheme();
  renderHistory();
  renderCalendar();
  updateDateDisplay();
  if (typeof initOverload === 'function') initOverload();
  if (typeof initWeekly === 'function') initWeekly();
  if (typeof initSchedule === 'function') initSchedule();
}

function populateInputs() {
  const p = appData.profile;
  els.weight.value = p.weight || '';
  els.height.value = p.height || '';
  els.age.value = p.age || '';
  els.gender.value = p.gender || 'male';
  els.activity.value = String(p.activity || 1.2);
  els.goal.value = p.goal || 'maintain';
  els.sleep.value = appData.sleep_hours ? appData.sleep_hours : '';
}

function bindEvents() {
  const profileInputs = [els.weight, els.height, els.age, els.gender, els.activity, els.goal];
  profileInputs.forEach(input => {
    input.addEventListener('input', scheduleProfileCalc);
  });

  els.calculateCaloriesBtn.addEventListener('click', runProfileCalcNow);

  els.sleep.addEventListener('input', () => {
    if (sleepTimeout) clearTimeout(sleepTimeout);
    sleepTimeout = setTimeout(() => {
      const val = parseFloat(els.sleep.value);
      appData.sleep_hours = isNaN(val) ? 0 : val;
      updateProfileResults();
      updateDashboard();
      saveData(appData);
      renderCalendar();
    }, 300);
  });

  els.addExerciseBtn.addEventListener('click', () => {
    appData.exercises.push({ name: '', sets: 0, reps: 0, weight_kg: 0 });
    renderExercises();
    updateWorkoutResult();
    updateDashboard();
    saveData(appData);
    renderCalendar();
  });

  els.resetWaterBtn.addEventListener('click', () => {
    appData.water_ml = 0;
    renderCups();
    updateWaterDisplay();
    updateDashboard();
    saveData(appData);
    renderCalendar();
  });

  els.themeToggle.addEventListener('click', toggleTheme);

  els.prevMonthBtn.addEventListener('click', () => {
    currentCalendarDate.setMonth(currentCalendarDate.getMonth() - 1);
    renderCalendar();
  });
  els.nextMonthBtn.addEventListener('click', () => {
    currentCalendarDate.setMonth(currentCalendarDate.getMonth() + 1);
    renderCalendar();
  });

  [els.macroP, els.macroC, els.macroF].forEach(slider => {
    slider.addEventListener('input', (e) => {
      const key = e.target.id.replace('macro-', '');
      const value = parseInt(e.target.value, 10);
      onMacroSliderChange(key, value);
    });
  });

  document.querySelectorAll('.macro-preset').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const p = parseInt(e.target.dataset.p, 10);
      const c = parseInt(e.target.dataset.c, 10);
      const f = parseInt(e.target.dataset.f, 10);
      applyMacroPreset(p, c, f);
      document.querySelectorAll('.macro-preset').forEach(b => b.classList.remove('active'));
      e.target.classList.add('active');
    });
  });
}

function updateProfileFromDOM() {
  appData.profile.weight = parseFloat(els.weight.value) || 0;
  appData.profile.height = parseFloat(els.height.value) || 0;
  appData.profile.age = parseInt(els.age.value, 10) || 0;
  appData.profile.gender = els.gender.value;
  appData.profile.activity = parseFloat(els.activity.value) || 1.2;
  appData.profile.goal = els.goal.value;
}

function scheduleProfileCalc() {
  if (profileCalcTimeout) clearTimeout(profileCalcTimeout);
  profileCalcTimeout = setTimeout(() => {
    updateProfileFromDOM();
    updateProfileResults();
    updateMacros();
    updateDashboard();
    saveData(appData);
    renderCalendar();
  }, 300);
}

function runProfileCalcNow() {
  if (profileCalcTimeout) clearTimeout(profileCalcTimeout);
  updateProfileFromDOM();
  updateProfileResults();
  updateMacros();
  updateDashboard();
  saveData(appData);
  renderCalendar();
}

function onMacroSliderChange(key, value) {
  const keys = ['p', 'c', 'f'];
  const others = keys.filter(k => k !== key);
  let remaining = 100 - value;

  const oldSum = macroRatios[others[0]] + macroRatios[others[1]];
  let v0, v1;
  if (oldSum > 0) {
    v0 = Math.round(remaining * macroRatios[others[0]] / oldSum);
    v1 = remaining - v0;
  } else {
    v0 = Math.round(remaining / 2);
    v1 = remaining - v0;
  }

  const min = 5;
  if (v0 < min) { v0 = min; v1 = remaining - min; }
  if (v1 < min) { v1 = min; v0 = remaining - min; }
  if (v0 < min) { v0 = min; v1 = min; value = 100 - 2 * min; remaining = 2 * min; }

  macroRatios[key] = value;
  macroRatios[others[0]] = v0;
  macroRatios[others[1]] = v1;

  updateMacroUI();
  updateMacros();
}

function applyMacroPreset(p, c, f) {
  macroRatios = { p: p, c: c, f: f };
  updateMacroUI();
  updateMacros();
}

function updateMacroUI() {
  els.macroP.value = macroRatios.p;
  els.macroC.value = macroRatios.c;
  els.macroF.value = macroRatios.f;
  els.macroPPct.textContent = macroRatios.p + '%';
  els.macroCPct.textContent = macroRatios.c + '%';
  els.macroFPct.textContent = macroRatios.f + '%';
}

function updateMacros() {
  const target = calculateTargetCalories();
  els.macroTarget.textContent = target > 0 ? Math.round(target) : '—';

  if (target > 0) {
    const pG = Math.round((target * (macroRatios.p / 100)) / 4);
    const cG = Math.round((target * (macroRatios.c / 100)) / 4);
    const fG = Math.round((target * (macroRatios.f / 100)) / 9);
    els.macroPG.textContent = pG + ' g';
    els.macroCG.textContent = cG + ' g';
    els.macroFG.textContent = fG + ' g';
  } else {
    els.macroPG.textContent = '— g';
    els.macroCG.textContent = '— g';
    els.macroFG.textContent = '— g';
  }
}

function renderExercises() {
  els.exerciseList.innerHTML = '';
  appData.exercises.forEach((ex, index) => {
    const isCustom = ex.name && !EXERCISE_PRESETS.includes(ex.name);
    const row = document.createElement('div');
    row.className = 'exercise-row';
    const presetOptions = EXERCISE_PRESETS.map(p =>
      `<option value="${p}" ${ex.name === p ? 'selected' : ''}>${p}</option>`
    ).join('');
    const rowVolume = Math.round((ex.sets || 0) * (ex.reps || 0) * (ex.weight_kg || 0));
    row.innerHTML = `
      <div class="exercise-name-wrap">
        <select class="exercise-name" data-idx="${index}">
          <option value="" ${!ex.name ? 'selected' : ''}>Select...</option>
          ${presetOptions}
          <option value="__other__" ${isCustom ? 'selected' : ''}>Other (type manually)</option>
        </select>
        <input type="text" class="exercise-custom" data-idx="${index}" placeholder="Exercise name" value="${isCustom ? ex.name : ''}" style="${isCustom ? '' : 'display:none;'}">
      </div>
      <input type="number" class="exercise-num" placeholder="Sets" min="0" data-idx="${index}" data-field="sets" value="${ex.sets || ''}">
      <input type="number" class="exercise-num" placeholder="Reps" min="0" data-idx="${index}" data-field="reps" value="${ex.reps || ''}">
      <input type="number" class="exercise-num" placeholder="kg" min="0" step="0.1" data-idx="${index}" data-field="weight_kg" value="${ex.weight_kg || ''}">
      <div class="row-volume" data-idx="${index}">${rowVolume > 0 ? 'Vol: ' + rowVolume.toLocaleString() + ' kg' : '—'}</div>
      <button class="btn-remove" data-idx="${index}">×</button>
    `;
    els.exerciseList.appendChild(row);
  });

  els.exerciseList.querySelectorAll('.exercise-name').forEach(select => {
    select.addEventListener('change', (e) => {
      const idx = parseInt(e.target.dataset.idx, 10);
      const val = e.target.value;
      const customInput = els.exerciseList.querySelector(`.exercise-custom[data-idx="${idx}"]`);
      if (val === '__other__') {
        appData.exercises[idx].name = customInput ? (customInput.value || '') : '';
        if (customInput) customInput.style.display = 'block';
      } else {
        appData.exercises[idx].name = val;
        if (customInput) customInput.style.display = 'none';
      }
      updateWorkoutResult();
      updateDashboard();
      saveData(appData);
      renderCalendar();
    });
  });

  els.exerciseList.querySelectorAll('.exercise-custom').forEach(input => {
    input.addEventListener('input', (e) => {
      const idx = parseInt(e.target.dataset.idx, 10);
      appData.exercises[idx].name = e.target.value;
      updateWorkoutResult();
      updateDashboard();
      saveData(appData);
      renderCalendar();
    });
  });

  els.exerciseList.querySelectorAll('.exercise-num').forEach(input => {
    input.addEventListener('input', (e) => {
      const idx = parseInt(e.target.dataset.idx, 10);
      const field = e.target.dataset.field;
      let val = e.target.value;
      if (field !== 'name') val = parseFloat(val) || 0;
      appData.exercises[idx][field] = val;
      const ex = appData.exercises[idx];
      const sub = Math.round((ex.sets || 0) * (ex.reps || 0) * (ex.weight_kg || 0));
      const volEl = els.exerciseList.children[idx].querySelector('.row-volume');
      if (volEl) volEl.textContent = sub > 0 ? 'Vol: ' + sub.toLocaleString() + ' kg' : '—';
      updateWorkoutResult();
      updateDashboard();
      saveData(appData);
      renderCalendar();
    });
  });

  els.exerciseList.querySelectorAll('.btn-remove').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const idx = parseInt(e.target.dataset.idx, 10);
      appData.exercises.splice(idx, 1);
      renderExercises();
      updateWorkoutResult();
      updateDashboard();
      saveData(appData);
      renderCalendar();
    });
  });
}

function renderCups() {
  els.cupsGrid.innerHTML = '';
  const filledCount = Math.floor(appData.water_ml / CUP_SIZE);
  for (let i = 0; i < TOTAL_CUPS; i++) {
    const cup = document.createElement('div');
    cup.className = 'cup' + (i < filledCount ? ' filled' : '');
    cup.textContent = '🥛';
    cup.addEventListener('click', () => {
      if (i < filledCount) {
        appData.water_ml = i * CUP_SIZE;
      } else {
        appData.water_ml = (i + 1) * CUP_SIZE;
      }
      renderCups();
      updateWaterDisplay();
      updateDashboard();
      saveData(appData);
      renderCalendar();
    });
    els.cupsGrid.appendChild(cup);
  }
}

function updateWaterDisplay() {
  const goal = getWaterGoal();
  const pct = goal > 0 ? (appData.water_ml / goal) * 100 : 0;
  const displayText = document.getElementById('water-display-text');
  if (displayText) {
    displayText.textContent = Math.round(appData.water_ml) + ' ml / ' + Math.round(goal) + ' ml';
  }
  if (els.waterMl) els.waterMl.textContent = appData.water_ml > 0 ? Math.round(appData.water_ml) + ' ml' : '— ml';
  if (els.waterPercent) els.waterPercent.textContent = appData.water_ml > 0 ? Math.round(pct) + '%' : '—';
  if (els.waterProgress) {
    els.waterProgress.style.width = Math.min(100, pct) + '%';
  }
}

function getWaterGoal() {
  return 2500;
}

function getProteinTarget() {
  const w = appData.profile.weight || 0;
  const goal = appData.profile.goal;
  if (goal === 'gain') return w * 2.2;
  if (goal === 'lose') return w * 2.0;
  return w * 1.8;
}

function calculateBMR() {
  const { weight, height, age, gender } = appData.profile;
  if (!weight || !height || !age) return 0;
  let bmr = (10 * weight) + (6.25 * height) - (5 * age);
  if (gender === 'male') bmr += 5;
  else bmr -= 161;
  return bmr;
}

function calculateTDEE() {
  const bmr = calculateBMR();
  const activity = appData.profile.activity || 1.2;
  return bmr * activity;
}

function calculateTargetCalories() {
  const tdee = calculateTDEE();
  const goal = appData.profile.goal;
  if (goal === 'lose') return tdee - 500;
  if (goal === 'gain') return tdee + 300;
  return tdee;
}

function calculateVolume() {
  return appData.exercises.reduce((sum, ex) => {
    return sum + ((ex.sets || 0) * (ex.reps || 0) * (ex.weight_kg || 0));
  }, 0);
}

function updateProfileResults() {
  const bmr = calculateBMR();
  const tdee = calculateTDEE();
  const target = calculateTargetCalories();
  els.profileBmr.textContent = bmr > 0 ? Math.round(bmr) : '—';
  els.profileTdee.textContent = tdee > 0 ? Math.round(tdee) : '—';
  els.profileTarget.textContent = target > 0 ? Math.round(target) : '—';
  els.profileSleep.textContent = appData.sleep_hours > 0 ? appData.sleep_hours + ' h' : '—';
}

function updateWorkoutResult() {
  const vol = calculateVolume();
  els.workoutVolume.textContent = vol > 0 ? Math.round(vol) + ' kg' : '—';
}

function updateDashboard() {
  const bmr = calculateBMR();
  const tdee = calculateTDEE();
  const target = calculateTargetCalories();
  const volume = calculateVolume();
  const waterGoal = getWaterGoal();
  const waterPct = waterGoal > 0 ? (appData.water_ml / waterGoal) * 100 : 0;
  const protein = getProteinTarget();

  els.statTargetCalories.textContent = target > 0 ? Math.round(target) : '—';
  els.statTdee.textContent = tdee > 0 ? Math.round(tdee) : '—';
  els.statVolume.textContent = volume > 0 ? Math.round(volume) : '—';
  els.statWater.textContent = appData.water_ml > 0 ? Math.round(waterPct) + '%' : '—';
  els.statProtein.textContent = protein > 0 ? Math.round(protein) + ' g' : '—';
  els.statSleep.textContent = appData.sleep_hours > 0 ? appData.sleep_hours + ' h' : '—';

  updateStatProgress('progress-target', target, 4000);
  updateStatProgress('progress-tdee', tdee, 4000);
  updateStatProgress('progress-volume', volume, 10000);
  updateStatProgress('progress-water', waterPct, 100);
  updateStatProgress('progress-protein', protein, 300);
  updateStatProgress('progress-sleep', appData.sleep_hours, 12);

  if (window.updateCharts) {
    window.updateCharts({
      bmr: Math.round(bmr),
      tdee: Math.round(tdee),
      target: Math.round(target),
      water: appData.water_ml,
      waterGoal: waterGoal,
      volume: Math.round(volume),
      protein: Math.round(protein)
    });
  }
}

function updateStatProgress(id, value, max) {
  const bar = document.getElementById(id);
  if (!bar) return;
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  bar.style.width = pct + '%';
}

function initTheme() {
  const saved = localStorage.getItem('calcme_theme');
  if (saved) {
    document.documentElement.setAttribute('data-theme', saved);
  }
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme');
  const next = current === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem('calcme_theme', next);
  updateDashboard();
  renderHistory();
}

function getLast7Days(history) {
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const dateStr = getLocalDateString(d);

    const found = history.find(h => h.date === dateStr);
    if (found) {
      days.push(found);
    } else if (dateStr === appData.date) {
      days.push(appData);
    } else {
      const empty = getDefaultData();
      empty.date = dateStr;
      empty.profile = {};
      days.push(empty);
    }
  }
  return days;
}

function calculateStreak(history) {
  const allDates = new Set(history.map(h => h.date));
  allDates.add(appData.date);

  let streak = 0;
  const today = new Date();
  for (let i = 0; i < 365; i++) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const dateStr = getLocalDateString(d);
    if (allDates.has(dateStr)) {
      streak++;
    } else {
      break;
    }
  }
  return streak;
}

async function loadDay(dateStr) {
  localStorage.setItem("calcme_last_date", dateStr);
  if (profileCalcTimeout) clearTimeout(profileCalcTimeout);
  if (typeof flushSave === 'function') {
    await flushSave(appData);
  }

  const history = loadHistory();
  const found = history.find(h => h.date === dateStr);
  if (found) {
    appData = mergeDefaults(found);
  } else {
    appData = getDefaultData();
    appData.date = dateStr;
  }
  window.appData = appData;
  populateInputs();
  renderExercises();
  renderCups();
  if (typeof scheduleApplyDay === 'function') scheduleApplyDay(dateStr);
  updateProfileResults();
  updateMacros();
  updateWorkoutResult();
  updateWaterDisplay();
  updateDashboard();
  saveData(appData);
  renderHistory();
  renderCalendar();
  updateDateDisplay();
  if (typeof renderScheduleUI === 'function') renderScheduleUI();
}

function calculateTDEEForDay(day) {
  const p = day.profile || {};
  if (!p.weight || !p.height || !p.age) return 0;
  let bmr = (10 * p.weight) + (6.25 * p.height) - (5 * p.age);
  if (p.gender === 'male') bmr += 5;
  else bmr -= 161;
  return bmr * (p.activity || 1.2);
}

function calculateVolumeForDay(day) {
  return (day.exercises || []).reduce((sum, ex) => {
    return sum + ((ex.sets || 0) * (ex.reps || 0) * (ex.weight_kg || 0));
  }, 0);
}

function renderHistory() {
  const history = loadHistory();
  const days = getLast7Days(history);

  const streak = calculateStreak(history);
  const streakEl = document.getElementById('streak-count');
  if (streakEl) streakEl.textContent = streak;

  if (window.updateHistoryCharts) {
    window.updateHistoryCharts(days);
  }

  const container = document.getElementById('history-days');
  if (!container) return;
  container.innerHTML = '';

  days.forEach(day => {
    const row = document.createElement('div');
    row.className = 'day-row' + (day.date === appData.date ? ' active' : '');
    row.dataset.date = day.date;

    const d = new Date(day.date + 'T00:00:00');
    const dayName = d.toLocaleDateString('en-US', { weekday: 'short' });
    const dayNum = d.getDate();

    const filledCups = Math.min(8, Math.floor(day.water_ml / 250));
    const totalCups = 8;
    let cupsHtml = '';
    for (let i = 0; i < totalCups; i++) {
      cupsHtml += `<div class="day-cup${i < filledCups ? ' filled' : ''}"></div>`;
    }

    const tdee = Math.round(calculateTDEEForDay(day));
    const volume = Math.round(calculateVolumeForDay(day));

    row.innerHTML = `
      <div class="day-date">${dayName} ${dayNum}</div>
      <div class="day-cups">${cupsHtml}</div>
      <div class="day-stats">
        <div><strong>${tdee > 0 ? tdee : '—'}</strong> kcal</div>
        <div><strong>${volume > 0 ? volume : '—'}</strong> kg vol</div>
      </div>
    `;

    row.addEventListener('click', () => {
      loadDay(day.date);
    });

    container.appendChild(row);
  });
}

function renderCalendar() {
  const history = loadHistory();
  const year = currentCalendarDate.getFullYear();
  const month = currentCalendarDate.getMonth();
  const monthNames = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  els.calendarMonthLabel.textContent = monthNames[month] + ' ' + year;

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  els.calendarGrid.innerHTML = '';

  for (let i = 0; i < firstDay; i++) {
    const empty = document.createElement('div');
    empty.className = 'calendar-day empty';
    els.calendarGrid.appendChild(empty);
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = year + '-' + String(month + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
    const cell = document.createElement('div');
    cell.className = 'calendar-day';
    cell.innerHTML = '<span class="day-number">' + d + '</span>';

    const hasData = history.some(h => h.date === dateStr);
    if (hasData) cell.classList.add('has-data');
    if (dateStr === appData.date) cell.classList.add('today');

    cell.addEventListener('click', () => {
      loadDay(dateStr);
    });

    els.calendarGrid.appendChild(cell);
  }
}

window.addEventListener('DOMContentLoaded', init);
