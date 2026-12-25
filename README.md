# RepoPulse

A shared organizer workspace for one hackathon. React and Vite serve the UI, Supabase stores the roster and activity, and a Vercel Node function handles manual GitHub requests. No scheduler is required.

## Local setup

1. Use Node 24 and run `npm ci`.
2. In a fresh Supabase project, run [supabase/schema.sql](supabase/schema.sql) once in the SQL editor. The schema expects Supabase Auth and its standard database roles.
3. Enable email/password authentication, disable public signup, and create a confirmed organizer account in Authentication → Users. Set the Site URL and allowed recovery redirects to your app origin, including `http://127.0.0.1:5173` for development.
4. Replace the example email below with that user's email and execute this in the SQL editor. Verify it inserted one row. Repeat for each organizer.

```sql
insert into public.organizers (user_id, email)
select id, email from auth.users
where lower(email) = lower('organizer@example.org');
```

5. Copy [.env.example](.env.example) to `.env.local`. Set `NEXT_PUBLIC_SUPABASE_URL` to the project URL and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` to the publishable or anon key. Only use public credentials in NEXT_PUBLIC variables. Never set a service-role key. Optionally set `GITHUB_TOKEN` as described below.
6. Run `npm run dev -- --host 127.0.0.1`. The development middleware provides the same POST handler as production. Restart after changing environment values.
7. Sign in, select **Add repository**, enter a repository URL such as `https://github.com/octocat/git-consortium`, and click **Add & fetch repository**. Check Repository Activity for the result. Refresh a second time to see a snapshot delta.

The Vite app uses Supabase SSR browser cookies with automatic session refresh. Open recovery links in the browser that requested them. The sync middleware verifies the user and organizer role for each request and forwards refreshed cookies. Older VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY configurations remain supported.

## GitHub access and scope

Public repositories work without a token subject to GitHub rate limits. For private access use a dedicated fine-grained token restricted to the event repositories, with read-only Metadata, Contents, Issues and Pull requests access. Complete any organization approvals. Set the token only on the server. Never include it in client code, a URL or a CSV. All allowlisted organizers share access to every tracked team and can register repositories available to the token, edit stored data and export private details. Keep unrelated repositories outside its scope. Removing a token does not erase historical data. Revoke organizer access by removing the organizer row and disabling their Auth account.

**Refresh All** processes teams sequentially, one function invocation per team. The database lease prevents overlapping syncs for a repository. A successful sync atomically replaces the team's JSON cache and appends a snapshot and log. A failed GitHub request logs an error and retains the last successful data. A forced function termination or database outage may prevent logging. The lease expires after 65 seconds. Changing a repository clears that team's cached data, snapshots and logs. Deletion cascades.

Commit history follows the default branch. Branch tips are tracked separately. GitHub contributor counts and attribution may lag. Closed PR totals exclude merged PRs. Snapshots record counts at refresh time. A daily delta can span several days and can be negative after a history rewrite. Activity uses a rolling 24-hour window evaluated when the view renders. Refresh manually for current activity. Adding a project or changing its URL triggers an initial fetch. GitHub collaborator access requires a token whose user has write, maintain or admin access, plus organization membership for organization repositories. A collaborator can have inherited access. If unavailable, the project shows commit contributors separately. Names depend on public profile data.

Designed for hackathon-scale repositories. Each endpoint supports up to 50 pages of 100 items per sync, including PRs returned by the issues endpoint. The GitHub fetch budget is 44 seconds. Exceeding either limit fails the sync to avoid incomplete statistics. Large caches or many teams can also reach provider payload, memory or database limits. The dashboard loads the latest cached details for all teams. For very large events, normalize the cache and paginate detail reads separately.

## Netlify

Push the project source, including `netlify.toml` and `netlify/functions/sync.mjs`, to GitHub. Keep `.env` local. In Netlify choose **Add new project → Import an existing project → GitHub**, select the repository and use branch `main`. Keep the base directory at the repository root. The configuration runs `npm run build`, publishes `dist` and bundles the sync function at `/api/sync`.

Before deploying, add `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (the publishable key) and `GITHUB_TOKEN` in Netlify's project environment variables. The two NEXT_PUBLIC Supabase variables in .env.example are also supported as an alternative pair. Keep the GitHub token server-side and restrict deployment access to trusted code. Redeploy after changing values.

Set Supabase Auth's Site URL and an allowed redirect URL to the exact HTTPS production origin. Check that opening `/api/sync` returns a 405 JSON response with “POST required”, then sign in and refresh one repository. Uploading only the built frontend omits the required function.

## Vercel

Import the project root with the Vite preset, Node 24, build command `npm run build` and output `dist`. Deploy the whole project so [api/sync.js](api/sync.js) runs as a serverless function. Set the two NEXT_PUBLIC variables and optional GITHUB_TOKEN in the appropriate Vercel environment before building. Redeploy after changing them. Set the production origin in Supabase Auth for password resets. Confirm an unauthenticated POST to /api/sync returns 401, then sign in and verify a refresh and export. A static file server alone cannot handle refreshes.

## Verification

- `npm test` runs URL, GitHub pagination, counting, error handling and PostgreSQL tests. PGlite simulates the Supabase roles and checks RLS, uniqueness, cache preservation and snapshot writes.
- `npm run build` creates production assets.
- With the local dev server on port 5173 and Edge installed, `node smoke.mjs` loads public GitHub data and simulates the database and organizer session inside an isolated Playwright page. It exercises dashboard navigation and the team dialog. It does not write to Supabase or verify a live Auth session.

