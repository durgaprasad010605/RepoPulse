import React, { useState } from "react";
import { motion } from "framer-motion";
import { GitCommitHorizontal } from "lucide-react";
import { date, day } from "./model";
import { Chart } from "./Analytics";
export const User = ({ name }) =>
  name ? (
    <a
      href={"https://github.com/" + encodeURIComponent(name)}
      target="_blank"
      rel="noreferrer"
    >
      @{name}
    </a>
  ) : null;
export const Link = ({ url, children }) =>
  /^https:\/\/github\.com\//i.test(url) ? (
    <a href={url} target="_blank" rel="noreferrer">
      {children}
    </a>
  ) : (
    <span>{children}</span>
  );
export function Logs({ logs, teams }) {
  const [visible, show] = useState(50);
  const names = new Map(teams.map((t) => [t.id, t.team_name]));
  return (
    <section className="panel">
      <h3>Synchronization history</h3>
      <div className="scroll">
        {logs.length ? (
          logs.slice(0, visible).map((l) => (
            <div className="entry" key={l.id}>
              <div>
                {names.get(l.team_id)} ·{" "}
                <span className={l.status}>{l.status}</span>
                <p>
                  {date(l.synced_at)} {l.error_message}
                </p>
              </div>
            </div>
          ))
        ) : (
          <p>No refreshes recorded.</p>
        )}
        {logs.length > visible && (
          <button onClick={() => show(visible + 50)}>Show more</button>
        )}
      </div>
    </section>
  );
}
export const Records = React.memo(function Records({ teams, view, query }) {
  const [team, pick] = useState(""),
    [user, choose] = useState(""),
    [when, set] = useState(""),
    [state, filter] = useState(view === "Issues" ? "open" : ""),
    [limit, more] = useState(50);
  const key = {
    "Commit History": "commits",
    Commits: "commits",
    Contributors: "contributors",
    "Pull Requests": "pulls",
    Issues: "issues",
    Branches: "branches",
  }[view];
  const { list, users } = React.useMemo(() => {
    const list = teams
      .filter((t) => !team || team === t.id)
      .flatMap((t) =>
        (t.cache?.[key] || []).map((x) => ({ ...x, team: t.team_name })),
      );
    const users = [
      ...new Set(list.map((x) => x.user || x.author).filter(Boolean)),
    ];
    return { list, users };
  }, [teams, team, key]);
  let rows = list
    .filter(
      (x) =>
        (!state || x.status === state) &&
        (!user || user === (x.user || x.author)) &&
        (!when || (x.date && day(x.date) === when)) &&
        (!query || Object.values(x).join(" ").toLowerCase().includes(query)),
    )
    .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  const people = key === "contributors",
    branches = key === "branches";
  if (people) {
    const commits = teams
      .filter((t) => !team || team === t.id)
      .flatMap((t) => t.cache?.commits || []);
    const byUser = Object.groupBy(commits, (x) => x.user);
    rows = Object.values(Object.groupBy(rows, (x) => x.user))
      .map((group) => {
        const recent = (byUser[group[0].user] || []).sort(
          (a, b) => Date.parse(b.date) - Date.parse(a.date),
        );
        return {
          ...group[0],
          team: group.map((x) => x.team).join(", "),
          count: group.reduce((a, x) => a + x.count, 0),
          last: recent[0],
        };
      })
      .sort((a, b) => b.count - a.count);
  }
  return (
    <>
      <div className="flex gap-3 flex-wrap">
        {key === "issues" && (
          <select
            aria-label="Issue state"
            value={state}
            onChange={(e) => filter(e.target.value)}
          >
            <option value="open">Open issues</option>
            <option value="closed">Closed issues</option>
            <option value="">All issues</option>
          </select>
        )}
        {teams.length > 1 && (
          <select
            aria-label="Filter team"
            value={team}
            onChange={(e) => pick(e.target.value)}
          >
            <option value="">All teams</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.team_name}
              </option>
            ))}
          </select>
        )}
        {!people && !branches && (
          <>
            <select
              aria-label="Contributor"
              value={user}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="">All authors</option>
              {users.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <input
              aria-label="UTC date"
              type="date"
              value={when}
              onChange={(e) => set(e.target.value)}
            />
          </>
        )}
      </div>
      {people && (
        <>
          <Chart
            title="Contributions · top 12"
            rows={rows
              .slice(0, 12)
              .map((x) => ({ name: x.user, value: x.count }))}
          />
          <p>
            GitHub attribution can reflect shared accounts, bots or mismatched
            email addresses. It does not establish individual authorship.
          </p>
        </>
      )}
      <section className="panel timeline">
        {!rows.length && (
          <p>No matching records. Check filters and repository sync status.</p>
        )}
        {rows.slice(0, limit).map((x, i) => (
          <motion.div
            className="entry"
            key={i}
            initial={{ opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: Math.min(i, 10) * 0.025 }}
          >
            {x.avatar ? (
              <img src={x.avatar} loading="lazy" alt="" />
            ) : (
              <GitCommitHorizontal />
            )}
            <div>
              {people ? (
                <>
                  {x.name} <User name={x.user} /> {x.id && <code>#{x.id}</code>}{" "}
                  · {x.count} contributions
                  <p>{x.team}</p>
                  {x.last && (
                    <small>
                      Latest ·{" "}
                      <Link url={x.last.url}>
                        {x.last.title.split("\n")[0]}
                      </Link>{" "}
                      · {date(x.last.date)}
                    </small>
                  )}
                </>
              ) : (
                <>
                  <Link url={x.url}>
                    {x.number ? "#" + x.number + " · " : ""}
                    {x.title.split("\n")[0]}
                  </Link>
                  <p>
                    {x.team} ·{" "}
                    {branches ? (
                      x.protected == null ? (
                        "Protection unknown"
                      ) : x.protected ? (
                        "Protected"
                      ) : (
                        "Unprotected"
                      )
                    ) : (
                      <>
                        {x.author} <User name={x.user} /> · {date(x.date)}{" "}
                        {x.status} {x.merged && "on " + date(x.merged)}
                      </>
                    )}
                  </p>
                  {x.sha && (
                    <code title={x.sha}>
                      {branches ? x.sha : x.sha.slice(0, 8)}
                    </code>
                  )}
                </>
              )}
            </div>
          </motion.div>
        ))}
        {rows.length > limit && (
          <button onClick={() => more(limit + 50)}>Show more</button>
        )}
      </section>
    </>
  );
});
