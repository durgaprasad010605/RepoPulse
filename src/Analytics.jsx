import React, { useState, useEffect, useRef } from "react";
import { motion, useInView, useReducedMotion, animate } from "framer-motion";
import {
  Users,
  BookMarked,
  Radio,
  Moon,
  GitCommitHorizontal,
  Contact,
  GitPullRequest,
  GitMerge,
  CircleDot,
  Star,
  GitFork,
  GitBranch,
  CircleCheck,
  GitPullRequestClosed,
} from "lucide-react";
import { activity, day } from "./model";
const LazyChart = React.lazy(() => import("./Chart"));
export function Chart(props) {
  const ref = useRef(null);
  const visible = useInView(ref, { once: true, margin: "220px 0px" });
  return (
    <div
      ref={ref}
      style={{ minHeight: props.rows.length ? 270 : 130, minWidth: 0 }}
    >
      {visible && (
        <React.Suspense fallback={<p>Loading chart…</p>}>
          <LazyChart {...props} />
        </React.Suspense>
      )}
    </div>
  );
}
function Count({ value }) {
  const ref = useRef(),
    reduce = useReducedMotion();
  useEffect(() => {
    if (reduce || typeof value !== "number") return;
    const anim = animate(0, value, {
      duration: 0.55,
      onUpdate: (n) => {
        if (ref.current) ref.current.textContent = Math.round(n);
      },
    });
    return () => anim.stop();
  }, [value, reduce]);
  return <b ref={ref}>{value}</b>;
}
function MetricIcon({ index, detail }) {
  const Icon = [
    ...(detail
      ? [GitFork, GitBranch, CircleCheck, GitPullRequestClosed]
      : [Users, BookMarked, Radio, Moon]),
    GitCommitHorizontal,
    Contact,
    GitPullRequest,
    GitMerge,
    CircleDot,
    Star,
  ][index];
  return <Icon size={21} />;
}
export function Stats({ teams, detail }) {
  const synced = teams.filter((t) => t.cache);
  const total = (k) =>
    synced.length ? synced.reduce((n, t) => n + t.cache.stats[k], 0) : "—";
  const active = synced.filter((t) => activity(t).recent).length;
  const values = {
    ...(!detail
      ? {
          "Monitored teams": teams.length,
          Repositories: teams.length,
          "Active teams": active,
          "Inactive teams": synced.length - active,
        }
      : {
          Forks: total("forks"),
          Branches: synced[0]?.cache.branches.length ?? "—",
          "Closed issues": total("closedIssues"),
          "Unmerged closed PRs": total("closedPR"),
        }),
    "Commits fetched": total("commits"),
    Contributors: synced.length
      ? new Set(synced.flatMap((t) => t.cache.contributors.map((x) => x.user)))
          .size
      : "—",
    "Open PRs": total("openPR"),
    "Merged PRs": total("merged"),
    "Open issues": total("openIssues"),
    Stars: total("stars"),
  };
  return (
    <>
      <div className="metrics">
        {Object.entries(values).map(([k, v], i) => (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.03 }}
            className="panel lift"
            key={k}
          >
            <small>{k}</small>
            <div className="row">
              <Count value={v} />
              <MetricIcon index={i} detail={detail} />
            </div>
          </motion.div>
        ))}
      </div>
      <p>
        {synced.length} of {teams.length} synced · Active means a commit in the
        last 24 hours. Contributors count distinct GitHub logins.
      </p>
    </>
  );
}
export const Analytics = React.memo(function Analytics({ teams, snapshots }) {
  const synced = teams.filter((t) => t.cache);
  const grouped = (keys) =>
    Object.entries(Object.groupBy(keys, (k) => k))
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, list]) => ({ name, value: list.length }));
  const days = new Map(),
    previous = new Map();
  for (const s of [...snapshots].reverse()) {
    const name = day(s.captured_at),
      prev = previous.get(s.team_id);
    if (prev !== undefined)
      days.set(name, (days.get(name) || 0) + s.commit_count - prev);
    previous.set(s.team_id, s.commit_count);
  }
  return (
    <>
      <div className="charts">
        <Chart
          title="Commits by team"
          rows={synced.map((t) => ({
            name: t.team_name,
            value: t.cache.stats.commits,
          }))}
        />
        <Chart
          title="Commits by UTC date"
          line
          rows={grouped(
            synced.flatMap((t) =>
              t.cache.commits.filter((x) => x.date).map((x) => day(x.date)),
            ),
          )}
        />
        <Chart
          title="Primary language · repositories"
          rows={grouped(
            synced.map((t) => t.cache.repo.language || "Unspecified"),
          )}
        />
        <Chart
          title="Daily net commits · snapshots"
          rows={Array.from(days, ([name, value]) => ({ name, value }))}
        />
        <Chart
          title="PRs and issues created · UTC"
          line
          rows={grouped(
            synced.flatMap((t) =>
              [...t.cache.pulls, ...t.cache.issues].map((x) => day(x.date)),
            ),
          )}
        />
        <Chart
          title="Contributors by team"
          rows={synced.map((t) => ({
            name: t.team_name,
            value: t.cache.stats.contributors,
          }))}
        />
      </div>
      <p>
        Daily net change requires two snapshots per repository. Changes are
        assigned to the UTC day observed, including any rewritten history.
        Charts omit unobserved dates.
      </p>
    </>
  );
});
