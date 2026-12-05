# Ofogh Andishe CMS

A modular CMS foundation for the Ofogh Andishe Cloudflare Workers ecosystem.

## Architecture
- Existing authentication and role records remain the source of identity; this CMS does not create a second user system.
- Cloudflare D1 stores pages, revisions, plugin manifests, settings, and media metadata.
- Cloudflare R2 stores binary media objects (bucket binding is added during deployment).
- The public site reads only published content through a narrow read API.
- Admin writes require a verified existing session and an explicit CMS capability.
- Plugins are registered as manifests first. Arbitrary plugin code is never evaluated inside the CMS Worker; execution requires a separately reviewed, isolated integration.

## Database
Migration 0001 has been applied to the existing D1 database. It adds CMS-owned tables and does not modify existing authentication tables.

## Deployment status
This repository is the source of truth for the CMS implementation. The additive D1 migration is applied to the existing database. The `ofogh-cms-api` Worker is deployed with the existing D1 binding, and the narrowly scoped `/api/v1/cms/*` route is attached on the apex and www hostnames. Existing site and authentication routes remain unchanged. The admin panel now includes page draft/edit/publish/archive controls and a plugin-manifest registry form. Browser-level end-to-end verification is still pending; the initial super-admin bootstrap issue must be resolved before the panel can be used.

## Current API surface
- `GET/POST /api/v1/cms/pages`
- `GET/PUT/DELETE /api/v1/cms/pages/:id`
- `POST /api/v1/cms/pages/:id/publish`
- `GET /api/v1/cms/pages/:id/revisions`
- `GET/POST /api/v1/cms/plugins` (super-admin only)

## Planned first release
Pages and drafts, revision history, publish/unpublish, plugin registry, media metadata, audit trail, and role-aware admin UI.
