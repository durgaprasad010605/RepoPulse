import { chromium } from "playwright-core";
import { repository } from "./lib/github.js";
const cache = await repository("octocat/git-consortium");
const b = await chromium.launch({ channel: "msedge" });
try {
  const p = await b.newPage({ viewport: { width: 1366, height: 860 } });
  p.on("pageerror", (e) => {
    console.log(e.message);
    process.exitCode = 1;
  });
  p.on("console", (m) => {
    if (["warning", "error"].includes(m.type()))
      console.log(m.text().slice(0, 180));
  });
  await p.route("**/src/db.js*", (r) =>
    r.fulfill({
      contentType: "application/javascript",
      body: `
export const db={auth:{onAuthStateChange(fn){fn('',{user:{id:'a',email:'test@example.org'}});return {data:{subscription:{unsubscribe(){}}}}}},insert(fields){window.saved=fields;return this},async single(){return {data:{id:"1",team_name:window.saved.team_name}}},from(){return this},select(){return this},eq(){return this},async maybeSingle(){return {data:true}}}
export const read=async table=>table==='teams'?[{id:'1',member_names:[],member_usernames:[],team_name:'Test',leader_github:'octocat',github_owner:'octocat',github_repo:'git-consortium',repository_url:'https://github.com/octocat/git-consortium',cache:${JSON.stringify(cache)}}]:[]
`,
    }),
  );
  await p.goto("http://127.0.0.1:5173");
  await p
    .getByText("Monitored repositories", { exact: true })
    .first()
    .waitFor();
  await p.waitForTimeout(1200);

  for (const hash of [
    "AllTeams",
    "AllTeams/1/Overview",
    "AllTeams/1/Branches",
    "AllTeams/1/Analytics",
    "CommitHistory",
    "RepositoryActivity",
    "Contributors",
    "PullRequests",
    "Issues",

    "Settings",
    "AllTeams",
  ]) {
    await p.evaluate((h) => (location.hash = h), hash);
    await p.waitForTimeout(520);
    console.log(
      hash,
      (await p.locator("main").innerText({ timeout: 2500 })).slice(0, 60),
    );
  }
  await p.getByText("Add repository", { exact: true }).click();
  await p.locator("dialog").waitFor();

  if ((await p.locator("dialog input").count()) !== 2)
    throw Error("Unexpected onboarding fields");
  await p.route("**/api/sync", (r) => r.fulfill({ json: { ok: true } }));
  await p.locator("dialog input[name=team_name]").fill("Test");
  await p
    .locator("dialog input[name=repository_url]")
    .fill("https://github.com/octocat/git-consortium");
  const syncing = p.waitForRequest("**/api/sync");
  await p.locator("dialog button.primary").click();
  await syncing;
  if (
    !(await p.evaluate(
      () =>
        window.saved.github_owner === "octocat" &&
        window.saved.github_repo === "git-consortium",
    ))
  )
    throw Error("Repository parsing failed");
  await p
    .getByText("Commit contributors", { exact: false })
    .first()
    .waitFor({ timeout: 6000 });

  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(500);
  console.log("width", await p.evaluate(() => document.body.scrollWidth));
} finally {
  await b.close();
}
