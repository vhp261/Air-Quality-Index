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
  no2: "NO₂",
  ozone: "Ozone (O₃)",
  co: "CO",
};

// To do: fetch("/api/categories/population") (Query 2 in our Database Design.md)
fetch("/api/categories/population")
  .then((res) => res.json())
  .then((body) => {
    const list = document.getElementById("population-list");
    list.innerHTML = body.data
      .map((r) => `<li>${r.category}: ${r.people.toLocaleString()}</li>`)
      .join("");
  });

// Cities displacement on the map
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
        .bindTooltip(`${city.name}: AQI ${city.aqi} (${city.category})`)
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

function showCityDetail(cityId) {
  const panel = document.getElementById("city-detail");
  panel.hidden = false;
  panel.innerHTML = "<p>Loading…</p>";

  fetch(`/api/cities/${cityId}`)
    .then((res) => res.json())
    .then((body) => {
      const c = body.data;
      const color = CATEGORY_COLORS[c.category] || "#999";

      const pollutantRows = Object.entries(c.pollutants)
        .map(([key, value]) =>
          `<li>${POLLUTANT_LABELS[key]}: <b>${value ?? "N/A"}</b></li>`)
        .join("");

      panel.innerHTML = `
        <h2>${esc(c.name)}</h2>
        <p>${esc([c.admin_region, c.countries.join(", ")].filter(Boolean).join(", "))}</p>
        <p>Population: ${c.population ? c.population.toLocaleString() : "unknown"}</p>
        ${c.aqi === null ? "<p><i>No air quality data for this city.</i></p>"
                          : ` <p class="aqi-badge" style="border-color:${color}">
                                AQI <b>${c.aqi}</b> · ${esc(c.category)}
                              </p>
                              <h3>Pollutants (sub-AQI)</h3>
                              <ul>${pollutantRows}</ul>
                              <p class="source">Source: ${esc(c.data_source)}</p>`
          }
      `;
      map.flyTo([c.lat, c.lng], Math.max(map.getZoom(), 6));
    })
    .catch(() => {
      panel.innerHTML = "<p>Could not load this city.</p>";
    });
}