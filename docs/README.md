# Documentation

Technical documentation for Bibliotech. The project overview, setup steps, and the requirements checklist are in the [root README](../README.md).

## Reference

Kept in step with the code. If you change behavior, change the matching page.

| Page | Read it for |
|---|---|
| [architecture.md](architecture.md) | The big picture: components, who talks to what, sessions and identity, the download and reading flows, offline storage, configuration, CI |
| [api.md](api.md) | Every HTTP route with request, response, and error codes |
| [database.md](database.md) | Schema, row security, functions, quota rules, migration history |
| [security.md](security.md) | Trust boundaries, controls, rate limits, headers, and open items |
| [ai-assistant.md](ai-assistant.md) | How the assistant works, its quotas, prompt rules, chat storage, and settings |
| [admin.md](admin.md) | The admin site: access, safeguards, privacy, audit log |
| [screens.md](screens.md) | Screen inventory for web and Android |
| [testing.md](testing.md) | Test suites, how to run them, and what is not covered |
| [../design/tokens.md](../design/tokens.md) | Color, type, spacing, and motion tokens |
| [../web/README.md](../web/README.md), [../android/README.md](../android/README.md) | Per-app layout and commands |

## Generated

| Page | Source |
|---|---|
| [catalog-report.md](catalog-report.md) | Written by `scripts/import-books/import.mjs` on each import. Do not edit by hand. It records the last import run (209 books), not the live count |

## History

Written during earlier phases. They explain why things are the way they are, and parts are out of date. Each carries a banner. Do not use them as a reference.

| Page | What it was |
|---|---|
| [admin-audit.md](admin-audit.md) | The first admin audit, from the stub-era app. Replaced by [admin.md](admin.md) |
| [phase2-notes.md](phase2-notes.md) | Running log of the move to Supabase: decisions, deviations, spikes. Good for the reasons behind the reader and the importer |
| [phase2-preflight.md](phase2-preflight.md) | Pre-migration research on Supabase setup |
| [prompts/](prompts/) | Briefs given to the coding agent for Phase 2, library UX, and motion |
| [design/landing-2026-11-15/](design/landing-2026-11-15/) | Landing page design log, prototypes, and measurements |
| [design/phase1-deck-2026-11-19/](design/phase1-deck-2026-11-19/README.md) | Design log for the Phase 1 progress deck |
| `Bibliotech_Technical_Documentation_Phase1.pdf` | The Phase 1 technical document. A snapshot of the stub-era app (local JSON accounts). Superseded by the pages above. It is not regenerated from them |

## Conventions

- Plain, short sentences. Tables for facts that have several attributes.
- Name the file or function that holds the truth, so a reader can check it.
- State what is not done as plainly as what is.
- Dates are written out (4 December 2026) or ISO (`2026-12-04`). Migration files use `YYYYMMDDHHMMSS`.
- "Guest" is ambiguous in this project. Say **visitor** for the cookie session with no account, and **unverified account** or **Guest tier** for a signed-up account that has not verified its email.
