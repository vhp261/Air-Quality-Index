# <p align="center"> City-level Global Air Pollution Index</p>

## Project summary
As climate change is becoming irreversible, it’s important that everybody knows the current situation of the world’s pollution. Most recently, there was flooding in Nepal that was caused by a fallen glacier. Scientists have noted that a factor that led to this disaster was because of rising global temperatures and warming in the Himalayan region, which causes glaciers to melt and destabilize. 

With the complication of air pollution that leads to the complication of climate change in mind, we aim to create something that at least can visualize the current state of air pollution around the world. In some countries, it is foggy, dense, hard to breathe, while in others, the air is fresh and clean. This could lead to people having misconceptions about the actual state of the world or having ignorance because it simply doesn’t affect them. With this, at least the users can know what is going on and track the quality of different places.

## Creative Components:
We are intending to include these creative components in our web application:
1. **Interactive world map:** A good creative component that we are planning to implement for  our application is an interactive world map. The map will be divided into cities and display every city’s name and air pollution index. This will involve some level of engineering because we have to determine each city’s location and map it to the city’s air pollution index, which lies in a different data set, in order to provide a correct visualization of the global air pollution indices. Also, since the number of cities in the world and the range of the city sizes are enormous, we also need to find a way to automatically adjust the font size for each city such that the texts do not overlap or vanish. (See UI mockup below for an intended UI design of this feature)
2. **Live hourly update on pollution data:** These updates includes updates on pollutant measurements and their trends presented with line charts.

## Usefulness

Air pollution is one of the most severe environmental issues nowadays, yet people lack accessibility to a clear, global picture of air quality conditions. Our application addresses this gap by providing a city-level visualization for statistics of air pollution data across the world. With our application, users can explore, compare, and track air quality in cities they care about, whether it is their next vacation destination, their home country or where they are residing.

### Basic functions
1. The core of our application is an interactive world map where users can visually browse air quality conditions across thousands of cities simultaneously. Clicking any city will open a detailed panel displaying its Air Quality Index ($AQI$) and pollutants ($PM2.5, PM10$, e.t.c), historical trends and live  updated readings pulled from the Open-Meteo API (see UI mock up below). 
2. Users can also use a search bar to filter by pollution severity level, region, or country to narrow the map’s focus.

### Simple features
1. Searching city by name
2. Viewing a city’s current AQI and pollutant breakdown
3. Color-coded map markers indicating pollution severity
4. Filter by AQI, pollutants, or regions

### Complex features
1. Interactive world map with auto-adjusted city labels to prevent overlap
2. Historical AQI trend per city, combining database queries.
3. live air quality updates buffered throughout the day and released on an hourly cycle
4. Filtering cities by a certain set of characteristics. For example, AQI range, pollutant type, or region.

### Similar applications
There are applications similar to ours. We analyzed their overlap with our application and how our application stand out when comparing with these applications:
| Application name | Similarity | Our uniqueness |
| :-------------: |:-------------:| :-------------:|
| IQAir (iqair.com) | One of the most well-known air quality platforms. They both have an interactive map with search functions to read detailed information for each city.| (1) The world map web app is difficult to navigate with small size. (2) Web application is not focused on maintaining an interactive world map but also News, Shopping, e.t.c.|
| Windy.com | Offers a global pollution layer overlays on an interactive world map  | Windy.com is not designed for users to compare AQI statistics or view historical trends in a structured way. We offer the ability to also view historical trends and live update data in a structured and compact way|

In short, our application is a combination of:
1. A city-level interactive world map for visual global comparison
2. Historical trend data alongside live readings in one unified view
3. A clean, accessible interface designed specifically focusing on air quality awareness.

## Realness
Following are the real datasets as baseline datasets for our application, as well as an API to update the data live:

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

## Functionality
In this section, we will be presenting our idea on the list of functionalities that our application would include in the first subsection. For the second subsection, we would like to introduce a low-fidelity UI Mock Up of our 2 main pages: the Homepage (Interactive Map and Filters), and the city detail page.

### List of intended functionalities
1. **Interactive air quality view:** The user would submit a query when clicking a city on the interactive map with {country, city} data to retrieve and display detailed pollution statistics ($AQI$, $PM2.5$, $PM10$, $NO_2$, $O_3$, $CO$) for that specific city.
2. **Live air quality logging:** The server would query the Open-Meteo API for each city using {longitude, latitude, list of pollutants} throughout the day, buffering results and flushing them to the database **hourly**, inserting records with {city_id, timestamp, $PM2.5, PM10, NO_2, O_3, CO, AQI$} where (city_id, timestamp) forms the primary key. There are $2$ main reasons for an "hourly" interval of these live data updates:(1) Open-Meteo API response are usually hourly updated (2) Previous studies [2][3][4] suggested that hourly monitoring of air pollutants and AQI are essentials since they significantly fluctuate between hours.
3. **Filter and sort cities:** The user would submit a form when applying a filter on the map with {AQI range, pollutant type, region} to narrow down which cities are displayed, and sorts results by {AQI value, city name, country}.
4. **Historical trend query:** The user would submit a query when selecting a city and a time range with {city, start_date, end_date} to retrieve and display historical AQI records for that city as a trend chart.

### Low-fidelity UI Mock up

<div style="text-align: center;">
    <figure>
        <img src="../images/UI/Mock up/CS411_Home_WorldMap.png" alt="Centered Image" width="650">
        <figcaption><em>Figure 2. Home page/World Map page. The dots are just drawn as examples. The meaning of the grid is that we will use longitude and latitude to map real locations of cities onto the interactive map. The map drawing in the figure is temporarily from pngtree [1] for mock up purposes only. We will render the interactive map when we implement our application. </em></figcaption>
    </figure>
</div>

<div style="text-align: center;">
    <figure>
        <img src="../images/UI/Mock up/CS411_CityDetailPage.png" alt="Centered Image" width="650">
        <figcaption><em>Figure 3. City Details page with trends of pollutants interpretted as line charts and live-updated pollutants measurement. A compact representation of a city's air quality.</em></figcaption>
    </figure>
</div>

## Project work distribution
We will be dividing our work into $6$ main parts:
1. Database Conceptual Model
2. User Interface Implementation
3. Functionality 1: Interactive air quality view
4. Functionality 2: Live air quality logging
5. Functionality 3: Filter and sort cities
6. Functionality 4: Historical trend query

Following are the work distribution among our teammates:
1. Nhat (nhatb2): Database Conceptual Model and Functionality 2
2. Bill (billn2): User Interface Implementation + Functionality 1
3. Duy Anh (dahong2):
4. Hoang (vhphan2): 

## References

[1] PNG Tree. Planet Earth Map With Grid Coordinates Meridians And Parallels Vector Premium Template. PNG Tree. https://pngtree.com/freepng/planet-earth-map-with-grid-coordinates-meridians-and-parallels-vector_10962641.html

[2] Son, Ji-Young, and Michelle L Bell. “The relationships between short-term exposure to particulate matter and mortality in Korea: Impact of particulate matter exposure metrics for sub-daily exposures.” Environmental research letters : ERL [Web site] vol. 8,1 (2013): 014015. doi:10.1088/1748-9326/8/1/014015 

[3] Yorifuji, T., Suzuki, E. & Kashima, S. Hourly differences in air pollution and risk of respiratory disease in the elderly: a time-stratified case-crossover study. Environ Health 13, 67 (2014). https://doi.org/10.1186/1476-069X-13-67

[4] Zhang, W., Ruan, Y. & Ling, J. Short term effects of changes in air pollutant concentrations during peaks traffic hours on hospitalization for respiratory diseases. Sci Rep 15, 25466 (2025). https://doi.org/10.1038/s41598-025-10532-x