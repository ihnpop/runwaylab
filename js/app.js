import {
  PRESETS,
  runSimulation,
  runMonteCarlo,
  applySurvivalLever,
  buildCashflowCsv,
  buildInvestorMemo,
} from './sim-engine.js';

const FIELDS = [
  'cash',
  'fixedBurn',
  'customers',
  'arpu',
  'cogsPerUser',
  'monthlyChurnPct',
  'momGrowthPct',
  'cac',
  'hireMonth',
  'hireMonthlyCost',
  'annualSharePct',
];

let activePresetId = 'ai_devtool';
let currentParams = { ...PRESETS[activePresetId] };
let baselineSim = null;
let leverApplied = null;

const fmtUsd = (n) => {
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(Math.round(n));
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  return `${sign}$${abs.toLocaleString('en-US')}`;
};

function syncInputsFromParams() {
  for (const key of FIELDS) {
    const el = document.getElementById(`in-${key}`);
    if (el) el.value = String(currentParams[key]);
  }
}

function readParamsFromInputs() {
  const next = { ...currentParams };
  for (const key of FIELDS) {
    const el = document.getElementById(`in-${key}`);
    if (el) next[key] = Number(el.value);
  }
  return next;
}

function renderFanChart(sim, mc) {
  const container = document.getElementById('fan-chart');
  const W = 760;
  const H = 310;
  const pad = { top: 22, right: 24, bottom: 34, left: 72 };
  const innerW = W - pad.left - pad.right;
  const innerH = H - pad.top - pad.bottom;

  const baseValues = sim.months.map((m) => m.cash);
  const allVals = [...baseValues, ...mc.p10, ...mc.p90, 0];
  let minY = Math.min(...allVals);
  let maxY = Math.max(...allVals);
  if (maxY - minY < 10000) {
    maxY += 10000;
    minY -= 10000;
  }
  const margin = (maxY - minY) * 0.08;
  minY -= margin;
  maxY += margin;

  const xOf = (m) => pad.left + (m / 24) * innerW;
  const yOf = (v) => pad.top + ((maxY - v) / (maxY - minY)) * innerH;

  const polyPoints = [
    ...mc.p90.map((v, i) => `${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`),
    ...mc.p10
      .slice()
      .reverse()
      .map((v, idx) => `${xOf(24 - idx).toFixed(1)},${yOf(v).toFixed(1)}`),
  ].join(' ');

  const pathOf = (arr) =>
    arr.map((v, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`).join(' ');

  const zeroY = yOf(0);
  const gridTicks = 4;
  let gridSvg = '';
  for (let i = 0; i <= gridTicks; i++) {
    const val = minY + ((maxY - minY) * i) / gridTicks;
    const y = yOf(val);
    gridSvg += `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" class="chart-grid"/>`;
    gridSvg += `<text x="${pad.left - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end" class="chart-axis">${fmtUsd(val)}</text>`;
  }

  let xAxisSvg = '';
  for (const m of [0, 6, 12, 18, 24]) {
    const x = xOf(m);
    xAxisSvg += `<text x="${x.toFixed(1)}" y="${H - 10}" text-anchor="middle" class="chart-axis">M${m}</text>`;
  }

  let profMarker = '';
  if (sim.profitableMonth !== null) {
    const pm = sim.profitableMonth;
    const px = xOf(pm);
    const py = yOf(baseValues[pm]);
    profMarker = `
      <circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="5.5" class="chart-prof-dot"/>
      <text x="${Math.min(px + 8, W - 125).toFixed(1)}" y="${Math.max(pad.top + 14, py - 10).toFixed(1)}" class="chart-prof-label">Profitable M${pm}</text>
    `;
  }

  let zeroMarker = '';
  if (sim.zeroCashMonth !== null) {
    const zx = xOf(sim.zeroCashMonth);
    zeroMarker = `
      <circle cx="${zx.toFixed(1)}" cy="${zeroY.toFixed(1)}" r="5.5" class="chart-dead-dot"/>
      <text x="${Math.min(zx + 8, W - 130).toFixed(1)}" y="${Math.max(pad.top + 14, zeroY - 10).toFixed(1)}" class="chart-dead-label">Zero Cash M${sim.zeroCashMonth}</text>
    `;
  }

  container.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" class="fan-svg" role="img" aria-label="24-month cash runway Monte Carlo fan chart">
      ${gridSvg}
      <line x1="${pad.left}" y1="${zeroY.toFixed(1)}" x2="${W - pad.right}" y2="${zeroY.toFixed(1)}" class="chart-zero-line"/>
      <polygon points="${polyPoints}" class="chart-band"/>
      <path d="${pathOf(mc.p50)}" class="chart-p50"/>
      <path d="${pathOf(baseValues)}" class="chart-base"/>
      ${profMarker}
      ${zeroMarker}
      ${xAxisSvg}
    </svg>
  `;
}

function renderLedger(sim) {
  const tbody = document.getElementById('ledger-tbody');
  const checkpoints = [0, 3, 6, 9, 12, 15, 18, 21, 24];
  tbody.innerHTML = checkpoints
    .map((mIdx) => {
      const row = sim.months[mIdx];
      const cfClass = row.netCashflow >= 0 ? 'pos' : 'neg';
      const cashClass = row.cash > 0 ? '' : 'neg';
      return `
        <tr>
          <td class="mono">Month ${row.month}</td>
          <td class="mono">${row.customers.toLocaleString()}</td>
          <td class="mono">${fmtUsd(row.mrr)}</td>
          <td class="mono">${fmtUsd(row.grossProfit)}</td>
          <td class="mono">${fmtUsd(row.totalOpex)}</td>
          <td class="mono ${cfClass}">${row.netCashflow >= 0 ? '+' : ''}${fmtUsd(row.netCashflow)}</td>
          <td class="mono ${cashClass}"><strong>${fmtUsd(row.cash)}</strong></td>
        </tr>
      `;
    })
    .join('');
}

function renderAll() {
  const sim = runSimulation(currentParams, 24);
  const mc = runMonteCarlo(currentParams, 500, 42, 24);

  const verdictPanel = document.getElementById('verdict-panel');
  verdictPanel.className = `verdict-panel tone-${sim.verdictTone}`;
  document.getElementById('verdict-badge').textContent = sim.verdict;
  document.getElementById('kpi-survival').textContent = `${mc.survivalProbPct}%`;
  document.getElementById('kpi-runway').textContent =
    sim.zeroCashMonth === null ? '24+ mo' : `${sim.zeroCashMonth} mo`;
  document.getElementById('kpi-prof').textContent =
    sim.profitableMonth !== null ? `Profitable M${sim.profitableMonth}` : 'No break-even ≤24m';
  document.getElementById('kpi-ltvcac').textContent = `${sim.ltvCacRatio}x`;
  document.getElementById('kpi-payback').textContent = `${sim.cacPaybackMonths} mo payback`;
  document.getElementById('kpi-arr12').textContent = fmtUsd(sim.arrMonth12);
  document.getElementById('kpi-arr24').textContent = `M24: ${fmtUsd(sim.arrMonth24)}`;

  document.getElementById('stat-margin').textContent = `${sim.grossMarginPct}%`;
  document.getElementById('stat-ltv').textContent = fmtUsd(sim.ltv);
  document.getElementById('stat-burn-mult').textContent =
    sim.burnMultiple > 0 ? `${sim.burnMultiple}x` : 'Cash-Gen';
  document.getElementById('stat-p10').textContent = fmtUsd(mc.p10[24]);
  document.getElementById('stat-p50').textContent = fmtUsd(mc.p50[24]);
  document.getElementById('stat-p90').textContent = fmtUsd(mc.p90[24]);

  const deltaBanner = document.getElementById('delta-banner');
  const resetBtn = document.getElementById('btn-reset');
  if (leverApplied && baselineSim) {
    deltaBanner.hidden = false;
    resetBtn.hidden = false;
    const beforeRunway =
      baselineSim.zeroCashMonth === null ? '24+ mo' : `${baselineSim.zeroCashMonth} mo`;
    const afterRunway = sim.zeroCashMonth === null ? '24+ mo' : `${sim.zeroCashMonth} mo`;
    document.getElementById('delta-text').textContent =
      `Runway shifted ${beforeRunway} → ${afterRunway}; Month-24 cash moved ${fmtUsd(baselineSim.endingCash24)} → ${fmtUsd(sim.endingCash24)}; LTV:CAC moved ${baselineSim.ltvCacRatio}x → ${sim.ltvCacRatio}x.`;
  } else {
    deltaBanner.hidden = true;
    resetBtn.hidden = true;
  }

  renderFanChart(sim, mc);
  renderLedger(sim);
  window.__runwayState = { sim, mc };
}

function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function init() {
  baselineSim = runSimulation(PRESETS[activePresetId], 24);
  syncInputsFromParams();
  renderAll();

  document.querySelectorAll('.preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      activePresetId = btn.dataset.preset;
      currentParams = { ...PRESETS[activePresetId] };
      baselineSim = runSimulation(currentParams, 24);
      leverApplied = null;
      document.querySelectorAll('.preset-btn').forEach((b) =>
        b.classList.toggle('active', b === btn)
      );
      syncInputsFromParams();
      renderAll();
    });
  });

  for (const key of FIELDS) {
    const el = document.getElementById(`in-${key}`);
    el?.addEventListener('input', () => {
      currentParams = readParamsFromInputs();
      renderAll();
    });
  }

  document.querySelectorAll('.lever-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!leverApplied) {
        baselineSim = runSimulation(currentParams, 24);
      }
      leverApplied = btn.dataset.lever;
      currentParams = applySurvivalLever(currentParams, leverApplied);
      syncInputsFromParams();
      renderAll();
    });
  });

  document.getElementById('btn-reset')?.addEventListener('click', () => {
    currentParams = { ...PRESETS[activePresetId] };
    baselineSim = runSimulation(currentParams, 24);
    leverApplied = null;
    syncInputsFromParams();
    renderAll();
  });

  document.getElementById('btn-export-csv')?.addEventListener('click', () => {
    const { sim } = window.__runwayState;
    downloadFile(`runwaylab-${activePresetId}.csv`, buildCashflowCsv(sim), 'text/csv;charset=utf-8');
  });

  document.getElementById('btn-export-memo')?.addEventListener('click', () => {
    const { sim, mc } = window.__runwayState;
    downloadFile(
      `runwaylab-memo-${activePresetId}.md`,
      buildInvestorMemo(sim, mc),
      'text/markdown;charset=utf-8'
    );
  });

  document.getElementById('btn-theme')?.addEventListener('click', () => {
    const cur = document.documentElement.getAttribute('data-theme') || 'light';
    document.documentElement.setAttribute('data-theme', cur === 'light' ? 'dark' : 'light');
  });
}

init();
