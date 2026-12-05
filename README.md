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
This repository is the source of truth for the CMS implementation. The additive D1 migration is applied to the existing database. The `ofogh-cms-api` Worker is deployed with the existing D1 binding, and the narrowly scoped `/api/v1/cms/*` route is attached on the apex and www hostnames. Existing site and authentication routes remain unchanged. The admin panel includes page draft/edit/publish/archive controls and a plugin-manifest registry form. The public homepage now requests and displays published CMS page summaries. Core API error logging now records a request ID and safe exception details for diagnosing the first super-admin bootstrap failure. Browser-level end-to-end verification is still pending; the initial super-admin bootstrap issue must be resolved before the panel can be used.

## Current API surface
- `GET/POST /api/v1/cms/pages`
- `GET/PUT/DELETE /api/v1/cms/pages/:id`
- `POST /api/v1/cms/pages/:id/publish`
- `GET /api/v1/cms/pages/:id/revisions`
- `GET/POST /api/v1/cms/plugins` (super-admin only)

## Remaining work
- Resolve the first-super-admin bootstrap failure using the newly enabled request-correlated server logs before the CMS can be operated through the admin panel.
- Connect published CMS pages to the public site's page renderer.
- Add R2-backed media upload and management.
- Add reviewed plugin activation/deactivation lifecycle; plugin code execution remains isolated and disabled by default.
- Complete browser-level end-to-end testing and verify the full publish flow.


## پنل مدیریت کل (تکمیل ۲۰۲۶-۱۲-۰۵)
- پنل `/admin` اکنون دارای بخش تنظیمات عمومی سامانه، فهرست و تعلیق/فعال‌سازی کاربران، مدیریت وضعیت ماژول‌ها، داشبورد، درخواست‌های تأیید، گزارش ممیزی، مدیریت صفحات و ثبت manifest افزونه‌ها است.
- APIهای مدیر کل جدید در Core Worker: `GET/POST /api/v1/admin/settings`، `GET /api/v1/admin/users`، `GET /api/v1/admin/modules` و `POST /api/v1/admin/modules/:id/status`.
- این APIها نشست معتبر و نقش `super_admin` را سمت سرور بررسی می‌کنند. ماژول‌های حیاتی `identity` و `governance` از غیرفعال‌سازی محافظت شده‌اند.
- کد Core Worker هنوز در این مخزن به‌عنوان فایل منبع مستقل ثبت نشده؛ نسخه زنده در Cloudflare به‌روزرسانی شده است.
