## Query 3: AQI Category of Country

### Baseline

![Baseline EXPLAIN ANALYZE](../images/Query_Results/PT1%20Stage%203%20EXPLAIN%20ANALYZE/Query%203/Baseline.png)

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

![Config 1 EXPLAIN ANALYZE](../images/Query_Results/PT1%20Stage%203%20EXPLAIN%20ANALYZE/Query%203/Config1.png)

**Result:** No change. The join cost stayed at 15199 and the top-line cost at 172, and `idx_hc_iso2` does not appear anywhere in the plan. The optimizer never searches `HasCity` by `iso2`: it reaches `HasCity` from `AQISnapshot` through the existing `city_id` index, and then looks up `Country` by its primary key using the `iso2` value it finds. Since no step of the plan needs to find `HasCity` rows by `iso2`, the new index gave the optimizer nothing to use.

#### Config 2: AQISnapshot(city_id)

![Config 2 EXPLAIN ANALYZE](../images/Query_Results/PT1%20Stage%203%20EXPLAIN%20ANALYZE/Query%203/Config2.png)

**Result:** No change. The join cost stayed at 15199 and the top-line cost at 172, and `idx_snap_city` does not appear in the plan. In this plan `AQISnapshot` is entered through its four pollutant columns, using the existing `co_aqi` index, with rows coming from `AQISnapshotAQI`. The column `city_id` is only used afterwards to look up `HasCity`, which already has its own `city_id` index, so the optimizer never needs to search `AQISnapshot` by `city_id`.

#### Config 3: AQISnapshot(city_id, co_aqi, ozone_aqi, pm25_aqi, no2_aqi)

![Config 3 EXPLAIN ANALYZE](../images/Query_Results/PT1%20Stage%203%20EXPLAIN%20ANALYZE/Query%203/Config3.png)

**Result:** No change. The join cost stayed at 15199 and the top-line cost at 172, and `idx_snap_cover` does not appear in the plan. A composite index can only be searched starting from its leftmost column. The lookups into `AQISnapshot` supply the four pollutant values but not `city_id`, so this index, which starts with `city_id`, cannot serve them, and the existing `co_aqi` index remains the better match. Making the index covering did not help either, because the optimizer never chose to use it.

#### Config 4: AQISnapshotAQI(co_aqi, ozone_aqi, pm25_aqi, no2_aqi, aqi_value)

![Config 4 EXPLAIN ANALYZE](../images/Query_Results/PT1%20Stage%203%20EXPLAIN%20ANALYZE/Query%203/Config4.png)

**Result:** No change. The join cost stayed at 15199 and the top-line cost at 172, and `idx_aqisa_cover` does not appear in the plan. `AQISnapshotAQI` is the driving table of the join: it is read in full (about 10,505 rows) through the existing `aqi_value` covering index, and rows from the other tables are then looked up for each of its rows. Because it is scanned rather than searched, a new composite index on its join columns has no lookup to speed up, and the existing index is already a cheap way to read every row.

### Final Index Design

We chose to keep the existing indexes and add none of the four tested indexes. Every configuration produced exactly the same plan and the same cost as the baseline (15199 join cost, 172 top-line cost), so none offered any performance gain that would justify its price. Each additional index consumes storage and must be updated on every `INSERT`, `UPDATE`, and `DELETE` of the table it belongs to, which is a real cost for the snapshot tables that receive new readings, and it would bring no benefit to this query. The existing indexes already cover every join in the query, so the default index design is the best choice from our analysis.

### Why indexing made no difference

Indexing made no difference because every join in this query is already served by an existing index, so the optimizer had no unindexed access path left to improve. The plan starts by scanning `AQISnapshotAQI` through `aqi_value`, looks up matching rows in `AQISnapshot` through the four-column `co_aqi` index, then looks up `HasCity` through `city_id` and `Country` through its primary key. The indexes we added were either on columns the plan never searches by (`HasCity.iso2`, `AQISnapshot.city_id`), were composites whose leftmost column does not match the values supplied to the lookup (Config 3), or were on the table that is scanned in full rather than searched (Config 4). In each case the optimizer simply ignored the new index and chose the same plan.

The size of the data also limits what an index can achieve: the join produces only about 13,500 rows, which are aggregated into 152 country groups, and the `AQICategory` table has just 6 rows. The remaining cost comes from the aggregation with a temporary table, the hash join with `AQICategory`, and the final sort, and none of these operations can be made cheaper by an index on the join columns. Because the query has no `WHERE` clause, there is also no selective filter that an index could use to skip rows.