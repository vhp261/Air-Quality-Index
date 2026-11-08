from flask import Blueprint, jsonify

from db import get_db

bp = Blueprint("countries", __name__)
 
COUNTRY_CITIES_SQL = """
SELECT co.country_name, c.name, c.population
FROM Country co
JOIN HasCity hc ON co.iso2 = hc.iso2
LEFT JOIN City c ON hc.city_id = c.city_id
ORDER BY co.country_name DESC, c.population DESC
LIMIT 15
"""

@bp.route("/cities", methods=["GET"])
def country_cities():
    cursor = get_db().cursor(dictionary=True)
    try:
        cursor.execute(COUNTRY_CITIES_SQL)
        rows = cursor.fetchall()
    finally:
        cursor.close()
    data = [
        {
            "country_name": row["country_name"],
            "city_name": row["name"],
            "population": row["population"],
        }
        for row in rows
    ]
    return jsonify(data=data)