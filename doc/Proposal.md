# <p align="center"> City-level Global Air Pollution Index</p>

## Project summary
As climate change is becoming irreversible, it’s important that everybody knows the current situation of the world’s pollution. Most recently, there was flooding in Nepal that was caused by a fallen glacier. Scientists have noted that a factor that led to this disaster was because of rising global temperatures and warming in the Himalayan region, which causes glaciers to melt and destabilize. 

With the complication of air pollution that leads to the complication of climate change in mind, we aim to create something that at least can visualize the current state of air pollution around the world. In some countries, it is foggy, dense, hard to breathe, while in others, the air is fresh and clean. This could lead to people having misconceptions about the actual state of the world or having ignorance because it simply doesn’t affect them. With this, at least the users can know what is going on and track the quality of different places.

## Creative Components:
We are intending to include these creative components in our web application:
1. **Interactive world map:** A good creative component that we are planning to implement for  our application is an interactive world map. The map will be divided into cities and display every city’s name and air pollution index. This will involve some level of engineering because we have to determine each city’s location and map it to the city’s air pollution index, which lies in a different data set, in order to provide a correct visualization of the global air pollution indices. Also, since the number of cities in the world and the range of the city sizes are enormous, we also need to find a way to automatically adjust the font size for each city such that the texts do not overlap or vanish. (See UI mockup below for an intended UI design of this feature)
2. **Semi-live daily update on pollution data:** These updates includes updates on pollutant measurements and their trends presented with line charts.

## Usefulness

Air pollution is one of the most severe environmental issues nowadays, yet people lack accessibility to a clear, global picture of air quality conditions. Our application addresses this gap by providing a city-level visualization for statistics of air pollution data across the world. With our application, users can explore, compare, and track air quality in cities they care about, whether it is their next vacation destination, their home country or where they are residing.

### Basic functions
1. The core of our application is an interactive world map where users can visually browse air quality conditions across thousands of cities simultaneously. Clicking any city will open a detailed panel displaying its Air Quality Index (AQI) and pollutants (PM2.5, PM10, e.t.c), historical trends and semi-live  updated readings pulled from the Open-Meteo API (see UI mock up below). 
2. Users can also use a search bar to filter by pollution severity level, region, or country to narrow the map’s focus.

### Simple features
1. Searching city by name
2. Viewing a city’s current AQI and pollutant breakdown
3. Color-coded map markers indicating pollution severity
4. Filter by AQI, pollutants, or regions

### Complex features
1. Interactive world map with auto-adjusted city labels to prevent overlap
2. Historical AQI trend per city, combining database queries.
3. Semi-live air quality updates buffered throughout the day and released on a daily cycle
4. Filtering cities by a certain set of characteristics. For example, AQI range, pollutant type, or region.

### Similar applications
There are applications similar to ours. We analyzed their overlap with our application and how our application stand out when comparing with these applications:
| Application name | Similarity | Our uniqueness |
| :-------------: |:-------------:| :-------------:|
| IQAir (iqair.com) | One of the most well-known air quality platforms. They both have an interactive map with search functions to read detailed information for each city.| (1) The world map web app is difficult to navigate with small size. (2) Web application is not focused on maintaining an interactive world map but also News, Shopping, e.t.c.|
| Windy.com | Offers a global pollution layer overlays on an interactive world map  | Windy.com is not designed for users to compare AQI statistics or view historical trends in a structured way. We offer the ability to also view historical trends and live update data in a structured and compact way|

In short, our application is a combination of:
1. A city-level interactive world map for visual global comparison
2. Historical trend data alongside semi-live readings in one unified view
3. A clean, accessible interface designed specifically focusing on air quality awareness.

## Realness
Following are the real datasets as baseline datasets for our application, as well as an API to update the data semi-live:

| Dataset Name | Source | Number of Entries | Size |
|:-------------:|:-------------:|:-------------:|:-------------:|
| Global Air Pollution Dataset | https://www.kaggle.com/datasets/hasibalmuzdadid/global-air-pollution-dataset?resource=download| $23.5 \times 10^3$ | $1.63$ MB |
| World Cities Dataset | https://simplemaps.com/data/world-cities | $50.2 \times 10^3$ | $5.08$  MB |

API (Open-Meteo): https://open-meteo.com/en/docs. URL API usage:
<div style="display: flex; justify-content: center;">

<div style="
    border: 2px solid #555;
    padding: 15px;
    border-radius: 8px;
    background-color: #9feccd;
    text-align: center;
    max-width: 650px;
    color: blue;
">
https://air-quality-api.open-meteo.com/v1/air-quality?latitude={latitude}&longitude={longitude}&hourly={list of pollutants}
</div>

</div>

An example of the API query usage for the case where latitude=52.52, longitude=13.41, list of pollutants = {pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,ozone} is as below:
API (Open-Meteo): https://open-meteo.com/en/docs. URL API usage:
<div style="display: flex; justify-content: center;">

<div style="
    border: 2px solid #555;
    padding: 15px;
    border-radius: 8px;
    background-color: #9feccd;
    text-align: center;
    max-width: 500px;
    color: blue;
">
https://air-quality-api.open-meteo.com/v1/air-quality?latitude=52.52&longitude=13.41&hourly=pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,ozone 
</div>

</div>

This is the response of the API query above:
<div style="text-align: center;">
    <figure>
        <img src="../images/OpenMeteoAPIResponse.png" alt="Centered Image" width="650">
        <figcaption><em>Figure 1. Response of Open-Meteo API with query where latitude = 52.52, longitude=13.41, and list of pollutants is pm10, pm2_5, carbon_monoxide, nitrogen_dioxide, ozone. The returning format is JSON. </em></figcaption>
    </figure>
</div>