// SwimTracker (vanilla JS)
const timeDisplay = document.getElementById('timeDisplay');
const startBtn = document.getElementById('startBtn');
const lapBtn = document.getElementById('lapBtn');
const pauseBtn = document.getElementById('pauseBtn');
const resetBtn = document.getElementById('resetBtn');
const lapsList = document.getElementById('lapsList');
const lapCountEl = document.getElementById('lapCount');
const totalDistEl = document.getElementById('totalDist');
const unitLabel = document.getElementById('unitLabel');
const avgPaceEl = document.getElementById('avgPace');

const poolLengthInput = document.getElementById('poolLength');
const unitSelect = document.getElementById('unit');
const strokeSelect = document.getElementById('strokeSelect');

const manualLapBtn = document.getElementById('manualLapBtn');
const modal = document.getElementById('modal');
const modalAdd = document.getElementById('modalAdd');
const modalCancel = document.getElementById('modalCancel');
const manualTimeInput = document.getElementById('manualTime');
const manualStroke = document.getElementById('manualStroke');

const saveSessionBtn = document.getElementById('saveSessionBtn');
const historyList = document.getElementById('historyList');
const exportCsvBtn = document.getElementById('exportCsvBtn');
const clearHistoryBtn = document.getElementById('clearHistoryBtn');

const chartCanvas = document.getElementById('chart');
const chartCtx = chartCanvas.getContext('2d');

let startTs = null;
let running = false;
let pausedAt = 0;
let rafId = null;

let laps = []; // {timeMs, stroke, distance}
let history = JSON.parse(localStorage.getItem('swim_history') || '[]');

const HISTORY_KEY = 'swim_history';

// timer helpers
function formatTime(ms) {
  const total = Math.floor(ms / 10); // centiseconds
  const cs = total % 100;
  const s = Math.floor(total / 100) % 60;
  const m = Math.floor(total / 6000);
  return `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}.${String(cs).padStart(2,'0')}`;
}
function msToSeconds(ms){ return ms / 1000; }

// UI updates
function updateTime() {
  const now = Date.now();
  const elapsed = (now - startTs) + pausedAt;
  timeDisplay.textContent = formatTime(elapsed);
  rafId = requestAnimationFrame(updateTime);
}

function enableControls(state){
  lapBtn.disabled = !state;
  pauseBtn.disabled = !state;
}

// lap handling
function recordLap(timeMs, stroke, distance) {
  const lapNum = laps.length + 1;
  const lap = { lapNum, timeMs, stroke, distance };
  laps.push(lap);
  renderLaps();
  updateSummary();
}

function renderLaps(){
  lapsList.innerHTML = '';
  laps.forEach(l => {
    const li = document.createElement('li');
    li.innerHTML = `
      <div>
        <div><strong>Lap ${l.lapNum}</strong> — ${l.stroke}</div>
        <div class="lap-meta">${formatTime(l.timeMs)} • ${l.distance}${unitSelect.value}</div>
      </div>
      <div>
        <button class="del">Delete</button>
      </div>
    `;
    li.querySelector('.del').addEventListener('click', () => {
      laps = laps.filter(x => x !== l);
      // reindex
      laps.forEach((x,i)=> x.lapNum = i+1);
      renderLaps();
      updateSummary();
    });
    lapsList.appendChild(li);
  });
}

function updateSummary(){
  lapCountEl.textContent = laps.length;
  const totalDist = laps.reduce((s, l) => s + Number(l.distance || 0), 0);
  totalDistEl.textContent = totalDist.toFixed(1);
  unitLabel.textContent = unitSelect.value;

  const totalTimeMs = laps.reduce((s,l)=> s + Number(l.timeMs||0), 0);
  if(totalDist > 0){
    // pace per 100m or per 100yd (still labeled /100m for simplicity)
    const per100 = (totalTimeMs / 1000) / (totalDist / 100);
    const minutes = Math.floor(per100 / 60);
    const seconds = Math.round(per100 % 60);
    avgPaceEl.textContent = `${String(minutes).padStart(2,'0')}:${String(seconds).padStart(2,'0')}`;
  } else {
    avgPaceEl.textContent = '--:--';
  }
}

// actions
startBtn.addEventListener('click', () => {
  if(!running){
    startTs = Date.now();
    running = true;
    enableControls(true);
    startBtn.textContent = 'Running';
    rafId = requestAnimationFrame(updateTime);
  }
});

pauseBtn.addEventListener('click', () => {
  if(!running) return;
  running = false;
  cancelAnimationFrame(rafId);
  // compute elapsed into pausedAt
  pausedAt += Date.now() - startTs;
  startTs = null;
  startBtn.textContent = 'Start';
  enableControls(false);
});

resetBtn.addEventListener('click', () => {
  if(running){
    cancelAnimationFrame(rafId);
    running = false;
  }
  startTs = null;
  pausedAt = 0;
  timeDisplay.textContent = '00:00.00';
  startBtn.textContent = 'Start';
  laps = [];
  renderLaps();
  updateSummary();
  enableControls(false);
});

lapBtn.addEventListener('click', () => {
  // record lap time as time since last lap (or since start)
  const now = Date.now();
  const elapsed = (now - startTs) + pausedAt;
  // determine time since previous laps totalTime
  const previousMs = laps.reduce((s, l) => s + l.timeMs, 0);
  const lapMs = elapsed - previousMs;
  const distance = Number(poolLengthInput.value) || 25;
  const stroke = strokeSelect.value;
  recordLap(lapMs, stroke, distance);
});

startBtn.addEventListener('dblclick', () => {
  // double click to quickly record a lap while running
  if(running){
    lapBtn.click();
  }
});

// modal manual lap
manualLapBtn.addEventListener('click', () => {
  modal.classList.remove('hidden');
  manualTimeInput.value = '';
  manualTimeInput.focus();
});

modalCancel.addEventListener('click', () => modal.classList.add('hidden'));

modalAdd.addEventListener('click', () => {
  const txt = manualTimeInput.value.trim();
  // expect mm:ss.ss or m:ss or ss.ss
  const m = txt.match(/^(\d+):(\d{1,2})(?:\.(\d{1,2}))?$/);
  let ms = 0;
  if(m){
    const minutes = Number(m[1]);
    const seconds = Number(m[2]);
    const centi = Number(m[3] || 0);
    ms = (minutes * 60 + seconds) * 1000 + Math.round(centi * (m[3] && m[3].length===1 ? 100 : 10));
  } else {
    // try seconds
    const s = parseFloat(txt);
    if(!isNaN(s)) ms = Math.round(s * 1000);
    else { alert('Invalid time format'); return; }
  }
  const stroke = manualStroke.value;
  const distance = Number(poolLengthInput.value) || 25;
  recordLap(ms, stroke, distance);
  modal.classList.add('hidden');
});

// save session
saveSessionBtn.addEventListener('click', () => {
  if(laps.length === 0){ alert('No laps to save.'); return; }
  const totalDist = laps.reduce((s, l) => s + Number(l.distance || 0), 0);
  const totalTimeMs = laps.reduce((s, l) => s + Number(l.timeMs || 0), 0);
  const avgPacePer100 = totalDist>0 ? (totalTimeMs/1000)/(totalDist/100) : 0;
  const entry = {
    id: Date.now(),
    date: new Date().toISOString(),
    laps: laps.slice(),
    totalDist: Number(totalDist.toFixed(1)),
    totalTimeMs,
    avgPacePer100
  };
  history.unshift(entry);
  if(history.length > 200) history.pop();
  localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  renderHistory();
  // reset session
  resetBtn.click();
});

// history rendering
function renderHistory(){
  historyList.innerHTML = '';
  if(history.length === 0){
    historyList.innerHTML = '<li style="color:#556">No sessions yet</li>';
    drawChart();
    return;
  }
  history.forEach(h => {
    const li = document.createElement('li');
    li.className = 'history-item';
    const when = new Date(h.date).toLocaleString();
    const pace = (() => {
      const per100 = h.avgPacePer100;
      if(!per100 || per100===Infinity) return '--:--';
      const m = Math.floor(per100 / 60);
      const s = Math.round(per100 % 60);
      return `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
    })();
    li.innerHTML = `
      <div>
        <div><strong>${when}</strong></div>
        <div style="color:#556">${h.totalDist}${unitSelect.value} • ${formatTime(h.totalTimeMs)} • pace ${pace}/100</div>
      </div>
      <div style="display:flex;gap:8px;align-items:center">
        <button class="view">View</button>
        <button class="del" style="background:transparent;color:var(--danger);border:1px solid rgba(231,76,60,0.08)">Delete</button>
      </div>
    `;
    li.querySelector('.view').addEventListener('click', () => {
      // show details in an alert (simple)
      const lines = h.laps.map(l => `Lap ${l.lapNum}: ${formatTime(l.timeMs)} • ${l.distance}${unitSelect.value} • ${l.stroke}`);
      alert(`${new Date(h.date).toLocaleString()}\n\n${lines.join('\n')}\n\nTotal: ${h.totalDist}${unitSelect.value} • ${formatTime(h.totalTimeMs)} • Avg pace ${pace}/100`);
    });
    li.querySelector('.del').addEventListener('click', () => {
      if(!confirm('Delete this session?')) return;
      history = history.filter(x => x.id !== h.id);
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
      renderHistory();
    });
    historyList.appendChild(li);
  });
  drawChart();
}

// export CSV
exportCsvBtn.addEventListener('click', () => {
  if(history.length === 0){ alert('No history to export'); return; }
  let csv = 'date,total_distance,total_time_ms,avg_pace_per100,laps\n';
  history.forEach(h => {
    const lapStr = h.laps.map(l => `${l.lapNum}:${l.distance}:${l.stroke}:${l.timeMs}`).join('|');
    csv += `"${h.date}",${h.totalDist},${h.totalTimeMs},${h.avgPacePer100},"${lapStr}"\n`;
  });
  const blob = new Blob([csv], {type: 'text/csv;charset=utf-8;'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'swim_history.csv';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
});

// clear history
clearHistoryBtn.addEventListener('click', () => {
  if(!confirm('Clear all saved sessions?')) return;
  history = [];
  localStorage.removeItem(HISTORY_KEY);
  renderHistory();
});

// chart (simple bar chart for last 7 sessions)
function drawChart(){
  chartCtx.clearRect(0,0,chartCanvas.width,chartCanvas.height);
  const data = history.slice(0,7).map(h => h.totalDist).reverse(); // last 7, oldest left
  const labels = history.slice(0,7).map(h => new Date(h.date).toLocaleDateString()).reverse();
  const w = chartCanvas.width;
  const h = chartCanvas.height;
  const padding = 20;
  const barW = (w - padding*2) / Math.max(1, data.length) * 0.66;
  const max = Math.max(...data, 10);
  // axes
  chartCtx.fillStyle = '#eaf3ff';
  chartCtx.fillRect(0,0,w,h);
  chartCtx.fillStyle = '#0b69ff';
  data.forEach((val,i) => {
    const x = padding + i * ((w - padding*2) / Math.max(1, data.length)) + ((w - padding*2) / Math.max(1, data.length) - barW)/2;
    const barH = (val / max) * (h - 50);
    const y = h - padding - barH;
    chartCtx.fillStyle = '#0b69ff';
    chartCtx.fillRect(x, y, barW, barH);
    chartCtx.fillStyle = '#0b2b66';
    chartCtx.font = '11px sans-serif';
    chartCtx.fillText(String(val) + (unitSelect.value), x, y - 6);
    chartCtx.fillStyle = '#556';
    chartCtx.font = '10px sans-serif';
    chartCtx.fillText(labels[i] || '', x, h - 6);
  });
}

// init
function init(){
  // restore history
  history = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
  renderHistory();
  enableControls(false);
  // handlers to update chart when unit/pool changes (distance label only)
  unitSelect.addEventListener('change', () => {
    unitLabel.textContent = unitSelect.value;
    renderHistory();
  });
}
init();
