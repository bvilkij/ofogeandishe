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
Apply migrations in order to the existing D1 database. Migration 0001 adds CMS-owned tables and does not modify existing authentication tables.

## Deployment status
This repository is the source of truth for the CMS implementation. Initial commit contains the data model and implementation plan. Production routes and existing Workers are intentionally unchanged until the auth adapter, API contract, and end-to-end checks are verified.

## Planned first release
Pages and drafts, revision history, publish/unpublish, plugin registry, media metadata, audit trail, and role-aware admin UI.
