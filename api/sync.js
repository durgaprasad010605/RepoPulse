import { organizerSession } from "../utils/supabase/middleware.js";
import { repository, GithubError } from "../lib/github.js";
export default async function sync(req, res) {
  const fail = (code, error) => res.status(code).json({ error });
  if (req.method !== "POST") return fail(405, "POST required");
  try {
    const db = await organizerSession(req, res);
    if (!db) return;
    const id = req.body?.id;
    if (typeof id !== "string" || !/^[\da-f-]{36}$/i.test(id))
      return fail(400, "Invalid team");
    const { data: t, error } = await db
      .from("teams")
      .update({ lease_until: new Date(Date.now() + 65000).toISOString() })
      .eq("id", id)
      .or("lease_until.is.null,lease_until.lt." + new Date().toISOString())
      .select("github_owner,github_repo,lease_until")
      .maybeSingle();
    if (error) throw error;
    if (!t) return fail(409, "Already refreshing or team unavailable");
    let payload = null,
      failure = null;
    try {
      payload = await repository(
        t.github_owner + "/" + t.github_repo,
        process.env.GITHUB_TOKEN,
      );
    } catch (e) {
      failure =
        e instanceof GithubError
          ? e.message
          : "GitHub unavailable or request timed out. Retry later.";
    }
    const result = await db.rpc("finish_sync", {
      target: id,
      lease: t.lease_until,
      payload,
      failure,
    });
    if (result.error) throw result.error;
    if (failure) return fail(502, failure);
    return res.status(200).json({ ok: true });
  } catch {
    return fail(
      500,
      "Could not save sync. Check Supabase configuration and retry in a minute.",
    );
  }
}
