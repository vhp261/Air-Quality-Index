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