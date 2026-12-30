import { createBrowserClient } from "@supabase/ssr";

/** Create the browser client only when the app has the public Supabase config. */
export function createSupabaseBrowserClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !publishableKey) return null;
  return createBrowserClient(url, publishableKey);
}
