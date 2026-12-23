# Live Real Estate Exhibition

[Open the public exhibition](https://mohammadmamdouhgt.github.io/Real-Estate-LiveExhibition/)

The public tour uses the sample catalogue in English and Arabic. Visitors can enter both halls and all 38 booths without signing in. Live company data remains available through the local server.

## Publishing updates

Each push to `main` runs [Publish exhibition](https://github.com/MohammadMamdouhGT/Real-Estate-LiveExhibition/actions/workflows/pages.yml). It tests the project, rebuilds the public tour from source, publishes the output to `gh-pages` and requests a Pages build. The public URL stays the same. Keep the Pages source set to `gh-pages` at the root. The branch holds generated files only.

Edit the web source, assets or sample catalogue and push those changes to `main`. Local files and edits in the separate Unity project do not sync automatically. To check the static build locally, run `npm install` and `npm run build:pages`, then serve `_site/` with a local HTTP server. Keep tokens and private data out of the public repository.

This is a separate browser walkthrough of the Dubai exhibition. The included build runs without Unity. It reads the production catalogue used by Real Estate Booths. The original project and the earlier walkthroughs are independent.

## Choose a tour

**Preview** works without an account. Run the launcher and choose **Tour all 38 booths with sample data**. It opens a separate, labeled demonstration with 38 companies and 114 sample projects. The optional standalone file **Live Real Estate Exhibition - Tour Preview.html** opens directly in a desktop browser. Build it with `node tools/preview.mjs` from a clone. Neither preview requests production data.

**Live** uses your own authorized Flutter session. The 38 booths stay walkable even if the API supplies fewer companies.

## Open on Windows

1. If you received the ZIP file, extract the whole folder. Double-click **Start Live Real Estate Exhibition.cmd**. Leave its console open while visiting the halls. It uses the Codex desktop Node runtime on this PC, or Node.js 22.12 or later on PATH.
2. Open [the local exhibition](http://127.0.0.1:47338/) if your browser did not open automatically. Use an up-to-date browser with WebGL 2.
3. For live data, enter your authorized **Flutter session token** in the masked field. A raw token or a value beginning with `Bearer ` works. This is the same access token used by the Unity real API playtest. It is not your account password. Request a current session token from your Flutter or backend team if you do not have one. Keep credentials out of chat, the command line and project files.
4. Open **Directory** to see the number of companies, projects and company films supplied by the API. Use **Refresh** to check now. Choose **Load changes** to reopen the halls with new data. To change the token, choose **Sign out**.
5. Close the server window to stop the exhibition. The local server also shuts down after an hour without requests. Reopen the launcher to start again.

## Open on iPhone or iPad

Open the published HTTPS link in Safari with WebGL 2 enabled. The standalone HTML file is intended for desktop browsers. The hosted tour loads assets as needed and adapts to portrait or landscape orientation. You can also use **Share** and **Add to Home Screen** in Safari.

Tap the speaker in the character picker to hear the opening flight. The tour starts muted on first use. Tap the gear for language, look sensitivity and walking speed. Switch on **Lower rendering resolution** if movement is slow. The sliders icon opens sound settings directly.

## Choose a character and visit the booths

The tour adapts its 3D resolution and lighting workload to sustained frame times. It restores detail after performance stabilizes. These changes leave the interface, visitor textures and number of visitors intact. The optional **Lower rendering resolution** setting puts a tighter cap on the drawing buffer.

The eight original crowd textures and seven playable or additional character textures use the supplied PNG files. Both receptionists use lossless PNGs at Unity’s 1024-pixel import limit. The tour loads each shared crowd texture once and reuses it across people with the same model.

- Choose **Solo view** for first person or select a portrait under **Men** or **Women**. The six characters use the supplied visitor rigs, badges and animations. Press **C** or use **Character** to switch while walking.
- The camera follows from behind and moves to eye level in tight spaces or for a screen close-up. The tour starts with a flight over Dubai toward Gate 1. Miso waves at the entrance. Finishing or skipping the flight leaves you stationary on the carpet until you move.
- Tap Miso’s transparent balloon to call the guide. Tap the return arrow to bring Miso back. Open the map or directory and choose **Guide me** for a guided walk.
- Tap the radar or press **B** to open both floor plans. Select a booth to see its route and walking distance. Choose **Overview**, **Guide me** or **Enter**. The magnifier or **/** opens search directly.
- A full hall has 35 independently moving visitors. Twelve to 35 walkers appear per hall according to occupancy. Receptionists work at assigned booths and the two forums. Some stationary guests talk in pairs.
- The booths use the saved counter, seating, letter removal and display edits from the supplied Unity assets plus custom signs, banners, screen housings and interactive WebGL controls. Collision boxes approximate curved furniture. The company banner at 15 and 34 sits 35 cm farther back to clear the walking path. The aisle stone uses diffuse light and soft shading without a mirror pass.


- Walk with WASD, the arrow keys or the touch joystick. Drag right to look right and upward to look up. Use one thumb on the joystick and the other to look around.
- Tap **Fast walk** (the double chevron under the top controls) to switch speeds. Hold **Shift** for a temporary boost. Both work in Solo and character views, inside booths and on guided walks.
- Select **Hall 1** or **Hall 2**, or press **1** or **2**. Open **Directory** with **E** and search by company, project, place, design or booth number. Select **Enter**, **Guide me** or **Overview**.
- Press **P** inside a booth to browse its projects. Click the wall to inspect a project. Tap a photo to enlarge it. Use the arrows or swipe through photos and choose **Go to display** to see the selection in the booth. Nearby screens advance every eight seconds.
- Select the kiosk screen to play its film or press **Start exploring** directly below it to browse projects. The **Company** tab displays supplied profile details and the company video when available. A project's **Play film** button appears when the project has its own video URL. Videos start muted.
- The model tables show illustrative architectural miniatures from the booth designs. They are separate from the API's property photos and videos.
- The language control switches between English and Arabic. Names and descriptions use the alternate text when supplied.

## Sound

Use **M** or the speaker to toggle audio. The sound panel has seven levels for master volume, music, crowd, effects, footsteps, Miso and greetings, and videos. Preferences are saved when the browser allows it. Videos have their own mute button.

The web project includes all 124 Unity recordings. The music and crowd loops are lower-rate mono versions of the same full-length recordings. The other 122 audio files match the original files. Recorded company names are matched by name in either language. Unrecognized live companies use a generic greeting.

## What the catalogue controls

The server sends authenticated GET requests to `https://gulfterminal.com/APi3DShow/api/Companies/v1/GetCompanies`. It uses the first 38 entries in response order and Unity's compact placement rules within each group of 19. For example, a two-company response occupies booths 02 and 03. Both halls stay walkable. Unassigned booths have no company profile or film. The guided tour prioritizes assigned booths.

Each project's gallery combines the cover, image URLs and published unit covers. For short galleries, an on-demand GET to `https://gulfterminal.com/APi3DShow/api/Companies/v1/UnitTypes/{id}` can add one matching photo. If no company film URL is supplied, the kiosk identifies and plays the shared exhibition intro. Missing or inaccessible media may leave an unavailable image or video. No demo companies or invented projects fill gaps.

The viewer checks for updates every minute while visible. A failed refresh keeps the current view. A session can expire on the API, or after 20 minutes without local session requests. Sign in again with a current token if prompted.

## Local connection

The server listens on 127.0.0.1 only. The app keeps the token in server memory and gives the browser an opaque, HTTP-only session cookie. The local sign-in sends the token to the server on this PC. Only the two production API endpoints receive it upstream. The viewer performs no production writes, visit reporting or Flutter events. It does not read the Unity Editor's saved credentials.

Catalogue media is streamed separately without authorization headers or cookies. The viewer supports public HTTPS media on standard ports with a public IPv4 address. Legacy HTTP links on gulfterminal.com are upgraded to HTTPS. Third-party HTTP links, private hosts, direct IP addresses and unsupported media types are skipped. Video playback and seeking depend on browser codecs and server range support. Live mode requires an internet connection and valid API access.

## Source and validation

The bundled files in **dist** are ready to use. The **server** folder contains the catalogue mapping, HTTPS transport and local session service. The **src** folder contains the interface and 3D experience. Prepared art and libraries are in **assets** and **vendor**. Fixed demo content is under **preview**. The optional art conversion scripts require the original Unity asset folder and additional tooling such as sharp. The included build and normal source rebuild work without them.

Run `"Start Live Real Estate Exhibition.cmd" --test` from this folder in Command Prompt to check booth paths, media mapping, placement, refresh, logout and session isolation with synthetic data. The tests make no production requests. To rebuild with Node.js 22.12 or later, run `npm install`, `npm test` and `npm run build`. Use `npm start` for a console server. Open the loopback address above.

## Credits

Exhibition art, characters, audio and the fallback film come from the supplied project. The loading screen shows the Forum and Media Lounge in Hall 2. The sign-in page uses a skyline view from the earlier Dubai walkthrough. Street and building geometry in src/district/city.json uses [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) data under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Poly Haven supplied the CC0 textures [Marble 01](https://polyhaven.com/a/marble_01), [Wood Table 001](https://polyhaven.com/a/wood_table_001) and [Granite Tile 02](https://polyhaven.com/a/granite_tile_02). Three.js and Manrope license notices are included in vendor. The preview assets are for demonstration. Company names and marks belong to their respective owners.
