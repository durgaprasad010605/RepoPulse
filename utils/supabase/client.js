import { createBrowserClient } from "@supabase/ssr";

export function createClient() {
  const url =
    import.meta.env.NEXT_PUBLIC_SUPABASE_URL ||
    import.meta.env.VITE_SUPABASE_URL;
  const key =
    import.meta.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    import.meta.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createBrowserClient(url, key, {
    auth: { autoRefreshToken: true, detectSessionInUrl: true },
    cookieOptions: { sameSite: "lax", secure: location.protocol === "https:" },
  });
}
