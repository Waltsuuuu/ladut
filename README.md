# Ladut

Easy ski-trail updates for anyone skiing in Helsinki, Vantaa and Espoo. Save your favourite trails, see their latest condition and grooming reports at a glance, view trails on a map, and get one morning notification with the day’s trail situation.

**[Open Ladut](https://ladut.wheino.com/)**

## Using the app

1. Sign in with Google. A Ladut account is created automatically on your first visit.
2. Tap **Lisää latu** to find and add trails by name or area.
3. Read each trail’s condition and how many minutes, hours or days ago it was groomed. The exact condition-report date and time appear at the bottom of its card.
4. Tap **Kartta** to view the trail on an interactive map. Where route geometry is available, the map draws it; otherwise it clearly marks the trail’s location.
5. Open a trail’s gear button to choose morning, grooming and condition-change notifications, pause its notifications or remove it.
6. Open the header’s settings button to choose the morning delivery time and quiet hours, and enable notifications on your device.

Your saved trails and notification choices follow your Google account across devices. Notification permission is enabled separately on each device. If notifications are off, a card directs you to the settings gear where you can enable trail updates and the daily summary. Dismiss the card with its X button or a sideways swipe; it stays hidden for the current browser session. The interface is in Finnish.

### Notifications on iPhone

In Safari, open Ladut and choose **Share → Add to Home Screen**. Open the installed app, sign in, and enable notifications in its settings. Home-screen web notifications require iOS 16.4 or later.

App updates keep your existing home-screen installation. If an update is not visible, close and reopen Ladut; you do not need to add it to the Home Screen again.

The currently deployed morning notification is sent once a day after your selected time, in Finnish local time. It includes your selected trails even when conditions have not changed. Changing the time after today’s notification has been sent does not send another one that day.

Each trail also has switches for new grooming reports and condition changes. Change alerts wait during your saved quiet hours (22:00–07:00 Finnish time by default). Set the same start and end time to turn quiet hours off. Your daily summary keeps its chosen delivery time, including during quiet hours. A report already covered by your morning notification does not send a duplicate change alert.

### Local-time settings update (not deployed yet)

The repository version saves your device’s timezone when you edit the delivery time or quiet hours. This schedule follows your account across devices, including daylight saving changes. Existing schedules keep their timing until edited. When using a device in a different timezone, settings offer **Käytä tämän laitteen aikaa**. The settings text explains the daily trail message and quiet hours more briefly. See [account timezone scheduling](docs/morning-notifications.md#account-timezone-scheduling-not-deployed-yet) for migration and verification details.

### Reading trail reports

The cards show the latest reports supplied by the city, with condition and grooming timestamps kept separate. An old report is clearly marked; fetching it again does not make it newer. Reports older than 48 hours or past their source expiration receive a warning because the actual trail condition may have changed.

Coverage is based on the city’s Helsinki, Vantaa and Espoo trail catalogue. Some trails may have no recent report, and temporary source outages can affect updates.

### Trail weather and details (awaiting deployment)

The repository version adds expandable favourite cards. Tap the card to show or hide an icon-and-temperature weather strip and available skiing styles, lighting coverage and trail length. Scrolling does not toggle the card; map, settings and source links remain independent. The trail-name button also works with a keyboard.

Weather is an area-level Open-Meteo model estimate plus four future slots two hours apart, shown in Finnish local time. LIPAS supplies trail facts; missing facts are omitted. Lighting coverage does not mean the lights are currently on, and no lighting hours are assumed. Minimal provider/licence links stay beside the data, with exact source/fetch times on the time elements and source-link tooltips. Old-data warnings remain visible. These changes have been checked locally against real sources but have not been deployed to Hostinger. See [weather and trail details](docs/architecture.md#expandable-trail-weather-and-facts).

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
