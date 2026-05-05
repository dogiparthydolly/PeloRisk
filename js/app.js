(function () {
  'use strict';

  // ── State ──────────────────────────────────────────────────────────────────
  let weights = { ...DEFAULT_WEIGHTS };
  let route = buildRoute(weights);
  let selectedIndex = null;
  let map, chartInstance;
  const layers = { segments: [], hotspotMarkers: [] };

  // ── Bootstrap ──────────────────────────────────────────────────────────────
  document.addEventListener('DOMContentLoaded', () => {
    initMap();
    initWeightControls();
    renderRoute();
    initChart();
    renderHotspots();
    renderStats();
  });

  // ── Map ────────────────────────────────────────────────────────────────────
  function initMap() {
    map = L.map('map', { zoomControl: true, attributionControl: true });
    map.fitBounds([[43.6, 6.78], [44.28, 7.38]]);

    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
      subdomains: 'abcd',
      maxZoom: 19,
    }).addTo(map);

    // Start marker
    L.circleMarker([route[0].lat, route[0].lng], {
      radius: 10, fillColor: '#10b981', color: '#fff', weight: 2, fillOpacity: 1,
    }).bindPopup('<strong>🟢 Start</strong><br>' + route[0].name).addTo(map);

    // Finish marker
    const last = route[route.length - 1];
    L.circleMarker([last.lat, last.lng], {
      radius: 10, fillColor: '#3b82f6', color: '#fff', weight: 2, fillOpacity: 1,
    }).bindPopup('<strong>🏁 Finish</strong><br>' + last.name).addTo(map);
  }

  function renderRoute() {
    layers.segments.forEach((l) => map.removeLayer(l));
    layers.hotspotMarkers.forEach((l) => map.removeLayer(l));
    layers.segments = [];
    layers.hotspotMarkers = [];

    // Coloured polyline per segment
    for (let i = 0; i < route.length - 1; i++) {
      const a = route[i];
      const b = route[i + 1];
      const avgRisk = Math.round((a.risk.total + b.risk.total) / 2);
      const { color } = getRiskLevel(avgRisk);

      const poly = L.polyline([[a.lat, a.lng], [b.lat, b.lng]], {
        color, weight: 7, opacity: 0.85, lineCap: 'round', lineJoin: 'round',
      });

      const idx = i; // capture
      poly.on('click', () => selectSegment(idx));
      poly.on('mouseover', () => showTooltip(a, avgRisk));
      poly.on('mouseout', hideTooltip);
      poly.addTo(map);
      layers.segments.push(poly);
    }

    // Top-5 hotspot circle markers
    const top5 = [...route]
      .map((wp, i) => ({ ...wp, idx: i }))
      .sort((a, b) => b.risk.total - a.risk.total)
      .slice(0, 5);

    top5.forEach((wp, rank) => {
      const { color, level } = getRiskLevel(wp.risk.total);
      const m = L.circleMarker([wp.lat, wp.lng], {
        radius: 11, fillColor: color, color: '#fff', weight: 2, fillOpacity: 0.95,
      });
      m.bindTooltip(
        `<strong>#${rank + 1} ${wp.name}</strong><br>Risk: ${wp.risk.total}/100 — ${level}`,
        { direction: 'top', className: 'risk-tooltip' }
      );
      m.on('click', () => selectSegment(wp.idx));
      m.addTo(map);
      layers.hotspotMarkers.push(m);
    });
  }

  function selectSegment(i) {
    selectedIndex = i;
    layers.segments.forEach((l, j) => {
      l.setStyle({ weight: j === i ? 12 : 7, opacity: j === i ? 1 : 0.55 });
    });
    showDetailPanel(route[i]);
    // Pulse the chart cursor
    if (chartInstance) {
      chartInstance.tooltip.setActiveElements([{ datasetIndex: 1, index: i }], { x: 0, y: 0 });
      chartInstance.update();
    }
  }

  function showTooltip(wp, score) {
    const el = document.getElementById('segment-tooltip');
    const { level, color } = getRiskLevel(score);
    el.innerHTML = `<strong style="color:${color}">${level} RISK (${score})</strong> &mdash; ${wp.name}`;
    el.classList.add('visible');
  }

  function hideTooltip() {
    document.getElementById('segment-tooltip').classList.remove('visible');
  }

  // ── Detail Panel ───────────────────────────────────────────────────────────
  function showDetailPanel(wp) {
    document.getElementById('detail-placeholder').style.display = 'none';
    const content = document.getElementById('detail-content');
    content.style.display = 'block';

    const { level, color } = getRiskLevel(wp.risk.total);

    const factors = Object.keys(FACTOR_META).map((key) => {
      const meta = FACTOR_META[key];
      const score = wp.risk[key];
      const { color: barColor } = getRiskLevel(score);
      return `
        <div class="risk-factor">
          <div class="risk-factor-header">
            <span class="risk-factor-name">${meta.icon} ${meta.label}</span>
            <span class="risk-factor-score" style="color:${barColor}">${score}</span>
          </div>
          <div class="risk-bar-bg">
            <div class="risk-bar-fill" style="width:${score}%;background:${barColor}"></div>
          </div>
        </div>`;
    }).join('');

    // Estimate gradient from neighbouring waypoints
    const idx = route.findIndex((r) => r.km === wp.km);
    const prev = route[Math.max(0, idx - 1)];
    const elevDiff = wp.elev - prev.elev;
    const kmDiff = Math.max(wp.km - prev.km, 0.1);
    const gradPct = ((elevDiff / (kmDiff * 10))).toFixed(1);

    content.innerHTML = `
      <div class="detail-header">
        <div class="detail-name">${wp.name}</div>
        <div class="detail-meta">Km ${wp.km} &middot; ${wp.elev} m altitude</div>
      </div>
      <div class="overall-risk">
        <div class="overall-risk-label">Overall Risk Score</div>
        <div class="overall-risk-score" style="color:${color}">${wp.risk.total}</div>
        <span class="overall-risk-badge" style="background:${color}22;color:${color};border:1px solid ${color}55">${level}</span>
      </div>
      <div class="risk-factors-title">Risk Factor Breakdown</div>
      ${factors}
      <div class="detail-terrain">
        <div class="terrain-title">Terrain Info</div>
        <div class="terrain-stats">
          <div class="terrain-stat">
            <div class="terrain-stat-value">${wp.elev} m</div>
            <div class="terrain-stat-label">Elevation</div>
          </div>
          <div class="terrain-stat">
            <div class="terrain-stat-value">${wp.km} km</div>
            <div class="terrain-stat-label">Distance</div>
          </div>
          <div class="terrain-stat">
            <div class="terrain-stat-value">${gradPct}%</div>
            <div class="terrain-stat-label">Avg Gradient</div>
          </div>
          <div class="terrain-stat">
            <div class="terrain-stat-value">${wp.risk.turns}</div>
            <div class="terrain-stat-label">Turn Score</div>
          </div>
        </div>
      </div>`;
  }

  // ── Elevation / Risk Chart ─────────────────────────────────────────────────
  function initChart() {
    const ctx = document.getElementById('elevation-chart').getContext('2d');

    chartInstance = new Chart(ctx, {
      type: 'line',
      data: buildChartData(),
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        animation: { duration: 300 },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#1e2a3d',
            borderColor: '#2a3a55',
            borderWidth: 1,
            titleColor: '#e0e8f5',
            bodyColor: '#8a9bb5',
            callbacks: {
              title: (items) => `Km ${route[items[0].dataIndex]?.km ?? items[0].label}`,
              label: (item) => {
                if (item.datasetIndex === 0) return ` Elevation: ${item.raw} m`;
                const { level } = getRiskLevel(item.raw);
                return ` Risk: ${item.raw}/100 (${level})`;
              },
            },
          },
        },
        scales: {
          x: {
            grid: { color: 'rgba(255,255,255,0.04)' },
            ticks: {
              color: '#5a6b85',
              maxTicksLimit: 12,
              callback: (_, i) => route[i] ? `${route[i].km}km` : '',
            },
            border: { color: 'transparent' },
          },
          'y-elev': {
            position: 'left',
            grid: { color: 'rgba(255,255,255,0.04)' },
            ticks: { color: '#5a6b85', callback: (v) => `${v}m` },
            border: { color: 'transparent' },
          },
          'y-risk': {
            position: 'right',
            min: 0,
            max: 100,
            grid: { display: false },
            ticks: { color: '#5a6b85' },
            border: { color: 'transparent' },
          },
        },
        onClick: (_, elements) => {
          if (elements.length > 0) selectSegment(elements[0].index);
        },
      },
    });
  }

  function buildChartData() {
    return {
      labels: route.map((wp) => `${wp.km}`),
      datasets: [
        {
          label: 'Elevation (m)',
          data: route.map((wp) => wp.elev),
          yAxisID: 'y-elev',
          fill: true,
          backgroundColor: 'rgba(99,179,237,0.12)',
          borderColor: 'rgba(99,179,237,0.55)',
          borderWidth: 2,
          tension: 0.4,
          pointRadius: 0,
        },
        {
          label: 'Risk Score',
          data: route.map((wp) => wp.risk.total),
          yAxisID: 'y-risk',
          fill: false,
          borderColor: '#ef4444',
          borderWidth: 2.5,
          tension: 0.3,
          pointRadius: 4,
          pointBackgroundColor: route.map((wp) => getRiskLevel(wp.risk.total).color),
          pointBorderColor: 'transparent',
        },
      ],
    };
  }

  function updateChart() {
    if (!chartInstance) return;
    chartInstance.data.datasets[1].data = route.map((wp) => wp.risk.total);
    chartInstance.data.datasets[1].pointBackgroundColor = route.map(
      (wp) => getRiskLevel(wp.risk.total).color
    );
    chartInstance.update('active');
  }

  // ── Hotspot List ───────────────────────────────────────────────────────────
  function renderHotspots() {
    const list = document.getElementById('hotspots-list');
    const ranks = ['🔴', '🟠', '🟡', '🟢', '🔵'];
    const top5 = [...route]
      .map((wp, i) => ({ ...wp, idx: i }))
      .sort((a, b) => b.risk.total - a.risk.total)
      .slice(0, 5);

    list.innerHTML = top5.map((wp, rank) => {
      const { color } = getRiskLevel(wp.risk.total);
      return `
        <div class="hotspot-item" data-idx="${wp.idx}">
          <span class="hotspot-rank">${ranks[rank]}</span>
          <div class="hotspot-info">
            <div class="hotspot-name">${wp.name}</div>
            <div class="hotspot-km">Km ${wp.km} &middot; ${wp.elev} m</div>
          </div>
          <span class="hotspot-score" style="color:${color}">${wp.risk.total}</span>
        </div>`;
    }).join('');

    list.querySelectorAll('.hotspot-item').forEach((el) => {
      el.addEventListener('click', () => {
        const idx = parseInt(el.dataset.idx, 10);
        selectSegment(idx);
        map.flyTo([route[idx].lat, route[idx].lng], 12, { duration: 1.2 });
      });
    });
  }

  // ── Stage Stats ────────────────────────────────────────────────────────────
  function renderStats() {
    const risks = route.map((wp) => wp.risk.total);
    const maxRisk = Math.max(...risks);
    const avgRisk = Math.round(risks.reduce((a, b) => a + b, 0) / risks.length);
    const critical = risks.filter((r) => r >= 75).length;
    const maxElev = Math.max(...route.map((wp) => wp.elev));
    const totalAscent = route.reduce((acc, wp, i) => {
      if (i === 0) return acc;
      const gain = wp.elev - route[i - 1].elev;
      return acc + (gain > 0 ? gain : 0);
    }, 0);

    document.getElementById('stats-grid').innerHTML = `
      <div class="stat-item">
        <div class="stat-value" style="color:#ef4444">${maxRisk}</div>
        <div class="stat-label">Peak Risk</div>
      </div>
      <div class="stat-item">
        <div class="stat-value" style="color:#f59e0b">${avgRisk}</div>
        <div class="stat-label">Avg Risk</div>
      </div>
      <div class="stat-item">
        <div class="stat-value" style="color:#ef4444">${critical}</div>
        <div class="stat-label">Critical Zones</div>
      </div>
      <div class="stat-item">
        <div class="stat-value" style="color:#60a5fa">${maxElev} m</div>
        <div class="stat-label">Max Elevation</div>
      </div>
      <div class="stat-item">
        <div class="stat-value" style="color:#34d399">${totalAscent.toLocaleString()} m</div>
        <div class="stat-label">Total Ascent</div>
      </div>
      <div class="stat-item">
        <div class="stat-value" style="color:#a78bfa">${STAGE.distance} km</div>
        <div class="stat-label">Stage Length</div>
      </div>`;
  }

  // ── Weight Controls ────────────────────────────────────────────────────────
  function initWeightControls() {
    const container = document.getElementById('weight-controls');
    container.innerHTML = Object.keys(DEFAULT_WEIGHTS).map((key) => {
      const meta = FACTOR_META[key];
      const pct = Math.round(DEFAULT_WEIGHTS[key] * 100);
      return `
        <div class="weight-control">
          <div class="weight-label">
            <span class="weight-name">
              <span class="weight-icon">${meta.icon}</span>
              ${meta.label}
            </span>
            <span class="weight-value" id="wv-${key}">${pct}%</span>
          </div>
          <input
            type="range" class="weight-slider" id="ws-${key}"
            min="0" max="50" step="1" value="${pct}"
            data-key="${key}"
          >
        </div>`;
    }).join('');

    container.querySelectorAll('.weight-slider').forEach((slider) => {
      slider.addEventListener('input', () => {
        const key = slider.dataset.key;
        const val = parseInt(slider.value, 10);
        document.getElementById(`wv-${key}`).textContent = `${val}%`;
        weights[key] = val / 100;
        route = buildRoute(weights);
        renderRoute();
        updateChart();
        renderHotspots();
        renderStats();
        if (selectedIndex !== null) showDetailPanel(route[selectedIndex]);
      });
    });
  }

})();
