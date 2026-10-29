import os
import pandas as pd
import mysql.connector

CITIES_CSV = "./data/raw_data/worldcities.csv" # path to worldcities.csv
AQI_CSV = "./data/raw_data/global_air_pollution_dataset.csv" # path to global_air_pollution_dataset.csv

DB_HOST = os.environ["DB_HOST"]
DB_PORT = 3306
DB_USER = "root"
DB_PASSWORD = os.environ["DB_PASSWORD"]
DB_NAME = os.environ["DB_NAME"]

CATEGORIES = [ # U.S. AQI Categories (EPA Standard) (https://www.airnow.gov/aqi/aqi-basics/?)
    ("Good", 0, 50), 
    ("Moderate", 51, 100),
    ("Unhealthy for Sensitive Groups", 101, 150), 
    ("Unhealthy", 151, 200),
    ("Very Unhealthy", 201, 300), 
    ("Hazardous", 301, 500),
]

def insert(conn, sql, rows, size=1000):
    cur = conn.cursor()
    for i in range(0, len(rows), size):
        cur.executemany(sql, rows[i:i + size])
        conn.commit()
    cur.close()
    print(f"{len(rows)} rows -> {sql.split()[3]}")


def read_cities():
    # iso2 may have NA so keep_default_na=False so they won't turn into NaN
    df = pd.read_csv(
        CITIES_CSV, 
        dtype=str, 
        keep_default_na=False
    )
    return df.drop_duplicates("id")


def load_country(conn):
    df = read_cities()
    df = df[["iso2", "iso3", "country"]].drop_duplicates("iso2").drop_duplicates("iso3")
    insert(
        conn, 
        "INSERT IGNORE INTO Country (iso2, iso3, country_name) " \
        "VALUES (%s, %s, %s)",
        list(df.itertuples(index=False, name=None))
    )


def load_city(conn):
    rows = []
    for r in read_cities().itertuples():
        pop = int(r.population) if r.population.isdigit() else None
        rows.append((int(r.id), r.city, float(r.lat), float(r.lng), pop, r.admin_name or None))
    insert(
        conn, 
        "INSERT IGNORE INTO City (city_id, name, latitude, longitude, population, admin_region) " \
        "VALUES (%s, %s, %s, %s, %s, %s)", 
        rows
    )


def load_hascity(conn):
    rows = [(r.iso2, int(r.id)) for r in read_cities().itertuples()]
    insert(
        conn, 
        "INSERT IGNORE INTO HasCity (iso2, city_id) " \
        "VALUES (%s, %s)", 
        rows
    )


def load_lookups(conn):
    insert(
        conn, 
        "INSERT IGNORE INTO AQICategory (category, min_aqi_value, max_aqi_value) " \
        "VALUES (%s, %s, %s)", 
        CATEGORIES
    )
    rows = [(v, cat) for cat, lo, hi in CATEGORIES for v in range(lo, hi + 1)]
    insert(
        conn, 
        "INSERT IGNORE INTO AQIValueCategory (aqi_value, category) " \
        "VALUES (%s, %s)", 
        rows
    )


def load_snapshots(conn):
    # (country, city) to city_id; the first row seen wins
    index = {}
    for r in read_cities().itertuples():
        index.setdefault((r.country.lower(), r.city_ascii.lower()), int(r.id))

    k = pd.read_csv(AQI_CSV).dropna(subset=["Country", "City"])
    combos, snaps, skipped = {}, [], 0
    for _, r in k.iterrows():
        city_id = index.get((str(r["Country"]).lower(), str(r["City"]).lower()))
        if city_id is None: # no match
            skipped += 1
            continue
        co, oz = int(r["CO AQI Value"]), int(r["Ozone AQI Value"])
        no2, pm = int(r["NO2 AQI Value"]), int(r["PM2.5 AQI Value"])
        combos[(co, oz, pm, no2)] = min(int(r["AQI Value"]), 500)
        snaps.append((city_id, co, oz, pm, no2, "kaggle"))

    insert(
        conn, 
        "INSERT IGNORE INTO AQISnapshotAQI (co_aqi, ozone_aqi, pm25_aqi, no2_aqi, aqi_value) " \
        "VALUES (%s, %s, %s, %s, %s)", 
        [key + (v,) for key, v in combos.items()]
    )

    insert(
        conn, 
        "INSERT INTO AQISnapshot (city_id, co_aqi, ozone_aqi, pm25_aqi, no2_aqi, data_source) " \
        "VALUES (%s, %s, %s, %s, %s, %s)", 
        snaps
    )
    print(f"Skipped (no match): {skipped}")


def main():
    conn = mysql.connector.connect(
        host=DB_HOST, 
        port=DB_PORT, 
        user=DB_USER,
        password=DB_PASSWORD, 
        database=DB_NAME
    )
    load_country(conn)
    load_city(conn)
    load_hascity(conn)
    load_lookups(conn)
    load_snapshots(conn)
    conn.close()


if __name__ == "__main__":
    main()