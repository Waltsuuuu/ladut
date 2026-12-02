# PHP backend

Reserved for the Hostinger backend. No API or scheduler is implemented yet.

Use PHP 8.2+ and Composer when implementation begins. Keep source adapters, persistence, notification delivery and scheduler logic separate. Plan minimal public entry points under `server/public/` and CLI jobs under `server/bin/`, with shared code under `server/src/`.

Do not expose this directory wholesale under the website document root. See [architecture](../docs/architecture.md) and [deployment](../docs/deployment.md).
