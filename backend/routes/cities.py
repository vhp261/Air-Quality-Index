from flask import Blueprint, abort, jsonify

from db import get_db

bp = Blueprint("cities", __name__)

LIST_CITIES_SQL = """
SELECT c.city_id, c.name, c.latitude, c.longitude,
       sa.aqi_value, vc.category
FROM (
    SELECT city_id, MAX(snapshot_id) AS snapshot_id
    FROM AQISnapshot
    GROUP BY city_id
) latest
JOIN AQISnapshot s ON s.snapshot_id = latest.snapshot_id
JOIN City c ON c.city_id = s.city_id
JOIN AQISnapshotAQI sa ON sa.co_aqi = s.co_aqi
    AND sa.ozone_aqi = s.ozone_aqi
    AND sa.pm25_aqi = s.pm25_aqi
    AND sa.no2_aqi = s.no2_aqi
JOIN AQIValueCategory vc ON vc.aqi_value = sa.aqi_value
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

@bp.route("", methods=["GET"])
def list_cities():
    """One marker per city: location + latest AQI and its category."""
    cursor = get_db().cursor()
    try:
        cursor.execute(LIST_CITIES_SQL)
        rows = cursor.fetchall()
    finally:
        cursor.close()

    data = [
        {
            "city_id": row["city_id"],
            "name": row["name"],
            "lat": float(row["latitude"]),
            "lng": float(row["longitude"]),
            "aqi": row["aqi_value"],
            "category": row["category"],
        }
        for row in rows
    ]
    return jsonify(data=data)

@bp.route("/<int:city_id>", methods=["GET"])
def get_city(city_id):
    """One city (with id as city_id) detail: info, countries, latest AQI and pollutant AQI"""
    cursor = get_db().cursor()
    try:
        cursor.execute(CITY_DETAIL_SQL, (city_id, ))
        row = cursor.fetchone()
        if row in None:
            abort(404, description=f"City with id {city_id} not found")

        cursor.execute(CITY_COUNTRIES_SQL, (city_id,))
        countries = cursor.fetchall()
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
        "data_source": row["data_source"]
    }
    return jsonify(data=data)
