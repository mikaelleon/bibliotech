# Bibliotech web

The reader site, the admin site, and the HTTP API the Android app calls. Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4.

> This is not the Next.js you may know. Read the relevant guide in `node_modules/next/dist/docs/` before changing routing, caching, or streaming. See `AGENTS.md`.

Project overview and setup: [../README.md](../README.md). How the web app fits with Supabase and Android: [../docs/architecture.md](../docs/architecture.md).

## Run

```bash
npm install
npm run dev      # http://localhost:3000
npm run lint
npm run build
npm run start
```

Needs `web/.env.local`. The variables are listed in the root README and in [architecture.md](../docs/architecture.md#configuration). In development, a missing `RESEND_API_KEY` prints verification links to the server console, and a missing `GEMINI_API_KEY` makes the assistant answer 503.

Tests have no npm script. From this folder:

```bash
node --experimental-strip-types --test src/lib/featured.test.ts src/lib/assistant/assistant.test.ts src/lib/assistant/tools.test.ts src/lib/epub-sanitize.test.ts
```

## Layout

| Path | Holds |
|---|---|
| `src/proxy.ts` | Refreshes the Supabase session on every request, redirects signed-out visitors to Log in, hides `/dev` in production |
| `src/app/(app)/(reader)/` | Reader routes: browse, search, library, favorites, downloads, profile, read |
| `src/app/(app)/books/[id]/` | Book detail. Open to visitors |
| `src/app/(app)/admin/` | Admin routes. The layout refuses non-admins |
| `src/app/api/` | Route handlers. Contract: [../docs/api.md](../docs/api.md) |
| `src/app/auth/callback/`, `src/app/guest/` | Email-code exchange and the visitor session. No screens |
| `src/app/login`, `register`, `forgot-password`, `reset-password`, `verify-email` | Account access pages |
| `src/components/` | UI. `ui/` holds the Radix-based primitives. `ai-assistant.tsx` and `reader.tsx` are the two large client components |
| `src/lib/session.ts`, `supabase/` | Per-request session, the three Supabase clients (browser, server cookie, secret key), and `requestUser()` for API routes |
| `src/lib/device-id.ts`, `guest-downloads.ts` | Browser device id (localStorage plus `elib_device` cookie) and the server helpers that hash it and read a visitor's count |
| `src/lib/actions.ts`, `admin-actions.ts` | Server actions for readers and for admins |
| `src/lib/records.ts`, `collections.ts`, `progress.ts` | Shelf, collection, and progress reads and writes as the user |
| `src/lib/catalog.ts`, `books.ts` | Catalog from `books` with a one-minute cache, and the static fallback list |
| `src/lib/featured.ts`, `featured-books.ts` | Featured ranking (pure) and its data |
| `src/lib/assistant/` | The assistant pipeline: filter, prompt, Gemini client, actions, chats |
| `src/lib/epub.ts`, `epub-sanitize.ts` | EPUB unzip and the chapter HTML allowlist |
| `src/lib/offline-books.ts`, `device-cache.ts`, `public/sw.js` | IndexedDB saved books, progress queue, and the service worker |
| `src/lib/rate-limit.ts` | In-memory rate limits. Per process |
| `src/lib/verification.ts`, `email.ts` | Verification links and the Resend sender |
| `src/lib/cover.ts`, `cover-symbols.ts` | Generated book covers (SVG). No imported art |
| `src/app/globals.css`, `src/lib/motion.ts` | Tokens as CSS variables and motion numbers. Source: [../design/tokens.md](../design/tokens.md) |

## Conventions

- Server-only modules start with `import "server-only"`. The secret-key client (`lib/supabase/admin.ts`) must never be imported from a client component.
- Check the caller before using the secret key: `requestUser()` in API routes, `isAdminSession()` for admin work.
- Read the session with `getSession()` (cached per request, verified with `getClaims()`). Do not call Supabase's `getSession()` on the server.
- Every API error goes through `apiError()` in `lib/api-response.ts` so the shape stays `{ error: { code, message } }`.
- Sessions are dynamic. `next.config.ts` leaves Cache Components off because the session is read on every screen.
- `/dev/states` is a state gallery for development. It must stay 404 in production.
