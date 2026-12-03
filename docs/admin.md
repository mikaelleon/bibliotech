# Admin

The operator side of the web app. Administrators do not browse, download, or read. On Android they see a notice and a Log out button (`app/admin-notice.tsx`).

This replaces the early audit in [admin-audit.md](admin-audit.md), which describes the stub-era app and is kept as history.

## Access

- An administrator is a profile with `role = 'admin'`. The first one is promoted by hand: sign up, then paste the commented statement in `supabase/dev-seed.sql` into the SQL editor. Do not run that file as a script.
- After login, an administrator lands on `/admin`. Opening `/`, `/browse`, `/search`, `/books/*`, `/library`, `/favorites`, or `/profile` sends them back to `/admin`. Below 768px the four operator items become tabs.
- A visitor with no session is sent to Log in by `proxy.ts`. A signed-in reader who opens `/admin/*` sees the 403 panel. `admin/layout.tsx` renders nothing from the page until `isAdminSession()` is true, and each page repeats the check before it reads data.
- The database is the real gate. Every `admin_*` function raises `not allowed` unless `is_admin()`. A reader who calls one directly gets the same refusal. See [database.md](database.md#admin).

## Screens

| Route | Purpose |
|---|---|
| `/admin` | Dashboard: counts, accounts that need attention, latest registrations, latest downloads |
| `/admin/analytics` | Download chart over 7, 30, or 90 days, top books, signups, the verification funnel, quota pressure, catalog health, reading activity. Aggregates only |
| `/admin/books` | Catalog list with search and category filters in the URL, pagination, and a row menu |
| `/admin/books/new`, `/admin/books/[id]/edit` | Book form. Validates title, author, category, license, and `http(s)` URLs |
| `/admin/users` | Account list. Search, role and type filters, and paging run in SQL |
| `/admin/users/new` | Create an account, by password or by emailed invite, with a role |
| `/admin/users/[id]` | One account: tier, verification date, this period's downloads, shelf counts. Change role, disable or enable, send a password reset, delete |
| `/admin/activity` | The audit log, 25 a page. Linked from the Users page |
| `/admin/account` | The administrator's own name and password. Linked from the account menu |
| `/admin/downloads` | Redirects to `/admin/analytics` |

Each admin route has loading and error states (`admin/loading.tsx`, `admin/error.tsx`).

## What an administrator can change

| Action | How | Safeguards |
|---|---|---|
| Create, edit a book | `admin_save_book` | Required fields checked in SQL. `javascript:` and `data:` URLs rejected |
| Delete a book | `admin_delete_book` | Refused when any download row exists, so statistics stay honest |
| Change a role | `admin_set_user_role` | Not your own, and never the last administrator. Admin rows are locked so two demotions cannot race |
| Disable or enable an account | Auth admin API, ban for about 100 years or `none` | Not your own. An open session ends when its token expires |
| Send a password reset | Auth admin API, link opens `/auth/callback?next=/reset-password` | |
| Delete an account | Auth admin API | Not your own. Favorites, library, collections, progress, and chats go with it. Download rows stay with the person cleared |
| Create an account | Auth admin API (password with email confirmed, or invite), then the role | Role set through `admin_set_user_role` |

Book and role writes call SQL functions as the signed-in administrator. Account actions need the Auth admin API, so they run in `web/src/lib/admin-actions.ts` with the secret key after `adminClient()` or `guarded()` has checked that the caller is an administrator. Each action then appends an audit row.

## Privacy

- Dashboard and activity feeds show masked identities, never a full address.
- `admin_get_user` returns shelf **counts**, never what is on a shelf.
- Analytics and insights return no names or emails.
- Viewing an account is itself logged (`view_user`).

## Audit log

Actions recorded: `view_user`, `set_role`, `create_book`, `update_book`, `delete_book`, `disable_user`, `enable_user`, `reset_password`, `create_user`, `delete_user`. Each row has the acting admin, the action, the target account (null for books and for deleted accounts), a small `detail` object, and the time. The table has no policies and no grants. It is written by `admin_log()` and read through `admin_list_audit()`.

## Open items

- The audit log has no filters or export.
- Account disable takes effect at token expiry, not instantly.
- The assistant is not in the admin figures yet ([ai-assistant.md](ai-assistant.md#open-items)).
