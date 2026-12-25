export class GithubError extends Error {}
class RateLimitError extends GithubError {}
export async function repository(path, token, request = fetch) {
  const controller = new AbortController();
  const signal = AbortSignal.any([
    controller.signal,
    AbortSignal.timeout(44000),
  ]);
  async function get(endpoint, profile = false) {
    const r = await request(
      "https://api.github.com" + (profile ? "" : "/repos/" + path) + endpoint,
      {
        signal,
        headers: {
          Accept: "application/vnd.github+json",
          "User-Agent": "RepoPulse",
          ...(token ? { Authorization: "Bearer " + token } : {}),
        },
      },
    );
    if (
      r.status === 429 ||
      (r.headers.get("x-ratelimit-remaining") === "0" && !r.ok) ||
      (r.headers.has("retry-after") && !r.ok)
    )
      throw new RateLimitError("GitHub rate limit reached. Try again later.");
    if (r.status === 404)
      throw new GithubError(
        "Repository missing or private access not authorized. Check URL and token scope.",
      );
    if (r.status === 409 && endpoint.startsWith("/commits")) return [[], false];
    if (r.status === 202)
      throw new GithubError("GitHub is preparing data. Refresh again shortly.");
    if (!r.ok)
      throw new GithubError(
        "GitHub HTTP " +
          r.status +
          ([401, 403].includes(r.status)
            ? " · Check token permissions and rate limits."
            : ""),
      );
    const next = r.headers.get("link")?.match(/<([^>]+)>;\s*rel="next"/)?.[1];
    return [
      r.status === 204 ? [] : await r.json(),
      next && new URL(next).search,
    ];
  }
  const [r] = await get("");
  async function pages(type, map) {
    const data = [];
    let query =
      "?" +
      (["issues", "pulls"].includes(type) ? "state=all&" : "") +
      "per_page=100&page=1";
    for (let i = 1; ; i++) {
      const [rows, next] = await get("/" + type + query);
      for (const row of rows)
        if (type !== "issues" || !row.pull_request) data.push(map(row));
      if (!next) return data;
      query = next;
      if (i >= 50)
        throw new GithubError(
          "Repository exceeds 5,000 records per endpoint. Previous snapshot retained.",
        );
    }
  }
  const item = (x) => ({
    title: x.title,
    number: x.number,
    user: x.user?.login,
    date: x.created_at,
    status: x.merged_at ? "merged" : x.state,
    merged: x.merged_at,
    url: x.html_url,
  });
  const [commits, contributors, pulls, issues, branches] = await Promise.all([
    pages("commits", (x) => ({
      sha: x.sha,
      title: x.commit.message,
      author: x.commit.author?.name,
      user: x.author?.login,
      avatar: x.author?.avatar_url,
      date: x.commit.committer?.date || x.commit.author?.date,
      url: x.html_url,
    })),
    pages("contributors", (x) => ({
      user: x.login,
      id: x.id,
      avatar: x.avatar_url,
      url: x.html_url,
      count: x.contributions,
    })),
    pages("pulls", item),
    pages("issues", item),
    pages("branches", (x) => ({
      title: x.name,
      sha: x.commit.sha,
      protected: x.protected,
    })),
  ]).catch((error) => {
    controller.abort();
    throw error;
  });

  // Access membership is independent of commit attribution.
  let collaborators = null;
  let accessNote = "A server token is needed to list collaborators.";
  if (token) {
    try {
      collaborators = await pages("collaborators", (x) => ({
        user: x.login,
        id: x.id,
        name: x.name || null,
        avatar: x.avatar_url,
        url: x.html_url,
        role: x.role_name,
      }));
      accessNote = "";
    } catch (e) {
      accessNote = e instanceof RateLimitError
        ? "GitHub rate limit reached. Retry later."
        : "GitHub did not return collaborators. Check repository permissions and organization membership.";
    }
  }
  const people = collaborators ?? contributors;
  const queue = people.filter((p) => !p.name && p.user);
  let incomplete = false;
  const until = Date.now() + 8000;
  let stopped = false;
  async function lookup() {
    while (queue.length && !stopped && !signal.aborted && Date.now() < until) {
      const person = queue.shift();
      try {
        const [profile] = await get(
          "/users/" + encodeURIComponent(person.user),
          true,
        );
        if (profile.id === person.id) person.name = profile.name || null;
      } catch (e) {
        incomplete = true;
        if (e instanceof RateLimitError) stopped = true;
      }
    }
  }
  await Promise.all(Array.from({ length: 4 }, lookup));
  if (queue.length || incomplete)
    accessNote += " Some profile names could not be loaded.";
  commits.sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  const count = (rows, status) =>
    rows.filter((x) => x.status === status).length;
  return {
    collaborators,
    accessNote,
    repo: {
      name: r.full_name,
      description: r.description,
      visibility: r.visibility,
      branch: r.default_branch,
      language: r.language,
      created: r.created_at,
      updated: r.updated_at,
      url: r.html_url,
    },
    commits,
    contributors,
    pulls,
    issues,
    branches,
    stats: {
      commits: commits.length,
      contributors: contributors.length,
      openPR: count(pulls, "open"),
      closedPR: count(pulls, "closed"),
      merged: count(pulls, "merged"),
      openIssues: count(issues, "open"),
      closedIssues: count(issues, "closed"),
      stars: r.stargazers_count,
      forks: r.forks_count,
      last: commits[0]?.date,
    },
  };
}
