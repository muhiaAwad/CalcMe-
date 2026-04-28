/* global loadDataByDate, loadHistory, getDefaultData, mergeDefaults, flushSave, saveData */

// ── Week helpers ──
function getMonday(date) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  return new Date(d.setDate(diff));
}

function addDays(date, days) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

function formatDateKey(date) {
  return date.getFullYear() + '-' +
    String(date.getMonth() + 1).padStart(2, '0') + '-' +
    String(date.getDate()).padStart(2, '0');
}

function getWeekDates(monday) {
  const dates = [];
  for (let i = 0; i < 7; i++) {
    dates.push(formatDateKey(addDays(monday, i)));
  }
  return dates;
}

// ── Volume calculation ──
function calculateExerciseVolumes(weekData) {
  const volumes = {};
  weekData.forEach(day => {
    if (!day || !day.exercises) return;
    day.exercises.forEach(ex => {
      const name = ex.name || 'Unknown';
      const vol = (ex.sets || 0) * (ex.reps || 0) * (ex.weight_kg || 0);
      volumes[name] = (volumes[name] || 0) + vol;
    });
  });
  return volumes;
}

function getExerciseInstance(exerciseName, weekData) {
  for (let i = weekData.length - 1; i >= 0; i--) {
    const day = weekData[i];
    if (!day || !day.exercises) continue;
    const found = day.exercises.find(e => e.name === exerciseName);
    if (found) return found;
  }
  return null;
}

// ── Data fetching ──
async function fetchWeekData(mondayStr) {
  const monday = new Date(mondayStr + 'T00:00:00');
  const dates = getWeekDates(monday);
  const results = await Promise.all(dates.map(date => loadDataByDate(date)));
  return dates.map((date, i) => {
    if (results[i]) return { ...results[i], date };
    const history = loadHistory();
    const found = history.find(h => h.date === date);
    return found ? { ...found, date } : null;
  });
}

// ── Recommendations ──
function recommendTargets(exercise, currentVol, lastVol, status, thisWeekData) {
  const exInstance = getExerciseInstance(exercise, thisWeekData);
  if (!exInstance) return null;

  const sets = exInstance.sets || 1;
  const reps = exInstance.reps || 1;
  const weight = exInstance.weight_kg || 0;

  if (status === 'regressed') {
    return { type: 'repeat', message: 'Repeat this week\'s target before progressing' };
  }

  const optionA = {
    sets: Math.round(sets),
    reps: Math.round(reps + 2),
    weight_kg: weight,
    projectedVolume: Math.round(sets * (reps + 2) * weight)
  };

  const newWeight = Math.round((weight * 1.025) * 2) / 2;
  const optionB = {
    sets: Math.round(sets),
    reps: Math.round(reps),
    weight_kg: newWeight,
    projectedVolume: Math.round(sets * reps * newWeight)
  };

  return { type: 'progress', optionA, optionB };
}

// ── Render table & recommendations ──
async function renderOverloadTable() {
  const container = document.getElementById('overload-content');
  if (!container) return;

  container.innerHTML = '<p class="overload-loading">Loading…</p>';

  const today = new Date();
  const thisMonday = getMonday(today);
  const lastMonday = addDays(thisMonday, -7);

  const [thisWeekData, lastWeekData] = await Promise.all([
    fetchWeekData(formatDateKey(thisMonday)),
    fetchWeekData(formatDateKey(lastMonday))
  ]);

  const thisWeekVol = calculateExerciseVolumes(thisWeekData);
  const lastWeekVol = calculateExerciseVolumes(lastWeekData);

  const allExercises = new Set(Object.keys(thisWeekVol));

  if (allExercises.size === 0) {
    container.innerHTML = '<p class="overload-empty">No exercise data for this week yet.</p>';
    return;
  }

  let tableHtml = `
    <div class="overload-table-wrap">
      <table class="overload-table">
        <thead>
          <tr>
            <th>Exercise</th>
            <th>Last Week Volume</th>
            <th>This Week Volume</th>
            <th>Change</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
  `;

  const recommendations = [];

  allExercises.forEach(exercise => {
    const last = Math.round(lastWeekVol[exercise] || 0);
    const curr = Math.round(thisWeekVol[exercise] || 0);
    const change = curr - last;

    let statusText, statusClass, statusKey;
    if (!lastWeekVol[exercise]) {
      statusText = '★ New';
      statusClass = 'status-new';
      statusKey = 'new';
    } else if (change > 0) {
      statusText = '↑ Progressed';
      statusClass = 'status-progressed';
      statusKey = 'progressed';
    } else if (change === 0) {
      statusText = '→ Maintained';
      statusClass = 'status-maintained';
      statusKey = 'maintained';
    } else {
      statusText = '↓ Regressed';
      statusClass = 'status-regressed';
      statusKey = 'regressed';
    }

    const changeStr = change > 0 ? `+${change}` : (change < 0 ? `${change}` : '—');
    const changeClass = change > 0 ? 'change-up' : (change < 0 ? 'change-down' : '');

    tableHtml += `
      <tr>
        <td class="td-exercise">${exercise}</td>
        <td>${last > 0 ? last.toLocaleString() + ' kg' : '—'}</td>
        <td>${curr > 0 ? curr.toLocaleString() + ' kg' : '—'}</td>
        <td class="td-change ${changeClass}">${changeStr}</td>
        <td><span class="status-badge ${statusClass}">${statusText}</span></td>
      </tr>
    `;

    const rec = recommendTargets(exercise, curr, last, statusKey, thisWeekData);
    if (rec) recommendations.push({ exercise, ...rec });
  });

  tableHtml += '</tbody></table></div>';

  let recHtml = '<div class="overload-recommendations"><h3>Next Week Targets</h3><div class="rec-grid">';
  recommendations.forEach(rec => {
    if (rec.type === 'repeat') {
      recHtml += `
        <div class="rec-card">
          <div class="rec-title">${rec.exercise}</div>
          <div class="rec-body">${rec.message}</div>
        </div>
      `;
    } else {
      recHtml += `
        <div class="rec-card">
          <div class="rec-title">${rec.exercise}</div>
          <div class="rec-options">
            <div class="rec-option">
              <div class="rec-option-label">Option A</div>
              <div class="rec-option-value">${rec.optionA.sets} sets × ${rec.optionA.reps} reps @ ${rec.optionA.weight_kg} kg</div>
              <div class="rec-option-vol">Vol: ${rec.optionA.projectedVolume.toLocaleString()} kg</div>
            </div>
            <div class="rec-option">
              <div class="rec-option-label">Option B</div>
              <div class="rec-option-value">${rec.optionB.sets} sets × ${rec.optionB.reps} reps @ ${rec.optionB.weight_kg} kg</div>
              <div class="rec-option-vol">Vol: ${rec.optionB.projectedVolume.toLocaleString()} kg</div>
            </div>
          </div>
        </div>
      `;
    }
  });
  recHtml += '</div></div>';

  container.innerHTML = tableHtml + recHtml;
}

// ── Init ──
function initOverload() {
  renderOverloadTable();
}

window.initOverload = initOverload;
