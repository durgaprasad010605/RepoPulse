import React, { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { Upload, X } from "lucide-react";
import * as XLSX from "xlsx";
import { db } from "./db";
import { parse } from "./model";

function findColumn(headers, pattern) {
  return headers.find((h) => pattern.test(String(h || "").trim()));
}

function normalizeUrl(raw) {
  let url = String(raw || "")
    .trim()
    .replace(/^http:\/\/github\.com\//i, "https://github.com/");
  const pages = url.match(/^https?:\/\/([\w-]+)\.github\.io\/([\w.-]+)/i);
  if (pages) return `https://github.com/${pages[1]}/${pages[2]}`;
  const sub = url.match(/^https:\/\/github\.com\/([\w-]+)\/([\w.-]+)\/.+/i);
  if (sub) return `https://github.com/${sub[1]}/${sub[2]}`;
  return url;
}

export default function Importer({ close, done }) {
  const ref = useRef();
  const [rows, setRows] = useState([]);
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    ref.current.showModal();
  }, []);

  async function onFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setFileName(file.name);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const raw = XLSX.utils.sheet_to_json(sheet, { defval: "" });
      if (!raw.length) throw Error("The selected sheet is empty.");

      const headers = Object.keys(raw[0]);
      const idCol = findColumn(headers, /^team[\s_-]*id$/i);
      const nameCol = findColumn(headers, /^team[\s_-]*name$/i);
      const urlCol = findColumn(headers, /github|repo|repository|url|link/i);

      if (!nameCol || !urlCol) {
        throw Error(
          "Could not find Team Name and GitHub Link columns in the sheet.",
        );
      }

      const parsed = raw
        .map((r, idx) => {
          const teamId = idCol ? String(r[idCol] || "").trim() : "";
          const teamName = String(r[nameCol] || "").trim();
          const rawUrl = normalizeUrl(r[urlCol]);
          if (!teamName && !rawUrl) return null;
          try {
            const { github_owner, github_repo } = parse(rawUrl);
            const displayName = teamId ? `${teamId} · ${teamName}` : teamName;
            if (!teamName) throw Error("Missing team name");
            return {
              row: idx + 2,
              teamId,
              teamName,
              displayName: displayName.slice(0, 100),
              github_owner,
              github_repo,
              valid: true,
            };
          } catch (err) {
            return {
              row: idx + 2,
              teamId,
              teamName: teamName || "—",
              rawUrl,
              valid: false,
              reason: err.message,
            };
          }
        })
        .filter(Boolean);

      setRows(parsed);
    } catch (err) {
      setError(err.message || "Failed to read Excel file.");
      setRows([]);
    }
  }

  const validRows = rows.filter((r) => r.valid);
  const invalidRows = rows.filter((r) => !r.valid);

  async function importAll() {
    if (!validRows.length) return;
    setBusy(true);
    setError("");
    let added = 0;
    let skipped = 0;
    try {
      for (const r of validRows) {
        const { error: insertErr } = await db.from("teams").insert({
          team_name: r.displayName,
          github_owner: r.github_owner,
          github_repo: r.github_repo,
          leader_github: r.github_owner,
          leader_name: r.github_owner,
          member_names: [],
          member_usernames: [],
          description: null,
        });
        if (insertErr) {
          if (insertErr.code === "23505") skipped++;
          else throw insertErr;
        } else {
          added++;
        }
      }
      done({ added, skipped });
    } catch (err) {
      setError(err.message || "Import failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog className="panel" ref={ref} onCancel={close}>
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="grid gap-4"
      >
        <div className="row">
          <h2>Import from Excel</h2>
          <button type="button" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        <p>
          Upload an <code>.xlsx</code>, <code>.xls</code>, or <code>.csv</code>{" "}
          file. Only <strong>Team ID</strong>, <strong>Team Name</strong>, and{" "}
          <strong>GitHub Link</strong> are imported; other columns are ignored.
        </p>
        <label className="grid gap-2">
          <input
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={onFile}
            disabled={busy}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        {rows.length > 0 && (
          <div className="grid gap-2">
            <p>
              <strong>{fileName}</strong>: {validRows.length} valid,{" "}
              {invalidRows.length} skipped
            </p>
            <div style={{ maxHeight: 220, overflowY: "auto" }}>
              <table>
                <thead>
                  <tr>
                    <th>Row</th>
                    <th>Team ID</th>
                    <th>Team Name</th>
                    <th>Repository</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.row}>
                      <td>{r.row}</td>
                      <td>{r.teamId || "—"}</td>
                      <td>{r.teamName}</td>
                      <td>
                        {r.valid
                          ? `${r.github_owner}/${r.github_repo}`
                          : `Skipped (${r.reason})`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        <button
          type="button"
          className="primary"
          disabled={busy || !validRows.length}
          onClick={importAll}
        >
          <Upload />
          {busy
            ? "Importing…"
            : `Import ${validRows.length} ${validRows.length === 1 ? "repository" : "repositories"}`}
        </button>
      </motion.div>
    </dialog>
  );
}
