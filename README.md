# Antin ladut

A personal ski trail app for Helsinki and Vantaa. Built for an iPhone user who wants favourite trails, a daily morning summary, and optional condition-change alerts.

## Status

Project foundation only: React starts and builds, TypeScript is strict, and CI checks the frontend. The initial screen explicitly shows that live trail data and notifications are not connected. The earlier visual exploration stays locally in the ignored `output/` directory.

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
npm run build
npm run format:check
```

`npm run preview` serves the production frontend locally. PHP and MySQL are not required for this initial frontend-only scaffold. Backend setup will be added when the first API is implemented.

## Structure

```text
src/app/          Application entry, composition, and global styles
server/           PHP backend; currently an architecture boundary only
docs/             Architecture, deployment notes, and implementation roadmap
.github/          CI and pull request template
```

As features land, keep their components, data mapping, and types together under `src/features/<feature>/`. Extract shared components only after there is a real second use. Avoid empty framework layers and premature dependencies.

## Planned behaviour

- Finnish interface with favourite trails and source update timestamps.
- Morning summary, initially 07:00 in `Europe/Helsinki`, including unchanged conditions.
- Optional alerts for new maintenance reports, condition changes, and closures.
- Quiet hours, duplicate suppression, and clear stale/unavailable states.
- iPhone home-screen installation and explicit notification permission.

No live data, push subscriptions, authentication, deployment, or automatic sending is implemented yet.

See [architecture](docs/architecture.md), [roadmap](docs/roadmap.md), and [Hostinger deployment](docs/deployment.md).
