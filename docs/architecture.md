# Architecture

How the pieces fit. Start here, then follow the links for detail.

## Components

```
  Browser                       Android (Expo)
  Next.js pages + server        expo-router screens
  actions, service worker       expo-sqlite, expo-file-system
     |        |                    |        |
     |        | cookies            |        | Bearer access token
     |        v                    |        v
     |   web/src/app/api/*  <------+--------+   (downloads, progress, verify email,
     |   route handlers                           featured, assistant)
     |        |
     | cookies/RLS     secret key (server only)         Gemini, Resend
     v        v                                          ^
  +-----------------------------------+                  |
  | Supabase                          |       web server calls out to them
  |  Postgres (RLS, functions)        |
  |  Auth    Storage (private books)  |
  +-----------------------------------+
        ^
        | catalog and shelf reads and writes, publishable key + user JWT
     Android also talks to Supabase directly
```

| Part | Where | Role |
|---|---|---|
| Web app | `web/` | Reader site, admin site, and the HTTP API. Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4 |
| Android app | `android/` | Expo SDK 58 / React Native 0.88, Expo Router. Package `app.elibrary` |
| Database | `supabase/` | Postgres schema, functions, row security, tests |
| Importer | `scripts/import-books/` | Fills the catalog and Storage. Runs on a machine, never inside an app |
| Design tokens | `design/tokens.md` | Shared colors, type, spacing, motion. Web maps them to CSS variables, Android to `theme/tokens.ts` |

The apps ship a small static catalog (`web/src/lib/books.ts`, `android/lib/books.ts`) used only while `books` is empty or unreachable. Once the table has rows, they replace it.

## Who talks to what

| Action | Web | Android |
|---|---|---|
| Browse, search, book page | Server components read `books` with the user's cookie client. One-minute in-process cache (`listCatalog`) | `loadRemoteCatalog()` at start, publishable key |
| Sign up, log in, log out, password reset | Server actions over Supabase Auth | Supabase Auth directly |
| Favorites, Library, collections | Server actions (`lib/actions.ts`, `lib/records.ts`) as the user, row security applies | Supabase directly, as the user |
| Download | `POST /api/books/:id/download` | Same route, Bearer token |
| Reading position | `PUT /api/books/:id/progress` | Same route, with an on-device queue |
| Email verification | Server action, then `/api/auth/*` | `POST /api/auth/send-verification` |
| Featured shelf | Server reads `book_engagement()` | `book_engagement()`, else `GET /api/featured` |
| Assistant | `POST /api/assistant` | Same route, streamed with `expo/fetch` |
| Admin | Server actions and `admin_*` functions, as the signed-in admin | Not offered. A notice and a Log out button |

Android sign-up goes straight to Supabase Auth, so server-side checks on web sign-up (disposable-domain list, per-IP rate limit) cannot be enforced there. The Android check is client-side only.

## Identity and sessions

Four kinds of caller, from `Session` in `web/src/lib/types.ts`:

| Kind | What it is | Can do |
|---|---|---|
| `none` | No session | Public pages. Everything else redirects to Log in |
| `guest` ("visitor") | "Continue as guest": an unsigned `elib_visitor` cookie (30 days) on web, a local flag on Android. **No account and no JWT** | Browse, search, open book pages, and download up to 5 books straight to the device (no library). No shelves, reading, or assistant |
| `user`, role `user` | A Supabase account | Everything a reader does. Tier is Guest (unverified) or Registered (verified) |
| `user`, role `admin` | `profiles.role = 'admin'` | The admin site. Reader routes redirect to `/admin` |

A visitor's downloads are counted per **device**, not per session: web keeps a random id in localStorage and the `elib_device` cookie, Android sends the Android ID, and the server stores only a SHA-256 hash in `guest_downloads`. See [Visitor download flow](#visitor-download-flow).

Two uses of "guest" collide. The **visitor** is the session above. The **Guest tier** is a signed-up account whose email is not verified (5 downloads a month). The database and `/api/me` use `guest` for the tier. UI text says "unverified".

How the web resolves a session:

1. `proxy.ts` runs on every non-asset request. It builds a Supabase server client, calls `getClaims()` (which verifies the JWT and refreshes it when needed), and copies any refreshed cookies onto the response. A visitor with no account and no visitor cookie is redirected to `/login?next=...` unless the path is public (`/`, `/login`, `/register`, `/guest`, `/forgot-password`, `/reset-password`, `/verify-email`), a book page, `/auth/*`, or `/api/*`. API routes answer 401 themselves. In production `/dev/*` returns 404.
2. `getSession()` (`lib/session.ts`) repeats `getClaims()` per request (React `cache`), then loads the profile and `my_quota()`. The server never trusts `getSession()` from Supabase. The role comes from the database, not a cookie.
3. "Keep me signed in" off: `elib_short` is set and the Supabase auth cookies are written without a max-age, so they end with the browser session.

Android keeps the Supabase session in `LargeSecureStore` (an AES-256 key per write in the device keystore through `expo-secure-store`, the encrypted session in AsyncStorage) with auto-refresh tied to app state. Without "keep me signed in" the session is signed out on the next cold start.

API calls from Android send `Authorization: Bearer <access_token>`. `requestUser()` verifies it with `getClaims(token)` and takes the user id from the token.

## Download flow

```
reader taps Download
  -> POST /api/books/:slug/download   (cookie or Bearer)
       requestUser()                       verify JWT
       rate limit                          30/min account, 60/min IP (memory)
       books row by slug                   needs file_path
       rpc request_download (secret key)   advisory lock, quota, one row per (user, book)
       storage.createSignedUrl(60 s)
  <- { url, expiresIn: 60, used, limit, repeat }
client fetches the URL, unzips the EPUB to check it, then stores it on the device
```

### Visitor download flow

```
visitor taps Download (web: browser saves the file; Android: picks a folder first)
  -> POST /api/books/:slug/download   header X-Device-Id, no token
       hashDevice()                        SHA-256 of the id, salted
       rate limit                          60/min IP (memory)
       rpc request_guest_download          advisory lock, 5 new books per device per month
       storage.createSignedUrl(60 s)
  <- { url, expiresIn: 60, used, limit, repeat, guest: true }
```

Nothing is kept for the visitor: no history row, no library, no copy in the app. After a download the app suggests creating an account. Both clients use the same table, so the limit holds across reopening the app, and across reinstalling it on Android. A browser has no hardware id, so clearing localStorage and cookies resets a web visitor, and a modified client can invent ids.

The history row is written before the URL is signed. If signing fails, the book stays counted and a retry does not use another download. Removing a file from the device does not refund a download.

On the device:

- Web: IndexedDB database `elib-offline` (v2). Book files and a progress queue keyed by `userId:bookId`. Log out keeps that account's files (keyed by user, so no other account sees them) and clears the `elib-*` page caches. Remove and Remove all on Downloads delete them. A browser may evict IndexedDB on its own, and the Downloads page says so.
- Android: `expo-file-system` into `Paths.document/books/<userId>/<slug>.epub`, with `local_books` and `progress_queue` tables in `expo-sqlite` (`elib.db`), both keyed by user. Log out keeps that account's files and queued positions (keyed by user). Remove and Remove all on Downloads delete them.

## Reading

Both apps unzip the EPUB with JSZip and show the spine in order. They do not use epub.js. Its web rendition needs a browser DOM and remote assets, and a React Native EPUB view wants an https URL, so neither can open a file that must stay on the device with the network off.

- The saved position is a spine location, `epubcfi(/6/{(index+1)*2})`, not a character offset.
- Chapter HTML is rebuilt by `lib/epub-sanitize.ts` before it is rendered. It is an allowlist: tags and attributes are written again from scratch and everything else becomes escaped text or disappears. No `script`, `style`, `svg`, `math`, event handlers, or `javascript:` links. Element ids are prefixed `epub-` so book markup cannot shadow the app's ids. Tests cover it ([testing.md](testing.md)).
- Web `/read/[id]`: contents, type size, cream and dark, percent, position saved through the API. A failed save stays in the queue and is sent on the next open. A write older than the stored one loses.
- **Listen**: web uses `speechSynthesis` in sentences of at most 180 characters. Android uses `expo-speech` with speed 0.75x to 2x, a voice control, and previous and next sentence. Pause is stop plus the saved index. Listen does not keep playing with the Android screen off. That needs a foreground service.
- Opening a book that is not on the device sends the reader back to its page to download it.

The web service worker (`web/public/sw.js`, cache `elib-shell-v2`) keeps the static shell only: `/`, `/browse`, `/search`, `/_next/static`, icons, and `/read/` pages once opened, so a reload in airplane mode can still open the reader. It never caches `/library`, `/downloads`, `/profile`, `/admin`, `/api`, `/auth`, or `.epub` files, and it ignores other sites. A reader opened for the first time while already offline falls back to `/browse`.

## Featured shelf

Browse opens with a shelf of at most 16 books. The ranking is pure code, written twice and kept in step: `web/src/lib/featured.ts` and `android/lib/featured.ts`, with a test on the web side. Counts come from `book_engagement()`. If that function is not installed, the web server totals the same tables with the secret key, and Android reads `GET /api/featured`. The rules are in the README.

## Admin

Administrators use a separate shell (Dashboard, Analytics, Books, Users, plus Activity and Account). Reader routes redirect them to `/admin`. All data comes from `admin_*` functions called as the signed-in admin, so the database, not the page, refuses everyone else. See [admin.md](admin.md).

## Assistant

A single route streams a Gemini answer. Quota and rate counters live in Postgres. The prompt carries the caller's own shelf and either the catalog or, in the default tool mode, a short overview plus read-only lookup tools. The model can only propose shelf changes that the reader confirms. See [ai-assistant.md](ai-assistant.md).

## Configuration

| Variable | Where | Public | Used by |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `web/.env.local` | Yes | Browser and server |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `web/.env.local` | Yes | Browser and server |
| `SUPABASE_SECRET_KEY` | `web/.env.local` | **No** | Downloads, verification, admin writes, assistant reservation, importer. Bypasses row security |
| `APP_URL` | `web/.env.local` | | Origin for email links. Required in production. Never taken from the `Host` header there |
| `RESEND_API_KEY`, `EMAIL_FROM` | `web/.env.local` | **No** | Verification email. Without them development prints the link to the console and production refuses to send |
| `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL`, `AI_*` | `web/.env.local` | **No** | Assistant. See [ai-assistant.md](ai-assistant.md#configuration) |
| `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `android/.env` | Yes | Android Supabase client |
| `EXPO_PUBLIC_API_URL` | `android/.env` | Yes | Web app origin as the phone reaches it |

Expo bundles every `EXPO_PUBLIC_` variable into the app, so `android/.env` holds public values only. `web/.env.example` documents the web variables locally, but `web/.gitignore` has `.env*`, which also ignores that example file, so it is not in git. The table above is the tracked reference.

## Build, test, and deploy

- **CI** (`.github/workflows/ci.yml`) runs on pushes to `main` and on pull requests. The `web` job runs `npm ci`, `npm run lint`, `npm run build`, and the web unit tests on Node 22. The `sql` job runs the SQL security tests, the `importer` job runs the importer tests, the `docker` job builds `web/Dockerfile`, and the `android` job runs `npm ci` and `npm run lint`. See [testing.md](testing.md).
- **Android builds** go through EAS (`android/eas.json`, profile `preview`, an internal APK). `.easignore` leaves the web app, the docs, the importer, and the database out of the upload.
- **Web hosting:** the site and API are live at https://bibliotech.wasmer.app, which the Android app reaches through `EXPO_PUBLIC_API_URL`. The repository holds no Wasmer configuration. `web/Dockerfile` is a multi-stage build (`output: "standalone"`, non-root user, health check) that runs the same app on any container host. Public Supabase values are build arguments; server secrets are read at run time and are never baked into the image. Two things to keep in mind on any host: the in-memory rate limits are per process, and server-sent events must stream without buffering (`X-Accel-Buffering: no` is set).
- **Local development**: `.claude/launch.json` defines a `web` server (`npm --prefix web run dev` on port 3000).

## Known limits

- Rate limits in `web/src/lib/rate-limit.ts` live in process memory. They reset on restart and are not shared between instances. Assistant limits are in Postgres and do not have this problem.
- Android sign-up bypasses the web server's checks, as above.
- `clientIp()` trusts `x-forwarded-for` and `x-real-ip` as sent. Behind a proxy that does not set or strip them, a caller can choose their own address.
- `purge_old_ai_chats()` and `purge_old_ai_requests()` exist but nothing runs them.
- No Content-Security-Policy. See [security.md](security.md).
