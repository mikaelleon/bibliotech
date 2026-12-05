# Screens

Every screen, who can open it, where it lives, and the states it handles. Roles are defined in [architecture.md](architecture.md#identity-and-sessions): a **visitor** ("Continue as guest", no account), a **reader** (an account, unverified or verified), and an **admin**.

## Reader and public

| Screen | Who | Web | Android | States |
|---|---|---|---|---|
| Landing | Anyone. Admins are sent to `/admin` | `/` | none | Rotating first lines of real books, search |
| Log in | Anyone signed out. Signed-in accounts are sent home. Visitors can still open it to upgrade | `/login` | `(auth)/login` | Wrong password (same message for an unknown email), rate-limit wait |
| Register | As Log in | `/register` | `(auth)/register` | Field validation, disposable email, existing account |
| Forgot password | As Log in | `/forgot-password` | `(auth)/forgot-password` | Invalid email. "Check your email" replaces the form, resend waits 30 seconds |
| Reset password | Opened from the email link | `/reset-password` | none (the email opens the web page) | Expired or missing link |
| Verify email result | Anyone with the link | `/verify-email?status=` | none (opens in the phone's browser) | One message per status ([api.md](api.md#get-apiauthverifytoken)) |
| Continue as guest | Anyone | `/guest` (redirect) | Continue button on the sign-in screen | |
| Browse | Visitor, reader | `/browse` | Browse tab | Featured shelf, category filter, skeleton, empty category, retry |
| Search | Visitor, reader | `/search` | `search` | Suggestions, skeleton, no matches, retry |
| Book detail | Visitor, reader | `/books/[slug]` | `book/[id]` | Missing book, no file, Download and Save (with quota dialog, repeat confirmation, progress, retry), Read and Remove from device once saved. Visitors: Download to the device, count of 5, sign-up prompt after, limit dialog |
| Read | Reader | `/read/[id]` | `read/[id]` | Contents, type size, themes, percent, Listen. Not on the device: back to the book page |
| My Library | Reader. Visitors see a locked panel | `/library` | Library tab | Collections, "On this device", empty shelf |
| Favorites | Reader. Visitors see a locked panel | `/favorites` | Favorites tab | Empty, toast on failure, Undo |
| Downloads | Reader | `/downloads` | `downloads` | History from `/api/downloads`, "On this device", remove one or all. `/downloads/history` redirects to `#history` |
| Profile | Reader. Visitors see a locked panel | `/profile` | Profile tab | Name and password, verification banner, download meter and usage, assistant usage |
| Assistant | Reader. Visitors see a log-in prompt | Panel on every reader page except Library | Panel on every tab except Library | Streaming, stop, quota hint, confirm cards, follow-ups, History (verified accounts) |
| Privacy, Terms | Anyone | `/privacy`, `/terms` | `(auth)/privacy`, `(auth)/terms` | |
| 404 | Any | `not-found` | `+not-found` | |
| Offline | Any | Banner under the top bar | Banner under the header | Retry on a failed page. Offline, Android Library lists only saved books |

## Admin (web only)

| Screen | Web | Android | States |
|---|---|---|---|
| 403 | `/admin/*` for a signed-in non-admin | none | The panel itself |
| Dashboard | `/admin` | Notice only | Skeleton, nothing to review, retry |
| Analytics | `/admin/analytics` | none | Range 7, 30, 90 days, no downloads, retry |
| Books | `/admin/books` | none | Skeleton, no matches, retry, Delete (blocked when the book has downloads) |
| Add, edit book | `/admin/books/new`, `/admin/books/[id]/edit` | none | Required fields, URL checks |
| Users | `/admin/users` | none | Search, filters, no matches |
| Create user | `/admin/users/new` | none | Password or invite |
| User detail | `/admin/users/[id]` | none | Role, disable, reset, delete, each with its safeguard message |
| Activity log | `/admin/activity` | none | Paged, masked identities |
| Account settings | `/admin/account` | none | Name and password |
| Admin notice | none | `admin-notice` | Notice and Log out |

Details: [admin.md](admin.md).

## Development only

| Screen | Where | Notes |
|---|---|---|
| State gallery | `/dev/states` (signed in) | Samples of skeleton, empty, 403 and 404, and the download-limit dialog. Returns 404 in production |

## Navigation shape

- Readers: web rail and Android tabs are Browse, Library, Favorites, Profile. Search is in the shell.
- Admins: Dashboard, Analytics, Books, Users. On the web, below 768px these become tabs. Android has no admin screens.
- Android has no landing page. It opens on the sign-in screen, or on Browse when signed in or continuing as a visitor.
- `/api/*` paths, `/auth/callback`, and `/guest` are routes without screens ([api.md](api.md#not-an-api)).

## Behavior notes

- Administrators do not browse, download, or rate. Reader routes redirect them to `/admin`.
- A visitor can open Log in and Register, so a visitor session can become an account.
- Visitors can open `/browse`, `/search`, and book pages. They can download up to 5 books per device (see [architecture](architecture.md#visitor-download-flow)); the file goes to the device and a prompt suggests creating an account to keep downloads in a synced library. They cannot keep shelves, read in the app, or ask the assistant.
- The downloads chart lives on Analytics. With no rows it reads "No downloads yet. They will appear here as readers download books." `/admin/downloads` redirects there.
- Email confirmation on the Supabase project is off, so registering signs the reader in at once. Verification is optional and raises the download limit from 5 to 10.
- Counts and limits on screen come from the database. Sign-up copy and the email say "5" and "10" as words.
- Reduced motion is honored on both apps. Motion tokens: [design/tokens.md](../design/tokens.md#motion).
