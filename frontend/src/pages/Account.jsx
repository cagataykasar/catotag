import React, { useEffect, useRef, useState } from "react";
import { api, clearAuth, login, register } from "../lib/api";
import { MATCH_KEY } from "../lib/sync";
import { readStored } from "../lib/useStoredState";
import { hasTouches } from "../lib/moments";
import { exportXml } from "../lib/xml";
import PlayerRowsPrompt from "../components/PlayerRowsPrompt";
import { Card, PageTitle, buttonClass, inputClass } from "../components/ui";
import { DownloadIcon, MailIcon, XIcon } from "../components/Icons";
import ThemePicker from "../components/ThemePicker";

const STATUS_TEXT = {
  idle: "Not synced yet",
  syncing: "Syncing…",
  synced: "Backed up",
  offline: "Offline: changes are kept on this device and upload when you're back online",
  error: "Sync failed",
};
const STATUS_DOT = {
  idle: "bg-ink-600",
  syncing: "bg-paused motion-safe:animate-pulse",
  synced: "bg-accent-text",
  offline: "bg-paused",
  error: "bg-live",
};

const formatDate = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
};

const Contact = () => (
  <p className="pt-4 border-t border-ink-700 text-sm text-ink-400 text-center">
    Questions or ideas?{" "}
    <a
      href="mailto:cagataykasar@gmail.com"
      className="inline-flex items-center gap-1.5 min-h-[44px] px-2 rounded text-accent-text font-semibold hover:underline"
    >
      <MailIcon className="w-4 h-4" />
      cagataykasar@gmail.com
    </a>
  </p>
);

const AUTH_TABS = [
  ["signin", "Sign in"],
  ["register", "Create account"],
];

const AuthForms = () => {
  const [mode, setMode] = useState("signin");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const tabRefs = useRef([]);

  const switchMode = (nextMode, focusIdx) => {
    setMode(nextMode);
    setError("");
    if (focusIdx !== undefined) tabRefs.current[focusIdx]?.focus();
  };

  const onTabKeyDown = (e, idx) => {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const nextIdx = (idx + 1) % AUTH_TABS.length;
      switchMode(AUTH_TABS[nextIdx][0], nextIdx);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (mode === "signin") await login(username.trim(), password);
      else await register(username.trim(), email.trim(), password);
      setPassword("");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card
      title="Back up your data"
      description="Sign in to save your tags, layout, presets and matches to your account and restore them on any device. The app keeps working offline either way."
    >
      <div role="tablist" aria-label="Account access" className="grid grid-cols-2 border-b border-ink-700">
        {AUTH_TABS.map(([value, label], idx) => {
          const active = mode === value;
          return (
            <button
              key={value}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              id={`auth-tab-${value}`}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls="auth-tabpanel"
              tabIndex={active ? 0 : -1}
              onClick={() => switchMode(value)}
              onKeyDown={(e) => onTabKeyDown(e, idx)}
              className={`relative h-11 font-display font-semibold text-base uppercase tracking-[0.1em] transition ${
                active ? "text-fg" : "text-ink-400 hover:text-fg"
              }`}
            >
              {label}
              {active && <span className="absolute inset-x-0 bottom-0 h-[2px] bg-accent-text" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
      <form
        id="auth-tabpanel"
        role="tabpanel"
        aria-labelledby={`auth-tab-${mode}`}
        onSubmit={submit}
        className="space-y-3"
      >
        <input
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="Username"
          aria-label="Username"
          autoComplete="username"
          autoCapitalize="none"
          required
          className={inputClass}
        />
        {mode === "register" && (
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email"
            aria-label="Email"
            autoComplete="email"
            required
            className={inputClass}
          />
        )}
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={mode === "register" ? "Password (at least 8 characters)" : "Password"}
          aria-label="Password"
          autoComplete={mode === "register" ? "new-password" : "current-password"}
          minLength={mode === "register" ? 8 : undefined}
          maxLength={72}
          required
          className={inputClass}
        />
        {error && (
          <p role="alert" className="text-sm text-live">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy} className={`${buttonClass.primary} w-full`}>
          {busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}
        </button>
      </form>
    </Card>
  );
};

const SavedMatches = ({ stamp }) => {
  const [matches, setMatches] = useState(null);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [asking, setAsking] = useState(null); // { id, instances, save } of the match waiting for the player rows answer
  const currentId = readStored(MATCH_KEY, null)?.id;

  useEffect(() => {
    let cancelled = false;
    api("/sync/matches")
      .then((list) => !cancelled && (setMatches(list), setError("")))
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [stamp]);

  const download = async (m) => {
    setAsking(null);
    setBusyId(m.match_id);
    try {
      const full = await api(`/sync/matches/${m.match_id}`);
      const data = full.data || {};
      const instances = Array.isArray(data.instances) ? data.instances : [];
      const save = (list) =>
        exportXml(list, data.teamA, data.teamB, new Date(m.created_at), Number(data.videoOffset) || 0);
      if (hasTouches(instances)) setAsking({ id: m.match_id, instances, save });
      else await save(instances);
    } catch (err) {
      window.alert(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (m) => {
    if (!window.confirm(`Delete this match from your account? ${m.tag_count} tags will be lost.`)) return;
    setBusyId(m.match_id);
    try {
      await api(`/sync/matches/${m.match_id}`, { method: "DELETE" });
      setMatches((list) => list.filter((x) => x.match_id !== m.match_id));
    } catch (err) {
      window.alert(err.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Card title="Saved matches" description="Every match is backed up automatically. Download its XML any time.">
      {error && <p className="text-sm text-live">{error}</p>}
      {!matches && !error && <p className="text-sm text-ink-400">Loading…</p>}
      {matches && matches.length === 0 && <p className="text-sm text-ink-400">No matches backed up yet.</p>}
      {matches && matches.length > 0 && (
        <ul className="divide-y divide-ink-700 border-t border-ink-700">
          {matches.map((m) => {
            const isCurrent = m.match_id === currentId;
            return (
              <li key={m.match_id} className="py-3 flex flex-wrap items-center gap-1.5">
                <div className="flex-1 min-w-0 pr-2">
                  <div className="font-display font-bold text-xl uppercase tracking-[0.03em] text-fg truncate">
                    {m.title ? (
                      m.title
                    ) : m.team_a || m.team_b ? (
                      <>
                        {m.team_a || "Home"}{" "}
                        <span className="text-ink-400 font-semibold">vs</span>{" "}
                        {m.team_b || "Away"}
                      </>
                    ) : (
                      "Untitled match"
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-400 tabular-nums mt-0.5">
                    {isCurrent && (
                      <span className="shrink-0 px-1.5 py-0.5 rounded-sm border border-accent-text text-accent-text font-display font-semibold text-[11px] uppercase tracking-[0.1em] leading-none">
                        CURRENT
                      </span>
                    )}
                    <span>
                      {formatDate(m.created_at)} · {m.tag_count} tags
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => download(m)}
                  disabled={busyId === m.match_id}
                  aria-label="Download XML"
                  className="w-11 h-11 shrink-0 grid place-items-center rounded text-accent-text hover:bg-ink-800 disabled:opacity-40 transition"
                >
                  <DownloadIcon className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => remove(m)}
                  disabled={busyId === m.match_id || isCurrent}
                  aria-label="Delete match"
                  title={isCurrent ? "This is the match in progress" : "Delete"}
                  className="w-11 h-11 -mr-1.5 shrink-0 grid place-items-center rounded text-ink-400 hover:text-live hover:bg-live/10 disabled:opacity-30 disabled:hover:bg-transparent transition"
                >
                  <XIcon className="w-4 h-4" />
                </button>
                {asking?.id === m.match_id && (
                  <PlayerRowsPrompt
                    instances={asking.instances}
                    onExport={(list) => {
                      setAsking(null);
                      asking.save(list);
                    }}
                    onCancel={() => setAsking(null)}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
};

const DeleteAccount = () => {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    if (!window.confirm("Permanently delete your account and all backed up data? This cannot be undone.")) return;
    setBusy(true);
    setError("");
    try {
      await api("/users/me", { method: "DELETE", body: { password } });
      clearAuth();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <Card
      title="Delete account"
      description="Removes your account and everything backed up to it. Data on this device stays."
      aside={
        !open && (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="h-11 px-3 -mr-3 rounded text-sm font-semibold text-live hover:bg-live/10 transition shrink-0"
          >
            Delete…
          </button>
        )
      }
    >
      {open && (
        <form onSubmit={submit} className="space-y-3">
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Confirm with your password"
            aria-label="Confirm with your password"
            autoComplete="current-password"
            required
            className={inputClass}
          />
          {error && (
            <p role="alert" className="text-sm text-live">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={busy}
              className="h-11 px-5 rounded border border-live bg-live/10 text-live font-display font-bold text-base uppercase tracking-[0.06em] hover:bg-live/20 disabled:opacity-40 transition"
            >
              Delete my account
            </button>
            <button type="button" onClick={() => setOpen(false)} className={buttonClass.secondary}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </Card>
  );
};

const Account = ({ auth, sync }) => {
  const [me, setMe] = useState(null);

  useEffect(() => {
    if (!auth) return setMe(null);
    api("/users/me").then(setMe).catch(() => {});
  }, [auth]);

  if (!auth) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-6 space-y-6">
        <PageTitle>Account</PageTitle>
        <ThemePicker />
        <AuthForms />
        <Contact />
      </div>
    );
  }

  const signOut = () => {
    if (window.confirm("Sign out? Your tags and current match stay on this device.")) clearAuth();
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 space-y-6">
      <PageTitle>Account</PageTitle>

      <Card
        title={auth.username}
        description={me?.email}
        aside={
          <button type="button" onClick={signOut} className={buttonClass.secondary}>
            Sign out
          </button>
        }
      >
        <div className="flex items-start gap-3">
          <span className={`mt-1.5 w-2.5 h-2.5 rounded-full shrink-0 ${STATUS_DOT[sync.status]}`} />
          <div className="flex-1 text-sm">
            <div className="font-semibold text-fg">{STATUS_TEXT[sync.status]}</div>
            {sync.status === "error" && sync.error && <div className="text-live">{sync.error}</div>}
            {sync.lastSyncedAt && (
              <div className="text-ink-400 tabular-nums">
                Last sync {new Date(sync.lastSyncedAt).toLocaleTimeString()}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={sync.syncNow}
            disabled={sync.status === "syncing"}
            className={buttonClass.secondary}
          >
            Sync now
          </button>
        </div>
      </Card>

      {/* Reload the list after uploads and after every successful sync */}
      <ThemePicker />
      <SavedMatches stamp={`${sync.matchesStamp}-${sync.lastSyncedAt}`} />
      <DeleteAccount />
      <Contact />
    </div>
  );
};

export default Account;
