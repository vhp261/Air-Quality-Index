# Advanced Database Programs

## 1. Stored Procedure

### SQL (`ListCities`)

```sql
DROP PROCEDURE IF EXISTS ListCities;

DELIMITER //
CREATE PROCEDURE ListCities(
    IN category VARCHAR(10),
    IN min_inp VARCHAR(11),
    IN max_inp VARCHAR(11),
    IN country VARCHAR(255),
    IN sort_category VARCHAR(10),
    IN sort_order VARCHAR(4)
)
BEGIN
    DECLARE min_v INT DEFAULT 0;
    DECLARE max_v INT DEFAULT 500;
    -- max, min input
    IF min_inp <> '' THEN
        IF min_inp NOT REGEXP '^[0-9]+$' THEN
            SIGNAL SQLSTATE '45000' 
            SET MESSAGE_TEXT = 'min_aqi and max_aqi must be whole numbers';
        END IF;
        SET min_v = min_inp;
    END IF;

    IF max_inp <> '' THEN
        IF max_inp NOT REGEXP '^[0-9]+$' THEN
            SIGNAL SQLSTATE '45000' 
            SET MESSAGE_TEXT = 'min_aqi and max_aqi must be whole numbers';
        END IF;
        SET max_v = max_inp;
    END IF;

    SET sort_category   = IF(sort_category IN ('name', 'country'), sort_category, 'aqi');
    SET sort_order  = IF(sort_order = 'asc', 'asc', 'desc');
    SET country = TRIM(country);
    
    SELECT c.city_id, c.name, c.latitude, c.longitude,
           sa.aqi_value, vc.category, co.country_name,

           CASE sort_category
               WHEN 'name'    THEN c.name
               WHEN 'country' THEN co.country_name
               ELSE LPAD(sa.aqi_value, 3, '0')
           END AS sort_key
    FROM City c JOIN AQISnapshot s ON s.city_id = c.city_id
    JOIN AQISnapshotAQI sa ON sa.co_aqi = s.co_aqi AND sa.ozone_aqi = s.ozone_aqi AND sa.pm25_aqi = s.pm25_aqi
        AND sa.no2_aqi = s.no2_aqi
    JOIN AQIValueCategory vc ON vc.aqi_value = sa.aqi_value
    LEFT JOIN HasCity hc ON hc.city_id = c.city_id
    LEFT JOIN Country co ON co.iso2 = hc.iso2
    WHERE
        s.snapshot_id = (SELECT MAX(s2.snapshot_id)
                         FROM AQISnapshot s2
                         WHERE s2.city_id = c.city_id)
        AND (CASE category
                 WHEN 'pm25'  THEN s.pm25_aqi
                 WHEN 'no2'   THEN s.no2_aqi
                 WHEN 'ozone' THEN s.ozone_aqi
                 WHEN 'co'    THEN s.co_aqi
                 ELSE sa.aqi_value
             END) BETWEEN min_v AND max_v
        -- if a region was typed, the country or region must contain it
        AND (country IS NULL OR country = ''
             OR co.country_name LIKE CONCAT('%', country, '%')
             OR c.admin_region  LIKE CONCAT('%', country, '%'))

    ORDER BY
        CASE WHEN sort_order = 'asc'  THEN sort_key END ASC,
        CASE WHEN sort_order = 'desc' THEN sort_key END DESC,
        c.name ASC;
END //
DELIMITER ;
```

### Python (`backend/routes/cities.py`)

```python
LIST_CITIES_SQL = "CALL ListCities(%s, %s, %s, %s, %s, %s)"


@bp.route("", methods=["GET"])
def list_cities():
    args = request.args
    params = (
        args.get("pollutant"),
        args.get("min_aqi"),
        args.get("max_aqi"),
        args.get("region"),
        args.get("sort"),
        args.get("order"),
    )
    cursor = get_db().cursor()
    try:
        cursor.execute(LIST_CITIES_SQL, params)
        snapshot_rows = cursor.fetchall()
        cursor.execute(LIST_CITIES_LIVE_SQL)
        live_rows = cursor.fetchall()
    finally:
        cursor.close()

    markers = {}
    for row in snapshot_rows:
        markers[row["city_id"]] = {
            "city_id": row["city_id"],
            "name": row["name"],
            "lat": float(row["latitude"]),
            "lng": float(row["longitude"]),
            "aqi": row["aqi_value"],
            "category": row["category"],
            "live": False,
        }
    for row in live_rows:
        markers[row["city_id"]] = {
            "city_id": row["city_id"],
            "name": row["name"],
            "lat": float(row["latitude"]),
            "lng": float(row["longitude"]),
            "aqi": row["aqi_value"],
            "category": row["category"],
            "live": True,
        }

    return jsonify(data=list(markers.values()))
```

## 2. Transaction

### SQL (`CITY_DETAIL_SQL` & `CITY_BENCHMARK_UNION_SQL`)

```sql
CITY_DETAIL_SQL = """
SELECT c.city_id, c.name, c.admin_region, c.population,
       c.latitude, c.longitude,
       s.co_aqi, s.ozone_aqi, s.pm25_aqi, s.no2_aqi, s.data_source,
       sa.aqi_value, vc.category
FROM City c
LEFT JOIN AQISnapshot s
       ON s.snapshot_id = (
            SELECT MAX(s2.snapshot_id)
            FROM AQISnapshot s2
            WHERE s2.city_id = c.city_id
        )
LEFT JOIN AQISnapshotAQI sa ON sa.co_aqi = s.co_aqi
    AND sa.ozone_aqi = s.ozone_aqi
    AND sa.pm25_aqi = s.pm25_aqi
    AND sa.no2_aqi = s.no2_aqi
LEFT JOIN AQIValueCategory vc ON vc.aqi_value = sa.aqi_value
WHERE c.city_id = %s
"""

CITY_BENCHMARK_UNION_SQL = """
SELECT 'city_avg' AS scope,
       c.name AS label,
       ROUND(AVG(sa.aqi_value), 1) AS avg_aqi
FROM City c
JOIN AQISnapshot s ON s.city_id = c.city_id
JOIN AQISnapshotAQI sa
  ON sa.co_aqi = s.co_aqi
 AND sa.ozone_aqi = s.ozone_aqi
 AND sa.pm25_aqi = s.pm25_aqi
 AND sa.no2_aqi = s.no2_aqi
WHERE c.city_id = %s
GROUP BY c.city_id, c.name

UNION ALL

SELECT 'country_avg' AS scope,
       co.country_name AS label,
       ROUND(AVG(sa.aqi_value), 1) AS avg_aqi
FROM HasCity hc
JOIN Country co ON co.iso2 = hc.iso2
JOIN AQISnapshot s ON s.city_id = hc.city_id
JOIN AQISnapshotAQI sa
  ON sa.co_aqi = s.co_aqi
 AND sa.ozone_aqi = s.ozone_aqi
 AND sa.pm25_aqi = s.pm25_aqi
 AND sa.no2_aqi = s.no2_aqi
WHERE hc.iso2 IN (
    SELECT hc2.iso2
    FROM HasCity hc2
    WHERE hc2.city_id = %s
)
GROUP BY co.iso2, co.country_name
"""
```

### Python (`backend/routes/cities.py`)

```python
@bp.route("/<int:city_id>", methods=["GET"])
def get_city(city_id):
    """One city (with id as city_id) detail: info, countries, latest AQI and pollutant AQI"""
    conn = get_db()
    cursor = conn.cursor()
    try:
        # snapshots
        cursor.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ")
        conn.start_transaction()

        cursor.execute(CITY_DETAIL_SQL, (city_id,))
        row = cursor.fetchone()
        if row is None:
            conn.rollback()
            abort(404, description=f"City with id {city_id} not found")

        cursor.execute(CITY_COUNTRIES_SQL, (city_id,))
        countries = cursor.fetchall()

        cursor.execute(CITY_BENCHMARK_UNION_SQL, (city_id, city_id))
        benchmarks = cursor.fetchall()
        # live readings
        live = fetch_latest_reading(cursor, city_id)
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        cursor.close()

    data = {
        "city_id": row["city_id"],
        "name": row["name"],
        "admin_region": row["admin_region"],
        "population": row["population"],
        "lat": float(row["latitude"]),
        "lng": float(row["longitude"]),
        "countries": [c["country_name"] for c in countries],
        "aqi": row["aqi_value"],
        "category": row["category"],
        "pollutants": {
            "pm25": row["pm25_aqi"],
            "no2": row["no2_aqi"],
            "ozone": row["ozone_aqi"],
            "co": row["co_aqi"],
        },
        "data_source": row["data_source"],
        "live": live,
        "benchmarks": benchmarks,
    }
    return jsonify(data=data)
```

## 3. Triggers

### SQL (`live_reading_aqi_trigger` & `live_reading_trigger`)

```sql
DROP TRIGGER IF EXISTS live_reading_aqi_trigger;
DROP TRIGGER IF EXISTS live_reading_trigger;

DELIMITER //

CREATE TRIGGER live_reading_aqi_trigger
BEFORE INSERT ON LiveReadingAQI
FOR EACH ROW
BEGIN

    IF new.pm25_aqi < 0 OR new.pm10_aqi < 0 OR new.no2_aqi < 0
       OR new.ozone_aqi < 0 OR new.co_aqi < 0 OR new.aqi_value < 0 THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Live AQI values cannot be negative';
    END IF;

    IF new.pm25_aqi  > 500 THEN SET new.pm25_aqi  = 500; END IF;
    IF new.pm10_aqi  > 500 THEN SET new.pm10_aqi  = 500; END IF;
    IF new.no2_aqi   > 500 THEN SET new.no2_aqi   = 500; END IF;
    IF new.ozone_aqi > 500 THEN SET new.ozone_aqi = 500; END IF;
    IF new.co_aqi    > 500 THEN SET new.co_aqi    = 500; END IF;
    IF new.aqi_value > 500 THEN SET new.aqi_value = 500; END IF;
END //

CREATE TRIGGER live_reading_trigger
BEFORE INSERT ON LiveReading
FOR EACH ROW
BEGIN
    IF new.pm25_aqi < 0 OR new.pm10_aqi < 0 OR new.no2_aqi < 0
       OR new.ozone_aqi < 0 OR new.co_aqi < 0 THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Live AQI values cannot be negative';
    END IF;

    IF new.pm25_aqi  > 500 THEN SET new.pm25_aqi  = 500; END IF;
    IF new.pm10_aqi  > 500 THEN SET new.pm10_aqi  = 500; END IF;
    IF new.no2_aqi   > 500 THEN SET new.no2_aqi   = 500; END IF;
    IF new.ozone_aqi > 500 THEN SET new.ozone_aqi = 500; END IF;
    IF new.co_aqi    > 500 THEN SET new.co_aqi    = 500; END IF;
END //

DELIMITER ;
```