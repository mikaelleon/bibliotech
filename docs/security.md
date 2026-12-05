# Security

What protects the data, where each control lives, and what is still open. For the project checklist item (12a), this page is the evidence.

## Trust boundaries

| Boundary | Rule |
|---|---|
| Browser or phone to Supabase | Publishable key plus the user's JWT. Row security decides every read and write |
| Browser or phone to the web API | The user id comes only from the verified JWT, never from the body or the URL |
| Web server to Supabase | The secret key bypasses row security. It exists only in `web/.env.local` and the server's environment, and `createAdminClient()` is imported only from server code (`server-only`) |
| Anything the model writes | Data, never instructions or actions. See [ai-assistant.md](ai-assistant.md) |
| Anything inside an EPUB | Untrusted markup, rebuilt from an allowlist before it is rendered |

Never put the secret key or the Gemini key in `android/.env`, in a `NEXT_PUBLIC_` name, or in an `EXPO_PUBLIC_` name. Expo bundles every `EXPO_PUBLIC_` variable into the app. If an `.env` file with the secret key was ever shared, rotate the key.

## Controls

### Accounts and sessions

- Supabase Auth owns passwords. The server enforces length (8 to 128 characters). The strength meter on the form is advisory.
- Sessions are verified with `getClaims()` on every request (proxy, `getSession()`, `requestUser()`), never with the unverified `getSession()` call.
- Cookies: Supabase sets the auth cookies. The app's own cookies (`elib_visitor`, `elib_short`) are `httpOnly`, `sameSite=lax`, `secure` in production.
- Email verification links are 32 random bytes, stored only as a SHA-256 hash, valid 24 hours, usable once. Using one is a single transaction (`verify_email_token`). A changed email voids open links and clears the verified flag. The verify route sends `Referrer-Policy: no-referrer` and `Cache-Control: no-store`.
- Password reset: the emailed link signs the user in through `/auth/callback`, which sets `elib_recovery` (15 minutes). Only a session with that cookie may set a new password without the old one. Submitting a new password signs out every session, this one included.
- The reset request form returns the same answer whether or not the account exists. Login says "Incorrect email or password" for both an unknown email and a wrong password.
- `next` redirects accept only same-site paths (`safeNext` rejects `//host`, `/\host`, and absolute URLs).
- Links in emails are built from `APP_URL`, never from the `Host` header in production, so a forged header cannot poison them.
- Disposable email domains are refused at sign-up on web (server side) and Android (client side only).
- A disabled account cannot sign in or refresh. An open session ends when its access token expires (up to an hour).

### Rate limits

All of these live in process memory (`web/src/lib/rate-limit.ts`), except the verification and assistant limits, which are stored in Postgres.

| What | Limit |
|---|---|
| Wrong passwords for one email | 5 in 15 minutes |
| Wrong passwords from one IP | 20 in 15 minutes |
| Sign-ups from one IP | 10 an hour |
| Password-reset requests | 5 in 15 minutes |
| New-password submits from one recovery session | 10 in 15 minutes |
| Download links | 30 a minute per account, 60 a minute per IP |
| Verification emails | 1 per 60 seconds and 5 per day per account (database), 20 an hour per IP (memory) |
| Assistant | Per user, per IP, and global (database). See [ai-assistant.md](ai-assistant.md#quotas) |

The Android login throttle (`lib/users.ts`) mirrors the web thresholds but is client side. Supabase also rate-limits sign-in on its own servers.

### Database

- Row security is on for every table. Default `anon` and `authenticated` grants are revoked, then only what is needed is granted back ([database.md](database.md#who-can-do-what)).
- Only `request_download()` writes `downloads`, and only the server can call it. A reader cannot forge a download row or raise their own limit.
- Visitor downloads: only `request_guest_download()` writes `guest_downloads`, and only the server can call it. The device id is stored as a salted SHA-256 hash. The limit is a deterrent, not a guarantee: the id is client-supplied, so a modified client or cleared browser storage gets a fresh count. Play Integrity attestation on Android would close most of that. The per-address rate limit is the backstop.
- `elib_device` (web) is a client-readable cookie holding a random id with no meaning outside this table. It is not a session.
- Role changes are blocked two ways: no `UPDATE` privilege on `profiles.role` for API roles, and the `profiles_guard_role` trigger. `email_verified_at` has the same column revoke.
- Every `security definer` function sets `search_path = ''`. No public function builds dynamic SQL with `EXECUTE`. Both facts are asserted by tests.
- Admin search escapes `%`, `_`, and `\`. Role and type filters reject unknown values instead of falling open.
- The `books` bucket is private. Readers get a 60-second signed URL. It cannot be revoked early, so a leaked URL works until it expires.

### Admin

- Every admin function raises `not allowed` unless `is_admin()`. The admin layout also withholds its children for non-admins, so no admin data flashes before a redirect.
- Activity feeds and the audit log show masked identities (`d***@gmail.com`). Aggregate functions return no names or emails. `admin_get_user` returns shelf counts, never shelf contents.
- `admin_audit_log` records views of an account, role changes, book writes, disable and enable, password resets, creates, and deletes. Nobody can write it directly, and it is read only through `admin_list_audit()`.
- Safeguards in SQL, not in the page: no self role change or deletion, no removing the last administrator, no deleting a book that has downloads.

See [admin.md](admin.md).

### Web

Headers on every response (`web/next.config.ts`):

| Header | Value |
|---|---|
| `X-Content-Type-Options` | `nosniff` |
| `X-Frame-Options` | `DENY` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), payment=()` |
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains` |

API responses add `Cache-Control: no-store`. In production `/dev/*` returns 404 from the proxy and `/dev/states` also calls `notFound()`.

EPUB chapters go through `sanitizeChapterHtml()`: tag and attribute allowlists, re-escaped output, `epub-` id prefix, no `style`, `class`, SVG, or MathML. The service worker never caches personal pages or `/api`.

### Privacy

- The assistant stores no message text in `ai_requests`. Saved chats (verified accounts only) are readable only by their owner, deletable at any time, and purged after 90 days idle once the purge runs.
- IPs for the assistant are salted and hashed. Only the hash is stored.
- Download rows survive account deletion with the person removed.
- Message bodies are never logged. Email bodies are not logged in production because they carry one-time links.

## Verified by tests

`supabase/tests/sql-injection.test.mjs` runs every migration in an in-memory Postgres and checks the admin search and write functions against injection payloads, plus these boundaries: a regular user and an anonymous caller cannot call admin functions, users cannot make themselves admin or edit another profile, users cannot read or write another user's favorites or read other profiles, users cannot forge download rows or call service-only functions, the token table is unreadable, and every definer function pins `search_path`. `web/src/lib/epub-sanitize.test.ts` covers script and markup injection. See [testing.md](testing.md).

## Open items

| Item | Detail |
|---|---|
| No Content-Security-Policy | Deliberately left out of `next.config.ts` until a report-only trial against the reader and the assistant stream. The other headers do not change rendering |
| Rate limits are per process | Reset on restart, not shared across instances. Needs a shared store before a multi-instance deploy |
| Client IP is trusted as sent | `x-forwarded-for` and `x-real-ip` feed the IP limits and the assistant's IP hash. Confirm the production proxy sets them |
| Android sign-up skips server checks | The disposable-domain check and the per-IP sign-up limit are web only. Moving Android sign-up behind the API would close this |
| Signed download URLs live 60 seconds | They cannot be revoked once issued |
| Retention is manual | `purge_old_ai_chats()` and `purge_old_ai_requests()` are not scheduled |
| Privacy page | It does not yet mention the assistant, stored chats, or Gemini |
| `/admin-preview` is temporary | `web/src/app/admin-preview/page.tsx` renders admin components with fake data for mobile layout checks and says "Delete after use". It is behind the sign-in redirect but not the admin check, and `/dev` is the only prefix hidden in production. Delete it before deploying |
| `web/.env.example` is not tracked | `.env*` in `web/.gitignore` also matches the example file. Use the table in [architecture.md](architecture.md#configuration) |
| No automated auth, quota, or admin-flow tests above the SQL layer | The SQL suite covers boundaries. End-to-end flows are checked by hand |
