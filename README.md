<div align="center">

# CamZen

Safer night walks around Camden, London

![TanStack Start](https://img.shields.io/badge/TanStack_Start-React-FF4154?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![MapLibre GL](https://img.shields.io/badge/MapLibre_GL-396CB2?logo=maplibre&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?logo=tailwindcss&logoColor=white)
![Built with Lovable](https://img.shields.io/badge/Built_with-Lovable-FF5C8A)

</div>

CamZen is a walking map for Camden at night. For each journey it shows the fastest route next to a safer alternative, then scores every 50 m of both using street lighting, reported crime, nearby Safe Havens that are still open, and road noise.

![CamZen demo](docs/camzen-demo.gif)

The demo follows a walk from UCL to Camden Town after dark. The fast route runs past more reported incidents, while the safer one adds about five minutes. Partway through, "I feel followed" sends the walker to the nearest Safe Haven that is open at that hour.

## What it does

- Compares the fastest and safer route for five Camden places: UCL, Camden Town, King's Cross, Euston and Kentish Town. Segments are coloured green, amber or red by score.
- Lets you choose a departure time between 6pm and 4am. Safe Havens are checked against their opening hours, so the map changes as the night goes on and they close.
- Guides you to the closest open Safe Haven when you tap "I feel followed". You can also share your live location with a trusted contact.
- Adds map layers for street lights, crime hotspots, bike theft, road noise, steps and police stations.
- Takes free-text community reports (broken lighting, a blocked pavement, a broken lift and so on). An AI model sorts each one into a category and severity.
- Has safety profiles for pedestrians, wheelchair users, cyclists and people sensitive to noise or crowds. Each profile changes how much lighting, crime and Safe Havens count.
- Includes a light and dark theme, plus a built-in demo you start with the play button.

![Street lighting across Camden at night](docs/street-lighting.png)

![All data layers switched on](docs/all-layers.png)

## How routes are scored

`src/lib/routeScoring.ts` cuts each route into 50 m pieces. For each piece it counts:

- lamp wattage within 25 m
- crime incidents within 75 m, with extra weight for theft from the person and robbery
- distance to the nearest Safe Haven that is open at the departure time
- the loudest road noise reading within 40 m

Your profile sets the weights. Routes come from OSRM and are cached in `src/data/routes.json` by `scripts/cacheRoutes.ts`, so the app makes no routing calls when it runs.

## Data

The cleaned datasets are GeoJSON files in `public/data/`, and the app loads them at startup:

| File | Contents |
| --- | --- |
| `street-lights.geojson` | Street lamps with wattage and street name |
| `crime-hotspots.geojson` | Reported crime counts by location |
| `bike-theft-hotspots.geojson` | Bike theft locations |
| `road-noise.geojson` | Road noise levels in dB |
| `steps.geojson` | Steps on footpaths |
| `safe-havens.geojson` | Safe Havens and their opening hours |
| `police-stations.geojson` | Police stations |

## Running locally

You need Node.js.

```sh
npm i
npm run dev
```

Run the tests with `npm test`.

The community report features call Lovable's AI gateway and need `LOVABLE_API_KEY` set on the server. The map and routing work without it.

## Built with

TanStack Start, React, TypeScript, Tailwind CSS and MapLibre GL. The project is connected to [Lovable](https://lovable.dev), so commits to `main` sync back to the editor.
