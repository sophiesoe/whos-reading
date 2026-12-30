# Who's reading? Mobile

Expo and React Native client for the existing Supabase project. It shares the web app's tables, RPC, policies, and reaction set.

## Local setup

1. Copy `.env.example` to `.env` and fill in the same Supabase project URL and publishable key used by the web app. Never use a service-role key in the mobile app.
2. In Supabase **Authentication → URL Configuration → Redirect URLs**, allow `whosreading://auth/callback`. Keep the existing web redirect URLs too.
3. From this `mobile/` directory, install and start the app:

   ```sh
   npm install
   npx expo start
   ```

The custom `whosreading` callback scheme is used by Google OAuth and email confirmation. Test those callbacks in an iOS or Android development build (`npx expo run:ios` or `npx expo run:android`) so the app owns that scheme. The existing Google provider configuration in Supabase is reused.

## Screens

- Email/password sign in and sign up, plus Google OAuth.
- Discover, Created, and Joined session lists with title and author search.
- Session creation with ordered chapter titles.
- Session detail with roster and progress, chapter distribution, membership actions, discussion, and reactions.
- Creator title/author editing and session deletion; members can leave.
- Account name and profile picture editing, picture crop, and sign out.

