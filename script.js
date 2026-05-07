/* ============================================================
   Executive Market Overview Dashboard — script.js
   ============================================================ */

'use strict';

// ── State ────────────────────────────────────────────────────
let appData = null;
let charts = {};
let mediaRecorder = null;
let recordedChunks = [];
let isRecording = false;
let currentTheme = 'dark';
let searchQuery = '';
let filterSector = 'all';

// ── Theme-aware color helpers ────────────────────────────────
function themeColors() {
  const dark = currentTheme === 'dark';
  return {
    gridLine:  dark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)',
    tickColor: dark ? '#475569' : '#64748b',
    legendColor: dark ? '#94a3b8' : '#475569',
    tooltipBg: dark ? '#0f1629' : '#ffffff',
    tooltipBorder: dark ? 'rgba(99,102,241,0.4)' : 'rgba(99,102,241,0.3)',
    tooltipText: dark ? '#f1f5f9' : '#0f172a',
  };
}

// Shared Chart.js defaults rebuilt on every theme switch
function applyChartDefaults() {
  const tc = themeColors();
  Chart.defaults.color = tc.legendColor;
  Chart.defaults.borderColor = tc.gridLine;
  Chart.defaults.plugins.tooltip.backgroundColor = tc.tooltipBg;
  Chart.defaults.plugins.tooltip.borderColor = tc.tooltipBorder;
  Chart.defaults.plugins.tooltip.borderWidth = 1;
  Chart.defaults.plugins.tooltip.titleColor = tc.tooltipText;
  Chart.defaults.plugins.tooltip.bodyColor = tc.legendColor;
  Chart.defaults.plugins.tooltip.padding = 10;
  Chart.defaults.plugins.tooltip.cornerRadius = 8;
}

// ── Boot ─────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  loadData();
  bindUI();
});

async function loadData() {
  applyChartDefaults();
  try {
    const res = await fetch('data.json');
    appData = await res.json();
    await simulateLoading();
    renderAll();
  } catch (e) {
    showToast('Failed to load data.json — using fallback', 'error');
    console.error(e);
  }
}

function simulateLoading() {
  return new Promise(resolve => setTimeout(resolve, 1200));
}

function renderAll() {
  document.getElementById('skeletonLoader').style.display = 'none';
  const content = document.getElementById('dashContent');
  content.style.display = 'flex';

  document.getElementById('navTitle').textContent = appData.meta.title;
  document.getElementById('navSubtitle').innerHTML =
    `${appData.meta.subtitle} &nbsp;<span class="live-dot"></span>&nbsp; Live`;

  const updated = new Date();
  document.getElementById('lastUpdatedBadge').textContent =
    'Updated ' + updated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  renderKPIs();
  renderSectorDonut();
  renderHealthBars();
  renderTrendChart();
  renderTopChart();
  renderBottomChart();
  renderHeatmap();
  renderSectorReturnChart();
  renderCompaniesTable();
}

// ── KPI Cards ────────────────────────────────────────────────
function renderKPIs() {
  const icons = { market_cap: '💹', volume: '📊', pe_ratio: '📐', volatility: '⚡', yield: '🏦', dxy: '💵' };
  const grid = document.getElementById('kpiGrid');
  grid.innerHTML = '';

  appData.kpis.forEach((kpi, i) => {
    const card = document.createElement('div');
    card.className = `card kpi-card fade-in fade-in-delay-${Math.min(i + 1, 5)}`;
    const sign = kpi.change >= 0 ? '+' : '';
    const dir = kpi.change >= 0 ? 'up' : 'down';
    const arrow = kpi.change >= 0 ? '▲' : '▼';

    card.innerHTML = `
      <div class="kpi-header">
        <span class="kpi-label">${kpi.label}</span>
        <span class="kpi-icon">${icons[kpi.id] || '📌'}</span>
      </div>
      <div class="kpi-value">${kpi.value}<span class="unit">${kpi.unit}</span></div>
      <div class="kpi-footer">
        <span class="kpi-change ${dir}">${arrow} ${sign}${kpi.change}%</span>
        <canvas class="kpi-sparkline" id="spark_${kpi.id}"></canvas>
      </div>`;
    grid.appendChild(card);

    // Draw sparkline after DOM insert
    requestAnimationFrame(() => drawSparkline(`spark_${kpi.id}`, kpi.sparkline, kpi.trend));
  });
}

function drawSparkline(canvasId, data, trend) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const color = trend === 'up' ? '#10b981' : '#ef4444';
  const w = canvas.offsetWidth || 80;
  const h = canvas.offsetHeight || 28;
  canvas.width = w * 2; canvas.height = h * 2;
  ctx.scale(2, 2);

  const min = Math.min(...data), max = Math.max(...data);
  const range = max - min || 1;
  const pts = data.map((v, i) => ({
    x: (i / (data.length - 1)) * w,
    y: h - ((v - min) / range) * (h - 4) - 2
  }));

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, color + '40');
  grad.addColorStop(1, color + '00');

  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  pts.slice(1).forEach(p => ctx.lineTo(p.x, p.y));
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.lineTo(pts[pts.length - 1].x, h);
  ctx.lineTo(pts[0].x, h);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();
}

// ── Sector Donut ─────────────────────────────────────────────
function renderSectorDonut() {
  const ctx = document.getElementById('sectorDonut').getContext('2d');
  if (charts.sectorDonut) charts.sectorDonut.destroy();
  const tc = themeColors();

  // Apply sector-specific colors that work in both themes
  const sectorColors = appData.sectors.map(s => s.color);

  charts.sectorDonut = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: appData.sectors.map(s => s.name),
      datasets: [{
        data: appData.sectors.map(s => s.weight),
        backgroundColor: sectorColors,
        borderColor: currentTheme === 'dark' ? '#0f1629' : '#e8edf8',
        borderWidth: 2,
        hoverOffset: 10
      }]
    },
    options: {
      responsive: true,
      cutout: '68%',
      plugins: {
        legend: {
          position: 'right',
          labels: {
            color: tc.legendColor,
            font: { size: 10, family: 'Inter' },
            boxWidth: 10, padding: 8,
            generateLabels: chart => {
              const data = chart.data;
              return data.labels.map((label, i) => ({
                text: label,
                fillStyle: data.datasets[0].backgroundColor[i],
                strokeStyle: data.datasets[0].backgroundColor[i],
                lineWidth: 0,
                hidden: false,
                index: i
              }));
            }
          }
        },
        tooltip: {
          callbacks: {
            label: ctx => ` ${ctx.label}: ${ctx.parsed}%`,
            afterLabel: ctx => {
              const sector = appData.sectors[ctx.dataIndex];
              return ` Return: ${sector.return > 0 ? '+' : ''}${sector.return}%`;
            }
          }
        }
      },
      animation: { animateRotate: true, duration: 900 }
    }
  });
}

// ── Health / Analyst Bars ────────────────────────────────────
function renderHealthBars() {
  const container = document.getElementById('healthBars');
  const total = appData.healthDistribution.reduce((s, d) => s + d.count, 0);
  container.innerHTML = '';

  appData.healthDistribution.forEach(item => {
    const pct = ((item.count / total) * 100).toFixed(1);
    container.innerHTML += `
      <div class="progress-bar-wrap">
        <span class="progress-label">${item.label}</span>
        <div class="progress-track">
          <div class="progress-fill" style="width:0%;background:${item.color}" data-target="${pct}"></div>
        </div>
        <span class="progress-value">${item.count}</span>
      </div>`;
  });

  // Animate bars
  requestAnimationFrame(() => {
    container.querySelectorAll('.progress-fill').forEach(el => {
      el.style.width = el.dataset.target + '%';
    });
  });
}

// ── Trend Line Chart ─────────────────────────────────────────
function renderTrendChart() {
  const ctx = document.getElementById('trendChart').getContext('2d');
  if (charts.trend) charts.trend.destroy();
  const td = appData.trendData;
  const tc = themeColors();

  charts.trend = new Chart(ctx, {
    type: 'line',
    data: {
      labels: td.labels,
      datasets: td.datasets.map(ds => ({
        label: ds.label,
        data: ds.data,
        borderColor: ds.color,
        backgroundColor: ds.color + '18',
        borderWidth: 2,
        pointRadius: 0,
        pointHoverRadius: 4,
        fill: false,
        tension: 0.4
      }))
    },
    options: {
      responsive: true,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          labels: { color: tc.legendColor, font: { size: 10, family: 'Inter' }, boxWidth: 12, padding: 10 }
        }
      },
      scales: {
        x: {
          grid: { color: tc.gridLine },
          ticks: { color: tc.tickColor, font: { size: 10 } }
        },
        y: {
          grid: { color: tc.gridLine },
          ticks: { color: tc.tickColor, font: { size: 10 }, callback: v => v.toFixed(0) }
        }
      },
      animation: { duration: 800 }
    }
  });
}

// ── Top Companies Chart ──────────────────────────────────────
function renderTopChart() {
  const ctx = document.getElementById('topChart').getContext('2d');
  if (charts.top) charts.top.destroy();
  const tc = themeColors();
  const companies = getFilteredCompanies().filter(c => c.return > 0).sort((a, b) => b.return - a.return).slice(0, 7);

  charts.top = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: companies.map(c => c.ticker),
      datasets: [{
        data: companies.map(c => c.return),
        backgroundColor: '#10b981cc',
        borderColor: '#10b981',
        borderWidth: 1,
        borderRadius: 4
      }]
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: ctx => ` +${ctx.raw}% — ${companies[ctx.dataIndex]?.name}`
          }
        }
      },
      scales: {
        x: {
          grid: { color: tc.gridLine },
          ticks: { color: tc.tickColor, font: { size: 10 }, callback: v => v + '%' }
        },
        y: {
          grid: { display: false },
          ticks: { color: tc.legendColor, font: { size: 11, weight: '600', family: 'monospace' } }
        }
      },
      animation: { duration: 700 }
    }
  });
}

// ── Bottom Companies Chart ───────────────────────────────────
function renderBottomChart() {
  const ctx = document.getElementById('bottomChart').getContext('2d');
  if (charts.bottom) charts.bottom.destroy();
  const tc = themeColors();
  const companies = getFilteredCompanies().filter(c => c.return < 0).sort((a, b) => a.return - b.return).slice(0, 7);

  charts.bottom = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: companies.map(c => c.ticker),
      datasets: [{
        data: companies.map(c => c.return),
        backgroundColor: '#ef4444cc',
        borderColor: '#ef4444',
        borderWidth: 1,
        borderRadius: 4
      }]
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: ctx => ` ${ctx.raw}% — ${companies[ctx.dataIndex]?.name}`
          }
        }
      },
      scales: {
        x: {
          grid: { color: tc.gridLine },
          ticks: { color: tc.tickColor, font: { size: 10 }, callback: v => v + '%' }
        },
        y: {
          grid: { display: false },
          ticks: { color: tc.legendColor, font: { size: 11, weight: '600', family: 'monospace' } }
        }
      },
      animation: { duration: 700 }
    }
  });
}

// ── Sector Return Chart ──────────────────────────────────────
function renderSectorReturnChart() {
  const ctx = document.getElementById('sectorReturnChart').getContext('2d');
  if (charts.sectorReturn) charts.sectorReturn.destroy();
  const tc = themeColors();
  const sectors = [...appData.sectors].sort((a, b) => b.return - a.return);

  charts.sectorReturn = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: sectors.map(s => s.name.replace('Consumer Disc.', 'Cons. Disc').replace('Comm. Services', 'Comm.')),
      datasets: [{
        data: sectors.map(s => s.return),
        backgroundColor: sectors.map(s => s.return >= 0 ? '#10b981cc' : '#ef4444cc'),
        borderColor: sectors.map(s => s.return >= 0 ? '#10b981' : '#ef4444'),
        borderWidth: 1,
        borderRadius: 4
      }]
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      plugins: { legend: { display: false } },
      scales: {
        x: {
          grid: { color: tc.gridLine },
          ticks: { color: tc.tickColor, font: { size: 9 }, callback: v => v + '%' }
        },
        y: {
          grid: { display: false },
          ticks: { color: tc.legendColor, font: { size: 9 } }
        }
      },
      animation: { duration: 700 }
    }
  });
}

// ── Heatmap ──────────────────────────────────────────────────
function renderHeatmap() {
  const container = document.getElementById('heatmapContainer');
  const hm = appData.heatmap;
  const allVals = hm.data.flat();
  const maxAbs = Math.max(...allVals.map(Math.abs));

  let html = `<div style="display:flex;gap:4px;margin-bottom:6px;padding-left:36px">`;
  hm.cols.forEach(c => { html += `<div class="heatmap-label">${c}</div>`; });
  html += `</div>`;

  hm.rows.forEach((row, ri) => {
    html += `<div class="heatmap-row">`;
    html += `<div class="heatmap-row-label">${row}</div>`;
    hm.data[ri].forEach((val, ci) => {
      const intensity = Math.abs(val) / maxAbs;
      const bg = val >= 0
        ? `rgba(16,185,129,${0.15 + intensity * 0.7})`
        : `rgba(239,68,68,${0.15 + intensity * 0.7})`;
      const textColor = intensity > 0.5 ? '#fff' : (val >= 0 ? '#10b981' : '#ef4444');
      html += `<div class="heatmap-cell" style="flex:1;background:${bg};color:${textColor}"
        data-val="${val}" data-row="${row}" data-col="${hm.cols[ci]}"
        onmouseenter="showTooltip(event,'${hm.cols[ci]} ${row}: ${val > 0 ? '+' : ''}${val}%')"
        onmouseleave="hideTooltip()">${val > 0 ? '+' : ''}${val}</div>`;
    });
    html += `</div>`;
  });

  container.innerHTML = html;
}

// ── Companies Table ──────────────────────────────────────────
function renderCompaniesTable() {
  const all = getAllCompanies();
  const filtered = all.filter(c => {
    const matchSearch = !searchQuery ||
      c.ticker.toLowerCase().includes(searchQuery) ||
      c.name.toLowerCase().includes(searchQuery) ||
      c.sector.toLowerCase().includes(searchQuery);
    const matchSector = filterSector === 'all' || c.sector === filterSector;
    return matchSearch && matchSector;
  });

  document.getElementById('tableSubtitle').textContent =
    `Showing ${filtered.length} of ${all.length} companies`;

  const tbody = document.getElementById('companiesTableBody');
  tbody.innerHTML = filtered.map(c => {
    const retClass = c.return >= 0 ? 'return-positive' : 'return-negative';
    const retSign = c.return >= 0 ? '+' : '';
    const signal = c.return > 15 ? '🟢 Strong Buy' : c.return > 5 ? '🔵 Buy' : c.return > -5 ? '🟡 Hold' : c.return > -15 ? '🟠 Sell' : '🔴 Strong Sell';
    return `<tr>
      <td><span class="ticker-badge">${c.ticker}</span></td>
      <td>${c.name}</td>
      <td style="color:var(--text-muted)">${c.sector}</td>
      <td class="${retClass}">${retSign}${c.return}%</td>
      <td style="color:var(--text-muted)">$${c.marketCap}T</td>
      <td style="font-size:11px">${signal}</td>
    </tr>`;
  }).join('');
}

function getAllCompanies() {
  return [...(appData.topCompanies || []), ...(appData.bottomCompanies || [])];
}

function getFilteredCompanies() {
  return getAllCompanies().filter(c =>
    filterSector === 'all' || c.sector === filterSector
  );
}

// ── Tooltip ──────────────────────────────────────────────────
function showTooltip(e, text) {
  const t = document.getElementById('tooltip');
  t.textContent = text;
  t.classList.add('visible');
  moveTooltip(e);
}
function moveTooltip(e) {
  const t = document.getElementById('tooltip');
  t.style.left = (e.clientX + 12) + 'px';
  t.style.top = (e.clientY - 30) + 'px';
}
function hideTooltip() {
  document.getElementById('tooltip').classList.remove('visible');
}

// ── Toast ────────────────────────────────────────────────────
function showToast(msg, type = 'info', duration = 3000) {
  const icons = { success: '✅', error: '❌', info: 'ℹ️' };
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<span>${icons[type]}</span><span>${msg}</span>`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.classList.add('removing');
    setTimeout(() => toast.remove(), 300);
  }, duration);
}

// ── Theme Toggle ─────────────────────────────────────────────
function toggleTheme() {
  currentTheme = currentTheme === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', currentTheme);
  if (appData) {
    applyChartDefaults();
    // Rebuild every chart so colors, grids, ticks all update
    renderSectorDonut();
    renderHealthBars();
    renderTrendChart();
    renderTopChart();
    renderBottomChart();
    renderSectorReturnChart();
    renderHeatmap();
  }
  showToast(`Switched to ${currentTheme} theme`, 'info', 1500);
}

// ── Sidebar Toggle ───────────────────────────────────────────
function toggleSidebar() {
  const sidebar = document.getElementById('sidebar');
  const main = document.getElementById('mainContent');
  const isMobile = window.innerWidth <= 600;
  if (isMobile) {
    sidebar.classList.toggle('mobile-open');
  } else {
    sidebar.classList.toggle('collapsed');
    main.classList.toggle('expanded');
  }
}

// ── Snapshot (PNG) — native canvas composite approach ────────
async function takeSnapshot() {
  showToast('Preparing snapshot…', 'info', 4000);

  try {
    const bgColor  = currentTheme === 'dark' ? '#0a0e1a' : '#f0f4ff';
    const cardColor = currentTheme === 'dark' ? '#111827' : '#ffffff';
    const textColor = currentTheme === 'dark' ? '#f1f5f9' : '#0f172a';
    const mutedColor = currentTheme === 'dark' ? '#94a3b8' : '#475569';
    const borderColor = currentTheme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';

    // ── Layout constants ──────────────────────────────────
    const W = 1600, PAD = 24, GAP = 16;
    const CARD_R = 12;

    // Measure total height needed
    const KPI_H = 110, CHART_H = 280, TABLE_ROW = 32, TABLE_HEAD = 36;
    const allCompanies = getAllCompanies();
    const tableH = TABLE_HEAD + allCompanies.length * TABLE_ROW + 60;

    const TOTAL_H = PAD                          // top pad
      + 60                                       // header bar
      + GAP + KPI_H                              // KPI row
      + GAP + CHART_H                            // row1: donut/health/trend
      + GAP + CHART_H                            // row2: top/bottom
      + GAP + CHART_H                            // row3: heatmap/sector
      + GAP + tableH                             // table
      + PAD;                                     // bottom pad

    const canvas = document.createElement('canvas');
    canvas.width  = W;
    canvas.height = TOTAL_H;
    const ctx = canvas.getContext('2d');

    // ── Helpers ───────────────────────────────────────────
    function roundRect(x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    }

    function card(x, y, w, h) {
      roundRect(x, y, w, h, CARD_R);
      ctx.fillStyle = cardColor;
      ctx.fill();
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    function label(text, x, y, size, color, align = 'left', weight = '500') {
      ctx.font = `${weight} ${size}px Inter, sans-serif`;
      ctx.fillStyle = color;
      ctx.textAlign = align;
      ctx.fillText(text, x, y);
    }

    // ── Background ────────────────────────────────────────
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, W, TOTAL_H);

    // ── Header bar ────────────────────────────────────────
    ctx.fillStyle = currentTheme === 'dark' ? '#0f1629' : '#e8edf8';
    ctx.fillRect(0, 0, W, 60);
    label('Executive Market Overview', PAD, 36, 18, textColor, 'left', '700');
    label(appData.meta.subtitle, PAD, 52, 11, mutedColor, 'left', '400');
    const now = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
    label(now, W - PAD, 36, 12, mutedColor, 'right', '400');

    let curY = 60 + GAP;

    // ── KPI Cards ─────────────────────────────────────────
    const kpiCount = appData.kpis.length;
    const kpiW = Math.floor((W - PAD * 2 - GAP * (kpiCount - 1)) / kpiCount);
    appData.kpis.forEach((kpi, i) => {
      const x = PAD + i * (kpiW + GAP);
      card(x, curY, kpiW, KPI_H);
      label(kpi.label.toUpperCase(), x + 14, curY + 22, 9, mutedColor, 'left', '500');
      label(`${kpi.value}${kpi.unit}`, x + 14, curY + 58, 22, textColor, 'left', '700');
      const chgColor = kpi.change >= 0 ? '#10b981' : '#ef4444';
      const arrow = kpi.change >= 0 ? '▲' : '▼';
      label(`${arrow} ${kpi.change >= 0 ? '+' : ''}${kpi.change}%`, x + 14, curY + 82, 11, chgColor, 'left', '600');

      // Sparkline
      const spData = kpi.sparkline;
      const spX = x + kpiW - 90, spY = curY + 60, spW = 76, spH = 28;
      const spMin = Math.min(...spData), spMax = Math.max(...spData);
      const spRange = spMax - spMin || 1;
      const pts = spData.map((v, j) => ({
        x: spX + (j / (spData.length - 1)) * spW,
        y: spY + spH - ((v - spMin) / spRange) * spH
      }));
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      pts.slice(1).forEach(p => ctx.lineTo(p.x, p.y));
      ctx.strokeStyle = chgColor;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });

    curY += KPI_H + GAP;

    // ── Row 1: copy Chart.js canvases ─────────────────────
    const row1W = Math.floor((W - PAD * 2 - GAP * 2) / 3);

    // Donut card
    card(PAD, curY, row1W, CHART_H);
    label('Sector Allocation', PAD + 14, curY + 22, 12, textColor, 'left', '600');
    const donutCanvas = document.getElementById('sectorDonut');
    if (donutCanvas) ctx.drawImage(donutCanvas, PAD + 8, curY + 30, row1W - 16, CHART_H - 40);

    // Health bars card
    const hx = PAD + row1W + GAP;
    card(hx, curY, row1W, CHART_H);
    label('Analyst Ratings', hx + 14, curY + 22, 12, textColor, 'left', '600');
    const total = appData.healthDistribution.reduce((s, d) => s + d.count, 0);
    appData.healthDistribution.forEach((item, i) => {
      const by = curY + 50 + i * 44;
      label(item.label, hx + 14, by + 12, 11, mutedColor, 'left', '400');
      const barW = row1W - 100;
      ctx.fillStyle = currentTheme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
      roundRect(hx + 14, by + 18, barW, 8, 4); ctx.fill();
      const fill = (item.count / total) * barW;
      ctx.fillStyle = item.color;
      roundRect(hx + 14, by + 18, fill, 8, 4); ctx.fill();
      label(String(item.count), hx + 14 + barW + 8, by + 26, 10, mutedColor, 'left', '400');
    });

    // Trend card
    const tx = PAD + (row1W + GAP) * 2;
    card(tx, curY, row1W, CHART_H);
    label('Index Performance', tx + 14, curY + 22, 12, textColor, 'left', '600');
    const trendCanvas = document.getElementById('trendChart');
    if (trendCanvas) ctx.drawImage(trendCanvas, tx + 8, curY + 30, row1W - 16, CHART_H - 40);

    curY += CHART_H + GAP;

    // ── Row 2: Top / Bottom ───────────────────────────────
    const row2W = Math.floor((W - PAD * 2 - GAP) / 2);

    card(PAD, curY, row2W, CHART_H);
    label('🏆 Top Performers', PAD + 14, curY + 22, 12, textColor, 'left', '600');
    const topCanvas = document.getElementById('topChart');
    if (topCanvas) ctx.drawImage(topCanvas, PAD + 8, curY + 30, row2W - 16, CHART_H - 40);

    const bx = PAD + row2W + GAP;
    card(bx, curY, row2W, CHART_H);
    label('📉 Underperformers', bx + 14, curY + 22, 12, textColor, 'left', '600');
    const botCanvas = document.getElementById('bottomChart');
    if (botCanvas) ctx.drawImage(botCanvas, bx + 8, curY + 30, row2W - 16, CHART_H - 40);

    curY += CHART_H + GAP;

    // ── Row 3: Heatmap text + Sector returns ──────────────
    const hmW = Math.floor((W - PAD * 2 - GAP) * 2 / 3);
    const srW = W - PAD * 2 - GAP - hmW;

    card(PAD, curY, hmW, CHART_H);
    label('Market Heatmap', PAD + 14, curY + 22, 12, textColor, 'left', '600');
    // Draw heatmap cells
    const hm = appData.heatmap;
    const allVals = hm.data.flat();
    const maxAbs = Math.max(...allVals.map(Math.abs));
    const cellW = Math.floor((hmW - 60) / hm.cols.length);
    const cellH = Math.floor((CHART_H - 60) / hm.rows.length);
    hm.rows.forEach((row, ri) => {
      label(row, PAD + 14, curY + 50 + ri * cellH + cellH / 2 + 4, 9, mutedColor, 'left', '400');
      hm.data[ri].forEach((val, ci) => {
        const cx = PAD + 46 + ci * cellW;
        const cy = curY + 36 + ri * cellH;
        const intensity = Math.abs(val) / maxAbs;
        if (val >= 0) {
          ctx.fillStyle = `rgba(16,185,129,${0.15 + intensity * 0.7})`;
        } else {
          ctx.fillStyle = `rgba(239,68,68,${0.15 + intensity * 0.7})`;
        }
        roundRect(cx, cy, cellW - 3, cellH - 3, 3); ctx.fill();
        const vStr = (val > 0 ? '+' : '') + val;
        label(vStr, cx + (cellW - 3) / 2, cy + cellH / 2 + 3, 8, intensity > 0.5 ? '#fff' : (val >= 0 ? '#10b981' : '#ef4444'), 'center', '600');
      });
    });

    const srx = PAD + hmW + GAP;
    card(srx, curY, srW, CHART_H);
    label('Sector Returns', srx + 14, curY + 22, 12, textColor, 'left', '600');
    const srCanvas = document.getElementById('sectorReturnChart');
    if (srCanvas) ctx.drawImage(srCanvas, srx + 8, curY + 30, srW - 16, CHART_H - 40);

    curY += CHART_H + GAP;

    // ── Companies Table ───────────────────────────────────
    card(PAD, curY, W - PAD * 2, tableH);
    label('Companies Overview', PAD + 14, curY + 26, 13, textColor, 'left', '600');

    const cols = ['Ticker', 'Company', 'Sector', 'YTD Return', 'Mkt Cap', 'Signal'];
    const colX = [PAD + 14, PAD + 110, PAD + 320, PAD + 530, PAD + 680, PAD + 800];
    const tblY = curY + TABLE_HEAD;

    // Header
    ctx.fillStyle = currentTheme === 'dark' ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.04)';
    ctx.fillRect(PAD, tblY, W - PAD * 2, TABLE_HEAD);
    cols.forEach((c, i) => label(c.toUpperCase(), colX[i], tblY + 22, 9, mutedColor, 'left', '500'));

    // Rows
    allCompanies.forEach((c, i) => {
      const ry = tblY + TABLE_HEAD + i * TABLE_ROW;
      if (i % 2 === 0) {
        ctx.fillStyle = currentTheme === 'dark' ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.02)';
        ctx.fillRect(PAD, ry, W - PAD * 2, TABLE_ROW);
      }
      const retColor = c.return >= 0 ? '#10b981' : '#ef4444';
      const signal = c.return > 15 ? 'Strong Buy' : c.return > 5 ? 'Buy' : c.return > -5 ? 'Hold' : c.return > -15 ? 'Sell' : 'Strong Sell';
      const sigColor = c.return > 5 ? '#10b981' : c.return > -5 ? '#f59e0b' : '#ef4444';
      label(c.ticker,  colX[0], ry + 21, 11, '#6366f1', 'left', '700');
      label(c.name,    colX[1], ry + 21, 11, textColor, 'left', '400');
      label(c.sector,  colX[2], ry + 21, 10, mutedColor, 'left', '400');
      label(`${c.return >= 0 ? '+' : ''}${c.return}%`, colX[3], ry + 21, 11, retColor, 'left', '600');
      label(`$${c.marketCap}T`, colX[4], ry + 21, 10, mutedColor, 'left', '400');
      label(signal,    colX[5], ry + 21, 10, sigColor, 'left', '500');
    });

    // ── Download ──────────────────────────────────────────
    const link = document.createElement('a');
    link.download = `market-overview-${new Date().toISOString().slice(0, 10)}.png`;
    link.href = canvas.toDataURL('image/png');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Snapshot saved!', 'success');

  } catch (e) {
    showToast('Snapshot failed: ' + e.message, 'error');
    console.error('Snapshot error:', e);
  }
}

// ── PDF Export ───────────────────────────────────────────────
async function exportPDF() {
  showToast('Generating PDF…', 'info', 4000);

  const dashboard = document.getElementById('dashboard');
  const bgColor = currentTheme === 'dark' ? '#0a0e1a' : '#f0f4ff';
  const cardBg   = currentTheme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.9)';

  const overrides = [];
  dashboard.querySelectorAll('.card').forEach(el => {
    const orig = { bf: el.style.backdropFilter, wbf: el.style.webkitBackdropFilter, bg: el.style.background, transform: el.style.transform };
    overrides.push({ el, orig });
    el.style.backdropFilter = 'none';
    el.style.webkitBackdropFilter = 'none';
    el.style.transform = 'none';
    el.style.background = cardBg;
  });
  const hideEls = document.querySelectorAll('.toast-container, .custom-tooltip, .modal-overlay');
  hideEls.forEach(el => { overrides.push({ el, orig: { display: el.style.display } }); el.style.display = 'none'; });

  const restore = () => {
    dashboard.classList.remove('capturing');
    overrides.forEach(({ el, orig }) => {
      if (orig.bf        !== undefined) el.style.backdropFilter = orig.bf;
      if (orig.wbf       !== undefined) el.style.webkitBackdropFilter = orig.wbf;
      if (orig.bg        !== undefined) el.style.background = orig.bg;
      if (orig.transform !== undefined) el.style.transform = orig.transform;
      if (orig.display   !== undefined) el.style.display = orig.display;
    });
  };
  dashboard.classList.add('capturing');

  try {
    const { jsPDF } = window.jspdf;
    const canvas = await html2canvas(dashboard, {
      backgroundColor: bgColor,
      scale: 1.5,
      useCORS: true,
      allowTaint: true,
      foreignObjectRendering: false,
      logging: false,
      scrollX: -window.scrollX,
      scrollY: -window.scrollY,
      x: 0, y: 0,
      width: dashboard.scrollWidth,
      height: dashboard.scrollHeight,
      onclone: (clonedDoc) => {
        clonedDoc.documentElement.setAttribute('data-theme', currentTheme);
        const s = clonedDoc.getElementById('skeletonLoader');
        if (s) s.style.display = 'none';
        const c = clonedDoc.getElementById('dashContent');
        if (c) { c.style.display = 'flex'; c.style.opacity = '1'; }
        clonedDoc.querySelectorAll('.card').forEach(el => {
          el.style.backdropFilter = 'none';
          el.style.webkitBackdropFilter = 'none';
          el.style.background = cardBg;
          el.style.transform = 'none';
        });
      }
    });

    restore();

    const imgData = canvas.toDataURL('image/jpeg', 0.92);
    const pdfW = canvas.width / 1.5;
    const pdfH = canvas.height / 1.5;
    const pdf = new jsPDF({ orientation: pdfW > pdfH ? 'landscape' : 'portrait', unit: 'px', format: [pdfW, pdfH] });
    pdf.addImage(imgData, 'JPEG', 0, 0, pdfW, pdfH);
    pdf.save(`market-report-${new Date().toISOString().slice(0, 10)}.pdf`);
    showToast('PDF exported!', 'success');
  } catch (e) {
    restore();
    showToast('PDF export failed: ' + e.message, 'error');
    console.error('PDF error:', e);
  }
}

// ── CSV Export ───────────────────────────────────────────────
function exportCSV(data, filename) {
  const companies = data || getAllCompanies();
  const rows = [['Ticker', 'Name', 'Sector', 'YTD Return (%)', 'Market Cap ($T)']];
  companies.forEach(c => rows.push([c.ticker, c.name, c.sector, c.return, c.marketCap]));
  const csv = rows.map(r => r.map(v => `"${v}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename || `market-data-${Date.now()}.csv`;
  link.click();
  showToast('CSV exported!', 'success');
}

// ── Per-card download helpers ─────────────────────────────────

// Download any Chart.js <canvas> directly — always works, no html2canvas needed
function downloadChart(canvasId, filename) {
  const src = document.getElementById(canvasId);
  if (!src) { showToast('Chart not found', 'error'); return; }

  const bg = currentTheme === 'dark' ? '#0f1629' : '#ffffff';
  const out = document.createElement('canvas');
  out.width  = src.width;
  out.height = src.height;
  const ctx = out.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(src, 0, 0);

  const link = document.createElement('a');
  link.download = `${filename}-${new Date().toISOString().slice(0,10)}.png`;
  link.href = out.toDataURL('image/png');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  showToast(`${filename}.png saved!`, 'success', 2000);
}

// Download the heatmap — redrawn onto a canvas from raw data
function downloadHeatmap() {
  if (!appData) return;
  const hm = appData.heatmap;
  const allVals = hm.data.flat();
  const maxAbs = Math.max(...allVals.map(Math.abs));

  const CELL_W = 72, CELL_H = 40, PAD = 4, LABEL_W = 36, HEADER_H = 28;
  const W = LABEL_W + hm.cols.length * (CELL_W + PAD) + PAD;
  const H = HEADER_H + hm.rows.length * (CELL_H + PAD) + PAD;

  const canvas = document.createElement('canvas');
  canvas.width = W * 2; canvas.height = H * 2;
  const ctx = canvas.getContext('2d');
  ctx.scale(2, 2);

  // Background
  ctx.fillStyle = currentTheme === 'dark' ? '#0f1629' : '#f0f4ff';
  ctx.fillRect(0, 0, W, H);

  // Column headers
  ctx.font = '500 9px Inter, sans-serif';
  ctx.fillStyle = currentTheme === 'dark' ? '#475569' : '#64748b';
  ctx.textAlign = 'center';
  hm.cols.forEach((col, ci) => {
    ctx.fillText(col, LABEL_W + ci * (CELL_W + PAD) + CELL_W / 2, 18);
  });

  // Rows
  hm.rows.forEach((row, ri) => {
    // Row label
    ctx.font = '400 9px Inter, sans-serif';
    ctx.fillStyle = currentTheme === 'dark' ? '#475569' : '#64748b';
    ctx.textAlign = 'left';
    ctx.fillText(row, 2, HEADER_H + ri * (CELL_H + PAD) + CELL_H / 2 + 4);

    hm.data[ri].forEach((val, ci) => {
      const x = LABEL_W + ci * (CELL_W + PAD);
      const y = HEADER_H + ri * (CELL_H + PAD);
      const intensity = Math.abs(val) / maxAbs;

      // Cell background
      ctx.fillStyle = val >= 0
        ? `rgba(16,185,129,${0.15 + intensity * 0.7})`
        : `rgba(239,68,68,${0.15 + intensity * 0.7})`;
      ctx.beginPath();
      ctx.roundRect(x, y, CELL_W, CELL_H, 4);
      ctx.fill();

      // Value text
      const vStr = (val > 0 ? '+' : '') + val;
      ctx.font = '600 10px Inter, sans-serif';
      ctx.fillStyle = intensity > 0.5 ? '#ffffff' : (val >= 0 ? '#10b981' : '#ef4444');
      ctx.textAlign = 'center';
      ctx.fillText(vStr, x + CELL_W / 2, y + CELL_H / 2 + 4);
    });
  });

  const link = document.createElement('a');
  link.download = `market-heatmap-${new Date().toISOString().slice(0,10)}.png`;
  link.href = canvas.toDataURL('image/png');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  showToast('Heatmap saved!', 'success', 2000);
}

// Download the companies table as a PNG — drawn manually onto canvas
function downloadTableImage() {
  if (!appData) return;
  const companies = getAllCompanies();
  const bg     = currentTheme === 'dark' ? '#0f1629' : '#ffffff';
  const cardBg = currentTheme === 'dark' ? '#111827' : '#f8faff';
  const text   = currentTheme === 'dark' ? '#f1f5f9' : '#0f172a';
  const muted  = currentTheme === 'dark' ? '#94a3b8' : '#475569';
  const border = currentTheme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
  const altRow = currentTheme === 'dark' ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.02)';

  const COLS = ['Ticker', 'Company', 'Sector', 'YTD Return', 'Mkt Cap', 'Signal'];
  const COL_X = [16, 100, 300, 490, 630, 760];
  const COL_W = [84, 200, 190, 140, 130, 200];
  const ROW_H = 34, HEAD_H = 40, PAD = 16, TOP = 56;
  const W = COL_X[COL_X.length - 1] + COL_W[COL_W.length - 1] + PAD;
  const H = TOP + HEAD_H + companies.length * ROW_H + PAD;

  const canvas = document.createElement('canvas');
  canvas.width = W * 2; canvas.height = H * 2;
  const ctx = canvas.getContext('2d');
  ctx.scale(2, 2);

  // Background
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Card background
  ctx.fillStyle = cardBg;
  ctx.beginPath();
  ctx.roundRect(PAD / 2, PAD / 2, W - PAD, H - PAD, 12);
  ctx.fill();

  // Title
  ctx.font = '600 13px Inter, sans-serif';
  ctx.fillStyle = text;
  ctx.textAlign = 'left';
  ctx.fillText('Companies Overview', PAD, 36);

  // Header row
  ctx.fillStyle = currentTheme === 'dark' ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.04)';
  ctx.fillRect(PAD / 2, TOP, W - PAD, HEAD_H);
  ctx.font = '500 9px Inter, sans-serif';
  ctx.fillStyle = muted;
  COLS.forEach((col, i) => {
    ctx.fillText(col.toUpperCase(), COL_X[i], TOP + 26);
  });

  // Divider
  ctx.strokeStyle = border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(PAD / 2, TOP + HEAD_H);
  ctx.lineTo(W - PAD / 2, TOP + HEAD_H);
  ctx.stroke();

  // Data rows
  companies.forEach((c, i) => {
    const ry = TOP + HEAD_H + i * ROW_H;
    if (i % 2 === 0) {
      ctx.fillStyle = altRow;
      ctx.fillRect(PAD / 2, ry, W - PAD, ROW_H);
    }
    const retColor = c.return >= 0 ? '#10b981' : '#ef4444';
    const signal   = c.return > 15 ? 'Strong Buy' : c.return > 5 ? 'Buy' : c.return > -5 ? 'Hold' : c.return > -15 ? 'Sell' : 'Strong Sell';
    const sigColor = c.return > 5 ? '#10b981' : c.return > -5 ? '#f59e0b' : '#ef4444';
    const ty = ry + ROW_H / 2 + 4;

    ctx.font = '700 11px monospace';
    ctx.fillStyle = '#6366f1';
    ctx.fillText(c.ticker, COL_X[0], ty);

    ctx.font = '400 11px Inter, sans-serif';
    ctx.fillStyle = text;
    ctx.fillText(c.name.length > 22 ? c.name.slice(0, 22) + '…' : c.name, COL_X[1], ty);

    ctx.fillStyle = muted;
    ctx.fillText(c.sector, COL_X[2], ty);

    ctx.font = '600 11px Inter, sans-serif';
    ctx.fillStyle = retColor;
    ctx.fillText(`${c.return >= 0 ? '+' : ''}${c.return}%`, COL_X[3], ty);

    ctx.font = '400 11px Inter, sans-serif';
    ctx.fillStyle = muted;
    ctx.fillText(`$${c.marketCap}T`, COL_X[4], ty);

    ctx.font = '500 10px Inter, sans-serif';
    ctx.fillStyle = sigColor;
    ctx.fillText(signal, COL_X[5], ty);

    // Row divider
    ctx.strokeStyle = border;
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(PAD / 2, ry + ROW_H);
    ctx.lineTo(W - PAD / 2, ry + ROW_H);
    ctx.stroke();
  });

  const link = document.createElement('a');
  link.download = `companies-table-${new Date().toISOString().slice(0,10)}.png`;
  link.href = canvas.toDataURL('image/png');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  showToast('Table image saved!', 'success', 2000);
}

// ── Screen Record ────────────────────────────────────────────
function getSupportedMimeType() {
  const types = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
    'video/mp4',
    ''  // browser default
  ];
  for (const type of types) {
    if (!type || MediaRecorder.isTypeSupported(type)) return type;
  }
  return '';
}

async function toggleRecording() {
  if (isRecording) {
    stopRecording();
  } else {
    await startRecording();
  }
}

async function startRecording() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
    showToast('Screen recording not supported in this browser', 'error');
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: { ideal: 30, max: 60 }, displaySurface: 'browser' },
      audio: false
    });

    recordedChunks = [];
    const mimeType = getSupportedMimeType();
    const options = mimeType ? { mimeType } : {};

    try {
      mediaRecorder = new MediaRecorder(stream, options);
    } catch {
      mediaRecorder = new MediaRecorder(stream); // fallback: no options
    }

    mediaRecorder.ondataavailable = e => {
      if (e.data && e.data.size > 0) recordedChunks.push(e.data);
    };

    mediaRecorder.onstop = () => {
      // Small delay to ensure all chunks are flushed
      setTimeout(saveRecording, 100);
    };

    mediaRecorder.start(200); // collect every 200ms
    isRecording = true;
    document.getElementById('recordingBadge').classList.add('active');
    document.getElementById('btnRecord').textContent = '⏹';
    showToast('Recording started — click ⏹ to stop', 'info', 3000);

    // Auto-stop when user ends share via browser UI
    stream.getVideoTracks()[0].addEventListener('ended', () => {
      if (isRecording) stopRecording();
    });
  } catch (e) {
    if (e.name === 'NotAllowedError') {
      showToast('Permission denied — allow screen share to record', 'error');
    } else {
      showToast('Recording failed: ' + e.message, 'error');
    }
    console.error(e);
  }
}

function stopRecording() {
  if (!mediaRecorder || !isRecording) return;
  isRecording = false;
  document.getElementById('recordingBadge').classList.remove('active');
  document.getElementById('btnRecord').textContent = '⏺';
  // Stop all tracks first, then stop recorder
  if (mediaRecorder.stream) {
    mediaRecorder.stream.getTracks().forEach(t => t.stop());
  }
  if (mediaRecorder.state !== 'inactive') {
    mediaRecorder.stop();
  }
}

function saveRecording() {
  if (!recordedChunks.length) {
    showToast('No recording data captured', 'error');
    return;
  }
  const mimeType = mediaRecorder?.mimeType || 'video/webm';
  const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
  const blob = new Blob(recordedChunks, { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `dashboard-recording-${new Date().toISOString().slice(0,10)}.${ext}`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  showToast(`Recording saved (${(blob.size / 1024 / 1024).toFixed(1)} MB)`, 'success');
  recordedChunks = [];
}

// ── File Upload / Import ─────────────────────────────────────
function openUploadModal() {
  document.getElementById('uploadModal').classList.add('open');
}
function closeUploadModal() {
  document.getElementById('uploadModal').classList.remove('open');
  document.getElementById('uploadStatus').textContent = '';
}

function handleFileUpload(file) {
  if (!file) return;
  const status = document.getElementById('uploadStatus');
  status.textContent = `Processing ${file.name}…`;

  const ext = file.name.split('.').pop().toLowerCase();

  if (ext === 'csv') {
    const reader = new FileReader();
    reader.onload = e => parseCSVData(e.target.result);
    reader.readAsText(file);
  } else if (ext === 'xlsx' || ext === 'xls') {
    const reader = new FileReader();
    reader.onload = e => {
      try {
        const wb = XLSX.read(e.target.result, { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const json = XLSX.utils.sheet_to_json(ws);
        ingestCompanyData(json);
      } catch (err) {
        status.textContent = '❌ Failed to parse Excel: ' + err.message;
      }
    };
    reader.readAsArrayBuffer(file);
  } else {
    status.textContent = '❌ Unsupported file type. Use .csv, .xlsx, or .xls';
  }
}

function parseCSVData(text) {
  const lines = text.trim().split('\n');
  const headers = lines[0].split(',').map(h => h.replace(/"/g, '').trim().toLowerCase());
  const rows = lines.slice(1).map(line => {
    const vals = line.split(',').map(v => v.replace(/"/g, '').trim());
    const obj = {};
    headers.forEach((h, i) => { obj[h] = vals[i]; });
    return obj;
  });
  ingestCompanyData(rows);
}

function ingestCompanyData(rows) {
  const status = document.getElementById('uploadStatus');
  try {
    const mapped = rows.map(r => ({
      ticker: (r.ticker || r.symbol || '').toUpperCase(),
      name: r.name || r.company || r.ticker || '',
      sector: r.sector || 'Unknown',
      return: parseFloat(r.return || r.ytd || r.ytd_return || 0),
      marketCap: parseFloat(r.marketcap || r.market_cap || r.cap || 0)
    })).filter(r => r.ticker);

    if (!mapped.length) { status.textContent = '❌ No valid rows found. Check column names.'; return; }

    appData.topCompanies = mapped.filter(c => c.return >= 0).sort((a, b) => b.return - a.return);
    appData.bottomCompanies = mapped.filter(c => c.return < 0).sort((a, b) => a.return - b.return);

    renderTopChart();
    renderBottomChart();
    renderCompaniesTable();
    closeUploadModal();
    showToast(`Imported ${mapped.length} companies successfully`, 'success');
  } catch (e) {
    status.textContent = '❌ Parse error: ' + e.message;
  }
}

// ── Search & Filter ──────────────────────────────────────────
function handleSearch(query) {
  searchQuery = query.toLowerCase().trim();
  renderCompaniesTable();
  if (searchQuery) {
    renderTopChart();
    renderBottomChart();
  }
}

function handleSectorFilter(sector) {
  filterSector = sector;
  // Sync the navbar dropdown if it differs
  const dropdown = document.getElementById('filterSector');
  if (dropdown && dropdown.value !== sector) dropdown.value = sector;
  renderTopChart();
  renderBottomChart();
  renderCompaniesTable();
}

// ── Nav Items ────────────────────────────────────────────────
function handleNavClick(section) {
  document.querySelectorAll('.nav-item[data-section]').forEach(el => el.classList.remove('active'));
  document.querySelector(`.nav-item[data-section="${section}"]`)?.classList.add('active');

  const sectionMap = {
    overview: 'kpiSection',
    markets: 'row1',
    sectors: 'row1',
    companies: 'companiesTable',
    heatmap: 'row3',
    trends: 'row1'
  };
  const target = document.getElementById(sectionMap[section]);
  if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ── Bind UI Events ───────────────────────────────────────────
function bindUI() {
  // Sidebar toggle
  document.getElementById('sidebarToggle').addEventListener('click', toggleSidebar);

  // Theme
  document.getElementById('themeToggle').addEventListener('click', toggleTheme);

  // Action buttons
  document.getElementById('btnSnapshot').addEventListener('click', takeSnapshot);
  document.getElementById('btnRecord').addEventListener('click', toggleRecording);
  document.getElementById('btnPDF').addEventListener('click', exportPDF);
  document.getElementById('btnCSV').addEventListener('click', () => exportCSV());
  document.getElementById('btnUpload').addEventListener('click', openUploadModal);
  document.getElementById('btnExportTableCSV').addEventListener('click', () => exportCSV());

  // Nav sidebar
  document.getElementById('navUpload').addEventListener('click', openUploadModal);
  document.getElementById('navExport').addEventListener('click', () => exportCSV());
  document.querySelectorAll('.nav-item[data-section]').forEach(el => {
    el.addEventListener('click', () => handleNavClick(el.dataset.section));
  });

  // Search
  document.getElementById('searchInput').addEventListener('input', e => handleSearch(e.target.value));

  // Filters
  document.getElementById('filterSector').addEventListener('change', e => handleSectorFilter(e.target.value));
  document.getElementById('filterPeriod').addEventListener('change', () => {
    showToast('Period filter applied (demo)', 'info', 1500);
  });

  // Upload modal
  document.getElementById('closeUploadModal').addEventListener('click', closeUploadModal);
  document.getElementById('uploadModal').addEventListener('click', e => {
    if (e.target === document.getElementById('uploadModal')) closeUploadModal();
  });

  // Upload zone
  const zone = document.getElementById('uploadZone');
  const fileInput = document.getElementById('fileInput');

  zone.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', e => handleFileUpload(e.target.files[0]));

  zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('drag-over'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('drag-over'));
  zone.addEventListener('drop', e => {
    e.preventDefault();
    zone.classList.remove('drag-over');
    handleFileUpload(e.dataTransfer.files[0]);
  });

  // Keyboard shortcut: Escape closes modal
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeUploadModal();
  });

  // Tooltip follow mouse
  document.addEventListener('mousemove', moveTooltip);

  // Auto-refresh KPI badge every minute
  setInterval(() => {
    const badge = document.getElementById('lastUpdatedBadge');
    if (badge) badge.textContent = 'Updated ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }, 60000);
}
