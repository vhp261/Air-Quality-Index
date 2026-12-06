import os
import sys
import time
from datetime import datetime, timedelta

import pymysql
import requests
from dotenv import load_dotenv

load_dotenv()

OPEN_METEO_API_URL = "https://air-quality-api.open-meteo.com/v1/air-quality"
# Since we did not buy premium, make sure NUM_CITIES x 24 (hours) <= 10000 (our free daily limit)
NUM_CITIES = 200 
BATCH_SIZE = 50

# Open-Meteo variable name mapping to our column name
VARIABLES = {
    "us_aqi_pm2_5": "pm25_aqi",
    "us_aqi_pm10": "pm10_aqi",
    "us_aqi_nitrogen_dioxide": "no2_aqi",
    "us_aqi_ozone": "ozone_aqi",
    "us_aqi_carbon_monoxide": "co_aqi",
}

CITIES_SQL = """
SELECT city_id, name, latitude, longitude
FROM City
ORDER BY population DESC
LIMIT %s
"""

INSERT_AQI_SQL = """
INSERT IGNORE INTO LiveReadingAQI (pm25_aqi, pm10_aqi, no2_aqi, ozone_aqi, co_aqi, aqi_value)
VALUES (%(pm25_aqi)s, %(pm10_aqi)s, %(no2_aqi)s, %(ozone_aqi)s, %(co_aqi)s, %(aqi_value)s)
"""

INSERT_READING_SQL = """
INSERT IGNORE INTO LiveReading (city_id, recorded_at, pm25_aqi, pm10_aqi, no2_aqi, ozone_aqi, co_aqi)
VALUES (%(city_id)s, %(recorded_at)s, %(pm25_aqi)s, %(pm10_aqi)s, %(no2_aqi)s, %(ozone_aqi)s, %(co_aqi)s)
"""


def connect():
    return pymysql.connect(
        host=os.getenv("DB_HOST", "127.0.0.1"),
        port=int(os.getenv("DB_PORT", "8080")),
        user=os.getenv("DB_USER", "root"),
        password=os.getenv("DB_PASSWORD", ""),
        database=os.getenv("DB_NAME", "mydb"),
        charset="utf8mb4",
        cursorclass=pymysql.cursors.DictCursor,
    )


def fetch_batch(cities):
    params = {
        "latitude": ",".join(str(c["latitude"]) for c in cities),
        "longitude": ",".join(str(c["longitude"]) for c in cities),
        "current": ",".join(VARIABLES),
    }
    response = requests.get(OPEN_METEO_API_URL, params=params, timeout=30)
    response.raise_for_status()
    results = response.json()
    if isinstance(results, dict): # case of single location (Object instead of list)
        results = [results]
    return results


def to_reading(city, result):
    current = result["current"]
    values = {column: current.get(variable) for variable, column in VARIABLES.items()}
    if any(v is None for v in values.values()):
        return None
    values = {column: int(round(v)) for column, v in values.items()}

    return {
        "city_id": city["city_id"],
        "recorded_at": datetime.fromisoformat(current["time"]).replace(minute=0),
        **values,
        "aqi_value": min(max(values.values()), 500), # overall AQI = worst sub-AQI
    }


def run_once():
    conn = connect()
    try:
        with conn.cursor() as cur:
            cur.execute(CITIES_SQL, (NUM_CITIES,)) # query Open-meteo only within the cities we have in the Cities table
            cities = cur.fetchall()
        # Buffer every reading and then write all
        readings, skipped = [], 0
        for i in range(0, len(cities), BATCH_SIZE):
            batch = cities[i:i + BATCH_SIZE]
            results = fetch_batch(batch)
            for city, result in zip(batch, results):
                reading = to_reading(city, result)
                if reading is None:
                    skipped += 1
                else:
                    readings.append(reading)

        if not readings:
            print("No readings to save")
            return

        with conn.cursor() as cur:
            cur.executemany(INSERT_AQI_SQL, readings)
            cur.executemany(INSERT_READING_SQL, readings)
            inserted = cur.rowcount
        conn.commit()
        print(f"Fetched {len(readings)}, inserted {inserted} new, missing {skipped} at {datetime.now():%Y-%m-%d %H:%M}")
    finally:
        conn.close()


def main():
    run_once()
    if "--loop" in sys.argv:
        while True:
            now = datetime.now()
            next_run = (now + timedelta(hours=1)).replace(minute=5, second=0, microsecond=0)
            print(f"Next fetch at {next_run:%H:%M}")
            time.sleep((next_run - now).total_seconds())
            run_once()


if __name__ == "__main__":
    main()