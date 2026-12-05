# Testing

What is tested, how to run it, and what is not covered. Last run: 4 December 2026.

| Suite | Where | Tests | Runs in CI |
|---|---|---|---|
| Web unit tests | `web/src/lib/` | 83 | No |
| SQL security tests | `supabase/tests/` | 49 | No |
| Importer unit tests | `scripts/import-books/lib.test.mjs` | 9 | No |
| Lint | `web` and `android` | | Yes |
| Production build | `web` | | Yes |
| Type check | `web` (part of `next build`) and `android` (`npx tsc --noEmit`) | | Web only |

**CI does not run any test suite.** `.github/workflows/ci.yml` runs lint and the web build, and lint for Android. Adding the three test commands below to it is the cheapest way to raise the testing item on the project checklist.

## Run everything

Node 22 (the version CI uses) runs TypeScript test files directly with type stripping.

```bash
# Web: featured ranking, assistant, EPUB sanitizer
cd web
node --experimental-strip-types --test src/lib/featured.test.ts src/lib/assistant/assistant.test.ts src/lib/assistant/tools.test.ts src/lib/epub-sanitize.test.ts

# SQL: every migration in an in-memory Postgres (PGlite), no Docker or Supabase project
cd supabase/tests
npm install
npm test

# Importer helpers
cd scripts/import-books
npm install
npm test
```

## Web unit tests


| File | Covers |
|---|---|
| `featured.test.ts` | `rankFeatured`: only known literature in recognition order when nothing has been used, downloads, favorites, and library adds raising a book and letting a used book join, and keeping one edition when two titles name the same work |
| `assistant/assistant.test.ts` | `normalizeModelId`, the local filter (injection phrases, code, links, length) and a list of real book questions that must pass, `clampHistory`, `RefusalStripper`, `catalogBlock` (marker and tag stripping), `selectRelevant`, `TailStripper` including split markers and a cut-off block, `parseActions` (unknown slugs, no-ops, the three-action cap, collection names), `shelfBlock`, chat helpers |
| `assistant/tools.test.ts` | Tool mode: declarations match the runner, `search_books` finds by theme and flags shelf status, filters pass through and an empty search is refused, action markers in catalog text are stripped, `get_book_details` and `compare_books`, storage failure never throws, search terms stay free of filter syntax, ranking weighs title and author above summary |
| `epub-sanitize.test.ts` | A list of attack strings and random combinations of markup fragments stay inert. Real content survives: headings, emphasis, lists, tables, entities, safe links (external ones opened apart from the app), inline raster images. Tags are balanced, only an XHTML chapter's body is rendered, and relative links are dropped |

## SQL security tests

`supabase/tests/harness.mjs` creates the roles (`anon`, `authenticated`, `service_role`) and minimal `auth` and `storage` stubs, then applies every file in `supabase/migrations/` in order. A migration that fails to apply fails the suite, so this is also the check that the whole history runs from empty.

`sql-injection.test.mjs`:

- **Admin search treats input as data**: nine payloads (quote breaks, tautologies, `%`, `_`, `\`, a union select, a dollar-quote escape) against `admin_list_users`. Wildcards are escaped. Unknown role and type filters do not fail open.
- **Admin writes treat input as data**: a tautology slug deletes nothing, payload text is stored literally, `javascript:` and `data:` URLs are rejected.
- **Privilege boundaries**: a regular user and an anonymous caller cannot call any admin function. Users can edit their own display name, cannot make themselves admin, cannot edit someone else's profile or read other profiles, cannot read or write another user's favorites, cannot forge download rows or call service-only functions, and cannot read the token table. `admin_set_user_role` still works for an admin.
- **Definer functions**: every `security definer` function in `public` sets an empty `search_path`, and none builds dynamic SQL with `EXECUTE`.

`guest-downloads.test.mjs`:

- **Visitor limit per device**: five new books are counted, the sixth is refused, and a book the device already has stays free at the limit. A second device has its own count. A malformed device id and a book without a file are refused. The limit is read from `quota_limits`.
- **`guest_download_status`**: reports what a device has used, and zero for an unknown one.
- **Closed to clients**: `anon` and `authenticated` can neither read `guest_downloads` nor call the functions.

This suite does not exercise account quota arithmetic, `request_download`, the assistant reservation order, or chat limits. Those are checked by hand against the hosted project.

## Importer tests

`lib.test.mjs` covers slugs, author name flipping, Gutendex catalog filtering, normalized keys for matching existing rows, category choice, harvest parsing, edition choice against the 5 MB cap, and unique slugs. The importer itself (network and Storage) is checked by running it. Its last report is [catalog-report.md](catalog-report.md).

## Not automated

- **Android.** Only lint. There are no component or screen tests.
- **Auth flows, quota, and downloads end to end.** Registration, login, verification email, a download, a repeat download, the monthly reset, and a quota refusal are run by hand on web and Android.
- **Admin flows.** Create, disable, reset, and delete an account, and book writes, are run by hand. The database refusals are covered by the SQL suite.
- **Assistant against Gemini.** Unit tests cover the pure parts. The live call, the fallback model, streaming on a physical Android device, and the refusal behavior need a key and a manual pass.
- **Accessibility, performance, and load.**

Manual passes worth repeating before a release:

| Flow | What to check |
|---|---|
| Sign up and verify | A new account shows limit 5. After the link, limit 10. A changed email clears verification |
| Visitor download | On web and Android, "Continue as guest" then Download. The file lands on the device, the sign-up prompt shows, and the count reads 1 of 5. The 6th new book is refused. Reopening the app or reloading keeps the count. Android asks for a folder first and cancelling costs nothing |
| Download | A new book uses one slot. A repeat asks first and uses none. The 6th new book on the Guest tier is refused with the reset date |
| Admin refusal | A reader opening `/admin` sees the 403 panel. An administrator opening `/library` lands on `/admin`. In production `/dev/states` is 404 |
| Offline | Reload `/browse` in airplane mode. Open a saved book. A progress write made offline is sent on the next open |
| Assistant | An off-topic question is refused and counted. A rejected question spends nothing. Confirming a card changes the shelf. Verified accounts see the chat in History |

## Production gallery check

`/dev/states` calls `notFound()` when `NODE_ENV` is `production`, and the proxy also returns 404 for `/dev/*`, even for a visitor with no session. Check with `npm run build` then `npx next start -p 3456` and request `/dev/states`.
