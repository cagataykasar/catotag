import { useEffect, useRef, useState } from "react";
import { ApiError, api } from "./api";
import { STORAGE_EVENT, readStored, writeStored } from "./useStoredState";
import { DEFAULTS_KEY, PRESETS_KEY, TAGS_KEY } from "./tags";
import { LAYOUT_KEY } from "./layout";
import { SQUAD_KEY } from "./squad";
import { ARCHIVE_KEY, archiveFields, normalizeEntry, readArchive, writeArchive } from "./archive";

// Offline-first cloud backup. localStorage stays the source of truth on the device;
// changes are uploaded in the background whenever a user is signed in and online.

export const MATCH_KEY = "catotag.match";
// archiveUpdatedAt maps match ids to server timestamps, independent of the device's clock.
const META_KEY = "catotag.syncMeta";

const SETTINGS_FIELDS = { tags: TAGS_KEY, layout: LAYOUT_KEY, defaults: DEFAULTS_KEY, presets: PRESETS_KEY, squad: SQUAD_KEY };
const SETTINGS_KEYS = Object.values(SETTINGS_FIELDS);
const SETTINGS_DELAY_MS = 1500;
const MATCH_DELAY_MS = 3000;
const RETRY_MS = 30000;

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const byId = (list) => Object.fromEntries(list.map((e) => [e.id, e]));
const withoutId = (list, id) => (list || []).filter((x) => x !== id);
const withId = (list, id) => [...withoutId(list, id), id];

const readSettings = () =>
  Object.fromEntries(Object.entries(SETTINGS_FIELDS).map(([field, key]) => [field, readStored(key, null)]));
const hasTags = (s) => !!(s.tags?.length || s.presets?.length);
const isEmptySettings = (s) => !hasTags(s) && !s.squad?.length;
const sameSettings = (local, cloud) =>
  Object.keys(SETTINGS_FIELDS).every((field) =>
    field === "squad" ? same(local.squad ?? [], cloud.squad ?? []) : same(local[field], cloud[field] ?? null)
  );

const readMeta = () => readStored(META_KEY, null) || {};
const writeMeta = (patch) => {
  try {
    localStorage.setItem(META_KEY, JSON.stringify({ ...readMeta(), ...patch }));
  } catch {}
};

export const matchHasContent = (m) => !!m && ((m.instances?.length || 0) > 0 || m.accumulatedMs > 0 || !!m.startedAt);

// randomUUID needs a secure context (HTTPS); getRandomValues works on plain http too
export const newMatchId = () => {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  const bytes = window.crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

export function createEngine(report) {
  let user = null;
  let applying = false; // ignore storage events caused by applying cloud data
  let queue = Promise.resolve();
  let lastMatch = readStored(MATCH_KEY, null);
  let finishedMatch = null; // previous match replaced by "New match" before its last upload
  let lastArchive = byId(readArchive()); // to tell which archive entries changed or were deleted
  const timers = {};

  const run = (task) => {
    queue = queue.then(task).catch(() => {});
    return queue;
  };

  const fail = (err) => {
    if (err instanceof ApiError && err.status === 0) report({ status: "offline" });
    else if (err instanceof ApiError && err.status === 401) report({ status: "idle" });
    else report({ status: "error", error: err.message });
  };

  async function syncSettings(retried = false) {
    const remote = await api("/sync/settings");
    const meta = readMeta();
    const local = readSettings();
    const cloud = remote?.data || {};
    const addSquad = cloud.squad === undefined && !!local.squad?.length;
    const remoteVersion = remote?.version ?? 0;

    const push = async (baseVersion, data = local) => {
      try {
        const res = await api("/sync/settings", { method: "PUT", body: { data, base_version: baseVersion } });
        // Edits made during the upload stay dirty and go up next round
        writeMeta({ settingsVersion: res.version, settingsDirty: !same(readSettings(), data) });
      } catch (err) {
        if (err instanceof ApiError && err.status === 409 && !retried) return syncSettings(true);
        throw err;
      }
    };
    const applyRemote = () => {
      applying = true;
      try {
        for (const [field, key] of Object.entries(SETTINGS_FIELDS)) {
          if (field === "squad" && cloud.squad === undefined) continue;
          if (!writeStored(key, cloud[field] ?? undefined)) throw new Error("Could not save account settings on this device.");
        }
      } finally {
        applying = false;
      }
      writeMeta({ settingsVersion: remote.version, settingsDirty: addSquad });
      if (addSquad) return push(remote.version, readSettings());
    };

    if (!remote) return isEmptySettings(local) ? undefined : push(0);
    if (meta.settingsVersion === remoteVersion) {
      if (!meta.settingsDirty && !addSquad) return undefined;
      // Safety net: never wipe the account's tags without asking
      if (!hasTags(local) && hasTags(cloud) &&
          !window.confirm("This device has no tags. Remove all tags and presets from your account too?\n\nCancel: restore them from your account")) {
        return applyRemote();
      }
      return push(remoteVersion);
    }

    // The account changed since this device last synced, or this device never synced
    if (sameSettings(local, addSquad ? { ...cloud, squad: local.squad } : cloud)) {
      if (addSquad) return push(remote.version);
      return writeMeta({ settingsVersion: remote.version, settingsDirty: false });
    }
    const clean = meta.settingsVersion !== undefined && !meta.settingsDirty;
    // Preserve the empty-account safety net, but honor explicit squad clears on synced devices.
    if (isEmptySettings(cloud) && (!clean || cloud.squad === undefined)) return push(remote.version);
    if (clean) return applyRemote();
    if (meta.settingsVersion === undefined && (isEmptySettings(local) || (addSquad && !hasTags(local)))) return applyRemote();
    const useRemote = window.confirm(
      meta.settingsVersion === undefined
        ? "Your account already has settings saved.\n\nOK: use account settings, including tags and squad\nCancel: replace them with this device's settings"
        : "Your settings also changed on another device.\n\nOK: use the other device's tags, layout and squad\nCancel: keep this device's settings"
    );
    return useRemote ? applyRemote() : push(remote.version);
  }

  // The cloud copy of a match also carries its archive title, so either upload keeps it
  const withArchive = (match) => ({ ...match, ...archiveFields(readArchive().find((e) => e.id === match.id)) });

  async function syncMatch() {
    if (finishedMatch) {
      const done = finishedMatch;
      await api(`/sync/matches/${done.id}`, { method: "PUT", body: { data: withArchive(done) } });
      if (finishedMatch === done) finishedMatch = null;
      report({ matchUploaded: true });
    }
    if (!readMeta().matchDirty) return;
    const match = readStored(MATCH_KEY, null);
    if (!match?.id || !matchHasContent(match)) return writeMeta({ matchDirty: false });
    await api(`/sync/matches/${match.id}`, { method: "PUT", body: { data: withArchive(match) } });
    writeMeta({ matchDirty: !same(readStored(MATCH_KEY, null), match) });
    report({ matchUploaded: true });
  }

  // Uploads archive edits and deletions; with `pull`, also brings in matches archived on other devices
  async function syncArchive(pull) {
    let uploaded = false;
    for (const id of readMeta().archiveDeleted || []) {
      try {
        await api(`/sync/matches/${id}`, { method: "DELETE" });
      } catch (err) {
        if (!(err instanceof ApiError && err.status === 404)) throw err;
      }
      const { archiveDeleted, archiveUpdatedAt = {} } = readMeta();
      delete archiveUpdatedAt[id];
      writeMeta({ archiveDeleted: withoutId(archiveDeleted, id), archiveUpdatedAt });
      uploaded = true;
    }

    for (const id of readMeta().archiveDirty || []) {
      const entry = readArchive().find((e) => e.id === id);
      let updatedAt;
      if (entry) {
        // The match still open on the Match page may have newer tags than the archived snapshot
        const current = readStored(MATCH_KEY, null);
        const data = current?.id === id ? withArchive(current) : entry;
        const summary = await api(`/sync/matches/${id}`, { method: "PUT", body: { data } });
        if (data === entry) updatedAt = summary.updated_at;
        uploaded = true;
      }
      // Edits made during the upload stay dirty and go up next round
      if (!entry || same(readArchive().find((e) => e.id === id), entry)) {
        const { archiveDirty, archiveUpdatedAt = {} } = readMeta();
        archiveUpdatedAt[id] = updatedAt;
        writeMeta({ archiveDirty: withoutId(archiveDirty, id), archiveUpdatedAt });
      }
    }
    if (uploaded) report({ matchUploaded: true });
    if (!pull) return;

    const meta = readMeta();
    const skip = new Set([...(meta.archiveDirty || []), ...(meta.archiveDeleted || []), readStored(MATCH_KEY, null)?.id]);
    const local = byId(readArchive());
    const remote = await api("/sync/matches");
    const archivedRemote = new Set(remote.filter((s) => s.archived).map((s) => s.match_id));
    // Every local entry that was never uploaded is dirty, so a clean one missing from the account
    // was deleted (or un-archived) on another device
    const gone = Object.keys(local).filter((id) => !archivedRemote.has(id) && !skip.has(id));
    const changed = remote.filter(
      (s) =>
        s.archived &&
        !skip.has(s.match_id) &&
        (!local[s.match_id] ||
          meta.archiveUpdatedAt?.[s.match_id] !== s.updated_at ||
          local[s.match_id].title !== s.title ||
          local[s.match_id].teamA !== s.team_a ||
          local[s.match_id].teamB !== s.team_b ||
          local[s.match_id].instances.length !== s.tag_count)
    );
    if (!changed.length && !gone.length) return;
    const incoming = [];
    for (const s of changed) {
      const full = await api(`/sync/matches/${s.match_id}`);
      const entry = normalizeEntry({ ...(full.data || {}), id: s.match_id });
      if (entry) incoming.push({ entry, updatedAt: full.updated_at });
    }
    // Entries edited or deleted on this device in the meantime keep the local version
    const latest = readMeta();
    const keepLocal = new Set([...(latest.archiveDirty || []), ...(latest.archiveDeleted || []), readStored(MATCH_KEY, null)?.id]);
    const merged = byId(readArchive());
    const archiveUpdatedAt = latest.archiveUpdatedAt || {};
    for (const { entry, updatedAt } of incoming) {
      if (keepLocal.has(entry.id)) continue;
      merged[entry.id] = entry;
      archiveUpdatedAt[entry.id] = updatedAt;
    }
    for (const id of gone) {
      if (keepLocal.has(id)) continue;
      delete merged[id];
      delete archiveUpdatedAt[id];
    }
    applying = true;
    try {
      if (!writeArchive(Object.values(merged))) throw new Error("Could not save the archive on this device.");
      writeMeta({ archiveUpdatedAt });
    } finally {
      applying = false;
    }
    lastArchive = byId(readArchive());
  }

  const sync = (parts) =>
    run(async () => {
      if (!user) return;
      report({ status: "syncing" });
      try {
        if (parts.settings) await syncSettings();
        if (parts.match) await syncMatch();
        // After the match upload, so a deleted archive entry is not recreated by a pending upload
        if (parts.archive) await syncArchive(!!parts.pull);
        report({ status: "synced" });
      } catch (err) {
        fail(err);
      }
    });

  const syncAll = () => sync({ settings: true, match: true, archive: true, pull: true });

  const schedule = (kind, delay) => {
    clearTimeout(timers[kind]);
    timers[kind] = setTimeout(() => sync({ [kind]: true }), delay);
  };

  // Track local edits even while signed out, so they upload on the next sign-in.
  // Only edits made in this tab count: other tabs upload their own changes.
  const onStorage = (e) => {
    const key = e.detail;
    if (applying) return;
    if (SETTINGS_KEYS.includes(key)) {
      writeMeta({ settingsDirty: true });
      schedule("settings", SETTINGS_DELAY_MS);
    } else if (key === MATCH_KEY) {
      const current = readStored(MATCH_KEY, null);
      if (user && lastMatch?.id && current?.id !== lastMatch.id && readMeta().matchDirty && matchHasContent(lastMatch)) {
        finishedMatch = lastMatch;
      }
      lastMatch = current;
      writeMeta({ matchDirty: true });
      schedule("match", MATCH_DELAY_MS);
    } else if (key === ARCHIVE_KEY) {
      const current = byId(readArchive());
      let { archiveDirty = [], archiveDeleted = [] } = readMeta();
      for (const id of Object.keys(current)) {
        if (!same(lastArchive[id], current[id])) {
          archiveDirty = withId(archiveDirty, id);
          archiveDeleted = withoutId(archiveDeleted, id);
        }
      }
      for (const id of Object.keys(lastArchive)) {
        if (!current[id]) {
          archiveDeleted = withId(archiveDeleted, id);
          archiveDirty = withoutId(archiveDirty, id);
        }
      }
      lastArchive = current;
      writeMeta({ archiveDirty, archiveDeleted });
      schedule("archive", MATCH_DELAY_MS);
    }
  };

  const retry = () => {
    const meta = readMeta();
    const archivePending = (meta.archiveDirty?.length || 0) + (meta.archiveDeleted?.length || 0) > 0;
    if (user && (meta.settingsDirty || meta.matchDirty || archivePending || finishedMatch)) syncAll();
  };

  return {
    start() {
      window.addEventListener(STORAGE_EVENT, onStorage);
      window.addEventListener("online", syncAll);
      const interval = setInterval(retry, RETRY_MS);
      return () => {
        window.removeEventListener(STORAGE_EVENT, onStorage);
        window.removeEventListener("online", syncAll);
        clearInterval(interval);
        Object.values(timers).forEach(clearTimeout);
      };
    },
    setUser(username) {
      user = username;
      if (!username) return report({ status: "idle" });
      if (readMeta().user !== username) {
        // First sign-in of this account on this device: everything local counts as unsynced
        writeMeta({
          user: username,
          settingsVersion: undefined,
          settingsDirty: true,
          matchDirty: true,
          archiveDirty: readArchive().map((e) => e.id),
          archiveDeleted: [],
          archiveUpdatedAt: {},
        });
      }
      return syncAll();
    },
    syncAll,
  };
}

export default function useCloudSync(username) {
  const [state, setState] = useState({ status: "idle", error: null, lastSyncedAt: null, matchesStamp: 0 });
  const engineRef = useRef(null);
  if (!engineRef.current) {
    engineRef.current = createEngine((patch) =>
      setState((s) => ({
        ...s,
        status: patch.status ?? s.status,
        error: patch.status === "error" ? patch.error : patch.status ? null : s.error,
        lastSyncedAt: patch.status === "synced" ? Date.now() : s.lastSyncedAt,
        matchesStamp: patch.matchUploaded ? s.matchesStamp + 1 : s.matchesStamp,
      }))
    );
  }

  useEffect(() => engineRef.current.start(), []);
  useEffect(() => {
    engineRef.current.setUser(username);
  }, [username]);

  return { ...state, syncNow: engineRef.current.syncAll };
}
