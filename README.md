# Antin ladut

A personal ski trail app for Helsinki and Vantaa. Built for an iPhone user who wants favourite trails, a daily morning summary, and optional condition-change alerts.

## Status

Trail management is implemented: search the checked-in city catalogue, add/remove favourites, undo the last removal, and manage notification choices per trail. Preferences persist in this browser using validated, versioned local storage. Live conditions and push delivery are not connected yet, and the interface says so explicitly. The earlier visual exploration stays locally in the ignored `output/` directory.

## Stack

- React + TypeScript + Vite for the frontend.
- PHP 8.2+ for the API, source fetching, and Web Push delivery.
- MySQL/MariaDB on Hostinger for preferences, subscriptions, cached reports, and delivery state (planned).
- Hostinger cron for source refreshes, morning summaries, and change alerts.
- Production frontend is static: no Node server or VPS required.

## Development

Use Node 24 LTS (`nvm use` if available) and npm.

```sh
npm ci
npm run dev
```

```sh
npm run typecheck
npm test
npm run build
npm run format:check
```

`npm run preview` serves the production frontend locally. PHP and MySQL are not required for local trail management. Backend setup will be added when the first API is implemented.

## Structure

```text
src/app/          Application entry, composition, and global styles
src/features/trails/ Catalogue, preference model, storage hook, picker, and trail cards
scripts/          Explicit catalogue refresh command
server/           PHP backend; currently an architecture boundary only
docs/             Architecture, deployment notes, and implementation roadmap
.github/          CI and pull request template
```

As features land, keep their components, data mapping, and types together under `src/features/<feature>/`. Extract shared components only after there is a real second use. Avoid empty framework layers and premature dependencies.

## Trail management

- Search by trail/area name with accent-insensitive matching and filter by city.
- Add each trail once; remove it and undo the last removal with its settings intact.
- Independently select morning-summary inclusion, maintenance alerts, and condition/closure alerts for every trail.
- Pause all notifications for a trail without losing its individual choices.
- Set a shared morning-summary time (07:00 by default, Helsinki time).
- Persist choices in this browser, with a visible warning if storage is unavailable or invalid. Clearing browser data clears these preferences; other browsers and devices do not share them.

The picker uses a compact snapshot of 154 source entries retrieved on 2026-12-02 from the city's [Service Map API](https://api.hel.fi/servicemap/v2/unit/?service=191&municipality=helsinki,vantaa&page_size=1000). It includes source IDs, Finnish names, and municipality only, without condition reports. Municipal service ownership can include trails outside city boundaries. `npm run catalogue:update` refreshes the snapshot explicitly; review changes before committing. Source changes are not fetched automatically by the app yet.

Notification controls save preferences only. They do not request iPhone notification permission, subscribe a device, or schedule a delivery. These preferences will be synchronized to the PHP backend during the private-device/push milestone.

## Planned behaviour

- Finnish interface with favourite trails and source update timestamps.
- Morning summary, initially 07:00 in `Europe/Helsinki`, including unchanged conditions.
- Optional alerts for new maintenance reports, condition changes, and closures.
- Quiet hours, duplicate suppression, and clear stale/unavailable states.
- iPhone home-screen installation and explicit notification permission.

No live data, push subscriptions, authentication, deployment, or automatic sending is implemented yet.

See [architecture](docs/architecture.md), [roadmap](docs/roadmap.md), and [Hostinger deployment](docs/deployment.md).
