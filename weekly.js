/* global loadDataByDate, loadHistory, getDefaultData, mergeDefaults, saveData, flushSave, currentCalendarDate, appData */

const DAY_NAMES_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// ── Date helpers ──
function wkGetMonday(date) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  return new Date(d.setDate(diff));
}

function wkAddDays(date, days) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

function wkFormatDateKey(date) {
  return date.getFullYear() + '-' +
    String(date.getMonth() + 1).padStart(2, '0') + '-' +
    String(date.getDate()).padStart(2, '0');
}

function wkGetTodayKey() {
  const d = new Date();
  return wkFormatDateKey(d);
}

// ── Week calculation ──
function getWeeksInMonth(year, month) {
  const weeks = [];
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  let currentMonday = wkGetMonday(firstDay);

  while (currentMonday <= lastDay) {
    const week = [];
    for (let i = 0; i < 7; i++) {
      const d = wkAddDays(currentMonday, i);
      week.push({
        date: wkFormatDateKey(d),
        dayOfMonth: d.getDate(),
        inMonth: d.getMonth() === month
      });
    }
    weeks.push(week);
    currentMonday = wkAddDays(currentMonday, 7);
  }
  return weeks;
}

function getCurrentWeekIndex(weeks) {
  const today = wkGetTodayKey();
  return weeks.findIndex(week => week.some(day => day.date === today));
}

// ── Week Calendar ──
let selectedWeekIndex = 0;
let wkHasUserSelectedWeek = false;

function renderWeekCalendar() {
  const grid = document.getElementById('calendar-grid');
  const tabs = document.getElementById('week-tabs');
  const label = document.getElementById('calendar-month-label');
  const weekdays = document.getElementById('calendar-weekdays');
  if (!grid || !tabs || !label) return;

  const year = currentCalendarDate.getFullYear();
  const month = currentCalendarDate.getMonth();
  const monthNames = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  label.textContent = monthNames[month] + ' ' + year;

  // Update weekday headers to Mon-Sun
  if (weekdays) {
    weekdays.innerHTML = DAY_NAMES_SHORT.map(d => `<div>${d}</div>`).join('');
  }

  const weeks = getWeeksInMonth(year, month);
  const today = wkGetTodayKey();
  const currentIdx = getCurrentWeekIndex(weeks);

  // Default to current week on first render, but respect user selection after that
  if (selectedWeekIndex >= weeks.length) selectedWeekIndex = 0;
  if (!wkHasUserSelectedWeek && currentIdx >= 0) selectedWeekIndex = currentIdx;

  // Render week tabs
  tabs.innerHTML = '';
  weeks.forEach((week, idx) => {
    const btn = document.createElement('button');
    btn.className = 'wk-tab' + (idx === selectedWeekIndex ? ' active' : '') + (idx === currentIdx ? ' current' : '');
    btn.textContent = 'Week ' + (idx + 1);
    btn.addEventListener('click', () => {
      selectedWeekIndex = idx;
      wkHasUserSelectedWeek = true;
      renderWeekCalendar();
      renderWeeklySummary();
    });
    tabs.appendChild(btn);
  });

  // Render selected week's days
  grid.innerHTML = '';
  const history = loadHistory();
  const week = weeks[selectedWeekIndex] || [];

  week.forEach(day => {
    const cell = document.createElement('div');
    cell.className = 'calendar-day' + (!day.inMonth ? ' out-of-month' : '');
    cell.innerHTML = '<span class="day-number">' + day.dayOfMonth + '</span>';

    const hasData = history.some(h => h.date === day.date);
    if (hasData) cell.classList.add('has-data');
    if (day.date === appData?.date) cell.classList.add('today');
    if (day.date === today) cell.classList.add('current-day');

    cell.addEventListener('click', () => {
      if (typeof window.loadDay === 'function') {
        window.loadDay(day.date);
      }
    });

    grid.appendChild(cell);
  });
}

// ── Weekly Summary ──
async function renderWeeklySummary() {
  const container = document.getElementById('weekly-summary');
  if (!container) return;

  const today = new Date();
  const thisMonday = wkGetMonday(today);
  const lastMonday = wkAddDays(thisMonday, -7);

  const [thisWeekData, lastWeekData] = await Promise.all([
    fetchWeekData(wkFormatDateKey(thisMonday)),
    fetchWeekData(wkFormatDateKey(lastMonday))
  ]);

  const thisVol = calculateExerciseVolumes(thisWeekData);
  const lastVol = calculateExerciseVolumes(lastWeekData);
  const allExercises = new Set([...Object.keys(thisVol), ...Object.keys(lastVol)]);

  if (allExercises.size === 0) {
    container.innerHTML = '';
    return;
  }

  let html = `
    <div class="wk-summary-header">
      <h3>Weekly Progressive Overload</h3>
      <span class="wk-summary-dates">${wkFormatDateKey(thisMonday)} — ${wkFormatDateKey(wkAddDays(thisMonday, 6))}</span>
    </div>
    <div class="wk-summary-table-wrap">
      <table class="wk-summary-table">
        <thead>
          <tr>
            <th>Exercise</th>
            <th>Last Week Vol</th>
            <th>This Week Vol</th>
            <th>Δ Change</th>
            <th>Next Week Target</th>
          </tr>
        </thead>
        <tbody>
  `;

  allExercises.forEach(exercise => {
    const last = Math.round(lastVol[exercise] || 0);
    const curr = Math.round(thisVol[exercise] || 0);
    const change = curr - last;
    const hasLastWeek = lastVol.hasOwnProperty(exercise);
    const hasThisWeek = thisVol.hasOwnProperty(exercise);

    let statusKey, statusClass, rowClass;
    if (!hasLastWeek) {
      statusKey = 'new';
      statusClass = 'wk-new';
      rowClass = 'wk-row-new';
    } else if (!hasThisWeek) {
      statusKey = 'regressed';
      statusClass = 'wk-regressed';
      rowClass = 'wk-row-regressed';
    } else if (change > 0) {
      statusKey = 'progressed';
      statusClass = 'wk-progressed';
      rowClass = 'wk-row-progressed';
    } else if (change === 0) {
      statusKey = 'maintained';
      statusClass = 'wk-maintained';
      rowClass = 'wk-row-maintained';
    } else {
      statusKey = 'regressed';
      statusClass = 'wk-regressed';
      rowClass = 'wk-row-regressed';
    }

    const changeStr = !hasLastWeek ? '—' : (change > 0 ? `+${change}` : (change < 0 ? `${change}` : '0'));
    const changeClass = !hasLastWeek ? '' : (change > 0 ? 'wk-change-up' : (change < 0 ? 'wk-change-down' : 'wk-change-same'));

    let targetHtml;
    if (statusKey === 'new') {
      targetHtml = '<span class="wk-target wk-target-new">Establish baseline this week</span>';
    } else if (statusKey === 'regressed') {
      targetHtml = '<span class="wk-target wk-target-repeat">Repeat current week target</span>';
    } else {
      const exInstance = getLatestExerciseInstance(exercise, thisWeekData);
      const sets = Math.round(exInstance?.sets || 1);
      const reps = Math.round(exInstance?.reps || 1);
      const weight = exInstance?.weight_kg || 0;
      const newWeight = Math.round((weight * 1.025) * 2) / 2;
      targetHtml = `
        <div class="wk-target-options">
          <div class="wk-target-option">
            <span class="wk-target-label">+Reps</span>
            <span>${sets}×${reps + 2} @ ${weight}kg</span>
          </div>
          <div class="wk-target-option">
            <span class="wk-target-label">+Weight</span>
            <span>${sets}×${reps} @ ${newWeight}kg</span>
          </div>
        </div>
      `;
    }

    html += `
      <tr class="${rowClass}">
        <td class="wk-td-exercise">${exercise}</td>
        <td>${last > 0 ? last.toLocaleString() + ' kg' : '—'}</td>
        <td>${curr > 0 ? curr.toLocaleString() + ' kg' : '—'}</td>
        <td class="${changeClass}">${changeStr}</td>
        <td>${targetHtml}</td>
      </tr>
    `;
  });

  html += '</tbody></table></div>';
  container.innerHTML = html;
}

async function fetchWeekData(mondayStr) {
  const monday = new Date(mondayStr + 'T00:00:00');
  const dates = [];
  for (let i = 0; i < 7; i++) dates.push(wkFormatDateKey(wkAddDays(monday, i)));
  const results = await Promise.all(dates.map(date => loadDataByDate(date)));
  return dates.map((date, i) => {
    if (results[i]) return { ...results[i], date };
    const history = loadHistory();
    const found = history.find(h => h.date === date);
    return found ? { ...found, date } : null;
  });
}

function calculateExerciseVolumes(weekData) {
  const volumes = {};
  weekData.forEach(day => {
    if (!day || !day.exercises) return;
    day.exercises.forEach(ex => {
      const name = ex.name || 'Unknown';
      const vol = (ex.sets || 0) * (ex.reps || 0) * (ex.weight_kg || 0);
      if (vol > 0) volumes[name] = (volumes[name] || 0) + vol;
    });
  });
  return volumes;
}

function getLatestExerciseInstance(exerciseName, weekData) {
  for (let i = weekData.length - 1; i >= 0; i--) {
    const day = weekData[i];
    if (!day || !day.exercises) continue;
    const found = day.exercises.find(e => e.name === exerciseName);
    if (found) return found;
  }
  return null;
}

// ── Init ──
function initWeekly() {
  // Replace month grid renderer with week-based renderer
  if (typeof window.renderCalendar === 'function') {
    window._originalRenderCalendar = window.renderCalendar;
    window.renderCalendar = renderWeekCalendar;
  }

  // Initial render
  renderWeekCalendar();
  renderWeeklySummary();
}

window.initWeekly = initWeekly;
