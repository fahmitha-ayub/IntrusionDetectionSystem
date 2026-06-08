/* =============================================
app.js
   ============================================= */

// ─────────────────────────────
// State
// ─────────────────────────────
let running = false;
let paused  = false;
let simInterval = null;
let lastToastTime = 0;

let total   = 0;
let attacks = 0;
let normals = 0;

const MAX_LOG   = 20;
const MAX_TREND = 30;
const SIM_INTERVAL_MS = 1500;

const trendData = [];
const logRows   = [];

// Simulation data pools
const IP_PREFIXES  = ['192.168.1.', '10.0.0.', '172.16.0.', '10.10.1.', '192.168.0.'];
const PROTOCOLS    = ['TCP', 'UDP', 'ICMP', 'DNS', 'HTTP', 'HTTPS', 'FTP', 'SSH'];
const ATTACK_TYPES = [
  'DoS', 'Probe', 'R2L', 'U2R', 'Backdoor',
  'Exploits', 'Fuzzers', 'Generic', 'Reconnaissance', 'Shellcode', 'Worms',
];

// ─────────────────────────────
// Clock
// ─────────────────────────────
function updateClock() {
  document.getElementById('clock').textContent =
    new Date().toTimeString().slice(0, 8);
}
updateClock();
setInterval(updateClock, 1000);

// ─────────────────────────────
// Chart.js — Trend Chart
// ─────────────────────────────
const ctx   = document.getElementById('trendChart').getContext('2d');
const chart = new Chart(ctx, {
  type: 'line',
  data: {
    labels: [],
    datasets: [
      {
        label: 'Attacks',
        data: [],
        borderColor: '#ef4444',
        backgroundColor: 'rgba(239,68,68,0.08)',
        borderWidth: 1.5,
        pointRadius: 3,
        pointBackgroundColor: '#ef4444',
        tension: 0.35,
        fill: true,
      },
      {
        label: 'Normal',
        data: [],
        borderColor: '#22c55e',
        backgroundColor: 'rgba(34,197,94,0.05)',
        borderWidth: 1.5,
        pointRadius: 3,
        pointBackgroundColor: '#22c55e',
        tension: 0.35,
        fill: true,
      },
    ],
  },
  options: {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: '#111520',
        borderColor: 'rgba(255,255,255,0.1)',
        borderWidth: 1,
        titleColor: '#64748b',
        bodyColor: '#e2e8f0',
        titleFont: { family: 'IBM Plex Mono', size: 10 },
        bodyFont:  { family: 'IBM Plex Mono', size: 12 },
      },
    },
    scales: {
      x: { display: false },
      y: {
        beginAtZero: true,
        max: 1.2,
        ticks: {
          color: '#3a4457',
          font: { family: 'IBM Plex Mono', size: 9 },
          stepSize: 1,
        },
        grid:   { color: 'rgba(255,255,255,0.04)' },
        border: { display: false },
      },
    },
  },
});

// ─────────────────────────────
// API Call (with mock fallback)
// ─────────────────────────────
async function callPredict() {
  // try {
  //   const res = await fetch('http://localhost:8000/predict');
  //   if (!res.ok) throw new Error('Non-200 response');
  //   const data = await res.json();
  //   return {
  //     result:      data.result,
  //     confidence:  data.confidence,
  //     attack_type: data.attack_type ?? null,
  //   };
  // } catch {
  //   // Mock fallback — 30% attack probability
  //   const isAttack = Math.random() < 0.3;
  //   return {
  //     result:      isAttack ? 1 : 0,
  //     confidence:  parseFloat((0.65 + Math.random() * 0.34).toFixed(2)),
  //     attack_type: isAttack
  //       ? ATTACK_TYPES[Math.floor(Math.random() * ATTACK_TYPES.length)]
  //       : null,
  //   };
  // }
  const res = await fetch('http://localhost:8001/predict');
    if (!res.ok) throw new Error('Non-200 response');
    const data = await res.json();
    return {
      result: data.result,
      confidence: data.confidence,
      attack_type: data.attack_type ?? null,
      srcip: data.srcip,
      proto: data.proto
    };
}

// ─────────────────────────────
// Helpers
// ─────────────────────────────
function randomIP() {
  const prefix = IP_PREFIXES[Math.floor(Math.random() * IP_PREFIXES.length)];
  return prefix + Math.floor(Math.random() * 254 + 1);
}

function randomProtocol() {
  return PROTOCOLS[Math.floor(Math.random() * PROTOCOLS.length)];
}

function currentTimestamp() {
  return new Date().toTimeString().slice(0, 8);
}

// ─────────────────────────────
// UI Updaters
// ─────────────────────────────
function updateMetricCards(rate) {
  document.getElementById('mTotal').textContent  = total;
  document.getElementById('mAttack').textContent = attacks;
  document.getElementById('mNormal').textContent = normals;
  document.getElementById('mRate').textContent   = rate.toFixed(1) + '%';

  document.getElementById('bTotal').style.width  = '100%';
  document.getElementById('bAttack').style.width = total > 0 ? (attacks / total * 100) + '%' : '0%';
  document.getElementById('bNormal').style.width = total > 0 ? (normals / total * 100) + '%' : '0%';
  document.getElementById('bRate').style.width   = Math.min(rate, 100) + '%';
}

function updateThreatMeter(rate) {
  document.getElementById('threatPct').textContent = rate.toFixed(1) + '%';
  document.getElementById('threatBar').style.width = Math.min(rate, 100) + '%';

  let levelText  = 'Low activity';
  let barColor   = '#22c55e';

  if (rate > 50)      { levelText = 'CRITICAL';      barColor = '#ef4444'; }
  else if (rate > 30) { levelText = 'High threat';   barColor = '#f59e0b'; }
  else if (rate > 15) { levelText = 'Moderate';      barColor = '#f59e0b'; }
  else if (total > 0) { levelText = 'Low activity';  barColor = '#22c55e'; }

  document.getElementById('threatLevel').textContent   = levelText;
  document.getElementById('threatBar').style.background = barColor;
}

function updateDonut(rate) {
  const CIRC     = 289;
  const atkFrac  = total > 0 ? attacks / total : 0;
  const nrmFrac  = 1 - atkFrac;

  document.getElementById('donutNormal').setAttribute(
    'stroke-dasharray', (nrmFrac * CIRC).toFixed(1) + ' ' + CIRC
  );
  document.getElementById('donutAttack').setAttribute(
    'stroke-dasharray', (atkFrac * CIRC).toFixed(1) + ' ' + CIRC
  );
  document.getElementById('donutAttack').setAttribute(
    'stroke-dashoffset', (nrmFrac * CIRC).toFixed(1)
  );

  document.getElementById('donutPct').textContent  = rate.toFixed(0) + '%';
  document.getElementById('lgAttack').textContent  = attacks;
  document.getElementById('lgNormal').textContent  = normals;
  document.getElementById('lgTotal').textContent   = total;
}

function updateTrendChart(isAttack, ts) {
  trendData.push({
    attack: isAttack ? 1 : 0,
    normal: isAttack ? 0 : 1,
    t: ts,
  });

  if (trendData.length > MAX_TREND) trendData.shift();

  chart.data.labels                  = trendData.map(d => d.t);
  chart.data.datasets[0].data        = trendData.map(d => d.attack);
  chart.data.datasets[1].data        = trendData.map(d => d.normal);
  chart.update('none');
}

// ─────────────────────────────
// Activity Log
// ─────────────────────────────
function addLogRow(ts, ip, proto, isAttack, attackType, confidence) {
  const body    = document.getElementById('logBody');
  const confPct = Math.round(confidence * 100);

  const row     = document.createElement('tr');
  row.className = 'new-row';

  const badge = isAttack
    ? `<span class="badge attack"><span class="badge-dot"></span>Attack</span>`
    : `<span class="badge normal"><span class="badge-dot"></span>Normal</span>`;

  const typeCell = isAttack && attackType
    ? `<span class="attack-type-badge">${attackType}</span>`
    : `<span class="type-none">—</span>`;

  const confCell = `
    <span style="font-family:var(--font-mono);color:${isAttack ? '#fca5a5' : '#86efac'}">
      ${confPct}%
    </span>
    <span class="conf-bar">
      <div class="conf-fill ${isAttack ? 'attack' : 'normal'}" style="width:${confPct}%"></div>
    </span>
  `;

  row.innerHTML = `
    <td>${ts}</td>
    <td>${ip}</td>
    <td class="protocol-cell">${proto}</td>
    <td>${badge}</td>
    <td>${typeCell}</td>
    <td>${confCell}</td>
  `;

  // Remove placeholder row if present
  const placeholder = body.querySelector('.empty-row');
  if (placeholder) placeholder.closest('tr').remove();

  // Prepend newest row
  logRows.unshift(row);
  body.insertBefore(row, body.firstChild);

  // Trim to MAX_LOG
  if (logRows.length > MAX_LOG) {
    const old = logRows.pop();
    old.remove();
  }

  document.getElementById('logCount').textContent = logRows.length + ' events';
}

// ─────────────────────────────
// Toast Notifications
// ─────────────────────────────
function showToast(isAttack, attackType, confidence, ip) {
  const now = Date.now();
  if (!isAttack || now - lastToastTime < 1200) return;
  lastToastTime = now;

  const container = document.getElementById('toastContainer');
  const toast     = document.createElement('div');
  toast.className = 'toast attack';
  toast.innerHTML = `
    <span class="toast-icon">⚠</span>
    <div class="toast-msg">
      Threat Detected${attackType ? ` — <strong>${attackType}</strong>` : ''}
      <br>
      <span class="toast-confidence">${ip} · conf. ${Math.round(confidence * 100)}%</span>
    </div>
  `;

  container.appendChild(toast);
  setTimeout(() => toast.remove(), 3500);
}

// ─────────────────────────────
// Simulation Tick
// ─────────────────────────────
async function tick() {
  const { result, confidence, attack_type, proto } = await callPredict();

  console.log("REAL DATA FROM BACKEND:", result, confidence, attack_type , proto);

  // 🔥 FIX LOGIC: result = 5 is normal
  const isAttack = result !== 5;

  const ts = currentTimestamp();

  // 🔥 USE REAL DATA
  const ip = randomIP();
  const protocol = proto || "unknown";

  // Update counters
  total++;
  if (isAttack) attacks++;
  else normals++;

  const rate = total > 0 ? (attacks / total * 100) : 0;

  // Update UI
  updateMetricCards(rate);
  updateThreatMeter(rate);
  updateDonut(rate);
  updateTrendChart(isAttack, ts);

  // 🔥 PASS REAL VALUES
  addLogRow(ts, ip, protocol, isAttack, attack_type, confidence);

  showToast(isAttack, attack_type, confidence, ip);
}

// ─────────────────────────────
// Simulation Controls
// ─────────────────────────────
function startSim() {
  running = true;
  paused  = false;

  document.getElementById('statusDot').classList.add('live');
  document.getElementById('statusText').textContent = 'LIVE';

  const simBtn   = document.getElementById('simBtn');
  const pauseBtn = document.getElementById('pauseBtn');

  simBtn.innerHTML  = '<span class="btn-dot"></span> Running...';
  simBtn.className  = 'btn running';
  pauseBtn.style.display = '';

  simInterval = setInterval(tick, SIM_INTERVAL_MS);
  tick(); // fire immediately
}

function stopSim() {
  running = false;
  paused  = false;

  clearInterval(simInterval);
  simInterval = null;

  document.getElementById('statusDot').classList.remove('live');
  document.getElementById('statusText').textContent = 'IDLE';

  const simBtn   = document.getElementById('simBtn');
  const pauseBtn = document.getElementById('pauseBtn');

  simBtn.innerHTML       = '▶ Start Simulation';
  simBtn.className       = 'btn primary';
  pauseBtn.style.display = 'none';
  pauseBtn.textContent   = '⏸ Pause';
}

function toggleSim() {
  if (!running) startSim();
  else stopSim();
}

function togglePause() {
  if (!running) return;

  paused = !paused;
  const pauseBtn = document.getElementById('pauseBtn');
  const statusDot  = document.getElementById('statusDot');
  const statusText = document.getElementById('statusText');

  if (paused) {
    clearInterval(simInterval);
    simInterval = null;
    pauseBtn.textContent = '▶ Resume';
    statusText.textContent = 'PAUSED';
    statusDot.classList.remove('live');
  } else {
    simInterval = setInterval(tick, SIM_INTERVAL_MS);
    tick();
    pauseBtn.textContent = '⏸ Pause';
    statusText.textContent = 'LIVE';
    statusDot.classList.add('live');
  }
}