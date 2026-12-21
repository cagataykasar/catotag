import { STORAGE_EVENT, readStored } from "./useStoredState";

// Matches are archived on the device when their XML is exported. The archive is an array of
// match snapshots (same shape as the current match, plus title and archivedAt), newest first.
// When signed in, every entry is also backed up to the account (see sync.js).

export const ARCHIVE_KEY = "catotag.archive";
export const MAX_TITLE_LENGTH = 100;
export const MAX_TEAM_LENGTH = 100;

const text = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");
const iso = (v) => (typeof v === "string" && !Number.isNaN(new Date(v).getTime()) ? v : null);

export const normalizeEntry = (e) => {
  if (!e || typeof e !== "object" || typeof e.id !== "string") return null;
  const archivedAt = iso(e.archivedAt) || iso(e.createdAt) || new Date().toISOString();
  return {
    ...e,
    title: text(e.title, MAX_TITLE_LENGTH),
    teamA: text(e.teamA, MAX_TEAM_LENGTH),
    teamB: text(e.teamB, MAX_TEAM_LENGTH),
    instances: Array.isArray(e.instances) ? e.instances : [],
    accumulatedMs: Number(e.accumulatedMs) || 0,
    videoOffset: Number(e.videoOffset) || 0,
    createdAt: iso(e.createdAt) || archivedAt,
    archivedAt,
    updatedAt: iso(e.updatedAt) || archivedAt,
  };
};

const byNewest = (a, b) => (a.archivedAt < b.archivedAt ? 1 : a.archivedAt > b.archivedAt ? -1 : 0);

export const normalizeArchive = (list) =>
  Array.isArray(list) ? list.map(normalizeEntry).filter(Boolean).sort(byNewest) : [];

export const readArchive = () => normalizeArchive(readStored(ARCHIVE_KEY, []));

// Unlike writeStored this reports failure, so the UI can warn when device storage is full
export const writeArchive = (list) => {
  try {
    localStorage.setItem(ARCHIVE_KEY, JSON.stringify(normalizeArchive(list)));
  } catch {
    return false;
  }
  window.dispatchEvent(new CustomEvent(STORAGE_EVENT, { detail: ARCHIVE_KEY }));
  return true;
};

// Snapshot of a match for the archive. Re-archiving keeps the user's title and the first archive date.
export const entryFromMatch = (match, existing) => {
  const now = new Date().toISOString();
  return normalizeEntry({
    id: match.id,
    createdAt: match.createdAt,
    teamA: match.teamA,
    teamB: match.teamB,
    instances: match.instances,
    accumulatedMs: match.accumulatedMs,
    videoOffset: match.videoOffset,
    title: existing?.title || "",
    archivedAt: existing?.archivedAt || now,
    updatedAt: now,
  });
};

export const archiveMatch = (match) => {
  const list = readArchive();
  const existing = list.find((e) => e.id === match.id);
  return writeArchive([entryFromMatch(match, existing), ...list.filter((e) => e.id !== match.id)]);
};

export const updateEntry = (id, patch) => {
  const list = readArchive();
  return writeArchive(
    list.map((e) =>
      e.id === id
        ? {
            ...e,
            ...patch,
            title: text(patch.title ?? e.title, MAX_TITLE_LENGTH).trim(),
            teamA: text(patch.teamA ?? e.teamA, MAX_TEAM_LENGTH).trim(),
            teamB: text(patch.teamB ?? e.teamB, MAX_TEAM_LENGTH).trim(),
            updatedAt: new Date().toISOString(),
          }
        : e
    )
  );
};

export const removeEntry = (id) => writeArchive(readArchive().filter((e) => e.id !== id));

// Fields the cloud copy of a match carries in addition to the match itself
export const archiveFields = (entry) =>
  entry ? { title: entry.title, archivedAt: entry.archivedAt, updatedAt: entry.updatedAt } : {};

export const teamsLabel = (e) => (e.teamA || e.teamB ? `${e.teamA || "Home"} vs ${e.teamB || "Away"}` : "");
export const displayTitle = (e) => e.title || teamsLabel(e) || "Untitled match";

// Case- and accent-insensitive, Turkish dotted/dotless i included: "İstanbul" matches "istanbul"
export const fold = (s) =>
  (s || "")
    .replace(/[İIı]/g, "i")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const dateTexts = (isoDate) => {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return [];
  const pad = (n) => String(n).padStart(2, "0");
  return [
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`,
    d.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }),
  ];
};

// Every word of the query must appear in the title, the team names or the match date
export const matchesQuery = (entry, query) => {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const haystack = fold([entry.title, entry.teamA, entry.teamB, ...dateTexts(entry.createdAt)].join(" "));
  return words.every((w) => haystack.includes(w));
};
