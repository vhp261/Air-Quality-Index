from flask import Blueprint, jsonify
import mysql.connector

from db import get_db

bp = Blueprint("countries", __name__)

COUNTRIES_SQL = """
SELECT *
FROM Country
"""

@bp.route("/", methods=["GET"])
def list_countries():
    cursor = get_db().cursor()
    try:
        cursor.execute(COUNTRIES_SQL)
        rows = cursor.fetchall()
    finally:
        cursor.close()
    if rows is None:
        return jsonify(error="Countries not found"), 404
    data = [
        {
            "iso2": row["iso2"],
            "iso3": row["iso3"],
            "country_name": row["country_name"]
        }
        for row in rows
    ]
    return jsonify(data=data)


COUNTRY_ISO2_SQL = """
SELECT *
FROM Country c
WHERE c.iso2 = %s
"""

@bp.route("/<iso2>", methods=["GET"])
def get_country(iso2):
    conn = get_db()
    cursor = conn.cursor()
    try:
        conn.start_transaction()
        cursor.execute(COUNTRY_ISO2_SQL, (iso2,))
        row = cursor.fetchone()
        conn.commit()
    except mysql.connector.Error as exc:
        conn.rollback()
        return jsonify(error="Database error", detail=str(exc)), 500
    finally:
        cursor.close()

    if row is None:
        return jsonify(error="Country not found"), 404
    data = {
        "iso2": row["iso2"],
        "iso3": row["iso3"],
        "country_name": row["country_name"],
    }
    return jsonify(data=data)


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
    cursor = get_db().cursor()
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


COUNTRY_AQI_SQL = """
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
"""

@bp.route("/aqi", methods=["GET"])
def country_aqi():
    conn = get_db()
    cursor = conn.cursor()
    try:
        conn.start_transaction()
        cursor.execute(COUNTRY_AQI_SQL)
        rows = cursor.fetchall()
        conn.commit()
    except mysql.connector.Error as exc:
        conn.rollback()
        return jsonify(error="Database error", detail=str(exc)), 500
    finally:
        cursor.close()

    data = [
        {
            "country_name": row["country_name"],
            "avg": row["avg_aqi"],
            "avg_category": row["avg_category"],
        }
        for row in rows
    ]
    return jsonify(data=data)