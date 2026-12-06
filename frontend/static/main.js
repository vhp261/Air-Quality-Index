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


fetch("/api/categories/population")
  .then((res) => res.json())
  .then((body) => {
    const list = document.getElementById("population-list");
    list.innerHTML = body.data
      .map((r) => `<li>${r.category}: ${r.people.toLocaleString()}</li>`)
      .join("");
  });

// Cities display on the map
fetch("/api/cities")
  .then((res) => res.json())
  .then((body) => {
    body.data.forEach((city) => {
      L.circleMarker([city.lat, city.lng], {
        radius: 5,
        weight: 1,
        color: "#333",
        fillColor: CATEGORY_COLORS[city.category] || "#999",
        fillOpacity: 0.85,
      })
        .bindTooltip(`${esc(city.name)}: AQI ${city.aqi} (${city.category})${city.live ? " · live" : ""}`)
        .on("click", () => showCityDetail(city.city_id))
        .addTo(map);
    });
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

function showCityDetail(cityId) {
  const panel = document.getElementById("city-detail");
  panel.hidden = false;
  panel.innerHTML = "<p>Loading…</p>";

  fetch(`/api/cities/${cityId}`)
    .then((res) => res.json())
    .then((body) => {
      const c = body.data;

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

      panel.innerHTML = `
        <h2>${esc(c.name)}</h2>
        <p>${esc([c.admin_region, c.countries.join(", ")].filter(Boolean).join(", "))}</p>
        <p>Population: ${c.population ? c.population.toLocaleString() : "unknown"}</p>
        ${liveHtml}
        ${baselineHtml}
      `;
      map.flyTo([c.lat, c.lng], Math.max(map.getZoom(), 6));
    })
    .catch(() => {
      panel.innerHTML = "<p>Could not load this city.</p>";
    });
}