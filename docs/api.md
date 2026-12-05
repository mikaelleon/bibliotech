# HTTP API

Next.js route handlers in `web/src/app/api/`. The web app and the Android app call the same endpoints. Anything else in the stack (catalog reads, shelves, collections, admin) goes straight to Supabase or through server actions and is not part of this API. See [architecture.md](architecture.md) for which client uses what.

## Conventions

**Who is calling.** The web app sends its Supabase cookies. Android sends `Authorization: Bearer <access_token>` (the Supabase session's access token). `requestUser()` in `web/src/lib/supabase/request.ts` verifies the JWT with `getClaims()` and takes the user id only from it. A request body never names the user.

**Which database role runs the query.**

| Route | Runs as |
|---|---|
| `me`, `downloads`, `books/:id/progress` (read and write), `assistant/quota`, `assistant/chats*` | The caller, so row security applies |
| `books/:id/download`, `auth/*`, `assistant` (quota reservation and chat save) | The secret key, after the caller has been checked |
| `suggest`, `featured` | No account needed |

**Errors.** One shape:

```json
{ "error": { "code": "COOLDOWN", "message": "Wait 42 seconds before sending another link.", "retryAfterSeconds": 42 } }
```

Extra fields sit beside `code` and `message`. Responses carry `Cache-Control: no-store`.

Error codes come in two spellings, and clients should compare them as written:

- Account, download, and progress routes use **UPPER_SNAKE** (`UNAUTHENTICATED`, `QUOTA_EXCEEDED`).
- Assistant routes use **lower_snake** (`unauthenticated`, `daily_limit`).

Every route that needs an account answers `401 UNAUTHENTICATED` (or `unauthenticated`) when there is no valid session or token. The tables below list only the other codes.

**Rate limits.** Per-IP and per-account caps held in process memory. They reset on restart and are not shared between instances. See [security.md](security.md).

| Route | Limit |
|---|---|
| `POST /api/auth/send-verification` | 20 requests an hour per IP, plus the database limits below |
| `POST /api/books/:id/download` | 30 a minute per account, 60 a minute per IP |
| `POST /api/assistant` | Database counters, see [ai-assistant.md](ai-assistant.md) |

## Account

### GET /api/me

The caller's account and current download period.

```json
{
  "id": "6f1c...",
  "email": "reader@example.com",
  "name": "Reader",
  "role": "user",
  "tier": "guest",
  "verified": false,
  "used": 2,
  "limit": 5,
  "periodStart": "2026-11-07T14:30:12+00:00",
  "resetsAt": "2026-12-07T14:30:12+00:00"
}
```

`tier` is `guest` (email not verified), `registered` (verified), or `admin`. Here "guest" is the database tier name for an unverified account. It is not the "Continue as guest" visitor session. A visitor can call this route without an account by sending `X-Device-Id` instead of a token. The web app uses a random id kept in localStorage and mirrored to the `elib_device` cookie for a year; the Android app uses the Android ID. The server hashes it (SHA-256), and `request_guest_download()` counts new books per device in the `guest_downloads` table, in a monthly window that starts at the device's first download, with the limit read from `quota_limits` (`guest`). Re-downloading a book the device already has is free. The response is `{ url, expiresIn, used, limit, repeat, guest: true }`. A sixth new book returns 403 `QUOTA_EXCEEDED` with `tier: "visitor"`, `used`, `limit` and `resetsAt`. A browser has no hardware id, so clearing both localStorage and cookies resets a web visitor.

| Status | Code | When |
|---|---|---|
| 500 | `ACCOUNT_UNAVAILABLE` | The profile or the quota could not be read |

### POST /api/auth/send-verification

Emails a one-time verification link to the caller's address. No body.

```json
{ "status": "sent", "message": "Link sent. Check your inbox." }
```

`status` is `sent` or `already_verified`.

| Status | Code | When |
|---|---|---|
| 429 | `COOLDOWN` | A link was sent in the last 60 seconds (`retryAfterSeconds`) |
| 429 | `DAILY_LIMIT` | Five links in the last 24 hours |
| 429 | `RATE_LIMITED` | More than 20 requests an hour from one address (`retryAfterSeconds`) |
| 400 | `NO_EMAIL` | The account has no email |
| 502 | `SEND_FAILED` | The email service refused. The stored link is deleted and the attempt does not count |

Links are 32 random bytes, expire after 24 hours, and work once. Only the SHA-256 hash is stored (`email_verifications`). Without `RESEND_API_KEY` and `EMAIL_FROM`, development prints the link to the server console and production refuses to send.

### GET /api/auth/verify?token=...

The link in the email. Works without being signed in, so it can be opened on any device. It uses the token once, then redirects (303) to `/verify-email?status=<status>` with `Referrer-Policy: no-referrer`.

| status | Meaning |
|---|---|
| `verified` | The account is now in the verified tier (10 a month) |
| `already_verified` | Nothing changed |
| `used` | The link was used before |
| `expired` | Older than 24 hours |
| `email_changed` | The account's email changed after the link was sent |
| `invalid` | Unknown or malformed token |
| `error` | Server problem |

## Catalog

### GET /api/suggest?q=...

Up to six title and author matches, no account needed. `q` is trimmed, lowercased, and cut to 80 characters. An empty `q` returns an empty list. Ranking: title prefix, author prefix, a title word prefix, title contains, author contains. Ties sort by title. A result shows the short title unless two results would read the same.

```json
{ "suggestions": [ { "id": "pride-and-prejudice", "title": "Pride and Prejudice", "author": "Jane Austen" } ] }
```

`id` is the book slug.

### GET /api/featured

Engagement counts per book slug, no account needed and no user ids. Android uses it for the Featured shelf when `book_engagement()` is not installed. Web reads the same numbers on the server.

```json
{ "scores": { "dracula": { "downloads": 4, "favorites": 2, "libraryAdds": 3 } } }
```

Only books with at least one count appear. The ranking itself runs on the client or the server, in `featured.ts` on each side. See the Featured section of the [README](../README.md#featured-books).

## Downloads and reading

### POST /api/books/:id/download

`:id` is the book slug. Starts a download for the signed-in reader. Administrators are refused. The body is optional:

```json
{ "deviceLabel": "Android", "confirmRepeat": false }
```

`deviceLabel` is cut to 80 characters. `request_download()` decides the outcome. A new book counts against the monthly quota. A book already in the account's history needs `confirmRepeat: true` and does not use a slot.

```json
{ "url": "https://...", "expiresIn": 60, "used": 3, "limit": 5, "repeat": false }
```

The URL is a signed read of the private `books` bucket. It lasts 60 seconds and cannot be revoked. If the history row is written and signing then fails, the book stays in history and a retry does not use another download.

| Status | Code | When |
|---|---|---|
| 403 | `FORBIDDEN_ROLE` | The account is an administrator |
| 403 | `QUOTA_EXCEEDED` | No downloads left this period (`used`, `limit`, `tier`, `resetsAt`) |
| 404 | `BOOK_NOT_FOUND` | No catalog row for the slug |
| 404 | `BOOK_NOT_AVAILABLE` | The row has no file |
| 404 | `ACCOUNT_NOT_FOUND` | `request_download` could not find the account |
| 409 | `ALREADY_DOWNLOADED` | Already in history. Send `confirmRepeat: true` (`lastDownloadedAt`) |
| 429 | `RATE_LIMITED` | Over the per-account or per-IP cap |
| 500 | `CATALOG_UNAVAILABLE` | The book lookup failed |
| 500 | `DOWNLOAD_FAILED` | `request_download` failed or returned an unknown status |
| 500 | `FILE_UNAVAILABLE` | The history row exists but the signed URL could not be created |

A successful call also revalidates `/browse`, so the Featured shelf sees the new count.

### GET /api/downloads

The caller's download history, most recently saved first.

```http
GET /api/downloads?page=1&pageSize=20
```

`page` starts at 1. `pageSize` defaults to 50 and is at most 50.

```json
{
  "downloads": [
    {
      "id": "pride-and-prejudice",
      "title": "Pride and Prejudice",
      "author": "Jane Austen",
      "firstDownloadedAt": "2026-11-07T15:00:00+00:00",
      "lastDownloadedAt": "2026-11-09T09:12:00+00:00",
      "times": 2,
      "device": "Android",
      "devices": ["Web", "Android"]
    }
  ],
  "page": 1,
  "pageSize": 20,
  "total": 1
}
```

`device` is the label of the latest save. `devices` lists every device that saved the book.

| Status | Code | When |
|---|---|---|
| 500 | `HISTORY_UNAVAILABLE` | The history could not be read |

### GET /api/books/:id/progress

Saved reading position for this account. `:id` is the slug.

```json
{ "cfi": "epubcfi(/6/2)", "progress": 0.04, "updatedAt": "2026-11-07T15:10:00+00:00" }
```

`cfi` is null and `progress` is 0 when nothing has been saved. The position is a spine location (`epubcfi(/6/{(index+1)*2})`), not a character offset.

### PUT /api/books/:id/progress

```json
{ "cfi": "epubcfi(/6/4)", "progress": 0.08, "updatedAt": "2026-11-07T15:12:00+00:00" }
```

`cfi` is required and cut to 200 characters. `progress` is clamped to 0 to 1. `updatedAt` is the client's time. The server caps it at its own clock, so a device set to the future cannot block later saves. A write older than the stored `updated_at` returns `{ "saved": false, "updatedAt": "<stored>" }` and leaves the row. Otherwise `{ "saved": true, "updatedAt": "..." }`.

| Status | Code | When |
|---|---|---|
| 400 | `INVALID_BODY` | Not JSON, or no position |
| 404 | `BOOK_NOT_FOUND` | No catalog row for the slug (GET and PUT) |
| 500 | `PROGRESS_UNAVAILABLE` | The row could not be read or written (GET and PUT) |

## Assistant

Design, limits, and prompt rules are in [ai-assistant.md](ai-assistant.md). This section is the wire contract. Error codes here are lower_snake.

### POST /api/assistant

```json
{ "message": "Suggest a short classic", "history": [{ "role": "user", "text": "..." }, { "role": "model", "text": "..." }], "chatId": "0b8f3c0e-..." }
```

`message` is required. `history` is optional and clamped on the server (known roles, last 6 turns). `chatId` is a UUID the client picks for a new chat. Registered (verified) accounts keep chats. For them, a stored chat replaces the client's `history`. Other accounts can chat, but nothing is saved.

On success the response is `text/event-stream` (`Cache-Control: no-store, no-transform`). Events, in order:

| Event | Data | Notes |
|---|---|---|
| `meta` | `{ "quota": { ... } }` | First. Usage so the panel can show what is left |
| `delta` | `{ "text": "..." }` | Many. Append to the reply |
| `status` | `{ "text": "Searching the library…" }` | Tool mode only. Sent while the server looks something up, before the text arrives. Clients that ignore unknown events are unaffected |
| `chat` | `{ "id": "...", "title": "..." }` | Only when the exchange was saved |
| `error` | `{ "code": "stream_error", "message": "..." }` | The stream broke after text started |
| `actions` | `{ "actions": [ ... ] }` | Up to three proposed shelf changes, already checked. Absent when none |
| `suggestions` | `{ "suggestions": ["...", "..."] }` | Up to three follow-up questions. Absent when none, and after an `error` |
| `done` | `{ "quota": { ... }, "refused": false }` | Last |

`quota` has this shape (also returned by `GET /api/assistant/quota`):

```json
{ "tier": "registered", "usedToday": 3, "limitToday": 20, "usedMonth": 11, "limitMonth": 400, "resetsDailyAt": "2026-11-20T00:00:00+00:00", "resetsMonthlyAt": "2026-12-01T00:00:00+00:00" }
```

An action proposal:

```json
{ "id": "add_library:dracula", "type": "add_library", "slug": "dracula", "title": "Dracula", "label": "Add “Dracula” to your Library" }
```

`type` is `add_library`, `remove_library`, `favorite`, `unfavorite`, `add_to_collection`, or `create_collection`. Collection actions add `collectionName` and, for an existing collection, `collectionId`. The model never runs an action. The reader confirms each one on a card, and the client then calls the normal shelf paths.

Errors before the stream starts:

| Status | Code | Meaning |
|---|---|---|
| 400 | `rejected` | Unreadable body, or failed the local filter (empty, too long, injection phrase, code or too many links). No quota spent |
| 401 | `unauthenticated` | Not signed in |
| 409 | `chat_full` | The saved chat has 200 messages. Start a new chat. No quota spent |
| 429 | `too_fast` | Under 3 seconds since the last question (`retryAfter`) |
| 429 | `busy` | An earlier answer is still streaming |
| 429 | `daily_limit` | Today's questions used (`resetsAt`) |
| 429 | `monthly_limit` | This month's questions used (`resetsAt`) |
| 429 | `busy_try_again` | Global per-minute cap (`retryAfter`) |
| 429 | `ip_limit` | Per-IP daily cap |
| 500 | `assistant_unavailable` | The reservation call failed |
| 502 | `upstream_error` | Gemini failed on the primary and the fallback, or the catalog could not load. Not charged |
| 503 | `assistant_unavailable` | No `GEMINI_API_KEY` or model, or no salt to hash the IP in production |
| 503 | `assistant_resting` | The global daily budget is used |

### GET /api/assistant/quota

```json
{ "quota": { "tier": "guest", "usedToday": 1, "limitToday": 5, "usedMonth": 1, "limitMonth": 100, "resetsDailyAt": "...", "resetsMonthlyAt": "..." } }
```

| Status | Code | When |
|---|---|---|
| 500 | `quota_unavailable` | `my_ai_quota()` failed |

### GET /api/assistant/chats

The caller's saved chats, most recently used first, at most 50.

```json
{ "chats": [ { "id": "0b8f3c0e-...", "title": "Suggest a short classic", "updatedAt": "2026-11-19T10:00:00+00:00" } ] }
```

| Status | Code | When |
|---|---|---|
| 500 | `chats_unavailable` | The list could not be read |

### DELETE /api/assistant/chats

Deletes every chat of the caller. Returns `{ "ok": true }`. Failure is `500 delete_failed`.

### GET /api/assistant/chats/:id

One chat and its messages, oldest first, at most 200.

```json
{ "chat": { "id": "...", "title": "..." }, "messages": [ { "id": "...", "role": "user", "text": "..." }, { "id": "...", "role": "model", "text": "..." } ] }
```

| Status | Code | When |
|---|---|---|
| 404 | `chat_not_found` | Not a UUID, or not one of the caller's chats |
| 500 | `chats_unavailable` | The chat could not be read |

### DELETE /api/assistant/chats/:id

Deletes one chat and its messages. Returns `{ "ok": true }`. `404 chat_not_found` for a malformed id, `500 delete_failed` on failure.

## Not an API

These live beside the routes above and are easy to mistake for part of it:

- `/auth/callback` exchanges a Supabase email code (PKCE) or `token_hash` (link opened in another browser) for a session, then opens a same-site `next`. A reset link also sets the short-lived `elib_recovery` cookie. A dead reset link lands on `/forgot-password?expired=1`.
- `/guest` starts the visitor session (`elib_visitor` cookie).
- The `/api/*` prefix is never redirected to Log in by the proxy. Each handler answers 401 itself.
