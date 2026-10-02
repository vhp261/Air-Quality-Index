# CS 411 - PT1 Stage 2 - Database Design

## Table of Contents

1. [UML Diagram](#1-uml-diagram)
2. [Entity Assumptions and Explanations](#2-entity-assumptions-and-explanations)
3. [Relationship Assumptions and Explanations](#3-relationship-assumptions-and-explanations)
4. [Translated (Non-normalized) Schema](#4-translated-non-normalized-schema)
5. [Normalization on the Relational Schema](#5-normalization-on-the-relational-schema-vhphan2)
6. [Final Schema After Normalization](#6-final-schema-after-normalization)

---

## 1. UML Diagram

![Figure 1: UML diagram for city-level air quality application](../images/UML/CS411_City-level_AirQuality_UML_v3.png)

*Figure 1: UML diagram for city-level air quality application. Explanations and assumptions for the entities and relationships presented in this figure is written in detail below*

---

## 2. Entity Assumptions and Explanations

### 2.1 City

**Assumptions**

- Each city is one row from the SimpleMaps World Cities dataset, identified by a surrogate key *city_id*. City name alone isn't unique (e.g., Springfield), and the dataset has no natural key.
- Latitude and longitude are fixed per city. They are the coordinates sent to Open-Meteo and used to place the city on the map.
- *population* and *admin_region* may be null. *admin_region* helps disambiguate cities with the same name in the same country.
- The Kaggle pollution rows are matched to SimpleMaps cities by (city name, country). Rows that don't match are dropped or flagged.

**Explanations**

- City is an entity because the map, filters, favorites, baseline data, and live readings all refer to it. It has its own identity and many attributes.
- Air quality values are not stored on City, because they change over time and would repeat or overwrite. Static geography stays here, and pollution data lives in AQISnapshot and LiveReading.

### 2.2 Country

**Assumptions**

- iso2 uniquely identifies a country: no two countries share an iso2, and no country has more than one iso2. iso3 is also unique but is not the key.
- Every city belongs to exactly one country, and every country in the database has at least one city.

**Explanations**

- Country is an entity rather than attributes of City because country_name and iso3 would otherwise repeat across thousands of city rows. I think that this separation is necessary in order to lower the risks of updating anomalies and misspelled country names.

### 2.3 AQISnapshot

**Assumptions**

- A snapshot is the static baseline from the Kaggle dataset: one overall AQI plus CO, ozone, NO₂, and PM2.5 sub-AQIs for a city. It is loaded once and not updated.
- data_source records where the row came from (e.g., "kaggle"), so baseline data can be told apart from other imports.
- Pollutant-specific categories in the Kaggle CSV are not stored. They can be derived from the AQI values and AQICategory.

**Explanations**

- It is a separate entity from City because it is a measurement with its own attributes, and a city may have no baseline row at all.
- It is separate from LiveReading because it is imported once, has no timestamp, and comes from a different source. The map can load it instantly, without waiting for the API. Also, the Kaggle dataset has no PM10, so there is no pm10_aqi like in LiveReading. Therefore, it would also be easier for us to design the inserting queries for inserting the response from Open-Meteo API into our database.

### 2.4 AQICategory

**Assumptions**

- Categories follow the standard AQI bands (Good 0–50, Moderate 51–100, Unhealthy for Sensitive Groups 101–150, Unhealthy 151–200, Very Unhealthy 201–300, Hazardous 301+).
- Bands don't overlap and cover the full range, so every AQI value maps to exactly one category.

**Explanations**

- It is an entity (a lookup table) rather than a text attribute on each reading because the band definitions are repeated, shared facts. Storing them once keeps labels consistent, and a threshold change means editing one row.
- The same table can drive the map's color coding and the "filter by severity" feature.

### 2.5 LiveReading

**Assumptions**

- One row is one hourly reading for one city, flushed from the server's buffer after querying Open-Meteo.
- A city has at most one reading per recorded_at hour, so (city_id, recorded_at) is unique.
- Raw Open-Meteo concentrations are converted to AQI sub-values before storage, and aqi_value is the maximum of the sub-AQIs (the usual AQI convention).
- Readings are append-only and never edited.

**Explanations**

- It is a separate entity because a city has many readings over time (a time series). Storing them as City attributes would need repeating columns.
- Keeping every hourly row is what makes the historical trend query and line charts possible.

### 2.6 Users

**Assumptions**

- Users are registered accounts with a unique username. Passwords are stored only as salted hashes.
- Users only need accounts to save favorite cities. Browsing the map requires no login.

**Explanations**

- We designed Users as an entity because it has its own identity and lifecycle.

---

## 3. Relationship Assumptions and Explanations

| Relationship name | Name of 1st entity | Name of 2nd entity | Cardinality | Assumption | Explanation |
|---|---|---|---|---|---|
| has cities | Country | City | 1..* to 1..* | One country must have at least one city, one city should belong to at least one country. Actually, most cities belong to a single country. However, there are special cases as described in the Explanation column of this same row. | In reality, there are many cities that belong to more than one country that are very complex. For example: Cieszyn is owned by both Czechoslovakia and Poland (Cieszyn - Wikipedia) |
| favorites | City | Users | 0..* to 0..* | A user may favorite any number of cities, including none. A city may be favored by any number of users, including none. | A new user hasn't favored anything yet, and an obscure city may never be favored. It would be implemented witha junction table (e.g., user_id, city_id). |
| hourly updates | City | LiveReading | 1..1 to 0..* | Every live reading belongs to exactly one city. A city can have zero or many readings, sincea newly added city may not have been polled yet, and over time it accumulates one reading per hour. | A reading is a measurement taken at one location, so it cannot be shared by two cities. Each hourly poll createsa new row rather than overwriting the old one, which is whya city can have many readings. This also preserves history for trends. |
| has baseline snapshot | City | AQISnapshot | 1..1 to 0..* | Every snapshot belongs to exactly one city. A city may have zero or more snapshots (e.g., one per data-source import or time period). | The snapshot is a static baseline loaded from a dataset, as opposed to a live feed. It is tied to a single city, but a city could have several snapshots if the dataset is refreshed or if multiple sources exist |
| falls within | AQISnapshot | AQICategory | 0..* to 1..1 | Each snapshot's AQI value maps to exactly one category. A category can apply to zero or many snapshots. | Categories are defined by non-overlapping AQI ranges so any AQI value falls into exactly one category (e.g., Good, Moderate, Unhealthy). A category such as "Hazardous" may have no snapshots at all. |
| falls within | LiveReading | AQICategory | 0..* to 1..1 | Each live reading's AQI value maps to exactly one category. A category can apply to zero or many readings. This is the same logic as the snapshot relationship. | Categories are derived from ranges, so the mapping is deterministic and one-to-one from the reading's side. |

---

## 4. Translated (Non-normalized) Schema

Translated from our UML diagram (Figure 1).

### 4.1 LiveReading

**Schema**

```
LiveReading(
  reading_id: INT [PK],
  city_id: INT [FK to City.city_id],
  category: VARCHAR(32) [FK to AQICategory.category],
  recorded_at: TIMESTAMP,
  aqi_value: INT,
  pm25_aqi: INT,
  pm10_aqi: INT,
  no2_aqi: INT,
  ozone_aqi: INT,
  co_aqi: INT
)
```

**Functional Dependencies (FDs)**

1. `reading_id => city_id, category, recorded_at, aqi_value, pm25_aqi, pm10_aqi, no2_aqi, ozone_aqi, co_aqi` (In short, every other attributes except reading_id :>> )
2. `(city_id, recorded_at) => reading_id, category, aqi_value, pm25_aqi, pm10_aqi, no2_aqi, ozone_aqi, co_aqi`
3. `aqi_value => category` (translating "falls within" relationship)
4. `(pm25_aqi, pm10_aqi, no2_aqi, ozone_aqi, co_aqi) => aqi_value` (aqi_value is max of the sub-AQI values)

### 4.2 AQISnapshot

**Schema**

```
AQISnapshot(
  snapshot_id: INT [PK],
  city_id: INT [FK to City.city_id],
  category: VARCHAR(32) [FK to AQICategory.category],
  aqi_value: INT,
  co_aqi: INT,
  ozone_aqi: INT,
  pm25_aqi: INT,
  no2_aqi: INT,
  data_source: VARCHAR(256)
)
```

**Functional Dependencies (FDs)**

1. `snapshot_id => city_id, category, aqi_value, co_aqi, ozone_aqi, pm25_aqi, data_source`
2. `aqi_value => category` (same reason as above in LiveReading)
3. `(pm25_aqi, ozone_aqi, co_aqi, no2_aqi) => aqi_value` (aqi_value is max of the sub-AQI values)

### 4.3 AQICategory

**Schema**

```
AQICategory(
  category: VARCHAR(32) [PK],
  min_aqi_value: INT,
  max_aqi_value: INT
)
```

**Functional Dependencies (FDs)**

1. `category => min_aqi_value, max_aqi_value`
2. `min_aqi_value => category, max_aqi_value`
3. `max_aqi_value => category, min_aqi_value`

(the last 2 FDs is to enforce the fact that ranges do not overlap)

### 4.4 City

**Schema**

```
City(
  city_id: INT [PK],
  name: VARCHAR(255),
  ascii_name: VARCHAR(255),
  latitude: DECIMAL(9,6),
  longitude: DECIMAL(9,6),
  iso2: CHAR(2) [FK to Country.iso2],
  population: INT,
  admin_region: VARCHAR(255)
)
```

**Functional Dependencies (FDs)**

1. `city_id => name, ascii_name, latitude, longitude, iso2, population, admin_region`

### 4.5 Country

**Schema**

```
Country(
  iso2: CHAR(2) [PK],
  iso3: CHAR(3),
  country_name: VARCHAR(255)
)
```

**Functional Dependencies (FDs)**

1. `iso2 => iso3, country_name`
2. `iso3 => iso2, country_name`

### 4.6 Users

**Schema**

```
Users(
  user_id: INT [PK],
  username: VARCHAR(255),
  password_hash: VARCHAR(255),
  created_at: TIMESTAMP
)
```

**Functional Dependencies (FDs)**

1. `user_id => username, password_hash, created_at`
2. `username => user_id, password_hash, created_at`

### 4.7 Favorites

**Schema**

```
Favorites(
  user_id: INT [PK, FK to Users.user_id],
  city_id: INT [PK, FK to City.city_id]
)
```

**Functional Dependencies (FDs)**

1. `(user_id, city_id) => user_id, city_id`

---

## 5. Normalization on the Relational Schema

### 5.1 Approach: BCNF

- If loss of Functional Dependencies: Do 3NF
- Else: Keep BCNF

### 5.2 Relations Already in BCNF

The relations AQICategory, City, Country, Users, Favorites are already in BCNF. Hence, we will perform normalization on LiveReading and AQISnapshot.

### 5.3 Decomposition of LiveReading

**Step 1: FD `aqi_value -> category`**

The FD `aqi_value -> category` violates BCNF because aqi_value is not a superkey. We decompose the relation into:

- `LiveReading(reading_id, city_id, recorded_at, aqi_value, pm25_aqi, pm10_aqi, no2_aqi, ozone_aqi, co_aqi)`
- `AQIValueCategory(aqi_value, category)`

**Step 2: FD `(pm25_aqi, pm10_aqi, no2_aqi, ozone_aqi, co_aqi) => aqi_value`**

The FD `(pm25_aqi, pm10_aqi, no2_aqi, ozone_aqi, co_aqi) => aqi_value` violates BCNF because (pm25_aqi, pm10_aqi, no2_aqi, ozone_aqi, co_aqi) is not a superkey. We then decompose the relation further into:

- `LiveReading(reading_id, city_id, recorded_at, pm25_aqi, pm10_aqi, no2_aqi, ozone_aqi, co_aqi)`
- `LiveReadingAQI(pm25_aqi, pm10_aqi, no2_aqi, ozone_aqi, co_aqi, aqi_value)`
- `AQIValueCategory(aqi_value, category)`

### 5.4 Decomposition of AQISnapshot

**Step 1: FD `aqi_value -> category`**

The FD `aqi_value -> category` similarly violates BCNF. We decompose the relation into:

- `AQISnapshot(snapshot_id, city_id, aqi_value, co_aqi, ozone_aqi, pm25_aqi, no2_aqi, data_source)`
- `AQIValueCategory(aqi_value, category)`

**Step 2: FD `(pm25_aqi, ozone_aqi, co_aqi, no2_aqi) => aqi_value`**

The FD `(pm25_aqi, ozone_aqi, co_aqi, no2_aqi) => aqi_value` violates BCNF since (pm25_aqi, ozone_aqi, co_aqi, no2_aqi) is not a superkey. Therefore, we further decompose the relation into:

- `AQISnapshot(snapshot_id, city_id, co_aqi, ozone_aqi, pm25_aqi, no2_aqi, data_source)`
- `AQISnapshotAQI(co_aqi, ozone_aqi, pm25_aqi, no2_aqi, aqi_value)`
- `AQIValueCategory(aqi_value, category)`

### 5.5 Result

The resulting relations are in BCNF, and the decomposition preserves the functional dependency `aqi_value -> category`.

---

## 6. Final Schema After Normalization

### Country
```
Country(
    iso2: CHAR(2) [PK], 
    iso3: CHAR(3), 
    country_name: VARCHAR(255)
)
```
### City
```
City(
    city_id: INT [PK], 
    name: VARCHAR(255), 
    ascii_name: VARCHAR(255), 
    latitude: DECIMAL(9,6), 
    longitude: DECIMAL(9,6), 
    iso2: CHAR(2) [FK to Country.iso2], 
    population: INT, 
    admin_region: VARCHAR(255)
)
```

### Users
```
Users(
    user_id: INT [PK], 
    username: VARCHAR(255), 
    password_hash: VARCHAR(255), 
    created_at: TIMESTAMP
)
```

### Favorites
```
Favorites(
    user_id: INT [PK, FK to Users.user_id], 
    city_id: INT [PK, FK to City.city_id]
)
```

### AQICategory
```
AQICategory(
    category:VARCHAR(32) [PK], 
    min_aqi_value: INT, 
    max_aqi_value: INT)
```

### AQIValueCategory
```
AQIValueCategory(
    aqi_value: INT [PK], 
    category: VARCHAR(32) [FK to AQICategory.category]
)
```

### AQISnapshot
```
AQISnapshot(
    snapshot_id: INT [PK], 
    city_id: INT [FK to City.city_id], 
    co_aqi: INT, 
    ozone_aqi: INT, 
    pm25_aqi: INT, 
    no2_aqi: INT, 
    data_source: VARCHAR(256)
), 

with (co_aqi, ozone_aqi, pm25_aqi, no2_aqi) as composite FK referencing AQISnapshotAQI
```

### AQISnapshotAQI
```
AQISnapshotAQI(
    co_aqi: INT, ozone_aqi: INT, pm25_aqi: INT, no2_aqi: INT [composite PK], 
    aqi_value: INT [FK to AQIValueCategory.aqi_value]
)
```

### LiveReading
```
LiveReading(
    reading_id: INT [PK], 
    city_id: INT [FK to City.city_id], 
    recorded_at: TIMESTAMP, 
    pm25_aqi: INT, 
    pm10_aqi: INT, 
    no2_aqi: INT, 
    ozone_aqi: INT, co_aqi: INT
),
with (pm25_aqi, pm10_aqi, no2_aqi, ozone_aqi, co_aqi) as composite FK referencing LiveReadingAQI
```
### LiveReadingAQI
```
LiveReadingAQI(
    pm25_aqi: INT, pm10_aqi: INT, no2_aqi: INT, ozone_aqi: INT, co_aqi: INT [composite PK], 
    aqi_value: INT [FK to 
    AQIValueCategory.aqi_value]
)
```
