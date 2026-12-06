from flask import Blueprint, jsonify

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