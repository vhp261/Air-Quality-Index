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

// Cities displacement on the map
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
      .bindTooltip(`${esc(city.name)}: AQI ${city.aqi} (${esc(city.category)})`)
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
// Initial load: every city, default sort
loadCities();
