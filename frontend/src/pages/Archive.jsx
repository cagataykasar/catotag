import React, { useMemo, useState } from "react";
import useStoredState from "../lib/useStoredState";
import {
  ARCHIVE_KEY,
  MAX_TEAM_LENGTH,
  MAX_TITLE_LENGTH,
  displayTitle,
  matchesQuery,
  normalizeArchive,
  removeEntry,
  teamsLabel,
  updateEntry,
} from "../lib/archive";
import { MATCH_KEY } from "../lib/sync";
import { formatTime } from "../lib/tags";
import { exportXml } from "../lib/xml";
import { PageTitle, buttonClass, inputClass } from "../components/ui";
import { ArchiveIcon, DownloadIcon, PencilIcon, SearchIcon, XIcon } from "../components/Icons";

const formatDate = (isoDate) => {
  const d = new Date(isoDate);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
};

const iconButton =
  "w-11 h-11 shrink-0 grid place-items-center rounded hover:bg-ink-800 disabled:opacity-30 disabled:hover:bg-transparent transition";

const EditForm = ({ entry, onDone }) => {
  const [title, setTitle] = useState(entry.title);
  const [teamA, setTeamA] = useState(entry.teamA);
  const [teamB, setTeamB] = useState(entry.teamB);
  const [error, setError] = useState("");

  const submit = (e) => {
    e.preventDefault();
    if (updateEntry(entry.id, { title, teamA, teamB })) onDone();
    else setError("Could not save: device storage is full.");
  };

  return (
    <form onSubmit={submit} onKeyDown={(e) => e.key === "Escape" && onDone()} className="py-3 space-y-3">
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder={teamsLabel({ teamA, teamB }) || "Match title"}
        maxLength={MAX_TITLE_LENGTH}
        aria-label="Title"
        autoFocus
        className={inputClass}
      />
      <div className="grid sm:grid-cols-2 gap-3">
        <input
          value={teamA}
          onChange={(e) => setTeamA(e.target.value)}
          placeholder="Home team"
          maxLength={MAX_TEAM_LENGTH}
          aria-label="Home team"
          className={inputClass}
        />
        <input
          value={teamB}
          onChange={(e) => setTeamB(e.target.value)}
          placeholder="Away team"
          maxLength={MAX_TEAM_LENGTH}
          aria-label="Away team"
          className={inputClass}
        />
      </div>
      {error && <p className="text-sm text-live">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" className={buttonClass.primary}>
          Save
        </button>
        <button type="button" onClick={onDone} className={buttonClass.secondary}>
          Cancel
        </button>
      </div>
    </form>
  );
};

const ArchiveItem = ({ entry, isCurrent, editing, onEdit }) => {
  const [busy, setBusy] = useState(false);
  const subtitle = entry.title ? teamsLabel(entry) : "";
  const tags = entry.instances.length;

  if (editing) return <EditForm entry={entry} onDone={() => onEdit(null)} />;

  const download = async () => {
    setBusy(true);
    try {
      await exportXml(entry.instances, entry.teamA, entry.teamB, new Date(entry.createdAt), entry.videoOffset);
    } finally {
      setBusy(false);
    }
  };

  const remove = () => {
    const ok = window.confirm(
      `Delete “${displayTitle(entry)}” from the archive? Its ${tags} tags will be lost on this device and in your account backup.`
    );
    if (ok && !removeEntry(entry.id)) window.alert("Could not delete: device storage is not available.");
  };

  return (
    <div className="py-3 flex items-center gap-1.5">
      <div className="flex-1 min-w-0 pr-2">
        <div className="font-display font-bold text-xl uppercase tracking-[0.03em] text-fg truncate">{displayTitle(entry)}</div>
        {subtitle && <div className="text-sm text-ink-200 truncate">{subtitle}</div>}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-400 tabular-nums mt-0.5">
          {isCurrent && (
            <span className="shrink-0 px-1.5 py-0.5 rounded-sm border border-accent text-accent-text font-display font-semibold text-[11px] uppercase tracking-[0.1em] leading-none">
              CURRENT
            </span>
          )}
          <span>
            {formatDate(entry.createdAt)} · {tags} {tags === 1 ? "tag" : "tags"}
            {entry.accumulatedMs >= 1000 && ` · ${formatTime(entry.accumulatedMs)}`}
          </span>
        </div>
      </div>
      <button onClick={() => onEdit(entry.id)} aria-label="Edit" title="Edit" className={`${iconButton} text-ink-200`}>
        <PencilIcon className="w-4 h-4" />
      </button>
      <button
        onClick={download}
        disabled={busy || tags === 0}
        aria-label="Download XML"
        title="Download XML"
        className={`${iconButton} text-accent-text`}
      >
        <DownloadIcon className="w-5 h-5" />
      </button>
      <button
        onClick={remove}
        disabled={isCurrent}
        aria-label="Delete"
        title={isCurrent ? "This is the match in progress" : "Delete"}
        className={`${iconButton} -mr-1.5 text-ink-400 hover:text-live hover:bg-live/10`}
      >
        <XIcon className="w-4 h-4" />
      </button>
    </div>
  );
};

const Archive = () => {
  const [archive] = useStoredState(ARCHIVE_KEY, [], normalizeArchive);
  const [current] = useStoredState(MATCH_KEY, null);
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState(null);

  const results = useMemo(() => archive.filter((e) => matchesQuery(e, query)), [archive, query]);

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 space-y-6">
      <div className="flex items-baseline justify-between gap-3">
        <PageTitle>Archive</PageTitle>
        {archive.length > 0 && (
          <span className="text-sm text-ink-400 tabular-nums">
            {query.trim() ? `${results.length} of ${archive.length}` : archive.length}{" "}
            {archive.length === 1 ? "match" : "matches"}
          </span>
        )}
      </div>

      {archive.length === 0 ? (
        <div className="rounded border border-dashed border-ink-600 px-6 py-12 text-center">
          <ArchiveIcon className="w-8 h-8 mx-auto text-ink-400" />
          <p className="font-display font-bold text-2xl uppercase tracking-[0.04em] mt-3">No archived matches yet</p>
          <p className="text-ink-400 mt-1">A match is archived here when you export its XML.</p>
        </div>
      ) : (
        <>
          <div className="relative">
            <SearchIcon className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-ink-400 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by title, team or date"
              aria-label="Search the archive"
              className={`${inputClass} pl-10`}
            />
          </div>

          {results.length === 0 ? (
            <p className="text-sm text-ink-400 px-1">No matches found for “{query.trim()}”.</p>
          ) : (
            <section>
              <ul className="divide-y divide-ink-700 border-y border-ink-700">
                {results.map((entry) => (
                  <li key={entry.id}>
                    <ArchiveItem
                      entry={entry}
                      isCurrent={entry.id === current?.id}
                      editing={editingId === entry.id}
                      onEdit={setEditingId}
                    />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
};

export default Archive;
