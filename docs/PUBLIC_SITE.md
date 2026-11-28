# Public website (yevul-beshefa.com)

The public website and the operations platform are one Next.js app, served on two hostnames.

| Hostname | Serves | Code |
|---|---|---|
| `SITE_ORIGIN` (e.g. `https://yevul-beshefa.com`) | Public website | `src/app/site/**` (reached by rewrite) |
| `APP_ORIGIN` (e.g. `https://app.yevul-beshefa.com`) | The platform, unchanged | everything else in `src/app/**` |

## Routing (`src/proxy.ts`, `src/lib/hosts.ts`)

- The split is **off until both `APP_ORIGIN` and `SITE_ORIGIN` are set**. Until then every hostname serves the platform exactly as before, and the website is only reachable under `/site` (with `noindex`).
- On the site hostname, paths listed in `SITE_PATHS` are rewritten to `/site/*`. **Any other path moves to the platform** (`src/lib/domain-move.ts`), so old links, bookmarks and emails (`/login`, `/reset-password?token=…`, `/api/verify-email?…`) keep working. A logged-in visitor's page load goes through `/api/handoff/start` → `/api/handoff/finish`: a one-time 60-second token carries the session across, so **nobody has to sign in again**, and a banner asks them to re-add the home-screen icon and push notifications on the new address. Push endpoints, the service worker and `/api/version` keep being served on the old domain; form posts from tabs left open there are answered in place.
- On the platform hostname, website paths (other than `/`) redirect to the site; `/` stays the platform home.
- `www.` redirects to the bare domain; `/site/*` is never a public address.
- `/api/public/*` (the website's form endpoint) is served on both hostnames.
- The installed platform app (PWA) launches `/?source=pwa`; on the site hostname that redirects to the platform. Phones that installed it before this change keep the old start URL until the browser refreshes the manifest (Android does this automatically; iOS users must re-add it from `app.`).
- Unknown hostnames (Railway's own `*.up.railway.app`) are served as the platform.
- A website path must never share its first segment with a platform route; `tests/public-site.test.ts` enforces it.

Local development: `SITE_ORIGIN=http://localhost:3000`, `APP_ORIGIN=http://app.localhost:3000` (`*.localhost` needs no hosts-file entry).

## Structure

- `src/app/site/` – pages: home, `story`, `communities` (+ `[slug]` template), `farmers`, `technology`, `experiences`, `field-journal` (+ `[slug]`), `join`, `contact`.
- `src/app/site/site.css` – the website's design system, scoped under `.s-root` (never affects the platform). Tokens, type scale, tones, editorial layouts, forms, CSS-only motion.
- `src/components/site/` – header (mobile menu with focus trap), footer, photo slots, community map, inquiry form, page head, drawn marks (arrow, wave, hero landscape).
- `src/content/site/` – **all copy and content**, typed (`types.ts`), per locale (`he/`). This is the CMS-ready layer: replace the files with CMS/database queries returning the same shapes.

## Decisions

- **Same codebase, two hostnames**: the website will need the platform's data (villages, prices, availability for booking), so it shares the database and services instead of duplicating them behind an API.
- **No new dependencies**: motion is CSS-only (scroll-driven animations as progressive enhancement, all under `prefers-reduced-motion: no-preference`; content is fully visible without them). Icons reuse `src/components/icons.tsx`.
- **Typography**: Frank Ruhl Libre (display, editorial Hebrew serif) + Heebo (body, already used by the platform).
- **Photography**: the platform's gallery photos are login-only, so none are reused. Every image is a `Photo` slot; without `src` it renders a labelled placeholder that describes the shot to take. Add real photos to `public/` and set `src`.
- **Community map**: an abstract north-to-south strip of latitude bands. It draws no borders and places pins only from real `coordinates` (or a `region`).
- **Technology page** labels each initiative `live` / `pilot` / `concept`. Only what the platform does today (workforce, housing, transport, harvest reporting) is `live`.
- **Forms** post to `/api/public/inquiries`: zod validation, same-site check (accepting the site's origin), honeypot field, 5 submissions/hour per sender (IP + email) and 60/hour per IP (behind Cloudflare many visitors share an edge IP; IPs are hashed, never stored raw), body size limit. They work without JavaScript (POST → 303 back with `?sent=` / `?error=`) and with it (inline per-field errors, input kept). Submissions are stored in `site_inquiries` (migration 050) and listed for admins at `/admin/inquiries` (nav dot while any are open).
- **SEO**: per-page metadata + canonical, Open Graph, `sitemap.xml` (site pages only, empty before launch), `robots.txt` (site crawlable; platform and pre-launch disallowed). Placeholder pages are `noindex`.
- **Localization**: Hebrew only today; components use logical CSS properties and the arrow mirrors for LTR. English = add `src/content/site/en/*` with the same `SiteContent` shape and a locale prefix in the proxy. The root layout's `lang`/`dir` will then need to come from the locale.

## Placeholders to fill before launch

Search the content for `placeholder: true`, `[` brackets and `Todo` keys:

- Communities: name, region/coordinates, crops, seasons, accommodation, lifestyle, positions, photos (`he/communities.ts`).
- Founding story (`story.origins`), work conditions/pay/housing costs (`joinPage.conditionsTodo`), contact details (`contactPage.detailsTodo`), farmer partners/testimonials only with consent (`farmersPage.proofTodo`).
- Journal: five draft slots; one real article written from the brand brief.
- Events: `events` is empty; the experiences page shows an interest form until it is not.
- Photography for every slot; an Open Graph image (currently the logo).

## Not built yet (by design)

Event registration, accommodation booking, payments, email notification of new inquiries, analytics (add a privacy-respecting provider in the site layout only). Booking should read villages/prices from the platform tables when it is built.
