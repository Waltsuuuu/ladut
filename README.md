# Ladut

Easy ski-trail updates for anyone skiing in Helsinki, Vantaa and Espoo. Save your favourite trails, see their latest condition and grooming reports at a glance, expand a card for weather and trail details, view routes on a map, and get one daily notification with your chosen trails’ situation.

**[Open Ladut](https://ladut.wheino.com/)**

## Using the app

1. Sign in with Google. A Ladut account is created automatically on your first visit.
2. Tap **Lisää latu** to find and add trails by name or area.
3. Read each trail’s condition and how many minutes, hours or days ago it was groomed. The exact condition-report date and time appear at the bottom of its card.
4. Tap a trail card to expand its weather forecast, skiing styles, lighting coverage and length where available. Tap again to close it; scrolling leaves it unchanged.
5. Tap **Kartta** to view the trail on an interactive map. Where route geometry is available, the map draws it; otherwise it clearly marks the trail’s location.
6. Open a trail’s gear button to choose morning, grooming and condition-change notifications, pause its notifications or remove it.
7. Open the header’s settings button to choose the morning delivery time and quiet hours, and enable notifications on your device.

Your saved trails and notification choices follow your Google account across devices. Notification permission is enabled separately on each device. If notifications are off, a card directs you to the settings gear where you can enable trail updates and the daily summary. Dismiss the card with its X button or a sideways swipe; it stays hidden for the current browser session. The interface is in Finnish and uses the same dark appearance regardless of your device’s light or dark setting.

### Favourites view

The funnel beside refresh opens ordering and city filtering. Choose **Oma järjestys** and drag the grips or use the arrows to arrange all your favourites; that order follows your account. Other choices show the nearest trails, latest completed grooming or best current reported condition while preserving your manual order. The selected view stays in this browser. **Nollaa** returns to manual order and all cities without changing favourites or notification choices.

View selections and reset stay in the funnel dialog; the home view has no filter explanation panels, selection labels or active-filter highlight. Location status, accuracy and retry controls appear in the dialog when nearest-first is selected. Trail-specific warnings and source timestamps remain on the cards.

Nearest-first asks for location only when you select it or press **Käytä sijaintia** / **Päivitä sijainti**. Reloading a saved nearest view waits for that action. Your position stays on the page, expires after ten minutes and is not sent to Ladut. Distances are approximate straight-line distances to city catalogue points. If location is unavailable, the list keeps your manual order. Old or missing reports follow current reports in the report-based modes. See [ordering and data details](docs/architecture.md#favourites-ordering-and-filtering).

### Notifications on iPhone

In Safari, open Ladut and choose **Share → Add to Home Screen**. Open the installed app, sign in, and enable notifications in its settings. Home-screen web notifications require iOS 16.4 or later.

App updates keep your existing home-screen installation. If an update is not visible, close and reopen Ladut; you do not need to add it to the Home Screen again.

The daily notification is sent once a day after your selected time in your account’s saved timezone. It includes your selected trails even when conditions have not changed. Changing the time or timezone does not resend a summary already delivered during the current local day.

Each trail also has switches for new grooming reports and condition changes. Change alerts wait during your saved quiet hours (22:00–07:00 by default). Set the same start and end time to turn quiet hours off. Your daily summary keeps its chosen delivery time, including during quiet hours. A report already covered by your morning notification does not send a duplicate change alert.

### Notification schedules

Editing the delivery time or quiet hours saves the timezone of the device you are using. The schedule follows your account across devices and handles daylight saving changes. Existing schedules keep their timing until edited. If you open settings on a device in a different timezone, **Käytä tämän laitteen aikaa** switches the schedule to that device’s time. Travelling or opening the app alone does not change it.

The daily message covers the trails you include in their own settings. Quiet hours delay condition and grooming alerts; the daily message still uses its chosen delivery time. See [scheduling details](docs/morning-notifications.md#account-timezone-scheduling).

### Reading trail reports

The cards show the latest reports supplied by the city, with condition and grooming timestamps kept separate. An old report is clearly marked; fetching it again does not make it newer. Reports older than 48 hours or past their source expiration receive a warning because the actual trail condition may have changed.

Coverage is based on the city’s Helsinki, Vantaa and Espoo trail catalogue. Some trails may have no recent report, and temporary source outages can affect updates.

### Weather and trail details

Tap a favourite card to show or hide a simple weather strip: the current temperature and weather icon, followed by four forecast slots two hours apart. The expanded card also shows available skiing styles, lighting coverage and trail length. Unknown details are omitted. The map, settings and source links work independently, and the trail-name button supports keyboard navigation.

Open-Meteo supplies area-level weather-model estimates and forecasts, displayed in Finnish local time. These are not measurements from the trail or a prediction of trail condition. LIPAS supplies trail facts. Lighting coverage describes which parts have lights; it does not mean they are currently on, and no operating hours are assumed. Small provider and licence links remain beside the data. Exact weather/source times are available on time elements and source-link tooltips; old-data warnings stay visible. See [data sources and freshness](docs/architecture.md#expandable-trail-weather-and-facts).

## Local development

### Stack and requirements

- React, strict TypeScript and Vite.
- Node.js 24 LTS and npm (`.nvmrc` is included).
- PHP 8.2+ with curl, mbstring, OpenSSL and PDO, plus Composer.
- MySQL/MariaDB for accounts, saved preferences and notification delivery records.

The production frontend is static. PHP serves the API and sends Web Push notifications; Hostinger cron runs the morning and change-alert workers. No production Node server or VPS is required.

### Install and run

```sh
nvm use
npm ci
composer install --working-dir=server --no-dev --no-interaction --prefer-dist
```

Start the API:

```sh
npm run dev:api
```

In another terminal, start the frontend:

```sh
npm run dev
```

Open the URL printed by Vite. Requests to `/api` are proxied to PHP at `127.0.0.1:8080`. `npm run preview` serves the production build locally with the same API proxy.

Account features require database migrations and private configuration based on [server/config.example.php](server/config.example.php). Google sign-in also requires an OAuth client and matching callback configuration; notifications require VAPID keys. See the [account and notification setup guide](docs/notifications-setup.md) and [morning scheduler guide](docs/morning-notifications.md). The UI checks the device API before showing saved trails.

Private configuration, credentials and runtime storage are excluded from Git and belong outside the public web root. No private values belong in `VITE_*` variables, which are included in the frontend build.

### Checks

```sh
npm run build
npm test
npm run check:php
npm run test:php
npm run test:details
npm run test:devices
npm run test:auth
npm run test:morning
npm run test:changes
npm run format:check
```

CI also runs the device and scheduler tests against an isolated MySQL database. The authentication tests use mocked Google responses; real Google sign-in and iPhone notification delivery are separate integration checks.

### Repository layout

```text
src/app/              App composition, shared UI and styles
src/features/trails/  Trail search, cards, preferences and report handling
src/features/device/  Google sign-in, account sync and device notifications
src/features/morning/ Morning-summary response validation
server/               PHP API, source adapter, storage, scheduler and tests
public/               App icons, background image, manifest and service worker
scripts/              Build packaging, PHP checks and catalogue refresh
docs/                 Architecture and operational guides
```

### Deployment

```sh
npm run package:hostinger
```

This creates a ZIP under `output/` containing the built frontend and PHP backend dependencies. It excludes credentials and runtime data. Follow the [Hostinger deployment guide](docs/deployment.md) for directory layout, private configuration, migrations and updating an existing installation.

## Documentation

- [Architecture and report freshness](docs/architecture.md)
- [Google sign-in and device notifications](docs/notifications-setup.md)
- [Morning delivery and scheduling](docs/morning-notifications.md)
- [Grooming and condition-change alerts](docs/change-notifications.md)
- [Deployment](docs/deployment.md)
- [Roadmap](docs/roadmap.md)
- [Issue log](docs/issues.md)
- [Visual assets](docs/visual-assets.md)

## Data source

Trail information comes from the [City of Helsinki Service Map](https://servicemap.hel.fi/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The app normalizes selected fields and timestamps for display. See the [source terms](https://www.hel.fi/palvelukarttaws/restpages/index_en.html).

The picker uses a catalogue snapshot; live condition reports are fetched separately through the PHP API. Developers can refresh the catalogue with `npm run catalogue:update`.

Maps use Service Map locations, linked [LIPAS](https://www.jyu.fi/fi/liikunta/yhteistyo/lipas-liikunnan-paikkatietojarjestelma) route data under CC BY 4.0, and [OpenStreetMap](https://www.openstreetmap.org/copyright) basemap tiles. A mapped route does not indicate which segments were recently groomed. See [map architecture](docs/architecture.md#compact-cards-and-in-app-maps) for provider and fallback details.

Weather data: [Open-Meteo](https://open-meteo.com/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The app rounds temperatures, selects two-hour forecast slots and formats source data for display.
