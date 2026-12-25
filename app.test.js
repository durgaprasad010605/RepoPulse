import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { parse, activity } from "./src/model.js";
import { repository } from "./lib/github.js";
test("URL and pending state", () => {
  assert.equal(
    parse("https://github.com/test/example.git/").github_repo,
    "example",
  );
  for (const url of [
    "https://github.com/user/..",
    "https://github.com/a/b/issues",
    "https://bad.com/a/b",
  ])
    assert.throws(() => parse(url));
  assert.equal(activity({}).status, "Pending");
});
test("pagination, issue separation, merged PRs and rate limits", async () => {
  const r = await repository("a/b", null, async (url) => {
    if (url.includes("/issues?"))
      return url.endsWith("page=1")
        ? Response.json([{ pull_request: {}, state: "open" }], {
            headers: {
              Link: '<https://api.github.com/repositories/1/issues?after=cursor>; rel="next"',
            },
          })
        : Response.json([{ state: "open" }]);
    if (url.includes("/pulls?"))
      return Response.json([{ state: "closed", merged_at: "2026-01-01" }]);
    return Response.json([]);
  });
  assert.equal(r.stats.openIssues, 1);
  assert.equal(r.stats.merged, 1);
  assert.equal(r.stats.closedPR, 0);
  await assert.rejects(
    repository("a/b", null, async () => new Response("", { status: 429 })),
    /rate limit/,
  );
});
test("RLS, uniqueness and atomic sync", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      `create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql as $$select current_setting('test.id')::uuid$$;
grant usage on schema auth to authenticated;
` + readFileSync("supabase/schema.sql", "utf8"),
    );
    const org = "11111111-1111-1111-1111-111111111111";
    await db.exec(
      `insert into auth.users values ('${org}');insert into organizers(user_id,email) values ('${org}','test@example.org'); set role authenticated;set test.id='${org}';`,
    );
    const insert =
      "insert into teams(team_name,leader_name,leader_github,github_owner,github_repo) values('A','B','b','a','repo')";
    await db.exec(insert);
    await assert.rejects(
      db.exec(insert.replace("'repo'", "'REPO'")),
      /duplicate/,
    );
    await db.exec(`update teams set lease_until=now();select finish_sync(id,lease_until,'{"stats":{"commits":3,"contributors":1}}',null) from teams;
update teams set lease_until=now();select finish_sync(id,lease_until,null,'Unavailable') from teams;`);
    assert.equal(
      (await db.query("select * from repo_snapshots")).rows.length,
      1,
    );
    assert.equal(
      (await db.query("select cache from teams")).rows[0].cache.stats.commits,
      3,
    );
    await db.exec("set test.id='22222222-2222-2222-2222-222222222222'");
    for (const t of ["teams", "organizers", "repo_snapshots", "sync_logs"])
      assert.equal((await db.query("select * from " + t)).rows.length, 0);
    await assert.rejects(db.exec(insert), /row-level security/);
  } finally {
    await db.close();
  }
});

test("collaborators use GitHub identity and never inherit contributor status", async () => {
  const actor = { login: "dev", id: 123, role_name: "write" };
  let allowed = true;
  const request = async (url) => {
    if (url.includes("/collaborators?"))
      return allowed
        ? Response.json([actor])
        : new Response(null, { status: 403 });
    if (url.includes("/contributors?"))
      return Response.json([{ login: "other", id: 456, contributions: 1 }]);
    if (url.endsWith("/users/dev"))
      return Response.json({ id: 123, name: "Dev Name" });
    if (url.endsWith("/users/other"))
      return Response.json({ id: 456, name: null });
    return Response.json([]);
  };
  const cache = await repository("owner/repo", "test", request);
  assert.equal(cache.collaborators[0].name, "Dev Name");
  assert.equal(cache.collaborators[0].id, 123);
  assert.equal(cache.collaborators[0].user, "dev");
  allowed = false;
  const fallback = await repository("owner/repo", "test", request);
  assert.equal(fallback.collaborators, null);
  assert.match(fallback.accessNote, /permissions/);
  assert.equal(fallback.contributors[0].id, 456);
});
