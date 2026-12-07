// World map
const map = L.map("map", { preferCanvas: true }).setView([20, 0], 2);
L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 18,
  attribution: "&copy; OpenStreetMap contributors",
}).addTo(map);

// Color for each AQI category
const CATEGORY_COLORS = {
  "Good": "#00e400",
  "Moderate": "#ffff00",
  "Unhealthy for Sensitive Groups": "#ff7e00",
  "Unhealthy": "#ff0000",
  "Very Unhealthy": "#8f3f97",
  "Hazardous": "#7e0023",
};

const POLLUTANT_LABELS = {
  pm25: "PM2.5",
  pm10: "PM10",
  no2: "NO₂",
  ozone: "Ozone (O₃)",
  co: "CO",
};

const POLLUTANT_COLORS = {
  pm25: "#ef4444",
  pm10: "#f59e0b",
  no2: "#8b5cf6",
  ozone: "#06b6d4",
  co: "#64748b",
};

let activeCityId = null;
let activeCityMeta = null;
let trendChart = null;
let lastTrendResponse = null;
let trendRequestSeq = 0;


fetch("/api/categories/population")
  .then((res) => res.json())
  .then((body) => {
    const list = document.getElementById("population-list");
    list.innerHTML = body.data
      .map((r) => `<li>${r.category}: ${r.people.toLocaleString()}</li>`)
      .join("");
  });

// ---- Filter and sort cities (functionality 3) ----
// The form's fields become query parameters for GET /api/cities:
//   pollutant = aqi | pm25 | no2 | ozone | co   (which value the range applies to)
//   min_aqi, max_aqi = 0..500                    (inclusive range, either may be omitted)
//   region   = text matched against country name or admin region
//   sort     = aqi | name | country
//   order    = asc | desc
// The backend does the filtering and sorting in SQL; the page draws what it returns.
const cityLayer = L.featureGroup().addTo(map);  // featureGroup has getBounds() for zooming
const WORLD_VIEW = { center: [20, 0], zoom: 2 };
const filterForm = document.getElementById("filter-form");
const resultCount = document.getElementById("result-count");
const resultList = document.getElementById("result-list");
const MAX_LIST_ITEMS = 100;
let pendingRequest = null;

function buildCityQuery() {
  const params = new URLSearchParams();
  for (const [key, value] of new FormData(filterForm)) {
    const text = String(value).trim();
    if (text !== "") params.set(key, text);
  }
  return params;
}

function showStatus(message, isError = false) {
  resultCount.textContent = message;
  resultCount.classList.toggle("error", isError);
}

// fitMap: true = zoom to the results (Apply), "world" = back to world view (Reset), false = stay
function loadCities(fitMap = false) {
  const params = buildCityQuery();
  const min = params.get("min_aqi");
  const max = params.get("max_aqi");
  if (min !== null && max !== null && Number(min) > Number(max)) {
    showStatus("Min must not be greater than Max.", true);
    return;
  }

  // Cancel an older request so a slow response cannot overwrite a newer one
  if (pendingRequest) pendingRequest.abort();
  pendingRequest = new AbortController();
  showStatus("Loading…");

  const query = params.toString();
  fetch(`/api/cities${query ? `?${query}` : ""}`, { signal: pendingRequest.signal })
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    })
    .then((body) => {
      drawCityMarkers(body.data);
      renderResultList(body.data);
      if (fitMap === "world") {
        map.flyTo(WORLD_VIEW.center, WORLD_VIEW.zoom);
      } else if (fitMap && body.data.length > 0) {
        map.flyToBounds(cityLayer.getBounds(), { padding: [30, 30], maxZoom: 8 });
      }
    })
    .catch((err) => {
      if (err.name === "AbortError") return;
      showStatus("Could not load cities.", true);
    });
}

// Cities display on the map
function drawCityMarkers(cities) {
  cityLayer.clearLayers();
  cities.forEach((city) => {
    L.circleMarker([city.lat, city.lng], {
      radius: 5,
      weight: 1,
      color: "#333",
      fillColor: CATEGORY_COLORS[city.category] || "#999",
      fillOpacity: 0.85,
    })
      .bindTooltip(`${esc(esc(city.name))}: AQI ${city.aqi} (${esc(city.category)})${city.live ? " · live" : ""}`)
      .on("click", () => showCityDetail(city.city_id))
      .addTo(cityLayer);
  });
}

// Sorted list in the sidebar, in the order the backend returned
function renderResultList(cities) {
  const total = cities.length;
  showStatus(
    total === 0 ? "No cities match these filters."
      : `${total.toLocaleString()} ${total === 1 ? "city matches" : "cities match"}` +
        (total > MAX_LIST_ITEMS ? ` (showing first ${MAX_LIST_ITEMS})` : "")
  );

  resultList.innerHTML = cities.slice(0, MAX_LIST_ITEMS)
    .map((city) => `
      <li>
        <button type="button" class="city-link" data-city-id="${city.city_id}">${esc(city.name)}</button>
        ${city.country ? `<span class="country">${esc(city.country)}</span>` : ""}
        <span class="aqi-chip" style="background:${CATEGORY_COLORS[city.category] || "#999"}"
              title="${esc(city.category)}">${city.aqi ?? "N/A"}</span>
      </li>`)
    .join("");
}

resultList.addEventListener("click", (event) => {
  const button = event.target.closest(".city-link");
  if (button) showCityDetail(Number(button.dataset.cityId));
});

filterForm.addEventListener("submit", (event) => {
  event.preventDefault();
  loadCities(true);
});

document.getElementById("filter-reset").addEventListener("click", () => {
  filterForm.reset();
  loadCities("world");
});

// Escape text from the database before putting it into HTML
function esc(text) {
  const div = document.createElement("div");
  div.textContent = text ?? "";
  return div.innerHTML;
}

function pollutantList(pollutants) {
  return Object.entries(pollutants)
    .map(([key, value]) =>
      `<li>${POLLUTANT_LABELS[key]}: <b>${value ?? "N/A"}</b></li>`)
    .join("");
}

function aqiBadge(aqi, category) {
  const color = CATEGORY_COLORS[category] || "#999";
  return `<p class="aqi-badge" style="border-color:${color}">
            AQI <b>${aqi}</b> · ${esc(category)}
          </p>`;
}

function utcDateString(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  return d.toISOString().slice(0, 10);
}

function formatDelta(value) {
  if (value === null || value === undefined) return "—";
  if (value > 0) return `+${value}`;
  return String(value);
}

function deltaClass(value) {
  if (value === null || value === undefined || value === 0) return "";
  return value > 0 ? "trend-delta-up" : "trend-delta-down";
}

function destroyTrendChart() {
  if (trendChart) {
    trendChart.destroy();
    trendChart = null;
  }
}

function formatChartLabel(point, granularity) {
  if (granularity === "daily") {
    return point.date || point.recorded_at.slice(0, 10);
  }
  const d = new Date(point.recorded_at);
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function buildTrendSectionHtml(defaultStart, defaultEnd) {
  return `
    <section class="trend-section" aria-label="Historical AQI Trend">
      <div class="trend-header">
        <h3>Historical Trend</h3>
        <div class="trend-presets" id="trend-presets">
          <button type="button" data-days="1">24h</button>
          <button type="button" data-days="7" class="active">7d</button>
          <button type="button" data-days="30">30d</button>
        </div>
      </div>
      <form id="trend-form" class="trend-controls">
        <label>Start (UTC)
          <input type="date" id="trend-start" value="${defaultStart}" required>
        </label>
        <label>End (UTC)
          <input type="date" id="trend-end" value="${defaultEnd}" required>
        </label>
        <label>Granularity
          <select id="trend-granularity">
            <option value="hourly" selected>Hourly</option>
            <option value="daily">Daily average</option>
          </select>
        </label>
        <label>Metric
          <select id="trend-metric">
            <option value="aqi" selected>Overall AQI</option>
            <option value="all">All Pollutants</option>
            <option value="pm25">PM2.5</option>
            <option value="pm10">PM10</option>
            <option value="no2">NO₂</option>
            <option value="ozone">Ozone (O₃)</option>
            <option value="co">CO</option>
          </select>
        </label>
        <button type="submit" class="trend-apply-btn">Update Trend</button>
      </form>
      <div id="trend-summary"></div>
      <div id="trend-deltas"></div>
      <div id="trend-status" class="trend-status"></div>
      <div id="trend-chart-wrap" class="trend-chart-wrap" hidden>
        <canvas id="trend-chart"></canvas>
      </div>
    </section>
  `;
}

function renderTrendSummary(summary) {
  const summaryEl = document.getElementById("trend-summary");
  const deltasEl = document.getElementById("trend-deltas");
  if (!summaryEl || !deltasEl) return;

  if (!summary) {
    summaryEl.innerHTML = "";
    deltasEl.innerHTML = "";
    return;
  }

  const avgColor = CATEGORY_COLORS[summary.avg_category] || "#64748b";
  summaryEl.innerHTML = `
    <div class="trend-summary">
      <div class="trend-stat" style="border-top: 3px solid ${avgColor}">
        <span class="trend-stat-label">Avg AQI</span>
        <span class="trend-stat-value">${summary.avg_aqi}</span>
      </div>
      <div class="trend-stat">
        <span class="trend-stat-label">Min / Max</span>
        <span class="trend-stat-value">${summary.min_aqi} / ${summary.max_aqi}</span>
      </div>
      <div class="trend-stat">
        <span class="trend-stat-label">Change (${summary.count} pts)</span>
        <span class="trend-stat-value ${deltaClass(summary.aqi_change)}">${formatDelta(summary.aqi_change)}</span>
      </div>
    </div>
  `;

  if (summary.pollutant_changes) {
    deltasEl.innerHTML = `
      <div class="trend-deltas">
        ${Object.entries(summary.pollutant_changes)
          .map(
            ([key, val]) =>
              `<span class="trend-delta-chip ${deltaClass(val)}">${POLLUTANT_LABELS[key]} ${formatDelta(val)}</span>`
          )
          .join("")}
      </div>
    `;
  } else {
    deltasEl.innerHTML = "";
  }
}

function renderTrendChart(payload, metric) {
  destroyTrendChart();
  const wrap = document.getElementById("trend-chart-wrap");
  const canvas = document.getElementById("trend-chart");
  if (!wrap || !canvas) return;

  const series = payload?.data || [];
  if (series.length === 0) {
    wrap.hidden = true;
    return;
  }

  if (typeof Chart === "undefined") {
    wrap.hidden = true;
    const statusEl = document.getElementById("trend-status");
    if (statusEl) {
      statusEl.className = "trend-error";
      statusEl.textContent = "Chart library failed to load.";
    }
    return;
  }

  wrap.hidden = false;
  const labels = series.map((pt) => formatChartLabel(pt, payload.granularity));
  let datasets = [];

  if (metric === "aqi") {
    datasets.push({
      label: payload.granularity === "daily" ? "Daily Avg AQI" : "Live AQI",
      data: series.map((pt) => pt.aqi),
      borderColor: "#2563eb",
      backgroundColor: "rgba(37, 99, 235, 0.10)",
      pointBackgroundColor: series.map((pt) => CATEGORY_COLORS[pt.category] || "#2563eb"),
      pointBorderColor: "#1e293b",
      pointRadius: series.length > 48 ? 2 : 4,
      borderWidth: 2,
      tension: 0.25,
      fill: true,
    });
    if (payload.baseline && payload.baseline.aqi !== null) {
      datasets.push({
        label: `Baseline (${payload.baseline.aqi})`,
        data: series.map(() => payload.baseline.aqi),
        borderColor: "#94a3b8",
        borderDash: [5, 4],
        borderWidth: 1.5,
        pointRadius: 0,
        fill: false,
      });
    }
  } else if (metric === "all") {
    datasets = Object.keys(POLLUTANT_LABELS).map((key) => ({
      label: POLLUTANT_LABELS[key],
      data: series.map((pt) => pt.pollutants[key]),
      borderColor: POLLUTANT_COLORS[key],
      backgroundColor: POLLUTANT_COLORS[key],
      pointRadius: series.length > 48 ? 1.5 : 3,
      borderWidth: 1.8,
      tension: 0.25,
      fill: false,
    }));
  } else {
    const color = POLLUTANT_COLORS[metric] || "#2563eb";
    datasets.push({
      label: `${POLLUTANT_LABELS[metric]} Sub-AQI`,
      data: series.map((pt) => pt.pollutants[metric]),
      borderColor: color,
      backgroundColor: `${color}22`,
      pointRadius: series.length > 48 ? 2 : 4,
      borderWidth: 2,
      tension: 0.25,
      fill: true,
    });
  }

  trendChart = new Chart(canvas.getContext("2d"), {
    type: "line",
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: {
          display: true,
          labels: { boxWidth: 10, font: { size: 11 } },
        },
        tooltip: {
          callbacks: {
            afterTitle(items) {
              const idx = items[0]?.dataIndex;
              const pt = series[idx];
              if (!pt) return "";
              if (payload.granularity === "daily" && pt.min_aqi !== undefined) {
                return `${pt.category} (min ${pt.min_aqi}–max ${pt.max_aqi}, ${pt.reading_count} readings)`;
              }
              return pt.category || "";
            },
          },
        },
      },
      scales: {
        x: {
          ticks: { maxTicksLimit: 5, font: { size: 10 } },
        },
        y: {
          beginAtZero: true,
          suggestedMax: 100,
          ticks: { font: { size: 10 } },
          title: { display: true, text: "AQI", font: { size: 11 } },
        },
      },
    },
  });
}

function categoryForAqi(aqi) {
  if (aqi <= 50) return "Good";
  if (aqi <= 100) return "Moderate";
  if (aqi <= 150) return "Unhealthy for Sensitive Groups";
  if (aqi <= 200) return "Unhealthy";
  if (aqi <= 300) return "Very Unhealthy";
  return "Hazardous";
}

function aggregateDaily(readings) {
  const groups = new Map();
  for (const r of readings) {
    const day = r.recorded_at.slice(0, 10);
    if (!groups.has(day)) groups.set(day, []);
    groups.get(day).push(r);
  }

  const keys = Object.keys(POLLUTANT_LABELS);
  const daily = [];
  for (const [day, items] of groups.entries()) {
    const aqis = items.map((i) => i.aqi);
    const avgAqi = Math.round(aqis.reduce((s, v) => s + v, 0) / items.length);
    const pollutants = {};
    for (const k of keys) {
      pollutants[k] = Math.round(
        items.reduce((s, i) => s + i.pollutants[k], 0) / items.length
      );
    }
    daily.push({
      recorded_at: `${day}T00:00:00Z`,
      date: day,
      reading_count: items.length,
      aqi: avgAqi,
      min_aqi: Math.min(...aqis),
      max_aqi: Math.max(...aqis),
      category: categoryForAqi(avgAqi),
      pollutants,
    });
  }
  return daily;
}

function computeTrendSummary(hourlyReadings, displayedSeries) {
  if (!hourlyReadings || hourlyReadings.length === 0) return null;

  const aqis = hourlyReadings.map((r) => r.aqi);
  const avgAqi = Math.round((aqis.reduce((s, v) => s + v, 0) / aqis.length) * 10) / 10;
  const keys = Object.keys(POLLUTANT_LABELS);

  let aqiChange = null;
  let pollutantChanges = null;
  if (displayedSeries.length >= 2) {
    const first = displayedSeries[0];
    const last = displayedSeries[displayedSeries.length - 1];
    aqiChange = last.aqi - first.aqi;
    pollutantChanges = {};
    for (const k of keys) {
      pollutantChanges[k] = last.pollutants[k] - first.pollutants[k];
    }
  }

  return {
    count: hourlyReadings.length,
    avg_aqi: avgAqi,
    avg_category: categoryForAqi(Math.round(avgAqi)),
    min_aqi: Math.min(...aqis),
    max_aqi: Math.max(...aqis),
    aqi_change: aqiChange,
    pollutant_changes: pollutantChanges,
  };
}

function renderTrendView() {
  const granularitySelect = document.getElementById("trend-granularity");
  const metricSelect = document.getElementById("trend-metric");
  const statusEl = document.getElementById("trend-status");
  if (!granularitySelect || !metricSelect || !statusEl || !lastTrendResponse) return;

  const granularity = granularitySelect.value;
  const metric = metricSelect.value;
  const rawReadings = lastTrendResponse.data || [];

  if (rawReadings.length === 0) {
    destroyTrendChart();
    renderTrendSummary(null);
    document.getElementById("trend-chart-wrap").hidden = true;
    statusEl.className = "trend-status";

    const latestLive = activeCityMeta?.latestLiveDate;
    if (latestLive) {
      statusEl.innerHTML = `
        No readings between ${esc(lastTrendResponse.start)} and ${esc(lastTrendResponse.end)}.
        Latest recorded reading: <b>${esc(latestLive)}</b>.
        <br><button type="button" id="trend-jump-btn" class="trend-jump-btn">Jump to latest reading</button>
      `;
      document.getElementById("trend-jump-btn").addEventListener("click", () => {
        const startInput = document.getElementById("trend-start");
        const endInput = document.getElementById("trend-end");
        const endMs = Date.parse(`${latestLive}T00:00:00Z`);
        const startDay = new Date(endMs - 6 * 86400000).toISOString().slice(0, 10);
        startInput.value = startDay;
        endInput.value = latestLive;
        document.querySelectorAll("#trend-presets button").forEach((b) => b.classList.remove("active"));
        loadHistoricalTrend(activeCityId);
      });
    } else {
      statusEl.textContent = "No historical live readings recorded for this city yet.";
    }
    return;
  }

  const series = granularity === "daily" ? aggregateDaily(rawReadings) : rawReadings;
  const summary = computeTrendSummary(rawReadings, series);
  renderTrendSummary(summary);

  statusEl.className = "trend-status";
  statusEl.textContent = `Showing ${series.length} ${granularity === "daily" ? "day(s)" : "hourly reading(s)"} (${lastTrendResponse.start} to ${lastTrendResponse.end} UTC)`;

  renderTrendChart(
    {
      granularity,
      data: series,
      baseline: activeCityMeta?.baselineAqi !== null && activeCityMeta?.baselineAqi !== undefined
        ? { aqi: activeCityMeta.baselineAqi }
        : null,
    },
    metric
  );
}

function loadHistoricalTrend(cityId) {
  const startInput = document.getElementById("trend-start");
  const endInput = document.getElementById("trend-end");
  const statusEl = document.getElementById("trend-status");
  if (!startInput || !endInput || !statusEl) return;

  const start = startInput.value;
  const end = endInput.value;

  if (!start || !end) {
    statusEl.className = "trend-error";
    statusEl.textContent = "Please choose both a start and end date.";
    return;
  }
  if (start > end) {
    destroyTrendChart();
    renderTrendSummary(null);
    document.getElementById("trend-chart-wrap").hidden = true;
    statusEl.className = "trend-error";
    statusEl.textContent = "Start date must be on or before end date.";
    return;
  }

  const reqId = ++trendRequestSeq;
  statusEl.className = "trend-status";
  statusEl.textContent = "Loading historical trend…";

  const params = new URLSearchParams({ start, end });
  fetch(`/api/cities/${cityId}/readings?${params.toString()}`)
    .then(async (res) => {
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error || `Request failed (${res.status})`);
      }
      return body;
    })
    .then((body) => {
      if (reqId !== trendRequestSeq || activeCityId !== cityId) return;
      lastTrendResponse = body;
      renderTrendView();
    })
    .catch((err) => {
      if (reqId !== trendRequestSeq || activeCityId !== cityId) return;
      destroyTrendChart();
      renderTrendSummary(null);
      const wrap = document.getElementById("trend-chart-wrap");
      if (wrap) wrap.hidden = true;
      statusEl.className = "trend-error";
      statusEl.textContent = `Error: ${err.message}`;
    });
}

function wireTrendControls(cityId) {
  const form = document.getElementById("trend-form");
  const startInput = document.getElementById("trend-start");
  const endInput = document.getElementById("trend-end");
  const granularitySelect = document.getElementById("trend-granularity");
  const metricSelect = document.getElementById("trend-metric");
  const presets = document.getElementById("trend-presets");

  if (form) {
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      presets?.querySelectorAll("button").forEach((b) => b.classList.remove("active"));
      loadHistoricalTrend(cityId);
    });
  }

  if (granularitySelect) {
    granularitySelect.addEventListener("change", () => {
      if (lastTrendResponse && activeCityId === cityId) renderTrendView();
    });
  }

  if (metricSelect) {
    metricSelect.addEventListener("change", () => {
      if (lastTrendResponse && activeCityId === cityId) renderTrendView();
    });
  }

  if (presets) {
    presets.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-days]");
      if (!btn) return;
      const days = Number(btn.dataset.days);
      presets.querySelectorAll("button").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      endInput.value = utcDateString(0);
      startInput.value = utcDateString(-(days - 1));
      loadHistoricalTrend(cityId);
    });
  }
}

function showCityDetail(cityId) {
  activeCityId = cityId;
  activeCityMeta = null;
  lastTrendResponse = null;
  destroyTrendChart();

  const panel = document.getElementById("city-detail");
  panel.hidden = false;
  panel.innerHTML = "<p>Loading…</p>";

  fetch(`/api/cities/${cityId}`)
    .then(async (res) => {
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error || `Request failed (${res.status})`);
      }
      return body;
    })
    .then((body) => {
      if (activeCityId !== cityId) return;
      const c = body.data;
      activeCityMeta = {
        baselineAqi: c.aqi,
        latestLiveDate: c.live ? c.live.recorded_at.slice(0, 10) : null,
      };

      const liveHtml = c.live
        ? `<h3>Live</h3>
           <p class="source">Updated ${new Date(c.live.recorded_at).toLocaleString()} · Open-Meteo</p>
           ${aqiBadge(c.live.aqi, c.live.category)}
           <ul>${pollutantList(c.live.pollutants)}</ul>`
        : `<p class="source">No live data for this city.</p>`;

      const baselineHtml = c.aqi === null
        ? "<p><i>No baseline air quality data for this city.</i></p>"
        : `<h3>Baseline</h3>
           <p class="source">Source: ${esc(c.data_source)}</p>
           ${aqiBadge(c.aqi, c.category)}
           <ul>${pollutantList(c.pollutants)}</ul>`;

      const defaultEnd = utcDateString(0);
      const defaultStart = utcDateString(-6);

      panel.innerHTML = `
        <h2>${esc(c.name)}</h2>
        <p>${esc([c.admin_region, c.countries.join(", ")].filter(Boolean).join(", "))}</p>
        <p>Population: ${c.population ? c.population.toLocaleString() : "unknown"}</p>
        ${liveHtml}
        ${buildTrendSectionHtml(defaultStart, defaultEnd)}
        ${baselineHtml}
      `;
      wireTrendControls(cityId);
      loadHistoricalTrend(cityId);
      map.flyTo([c.lat, c.lng], Math.max(map.getZoom(), 6));
    })
    .catch(() => {
      if (activeCityId !== cityId) return;
      panel.innerHTML = "<p>Could not load this city.</p>";
    });
}
// Initial load: every city, default sort
loadCities();
