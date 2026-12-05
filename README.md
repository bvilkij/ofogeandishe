# Ofogh Andishe CMS

A modular CMS foundation for the Ofogh Andishe Cloudflare Workers ecosystem.

## Architecture
- Existing authentication and role records remain the source of identity; this CMS does not create a second user system.
- Cloudflare D1 stores pages, revisions, plugin manifests, settings, and media metadata.
- The CMS stores media catalog metadata in D1; external HTTPS media URLs are supported without a paid object-storage binding.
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
- Optional: add a provider-backed binary upload adapter if a suitable storage service becomes available; the current media catalog works with public HTTPS URLs and does not require R2.
- Add reviewed plugin activation/deactivation lifecycle; plugin code execution remains isolated and disabled by default.
- Complete browser-level end-to-end testing and verify the full publish flow.


## پنل مدیریت کل (تکمیل ۲۰۲۶-۱۲-۰۵)
- پنل `/admin` اکنون دارای بخش تنظیمات عمومی سامانه، فهرست و تعلیق/فعال‌سازی کاربران، مدیریت وضعیت ماژول‌ها، داشبورد، درخواست‌های تأیید، گزارش ممیزی، مدیریت صفحات و ثبت manifest افزونه‌ها است.
- APIهای مدیر کل جدید در Core Worker: `GET/POST /api/v1/admin/settings`، `GET /api/v1/admin/users`، `GET /api/v1/admin/modules` و `POST /api/v1/admin/modules/:id/status`.
- این APIها نشست معتبر و نقش `super_admin` را سمت سرور بررسی می‌کنند. ماژول‌های حیاتی `identity` و `governance` از غیرفعال‌سازی محافظت شده‌اند.
- کد Core Worker هنوز در این مخزن به‌عنوان فایل منبع مستقل ثبت نشده؛ نسخه زنده در Cloudflare به‌روزرسانی شده است.


## مدیریت مدیران بخش‌ها و نقش‌ها (۲۰۲۶-۱۲-۰۵)
- جدول `module_managers` انتصاب چند مدیر مسئول برای هر ماژول را نگهداری می‌کند؛ انتصاب‌ها مستقل از نقش سراسری مدیر کل هستند.
- APIهای `GET/POST /api/v1/admin/module-managers` فهرست و انتصاب مدیران بخش‌ها را با کنترل نشست و نقش `super_admin` مدیریت می‌کنند.
- APIهای `GET /api/v1/admin/roles` و `POST /api/v1/admin/users/:id/roles` نقش‌های محتوایی محدود `editor`, `publisher`, `viewer`, `member` را مدیریت می‌کنند؛ اعطای `super_admin` از این مسیر مجاز نیست.
- پنل انتخاب چند مدیر برای هر ماژول و ویرایش نقش‌های عمومی حساب را ارائه می‌دهد. انتصاب مدیر بخش به‌تنهایی مجوز عملیاتی سایر APIهای آن بخش ایجاد نمی‌کند؛ اتصال مجوزهای عملیاتی به هر ماژول مرحله بعدی توسعه است.


## مجوزهای تفکیک‌شده مدیران بخش‌ها

- جدول `module_managers` اکنون مجوزهای مستقل `can_read`، `can_create`، `can_update` و `can_publish` را نگه می‌دارد.
- پنل مدیر کل برای هر کاربر فعال و هر ماژول، انتصاب و چهار مجوز را جداگانه تنظیم می‌کند.
- API اصلی این مجوزها را برای ایجاد/انتشار محتوا، کارزارها، پروژه‌ها و رویدادها کنترل می‌کند؛ API مدیریت صفحات CMS نیز مشاهده، ایجاد، ویرایش/بایگانی و انتشار را جداگانه کنترل می‌کند.
- مدیر کل از محدودیت‌های ماژولی مستثنا است. اگر کاربر به یک ماژول منتسب باشد، مجوزهای صریح همان انتصاب بر نقش‌های عمومی قبلی او اولویت دارند.
- عملیات انتصاب و تغییر مجوزها در `audit_events` ثبت می‌شود. انتخاب مدیر فقط کاربران فعال را نمایش می‌دهد.
- آزمون استقرار و بررسی سورس زنده انجام شد؛ آزمون HTTP با نشست یک مدیر بخش به دلیل محدودیت دسترسی شبکه این محیط اجرا نشد و باید پس از ایجاد حساب مدیر بخش در مرورگر، آزمون نهایی شود.


## Theme Manager

- The admin panel includes a Theme Manager for four curated visual presets (forest, ocean, warm, night), custom palette colors, typography choice, content width, corner radius, and site mark text.
- The manager includes an in-panel preview and saves only validated theme settings through the super-admin settings API.
- The public-site Worker reads the published theme settings from the existing D1 database and applies them to the stylesheet and homepage brand/title. If settings are absent or unavailable, the existing default appearance remains in place.
- Theme settings are independent of page content and CMS records; changing the theme does not rewrite or delete content.
- Public-site Worker source and a dedicated Wrangler config are tracked in `src/public-site.js` and `wrangler.public.jsonc`.
- This is the first safe theme-management layer. Drag-and-drop page composition, custom template packages, and media-based logo uploads remain separate future enhancements.


## ویرایشگر چیدمان صفحات (۲۰۲۶-۱۲-۰۵)

- پنل مدیریت صفحات اکنون امکان افزودن، حذف و جابه‌جایی بخش‌های «بنر اصلی»، «متن و معرفی»، «کارت‌های محتوا» و «دکمه فراخوان» را فراهم می‌کند.
- ساختار چیدمان با نسخه‌بندی در فیلد محتوای همان صفحه ذخیره می‌شود؛ محتوای قدیمی متنی هنگام ویرایش به یک بخش متنی تبدیل می‌شود تا از بین نرود.
- مسیر عمومی نمایش صفحات منتشرشده: `/pages/{slug}`. پیش‌نویس‌ها در این مسیر عمومی نمایش داده نمی‌شوند.
- خروجی HTML فقط متن‌های escape‌شده و پیوندهای نسبی یا HTTPS را می‌پذیرد؛ حداکثر ۳۰ بخش و ۶ کارت در هر بخش کارت‌محور نمایش داده می‌شود.
- این نسخه ویرایشگر بخش‌محور است؛ بارگذاری رسانه، ویرایش کشیدن‌و‌رهاکردن و پیش‌نمایش خصوصی پیش‌نویس‌ها در مراحل بعدی قرار دارند.


## کتابخانه رسانه CMS

- رابط کتابخانه رسانه در پنل مدیریت: بارگذاری، جست‌وجو، پیش‌نمایش، کپی نشانی و حذف.
- API کتابخانه رسانه در `src/cms-api.js` با احراز هویت و مجوزهای ماژول محتوا.
- ذخیره فایل‌ها در Cloudflare R2 با محدودیت ۸ مگابایت و MIME allowlist (JPEG/PNG/WebP/GIF/PDF)؛ SVG و فایل‌های اجرایی پذیرفته نمی‌شوند.
- فایل‌های عمومی از مسیر `/media/{uuid}.{ext}` با Cache-Control و nosniff ارائه می‌شوند.
- بلوک تصویر به ویرایشگر چیدمان صفحات افزوده شده است؛ نشانی تصویر از کتابخانه رسانه در بلوک قرار می‌گیرد.
- نیاز است R2 در حساب Cloudflare فعال و bucket با نام `ofogh-media` ساخته شود؛ تا قبل از فعال‌سازی، upload و delivery قابل استقرار و آزمون زنده نیست.


## کتابخانه رسانه بدون وابستگی به پرداخت (۲۰۲۶-۱۲-۰۵)
- برای راه‌اندازی کتابخانه رسانه، ثبت نشانی مستقیم HTTPS تصاویر و PDFها جایگزین بارگذاری مستقیم روی R2 شد؛ فایل اصلی روی میزبان عمومی خودش باقی می‌ماند.
- CMS نام، نوع، متن جایگزین، مالک ثبت و نشانی رسانه را در D1 نگه می‌دارد؛ حذف از پنل فقط رکورد فهرست را حذف می‌کند و فایل میزبان خارجی را پاک نمی‌کند.
- صفحه‌ساز از نشانی HTTPS رسانه پشتیبانی می‌کند. این روش به کارت بانکی، R2 یا تعهد پرداخت جدید نیاز ندارد؛ در عوض میزبانی فایل و پایداری نشانی بر عهده سرویس خارجی است.
- در آینده می‌توان storage adapter واقعی برای R2 یا سرویس S3-compatible افزود، بدون تغییر ساختار صفحات و رابط کتابخانه.
