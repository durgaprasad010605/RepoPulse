import React from "react";
import { motion } from "framer-motion";
import { ArrowUpRight, CircleDot } from "lucide-react";
import { User, Link } from "./Records";
import { activity, date } from "./model";

export function People({ team }) {
  const c = team.cache;
  if (!c) return <p>Refresh to load GitHub profiles.</p>;
  const verified = Array.isArray(c.collaborators);
  const people = verified ? c.collaborators : c.contributors;
  return (
    <section className="panel directory">
      <div className="row">
        <h2>
          {verified ? "Repository collaborators" : "Commit contributors"} ·{" "}
          {people.length}
        </h2>
        <small>GitHub accounts</small>
      </div>
      {!verified && (
        <p>
          Collaborator list unavailable. These accounts contributed commits.
        </p>
      )}
      {c.accessNote && <p>{c.accessNote}</p>}
      <div className="people">
        {people.map((p) => (
          <div className="entry" key={p.user}>
            <img src={p.avatar} alt="" loading="lazy" />
            <div>
              <strong>{p.name || p.user}</strong>
              <br />
              <User name={p.user} /> {p.id && <code>ID {p.id}</code>}{" "}
              {p.role && <small> · {p.role}</small>}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export function Watch({ teams, latestLogs, go, open }) {
  const synced = teams.filter((t) => t.cache);
  const issues = React.useMemo(() => {
    // Only the newest five issues are displayed. Keep memory bounded across teams.
    const latest = [];
    for (const t of teams)
      for (const issue of t.cache?.issues || []) {
        if (issue.status !== "open") continue;
        if (latest.length === 5 && issue.date <= latest[4].date) continue;
        latest.push({ ...issue, team: t.team_name });
        latest.sort((a, b) => b.date.localeCompare(a.date));
        if (latest.length > 5) latest.pop();
      }
    return latest;
  }, [teams]);
  const flags = teams
    .map((t) => {
      const log = latestLogs.get(t.id);
      const reason =
        log?.status === "error"
          ? log.error_message
          : !t.cache
            ? "Waiting for first sync"
            : activity(t).status === "Inactive"
              ? "No commits in 24 hours"
              : null;
      return { t, reason };
    })
    .filter((x) => x.reason);
  const stats = [
    ["Projects", teams.length],
    [
      "Open issues",
      synced.length
        ? synced.reduce((n, t) => n + t.cache.stats.openIssues, 0)
        : "—",
    ],
    [
      "Open PRs",
      synced.length
        ? synced.reduce((a, t) => a + t.cache.stats.openPR, 0)
        : "—",
    ],
    ["Needs review", flags.length],
  ];
  return (
    <>
      <div className="strip">
        {stats.map(([label, v], i) => (
          <motion.div
            key={label}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.08 * i }}
          >
            <small>{label}</small>
            <b>{v}</b>
          </motion.div>
        ))}
      </div>
      <div className="watch">
        <section>
          <div className="row">
            <h2>Open issues</h2>
            <button className="link" onClick={() => go("Issues")}>
              All issues <ArrowUpRight />
            </button>
          </div>
          {issues.slice(0, 5).map((x) => (
            <div className="entry" key={x.url}>
              <CircleDot />
              <div>
                <Link url={x.url}>{x.title}</Link>
                <p>
                  {x.team} · #{x.number} · {date(x.date)}
                </p>
              </div>
            </div>
          ))}
          {!issues.length && (
            <p>
              {synced.length
                ? "No open issues in synced repositories."
                : "Issues will appear after the first sync."}
            </p>
          )}
        </section>
        <section>
          <h2>Needs review</h2>
          {flags.length ? (
            flags.map(({ t, reason }) => (
              <button key={t.id} className="flag" onClick={() => open(t)}>
                <strong>{t.team_name}</strong>
                <p>{reason}</p>
              </button>
            ))
          ) : (
            <p>
              {teams.length
                ? "No sync failures or inactive projects."
                : "Add a project to start monitoring."}
            </p>
          )}
        </section>
      </div>
    </>
  );
}
