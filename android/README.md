# Bibliotech Android

The phone app. Expo SDK 58, React Native 0.88, Expo Router, TypeScript. Package `app.elibrary`, scheme `elibrary`.

Project overview and setup: [../README.md](../README.md). How the app fits with Supabase and the web API: [../docs/architecture.md](../docs/architecture.md). Expo changes every SDK, so read `AGENTS.md` before touching an Expo or React Native API.

## Run

```bash
npm install
copy .env.example .env     # then fill in the three EXPO_PUBLIC_ values
npx expo start
```

| Script | What it does |
|---|---|
| `npm start` | Expo dev server |
| `npm run android` | Native build and run (`expo run:android`) |
| `npm run lint` | ESLint. CI runs this |
| `npx tsc --noEmit` | Type check. CI does not run it |

`.env` holds public values only. Expo bundles every `EXPO_PUBLIC_` variable into the app, so the Supabase secret key and the Gemini key must never go in it. `EXPO_PUBLIC_API_URL` is the web app as the phone reaches it: use the computer's LAN address, not `localhost`.

Expo Go does not bundle every native module this app uses (`expo-sqlite`, `expo-secure-store`, AsyncStorage, `react-native-get-random-values`). After adding a library with native code, make a development build. `eas build --profile preview` makes an internal APK (`eas.json`).

There are no Android tests.

## Layout

| Path | Holds |
|---|---|
| `app/index.tsx` | Sends a signed-out user to Log in, an admin to the notice, everyone else to Browse |
| `app/(auth)/` | Log in, Register, Forgot password, Privacy, Terms |
| `app/(tabs)/` | Browse, Library, Favorites, Profile. The layout also hosts the assistant button, the header, and the offline banner |
| `app/book/[id].tsx`, `app/read/[id].tsx`, `app/search.tsx` | Book page, reader, search |
| `app/downloads.tsx`, `app/download-history.tsx` | Saved books on this device and the account's history |
| `app/admin-notice.tsx` | What an administrator sees. Admins use the web site |
| `components/` | UI. `AIAssistant.tsx`, `AssistantHistory.tsx`, `AssistantText.tsx` are the assistant |
| `lib/supabase.ts` | The Supabase client. `LargeSecureStore` keeps the session encrypted: an AES-256 key in the device keystore, the ciphertext in AsyncStorage. Auto-refresh follows app state |
| `lib/session.tsx` | Session context: login, register, shelves, collections, "Keep me signed in" and visitor flags |
| `lib/api.ts`, `download-api.ts` | Calls to the web API with a Bearer token |
| `lib/catalog.ts`, `books.ts` | Catalog from `books`, with the static list as fallback |
| `lib/featured.ts` | Featured ranking. Keep in step with `web/src/lib/featured.ts` |
| `lib/local-books.ts` | Saved EPUBs in `Paths.document/books/<userId>/` and the `local_books` and `progress_queue` tables (`elib.db`) |
| `lib/epub.ts` | Unzips an EPUB with JSZip and lists the spine |
| `lib/assistant.ts` | Streams `/api/assistant` with `expo/fetch` |
| `lib/quota.ts`, `users.ts` | Limits copy, password rules, and the client-side login throttle |
| `theme/tokens.ts`, `theme/motion.ts` | Tokens from [../design/tokens.md](../design/tokens.md) |

## Behavior worth knowing

- **Visitors.** "Continue as guest" sets a local flag. It opens public screens, and a visitor can download up to 5 books. No shelves, in-app reading, or assistant. The visitor sends the Android ID (`lib/device-id.ts`, with a stored random id as fallback) as `X-Device-Id`, so the limit follows the device, even after reinstalling. The app asks for a save folder first (cancelling costs nothing), saves the EPUB there, then suggests creating an account. Nothing is kept in a library.
- **Offline.** Saved books open without a network. Offline, Library lists only saved books. A reading position that fails to upload waits in `progress_queue` and is sent on the next open. Log out deletes that account's files and queue.
- **Keep me signed in.** Off means the session is signed out on the next cold start.
- **Downloads** go through `POST /api/books/:id/download` with `deviceLabel: "Android"`. A file is unzipped to check it before it is marked saved.
- **Listen** uses `expo-speech`. It stops when the screen turns off.
- **Reduced motion** is honored (`hooks/use-reduce-motion.ts`).
- **Admins** see the notice only.
