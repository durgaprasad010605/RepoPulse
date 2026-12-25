import React, { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { X } from "lucide-react";
import { db } from "./db";
import { parse } from "./model";
export default function Editor({ team, close, done }) {
  const ref = useRef(),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  useEffect(() => {
    ref.current.showModal();
  }, []);
  async function save(e) {
    e.preventDefault();
    const fields = Object.fromEntries(
      [...new FormData(e.target)].map(([k, v]) => [k, v.trim()]),
    );
    try {
      const { repository_url, ...data } = fields;
      Object.assign(data, parse(repository_url));
      if (!data.team_name) throw Error("Enter a team name.");
      const changed =
        !team.id ||
        team.github_owner !== data.github_owner ||
        team.github_repo !== data.github_repo;
      if (changed)
        Object.assign(data, {
          leader_github: data.github_owner,
          leader_name: data.github_owner,
          member_names: [],
          member_usernames: [],
          description: null,
        });
      if (
        team.id &&
        team.repository_url !==
          "https://github.com/" + data.github_owner + "/" + data.github_repo &&
        !confirm(
          "Changing repository clears all snapshots and history for this team. Continue?",
        )
      )
        return;
      wait(true);
      const q = db.from("teams");
      const { data: saved, error } = await (
        team.id ? q.update(data).eq("id", team.id) : q.insert(data)
      )
        .select("id,team_name,github_owner,github_repo,repository_url")
        .single();
      if (error) throw error;
      done(saved, changed);
    } catch (err) {
      warn(
        err.code === "23505"
          ? "This repository is already registered."
          : err.message,
      );
    } finally {
      wait(false);
    }
  }
  return (
    <dialog className="panel" ref={ref} onCancel={close}>
      <motion.form
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        onSubmit={save}
        className="grid gap-4"
      >
        <div className="row">
          <h2>{team.id ? "Edit project" : "Monitor a repository"}</h2>
          <button type="button" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        <label>
          Team name
          <input
            name="team_name"
            required
            maxLength={100}
            defaultValue={team.team_name}
            autoFocus
          />
        </label>
        <label>
          Team leader’s GitHub project URL
          <input
            name="repository_url"
            required
            type="url"
            placeholder="https://github.com/leader/project"
            defaultValue={team.repository_url}
          />
        </label>
        <p>
          Use the project link, including the repository name. We’ll fetch
          activity and available collaborator profiles from GitHub.
        </p>
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>
          {busy
            ? "Saving…"
            : team.id
              ? "Save changes"
              : "Add & fetch repository"}
        </button>
      </motion.form>
    </dialog>
  );
}
