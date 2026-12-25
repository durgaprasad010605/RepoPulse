import test from "node:test";
import assert from "node:assert/strict";
import { organizerSession } from "./utils/supabase/middleware.js";
import handler, { config } from "./netlify/functions/sync.mjs";

test("Netlify routes sync and returns authentication errors as JSON", async () => {
  assert.equal(config.path, "/api/sync");
  const url = "https://example.netlify.app/api/sync";
  assert.equal((await handler(new Request(url))).status, 405);
  const response = await handler(new Request(url, { method: "POST" }));
  assert.equal(response.status, 401);
  assert.equal((await response.json()).error, "Sign in first");
});

test("cookie middleware refreshes expired sessions and checks organizer membership", async (t) => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://localtest.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "test-key";
  const user = { id: "test-account" };
  const session = {
    access_token: "old",
    refresh_token: "refresh",
    expires_at: 1,
    user,
  };
  const cookie =
    "sb-localtest-auth-token=base64-" +
    Buffer.from(JSON.stringify(session)).toString("base64url");
  const headers = new Map();
  const res = {
    getHeader: (k) => headers.get(k),
    setHeader: (k, v) => headers.set(k, v),
    status(n) {
      this.code = n;
      return this;
    },
    json() {},
  };
  const req = { headers: { cookie, "x-forwarded-proto": "https" } };
  assert.equal(await organizerSession(req, res), null);
  assert.equal(res.code, 401);
  req.headers["x-repopulse"] = "sync";
  const calls = [];
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const url = new URL(input.url || input);
    calls.push(url.pathname);
    if (url.pathname === "/auth/v1/token")
      return Response.json({
        ...session,
        access_token: "new",
        expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) + 3600,
      });
    if (url.pathname === "/auth/v1/user") return Response.json(user);
    if (url.pathname === "/rest/v1/organizers") {
      assert.equal(
        new Headers(init.headers).get("authorization"),
        "Bearer new",
      );
      return Response.json([{ user_id: user.id }]);
    }
    throw Error("Unexpected request");
  });
  assert.ok(await organizerSession(req, res));
  assert.ok(calls.includes("/auth/v1/token"));
  assert.match(
    headers.get("Set-Cookie").join(" "),
    /sb-localtest-auth-token=.*Secure/i,
  );
  assert.match(headers.get("Cache-Control"), /no-store/);
  const response = await handler(
    new Request("https://example.netlify.app/api/sync", {
      method: "POST",
      headers: req.headers,
      body: "{}",
    }),
  );
  assert.equal(response.status, 400);
  assert.match(response.headers.get("set-cookie"), /Secure/i);
  assert.match(response.headers.get("cache-control"), /no-store/);
});
