# TripReel

A browser editor for silent travel videos. The initial project is a 30-second London–Jakarta example with 15 places and month-only dates. The full itinerary stays in `data/asia.json`, which git and the public build both leave out.

## Open on this Mac

Double-click **TripReel.command**. It opens the running studio or builds and launches the local site at http://127.0.0.1:5181/. Leave its Terminal window running while editing. Chrome on desktop is the tested browser. Use the same address and browser profile each time to see saved projects.

The site needs WebGL 2 for the map and WebCodecs with H.264 support for export. Rendering runs on the local device. There is no account, external database, paid mapping service, AI API or rendering backend.

## Make a video

1. First-time visitors see the 15-stop Asia demo play once, unless reduced motion is enabled. **Create my trip** opens a blank journey with destination search focused. Future visits resume the last saved project on that browser. Click the project name to switch projects or choose **Watch demo**. Editing the demo automatically creates a saved copy. Projects autosave to the browser's IndexedDB. Save JSON for a portable backup before changing device, clearing browser data or switching sites.
2. Type in **Add a destination** and press Enter for the first suggestion, or select another one. The field clears and stays ready for the next place. It also takes a latitude and longitude separated by a comma. Use **Drop pin** for a custom point. **Clear all** empties the journey, keeps the video settings and can be undone. Inspect its suggested name and country using the three-dot menu.
3. The vehicle above each stop is the arrival mode. Drag to reorder or use the arrows. The three-dot menu changes the name, coordinates, date, transport, route shape and colour. Reordering resets waypoints on connections that change.
4. Select a leg's destination, open **Edit map**, zoom with the wheel and click **Waypoints**. Click guide points in travel order and drag the orange handles. Clear old points before drawing a replacement. These paths illustrate travel and do not follow navigation data.
5. Drag the timeline to scrub. Space plays or pauses, arrow keys seek by one second and Command-Z undoes edits. Open **Timeline** for detailed playback. **Video settings** controls format, length, title, flags, dates (when available) and summary. Pacing adapts to the number of stops. Advanced settings includes 4:5, colours, distances, country highlighting and globe transitions.
6. Export a silent H.264 MP4 at 1080p and 60 fps. The browser checks the H.264 profile and frame rate. If the encoder rejects a format or fails during rendering, export tries 1080p30 and then 720p30. Target bitrates are 20, 12 and 8 Mbps respectively. Cancelling stops retries. A closed tab or lost GPU context requires a new export. Keep the tab open during export. On iPhone and iPad, tap **Save to Photos** and choose **Save Video** in the share sheet. If sharing is unavailable, tap **Download to Files**, open the MP4 in Files and use **Share → Save Video**. The default project name and filename are **2026 Recap** and **2026 Recap.mp4**. A custom project name also changes the filename.

On phones, switch between Journey, Preview and Settings. In Edit map, drag to rotate and pinch to zoom.

The simplified editor uses Satellite and automatic camera settings for playback and export. Stored projects retain hidden controls. To restore the full editor, set `VITE_FULL_CONTROLS=true` in `.env.local` and restart the development server or rebuild the site. Set `VITE_QUALITY_OPTIONS=true` to let people choose the resolution and frame rate. Both are build-time switches and do not protect a paid feature.

## Import

Paste one location per line or use this text format. A transport mode belongs to its destination. Month-only and full ISO dates are supported. Local place names use the GeoNames ASCII spelling plus a selection of islands and landmarks. Include the country to distinguish names. The importer reports unmatched places for correction.

```text
TRIP | Winter trip
START | London, United Kingdom
flight | Rome, Italy | 2026-01-10
train | Florence, Italy | 2026-01
END
```

Modes are flight, bus, car, train, ferry, bike (motorbike), bicycle, walk and helicopter. **Import** also opens project JSON with settings and waypoints. Imports create a separate project.

## Development

Use Node 24 or newer and npm. Run commands from this folder.

```sh
npm ci
npm run dev
npm test
npm run build
```

The static production bundle is in dist. For a local production preview, stop the development server and run npm run preview.

## Deploy

The app is static files. The site must be served over HTTPS, because browsers block video encoding without it, and from the root of a domain or subdomain. No deployment has been made.

With Docker on a server that already runs Nginx:

```sh
docker compose up -d --build
```

This serves the app on 127.0.0.1:8085. Point an HTTPS server block in the host's Nginx at it:

```nginx
location / {
    proxy_pass http://127.0.0.1:8085;
    proxy_set_header Host $host;
}
```

Without Docker, run npm run build, copy the contents of dist to the web root and reuse the rules in deploy/nginx.conf. Make sure compression is on for .tsv and .json, since they are the largest text files.

## Browser tests

The browser smoke tests use installed Chrome, an isolated test profile and a running local site. Run node tests/browser/flow.mjs for editor and 1080p export checks, node tests/browser/clear.mjs for clearing, inline search and export at phone size, node tests/browser/mobile.mjs for phone and tablet layouts, node tests/browser/export.mjs for the waypoint and import flow, and node tests/browser/full.mjs for the 30-second demo. Run `node tests/browser/fallback.mjs` with ffprobe installed to test unavailable formats, mid-export encoder failure and cancellation. node tests/browser/startup.mjs needs the private itinerary. Outputs go into qa. Override APP_URL for another port.

## Implementation

- src/engine.ts computes leg paths, timing, camera poses and repeat visits.
- src/atlas.ts projects local textures with Three.js and a custom shader.
- src/draw.ts draws vehicles, lines, place labels, country collection and statistics for both preview and export.
- src/export.ts uses Mediabunny and WebCodecs. src/project.ts checks imported JSON.
- reference contains the one-time Python and C++ source snapshot. The browser has no runtime dependency on it. tools/data.py regenerates the local place index and guided demo using the downloaded cities5000.txt in data. The generated assets are already included. Popular islands, beaches and parks that GeoNames omits are in public/landmarks.tsv.

## Satellite map assets

Production uses the checked-in files in `public/maps/layers-v1/` and `src/mapIndex.json`. Include both in every release. The normal browser and Docker builds need no Python tooling. Only when changing source imagery, run `python3 tools/prepare_maps.py` with Pillow and NumPy installed. Bump the layers directory version in the generator and `src/atlas.ts` when changing cached tiles.

The browser layers nearby 120-pixel-per-degree cells over the world map, then blends one detailed area using a precomputed coverage mask. It retains up to four grid cells and one detailed texture. Close-up images use their native size within GPU limits, with a 4096-pixel and 16-megapixel budget on touch screens. Optional tile failures leave the lower layers visible.

## Data and limits

Distances are rounded point-to-point great-circle estimates. Basemap resolution varies. Higher-resolution composites primarily cover the original Asia trip, and the rest of the world uses a global map. Some historical images have visible seams. Browser performance and video support vary by device. Mobile export has not been tested on physical devices.

- Satellite imagery from NASA EOSDIS GIBS Blue Marble and Landsat WELD annual true colour composites, including imagery from 2000. https://www.earthdata.nasa.gov/
- Country outlines from Natural Earth, 1:50m. https://www.naturalearthdata.com/
- City index derived from GeoNames cities5000, filtered and combined with demo coordinates. https://www.geonames.org/ under https://creativecommons.org/licenses/by/4.0/
- Flags from flag-icons under MIT, with the license in public/flags, and the original Flagcdn PNG collection. Transport artwork uses the original local icons and Lucide.
- Review attribution and redistribution terms before commercial distribution.
