import React, { useState, useEffect, useMemo, useDeferredValue } from "react";
import {
  LayoutDashboard,
  Users,
  Activity,
  GitCommitHorizontal,
  Contact,
  GitPullRequest,
  CircleDot,
  Settings,
  LogOut,
  Menu,
  Bell,
  RefreshCw,
  Plus,
  Search,
  Pencil,
  Trash,
  Download,
  FileSpreadsheet,
} from "lucide-react";
import { motion } from "framer-motion";
import { Logo } from "./main";
import { db, read } from "./db";
import { activity, date, summary, roster, csv } from "./model";
import Scene from "./Scene";
import Editor from "./Editor";
import Importer from "./Importer";
import { Stats, Analytics } from "./Analytics";
import { Logs, Records, User, Link } from "./Records";
import { People, Watch } from "./Watch";
const pages = {
  Overview: LayoutDashboard,
  "All Teams": Users,
  "Repository Activity": Activity,
  "Commit History": GitCommitHorizontal,
  Contributors: Contact,
  "Pull Requests": GitPullRequest,
  Issues: CircleDot,

  Settings,
};
function report(t, snapshots, logs) {
  csv(t.team_name + "-report", [
    { record: "Team", ...roster(t), ...summary(t), ...t.cache?.repo },
    ...snapshots.map((x) => ({ record: "Snapshot", ...x })),
    ...logs.map((x) => ({ record: "Sync", ...x })),
    ...[
      "collaborators",
      "commits",
      "contributors",
      "pulls",
      "issues",
      "branches",
    ].flatMap((k) => (t.cache?.[k] || []).map((x) => ({ record: k, ...x }))),
  ]);
}
export default function Dashboard({ session }) {
  const [teams, set] = useState([]),
    [logs, record] = useState([]),
    [snapshots, capture] = useState([]),
    [loading, load] = useState(true),
    [busy, wait] = useState(""),
    [message, warn] = useState(""),
    [editor, edit] = useState(null),
    [importing, setImporting] = useState(false),
    [drawer, toggle] = useState(false),
    [search, find] = useState(""),
    [filter, select] = useState(""),
    [route, setRoute] = useState(location.hash.slice(1));
  useEffect(() => {
    function changed() {
      setRoute(location.hash.slice(1));
      find("");
      select("");
      toggle(false);
      window.scrollTo({
        top: 0,
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
    }
    window.addEventListener("hashchange", changed);
    reload();
    return () => window.removeEventListener("hashchange", changed);
  }, []);
  async function reload() {
    try {
      const [a, b, c] = await Promise.all([
        read("teams", "created_at"),
        read("sync_logs", "synced_at"),
        read("repo_snapshots", "captured_at"),
      ]);
      set(a);
      record(b);
      capture(c);
    } catch (e) {
      warn(e.message);
    } finally {
      load(false);
    }
  }
  const [slug, id, tab = "Overview"] = route.split("/");
  const current = teams.find((t) => t.id === id);
  const page = current
    ? "All Teams"
    : Object.keys(pages).find((k) => k.replaceAll(" ", "") === slug) ||
      "Overview";
  const go = (p, t, section = "Overview") => {
    location.hash =
      p.replaceAll(" ", "") +
      (t ? "/" + t.id + "/" + section.replaceAll(" ", "") : "");
    toggle(false);
    find("");
    select("");
  };
  const open = (t) => go("All Teams", t);
  const query = useDeferredValue(search.trim().toLowerCase());
  const matches = useMemo(() => {
    if (current) return [current];
    if (!query && !filter) return teams;
    return teams.filter(
      (t) =>
        (!query || JSON.stringify(roster(t)).toLowerCase().includes(query)) &&
        (!filter || activity(t).status === filter),
    );
  }, [current, teams, query, filter]);
  const ids = useMemo(() => new Set(matches.map((t) => t.id)), [matches]);
  const relevantLogs = useMemo(
    () => (matches === teams ? logs : logs.filter((l) => ids.has(l.team_id))),
    [teams, matches, logs, ids],
  );
  const relevantSnapshots = useMemo(
    () =>
      matches === teams
        ? snapshots
        : snapshots.filter((s) => ids.has(s.team_id)),
    [teams, matches, snapshots, ids],
  );
  const latestLogs = useMemo(() => {
    const index = new Map();
    for (const l of logs) if (!index.has(l.team_id)) index.set(l.team_id, l);
    return index;
  }, [logs]);
  async function refresh(list) {
    wait(list.length === 1 ? list[0].id : "all");
    warn("");
    const errors = [];
    for (const t of list) {
      try {
        const r = await fetch("/api/sync", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-RepoPulse": "sync",
          },
          body: JSON.stringify({ id: t.id }),
        });
        const result = await r.json();
        if (!result.ok) throw Error(result.error || "Sync unavailable");
      } catch (e) {
        errors.push(t.team_name + " · " + e.message);
      }
    }
    warn(errors.length ? errors.join(" / ") : "Refresh complete.");
    await reload();
    wait("");
  }
  async function remove(t) {
    if (!confirm("Delete " + t.team_name + " and all its tracking data?"))
      return;
    const { error } = await db
      .from("teams")
      .delete()
      .eq("id", t.id)
      .select("id")
      .single();
    if (error) return warn(error.message);
    go("All Teams");
    await reload();
  }
  function actions(t) {
    return (
      <div className="tools">
        <button disabled={!!busy} onClick={() => refresh([t])}>
          <RefreshCw className={busy === t.id ? "animate-spin" : ""} />
          Refresh repository
        </button>
        <button
          disabled={!!busy}
          aria-label="Edit project"
          onClick={() => edit(t)}
        >
          <Pencil />
        </button>
        <button
          disabled={!!busy}
          aria-label="Delete project"
          onClick={() => remove(t)}
        >
          <Trash />
        </button>
      </div>
    );
  }
  const exports = (
    <div className="tools">
      <button
        disabled={!teams.length}
        onClick={() => csv("teams", teams.map(roster))}
      >
        <Download />
        Teams CSV
      </button>
      <button
        disabled={!teams.length}
        onClick={() => csv("repositories", teams.map(summary))}
      >
        <Download />
        Statistics CSV
      </button>
    </div>
  );
  const add = (
    <div className="row" style={{ gap: "0.5rem" }}>
      <button className="primary" disabled={!!busy} onClick={() => edit({})}>
        <Plus />
        Add repository
      </button>
      <button disabled={!!busy} onClick={() => setImporting(true)}>
        <FileSpreadsheet />
        Import Excel
      </button>
    </div>
  );
  const overview = page === "Overview",
    all = page === "All Teams",
    repo = current?.cache?.repo;
  const tabs = [
    "Overview",
    "Commits",
    "Contributors",
    "Pull Requests",
    "Issues",
    "Branches",
    "Analytics",
  ];
  const view = tabs.find((k) => k.replaceAll(" ", "") === tab) || "Overview";
  const history = <Logs teams={teams} logs={relevantLogs} />;
  const status = (t) => {
    const latest = latestLogs.get(t.id);
    return (
      <>
        <p>
          Last synced · {date(t.synced_at)} ·{" "}
          {busy === t.id || busy === "all"
            ? "Syncing…"
            : latest?.status || "Pending"}
        </p>
        {latest?.error_message && (
          <p className="error">{latest.error_message}</p>
        )}
      </>
    );
  };
  return (
    <div className="workspace">
      {drawer && (
        <button
          className="overlay"
          aria-label="Close menu"
          onClick={() => toggle(false)}
        />
      )}
      <aside className={drawer ? "shown" : ""}>
        <Logo />
        {Object.entries(pages).map(([k, Icon]) => (
          <button
            key={k}
            onClick={() => go(k)}
            className={page === k ? "selected" : ""}
          >
            {page === k && <motion.span layoutId="nav" />}
            <Icon />
            {k}
          </button>
        ))}
        <button
          className="mt-auto"
          onClick={() => db.auth.signOut({ scope: "local" })}
        >
          <LogOut />
          Logout
        </button>
      </aside>
      <article>
        <div className="row top">
          <div className="tools">
            <button
              className="mobile"
              aria-label="Menu"
              onClick={() => toggle(true)}
            >
              <Menu />
            </button>
            <h2>{current?.team_name || page}</h2>
          </div>
          <div className="tools">
            {(!current || !["Analytics", "Overview"].includes(view)) && (
              <div className="field">
                <Search />
                <input
                  type="search"
                  placeholder="Search…"
                  value={search}
                  onChange={(e) => find(e.target.value)}
                />
              </div>
            )}
            <button
              disabled={!!busy || !teams.length}
              onClick={() => refresh(teams)}
            >
              <RefreshCw className={busy ? "animate-spin" : ""} />
              {busy ? "Refreshing…" : "Refresh All"}
            </button>
            <button
              title="Notifications and sync history"
              onClick={() => {
                go("Repository Activity");
                setTimeout(
                  () =>
                    document
                      .querySelector(".scroll")
                      ?.parentElement.scrollIntoView(),
                  450,
                );
              }}
            >
              <Bell />
            </button>
            <button
              title={session.user.email}
              className="primary"
              onClick={() => go("Settings")}
            >
              {session.user.email[0].toUpperCase()}
            </button>
          </div>
        </div>
        {message && (
          <button className="my-4" role="status" onClick={() => warn("")}>
            {message} ×
          </button>
        )}

        <motion.main
          key={route}
          initial={{ opacity: 0, y: 7 }}
          animate={{ opacity: 1, y: 0 }}

          transition={{ duration: 0.12 }}
        >
          {loading ? (
            <div className="skeleton">Loading teams…</div>
          ) : current ? (
            <>
              <div className="row">
                <button onClick={() => go("All Teams")}>← All teams</button>
                {actions(current)}
                <button
                  onClick={() =>
                    report(current, relevantSnapshots, relevantLogs)
                  }
                >
                  <Download />
                  Team report
                </button>
              </div>
              <div className="panel">
                <h2>
                  <Link url={current.repository_url}>
                    {current.github_owner}/{current.github_repo}
                  </Link>
                </h2>
                <p>
                  Project owner · <User name={current.github_owner} />
                </p>
                {status(current)}
              </div>
              <div className="tools">
                {tabs.map((k) => (
                  <button
                    key={k}
                    className={view === k ? "primary" : ""}
                    onClick={() => go("All Teams", current, k)}
                  >
                    {k}
                  </button>
                ))}
              </div>
              {view === "Overview" ? (
                <>
                  <People team={current} />
                  {repo && (
                    <section className="panel">
                      <h3>
                        {repo.name} · {repo.visibility}
                      </h3>
                      <p>{repo.description}</p>
                      <p>
                        {repo.language} · Default branch {repo.branch}
                      </p>
                      <p>
                        Created {date(repo.created)} · Updated{" "}
                        {date(repo.updated)} · Last commit{" "}
                        {date(current.cache.stats.last)}
                      </p>
                    </section>
                  )}
                  <Stats teams={matches} detail />
                  {history}
                </>
              ) : view === "Analytics" ? (
                <Analytics teams={matches} snapshots={relevantSnapshots} />
              ) : (
                <Records teams={matches} view={view} query={query} />
              )}
            </>
          ) : overview || all ? (
            <>
              <div className="row">
                {overview ? (
                  <h1>
                    Project <em>watch</em>
                  </h1>
                ) : (
                  exports
                )}
                {add}
              </div>
              {overview && (
                <Watch
                  teams={matches}
                  latestLogs={latestLogs}
                  go={go}
                  open={open}
                />
              )}
              <div className="row">
                <h3>Monitored repositories</h3>
                <select
                  aria-label="Filter activity"
                  value={filter}
                  onChange={(e) => select(e.target.value)}
                >
                  <option value="">All activity</option>
                  {["Active", "Inactive", "Pending"].map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </div>
              {!matches.length && (
                <section className="panel">
                  <h2>
                    {teams.length
                      ? "No matching teams"
                      : "Add your first project"}
                  </h2>
                  <p>Enter a team name and a GitHub project link.</p>
                </section>
              )}
              {matches.map((t) => (
                <section className="panel row lift" key={t.id}>
                  <div>
                    <button className="link" onClick={() => open(t)}>
                      <h2>{t.team_name}</h2> · {activity(t).status}
                    </button>
                    <p>
                      {t.github_owner}/{t.github_repo}
                    </p>
                    <button
                      className="link"
                      onClick={() => go("All Teams", t, "Issues")}
                    >
                      {t.cache
                        ? t.cache.stats.openIssues + " open issues"
                        : "Issues pending"}{" "}
                      ↗
                    </button>
                    {status(t)}
                  </div>
                  {actions(t)}
                </section>
              ))}
              {overview && (
                <>
                  <Stats teams={matches} />
                  <Analytics teams={matches} snapshots={relevantSnapshots} />
                  {exports}
                </>
              )}
            </>
          ) : page === "Settings" ? (
            <>
              <section className="panel">
                <h2>Organizer</h2>
                <p>{session.user.email}</p>
                <p>
                  Projects sync when added or relinked. Refresh manually after
                  that. Private repositories require a server-side GitHub token
                  with read access. Manage credentials in Vercel.
                </p>
              </section>
              {exports}
              {history}
            </>
          ) : page === "Repository Activity" ? (
            <>
              <section className="panel network">
                <div>
                  <h2>Repository network</h2>
                  <p>
                    Hover a node to inspect a team. Larger nodes indicate more
                    commits.
                  </p>
                  {matches.map((t) => (
                    <button
                      key={t.id}
                      className="link my-3"
                      onClick={() => open(t)}
                    >
                      {t.team_name} · {t.cache?.stats.commits ?? "Pending"} ·{" "}
                      {date(t.cache?.stats.last)}
                    </button>
                  ))}
                </div>
                {!!matches.length && <Scene teams={matches} />}
              </section>
              {history}
              <Analytics teams={matches} snapshots={relevantSnapshots} />
            </>
          ) : (
            <Records teams={teams} view={page} query={query} />
          )}
        </motion.main>
      </article>
      {editor && (
        <Editor
          team={editor}
          close={() => edit(null)}
          done={async (saved, changed) => {
            edit(null);
            if (changed) {
              set((old) => [saved, ...old.filter((t) => t.id !== saved.id)]);
              open(saved);
              await refresh([saved]);
            } else await reload();
          }}
        />
      )}
      {importing && (
        <Importer
          close={() => setImporting(false)}
          done={async () => {
            setImporting(false);
            await reload();
          }}
        />
      )}
    </div>
  );
}
