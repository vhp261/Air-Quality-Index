# API Endpoints

## Cities

| Method | Path | Use |
|---|---|---|
| GET | `/api/cities` | List cities with current AQI. Powers the map, search, filters, and sorting |
| GET | `/api/cities/{id}` | One city's info, latest reading, and baseline AQI (detail page) |
| GET | `/api/cities/{id}/snapshots` | The Kaggle baseline data for a city |
| GET | `/api/cities/{id}/readings` | Past hourly readings for a time range (trend chart) |
| GET | `/api/cities/{id}/readings/latest` | The newest live reading |

## Countries

| Method | Path | Use |
|---|---|---|
| GET | `/api/countries` | List countries |
| GET | `/api/countries/{iso2}` | One country |
| GET | `/api/countries/cities` | Which country has which cities, top 15 by country name then population (Query 1) |
| GET | `/api/countries/aqi` | Average AQI and category per country (Query 3) |

## AQI Categories

| Method | Path | Use |
|---|---|---|
| GET | `/api/categories/population` | People living in each AQI category (Query 2). |
| GET | `/api/categories` | Planned. The six AQI bands with ranges and colors, used to color map markers |

## Users and Favorites

| Method | Path | Use |
|---|---|---|
| POST | `/api/users` | Sign up |
| POST | `/api/sessions` | Log in |
| DELETE | `/api/sessions` | Log out |
| GET | `/api/users/me` | Get the logged-in user |
| GET | `/api/users/me/favorites` | List my favorite cities with current AQI |
| PUT | `/api/users/me/favorites/{city_id}` | Add a favorite |
| DELETE | `/api/users/me/favorites/{city_id}` | Remove a favorite |

Only `/api/users/me/*` requires login. Everything else is public.
