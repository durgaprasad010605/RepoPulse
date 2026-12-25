import React, { useState, useEffect, lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  ArrowRight,
  ShieldCheck,
  Mail,
  LockKeyhole,
  Eye,
  EyeOff,
  KeyRound,
} from "lucide-react";
import { motion, MotionConfig } from "framer-motion";
import "@fontsource-variable/inter";
import "@fontsource-variable/space-grotesk";
import "./style.css";
import "./paper.css";
import Terrain from "./Terrain";
import "@fontsource-variable/fraunces/wght.css";
import "@fontsource-variable/fraunces/wght-italic.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import { db } from "./db";
const Dashboard = lazy(() => import("./Dashboard"));
export function Logo() {
  return (
    <strong className="logo">
      <i>
        <Activity size={26} strokeWidth={2.6} />
      </i>
      RepoPulse
    </strong>
  );
}
function App() {
  const [session, set] = useState(db ? undefined : null),
    [allowed, allow] = useState(""),
    [error, warn] = useState(""),
    [show, toggle] = useState(false),
    [busy, wait] = useState(false),
    [mode, change] = useState(
      location.hash.includes("type=recovery") ? "update" : "login",
    );
  useEffect(() => {
    if (!db) return;
    const { data } = db.auth.onAuthStateChange((event, s) => {
      if (event === "PASSWORD_RECOVERY") change("update");
      set(s);
      if (!s) allow("");
    });
    return () => data.subscription.unsubscribe();
  }, []);
  const uid = session?.user.id;
  useEffect(() => {
    if (!uid) return;
    let live = true;
    db.from("organizers")
      .select("user_id")
      .eq("user_id", uid)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!live) return;
        if (data) allow(uid);
        else {
          warn(
            error
              ? "Unable to verify access. Check Supabase and the database schema."
              : "Your account needs organizer access.",
          );
          db.auth.signOut({ scope: "local" });
        }
      });
    return () => {
      live = false;
    };
  }, [uid]);
  async function submit(e) {
    e.preventDefault();
    warn("");
    if (!db)
      return warn(
        "Connect Supabase in .env.local to enable sign-in. See README for setup.",
      );
    const { email, password } = Object.fromEntries(new FormData(e.target));
    wait(true);
    try {
      const result =
        mode === "reset"
          ? await db.auth.resetPasswordForEmail(email, {
              redirectTo: location.origin,
            })
          : mode === "update"
            ? await db.auth.updateUser({ password })
            : await db.auth.signInWithPassword({ email, password });
      if (result.error) throw result.error;
      if (mode === "reset") warn("Check your email for a password reset link.");
      change("login");
    } catch (e) {
      warn(e.message);
    } finally {
      wait(false);
    }
  }
  const loading = (
    <div className="skeleton" role="status">
      Loading workspace…
    </div>
  );
  if (session === undefined || (uid && allowed !== uid)) return loading;
  if (uid && mode !== "update")
    return (
      <Suspense fallback={loading}>
        <Dashboard key={uid} session={session} />
      </Suspense>
    );
  return (
    <div className="welcome">
      <header>
        <Logo />
        <small className="flex items-center gap-2">
          <ShieldCheck size={16} /> Organizer portal
        </small>
      </header>
      <main>
        <section className="hero">
          <motion.h1
            initial={{ opacity: 0, y: 22 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7 }}
          >
            Repository
            <br />
            <em>watch.</em>
          </motion.h1>
          <Terrain />
          <div className="legend">
            <span>FIG. 01 &nbsp; / &nbsp; REPOPULSE</span>
            <span>HACKATHON MONITOR</span>
          </div>
        </section>
        <motion.form
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          className="panel auth"
          onSubmit={submit}
        >
          <div className="eyebrow">
            <span /> PRIVATE ACCESS
          </div>
          <h1>
            {mode === "login"
              ? "Organizer sign in"
              : mode === "reset"
                ? "Reset password"
                : "New password"}
          </h1>
          <p>
            {mode === "login"
              ? "Monitor projects, people and open issues."
              : mode === "reset"
                ? "Enter your email to receive a reset link."
                : "Enter your new password below."}
          </p>
          {mode !== "update" && (
            <label>
              Email address
              <div className="field">
                <Mail />
                <input
                  name="email"
                  type="email"
                  placeholder="you@example.com"
                  autoComplete="email"
                  required
                />
              </div>
            </label>
          )}
          {mode !== "reset" && (
            <>
              <div className="flex justify-between items-center">
                <label htmlFor="pass">Password</label>
                {mode === "login" && (
                  <button
                    type="button"
                    className="link"
                    onClick={() => {
                      change("reset");
                      warn("");
                    }}
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="field">
                <LockKeyhole />
                <input
                  id="pass"
                  name="password"
                  type={show ? "text" : "password"}
                  autoComplete={
                    mode === "login" ? "current-password" : "new-password"
                  }
                  required
                  placeholder="Enter your password"
                />
                <button
                  type="button"
                  aria-label="Toggle password visibility"
                  onClick={() => toggle(!show)}
                >
                  {show ? <EyeOff /> : <Eye />}
                </button>
              </div>
            </>
          )}
          {error && <p role="alert">{error}</p>}
          <button className="primary w-full" disabled={busy}>
            {busy
              ? "Please wait…"
              : mode === "login"
                ? "Sign in"
                : mode === "reset"
                  ? "Send reset link"
                  : "Save password"}{" "}
            <ArrowRight />
          </button>
          {mode !== "login" ? (
            <button
              type="button"
              className="link mx-auto"
              onClick={() => {
                change("login");
                warn("");
              }}
            >
              Back to sign in
            </button>
          ) : (
            <small>
              <KeyRound size={15} /> Authorized organizers only
            </small>
          )}
        </motion.form>
      </main>
      <footer>
        <span>© 2026 RepoPulse</span>
        <span>Hackathon repository monitoring</span>
      </footer>
    </div>
  );
}
createRoot(document.getElementById("root")).render(
  <MotionConfig reducedMotion="user">
    <App />
  </MotionConfig>,
);
