# Who's reading?

Who's reading? is a shared reading app. Members create a reading session for a book, add its chapters in order, and invite other signed-in members to follow their progress and talk in one discussion thread.

This repository contains two clients that use the same Supabase project and data model:

- **Web:** Next.js App Router, React, TypeScript, and CSS.
- **Mobile:** Expo, Expo Router, React Native, and TypeScript, under [`mobile/`](mobile/).

The product and implementation contract is in [`SPEC.md`](SPEC.md). It records the shipped behavior, authorization rules, hosted Supabase setup, and remaining gaps.

## Features

- Email/password and Google sign-in and registration.
- Browse, search, and filter reading sessions by Discover, Created, and Joined.
- Create a session with an ordered chapter list.
- Join or leave a session and select your current chapter.
- See the roster, chapter progress, and readers on each chapter.
- Read a flat discussion before joining. Joined members can post and react to other members' comments.
- Session creators can edit book title and author or delete the session.
- Mobile members can edit and delete their own comments. The web discussion currently supports posting and reactions only.
- Members can upload, crop, replace, and remove their profile picture. The web app displays pictures in navigation, rosters, and discussion; the mobile account tab supports preview and native cropping.
- Session comments, reactions, and memberships update through Supabase Realtime while a session is open.

## Services and data

Supabase is the shared backend for Auth, Postgres, Row Level Security, Realtime, and avatar Storage. Both clients use the publishable key and the signed-in member's JWT. Neither client contains a service-role key.

The main tables are `profiles`, `sessions`, `chapters`, `memberships`, `comments`, and `reactions`. A profile is created from the Supabase Auth user trigger. The `create_session(title, author, chapter_titles)` database function creates the session, ordered chapters, and creator membership as one transaction. RLS policies enforce membership, creator, and comment ownership rules.

Profile pictures use `profiles.avatar_url` and the public `avatars` Storage bucket. The bucket allows image display by public URL. Authenticated Storage writes and deletes are restricted to the signed-in user's ID folder, and profile updates are restricted to that user's own row. The hosted project has this setup, but it is **not represented in the checked-in SQL migrations yet**; include matching setup SQL or a migration when preparing another Supabase environment.

The SQL files in [`supabase/migrations/`](supabase/migrations/) establish the session schema, profile trigger, RLS policies, stored procedures, and creator-only session deletion. Apply them in filename order. [`supabase/seed_demo_reading_circle.sql`](supabase/seed_demo_reading_circle.sql) is an optional rerunnable Supabase SQL Editor seed for an existing demo account set.

## Local setup

### Supabase configuration

Use the existing Supabase project or configure a compatible project with the migrations and avatar setup described above.

For Google sign-in, configure Google in Supabase Auth. The Google OAuth client needs Supabase's Auth callback URL as an authorized redirect URI. Supabase Auth also needs the web `/auth/callback` URL and the mobile `whosreading://auth/callback` URL in its allowed redirect list. The mobile callback URL has not been confirmed in the hosted dashboard; add it before testing native Google sign-in or email confirmation.

Do not commit `.env.local` or `mobile/.env`. Use the publishable key only.

### Web app

Create `.env.local` at the repository root with:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
```

Install and run the Next.js app from the repository root:

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

Other root scripts:

```bash
npm run lint
npm run build
npm start
```

### Mobile app

Create `mobile/.env` from [`mobile/.env.example`](mobile/.env.example) and set:

```dotenv
EXPO_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
```

Install and start Expo from the mobile directory:

```bash
cd mobile
npm install
npx expo start
```

For a native app build:

```bash
npx expo run:ios
npx expo run:android
npm run typecheck
```

The custom `whosreading` scheme is used for the Supabase OAuth and email-confirmation callback. Use an iOS or Android development build to test that app-owned deep link; Expo Go does not own this scheme.

## Source map

### Web (`app/` and `lib/`)

| Path | Responsibility |
| --- | --- |
| `app/page.tsx` | Landing page. |
| `app/sign-in/`, `app/sign-up/`, `app/auth-form.tsx` | Email/password and Google auth UI. |
| `app/auth/callback/route.ts` | Exchanges the Supabase OAuth or email-confirmation code and redirects to the app. |
| `app/sessions/page.tsx` | Session-list route and page shell. |
| `app/sessions/sessions-client.tsx` | Loads sessions, current member memberships, and creator profiles. |
| `app/sessions/session-browser.tsx` | Search and Discover/Created/Joined list presentation. |
| `app/sessions/new/` | Session creation form and route. The form calls the `create_session` RPC. |
| `app/sessions/[id]/page.tsx` | Authenticated server-side session data loading. |
| `app/sessions/[id]/reading-room.tsx` | Client-side roster, progress, discussion, reactions, and creator controls. |
| `app/account/page.tsx`, `app/account/account-form.tsx` | Profile name, avatar upload/crop/removal, and sign out. |
| `app/account-avatar.tsx` | Loads the signed-in member's avatar for the sessions navigation. |
| `lib/supabase/client.ts`, `lib/supabase/server.ts` | Browser and server Supabase clients using `@supabase/ssr`. |
| `proxy.ts` | Refreshes Supabase auth cookies and protects member-only web routes. |
| `app/globals.css` | Shared responsive web styling. |

The installed Next.js version has behavior that differs from earlier releases. Read the relevant guides under `node_modules/next/dist/docs/` before changing Next APIs. In particular, keep server Supabase Auth reads behind `await io()` inside Suspense content; moving them into the prerender shell can reintroduce the `Date.now()` prerender issue recorded in the spec.

### Mobile (`mobile/`)

| Path | Responsibility |
| --- | --- |
| `mobile/app/_layout.tsx`, `mobile/app/index.tsx` | Root navigation, safe area, auth provider, and signed-in routing. |
| `mobile/app/auth.tsx`, `mobile/app/auth/callback.tsx` | Native email/password and Google auth plus PKCE/email deep-link completion. |
| `mobile/app/(app)/_layout.tsx` | Protects signed-in app routes. |
| `mobile/app/(app)/(tabs)/_layout.tsx` | Reading and Account tabs. |
| `mobile/app/(app)/(tabs)/sessions.tsx` | Session list, filters, search, and pull-to-refresh. |
| `mobile/app/(app)/sessions/new.tsx` | Ordered chapter creation form and `create_session` RPC call. |
| `mobile/app/(app)/sessions/[id].tsx` | Room data, Realtime subscription, progress, membership, discussion, reactions, comment CRUD, and creator actions. |
| `mobile/app/(app)/(tabs)/account.tsx` | Display name, avatar preview/crop/upload/removal, and sign out. |
| `mobile/lib/supabase.ts` | Supabase client with SecureStore auth persistence. |
| `mobile/lib/session-context.tsx` | Auth state provider shared by mobile routes. |
| `mobile/lib/theme.ts` | Shared mobile colors and layout primitives. |
| `mobile/app.json` | Expo identity, deep-link scheme, and native image-picker permission text. |

## Shared behavior and current limits

- Sessions are visible to any signed-in member. Joining is required to post, react, or set progress.
- The creator is automatically a member and cannot leave. Other members can leave; their comments remain.
- Reactions are one per member per comment: like, love, insightful, or funny. Members cannot react to their own comments.
- Both clients currently load at most 50 sessions and 50 comments. Search is performed on the loaded sessions; server-side search and pagination are not implemented.
- Chapter title editing, adding, reordering, and removal are not exposed in either client.
- Account deletion is not implemented. Web comment editing/deletion is also not implemented; mobile supports it.
- Mobile source has passed TypeScript and Expo dependency checks and has been bundled for iOS and Android. Device acceptance, native OAuth round trips, and store release remain outstanding.

