from flask import Blueprint, abort, jsonify, request
from datetime import date, timedelta
from db import get_db

bp = Blueprint("cities", __name__)

LIST_CITIES_SQL = "CALL ListCities(%s, %s, %s, %s, %s, %s)"
# LIST_CITIES_SQL = """
# SELECT c.city_id, c.name, c.latitude, c.longitude,
#        sa.aqi_value, vc.category
# FROM (
#     SELECT city_id, MAX(snapshot_id) AS snapshot_id
#     FROM AQISnapshot
#     GROUP BY city_id
# ) latest
# JOIN AQISnapshot s ON s.snapshot_id = latest.snapshot_id
# JOIN City c ON c.city_id = s.city_id
# JOIN AQISnapshotAQI sa ON sa.co_aqi = s.co_aqi
#     AND sa.ozone_aqi = s.ozone_aqi
#     AND sa.pm25_aqi = s.pm25_aqi
#     AND sa.no2_aqi = s.no2_aqi
# JOIN AQIValueCategory vc ON vc.aqi_value = sa.aqi_value
# """

# This one for the markers hovering data
LIST_CITIES_LIVE_SQL = """
SELECT c.city_id, c.name, c.latitude, c.longitude,
       lra.aqi_value, vc.category
FROM (
    SELECT city_id, MAX(recorded_at) AS recorded_at
    FROM LiveReading
    GROUP BY city_id
) latest
JOIN LiveReading lr ON lr.city_id = latest.city_id
    AND lr.recorded_at = latest.recorded_at
JOIN City c ON c.city_id = lr.city_id
JOIN LiveReadingAQI lra ON lra.pm25_aqi = lr.pm25_aqi
    AND lra.pm10_aqi = lr.pm10_aqi
    AND lra.no2_aqi = lr.no2_aqi
    AND lra.ozone_aqi = lr.ozone_aqi
    AND lra.co_aqi = lr.co_aqi
JOIN AQIValueCategory vc ON vc.aqi_value = lra.aqi_value
"""

# This one for the detail panel
LATEST_LIVE_SQL = """
SELECT lr.recorded_at,
       lr.pm25_aqi, lr.pm10_aqi, lr.no2_aqi, lr.ozone_aqi, lr.co_aqi,
       lra.aqi_value, vc.category
FROM LiveReading lr
JOIN LiveReadingAQI lra ON lra.pm25_aqi = lr.pm25_aqi
    AND lra.pm10_aqi = lr.pm10_aqi
    AND lra.no2_aqi = lr.no2_aqi
    AND lra.ozone_aqi = lr.ozone_aqi
    AND lra.co_aqi = lr.co_aqi
JOIN AQIValueCategory vc ON vc.aqi_value = lra.aqi_value
WHERE lr.city_id = %s
ORDER BY lr.recorded_at DESC
LIMIT 1
"""

READINGS_RANGE_SQL = """
SELECT lr.recorded_at,
       lr.pm25_aqi, lr.pm10_aqi, lr.no2_aqi, lr.ozone_aqi, lr.co_aqi,
       lra.aqi_value, vc.category
FROM LiveReading lr
JOIN LiveReadingAQI lra ON lra.pm25_aqi = lr.pm25_aqi
    AND lra.pm10_aqi = lr.pm10_aqi
    AND lra.no2_aqi = lr.no2_aqi
    AND lra.ozone_aqi = lr.ozone_aqi
    AND lra.co_aqi = lr.co_aqi
JOIN AQIValueCategory vc ON vc.aqi_value = lra.aqi_value
WHERE lr.city_id = %s
  AND lr.recorded_at >= %s
  AND lr.recorded_at < %s
ORDER BY lr.recorded_at
"""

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

CITY_COUNTRIES_SQL = """
SELECT co.iso2, co.country_name
FROM HasCity hc
JOIN Country co ON co.iso2 = hc.iso2
WHERE hc.city_id = %s
ORDER BY co.country_name
"""

CITY_EXISTS_SQL = "SELECT 1 FROM City WHERE city_id = %s"

CITY_SNAPSHOTS_SQL = """
SELECT s.snapshot_id, s.data_source,
       s.co_aqi, s.ozone_aqi, s.pm25_aqi, s.no2_aqi,
       sa.aqi_value, vc.category
FROM AQISnapshot s
JOIN AQISnapshotAQI sa ON sa.co_aqi = s.co_aqi
    AND sa.ozone_aqi = s.ozone_aqi
    AND sa.pm25_aqi = s.pm25_aqi
    AND sa.no2_aqi = s.no2_aqi
JOIN AQIValueCategory vc ON vc.aqi_value = sa.aqi_value
WHERE s.city_id = %s
ORDER BY s.snapshot_id DESC
"""

def reading_to_dict(row):
    return {
        "recorded_at": row["recorded_at"].isoformat() + "Z",
        "aqi": row["aqi_value"],
        "category": row["category"],
        "pollutants": {
            "pm25": row["pm25_aqi"],
            "pm10": row["pm10_aqi"],
            "no2": row["no2_aqi"],
            "ozone": row["ozone_aqi"],
            "co": row["co_aqi"],
        },
    }


def fetch_latest_reading(cursor, city_id):
    cursor.execute(LATEST_LIVE_SQL, (city_id,))
    row = cursor.fetchone()
    return None if row is None else reading_to_dict(row)


def require_city(cursor, city_id):
    cursor.execute(CITY_EXISTS_SQL, (city_id,))
    if cursor.fetchone() is None:
        abort(404, description=f"City {city_id} not found")


def parse_date_arg(name, default):
    value = request.args.get(name)
    if not value:
        return default
    try:
        return date.fromisoformat(value)
    except ValueError:
        abort(400, description=f"'{name}' must be a date")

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

# Endpoint with SQL transaction
@bp.route("/<int:city_id>", methods=["GET"])
def get_city(city_id):
    """One city (with id as city_id) detail: info, countries, latest AQI and pollutant AQI"""
    conn = get_db()
    cursor = conn.cursor()
    try:
        # snapshots
        cursor.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ")
        conn.begin()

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

@bp.route("/<int:city_id>/snapshots", methods=["GET"])
def get_snapshots(city_id):
    """All baseline snapshots for a city, newest first."""
    cursor = get_db().cursor()
    try:
        require_city(cursor, city_id)
        cursor.execute(CITY_SNAPSHOTS_SQL, (city_id,))
        rows = cursor.fetchall()
    finally:
        cursor.close()

    data = [
        {
            "snapshot_id": row["snapshot_id"],
            "data_source": row["data_source"],
            "aqi": row["aqi_value"],
            "category": row["category"],
            "pollutants": {
                "pm25": row["pm25_aqi"],
                "no2": row["no2_aqi"],
                "ozone": row["ozone_aqi"],
                "co": row["co_aqi"],
            },
        }
        for row in rows
    ]
    return jsonify(data=data)


@bp.route("/<int:city_id>/readings/latest", methods=["GET"])
def get_latest_reading(city_id):
    """The newest live reading for a city."""
    cursor = get_db().cursor()
    try:
        require_city(cursor, city_id)
        latest = fetch_latest_reading(cursor, city_id)
    finally:
        cursor.close()
    return jsonify(data=latest)


@bp.route("/<int:city_id>/readings", methods=["GET"])
def get_readings(city_id):
    """Hourly live readings between ?start= and ?end= (UTC, inclusive).
    Default: 7 days."""
    end = parse_date_arg("end", date.today())
    start = parse_date_arg("start", end - timedelta(days=6))
    if start > end:
        abort(400, description="'start' must be on or before 'end'")

    cursor = get_db().cursor()
    try:
        require_city(cursor, city_id)
        cursor.execute(READINGS_RANGE_SQL, (city_id, start, end + timedelta(days=1)))
        rows = cursor.fetchall()
    finally:
        cursor.close()

    return jsonify(
        start=start.isoformat(),
        end=end.isoformat(),
        data=[reading_to_dict(row) for row in rows],
    )