# Database Design

## Accessing Database

Database server is on GCP, instance is free-trial-first-project. To connect and work with the database on GCP server, please follow the following steps:

1. On GCP, open Google Cloud Shell.

2. Curl cloud-sql-proxy into your home directory (~) for secure connection (Authentication required secured connection):
```
curl -o cloud-sql-proxy https://storage.googleapis.com/cloud-sql-connectors/cloud-sql-proxy/v2.14.0/cloud-sql-proxy.linux.amd64
```

3. Modify executable permission to ./cloud-sql-proxy:
```
chmod +x cloud-sql-proxy
```

4. Get connection name:
```
gcloud sql instances describe free-trial-first-project --format="value(connectionName)"
```

5. Start listening/hosting DB server with (connection name from Nhat's attempt is cs411-team039-theballs:us-east1:free-trial-first-project):
```
./cloud-sql-proxy cs411-team039-theballs:us-east1:free-trial-first-project
```

6. Open a new Cloud Shell next to the current Cloud Shell. Remember that the Cloud Shell currently running the proxy must still be up, or else the process running the DB server hosting will be terminated.

7. Connect to MySQL monitor on the DB server:
```
mysql -h 127.0.0.1 -u root -p --get-server-public-key
```

8. The current DB name is ```mydb```. To use this DB, run:
```
USE mydb;
```

To access database from local device (Nhat's message to teammates):

1. Connect via instance: free-trial-first-project instace -> Connections -> Networking -> Authorized networks -> Add network, and enter your current public IP (click "Use my IP"). Then in your local cmd:
```
export DB_HOST=<Public IP address of instance free-trial-first-project>
```

2. In another terminal, from repo root, set password and database name:
```
export DB_PASSWORD=<password from group chat>
export DB_NAME=mydb
```

## Table creation

**Following are Database Design Language (DDL) used to implement the tables:**

### Country
```
CREATE TABLE Country(
    iso2 CHAR(2) PRIMARY KEY,
    iso3 CHAR(3) UNIQUE,
    country_name VARCHAR(255)
);
```

### City
```
CREATE TABLE City(
    city_id INT PRIMARY KEY,
    name VARCHAR(255),
    latitude DECIMAL(9,6),
    longitude DECIMAL(9,6),
    population INT,
    admin_region VARCHAR(255)
);
```

### HasCity
```
CREATE TABLE HasCity (
    iso2 CHAR(2),
    city_id INT,
    PRIMARY KEY (iso2, city_id),
    FOREIGN KEY (iso2) REFERENCES Country(iso2) ON DELETE CASCADE,
    FOREIGN KEY (city_id) REFERENCES City(city_id) ON DELETE CASCADE
);
```

### AQICategory
```
CREATE TABLE AQICategory (
    category VARCHAR(32) PRIMARY KEY,
    min_aqi_value INT NOT NULL UNIQUE,
    max_aqi_value INT NOT NULL UNIQUE,
    CHECK (min_aqi_value <= max_aqi_value)
);
```

### AQIValueCategory
```
CREATE TABLE AQIValueCategory (
    aqi_value INT PRIMARY KEY,
    category VARCHAR(32) NOT NULL,
    FOREIGN KEY (category) REFERENCES AQICategory(category)
);
```

### AQISnapshotAQI
```
CREATE TABLE AQISnapshotAQI (
    co_aqi INT NOT NULL,
    ozone_aqi INT NOT NULL,
    pm25_aqi INT NOT NULL,
    no2_aqi INT NOT NULL,
    aqi_value INT NOT NULL,
    PRIMARY KEY (co_aqi, ozone_aqi, pm25_aqi, no2_aqi),
    FOREIGN KEY (aqi_value) REFERENCES AQIValueCategory(aqi_value)
);
```

### AQISnapshot
```
CREATE TABLE AQISnapshot (
    snapshot_id INT AUTO_INCREMENT PRIMARY KEY,
    city_id INT NOT NULL,
    co_aqi INT NOT NULL,
    ozone_aqi INT NOT NULL,
    pm25_aqi INT NOT NULL,
    no2_aqi INT NOT NULL,
    data_source VARCHAR(256),
    FOREIGN KEY (city_id) REFERENCES City(city_id) ON DELETE CASCADE,
    FOREIGN KEY (co_aqi, ozone_aqi, pm25_aqi, no2_aqi)
        REFERENCES AQISnapshotAQI(co_aqi, ozone_aqi, pm25_aqi, no2_aqi)
);
```

### LiveReadingAQI
```
CREATE TABLE LiveReadingAQI (
    pm25_aqi INT NOT NULL,
    pm10_aqi INT NOT NULL,
    no2_aqi INT NOT NULL,
    ozone_aqi INT NOT NULL,
    co_aqi INT NOT NULL,
    aqi_value INT NOT NULL,
    PRIMARY KEY (pm25_aqi, pm10_aqi, no2_aqi, ozone_aqi, co_aqi),
    FOREIGN KEY (aqi_value) REFERENCES AQIValueCategory(aqi_value)
);
```

### LiveReading
```
CREATE TABLE LiveReading (
    reading_id INT AUTO_INCREMENT PRIMARY KEY,
    city_id INT NOT NULL,
    recorded_at TIMESTAMP NOT NULL,
    pm25_aqi INT NOT NULL,
    pm10_aqi INT NOT NULL,
    no2_aqi INT NOT NULL,
    ozone_aqi INT NOT NULL,
    co_aqi INT NOT NULL,
    UNIQUE (city_id, recorded_at),
    FOREIGN KEY (city_id) REFERENCES City(city_id) ON DELETE CASCADE,
    FOREIGN KEY (pm25_aqi, pm10_aqi, no2_aqi, ozone_aqi, co_aqi)
        REFERENCES LiveReadingAQI(pm25_aqi, pm10_aqi, no2_aqi, ozone_aqi, co_aqi)
);
```

### Checking implementation by opening another GCP Cloud Shell:

After implementing the tables above, we opened another GCP Cloud Shell, connect to mysql and check for the tables. As shown in the image below, all tables indicated above were implemented and exist in the database:
<p align="center">
  <img src="../images/Database_Implementation/table_implementations.png" alt="Checking implementation by opening another GCP Cloud Shell" width="650">
</p>
<p align="center"><em>

## Advanced Query
In this section, we have performed 3 advanced queries as below.
### Which country has which cities?
```
SELECT co.country_name, c.name, c.population
FROM Country co
JOIN HasCity hc ON co.iso2 = hc.iso2
LEFT JOIN City c ON hc.city_id = c.city_id
ORDER BY co.country_name DESC, c.population DESC;
LIMIT 15;
```
As the title said, this query is used to group the cities with the same iso2 (country) together for convenience and in the future implementations. The top 15 result can be seen below. 

<p align="center">
  <img src="../images/Query_Results/city_country_group.png" alt="Which country has which cities!" width="650">
</p>
<p align="center"><em>

### Population Count per AQI Category
```
SELECT vc.category,
       SUM(c.population) AS people
FROM City c
JOIN AQISnapshot s ON s.city_id = c.city_id
JOIN AQISnapshotAQI sa ON sa.co_aqi = s.co_aqi 
	AND sa.ozone_aqi = s.ozone_aqi 
	AND sa.pm25_aqi = s.pm25_aqi AND sa.no2_aqi = s.no2_aqi
JOIN AQIValueCategory vc ON vc.aqi_value = sa.aqi_value
GROUP BY vc.category
ORDER BY people DESC;
```
This query is used to observe the population of the world that belongs in each AQI category (Moderate, Unhealthy, Good, etc).

<p align="center">
  <img src="../images/Query_Results/pop_count_per_category.png" alt="Population Count per AQI Category" width="650">
</p>
<p align="center"><em>

### AQI Category of Country
```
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
```
This query is used to determine the AQI category of each country by getting the average aqi_value of all the cities within the country.

<p align="center">
  <img src="../images/Query_Results/aqi_category_per_country.png" alt="AQI Category of Countries" width="650">
</p>
<p align="center"><em>

