# Database Design

## Accessing Database

Database server is on GCP, instance is free-trial-first-project. To connect and work with the database on GCP server, please follow the following steps:

1. On GCP, open Google Cloud Shell.

2. Curl cloud-sql-proxy into your home directory (~) for secure connection (Authentication required secured connection):
```
curl -o cloud-sql-proxy https://storage.googleapis.com/cloud-sql-connectors/cloud-sql-proxy/v2.14.0/cloud-sql-proxy.linux.amd64
```

3. Modify executable permission to ./cloud-sql-proxy:
```
chmod +x cloud-sql-proxy
```

4. Get connection name:
```
gcloud sql instances describe free-trial-first-project --format="value(connectionName)"
```

5. Start listening/hosting DB server with (connection name from Nhat's attempt is cs411-team039-theballs:us-east1:free-trial-first-project):
```
./cloud-sql-proxy cs411-team039-theballs:us-east1:free-trial-first-project
```

6. Open a new Cloud Shell next to the current Cloud Shell. Remember that the Cloud Shell currently running the proxy must still be up, or else the process running the DB server hosting will be terminated.

7. Connect to MySQL monitor on the DB server:
```
mysql -h 127.0.0.1 -u root -p --get-server-public-key
```

8. The current DB name is ```mydb```. To use this DB, run:
```
USE mydb;
```

To access database from local device (Nhat's message to teammates):

1. Connect via instance: free-trial-first-project instace -> Connections -> Networking -> Authorized networks -> Add network, and enter your current public IP (click "Use my IP"). Then in your local cmd:
```
export DB_HOST=<Public IP address of instance free-trial-first-project>
```

2. In another terminal, from repo root, set password and database name:
```
export DB_PASSWORD=<password from group chat>
export DB_NAME=mydb
```

## Table creation

**Following are Database Design Language (DDL) used to implement the tables:**

### Country
```
CREATE TABLE Country(
    iso2 CHAR(2) PRIMARY KEY,
    iso3 CHAR(3) UNIQUE,
    country_name VARCHAR(255)
);
```

### City
```
CREATE TABLE City(
    city_id INT PRIMARY KEY,
    name VARCHAR(255),
    latitude DECIMAL(9,6),
    longitude DECIMAL(9,6),
    population INT,
    admin_region VARCHAR(255)
);
```

### HasCity
```
CREATE TABLE HasCity (
    iso2 CHAR(2),
    city_id INT,
    PRIMARY KEY (iso2, city_id),
    FOREIGN KEY (iso2) REFERENCES Country(iso2) ON DELETE CASCADE,
    FOREIGN KEY (city_id) REFERENCES City(city_id) ON DELETE CASCADE
);
```

### AQICategory
```
CREATE TABLE AQICategory (
    category VARCHAR(32) PRIMARY KEY,
    min_aqi_value INT NOT NULL UNIQUE,
    max_aqi_value INT NOT NULL UNIQUE,
    CHECK (min_aqi_value <= max_aqi_value)
);
```

### AQIValueCategory
```
CREATE TABLE AQIValueCategory (
    aqi_value INT PRIMARY KEY,
    category VARCHAR(32) NOT NULL,
    FOREIGN KEY (category) REFERENCES AQICategory(category)
);
```

### AQISnapshotAQI
```
CREATE TABLE AQISnapshotAQI (
    co_aqi INT NOT NULL,
    ozone_aqi INT NOT NULL,
    pm25_aqi INT NOT NULL,
    no2_aqi INT NOT NULL,
    aqi_value INT NOT NULL,
    PRIMARY KEY (co_aqi, ozone_aqi, pm25_aqi, no2_aqi),
    FOREIGN KEY (aqi_value) REFERENCES AQIValueCategory(aqi_value)
);
```

### AQISnapshot
```
CREATE TABLE AQISnapshot (
    snapshot_id INT AUTO_INCREMENT PRIMARY KEY,
    city_id INT NOT NULL,
    co_aqi INT NOT NULL,
    ozone_aqi INT NOT NULL,
    pm25_aqi INT NOT NULL,
    no2_aqi INT NOT NULL,
    data_source VARCHAR(256),
    FOREIGN KEY (city_id) REFERENCES City(city_id) ON DELETE CASCADE,
    FOREIGN KEY (co_aqi, ozone_aqi, pm25_aqi, no2_aqi)
        REFERENCES AQISnapshotAQI(co_aqi, ozone_aqi, pm25_aqi, no2_aqi)
);
```

### LiveReadingAQI
```
CREATE TABLE LiveReadingAQI (
    pm25_aqi INT NOT NULL,
    pm10_aqi INT NOT NULL,
    no2_aqi INT NOT NULL,
    ozone_aqi INT NOT NULL,
    co_aqi INT NOT NULL,
    aqi_value INT NOT NULL,
    PRIMARY KEY (pm25_aqi, pm10_aqi, no2_aqi, ozone_aqi, co_aqi),
    FOREIGN KEY (aqi_value) REFERENCES AQIValueCategory(aqi_value)
);
```

### LiveReading
```
CREATE TABLE LiveReading (
    reading_id INT AUTO_INCREMENT PRIMARY KEY,
    city_id INT NOT NULL,
    recorded_at TIMESTAMP NOT NULL,
    pm25_aqi INT NOT NULL,
    pm10_aqi INT NOT NULL,
    no2_aqi INT NOT NULL,
    ozone_aqi INT NOT NULL,
    co_aqi INT NOT NULL,
    UNIQUE (city_id, recorded_at),
    FOREIGN KEY (city_id) REFERENCES City(city_id) ON DELETE CASCADE,
    FOREIGN KEY (pm25_aqi, pm10_aqi, no2_aqi, ozone_aqi, co_aqi)
        REFERENCES LiveReadingAQI(pm25_aqi, pm10_aqi, no2_aqi, ozone_aqi, co_aqi)
);
```

### Checking implementation by opening another GCP Cloud Shell:

After implementing the tables above, we opened another GCP Cloud Shell, connect to mysql and check for the tables. As shown in the image below, all tables indicated above were implemented and exist in the database:
<p align="center">
  <img src="../images/Database_Implementation/table_implementations.png" alt="Checking implementation by opening another GCP Cloud Shell" width="650">
</p>

## Advanced Query
In this section, we have performed 3 advanced queries as below.
### Which country has which cities?
```
SELECT co.country_name, c.name, c.population
FROM Country co
JOIN HasCity hc ON co.iso2 = hc.iso2
LEFT JOIN City c ON hc.city_id = c.city_id
ORDER BY co.country_name DESC, c.population DESC
LIMIT 15;
```
As the title said, this query is used to group the cities with the same iso2 (country) together for convenience and in the future implementations. The top 15 result can be seen below. 

<p align="center">
  <img src="../images/Query_Results/city_country_group.png" alt="Which country has which cities!" width="650">
</p>

### Population Count per AQI Category
```
SELECT vc.category,
       SUM(c.population) AS people
FROM City c
JOIN AQISnapshot s ON s.city_id = c.city_id
JOIN AQISnapshotAQI sa ON sa.co_aqi = s.co_aqi 
	AND sa.ozone_aqi = s.ozone_aqi 
	AND sa.pm25_aqi = s.pm25_aqi AND sa.no2_aqi = s.no2_aqi
JOIN AQIValueCategory vc ON vc.aqi_value = sa.aqi_value
GROUP BY vc.category
ORDER BY people DESC;
```
This query is used to observe the population of the world that belongs in each AQI category (Moderate, Unhealthy, Good, etc).

<p align="center">
  <img src="../images/Query_Results/pop_count_per_category.png" alt="Population Count per AQI Category" width="650">
</p>

### AQI Category of Country
```
SELECT t.country_name,
       t.avg_aqi,
       aqic.category AS avg_category
FROM (
    SELECT co.iso2, co.country_name, ROUND(AVG(aqisa.aqi_value)) AS avg_aqi
    FROM Country co
    JOIN HasCity hc ON co.iso2 = hc.iso2
    JOIN AQISnapshot aqis ON hc.city_id = aqis.city_id
    JOIN AQISnapshotAQI aqisa ON aqisa.co_aqi = aqis.co_aqi 
		AND aqisa.ozone_aqi = aqis.ozone_aqi
                AND aqisa.pm25_aqi = aqis.pm25_aqi AND aqisa.no2_aqi = aqis.no2_aqi
    GROUP BY co.iso2, co.country_name
) t
JOIN AQICategory aqic
  ON t.avg_aqi BETWEEN aqic.min_aqi_value AND aqic.max_aqi_value
ORDER BY t.avg_aqi DESC;
```
This query is used to determine the AQI category of each country by getting the average aqi_value of all the cities within the country.

<p align="center">
  <img src="../images/Query_Results/aqi_category_per_country.png" alt="AQI Category of Countries" width="650">
</p>

---

## Indexing Analysis

In this section, we analyze the performance of our 3 advanced queries using `EXPLAIN ANALYZE` and test different indexing designs. We measure the optimizer's estimated execution cost rather than execution time to avoid variations from server load.

### 1. Which country has which cities?

```sql
SELECT co.country_name, c.name, c.population
FROM Country co
JOIN HasCity hc ON co.iso2 = hc.iso2
LEFT JOIN City c ON hc.city_id = c.city_id
ORDER BY co.country_name DESC, c.population DESC
LIMIT 15;
```

**Baseline (Default Indexes):** Cost = 20578
The baseline scan performs a full table scan on `Country`, joins `HasCity` and `City` on their primary keys, and sorts all 50,250 joined rows in memory.

<p align="center">
  <img src="../images/Indexing/q1_baseline.png" alt="Query 1 Baseline" width="100%">
</p>

**Design 1: Index on `Country(country_name)`**
We indexed `country_name` because it is the first `ORDER BY` key. The optimizer used it, replacing the table scan on `Country` with a covering index scan, but the cost stayed at 20578. Since the sort also uses `c.population` from another table, MySQL still has to join and sort all 50,250 rows, and scanning the 241-row `Country` table was already cheap (cost 24.4 either way).

<p align="center">
  <img src="../images/Indexing/q1_design1.png" alt="Query 1 Design 1" width="100%">
</p>

**Design 2: Index on `City(population)`**
We indexed `population` because it is the second `ORDER BY` key. The optimizer ignored it and the cost stayed at 20578. `City` is reached by a primary key lookup on `city_id` for each joined row, which an index ordered by `population` cannot replace, and it cannot provide the sort order because `country_name` comes first. It only adds write overhead to the 50,250-row `City` table.

<p align="center">
  <img src="../images/Indexing/q1_design2.png" alt="Query 1 Design 2" width="100%">
</p>

**Design 3: Composite Index on `City(population, name)`**
We indexed both non-key `City` columns the query reads (`name` and `population`), hoping for a covering index. The optimizer ignored it and the cost stayed at 20578. The index is keyed by `population`, so it cannot serve the lookup by `city_id`, and the clustered primary key already returns `name` and `population` in a single lookup.

<p align="center">
  <img src="../images/Indexing/q1_design3.png" alt="Query 1 Design 3" width="100%">
</p>

**Step 3: Final Index Selection and Justification:**
We selected Design 1, the index on `Country(country_name)`, as our preferred indexing configuration. Among the three designs, it was the only one that changed MySQL's execution plan, replacing the full table scan on `Country` with a covering index scan. However, the estimated cost remained at 20,578, so this change did not demonstrate an overall performance improvement. Since `Country` contains only 241 rows, the additional storage and maintenance overhead is relatively small. In comparison, Designs 2 and 3 introduce additional indexes on the much larger `City` table without changing the execution plan. Therefore, Design 1 is our preferred candidate, although its measured cost is identical to the baseline.

**Step 4: Explanation of Unchanged Performance:**
All three indexing designs produced the same estimated cost of 20,578 because none eliminated the expensive sorting operation. The query sorts the joined results by `co.country_name DESC` and `c.population DESC` before applying `LIMIT 15`. Since these columns belong to different tables, indexing either column individually cannot directly provide the required ordering of the complete joined result. Design 1 enabled a covering index scan on `Country`, but the final sort remained necessary. Designs 2 and 3 were not selected by the optimizer because `City` rows were already retrieved efficiently through primary-key lookups on `city_id`. Consequently, all configurations retained the same overall execution cost.

---

### 2. Population Count per AQI Category

```sql
SELECT vc.category,
       SUM(c.population) AS people
FROM City c
JOIN AQISnapshot s ON s.city_id = c.city_id
JOIN AQISnapshotAQI sa ON sa.co_aqi = s.co_aqi 
	AND sa.ozone_aqi = s.ozone_aqi 
	AND sa.pm25_aqi = s.pm25_aqi AND sa.no2_aqi = s.no2_aqi
JOIN AQIValueCategory vc ON vc.aqi_value = sa.aqi_value
GROUP BY vc.category
ORDER BY people DESC;
```

**Baseline (Default Indexes):** Cost = 14168
The baseline plan drives from `AQISnapshotAQI` using its covering index, joins `AQIValueCategory` and `AQISnapshot`, joins `City` on its primary key, and aggregates the 13,544 matched rows into a temporary table.

<p align="center">
  <img src="../images/Indexing/q2_baseline.png" alt="Query 2 Baseline" width="100%">
</p>

**Design 1: Composite Index on `AQISnapshot(no2_aqi, city_id)`**
We indexed two `AQISnapshot` join attributes, `no2_aqi` and `city_id`. The optimizer ignored it and the cost stayed at 14168. The existing foreign key index `co_aqi` already matches all four pollutant join columns (about 1.28 rows per lookup, cost 0.32), while the new index can only match on `no2_aqi`, so MySQL kept the existing one.

<p align="center">
  <img src="../images/Indexing/q2_design1.png" alt="Query 2 Design 1" width="100%">
</p>

**Design 2: Index on `City(population)`**
We indexed `population` because it is aggregated by `SUM(c.population)`. The optimizer ignored it and the cost stayed at 14168. `City` rows are fetched by primary key lookup on `city_id`, which already returns `population`, and the `SUM` is computed on joined rows in a temporary table, so the index order doesn't matter.

<p align="center">
  <img src="../images/Indexing/q2_design2.png" alt="Query 2 Design 2" width="100%">
</p>

**Design 3: Composite Covering Index on `AQISnapshotAQI(pm25_aqi, ozone_aqi, co_aqi, no2_aqi, aqi_value)`**
We indexed the four pollutant join columns plus `aqi_value`, leading with `pm25_aqi`. The optimizer kept using the existing `aqi_value` index and the cost stayed at 14168. That index already holds the same five columns (InnoDB appends the primary key to secondary indexes), and since the whole table is scanned, column order makes no difference.

<p align="center">
  <img src="../images/Indexing/q2_design3.png" alt="Query 2 Design 3" width="100%">
</p>

**Step 3: Final Index Selection and Justification:**
We selected the baseline indexing configuration, without adding any new secondary indexes. All three designs produced the same estimated cost of 14,168, and none changed the optimizer's execution plan. The existing indexes already support the joins through efficient index lookups, while the aggregation and sorting operations remain unaffected by the additional indexes. Retaining any of the three experimental indexes would increase storage requirements and index maintenance overhead without providing a measured performance benefit for this query. Although an index on `City(population)` might benefit other queries that filter or sort individual cities by population, no such benefit was demonstrated in this experiment. Therefore, the baseline configuration is the most justified choice for Query 2.

**Step 4: Explanation of Unchanged Performance:**
The indexing designs did not improve performance because MySQL continued using the same existing indexes for all joins. The optimizer begins with a covering index scan on `AQISnapshotAQI.aqi_value`, performs indexed lookups on `AQIValueCategory` and `AQISnapshot`, and retrieves matching `City` rows through the primary key on `city_id`. Design 1's index on `AQISnapshot(no2_aqi, city_id)` was not selected because the existing composite index on the pollutant attributes already supports the join. Design 2's index on `City(population)` did not help because population is aggregated after the rows have been joined. Design 3's reordered composite index was also ignored in favor of the existing `aqi_value` index. All configurations still required temporary-table aggregation of 13,544 matched rows and sorting of the aggregated results, leaving the estimated cost unchanged at 14,168.

---

### 3. AQI Category of Country

```sql
SELECT t.country_name,
       t.avg_aqi,
       aqic.category AS avg_category
FROM (
    SELECT co.iso2, co.country_name, ROUND(AVG(aqisa.aqi_value)) AS avg_aqi
    FROM Country co
    JOIN HasCity hc ON co.iso2 = hc.iso2
    JOIN AQISnapshot aqis ON hc.city_id = aqis.city_id
    JOIN AQISnapshotAQI aqisa ON aqisa.co_aqi = aqis.co_aqi 
		AND aqisa.ozone_aqi = aqis.ozone_aqi
        AND aqisa.pm25_aqi = aqis.pm25_aqi AND aqisa.no2_aqi = aqis.no2_aqi
    GROUP BY co.iso2, co.country_name
) t
JOIN AQICategory aqic
  ON t.avg_aqi BETWEEN aqic.min_aqi_value AND aqic.max_aqi_value
ORDER BY t.avg_aqi DESC;
```

**Baseline (Default Indexes):**
<p align="center">
  <img src="../images/Indexing/q3_baseline.png" alt="Baseline EXPLAIN ANALYZE" width="100%">
</p>

The baseline `EXPLAIN ANALYZE` reports a top-line cost of **172** and a cost of **15199** for the join feeding the aggregation. The top-line cost is unreliable here because MySQL reports `cost=0 rows=0` for the derived table `t`, so it does not reflect the real work of the query. We therefore compare configurations using the join cost (15199) and also report the top-line cost. The plan already uses an index at every join: `aqi_value` on `AQISnapshotAQI`, the four-column `co_aqi` index on `AQISnapshot`, `city_id` on `HasCity`, and the primary key on `Country`.

### Indexing Configurations Tried

| Config | Index | Join cost | Top-line cost | Change vs. baseline |
|---|---|---|---|---|
| Baseline | none | 15199 | 172 | n/a |
| 1 | `CREATE INDEX idx_hc_iso2 ON HasCity(iso2);` | 15199 | 172 | 0% |
| 2 | `CREATE INDEX idx_snap_city ON AQISnapshot(city_id);` | 15199 | 172 | 0% |
| 3 | `CREATE INDEX idx_snap_cover ON AQISnapshot(city_id, co_aqi, ozone_aqi, pm25_aqi, no2_aqi);` | 15199 | 172 | 0% |
| 4 | `CREATE INDEX idx_aqisa_cover ON AQISnapshotAQI(co_aqi, ozone_aqi, pm25_aqi, no2_aqi, aqi_value);` | 15199 | 172 | 0% |

Each index was created, the identical `EXPLAIN ANALYZE` was re-run, and the index was then dropped before the next test. None of the new indexes appeared in the query plan, and the plan was identical to the baseline in every configuration, so there were no performance gains or degradations.

#### Config 1: HasCity(iso2)

<p align="center">
  <img src="../images/Indexing/q3_design1.png" alt="Config 1 EXPLAIN ANALYZE" width="100%">
</p>

**Result:** No change. The join cost stayed at 15199 and the top-line cost at 172, and `idx_hc_iso2` does not appear anywhere in the plan. The optimizer never searches `HasCity` by `iso2`: it reaches `HasCity` from `AQISnapshot` through the existing `city_id` index, and then looks up `Country` by its primary key using the `iso2` value it finds. Since no step of the plan needs to find `HasCity` rows by `iso2`, the new index gave the optimizer nothing to use.

#### Config 2: AQISnapshot(city_id)

<p align="center">
  <img src="../images/Indexing/q3_design2.png" alt="Config 2 EXPLAIN ANALYZE" width="100%">
</p>

**Result:** No change. The join cost stayed at 15199 and the top-line cost at 172, and `idx_snap_city` does not appear in the plan. In this plan `AQISnapshot` is entered through its four pollutant columns, using the existing `co_aqi` index, with rows coming from `AQISnapshotAQI`. The column `city_id` is only used afterwards to look up `HasCity`, which already has its own `city_id` index, so the optimizer never needs to search `AQISnapshot` by `city_id`.

#### Config 3: AQISnapshot(city_id, co_aqi, ozone_aqi, pm25_aqi, no2_aqi)

<p align="center">
  <img src="../images/Indexing/q3_design3.png" alt="Config 3 EXPLAIN ANALYZE" width="100%">
</p>

**Result:** No change. The join cost stayed at 15199 and the top-line cost at 172, and `idx_snap_cover` does not appear in the plan. A composite index can only be searched starting from its leftmost column. The lookups into `AQISnapshot` supply the four pollutant values but not `city_id`, so this index, which starts with `city_id`, cannot serve them, and the existing `co_aqi` index remains the better match. Making the index covering did not help either, because the optimizer never chose to use it.

#### Config 4: AQISnapshotAQI(co_aqi, ozone_aqi, pm25_aqi, no2_aqi, aqi_value)

<p align="center">
  <img src="../images/Indexing/q3_design4.png" alt="Config 4 EXPLAIN ANALYZE" width="100%">
</p>

**Result:** No change. The join cost stayed at 15199 and the top-line cost at 172, and `idx_aqisa_cover` does not appear in the plan. `AQISnapshotAQI` is the driving table of the join: it is read in full (about 10,505 rows) through the existing `aqi_value` covering index, and rows from the other tables are then looked up for each of its rows. Because it is scanned rather than searched, a new composite index on its join columns has no lookup to speed up, and the existing index is already a cheap way to read every row.

**Step 3: Final Index Selection and Justification:**
We chose to keep the existing indexes and add none of the four tested indexes. Every configuration produced exactly the same plan and the same cost as the baseline (15199 join cost, 172 top-line cost), so none offered any performance gain that would justify its price. Each additional index consumes storage and must be updated on every `INSERT`, `UPDATE`, and `DELETE` of the table it belongs to, which is a real cost for the snapshot tables that receive new readings, and it would bring no benefit to this query. The existing indexes already cover every join in the query, so the default index design is the best choice from our analysis.

**Step 4: Explanation of Unchanged Performance:**
Indexing made no difference because every join in this query is already served by an existing index, so the optimizer had no unindexed access path left to improve. The plan starts by scanning `AQISnapshotAQI` through `aqi_value`, looks up matching rows in `AQISnapshot` through the four-column `co_aqi` index, then looks up `HasCity` through `city_id` and `Country` through its primary key. The indexes we added were either on columns the plan never searches by (`HasCity.iso2`, `AQISnapshot.city_id`), were composites whose leftmost column does not match the values supplied to the lookup (Config 3), or were on the table that is scanned in full rather than searched (Config 4). In each case the optimizer simply ignored the new index and chose the same plan.

The size of the data also limits what an index can achieve: the join produces only about 13,500 rows, which are aggregated into 152 country groups, and the `AQICategory` table has just 6 rows. The remaining cost comes from the aggregation with a temporary table, the hash join with `AQICategory`, and the final sort, and none of these operations can be made cheaper by an index on the join columns. Because the query has no `WHERE` clause, there is also no selective filter that an index could use to skip rows.
