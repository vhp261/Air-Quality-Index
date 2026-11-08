from flask import Blueprint, jsonify

from db import get_db

bp = Blueprint("categories", __name__)
 
POPULATION_PER_CATEGORY_SQL = """
SELECT vc.category,
       SUM(c.population) AS people
FROM City c
JOIN AQISnapshot s ON s.city_id = c.city_id
JOIN AQISnapshotAQI sa ON sa.co_aqi = s.co_aqi
    AND sa.ozone_aqi = s.ozone_aqi
    AND sa.pm25_aqi = s.pm25_aqi
    AND sa.no2_aqi = s.no2_aqi
JOIN AQIValueCategory vc ON vc.aqi_value = sa.aqi_value
GROUP BY vc.category
ORDER BY people DESC
"""

@bp.route("/population", methods=["GET"])
def population_per_category():
    # To do: population count per AQI Category (Our query 2 from Database Design.md)
    cursor = get_db().cursor(dictionary=True)
    try:
        cursor.execute(POPULATION_PER_CATEGORY_SQL)
        rows = cursor.fetchall()
    finally:
        cursor.close()

    data = [
        {"category": row["category"], "people": int(row["people"] or 0)}
        for row in rows
    ]
    return jsonify(data=data)