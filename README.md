# Bibliotech

Bibliotech is a digital library for free public-domain books, mostly from [Project Gutenberg](https://www.gutenberg.org/). Readers browse a shared catalog, open a book in the app, or download an EPUB to keep. A signed-in account keeps a library, favorites, collections, reading position, and download history.

The same catalog and accounts serve two clients:

- **Web** (`web/`) is a Next.js app. It is also the HTTP API the phone calls.
- **Android** (`android/`) is an Expo app. It talks to Supabase for the catalog and account, and to the web API for downloads, reading progress, email verification, featured counts, and the assistant.

Accounts, files, and row security live in **Supabase** (Postgres, Auth, and a private Storage bucket).

## Required features checklist

Status of the project brief. Reference for the interface: [z-library.sk](https://z-library.sk/). Host and backend: [wasmer.io](https://wasmer.io).

> **Mandatory:** the AI agent must be embedded in the website and the Android app. Redirecting users to an external chatbot does not satisfy the brief.

| # | Feature | Status | Notes |
|---|---|---|---|
| 1 | At least 200 unique books on both platforms | Done | 209 books imported ([catalog report](docs/catalog-report.md)). Web and Android read the same catalog |
| 2 | Guest Mode, maximum 5 book downloads | Done | "Continue as guest" visitors download up to 5 books straight to their device, with no library, then see a prompt to create an account. Both clients send a device id (web: random id in localStorage plus a cookie; Android: the Android ID), stored hashed in `guest_downloads`, so the limit follows the device. Clearing both web stores resets a browser, and a modified client can invent ids; Play Integrity would close that |
| 3 | Registered User Mode, maximum 10 book downloads | Done | Verified account, 10 new books a month, enforced in `request_download()` |
| 4 | Secure registration, login, and logout | Done | Supabase Auth, email verification, password reset, on web and Android |
| 5 | Search and filtering by title, author, and category | Done | `/search`, `/browse`, suggestions, category filter |
| 6 | Book information and legally authorized download access | Done | Public-domain Project Gutenberg EPUBs, 60-second signed URLs |
| 7 | Embedded agentic AI assistant in both apps | Done | Web `ai-assistant.tsx`, Android `AIAssistant.tsx`, both calling `/api/assistant` |
| 8 | Personalized My Library and favorites | Done | Library, collections, and favorites on web and Android |
| 9 | Synchronized user information and download records | Done | One Supabase project and `/api/downloads` shared by both clients |
| 10 | Administrator dashboard on the website | Done | `/admin`: dashboard, analytics, catalog, accounts, audit log |
| 11 | Shared database and RESTful API integration | Done | Supabase Postgres and route handlers in `web/src/app/api/` ([API docs](docs/api.md)) |
| 12a | Cybersecurity | Partial | Row security, server-only secret key, rate limits, hashed tokens, EPUB sanitizer, security headers (HSTS, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy). No Content-Security-Policy yet. Rate limits are per process ([security](docs/security.md)) |
| 12b | Testing | Partial | 141 automated tests: web (featured ranking, assistant, EPUB sanitizer), SQL security boundaries over every migration, and the importer. No Android, end-to-end auth, quota, or admin-flow tests. CI runs all three suites ([testing](docs/testing.md)) |
| 12c | Cloud deployment (Wasmer) | Done | The web app and API are live at https://bibliotech.wasmer.app. The repo holds no Wasmer config; a `web/Dockerfile` builds the same app as a container |
| 12d | DevOps (CI/CD) | Partial | GitHub Actions runs lint, the web build, all test suites (web, SQL, importer), a Docker image build, and Android lint on every push to `main` and every pull request. No deploy step |

## Repository layout

| Path | What it is |
|---|---|
| `web/` | Next.js 16 reader site, admin site, and route handlers ([web/README.md](web/README.md)) |
| `android/` | Expo Router app, package `app.elibrary` ([android/README.md](android/README.md)) |
| `supabase/migrations/` | SQL migrations, applied in filename order |
| `supabase/tests/` | SQL security tests that run every migration in an in-memory Postgres |
| `supabase/dev-seed.sql` | Commented statements for promoting an admin. Not run automatically |
| `scripts/import-books/` | Catalog importer. Runs on a machine, never inside either app |
| `.github/workflows/ci.yml` | Lint and build |
| `docs/` | Technical documentation. Start at [docs/README.md](docs/README.md) |
| `design/` | Shared visual tokens |
| `test-gemini.mjs` | Lists Gemini models, or sends one test prompt, to confirm a model id |

## What a reader can do

- Browse and search the catalog. Categories are Fiction, Classics, Philosophy, History, Science, Technology, Business, Poetry, Children, and Education.
- Open a book page and read the EPUB in the app. The saved place is a spine location (`epubcfi`), not a character offset.
- Download a book. Files sit in a private Storage bucket. The API returns a signed URL that lasts 60 seconds.
- Continue without an account. That session can open public pages. It does not keep a library, favorites, or download history.
- Create an account. An unverified account is the Guest tier: **5 new books a month**. Verifying the email raises that to **10**. The month is anchored on the registration time in UTC, not the calendar month. Downloading a book already in the account's history does not use another slot.
- Keep a Library shelf, named collections inside it, and a separate Favorites list. Adding a book to the Library does not use a download.
- Ask the reading assistant about books, authors, and what is in this catalog. It refuses questions outside that scope.

Administrators do not browse or download. On the web they are sent to `/admin`. On Android they see a notice and can log out.

## Featured books

Browse opens with a Featured shelf of at most 16 books. It is not the whole catalog.

With no reader activity, the shelf is a fixed list of widely known works, in this order: Pride and Prejudice, Frankenstein, Alice's Adventures in Wonderland, Dracula, Moby-Dick, The Adventures of Sherlock Holmes, Great Expectations, A Tale of Two Cities, Jane Eyre, Wuthering Heights, The Wonderful Wizard of Oz, Little Women, A Christmas Carol, Peter Pan, The Art of War, and Meditations. A title is skipped when that work is not in the catalog. When two editions share a title, the seeded slug is preferred.

A download (including a repeat save), a favorite, and a library add each add one to that book's score. The highest score leads. A book outside the list above joins the shelf only after it has a score, and it can take a slot from a known work that nobody has used. The shelf does not grow past 16.

Counts come from `book_engagement()` in `supabase/migrations/20261119100000_featured_books.sql`. That function returns aggregates only: no account ids. Until it is applied, the web server totals the same tables with the secret key, and the phone can read `GET /api/featured` from `EXPO_PUBLIC_API_URL`.

The assistant does not see this ranking. It is given catalog lines (slug, title, author, category, publication, language, summary) and, for a signed-in reader, that reader's own library, favorites, and collections. It cannot answer "what is featured" from the shelf.

## Admin

The web admin area covers:

- Dashboard counts, accounts that need attention, and the latest registrations and downloads
- Analytics over 7, 30, or 90 days: downloads, top books, signups, the verification funnel, quota pressure, catalog health
- Catalog create, edit, and delete. A book that already has download rows cannot be deleted
- Accounts: create (password or invite), change role, disable, send a password reset, and delete. Deleting an account keeps download rows and clears the person on them, so the counts stay honest. Nobody can change or delete their own account, and the last administrator cannot be removed
- An audit log of views and writes, with masked identities

The first admin is promoted by hand. See the commented statement in `supabase/dev-seed.sql`. Detail: [docs/admin.md](docs/admin.md).

## Stack

| Piece | Choice |
|---|---|
| Web | Next.js 16, React 19, TypeScript, Tailwind CSS 4, Radix UI |
| Android | Expo SDK 58, Expo Router, React Native 0.88 |
| Data | Supabase Postgres, Auth, Storage |
| Books | EPUB from Project Gutenberg, metadata from Gutendex (CSV fallback) |
| Mail | Resend, for the email-verification link |
| Assistant | Gemini, called only from the web server |
| Offline | IndexedDB and a service worker on web, `expo-sqlite` and `expo-file-system` on Android |
| CI | GitHub Actions |

## Requirements

- Node.js 20 or newer
- npm
- A Supabase project
- For a device build: Android Studio, or an EAS build (`android/eas.json`)
- Optional: the [Supabase CLI](https://supabase.com/docs/guides/cli), signed in, to push migrations

## Setup

### 1. Database

From the repository root, with the CLI logged in and the project linked:

```bash
supabase db push
```

Migrations in `supabase/migrations/` create profiles, books, downloads, favorites, library items, collections, reading progress, quota, verification tokens, admin functions, featured counts, and the assistant tables. The private `books` bucket holds the EPUB files. Clients cannot upload to it and cannot read it directly.

Promote an admin with the statement in `supabase/dev-seed.sql` after someone has signed up. Paste it in the SQL editor. Do not run that file as a script.

### 2. Web

```bash
cd web
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Create `web/.env.local` (it is not committed). A local `web/.env.example` may exist, but `.env*` in `web/.gitignore` also ignores it, so treat this block as the reference:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
SUPABASE_SECRET_KEY=sb_secret_...
APP_URL=http://localhost:3000

# Optional. Without these, development prints the verification link in the server console.
RESEND_API_KEY=
EMAIL_FROM=Bibliotech <books@your-domain>

# Optional. Without GEMINI_API_KEY and GEMINI_MODEL the assistant route answers 503.
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.5-flash-lite
GEMINI_FALLBACK_MODEL=gemini-3.1-flash-lite
```

`NEXT_PUBLIC_` values are safe in the browser. `SUPABASE_SECRET_KEY` bypasses row security. It stays on the server: downloads, verification, admin writes, and the featured-count fallback. Never put it in `android/.env` or in a `NEXT_PUBLIC_` / `EXPO_PUBLIC_` name.

Other assistant settings, all optional, are read in `web/src/lib/assistant/config.ts` and listed with defaults in [docs/ai-assistant.md](docs/ai-assistant.md#configuration).

| Script | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run lint` | ESLint |

There is no `npm test` script in `web/`. The web tests run with Node directly. See [Tests](#tests).

Tests are listed under [Tests](#tests).

### 3. Android

```bash
cd android
npm install
copy .env.example .env
npx expo start
```

`android/.env` holds only public values. Expo bundles every `EXPO_PUBLIC_` variable into the app.

```bash
EXPO_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
EXPO_PUBLIC_API_URL=http://192.168.x.x:3000
```

`EXPO_PUBLIC_API_URL` is the web app as the phone can reach it. Use the computer's LAN address, not `localhost`, when the app runs on a device. The phone needs this for downloads, progress, verification email, featured counts (until `book_engagement()` is applied), and the assistant.

| Script | What it does |
|---|---|
| `npm start` | Expo dev server |
| `npm run android` | Native Android build and run |
| `npm run ios`, `npm run web` | Other Expo targets. Not used or tested |
| `npm run lint` | ESLint |

A development build is required after adding a library with native code. Expo Go does not include every module this app uses (`expo-sqlite`, `expo-secure-store`).

### 4. Import books

From `scripts/import-books/`, after `npm install`:

```bash
node import.mjs --dry-run --limit 30
node import.mjs --limit 30
node import.mjs --ids 1342,84,2701
node import.mjs --source gutenberg --limit 220
```

The script reads `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SECRET_KEY` from the environment or from `web/.env.local`. Gutendex supplies metadata. Files come from the Gutenberg harvest, at least two seconds apart. An edition over 5 MB is skipped. A written report lands in `docs/catalog-report.md`.

`npm test` there runs `lib.test.mjs`. The importer uploads the EPUB first and writes `file_path` only after Storage accepts it, so a failed upload leaves a book without a file and a reader is never charged for it.

The apps still ship a small static catalog in `web/src/lib/books.ts` and `android/lib/books.ts`. It is used only when the database catalog is empty or unreachable. Once `books` has rows, those rows replace it. The apps address every book by `books.slug`.

## Tests

Node 22 or newer. CI runs all of these.

```bash
# Web: featured ranking, assistant and its tools, EPUB sanitizer (83 tests)
cd web
node --experimental-strip-types --test src/lib/featured.test.ts src/lib/assistant/assistant.test.ts src/lib/assistant/tools.test.ts src/lib/epub-sanitize.test.ts

# SQL security tests over every migration, in an in-memory Postgres (49 tests)
cd supabase/tests && npm install && npm test

# Importer helpers (9 tests)
cd scripts/import-books && npm install && npm test
```

What each suite covers and what is not tested: [docs/testing.md](docs/testing.md).

## Web routes

| Path | Who | Purpose |
|---|---|---|
| `/` | Public | Landing |
| `/login`, `/register`, `/forgot-password`, `/reset-password` | Public | Account access |
| `/guest` | Public | Start a visitor session and continue to Browse |
| `/verify-email` | Public | Result of the verification link |
| `/browse`, `/search`, `/books/[slug]` | Visitor or account | Catalog |
| `/library`, `/favorites`, `/downloads`, `/profile` | Account | Shelves, history, account |
| `/read/[slug]` | Account | Reader |
| `/admin` and `/admin/*` | Admin | Operations (dashboard, analytics, books, users, activity, account) |
| `/auth/callback` | Public | Exchanges an email code or token for a session (password reset, which also starts a 15-minute recovery session), then opens a same-site page |
| `/privacy`, `/terms` | Public | Policies |
| `/dev/states` | Development only | UI state gallery |

## HTTP API

Route handlers live in `web/src/app/api/`. The web app sends its Supabase cookies. Android sends `Authorization: Bearer <access_token>`. The user id is taken from the verified token, never from the body.

Errors share one shape:

```json
{ "error": { "code": "QUOTA_EXCEEDED", "message": "You've used every download for this month." } }
```

| Method and path | Purpose |
|---|---|
| `GET /api/me` | Account, tier, and the current download period |
| `POST /api/auth/send-verification` | Email a one-time verification link |
| `GET /api/auth/verify?token=` | Consume the link and redirect to `/verify-email` |
| `GET /api/suggest?q=` | Up to six title and author suggestions |
| `GET /api/featured` | Download, favorite, and library counts per slug |
| `POST /api/books/[slug]/download` | Record the download and return a 60-second file URL |
| `GET /api/downloads` | This account's download history |
| `GET` / `PUT /api/books/[slug]/progress` | Read or save the reading place |
| `POST /api/assistant` | Stream an assistant reply |
| `GET /api/assistant/quota` | Questions left today and this month |
| `GET` / `POST /api/assistant/chats` | List or start saved chats |
| `GET` / `DELETE /api/assistant/chats/[id]` | Read or delete one chat |

Field-level detail, status codes, and example bodies are in [docs/api.md](docs/api.md). Assistant limits live in `ai_limits` (unverified 5 a day and 100 a month, verified 20 and 400, admin 40 and 800).

## Data

Tables that matter day to day:

| Table | Holds |
|---|---|
| `profiles` | Display name, role (`user` or `admin`), email verification time |
| `books` | Catalog row, slug, and the private file path |
| `downloads` | One row per account and book: first save, last save, times saved, device label |
| `favorites` | One row per account and book |
| `library_items` | The Library shelf |
| `collections`, `collection_items` | Named groups inside that shelf |
| `reading_progress` | Last spine location and a 0–1 progress value |
| `quota_limits` | Monthly download caps by tier |
| `email_verifications` | Hashed one-time verification links |
| `ai_limits`, `ai_requests` | Assistant caps by tier, and one metadata row per Gemini call (no message text) |
| `ai_chats`, `ai_chat_messages` | Saved assistant chats for verified accounts |
| `admin_audit_log` | What administrators viewed or changed |

Row security limits favorites, library rows, collections, progress, and chats to the owning account. Download rows are written only by `request_download()`, which the API calls with the secret key. Tables, functions, grants, and the migration history are in [docs/database.md](docs/database.md).

## Further reading

Everything below is current unless marked historical. [docs/README.md](docs/README.md) is the full index.

| Document | Subject |
|---|---|
| [docs/architecture.md](docs/architecture.md) | How the pieces fit: sessions, flows, offline, configuration, CI |
| [docs/api.md](docs/api.md) | Every HTTP route: requests, responses, error codes |
| [docs/database.md](docs/database.md) | Tables, functions, grants, quota rules, migration history |
| [docs/security.md](docs/security.md) | Controls, rate limits, headers, and open items |
| [docs/ai-assistant.md](docs/ai-assistant.md) | Assistant design as built: grounding, quotas, refusals, chats |
| [docs/admin.md](docs/admin.md) | The admin site: access, safeguards, audit log |
| [docs/screens.md](docs/screens.md) | Screen inventory for web and Android |
| [docs/testing.md](docs/testing.md) | What is tested, how to run it, what is not |
| [docs/catalog-report.md](docs/catalog-report.md) | Last import report (generated) |
| [design/tokens.md](design/tokens.md) | Color, type, spacing, and motion tokens |
