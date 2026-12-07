# <p align="center"> City-level Global Air Pollution Index: Stage 4 report</p>

## Demo video link:

https://mediaspace.illinois.edu/media/t/1_vl3niu1d

## Summary of Prerequisites: directions, data sources, UML diagram, schema, table implementations

Overall, we made **no changes** in directions, data sources, UML diagram, schema and table implementations from previous Stages (Stage 1, 2 and 3), for which we summarize briefly in subsections below.

### Directions and data sources

At the current development progress, the project is on the **same direction as we proposed in the proposal in Stage 1**. We developed a City-level Global Air Pollution Index with Air Quality Index (AQI) data from both hourly live readings fetched from [Open-Meteo API](https://open-meteo.com/en/docs) (of the top 200 most populated cities) as well as basedline snapshot data from [Kaggle](https://www.kaggle.com/datasets/hasibalmuzdadid/global-air-pollution-dataset?resource=download). Cities geographical and political information is from [SimpleMaps](https://simplemaps.com/data/world-cities). 

### UML diagram and Schema

In the development process, we followed the same UML diagram in stage 2 (copied over to below) with the same entity and relationships assumptions and explanations as proposed in `doc/ConceptualDesign.md` for **Country, City, LiveReading, AQISnapshot, and AQICategory**. We also kept the normalized schemas proposed in stage 2 for schemas related to the entities above.

![Figure 1: UML diagram for city-level air quality application](../images/UML/CS411_City-level_AirQuality_UML_v3.png)

*Figure 1: UML diagram for city-level air quality application. No changes was made comparing to the UML diagram in `doc/ConceptualDesign.md` (stage 2).*

However, as in `doc/Database Design.md`, we did not implement the **Users** entity and the **favorites** relationship because we think that it is actually unneccessary for the completion of the 4 functionalities we proposed in the *Project work distribution* section in `doc/Proposal.md`.

### Table Implementations

The database tables in MySQL on GCP is in the exact implementation as in `doc/Database Design.md` with no extra table implemented. 

## Usefulness and Functionalities

Comparing with the Usefulness section in our proposal, here are what we achieved and we failed to achieve or partially achieved.

### What we achieved

1. **A global, city-level map:** About $13500$ cities that have baseline data appear on an interactive world map, each colored by its EPA AQI category. Users can see at a glance which regions have healthy or unhealthy air, which was the main goal of the project. The image below is the screenshot for the global, city-level map. A more detailed showcase can be seen in the demon video or at the demon session with course staff.

![Figure 2: Global, city-level air quality index map](../images/Demo/Webapp_start.png)

*Figure 2: A global, city-level air quality index map.*

2. **City details with Air Quality Index for each pollutant (PM2.5, PM10, NO₂, O₃, CO)**: Clicking a city opens a panel with its overall AQI based on either live readings or baseline snapshots, category, and the sub-AQI of each pollutant, along with its region, country and population. Below is an example of Delhi with both live readings and baseline snapshots:

![Figure 3: City details](../images/Demo/Delhi_example_Live_and_Baseline.png)

*Figure 3: An example of city detail panel for Delhi, India.*

3. **Getting AQI from both Live data and baseline:** We implemented such that the map uses the live value when one exists, and labels it as live when hovering over a city marker. This was a usefulness point we made against IQAir and Windy.com in our proposal that we could have live and baseline data in one compact view.

4. **Hourly history logging with `recorded_at` in LiveReadings table:** Every hourly live data fetch from Open-Meteo is kept rather than overwritten, so the app builds up a time series for each tracked city. Although we did not have a trend chart out yet, clients can still query the full list via the following API endpoint: `/api/cities/<city_id>/readings`. In the following image is the example for Chongqing, China:

![Figure 4: All live readings records API reply for Chongqing, China.](../images/Demo/ReadingsEndpoint.png)
*Figure 4. Live readings records API reply for Chongqing, China. Demonstration of `/api/cities/<city_id>/readings` endpoint implementation.*

5. **Historical trend chart:** With the data from live readings and the implemented endpoint, we implemented a historical trend chart for each of the cities that have live readings. These charts display trend for each of the 5 pollutants as well as the overall AQI (which is essentially the worse one among the pollutants). A screenshot of this feature is displayed in Figure 5 below.

![Figure 5: Historical trend chart for Montreal, Canada.](../images/Demo/HistoricalTrend.png)
*Figure 5. Historical trend chart on the city detail panel for each city that has live readings from Open-Meteo. The city of example in this figure is Montreal, Canada.*

### What we failed to achieve or achieved partially

1. **The baseline snapshot data from Kaglle is incomplete:** The dataser from Kaggle has no timestamps and no data for PM10 pollutants, so baseline values cannot be compared over time.

2. **Live fetching and its limitations:** First, because we used free-tier Open-Meteo API service, we are limited to only $10000$ API calls per day, which means approximately under $400$ API calls per hour. This is a challenge for us since with only $400$ API calls, it is **not** possible to get live reading data for all cities we have in the `City` table. Hence, we have to fallback to fetching only the most populous cities in the world, trying to cover as much of the population as possible. Also, the hourly fetching program runs in Cloud Shell, so it stops when the session ends. The history therefore has gaps, which limits how useful the trends are for long-term tracking.

## Advanced database programs

Our advanced database features support map filtering, city detail comparisons, hourly trend history, and data ingestion reliability.

- Stored Procedure (ListCities): Called by GET /api/cities to filter, sort, and rank city markers in a single server-side query. It uses control flow alongside a multi-table join (City, AQISnapshot, AQISnapshotAQI, AQIValueCategory, HasCity, Country), a correlated subquery (MAX(s2.snapshot_id)) for each city's latest snapshot, and CASE filtering and sorting so the frontend receives renderable map markers.

- Transaction (get_city in cities.py): Runs under SET TRANSACTION ISOLATION LEVEL REPEATABLE READ with explicit start_transaction(), commit(), and rollback() so the city detail panel loads a consistent view of city metadata, latest snapshot/live readings, and CITY_BENCHMARK_UNION_SQL. Using REPEATABLE READ keeps city and country baseline comparisons consistent across queries within the request while rolling back if the city is missing or a query fails.

- Triggers (live_reading_aqi_trigger and live_reading_trigger): Run BEFORE INSERT on LiveReadingAQI and LiveReading using IF conditionals to reject negative pollutant or AQI values and clamp values above 500 to 500. This protects incoming live sensor/API readings and AQI lookups before they enter the tables used by map markers, detail panels, and trend charts.

- Constraints: For constraints, the following are the constraints that helped us the most:
1. UNIQUE (city_id, recorded_at) in the LiveReading table implementation: This constraint helps us enforce one reading per city per hour, which prevents the creation of duplicate points in a city's history in the case we accidentally run the fetch program twice in the same hour.
2. Foreign keys: Foreign key constraints from LiveReading to LiveReadingAQI to AQIValueCategory to AQICategory help us ensure that every stored AQI value maps to a category, which we used to color the cities' circle markers and the rectangular table on the city details panel.

## Technical challenges for each member

1. Bill: My main challenge was building the historical trend chart on top of sparse hourly live data without changing the backend endpoints. Because readings are stored in UTC and cover only the top 200 cities with occasional gaps, I had to handle UTC date filtering and manage race conditions and Chart.js cleanup when switching cities quickly on the map. In Stage 3, analyzing why new indexes didn't reduce the EXPLAIN ANALYZE cost for Queries 1 and 2 also took some digging to trace back to cross-table sorting and existing indexes.

2. Hoang: Designing and implementing the backend API endpoints was my biggest challenge. I had used APIs before, but I had never written an API design from scratch and did not know how to start, so I worked backward from the UI and user workflows to map out the needed routes and data shapes first. I also had problem with implementing the endpoints because our team decided to use Flask, which is a library that I am unfamiliar with.

3. Anh: My main challenge was building the historical trend chart on top of sparse hourly live data without changing the backend endpoints. Because readings are stored in UTC and cover only the top 200 cities with occasional gaps, I had to handle UTC date filtering and manage race conditions and Chart.js cleanup when switching cities quickly on the map. In Stage 3, analyzing why new indexes didn't reduce the EXPLAIN ANALYZE cost for Queries 1 and 2 also took some digging to trace back to cross-table sorting and existing indexes.

4. Nhat: I think that the most challenging problem for me is to keep the DBMS as simple as possible such that it is simple to execute all the intended CRUD operations for the intended functionalities with at most $3$ extra processing steps from what a database advanced query can return. The way I tried to overcome this is to always design before implement and base the design on real-life entities and relationships. I found that if I keep this intuition throughout the design to the implementation process, the advanced queries are easier to handle because there is already a natural connection between the entities in real-life scenarios already.

## Future work:

We believe there are many great directions for future work:

1. Finishing historical trend charts and filter and sort cities

2. Adding user accounts with favorite cities

3. Forecasting AQI for each of the pollutant since Open-Meteo also have API for forecasting for the next few days.

## Division of labor

1. Bill: Implemented list_cities stored procedure and both the back-end and front-end of functionality 3 (filtering and sorting cities), reviewing pull requests and code.

2. Hoang: Designed the system of API endpoints, implemented endpoints for categories and stored transaction for AQI benchmark between live readings and baseline snapshot, documented Advanced Database Programs and Report, reviewing pull requests and code.

3. Anh: Front-end design and development, implemented historical trend charts and features, reviewing pull requests and code.

4. Nhat: Implemented endpoints for cities, interactive world map, live readings fetching from Open-Meteo API, live reading and baseline snapshots retrieval operations, documented Report, and video demo, reviewing pull requests and code.

