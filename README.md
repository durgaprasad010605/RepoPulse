# 📡 RepoPulse

**GitHub repository monitoring for hackathon organizers.**

RepoPulse brings every team's GitHub activity into one dashboard. Start with open issues, spot projects that need a check-in, and open the relevant commit or pull request on GitHub. Teams can keep working in their own repositories without creating a RepoPulse account.

[🚀 Open RepoPulse](https://repomon.netlify.app/) · [Run locally](#local-setup) · [Approve an organizer](#organizer-access) · [Deploy](#deployment)

> The hosted dashboard is for approved organizers. Everyone on the organizer list shares access to the same projects, repository data, and exports.

## 🧭 Monitor a hackathon

1. Sign in and select **Add repository**.
2. Enter the **team name** and the **team leader’s GitHub project URL**, such as `https://github.com/octocat/git-consortium`. A profile link alone won't identify the project.
3. Select **Add & fetch repository**. RepoPulse retrieves the first snapshot and opens the project.
4. During check-ins, use **Refresh repository** for one project or **Refresh All** for the event. The dashboard shows when each project last synced.

**Refreshes are manual** after the initial fetch. Changing a repository URL starts a new history and clears that team's previous snapshots and logs. Export a **Team report** first if you need to keep them.

## 🔎 What you can see

| View | What to look for |
| --- | --- |
| 📍 Overview | Recent open issues, failed refreshes, projects waiting for their first sync, and teams with no commits in the last 24 hours |
| 🗂️ All Teams | Search by team or repository, filter by activity, and open a project to inspect its branches and analytics |
| 🕸️ Repository Activity | Explore the interactive 3D network, compare projects, and review sync history |
| 📝 Commit History | Filter default-branch commits by team, author, date, or text and follow a commit back to GitHub |
| 👥 Contributors | Explore GitHub profiles, contribution counts, and recent commits across teams |
| 🔀 Pull Requests & Issues | Review open, merged, and closed work. Issue counts exclude pull requests |
| 📥 Reports | Download team details, repository statistics, or an individual project's activity as CSV |

### Reading the activity data

- **Inactive** means the latest available data shows no default-branch commit in the past 24 hours. Check the sync time and other branches before following up with a team.
- **Collaborators** have repository access. **Contributors** are accounts GitHub associates with commits. If GitHub withholds the collaborator list, RepoPulse labels the contributors it can show. Display names depend on public profile data.
- **Daily net commits** compare stored snapshots. A change appears on the UTC date it was observed, so a gap between refreshes can combine several days of work. At least two snapshots are needed.
- Use activity to guide conversations with teams. Commit counts alone cannot establish who did the work or how good it is.

## 🛠️ How it works

```mermaid
flowchart LR
    A[Organizer] --> B[React dashboard]
    B --> C[Supabase Auth]
    B -->|Read saved activity| D[(Supabase PostgreSQL)]
    B -->|Manual refresh| E["Serverless POST /api/sync"]
    E -->|Verify organizer| C
    E -->|Fetch repository data| F[GitHub REST API]
    E -->|Save cache, snapshot and log| D
```

| Layer | Tools |
| --- | --- |
| Interface | React, Vite, Tailwind CSS, Lucide |
| Animation and charts | Three.js, GSAP, Framer Motion, Recharts |
| Authentication and storage | Supabase Auth, PostgreSQL, Row Level Security |
| Repository sync | GitHub REST API, Netlify Functions or Vercel Functions |

<a id="local-setup"></a>

## 💻 Run locally

From the repository root, use Node.js 22 or 24 and npm.

### 1. Install dependencies

```sh
npm ci
```

### 2. Prepare Supabase

For a **fresh Supabase project**, run the schema definitions in [supabase/schema.sql](supabase/schema.sql) once, ending with `grant execute on function public.finish_sync to authenticated;`. Run any account-specific SQL separately. Skip schema installation if the database is already set up.

Enable email and password authentication, disable public signup, and create a confirmed account under **Authentication → Users**. Allow `http://127.0.0.1:5173` as a local redirect URL for password recovery.

<a id="organizer-access"></a>

### 3. Approve an organizer

Creating a Supabase Auth user is the first step. To grant dashboard access, replace the example email below with the confirmed user's address and run this in the Supabase SQL Editor.

```sql
INSERT INTO public.organizers (user_id, email)
SELECT id, email
FROM auth.users
WHERE LOWER(email) = LOWER('organizer@example.org')
ON CONFLICT (user_id) DO NOTHING;
```

Verify the address appears in `SELECT email FROM public.organizers;`, then sign in again. Repeat for each organizer. To revoke access, remove the corresponding organizer row and disable the Auth account if it is no longer needed.

### 4. Configure the environment

Copy [.env.example](.env.example) to `.env.local` and fill in the values.

```dotenv
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
GITHUB_TOKEN=
```

The app also accepts `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as the Supabase pair. Use one pair consistently. The Supabase key must be a publishable or anon key.

> 🔐 Keep `GITHUB_TOKEN` server-side. Never prefix it with `VITE_` or `NEXT_PUBLIC_`, commit an environment file, or put a service-role key in the browser.

Public repositories can sync without a token, subject to GitHub's unauthenticated rate limits. For private repositories, use a fine-grained token restricted to event repositories with read access to Metadata, Contents, Issues, and Pull requests. Complete any required organization approvals.

Listing collaborators also requires the token owner to have write, maintain, or admin access to the repository and organization membership for organization-owned projects. Organizers can register repositories accessible to the token, so keep unrelated projects outside its scope.

### 5. Start the app

```sh
npm run dev -- --host 127.0.0.1
```

Open [localhost](http://127.0.0.1:5173/). Restart the development server after changing environment values.

<a id="deployment"></a>

## ☁️ Deployment

Deploy the full repository so the hosting platform can build the frontend and serve the authenticated sync endpoint.

| Platform | Setup |
| --- | --- |
| **Netlify** | Import the GitHub repository and select `main`. [netlify.toml](netlify.toml) configures Node 22, `npm run build`, the `dist` directory, and the [sync function](netlify/functions/sync.mjs). |
| **Vercel** | Import the project root with the Vite preset, Node 24, `npm run build`, and output directory `dist`. The [API handler](api/sync.js) uses [vercel.json](vercel.json). |

1. Set the environment variables in the hosting dashboard before building. Redeploy after changing them.
2. Set the Supabase Auth **Site URL** and allowed redirect URL to the deployed HTTPS origin. Open password recovery links in the browser that requested them.
3. Open `/api/sync` in a browser. A `405 POST required` response confirms the route exists. Sign in, refresh one repository, and verify the sync log and CSV export.

## ⚙️ Running a larger event

**Refresh All** processes repositories sequentially. Each successful sync updates the cache and saves a snapshot and log together. If GitHub fails, the previous successful data remains available. A database outage or forced timeout can prevent logging. A per-repository lock expires after 65 seconds.

The [GitHub integration](lib/github.js) allows 44 seconds for GitHub requests and up to 50 pages of 100 records per list endpoint. Profile lookups and additional pages consume more requests. The dashboard loads cached details for all teams, so test with representative repository sizes before a large event.

## 🧪 Verification

| Command | What it checks |
| --- | --- |
| `npm test` | Repository parsing, GitHub pagination and identity handling, database policies, snapshot writes, session refresh, and Netlify routing |
| `npm run build` | Production build |
| `node smoke.mjs` | Dashboard navigation and two-field onboarding in Edge with the local server running on port 5173 |

The browser test uses public GitHub data and simulates organizer access and database responses. It leaves your Supabase project unchanged.

