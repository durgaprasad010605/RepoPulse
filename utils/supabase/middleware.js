import { createClient } from "./server.js";

export async function organizerSession(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  const auth = req.headers.authorization;
  // Require a custom header for cookie requests so cross-site forms cannot trigger a sync.
  if (
    auth
      ? !auth.startsWith("Bearer ")
      : req.headers["x-repopulse"] !== "sync" || !req.headers.cookie
  ) {
    res.status(401).json({ error: "Sign in first" });
    return null;
  }
  const db = createClient(req, res);
  // getUser validates the token with Auth and refreshes expired cookie sessions.
  const {
    data: { user },
    error,
  } = await db.auth.getUser(auth?.slice(7));
  if (error || !user) {
    res.status(401).json({ error: "Session expired. Sign in again." });
    return null;
  }
  const role = await db
    .from("organizers")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (role.error) throw role.error;
  if (!role.data) {
    res.status(403).json({ error: "Organizer access required" });
    return null;
  }
  return db;
}
