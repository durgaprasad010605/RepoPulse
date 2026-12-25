import {
  createServerClient,
  parseCookieHeader,
  serializeCookieHeader,
} from "@supabase/ssr";
import { createClient as createTokenClient } from "@supabase/supabase-js";

export function createClient(req, res) {
  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY;
  const authorization = req.headers.authorization;
  if (authorization) {
    return createTokenClient(url, key, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  const jar = new Map(
    parseCookieHeader(req.headers.cookie || "").map(({ name, value }) => [
      name,
      value,
    ]),
  );
  return createServerClient(url, key, {
    cookieOptions: {
      sameSite: "lax",
      secure:
        req.headers["x-forwarded-proto"] === "https" || !!req.socket?.encrypted,
    },
    cookies: {
      getAll: () => Array.from(jar, ([name, value]) => ({ name, value })),
      setAll(changes, headers = {}) {
        const outgoing = [].concat(res.getHeader("Set-Cookie") || []);
        for (const { name, value, options } of changes) {
          if (value) jar.set(name, value);
          else jar.delete(name);
          outgoing.push(serializeCookieHeader(name, value, options));
        }
        res.setHeader("Set-Cookie", outgoing);
        for (const [name, value] of Object.entries(headers))
          res.setHeader(name, value);
      },
    },
  });
}
