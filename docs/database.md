# Database

Supabase Postgres 17 (`supabase/config.toml`), plus Supabase Auth and one private Storage bucket. The hosted project is `bibliotech`. Everything below is in `supabase/migrations/`, applied in filename order. This page describes the schema as it stands after the last migration, then lists the migrations in order.

## Working with migrations

```bash
supabase db push --dry-run     # see what would run
supabase db push               # apply to the linked project
supabase migration new <name>  # new timestamped file
```

Rules the existing files follow, and new ones should too:

- Every `security definer` function sets `search_path = ''` and schema-qualifies every name. A test enforces this ([testing.md](testing.md)).
- Money-like and time-like math runs in UTC (`set timezone = 'UTC'`).
- Every table has row security on. Default `anon` and `authenticated` privileges are revoked, then exactly the needed grants are added back.
- Functions only the server calls are granted to `service_role` and nobody else. The server calls them with the secret key after checking the caller.
- Errors from admin functions are short codes the app maps to messages: `not allowed` (42501), `invalid` (22023), `not found` (P0002), `self`, `last admin`, `has downloads` (23503).
- Do not run `supabase/dev-seed.sql` as a script. It holds commented statements to paste by hand (promote an admin, sample shelf rows).

## Who can do what

| Role | How it reaches the database | Sees |
|---|---|---|
| Visitor (`anon`) | Publishable key, no session | `books`, and `book_engagement()` |
| Reader (`authenticated`) | Publishable key plus the user's JWT | Own rows only (see per-table policies) |
| Administrator | Same as a reader, `profiles.role = 'admin'` | Everything an `admin_*` function returns. Raw tables stay closed except `profiles` and `downloads` selects |
| Server (`service_role`) | Secret key, in route handlers and server actions only | Bypasses row security. Calls the service-only functions |

The admin check is `is_admin()` (stable, security definer, true when `auth.uid()` has `profiles.role = 'admin'`). Every admin function starts with it and raises `not allowed` otherwise.

## Tables

### Accounts

| Table | Columns | Client access |
|---|---|---|
| `profiles` | `id` (= `auth.users.id`), `display_name`, `role` (`user` or `admin`), `created_at`, `email_verified_at` | Select own row. Admins select all. Update `display_name` only |
| `quota_limits` | `tier` (`guest`, `registered`), `max_books`: 5 and 10 | None |
| `email_verifications` | `user_id`, `email`, `token_hash` (SHA-256), `expires_at`, `used_at`, `created_at` | None |

`handle_new_user()` (security definer) creates the profile on sign-up and reads only `display_name` from user metadata, so a client cannot sign up as an admin.

Role and verification are protected twice:

- Column privileges: `UPDATE (role)` and `UPDATE (email_verified_at)` are revoked from `anon` and `authenticated`.
- Trigger `profiles_guard_role` (`guard_profile_role()`) rejects a change to `role` or `id` when `current_user` is `anon` or `authenticated`. It replaced a self-referencing policy that raised "infinite recursion detected in policy for relation profiles". Security-definer functions and the secret key run as other roles and pass.

A changed email (`on_auth_user_email_changed` trigger on `auth.users`) clears `email_verified_at` and voids open links.

### Catalog

| Table | Columns | Client access |
|---|---|---|
| `books` | `id`, `slug` (unique, `^[a-z0-9]+(-[a-z0-9]+)*$`), `title`, `author`, `category`, `language`, `published`, `license`, `source_name`, `source_url`, `source`, `source_id`, `summary`, `summary_short`, `cover_url`, `file_path`, `file_size_bytes` (1 to 5,242,880, or null), `attribution`, timestamps | Select for everyone, including visitors (`books_select_all`). Writes: `admin_save_book` and `admin_delete_book`, and the importer with the secret key |

`(source, source_id)` is unique when both are set. The apps address every book by `slug`. A book with no `file_path` cannot be downloaded.

The private Storage bucket `books` holds the EPUBs: 5 MB cap, `application/epub+zip` only, no client select policy. The importer uploads with the secret key. The download route hands out 60-second signed URLs.

### Reader data

All of these are limited to the owning account by row security. The policy is `(select auth.uid()) = user_id`, or for `collection_items`, ownership of the parent collection.

| Table | Columns | Notes |
|---|---|---|
| `favorites` | `user_id`, `book_id`, `created_at` | Primary key `(user_id, book_id)`. Select, insert, delete |
| `library_items` | `user_id`, `book_id`, `created_at` | The Library shelf. Select, insert, delete. No `anon` grant |
| `collections` | `id`, `user_id`, `name` (1 to 80 chars), `kind`, `created_at` | Named groups inside the Library. Unique on `(user_id, kind, name)`. Full access to own rows |
| `collection_items` | `collection_id`, `book_id`, `position`, `created_at` | A book can sit in several collections. Dropping it from a collection leaves it in the Library |
| `reading_progress` | `user_id`, `book_id`, `cfi`, `progress`, `updated_at` | Select, insert, update, delete on own rows. The web and Android apps write through `PUT /api/books/:id/progress` |

`collections.kind` allows `collection` and `reading_list`. Reading lists were folded into collections (`20261109090000`), so new rows use `collection`. The column stays.

### Downloads

| Table | Columns | Client access |
|---|---|---|
| `downloads` | `user_id` (nullable), `book_id`, `first_downloaded_at`, `last_downloaded_at`, `times_downloaded`, `last_device_label`, `devices text[]` | Select own rows. Admins select all. **No client writes** |

One row per (account, book). Deleting an account sets `user_id` to null (`on delete set null`) so statistics survive. A book that has download rows cannot be deleted by an admin.

`request_download()` is the only writer.

| Table | Columns | Who can read and write |
|---|---|---|
| `guest_downloads` | `device_hash` (SHA-256 of the device id, 64 hex characters), `book_id`, `first_downloaded_at`, `last_downloaded_at`, `times_downloaded`. Primary key (`device_hash`, `book_id`) | None. All client grants revoked, `service_role` only |

One row per (device, book) for a visitor with no account. The raw device id is never stored. Only `request_guest_download()` writes it.

### Assistant

| Table | Holds | Client access |
|---|---|---|
| `ai_limits` | `tier`, `per_day`, `per_month`: guest 5 and 100, registered 20 and 400, admin 40 and 800 | None |
| `ai_requests` | One row per Gemini call: `user_id`, `ip_hash`, `status` (`pending`, `ok`, `refused`, `partial`, `failed`), `model`, token counts, `latency_ms`, `counts_for_quota`. **Metadata only, never message text** | None |
| `ai_chats` | `id`, `user_id`, `title` (1 to 80), `created_at`, `updated_at` | Select and delete own rows |
| `ai_chat_messages` | `id`, `chat_id`, `user_id`, `seq`, `role` (`user` or `model`), `body` (1 to 4000) | Select own rows |

`ai_chat_messages` is the one place message text is stored. See [ai-assistant.md](ai-assistant.md).

### Audit

`admin_audit_log` (`id`, `admin_id` set null on delete, `action`, `target_user_id`, `detail jsonb`, `created_at`). Row security is on with no policies and no grants. Rows are written by `admin_log()` and read by `admin_list_audit()` only.

## Functions

### Downloads and quota

| Function | What it does | Callable by |
|---|---|---|
| `account_tier(uid)` | `admin`, `registered` (email verified), or `guest` | Server functions only |
| `quota_period(anchor, now)` | The current monthly window, anchored on the registration time in UTC. Months are added to the anchor itself, so Jan 31 renews Feb 28 or 29, then Mar 31 | `authenticated`, `service_role` |
| `quota_status(uid)` | `{ tier, used, limit, periodStart, resetsAt }`. `used` is books first downloaded in the current period | `service_role` |
| `my_quota()` | `quota_status` for `auth.uid()`. Never takes an id | `authenticated` |
| `request_download(user, book, device, confirm_repeat)` | The only writer of `downloads`. Takes a per-user advisory lock. Returns a status: `forbidden`, `not_found`, `not_available`, `already_downloaded`, `repeat_ok`, `quota_exceeded`, `ok`, plus `used`, `limit`, `tier`, `resetsAt` | `service_role` |
| `request_guest_download(device, book)` | The only writer of `guest_downloads`. Takes a per-device advisory lock. Counts new books in a monthly window that starts at the device's first download, against the `guest` limit in `quota_limits`. A book the device already has is free. Returns `ok`, `repeat_ok`, `quota_exceeded`, `not_available`, or `not_found` (malformed id), plus `used`, `limit`, `resetsAt` | `service_role` |
| `guest_download_status(device)` | `{ used, limit, resetsAt }` for a device, zero for a new one. Lets the book page show the count before the first download | `service_role` |
| `verify_email_token(hash)` | Checks and consumes a token in one transaction and sets `email_verified_at`. Statuses: `verified`, `already_verified`, `invalid`, `used`, `expired`, `email_changed` | `service_role` |
| `book_engagement()` | Per slug: downloads (including repeats), favorites, library adds. Aggregates only, no account ids. Rows with no activity are left out | `anon`, `authenticated` |

Quota rules: unverified accounts get 5 new books a period, verified accounts 10, administrators none. A book already in the account's history never uses another slot, whatever its date. The period is anchored on `profiles.created_at`, not the calendar month.

### Admin

All check `is_admin()`. All are granted to `authenticated` and revoked from `anon` and `public`. Aggregate functions return no names or emails; the others mask identity (`mask_identity`, for example `d***@gmail.com`).

| Function | Purpose |
|---|---|
| `admin_stats(p_days)` | Dashboard and analytics counts. `p_days` is 7, 30, or 90 (anything else becomes 30). Unique downloads (one per reader and book) and download events (every save), per-day series, guest and repeat counts, top books with slugs |
| `admin_insights(p_days)` | Signups per day, the verification funnel, quota pressure, catalog health, reading activity. Aggregates only |
| `admin_list_users(search, lim, off, p_role, p_type)` | Search, role filter, and tier filter run in SQL. Wildcards are escaped. Returns `total_count`, tier, this period's usage, and whether the account is disabled |
| `admin_get_user(p_user)` | One account plus shelf counts (never shelf contents). Writes a `view_user` audit row |
| `admin_list_downloads(lim, off)` | Download rows with a masked reader, title, dates, `times_downloaded`, `total_count` |
| `admin_list_audit(lim, off)` | The audit log with masked identities |
| `admin_log(action, target, detail)` | Appends an audit row |
| `admin_set_user_role(user, role)` | Refuses `self` and removing the `last admin`. Locks admin rows so two demotions cannot race |
| `admin_save_book(...)` | Create or update by slug. Validates fields, rejects `javascript:` and `data:` URLs |
| `admin_delete_book(slug)` | Refuses with `has downloads` when download rows exist |
| `admin_guard_target(user, allow_self)` | Shared check before an account action: admin only, target exists, not yourself |

Disable, delete, create, and password reset change `auth.users`, so they run in the app through the Auth admin API (`web/src/lib/admin-actions.ts`), each followed by an `admin_log` call.

### Assistant

| Function | What it does | Callable by |
|---|---|---|
| `ai_usage_snapshot(uid)` | Tier, used today and this month, limits, reset times | `service_role` |
| `reserve_ai_request(user, ip_hash, global_daily, global_rpm, ip_daily, burst_seconds)` | Atomic, per-user lock. Checks in order: burst (`too_fast`), in flight (`busy`), daily and monthly (`daily_limit`, `monthly_limit`), per-IP (`ip_limit`), global daily (`assistant_resting`), global per-minute (`busy_try_again`). On success inserts a `pending` row and returns its `requestId` | `service_role` |
| `finish_ai_request(id, status, model, prompt, output, ms)` | Closes the row | `service_role` |
| `log_ai_extra_call(user, ip_hash, model, status)` | Records a fallback-model retry that Google also counts | `service_role` |
| `ai_quota_status(uid)` | Usage for the response stream | `service_role` |
| `my_ai_quota()` | Usage for `auth.uid()` | `authenticated` |
| `purge_old_ai_requests(days)` | Retention helper, default 90 days | `service_role` |
| `append_ai_chat_turn(user, chat, title, user_text, model_text)` | The only chat writer. Creates the chat for verified accounts, keeps the 50 newest chats, refuses past 200 messages (`chat_full`) | `service_role` |
| `purge_old_ai_chats(days)` | Deletes chats idle for 90 days. Not scheduled: call it from a job or by hand | `service_role` |

`ai_requests` counting: the user's quota counts rows with `counts_for_quota` and status other than `failed`. Global, per-minute, and per-IP counters count every row, because Google counts failed and fallback calls against the project. A `pending` row older than 60 seconds counts as finished, so a crash cannot block a user.

## Migration history

| File | What it adds |
|---|---|
| `001_base_schema.sql` | `profiles`, `books`, `downloads`, `favorites`, `handle_new_user()`, base policies and grants |
| `002_admin_and_library.sql` | `library_items`, `is_admin()`, admin select policies, first `admin_stats` and `admin_list_users`, the role column revoke |
| `003_admin_support.sql` | Replaces both admin functions, adds `admin_list_downloads` |
| `20261107140322_catalog_slugs.sql` | `books.slug`, the first 19 books |
| `20261107141845_email_verified_at.sql` | `profiles.email_verified_at` |
| `20261107142501_quota_and_verification.sql` | `quota_limits`, tiers, monthly period, `downloads` reshaped to one row per (user, book), `request_download`, `my_quota`, email verification, the email-change trigger, admin functions for tiers |
| `20261107233000_book_files.sql` | File columns on `books`, the `books` bucket, the file check in `request_download`, `reading_progress` |
| `20261109083000_collections.sql` | `collections`, `collection_items` |
| `20261109090000_collections_only.sql` | Folds reading lists into collections |
| `20261109100000_download_devices.sql` | `downloads.devices`, `request_download` records every device |
| `20261109120000_clean_book_titles.sql` | Strips MARC subfield codes from imported titles. Slugs unchanged |
| `20261110090000_admin_privacy.sql` | `admin_audit_log`, `admin_log`, `admin_list_audit`, `mask_identity`, `admin_get_user`, SQL-side user search and filters |
| `20261111090000_admin_analytics.sql` | `admin_stats(p_days)` with unique downloads versus events |
| `20261112090000_admin_writes.sql` | `admin_set_user_role`, `admin_save_book`, `admin_delete_book` |
| `20261113090000_admin_accounts.sql` | Downloads survive account deletion, `admin_guard_target`, disabled flag in user lists |
| `20261114090000_admin_insights.sql` | `admin_insights` |
| `20261119100000_featured_books.sql` | `book_engagement()` |
| `20261119110000_ai_assistant.sql` | `ai_limits`, `ai_requests`, the reservation and quota functions |
| `20261119140000_ai_chats.sql` | `ai_chats`, `ai_chat_messages`, `append_ai_chat_turn`, `purge_old_ai_chats` |
| `20261125090000_profiles_role_guard.sql` | Drops the recursive `profiles_keep_own_role` policy, adds the `profiles_guard_role` trigger |
| `20261126090000_guest_device_downloads.sql` | `guest_downloads`, `request_guest_download`, `guest_download_status`: the visitor download limit, kept per device |

Files `001` to `003` use short numeric names from before the project adopted `supabase migration new`. They sort first and still apply in order.

## Local checks

The SQL tests load every migration into an in-memory Postgres, so a migration that fails to apply fails the suite. See [testing.md](testing.md).
