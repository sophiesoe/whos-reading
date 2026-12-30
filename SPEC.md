# Who's reading?

Product specification for a shared reading app. Anyone can register. A member creates a reading session by entering a book title, author, and chapter list. Any other member can find that session, join it, and set their current chapter. Joined members discuss the book in one flat thread and react to comments.

## 1. Summary

**Who's reading?** shows, for a given book session, who has joined and which chapter each person is on, and gives those people one place to talk about the book.

## Current implementation snapshot (2026-12-31)

This section records what is in the repository now. Sections below describe the product contract; use this snapshot to distinguish implemented behavior from remaining product work.

### Web app and Supabase setup

- The web client is a responsive Next.js App Router app using TypeScript, React, and CSS. A separate Expo and React Native client is in `mobile/`. The web package uses Next.js `16.5.3`; Cache Components and Partial Prefetching are enabled in `next.config.ts`. The mobile package uses Expo SDK `58.1.5`, Expo Router `58.1.2`, React Native `0.88.2`, and TypeScript `6.0.3`.
- The hosted Supabase project is `https://rwrkpacsvtfwoczaqfmo.supabase.co` (project ref `rwrkpacsvtfwoczaqfmo`). The URL and publishable key are read from `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in the ignored local `.env.local`. Do not copy credentials into this spec or commit `.env.local`. There is no service-role key in the web client.
- Browser and server clients use `@supabase/ssr`. Server clients read and refresh auth cookies; `proxy.ts` refreshes sessions and protects `/sessions`, `/sessions/*`, and `/account`.
- Email/password and Google sign-in are implemented. Google provider credentials belong in Supabase Auth provider settings. The app sends OAuth and email confirmation through `/auth/callback` and then returns to `/sessions`.
- For Google OAuth, set `https://rwrkpacsvtfwoczaqfmo.supabase.co/auth/v1/callback` as an authorized redirect URI in the Google OAuth client, and allow the web app's `/auth/callback` URL in Supabase Auth redirect URLs.
- Database schema and policies are in `supabase/migrations/202612310001_initial_reading_sessions.sql`, `202612310002_idempotent_profile_creation.sql`, and `202612310003_session_owner_delete.sql`. Migration 002 makes the auth profile trigger safe to retry by ignoring an existing profile id. Apply these migrations to the hosted project in order. The last migration enables creator-only session deletion; its remote application has not been confirmed here.
- The `profiles.avatar_url` column and `avatars` Storage bucket/policies were configured in the hosted Supabase project separately from the checked-in migrations. The bucket is public for image display. Authenticated writes and deletes are restricted to objects in the current user's ID folder, and profile updates are restricted to the signed-in user's own row. Keep a matching migration or setup SQL with any future schema change so new environments can reproduce this setup.
- The mobile app reads the same project URL and publishable key from `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in ignored `mobile/.env`. The checked-in `mobile/.env.example` contains placeholders only. Native auth returns through `whosreading://auth/callback`; that URL must be added to Supabase Auth's allowed redirect URLs before mobile Google OAuth and email confirmation can complete. This dashboard redirect setup has not been confirmed here. The native app uses SecureStore and the publishable key; no service-role key is shipped.
- Install and run the mobile app from `mobile/` with `npm install` and `npx expo start`. Use an iOS or Android development build for the app-owned callback scheme (`npx expo run:ios` or `npx expo run:android`).
- `supabase/seed_demo_reading_circle.sql` is an optional rerunnable seed for the existing Mina, Jules, and Ari accounts. It updates their display names and creates three demo sessions with chapters, memberships, progress, comments, and reactions. It is a script for the Supabase SQL Editor and has not been run by this project work.

### Implemented behavior and known gaps

- Web `/sessions` loads authenticated user and session data in a client effect, shows a stable loading fallback, and provides Discover, Created, and Joined filters. The Expo session tab provides the same filters, title/author search, pull-to-refresh, and a create-session action.
- A session detail shows each member's current chapter and a progress bar computed from the chapter position. Members can set their own current chapter; chapter changes and discussion activity refresh through Supabase Realtime.
- Both clients currently load at most 50 sessions, newest first, and filter title/author search on the device. Both load up to 50 comments oldest-first; older-comment pagination is not implemented.
- The session creator can edit the title and author or delete a session. The web and mobile clients confirm before deletion; the creator-delete migration must be applied remotely for that action. Both clients allow non-creator members to leave; the creator cannot leave. Chapter editing/reordering is not implemented in either client.
- The profile picture on web `/sessions` links to `/account`; it is also shown in the session roster and discussion. Members can view it in a modal, upload a cropped replacement, remove it, edit their display name, and sign out. The web crop output is a 512×512 WebP; input is JPEG, PNG, or WebP up to 5 MB. The Expo account tab supports profile photo preview, native square crop, upload/replace/remove, display-name editing, and sign out; it normalizes picked images to JPEG. Account deletion is not implemented in either client.
- The web discussion currently supports posting and reacting, but comment editing/deletion are not implemented in the web UI. The mobile discussion supports posting, editing/deleting one's own comments, and the fixed reaction set. Both clients only show reaction controls on other members' comments and require membership to post, react, or set progress.
- Mobile Google OAuth/email confirmation needs the custom redirect allowlist setup above. Source has been typechecked, Expo dependencies validated, and bundles exported for iOS and Android, but device acceptance, OAuth round trips on devices, and store release have not been completed.
- The Next.js prerender `Date.now()` issue came from Supabase Auth internals. Server auth reads on the landing, account, and session detail routes are behind `await io()` in Suspense content; `/sessions` performs auth and data reads after client mount. Do not move those SDK reads back into the prerender shell.
- The account display-name input uses the sign-in form's stacked, full-width input styling.

Three services:

| Service | Role in this spec |
| --- | --- |
| Supabase | Auth, Postgres, Row Level Security, Realtime. Source of truth for all product data. |
| Web app | Phase 1 client. Next.js (App Router) and TypeScript. |
| Mobile app | Expo and React Native client in `mobile/`, using the same backend and schema as the web app. |

Both clients use one Supabase project. Mobile adds no mobile-only tables or schema; it shares the web schema, including `profiles.avatar_url`.

## 2. Goals

**In scope**

- Register and sign in with email and password, or with Google.
- Create a reading session by typing the book title, the author, and an ordered list of chapter titles.
- Browse every session while signed in, and search by title or author.
- Join a session. Joining is open to every signed-in member.
- Set your current chapter from that session's chapter list. Updating it replaces the previous chapter.
- Show, on the session, each member and the chapter they last chose.
- One flat discussion thread per session.
- React to a comment with one of: like, love, insightful, funny.
- Let a session creator edit its title and author or delete the session.
- Keep the open session live: new comments, reaction changes, joins, and progress updates appear without a manual reload.

**Out of scope for v1**

- External book catalogs, ISBNs, cover images, and page counts.
- Invite-only or private sessions.
- Per-chapter threads, nested replies, images, or links as a special content type.
- A separate "finished" progress state. The furthest progress is the last chapter.
- Notifications (email, push, or in-app inbox).
- Moderator tools, reports, and blocks.
- Custom emoji. The reaction set is fixed.
- Multiple Supabase environments. One project is enough to build v1. Staging can be added later by repeating the same schema.

## 3. Users and permissions

There is one product role: **member**, created by registration. Session **creator** is the member who created that session. Creator is an attribute of the session, not a global role. The creator is also a member of the session.

A person who is not signed in is a visitor. Visitors see the landing page and the auth screens only.

| Action | Visitor | Signed-in, not joined | Joined member | Creator |
| --- | --- | --- | --- | --- |
| View landing and auth screens | Yes | Yes | Yes | Yes |
| Browse and search sessions | No | Yes | Yes | Yes |
| View chapter list, roster, and current chapters | No | Yes | Yes | Yes |
| Read the discussion | No | Yes | Yes | Yes |
| Join | No | Yes | Already joined | Already joined |
| Set own current chapter | No | No | Yes | Yes |
| Post, edit, and delete own comments | No | No | Yes | Yes |
| React to another member's comment | No | No | Yes | Yes |
| Edit book title and author | No | No | No | Yes |
| Delete a session | No | No | No | Yes |
| Edit chapter titles, add/reorder/remove chapters | No | No | No | Not implemented yet |
| Leave the session | No | No | Yes | No |

The creator cannot leave. The session keeps a stable owner so title and chapter edits stay possible. Any other member can leave. Leaving removes their roster row and their current chapter. Their comments stay, attributed to them.

Reading the thread before joining is intentional. Writing, progress, and reactions require a join, so the roster means "these people are in this reading."

## 4. Product behavior

### 4.1 Account

- Email and password registration collects email, password, and display name.
- Google sign-in creates the account from the Google identity. The display name defaults to the Google name. If Google does not provide a name, the default is the part of the email before `@`.
- A profile row is created for every new auth user by a database trigger.
- Display name is required, 2 to 40 characters, trimmed. It does not have to be unique.
- A member can change their display name and can sign out.
- Members can upload, crop, replace, and remove their profile picture. Files live in the public `avatars` Storage bucket under a user-ID folder. Storage and profile policies restrict changes to that signed-in user's own picture.
- Account deletion is a planned product behavior, but is not currently available in the web UI.
  - Their memberships and reactions are removed.
  - Their comments remain, with the author cleared, and the interface shows **Deleted member**.
  - Sessions they created remain. The creator is cleared, and the interface shows **Deleted member**. Those sessions can no longer be edited, because there is no creator.

Passwords, sessions, and the Google OAuth handshake are Supabase Auth. Neither client stores passwords.

### 4.2 Create a session

The creator submits:

- **Title**, required, 1 to 200 characters, trimmed.
- **Author**, required, 1 to 200 characters, trimmed. A single text field. Multiple authors are typed into that field by the creator.
- **Chapters**, an ordered list of titles. At least 1 and at most 100. Each title is 1 to 120 characters, trimmed. Order is the order shown on the form.

On success the app creates the session, its chapters, and a membership for the creator. The creator's current chapter is empty, which the interface shows as **Not started**, until they choose a chapter.

There is no duplicate detection. Two sessions may share a title and author. Sessions are not merged.

### 4.3 Browse and open a session

The product target is every session, newest first. The current web app fetches up to 50 sessions and each card shows the book title, author, chapter count, member count, and creator display name.

Search filters the loaded list in the browser by case-insensitive match on title or author. An empty search shows the loaded list. Server-side search and pagination are not implemented yet.

Opening a session shows:

- Title, author, and creator.
- Ordered chapter list.
- Roster: each member's display name, current chapter or **Not started**, and a progress bar based on current chapter position divided by total chapter count.
- A count of members on each chapter, so the distribution is visible at a glance.
- The discussion, oldest at the top.

The signed-in home also splits the member's own sessions into **Created** and **Joined**, with their current chapter on each joined row.

### 4.4 Join, progress, and leave

Joining adds one membership. A member cannot join the same session twice.

Progress is a single current chapter chosen from that session's chapters. Saving replaces the previous choice and records the time of the update. The member cannot type a free-form position. Clearing back to **Not started** is not offered; they move by choosing a chapter.

Leaving deletes the membership. Comments by that member remain.

### 4.5 Edit and delete a session

The creator can edit the session's book title and author, and can delete the session from its detail page. The web UI confirms before deleting. Deletion cascades to the session's chapters, memberships, comments, and reactions.

Chapter title editing, adding, reordering, and deleting are not available in the current web UI. The database has creator policies for chapter writes; the current UI does not expose those operations.

Session delete is authorized by the creator-only policy in migration `202612310003_session_owner_delete.sql`. It must be applied to the hosted Supabase project before the UI's delete action can succeed.

### 4.6 Discussion

Each session has one flat thread.

- A comment is plain text, 1 to 2,000 characters, trimmed. No attachments.
- Comments sort by creation time, oldest first. The client currently loads up to 50 comments; loading older comments is not implemented yet.
- A member can edit or delete their own comment. An edited comment shows **Edited** and keeps its original position in the thread.
- Deleting a comment deletes its reactions.
- There are no replies, mentions, or a second thread.

### 4.7 Reactions

The set is fixed:

| Key | Label |
| --- | --- |
| `like` | Like |
| `love` | Love |
| `insightful` | Insightful |
| `funny` | Funny |

Rules:

- One reaction per member per comment.
- Choosing a reaction sets it. Choosing the same reaction again removes it. Choosing another replaces the previous one.
- A member cannot react to their own comment.
- The comment shows the count for each reaction that has at least one, and which reaction the current member has set.

### 4.8 Live updates

While a session screen is open, the client subscribes to Postgres changes for that session's comments, reactions, and memberships. A change made by someone else appears without a reload. The client reconciles with the subscription payload; it does not poll.

## 5. Web app

Phase 1 client. Next.js App Router, TypeScript, Tailwind CSS. Data access goes through the Supabase browser and server clients (`@supabase/ssr`). The service-role key is never shipped to the browser. Row Level Security is the authorization layer; the UI hides actions the user cannot perform and still handles a rejected write.

### 5.1 Routes

| Route | Purpose |
| --- | --- |
| `/` | Landing for visitors. Redirect signed-in members to `/sessions`. |
| `/sign-in` | Email and password, and Google. |
| `/sign-up` | Email, password, and display name. |
| `/sessions` | Browse, search, and the member's created and joined lists. |
| `/sessions/new` | Create a session. |
| `/sessions/[id]` | Session detail: book, roster, progress, discussion, reactions. |
| `/account` | Profile picture preview/upload/crop/removal, display-name editing, and sign out. Account deletion is not implemented yet. |

Unknown session ids show a not-found state. Auth screens redirect to `/sessions` when the visitor is already signed in.

### 5.2 Session screen states

- **Visitor** cannot open this route; they are sent to sign in.
- **Signed-in, not joined** sees the book, roster, progress distribution, and thread, plus a join action. The composer, progress control, and reaction controls are absent.
- **Joined** sees a chapter picker bound to their membership, a comment composer, and reaction controls on other people's comments.
- **Creator** sees title/author edit and session delete actions. Chapter management is not implemented in the current web UI.
- **Empty thread** shows a short line that the discussion has no comments yet.
- **Empty catalog** on `/sessions` shows a prompt to create the first session.

### 5.3 Create form

Chapter rows can be added and removed before submit. Reordering is not available. The form validates title, author, and at least one chapter on submit; server constraints are the same limits, so a bypassed form still fails cleanly.

### 5.4 Account deletion (planned)

When account deletion is implemented, it should ask for confirmation, delete the auth user, apply the retention rules in §4.1 through database foreign keys, and return to the landing page.

## 6. Mobile app

Expo SDK 58 and TypeScript client in `mobile/`, using one Supabase project shared with the web app. It adds no mobile-only tables and uses the same tables, RPC, and policies.

Native routes are email/password and Google auth, a two-tab session/account app, session creation, and session detail. Auth state persists in Expo SecureStore. Google OAuth and email confirmation return to `whosreading://auth/callback`; the callback supports both PKCE code exchange and Supabase email token verification. A development build is needed to test this custom app scheme.

The session tab provides Discover, Created, and Joined filters, client-side search by title or author, pull-to-refresh, and session creation. The detail screen shows chapters, roster progress, chapter reader counts, and the oldest 50 comments. It supports join, progress selection, leaving, posting, editing/deleting one's own comments, reactions, and creator title/author edit and session delete. Realtime updates refresh comments, memberships, and reactions for an open session.

The account tab supports display-name editing, picture preview, native square crop, upload/replace/removal, and sign out. Avatar image bytes are normalized to JPEG before upload. No service-role secret is used. Phase 2 does not add push notifications, offline editing, or features out of scope in §2.

## 7. Data model

All product tables live in `public`. Primary keys are `uuid` and default to `gen_random_uuid()`. Timestamps are `timestamptz` and default to `now()`.

```text
profiles
  id            uuid pk references auth.users(id) on delete cascade
  display_name  text not null
  avatar_url    text null
  created_at    timestamptz not null

sessions
  id            uuid pk
  creator_id    uuid null references profiles(id) on delete set null
  title         text not null
  author        text not null
  created_at    timestamptz not null

chapters
  id            uuid pk
  session_id    uuid not null references sessions(id) on delete cascade
  title         text not null
  position      int not null
  unique (session_id, position)

memberships
  session_id          uuid not null references sessions(id) on delete cascade
  user_id             uuid not null references profiles(id) on delete cascade
  current_chapter_id  uuid null references chapters(id) on delete restrict
  joined_at           timestamptz not null
  progress_updated_at timestamptz null
  primary key (session_id, user_id)

comments
  id          uuid pk
  session_id  uuid not null references sessions(id) on delete cascade
  author_id   uuid null references profiles(id) on delete set null
  body        text not null
  created_at  timestamptz not null
  updated_at  timestamptz null

reactions
  comment_id  uuid not null references comments(id) on delete cascade
  user_id     uuid not null references profiles(id) on delete cascade
  kind        text not null  -- like | love | insightful | funny
  created_at  timestamptz not null
  primary key (comment_id, user_id)
```

`chapters.current` references use `on delete restrict` so a chapter someone is reading cannot disappear. Creator edits that need to remove such a chapter fail until those members move.

Check constraints:

- `profiles.display_name` length 2 to 40.
- `sessions.title` and `sessions.author` length 1 to 200.
- `chapters.title` length 1 to 120.
- `chapters.position` is greater than 0.
- `comments.body` length 1 to 2000.
- `reactions.kind` is one of `like`, `love`, `insightful`, `funny`.
- A membership's `current_chapter_id`, when set, belongs to the same `session_id`. Enforced with a trigger, because a foreign key cannot express that match alone.
- A session has at most 100 chapters. Enforced with a trigger on insert.

Indexes:

- `sessions (created_at desc)`
- `sessions` title and author, `pg_trgm` GIN indexes for search
- `chapters (session_id, position)`
- `memberships (user_id)`
- `comments (session_id, created_at)`
- `reactions (comment_id)`

Profile trigger: after insert on `auth.users`, insert `profiles` with the display name from signup metadata or, for Google, from the name claim, falling back to the email local-part truncated to 40 characters and padded if shorter than 2.

### 7.1 Entity relationships

```mermaid
erDiagram
  profiles ||--o{ sessions : creates
  profiles ||--o{ memberships : joins
  profiles ||--o{ comments : writes
  profiles ||--o{ reactions : reacts
  sessions ||--|{ chapters : contains
  sessions ||--o{ memberships : has
  sessions ||--o{ comments : discusses
  chapters ||--o{ memberships : "current chapter"
  comments ||--o{ reactions : has
```

## 8. Authorization

Row Level Security is enabled on every table in §7. The web and mobile clients use the signed-in user's JWT. Policies below are the full allow-list; anything not listed is denied. `auth.uid()` is the signed-in member.

**profiles**

- `select` for any signed-in user.
- `update` of `display_name` and `avatar_url` where `id = auth.uid()`.
- Inserts only from the auth trigger (security definer), not from clients.

**Supabase Storage avatars**

- Bucket id is `avatars` and it is public so member pictures can be displayed in the reading roster, comments, account page, and session navigation. Anyone with a public image URL can view that image.
- Authenticated insert, update, and delete operations are restricted to object names whose first folder is `auth.uid()`. A member can only replace or remove their own avatar object.
- The profile RLS policy separately restricts `avatar_url` changes to the signed-in user's own profile row.

**sessions**

- `select` for any signed-in user.
- `insert` where `creator_id = auth.uid()`.
- `update` of `title` and `author` where `creator_id = auth.uid()`.
- `delete` where `creator_id = auth.uid()` (migration `202612310003_session_owner_delete.sql`).

**chapters**

- `select` for any signed-in user.
- `insert`, `update`, and `delete` where the parent session's `creator_id = auth.uid()`.
- Delete still fails at the foreign key when a membership points at the chapter.

**memberships**

- `select` for any signed-in user.
- `insert` where `user_id = auth.uid()` and `current_chapter_id` is null.
- `update` of `current_chapter_id` and `progress_updated_at` where `user_id = auth.uid()`. The chapter-session trigger rejects a chapter from another session.
- `delete` where `user_id = auth.uid()` and the parent session's `creator_id` is distinct from `auth.uid()`.

**comments**

- `select` for any signed-in user.
- `insert` where `author_id = auth.uid()` and a membership exists for `(session_id, auth.uid())`.
- `update` of `body` where `author_id = auth.uid()`. The update also sets `updated_at`.
- `delete` where `author_id = auth.uid()`.

**reactions**

- `select` for any signed-in user.
- `insert` where `user_id = auth.uid()`, the comment's author is not `auth.uid()`, and the user has a membership on the comment's session.
- `update` of `kind` and `delete` where `user_id = auth.uid()`.

Creating a session writes the session, the chapters, and the creator membership together. The web app does this in one stored function, `create_session(title, author, chapter_titles text[])`, security invoker, so a failed chapter insert does not leave a session with no chapters. The function checks the array length and each title, inserts in array order with positions starting at 1, and inserts the creator membership.

Current web and mobile search load up to 50 sessions ordered by `created_at desc`, then filter title and author on-device. Server-side `ilike` search and pagination are not implemented.

Realtime authorization uses the same `select` policies. The client filters comment and membership subscriptions to the open session id. Reaction changes currently trigger a refresh subscription without a session filter because `reactions` has no `session_id` column.

## 9. Delivery

### Phase 1 — Supabase and web

1. Supabase project `rwrkpacsvtfwoczaqfmo`: email auth, Google provider, schema, triggers, `create_session`, RLS, realtime on `comments`, `reactions`, and `memberships`.
2. Web app routes in §5 against that project.
3. Acceptance checks in §10 for the web.

The browser config is the project URL plus the publishable key. Enter Google client credentials in the Supabase Auth provider settings; do not put the secret in checked-in app code. Keep the local `.env.local` private.

### Phase 2 — Mobile

Expo app source with the screens in §6 lives in `mobile/`, sharing the phase 1 backend. Add `whosreading://auth/callback` to Supabase Auth's allowed redirect URLs and configure the two `EXPO_PUBLIC_` variables in `mobile/.env`. Device acceptance and store release remain to be completed for iOS and Android.

### Phase 3 — only if a later spec says so

Book catalog lookup, private sessions, a finished state, session close, and notifications. None of these are implied by phase 1 or phase 2.

## 10. Acceptance

**Account**

- A new email and password registration creates a profile and lands on `/sessions`.
- Google sign-in does the same, with the display name default from §4.1.
- Wrong password shows an error and does not create a session.
- Display name edits persist and show on rosters and comments.
- A member can upload a profile picture, preview it, crop a replacement, and remove it. Other signed-in members can view the public picture URL; an authenticated member cannot update or delete an avatar in another user's ID folder or change another user's profile row.
- Deleting an account signs the person out, removes their memberships and reactions, keeps their comments as **Deleted member**, and keeps their sessions with an empty creator.

**Sessions**

- Creating with title, author, and three chapters makes a session the creator is already in, on **Not started**.
- Creating with no chapters, or with a blank title, is rejected.
- A second member can find the session by a substring of the title and by a substring of the author.
- That member can join once. A second join does not create a second roster row.
- Choosing chapter 2 sets their roster line to that chapter. Choosing chapter 1 replaces it.
- A non-member does not see a progress control. A direct write without a membership is rejected.
- The creator can edit the session title and author.
- The creator can delete the session after confirming; other members cannot.
- Each roster row shows the member's current chapter and chapter-position progress bar.
- The creator does not see a leave action. Another member can leave, and then disappears from the roster. Their comments remain.

**Discussion and reactions**

- A non-member can read comments and cannot post. A joined member can post.
- Comments appear oldest first, and a comment posted by someone else appears on an open session screen without reload.
- The author can edit a comment; **Edited** shows. The author can delete it, and its reactions go with it.
- A member can set like on someone else's comment, switch it to love, and remove it by choosing love again.
- Counts match the rows. A member has at most one reaction on a comment.
- Reacting to your own comment is rejected.

**Access**

- A signed-out visitor who opens `/sessions` or a session URL is sent to sign in.
- A signed-in member can read a session they have not joined.

**Mobile**

- On iOS and Android, email sign in/sign up and Google OAuth return to the app and persist the session securely.
- The Created and Joined filters, title/author search, session creation, join/leave, chapter progress, comments, reactions, and creator session actions follow the same permissions and data rules as the web client.
- An open room refreshes after another member changes a comment, reaction, or membership.
- The mobile account tab can edit a display name and crop, upload, preview, replace, and remove the signed-in member's avatar.

## 11. Decisions captured while writing this spec

These were chosen so the spec could be implemented without a second round of product questions.

- Sessions are public to every signed-in member. Joining is how someone starts reading and talking.
- Progress is stored as the current chapter. The web UI displays a chapter-position percentage, not a page-based completion estimate; there is no separate finished flag in v1.
- The book is whatever the creator types. Chapters are an ordered list of titles, not a scraped table of contents.
- The web app ships first. The mobile app is a later client on this same contract.
- Reactions are like, love, insightful, and funny, one per member per comment.
- Auth is email and password plus Google.
- The discussion is readable before joining. Posting, reacting, and setting progress require membership.
- The creator can edit title and author and delete the session after creation. Chapter-list editing remains a future web UI task.
- The creator cannot leave. Other members can.
- Account deletion keeps comment text and keeps the session, and clears the personal attribution.
