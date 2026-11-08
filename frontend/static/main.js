// World map
const map = L.map("map").setView([20, 0], 2);
L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 18,
  attribution: "&copy; OpenStreetMap contributors",
}).addTo(map);

// To do: fetch("/api/categories/population") (Query 2 in our Database Design.md)
fetch("/api/categories/population")
  .then((res) => res.json())
  .then((rows) => {
    const list = document.getElementById("population-list");
    list.innerHTML = body.data
      .map((r) => `<li>${r.category}: ${r.people.toLocaleString()}</li>`)
      .join("");
  });