/* global Chart */

let caloriesChart = null;
let waterChart = null;
let historyCaloriesChart = null;
let historyVolumeChart = null;
let pendingHistoryData = null;

function getTickColor() {
  const theme = document.documentElement.getAttribute('data-theme');
  return theme === 'light' ? '#334155' : '#94a3b8';
}

function getGridColor() {
  const theme = document.documentElement.getAttribute('data-theme');
  return theme === 'light' ? '#e2e8f0' : 'rgba(148, 163, 184, 0.12)';
}

function initCharts() {
  const ctxCal = document.getElementById('calories-chart');
  const ctxWater = document.getElementById('water-chart');
  if (!ctxCal || !ctxWater) return;

  caloriesChart = new Chart(ctxCal, {
    type: 'bar',
    data: {
      labels: ['BMR', 'TDEE', 'Target'],
      datasets: [{
        label: 'Calories (kcal)',
        data: [0, 0, 0],
        backgroundColor: [
          'rgba(99, 102, 241, 0.7)',
          'rgba(6, 182, 212, 0.7)',
          'rgba(245, 158, 11, 0.7)'
        ],
        borderColor: [
          'rgba(129, 140, 248, 1)',
          'rgba(34, 211, 238, 1)',
          'rgba(251, 191, 36, 1)'
        ],
        borderWidth: 1,
        borderRadius: 6
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false }
      },
      scales: {
        y: {
          beginAtZero: true,
          ticks: { color: getTickColor() },
          grid: { color: getGridColor() }
        },
        x: {
          ticks: { color: getTickColor() },
          grid: { display: false }
        }
      }
    }
  });

  waterChart = new Chart(ctxWater, {
    type: 'doughnut',
    data: {
      labels: ['Intake', 'Remaining'],
      datasets: [{
        data: [0, 100],
        backgroundColor: [
          'rgba(6, 182, 212, 0.8)',
          'rgba(148, 163, 184, 0.15)'
        ],
        borderColor: [
          'rgba(34, 211, 238, 1)',
          'rgba(148, 163, 184, 0.25)'
        ],
        borderWidth: 1,
        hoverOffset: 4
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '65%',
      plugins: {
        legend: {
          position: 'bottom',
          labels: { color: getTickColor(), padding: 16 }
        }
      }
    }
  });
}

function updateCharts(data) {
  if (!caloriesChart || !waterChart) return;

  caloriesChart.data.datasets[0].data = [data.bmr, data.tdee, data.target];
  caloriesChart.options.scales.y.ticks.color = getTickColor();
  caloriesChart.options.scales.x.ticks.color = getTickColor();
  caloriesChart.options.scales.y.grid.color = getGridColor();
  caloriesChart.update();

  const remaining = Math.max(0, data.waterGoal - data.water);
  waterChart.data.datasets[0].data = [data.water, remaining];
  waterChart.options.plugins.legend.labels.color = getTickColor();
  waterChart.update();
}

function initHistoryCharts() {
  const ctxCal = document.getElementById('history-calories-chart');
  const ctxVol = document.getElementById('history-volume-chart');
  if (!ctxCal || !ctxVol) return;

  historyCaloriesChart = new Chart(ctxCal, {
    type: 'line',
    data: {
      labels: [],
      datasets: [
        {
          label: 'TDEE',
          data: [],
          borderColor: 'rgba(34, 211, 238, 1)',
          backgroundColor: 'rgba(6, 182, 212, 0.1)',
          fill: true,
          tension: 0.3,
          pointRadius: 4,
          pointBackgroundColor: 'rgba(34, 211, 238, 1)'
        },
        {
          label: 'Target',
          data: [],
          borderColor: 'rgba(251, 191, 36, 1)',
          backgroundColor: 'rgba(245, 158, 11, 0.1)',
          fill: true,
          tension: 0.3,
          pointRadius: 4,
          pointBackgroundColor: 'rgba(251, 191, 36, 1)'
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          labels: { color: getTickColor() }
        }
      },
      scales: {
        y: {
          beginAtZero: true,
          ticks: { color: getTickColor() },
          grid: { color: getGridColor() }
        },
        x: {
          ticks: { color: getTickColor() },
          grid: { display: false }
        }
      }
    }
  });

  historyVolumeChart = new Chart(ctxVol, {
    type: 'bar',
    data: {
      labels: [],
      datasets: [{
        label: 'Volume (kg)',
        data: [],
        backgroundColor: 'rgba(99, 102, 241, 0.6)',
        borderColor: 'rgba(129, 140, 248, 1)',
        borderWidth: 1,
        borderRadius: 6
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false }
      },
      scales: {
        y: {
          beginAtZero: true,
          ticks: { color: getTickColor() },
          grid: { color: getGridColor() }
        },
        x: {
          ticks: { color: getTickColor() },
          grid: { display: false }
        }
      }
    }
  });

  if (pendingHistoryData) {
    updateHistoryCharts(pendingHistoryData);
    pendingHistoryData = null;
  }
}

function updateHistoryCharts(days) {
  if (!historyCaloriesChart || !historyVolumeChart) {
    pendingHistoryData = days;
    return;
  }

  const labels = days.map(d => {
    const date = new Date(d.date + 'T00:00:00');
    return date.toLocaleDateString('en-US', { weekday: 'short' });
  });

  const tdeeData = days.map(d => {
    const p = d.profile || {};
    if (!p.weight || !p.height || !p.age) return { tdee: 0, target: 0 };
    let bmr = (10 * p.weight) + (6.25 * p.height) - (5 * p.age);
    if (p.gender === 'male') bmr += 5;
    else bmr -= 161;
    const tdee = bmr * (p.activity || 1.2);
    let target = tdee;
    if (p.goal === 'lose') target -= 500;
    if (p.goal === 'gain') target += 300;
    return { tdee: Math.round(tdee), target: Math.round(target) };
  });

  const volumeData = days.map(d => {
    return (d.exercises || []).reduce((sum, ex) => {
      return sum + ((ex.sets || 0) * (ex.reps || 0) * (ex.weight_kg || 0));
    }, 0);
  });

  historyCaloriesChart.data.labels = labels;
  historyCaloriesChart.data.datasets[0].data = tdeeData.map(d => d.tdee);
  historyCaloriesChart.data.datasets[1].data = tdeeData.map(d => d.target);
  historyCaloriesChart.options.scales.y.ticks.color = getTickColor();
  historyCaloriesChart.options.scales.x.ticks.color = getTickColor();
  historyCaloriesChart.options.scales.y.grid.color = getGridColor();
  historyCaloriesChart.options.plugins.legend.labels.color = getTickColor();
  historyCaloriesChart.update();

  historyVolumeChart.data.labels = labels;
  historyVolumeChart.data.datasets[0].data = volumeData.map(v => Math.round(v));
  historyVolumeChart.options.scales.y.ticks.color = getTickColor();
  historyVolumeChart.options.scales.x.ticks.color = getTickColor();
  historyVolumeChart.options.scales.y.grid.color = getGridColor();
  historyVolumeChart.update();
}

window.updateCharts = updateCharts;
window.updateHistoryCharts = updateHistoryCharts;

window.addEventListener('DOMContentLoaded', () => {
  initCharts();
  initHistoryCharts();
  if (typeof updateDashboard === 'function') {
    updateDashboard();
  }
});
