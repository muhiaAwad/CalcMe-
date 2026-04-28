/* global loadDataByDate, loadHistory, getDefaultData, mergeDefaults, saveData, flushSave, renderExercises, updateWorkoutResult, updateDashboard */

const SCHEDULE_KEY = 'calcme_schedule';
const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// ── Storage ──
function getSchedule() {
  try {
    const raw = localStorage.getItem(SCHEDULE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.training_days)) return null;
    if (!parsed.exercises_template) parsed.exercises_template = {};
    return parsed;
  } catch (e) {
    return null;
  }
}

function saveSchedule(schedule) {
  try {
    localStorage.setItem(SCHEDULE_KEY, JSON.stringify(schedule));
  } catch (e) {
    // silent fail
  }
}

// ── Date helpers ──
function schFormatDateKey(date) {
  return date.getFullYear() + '-' +
    String(date.getMonth() + 1).padStart(2, '0') + '-' +
    String(date.getDate()).padStart(2, '0');
}

function getDayNameFromDate(dateStr) {
  const d = new Date(dateStr + 'T00:00:00');
  return DAY_NAMES[d.getDay()];
}

function getFutureDatesForDay(dayName, count) {
  const dayIndex = DAY_NAMES.indexOf(dayName);
  const dates = [];
  const start = new Date();
  start.setDate(start.getDate() + 1); // start from tomorrow

  while (start.getDay() !== dayIndex) {
    start.setDate(start.getDate() + 1);
  }

  for (let i = 0; i < count; i++) {
    dates.push(schFormatDateKey(new Date(start)));
    start.setDate(start.getDate() + 7);
  }
  return dates;
}

// ── UI: Schedule section in Workout card ──
function renderScheduleUI() {
  const container = document.getElementById('schedule-ui');
  if (!container) return;

  const schedule = getSchedule();
  if (!schedule || !schedule.training_days || !schedule.training_days.length) {
    renderScheduleSetup(container);
  } else {
    renderScheduleSummary(container, schedule);
  }
}

function renderScheduleSetup(container) {
  container.innerHTML = `
    <div class="sch-setup">
      <div class="sch-setup-title">My Schedule</div>
      <div class="sch-setup-question">How many days do you train per week?</div>
      <div class="sch-days-count">
        ${[1,2,3,4,5,6,7].map(n => `
          <button class="sch-count-btn" data-count="${n}">${n}</button>
        `).join('')}
      </div>
      <div class="sch-day-checks" style="display:none;">
        <div class="sch-setup-question">Which days?</div>
        <div class="sch-checks-row">
          ${DAY_NAMES.map((d, i) => `
            <label class="sch-check-label">
              <input type="checkbox" value="${d}" data-idx="${i}">
              <span>${DAY_LABELS[i]}</span>
            </label>
          `).join('')}
        </div>
        <button class="btn-primary sch-save-btn">Save My Schedule</button>
      </div>
    </div>
  `;

  let selectedCount = 0;
  container.querySelectorAll('.sch-count-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      selectedCount = parseInt(btn.dataset.count, 10);
      container.querySelectorAll('.sch-count-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const checksWrap = container.querySelector('.sch-day-checks');
      checksWrap.style.display = 'block';

      // Pre-check common pattern
      const checkboxes = container.querySelectorAll('.sch-check-label input');
      checkboxes.forEach(cb => cb.checked = false);
      const common = ['monday', 'tuesday', 'thursday', 'friday'];
      let checked = 0;
      checkboxes.forEach(cb => {
        if (checked < selectedCount && common.includes(cb.value)) {
          cb.checked = true;
          checked++;
        }
      });
      // If common pattern didn't fill, check remaining
      checkboxes.forEach(cb => {
        if (checked < selectedCount && !cb.checked) {
          cb.checked = true;
          checked++;
        }
      });
    });
  });

  container.querySelector('.sch-save-btn').addEventListener('click', () => {
    const checked = container.querySelectorAll('.sch-check-label input:checked');
    const trainingDays = Array.from(checked).map(cb => cb.value);
    if (!trainingDays.length) return;

    const schedule = {
      training_days: trainingDays,
      exercises_template: {}
    };
    saveSchedule(schedule);
    renderScheduleUI();
  });
}

function renderScheduleSummary(container, schedule) {
  const dayLabels = schedule.training_days.map(d => {
    const idx = DAY_NAMES.indexOf(d);
    return DAY_LABELS[idx];
  });

  const isRestDay = !isTrainingDay(window.appData?.date || schFormatDateKey(new Date()));

  container.innerHTML = `
    <div class="sch-summary">
      <div class="sch-summary-text">
        <span class="sch-label">My Schedule</span>
        <span class="sch-days">${dayLabels.join(', ')}</span>
      </div>
      <button class="btn-secondary sch-edit-btn">Edit</button>
    </div>
    ${isRestDay ? '<div class="sch-rest-day">Rest Day 🛌</div>' : ''}
  `;

  container.querySelector('.sch-edit-btn').addEventListener('click', () => {
    renderScheduleEdit(container, schedule);
  });
}

function renderScheduleEdit(container, schedule) {
  container.innerHTML = `
    <div class="sch-setup">
      <div class="sch-setup-title">Edit Schedule</div>
      <div class="sch-setup-warning">Changing your schedule won't delete existing logs.</div>
      <div class="sch-checks-row">
        ${DAY_NAMES.map((d, i) => `
          <label class="sch-check-label">
            <input type="checkbox" value="${d}" ${schedule.training_days.includes(d) ? 'checked' : ''}>
            <span>${DAY_LABELS[i]}</span>
          </label>
        `).join('')}
      </div>
      <div class="sch-edit-actions">
        <button class="btn-secondary sch-cancel-btn">Cancel</button>
        <button class="btn-primary sch-save-btn">Save</button>
      </div>
    </div>
  `;

  container.querySelector('.sch-cancel-btn').addEventListener('click', renderScheduleUI);
  container.querySelector('.sch-save-btn').addEventListener('click', () => {
    const checked = container.querySelectorAll('.sch-check-label input:checked');
    const trainingDays = Array.from(checked).map(cb => cb.value);
    if (!trainingDays.length) return;

    const newSchedule = {
      training_days: trainingDays,
      exercises_template: schedule.exercises_template || {}
    };
    // Remove templates for days no longer in schedule
    Object.keys(newSchedule.exercises_template).forEach(day => {
      if (!trainingDays.includes(day)) delete newSchedule.exercises_template[day];
    });
    saveSchedule(newSchedule);
    renderScheduleUI();
  });
}

// ── Helpers ──
function isTrainingDay(dateStr) {
  const schedule = getSchedule();
  if (!schedule) return true; // no schedule = everything is training
  const dayName = getDayNameFromDate(dateStr);
  return schedule.training_days.includes(dayName);
}

function getDayTemplate(dateStr) {
  const schedule = getSchedule();
  if (!schedule) return null;
  const dayName = getDayNameFromDate(dateStr);
  return schedule.exercises_template?.[dayName] || null;
}

// ── Step 2: Auto-populate on day load ──
function scheduleApplyDay(dateStr) {
  const schedule = getSchedule();
  if (!schedule) return;

  const dayName = getDayNameFromDate(dateStr);
  const isTraining = schedule.training_days.includes(dayName);

  if (!isTraining) return; // rest days: don't auto-populate

  const exercises = window.appData?.exercises;
  if (exercises && exercises.length > 0) return; // already has data

  const template = schedule.exercises_template?.[dayName];
  if (template && template.length > 0) {
    window.appData.exercises = JSON.parse(JSON.stringify(template));
    if (typeof renderExercises === 'function') renderExercises();
    if (typeof updateWorkoutResult === 'function') updateWorkoutResult();
    if (typeof updateDashboard === 'function') updateDashboard();
  }
}

// ── Step 3: Save template + future prompt ──
function scheduleHandleSave(data) {
  const schedule = getSchedule();
  if (!schedule) return;

  const dayName = getDayNameFromDate(data.date);
  const isTraining = schedule.training_days.includes(dayName);
  if (!isTraining) return;

  // Update template for this weekday
  if (data.exercises && data.exercises.length > 0) {
    const newTemplate = JSON.parse(JSON.stringify(data.exercises));
    const oldTemplate = schedule.exercises_template?.[dayName];

    // Only prompt if template actually changed
    if (JSON.stringify(newTemplate) !== JSON.stringify(oldTemplate)) {
      schedule.exercises_template[dayName] = newTemplate;
      saveSchedule(schedule);
      showFutureUpdatePrompt(dayName, newTemplate);
    }
  }
}

// ── Future update prompt ──
let futurePromptTimeout = null;

function showFutureUpdatePrompt(dayName, exercises) {
  const container = document.getElementById('schedule-ui');
  if (!container) return;

  // Remove existing prompt
  const existing = container.querySelector('.sch-future-prompt');
  if (existing) existing.remove();

  const label = DAY_LABELS[DAY_NAMES.indexOf(dayName)];
  const prompt = document.createElement('div');
  prompt.className = 'sch-future-prompt';
  prompt.innerHTML = `
    <span class="sch-prompt-text">Apply updated ${label} template to all future ${label}s?</span>
    <div class="sch-prompt-actions">
      <button class="btn-secondary sch-prompt-no">No</button>
      <button class="btn-primary sch-prompt-yes">Yes</button>
    </div>
  `;

  container.appendChild(prompt);

  prompt.querySelector('.sch-prompt-no').addEventListener('click', () => {
    prompt.remove();
  });

  prompt.querySelector('.sch-prompt-yes').addEventListener('click', async () => {
    prompt.querySelector('.sch-prompt-text').textContent = 'Updating future weeks…';
    prompt.querySelector('.sch-prompt-actions').style.display = 'none';
    const count = await applyTemplateToFuture(dayName, exercises);
    prompt.querySelector('.sch-prompt-text').textContent = `Updated ${count} future ${label}s ✓`;
    if (futurePromptTimeout) clearTimeout(futurePromptTimeout);
    futurePromptTimeout = setTimeout(() => prompt.remove(), 2500);
  });
}

async function applyTemplateToFuture(dayName, exercises) {
  const futureDates = getFutureDatesForDay(dayName, 52);
  let updatedCount = 0;

  for (const date of futureDates) {
    let dayData = null;
    try {
      dayData = await loadDataByDate(date);
    } catch (e) {
      dayData = null;
    }

    if (!dayData) {
      const history = loadHistory();
      const found = history.find(h => h.date === date);
      if (found) dayData = found;
    }

    const newData = dayData ? mergeDefaults(dayData) : getDefaultData();
    newData.date = date;
    newData.exercises = JSON.parse(JSON.stringify(exercises));

    try {
      await flushSave(newData);
      updatedCount++;
    } catch (e) {
      console.warn('Future update failed for', date, e);
    }
  }

  return updatedCount;
}

// ── Init ──
function initSchedule() {
  renderScheduleUI();

  // Hook into saveData
  const originalSaveData = window.saveData;
  if (originalSaveData) {
    window.saveData = function(data) {
      const result = originalSaveData(data);
      scheduleHandleSave(data);
      return result;
    };
  }
}

window.initSchedule = initSchedule;
window.scheduleApplyDay = scheduleApplyDay;
