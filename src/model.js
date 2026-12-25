export const date = (x) => (x ? new Date(x).toLocaleString() : "—");
export const day = (x) => new Date(x).toISOString().slice(0, 10);
export function parse(input) {
  const match = input
    .trim()
    .match(/^https:\/\/github\.com\/([\w-]{1,39})\/([\w.-]{1,100}?)\/?$/i);
  const name = match?.[2].replace(/\.git$/i, "");
  if (!name || /^\.{1,2}$/.test(name) || !valid(match[1]))
    throw Error("Enter a repository URL like https://github.com/owner/repo");
  return { github_owner: match[1], github_repo: name };
}
export const valid = (x) =>
  /^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i.test(x) && !x.includes("--");
export function activity(t) {
  const c = t.cache;
  if (!c) return { status: "Pending" };
  const now = Date.now();
  const recent = [];
  // Sync stores commits newest first.
  for (const commit of c.commits) {
    const age = now - Date.parse(commit.date);
    if (age >= 86400000) break;
    if (age >= 0) recent.push(commit);
  }
  const hours = new Set(recent.map((x) => x.date.slice(0, 13))).size;
  return {
    status: recent.length ? "Active" : "Inactive",

    recent: recent.length,
    hours,
  };
}
export function csv(name, rows) {
  const keys = Array.from(new Set(rows.flatMap(Object.keys)));
  const escape = (x) => {
    let s = Array.isArray(x) ? x.join(", ") : String(x ?? "");
    if (/^[\s]*[=+@-]|^[\t\r\n]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  const url = URL.createObjectURL(
    new Blob(
      [
        "\ufeff" +
          [keys, ...rows.map((r) => keys.map((k) => r[k]))]
            .map((row) => row.map(escape).join(","))
            .join("\r\n"),
      ],
      { type: "text/csv;charset=utf-8" },
    ),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export const summary = (t) => ({
  team: t.team_name,
  url: t.repository_url,
  synced: t.synced_at,
  ...t.cache?.stats,
  ...activity(t),
});
export const roster = (t) => ({
  team: t.team_name,
  owner: t.github_owner,
  url: t.repository_url,
  collaborators: t.cache?.collaborators?.map((p) => p.name || p.user),
  github_logins: t.cache?.collaborators?.map((p) => p.user),
  github_ids: t.cache?.collaborators?.map((p) => p.id),
  access_note: t.cache?.accessNote,
});
